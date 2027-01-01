import React, { useEffect, useState } from 'react';
import {
  Eraser,
  Flower2,
  Highlighter,
  Layers,
  Paintbrush,
  Plus,
  RotateCcw,
  Sparkles,
  Sprout,
  Trash2,
  Wind,
} from 'lucide-react';
import type {
  GrassExtraPropKind,
  GrassExtraPropSlot,
  GrassFieldConfig,
  GrassPresetId,
  GrassQuality,
  GrassVarietyKind,
  GrassVarietySlot,
} from '../../../types/maker';
import { resolveGrassConfig } from '../../../three/world/stylizedGrassSystem';
import { setActiveGrassFloraFocus } from '../../../three/world/floraScaleGhost';
import {
  PINPOINT_MODE_MAX_RADIUS_M,
  brushRadiusToSliderPos,
  formatBrushRadiusLabel,
  sliderPosToBrushRadius,
} from '../../../three/world/sceneryStrokePreview';
import {
  GRASS_EXTRA_PROP_CATALOG,
  GRASS_PRESETS,
  GRASS_VARIETY_CATALOG,
  type GrassPresetCategory,
  allocateFreshGrassZoneCode,
  clearSelectedGrassMask,
  createInitialTerrain,
  freezeExistingGrassZones,
  resolveEffectiveGrassPresetConfig,
  resolveGrassExtraProps,
  resolveGrassVarieties,
  resolveGrassZoneConfig,
  selectAllGrassCells,
  snapshotGrassZoneStyle,
} from '../../../utils/terrain';
import { publishGuidanceFromControlEvent } from '../../../utils/storage/editorPrefs';
import {
  DrawnSceneryCategoryIcon,
  DrawnGrassPresetThumb,
  SceneryDomainHeader,
  ScenerySectionHeader,
} from '../SceneryDetailedIcons';
import { SurfaceTextureControls } from '../SurfaceTextureControls';
import type { WorldInspectorPanelContext } from './worldInspectorShared';

type GrassStudioTab = 'presets' | 'blades' | 'flora' | 'ground';
type FloraSubTab = 'varieties' | 'extras';

const SliderRow: React.FC<{
  label: string;
  valueLabel: string;
  value: number;
  min: number;
  max: number;
  step: number;
  accentClass?: string;
  onChange: (value: number) => void;
}> = ({
  label,
  valueLabel,
  value,
  min,
  max,
  step,
  accentClass = 'accent-[#2BB673]',
  onChange,
}) => (
  <label className="block space-y-0.5">
    <div className="flex justify-between items-center text-[10.5px] font-semibold">
      <span className="truncate">{label}</span>
      <span className="tabular-nums text-[10px] text-slate-500 dark:text-slate-400 shrink-0 ml-1">
        {valueLabel}
      </span>
    </div>
    <input
      type="range"
      min={min}
      max={max}
      step={step}
      value={value}
      onChange={(e) => onChange(Number(e.target.value))}
      className={`w-full ${accentClass}`}
    />
  </label>
);

