import React, { useEffect, useMemo, useState } from 'react';
import { ChevronDown, ChevronRight, Droplets, Eraser } from 'lucide-react';
import type {
  DirtAndRoadConfig,
  GrassFieldConfig,
  TerrainBrush,
  TerrainBrushEdgeStyle,
  TerrainBrushFalloff,
  TerrainTexturePaletteSettings,
  TerrainTextureSlotId,
} from '../../../types/maker';
import {
  getTerrainSlotThumbnailUrl,
  subscribeTerrainThumbnailUpdates,
} from '../../../three/rendering/proceduralTextures';
import { resolveGrassConfig } from '../../../three/world/stylizedGrassSystem';
import { publishGuidanceFromControlEvent } from '../../../utils/storage/editorPrefs';
import {
  applySelectedTextureElevation,
  clearSelectedTextureMask,
  createDefaultDirtAndRoadConfig,
  createInitialTerrain,
  resolveTexturePaletteSettings,
  selectAllTickedTextureCells,
} from '../../../utils/terrain';
import { FieldLabel } from '../../ui/MakerUI';
import {
  DrawnSculptBrushIcon,
  DrawnTextureBrushIcon,
  EMBOSSED_TAB_BASE,
  EMBOSSED_TAB_GREEN,
  EMBOSSED_TAB_YELLOW,
} from '../DrawnWorldIcons';
import {
  DrawnBrushEdgeIcon,
  DrawnColorBrushTipIcon,
  ScenerySectionHeader,
} from '../SceneryDetailedIcons';
import { SceneryBrushBar } from '../SceneryBrushBar';
import { SkeuoHoverTip } from '../WorldBuilderGuide';
import type { WorldInspectorPanelContext } from './worldInspectorShared';
import { TerrainGeoloSection } from '../TerrainGeoloSection';
import { WorldCavesDomainPanel } from './WorldCavesDomainPanel';
import { WorldTerrainMaterialControls } from './WorldTerrainMaterialControls';
import { WorldTerrainRocksTab } from './WorldTerrainRocksTab';

export type WorldTerrainModeTab = 'sculpt' | 'texture' | 'rocks' | 'caves' | 'geology';

interface WorldTerrainDomainPanelProps {
  ctx: WorldInspectorPanelContext;
  terrainModeTab: WorldTerrainModeTab;
  setTerrainModeTab: React.Dispatch<React.SetStateAction<WorldTerrainModeTab>>;
}

