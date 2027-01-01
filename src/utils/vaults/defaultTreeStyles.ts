import { useEffect, useState } from 'react';
import {
  CANOPY_STYLE_PRESETS,
  EZ_TREE_PRESETS,
  LEAF_SEASON_PRESETS,
  SILVAN_OAK_PRESETS,
  createDefaultSpeciesConfig,
  resolveSpeciesConfig,
} from '../../data/canopyEnginePresets';
import type {
  CustomAssetMeta,
  GameLevel,
  StylizedCanopyConfig,
  TreeSpeciesType,
} from '../../types/maker';

export type SpawnTreeCategory = 'conifer' | 'oak' | 'birch';

export interface SavedDefaultTreeEntry {
  label: string;
  presetId?: string;
  config: Omit<StylizedCanopyConfig, 'speciesProfiles'>;
}

export interface DefaultTreeStylesPrefs {
  autoApplyOnNewMaps: boolean;
  defaultActiveSpecies?: TreeSpeciesType;
  species: Partial<Record<TreeSpeciesType, SavedDefaultTreeEntry>>;
}

export interface TreeStyleChoiceItem {
  id: string;
  label: string;
  group: 'stylized' | 'ezTree' | 'silvanOak' | 'customAsset';
  blurb: string;
  swatchHex: string;
  accentHex: string;
  buildConfig: () => Omit<StylizedCanopyConfig, 'speciesProfiles'>;
}

export const DEFAULT_TREE_STYLES_STORAGE_KEY = 'maker.defaultTreeStyles.v1';
const DEFAULT_TREES_CHANGED_EVENT = 'maker-default-trees-changed';

const EMPTY_PREFS: DefaultTreeStylesPrefs = {
  autoApplyOnNewMaps: true,
  defaultActiveSpecies: 'oak',
  species: {},
};

let cachedPrefs: DefaultTreeStylesPrefs | null = null;

export function stripCanopyProfiles(
  config: StylizedCanopyConfig
): Omit<StylizedCanopyConfig, 'speciesProfiles'> {
  const { speciesProfiles: _unused, ...rest } = config;
  return JSON.parse(JSON.stringify(rest)) as Omit<StylizedCanopyConfig, 'speciesProfiles'>;
}

function notifyDefaultTreeStylesChanged() {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event(DEFAULT_TREES_CHANGED_EVENT));
  }
}

export function loadDefaultTreeStyles(): DefaultTreeStylesPrefs {
  if (cachedPrefs) return cachedPrefs;
  if (typeof window === 'undefined' || !window.localStorage) {
    return { ...EMPTY_PREFS, species: {} };
  }
  try {
    const raw = window.localStorage.getItem(DEFAULT_TREE_STYLES_STORAGE_KEY);
    if (!raw) {
      cachedPrefs = { ...EMPTY_PREFS, species: {} };
      return cachedPrefs;
    }
    const parsed = JSON.parse(raw) as Partial<DefaultTreeStylesPrefs> | null;
    cachedPrefs = {
      autoApplyOnNewMaps: parsed?.autoApplyOnNewMaps !== false,
      defaultActiveSpecies: parsed?.defaultActiveSpecies ?? 'oak',
      species: parsed?.species && typeof parsed.species === 'object' ? parsed.species : {},
    };
    return cachedPrefs;
  } catch {
    cachedPrefs = { ...EMPTY_PREFS, species: {} };
    return cachedPrefs;
  }
}

