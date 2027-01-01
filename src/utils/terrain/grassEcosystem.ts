import type {
  GrassExtraPropKind,
  GrassExtraPropSlot,
  GrassFieldConfig,
  GrassPresetId,
  GrassVarietyKind,
  GrassVarietySlot,
} from '../../types/maker';

export interface GrassVarietyMeta {
  kind: GrassVarietyKind;
  label: string;
  hint: string;
  swatch: string;
}

export const GRASS_VARIETY_CATALOG: GrassVarietyMeta[] = [
  {
    kind: 'normal',
    label: 'Normal Grass',
    hint: 'Slender sweeping turf blades covering the ground',
    swatch: '#4EB848',
  },
  {
    kind: 'weedy',
    label: 'Weedy Wheat Grass',
    hint: 'Organic uneven golden-green stalks with fine seed heads & awns',
    swatch: '#B4D63B',
  },
  {
    kind: 'deadWeed',
    label: 'Dead Weed',
    hint: 'Wiry dried brown & ochre-yellow weed blades for realistic imperfection',
    swatch: '#8B6B3A',
  },
  {
    kind: 'indianGrass',
    label: 'Indian Plume Grass',
    hint: 'Graceful tall stalks topped with soft golden-bronze plumes',
    swatch: '#DFB654',
  },
  {
    kind: 'carex',
    label: 'Carex Sedge',
    hint: 'Arching fountain tufts in rich olive-sage green',
    swatch: '#5F9A4E',
  },
  {
    kind: 'blueFescue',
    label: 'Blue Fescue',
    hint: 'Compact silvery-blue fountain tufts for glade stones & sunlit meadows',
    swatch: '#6FA9B2',
  },
  {
    kind: 'variegatedSedge',
    label: 'Variegated Forest Sedge',
    hint: 'Arching emerald & cream-gold woodland sedge ribbons',
    swatch: '#9EC56B',
  },
  {
    kind: 'clover',
    label: 'Clover Carpet',
    hint: 'Dense round 3-leaf shamrock clusters & tiny white blossoms',
    swatch: '#309440',
  },
  {
    kind: 'moss',
    label: 'Smooth Moss Clumps',
    hint: 'Plush semi-squashed multi-green velvety moss cushions',
    swatch: '#5A9632',
  },
  {
    kind: 'dandelions',
    label: 'Dandelions',
    hint: 'Sunny yellow dandelion blossoms & fluffy white seed puffs',
    swatch: '#FACC15',
  },
];

export type GrassExtraPropCategory = 'ground' | 'ferns' | 'flowers' | 'pond';

export interface GrassExtraPropMeta {
  kind: GrassExtraPropKind;
  label: string;
  hint: string;
  category: GrassExtraPropCategory;
  swatch: string;
}

export const GRASS_EXTRA_PROP_CATALOG: GrassExtraPropMeta[] = [
  { kind: 'wildflowers', label: 'Meadow Wildflowers', hint: 'Oxeye daisies, purple knapweed, cornflowers & buttercups', category: 'flowers', swatch: '#F4C430' },
  { kind: 'wildCarrotYarrow', label: "Queen Anne's Lace & Yarrow", hint: 'Lacy white & blush flat meadow umbels on swaying stalks', category: 'flowers', swatch: '#F1EFE7' },
  { kind: 'foxgloveMullein', label: 'Great Mullein & Thistle', hint: 'Tall golden mullein & violet thistle/teasel meadow spires', category: 'flowers', swatch: '#C084FC' },
  { kind: 'meadowsweetLoosestrife', label: 'Meadowsweet & Loosestrife', hint: 'Frothy cream meadowsweet plumes & purple loosestrife spires', category: 'flowers', swatch: '#E289C8' },
  { kind: 'chicoryBurnet', label: 'Chicory & Great Burnet', hint: 'Sky-blue chicory stars & bobbing crimson burnet heads', category: 'flowers', swatch: '#60A5FA' },
  { kind: 'lavenderLupine', label: 'Lavender & Bluebell Spires', hint: 'Airy violet-indigo woodland & cottage flower spires', category: 'flowers', swatch: '#8B74F2' },
  { kind: 'woodAnemone', label: 'Wood Anemones', hint: 'Delicate cream-white star spring woodland blossoms', category: 'flowers', swatch: '#F7F5E8' },
  { kind: 'wheatGrain', label: 'Heritage Wheat & Barley', hint: 'Arched golden grain spikes with backlit translucent awns', category: 'flowers', swatch: '#E6B949' },
  { kind: 'ferns', label: 'Woodland Ferns', hint: 'Arching pleated green woodland fern rosettes', category: 'ferns', swatch: '#358E44' },
  { kind: 'brackenFern', label: 'Bracken & Royal Fern', hint: 'Tall stately tiered woodland bracken fronds', category: 'ferns', swatch: '#4B8B3B' },
  { kind: 'butterbur', label: 'Butterbur Parasol Leaves', hint: 'Broad folded shady forest glade & brook-bank leaves', category: 'ferns', swatch: '#2E7D3E' },
  { kind: 'hazelScrub', label: 'Woodland Hazel Bush', hint: 'Wild multi-stem forest hazel understory shrub', category: 'ferns', swatch: '#4A7C36' },
  { kind: 'blackthornBramble', label: 'Blackthorn & Bramble', hint: 'Wild arching berry canes with white blossoms & blackberries', category: 'ferns', swatch: '#5B4E73' },
  { kind: 'marshMarigold', label: 'Marsh Marigolds', hint: 'Glossy pond-bank leaves topped with sunny golden cups', category: 'pond', swatch: '#FACC15' },
  { kind: 'waterLilies', label: 'Water Lilies & Pads', hint: 'Cleft floating lilypads with cream & gold lotus blooms', category: 'pond', swatch: '#F6C2D9' },
  { kind: 'duckweedFrogbit', label: 'Duckweed & Frogbit', hint: 'Floating emerald pond duckweed mats & tiny white frogbit blooms', category: 'pond', swatch: '#65C452' },
  { kind: 'arrowheadRush', label: 'Arrowhead & Rush', hint: 'Pond-edge arrow blades & rosy flowering rush umbels', category: 'pond', swatch: '#3E9366' },
  { kind: 'horsetail', label: 'Great Horsetail', hint: 'Jointed damp-bank stems with emerald needle whorls', category: 'pond', swatch: '#46A358' },
  { kind: 'reeds', label: 'Tall Reeds', hint: 'Slender swaying marsh stalks', category: 'pond', swatch: '#7FA34D' },
  { kind: 'cattails', label: 'Cattails', hint: 'Velvet-headed bulrush stalks', category: 'pond', swatch: '#7D4E2B' },
  { kind: 'mushrooms', label: 'Mushrooms', hint: 'Spotted red, cream & golden woodland toadstools', category: 'ground', swatch: '#DC4C3E' },
  { kind: 'wildGarlic', label: 'Wild Garlic (Ramsons)', hint: 'Broad glossy woodland leaves & crisp white star clusters', category: 'ground', swatch: '#7CC668' },
  { kind: 'berryTufts', label: 'Berry Tufts', hint: 'Low leafy sprigs dotted with red berries', category: 'ground', swatch: '#D93848' },
  { kind: 'rocks', label: 'Small Rocks & Pebbles', hint: 'Smooth mossy field stones', category: 'ground', swatch: '#8B949E' },
  { kind: 'twigsLeaves', label: 'Fallen Leaves & Twigs', hint: 'Cozy woodland floor scatter', category: 'ground', swatch: '#9E6E3B' },
];