export const WorldTerrainDomainPanel: React.FC<WorldTerrainDomainPanelProps> = ({
  ctx,
  terrainModeTab,
  setTerrainModeTab,
}) => {
  const {
    store,
    activeTool,
    setTool,
    brush,
    setBrush,
    brushRadius,
    setBrushRadius,
    terrain,
    floraCfg,
    patchFloraSettings,
    elevationLimit,
    highlightedCellCount,
    asideScrollClass,
    controlHintBadge,
  } = ctx;

  const { currentLevel } = store;
  const [edgeStyleOpen, setEdgeStyleOpen] = useState(false);
  const [highlightToolsOpen, setHighlightToolsOpen] = useState(false);
  const [thumbTick, setThumbTick] = useState(0);

  useEffect(() => {
    return subscribeTerrainThumbnailUpdates(() => {
      setThumbTick((n) => n + 1);
    });
  }, []);

  const currentDirtTextureId = currentLevel?.terrain?.dirtAndRoadConfig?.dirtTextureId;
  const slotThumbs = useMemo(() => {
    const slots: TerrainTextureSlotId[] = [
      'grass',
      'dirt',
      'soil',
      'sand',
      'rocks',
      'snow',
      'cracks',
      'pebbles',
      'moss',
      'leaves',
    ];
    const map: Partial<Record<TerrainTextureSlotId, string>> = {};
    for (const slot of slots) {
      map[slot] = getTerrainSlotThumbnailUrl(slot, currentDirtTextureId, 64);
    }
    return map;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentDirtTextureId, thumbTick]);

  if (!currentLevel) return null;

  const grassCfg = resolveGrassConfig(currentLevel.grass);
  const patchGrassEdge = (patch: Partial<GrassFieldConfig>, recordUndo = false) => {
    store.updateLevel(
      'adjust grass-to-dirt edge',
      (lvl) => ({
        ...lvl,
        grass: {
          ...resolveGrassConfig(lvl.grass),
          ...patch,
        },
      }),
      recordUndo
    );
  };

  const dirtCfg: DirtAndRoadConfig = terrain.dirtAndRoadConfig ?? createDefaultDirtAndRoadConfig();
  const patchDirtConfig = (
    label: string,
    patch: Partial<DirtAndRoadConfig>,
    recordUndo = false
  ) => {
    store.updateLevel(
      label,
      (lvl) => {
        const base = lvl.terrain ?? createInitialTerrain();
        const curDirt = base.dirtAndRoadConfig ?? createDefaultDirtAndRoadConfig();
        return {
          ...lvl,
          terrain: {
            ...base,
            dirtAndRoadConfig: {
              ...curDirt,
              ...patch,
            },
          },
        };
      },
      recordUndo
    );
  };

  const applyGroundDirtPreset = (
    label: string,
    dirtPatch: Partial<DirtAndRoadConfig>,
    paletteUpdater: (cur: TerrainTexturePaletteSettings) => TerrainTexturePaletteSettings
  ) => {
    store.updateLevel(
      label,
      (lvl) => {
        const base = lvl.terrain ?? createInitialTerrain();
        const curDirt = base.dirtAndRoadConfig ?? createDefaultDirtAndRoadConfig();
        const curPal = resolveTexturePaletteSettings(base.texturePaletteSettings);
        return {
          ...lvl,
          terrain: {
            ...base,
            dirtAndRoadConfig: { ...curDirt, ...dirtPatch },
            texturePaletteSettings: paletteUpdater(curPal),
          },
        };
      },
      true
    );
  };

  const pal = resolveTexturePaletteSettings(terrain.texturePaletteSettings);
  const patchTexturePalette = (
    label: string,
    updater: (cur: TerrainTexturePaletteSettings) => TerrainTexturePaletteSettings,
    recordUndo = false
  ) => {
    store.updateLevel(
      label,
      (lvl) => {
        const base = lvl.terrain ?? createInitialTerrain();
        const currentPal = resolveTexturePaletteSettings(base.texturePaletteSettings);
        const nextPal = updater(currentPal);
        return {
          ...lvl,
          terrain: {
            ...base,
            texturePaletteSettings: nextPal,
          },
        };
      },
      recordUndo
    );
  };

  const handleElevationSliderChange = (
    patch: Partial<
      Pick<
        TerrainTexturePaletteSettings,
        | 'selectedElevationOffset'
        | 'selectedTopElevationOffset'
        | 'selectedBottomElevationOffset'
        | 'selectedEdgeBlend'
        | 'selectedEnvironmentGuard'
      >
    >,
    recordUndo = false
  ) => {
    store.updateLevel(
      'adjust highlighted texture altitude & blend',
      (lvl) => {
        const base = lvl.terrain ?? createInitialTerrain();
        const curPal = resolveTexturePaletteSettings(base.texturePaletteSettings);
        const nextPal: TerrainTexturePaletteSettings = {
          ...curPal,
          ...patch,
        };
        const elevated = applySelectedTextureElevation(
          { ...base, texturePaletteSettings: nextPal },
          patch
        );
        return {
          ...lvl,
          terrain: {
            ...elevated,
            texturePaletteSettings: nextPal,
          },
        };
      },
      recordUndo
    );
  };

  const handleSelectAllTickedOnLand = () => {
    store.updateLevel(
      'highlight all ticked textures on land',
      (lvl) => {
        const base = lvl.terrain ?? createInitialTerrain();
        return {
          ...lvl,
          terrain: selectAllTickedTextureCells(base),
        };
      },
      true
    );
  };

  const handleClearOrangeHighlight = () => {
    store.updateLevel(
      'clear isolated texture selection',
      (lvl) => {
        const base = lvl.terrain ?? createInitialTerrain();
        return {
          ...lvl,
          terrain: clearSelectedTextureMask(base),
        };
      },
      true
    );
  };

  const slotToTextureBrush: Record<TerrainTextureSlotId, TerrainBrush> = {
    grass: 'paintGrass',
    dirt: 'paintDirt',
    soil: 'paintClumpyDirt',
    sand: 'paintSand',
    rocks: 'paintRock',
    snow: 'paintSnow',
    cracks: 'weatherCracks',
    pebbles: 'paintCobble',
    moss: 'paintMoss',
    leaves: 'paintLeaves',
  };

  const selectSingleTickedTexture = (slotId: TerrainTextureSlotId, keepTickedOnly = false) => {
    patchTexturePalette(
      `select ${slotId} texture`,
      (cur) => {
        const exists = Boolean(cur.tickedTextures[slotId]);
        const nextTicked: Partial<Record<TerrainTextureSlotId, boolean>> =
          keepTickedOnly || !exists ? { [slotId]: true } : {};
        return {
          ...cur,
          tickedTextures: nextTicked,
        };
      },
      true
    );
    if (brush !== 'selectTexture') {
      const currentlyTicked = Boolean(pal.tickedTextures[slotId]);
      if (keepTickedOnly || !currentlyTicked) {
        setTool('terrain');
        setBrush(slotToTextureBrush[slotId]);
      }
    }
  };

  const sculptBrushes: {
    id: TerrainBrush;
    label: string;
    subtitle: string;
    iconKind: 'raise' | 'lower' | 'smooth' | 'flatten' | 'bumpy' | 'sculptCracks' | 'erode';
    tipTitle: string;
    tipDesc: string;
  }[] = [
    {
      id: 'raiseGround',
      label: 'RAISE',
      subtitle: 'Lift Hills & Peaks',
      iconKind: 'raise',
      tipTitle: 'Raise Land',
      tipDesc: 'Click and drag to push the ground up into **HILLS**, **RIDGES**, and tall **MOUNTAIN PEAKS**! Pure sculpting — never changes your painted textures.',
    },
    {
      id: 'lowerGround',
      label: 'LOWER',
      subtitle: 'Dig Valleys & Basins',
      iconKind: 'lower',
      tipTitle: 'Lower Land',
      tipDesc: 'Click and drag to dig down into **VALLEYS**, **CANYONS**, trenches, and deep hollows without changing textures.',
    },
    {
      id: 'smoothGround',
      label: 'SMOOTH',
      subtitle: 'Soften Bumps',
      iconKind: 'smooth',
      tipTitle: 'Smooth Slopes',
      tipDesc: 'Gently rounds off sharp or jagged edges into soft, rolling **HILLS** and smooth slopes.',
    },
    {
      id: 'flattenGround',
      label: 'FLATTEN',
      subtitle: 'Level Flat Ground',
      iconKind: 'flatten',
      tipTitle: 'Flatten Ground',
      tipDesc: 'Levels the ground to a flat height where you first click — awesome for **VILLAGES**, **CASTLE TOPS**, and **PATHS**!',
    },
    {
      id: 'proceduralCrag',
      label: 'BUMPY',
      subtitle: 'Sculpt Bumps & Crags',
      iconKind: 'bumpy',
      tipTitle: 'Sculpt Bumps & Crags (Geometry Only)',
      tipDesc: 'Sculpts real 3D **BUMPS** and **CRAGGY LUMPS** on flat ground OR steep mountain walls without painting any texture!',
    },
    {
      id: 'sculptCracks',
      label: 'CRACKS',
      subtitle: 'Carve 3D Crevices',
      iconKind: 'sculptCracks',
      tipTitle: 'Sculpt 3D Cracks (Geometry Only)',
      tipDesc: 'Carves real physical **FINE CRACKS** and **FRACTURE CREVICES** directly into the ground or mountain surface without changing your painted texture!',
    },
    {
      id: 'hydraulicErosion',
      label: 'ERODE',
      subtitle: 'Carve Rain Gullies',
      iconKind: 'erode',
      tipTitle: 'Erode Gullies (Geometry Only)',
      tipDesc: 'Carves natural **RAINWATER GULLIES** and weathered channels down your mountain slopes without altering painted textures.',
    },
  ];

  const tipShapes: {
    id: TerrainBrushFalloff;
    label: string;
    caption: string;
    tipTitle: string;
    tipDesc: string;
  }[] = [
    {
      id: 'smooth',
      label: 'Smooth',
      caption: 'Gentle Slope',
      tipTitle: 'Smooth Brush Tip',
      tipDesc: 'Makes a soft **S-CURVE SLOPE** — great for natural rolling hills and valleys.',
    },
    {
      id: 'dome',
      label: 'Dome',
      caption: 'Round Hill',
      tipTitle: 'Dome Brush Tip',
      tipDesc: 'Makes a chubby **ROUNDED MOUND** — great for puffing up round hills and boulders.',
    },
    {
      id: 'peak',
      label: 'Peak',
      caption: 'Pointy Spire',
      tipTitle: 'Peak Brush Tip',
      tipDesc: 'Makes a sharp **POINTED CONE** — great for tall mountain summits and volcano peaks!',
    },
    {
      id: 'plateau',
      label: 'Plateau',
      caption: 'Flat Mesa',
      tipTitle: 'Plateau Brush Tip',
      tipDesc: 'Makes a **FLAT TOP** with steep sides — use with **RAISE** to build flat-topped mesas and stepped ledges!',
    },
  ];

  const textureBrushes: {
    id: TerrainBrush;
    slotId: TerrainTextureSlotId;
    label: string;
    subtitle: string;
    texKind:
      | 'grass'
      | 'dirt'
      | 'soil'
      | 'sand'
      | 'rocks'
      | 'snow'
      | 'cracks'
      | 'moss'
      | 'pebbles'
      | 'leaves';
    tipTitle: string;
    tipDesc: string;
  }[] = [
    {
      id: 'paintGrass',
      slotId: 'grass',
      label: 'GRASS',
      subtitle: 'Lush Green Turf',
      texKind: 'grass',
      tipTitle: 'Paint Grass',
      tipDesc: 'Paints rich green **GRASS** with crisp up-close blade grain and overhanging sod edges. Tick the top-right box to target **GRASS** with **SELECT TEXTURE**!',
    },
    {
      id: 'paintDirt',
      slotId: 'dirt',
      label: 'DIRT',
      subtitle:
        dirtCfg.dirtTextureId === 'forestGround'
          ? 'Forest Ground'
          : dirtCfg.dirtTextureId === 'wetMud'
          ? 'Wet Slick Mud'
          : dirtCfg.dirtTextureId === 'crackedEarth'
          ? 'Cracked Clay Earth'
          : dirtCfg.dirtTextureId === 'rockySoil'
          ? 'Rocky Gravel Soil'
          : dirtCfg.dirtTextureId === 'farmSoil'
          ? 'Rich Garden Soil'
          : dirtCfg.dirtTextureId === 'countryTrail'
          ? 'Sunlit Story Trail'
          : dirtCfg.dirtTextureId === 'fallenLeaves'
          ? 'Leaves & Humus'
          : 'Deep Rocky Loam',
      texKind: 'dirt',
      tipTitle: 'Paint Dirt',
      tipDesc: 'Paints textured **DEEP ROCKY LOAM** dirt for clearings, trails, and riverbanks — or pick from 8 ground textures below without repainting. Tick the top-right box to target **DIRT** with **SELECT TEXTURE**!',
    },
    {
      id: 'paintClumpyDirt',
      slotId: 'soil',
      label: 'SOIL',
      subtitle: 'Dark Rich Farm Loam',
      texKind: 'soil',
      tipTitle: 'Paint Rich Soil',
      tipDesc: 'Paints darker, rough **SOIL** for growing fields, gardens, and damp forest earth. Tick the top-right box to target **SOIL** with **SELECT TEXTURE**!',
    },
    {
      id: 'paintSand',
      slotId: 'sand',
      label: 'SAND',
      subtitle: 'Golden Beach Sand',
      texKind: 'sand',
      tipTitle: 'Paint Sand',
      tipDesc: 'Paints warm golden **SAND** for beaches, desert dunes, and sandy coves. Tick the top-right box to target **SAND** with **SELECT TEXTURE**!',
    },
    {
      id: 'paintRock',
      slotId: 'rocks',
      label: 'ROCKS',
      subtitle: 'Grey Mountain Stone',
      texKind: 'rocks',
      tipTitle: 'Paint Rocks',
      tipDesc: 'Paints craggy grey **ROCKS** on cliffs, boulders, and mountain ridges. Tick the top-right box to target **ROCKS** with **SELECT TEXTURE**!',
    },
    {
      id: 'paintSnow',
      slotId: 'snow',
      label: 'SNOW',
      subtitle: 'Bright Alpine Snow',
      texKind: 'snow',
      tipTitle: 'Paint Snow',
      tipDesc: 'Paints sparkling white **SNOW** on high mountain peaks and winter slopes. Tick the top-right box to target **SNOW** with **SELECT TEXTURE**!',
    },
    {
      id: 'weatherCracks',
      slotId: 'cracks',
      label: 'CRACKS',
      subtitle: 'Surface Fracture Texture',
      texKind: 'cracks',
      tipTitle: 'Paint Cracks (Surface Texture)',
      tipDesc: 'Paints dark **CRACK TEXTURES** and chipped fracture patterns onto any surface. Tick the top-right box to target **CRACKS** with **SELECT TEXTURE**!',
    },
    {
      id: 'paintCobble',
      slotId: 'pebbles',
      label: 'PEBBLES',
      subtitle: 'Stony Cobble & Bed',
      texKind: 'pebbles',
      tipTitle: 'Paint Pebbles & Cobble',
      tipDesc: 'Paints rounded **PEBBLES** and stony cobble — awesome for shallow riverbeds and stone paths! Tick the top-right box to target **PEBBLES** with **SELECT TEXTURE**!',
    },
    {
      id: 'paintMoss',
      slotId: 'moss',
      label: 'MOSS',
      subtitle: 'Velvet Forest Moss',
      texKind: 'moss',
      tipTitle: 'Paint Moss',
      tipDesc: 'Paints soft green **MOSS** clumps or thin stained lichen over rocks, walls, and banks. Tick the top-right box to target **MOSS** with **SELECT TEXTURE**!',
    },
    {
      id: 'paintLeaves',
      slotId: 'leaves',
      label: 'LEAVES',
      subtitle: 'Autumn Forest Floor',
      texKind: 'leaves',
      tipTitle: 'Paint Fallen Leaves',
      tipDesc: 'Paints crunchy orange and gold **FALLEN LEAVES** under forest trees. Tick the top-right box to target **LEAVES** with **SELECT TEXTURE**!',
    },
  ];

  const brushEdgeOptions: {
    id: TerrainBrushEdgeStyle;
    label: string;
    tip: string;
  }[] = [
    { id: 'auto', label: 'AUTO', tip: 'Automatically matches the edge texture to the material you are painting (bladed for **GRASS**, craggy for **ROCKS**, clumpy for **MOSS** & **SOIL**).' },
    { id: 'bladed', label: 'BLADED', tip: 'Creates a tufted, grassy **BLADED EDGE** around your brush stroke.' },
    { id: 'craggy', label: 'CRAGGY', tip: 'Creates a jagged, chiseled **CRAGGY STONE EDGE** around your brush stroke.' },
    { id: 'clumpy', label: 'CLUMPY', tip: 'Creates organic **CLUMPY PATCHES** along the outer edge of your brush stroke.' },
    { id: 'feathered', label: 'SOFT', tip: 'Smoothly **FEATHERS** and fades the outer edge of your brush stroke.' },
    { id: 'sharp', label: 'CRISP', tip: 'Paints a clean, high-contrast **CRISP EDGE** with minimal feathering.' },
  ];

  const activeTextureEntry =
    textureBrushes.find((t) => t.id === brush) ??
    textureBrushes.find((t) => Boolean(pal.tickedTextures[t.slotId])) ??
    textureBrushes[0];
  const activeSlot: TerrainTextureSlotId = activeTextureEntry.slotId;

  return (
    <aside
      onPointerDownCapture={(e) => publishGuidanceFromControlEvent(e, controlHintBadge)}
      onFocusCapture={(e) => publishGuidanceFromControlEvent(e, controlHintBadge)}
      className={asideScrollClass}
    >
      {/* FIVE EMBOSSED TABS: SCULPT | PAINT | ROCKS | CAVES | GEOLOGY */}
      <div className="grid grid-cols-5 gap-1 p-1.5 rounded-2xl bg-[#13261B] border-[3px] border-[#365B43]">
        <SkeuoHoverTip
          title="Sculpt Ground"
          description="Raise hills, carve valleys, flatten clearings, and smooth bumps directly on your 3D stage."
          tip="Does not change textures — just shapes the land."
          placement="left"
        >
          <button
            type="button"
            data-testid="terrain-tab-sculpt"
            onClick={() => {
              setTerrainModeTab('sculpt');
              setTool('terrain');
              if (!sculptBrushes.some((b) => b.id === brush)) {
                setBrush('raiseGround');
              }
            }}
            className={`w-full py-2 px-0.5 rounded-xl text-[10px] font-display font-black uppercase tracking-tight transition-all whitespace-nowrap ${
              terrainModeTab === 'sculpt'
                ? EMBOSSED_TAB_YELLOW
                : 'bg-[#1D3526] text-[#DCE8DF] hover:text-white border-2 border-[#365B43]'
            }`}
          >
            Sculpt
          </button>
        </SkeuoHoverTip>
        <SkeuoHoverTip
          title="Paint Textures"
          description="Brush grass, moss, dirt, sand, cobble, rock, or snow straight onto the terrain."
          tip="Use **Erase Paint** inside to rub painted spots back to base ground."
          placement="left"
        >
          <button
            type="button"
            data-testid="terrain-tab-texture"
            onClick={() => {
              setTerrainModeTab('texture');
              setTool('terrain');
              const tickedSlot = (
                Object.keys(pal.tickedTextures) as TerrainTextureSlotId[]
              ).find((k) => Boolean(pal.tickedTextures[k]));
              if (tickedSlot && brush !== 'selectTexture') {
                setBrush(slotToTextureBrush[tickedSlot]);
              } else if (
                !textureBrushes.some((b) => b.id === brush) &&
                brush !== 'selectTexture' &&
                brush !== 'eraseTexture'
              ) {
                setBrush('paintGrass');
                selectSingleTickedTexture('grass', true);
              }
            }}
            className={`w-full py-2 px-0.5 rounded-xl text-[10px] font-display font-black uppercase tracking-tight transition-all whitespace-nowrap ${
              terrainModeTab === 'texture'
                ? EMBOSSED_TAB_YELLOW
                : 'bg-[#1D3526] text-[#DCE8DF] hover:text-white border-2 border-[#365B43]'
            }`}
          >
            Paint
          </button>
        </SkeuoHoverTip>
        <SkeuoHoverTip
          title="3D Rocks & Boulders"
          description="Scatter stylized woodland boulders, crags, cobbles, and pebbles across your scene."
          placement="left"
        >
          <button
            type="button"
            data-testid="terrain-tab-rocks"
            onClick={() => {
              setTerrainModeTab('rocks');
              setTool('terrain');
              setBrush('scatterRock');
            }}
            className={`w-full py-2 px-0.5 rounded-xl text-[10px] font-display font-black uppercase tracking-tight transition-all whitespace-nowrap ${
              terrainModeTab === 'rocks'
                ? EMBOSSED_TAB_YELLOW
                : 'bg-[#1D3526] text-[#DCE8DF] hover:text-white border-2 border-[#365B43]'
            }`}
          >
            Rocks
          </button>
        </SkeuoHoverTip>
        <SkeuoHoverTip
          title="Caves"
          description="Carve tunnels, overhangs, and cozy woodland cave openings straight into hillsides."
          placement="left"
        >
          <button
            type="button"
            data-testid="terrain-tab-caves"
            onClick={() => {
              setTerrainModeTab('caves');
              setTool('terrain');
              setBrush('carveCave');
            }}
            className={`w-full py-2 px-0.5 rounded-xl text-[10px] font-display font-black uppercase tracking-tight transition-all whitespace-nowrap ${
              terrainModeTab === 'caves'
                ? EMBOSSED_TAB_YELLOW
                : 'bg-[#1D3526] text-[#DCE8DF] hover:text-white border-2 border-[#365B43]'
            }`}
          >
            Caves
          </button>
        </SkeuoHoverTip>
        <SkeuoHoverTip
          title="Geology (GeoloJS)"
          description="Place high-detail **3D rock formations**, **carved gorges**, **stream beds**, **river banks**, **slate cliffs**, **soil cuts**, and **river stones** right where your camera is looking."
          tip="For flowing water in a carved stream, add water in **Scenery → Water → Draw Spline**."
          placement="left"
        >
          <button
            type="button"
            data-testid="terrain-tab-geology"
            onClick={() => {
              setTerrainModeTab('geology');
            }}
            className={`w-full py-2 px-0.5 rounded-xl text-[10px] font-display font-black uppercase tracking-tight transition-all whitespace-nowrap ${
              terrainModeTab === 'geology'
                ? EMBOSSED_TAB_YELLOW
                : 'bg-[#1D3526] text-[#DCE8DF] hover:text-white border-2 border-[#365B43]'
            }`}
          >
            Geology{terrain.geoloFeatures?.length ? ` (${terrain.geoloFeatures.length})` : ''}
          </button>
        </SkeuoHoverTip>
      </div>

      {/* Shared Sticky Brush Bar (always within reach while sculpting or painting) */}
      {(terrainModeTab === 'sculpt' || terrainModeTab === 'texture') && (
        <SceneryBrushBar
          modeLabel={
            terrainModeTab === 'sculpt'
              ? sculptBrushes.find((b) => b.id === brush)?.label ?? 'Sculpt'
              : brush === 'eraseTexture'
              ? 'Erase Paint'
              : textureBrushes.find((t) => t.id === brush)?.label ?? 'Paint'
          }
          accentColor={
            terrainModeTab === 'sculpt'
              ? '#F3C454'
              : brush === 'eraseTexture'
              ? '#EF4444'
              : '#2BB673'
          }
          radius={brushRadius}
          minRadius={2}
          maxRadius={36}
          stepRadius={0.5}
          onChangeRadius={setBrushRadius}
          strength={store.terrainBrushStrength}
          minStrength={0.15}
          maxStrength={1.5}
          stepStrength={0.05}
          onChangeStrength={(val) => store.setTerrainBrushStrength(val)}
        />
      )}

      {/* TAB 1: SCULPT LAND */}
      {terrainModeTab === 'sculpt' ? (
        <div className="p-3 rounded-2xl bg-[#D1E2CE] dark:bg-[#0F1C14] border-2 border-[#365B43] space-y-3">
          <ScenerySectionHeader
            title="Sculpt Brushes"
            badge="Geometry Only"
            accentColor="#F3C454"
          />

          <div className="grid grid-cols-2 gap-2">
            {sculptBrushes.map((b) => {
              const active = activeTool === 'terrain' && brush === b.id;
              return (
                <SkeuoHoverTip
                  key={b.id}
                  title={b.tipTitle}
                  description={b.tipDesc}
                  placement="left"
                >
                  <button
                    type="button"
                    data-testid={`sculpt-brush-${b.id}`}
                    onClick={() => {
                      setTool('terrain');
                      setBrush(b.id);
                    }}
                    className={`w-full p-2.5 rounded-2xl border-[3px] flex items-center gap-2.5 text-left transition-all active:translate-y-[1px] ${
                      active
                        ? 'bg-[#F3C454] border-[#254230] text-[#171C18] shadow-[inset_0_2px_0_rgba(255,255,255,0.75),0_4px_0_rgba(10,20,14,0.45)]'
                        : 'bg-[#E6F0E4] dark:bg-[#182C20] border-[#365B43] text-slate-900 dark:text-[#F7F3E9] hover:border-[#F3C454] shadow-[inset_0_1px_0_rgba(255,255,255,0.18),0_3px_0_rgba(10,20,14,0.35)]'
                    }`}
                  >
                    <DrawnSculptBrushIcon kind={b.iconKind} size={42} className="shrink-0" />
                    <div className="min-w-0">
                      <div className="text-xs font-display font-black uppercase tracking-wide leading-tight">
                        {b.label}
                      </div>
                      <div
                        className={`text-[10px] font-extrabold leading-tight mt-0.5 ${
                          active ? 'text-[#254230]' : 'text-[#3C5C47] dark:text-[#9CB0A3]'
                        }`}
                      >
                        {b.subtitle}
                      </div>
                    </div>
                  </button>
                </SkeuoHoverTip>
              );
            })}
          </div>

          <div className="pt-2 border-t-2 border-[#365B43]/50 space-y-2">
            <ScenerySectionHeader
              title="Hill Tip Shape"
              badge="Profile"
              accentColor="#2BB673"
            />
            <div className="grid grid-cols-4 gap-1.5">
              {tipShapes.map((f) => {
                const active = store.terrainBrushFalloff === f.id;
                return (
                  <SkeuoHoverTip
                    key={f.id}
                    title={f.tipTitle}
                    description={f.tipDesc}
                    placement="left"
                  >
                    <button
                      type="button"
                      onClick={() => store.setTerrainBrushFalloff(f.id)}
                      className={`w-full py-2 px-1 rounded-2xl border-[2.5px] flex flex-col items-center justify-center gap-1 transition-all ${
                        active
                          ? 'bg-[#F3C454] border-[#254230] text-[#171C18] shadow-[inset_0_1px_0_rgba(255,255,255,0.7)]'
                          : 'bg-[#E6F0E4] dark:bg-[#182C20] border-[#365B43] text-slate-800 dark:text-[#DCE8DF] hover:border-[#F3C454]'
                      }`}
                    >
                      <DrawnColorBrushTipIcon shape={f.id} size={36} />
                      <span className="text-[11px] font-black leading-none">{f.label}</span>
                      <span
                        className={`text-[9px] font-bold leading-none ${
                          active ? 'text-[#254230]' : 'text-[#3C5C47] dark:text-[#9CB0A3]'
                        }`}
                      >
                        {f.caption}
                      </span>
                    </button>
                  </SkeuoHoverTip>
                );
              })}
            </div>
          </div>

          <div className="pt-2 border-t-2 border-[#365B43]/50 space-y-2">
            <label className="block space-y-0.5">
              <div className="flex justify-between text-[11px] font-extrabold text-slate-800 dark:text-[#EFE9DB]">
                <span>Brush Size</span>
                <span className="tabular-nums text-[#3C5C47] dark:text-[#F3C454]">
                  {brushRadius.toFixed(0)}m
                </span>
              </div>
              <input
                type="range"
                min={2}
                max={36}
                step={0.5}
                value={brushRadius}
                onChange={(e) => setBrushRadius(Number(e.target.value))}
                className="w-full accent-[#F3C454]"
              />
            </label>
            <label className="block space-y-0.5">
              <div className="flex justify-between text-[11px] font-extrabold text-slate-800 dark:text-[#EFE9DB]">
                <span>Sculpt Strength</span>
                <span className="tabular-nums text-[#3C5C47] dark:text-[#F3C454]">
                  {Math.round(store.terrainBrushStrength * 100)}%
                </span>
              </div>
              <input
                type="range"
                min={0.15}
                max={1.5}
                step={0.05}
                value={store.terrainBrushStrength}
                onChange={(e) => store.setTerrainBrushStrength(Number(e.target.value))}
                className="w-full accent-[#F3C454]"
              />
            </label>
          </div>

          <div className="pt-2 border-t-2 border-[#365B43]/50">
            <SkeuoHoverTip
              title="Weather All Mountains (Pure Sculpt)"
              description="Simulates thousands of years of **RAIN** and **ROCKFALL** across every mountain at once — carving natural stream gullies down cliffs and piling talus slopes without altering your painted textures!"
              placement="left"
            >
              <button
                type="button"
                onClick={() => store.erodeAllMountains(0.95)}
                className={`w-full p-2.5 rounded-2xl flex items-center gap-2.5 text-left ${EMBOSSED_TAB_BASE} ${EMBOSSED_TAB_GREEN}`}
              >
                <DrawnSculptBrushIcon kind="weatherAll" size={38} className="shrink-0" />
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-display font-black uppercase tracking-wide leading-tight">
                    Weather All Mountains
                  </div>
                  <div className="text-[10px] font-bold text-emerald-100 leading-snug mt-0.5">
                    Carves natural rain gullies &amp; slopes on all peaks (pure geometry)!
                  </div>
                </div>
              </button>
            </SkeuoHoverTip>
          </div>
        </div>
      ) : terrainModeTab === 'texture' ? (
        /* TAB 2: PAINT TEXTURE */
        <div className="space-y-3">
          <div className="p-3 rounded-2xl bg-[#D1E2CE] dark:bg-[#0F1C14] border-2 border-[#365B43] space-y-3">
            <ScenerySectionHeader
              title="Surface Materials"
              badge="10 Materials"
              accentColor="#2BB673"
              rightSlot={
                <button
                  type="button"
                  data-testid="texture-brush-eraseTexture"
                  onClick={() => {
                    setTool('terrain');
                    setBrush('eraseTexture');
                  }}
                  title="Rub away painted materials to reveal base ground"
                  className={`px-2 py-1 rounded-lg border-2 inline-flex items-center gap-1 text-[10px] font-display font-black uppercase tracking-wide transition-all ${
                    activeTool === 'terrain' && brush === 'eraseTexture'
                      ? 'bg-[#C95E5E] border-[#5E1B1B] text-white shadow-sm'
                      : 'bg-[#E6F0E4] dark:bg-[#182C20] border-[#C95E5E]/70 text-[#8F2A2A] dark:text-[#FCA5A5] hover:bg-[#C95E5E]/15'
                  }`}
                >
                  <Eraser size={11} />
                  <span>Erase</span>
                </button>
              }
            />

            {(() => {
              const moistureTintOn = pal.atmosphereMoistureTint !== false;
              return (
                <>
                  <SkeuoHoverTip
                    title="Atmosphere Moisture Tint"
                    description="Blends live glade humidity, cool mossy shade, warm sunlight, and damp hollow sheen directly across your painted ground surfaces."
                    tip="Turn off anytime to inspect pure, untinted surface paint."
                    placement="left"
                  >
                    <button
                      type="button"
                      data-testid="atmosphere-moisture-tint-toggle"
                      aria-pressed={moistureTintOn}
                      onClick={() =>
                        patchTexturePalette(
                          moistureTintOn
                            ? 'disable atmosphere moisture tint'
                            : 'enable atmosphere moisture tint',
                          (cur) => ({ ...cur, atmosphereMoistureTint: !moistureTintOn }),
                          true
                        )
                      }
                      className={`w-full px-3 py-2 rounded-xl border-2 flex items-center justify-between gap-2 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F3C454] ${
                        moistureTintOn
                          ? 'bg-[#1D3B2B] border-[#2BB673] text-[#F6F2E7]'
                          : 'bg-[#E6F0E4] dark:bg-[#182C20] border-[#365B43] text-slate-800 dark:text-[#DCE8DF] hover:border-[#F3C454]'
                      }`}
                    >
                      <span className="flex items-center gap-2 min-w-0">
                        <Droplets
                          size={15}
                          className={moistureTintOn ? 'text-[#5EEAD4] shrink-0' : 'text-slate-500 dark:text-[#9CB0A3] shrink-0'}
                        />
                        <span className="text-[11px] font-display font-black tracking-wide whitespace-nowrap truncate">
                          Atmosphere Moisture Tint
                        </span>
                      </span>
                      <span
                        className={`text-[10.5px] font-extrabold uppercase tracking-wider whitespace-nowrap shrink-0 ${
                          moistureTintOn
                            ? 'text-[#6EE7B7]'
                            : 'text-slate-500 dark:text-[#9CB0A3]'
                        }`}
                      >
                        {moistureTintOn ? 'On' : 'Off'}
                      </span>
                    </button>
                  </SkeuoHoverTip>

                  <div className="grid grid-cols-2 gap-2">
                    {textureBrushes.map((t) => {
                      const active = activeTool === 'terrain' && brush === t.id;
                      const isTicked = Boolean(pal.tickedTextures[t.slotId]);
                      const thumbUrl = slotThumbs[t.slotId];
                      return (
                        <SkeuoHoverTip
                          key={t.id}
                          title={t.tipTitle}
                          description={t.tipDesc}
                          placement="left"
                        >
                          <div className="relative">
                            <button
                              type="button"
                              data-testid={`texture-brush-${t.id}`}
                              onClick={() => {
                                setTool('terrain');
                                setBrush(t.id);
                                selectSingleTickedTexture(t.slotId, true);
                              }}
                              className={`w-full p-2.5 pr-7 rounded-2xl border-[3px] flex items-center gap-2 text-left transition-all active:translate-y-[1px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F3C454] ${
                                active
                                  ? 'bg-[#F3C454] border-[#254230] text-[#171C18] shadow-[inset_0_2px_0_rgba(255,255,255,0.75),0_4px_0_rgba(10,20,14,0.45)]'
                                  : isTicked
                                  ? 'bg-[#E6F0E4] dark:bg-[#1E2E22] border-[#FF8C24] text-slate-900 dark:text-[#F7F3E9] shadow-[inset_0_1px_0_rgba(255,255,255,0.18),0_3px_0_rgba(10,20,14,0.35)]'
                                  : 'bg-[#E6F0E4] dark:bg-[#182C20] border-[#365B43] text-slate-900 dark:text-[#F7F3E9] hover:border-[#F3C454] shadow-[inset_0_1px_0_rgba(255,255,255,0.18),0_3px_0_rgba(10,20,14,0.35)]'
                              }`}
                            >
                              {thumbUrl ? (
                                <span className="relative w-10 h-10 rounded-xl shrink-0 overflow-hidden border border-black/30 bg-[#2A1C11] shadow-[inset_0_1px_0_rgba(255,255,255,0.28)]">
                                  <img
                                    src={thumbUrl}
                                    alt=""
                                    aria-hidden="true"
                                    className="w-full h-full object-cover block"
                                  />
                                  {moistureTintOn && (
                                    <span
                                      aria-hidden="true"
                                      className="absolute inset-0 pointer-events-none bg-gradient-to-br from-[#FDE68A]/20 via-transparent to-[#1B4332]/36 mix-blend-soft-light"
                                    />
                                  )}
                                </span>
                              ) : (
                                <DrawnTextureBrushIcon texture={t.texKind} size={40} className="shrink-0" />
                              )}
                              <div className="min-w-0">
                                <div className="text-xs font-display font-black uppercase tracking-wide leading-tight">
                                  {t.label}
                                </div>
                                <div
                                  className={`text-[10px] font-extrabold leading-tight mt-0.5 truncate ${
                                    active ? 'text-[#254230]' : 'text-[#3C5C47] dark:text-[#9CB0A3]'
                                  }`}
                                >
                                  {t.subtitle}
                                </div>
                              </div>
                            </button>

                      <button
                        type="button"
                        data-testid={`texture-tick-${t.slotId}`}
                        onClick={(e) => {
                          e.stopPropagation();
                          selectSingleTickedTexture(t.slotId);
                        }}
                        title={`Tick ${t.label} (only 1 texture can be ticked at a time; paints without overwriting other textures)`}
                        aria-label={`Tick ${t.label}`}
                        className={`absolute top-1.5 right-1.5 w-5 h-5 rounded-md border-2 flex items-center justify-center text-[11px] font-black transition-all ${
                          isTicked
                            ? 'bg-[#FF8C24] border-[#2A1402] text-[#17110B] shadow-xs scale-105'
                            : 'bg-[#122117]/80 border-[#4A6B57] text-transparent hover:border-[#FF8C24]'
                        }`}
                      >
                        ✓
                      </button>
                    </div>
                  </SkeuoHoverTip>
                );
              })}
            </div>
                </>
              );
            })()}

            <div className="pt-2 border-t-2 border-[#365B43]/50 space-y-2.5">
              <label className="block space-y-0.5">
                <div className="flex justify-between text-[11px] font-extrabold text-slate-800 dark:text-[#EFE9DB]">
                  <span>Paint Brush Size</span>
                  <span className="tabular-nums text-[#3C5C47] dark:text-[#F3C454]">
                    {brushRadius.toFixed(0)}m
                  </span>
                </div>
                <input
                  type="range"
                  min={2}
                  max={36}
                  step={0.5}
                  value={brushRadius}
                  onChange={(e) => setBrushRadius(Number(e.target.value))}
                  className="w-full accent-[#F3C454]"
                />
              </label>
              <label className="block space-y-0.5">
                <div className="flex justify-between text-[11px] font-extrabold text-slate-800 dark:text-[#EFE9DB]">
                  <span>Paint Opacity / Strength</span>
                  <span className="tabular-nums text-[#3C5C47] dark:text-[#F3C454]">
                    {Math.round(store.terrainBrushStrength * 100)}%
                  </span>
                </div>
                <input
                  type="range"
                  min={0.15}
                  max={1.5}
                  step={0.05}
                  value={store.terrainBrushStrength}
                  onChange={(e) => store.setTerrainBrushStrength(Number(e.target.value))}
                  className="w-full accent-[#F3C454]"
                />
              </label>

              <div className="pt-2 border-t border-[#365B43]/40 space-y-2">
                <button
                  type="button"
                  onClick={() => setEdgeStyleOpen((v) => !v)}
                  aria-expanded={edgeStyleOpen}
                  className="w-full flex items-center justify-between gap-2 py-1 text-left"
                >
                  <span className="flex items-center gap-1.5 text-[11px] font-display font-black uppercase tracking-wide text-slate-900 dark:text-[#F6F2E7]">
                    {edgeStyleOpen ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
                    <span>Stroke Edge Style</span>
                  </span>
                  <span className="px-2 py-0.5 rounded-md bg-[#2BB673]/15 text-[10px] font-extrabold uppercase text-[#1D8A52] dark:text-[#86EFAC]">
                    {brushEdgeOptions.find((o) => o.id === pal.brushEdgeStyle)?.label ?? 'AUTO'}
                  </span>
                </button>
                {edgeStyleOpen && (
                  <div className="space-y-2 pt-1">
                    <div className="grid grid-cols-3 gap-1.5">
                      {brushEdgeOptions.map((opt) => {
                        const activeEdge = pal.brushEdgeStyle === opt.id;
                        return (
                          <SkeuoHoverTip
                            key={opt.id}
                            title={`${opt.label} Brush Edge`}
                            description={opt.tip}
                            placement="left"
                          >
                            <button
                              type="button"
                              onClick={() =>
                                patchTexturePalette(
                                  `set brush edge style ${opt.id}`,
                                  (cur) => ({ ...cur, brushEdgeStyle: opt.id }),
                                  true
                                )
                              }
                              className={`w-full py-1.5 px-1.5 rounded-xl border-2 flex flex-col items-center gap-1 text-[10px] font-black uppercase tracking-wide transition-all ${
                                activeEdge
                                  ? 'bg-[#F3C454] border-[#254230] text-[#171C18]'
                                  : 'bg-[#E6F0E4] dark:bg-[#182C20] border-[#365B43] text-slate-800 dark:text-[#DCE8DF] hover:border-[#F3C454]'
                              }`}
                            >
                              <DrawnBrushEdgeIcon styleId={opt.id} size={24} />
                              <span>{opt.label}</span>
                            </button>
                          </SkeuoHoverTip>
                        );
                      })}
                    </div>

                    <label className="block space-y-0.5">
                      <div className="flex justify-between text-[11px] font-extrabold text-slate-800 dark:text-[#EFE9DB]">
                        <span>Edge Roughness</span>
                        <span className="tabular-nums text-[#3C5C47] dark:text-[#F3C454]">
                          {Math.round(pal.brushEdgeNoise * 100)}%
                        </span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={1}
                        step={0.05}
                        value={pal.brushEdgeNoise}
                        onChange={(e) =>
                          patchTexturePalette('adjust brush edge noise', (cur) => ({
                            ...cur,
                            brushEdgeNoise: Number(e.target.value),
                          }))
                        }
                        className="w-full accent-[#2BB673]"
                      />
                    </label>

                    <label className="block space-y-0.5">
                      <div className="flex justify-between text-[11px] font-extrabold text-slate-800 dark:text-[#EFE9DB]">
                        <span>Edge Feather</span>
                        <span className="tabular-nums text-[#3C5C47] dark:text-[#F3C454]">
                          {Math.round(pal.brushEdgeSpread * 100)}%
                        </span>
                      </div>
                      <input
                        type="range"
                        min={0.1}
                        max={1}
                        step={0.05}
                        value={pal.brushEdgeSpread}
                        onChange={(e) =>
                          patchTexturePalette('adjust brush edge spread', (cur) => ({
                            ...cur,
                            brushEdgeSpread: Number(e.target.value),
                          }))
                        }
                        className="w-full accent-[#2BB673]"
                      />
                    </label>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Collapsible Advanced: Adjust Isolated Painted Area */}
          {(() => {
            const isIsolateActive =
              highlightedCellCount > 0 ||
              (activeTool === 'terrain' && brush === 'selectTexture');
            const isPanelExpanded = highlightToolsOpen || isIsolateActive;
            return (
              <div className="rounded-2xl bg-[#D1E2CE] dark:bg-[#0F1C14] border-2 border-[#365B43] overflow-hidden">
                <button
                  type="button"
                  onClick={() => setHighlightToolsOpen((v) => !v)}
                  aria-expanded={isPanelExpanded}
                  className="w-full px-3 py-2.5 flex items-center justify-between gap-2 text-left hover:bg-black/5 dark:hover:bg-white/5 transition-colors"
                >
                  <span className="flex items-center gap-1.5 min-w-0">
                    {isPanelExpanded ? (
                      <ChevronDown size={14} className="text-[#3C5C47] dark:text-[#9CB0A3] shrink-0" />
                    ) : (
                      <ChevronRight size={14} className="text-[#3C5C47] dark:text-[#9CB0A3] shrink-0" />
                    )}
                    <span className="text-[11.5px] font-display font-black uppercase tracking-[0.06em] text-slate-900 dark:text-[#EFE9DB] truncate">
                      Raise / Blend Painted Area
                    </span>
                    {isIsolateActive && (
                      <span
                        className="w-2 h-2 rounded-full bg-[#F97316] shrink-0"
                        title="Active for isolated area"
                      />
                    )}
                  </span>
                  <span className="text-[9.5px] font-bold uppercase text-[#3C5C47] dark:text-[#9CB0A3] shrink-0">
                    {highlightedCellCount > 0 ? `${highlightedCellCount} Active` : 'Controls'}
                  </span>
                </button>

                {isPanelExpanded && (
                  <div className="px-3 pb-3 pt-2 space-y-2.5 border-t border-[#365B43]/30">
                    {highlightedCellCount > 0 && (
                      <div className="flex items-center justify-between gap-2">
                        <span className="flex items-center gap-1.5 text-[10px] font-bold text-[#3C5C47] dark:text-[#9CB0A3]">
                          <span className="w-2 h-2 rounded-full bg-[#F97316] shrink-0" />
                          <span>{highlightedCellCount} isolated cells active</span>
                        </span>
                        <button
                          type="button"
                          onClick={handleClearOrangeHighlight}
                          className="py-1 px-2 rounded-lg border border-[#365B43]/60 bg-[#E6F0E4] dark:bg-[#1B2F23] hover:bg-[#d5e5d2] dark:hover:bg-[#243d2e] text-slate-800 dark:text-[#EFE9DB] text-[10px] font-bold transition-colors"
                          title="Clear the isolated area and return sliders to normal"
                        >
                          Clear
                        </button>
                      </div>
                    )}

                    <label className="block space-y-0.5">
                      <div className="flex justify-between text-[11px] font-extrabold text-slate-800 dark:text-[#EFE9DB]">
                        <span>Painted Area Altitude</span>
                        <span className="tabular-nums text-[#3C5C47] dark:text-[#9AD4B4]">
                          {pal.selectedElevationOffset > 0 ? '+' : ''}
                          {pal.selectedElevationOffset.toFixed(2)}m
                        </span>
                      </div>
                      <input
                        type="range"
                        min={-elevationLimit}
                        max={elevationLimit}
                        step={0.1}
                        value={Math.max(-elevationLimit, Math.min(elevationLimit, pal.selectedElevationOffset))}
                        onChange={(e) =>
                          handleElevationSliderChange({
                            selectedElevationOffset: Number(e.target.value),
                          })
                        }
                        onPointerUp={() =>
                          handleElevationSliderChange(
                            { selectedElevationOffset: pal.selectedElevationOffset },
                            true
                          )
                        }
                        className="w-full accent-[#2BB673]"
                      />
                    </label>

                    <label className="block space-y-0.5">
                      <div className="flex justify-between text-[11px] font-extrabold text-slate-800 dark:text-[#EFE9DB]">
                        <span>Texture Top Elevation</span>
                        <span className="tabular-nums text-[#3C5C47] dark:text-[#9AD4B4]">
                          {pal.selectedTopElevationOffset > 0 ? '+' : ''}
                          {pal.selectedTopElevationOffset.toFixed(2)}m
                        </span>
                      </div>
                      <input
                        type="range"
                        data-testid="texture-top-elevation-slider"
                        min={-elevationLimit}
                        max={elevationLimit}
                        step={0.1}
                        value={Math.max(-elevationLimit, Math.min(elevationLimit, pal.selectedTopElevationOffset))}
                        onChange={(e) =>
                          handleElevationSliderChange({
                            selectedTopElevationOffset: Number(e.target.value),
                          })
                        }
                        onPointerUp={() =>
                          handleElevationSliderChange(
                            { selectedTopElevationOffset: pal.selectedTopElevationOffset },
                            true
                          )
                        }
                        className="w-full accent-[#2BB673]"
                      />
                    </label>

                    <label className="block space-y-0.5">
                      <div className="flex justify-between text-[11px] font-extrabold text-slate-800 dark:text-[#EFE9DB]">
                        <span>Texture Bottom Elevation</span>
                        <span className="tabular-nums text-[#3C5C47] dark:text-[#9AD4B4]">
                          {pal.selectedBottomElevationOffset > 0 ? '+' : ''}
                          {pal.selectedBottomElevationOffset.toFixed(2)}m
                        </span>
                      </div>
                      <input
                        type="range"
                        data-testid="texture-bottom-elevation-slider"
                        min={-elevationLimit}
                        max={elevationLimit}
                        step={0.1}
                        value={Math.max(-elevationLimit, Math.min(elevationLimit, pal.selectedBottomElevationOffset))}
                        onChange={(e) =>
                          handleElevationSliderChange({
                            selectedBottomElevationOffset: Number(e.target.value),
                          })
                        }
                        onPointerUp={() =>
                          handleElevationSliderChange(
                            { selectedBottomElevationOffset: pal.selectedBottomElevationOffset },
                            true
                          )
                        }
                        className="w-full accent-[#2BB673]"
                      />
                    </label>

                    <label className="block space-y-0.5">
                      <div className="flex justify-between text-[11px] font-extrabold text-slate-800 dark:text-[#EFE9DB]">
                        <span>Shape Smoothing &amp; Edge Blend</span>
                        <span className="tabular-nums text-[#3C5C47] dark:text-[#F3C454]">
                          {pal.selectedEdgeBlend <= 0.04
                            ? 'Original Shape'
                            : pal.selectedEdgeBlend >= 0.76
                            ? 'Smooth Curves'
                            : `${Math.round(pal.selectedEdgeBlend * 100)}%`}
                        </span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={1}
                        step={0.04}
                        value={pal.selectedEdgeBlend}
                        onChange={(e) =>
                          handleElevationSliderChange({
                            selectedEdgeBlend: Number(e.target.value),
                          })
                        }
                        onPointerUp={() =>
                          handleElevationSliderChange(
                            { selectedEdgeBlend: pal.selectedEdgeBlend },
                            true
                          )
                        }
                        className="w-full accent-[#2BB673]"
                      />
                    </label>

                    <label className="block space-y-0.5">
                      <div className="flex justify-between text-[11px] font-extrabold text-slate-800 dark:text-[#EFE9DB]">
                        <span>Neighbor &amp; Environment Guard</span>
                        <span className="tabular-nums text-[#3C5C47] dark:text-[#86EFAC]">
                          {Math.round(pal.selectedEnvironmentGuard * 100)}%
                        </span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={1}
                        step={0.05}
                        value={pal.selectedEnvironmentGuard}
                        onChange={(e) =>
                          handleElevationSliderChange({
                            selectedEnvironmentGuard: Number(e.target.value),
                          })
                        }
                        onPointerUp={() =>
                          handleElevationSliderChange(
                            { selectedEnvironmentGuard: pal.selectedEnvironmentGuard },
                            true
                          )
                        }
                        className="w-full accent-[#2BB673]"
                      />
                    </label>
                  </div>
                )}
              </div>
            );
          })()}

          <WorldTerrainMaterialControls
            activeSlot={activeSlot}
            activeTextureLabel={activeTextureEntry.label}
            pal={pal}
            dirtCfg={dirtCfg}
            grassCfg={grassCfg}
            patchDirtConfig={patchDirtConfig}
            patchTexturePalette={patchTexturePalette}
            onApplyGroundDirtPreset={applyGroundDirtPreset}
            patchGrassEdge={patchGrassEdge}
            onSelectGroundDirtSlot={() => {
              setTool('terrain');
              setBrush('paintDirt');
              selectSingleTickedTexture('dirt', true);
            }}
          />
        </div>
      ) : terrainModeTab === 'caves' ? (
        <WorldCavesDomainPanel {...ctx} embeddedBody />
      ) : terrainModeTab === 'geology' ? (
        <div className="p-3 rounded-2xl bg-[#D1E2CE] dark:bg-[#0F1C14] border-2 border-[#365B43]">
          <TerrainGeoloSection
            store={store}
            embedded
            activeTool={activeTool}
            setTool={setTool}
            brush={brush}
            setBrush={setBrush}
            setBrushRadius={setBrushRadius}
          />
        </div>
      ) : (
        <WorldTerrainRocksTab
          activeTool={activeTool}
          brush={brush}
          setTool={setTool}
          setBrush={setBrush}
          brushRadius={brushRadius}
          setBrushRadius={setBrushRadius}
          floraCfg={floraCfg}
          patchFloraSettings={patchFloraSettings}
          rockCount={terrain.scatter.filter((s) => s.kind === 'rock').length}
          mossLichenStrokeCount={terrain.mossLichenStrokes?.length ?? 0}
          onUndoMossLichenStroke={() => store.undoLastMossLichenStroke()}
          onClearMossLichenStrokes={() => store.clearMossLichenStrokes()}
        />
      )}
    </aside>
  );
};
