import React, { useMemo, useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  CloudSunRain,
  Droplets,
  Eraser,
  Eye,
  EyeOff,
  Highlighter,
  Layers,
  Lock,
  Mountain,
  Paintbrush,
  PenTool,
  Plus,
  RotateCcw,
  Snowflake,
  Sparkles,
  Sun,
  Trash2,
  TreePine,
  Unlock,
  Waves,
} from 'lucide-react';
import type {
  TerrainData,
  UserWaterfallConfig,
  WaterBankStyle,
  WaterEcosystemPropKind,
  WaterFoliagePaletteId,
  WaterMakerConfig,
  WaterRockStyleId,
  WaterSideWallMaterial,
  WaterSoilType,
} from '../../../types/maker';
import { getTerrainTextureAtlas } from '../../../three/rendering/proceduralTextures';
import { MOSS_LICHEN_TYPE_META } from '../../../three/world/mossLichenPainter';
import { resolveGrassConfig } from '../../../three/world/stylizedGrassSystem';
import { WATERY_OPTICAL_PRESETS } from '../../../three/island/wateryMicrostructure';
import { buildGeoloWaterSidesFeature } from '../../../three/world/geoloTerrainHelpers';
import {
  updateLivingSceneControls,
  useLivingSceneControls,
  useLivingSceneSnapshot,
} from '../../../three/island/livingSceneControls';
import {
  IslandTerrain,
  SCRATCH_WATER_CONFIG,
  WATER_ECOSYSTEM_PRESETS,
  WATER_ECOSYSTEM_PROP_CATALOG,
  WATER_FOLIAGE_PALETTES,
  WATER_ROCK_STYLE_OPTIONS,
  WATER_SIDE_WALL_OPTIONS,
  WATER_SOIL_OPTIONS,
  WATER_SURFACE_STYLE_META,
  carveWaterBodyIntoTerrain,
  clearAllPaintedWater,
  clearSelectedWaterMask,
  createDefaultDirtAndRoadConfig,
  createDefaultWaterBodies,
  createDefaultWaterMakerConfig,
  createInitialTerrain,
  rebuildPaintedWaterOnTerrain,
  resolveStrokeWaterConfig,
  resolveWaterEcosystemProps,
  sampleTerrainHeight,
  selectAllWaterCells,
  waterSoilTypeToLayerIndex,
  type WaterPresetCategory,
} from '../../../utils/terrain';

import { publishGuidanceFromControlEvent } from '../../../utils/storage/editorPrefs';
import { ScenerySectionHeader } from '../SceneryDetailedIcons';
import { WaterCrossSectionPreview } from '../WaterCrossSectionPreview';
import { SkeuoHoverTip } from '../WorldBuilderGuide';
import type { WorldInspectorPanelContext } from './worldInspectorShared';

type WaterStudioTab = 'flora' | 'fauna' | 'rocks' | 'ground' | 'water';

const WATER_FLORA_KINDS: WaterEcosystemPropKind[] = [
  'reeds',
  'cattails',
  'bankWeeds',
  'wildflowers',
  'ferns',
  'lilypads',
  'duckweed',
  'underwaterWeeds',
  'seaweed',
  'coral',
];
const WATER_FAUNA_KINDS: WaterEcosystemPropKind[] = ['fish', 'dragonflies'];
const WATER_ROCK_KINDS: WaterEcosystemPropKind[] = ['largeRocks', 'pebbles', 'shells'];

function getCurrentWaterViewTarget(): { x: number; z: number; yaw: number } {
  type ViewTarget = { x: number; y: number; z: number; camX: number; camZ: number };
  const win = window as unknown as {
    __makerGetStoryViewTarget?: () => ViewTarget | null | undefined;
    __makerWorldViewTarget?: ViewTarget;
  };
  const t = win.__makerGetStoryViewTarget?.() ?? win.__makerWorldViewTarget;
  if (!t || !Number.isFinite(t.x) || !Number.isFinite(t.z)) {
    return { x: 0, z: 0, yaw: 0 };
  }
  const dx = t.x - t.camX;
  const dz = t.z - t.camZ;
  const yaw = Math.hypot(dx, dz) > 0.5 ? Math.atan2(dx, dz) : 0;
  return { x: Math.round(t.x * 10) / 10, z: Math.round(t.z * 10) / 10, yaw };
}

const BANK_STYLE_OPTIONS: Array<{
  id: WaterBankStyle;
  label: string;
  hint: string;
  patch: Partial<WaterMakerConfig>;
}> = [
  {
    id: 'wildDirt',
    label: 'Wild Dirt',
    hint: 'Grass lip stepping down onto damp default dirt and pebbled bed',
    patch: {
      bankStyle: 'wildDirt',
      topRimSoil: 'grass',
      bankSoil: 'dirt',
      bedSoil: 'pebbles',
      bankTintColor: '#5A3E2A',
      bedTintColor: '#8B877E',
      layerContrast: 1.05,
      grassOverhangEnabled: true,
    },
  },
  {
    id: 'mossyForest',
    label: 'Mossy Forest',
    hint: 'Soft lush moss banks with overhanging grass tufts and dappled bed',
    patch: {
      bankStyle: 'mossyForest',
      topRimSoil: 'moss',
      bankSoil: 'moss',
      bedSoil: 'pebbles',
      bankTintColor: '#3F5C33',
      bedTintColor: '#6D7265',
      layerContrast: 0.88,
      grassOverhangEnabled: true,
    },
  },
  {
    id: 'stonyBrook',
    label: 'Stony Brook',
    hint: 'Crisp river cobbles and stones spilling up along the waterline',
    patch: {
      bankStyle: 'stonyBrook',
      topRimSoil: 'grass',
      bankSoil: 'pebbles',
      bedSoil: 'pebbles',
      bankTintColor: '#7A766E',
      bedTintColor: '#98948B',
      layerContrast: 1.15,
      grassOverhangEnabled: false,
    },
  },
];

let cachedSoilSwatchThumbs: Record<WaterSoilType, string> | null = null;

function getSoilSwatchThumbnails(): Record<WaterSoilType, string> {
  if (cachedSoilSwatchThumbs) return cachedSoilSwatchThumbs;
  const fallback: Record<WaterSoilType, string> = {
    grass: '/assets/aistudio/grassseamless_bcb2015e.jpg',
    moss: '',
    dirt: '',
    mud: '',
    sand: '',
    pebbles: '/assets/aistudio/image_75101fb7.png',
    rock: '',
  };
  if (typeof document === 'undefined') return fallback;
  try {
    const atlas = getTerrainTextureAtlas();
    const snap = (tex: { image?: unknown } | undefined, darken = 1): string => {
      const img = tex?.image as HTMLCanvasElement | HTMLImageElement | undefined;
      if (!img) return '';
      const c = document.createElement('canvas');
      c.width = 56;
      c.height = 56;
      const ctx = c.getContext('2d');
      if (!ctx) return '';
      ctx.drawImage(img, 0, 0, 56, 56);
      if (darken < 0.99) {
        ctx.fillStyle = `rgba(18, 12, 8, ${1 - darken})`;
        ctx.fillRect(0, 0, 56, 56);
      }
      return c.toDataURL('image/png');
    };
    cachedSoilSwatchThumbs = {
      grass: snap(atlas.grass),
      moss: snap(atlas.moss),
      dirt: snap(atlas.dirt),
      mud: snap(atlas.clumpyDirt, 0.72),
      sand: snap(atlas.sand),
      pebbles: '/assets/aistudio/image_75101fb7.png',
      rock: snap(atlas.rock),
    };
    return cachedSoilSwatchThumbs;
  } catch {
    return fallback;
  }
}

const WaterSoilTexturePicker: React.FC<{
  value: WaterSoilType;
  accentRingClass: string;
  onChange: (next: WaterSoilType) => void;
}> = ({ value, accentRingClass, onChange }) => {
  const thumbs = useMemo(() => getSoilSwatchThumbnails(), []);
  return (
    <div className="grid grid-cols-7 gap-1 pt-0.5" role="radiogroup">
      {WATER_SOIL_OPTIONS.map((opt) => {
        const selected = opt.value === value;
        const thumbSrc = thumbs[opt.value];
        return (
          <button
            key={opt.value}
            type="button"
            role="radio"
            aria-checked={selected}
            title={opt.label}
            onClick={() => onChange(opt.value)}
            className={`group relative aspect-square rounded-lg overflow-hidden border transition-all ${
              selected
                ? `${accentRingClass} ring-2 scale-[1.04] z-10 shadow-sm`
                : 'border-slate-300/70 dark:border-white/10 opacity-80 hover:opacity-100 hover:border-slate-400 dark:hover:border-white/30'
            }`}
            style={{ backgroundColor: opt.swatch }}
          >
            {thumbSrc ? (
              <img
                src={thumbSrc}
                alt={opt.label}
                draggable={false}
                className="w-full h-full object-cover"
              />
            ) : null}
          </button>
        );
      })}
    </div>
  );
};

