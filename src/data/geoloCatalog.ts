import type {
  GeoloCliffLineKind,
  GeoloFormationForm,
  GeoloFormationKind,
  GeoloGorgeMaterial,
  GeoloOutcropForm,
  GeoloRock,
  GeoloSoilPreset,
  GeoloStoneKind,
  GeoloStoneSurface,
} from '../types/maker';

export interface GeoloFormationEntry {
  kind: GeoloFormationKind;
  form: GeoloFormationForm;
  label: string;
  tag: string;
  defaultRock: GeoloRock;
  processLabel: string;
  defaultProcess: number;
  desc: string;
  swatch: string;
}

export interface GeoloRockOption {
  id: GeoloRock;
  label: string;
  swatch: string;
  note: string;
}

export interface GeoloSurfaceOption {
  id: GeoloStoneSurface | 'none';
  label: string;
  swatch: string;
  note: string;
}

export interface GeoloSoilHorizonVisual {
  label: string;
  color: string;
  ratio: number;
}

export interface GeoloSoilPresetEntry {
  id: GeoloSoilPreset;
  label: string;
  tag: string;
  desc: string;
  horizons: GeoloSoilHorizonVisual[];
}

export const GEOLO_ROCK_OPTIONS: GeoloRockOption[] = [
  { id: 'sandstone', label: 'Sandstone', swatch: '#C9A477', note: 'Warm bedded grit' },
  { id: 'gohrisch', label: 'Gohrisch', swatch: '#B59B7E', note: 'Elbe layered rock' },
  { id: 'limestone', label: 'Limestone', swatch: '#C8C2B4', note: 'Pale karst strata' },
  { id: 'granite', label: 'Granite', swatch: '#9E9B97', note: 'Coarse crystalline' },
  { id: 'basalt', label: 'Basalt', swatch: '#4B4E54', note: 'Dark volcanic' },
  { id: 'concretion', label: 'Concretion', swatch: '#947E66', note: 'Mineral nodule' },
  { id: 'badland', label: 'Badland', swatch: '#B97852', note: 'Iron clay-stone' },
  { id: 'karst', label: 'Karst', swatch: '#B6B4AC', note: 'Fluted lime' },
  { id: 'tufa', label: 'Tufa', swatch: '#BFA98B', note: 'Porous spring rock' },
];

export const GEOLO_STONE_SURFACES: GeoloSurfaceOption[] = [
  { id: 'none', label: 'Lithology Only', swatch: '#8E9690', note: 'Base rock shader' },
  { id: 'gneiss', label: 'Gneiss', swatch: '#8E8B84', note: 'Banded metamorphic' },
  { id: 'slate', label: 'Slate', swatch: '#565D66', note: 'Cleaved dark plate' },
  { id: 'marble', label: 'Marble', swatch: '#E2DDD5', note: 'Veined calcite' },
  { id: 'feldspar', label: 'Feldspar', swatch: '#C79B8C', note: 'Pink crystal grain' },
  { id: 'dune', label: 'Dune Sand', swatch: '#D6B682', note: 'Cross-bedded sand' },
  { id: 'travertine', label: 'Travertine', swatch: '#D8C7A8', note: 'Spring-banded' },
  { id: 'lava', label: 'Lava', swatch: '#3C3938', note: 'Vesicular dark crust' },
  { id: 'conglomerate', label: 'Conglomerate', swatch: '#9E8D78', note: 'Embedded pebbles' },
  { id: 'laterite', label: 'Laterite', swatch: '#A3583E', note: 'Iron-rich rust' },
  { id: 'varnish', label: 'Desert Varnish', swatch: '#5B493E', note: 'Manganese sheen' },
];

