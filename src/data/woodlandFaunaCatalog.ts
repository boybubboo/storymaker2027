import generatedSpecies from './woodlandFaunaGenerated.json';
import type {
  StoryFaunaBehaviorId,
  StoryFaunaCategoryId,
  StoryFaunaConfig,
} from '../types/maker';

export interface WoodlandFaunaBehaviorMeta {
  id: StoryFaunaBehaviorId;
  label: string;
  hint: string;
}

export interface WoodlandFaunaSpeciesMeta {
  id: string;
  animaKey: string;
  name: string;
  latin: string;
  category: StoryFaunaCategoryId;
  habitatTag: string;
  packFile: string;
  packKey: string;
  isInsectPack: boolean;
  animaKind: string;
  nativeMotion: string;
  nativeSpan: number;
  birdHabitat: string | null;
  birdActivity: string | null;
  primaryHex: string;
  secondaryHex: string;
  accentHex: string;
  summary: string;
  /** Supported realistic preset behaviors for this species */
  behaviors: StoryFaunaBehaviorId[];
  defaultBehavior: StoryFaunaBehaviorId;
  defaultCount: number;
  maxCount: number;
  defaultSize: number;
  defaultSpeed: number;
  defaultRadius: number;
  defaultAltitude: number;
  defaultShyness: number;
  defaultActivity: number;
  defaultPauseFrequency: number;
  /** Surface seating type */
  domain: 'ground' | 'air' | 'waterSurface' | 'underwater';
}

interface RawGeneratedSpecies {
  id: string;
  animaKey: string;
  name: string;
  latin: string;
  category: StoryFaunaCategoryId;
  habitatTag: string;
  packFile: string;
  packKey: string;
  isInsectPack: boolean;
  animaKind: string;
  nativeMotion: string;
  nativeSpan: number;
  birdHabitat: string | null;
  birdActivity: string | null;
  domain: 'ground' | 'air' | 'waterSurface' | 'underwater';
  primaryHex: string;
  secondaryHex: string;
  accentHex: string;
}

export const WOODLAND_FAUNA_CATEGORIES: Array<{
  id: StoryFaunaCategoryId;
  label: string;
  hint: string;
}> = [
  { id: 'insects', label: 'Insects', hint: '75 beetles, ants, bees, dragonflies, butterflies, snails & twilight bugs' },
  { id: 'birds', label: 'Birds', hint: '47 woodland songbirds, woodpeckers, owls, raptors, waterbirds & gamebirds' },
  { id: 'water', label: 'Water', hint: '14 freshwater fish, frogs, salamanders, otter & riverbank mammals' },
  { id: 'land', label: 'Land', hint: '48 deer, boars, foxes, squirrels, rabbits, hedgehogs, mustelids & reptiles' },
];

