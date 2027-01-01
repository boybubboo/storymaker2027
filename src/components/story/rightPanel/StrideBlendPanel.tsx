import React, { useEffect, useRef, useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  Download,
  RotateCcw,
  SlidersHorizontal,
  Upload,
} from 'lucide-react';
import type { StoryWalkGaitSettings } from '../../../types/maker';
import {
  STRIDE_ATTRIBUTION,
  STRIDE_DEFAULT_STYLE,
  STRIDE_GROUPS,
  STRIDE_IDLE_STYLE_PRESETS,
  STRIDE_STYLE_PRESETS,
  getStrideIdleStylePreset,
  getStrideStylePreset,
  normalizeStyle,
  readStyle,
  strideStyleToStoryWalkGait,
  storyWalkGaitToStridePatch,
  writeStyle,
  type StrideStyle,
  type StrideStyleKey,
  type StrideStylePatch,
} from '../../../motion/strideAdapter';
import { SliderNumericPair } from './StoryRightShared';

export interface StrideBlendPanelProps {
  characterName?: string;
  walkGait: StoryWalkGaitSettings;
  handling?: number;
  activeWalkPresetId?: string;
  activeIdlePresetId?: string;
  activeRunPresetId?: string;
  strideStyle?: Record<string, number>;
  defaultExpanded?: boolean;
  onApplyGait: (nextGait: StoryWalkGaitSettings) => void;
  onSelectWalkPreset?: (presetId: string) => void;
  onSelectIdlePreset?: (presetId: string) => void;
  onSelectRunPreset?: (presetId: string) => void;
  onChangeStrideStyle?: (nextStyle: Record<string, number>) => void;
  onFadeStrideStyle?: (patch: StrideStylePatch, seconds: number) => void;
  onChangeHandling?: (handling: number) => void;
}

const RUN_STYLE_PRESETS: Array<{ id: string; label: string; description: string }> = [
  { id: 'neutral', label: 'Neutral', description: 'Balanced run cadence and lean' },
  { id: 'heavy', label: 'Heavy', description: 'Grounded, weighted sprint with low bounce' },
  { id: 'nimble', label: 'Nimble', description: 'Quick, light-footed dart with forward lean' },
  { id: 'jaunty', label: 'Jaunty', description: 'Bouncy, eager, wide-arm sprint' },
  { id: 'wry', label: 'Wry', description: 'Reluctant unhurried jog' },
  { id: 'sneaky', label: 'Sneaky', description: 'Low-profile, quiet tiptoe dash' },
  { id: 'heroic', label: 'Heroic', description: 'Bold, chest-open heroic stride' },
];

const GROUP_HINTS: Record<string, string> = {
  Style: 'Attitude, flow, roll & weight bias',
  Build: 'Height & body proportions',
  Steps: 'Weight, footfall, cadence & bounce',
  Torso: 'Sway, twist, posture & arm swing',
  React: 'Turn lean, pace response & breath/gaze',
};

function sanitizeStylePatch(raw?: Record<string, number>): StrideStylePatch {
  if (!raw || typeof raw !== 'object') return {};
  const out: Record<string, number> = {};
  for (const [, entries] of STRIDE_GROUPS as unknown as Array<
    [string, ReadonlyArray<readonly [string, string, string, string]>]
  >) {
    for (const [key] of entries) {
      const val = raw[key];
      if (typeof val === 'number' && Number.isFinite(val)) {
        out[key] = val;
      }
    }
  }
  return out as StrideStylePatch;
}

function toPlainStyleRecord(style: StrideStyle): Record<string, number> {
  const out: Record<string, number> = {};
  for (const [key, val] of Object.entries(style)) {
    if (typeof val === 'number' && Number.isFinite(val)) {
      out[key] = Number(val.toFixed(key === 'height' ? 0 : 2));
    }
  }
  return out;
}

/**
 * Contextual Character Style & Full Stride Art-Direction panel.
 * Houses Walking Style (7), Idle Style (6), Run Style (7), all 5 official Stride v0.2.2
 * control groups (35 continuous sliders), and v4 `Stride-settings.json` import/export.
 */
