import * as THREE from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import type {
  FloraScatterSettings,
  MushroomScatterBrushConfig,
  MushroomVarietyId,
  OtherTreeSpeciesId,
  RockPatternKind,
  RockScatterStyleConfig,
  RockShapeKind,
  RockSizeClass,
  TreeScatterBrushConfig,
  TreeScatterSpecies,
} from '../../types/maker';

export interface RockClassMeta {
  id: RockSizeClass;
  label: string;
  interactionLabel: string;
  description: string;
  defaultMinSize: number;
  defaultMaxSize: number;
  sliderMin: number;
  sliderMax: number;
  sliderStep: number;
}

export const ROCK_CLASS_META: RockClassMeta[] = [
  {
    id: 'largeBoulder',
    label: 'Large Boulders',
    interactionLabel: 'Sit On Only',
    description: 'Massive resting boulders the hero can sit on to rest (cannot lift).',
    defaultMinSize: 1.65,
    defaultMaxSize: 3.6,
    sliderMin: 0.9,
    sliderMax: 5.0,
    sliderStep: 0.05,
  },
  {
    id: 'boulder',
    label: 'Boulders',
    interactionLabel: 'Lift (2 Hands)',
    description: 'Heavy medium boulders lifted with both hands and hurled at targets.',
    defaultMinSize: 0.54,
    defaultMaxSize: 0.84,
    sliderMin: 0.42,
    sliderMax: 1.15,
    sliderStep: 0.02,
  },
  {
    id: 'rock',
    label: 'Rocks',
    interactionLabel: 'Throw (1 Hand)',
    description: 'Hand-sized field stones picked up and thrown with one hand.',
    defaultMinSize: 0.24,
    defaultMaxSize: 0.38,
    sliderMin: 0.16,
    sliderMax: 0.5,
    sliderStep: 0.02,
  },
  {
    id: 'pebble',
    label: 'Pebbles',
    interactionLabel: 'River & Trail Detail',
    description: 'Tiny scattered riverbeds, shore gravel & path pebbles.',
    defaultMinSize: 0.08,
    defaultMaxSize: 0.17,
    sliderMin: 0.04,
    sliderMax: 0.26,
    sliderStep: 0.01,
  },
];

export const ROCK_PATTERN_OPTIONS: { id: RockPatternKind; label: string }[] = [
  { id: 'solid', label: 'Natural Matte' },
  { id: 'speckled', label: 'Granite Speckle' },
  { id: 'stratified', label: 'Stratified Bands' },
  { id: 'marbled', label: 'Mineral Veins' },
  { id: 'mossyCracks', label: 'Mossy Cracks' },
];

export const ROCK_SHAPE_OPTIONS: { id: RockShapeKind; label: string }[] = [
  { id: 'mixed', label: 'Mixed Natural' },
  { id: 'crag', label: 'Angular Crag' },
  { id: 'cobble', label: 'Smooth Cobble' },
  { id: 'slab', label: 'Flat Slab' },
  { id: 'blocky', label: 'Blocky Shelf' },
];

export function createDefaultRockScatterConfig(): RockScatterStyleConfig {
  return {
    enabledTiers: {
      largeBoulder: false,
      boulder: true,
      rock: true,
      pebble: true,
    },
    tierScales: {
      largeBoulder: { minSize: 1.65, maxSize: 3.6 },
      boulder: { minSize: 0.54, maxSize: 0.84 },
      rock: { minSize: 0.24, maxSize: 0.38 },
      pebble: { minSize: 0.08, maxSize: 0.17 },
    },
    colorMode: 'gradient',
    primaryColor: '#7A828C',
    secondaryColor: '#9D9384',
    colorVariation: 0.35,
    pattern: 'speckled',
    patternNoise: 0.55,
    shape: 'mixed',
    shapeVariation: 0.5,
    sizeScale: 0.72,
    sizeVariation: 0.45,
  };
}

export interface TreeScatterSpeciesMeta {
  id: TreeScatterSpecies;
  label: string;
  description: string;
  accentHex: string;
}

export const TREE_SCATTER_SPECIES_META: TreeScatterSpeciesMeta[] = [
  {
    id: 'pine',
    label: 'Conifers',
    description: 'Evergreen pines, firs & alpine spruces',
    accentHex: '#1D8A52',
  },
  {
    id: 'oak',
    label: 'Oaks',
    description: 'Broad-crowned woodland & elder oaks',
    accentHex: '#4EA343',
  },
  {
    id: 'birch',
    label: 'Birches',
    description: 'Slender white-bark grove & weeping birches',
    accentHex: '#88C846',
  },
  {
    id: 'other',
    label: 'Other Trees',
    description: 'Weeping willow, woodland beech, linden, chestnut & plane',
    accentHex: '#6EAD44',
  },
];

export interface OtherTreeSpeciesMeta {
  id: OtherTreeSpeciesId;
  label: string;
  shortDesc: string;
  swatchHex: string;
}

