import React, { useEffect, useMemo, useState } from 'react';
import { Layers, Paintbrush, RefreshCw, RotateCcw, Sparkles, Sun, Trash2 } from 'lucide-react';
import type {
  StoryPbrChannelGrade,
  StoryPbrChannelId,
  StoryPbrChannelPreview,
  StoryPbrMaterialSlot,
  StorySceneItem,
  StorySssPaintSession,
  StorySurfaceMicroPaintSession,
} from '../../../types/maker';
import {
  createDefaultSurfaceMicroPaintSettings,
  MICRO_FUR_PRESET_OPTIONS,
} from '../../../three/story/storySurfaceMicroPaint';
import {
  EMBOSSED_TAB_BASE,
  EMBOSSED_TAB_DARK,
  EMBOSSED_TAB_DARKER,
} from '../../world/DrawnWorldIcons';
import { SliderNumericPair } from './StoryRightShared';

const SSS_PAINT_TINT_SWATCHES = [
  { hex: '#FF7442', label: 'Warm Coral' },
  { hex: '#FFAA4C', label: 'Golden Ear' },
  { hex: '#F06A7E', label: 'Rosy Pink' },
  { hex: '#7BD45A', label: 'Leaf Green' },
];

interface StoryRightTexturePanelProps {
  sceneItem: StorySceneItem;
  inspectItemPbrChannels?: (itemId: string) => StoryPbrChannelPreview[];
  inspectItemPbrMaterials?: (itemId: string) => StoryPbrMaterialSlot[];
  onUpdateSceneItem: (id: string, patch: Partial<StorySceneItem>) => void;
  sssPaintSession?: StorySssPaintSession | null;
  onChangeSssPaintSession?: (session: StorySssPaintSession | null) => void;
  surfaceMicroPaintSession?: StorySurfaceMicroPaintSession | null;
  onChangeSurfaceMicroPaintSession?: (session: StorySurfaceMicroPaintSession | null) => void;
}

const DEFAULT_CHANNEL_FALLBACK: StoryPbrChannelPreview[] = [
  { id: 'map', label: 'Albedo / Color', hasTexture: false },
  { id: 'normalMap', label: 'Normal Map', hasTexture: false },
  { id: 'bumpMap', label: 'Bump Map', hasTexture: false },
  { id: 'roughnessMap', label: 'Matte / Roughness', hasTexture: false },
  { id: 'metalnessMap', label: 'Metalness', hasTexture: false },
  { id: 'alphaMap', label: 'Alpha Map', hasTexture: false },
  { id: 'aoMap', label: 'AO Map', hasTexture: false },
  { id: 'emissiveMap', label: 'Emissive Map', hasTexture: false },
];

