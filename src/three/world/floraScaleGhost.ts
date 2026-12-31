import * as THREE from 'three';
import type {
  FloraScatterSettings,
  GrassExtraPropKind,
  GrassFieldConfig,
  GrassVarietyKind,
  RockSizeClass,
  TerrainBrush,
} from '../../types/maker';
import {
  GRASS_EXTRA_PROP_CATALOG,
  GRASS_VARIETY_CATALOG,
  resolveGrassExtraProps,
  resolveGrassVarieties,
} from '../../utils/terrain/grassEcosystem';
import { resolveFloraScatterSettings } from './rockBuilder';

export type FloraGhostKind =
  | 'tree'
  | 'rock'
  | 'flower'
  | 'plant'
  | 'mushroom'
  | 'custom'
  | 'grassPlume'
  | 'grassTuft'
  | 'mossCushion';

export interface FloraGhostVisualSpec {
  kind: FloraGhostKind;
  /** World-space scale multiplier matching the placed scatter/grass item's real visual dimensions */
  scale: number;
  /** 0 = Same uniform size, 1 = Wide random size spread (±55%) */
  variation: number;
  /** Accent tint hex for the translucent silhouette */
  accentHex: string;
  /** Optional cluster flag (e.g. mushrooms in cluster mode show a trio silhouette) */
  cluster?: boolean;
  /** True when brush is in 1-inch pinpoint single-plant mode */
  pinpoint?: boolean;
}

export type ActiveGrassFloraFocus =
  | { group: 'variety'; kind: GrassVarietyKind }
  | { group: 'extra'; id: string; kind: GrassExtraPropKind };

let activeGrassFloraFocus: ActiveGrassFloraFocus | null = null;
const focusListeners = new Set<() => void>();

export function setActiveGrassFloraFocus(next: ActiveGrassFloraFocus | null): void {
  const same =
    activeGrassFloraFocus === next ||
    (activeGrassFloraFocus !== null &&
      next !== null &&
      activeGrassFloraFocus.group === next.group &&
      activeGrassFloraFocus.kind === next.kind &&
      (activeGrassFloraFocus.group !== 'extra' ||
        (next.group === 'extra' && activeGrassFloraFocus.id === next.id)));
  if (same) return;
  activeGrassFloraFocus = next;
  focusListeners.forEach((fn) => fn());
}

export function getActiveGrassFloraFocus(): ActiveGrassFloraFocus | null {
  return activeGrassFloraFocus;
}

export function subscribeActiveGrassFloraFocus(listener: () => void): () => void {
  focusListeners.add(listener);
  return () => {
    focusListeners.delete(listener);
  };
}

const ALL_ROCK_TIERS: RockSizeClass[] = ['largeBoulder', 'boulder', 'rock', 'pebble'];

function mapGrassVarietyToGhost(
  kind: GrassVarietyKind,
  sizeScale: number,
  sizeVariation: number,
  bladeHeight: number,
  pinpoint: boolean
): FloraGhostVisualSpec {
  const swatch =
    GRASS_VARIETY_CATALOG.find((m) => m.kind === kind)?.swatch ?? '#4ADE80';
  if (kind === 'normal') {
    const hScale = Math.max(0.28, Math.min(2.6, (bladeHeight || 0.38) / 0.42));
    return {
      kind: 'grassTuft',
      scale: hScale,
      variation: 0.25,
      accentHex: swatch,
      pinpoint,
    };
  }
  if (kind === 'indianGrass') {
    return {
      kind: 'grassPlume',
      scale: Math.max(0.15, Math.min(2.5, sizeScale * 1.15)),
      variation: sizeVariation,
      accentHex: swatch,
      pinpoint,
    };
  }
  if (kind === 'weedy') {
    return {
      kind: 'grassPlume',
      scale: Math.max(0.15, Math.min(2.5, sizeScale * 0.92)),
      variation: sizeVariation,
      accentHex: swatch,
      pinpoint,
    };
  }
  if (kind === 'dandelions') {
    return {
      kind: 'flower',
      scale: Math.max(0.15, Math.min(2.5, sizeScale * 0.9)),
      variation: sizeVariation,
      accentHex: swatch,
      pinpoint,
    };
  }
  if (kind === 'clover' || kind === 'moss') {
    return {
      kind: 'mossCushion',
      scale: Math.max(0.15, Math.min(2.5, sizeScale * 0.9)),
      variation: sizeVariation,
      accentHex: swatch,
      pinpoint,
    };
  }
  return {
    kind: 'grassTuft',
    scale: Math.max(0.15, Math.min(2.5, sizeScale * 0.95)),
    variation: sizeVariation,
    accentHex: swatch,
    pinpoint,
  };
}

