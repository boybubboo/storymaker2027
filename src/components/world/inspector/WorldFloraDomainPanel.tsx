import React, { useMemo, useState } from 'react';
import {
  Droplets,
  Eraser,
  Flower2,
  Package,
  Paintbrush,
  Pencil,
  Scissors,
  Search,
  Sparkles,
  Sprout,
  Trees,
  Wand2,
  Waves,
  X,
} from 'lucide-react';
import type {
  MushroomScatterBrushConfig,
  MushroomVarietyId,
  TerrainBrush,
} from '../../../types/maker';
import { BUSH_STARTER_RECIPES } from '../../../three/foliage/bushMakerBuilder';
import {
  FLOWER_STARTER_RECIPES,
  PLANT_STARTER_PRESETS,
} from '../../../three/foliage/plantMakerBuilder';
import {
  SURFACE_VINE_STYLES,
  resolveSurfaceVineBrushConfig,
} from '../../../three/foliage/surfaceVinesBuilder';
import {
  EXPANDED_FLORA_CATALOG,
  EXPANDED_FLORA_CATEGORIES,
  type ExpandedFloraCategory,
} from '../../../three/world/expandedFloraCatalog';
import {
  PINPOINT_MODE_MAX_RADIUS_M,
  brushRadiusToSliderPos,
  formatBrushRadiusLabel,
  sliderPosToBrushRadius,
} from '../../../three/world/sceneryStrokePreview';
import { WorldMossLichenSection } from './WorldMossLichenSection';
import {
  MUSHROOM_VARIETY_META,
  createDefaultMushroomScatterConfig,
  createDefaultTreeScatterConfig,
  getActiveFlowerVariantKeys,
  getActivePlantVariantKeys,
} from '../../../three/world/rockBuilder';
import {
  getDefaultEnabledTreeIds,
  getUnifiedPaintableTreeCatalog,
} from '../../../utils/vaults/defaultTreeStyles';
import { publishGuidanceFromControlEvent } from '../../../utils/storage/editorPrefs';
import { FieldLabel } from '../../ui/MakerUI';
import {
  DrawnFloraCategoryIcon,
  DrawnMushroomVarietyIcon,
  DrawnSceneryCategoryIcon,
  SceneryDomainHeader,
  ScenerySectionHeader,
  type FloraCategoryIconId,
} from '../SceneryDetailedIcons';
import type { WorldInspectorPanelContext } from './worldInspectorShared';

type FloraCategoryId =
  | 'trees'
  | 'flowers'
  | 'plants'
  | 'mushrooms'
  | 'moss'
  | 'vines'
  | 'roots'
  | 'custom';

const PLANT_PRESET_SWATCHES: Record<string, string> = {
  bananaClump: '#7BD453',
  elephantEar: '#2E8B57',
  wildflower: '#EC4899',
  swordAgave: '#5E9E8D',
  fairyLantern: '#60A5FA',
  toadstoolFern: '#E11D48',
  stemmedFern: '#4EA84C',
};

interface BrushSizeVariationControlsProps {
  label?: string;
  sizeValue: number;
  variationValue: number;
  accentClass?: string;
  onChangeSize: (nextSize: number) => void;
  onChangeVariation: (nextVariation: number) => void;
}

const BrushSizeVariationControls: React.FC<BrushSizeVariationControlsProps> = ({
  label = 'Size',
  sizeValue,
  variationValue,
  accentClass = 'accent-[#2BB673]',
  onChangeSize,
  onChangeVariation,
}) => {
  const varLabel =
    variationValue <= 0.05
      ? 'Same'
      : variationValue >= 0.85
      ? 'Random'
      : `${Math.round(variationValue * 100)}%`;

  return (
    <div className="space-y-1.5">
      <div className="flex items-center gap-2">
        <span className="text-[10px] font-semibold text-[#3C5C47] dark:text-[#9CB0A3] w-12 shrink-0 truncate">
          {label}
        </span>
        <input
          type="range"
          min={0.15}
          max={2.2}
          step={0.05}
          value={sizeValue}
          onChange={(e) => onChangeSize(Number(e.target.value))}
          className={`flex-1 h-1.5 ${accentClass} cursor-pointer`}
        />
        <span className="text-[10px] font-extrabold tabular-nums text-[#1D8A52] dark:text-[#F3C454] w-10 text-right shrink-0">
          {sizeValue.toFixed(2)}×
        </span>
      </div>

      <div className="flex items-center gap-2">
        <span className="text-[10px] font-semibold text-[#3C5C47] dark:text-[#9CB0A3] w-12 shrink-0 truncate">
          Same
        </span>
        <input
          type="range"
          min={0}
          max={1}
          step={0.05}
          value={variationValue}
          onChange={(e) => onChangeVariation(Number(e.target.value))}
          className="flex-1 h-1.5 accent-[#F3C454] cursor-pointer"
        />
        <span className="text-[10px] font-extrabold tabular-nums text-[#1D8A52] dark:text-[#F3C454] w-10 text-right shrink-0">
          {varLabel}
        </span>
      </div>
    </div>
  );
};

function categoryFromBrush(b: TerrainBrush): FloraCategoryId | null {
  switch (b) {
    case 'scatterTree':
    case 'eraseTrees':
      return 'trees';
    case 'scatterFlower':
      return 'flowers';
    case 'scatterPlant':
      return 'plants';
    case 'scatterMushroom':
      return 'mushrooms';
    case 'paintMossLichen':
    case 'eraseMossLichen':
      return 'moss';
    case 'paintVines':
      return 'vines';
    case 'paintRoots':
      return 'roots';
    case 'scatterCustom':
      return 'custom';
    default:
      return null;
  }
}

function paintBrushForCategory(cat: FloraCategoryId): TerrainBrush {
  switch (cat) {
    case 'trees':
      return 'scatterTree';
    case 'flowers':
      return 'scatterFlower';
    case 'plants':
      return 'scatterPlant';
    case 'mushrooms':
      return 'scatterMushroom';
    case 'moss':
      return 'paintMossLichen';
    case 'vines':
      return 'paintVines';
    case 'roots':
      return 'paintRoots';
    case 'custom':
      return 'scatterCustom';
  }
}

function eraseBrushForCategory(cat: FloraCategoryId): TerrainBrush {
  switch (cat) {
    case 'trees':
      return 'eraseTrees';
    case 'moss':
      return 'eraseMossLichen';
    case 'vines':
    case 'roots':
      return 'eraseVines';
    case 'flowers':
    case 'plants':
    case 'mushrooms':
    case 'custom':
      return 'eraseFlora';
  }
}