export const StoryRightTexturePanel: React.FC<StoryRightTexturePanelProps> = ({
  sceneItem,
  inspectItemPbrChannels,
  inspectItemPbrMaterials,
  onUpdateSceneItem,
  sssPaintSession,
  onChangeSssPaintSession,
  surfaceMicroPaintSession,
  onChangeSurfaceMicroPaintSession,
}) => {
  const [materialSlots, setMaterialSlots] = useState<StoryPbrMaterialSlot[]>([]);
  const [selectedSlotKey, setSelectedSlotKey] = useState<string>('__all__');
  const [selectedChannel, setSelectedChannel] = useState<StoryPbrChannelId>('map');
  const [hoveredChannel, setHoveredChannel] = useState<StoryPbrChannelId | null>(null);

  const refreshChannels = () => {
    if (inspectItemPbrMaterials) {
      const slots = inspectItemPbrMaterials(sceneItem.id);
      if (slots.length > 0) {
        setMaterialSlots(slots);
        if (!slots.some((s) => s.key === selectedSlotKey)) {
          setSelectedSlotKey(slots[1]?.key ?? slots[0].key);
        }
        return;
      }
    }
    if (inspectItemPbrChannels) {
      const list = inspectItemPbrChannels(sceneItem.id);
      if (list.length > 0) {
        setMaterialSlots([{ key: '__all__', label: 'All Parts', channels: list }]);
      }
    }
  };

  useEffect(() => {
    refreshChannels();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sceneItem.id, sceneItem.textureStyle]);

  const activeSlot = useMemo(
    () =>
      materialSlots.find((s) => s.key === selectedSlotKey) ??
      materialSlots[0] ?? {
        key: '__all__',
        label: 'All Parts',
        channels: DEFAULT_CHANNEL_FALLBACK,
      },
    [materialSlots, selectedSlotKey]
  );

  const channels = activeSlot.channels.length > 0 ? activeSlot.channels : DEFAULT_CHANNEL_FALLBACK;

  const isGlobal = activeSlot.key === '__all__';
  const globalGrades = sceneItem.pbrChannelGrades ?? {};
  const materialGrades = sceneItem.pbrMaterialGrades ?? {};
  const currentSlotGrades = isGlobal ? globalGrades : materialGrades[activeSlot.key] ?? {};
  const activeGrade: StoryPbrChannelGrade = currentSlotGrades[selectedChannel] ?? {};
  const activeMeta =
    channels.find((c) => c.id === selectedChannel) ?? channels[0];

  const updateChannelGrade = (patch: Partial<StoryPbrChannelGrade>) => {
    if (isGlobal) {
      onUpdateSceneItem(sceneItem.id, {
        pbrChannelGrades: {
          ...globalGrades,
          [selectedChannel]: {
            ...activeGrade,
            ...patch,
          },
        },
      });
    } else {
      onUpdateSceneItem(sceneItem.id, {
        pbrMaterialGrades: {
          ...materialGrades,
          [activeSlot.key]: {
            ...currentSlotGrades,
            [selectedChannel]: {
              ...activeGrade,
              ...patch,
            },
          },
        },
      });
    }
  };

  const resetChannel = () => {
    if (isGlobal) {
      const next = { ...globalGrades };
      delete next[selectedChannel];
      onUpdateSceneItem(sceneItem.id, {
        pbrChannelGrades: Object.keys(next).length > 0 ? next : undefined,
      });
    } else {
      const nextSlot = { ...currentSlotGrades };
      delete nextSlot[selectedChannel];
      const nextAll = { ...materialGrades };
      if (Object.keys(nextSlot).length > 0) {
        nextAll[activeSlot.key] = nextSlot;
      } else {
        delete nextAll[activeSlot.key];
      }
      onUpdateSceneItem(sceneItem.id, {
        pbrMaterialGrades: Object.keys(nextAll).length > 0 ? nextAll : undefined,
      });
    }
  };

  const resetAllChannels = () => {
    onUpdateSceneItem(sceneItem.id, {
      pbrChannelGrades: undefined,
      pbrMaterialGrades: undefined,
    });
  };

  const buildPreviewFilter = (g: StoryPbrChannelGrade | undefined, chId: StoryPbrChannelId) => {
    if (!g || chId === 'normalMap') return undefined;
    const b = Math.max(0.05, 1 + (g.brightness ?? 0));
    const c = Math.max(0.05, 1 + (g.contrast ?? 0));
    const isColor = chId === 'map' || chId === 'emissiveMap';
    if (!isColor) return `brightness(${b}) contrast(${c})`;
    const h = g.hueDeg ?? 0;
    const s = Math.max(0, 1 + (g.saturation ?? 0));
    return `brightness(${b}) contrast(${c}) hue-rotate(${h}deg) saturate(${s})`;
  };

  const isGradeDirty = (g: StoryPbrChannelGrade | undefined) =>
    Boolean(
      g &&
        (Math.abs(g.brightness ?? 0) > 0.005 ||
          Math.abs(g.contrast ?? 0) > 0.005 ||
          Math.abs(g.hueDeg ?? 0) > 0.5 ||
          Math.abs(g.saturation ?? 0) > 0.005 ||
          (g.strength !== undefined && Math.abs(g.strength - 1) > 0.005))
    );

  const hasAnyEdits =
    Object.keys(globalGrades).length > 0 || Object.keys(materialGrades).length > 0;

  return (
    <div className="space-y-3">
      {/* Body Part / Material Selector */}
      {materialSlots.length > 1 && (
        <div className="p-2.5 rounded-xl bg-[#D1E2CE]/75 dark:bg-[#0F1C14] border-2 border-[#365B43] space-y-2">
          <div className="flex items-center justify-between gap-1">
            <span className="text-[10px] font-black uppercase tracking-wider text-emerald-900 dark:text-[#F3C454]">
              Body Part / Material ({materialSlots.length - 1})
            </span>
            <button
              type="button"
              onClick={refreshChannels}
              title="Refresh body part materials from 3D mesh"
              className="p-1 rounded bg-[#15251B] border border-[#365B43] text-[#9CB0A3] hover:text-[#F3C454]"
            >
              <RefreshCw size={10} />
            </button>
          </div>

          <select
            value={activeSlot.key}
            onChange={(e) => setSelectedSlotKey(e.target.value)}
            className="w-full px-2 py-1.5 rounded-lg bg-[#E6F0E4] dark:bg-[#15251B] border border-[#365B43] text-xs font-bold focus:outline-none"
          >
            {materialSlots.map((slot) => (
              <option key={slot.key} value={slot.key}>
                {slot.label}
              </option>
            ))}
          </select>

          <div className="flex flex-wrap gap-1 max-h-20 overflow-y-auto maker-scroll">
            {materialSlots.map((slot) => {
              const isSel = slot.key === activeSlot.key;
              const albedo = slot.channels.find((c) => c.id === 'map');
              const partEdited =
                slot.key === '__all__'
                  ? Object.keys(globalGrades).length > 0
                  : Boolean(materialGrades[slot.key] && Object.keys(materialGrades[slot.key]!).length > 0);
              return (
                <button
                  key={slot.key}
                  type="button"
                  onClick={() => setSelectedSlotKey(slot.key)}
                  className={`px-1.5 py-0.5 rounded text-[9px] font-extrabold border inline-flex items-center gap-1 ${
                    isSel
                      ? 'bg-[#F3C454] text-[#0B1710] border-[#D99B26]'
                      : partEdited
                      ? 'bg-[#15251B] text-[#4ADE80] border-[#4ADE80]/60'
                      : 'bg-[#15251B] text-[#C4D6CA] border-[#365B43]'
                  }`}
                >
                  {albedo?.solidHex && (
                    <span
                      className="w-2 h-2 rounded-full border border-black/40 shrink-0"
                      style={{ backgroundColor: albedo.solidHex }}
                    />
                  )}
                  <span className="truncate max-w-[110px]">{slot.label}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* PBR Channel Thumbnail Grid */}
      <div className="p-2.5 rounded-xl bg-[#D1E2CE]/75 dark:bg-[#0F1C14] border-2 border-[#365B43] space-y-2 relative">
        <div className="flex items-center justify-between gap-1">
          <div className="text-[11px] font-black uppercase tracking-wider text-emerald-900 dark:text-[#F3C454] flex items-center gap-1.5 truncate">
            <Layers size={12} className="shrink-0" />
            <span className="truncate">PBR Maps · {activeSlot.label}</span>
          </div>
        </div>

        {/* Magnified Hover Preview */}
        {(() => {
          const hovMeta = hoveredChannel
            ? channels.find((c) => c.id === hoveredChannel)
            : null;
          if (!hovMeta) return null;
          const hovGrade = currentSlotGrades[hovMeta.id];
          return (
            <div className="pointer-events-none absolute left-1/2 -translate-x-1/2 bottom-full mb-2 z-50 w-44 p-2 rounded-xl bg-[#0B1710]/95 border-2 border-[#F3C454] shadow-2xl space-y-1.5">
              <div className="w-full aspect-square rounded-lg overflow-hidden bg-[#101C14] border border-[#365B43] flex items-center justify-center">
                {hovMeta.thumbnailUrl ? (
                  <img
                    src={hovMeta.thumbnailUrl}
                    alt={hovMeta.label}
                    style={{ filter: buildPreviewFilter(hovGrade, hovMeta.id) }}
                    className="w-full h-full object-contain"
                  />
                ) : hovMeta.solidHex ? (
                  <div
                    style={{
                      backgroundColor: hovMeta.solidHex,
                      filter: buildPreviewFilter(hovGrade, hovMeta.id),
                    }}
                    className="w-full h-full"
                  />
                ) : (
                  <span className="text-xs font-bold text-[#9CB0A3]">
                    {hovMeta.valueLabel ?? 'No Map'}
                  </span>
                )}
              </div>
              <div className="text-[10px] font-black text-[#F3C454] truncate text-center">
                {hovMeta.label}
              </div>
            </div>
          );
        })()}

        <div className="grid grid-cols-4 gap-1.5">
          {channels.map((ch) => {
            const isSel = ch.id === selectedChannel;
            const chGrade = currentSlotGrades[ch.id];
            const dirty = isGradeDirty(chGrade);
            return (
              <button
                key={ch.id}
                type="button"
                onClick={() => setSelectedChannel(ch.id)}
                onMouseEnter={() => setHoveredChannel(ch.id)}
                onMouseLeave={() => setHoveredChannel((prev) => (prev === ch.id ? null : prev))}
                title={`${ch.label}${ch.hasTexture ? ' (Texture Map)' : ' (Procedural / Solid)'}`}
                className={`p-1 rounded-lg border-2 flex flex-col items-center gap-1 transition-all ${
                  isSel
                    ? 'bg-[#F3C454]/20 border-[#F3C454]'
                    : dirty
                    ? 'bg-[#15251B] border-[#4ADE80]/70'
                    : 'bg-[#E6F0E4]/75 dark:bg-[#0B1710] border-[#365B43]/80 hover:border-[#F3C454]/60'
                }`}
              >
                <div className="w-full aspect-square rounded overflow-hidden bg-[#101C14] border border-[#365B43]/60 flex items-center justify-center relative">
                  {ch.thumbnailUrl ? (
                    <img
                      src={ch.thumbnailUrl}
                      alt={ch.label}
                      style={{ filter: buildPreviewFilter(chGrade, ch.id) }}
                      className="w-full h-full object-cover"
                    />
                  ) : ch.solidHex ? (
                    <div
                      style={{
                        backgroundColor: ch.solidHex,
                        filter: buildPreviewFilter(chGrade, ch.id),
                      }}
                      className="w-full h-full"
                    />
                  ) : (
                    <span className="text-[8px] font-bold text-[#6E8677] text-center px-0.5 leading-tight">
                      {ch.valueLabel ?? 'None'}
                    </span>
                  )}
                  {dirty && (
                    <span className="absolute top-0.5 right-0.5 w-1.5 h-1.5 rounded-full bg-[#4ADE80]" />
                  )}
                </div>
                <span className="text-[9px] font-extrabold truncate max-w-full text-slate-800 dark:text-[#DCE8DC]">
                  {ch.label.split(' ')[0]}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Selected Channel Color & Value Grading Sliders */}
      <div className="p-2.5 rounded-xl bg-[#D1E2CE]/75 dark:bg-[#0F1C14] border-2 border-[#365B43] space-y-2.5">
        <div className="flex items-center justify-between gap-1.5">
          <div className="min-w-0">
            <div className="text-[11px] font-black uppercase tracking-wider text-emerald-900 dark:text-[#F3C454] truncate">
              {activeMeta?.label ?? 'Albedo / Color'}
            </div>
            <div className="text-[9px] text-slate-600 dark:text-[#9CB0A3] truncate">
              {activeMeta?.hasTexture
                ? 'Bitmap Texture Map'
                : activeMeta?.solidHex
                ? `Solid Color (${activeMeta.solidHex})`
                : activeMeta?.valueLabel ?? 'Procedural Channel'}
            </div>
          </div>
          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={resetChannel}
              className={`px-2 py-0.5 rounded-lg text-[10px] font-extrabold inline-flex items-center gap-1 ${EMBOSSED_TAB_BASE} ${EMBOSSED_TAB_DARK}`}
              title="Reset selected channel"
            >
              <RotateCcw size={10} />
              <span>Reset</span>
            </button>
            {hasAnyEdits && (
              <button
                type="button"
                onClick={resetAllChannels}
                className={`px-2 py-0.5 rounded-lg text-[10px] font-extrabold ${EMBOSSED_TAB_BASE} ${EMBOSSED_TAB_DARKER}`}
                title="Reset all PBR channels on all parts"
              >
                All
              </button>
            )}
          </div>
        </div>

        {/* Contextual controls tailored to the selected PBR channel */}
        {(() => {
          const isColorCh = selectedChannel === 'map' || selectedChannel === 'emissiveMap';
          const strengthMeta: { label: string; max: number; step: number } | null =
            selectedChannel === 'normalMap'
              ? { label: 'Relief Strength', max: 3, step: 0.05 }
              : selectedChannel === 'bumpMap'
              ? { label: 'Bump Strength', max: 3, step: 0.05 }
              : selectedChannel === 'aoMap'
              ? { label: 'AO Strength', max: 3, step: 0.05 }
              : selectedChannel === 'emissiveMap'
              ? { label: 'Glow Intensity', max: 4, step: 0.05 }
              : selectedChannel === 'roughnessMap'
              ? { label: 'Roughness Amount', max: 2, step: 0.02 }
              : selectedChannel === 'metalnessMap'
              ? { label: 'Metalness Amount', max: 2, step: 0.02 }
              : selectedChannel === 'alphaMap'
              ? { label: 'Opacity Amount', max: 1, step: 0.02 }
              : null;

          return (
            <>
              {strengthMeta && (
                <SliderNumericPair
                  label={strengthMeta.label}
                  value={activeGrade.strength ?? 1}
                  min={0}
                  max={strengthMeta.max}
                  step={strengthMeta.step}
                  unit="x"
                  onChange={(strength) => updateChannelGrade({ strength })}
                />
              )}

              {selectedChannel === 'normalMap' && (
                <p className="text-[10px] leading-snug text-slate-600 dark:text-[#9CB0A3]">
                  Scales surface depth directly on the 3D shader without altering the normal map’s blue-violet vector colors.
                </p>
              )}

              {selectedChannel !== 'normalMap' && (
                <>
                  <SliderNumericPair
                    label="Brightness"
                    value={activeGrade.brightness ?? 0}
                    min={-1}
                    max={1}
                    step={0.02}
                    onChange={(brightness) => updateChannelGrade({ brightness })}
                  />

                  <SliderNumericPair
                    label="Contrast"
                    value={activeGrade.contrast ?? 0}
                    min={-1}
                    max={1}
                    step={0.02}
                    onChange={(contrast) => updateChannelGrade({ contrast })}
                  />
                </>
              )}

              {isColorCh && (
                <>
                  <SliderNumericPair
                    label="Hue"
                    value={activeGrade.hueDeg ?? 0}
                    min={-180}
                    max={180}
                    step={1}
                    unit="°"
                    onChange={(hueDeg) => updateChannelGrade({ hueDeg })}
                  />

                  <SliderNumericPair
                    label="Saturation"
                    value={activeGrade.saturation ?? 0}
                    min={-1}
                    max={1}
                    step={0.02}
                    onChange={(saturation) => updateChannelGrade({ saturation })}
                  />
                </>
              )}
            </>
          );
        })()}
      </div>

      {/* Character-only Painted Matte & UV Micro-Fur Detail (above existing sculpted normals) */}
      {sceneItem.kind === 'character' && (() => {
        const smp = sceneItem.surfaceMicroPaint ?? createDefaultSurfaceMicroPaintSettings();
        const maskKeys = Object.keys(smp.masks ?? {});
        const hasMask = maskKeys.length > 0;
        const isPaintingThis = Boolean(
          surfaceMicroPaintSession && surfaceMicroPaintSession.itemId === sceneItem.id
        );
        const smpEnabled = Boolean(sceneItem.surfaceMicroPaint ? smp.enabled : false);
        const isMatteOnlyPreset = smp.preset === 'matteOnly';

        const updateSmp = (patch: Partial<NonNullable<StorySceneItem['surfaceMicroPaint']>>) => {
          onUpdateSceneItem(sceneItem.id, {
            surfaceMicroPaint: {
              ...createDefaultSurfaceMicroPaintSettings(),
              ...(sceneItem.surfaceMicroPaint ?? {}),
              ...patch,
            },
          });
        };

        return (
          <div className="p-2.5 rounded-xl bg-[#D1E2CE]/75 dark:bg-[#0F1C14] border-2 border-[#365B43] space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 min-w-0">
                <Sparkles size={12} className="text-[#2BB673] shrink-0" />
                <span className="text-[11px] font-black uppercase tracking-wider text-emerald-900 dark:text-[#F3C454] truncate">
                  Matte &amp; Micro-Fur
                </span>
                {hasMask && (
                  <span
                    className="w-2 h-2 rounded-full bg-[#2BB673] shrink-0"
                    title="Painted matte / micro-fur active"
                  />
                )}
              </div>
              <label className="inline-flex items-center gap-1 text-[10px] font-bold text-slate-700 dark:text-[#C4D6CA] cursor-pointer shrink-0">
                <input
                  type="checkbox"
                  checked={smpEnabled}
                  onChange={(e) => updateSmp({ enabled: e.target.checked })}
                  className="accent-[#2BB673]"
                />
                <span>On</span>
              </label>
            </div>

            <div className="flex items-center gap-1.5">
              {onChangeSurfaceMicroPaintSession && (
                <button
                  type="button"
                  onClick={() => {
                    if (isPaintingThis) {
                      onChangeSurfaceMicroPaintSession(null);
                    } else {
                      if (!smpEnabled) {
                        updateSmp({ enabled: true });
                      }
                      onChangeSurfaceMicroPaintSession({
                        itemId: sceneItem.id,
                        mode: isMatteOnlyPreset ? 'matte' : 'matteFur',
                        radius: 0.055,
                        symmetry: true,
                        flow: 0.72,
                      });
                    }
                  }}
                  className={`flex-1 py-1.5 px-2.5 rounded-lg text-[10.5px] font-extrabold inline-flex items-center justify-center gap-1.5 border transition-colors ${
                    isPaintingThis
                      ? 'bg-[#2BB673] text-[#0D1A13] border-[#52D995]'
                      : 'bg-[#15251B] text-[#52D995] border-[#365B43] hover:border-[#2BB673]'
                  }`}
                >
                  <Paintbrush size={11} />
                  <span>{isPaintingThis ? 'Done Painting' : 'Paint Matte / Micro-Fur'}</span>
                </button>
              )}
              {hasMask && (
                <button
                  type="button"
                  onClick={() => updateSmp({ masks: {} })}
                  title="Clear painted matte & micro-fur"
                  className={`px-2 py-1.5 rounded-lg text-[10px] font-extrabold inline-flex items-center gap-1 ${EMBOSSED_TAB_BASE} ${EMBOSSED_TAB_DARK}`}
                >
                  <Trash2 size={10} />
                  <span>Clear</span>
                </button>
              )}
            </div>

            <div className="grid grid-cols-2 gap-1">
              {MICRO_FUR_PRESET_OPTIONS.map((opt) => {
                const active = smp.preset === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    title={opt.blurb}
                    onClick={() =>
                      updateSmp({
                        enabled: true,
                        preset: opt.id,
                        tileScale: opt.defaultTileScale,
                        microDepth: opt.defaultMicroDepth,
                        matteTarget: opt.defaultMatteTarget,
                      })
                    }
                    className={`px-2 py-1 rounded-lg text-[10px] font-bold border text-left truncate transition-colors ${
                      active
                        ? 'bg-[#2BB673]/25 text-emerald-950 dark:text-[#7CE8B1] border-[#2BB673]'
                        : 'bg-[#E2EDE0]/80 dark:bg-[#16261C] text-slate-700 dark:text-[#B5C7BC] border-[#365B43]/50 hover:border-[#2BB673]/70'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>

            <SliderNumericPair
              label="Matte Softness"
              value={Math.round((smp.matteTarget ?? 0.94) * 100)}
              min={65}
              max={100}
              step={1}
              unit="%"
              onChange={(pct) => updateSmp({ matteTarget: pct / 100, enabled: true })}
            />

            {!isMatteOnlyPreset && (
              <>
                <SliderNumericPair
                  label="Fur Fineness"
                  value={smp.tileScale ?? 34}
                  min={8}
                  max={64}
                  step={1}
                  unit="x"
                  onChange={(tileScale) => updateSmp({ tileScale, enabled: true })}
                />
                <SliderNumericPair
                  label="Micro Depth"
                  value={smp.microDepth ?? 0.85}
                  min={0}
                  max={2}
                  step={0.05}
                  unit="x"
                  onChange={(microDepth) => updateSmp({ microDepth, enabled: true })}
                />
              </>
            )}

            {!hasMask && (
              <p className="text-[9.5px] leading-snug text-slate-600 dark:text-[#9CB0A3]">
                Brush directly onto Nigel&apos;s muzzle or cheeks with L/R symmetry to knock down shine and layer fine UV micro-fur right over his sculpted normals.
              </p>
            )}
          </div>
        );
      })()}

      {/* Character-only Painted Backlit SSS Glow (ears, snout, fingers) */}
      {sceneItem.kind === 'character' && (() => {
        const sss = sceneItem.sssPaint;
        const maskKeys = Object.keys(sss?.masks ?? {});
        const hasMask = maskKeys.length > 0;
        const isPaintingThis = Boolean(sssPaintSession && sssPaintSession.itemId === sceneItem.id);
        const sssEnabled = Boolean(sss?.enabled);
        const sssStrength = sss?.strength ?? 1.25;
        const sssTint = sss?.tint ?? '#FF7442';

        const updateSss = (patch: Partial<NonNullable<StorySceneItem['sssPaint']>>) => {
          onUpdateSceneItem(sceneItem.id, {
            sssPaint: {
              enabled: sss?.enabled ?? true,
              strength: sss?.strength ?? 1.25,
              tint: sss?.tint ?? '#FF7442',
              masks: sss?.masks ?? {},
              ...patch,
            },
          });
        };

        return (
          <div className="p-2.5 rounded-xl bg-[#D1E2CE]/75 dark:bg-[#0F1C14] border-2 border-[#365B43] space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 min-w-0">
                <Sun size={12} className="text-[#F97316] shrink-0" />
                <span className="text-[11px] font-black uppercase tracking-wider text-emerald-900 dark:text-[#F3C454] truncate">
                  Translucent Glow (SSS)
                </span>
                {hasMask && (
                  <span
                    className="w-2 h-2 rounded-full bg-[#F97316] shrink-0"
                    title="Painted translucent area active"
                  />
                )}
              </div>
              <label className="inline-flex items-center gap-1 text-[10px] font-bold text-slate-700 dark:text-[#C4D6CA] cursor-pointer shrink-0">
                <input
                  type="checkbox"
                  checked={sssEnabled}
                  onChange={(e) => updateSss({ enabled: e.target.checked })}
                  className="accent-[#F97316]"
                />
                <span>On</span>
              </label>
            </div>

            <div className="flex items-center gap-1.5">
              {onChangeSssPaintSession && (
                <button
                  type="button"
                  onClick={() => {
                    if (isPaintingThis) {
                      onChangeSssPaintSession(null);
                    } else {
                      if (!sssEnabled) {
                        updateSss({ enabled: true });
                      }
                      onChangeSssPaintSession({
                        itemId: sceneItem.id,
                        mode: 'paint',
                        radius: 0.08,
                        symmetry: true,
                        showMask: true,
                      });
                    }
                  }}
                  className={`flex-1 py-1.5 px-2.5 rounded-lg text-[10.5px] font-extrabold inline-flex items-center justify-center gap-1.5 border transition-colors ${
                    isPaintingThis
                      ? 'bg-[#F97316] text-white border-[#EA580C]'
                      : 'bg-[#15251B] text-[#F3C454] border-[#365B43] hover:border-[#F97316]'
                  }`}
                >
                  <Paintbrush size={11} />
                  <span>{isPaintingThis ? 'Done Painting' : 'Paint Ears / Skin'}</span>
                </button>
              )}
              {hasMask && (
                <button
                  type="button"
                  onClick={() => updateSss({ masks: {} })}
                  title="Clear painted SSS mask"
                  className={`px-2 py-1.5 rounded-lg text-[10px] font-extrabold inline-flex items-center gap-1 ${EMBOSSED_TAB_BASE} ${EMBOSSED_TAB_DARK}`}
                >
                  <Trash2 size={10} />
                  <span>Clear</span>
                </button>
              )}
            </div>

            <SliderNumericPair
              label="Backlight Strength"
              value={sssStrength}
              min={0}
              max={2.5}
              step={0.05}
              unit="x"
              onChange={(strength) => updateSss({ strength, enabled: strength > 0.01 })}
            />

            <div className="flex items-center justify-between gap-2">
              <span className="text-[10px] font-bold text-slate-700 dark:text-[#C4D6CA]">
                Glow Tint
              </span>
              <div className="flex items-center gap-1.5">
                {SSS_PAINT_TINT_SWATCHES.map((sw) => {
                  const active = sssTint.toLowerCase() === sw.hex.toLowerCase();
                  return (
                    <button
                      key={sw.hex}
                      type="button"
                      title={sw.label}
                      onClick={() => updateSss({ tint: sw.hex })}
                      style={{ backgroundColor: sw.hex }}
                      className={`w-4 h-4 rounded-full border transition-transform ${
                        active
                          ? 'border-white scale-110 ring-1 ring-[#F97316]'
                          : 'border-black/40 opacity-85 hover:opacity-100'
                      }`}
                    />
                  );
                })}
                <input
                  type="color"
                  value={sssTint}
                  onChange={(e) => updateSss({ tint: e.target.value })}
                  title="Custom SSS glow tint"
                  className="w-5 h-5 rounded cursor-pointer bg-transparent border-0 p-0"
                />
              </div>
            </div>

            {!hasMask && (
              <p className="text-[9.5px] leading-snug text-slate-600 dark:text-[#9CB0A3]">
                Brush directly onto ears, snout, or thin edges so sunlight glows softly through them from behind. Moves with animation at near-zero GPU cost.
              </p>
            )}
          </div>
        );
      })()}
    </div>
  );
};