export const OTHER_TREE_SPECIES_META: OtherTreeSpeciesMeta[] = [
  {
    id: 'willow',
    label: 'Weeping Willow',
    shortDesc: 'Leaning furrowed bole & cascading swaying golden-green curtain fronds',
    swatchHex: '#7BB63E',
  },
  {
    id: 'beech',
    label: 'Woodland Beech',
    shortDesc: 'Smooth silver-grey fluted bark & sweeping layered emerald boughs',
    swatchHex: '#3C8230',
  },
  {
    id: 'linden',
    label: 'Linden / Lime',
    shortDesc: 'Tall graceful heart-leaved storybook shade tree',
    swatchHex: '#62A83B',
  },
  {
    id: 'horseChestnut',
    label: 'Horse Chestnut',
    shortDesc: 'Broad deep-green dome dotted with upright cream blossom candles',
    swatchHex: '#346E2E',
  },
  {
    id: 'plane',
    label: 'London Plane',
    shortDesc: 'Mottled cream-olive plate bark & wide spreading storybook crown',
    swatchHex: '#6D993A',
  },
];

export function createDefaultEnabledOtherTrees(): Record<OtherTreeSpeciesId, boolean> {
  return {
    willow: true,
    beech: true,
    linden: true,
    horseChestnut: true,
    plane: true,
  };
}

export function createDefaultTreeScatterConfig(): TreeScatterBrushConfig {
  return {
    enabledSpecies: {
      pine: true,
      oak: true,
      birch: true,
      other: false,
    },
    enabledOtherTrees: createDefaultEnabledOtherTrees(),
    density: 0.5,
    randomness: 0.65,
    gnarl: 0.25,
    sizeScale: 0.8,
    sizeVariation: 0.45,
  };
}

export interface MushroomVarietyMeta {
  id: MushroomVarietyId;
  label: string;
  shortDesc: string;
  capHex: string;
  accentHex: string;
  stemHex: string;
}

export const MUSHROOM_VARIETY_META: MushroomVarietyMeta[] = [
  {
    id: 'portobello',
    label: 'Portobello',
    shortDesc: 'Velvety brown cap, dark radial gills & stout tan stalk',
    capHex: '#A67A5B',
    accentHex: '#423832',
    stemHex: '#E5D3B8',
  },
  {
    id: 'flyAgaric',
    label: 'Fly Agaric',
    shortDesc: 'Classic red toadstool with chunky white warts & skirt ring',
    capHex: '#D82E25',
    accentHex: '#F9F6EE',
    stemHex: '#F4F1E8',
  },
  {
    id: 'morel',
    label: 'Morel',
    shortDesc: 'Tall conical honeycomb cap with dark recessed cells',
    capHex: '#3D352B',
    accentHex: '#DDD1B8',
    stemHex: '#EAE0C6',
  },
  {
    id: 'chanterelle',
    label: 'Chanterelle',
    shortDesc: 'Wavy golden-yellow funnel cap with fluted gills down the stem',
    capHex: '#F2B824',
    accentHex: '#D68E1C',
    stemHex: '#DFAC3E',
  },
  {
    id: 'amethyst',
    label: 'Amethyst',
    shortDesc: 'Woodland violet-lilac ruffled cap & fluted lavender stem',
    capHex: '#8459B8',
    accentHex: '#C29EEB',
    stemHex: '#A485C6',
  },
  {
    id: 'blueFairy',
    label: 'Blue Mycena',
    shortDesc: 'Delicate bell cap with an uneven deep-indigo to icy-blue vignette',
    capHex: '#133673',
    accentHex: '#9EE0FF',
    stemHex: '#A7D7F0',
  },
];

export function createDefaultMushroomScatterConfig(): MushroomScatterBrushConfig {
  return {
    enabledVarieties: {
      portobello: true,
      flyAgaric: true,
      morel: true,
      chanterelle: true,
      amethyst: false,
      blueFairy: false,
    },
    placementMode: 'dot',
    growthMode: 'individual',
    minSize: 0.36,
    maxSize: 0.88,
    sizeRandomness: 0.45,
    mutation: 0.45,
    density: 0.5,
  };
}

export function createDefaultFloraScatterSettings(): FloraScatterSettings {
  return {
    rocks: createDefaultRockScatterConfig(),
    trees: createDefaultTreeScatterConfig(),
    mushrooms: createDefaultMushroomScatterConfig(),
    flowerSlots: [
      'flower:meadowBlossom',
      'flower:sunlitDaisy',
      'flower:violetOrchid',
      'flower:crimsonTulip',
    ],
    flowerEnabledSlots: [true, true, true, true],
    flowerPaintAll: true,
    activeFlowerSlot: 0,
    flowerSizeScale: 0.62,
    flowerSizeVariation: 0.45,
    plantSlots: [
      'plant:bananaClump',
      'plant:elephantEar',
      'plant:swordAgave',
      'plant:fairyLantern',
    ],
    plantEnabledSlots: [true, true, true, true],
    plantPaintAll: true,
    activePlantSlot: 0,
    plantSizeScale: 0.62,
    plantSizeVariation: 0.45,
    customSizeScale: 0.75,
    customSizeVariation: 0.35,
  };
}