export const GRASS_PRESET_CODE_LIST: GrassPresetId[] = [
  'lawn',        // 1
  'meadow',      // 2
  'forest',      // 3
  'prairie',     // 4
  'cloverGlade', // 5
  'wetland',     // 6
  'scratch',     // 7
];

export function grassPresetIdToCode(id?: GrassPresetId | null): number {
  if (!id) return 1;
  const idx = GRASS_PRESET_CODE_LIST.indexOf(id);
  return idx >= 0 ? idx + 1 : 1;
}

export function grassPresetCodeToId(code: number): GrassPresetId | null {
  if (code <= 0 || code > GRASS_PRESET_CODE_LIST.length) return null;
  return GRASS_PRESET_CODE_LIST[code - 1] ?? null;
}

export function createDefaultGrassVarieties(
  overrides?: Partial<
    Record<
      GrassVarietyKind,
      { enabled: boolean; density: number; distribution?: 'clumped' | 'even' }
    >
  >
): GrassVarietySlot[] {
  const base: Record<
    GrassVarietyKind,
    { enabled: boolean; density: number; distribution?: 'clumped' | 'even' }
  > = {
    normal: { enabled: true, density: 1.0 },
    weedy: { enabled: false, density: 0.75 },
    deadWeed: { enabled: true, density: 0.35, distribution: 'clumped' },
    indianGrass: { enabled: false, density: 0.75 },
    carex: { enabled: false, density: 0.75 },
    blueFescue: { enabled: false, density: 0.7 },
    variegatedSedge: { enabled: false, density: 0.7 },
    clover: { enabled: false, density: 0.85 },
    moss: { enabled: false, density: 0.85 },
    dandelions: { enabled: false, density: 0.8 },
  };
  return GRASS_VARIETY_CATALOG.map((item) => {
    const ov = overrides?.[item.kind];
    const def = base[item.kind];
    const dist = ov?.distribution ?? def.distribution;
    return {
      kind: item.kind,
      enabled: ov ? ov.enabled : def.enabled,
      density: ov ? ov.density : def.density,
      ...(dist ? { distribution: dist } : {}),
    };
  });
}

export function resolveGrassVarieties(
  cfg?: Partial<GrassFieldConfig> | null
): GrassVarietySlot[] {
  const raw = cfg?.grassVarieties;
  if (!raw || raw.length === 0) return createDefaultGrassVarieties();
  const byKind = new Map<GrassVarietyKind, GrassVarietySlot>();
  for (const slot of raw) {
    byKind.set(slot.kind, slot);
  }
  return GRASS_VARIETY_CATALOG.map((item) => {
    const found = byKind.get(item.kind);
    if (found) {
      if (item.kind === 'deadWeed' && !found.distribution) {
        return { ...found, distribution: 'clumped' };
      }
      return found;
    }
    if (item.kind === 'deadWeed') {
      return {
        kind: 'deadWeed',
        enabled: true,
        density: 0.32,
        distribution: 'clumped',
      };
    }
    return {
      kind: item.kind,
      enabled: item.kind === 'normal',
      density: item.kind === 'normal' ? 1.0 : 0.7,
    };
  });
}

export function resolveGrassExtraProps(
  cfg?: Partial<GrassFieldConfig> | null
): GrassExtraPropSlot[] {
  return Array.isArray(cfg?.extraProps) ? cfg.extraProps : [];
}

export type GrassPresetCategory = 'glade' | 'pond' | 'meadow';

export interface GrassPresetDef {
  id: GrassPresetId;
  label: string;
  subtitle: string;
  category: GrassPresetCategory;
  swatch: string;
  accentSwatch: string;
  patch: Partial<GrassFieldConfig>;
}