function mapGrassExtraToGhost(
  kind: GrassExtraPropKind,
  sizeScale: number,
  sizeVariation: number,
  pinpoint: boolean
): FloraGhostVisualSpec {
  const accentHex =
    kind === 'wildflowers' || kind === 'lavenderLupine' || kind === 'foxgloveMullein'
      ? '#F472B6'
      : kind === 'marshMarigold' || kind === 'meadowsweetLoosestrife'
      ? '#FBBF24'
      : kind === 'cattails' || kind === 'wheatGrain' || kind === 'arrowheadRush' || kind === 'reeds'
      ? '#D8C272'
      : kind === 'mushrooms'
      ? '#F97316'
      : kind === 'rocks'
      ? '#CBD5E1'
      : '#4ADE80';

  if (kind === 'mushrooms') {
    return {
      kind: 'mushroom',
      scale: Math.max(0.15, Math.min(2.5, sizeScale * 0.92)),
      variation: sizeVariation,
      accentHex,
      cluster: true,
      pinpoint,
    };
  }
  if (kind === 'rocks') {
    return {
      kind: 'rock',
      scale: Math.max(0.12, Math.min(2.0, sizeScale * 0.42)),
      variation: sizeVariation,
      accentHex,
      pinpoint,
    };
  }
  if (
    kind === 'cattails' ||
    kind === 'reeds' ||
    kind === 'wheatGrain' ||
    kind === 'arrowheadRush' ||
    kind === 'foxgloveMullein' ||
    kind === 'lavenderLupine' ||
    kind === 'meadowsweetLoosestrife'
  ) {
    return {
      kind: 'grassPlume',
      scale: Math.max(
        0.15,
        Math.min(2.5, sizeScale * (kind === 'cattails' || kind === 'foxgloveMullein' ? 1.25 : 1.0))
      ),
      variation: sizeVariation,
      accentHex,
      pinpoint,
    };
  }
  if (
    kind === 'wildflowers' ||
    kind === 'marshMarigold' ||
    kind === 'wildCarrotYarrow' ||
    kind === 'chicoryBurnet' ||
    kind === 'woodAnemone' ||
    kind === 'wildGarlic'
  ) {
    return {
      kind: 'flower',
      scale: Math.max(0.15, Math.min(2.5, sizeScale * 0.98)),
      variation: sizeVariation,
      accentHex,
      pinpoint,
    };
  }
  if (kind === 'waterLilies' || kind === 'duckweedFrogbit' || kind === 'twigsLeaves') {
    return {
      kind: 'mossCushion',
      scale: Math.max(0.15, Math.min(2.5, sizeScale * 0.85)),
      variation: sizeVariation,
      accentHex: kind === 'twigsLeaves' ? '#C08A54' : '#34D399',
      pinpoint,
    };
  }
  if (kind === 'horsetail') {
    return {
      kind: 'grassTuft',
      scale: Math.max(0.15, Math.min(2.5, sizeScale * 0.95)),
      variation: sizeVariation,
      accentHex,
      pinpoint,
    };
  }
  // ferns, brackenFern, butterbur, berryTufts, hazelScrub, blackthornBramble, custom
  return {
    kind: 'plant',
    scale: Math.max(
      0.15,
      Math.min(
        2.5,
        sizeScale * (kind === 'hazelScrub' || kind === 'blackthornBramble' ? 1.35 : 0.98)
      )
    ),
    variation: sizeVariation,
    accentHex,
    pinpoint,
  };
}

/**
 * Resolves the single active Grass Studio plant target (used both for the 3D hover silhouette
 * and for 1-inch pinpoint single-plant placement).
 */