export function resolveFloraScatterSettings(
  raw?: Partial<FloraScatterSettings> | null
): FloraScatterSettings {
  const def = createDefaultFloraScatterSettings();
  if (!raw) return def;
  const rawRocks = raw.rocks;
  const rocks: RockScatterStyleConfig = rawRocks
    ? {
        enabledTiers: {
          ...def.rocks.enabledTiers,
          ...(rawRocks.enabledTiers ?? {}),
        },
        tierScales: {
          largeBoulder: {
            ...def.rocks.tierScales.largeBoulder,
            ...(rawRocks.tierScales?.largeBoulder ?? {}),
          },
          boulder: {
            ...def.rocks.tierScales.boulder,
            ...(rawRocks.tierScales?.boulder ?? {}),
          },
          rock: {
            ...def.rocks.tierScales.rock,
            ...(rawRocks.tierScales?.rock ?? {}),
          },
          pebble: {
            ...def.rocks.tierScales.pebble,
            ...(rawRocks.tierScales?.pebble ?? {}),
          },
        },
        colorMode: rawRocks.colorMode ?? def.rocks.colorMode,
        primaryColor: rawRocks.primaryColor ?? def.rocks.primaryColor,
        secondaryColor: rawRocks.secondaryColor ?? def.rocks.secondaryColor,
        colorVariation:
          typeof rawRocks.colorVariation === 'number'
            ? rawRocks.colorVariation
            : def.rocks.colorVariation,
        pattern: rawRocks.pattern ?? def.rocks.pattern,
        patternNoise:
          typeof rawRocks.patternNoise === 'number'
            ? rawRocks.patternNoise
            : def.rocks.patternNoise,
        shape: rawRocks.shape ?? def.rocks.shape,
        shapeVariation:
          typeof rawRocks.shapeVariation === 'number'
            ? rawRocks.shapeVariation
            : def.rocks.shapeVariation,
        sizeScale:
          typeof rawRocks.sizeScale === 'number'
            ? Math.max(0.15, Math.min(2.5, rawRocks.sizeScale))
            : def.rocks.sizeScale,
        sizeVariation:
          typeof rawRocks.sizeVariation === 'number'
            ? Math.max(0, Math.min(1, rawRocks.sizeVariation))
            : def.rocks.sizeVariation,
      }
    : def.rocks;

  const flowerSlots: [string, string, string, string] = [
    raw.flowerSlots?.[0] ?? def.flowerSlots[0],
    raw.flowerSlots?.[1] ?? def.flowerSlots[1],
    raw.flowerSlots?.[2] ?? def.flowerSlots[2],
    raw.flowerSlots?.[3] ?? def.flowerSlots[3],
  ];
  const plantSlots: [string, string, string, string] = [
    raw.plantSlots?.[0] ?? def.plantSlots[0],
    raw.plantSlots?.[1] ?? def.plantSlots[1],
    raw.plantSlots?.[2] ?? def.plantSlots[2],
    raw.plantSlots?.[3] ?? def.plantSlots[3],
  ];

  const activeFlowerSlot = Math.max(0, Math.min(3, raw.activeFlowerSlot ?? def.activeFlowerSlot));
  const activePlantSlot = Math.max(0, Math.min(3, raw.activePlantSlot ?? def.activePlantSlot));
  const flowerPaintAll = raw.flowerPaintAll ?? def.flowerPaintAll;
  const plantPaintAll = raw.plantPaintAll ?? def.plantPaintAll;

  const flowerEnabledSlots: [boolean, boolean, boolean, boolean] = raw.flowerEnabledSlots
    ? [
        Boolean(raw.flowerEnabledSlots[0]),
        Boolean(raw.flowerEnabledSlots[1]),
        Boolean(raw.flowerEnabledSlots[2]),
        Boolean(raw.flowerEnabledSlots[3]),
      ]
    : flowerPaintAll
    ? [true, true, true, true]
    : [
        activeFlowerSlot === 0,
        activeFlowerSlot === 1,
        activeFlowerSlot === 2,
        activeFlowerSlot === 3,
      ];

  const plantEnabledSlots: [boolean, boolean, boolean, boolean] = raw.plantEnabledSlots
    ? [
        Boolean(raw.plantEnabledSlots[0]),
        Boolean(raw.plantEnabledSlots[1]),
        Boolean(raw.plantEnabledSlots[2]),
        Boolean(raw.plantEnabledSlots[3]),
      ]
    : plantPaintAll
    ? [true, true, true, true]
    : [
        activePlantSlot === 0,
        activePlantSlot === 1,
        activePlantSlot === 2,
        activePlantSlot === 3,
      ];

  const rawTrees = raw.trees;
  const trees: TreeScatterBrushConfig = rawTrees
    ? {
        enabledSpecies: {
          pine: rawTrees.enabledSpecies?.pine ?? def.trees!.enabledSpecies.pine,
          oak: rawTrees.enabledSpecies?.oak ?? def.trees!.enabledSpecies.oak,
          birch: rawTrees.enabledSpecies?.birch ?? def.trees!.enabledSpecies.birch,
          other: rawTrees.enabledSpecies?.other ?? def.trees!.enabledSpecies.other,
        },
        enabledOtherTrees: {
          ...createDefaultEnabledOtherTrees(),
          ...(rawTrees.enabledOtherTrees ?? {}),
        },
        ...(Array.isArray(rawTrees.enabledTreeIds)
          ? { enabledTreeIds: rawTrees.enabledTreeIds.filter((id) => typeof id === 'string') }
          : {}),
        density:
          typeof rawTrees.density === 'number'
            ? Math.max(0, Math.min(1, rawTrees.density))
            : def.trees!.density,
        randomness:
          typeof rawTrees.randomness === 'number'
            ? Math.max(0, Math.min(1, rawTrees.randomness))
            : def.trees!.randomness,
        gnarl:
          typeof rawTrees.gnarl === 'number'
            ? Math.max(0, Math.min(1, rawTrees.gnarl))
            : def.trees!.gnarl,
        sizeScale:
          typeof rawTrees.sizeScale === 'number'
            ? Math.max(0.15, Math.min(2.5, rawTrees.sizeScale))
            : def.trees!.sizeScale,
        sizeVariation:
          typeof rawTrees.sizeVariation === 'number'
            ? Math.max(0, Math.min(1, rawTrees.sizeVariation))
            : def.trees!.sizeVariation,
        ...(rawTrees.logConfig ? { logConfig: { ...rawTrees.logConfig } } : {}),
      }
    : def.trees!;

  const rawMush = raw.mushrooms;
  const defMush = createDefaultMushroomScatterConfig();
  const mushrooms: MushroomScatterBrushConfig = rawMush
    ? {
        enabledVarieties: {
          ...defMush.enabledVarieties,
          ...(rawMush.enabledVarieties ?? {}),
        },
        placementMode: rawMush.placementMode === 'brush' ? 'brush' : 'dot',
        growthMode:
          rawMush.growthMode === 'cluster' || rawMush.growthMode === 'mixed'
            ? rawMush.growthMode
            : 'individual',
        minSize:
          typeof rawMush.minSize === 'number'
            ? Math.max(0.1, Math.min(2.5, rawMush.minSize))
            : defMush.minSize,
        maxSize:
          typeof rawMush.maxSize === 'number'
            ? Math.max(0.15, Math.min(3.5, rawMush.maxSize))
            : defMush.maxSize,
        sizeRandomness:
          typeof rawMush.sizeRandomness === 'number'
            ? Math.max(0, Math.min(1, rawMush.sizeRandomness))
            : defMush.sizeRandomness,
        mutation:
          typeof rawMush.mutation === 'number'
            ? Math.max(0, Math.min(1, rawMush.mutation))
            : defMush.mutation,
        density:
          typeof rawMush.density === 'number'
            ? Math.max(0, Math.min(1, rawMush.density))
            : defMush.density,
      }
    : defMush;

  return {
    rocks,
    trees,
    mushrooms,
    flowerSlots,
    flowerEnabledSlots,
    ...(Array.isArray(raw.flowerEnabledKeys)
      ? { flowerEnabledKeys: raw.flowerEnabledKeys.filter((k) => typeof k === 'string') }
      : {}),
    flowerPaintAll: flowerEnabledSlots.every(Boolean),
    activeFlowerSlot,
    flowerSizeScale:
      typeof raw.flowerSizeScale === 'number'
        ? Math.max(0.15, Math.min(2.5, raw.flowerSizeScale))
        : def.flowerSizeScale,
    flowerSizeVariation:
      typeof raw.flowerSizeVariation === 'number'
        ? Math.max(0, Math.min(1, raw.flowerSizeVariation))
        : def.flowerSizeVariation,
    plantSlots,
    plantEnabledSlots,
    ...(Array.isArray(raw.plantEnabledKeys)
      ? { plantEnabledKeys: raw.plantEnabledKeys.filter((k) => typeof k === 'string') }
      : {}),
    plantPaintAll: plantEnabledSlots.every(Boolean),
    activePlantSlot,
    plantSizeScale:
      typeof raw.plantSizeScale === 'number'
        ? Math.max(0.15, Math.min(2.5, raw.plantSizeScale))
        : def.plantSizeScale,
    plantSizeVariation:
      typeof raw.plantSizeVariation === 'number'
        ? Math.max(0, Math.min(1, raw.plantSizeVariation))
        : def.plantSizeVariation,
    customSizeScale:
      typeof raw.customSizeScale === 'number'
        ? Math.max(0.15, Math.min(2.5, raw.customSizeScale))
        : def.customSizeScale,
    customSizeVariation:
      typeof raw.customSizeVariation === 'number'
        ? Math.max(0, Math.min(1, raw.customSizeVariation))
        : def.customSizeVariation,
    ...(raw.surfaceVineBrush ? { surfaceVineBrush: raw.surfaceVineBrush } : {}),
    ...(raw.mossLichenBrush ? { mossLichenBrush: raw.mossLichenBrush } : {}),
    ...(raw.treePlacementMode ? { treePlacementMode: raw.treePlacementMode } : {}),
    ...(raw.plantPlacementMode ? { plantPlacementMode: raw.plantPlacementMode } : {}),
    ...(raw.rockPlacementMode ? { rockPlacementMode: raw.rockPlacementMode } : {}),
  };
}