export const StrideBlendPanel: React.FC<StrideBlendPanelProps> = ({
  characterName,
  walkGait,
  handling = 0.9,
  activeWalkPresetId,
  activeIdlePresetId,
  activeRunPresetId,
  strideStyle,
  defaultExpanded = true,
  onApplyGait,
  onSelectWalkPreset,
  onSelectIdlePreset,
  onSelectRunPreset,
  onChangeStrideStyle,
  onFadeStrideStyle,
  onChangeHandling,
}) => {
  const [expanded, setExpanded] = useState(defaultExpanded);
  const [internalWalkId, setInternalWalkId] = useState<string>(activeWalkPresetId ?? 'neutral');
  const [internalIdleId, setInternalIdleId] = useState<string>(activeIdlePresetId ?? 'calm');
  const [internalRunId, setInternalRunId] = useState<string>(activeRunPresetId ?? 'neutral');
  const [fadeSeconds, setFadeSeconds] = useState(0.4);
  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>({});
  const [showAdvancedSliders, setShowAdvancedSliders] = useState(false);
  const [localStyle, setLocalStyle] = useState<StrideStyle>(() =>
    normalizeStyle({
      ...storyWalkGaitToStridePatch(walkGait),
      ...sanitizeStylePatch(strideStyle),
    })
  );
  const [localHandling, setLocalHandling] = useState(handling);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const resolvedWalkId = activeWalkPresetId ?? internalWalkId;
  const resolvedIdleId = activeIdlePresetId ?? internalIdleId;
  const resolvedRunId = activeRunPresetId ?? internalRunId;

  // Keep local sliders synced when switching between characters contextually.
  useEffect(() => {
    setLocalStyle(
      normalizeStyle({
        ...storyWalkGaitToStridePatch(walkGait),
        ...sanitizeStylePatch(strideStyle),
      })
    );
  }, [characterName, strideStyle]);

  useEffect(() => {
    setLocalHandling(handling);
  }, [handling]);

  const activeWalkPreset = getStrideStylePreset(resolvedWalkId);
  const activeIdlePreset = getStrideIdleStylePreset(resolvedIdleId);

  const flashStatus = (msg: string) => {
    setStatusMsg(msg);
    window.setTimeout(() => setStatusMsg(null), 2200);
  };

  const applyPatch = (patch: StrideStylePatch, sec = fadeSeconds, nextWalkId?: string) => {
    const next = normalizeStyle({ ...localStyle, ...patch });
    setLocalStyle(next);
    if (nextWalkId) {
      setInternalWalkId(nextWalkId);
      onSelectWalkPreset?.(nextWalkId);
    }
    onChangeStrideStyle?.(toPlainStyleRecord(next));
    onFadeStrideStyle?.(patch, sec);
    onApplyGait(strideStyleToStoryWalkGait(next, walkGait));
  };

  const resetGroup = (groupKey: string, keys: string[]) => {
    const patch: Record<string, number> = {};
    for (const k of keys) {
      patch[k] = (STRIDE_DEFAULT_STYLE as unknown as Record<string, number>)[k] ?? 0;
    }
    applyPatch(patch as StrideStylePatch, fadeSeconds, 'custom');
    flashStatus(`Reset ${groupKey} controls`);
  };

  const countGroupOverrides = (keys: string[]): number => {
    let n = 0;
    for (const k of keys) {
      const def = (STRIDE_DEFAULT_STYLE as unknown as Record<string, number>)[k] ?? 0;
      const cur = (localStyle as unknown as Record<string, number>)[k] ?? def;
      if (Math.abs(cur - def) > (k === 'height' ? 0.5 : 0.02)) n += 1;
    }
    return n;
  };

  const totalOverrides = countGroupOverrides(
    (STRIDE_GROUPS as unknown as Array<
      [string, ReadonlyArray<readonly [string, string, string, string]>]
    >).flatMap(([, entries]) => entries.map(([k]) => k))
  );

  const handleExport = () => {
    const json = writeStyle(localStyle, { handling: localHandling });
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'Stride-settings.json';
    a.click();
    URL.revokeObjectURL(url);
    flashStatus('Exported Stride-settings.json');
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const text = await file.text();
      const raw = JSON.parse(text) as Record<string, unknown>;
      const patch = readStyle(text);
      applyPatch(patch, fadeSeconds, 'custom');
      if (typeof raw.handling === 'number' && Number.isFinite(raw.handling)) {
        const clamped = Math.max(0, Math.min(1, raw.handling));
        setLocalHandling(clamped);
        onChangeHandling?.(clamped);
      }
      flashStatus('Loaded Stride settings');
    } catch {
      flashStatus('Invalid Stride JSON');
    }
  };

  const styleSummary = `${activeWalkPreset.label.split(' ')[0]} · ${activeIdlePreset.shortLabel}`;
  const typedGroups = STRIDE_GROUPS as unknown as Array<
    [string, ReadonlyArray<readonly [StrideStyleKey, string, string, string]>]
  >;

  return (
    <div className="rounded-xl bg-[#D1E2CE]/65 dark:bg-[#0F1C14] border border-[#365B43] overflow-hidden">
      <button
        type="button"
        onClick={() => setExpanded((v) => !v)}
        className="w-full px-3 py-2 flex items-center justify-between gap-2 text-left hover:bg-[#365B43]/10 transition-colors"
      >
        <span className="inline-flex items-center gap-1.5 text-[11px] font-black uppercase tracking-wider text-slate-800 dark:text-[#E5ECE6] min-w-0">
          <SlidersHorizontal size={12} className="text-[#2BB673] shrink-0" />
          <span className="truncate">
            {characterName ? `${characterName} Style` : 'Character Style'}
          </span>
        </span>
        <span className="inline-flex items-center gap-1.5 text-[10px] font-bold text-slate-600 dark:text-[#8BA394] shrink-0">
          <span className="truncate max-w-[118px]">{styleSummary}</span>
          {expanded ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
        </span>
      </button>

      {expanded && (
        <div className="px-3 pb-3 pt-2 space-y-2.5 border-t border-[#365B43]/40">
          {/* 1. Walking Style Presets */}
          <div className="space-y-1">
            <div className="flex items-center justify-between text-[10px] font-black uppercase tracking-wider text-slate-700 dark:text-[#9CB0A3]">
              <span>Walking Style</span>
              <span className="font-bold normal-case text-[#208A56] dark:text-[#6EE7B7]">
                {resolvedWalkId === 'custom' ? 'Custom' : activeWalkPreset.label}
              </span>
            </div>
            <div className="grid grid-cols-2 gap-1">
              {STRIDE_STYLE_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  title={preset.description}
                  onClick={() => {
                    applyPatch(preset.style, fadeSeconds, preset.id);
                    if (typeof preset.handling === 'number') {
                      setLocalHandling(preset.handling);
                      onChangeHandling?.(preset.handling);
                    }
                  }}
                  className={`py-1.5 px-2 rounded-lg text-[10px] font-extrabold border truncate transition-colors ${
                    preset.id === 'neutral' ? 'col-span-2 text-center' : 'text-left'
                  } ${
                    resolvedWalkId === preset.id
                      ? 'bg-[#DEC37E] border-[#856A28] text-[#171C18]'
                      : 'bg-[#E6F0E4] dark:bg-[#15251B] border-[#365B43]/70 text-slate-800 dark:text-[#CBE0D2] hover:border-[#DEC37E]'
                  }`}
                >
                  {preset.label}
                </button>
              ))}
            </div>
          </div>

          {/* 2. Idle Style Presets */}
          <div className="space-y-1 pt-2 border-t border-[#365B43]/35">
            <div className="flex items-center justify-between text-[10px] font-black uppercase tracking-wider text-slate-700 dark:text-[#9CB0A3]">
              <span>Idle Style</span>
              <span className="font-bold normal-case text-[#208A56] dark:text-[#6EE7B7]">
                {activeIdlePreset.label}
              </span>
            </div>
            <div className="grid grid-cols-2 gap-1">
              {STRIDE_IDLE_STYLE_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  title={preset.description}
                  onClick={() => {
                    setInternalIdleId(preset.id);
                    onSelectIdlePreset?.(preset.id);
                  }}
                  className={`py-1.5 px-2 rounded-lg text-[10px] font-extrabold border text-left truncate transition-colors ${
                    resolvedIdleId === preset.id
                      ? 'bg-[#2BB673] border-[#1F8855] text-[#0B1710]'
                      : 'bg-[#E6F0E4] dark:bg-[#15251B] border-[#365B43]/70 text-slate-800 dark:text-[#CBE0D2] hover:border-[#2BB673]'
                  }`}
                >
                  {preset.label}
                </button>
              ))}
            </div>
          </div>

          {/* 3. Run Style Presets */}
          <div className="space-y-1 pt-2 border-t border-[#365B43]/35">
            <div className="flex items-center justify-between text-[10px] font-black uppercase tracking-wider text-slate-700 dark:text-[#9CB0A3]">
              <span>Run Style (Hold Shift)</span>
              <span className="font-bold normal-case text-[#4A7791] dark:text-[#93C5FD]">
                {RUN_STYLE_PRESETS.find((p) => p.id === resolvedRunId)?.label ?? 'Neutral'}
              </span>
            </div>
            <div className="grid grid-cols-4 gap-1">
              {RUN_STYLE_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  title={preset.description}
                  onClick={() => {
                    setInternalRunId(preset.id);
                    onSelectRunPreset?.(preset.id);
                    const matched = getStrideStylePreset(preset.id);
                    if (matched.runStyle) {
                      onFadeStrideStyle?.(matched.runStyle, fadeSeconds);
                    }
                  }}
                  className={`py-1 px-1 rounded-lg text-[9.5px] font-extrabold border truncate transition-colors ${
                    preset.id === 'neutral' ? 'col-span-2' : ''
                  } ${
                    resolvedRunId === preset.id
                      ? 'bg-[#6398B5]/30 border-[#6398B5] text-slate-900 dark:text-[#E0F2FE]'
                      : 'bg-[#E6F0E4] dark:bg-[#15251B] border-[#365B43]/70 text-slate-700 dark:text-[#CBE0D2]'
                  }`}
                >
                  {preset.label}
                </button>
              ))}
            </div>
          </div>

          {/* 4. Toggle All 35 Stride Art-Direction Controls */}
          <div className="pt-2 border-t border-[#365B43]/35 space-y-2">
            <button
              type="button"
              onClick={() => setShowAdvancedSliders((v) => !v)}
              className="w-full py-1.5 px-2.5 rounded-lg bg-[#E6F0E4] dark:bg-[#15251B] border border-[#365B43]/80 hover:border-[#DEC37E] flex items-center justify-between text-[10.5px] font-black text-slate-800 dark:text-[#E5ECE6] transition-colors"
            >
              <span className="inline-flex items-center gap-1.5">
                {showAdvancedSliders ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
                <span>Fine-Tune All 35 Stride Controls</span>
              </span>
              {totalOverrides > 0 && (
                <span className="px-1.5 py-0.5 rounded bg-[#DEC37E]/25 text-[#856A28] dark:text-[#DEC37E] text-[9.5px] font-extrabold">
                  {totalOverrides} tuned
                </span>
              )}
            </button>

            {showAdvancedSliders && (
              <div className="space-y-2">
                <div className="grid grid-cols-1 gap-1.5">
                  <SliderNumericPair
                    label="Fade Blend Time"
                    value={Number(fadeSeconds.toFixed(2))}
                    min={0.05}
                    max={1.2}
                    step={0.05}
                    unit="s"
                    onChange={(v) => setFadeSeconds(v)}
                  />
                  <SliderNumericPair
                    label="Handling (Response)"
                    value={Number(localHandling.toFixed(2))}
                    min={0}
                    max={1}
                    step={0.05}
                    onChange={(v) => {
                      setLocalHandling(v);
                      onChangeHandling?.(v);
                    }}
                  />
                </div>

                {/* All 5 official Stride v0.2.2 groups (35 continuous controls) */}
                <div className="space-y-1.5">
                  {typedGroups.map(([groupName, entries]) => {
                    const isOpen = Boolean(openGroups[groupName]);
                    const keys = entries.map(([k]) => k);
                    const tunedCount = countGroupOverrides(keys);
                    return (
                      <div
                        key={groupName}
                        className="rounded-lg bg-[#E6F0E4]/70 dark:bg-[#132118] border border-[#365B43]/60 overflow-hidden"
                      >
                        <button
                          type="button"
                          onClick={() =>
                            setOpenGroups((prev) => ({
                              ...prev,
                              [groupName]: !prev[groupName],
                            }))
                          }
                          className="w-full px-2.5 py-1.5 flex items-center justify-between gap-2 text-left hover:bg-[#365B43]/10 transition-colors"
                        >
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              {isOpen ? (
                                <ChevronDown size={12} className="text-[#2BB673] shrink-0" />
                              ) : (
                                <ChevronRight size={12} className="text-[#6B8A76] shrink-0" />
                              )}
                              <span className="text-[10.5px] font-black text-slate-900 dark:text-[#E5ECE6]">
                                {groupName}
                              </span>
                              <span className="text-[9.5px] font-semibold text-slate-500 dark:text-[#7E9285]">
                                ({entries.length})
                              </span>
                            </div>
                            {GROUP_HINTS[groupName] && !isOpen && (
                              <div className="text-[9px] text-slate-500 dark:text-[#7E9285] pl-4 truncate">
                                {GROUP_HINTS[groupName]}
                              </div>
                            )}
                          </div>
                          {tunedCount > 0 && (
                            <span className="text-[9px] font-black text-[#856A28] dark:text-[#DEC37E] shrink-0">
                              {tunedCount} set
                            </span>
                          )}
                        </button>

                        {isOpen && (
                          <div className="px-2.5 pb-2.5 pt-1.5 space-y-2 border-t border-[#365B43]/35">
                            {entries.map(([key, label, low, high]) => {
                              const isHeight = key === 'height';
                              const curVal = Number(
                                (localStyle[key] ?? (isHeight ? 175 : 0)).toFixed(isHeight ? 0 : 2)
                              );
                              return (
                                <div key={key} className="space-y-0.5">
                                  <SliderNumericPair
                                    label={label}
                                    value={curVal}
                                    min={isHeight ? 145 : -1}
                                    max={isHeight ? 207 : 1}
                                    step={isHeight ? 1 : 0.05}
                                    unit={isHeight ? 'cm' : undefined}
                                    onChange={(v) =>
                                      applyPatch({ [key]: v } as StrideStylePatch, fadeSeconds, 'custom')
                                    }
                                  />
                                  <div className="flex items-center justify-between text-[8.5px] font-semibold text-slate-500 dark:text-[#7E9285] px-0.5 -mt-0.5">
                                    <span>{low}</span>
                                    <span>{high}</span>
                                  </div>
                                </div>
                              );
                            })}
                            {tunedCount > 0 && (
                              <button
                                type="button"
                                onClick={() => resetGroup(groupName, keys)}
                                className="w-full py-1 rounded bg-[#D1E2CE]/70 dark:bg-[#0F1C14] border border-[#365B43]/60 text-[9.5px] font-bold text-slate-700 dark:text-[#9CB0A3] hover:text-slate-900 dark:hover:text-white inline-flex items-center justify-center gap-1"
                              >
                                <RotateCcw size={10} />
                                <span>Reset {groupName}</span>
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>

                {/* Import / Export Stride-settings.json (v4) */}
                <div className="grid grid-cols-2 gap-1.5 pt-0.5">
                  <button
                    type="button"
                    onClick={handleExport}
                    className="py-1.5 px-2 rounded-lg bg-[#E6F0E4] dark:bg-[#15251B] border border-[#365B43] text-[10px] font-extrabold text-slate-800 dark:text-[#CBE0D2] inline-flex items-center justify-center gap-1"
                  >
                    <Download size={11} />
                    <span>Export JSON</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="py-1.5 px-2 rounded-lg bg-[#E6F0E4] dark:bg-[#15251B] border border-[#365B43] text-[10px] font-extrabold text-slate-800 dark:text-[#CBE0D2] inline-flex items-center justify-center gap-1"
                  >
                    <Upload size={11} />
                    <span>Load JSON</span>
                  </button>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="application/json,.json"
                    className="hidden"
                    onChange={handleImportFile}
                  />
                </div>
              </div>
            )}
          </div>

          {statusMsg && (
            <div className="text-[10px] font-bold text-[#208A56] dark:text-[#6EE7B7]">
              {statusMsg}
            </div>
          )}

          <div className="text-[9.5px] text-slate-600 dark:text-[#8BA394] leading-snug">
            Saved per character · Powered by {STRIDE_ATTRIBUTION.name} v
            {STRIDE_ATTRIBUTION.version} ({STRIDE_ATTRIBUTION.license})
          </div>
        </div>
      )}
    </div>
  );
};