export const GRASS_PRESETS: GrassPresetDef[] = [
  {
    id: 'storybookGlade',
    label: 'Storybook Forest Glade',
    subtitle: 'Mossy woodland clearing with ferns, broad butterbur, wood anemones & toadstools',
    category: 'glade',
    swatch: '#276430',
    accentSwatch: '#A7DF64',
    patch: {
      enabled: true,
      presetId: 'storybookGlade',
      quality: 'ultra',
      grassCoverage: 1.28,
      bladeHeight: 0.44,
      bladeWidth: 0.032,
      carexMix: 0.36,
      tuftClumpiness: 0.56,
      windWaveStrength: 0.72,
      primaryColor: '#25602D',
      secondaryColor: '#7EC34A',
      grassVarieties: createDefaultGrassVarieties({
        normal: { enabled: true, density: 0.85 },
        carex: { enabled: true, density: 0.65 },
        clover: { enabled: true, density: 0.82 },
        moss: { enabled: true, density: 1.28 },
        deadWeed: { enabled: true, density: 0.38, distribution: 'clumped' },
      }),
      extraProps: [
        { id: 'gx-glade-ferns', kind: 'ferns', enabled: true, density: 1.1 },
        { id: 'gx-glade-butterbur', kind: 'butterbur', enabled: true, density: 0.88 },
        { id: 'gx-glade-anemone', kind: 'woodAnemone', enabled: true, density: 0.95 },
        { id: 'gx-glade-mushrooms', kind: 'mushrooms', enabled: true, density: 0.92 },
        { id: 'gx-glade-twigs', kind: 'twigsLeaves', enabled: true, density: 0.85 },
      ],
    },
  },
  {
    id: 'pondBank',
    label: 'Pond & Brook Bank',
    subtitle: 'Lush pond shore with marsh marigolds, floating water lilies, horsetail, reeds & cattails',
    category: 'pond',
    swatch: '#256B45',
    accentSwatch: '#F7C927',
    patch: {
      enabled: true,
      presetId: 'pondBank',
      quality: 'ultra',
      grassCoverage: 1.48,
      bladeHeight: 0.54,
      bladeWidth: 0.034,
      carexMix: 0.78,
      tuftClumpiness: 0.52,
      windWaveStrength: 0.88,
      primaryColor: '#25663C',
      secondaryColor: '#7EC254',
      grassVarieties: createDefaultGrassVarieties({
        normal: { enabled: true, density: 0.88 },
        carex: { enabled: true, density: 1.25 },
        moss: { enabled: true, density: 1.05 },
        clover: { enabled: true, density: 0.55 },
        deadWeed: { enabled: true, density: 0.32, distribution: 'clumped' },
      }),
      extraProps: [
        { id: 'gx-pond-marigold', kind: 'marshMarigold', enabled: true, density: 1.15 },
        { id: 'gx-pond-lilies', kind: 'waterLilies', enabled: true, density: 1.05 },
        { id: 'gx-pond-horsetail', kind: 'horsetail', enabled: true, density: 0.95 },
        { id: 'gx-pond-cattails', kind: 'cattails', enabled: true, density: 1.05 },
        { id: 'gx-pond-reeds', kind: 'reeds', enabled: true, density: 0.95 },
        { id: 'gx-pond-butterbur', kind: 'butterbur', enabled: true, density: 0.65 },
        { id: 'gx-pond-rocks', kind: 'rocks', enabled: true, density: 0.62 },
      ],
    },
  },
  {
    id: 'goldenWheat',
    label: 'Golden Heritage Wheat',
    subtitle: 'Sunlit billowing wheat & barley spikes with backlit golden awns, daisies & clover',
    category: 'meadow',
    swatch: '#C59A38',
    accentSwatch: '#FFE27A',
    patch: {
      enabled: true,
      presetId: 'goldenWheat',
      quality: 'ultra',
      grassCoverage: 1.65,
      bladeHeight: 0.62,
      bladeWidth: 0.030,
      carexMix: 0.42,
      tuftClumpiness: 0.28,
      windWaveStrength: 1.25,
      primaryColor: '#7EA036',
      secondaryColor: '#F3D463',
      grassVarieties: createDefaultGrassVarieties({
        normal: { enabled: true, density: 0.92 },
        weedy: { enabled: true, density: 1.15 },
        deadWeed: { enabled: true, density: 0.58, distribution: 'even' },
        clover: { enabled: true, density: 0.62 },
      }),
      extraProps: [
        { id: 'gx-wheat-grain', kind: 'wheatGrain', enabled: true, density: 1.38 },
        { id: 'gx-wheat-flowers', kind: 'wildflowers', enabled: true, density: 0.72 },
      ],
    },
  },
  {
    id: 'springWoodland',
    label: 'Spring Bluebell Wood',
    subtitle: 'Dappled forest carpet of violet spires, white wood anemones, ferns & toadstools',
    category: 'glade',
    swatch: '#2C6A3A',
    accentSwatch: '#9B82F3',
    patch: {
      enabled: true,
      presetId: 'springWoodland',
      quality: 'ultra',
      grassCoverage: 1.18,
      bladeHeight: 0.42,
      bladeWidth: 0.030,
      carexMix: 0.34,
      tuftClumpiness: 0.48,
      windWaveStrength: 0.76,
      primaryColor: '#2B6837',
      secondaryColor: '#84CA56',
      grassVarieties: createDefaultGrassVarieties({
        normal: { enabled: true, density: 0.82 },
        clover: { enabled: true, density: 0.92 },
        moss: { enabled: true, density: 1.05 },
        deadWeed: { enabled: true, density: 0.26, distribution: 'clumped' },
      }),
      extraProps: [
        { id: 'gx-spring-lavender', kind: 'lavenderLupine', enabled: true, density: 1.18 },
        { id: 'gx-spring-anemone', kind: 'woodAnemone', enabled: true, density: 1.25 },
        { id: 'gx-spring-ferns', kind: 'ferns', enabled: true, density: 0.88 },
        { id: 'gx-spring-mushrooms', kind: 'mushrooms', enabled: true, density: 0.68 },
      ],
    },
  },
  {
    id: 'primevalFerns',
    label: 'Primeval Fern Hollow',
    subtitle: 'Deep emerald fern fronds, giant butterbur umbrellas, horsetail & mossy mushrooms',
    category: 'glade',
    swatch: '#1B5228',
    accentSwatch: '#6BB840',
    patch: {
      enabled: true,
      presetId: 'primevalFerns',
      quality: 'dense',
      grassCoverage: 0.92,
      bladeHeight: 0.48,
      bladeWidth: 0.034,
      carexMix: 0.52,
      tuftClumpiness: 0.74,
      windWaveStrength: 0.62,
      primaryColor: '#194E25',
      secondaryColor: '#5DA63A',
      grassVarieties: createDefaultGrassVarieties({
        normal: { enabled: true, density: 0.65 },
        carex: { enabled: true, density: 0.85 },
        moss: { enabled: true, density: 1.42 },
        deadWeed: { enabled: true, density: 0.44, distribution: 'clumped' },
      }),
      extraProps: [
        { id: 'gx-hollow-ferns', kind: 'ferns', enabled: true, density: 1.42 },
        { id: 'gx-hollow-butterbur', kind: 'butterbur', enabled: true, density: 1.22 },
        { id: 'gx-hollow-horsetail', kind: 'horsetail', enabled: true, density: 0.82 },
        { id: 'gx-hollow-mushrooms', kind: 'mushrooms', enabled: true, density: 1.05 },
        { id: 'gx-hollow-twigs', kind: 'twigsLeaves', enabled: true, density: 0.92 },
      ],
    },
  },
  {
    id: 'cottageMeadow',
    label: 'Cottage Wildflower Verge',
    subtitle: 'Sun-drenched hayfield of daisies, knapweed, lavender spires, clover & wheat plumes',
    category: 'meadow',
    swatch: '#4FA83B',
    accentSwatch: '#D598F7',
    patch: {
      enabled: true,
      presetId: 'cottageMeadow',
      quality: 'ultra',
      grassCoverage: 1.72,
      bladeHeight: 0.50,
      bladeWidth: 0.029,
      carexMix: 0.36,
      tuftClumpiness: 0.26,
      windWaveStrength: 1.0,
      primaryColor: '#4BA439',
      secondaryColor: '#B8E452',
      grassVarieties: createDefaultGrassVarieties({
        normal: { enabled: true, density: 1.02 },
        weedy: { enabled: true, density: 0.85 },
        clover: { enabled: true, density: 1.12 },
        dandelions: { enabled: true, density: 0.95 },
        deadWeed: { enabled: true, density: 0.34, distribution: 'clumped' },
      }),
      extraProps: [
        { id: 'gx-cottage-flowers', kind: 'wildflowers', enabled: true, density: 1.32 },
        { id: 'gx-cottage-yarrow', kind: 'wildCarrotYarrow', enabled: true, density: 0.92 },
        { id: 'gx-cottage-lavender', kind: 'lavenderLupine', enabled: true, density: 0.98 },
        { id: 'gx-cottage-chicory', kind: 'chicoryBurnet', enabled: true, density: 0.82 },
        { id: 'gx-cottage-wheat', kind: 'wheatGrain', enabled: true, density: 0.68 },
      ],
    },
  },
  {
    id: 'hazelBrambleCopse',
    label: 'Hazel & Bramble Copse',
    subtitle: 'Wild Gruffalo woodland floor with hazel scrub, blackberry brambles, bracken ferns, wild garlic & toadstools',
    category: 'glade',
    swatch: '#225229',
    accentSwatch: '#8DB844',
    patch: {
      enabled: true,
      presetId: 'hazelBrambleCopse',
      quality: 'ultra',
      grassCoverage: 1.15,
      bladeHeight: 0.46,
      bladeWidth: 0.032,
      carexMix: 0.44,
      tuftClumpiness: 0.62,
      windWaveStrength: 0.68,
      primaryColor: '#215028',
      secondaryColor: '#76B546',
      grassVarieties: createDefaultGrassVarieties({
        normal: { enabled: true, density: 0.78 },
        variegatedSedge: { enabled: true, density: 0.75 },
        moss: { enabled: true, density: 1.25 },
        clover: { enabled: true, density: 0.68 },
        deadWeed: { enabled: true, density: 0.42, distribution: 'clumped' },
      }),
      extraProps: [
        { id: 'gx-copse-hazel', kind: 'hazelScrub', enabled: true, density: 0.95 },
        { id: 'gx-copse-bramble', kind: 'blackthornBramble', enabled: true, density: 0.92 },
        { id: 'gx-copse-bracken', kind: 'brackenFern', enabled: true, density: 1.15 },
        { id: 'gx-copse-garlic', kind: 'wildGarlic', enabled: true, density: 1.05 },
        { id: 'gx-copse-mushrooms', kind: 'mushrooms', enabled: true, density: 0.95 },
        { id: 'gx-copse-twigs', kind: 'twigsLeaves', enabled: true, density: 0.88 },
      ],
    },
  },
  {
    id: 'willowBrookPond',
    label: 'Willow Brook & Duckweed',
    subtitle: 'Tranquil willow pond with floating duckweed, frogbit, water lilies, arrowhead, meadowsweet & loosestrife',
    category: 'pond',
    swatch: '#1F6346',
    accentSwatch: '#E88CB2',
    patch: {
      enabled: true,
      presetId: 'willowBrookPond',
      quality: 'ultra',
      grassCoverage: 1.42,
      bladeHeight: 0.56,
      bladeWidth: 0.033,
      carexMix: 0.74,
      tuftClumpiness: 0.5,
      windWaveStrength: 0.84,
      primaryColor: '#22613F',
      secondaryColor: '#82C85B',
      grassVarieties: createDefaultGrassVarieties({
        normal: { enabled: true, density: 0.84 },
        carex: { enabled: true, density: 1.15 },
        variegatedSedge: { enabled: true, density: 0.82 },
        moss: { enabled: true, density: 1.0 },
        deadWeed: { enabled: true, density: 0.28, distribution: 'clumped' },
      }),
      extraProps: [
        { id: 'gx-wb-duckweed', kind: 'duckweedFrogbit', enabled: true, density: 1.2 },
        { id: 'gx-wb-lilies', kind: 'waterLilies', enabled: true, density: 1.0 },
        { id: 'gx-wb-arrowhead', kind: 'arrowheadRush', enabled: true, density: 1.12 },
        { id: 'gx-wb-meadowsweet', kind: 'meadowsweetLoosestrife', enabled: true, density: 1.05 },
        { id: 'gx-wb-marigold', kind: 'marshMarigold', enabled: true, density: 0.92 },
        { id: 'gx-wb-cattails', kind: 'cattails', enabled: true, density: 0.9 },
      ],
    },
  },
  {
    id: 'summerHayfield',
    label: 'High Summer Hayfield',
    subtitle: "Tall golden meadow with Queen Anne's lace, mullein spires, sky-blue chicory, blue fescue & heritage wheat",
    category: 'meadow',
    swatch: '#7BA838',
    accentSwatch: '#8BC4FF',
    patch: {
      enabled: true,
      presetId: 'summerHayfield',
      quality: 'ultra',
      grassCoverage: 1.78,
      bladeHeight: 0.58,
      bladeWidth: 0.030,
      carexMix: 0.44,
      tuftClumpiness: 0.3,
      windWaveStrength: 1.12,
      primaryColor: '#6A9F36',
      secondaryColor: '#E5DC5A',
      grassVarieties: createDefaultGrassVarieties({
        normal: { enabled: true, density: 1.0 },
        weedy: { enabled: true, density: 0.95 },
        blueFescue: { enabled: true, density: 0.78 },
        indianGrass: { enabled: true, density: 0.72 },
        deadWeed: { enabled: true, density: 0.45, distribution: 'even' },
      }),
      extraProps: [
        { id: 'gx-hay-yarrow', kind: 'wildCarrotYarrow', enabled: true, density: 1.2 },
        { id: 'gx-hay-mullein', kind: 'foxgloveMullein', enabled: true, density: 0.88 },
        { id: 'gx-hay-chicory', kind: 'chicoryBurnet', enabled: true, density: 1.1 },
        { id: 'gx-hay-wheat', kind: 'wheatGrain', enabled: true, density: 0.95 },
        { id: 'gx-hay-flowers', kind: 'wildflowers', enabled: true, density: 0.88 },
      ],
    },
  },
  {
    id: 'meadow',
    label: 'Wildflower Meadow',
    subtitle: 'Sunlit meadow grass, weedy wheat, Indian plumes, clover, dandelions & daisies',
    category: 'meadow',
    swatch: '#5AB034',
    accentSwatch: '#FACC15',
    patch: {
      enabled: true,
      presetId: 'meadow',
      quality: 'ultra',
      grassCoverage: 1.75,
      bladeHeight: 0.48,
      bladeWidth: 0.030,
      carexMix: 0.48,
      tuftClumpiness: 0.34,
      windWaveStrength: 1.05,
      primaryColor: '#56A834',
      secondaryColor: '#D5EC4E',
      grassVarieties: createDefaultGrassVarieties({
        normal: { enabled: true, density: 1.0 },
        weedy: { enabled: true, density: 1.1 },
        deadWeed: { enabled: true, density: 0.55, distribution: 'clumped' },
        indianGrass: { enabled: true, density: 0.95 },
        carex: { enabled: true, density: 0.85 },
        clover: { enabled: true, density: 1.05 },
        dandelions: { enabled: true, density: 1.2 },
      }),
      extraProps: [
        { id: 'gx-meadow-wildflowers', kind: 'wildflowers', enabled: true, density: 1.22 },
        { id: 'gx-meadow-wheat', kind: 'wheatGrain', enabled: true, density: 0.48 },
      ],
    },
  },
  {
    id: 'forest',
    label: 'Forest Floor',
    subtitle: 'Dark clumped woodland grass, smooth moss cushions, ferns, anemones & mushrooms',
    category: 'glade',
    swatch: '#1D5426',
    accentSwatch: '#78B838',
    patch: {
      enabled: true,
      presetId: 'forest',
      quality: 'dense',
      grassCoverage: 0.82,
      bladeHeight: 0.46,
      bladeWidth: 0.034,
      carexMix: 0.38,
      tuftClumpiness: 0.84,
      windWaveStrength: 0.65,
      primaryColor: '#1D5426',
      secondaryColor: '#639A32',
      grassVarieties: createDefaultGrassVarieties({
        normal: { enabled: true, density: 0.62 },
        weedy: { enabled: true, density: 0.72 },
        deadWeed: { enabled: true, density: 0.62, distribution: 'clumped' },
        moss: { enabled: true, density: 1.35 },
      }),
      extraProps: [
        { id: 'gx-forest-ferns', kind: 'ferns', enabled: true, density: 1.15 },
        { id: 'gx-forest-mushrooms', kind: 'mushrooms', enabled: true, density: 0.95 },
        { id: 'gx-forest-anemone', kind: 'woodAnemone', enabled: true, density: 0.55 },
        { id: 'gx-forest-twigs', kind: 'twigsLeaves', enabled: true, density: 0.95 },
      ],
    },
  },
  {
    id: 'wetland',
    label: 'Marsh & Reeds',
    subtitle: 'Deep olive-marsh sedge, velvety moss, horsetail, marsh marigolds, reeds & cattails',
    category: 'pond',
    swatch: '#2A613B',
    accentSwatch: '#7D4E2B',
    patch: {
      enabled: true,
      presetId: 'wetland',
      quality: 'dense',
      grassCoverage: 1.35,
      bladeHeight: 0.58,
      bladeWidth: 0.036,
      carexMix: 0.85,
      tuftClumpiness: 0.68,
      windWaveStrength: 0.95,
      primaryColor: '#2A613B',
      secondaryColor: '#7BA348',
      grassVarieties: createDefaultGrassVarieties({
        normal: { enabled: true, density: 0.78 },
        carex: { enabled: true, density: 1.3 },
        moss: { enabled: true, density: 1.1 },
        weedy: { enabled: true, density: 0.65 },
        deadWeed: { enabled: true, density: 0.52, distribution: 'clumped' },
      }),
      extraProps: [
        { id: 'gx-wet-reeds', kind: 'reeds', enabled: true, density: 1.35 },
        { id: 'gx-wet-cattails', kind: 'cattails', enabled: true, density: 1.25 },
        { id: 'gx-wet-horsetail', kind: 'horsetail', enabled: true, density: 0.82 },
        { id: 'gx-wet-marigold', kind: 'marshMarigold', enabled: true, density: 0.72 },
        { id: 'gx-wet-ferns', kind: 'ferns', enabled: true, density: 0.85 },
      ],
    },
  },
  {
    id: 'prairie',
    label: 'Golden Prairie',
    subtitle: 'Tall waving sun-baked heritage wheat gold, Indian plumes & sedge',
    category: 'meadow',
    swatch: '#9B9C32',
    accentSwatch: '#F5DC5C',
    patch: {
      enabled: true,
      presetId: 'prairie',
      quality: 'ultra',
      grassCoverage: 1.85,
      bladeHeight: 0.68,
      bladeWidth: 0.032,
      carexMix: 0.68,
      tuftClumpiness: 0.42,
      windWaveStrength: 1.35,
      primaryColor: '#9B9C32',
      secondaryColor: '#F5DC5C',
      grassVarieties: createDefaultGrassVarieties({
        normal: { enabled: true, density: 0.95 },
        weedy: { enabled: true, density: 1.25 },
        deadWeed: { enabled: true, density: 0.88, distribution: 'clumped' },
        indianGrass: { enabled: true, density: 1.35 },
        carex: { enabled: true, density: 0.95 },
        dandelions: { enabled: true, density: 0.45 },
      }),
      extraProps: [
        { id: 'gx-prairie-wheat', kind: 'wheatGrain', enabled: true, density: 0.95 },
        { id: 'gx-prairie-rocks', kind: 'rocks', enabled: true, density: 0.45 },
      ],
    },
  },
  {
    id: 'cloverGlade',
    label: 'Clover & Daisy Glade',
    subtitle: 'Thick shamrock clover carpet overflowing with daisies, wood anemones & dandelions',
    category: 'glade',
    swatch: '#268F3C',
    accentSwatch: '#FFFFFF',
    patch: {
      enabled: true,
      presetId: 'cloverGlade',
      quality: 'dense',
      grassCoverage: 1.05,
      bladeHeight: 0.34,
      bladeWidth: 0.028,
      carexMix: 0.08,
      tuftClumpiness: 0.16,
      windWaveStrength: 0.7,
      primaryColor: '#268F3C',
      secondaryColor: '#7AE258',
      grassVarieties: createDefaultGrassVarieties({
        normal: { enabled: true, density: 0.68 },
        deadWeed: { enabled: true, density: 0.30, distribution: 'even' },
        clover: { enabled: true, density: 1.45 },
        dandelions: { enabled: true, density: 1.2 },
        moss: { enabled: true, density: 0.55 },
      }),
      extraProps: [
        { id: 'gx-glade-flowers', kind: 'wildflowers', enabled: true, density: 1.35 },
        { id: 'gx-glade-anemones', kind: 'woodAnemone', enabled: true, density: 0.68 },
        { id: 'gx-glade-rocks', kind: 'rocks', enabled: true, density: 0.42 },
      ],
    },
  },
  {
    id: 'lawn',
    label: 'Pristine Lawn',
    subtitle: 'Ultra-short, crisp velvety emerald turf — neatly trimmed',
    category: 'meadow',
    swatch: '#24A33A',
    accentSwatch: '#6EF256',
    patch: {
      enabled: true,
      presetId: 'lawn',
      quality: 'ultra',
      grassCoverage: 2.45,
      bladeHeight: 0.32,
      bladeWidth: 0.026,
      carexMix: 0.0,
      tuftClumpiness: 0.03,
      windWaveStrength: 0.45,
      primaryColor: '#24A33A',
      secondaryColor: '#6EF256',
      grassVarieties: createDefaultGrassVarieties({
        normal: { enabled: true, density: 1.35 },
        deadWeed: { enabled: true, density: 0.22, distribution: 'even' },
      }),
      extraProps: [],
    },
  },
  {
    id: 'scratch',
    label: 'Start from Scratch',
    subtitle: 'Clean slate — tick & mix your own custom grass types & flora below',
    category: 'meadow',
    swatch: '#64748B',
    accentSwatch: '#94A3B8',
    patch: {
      enabled: true,
      presetId: 'scratch',
      quality: 'lush',
      grassCoverage: 1.3,
      bladeHeight: 0.42,
      bladeWidth: 0.028,
      carexMix: 0.12,
      tuftClumpiness: 0.18,
      windWaveStrength: 0.85,
      primaryColor: '#48A042',
      secondaryColor: '#8CD252',
      grassVarieties: createDefaultGrassVarieties({
        normal: { enabled: true, density: 0.95 },
        deadWeed: { enabled: true, density: 0.25, distribution: 'even' },
      }),
      extraProps: [],
    },
  },
];