export function getActiveTreeSpecies(cfg: FloraScatterSettings): TreeScatterSpecies[] {
  const es = cfg.trees?.enabledSpecies;
  if (!es) return ['pine', 'oak', 'birch'];
  const picked = (['pine', 'oak', 'birch', 'other'] as TreeScatterSpecies[]).filter((s) => Boolean(es[s]));
  return picked.length > 0 ? picked : ['pine', 'oak', 'birch'];
}

export function getActiveFlowerVariantKeys(cfg: FloraScatterSettings): string[] {
  if (cfg.flowerEnabledKeys && cfg.flowerEnabledKeys.length > 0) {
    return [...cfg.flowerEnabledKeys];
  }
  const enabled = cfg.flowerEnabledSlots;
  if (enabled) {
    const picked = cfg.flowerSlots.filter((_, idx) => enabled[idx]);
    if (picked.length > 0) return picked;
  }
  if (cfg.flowerPaintAll) return [...cfg.flowerSlots];
  return [cfg.flowerSlots[cfg.activeFlowerSlot] ?? cfg.flowerSlots[0]];
}

export function getActivePlantVariantKeys(cfg: FloraScatterSettings): string[] {
  if (cfg.plantEnabledKeys && cfg.plantEnabledKeys.length > 0) {
    return [...cfg.plantEnabledKeys];
  }
  const enabled = cfg.plantEnabledSlots;
  if (enabled) {
    const picked = cfg.plantSlots.filter((_, idx) => enabled[idx]);
    if (picked.length > 0) return picked;
  }
  if (cfg.plantPaintAll) return [...cfg.plantSlots];
  return [cfg.plantSlots[cfg.activePlantSlot] ?? cfg.plantSlots[0]];
}