export function resolveActiveGrassStudioTarget(
  grassCfg?: Partial<GrassFieldConfig> | null
): {
  varietyKind?: GrassVarietyKind;
  extraKind?: GrassExtraPropKind;
  sizeScale: number;
  sizeVariation: number;
  bladeHeight: number;
  label: string;
} {
  const varieties = resolveGrassVarieties(grassCfg);
  const extras = resolveGrassExtraProps(grassCfg);
  const bladeHeight = grassCfg?.bladeHeight ?? 0.38;
  const focus = activeGrassFloraFocus;

  if (focus?.group === 'extra') {
    const slot = extras.find((e) => e.id === focus.id) ?? extras.find((e) => e.kind === focus.kind);
    if (slot) {
      const label =
        GRASS_EXTRA_PROP_CATALOG.find((c) => c.kind === slot.kind)?.label ?? slot.kind;
      return {
        extraKind: slot.kind,
        sizeScale: slot.sizeScale ?? 0.78,
        sizeVariation: slot.sizeVariation ?? 0.5,
        bladeHeight,
        label,
      };
    }
  }
  if (focus?.group === 'variety') {
    const slot = varieties.find((v) => v.kind === focus.kind);
    if (slot) {
      const label =
        GRASS_VARIETY_CATALOG.find((c) => c.kind === slot.kind)?.label ?? slot.kind;
      return {
        varietyKind: slot.kind,
        sizeScale: slot.sizeScale ?? 0.78,
        sizeVariation: slot.sizeVariation ?? 0.5,
        bladeHeight,
        label,
      };
    }
  }

  // Fallback: first enabled non-normal variety, then first enabled extra, then normal grass
  const firstEnabledNonNormal = varieties.find((v) => v.enabled && v.kind !== 'normal');
  if (firstEnabledNonNormal) {
    const label =
      GRASS_VARIETY_CATALOG.find((c) => c.kind === firstEnabledNonNormal.kind)?.label ??
      firstEnabledNonNormal.kind;
    return {
      varietyKind: firstEnabledNonNormal.kind,
      sizeScale: firstEnabledNonNormal.sizeScale ?? 0.78,
      sizeVariation: firstEnabledNonNormal.sizeVariation ?? 0.5,
      bladeHeight,
      label,
    };
  }
  const firstEnabledExtra = extras.find((e) => e.enabled);
  if (firstEnabledExtra) {
    const label =
      GRASS_EXTRA_PROP_CATALOG.find((c) => c.kind === firstEnabledExtra.kind)?.label ??
      firstEnabledExtra.kind;
    return {
      extraKind: firstEnabledExtra.kind,
      sizeScale: firstEnabledExtra.sizeScale ?? 0.78,
      sizeVariation: firstEnabledExtra.sizeVariation ?? 0.5,
      bladeHeight,
      label,
    };
  }
  return {
    varietyKind: 'normal',
    sizeScale: 0.78,
    sizeVariation: 0.4,
    bladeHeight,
    label: 'Normal Grass',
  };
}

/**
 * Resolves the active 3D silhouette ghost spec for any flora, rock, or Grass Studio brush.
 * Returns null for non-flora brushes or while erasing.
 */