export const FAUNA_BEHAVIOR_META: Record<StoryFaunaBehaviorId, WoodlandFaunaBehaviorMeta> = {
  crawl: { id: 'crawl', label: 'Crawl', hint: 'Steady surface crawl with articulated leg or body waves' },
  scurry: { id: 'scurry', label: 'Scurry', hint: 'Quick darting bursts broken up by alert pauses' },
  trail: { id: 'trail', label: 'Trail', hint: 'Follow an organic looping foraging trail along the ground' },
  hover: { id: 'hover', label: 'Hover', hint: 'Poised mid-air hover with subtle drift & quick repositions' },
  forage: { id: 'forage', label: 'Forage', hint: 'Wander slowly between spots pausing to peck, sniff, or feed' },
  patrol: { id: 'patrol', label: 'Patrol', hint: 'Smooth curved loops across its home territory' },
  dart: { id: 'dart', label: 'Dart', hint: 'Crisp stop-and-go dashes between resting points' },
  flutter: { id: 'flutter', label: 'Flutter', hint: 'Light drifting figure-8 wingbeats through sunbeams' },
  land: { id: 'land', label: 'Land & Pause', hint: 'Flutter between flowers or mossy spots, resting briefly' },
  skim: { id: 'skim', label: 'Skim', hint: 'Glide across calm pond water in crisp push-and-coast strokes' },
  glow: { id: 'glow', label: 'Soft Glow', hint: 'Slow twilight motion with warm pulsing bioluminescent lantern' },
  rest: { id: 'rest', label: 'Rest', hint: 'Mostly still with gentle breathing, bobbing, or head turns' },
  perch: { id: 'perch', label: 'Perch & Hop', hint: 'Stay low around a spot hopping and tilting head curiously' },
  flock: { id: 'flock', label: 'Flock', hint: 'Cohesive curved group flight with gentle banking' },
  soar: { id: 'soar', label: 'Soar', hint: 'Wide lazy thermal circles high above the glade' },
  scatter: { id: 'scatter', label: 'Scatter', hint: 'Energetic bursting flight outward then regrouping' },
  climb: { id: 'climb', label: 'Trunk Hop', hint: 'Buoyant bounding hops and tight spiral swoops' },
  school: { id: 'school', label: 'School', hint: 'Synchronized freshwater fish weaving inside water bounds' },
  swim: { id: 'swim', label: 'Swim', hint: 'Smooth undulating glide staying inside the stream or pond' },
  hop: { id: 'hop', label: 'Hop', hint: 'Playful crouched leaps with natural pause between jumps' },
  startle: { id: 'startle', label: 'Alert & Shy', hint: 'Calm until a character steps close, then darts away' },
  graze: { id: 'graze', label: 'Graze', hint: 'Slow meadow steps with frequent head-dipping nibbles' },
  freeze: { id: 'freeze', label: 'Freeze', hint: 'Stay motionless watching intently with subtle ear twitches' },
  bound: { id: 'bound', label: 'Bound', hint: 'Long athletic arcing leaps across open clearings' },
  wander: { id: 'wander', label: 'Wander', hint: 'Relaxed woodland roaming inside its home circle' },
  curl: { id: 'curl', label: 'Curl Up', hint: 'Tuck down low and breathe softly when disturbed' },
  sleep: { id: 'sleep', label: 'Sleep', hint: 'Cozy curled rest with slow gentle breathing rise' },
  prowl: { id: 'prowl', label: 'Prowl', hint: 'Low cautious sneaking arcs with watchful pauses' },
  pounce: { id: 'pounce', label: 'Pounce', hint: 'Low stalk crouch followed by sudden springy hops' },
  bask: { id: 'bask', label: 'Sun Bask', hint: 'Warm motionless sunbathing interrupted by quick darts' },
  slither: { id: 'slither', label: 'Slither', hint: 'Continuous lateral S-wave winding across moss and grass' },
  glide: { id: 'glide', label: 'Glide', hint: 'Smooth flowing glide across water, moss, or air currents' },
  trot: { id: 'trot', label: 'Trot', hint: 'Brisk rhythmic woodland trot across open clearings' },
};