export function inferRockSizeClass(
  explicit?: RockSizeClass,
  size = 1.0
): RockSizeClass {
  if (explicit) return explicit;
  if (size >= 1.1) return 'largeBoulder';
  if (size >= 0.48) return 'boulder';
  if (size >= 0.2) return 'rock';
  return 'pebble';
}

function createRockRng(seed: number): () => number {
  let a = (seed | 0) || 1337;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hash2D(ix: number, iy: number, seed: number): number {
  const n = Math.sin(ix * 127.1 + iy * 311.7 + seed * 74.7) * 43758.5453123;
  return n - Math.floor(n);
}

function valueNoise2D(x: number, y: number, seed: number): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);
  const a = hash2D(ix, iy, seed);
  const b = hash2D(ix + 1, iy, seed);
  const c = hash2D(ix, iy + 1, seed);
  const d = hash2D(ix + 1, iy + 1, seed);
  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
}

function fbm2D(x: number, y: number, seed: number): number {
  return (
    valueNoise2D(x, y, seed) * 0.55 +
    valueNoise2D(x * 2.07 + 4.1, y * 2.07 - 1.9, seed + 19) * 0.3 +
    valueNoise2D(x * 4.21 - 2.3, y * 4.21 + 3.7, seed + 47) * 0.15
  );
}

const rockTextureCache = new Map<string, THREE.CanvasTexture>();