export function getGrassPresetDef(id?: GrassPresetId | null): GrassPresetDef {
  return GRASS_PRESETS.find((p) => p.id === id) ?? GRASS_PRESETS.find((p) => p.id === 'lawn') ?? GRASS_PRESETS[0];
}

/**
 * Captures an independent style snapshot of the current GrassFieldConfig
 * for storing in customStyleZones[zoneCode] so painted or orange-highlighted
 * grass regions keep their own distinct look & flora mix.
 */
export function snapshotGrassZoneStyle(
  cfg?: Partial<GrassFieldConfig> | null
): Partial<GrassFieldConfig> {
  const presetId: GrassPresetId = cfg?.presetId ?? 'lawn';
  const def = getGrassPresetDef(presetId);
  return {
    presetId,
    quality: cfg?.quality ?? def.patch.quality ?? 'ultra',
    grassCoverage: cfg?.grassCoverage ?? def.patch.grassCoverage ?? 1.8,
    bladeHeight: cfg?.bladeHeight ?? def.patch.bladeHeight ?? 0.38,
    bladeWidth: cfg?.bladeWidth ?? def.patch.bladeWidth ?? 0.028,
    windWaveStrength: cfg?.windWaveStrength ?? def.patch.windWaveStrength ?? 0.9,
    tipGlow: cfg?.tipGlow ?? 0.64,
    primaryColor: cfg?.primaryColor ?? def.patch.primaryColor ?? '#48A042',
    secondaryColor: cfg?.secondaryColor ?? def.patch.secondaryColor ?? '#8CD252',
    mixNoiseScale: cfg?.mixNoiseScale ?? 1.0,
    carexMix: cfg?.carexMix ?? def.patch.carexMix ?? 0.2,
    tuftClumpiness: cfg?.tuftClumpiness ?? def.patch.tuftClumpiness ?? 0.2,
    bladeNoiseStyle: cfg?.bladeNoiseStyle ?? def.patch.bladeNoiseStyle ?? 'veins',
    bladeNoiseStrength: cfg?.bladeNoiseStrength ?? def.patch.bladeNoiseStrength ?? 0.35,
    bladeSheen: cfg?.bladeSheen ?? def.patch.bladeSheen ?? 0.22,
    grassVarieties: resolveGrassVarieties(cfg ?? def.patch).map((v) => ({ ...v })),
    extraProps: resolveGrassExtraProps(cfg ?? def.patch).map((p) => ({ ...p })),
    underlayerCoverage: cfg?.underlayerCoverage ?? 1.0,
  };
}