function deriveSpeciesConfig(raw: RawGeneratedSpecies): WoodlandFaunaSpeciesMeta {
  const m = raw.nativeMotion;
  const k = raw.animaKey;
  let behaviors: StoryFaunaBehaviorId[] = ['wander', 'forage', 'rest'];
  let defaultBehavior: StoryFaunaBehaviorId = 'wander';
  let defaultCount = 1;
  let maxCount = 8;
  let defaultSpeed = 0.95;
  let defaultRadius = 3.2;
  let defaultAltitude = 0;
  let defaultShyness = 0.55;
  let defaultActivity = 0.7;
  let defaultPauseFrequency = 0.4;
  let summary = `Real sculpted ${raw.name.toLowerCase()}${raw.latin ? ` (${raw.latin})` : ''} with native animaJS kinematics.`;

  if (raw.category === 'insects') {
    if (m === 'flutter') {
      behaviors = ['flutter', 'land', 'patrol', 'scatter'];
      defaultBehavior = 'flutter';
      defaultCount = 4;
      maxCount = 16;
      defaultSpeed = 0.9;
      defaultRadius = 3.4;
      defaultAltitude = 1.25;
      defaultShyness = 0.6;
      defaultPauseFrequency = 0.45;
      summary = `Sculpted butterfly (${raw.latin || raw.habitatTag}) with articulated wing strokes and flower visits.`;
    } else if (m === 'flower' || m === 'forage' || m === 'feeding' || m === 'hover') {
      behaviors = ['forage', 'hover', 'patrol', 'land'];
      defaultBehavior = m === 'hover' ? 'hover' : 'forage';
      defaultCount = 4;
      maxCount = 16;
      defaultRadius = 2.8;
      defaultAltitude = 1.05;
      defaultShyness = 0.25;
      summary = `Sculpted nectar pollinator (${raw.latin || raw.habitatTag}) with native wing-stroke flight.`;
    } else if (m === 'patrol' || m === 'dart' || m === 'search' || m === 'drift' || m === 'sally' || m === 'lace' || m === 'silk' || m === 'reed' || m === 'roof' || m === 'swarm') {
      behaviors = ['patrol', 'dart', 'hover', 'land'];
      defaultBehavior = m === 'dart' ? 'dart' : m === 'drift' || m === 'swarm' ? 'hover' : 'patrol';
      defaultCount = m === 'swarm' ? 8 : 3;
      maxCount = m === 'swarm' ? 24 : 14;
      defaultRadius = 3.4;
      defaultAltitude = 1.35;
      defaultSpeed = m === 'dart' ? 1.2 : 1.0;
      summary = `Articulated flying insect (${raw.latin || raw.habitatTag}) with real four-wing or two-wing kinematics.`;
    } else if (m === 'skate' || m === 'skim') {
      behaviors = ['skim', 'dart', 'glide', 'rest'];
      defaultBehavior = 'skim';
      defaultCount = 4;
      maxCount = 14;
      defaultRadius = 2.6;
      defaultAltitude = 0.02;
      defaultSpeed = 1.1;
      summary = `Water-surface skimming insect (${raw.latin || raw.habitatTag}) with push-and-coast rowing.`;
    } else if (m === 'dive') {
      behaviors = ['swim', 'dart', 'patrol'];
      defaultBehavior = 'swim';
      defaultCount = 3;
      maxCount = 12;
      defaultRadius = 2.2;
      defaultAltitude = -0.15;
      summary = `Aquatic diving beetle (${raw.latin || raw.habitatTag}) with synchronized rowing paddles.`;
    } else if (m === 'glow' || m === 'glimmer' || m === 'signal') {
      behaviors = ['glow', 'crawl', 'rest'];
      defaultBehavior = 'glow';
      defaultCount = 5;
      maxCount = 18;
      defaultSpeed = 0.55;
      defaultRadius = 2.2;
      defaultShyness = 0.15;
      summary = `Bioluminescent woodland insect (${raw.latin || raw.habitatTag}) with pulsing twilight glow.`;
    } else if (m === 'trail') {
      behaviors = ['trail', 'scurry', 'crawl'];
      defaultBehavior = 'trail';
      defaultCount = 8;
      maxCount = 24;
      defaultSpeed = 1.05;
      defaultRadius = 2.5;
      defaultShyness = 0.2;
      defaultActivity = 0.9;
      defaultPauseFrequency = 0.15;
      summary = `Six-legged foraging insect (${raw.latin || raw.habitatTag}) with tripod gait along woodland trails.`;
    } else if (m === 'glide') {
      behaviors = ['glide', 'crawl', 'rest'];
      defaultBehavior = 'glide';
      defaultCount = 2;
      maxCount = 10;
      defaultSpeed = 0.35;
      defaultRadius = 1.4;
      defaultActivity = 0.35;
      defaultPauseFrequency = 0.5;
      summary = `Skinned gastropod (${raw.latin || raw.habitatTag}) with undulating glide and bobbing eye-stalks.`;
    } else if (m === 'leap' || m === 'jump' || m === 'spring') {
      behaviors = ['hop', 'crawl', 'scurry', 'rest'];
      defaultBehavior = 'hop';
      defaultCount = 3;
      maxCount = 12;
      defaultSpeed = 1.05;
      defaultRadius = 2.4;
      summary = `Spring-legged meadow insect (${raw.latin || raw.habitatTag}) with articulated hops and crawls.`;
    } else if (m === 'burrow') {
      behaviors = ['crawl', 'slither', 'rest'];
      defaultBehavior = 'crawl';
      defaultCount = 3;
      maxCount = 10;
      defaultSpeed = 0.45;
      defaultRadius = 1.4;
      summary = `Soil-dwelling earthworm (${raw.latin || raw.habitatTag}) with rhythmic burrowing waves.`;
    } else {
      behaviors = ['crawl', 'scurry', 'forage', 'rest'];
      defaultBehavior = m === 'scurry' ? 'scurry' : 'crawl';
      defaultCount = 3;
      maxCount = 14;
      defaultSpeed = m === 'scurry' ? 1.15 : 0.85;
      defaultRadius = 2.2;
      summary = `Articulated woodland insect (${raw.latin || raw.habitatTag}) with six-legged tripod crawling.`;
    }
  } else if (raw.category === 'birds') {
    defaultCount = raw.packKey === 'raptors' ? 1 : raw.packKey === 'waterbirds' ? 2 : raw.packKey === 'gamebirds' ? 2 : 2;
    maxCount = raw.packKey === 'raptors' ? 4 : 18;
    defaultShyness = 0.65;
    if (raw.birdActivity === 'swim') {
      behaviors = ['swim', 'glide', 'forage', 'rest', 'patrol'];
      defaultBehavior = 'swim';
      defaultAltitude = 0.02;
      defaultRadius = 3.8;
      defaultSpeed = 0.72;
      summary = `Sculpted waterfowl (${raw.latin || raw.habitatTag}) gliding smoothly with paddle strokes.`;
    } else if (raw.packKey === 'raptors') {
      behaviors = ['soar', 'glide', 'hover', 'patrol', 'perch'];
      defaultBehavior = k.includes('owl') ? 'soar' : k === 'kestrel' ? 'hover' : 'soar';
      defaultAltitude = 5.2;
      defaultRadius = 8.5;
      defaultSpeed = 0.82;
      summary = `Broad-winged woodland raptor (${raw.latin || raw.habitatTag}) with articulated wingbeats and soaring glides.`;
    } else if (raw.birdActivity === 'flight') {
      behaviors = ['flock', 'soar', 'patrol', 'glide', 'scatter'];
      defaultBehavior = 'patrol';
      defaultAltitude = 4.2;
      defaultRadius = 7.0;
      defaultSpeed = 1.05;
      summary = `Sculpted woodland bird (${raw.latin || raw.habitatTag}) with blended flight wingbeats.`;
    } else if (raw.birdHabitat === 'wade') {
      behaviors = ['forage', 'wander', 'rest', 'soar'];
      defaultBehavior = 'forage';
      defaultAltitude = 0;
      defaultRadius = 4.2;
      defaultSpeed = 0.7;
      summary = `Long-legged riverside wader (${raw.latin || raw.habitatTag}) with articulated stride and neck strike.`;
    } else if (raw.birdHabitat === 'ground') {
      behaviors = ['forage', 'perch', 'wander', 'flock', 'startle'];
      defaultBehavior = 'forage';
      defaultAltitude = 0;
      defaultRadius = 3.8;
      defaultSpeed = 0.9;
      summary = `Ground-foraging woodland bird (${raw.latin || raw.habitatTag}) with hopping and flapping takeoffs.`;
    } else {
      behaviors = ['perch', 'forage', 'flutter', 'flock', 'startle'];
      defaultBehavior = k.includes('woodpecker') ? 'patrol' : 'perch';
      defaultAltitude = raw.domain === 'air' ? 2.6 : 0;
      defaultRadius = 4.2;
      defaultSpeed = 0.95;
      summary = `Articulated woodland songbird (${raw.latin || raw.habitatTag}) with blended wing and hop kinematics.`;
    }
  } else if (raw.category === 'water') {
    if (raw.animaKind === 'fish') {
      behaviors = ['school', 'swim', 'patrol', 'dart'];
      defaultBehavior = m === 'school' ? 'school' : 'swim';
      defaultCount = k === 'european-eel' ? 1 : k === 'stickleback' ? 6 : 4;
      maxCount = k === 'european-eel' ? 4 : 20;
      defaultRadius = 3.0;
      defaultAltitude = -0.2;
      defaultSpeed = 0.95;
      defaultShyness = 0.65;
      summary = `Skinned freshwater fish (${raw.latin || raw.habitatTag}) with spine undulation and fin rays.`;
    } else if (m === 'hop') {
      behaviors = ['hop', 'rest', 'startle', 'swim'];
      defaultBehavior = 'hop';
      defaultCount = 2;
      maxCount = 8;
      defaultRadius = 2.2;
      defaultSpeed = 0.85;
      defaultShyness = 0.72;
      defaultPauseFrequency = 0.58;
      summary = `Articulated amphibian (${raw.latin || raw.habitatTag}) with crouched leaps and resting breaths.`;
    } else if (m === 'crawl') {
      behaviors = ['crawl', 'forage', 'rest', 'swim'];
      defaultBehavior = 'crawl';
      defaultCount = 1;
      maxCount = 6;
      defaultRadius = 2.0;
      defaultSpeed = 0.62;
      summary = `Sculpted salamander (${raw.latin || raw.habitatTag}) with lateral body wave and articulated tail.`;
    } else {
      behaviors = ['swim', 'glide', 'forage', 'wander', 'rest'];
      defaultBehavior = 'swim';
      defaultCount = 1;
      maxCount = 5;
      defaultRadius = 3.4;
      defaultAltitude = 0.02;
      defaultSpeed = 0.8;
      summary = `Semi-aquatic riverbank mammal (${raw.latin || raw.habitatTag}) swimming and foraging along water edges.`;
    }
  } else {
    // Land mammals & reptiles
    if (m === 'slither') {
      behaviors = ['slither', 'patrol', 'bask', 'rest'];
      defaultBehavior = 'slither';
      defaultCount = 1;
      maxCount = 4;
      defaultRadius = 3.2;
      defaultSpeed = 0.72;
      summary = `Skinned woodland reptile (${raw.latin || raw.habitatTag}) with continuous sinusoidal slithering.`;
    } else if (m === 'scuttle') {
      behaviors = ['bask', 'scurry', 'startle', 'crawl'];
      defaultBehavior = 'bask';
      defaultCount = 1;
      maxCount = 5;
      defaultRadius = 2.2;
      defaultSpeed = 1.15;
      defaultPauseFrequency = 0.6;
      summary = `Skinned woodland lizard (${raw.latin || raw.habitatTag}) basking and darting across warm stones.`;
    } else if (m === 'hawking') {
      behaviors = ['patrol', 'dart', 'glide', 'soar'];
      defaultBehavior = 'patrol';
      defaultCount = 2;
      maxCount = 8;
      defaultAltitude = 3.2;
      defaultRadius = 5.5;
      defaultSpeed = 1.15;
      summary = `Skinned twilight bat (${raw.latin || raw.habitatTag}) hawking insects on articulated wings.`;
    } else if (m === 'hoof') {
      behaviors = ['graze', 'wander', 'trot', 'freeze', 'startle', 'rest'];
      defaultBehavior = 'graze';
      defaultCount = 1;
      maxCount = 5;
      defaultRadius = 7.5;
      defaultSpeed = 0.82;
      defaultShyness = 0.84;
      defaultPauseFrequency = 0.5;
      summary = `Skinned woodland ungulate (${raw.latin || raw.habitatTag}) with full hoofed gait cycles.`;
    } else if (m === 'stride') {
      behaviors = ['prowl', 'trot', 'wander', 'pounce', 'rest', 'startle'];
      defaultBehavior = 'prowl';
      defaultCount = 1;
      maxCount = 3;
      defaultRadius = 6.2;
      defaultSpeed = 0.92;
      defaultShyness = 0.72;
      summary = `Skinned forest carnivore (${raw.latin || raw.habitatTag}) with smooth quadruped stride and pounce.`;
    } else if (m === 'prowl') {
      behaviors = ['prowl', 'wander', 'forage', 'trot', 'rest'];
      defaultBehavior = 'prowl';
      defaultCount = 1;
      maxCount = 4;
      defaultRadius = 4.2;
      defaultSpeed = 0.9;
      summary = `Skinned woodland mustelid (${raw.latin || raw.habitatTag}) with sinuous low-slung prowling.`;
    } else if (m === 'bound') {
      behaviors = ['bound', 'hop', 'graze', 'freeze', 'startle'];
      defaultBehavior = 'bound';
      defaultCount = k.includes('rabbit') || k.includes('kit') ? 2 : 1;
      maxCount = 8;
      defaultRadius = 4.6;
      defaultSpeed = 1.05;
      defaultShyness = 0.8;
      summary = `Skinned bounding mammal (${raw.latin || raw.habitatTag}) with springy arcs and alert freezes.`;
    } else if (m === 'amble' || m === 'dig' || m === 'creep') {
      behaviors = ['forage', 'wander', 'scurry', 'curl', 'sleep', 'rest'];
      defaultBehavior = k === 'hedgehog' ? 'forage' : 'wander';
      defaultCount = k === 'wood-mouse' ? 2 : 1;
      maxCount = 8;
      defaultRadius = 2.6;
      defaultSpeed = m === 'creep' ? 1.15 : 0.65;
      summary = `Skinned small woodland mammal (${raw.latin || raw.habitatTag}) with natural foraging locomotion.`;
    }
  }

  return {
    id: raw.id,
    animaKey: raw.animaKey,
    name: raw.name,
    latin: raw.latin,
    category: raw.category,
    habitatTag: raw.habitatTag,
    packFile: raw.packFile,
    packKey: raw.packKey,
    isInsectPack: raw.isInsectPack,
    animaKind: raw.animaKind,
    nativeMotion: raw.nativeMotion,
    nativeSpan: raw.nativeSpan,
    birdHabitat: raw.birdHabitat,
    birdActivity: raw.birdActivity,
    primaryHex: raw.primaryHex,
    secondaryHex: raw.secondaryHex,
    accentHex: raw.accentHex,
    summary,
    behaviors,
    defaultBehavior,
    defaultCount,
    maxCount,
    defaultSize: 1.0,
    defaultSpeed,
    defaultRadius,
    defaultAltitude,
    defaultShyness,
    defaultActivity,
    defaultPauseFrequency,
    domain: raw.domain,
  };
}