export function getOrCreateRockPatternTexture(
  pattern: RockPatternKind,
  primaryHex: string,
  secondaryHex: string,
  noiseIntensity = 0.55
): THREE.CanvasTexture {
  const noiseQ = Math.round(THREE.MathUtils.clamp(noiseIntensity, 0, 1) * 10);
  const key = `${pattern}|${primaryHex.toLowerCase()}|${secondaryHex.toLowerCase()}|${noiseQ}`;
  const cached = rockTextureCache.get(key);
  if (cached) return cached;

  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  const c1 = new THREE.Color(primaryHex || '#7A828C');
  const c2 = new THREE.Color(secondaryHex || primaryHex || '#9D9384');
  // Prevent near-black / pitch-dark rock albedo that reads as harsh dark blocks in shadow
  const liftDarkStone = (c: THREE.Color) => {
    const lum = c.r * 0.299 + c.g * 0.587 + c.b * 0.114;
    if (lum < 0.24) {
      c.lerp(new THREE.Color('#7C848E'), (0.24 - lum) / 0.24 * 0.78 + 0.15);
    }
  };
  liftDarkStone(c1);
  liftDarkStone(c2);
  const tmp = new THREE.Color();
  const mossCol = new THREE.Color('#4A7C43');
  const img = ctx.createImageData(size, size);
  const data = img.data;
  const noiseAmt = THREE.MathUtils.clamp(noiseIntensity, 0, 1);

  for (let py = 0; py < size; py++) {
    const v = py / size;
    for (let px = 0; px < size; px++) {
      const u = px / size;
      const idx = (py * size + px) * 4;
      const nLarge = fbm2D(u * 5.2, v * 5.2, 17);
      const nFine = fbm2D(u * 18.0, v * 18.0, 91);

      let blend = 0.5;
      let grain = (nFine - 0.5) * 0.24 * noiseAmt;

      if (pattern === 'solid') {
        blend = THREE.MathUtils.clamp(v * 0.6 + nLarge * 0.4, 0, 1);
        grain = (nFine - 0.5) * 0.14 * noiseAmt;
      } else if (pattern === 'speckled') {
        blend = THREE.MathUtils.clamp(nLarge * 0.72 + (1 - v) * 0.28, 0, 1);
        const fleck = hash2D(px, py, 307);
        if (fleck > 1 - 0.18 * (0.3 + noiseAmt)) {
          grain += 0.22;
        } else if (fleck < 0.14 * (0.3 + noiseAmt)) {
          grain -= 0.22;
        }
      } else if (pattern === 'stratified') {
        const strata = Math.sin((v * 7.5 + nLarge * 1.4 * (0.35 + noiseAmt)) * Math.PI * 2);
        blend = THREE.MathUtils.clamp(0.5 + strata * 0.45, 0, 1);
        grain = (nFine - 0.5) * 0.16 * noiseAmt;
      } else if (pattern === 'marbled') {
        const warp = fbm2D(u * 4.5 + nLarge * 1.8, v * 4.5 - nLarge * 1.5, 55);
        const vein = 1 - Math.abs(Math.sin((u * 2.2 + warp * (1.2 + noiseAmt * 1.4)) * Math.PI * 2));
        blend = THREE.MathUtils.clamp(Math.pow(vein, 2.2) * 0.9 + nLarge * 0.2, 0, 1);
      } else if (pattern === 'mossyCracks') {
        blend = THREE.MathUtils.clamp(v * 0.45 + nLarge * 0.55, 0, 1);
      }

      tmp.copy(c1).lerp(c2, blend);
      if (pattern === 'mossyCracks') {
        const crackVal = Math.abs(fbm2D(u * 7.5, v * 7.5, 73) - 0.5);
        if (crackVal < 0.055 * (0.5 + noiseAmt)) {
          tmp.multiplyScalar(0.62);
        } else if (v < 0.42 && nLarge > 0.56 - noiseAmt * 0.16) {
          tmp.lerp(mossCol, 0.58 * (0.5 + noiseAmt * 0.5));
        }
      }

      const r = THREE.MathUtils.clamp(tmp.r + grain, 0, 1);
      const g = THREE.MathUtils.clamp(tmp.g + grain, 0, 1);
      const b = THREE.MathUtils.clamp(tmp.b + grain, 0, 1);
      data[idx] = Math.round(r * 255);
      data[idx + 1] = Math.round(g * 255);
      data[idx + 2] = Math.round(b * 255);
      data[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.needsUpdate = true;
  if (rockTextureCache.size > 96) {
    rockTextureCache.clear();
  }
  rockTextureCache.set(key, tex);
  return tex;
}

function applyRockBoxUVs(geo: THREE.BufferGeometry, uvScale = 0.8): void {
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const norm = geo.attributes.normal as THREE.BufferAttribute;
  const uvs = new Float32Array(pos.count * 2);

  if (!geo.index && pos.count >= 3) {
    // Choose projection axis per triangle so NO triangle stretches across a 45° UV seam
    for (let i = 0; i < pos.count; i += 3) {
      const anx =
        Math.abs(norm.getX(i)) + Math.abs(norm.getX(i + 1)) + Math.abs(norm.getX(i + 2));
      const any =
        Math.abs(norm.getY(i)) + Math.abs(norm.getY(i + 1)) + Math.abs(norm.getY(i + 2));
      const anz =
        Math.abs(norm.getZ(i)) + Math.abs(norm.getZ(i + 1)) + Math.abs(norm.getZ(i + 2));
      for (let k = 0; k < 3; k++) {
        const vi = i + k;
        const x = pos.getX(vi);
        const y = pos.getY(vi);
        const z = pos.getZ(vi);
        if (any >= anx && any >= anz) {
          uvs[vi * 2] = x * uvScale + 0.5;
          uvs[vi * 2 + 1] = z * uvScale + 0.5;
        } else if (anx >= anz) {
          uvs[vi * 2] = z * uvScale + 0.5;
          uvs[vi * 2 + 1] = y * uvScale + 0.5;
        } else {
          uvs[vi * 2] = x * uvScale + 0.5;
          uvs[vi * 2 + 1] = y * uvScale + 0.5;
        }
      }
    }
  } else {
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      const z = pos.getZ(i);
      const nx = Math.abs(norm.getX(i));
      const ny = Math.abs(norm.getY(i));
      const nz = Math.abs(norm.getZ(i));
      if (ny >= nx && ny >= nz) {
        uvs[i * 2] = x * uvScale + 0.5;
        uvs[i * 2 + 1] = z * uvScale + 0.5;
      } else if (nx >= nz) {
        uvs[i * 2] = z * uvScale + 0.5;
        uvs[i * 2 + 1] = y * uvScale + 0.5;
      } else {
        uvs[i * 2] = x * uvScale + 0.5;
        uvs[i * 2 + 1] = y * uvScale + 0.5;
      }
    }
  }
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
}

function createWeldedIcosahedron(radius: number, detail: number): THREE.BufferGeometry {
  const raw = new THREE.IcosahedronGeometry(radius, detail);
  // Strip flat normals & split seam UVs before welding so EVERY edge shares vertices seamlessly
  raw.deleteAttribute('normal');
  raw.deleteAttribute('uv');
  const welded = mergeVertices(raw, 1e-4);
  raw.dispose();
  return welded;
}

export function buildSculptedRockGeometry(
  shape: Exclude<RockShapeKind, 'mixed'>,
  variation = 0.5,
  seed = 7,
  baseRadius = 0.72,
  nonIndexed = true,
  detailOverride?: number
): THREE.BufferGeometry {
  const v = THREE.MathUtils.clamp(variation, 0, 1);
  const rng = createRockRng(seed);
  const detail = detailOverride ?? (shape === 'cobble' ? 4 : 5);
  // Always weld vertices before displacing & computing normals for zero polygon facet seams
  const smoothGeo = createWeldedIcosahedron(baseRadius, detail);

  const pos = smoothGeo.attributes.position as THREE.BufferAttribute;
  const axes: Array<[number, number, number, number, number]> = [];
  const planeCount = shape === 'crag' ? 6 : shape === 'blocky' ? 5 : shape === 'slab' ? 4 : 5;
  for (let k = 0; k < planeCount; k++) {
    const theta = rng() * Math.PI * 2;
    const phi = Math.acos(2 * rng() - 1);
    axes.push([
      Math.sin(phi) * Math.cos(theta),
      Math.cos(phi),
      Math.sin(phi) * Math.sin(theta),
      0.14 + rng() * 0.22,
      rng() * Math.PI * 2,
    ]);
  }

  const sx =
    shape === 'slab'
      ? 1.28 + rng() * 0.24
      : shape === 'cobble'
      ? 1.05 + rng() * 0.2
      : shape === 'blocky'
      ? 1.16 + rng() * 0.24
      : 0.94 + rng() * 0.3;
  const sy =
    shape === 'slab'
      ? 0.44 + rng() * 0.14
      : shape === 'cobble'
      ? 0.68 + rng() * 0.16
      : shape === 'blocky'
      ? 0.68 + rng() * 0.22
      : 0.82 + rng() * 0.26;
  const sz =
    shape === 'slab'
      ? 1.18 + rng() * 0.24
      : shape === 'cobble'
      ? 0.95 + rng() * 0.22
      : shape === 'blocky'
      ? 0.96 + rng() * 0.26
      : 0.92 + rng() * 0.3;

  for (let i = 0; i < pos.count; i++) {
    let vx = pos.getX(i);
    let vy = pos.getY(i);
    let vz = pos.getZ(i);
    const len = Math.max(0.0001, Math.hypot(vx, vy, vz));
    const nx = vx / len;
    const ny = vy / len;
    const nz = vz / len;

    let disp = 1.0;
    if (shape === 'crag') {
      for (const [ax, ay, az, amp, ph] of axes) {
        const d = nx * ax + ny * ay + nz * az;
        if (d > 0.35) {
          disp -= (d - 0.35) * amp * (0.7 + v * 1.1);
        }
        disp += Math.sin(d * 4.8 + ph) * amp * 0.38 * (0.35 + v);
      }
      if (ny > 0.35) {
        disp += (ny - 0.35) * 0.22 * (0.3 + v * 0.8);
      }
    } else if (shape === 'cobble') {
      const wave =
        Math.sin(nx * 2.5 + seed) * Math.cos(nz * 2.3 - seed * 0.5) * 0.08 * (0.3 + v);
      disp = 0.96 + wave;
    } else if (shape === 'slab') {
      const ledge = Math.sin(nx * 3.1 + seed) * Math.cos(nz * 2.9) * 0.12 * (0.35 + v);
      disp = 0.98 + ledge;
      if (Math.abs(ny) > 0.42) {
        vy *= 0.64;
      }
    } else {
      // Natural stratified granite boulder (smoothly sculpted faces, zero cube corners)
      for (const [ax, ay, az, amp, ph] of axes) {
        const d = nx * ax + ny * ay + nz * az;
        if (d > 0.42) {
          disp -= (d - 0.42) * amp * (0.62 + v * 0.85);
        }
        disp += Math.sin(d * 3.7 + ph) * amp * 0.26 * (0.35 + v);
      }
      const strata = Math.sin(ny * 5.2 + nx * 1.9 + seed) * 0.075 * (0.35 + v);
      disp += strata;
      if (ny > 0.48) {
        vy *= 0.78;
      }
    }

    const bottomFlat = ny < -0.35 ? 0.78 : 1.0;
    vx = vx * disp * sx;
    vy = vy * disp * sy * bottomFlat;
    vz = vz * disp * sz;
    pos.setXYZ(i, vx, vy, vz);
  }
  pos.needsUpdate = true;
  smoothGeo.computeBoundingBox();
  if (smoothGeo.boundingBox) {
    // Seat rock firmly with slight buried lip so it never floats above terrain slopes
    const liftY = -smoothGeo.boundingBox.min.y * 0.68;
    smoothGeo.translate(0, liftY, 0);
  }
  // Compute silky smooth vertex normals on the welded indexed mesh FIRST
  smoothGeo.computeVertexNormals();

  // Optional non-indexed output (for mergeGeometries) preserves those exact smooth normals!
  const geo = nonIndexed && smoothGeo.index ? smoothGeo.toNonIndexed() : smoothGeo;
  if (geo !== smoothGeo) smoothGeo.dispose();

  applyRockBoxUVs(geo, 0.72);
  geo.computeBoundingSphere();
  return geo;
}

/**
 * Builds a cantilevered, terraced cliff overhang chunk geometry that juts outward (+Z)
 * with a ridged shelf top, stratified bevels, and an undercut lower belly.
 */
export function buildSculptedOverhangChunkGeometry(
  seed = 29,
  baseRadius = 1.25,
  nonIndexed = true
): THREE.BufferGeometry {
  const rng = createRockRng(seed);
  // Sculpt organic cliff overhang from a vertex-welded high-detail icosahedron
  const smoothGeo = createWeldedIcosahedron(baseRadius * 1.18, 4);
  smoothGeo.scale(1.12, 0.74, 1.04);

  const pos = smoothGeo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    let vx = pos.getX(i);
    let vy = pos.getY(i);
    let vz = pos.getZ(i);

    const normY = THREE.MathUtils.clamp((vy / (baseRadius * 0.71) + 1) * 0.5, 0, 1);
    const normZ = THREE.MathUtils.clamp((vz / (baseRadius * 1.05) + 1) * 0.5, 0, 1);

    // Cantilever forward along +Z near the upper shelf lip; undercut the lower belly
    const overhangCantilever =
      normY > 0.42
        ? Math.pow((normY - 0.42) / 0.58, 0.82) * baseRadius * 0.78
        : -(0.42 - normY) * baseRadius * 0.52;
    vz += overhangCantilever * (0.35 + normZ * 0.65);

    // Taper width slightly toward the protruding nose and undercut base
    const noseTaper = 1.0 - normZ * 0.22 * (1.0 - normY * 0.35);
    const bellyTaper = 0.68 + normY * 0.38;
    vx *= noseTaper * bellyTaper;

    // Terraced ridged shelf step on the upper surface + fractured rock facet noise
    const ridgeWave =
      Math.sin(vx * 2.4 + seed * 0.7) * 0.11 +
      Math.cos(vz * 2.1 - seed * 1.1) * 0.09 +
      Math.sin((vx - vz) * 3.8 + seed) * 0.05;
    if (normY > 0.78) {
      // Flat terraced shelf top with a slightly raised outer rim ridge
      const lipRidge = normZ > 0.55 ? Math.sin(((normZ - 0.55) / 0.45) * Math.PI) * baseRadius * 0.14 : 0;
      vy = baseRadius * 0.64 + lipRidge + ridgeWave * baseRadius * 0.45;
    } else {
      vy += ridgeWave * baseRadius * 0.55;
    }

    // Stratified horizontal step-ledge indentation along the cliff face
    const strataStep = Math.sin(normY * Math.PI * 3.0 + seed * 0.4) * baseRadius * 0.08;
    vz += strataStep;
    vx += Math.cos(normY * Math.PI * 2.5 - seed * 0.6) * baseRadius * 0.07 * (rng() * 0.4 + 0.8);

    pos.setXYZ(i, vx, vy, vz);
  }

  pos.needsUpdate = true;
  smoothGeo.computeBoundingBox();
  if (smoothGeo.boundingBox) {
    // Anchor slightly embedded at the back (-Z) and base (-Y) so the chunk juts out cleanly from steep slopes
    const liftY = -smoothGeo.boundingBox.min.y * 0.52;
    smoothGeo.translate(0, liftY, baseRadius * 0.24);
  }
  smoothGeo.computeVertexNormals();
  const geo = nonIndexed && smoothGeo.index ? smoothGeo.toNonIndexed() : smoothGeo;
  if (geo !== smoothGeo) smoothGeo.dispose();
  applyRockBoxUVs(geo, 0.64);
  geo.computeBoundingSphere();
  return geo;
}

