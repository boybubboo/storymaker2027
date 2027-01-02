import React, { useEffect, useState } from 'react';
import {
  Check,
  Eraser,
  Flower2,
  Highlighter,
  Layers,
  Paintbrush,
  Plus,
  RotateCcw,
  Sparkles,
  Sprout,
  Star,
  Trash2,
  Wind,
  X,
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
  CUSTOM_GRASS_PRESETS_CHANGED_EVENT,
  GRASS_EXTRA_PROP_CATALOG,
  GRASS_PRESETS,
  GRASS_VARIETY_CATALOG,
  type GrassExtraPropCategory,
  type GrassPresetCategory,
  type SavedCustomGrassPreset,
  allocateFreshGrassZoneCode,
  clearSelectedGrassMask,
  createInitialTerrain,
  deleteCustomGrassPreset,
  freezeExistingGrassZones,
  loadCustomGrassPresets,
  resolveEffectiveGrassPresetConfig,
  resolveGrassExtraProps,
  resolveGrassVarieties,
  resolveGrassZoneConfig,
  saveCustomGrassPreset,
  selectAllGrassCells,
  snapshotGrassZoneStyle,
} from '../../../utils/terrain';
import { publishGuidanceFromControlEvent } from '../../../utils/storage/editorPrefs';
import { ScenerySectionHeader } from '../SceneryDetailedIcons';
import { GrassPatchPreview } from '../GrassPatchPreview';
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
  const [hoveredPresetId, setHoveredPresetId] = useState<GrassPresetId | null>(null);
  const [customPresets, setCustomPresets] = useState<SavedCustomGrassPreset[]>(() =>
    loadCustomGrassPresets()
  );
  const [activeCustomPresetId, setActiveCustomPresetId] = useState<string | null>(null);
  const [hoveredCustomPresetId, setHoveredCustomPresetId] = useState<string | null>(null);
  const [showSaveForm, setShowSaveForm] = useState(false);
  const [savePresetName, setSavePresetName] = useState('');
  const [savePresetCategory, setSavePresetCategory] = useState<GrassPresetCategory>('glade');
  const [floraCategory, setFloraCategory] = useState<'all' | 'active' | GrassExtraPropCategory>('all');
  const [hoveredFloraKind, setHoveredFloraKind] = useState<
    GrassVarietyKind | GrassExtraPropKind | null
  >(null);
  const [focusedVarietyKind, setFocusedVarietyKind] = useState<GrassVarietyKind>('indianGrass');
  const [focusedExtraKind, setFocusedExtraKind] = useState<GrassExtraPropKind>('ferns');

  useEffect(() => {
    const sync = () => setCustomPresets(loadCustomGrassPresets());
    window.addEventListener(CUSTOM_GRASS_PRESETS_CHANGED_EVENT, sync);
    window.addEventListener('storage', sync);
    return () => {
      window.removeEventListener(CUSTOM_GRASS_PRESETS_CHANGED_EVENT, sync);
      window.removeEventListener('storage', sync);
    };
  }, []);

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
    grassExtras.find((e) => e.kind === focusedExtraKind) ?? null;

  useEffect(() => {
    if (floraSubTab === 'extras') {
      setActiveGrassFloraFocus({
        group: 'extra',
        id: resolvedFocusedExtra?.id ?? focusedExtraKind,
        kind: focusedExtraKind,
      });
    } else {
      setActiveGrassFloraFocus({
        group: 'variety',
        kind: focusedVarietyKind,
      });
    }
  }, [floraSubTab, focusedVarietyKind, focusedExtraKind, resolvedFocusedExtra?.id]);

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
    setActiveCustomPresetId(null);
    if (!hasGrassHighlight) {
      setTool('terrain');
      setBrush('paintGrass');
    }
  };

  const applyCustomGrassPreset = (preset: SavedCustomGrassPreset) => {
    patchGrass(preset.patch, true);
    setActiveCustomPresetId(preset.id);
    if (!hasGrassHighlight) {
      setTool('terrain');
      setBrush('paintGrass');
    }
  };

  const handleSaveCurrentPreset = () => {
    const saved = saveCustomGrassPreset(
      savePresetName.trim() || "Nigel's Glade",
      savePresetCategory,
      grassCfg
    );
    setCustomPresets(loadCustomGrassPresets());
    setActiveCustomPresetId(saved.id);
    setSavePresetName('');
    setShowSaveForm(false);
  };

  const handleDeleteCustomPreset = (id: string) => {
    const remaining = deleteCustomGrassPreset(id);
    setCustomPresets(remaining);
    if (activeCustomPresetId === id) setActiveCustomPresetId(null);
    if (hoveredCustomPresetId === id) setHoveredCustomPresetId(null);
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
      'clear isolated grass area',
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

  const upsertExtraByKind = (
    kind: GrassExtraPropKind,
    updates: Partial<GrassExtraPropSlot>,
    recordUndo = false
  ) => {
    const existing = grassExtras.find((s) => s.kind === kind);
    if (existing) {
      const next = grassExtras.map((slot) =>
        slot.id === existing.id ? { ...slot, ...updates } : slot
      );
      patchGrass({ extraProps: next }, recordUndo);
      return;
    }
    const newSlot: GrassExtraPropSlot = {
      id: `gx-${kind}-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      kind,
      enabled: updates.enabled ?? true,
      density: updates.density ?? 0.78,
      sizeScale: updates.sizeScale ?? 0.78,
      sizeVariation: updates.sizeVariation ?? 0.5,
    };
    patchGrass({ extraProps: [...grassExtras, newSlot] }, recordUndo);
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

  const activeCustomPreset = activeCustomPresetId
    ? customPresets.find((p) => p.id === activeCustomPresetId) ?? null
    : null;
  const activePresetMeta = GRASS_PRESETS.find((p) => p.id === activePresetId);
  const effectiveHoverCustomPreset =
    activeTab === 'presets' && hoveredCustomPresetId
      ? customPresets.find((p) => p.id === hoveredCustomPresetId) ?? null
      : null;
  const effectiveHoverPresetId =
    activeTab === 'presets' && !effectiveHoverCustomPreset ? hoveredPresetId : null;
  const previewCfg: GrassFieldConfig = effectiveHoverCustomPreset
    ? {
        ...baseGrassCfg,
        ...effectiveHoverCustomPreset.patch,
        enabled: true,
      }
    : effectiveHoverPresetId
      ? {
          ...baseGrassCfg,
          ...resolveEffectiveGrassPresetConfig(effectiveHoverPresetId, baseGrassCfg),
        }
      : grassCfg;
  const previewVarieties =
    effectiveHoverCustomPreset || effectiveHoverPresetId
      ? resolveGrassVarieties(previewCfg)
      : grassVarieties;
  const previewExtras =
    effectiveHoverCustomPreset || effectiveHoverPresetId
      ? resolveGrassExtraProps(previewCfg)
      : grassExtras;
  const previewLabel = effectiveHoverCustomPreset
    ? effectiveHoverCustomPreset.label
    : effectiveHoverPresetId
      ? GRASS_PRESETS.find((p) => p.id === effectiveHoverPresetId)?.label ??
        activePresetMeta?.label ??
        'Preset'
      : activeCustomPreset?.label ?? activePresetMeta?.label ?? 'Custom Grass';
  const activeHoverFlora = activeTab === 'flora' ? hoveredFloraKind : null;
  const previewFocusedFlora: GrassVarietyKind | GrassExtraPropKind | null = activeHoverFlora
    ? activeHoverFlora
    : activeTab === 'flora'
      ? floraSubTab === 'extras'
        ? focusedExtraKind
        : focusedVarietyKind !== 'normal'
          ? focusedVarietyKind
          : null
      : null;
  const inspectLabel = activeHoverFlora
    ? GRASS_VARIETY_CATALOG.find((v) => v.kind === activeHoverFlora)?.label ??
      GRASS_EXTRA_PROP_CATALOG.find((e) => e.kind === activeHoverFlora)?.label ??
      activeHoverFlora
    : null;

  return (
    <aside
      onPointerDownCapture={(e) => publishGuidanceFromControlEvent(e, controlHintBadge)}
      onFocusCapture={(e) => publishGuidanceFromControlEvent(e, controlHintBadge)}
      className={asideScrollClass}
    >
      {/* Live 3D Botanical Studio Viewport (Single Real Blade / Multi-Blade Clump / 3D Preset Diorama / Solo Plant Inspect) */}
      <GrassPatchPreview
        config={previewCfg}
        varieties={previewVarieties}
        extraProps={previewExtras}
        activeTab={activeTab}
        previewLabel={previewLabel}
        isHoverPreview={Boolean(effectiveHoverCustomPreset || effectiveHoverPresetId)}
        focusedFloraKind={previewFocusedFlora}
        soloFloraInspect={Boolean(activeHoverFlora)}
        inspectLabel={inspectLabel}
      />

      {/* Subtle active indicator row when editing an isolated grass area */}
      {hasGrassHighlight && (
        <div className="px-2.5 py-1.5 rounded-xl border flex items-center justify-between gap-2 bg-slate-100/80 dark:bg-[#1A202C] border-slate-300/60 dark:border-white/10 text-slate-800 dark:text-slate-100">
          <span className="flex items-center gap-1.5 text-[10px] font-bold truncate">
            <span className="w-2 h-2 rounded-full bg-[#F97316] shrink-0" />
            <span className="truncate">Editing {highlightedGrassCellCount} isolated cells</span>
          </span>
          <button
            type="button"
            onClick={handleClearGrassHighlight}
            className="px-2 py-0.5 rounded-md bg-slate-200 hover:bg-slate-300 dark:bg-white/10 dark:hover:bg-white/20 text-slate-800 dark:text-slate-100 text-[9.5px] font-bold shrink-0 transition"
          >
            Clear
          </button>
        </div>
      )}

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
      {activeTab === 'presets' && (() => {
        const categoryHeaderMeta: Record<
          'all' | GrassPresetCategory,
          { title: string; accent: string }
        > = {
          all: { title: 'All Presets', accent: '#2BB673' },
          glade: { title: 'Glade Presets', accent: '#2E9E5B' },
          pond: { title: 'Pond Presets', accent: '#2A9D8F' },
          meadow: { title: 'Meadow Presets', accent: '#C9A227' },
        };
        const categoryTagLabel: Record<GrassPresetCategory, string> = {
          glade: 'Glade',
          pond: 'Pond',
          meadow: 'Meadow',
        };
        const activeCatMeta = categoryHeaderMeta[presetCategory];
        const visibleCustomPresets = customPresets.filter(
          (p) => presetCategory === 'all' || p.category === presetCategory
        );

        return (
          <div className="p-2 rounded-2xl bg-slate-100 dark:bg-[#1F2430] space-y-2">
            {/* Habitat Category Filter + Save + Blank */}
            <div className="flex items-center gap-1">
              <div className="flex-1 grid grid-cols-4 gap-0.5 p-0.5 rounded-xl bg-white dark:bg-[#171A23] border border-slate-200/70 dark:border-white/5">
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
                      className={`py-1 rounded-lg text-[10px] font-extrabold transition cursor-pointer ${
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
              <button
                type="button"
                onClick={() => {
                  setShowSaveForm((open) => {
                    const next = !open;
                    if (next) {
                      setSavePresetCategory(
                        presetCategory === 'all' ? 'glade' : presetCategory
                      );
                    }
                    return next;
                  });
                }}
                className={`flex items-center gap-0.5 px-2 py-1.5 rounded-xl border text-[9.5px] font-extrabold shrink-0 transition cursor-pointer ${
                  showSaveForm
                    ? 'bg-[#2BB673] border-[#2BB673] text-white shadow-sm'
                    : 'bg-emerald-500/12 border-emerald-500/35 text-emerald-700 dark:text-emerald-300 hover:border-emerald-400'
                }`}
                title="Save your current blade, color & flora blend as a reusable preset"
              >
                <Plus size={10} />
                <span>Save</span>
              </button>
              {scratchPreset && (
                <button
                  type="button"
                  onClick={() => selectGrassPreset(scratchPreset.id)}
                  onMouseEnter={() => {
                    setHoveredCustomPresetId(null);
                    setHoveredPresetId(scratchPreset.id);
                  }}
                  onMouseLeave={() =>
                    setHoveredPresetId((cur) => (cur === scratchPreset.id ? null : cur))
                  }
                  onFocus={() => {
                    setHoveredCustomPresetId(null);
                    setHoveredPresetId(scratchPreset.id);
                  }}
                  onBlur={() =>
                    setHoveredPresetId((cur) => (cur === scratchPreset.id ? null : cur))
                  }
                  className={`flex items-center gap-1 px-1.5 py-1.5 rounded-xl border text-[9.5px] font-bold shrink-0 transition cursor-pointer ${
                    !activeCustomPresetId && activePresetId === 'scratch'
                      ? 'bg-emerald-500/20 border-emerald-400 text-emerald-700 dark:text-emerald-300'
                      : 'bg-white dark:bg-[#171A23] border-slate-200/80 dark:border-white/10 hover:border-emerald-400'
                  }`}
                  title={scratchPreset.subtitle}
                >
                  <RotateCcw size={9} />
                  <span>Blank</span>
                </button>
              )}
            </div>

            {/* Compact inline Save Preset Drawer */}
            {showSaveForm && (
              <div className="p-2 rounded-xl bg-white dark:bg-[#171A23] border border-emerald-500/45 space-y-1.5">
                <input
                  type="text"
                  value={savePresetName}
                  onChange={(e) => setSavePresetName(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleSaveCurrentPreset();
                    } else if (e.key === 'Escape') {
                      setShowSaveForm(false);
                    }
                  }}
                  placeholder="Preset name (e.g. Nigel's Glade)"
                  autoFocus
                  className="w-full px-2 py-1 rounded-lg bg-slate-100 dark:bg-[#0F131B] border border-slate-200 dark:border-white/10 text-[11px] font-semibold focus:outline-none focus:border-emerald-400"
                />
                <div className="flex items-center justify-between gap-1.5">
                  <div className="grid grid-cols-3 gap-0.5 p-0.5 rounded-lg bg-slate-100 dark:bg-[#0F131B] border border-slate-200/70 dark:border-white/5">
                    {(['glade', 'pond', 'meadow'] as const).map((cat) => (
                      <button
                        key={cat}
                        type="button"
                        onClick={() => setSavePresetCategory(cat)}
                        className={`px-1.5 py-0.5 rounded-md text-[9.5px] font-bold capitalize transition cursor-pointer ${
                          savePresetCategory === cat
                            ? 'bg-[#2BB673] text-white'
                            : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                        }`}
                      >
                        {cat}
                      </button>
                    ))}
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => setShowSaveForm(false)}
                      className="p-1 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/5 transition cursor-pointer"
                      title="Cancel"
                    >
                      <X size={12} />
                    </button>
                    <button
                      type="button"
                      onClick={handleSaveCurrentPreset}
                      className="flex items-center gap-1 px-2 py-1 rounded-lg bg-[#2BB673] hover:bg-[#249E63] text-white text-[10px] font-extrabold transition cursor-pointer"
                    >
                      <Check size={11} />
                      <span>Save</span>
                    </button>
                  </div>
                </div>
              </div>
            )}

            <ScenerySectionHeader
              title={activeCatMeta.title}
              badge={`${visibleCustomPresets.length + mainPresets.length}`}
              accentColor={activeCatMeta.accent}
            />

            {/* Compact Dual-Swatch Preset Grid (hover previews full 3D diorama above) */}
            <div
              className="grid grid-cols-2 gap-1"
              onMouseLeave={() => {
                setHoveredPresetId(null);
                setHoveredCustomPresetId(null);
              }}
            >
              {visibleCustomPresets.map((saved) => {
                const isSelected = activeCustomPresetId === saved.id;
                const isHovered = hoveredCustomPresetId === saved.id;
                const floraCount =
                  (saved.patch.grassVarieties?.filter((v) => v.kind !== 'normal' && v.enabled)
                    .length ?? 0) +
                  (saved.patch.extraProps?.filter((e) => e.enabled).length ?? 0);
                const metaText =
                  presetCategory === 'all'
                    ? `${categoryTagLabel[saved.category]} · ${floraCount > 0 ? `${floraCount} flora` : 'Turf'}`
                    : floraCount > 0
                      ? `Saved · ${floraCount} flora`
                      : 'Saved · Turf';

                return (
                  <div
                    key={saved.id}
                    onMouseEnter={() => {
                      setHoveredPresetId(null);
                      setHoveredCustomPresetId(saved.id);
                    }}
                    className={`group relative flex items-stretch gap-1.5 px-1.5 py-1.5 rounded-xl text-left border transition ${
                      isSelected
                        ? 'bg-emerald-500/18 dark:bg-emerald-500/22 border-emerald-400 shadow-sm'
                        : isHovered
                          ? 'bg-white dark:bg-[#1B2230] border-emerald-400/70'
                          : 'bg-white dark:bg-[#171A23] border-slate-200/80 dark:border-white/10 hover:border-emerald-400/60'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => applyCustomGrassPreset(saved)}
                      onFocus={() => {
                        setHoveredPresetId(null);
                        setHoveredCustomPresetId(saved.id);
                      }}
                      onBlur={() =>
                        setHoveredCustomPresetId((cur) => (cur === saved.id ? null : cur))
                      }
                      title={`${saved.subtitle} — hover to preview in 3D above`}
                      className="flex items-stretch gap-1.5 min-w-0 flex-1 text-left cursor-pointer"
                    >
                      <span
                        className="w-2 shrink-0 rounded-full border border-black/15"
                        style={{
                          background: `linear-gradient(180deg, ${saved.accentSwatch} 0%, ${saved.accentSwatch} 38%, ${saved.swatch} 38%, ${saved.swatch} 100%)`,
                        }}
                      />
                      <div className="min-w-0 flex-1 pr-3.5">
                        <div className="flex items-center gap-1 min-w-0">
                          <Star
                            size={9}
                            className="text-amber-500 fill-amber-400 shrink-0"
                          />
                          <span className="text-[10.5px] font-display font-black leading-tight truncate">
                            {saved.label}
                          </span>
                        </div>
                        <div className="text-[9px] font-semibold text-slate-500 dark:text-slate-400 leading-tight mt-0.5 truncate">
                          {metaText}
                        </div>
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleDeleteCustomPreset(saved.id);
                      }}
                      title={`Delete saved preset "${saved.label}"`}
                      className="absolute right-1 top-1 p-0.5 rounded-md text-slate-400 opacity-0 group-hover:opacity-100 focus:opacity-100 hover:text-rose-500 hover:bg-rose-500/10 transition cursor-pointer"
                    >
                      <Trash2 size={10} />
                    </button>
                  </div>
                );
              })}

              {mainPresets.map((preset) => {
                const isSelected = !activeCustomPresetId && activePresetId === preset.id;
                const isHovered = hoveredPresetId === preset.id;
                const floraCount =
                  (preset.patch.grassVarieties?.filter((v) => v.kind !== 'normal' && v.enabled)
                    .length ?? 0) +
                  (preset.patch.extraProps?.filter((e) => e.enabled).length ?? 0);
                const metaText =
                  presetCategory === 'all'
                    ? `${categoryTagLabel[preset.category]} · ${floraCount > 0 ? `${floraCount} flora` : 'Turf'}`
                    : floraCount > 0
                      ? `${floraCount} flora`
                      : 'Pure turf';

                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => selectGrassPreset(preset.id)}
                    onMouseEnter={() => {
                      setHoveredCustomPresetId(null);
                      setHoveredPresetId(preset.id);
                    }}
                    onFocus={() => {
                      setHoveredCustomPresetId(null);
                      setHoveredPresetId(preset.id);
                    }}
                    onBlur={() => setHoveredPresetId((cur) => (cur === preset.id ? null : cur))}
                    title={`${preset.subtitle} — hover to preview in 3D above`}
                    className={`group flex items-stretch gap-1.5 px-1.5 py-1.5 rounded-xl text-left border transition cursor-pointer ${
                      isSelected
                        ? 'bg-emerald-500/18 dark:bg-emerald-500/22 border-emerald-400 shadow-sm'
                        : isHovered
                          ? 'bg-white dark:bg-[#1B2230] border-emerald-400/70'
                          : 'bg-white dark:bg-[#171A23] border-slate-200/80 dark:border-white/10 hover:border-emerald-400/60'
                    }`}
                  >
                    {/* Crisp dual-tone botanical swatch bar */}
                    <span
                      className="w-2 shrink-0 rounded-full border border-black/15"
                      style={{
                        background: `linear-gradient(180deg, ${preset.accentSwatch} 0%, ${preset.accentSwatch} 38%, ${preset.swatch} 38%, ${preset.swatch} 100%)`,
                      }}
                    />
                    <div className="min-w-0 flex-1">
                      <div className="text-[10.5px] font-display font-black leading-tight truncate">
                        {preset.label}
                      </div>
                      <div className="text-[9px] font-semibold text-slate-500 dark:text-slate-400 leading-tight mt-0.5 truncate">
                        {metaText}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        );
      })()}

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

                {/* Surface Noise & Finish (Veins / Grunge / Grain + Matte <-> Shiny) */}
                <div className="col-span-2 pt-2 border-t border-slate-200/70 dark:border-white/10 space-y-2">
                  <span className="block text-[10px] font-extrabold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                    Blade Noise &amp; Finish
                  </span>
                  <div className="grid grid-cols-4 gap-1">
                    {(
                      [
                        { id: 'none', label: 'Clean' },
                        { id: 'veins', label: 'Veins' },
                        { id: 'grunge', label: 'Grunge' },
                        { id: 'grain', label: 'Grain' },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => patchGrass({ bladeNoiseStyle: opt.id }, true)}
                        className={`py-1 rounded-lg text-[9.5px] font-bold border transition ${
                          (grassCfg.bladeNoiseStyle ?? 'veins') === opt.id
                            ? 'bg-[#2BB673] border-[#208A56] text-[#0D1A12]'
                            : 'bg-white dark:bg-[#171A23] border-slate-200/80 dark:border-white/10'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                  <SliderRow
                    label="Noise Fade / Strength"
                    valueLabel={`${Math.round((grassCfg.bladeNoiseStrength ?? 0.35) * 100)}%`}
                    value={grassCfg.bladeNoiseStrength ?? 0.35}
                    min={0}
                    max={1}
                    step={0.05}
                    accentClass="accent-[#F3C454]"
                    onChange={(v) => patchGrass({ bladeNoiseStrength: v })}
                  />
                  <SliderRow
                    label="Matte ↔ Shiny"
                    valueLabel={`${Math.round((grassCfg.bladeSheen ?? 0.22) * 100)}%`}
                    value={grassCfg.bladeSheen ?? 0.22}
                    min={0}
                    max={1}
                    step={0.05}
                    accentClass="accent-[#38BDF8]"
                    onChange={(v) => patchGrass({ bladeSheen: v })}
                  />
                </div>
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

              {/* SUB-TAB A: GRASS VARIETIES (Compact 2-col hover-to-inspect chips + Active Dock) */}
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
                    <div
                      className="grid grid-cols-2 gap-1"
                      onMouseLeave={() => setHoveredFloraKind(null)}
                    >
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
                            title={`${meta.hint} — hover to inspect in 3D above`}
                            onClick={() => setFocusedVarietyKind(meta.kind)}
                            onMouseEnter={() => setHoveredFloraKind(meta.kind)}
                            className={`px-1.5 py-1.5 rounded-xl border flex items-center gap-1.5 cursor-pointer transition-colors ${
                              isFocused
                                ? 'bg-white dark:bg-[#192231] border-emerald-400 ring-1 ring-emerald-400/45 shadow-sm'
                                : slot.enabled
                                  ? 'bg-white/95 dark:bg-[#171A23] border-emerald-400/45 hover:border-emerald-400/80'
                                  : 'bg-white/60 dark:bg-[#171A23]/55 border-slate-200/70 dark:border-white/5 opacity-80 hover:opacity-100 hover:border-emerald-400/50'
                            }`}
                          >
                            <input
                              type="checkbox"
                              checked={slot.enabled}
                              onClick={(e) => e.stopPropagation()}
                              onChange={(e) => {
                                setFocusedVarietyKind(meta.kind);
                                updateVariety(meta.kind, { enabled: e.target.checked }, true);
                              }}
                              className="accent-[#2BB673] w-3 h-3 shrink-0 cursor-pointer"
                            />
                            <span
                              className="w-2 h-2 rounded-full border border-black/20 shrink-0"
                              style={{ backgroundColor: meta.swatch }}
                            />
                            <div className="min-w-0 flex-1">
                              <div className="text-[10px] font-bold leading-tight truncate">
                                {meta.label}
                              </div>
                              <div
                                className={`text-[8.5px] font-bold tabular-nums leading-tight truncate ${
                                  slot.enabled
                                    ? 'text-emerald-600 dark:text-emerald-400'
                                    : 'text-slate-400 dark:text-slate-500'
                                }`}
                              >
                                {slot.enabled
                                  ? meta.kind === 'normal'
                                    ? `${Math.round(slot.density * 100)}% · ${(grassCfg.bladeHeight ?? 0.38).toFixed(2)}m`
                                    : `${Math.round(slot.density * 100)}% · ${(slot.sizeScale ?? 0.78).toFixed(2)}×`
                                  : 'Off'}
                              </div>
                            </div>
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
                          className={`px-2 py-0.5 rounded-md text-[9.5px] font-extrabold shrink-0 transition cursor-pointer ${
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
                                    className={`py-0.5 px-2 rounded-md text-[9.5px] font-extrabold border transition cursor-pointer ${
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
                            className="w-full py-1 px-2 rounded-lg text-[9.5px] font-extrabold bg-amber-500/12 hover:bg-amber-500/22 border border-amber-500/40 text-amber-700 dark:text-amber-300 transition text-center cursor-pointer"
                          >
                            + Floating Puffballs in Special FX
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })()}

              {/* SUB-TAB B: EXTRA PLANTS & PROPS (Habitat filter + hover-to-inspect 2-col chips + Active Dock) */}
              {floraSubTab === 'extras' && (() => {
                const extraSlotByKind = new Map<GrassExtraPropKind, GrassExtraPropSlot>();
                for (const s of grassExtras) {
                  if (!extraSlotByKind.has(s.kind) || s.enabled) {
                    extraSlotByKind.set(s.kind, s);
                  }
                }

                const filteredCatalog = GRASS_EXTRA_PROP_CATALOG.filter((meta) => {
                  if (floraCategory === 'all') return true;
                  if (floraCategory === 'active') {
                    return Boolean(extraSlotByKind.get(meta.kind)?.enabled);
                  }
                  return meta.category === floraCategory;
                });

                const focusedMeta =
                  GRASS_EXTRA_PROP_CATALOG.find((m) => m.kind === focusedExtraKind) ??
                  GRASS_EXTRA_PROP_CATALOG[0];
                const focusedSlot = extraSlotByKind.get(focusedMeta.kind);
                const focusedEnabled = Boolean(focusedSlot?.enabled);
                const focusedDensity = focusedSlot?.density ?? 0.78;
                const focusedSizeScale = focusedSlot?.sizeScale ?? 0.78;
                const focusedVariation = focusedSlot?.sizeVariation ?? 0.5;

                const categoryFilters: Array<{
                  id: 'all' | 'active' | GrassExtraPropCategory;
                  label: string;
                }> = [
                  { id: 'all', label: 'All' },
                  { id: 'ferns', label: 'Ferns' },
                  { id: 'flowers', label: 'Flowers' },
                  { id: 'pond', label: 'Pond' },
                  { id: 'ground', label: 'Ground' },
                  { id: 'active', label: `On (${enabledExtraCount})` },
                ];

                return (
                  <div className="space-y-2">
                    {/* Habitat / Type Filter Pills */}
                    <div className="grid grid-cols-3 gap-1 p-0.5 rounded-xl bg-white dark:bg-[#171A23] border border-slate-200/70 dark:border-white/5">
                      {categoryFilters.map((cat) => {
                        const active = floraCategory === cat.id;
                        return (
                          <button
                            key={cat.id}
                            type="button"
                            onClick={() => setFloraCategory(cat.id)}
                            className={`py-1 px-1 rounded-lg text-[9.5px] font-extrabold transition truncate cursor-pointer ${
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

                    {/* Compact 2-Column Plant Browser (hover spotlights 3D plant above!) */}
                    {filteredCatalog.length === 0 ? (
                      <div className="py-3 px-2.5 rounded-xl border border-dashed border-slate-300 dark:border-white/15 bg-white/60 dark:bg-[#171A23]/60 text-center text-[10px] font-semibold text-slate-500 dark:text-slate-400">
                        No plants enabled yet. Pick a habitat above and tick any plant to add it.
                      </div>
                    ) : (
                      <div
                        className="grid grid-cols-2 gap-1 max-h-[196px] overflow-y-auto pr-0.5"
                        onMouseLeave={() => setHoveredFloraKind(null)}
                      >
                        {filteredCatalog.map((meta) => {
                          const slot = extraSlotByKind.get(meta.kind);
                          const isEnabled = Boolean(slot?.enabled);
                          const isFocused = focusedMeta.kind === meta.kind;
                          return (
                            <div
                              key={meta.kind}
                              title={`${meta.hint} — hover to inspect in 3D above`}
                              onClick={() => setFocusedExtraKind(meta.kind)}
                              onMouseEnter={() => setHoveredFloraKind(meta.kind)}
                              className={`px-1.5 py-1.5 rounded-xl border flex items-center gap-1.5 cursor-pointer transition-colors ${
                                isFocused
                                  ? 'bg-white dark:bg-[#192231] border-emerald-400 ring-1 ring-emerald-400/45 shadow-sm'
                                  : isEnabled
                                    ? 'bg-white/95 dark:bg-[#171A23] border-emerald-400/45 hover:border-emerald-400/80'
                                    : 'bg-white/60 dark:bg-[#171A23]/55 border-slate-200/70 dark:border-white/5 opacity-80 hover:opacity-100 hover:border-emerald-400/50'
                              }`}
                            >
                              <input
                                type="checkbox"
                                checked={isEnabled}
                                onClick={(e) => e.stopPropagation()}
                                onChange={(e) => {
                                  setFocusedExtraKind(meta.kind);
                                  upsertExtraByKind(
                                    meta.kind,
                                    { enabled: e.target.checked },
                                    true
                                  );
                                }}
                                className="accent-[#2BB673] w-3 h-3 shrink-0 cursor-pointer"
                              />
                              <span
                                className="w-2 h-2 rounded-full border border-black/20 shrink-0"
                                style={{ backgroundColor: meta.swatch }}
                              />
                              <div className="min-w-0 flex-1">
                                <div className="text-[10px] font-bold leading-tight truncate">
                                  {meta.label}
                                </div>
                                <div
                                  className={`text-[8.5px] font-bold tabular-nums leading-tight truncate ${
                                    isEnabled
                                      ? 'text-emerald-600 dark:text-emerald-400'
                                      : 'text-slate-400 dark:text-slate-500'
                                  }`}
                                >
                                  {isEnabled
                                    ? `${Math.round((slot?.density ?? 0.78) * 100)}% · ${(slot?.sizeScale ?? 0.78).toFixed(2)}×`
                                    : meta.category}
                                </div>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}

                    {/* Universal Active-Plant Control Dock */}
                    <div className="p-2.5 rounded-xl bg-white dark:bg-[#141923] border border-emerald-400/55 space-y-2 shadow-sm">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <span
                            className="w-2.5 h-2.5 rounded-full border border-black/20 shrink-0"
                            style={{ backgroundColor: focusedMeta.swatch }}
                          />
                          <div className="min-w-0">
                            <div className="text-[11px] font-extrabold leading-tight truncate">
                              {focusedMeta.label}
                            </div>
                            <div className="text-[9px] font-medium text-slate-500 dark:text-slate-400 leading-tight truncate">
                              {focusedMeta.hint}
                            </div>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            upsertExtraByKind(
                              focusedMeta.kind,
                              { enabled: !focusedEnabled },
                              true
                            )
                          }
                          className={`px-2 py-0.5 rounded-md text-[9.5px] font-extrabold shrink-0 transition cursor-pointer ${
                            focusedEnabled
                              ? 'bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 border border-emerald-400/50'
                              : 'bg-slate-200 dark:bg-white/10 text-slate-600 dark:text-slate-300 hover:bg-emerald-500/20'
                          }`}
                        >
                          {focusedEnabled ? 'In Brush' : 'Add'}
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
                            value={focusedDensity}
                            onChange={(e) =>
                              upsertExtraByKind(focusedMeta.kind, {
                                enabled: true,
                                density: Number(e.target.value),
                              })
                            }
                            className="flex-1 accent-[#2BB673]"
                          />
                          <span className="text-[9.5px] font-extrabold tabular-nums text-emerald-600 dark:text-emerald-400 w-10 text-right shrink-0">
                            {Math.round(focusedDensity * 100)}%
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
                            value={focusedSizeScale}
                            onChange={(e) =>
                              upsertExtraByKind(focusedMeta.kind, {
                                enabled: true,
                                sizeScale: Number(e.target.value),
                              })
                            }
                            className="flex-1 accent-[#2BB673]"
                          />
                          <span className="text-[9.5px] font-extrabold tabular-nums text-emerald-600 dark:text-emerald-400 w-10 text-right shrink-0">
                            {focusedSizeScale.toFixed(2)}×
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
                            value={focusedVariation}
                            onChange={(e) =>
                              upsertExtraByKind(focusedMeta.kind, {
                                enabled: true,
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
                  </div>
                );
              })()}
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