export function resolveFloraGhostSpec(
  brush: TerrainBrush,
  rawFloraCfg?: Partial<FloraScatterSettings> | null,
  isErasing = false,
  grassCfg?: Partial<GrassFieldConfig> | null,
  brushRadius?: number
): FloraGhostVisualSpec | null {
  if (isErasing) return null;
  const pinpoint = typeof brushRadius === 'number' && brushRadius > 0 && brushRadius <= 0.15;

  if (brush === 'paintGrass') {
    const target = resolveActiveGrassStudioTarget(grassCfg);
    if (target.extraKind) {
      return mapGrassExtraToGhost(
        target.extraKind,
        target.sizeScale,
        target.sizeVariation,
        pinpoint
      );
    }
    return mapGrassVarietyToGhost(
      target.varietyKind ?? 'normal',
      target.sizeScale,
      target.sizeVariation,
      target.bladeHeight,
      pinpoint
    );
  }

  if (
    brush !== 'scatterTree' &&
    brush !== 'scatterRock' &&
    brush !== 'scatterFlower' &&
    brush !== 'scatterPlant' &&
    brush !== 'scatterMushroom' &&
    brush !== 'scatterCustom'
  ) {
    return null;
  }

  const cfg = resolveFloraScatterSettings(rawFloraCfg);

  if (brush === 'scatterTree') {
    return {
      kind: 'tree',
      scale: Math.max(0.15, Math.min(2.5, cfg.trees.sizeScale ?? 0.8)),
      variation: Math.max(0, Math.min(1, cfg.trees.sizeVariation ?? cfg.trees.randomness ?? 0.45)),
      accentHex: '#34D399',
      pinpoint,
    };
  }

  if (brush === 'scatterRock') {
    const activeTiers = ALL_ROCK_TIERS.filter((t) => cfg.rocks.enabledTiers[t]);
    const tiersToMeasure = activeTiers.length > 0 ? activeTiers : (['rock'] as RockSizeClass[]);
    let sumMid = 0;
    for (const tier of tiersToMeasure) {
      const range = cfg.rocks.tierScales[tier];
      sumMid += (range.minSize + range.maxSize) * 0.5;
    }
    const avgTierMid = sumMid / tiersToMeasure.length;
    const rockScale = Math.max(0.15, Math.min(2.5, cfg.rocks.sizeScale ?? 0.72));
    return {
      kind: 'rock',
      scale: Math.max(0.06, avgTierMid * rockScale),
      variation: Math.max(0, Math.min(1, cfg.rocks.sizeVariation ?? 0.45)),
      accentHex: '#E5C675',
      pinpoint,
    };
  }

  if (brush === 'scatterFlower') {
    return {
      kind: 'flower',
      scale: Math.max(0.15, Math.min(2.5, cfg.flowerSizeScale ?? 0.62)),
      variation: Math.max(0, Math.min(1, cfg.flowerSizeVariation ?? 0.45)),
      accentHex: '#F472B6',
      pinpoint,
    };
  }

  if (brush === 'scatterPlant') {
    return {
      kind: 'plant',
      scale: Math.max(0.15, Math.min(2.5, cfg.plantSizeScale ?? 0.62)),
      variation: Math.max(0, Math.min(1, cfg.plantSizeVariation ?? 0.45)),
      accentHex: '#4ADE80',
      pinpoint,
    };
  }

  if (brush === 'scatterMushroom') {
    const mush = cfg.mushrooms;
    const minS = mush?.minSize ?? 0.36;
    const maxS = mush?.maxSize ?? 0.88;
    const midS = Math.max(0.12, (minS + maxS) * 0.5);
    return {
      kind: 'mushroom',
      scale: midS,
      variation: Math.max(0, Math.min(1, mush?.sizeRandomness ?? 0.45)),
      accentHex: '#FBBF24',
      cluster: mush?.growthMode === 'cluster' || mush?.growthMode === 'mixed',
      pinpoint,
    };
  }

  return {
    kind: 'custom',
    scale: Math.max(0.15, Math.min(2.5, cfg.customSizeScale ?? 0.75)),
    variation: Math.max(0, Math.min(1, cfg.customSizeVariation ?? 0.35)),
    accentHex: '#60A5FA',
    pinpoint,
  };
}

/**
 * Lightweight, zero-GC 3D translucent silhouette preview ghost that follows the ground cursor
 * so the user can judge exact placed flora/grass/rock scale next to characters before clicking.
 * All 9 composite silhouettes are pre-built once and switched via visibility + scale.
 */
export class FloraScaleGhostOverlay {
  public readonly group: THREE.Group;

  private readonly bodyMat: THREE.MeshLambertMaterial;
  private readonly rimMat: THREE.MeshBasicMaterial;
  private readonly baseRingMat: THREE.MeshBasicMaterial;
  private readonly maxRingMat: THREE.MeshBasicMaterial;
  private readonly pinpointDotMat: THREE.MeshBasicMaterial;