/**
 * Resolves the effective settings for a specific grass preset (codes 1..7),
 * combining built-in preset defaults with any user overrides saved for that preset.
 */
export function resolveEffectiveGrassPresetConfig(
  presetId: GrassPresetId,
  rootCfg?: Partial<GrassFieldConfig> | null
): GrassFieldConfig {
  const def = getGrassPresetDef(presetId);
  const savedOverride = rootCfg?.presetOverrides?.[presetId];
  const baseQuality = rootCfg?.quality ?? def.patch.quality ?? 'ultra';
  const baseEnabled = rootCfg?.enabled ?? true;
  const isActivePreset = (rootCfg?.presetId ?? 'lawn') === presetId;

  return {
    enabled: baseEnabled,
    quality: baseQuality,
    presetId,
    viewDistance: rootCfg?.viewDistance ?? 116,
    bladeHeight: 0.38,
    bladeWidth: 0.028,
    windWaveStrength: 0.9,
    tipGlow: rootCfg?.tipGlow ?? 0.64,
    interactiveParting: rootCfg?.interactiveParting ?? true,
    primaryColor: '#48A042',
    secondaryColor: '#8CD252',
    mixNoiseScale: rootCfg?.mixNoiseScale ?? 1.0,
    carexMix: 0.2,
    tuftClumpiness: 0.2,
    grassCoverage: 1.8,
    bladeNoiseStyle: rootCfg?.bladeNoiseStyle ?? 'veins',
    bladeNoiseStrength: rootCfg?.bladeNoiseStrength ?? 0.35,
    bladeSheen: rootCfg?.bladeSheen ?? 0.22,
    ...def.patch,
    ...(isActivePreset && rootCfg
      ? {
          ...(typeof rootCfg.bladeWidth === 'number' ? { bladeWidth: rootCfg.bladeWidth } : {}),
          ...(typeof rootCfg.bladeHeight === 'number' ? { bladeHeight: rootCfg.bladeHeight } : {}),
          ...(typeof rootCfg.grassCoverage === 'number' ? { grassCoverage: rootCfg.grassCoverage } : {}),
          ...(typeof rootCfg.tuftClumpiness === 'number' ? { tuftClumpiness: rootCfg.tuftClumpiness } : {}),
          ...(typeof rootCfg.carexMix === 'number' ? { carexMix: rootCfg.carexMix } : {}),
          ...(typeof rootCfg.windWaveStrength === 'number' ? { windWaveStrength: rootCfg.windWaveStrength } : {}),
          ...(rootCfg.primaryColor ? { primaryColor: rootCfg.primaryColor } : {}),
          ...(rootCfg.secondaryColor ? { secondaryColor: rootCfg.secondaryColor } : {}),
          ...(rootCfg.bladeNoiseStyle ? { bladeNoiseStyle: rootCfg.bladeNoiseStyle } : {}),
          ...(typeof rootCfg.bladeNoiseStrength === 'number' ? { bladeNoiseStrength: rootCfg.bladeNoiseStrength } : {}),
          ...(typeof rootCfg.bladeSheen === 'number' ? { bladeSheen: rootCfg.bladeSheen } : {}),
          ...(rootCfg.grassVarieties ? { grassVarieties: rootCfg.grassVarieties } : {}),
          ...(rootCfg.extraProps ? { extraProps: rootCfg.extraProps } : {}),
        }
      : {}),
    ...(savedOverride ?? {}),
    ...(rootCfg?.enabled === false ? { enabled: false } : {}),
  };
}