export const GEOLO_GORGE_MATERIALS: {
  id: GeoloGorgeMaterial;
  label: string;
  swatch: string;
  note: string;
}[] = [
  { id: 'gohrisch', label: 'Gohrisch Gorge', swatch: '#B59B7E', note: 'Elbe canyon joints' },
  { id: 'sandstone', label: 'Sandstone Gorge', swatch: '#C9A477', note: 'Bedded river walls' },
  { id: 'limestone', label: 'Limestone Gorge', swatch: '#C8C2B4', note: 'Pale karst canyon' },
];

export const GEOLO_CLIFF_LINE_KINDS: {
  id: GeoloCliffLineKind;
  label: string;
  swatch: string;
  note: string;
}[] = [
  { id: 'sandstone', label: 'Sandstone Cut', swatch: '#C9A477', note: 'Stepped overhang ledges' },
  { id: 'loess', label: 'Loess Bank', swatch: '#C5AD7D', note: 'Soft undercut riverbank' },
  { id: 'chalk', label: 'Chalk Cliff', swatch: '#E2DFD5', note: 'Pale fractured bluff' },
  { id: 'slate', label: 'Slate Edge', swatch: '#5A616A', note: 'Sheared angled plates' },
];

export const GEOLO_OUTCROP_FORMS: {
  id: GeoloOutcropForm;
  label: string;
  note: string;
}[] = [
  { id: 'wall', label: 'Wall', note: 'Vertical rock face' },
  { id: 'shelf', label: 'Shelf', note: 'Flat overhanging ledge' },
  { id: 'pillar', label: 'Pillar', note: 'Standalone rock column' },
  { id: 'alcove', label: 'Alcove', note: 'Hollowed overhang nook' },
];

export const GEOLO_STONE_KINDS: {
  id: GeoloStoneKind;
  label: string;
  note: string;
}[] = [
  { id: 'boulder', label: 'Boulder', note: 'Rounded mass' },
  { id: 'talus', label: 'Talus', note: 'Angular cliff fall' },
  { id: 'slab', label: 'Slab', note: 'Flat split plate' },
  { id: 'field', label: 'Fieldstone', note: 'Natural surface rock' },
  { id: 'pebble', label: 'Pebble', note: 'River-worn cobble' },
  { id: 'chip', label: 'Chip', note: 'Sharp fracture shard' },
  { id: 'menhir', label: 'Menhir', note: 'Upright standing stone' },
  { id: 'capstone', label: 'Capstone', note: 'Broad flat topper' },
  { id: 'drum', label: 'Drum', note: 'Column block segment' },
];

export const GEOLO_SOIL_PRESETS: GeoloSoilPresetEntry[] = [
  {
    id: 'forestBrownEarth',
    label: 'Forest Brown Earth',
    tag: 'GeoloJS · Soil Profile',
    desc: 'Rich woodland turf, humus topsoil, clay loam over weathered rock',
    horizons: [
      { label: 'Turf', color: '#4E7A3A', ratio: 0.12 },
      { label: 'Topsoil', color: '#5A402A', ratio: 0.24 },
      { label: 'Clay', color: '#8C623D', ratio: 0.28 },
      { label: 'Weathered Rock', color: '#7E7265', ratio: 0.2 },
      { label: 'Bedrock', color: '#595854', ratio: 0.16 },
    ],
  },
  {
    id: 'riverTerrace',
    label: 'River Terrace',
    tag: 'GeoloJS · Soil Profile',
    desc: 'Alluvial bank silt layered above river-washed gravel and cobble',
    horizons: [
      { label: 'Turf', color: '#5B8441', ratio: 0.1 },
      { label: 'Topsoil', color: '#694F35', ratio: 0.18 },
      { label: 'Sand', color: '#C2A373', ratio: 0.26 },
      { label: 'Gravel', color: '#8B8579', ratio: 0.3 },
      { label: 'Clay', color: '#76614A', ratio: 0.16 },
    ],
  },
  {
    id: 'loessOverGravel',
    label: 'Loess Over Gravel',
    tag: 'GeoloJS · Soil Profile',
    desc: 'Deep wind-blown golden silt over coarse valley gravel bed',
    horizons: [
      { label: 'Turf', color: '#6B8B42', ratio: 0.1 },
      { label: 'Topsoil', color: '#775C3B', ratio: 0.16 },
      { label: 'Loess', color: '#C9B17E', ratio: 0.44 },
      { label: 'Gravel', color: '#8F887B', ratio: 0.3 },
    ],
  },
  {
    id: 'clayOverChalk',
    label: 'Clay Over Chalk',
    tag: 'GeoloJS · Soil Profile',
    desc: 'Red-brown clay mantle capping pale fractured chalk bedrock',
    horizons: [
      { label: 'Turf', color: '#567E3B', ratio: 0.1 },
      { label: 'Clay', color: '#8F593A', ratio: 0.36 },
      { label: 'Weathered Chalk', color: '#CFCBC0', ratio: 0.2 },
      { label: 'Chalk', color: '#E6E3DA', ratio: 0.34 },
    ],
  },
];