function persistDefaultTreeStyles(next: DefaultTreeStylesPrefs) {
  cachedPrefs = next;
  if (typeof window !== 'undefined' && window.localStorage) {
    try {
      window.localStorage.setItem(DEFAULT_TREE_STYLES_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage quota / private mode failures
    }
  }
  notifyDefaultTreeStylesChanged();
}

export function hasCustomDefaultTreeStyles(): boolean {
  const prefs = loadDefaultTreeStyles();
  if (!prefs.autoApplyOnNewMaps) return false;
  return Object.keys(prefs.species).length > 0;
}

export function getSavedDefaultTreeEntry(
  species: TreeSpeciesType
): SavedDefaultTreeEntry | undefined {
  return loadDefaultTreeStyles().species[species];
}

export function saveDefaultTreeStyle(
  species: TreeSpeciesType,
  config: StylizedCanopyConfig | Omit<StylizedCanopyConfig, 'speciesProfiles'>,
  label?: string,
  presetId?: string
): DefaultTreeStylesPrefs {
  const current = loadDefaultTreeStyles();
  const clean = stripCanopyProfiles({
    ...config,
    enabled: true,
    targetTrees: config.targetTrees === 'placedOnly' ? 'matching' : config.targetTrees ?? 'matching',
  });
  const speciesTitle =
    species === 'conifer'
      ? 'Conifer'
      : species === 'birch'
      ? 'Birch'
      : species === 'fantasy'
      ? 'Fantasy'
      : species === 'custom'
      ? config.customTypeName?.trim() || 'Custom'
      : 'Oak';
  const resolvedLabel =
    label?.trim() ||
    (clean.treeGeneratorMode === 'silvanOak'
      ? `Silvan ${
          SILVAN_OAK_PRESETS.find((p) => p.id === clean.silvanOak?.presetId)?.name || 'Ancient Oak'
        }`
      : clean.treeGeneratorMode === 'ezTree'
      ? `EZ-Tree ${clean.ezTree?.presetId?.replace(/^ez/, '') || speciesTitle}`
      : `Custom ${speciesTitle}`);

  const next: DefaultTreeStylesPrefs = {
    ...current,
    autoApplyOnNewMaps: true,
    defaultActiveSpecies: current.defaultActiveSpecies ?? species,
    species: {
      ...current.species,
      [species]: {
        label: resolvedLabel,
        presetId,
        config: clean,
      },
    },
  };
  persistDefaultTreeStyles(next);
  return next;
}

export function clearDefaultTreeStyle(species: TreeSpeciesType): DefaultTreeStylesPrefs {
  const current = loadDefaultTreeStyles();
  const nextSpecies = { ...current.species };
  delete nextSpecies[species];
  const next: DefaultTreeStylesPrefs = {
    ...current,
    species: nextSpecies,
  };
  persistDefaultTreeStyles(next);
  return next;
}

export function resetAllDefaultTreeStyles(): DefaultTreeStylesPrefs {
  const next: DefaultTreeStylesPrefs = {
    autoApplyOnNewMaps: true,
    defaultActiveSpecies: 'oak',
    species: {},
  };
  persistDefaultTreeStyles(next);
  return next;
}

export function setAutoApplyDefaultTreeStyles(enabled: boolean): DefaultTreeStylesPrefs {
  const current = loadDefaultTreeStyles();
  const next: DefaultTreeStylesPrefs = {
    ...current,
    autoApplyOnNewMaps: enabled,
  };
  persistDefaultTreeStyles(next);
  return next;
}

export function useDefaultTreeStyles(): DefaultTreeStylesPrefs {
  const [prefs, setPrefs] = useState<DefaultTreeStylesPrefs>(() => loadDefaultTreeStyles());

  useEffect(() => {
    const sync = () => {
      cachedPrefs = null;
      setPrefs(loadDefaultTreeStyles());
    };
    window.addEventListener(DEFAULT_TREES_CHANGED_EVENT, sync);
    window.addEventListener('storage', sync);
    return () => {
      window.removeEventListener(DEFAULT_TREES_CHANGED_EVENT, sync);
      window.removeEventListener('storage', sync);
    };
  }, []);

  return prefs;
}

/**
 * Built-in BotW Stylized Canopy tree config with Oak (birch leaf shell), Conifer,
 * and Birch species profiles enabled out of the box.
 */
export function createBuiltInDefaultCanopyConfig(
  rootSpecies: TreeSpeciesType = 'oak',
  seed = 1042
): StylizedCanopyConfig {
  const oakProfile = stripCanopyProfiles(
    createDefaultSpeciesConfig('oak', { enabled: true, targetTrees: 'matching', seed })
  );
  const coniferProfile = stripCanopyProfiles(
    createDefaultSpeciesConfig('conifer', { enabled: true, targetTrees: 'matching', seed })
  );
  const birchProfile = stripCanopyProfiles(
    createDefaultSpeciesConfig('birch', { enabled: true, targetTrees: 'matching', seed })
  );
  const rootBase = createDefaultSpeciesConfig(rootSpecies, {
    enabled: true,
    targetTrees: 'matching',
    seed,
  });
  return {
    ...rootBase,
    speciesProfiles: {
      oak: oakProfile,
      conifer: coniferProfile,
      birch: birchProfile,
    },
  };
}

/**
 * Builds a complete `StylizedCanopyConfig` incorporating the built-in BotW defaults
 * overlaid with the user's saved default styles for Conifer, Oak, Birch (and Fantasy/Custom).
 * Returns `undefined` only when auto-apply is explicitly disabled and no existing config or forceEnable exists.
 */
export function buildCanopyConfigFromUserDefaults(
  existing?: StylizedCanopyConfig | null,
  opts?: { forceEnable?: boolean; ignoreAutoApplyFlag?: boolean }
): StylizedCanopyConfig | undefined {
  const prefs = loadDefaultTreeStyles();
  const savedEntries = prefs.species;
  const shouldApplyDefaults =
    Boolean(opts?.ignoreAutoApplyFlag) || Boolean(opts?.forceEnable) || prefs.autoApplyOnNewMaps;

  if (!shouldApplyDefaults && !existing) {
    return undefined;
  }

  const builtinBaseline = createBuiltInDefaultCanopyConfig(
    existing?.treeType ?? prefs.defaultActiveSpecies ?? 'oak',
    existing?.seed ?? 1042
  );

  const baseRoot: StylizedCanopyConfig = existing
    ? {
        ...createDefaultSpeciesConfig(existing.treeType ?? 'oak'),
        ...JSON.parse(JSON.stringify(existing)),
        speciesProfiles: {
          ...(builtinBaseline.speciesProfiles ?? {}),
          ...(existing.speciesProfiles ?? {}),
        },
      }
    : builtinBaseline;

  if (!shouldApplyDefaults) {
    return baseRoot;
  }

  const mergedProfiles: Partial<
    Record<TreeSpeciesType, Omit<StylizedCanopyConfig, 'speciesProfiles'>>
  > = {
    ...(builtinBaseline.speciesProfiles ?? {}),
    ...(baseRoot.speciesProfiles ?? {}),
  };

  for (const [spKey, entry] of Object.entries(savedEntries) as [
    TreeSpeciesType,
    SavedDefaultTreeEntry | undefined,
  ][]) {
    if (!entry?.config) continue;
    mergedProfiles[spKey] = stripCanopyProfiles({
      ...createDefaultSpeciesConfig(entry.config.treeType ?? spKey),
      ...entry.config,
      enabled: true,
      targetTrees: 'matching',
    });
  }

  const rootSpecies: TreeSpeciesType = existing?.treeType ?? prefs.defaultActiveSpecies ?? 'oak';
  const rootOverride = mergedProfiles[rootSpecies];

  const resolvedRoot: StylizedCanopyConfig = rootOverride
    ? {
        ...createDefaultSpeciesConfig(rootOverride.treeType ?? rootSpecies),
        ...JSON.parse(JSON.stringify(rootOverride)),
        enabled: opts?.forceEnable
          ? true
          : existing
          ? Boolean(existing.enabled || prefs.autoApplyOnNewMaps)
          : true,
        targetTrees:
          baseRoot.targetTrees && baseRoot.targetTrees !== 'placedOnly'
            ? baseRoot.targetTrees
            : 'matching',
        seed: existing?.seed ?? baseRoot.seed,
        speciesProfiles: mergedProfiles,
      }
    : {
        ...baseRoot,
        enabled: opts?.forceEnable
          ? true
          : existing
          ? Boolean(existing.enabled || prefs.autoApplyOnNewMaps)
          : true,
        targetTrees:
          baseRoot.targetTrees && baseRoot.targetTrees !== 'placedOnly'
            ? baseRoot.targetTrees
            : 'matching',
        speciesProfiles: mergedProfiles,
      };

  return resolvedRoot;
}

export function getDefaultTreeStylesSignature(): string {
  return JSON.stringify(loadDefaultTreeStyles());
}

/**
 * Resolves the exact Stylized/EZ-Tree configuration that should render for a tree species
 * on the 360° horizon vista so distant scenery matches the player's island & default trees.
 */
export function resolveEffectiveVistaTreeConfig(
  level: Pick<GameLevel, 'canopyEngine'>,
  species: SpawnTreeCategory
): StylizedCanopyConfig | null {
  const canopyCfg = level.canopyEngine;
  const canopyActive = Boolean(canopyCfg?.enabled && canopyCfg.targetTrees !== 'placedOnly');
  const prefs = loadDefaultTreeStyles();

  if (canopyActive && canopyCfg) {
    const target = canopyCfg.targetTrees ?? 'matching';
    if (target === 'all') {
      return canopyCfg;
    }
    if (target === 'broadleaf') {
      if (species === 'oak' || species === 'birch') return canopyCfg;
      const savedConifer = prefs.species.conifer?.config;
      if (savedConifer) {
        return {
          ...createDefaultSpeciesConfig(savedConifer.treeType ?? 'conifer'),
          ...savedConifer,
          enabled: true,
          targetTrees: 'matching',
        };
      }
      return resolveSpeciesConfig(canopyCfg, 'conifer');
    }
    if (target === 'oak') {
      if (species === 'oak') return canopyCfg;
      const savedOther = prefs.species[species]?.config;
      if (savedOther) {
        return {
          ...createDefaultSpeciesConfig(savedOther.treeType ?? species),
          ...savedOther,
          enabled: true,
          targetTrees: 'matching',
        };
      }
      return resolveSpeciesConfig(canopyCfg, species);
    }

    // target === 'matching'
    const activeType = canopyCfg.treeType ?? 'oak';
    if (species === 'oak' && (activeType === 'fantasy' || activeType === 'custom')) {
      return canopyCfg;
    }
    if (activeType === species) {
      return canopyCfg;
    }
    if (canopyCfg.speciesProfiles?.[species]) {
      return resolveSpeciesConfig(canopyCfg, species);
    }
    const saved = prefs.species[species]?.config;
    if (saved) {
      return {
        ...createDefaultSpeciesConfig(saved.treeType ?? species),
        ...saved,
        enabled: true,
        targetTrees: 'matching',
      };
    }
    return resolveSpeciesConfig(canopyCfg, species);
  }

  // Fallback for levels without an active canopyEngine: honor saved defaults or built-in BotW defaults
  const saved = prefs.species[species]?.config;
  if (saved) {
    return {
      ...createDefaultSpeciesConfig(saved.treeType ?? species),
      ...saved,
      enabled: true,
      targetTrees: 'matching',
    };
  }
  if (prefs.autoApplyOnNewMaps) {
    return createDefaultSpeciesConfig(species, {
      enabled: true,
      targetTrees: 'matching',
    });
  }
  return null;
}

/**
 * Curated + complete list of built-in Stylized Canopy presets, EZ-Tree Branching presets,
 * and saved Custom Tree Assets available to assign as the default look for Conifers, Oaks, or Birches.
 */
export function getTreeStyleChoiceCatalog(
  slot: SpawnTreeCategory,
  customAssets: CustomAssetMeta[] = []
): TreeStyleChoiceItem[] {
  const choices: TreeStyleChoiceItem[] = [];
  const addedIds = new Set<string>();

  const pushChoice = (item: TreeStyleChoiceItem) => {
    if (addedIds.has(item.id)) return;
    addedIds.add(item.id);
    choices.push(item);
  };

  // 1. Primary Stylized Presets matching the slot species
  for (const preset of CANOPY_STYLE_PRESETS) {
    if (preset.species !== slot) continue;
    pushChoice({
      id: `preset:${preset.id}`,
      label: preset.name,
      group: 'stylized',
      blurb: preset.blurb,
      swatchHex: preset.swatchHex,
      accentHex: preset.accentHex,
      buildConfig: () =>
        stripCanopyProfiles(
          createDefaultSpeciesConfig(preset.species, {
            ...preset.patch,
            enabled: true,
            targetTrees: 'matching',
          })
        ),
    });
  }

  // Extra Stylized variations tailored to each slot
  if (slot === 'conifer') {
    pushChoice({
      id: 'stylized:alpineCedar',
      label: 'Alpine Cedar (Layered)',
      group: 'stylized',
      blurb: 'Wide terraced flat evergreen boughs with cool forest shading',
      swatchHex: '#4E9A52',
      accentHex: '#1D462F',
      buildConfig: () =>
        stripCanopyProfiles(
          createDefaultSpeciesConfig('conifer', {
            enabled: true,
            targetTrees: 'matching',
            coniferShape: 'flatBough',
            coniferTiers: 7,
            coniferLeavesPerTier: 7,
            coniferWidth: 1.72,
            coniferDroop: 0.22,
            coniferTopColor: '#6EBD5C',
            coniferBottomColor: '#1B4634',
            coniferGradientStrength: 0.9,
          })
        ),
    });
    pushChoice({
      id: 'stylized:weepingHemlock',
      label: 'Weeping Hemlock',
      group: 'stylized',
      blurb: 'Gracefully drooping evergreen tiers with deep blue-spruce tones',
      swatchHex: '#70B8B0',
      accentHex: '#1D4454',
      buildConfig: () =>
        stripCanopyProfiles(
          createDefaultSpeciesConfig('conifer', {
            enabled: true,
            targetTrees: 'matching',
            coniferShape: 'weeping',
            coniferTiers: 8,
            coniferLeavesPerTier: 7,
            coniferDroop: 0.72,
            coniferWidth: 1.44,
            coniferTopColor: '#76C2B4',
            coniferBottomColor: '#1B4352',
            coniferGradientStrength: 0.94,
          })
        ),
    });
    pushChoice({
      id: 'stylized:goldenLarch',
      label: 'Golden Larch Conifer',
      group: 'stylized',
      blurb: 'Warm amber-gold needle tiers for autumn & highland forests',
      swatchHex: '#E8B848',
      accentHex: '#6E4622',
      buildConfig: () =>
        stripCanopyProfiles(
          createDefaultSpeciesConfig('conifer', {
            enabled: true,
            targetTrees: 'matching',
            coniferShape: 'classic',
            coniferTopColor: '#E8B848',
            coniferBottomColor: '#6E4622',
            coniferGradientStrength: 0.92,
          })
        ),
    });
  } else if (slot === 'oak') {
    const springSeason = LEAF_SEASON_PRESETS.find((s) => s.id === 'spring');
    const autumnSeason = LEAF_SEASON_PRESETS.find((s) => s.id === 'peakAutumn');
    if (springSeason) {
      pushChoice({
        id: 'stylized:springOak',
        label: 'Spring Meadow Oak',
        group: 'stylized',
        blurb: 'Lush lime-emerald storybook oak with sunlit 3D leaves',
        swatchHex: springSeason.swatchA,
        accentHex: springSeason.swatchB,
        buildConfig: () =>
          stripCanopyProfiles(
            createDefaultSpeciesConfig('oak', {
              enabled: true,
              targetTrees: 'matching',
              canopyLeavesEnabled: true,
              canopyLeafSeason: 'spring',
              canopyLeafColor: springSeason.leafColor,
              foliageBaseColor: springSeason.baseColor,
              canopyBaseTopColor: springSeason.baseTopColor,
              canopyBaseBottomColor: springSeason.baseBottomColor,
            })
          ),
      });
    }
    if (autumnSeason) {
      pushChoice({
        id: 'stylized:autumnOak',
        label: 'Peak Autumn Oak',
        group: 'stylized',
        blurb: 'Fiery amber, crimson & gold broadleaf oak canopy',
        swatchHex: autumnSeason.swatchA,
        accentHex: autumnSeason.swatchB,
        buildConfig: () =>
          stripCanopyProfiles(
            createDefaultSpeciesConfig('oak', {
              enabled: true,
              targetTrees: 'matching',
              canopyLeavesEnabled: true,
              canopyLeafSeason: 'peakAutumn',
              canopyLeafColor: autumnSeason.leafColor,
              canopyLeafHueSpread: autumnSeason.hueSpread,
              foliageBaseColor: autumnSeason.baseColor,
              canopyBaseTopColor: autumnSeason.baseTopColor,
              canopyBaseBottomColor: autumnSeason.baseBottomColor,
            })
          ),
      });
    }
  } else if (slot === 'birch') {
    const springSeason = LEAF_SEASON_PRESETS.find((s) => s.id === 'spring');
    pushChoice({
      id: 'stylized:springBirch',
      label: 'Spring Silver Birch',
      group: 'stylized',
      blurb: 'Crisp white bark & fresh spring lime-green fluttering sprigs',
      swatchHex: springSeason?.swatchA ?? '#A5E655',
      accentHex: '#E8E2D8',
      buildConfig: () =>
        stripCanopyProfiles(
          createDefaultSpeciesConfig('birch', {
            enabled: true,
            targetTrees: 'matching',
            birchLeafColor: '#88CF4B',
            hueVariation: 16,
          })
        ),
    });
  }

  // 2. Silvan Old-World Oak Sculptor presets (prioritized for oak)
  const silvanList = slot === 'oak' ? SILVAN_OAK_PRESETS : [];
  for (const sil of silvanList) {
    pushChoice({
      id: `silvan:${sil.id}`,
      label: `Silvan · ${sil.name}`,
      group: 'silvanOak',
      blurb: sil.tagline,
      swatchHex: sil.swatchHex,
      accentHex: sil.accentHex,
      buildConfig: () =>
        stripCanopyProfiles(
          createDefaultSpeciesConfig(sil.species, {
            enabled: true,
            targetTrees: 'matching',
            seed: sil.seed,
            treeGeneratorMode: 'silvanOak',
            foliageBaseColor: sil.swatchHex,
            silvanOak: { ...sil.silvanOak },
          })
        ),
    });
  }

  // 2b. Matching EZ-Tree Branching presets first, then other EZ-Tree & Stylized presets
  const matchingEz = EZ_TREE_PRESETS.filter((p) => p.species === slot);
  const otherEz = EZ_TREE_PRESETS.filter((p) => p.species !== slot);
  for (const ez of [...matchingEz, ...otherEz]) {
    pushChoice({
      id: `ez:${ez.id}`,
      label: `EZ-Tree · ${ez.name}`,
      group: 'ezTree',
      blurb: ez.blurb,
      swatchHex: ez.swatchHex,
      accentHex: ez.accentHex,
      buildConfig: () =>
        stripCanopyProfiles(
          createDefaultSpeciesConfig(ez.species, {
            enabled: true,
            targetTrees: 'matching',
            treeGeneratorMode: 'ezTree',
            barkStyle: ez.barkStyle,
            barkColor: ez.barkColor,
            ezTree: { ...ez.ezTree },
          })
        ),
    });
  }

  // Remaining Stylized Showcase presets (so e.g. Fantasy Elder can be set for Oaks)
  for (const preset of CANOPY_STYLE_PRESETS) {
    if (preset.species === slot) continue;
    pushChoice({
      id: `preset:${preset.id}`,
      label: preset.name,
      group: 'stylized',
      blurb: preset.blurb,
      swatchHex: preset.swatchHex,
      accentHex: preset.accentHex,
      buildConfig: () =>
        stripCanopyProfiles(
          createDefaultSpeciesConfig(preset.species, {
            ...preset.patch,
            enabled: true,
            targetTrees: 'matching',
          })
        ),
    });
  }

  // 3. User's own saved Tree Maker assets (with treeRecipe)
  for (const asset of customAssets) {
    if (!asset.treeRecipe) continue;
    pushChoice({
      id: `asset:${asset.id}`,
      label: `Saved Tree · ${asset.name}`,
      group: 'customAsset',
      blurb: 'Your saved Tree Maker asset design',
      swatchHex: asset.treeRecipe.foliageBaseColor ?? asset.treeRecipe.coniferTopColor ?? '#20B46A',
      accentHex: asset.treeRecipe.barkColor ?? '#6B4C35',
      buildConfig: () =>
        stripCanopyProfiles({
          ...createDefaultSpeciesConfig(asset.treeRecipe!.treeType ?? slot),
          ...asset.treeRecipe!,
          enabled: true,
          targetTrees: 'matching',
        }),
    });
  }

  return choices;
}

export type PaintableTreeGroup =
  | 'basic'
  | 'weedsJs'
  | 'ezTree'
  | 'silvan'
  | 'stylized'
  | 'custom';

export interface PaintableTreeCatalogItem {
  id: string;
  label: string;
  group: PaintableTreeGroup;
  groupLabel: string;
  /** Underlying ScatterItem kind to stamp when painting */
  scatterKind: 'pine' | 'oak' | 'birch' | 'otherTree';
  /** Specific WeedsJS species when scatterKind === 'otherTree' */
  otherTreeSpecies?: 'willow' | 'beech' | 'linden' | 'horseChestnut' | 'plane';
  /** Species category opened when clicking "Edit in Treemaker" */
  studioSpecies: TreeSpeciesType;
  /** Optional custom asset ID if this tree came from the user's Vault */
  customAssetId?: string;
  swatchHex: string;
  blurb: string;
  /** Builds the full StylizedCanopyConfig for preset-backed trees */
  buildConfig?: () => StylizedCanopyConfig;
}

const WEEDS_OTHER_TREE_ENTRIES: Array<{
  id: 'willow' | 'beech' | 'linden' | 'horseChestnut' | 'plane';
  label: string;
  blurb: string;
  swatchHex: string;
}> = [
  {
    id: 'willow',
    label: 'Weeping Willow',
    blurb: 'Leaning furrowed bole & cascading swaying golden-green curtain fronds (WeedsJS)',
    swatchHex: '#7BB63E',
  },
  {
    id: 'beech',
    label: 'Woodland Beech',
    blurb: 'Smooth silver-grey fluted bark & sweeping layered emerald boughs (WeedsJS)',
    swatchHex: '#3C8230',
  },
  {
    id: 'linden',
    label: 'Linden / Lime',
    blurb: 'Tall graceful heart-leaved storybook shade tree (WeedsJS)',
    swatchHex: '#62A83B',
  },
  {
    id: 'horseChestnut',
    label: 'Horse Chestnut',
    blurb: 'Broad deep-green dome dotted with upright cream blossom candles (WeedsJS)',
    swatchHex: '#346E2E',
  },
  {
    id: 'plane',
    label: 'London Plane',
    blurb: 'Mottled cream-olive plate bark & wide spreading storybook crown (WeedsJS)',
    swatchHex: '#6D993A',
  },
];

function speciesToScatterKind(sp: TreeSpeciesType): 'pine' | 'oak' | 'birch' {
  if (sp === 'conifer') return 'pine';
  if (sp === 'birch') return 'birch';
  return 'oak';
}

/**
 * Returns the complete, deduplicated library of every tree that can be painted onto a world map:
 * built-in Pine/Oak/Birch, WeedsJS 3D trees & Canopy presets, EZ-Tree presets,
 * Silvan Old-World Oaks, Stylized Canopy presets, and user-saved Tree Maker assets.
 */
export function getUnifiedPaintableTreeCatalog(
  customAssets: CustomAssetMeta[] = []
): PaintableTreeCatalogItem[] {
  const items: PaintableTreeCatalogItem[] = [];
  const seen = new Set<string>();
  const push = (it: PaintableTreeCatalogItem) => {
    if (seen.has(it.id)) return;
    seen.add(it.id);
    items.push(it);
  };

  // 1. Core Woodland Defaults
  push({
    id: 'base:pine',
    label: 'Pine',
    group: 'basic',
    groupLabel: 'Core',
    scatterKind: 'pine',
    studioSpecies: 'conifer',
    swatchHex: '#2F6F4E',
    blurb: 'Classic woodland conifer (follows your conifer Canopy style when enabled)',
  });
  push({
    id: 'base:oak',
    label: 'Oak',
    group: 'basic',
    groupLabel: 'Core',
    scatterKind: 'oak',
    studioSpecies: 'oak',
    swatchHex: '#4E8C3A',
    blurb: 'Classic broadleaf oak (follows your oak Canopy style when enabled)',
  });
  push({
    id: 'base:birch',
    label: 'Birch',
    group: 'basic',
    groupLabel: 'Core',
    scatterKind: 'birch',
    studioSpecies: 'birch',
    swatchHex: '#9AC95B',
    blurb: 'Tall white-barked birch (follows your birch Canopy style when enabled)',
  });
  push({
    id: 'base:log',
    label: 'Log',
    group: 'basic',
    groupLabel: 'Core',
    scatterKind: 'oak',
    studioSpecies: 'oak',
    swatchHex: '#8F513D',
    blurb: 'Hollow Gruffalo-bark woodland log with live shape, branch & broken-edge controls',
  });

  // 2. WeedsJS 3D Procedural Trees
  for (const ot of WEEDS_OTHER_TREE_ENTRIES) {
    push({
      id: `other:${ot.id}`,
      label: ot.label,
      group: 'weedsJs',
      groupLabel: 'WeedsJS',
      scatterKind: 'otherTree',
      otherTreeSpecies: ot.id,
      studioSpecies: ot.id === 'willow' ? 'fantasy' : 'oak',
      swatchHex: ot.swatchHex,
      blurb: ot.blurb,
    });
  }

  // 3. WeedsJS Canopy Presets (Golden Larch, Woodland Spruce, Meadow English Oak, Weeping Silver Birch)
  const weedsPresetIds = new Set([
    'weedsGoldenLarch',
    'weedsWoodlandSpruce',
    'weedsMeadowOak',
    'weedsWeepingBirch',
  ]);
  for (const p of CANOPY_STYLE_PRESETS) {
    if (!weedsPresetIds.has(p.id)) continue;
    push({
      id: `preset:${p.id}`,
      label: p.name.replace(/\s*\(WeedsJS\)\s*$/i, ''),
      group: 'weedsJs',
      groupLabel: 'WeedsJS',
      scatterKind: speciesToScatterKind(p.species),
      studioSpecies: p.species,
      swatchHex: p.swatchHex,
      blurb: p.blurb,
      buildConfig: () => ({
        ...createDefaultSpeciesConfig(p.species, {
          ...p.patch,
          enabled: true,
          targetTrees: 'matching',
        }),
      }),
    });
  }

  // 4. EZ-Tree Branching Presets
  for (const ez of EZ_TREE_PRESETS) {
    push({
      id: `ez:${ez.id}`,
      label: ez.name,
      group: 'ezTree',
      groupLabel: 'EZ-Tree',
      scatterKind: speciesToScatterKind(ez.species),
      studioSpecies: ez.species,
      swatchHex: ez.swatchHex,
      blurb: ez.blurb,
      buildConfig: () => ({
        ...createDefaultSpeciesConfig(ez.species, {
          enabled: true,
          targetTrees: 'matching',
          treeGeneratorMode: 'ezTree',
          barkStyle: ez.barkStyle,
          barkColor: ez.barkColor,
          ezTree: { ...ez.ezTree },
        }),
      }),
    });
  }

  // 5. Silvan Old-World Oak Sculptor Presets
  for (const sil of SILVAN_OAK_PRESETS) {
    push({
      id: `silvan:${sil.id}`,
      label: `Silvan ${sil.name}`,
      group: 'silvan',
      groupLabel: 'Silvan',
      scatterKind: speciesToScatterKind(sil.species),
      studioSpecies: sil.species,
      swatchHex: sil.swatchHex,
      blurb: sil.tagline,
      buildConfig: () => ({
        ...createDefaultSpeciesConfig(sil.species, {
          enabled: true,
          targetTrees: 'matching',
          seed: sil.seed,
          treeGeneratorMode: 'silvanOak',
          foliageBaseColor: sil.swatchHex,
          silvanOak: { ...sil.silvanOak },
        }),
      }),
    });
  }

  // 6. Remaining Stylized Canopy Showcase Presets (Maple, Fir/Spire, Owl Oaks, etc.)
  for (const p of CANOPY_STYLE_PRESETS) {
    if (weedsPresetIds.has(p.id)) continue;
    // Skip duplicate "Silvan · ..." wrappers since Silvan presets are listed above
    if (p.id.startsWith('silvan')) continue;
    push({
      id: `preset:${p.id}`,
      label: p.name,
      group: 'stylized',
      groupLabel: 'Stylized',
      scatterKind: speciesToScatterKind(p.species),
      studioSpecies: p.species,
      swatchHex: p.swatchHex,
      blurb: p.blurb,
      buildConfig: () => ({
        ...createDefaultSpeciesConfig(p.species, {
          ...p.patch,
          enabled: true,
          targetTrees: 'matching',
        }),
      }),
    });
  }

  // 7. User's Saved Tree Maker Vault Assets
  for (const asset of customAssets) {
    if (!asset.treeRecipe) continue;
    const sp = asset.treeRecipe.treeType ?? 'oak';
    push({
      id: `asset:${asset.id}`,
      label: asset.name,
      group: 'custom',
      groupLabel: 'Saved',
      scatterKind: speciesToScatterKind(sp),
      studioSpecies: sp,
      customAssetId: asset.id,
      swatchHex: asset.treeRecipe.foliageBaseColor ?? asset.treeRecipe.coniferTopColor ?? '#20B46A',
      blurb: 'Your saved Tree Maker asset design',
      buildConfig: () => ({
        ...createDefaultSpeciesConfig(sp),
        ...asset.treeRecipe!,
        enabled: true,
        targetTrees: 'matching',
      }),
    });
  }

  return items;
}

export function resolvePaintableTreeById(
  id: string,
  customAssets: CustomAssetMeta[] = []
): PaintableTreeCatalogItem | null {
  return getUnifiedPaintableTreeCatalog(customAssets).find((t) => t.id === id) ?? null;
}

export function getDefaultEnabledTreeIds(cfg?: {
  enabledTreeIds?: string[];
  enabledSpecies?: { pine?: boolean; oak?: boolean; birch?: boolean; other?: boolean };
  enabledOtherTrees?: Partial<Record<'willow' | 'beech' | 'linden' | 'horseChestnut' | 'plane', boolean>>;
}): string[] {
  if (cfg?.enabledTreeIds && cfg.enabledTreeIds.length > 0) {
    return cfg.enabledTreeIds;
  }
  const out: string[] = [];
  const es = cfg?.enabledSpecies;
  if (!es || es.pine) out.push('base:pine');
  if (!es || es.oak) out.push('base:oak');
  if (!es || es.birch) out.push('base:birch');
  if (es?.other) {
    for (const ot of WEEDS_OTHER_TREE_ENTRIES) {
      if (cfg?.enabledOtherTrees?.[ot.id] ?? true) {
        out.push(`other:${ot.id}`);
      }
    }
  }
  return out.length > 0 ? out : ['base:pine', 'base:oak', 'base:birch'];
}