  private readonly silhouettes: Record<FloraGhostKind, THREE.Group>;
  private readonly mushroomCompanions: THREE.Group;
  private readonly baseFootprintRing: THREE.Mesh;
  private readonly maxSpreadRing: THREE.Mesh;
  private readonly pinpointDot: THREE.Mesh;
  private readonly ownedGeos: THREE.BufferGeometry[] = [];

  private readonly footprintRadii: Record<FloraGhostKind, number> = {
    tree: 1.85,
    rock: 0.74,
    flower: 0.24,
    plant: 0.52,
    mushroom: 0.24,
    custom: 0.58,
    grassPlume: 0.34,
    grassTuft: 0.28,
    mossCushion: 0.36,
  };

  constructor() {
    this.group = new THREE.Group();
    this.group.name = 'FloraScaleGhostOverlay';
    this.group.visible = false;
    this.group.renderOrder = 60;

    // Bright storybook translucent ghost fill + crisp glowing wireframe rim
    this.bodyMat = new THREE.MeshLambertMaterial({
      color: '#4ADE80',
      emissive: '#4ADE80',
      emissiveIntensity: 0.65,
      transparent: true,
      opacity: 0.5,
      depthWrite: false,
      side: THREE.DoubleSide,
    });

    this.rimMat = new THREE.MeshBasicMaterial({
      color: '#F0FDF4',
      transparent: true,
      opacity: 0.45,
      wireframe: true,
      depthWrite: false,
    });

    this.baseRingMat = new THREE.MeshBasicMaterial({
      color: '#4ADE80',
      transparent: true,
      opacity: 0.9,
      side: THREE.DoubleSide,
      depthTest: false,
      depthWrite: false,
    });

    this.maxRingMat = new THREE.MeshBasicMaterial({
      color: '#FDE68A',
      transparent: true,
      opacity: 0.48,
      side: THREE.DoubleSide,
      depthTest: false,
      depthWrite: false,
    });

    this.pinpointDotMat = new THREE.MeshBasicMaterial({
      color: '#FDE68A',
      transparent: true,
      opacity: 0.95,
      side: THREE.DoubleSide,
      depthTest: false,
      depthWrite: false,
    });

    const track = <T extends THREE.BufferGeometry>(g: T): T => {
      this.ownedGeos.push(g);
      return g;
    };

    const makeGhostPart = (geo: THREE.BufferGeometry, x = 0, y = 0, z = 0): THREE.Group => {
      const part = new THREE.Group();
      const fill = new THREE.Mesh(geo, this.bodyMat);
      fill.renderOrder = 60;
      const wire = new THREE.Mesh(geo, this.rimMat);
      wire.renderOrder = 61;
      part.add(fill, wire);
      part.position.set(x, y, z);
      return part;
    };

    // 1. TREE SILHOUETTE (real scale ~6.1m tall at 1.0x)
    const treeGroup = new THREE.Group();
    const trunkGeo = track(new THREE.CylinderGeometry(0.18, 0.36, 3.1, 8, 1));
    trunkGeo.translate(0, 1.55, 0);
    const crownMainGeo = track(new THREE.IcosahedronGeometry(1.72, 1));
    crownMainGeo.scale(1.05, 0.92, 1.05);
    const crownLeftGeo = track(new THREE.IcosahedronGeometry(1.18, 1));
    const crownTopGeo = track(new THREE.IcosahedronGeometry(1.12, 1));
    treeGroup.add(
      makeGhostPart(trunkGeo, 0, 0, 0),
      makeGhostPart(crownMainGeo, 0, 4.15, 0),
      makeGhostPart(crownLeftGeo, -1.05, 3.65, 0.45),
      makeGhostPart(crownTopGeo, 0.85, 4.75, -0.35)
    );
    treeGroup.visible = false;

    // 2. ROCK SILHOUETTE
    const rockGroup = new THREE.Group();
    const mainRockGeo = track(new THREE.DodecahedronGeometry(0.72, 0));
    mainRockGeo.scale(1.12, 0.78, 0.96);
    mainRockGeo.translate(0, 0.46, 0);
    const shoulderRockGeo = track(new THREE.DodecahedronGeometry(0.42, 0));
    shoulderRockGeo.scale(1.05, 0.74, 0.92);
    shoulderRockGeo.translate(0.48, 0.25, 0.22);
    rockGroup.add(makeGhostPart(mainRockGeo), makeGhostPart(shoulderRockGeo));
    rockGroup.visible = false;

    // 3. FLOWER SILHOUETTE (~0.48m tall at 1.0x)
    const flowerGroup = new THREE.Group();
    const stemGeo = track(new THREE.CylinderGeometry(0.016, 0.022, 0.36, 6));
    stemGeo.translate(0, 0.18, 0);
    const leafGeo = track(new THREE.ConeGeometry(0.065, 0.18, 5));
    leafGeo.rotateZ(Math.PI * 0.35);
    const bloomCenterGeo = track(new THREE.SphereGeometry(0.055, 8, 6));
    const petalGeo = track(new THREE.SphereGeometry(0.062, 6, 5));
    petalGeo.scale(1.35, 0.38, 0.78);
    flowerGroup.add(makeGhostPart(stemGeo, 0, 0, 0));
    const leafA = makeGhostPart(leafGeo, 0.07, 0.11, 0);
    const leafB = makeGhostPart(leafGeo, -0.07, 0.13, 0.02);
    leafB.rotation.y = Math.PI;
    flowerGroup.add(leafA, leafB, makeGhostPart(bloomCenterGeo, 0, 0.39, 0));
    for (let p = 0; p < 5; p++) {
      const ang = (p / 5) * Math.PI * 2;
      const petal = makeGhostPart(petalGeo, Math.cos(ang) * 0.095, 0.4, Math.sin(ang) * 0.095);
      petal.rotation.y = -ang;
      flowerGroup.add(petal);
    }
    flowerGroup.visible = false;

    // 4. PLANT / FERN / BUSH SILHOUETTE (~0.72m tall at 1.0x)
    const plantGroup = new THREE.Group();
    const coreGeo = track(new THREE.SphereGeometry(0.24, 8, 6));
    coreGeo.scale(1.1, 0.75, 1.1);
    plantGroup.add(makeGhostPart(coreGeo, 0, 0.22, 0));
    const frondGeo = track(new THREE.ConeGeometry(0.16, 0.68, 5));
    frondGeo.scale(1.0, 1.0, 0.32);
    frondGeo.translate(0, 0.34, 0);
    for (let f = 0; f < 6; f++) {
      const ang = (f / 6) * Math.PI * 2;
      const frond = makeGhostPart(frondGeo, Math.cos(ang) * 0.1, 0.04, Math.sin(ang) * 0.1);
      frond.rotation.y = -ang;
      frond.rotation.z = -0.58;
      plantGroup.add(frond);
    }
    plantGroup.visible = false;

    // 5. MUSHROOM SILHOUETTE
    const mushroomGroup = new THREE.Group();
    const mushStemGeo = track(new THREE.CylinderGeometry(0.055, 0.085, 0.26, 8));
    mushStemGeo.translate(0, 0.13, 0);
    const mushCapGeo = track(
      new THREE.SphereGeometry(0.18, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.58)
    );
    mushCapGeo.scale(1.05, 0.78, 1.05);
    mushroomGroup.add(
      makeGhostPart(mushStemGeo, 0, 0, 0),
      makeGhostPart(mushCapGeo, 0, 0.24, 0)
    );
    const companions = new THREE.Group();
    const miniA = new THREE.Group();
    miniA.add(makeGhostPart(mushStemGeo, 0, 0, 0), makeGhostPart(mushCapGeo, 0, 0.24, 0));
    miniA.position.set(0.18, 0, 0.11);
    miniA.scale.setScalar(0.66);
    miniA.rotation.z = -0.14;
    const miniB = new THREE.Group();
    miniB.add(makeGhostPart(mushStemGeo, 0, 0, 0), makeGhostPart(mushCapGeo, 0, 0.24, 0));
    miniB.position.set(-0.15, 0, 0.12);
    miniB.scale.setScalar(0.52);
    miniB.rotation.z = 0.16;
    companions.add(miniA, miniB);
    companions.visible = false;
    mushroomGroup.add(companions);
    this.mushroomCompanions = companions;
    mushroomGroup.visible = false;

    // 6. CUSTOM GLB SILHOUETTE
    const customGroup = new THREE.Group();
    const plinthGeo = track(new THREE.CylinderGeometry(0.46, 0.54, 0.16, 12));
    plinthGeo.translate(0, 0.08, 0);
    const bodyPropGeo = track(new THREE.OctahedronGeometry(0.55, 1));
    bodyPropGeo.scale(0.88, 1.15, 0.88);
    bodyPropGeo.translate(0, 0.82, 0);
    customGroup.add(makeGhostPart(plinthGeo), makeGhostPart(bodyPropGeo));
    customGroup.visible = false;

    // 7. GRASS PLUME / REED / WHEAT / FOXGLOVE SILHOUETTE (~1.05m tall at 1.0x)
    const plumeGroup = new THREE.Group();
    const stalkGeo = track(new THREE.CylinderGeometry(0.012, 0.022, 0.72, 5));
    stalkGeo.translate(0, 0.36, 0);
    const plumeHeadGeo = track(new THREE.ConeGeometry(0.075, 0.36, 6));
    plumeHeadGeo.translate(0, 0.18, 0);
    const bladeSkirtGeo = track(new THREE.ConeGeometry(0.055, 0.42, 4));
    bladeSkirtGeo.scale(1.0, 1.0, 0.28);
    bladeSkirtGeo.translate(0, 0.21, 0);
    const stalkSpecs: Array<[number, number, number, number, number]> = [
      [0, 0, 0.08, 0.05, 1.04],
      [0.08, 0.05, -0.18, 0.14, 0.92],
      [-0.07, 0.06, 0.22, -0.12, 0.86],
      [0.03, -0.08, -0.12, -0.2, 0.82],
    ];
    for (const [sx, sz, rx, rz, sc] of stalkSpecs) {
      const stalkWrap = new THREE.Group();
      stalkWrap.add(
        makeGhostPart(stalkGeo, 0, 0, 0),
        makeGhostPart(plumeHeadGeo, 0, 0.68, 0)
      );
      stalkWrap.position.set(sx, 0, sz);
      stalkWrap.rotation.set(rx, 0, rz);
      stalkWrap.scale.setScalar(sc);
      plumeGroup.add(stalkWrap);
    }
    for (let b = 0; b < 6; b++) {
      const ang = (b / 6) * Math.PI * 2;
      const skirt = makeGhostPart(bladeSkirtGeo, Math.cos(ang) * 0.05, 0, Math.sin(ang) * 0.05);
      skirt.rotation.y = -ang;
      skirt.rotation.z = -0.52;
      plumeGroup.add(skirt);
    }
    plumeGroup.visible = false;

    // 8. GRASS TUFT / SEDGE / FESCUE SILHOUETTE (~0.52m tall at 1.0x)
    const tuftGroup = new THREE.Group();
    const tuftBladeGeo = track(new THREE.ConeGeometry(0.055, 0.54, 4));
    tuftBladeGeo.scale(1.0, 1.0, 0.26);
    tuftBladeGeo.translate(0, 0.27, 0);
    for (let b = 0; b < 9; b++) {
      const ang = (b / 9) * Math.PI * 2;
      const tilt = b % 2 === 0 ? -0.45 : -0.22;
      const blade = makeGhostPart(
        tuftBladeGeo,
        Math.cos(ang) * 0.04,
        0,
        Math.sin(ang) * 0.04
      );
      blade.rotation.y = -ang;
      blade.rotation.z = tilt;
      blade.scale.setScalar(b % 2 === 0 ? 0.92 : 1.08);
      tuftGroup.add(blade);
    }
    tuftGroup.visible = false;

    // 9. MOSS CUSHION / CLOVER / WATER LILY SILHOUETTE (~0.22m tall at 1.0x)
    const mossGroup = new THREE.Group();
    const cushionMainGeo = track(
      new THREE.SphereGeometry(0.26, 10, 7, 0, Math.PI * 2, 0, Math.PI * 0.55)
    );
    cushionMainGeo.scale(1.15, 0.65, 1.08);
    const cushionSideGeo = track(
      new THREE.SphereGeometry(0.18, 8, 6, 0, Math.PI * 2, 0, Math.PI * 0.55)
    );
    cushionSideGeo.scale(1.1, 0.58, 1.05);
    mossGroup.add(
      makeGhostPart(cushionMainGeo, 0, 0, 0),
      makeGhostPart(cushionSideGeo, 0.2, 0, 0.1),
      makeGhostPart(cushionSideGeo, -0.17, 0, -0.12)
    );
    mossGroup.visible = false;

    this.silhouettes = {
      tree: treeGroup,
      rock: rockGroup,
      flower: flowerGroup,
      plant: plantGroup,
      mushroom: mushroomGroup,
      custom: customGroup,
      grassPlume: plumeGroup,
      grassTuft: tuftGroup,
      mossCushion: mossGroup,
    };

    // Crisp ground footprint ring + outer max-variation ring + pinpoint center dot
    const baseRingGeo = track(new THREE.RingGeometry(0.84, 1.0, 32));
    baseRingGeo.rotateX(-Math.PI / 2);
    this.baseFootprintRing = new THREE.Mesh(baseRingGeo, this.baseRingMat);
    this.baseFootprintRing.position.y = 0.03;
    this.baseFootprintRing.renderOrder = 63;

    const maxRingGeo = track(new THREE.RingGeometry(0.92, 1.0, 32));
    maxRingGeo.rotateX(-Math.PI / 2);
    this.maxSpreadRing = new THREE.Mesh(maxRingGeo, this.maxRingMat);
    this.maxSpreadRing.position.y = 0.025;
    this.maxSpreadRing.renderOrder = 62;
    this.maxSpreadRing.visible = false;

    const pinpointGeo = track(new THREE.CircleGeometry(0.055, 16));
    pinpointGeo.rotateX(-Math.PI / 2);
    this.pinpointDot = new THREE.Mesh(pinpointGeo, this.pinpointDotMat);
    this.pinpointDot.position.y = 0.035;
    this.pinpointDot.renderOrder = 65;
    this.pinpointDot.visible = false;

    this.group.add(
      treeGroup,
      rockGroup,
      flowerGroup,
      plantGroup,
      mushroomGroup,
      customGroup,
      plumeGroup,
      tuftGroup,
      mossGroup,
      this.baseFootprintRing,
      this.maxSpreadRing,
      this.pinpointDot
    );
  }