export const WorldGrassDomainPanel: React.FC<WorldInspectorPanelContext> = ({
  store,
  activeTool,
  setTool,
  brush,
  setBrush,
  brushRadius,
  setBrushRadius,
  terrain,
  asideScrollClass,
  controlHintBadge,
}) => {
  const currentLevel = store.currentLevel;
  const [activeTab, setActiveTab] = useState<GrassStudioTab>('presets');
  const [floraSubTab, setFloraSubTab] = useState<FloraSubTab>('varieties');
  const [presetCategory, setPresetCategory] = useState<'all' | GrassPresetCategory>('all');
  const [focusedVarietyKind, setFocusedVarietyKind] = useState<GrassVarietyKind>('indianGrass');
  const [focusedExtraId, setFocusedExtraId] = useState<string | null>(null);
  if (!currentLevel) return null;

  const baseGrassCfg = resolveGrassConfig(currentLevel.grass);
  const selectedGrassMask = terrain.selectedGrassMask ?? [];
  let highlightedGrassCellCount = 0;
  let firstHighlightedCellIdx = -1;
  let dominantHighlightedCode = 0;
  const codeCounts = new Map<number, number>();
  for (let i = 0; i < selectedGrassMask.length; i++) {
    if ((selectedGrassMask[i] ?? 0) > 0.1) {
      highlightedGrassCellCount++;
      if (firstHighlightedCellIdx < 0) firstHighlightedCellIdx = i;
      const c = terrain.grassPresetGrid?.[i] ?? 0;
      if (c > 0) {
        const nextCnt = (codeCounts.get(c) ?? 0) + 1;
        codeCounts.set(c, nextCnt);
        if (
          dominantHighlightedCode === 0 ||
          nextCnt > (codeCounts.get(dominantHighlightedCode) ?? 0)
        ) {
          dominantHighlightedCode = c;
        }
      }
    }
  }
  const hasGrassHighlight = highlightedGrassCellCount > 0;
  const grassCfg: GrassFieldConfig = (() => {
    if (!hasGrassHighlight) return baseGrassCfg;
    const zoneResolved =
      dominantHighlightedCode > 0
        ? resolveGrassZoneConfig(dominantHighlightedCode, baseGrassCfg)
        : baseGrassCfg;
    const cellUnderlayerCov =
      firstHighlightedCellIdx >= 0 &&
      typeof terrain.grassUnderlayerGrid?.[firstHighlightedCellIdx] === 'number'
        ? terrain.grassUnderlayerGrid[firstHighlightedCellIdx]
        : zoneResolved.underlayerCoverage ?? baseGrassCfg.underlayerCoverage ?? 1.0;
    return {
      ...zoneResolved,
      underlayerCoverage: cellUnderlayerCov,
    };
  })();
  const grassVarieties = resolveGrassVarieties(grassCfg);
  const grassExtras = resolveGrassExtraProps(grassCfg);
  const activePresetId: GrassPresetId = grassCfg.presetId ?? 'lawn';

  const resolvedFocusedExtra =
    (focusedExtraId ? grassExtras.find((e) => e.id === focusedExtraId) : null) ??
    grassExtras.find((e) => e.enabled) ??
    grassExtras[0] ??
    null;

  useEffect(() => {
    if (floraSubTab === 'extras' && resolvedFocusedExtra) {
      setActiveGrassFloraFocus({
        group: 'extra',
        id: resolvedFocusedExtra.id,
        kind: resolvedFocusedExtra.kind,
      });
    } else {
      setActiveGrassFloraFocus({
        group: 'variety',
        kind: focusedVarietyKind,
      });
    }
  }, [floraSubTab, focusedVarietyKind, resolvedFocusedExtra?.id, resolvedFocusedExtra?.kind]);

  const patchGrass = (patch: Partial<GrassFieldConfig>, recordUndo = false) => {
    store.updateLevel(
      'adjust stylized grass',
      (lvl) => {
        const prev = resolveGrassConfig(lvl.grass);
        const baseT = lvl.terrain ?? createInitialTerrain();
        const totalCells = (baseT.size + 1) * (baseT.size + 1);
        const selMask = baseT.selectedGrassMask ?? [];
        const hasSelection = selMask.some((v) => (v ?? 0) > 0.1);

        const {
          enabled: _en,
          quality: _q,
          viewDistance: _vd,
          presetOverrides: _po,
          customStyleZones: _csz,
          activeZoneCode: _azc,
          underlayerOverhang: _uo,
          underlayerThickness: _ut,
          underlayerContrast: _uc,
          underlayerCoverage: _ucov,
          ...styleFields
        } = patch;
        const hasStyleFields = Object.keys(styleFields).length > 0;
        const hasUnderlayerCov = typeof patch.underlayerCoverage === 'number';

        if (hasSelection) {
          const prevDefaultCov = Math.max(0, Math.min(1, prev.underlayerCoverage ?? 1.0));
          const nextUnderlayerGrid =
            baseT.grassUnderlayerGrid && baseT.grassUnderlayerGrid.length === totalCells
              ? [...baseT.grassUnderlayerGrid]
              : new Array<number>(totalCells).fill(prevDefaultCov);
          const nextPresetGrid =
            baseT.grassPresetGrid && baseT.grassPresetGrid.length === totalCells
              ? [...baseT.grassPresetGrid]
              : new Array<number>(totalCells).fill(0);
          const nextCustomZones: Record<number, Partial<GrassFieldConfig>> = {
            ...(prev.customStyleZones ?? {}),
          };

          if (hasUnderlayerCov) {
            const targetCov = Math.max(0, Math.min(1, Number(patch.underlayerCoverage)));
            for (let i = 0; i < totalCells; i++) {
              if ((selMask[i] ?? 0) > 0.1) {
                nextUnderlayerGrid[i] = targetCov;
              }
            }
          }

          if (hasStyleFields) {
            let domCode = 0;
            const counts = new Map<number, number>();
            let sharedExclusiveCustomCode = 0;
            for (let i = 0; i < totalCells; i++) {
              const c = nextPresetGrid[i] ?? 0;
              if ((selMask[i] ?? 0) > 0.1 && c > 0) {
                const cnt = (counts.get(c) ?? 0) + 1;
                counts.set(c, cnt);
                if (domCode === 0 || cnt > (counts.get(domCode) ?? 0)) {
                  domCode = c;
                }
              }
            }
            if (domCode >= 8 && counts.size === 1) {
              let usedOutside = false;
              for (let i = 0; i < totalCells; i++) {
                if ((selMask[i] ?? 0) <= 0.1 && nextPresetGrid[i] === domCode) {
                  usedOutside = true;
                  break;
                }
              }
              if (!usedOutside) {
                sharedExclusiveCustomCode = domCode;
              }
            }

            const baseZoneCfg =
              domCode > 0 ? resolveGrassZoneConfig(domCode, prev) : prev;
            const mergedZoneCfg: GrassFieldConfig = {
              ...baseZoneCfg,
              ...styleFields,
              presetId: styleFields.presetId ?? baseZoneCfg.presetId ?? prev.presetId ?? 'lawn',
            };
            const targetCode =
              sharedExclusiveCustomCode >= 8
                ? sharedExclusiveCustomCode
                : allocateFreshGrassZoneCode(
                    nextPresetGrid,
                    nextCustomZones,
                    (prev.activeZoneCode ?? 8) + 1
                  );
            nextCustomZones[targetCode] = snapshotGrassZoneStyle(mergedZoneCfg);

            for (let i = 0; i < totalCells; i++) {
              if ((selMask[i] ?? 0) > 0.1) {
                const hasGrassCell =
                  ((baseT.layers[i] ?? 0) === 0 || (baseT.layers[i] ?? 0) === 4 || (baseT.layers[i] ?? 0) === 9) ||
                  (nextPresetGrid[i] ?? 0) > 0;
                if (hasGrassCell) {
                  nextPresetGrid[i] = targetCode;
                }
              }
            }
          }

          return {
            ...lvl,
            grass: {
              ...prev,
              ...(typeof patch.enabled === 'boolean' ? { enabled: patch.enabled } : {}),
              ...(patch.quality ? { quality: patch.quality } : {}),
              ...(typeof patch.viewDistance === 'number'
                ? { viewDistance: patch.viewDistance }
                : {}),
              ...(typeof patch.underlayerOverhang === 'boolean'
                ? { underlayerOverhang: patch.underlayerOverhang }
                : {}),
              ...(typeof patch.underlayerThickness === 'number'
                ? { underlayerThickness: patch.underlayerThickness }
                : {}),
              ...(typeof patch.underlayerContrast === 'number'
                ? { underlayerContrast: patch.underlayerContrast }
                : {}),
              customStyleZones: nextCustomZones,
            },
            terrain: {
              ...baseT,
              grassUnderlayerGrid: nextUnderlayerGrid,
              grassPresetGrid: nextPresetGrid,
              revision: (baseT.revision ?? 0) + 1,
            },
          };
        }

        // No orange selection active:
        // Global render toggles (quality/on-off/overhang edge lip) update cleanly without changing zones.
        if (!hasStyleFields && !hasUnderlayerCov) {
          return {
            ...lvl,
            grass: {
              ...prev,
              ...patch,
            },
          };
        }

        // Brush setting edit (ticking/unticking grasses, extra plants, blade sliders, underlayer cover):
        // 1. Freeze ALL existing terrain grass cells (including default code 0 lawn cells) at their PREVIOUS look.
        // 2. Allocate a fresh unused zone code for the brush so already-painted grass is NEVER altered!
        const {
          nextPresetGrid,
          nextUnderlayerGrid,
          nextCustomZones,
          prevActiveUsedOnGrid,
          gridChanged,
        } = freezeExistingGrassZones(baseT, prev);

        const pid: GrassPresetId = patch.presetId ?? prev.presetId ?? 'lawn';
        const nextBrushGrass: GrassFieldConfig = {
          ...prev,
          ...patch,
          presetId: pid,
        };

        const canReusePrevActive =
          typeof prev.activeZoneCode === 'number' &&
          prev.activeZoneCode >= 8 &&
          !prevActiveUsedOnGrid;
        const nextActiveCode = canReusePrevActive
          ? prev.activeZoneCode!
          : allocateFreshGrassZoneCode(
              nextPresetGrid,
              nextCustomZones,
              (prev.activeZoneCode ?? 8) + 1
            );
        nextCustomZones[nextActiveCode] = snapshotGrassZoneStyle(nextBrushGrass);

        return {
          ...lvl,
          grass: {
            ...nextBrushGrass,
            activeZoneCode: nextActiveCode,
            customStyleZones: nextCustomZones,
          },
          terrain: {
            ...baseT,
            grassUnderlayerGrid: nextUnderlayerGrid,
            grassPresetGrid: nextPresetGrid,
            revision: gridChanged ? (baseT.revision ?? 0) + 1 : baseT.revision ?? 0,
          },
        };
      },
      recordUndo
    );
  };

  const selectGrassPreset = (presetId: GrassPresetId) => {
    store.updateLevel(
      `select grass preset ${presetId}`,
      (lvl) => {
        const prev = resolveGrassConfig(lvl.grass);
        const def = GRASS_PRESETS.find((p) => p.id === presetId) ?? GRASS_PRESETS[0];
        const effective: GrassFieldConfig = {
          ...resolveEffectiveGrassPresetConfig(presetId, null),
          ...def.patch,
          presetId,
        };
        const keepQuality: GrassQuality =
          prev.enabled && prev.quality !== 'off' ? prev.quality : 'ultra';
        const baseT = lvl.terrain ?? createInitialTerrain();
        const totalCells = (baseT.size + 1) * (baseT.size + 1);
        const selMask = baseT.selectedGrassMask ?? [];
        const hasSelection = selMask.some((v) => (v ?? 0) > 0.1);

        if (hasSelection) {
          const prevDefaultCov = Math.max(0, Math.min(1, prev.underlayerCoverage ?? 1.0));
          const nextUnderlayerGrid =
            baseT.grassUnderlayerGrid && baseT.grassUnderlayerGrid.length === totalCells
              ? [...baseT.grassUnderlayerGrid]
              : new Array<number>(totalCells).fill(prevDefaultCov);
          const nextPresetGrid =
            baseT.grassPresetGrid && baseT.grassPresetGrid.length === totalCells
              ? [...baseT.grassPresetGrid]
              : new Array<number>(totalCells).fill(0);
          const nextCustomZones: Record<number, Partial<GrassFieldConfig>> = {
            ...(prev.customStyleZones ?? {}),
          };
          const targetCode = allocateFreshGrassZoneCode(
            nextPresetGrid,
            nextCustomZones,
            (prev.activeZoneCode ?? 8) + 1
          );
          const zoneCfg: GrassFieldConfig = {
            ...prev,
            ...effective,
            presetId,
          };
          nextCustomZones[targetCode] = snapshotGrassZoneStyle(zoneCfg);
          for (let i = 0; i < totalCells; i++) {
            if ((selMask[i] ?? 0) > 0.1) {
              const hasGrassCell =
                ((baseT.layers[i] ?? 0) === 0 || (baseT.layers[i] ?? 0) === 4 || (baseT.layers[i] ?? 0) === 9) ||
                (nextPresetGrid[i] ?? 0) > 0;
              if (hasGrassCell) {
                nextPresetGrid[i] = targetCode;
              }
            }
          }
          return {
            ...lvl,
            grass: {
              ...prev,
              enabled: true,
              quality: keepQuality,
              customStyleZones: nextCustomZones,
            },
            terrain: {
              ...baseT,
              grassUnderlayerGrid: nextUnderlayerGrid,
              grassPresetGrid: nextPresetGrid,
              revision: (baseT.revision ?? 0) + 1,
            },
          };
        }

        // Freeze ALL existing terrain grass (including default code 0 cells) so choosing a preset
        // ONLY configures what the Paint brush will lay down next.
        const {
          nextPresetGrid,
          nextUnderlayerGrid,
          nextCustomZones,
          prevActiveUsedOnGrid,
          gridChanged,
        } = freezeExistingGrassZones(baseT, prev);

        const nextBrushGrass: GrassFieldConfig = {
          ...prev,
          ...effective,
          enabled: true,
          quality: keepQuality,
          presetId,
        };
        const canReusePrevActive =
          typeof prev.activeZoneCode === 'number' &&
          prev.activeZoneCode >= 8 &&
          !prevActiveUsedOnGrid;
        const nextActiveCode = canReusePrevActive
          ? prev.activeZoneCode!
          : allocateFreshGrassZoneCode(
              nextPresetGrid,
              nextCustomZones,
              (prev.activeZoneCode ?? 8) + 1
            );
        nextCustomZones[nextActiveCode] = snapshotGrassZoneStyle(nextBrushGrass);

        return {
          ...lvl,
          grass: {
            ...nextBrushGrass,
            activeZoneCode: nextActiveCode,
            customStyleZones: nextCustomZones,
          },
          terrain: {
            ...baseT,
            grassUnderlayerGrid: nextUnderlayerGrid,
            grassPresetGrid: nextPresetGrid,
            revision: gridChanged ? (baseT.revision ?? 0) + 1 : baseT.revision ?? 0,
          },
        };
      },
      true
    );
    if (!hasGrassHighlight) {
      setTool('terrain');
      setBrush('paintGrass');
    }
  };

  const handleSelectAllGrass = () => {
    store.updateLevel(
      'highlight all painted grass in orange',
      (lvl) => ({
        ...lvl,
        terrain: selectAllGrassCells(lvl.terrain ?? createInitialTerrain()),
      }),
      true
    );
  };

  const handleClearGrassHighlight = () => {
    store.updateLevel(
      'clear orange grass highlight',
      (lvl) => ({
        ...lvl,
        terrain: clearSelectedGrassMask(lvl.terrain ?? createInitialTerrain()),
      }),
      true
    );
  };

  const updateVariety = (
    kind: GrassVarietyKind,
    updates: Partial<GrassVarietySlot>,
    recordUndo = false
  ) => {
    const next = grassVarieties.map((slot) =>
      slot.kind === kind ? { ...slot, ...updates } : slot
    );
    patchGrass({ grassVarieties: next }, recordUndo);
  };

  const updateExtraProp = (
    id: string,
    updates: Partial<GrassExtraPropSlot>,
    recordUndo = false
  ) => {
    const next = grassExtras.map((slot) =>
      slot.id === id ? { ...slot, ...updates } : slot
    );
    patchGrass({ extraProps: next }, recordUndo);
  };

  const addExtraProp = () => {
    const usedKinds = new Set(grassExtras.map((s) => s.kind));
    const nextKind: GrassExtraPropKind =
      GRASS_EXTRA_PROP_CATALOG.find((item) => !usedKinds.has(item.kind))?.kind ?? 'wildflowers';
    const newSlot: GrassExtraPropSlot = {
      id: `gx-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      kind: nextKind,
      enabled: true,
      density: 0.7,
    };
    setFocusedExtraId(newSlot.id);
    patchGrass({ extraProps: [...grassExtras, newSlot] }, true);
  };

  const removeExtraProp = (id: string) => {
    patchGrass(
      { extraProps: grassExtras.filter((slot) => slot.id !== id) },
      true
    );
  };

  const activeQuality: GrassQuality = grassCfg.enabled ? grassCfg.quality : 'off';
  const qualities: { id: GrassQuality; label: string; caption: string }[] = [
    { id: 'off', label: 'Off', caption: '3D grass is turned off' },
    { id: 'light', label: 'Light', caption: 'Airy scattered blades — super light on performance' },
    { id: 'lush', label: 'Lush', caption: 'Balanced green meadow with visible earth peeks' },
    { id: 'dense', label: 'Dense', caption: 'Thick rich field with multi-blade clusters' },
    { id: 'ultra', label: 'Ultra', caption: 'Plush velvet carpet — completely covers the ground' },
  ];
  const activeQualityMeta = qualities.find((q) => q.id === activeQuality) ?? qualities[4];

  const mainPresets = GRASS_PRESETS.filter(
    (p) => p.id !== 'scratch' && (presetCategory === 'all' || p.category === presetCategory)
  );
  const scratchPreset = GRASS_PRESETS.find((p) => p.id === 'scratch');

  const enabledVarietyCount = grassVarieties.filter((v) => v.enabled).length;
  const enabledExtraCount = grassExtras.filter((x) => x.enabled).length;

  const tabs: Array<{ id: GrassStudioTab; label: string; icon: React.ReactNode }> = [
    { id: 'presets', label: 'Presets', icon: <Sparkles size={12} /> },
    { id: 'blades', label: 'Blades', icon: <Wind size={12} /> },
    { id: 'flora', label: 'Flora', icon: <Flower2 size={12} /> },
    { id: 'ground', label: 'Ground', icon: <Layers size={12} /> },
  ];

  const underlayerCov = grassCfg.underlayerCoverage ?? 1.0;
  const underlayerCovLabel = (() => {
    const pct = Math.round(underlayerCov * 100);
    if (underlayerCov <= 0.02) return '0% · Bare';
    if (underlayerCov < 0.35) return `${pct}% · Sparse`;
    if (underlayerCov < 0.72) return `${pct}% · Patchy`;
    if (underlayerCov < 0.96) return `${pct}% · Lush`;
    return '100% · Full';
  })();

  return (
    <aside
      onPointerDownCapture={(e) => publishGuidanceFromControlEvent(e, controlHintBadge)}
      onFocusCapture={(e) => publishGuidanceFromControlEvent(e, controlHintBadge)}
      className={asideScrollClass}
    >
      {/* Bold Domain Header */}
      <SceneryDomainHeader
        icon={<DrawnSceneryCategoryIcon category="grass" size={34} />}
        title="GRASS"
        subtitle="Meadows, blades & clover carpet"
        accentColor="#2BB673"
        rightSlot={
          <span className="px-2 py-0.5 rounded-lg bg-[#2BB673]/18 text-[10px] font-black tabular-nums text-emerald-700 dark:text-emerald-300 shrink-0">
            {activeQuality === 'off'
              ? 'Off'
              : `${activeQualityMeta.label} · ${Math.round(grassCfg.viewDistance)}m`}
          </span>
        }
      />

      {/* Primary Brush Dock (Always 1-click accessible) */}
      <div className="space-y-1.5">
        <div className="grid grid-cols-3 gap-1">
          <button
            type="button"
            onClick={() => {
              setTool('terrain');
              setBrush('paintGrass');
            }}
            className={`py-2 px-1 rounded-xl text-[10px] font-extrabold border flex flex-col items-center justify-center gap-0.5 transition ${
              activeTool === 'terrain' && brush === 'paintGrass'
                ? 'bg-[#2BB673] border-[#2BB673] text-white shadow-sm'
                : 'bg-slate-100 dark:bg-[#1F2430] border-transparent hover:border-[#2BB673]/50'
            }`}
            title="Brush lush 3D grass and meadow flora over hills and valleys"
          >
            <Paintbrush size={12} />
            <span>Paint</span>
          </button>
          <button
            type="button"
            data-testid="grass-brush-selectGrass"
            onClick={() => {
              setTool('terrain');
              setBrush('selectGrass');
            }}
            className={`py-2 px-1 rounded-xl text-[10px] font-extrabold border flex flex-col items-center justify-center gap-0.5 transition ${
              activeTool === 'terrain' && brush === 'selectGrass'
                ? 'bg-[#F97316] border-[#F97316] text-white shadow-sm'
                : hasGrassHighlight
                  ? 'bg-[#F97316]/15 border-[#F97316]/70 text-[#EA580C] dark:text-[#FDBA74]'
                  : 'bg-slate-100 dark:bg-[#1F2430] border-transparent hover:border-[#F97316]/60'
            }`}
            title="Brush over painted grass to highlight in orange & adjust ONLY that patch"
          >
            <Highlighter size={12} />
            <span>Isolate</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setTool('terrain');
              setBrush('paintGrassErase');
            }}
            className={`py-2 px-1 rounded-xl text-[10px] font-extrabold border flex flex-col items-center justify-center gap-0.5 transition ${
              activeTool === 'terrain' && brush === 'paintGrassErase'
                ? 'bg-rose-600 border-rose-600 text-white shadow-sm'
                : 'bg-slate-100 dark:bg-[#1F2430] border-transparent hover:border-rose-500/50'
            }`}
            title="Wipe away 3D grass and plants back to natural dirt"
          >
            <Eraser size={12} />
            <span>Erase</span>
          </button>
        </div>

        {/* Compact Inline Brush Size (1" pinpoint single-plant up to 24m meadow sweep) */}
        <div className="px-2.5 py-1.5 rounded-xl bg-slate-100 dark:bg-[#1F2430] flex items-center gap-2">
          <span className="text-[10px] font-extrabold text-slate-600 dark:text-slate-300 shrink-0">
            Brush
          </span>
          <input
            type="range"
            min={0}
            max={100}
            step={1}
            value={brushRadiusToSliderPos(brushRadius, 24)}
            onChange={(e) => setBrushRadius(sliderPosToBrushRadius(Number(e.target.value), 24))}
            className="flex-1 accent-[#2BB673]"
            title="Slide all the way left (1 inch) to place one single plant dead-center per click"
          />
          <span
            className={`text-[10px] font-extrabold tabular-nums text-right shrink-0 min-w-[3.2rem] ${
              brushRadius <= PINPOINT_MODE_MAX_RADIUS_M
                ? 'text-amber-600 dark:text-amber-300'
                : 'text-slate-500 dark:text-slate-400'
            }`}
          >
            {formatBrushRadiusLabel(brushRadius, true)}
          </span>
        </div>
      </div>

      {/* Slim Contextual Live Target Strip */}
      <div
        className={`px-2.5 py-1.5 rounded-xl border flex items-center justify-between gap-2 transition-colors ${
          hasGrassHighlight
            ? 'bg-amber-500/12 border-amber-500/60 text-amber-900 dark:text-amber-100'
            : activeTool === 'terrain' && brush === 'selectGrass'
              ? 'bg-amber-500/8 border-amber-500/40 text-amber-900 dark:text-amber-200'
              : 'bg-emerald-500/10 border-emerald-500/35 text-emerald-900 dark:text-emerald-100'
        }`}
      >
        <span className="text-[10px] font-bold truncate">
          {hasGrassHighlight
            ? `Editing ${highlightedGrassCellCount} isolated cells live`
            : activeTool === 'terrain' && brush === 'selectGrass'
              ? 'Brush grass in scene to isolate in orange'
              : 'Configuring next paint stroke'}
        </span>
        {hasGrassHighlight ? (
          <button
            type="button"
            onClick={handleClearGrassHighlight}
            className="px-2 py-0.5 rounded-md bg-amber-500 hover:bg-amber-600 text-slate-950 text-[9.5px] font-extrabold shrink-0 transition"
            title="Clear orange highlight so edits apply to your next paint stroke"
          >
            Done
          </button>
        ) : (
          <button
            type="button"
            onClick={handleSelectAllGrass}
            className="px-2 py-0.5 rounded-md bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-700 dark:text-emerald-200 text-[9.5px] font-extrabold shrink-0 transition"
            title="Highlight all painted grass in orange to edit everything at once"
          >
            Select All
          </button>
        )}
      </div>

      {/* Logical 4-Tab Studio Switcher: Presets -> Blades -> Flora -> Ground */}
      <div
        role="tablist"
        aria-label="Grass studio sections"
        className="sticky top-0 z-20 grid grid-cols-4 gap-1 p-1 rounded-xl bg-slate-200/80 dark:bg-[#141822]/95 backdrop-blur-md border border-slate-300/60 dark:border-white/10"
      >
        {tabs.map((tab) => {
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setActiveTab(tab.id)}
              className={`py-1.5 px-1 rounded-lg text-[10.5px] font-extrabold flex items-center justify-center gap-1 transition whitespace-nowrap ${
                active
                  ? 'bg-white dark:bg-[#232A3B] text-emerald-600 dark:text-emerald-300 shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
              }`}
            >
              {tab.icon}
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* =================================================================== */}
      {/* TAB 1: PRESETS                                                      */}
      {/* =================================================================== */}
      {activeTab === 'presets' && (
        <div className="p-2.5 rounded-2xl bg-slate-100 dark:bg-[#1F2430] space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Meadow Starters
            </span>
            {scratchPreset && (
              <button
                type="button"
                onClick={() => selectGrassPreset(scratchPreset.id)}
                className={`flex items-center gap-1 px-2 py-0.5 rounded-md border text-[9.5px] font-bold transition ${
                  activePresetId === 'scratch'
                    ? 'bg-emerald-500/20 border-emerald-400 text-emerald-700 dark:text-emerald-300'
                    : 'bg-white dark:bg-[#171A23] border-slate-300/60 dark:border-white/10 hover:border-emerald-400'
                }`}
                title={scratchPreset.subtitle}
              >
                <RotateCcw size={9} /> Scratch
              </button>
            )}
          </div>

          <div className="grid grid-cols-4 gap-1 p-0.5 rounded-xl bg-white dark:bg-[#171A23] border border-slate-200/70 dark:border-white/5">
            {(
              [
                { id: 'all', label: 'All' },
                { id: 'glade', label: 'Glade' },
                { id: 'pond', label: 'Pond' },
                { id: 'meadow', label: 'Meadow' },
              ] as const
            ).map((cat) => {
              const active = presetCategory === cat.id;
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setPresetCategory(cat.id)}
                  className={`py-1 rounded-lg text-[10px] font-extrabold transition ${
                    active
                      ? 'bg-[#2BB673] text-white shadow-sm'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                  }`}
                >
                  {cat.label}
                </button>
              );
            })}
          </div>

          <ScenerySectionHeader
            title="Meadow Presets"
            badge={`${mainPresets.length} looks`}
            accentColor="#2BB673"
          />
          <div className="grid grid-cols-2 gap-1.5">
            {mainPresets.map((preset) => {
              const isSelected = activePresetId === preset.id;
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => selectGrassPreset(preset.id)}
                  title={preset.subtitle}
                  className={`p-1.5 rounded-xl text-left border-2 transition space-y-1 ${
                    isSelected
                      ? 'bg-emerald-500/18 dark:bg-emerald-500/22 border-emerald-400 shadow-sm'
                      : 'bg-white dark:bg-[#171A23] border-slate-200/80 dark:border-white/10 hover:border-emerald-400/60'
                  }`}
                >
                  <DrawnGrassPresetThumb
                    swatch={preset.swatch}
                    accentSwatch={preset.accentSwatch}
                  />
                  <div className="px-0.5">
                    <div className="text-[10.5px] font-display font-black leading-tight truncate">
                      {preset.label}
                    </div>
                    <div className="text-[9px] font-semibold text-slate-500 dark:text-slate-400 leading-tight mt-0.5 line-clamp-1">
                      {preset.subtitle}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* TAB 2: BLADES & LUSHNESS                                            */}
      {/* =================================================================== */}
      {activeTab === 'blades' && (
        <div className="p-2.5 rounded-2xl bg-slate-100 dark:bg-[#1F2430] space-y-2.5">
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Grass Lushness
              </span>
              <span className="text-[9.5px] font-semibold text-slate-500 dark:text-slate-400 truncate">
                {activeQualityMeta.caption}
              </span>
            </div>
            <div className="grid grid-cols-5 gap-1 p-1 rounded-xl bg-white dark:bg-[#171A23] border border-slate-200/70 dark:border-white/5">
              {qualities.map((q) => {
                const active = activeQuality === q.id;
                return (
                  <button
                    key={q.id}
                    type="button"
                    title={q.caption}
                    onClick={() =>
                      patchGrass(
                        q.id === 'off'
                          ? { enabled: false, quality: 'off' }
                          : { enabled: true, quality: q.id },
                        true
                      )
                    }
                    className={`py-1.5 rounded-lg text-[10px] font-extrabold transition ${
                      active
                        ? 'bg-[#2BB673] text-white shadow-sm'
                        : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/5'
                    }`}
                  >
                    {q.label}
                  </button>
                );
              })}
            </div>
          </div>

          {activeQuality !== 'off' && (
            <>
              {/* Base & Tip Colors */}
              <div className="grid grid-cols-2 gap-1.5">
                <label className="flex items-center justify-between px-2.5 py-1.5 rounded-xl bg-white dark:bg-[#171A23] border border-slate-200/70 dark:border-white/5 text-[10.5px] font-bold cursor-pointer">
                  <span>Base Green</span>
                  <input
                    type="color"
                    value={grassCfg.primaryColor ?? '#54B049'}
                    onChange={(e) => patchGrass({ primaryColor: e.target.value })}
                    className="w-6 h-4 rounded border-0 bg-transparent cursor-pointer"
                  />
                </label>
                <label className="flex items-center justify-between px-2.5 py-1.5 rounded-xl bg-white dark:bg-[#171A23] border border-slate-200/70 dark:border-white/5 text-[10.5px] font-bold cursor-pointer">
                  <span>Sunlit Tips</span>
                  <input
                    type="color"
                    value={grassCfg.secondaryColor ?? '#98D954'}
                    onChange={(e) => patchGrass({ secondaryColor: e.target.value })}
                    className="w-6 h-4 rounded border-0 bg-transparent cursor-pointer"
                  />
                </label>
              </div>

              {/* 2-Column Blade Profile Sliders */}
              <div className="grid grid-cols-2 gap-x-2.5 gap-y-2 pt-0.5">
                <SliderRow
                  label="Coverage"
                  valueLabel={`${Math.round((grassCfg.grassCoverage ?? 1.9) * 100)}%`}
                  value={grassCfg.grassCoverage ?? 1.9}
                  min={0.25}
                  max={2.5}
                  step={0.05}
                  onChange={(v) => patchGrass({ grassCoverage: v })}
                />
                <SliderRow
                  label="Blade Height"
                  valueLabel={`${(grassCfg.bladeHeight ?? 0.38).toFixed(2)}m`}
                  value={grassCfg.bladeHeight ?? 0.38}
                  min={0.12}
                  max={1.85}
                  step={0.02}
                  onChange={(v) => patchGrass({ bladeHeight: v })}
                />
                <SliderRow
                  label="Blade Width"
                  valueLabel={`${((grassCfg.bladeWidth ?? 0.028) * 100).toFixed(1)}cm`}
                  value={grassCfg.bladeWidth ?? 0.028}
                  min={0.001}
                  max={0.14}
                  step={0.001}
                  onChange={(v) => patchGrass({ bladeWidth: v })}
                />
                <SliderRow
                  label="Clumpiness"
                  valueLabel={`${Math.round((grassCfg.tuftClumpiness ?? 0.22) * 100)}%`}
                  value={grassCfg.tuftClumpiness ?? 0.22}
                  min={0}
                  max={1}
                  step={0.05}
                  onChange={(v) => patchGrass({ tuftClumpiness: v })}
                />
                <SliderRow
                  label="Arching Mix"
                  valueLabel={`${Math.round((grassCfg.carexMix ?? 0.24) * 100)}%`}
                  value={grassCfg.carexMix ?? 0.24}
                  min={0}
                  max={1}
                  step={0.05}
                  onChange={(v) => patchGrass({ carexMix: v })}
                />
                <SliderRow
                  label="Wind Sway"
                  valueLabel={`${Math.round((grassCfg.windWaveStrength ?? 1.0) * 100)}%`}
                  value={grassCfg.windWaveStrength ?? 1.0}
                  min={0.2}
                  max={2.0}
                  step={0.1}
                  onChange={(v) => patchGrass({ windWaveStrength: v })}
                />
              </div>
            </>
          )}
        </div>
      )}

      {/* =================================================================== */}
      {/* TAB 3: FLORA (GRASS VARIETIES + EXTRA PLANTS & PROPS)               */}
      {/* =================================================================== */}
      {activeTab === 'flora' && (
        <div className="p-2.5 rounded-2xl bg-slate-100 dark:bg-[#1F2430] space-y-2">
          {activeQuality === 'off' ? (
            <div className="py-4 px-3 rounded-xl bg-white dark:bg-[#171A23] text-center space-y-2">
              <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                3D grass is currently turned off.
              </p>
              <button
                type="button"
                onClick={() => patchGrass({ enabled: true, quality: 'lush' }, true)}
                className="px-3 py-1.5 rounded-lg bg-[#2BB673] hover:bg-[#239B61] text-white text-[10.5px] font-extrabold transition"
              >
                Enable Lush Grass
              </button>
            </div>
          ) : (
            <>
              {/* Segmented Sub-Tab: Grass Mix vs Extra Plants */}
              <div className="grid grid-cols-2 gap-1 p-0.5 rounded-xl bg-white dark:bg-[#171A23] border border-slate-200/70 dark:border-white/5">
                <button
                  type="button"
                  onClick={() => setFloraSubTab('varieties')}
                  className={`py-1.5 px-2 rounded-lg text-[10.5px] font-extrabold transition ${
                    floraSubTab === 'varieties'
                      ? 'bg-[#2BB673] text-white shadow-sm'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                  }`}
                >
                  Grass Mix ({enabledVarietyCount})
                </button>
                <button
                  type="button"
                  onClick={() => setFloraSubTab('extras')}
                  className={`py-1.5 px-2 rounded-lg text-[10.5px] font-extrabold transition ${
                    floraSubTab === 'extras'
                      ? 'bg-[#2BB673] text-white shadow-sm'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                  }`}
                >
                  Plants &amp; Props ({enabledExtraCount})
                </button>
              </div>

              {/* SUB-TAB A: GRASS VARIETIES (Compact list + Universal Active-Plant Dock below) */}
              {floraSubTab === 'varieties' && (() => {
                const focusedMeta =
                  GRASS_VARIETY_CATALOG.find((m) => m.kind === focusedVarietyKind) ??
                  GRASS_VARIETY_CATALOG[0];
                const focusedSlot = grassVarieties.find((v) => v.kind === focusedMeta.kind) ?? {
                  kind: focusedMeta.kind,
                  enabled: focusedMeta.kind === 'normal',
                  density: 0.7,
                };
                return (
                  <div className="space-y-2">
                    <div className="space-y-1">
                      {GRASS_VARIETY_CATALOG.map((meta) => {
                        const slot = grassVarieties.find((v) => v.kind === meta.kind) ?? {
                          kind: meta.kind,
                          enabled: meta.kind === 'normal',
                          density: 0.7,
                        };
                        const isFocused = focusedMeta.kind === meta.kind;
                        return (
                          <div
                            key={meta.kind}
                            title={meta.hint}
                            onClick={() => setFocusedVarietyKind(meta.kind)}
                            className={`px-2 py-1.5 rounded-xl border flex items-center justify-between gap-2 cursor-pointer transition-colors ${
                              isFocused
                                ? 'bg-white dark:bg-[#192231] border-emerald-400 ring-1 ring-emerald-400/50 shadow-sm'
                                : slot.enabled
                                  ? 'bg-white/90 dark:bg-[#171A23] border-emerald-400/45 hover:border-emerald-400/80'
                                  : 'bg-white/55 dark:bg-[#171A23]/45 border-transparent opacity-75 hover:opacity-100 hover:border-slate-300/60 dark:hover:border-white/15'
                            }`}
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              <input
                                type="checkbox"
                                checked={slot.enabled}
                                onClick={(e) => e.stopPropagation()}
                                onChange={(e) => {
                                  setFocusedVarietyKind(meta.kind);
                                  updateVariety(meta.kind, { enabled: e.target.checked }, true);
                                }}
                                className="accent-[#2BB673] w-3.5 h-3.5 shrink-0 cursor-pointer"
                              />
                              <span
                                className="w-2.5 h-2.5 rounded-full border border-black/20 shrink-0"
                                style={{ backgroundColor: meta.swatch }}
                              />
                              <span className="text-[11px] font-bold leading-tight truncate">
                                {meta.label}
                              </span>
                            </div>
                            <span
                              className={`text-[9.5px] font-extrabold tabular-nums shrink-0 ${
                                slot.enabled
                                  ? 'text-emerald-600 dark:text-emerald-400'
                                  : 'text-slate-400 dark:text-slate-500'
                              }`}
                            >
                              {slot.enabled
                                ? meta.kind === 'normal'
                                  ? `${Math.round(slot.density * 100)}% · ${(grassCfg.bladeHeight ?? 0.38).toFixed(2)}m`
                                  : `${Math.round(slot.density * 100)}% · ${(slot.sizeScale ?? 0.78).toFixed(2)}×`
                                : isFocused
                                  ? 'Off'
                                  : ''}
                            </span>
                          </div>
                        );
                      })}
                    </div>

                    {/* Universal Active-Plant Control Dock */}
                    <div className="p-2.5 rounded-xl bg-white dark:bg-[#141923] border border-emerald-400/55 space-y-2 shadow-sm">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <span
                            className="w-2.5 h-2.5 rounded-full border border-black/20 shrink-0"
                            style={{ backgroundColor: focusedMeta.swatch }}
                          />
                          <span className="text-[11px] font-extrabold truncate">
                            {focusedMeta.label}
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            updateVariety(
                              focusedMeta.kind,
                              { enabled: !focusedSlot.enabled },
                              true
                            )
                          }
                          className={`px-2 py-0.5 rounded-md text-[9.5px] font-extrabold shrink-0 transition ${
                            focusedSlot.enabled
                              ? 'bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 border border-emerald-400/50'
                              : 'bg-slate-200 dark:bg-white/10 text-slate-600 dark:text-slate-300 hover:bg-emerald-500/20'
                          }`}
                        >
                          {focusedSlot.enabled ? 'In Brush' : 'Enable'}
                        </button>
                      </div>

                      <div className="space-y-1.5">
                        <div className="flex items-center gap-2">
                          <span className="text-[9.5px] font-semibold text-slate-500 dark:text-slate-400 w-11 shrink-0">
                            Density
                          </span>
                          <input
                            type="range"
                            min={0.08}
                            max={1.45}
                            step={0.05}
                            value={focusedSlot.density}
                            onChange={(e) =>
                              updateVariety(focusedMeta.kind, {
                                enabled: true,
                                density: Number(e.target.value),
                              })
                            }
                            className="flex-1 accent-[#2BB673]"
                          />
                          <span className="text-[9.5px] font-extrabold tabular-nums text-emerald-600 dark:text-emerald-400 w-10 text-right shrink-0">
                            {Math.round(focusedSlot.density * 100)}%
                          </span>
                        </div>

                        {focusedMeta.kind === 'normal' ? (
                          <div className="flex items-center gap-2">
                            <span className="text-[9.5px] font-semibold text-slate-500 dark:text-slate-400 w-11 shrink-0">
                              Size
                            </span>
                            <input
                              type="range"
                              min={0.1}
                              max={1.5}
                              step={0.02}
                              value={grassCfg.bladeHeight ?? 0.38}
                              onChange={(e) =>
                                patchGrass({ bladeHeight: Number(e.target.value) })
                              }
                              className="flex-1 accent-[#2BB673]"
                            />
                            <span className="text-[9.5px] font-extrabold tabular-nums text-emerald-600 dark:text-emerald-400 w-10 text-right shrink-0">
                              {(grassCfg.bladeHeight ?? 0.38).toFixed(2)}m
                            </span>
                          </div>
                        ) : (
                          <>
                            <div className="flex items-center gap-2">
                              <span className="text-[9.5px] font-semibold text-slate-500 dark:text-slate-400 w-11 shrink-0">
                                Size
                              </span>
                              <input
                                type="range"
                                min={0.15}
                                max={2.2}
                                step={0.05}
                                value={focusedSlot.sizeScale ?? 0.78}
                                onChange={(e) =>
                                  updateVariety(focusedMeta.kind, {
                                    sizeScale: Number(e.target.value),
                                  })
                                }
                                className="flex-1 accent-[#2BB673]"
                              />
                              <span className="text-[9.5px] font-extrabold tabular-nums text-emerald-600 dark:text-emerald-400 w-10 text-right shrink-0">
                                {(focusedSlot.sizeScale ?? 0.78).toFixed(2)}×
                              </span>
                            </div>
                            <div className="flex items-center gap-2">
                              <span className="text-[9.5px] font-semibold text-slate-500 dark:text-slate-400 w-11 shrink-0">
                                Same
                              </span>
                              <input
                                type="range"
                                min={0}
                                max={1}
                                step={0.05}
                                value={focusedSlot.sizeVariation ?? 0.5}
                                onChange={(e) =>
                                  updateVariety(focusedMeta.kind, {
                                    sizeVariation: Number(e.target.value),
                                  })
                                }
                                className="flex-1 accent-[#F3C454]"
                              />
                              <span className="text-[9.5px] font-semibold text-slate-500 dark:text-slate-400 w-10 text-right shrink-0">
                                Random
                              </span>
                            </div>
                          </>
                        )}

                        {focusedMeta.kind === 'deadWeed' && (
                          <div className="flex items-center gap-1.5 pt-0.5">
                            <span className="text-[9.5px] font-semibold text-slate-500 dark:text-slate-400 shrink-0">
                              Spread
                            </span>
                            <div className="grid grid-cols-2 gap-1 flex-1">
                              {(
                                [
                                  { id: 'clumped', label: 'Clumped' },
                                  { id: 'even', label: 'Even' },
                                ] as const
                              ).map((opt) => {
                                const active = (focusedSlot.distribution ?? 'clumped') === opt.id;
                                return (
                                  <button
                                    key={opt.id}
                                    type="button"
                                    onClick={() =>
                                      updateVariety(focusedMeta.kind, { distribution: opt.id }, true)
                                    }
                                    className={`py-0.5 px-2 rounded-md text-[9.5px] font-extrabold border transition ${
                                      active
                                        ? 'bg-emerald-500/20 border-emerald-400 text-emerald-700 dark:text-emerald-300'
                                        : 'bg-slate-100 dark:bg-[#1F2430] border-transparent text-slate-500 dark:text-slate-400'
                                    }`}
                                  >
                                    {opt.label}
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        )}
                        {focusedMeta.kind === 'dandelions' && (
                          <button
                            type="button"
                            onClick={() => store.setShowingFxLibrary(true)}
                            className="w-full py-1 px-2 rounded-lg text-[9.5px] font-extrabold bg-amber-500/12 hover:bg-amber-500/22 border border-amber-500/40 text-amber-700 dark:text-amber-300 transition text-center"
                          >
                            + Floating Puffballs in Special FX
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })()}

              {/* SUB-TAB B: EXTRA PLANTS & PROPS (Compact list + Universal Active-Plant Dock below) */}
              {floraSubTab === 'extras' && (
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[10px] font-semibold text-slate-500 dark:text-slate-400">
                      Wildflowers, ferns, pond reeds &amp; mushrooms
                    </span>
                    <button
                      type="button"
                      onClick={addExtraProp}
                      className="flex items-center gap-1 px-2 py-1 rounded-lg bg-[#2BB673] hover:bg-[#239B61] text-white text-[10px] font-extrabold shrink-0 transition"
                    >
                      <Plus size={11} /> Add
                    </button>
                  </div>

                  {grassExtras.length === 0 ? (
                    <div className="p-3 rounded-xl border border-dashed border-slate-300 dark:border-white/15 bg-white/60 dark:bg-[#171A23]/60 text-center text-[10.5px] font-semibold text-slate-500 dark:text-slate-400">
                      Tap <strong>+ Add</strong> to sprinkle flowers, ferns, wheat, reeds, or mushrooms.
                    </div>
                  ) : (
                    <>
                      <div className="space-y-1">
                        {grassExtras.map((slot) => {
                          const isFocused = resolvedFocusedExtra?.id === slot.id;
                          return (
                            <div
                              key={slot.id}
                              onClick={() => setFocusedExtraId(slot.id)}
                              className={`px-2 py-1.5 rounded-xl border flex items-center gap-1.5 cursor-pointer transition-colors ${
                                isFocused
                                  ? 'bg-white dark:bg-[#192231] border-emerald-400 ring-1 ring-emerald-400/50 shadow-sm'
                                  : slot.enabled
                                    ? 'bg-white/90 dark:bg-[#171A23] border-emerald-400/45 hover:border-emerald-400/80'
                                    : 'bg-white/55 dark:bg-[#171A23]/45 border-transparent opacity-70 hover:opacity-100'
                              }`}
                            >
                              <input
                                type="checkbox"
                                checked={slot.enabled}
                                onClick={(e) => e.stopPropagation()}
                                onChange={(e) => {
                                  setFocusedExtraId(slot.id);
                                  updateExtraProp(slot.id, { enabled: e.target.checked }, true);
                                }}
                                className="accent-[#2BB673] w-3.5 h-3.5 shrink-0 cursor-pointer"
                              />
                              <select
                                value={slot.kind}
                                onClick={(e) => e.stopPropagation()}
                                onChange={(e) => {
                                  setFocusedExtraId(slot.id);
                                  updateExtraProp(
                                    slot.id,
                                    { kind: e.target.value as GrassExtraPropKind },
                                    true
                                  );
                                }}
                                className="flex-1 min-w-0 px-2 py-1 rounded-lg bg-slate-100 dark:bg-[#1F2430] border border-slate-200 dark:border-white/10 text-[10.5px] font-bold"
                              >
                                {GRASS_EXTRA_PROP_CATALOG.map((opt) => (
                                  <option key={opt.kind} value={opt.kind}>
                                    {opt.label}
                                  </option>
                                ))}
                              </select>
                              {slot.enabled && (
                                <span className="text-[9.5px] font-extrabold tabular-nums text-emerald-600 dark:text-emerald-400 shrink-0">
                                  {(slot.sizeScale ?? 0.78).toFixed(2)}×
                                </span>
                              )}
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  removeExtraProp(slot.id);
                                }}
                                title="Remove extra plant"
                                className="p-1 rounded-lg text-slate-400 hover:text-rose-500 transition-colors shrink-0"
                              >
                                <Trash2 size={12} />
                              </button>
                            </div>
                          );
                        })}
                      </div>

                      {resolvedFocusedExtra && (() => {
                        const extraLabel =
                          GRASS_EXTRA_PROP_CATALOG.find(
                            (o) => o.kind === resolvedFocusedExtra.kind
                          )?.label ?? resolvedFocusedExtra.kind;
                        return (
                          <div className="p-2.5 rounded-xl bg-white dark:bg-[#141923] border border-emerald-400/55 space-y-2 shadow-sm">
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-[11px] font-extrabold truncate">
                                {extraLabel}
                              </span>
                              <button
                                type="button"
                                onClick={() =>
                                  updateExtraProp(
                                    resolvedFocusedExtra.id,
                                    { enabled: !resolvedFocusedExtra.enabled },
                                    true
                                  )
                                }
                                className={`px-2 py-0.5 rounded-md text-[9.5px] font-extrabold shrink-0 transition ${
                                  resolvedFocusedExtra.enabled
                                    ? 'bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 border border-emerald-400/50'
                                    : 'bg-slate-200 dark:bg-white/10 text-slate-600 dark:text-slate-300 hover:bg-emerald-500/20'
                                }`}
                              >
                                {resolvedFocusedExtra.enabled ? 'In Brush' : 'Enable'}
                              </button>
                            </div>
                            <div className="space-y-1.5">
                              <div className="flex items-center gap-2">
                                <span className="text-[9.5px] font-semibold text-slate-500 dark:text-slate-400 w-11 shrink-0">
                                  Density
                                </span>
                                <input
                                  type="range"
                                  min={0.15}
                                  max={1.45}
                                  step={0.05}
                                  value={resolvedFocusedExtra.density}
                                  onChange={(e) =>
                                    updateExtraProp(resolvedFocusedExtra.id, {
                                      enabled: true,
                                      density: Number(e.target.value),
                                    })
                                  }
                                  className="flex-1 accent-[#2BB673]"
                                />
                                <span className="text-[9.5px] font-extrabold tabular-nums text-emerald-600 dark:text-emerald-400 w-10 text-right shrink-0">
                                  {Math.round(resolvedFocusedExtra.density * 100)}%
                                </span>
                              </div>
                              <div className="flex items-center gap-2">
                                <span className="text-[9.5px] font-semibold text-slate-500 dark:text-slate-400 w-11 shrink-0">
                                  Size
                                </span>
                                <input
                                  type="range"
                                  min={0.15}
                                  max={2.2}
                                  step={0.05}
                                  value={resolvedFocusedExtra.sizeScale ?? 0.78}
                                  onChange={(e) =>
                                    updateExtraProp(resolvedFocusedExtra.id, {
                                      sizeScale: Number(e.target.value),
                                    })
                                  }
                                  className="flex-1 accent-[#2BB673]"
                                />
                                <span className="text-[9.5px] font-extrabold tabular-nums text-emerald-600 dark:text-emerald-400 w-10 text-right shrink-0">
                                  {(resolvedFocusedExtra.sizeScale ?? 0.78).toFixed(2)}×
                                </span>
                              </div>
                              <div className="flex items-center gap-2">
                                <span className="text-[9.5px] font-semibold text-slate-500 dark:text-slate-400 w-11 shrink-0">
                                  Same
                                </span>
                                <input
                                  type="range"
                                  min={0}
                                  max={1}
                                  step={0.05}
                                  value={resolvedFocusedExtra.sizeVariation ?? 0.5}
                                  onChange={(e) =>
                                    updateExtraProp(resolvedFocusedExtra.id, {
                                      sizeVariation: Number(e.target.value),
                                    })
                                  }
                                  className="flex-1 accent-[#F3C454]"
                                />
                                <span className="text-[9.5px] font-semibold text-slate-500 dark:text-slate-400 w-10 text-right shrink-0">
                                  Random
                                </span>
                              </div>
                            </div>
                          </div>
                        );
                      })()}
                    </>
                  )}
                </div>
              )}
            </>
          )}
        </div>
      )}

      {/* =================================================================== */}
      {/* TAB 4: GROUND UNDERLAYMENT & EDGE LIP                               */}
      {/* =================================================================== */}
      {activeTab === 'ground' && (
        <div className="space-y-2.5">
          {/* Undertexture Cover & 3D Edge Lip */}
          <div className="p-2.5 rounded-2xl bg-slate-100 dark:bg-[#1F2430] space-y-2.5">
            <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400 block">
              Ground Undercoat &amp; Edge
            </span>

            <SliderRow
              label="Undertexture Cover"
              valueLabel={underlayerCovLabel}
              value={underlayerCov}
              min={0}
              max={1}
              step={0.02}
              onChange={(v) => patchGrass({ underlayerCoverage: v })}
            />

            <div className="grid grid-cols-5 gap-1 p-0.5 rounded-xl bg-white dark:bg-[#171A23] border border-slate-200/70 dark:border-white/5">
              {[
                { label: 'Bare', val: 0 },
                { label: 'Sparse', val: 0.25 },
                { label: 'Patchy', val: 0.52 },
                { label: 'Lush', val: 0.78 },
                { label: 'Full', val: 1.0 },
              ].map((opt) => {
                const active = Math.abs(underlayerCov - opt.val) < 0.06;
                return (
                  <button
                    key={opt.label}
                    type="button"
                    onClick={() => patchGrass({ underlayerCoverage: opt.val }, true)}
                    className={`py-1 rounded-lg text-[9.5px] font-extrabold transition ${
                      active
                        ? 'bg-[#2BB673] text-white shadow-sm'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>

            <div className="pt-1.5 border-t border-slate-200/80 dark:border-white/10 space-y-2">
              <label className="flex items-center justify-between text-[10.5px] font-bold cursor-pointer">
                <span>3D Overhanging Grass Lip</span>
                <input
                  type="checkbox"
                  checked={grassCfg.underlayerOverhang !== false}
                  onChange={(e) => patchGrass({ underlayerOverhang: e.target.checked }, true)}
                  className="accent-[#2BB673] w-4 h-4"
                />
              </label>

              <div className="grid grid-cols-2 gap-2.5">
                <SliderRow
                  label="Lip Thickness"
                  valueLabel={`${Math.round((grassCfg.underlayerThickness ?? 0.88) * 100)}%`}
                  value={grassCfg.underlayerThickness ?? 0.88}
                  min={0.25}
                  max={1.5}
                  step={0.05}
                  onChange={(v) => patchGrass({ underlayerThickness: v })}
                />
                <SliderRow
                  label="Edge Sharpness"
                  valueLabel={`${Math.round((grassCfg.underlayerContrast ?? 0.92) * 100)}%`}
                  value={grassCfg.underlayerContrast ?? 0.92}
                  min={0.15}
                  max={1.5}
                  step={0.05}
                  onChange={(v) => patchGrass({ underlayerContrast: v })}
                />
              </div>
            </div>
          </div>

          {/* Custom Underlayment Texture Controls */}
          <div className="p-2.5 rounded-2xl bg-slate-100 dark:bg-[#1F2430]">
            <SurfaceTextureControls
              store={store}
              slot="grass"
              title="Underlayment Texture"
              value={currentLevel.sceneryTextures?.grass}
              onChange={(next, recordUndo) =>
                store.updateLevelSceneryTexture('grass', next, recordUndo)
              }
              accent="#2BB673"
            />
          </div>
        </div>
      )}
    </aside>
  );
};
