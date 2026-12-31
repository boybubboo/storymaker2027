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
  RotateCcw,
  Sparkles,
  Trash2,
  Unlock,
  Waves,
} from 'lucide-react';
import type {
  TerrainData,
  WaterBankStyle,
  WaterEcosystemPropKind,
  WaterMakerConfig,
  WaterSoilType,
} from '../../../types/maker';
import { getTerrainTextureAtlas } from '../../../three/rendering/proceduralTextures';
import { MOSS_LICHEN_TYPE_META } from '../../../three/world/mossLichenPainter';
import { resolveGrassConfig } from '../../../three/world/stylizedGrassSystem';
import { WATERY_OPTICAL_PRESETS } from '../../../three/island/wateryMicrostructure';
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
  selectAllWaterCells,
  waterSoilTypeToLayerIndex,
} from '../../../utils/terrain';

import { publishGuidanceFromControlEvent } from '../../../utils/storage/editorPrefs';
import { WaterCrossSectionPreview } from '../WaterCrossSectionPreview';
import type { WorldInspectorPanelContext } from './worldInspectorShared';

type WaterStudioTab = 'carve' | 'banks' | 'water' | 'life';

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
  const [activeTab, setActiveTab] = useState<WaterStudioTab>('carve');
  const [oceanLayerExpanded, setOceanLayerExpanded] = useState(false);
  const [shorelineEdgeOpen, setShorelineEdgeOpen] = useState(false);
  const [riverRocksOpen, setRiverRocksOpen] = useState(false);
  const [advancedMotionOpen, setAdvancedMotionOpen] = useState(false);

  const waterBodies = terrain.waterBodies ?? createDefaultWaterBodies();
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
          'ecosystemProps' in patch;

        const nextStrokes = curStrokes.map((st) => {
          const lockedCfg = resolveStrokeWaterConfig(st, curCfg);
          if (isScopedToHighlight ? st.highlighted : hasLiveVisualPatch && !WATER_REBUILD_KEYS.some((k) => k in patch)) {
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
          isScopedToHighlight &&
          hasHighlightedStrokes &&
          (WATER_REBUILD_KEYS.some((k) => k in patch) || 'ecosystemProps' in patch);

        const nextBodies =
          hasLiveVisualPatch && curBodies.length > 0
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
      'clear orange water highlight',
      (lvl) => ({
        ...lvl,
        terrain: clearSelectedWaterMask(lvl.terrain ?? createInitialTerrain()),
      }),
      true
    );
  };

  const updateEcoProp = (
    kind: WaterEcosystemPropKind,
    propPatch: { enabled?: boolean; density?: number },
    recordUndo = false
  ) => {
    const nextProps = ecoProps.map((slot) =>
      slot.kind === kind ? { ...slot, ...propPatch } : slot
    );
    patchWaterMaker(`update ${kind}`, { ecosystemProps: nextProps }, recordUndo);
  };

  const handleClearAllWater = () => {
    store.updateLevel(
      'clear painted water',
      (lvl) => {
        const base = lvl.terrain ?? createInitialTerrain();
        return {
          ...lvl,
          terrain: clearAllPaintedWater(base),
        };
      },
      true
    );
  };

  const addNewWater = (kind: 'lake' | 'river') => {
    const cx = Math.round((Math.random() - 0.5) * 55);
    const cz = Math.round((Math.random() - 0.5) * 55);
    store.addWaterBody(kind, [cx, cz]);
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
    { id: 'carve', label: 'Carve', icon: <Paintbrush size={12} /> },
    { id: 'banks', label: 'Banks', icon: <Mountain size={12} /> },
    { id: 'water', label: 'Water', icon: <Droplets size={12} /> },
    { id: 'life', label: 'Life', icon: <Layers size={12} /> },
  ];

  return (
    <aside
      onPointerDownCapture={(e) => publishGuidanceFromControlEvent(e, controlHintBadge)}
      onFocusCapture={(e) => publishGuidanceFromControlEvent(e, controlHintBadge)}
      className={asideScrollClass}
    >
      {/* Compact Header */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <Waves size={16} className="text-[#0EA5E9] shrink-0" />
          <h2 className="text-sm font-extrabold truncate">Water Studio</h2>
        </div>
        {paintedWaterCount > 0 && (
          <button
            type="button"
            onClick={handleClearAllWater}
            className="flex items-center gap-1 px-2 py-1 rounded-lg bg-rose-500/12 hover:bg-rose-500/22 text-rose-600 dark:text-rose-400 text-[10px] font-bold transition shrink-0"
            title="Erase all painted water and restore underlying ground"
          >
            <Trash2 size={11} /> Clear
          </button>
        )}
      </div>

      {/* Primary Brush Dock (Always 1-click accessible) */}
      <div className="grid grid-cols-4 gap-1">
        <button
          type="button"
          onClick={() => {
            setTool('terrain');
            setBrush('carveRiver');
          }}
          className={`py-2 px-1 rounded-xl text-[10px] font-extrabold border flex flex-col items-center justify-center gap-0.5 transition ${
            activeTool === 'terrain' && brush === 'carveRiver'
              ? 'bg-[#0EA5E9] border-[#0EA5E9] text-white shadow-sm'
              : 'bg-slate-100 dark:bg-[#1F2430] border-transparent hover:border-[#0EA5E9]/50'
          }`}
          title="Paint and carve a flowing river or forest brook"
        >
          <Paintbrush size={12} />
          <span>River</span>
        </button>
        <button
          type="button"
          onClick={() => {
            setTool('terrain');
            setBrush('paintWaterLake');
          }}
          className={`py-2 px-1 rounded-xl text-[10px] font-extrabold border flex flex-col items-center justify-center gap-0.5 transition ${
            activeTool === 'terrain' && brush === 'paintWaterLake'
              ? 'bg-[#0284C7] border-[#0284C7] text-white shadow-sm'
              : 'bg-slate-100 dark:bg-[#1F2430] border-transparent hover:border-[#0284C7]/50'
          }`}
          title="Paint and carve a woodland pond or lake basin"
        >
          <Waves size={12} />
          <span>Pond</span>
        </button>
        <button
          type="button"
          data-testid="water-brush-selectWater"
          onClick={() => {
            setTool('terrain');
            setBrush('selectWater');
          }}
          className={`py-2 px-1 rounded-xl text-[10px] font-extrabold border flex flex-col items-center justify-center gap-0.5 transition ${
            activeTool === 'terrain' && brush === 'selectWater'
              ? 'bg-[#F97316] border-[#F97316] text-white shadow-sm'
              : hasWaterHighlight
                ? 'bg-[#F97316]/15 border-[#F97316]/70 text-[#EA580C] dark:text-[#FDBA74]'
                : 'bg-slate-100 dark:bg-[#1F2430] border-transparent hover:border-[#F97316]/60'
          }`}
          title="Brush over any creek, pond, or river to isolate edits to just that area"
        >
          <Highlighter size={12} />
          <span>Isolate</span>
        </button>
        <button
          type="button"
          onClick={() => {
            setTool('terrain');
            setBrush('eraseWater');
          }}
          className={`py-2 px-1 rounded-xl text-[10px] font-extrabold border flex flex-col items-center justify-center gap-0.5 transition ${
            activeTool === 'terrain' && brush === 'eraseWater'
              ? 'bg-rose-600 border-rose-600 text-white shadow-sm'
              : 'bg-slate-100 dark:bg-[#1F2430] border-transparent hover:border-rose-500/50'
          }`}
          title="Erase carved water back to original terrain"
        >
          <Eraser size={12} />
          <span>Erase</span>
        </button>
      </div>

      {/* Slim Contextual Live Target Strip */}
      {hasExistingWater && (
        <div
          className={`px-2.5 py-1.5 rounded-xl border flex items-center justify-between gap-2 transition-colors ${
            hasWaterHighlight
              ? 'bg-amber-500/12 border-amber-500/60 text-amber-900 dark:text-amber-100'
              : 'bg-sky-500/10 border-sky-500/35 text-sky-900 dark:text-sky-100'
          }`}
        >
          <span className="text-[10px] font-bold truncate">
            {hasWaterHighlight
              ? `Editing ${Math.max(highlightedStrokeCount + highlightedBodyCount, 1)} isolated body live`
              : 'Editing active water live'}
          </span>
          {hasWaterHighlight ? (
            <button
              type="button"
              onClick={handleClearWaterHighlight}
              className="px-2 py-0.5 rounded-md bg-amber-500 hover:bg-amber-600 text-slate-950 text-[9.5px] font-extrabold shrink-0 transition"
            >
              Done
            </button>
          ) : (
            <button
              type="button"
              onClick={handleSelectAllWater}
              className="px-2 py-0.5 rounded-md bg-sky-500/20 hover:bg-sky-500/30 text-sky-700 dark:text-sky-200 text-[9.5px] font-extrabold shrink-0 transition"
              title="Highlight all water bodies in orange to re-carve them together"
            >
              Select All
            </button>
          )}
        </div>
      )}

      {/* Logical 4-Step Workflow Tabs: Carve -> Banks -> Water -> Life */}
      <div
        role="tablist"
        aria-label="Water studio sections"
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
                  ? 'bg-white dark:bg-[#232A3B] text-sky-600 dark:text-sky-300 shadow-sm'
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
      {/* TAB 1: CARVE & SHAPE                                                */}
      {/* =================================================================== */}
      {activeTab === 'carve' && (
        <div className="space-y-3">
          {/* Quick Starters */}
          <div className="p-2.5 rounded-2xl bg-slate-100 dark:bg-[#1F2430] space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Ecosystem Starter
              </span>
              <button
                type="button"
                onClick={() => {
                  patchWaterMaker('start water from scratch', SCRATCH_WATER_CONFIG, true);
                  if (!hasWaterHighlight) {
                    setTool('terrain');
                    setBrush('paintWaterLake');
                  }
                }}
                className={`flex items-center gap-1 px-2 py-0.5 rounded-md border text-[9.5px] font-bold transition ${
                  wmc.presetId === 'scratch'
                    ? 'bg-sky-500/20 border-sky-400 text-sky-600 dark:text-sky-300'
                    : 'bg-white dark:bg-[#171A23] border-slate-300/60 dark:border-white/10 hover:border-sky-400'
                }`}
                title="Reset props to a neutral clean water body"
              >
                <RotateCcw size={9} /> Scratch
              </button>
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              {WATER_ECOSYSTEM_PRESETS.map((preset) => {
                const isSelected = wmc.presetId === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => {
                      patchWaterMaker(`apply ${preset.label} ecosystem`, preset.config, true);
                      setTool('terrain');
                      setBrush(preset.recommendedBrush);
                      setBrushRadius(
                        Math.max(2, Math.min(20, Math.round(preset.config.defaultWidth * 2) / 2))
                      );
                    }}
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
                      <span className="text-[10.5px] font-extrabold leading-tight truncate">
                        {preset.label}
                      </span>
                    </div>
                    <div className="text-[9px] text-slate-500 dark:text-slate-400 leading-tight mt-0.5 line-clamp-1">
                      {preset.subtitle}
                    </div>
                  </button>
                );
              })}
            </div>
            <div className="grid grid-cols-2 gap-1.5 pt-0.5">
              <button
                type="button"
                onClick={() => addNewWater('river')}
                className="py-1.5 rounded-lg text-[10px] font-bold bg-white dark:bg-[#171A23] text-slate-700 dark:text-slate-200 hover:text-sky-500 transition"
              >
                + Stamp River
              </button>
              <button
                type="button"
                onClick={() => addNewWater('lake')}
                className="py-1.5 rounded-lg text-[10px] font-bold bg-white dark:bg-[#171A23] text-slate-700 dark:text-slate-200 hover:text-sky-500 transition"
              >
                + Stamp Pond
              </button>
            </div>
          </div>

          {/* Cross-Section & Carving Profile */}
          <div className="p-2.5 rounded-2xl bg-slate-100 dark:bg-[#1F2430] space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Channel &amp; Basin Profile
              </span>
              <button
                type="button"
                onClick={handleShallowBankLevel}
                className="px-2 py-0.5 rounded-md bg-sky-500/15 hover:bg-sky-500/25 border border-sky-400/60 text-sky-700 dark:text-sky-300 text-[9.5px] font-extrabold transition shrink-0"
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
                    className={`flex items-center gap-0.5 px-1.5 py-0.5 rounded-md text-[9px] font-extrabold border transition ${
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
                    className={`px-1.5 py-0.5 rounded-md text-[9px] font-extrabold border transition ${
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

            <div className="grid grid-cols-2 gap-2.5">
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
        </div>
      )}

      {/* =================================================================== */}
      {/* TAB 2: BANK & BED MATERIALS                                         */}
      {/* =================================================================== */}
      {activeTab === 'banks' && (
        <div className="space-y-3">
          {/* Quick Bank Style + Auto-Layer */}
          <div className="p-2.5 rounded-2xl bg-slate-100 dark:bg-[#1F2430] space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Bank Mood
              </span>
              <button
                type="button"
                data-testid="auto-layer-river-btn"
                onClick={handleAutoLayerBanksAndBed}
                className="px-2 py-0.5 rounded-md bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-700 dark:text-emerald-300 text-[9.5px] font-extrabold transition"
                title="Apply Rim, Bank, and Bed soil tiers to all carved shorelines"
              >
                Auto-Layer Banks
              </button>
            </div>
            <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-white dark:bg-[#171A23] border border-slate-200/70 dark:border-white/5">
              {BANK_STYLE_OPTIONS.map((opt) => {
                const active = (wmc.bankStyle ?? 'wildDirt') === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    title={opt.hint}
                    onClick={() => applyBankStyle(opt.id)}
                    className={`px-1.5 py-1.5 rounded-lg text-[10px] font-extrabold transition cursor-pointer ${
                      active
                        ? 'bg-[#0EA5E9] text-white shadow-sm'
                        : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/5'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>

            {/* 3-Tier Soil Stack */}
            <div className="space-y-2 pt-0.5">
              {/* Tier 1: Top Rim */}
              <div className="p-2 rounded-xl bg-white dark:bg-[#171A23] space-y-1.5 border border-slate-200/70 dark:border-white/5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10px] font-extrabold uppercase tracking-wide text-emerald-600 dark:text-emerald-400">
                    Top Rim
                  </span>
                  <span className="text-[10px] font-bold text-slate-600 dark:text-slate-300">
                    {WATER_SOIL_OPTIONS.find((o) => o.value === wmc.topRimSoil)?.label ?? wmc.topRimSoil}
                  </span>
                </div>
                <WaterSoilTexturePicker
                  value={wmc.topRimSoil}
                  accentRingClass="border-emerald-400 ring-emerald-500/70"
                  onChange={(next) =>
                    patchWaterMaker('change top rim soil', { topRimSoil: next }, true)
                  }
                />
                <SliderRow
                  label="Rim Height Above Water"
                  valueLabel={`+${wmc.topRimAltitude.toFixed(2)}m`}
                  value={wmc.topRimAltitude}
                  min={0.05}
                  max={1.2}
                  step={0.05}
                  accentClass="accent-[#22C55E]"
                  onChange={(v) => patchWaterMaker('adjust top rim altitude', { topRimAltitude: v })}
                />
              </div>

              {/* Tier 2: Bank Wall */}
              <div className="p-2 rounded-xl bg-white dark:bg-[#171A23] space-y-1.5 border border-slate-200/70 dark:border-white/5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10px] font-extrabold uppercase tracking-wide text-amber-600 dark:text-amber-400">
                    Bank Wall
                  </span>
                  <div className="flex items-center gap-1.5">
                    <span className="text-[10px] font-bold text-slate-600 dark:text-slate-300">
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
                <SliderRow
                  label="Bank → Bed Transition"
                  valueLabel={`${wmc.bankTransitionAltitude >= 0 ? '+' : ''}${wmc.bankTransitionAltitude.toFixed(2)}m`}
                  value={wmc.bankTransitionAltitude}
                  min={-1.4}
                  max={0.2}
                  step={0.05}
                  accentClass="accent-[#F59E0B]"
                  onChange={(v) =>
                    patchWaterMaker('adjust bank transition altitude', {
                      bankTransitionAltitude: v,
                    })
                  }
                />
              </div>

              {/* Tier 3: Water Bed */}
              <div className="p-2 rounded-xl bg-white dark:bg-[#171A23] space-y-1.5 border border-slate-200/70 dark:border-white/5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10px] font-extrabold uppercase tracking-wide text-sky-600 dark:text-sky-400">
                    Submerged Bed
                  </span>
                  <div className="flex items-center gap-1.5">
                    <span className="text-[10px] font-bold text-slate-600 dark:text-slate-300">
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
              Stone &amp; Wet Shore Feel
            </span>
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
      {/* TAB 3: WATERYJS OPTICS, SURFACE & CELLULAR FOAM                     */}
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
                    <div className="text-[11px] font-extrabold leading-tight">
                      Glade Atmosphere Sync
                    </div>
                    <div className="text-[9.5px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                      {syncEnabled
                        ? 'Rain ripples · Golden & moonlit glints · Fall canopy'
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

          {/* WateryJS 1-Click Optical Looks */}
          <div className="p-2.5 rounded-2xl bg-slate-100 dark:bg-[#1F2430] space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <Sparkles size={12} className="text-sky-500" />
                <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                  WateryJS Optical Looks
                </span>
              </div>
              <span className="text-[9.5px] font-semibold text-slate-400">Live</span>
            </div>
            <div className="grid grid-cols-2 gap-1.5">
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
                    className={`p-2 rounded-xl text-left border transition ${
                      isSelected
                        ? 'bg-sky-500/15 dark:bg-sky-500/20 border-sky-400 shadow-sm'
                        : 'bg-white dark:bg-[#171A23] border-transparent hover:border-sky-400/60'
                    }`}
                  >
                    <div className="flex items-center gap-2">
                      <span
                        className="w-5 h-5 rounded-lg shrink-0 border border-black/15 shadow-inner"
                        style={{
                          background: `linear-gradient(135deg, ${preset.swatchShallow} 0%, ${preset.swatchDeep} 100%)`,
                        }}
                      />
                      <span className="text-[10.5px] font-extrabold leading-tight truncate">
                        {preset.label}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Shallow / Deep Color Pair */}
            <div className="grid grid-cols-2 gap-1.5 pt-0.5">
              <label className="flex items-center justify-between px-2.5 py-1.5 rounded-xl bg-white dark:bg-[#171A23] text-[10.5px] font-semibold">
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
              <label className="flex items-center justify-between px-2.5 py-1.5 rounded-xl bg-white dark:bg-[#171A23] text-[10.5px] font-semibold">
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

          {/* Optics & Soft Shoreline */}
          <div className="p-2.5 rounded-2xl bg-slate-100 dark:bg-[#1F2430] space-y-2">
            <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400 block">
              Optics &amp; Soft Shoreline
            </span>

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
              hint="Softens the water edge onto damp pebbles & moss so there is never a hard plastic outline"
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
            <div className="grid grid-cols-2 gap-2.5">
              <SliderRow
                label="Bed Refraction"
                valueLabel={`${Math.round((wmc.refractionStrength ?? 0.78) * 100)}%`}
                value={wmc.refractionStrength ?? 0.78}
                min={0}
                max={1.5}
                step={0.05}
                hint="Snell underwater distortion of riverbed pebbles and fish"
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
                hint="Refracted sunlight webs dancing on shallow pebbles"
                onChange={(v) =>
                  patchWaterMaker('adjust bed caustics', { causticStrength: v })
                }
              />
            </div>
            <SliderRow
              label="Surface Opacity"
              valueLabel={`${Math.round(wmc.opacity * 100)}%`}
              value={wmc.opacity}
              min={0}
              max={1}
              step={0.02}
              onChange={(v) => patchWaterMaker('adjust surface opacity', { opacity: v })}
            />
          </div>

          {/* Cellular Foam & Atmosphere */}
          <div className="p-2.5 rounded-2xl bg-slate-100 dark:bg-[#1F2430] space-y-2">
            <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400 block">
              Cellular Foam &amp; Mist
            </span>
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
              hint="Drains foam into organic bubble pores & sunlit lacy froth webs"
              onChange={(v) => patchWaterMaker('adjust foam bubble breakup', { foamBreakup: v })}
            />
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

          {/* Surface Ripples, Reflections & Rain */}
          <div className="p-2.5 rounded-2xl bg-slate-100 dark:bg-[#1F2430] space-y-2">
            <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400 block">
              Ripples, Glint &amp; Flow
            </span>

            <div className="grid grid-cols-3 gap-1">
              {WATER_SURFACE_STYLE_META.map((st) => {
                const active = wmc.surfaceStyle === st.id;
                return (
                  <button
                    key={st.id}
                    type="button"
                    onClick={() => patchWaterMaker(`set ${st.label} water`, st.patch, true)}
                    className={`py-1 px-1 rounded-lg text-[9.5px] font-extrabold border transition truncate ${
                      active
                        ? 'bg-[#0EA5E9] border-[#0EA5E9] text-white'
                        : 'bg-white dark:bg-[#171A23] border-transparent hover:border-sky-400/60'
                    }`}
                  >
                    {st.label}
                  </button>
                );
              })}
            </div>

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
                hint="Fine vs broad periodic capillary micro-ripples"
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
            </div>

            <SliderRow
              label="Raindrop Ripples"
              valueLabel={`${Math.round((wmc.rainRipples ?? 0) * 100)}%`}
              value={wmc.rainRipples ?? 0}
              min={0}
              max={1.0}
              step={0.02}
              accentClass="accent-[#6366F1]"
              hint="Expanding concentric raindrop rings across the water surface"
              onChange={(v) => patchWaterMaker('adjust raindrop ripples', { rainRipples: v })}
            />

            {/* Collapsible Reflections & Sun Sparkle fine-tuning */}
            <div className="rounded-xl bg-white dark:bg-[#171A23] border border-slate-200/70 dark:border-white/5 overflow-hidden">
              <button
                type="button"
                onClick={() => setAdvancedMotionOpen((v) => !v)}
                className="w-full px-2.5 py-1.5 flex items-center justify-between gap-2 text-left hover:bg-slate-50 dark:hover:bg-white/[0.03] transition-colors"
                aria-expanded={advancedMotionOpen}
              >
                <div className="flex items-center gap-1.5 min-w-0">
                  {advancedMotionOpen ? (
                    <ChevronDown size={13} className="text-sky-500 shrink-0" />
                  ) : (
                    <ChevronRight size={13} className="text-sky-500 shrink-0" />
                  )}
                  <span className="text-[10px] font-extrabold uppercase tracking-wide text-slate-600 dark:text-slate-300">
                    Sky, Sun Glint &amp; Canopy Tint
                  </span>
                </div>
                <span className="tabular-nums text-[9.5px] font-semibold text-slate-500 shrink-0">
                  {Math.round((wmc.surfaceReflection ?? 0.74) * 100)}%
                </span>
              </button>
              {advancedMotionOpen && (
                <div className="px-2.5 pb-2.5 pt-1 space-y-2 border-t border-slate-100 dark:border-white/5">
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
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* TAB 4: ECOSYSTEM LIFE & WATER LAYERS                                */}
      {/* =================================================================== */}
      {activeTab === 'life' && (
        <div className="space-y-3">
          {/* Ecosystem Props & Wildlife */}
          <div className="p-2.5 rounded-2xl bg-slate-100 dark:bg-[#1F2430] space-y-2.5">
            <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400 block">
              Ecosystem Props &amp; Wildlife
            </span>

            {propGroups.map((group) => {
              const items = WATER_ECOSYSTEM_PROP_CATALOG.filter((c) => c.zone === group.id);
              return (
                <div
                  key={group.id}
                  className="p-2 rounded-xl bg-white dark:bg-[#171A23] border border-slate-200/70 dark:border-white/5 space-y-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`text-[10px] font-extrabold uppercase tracking-wide ${group.accent}`}
                    >
                      {group.title}
                    </span>
                    {group.id === 'oceanCoastal' && (
                      <label className="flex items-center gap-1 text-[9px] font-bold text-slate-500 dark:text-slate-300 cursor-pointer">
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
                        Ocean Shores
                      </label>
                    )}
                  </div>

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
                                          className={`py-0.5 px-1 rounded-md text-[9.5px] font-extrabold border transition ${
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