  public update(x: number, y: number, z: number, spec: FloraGhostVisualSpec | null): void {
    if (!spec) {
      this.clear();
      return;
    }

    this.group.visible = true;
    this.group.position.set(x, y, z);

    this.bodyMat.color.set(spec.accentHex);
    this.bodyMat.emissive.set(spec.accentHex);
    this.baseRingMat.color.set(spec.accentHex);

    (Object.keys(this.silhouettes) as FloraGhostKind[]).forEach((k) => {
      const grp = this.silhouettes[k];
      const active = k === spec.kind;
      grp.visible = active;
      if (active) {
        grp.scale.setScalar(spec.scale);
      }
    });

    if (spec.kind === 'mushroom') {
      this.mushroomCompanions.visible = Boolean(spec.cluster);
    }

    const baseR = Math.max(0.1, this.footprintRadii[spec.kind] * spec.scale);
    this.baseFootprintRing.scale.setScalar(baseR);
    this.pinpointDot.visible = Boolean(spec.pinpoint);

    if (spec.variation > 0.08) {
      const maxR = baseR * (1 + spec.variation * 0.55);
      this.maxSpreadRing.scale.setScalar(maxR);
      this.maxSpreadRing.visible = true;
    } else {
      this.maxSpreadRing.visible = false;
    }
  }

  public clear(): void {
    this.group.visible = false;
  }

  public dispose(): void {
    for (const g of this.ownedGeos) {
      g.dispose();
    }
    this.bodyMat.dispose();
    this.rimMat.dispose();
    this.baseRingMat.dispose();
    this.maxRingMat.dispose();
    this.pinpointDotMat.dispose();
  }
}
