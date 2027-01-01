import * as THREE from 'three';
import { MeshPhysicalNodeMaterial, MeshStandardNodeMaterial } from 'three/webgpu';
import {
  Fn,
  abs,
  attribute,
  clamp,
  color,
  cos,
  dot,
  float,
  max,
  min,
  mix,
  modelWorldMatrix,
  normalLocal,
  normalWorld,
  normalize,
  positionLocal,
  positionWorld,
  pow,
  sin,
  smoothstep,
  texture,
  transformNormalToView,
  uniform,
  uv,
  vec3,
  vec4,
} from 'three/tsl';
import type {
  TerrainData,
  WaterBankStyle,
  WaterEcosystemPropKind,
  WaterMakerConfig,
} from '../../types/maker';
import {
  IslandTerrain,
  createDefaultWaterMakerConfig,
  getTerrainRadius,
  resolveWaterEcosystemProps,
  sampleTerrainHeight,
} from '../../utils/terrain';
import {
  asIslandFloatUniformNode,
  registerWaterDepthObstacles,
  type WaterDepthObstacle,
} from './waterAndMaterials';
import {
  attachGroundAnchoredSway,
  createOrganicCattailVariantParts,
  getSharedCattailVelvetTextures,
} from '../world/grassEcosystemProps';
import {
  MOSS_LICHEN_TYPE_META,
  getMossTextureBundle,
} from '../world/mossLichenPainter';
import { getSilvanGruffaloBarkTextures } from '../foliage/silvanOakBuilder';
import {
  createDragonflyBodyAndWingGeometries,
  createMossyDriftwoodGeometry,
  createRiverPebbleGeometry,
  createSculptedWildflowerVariantGeometry,
  createStreamBoulderGeometry,
  getSharedDragonflyTextures,
  getSharedRiverRockTextures,
} from './streamPropDetails';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

function prepGeoForColorMerge(
  src: THREE.BufferGeometry,
  colorHex: string
): THREE.BufferGeometry {
  const g = src.index ? src.toNonIndexed() : src.clone();
  for (const attr of Object.keys(g.attributes)) {
    if (attr !== 'position' && attr !== 'normal') {
      g.deleteAttribute(attr);
    }
  }
  if (!g.getAttribute('normal')) g.computeVertexNormals();
  const c = new THREE.Color(colorHex);
  const count = g.attributes.position.count;
  const cols = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    cols[i * 3] = c.r;
    cols[i * 3 + 1] = c.g;
    cols[i * 3 + 2] = c.b;
  }
  g.setAttribute('color', new THREE.BufferAttribute(cols, 3));
  return g;
}

function createLilypadGeometry(withFlower: boolean): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  // Notched organic lilypad disc
  const segs = 16;
  const startAng = 0.22;
  const spanAng = Math.PI * 2 - 0.44;
  const positions: number[] = [];
  const normals: number[] = [];
  const colors: number[] = [];
  const padCenterCol = new THREE.Color('#2E6E36');
  const padEdgeCol = new THREE.Color('#4E9A48');

  for (let i = 0; i < segs; i++) {
    const a0 = startAng + (i / segs) * spanAng;
    const a1 = startAng + ((i + 1) / segs) * spanAng;
    const r0 = 0.36 * (0.94 + Math.sin(a0 * 3) * 0.06);
    const r1 = 0.36 * (0.94 + Math.sin(a1 * 3) * 0.06);
    // Slightly upturned rim
    positions.push(
      0, 0.0, 0,
      Math.cos(a1) * r1, 0.018, Math.sin(a1) * r1,
      Math.cos(a0) * r0, 0.018, Math.sin(a0) * r0
    );
    normals.push(0, 1, 0, 0, 1, 0, 0, 1, 0);
    colors.push(
      padCenterCol.r, padCenterCol.g, padCenterCol.b,
      padEdgeCol.r, padEdgeCol.g, padEdgeCol.b,
      padEdgeCol.r, padEdgeCol.g, padEdgeCol.b
    );
  }
  const padGeo = new THREE.BufferGeometry();
  padGeo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  padGeo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  padGeo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  parts.push(padGeo);

  if (withFlower) {
    // Delicate multi-petal water lily blossom + golden stamen center
    const petalCount = 7;
    for (let p = 0; p < petalCount; p++) {
      const a = (p / petalCount) * Math.PI * 2;
      const pet = new THREE.ConeGeometry(0.055, 0.14, 4);
      pet.scale(1.0, 1.0, 0.45);
      pet.rotateX(Math.PI * 0.34);
      pet.rotateY(a);
      pet.translate(Math.sin(a) * 0.06, 0.06, Math.cos(a) * 0.06);
      parts.push(prepGeoForColorMerge(pet, p % 2 === 0 ? '#F9A8D4' : '#FCE7F3'));
      pet.dispose();
    }
    const core = new THREE.SphereGeometry(0.042, 6, 5);
    core.translate(0, 0.06, 0);
    parts.push(prepGeoForColorMerge(core, '#FACC15'));
    core.dispose();
  }

  const merged = mergeGeometries(parts, false) ?? padGeo;
  parts.forEach((p) => {
    if (p !== merged) p.dispose();
  });
  return merged;
}

function createDuckweedClusterGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const offsets: Array<[number, number, number]> = [
    [0, 0, 0.14],
    [0.16, 0.08, 0.1],
    [-0.14, 0.11, 0.11],
    [0.09, -0.15, 0.09],
    [-0.12, -0.1, 0.08],
    [0.24, -0.05, 0.07],
  ];
  for (let i = 0; i < offsets.length; i++) {
    const [ox, oz, r] = offsets[i];
    const disc = new THREE.CircleGeometry(r, 7);
    disc.rotateX(-Math.PI / 2);
    disc.translate(ox, 0.004 * (i % 2), oz);
    parts.push(
      prepGeoForColorMerge(disc, i % 2 === 0 ? '#74A83B' : '#96C44A')
    );
    disc.dispose();
  }
  const merged = mergeGeometries(parts, false) ?? parts[0];
  parts.forEach((p) => {
    if (p !== merged) p.dispose();
  });
  return merged;
}

function createCloverPatchGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const sprigs: Array<[number, number, number, number]> = [
    [0.0, 0.0, 0.09, 0.0],
    [0.11, 0.06, 0.075, 1.1],
    [-0.09, 0.08, 0.08, 2.3],
    [0.05, -0.1, 0.07, 4.1],
    [-0.1, -0.07, 0.075, 5.2],
  ];
  for (let s = 0; s < sprigs.length; s++) {
    const [sx, sz, h, yaw] = sprigs[s];
    const stem = new THREE.CylinderGeometry(0.0028, 0.0036, h, 4);
    stem.translate(sx, h * 0.5, sz);
    parts.push(prepGeoForColorMerge(stem, '#3A7432'));
    stem.dispose();

    // 3 heart-rounded clover leaflets radiating around top of petiole
    for (let lf = 0; lf < 3; lf++) {
      const a = yaw + (lf / 3) * Math.PI * 2;
      const leaf = new THREE.CircleGeometry(0.036, 7);
      leaf.scale(1.0, 0.88, 1.0);
      leaf.rotateX(-Math.PI * 0.44);
      leaf.rotateY(a);
      leaf.translate(sx + Math.sin(a) * 0.029, h + 0.004, sz + Math.cos(a) * 0.029);
      parts.push(
        prepGeoForColorMerge(leaf, lf === 0 ? '#3E843B' : lf === 1 ? '#4E9847' : '#357435')
      );
      leaf.dispose();
    }
  }
  const merged = mergeGeometries(parts, false) ?? parts[0];
  parts.forEach((p) => {
    if (p !== merged) p.dispose();
  });
  return merged;
}

