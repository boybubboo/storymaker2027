import React, { useRef, useState } from 'react';
import { Download, SlidersHorizontal, Upload, ChevronDown, ChevronRight } from 'lucide-react';
import type { StoryWalkGaitSettings } from '../../../types/maker';
import {
  STRIDE_ATTRIBUTION,
  STRIDE_STYLE_PRESETS,
  normalizeStyle,
  readStyle,
  strideStyleToStoryWalkGait,
  storyWalkGaitToStridePatch,
  writeStyle,
  type StrideStyle,
  type StrideStylePatch,
} from '../../../motion/strideAdapter';
import { SliderNumericPair } from './StoryRightShared';

export interface StrideBlendPanelProps {
  walkGait: StoryWalkGaitSettings;
  handling?: number;
  onApplyGait: (nextGait: StoryWalkGaitSettings) => void;
  onFadeStrideStyle?: (patch: StrideStylePatch, seconds: number) => void;
  onChangeHandling?: (handling: number) => void;
}

const SLIDER_KEYS: Array<{
  key: 'weight' | 'stride' | 'swing' | 'cadence' | 'footwork' | 'height';
  label: string;
  min: number;
  max: number;
  step: number;
  unit?: string;
}> = [
  { key: 'weight', label: 'Weight', min: -1, max: 1, step: 0.05 },
  { key: 'stride', label: 'Stride Length', min: -1, max: 1, step: 0.05 },
  { key: 'swing', label: 'Arm Swing', min: -1, max: 1, step: 0.05 },
  { key: 'cadence', label: 'Cadence', min: -1, max: 1, step: 0.05 },
  { key: 'footwork', label: 'Light Feet', min: -1, max: 1, step: 0.05 },
  { key: 'height', label: 'Height', min: 145, max: 207, step: 1, unit: 'cm' },
];

/**
 * Compact collapsible Stride Style & Preset Blend panel.
 * Directly reads/writes `Stride-settings.json` via Stride's MIT `readStyle` / `writeStyle`
 * and bridges live blends into Story Mode's `walkGait` without cluttering the viewport.
 */
export const StrideBlendPanel: React.FC<StrideBlendPanelProps> = ({
  walkGait,
  handling = 0.9,
  onApplyGait,
  onFadeStrideStyle,
  onChangeHandling,
}) => {
  const [expanded, setExpanded] = useState(false);
  const [activePresetId, setActivePresetId] = useState<string>('neutral');
  const [fadeSeconds, setFadeSeconds] = useState(0.4);
  const [localStyle, setLocalStyle] = useState<StrideStyle>(() =>
    normalizeStyle(storyWalkGaitToStridePatch(walkGait))
  );
  const [localHandling, setLocalHandling] = useState(handling);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const flashStatus = (msg: string) => {
    setStatusMsg(msg);
    window.setTimeout(() => setStatusMsg(null), 2200);
  };

  const applyPatch = (patch: StrideStylePatch, sec = fadeSeconds, presetId?: string) => {
    const next = normalizeStyle({ ...localStyle, ...patch });
    setLocalStyle(next);
    if (presetId) setActivePresetId(presetId);
    onFadeStrideStyle?.(patch, sec);
    onApplyGait(strideStyleToStoryWalkGait(next, walkGait));
  };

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

  return (
    <div className="rounded-xl bg-[#D1E2CE]/55 dark:bg-[#0F1C14] border border-[#365B43]/80 overflow-hidden">
      <button
        type="button"
        onClick={() => setExpanded((v) => !v)}
        className="w-full px-3 py-2 flex items-center justify-between gap-2 text-left hover:bg-[#365B43]/10 transition-colors"
      >
        <span className="inline-flex items-center gap-1.5 text-[11px] font-black uppercase tracking-wider text-slate-800 dark:text-[#E5ECE6]">
          <SlidersHorizontal size={12} className="text-[#2BB673]" />
          <span>Stride Style &amp; Blend</span>
        </span>
        <span className="inline-flex items-center gap-1 text-[9.5px] font-bold text-slate-600 dark:text-[#8BA394]">
          <span>{STRIDE_ATTRIBUTION.license}</span>
          {expanded ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
        </span>
      </button>

      {expanded && (
        <div className="px-3 pb-3 pt-1 space-y-2.5 border-t border-[#365B43]/40">
          {/* Curated Stride Presets */}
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
                className={`py-1 px-2 rounded-lg text-[10px] font-extrabold border truncate transition-colors ${
                  activePresetId === preset.id
                    ? 'bg-[#DEC37E] border-[#856A28] text-[#171C18]'
                    : 'bg-[#E6F0E4] dark:bg-[#15251B] border-[#365B43]/70 text-slate-800 dark:text-[#CBE0D2]'
                }`}
              >
                {preset.label}
              </button>
            ))}
          </div>

          <SliderNumericPair
            label="Fade Blend Time"
            value={Number(fadeSeconds.toFixed(2))}
            min={0.05}
            max={1.2}
            step={0.05}
            unit="s"
            onChange={(v) => setFadeSeconds(v)}
          />

          <div className="space-y-1.5">
            {SLIDER_KEYS.map((spec) => (
              <SliderNumericPair
                key={spec.key}
                label={spec.label}
                value={Number((localStyle[spec.key] ?? 0).toFixed(spec.key === 'height' ? 0 : 2))}
                min={spec.min}
                max={spec.max}
                step={spec.step}
                unit={spec.unit}
                onChange={(v) => applyPatch({ [spec.key]: v }, fadeSeconds, 'custom')}
              />
            ))}
            <SliderNumericPair
              label="Handling"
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

          {/* Import / Export Stride-settings.json */}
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

          {statusMsg && (
            <div className="text-[10px] font-bold text-[#208A56] dark:text-[#6EE7B7]">
              {statusMsg}
            </div>
          )}

          <div className="text-[9.5px] text-slate-600 dark:text-[#8BA394] leading-snug">
            Powered by {STRIDE_ATTRIBUTION.name} v{STRIDE_ATTRIBUTION.version} by{' '}
            {STRIDE_ATTRIBUTION.author} ({STRIDE_ATTRIBUTION.license})
          </div>
        </div>
      )}
    </div>
  );
};
