import React, { useEffect, useMemo, useState } from 'react';
import {
  Copy,
  Crosshair,
  Layers,
  Move,
  RotateCcw,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import type {
  ScatterItem,
  ScatterMaterialOverride,
  ScatterPartMaterialOverride,
  SurfaceTextureSettings,
} from '../../../types/maker';
import {
  getScatterDisplayMeta,
  hasActiveScatterMaterialOverride,
  isPartOverrideActive,
} from '../../../three/world/scatterMaterialOverride';
import { sampleTerrainHeight } from '../../../utils/terrain';
import { publishGuidanceFromControlEvent } from '../../../utils/storage/editorPrefs';
import { SurfaceTextureControls } from '../SurfaceTextureControls';
import type { WorldInspectorPanelContext } from './worldInspectorShared';

interface WorldScatterInspectorPanelProps {
  ctx: Pick<WorldInspectorPanelContext, 'store' | 'terrain' | 'asideScrollClass' | 'controlHintBadge'>;
  item: ScatterItem;
  onClose?: () => void;
  onFocusCamera?: (item: ScatterItem) => void;
  onDeleteItem?: (id: string) => void;
  embedded?: boolean;
}

type ScatterInspectorTab = 'texture' | 'transform';

const NEARBY_CLUSTER_RADIUS = 2.5;

const PART_SWATCH_PALETTES: Record<string, string[]> = {
  head: ['#4A2818', '#6B361F', '#8A4E27', '#382018', '#9D6938', '#5E3830'],
  stems: ['#4E7A3B', '#6E8F43', '#8B9A4A', '#3B6435', '#A9924A', '#6B7C54'],
  bark: ['#5E4938', '#7A624D', '#4A3A2E', '#8A7864', '#695C4C', '#3F342A'],
  endGrain: ['#C7A67A', '#A8875B', '#D9BE94', '#8F6E47', '#B59B78', '#7D6040'],
  inner: ['#4B3B2D', '#3A2E24', '#634E3C', '#2E251E', '#755D47', '#544639'],
  canopy: ['#477B3E', '#6B9944', '#C47B2B', '#B84A32', '#335E3A', '#D9A73E'],
  petals: ['#E87A88', '#F2B84B', '#F5EFE6', '#B380DB', '#6CA3EB', '#E86F51'],
  cap: ['#C2553E', '#4F77B8', '#D99B38', '#8D5BA8', '#8B6244', '#E4C89D'],
  stem: ['#E4DAC8', '#C9B99F', '#B2A188', '#F2ECE1', '#9C8B72', '#D8C7AE'],
  default: ['#7A7265', '#5C7A47', '#8F6D4B', '#68737A', '#A68856', '#4E5748'],
};

interface QuickSliderProps {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  display: string;
  onChange: (next: number) => void;
}

const QuickSlider: React.FC<QuickSliderProps> = ({
  label,
  value,
  min,
  max,
  step,
  display,
  onChange,
}) => (
  <div className="space-y-1">
    <div className="flex items-center justify-between gap-2 text-[11px] font-semibold">
      <span className="text-[#4F5A51] dark:text-[#C8D2C9]">{label}</span>
      <span className="font-mono tabular-nums text-[10px] text-[#5D695F] dark:text-[#98A49A]">
        {display}
      </span>
    </div>
    <input
      type="range"
      min={min}
      max={max}
      step={step}
      value={value}
      onChange={(e) => onChange(Number(e.target.value))}
      style={{ accentColor: '#DEC37E' }}
      className="w-full h-1.5 cursor-pointer"
    />
  </div>
);

export const WorldScatterInspectorPanel: React.FC<WorldScatterInspectorPanelProps> = ({
  ctx,
  item,
  onClose,
  onFocusCamera,
  onDeleteItem,
  embedded = false,
}) => {
  const { store, terrain, asideScrollClass, controlHintBadge } = ctx;
  const meta = useMemo(() => getScatterDisplayMeta(item), [item]);
  const [activeTab, setActiveTab] = useState<ScatterInspectorTab>('texture');
  const [activePartId, setActivePartId] = useState<string>(meta.parts[0]?.id ?? 'all');
  const [copiedCount, setCopiedCount] = useState<number | null>(null);

  useEffect(() => {
    if (!meta.parts.some((p) => p.id === activePartId)) {
      setActivePartId(meta.parts[0]?.id ?? 'all');
    }
  }, [meta, activePartId]);

  useEffect(() => {
    setCopiedCount(null);
  }, [item.id]);

  const activePart =
    meta.parts.find((p) => p.id === activePartId) ??
    meta.parts[0] ?? {
      id: 'all',
      label: 'Surface',
      defaultSlot: 'rocks' as const,
      defaultSwatch: '#868980',
      defaultRoughness: 0.78,
    };

  const currentOverride: ScatterMaterialOverride = item.materialOverride ?? { parts: {} };
  const partOv: ScatterPartMaterialOverride = currentOverride.parts[activePart.id] ?? {};
  const isCustomized = hasActiveScatterMaterialOverride(item);

  const nearbySameKind = useMemo(() => {
    return terrain.scatter.filter((other) => {
      if (other.id === item.id) return false;
      if (other.kind !== item.kind) return false;
      if ((other.botanicalPresetId ?? '') !== (item.botanicalPresetId ?? '')) return false;
      return Math.hypot(other.x - item.x, other.z - item.z) <= NEARBY_CLUSTER_RADIUS;
    });
  }, [terrain.scatter, item]);

  const patchPartOverride = (
    updater: (cur: ScatterPartMaterialOverride) => ScatterPartMaterialOverride,
    recordUndo = false
  ) => {
    store.updateScatterItem(
      item.id,
      (curItem: ScatterItem) => {
        const curOv = curItem.materialOverride ?? { parts: {} };
        const curParts: Record<string, ScatterPartMaterialOverride> = { ...curOv.parts };
        const nextPart = updater(curParts[activePart.id] ?? {});
        if (isPartOverrideActive(nextPart)) {
          curParts[activePart.id] = nextPart;
        } else {
          delete curParts[activePart.id];
        }
        const hasAnyParts = Object.keys(curParts).length > 0;
        return {
          ...curItem,
          materialOverride: hasAnyParts ? { parts: curParts } : undefined,
        };
      },
      recordUndo,
      `tweak ${meta.label.toLowerCase()} surface`
    );
  };

  const handleResetPart = () => {
    patchPartOverride(() => ({}), true);
  };

  const handleResetAll = () => {
    store.updateScatterItem(
      item.id,
      (curItem: ScatterItem) => ({
        ...curItem,
        materialOverride: undefined,
      }),
      true,
      `reset ${meta.label.toLowerCase()} look`
    );
  };

  const handleCopyLookToNearby = () => {
    if (nearbySameKind.length === 0 || !item.materialOverride) return;
    const clonedOverride: ScatterMaterialOverride = JSON.parse(
      JSON.stringify(item.materialOverride)
    );
    const idSet = new Set(nearbySameKind.map((n) => n.id));
    store.updateScatterItemsBatch(
      (candidate: ScatterItem) => idSet.has(candidate.id),
      (curItem: ScatterItem) => ({
        ...curItem,
        materialOverride: JSON.parse(JSON.stringify(clonedOverride)),
      }),
      true,
      `apply look to ${idSet.size} nearby ${meta.label.toLowerCase()}`
    );
    setCopiedCount(idSet.size);
    window.setTimeout(() => setCopiedCount(null), 2200);
  };

  const handleFocusCamera = () => {
    if (onFocusCamera) {
      onFocusCamera(item);
      return;
    }
    const gy = sampleTerrainHeight(terrain, item.x, item.z);
    const dist = Math.max(4.5, Math.min(14, item.size * 5.2));
    store.focusCameraOnWorldPoint({
      id: item.id,
      x: item.x,
      y: gy + Math.max(0.6, item.size * 0.75),
      z: item.z,
      distance: dist,
    });
  };

  const handleDelete = () => {
    if (onDeleteItem) {
      onDeleteItem(item.id);
      return;
    }
    store.deleteScatterItem(item.id);
  };

  const swatches =
    PART_SWATCH_PALETTES[activePart.id] ??
    (item.kind === 'rock' ? PART_SWATCH_PALETTES.default : PART_SWATCH_PALETTES.stems);

  const tintHex = partOv.tintHex ?? activePart.defaultSwatch ?? swatches[0];
  const tintStrength = partOv.tintStrength ?? 0;
  const bumpStrength = partOv.bumpStrength ?? 0;
  const roughnessVal = partOv.roughness ?? activePart.defaultRoughness ?? 0.72;
  const brightnessVal = partOv.brightness ?? 0;
  const degVal = Math.round((((item.rotation * 180) / Math.PI) % 360 + 360) % 360);

  return (
    <aside
      onPointerDownCapture={(e) => publishGuidanceFromControlEvent(e, controlHintBadge)}
      onFocusCapture={(e) => publishGuidanceFromControlEvent(e, controlHintBadge)}
      className={embedded ? 'space-y-3' : asideScrollClass}
    >
      {/* Clean Contextual Header */}
      <div className="flex items-start justify-between gap-2 pb-2 border-b border-[#8AA691]/40 dark:border-[#2E4836]">
        <div className="min-w-0">
          <h3 className="text-[14px] font-bold tracking-tight text-[#1E3124] dark:text-[#EDF4EE] truncate">
            {meta.label}
          </h3>
          <p className="text-[11px] font-medium text-[#54685A] dark:text-[#96AE9D] truncate">
            {meta.subtitle}
            {isCustomized ? ' · Custom Look' : ''}
          </p>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={handleFocusCamera}
            title="Frame object in camera"
            className="p-1.5 rounded-lg text-[#36523F] dark:text-[#B9CCB8] hover:bg-black/10 dark:hover:bg-white/10 transition-colors cursor-pointer"
          >
            <Crosshair className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => (onClose ? onClose() : store.setSelectedScatterId(null))}
            title="Deselect object"
            className="p-1.5 rounded-lg text-[#36523F] dark:text-[#B9CCB8] hover:bg-black/10 dark:hover:bg-white/10 transition-colors cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Primary Mode Tabs: Texture | Transform */}
      <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-black/[0.06] dark:bg-white/[0.06]">
        <button
          type="button"
          onClick={() => setActiveTab('texture')}
          className={`flex items-center justify-center gap-1.5 py-1.5 rounded-lg text-[11px] font-bold transition-colors cursor-pointer ${
            activeTab === 'texture'
              ? 'bg-[#2E4B38] text-[#F5ECD5] shadow-sm'
              : 'text-[#425A49] dark:text-[#A9BCB0] hover:bg-black/[0.05] dark:hover:bg-white/[0.05]'
          }`}
        >
          <Layers className="w-3.5 h-3.5" />
          Texture
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('transform')}
          className={`flex items-center justify-center gap-1.5 py-1.5 rounded-lg text-[11px] font-bold transition-colors cursor-pointer ${
            activeTab === 'transform'
              ? 'bg-[#2E4B38] text-[#F5ECD5] shadow-sm'
              : 'text-[#425A49] dark:text-[#A9BCB0] hover:bg-black/[0.05] dark:hover:bg-white/[0.05]'
          }`}
        >
          <Move className="w-3.5 h-3.5" />
          Transform
        </button>
      </div>

      {activeTab === 'texture' ? (
        <div className="space-y-4">
          {/* Contextual Part Switcher (only rendered for multi-part props like Cattails, Logs, Trees, Flowers) */}
          {meta.parts.length > 1 && (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-bold uppercase tracking-wider text-[#54685A] dark:text-[#90A897]">
                  Surface Part
                </span>
                {isPartOverrideActive(partOv) && (
                  <button
                    type="button"
                    onClick={handleResetPart}
                    className="text-[10px] font-semibold text-[#54685A] dark:text-[#A4B9AA] hover:text-[#1E3124] dark:hover:text-white cursor-pointer"
                  >
                    Reset part
                  </button>
                )}
              </div>
              <div
                className="grid gap-1"
                style={{ gridTemplateColumns: `repeat(${Math.min(3, meta.parts.length)}, minmax(0, 1fr))` }}
              >
                {meta.parts.map((part) => {
                  const selected = part.id === activePart.id;
                  const edited = isPartOverrideActive(currentOverride.parts[part.id]);
                  return (
                    <button
                      key={part.id}
                      type="button"
                      onClick={() => setActivePartId(part.id)}
                      className={`px-2 py-1.5 rounded-lg text-[11px] font-semibold border transition-colors cursor-pointer truncate ${
                        selected
                          ? 'bg-[#DEC37E]/25 border-[#C7A757] text-[#1E3124] dark:text-[#F6E8C1]'
                          : 'bg-white/40 dark:bg-white/[0.04] border-[#8AA691]/40 dark:border-[#2E4836] text-[#455B4C] dark:text-[#B4C4B8] hover:bg-white/70 dark:hover:bg-white/[0.08]'
                      }`}
                    >
                      {part.label}
                      {edited ? ' •' : ''}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Instant Surface Color & Tactile Bump Relief */}
          <div className="rounded-xl p-3 space-y-3 bg-white/45 dark:bg-black/25 border border-[#8AA691]/45 dark:border-[#2D4735]">
            <div className="flex items-center gap-1.5 text-[11px] font-bold text-[#263C2D] dark:text-[#DFEAE1]">
              <Sparkles className="w-3.5 h-3.5 text-[#B8943F] dark:text-[#DEC37E]" />
              <span>Color &amp; Relief</span>
            </div>

            {/* Color Tint Row */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-[11px] font-semibold">
                <span className="text-[#4F5A51] dark:text-[#C8D2C9]">Color Tint</span>
                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                  <span className="font-mono text-[10px] uppercase text-[#5D695F] dark:text-[#98A49A]">
                    {tintStrength > 0.01 ? tintHex : 'Original'}
                  </span>
                  <input
                    type="color"
                    value={tintHex}
                    onChange={(e) => {
                      const hex = e.target.value;
                      patchPartOverride((cur) => ({
                        ...cur,
                        tintHex: hex,
                        tintStrength: (cur.tintStrength ?? 0) < 0.05 ? 0.65 : cur.tintStrength,
                      }));
                    }}
                    className="w-6 h-5 rounded border border-black/20 dark:border-white/20 bg-transparent cursor-pointer"
                  />
                </label>
              </div>
              <div className="grid grid-cols-6 gap-1.5">
                {swatches.map((hex) => {
                  const active = tintStrength > 0.01 && tintHex.toLowerCase() === hex.toLowerCase();
                  return (
                    <button
                      key={hex}
                      type="button"
                      onClick={() =>
                        patchPartOverride(
                          (cur) => ({
                            ...cur,
                            tintHex: hex,
                            tintStrength: (cur.tintStrength ?? 0) < 0.1 ? 0.65 : cur.tintStrength,
                          }),
                          true
                        )
                      }
                      title={`Tint ${hex}`}
                      className={`h-6 rounded-md border transition-transform cursor-pointer ${
                        active
                          ? 'scale-105 ring-2 ring-[#DEC37E] border-white'
                          : 'border-black/20 dark:border-white/20 hover:scale-105'
                      }`}
                      style={{ backgroundColor: hex }}
                    />
                  );
                })}
              </div>
            </div>

            <QuickSlider
              label="Tint Blend"
              value={tintStrength}
              min={0}
              max={1}
              step={0.02}
              display={`${Math.round(tintStrength * 100)}%`}
              onChange={(v) =>
                patchPartOverride((cur) => ({
                  ...cur,
                  tintHex: cur.tintHex ?? tintHex,
                  tintStrength: v,
                }))
              }
            />

            <QuickSlider
              label="Bump Relief"
              value={bumpStrength}
              min={0}
              max={1}
              step={0.02}
              display={`${Math.round(bumpStrength * 100)}%`}
              onChange={(v) =>
                patchPartOverride((cur) => ({
                  ...cur,
                  bumpStrength: v,
                }))
              }
            />

            <QuickSlider
              label="Surface Roughness"
              value={roughnessVal}
              min={0.08}
              max={1}
              step={0.02}
              display={`${Math.round(roughnessVal * 100)}%`}
              onChange={(v) =>
                patchPartOverride((cur) => ({
                  ...cur,
                  roughness: v,
                }))
              }
            />

            <QuickSlider
              label="Brightness"
              value={brightnessVal}
              min={-0.45}
              max={0.45}
              step={0.02}
              display={`${brightnessVal >= 0 ? '+' : ''}${Math.round(brightnessVal * 100)}%`}
              onChange={(v) =>
                patchPartOverride((cur) => ({
                  ...cur,
                  brightness: Math.abs(v) < 0.015 ? undefined : v,
                }))
              }
            />
          </div>

          {/* Seamless Custom Texture Upload & Tiling / Normal / Weathering */}
          <div className="space-y-1.5">
            <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-[#54685A] dark:text-[#90A897]">
              <SlidersHorizontal className="w-3 h-3" />
              <span>Seamless Texture Map</span>
            </div>
            <SurfaceTextureControls
              store={store}
              slot={activePart.defaultSlot}
              value={partOv.texture}
              compact
              accent="#DEC37E"
              onChange={(nextTex: SurfaceTextureSettings | undefined, recordUndo) =>
                patchPartOverride(
                  (cur) => ({
                    ...cur,
                    texture: nextTex,
                  }),
                  recordUndo
                )
              }
            />
          </div>

          {/* Cluster Copy & Reset Footer */}
          {isCustomized && (
            <div className="pt-2 border-t border-[#8AA691]/40 dark:border-[#2E4836] space-y-2">
              {nearbySameKind.length > 0 && (
                <button
                  type="button"
                  onClick={handleCopyLookToNearby}
                  className="w-full flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-[11px] font-bold bg-[#2E4B38] hover:bg-[#375943] text-[#F5ECD5] transition-colors cursor-pointer"
                >
                  <Copy className="w-3.5 h-3.5" />
                  {copiedCount !== null
                    ? `Applied to ${copiedCount} nearby`
                    : `Copy Look to ${nearbySameKind.length} Nearby`}
                </button>
              )}
              <button
                type="button"
                onClick={handleResetAll}
                className="w-full flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-xl text-[11px] font-semibold text-[#4E6454] dark:text-[#A5B9AB] hover:bg-black/10 dark:hover:bg-white/10 transition-colors cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Reset to Default Look
              </button>
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          <div className="rounded-xl p-3 space-y-3 bg-white/45 dark:bg-black/25 border border-[#8AA691]/45 dark:border-[#2D4735]">
            <QuickSlider
              label="Scale"
              value={item.size}
              min={0.3}
              max={3.5}
              step={0.05}
              display={`${item.size.toFixed(2)}×`}
              onChange={(v) =>
                store.updateScatterItem(
                  item.id,
                  (cur: ScatterItem) => ({ ...cur, size: v }),
                  false,
                  `resize ${meta.label.toLowerCase()}`
                )
              }
            />

            <QuickSlider
              label="Rotation"
              value={degVal}
              min={0}
              max={360}
              step={1}
              display={`${degVal}°`}
              onChange={(deg) =>
                store.updateScatterItem(
                  item.id,
                  (cur: ScatterItem) => ({ ...cur, rotation: (deg * Math.PI) / 180 }),
                  false,
                  `rotate ${meta.label.toLowerCase()}`
                )
              }
            />

            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={() =>
                  store.updateScatterItem(
                    item.id,
                    (cur: ScatterItem) => ({ ...cur, rotation: cur.rotation - Math.PI / 4 }),
                    true,
                    `rotate ${meta.label.toLowerCase()}`
                  )
                }
                className="py-1.5 rounded-lg text-[11px] font-semibold bg-white/60 dark:bg-white/[0.06] border border-[#8AA691]/45 dark:border-[#2E4836] text-[#283E2F] dark:text-[#D5E1D7] hover:bg-white/90 dark:hover:bg-white/10 cursor-pointer"
              >
                −45°
              </button>
              <button
                type="button"
                onClick={() =>
                  store.updateScatterItem(
                    item.id,
                    (cur: ScatterItem) => ({ ...cur, rotation: cur.rotation + Math.PI / 4 }),
                    true,
                    `rotate ${meta.label.toLowerCase()}`
                  )
                }
                className="py-1.5 rounded-lg text-[11px] font-semibold bg-white/60 dark:bg-white/[0.06] border border-[#8AA691]/45 dark:border-[#2E4836] text-[#283E2F] dark:text-[#D5E1D7] hover:bg-white/90 dark:hover:bg-white/10 cursor-pointer"
              >
                +45°
              </button>
            </div>
          </div>

          {/* Fine Nudge Position */}
          <div className="rounded-xl p-3 space-y-2 bg-white/45 dark:bg-black/25 border border-[#8AA691]/45 dark:border-[#2D4735]">
            <div className="flex items-center justify-between text-[11px] font-semibold text-[#4F5A51] dark:text-[#C8D2C9]">
              <span>Fine Nudge</span>
              <span className="font-mono tabular-nums text-[10px] text-[#5D695F] dark:text-[#98A49A]">
                {item.x.toFixed(1)}, {item.z.toFixed(1)}
              </span>
            </div>
            <div className="grid grid-cols-4 gap-1">
              {(
                [
                  { label: '−X', dx: -0.25, dz: 0 },
                  { label: '+X', dx: 0.25, dz: 0 },
                  { label: '−Z', dx: 0, dz: -0.25 },
                  { label: '+Z', dx: 0, dz: 0.25 },
                ] as const
              ).map((dir) => (
                <button
                  key={dir.label}
                  type="button"
                  onClick={() =>
                    store.updateScatterItem(
                      item.id,
                      (cur: ScatterItem) => ({
                        ...cur,
                        x: Number((cur.x + dir.dx).toFixed(3)),
                        z: Number((cur.z + dir.dz).toFixed(3)),
                      }),
                      true,
                      `nudge ${meta.label.toLowerCase()}`
                    )
                  }
                  className="py-1.5 rounded-lg text-[10px] font-bold bg-white/60 dark:bg-white/[0.06] border border-[#8AA691]/45 dark:border-[#2E4836] text-[#283E2F] dark:text-[#D5E1D7] hover:bg-white/90 dark:hover:bg-white/10 cursor-pointer"
                >
                  {dir.label}
                </button>
              ))}
            </div>
          </div>

          <button
            type="button"
            onClick={handleDelete}
            className="w-full flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-[11px] font-semibold text-[#B43A3A] dark:text-[#F08A8A] hover:bg-[#B43A3A]/10 transition-colors cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
            Remove {meta.label}
          </button>
        </div>
      )}
    </aside>
  );
};