/**
 * Resolves the effective GrassFieldConfig for any cell code in terrain.grassPresetGrid:
 * - code 0: active/default preset config (used only on brand-new un-zoned terrain before brush edits)
 * - codes 1..7: built-in preset + presetOverrides
 * - codes >= 8: independent immutable per-area style zone stored in rootCfg.customStyleZones[code]
 */
export function resolveGrassZoneConfig(
  code: number,
  rootCfg?: Partial<GrassFieldConfig> | null
): GrassFieldConfig {
  if (code >= 8) {
    const customZone = rootCfg?.customStyleZones?.[code];
    if (customZone) {
      const basePresetId: GrassPresetId = customZone.presetId ?? 'lawn';
      const def = GRASS_PRESETS.find((p) => p.id === basePresetId) ?? GRASS_PRESETS[0];
      return {
        enabled: rootCfg?.enabled ?? true,
        quality: rootCfg?.quality ?? 'ultra',
        presetId: basePresetId,
        viewDistance: rootCfg?.viewDistance ?? 116,
        bladeHeight: 0.42,
        bladeWidth: 0.028,
        windWaveStrength: 0.9,
        tipGlow: rootCfg?.tipGlow ?? 0.64,
        interactiveParting: rootCfg?.interactiveParting ?? true,
        primaryColor: '#48A042',
        secondaryColor: '#8CD252',
        mixNoiseScale: rootCfg?.mixNoiseScale ?? 1.0,
        carexMix: 0.2,
        tuftClumpiness: 0.2,
        grassCoverage: 1.8,
        underlayerOverhang: rootCfg?.underlayerOverhang ?? true,
        underlayerThickness: rootCfg?.underlayerThickness ?? 0.88,
        underlayerContrast: rootCfg?.underlayerContrast ?? 0.92,
        ...def.patch,
        ...customZone,
        ...(rootCfg?.enabled === false ? { enabled: false } : {}),
      };
    }
  }
  const presetId = grassPresetCodeToId(code) ?? rootCfg?.presetId ?? 'lawn';
  return resolveEffectiveGrassPresetConfig(presetId, rootCfg);
}

const GRASS_ZONE_MIN = 8;
const GRASS_ZONE_MAX = 255;
const GRASS_ZONE_SLOTS = GRASS_ZONE_MAX - GRASS_ZONE_MIN + 1;

function canonicalizeGrassZoneSnapshot(snap: Partial<GrassFieldConfig>): string {
  const vars = (snap.grassVarieties ?? []).map((v) => ({
    kind: v.kind,
    enabled: Boolean(v.enabled),
    density: Number((v.density ?? 1).toFixed(3)),
    distribution: v.distribution ?? 'even',
    sizeScale: Number((v.sizeScale ?? 0.78).toFixed(3)),
    sizeVariation: Number((v.sizeVariation ?? 0.5).toFixed(3)),
  }));
  const props = (snap.extraProps ?? [])
    .filter((p) => p.enabled)
    .map((p) => ({
      kind: p.kind,
      density: Number((p.density ?? 1).toFixed(3)),
      sizeScale: Number((p.sizeScale ?? 0.78).toFixed(3)),
      sizeVariation: Number((p.sizeVariation ?? 0.5).toFixed(3)),
    }))
    .sort((a, b) => a.kind.localeCompare(b.kind));
  return JSON.stringify({
    presetId: snap.presetId ?? 'lawn',
    quality: snap.quality ?? 'ultra',
    grassCoverage: Number((snap.grassCoverage ?? 1.8).toFixed(3)),
    bladeHeight: Number((snap.bladeHeight ?? 0.38).toFixed(3)),
    bladeWidth: Number((snap.bladeWidth ?? 0.028).toFixed(4)),
    windWaveStrength: Number((snap.windWaveStrength ?? 0.9).toFixed(3)),
    tipGlow: Number((snap.tipGlow ?? 0.64).toFixed(3)),
    primaryColor: (snap.primaryColor ?? '#48A042').toLowerCase(),
    secondaryColor: (snap.secondaryColor ?? '#8CD252').toLowerCase(),
    mixNoiseScale: Number((snap.mixNoiseScale ?? 1.0).toFixed(3)),
    carexMix: Number((snap.carexMix ?? 0.2).toFixed(3)),
    tuftClumpiness: Number((snap.tuftClumpiness ?? 0.2).toFixed(3)),
    underlayerCoverage: Number((snap.underlayerCoverage ?? 1.0).toFixed(3)),
    vars,
    props,
  });
}