export const WorldFloraDomainPanel: React.FC<WorldInspectorPanelContext> = ({
  store,
  activeTool,
  setTool,
  brush,
  setBrush,
  brushRadius,
  setBrushRadius,
  activeScatterAssetId,
  setScatterAssetId,
  terrain,
  floraCfg,
  patchFloraSettings,
  asideScrollClass,
  controlHintBadge,
}) => {
  const [lastCategory, setLastCategory] = useState<FloraCategoryId>('trees');
  const [focusedTreeId, setFocusedTreeId] = useState<string>('base:oak');
  const [focusedFlowerKey, setFocusedFlowerKey] = useState<string>('flower:meadowBlossom');
  const [focusedPlantKey, setFocusedPlantKey] = useState<string>('flora:woodFern');
  const [plantSubCat, setPlantSubCat] = useState<'all' | ExpandedFloraCategory>('all');
  const [plantSearch, setPlantSearch] = useState<string>('');

  const derivedCategory = categoryFromBrush(brush);
  const activeCategory: FloraCategoryId = derivedCategory ?? lastCategory;

  const isEraseMode =
    brush === 'eraseTrees' ||
    brush === 'eraseFlora' ||
    brush === 'eraseVines' ||
    brush === 'eraseMossLichen';

  const savedFlowers = store.customAssets.filter(
    (a) => a.category === 'plant' && a.plantSubKind === 'flower'
  );
  const savedPlants = store.customAssets.filter(
    (a) => a.category === 'plant' && a.plantSubKind !== 'flower'
  );

  const treeCfg = floraCfg.trees ?? createDefaultTreeScatterConfig();
  const treeCatalog = useMemo(
    () => getUnifiedPaintableTreeCatalog(store.customAssets),
    [store.customAssets]
  );
  const enabledTreeIds = useMemo(
    () => getDefaultEnabledTreeIds(treeCfg),
    [treeCfg]
  );
  const enabledTreeIdSet = useMemo(() => new Set(enabledTreeIds), [enabledTreeIds]);

  const flowerCatalog = useMemo(
    () => [
      ...FLOWER_STARTER_RECIPES.map((f) => ({
        key: `flower:${f.id}`,
        label: f.name,
        swatch: f.primaryColor,
        group: 'Premade',
        assetId: undefined as string | undefined,
        hint: f.name,
      })),
      ...EXPANDED_FLORA_CATALOG.filter((f) => f.isFlower).map((f) => ({
        key: `flora:${f.id}`,
        label: f.label,
        swatch: f.swatch,
        group: f.groupLabel,
        assetId: undefined as string | undefined,
        hint: f.hint,
      })),
      ...savedFlowers.map((a) => ({
        key: `asset:${a.id}`,
        label: a.name,
        swatch: '#EC4899',
        group: 'Saved',
        assetId: a.id,
        hint: a.name,
      })),
    ],
    [savedFlowers]
  );

  const plantCatalog = useMemo(
    () => [
      ...EXPANDED_FLORA_CATALOG.map((f) => ({
        key: `flora:${f.id}`,
        label: f.label,
        swatch: f.swatch,
        group: f.groupLabel,
        category: f.category as ExpandedFloraCategory,
        hint: f.hint,
        assetId: undefined as string | undefined,
        subKind: (f.category === 'shrubs' ? 'bush' : 'plant') as 'plant' | 'bush',
        floating: Boolean(f.floating),
        submerged: Boolean(f.submerged),
      })),
      ...PLANT_STARTER_PRESETS.map((p) => ({
        key: `plant:${p.id}`,
        label: p.name,
        swatch: PLANT_PRESET_SWATCHES[p.id] ?? '#4EA84C',
        group: 'Starter',
        category: 'forest' as ExpandedFloraCategory,
        hint: p.name,
        assetId: undefined as string | undefined,
        subKind: 'plant' as 'plant' | 'bush',
        floating: false,
        submerged: false,
      })),
      ...BUSH_STARTER_RECIPES.map((b) => ({
        key: `bush:${b.id}`,
        label: b.name,
        swatch: b.leafColor,
        group: 'Bush',
        category: 'shrubs' as ExpandedFloraCategory,
        hint: b.name,
        assetId: undefined as string | undefined,
        subKind: 'bush' as 'plant' | 'bush',
        floating: false,
        submerged: false,
      })),
      ...savedPlants.map((a) => ({
        key: `asset:${a.id}`,
        label: a.name,
        swatch: '#22C55E',
        group: 'Saved',
        category: (a.plantSubKind === 'bush' ? 'shrubs' : 'forest') as ExpandedFloraCategory,
        hint: a.name,
        assetId: a.id,
        subKind: (a.plantSubKind === 'bush' ? 'bush' : 'plant') as 'plant' | 'bush',
        floating: false,
        submerged: false,
      })),
    ],
    [savedPlants]
  );

  const enabledFlowerKeys = useMemo(
    () => getActiveFlowerVariantKeys(floraCfg),
    [floraCfg]
  );
  const enabledFlowerSet = useMemo(() => new Set(enabledFlowerKeys), [enabledFlowerKeys]);

  const enabledPlantKeys = useMemo(
    () => getActivePlantVariantKeys(floraCfg),
    [floraCfg]
  );
  const enabledPlantSet = useMemo(() => new Set(enabledPlantKeys), [enabledPlantKeys]);

  const currentPlacementMode: 'brush' | 'dot' = (() => {
    if (activeCategory === 'trees') return floraCfg.treePlacementMode ?? 'brush';
    if (activeCategory === 'mushrooms') return floraCfg.mushrooms?.placementMode ?? 'dot';
    if (
      activeCategory === 'flowers' ||
      activeCategory === 'plants' ||
      activeCategory === 'custom'
    ) {
      return floraCfg.plantPlacementMode ?? 'brush';
    }
    return 'brush';
  })();

  const handleSelectCategory = (cat: FloraCategoryId) => {
    if (cat === 'custom' && store.customAssets.length === 0) {
      store.setShowingAssetVault(true);
      return;
    }
    setLastCategory(cat);
    setTool('terrain');
    setBrush(isEraseMode ? eraseBrushForCategory(cat) : paintBrushForCategory(cat));
  };

  const handleSelectMode = (mode: 'spray' | 'dot' | 'erase') => {
    setTool('terrain');
    if (mode === 'erase') {
      setLastCategory(activeCategory);
      setBrush(eraseBrushForCategory(activeCategory));
      return;
    }
    const targetBrush = paintBrushForCategory(activeCategory);
    setBrush(targetBrush);
    const placementVal: 'brush' | 'dot' = mode === 'dot' ? 'dot' : 'brush';
    if (activeCategory === 'trees') {
      patchFloraSettings((cur) => ({ ...cur, treePlacementMode: placementVal }));
    } else if (activeCategory === 'mushrooms') {
      patchFloraSettings((cur) => ({
        ...cur,
        mushrooms: {
          ...(cur.mushrooms ?? createDefaultMushroomScatterConfig()),
          placementMode: placementVal,
        },
      }));
    } else if (
      activeCategory === 'flowers' ||
      activeCategory === 'plants' ||
      activeCategory === 'custom'
    ) {
      patchFloraSettings((cur) => ({ ...cur, plantPlacementMode: placementVal }));
    }
  };

  const updateEnabledTreeIds = (nextIds: string[]) => {
    const clean = nextIds.length > 0 ? nextIds : ['base:oak'];
    const hasPine = clean.some((id) => {
      if (id === 'base:pine') return true;
      const entry = treeCatalog.find((t) => t.id === id);
      return entry?.scatterKind === 'pine';
    });
    const hasOak = clean.some((id) => {
      if (id === 'base:oak') return true;
      const entry = treeCatalog.find((t) => t.id === id);
      return entry?.scatterKind === 'oak';
    });
    const hasBirch = clean.some((id) => {
      if (id === 'base:birch') return true;
      const entry = treeCatalog.find((t) => t.id === id);
      return entry?.scatterKind === 'birch';
    });
    const hasOther = clean.some((id) => id.startsWith('other:'));

    patchFloraSettings((cur) => {
      const curTrees = cur.trees ?? createDefaultTreeScatterConfig();
      return {
        ...cur,
        trees: {
          ...curTrees,
          enabledTreeIds: clean,
          enabledSpecies: {
            pine: hasPine,
            oak: hasOak,
            birch: hasBirch,
            other: hasOther,
          },
          enabledOtherTrees: {
            willow: clean.includes('other:willow'),
            beech: clean.includes('other:beech'),
            linden: clean.includes('other:linden'),
            horseChestnut: clean.includes('other:horseChestnut'),
            plane: clean.includes('other:plane'),
          },
        },
      };
    });
  };

  const categoryMenuItems: Array<
    { id: FloraCategoryId; label: string; iconId: FloraCategoryIconId } | { id: 'logs'; label: string; iconId: FloraCategoryIconId }
  > = [
    { id: 'trees', label: 'Trees', iconId: 'trees' },
    { id: 'flowers', label: 'Flowers', iconId: 'flowers' },
    { id: 'plants', label: 'Plants', iconId: 'plants' },
    { id: 'mushrooms', label: 'Mushrooms', iconId: 'mushrooms' },
    { id: 'moss', label: 'Moss', iconId: 'moss' },
    { id: 'vines', label: 'Vines', iconId: 'vines' },
    { id: 'roots', label: 'Roots', iconId: 'roots' },
    { id: 'logs', label: 'Logs', iconId: 'logs' },
    { id: 'custom', label: 'Custom', iconId: 'custom' },
  ];

  return (
    <aside
      onPointerDownCapture={(e) => publishGuidanceFromControlEvent(e, controlHintBadge)}
      onFocusCapture={(e) => publishGuidanceFromControlEvent(e, controlHintBadge)}
      className={asideScrollClass}
    >
      <SceneryDomainHeader
        icon={<DrawnSceneryCategoryIcon category="flora" size={34} />}
        title="FLORA"
        subtitle="Trees, flowers, plants, moss & vines"
        accentColor="#2BB673"
      />

      {/* Compact Top Menu: Color Icon Category Grid + Spray / Dot / Erase + Radius */}
      <div className="space-y-2.5">
        <div className="grid grid-cols-3 gap-1.5">
          {categoryMenuItems.map((item) => {
            const isSelected =
              item.id !== 'logs' && activeTool === 'terrain' && activeCategory === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  if (item.id === 'logs') {
                    store.openTreeMaker(undefined, 'oak', {
                      startLogSlice: true,
                      preserveTab: true,
                    });
                    return;
                  }
                  handleSelectCategory(item.id);
                }}
                title={
                  item.id === 'logs'
                    ? 'Open Tree Maker in trunk-slicing mode to carve a fallen or hollow log'
                    : item.label
                }
                className={`py-1.5 px-1.5 rounded-xl text-[10px] font-display font-black uppercase tracking-tight border-2 flex flex-col items-center justify-center gap-1 transition-all ${
                  isSelected
                    ? 'bg-[#F3C454] border-[#254230] text-[#171C18] shadow-sm'
                    : item.id === 'logs'
                    ? 'bg-[#DEC37E]/18 border-[#DEC37E]/55 text-[#856A28] dark:text-[#DEC37E] hover:border-[#F3C454]'
                    : 'bg-[#E6F0E4] dark:bg-[#1B2F23] border-[#365B43]/80 text-slate-900 dark:text-[#EFE9DB] hover:border-[#F3C454]'
                }`}
              >
                <DrawnFloraCategoryIcon category={item.iconId} size={28} />
                <span className="truncate w-full text-center leading-none">{item.label}</span>
              </button>
            );
          })}
        </div>

        {/* 3-Way Brush Action Mode: Spray | Dot | Erase */}
        <div className="grid grid-cols-3 gap-1 p-0.5 rounded-xl bg-[#D1E2CE] dark:bg-[#0F1C14] border border-[#365B43]">
          <button
            type="button"
            onClick={() => handleSelectMode('spray')}
            className={`py-1.5 rounded-lg text-[11px] font-extrabold inline-flex items-center justify-center gap-1 whitespace-nowrap transition-colors ${
              !isEraseMode && currentPlacementMode === 'brush'
                ? 'bg-[#2BB673] text-[#0D1A12]'
                : 'text-[#3C5C47] dark:text-[#9CB0A3] hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <Paintbrush size={11} />
            <span>Spray</span>
          </button>
          <button
            type="button"
            onClick={() => handleSelectMode('dot')}
            className={`py-1.5 rounded-lg text-[11px] font-extrabold whitespace-nowrap transition-colors ${
              !isEraseMode && currentPlacementMode === 'dot'
                ? 'bg-[#F3C454] text-[#171C18]'
                : 'text-[#3C5C47] dark:text-[#9CB0A3] hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            Dot
          </button>
          <button
            type="button"
            onClick={() => handleSelectMode('erase')}
            className={`py-1.5 rounded-lg text-[11px] font-extrabold inline-flex items-center justify-center gap-1 whitespace-nowrap transition-colors ${
              isEraseMode
                ? 'bg-[#DC2626] text-white'
                : 'text-[#3C5C47] dark:text-[#9CB0A3] hover:text-red-500'
            }`}
          >
            <Eraser size={11} />
            <span>Erase</span>
          </button>
        </div>

        {/* Slim Universal Brush / Erase Radius Slider */}
        <label className="flex items-center gap-2 px-0.5">
          <span className="text-[10.5px] font-bold text-[#3C5C47] dark:text-[#9CB0A3] w-11 shrink-0">
            {isEraseMode ? 'Erase' : 'Radius'}
          </span>
          <input
            type="range"
            min={0}
            max={100}
            step={1}
            value={brushRadiusToSliderPos(brushRadius, 24)}
            onChange={(e) => setBrushRadius(sliderPosToBrushRadius(Number(e.target.value), 24))}
            className={`flex-1 h-1.5 cursor-pointer ${isEraseMode ? 'accent-red-500' : 'accent-[#2BB673]'}`}
            title="Slide all the way left (1 inch) to place one single plant dead-center per click"
          />
          <span
            className={`tabular-nums text-[10.5px] font-extrabold w-12 text-right shrink-0 ${
              brushRadius <= PINPOINT_MODE_MAX_RADIUS_M
                ? 'text-amber-600 dark:text-[#F3C454]'
                : 'text-slate-800 dark:text-[#EFE9DB]'
            }`}
          >
            {formatBrushRadiusLabel(brushRadius, true)}
          </span>
        </label>
      </div>

      {/* CUSTOM GLB */}
      {activeCategory === 'custom' && store.customAssets.length > 0 && (
        <div className="p-2.5 rounded-2xl bg-[#D1E2CE] dark:bg-[#0F1C14] border-2 border-[#365B43] space-y-2">
          <FieldLabel text="Custom Asset" />
          <select
            value={activeScatterAssetId}
            onChange={(e) => setScatterAssetId(e.target.value)}
            className="w-full px-2.5 py-1.5 rounded-xl bg-[#E6F0E4] dark:bg-[#1B2F23] border border-[#365B43] text-slate-900 dark:text-[#EFE9DB] text-xs font-bold focus:outline-none focus:border-[#F3C454]"
          >
            {store.customAssets.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name} ({a.category})
              </option>
            ))}
          </select>
          <BrushSizeVariationControls
            label="Size"
            sizeValue={floraCfg.customSizeScale ?? 0.75}
            variationValue={floraCfg.customSizeVariation ?? 0.35}
            onChangeSize={(val) =>
              patchFloraSettings((cur) => ({ ...cur, customSizeScale: val }))
            }
            onChangeVariation={(val) =>
              patchFloraSettings((cur) => ({ ...cur, customSizeVariation: val }))
            }
          />
        </div>
      )}

      {/* MOSS & LICHEN */}
      {activeCategory === 'moss' && (
        <WorldMossLichenSection
          activeTool={activeTool}
          brush={brush}
          setTool={setTool}
          setBrush={setBrush}
          floraCfg={floraCfg}
          patchFloraSettings={patchFloraSettings}
          strokeCount={terrain.mossLichenStrokes?.length ?? 0}
          onUndoLastStroke={() => store.undoLastMossLichenStroke()}
          onClearAllStrokes={() => store.clearMossLichenStrokes()}
        />
      )}

      {/* VINES & ROOTS */}
      {(activeCategory === 'vines' || activeCategory === 'roots') && (() => {
        const vineCfg = resolveSurfaceVineBrushConfig(floraCfg.surfaceVineBrush);
        const vineCount = terrain.surfaceVines?.length ?? 0;
        return (
          <div className="p-2.5 rounded-2xl bg-[#D1E2CE] dark:bg-[#0F1C14] border-2 border-[#365B43] space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 min-w-0">
                <FieldLabel text={activeCategory === 'roots' ? 'Roots' : 'Vines'} />
                <span className="text-[10px] font-bold text-[#3C5C47] dark:text-[#9CB0A3] tabular-nums">
                  · {vineCount}
                </span>
              </div>
              {vineCount > 0 && (
                <div className="flex items-center gap-1.5 text-[10px] font-bold">
                  <button
                    type="button"
                    onClick={() => store.undoLastSurfaceVineStroke()}
                    className="text-[#1D8A52] dark:text-[#F3C454] hover:underline"
                  >
                    Undo
                  </button>
                  <button
                    type="button"
                    onClick={() => store.clearSurfaceVines()}
                    className="text-rose-600 dark:text-rose-400 hover:underline"
                  >
                    Clear
                  </button>
                </div>
              )}
            </div>

            {activeCategory === 'vines' ? (
              <div className="grid grid-cols-2 gap-1">
                {SURFACE_VINE_STYLES.map((st) => {
                  const isActive = vineCfg.vineStyle === st.id;
                  return (
                    <button
                      key={st.id}
                      type="button"
                      title={st.hint}
                      onClick={() =>
                        patchFloraSettings((cur) => ({
                          ...cur,
                          surfaceVineBrush: {
                            ...resolveSurfaceVineBrushConfig(cur.surfaceVineBrush),
                            vineStyle: st.id,
                          },
                        }))
                      }
                      className={`py-1.5 px-2 rounded-lg text-[10.5px] font-extrabold border inline-flex items-center gap-1.5 min-w-0 transition-colors ${
                        isActive
                          ? 'bg-[#2BB673] border-[#2F503B] text-[#0D1A12]'
                          : 'bg-[#E6F0E4] dark:bg-[#1B2F23] border-[#365B43] text-slate-800 dark:text-[#CBE0D2] hover:border-[#F3C454]'
                      }`}
                    >
                      <span
                        className="w-2.5 h-2.5 rounded-full border border-black/25 shrink-0"
                        style={{
                          background: st.accent
                            ? `linear-gradient(135deg, ${st.swatch} 55%, ${st.accent} 100%)`
                            : st.swatch,
                        }}
                      />
                      <span className="truncate">{st.label}</span>
                    </button>
                  );
                })}
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-1.5">
                {(
                  [
                    { id: 'gnarledRoot', label: 'Gnarled Wood' },
                    { id: 'mossyRoot', label: 'Mossy Roots' },
                  ] as const
                ).map((st) => (
                  <button
                    key={st.id}
                    type="button"
                    onClick={() =>
                      patchFloraSettings((cur) => ({
                        ...cur,
                        surfaceVineBrush: {
                          ...resolveSurfaceVineBrushConfig(cur.surfaceVineBrush),
                          rootStyle: st.id,
                        },
                      }))
                    }
                    className={`py-1.5 px-2 rounded-lg text-[11px] font-extrabold border ${
                      vineCfg.rootStyle === st.id
                        ? 'bg-[#D99B26] border-[#2F503B] text-[#171C18]'
                        : 'bg-[#E6F0E4] dark:bg-[#1B2F23] border-[#365B43] text-slate-800 dark:text-[#CBE0D2]'
                    }`}
                  >
                    {st.label}
                  </button>
                ))}
              </div>
            )}

            <div className="space-y-2">
              <label className="block space-y-0.5">
                <div className="flex justify-between text-[10.5px] font-semibold">
                  <span>Thickness</span>
                  <span className="tabular-nums">{Math.round(vineCfg.thickness * 100)} cm</span>
                </div>
                <input
                  type="range"
                  min={0.04}
                  max={0.28}
                  step={0.01}
                  value={vineCfg.thickness}
                  onChange={(e) =>
                    patchFloraSettings((cur) => ({
                      ...cur,
                      surfaceVineBrush: {
                        ...resolveSurfaceVineBrushConfig(cur.surfaceVineBrush),
                        thickness: Number(e.target.value),
                      },
                    }))
                  }
                  className="w-full h-1.5 accent-[#2BB673]"
                />
              </label>
              {activeCategory === 'vines' && (
                <>
                  <label className="block space-y-0.5">
                    <div className="flex justify-between text-[10.5px] font-semibold">
                      <span>Leafiness</span>
                      <span className="tabular-nums">{Math.round(vineCfg.leafDensity * 100)}%</span>
                    </div>
                    <input
                      type="range"
                      min={0.3}
                      max={1.5}
                      step={0.05}
                      value={vineCfg.leafDensity}
                      onChange={(e) =>
                        patchFloraSettings((cur) => ({
                          ...cur,
                          surfaceVineBrush: {
                            ...resolveSurfaceVineBrushConfig(cur.surfaceVineBrush),
                            leafDensity: Number(e.target.value),
                          },
                        }))
                      }
                      className="w-full h-1.5 accent-[#2BB673]"
                    />
                  </label>
                  <label className="block space-y-0.5">
                    <div className="flex justify-between text-[10.5px] font-semibold">
                      <span>Hanging Drape</span>
                      <span className="tabular-nums">{vineCfg.hangLength.toFixed(1)}m</span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={3.2}
                      step={0.1}
                      value={vineCfg.hangLength}
                      onChange={(e) =>
                        patchFloraSettings((cur) => ({
                          ...cur,
                          surfaceVineBrush: {
                            ...resolveSurfaceVineBrushConfig(cur.surfaceVineBrush),
                            hangLength: Number(e.target.value),
                          },
                        }))
                      }
                      className="w-full h-1.5 accent-[#2BB673]"
                    />
                  </label>
                </>
              )}
            </div>
          </div>
        );
      })()}

      {/* UNIFIED TREES LIST */}
      {activeCategory === 'trees' && (() => {
        const focusedTree =
          treeCatalog.find((t) => t.id === focusedTreeId) ??
          treeCatalog.find((t) => enabledTreeIdSet.has(t.id)) ??
          treeCatalog[0];
        return (
          <div className="space-y-2.5">
            <div className="p-2.5 rounded-2xl bg-[#D1E2CE] dark:bg-[#0F1C14] border-2 border-[#365B43] space-y-2">
              <ScenerySectionHeader
                title="Tree Species"
                badge={`${enabledTreeIds.length} active`}
                accentColor="#2BB673"
                rightSlot={
                  <div className="flex items-center gap-1.5 text-[10px] font-bold">
                    <button
                      type="button"
                      onClick={() => updateEnabledTreeIds(treeCatalog.map((t) => t.id))}
                      className="text-[#1D8A52] dark:text-[#6EE7B7] hover:underline whitespace-nowrap"
                    >
                      All
                    </button>
                    <span aria-hidden="true" className="text-[#3C5C47]/50">·</span>
                    <button
                      type="button"
                      onClick={() => {
                        const solo = focusedTree?.id ?? enabledTreeIds[0] ?? 'base:oak';
                        updateEnabledTreeIds([solo]);
                      }}
                      className="text-[#1D8A52] dark:text-[#6EE7B7] hover:underline whitespace-nowrap"
                    >
                      Solo
                    </button>
                  </div>
                }
              />

              {/* Scrollable unified checkbox list matching Grass Mix style */}
              <div className="max-h-72 overflow-y-auto pr-0.5 space-y-1">
                {treeCatalog.map((tree) => {
                  const isChecked = enabledTreeIdSet.has(tree.id);
                  const isFocused = focusedTree?.id === tree.id;
                  return (
                    <div
                      key={tree.id}
                      title={tree.blurb}
                      onClick={() => {
                        setFocusedTreeId(tree.id);
                      }}
                      className={`px-2 py-1.5 rounded-xl border flex items-center justify-between gap-2 cursor-pointer transition-colors ${
                        isFocused
                          ? 'bg-white dark:bg-[#192231] border-emerald-400 ring-1 ring-emerald-400/50 shadow-sm'
                          : isChecked
                          ? 'bg-[#E6F0E4] dark:bg-[#171A23] border-emerald-400/45 hover:border-emerald-400/80'
                          : 'bg-[#E6F0E4]/55 dark:bg-[#171A23]/45 border-transparent opacity-75 hover:opacity-100 hover:border-slate-300/60 dark:hover:border-white/15'
                      }`}
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <input
                          type="checkbox"
                          checked={isChecked}
                          aria-label={`Include ${tree.label} in tree brush`}
                          onClick={(e) => e.stopPropagation()}
                          onChange={(e) => {
                            const checked = e.target.checked;
                            setFocusedTreeId(tree.id);
                            setTool('terrain');
                            setBrush('scatterTree');
                            const next = checked
                              ? Array.from(new Set([...enabledTreeIds, tree.id]))
                              : enabledTreeIds.filter((id) => id !== tree.id);
                            updateEnabledTreeIds(next.length > 0 ? next : [tree.id]);
                          }}
                          className="accent-[#2BB673] w-3.5 h-3.5 shrink-0 cursor-pointer"
                        />
                        <span
                          className="w-2.5 h-2.5 rounded-full border border-black/20 shrink-0"
                          style={{ backgroundColor: tree.swatchHex }}
                        />
                        <span className="text-[11px] font-bold leading-tight truncate text-slate-900 dark:text-[#EFE9DB]">
                          {tree.label}
                        </span>
                      </div>
                      <span className="text-[9.5px] font-semibold text-slate-500 dark:text-slate-400 shrink-0">
                        {tree.groupLabel}
                      </span>
                    </div>
                  );
                })}
              </div>

              {/* Universal Active Tree Dock + Edit in Treemaker link */}
              {focusedTree && (
                <div className="p-2 rounded-xl bg-white dark:bg-[#141923] border border-emerald-400/55 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span
                        className="w-2.5 h-2.5 rounded-full border border-black/20 shrink-0"
                        style={{ backgroundColor: focusedTree.swatchHex }}
                      />
                      <span className="text-[11px] font-extrabold truncate text-slate-900 dark:text-[#EFE9DB]">
                        {focusedTree.label}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        store.openTreeMaker(focusedTree.customAssetId, focusedTree.studioSpecies, {
                          preserveTab: true,
                        })
                      }
                      className="inline-flex items-center gap-1 text-[10px] font-extrabold text-[#1D8A52] dark:text-[#F3C454] hover:underline whitespace-nowrap shrink-0"
                      title={`Open ${focusedTree.label} in Treemaker`}
                    >
                      <Pencil size={10} />
                      <span>Edit in Treemaker</span>
                    </button>
                  </div>

                  <BrushSizeVariationControls
                    label="Size"
                    sizeValue={treeCfg.sizeScale ?? 0.8}
                    variationValue={treeCfg.sizeVariation ?? 0.45}
                    onChangeSize={(val) =>
                      patchFloraSettings((cur) => {
                        const curTrees = cur.trees ?? createDefaultTreeScatterConfig();
                        return { ...cur, trees: { ...curTrees, sizeScale: val } };
                      })
                    }
                    onChangeVariation={(val) =>
                      patchFloraSettings((cur) => {
                        const curTrees = cur.trees ?? createDefaultTreeScatterConfig();
                        return { ...cur, trees: { ...curTrees, sizeVariation: val } };
                      })
                    }
                  />
                </div>
              )}
            </div>

            {/* Compact Tree Brush Controls */}
            <div className="p-2.5 rounded-2xl bg-[#D1E2CE] dark:bg-[#0F1C14] border-2 border-[#365B43] space-y-2">
              <label className="block space-y-0.5">
                <div className="flex justify-between text-[10.5px] font-bold">
                  <span>Spacing</span>
                  <span className="tabular-nums text-[#1D8A52] dark:text-[#F3C454]">
                    {Math.round(treeCfg.density * 100)}%
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={treeCfg.density}
                  onChange={(e) =>
                    patchFloraSettings((cur) => {
                      const curTrees = cur.trees ?? createDefaultTreeScatterConfig();
                      return {
                        ...cur,
                        trees: { ...curTrees, density: Number(e.target.value) },
                      };
                    })
                  }
                  className="w-full h-1.5 accent-[#2BB673]"
                />
              </label>

              <label className="block space-y-0.5">
                <div className="flex justify-between text-[10.5px] font-bold">
                  <span>Variety</span>
                  <span className="tabular-nums text-[#1D8A52] dark:text-[#F3C454]">
                    {Math.round(treeCfg.randomness * 100)}%
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={treeCfg.randomness}
                  onChange={(e) =>
                    patchFloraSettings((cur) => {
                      const curTrees = cur.trees ?? createDefaultTreeScatterConfig();
                      return {
                        ...cur,
                        trees: { ...curTrees, randomness: Number(e.target.value) },
                      };
                    })
                  }
                  className="w-full h-1.5 accent-[#2BB673]"
                />
              </label>

              <label className="block space-y-0.5">
                <div className="flex justify-between text-[10.5px] font-bold">
                  <span>Trunk Gnarl</span>
                  <span className="tabular-nums text-[#1D8A52] dark:text-[#F3C454]">
                    {Math.round(treeCfg.gnarl * 100)}%
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={treeCfg.gnarl}
                  onChange={(e) =>
                    patchFloraSettings((cur) => {
                      const curTrees = cur.trees ?? createDefaultTreeScatterConfig();
                      return {
                        ...cur,
                        trees: { ...curTrees, gnarl: Number(e.target.value) },
                      };
                    })
                  }
                  className="w-full h-1.5 accent-[#2BB673]"
                />
              </label>
            </div>
          </div>
        );
      })()}

      {/* FLOWERS CLICKABLE LIST (matching Grass Mix style) */}
      {activeCategory === 'flowers' && (() => {
        const focusedFlower =
          flowerCatalog.find((f) => f.key === focusedFlowerKey) ??
          flowerCatalog.find((f) => enabledFlowerSet.has(f.key)) ??
          flowerCatalog[0];
        const updateFlowerKeys = (nextKeys: string[]) => {
          const clean = nextKeys.length > 0 ? nextKeys : [flowerCatalog[0]?.key ?? 'flower:meadowBlossom'];
          patchFloraSettings((cur) => ({
            ...cur,
            flowerEnabledKeys: clean,
            flowerPaintAll: clean.length >= flowerCatalog.length,
          }));
        };

        return (
          <div className="p-2.5 rounded-2xl bg-[#D1E2CE] dark:bg-[#0F1C14] border-2 border-[#365B43] space-y-2">
            <div className="flex items-center justify-between gap-2">
              <FieldLabel text={`Flowers (${enabledFlowerKeys.length})`} />
              <div className="flex items-center gap-1.5 text-[10px] font-bold">
                <button
                  type="button"
                  onClick={() => updateFlowerKeys(flowerCatalog.map((f) => f.key))}
                  className="text-[#DB2777] dark:text-[#F472B6] hover:underline whitespace-nowrap"
                >
                  All
                </button>
                <span aria-hidden="true" className="text-[#3C5C47]/50">·</span>
                <button
                  type="button"
                  onClick={() => {
                    const solo = focusedFlower?.key ?? enabledFlowerKeys[0] ?? 'flower:meadowBlossom';
                    updateFlowerKeys([solo]);
                  }}
                  className="text-[#DB2777] dark:text-[#F472B6] hover:underline whitespace-nowrap"
                >
                  Solo
                </button>
              </div>
            </div>

            <div className="max-h-72 overflow-y-auto pr-0.5 space-y-1">
              {flowerCatalog.map((fl) => {
                const isChecked = enabledFlowerSet.has(fl.key);
                const isFocused = focusedFlower?.key === fl.key;
                return (
                  <div
                    key={fl.key}
                    title={fl.hint}
                    onClick={() => setFocusedFlowerKey(fl.key)}
                    className={`px-2 py-1.5 rounded-xl border flex items-center justify-between gap-2 cursor-pointer transition-colors ${
                      isFocused
                        ? 'bg-white dark:bg-[#192231] border-pink-400 ring-1 ring-pink-400/50 shadow-sm'
                        : isChecked
                        ? 'bg-[#E6F0E4] dark:bg-[#171A23] border-pink-400/45 hover:border-pink-400/80'
                        : 'bg-[#E6F0E4]/55 dark:bg-[#171A23]/45 border-transparent opacity-75 hover:opacity-100 hover:border-slate-300/60 dark:hover:border-white/15'
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <input
                        type="checkbox"
                        checked={isChecked}
                        aria-label={`Include ${fl.label} in flower brush`}
                        onClick={(e) => e.stopPropagation()}
                        onChange={(e) => {
                          const checked = e.target.checked;
                          setFocusedFlowerKey(fl.key);
                          setTool('terrain');
                          setBrush('scatterFlower');
                          const next = checked
                            ? Array.from(new Set([...enabledFlowerKeys, fl.key]))
                            : enabledFlowerKeys.filter((k) => k !== fl.key);
                          updateFlowerKeys(next.length > 0 ? next : [fl.key]);
                        }}
                        className="accent-[#EC4899] w-3.5 h-3.5 shrink-0 cursor-pointer"
                      />
                      <span
                        className="w-2.5 h-2.5 rounded-full border border-black/20 shrink-0"
                        style={{ backgroundColor: fl.swatch }}
                      />
                      <span className="text-[11px] font-bold leading-tight truncate text-slate-900 dark:text-[#EFE9DB]">
                        {fl.label}
                      </span>
                    </div>
                    <span className="text-[9.5px] font-semibold text-slate-500 dark:text-slate-400 shrink-0">
                      {fl.group}
                    </span>
                  </div>
                );
              })}
            </div>

            {focusedFlower && (
              <div className="p-2 rounded-xl bg-white dark:bg-[#141923] border border-pink-400/55 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span
                      className="w-2.5 h-2.5 rounded-full border border-black/20 shrink-0"
                      style={{ backgroundColor: focusedFlower.swatch }}
                    />
                    <span className="text-[11px] font-extrabold truncate text-slate-900 dark:text-[#EFE9DB]">
                      {focusedFlower.label}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => store.openPlantMaker(focusedFlower.assetId, 'flower')}
                    className="inline-flex items-center gap-1 text-[10px] font-extrabold text-[#DB2777] dark:text-[#F472B6] hover:underline whitespace-nowrap shrink-0"
                  >
                    <Pencil size={10} />
                    <span>{focusedFlower.assetId ? 'Edit' : 'Flower Maker'}</span>
                  </button>
                </div>

                <BrushSizeVariationControls
                  label="Size"
                  sizeValue={floraCfg.flowerSizeScale ?? 0.62}
                  variationValue={floraCfg.flowerSizeVariation ?? 0.45}
                  accentClass="accent-[#EC4899]"
                  onChangeSize={(val) =>
                    patchFloraSettings((cur) => ({ ...cur, flowerSizeScale: val }))
                  }
                  onChangeVariation={(val) =>
                    patchFloraSettings((cur) => ({ ...cur, flowerSizeVariation: val }))
                  }
                />
              </div>
            )}
          </div>
        );
      })()}

      {/* PLANTS & BUSHES CLICKABLE LIST (matching Grass Mix style) */}
      {activeCategory === 'plants' && (() => {
        const searchTerm = plantSearch.trim().toLowerCase();
        const visiblePlants = plantCatalog.filter((p) => {
          if (plantSubCat !== 'all' && p.category !== plantSubCat) return false;
          if (!searchTerm) return true;
          return (
            p.label.toLowerCase().includes(searchTerm) ||
            p.group.toLowerCase().includes(searchTerm) ||
            p.hint.toLowerCase().includes(searchTerm)
          );
        });
        const focusedPlant =
          visiblePlants.find((p) => p.key === focusedPlantKey) ??
          plantCatalog.find((p) => p.key === focusedPlantKey) ??
          visiblePlants.find((p) => enabledPlantSet.has(p.key)) ??
          visiblePlants[0] ??
          plantCatalog[0];
        const updatePlantKeys = (nextKeys: string[]) => {
          const clean = nextKeys.length > 0 ? nextKeys : [visiblePlants[0]?.key ?? 'flora:woodFern'];
          patchFloraSettings((cur) => ({
            ...cur,
            plantEnabledKeys: clean,
            plantPaintAll: clean.length >= plantCatalog.length,
          }));
        };

        return (
          <div className="p-2.5 rounded-2xl bg-[#D1E2CE] dark:bg-[#0F1C14] border-2 border-[#365B43] space-y-2">
            <div className="flex items-center justify-between gap-2">
              <FieldLabel text={`Plants (${enabledPlantKeys.length})`} />
              <div className="flex items-center gap-1.5 text-[10px] font-bold">
                <button
                  type="button"
                  onClick={() => updatePlantKeys(visiblePlants.map((p) => p.key))}
                  className="text-[#1D8A52] dark:text-[#6EE7B7] hover:underline whitespace-nowrap"
                >
                  All
                </button>
                <span aria-hidden="true" className="text-[#3C5C47]/50">·</span>
                <button
                  type="button"
                  onClick={() => {
                    const solo = focusedPlant?.key ?? enabledPlantKeys[0] ?? 'flora:woodFern';
                    updatePlantKeys([solo]);
                  }}
                  className="text-[#1D8A52] dark:text-[#6EE7B7] hover:underline whitespace-nowrap"
                >
                  Solo
                </button>
              </div>
            </div>

            {/* Compact plant search */}
            <div className="relative">
              <Search
                size={12}
                className="absolute left-2.5 top-1/2 -translate-y-1/2 text-[#3C5C47] dark:text-[#8CA896] pointer-events-none"
              />
              <input
                type="text"
                value={plantSearch}
                onChange={(e) => setPlantSearch(e.target.value)}
                placeholder="Search plants..."
                aria-label="Search plants"
                className="w-full pl-7 pr-6 py-1.5 rounded-lg bg-[#E6F0E4] dark:bg-[#1B2F23] border border-[#365B43]/70 text-[11px] font-semibold text-slate-900 dark:text-[#EFE9DB] placeholder:text-[#4F6E5A] dark:placeholder:text-[#7E9887] focus:outline-none focus:border-[#F3C454]"
              />
              {plantSearch && (
                <button
                  type="button"
                  onClick={() => setPlantSearch('')}
                  aria-label="Clear plant search"
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-[#3C5C47] dark:text-[#9CB0A3] hover:text-slate-900 dark:hover:text-white"
                >
                  <X size={12} />
                </button>
              )}
            </div>

            {/* Compact botanical sub-category filter */}
            <div className="grid grid-cols-4 gap-1">
              <button
                type="button"
                onClick={() => setPlantSubCat('all')}
                className={`py-1 px-1 rounded-lg text-[9.5px] font-extrabold border truncate transition-colors ${
                  plantSubCat === 'all'
                    ? 'bg-[#2BB673] border-[#2F503B] text-[#0D1A12]'
                    : 'bg-[#E6F0E4] dark:bg-[#1B2F23] border-[#365B43]/70 text-[#3C5C47] dark:text-[#CBE0D2] hover:border-[#F3C454]'
                }`}
              >
                All ({plantCatalog.length})
              </button>
              {EXPANDED_FLORA_CATEGORIES.map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setPlantSubCat(cat.id)}
                  className={`py-1 px-1 rounded-lg text-[9.5px] font-extrabold border truncate transition-colors ${
                    plantSubCat === cat.id
                      ? 'bg-[#2BB673] border-[#2F503B] text-[#0D1A12]'
                      : 'bg-[#E6F0E4] dark:bg-[#1B2F23] border-[#365B43]/70 text-[#3C5C47] dark:text-[#CBE0D2] hover:border-[#F3C454]'
                  }`}
                >
                  {cat.label}
                </button>
              ))}
            </div>

            <div className="max-h-72 overflow-y-auto pr-0.5 space-y-1">
              {visiblePlants.length === 0 ? (
                <div className="py-4 px-2 text-center text-[11px] font-semibold text-[#3C5C47] dark:text-[#9CB0A3]">
                  No plants match.{' '}
                  <button
                    type="button"
                    onClick={() => {
                      setPlantSearch('');
                      setPlantSubCat('all');
                    }}
                    className="text-[#1D8A52] dark:text-[#6EE7B7] font-bold hover:underline"
                  >
                    Clear
                  </button>
                </div>
              ) : (
                visiblePlants.map((pl) => {
                  const isChecked = enabledPlantSet.has(pl.key);
                  const isFocused = focusedPlant?.key === pl.key;
                  return (
                    <div
                      key={pl.key}
                      title={pl.hint}
                      onClick={() => setFocusedPlantKey(pl.key)}
                      className={`px-2 py-1.5 rounded-xl border flex items-center justify-between gap-2 cursor-pointer transition-colors ${
                        isFocused
                          ? 'bg-white dark:bg-[#192231] border-emerald-400 ring-1 ring-emerald-400/50 shadow-sm'
                          : isChecked
                          ? 'bg-[#E6F0E4] dark:bg-[#171A23] border-emerald-400/45 hover:border-emerald-400/80'
                          : 'bg-[#E6F0E4]/55 dark:bg-[#171A23]/45 border-transparent opacity-75 hover:opacity-100 hover:border-slate-300/60 dark:hover:border-white/15'
                      }`}
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <input
                          type="checkbox"
                          checked={isChecked}
                          aria-label={`Include ${pl.label} in plant brush`}
                          onClick={(e) => e.stopPropagation()}
                          onChange={(e) => {
                            const checked = e.target.checked;
                            setFocusedPlantKey(pl.key);
                            setTool('terrain');
                            setBrush('scatterPlant');
                            const next = checked
                              ? Array.from(new Set([...enabledPlantKeys, pl.key]))
                              : enabledPlantKeys.filter((k) => k !== pl.key);
                            updatePlantKeys(next.length > 0 ? next : [pl.key]);
                          }}
                          className="accent-[#2BB673] w-3.5 h-3.5 shrink-0 cursor-pointer"
                        />
                        <span
                          className="w-2.5 h-2.5 rounded-full border border-black/20 shrink-0"
                          style={{ backgroundColor: pl.swatch }}
                        />
                        <span className="text-[11px] font-bold leading-tight truncate text-slate-900 dark:text-[#EFE9DB]">
                          {pl.label}
                        </span>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        {pl.floating && (
                          <span title="Floats on water surface" className="text-sky-600 dark:text-sky-400">
                            <Waves size={11} />
                          </span>
                        )}
                        {pl.submerged && (
                          <span title="Submerged underwater plant" className="text-cyan-600 dark:text-cyan-400">
                            <Droplets size={11} />
                          </span>
                        )}
                        <span className="text-[9.5px] font-semibold text-slate-500 dark:text-slate-400">
                          {pl.group}
                        </span>
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            {focusedPlant && (
              <div className="p-2 rounded-xl bg-white dark:bg-[#141923] border border-emerald-400/55 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span
                      className="w-2.5 h-2.5 rounded-full border border-black/20 shrink-0"
                      style={{ backgroundColor: focusedPlant.swatch }}
                    />
                    <span className="text-[11px] font-extrabold truncate text-slate-900 dark:text-[#EFE9DB]">
                      {focusedPlant.label}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0 text-[10px] font-extrabold text-[#1D8A52] dark:text-[#6EE7B7]">
                    <button
                      type="button"
                      onClick={() =>
                        store.openPlantMaker(focusedPlant.assetId, focusedPlant.subKind)
                      }
                      className="inline-flex items-center gap-1 hover:underline whitespace-nowrap"
                    >
                      <Pencil size={10} />
                      <span>{focusedPlant.assetId ? 'Edit' : 'Plant Maker'}</span>
                    </button>
                    {!focusedPlant.assetId && (
                      <>
                        <span aria-hidden="true" className="text-slate-400">·</span>
                        <button
                          type="button"
                          onClick={() => store.openPlantMaker(undefined, 'bush')}
                          className="hover:underline whitespace-nowrap"
                        >
                          Bush
                        </button>
                      </>
                    )}
                  </div>
                </div>

                <BrushSizeVariationControls
                  label="Size"
                  sizeValue={floraCfg.plantSizeScale ?? 0.62}
                  variationValue={floraCfg.plantSizeVariation ?? 0.45}
                  onChangeSize={(val) =>
                    patchFloraSettings((cur) => ({ ...cur, plantSizeScale: val }))
                  }
                  onChangeVariation={(val) =>
                    patchFloraSettings((cur) => ({ ...cur, plantSizeVariation: val }))
                  }
                />
              </div>
            )}
          </div>
        );
      })()}

      {/* MUSHROOMS SUB-CONTROLS */}
      {activeCategory === 'mushrooms' && (() => {
        const mushCfg = floraCfg.mushrooms ?? createDefaultMushroomScatterConfig();
        const enabledVars = MUSHROOM_VARIETY_META.filter((m) =>
          Boolean(mushCfg.enabledVarieties?.[m.id])
        );
        const mushCount = terrain.scatter.filter((s) => s.kind === 'mushroom').length;
        const patchMush = (updater: (cur: MushroomScatterBrushConfig) => MushroomScatterBrushConfig) => {
          setTool('terrain');
          setBrush('scatterMushroom');
          patchFloraSettings((cur) => ({
            ...cur,
            mushrooms: updater(cur.mushrooms ?? createDefaultMushroomScatterConfig()),
          }));
        };
        const mushSizeMid = Math.max(
          0.15,
          Math.min(2.2, (mushCfg.minSize + mushCfg.maxSize) * 0.5)
        );
        return (
          <div className="p-2.5 rounded-2xl bg-[#D1E2CE] dark:bg-[#0F1C14] border-2 border-[#365B43] space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 min-w-0">
                <FieldLabel text={`Mushrooms (${enabledVars.length})`} />
                <span className="text-[10px] font-bold tabular-nums text-[#3C5C47] dark:text-[#9CB0A3]">
                  · {mushCount}
                </span>
              </div>
              <div className="flex items-center gap-1.5 text-[10px] font-bold">
                <button
                  type="button"
                  onClick={() =>
                    patchMush((c) => ({
                      ...c,
                      enabledVarieties: {
                        portobello: true,
                        flyAgaric: true,
                        morel: true,
                        chanterelle: true,
                        amethyst: true,
                        blueFairy: true,
                      },
                    }))
                  }
                  className="text-[#1D8A52] dark:text-[#6EE7B7] hover:underline"
                >
                  All
                </button>
                <span aria-hidden="true" className="text-[#3C5C47]/50">·</span>
                <button
                  type="button"
                  onClick={() => {
                    const solo: MushroomVarietyId = enabledVars[0]?.id ?? 'portobello';
                    patchMush((c) => ({
                      ...c,
                      enabledVarieties: {
                        portobello: solo === 'portobello',
                        flyAgaric: solo === 'flyAgaric',
                        morel: solo === 'morel',
                        chanterelle: solo === 'chanterelle',
                        amethyst: solo === 'amethyst',
                        blueFairy: solo === 'blueFairy',
                      },
                    }));
                  }}
                  className="text-[#1D8A52] dark:text-[#6EE7B7] hover:underline"
                >
                  Solo
                </button>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-1 p-0.5 rounded-xl bg-[#E6F0E4] dark:bg-[#1B2F23] border border-[#365B43]">
              {(
                [
                  { id: 'individual', label: 'Single' },
                  { id: 'cluster', label: 'Cluster' },
                  { id: 'mixed', label: 'Mixed' },
                ] as const
              ).map((gm) => (
                <button
                  key={gm.id}
                  type="button"
                  onClick={() => patchMush((c) => ({ ...c, growthMode: gm.id }))}
                  className={`py-1 rounded-lg text-[10.5px] font-extrabold transition-colors ${
                    mushCfg.growthMode === gm.id
                      ? 'bg-[#2BB673] text-[#0D1A12]'
                      : 'text-[#3C5C47] dark:text-[#9CB0A3] hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {gm.label}
                </button>
              ))}
            </div>

            <div className="space-y-1">
              {MUSHROOM_VARIETY_META.map((m) => {
                const checked = Boolean(mushCfg.enabledVarieties?.[m.id]);
                return (
                  <div
                    key={m.id}
                    title={m.shortDesc}
                    onClick={() =>
                      patchMush((c) => ({
                        ...c,
                        enabledVarieties: {
                          portobello: m.id === 'portobello',
                          flyAgaric: m.id === 'flyAgaric',
                          morel: m.id === 'morel',
                          chanterelle: m.id === 'chanterelle',
                          amethyst: m.id === 'amethyst',
                          blueFairy: m.id === 'blueFairy',
                        },
                      }))
                    }
                    className={`px-2 py-1.5 rounded-xl border flex items-center gap-2 cursor-pointer transition-colors ${
                      checked
                        ? 'bg-[#E6F0E4] dark:bg-[#171A23] border-emerald-400/50'
                        : 'bg-[#E6F0E4]/55 dark:bg-[#171A23]/45 border-transparent opacity-70 hover:opacity-100'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onClick={(e) => e.stopPropagation()}
                      onChange={(e) => {
                        const nextVal = e.target.checked;
                        patchMush((c) => {
                          const nextMap = { ...c.enabledVarieties, [m.id]: nextVal };
                          if (!Object.values(nextMap).some(Boolean)) {
                            nextMap[m.id] = true;
                          }
                          return { ...c, enabledVarieties: nextMap };
                        });
                      }}
                      className="w-3.5 h-3.5 accent-[#2BB673] shrink-0 cursor-pointer"
                    />
                    <DrawnMushroomVarietyIcon
                      variety={m.id}
                      capHex={m.capHex}
                      accentHex={m.accentHex}
                      stemHex={m.stemHex}
                      size={24}
                    />
                    <span className="text-[11px] font-bold truncate text-slate-900 dark:text-[#EFE9DB]">
                      {m.label}
                    </span>
                  </div>
                );
              })}
            </div>

            <div className="p-2 rounded-xl bg-white dark:bg-[#141923] border border-emerald-400/55 space-y-2">
              <BrushSizeVariationControls
                label="Size"
                sizeValue={mushSizeMid}
                variationValue={mushCfg.sizeRandomness}
                onChangeSize={(nextSize) =>
                  patchMush((c) => ({
                    ...c,
                    minSize: Number(Math.max(0.1, nextSize * 0.45).toFixed(3)),
                    maxSize: Number((nextSize * 1.55).toFixed(3)),
                  }))
                }
                onChangeVariation={(nextVar) =>
                  patchMush((c) => ({ ...c, sizeRandomness: nextVar }))
                }
              />

              <label className="block space-y-0.5">
                <div className="flex justify-between text-[10px] font-bold">
                  <span>Mutation</span>
                  <span className="tabular-nums">{Math.round(mushCfg.mutation * 100)}%</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={mushCfg.mutation}
                  onChange={(e) =>
                    patchMush((c) => ({ ...c, mutation: Number(e.target.value) }))
                  }
                  className="w-full h-1.5 accent-[#D97706] cursor-pointer"
                />
              </label>

              {mushCfg.placementMode === 'brush' && (
                <label className="block space-y-0.5">
                  <div className="flex justify-between text-[10px] font-bold">
                    <span>Density</span>
                    <span className="tabular-nums">{Math.round(mushCfg.density * 100)}%</span>
                  </div>
                  <input
                    type="range"
                    min={0.1}
                    max={1}
                    step={0.05}
                    value={mushCfg.density}
                    onChange={(e) =>
                      patchMush((c) => ({ ...c, density: Number(e.target.value) }))
                    }
                    className="w-full h-1.5 accent-[#2BB673] cursor-pointer"
                  />
                </label>
              )}
            </div>
          </div>
        );
      })()}
    </aside>
  );
};
