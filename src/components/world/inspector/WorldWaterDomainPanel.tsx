import React, { useMemo } from 'react';
import {
  ChevronDown,
  ChevronRight,
  Eraser,
  Eye,
  EyeOff,
  Lock,
  Paintbrush,
  RotateCcw,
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
import { FieldLabel } from '../../ui/MakerUI';
import { DrawnTextureBrushIcon } from '../DrawnWorldIcons';
import { WaterCrossSectionPreview } from '../WaterCrossSectionPreview';
import type { WorldInspectorPanelContext } from './worldInspectorShared';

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
  const [oceanLayerExpanded, setOceanLayerExpanded] = React.useState(false);
  const [shorelineEdgeOpen, setShorelineEdgeOpen] = React.useState(true);
  const [riverRocksOpen, setRiverRocksOpen] = React.useState(true);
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

        // Immediately re-carve matching water bodies so the bank texture & shelf swap live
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
          if (isScopedToHighlight && st.highlighted) {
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

  const propGroups: Array<{
    id: 'surfaceAir' | 'bankShallow' | 'bedWater' | 'oceanCoastal';
    title: string;
    accent: string;
  }> = [
    { id: 'surfaceAir', title: 'Surface & Air', accent: 'text-sky-500 dark:text-sky-300' },
    { id: 'bankShallow', title: 'Banks & Shallows', accent: 'text-emerald-600 dark:text-emerald-300' },
    { id: 'bedWater', title: 'Submerged Bed & Fish', accent: 'text-cyan-600 dark:text-cyan-300' },
    { id: 'oceanCoastal', title: 'Ocean & Coastal Reef Life', accent: 'text-teal-600 dark:text-teal-300' },
  ];

  const liveWidth = wmc.defaultWidth ?? 5.5;
  const lockDepthOn = wmc.lockDepth !== false;

  return (
    <aside
      onPointerDownCapture={(e) => publishGuidanceFromControlEvent(e, controlHintBadge)}
      onFocusCapture={(e) => publishGuidanceFromControlEvent(e, controlHintBadge)}
      className={asideScrollClass}
    >
      {/* Header */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <Waves size={16} className="text-[#38BDF8] shrink-0" />
          <h2 className="text-sm font-extrabold truncate">Water &amp; Ecosystem Maker</h2>
        </div>
        {paintedWaterCount > 0 && (
          <button
            type="button"
            onClick={handleClearAllWater}
            className="flex items-center gap-1 px-2 py-1 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 text-rose-600 dark:text-rose-400 text-[10px] font-bold transition shrink-0"
            title="Erase all painted water and restore underlying ground"
          >
            <Trash2 size={11} /> Clear Water
          </button>
        )}
      </div>

      {/* Paint & Erase Water Action Bar */}
      <div className="space-y-1.5">
        <div className="grid grid-cols-3 gap-1.5">
          <button
            type="button"
            onClick={() => {
              setTool('terrain');
              setBrush('carveRiver');
            }}
            className={`py-2 px-1.5 rounded-xl text-[10px] font-extrabold border flex items-center justify-center gap-1 transition ${
              activeTool === 'terrain' && brush === 'carveRiver'
                ? 'bg-[#0EA5E9] border-[#0EA5E9] text-white shadow-sm'
                : 'bg-slate-100 dark:bg-[#1F2430] border-transparent hover:border-[#0EA5E9]/50'
            }`}
          >
            <Paintbrush size={12} /> River
          </button>
          <button
            type="button"
            onClick={() => {
              setTool('terrain');
              setBrush('paintWaterLake');
            }}
            className={`py-2 px-1.5 rounded-xl text-[10px] font-extrabold border flex items-center justify-center gap-1 transition ${
              activeTool === 'terrain' && brush === 'paintWaterLake'
                ? 'bg-[#0284C7] border-[#0284C7] text-white shadow-sm'
                : 'bg-slate-100 dark:bg-[#1F2430] border-transparent hover:border-[#0284C7]/50'
            }`}
          >
            <Waves size={12} /> Lake / Pond
          </button>
          <button
            type="button"
            onClick={() => {
              setTool('terrain');
              setBrush('eraseWater');
            }}
            className={`py-2 px-1.5 rounded-xl text-[10px] font-extrabold border flex items-center justify-center gap-1 transition ${
              activeTool === 'terrain' && brush === 'eraseWater'
                ? 'bg-rose-600 border-rose-600 text-white shadow-sm'
                : 'bg-slate-100 dark:bg-[#1F2430] border-transparent hover:border-rose-500/50'
            }`}
          >
            <Eraser size={12} /> Erase
          </button>
        </div>
        <div className="grid grid-cols-3 gap-1">
          <button
            type="button"
            onClick={() => addNewWater('river')}
            className="py-1 rounded-lg text-[10px] font-bold bg-slate-100 dark:bg-[#1F2430] text-slate-600 dark:text-slate-300 hover:text-sky-400 transition"
          >
            + Quick River
          </button>
          <button
            type="button"
            onClick={() => addNewWater('lake')}
            className="py-1 rounded-lg text-[10px] font-bold bg-slate-100 dark:bg-[#1F2430] text-slate-600 dark:text-slate-300 hover:text-sky-400 transition"
          >
            + Quick Lake
          </button>
          <button
            type="button"
            data-testid="auto-layer-river-btn"
            onClick={handleAutoLayerBanksAndBed}
            className="py-1 rounded-lg text-[10px] font-bold bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/25 transition"
            title="Apply current Rim, Bank, and Bed soil tiers to all carved shorelines"
          >
            Auto-Layer
          </button>
        </div>
      </div>

      {/* Sticky Contextual Target Bar (always visible while scrolling down to Clarity, Foam & Props) */}
      {hasExistingWater && (
        <div
          className={`sticky top-0 z-20 px-2.5 py-2 rounded-xl border-2 flex items-center justify-between gap-2 shadow-md backdrop-blur-sm transition-colors ${
            hasWaterHighlight
              ? 'bg-[#2A1C11]/95 border-[#FF8C24] text-[#FFF4E6]'
              : 'bg-[#17262E]/95 border-[#38BDF8]/70 text-[#E0F2FE]'
          }`}
        >
          <div className="min-w-0 flex-1">
            <div className="text-[10px] font-black uppercase tracking-wide truncate">
              {hasWaterHighlight
                ? 'Editing Highlighted Water Live'
                : 'Editing Active Water Live'}
            </div>
            <div className="text-[9.5px] font-semibold opacity-85 truncate">
              {hasWaterHighlight
                ? 'Changes update orange-highlighted water immediately'
                : 'Sliders update water live; highlight in orange to isolate one body'}
            </div>
          </div>
          {hasWaterHighlight ? (
            <button
              type="button"
              onClick={handleClearWaterHighlight}
              className="px-2 py-1 rounded-lg bg-[#FF8C24] hover:bg-[#F97316] text-[#17110B] text-[9.5px] font-black uppercase shrink-0 transition-colors"
            >
              Clear Orange
            </button>
          ) : (
            <button
              type="button"
              onClick={handleSelectAllWater}
              className="px-2 py-1 rounded-lg bg-[#0EA5E9] hover:bg-[#38BDF8] text-white text-[9.5px] font-black uppercase shrink-0 transition-colors"
            >
              Target All Water
            </button>
          )}
        </div>
      )}

      {/* ORANGE HIGHLIGHT SELECTION FOR WATER AREAS */}
      <div className="p-2.5 rounded-2xl bg-[#D1E2CE] dark:bg-[#0F1C14] border-2 border-[#FF8C24] space-y-2">
        <div className="flex items-center justify-between gap-2">
          <FieldLabel text="Highlight Water to Edit" />
          <span className="px-2 py-0.5 rounded-lg bg-[#FF8C24]/20 border border-[#FF8C24]/60 text-[10px] font-black uppercase text-[#D97706] dark:text-[#FFB366] shrink-0">
            {hasWaterHighlight
              ? `${Math.max(highlightedStrokeCount + highlightedBodyCount, 1)} Highlighted`
              : 'Next Stroke Mode'}
          </span>
        </div>

        <button
          type="button"
          data-testid="water-brush-selectWater"
          onClick={() => {
            setTool('terrain');
            setBrush('selectWater');
          }}
          className={`w-full p-2 rounded-2xl border-[3px] flex items-center gap-2.5 text-left transition-all active:translate-y-[1px] ${
            activeTool === 'terrain' && brush === 'selectWater'
              ? 'bg-[#FF8C24] border-[#3B1D06] text-[#17110B] shadow-[inset_0_2px_0_rgba(255,255,255,0.75),0_4px_0_rgba(10,20,14,0.45)]'
              : 'bg-[#2A1C11] border-[#FF8C24] text-[#FFF4E6] hover:bg-[#382516] shadow-[inset_0_1px_0_rgba(255,255,255,0.2),0_3px_0_rgba(10,20,14,0.4)]'
          }`}
        >
          <DrawnTextureBrushIcon texture="selectTexture" size={36} className="shrink-0" />
          <div className="min-w-0 flex-1">
            <div className="flex items-center justify-between gap-1">
              <span className="text-xs font-display font-black uppercase tracking-wide leading-tight">
                HIGHLIGHT WATER
              </span>
              <span
                className={`px-1.5 py-0.5 rounded-md text-[9px] font-black uppercase ${
                  activeTool === 'terrain' && brush === 'selectWater'
                    ? 'bg-[#3B1D06] text-[#FFD099]'
                    : 'bg-[#FF8C24]/25 text-[#FFB366]'
                }`}
              >
                Shaded Orange
              </span>
            </div>
            <div
              className={`text-[10px] font-extrabold leading-tight mt-0.5 ${
                activeTool === 'terrain' && brush === 'selectWater'
                  ? 'text-[#3B1D06]'
                  : 'text-[#F5CBA7]'
              }`}
            >
              Brush over any creek, river, pond, or swamp to highlight in orange &amp; tweak ONLY that area
            </div>
          </div>
        </button>

        <div className="grid grid-cols-2 gap-1.5">
          <button
            type="button"
            onClick={handleSelectAllWater}
            className="py-1.5 px-2 rounded-xl border-2 border-[#FF8C24]/70 bg-[#2A1C11] hover:bg-[#3A2617] text-[#FFD099] text-[10px] font-black uppercase tracking-wide transition-colors"
            title="Highlight all painted water bodies in shaded orange"
          >
            Highlight All Water
          </button>
          <button
            type="button"
            onClick={handleClearWaterHighlight}
            disabled={!hasWaterHighlight}
            className={`py-1.5 px-2 rounded-xl border-2 text-[10px] font-black uppercase tracking-wide transition-colors ${
              hasWaterHighlight
                ? 'border-[#FF8C24] bg-[#FF8C24] hover:bg-[#F97316] text-[#17110B]'
                : 'border-[#365B43]/40 bg-[#E6F0E4]/40 dark:bg-[#182C20]/40 text-slate-400 dark:text-[#667A6E] cursor-not-allowed'
            }`}
            title="Clear the orange water highlight so sliders only configure your next water stroke"
          >
            Clear Orange
          </button>
        </div>

        <p className="text-[10px] font-bold text-[#3C5C47] dark:text-[#E5C8A8] leading-snug">
          {hasWaterHighlight ? (
            <>
              Tweaking sliders or presets below updates <strong className="text-slate-900 dark:text-white">ONLY</strong> the water highlighted in{' '}
              <strong className="text-[#EA580C] dark:text-[#FF8C24]">ORANGE</strong>.
            </>
          ) : (
            <>
              No water isolated — sliders update your water live. Brush over any creek, pond, or river above to isolate edits to just that area.
            </>
          )}
        </p>
      </div>

      {/* 1. START ECOSYSTEM (PRESETS OR SCRATCH) */}
      <div className="p-3 rounded-2xl bg-slate-100 dark:bg-[#1F2430] space-y-2">
        <div className="flex items-center justify-between gap-2">
          <FieldLabel text="1. Ecosystem (Presets or Scratch)" />
          <button
            type="button"
            onClick={() => {
              patchWaterMaker('start water from scratch', SCRATCH_WATER_CONFIG, true);
              if (!hasWaterHighlight) {
                setTool('terrain');
                setBrush('paintWaterLake');
              }
            }}
            className={`flex items-center gap-1 px-2 py-1 rounded-lg border text-[10px] font-extrabold transition shrink-0 ${
              wmc.presetId === 'scratch'
                ? 'bg-sky-500/20 border-sky-400 text-sky-600 dark:text-sky-300'
                : 'bg-white dark:bg-[#171A23] border-slate-300/70 dark:border-white/15 hover:border-sky-400'
            }`}
            title="Clear props to a clean neutral water body so you can build your own ecosystem from scratch"
          >
            <RotateCcw size={10} /> Start from Scratch
          </button>
        </div>
        <p className="text-[10px] text-slate-500 dark:text-slate-400 leading-snug">
          {hasWaterHighlight
            ? 'Presets and controls below update ONLY your orange-highlighted water area live.'
            : 'Pick an ecosystem or Start from Scratch for your next water stroke — existing unhighlighted water stays untouched.'}
        </p>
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
                  setBrushRadius(Math.max(2, Math.min(20, Math.round(preset.config.defaultWidth * 2) / 2)));
                }}
                className={`px-2 py-1.5 rounded-xl text-left border transition ${
                  isSelected
                    ? 'bg-sky-500/15 dark:bg-sky-500/20 border-sky-400 shadow-sm'
                    : 'bg-white dark:bg-[#171A23] border-transparent hover:border-sky-400/60'
                }`}
              >
                <div className="flex items-center gap-1.5">
                  <span
                    className="w-2.5 h-2.5 rounded-full shrink-0 border border-black/25"
                    style={{ backgroundColor: preset.swatch }}
                  />
                  <span className="text-[10px] font-extrabold leading-tight truncate">
                    {preset.label}
                  </span>
                </div>
                <div className="text-[9px] text-slate-500 dark:text-slate-400 leading-tight mt-0.5 line-clamp-2">
                  {preset.subtitle}
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* 2. WATER PROFILE & CROSS-SECTION (LIVE) */}
      <div className="p-3 rounded-2xl bg-slate-100 dark:bg-[#1F2430] space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <FieldLabel text="2. Water Profile &amp; Shape (Live)" />
          <button
            type="button"
            onClick={() => {
              // Compute ground-hugging water surface offset from highlighted stroke or terrain center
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
            }}
            className="px-2 py-1 rounded-lg bg-sky-500/20 hover:bg-sky-500/30 border border-sky-400 text-sky-700 dark:text-sky-300 text-[10px] font-extrabold transition shrink-0"
            title="Make a gentle, shallow stream sitting nearly level with the surrounding banks"
          >
            Shallow Bank-Level
          </button>
        </div>
        <WaterCrossSectionPreview
          config={wmc}
          onChange={(patch, recordUndo) =>
            patchWaterMaker('adjust water cross-section', patch, recordUndo)
          }
        />

        <label className="block space-y-0.5">
          <div className="flex justify-between text-[11px] font-semibold">
            <span>Channel / Basin Width</span>
            <span className="tabular-nums text-slate-500">{(liveWidth * 2).toFixed(1)}m</span>
          </div>
          <input
            type="range"
            min={1.8}
            max={16.0}
            step={0.2}
            value={liveWidth}
            onChange={(e) => {
              const nextW = Number(e.target.value);
              patchWaterMaker('adjust water width', { defaultWidth: nextW });
              setBrushRadius(Math.max(2, Math.min(24, Math.round(nextW * 2) / 2)));
            }}
            className="w-full accent-[#0EA5E9]"
          />
          <div className="flex justify-between text-[9px] text-slate-400">
            <span>Narrow Creek</span>
            <span>Broad Lake / River</span>
          </div>
        </label>

        <div className="space-y-1">
          <div className="flex items-center justify-between text-[11px] font-semibold">
            <span>Water Depth (Shallow ↔ Deep)</span>
            <div className="flex items-center gap-1.5">
              <span className="tabular-nums text-slate-500">{wmc.depth.toFixed(2)}m</span>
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
                title="Lock uniform bed depth as you paint"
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

        <div className="space-y-1">
          <div className="flex items-center justify-between text-[11px] font-semibold">
            <span>Water Surface Altitude</span>
            <div className="flex items-center gap-1.5">
              <span className="tabular-nums text-slate-500">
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
                title="Automatically match stream surface altitude just below surrounding banks when painting"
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
          <div className="flex justify-between text-[9px] text-slate-400">
            <span>Deep Basin</span>
            <span>Bank-Level / Hillside</span>
          </div>
        </div>

        <label className="block space-y-0.5">
          <div className="flex justify-between text-[11px] font-semibold">
            <span>Bank Slope (Steep Drop ↔ Gentle Beach)</span>
            <span className="tabular-nums text-slate-500">
              {Math.round(wmc.bankSlope * 100)}%
            </span>
          </div>
          <input
            type="range"
            min={0.1}
            max={1.0}
            step={0.05}
            value={wmc.bankSlope}
            onChange={(e) =>
              patchWaterMaker('adjust bank slope', { bankSlope: Number(e.target.value) })
            }
            className="w-full accent-[#F59E0B]"
          />
        </label>

        <label className="block space-y-0.5">
          <div className="flex justify-between text-[11px] font-semibold">
            <span>Shallow Wading Shelf</span>
            <span className="tabular-nums text-slate-500">
              {Math.round((wmc.bankBench ?? 0.34) * 100)}%
            </span>
          </div>
          <input
            type="range"
            min={0}
            max={1.0}
            step={0.05}
            value={wmc.bankBench ?? 0.34}
            onChange={(e) =>
              patchWaterMaker('adjust shallow wading shelf', { bankBench: Number(e.target.value) })
            }
            className="w-full accent-[#10B981]"
          />
        </label>

        <div className="grid grid-cols-2 gap-2">
          <label className="block space-y-0.5">
            <div className="flex justify-between text-[10px] font-semibold">
              <span>Shore Roughness</span>
              <span className="tabular-nums text-slate-500">
                {Math.round((wmc.edgeRoughness ?? 0.48) * 100)}%
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={wmc.edgeRoughness ?? 0.48}
              onChange={(e) =>
                patchWaterMaker('adjust shore edge roughness', {
                  edgeRoughness: Number(e.target.value),
                })
              }
              className="w-full accent-[#0EA5E9]"
            />
          </label>
          <label className="block space-y-0.5">
            <div className="flex justify-between text-[10px] font-semibold">
              <span>Bed Unevenness</span>
              <span className="tabular-nums text-slate-500">
                {Math.round((wmc.bedRoughness ?? 0.35) * 100)}%
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={wmc.bedRoughness ?? 0.35}
              onChange={(e) =>
                patchWaterMaker('adjust bed roughness', { bedRoughness: Number(e.target.value) })
              }
              className="w-full accent-[#0EA5E9]"
            />
          </label>
        </div>
      </div>

      {/* 3. BANK & BED SOIL LAYERING (ALTITUDE & CONTRAST) */}
      <div className="p-3 rounded-2xl bg-slate-100 dark:bg-[#1F2430] space-y-2.5">
        <FieldLabel text="3. Bank &amp; Bed Soil Layering (Live)" />

        {/* One-click Bank Style mood switcher */}
        <div className="space-y-1">
          <div className="flex items-center justify-between text-[10px] font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
            <span>Bank Style</span>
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
        </div>

        {/* Tier 1: Top Rim Soil */}
        <div className="p-2 rounded-xl bg-white dark:bg-[#171A23] space-y-1.5 border border-slate-200/70 dark:border-white/5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[10px] font-extrabold uppercase tracking-wide text-emerald-600 dark:text-emerald-400">
              1. Top Rim Soil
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
          <label className="block space-y-0.5">
            <div className="flex justify-between text-[10px] font-semibold">
              <span>Rim Layer Altitude (above waterline)</span>
              <span className="tabular-nums text-slate-500">
                +{wmc.topRimAltitude.toFixed(2)}m
              </span>
            </div>
            <input
              type="range"
              min={0.05}
              max={1.2}
              step={0.05}
              value={wmc.topRimAltitude}
              onChange={(e) =>
                patchWaterMaker('adjust top rim altitude', {
                  topRimAltitude: Number(e.target.value),
                })
              }
              className="w-full accent-[#22C55E]"
            />
          </label>
        </div>

        {/* Tier 2: Bank Slope Soil */}
        <div className="p-2 rounded-xl bg-white dark:bg-[#171A23] space-y-1.5 border border-slate-200/70 dark:border-white/5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[10px] font-extrabold uppercase tracking-wide text-amber-600 dark:text-amber-400">
              2. Bank Wall Soil
            </span>
            <span className="text-[10px] font-bold text-slate-600 dark:text-slate-300">
              {WATER_SOIL_OPTIONS.find((o) => o.value === wmc.bankSoil)?.label ?? wmc.bankSoil}
            </span>
          </div>
          <WaterSoilTexturePicker
            value={wmc.bankSoil}
            accentRingClass="border-amber-400 ring-amber-500/70"
            onChange={(next) =>
              patchWaterMaker('change bank soil', { bankSoil: next }, true)
            }
          />
          <label className="block space-y-0.5">
            <div className="flex justify-between text-[10px] font-semibold">
              <span>Bank → Bed Transition Altitude</span>
              <span className="tabular-nums text-slate-500">
                {wmc.bankTransitionAltitude >= 0 ? '+' : ''}
                {wmc.bankTransitionAltitude.toFixed(2)}m
              </span>
            </div>
            <input
              type="range"
              min={-1.4}
              max={0.2}
              step={0.05}
              value={wmc.bankTransitionAltitude}
              onChange={(e) =>
                patchWaterMaker('adjust bank transition altitude', {
                  bankTransitionAltitude: Number(e.target.value),
                })
              }
              className="w-full accent-[#F59E0B]"
            />
          </label>
          <div className="flex items-center justify-between text-[10px] font-semibold">
            <span>Bank Soil Tint</span>
            <input
              type="color"
              value={wmc.bankTintColor}
              onChange={(e) =>
                patchWaterMaker('tint bank soil', { bankTintColor: e.target.value })
              }
              className="w-7 h-4 rounded border-0 bg-transparent cursor-pointer"
            />
          </div>
        </div>

        {/* Tier 3: Water Bed Soil */}
        <div className="p-2 rounded-xl bg-white dark:bg-[#171A23] space-y-1.5 border border-slate-200/70 dark:border-white/5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[10px] font-extrabold uppercase tracking-wide text-sky-600 dark:text-sky-400">
              3. Water Bed Soil
            </span>
            <span className="text-[10px] font-bold text-slate-600 dark:text-slate-300">
              {WATER_SOIL_OPTIONS.find((o) => o.value === wmc.bedSoil)?.label ?? wmc.bedSoil}
            </span>
          </div>
          <WaterSoilTexturePicker
            value={wmc.bedSoil}
            accentRingClass="border-sky-400 ring-sky-500/70"
            onChange={(next) =>
              patchWaterMaker('change bed soil', { bedSoil: next }, true)
            }
          />
          <div className="flex items-center justify-between text-[10px] font-semibold">
            <span>Bed &amp; Pebble Tint</span>
            <input
              type="color"
              value={wmc.bedTintColor}
              onChange={(e) =>
                patchWaterMaker('tint water bed', { bedTintColor: e.target.value })
              }
              className="w-7 h-4 rounded border-0 bg-transparent cursor-pointer"
            />
          </div>
        </div>

        {/* Quick Stone & Shore Presets */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between px-0.5">
            <span className="text-[10px] font-extrabold uppercase tracking-wide text-slate-600 dark:text-slate-300">
              Stone &amp; Shore Presets
            </span>
            <span className="text-[9.5px] font-semibold text-slate-400">
              1-click feel
            </span>
          </div>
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
                  label: 'Damp Woodland',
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
                  onClick={() => patchWaterMaker(`apply ${preset.label} stone preset`, preset.patch, true)}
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
        </div>

        {/* Sub-Card A: Collapsible Shoreline Edge */}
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
                Shoreline Edge
              </span>
            </div>
            <span className="tabular-nums text-[9.5px] font-semibold text-slate-500 shrink-0">
              Wet {Math.round((wmc.shoreWetness ?? 1.0) * 100)}% · Mud{' '}
              {Math.round((wmc.shoreGravelMix ?? 0.9) * 100)}%
            </span>
          </button>
          {shorelineEdgeOpen && (
            <div className="px-2.5 pb-2.5 pt-1 space-y-2 border-t border-slate-100 dark:border-white/5">
              {(
                [
                  {
                    key: 'shoreWetness',
                    label: 'Wet Margin & Moisture Sheen',
                    val: wmc.shoreWetness ?? 1.0,
                    min: 0,
                    max: 1.5,
                    step: 0.05,
                    fmt: (v: number) => `${Math.round(v * 100)}%`,
                    accent: 'accent-[#0EA5E9]',
                  },
                  {
                    key: 'shoreGravelMix',
                    label: 'Mud, Silt & Gravel Margin (0 = None)',
                    val: wmc.shoreGravelMix ?? 0.9,
                    min: 0,
                    max: 1.4,
                    step: 0.05,
                    fmt: (v: number) => `${Math.round(v * 100)}%`,
                    accent: 'accent-[#D97706]',
                  },
                  {
                    key: 'shoreMarginDepth',
                    label: 'Mud & Shore Margin Depth (Spread)',
                    val: wmc.shoreMarginDepth ?? 1.0,
                    min: 0,
                    max: 2.0,
                    step: 0.05,
                    fmt: (v: number) => `${Math.round(v * 100)}%`,
                    accent: 'accent-[#B45309]',
                  },
                ] as const
              ).map((ctrl) => (
                <label key={ctrl.key} className="block space-y-0.5">
                  <div className="flex justify-between text-[10px] font-semibold">
                    <span>{ctrl.label}</span>
                    <span className="tabular-nums text-slate-500">
                      {ctrl.fmt(ctrl.val)}
                    </span>
                  </div>
                  <input
                    type="range"
                    min={ctrl.min}
                    max={ctrl.max}
                    step={ctrl.step}
                    value={ctrl.val}
                    onChange={(e) =>
                      patchWaterMaker(`adjust ${ctrl.label}`, {
                        [ctrl.key]: Number(e.target.value),
                      })
                    }
                    className={`w-full ${ctrl.accent}`}
                  />
                </label>
              ))}
            </div>
          )}
        </div>

        {/* Sub-Card B: Collapsible River Rocks & Moss */}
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
              Shine {Math.round((wmc.rockSpecular ?? 0.18) * 100)}% · Moss{' '}
              {Math.round((wmc.rockMossLichen ?? 1.0) * 100)}%
            </span>
          </button>
          {riverRocksOpen && (
            <div className="px-2.5 pb-2.5 pt-1 space-y-2 border-t border-slate-100 dark:border-white/5">
              {(
                [
                  {
                    key: 'rockSpecular',
                    label: 'River Rock Specular Shine (0% = Matte)',
                    val: wmc.rockSpecular ?? 0.18,
                    min: 0,
                    max: 1.0,
                    step: 0.02,
                    fmt: (v: number) => `${Math.round(v * 100)}%`,
                    accent: 'accent-[#64748B]',
                  },
                  {
                    key: 'boulderWaterline',
                    label: 'Dark Wet Boulder Waterline',
                    val: wmc.boulderWaterline ?? 1.05,
                    min: 0,
                    max: 1.5,
                    step: 0.05,
                    fmt: (v: number) => `${Math.round(v * 100)}%`,
                    accent: 'accent-[#0284C7]',
                  },
                  {
                    key: 'rockMossLichen',
                    label: 'Boulder Moss Coverage',
                    val: wmc.rockMossLichen ?? 1.0,
                    min: 0,
                    max: 1.5,
                    step: 0.05,
                    fmt: (v: number) => `${Math.round(v * 100)}%`,
                    accent: 'accent-[#22C55E]',
                  },
                  {
                    key: 'rockMossScale',
                    label: 'Moss Paint Detail Scale',
                    val: wmc.rockMossScale ?? 1.65,
                    min: 0.5,
                    max: 3.0,
                    step: 0.05,
                    fmt: (v: number) => `${v.toFixed(2)}x`,
                    accent: 'accent-[#16A34A]',
                  },
                  {
                    key: 'rockMossBump',
                    label: 'Stone & Moss 3D Relief',
                    val: wmc.rockMossBump ?? 1.15,
                    min: 0,
                    max: 1.8,
                    step: 0.05,
                    fmt: (v: number) => `${Math.round(v * 100)}%`,
                    accent: 'accent-[#15803D]',
                  },
                ] as const
              ).map((ctrl) => (
                <label key={ctrl.key} className="block space-y-0.5">
                  <div className="flex justify-between text-[10px] font-semibold">
                    <span>{ctrl.label}</span>
                    <span className="tabular-nums text-slate-500">
                      {ctrl.fmt(ctrl.val)}
                    </span>
                  </div>
                  <input
                    type="range"
                    min={ctrl.min}
                    max={ctrl.max}
                    step={ctrl.step}
                    value={ctrl.val}
                    onChange={(e) =>
                      patchWaterMaker(`adjust ${ctrl.label}`, {
                        [ctrl.key]: Number(e.target.value),
                      })
                    }
                    className={`w-full ${ctrl.accent}`}
                  />
                </label>
              ))}

              <div className="pt-1.5 border-t border-slate-200/70 dark:border-white/10 space-y-1">
                <div className="text-[10px] font-bold text-emerald-700 dark:text-emerald-300">
                  River Rock Moss Paint Style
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

        {/* Layering Contrast & Overhang */}
        <label className="block space-y-0.5">
          <div className="flex justify-between text-[11px] font-semibold">
            <span>Layering Contrast (Soft Blend ↔ Crisp)</span>
            <span className="tabular-nums text-slate-500">
              {Math.round(wmc.layerContrast * 100)}%
            </span>
          </div>
          <input
            type="range"
            min={0.2}
            max={1.5}
            step={0.05}
            value={wmc.layerContrast}
            onChange={(e) =>
              patchWaterMaker('adjust soil layer contrast', {
                layerContrast: Number(e.target.value),
              })
            }
            className="w-full accent-[#22C55E]"
          />
        </label>
        <label className="flex items-center justify-between text-[11px] font-semibold cursor-pointer">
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

      {/* 4. WATER TYPE, SURFACE & COLOR (LIVE) */}
      <div className="p-3 rounded-2xl bg-slate-100 dark:bg-[#1F2430] space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <FieldLabel text="4. Water Type, Surface &amp; Color (Live)" />
          {hasExistingWater && !hasWaterHighlight && (
            <button
              type="button"
              onClick={handleSelectAllWater}
              className="px-2 py-0.5 rounded-lg bg-[#0EA5E9]/15 hover:bg-[#0EA5E9]/25 border border-[#0EA5E9]/50 text-[#0284C7] dark:text-[#38BDF8] text-[9.5px] font-black shrink-0 transition"
              title="Highlight all existing water so Clarity, Edge Foam, and Wave sliders update it live"
            >
              Apply to All Water
            </button>
          )}
        </div>

        <div className="grid grid-cols-3 gap-1">
          {WATER_SURFACE_STYLE_META.map((st) => {
            const active = wmc.surfaceStyle === st.id;
            return (
              <button
                key={st.id}
                type="button"
                onClick={() => patchWaterMaker(`set ${st.label} water`, st.patch, true)}
                className={`py-1.5 px-1 rounded-lg text-[10px] font-extrabold border transition ${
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

        <div className="grid grid-cols-2 gap-2">
          <label className="flex items-center justify-between px-2.5 py-1.5 rounded-xl bg-white dark:bg-[#171A23] text-[11px] font-semibold">
            <span>Shallow</span>
            <input
              type="color"
              value={wmc.waterColor}
              onChange={(e) =>
                patchWaterMaker('change shallow water color', { waterColor: e.target.value })
              }
              className="w-6 h-5 rounded border-0 bg-transparent cursor-pointer"
            />
          </label>
          <label className="flex items-center justify-between px-2.5 py-1.5 rounded-xl bg-white dark:bg-[#171A23] text-[11px] font-semibold">
            <span>Deep</span>
            <input
              type="color"
              value={wmc.deepColor}
              onChange={(e) =>
                patchWaterMaker('change deep water color', { deepColor: e.target.value })
              }
              className="w-6 h-5 rounded border-0 bg-transparent cursor-pointer"
            />
          </label>
        </div>

        {(
          [
            {
              key: 'clarity',
              label: 'See-Through Clarity',
              min: 0,
              max: 1,
              step: 0.02,
              fmt: (v: number) => `${Math.round(v * 100)}%`,
            },
            {
              key: 'murkiness',
              label: 'Murkiness & Silt',
              min: 0,
              max: 1,
              step: 0.02,
              fmt: (v: number) => `${Math.round(v * 100)}%`,
            },
            {
              key: 'opacity',
              label: 'Surface Opacity',
              min: 0,
              max: 1,
              step: 0.02,
              fmt: (v: number) => `${Math.round(v * 100)}%`,
            },
            {
              key: 'surfaceReflection',
              label: 'Surface Reflections & Wave Glare (0 = None)',
              min: 0,
              max: 1.5,
              step: 0.02,
              fmt: (v: number) => `${Math.round(v * 100)}%`,
            },
            {
              key: 'foliageReflection',
              label: 'Canopy & Foliage Reflections',
              min: 0,
              max: 1.4,
              step: 0.02,
              fmt: (v: number) => `${Math.round(v * 100)}%`,
            },
            {
              key: 'causticStrength',
              label: 'Underwater Bed Caustics',
              min: 0,
              max: 1.5,
              step: 0.02,
              fmt: (v: number) => `${Math.round(v * 100)}%`,
            },
            {
              key: 'foamAmount',
              label: 'Shoreline Foam & Whitewater (0 = None)',
              min: 0,
              max: 1.5,
              step: 0.05,
              fmt: (v: number) => `${Math.round(v * 100)}%`,
            },
            {
              key: 'waveSpeed',
              label: 'Wave Speed',
              min: 0,
              max: 2.2,
              step: 0.05,
              fmt: (v: number) => `${v.toFixed(2)}×`,
            },
            {
              key: 'windRipple',
              label: 'Wind Ripples & Waves (0 = Flat)',
              min: 0,
              max: 1.6,
              step: 0.05,
              fmt: (v: number) => `${Math.round(v * 100)}%`,
            },
            {
              key: 'flowSpeed',
              label: 'Current Flow Speed',
              min: 0,
              max: 3.0,
              step: 0.05,
              fmt: (v: number) => `${v.toFixed(1)}×`,
            },
          ] as const
        ).map((s) => {
          const val =
            s.key === 'surfaceReflection'
              ? (wmc.surfaceReflection ?? 0.72)
              : s.key === 'foliageReflection'
                ? (wmc.foliageReflection ?? 0.85)
                : s.key === 'causticStrength'
                  ? (wmc.causticStrength ?? 0.85)
                  : wmc[s.key];
          return (
            <label key={s.key} className="block space-y-0.5">
              <div className="flex justify-between text-[11px] font-semibold">
                <span>{s.label}</span>
                <span className="tabular-nums text-slate-500">{s.fmt(val)}</span>
              </div>
              <input
                type="range"
                min={s.min}
                max={s.max}
                step={s.step}
                value={val}
                onChange={(e) =>
                  patchWaterMaker(`adjust ${s.label}`, { [s.key]: Number(e.target.value) })
                }
                className="w-full accent-[#0EA5E9]"
              />
            </label>
          );
        })}

        <label className="flex items-center justify-between text-[11px] font-semibold cursor-pointer pt-0.5">
          <span>Low Swamp Mist &amp; Surface Haze</span>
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

      {/* 5. ECOSYSTEM PROPS & WILDLIFE */}
      <div className="p-3 rounded-2xl bg-slate-100 dark:bg-[#1F2430] space-y-3">
        <FieldLabel text="5. Ecosystem Props &amp; Wildlife (Live)" />
        <p className="text-[10px] text-slate-500 dark:text-slate-400 leading-snug">
          Tick what lives in your water and tune each prop&apos;s density—placed automatically on
          the surface, banks, or submerged bed.
        </p>

        {propGroups.map((group) => {
          const items = WATER_ECOSYSTEM_PROP_CATALOG.filter((c) => c.zone === group.id);
          return (
            <div
              key={group.id}
              className="p-2 rounded-xl bg-white dark:bg-[#171A23] border border-slate-200/70 dark:border-white/5 space-y-2"
            >
              <div className="flex items-center justify-between gap-2">
                <span className={`text-[10px] font-extrabold uppercase tracking-wide ${group.accent}`}>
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
                              <div className="flex items-center gap-2">
                                <span className="text-[9px] text-slate-400">None</span>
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
                                  className="flex-1 accent-[#0EA5E9]"
                                />
                                <span className="text-[9px] text-slate-400">Many</span>
                              </div>
                            </label>
                          ) : (
                            <div className="flex items-center gap-2">
                              <span className="text-[9px] text-slate-400">Sparse</span>
                              <input
                                type="range"
                                min={0.1}
                                max={1.4}
                                step={0.05}
                                value={slot.density}
                                onChange={(e) =>
                                  updateEcoProp(item.kind, { density: Number(e.target.value) })
                                }
                                className="flex-1 accent-[#0EA5E9]"
                              />
                              <span className="text-[9px] text-slate-400">Dense</span>
                            </div>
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
                                    updateLivingSceneControls({ fishSpeed: Number(e.target.value) })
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

      {/* 6. WATER LAYERS & DEPTH IN WORLD */}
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
            waterBodies.every((wb) => (wb.id === targetId ? wb.visible !== false : wb.visible === false))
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
          <div className="p-3 rounded-2xl bg-slate-100 dark:bg-[#1F2430] space-y-2">
            <div className="flex items-center justify-between gap-2">
              <FieldLabel text={`6. Water Layers & Depth (${totalLayers})`} />
              {anyLayerHidden && (
                <button
                  type="button"
                  onClick={showAllLayers}
                  className="px-2 py-0.5 rounded-md bg-sky-500/15 hover:bg-sky-500/25 border border-sky-400/50 text-sky-700 dark:text-sky-300 text-[9.5px] font-extrabold transition shrink-0"
                  title="Make all water layers visible again"
                >
                  Show All
                </button>
              )}
            </div>
            <p className="text-[10px] text-slate-500 dark:text-slate-400 leading-snug">
              Select any water layer below to adjust its surface depth/height, optical depth, or opacity independently, or toggle Eye / Solo to inspect overlapping sheets.
            </p>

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
                          title={bodySoloed ? 'Exit Solo and show all water layers' : 'Solo this water layer (hide all others)'}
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
                        title={isBodyVisible ? 'Hide this water layer' : 'Show this water layer'}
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
                    <label className="block space-y-0.5">
                      <div className="flex justify-between text-[10px] font-semibold">
                        <span>Surface Depth / Elevation</span>
                        <span className="tabular-nums text-slate-500">
                          {(wb.waterLevelOffset ?? 0) >= 0 ? '+' : ''}
                          {(wb.waterLevelOffset ?? 0).toFixed(2)}m
                        </span>
                      </div>
                      <input
                        type="range"
                        min={-2.0}
                        max={6.0}
                        step={0.05}
                        value={wb.waterLevelOffset ?? 0}
                        onChange={(e) =>
                          updateSingleBody({ waterLevelOffset: Number(e.target.value) })
                        }
                        className="w-full accent-[#0EA5E9]"
                      />
                    </label>
                    <label className="block space-y-0.5">
                      <div className="flex justify-between text-[10px] font-semibold">
                        <span>Water Depth (Shallow ↔ Deep)</span>
                        <span className="tabular-nums text-slate-500">
                          {(wb.depth ?? 0.85).toFixed(2)}m
                        </span>
                      </div>
                      <input
                        type="range"
                        min={0.05}
                        max={5.0}
                        step={0.05}
                        value={wb.depth ?? 0.85}
                        onChange={(e) => updateSingleBody({ depth: Number(e.target.value) })}
                        className="w-full accent-[#0284C7]"
                      />
                    </label>
                    <label className="block space-y-0.5">
                      <div className="flex justify-between text-[10px] font-semibold">
                        <span>Layer Opacity (0 = Hidden)</span>
                        <span className="tabular-nums text-slate-500">
                          {Math.round((wb.opacity ?? 0.84) * 100)}%
                        </span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={1}
                        step={0.02}
                        value={wb.opacity ?? 0.84}
                        onChange={(e) => updateSingleBody({ opacity: Number(e.target.value) })}
                        className="w-full accent-[#38BDF8]"
                      />
                    </label>
                    <button
                      type="button"
                      onClick={() => updateSingleBody({}, true, true)}
                      className="w-full py-1 rounded-lg bg-[#0EA5E9]/15 hover:bg-[#0EA5E9]/25 border border-[#0EA5E9]/40 text-[#0284C7] dark:text-[#38BDF8] text-[10px] font-extrabold transition"
                      title="Sculpt the terrain bed below this water layer to match its current Water Depth"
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
                    <span className="truncate flex-1">Base / Ocean Water Layer</span>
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
                      title={
                        isLayerSoloed('ocean')
                          ? 'Exit Solo and show all water layers'
                          : 'Solo the Base / Ocean water layer (hide all others)'
                      }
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
                    title={oceanVisible ? 'Hide Base / Ocean layer' : 'Show Base / Ocean layer'}
                    aria-label={
                      oceanVisible ? 'Hide Base / Ocean Water Layer' : 'Show Base / Ocean Water Layer'
                    }
                  >
                    {oceanVisible ? <Eye size={12} /> : <EyeOff size={12} />}
                  </button>
                </div>
                {oceanLayerExpanded && (
              <div className="px-2.5 pb-2.5 pt-1 border-t border-slate-200/60 dark:border-white/10 space-y-2">
                <label className="block space-y-0.5">
                  <div className="flex justify-between text-[10px] font-semibold">
                    <span>Base Water Level</span>
                    <span className="tabular-nums text-slate-500">
                      {(wmc.oceanLevelOffset ?? 0) >= 0 ? '+' : ''}
                      {(wmc.oceanLevelOffset ?? 0).toFixed(2)}m
                    </span>
                  </div>
                  <input
                    type="range"
                    min={-3.0}
                    max={4.0}
                    step={0.05}
                    value={wmc.oceanLevelOffset ?? 0}
                    onChange={(e) =>
                      patchWaterMaker('adjust base water level', {
                        oceanLevelOffset: Number(e.target.value),
                      })
                    }
                    className="w-full accent-[#0EA5E9]"
                  />
                </label>
                <label className="block space-y-0.5">
                  <div className="flex justify-between text-[10px] font-semibold">
                    <span>Base Water Optical Depth</span>
                    <span className="tabular-nums text-slate-500">
                      {(wmc.oceanDepth ?? 9.5).toFixed(1)}m
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0.2}
                    max={16.0}
                    step={0.1}
                    value={wmc.oceanDepth ?? 9.5}
                    onChange={(e) =>
                      patchWaterMaker('adjust base water depth', {
                        oceanDepth: Number(e.target.value),
                      })
                    }
                    className="w-full accent-[#0284C7]"
                  />
                </label>
                <label className="block space-y-0.5">
                  <div className="flex justify-between text-[10px] font-semibold">
                    <span>Base Layer Opacity (0 = Hidden)</span>
                    <span className="tabular-nums text-slate-500">
                      {Math.round((wmc.oceanOpacity ?? 0.94) * 100)}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.02}
                    value={wmc.oceanOpacity ?? 0.94}
                    onChange={(e) =>
                      patchWaterMaker('adjust base water opacity', {
                        oceanOpacity: Number(e.target.value),
                      })
                    }
                    className="w-full accent-[#38BDF8]"
                  />
                </label>
              </div>
            )}
              </div>
            </div>
          </div>
        );
      })()}
    </aside>
  );
};