/**
 * Finds an existing custom style zone code (>= 8) whose effective snapshot matches
 * candidateSnap so repeated strokes or additive merges reuse existing codes cleanly.
 */
export function findMatchingGrassZoneCode(
  existingZones: Record<number, Partial<GrassFieldConfig>>,
  candidateSnap: Partial<GrassFieldConfig>,
  preferredCode?: number
): number | null {
  const targetKey = canonicalizeGrassZoneSnapshot(candidateSnap);
  if (
    typeof preferredCode === 'number' &&
    preferredCode >= GRASS_ZONE_MIN &&
    existingZones[preferredCode] &&
    canonicalizeGrassZoneSnapshot(existingZones[preferredCode]) === targetKey
  ) {
    return preferredCode;
  }
  for (const [rawCode, zoneSnap] of Object.entries(existingZones)) {
    const code = Number(rawCode);
    if (!Number.isFinite(code) || code < GRASS_ZONE_MIN || !zoneSnap) continue;
    if (canonicalizeGrassZoneSnapshot(zoneSnap) === targetKey) {
      return code;
    }
  }
  return null;
}

/**
 * Additively layers brushCfg's enabled grass varieties and extra flora ON TOP OF existingCfg
 * without erasing or replacing what was already painted in that terrain cell.
 * - Any grass variety enabled in existingCfg stays enabled; any variety enabled in brushCfg is added/updated.
 * - Any extra plant enabled in existingCfg stays enabled; any extra plant enabled in brushCfg is added/updated.
 * - Blade style (height, width, coverage, colors) updates only when brushCfg includes 'normal' grass;
 *   otherwise existingCfg's blade style is preserved intact.
 */
export function mergeLayeredGrassZone(
  existingCfg: GrassFieldConfig,
  brushCfg: GrassFieldConfig
): GrassFieldConfig {
  const existingVars = resolveGrassVarieties(existingCfg);
  const brushVars = resolveGrassVarieties(brushCfg);
  const brushVarByKind = new Map(brushVars.map((v) => [v.kind, v]));

  const mergedVars = existingVars.map((ev) => {
    const bv = brushVarByKind.get(ev.kind);
    if (bv && bv.enabled) {
      return {
        ...ev,
        enabled: true,
        density: bv.density,
        distribution: bv.distribution ?? ev.distribution,
        ...(typeof bv.sizeScale === 'number' ? { sizeScale: bv.sizeScale } : {}),
        ...(typeof bv.sizeVariation === 'number' ? { sizeVariation: bv.sizeVariation } : {}),
      };
    }
    return { ...ev };
  });

  const existingProps = resolveGrassExtraProps(existingCfg);
  const brushProps = resolveGrassExtraProps(brushCfg);
  const propsByKind = new Map<GrassExtraPropKind, GrassExtraPropSlot>();
  for (const ep of existingProps) {
    if (ep.enabled) {
      propsByKind.set(ep.kind, { ...ep, enabled: true });
    }
  }
  for (const bp of brushProps) {
    if (bp.enabled) {
      const prevSlot = propsByKind.get(bp.kind);
      propsByKind.set(bp.kind, {
        id: prevSlot?.id ?? bp.id,
        kind: bp.kind,
        enabled: true,
        density: bp.density,
        ...(typeof bp.sizeScale === 'number' ? { sizeScale: bp.sizeScale } : {}),
        ...(typeof bp.sizeVariation === 'number' ? { sizeVariation: bp.sizeVariation } : {}),
      });
    }
  }
  const mergedProps = Array.from(propsByKind.values()).sort((a, b) =>
    a.kind.localeCompare(b.kind)
  );

  const brushHasNormal = Boolean(brushVarByKind.get('normal')?.enabled);
  const existingHasNormal = existingVars.some((v) => v.kind === 'normal' && v.enabled);

  return {
    ...existingCfg,
    ...(brushHasNormal || !existingHasNormal
      ? {
          presetId: brushCfg.presetId ?? existingCfg.presetId,
          grassCoverage: brushCfg.grassCoverage ?? existingCfg.grassCoverage,
          bladeHeight: brushCfg.bladeHeight ?? existingCfg.bladeHeight,
          bladeWidth: brushCfg.bladeWidth ?? existingCfg.bladeWidth,
          windWaveStrength: brushCfg.windWaveStrength ?? existingCfg.windWaveStrength,
          tipGlow: brushCfg.tipGlow ?? existingCfg.tipGlow,
          primaryColor: brushCfg.primaryColor ?? existingCfg.primaryColor,
          secondaryColor: brushCfg.secondaryColor ?? existingCfg.secondaryColor,
          mixNoiseScale: brushCfg.mixNoiseScale ?? existingCfg.mixNoiseScale,
          carexMix: brushCfg.carexMix ?? existingCfg.carexMix,
          tuftClumpiness: brushCfg.tuftClumpiness ?? existingCfg.tuftClumpiness,
          underlayerCoverage: Math.max(
            existingCfg.underlayerCoverage ?? 0,
            brushCfg.underlayerCoverage ?? 1.0
          ),
        }
      : {}),
    grassVarieties: mergedVars,
    extraProps: mergedProps,
  };
}

/**
 * Allocates an unused zone code in 8..255 that is not currently stamped on any terrain cell
 * (and preferably not yet present in existingZones).
 */