const SliderRow: React.FC<{
  label: string;
  valueLabel: string;
  value: number;
  min: number;
  max: number;
  step: number;
  accentClass?: string;
  hint?: string;
  onChange: (v: number) => void;
}> = ({
  label,
  valueLabel,
  value,
  min,
  max,
  step,
  accentClass = 'accent-[#0EA5E9]',
  hint,
  onChange,
}) => (
  <label className="block space-y-0.5" title={hint}>
    <div className="flex justify-between items-baseline gap-2 text-[10.5px] font-semibold">
      <span className="truncate">{label}</span>
      <span className="tabular-nums text-[10px] text-slate-500 dark:text-slate-400 shrink-0">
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

export const WorldWaterDomainPanel: React.FC<WorldInspectorPanelContext> = ({
  store,
  activeTool,
  setTool,
  brush,
  setBrush,
  setBrushRadius,
  terrain,
  asideScrollClass,
  controlHintBadge,
}) => {
  const [activeTab, setActiveTab] = useState<WaterStudioTab>('flora');
  const [shapeSlidersOpen, setShapeSlidersOpen] = useState(false);
  const [addFloraKind, setAddFloraKind] = useState<string>('');
  const [addFaunaKind, setAddFaunaKind] = useState<string>('');
  const [addRockKind, setAddRockKind] = useState<string>('');
  const [presetCategory, setPresetCategory] = useState<'all' | WaterPresetCategory>('all');
  const [presetGridOpen, setPresetGridOpen] = useState(false);
  const [carveFineOpen, setCarveFineOpen] = useState(true);
  const [sideWallsOpen, setSideWallsOpen] = useState(false);
  const [oceanLayerExpanded, setOceanLayerExpanded] = useState(false);
  const [shorelineEdgeOpen, setShorelineEdgeOpen] = useState(true);
  const [riverRocksOpen, setRiverRocksOpen] = useState(false);
  const [opticalGridOpen, setOpticalGridOpen] = useState(true);
  const [aboveWaterOpen, setAboveWaterOpen] = useState(true);
  const [belowWaterOpen, setBelowWaterOpen] = useState(false);
  const [iceSectionOpen, setIceSectionOpen] = useState(false);
  const [waterfallsOpen, setWaterfallsOpen] = useState(false);
  const [openEcoZones, setOpenEcoZones] = useState<Record<string, boolean>>({
    bankShallow: true,
  });

  const waterBodies = terrain.waterBodies ?? createDefaultWaterBodies();
  const userWaterfalls = terrain.waterfalls ?? [];
  const selectedWb =
    waterBodies.find((wb) => wb.id === store.selectedWaterBodyId) ?? waterBodies[0] ?? null;
  const paintedStrokes = terrain.paintedWaterStrokes ?? [];
  const highlightedStrokeCount = paintedStrokes.filter((s) => s.highlighted).length;
  const highlightedBodyCount = waterBodies.filter((wb) => wb.highlighted).length;
  const highlightedWaterCellCount = (terrain.selectedWaterMask ?? []).reduce(
    (acc, v) => (v > 0.1 ? acc + 1 : acc),
    0
  );
  const hasWaterHighlight =
    highlightedStrokeCount > 0 || highlightedBodyCount > 0 || highlightedWaterCellCount > 0;
  const firstHighlightedStroke = paintedStrokes.find((s) => s.highlighted);
  const baseWmc: WaterMakerConfig = {
    ...createDefaultWaterMakerConfig(),
    ...(terrain.waterMakerConfig ?? {}),
  };
  const wmc: WaterMakerConfig = firstHighlightedStroke
    ? resolveStrokeWaterConfig(firstHighlightedStroke, baseWmc)
    : baseWmc;
  const ecoProps = resolveWaterEcosystemProps(wmc);
  const livingCtrl = useLivingSceneControls();
  const livingSnap = useLivingSceneSnapshot();
  const paintedWaterCount = paintedStrokes.length;
  const hasExistingWater = paintedWaterCount > 0 || waterBodies.length > 0;

  const WATER_REBUILD_KEYS: Array<keyof WaterMakerConfig> = [
    'presetId',
    'defaultWidth',
    'depth',
    'lockDepth',
    'waterLevelOffset',
    'autoHugGround',
    'bankSlope',
    'bankBench',
    'bedRoughness',
    'edgeRoughness',
    'topRimSoil',
    'bankSoil',
    'bedSoil',
    'topRimAltitude',
    'bankTransitionAltitude',
    'layerContrast',
    'grassOverhangEnabled',
    'bankStyle',
    'surfaceStyle',
    'swampMist',
    'sideWallMaterial',
    'sideWallHeight',
    'vegetationEnabled',
    'foliagePalette',
    'rockStyle',
  ];

  const applyBankStyle = (styleId: WaterBankStyle) => {
    const preset = BANK_STYLE_OPTIONS.find((opt) => opt.id === styleId);
    if (!preset) return;
    store.updateLevel(
      `set water bank style to ${preset.label}`,
      (lvl) => {
        const base = lvl.terrain ?? createInitialTerrain();
        const curCfg: WaterMakerConfig = {
          ...createDefaultWaterMakerConfig(),
          ...(base.waterMakerConfig ?? {}),
        };
        const nextCfg: WaterMakerConfig = { ...curCfg, ...preset.patch };
        const curBodies = base.waterBodies ?? [];
        const hasHighlightedBodies = curBodies.some((wb) => wb.highlighted);
        const curStrokes = base.paintedWaterStrokes ?? [];
        const hasHighlightedStrokes = curStrokes.some((s) => s.highlighted);
        const scoped = hasHighlightedBodies || hasHighlightedStrokes;

        const nextBodies = curBodies.map((wb) =>
          !scoped || wb.highlighted ? { ...wb, bankStyle: styleId } : wb
        );
        const nextStrokes = curStrokes.map((st) => {
          const locked = resolveStrokeWaterConfig(st, curCfg);
          return !scoped || st.highlighted
            ? { ...st, config: { ...locked, ...preset.patch } }
            : st.config
              ? st
              : { ...st, config: locked };
        });

        let nextTerrain: TerrainData = {
          ...base,
          waterMakerConfig: nextCfg,
          waterBodies: nextBodies,
          paintedWaterStrokes: nextStrokes,
        };

        for (const wb of nextBodies) {
          if (!scoped || wb.highlighted) {
            nextTerrain = carveWaterBodyIntoTerrain(nextTerrain, wb);
          }
        }
        if (nextStrokes.length > 0) {
          nextTerrain = rebuildPaintedWaterOnTerrain(nextTerrain);
        }

        const curGrass = resolveGrassConfig(lvl.grass);
        return {
          ...lvl,
          grass: {
            ...curGrass,
            underlayerOverhang: Boolean(preset.patch.grassOverhangEnabled),
            underlayerContrast: preset.patch.layerContrast ?? curGrass.underlayerContrast,
          },
          terrain: {
            ...nextTerrain,
            revision: (nextTerrain.revision ?? 0) + 1,
          },
        };
      },
      true
    );
  };

  const patchWaterMaker = (
    label: string,
    patch: Partial<WaterMakerConfig>,
    recordUndo = false
  ) => {
    store.updateLevel(
      label,
      (lvl) => {
        const base = lvl.terrain ?? createInitialTerrain();
        const curCfg: WaterMakerConfig = {
          ...createDefaultWaterMakerConfig(),
          ...(base.waterMakerConfig ?? {}),
        };
        const nextCfg: WaterMakerConfig = { ...curCfg, ...patch };
        const curStrokes = base.paintedWaterStrokes ?? [];
        const curBodies = base.waterBodies ?? [];
        const hasHighlightedStrokes = curStrokes.some((s) => s.highlighted);
        const hasHighlightedBodies = curBodies.some((wb) => wb.highlighted);
        const hasHighlightedMask = (base.selectedWaterMask ?? []).some((v) => v > 0.1);
        const isScopedToHighlight =
          hasHighlightedStrokes || hasHighlightedBodies || hasHighlightedMask;

        const hasLiveVisualPatch =
          'waterColor' in patch ||
          'deepColor' in patch ||
          'clarity' in patch ||
          'murkiness' in patch ||
          'foliageReflection' in patch ||
          'surfaceReflection' in patch ||
          'causticStrength' in patch ||
          'shoreFade' in patch ||
          'rippleScale' in patch ||
          'foamBreakup' in patch ||
          'refractionStrength' in patch ||
          'sunGlint' in patch ||
          'rainRipples' in patch ||
          'atmosphereSync' in patch ||
          'opacity' in patch ||
          'foamAmount' in patch ||
          'waveSpeed' in patch ||
          'windRipple' in patch ||
          'flowSpeed' in patch ||
          'swampMist' in patch ||
          'waterLevelOffset' in patch ||
          'depth' in patch ||
          'bankSlope' in patch ||
          'fishSpecies' in patch ||
          'ecosystemProps' in patch ||
          'iceFreeze' in patch ||
          'icePackMode' in patch ||
          'iceFracture' in patch ||
          'iceSnowRim' in patch ||
          'underwaterTint' in patch ||
          'underwaterFogDensity' in patch ||
          'underwaterLightRays' in patch ||
          'sideWallMaterial' in patch ||
          'sideWallHeight' in patch ||
          'vegetationEnabled' in patch ||
          'foliagePalette' in patch ||
          'rockStyle' in patch;

        // If nothing is isolated in orange, every slider & preset applies globally
        // to all existing water strokes & bodies. If something IS isolated, edits
        // scope strictly to the isolated water.
        const applyGlobally = !isScopedToHighlight;
        const nextStrokes = curStrokes.map((st) => {
          const lockedCfg = resolveStrokeWaterConfig(st, curCfg);
          if ((isScopedToHighlight && st.highlighted) || applyGlobally) {
            return {
              ...st,
              config: {
                ...lockedCfg,
                ...patch,
              },
            };
          }
          return st.config ? st : { ...st, config: lockedCfg };
        });

        const shouldRebuildPainted =
          (applyGlobally && curStrokes.length > 0) ||
          (isScopedToHighlight &&
            hasHighlightedStrokes &&
            (WATER_REBUILD_KEYS.some((k) => k in patch) || 'ecosystemProps' in patch));

        const nextBodies =
          (applyGlobally || (isScopedToHighlight && hasLiveVisualPatch)) && curBodies.length > 0
            ? curBodies.map((wb) => {
                if (isScopedToHighlight && !wb.highlighted) return wb;
                const targetCfg: WaterMakerConfig = {
                  ...curCfg,
                  ...patch,
                };
                return {
                  ...wb,
                  ...('waterColor' in patch ? { waterColor: targetCfg.waterColor } : {}),
                  ...('deepColor' in patch ? { deepMurkColor: targetCfg.deepColor } : {}),
                  ...('clarity' in patch ? { clarity: targetCfg.clarity } : {}),
                  ...('murkiness' in patch ? { murkiness: targetCfg.murkiness } : {}),
                  ...('foliageReflection' in patch
                    ? { foliageReflection: targetCfg.foliageReflection }
                    : {}),
                  ...('surfaceReflection' in patch
                    ? { surfaceReflection: targetCfg.surfaceReflection }
                    : {}),
                  ...('causticStrength' in patch
                    ? { causticStrength: targetCfg.causticStrength }
                    : {}),
                  ...('shoreFade' in patch ? { shoreFade: targetCfg.shoreFade } : {}),
                  ...('rippleScale' in patch ? { rippleScale: targetCfg.rippleScale } : {}),
                  ...('foamBreakup' in patch ? { foamBreakup: targetCfg.foamBreakup } : {}),
                  ...('refractionStrength' in patch
                    ? { refractionStrength: targetCfg.refractionStrength }
                    : {}),
                  ...('sunGlint' in patch ? { sunGlint: targetCfg.sunGlint } : {}),
                  ...('rainRipples' in patch ? { rainRipples: targetCfg.rainRipples } : {}),
                  ...('atmosphereSync' in patch
                    ? { atmosphereSync: targetCfg.atmosphereSync }
                    : {}),
                  ...('opacity' in patch ? { opacity: targetCfg.opacity } : {}),
                  ...('foamAmount' in patch ? { foamAmount: targetCfg.foamAmount } : {}),
                  ...('waveSpeed' in patch ? { waveSpeed: targetCfg.waveSpeed } : {}),
                  ...('windRipple' in patch ? { windRipple: targetCfg.windRipple } : {}),
                  ...('flowSpeed' in patch ? { flowSpeed: targetCfg.flowSpeed } : {}),
                  ...('swampMist' in patch ? { swampMist: targetCfg.swampMist } : {}),
                  ...('waterLevelOffset' in patch
                    ? { waterLevelOffset: targetCfg.waterLevelOffset }
                    : {}),
                  ...('depth' in patch ? { depth: targetCfg.depth } : {}),
                  ...('bankSlope' in patch ? { bankSlope: targetCfg.bankSlope } : {}),
                  ...('fishSpecies' in patch ? { fishSpecies: targetCfg.fishSpecies } : {}),
                  ...('iceFreeze' in patch ? { iceFreeze: targetCfg.iceFreeze } : {}),
                  ...('icePackMode' in patch ? { icePackMode: targetCfg.icePackMode } : {}),
                  ...('iceFracture' in patch ? { iceFracture: targetCfg.iceFracture } : {}),
                  ...('iceSnowRim' in patch ? { iceSnowRim: targetCfg.iceSnowRim } : {}),
                  ...('underwaterTint' in patch ? { underwaterTint: targetCfg.underwaterTint } : {}),
                  ...('underwaterFogDensity' in patch
                    ? { underwaterFogDensity: targetCfg.underwaterFogDensity }
                    : {}),
                  ...('underwaterLightRays' in patch
                    ? { underwaterLightRays: targetCfg.underwaterLightRays }
                    : {}),
                  ...('sideWallMaterial' in patch
                    ? { sideWallMaterial: targetCfg.sideWallMaterial }
                    : {}),
                  ...('sideWallHeight' in patch
                    ? { sideWallHeight: targetCfg.sideWallHeight }
                    : {}),
                  ...('vegetationEnabled' in patch
                    ? { vegetationEnabled: targetCfg.vegetationEnabled }
                    : {}),
                  ...('foliagePalette' in patch
                    ? { foliagePalette: targetCfg.foliagePalette }
                    : {}),
                  ...('rockStyle' in patch ? { rockStyle: targetCfg.rockStyle } : {}),
                  ...('ecosystemProps' in patch
                    ? { ecosystemProps: resolveWaterEcosystemProps(targetCfg).map((p) => ({ ...p })) }
                    : {}),
                };
              })
            : curBodies;

        const curDirt = base.dirtAndRoadConfig ?? createDefaultDirtAndRoadConfig();
        const nextDirt =
          'bankTintColor' in patch || 'bedTintColor' in patch
            ? {
                ...curDirt,
                ...(patch.bankTintColor ? { shoreEarthColor: patch.bankTintColor } : {}),
                ...(patch.bedTintColor ? { pebbleColor: patch.bedTintColor } : {}),
              }
            : curDirt;

        const curGrass = resolveGrassConfig(lvl.grass);
        const nextGrass =
          'grassOverhangEnabled' in patch || 'layerContrast' in patch
            ? {
                ...curGrass,
                ...('grassOverhangEnabled' in patch
                  ? { underlayerOverhang: Boolean(nextCfg.grassOverhangEnabled) }
                  : {}),
                ...('layerContrast' in patch
                  ? { underlayerContrast: nextCfg.layerContrast }
                  : {}),
              }
            : lvl.grass;

        let nextTerrain: TerrainData = {
          ...base,
          waterMakerConfig: nextCfg,
          paintedWaterStrokes: nextStrokes,
          waterBodies: nextBodies,
          dirtAndRoadConfig: nextDirt,
        };

        if (shouldRebuildPainted) {
          nextTerrain = rebuildPaintedWaterOnTerrain(nextTerrain);
        } else {
          nextTerrain = {
            ...nextTerrain,
            revision: (base.revision ?? 0) + 1,
          };
        }

        return {
          ...lvl,
          ...(nextGrass ? { grass: nextGrass } : {}),
          terrain: nextTerrain,
        };
      },
      recordUndo
    );
  };

  const handleSelectAllWater = () => {
    store.updateLevel(
      'highlight all water in orange',
      (lvl) => ({
        ...lvl,
        terrain: selectAllWaterCells(lvl.terrain ?? createInitialTerrain()),
      }),
      true
    );
  };

  const handleClearWaterHighlight = () => {
    store.updateLevel(
      'clear isolated water area',
      (lvl) => ({
        ...lvl,
        terrain: clearSelectedWaterMask(lvl.terrain ?? createInitialTerrain()),
      }),
      true
    );
  };

  const updateEcoProp = (
    kind: WaterEcosystemPropKind,
    propPatch: {
      enabled?: boolean;
      density?: number;
      scale?: number;
      clumping?: number;
      depthOffset?: number;
    },
    recordUndo = false
  ) => {
    const nextProps = ecoProps.map((slot) =>
      slot.kind === kind ? { ...slot, ...propPatch } : slot
    );
    patchWaterMaker(`update ${kind}`, { ecosystemProps: nextProps }, recordUndo);
  };

  const applyFoliagePalette = (paletteId: WaterFoliagePaletteId) => {
    const pal = WATER_FOLIAGE_PALETTES.find((p) => p.id === paletteId);
    if (!pal) return;
    const nextProps = ecoProps.map((slot) => {
      const ov = pal.propOverrides[slot.kind];
      return ov ? { ...slot, enabled: ov.enabled, density: ov.density } : slot;
    });
    patchWaterMaker(
      `apply ${pal.label} foliage`,
      {
        foliagePalette: paletteId,
        vegetationEnabled: paletteId === 'bareMineral' ? false : true,
        ecosystemProps: nextProps,
      },
      true
    );
  };

  const applyRockStyle = (rockStyleId: WaterRockStyleId) => {
    const opt = WATER_ROCK_STYLE_OPTIONS.find((r) => r.id === rockStyleId);
    if (!opt) return;
    patchWaterMaker(
      `set shore rock style ${opt.label}`,
      {
        rockStyle: rockStyleId,
        rockMossLichen: opt.mossAmount,
        rockSpecular: opt.specular,
      },
      true
    );
  };

  const applyWaterSidesToActive = (overrideMat?: WaterSideWallMaterial) => {
    const targetMat = overrideMat ?? wmc.sideWallMaterial ?? 'terrainSoil';
    const targetHeight = wmc.sideWallHeight ?? 2.6;
    store.updateLevel(
      `apply ${targetMat} water sides`,
      (lvl) => {
        const base = lvl.terrain ?? createInitialTerrain();
        const strokes = base.paintedWaterStrokes ?? [];
        const targets = strokes.some((s) => s.highlighted)
          ? strokes.filter((s) => s.highlighted)
          : strokes;
        const targetIds = new Set(targets.map((s) => `water-side-${s.id}`));
        const keptGeolo = (base.geoloFeatures ?? []).filter((f) => !targetIds.has(f.id));
        for (const st of targets) {
          const feat = buildGeoloWaterSidesFeature(
            st.points,
            st.id,
            targetMat,
            st.config?.defaultWidth ?? wmc.defaultWidth ?? 5.5,
            targetHeight
          );
          if (feat) keptGeolo.push(feat);
        }
        return {
          ...lvl,
          terrain: {
            ...base,
            waterMakerConfig: {
              ...(base.waterMakerConfig ?? createDefaultWaterMakerConfig()),
              sideWallMaterial: targetMat,
              sideWallHeight: targetHeight,
            },
            geoloFeatures: keptGeolo,
            revision: (base.revision ?? 0) + 1,
          },
        };
      },
      true
    );
  };

  const addUserWaterfall = (frozen: boolean) => {
    const view = getCurrentWaterViewTarget();
    const groundY = sampleTerrainHeight(terrain, view.x, view.z);
    const id = `wf_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`;
    const nextWf: UserWaterfallConfig = {
      id,
      name: frozen ? 'Frozen Cascade' : 'Woodland Waterfall',
      x: view.x,
      y: Number.isFinite(groundY) ? Math.round(groundY * 10) / 10 : 1.0,
      z: view.z,
      yaw: view.yaw,
      width: 4.5,
      height: 5.5,
      flowSpeed: frozen ? 0.25 : 1.15,
      mistStrength: frozen ? 0.25 : 0.85,
      frozen,
      freezeAmount: frozen ? 0.92 : 0,
      icicleCount: frozen ? 14 : 0,
      visible: true,
    };
    store.updateLevel(
      frozen ? 'place frozen waterfall' : 'place waterfall',
      (lvl) => {
        const base = lvl.terrain ?? createInitialTerrain();
        return {
          ...lvl,
          terrain: {
            ...base,
            waterfalls: [...(base.waterfalls ?? []), nextWf],
            revision: (base.revision ?? 0) + 1,
          },
        };
      },
      true
    );
  };

  const updateUserWaterfall = (
    id: string,
    patch: Partial<UserWaterfallConfig>,
    recordUndo = false
  ) => {
    store.updateLevel(
      'edit waterfall',
      (lvl) => {
        const base = lvl.terrain ?? createInitialTerrain();
        return {
          ...lvl,
          terrain: {
            ...base,
            waterfalls: (base.waterfalls ?? []).map((w) => (w.id === id ? { ...w, ...patch } : w)),
            revision: (base.revision ?? 0) + 1,
          },
        };
      },
      recordUndo
    );
  };

  const removeUserWaterfall = (id: string) => {
    store.updateLevel(
      'remove waterfall',
      (lvl) => {
        const base = lvl.terrain ?? createInitialTerrain();
        return {
          ...lvl,
          terrain: {
            ...base,
            waterfalls: (base.waterfalls ?? []).filter((w) => w.id !== id),
            revision: (base.revision ?? 0) + 1,
          },
        };
      },
      true
    );
  };

  const handleClearAllWater = () => {
    store.updateLevel(
      'clear painted water',
      (lvl) => {
        const base = lvl.terrain ?? createInitialTerrain();
        const cleared = clearAllPaintedWater(base);
        return {
          ...lvl,
          terrain: {
            ...cleared,
            geoloFeatures: (cleared.geoloFeatures ?? []).filter(
              (f) => !f.id.startsWith('water-side-')
            ),
          },
        };
      },
      true
    );
  };

  const addNewWater = (kind: 'lake' | 'river') => {
    const view = getCurrentWaterViewTarget();
    store.addWaterBody(kind, [view.x, view.z]);
  };

  const handleAutoLayerBanksAndBed = () => {
    store.updateLevel(
      'auto-layer water banks and bed',
      (lvl) => {
        const base = lvl.terrain ?? createInitialTerrain();
        const size = base.size;
        const width = size + 1;
        const heights = base.heights;
        const nextLayers = [...base.layers];
        const wLevel = IslandTerrain.waterLevel + Math.max(0, wmc.waterLevelOffset ?? 0.04);
        const rimLayer = waterSoilTypeToLayerIndex(wmc.topRimSoil);
        const bankLayer = waterSoilTypeToLayerIndex(wmc.bankSoil);
        const bedLayer = waterSoilTypeToLayerIndex(wmc.bedSoil);

        const isRiverOrBank = new Uint8Array(width * width);
        for (let r = 0; r < width; r++) {
          for (let c = 0; c < width; c++) {
            const idx = r * width + c;
            const rel = heights[idx] - wLevel;
            if (rel <= wmc.bankTransitionAltitude) {
              nextLayers[idx] = bedLayer;
              isRiverOrBank[idx] = 2;
            } else if (rel < wmc.topRimAltitude) {
              let nearSubmerged = false;
              for (let dr = -2; dr <= 2 && !nearSubmerged; dr++) {
                for (let dcOff = -2; dcOff <= 2; dcOff++) {
                  const nr = r + dr;
                  const nc = c + dcOff;
                  if (nr >= 0 && nr < width && nc >= 0 && nc < width) {
                    if (heights[nr * width + nc] <= wLevel - 0.12) {
                      nearSubmerged = true;
                      break;
                    }
                  }
                }
              }
              if (nearSubmerged) {
                nextLayers[idx] = bankLayer;
                isRiverOrBank[idx] = 1;
              }
            }
          }
        }

        for (let r = 1; r < width - 1; r++) {
          for (let c = 1; c < width - 1; c++) {
            const idx = r * width + c;
            if (isRiverOrBank[idx] !== 0 || heights[idx] < wLevel + 0.05) continue;
            let touchesBank = false;
            for (let dr = -1; dr <= 1 && !touchesBank; dr++) {
              for (let dcOff = -1; dcOff <= 1; dcOff++) {
                if (isRiverOrBank[(r + dr) * width + (c + dcOff)] === 1) {
                  touchesBank = true;
                  break;
                }
              }
            }
            if (touchesBank) {
              nextLayers[idx] = rimLayer;
            }
          }
        }

        const curGrass = resolveGrassConfig(lvl.grass);
        return {
          ...lvl,
          grass: {
            ...curGrass,
            enabled: true,
            quality: curGrass.quality === 'off' ? 'lush' : curGrass.quality,
            underlayerOverhang: wmc.grassOverhangEnabled,
            underlayerContrast: wmc.layerContrast,
          },
          terrain: {
            ...base,
            layers: nextLayers,
            revision: (base.revision ?? 0) + 1,
          },
        };
      },
      true
    );
  };

  const handleShallowBankLevel = () => {
    const basePreH =
      terrain.waterPreSculptHeights &&
      terrain.waterPreSculptHeights.length === (terrain.size + 1) * (terrain.size + 1)
        ? terrain.waterPreSculptHeights
        : terrain.heights;
    const tSize = terrain.size;
    const tWidth = tSize + 1;
    const worldRad = 96;
    let targetGroundY = 0.5;
    const hlStroke = paintedStrokes.find((s) => s.highlighted) ?? paintedStrokes[0];
    if (hlStroke && hlStroke.points.length > 0) {
      let sumY = 0;
      for (const [px, pz] of hlStroke.points) {
        const col = Math.max(0, Math.min(tSize, Math.round(((px + worldRad) / (2 * worldRad)) * tSize)));
        const row = Math.max(0, Math.min(tSize, Math.round(((pz + worldRad) / (2 * worldRad)) * tSize)));
        sumY += basePreH[row * tWidth + col] ?? 0.5;
      }
      targetGroundY = sumY / hlStroke.points.length;
    } else {
      const mid = Math.floor(tSize / 2);
      targetGroundY = basePreH[mid * tWidth + mid] ?? 0.5;
    }
    const bankLevelOffset = Math.max(
      -0.4,
      Math.min(8.0, Math.round((targetGroundY - 0.12 - IslandTerrain.waterLevel) * 20) / 20)
    );
    patchWaterMaker(
      'make shallow bank-level stream',
      {
        depth: 0.24,
        waterLevelOffset: bankLevelOffset,
        autoHugGround: true,
        bankSlope: 0.72,
        bankBench: 0.54,
        topRimAltitude: 0.18,
        bankTransitionAltitude: -0.08,
      },
      true
    );
  };

  const propGroups: Array<{
    id: 'surfaceAir' | 'bankShallow' | 'bedWater' | 'oceanCoastal';
    title: string;
    accent: string;
  }> = [
    { id: 'surfaceAir', title: 'Surface & Air', accent: 'text-sky-600 dark:text-sky-300' },
    { id: 'bankShallow', title: 'Banks & Shallows', accent: 'text-emerald-600 dark:text-emerald-300' },
    { id: 'bedWater', title: 'Submerged Bed & Fish', accent: 'text-cyan-600 dark:text-cyan-300' },
    { id: 'oceanCoastal', title: 'Ocean & Coastal Reef', accent: 'text-teal-600 dark:text-teal-300' },
  ];

  const liveWidth = wmc.defaultWidth ?? 5.5;
  const lockDepthOn = wmc.lockDepth !== false;

  const tabs: Array<{ id: WaterStudioTab; label: string; icon: React.ReactNode }> = [
    { id: 'flora', label: 'Flora', icon: <TreePine size={11} /> },
    { id: 'fauna', label: 'Fauna', icon: <Sparkles size={11} /> },
    { id: 'rocks', label: 'Rocks', icon: <Mountain size={11} /> },
    { id: 'ground', label: 'Ground', icon: <Layers size={11} /> },
    { id: 'water', label: 'Water', icon: <Droplets size={11} /> },
  ];

  const renderElementCategoryPanel = (
    title: string,
    accent: string,
    allowedKinds: WaterEcosystemPropKind[],
    addValue: string,
    setAddValue: (v: string) => void,
    emptyHint: string
  ) => {
    const catalogForTab = WATER_ECOSYSTEM_PROP_CATALOG.filter((c) =>
      allowedKinds.includes(c.kind)
    );
    const activeItems = catalogForTab.filter(
      (it) => ecoProps.find((p) => p.kind === it.kind)?.enabled
    );
    const addableItems = catalogForTab.filter(
      (it) => !ecoProps.find((p) => p.kind === it.kind)?.enabled
    );

    return (
      <div className="p-2.5 rounded-2xl bg-slate-100 dark:bg-[#1F2430] border border-slate-200/70 dark:border-white/5 space-y-2">
        <ScenerySectionHeader
          title={title}
          badge={`${activeItems.length} in preset`}
          accentColor={accent}
        />

        {activeItems.length === 0 ? (
          <p className="text-[10px] font-semibold text-slate-500 dark:text-slate-400 px-0.5">
            {emptyHint}
          </p>
        ) : (
          <div className="space-y-1.5">
            {activeItems.map((item) => {
              const slot = ecoProps.find((p) => p.kind === item.kind) ?? {
                id: `wprop-${item.kind}`,
                kind: item.kind,
                enabled: true,
                density: 0.65,
              };
              const spec = (() => {
                switch (item.kind) {
                  case 'dragonflies':
                    return {
                      densityLabel: 'Swarm Count',
                      sizeLabel: 'Wing Size',
                      clumpLabel: 'Flight Spread',
                      depthLabel: 'Hover Height',
                      showDepth: true,
                    };
                  case 'fish':
                    return {
                      densityLabel: 'School Size',
                      sizeLabel: 'Fish Size',
                      clumpLabel: 'School Tightness',
                      depthLabel: 'Swim Depth',
                      showDepth: true,
                    };
                  case 'lilypads':
                  case 'duckweed':
                    return {
                      densityLabel: 'Surface Coverage',
                      sizeLabel: 'Pad Size',
                      clumpLabel: 'Cluster',
                      depthLabel: '',
                      showDepth: false,
                    };
                  case 'mossyLogs':
                    return {
                      densityLabel: 'Log Count',
                      sizeLabel: 'Log Size',
                      clumpLabel: 'Grouping',
                      depthLabel: 'Sink Depth',
                      showDepth: true,
                    };
                  case 'largeRocks':
                    return {
                      densityLabel: 'Boulder Count',
                      sizeLabel: 'Boulder Size',
                      clumpLabel: 'Cluster',
                      depthLabel: 'Sink Depth',
                      showDepth: true,
                    };
                  case 'pebbles':
                  case 'shells':
                    return {
                      densityLabel: 'Bed Coverage',
                      sizeLabel: 'Stone Size',
                      clumpLabel: 'Cluster',
                      depthLabel: '',
                      showDepth: false,
                    };
                  case 'underwaterWeeds':
                  case 'seaweed':
                  case 'coral':
                    return {
                      densityLabel: 'Reef Density',
                      sizeLabel: 'Frond Size',
                      clumpLabel: 'Patchiness',
                      depthLabel: 'Bed Depth',
                      showDepth: true,
                    };
                  default:
                    return {
                      densityLabel: 'Lushness',
                      sizeLabel: 'Height / Size',
                      clumpLabel: 'Clumping',
                      depthLabel: 'Waterline Shift',
                      showDepth: true,
                    };
                }
              })();
              return (
                <div
                  key={item.kind}
                  className="p-2 rounded-xl bg-white dark:bg-[#171A23] border border-slate-200/80 dark:border-white/10 space-y-1.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-[11px] font-extrabold leading-tight truncate">
                        {item.label}
                      </div>
                      <div className="text-[9px] text-slate-500 dark:text-slate-400 truncate">
                        {item.hint}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => updateEcoProp(item.kind, { enabled: false }, true)}
                      title={`Remove ${item.label} from this water system`}
                      className="p-1 rounded-md text-slate-400 hover:text-rose-500 hover:bg-rose-500/10 transition shrink-0"
                    >
                      <Trash2 size={11} />
                    </button>
                  </div>

                  <div className="space-y-1">
                    <div className="space-y-0.5">
                      <div className="flex justify-between text-[9.5px] font-bold text-slate-500 dark:text-slate-400">
                        <span>{spec.densityLabel}</span>
                        <span className="tabular-nums">{Math.round(slot.density * 100)}%</span>
                      </div>
                      <input
                        type="range"
                        min={0.05}
                        max={1.5}
                        step={0.05}
                        value={slot.density}
                        onChange={(e) =>
                          updateEcoProp(item.kind, { density: Number(e.target.value) })
                        }
                        className="w-full h-1.5 accent-[#2BB673] cursor-pointer"
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <div className="space-y-0.5">
                        <div className="flex justify-between text-[9px] font-bold text-slate-500 dark:text-slate-400">
                          <span>{spec.sizeLabel}</span>
                          <span className="tabular-nums">{(slot.scale ?? 1.0).toFixed(2)}×</span>
                        </div>
                        <input
                          type="range"
                          min={0.35}
                          max={2.2}
                          step={0.05}
                          value={slot.scale ?? 1.0}
                          onChange={(e) =>
                            updateEcoProp(item.kind, { scale: Number(e.target.value) })
                          }
                          className="w-full h-1.5 accent-[#F3C454] cursor-pointer"
                        />
                      </div>
                      <div className="space-y-0.5">
                        <div className="flex justify-between text-[9px] font-bold text-slate-500 dark:text-slate-400">
                          <span>{spec.clumpLabel}</span>
                          <span className="tabular-nums">{Math.round((slot.clumping ?? 0.35) * 100)}%</span>
                        </div>
                        <input
                          type="range"
                          min={0}
                          max={1}
                          step={0.05}
                          value={slot.clumping ?? 0.35}
                          onChange={(e) =>
                            updateEcoProp(item.kind, { clumping: Number(e.target.value) })
                          }
                          className="w-full h-1.5 accent-[#38BDF8] cursor-pointer"
                        />
                      </div>
                    </div>
                    {spec.showDepth && (
                      <div className="space-y-0.5">
                        <div className="flex justify-between text-[9px] font-bold text-slate-500 dark:text-slate-400">
                          <span>{spec.depthLabel}</span>
                          <span className="tabular-nums">
                            {(slot.depthOffset ?? 0) >= 0 ? '+' : ''}
                            {(slot.depthOffset ?? 0).toFixed(2)}m
                          </span>
                        </div>
                        <input
                          type="range"
                          min={-0.8}
                          max={0.8}
                          step={0.04}
                          value={slot.depthOffset ?? 0}
                          onChange={(e) =>
                            updateEcoProp(item.kind, { depthOffset: Number(e.target.value) })
                          }
                          className="w-full h-1.5 accent-[#0EA5E9] cursor-pointer"
                        />
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* + Add Element dropdown */}
        <div className="pt-1.5 border-t border-slate-200/70 dark:border-white/10 flex items-center gap-1.5">
          <select
            value={addValue}
            onChange={(e) => setAddValue(e.target.value)}
            aria-label={`Add ${title} element`}
            className="flex-1 min-w-0 px-2 py-1.5 rounded-lg bg-white dark:bg-[#171A23] border border-slate-300/70 dark:border-white/15 text-[10.5px] font-bold"
          >
            <option value="">
              {addableItems.length > 0
                ? `Add ${title.toLowerCase()} element...`
                : `All ${title.toLowerCase()} added`}
            </option>
            {addableItems.map((it) => (
              <option key={it.kind} value={it.kind}>
                {it.label} — {it.hint}
              </option>
            ))}
          </select>
          <button
            type="button"
            disabled={!addValue}
            onClick={() => {
              if (!addValue) return;
              updateEcoProp(
                addValue as WaterEcosystemPropKind,
                { enabled: true, density: 0.65 },
                true
              );
              setAddValue('');
            }}
            className="px-2.5 py-1.5 rounded-lg bg-[#2BB673] hover:bg-[#239c62] disabled:opacity-40 text-[#0D1A12] text-[10px] font-display font-black uppercase inline-flex items-center gap-1 shrink-0 transition"
          >
            <Plus size={11} /> Add
          </button>
        </div>
      </div>
    );
  };

  const filteredPresets = useMemo(
    () =>
      presetCategory === 'all'
        ? WATER_ECOSYSTEM_PRESETS
        : WATER_ECOSYSTEM_PRESETS.filter((p) => p.category === presetCategory),
    [presetCategory]
  );

  const selectPresetKeepDrawMode = (preset: (typeof WATER_ECOSYSTEM_PRESETS)[number]) => {
    patchWaterMaker(`apply ${preset.label} preset`, preset.config, true);
    setTool('terrain');
    const alreadyDrawing = brush === 'carveRiver' || brush === 'paintWaterLake';
    if (!alreadyDrawing) {
      setBrush(preset.recommendedBrush);
    }
    setBrushRadius(Math.max(2, Math.min(20, Math.round(preset.config.defaultWidth * 2) / 2)));
  };

  return (
    <aside
      onPointerDownCapture={(e) => publishGuidanceFromControlEvent(e, controlHintBadge)}
      onFocusCapture={(e) => publishGuidanceFromControlEvent(e, controlHintBadge)}
      className={asideScrollClass}
    >
      {/* COMPACT 3×5 WATER SYSTEMS LIST (14 Major Systems + Slot 15 = Clear All Water) */}
      <div className="grid grid-cols-3 gap-1">
        {(
          [
            { id: 'river', presetId: 'river', label: 'River', draw: 'carveRiver' },
            { id: 'stream', presetId: 'stream', label: 'Stream', draw: 'carveRiver' },
            { id: 'creek', presetId: 'creek', label: 'Creek', draw: 'carveRiver' },
            { id: 'pond', presetId: 'pond', label: 'Pond', draw: 'paintWaterLake' },
            { id: 'lake', presetId: 'lake', label: 'Lake', draw: 'paintWaterLake' },
            { id: 'rapids', presetId: 'rapids', label: 'Rapids', draw: 'carveRiver' },
            { id: 'beach', presetId: 'beach', label: 'Beach', draw: 'paintWaterLake' },
            { id: 'waterfall', presetId: 'waterfall', label: 'Waterfall', draw: 'carveRiver' },
            { id: 'lagoon', presetId: 'lagoon', label: 'Lagoon', draw: 'paintWaterLake' },
            { id: 'mangroves', presetId: 'mangroves', label: 'Mangroves', draw: 'paintWaterLake' },
            { id: 'openSea', presetId: 'openSea', label: 'Open Sea', draw: 'paintWaterLake' },
            { id: 'icicles', presetId: 'icicles', label: 'Icicles', draw: 'carveRiver' },
            { id: 'frozen', presetId: 'glacier', label: 'Frozen', draw: 'paintWaterLake' },
            { id: 'cove', presetId: 'oceanReef', label: 'Cove', draw: 'paintWaterLake' },
          ] as Array<{
            id: string;
            presetId: string;
            label: string;
            draw: 'carveRiver' | 'paintWaterLake';
          }>
        ).map((sys) => {
          const preset =
            WATER_ECOSYSTEM_PRESETS.find((p) => p.id === sys.presetId) ??
            WATER_ECOSYSTEM_PRESETS[0];
          const isSelected = wmc.presetId === preset.id;
          const topHue = preset.config.waterColor ?? preset.swatch;
          const deepHue = preset.config.deepColor ?? preset.swatch;
          return (
            <button
              key={sys.id}
              type="button"
              data-testid={`water-system-${sys.id}`}
              onClick={() => {
                selectPresetKeepDrawMode(preset);
                if (!hasWaterHighlight) {
                  setTool('terrain');
                  setBrush(sys.draw);
                }
              }}
              title={`${sys.label} — ${preset.subtitle}`}
              className={`px-1.5 py-1.5 rounded-lg border text-left flex items-center gap-1.5 min-w-0 transition-colors cursor-pointer ${
                isSelected
                  ? 'bg-[#0EA5E9] border-[#0369A1] text-white shadow-sm'
                  : 'bg-white dark:bg-[#171A23] border-slate-200/80 dark:border-white/10 text-slate-900 dark:text-[#F0F4F8] hover:border-[#0EA5E9]'
              }`}
            >
              <span
                className="w-2 h-3.5 rounded-full shrink-0 border border-black/20"
                style={{
                  background: `linear-gradient(180deg, ${topHue} 0%, ${deepHue} 100%)`,
                }}
              />
              <span className="text-[10px] font-display font-black tracking-tight leading-none truncate">
                {sys.label}
              </span>
            </button>
          );
        })}

        {/* Slot 15: Clear All Painted Water (removes all water & restores ground) */}
        <button
          type="button"
          onClick={handleClearAllWater}
          disabled={paintedWaterCount === 0}
          title={
            paintedWaterCount > 0
              ? 'Erase all painted water and restore the original ground'
              : 'No painted water to clear yet'
          }
          className={`px-1.5 py-1.5 rounded-lg border flex items-center justify-center gap-1 transition-colors ${
            paintedWaterCount > 0
              ? 'bg-rose-500/15 hover:bg-rose-500/25 border-rose-500/60 text-rose-600 dark:text-rose-300 cursor-pointer'
              : 'bg-slate-200/40 dark:bg-white/[0.03] border-slate-300/40 dark:border-white/10 text-slate-400 dark:text-slate-600 cursor-not-allowed'
          }`}
        >
          <Trash2 size={11} className="shrink-0" />
          <span className="text-[9.5px] font-display font-black tracking-tight leading-none truncate">
            Clear All
          </span>
        </button>
      </div>

      {/* Subtle active indicator row when editing an isolated water body */}
      {hasWaterHighlight && (
        <div className="px-2.5 py-1.5 rounded-xl border flex items-center justify-between gap-2 bg-slate-100/80 dark:bg-[#1A202C] border-slate-300/60 dark:border-white/10 text-slate-800 dark:text-slate-100">
          <span className="flex items-center gap-1.5 text-[10px] font-bold truncate">
            <span className="w-2 h-2 rounded-full bg-[#F97316] shrink-0" />
            <span className="truncate">
              Editing {Math.max(highlightedStrokeCount + highlightedBodyCount, 1)} isolated {Math.max(highlightedStrokeCount + highlightedBodyCount, 1) === 1 ? 'area' : 'areas'}
            </span>
          </span>
          <button
            type="button"
            onClick={handleClearWaterHighlight}
            className="px-2 py-0.5 rounded-md bg-slate-200 hover:bg-slate-300 dark:bg-white/10 dark:hover:bg-white/20 text-slate-800 dark:text-slate-100 text-[9.5px] font-bold shrink-0 transition"
          >
            Clear
          </button>
        </div>
      )}

      {/* ALWAYS VISIBLE: Channel & Basin Profile + Overall Shape Sliders */}
      <div className="p-2.5 rounded-2xl bg-slate-100 dark:bg-[#1F2430] space-y-2 border border-slate-200/70 dark:border-white/5">
        <ScenerySectionHeader
          title="Channel & Basin Profile"
          accentColor="#0EA5E9"
          rightSlot={
            <button
              type="button"
              onClick={handleShallowBankLevel}
              className="px-2 py-0.5 rounded-md bg-sky-500/15 hover:bg-sky-500/25 border border-sky-400/60 text-sky-700 dark:text-sky-300 text-[9.5px] font-bold transition shrink-0 whitespace-nowrap"
              title="Make a gentle, shallow brook sitting nearly level with the surrounding banks"
            >
              Shallow Brook
            </button>
          }
        />

        <WaterCrossSectionPreview
          config={wmc}
          onChange={(patch, recordUndo) =>
            patchWaterMaker('adjust water cross-section', patch, recordUndo)
          }
        />

        <button
          type="button"
          onClick={() => setShapeSlidersOpen((v) => !v)}
          aria-expanded={shapeSlidersOpen}
          className="w-full px-2 py-1 rounded-lg bg-white/70 dark:bg-[#171A23] border border-slate-200/80 dark:border-white/10 flex items-center justify-between text-[10px] font-display font-black uppercase tracking-wide text-slate-700 dark:text-slate-200 hover:border-[#0EA5E9] transition"
        >
          <span className="flex items-center gap-1">
            {shapeSlidersOpen ? <ChevronDown size={12} /> : <ChevronRight size={12} />}
            Channel &amp; Basin Sliders
          </span>
          <span className="tabular-nums text-[9.5px] font-bold text-slate-500 dark:text-slate-400">
            {(liveWidth * 2).toFixed(0)}m · {wmc.depth.toFixed(1)}m deep
          </span>
        </button>

        {shapeSlidersOpen && (
          <div className="space-y-2 pt-1">

        <SliderRow
          label="Channel / Basin Width"
          valueLabel={`${(liveWidth * 2).toFixed(1)}m`}
          value={liveWidth}
          min={1.8}
          max={16.0}
          step={0.2}
          onChange={(nextW) => {
            patchWaterMaker('adjust water width', { defaultWidth: nextW });
            setBrushRadius(Math.max(2, Math.min(24, Math.round(nextW * 2) / 2)));
          }}
        />

        <div className="space-y-0.5">
          <div className="flex items-center justify-between text-[10.5px] font-semibold">
            <span>Bed Depth</span>
            <div className="flex items-center gap-1.5">
              <span className="tabular-nums text-[10px] text-slate-500">
                {wmc.depth.toFixed(2)}m
              </span>
              <button
                type="button"
                onClick={() =>
                  patchWaterMaker('toggle lock water depth', { lockDepth: !lockDepthOn }, true)
                }
                className={`flex items-center gap-0.5 px-1.5 py-0.5 rounded-md text-[9px] font-bold border transition ${
                  lockDepthOn
                    ? 'bg-sky-500/20 border-sky-400 text-sky-600 dark:text-sky-300'
                    : 'bg-white dark:bg-[#171A23] border-slate-300/60 dark:border-white/15 text-slate-500'
                }`}
                title="Lock uniform bed depth while painting"
              >
                {lockDepthOn ? <Lock size={9} /> : <Unlock size={9} />}
                {lockDepthOn ? 'Locked' : 'Free'}
              </button>
            </div>
          </div>
          <input
            type="range"
            min={0.05}
            max={4.5}
            step={0.05}
            value={wmc.depth}
            onChange={(e) => patchWaterMaker('adjust water depth', { depth: Number(e.target.value) })}
            className="w-full accent-[#0EA5E9]"
          />
        </div>

        <div className="space-y-0.5">
          <div className="flex items-center justify-between text-[10.5px] font-semibold">
            <span>Water Surface Altitude</span>
            <div className="flex items-center gap-1.5">
              <span className="tabular-nums text-[10px] text-slate-500">
                {(wmc.waterLevelOffset ?? 0.04) >= 0 ? '+' : ''}
                {(wmc.waterLevelOffset ?? 0.04).toFixed(2)}m
              </span>
              <button
                type="button"
                onClick={() =>
                  patchWaterMaker(
                    'toggle auto hug ground altitude',
                    { autoHugGround: !wmc.autoHugGround },
                    true
                  )
                }
                className={`px-1.5 py-0.5 rounded-md text-[9px] font-bold border transition ${
                  wmc.autoHugGround
                    ? 'bg-emerald-500/20 border-emerald-400 text-emerald-700 dark:text-emerald-300'
                    : 'bg-white dark:bg-[#171A23] border-slate-300/60 dark:border-white/15 text-slate-500'
                }`}
                title="Automatically match surface height to surrounding ground when painting"
              >
                {wmc.autoHugGround ? 'Hug Bank' : 'Sea Level'}
              </button>
            </div>
          </div>
          <input
            type="range"
            min={-2.0}
            max={8.0}
            step={0.05}
            value={wmc.waterLevelOffset ?? 0.04}
            onChange={(e) =>
              patchWaterMaker('adjust water surface altitude', {
                waterLevelOffset: Number(e.target.value),
              })
            }
            className="w-full accent-[#0EA5E9]"
          />
        </div>

        <div className="grid grid-cols-2 gap-2 pt-1 border-t border-slate-200/70 dark:border-white/10">
          <SliderRow
            label="Bank Slope"
            valueLabel={`${Math.round(wmc.bankSlope * 100)}%`}
            value={wmc.bankSlope}
            min={0.1}
            max={1.0}
            step={0.05}
            accentClass="accent-[#F59E0B]"
            onChange={(v) => patchWaterMaker('adjust bank slope', { bankSlope: v })}
          />
          <SliderRow
            label="Wading Shelf"
            valueLabel={`${Math.round((wmc.bankBench ?? 0.34) * 100)}%`}
            value={wmc.bankBench ?? 0.34}
            min={0}
            max={1.0}
            step={0.05}
            accentClass="accent-[#10B981]"
            onChange={(v) => patchWaterMaker('adjust shallow wading shelf', { bankBench: v })}
          />
          <SliderRow
            label="Shore Wobble"
            valueLabel={`${Math.round((wmc.edgeRoughness ?? 0.48) * 100)}%`}
            value={wmc.edgeRoughness ?? 0.48}
            min={0}
            max={1}
            step={0.05}
            onChange={(v) => patchWaterMaker('adjust shore edge roughness', { edgeRoughness: v })}
          />
          <SliderRow
            label="Bed Roughness"
            valueLabel={`${Math.round((wmc.bedRoughness ?? 0.35) * 100)}%`}
            value={wmc.bedRoughness ?? 0.35}
            min={0}
            max={1}
            step={0.05}
            onChange={(v) => patchWaterMaker('adjust bed roughness', { bedRoughness: v })}
          />
        </div>
          </div>
        )}
      </div>

      {/* 5 ELEMENT TABS: FLORA | FAUNA | ROCKS | GROUND | WATER */}
      <div
        role="tablist"
        aria-label="Water element tabs"
        className="sticky top-0 z-20 grid grid-cols-5 gap-1 p-1 rounded-2xl bg-[#13261B] border-[2.5px] border-[#365B43]"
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
              className={`py-1.5 px-0.5 rounded-xl text-[9px] font-display font-black uppercase tracking-tight flex flex-col items-center justify-center gap-0.5 transition whitespace-nowrap ${
                active
                  ? 'bg-[#0EA5E9] text-white shadow-sm border border-[#7DD3FC]/60'
                  : 'bg-[#1D3526] text-[#DCE8DF] hover:text-white border border-[#365B43]'
              }`}
            >
              {tab.icon}
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* ELEMENT TAB 1: FLORA (only active preset plants + Add Flora dropdown + Curated Palette) */}
      {activeTab === 'flora' && (
        <div className="space-y-2.5">
          {renderElementCategoryPanel(
            'Flora',
            '#2BB673',
            WATER_FLORA_KINDS,
            addFloraKind,
            setAddFloraKind,
            'No flora active in this preset yet — pick one below to add.'
          )}
          <div className="p-2.5 rounded-2xl bg-slate-100 dark:bg-[#1F2430] border border-slate-200/70 dark:border-white/5 space-y-2">
            <ScenerySectionHeader
              title="Vegetation Palette"
              accentColor="#2BB673"
              rightSlot={
                <button
                  type="button"
                  onClick={() =>
                    patchWaterMaker(
                      wmc.vegetationEnabled === false ? 'enable water vegetation' : 'disable water vegetation',
                      { vegetationEnabled: wmc.vegetationEnabled === false },
                      true
                    )
                  }
                  className={`px-2 py-0.5 rounded-md text-[9.5px] font-black uppercase border ${
                    wmc.vegetationEnabled !== false
                      ? 'bg-emerald-500/20 border-emerald-400 text-emerald-700 dark:text-emerald-300'
                      : 'bg-white dark:bg-[#171A23] border-slate-300 dark:border-white/15 text-slate-500'
                  }`}
                >
                  {wmc.vegetationEnabled !== false ? 'On' : 'Off'}
                </button>
              }
            />
            <select
              value={wmc.foliagePalette ?? 'woodlandFernsIrises'}
              onChange={(e) => applyFoliagePalette(e.target.value as WaterFoliagePaletteId)}
              aria-label="Curated foliage palette"
              className="w-full px-2.5 py-1.5 rounded-xl bg-white dark:bg-[#171A23] border border-slate-300/60 dark:border-white/10 text-[10.5px] font-bold"
            >
              {WATER_FOLIAGE_PALETTES.map((pal) => (
                <option key={pal.id} value={pal.id}>
                  {pal.recommendedFor.includes(wmc.presetId ?? 'creek') ? `★ ${pal.label}` : pal.label}
                </option>
              ))}
            </select>
          </div>
        </div>
      )}

      {/* ELEMENT TAB 2: FAUNA (only active preset creatures + Add Fauna dropdown) */}
      {activeTab === 'fauna' && (
        <div className="space-y-3">
          {renderElementCategoryPanel(
            'Fauna',
            '#38BDF8',
            WATER_FAUNA_KINDS,
            addFaunaKind,
            setAddFaunaKind,
            'No fauna active in this preset yet — add fish or dragonflies below.'
          )}
        </div>
      )}

      {/* ELEMENT TAB 3: ROCKS (only active preset stones + Rock Style & Wet/Moss Controls) */}
      {activeTab === 'rocks' && (
        <div className="space-y-2.5">
          {renderElementCategoryPanel(
            'Rocks & Stones',
            '#94A3B8',
            WATER_ROCK_KINDS,
            addRockKind,
            setAddRockKind,
            'No rocks active in this preset yet — add boulders, pebbles, or shells below.'
          )}
          <div className="p-2.5 rounded-2xl bg-slate-100 dark:bg-[#1F2430] border border-slate-200/70 dark:border-white/5 space-y-2">
            <ScenerySectionHeader title="Rock Style & Moss" accentColor="#94A3B8" />
            <div className="grid grid-cols-2 gap-1">
              {WATER_ROCK_STYLE_OPTIONS.map((ro) => (
                <button
                  key={ro.id}
                  type="button"
                  onClick={() =>
                    patchWaterMaker(`set rock style ${ro.label}`, { rockStyle: ro.id as WaterRockStyleId }, true)
                  }
                  className={`py-1 px-2 rounded-lg text-[10px] font-bold border truncate transition ${
                    (wmc.rockStyle ?? 'granite') === ro.id
                      ? 'bg-[#0EA5E9] border-[#0369A1] text-white'
                      : 'bg-white dark:bg-[#171A23] border-slate-200/80 dark:border-white/10'
                  }`}
                >
                  {ro.label}
                </button>
              ))}
            </div>
            <SliderRow
              label="Wet Boulder Waterline"
              valueLabel={`${Math.round((wmc.boulderWaterline ?? 1.05) * 100)}%`}
              value={wmc.boulderWaterline ?? 1.05}
              min={0}
              max={1.5}
              step={0.05}
              onChange={(v) => patchWaterMaker('adjust boulder waterline', { boulderWaterline: v })}
            />
            <SliderRow
              label="Boulder Moss Coverage"
              valueLabel={`${Math.round((wmc.rockMossLichen ?? 1.0) * 100)}%`}
              value={wmc.rockMossLichen ?? 1.0}
              min={0}
              max={1.5}
              step={0.05}
              accentClass="accent-[#22C55E]"
              onChange={(v) => patchWaterMaker('adjust rock moss', { rockMossLichen: v })}
            />
            <SliderRow
              label="Rock Specular Shine"
              valueLabel={`${Math.round((wmc.rockSpecular ?? 0.35) * 100)}%`}
              value={wmc.rockSpecular ?? 0.35}
              min={0}
              max={1}
              step={0.05}
              onChange={(v) => patchWaterMaker('adjust rock shine', { rockSpecular: v })}
            />
            <SliderRow
              label="Stone & Moss 3D Relief"
              valueLabel={`${Math.round((wmc.rockMossBump ?? 1.15) * 100)}%`}
              value={wmc.rockMossBump ?? 1.15}
              min={0}
              max={1.8}
              step={0.05}
              accentClass="accent-[#15803D]"
              onChange={(v) => patchWaterMaker('adjust rock moss relief', { rockMossBump: v })}
            />
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* HIDDEN LEGACY CARVE BLOCK (kept inert to avoid churn)               */}
      {/* =================================================================== */}
      {false && (
        <div className="space-y-3">
          {/* Curated Look & Mood Preset Strip (works with BOTH Draw Spline & Paint Basin) */}
          <div className="p-2.5 rounded-2xl bg-slate-100 dark:bg-[#1F2430] space-y-2 border border-slate-200/70 dark:border-white/5">
            <ScenerySectionHeader
              title="Water Presets"
              badge={`${filteredPresets.length}/${WATER_ECOSYSTEM_PRESETS.length}`}
              accentColor="#0EA5E9"
              rightSlot={
                <button
                  type="button"
                  onClick={() => {
                    patchWaterMaker('start water from scratch', SCRATCH_WATER_CONFIG, true);
                    if (!hasWaterHighlight && brush !== 'carveRiver' && brush !== 'paintWaterLake') {
                      setTool('terrain');
                      setBrush('paintWaterLake');
                    }
                  }}
                  className={`flex items-center gap-1 px-2 py-0.5 rounded-md border text-[9.5px] font-bold transition whitespace-nowrap shrink-0 ${
                    wmc.presetId === 'scratch'
                      ? 'bg-sky-500/20 border-sky-400 text-sky-600 dark:text-sky-300'
                      : 'bg-white dark:bg-[#171A23] border-slate-300/60 dark:border-white/10 hover:border-sky-400'
                  }`}
                  title="Reset props to a neutral clean water body"
                >
                  <RotateCcw size={9} /> Scratch
                </button>
              }
            />

            {/* Category Filter Bar */}
            <div className="grid grid-cols-5 gap-1">
              {(
                [
                  { id: 'all', label: 'All' },
                  { id: 'streams', label: 'Streams' },
                  { id: 'basins', label: 'Basins' },
                  { id: 'coast', label: 'Coast' },
                  { id: 'frozen', label: 'Frozen' },
                ] as const
              ).map((cat) => {
                const active = presetCategory === cat.id;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setPresetCategory(cat.id)}
                    className={`py-1 px-1 rounded-lg text-[9.5px] font-bold transition whitespace-nowrap ${
                      active
                        ? 'bg-[#0EA5E9] text-white'
                        : 'bg-white dark:bg-[#171A23] text-slate-600 dark:text-slate-300 hover:text-sky-500'
                    }`}
                  >
                    {cat.label}
                  </button>
                );
              })}
            </div>

            {/* Single Clean Preset Selector + Active Swatch */}
            {(() => {
              const activePreset =
                WATER_ECOSYSTEM_PRESETS.find((p) => p.id === (wmc.presetId ?? 'creek')) ??
                WATER_ECOSYSTEM_PRESETS[0];
              return (
                <div className="space-y-1.5">
                  <div className="flex items-center gap-1.5">
                    <span
                      className="w-3.5 h-3.5 rounded-full shrink-0 border border-black/20"
                      style={{ backgroundColor: activePreset?.swatch ?? wmc.waterColor }}
                    />
                    <select
                      value={wmc.presetId ?? 'creek'}
                      onChange={(e) => {
                        const found = WATER_ECOSYSTEM_PRESETS.find((p) => p.id === e.target.value);
                        if (found) selectPresetKeepDrawMode(found);
                      }}
                      aria-label="Water preset dropdown"
                      className="flex-1 min-w-0 px-2.5 py-1.5 rounded-xl bg-white dark:bg-[#171A23] border border-slate-300/60 dark:border-white/10 text-[11px] font-bold"
                    >
                      {(filteredPresets.length > 0 ? filteredPresets : WATER_ECOSYSTEM_PRESETS).map(
                        (p) => (
                          <option key={p.id} value={p.id}>
                            {p.label} — {p.subtitle}
                          </option>
                        )
                      )}
                    </select>
                  </div>
                  <div className="flex items-center justify-between gap-2 px-0.5">
                    <span className="text-[9.5px] text-slate-500 dark:text-slate-400 truncate">
                      {activePreset?.subtitle ?? 'Custom water look'}
                    </span>
                    <button
                      type="button"
                      onClick={() => setPresetGridOpen((v) => !v)}
                      aria-expanded={presetGridOpen}
                      className="flex items-center gap-0.5 text-[9.5px] font-bold text-sky-600 dark:text-sky-300 hover:underline whitespace-nowrap shrink-0"
                    >
                      {presetGridOpen ? <ChevronDown size={11} /> : <ChevronRight size={11} />}
                      {presetGridOpen ? 'Hide Swatches' : 'Browse Swatches'}
                    </button>
                  </div>
                </div>
              );
            })()}

            {presetGridOpen && (
              <div className="grid grid-cols-2 gap-1.5 max-h-52 overflow-y-auto pt-1 pr-0.5 border-t border-slate-200/70 dark:border-white/10">
                {filteredPresets.map((preset) => {
                  const isSelected = wmc.presetId === preset.id;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => selectPresetKeepDrawMode(preset)}
                      className={`px-2 py-1.5 rounded-xl text-left border transition ${
                        isSelected
                          ? 'bg-sky-500/15 dark:bg-sky-500/20 border-sky-400 shadow-sm'
                          : 'bg-white dark:bg-[#171A23] border-transparent hover:border-sky-400/50'
                      }`}
                    >
                      <div className="flex items-center gap-1.5">
                        <span
                          className="w-2.5 h-2.5 rounded-full shrink-0 border border-black/20"
                          style={{ backgroundColor: preset.swatch }}
                        />
                        <span className="text-[10.5px] font-bold leading-tight truncate">
                          {preset.label}
                        </span>
                      </div>
                      <div className="text-[8.5px] text-slate-500 dark:text-slate-400 leading-tight mt-0.5 line-clamp-1">
                        {preset.subtitle}
                      </div>
                    </button>
                  );
                })}
              </div>
            )}

            {/* Compact Sides / Bank Walls Selector + Stamp Actions */}
            <div className="pt-1.5 border-t border-slate-200/70 dark:border-white/10 space-y-1.5">
              <div className="flex items-center gap-2">
                <span className="text-[9.5px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 shrink-0">
                  Sides
                </span>
                <select
                  value={wmc.sideWallMaterial ?? 'terrainSoil'}
                  onChange={(e) =>
                    patchWaterMaker(
                      'set water side wall material',
                      { sideWallMaterial: e.target.value as WaterSideWallMaterial },
                      true
                    )
                  }
                  aria-label="Water side wall material"
                  className="flex-1 min-w-0 px-2 py-1 rounded-lg bg-white dark:bg-[#171A23] border border-slate-300/60 dark:border-white/10 text-[10.5px] font-semibold"
                >
                  {WATER_SIDE_WALL_OPTIONS.map((opt) => (
                    <option key={opt.id} value={opt.id}>
                      {opt.label} — {opt.subtitle}
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => addNewWater('river')}
                  className="py-1.5 rounded-lg text-[10px] font-bold bg-white dark:bg-[#171A23] text-slate-700 dark:text-slate-200 hover:text-sky-500 transition whitespace-nowrap"
                >
                  + Stamp River in View
                </button>
                <button
                  type="button"
                  onClick={() => addNewWater('lake')}
                  className="py-1.5 rounded-lg text-[10px] font-bold bg-white dark:bg-[#171A23] text-slate-700 dark:text-slate-200 hover:text-sky-500 transition whitespace-nowrap"
                >
                  + Stamp Pond in View
                </button>
              </div>
            </div>
          </div>

          {/* Cross-Section & Carving Profile */}
          <div className="p-2.5 rounded-2xl bg-slate-100 dark:bg-[#1F2430] space-y-2.5 border border-slate-200/70 dark:border-white/5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Channel &amp; Basin Profile
              </span>
              <button
                type="button"
                onClick={handleShallowBankLevel}
                className="px-2 py-0.5 rounded-md bg-sky-500/15 hover:bg-sky-500/25 border border-sky-400/60 text-sky-700 dark:text-sky-300 text-[9.5px] font-bold transition shrink-0 whitespace-nowrap"
                title="Make a gentle, shallow brook sitting nearly level with the surrounding banks"
              >
                Shallow Brook
              </button>
            </div>

            <WaterCrossSectionPreview
              config={wmc}
              onChange={(patch, recordUndo) =>
                patchWaterMaker('adjust water cross-section', patch, recordUndo)
              }
            />

            <SliderRow
              label="Channel / Basin Width"
              valueLabel={`${(liveWidth * 2).toFixed(1)}m`}
              value={liveWidth}
              min={1.8}
              max={16.0}
              step={0.2}
              onChange={(nextW) => {
                patchWaterMaker('adjust water width', { defaultWidth: nextW });
                setBrushRadius(Math.max(2, Math.min(24, Math.round(nextW * 2) / 2)));
              }}
            />

            <div className="space-y-0.5">
              <div className="flex items-center justify-between text-[10.5px] font-semibold">
                <span>Bed Depth</span>
                <div className="flex items-center gap-1.5">
                  <span className="tabular-nums text-[10px] text-slate-500">
                    {wmc.depth.toFixed(2)}m
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      patchWaterMaker('toggle lock water depth', { lockDepth: !lockDepthOn }, true)
                    }
                    className={`flex items-center gap-0.5 px-1.5 py-0.5 rounded-md text-[9px] font-bold border transition ${
                      lockDepthOn
                        ? 'bg-sky-500/20 border-sky-400 text-sky-600 dark:text-sky-300'
                        : 'bg-white dark:bg-[#171A23] border-slate-300/60 dark:border-white/15 text-slate-500'
                    }`}
                    title="Lock uniform bed depth while painting"
                  >
                    {lockDepthOn ? <Lock size={9} /> : <Unlock size={9} />}
                    {lockDepthOn ? 'Locked' : 'Free'}
                  </button>
                </div>
              </div>
              <input
                type="range"
                min={0.05}
                max={4.5}
                step={0.05}
                value={wmc.depth}
                onChange={(e) => patchWaterMaker('adjust water depth', { depth: Number(e.target.value) })}
                className="w-full accent-[#0EA5E9]"
              />
            </div>

            <div className="space-y-0.5">
              <div className="flex items-center justify-between text-[10.5px] font-semibold">
                <span>Water Surface Altitude</span>
                <div className="flex items-center gap-1.5">
                  <span className="tabular-nums text-[10px] text-slate-500">
                    {(wmc.waterLevelOffset ?? 0.04) >= 0 ? '+' : ''}
                    {(wmc.waterLevelOffset ?? 0.04).toFixed(2)}m
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      patchWaterMaker(
                        'toggle auto hug ground altitude',
                        { autoHugGround: !wmc.autoHugGround },
                        true
                      )
                    }
                    className={`px-1.5 py-0.5 rounded-md text-[9px] font-bold border transition ${
                      wmc.autoHugGround
                        ? 'bg-emerald-500/20 border-emerald-400 text-emerald-700 dark:text-emerald-300'
                        : 'bg-white dark:bg-[#171A23] border-slate-300/60 dark:border-white/15 text-slate-500'
                    }`}
                    title="Automatically match surface height to surrounding ground when painting"
                  >
                    {wmc.autoHugGround ? 'Hug Bank' : 'Sea Level'}
                  </button>
                </div>
              </div>
              <input
                type="range"
                min={-2.0}
                max={8.0}
                step={0.05}
                value={wmc.waterLevelOffset ?? 0.04}
                onChange={(e) =>
                  patchWaterMaker('adjust water surface altitude', {
                    waterLevelOffset: Number(e.target.value),
                  })
                }
                className="w-full accent-[#0EA5E9]"
              />
            </div>

            {/* Fine Bank Slope & Texture Drawer */}
            <div className="pt-1 border-t border-slate-200/70 dark:border-white/10">
              <button
                type="button"
                onClick={() => setCarveFineOpen((v) => !v)}
                aria-expanded={carveFineOpen}
                className="w-full py-1 flex items-center justify-between gap-2 text-left text-[10px] font-bold text-slate-600 dark:text-slate-300 hover:text-sky-500 transition-colors"
              >
                <span className="flex items-center gap-1">
                  {carveFineOpen ? <ChevronDown size={12} /> : <ChevronRight size={12} />}
                  Adjust Slope, Shelf &amp; Bed Texture
                </span>
                <span className="tabular-nums text-[9.5px] font-normal text-slate-500">
                  Slope {Math.round(wmc.bankSlope * 100)}%
                </span>
              </button>
              {carveFineOpen && (
                <div className="grid grid-cols-2 gap-2.5 pt-2">
                  <SliderRow
                    label="Bank Slope"
                    valueLabel={`${Math.round(wmc.bankSlope * 100)}%`}
                    value={wmc.bankSlope}
                    min={0.1}
                    max={1.0}
                    step={0.05}
                    accentClass="accent-[#F59E0B]"
                    onChange={(v) => patchWaterMaker('adjust bank slope', { bankSlope: v })}
                  />
                  <SliderRow
                    label="Wading Shelf"
                    valueLabel={`${Math.round((wmc.bankBench ?? 0.34) * 100)}%`}
                    value={wmc.bankBench ?? 0.34}
                    min={0}
                    max={1.0}
                    step={0.05}
                    accentClass="accent-[#10B981]"
                    onChange={(v) => patchWaterMaker('adjust shallow wading shelf', { bankBench: v })}
                  />
                  <SliderRow
                    label="Shore Wobble"
                    valueLabel={`${Math.round((wmc.edgeRoughness ?? 0.48) * 100)}%`}
                    value={wmc.edgeRoughness ?? 0.48}
                    min={0}
                    max={1}
                    step={0.05}
                    onChange={(v) => patchWaterMaker('adjust shore edge roughness', { edgeRoughness: v })}
                  />
                  <SliderRow
                    label="Bed Roughness"
                    valueLabel={`${Math.round((wmc.bedRoughness ?? 0.35) * 100)}%`}
                    value={wmc.bedRoughness ?? 0.35}
                    min={0}
                    max={1}
                    step={0.05}
                    onChange={(v) => patchWaterMaker('adjust bed roughness', { bedRoughness: v })}
                  />
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* ELEMENT TAB 4: GROUND (Edge Overhang, Bank, Bed, Water Stain)       */}
      {/* =================================================================== */}
      {activeTab === 'ground' && (
        <div className="space-y-3">
          {/* Quick Bank Style + Auto-Layer */}
          <div className="p-2.5 rounded-2xl bg-slate-100 dark:bg-[#1F2430] space-y-2">
            <ScenerySectionHeader
              title="Bank & Bed Style"
              accentColor="#F59E0B"
              rightSlot={
                <button
                  type="button"
                  data-testid="auto-layer-river-btn"
                  onClick={handleAutoLayerBanksAndBed}
                  className="px-2 py-0.5 rounded-md bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-700 dark:text-emerald-300 text-[9.5px] font-extrabold transition"
                  title="Apply Rim, Bank, and Bed soil tiers to all carved shorelines"
                >
                  Auto-Layer
                </button>
              }
            />
            <div className="grid grid-cols-2 gap-1">
              {BANK_STYLE_OPTIONS.map((opt) => {
                const active = (wmc.bankStyle ?? 'wildDirt') === opt.id;
                const bankCol = opt.patch.bankTintColor ?? '#5A3E2A';
                const bedCol = opt.patch.bedTintColor ?? '#8B877E';
                return (
                  <button
                    key={opt.id}
                    type="button"
                    title={opt.hint}
                    onClick={() => applyBankStyle(opt.id)}
                    className={`px-2 py-1.5 rounded-lg border flex items-center gap-1.5 min-w-0 text-left text-[10px] font-extrabold transition cursor-pointer ${
                      active
                        ? 'bg-[#0EA5E9] border-[#0369A1] text-white shadow-sm'
                        : 'bg-white dark:bg-[#171A23] border-slate-200/80 dark:border-white/10 text-slate-700 dark:text-slate-200 hover:border-[#0EA5E9]'
                    }`}
                  >
                    <span
                      className="w-2.5 h-2.5 rounded-full shrink-0 border border-black/20"
                      style={{
                        background: `linear-gradient(135deg, ${bankCol} 52%, ${bedCol} 100%)`,
                      }}
                    />
                    <span className="leading-tight truncate">{opt.label}</span>
                  </button>
                );
              })}
            </div>

            {/* Clean Hairline-Separated 3-Tier Soil Stack: EDGE -> BANK -> BED */}
            <div className="rounded-xl bg-white dark:bg-[#171A23] border border-slate-200/70 dark:border-white/5 divide-y divide-slate-100 dark:divide-white/5">
              {/* Tier 1: EDGE (Where the bank meets the surrounding ground) */}
              <div className="p-2.5 space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <span className="text-[11px] font-display font-black uppercase tracking-wide text-emerald-600 dark:text-emerald-400">
                      Edge
                    </span>
                    <span className="ml-1.5 text-[9px] font-semibold text-slate-500 dark:text-slate-400">
                      meets ground
                    </span>
                  </div>
                  <span className="text-[10px] font-semibold text-slate-600 dark:text-slate-300">
                    {WATER_SOIL_OPTIONS.find((o) => o.value === wmc.topRimSoil)?.label ?? wmc.topRimSoil}
                  </span>
                </div>
                <WaterSoilTexturePicker
                  value={wmc.topRimSoil}
                  accentRingClass="border-emerald-400 ring-emerald-500/70"
                  onChange={(next) =>
                    patchWaterMaker('change edge soil', { topRimSoil: next }, true)
                  }
                />
                <div className="grid grid-cols-2 gap-2 pt-0.5">
                  <SliderRow
                    label="Depth"
                    valueLabel={`${(wmc.edgeDepth ?? 0.35).toFixed(2)}m`}
                    value={wmc.edgeDepth ?? 0.35}
                    min={0.05}
                    max={1.5}
                    step={0.05}
                    accentClass="accent-[#22C55E]"
                    onChange={(v) => patchWaterMaker('adjust edge depth', { edgeDepth: v })}
                  />
                  <SliderRow
                    label="Size"
                    valueLabel={`${wmc.topRimAltitude.toFixed(2)}m`}
                    value={wmc.topRimAltitude}
                    min={0.05}
                    max={1.2}
                    step={0.05}
                    accentClass="accent-[#22C55E]"
                    onChange={(v) => patchWaterMaker('adjust edge size', { topRimAltitude: v })}
                  />
                  <SliderRow
                    label="Transition"
                    valueLabel={
                      (wmc.edgeTransition ?? wmc.layerContrast ?? 1.0) < 0.6
                        ? 'Smooth'
                        : (wmc.edgeTransition ?? wmc.layerContrast ?? 1.0) > 1.1
                        ? 'Sharp'
                        : 'Mid'
                    }
                    value={wmc.edgeTransition ?? wmc.layerContrast ?? 1.0}
                    min={0.15}
                    max={1.5}
                    step={0.05}
                    accentClass="accent-[#10B981]"
                    onChange={(v) =>
                      patchWaterMaker('adjust edge transition', { edgeTransition: v, layerContrast: v })
                    }
                  />
                  <SliderRow
                    label="Edge Noise"
                    valueLabel={`${Math.round((wmc.edgeNoise ?? wmc.edgeRoughness ?? 0.48) * 100)}%`}
                    value={wmc.edgeNoise ?? wmc.edgeRoughness ?? 0.48}
                    min={0}
                    max={1}
                    step={0.05}
                    accentClass="accent-[#34D399]"
                    onChange={(v) =>
                      patchWaterMaker('adjust edge noise', { edgeNoise: v, edgeRoughness: v })
                    }
                  />
                </div>
              </div>

              {/* Tier 2: BANK (The sloping side wall) */}
              <div className="p-2.5 space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <span className="text-[11px] font-display font-black uppercase tracking-wide text-amber-600 dark:text-amber-400">
                      Bank
                    </span>
                    <span className="ml-1.5 text-[9px] font-semibold text-slate-500 dark:text-slate-400">
                      side slope
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span className="text-[10px] font-semibold text-slate-600 dark:text-slate-300">
                      {WATER_SOIL_OPTIONS.find((o) => o.value === wmc.bankSoil)?.label ?? wmc.bankSoil}
                    </span>
                    <input
                      type="color"
                      value={wmc.bankTintColor}
                      onChange={(e) =>
                        patchWaterMaker('tint bank soil', { bankTintColor: e.target.value })
                      }
                      title="Tint bank soil"
                      className="w-5 h-4 rounded border-0 bg-transparent cursor-pointer"
                    />
                  </div>
                </div>
                <WaterSoilTexturePicker
                  value={wmc.bankSoil}
                  accentRingClass="border-amber-400 ring-amber-500/70"
                  onChange={(next) =>
                    patchWaterMaker('change bank soil', { bankSoil: next }, true)
                  }
                />
                <div className="grid grid-cols-2 gap-2 pt-0.5">
                  <SliderRow
                    label="Depth"
                    valueLabel={`${(wmc.bankDepth ?? 0.65).toFixed(2)}m`}
                    value={wmc.bankDepth ?? 0.65}
                    min={0.1}
                    max={2.0}
                    step={0.05}
                    accentClass="accent-[#F59E0B]"
                    onChange={(v) => patchWaterMaker('adjust bank depth', { bankDepth: v })}
                  />
                  <SliderRow
                    label="Size"
                    valueLabel={`${wmc.bankTransitionAltitude >= 0 ? '+' : ''}${wmc.bankTransitionAltitude.toFixed(2)}m`}
                    value={wmc.bankTransitionAltitude}
                    min={-1.4}
                    max={0.2}
                    step={0.05}
                    accentClass="accent-[#F59E0B]"
                    onChange={(v) =>
                      patchWaterMaker('adjust bank size', { bankTransitionAltitude: v })
                    }
                  />
                  <SliderRow
                    label="Transition"
                    valueLabel={
                      (wmc.bankTransition ?? wmc.layerContrast ?? 1.0) < 0.6
                        ? 'Smooth'
                        : (wmc.bankTransition ?? wmc.layerContrast ?? 1.0) > 1.1
                        ? 'Sharp'
                        : 'Mid'
                    }
                    value={wmc.bankTransition ?? wmc.layerContrast ?? 1.0}
                    min={0.15}
                    max={1.5}
                    step={0.05}
                    accentClass="accent-[#D97706]"
                    onChange={(v) =>
                      patchWaterMaker('adjust bank transition', { bankTransition: v, layerContrast: v })
                    }
                  />
                  <SliderRow
                    label="Edge Noise"
                    valueLabel={`${Math.round((wmc.bankNoise ?? 0.45) * 100)}%`}
                    value={wmc.bankNoise ?? 0.45}
                    min={0}
                    max={1}
                    step={0.05}
                    accentClass="accent-[#FBBF24]"
                    onChange={(v) => patchWaterMaker('adjust bank edge noise', { bankNoise: v })}
                  />
                </div>
              </div>

              {/* Tier 3: BED (The bottom floor under water) */}
              <div className="p-2.5 space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <span className="text-[11px] font-display font-black uppercase tracking-wide text-sky-600 dark:text-sky-400">
                      Bed
                    </span>
                    <span className="ml-1.5 text-[9px] font-semibold text-slate-500 dark:text-slate-400">
                      bottom floor
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span className="text-[10px] font-semibold text-slate-600 dark:text-slate-300">
                      {WATER_SOIL_OPTIONS.find((o) => o.value === wmc.bedSoil)?.label ?? wmc.bedSoil}
                    </span>
                    <input
                      type="color"
                      value={wmc.bedTintColor}
                      onChange={(e) =>
                        patchWaterMaker('tint water bed', { bedTintColor: e.target.value })
                      }
                      title="Tint riverbed & pebbles"
                      className="w-5 h-4 rounded border-0 bg-transparent cursor-pointer"
                    />
                  </div>
                </div>
                <WaterSoilTexturePicker
                  value={wmc.bedSoil}
                  accentRingClass="border-sky-400 ring-sky-500/70"
                  onChange={(next) =>
                    patchWaterMaker('change bed soil', { bedSoil: next }, true)
                  }
                />
                <div className="grid grid-cols-2 gap-2 pt-0.5">
                  <SliderRow
                    label="Depth"
                    valueLabel={`${wmc.depth.toFixed(2)}m`}
                    value={wmc.depth}
                    min={0.05}
                    max={4.5}
                    step={0.05}
                    accentClass="accent-[#0EA5E9]"
                    onChange={(v) => patchWaterMaker('adjust bed depth', { depth: v })}
                  />
                  <SliderRow
                    label="Size"
                    valueLabel={`${Math.round((wmc.bedSize ?? 1.0) * 100)}%`}
                    value={wmc.bedSize ?? 1.0}
                    min={0.3}
                    max={1.8}
                    step={0.05}
                    accentClass="accent-[#0EA5E9]"
                    onChange={(v) => patchWaterMaker('adjust bed size', { bedSize: v })}
                  />
                  <SliderRow
                    label="Transition"
                    valueLabel={
                      (wmc.bedTransition ?? wmc.layerContrast ?? 1.0) < 0.6
                        ? 'Smooth'
                        : (wmc.bedTransition ?? wmc.layerContrast ?? 1.0) > 1.1
                        ? 'Sharp'
                        : 'Mid'
                    }
                    value={wmc.bedTransition ?? wmc.layerContrast ?? 1.0}
                    min={0.15}
                    max={1.5}
                    step={0.05}
                    accentClass="accent-[#0284C7]"
                    onChange={(v) =>
                      patchWaterMaker('adjust bed transition', { bedTransition: v, layerContrast: v })
                    }
                  />
                  <SliderRow
                    label="Edge Noise"
                    valueLabel={`${Math.round((wmc.bedRoughness ?? 0.35) * 100)}%`}
                    value={wmc.bedRoughness ?? 0.35}
                    min={0}
                    max={1}
                    step={0.05}
                    accentClass="accent-[#38BDF8]"
                    onChange={(v) => patchWaterMaker('adjust bed edge noise', { bedRoughness: v })}
                  />
                </div>
              </div>

                {/* Water Stain Line (real wet waterline & mud darkening right where water meets the bank) */}
                <div className="p-2.5 space-y-1.5 bg-teal-500/[0.06] dark:bg-teal-500/[0.08]">
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <span className="text-[11px] font-display font-black uppercase tracking-wide text-teal-700 dark:text-teal-300">
                        Water Stain Line
                      </span>
                      <span className="ml-1.5 text-[9px] font-semibold text-slate-500 dark:text-slate-400">
                        wet darkening
                      </span>
                    </div>
                    <span className="tabular-nums text-[9.5px] font-bold text-teal-700 dark:text-teal-300">
                      {Math.round((wmc.shoreWetness ?? 1.0) * 100)}%
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <SliderRow
                      label="Darkness / Sheen"
                      valueLabel={`${Math.round((wmc.shoreWetness ?? 1.0) * 100)}%`}
                      value={wmc.shoreWetness ?? 1.0}
                      min={0}
                      max={1.5}
                      step={0.05}
                      accentClass="accent-[#14B8A6]"
                      onChange={(v) => patchWaterMaker('adjust water stain wetness', { shoreWetness: v })}
                    />
                    <SliderRow
                      label="Stain Height"
                      valueLabel={`${Math.round((wmc.shoreMarginDepth ?? 1.0) * 100)}%`}
                      value={wmc.shoreMarginDepth ?? 1.0}
                      min={0}
                      max={2.0}
                      step={0.05}
                      accentClass="accent-[#0D9488]"
                      onChange={(v) => patchWaterMaker('adjust water stain height', { shoreMarginDepth: v })}
                    />
                    <SliderRow
                      label="Mud & Silt Mix"
                      valueLabel={`${Math.round((wmc.shoreGravelMix ?? 0.9) * 100)}%`}
                      value={wmc.shoreGravelMix ?? 0.9}
                      min={0}
                      max={1.4}
                      step={0.05}
                      accentClass="accent-[#D97706]"
                      onChange={(v) => patchWaterMaker('adjust water stain mud mix', { shoreGravelMix: v })}
                    />
                    <SliderRow
                      label="Rock Waterline"
                      valueLabel={`${Math.round((wmc.boulderWaterline ?? 1.05) * 100)}%`}
                      value={wmc.boulderWaterline ?? 1.05}
                      min={0}
                      max={1.5}
                      step={0.05}
                      accentClass="accent-[#0EA5E9]"
                      onChange={(v) => patchWaterMaker('adjust rock waterline stain', { boulderWaterline: v })}
                    />
                  </div>
                </div>

              {/* Optional: 3D Canyon / Cliff Walls (only for steep gorges & ravines) */}
              <div>
                <button
                  type="button"
                  onClick={() => setSideWallsOpen((v) => !v)}
                  aria-expanded={sideWallsOpen}
                  className="w-full px-2.5 py-2 flex items-center justify-between gap-2 text-left hover:bg-slate-50 dark:hover:bg-white/[0.03] transition-colors"
                >
                  <span className="flex items-center gap-1.5 min-w-0">
                    {sideWallsOpen ? (
                      <ChevronDown size={13} className="text-orange-500 shrink-0" />
                    ) : (
                      <ChevronRight size={13} className="text-orange-500 shrink-0" />
                    )}
                    <span className="text-[10px] font-bold uppercase tracking-wide text-orange-600 dark:text-orange-400 truncate">
                      Sides / Canyon Walls
                    </span>
                  </span>
                  <span className="text-[9.5px] text-slate-500 dark:text-slate-400 truncate shrink-0">
                    {WATER_SIDE_WALL_OPTIONS.find(
                      (o) => o.id === (wmc.sideWallMaterial ?? 'terrainSoil')
                    )?.label ?? 'Terrain Bank'}
                  </span>
                </button>
                {sideWallsOpen && (
                  <div className="px-2.5 pb-2.5 pt-1 space-y-2 border-t border-slate-100 dark:border-white/5">
                    <div className="grid grid-cols-2 gap-1">
                      {WATER_SIDE_WALL_OPTIONS.map((opt) => {
                        const active = (wmc.sideWallMaterial ?? 'terrainSoil') === opt.id;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            title={opt.subtitle}
                            onClick={() =>
                              patchWaterMaker(
                                `set sides material ${opt.label}`,
                                { sideWallMaterial: opt.id },
                                true
                              )
                            }
                            className={`p-1.5 rounded-lg border text-left transition ${
                              active
                                ? 'bg-orange-500/15 border-orange-400 text-orange-950 dark:text-orange-100'
                                : 'bg-slate-50 dark:bg-[#1E2330] border-transparent hover:border-orange-400/50'
                            }`}
                          >
                            <div className="flex items-center gap-1.5">
                              <span
                                className="w-2.5 h-2.5 rounded-full shrink-0 border border-black/20"
                                style={{ backgroundColor: opt.swatch }}
                              />
                              <span className="text-[10px] font-bold truncate">{opt.label}</span>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                    <SliderRow
                      label="Side Wall Height"
                      valueLabel={`${(wmc.sideWallHeight ?? 2.6).toFixed(1)}m`}
                      value={wmc.sideWallHeight ?? 2.6}
                      min={1.4}
                      max={8.0}
                      step={0.2}
                      accentClass="accent-[#CF8B57]"
                      onChange={(v) =>
                        patchWaterMaker('adjust water side wall height', { sideWallHeight: v })
                      }
                    />
                    {paintedWaterCount > 0 && (
                      <button
                        type="button"
                        onClick={() => applyWaterSidesToActive()}
                        className="w-full py-1.5 px-2 rounded-lg bg-[#CF8B57]/15 hover:bg-[#CF8B57]/25 border border-[#CF8B57]/50 text-[#9A5B2A] dark:text-[#F4C49B] text-[10px] font-bold transition"
                      >
                        + Apply Sides Material to {hasWaterHighlight ? 'Selected Water' : 'All Streams'}
                      </button>
                    )}
                  </div>
                )}
              </div>
            </div>

            <SliderRow
              label="Soil Tier Contrast"
              valueLabel={`${Math.round(wmc.layerContrast * 100)}%`}
              value={wmc.layerContrast}
              min={0.2}
              max={1.5}
              step={0.05}
              accentClass="accent-[#22C55E]"
              onChange={(v) => patchWaterMaker('adjust soil layer contrast', { layerContrast: v })}
            />

            <label className="flex items-center justify-between text-[10.5px] font-semibold cursor-pointer pt-0.5">
              <span>3D Overhanging Grass Bank Lip</span>
              <input
                type="checkbox"
                checked={wmc.grassOverhangEnabled}
                onChange={(e) =>
                  patchWaterMaker(
                    'toggle grass bank overhang',
                    { grassOverhangEnabled: e.target.checked },
                    true
                  )
                }
                className="accent-[#22C55E] w-4 h-4"
              />
            </label>
          </div>

          {/* Stone & Shoreline Wetness */}
          <div className="p-2.5 rounded-2xl bg-slate-100 dark:bg-[#1F2430] space-y-2">
            <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400 block">
              Shore Rocks &amp; Wet Margin
            </span>
            <label className="block space-y-1">
              <span className="text-[9.5px] font-bold text-slate-600 dark:text-slate-300">
                Shore Rock / Cobble Style
              </span>
              <select
                value={wmc.rockStyle ?? 'mossyRiverCobble'}
                onChange={(e) => applyRockStyle(e.target.value as WaterRockStyleId)}
                className="w-full px-2 py-1.5 rounded-xl bg-white dark:bg-[#171A23] border border-slate-300/60 dark:border-white/10 text-[10.5px] font-bold"
              >
                {WATER_ROCK_STYLE_OPTIONS.map((opt) => (
                  <option key={opt.id} value={opt.id}>
                    {opt.label} — {opt.subtitle}
                  </option>
                ))}
              </select>
            </label>
            <div className="grid grid-cols-3 gap-1">
              {(
                [
                  {
                    id: 'dryMatte',
                    label: 'Dry Matte',
                    hint: 'Velvety matte fieldstones with rich moss & minimal shine',
                    patch: {
                      rockSpecular: 0.04,
                      boulderWaterline: 0.35,
                      rockMossLichen: 0.85,
                      rockMossBump: 1.25,
                      shoreWetness: 0.55,
                    },
                  },
                  {
                    id: 'dampWoodland',
                    label: 'Damp Woods',
                    hint: 'Soft woodland brook stones with lush velvet moss cushions',
                    patch: {
                      rockSpecular: 0.16,
                      boulderWaterline: 1.05,
                      rockMossLichen: 1.05,
                      rockMossBump: 1.2,
                      shoreWetness: 1.05,
                    },
                  },
                  {
                    id: 'wetRapids',
                    label: 'Wet Rapids',
                    hint: 'Splash-slicked river boulders with high wet waterlines',
                    patch: {
                      rockSpecular: 0.62,
                      boulderWaterline: 1.35,
                      rockMossLichen: 0.55,
                      rockMossBump: 1.0,
                      shoreWetness: 1.35,
                    },
                  },
                ] as const
              ).map((preset) => {
                const isActive =
                  Math.abs((wmc.rockSpecular ?? 0.18) - preset.patch.rockSpecular) <= 0.05 &&
                  Math.abs((wmc.boulderWaterline ?? 1.05) - preset.patch.boulderWaterline) <= 0.12 &&
                  Math.abs((wmc.shoreWetness ?? 1.0) - preset.patch.shoreWetness) <= 0.12;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    title={preset.hint}
                    onClick={() =>
                      patchWaterMaker(`apply ${preset.label} stone preset`, preset.patch, true)
                    }
                    className={`py-1.5 px-1.5 rounded-lg text-[10px] font-bold border transition-colors ${
                      isActive
                        ? 'bg-[#0EA5E9]/15 border-[#0EA5E9] text-sky-900 dark:text-sky-100'
                        : 'bg-white dark:bg-[#171A23] border-slate-200/80 dark:border-white/10 text-slate-700 dark:text-slate-300 hover:border-sky-400/60'
                    }`}
                  >
                    {preset.label}
                  </button>
                );
              })}
            </div>

            {/* Collapsible Shoreline Edge */}
            <div className="rounded-xl bg-white dark:bg-[#171A23] border border-slate-200/70 dark:border-white/5 overflow-hidden">
              <button
                type="button"
                onClick={() => setShorelineEdgeOpen((v) => !v)}
                className="w-full px-2.5 py-2 flex items-center justify-between gap-2 text-left hover:bg-slate-50 dark:hover:bg-white/[0.03] transition-colors"
                aria-expanded={shorelineEdgeOpen}
              >
                <div className="flex items-center gap-1.5 min-w-0">
                  {shorelineEdgeOpen ? (
                    <ChevronDown size={13} className="text-teal-600 dark:text-teal-300 shrink-0" />
                  ) : (
                    <ChevronRight size={13} className="text-teal-600 dark:text-teal-300 shrink-0" />
                  )}
                  <span className="text-[10px] font-extrabold uppercase tracking-wide text-teal-600 dark:text-teal-300 truncate">
                    Wet Shore &amp; Mud Margin
                  </span>
                </div>
                <span className="tabular-nums text-[9.5px] font-semibold text-slate-500 shrink-0">
                  Wet {Math.round((wmc.shoreWetness ?? 1.0) * 100)}%
                </span>
              </button>
              {shorelineEdgeOpen && (
                <div className="px-2.5 pb-2.5 pt-1 space-y-2 border-t border-slate-100 dark:border-white/5">
                  <SliderRow
                    label="Wet Margin & Moisture Sheen"
                    valueLabel={`${Math.round((wmc.shoreWetness ?? 1.0) * 100)}%`}
                    value={wmc.shoreWetness ?? 1.0}
                    min={0}
                    max={1.5}
                    step={0.05}
                    onChange={(v) => patchWaterMaker('adjust shore wetness', { shoreWetness: v })}
                  />
                  <SliderRow
                    label="Mud, Silt & Gravel Mix"
                    valueLabel={`${Math.round((wmc.shoreGravelMix ?? 0.9) * 100)}%`}
                    value={wmc.shoreGravelMix ?? 0.9}
                    min={0}
                    max={1.4}
                    step={0.05}
                    accentClass="accent-[#D97706]"
                    onChange={(v) => patchWaterMaker('adjust shore gravel mix', { shoreGravelMix: v })}
                  />
                  <SliderRow
                    label="Shore Margin Spread"
                    valueLabel={`${Math.round((wmc.shoreMarginDepth ?? 1.0) * 100)}%`}
                    value={wmc.shoreMarginDepth ?? 1.0}
                    min={0}
                    max={2.0}
                    step={0.05}
                    accentClass="accent-[#B45309]"
                    onChange={(v) =>
                      patchWaterMaker('adjust shore margin spread', { shoreMarginDepth: v })
                    }
                  />
                </div>
              )}
            </div>

            {/* Collapsible River Rocks & Moss */}
            <div className="rounded-xl bg-white dark:bg-[#171A23] border border-slate-200/70 dark:border-white/5 overflow-hidden">
              <button
                type="button"
                onClick={() => setRiverRocksOpen((v) => !v)}
                className="w-full px-2.5 py-2 flex items-center justify-between gap-2 text-left hover:bg-slate-50 dark:hover:bg-white/[0.03] transition-colors"
                aria-expanded={riverRocksOpen}
              >
                <div className="flex items-center gap-1.5 min-w-0">
                  {riverRocksOpen ? (
                    <ChevronDown size={13} className="text-emerald-600 dark:text-emerald-300 shrink-0" />
                  ) : (
                    <ChevronRight size={13} className="text-emerald-600 dark:text-emerald-300 shrink-0" />
                  )}
                  <span className="text-[10px] font-extrabold uppercase tracking-wide text-emerald-700 dark:text-emerald-300 truncate">
                    River Rocks &amp; Moss
                  </span>
                </div>
                <span className="tabular-nums text-[9.5px] font-semibold text-slate-500 shrink-0">
                  Moss {Math.round((wmc.rockMossLichen ?? 1.0) * 100)}%
                </span>
              </button>
              {riverRocksOpen && (
                <div className="px-2.5 pb-2.5 pt-1 space-y-2 border-t border-slate-100 dark:border-white/5">
                  <SliderRow
                    label="Rock Specular Shine"
                    valueLabel={`${Math.round((wmc.rockSpecular ?? 0.18) * 100)}%`}
                    value={wmc.rockSpecular ?? 0.18}
                    min={0}
                    max={1.0}
                    step={0.02}
                    accentClass="accent-[#64748B]"
                    onChange={(v) => patchWaterMaker('adjust rock specular', { rockSpecular: v })}
                  />
                  <SliderRow
                    label="Wet Boulder Waterline"
                    valueLabel={`${Math.round((wmc.boulderWaterline ?? 1.05) * 100)}%`}
                    value={wmc.boulderWaterline ?? 1.05}
                    min={0}
                    max={1.5}
                    step={0.05}
                    onChange={(v) =>
                      patchWaterMaker('adjust boulder waterline', { boulderWaterline: v })
                    }
                  />
                  <SliderRow
                    label="Boulder Moss Coverage"
                    valueLabel={`${Math.round((wmc.rockMossLichen ?? 1.0) * 100)}%`}
                    value={wmc.rockMossLichen ?? 1.0}
                    min={0}
                    max={1.5}
                    step={0.05}
                    accentClass="accent-[#22C55E]"
                    onChange={(v) => patchWaterMaker('adjust rock moss', { rockMossLichen: v })}
                  />
                  <SliderRow
                    label="Moss Detail Scale"
                    valueLabel={`${(wmc.rockMossScale ?? 1.65).toFixed(2)}×`}
                    value={wmc.rockMossScale ?? 1.65}
                    min={0.5}
                    max={3.0}
                    step={0.05}
                    accentClass="accent-[#16A34A]"
                    onChange={(v) => patchWaterMaker('adjust rock moss scale', { rockMossScale: v })}
                  />
                  <SliderRow
                    label="Stone & Moss 3D Relief"
                    valueLabel={`${Math.round((wmc.rockMossBump ?? 1.15) * 100)}%`}
                    value={wmc.rockMossBump ?? 1.15}
                    min={0}
                    max={1.8}
                    step={0.05}
                    accentClass="accent-[#15803D]"
                    onChange={(v) => patchWaterMaker('adjust rock moss relief', { rockMossBump: v })}
                  />
                  <div className="pt-1 border-t border-slate-200/70 dark:border-white/10 space-y-1">
                    <div className="text-[10px] font-bold text-emerald-700 dark:text-emerald-300">
                      Moss Style
                    </div>
                    <div className="grid grid-cols-3 gap-1">
                      {MOSS_LICHEN_TYPE_META.map((m) => {
                        const active = (wmc.rockMossType ?? 'velvetCushion') === m.id;
                        return (
                          <button
                            key={m.id}
                            type="button"
                            title={m.shortDesc}
                            onClick={() =>
                              patchWaterMaker(`set rock moss style ${m.label}`, {
                                rockMossType: m.id,
                              })
                            }
                            className={`py-1 px-1 rounded-lg border text-[10px] font-bold text-center transition-colors ${
                              active
                                ? 'bg-[#22C55E]/20 border-[#22C55E] text-emerald-900 dark:text-emerald-100'
                                : 'bg-slate-50 dark:bg-[#1E2330] border-slate-200 dark:border-white/10 text-slate-700 dark:text-slate-300 hover:border-emerald-400'
                            }`}
                          >
                            <div className="flex justify-center gap-0.5 mb-0.5">
                              {m.defaultColors.map((hex, i) => (
                                <span
                                  key={i}
                                  className="w-2 h-2 rounded-full border border-black/20"
                                  style={{ backgroundColor: hex }}
                                />
                              ))}
                            </div>
                            <span className="block truncate leading-tight">{m.label}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* TAB 3: LOOK & MOOD + COLLAPSIBLE ADJUSTMENT SECTIONS                */}
      {/* =================================================================== */}
      {activeTab === 'water' && (
        <div className="space-y-3">
          {/* 1-Click Glade Atmosphere Sync */}
          {(() => {
            const syncEnabled = wmc.atmosphereSync !== false;
            return (
              <button
                type="button"
                role="switch"
                aria-checked={syncEnabled}
                onClick={() =>
                  patchWaterMaker(
                    syncEnabled ? 'disable glade atmosphere sync' : 'enable glade atmosphere sync',
                    { atmosphereSync: !syncEnabled },
                    true
                  )
                }
                className={`w-full p-2.5 rounded-2xl border text-left transition flex items-center justify-between gap-2.5 ${
                  syncEnabled
                    ? 'bg-sky-500/12 border-sky-400/70 text-slate-900 dark:text-slate-100'
                    : 'bg-slate-100 dark:bg-[#1F2430] border-transparent text-slate-600 dark:text-slate-300 hover:border-slate-300 dark:hover:border-white/15'
                }`}
                title="Automatically link raindrop ripples to live weather rain, golden-hour & moonlit glints to time of day, and autumn canopy reflections to Fall"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <CloudSunRain
                    size={16}
                    className={syncEnabled ? 'text-sky-500 shrink-0' : 'text-slate-400 shrink-0'}
                  />
                  <div className="min-w-0">
                    <div className="text-[11px] font-bold leading-tight">
                      Glade Atmosphere Sync
                    </div>
                    <div className="text-[9.5px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                      {syncEnabled
                        ? 'Rain ripples · Golden glints · Fall canopy'
                        : 'Manual water lighting & ripples only'}
                    </div>
                  </div>
                </div>
                <span
                  className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors ${
                    syncEnabled ? 'bg-sky-500' : 'bg-slate-300 dark:bg-slate-600'
                  }`}
                >
                  <span
                    className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white shadow transition-transform ${
                      syncEnabled ? 'translate-x-[18px]' : 'translate-x-[3px]'
                    }`}
                  />
                </span>
              </button>
            );
          })()}

          {/* Compact Look & Mood Selector (19 WateryJS Optical Looks + Colors + Surface Feel) */}
          <div className="p-2.5 rounded-2xl bg-slate-100 dark:bg-[#1F2430] space-y-2 border border-slate-200/70 dark:border-white/5">
            {(() => {
              const activeLook =
                WATERY_OPTICAL_PRESETS.find((p) => p.id === (wmc.wateryPresetId ?? 'woodlandBrook')) ??
                WATERY_OPTICAL_PRESETS[0];
              return (
                <>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                      Optical Look &amp; Mood
                    </span>
                    <button
                      type="button"
                      onClick={() => setOpticalGridOpen((v) => !v)}
                      aria-expanded={opticalGridOpen}
                      className="flex items-center gap-0.5 text-[9.5px] font-bold text-sky-600 dark:text-sky-300 hover:underline whitespace-nowrap shrink-0"
                    >
                      {opticalGridOpen ? <ChevronDown size={11} /> : <ChevronRight size={11} />}
                      {opticalGridOpen
                        ? 'Hide Swatches'
                        : `All ${WATERY_OPTICAL_PRESETS.length} Looks`}
                    </button>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <span
                      className="w-5 h-5 rounded-lg shrink-0 border border-black/15 shadow-inner"
                      style={{
                        background: `linear-gradient(135deg, ${activeLook?.swatchShallow ?? wmc.waterColor} 0%, ${activeLook?.swatchDeep ?? wmc.deepColor} 100%)`,
                      }}
                    />
                    <select
                      value={wmc.wateryPresetId ?? 'woodlandBrook'}
                      onChange={(e) => {
                        const found = WATERY_OPTICAL_PRESETS.find((p) => p.id === e.target.value);
                        if (found) patchWaterMaker(`apply ${found.label} water optics`, found.patch, true);
                      }}
                      aria-label="WateryJS optical look"
                      className="flex-1 min-w-0 px-2.5 py-1.5 rounded-xl bg-white dark:bg-[#171A23] border border-slate-300/60 dark:border-white/10 text-[11px] font-bold"
                    >
                      {WATERY_OPTICAL_PRESETS.map((preset) => (
                        <option key={preset.id} value={preset.id}>
                          {preset.label} — {preset.tagline}
                        </option>
                      ))}
                    </select>
                  </div>
                  <p className="text-[9.5px] text-slate-500 dark:text-slate-400 leading-snug px-0.5">
                    {activeLook?.tagline}
                  </p>
                </>
              );
            })()}

            {opticalGridOpen && (
              <div className="grid grid-cols-2 gap-1.5 max-h-44 overflow-y-auto pt-1 pr-0.5 border-t border-slate-200/70 dark:border-white/10">
                {WATERY_OPTICAL_PRESETS.map((preset) => {
                  const isSelected = wmc.wateryPresetId === preset.id;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      title={preset.tagline}
                      onClick={() =>
                        patchWaterMaker(`apply ${preset.label} water optics`, preset.patch, true)
                      }
                      className={`p-1.5 rounded-xl text-left border transition ${
                        isSelected
                          ? 'bg-sky-500/15 dark:bg-sky-500/20 border-sky-400 shadow-sm'
                          : 'bg-white dark:bg-[#171A23] border-transparent hover:border-sky-400/60'
                      }`}
                    >
                      <div className="flex items-center gap-1.5">
                        <span
                          className="w-4 h-4 rounded-md shrink-0 border border-black/15 shadow-inner"
                          style={{
                            background: `linear-gradient(135deg, ${preset.swatchShallow} 0%, ${preset.swatchDeep} 100%)`,
                          }}
                        />
                        <span className="text-[10px] font-bold leading-tight truncate">
                          {preset.label}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}

            {/* Quick Surface Feel + Shallow/Deep Tint Row */}
            <ScenerySectionHeader title="Surface Motion" accentColor="#0EA5E9" />
            <div className="grid grid-cols-3 gap-1">
              {WATER_SURFACE_STYLE_META.map((st) => {
                const active = wmc.surfaceStyle === st.id;
                return (
                  <button
                    key={st.id}
                    type="button"
                    onClick={() => patchWaterMaker(`set ${st.label} water`, st.patch, true)}
                    className={`px-1.5 py-1.5 rounded-lg text-[10px] font-extrabold border text-center truncate transition cursor-pointer ${
                      active
                        ? 'bg-[#0EA5E9] border-[#0369A1] text-white shadow-sm'
                        : 'bg-white dark:bg-[#171A23] border-slate-200/80 dark:border-white/10 hover:border-sky-400'
                    }`}
                  >
                    {st.label}
                  </button>
                );
              })}
            </div>

            <div className="grid grid-cols-2 gap-1.5">
              <label className="flex items-center justify-between px-2.5 py-1 rounded-xl bg-white dark:bg-[#171A23] text-[10.5px] font-semibold">
                <span>Shallow</span>
                <input
                  type="color"
                  value={wmc.waterColor}
                  onChange={(e) =>
                    patchWaterMaker('change shallow water color', { waterColor: e.target.value })
                  }
                  className="w-6 h-4 rounded border-0 bg-transparent cursor-pointer"
                />
              </label>
              <label className="flex items-center justify-between px-2.5 py-1 rounded-xl bg-white dark:bg-[#171A23] text-[10.5px] font-semibold">
                <span>Deep</span>
                <input
                  type="color"
                  value={wmc.deepColor}
                  onChange={(e) =>
                    patchWaterMaker('change deep water color', { deepColor: e.target.value })
                  }
                  className="w-6 h-4 rounded border-0 bg-transparent cursor-pointer"
                />
              </label>
            </div>
          </div>

          {/* ADJUST SECTION 1: ABOVE WATER (Surface, Ripples, Reflections & Foam) */}
          <div className="rounded-2xl bg-slate-100 dark:bg-[#1F2430] border border-slate-200/70 dark:border-white/5 overflow-hidden">
            <button
              type="button"
              onClick={() => setAboveWaterOpen((v) => !v)}
              aria-expanded={aboveWaterOpen}
              className="w-full px-3 py-2 flex items-center justify-between gap-2 text-left hover:bg-slate-200/40 dark:hover:bg-white/[0.03] transition-colors"
            >
              <div className="flex items-center gap-1.5 min-w-0">
                {aboveWaterOpen ? (
                  <ChevronDown size={13} className="text-amber-500 shrink-0" />
                ) : (
                  <ChevronRight size={13} className="text-amber-500 shrink-0" />
                )}
                <Sun size={12} className="text-amber-500 shrink-0" />
                <span className="text-[10.5px] font-bold uppercase tracking-wide text-slate-700 dark:text-slate-200 truncate">
                  Adjust Above Water
                </span>
              </div>
              <span className="tabular-nums text-[9.5px] text-slate-500 dark:text-slate-400 whitespace-nowrap shrink-0">
                Ripples {Math.round(wmc.windRipple * 100)}% · Foam {Math.round(wmc.foamAmount * 100)}%
              </span>
            </button>

            {aboveWaterOpen && (
              <div className="px-3 pb-3 pt-2 space-y-2.5 border-t border-slate-200/70 dark:border-white/10">
                <div className="grid grid-cols-2 gap-2.5">
                  <SliderRow
                    label="Wind Ripples"
                    valueLabel={`${Math.round(wmc.windRipple * 100)}%`}
                    value={wmc.windRipple}
                    min={0}
                    max={1.6}
                    step={0.05}
                    onChange={(v) => patchWaterMaker('adjust wind ripples', { windRipple: v })}
                  />
                  <SliderRow
                    label="Ripple Grain"
                    valueLabel={`${(wmc.rippleScale ?? 1.0).toFixed(2)}×`}
                    value={wmc.rippleScale ?? 1.0}
                    min={0.35}
                    max={2.5}
                    step={0.05}
                    onChange={(v) => patchWaterMaker('adjust capillary ripple scale', { rippleScale: v })}
                  />
                  <SliderRow
                    label="Current Flow"
                    valueLabel={`${wmc.flowSpeed.toFixed(1)}×`}
                    value={wmc.flowSpeed}
                    min={0}
                    max={3.0}
                    step={0.05}
                    onChange={(v) => patchWaterMaker('adjust flow speed', { flowSpeed: v })}
                  />
                  <SliderRow
                    label="Wave Speed"
                    valueLabel={`${wmc.waveSpeed.toFixed(2)}×`}
                    value={wmc.waveSpeed}
                    min={0}
                    max={2.2}
                    step={0.05}
                    onChange={(v) => patchWaterMaker('adjust wave speed', { waveSpeed: v })}
                  />
                  <SliderRow
                    label="Shore & Crest Foam"
                    valueLabel={`${Math.round(wmc.foamAmount * 100)}%`}
                    value={wmc.foamAmount}
                    min={0}
                    max={1.5}
                    step={0.04}
                    onChange={(v) => patchWaterMaker('adjust foam amount', { foamAmount: v })}
                  />
                  <SliderRow
                    label="Lacy Bubble Breakup"
                    valueLabel={`${Math.round((wmc.foamBreakup ?? 0.72) * 100)}%`}
                    value={wmc.foamBreakup ?? 0.72}
                    min={0}
                    max={1.0}
                    step={0.02}
                    accentClass="accent-[#38BDF8]"
                    onChange={(v) => patchWaterMaker('adjust foam bubble breakup', { foamBreakup: v })}
                  />
                </div>

                <div className="pt-1.5 border-t border-slate-200/70 dark:border-white/10 grid grid-cols-2 gap-2.5">
                  <SliderRow
                    label="Sky Reflections"
                    valueLabel={`${Math.round((wmc.surfaceReflection ?? 0.74) * 100)}%`}
                    value={wmc.surfaceReflection ?? 0.74}
                    min={0}
                    max={1.5}
                    step={0.02}
                    onChange={(v) =>
                      patchWaterMaker('adjust surface reflections', { surfaceReflection: v })
                    }
                  />
                  <SliderRow
                    label="Sun Glint Sparkle"
                    valueLabel={`${Math.round((wmc.sunGlint ?? 1.0) * 100)}%`}
                    value={wmc.sunGlint ?? 1.0}
                    min={0}
                    max={1.8}
                    step={0.05}
                    accentClass="accent-[#F59E0B]"
                    onChange={(v) => patchWaterMaker('adjust sun glint', { sunGlint: v })}
                  />
                  <SliderRow
                    label="Grazing Canopy Tint"
                    valueLabel={`${Math.round((wmc.foliageReflection ?? 0.45) * 100)}%`}
                    value={wmc.foliageReflection ?? 0.45}
                    min={0}
                    max={1.4}
                    step={0.02}
                    accentClass="accent-[#22C55E]"
                    onChange={(v) =>
                      patchWaterMaker('adjust canopy reflection', { foliageReflection: v })
                    }
                  />
                  <SliderRow
                    label="Raindrop Ripples"
                    valueLabel={`${Math.round((wmc.rainRipples ?? 0) * 100)}%`}
                    value={wmc.rainRipples ?? 0}
                    min={0}
                    max={1.0}
                    step={0.02}
                    accentClass="accent-[#6366F1]"
                    onChange={(v) => patchWaterMaker('adjust raindrop ripples', { rainRipples: v })}
                  />
                </div>

                <label className="flex items-center justify-between text-[10.5px] font-semibold cursor-pointer pt-0.5">
                  <span>Low Swamp Mist</span>
                  <input
                    type="checkbox"
                    checked={Boolean(wmc.swampMist)}
                    onChange={(e) =>
                      patchWaterMaker('toggle swamp mist', { swampMist: e.target.checked }, true)
                    }
                    className="accent-[#10B981] w-4 h-4"
                  />
                </label>
              </div>
            )}
          </div>

          {/* ADJUST SECTION 2: BELOW WATER, CAUSTICS & UNDERWATER RAYS */}
          <div className="rounded-2xl bg-slate-100 dark:bg-[#1F2430] border border-slate-200/70 dark:border-white/5 overflow-hidden">
            <button
              type="button"
              onClick={() => setBelowWaterOpen((v) => !v)}
              aria-expanded={belowWaterOpen}
              className="w-full px-3 py-2 flex items-center justify-between gap-2 text-left hover:bg-slate-200/40 dark:hover:bg-white/[0.03] transition-colors"
            >
              <div className="flex items-center gap-1.5 min-w-0">
                {belowWaterOpen ? (
                  <ChevronDown size={13} className="text-sky-500 shrink-0" />
                ) : (
                  <ChevronRight size={13} className="text-sky-500 shrink-0" />
                )}
                <Droplets size={12} className="text-sky-500 shrink-0" />
                <span className="text-[10.5px] font-bold uppercase tracking-wide text-slate-700 dark:text-slate-200 truncate">
                  Adjust Below Water &amp; Caustics
                </span>
              </div>
              <span className="tabular-nums text-[9.5px] text-slate-500 dark:text-slate-400 whitespace-nowrap shrink-0">
                Clarity {Math.round(wmc.clarity * 100)}% · Caustics{' '}
                {Math.round((wmc.causticStrength ?? 0.95) * 100)}%
              </span>
            </button>

            {belowWaterOpen && (
              <div className="px-3 pb-3 pt-2 space-y-2.5 border-t border-slate-200/70 dark:border-white/10">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10px] font-semibold text-slate-600 dark:text-slate-300">
                    Underwater Light Tint
                  </span>
                  <input
                    type="color"
                    value={wmc.underwaterTint ?? '#1A6B72'}
                    onChange={(e) =>
                      patchWaterMaker('change underwater tint', { underwaterTint: e.target.value })
                    }
                    title="Underwater sunbeam & depth tint when camera dips below water"
                    className="w-6 h-4 rounded border-0 bg-transparent cursor-pointer"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2.5">
                  <SliderRow
                    label="See-Through Clarity"
                    valueLabel={`${Math.round(wmc.clarity * 100)}%`}
                    value={wmc.clarity}
                    min={0}
                    max={1}
                    step={0.02}
                    onChange={(v) => patchWaterMaker('adjust water clarity', { clarity: v })}
                  />
                  <SliderRow
                    label="Shore Edge Feather"
                    valueLabel={`${(wmc.shoreFade ?? 0.36).toFixed(2)}m`}
                    value={wmc.shoreFade ?? 0.36}
                    min={0.05}
                    max={1.5}
                    step={0.02}
                    accentClass="accent-[#14B8A6]"
                    onChange={(v) => patchWaterMaker('adjust shore edge feather', { shoreFade: v })}
                  />
                  <SliderRow
                    label="Silt & Murk"
                    valueLabel={`${Math.round(wmc.murkiness * 100)}%`}
                    value={wmc.murkiness}
                    min={0}
                    max={1}
                    step={0.02}
                    accentClass="accent-[#84CC16]"
                    onChange={(v) => patchWaterMaker('adjust water murkiness', { murkiness: v })}
                  />
                  <SliderRow
                    label="Surface Opacity"
                    valueLabel={`${Math.round(wmc.opacity * 100)}%`}
                    value={wmc.opacity}
                    min={0}
                    max={1}
                    step={0.02}
                    onChange={(v) => patchWaterMaker('adjust surface opacity', { opacity: v })}
                  />
                  <SliderRow
                    label="Bed Refraction"
                    valueLabel={`${Math.round((wmc.refractionStrength ?? 0.78) * 100)}%`}
                    value={wmc.refractionStrength ?? 0.78}
                    min={0}
                    max={1.5}
                    step={0.05}
                    onChange={(v) =>
                      patchWaterMaker('adjust bed refraction', { refractionStrength: v })
                    }
                  />
                  <SliderRow
                    label="Bed Caustics"
                    valueLabel={`${Math.round((wmc.causticStrength ?? 0.95) * 100)}%`}
                    value={wmc.causticStrength ?? 0.95}
                    min={0}
                    max={1.6}
                    step={0.04}
                    accentClass="accent-[#F59E0B]"
                    onChange={(v) =>
                      patchWaterMaker('adjust bed caustics', { causticStrength: v })
                    }
                  />
                  <SliderRow
                    label="Underwater Light Rays"
                    valueLabel={`${Math.round((wmc.underwaterLightRays ?? 0.45) * 100)}%`}
                    value={wmc.underwaterLightRays ?? 0.45}
                    min={0}
                    max={1.5}
                    step={0.05}
                    accentClass="accent-[#22D3EE]"
                    hint="Visible when dipping your camera under lilies or below the waterline"
                    onChange={(v) =>
                      patchWaterMaker('adjust underwater sun rays', { underwaterLightRays: v })
                    }
                  />
                  <SliderRow
                    label="Underwater Haze"
                    valueLabel={`${Math.round((wmc.underwaterFogDensity ?? 0.35) * 100)}%`}
                    value={wmc.underwaterFogDensity ?? 0.35}
                    min={0}
                    max={1.2}
                    step={0.04}
                    accentClass="accent-[#0E7490]"
                    onChange={(v) =>
                      patchWaterMaker('adjust underwater haze', { underwaterFogDensity: v })
                    }
                  />
                </div>
              </div>
            )}
          </div>

          {/* ADJUST SECTION 3: ICE & FROZEN SURFACE */}
          <div
            className={`rounded-2xl bg-slate-100 dark:bg-[#1F2430] border overflow-hidden ${
              (wmc.iceFreeze ?? 0) > 0.02
                ? 'border-sky-400/70'
                : 'border-slate-200/70 dark:border-white/5'
            }`}
          >
            <div className="flex items-center justify-between gap-2 px-3 py-2">
              <button
                type="button"
                onClick={() => setIceSectionOpen((v) => !v)}
                aria-expanded={iceSectionOpen}
                className="flex items-center gap-1.5 min-w-0 flex-1 text-left"
              >
                {iceSectionOpen ? (
                  <ChevronDown size={13} className="text-sky-500 shrink-0" />
                ) : (
                  <ChevronRight size={13} className="text-sky-500 shrink-0" />
                )}
                <Snowflake size={12} className="text-sky-500 shrink-0" />
                <span className="text-[10.5px] font-bold uppercase tracking-wide text-slate-700 dark:text-slate-200 truncate">
                  Ice &amp; Frozen Surface
                </span>
              </button>
              <div className="flex items-center gap-1.5 shrink-0">
                <span className="tabular-nums text-[9.5px] text-slate-500 dark:text-slate-400">
                  {(wmc.iceFreeze ?? 0) > 0.02
                    ? `${Math.round((wmc.iceFreeze ?? 0) * 100)}%`
                    : 'Liquid'}
                </span>
                {(wmc.iceFreeze ?? 0) > 0.02 && (
                  <button
                    type="button"
                    onClick={() =>
                      patchWaterMaker(
                        'thaw water ice',
                        { iceFreeze: 0, iceFracture: 0, iceSnowRim: 0 },
                        true
                      )
                    }
                    className="px-1.5 py-0.5 rounded-md bg-white dark:bg-[#171A23] text-[9px] font-bold text-slate-600 dark:text-slate-300 hover:text-sky-500"
                  >
                    Thaw
                  </button>
                )}
              </div>
            </div>

            {iceSectionOpen && (
              <div className="px-3 pb-3 pt-2 space-y-2 border-t border-slate-200/70 dark:border-white/10">
                <div className="grid grid-cols-5 gap-1">
                  {WATER_ECOSYSTEM_PRESETS.filter((p) => p.category === 'frozen').map((fp) => {
                    const active = wmc.presetId === fp.id;
                    return (
                      <button
                        key={fp.id}
                        type="button"
                        title={fp.subtitle}
                        onClick={() => selectPresetKeepDrawMode(fp)}
                        className={`py-1 px-1 rounded-lg border text-[8.5px] font-bold truncate transition ${
                          active
                            ? 'bg-sky-500 text-white border-sky-500'
                            : 'bg-white dark:bg-[#171A23] border-transparent text-slate-600 dark:text-slate-300 hover:border-sky-400'
                        }`}
                      >
                        {fp.label.replace(' & Frost', '').replace('Frozen ', 'Frz ')}
                      </button>
                    );
                  })}
                </div>

                <div className="grid grid-cols-3 gap-1">
                  {(
                    [
                      { id: 'sheet', label: 'Full Sheet' },
                      { id: 'edge', label: 'Ice Edge' },
                      { id: 'packIce', label: 'Pack Ice' },
                    ] as const
                  ).map((m) => {
                    const active = (wmc.icePackMode ?? 'sheet') === m.id;
                    return (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() =>
                          patchWaterMaker(
                            `set ice pattern ${m.label}`,
                            {
                              icePackMode: m.id,
                              iceFreeze: (wmc.iceFreeze ?? 0) < 0.1 ? 0.72 : wmc.iceFreeze,
                            },
                            true
                          )
                        }
                        className={`py-1 px-1 rounded-lg border text-[9.5px] font-bold transition whitespace-nowrap ${
                          active
                            ? 'bg-[#38BDF8] text-slate-950 border-[#38BDF8]'
                            : 'bg-white dark:bg-[#171A23] border-transparent text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        {m.label}
                      </button>
                    );
                  })}
                </div>

                <SliderRow
                  label="Ice Freeze Coverage"
                  valueLabel={`${Math.round((wmc.iceFreeze ?? 0) * 100)}%`}
                  value={wmc.iceFreeze ?? 0}
                  min={0}
                  max={1}
                  step={0.02}
                  accentClass="accent-[#38BDF8]"
                  onChange={(v) => patchWaterMaker('adjust ice freeze amount', { iceFreeze: v })}
                />
                <div className="grid grid-cols-2 gap-2.5">
                  <SliderRow
                    label="Crystal Fractures"
                    valueLabel={`${Math.round((wmc.iceFracture ?? 0.35) * 100)}%`}
                    value={wmc.iceFracture ?? 0.35}
                    min={0}
                    max={1}
                    step={0.02}
                    accentClass="accent-[#7DD3FC]"
                    onChange={(v) => patchWaterMaker('adjust ice crystal cracks', { iceFracture: v })}
                  />
                  <SliderRow
                    label="Snow Rim Frost"
                    valueLabel={`${Math.round((wmc.iceSnowRim ?? 0.25) * 100)}%`}
                    value={wmc.iceSnowRim ?? 0.25}
                    min={0}
                    max={1}
                    step={0.02}
                    accentClass="accent-[#BAE6FD]"
                    onChange={(v) => patchWaterMaker('adjust snow rim frost', { iceSnowRim: v })}
                  />
                </div>
              </div>
            )}
          </div>

          {/* ADJUST SECTION 4: WATERFALLS & ICICLES */}
          <div className="rounded-2xl bg-slate-100 dark:bg-[#1F2430] border border-slate-200/70 dark:border-white/5 overflow-hidden">
            <button
              type="button"
              onClick={() => setWaterfallsOpen((v) => !v)}
              aria-expanded={waterfallsOpen}
              className="w-full px-3 py-2 flex items-center justify-between gap-2 text-left hover:bg-slate-200/40 dark:hover:bg-white/[0.03] transition-colors"
            >
              <div className="flex items-center gap-1.5 min-w-0">
                {waterfallsOpen ? (
                  <ChevronDown size={13} className="text-sky-500 shrink-0" />
                ) : (
                  <ChevronRight size={13} className="text-sky-500 shrink-0" />
                )}
                <Sparkles size={12} className="text-sky-500 shrink-0" />
                <span className="text-[10.5px] font-bold uppercase tracking-wide text-slate-700 dark:text-slate-200 truncate">
                  Waterfalls &amp; Icicles
                </span>
              </div>
              <span className="tabular-nums text-[9.5px] text-slate-500 dark:text-slate-400 shrink-0">
                {userWaterfalls.length > 0 ? `${userWaterfalls.length} placed` : 'None'}
              </span>
            </button>

            {(waterfallsOpen || userWaterfalls.length > 0) && (
              <div className="px-3 pb-3 pt-2 space-y-2 border-t border-slate-200/70 dark:border-white/10">
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setWaterfallsOpen(true);
                      addUserWaterfall(false);
                    }}
                    className="py-1.5 px-2 rounded-xl bg-[#0EA5E9] hover:opacity-95 text-white text-[10px] font-bold flex items-center justify-center gap-1 transition whitespace-nowrap"
                  >
                    <Plus size={11} /> Waterfall in View
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setWaterfallsOpen(true);
                      addUserWaterfall(true);
                    }}
                    className="py-1.5 px-2 rounded-xl bg-[#38BDF8] hover:opacity-95 text-slate-950 text-[10px] font-bold flex items-center justify-center gap-1 transition whitespace-nowrap"
                  >
                    <Snowflake size={11} /> Frozen Falls in View
                  </button>
                </div>

                {userWaterfalls.length > 0 && (
                  <div className="space-y-1.5 pt-0.5">
                    {userWaterfalls.map((wf) => (
                      <div
                        key={wf.id}
                        className="p-2 rounded-xl bg-white dark:bg-[#171A23] border border-slate-200/70 dark:border-white/5 space-y-1.5"
                      >
                        <div className="flex items-center justify-between gap-1.5">
                          <span className="text-[10.5px] font-bold truncate">{wf.name}</span>
                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={() =>
                                updateUserWaterfall(
                                  wf.id,
                                  {
                                    frozen: !wf.frozen,
                                    freezeAmount: !wf.frozen ? 0.92 : 0,
                                    icicleCount: !wf.frozen ? 14 : 0,
                                  },
                                  true
                                )
                              }
                              className={`px-1.5 py-0.5 rounded text-[9px] font-bold border ${
                                wf.frozen
                                  ? 'bg-sky-400/20 border-sky-400 text-sky-700 dark:text-sky-200'
                                  : 'bg-slate-100 dark:bg-[#1F2430] border-transparent text-slate-500'
                              }`}
                            >
                              {wf.frozen ? 'Frozen' : 'Flowing'}
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                updateUserWaterfall(wf.id, { visible: wf.visible === false }, true)
                              }
                              className="p-1 rounded text-sky-600 dark:text-sky-300 hover:bg-sky-500/15"
                              aria-label="Toggle waterfall visibility"
                            >
                              {wf.visible === false ? <EyeOff size={11} /> : <Eye size={11} />}
                            </button>
                            <button
                              type="button"
                              onClick={() => removeUserWaterfall(wf.id)}
                              className="p-1 rounded text-slate-400 hover:text-rose-500"
                              aria-label="Delete waterfall"
                            >
                              <Trash2 size={11} />
                            </button>
                          </div>
                        </div>
                        <div className="grid grid-cols-2 gap-2">
                          <SliderRow
                            label="Width"
                            valueLabel={`${wf.width.toFixed(1)}m`}
                            value={wf.width}
                            min={1.5}
                            max={12}
                            step={0.5}
                            onChange={(v) => updateUserWaterfall(wf.id, { width: v })}
                          />
                          <SliderRow
                            label="Drop Height"
                            valueLabel={`${wf.height.toFixed(1)}m`}
                            value={wf.height}
                            min={2}
                            max={16}
                            step={0.5}
                            onChange={(v) => updateUserWaterfall(wf.id, { height: v })}
                          />
                          <SliderRow
                            label="Mist"
                            valueLabel={`${Math.round((wf.mistStrength ?? 0.85) * 100)}%`}
                            value={wf.mistStrength ?? 0.85}
                            min={0}
                            max={1.5}
                            step={0.05}
                            onChange={(v) => updateUserWaterfall(wf.id, { mistStrength: v })}
                          />
                          {wf.frozen ? (
                            <SliderRow
                              label="Icicles"
                              valueLabel={`${wf.icicleCount ?? 14}`}
                              value={wf.icicleCount ?? 14}
                              min={0}
                              max={24}
                              step={1}
                              accentClass="accent-[#38BDF8]"
                              onChange={(v) => updateUserWaterfall(wf.id, { icicleCount: v })}
                            />
                          ) : (
                            <SliderRow
                              label="Cascade Speed"
                              valueLabel={`${(wf.flowSpeed ?? 1.15).toFixed(2)}×`}
                              value={wf.flowSpeed ?? 1.15}
                              min={0.2}
                              max={2.4}
                              step={0.05}
                              onChange={(v) => updateUserWaterfall(wf.id, { flowSpeed: v })}
                            />
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* LEGACY ALL-IN-ONE LIFE BLOCK (kept hidden)                          */}
      {/* =================================================================== */}
      {false && (
        <div className="space-y-3">
          {/* Master Vegetation Toggle + Curated Foliage Palette */}
          <div className="p-2.5 rounded-2xl bg-slate-100 dark:bg-[#1F2430] space-y-2 border border-slate-200/70 dark:border-white/5">
            {(() => {
              const vegEnabled = wmc.vegetationEnabled !== false;
              return (
                <button
                  type="button"
                  role="switch"
                  aria-checked={vegEnabled}
                  onClick={() =>
                    patchWaterMaker(
                      vegEnabled ? 'disable water vegetation' : 'enable water vegetation',
                      { vegetationEnabled: !vegEnabled },
                      true
                    )
                  }
                  className={`w-full p-2 rounded-xl border text-left transition flex items-center justify-between gap-2.5 ${
                    vegEnabled
                      ? 'bg-emerald-500/12 border-emerald-500/60 text-slate-900 dark:text-slate-100'
                      : 'bg-white dark:bg-[#171A23] border-transparent text-slate-600 dark:text-slate-300'
                  }`}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <TreePine
                      size={15}
                      className={vegEnabled ? 'text-emerald-500 shrink-0' : 'text-slate-400 shrink-0'}
                    />
                    <div className="min-w-0">
                      <div className="text-[11px] font-bold leading-tight">Vegetation</div>
                      <div className="text-[9.5px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                        {vegEnabled
                          ? 'Ferns, Yellow Flag Irises, driftwood, lilypads & reeds'
                          : 'Bare mineral mode — keeps only cobbles, boulders & fish'}
                      </div>
                    </div>
                  </div>
                  <span
                    className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors ${
                      vegEnabled ? 'bg-emerald-500' : 'bg-slate-300 dark:bg-slate-600'
                    }`}
                  >
                    <span
                      className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white shadow transition-transform ${
                        vegEnabled ? 'translate-x-[18px]' : 'translate-x-[3px]'
                      }`}
                    />
                  </span>
                </button>
              );
            })()}

            <label className="block space-y-1 pt-0.5">
              <span className="text-[9.5px] font-bold text-slate-600 dark:text-slate-300">
                Curated Foliage Palette
              </span>
              <select
                value={wmc.foliagePalette ?? 'woodlandFernsIrises'}
                onChange={(e) => applyFoliagePalette(e.target.value as WaterFoliagePaletteId)}
                className="w-full px-2.5 py-1.5 rounded-xl bg-white dark:bg-[#171A23] border border-slate-300/60 dark:border-white/10 text-[10.5px] font-bold"
              >
                {[...WATER_FOLIAGE_PALETTES]
                  .sort((a, b) => {
                    const aRec = a.recommendedFor.includes(wmc.presetId ?? 'creek') ? 0 : 1;
                    const bRec = b.recommendedFor.includes(wmc.presetId ?? 'creek') ? 0 : 1;
                    return aRec - bRec;
                  })
                  .map((pal) => {
                    const isRec = pal.recommendedFor.includes(wmc.presetId ?? 'creek');
                    return (
                      <option key={pal.id} value={pal.id}>
                        {isRec ? `★ ${pal.label} (Recommended)` : pal.label}
                      </option>
                    );
                  })}
              </select>
              <p className="text-[9px] text-slate-500 dark:text-slate-400 leading-snug">
                {
                  (
                    WATER_FOLIAGE_PALETTES.find(
                      (p) => p.id === (wmc.foliagePalette ?? 'woodlandFernsIrises')
                    ) ?? WATER_FOLIAGE_PALETTES[0]
                  ).subtitle
                }
              </p>
            </label>
          </div>

          {/* Ecosystem Props & Wildlife — Collapsible Zone Accordions */}
          <div className="rounded-2xl bg-slate-100 dark:bg-[#1F2430] border border-slate-200/70 dark:border-white/5 divide-y divide-slate-200/70 dark:divide-white/10 overflow-hidden">
            {propGroups.map((group) => {
              const items = WATER_ECOSYSTEM_PROP_CATALOG.filter((c) => c.zone === group.id);
              const enabledCount = items.filter(
                (it) => ecoProps.find((p) => p.kind === it.kind)?.enabled
              ).length;
              const isOpen = Boolean(openEcoZones[group.id]);
              return (
                <div key={group.id}>
                  <button
                    type="button"
                    onClick={() =>
                      setOpenEcoZones((prev) => ({ ...prev, [group.id]: !prev[group.id] }))
                    }
                    aria-expanded={isOpen}
                    className="w-full px-3 py-2 flex items-center justify-between gap-2 text-left hover:bg-slate-200/40 dark:hover:bg-white/[0.03] transition-colors"
                  >
                    <div className="flex items-center gap-1.5 min-w-0">
                      {isOpen ? (
                        <ChevronDown size={13} className={`${group.accent} shrink-0`} />
                      ) : (
                        <ChevronRight size={13} className={`${group.accent} shrink-0`} />
                      )}
                      <span
                        className={`text-[10px] font-bold uppercase tracking-wide ${group.accent} truncate`}
                      >
                        {group.title}
                      </span>
                    </div>
                    <span className="tabular-nums text-[9.5px] text-slate-500 dark:text-slate-400 shrink-0">
                      {enabledCount} / {items.length} active
                    </span>
                  </button>

                  {isOpen && (
                    <div className="px-3 pb-2.5 pt-1.5 space-y-2 bg-white dark:bg-[#171A23] border-t border-slate-100 dark:border-white/5">
                      {group.id === 'oceanCoastal' && (
                        <label className="flex items-center justify-between text-[10px] font-bold text-slate-600 dark:text-slate-300 cursor-pointer pb-1 border-b border-slate-100 dark:border-white/5">
                          <span>Include Ocean Shores</span>
                          <input
                            type="checkbox"
                            checked={Boolean(wmc.includeOceanLife)}
                            onChange={(e) =>
                              patchWaterMaker(
                                'toggle ocean shore ecosystem',
                                { includeOceanLife: e.target.checked },
                                true
                              )
                            }
                            className="accent-[#14B8A6] w-3.5 h-3.5"
                          />
                        </label>
                      )}

                      <div className="space-y-1.5">
                        {items.map((item) => {
                          const slot = ecoProps.find((p) => p.kind === item.kind) ?? {
                            id: `wprop-${item.kind}`,
                            kind: item.kind,
                            enabled: false,
                            density: 0.55,
                          };
                          return (
                            <div key={item.kind} className="space-y-0.5">
                              <div className="flex items-center justify-between gap-2">
                                <label className="flex items-center gap-1.5 text-[11px] font-semibold cursor-pointer min-w-0">
                                  <input
                                    type="checkbox"
                                    checked={slot.enabled}
                                    onChange={(e) =>
                                      updateEcoProp(item.kind, { enabled: e.target.checked }, true)
                                    }
                                    className="accent-[#0EA5E9] w-3.5 h-3.5 shrink-0"
                                  />
                                  <span className="truncate" title={item.hint}>
                                    {item.label}
                                  </span>
                                </label>
                                <span className="tabular-nums text-[10px] text-slate-500 shrink-0">
                                  {slot.enabled ? `${Math.round(slot.density * 100)}%` : 'Off'}
                                </span>
                              </div>
                              {slot.enabled && (
                                <div className="space-y-1 pl-5">
                                  {item.kind === 'fish' ? (
                                    <label className="block space-y-0.5">
                                      <div className="flex items-center justify-between text-[9.5px] font-semibold">
                                        <span className="text-slate-600 dark:text-slate-300">
                                          Fish Amount
                                        </span>
                                        <span className="tabular-nums text-slate-500">
                                          {livingSnap.fishCount} active · {Math.round(slot.density * 100)}%
                                        </span>
                                      </div>
                                      <input
                                        type="range"
                                        min={0}
                                        max={2.0}
                                        step={0.05}
                                        value={slot.density}
                                        onChange={(e) =>
                                          updateEcoProp(item.kind, { density: Number(e.target.value) })
                                        }
                                        aria-label="Fish amount"
                                        className="w-full accent-[#0EA5E9]"
                                      />
                                    </label>
                                  ) : (
                                    <input
                                      type="range"
                                      min={0.1}
                                      max={1.4}
                                      step={0.05}
                                      value={slot.density}
                                      onChange={(e) =>
                                        updateEcoProp(item.kind, { density: Number(e.target.value) })
                                      }
                                      className="w-full accent-[#0EA5E9]"
                                    />
                                  )}
                                  {item.kind === 'fish' && (
                                    <div className="space-y-1 pt-0.5">
                                      <div className="grid grid-cols-3 gap-1">
                                        {(
                                          [
                                            { id: 'minnows', label: 'Minnows' },
                                            { id: 'mixed', label: 'Mixed' },
                                            { id: 'koi', label: 'Koi' },
                                          ] as const
                                        ).map((sp) => {
                                          const activeSpecies =
                                            livingCtrl.fishSpecies === 'auto'
                                              ? (wmc.fishSpecies ?? 'mixed')
                                              : livingCtrl.fishSpecies;
                                          const active = activeSpecies === sp.id;
                                          return (
                                            <button
                                              key={sp.id}
                                              type="button"
                                              onClick={() => {
                                                patchWaterMaker(
                                                  `set fish species to ${sp.label}`,
                                                  { fishSpecies: sp.id },
                                                  true
                                                );
                                                updateLivingSceneControls({ fishSpecies: sp.id });
                                              }}
                                              className={`py-0.5 px-1 rounded-md text-[9.5px] font-bold border transition ${
                                                active
                                                  ? 'bg-[#0EA5E9] border-[#0EA5E9] text-white'
                                                  : 'bg-slate-100 dark:bg-[#1F2430] border-transparent text-slate-600 dark:text-slate-300'
                                              }`}
                                            >
                                              {sp.label}
                                            </button>
                                          );
                                        })}
                                      </div>
                                      <div className="flex items-center gap-2">
                                        <span className="text-[9px] text-slate-400 shrink-0">Speed</span>
                                        <input
                                          type="range"
                                          min={0.2}
                                          max={2.5}
                                          step={0.05}
                                          value={livingCtrl.fishSpeed}
                                          onChange={(e) =>
                                            updateLivingSceneControls({
                                              fishSpeed: Number(e.target.value),
                                            })
                                          }
                                          aria-label="Fish swim speed"
                                          className="flex-1 accent-[#5A8770]"
                                        />
                                        <span className="tabular-nums text-[9.5px] font-bold text-slate-500 w-7 text-right shrink-0">
                                          {livingCtrl.fishSpeed.toFixed(1)}×
                                        </span>
                                      </div>
                                    </div>
                                  )}
                                  {item.kind === 'dragonflies' && (
                                    <div className="flex items-center gap-2 pt-0.5">
                                      <span className="text-[9px] text-slate-400 shrink-0">Size</span>
                                      <input
                                        type="range"
                                        min={0.28}
                                        max={2.4}
                                        step={0.04}
                                        value={livingCtrl.dragonflySize}
                                        onChange={(e) =>
                                          updateLivingSceneControls({
                                            dragonflySize: Number(e.target.value),
                                          })
                                        }
                                        aria-label="Dragonfly size"
                                        className="flex-1 accent-[#0EA5E9]"
                                      />
                                      <span className="tabular-nums text-[9.5px] font-bold text-slate-500 w-8 text-right shrink-0">
                                        {livingCtrl.dragonflySize.toFixed(2)}×
                                      </span>
                                    </div>
                                  )}
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {/* Water Layers & Depth */}
          {(() => {
            const oceanVisible = wmc.oceanVisible !== false;
            const anyLayerHidden = !oceanVisible || waterBodies.some((wb) => wb.visible === false);
            const totalLayers = waterBodies.length + 1;
            const isLayerSoloed = (targetId: string | 'ocean') => {
              if (totalLayers < 2) return false;
              if (targetId === 'ocean') {
                return oceanVisible && waterBodies.every((wb) => wb.visible === false);
              }
              return (
                !oceanVisible &&
                waterBodies.every((wb) =>
                  wb.id === targetId ? wb.visible !== false : wb.visible === false
                )
              );
            };
            const toggleSoloLayer = (targetId: string | 'ocean') => {
              const alreadySolo = isLayerSoloed(targetId);
              store.updateLevel(
                alreadySolo ? 'show all water layers' : 'solo water layer',
                (lvl) => {
                  const base = lvl.terrain ?? createInitialTerrain();
                  const curCfg: WaterMakerConfig = {
                    ...createDefaultWaterMakerConfig(),
                    ...(base.waterMakerConfig ?? {}),
                  };
                  const curBodies = base.waterBodies ?? createDefaultWaterBodies();
                  const nextBodies = curBodies.map((b) => ({
                    ...b,
                    visible: alreadySolo ? true : b.id === targetId,
                  }));
                  return {
                    ...lvl,
                    terrain: {
                      ...base,
                      waterBodies: nextBodies,
                      waterMakerConfig: {
                        ...curCfg,
                        oceanVisible: alreadySolo ? true : targetId === 'ocean',
                      },
                      revision: (base.revision ?? 0) + 1,
                    },
                  };
                },
                true
              );
            };
            const showAllLayers = () => {
              store.updateLevel(
                'show all water layers',
                (lvl) => {
                  const base = lvl.terrain ?? createInitialTerrain();
                  const curCfg: WaterMakerConfig = {
                    ...createDefaultWaterMakerConfig(),
                    ...(base.waterMakerConfig ?? {}),
                  };
                  const curBodies = base.waterBodies ?? createDefaultWaterBodies();
                  return {
                    ...lvl,
                    terrain: {
                      ...base,
                      waterBodies: curBodies.map((b) => ({ ...b, visible: true })),
                      waterMakerConfig: { ...curCfg, oceanVisible: true },
                      revision: (base.revision ?? 0) + 1,
                    },
                  };
                },
                true
              );
            };

            return (
              <div className="p-2.5 rounded-2xl bg-slate-100 dark:bg-[#1F2430] space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    Water Layers ({totalLayers})
                  </span>
                  {anyLayerHidden && (
                    <button
                      type="button"
                      onClick={showAllLayers}
                      className="px-2 py-0.5 rounded-md bg-sky-500/15 hover:bg-sky-500/25 border border-sky-400/50 text-sky-700 dark:text-sky-300 text-[9.5px] font-extrabold transition shrink-0"
                    >
                      Show All
                    </button>
                  )}
                </div>

                <div className="space-y-1.5">
                  {waterBodies.map((wb) => {
                    const active = selectedWb?.id === wb.id && !oceanLayerExpanded;
                    const isBodyVisible = wb.visible !== false;
                    const bodySoloed = isLayerSoloed(wb.id);
                    const updateSingleBody = (
                      patch: Partial<typeof wb>,
                      recarve = false,
                      recordUndo = false
                    ) => {
                      store.updateWaterBody(wb.id, patch, recarve, recordUndo);
                      if (wb.id.startsWith('water-stroke-')) {
                        const strokeId = wb.id.slice('water-stroke-'.length);
                        store.updateLevel(
                          'sync painted water layer',
                          (lvl) => {
                            const base = lvl.terrain ?? createInitialTerrain();
                            const curCfg: WaterMakerConfig = {
                              ...createDefaultWaterMakerConfig(),
                              ...(base.waterMakerConfig ?? {}),
                            };
                            const nextStrokes = (base.paintedWaterStrokes ?? []).map((st) => {
                              if (st.id !== strokeId) return st;
                              const locked = resolveStrokeWaterConfig(st, curCfg);
                              return {
                                ...st,
                                config: {
                                  ...locked,
                                  ...('waterLevelOffset' in patch
                                    ? { waterLevelOffset: patch.waterLevelOffset }
                                    : {}),
                                  ...('depth' in patch ? { depth: patch.depth } : {}),
                                  ...('opacity' in patch ? { opacity: patch.opacity } : {}),
                                },
                              };
                            });
                            return {
                              ...lvl,
                              terrain: {
                                ...base,
                                paintedWaterStrokes: nextStrokes,
                              },
                            };
                          },
                          false
                        );
                      }
                    };

                    return (
                      <div
                        key={wb.id}
                        className={`rounded-xl border transition overflow-hidden ${
                          active
                            ? 'bg-sky-500/10 border-sky-400'
                            : 'bg-white dark:bg-[#171A23] border-slate-200/60 dark:border-white/5'
                        } ${!isBodyVisible ? 'opacity-60' : ''}`}
                      >
                        <div className="flex items-center gap-1 px-2 py-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              setOceanLayerExpanded(false);
                              store.setSelectedWaterBodyId(wb.id);
                              store.focusCameraOnWorldPoint({
                                id: wb.id,
                                x: wb.center[0],
                                y: IslandTerrain.waterLevel + (wb.waterLevelOffset ?? 0),
                                z: wb.center[1],
                                distance: 32,
                              });
                            }}
                            className="flex items-center gap-2 flex-1 min-w-0 text-left text-[11px] font-bold"
                          >
                            <span
                              className="w-2.5 h-2.5 rounded-full shrink-0 border border-black/25"
                              style={{ backgroundColor: wb.waterColor }}
                            />
                            <span className="truncate flex-1">{wb.name}</span>
                            <span className="text-[9px] uppercase text-slate-400">{wb.kind}</span>
                          </button>
                          {totalLayers >= 2 && (
                            <button
                              type="button"
                              onClick={() => toggleSoloLayer(wb.id)}
                              className={`px-1.5 py-0.5 rounded-md text-[9px] font-extrabold uppercase border transition shrink-0 ${
                                bodySoloed
                                  ? 'bg-amber-500 border-amber-500 text-slate-950'
                                  : 'bg-slate-100 dark:bg-[#1F2430] border-transparent text-slate-500 dark:text-slate-300 hover:border-amber-400/60'
                              }`}
                            >
                              Solo
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => updateSingleBody({ visible: !isBodyVisible }, false, true)}
                            className={`p-1 rounded-md transition shrink-0 ${
                              isBodyVisible
                                ? 'text-sky-600 dark:text-sky-300 hover:bg-sky-500/15'
                                : 'text-slate-400 hover:text-slate-200 hover:bg-slate-500/15'
                            }`}
                            aria-label={isBodyVisible ? `Hide ${wb.name}` : `Show ${wb.name}`}
                          >
                            {isBodyVisible ? <Eye size={12} /> : <EyeOff size={12} />}
                          </button>
                          <button
                            type="button"
                            onClick={() => store.deleteWaterBody(wb.id)}
                            className="p-1 rounded-md text-slate-400 hover:text-rose-500 transition shrink-0"
                            title="Remove water body"
                          >
                            <Trash2 size={11} />
                          </button>
                        </div>

                        {active && (
                          <div className="px-2.5 pb-2.5 pt-1 border-t border-slate-200/60 dark:border-white/10 space-y-2">
                            <SliderRow
                              label="Surface Elevation"
                              valueLabel={`${(wb.waterLevelOffset ?? 0) >= 0 ? '+' : ''}${(wb.waterLevelOffset ?? 0).toFixed(2)}m`}
                              value={wb.waterLevelOffset ?? 0}
                              min={-2.0}
                              max={6.0}
                              step={0.05}
                              onChange={(v) => updateSingleBody({ waterLevelOffset: v })}
                            />
                            <SliderRow
                              label="Optical Depth"
                              valueLabel={`${(wb.depth ?? 0.85).toFixed(2)}m`}
                              value={wb.depth ?? 0.85}
                              min={0.05}
                              max={5.0}
                              step={0.05}
                              accentClass="accent-[#0284C7]"
                              onChange={(v) => updateSingleBody({ depth: v })}
                            />
                            <SliderRow
                              label="Layer Opacity"
                              valueLabel={`${Math.round((wb.opacity ?? 0.84) * 100)}%`}
                              value={wb.opacity ?? 0.84}
                              min={0}
                              max={1}
                              step={0.02}
                              accentClass="accent-[#38BDF8]"
                              onChange={(v) => updateSingleBody({ opacity: v })}
                            />
                            <button
                              type="button"
                              onClick={() => updateSingleBody({}, true, true)}
                              className="w-full py-1 rounded-lg bg-[#0EA5E9]/15 hover:bg-[#0EA5E9]/25 border border-[#0EA5E9]/40 text-[#0284C7] dark:text-[#38BDF8] text-[10px] font-extrabold transition"
                            >
                              Carve Bed to Match Depth
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })}

                  {/* Base / Ocean Water Layer */}
                  <div
                    className={`rounded-xl border transition overflow-hidden ${
                      oceanLayerExpanded
                        ? 'bg-sky-500/10 border-sky-400'
                        : 'bg-white dark:bg-[#171A23] border-slate-200/60 dark:border-white/5'
                    } ${!oceanVisible ? 'opacity-60' : ''}`}
                  >
                    <div className="flex items-center gap-1 px-2 py-1.5">
                      <button
                        type="button"
                        onClick={() => setOceanLayerExpanded((prev) => !prev)}
                        className="flex items-center gap-2 flex-1 min-w-0 text-left text-[11px] font-bold"
                      >
                        <span className="w-2.5 h-2.5 rounded-full shrink-0 border border-black/25 bg-[#2078EC]" />
                        <span className="truncate flex-1">Base / Ocean Water</span>
                        <span className="text-[9px] uppercase text-slate-400">
                          {Math.round((wmc.oceanOpacity ?? 0.94) * 100)}%
                        </span>
                      </button>
                      {totalLayers >= 2 && (
                        <button
                          type="button"
                          onClick={() => toggleSoloLayer('ocean')}
                          className={`px-1.5 py-0.5 rounded-md text-[9px] font-extrabold uppercase border transition shrink-0 ${
                            isLayerSoloed('ocean')
                              ? 'bg-amber-500 border-amber-500 text-slate-950'
                              : 'bg-slate-100 dark:bg-[#1F2430] border-transparent text-slate-500 dark:text-slate-300 hover:border-amber-400/60'
                          }`}
                        >
                          Solo
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() =>
                          patchWaterMaker(
                            'toggle base water visibility',
                            { oceanVisible: !oceanVisible },
                            true
                          )
                        }
                        className={`p-1 rounded-md transition shrink-0 ${
                          oceanVisible
                            ? 'text-sky-600 dark:text-sky-300 hover:bg-sky-500/15'
                            : 'text-slate-400 hover:text-slate-200 hover:bg-slate-500/15'
                        }`}
                        aria-label={
                          oceanVisible
                            ? 'Hide Base / Ocean Water Layer'
                            : 'Show Base / Ocean Water Layer'
                        }
                      >
                        {oceanVisible ? <Eye size={12} /> : <EyeOff size={12} />}
                      </button>
                    </div>
                    {oceanLayerExpanded && (
                      <div className="px-2.5 pb-2.5 pt-1 border-t border-slate-200/60 dark:border-white/10 space-y-2">
                        <SliderRow
                          label="Base Water Level"
                          valueLabel={`${(wmc.oceanLevelOffset ?? 0) >= 0 ? '+' : ''}${(wmc.oceanLevelOffset ?? 0).toFixed(2)}m`}
                          value={wmc.oceanLevelOffset ?? 0}
                          min={-3.0}
                          max={4.0}
                          step={0.05}
                          onChange={(v) =>
                            patchWaterMaker('adjust base water level', { oceanLevelOffset: v })
                          }
                        />
                        <SliderRow
                          label="Base Optical Depth"
                          valueLabel={`${(wmc.oceanDepth ?? 9.5).toFixed(1)}m`}
                          value={wmc.oceanDepth ?? 9.5}
                          min={0.2}
                          max={16.0}
                          step={0.1}
                          accentClass="accent-[#0284C7]"
                          onChange={(v) =>
                            patchWaterMaker('adjust base water depth', { oceanDepth: v })
                          }
                        />
                        <SliderRow
                          label="Base Layer Opacity"
                          valueLabel={`${Math.round((wmc.oceanOpacity ?? 0.94) * 100)}%`}
                          value={wmc.oceanOpacity ?? 0.94}
                          min={0}
                          max={1}
                          step={0.02}
                          accentClass="accent-[#38BDF8]"
                          onChange={(v) =>
                            patchWaterMaker('adjust base water opacity', { oceanOpacity: v })
                          }
                        />
                      </div>
                    )}
                  </div>
                </div>
              </div>
            );
          })()}
        </div>
      )}
    </aside>
  );
};