export const WOODLAND_FAUNA_CATALOG: WoodlandFaunaSpeciesMeta[] = (
  generatedSpecies as RawGeneratedSpecies[]
).map(deriveSpeciesConfig);

const SPECIES_MAP = new Map<string, WoodlandFaunaSpeciesMeta>(
  WOODLAND_FAUNA_CATALOG.map((s) => [s.id, s])
);

/** Map older placeholder species IDs to their real sculpted animaJS counterparts */
const LEGACY_ALIASES: Record<string, string> = {
  woodlandAnt: 'ant',
  groundBeetle: 'ground-beetle',
  woodButterfly: 'peacock',
  pondSkater: 'water-strider',
  glowWorm: 'glow-worm',
  romanSnail: 'roman-snail',
  redSlug: 'red-slug',
  greatTit: 'great-tit',
  woodpecker: 'great-spotted-woodpecker',
  barnOwl: 'barn-owl',
  songbirdFlock: 'starling',
  brownTrout: 'brown-trout',
  riverRoach: 'roach',
  europeanEel: 'european-eel',
  mallardDuck: 'mallard',
  pondFrog: 'common-frog',
  fireSalamander: 'fire-salamander',
  pondNewt: 'fire-salamander',
  redSquirrel: 'red-squirrel',
  woodRabbit: 'wild-rabbit',
  europeanHare: 'brown-hare',
  woodMouse: 'wood-mouse',
  dormouse: 'edible-dormouse',
  redFox: 'red-fox',
  roeDeer: 'roe-deer',
  forestLizard: 'sand-lizard',
  grassSnake: 'grass-snake',
};

export function resolveWoodlandFaunaId(speciesId?: string): string {
  if (!speciesId) return 'robin';
  if (SPECIES_MAP.has(speciesId)) return speciesId;
  return LEGACY_ALIASES[speciesId] || 'robin';
}

export function getWoodlandFaunaMeta(speciesId?: string): WoodlandFaunaSpeciesMeta {
  const resolved = resolveWoodlandFaunaId(speciesId);
  return SPECIES_MAP.get(resolved) || WOODLAND_FAUNA_CATALOG[0];
}

export function createDefaultFaunaConfig(speciesId: string): StoryFaunaConfig {
  const meta = getWoodlandFaunaMeta(speciesId);
  return {
    speciesId: meta.id,
    category: meta.category,
    behavior: meta.defaultBehavior,
    count: meta.defaultCount,
    size: meta.defaultSize,
    sizeVariation: 0.25,
    speed: meta.defaultSpeed,
    wanderRadius: meta.defaultRadius,
    altitude: meta.defaultAltitude,
    activity: meta.defaultActivity,
    shyness: meta.defaultShyness,
    pauseFrequency: meta.defaultPauseFrequency,
    cueNonce: 0,
  };
}