export function allocateFreshGrassZoneCode(
  grid: number[],
  existingZones: Record<number, Partial<GrassFieldConfig>>,
  preferredStart = GRASS_ZONE_MIN
): number {
  const usedInGrid = new Set<number>();
  for (let i = 0; i < grid.length; i++) {
    const c = grid[i] ?? 0;
    if (c >= GRASS_ZONE_MIN && c <= GRASS_ZONE_MAX) usedInGrid.add(c);
  }
  for (let offset = 0; offset < GRASS_ZONE_SLOTS; offset++) {
    const candidate =
      GRASS_ZONE_MIN +
      ((((preferredStart - GRASS_ZONE_MIN + offset) % GRASS_ZONE_SLOTS) + GRASS_ZONE_SLOTS) %
        GRASS_ZONE_SLOTS);
    if (!usedInGrid.has(candidate) && !existingZones[candidate]) {
      return candidate;
    }
  }
  for (let offset = 0; offset < GRASS_ZONE_SLOTS; offset++) {
    const candidate =
      GRASS_ZONE_MIN +
      ((((preferredStart - GRASS_ZONE_MIN + offset) % GRASS_ZONE_SLOTS) + GRASS_ZONE_SLOTS) %
        GRASS_ZONE_SLOTS);
    if (!usedInGrid.has(candidate)) {
      return candidate;
    }
  }
  // Fallback if all 248 slots are simultaneously stamped on terrain: pick least-used slot
  const counts = new Map<number, number>();
  for (let c = GRASS_ZONE_MIN; c <= GRASS_ZONE_MAX; c++) counts.set(c, 0);
  for (let i = 0; i < grid.length; i++) {
    const c = grid[i] ?? 0;
    if (c >= GRASS_ZONE_MIN && c <= GRASS_ZONE_MAX) counts.set(c, (counts.get(c) ?? 0) + 1);
  }
  let bestCode = GRASS_ZONE_MIN;
  let bestCount = Infinity;
  for (const [c, cnt] of counts.entries()) {
    if (cnt < bestCount) {
      bestCount = cnt;
      bestCode = c;
    }
  }
  return bestCode;
}

/**
 * Freezes all existing grass cells on terrain (including default code 0 lawn cells and
 * legacy preset codes 1..7) into immutable customStyleZones (>= 8) capturing their PREVIOUS look.
 * This ensures changing brush ticks, extra plants, presets, or sliders NEVER auto-adds or
 * auto-deletes grass/plants on already-painted terrain.
 */
export function freezeExistingGrassZones(
  terrain: { size: number; layers: number[]; grassPresetGrid?: number[]; grassUnderlayerGrid?: number[] },
  prevGrass: GrassFieldConfig
): {
  nextPresetGrid: number[];
  nextUnderlayerGrid: number[];
  nextCustomZones: Record<number, Partial<GrassFieldConfig>>;
  prevActiveUsedOnGrid: boolean;
  gridChanged: boolean;
} {
  const totalCells = (terrain.size + 1) * (terrain.size + 1);
  const prevDefaultCov = Math.max(0, Math.min(1, prevGrass.underlayerCoverage ?? 1.0));
  const nextUnderlayerGrid =
    terrain.grassUnderlayerGrid && terrain.grassUnderlayerGrid.length === totalCells
      ? [...terrain.grassUnderlayerGrid]
      : new Array<number>(totalCells).fill(prevDefaultCov);
  const nextPresetGrid =
    terrain.grassPresetGrid && terrain.grassPresetGrid.length === totalCells
      ? [...terrain.grassPresetGrid]
      : new Array<number>(totalCells).fill(0);
  const nextCustomZones: Record<number, Partial<GrassFieldConfig>> = {
    ...(prevGrass.customStyleZones ?? {}),
  };

  let gridChanged = !terrain.grassPresetGrid || terrain.grassPresetGrid.length !== totalCells;
  const migratedCodes = new Map<number, number>();
  let prevActiveUsedOnGrid = false;
  const prevActiveCode = prevGrass.activeZoneCode;

  for (let i = 0; i < totalCells; i++) {
    const layer = terrain.layers[i] ?? 0;
    const c = nextPresetGrid[i] ?? 0;
    const isGrassCell = layer === 0 || layer === 4 || layer === 9 || c > 0;
    if (!isGrassCell) continue;

    if (c === 0) {
      let lockedCode = migratedCodes.get(0);
      if (!lockedCode) {
        lockedCode = allocateFreshGrassZoneCode(nextPresetGrid, nextCustomZones, 8);
        nextCustomZones[lockedCode] = snapshotGrassZoneStyle(prevGrass);
        migratedCodes.set(0, lockedCode);
      }
      nextPresetGrid[i] = lockedCode;
      gridChanged = true;
    } else if (c >= 1 && c <= 7) {
      let lockedCode = migratedCodes.get(c);
      if (!lockedCode) {
        lockedCode = allocateFreshGrassZoneCode(nextPresetGrid, nextCustomZones, 8);
        nextCustomZones[lockedCode] = snapshotGrassZoneStyle(resolveGrassZoneConfig(c, prevGrass));
        migratedCodes.set(c, lockedCode);
      }
      nextPresetGrid[i] = lockedCode;
      gridChanged = true;
    } else if (c >= 8) {
      if (c === prevActiveCode) {
        prevActiveUsedOnGrid = true;
        if (!nextCustomZones[c]) {
          nextCustomZones[c] = snapshotGrassZoneStyle(prevGrass);
        }
      }
    }
  }

  return {
    nextPresetGrid,
    nextUnderlayerGrid,
    nextCustomZones,
    prevActiveUsedOnGrid,
    gridChanged,
  };
}

export interface SavedCustomGrassPreset {
  id: string;
  label: string;
  subtitle: string;
  category: GrassPresetCategory;
  swatch: string;
  accentSwatch: string;
  patch: Partial<GrassFieldConfig>;
  createdAt: number;
}

export const CUSTOM_GRASS_PRESETS_STORAGE_KEY = 'maker.customGrassPresets.v1';
export const CUSTOM_GRASS_PRESETS_CHANGED_EVENT = 'maker-custom-grass-presets-changed';

export function loadCustomGrassPresets(): SavedCustomGrassPreset[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(CUSTOM_GRASS_PRESETS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is SavedCustomGrassPreset =>
        Boolean(
          item &&
            typeof item === 'object' &&
            typeof item.id === 'string' &&
            typeof item.label === 'string' &&
            item.patch &&
            typeof item.patch === 'object'
        )
    );
  } catch {
    return [];
  }
}

function persistCustomGrassPresets(presets: SavedCustomGrassPreset[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(CUSTOM_GRASS_PRESETS_STORAGE_KEY, JSON.stringify(presets));
    window.dispatchEvent(new CustomEvent(CUSTOM_GRASS_PRESETS_CHANGED_EVENT));
  } catch {
    // ignore storage quota errors
  }
}

export function saveCustomGrassPreset(
  label: string,
  category: GrassPresetCategory,
  cfg: GrassFieldConfig
): SavedCustomGrassPreset {
  const cleanLabel = label.trim() || 'My Grass Blend';
  const snapshot = snapshotGrassZoneStyle(cfg);
  const enabledFloraCount =
    (snapshot.grassVarieties?.filter((v) => v.kind !== 'normal' && v.enabled).length ?? 0) +
    (snapshot.extraProps?.filter((e) => e.enabled).length ?? 0);
  const saved: SavedCustomGrassPreset = {
    id: `custom-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    label: cleanLabel,
    subtitle:
      enabledFloraCount > 0
        ? `Saved ${category} blend · ${enabledFloraCount} flora`
        : `Saved ${category} turf blend`,
    category,
    swatch: cfg.primaryColor || '#2E7D32',
    accentSwatch: cfg.secondaryColor || '#A8D84E',
    patch: {
      ...snapshot,
      enabled: true,
    },
    createdAt: Date.now(),
  };
  const existing = loadCustomGrassPresets();
  const next = [saved, ...existing].slice(0, 32);
  persistCustomGrassPresets(next);
  return saved;
}

export function deleteCustomGrassPreset(id: string): SavedCustomGrassPreset[] {
  const next = loadCustomGrassPresets().filter((p) => p.id !== id);
  persistCustomGrassPresets(next);
  return next;
}