function createRibbonTuftGeometry(
  bladeCount: number,
  height: number,
  width: number,
  lean: number,
  segs = 6,
  variant = 0
): THREE.BufferGeometry {
  const actualSegs = Math.max(5, segs);
  const positions: number[] = [];
  const indices: number[] = [];
  let vertOffset = 0;

  for (let b = 0; b < bladeCount; b++) {
    const seed = b * 3.17 + variant * 7.43;
    const j1 = Math.sin(seed * 1.9) * 0.5 + 0.5;
    const j2 = Math.cos(seed * 2.7 + 1.1) * 0.5 + 0.5;
    const j3 = Math.sin(seed * 4.3 + 2.4);

    const ang = (b / bladeCount) * Math.PI * 2 + (j1 - 0.5) * 0.55 + variant * 0.8;
    const leanOut = lean * (0.68 + j2 * 0.52);
    const bladeH = height * (0.74 + j1 * 0.42);
    const bladeW = width * (0.78 + j2 * 0.4);
    const twistRad = j3 * 0.42;
    const latWave = j3 * 0.032 * height;
    const droop = j2 > 0.45 ? (j2 - 0.45) * 0.34 : 0;
    const radOff = 0.015 + j1 * 0.04;
    const ox = Math.cos(ang + 0.35) * radOff;
    const oz = Math.sin(ang + 0.35) * radOff;

    const evalPt = (t: number) => {
      const curAng = ang + twistRad * (t * t * (1.35 - 0.35 * t));
      const cosA = Math.cos(curAng);
      const sinA = Math.sin(curAng);
      const sideX = -sinA;
      const sideZ = cosA;

      // Smooth sheath-to-point taper (pointed tip at t=1 instead of flat square stub)
      const sheath = THREE.MathUtils.lerp(0.62, 1.0, THREE.MathUtils.smoothstep(t, 0.0, 0.22));
      const tipTaper = Math.pow(Math.max(0, 1.0 - t), 0.72);
      const halfW = t >= 0.999 ? 0.0 : bladeW * sheath * (0.1 + 0.9 * tipTaper);

      const archCurve = t * t * (1.55 - 0.55 * t);
      let y = t * bladeH;
      let out = archCurve * leanOut;
      if (droop > 0) {
        const dt = THREE.MathUtils.smoothstep(t, 0.45, 1.0);
        y -= dt * dt * droop * bladeH;
        out += dt * droop * bladeH * 0.48;
        if (t > 0.05) y = Math.max(0.018, y);
      }
      const swayLat = Math.sin(t * Math.PI * 1.15) * latWave * t;
      const cx = ox + cosA * out + sideX * swayLat;
      const cz = oz + sinA * out + sideZ * swayLat;
      return { cx, y, cz, sideX, sideZ, halfW };
    };

    for (let s = 0; s < actualSegs; s++) {
      const t = s / actualSegs;
      const p = evalPt(t);
      positions.push(p.cx - p.sideX * p.halfW, p.y, p.cz - p.sideZ * p.halfW);
      positions.push(p.cx + p.sideX * p.halfW, p.y, p.cz + p.sideZ * p.halfW);
    }
    const tipP = evalPt(1.0);
    const tipIdx = vertOffset + actualSegs * 2;
    positions.push(tipP.cx, tipP.y, tipP.cz);

    for (let s = 0; s < actualSegs - 1; s++) {
      const r0 = vertOffset + s * 2;
      const r1 = r0 + 2;
      indices.push(r0, r0 + 1, r1, r0 + 1, r1 + 1, r1);
    }
    const lastRow = vertOffset + (actualSegs - 1) * 2;
    indices.push(lastRow, lastRow + 1, tipIdx);

    vertOffset += actualSegs * 2 + 1;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function createCoralClusterGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const branchSpecs: Array<[number, number, number, number, number]> = [
    [0, 0, 0.58, 0.12, 0.0],
    [0.14, 0.08, 0.48, 0.42, 0.6],
    [-0.14, 0.06, 0.46, -0.45, 2.2],
    [0.05, -0.14, 0.42, 0.38, 4.1],
    [-0.08, -0.1, 0.36, -0.35, 5.2],
  ];
  for (let i = 0; i < branchSpecs.length; i++) {
    const [ox, oz, h, tilt, rotY] = branchSpecs[i];
    const br = new THREE.CylinderGeometry(0.048, 0.072, h, 6);
    br.translate(0, h * 0.5, 0);
    br.rotateZ(tilt);
    br.rotateY(rotY);
    br.translate(ox, 0, oz);
    parts.push(prepGeoForColorMerge(br, i % 2 === 0 ? '#FFFFFF' : '#F3E8E2'));
    br.dispose();

    const tip = new THREE.SphereGeometry(0.058, 6, 5);
    const tipX = ox + Math.sin(-tilt) * h * Math.cos(rotY);
    const tipY = Math.cos(tilt) * h;
    const tipZ = oz + Math.sin(-tilt) * h * Math.sin(rotY);
    tip.translate(tipX, tipY, tipZ);
    parts.push(prepGeoForColorMerge(tip, '#FFFFFF'));
    tip.dispose();
  }
  const merged = mergeGeometries(parts, false) ?? parts[0];
  parts.forEach((p) => {
    if (p !== merged) p.dispose();
  });
  return merged;
}

function createSeashellGeometry(): THREE.BufferGeometry {
  // Sculpted ribbed fan / scallop shell
  const segs = 10;
  const positions: number[] = [];
  const normals: number[] = [];
  const indices: number[] = [];
  positions.push(0, 0.03, -0.12);
  normals.push(0, 1, 0);
  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    const ang = -Math.PI * 0.44 + t * Math.PI * 0.88;
    const rib = Math.sin(i * Math.PI) * 0.025 + (i % 2 === 0 ? 0.022 : -0.008);
    const r = 0.22;
    positions.push(Math.sin(ang) * r, 0.045 + rib, -0.08 + Math.cos(ang) * r);
    normals.push(Math.sin(ang) * 0.25, 0.94, Math.cos(ang) * 0.25);
  }
  for (let i = 0; i < segs; i++) {
    indices.push(0, i + 1, i + 2);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Curved multi-blade grass tuft pre-biased forward (+Z) so orienting instance `ry = atan2(dx, dz)`
 * drapes blades gracefully downhill over the lowered dirt bank edge.
 * Vertex colors transition from earthy root umber -> meadow green -> warm sunlit tips.
 */
function createOverhangTurfTuftGeometry(variant = 0): THREE.BufferGeometry {
  const bladeCount = variant === 0 ? 11 : 9;
  const segs = 5;
  const positions: number[] = [];
  const uvs: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];

  const rootCol = new THREE.Color('#5A5236');
  const midCol = new THREE.Color(variant === 0 ? '#699B48' : '#73A64E');
  const tipCol = new THREE.Color(variant === 0 ? '#A4BC6A' : '#B2C676');
  const tmpCol = new THREE.Color();

  let vOffset = 0;
  for (let b = 0; b < bladeCount; b++) {
    const f = bladeCount > 1 ? b / (bladeCount - 1) : 0.5;
    // Fan blades forward (+Z) with organic lateral spread across a ~42cm wide sod clump
    const spreadX = (f - 0.5) * 0.42 + Math.sin(b * 3.7 + variant * 1.9) * 0.04;
    const spreadZ = Math.cos(b * 2.3 + variant * 1.1) * 0.075 - 0.04;
    const yaw = (f - 0.5) * 1.05 + Math.sin(b * 5.1 + variant) * 0.25;
    const sinY = Math.sin(yaw);
    const cosY = Math.cos(yaw);

    const bladeH = 0.28 + ((b * 7 + variant * 3) % 5) * 0.048;
    const baseHalfW = 0.022 + ((b * 5 + variant) % 3) * 0.006;
    const forwardReach = 0.24 + ((b * 3 + variant * 2) % 4) * 0.065;
    const droop = 0.07 + ((b * 2 + variant) % 3) * 0.032;

    for (let s = 0; s <= segs; s++) {
      const t = s / segs;
      const halfW = baseHalfW * Math.pow(1 - t, 0.88);
      // Graceful parabolic arc rising from root, then arching slightly out & down over the dirt edge
      const fwd = forwardReach * Math.pow(t, 1.32);
      const y = bladeH * Math.sin(t * Math.PI * 0.58) - droop * t * t;
      const lx = sinY * fwd + spreadX;
      const lz = cosY * fwd + spreadZ;
      const px = cosY * halfW;
      const pz = -sinY * halfW;

      positions.push(lx - px, y, lz - pz);
      positions.push(lx + px, y, lz + pz);
      uvs.push(0, t, 1, t);

      if (t < 0.38) {
        tmpCol.copy(rootCol).lerp(midCol, t / 0.38);
      } else {
        tmpCol.copy(midCol).lerp(tipCol, (t - 0.38) / 0.62);
      }
      colors.push(tmpCol.r, tmpCol.g, tmpCol.b, tmpCol.r, tmpCol.g, tmpCol.b);
    }

    for (let s = 0; s < segs; s++) {
      const a = vOffset + s * 2;
      const bIdx = a + 1;
      const c = a + 2;
      const d = a + 3;
      indices.push(a, bIdx, c, bIdx, d, c);
    }
    vOffset += (segs + 1) * 2;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Habitat-accurate, GPU-instanced Water & Ocean Ecosystem Builder.
 * Reads `terrain.waterMakerConfig.ecosystemProps` so every ticked prop renders in its exact
 * natural zone (surface lilypads/duckweed, hovering dragonflies, bank reeds/cattails/boulders/
 * weeds/wildflowers/ferns/mossy logs, submerged riverbed pebbles/underwater weeds, and ocean
 * coral reefs/kelp seaweed/seashells).
 */
export function buildWaterEcosystemPropsGroup(
  terrain: TerrainData,
  timeUniform: { value: number }
): THREE.Group | null {
  const cfg: WaterMakerConfig = {
    ...createDefaultWaterMakerConfig(),
    ...(terrain.waterMakerConfig ?? {}),
    ecosystemProps: resolveWaterEcosystemProps(terrain.waterMakerConfig),
  };

  // Legacy terrains without explicit waterMakerConfig keep original classic rocks/pebbles/weeds behavior
  type PropEntry = {
    enabled: boolean;
    density: number;
    scale: number;
    clumping: number;
    depthOffset: number;
  };
  const hasExplicitCfg = Boolean(terrain.waterMakerConfig);
  const propMap = new Map<WaterEcosystemPropKind, PropEntry>();
  for (const slot of cfg.ecosystemProps) {
    propMap.set(slot.kind, {
      enabled: slot.enabled,
      density: slot.density,
      scale: Math.max(0.35, Math.min(2.2, slot.scale ?? 1.0)),
      clumping: Math.max(0, Math.min(1, slot.clumping ?? 0.35)),
      depthOffset: Math.max(-0.8, Math.min(0.8, slot.depthOffset ?? 0)),
    });
  }
  const vegEnabled = cfg.vegetationEnabled !== false;
  const BOTANICAL_PROPS = new Set<WaterEcosystemPropKind>([
    'lilypads',
    'duckweed',
    'reeds',
    'cattails',
    'bankWeeds',
    'wildflowers',
    'ferns',
    'mossyLogs',
    'underwaterWeeds',
    'seaweed',
  ]);
  const getPropFromMap = (
    kind: WaterEcosystemPropKind,
    customMap?: Map<WaterEcosystemPropKind, PropEntry>
  ): PropEntry => {
    if (!vegEnabled && BOTANICAL_PROPS.has(kind)) {
      return { enabled: false, density: 0, scale: 1, clumping: 0.35, depthOffset: 0 };
    }
    if (!hasExplicitCfg && !customMap) {
      if (kind === 'largeRocks') return { enabled: true, density: 0.72, scale: 1, clumping: 0.35, depthOffset: 0 };
      if (kind === 'pebbles') return { enabled: true, density: 0.85, scale: 1, clumping: 0.35, depthOffset: 0 };
      if (kind === 'underwaterWeeds') return { enabled: vegEnabled, density: 0.72, scale: 1, clumping: 0.35, depthOffset: 0 };
      return { enabled: false, density: 0, scale: 1, clumping: 0.35, depthOffset: 0 };
    }
    const found = (customMap ?? propMap).get(kind);
    return found && found.enabled && found.density > 0.02
      ? found
      : { enabled: false, density: 0, scale: 1, clumping: 0.35, depthOffset: 0 };
  };

  const waterBodies = terrain.waterBodies ?? [];
  const bodyMaps = new Map<string, Map<WaterEcosystemPropKind, PropEntry>>();
  for (const wb of waterBodies) {
    if (wb.ecosystemProps && wb.ecosystemProps.length > 0) {
      const m = new Map<WaterEcosystemPropKind, PropEntry>();
      for (const slot of wb.ecosystemProps) {
        m.set(slot.kind, {
          enabled: slot.enabled,
          density: slot.density,
          scale: Math.max(0.35, Math.min(2.2, slot.scale ?? 1.0)),
          clumping: Math.max(0, Math.min(1, slot.clumping ?? 0.35)),
          depthOffset: Math.max(-0.8, Math.min(0.8, slot.depthOffset ?? 0)),
        });
      }
      bodyMaps.set(wb.id, m);
    }
  }

  const isPropActiveAnywhere = (kind: WaterEcosystemPropKind) => {
    if (getPropFromMap(kind).enabled) return true;
    for (const m of bodyMaps.values()) {
      if (getPropFromMap(kind, m).enabled) return true;
    }
    return false;
  };

  const anyFreshwaterEnabled =
    isPropActiveAnywhere('lilypads') ||
    isPropActiveAnywhere('duckweed') ||
    isPropActiveAnywhere('dragonflies') ||
    isPropActiveAnywhere('reeds') ||
    isPropActiveAnywhere('cattails') ||
    isPropActiveAnywhere('largeRocks') ||
    isPropActiveAnywhere('bankWeeds') ||
    isPropActiveAnywhere('wildflowers') ||
    isPropActiveAnywhere('ferns') ||
    isPropActiveAnywhere('mossyLogs') ||
    isPropActiveAnywhere('pebbles') ||
    isPropActiveAnywhere('underwaterWeeds');

  const anyOceanEnabled =
    isPropActiveAnywhere('coral') ||
    isPropActiveAnywhere('seaweed') ||
    isPropActiveAnywhere('shells');

  if (!anyFreshwaterEnabled && !anyOceanEnabled) {
    registerWaterDepthObstacles(terrain, []);
    return null;
  }

  const sampleCenters: {
    x: number;
    z: number;
    waterY: number;
    bankDist: number;
    isOcean: boolean;
    flowDx: number;
    flowDz: number;
    bankStyle: WaterBankStyle;
    bodyProps?: Map<WaterEcosystemPropKind, PropEntry>;
  }[] = [];

  const defaultBankStyle: WaterBankStyle = cfg.bankStyle ?? 'wildDirt';

  // Deterministic lightweight hash PRNG so ecosystem props stay identical across reloads
  let seed = 0x51a7b3d1;
  const nextRand = () => {
    seed = (seed + 0x6d2b79f5) >>> 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };

  const riverBodies = waterBodies.filter(
    (wb) => (wb.kind === 'river' || wb.kind === 'stream') && (wb.points?.length ?? 0) >= 2
  );
  const lakeBodies = waterBodies.filter((wb) => wb.kind === 'lake' || wb.kind === 'pond');

  const addRibbonSamples = (
    pts: [number, number][],
    width: number,
    waterY: number,
    isOcean = false,
    bodyProps?: Map<WaterEcosystemPropKind, PropEntry>,
    bankStyle: WaterBankStyle = defaultBankStyle
  ) => {
    const curve = new THREE.CatmullRomCurve3(pts.map(([px, pz]) => new THREE.Vector3(px, 0, pz)));
    const len = curve.getLength();
    const steps = Math.max(26, Math.min(115, Math.floor(len * 0.95)));
    const halfW = Math.max(1.5, width * 0.56);
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const pt = curve.getPointAt(t);
      const tang = curve.getTangentAt(t);
      const tangLen = Math.hypot(tang.x, tang.z) || 1;
      const flowDx = tang.x / tangLen;
      const flowDz = tang.z / tangLen;
      const nx = -tang.z;
      const nz = tang.x;
      for (let k = 0; k < 8; k++) {
        // Sample across channel AND out onto the organic dirt shelf & grass turf lip (up to 1.98x halfW)
        const latNorm = (nextRand() * 2 - 1) * 1.98;
        const px = pt.x + nx * latNorm * halfW + (nextRand() - 0.5) * 0.85;
        const pz = pt.z + nz * latNorm * halfW + (nextRand() - 0.5) * 0.85;
        sampleCenters.push({
          x: px,
          z: pz,
          waterY,
          bankDist: Math.abs(latNorm),
          isOcean,
          flowDx,
          flowDz,
          bankStyle,
          bodyProps,
        });
      }
    }
  };

  const treatAsReef = cfg.presetId === 'oceanReef' || cfg.includeOceanLife;

  if (riverBodies.length > 0) {
    for (const wb of riverBodies) {
      addRibbonSamples(
        wb.points!,
        Math.max(2.6, wb.width || 4.2),
        IslandTerrain.waterLevel + Math.max(0, wb.waterLevelOffset ?? 0),
        treatAsReef,
        bodyMaps.get(wb.id),
        wb.bankStyle ?? defaultBankStyle
      );
    }
  } else if (!terrain.freeformWorld && lakeBodies.length === 0) {
    addRibbonSamples(
      [
        [-58, -12],
        [-26, -15],
        [0, -14],
        [26, -11],
        [58, -14],
      ],
      5.2,
      IslandTerrain.waterLevel
    );
  }

  for (const wb of lakeBodies) {
    const waterY = IslandTerrain.waterLevel + Math.max(0, wb.waterLevelOffset ?? 0);
    const bProps = bodyMaps.get(wb.id);
    const bStyle = wb.bankStyle ?? defaultBankStyle;
    if (wb.points && wb.points.length >= 2) {
      addRibbonSamples(wb.points, Math.max(4.5, wb.width || 9), waterY, treatAsReef, bProps, bStyle);
    } else {
      const rx = Math.max(2.8, wb.radiusX || 6);
      const rz = Math.max(2.8, wb.radiusZ || 6);
      const count = Math.min(180, Math.max(52, Math.round((rx + rz) * 5.2)));
      for (let i = 0; i < count; i++) {
        const ang = nextRand() * Math.PI * 2;
        const radNorm = Math.pow(nextRand(), 0.58) * 1.38;
        const px = wb.center[0] + Math.cos(ang) * rx * radNorm;
        const pz = wb.center[1] + Math.sin(ang) * rz * radNorm;
        sampleCenters.push({
          x: px,
          z: pz,
          waterY,
          bankDist: radNorm,
          isOcean: treatAsReef,
          flowDx: 0,
          flowDz: 0,
          bankStyle: bStyle,
          bodyProps: bProps,
        });
      }
    }
  }

  // Coastal Ocean Shallows Scan: populates ocean coral, kelp seaweed & seashells around the land's coast!
  if (anyOceanEnabled && (cfg.includeOceanLife || cfg.presetId === 'oceanReef' || waterBodies.length === 0)) {
    const worldRadius = getTerrainRadius(terrain);
    const size = terrain.size;
    const width = size + 1;
    const step = (2 * worldRadius) / size;
    const oceanY = IslandTerrain.waterLevel;
    const stride = Math.max(1, Math.floor(size / 48));
    let oceanSamples = 0;
    for (let r = 2; r < size - 2 && oceanSamples < 360; r += stride) {
      for (let c = 2; c < size - 2 && oceanSamples < 360; c += stride) {
        const idx = r * width + c;
        const h = terrain.heights[idx];
        const depth = oceanY - h;
        // Shallow coastal shelf & shoreline edge (-0.25m beach .. 3.4m ocean floor)
        if (depth < -0.25 || depth > 3.4) continue;
        // Verify near land (at least one neighbor within 3 cells is higher than -1.6m) so open abyss stays clean
        const nIdx = Math.max(0, r - 3) * width + c;
        const sIdx = Math.min(size, r + 3) * width + c;
        const wIdx = r * width + Math.max(0, c - 3);
        const eIdx = r * width + Math.min(size, c + 3);
        const nearShore =
          terrain.heights[nIdx] > -1.3 ||
          terrain.heights[sIdx] > -1.3 ||
          terrain.heights[wIdx] > -1.3 ||
          terrain.heights[eIdx] > -1.3;
        if (!nearShore) continue;
        if (nextRand() > 0.42) continue;
        const px = -worldRadius + c * step + (nextRand() - 0.5) * step * 0.8;
        const pz = -worldRadius + r * step + (nextRand() - 0.5) * step * 0.8;
        sampleCenters.push({
          x: px,
          z: pz,
          waterY: oceanY,
          bankDist: depth < 0.35 ? 0.95 : 0.4,
          isOcean: true,
          flowDx: 0,
          flowDz: 0,
          bankStyle: defaultBankStyle,
        });
        oceanSamples++;
      }
    }
  }

  if (sampleCenters.length === 0) {
    registerWaterDepthObstacles(terrain, []);
    return null;
  }

  const waterDepthObstacles: WaterDepthObstacle[] = [];

  type BasicXform = {
    x: number;
    y: number;
    z: number;
    sx: number;
    sy: number;
    sz: number;
    ry: number;
    rx?: number;
    rz?: number;
    waterY?: number;
    col: string;
  };

  const lilyPadOnly: BasicXform[] = [];
  const lilyPadBloom: BasicXform[] = [];
  const duckweedList: BasicXform[] = [];
  const dragonflyList: BasicXform[] = [];
  const reedList: BasicXform[] = [];
  const cattailList: BasicXform[] = [];
  const rockList: BasicXform[] = [];
  const bankWeedList: BasicXform[] = [];
  const shoreSoakGrassList: BasicXform[] = [];
  const shoreCloverList: BasicXform[] = [];
  const wildflowerList: BasicXform[] = [];
  const fernList: BasicXform[] = [];
  const mossyLogList: BasicXform[] = [];
  const pebbleList: BasicXform[] = [];
  const bankEdgePebbleList: BasicXform[] = [];
  const bankOverhangTuftList: BasicXform[] = [];
  const underWeedList: BasicXform[] = [];
  const coralList: BasicXform[] = [];
  const seaweedList: BasicXform[] = [];
  const shellList: BasicXform[] = [];

  // Mineral tints keyed by cfg.rockStyle
  const rockColorsByStyle: Record<string, string[]> = {
    mossyRiverCobble: ['#D2C8B8', '#D8DDD8', '#C4B7A1', '#CEB69A', '#B5BEC2', '#C5CCC0'],
    limestoneShelf: ['#EAE4D3', '#DED7C2', '#D4CCB6', '#F0EBDC'],
    slateOutcrop: ['#6E7680', '#5E6670', '#7C848E', '#676E77'],
    sandstoneBoulders: ['#D8AE7B', '#C99862', '#DFBC8E', '#BA8B59'],
    frostedGranite: ['#D6E5EE', '#C4D7E3', '#E4F0F6', '#B8CBD8'],
    cleanPebbles: ['#C7BFB0', '#B6B1A6', '#D4CEC2', '#A8A399'],
  };
  const rockColors = rockColorsByStyle[cfg.rockStyle ?? 'mossyRiverCobble'] ?? rockColorsByStyle.mossyRiverCobble;
  const baseBedCol = new THREE.Color(cfg.bedTintColor || '#8B877E');
  const overhangGrassTints = ['#EEF4DE', '#E4EDD0', '#FFFFFF', '#DCE7C4', '#EFEAD2'];
  const pebbleColors = [
    `#${baseBedCol.clone().offsetHSL(0.0, 0.0, 0.16).getHexString()}`,
    `#${baseBedCol.clone().offsetHSL(-0.02, 0.04, 0.05).getHexString()}`,
    `#${baseBedCol.clone().offsetHSL(0.04, -0.05, 0.22).getHexString()}`,
    '#A49989',
    '#8B867D',
    '#767B7E',
    '#BDB29E',
    '#8F7862',
  ];
  const underWeedColors = ['#2E7D43', '#3E8E4B', '#256B45', '#4D9644', '#2D734C'];
  const reedColors = ['#527D38', '#688E42', '#446D31', '#7B9446'];
  const soakGrassColors = ['#3B6730', '#4A7938', '#5B8842', '#335B2B'];
  // Subtle sunlit petal tint variations so baked botanical green stems stay lush while blossoms vary naturally
  const flowerColors = ['#FFFFFF', '#FFFDF5', '#FFF8FA', '#FFFFFF', '#FAFDF8'];
  const dragonflyColors = ['#38BDF8', '#2DD4BF', '#34D399', '#818CF8', '#D97706'];
  const coralColors = ['#FB7185', '#F97316', '#E879F9', '#FACC15', '#F43F5E', '#A78BFA'];
  const seaweedColors = ['#1F6F4A', '#2B7D4B', '#3E8540', '#245E3E'];
  const shellColors = ['#FFFBEB', '#FDE8D8', '#FBCFE8', '#F5E1C8', '#E2E8F0'];

  for (let i = 0; i < sampleCenters.length; i++) {
    const s = sampleCenters[i];
    const pLily = getPropFromMap('lilypads', s.bodyProps);
    const pDuck = getPropFromMap('duckweed', s.bodyProps);
    const pDrag = getPropFromMap('dragonflies', s.bodyProps);
    const pReed = getPropFromMap('reeds', s.bodyProps);
    const pCat = getPropFromMap('cattails', s.bodyProps);
    const pRock = getPropFromMap('largeRocks', s.bodyProps);
    const pBWeed = getPropFromMap('bankWeeds', s.bodyProps);
    const pFlw = getPropFromMap('wildflowers', s.bodyProps);
    const pFern = getPropFromMap('ferns', s.bodyProps);
    const pLogs = getPropFromMap('mossyLogs', s.bodyProps);
    const pPeb = getPropFromMap('pebbles', s.bodyProps);
    const pUWeed = getPropFromMap('underwaterWeeds', s.bodyProps);
    const pCoral = getPropFromMap('coral', s.bodyProps);
    const pSea = getPropFromMap('seaweed', s.bodyProps);
    const pShell = getPropFromMap('shells', s.bodyProps);
    const groundY = sampleTerrainHeight(terrain, s.x, s.z);
    const depth = s.waterY - groundY;

    // --- FLOATING ON WATER SURFACE (depth > 0.14m) ---
    if (pLily.enabled && depth > 0.15 && depth < 2.8 && lilyPadOnly.length + lilyPadBloom.length < 220) {
      if (nextRand() < 0.24 * pLily.density) {
        const sc = 0.72 + nextRand() * 0.65;
        const item: BasicXform = {
          x: s.x,
          y: s.waterY + 0.036,
          z: s.z,
          sx: sc,
          sy: sc,
          sz: sc,
          ry: nextRand() * Math.PI * 2,
          col: '#FFFFFF',
        };
        if (nextRand() < 0.34) lilyPadBloom.push(item);
        else lilyPadOnly.push(item);
      }
    }

    if (pDuck.enabled && depth > 0.06 && depth < 2.2 && duckweedList.length < 260) {
      if (nextRand() < 0.32 * pDuck.density) {
        const sc = 0.8 + nextRand() * 1.1;
        duckweedList.push({
          x: s.x + (nextRand() - 0.5) * 0.7,
          y: s.waterY + 0.032,
          z: s.z + (nextRand() - 0.5) * 0.7,
          sx: sc,
          sy: 1,
          sz: sc,
          ry: nextRand() * Math.PI * 2,
          col: '#FFFFFF',
        });
      }
    }

    // --- AIR ABOVE WATER & REEDS (subtle, naturally sized damselflies/dragonflies) ---
    if (pDrag.enabled && depth > -0.25 && depth < 2.6 && dragonflyList.length < 64) {
      if (nextRand() < 0.068 * pDrag.density) {
        const sc = 0.62 + nextRand() * 0.34;
        dragonflyList.push({
          x: s.x,
          y: s.waterY + 0.16 + nextRand() * 0.56,
          z: s.z,
          sx: sc,
          sy: sc,
          sz: sc,
          ry: nextRand() * Math.PI * 2,
          col: dragonflyColors[Math.floor(nextRand() * dragonflyColors.length)],
        });
      }
    }

    // --- SHORELINE BANKS & SHALLOW WATER VERGES (-0.65m above water .. +0.32m wading depth) ---
    if (pReed.enabled && depth > -0.45 && depth < 0.34 && reedList.length < 240) {
      if (nextRand() < 0.28 * pReed.density) {
        const sc = 0.75 + nextRand() * 0.62;
        reedList.push({
          x: s.x + (nextRand() - 0.5) * 0.5,
          y: groundY - 0.04,
          z: s.z + (nextRand() - 0.5) * 0.5,
          sx: sc,
          sy: sc * (0.9 + nextRand() * 0.38),
          sz: sc,
          ry: nextRand() * Math.PI * 2,
          col: reedColors[Math.floor(nextRand() * reedColors.length)],
        });
      }
    }

    if (pCat.enabled && depth > -0.32 && depth < 0.38 && cattailList.length < 180) {
      if (nextRand() < 0.22 * pCat.density) {
        const sc = 0.8 + nextRand() * 0.48;
        cattailList.push({
          x: s.x + (nextRand() - 0.5) * 0.45,
          y: groundY - 0.04,
          z: s.z + (nextRand() - 0.5) * 0.45,
          sx: sc,
          sy: sc * (0.9 + nextRand() * 0.3),
          sz: sc,
          ry: nextRand() * Math.PI * 2,
          col: '#FFFFFF',
        });
      }
    }

    if (pRock.enabled && depth > -0.45 && depth < 1.75 && rockList.length < 175) {
      if (nextRand() < 0.2 * pRock.density) {
        const isBankBoulder = depth < 0.45 && s.bankDist > 0.55;
        const baseR = isBankBoulder ? 0.38 + nextRand() * 0.58 : 0.24 + nextRand() * 0.36;
        const y = groundY + baseR * 0.06;
        const sx = baseR * (0.95 + nextRand() * 0.55);
        const sy = baseR * (0.56 + nextRand() * 0.32);
        const sz = baseR * (0.85 + nextRand() * 0.55);
        const ry = nextRand() * Math.PI * 2;
        rockList.push({
          x: s.x,
          y,
          z: s.z,
          sx,
          sy,
          sz,
          ry,
          rx: (nextRand() - 0.5) * 0.22,
          rz: (nextRand() - 0.5) * 0.22,
          waterY: s.waterY + 0.03,
          col: rockColors[Math.floor(nextRand() * rockColors.length)],
        });
        if (depth > -0.35 && depth < 1.35) {
          waterDepthObstacles.push({
            x: s.x,
            z: s.z,
            rx: sx * 0.92,
            rz: sz * 0.92,
            ry,
            topY: y + sy * 0.72,
            waterY: s.waterY + 0.03,
            flowDx: s.flowDx,
            flowDz: s.flowDz,
            wakeStrength: depth > 0.02 ? 0.96 : 0.72,
          });
        }
      }
    }

    if (pBWeed.enabled && depth > -0.75 && depth < 0.14 && bankWeedList.length < 220) {
      if (nextRand() < 0.3 * pBWeed.density) {
        const sc = 0.65 + nextRand() * 0.55;
        bankWeedList.push({
          x: s.x + (nextRand() - 0.5) * 0.5,
          y: groundY - 0.02,
          z: s.z + (nextRand() - 0.5) * 0.5,
          sx: sc,
          sy: sc * (0.7 + nextRand() * 0.4),
          sz: sc,
          ry: nextRand() * Math.PI * 2,
          col: reedColors[Math.floor(nextRand() * reedColors.length)],
        });
      }
    }

    // Emergent wild shoreline grasses & sedges soaking right inside the shallow damp margin
    if (!s.isOcean && pBWeed.enabled && depth > -0.14 && depth < 0.24 && shoreSoakGrassList.length < 240) {
      if (nextRand() < 0.34 * pBWeed.density) {
        const sc = 0.68 + nextRand() * 0.52;
        shoreSoakGrassList.push({
          x: s.x + (nextRand() - 0.5) * 0.46,
          y: groundY - 0.025,
          z: s.z + (nextRand() - 0.5) * 0.46,
          sx: sc,
          sy: sc * (0.78 + nextRand() * 0.42),
          sz: sc,
          ry: nextRand() * Math.PI * 2,
          col: soakGrassColors[Math.floor(nextRand() * soakGrassColors.length)],
        });
      }
    }

    // Organic unmanicured clover clumps hugging damp earth & wildflower banks
    if (!s.isOcean && (pBWeed.enabled || pFlw.enabled) && depth > -0.95 && depth < -0.02 && shoreCloverList.length < 190) {
      if (nextRand() < 0.26 * Math.max(pBWeed.density, pFlw.density)) {
        const sc = 0.78 + nextRand() * 0.55;
        shoreCloverList.push({
          x: s.x + (nextRand() - 0.5) * 0.52,
          y: groundY - 0.015,
          z: s.z + (nextRand() - 0.5) * 0.52,
          sx: sc,
          sy: sc * (0.82 + nextRand() * 0.28),
          sz: sc,
          ry: nextRand() * Math.PI * 2,
          col: '#FFFFFF',
        });
      }
    }

    if (pFlw.enabled && depth > -0.9 && depth < -0.03 && wildflowerList.length < 210) {
      if (nextRand() < 0.28 * pFlw.density) {
        const sc = 0.76 + nextRand() * 0.52;
        wildflowerList.push({
          x: s.x + (nextRand() - 0.5) * 0.55,
          y: groundY - 0.02,
          z: s.z + (nextRand() - 0.5) * 0.55,
          sx: sc,
          sy: sc,
          sz: sc,
          ry: nextRand() * Math.PI * 2,
          col: flowerColors[Math.floor(nextRand() * flowerColors.length)],
        });
      }
    }

    if (pFern.enabled && depth > -0.95 && depth < 0.05 && fernList.length < 160) {
      if (nextRand() < 0.22 * pFern.density) {
        const sc = 0.72 + nextRand() * 0.55;
        fernList.push({
          x: s.x + (nextRand() - 0.5) * 0.5,
          y: groundY - 0.02,
          z: s.z + (nextRand() - 0.5) * 0.5,
          sx: sc,
          sy: sc * 0.85,
          sz: sc,
          ry: nextRand() * Math.PI * 2,
          col: nextRand() < 0.5 ? '#357E3B' : '#4B9642',
        });
      }
    }

    if (pLogs.enabled && !s.isOcean && depth > -0.58 && depth < 0.42 && mossyLogList.length < 44) {
      if (nextRand() < 0.045 * pLogs.density) {
        const epsG = 0.55;
        const hX = sampleTerrainHeight(terrain, s.x + epsG, s.z) - sampleTerrainHeight(terrain, s.x - epsG, s.z);
        const hZ = sampleTerrainHeight(terrain, s.x, s.z + epsG) - sampleTerrainHeight(terrain, s.x, s.z - epsG);
        const contourYaw = Math.atan2(hZ, -hX) + (nextRand() - 0.5) * 0.75;
        const sc = 0.82 + nextRand() * 0.68;
        const y = groundY + 0.04;
        const sx = sc;
        const sy = sc * (0.85 + nextRand() * 0.25);
        const sz = sc * (0.85 + nextRand() * 0.25);
        mossyLogList.push({
          x: s.x,
          y,
          z: s.z,
          sx,
          sy,
          sz,
          ry: contourYaw,
          rx: (nextRand() - 0.5) * 0.14,
          rz: (nextRand() - 0.5) * 0.16,
          col: '#FFFFFF',
        });
        if (depth > -0.25 && depth < 0.85) {
          waterDepthObstacles.push({
            x: s.x,
            z: s.z,
            rx: sx * 0.72,
            rz: sz * 0.28,
            ry: contourYaw,
            topY: y + sy * 0.42,
            waterY: s.waterY + 0.03,
            flowDx: s.flowDx,
            flowDz: s.flowDz,
            wakeStrength: 0.84,
          });
        }
      }
    }

    // --- OVERHANGING BANK GRASS TUFTS (draping slightly over the lowered dirt shelf edge toward water) ---
    const tuftChance =
      !vegEnabled
        ? 0
        : s.bankStyle === 'mossyForest'
        ? 0.92
        : s.bankStyle === 'stonyBrook'
        ? 0.32
        : 0.72;
    const tuftCap = s.bankStyle === 'mossyForest' ? 460 : 360;
    if (!s.isOcean && depth > -0.44 && depth < -0.09 && bankOverhangTuftList.length < tuftCap) {
      if (nextRand() < tuftChance) {
        const epsG = 0.55;
        const hX = sampleTerrainHeight(terrain, s.x + epsG, s.z) - sampleTerrainHeight(terrain, s.x - epsG, s.z);
        const hZ = sampleTerrainHeight(terrain, s.x, s.z + epsG) - sampleTerrainHeight(terrain, s.x, s.z - epsG);
        const slopeMag = Math.hypot(hX, hZ);
        if (slopeMag > 0.015) {
          // Point tuft's overhanging +Z blades downhill toward the lowered dirt bank / water edge
          const downhillYaw = Math.atan2(-hX, -hZ) + (nextRand() - 0.5) * 0.55;
          const sc = (s.bankStyle === 'mossyForest' ? 0.98 : 0.85) + nextRand() * 0.62;
          const mossTints = ['#CFE8BA', '#BFE0A4', '#DCEBC9', '#C7DFB2'];
          const tintPool = s.bankStyle === 'mossyForest' ? mossTints : overhangGrassTints;
          bankOverhangTuftList.push({
            x: s.x + (nextRand() - 0.5) * 0.42,
            y: groundY - 0.025,
            z: s.z + (nextRand() - 0.5) * 0.42,
            sx: sc * (0.95 + nextRand() * 0.45),
            sy: sc * (0.72 + nextRand() * 0.48),
            sz: sc * (1.05 + nextRand() * 0.45),
            ry: downhillYaw,
            col: tintPool[Math.floor(nextRand() * tintPool.length)],
          });
        }
      }
    }

    // --- DRY-TO-DAMP SHORELINE EDGE PEBBLES (where dirt bank meets water & riverbed cobbles) ---
    const edgePebChance =
      s.bankStyle === 'stonyBrook' ? 0.92 : s.bankStyle === 'mossyForest' ? 0.28 : 0.58;
    const edgePebMinDepth = s.bankStyle === 'stonyBrook' ? -0.34 : -0.22;
    const edgePebCap = s.bankStyle === 'stonyBrook' ? 480 : 320;
    if (!s.isOcean && depth > edgePebMinDepth && depth < 0.08 && bankEdgePebbleList.length < edgePebCap) {
      if (nextRand() < edgePebChance) {
        const pScale = (s.bankStyle === 'stonyBrook' ? 0.09 : 0.075) + nextRand() * 0.14;
        bankEdgePebbleList.push({
          x: s.x + (nextRand() - 0.5) * 0.58,
          y: groundY + pScale * 0.14,
          z: s.z + (nextRand() - 0.5) * 0.58,
          sx: pScale * (0.92 + nextRand() * 0.55),
          sy: pScale * (0.34 + nextRand() * 0.22),
          sz: pScale * (0.85 + nextRand() * 0.55),
          ry: nextRand() * Math.PI * 2,
          rx: (nextRand() - 0.5) * 0.18,
          rz: (nextRand() - 0.5) * 0.18,
          waterY: s.waterY + 0.03,
          col: pebbleColors[Math.floor(nextRand() * pebbleColors.length)],
        });
      }
    }

    // --- SUBMERGED WATER BED (pebbles & underwater weeds) ---
    if (pPeb.enabled && depth > 0.03 && depth < 2.8 && pebbleList.length < 420) {
      if (nextRand() < 0.52 * pPeb.density) {
        const pScale = 0.09 + nextRand() * 0.15;
        pebbleList.push({
          x: s.x + (nextRand() - 0.5) * 0.65,
          y: groundY + pScale * 0.22,
          z: s.z + (nextRand() - 0.5) * 0.65,
          sx: pScale * (0.95 + nextRand() * 0.55),
          sy: pScale * (0.38 + nextRand() * 0.24),
          sz: pScale * (0.85 + nextRand() * 0.55),
          ry: nextRand() * Math.PI * 2,
          col: pebbleColors[Math.floor(nextRand() * pebbleColors.length)],
        });
      }
    }

    if (pUWeed.enabled && depth > 0.1 && depth < 2.2 && underWeedList.length < 220) {
      if (nextRand() < 0.3 * pUWeed.density) {
        const maxH = depth < 0.35 ? 0.35 + nextRand() * 0.25 : Math.max(0.28, Math.min(0.95, depth * 0.8));
        underWeedList.push({
          x: s.x + (nextRand() - 0.5) * 0.5,
          y: groundY - 0.03,
          z: s.z + (nextRand() - 0.5) * 0.5,
          sx: 0.72 + nextRand() * 0.58,
          sy: maxH,
          sz: 0.72 + nextRand() * 0.58,
          ry: nextRand() * Math.PI * 2,
          col: underWeedColors[Math.floor(nextRand() * underWeedColors.length)],
        });
      }
    }

    // --- OCEAN & COASTAL REEF LIFE (coral, kelp seaweed, seashells) ---
    if (pCoral.enabled && depth > 0.22 && depth < 3.4 && coralList.length < 185) {
      if (nextRand() < (s.isOcean ? 0.32 : 0.24) * pCoral.density) {
        const sc = 0.68 + nextRand() * 0.82;
        coralList.push({
          x: s.x + (nextRand() - 0.5) * 0.5,
          y: groundY - 0.03,
          z: s.z + (nextRand() - 0.5) * 0.5,
          sx: sc,
          sy: sc * (0.8 + nextRand() * 0.45),
          sz: sc,
          ry: nextRand() * Math.PI * 2,
          col: coralColors[Math.floor(nextRand() * coralColors.length)],
        });
      }
    }

    if (pSea.enabled && depth > 0.28 && depth < 3.6 && seaweedList.length < 220) {
      if (nextRand() < (s.isOcean ? 0.36 : 0.26) * pSea.density) {
        const maxH = Math.max(0.45, Math.min(1.85, depth * 0.88));
        seaweedList.push({
          x: s.x + (nextRand() - 0.5) * 0.55,
          y: groundY - 0.04,
          z: s.z + (nextRand() - 0.5) * 0.55,
          sx: 0.85 + nextRand() * 0.65,
          sy: maxH,
          sz: 0.85 + nextRand() * 0.65,
          ry: nextRand() * Math.PI * 2,
          col: seaweedColors[Math.floor(nextRand() * seaweedColors.length)],
        });
      }
    }

    if (pShell.enabled && depth > -0.35 && depth < 1.8 && shellList.length < 240) {
      if (nextRand() < (s.isOcean ? 0.38 : 0.28) * pShell.density) {
        const sc = 0.55 + nextRand() * 0.72;
        shellList.push({
          x: s.x + (nextRand() - 0.5) * 0.6,
          y: groundY + 0.015,
          z: s.z + (nextRand() - 0.5) * 0.6,
          sx: sc,
          sy: sc,
          sz: sc,
          ry: nextRand() * Math.PI * 2,
          col: shellColors[Math.floor(nextRand() * shellColors.length)],
        });
      }
    }
  }

  // Apply per-element Size (scale), Clump (spatial tightening), and Depth Offset overrides live
  const applyElementOverrides = (list: BasicXform[], kind: WaterEcosystemPropKind) => {
    const p = getPropFromMap(kind);
    if (!p.enabled || list.length === 0) return;
    const sc = p.scale;
    const dy = p.depthOffset;
    const clump = p.clumping;
    if (Math.abs(sc - 1.0) > 0.005 || Math.abs(dy) > 0.005) {
      for (const item of list) {
        item.sx *= sc;
        item.sy *= sc;
        item.sz *= sc;
        item.y += dy;
      }
    }
    if (Math.abs(clump - 0.35) > 0.04 && list.length >= 3) {
      const pull = (clump - 0.35) * 0.45;
      for (let i = 1; i < list.length; i++) {
        const anchor = list[i - (i % 3 === 0 ? 0 : 1)];
        list[i].x += (anchor.x - list[i].x) * Math.max(-0.35, Math.min(0.65, pull));
        list[i].z += (anchor.z - list[i].z) * Math.max(-0.35, Math.min(0.65, pull));
      }
    }
  };
  applyElementOverrides(lilyPadOnly, 'lilypads');
  applyElementOverrides(lilyPadBloom, 'lilypads');
  applyElementOverrides(duckweedList, 'duckweed');
  applyElementOverrides(dragonflyList, 'dragonflies');
  applyElementOverrides(reedList, 'reeds');
  applyElementOverrides(cattailList, 'cattails');
  applyElementOverrides(rockList, 'largeRocks');
  applyElementOverrides(fernList, 'ferns');
  applyElementOverrides(mossyLogList, 'mossyLogs');
  applyElementOverrides(pebbleList, 'pebbles');
  applyElementOverrides(underWeedList, 'underwaterWeeds');
  applyElementOverrides(coralList, 'coral');
  applyElementOverrides(seaweedList, 'seaweed');
  applyElementOverrides(shellList, 'shells');

  // Filter out auto-generated riverbank plants that have been promoted into individual
  // hero ScatterItems so the user's edited hero prop seamlessly replaces the auto instance!
  const filterPromotedEco = (list: BasicXform[], scatterKind: 'cattail' | 'reed' | 'lilypad') => {
    const promoted = (terrain.scatter ?? []).filter((it) => it.kind === scatterKind);
    if (promoted.length === 0 || list.length === 0) return;
    for (let i = list.length - 1; i >= 0; i--) {
      const item = list[i];
      for (let j = 0; j < promoted.length; j++) {
        if (Math.hypot(promoted[j].x - item.x, promoted[j].z - item.z) <= 0.58) {
          list.splice(i, 1);
          break;
        }
      }
    }
  };
  filterPromotedEco(cattailList, 'cattail');
  filterPromotedEco(reedList, 'reed');
  filterPromotedEco(lilyPadOnly, 'lilypad');
  filterPromotedEco(lilyPadBloom, 'lilypad');

  const tagWaterEcoPickable = (
    mesh: THREE.InstancedMesh | null,
    kind: 'cattail' | 'reed' | 'lilypad',
    list: BasicXform[]
  ) => {
    if (!mesh) return;
    mesh.userData.waterEcoProp = {
      kind,
      items: list.map((it) => ({
        x: it.x,
        z: it.z,
        rotation: it.ry,
        size: Number(((it.sx + it.sy + it.sz) / 3).toFixed(3)),
      })),
    };
  };

  const group = new THREE.Group();
  group.name = 'WaterEcosystemGroup';
  const dummy = new THREE.Object3D();
  const tmpCol = new THREE.Color();
  const uTime = asIslandFloatUniformNode(timeUniform, 0);

  const addInstanced = (
    name: string,
    geo: THREE.BufferGeometry,
    mat: THREE.Material,
    list: BasicXform[],
    frustumCulled = true
  ): THREE.InstancedMesh | null => {
    if (list.length === 0) {
      geo.dispose();
      mat.dispose();
      return null;
    }
    const mesh = new THREE.InstancedMesh(geo, mat, list.length);
    mesh.name = name;
    mesh.castShadow = false;
    mesh.receiveShadow = true;
    mesh.frustumCulled = frustumCulled;
    for (let i = 0; i < list.length; i++) {
      const it = list[i];
      dummy.position.set(it.x, it.y, it.z);
      dummy.rotation.set(it.rx ?? 0, it.ry, it.rz ?? 0);
      dummy.scale.set(it.sx, it.sy, it.sz);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
      mesh.setColorAt(i, tmpCol.set(it.col));
    }
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    if (frustumCulled) mesh.computeBoundingSphere();
    group.add(mesh);
    return mesh;
  };

  // Helper: ground-locked swaying foliage material via GPU TSL (anchored at positionGeometry.y === 0!)
  const makeSwayMat = (
    vertexColors: boolean,
    swayAmp: number,
    swayFreq: number,
    roughness = 0.74,
    refHeight = 0.85
  ) => {
    const mat = new MeshStandardNodeMaterial({
      color: '#FFFFFF',
      vertexColors,
      roughness,
      metalness: 0.0,
      side: THREE.DoubleSide,
    });
    return attachGroundAnchoredSway(mat, uTime, {
      swayAmp,
      swayFreq,
      windStr: 1.0,
      refHeight,
    });
  };

  const makeWaterCattailHeadMat = (swayAmp: number, swayFreq: number, refHeight = 1.15) => {
    const textures = getSharedCattailVelvetTextures();
    const mat = new MeshStandardNodeMaterial({
      color: textures ? '#FFFFFF' : '#5A3418',
      map: textures?.map ?? null,
      bumpMap: textures?.bumpMap ?? null,
      bumpScale: 0.024,
      vertexColors: false,
      roughness: 0.96,
      metalness: 0.0,
      side: THREE.FrontSide,
    });
    return attachGroundAnchoredSway(mat, uTime, {
      swayAmp,
      swayFreq,
      windStr: 1.0,
      refHeight,
    });
  };

  // Helper: gently bobbing floating surface material via GPU TSL
  const makeFloatMat = (vertexColors: boolean, bobAmp = 0.016) => {
    const mat = new MeshStandardNodeMaterial({
      color: '#FFFFFF',
      vertexColors,
      roughness: 0.58,
      metalness: 0.02,
      side: THREE.DoubleSide,
    });
    mat.positionNode = Fn(() => {
      const wp = modelWorldMatrix.mul(vec4(positionLocal, 1.0)).xyz;
      const wave = sin(wp.x.mul(0.6).add(wp.z.mul(0.5)).add(uTime.mul(1.8))).mul(bobAmp);
      return vec3(positionLocal.x, positionLocal.y.add(wave), positionLocal.z);
    })();
    return mat;
  };

  // 1. Lilypads & Water Lily Blossoms
  if (lilyPadOnly.length > 0) {
    tagWaterEcoPickable(
      addInstanced('WaterLilypads', createLilypadGeometry(false), makeFloatMat(true, 0.016), lilyPadOnly),
      'lilypad',
      lilyPadOnly
    );
  }
  if (lilyPadBloom.length > 0) {
    tagWaterEcoPickable(
      addInstanced('WaterLilyBlossoms', createLilypadGeometry(true), makeFloatMat(true, 0.016), lilyPadBloom),
      'lilypad',
      lilyPadBloom
    );
  }

  // 2. Duckweed Mats
  if (duckweedList.length > 0) {
    addInstanced('WaterDuckweed', createDuckweedClusterGeometry(), makeFloatMat(true, 0.012), duckweedList);
  }

  // 3. Animated Hovering Dragonflies (2-layer GPU-instanced: textured segmented chitin + obsidian sphere eyes,
  //    plus semi-transparent Voronoi-veined wings hinged cleanly at the thorax with counter-phase flutter)
  if (dragonflyList.length > 0) {
    const { bodyGeo, wingGeo } = createDragonflyBodyAndWingGeometries();
    const dfTex = getSharedDragonflyTextures();

    // Shared per-instance seed ensures body and wings evaluate bit-for-bit identical hovering drift!
    const flySeeds = new Float32Array(dragonflyList.length);
    for (let i = 0; i < dragonflyList.length; i++) {
      flySeeds[i] = i * 2.371 + 0.45;
    }
    bodyGeo.setAttribute('aFlySeed', new THREE.InstancedBufferAttribute(flySeeds, 1));
    wingGeo.setAttribute('aFlySeed', new THREE.InstancedBufferAttribute(flySeeds, 1));

    // Live phase-accumulated uniforms allow zero-jump speed/size/spread/height/flap tuning from the Scene panel!
    const uDfPhase = uniform(0.0);
    const uDfWingPhase = uniform(0.0);
    const uDfSize = uniform(1.0);
    const uDfSpread = uniform(1.0);
    const uDfHeight = uniform(0.0);
    const livingUniforms = {
      uDfPhase,
      uDfWingPhase,
      uDfSize,
      uDfSpread,
      uDfHeight,
    };

    const dfBodyMat = new MeshStandardNodeMaterial({
      color: '#FFFFFF',
      map: dfTex?.bodyMap ?? null,
      bumpMap: dfTex?.bodyBumpMap ?? null,
      bumpScale: 0.014,
      vertexColors: true,
      roughness: 0.22,
      metalness: 0.45,
      side: THREE.FrontSide,
    });
    dfBodyMat.positionNode = Fn(() => {
      const seedP = attribute('aFlySeed', 'float');
      const dartT = uDfPhase.add(seedP);
      const driftX = sin(dartT).mul(0.46).mul(uDfSpread);
      const driftZ = sin(dartT.mul(2.0)).mul(0.28).mul(uDfSpread);
      const bobY = cos(dartT.mul(1.7)).mul(0.095);
      return vec3(
        positionLocal.x.mul(uDfSize).add(driftX),
        positionLocal.y.mul(uDfSize).add(bobY).add(uDfHeight),
        positionLocal.z.mul(uDfSize).add(driftZ)
      );
    })();
    const dfBodiesMesh = addInstanced('WaterDragonfliesBodies', bodyGeo, dfBodyMat, dragonflyList, false);
    if (dfBodiesMesh) dfBodiesMesh.userData.livingUniforms = livingUniforms;

    const dfWingMat = new MeshStandardNodeMaterial({
      color: '#FFFFFF',
      map: dfTex?.wingMap ?? null,
      transparent: true,
      depthWrite: false,
      alphaTest: 0.02,
      roughness: 0.14,
      metalness: 0.24,
      side: THREE.DoubleSide,
    });
    dfWingMat.positionNode = Fn(() => {
      const seedP = attribute('aFlySeed', 'float');
      const wingPhase = attribute('aWingPhase', 'float');
      const wingSpanU = uv().x; // 0.0 at thorax hinge -> 1.0 at wingtip!
      const wingFlap = sin(uDfWingPhase.add(seedP.mul(4.0)).add(wingPhase))
        .mul(0.088)
        .mul(wingSpanU);
      const dartT = uDfPhase.add(seedP);
      const driftX = sin(dartT).mul(0.46).mul(uDfSpread);
      const driftZ = sin(dartT.mul(2.0)).mul(0.28).mul(uDfSpread);
      const bobY = cos(dartT.mul(1.7)).mul(0.095);
      return vec3(
        positionLocal.x.mul(uDfSize).add(driftX),
        positionLocal.y.add(wingFlap).mul(uDfSize).add(bobY).add(uDfHeight),
        positionLocal.z.mul(uDfSize).add(driftZ)
      );
    })();
    const wingTints = ['#FFFFFF', '#E6FBFF', '#F3EEFF', '#FFF7E6', '#E8FFF5'];
    const wingInstances = dragonflyList.map((it, idx) => ({
      ...it,
      col: wingTints[idx % wingTints.length],
    }));
    const dfWingsMesh = addInstanced('WaterDragonfliesWings', wingGeo, dfWingMat, wingInstances, false);
    if (dfWingsMesh) dfWingsMesh.userData.livingUniforms = livingUniforms;
  }

  // 4. Shore Reeds & Multi-Variant Seamless Velvety Cattails
  if (reedList.length > 0) {
    tagWaterEcoPickable(
      addInstanced(
        'WaterReeds',
        createRibbonTuftGeometry(8, 1.15, 0.036, 0.26, 7, 0),
        makeSwayMat(false, 0.11, 1.85, 0.72, 1.12),
        reedList
      ),
      'reed',
      reedList
    );
  }
  if (cattailList.length > 0) {
    const ctBuckets: Array<typeof cattailList> = [[], [], []];
    cattailList.forEach((it, idx) => ctBuckets[idx % 3].push(it));
    const headTints = ['#FFFFFF', '#F5E8DC', '#E8D9CA', '#FFF6EE', '#DECBB8'];
    ctBuckets.forEach((list, vIdx) => {
      if (list.length === 0) return;
      const { headGeo, stemLeafGeo } = createOrganicCattailVariantParts(vIdx);
      tagWaterEcoPickable(
        addInstanced(
          `WaterCattailsStems_v${vIdx}`,
          stemLeafGeo,
          makeSwayMat(true, 0.085, 1.65, 0.78, 1.15),
          list
        ),
        'cattail',
        list
      );
      const headItems = list.map((it, idx) => ({
        ...it,
        col: headTints[(idx + vIdx * 2) % headTints.length],
      }));
      tagWaterEcoPickable(
        addInstanced(
          `WaterCattailsHeads_v${vIdx}`,
          headGeo,
          makeWaterCattailHeadMat(0.085, 1.65, 1.15),
          headItems
        ),
        'cattail',
        list
      );
    });
  }

  const rockMossCfg = Math.max(0, Math.min(1.6, cfg.rockMossLichen ?? 0.95));
  const rockWaterlineCfg = Math.max(0, Math.min(1.5, cfg.boulderWaterline ?? 1.0));
  const rockSpecularCfg = Math.max(0, Math.min(1.0, cfg.rockSpecular ?? 0.1));
  const rockMossScaleCfg = Math.max(0.45, Math.min(3.2, cfg.rockMossScale ?? 1.65));
  const rockMossBumpCfg = Math.max(0, Math.min(1.8, cfg.rockMossBump ?? 1.15));
  const rockMossTypeCfg = cfg.rockMossType ?? 'velvetCushion';
  const mossMeta =
    MOSS_LICHEN_TYPE_META.find((m) => m.id === rockMossTypeCfg) ?? MOSS_LICHEN_TYPE_META[0];
  const mossBundle =
    typeof document !== 'undefined' ? getMossTextureBundle(mossMeta.id) : null;

  // Live GPU uniforms allow zero-rebuild 60fps tuning of matte finish, moss density/scale/relief & waterline
  const uRockMossAmt = uniform(rockMossCfg);
  const uRockWaterline = uniform(rockWaterlineCfg);
  const uRockSpecular = uniform(rockSpecularCfg);
  const uRockMossScale = uniform(rockMossScaleCfg);
  const uRockMossBump = uniform(rockMossBumpCfg);

  const cMossPrimary = color(mossMeta.defaultColors[0]);
  const cMossSecondary = color(mossMeta.defaultColors[1]);
  const cMossAccent = color(mossMeta.defaultColors[2]);
  const mossTopBias = mossMeta.defaultTopBias;
  const mossBreakup = mossMeta.defaultBreakup;
  const mossLichenDust = mossMeta.defaultLichenDust;

  // Helper: zero-seam object-space triplanar rock material with real moss paint textures,
  // crisp stone fissure normal relief, and tunable matte-to-satin specular finish
  const makeTriplanarRockMat = (
    stoneMap: THREE.Texture | null,
    stoneNormalMap: THREE.Texture | null,
    uvScale: number,
    baseMatteRoughness: number,
    mossStrength: number,
    useWaterline = false
  ): THREE.Material => {
    if (!stoneMap) {
      return new THREE.MeshStandardMaterial({
        color: '#FFFFFF',
        roughness: Math.max(0.78, baseMatteRoughness),
        metalness: 0.0,
        envMapIntensity: 0.08,
      });
    }
    const mat = new MeshPhysicalNodeMaterial({
      color: '#FFFFFF',
      vertexColors: false,
      roughness: Math.max(0.78, baseMatteRoughness),
      metalness: 0.0,
      diffuseRoughness: 0.94,
      envMapIntensity: 0.03 + rockSpecularCfg * 0.12,
      side: THREE.FrontSide,
    });
    mat.userData.isRiverRockMat = true;
    const scaleNode = float(uvScale);
    const mossStrengthNode = float(mossStrength);
    const hasMossLayer = mossStrength > 0.001 && mossBundle !== null;

    const getTriplanarWeights = () => {
      const nAbs = abs(normalLocal);
      const rawW = pow(nAbs, vec3(5.0));
      const wSum = max(float(0.0001), rawW.x.add(rawW.y).add(rawW.z));
      return rawW.div(wSum);
    };

    const sampleTriplanarRgb = (tex: THREE.Texture, p: any) => {
      const tw = getTriplanarWeights();
      const cx = texture(tex, p.yz).rgb;
      const cy = texture(tex, p.xz).rgb;
      const cz = texture(tex, p.xy).rgb;
      return cx.mul(tw.x).add(cy.mul(tw.y)).add(cz.mul(tw.z));
    };

    const sampleTriplanarSurfGrad = (normalTex: THREE.Texture, p: any) => {
      const tw = getTriplanarWeights();
      const nYZ = texture(normalTex, p.yz).xyz.mul(2.0).sub(1.0);
      const nXZ = texture(normalTex, p.xz).xyz.mul(2.0).sub(1.0);
      const nXY = texture(normalTex, p.xy).xyz.mul(2.0).sub(1.0);
      const gYZ = vec3(0.0, nYZ.y, nYZ.x.negate()).mul(tw.x);
      const gXZ = vec3(nXZ.x.negate(), 0.0, nXZ.y).mul(tw.y);
      const gXY = vec3(nXY.x.negate(), nXY.y, 0.0).mul(tw.z);
      const rawGrad = gYZ.add(gXZ).add(gXY);
      return rawGrad.sub(normalLocal.mul(dot(rawGrad, normalLocal)));
    };

    const evalWaterlineHeight = () => {
      const wY = attribute('aWaterY', 'float');
      const rippleWobble = sin(positionWorld.x.mul(5.2).add(cos(positionWorld.z.mul(4.7)).mul(1.1)))
        .mul(0.028)
        .add(cos(positionWorld.z.mul(8.4).sub(positionWorld.x.mul(6.1))).mul(0.014));
      return positionWorld.y.sub(wY).add(rippleWobble);
    };

    const evalWetBand = () => {
      if (!useWaterline) return float(0.0);
      const hAbove = evalWaterlineHeight();
      const gain = max(float(0.001), uRockWaterline);
      return float(1.0)
        .sub(smoothstep(float(-0.04), float(0.24).mul(gain), hAbove))
        .mul(min(float(1.0), uRockWaterline));
    };

    // Real moss & lichen mask combining upward/crevice slope bias, macro colonies & moss painter maskMap
    const evalMossField = () => {
      if (!hasMossLayer || !mossBundle) {
        return {
          mossMask: float(0.0),
          rimMask: float(0.0),
          mossCol: vec3(0.0),
        };
      }
      const pLocal = positionLocal;
      const pMoss = pLocal.mul(uRockMossScale);
      const upLo = mix(float(-0.05), float(0.32), float(mossTopBias));
      const upHi = mix(float(0.55), float(0.84), float(mossTopBias));
      const nUp = smoothstep(upLo, upHi, normalWorld.y);

      const macroA = sin(pLocal.x.mul(2.55).add(cos(pLocal.z.mul(2.35)).mul(1.35)))
        .mul(0.5)
        .add(0.5);
      const macroB = cos(pLocal.z.mul(3.65).sub(pLocal.x.mul(1.85)).add(sin(pLocal.y.mul(2.9)).mul(0.8)))
        .mul(0.5)
        .add(0.5);
      const macro = macroA.mul(0.56).add(macroB.mul(0.44));
      const macroEnvelope = nUp.mul(smoothstep(float(0.16), float(0.68), macro));

      const texMask = sampleTriplanarRgb(mossBundle.maskMap, pMoss).r;
      const breakupShift = float(0.18 + mossBreakup * 0.14);
      const combined = macroEnvelope.mul(mix(float(0.52), texMask.mul(1.42).add(0.08), float(0.90)));
      let mask = smoothstep(breakupShift, breakupShift.add(float(0.17)), combined).mul(
        clamp(uRockMossAmt.mul(mossStrengthNode), float(0.0), float(1.35))
      );
      if (useWaterline) {
        const dryAbove = mix(
          float(1.0),
          smoothstep(float(0.02), float(0.20), evalWaterlineHeight()),
          smoothstep(float(0.0), float(0.15), uRockWaterline)
        );
        mask = mask.mul(dryAbove);
      }

      // Soft contact shadow halo right where moss cushions meet rock
      const rimMask = smoothstep(breakupShift.sub(float(0.08)), breakupShift.add(float(0.06)), combined)
        .mul(float(1.0).sub(smoothstep(breakupShift.add(float(0.04)), breakupShift.add(float(0.24)), combined)))
        .mul(clamp(uRockMossAmt.mul(mossStrengthNode), float(0.0), float(1.0)));

      // Multi-hue botanical bryophyte coloring driven by real moss detailMap + sunlit tips
      const mossDetail = sampleTriplanarRgb(mossBundle.detailMap, pMoss);
      const detailLum = clamp(
        mossDetail.r.mul(0.299).add(mossDetail.g.mul(0.587)).add(mossDetail.b.mul(0.114)),
        float(0.0),
        float(1.0)
      );
      const sunTilt = clamp(normalWorld.y.mul(0.45).add(0.5), float(0.0), float(1.0));
      const midMix = clamp(detailLum.mul(0.75).add(sunTilt.mul(0.25)), float(0.0), float(1.0));
      let mCol = mix(cMossPrimary, cMossSecondary, clamp(midMix.mul(1.32), float(0.0), float(1.0)));
      const tipMask = clamp(detailLum.sub(0.36).mul(1.65).add(sunTilt.mul(0.18)).sub(0.14), float(0.0), float(1.0));
      mCol = mix(mCol, cMossAccent, tipMask.mul(0.78));
      mCol = mCol.mul(mix(vec3(0.72), mossDetail.mul(1.26), float(0.92)));

      if (mossLichenDust > 0.02) {
        const dustFleck = smoothstep(float(0.66), float(0.92), macroB.mul(0.55).add(detailLum.mul(0.45)));
        mCol = mix(mCol, vec3(0.82, 0.85, 0.76), dustFleck.mul(float(mossLichenDust * 0.58)));
      }

      return {
        mossMask: clamp(mask, float(0.0), float(0.98)),
        rimMask,
        mossCol: mCol,
      };
    };

    mat.colorNode = Fn(() => {
      const stone = sampleTriplanarRgb(stoneMap, positionLocal.mul(scaleNode));
      const lum = stone.r.mul(0.299).add(stone.g.mul(0.587)).add(stone.b.mul(0.114));
      const aoRelief = mix(float(0.78), float(1.07), smoothstep(0.24, 0.80, lum));
      let col = stone.mul(aoRelief);

      // Crisp pale crustose lichen flecks on weathered upper granite (only subtle dry specks, zero green smear)
      const pL = positionLocal;
      const lWave = sin(pL.x.mul(7.4).sub(pL.z.mul(5.9)).add(cos(pL.y.mul(7.6)).mul(1.5)))
        .mul(cos(pL.z.mul(8.3).add(pL.y.mul(4.6))))
        .mul(0.5)
        .add(0.5);
      const lMask = smoothstep(0.68, 0.91, lWave)
        .mul(smoothstep(-0.05, 0.55, normalWorld.y))
        .mul(min(float(1.1), uRockMossAmt))
        .mul(0.32);
      const lichenCol = mix(vec3(0.68, 0.71, 0.62), vec3(0.77, 0.67, 0.48), lum);
      col = mix(col, lichenCol, lMask);

      if (hasMossLayer) {
        const { mossMask, rimMask, mossCol } = evalMossField();
        // Ground moss cushions against stone with a subtle ambient-occlusion contact rim
        col = col.mul(float(1.0).sub(rimMask.mul(0.26)));
        col = mix(col, mossCol, mossMask);
      }

      if (useWaterline) {
        const hAbove = evalWaterlineHeight();
        const wetBand = evalWetBand();
        const algaeRim = smoothstep(-0.06, 0.05, hAbove)
          .mul(float(1.0).sub(smoothstep(0.06, 0.22, hAbove)))
          .mul(0.42)
          .mul(min(float(1.0), uRockWaterline));
        const darkened = col.mul(mix(float(1.0), float(0.46), wetBand));
        col = mix(darkened, vec3(0.15, 0.23, 0.13), algaeRim);
      }
      return col;
    })();

    // Triplanar rock fracture & mineral grain bump + real moss cushion normal relief
    if (stoneNormalMap || (hasMossLayer && mossBundle)) {
      mat.normalNode = Fn(() => {
        let localPerturb: any = vec3(0.0, 0.0, 0.0);
        if (stoneNormalMap) {
          const stoneGrad = sampleTriplanarSurfGrad(stoneNormalMap, positionLocal.mul(scaleNode));
          const stoneBumpGain = float(0.38).add(uRockMossBump.mul(0.28));
          localPerturb = localPerturb.sub(stoneGrad.mul(stoneBumpGain));
        }
        if (hasMossLayer && mossBundle) {
          const { mossMask } = evalMossField();
          const mossGrad = sampleTriplanarSurfGrad(
            mossBundle.normalMap,
            positionLocal.mul(uRockMossScale)
          );
          const mossBumpGain = uRockMossBump.mul(0.95).mul(mossMask);
          localPerturb = localPerturb.sub(mossGrad.mul(mossBumpGain));
        }
        return transformNormalToView(normalize(normalLocal.add(localPerturb)));
      })();
    }

    // Matte stone roughness + velvety matte moss + gentle damp-satin waterline
    mat.roughnessNode = Fn(() => {
      const stone = sampleTriplanarRgb(stoneMap, positionLocal.mul(scaleNode));
      const lum = stone.r.mul(0.299).add(stone.g.mul(0.587)).add(stone.b.mul(0.114));
      const uSpec = clamp(uRockSpecular, float(0.0), float(1.0));
      const dryRough = clamp(
        mix(float(baseMatteRoughness), float(0.74), uSpec).add(lum.sub(0.5).mul(0.08)),
        float(0.68),
        float(0.99)
      );
      let rOut = dryRough;
      if (hasMossLayer) {
        const { mossMask } = evalMossField();
        rOut = mix(rOut, float(0.97), mossMask);
      }
      if (useWaterline) {
        const wetGain = clamp(uRockWaterline, float(0.0), float(1.0));
        const wetRough = mix(float(0.62), float(0.24), wetGain);
        rOut = mix(rOut, wetRough, evalWetBand());
      }
      return rOut;
    })();

    mat.specularIntensityNode = Fn(() => {
      const uSpec = clamp(uRockSpecular, float(0.0), float(1.0));
      let specOut = mix(float(0.02), float(0.16), uSpec);
      if (hasMossLayer) {
        const { mossMask } = evalMossField();
        specOut = mix(specOut, float(0.01), mossMask);
      }
      if (useWaterline) {
        const wetGain = clamp(uRockWaterline, float(0.0), float(1.0));
        const wetSpec = mix(float(0.14), float(0.52), wetGain);
        specOut = mix(specOut, wetSpec, evalWetBand());
      }
      return specOut;
    })();

    return mat;
  };

  // 5. Large Shoreline Rocks & Mossy Boulders (3 high-detail smooth-welded variants + clean stone base + real moss paint + matte finish)
  if (rockList.length > 0) {
    const rockTex = getSharedRiverRockTextures();
    const rockBuckets: Array<typeof rockList> = [[], [], []];
    rockList.forEach((it, idx) => rockBuckets[idx % 3].push(it));
    rockBuckets.forEach((list, vIdx) => {
      if (list.length === 0) return;
      const geo = createStreamBoulderGeometry(vIdx as 0 | 1 | 2);
      const waterHeights = new Float32Array(list.length);
      for (let i = 0; i < list.length; i++) {
        waterHeights[i] = list[i].waterY ?? IslandTerrain.waterLevel;
      }
      geo.setAttribute('aWaterY', new THREE.InstancedBufferAttribute(waterHeights, 1));
      const mossStrength = vIdx === 1 ? 1.05 : vIdx === 0 ? 0.68 : 0.44;
      const uvScale = vIdx === 1 ? 0.62 : 0.68;
      const matteRough = vIdx === 1 ? 0.95 : vIdx === 0 ? 0.93 : 0.90;
      addInstanced(
        `RiverbedRocks_v${vIdx}`,
        geo,
        makeTriplanarRockMat(
          rockTex?.stoneMap ?? null,
          rockTex?.stoneNormalMap ?? null,
          uvScale,
          matteRough,
          mossStrength,
          true
        ),
        list
      );
    });
  }

  // 6. Smooth Natural Bank Weeds, Soaking Emergent Grasses, Clover, 3-Species Wildflowers & Ferns
  if (bankWeedList.length > 0) {
    const weedBuckets: Array<typeof bankWeedList> = [[], []];
    bankWeedList.forEach((it, idx) => weedBuckets[idx % 2].push(it));
    weedBuckets.forEach((list, vIdx) => {
      if (list.length === 0) return;
      addInstanced(
        `WaterBankWeeds_v${vIdx}`,
        createRibbonTuftGeometry(8 + vIdx * 2, 0.48, 0.036, 0.22, 7, vIdx),
        makeSwayMat(false, 0.088, 2.0, 0.74, 0.52),
        list
      );
    });
  }
  if (shoreSoakGrassList.length > 0) {
    addInstanced(
      'WaterShoreSoakingGrass',
      createRibbonTuftGeometry(9, 0.44, 0.024, 0.26, 7, 2),
      makeSwayMat(false, 0.095, 2.1, 0.62, 0.48),
      shoreSoakGrassList
    );
  }
  if (shoreCloverList.length > 0) {
    addInstanced(
      'WaterBankClover',
      createCloverPatchGeometry(),
      makeSwayMat(true, 0.042, 1.8, 0.68, 0.16),
      shoreCloverList
    );
  }
  if (wildflowerList.length > 0) {
    const flowerBuckets: Array<typeof wildflowerList> = [[], [], [], []];
    const preferIris =
      cfg.foliagePalette === 'woodlandFernsIrises' ||
      cfg.presetId === 'creek' ||
      cfg.presetId === 'stream' ||
      cfg.presetId === 'naturalBrook' ||
      cfg.presetId === 'river' ||
      cfg.presetId === 'waterfall' ||
      cfg.presetId === 'rainPond';
    wildflowerList.forEach((it, idx) => {
      // Favor Variant 3 (Yellow Flag Iris) for woodland creeks & brooks!
      const vIdx = preferIris ? (idx % 5 < 3 ? 3 : idx % 3) : idx % 4;
      flowerBuckets[vIdx].push(it);
    });
    flowerBuckets.forEach((list, vIdx) => {
      if (list.length === 0) return;
      addInstanced(
        `WaterShoreWildflowers_v${vIdx}`,
        createSculptedWildflowerVariantGeometry(vIdx as 0 | 1 | 2 | 3),
        makeSwayMat(true, 0.075, 1.9, 0.62, 0.44),
        list
      );
    });
  }
  if (fernList.length > 0) {
    addInstanced(
      'WaterBankFerns',
      createRibbonTuftGeometry(9, 0.62, 0.072, 0.42, 7, 1),
      makeSwayMat(false, 0.07, 1.5, 0.72, 0.62),
      fernList
    );
  }
  if (false && mossyLogList.length > 0) {
    // Real Gruffalo bark + real velvetCushion moss & lichen system blended via world-space normal
    const gruffaloBark = getSilvanGruffaloBarkTextures('#6E4932', 512);
    const mossBundle = getMossTextureBundle('velvetCushion');
    if (gruffaloBark.map) {
      gruffaloBark.map.wrapS = gruffaloBark.map.wrapT = THREE.RepeatWrapping;
      gruffaloBark.map.needsUpdate = true;
    }
    if (gruffaloBark.normalMap) {
      gruffaloBark.normalMap.wrapS = gruffaloBark.normalMap.wrapT = THREE.RepeatWrapping;
      gruffaloBark.normalMap.needsUpdate = true;
    }
    if (mossBundle.detailMap) {
      mossBundle.detailMap.wrapS = mossBundle.detailMap.wrapT = THREE.RepeatWrapping;
      mossBundle.detailMap.needsUpdate = true;
    }
    if (mossBundle.maskMap) {
      mossBundle.maskMap.wrapS = mossBundle.maskMap.wrapT = THREE.RepeatWrapping;
      mossBundle.maskMap.needsUpdate = true;
    }

    const barkUv = uv().mul(vec3(2.4, 1.35, 1.0).xy);
    const barkSample = texture(gruffaloBark.map, barkUv);
    const mossUv = uv().mul(vec3(3.2, 2.2, 1.0).xy);
    const mossDetail = texture(mossBundle.detailMap, mossUv);
    const mossMaskTex = texture(mossBundle.maskMap, positionWorld.xz.mul(0.85));

    // Grow real moss organically on top-facing surfaces with organic breakup from moss maskMap
    const upFacing = smoothstep(float(0.18), float(0.76), normalWorld.y);
    const patchNoise = mossMaskTex.r.mul(0.85).add(sin(positionWorld.x.mul(3.7).add(positionWorld.z.mul(2.9))).mul(0.15));
    const mossBlend = clamp(upFacing.mul(smoothstep(float(0.28), float(0.72), patchNoise)).mul(1.15), float(0), float(1));
    const mossTint = mix(color('#2E5C26'), color('#6BA844'), mossDetail.r);

    // Subtle damp darkening along the underside near water
    const wetDark = mix(float(0.62), float(1.0), smoothstep(float(-0.2), float(0.35), normalWorld.y));
    const logBarkMat = new MeshStandardNodeMaterial({
      roughness: 0.88,
      metalness: 0.02,
      normalMap: gruffaloBark.normalMap,
      normalScale: new THREE.Vector2(1.45, 1.45),
    });
    logBarkMat.colorNode = mix(barkSample.rgb.mul(wetDark), mossTint, mossBlend);
    logBarkMat.roughnessNode = mix(float(0.82), float(0.96), mossBlend);

    addInstanced(
      'WaterMossyDriftwoodLogs',
      createMossyDriftwoodGeometry(),
      logBarkMat,
      mossyLogList
    );
  }

  // 6b. Organic overhanging bank grass tufts (leaning gently over the lowered dirt shelf)
  if (bankOverhangTuftList.length > 0) {
    const overhangBuckets: Array<typeof bankOverhangTuftList> = [[], []];
    bankOverhangTuftList.forEach((it, idx) => overhangBuckets[idx % 2].push(it));
    overhangBuckets.forEach((list, vIdx) => {
      if (list.length === 0) return;
      addInstanced(
        `WaterBankOverhangTufts_v${vIdx}`,
        createOverhangTurfTuftGeometry(vIdx),
        makeSwayMat(true, 0.048, 1.85, 0.8, 0.36),
        list
      );
    });
  }

  // 7. Submerged Riverbed Pebbles & Dry-to-Damp Shoreline Edge Pebbles
  if (bankEdgePebbleList.length > 0) {
    const rockTex = getSharedRiverRockTextures();
    const edgeBuckets: Array<typeof bankEdgePebbleList> = [[], []];
    bankEdgePebbleList.forEach((it, idx) => edgeBuckets[idx % 2].push(it));
    edgeBuckets.forEach((list, vIdx) => {
      if (list.length === 0) return;
      const geo = createRiverPebbleGeometry(vIdx as 0 | 1);
      const waterHeights = new Float32Array(list.length);
      for (let i = 0; i < list.length; i++) {
        waterHeights[i] = list[i].waterY ?? IslandTerrain.waterLevel;
      }
      geo.setAttribute('aWaterY', new THREE.InstancedBufferAttribute(waterHeights, 1));
      addInstanced(
        `WaterBankEdgePebbles_v${vIdx}`,
        geo,
        makeTriplanarRockMat(
          rockTex?.stoneMap ?? null,
          rockTex?.stoneNormalMap ?? null,
          0.78,
          0.92,
          0,
          true
        ),
        list
      );
    });
  }
  if (pebbleList.length > 0) {
    const rockTex = getSharedRiverRockTextures();
    const pebBuckets: Array<typeof pebbleList> = [[], []];
    pebbleList.forEach((it, idx) => pebBuckets[idx % 2].push(it));
    pebBuckets.forEach((list, vIdx) => {
      if (list.length === 0) return;
      const geo = createRiverPebbleGeometry(vIdx as 0 | 1);
      const waterHeights = new Float32Array(list.length);
      for (let i = 0; i < list.length; i++) {
        waterHeights[i] = list[i].waterY ?? IslandTerrain.waterLevel;
      }
      geo.setAttribute('aWaterY', new THREE.InstancedBufferAttribute(waterHeights, 1));
      addInstanced(
        `RiverbedPebbles_v${vIdx}`,
        geo,
        makeTriplanarRockMat(
          rockTex?.stoneMap ?? null,
          rockTex?.stoneNormalMap ?? null,
          0.72,
          0.88,
          0,
          true
        ),
        list
      );
    });
  }
  if (underWeedList.length > 0) {
    addInstanced(
      'RiverbedGreenery',
      createRibbonTuftGeometry(6, 0.92, 0.052, 0.22, 7, 0),
      makeSwayMat(false, 0.14, 2.2, 0.74, 0.92),
      underWeedList
    );
  }

  // 8. Ocean & Coastal Reef Life (Coral, Kelp Seaweed, Seashells)
  if (coralList.length > 0) {
    addInstanced(
      'OceanCoralReefs',
      createCoralClusterGeometry(),
      new THREE.MeshStandardMaterial({ color: '#FFFFFF', vertexColors: true, roughness: 0.72 }),
      coralList
    );
  }
  if (seaweedList.length > 0) {
    addInstanced(
      'OceanSeaweedKelp',
      createRibbonTuftGeometry(5, 1.0, 0.068, 0.24, 7, 2),
      makeSwayMat(false, 0.18, 1.75, 0.65, 1.0),
      seaweedList
    );
  }
  if (shellList.length > 0) {
    addInstanced(
      'OceanSeashells',
      createSeashellGeometry(),
      new THREE.MeshStandardMaterial({
        color: '#FFFFFF',
        roughness: 0.34,
        metalness: 0.06,
        side: THREE.DoubleSide,
      }),
      shellList
    );
  }

  group.userData.updateRockUniforms = (nextCfg?: WaterMakerConfig) => {
    const nextSpec = Math.max(0, Math.min(1.0, nextCfg?.rockSpecular ?? 0.1));
    uRockMossAmt.value = Math.max(0, Math.min(1.6, nextCfg?.rockMossLichen ?? 0.95));
    uRockWaterline.value = Math.max(0, Math.min(1.5, nextCfg?.boulderWaterline ?? 1.0));
    uRockSpecular.value = nextSpec;
    uRockMossScale.value = Math.max(0.45, Math.min(3.2, nextCfg?.rockMossScale ?? 1.65));
    uRockMossBump.value = Math.max(0, Math.min(1.8, nextCfg?.rockMossBump ?? 1.15));
    const nextEnv = 0.03 + nextSpec * 0.12;
    group.traverse((obj) => {
      const m = (obj as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined;
      if (m && m.userData?.isRiverRockMat) {
        m.envMapIntensity = nextEnv;
      }
    });
  };

  registerWaterDepthObstacles(terrain, group.children.length > 0 ? waterDepthObstacles : []);
  return group.children.length > 0 ? group : null;
}