export const GEOLO_FORMATION_GROUPS: {
  kind: GeoloFormationKind;
  label: string;
  smallType: string;
  accent: string;
}[] = [
  { kind: 'landform', label: 'Landforms', smallType: '9 shapes', accent: '#C9A477' },
  { kind: 'arch', label: 'Natural Arches', smallType: '3 spans', accent: '#D49A6A' },
  { kind: 'hoodoo', label: 'Hoodoos', smallType: '4 spires', accent: '#B97852' },
  { kind: 'basalt', label: 'Basalt', smallType: '3 volcanic', accent: '#6B7280' },
  { kind: 'concretion', label: 'Concretions', smallType: '3 nodules', accent: '#947E66' },
  { kind: 'tsingy', label: 'Tsingy', smallType: '3 karst', accent: '#A8B2AA' },
  { kind: 'tufa', label: 'Tufa', smallType: '3 porous', accent: '#BFA98B' },
];

export const GEOLO_FORMATIONS: GeoloFormationEntry[] = [
  // Landforms (9)
  {
    kind: 'landform',
    form: 'fold',
    label: 'Folded Strata',
    tag: 'Landform · sandstone',
    defaultRock: 'sandstone',
    processLabel: 'Erosion',
    defaultProcess: 0.55,
    desc: 'Bent geological bedding arch',
    swatch: '#C9A477',
  },
  {
    kind: 'landform',
    form: 'tafoni',
    label: 'Tafoni Cave Rock',
    tag: 'Landform · sandstone',
    defaultRock: 'sandstone',
    processLabel: 'Erosion',
    defaultProcess: 0.62,
    desc: 'Honeycomb weathered hollows',
    swatch: '#BE9668',
  },
  {
    kind: 'landform',
    form: 'graniteTor',
    label: 'Granite Tor',
    tag: 'Landform · granite',
    defaultRock: 'granite',
    processLabel: 'Erosion',
    defaultProcess: 0.58,
    desc: 'Stacked rounded crest boulders',
    swatch: '#9E9B97',
  },
  {
    kind: 'landform',
    form: 'talus',
    label: 'Talus Apron',
    tag: 'Landform · limestone',
    defaultRock: 'limestone',
    processLabel: 'Erosion',
    defaultProcess: 0.64,
    desc: 'Cliff head with scree fan',
    swatch: '#C8C2B4',
  },
  {
    kind: 'landform',
    form: 'pavement',
    label: 'Karst Pavement',
    tag: 'Landform · karst',
    defaultRock: 'karst',
    processLabel: 'Erosion',
    defaultProcess: 0.56,
    desc: 'Fissured limestone clints',
    swatch: '#B6B4AC',
  },
  {
    kind: 'landform',
    form: 'mesa',
    label: 'Stepped Mesa',
    tag: 'Landform · badland',
    defaultRock: 'badland',
    processLabel: 'Erosion',
    defaultProcess: 0.6,
    desc: 'Flat caprock over clay slopes',
    swatch: '#B97852',
  },
  {
    kind: 'landform',
    form: 'seaStack',
    label: 'Basalt Stack',
    tag: 'Landform · basalt',
    defaultRock: 'basalt',
    processLabel: 'Erosion',
    defaultProcess: 0.6,
    desc: 'Wave-cut vertical rock pillar',
    swatch: '#575B62',
  },
  {
    kind: 'landform',
    form: 'rocheMoutonnee',
    label: 'Glacial Dome',
    tag: 'Landform · granite',
    defaultRock: 'granite',
    processLabel: 'Erosion',
    defaultProcess: 0.54,
    desc: 'Smooth back, plucked lee face',
    swatch: '#8F8D89',
  },
  {
    kind: 'landform',
    form: 'potholes',
    label: 'River Potholes',
    tag: 'Landform · basalt',
    defaultRock: 'basalt',
    processLabel: 'Erosion',
    defaultProcess: 0.65,
    desc: 'Swirl-carved bedrock bowls',
    swatch: '#5B5F66',
  },
  // Natural Arches (3)
  {
    kind: 'arch',
    form: 'gate',
    label: 'Stone Gate',
    tag: 'Arch · gohrisch',
    defaultRock: 'gohrisch',
    processLabel: 'Erosion',
    defaultProcess: 0.55,
    desc: 'Tall Elbe sandstone portal',
    swatch: '#B59B7E',
  },
  {
    kind: 'arch',
    form: 'bridge',
    label: 'Natural Bridge',
    tag: 'Arch · sandstone',
    defaultRock: 'sandstone',
    processLabel: 'Erosion',
    defaultProcess: 0.52,
    desc: 'Wide canyon-spanning arch',
    swatch: '#C9A477',
  },
  {
    kind: 'arch',
    form: 'seaArch',
    label: 'Sea Arch',
    tag: 'Arch · limestone',
    defaultRock: 'limestone',
    processLabel: 'Erosion',
    defaultProcess: 0.58,
    desc: 'Undercut pale cliff tunnel',
    swatch: '#C8C2B4',
  },
  // Hoodoos (4)
  {
    kind: 'hoodoo',
    form: 'spires',
    label: 'Hoodoo Spires',
    tag: 'Hoodoo · badland',
    defaultRock: 'badland',
    processLabel: 'Erosion',
    defaultProcess: 0.55,
    desc: 'Clustered capped rock towers',
    swatch: '#B97852',
  },
  {
    kind: 'hoodoo',
    form: 'goblins',
    label: 'Stone Goblins',
    tag: 'Hoodoo · badland',
    defaultRock: 'badland',
    processLabel: 'Erosion',
    defaultProcess: 0.6,
    desc: 'Squat whimsical balanced caps',
    swatch: '#C0835D',
  },
  {
    kind: 'hoodoo',
    form: 'chimneys',
    label: 'Fairy Chimneys',
    tag: 'Hoodoo · badland',
    defaultRock: 'badland',
    processLabel: 'Erosion',
    defaultProcess: 0.5,
    desc: 'Tall fluted earth pillars',
    swatch: '#AD6E4A',
  },
  {
    kind: 'hoodoo',
    form: 'mushroom',
    label: 'Mushroom Rock',
    tag: 'Hoodoo · badland',
    defaultRock: 'badland',
    processLabel: 'Erosion',
    defaultProcess: 0.62,
    desc: 'Wide cap on slender stem',
    swatch: '#C58A60',
  },
  // Basalt (3)
  {
    kind: 'basalt',
    form: 'organ',
    label: 'Basalt Organ',
    tag: 'Basalt · volcanic',
    defaultRock: 'basalt',
    processLabel: 'Cooling',
    defaultProcess: 0.35,
    desc: 'Tall vertical hex column cliff',
    swatch: '#4B4E54',
  },
  {
    kind: 'basalt',
    form: 'rosette',
    label: 'Basalt Rosette',
    tag: 'Basalt · volcanic',
    defaultRock: 'basalt',
    processLabel: 'Cooling',
    defaultProcess: 0.45,
    desc: 'Radiating fan of hex columns',
    swatch: '#575B62',
  },
  {
    kind: 'basalt',
    form: 'causeway',
    label: 'Hex Causeway',
    tag: 'Basalt · volcanic',
    defaultRock: 'basalt',
    processLabel: 'Cooling',
    defaultProcess: 0.3,
    desc: 'Stepped polygonal stepping shelf',
    swatch: '#636870',
  },
  // Concretions (3)
  {
    kind: 'concretion',
    form: 'whole',
    label: 'Whole Nodule',
    tag: 'Concretion · round',
    defaultRock: 'concretion',
    processLabel: 'Shrinkage',
    defaultProcess: 0.4,
    desc: 'Layered spherical stone orb',
    swatch: '#947E66',
  },
  {
    kind: 'concretion',
    form: 'split',
    label: 'Septarian Split',
    tag: 'Concretion · cracked',
    defaultRock: 'concretion',
    processLabel: 'Shrinkage',
    defaultProcess: 0.65,
    desc: 'Split nodule showing inner veins',
    swatch: '#A4886A',
  },
  {
    kind: 'concretion',
    form: 'trovant',
    label: 'Trovant Cluster',
    tag: 'Concretion · growth',
    defaultRock: 'concretion',
    processLabel: 'Growth',
    defaultProcess: 0.55,
    desc: 'Merged bulbous stone domes',
    swatch: '#8A765F',
  },
  // Tsingy (3)
  {
    kind: 'tsingy',
    form: 'corridor',
    label: 'Blade Corridor',
    tag: 'Tsingy · karst',
    defaultRock: 'karst',
    processLabel: 'Rain',
    defaultProcess: 0.6,
    desc: 'Knife-sharp canyon pass',
    swatch: '#A8B2AA',
  },
  {
    kind: 'tsingy',
    form: 'maze',
    label: 'Karst Maze',
    tag: 'Tsingy · karst',
    defaultRock: 'karst',
    processLabel: 'Rain',
    defaultProcess: 0.65,
    desc: 'Fluted pinnacle labyrinth',
    swatch: '#B2BBB4',
  },
  {
    kind: 'tsingy',
    form: 'blade',
    label: 'Single Blade',
    tag: 'Tsingy · karst',
    defaultRock: 'karst',
    processLabel: 'Rain',
    defaultProcess: 0.55,
    desc: 'Sharp rain-carved fin',
    swatch: '#9DA7A0',
  },
  // Tufa (3)
  {
    kind: 'tufa',
    form: 'lump',
    label: 'Tufa Lump',
    tag: 'Tufa · porous',
    defaultRock: 'tufa',
    processLabel: 'Porosity',
    defaultProcess: 0.5,
    desc: 'Moss-friendly spongy boulder',
    swatch: '#BFA98B',
  },
  {
    kind: 'tufa',
    form: 'pillar',
    label: 'Tufa Pillar',
    tag: 'Tufa · porous',
    defaultRock: 'tufa',
    processLabel: 'Porosity',
    defaultProcess: 0.55,
    desc: 'Mineral-dripped tower',
    swatch: '#C7B293',
  },
  {
    kind: 'tufa',
    form: 'ledge',
    label: 'Cascade Ledge',
    tag: 'Tufa · porous',
    defaultRock: 'tufa',
    processLabel: 'Porosity',
    defaultProcess: 0.5,
    desc: 'Flat waterfall lip shelf',
    swatch: '#B59E7F',
  },
];

export function findGeoloFormationEntry(
  kind: GeoloFormationKind,
  form: GeoloFormationForm
): GeoloFormationEntry {
  return (
    GEOLO_FORMATIONS.find((f) => f.kind === kind && f.form === form) ??
    GEOLO_FORMATIONS[0]
  );
}
