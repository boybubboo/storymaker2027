import * as THREE from 'three';
import { MeshStandardNodeMaterial } from 'three/webgpu';
import {
  Fn,
  If,
  abs,
  attribute,
  cameraPosition,
  clamp,
  cos,
  dot,
  float,
  length,
  max,
  min,
  mix,
  modelWorldMatrix,
  normalView,
  normalize,
  positionGeometry,
  positionLocal,
  positionViewDirection,
  pow,
  select,
  sin,
  smoothstep,
  uniform,
  vec2,
  vec3,
  vec4,
} from 'three/tsl';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type {
  GrassExtraPropKind,
  GrassFieldConfig,
  GrassPresetId,
  GrassVarietyKind,
  TerrainData,
} from '../../types/maker';
import {
  IslandTerrain,
  getTerrainRadius,
  isInsideCarvedCave,
  isInsideMountainCave,
  resolveGrassExtraProps,
  resolveGrassVarieties,
  resolveGrassZoneConfig,
  sampleTerrainHeight,
  terrainHasMainMountainCave,
} from '../../utils/terrain';
import { asIslandFloatUniformNode } from '../island/waterAndMaterials';
import { buildMushroomVarietyGeometry } from '../foliage/mushroomBuilder';
import {
  createWeedsJsArrowheadRushGeometry,
  createWeedsJsBlackthornBrambleGeometry,
  createWeedsJsBlueFescueGeometry,
  createWeedsJsBrackenFernGeometry,
  createWeedsJsButterburGeometry,
  createWeedsJsChicoryBurnetGeometry,
  createWeedsJsDuckweedFrogbitGeometry,
  createWeedsJsFoxgloveMulleinGeometry,
  createWeedsJsHazelScrubGeometry,
  createWeedsJsHeritageWheatGeometry,
  createWeedsJsHorsetailGeometry,
  createWeedsJsLavenderLupineGeometry,
  createWeedsJsMarshMarigoldGeometry,
  createWeedsJsMeadowWildflowerGeometry,
  createWeedsJsMeadowsweetLoosestrifeGeometry,
  createWeedsJsVariegatedSedgeGeometry,
  createWeedsJsWaterLilyGeometry,
  createWeedsJsWildCarrotYarrowGeometry,
  createWeedsJsWildGarlicGeometry,
  createWeedsJsWoodAnemoneGeometry,
  createWeedsJsWoodlandFernGeometry,
} from './weedsJsFloraBuilders';

/**
 * Shared live TSL uniforms for all GPU-instanced WeedsJS flora & grass props.
 * Updated once per frame by StylizedGrassSystem.update() so every fern, wildflower,
 * wheat spike, butterbur leaf, marsh marigold, and reed bends gracefully away from
 * Nigel / any active character, responds to live wind speed, and glows with backlit
 * subsurface leaf translucency synchronized to the live sun!
 */
const sharedFloraLiveUniforms = {
  uHeroPos: uniform(new THREE.Vector3(0, -999, 0)),
  uHeroActive: uniform(0.0),
  uWindStrength: uniform(1.0),
  uSunDir: uniform(new THREE.Vector3(0.45, 0.78, 0.42).normalize()),
  uSunColor: uniform(new THREE.Color('#FFF4D6')),
  uSunIntensity: uniform(1.6),
};

export function syncGrassEcosystemLiveUniforms(params: {
  heroPos?: THREE.Vector3 | null;
  heroActive: boolean;
  windStrength: number;
  sunDir: THREE.Vector3;
  sunColor: THREE.Color;
  sunIntensity: number;
}): void {
  sharedFloraLiveUniforms.uHeroActive.value = params.heroActive ? 1.0 : 0.0;
  if (params.heroPos) {
    sharedFloraLiveUniforms.uHeroPos.value.copy(params.heroPos);
  }
  sharedFloraLiveUniforms.uWindStrength.value = THREE.MathUtils.clamp(
    Number.isFinite(params.windStrength) ? params.windStrength : 1.0,
    0.15,
    3.6
  );
  sharedFloraLiveUniforms.uSunDir.value.copy(params.sunDir).normalize();
  sharedFloraLiveUniforms.uSunColor.value.copy(params.sunColor);
  sharedFloraLiveUniforms.uSunIntensity.value = THREE.MathUtils.clamp(
    Number.isFinite(params.sunIntensity) ? params.sunIntensity : 1.6,
    0.1,
    3.2
  );
}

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

function mergeColoredParts(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const merged = mergeGeometries(parts, false) ?? parts[0];
  for (const p of parts) {
    if (p !== merged) p.dispose();
  }
  return merged;
}

/** Smooth Hermite smoothstep helper in [0, 1] */
function smoothstep01(edge0: number, edge1: number, x: number): number {
  const t = THREE.MathUtils.clamp((x - edge0) / Math.max(1e-5, edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

/** Deterministic 3D hash in [0, 1) for seam-free isotropic noise */
function hash3D(ix: number, iy: number, iz: number): number {
  const n = Math.sin(ix * 127.1 + iy * 311.7 + iz * 74.7) * 43758.5453123;
  return n - Math.floor(n);
}

/** Smooth trilinear 3D value noise in [0, 1] (100% periodic on cylinder (cos θ, v, sin θ)!) */
function valueNoise3D(x: number, y: number, z: number): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const iz = Math.floor(z);
  const fx = x - ix;
  const fy = y - iy;
  const fz = z - iz;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);
  const uz = fz * fz * (3 - 2 * fz);

  const n000 = hash3D(ix, iy, iz);
  const n100 = hash3D(ix + 1, iy, iz);
  const n010 = hash3D(ix, iy + 1, iz);
  const n110 = hash3D(ix + 1, iy + 1, iz);
  const n001 = hash3D(ix, iy, iz + 1);
  const n101 = hash3D(ix + 1, iy, iz + 1);
  const n011 = hash3D(ix, iy + 1, iz + 1);
  const n111 = hash3D(ix + 1, iy + 1, iz + 1);

  const nx00 = n000 + (n100 - n000) * ux;
  const nx10 = n010 + (n110 - n010) * ux;
  const nx01 = n001 + (n101 - n001) * ux;
  const nx11 = n011 + (n111 - n011) * ux;

  const nxy0 = nx00 + (nx10 - nx00) * uy;
  const nxy1 = nx01 + (nx11 - nx01) * uy;

  return nxy0 + (nxy1 - nxy0) * uz;
}

/**
 * Smooth C²-continuous botanical ribbon blade with base-to-tip vertex color gradient,
 * natural sheath-to-point taper, gentle organic lateral S-wave, and graceful droop (zero angular kinks!).
 */
function createCurvedBladePart(
  height: number,
  width: number,
  arch: number,
  yaw: number,
  ox: number,
  oz: number,
  baseHex: string,
  tipHex: string,
  segs = 7,
  twistRad = 0,
  droopStart = 0,
  droopAmt = 0,
  lateralWave = 0
): THREE.BufferGeometry {
  const actualSegs = Math.max(5, segs);
  const baseCol = new THREE.Color(baseHex);
  const tipCol = new THREE.Color(tipHex);
  const tmpCol = new THREE.Color();

  const positions: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];

  const evalSpine = (t: number): { cx: number; cy: number; cz: number; sideX: number; sideZ: number; halfW: number } => {
    // Organic botanical width profile: slightly snug root sheath -> full lower/mid ribbon -> smooth slender point
    const sheath = THREE.MathUtils.lerp(0.62, 1.0, smoothstep01(0.0, 0.2, t));
    const tipTaper = Math.pow(Math.max(0, 1.0 - t), 0.72);
    const halfW = t >= 0.999 ? 0.0 : width * sheath * (0.12 + 0.88 * tipTaper);

    const curYaw = yaw + twistRad * (t * t * (1.35 - 0.35 * t));
    const cosA = Math.cos(curYaw);
    const sinA = Math.sin(curYaw);
    const sideX = -sinA;
    const sideZ = cosA;

    // Smooth cantilever arch: emerges nearly vertical at ground (t=0) and arches gracefully outward
    const archCurve = t * t * (1.55 - 0.55 * t);
    let cy = t * height;
    let out = archCurve * arch;

    // Replace hard angular kinks with a C²-continuous organic natural droop
    if (droopStart > 0 && droopAmt > 0) {
      const dt = smoothstep01(Math.max(0.18, droopStart - 0.14), 1.0, t);
      cy -= dt * dt * droopAmt * height * 0.78;
      out += dt * droopAmt * height * 0.52;
      if (t > 0.05) cy = Math.max(0.018, cy);
    }

    // Subtle organic lateral S-wave so blades never feel ruler-straight
    const swayLat = lateralWave !== 0 ? Math.sin(t * Math.PI * 1.18) * lateralWave * t : 0;

    const cx = ox + cosA * out + sideX * swayLat;
    const cz = oz + sinA * out + sideZ * swayLat;
    return { cx, cy, cz, sideX, sideZ, halfW };
  };

  // Build rows 0 .. actualSegs - 1 as quads, and final tip (t = 1) as clean pointed vertex
  for (let s = 0; s < actualSegs; s++) {
    const t = s / actualSegs;
    const p = evalSpine(t);
    // Subtle organic transverse camber (edges lifted a hair so light wraps smoothly)
    const camberLift = p.halfW * 0.08 * Math.sin(t * Math.PI);
    tmpCol.copy(baseCol).lerp(tipCol, Math.pow(t, 0.88));

    positions.push(p.cx - p.sideX * p.halfW, p.cy + camberLift, p.cz - p.sideZ * p.halfW);
    positions.push(p.cx + p.sideX * p.halfW, p.cy + camberLift, p.cz + p.sideZ * p.halfW);
    colors.push(tmpCol.r, tmpCol.g, tmpCol.b, tmpCol.r, tmpCol.g, tmpCol.b);
  }
  const tipP = evalSpine(1.0);
  const tipIdx = actualSegs * 2;
  positions.push(tipP.cx, tipP.cy, tipP.cz);
  colors.push(tipCol.r, tipCol.g, tipCol.b);

  for (let s = 0; s < actualSegs - 1; s++) {
    const r0 = s * 2;
    const r1 = r0 + 2;
    indices.push(r0, r0 + 1, r1, r0 + 1, r1 + 1, r1);
  }
  const lastRow = (actualSegs - 1) * 2;
  indices.push(lastRow, lastRow + 1, tipIdx);

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  const nonIndexed = geo.toNonIndexed();
  geo.dispose();
  return nonIndexed;
}

/** 1. Weedy Meadow Grass: natural, softly arching uneven blades, smooth nodding seed stalks & organic panicles (3 variants!) */
function createWeedyWheatClumpGeometry(variant = 0): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const seed = 1.37 + variant * 5.19;
  const bladeCount = variant === 0 ? 13 : variant === 1 ? 11 : 14;
  const basePalette = ['#4E7A26', '#5F8C2C', '#6F9532', '#477024'];
  const greenTips = ['#B6D24A', '#C9DD52', '#9FC244', '#D4DF5C'];
  const warmTips = ['#CCB252', '#BDA048', '#D7C062'];

  for (let i = 0; i < bladeCount; i++) {
    const r1 = hash3D(i * 3.1, variant * 7.3, 1.1);
    const r2 = hash3D(i * 5.7, variant * 2.9, 4.7);
    const r3 = hash3D(i * 9.3, variant * 4.1, 8.3);
    const r4 = hash3D(i * 2.3, variant * 11.7, 3.5);

    const yaw = (i / bladeCount) * Math.PI * 2 + (r1 - 0.5) * 0.52 + variant * 0.7;
    const isOuter = i >= Math.floor(bladeCount * 0.62);
    const h = isOuter ? 0.24 + r2 * 0.28 : 0.40 + r2 * 0.34;
    const w = isOuter ? 0.009 + r3 * 0.011 : 0.012 + r3 * 0.014;
    const arch = h * (0.42 + r4 * 0.36);
    const radOff = 0.015 + r1 * 0.075;
    const ox = Math.cos(yaw + 0.4) * radOff;
    const oz = Math.sin(yaw + 0.4) * radOff;
    const twist = (r3 - 0.5) * 0.52;
    const hasDroop = r4 > 0.52;
    const droopAmt = hasDroop ? 0.14 + r2 * 0.20 : 0.0;
    const latWave = (r1 - 0.5) * 0.045;
    const driedTip = r3 > 0.68;

    const baseHex = basePalette[(i + variant) % basePalette.length];
    const tipHex = driedTip
      ? warmTips[(i + variant) % warmTips.length]
      : greenTips[(i + variant) % greenTips.length];

    parts.push(
      createCurvedBladePart(
        h,
        w,
        arch,
        yaw,
        ox,
        oz,
        baseHex,
        tipHex,
        7,
        twist,
        hasDroop ? 0.54 : 0,
        droopAmt,
        latWave
      )
    );
  }

  // Smooth gracefully nodding meadow grass culms with soft overlapping ovoid spikelets & fine curved awns
  const stalkCount = variant === 1 ? 3 : variant === 2 ? 5 : 4;
  const tmpUp = new THREE.Vector3(0, 1, 0);
  const earColors = ['#9EB248', '#B8BE4E', '#CFC258', '#C3AA4C'];

  for (let e = 0; e < stalkCount; e++) {
    const r1 = hash3D(e * 4.3, seed, 2.7);
    const r2 = hash3D(e * 7.9, seed, 6.1);
    const r3 = hash3D(e * 2.1, seed, 9.4);
    const yaw = (e / stalkCount) * Math.PI * 2 + r1 * 0.9 + variant * 1.1;
    const h = 0.48 + r2 * 0.28;
    const lean = 0.11 + r3 * 0.11;
    const ox = Math.cos(yaw) * (0.02 + r1 * 0.05);
    const oz = Math.sin(yaw) * (0.02 + r1 * 0.05);
    const cx = Math.cos(yaw) * lean;
    const cz = Math.sin(yaw) * lean;
    const sc = 0.8 + r2 * 0.28;

    // Gentle parabolic nodding stalk (10 smooth segments — zero jagged bends!)
    const stalkCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(ox, 0, oz),
      new THREE.Vector3(ox + cx * 0.18, h * 0.34, oz + cz * 0.18),
      new THREE.Vector3(ox + cx * 0.56, h * 0.72, oz + cz * 0.56),
      new THREE.Vector3(ox + cx * 1.05, h * 0.96, oz + cz * 1.05),
      new THREE.Vector3(ox + cx * 1.32, h * 0.93, oz + cz * 1.32),
    ]);
    const stalkGeo = new THREE.TubeGeometry(stalkCurve, 10, 0.0042 * sc, 5, false);
    parts.push(prepGeoForColorMerge(stalkGeo, e % 2 === 0 ? '#7D9E3B' : '#90AA44'));
    stalkGeo.dispose();

    // Soft layered botanical grain spikelets along upper nodding tip
    const grainCount = 5;
    for (let g = 0; g < grainCount; g++) {
      const frac = 0.74 + (g / (grainCount - 1)) * 0.24;
      const pt = stalkCurve.getPoint(frac);
      const tan = stalkCurve.getTangent(frac).normalize();
      const q = new THREE.Quaternion().setFromUnitVectors(tmpUp, tan);
      const side = g % 2 === 0 ? 1 : -1;
      const taper = 1.0 - (g / grainCount) * 0.28;
      const grain = new THREE.SphereGeometry(0.0115 * sc * taper, 6, 5);
      grain.scale(0.68, 1.65, 0.58);
      grain.rotateZ(side * 0.22);
      grain.translate(side * 0.0055 * sc, 0, ((g % 3) - 1) * 0.003 * sc);
      grain.applyQuaternion(q);
      grain.translate(pt.x, pt.y, pt.z);
      parts.push(prepGeoForColorMerge(grain, earColors[(e + g + variant) % earColors.length]));
      grain.dispose();
    }

    // Delicate slender awns trailing off the nodding ear
    const tipPt = stalkCurve.getPoint(0.97);
    const tipTan = stalkCurve.getTangent(0.97).normalize();
    const earQuat = new THREE.Quaternion().setFromUnitVectors(tmpUp, tipTan);
    for (let a = 0; a < 3; a++) {
      const ayaw = e * 1.7 + a * 2.05;
      const awnLen = (0.055 + (a % 2) * 0.022) * sc;
      const awn = new THREE.ConeGeometry(0.0014, awnLen, 4);
      awn.translate(0, awnLen * 0.5 + 0.015 * sc, 0);
      awn.rotateZ(0.16 + (a % 2) * 0.1);
      awn.rotateY(ayaw);
      awn.applyQuaternion(earQuat);
      awn.translate(tipPt.x, tipPt.y, tipPt.z);
      parts.push(prepGeoForColorMerge(awn, '#DDD17E'));
      awn.dispose();
    }
  }
  return mergeColoredParts(parts);
}

/** 1b. Dried Wild Weed: softly curling weathered ochre-brown blades & graceful dry seed stems (2 variants!) */
function createDeadWeedGeometry(variant = 0): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const bladeCount = variant === 0 ? 11 : 10;
  const basePalette = ['#4E3720', '#5C4125', '#48331E', '#64482A'];
  const tipPalette = ['#9E7B3D', '#B6954B', '#8E6D36', '#C3A354'];

  for (let i = 0; i < bladeCount; i++) {
    const r1 = hash3D(i * 3.7, variant * 6.1, 2.3);
    const r2 = hash3D(i * 6.3, variant * 4.9, 5.7);
    const r3 = hash3D(i * 8.1, variant * 3.3, 9.1);
    const r4 = hash3D(i * 1.9, variant * 9.7, 7.2);

    const yaw = (i / bladeCount) * Math.PI * 2 + (r1 - 0.5) * 0.58 + variant * 0.9;
    const h = 0.24 + r2 * 0.34;
    const w = 0.009 + r3 * 0.009;
    const arch = h * (0.48 + r4 * 0.38);
    const radOff = 0.015 + r1 * 0.065;
    const ox = Math.cos(yaw - 0.3) * radOff;
    const oz = Math.sin(yaw - 0.3) * radOff;
    const twist = (r3 - 0.5) * 0.78;
    const droopAmt = 0.16 + r4 * 0.26;
    const latWave = (r2 - 0.5) * 0.055;

    parts.push(
      createCurvedBladePart(
        h,
        w,
        arch,
        yaw,
        ox,
        oz,
        basePalette[(i + variant) % basePalette.length],
        tipPalette[(i + variant) % tipPalette.length],
        7,
        twist,
        0.46,
        droopAmt,
        latWave
      )
    );
  }

  // Smooth slender dried seed stems with soft ovoid dried seed capsules (no sharp octahedra!)
  const stemCount = variant === 0 ? 2 : 3;
  const tmpUp = new THREE.Vector3(0, 1, 0);
  for (let t = 0; t < stemCount; t++) {
    const r1 = hash3D(t * 5.1, variant * 8.3, 1.9);
    const r2 = hash3D(t * 3.3, variant * 2.7, 6.4);
    const yaw = (t / stemCount) * Math.PI * 2 + 0.6 + variant * 1.2;
    const h = 0.38 + r1 * 0.18;
    const lean = 0.09 + r2 * 0.08;
    const ox = Math.cos(yaw) * 0.035;
    const oz = Math.sin(yaw) * 0.035;
    const cx = Math.cos(yaw) * lean;
    const cz = Math.sin(yaw) * lean;

    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(ox, 0, oz),
      new THREE.Vector3(ox + cx * 0.28, h * 0.38, oz + cz * 0.28),
      new THREE.Vector3(ox + cx * 0.78, h * 0.78, oz + cz * 0.78),
      new THREE.Vector3(ox + cx * 1.22, h * 0.96, oz + cz * 1.22),
    ]);
    const stemGeo = new THREE.TubeGeometry(curve, 9, 0.0038, 5, false);
    parts.push(prepGeoForColorMerge(stemGeo, t % 2 === 0 ? '#684A29' : '#7A5830'));
    stemGeo.dispose();

    for (let f = 0; f < 3; f++) {
      const frac = 0.78 + f * 0.09;
      const pt = curve.getPoint(frac);
      const tan = curve.getTangent(frac).normalize();
      const q = new THREE.Quaternion().setFromUnitVectors(tmpUp, tan);
      const pod = new THREE.SphereGeometry(0.0095, 6, 5);
      pod.scale(0.65, 1.45, 0.65);
      pod.rotateZ((f % 2 === 0 ? 1 : -1) * 0.35);
      pod.applyQuaternion(q);
      pod.translate(
        pt.x + Math.cos(f * 2.2 + t) * 0.012,
        pt.y,
        pt.z + Math.sin(f * 2.2 + t) * 0.012
      );
      parts.push(prepGeoForColorMerge(pod, f === 1 ? '#B89748' : '#634627'));
      pod.dispose();
    }
  }
  return mergeColoredParts(parts);
}

/** 2. Indian Plume Grass: tall organically curved stalks crowned with feathery golden-bronze plumes */
function createIndianPlumeGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];

  // Basal slender arching leaves (smooth 7-segment curves, including 2 finer golden-brown dry outer wisps)
  for (let b = 0; b < 9; b++) {
    const yaw = (b / 9) * Math.PI * 2 + 0.22 + Math.sin(b * 2.3) * 0.14;
    const isDry = b === 2 || b === 7;
    parts.push(
      createCurvedBladePart(
        0.44 + (b % 3) * 0.1 + (b % 2) * 0.05,
        isDry ? 0.011 : 0.017,
        0.24 + (b % 3) * 0.06,
        yaw,
        Math.cos(yaw) * 0.045,
        Math.sin(yaw) * 0.045,
        isDry ? '#6B512B' : '#507D31',
        isDry ? '#C6A352' : '#B2CA50',
        7,
        (b % 2 === 0 ? 1 : -1) * 0.35,
        0.6,
        isDry ? 0.16 : 0.08,
        (b % 2 === 0 ? 1 : -1) * 0.025
      )
    );
  }

  // 5 tall organically curved culms topped with irregular feathery golden-bronze plumes
  const stalks: Array<[number, number, number, number, number, number]> = [
    [0.0, 0.0, 1.06, 0.13, 0.09, 1.05],
    [0.09, -0.06, 0.90, -0.15, 0.11, 0.92],
    [-0.09, 0.05, 0.96, 0.12, -0.14, 0.96],
    [0.03, 0.09, 0.80, -0.10, -0.11, 0.84],
    [-0.05, -0.08, 0.72, -0.11, 0.07, 0.76],
  ];
  for (let s = 0; s < stalks.length; s++) {
    const [ox, oz, h, cx, cz, sc] = stalks[s];
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(ox, 0, oz),
      new THREE.Vector3(ox + cx * 0.25, h * 0.36, oz + cz * 0.25),
      new THREE.Vector3(ox + cx * 0.68, h * 0.70, oz + cz * 0.68),
      new THREE.Vector3(ox + cx * 1.18, h * 0.98, oz + cz * 1.18),
    ]);
    const stem = new THREE.TubeGeometry(curve, 9, 0.0062 * sc, 5, false);
    parts.push(prepGeoForColorMerge(stem, s % 2 === 0 ? '#85A243' : '#9AA948'));
    stem.dispose();

    const plumeSegs: Array<[number, number, number, string]> = [
      [0.72, 0.042, 0.13, '#BA8332'],
      [0.80, 0.052, 0.14, '#D4A548'],
      [0.89, 0.044, 0.13, '#E4BE66'],
      [0.97, 0.028, 0.10, '#F4DF96'],
    ];
    for (let k = 0; k < plumeSegs.length; k++) {
      const [frac, rx, ry, col] = plumeSegs[k];
      const pt = curve.getPoint(Math.min(0.99, frac));
      const tan = curve.getTangent(Math.min(0.99, frac)).normalize();
      const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), tan);
      const offA = s * 1.9 + k * 2.1;
      const puff = new THREE.IcosahedronGeometry(1.0, 1);
      puff.scale(rx * sc * (0.9 + (k % 2) * 0.18), ry * sc, rx * sc * 0.82);
      puff.rotateY(offA);
      puff.applyQuaternion(q);
      puff.translate(
        pt.x + Math.cos(offA) * 0.012,
        pt.y,
        pt.z + Math.sin(offA) * 0.012
      );
      parts.push(prepGeoForColorMerge(puff, col));
      puff.dispose();
    }
  }
  return mergeColoredParts(parts);
}

/** 3. Carex Sedge: graceful fountain-arching olive-emerald tuft */
function createCarexSedgeGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const count = 12;
  for (let i = 0; i < count; i++) {
    const yaw = (i / count) * Math.PI * 2 + (i % 2) * 0.15;
    const h = 0.38 + (i % 3) * 0.1;
    const arch = 0.34 + (i % 3) * 0.1;
    parts.push(
      createCurvedBladePart(
        h,
        0.018,
        arch,
        yaw,
        Math.cos(yaw) * 0.03,
        Math.sin(yaw) * 0.03,
        '#2E6632',
        i % 2 === 0 ? '#7EB54C' : '#5D9844',
        7,
        (i % 2 === 0 ? 1 : -1) * 0.22,
        0.58,
        0.14,
        (i % 2 === 0 ? 1 : -1) * 0.02
      )
    );
  }
  return mergeColoredParts(parts);
}

/** 4. Clover Carpet: wide lush ground mat of rounded 3-leaf shamrock rosettes + bright white clover blooms */
function createCloverCarpetGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const rosettes: Array<[number, number, number, number, number]> = [
    // [ox, oz, y, scale, yaw] — dense 0.62m wide shamrock cushion
    [0.0, 0.0, 0.095, 1.15, 0.2],
    [0.16, 0.09, 0.085, 1.05, 1.2],
    [-0.15, 0.10, 0.092, 1.1, 2.3],
    [0.10, -0.15, 0.082, 1.0, 3.6],
    [-0.13, -0.12, 0.088, 1.05, 4.8],
    [0.25, -0.05, 0.072, 0.94, 0.8],
    [-0.24, -0.02, 0.076, 0.98, 2.9],
    [0.04, 0.24, 0.074, 0.95, 4.1],
    [-0.03, -0.24, 0.070, 0.92, 5.4],
    [0.21, 0.19, 0.068, 0.9, 1.8],
    [-0.20, 0.18, 0.070, 0.92, 3.3],
    [0.20, -0.18, 0.066, 0.88, 0.5],
    [-0.21, -0.17, 0.068, 0.9, 4.4],
  ];

  const leafGreens = ['#268B35', '#34A242', '#1F7A2E', '#42B44C'];

  for (let r = 0; r < rosettes.length; r++) {
    const [ox, oz, y, sc, baseYaw] = rosettes[r];
    for (let l = 0; l < 3; l++) {
      const ang = baseYaw + (l * Math.PI * 2) / 3;
      const leaflet = new THREE.CircleGeometry(0.056 * sc, 7);
      leaflet.scale(1.0, 0.88, 1.0);
      leaflet.rotateX(-Math.PI * 0.45);
      leaflet.translate(0, 0, 0.046 * sc);
      leaflet.rotateY(ang);
      leaflet.translate(ox, y, oz);
      parts.push(prepGeoForColorMerge(leaflet, leafGreens[(r + l) % leafGreens.length]));
      leaflet.dispose();
    }
  }

  // 4 bright white & blush-white clover pom-pom flower heads standing slightly proud so clover reads unmistakably!
  const blooms: Array<[number, number, number, string]> = [
    [0.05, 0.04, 0.17, '#FFFFFF'],
    [-0.12, -0.06, 0.155, '#FDF4F8'],
    [0.15, -0.10, 0.145, '#FFFFFF'],
    [-0.07, 0.15, 0.16, '#F7FDE8'],
  ];
  for (const [bx, bz, by, hex] of blooms) {
    const bStem = new THREE.CylinderGeometry(0.005, 0.006, by, 4);
    bStem.translate(bx, by * 0.5, bz);
    parts.push(prepGeoForColorMerge(bStem, '#328238'));
    bStem.dispose();

    const puff = new THREE.SphereGeometry(0.038, 8, 5);
    puff.scale(1.0, 0.84, 1.0);
    puff.translate(bx, by, bz);
    parts.push(prepGeoForColorMerge(puff, hex));
    puff.dispose();
  }

  return mergeColoredParts(parts);
}

/**
 * 5. Moss Clumps: plush multi-lobe cushion mounds covered in outward-fanning bryophyte micro-tufts
 * with shadowed earthy bases and sunlit olive-lime tips. Ultra-matte, lightweight via GPU instancing.
 */
function createSmoothMossClumpGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const cushions: Array<{
    ox: number;
    oz: number;
    rx: number;
    ry: number;
    rz: number;
    hex: string;
    seed: number;
    tuftCount: number;
  }> = [
    { ox: 0.0, oz: 0.0, rx: 0.34, ry: 0.175, rz: 0.32, hex: '#496E2F', seed: 1.1, tuftCount: 22 },
    { ox: 0.25, oz: 0.10, rx: 0.25, ry: 0.13, rz: 0.23, hex: '#638835', seed: 2.3, tuftCount: 14 },
    { ox: -0.23, oz: 0.12, rx: 0.24, ry: 0.14, rz: 0.26, hex: '#375827', seed: 3.7, tuftCount: 14 },
    { ox: -0.12, oz: -0.22, rx: 0.26, ry: 0.12, rz: 0.22, hex: '#547831', seed: 5.1, tuftCount: 12 },
    { ox: 0.19, oz: -0.18, rx: 0.21, ry: 0.105, rz: 0.21, hex: '#71953B', seed: 6.4, tuftCount: 11 },
    { ox: 0.03, oz: 0.24, rx: 0.19, ry: 0.10, rz: 0.18, hex: '#3F622A', seed: 7.9, tuftCount: 10 },
  ];

  const goldenAngle = 2.399963229728653;
  const vBaseA = new THREE.Vector3();
  const vBaseB = new THREE.Vector3();
  const vTip = new THREE.Vector3();
  const vNorm = new THREE.Vector3();
  const vSide = new THREE.Vector3();
  const vFwd = new THREE.Vector3();
  const vUp = new THREE.Vector3(0, 1, 0);
  const vEdge1 = new THREE.Vector3();
  const vEdge2 = new THREE.Vector3();
  const vTriNorm = new THREE.Vector3();

  for (const c of cushions) {
    // Organic cushion mound base
    const dome = new THREE.SphereGeometry(1.0, 12, 7, 0, Math.PI * 2, 0, Math.PI * 0.62);
    const pos = dome.attributes.position as THREE.BufferAttribute;
    const baseCol = new THREE.Color(c.hex);
    const crownCol = baseCol.clone().offsetHSL(0.015, 0.06, 0.07);
    const skirtCol = baseCol.clone().multiplyScalar(0.55);
    const tmpCol = new THREE.Color();
    const cols = new Float32Array(pos.count * 3);

    for (let v = 0; v < pos.count; v++) {
      const vx = pos.getX(v);
      const vy = pos.getY(v);
      const vz = pos.getZ(v);
      const ripple =
        1.0 +
        Math.sin(vx * 3.4 + c.seed) * 0.08 +
        Math.cos(vz * 3.1 - c.seed * 0.7) * 0.075 +
        Math.sin((vx + vz) * 5.7 + c.seed * 1.9) * 0.03;
      const finalY = (vy - 0.13) * c.ry * ripple;
      pos.setXYZ(v, c.ox + vx * c.rx * ripple, finalY, c.oz + vz * c.rz * ripple);
      const hBlend = THREE.MathUtils.clamp((vy + 0.08) * 0.95, 0, 1);
      tmpCol.copy(skirtCol).lerp(crownCol, hBlend);
      cols[v * 3] = tmpCol.r;
      cols[v * 3 + 1] = tmpCol.g;
      cols[v * 3 + 2] = tmpCol.b;
    }

    dome.setAttribute('color', new THREE.BufferAttribute(cols, 3));
    dome.computeVertexNormals();
    const nonIdx = dome.toNonIndexed();
    for (const attr of Object.keys(nonIdx.attributes)) {
      if (attr !== 'position' && attr !== 'normal' && attr !== 'color') {
        nonIdx.deleteAttribute(attr);
      }
    }
    parts.push(nonIdx);
    dome.dispose();

    // Outward-fanning bryophyte micro-tuft blades distributed via golden-angle spiral
    const tuftPos: number[] = [];
    const tuftNorm: number[] = [];
    const tuftCol: number[] = [];
    const tuftDark = baseCol.clone().multiplyScalar(0.52);
    const tuftTip = baseCol.clone().offsetHSL(0.022, 0.09, 0.16);
    const tipCol = new THREE.Color();

    for (let t = 0; t < c.tuftCount; t++) {
      const f = (t + 0.5) / c.tuftCount;
      // Cover crown and upper shoulders down to ~0.78 rad from top
      const theta = Math.sqrt(f) * 1.12;
      const phi = t * goldenAngle + c.seed * 3.17;
      const sx = Math.sin(theta) * Math.cos(phi);
      const sy = Math.cos(theta);
      const sz = Math.sin(theta) * Math.sin(phi);

      const ripple =
        1.0 +
        Math.sin(sx * 3.4 + c.seed) * 0.08 +
        Math.cos(sz * 3.1 - c.seed * 0.7) * 0.075 +
        Math.sin((sx + sz) * 5.7 + c.seed * 1.9) * 0.03;

      const rx = c.ox + sx * c.rx * ripple;
      const ry = (sy - 0.13) * c.ry * ripple;
      const rz = c.oz + sz * c.rz * ripple;

      // Approximate outward surface normal on squashed ellipsoid
      vNorm.set(sx / Math.max(0.01, c.rx), sy / Math.max(0.01, c.ry), sz / Math.max(0.01, c.rz)).normalize();
      if (Math.abs(vNorm.dot(vUp)) > 0.94) {
        vSide.set(1, 0, 0);
      } else {
        vSide.crossVectors(vUp, vNorm).normalize();
      }
      vFwd.crossVectors(vNorm, vSide).normalize();

      // 2-blade micro-star per tuft point for plush overlapping texture
      for (let b = 0; b < 2; b++) {
        const hash = Math.sin((t * 17.3 + b * 41.7 + c.seed * 9.1) * 12.9898) * 43758.5453;
        const r0 = hash - Math.floor(hash);
        const angle = phi + b * 2.1 + r0 * 0.9;
        const ca = Math.cos(angle);
        const sa = Math.sin(angle);

        const bladeLen = 0.038 + r0 * 0.028;
        const bladeHalfW = 0.0105 + r0 * 0.0055;
        const splay = 0.32 + r0 * 0.35;

        // Tangent width axis
        const wx = vSide.x * ca + vFwd.x * sa;
        const wy = vSide.y * ca + vFwd.y * sa;
        const wz = vSide.z * ca + vFwd.z * sa;

        // Outward lean direction
        const lx = -vSide.x * sa + vFwd.x * ca;
        const ly = -vSide.y * sa + vFwd.y * ca;
        const lz = -vSide.z * sa + vFwd.z * ca;

        // Slightly sink base inside pillow so blades never float
        const rootOffset = -0.007;
        const bx = rx + vNorm.x * rootOffset;
        const by = ry + vNorm.y * rootOffset;
        const bz = rz + vNorm.z * rootOffset;

        vBaseA.set(bx - wx * bladeHalfW, by - wy * bladeHalfW, bz - wz * bladeHalfW);
        vBaseB.set(bx + wx * bladeHalfW, by + wy * bladeHalfW, bz + wz * bladeHalfW);
        vTip.set(
          bx + (vNorm.x * 0.92 + lx * splay) * bladeLen,
          by + (vNorm.y * 0.92 + ly * splay + 0.14) * bladeLen,
          bz + (vNorm.z * 0.92 + lz * splay) * bladeLen
        );

        // Blend outward normal with face normal for velvety soft dome lighting
        vEdge1.subVectors(vBaseB, vBaseA);
        vEdge2.subVectors(vTip, vBaseA);
        vTriNorm.crossVectors(vEdge1, vEdge2).normalize().lerp(vNorm, 0.72).normalize();

        tuftPos.push(
          vBaseA.x, vBaseA.y, vBaseA.z,
          vBaseB.x, vBaseB.y, vBaseB.z,
          vTip.x, vTip.y, vTip.z
        );
        tuftNorm.push(
          vTriNorm.x, vTriNorm.y, vTriNorm.z,
          vTriNorm.x, vTriNorm.y, vTriNorm.z,
          vTriNorm.x, vTriNorm.y, vTriNorm.z
        );
        tipCol.copy(tuftTip).offsetHSL((r0 - 0.5) * 0.03, 0.0, (r0 - 0.5) * 0.08);
        tuftCol.push(
          tuftDark.r, tuftDark.g, tuftDark.b,
          tuftDark.r, tuftDark.g, tuftDark.b,
          tipCol.r, tipCol.g, tipCol.b
        );
      }
    }

    const tuftGeo = new THREE.BufferGeometry();
    tuftGeo.setAttribute('position', new THREE.Float32BufferAttribute(tuftPos, 3));
    tuftGeo.setAttribute('normal', new THREE.Float32BufferAttribute(tuftNorm, 3));
    tuftGeo.setAttribute('color', new THREE.Float32BufferAttribute(tuftCol, 3));
    parts.push(tuftGeo);
  }

  return mergeColoredParts(parts);
}

/** 6a. Real Botanical Dandelions: 4 shingled tiers of long narrow strap-like ligule petals, glowing honey-orange center, recurved sepal bracts & delicate curled golden stamen filaments */
function createDandelionYellowGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  // Basal dandelion rosette leaves with organic outward arch & subtle twist
  for (let b = 0; b < 6; b++) {
    const yaw = (b / 6) * Math.PI * 2 + 0.25 + Math.sin(b * 1.7) * 0.18;
    parts.push(
      createCurvedBladePart(
        0.13 + (b % 3) * 0.032,
        0.026 + (b % 2) * 0.008,
        0.15 + (b % 2) * 0.04,
        yaw,
        Math.cos(yaw) * 0.02,
        Math.sin(yaw) * 0.02,
        '#296326',
        '#559836',
        3,
        (b % 2 === 0 ? 1 : -1) * 0.28
      )
    );
  }

  // 3 full-detail dandelion blooms + 1 smaller lower bloom at varied natural leans
  const flowers: Array<[number, number, number, number, number, number]> = [
    // [ox, oz, h, curveX, curveZ, bloomScale]
    [0.0, 0.0, 0.37, 0.048, 0.026, 1.08],
    [0.115, 0.072, 0.30, -0.056, 0.046, 0.94],
    [-0.105, -0.062, 0.34, 0.044, -0.052, 0.98],
    [0.062, -0.112, 0.24, -0.036, -0.038, 0.78],
  ];
  const tmpUp = new THREE.Vector3(0, 1, 0);

  for (let fIdx = 0; fIdx < flowers.length; fIdx++) {
    const [ox, oz, h, cx, cz, sc] = flowers[fIdx];
    const stemCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(ox, 0, oz),
      new THREE.Vector3(ox + cx * 0.28, h * 0.38, oz + cz * 0.28),
      new THREE.Vector3(ox + cx * 0.72, h * 0.74, oz + cz * 0.72),
      new THREE.Vector3(ox + cx, h, oz + cz),
    ]);
    const stem = new THREE.TubeGeometry(stemCurve, 5, 0.0056 * sc, 4, false);
    parts.push(prepGeoForColorMerge(stem, fIdx % 2 === 0 ? '#4B8836' : '#58943F'));
    stem.dispose();

    const tipPt = stemCurve.getPoint(1.0);
    const tipTan = stemCurve.getTangent(1.0).normalize();
    const headQuat = new THREE.Quaternion().setFromUnitVectors(tmpUp, tipTan);

    // Plump green calyx involucre cup underneath the rays
    const calyx = new THREE.ConeGeometry(0.024 * sc, 0.030 * sc, 7);
    calyx.rotateX(Math.PI);
    calyx.translate(0, -0.013 * sc, 0);
    calyx.applyQuaternion(headQuat);
    calyx.translate(tipPt.x, tipPt.y, tipPt.z);
    parts.push(prepGeoForColorMerge(calyx, '#3B6D2C'));
    calyx.dispose();

    // 7 small recurved downward-pointing green sepal bracts under the flower head
    for (let br = 0; br < 7; br++) {
      const ba = (br / 7) * Math.PI * 2 + fIdx * 0.5;
      const bract = new THREE.ConeGeometry(0.0045 * sc, 0.024 * sc, 3);
      bract.rotateX(Math.PI * 0.76);
      bract.translate(0, -0.010 * sc, 0.020 * sc);
      bract.rotateY(ba);
      bract.applyQuaternion(headQuat);
      bract.translate(tipPt.x, tipPt.y, tipPt.z);
      parts.push(prepGeoForColorMerge(bract, br % 2 === 0 ? '#3E722E' : '#4B8035'));
      bract.dispose();
    }

    // Deep glowing warm orange-gold recessed heart (matches photo's rich center warmth)
    const heart = new THREE.SphereGeometry(0.018 * sc, 7, 5);
    heart.scale(1.15, 0.55, 1.15);
    heart.translate(0, 0.006 * sc, 0);
    heart.applyQuaternion(headQuat);
    heart.translate(tipPt.x, tipPt.y, tipPt.z);
    parts.push(prepGeoForColorMerge(heart, '#D97B04'));
    heart.dispose();

    const petalPositions: number[] = [];
    const petalColors: number[] = [];

    const cDeepHeart = new THREE.Color('#D47504');
    const cWarmGold = new THREE.Color('#ECA208');
    const cBrightYellow = new THREE.Color('#F6D316');
    const cLemonTip = new THREE.Color('#FCEB3E');
    const cStamenBase = new THREE.Color('#A85E06');
    const cStamenTip = new THREE.Color('#DDA014');
    const tmpC = new THREE.Color();

    const v0 = new THREE.Vector3();
    const v1 = new THREE.Vector3();
    const v2 = new THREE.Vector3();
    const v3 = new THREE.Vector3();
    const v4 = new THREE.Vector3();
    const v5 = new THREE.Vector3();

    const pushVert = (v: THREE.Vector3, c: THREE.Color) => {
      petalPositions.push(v.x, v.y, v.z);
      petalColors.push(c.r, c.g, c.b);
    };

    /**
     * Adds a slender, strap-like dandelion ligule petal (parallel narrow ribbon with subtle arch/droop
     * and realistic slightly blunt/tapered tip — matching real Taraxacum officinale rays!).
     */
    const addStrapLigule = (
      ang: number,
      rStart: number,
      len: number,
      halfW: number,
      liftRad: number,
      droopRad: number,
      yBase: number,
      rollTilt: number,
      colBase: THREE.Color,
      colTip: THREE.Color
    ) => {
      const ca = Math.cos(ang);
      const sa = Math.sin(ang);
      const sx = -sa;
      const sz = ca;
      const rollY = Math.sin(rollTilt) * halfW;

      const r1 = rStart + Math.cos(liftRad) * (len * 0.54);
      const y1 = yBase + Math.sin(liftRad) * (len * 0.54);
      const endAngle = liftRad + droopRad;
      const r2 = r1 + Math.cos(endAngle) * (len * 0.46);
      const y2 = y1 + Math.sin(endAngle) * (len * 0.46);

      const hw0 = halfW * 0.65;
      const hw1 = halfW * 1.04;
      const hw2 = halfW * 0.52;

      v0.set(ca * rStart + sx * hw0, yBase + rollY * 0.5, sa * rStart + sz * hw0).applyQuaternion(headQuat).add(tipPt);
      v1.set(ca * rStart - sx * hw0, yBase - rollY * 0.5, sa * rStart - sz * hw0).applyQuaternion(headQuat).add(tipPt);
      v2.set(ca * r1 + sx * hw1, y1 + rollY, sa * r1 + sz * hw1).applyQuaternion(headQuat).add(tipPt);
      v3.set(ca * r1 - sx * hw1, y1 - rollY, sa * r1 - sz * hw1).applyQuaternion(headQuat).add(tipPt);
      v4.set(ca * r2 + sx * hw2, y2 + rollY * 0.6, sa * r2 + sz * hw2).applyQuaternion(headQuat).add(tipPt);
      v5.set(ca * r2 - sx * hw2, y2 - rollY * 0.6, sa * r2 - sz * hw2).applyQuaternion(headQuat).add(tipPt);

      tmpC.copy(colBase).lerp(colTip, 0.58);
      // Lower ribbon segment
      pushVert(v0, colBase); pushVert(v1, colBase); pushVert(v2, tmpC);
      pushVert(v1, colBase); pushVert(v3, tmpC); pushVert(v2, tmpC);
      // Upper strap segment (clean slender dandelion tip, not a wide fat diamond)
      pushVert(v2, tmpC); pushVert(v3, tmpC); pushVert(v4, colTip);
      pushVert(v3, tmpC); pushVert(v5, colTip); pushVert(v4, colTip);
    };

    // Tier 1: 20 outer drooping narrow strap ligules (arching gently downward over the green calyx)
    const tier1 = 20;
    for (let p = 0; p < tier1; p++) {
      const j = Math.sin(p * 3.71 + fIdx * 2.1);
      const ang = (p / tier1) * Math.PI * 2 + fIdx * 0.53 + j * 0.08;
      const len = (0.072 + 0.014 * Math.cos(p * 2.53 + fIdx)) * sc;
      const hw = (0.0046 + 0.0009 * Math.sin(p * 1.9)) * sc;
      const lift = -0.04 + 0.10 * j;
      const droop = -0.28 - 0.12 * (0.5 + 0.5 * Math.cos(p * 4.1 + fIdx));
      addStrapLigule(ang, 0.008 * sc, len, hw, lift, droop, 0.001 * sc, j * 0.25, cWarmGold, cLemonTip);
    }

    // Tier 2: 18 mid-outer horizontal fanning narrow strap ligules
    const tier2 = 18;
    for (let p = 0; p < tier2; p++) {
      const j = Math.cos(p * 2.93 + fIdx * 1.9);
      const ang = ((p + 0.5) / tier2) * Math.PI * 2 + fIdx * 0.87 + j * 0.09;
      const len = (0.064 + 0.012 * Math.sin(p * 3.1 + fIdx)) * sc;
      const hw = (0.0044 + 0.0008 * Math.cos(p * 2.3)) * sc;
      const lift = 0.12 + 0.12 * j;
      const droop = -0.18 + 0.06 * Math.sin(p * 2.7);
      addStrapLigule(ang, 0.007 * sc, len, hw, lift, droop, 0.0045 * sc, j * 0.22, cWarmGold, cBrightYellow);
    }

    // Tier 3: 14 mid-inner gently upturned golden strap ligules
    const tier3 = 14;
    for (let p = 0; p < tier3; p++) {
      const j = Math.sin(p * 4.13 + fIdx * 2.7);
      const ang = ((p + 0.25) / tier3) * Math.PI * 2 + fIdx * 1.2 + j * 0.11;
      const len = (0.048 + 0.009 * j) * sc;
      const hw = 0.0042 * sc;
      const lift = 0.34 + 0.14 * j;
      const droop = -0.10;
      addStrapLigule(ang, 0.005 * sc, len, hw, lift, droop, 0.008 * sc, j * 0.2, cDeepHeart, cBrightYellow);
    }

    // Tier 4: 10 tight inner cupped honey-orange crown ligules framing the glowing center
    const tier4 = 10;
    for (let p = 0; p < tier4; p++) {
      const j = Math.cos(p * 3.47 + fIdx * 1.3);
      const ang = ((p + 0.6) / tier4) * Math.PI * 2 + fIdx * 0.4 + j * 0.14;
      const len = (0.030 + 0.006 * j) * sc;
      const hw = 0.0038 * sc;
      const lift = 0.72 + 0.18 * j;
      const droop = -0.04;
      addStrapLigule(ang, 0.003 * sc, len, hw, lift, droop, 0.010 * sc, j * 0.18, cDeepHeart, cWarmGold);
    }

    // Delicate upright curled golden-amber stigma/stamen filaments rising across the mid-inner floret ring!
    const stamenCount = fIdx === 3 ? 12 : 20;
    const goldenAng = Math.PI * (3 - Math.sqrt(5));
    for (let s = 0; s < stamenCount; s++) {
      const sr = (0.013 + Math.sqrt((s + 0.5) / stamenCount) * 0.026) * sc;
      const sa = s * goldenAng + fIdx * 1.7;
      const ca = Math.cos(sa);
      const saSin = Math.sin(sa);
      const px = -saSin;
      const pz = ca;

      const sH = (0.017 + 0.007 * (0.5 + 0.5 * Math.sin(s * 3.9 + fIdx))) * sc;
      const lean = (0.005 + 0.004 * Math.cos(s * 2.3)) * sc;
      const sw = 0.0011 * sc;

      const bx = ca * sr;
      const bz = saSin * sr;
      const by = 0.007 * sc;
      const tx = bx + ca * lean;
      const tz = bz + saSin * lean;
      const ty = by + sH;

      // Slender upright amber filament stalk
      v0.set(bx - px * sw, by, bz - pz * sw).applyQuaternion(headQuat).add(tipPt);
      v1.set(bx + px * sw, by, bz + pz * sw).applyQuaternion(headQuat).add(tipPt);
      v2.set(tx, ty, tz).applyQuaternion(headQuat).add(tipPt);
      pushVert(v0, cStamenBase); pushVert(v1, cStamenBase); pushVert(v2, cStamenTip);

      // Tiny twin curled outward-and-down stigma hooks (iconic curly dandelion top detail!)
      const hookLen = 0.0055 * sc;
      const hookW = 0.0012 * sc;
      for (const side of [-1, 1]) {
        v3.set(tx - ca * hookW, ty, tz - saSin * hookW).applyQuaternion(headQuat).add(tipPt);
        v4.set(tx + ca * hookW, ty, tz + saSin * hookW).applyQuaternion(headQuat).add(tipPt);
        v5.set(
          tx + px * side * hookLen + ca * hookLen * 0.35,
          ty - hookLen * 0.45,
          tz + pz * side * hookLen + saSin * hookLen * 0.35
        ).applyQuaternion(headQuat).add(tipPt);
        pushVert(v3, cStamenTip); pushVert(v4, cStamenTip); pushVert(v5, cStamenBase);
      }
    }

    const petalGeo = new THREE.BufferGeometry();
    petalGeo.setAttribute('position', new THREE.Float32BufferAttribute(petalPositions, 3));
    petalGeo.setAttribute('color', new THREE.Float32BufferAttribute(petalColors, 3));
    petalGeo.computeVertexNormals();
    parts.push(petalGeo);
  }
  return mergeColoredParts(parts);
}

const DANDELION_PUFF_LAYOUT: Array<[number, number, number, number, number, number, number]> = [
  // [ox, oz, height, curveX, curveZ, spokeCount, baseRadius]
  [0.0, 0.0, 0.46, 0.052, -0.028, 38, 0.082],
  [-0.10, 0.072, 0.36, -0.048, 0.036, 30, 0.068],
  [0.092, -0.068, 0.41, 0.044, 0.038, 28, 0.072],
];

/** 6b. Organic Dandelion Puffballs: fine multi-strand gossamer blowballs with organic imperfection, missing-seed gaps & feathery 6-strand tips */
function createDandelionPuffGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const goldenAngle = Math.PI * (3 - Math.sqrt(5));
  const tmpUp = new THREE.Vector3(0, 1, 0);
  const tmpDir = new THREE.Vector3();
  const tmpTanA = new THREE.Vector3();
  const tmpTanB = new THREE.Vector3();
  const tmpMid = new THREE.Vector3();
  const tmpTip = new THREE.Vector3();
  const tmpProng = new THREE.Vector3();

  const pushTriCol = (
    posArr: number[],
    colArr: number[],
    ax: number, ay: number, az: number, cA: THREE.Color,
    bx: number, by: number, bz: number, cB: THREE.Color,
    cx: number, cy: number, cz: number, cC: THREE.Color
  ) => {
    posArr.push(ax, ay, az, bx, by, bz, cx, cy, cz);
    colArr.push(cA.r, cA.g, cA.b, cB.r, cB.g, cB.b, cC.r, cC.g, cC.b);
  };

  const colSeedRoot = new THREE.Color('#B8A57E');
  const colShaft = new THREE.Color('#F3EFE6');
  const colFluff = new THREE.Color('#FFFFFF');

  for (let pIdx = 0; pIdx < DANDELION_PUFF_LAYOUT.length; pIdx++) {
    const [ox, oz, h, curveX, curveZ, spokeCount, baseRadius] = DANDELION_PUFF_LAYOUT[pIdx];
    const headX = ox + curveX;
    const headY = h;
    const headZ = oz + curveZ;

    // 1. Gracefully curved organic pale-green stem
    const stemCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(ox, 0, oz),
      new THREE.Vector3(ox + curveX * 0.24, h * 0.36, oz + curveZ * 0.24),
      new THREE.Vector3(ox + curveX * 0.68, h * 0.72, oz + curveZ * 0.68),
      new THREE.Vector3(headX, headY, headZ),
    ]);
    const stemGeo = new THREE.TubeGeometry(stemCurve, 5, 0.0046, 4, false);
    parts.push(prepGeoForColorMerge(stemGeo, pIdx % 2 === 0 ? '#548E3D' : '#659949'));
    stemGeo.dispose();

    // 2. Bumpy brownish-olive central seed receptacle + recurved dried bract collar
    const hub = new THREE.DodecahedronGeometry(0.0135, 0);
    hub.scale(1.0, 0.88, 1.0);
    hub.translate(headX, headY, headZ);
    parts.push(prepGeoForColorMerge(hub, '#5E4B2B'));
    hub.dispose();

    const bract = new THREE.ConeGeometry(0.016, 0.018, 6);
    bract.translate(headX, headY - 0.016, headZ);
    parts.push(prepGeoForColorMerge(bract, '#4E6E35'));
    bract.dispose();

    // 3. Organic Fibonacci-jittered fine gossamer strands with natural wind-blown missing-seed gaps
    const spokePositions: number[] = [];
    const spokeColors: number[] = [];
    for (let i = 0; i < spokeCount; i++) {
      // Natural missing-seed gaps (so it reads as an organic meadow puffball, not a mechanical orb!)
      const gapWave = Math.sin(i * 4.37 + pIdx * 2.91);
      if (gapWave > 0.84 && i % 3 === pIdx) continue;

      const t = (i + 0.5) / spokeCount;
      const y = 1 - t * 1.84;
      const rRing = Math.sqrt(Math.max(0, 1 - y * y));
      const jitterTheta = Math.sin(i * 5.71 + pIdx * 3.1) * 0.22;
      const jitterY = Math.cos(i * 4.13 + pIdx * 1.7) * 0.08;
      const theta = goldenAngle * i + pIdx * 1.37 + jitterTheta;
      tmpDir
        .set(Math.cos(theta) * rRing, THREE.MathUtils.clamp(y + jitterY, -0.92, 0.99), Math.sin(theta) * rRing)
        .normalize();

      // Organic strand length variation (0.80..1.18) so silhouette is airy & softly uneven
      const lenVar =
        0.82 +
        0.24 * (0.5 + 0.5 * Math.sin(i * 2.73 + pIdx * 1.9)) +
        0.12 * Math.cos(i * 6.11 - pIdx);
      const spokeLen = baseRadius * lenVar;

      if (Math.abs(tmpDir.y) > 0.92) {
        tmpTanA.set(1, 0, 0).cross(tmpDir).normalize();
      } else {
        tmpTanA.copy(tmpUp).cross(tmpDir).normalize();
      }
      tmpTanB.copy(tmpDir).cross(tmpTanA).normalize();

      // Slight organic wind-bow bend along each fine strand
      const bendA = Math.sin(i * 3.2 + pIdx) * 0.005;
      const bendB = Math.cos(i * 2.8 - pIdx) * 0.005;
      tmpMid.set(
        headX + tmpDir.x * spokeLen * 0.52 + tmpTanA.x * bendA + tmpTanB.x * bendB,
        headY + tmpDir.y * spokeLen * 0.52 + tmpTanA.y * bendA + tmpTanB.y * bendB,
        headZ + tmpDir.z * spokeLen * 0.52 + tmpTanA.z * bendA + tmpTanB.z * bendB
      );
      tmpTip.set(
        headX + tmpDir.x * spokeLen + tmpTanA.x * bendA * 1.5,
        headY + tmpDir.y * spokeLen + tmpTanA.y * bendA * 1.5,
        headZ + tmpDir.z * spokeLen + tmpTanA.z * bendA * 1.5
      );

      // Hair-thin 2-segment tapered gossamer strand (warm seed-root fading to pure white filament)
      const wBase = 0.0014;
      const wMid = 0.0010;
      const wTip = 0.0008;

      pushTriCol(
        spokePositions, spokeColors,
        headX - tmpTanA.x * wBase, headY - tmpTanA.y * wBase, headZ - tmpTanA.z * wBase, colSeedRoot,
        headX + tmpTanA.x * wBase, headY + tmpTanA.y * wBase, headZ + tmpTanA.z * wBase, colSeedRoot,
        tmpMid.x + tmpTanA.x * wMid, tmpMid.y + tmpTanA.y * wMid, tmpMid.z + tmpTanA.z * wMid, colShaft
      );
      pushTriCol(
        spokePositions, spokeColors,
        tmpMid.x - tmpTanA.x * wMid, tmpMid.y - tmpTanA.y * wMid, tmpMid.z - tmpTanA.z * wMid, colShaft,
        tmpMid.x + tmpTanA.x * wMid, tmpMid.y + tmpTanA.y * wMid, tmpMid.z + tmpTanA.z * wMid, colShaft,
        tmpTip.x + tmpTanA.x * wTip, tmpTip.y + tmpTanA.y * wTip, tmpTip.z + tmpTanA.z * wTip, colFluff
      );

      // 6 ultra-fine feathery pappus starburst filaments per strand tip (creates soft airy cotton halo!)
      const prongCount = 6;
      const prongLen = (0.017 + 0.005 * lenVar);
      const prongHalfW = 0.0013;
      for (let k = 0; k < prongCount; k++) {
        const a = (k / prongCount) * Math.PI * 2 + i * 0.53 + Math.sin(k * 2.1 + i) * 0.2;
        const ca = Math.cos(a);
        const sa = Math.sin(a);
        const sx = (-sa * tmpTanA.x + ca * tmpTanB.x) * prongHalfW;
        const sy = (-sa * tmpTanA.y + ca * tmpTanB.y) * prongHalfW;
        const sz = (-sa * tmpTanA.z + ca * tmpTanB.z) * prongHalfW;
        const splay = 0.72 + (k % 2) * 0.16;
        const fwd = 0.42 + (k % 3) * 0.14;
        tmpProng
          .set(
            tmpDir.x * fwd + (ca * tmpTanA.x + sa * tmpTanB.x) * splay,
            tmpDir.y * fwd + (ca * tmpTanA.y + sa * tmpTanB.y) * splay,
            tmpDir.z * fwd + (ca * tmpTanA.z + sa * tmpTanB.z) * splay
          )
          .normalize();
        const pLen = prongLen * (0.85 + 0.3 * (k % 2));
        pushTriCol(
          spokePositions, spokeColors,
          tmpTip.x - sx, tmpTip.y - sy, tmpTip.z - sz, colShaft,
          tmpTip.x + sx, tmpTip.y + sy, tmpTip.z + sz, colShaft,
          tmpTip.x + tmpProng.x * pLen,
          tmpTip.y + tmpProng.y * pLen,
          tmpTip.z + tmpProng.z * pLen,
          colFluff
        );
      }
    }

    const spokeGeo = new THREE.BufferGeometry();
    spokeGeo.setAttribute('position', new THREE.Float32BufferAttribute(spokePositions, 3));
    spokeGeo.setAttribute('color', new THREE.Float32BufferAttribute(spokeColors, 3));
    spokeGeo.computeVertexNormals();
    parts.push(spokeGeo);
  }

  return mergeColoredParts(parts);
}

/** 6c. Soft Translucent Inner Puffball Aura (Fresnel-feathered backlit cotton softness inside the fine strands) */
function createDandelionPuffHaloGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  for (let pIdx = 0; pIdx < DANDELION_PUFF_LAYOUT.length; pIdx++) {
    const [ox, oz, h, curveX, curveZ, _spokes, baseRadius] = DANDELION_PUFF_LAYOUT[pIdx];
    const orb = new THREE.IcosahedronGeometry(baseRadius * 1.06, 2);
    const pos = orb.attributes.position as THREE.BufferAttribute;
    for (let v = 0; v < pos.count; v++) {
      const vx = pos.getX(v);
      const vy = pos.getY(v);
      const vz = pos.getZ(v);
      // Gentle organic lumpiness so even the translucent backlit aura is never a perfect vector sphere
      const ripple =
        0.95 +
        0.09 * Math.sin(vx * 36 + pIdx * 2.1) +
        0.07 * Math.cos(vy * 32 - vz * 29 + pIdx);
      pos.setXYZ(
        v,
        ox + curveX + vx * ripple,
        h + vy * ripple * 0.96,
        oz + curveZ + vz * ripple
      );
    }
    orb.computeVertexNormals();
    parts.push(prepGeoForColorMerge(orb, '#FFFDF5'));
    orb.dispose();
  }
  return mergeColoredParts(parts);
}

/** Extra: Woodland Ferns (wide lush 10-frond arching forest fern rosette) */
function createWoodlandFernGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const frondCount = 10;
  for (let i = 0; i < frondCount; i++) {
    const yaw = (i / frondCount) * Math.PI * 2 + (i % 2) * 0.16;
    const h = 0.44 + (i % 2) * 0.14;
    const arch = 0.52 + (i % 2) * 0.14;
    parts.push(
      createCurvedBladePart(
        h,
        0.105,
        arch,
        yaw,
        Math.cos(yaw) * 0.03,
        Math.sin(yaw) * 0.03,
        '#1F5724',
        i % 2 === 0 ? '#5AA840' : '#408A34',
        6
      )
    );
  }
  return mergeColoredParts(parts);
}

/** Extra: Woodland Mushroom Cluster (smooth curved stems + bright spotted caps) */
function createMushroomClusterGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const shrooms: Array<[number, number, number, number, string, boolean]> = [
    [0.0, 0.0, 0.25, 0.145, '#E0352B', true],
    [0.17, 0.09, 0.17, 0.098, '#EA4838', true],
    [-0.14, -0.08, 0.14, 0.082, '#E09242', false],
  ];
  for (const [ox, oz, h, capR, capHex, spots] of shrooms) {
    const stem = new THREE.CylinderGeometry(capR * 0.24, capR * 0.34, h, 8);
    stem.translate(ox, h * 0.5, oz);
    parts.push(prepGeoForColorMerge(stem, '#F7EED8'));
    stem.dispose();

    const cap = new THREE.SphereGeometry(capR, 12, 7, 0, Math.PI * 2, 0, Math.PI * 0.56);
    cap.scale(1.0, 0.68, 1.0);
    cap.translate(ox, h * 0.86, oz);
    parts.push(prepGeoForColorMerge(cap, capHex));
    cap.dispose();

    const gill = new THREE.CircleGeometry(capR * 0.96, 10);
    gill.rotateX(Math.PI / 2);
    gill.translate(ox, h * 0.87, oz);
    parts.push(prepGeoForColorMerge(gill, '#EFE0BE'));
    gill.dispose();

    if (spots) {
      for (let s = 0; s < 5; s++) {
        const a = (s / 5) * Math.PI * 2 + 0.5;
        const dot = new THREE.SphereGeometry(capR * 0.17, 6, 4);
        dot.scale(1, 0.45, 1);
        dot.translate(
          ox + Math.cos(a) * capR * 0.52,
          h * 0.86 + capR * 0.54,
          oz + Math.sin(a) * capR * 0.52
        );
        parts.push(prepGeoForColorMerge(dot, '#FFFFFF'));
        dot.dispose();
      }
    }
  }
  return mergeColoredParts(parts);
}

/** Extra: Tall Reeds */
function createTallReedsGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 9; i++) {
    const yaw = (i / 9) * Math.PI * 2 + 0.2 + Math.sin(i * 2.1) * 0.14;
    parts.push(
      createCurvedBladePart(
        0.92 + (i % 3) * 0.18,
        0.025,
        0.26 + (i % 3) * 0.05,
        yaw,
        Math.cos(yaw) * 0.055,
        Math.sin(yaw) * 0.055,
        '#366430',
        '#89B64E',
        7,
        (i % 2 === 0 ? 1 : -1) * 0.22,
        0.66,
        0.09,
        (i % 2 === 0 ? 1 : -1) * 0.024
      )
    );
  }
  return mergeColoredParts(parts);
}

export interface CattailVelvetTexturePair {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
}

let _cachedCattailVelvetTextures: CattailVelvetTexturePair | null = null;

/**
 * Generates a 100% seam-free, twist-free procedural velvety cattail head texture + bump map.
 * All noise is evaluated on the closed cylinder (cos(2πu), v, sin(2πu)), guaranteeing zero
 * vertical seam at u = 0 / u = 1 and purely isotropic granular fuzz (no diagonal/spiral twist).
 */
export function getSharedCattailVelvetTextures(): CattailVelvetTexturePair | null {
  if (_cachedCattailVelvetTextures) return _cachedCattailVelvetTextures;
  if (typeof document === 'undefined') return null;

  const size = 256;
  const albedoCanvas = document.createElement('canvas');
  albedoCanvas.width = size;
  albedoCanvas.height = size;
  const albedoCtx = albedoCanvas.getContext('2d');

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bumpCtx = bumpCanvas.getContext('2d');

  if (!albedoCtx || !bumpCtx) return null;

  const albedoImg = albedoCtx.createImageData(size, size);
  const bumpImg = bumpCtx.createImageData(size, size);
  const ad = albedoImg.data;
  const bd = bumpImg.data;

  // Color anchors matched directly to natural velvety Typha cattail reference:
  // deep espresso-umber crevices, rich warm cocoa-russet midtones, sunlit cinnamon-brown fuzz tips
  for (let py = 0; py < size; py++) {
    const v = py / (size - 1); // 0 = top or bottom depending on UV flipY (flipY=true -> py=0 is top v=1)
    const vNorm = 1.0 - v;     // 0 = bottom shoulder, 1 = top dome
    // Subtle organic darkening right at the tucked top & bottom collars
    const endShade = 0.72 + 0.28 * Math.pow(Math.sin(Math.PI * THREE.MathUtils.clamp(vNorm, 0.01, 0.99)), 0.34);

    for (let px = 0; px < size; px++) {
      // Strictly periodic u in [0, 1) around the cylinder so px = 0 and px = size wrap identically!
      const theta = (px / size) * Math.PI * 2;
      const cx = Math.cos(theta);
      const sz = Math.sin(theta);

      // Multi-octave isotropic 3D noise on the cylinder surface (ZERO spiral/diagonal twist!)
      const macroMottle =
        valueNoise3D(cx * 2.2 + 5.1, vNorm * 5.8 + 1.7, sz * 2.2 + 3.4) * 0.65 +
        valueNoise3D(cx * 4.8 + 13.2, vNorm * 12.5 + 4.2, sz * 4.8 + 7.9) * 0.35;

      const medVelvet =
        valueNoise3D(cx * 11.5 + 21.7, vNorm * 28.0 + 9.3, sz * 11.5 + 15.1) * 0.55 +
        valueNoise3D(cx * 23.0 + 3.8, vNorm * 56.0 + 17.4, sz * 23.0 + 29.6) * 0.45;

      // Dense fine-grained velvety micro-stipple (packed seed-head fuzz, isotropic)
      const fineGrain =
        valueNoise3D(cx * 44.0 + 41.2, vNorm * 110.0 + 23.8, sz * 44.0 + 11.7) * 0.58 +
        hash3D(px, py, 19.3) * 0.42;

      // Subtle warm russet-to-deep-cocoa organic variation
      const fuzzTone = THREE.MathUtils.clamp(
        macroMottle * 0.34 + medVelvet * 0.34 + fineGrain * 0.32,
        0,
        1
      );
      // Tiny sunlit russet hair-tip highlights scattered across the dense velvet nap
      const tipSpark = Math.max(0, fineGrain - 0.66) * 1.45;
      // Micro dark pore crevices between packed seed florets
      const poreShadow = fineGrain < 0.24 ? 0.72 + (fineGrain / 0.24) * 0.28 : 1.0;

      // Base warm dark cocoa -> rich russet-sienna -> soft cinnamon fuzz tip
      const rBase = 54 + fuzzTone * 64 + tipSpark * 28;
      const gBase = 29 + fuzzTone * 38 + tipSpark * 16;
      const bBase = 14 + fuzzTone * 19 + tipSpark * 8;

      // Gentle organic warm/cool patchiness (never uniform flat color)
      const warmMod = 0.90 + macroMottle * 0.20;
      const shade = endShade * poreShadow * warmMod;

      const idx = (py * size + px) * 4;
      ad[idx] = Math.min(255, Math.max(0, Math.round(rBase * shade)));
      ad[idx + 1] = Math.min(255, Math.max(0, Math.round(gBase * shade)));
      ad[idx + 2] = Math.min(255, Math.max(0, Math.round(bBase * shade)));
      ad[idx + 3] = 255;

      // Matching dense granular velvet bump height
      const bumpVal = THREE.MathUtils.clamp(
        medVelvet * 0.42 + fineGrain * 0.58,
        0,
        1
      );
      const bByte = Math.round(bumpVal * 255);
      bd[idx] = bByte;
      bd[idx + 1] = bByte;
      bd[idx + 2] = bByte;
      bd[idx + 3] = 255;
    }
  }

  albedoCtx.putImageData(albedoImg, 0, 0);
  bumpCtx.putImageData(bumpImg, 0, 0);

  const map = new THREE.CanvasTexture(albedoCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.ClampToEdgeWrapping;
  map.anisotropy = 4;
  map.needsUpdate = true;
  map.userData.isSharedPooledTexture = true;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.colorSpace = THREE.NoColorSpace;
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.ClampToEdgeWrapping;
  bumpMap.anisotropy = 4;
  bumpMap.needsUpdate = true;
  bumpMap.userData.isSharedPooledTexture = true;

  _cachedCattailVelvetTextures = { map, bumpMap };
  return _cachedCattailVelvetTextures;
}

/**
 * Builds a 100% seam-free, twist-free parametric velvety cattail head geometry.
 * Seam columns (ix = 0 and ix = radSegs) share identical 3D positions AND cyclically
 * wrapped vertex normals so there is ZERO vertical seam line on the side.
 * Subtle organic deviations use isotropic 3D noise on (cos θ, v, sin θ) — zero spiral twist!
 */
function buildSeamlessVelvetCattailHeadGeometry(params: {
  baseRadius: number;
  headLength: number;
  seed: number;
  includeVertexColors?: boolean;
}): THREE.BufferGeometry {
  const { baseRadius, headLength, seed, includeVertexColors = false } = params;
  const radSegs = 18;
  const hSegs = 20;
  const ringStride = radSegs + 1;
  const vertCount = (hSegs + 1) * ringStride;

  const ringPts = new Float32Array((hSegs + 1) * radSegs * 3);
  const sA = seed * 3.17;
  const sB = seed * 5.41;
  const sC = seed * 2.13;

  // Natural per-head silhouette character (subtle variation so no two heads look vector cookie-cutter)
  const topFullness = 0.05 + (hash3D(seed, 1.3, 4.1) - 0.5) * 0.04;
  const bendMagX = (hash3D(seed, 7.2, 2.5) - 0.5) * baseRadius * 0.24;
  const bendMagZ = (hash3D(seed, 3.8, 9.1) - 0.5) * baseRadius * 0.24;
  const ovalX = 0.96 + hash3D(seed, 4.9, 6.2) * 0.08;
  const ovalZ = 2.0 - ovalX;

  for (let iy = 0; iy <= hSegs; iy++) {
    const v = iy / hSegs; // 0 = bottom shoulder .. 1 = top dome
    const y = (v - 0.5) * headLength;

    // Botanical Typha silhouette: softly rounded dome top, plump upper-mid belly, gently narrower base
    const bottomCap = smoothstep01(0.0, 0.13, v);
    const topCap = smoothstep01(0.0, 0.15, 1.0 - v);
    const capProfile = Math.pow(bottomCap, 0.44) * Math.pow(topCap, 0.46);
    const bellyTaper = 0.92 + 0.12 * smoothstep01(0.08, 0.72, v) + topFullness * Math.sin(v * Math.PI);

    // Gentle organic stem centerline curve inside the head
    const arch = Math.sin(v * Math.PI);
    const offX = arch * bendMagX;
    const offZ = arch * bendMagZ;

    for (let ix = 0; ix < radSegs; ix++) {
      const theta = (ix / radSegs) * Math.PI * 2;
      const ca = Math.cos(theta);
      const sa = Math.sin(theta);

      // Subtle, strictly isotropic 3D organic deviations (ZERO helical/spiral twist!)
      const nLow = valueNoise3D(ca * 1.4 + sA, v * 3.4 + sB, sa * 1.4 + sC) - 0.5;
      const nMed = valueNoise3D(ca * 3.2 + sB, v * 7.8 + sC, sa * 3.2 + sA) - 0.5;
      const organicScale = 1.0 + nLow * 0.065 + nMed * 0.032;

      const r =
        iy === 0 || iy === hSegs
          ? baseRadius * 0.04
          : Math.max(baseRadius * 0.12, baseRadius * capProfile * bellyTaper * organicScale);

      const pIdx = (iy * radSegs + ix) * 3;
      ringPts[pIdx] = offX + ca * r * ovalX;
      ringPts[pIdx + 1] = y;
      ringPts[pIdx + 2] = offZ + sa * r * ovalZ;
    }
  }

  // Compute cyclically wrapped smooth vertex normals across the seam (ix wraps modulo radSegs!)
  const ringNorms = new Float32Array((hSegs + 1) * radSegs * 3);
  const vL = new THREE.Vector3();
  const vR = new THREE.Vector3();
  const vD = new THREE.Vector3();
  const vU = new THREE.Vector3();
  const tU = new THREE.Vector3();
  const tV = new THREE.Vector3();
  const nVec = new THREE.Vector3();

  const readRingPt = (iy: number, ix: number, out: THREE.Vector3) => {
    const cy = Math.max(0, Math.min(hSegs, iy));
    const cx = ((ix % radSegs) + radSegs) % radSegs;
    const idx = (cy * radSegs + cx) * 3;
    out.set(ringPts[idx], ringPts[idx + 1], ringPts[idx + 2]);
  };

  for (let iy = 0; iy <= hSegs; iy++) {
    for (let ix = 0; ix < radSegs; ix++) {
      const idx = (iy * radSegs + ix) * 3;
      if (iy === 0) {
        ringNorms[idx] = 0;
        ringNorms[idx + 1] = -1;
        ringNorms[idx + 2] = 0;
      } else if (iy === hSegs) {
        ringNorms[idx] = 0;
        ringNorms[idx + 1] = 1;
        ringNorms[idx + 2] = 0;
      } else {
        readRingPt(iy, ix - 1, vL);
        readRingPt(iy, ix + 1, vR);
        readRingPt(iy - 1, ix, vD);
        readRingPt(iy + 1, ix, vU);
        tU.subVectors(vR, vL);
        tV.subVectors(vU, vD);
        // Outward normal: tV x tU (since theta increases counter-clockwise in XZ -> +X to +Z)
        nVec.crossVectors(tV, tU);
        if (nVec.lengthSq() < 1e-10) {
          const theta = (ix / radSegs) * Math.PI * 2;
          nVec.set(Math.cos(theta), 0, Math.sin(theta));
        } else {
          nVec.normalize();
        }
        ringNorms[idx] = nVec.x;
        ringNorms[idx + 1] = nVec.y;
        ringNorms[idx + 2] = nVec.z;
      }
    }
  }

  const positions = new Float32Array(vertCount * 3);
  const normals = new Float32Array(vertCount * 3);
  const uvs = new Float32Array(vertCount * 2);
  const colors = includeVertexColors ? new Float32Array(vertCount * 3) : null;

  const colDark = new THREE.Color('#2B160B');
  const colMid = new THREE.Color('#5A3418');
  const colWarm = new THREE.Color('#7C4E29');
  const tmpC = new THREE.Color();

  for (let iy = 0; iy <= hSegs; iy++) {
    const v = iy / hSegs;
    for (let ix = 0; ix <= radSegs; ix++) {
      // Column ix === radSegs copies the EXACT position & normal of ix === 0 -> ZERO SEAM!
      const wrappedIx = ix % radSegs;
      const srcIdx = (iy * radSegs + wrappedIx) * 3;
      const dstV = iy * ringStride + ix;
      positions[dstV * 3] = ringPts[srcIdx];
      positions[dstV * 3 + 1] = ringPts[srcIdx + 1];
      positions[dstV * 3 + 2] = ringPts[srcIdx + 2];

      normals[dstV * 3] = ringNorms[srcIdx];
      normals[dstV * 3 + 1] = ringNorms[srcIdx + 1];
      normals[dstV * 3 + 2] = ringNorms[srcIdx + 2];

      // Subtle random UV u-offset per head so each stalk samples a unique slice of the velvet texture
      uvs[dstV * 2] = ix / radSegs + (seed * 0.173);
      uvs[dstV * 2 + 1] = v;

      if (colors) {
        const theta = (wrappedIx / radSegs) * Math.PI * 2;
        const ca = Math.cos(theta);
        const sa = Math.sin(theta);
        const endV = Math.pow(Math.sin(Math.PI * THREE.MathUtils.clamp(v, 0.01, 0.99)), 0.42);
        const grit = valueNoise3D(ca * 7.5 + sA, v * 22.0 + sB, sa * 7.5 + sC);
        tmpC.copy(colDark).lerp(colMid, 0.25 + endV * 0.75);
        tmpC.lerp(colWarm, THREE.MathUtils.clamp((grit - 0.35) * 0.75, 0, 0.48) * endV);
        colors[dstV * 3] = tmpC.r;
        colors[dstV * 3 + 1] = tmpC.g;
        colors[dstV * 3 + 2] = tmpC.b;
      }
    }
  }

  const indices: number[] = [];
  for (let iy = 0; iy < hSegs; iy++) {
    for (let ix = 0; ix < radSegs; ix++) {
      const a = iy * ringStride + ix;
      const b = a + 1;
      const c = (iy + 1) * ringStride + ix;
      const d = c + 1;
      // Winding matches outward normals (tV x tU)
      indices.push(a, c, b, b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  if (colors) {
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  }
  geo.setIndex(indices);
  const nonIndexed = geo.toNonIndexed();
  geo.dispose();
  return nonIndexed;
}

/**
 * Builds the characteristic exposed pale-green stem neck rising out of the top of the brown
 * cattail head, crowned with a narrow, crumbly dried papery male flower chaff spike
 * (matching the natural Typha reference photo).
 */
function buildCattailNeckAndMaleSpikeParts(params: {
  baseRadius: number;
  headLength: number;
  seed: number;
  spikeStyle: 'full' | 'weathered' | 'short';
}): THREE.BufferGeometry[] {
  const { baseRadius, headLength, seed, spikeStyle } = params;
  const parts: THREE.BufferGeometry[] = [];

  // 1. Short exposed fresh pale lime-green stem neck between brown head & top dried spike
  const neckLen = headLength * (spikeStyle === 'short' ? 0.14 : 0.17);
  const neckR = baseRadius * 0.19;
  const neck = new THREE.CylinderGeometry(neckR * 0.88, neckR * 1.05, neckLen + 0.014, 6);
  neck.translate(0, headLength * 0.5 + neckLen * 0.5 - 0.004, 0);
  parts.push(prepGeoForColorMerge(neck, '#95B750'));
  neck.dispose();

  // 2. Slim dry central rachis continuing upward
  const spikeLen =
    spikeStyle === 'full'
      ? headLength * 0.46
      : spikeStyle === 'weathered'
      ? headLength * 0.34
      : headLength * 0.22;
  const spikeBaseY = headLength * 0.5 + neckLen * 0.88;
  const leanX = Math.sin(seed * 3.1) * 0.06;
  const leanZ = Math.cos(seed * 2.7) * 0.06;

  const rachis = new THREE.CylinderGeometry(neckR * 0.34, neckR * 0.68, spikeLen, 5);
  rachis.translate(0, spikeLen * 0.5, 0);
  rachis.rotateZ(leanX);
  rachis.rotateX(leanZ);
  rachis.translate(0, spikeBaseY, 0);
  parts.push(prepGeoForColorMerge(rachis, '#523F2E'));
  rachis.dispose();

  // 3. Crumbly dried papery chaff florets clustered organically along the male spike
  const chaffCount = spikeStyle === 'full' ? 24 : spikeStyle === 'weathered' ? 16 : 9;
  const chaffPalette = ['#3D2D20', '#584534', '#745D47', '#9F896E', '#483728'];
  const golden = Math.PI * (3 - Math.sqrt(5));
  const chaffPos: number[] = [];
  const chaffCol: number[] = [];
  const tmpColor = new THREE.Color();

  for (let i = 0; i < chaffCount; i++) {
    const t = (i + 0.35) / chaffCount;
    const ang = i * golden * 2.3 + seed * 4.1;
    const ca = Math.cos(ang);
    const sa = Math.sin(ang);
    const sx = -sa;
    const sz = ca;

    const r1 = hash3D(i * 3.7, seed, 2.1);
    const r2 = hash3D(i * 7.1, seed, 5.9);
    // Slightly thicker crumbly base tapering softly toward the tip
    const radiusEnv = 0.72 + 0.42 * (1.0 - t * 0.78);
    const y0 = spikeBaseY + t * spikeLen * 0.94;
    const coreR = neckR * (0.48 + r1 * 0.45);
    const bx = ca * coreR - Math.sin(leanX) * (t * spikeLen);
    const bz = sa * coreR + Math.sin(leanZ) * (t * spikeLen);

    const flakeLen = baseRadius * (0.28 + r2 * 0.24) * radiusEnv;
    const flakeW = baseRadius * (0.11 + r1 * 0.08) * radiusEnv;
    const tiltUp = (0.35 + r2 * 0.65) * flakeLen;

    const tx = bx + ca * flakeLen;
    const ty = y0 + tiltUp;
    const tz = bz + sa * flakeLen;

    tmpColor.set(chaffPalette[Math.floor(r1 * chaffPalette.length) % chaffPalette.length]);
    const cTip = tmpColor.clone().multiplyScalar(1.18);

    // Small ragged dried chaff bract triangle
    chaffPos.push(
      bx - sx * flakeW, y0 - flakeW * 0.35, bz - sz * flakeW,
      bx + sx * flakeW, y0 + flakeW * 0.35, bz + sz * flakeW,
      tx, ty, tz
    );
    chaffCol.push(
      tmpColor.r, tmpColor.g, tmpColor.b,
      tmpColor.r, tmpColor.g, tmpColor.b,
      cTip.r, cTip.g, cTip.b
    );
  }

  const chaffGeo = new THREE.BufferGeometry();
  chaffGeo.setAttribute('position', new THREE.Float32BufferAttribute(chaffPos, 3));
  chaffGeo.setAttribute('color', new THREE.Float32BufferAttribute(chaffCol, 3));
  chaffGeo.computeVertexNormals();
  parts.push(chaffGeo);

  return parts;
}

/**
 * Legacy helper preserved for any direct callers: builds a seam-free, twist-free organic cattail head + top spike.
 */
export function buildOrganicCattailHeadParts(params: {
  baseRadius: number;
  headLength: number;
  seed: number;
  withCottonBurst?: boolean;
}): THREE.BufferGeometry[] {
  const { baseRadius, headLength, seed } = params;
  const head = buildSeamlessVelvetCattailHeadGeometry({
    baseRadius,
    headLength,
    seed,
    includeVertexColors: true,
  });
  for (const attr of Object.keys(head.attributes)) {
    if (attr !== 'position' && attr !== 'normal' && attr !== 'color') {
      head.deleteAttribute(attr);
    }
  }
  const spikeParts = buildCattailNeckAndMaleSpikeParts({
    baseRadius,
    headLength,
    seed,
    spikeStyle: 'full',
  });
  return [head, ...spikeParts];
}

export interface OrganicCattailVariantParts {
  /** UV-mapped seam-free velvety brown cattail heads (pair with getSharedCattailVelvetTextures()) */
  headGeo: THREE.BufferGeometry;
  /** Vertex-colored smooth green stems, pale-green top necks, crumbly dried male spikes & strap leaves */
  stemLeafGeo: THREE.BufferGeometry;
}

interface CattailStalkSpec {
  ox: number;
  oz: number;
  h: number;
  cx: number;
  cz: number;
  headR: number;
  headLen: number;
  spikeStyle: 'full' | 'weathered' | 'short';
}

const CATTAIL_VARIANT_STALKS: CattailStalkSpec[][] = [
  // Variant 0: Classic 3-stalk natural marsh cluster (varied heights, slight organic leans)
  [
    { ox: 0.0, oz: 0.0, h: 1.12, cx: 0.055, cz: 0.025, headR: 0.032, headLen: 0.195, spikeStyle: 'full' },
    { ox: 0.11, oz: 0.07, h: 0.92, cx: -0.075, cz: 0.048, headR: 0.029, headLen: 0.172, spikeStyle: 'weathered' },
    { ox: -0.10, oz: 0.05, h: 1.01, cx: 0.068, cz: -0.058, headR: 0.031, headLen: 0.184, spikeStyle: 'full' },
  ],
  // Variant 1: Slender 2-stalk graceful reed pair (asymmetric height & fuller mature velvet head)
  [
    { ox: -0.04, oz: -0.02, h: 1.18, cx: -0.062, cz: 0.038, headR: 0.034, headLen: 0.212, spikeStyle: 'full' },
    { ox: 0.09, oz: 0.06, h: 0.86, cx: 0.082, cz: -0.044, headR: 0.028, headLen: 0.165, spikeStyle: 'short' },
  ],
  // Variant 2: Lush 4-stalk staggered clump (natural marsh diversity, varied head proportions)
  [
    { ox: 0.02, oz: -0.03, h: 1.06, cx: 0.048, cz: -0.042, headR: 0.031, headLen: 0.188, spikeStyle: 'full' },
    { ox: -0.11, oz: 0.04, h: 1.16, cx: -0.068, cz: 0.022, headR: 0.033, headLen: 0.204, spikeStyle: 'weathered' },
    { ox: 0.12, oz: 0.05, h: 0.88, cx: 0.074, cz: 0.054, headR: 0.027, headLen: 0.160, spikeStyle: 'full' },
    { ox: -0.03, oz: -0.11, h: 0.96, cx: -0.042, cz: -0.064, headR: 0.030, headLen: 0.178, spikeStyle: 'short' },
  ],
];

/**
 * Builds one of 3 natural, non-cookie-cutter cattail clump variants split into:
 * - `headGeo`: seam-free, twist-free UV-mapped velvety heads
 * - `stemLeafGeo`: smooth green stems, pale-green exposed top necks, crumbly dried male spikes, and gracefully arching strap leaves
 */
export function createOrganicCattailVariantParts(variant = 0): OrganicCattailVariantParts {
  const vIdx = ((variant % CATTAIL_VARIANT_STALKS.length) + CATTAIL_VARIANT_STALKS.length) % CATTAIL_VARIANT_STALKS.length;
  const stalks = CATTAIL_VARIANT_STALKS[vIdx];
  const headParts: THREE.BufferGeometry[] = [];
  const stemLeafParts: THREE.BufferGeometry[] = [];
  const tmpUp = new THREE.Vector3(0, 1, 0);

  for (let sIdx = 0; sIdx < stalks.length; sIdx++) {
    const st = stalks[sIdx];
    const seed = 1.9 + vIdx * 7.3 + sIdx * 3.1;
    const stalkCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(st.ox, 0, st.oz),
      new THREE.Vector3(st.ox + st.cx * 0.24, st.h * 0.34, st.oz + st.cz * 0.24),
      new THREE.Vector3(st.ox + st.cx * 0.68, st.h * 0.70, st.oz + st.cz * 0.68),
      new THREE.Vector3(st.ox + st.cx * 1.0, st.h * 0.92, st.oz + st.cz * 1.0),
    ]);
    // Smooth pale yellow-green reed stem matching reference photo
    const stem = new THREE.TubeGeometry(stalkCurve, 10, 0.0098, 6, false);
    const stemCol = sIdx % 2 === 0 ? '#6E9A3F' : '#7CA648';
    stemLeafParts.push(prepGeoForColorMerge(stem, stemCol));
    stem.dispose();

    const headCenter = stalkCurve.getPoint(0.88);
    const headTan = stalkCurve.getTangent(0.88).normalize();
    const headQuat = new THREE.Quaternion().setFromUnitVectors(tmpUp, headTan);

    // 1. Seam-free UV-mapped velvety head
    const headGeoPart = buildSeamlessVelvetCattailHeadGeometry({
      baseRadius: st.headR,
      headLength: st.headLen,
      seed,
      includeVertexColors: false,
    });
    headGeoPart.applyQuaternion(headQuat);
    headGeoPart.translate(headCenter.x, headCenter.y, headCenter.z);
    headParts.push(headGeoPart);

    // 2. Exposed pale-green top neck + crumbly dried male flower chaff spike
    const topParts = buildCattailNeckAndMaleSpikeParts({
      baseRadius: st.headR,
      headLength: st.headLen,
      seed,
      spikeStyle: st.spikeStyle,
    });
    for (const tp of topParts) {
      tp.applyQuaternion(headQuat);
      tp.translate(headCenter.x, headCenter.y, headCenter.z);
      stemLeafParts.push(tp);
    }
  }

  // Smooth, tall, gracefully tapering fresh yellow-green strap leaves (matching reference photo!)
  const leafCount = vIdx === 1 ? 7 : vIdx === 2 ? 10 : 8;
  for (let i = 0; i < leafCount; i++) {
    const r1 = hash3D(i * 4.1, vIdx * 5.3, 1.7);
    const r2 = hash3D(i * 7.3, vIdx * 2.9, 6.2);
    const r3 = hash3D(i * 2.7, vIdx * 8.1, 4.4);
    const yaw = (i / leafCount) * Math.PI * 2 + 0.25 + (r1 - 0.5) * 0.42 + vIdx * 0.6;
    const isDry = i === leafCount - 1 && r2 > 0.35;
    const h = 0.82 + r2 * 0.42;
    const w = 0.022 + r3 * 0.008;
    const arch = 0.14 + r1 * 0.16;
    const radOff = 0.028 + r3 * 0.045;
    stemLeafParts.push(
      createCurvedBladePart(
        h,
        w,
        arch,
        yaw,
        Math.cos(yaw) * radOff,
        Math.sin(yaw) * radOff,
        isDry ? '#5E532C' : i % 2 === 0 ? '#4B7D31' : '#568A36',
        isDry ? '#B69A4F' : i % 3 === 0 ? '#97C356' : '#85B34A',
        7,
        (r1 - 0.5) * 0.34,
        isDry ? 0.62 : 0.76,
        isDry ? 0.18 : 0.05,
        (r3 - 0.5) * 0.032
      )
    );
  }

  const headGeo = mergeGeometries(headParts, false) ?? headParts[0];
  for (const p of headParts) {
    if (p !== headGeo) p.dispose();
  }
  const stemLeafGeo = mergeColoredParts(stemLeafParts);
  return { headGeo, stemLeafGeo };
}

/** Single-mesh fallback organic cattail clump (seam-free, twist-free) */
export function createOrganicCattailClumpGeometry(variant = 0): THREE.BufferGeometry {
  const { headGeo, stemLeafGeo } = createOrganicCattailVariantParts(variant);
  // Convert headGeo to vertex-colored fallback and merge
  const pos = headGeo.attributes.position as THREE.BufferAttribute;
  const cols = new Float32Array(pos.count * 3);
  const cMid = new THREE.Color('#5A3418');
  for (let i = 0; i < pos.count; i++) {
    cols[i * 3] = cMid.r;
    cols[i * 3 + 1] = cMid.g;
    cols[i * 3 + 2] = cMid.b;
  }
  headGeo.setAttribute('color', new THREE.BufferAttribute(cols, 3));
  headGeo.deleteAttribute('uv');
  return mergeColoredParts([stemLeafGeo, headGeo]);
}

/** Extra: Smooth Field Rocks & Pebbles */
function createSmoothFieldStoneGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const stones: Array<[number, number, number, number, number, string]> = [
    [0.0, 0.0, 0.24, 0.14, 0.2, '#828680'],
    [0.2, 0.1, 0.12, 0.075, 0.11, '#757A71'],
    [-0.15, 0.12, 0.095, 0.06, 0.085, '#8F9187'],
  ];
  for (let s = 0; s < stones.length; s++) {
    const [ox, oz, rx, ry, rz, hex] = stones[s];
    const rock = new THREE.IcosahedronGeometry(1.0, 2);
    const pos = rock.attributes.position as THREE.BufferAttribute;
    for (let v = 0; v < pos.count; v++) {
      const vx = pos.getX(v);
      const vy = pos.getY(v);
      const vz = pos.getZ(v);
      const n = 1.0 + Math.sin(vx * 3.0 + s) * 0.1 + Math.cos(vz * 2.8 - s) * 0.08;
      pos.setXYZ(v, ox + vx * rx * n, (vy * 0.8 + 0.12) * ry * n, oz + vz * rz * n);
    }
    rock.computeVertexNormals();
    parts.push(prepGeoForColorMerge(rock, hex));
    rock.dispose();
  }
  return mergeColoredParts(parts);
}

/** Extra: Fallen Leaves & Woodland Twigs */
function createTwigsAndLeavesGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const twig1 = new THREE.CylinderGeometry(0.012, 0.018, 0.46, 5);
  twig1.rotateZ(Math.PI / 2 - 0.06);
  twig1.rotateY(0.4);
  twig1.translate(0.0, 0.028, 0.0);
  parts.push(prepGeoForColorMerge(twig1, '#6E4C32'));
  twig1.dispose();

  const twig2 = new THREE.CylinderGeometry(0.009, 0.013, 0.30, 5);
  twig2.rotateZ(Math.PI / 2 + 0.08);
  twig2.rotateY(-0.85);
  twig2.translate(0.12, 0.022, 0.1);
  parts.push(prepGeoForColorMerge(twig2, '#5E3F29'));
  twig2.dispose();

  const leafCols = ['#C47028', '#D89232', '#A65222', '#E0AE40', '#966E32'];
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + 0.3;
    const rad = 0.08 + (i % 3) * 0.11;
    const leaf = new THREE.CircleGeometry(0.068, 6);
    leaf.scale(1.3, 0.72, 1.0);
    leaf.rotateX(-Math.PI / 2 + 0.1);
    leaf.rotateY(a * 1.7);
    leaf.translate(Math.cos(a) * rad, 0.02 + (i % 2) * 0.008, Math.sin(a) * rad);
    parts.push(prepGeoForColorMerge(leaf, leafCols[i % leafCols.length]));
    leaf.dispose();
  }
  return mergeColoredParts(parts);
}

/** Extra: Woodland Berry Tufts */
function createBerryTuftGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 7; i++) {
    const yaw = (i / 7) * Math.PI * 2;
    parts.push(
      createCurvedBladePart(0.28 + (i % 2) * 0.06, 0.055, 0.24, yaw, 0, 0, '#285C2A', '#448B3B', 6)
    );
  }
  const berries: Array<[number, number, number]> = [
    [0.06, 0.04, 0.2],
    [-0.07, 0.06, 0.18],
    [0.02, -0.08, 0.22],
    [-0.05, -0.05, 0.17],
    [0.1, -0.02, 0.16],
  ];
  for (let b = 0; b < berries.length; b++) {
    const [bx, bz, by] = berries[b];
    const orb = new THREE.SphereGeometry(0.032, 7, 5);
    orb.translate(bx, by, bz);
    parts.push(prepGeoForColorMerge(orb, b % 2 === 0 ? '#DC2626' : '#E11D48'));
    orb.dispose();
  }
  return mergeColoredParts(parts);
}

/** Fast deterministic spatial hash in [0, 1) */
function hash2(x: number, z: number, salt: number): number {
  const s = Math.sin(x * 127.1 + z * 311.7 + salt * 74.7) * 43758.5453123;
  return s - Math.floor(s);
}

/** Smooth organic patch field in [0, 1] so moss, clover, weeds & flowers cluster naturally */
function organicPatch(x: number, z: number, freq: number, salt: number): number {
  const v =
    Math.sin(x * freq + salt * 1.7) * Math.cos(z * freq * 0.92 - salt * 1.1) * 0.55 +
    Math.sin((x + z) * freq * 1.73 + salt * 2.9) * 0.3 +
    Math.cos((x - z) * freq * 0.48 + salt * 0.6) * 0.15;
  return THREE.MathUtils.clamp(v * 0.5 + 0.5, 0, 1);
}

interface GrassSpot {
  x: number;
  y: number;
  z: number;
  code: number;
}

interface InstanceTransform {
  x: number;
  y: number;
  z: number;
  sx: number;
  sy: number;
  sz: number;
  ry: number;
  col: string;
}

type FloraBucketKey =
  | 'weedy'
  | 'deadWeed'
  | 'indianGrass'
  | 'carex'
  | 'blueFescue'
  | 'variegatedSedge'
  | 'clover'
  | 'moss'
  | 'dandelions'
  | 'dandelionPuffs'
  | 'wildflowers'
  | 'ferns'
  | 'mushrooms'
  | 'reeds'
  | 'cattails'
  | 'rocks'
  | 'twigsLeaves'
  | 'berryTufts'
  | 'wheatGrain'
  | 'butterbur'
  | 'woodAnemone'
  | 'lavenderLupine'
  | 'marshMarigold'
  | 'waterLilies'
  | 'horsetail'
  | 'wildCarrotYarrow'
  | 'foxgloveMullein'
  | 'meadowsweetLoosestrife'
  | 'chicoryBurnet'
  | 'brackenFern'
  | 'wildGarlic'
  | 'hazelScrub'
  | 'blackthornBramble'
  | 'arrowheadRush'
  | 'duckweedFrogbit';

/**
 * Builds all GPU-instanced specialty grass varieties & dropdown extra flora/props,
 * partitioned strictly per painted Grass Preset strip so painting Pristine Lawn, Wildflower Meadow,
 * Forest Floor, Golden Prairie, Clover Glade, and Marsh & Reeds side by side shows dramatic variety!
 */
export function buildGrassEcosystemPropsGroup(
  terrain: TerrainData,
  grassCfg: GrassFieldConfig,
  timeUniform: { value: number }
): THREE.Group | null {
  if (!grassCfg.enabled || grassCfg.quality === 'off') return null;

  const worldRadius = getTerrainRadius(terrain);
  const size = terrain.size;
  const width = size + 1;
  const step = (2 * worldRadius) / size;
  const cellArea = step * step;
  const waterLevel = IslandTerrain.waterLevel;
  const hasMainCave = terrainHasMainMountainCave(terrain);
  const caves = terrain.caves ?? [];
  const waterBodies = terrain.waterBodies ?? [];
  const presetGrid = terrain.grassPresetGrid;
  const hasPresetGrid = Boolean(presetGrid && presetGrid.length === width * width);

  // Quality tier multiplier
  const tierMul =
    grassCfg.quality === 'ultra'
      ? 1.35
      : grassCfg.quality === 'dense'
      ? 1.12
      : grassCfg.quality === 'lush'
      ? 0.88
      : 0.58;

  // Partition eligible grass cells by their painted preset code (0 = default/active preset, 1..7 = painted strip)
  const spotsByCode = new Map<number, GrassSpot[]>();

  for (let r = 2; r < size - 2; r++) {
    const rowOff = r * width;
    for (let c = 2; c < size - 2; c++) {
      const idx = rowOff + c;
      const layer = terrain.layers[idx] ?? 0;
      if (layer !== 0 && layer !== 4 && layer !== 9) continue;

      const code = hasPresetGrid ? (presetGrid![idx] ?? 0) : 0;
      // On very large grids, thin out unpainted default cells slightly while keeping painted strips at 100% full resolution
      if (code === 0 && size > 96 && ((r & 1) === 1 || (c & 1) === 1)) continue;

      const wx = -worldRadius + c * step;
      const wz = -worldRadius + r * step;
      const h = terrain.heights[idx];
      if (h < waterLevel + 0.34 || h > 27.5) continue;

      // Slope check
      const hL = terrain.heights[rowOff + c - 1];
      const hR = terrain.heights[rowOff + c + 1];
      const hD = terrain.heights[(r - 1) * width + c];
      const hU = terrain.heights[(r + 1) * width + c];
      const nx = hL - hR;
      const nyRaw = 2.0 * step;
      const nz = hD - hU;
      const ny = nyRaw / (Math.hypot(nx, nyRaw, nz) || 1);
      if (ny < 0.72) continue;

      // Avoid bleeding onto painted dirt roads
      const lN = terrain.layers[(r - 1) * width + c] ?? 0;
      const lS = terrain.layers[(r + 1) * width + c] ?? 0;
      const lW = terrain.layers[rowOff + c - 1] ?? 0;
      const lE = terrain.layers[rowOff + c + 1] ?? 0;
      if (
        lN === 6 || lN === 8 || lS === 6 || lS === 8 ||
        lW === 6 || lW === 8 || lE === 6 || lE === 8
      ) {
        continue;
      }

      // Skip caves
      if (hasMainCave && isInsideMountainCave(wx, wz)) continue;
      if (caves.length > 0 && isInsideCarvedCave(terrain, wx, wz, 0.35).inside) continue;

      // Skip submerged inside elevated water bodies
      let wet = false;
      for (let wi = 0; wi < waterBodies.length; wi++) {
        const wb = waterBodies[wi];
        const wy = waterLevel + Math.max(0, wb.waterLevelOffset ?? 0);
        if (h < wy + 0.25) {
          if (wb.points && wb.points.length >= 2) {
            const hw = Math.max(2.0, (wb.width || 4.2) * 0.55);
            for (let pi = 0; pi < wb.points.length; pi++) {
              const dx = wx - wb.points[pi][0];
              const dz = wz - wb.points[pi][1];
              if (dx * dx + dz * dz < hw * hw) {
                wet = true;
                break;
              }
            }
          } else {
            const rx = Math.max(2.0, wb.radiusX || 5);
            const rz = Math.max(2.0, wb.radiusZ || 5);
            const dx = (wx - wb.center[0]) / rx;
            const dz = (wz - wb.center[1]) / rz;
            if (dx * dx + dz * dz < 1.05) wet = true;
          }
        }
        if (wet) break;
      }
      if (wet) continue;

      let arr = spotsByCode.get(code);
      if (!arr) {
        arr = [];
        spotsByCode.set(code, arr);
      }
      arr.push({ x: wx, y: h, z: wz, code });
    }
  }

  const pinnedPlants = terrain.pinnedGrassPlants ?? [];
  if (spotsByCode.size === 0 && pinnedPlants.length === 0) return null;

  // Verify sub-scattered coordinates stay inside the exact same grass preset strip
  const pointMatchesCode = (px: number, pz: number, expectedCode: number): boolean => {
    const col = Math.round(((px + worldRadius) / (2 * worldRadius)) * size);
    const row = Math.round(((pz + worldRadius) / (2 * worldRadius)) * size);
    if (col < 1 || col >= size || row < 1 || row >= size) return false;
    const idx = row * width + col;
    const l = terrain.layers[idx] ?? 0;
    if (l !== 0 && l !== 4 && l !== 9) return false;
    if (hasPresetGrid) {
      const c = presetGrid![idx] ?? 0;
      if (c !== expectedCode) return false;
    }
    return true;
  };

  const buckets: Record<FloraBucketKey, InstanceTransform[]> = {
    weedy: [],
    deadWeed: [],
    indianGrass: [],
    carex: [],
    blueFescue: [],
    variegatedSedge: [],
    clover: [],
    moss: [],
    dandelions: [],
    dandelionPuffs: [],
    wildflowers: [],
    ferns: [],
    mushrooms: [],
    reeds: [],
    cattails: [],
    rocks: [],
    twigsLeaves: [],
    berryTufts: [],
    wheatGrain: [],
    butterbur: [],
    woodAnemone: [],
    lavenderLupine: [],
    marshMarigold: [],
    waterLilies: [],
    horsetail: [],
    wildCarrotYarrow: [],
    foxgloveMullein: [],
    meadowsweetLoosestrife: [],
    chicoryBurnet: [],
    brackenFern: [],
    wildGarlic: [],
    hazelScrub: [],
    blackthornBramble: [],
    arrowheadRush: [],
    duckweedFrogbit: [],
  };

  const bucketSizeMap = new Map<InstanceTransform[], { scale: number; variation: number }>();

  const evalSizedScale = (
    scaleBuilder: (r1: number, r2: number) => [number, number, number],
    r1: number,
    r2: number,
    sizeOpt?: { scale: number; variation: number }
  ): [number, number, number] => {
    const scaleMul = Math.max(0.15, Math.min(2.5, sizeOpt?.scale ?? 0.78));
    const varAmt = Math.max(0, Math.min(1, sizeOpt?.variation ?? 0.5));
    const er1 = THREE.MathUtils.clamp(0.5 + (r1 - 0.5) * varAmt * 1.4, 0.04, 1.45);
    const er2 = THREE.MathUtils.clamp(0.5 + (r2 - 0.5) * varAmt * 1.4, 0.04, 1.45);
    const [bx, by, bz] = scaleBuilder(er1, er2);
    const extraSpread = 1 + (r1 - 0.5) * 0.65 * varAmt;
    const m = Math.max(0.12, scaleMul * extraSpread);
    return [bx * m, by * m, bz * m];
  };

  /**
   * Area-aware sub-cell scatterer: guarantees small painted strips (e.g. 10m x 30m) get dense,
   * unmistakable coverage of clover, daisies, dandelions, moss pillows, weeds & plumes while
   * staying fast and capped on massive full-island fields!
   */
  const scatterInPreset = (
    targetArr: InstanceTransform[],
    spots: GrassSpot[],
    expectedCode: number,
    density: number,
    perSqM: number,
    maxForBucket: number,
    salt: number,
    patchFreq: number,
    patchStrength: number,
    palette: string[],
    scaleBuilder: (r1: number, r2: number) => [number, number, number],
    yOffset = -0.015
  ) => {
    if (spots.length === 0 || density <= 0.02) return;
    const sizeOpt = bucketSizeMap.get(targetArr);
    const totalArea = spots.length * cellArea;
    const desiredTotal = Math.min(
      maxForBucket,
      Math.max(18, Math.round(totalArea * perSqM * density * tierMul))
    );
    const avgPerSpot = desiredTotal / spots.length;

    let added = 0;
    if (avgPerSpot >= 1.0) {
      // High local density (e.g. painted strips): place multiple organically jittered instances inside each grid cell!
      const subCount = Math.min(18, Math.max(1, Math.ceil(avgPerSpot * 1.25)));
      const keepProb = Math.min(1.0, avgPerSpot / subCount);
      for (let i = 0; i < spots.length && added < desiredTotal; i++) {
        const sp = spots[i];
        const patchVal = organicPatch(sp.x, sp.z, patchFreq, salt);
        const localMult = THREE.MathUtils.lerp(1.0, 0.38 + patchVal * 1.15, patchStrength);
        for (let k = 0; k < subCount && added < desiredTotal; k++) {
          const kSalt = salt + k * 19.37;
          if (hash2(sp.x, sp.z, kSalt + 0.7) > keepProb * localMult) continue;
          const jx = (hash2(sp.x, sp.z, kSalt + 2.3) - 0.5) * step * 0.96;
          const jz = (hash2(sp.x, sp.z, kSalt + 4.1) - 0.5) * step * 0.96;
          const px = sp.x + jx;
          const pz = sp.z + jz;
          if (!pointMatchesCode(px, pz, expectedCode)) continue;
          const py = sampleTerrainHeight(terrain, px, pz) + yOffset;
          if (py < waterLevel + 0.25) continue;

          const r1 = hash2(px, pz, kSalt + 6.1);
          const r2 = hash2(px, pz, kSalt + 7.9);
          const ry = hash2(px, pz, kSalt + 9.7) * Math.PI * 2;
          const [sx, sy, sz] = evalSizedScale(scaleBuilder, r1, r2, sizeOpt);
          const colIdx = Math.floor(hash2(px, pz, kSalt + 11.3) * palette.length) % palette.length;
          targetArr.push({ x: px, y: py, z: pz, sx, sy, sz, ry, col: palette[colIdx] });
          added++;
        }
      }
    } else {
      // Broad island coverage: evenly distribute across all spots up to cap
      const keepProb = Math.min(1.0, avgPerSpot * 1.35);
      for (let i = 0; i < spots.length && added < desiredTotal; i++) {
        const sp = spots[i];
        const patchVal = organicPatch(sp.x, sp.z, patchFreq, salt);
        const localMult = THREE.MathUtils.lerp(1.0, 0.35 + patchVal * 1.25, patchStrength);
        if (hash2(sp.x, sp.z, salt + 1.1) > keepProb * localMult) continue;
        const jx = (hash2(sp.x, sp.z, salt + 2.7) - 0.5) * step * 0.92;
        const jz = (hash2(sp.x, sp.z, salt + 4.3) - 0.5) * step * 0.92;
        const px = sp.x + jx;
        const pz = sp.z + jz;
        if (!pointMatchesCode(px, pz, expectedCode)) continue;
        const py = sampleTerrainHeight(terrain, px, pz) + yOffset;
        if (py < waterLevel + 0.25) continue;

        const r1 = hash2(px, pz, salt + 6.1);
        const r2 = hash2(px, pz, salt + 7.9);
        const ry = hash2(px, pz, salt + 9.7) * Math.PI * 2;
        const [sx, sy, sz] = evalSizedScale(scaleBuilder, r1, r2, sizeOpt);
        const colIdx = Math.floor(hash2(px, pz, salt + 11.3) * palette.length) % palette.length;
        targetArr.push({ x: px, y: py, z: pz, sx, sy, sz, ry, col: palette[colIdx] });
        added++;
      }
    }
  };

  // Populate flora for EVERY active preset strip independently!
  const activePresetCount = Math.max(1, spotsByCode.size);
  const perPresetCapScale = activePresetCount > 1 ? Math.max(0.45, 1.35 / activePresetCount) : 1.0;

  for (const [code, spots] of spotsByCode.entries()) {
    const cfg = resolveGrassZoneConfig(code, grassCfg);
    if (!cfg.enabled || cfg.quality === 'off') continue;

    const varieties = resolveGrassVarieties(cfg);
    const extras = resolveGrassExtraProps(cfg);

    bucketSizeMap.clear();
    const activeVar = new Map<GrassVarietyKind, number>();
    const varDistribution = new Map<GrassVarietyKind, 'clumped' | 'even'>();
    for (const v of varieties) {
      if (v.kind === 'normal') continue;
      if (v.enabled && v.density > 0.02) {
        activeVar.set(v.kind, THREE.MathUtils.clamp(v.density, 0.05, 1.5));
        if (v.distribution) varDistribution.set(v.kind, v.distribution);
        const sOpt = {
          scale: v.sizeScale ?? 0.78,
          variation: v.sizeVariation ?? 0.5,
        };
        const targetBucket = (buckets as Record<string, InstanceTransform[] | undefined>)[v.kind];
        if (targetBucket) bucketSizeMap.set(targetBucket, sOpt);
        if (v.kind === 'dandelions') bucketSizeMap.set(buckets.dandelionPuffs, sOpt);
      }
    }

    const activeEx = new Map<GrassExtraPropKind, number>();
    for (const ex of extras) {
      if (ex.enabled && ex.density > 0.02) {
        const prev = activeEx.get(ex.kind) ?? 0;
        activeEx.set(ex.kind, Math.min(1.5, prev + THREE.MathUtils.clamp(ex.density, 0.05, 1.5)));
        const targetBucket = (buckets as Record<string, InstanceTransform[] | undefined>)[ex.kind];
        if (targetBucket) {
          bucketSizeMap.set(targetBucket, {
            scale: ex.sizeScale ?? 0.78,
            variation: ex.sizeVariation ?? 0.5,
          });
        }
      }
    }

    if (activeVar.size === 0 && activeEx.size === 0) continue;

    const heightRatio = THREE.MathUtils.clamp((cfg.bladeHeight ?? 0.26) / 0.28, 0.68, 1.65);

    // 1. Weedy Wheat Grass
    const weedyD = activeVar.get('weedy');
    if (weedyD) {
      scatterInPreset(
        buckets.weedy,
        spots,
        code,
        weedyD,
        0.95,
        Math.round(3200 * perPresetCapScale),
        11 + code * 3,
        0.12,
        0.45,
        ['#F5FFCA', '#E9FA9E', '#FFFFFF', '#DDF58C'],
        (r1, r2) => {
          const w = 0.85 + r1 * 0.65;
          const h = (0.78 + r2 * 0.68) * Math.pow(heightRatio, 0.42);
          return [w, h, w];
        }
      );
    }

    // 1b. Dead Weed (dried yellow-ochre & warm brown blades — Clumped or Evenly Dispersed!)
    const deadWeedD = activeVar.get('deadWeed');
    if (deadWeedD) {
      const distMode = varDistribution.get('deadWeed') ?? 'clumped';
      const isClumped = distMode === 'clumped';
      scatterInPreset(
        buckets.deadWeed,
        spots,
        code,
        deadWeedD,
        isClumped ? 1.15 : 1.05,
        Math.round(3400 * perPresetCapScale),
        17 + code * 3,
        isClumped ? 0.16 : 0.05,
        isClumped ? 0.92 : 0.06,
        ['#FFF6E2', '#F4E4C4', '#E8D5B0', '#FFECC6', '#DCC49E'],
        (r1, r2) => {
          const w = 0.78 + r1 * 0.64;
          const h = (0.68 + r2 * 0.62) * Math.pow(heightRatio, 0.55);
          return [w, h, w];
        }
      );
    }

    // 2. Indian Plume Grass
    const indianD = activeVar.get('indianGrass');
    if (indianD) {
      scatterInPreset(
        buckets.indianGrass,
        spots,
        code,
        indianD,
        0.58,
        Math.round(2100 * perPresetCapScale),
        23 + code * 3,
        0.1,
        0.52,
        ['#FFFDF0', '#FBF0D4', '#FFF5D6', '#F0E0B8'],
        (r1, r2) => {
          const w = 0.88 + r1 * 0.45;
          const h = (0.85 + r2 * 0.48) * Math.pow(heightRatio, 0.35);
          return [w, h, w];
        }
      );
    }

    // 3. Carex Sedge
    const carexD = activeVar.get('carex');
    if (carexD) {
      scatterInPreset(
        buckets.carex,
        spots,
        code,
        carexD,
        0.85,
        Math.round(2800 * perPresetCapScale),
        37 + code * 3,
        0.11,
        0.42,
        ['#EEFFE2', '#DCF5CA', '#F6FFEC', '#CEE8BC'],
        (r1, r2) => {
          const w = 0.88 + r1 * 0.55;
          const h = (0.82 + r2 * 0.48) * Math.pow(heightRatio, 0.42);
          return [w, h, w];
        }
      );
    }

    // 3b. Blue Fescue Grass (WeedsJS silvery-teal tuft fountains)
    const blueFescueD = activeVar.get('blueFescue');
    if (blueFescueD) {
      scatterInPreset(
        buckets.blueFescue,
        spots,
        code,
        blueFescueD,
        0.78,
        Math.round(2200 * perPresetCapScale),
        41 + code * 3,
        0.13,
        0.56,
        ['#FFFFFF', '#EEF9FA', '#E2F3F5'],
        (r1, r2) => {
          const w = 0.85 + r1 * 0.52;
          const h = (0.82 + r2 * 0.44) * Math.pow(heightRatio, 0.36);
          return [w, h, w];
        }
      );
    }

    // 3c. Variegated Forest Sedge (WeedsJS cream-edged woodland sedge ribbons)
    const varSedgeD = activeVar.get('variegatedSedge');
    if (varSedgeD) {
      scatterInPreset(
        buckets.variegatedSedge,
        spots,
        code,
        varSedgeD,
        0.72,
        Math.round(2200 * perPresetCapScale),
        45 + code * 3,
        0.13,
        0.52,
        ['#FFFFFF', '#F7FCE8', '#EDF7DA'],
        (r1, r2) => {
          const w = 0.88 + r1 * 0.54;
          const h = (0.84 + r2 * 0.46) * Math.pow(heightRatio, 0.4);
          return [w, h, w];
        }
      );
    }

    // 4. Clover Carpet (major ground-covering shamrock mat!)
    const cloverD = activeVar.get('clover');
    if (cloverD) {
      scatterInPreset(
        buckets.clover,
        spots,
        code,
        cloverD,
        1.85,
        Math.round(4800 * perPresetCapScale),
        51 + code * 3,
        0.12,
        0.35,
        ['#FFFFFF', '#F0FFE8', '#E4FAD8', '#F6FFED'],
        (r1, r2) => {
          const w = 0.95 + r1 * 0.72;
          const h = 0.9 + r2 * 0.45;
          return [w, h, w];
        },
        -0.006
      );
    }

    // 5. Smooth Moss Clumps (velvety semi-squashed multi-green cushions!)
    const mossD = activeVar.get('moss');
    if (mossD) {
      scatterInPreset(
        buckets.moss,
        spots,
        code,
        mossD,
        1.05,
        Math.round(3200 * perPresetCapScale),
        67 + code * 3,
        0.13,
        0.55,
        ['#EAFFD4', '#D4F6BC', '#F5FFC8', '#CBE8B0', '#E2F8C4'],
        (r1, r2) => {
          const w = 0.85 + r1 * 0.92;
          const h = 0.78 + r2 * 0.58;
          return [w, h, w * (0.86 + r2 * 0.28)];
        },
        -0.012
      );
    }

    // 6. Dandelions (sunny golden blooms + fluffy white seed puffs)
    const dandD = activeVar.get('dandelions');
    if (dandD) {
      scatterInPreset(
        buckets.dandelions,
        spots,
        code,
        dandD,
        0.95,
        Math.round(3000 * perPresetCapScale),
        83 + code * 3,
        0.12,
        0.4,
        ['#FFFFFF', '#FFFBE0', '#FFF6CC'],
        (r1, r2) => {
          const s = 0.88 + r1 * 0.48;
          return [s, s * (0.85 + r2 * 0.42), s];
        }
      );
      scatterInPreset(
        buckets.dandelionPuffs,
        spots,
        code,
        dandD * 0.38,
        0.36,
        Math.round(1200 * perPresetCapScale),
        89 + code * 3,
        0.12,
        0.45,
        ['#FFFFFF', '#F8FAFC'],
        (r1, r2) => {
          const s = 0.88 + r1 * 0.42;
          return [s, s * (0.88 + r2 * 0.38), s];
        }
      );
    }

    // --- Dropdown Extra Plants & Props ---

    const wfD = activeEx.get('wildflowers');
    if (wfD) {
      scatterInPreset(
        buckets.wildflowers,
        spots,
        code,
        wfD,
        1.1,
        Math.round(3200 * perPresetCapScale),
        103 + code * 3,
        0.12,
        0.38,
        // Subtle warm/cool sunlit highlights so baked botanical stems stay lush green across all 3 flower species
        ['#FFFFFF', '#FFFBF0', '#F5F9FF', '#FFF5F7', '#F8FAFC'],
        (r1, r2) => {
          const s = 0.92 + r1 * 0.52;
          return [s, s * (0.88 + r2 * 0.4), s];
        }
      );
    }

    const fernD = activeEx.get('ferns');
    if (fernD) {
      scatterInPreset(
        buckets.ferns,
        spots,
        code,
        fernD,
        0.58,
        Math.round(1900 * perPresetCapScale),
        119 + code * 3,
        0.11,
        0.48,
        ['#E8FFE0', '#D7F5CD', '#F0FFE8', '#C6E8BC'],
        (r1, r2) => {
          const s = 0.88 + r1 * 0.68;
          return [s, s * (0.88 + r2 * 0.35), s];
        }
      );
    }

    const mushD = activeEx.get('mushrooms');
    if (mushD) {
      scatterInPreset(
        buckets.mushrooms,
        spots,
        code,
        mushD,
        0.42,
        Math.round(1450 * perPresetCapScale),
        131 + code * 3,
        0.13,
        0.58,
        ['#FFFFFF', '#FFF5EB', '#FCEAD6', '#FFEFE8'],
        (r1, r2) => {
          const s = 0.85 + r1 * 0.62;
          return [s, s * (0.85 + r2 * 0.4), s];
        },
        -0.01
      );
    }

    const reedD = activeEx.get('reeds');
    if (reedD) {
      scatterInPreset(
        buckets.reeds,
        spots,
        code,
        reedD,
        0.68,
        Math.round(2100 * perPresetCapScale),
        149 + code * 3,
        0.1,
        0.45,
        ['#F2FFDF', '#E1F0C8', '#FAF7D4'],
        (r1, r2) => {
          const w = 0.85 + r1 * 0.5;
          const h = 0.85 + r2 * 0.52;
          return [w, h, w];
        }
      );
    }

    const catD = activeEx.get('cattails');
    if (catD) {
      scatterInPreset(
        buckets.cattails,
        spots,
        code,
        catD,
        0.46,
        Math.round(1400 * perPresetCapScale),
        163 + code * 3,
        0.1,
        0.5,
        ['#FFFFFF', '#F5FBE8'],
        (r1, r2) => {
          const w = 0.85 + r1 * 0.42;
          const h = 0.86 + r2 * 0.45;
          return [w, h, w];
        }
      );
    }

    const rockD = activeEx.get('rocks');
    if (rockD) {
      scatterInPreset(
        buckets.rocks,
        spots,
        code,
        rockD,
        0.38,
        Math.round(1250 * perPresetCapScale),
        179 + code * 3,
        0.12,
        0.52,
        ['#D6DBD2', '#C5CBBF', '#E2E4DB', '#B8BFB3'],
        (r1, r2) => {
          const s = 0.68 + r1 * 0.92;
          return [s, s * (0.68 + r2 * 0.45), s * (0.82 + r2 * 0.32)];
        },
        -0.025
      );
    }

    const twigsD = activeEx.get('twigsLeaves');
    if (twigsD) {
      scatterInPreset(
        buckets.twigsLeaves,
        spots,
        code,
        twigsD,
        0.85,
        Math.round(2400 * perPresetCapScale),
        193 + code * 3,
        0.12,
        0.45,
        ['#FFFFFF', '#F7EAD8', '#F0DFC8'],
        (r1, r2) => {
          const s = 0.85 + r1 * 0.78;
          return [s, 0.88 + r2 * 0.3, s];
        },
        0.008
      );
    }

    const berryD = activeEx.get('berryTufts');
    if (berryD) {
      scatterInPreset(
        buckets.berryTufts,
        spots,
        code,
        berryD,
        0.52,
        Math.round(1600 * perPresetCapScale),
        211 + code * 3,
        0.12,
        0.5,
        ['#FFFFFF', '#F2FFE8', '#FFEAF0'],
        (r1, r2) => {
          const s = 0.85 + r1 * 0.55;
          return [s, s * (0.85 + r2 * 0.35), s];
        }
      );
    }

    // --- WeedsJS Procedural Botanical Flora ---
    const wheatD = activeEx.get('wheatGrain');
    if (wheatD) {
      scatterInPreset(
        buckets.wheatGrain,
        spots,
        code,
        wheatD,
        0.82,
        Math.round(2400 * perPresetCapScale),
        227 + code * 3,
        0.11,
        0.48,
        ['#FFFFFF', '#FFF8E0', '#F8EFC8', '#FFF2CC'],
        (r1, r2) => {
          const w = 0.88 + r1 * 0.52;
          const h = (0.88 + r2 * 0.48) * Math.pow(heightRatio, 0.35);
          return [w, h, w];
        }
      );
    }

    const butterburD = activeEx.get('butterbur');
    if (butterburD) {
      scatterInPreset(
        buckets.butterbur,
        spots,
        code,
        butterburD,
        0.34,
        Math.round(1050 * perPresetCapScale),
        241 + code * 3,
        0.13,
        0.72,
        ['#FFFFFF', '#EDF7DF', '#E2F0CE', '#F4FBE8'],
        (r1, r2) => {
          const s = 0.84 + r1 * 0.62;
          return [s, s * (0.86 + r2 * 0.32), s];
        }
      );
    }

    const anemoneD = activeEx.get('woodAnemone');
    if (anemoneD) {
      scatterInPreset(
        buckets.woodAnemone,
        spots,
        code,
        anemoneD,
        0.76,
        Math.round(2200 * perPresetCapScale),
        257 + code * 3,
        0.14,
        0.66,
        ['#FFFFFF', '#FFF8FA', '#F7FBF0'],
        (r1, r2) => {
          const s = 0.82 + r1 * 0.54;
          return [s, s * (0.86 + r2 * 0.34), s];
        }
      );
    }

    const lavD = activeEx.get('lavenderLupine');
    if (lavD) {
      scatterInPreset(
        buckets.lavenderLupine,
        spots,
        code,
        lavD,
        0.58,
        Math.round(1750 * perPresetCapScale),
        271 + code * 3,
        0.12,
        0.58,
        ['#FFFFFF', '#F7F0FF', '#EFF4FF', '#FBEFFF'],
        (r1, r2) => {
          const w = 0.84 + r1 * 0.48;
          const h = 0.86 + r2 * 0.52;
          return [w, h, w];
        }
      );
    }

    const marigoldD = activeEx.get('marshMarigold');
    if (marigoldD) {
      scatterInPreset(
        buckets.marshMarigold,
        spots,
        code,
        marigoldD,
        0.56,
        Math.round(1600 * perPresetCapScale),
        283 + code * 3,
        0.13,
        0.64,
        ['#FFFFFF', '#FFF9DB', '#F4FCE3'],
        (r1, r2) => {
          const s = 0.84 + r1 * 0.52;
          return [s, s * (0.86 + r2 * 0.32), s];
        }
      );
    }

    const horsetailD = activeEx.get('horsetail');
    if (horsetailD) {
      scatterInPreset(
        buckets.horsetail,
        spots,
        code,
        horsetailD,
        0.58,
        Math.round(1700 * perPresetCapScale),
        293 + code * 3,
        0.12,
        0.58,
        ['#FFFFFF', '#EEFAE0', '#E2F2D2'],
        (r1, r2) => {
          const w = 0.84 + r1 * 0.45;
          const h = 0.84 + r2 * 0.54;
          return [w, h, w];
        }
      );
    }

    const lilyD = activeEx.get('waterLilies');
    if (lilyD) {
      // 1) Float lush lilypad clusters directly on calm pond / brook water bodies near painted banks
      const lilyMaxOnWater = Math.min(340, Math.round(95 * lilyD * tierMul));
      let placedOnWater = 0;
      for (let wi = 0; wi < waterBodies.length && placedOnWater < lilyMaxOnWater; wi++) {
        const wb = waterBodies[wi];
        const wy = waterLevel + Math.max(0, wb.waterLevelOffset ?? 0);
        const rx = Math.max(2.2, wb.radiusX || (wb.width || 4.5) * 0.65);
        const rz = Math.max(2.2, wb.radiusZ || (wb.width || 4.5) * 0.65);
        const cx = wb.points && wb.points.length > 0 ? wb.points[Math.floor(wb.points.length / 2)][0] : wb.center[0];
        const cz = wb.points && wb.points.length > 0 ? wb.points[Math.floor(wb.points.length / 2)][1] : wb.center[1];
        const perBody = Math.max(6, Math.round(28 * lilyD * tierMul));
        for (let k = 0; k < perBody && placedOnWater < lilyMaxOnWater; k++) {
          const a = hash2(cx, cz, 311 + wi * 37 + k * 7.1) * Math.PI * 2;
          const radFrac = 0.28 + hash2(cx, cz, 313 + wi * 37 + k * 11.3) * 0.62;
          const px = cx + Math.cos(a) * rx * radFrac;
          const pz = cz + Math.sin(a) * rz * radFrac;
          const bedY = sampleTerrainHeight(terrain, px, pz);
          if (bedY > wy - 0.06) continue;
          const lilySizeOpt = bucketSizeMap.get(buckets.waterLilies);
          const [sx, sy, sz] = evalSizedScale(
            (r1) => {
              const bs = 0.85 + r1 * 0.68;
              return [bs, bs, bs];
            },
            hash2(px, pz, 317 + k),
            hash2(px, pz, 318 + k),
            lilySizeOpt
          );
          const ry = hash2(px, pz, 319 + k) * Math.PI * 2;
          buckets.waterLilies.push({
            x: px,
            y: wy + 0.015,
            z: pz,
            sx,
            sy,
            sz,
            ry,
            col: k % 3 === 0 ? '#FFFDF4' : '#FFFFFF',
          });
          placedOnWater++;
        }
      }
      // 2) Also tuck low water-edge pads along shallow shoreline grass edges if no carved pond nearby
      if (placedOnWater < 12) {
        scatterInPreset(
          buckets.waterLilies,
          spots,
          code,
          lilyD * 0.45,
          0.22,
          Math.round(450 * perPresetCapScale),
          311 + code * 3,
          0.16,
          0.72,
          ['#FFFFFF', '#F4FBE8'],
          (r1) => {
            const s = 0.8 + r1 * 0.55;
            return [s, s, s];
          },
          0.008
        );
      }
    }

    // Extended WeedsJS Wildflowers, Forest Understory, Forest Bushes & Water Plants
    const yarrowD = activeEx.get('wildCarrotYarrow');
    if (yarrowD) {
      scatterInPreset(
        buckets.wildCarrotYarrow,
        spots,
        code,
        yarrowD,
        0.62,
        Math.round(1700 * perPresetCapScale),
        331 + code * 3,
        0.12,
        0.58,
        ['#FFFFFF', '#FFFDF5', '#FFF5F8'],
        (r1, r2) => {
          const w = 0.84 + r1 * 0.48;
          const h = 0.84 + r2 * 0.52;
          return [w, h, w];
        }
      );
    }

    const mulleinD = activeEx.get('foxgloveMullein');
    if (mulleinD) {
      scatterInPreset(
        buckets.foxgloveMullein,
        spots,
        code,
        mulleinD,
        0.44,
        Math.round(1150 * perPresetCapScale),
        347 + code * 3,
        0.14,
        0.66,
        ['#FFFFFF', '#FFFBE6', '#FAF0FF'],
        (r1, r2) => {
          const w = 0.82 + r1 * 0.46;
          const h = 0.82 + r2 * 0.52;
          return [w, h, w];
        }
      );
    }

    const meadowsweetD = activeEx.get('meadowsweetLoosestrife');
    if (meadowsweetD) {
      scatterInPreset(
        buckets.meadowsweetLoosestrife,
        spots,
        code,
        meadowsweetD,
        0.54,
        Math.round(1450 * perPresetCapScale),
        353 + code * 3,
        0.13,
        0.62,
        ['#FFFFFF', '#FFFDF2', '#FFE8F8'],
        (r1, r2) => {
          const w = 0.84 + r1 * 0.48;
          const h = 0.85 + r2 * 0.48;
          return [w, h, w];
        }
      );
    }

    const chicoryD = activeEx.get('chicoryBurnet');
    if (chicoryD) {
      scatterInPreset(
        buckets.chicoryBurnet,
        spots,
        code,
        chicoryD,
        0.58,
        Math.round(1600 * perPresetCapScale),
        367 + code * 3,
        0.12,
        0.60,
        ['#FFFFFF', '#EEF5FF', '#FFF0F3'],
        (r1, r2) => {
          const w = 0.85 + r1 * 0.45;
          const h = 0.84 + r2 * 0.48;
          return [w, h, w];
        }
      );
    }

    const brackenD = activeEx.get('brackenFern');
    if (brackenD) {
      scatterInPreset(
        buckets.brackenFern,
        spots,
        code,
        brackenD,
        0.52,
        Math.round(1400 * perPresetCapScale),
        379 + code * 3,
        0.14,
        0.62,
        ['#FFFFFF', '#F4FCE6', '#EAF6D8'],
        (r1, r2) => {
          const s = 0.88 + r1 * 0.58;
          return [s, s * (0.85 + r2 * 0.34), s];
        }
      );
    }

    const wildGarlicD = activeEx.get('wildGarlic');
    if (wildGarlicD) {
      scatterInPreset(
        buckets.wildGarlic,
        spots,
        code,
        wildGarlicD,
        0.72,
        Math.round(1900 * perPresetCapScale),
        389 + code * 3,
        0.14,
        0.64,
        ['#FFFFFF', '#F5FFF0', '#EEFAE6'],
        (r1, r2) => {
          const s = 0.82 + r1 * 0.5;
          return [s, s * (0.86 + r2 * 0.3), s];
        }
      );
    }

    const hazelD = activeEx.get('hazelScrub');
    if (hazelD) {
      scatterInPreset(
        buckets.hazelScrub,
        spots,
        code,
        hazelD,
        0.24,
        Math.round(520 * perPresetCapScale),
        401 + code * 3,
        0.16,
        0.72,
        ['#FFFFFF', '#F3FAE6', '#EBF5D8'],
        (r1, r2) => {
          const s = 0.86 + r1 * 0.65;
          return [s, s * (0.84 + r2 * 0.38), s];
        }
      );
    }

    const brambleD = activeEx.get('blackthornBramble');
    if (brambleD) {
      scatterInPreset(
        buckets.blackthornBramble,
        spots,
        code,
        brambleD,
        0.26,
        Math.round(560 * perPresetCapScale),
        409 + code * 3,
        0.16,
        0.70,
        ['#FFFFFF', '#F4F8EC', '#F9F2F7'],
        (r1, r2) => {
          const s = 0.84 + r1 * 0.62;
          return [s, s * (0.82 + r2 * 0.38), s];
        }
      );
    }

    const arrowheadD = activeEx.get('arrowheadRush');
    if (arrowheadD) {
      scatterInPreset(
        buckets.arrowheadRush,
        spots,
        code,
        arrowheadD,
        0.54,
        Math.round(1450 * perPresetCapScale),
        419 + code * 3,
        0.13,
        0.64,
        ['#FFFFFF', '#F4FCE8', '#FFF2F8'],
        (r1, r2) => {
          const w = 0.85 + r1 * 0.48;
          const h = 0.85 + r2 * 0.46;
          return [w, h, w];
        }
      );
    }

    const duckweedD = activeEx.get('duckweedFrogbit');
    if (duckweedD) {
      const dwMaxOnWater = Math.min(420, Math.round(125 * duckweedD * tierMul));
      let dwPlaced = 0;
      for (let wi = 0; wi < waterBodies.length && dwPlaced < dwMaxOnWater; wi++) {
        const wb = waterBodies[wi];
        const wy = waterLevel + Math.max(0, wb.waterLevelOffset ?? 0);
        const rx = Math.max(2.2, wb.radiusX || (wb.width || 4.5) * 0.65);
        const rz = Math.max(2.2, wb.radiusZ || (wb.width || 4.5) * 0.65);
        const cx = wb.points && wb.points.length > 0 ? wb.points[Math.floor(wb.points.length / 2)][0] : wb.center[0];
        const cz = wb.points && wb.points.length > 0 ? wb.points[Math.floor(wb.points.length / 2)][1] : wb.center[1];
        const perBody = Math.max(8, Math.round(38 * duckweedD * tierMul));
        for (let k = 0; k < perBody && dwPlaced < dwMaxOnWater; k++) {
          const a = hash2(cx, cz, 431 + wi * 41 + k * 7.3) * Math.PI * 2;
          const radFrac = 0.35 + hash2(cx, cz, 433 + wi * 41 + k * 11.7) * 0.58;
          const px = cx + Math.cos(a) * rx * radFrac;
          const pz = cz + Math.sin(a) * rz * radFrac;
          const bedY = sampleTerrainHeight(terrain, px, pz);
          if (bedY > wy - 0.04) continue;
          const dwSizeOpt = bucketSizeMap.get(buckets.duckweedFrogbit);
          const [sx, sy, sz] = evalSizedScale(
            (r1) => {
              const bs = 0.85 + r1 * 0.85;
              return [bs, bs, bs];
            },
            hash2(px, pz, 439 + k),
            hash2(px, pz, 440 + k),
            dwSizeOpt
          );
          const ry = hash2(px, pz, 443 + k) * Math.PI * 2;
          buckets.duckweedFrogbit.push({
            x: px,
            y: wy + 0.012,
            z: pz,
            sx,
            sy,
            sz,
            ry,
            col: '#FFFFFF',
          });
          dwPlaced++;
        }
      }
      if (dwPlaced < 12) {
        scatterInPreset(
          buckets.duckweedFrogbit,
          spots,
          code,
          duckweedD * 0.45,
          0.26,
          Math.round(480 * perPresetCapScale),
          431 + code * 3,
          0.16,
          0.72,
          ['#FFFFFF', '#EEFBE4'],
          (r1) => {
            const s = 0.85 + r1 * 0.65;
            return [s, s, s];
          },
          0.008
        );
      }
    }
  }

  // Append exact-coordinate 1-inch pinpoint Grass Studio single plants into matching instanced buckets!
  if (pinnedPlants.length > 0) {
    const pinnedDefaults: Record<
      string,
      {
        palette: string[];
        yOffset: number;
        baseScale: (r1: number, r2: number) => [number, number, number];
        floating?: boolean;
      }
    > = {
      weedy: { palette: ['#8DAE3C', '#9EBC44', '#B5C54D'], yOffset: -0.02, baseScale: (r1, r2) => [0.85 + r1 * 0.4, 0.9 + r2 * 0.4, 0.85 + r1 * 0.4] },
      deadWeed: { palette: ['#C2A164', '#B08C52', '#CCA96C'], yOffset: -0.02, baseScale: (r1, r2) => [0.85 + r1 * 0.35, 0.85 + r2 * 0.4, 0.85 + r1 * 0.35] },
      indianGrass: { palette: ['#D6B56A', '#C8A458', '#E2C57E'], yOffset: -0.02, baseScale: (r1, r2) => [0.9 + r1 * 0.35, 0.95 + r2 * 0.45, 0.9 + r1 * 0.35] },
      carex: { palette: ['#4A8B40', '#589B49', '#67AC54'], yOffset: -0.02, baseScale: (r1, r2) => [0.9 + r1 * 0.35, 0.88 + r2 * 0.38, 0.9 + r1 * 0.35] },
      blueFescue: { palette: ['#6D9E96', '#7BAEA5', '#5F8F88'], yOffset: -0.02, baseScale: (r1, r2) => [0.9 + r1 * 0.35, 0.85 + r2 * 0.35, 0.9 + r1 * 0.35] },
      variegatedSedge: { palette: ['#9BC065', '#A9CC72', '#8BB258'], yOffset: -0.02, baseScale: (r1, r2) => [0.9 + r1 * 0.35, 0.9 + r2 * 0.35, 0.9 + r1 * 0.35] },
      clover: { palette: ['#459442', '#52A44D', '#3D863B'], yOffset: -0.01, baseScale: (r1, r2) => [0.9 + r1 * 0.35, 0.85 + r2 * 0.3, 0.9 + r1 * 0.35] },
      moss: { palette: ['#5B9439', '#6AA445', '#4E8231'], yOffset: -0.01, baseScale: (r1, r2) => [0.95 + r1 * 0.4, 0.85 + r2 * 0.35, 0.95 + r1 * 0.4] },
      dandelions: { palette: ['#FFFFFF', '#FFF8E0'], yOffset: -0.015, baseScale: (r1, r2) => [0.85 + r1 * 0.35, 0.9 + r2 * 0.38, 0.85 + r1 * 0.35] },
      wildflowers: { palette: ['#FFFFFF', '#FFF8EE', '#F8F2FF'], yOffset: -0.015, baseScale: (r1, r2) => [0.85 + r1 * 0.38, 0.9 + r2 * 0.4, 0.85 + r1 * 0.38] },
      ferns: { palette: ['#478E41', '#549E4B', '#3E7E38'], yOffset: -0.02, baseScale: (r1, r2) => [0.9 + r1 * 0.4, 0.88 + r2 * 0.4, 0.9 + r1 * 0.4] },
      mushrooms: { palette: ['#FFFFFF', '#F7EEE2'], yOffset: -0.01, baseScale: (r1, r2) => [0.8 + r1 * 0.4, 0.82 + r2 * 0.4, 0.8 + r1 * 0.4] },
      reeds: { palette: ['#6D9E49', '#7CAD54', '#5F8E3E'], yOffset: -0.02, baseScale: (r1, r2) => [0.85 + r1 * 0.35, 0.95 + r2 * 0.45, 0.85 + r1 * 0.35] },
      cattails: { palette: ['#FFFFFF', '#F3F7E8'], yOffset: -0.02, baseScale: (r1, r2) => [0.85 + r1 * 0.35, 0.95 + r2 * 0.45, 0.85 + r1 * 0.35] },
      rocks: { palette: ['#8E949A', '#9D968A', '#7E848C'], yOffset: -0.02, baseScale: (r1, r2) => [0.8 + r1 * 0.45, 0.75 + r2 * 0.4, 0.8 + r1 * 0.45] },
      twigsLeaves: { palette: ['#A0784E', '#B58958', '#8D6742'], yOffset: 0.005, baseScale: (r1, r2) => [0.9 + r1 * 0.4, 0.9 + r2 * 0.3, 0.9 + r1 * 0.4] },
      berryTufts: { palette: ['#FFFFFF', '#F5FAF0'], yOffset: -0.015, baseScale: (r1, r2) => [0.88 + r1 * 0.35, 0.9 + r2 * 0.38, 0.88 + r1 * 0.35] },
      wheatGrain: { palette: ['#FFFFFF', '#FFF8E6'], yOffset: -0.02, baseScale: (r1, r2) => [0.9 + r1 * 0.35, 0.95 + r2 * 0.42, 0.9 + r1 * 0.35] },
      butterbur: { palette: ['#FFFFFF', '#F2FAEC'], yOffset: -0.02, baseScale: (r1, r2) => [0.9 + r1 * 0.4, 0.9 + r2 * 0.38, 0.9 + r1 * 0.4] },
      woodAnemone: { palette: ['#FFFFFF', '#FAF6FF'], yOffset: -0.01, baseScale: (r1, r2) => [0.88 + r1 * 0.35, 0.88 + r2 * 0.35, 0.88 + r1 * 0.35] },
      lavenderLupine: { palette: ['#FFFFFF', '#F6F0FF'], yOffset: -0.02, baseScale: (r1, r2) => [0.88 + r1 * 0.35, 0.92 + r2 * 0.4, 0.88 + r1 * 0.35] },
      marshMarigold: { palette: ['#FFFFFF', '#FFFBEB'], yOffset: -0.015, baseScale: (r1, r2) => [0.88 + r1 * 0.35, 0.88 + r2 * 0.35, 0.88 + r1 * 0.35] },
      waterLilies: { palette: ['#FFFFFF', '#F4FBF0'], yOffset: 0.015, floating: true, baseScale: (r1) => [0.85 + r1 * 0.5, 0.85 + r1 * 0.5, 0.85 + r1 * 0.5] },
      horsetail: { palette: ['#FFFFFF', '#F1FAEB'], yOffset: -0.02, baseScale: (r1, r2) => [0.85 + r1 * 0.35, 0.92 + r2 * 0.4, 0.85 + r1 * 0.35] },
      wildCarrotYarrow: { palette: ['#FFFFFF', '#FCFBF2'], yOffset: -0.015, baseScale: (r1, r2) => [0.88 + r1 * 0.35, 0.92 + r2 * 0.38, 0.88 + r1 * 0.35] },
      foxgloveMullein: { palette: ['#FFFFFF', '#FDF3FA'], yOffset: -0.02, baseScale: (r1, r2) => [0.88 + r1 * 0.35, 0.95 + r2 * 0.42, 0.88 + r1 * 0.35] },
      meadowsweetLoosestrife: { palette: ['#FFFFFF', '#FDF8F2'], yOffset: -0.02, baseScale: (r1, r2) => [0.88 + r1 * 0.35, 0.92 + r2 * 0.4, 0.88 + r1 * 0.35] },
      chicoryBurnet: { palette: ['#FFFFFF', '#F2F6FF'], yOffset: -0.015, baseScale: (r1, r2) => [0.88 + r1 * 0.35, 0.9 + r2 * 0.38, 0.88 + r1 * 0.35] },
      brackenFern: { palette: ['#FFFFFF', '#EFF8E8'], yOffset: -0.02, baseScale: (r1, r2) => [0.9 + r1 * 0.4, 0.92 + r2 * 0.4, 0.9 + r1 * 0.4] },
      wildGarlic: { palette: ['#FFFFFF', '#F5FBF0'], yOffset: -0.015, baseScale: (r1, r2) => [0.88 + r1 * 0.35, 0.9 + r2 * 0.35, 0.88 + r1 * 0.35] },
      hazelScrub: { palette: ['#FFFFFF', '#EEF7E6'], yOffset: -0.03, baseScale: (r1, r2) => [0.92 + r1 * 0.4, 0.92 + r2 * 0.4, 0.92 + r1 * 0.4] },
      blackthornBramble: { palette: ['#FFFFFF', '#EFF6E8'], yOffset: -0.03, baseScale: (r1, r2) => [0.92 + r1 * 0.4, 0.92 + r2 * 0.4, 0.92 + r1 * 0.4] },
      arrowheadRush: { palette: ['#FFFFFF', '#EFF8EA'], yOffset: -0.02, baseScale: (r1, r2) => [0.88 + r1 * 0.35, 0.92 + r2 * 0.4, 0.88 + r1 * 0.35] },
      duckweedFrogbit: { palette: ['#FFFFFF', '#EEFBE4'], yOffset: 0.008, floating: true, baseScale: (r1) => [0.85 + r1 * 0.5, 0.85 + r1 * 0.5, 0.85 + r1 * 0.5] },
    };

    for (let i = 0; i < pinnedPlants.length; i++) {
      const p = pinnedPlants[i];
      const key = p.extraKind ?? p.varietyKind;
      if (!key || key === 'normal' || key === 'custom') continue;
      const targetBucket = (buckets as Record<string, InstanceTransform[] | undefined>)[key];
      const spec = pinnedDefaults[key];
      if (!targetBucket || !spec) continue;
      const r1 = hash2(p.x, p.z, p.seed + 1.3);
      const r2 = hash2(p.x, p.z, p.seed + 3.7);
      const ry = hash2(p.x, p.z, p.seed + 7.1) * Math.PI * 2;
      const groundY = sampleTerrainHeight(terrain, p.x, p.z);
      const py = spec.floating
        ? Math.max(groundY + spec.yOffset, waterLevel + spec.yOffset)
        : groundY + spec.yOffset;
      const [sx, sy, sz] = evalSizedScale(spec.baseScale, r1, r2, {
        scale: p.sizeScale,
        variation: p.sizeVariation,
      });
      const col = spec.palette[Math.floor(r1 * spec.palette.length) % spec.palette.length];
      if (key === 'dandelions' && r2 > 0.62) {
        buckets.dandelionPuffs.push({ x: p.x, y: py, z: p.z, sx, sy, sz, ry, col });
      } else {
        targetBucket.push({ x: p.x, y: py, z: p.z, sx, sy, sz, ry, col });
      }
    }
  }

  const group = new THREE.Group();
  group.name = 'GrassEcosystemProps';
  const uTime = asIslandFloatUniformNode(timeUniform);
  const windStr = THREE.MathUtils.clamp(grassCfg.windWaveStrength ?? 1.0, 0.15, 2.2);
  const dummy = new THREE.Object3D();
  const tmpCol = new THREE.Color();

  const makeSwayMat = (
    swayAmp: number,
    swayFreq: number,
    roughness = 0.68,
    refHeight = 0.85,
    translucency = 0.36,
    heroPush = 1.0
  ) => {
    const mat = new MeshStandardNodeMaterial({
      color: '#FFFFFF',
      vertexColors: true,
      roughness,
      metalness: 0.0,
      side: THREE.DoubleSide,
    });
    attachGroundAnchoredSway(mat, uTime, {
      swayAmp,
      swayFreq,
      windStr,
      refHeight,
      heroPush,
    });
    if (translucency > 0.01) {
      attachWeedsJsTranslucency(mat, translucency, refHeight);
    }
    return mat;
  };

  const makeCattailHeadSwayMat = (swayAmp: number, swayFreq: number, refHeight = 1.15) => {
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
      windStr,
      refHeight,
    });
  };

  const addInstanced = (
    name: string,
    geo: THREE.BufferGeometry,
    mat: THREE.Material,
    items: InstanceTransform[],
    colorOverrideFn?: (it: InstanceTransform, idx: number) => string
  ) => {
    if (items.length === 0) {
      geo.dispose();
      mat.dispose();
      return;
    }
    const mesh = new THREE.InstancedMesh(geo, mat, items.length);
    mesh.name = name;
    mesh.castShadow = false;
    mesh.receiveShadow = true;
    for (let i = 0; i < items.length; i++) {
      const it = items[i];
      dummy.position.set(it.x, it.y, it.z);
      dummy.rotation.set(0, it.ry, 0);
      dummy.scale.set(it.sx, it.sy, it.sz);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
      mesh.setColorAt(i, tmpCol.set(colorOverrideFn ? colorOverrideFn(it, i) : it.col));
    }
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    mesh.computeBoundingSphere();
    group.add(mesh);
  };

  const makeSoftPuffHaloMat = (swayAmp: number, freq: number): MeshStandardNodeMaterial => {
    const mat = makeSwayMat(swayAmp, freq, 0.95, 0.48, 0.0, 1.0);
    mat.transparent = true;
    mat.depthWrite = false;
    mat.roughness = 1.0;
    mat.metalness = 0.0;
    mat.side = THREE.FrontSide;
    mat.emissive = new THREE.Color('#FFFBF0');
    mat.emissiveIntensity = 0.22;
    // Soft Fresnel-feathered cotton aura: creamy center, ultra-soft dissolving edge (never a hard vector ball!)
    mat.opacityNode = Fn(() => {
      const ndotv = abs(dot(normalize(normalView), normalize(positionViewDirection)));
      return pow(clamp(ndotv, 0.0, 1.0), float(1.75)).mul(float(0.30));
    })();
    return mat;
  };

  if (buckets.weedy.length > 0) {
    const weedyBuckets: InstanceTransform[][] = [[], [], []];
    buckets.weedy.forEach((it, idx) => weedyBuckets[idx % 3].push(it));
    weedyBuckets.forEach((list, vIdx) => {
      if (list.length === 0) return;
      addInstanced(
        `GrassVarietyWeedy_v${vIdx}`,
        createWeedyWheatClumpGeometry(vIdx),
        makeSwayMat(0.105, 2.0, 0.72, 0.62),
        list
      );
    });
  }
  if (buckets.deadWeed.length > 0) {
    const deadBuckets: InstanceTransform[][] = [[], []];
    buckets.deadWeed.forEach((it, idx) => deadBuckets[idx % 2].push(it));
    deadBuckets.forEach((list, vIdx) => {
      if (list.length === 0) return;
      addInstanced(
        `GrassVarietyDeadWeed_v${vIdx}`,
        createDeadWeedGeometry(vIdx),
        makeSwayMat(0.085, 2.15, 0.88, 0.52),
        list
      );
    });
  }
  if (buckets.indianGrass.length > 0) {
    addInstanced(
      'GrassVarietyIndianPlume',
      createIndianPlumeGeometry(),
      makeSwayMat(0.115, 1.65, 0.72, 1.05),
      buckets.indianGrass
    );
  }
  if (buckets.carex.length > 0) {
    addInstanced(
      'GrassVarietyCarex',
      createCarexSedgeGeometry(),
      makeSwayMat(0.09, 1.85, 0.7, 0.52),
      buckets.carex
    );
  }
  if (buckets.blueFescue.length > 0) {
    const bfBuckets: InstanceTransform[][] = [[], []];
    buckets.blueFescue.forEach((it, idx) => bfBuckets[idx % 2].push(it));
    bfBuckets.forEach((list, vIdx) => {
      if (list.length === 0) return;
      addInstanced(
        `GrassVarietyBlueFescue_v${vIdx}`,
        createWeedsJsBlueFescueGeometry(vIdx as 0 | 1),
        makeSwayMat(0.072, 1.95, 0.68, 0.34, 0.32, 0.88),
        list
      );
    });
  }
  if (buckets.variegatedSedge.length > 0) {
    const vsBuckets: InstanceTransform[][] = [[], []];
    buckets.variegatedSedge.forEach((it, idx) => vsBuckets[idx % 2].push(it));
    vsBuckets.forEach((list, vIdx) => {
      if (list.length === 0) return;
      addInstanced(
        `GrassVarietyVariegatedSedge_v${vIdx}`,
        createWeedsJsVariegatedSedgeGeometry(vIdx as 0 | 1),
        makeSwayMat(0.092, 1.8, 0.64, 0.44, 0.42, 0.96),
        list
      );
    });
  }
  if (buckets.clover.length > 0) {
    addInstanced(
      'GrassVarietyClover',
      createCloverCarpetGeometry(),
      makeSwayMat(0.025, 2.1, 0.66, 0.35),
      buckets.clover
    );
  }
  if (buckets.moss.length > 0) {
    addInstanced(
      'GrassVarietyMoss',
      createSmoothMossClumpGeometry(),
      new THREE.MeshStandardMaterial({
        color: '#FFFFFF',
        vertexColors: true,
        roughness: 0.97,
        metalness: 0.0,
        envMapIntensity: 0.06,
        side: THREE.DoubleSide,
      }),
      buckets.moss
    );
  }
  if (buckets.dandelions.length > 0) {
    addInstanced(
      'GrassVarietyDandelions',
      createDandelionYellowGeometry(),
      makeSwayMat(0.08, 2.05, 0.62, 0.42),
      buckets.dandelions
    );
  }
  if (buckets.dandelionPuffs.length > 0) {
    addInstanced(
      'GrassVarietyDandelionPuffs',
      createDandelionPuffGeometry(),
      makeSwayMat(0.09, 2.15, 0.84, 0.48),
      buckets.dandelionPuffs
    );
    addInstanced(
      'GrassVarietyDandelionPuffHalos',
      createDandelionPuffHaloGeometry(),
      makeSoftPuffHaloMat(0.09, 2.15),
      buckets.dandelionPuffs
    );
  }
  if (buckets.wildflowers.length > 0) {
    const wfBuckets: InstanceTransform[][] = [[], [], []];
    buckets.wildflowers.forEach((it, idx) => wfBuckets[idx % 3].push(it));
    wfBuckets.forEach((list, vIdx) => {
      if (list.length === 0) return;
      addInstanced(
        `GrassExtraWildflowers_v${vIdx}`,
        createWeedsJsMeadowWildflowerGeometry(vIdx as 0 | 1 | 2),
        makeSwayMat(0.082, 2.0, 0.60, 0.42, 0.42, 1.05),
        list
      );
    });
  }
  if (buckets.ferns.length > 0) {
    const fernBuckets: InstanceTransform[][] = [[], []];
    buckets.ferns.forEach((it, idx) => fernBuckets[idx % 2].push(it));
    fernBuckets.forEach((list, vIdx) => {
      if (list.length === 0) return;
      addInstanced(
        `GrassExtraFerns_v${vIdx}`,
        createWeedsJsWoodlandFernGeometry(vIdx as 0 | 1),
        makeSwayMat(0.072, 1.55, 0.66, 0.56, 0.44, 1.05),
        list
      );
    });
  }
  if (buckets.mushrooms.length > 0) {
    // Mix wild woodland mushroom varieties across grass presets (Portobello, Fly Agaric, Morel, Chanterelle)
    const wildVarieties: Array<'portobello' | 'flyAgaric' | 'morel' | 'chanterelle'> = [
      'portobello',
      'flyAgaric',
      'morel',
      'chanterelle',
    ];
    const perVariety: Record<string, typeof buckets.mushrooms> = {
      portobello: [],
      flyAgaric: [],
      morel: [],
      chanterelle: [],
    };
    buckets.mushrooms.forEach((m, idx) => {
      const v = wildVarieties[idx % wildVarieties.length];
      perVariety[v].push(m);
    });
    wildVarieties.forEach((v, vIdx) => {
      const list = perVariety[v];
      if (!list || list.length === 0) return;
      addInstanced(
        `GrassExtraMushrooms_${v}`,
        buildMushroomVarietyGeometry(v, { cluster: true, mutation: 0.42, seed: 301 + vIdx * 137 }),
        new THREE.MeshStandardMaterial({
          color: '#FFFFFF',
          vertexColors: true,
          roughness: 0.72,
          side: THREE.DoubleSide,
        }),
        list
      );
    });
  }
  if (buckets.reeds.length > 0) {
    addInstanced(
      'GrassExtraReeds',
      createTallReedsGeometry(),
      makeSwayMat(0.115, 1.75, 0.7, 1.1),
      buckets.reeds
    );
  }
  if (buckets.cattails.length > 0) {
    const cattailBuckets: InstanceTransform[][] = [[], [], []];
    buckets.cattails.forEach((it, idx) => cattailBuckets[idx % 3].push(it));
    const headTints = ['#FFFFFF', '#F5E8DC', '#E8D9CA', '#FFF6EE', '#DECBB8'];
    cattailBuckets.forEach((list, vIdx) => {
      if (list.length === 0) return;
      const { headGeo, stemLeafGeo } = createOrganicCattailVariantParts(vIdx);
      addInstanced(
        `GrassExtraCattailsStems_v${vIdx}`,
        stemLeafGeo,
        makeSwayMat(0.085, 1.6, 0.78, 1.15),
        list
      );
      addInstanced(
        `GrassExtraCattailsHeads_v${vIdx}`,
        headGeo,
        makeCattailHeadSwayMat(0.085, 1.6, 1.15),
        list,
        (_it, idx) => headTints[(idx + vIdx * 2) % headTints.length]
      );
    });
  }
  if (buckets.rocks.length > 0) {
    addInstanced(
      'GrassExtraRocks',
      createSmoothFieldStoneGeometry(),
      new THREE.MeshStandardMaterial({ color: '#FFFFFF', vertexColors: true, roughness: 0.78 }),
      buckets.rocks
    );
  }
  if (buckets.twigsLeaves.length > 0) {
    addInstanced(
      'GrassExtraTwigsLeaves',
      createTwigsAndLeavesGeometry(),
      new THREE.MeshStandardMaterial({
        color: '#FFFFFF',
        vertexColors: true,
        roughness: 0.88,
        side: THREE.DoubleSide,
      }),
      buckets.twigsLeaves
    );
  }
  if (buckets.berryTufts.length > 0) {
    addInstanced(
      'GrassExtraBerryTufts',
      createBerryTuftGeometry(),
      makeSwayMat(0.058, 1.8, 0.72, 0.38, 0.32, 0.85),
      buckets.berryTufts
    );
  }

  // --- WeedsJS Procedural Flora Batches ---
  if (buckets.wheatGrain.length > 0) {
    const wheatBuckets: InstanceTransform[][] = [[], []];
    buckets.wheatGrain.forEach((it, idx) => wheatBuckets[idx % 2].push(it));
    wheatBuckets.forEach((list, vIdx) => {
      if (list.length === 0) return;
      addInstanced(
        `GrassExtraWeedsWheat_v${vIdx}`,
        createWeedsJsHeritageWheatGeometry(vIdx as 0 | 1),
        makeSwayMat(0.118, 1.85, 0.66, 0.78, 0.44, 1.12),
        list
      );
    });
  }
  if (buckets.butterbur.length > 0) {
    const bbBuckets: InstanceTransform[][] = [[], []];
    buckets.butterbur.forEach((it, idx) => bbBuckets[idx % 2].push(it));
    bbBuckets.forEach((list, vIdx) => {
      if (list.length === 0) return;
      addInstanced(
        `GrassExtraWeedsButterbur_v${vIdx}`,
        createWeedsJsButterburGeometry(vIdx as 0 | 1),
        makeSwayMat(0.056, 1.4, 0.64, 0.46, 0.40, 0.95),
        list
      );
    });
  }
  if (buckets.woodAnemone.length > 0) {
    const anBuckets: InstanceTransform[][] = [[], []];
    buckets.woodAnemone.forEach((it, idx) => anBuckets[idx % 2].push(it));
    anBuckets.forEach((list, vIdx) => {
      if (list.length === 0) return;
      addInstanced(
        `GrassExtraWeedsAnemone_v${vIdx}`,
        createWeedsJsWoodAnemoneGeometry(vIdx as 0 | 1),
        makeSwayMat(0.072, 2.05, 0.58, 0.30, 0.44, 0.95),
        list
      );
    });
  }
  if (buckets.lavenderLupine.length > 0) {
    const lavBuckets: InstanceTransform[][] = [[], []];
    buckets.lavenderLupine.forEach((it, idx) => lavBuckets[idx % 2].push(it));
    lavBuckets.forEach((list, vIdx) => {
      if (list.length === 0) return;
      addInstanced(
        `GrassExtraWeedsLavender_v${vIdx}`,
        createWeedsJsLavenderLupineGeometry(vIdx as 0 | 1),
        makeSwayMat(0.095, 1.85, 0.62, 0.58, 0.40, 1.08),
        list
      );
    });
  }
  if (buckets.marshMarigold.length > 0) {
    const mmBuckets: InstanceTransform[][] = [[], []];
    buckets.marshMarigold.forEach((it, idx) => mmBuckets[idx % 2].push(it));
    mmBuckets.forEach((list, vIdx) => {
      if (list.length === 0) return;
      addInstanced(
        `GrassExtraWeedsMarshMarigold_v${vIdx}`,
        createWeedsJsMarshMarigoldGeometry(vIdx as 0 | 1),
        makeSwayMat(0.068, 1.85, 0.56, 0.34, 0.42, 0.92),
        list
      );
    });
  }
  if (buckets.waterLilies.length > 0) {
    const wlBuckets: InstanceTransform[][] = [[], []];
    buckets.waterLilies.forEach((it, idx) => wlBuckets[idx % 2].push(it));
    wlBuckets.forEach((list, vIdx) => {
      if (list.length === 0) return;
      addInstanced(
        `GrassExtraWeedsWaterLilies_v${vIdx}`,
        createWeedsJsWaterLilyGeometry(vIdx as 0 | 1),
        makeSwayMat(0.022, 1.35, 0.46, 0.24, 0.36, 0.28),
        list
      );
    });
  }
  if (buckets.horsetail.length > 0) {
    const htBuckets: InstanceTransform[][] = [[], []];
    buckets.horsetail.forEach((it, idx) => htBuckets[idx % 2].push(it));
    htBuckets.forEach((list, vIdx) => {
      if (list.length === 0) return;
      addInstanced(
        `GrassExtraWeedsHorsetail_v${vIdx}`,
        createWeedsJsHorsetailGeometry(vIdx as 0 | 1),
        makeSwayMat(0.092, 1.75, 0.68, 0.66, 0.36, 1.05),
        list
      );
    });
  }
  if (buckets.wildCarrotYarrow.length > 0) {
    const wcBuckets: InstanceTransform[][] = [[], []];
    buckets.wildCarrotYarrow.forEach((it, idx) => wcBuckets[idx % 2].push(it));
    wcBuckets.forEach((list, vIdx) => {
      if (list.length === 0) return;
      addInstanced(
        `GrassExtraWeedsYarrow_v${vIdx}`,
        createWeedsJsWildCarrotYarrowGeometry(vIdx as 0 | 1),
        makeSwayMat(0.11, 1.9, 0.6, 0.68, 0.44, 1.08),
        list
      );
    });
  }
  if (buckets.foxgloveMullein.length > 0) {
    const fmBuckets: InstanceTransform[][] = [[], []];
    buckets.foxgloveMullein.forEach((it, idx) => fmBuckets[idx % 2].push(it));
    fmBuckets.forEach((list, vIdx) => {
      if (list.length === 0) return;
      addInstanced(
        `GrassExtraWeedsMullein_v${vIdx}`,
        createWeedsJsFoxgloveMulleinGeometry(vIdx as 0 | 1),
        makeSwayMat(0.085, 1.55, 0.66, 0.85, 0.38, 1.0),
        list
      );
    });
  }
  if (buckets.meadowsweetLoosestrife.length > 0) {
    const mlBuckets: InstanceTransform[][] = [[], []];
    buckets.meadowsweetLoosestrife.forEach((it, idx) => mlBuckets[idx % 2].push(it));
    mlBuckets.forEach((list, vIdx) => {
      if (list.length === 0) return;
      addInstanced(
        `GrassExtraWeedsMeadowsweet_v${vIdx}`,
        createWeedsJsMeadowsweetLoosestrifeGeometry(vIdx as 0 | 1),
        makeSwayMat(0.105, 1.85, 0.62, 0.72, 0.42, 1.05),
        list
      );
    });
  }
  if (buckets.chicoryBurnet.length > 0) {
    const cbBuckets: InstanceTransform[][] = [[], []];
    buckets.chicoryBurnet.forEach((it, idx) => cbBuckets[idx % 2].push(it));
    cbBuckets.forEach((list, vIdx) => {
      if (list.length === 0) return;
      addInstanced(
        `GrassExtraWeedsChicory_v${vIdx}`,
        createWeedsJsChicoryBurnetGeometry(vIdx as 0 | 1),
        makeSwayMat(0.10, 1.95, 0.6, 0.56, 0.42, 1.05),
        list
      );
    });
  }
  if (buckets.brackenFern.length > 0) {
    const bfBuckets: InstanceTransform[][] = [[], []];
    buckets.brackenFern.forEach((it, idx) => bfBuckets[idx % 2].push(it));
    bfBuckets.forEach((list, vIdx) => {
      if (list.length === 0) return;
      addInstanced(
        `GrassExtraWeedsBracken_v${vIdx}`,
        createWeedsJsBrackenFernGeometry(vIdx as 0 | 1),
        makeSwayMat(0.088, 1.65, 0.62, 0.7, 0.45, 0.98),
        list
      );
    });
  }
  if (buckets.wildGarlic.length > 0) {
    const wgBuckets: InstanceTransform[][] = [[], []];
    buckets.wildGarlic.forEach((it, idx) => wgBuckets[idx % 2].push(it));
    wgBuckets.forEach((list, vIdx) => {
      if (list.length === 0) return;
      addInstanced(
        `GrassExtraWeedsWildGarlic_v${vIdx}`,
        createWeedsJsWildGarlicGeometry(vIdx as 0 | 1),
        makeSwayMat(0.068, 2.0, 0.56, 0.34, 0.44, 0.92),
        list
      );
    });
  }
  if (buckets.hazelScrub.length > 0) {
    const hsBuckets: InstanceTransform[][] = [[], []];
    buckets.hazelScrub.forEach((it, idx) => hsBuckets[idx % 2].push(it));
    hsBuckets.forEach((list, vIdx) => {
      if (list.length === 0) return;
      addInstanced(
        `GrassExtraWeedsHazelScrub_v${vIdx}`,
        createWeedsJsHazelScrubGeometry(vIdx as 0 | 1),
        makeSwayMat(0.064, 1.45, 0.68, 0.88, 0.4, 0.62),
        list
      );
    });
  }
  if (buckets.blackthornBramble.length > 0) {
    const bbBuckets: InstanceTransform[][] = [[], []];
    buckets.blackthornBramble.forEach((it, idx) => bbBuckets[idx % 2].push(it));
    bbBuckets.forEach((list, vIdx) => {
      if (list.length === 0) return;
      addInstanced(
        `GrassExtraWeedsBramble_v${vIdx}`,
        createWeedsJsBlackthornBrambleGeometry(vIdx as 0 | 1),
        makeSwayMat(0.058, 1.5, 0.66, 0.72, 0.36, 0.58),
        list
      );
    });
  }
  if (buckets.arrowheadRush.length > 0) {
    const arBuckets: InstanceTransform[][] = [[], []];
    buckets.arrowheadRush.forEach((it, idx) => arBuckets[idx % 2].push(it));
    arBuckets.forEach((list, vIdx) => {
      if (list.length === 0) return;
      addInstanced(
        `GrassExtraWeedsArrowhead_v${vIdx}`,
        createWeedsJsArrowheadRushGeometry(vIdx as 0 | 1),
        makeSwayMat(0.082, 1.8, 0.58, 0.54, 0.4, 0.96),
        list
      );
    });
  }
  if (buckets.duckweedFrogbit.length > 0) {
    const dwBuckets: InstanceTransform[][] = [[], []];
    buckets.duckweedFrogbit.forEach((it, idx) => dwBuckets[idx % 2].push(it));
    dwBuckets.forEach((list, vIdx) => {
      if (list.length === 0) return;
      addInstanced(
        `GrassExtraWeedsDuckweed_v${vIdx}`,
        createWeedsJsDuckweedFrogbitGeometry(vIdx as 0 | 1),
        makeSwayMat(0.018, 1.4, 0.48, 0.22, 0.34, 0.22),
        list
      );
    });
  }

  return group.children.length > 0 ? group : null;
}

/**
 * Attaches WeedsJS-inspired backlit subsurface leaf & petal translucency to a
 * vertex-colored botanical MeshStandardNodeMaterial. Thin upper leaves, petals,
 * fern fronds, and wheat awns glow warmly when sunlight shines behind or across them.
 */
export function attachWeedsJsTranslucency(
  mat: MeshStandardNodeMaterial,
  strength = 0.36,
  refHeight = 0.65
): MeshStandardNodeMaterial {
  const safeStrength = THREE.MathUtils.clamp(strength, 0.0, 0.85);
  const safeRefH = Math.max(0.18, refHeight);

  mat.emissiveNode = Fn(() => {
    const worldPos = modelWorldMatrix.mul(vec4(positionLocal, 1.0)).xyz;
    const viewDir = normalize(cameraPosition.sub(worldPos).add(vec3(0.0001)));
    const sunDir = normalize(sharedFloraLiveUniforms.uSunDir);

    // Dual-lobe botanical transmission: bright backlit chlorophyll glow + soft wrap sheen
    const backDot = clamp(dot(viewDir.negate(), sunDir), 0.0, 1.0);
    const backLobe = pow(backDot, 2.5);
    const wrapLobe = clamp(dot(viewDir.negate(), sunDir).mul(0.5).add(0.5), 0.0, 1.0).mul(0.22);

    const hT = clamp(max(float(0.0), positionGeometry.y).div(float(safeRefH)), 0.0, 1.0);
    const thinTipMask = mix(float(0.22), float(1.0), smoothstep(0.06, 0.78, hT));

    const vCol = attribute('color', 'vec3');
    const warmChlorophyll = vec3(1.14, 1.06, 0.72);
    const sunCol = vec3(
      sharedFloraLiveUniforms.uSunColor.r,
      sharedFloraLiveUniforms.uSunColor.g,
      sharedFloraLiveUniforms.uSunColor.b
    );
    const sunScale = clamp(sharedFloraLiveUniforms.uSunIntensity.mul(0.42), 0.14, 0.95);

    return vCol
      .mul(warmChlorophyll)
      .mul(sunCol)
      .mul(backLobe.mul(0.95).add(wrapLobe))
      .mul(thinTipMask)
      .mul(sunScale)
      .mul(float(safeStrength));
  })();

  return mat;
}

/**
 * Attaches a mathematically ground-locked circular-arc cantilever wind sway + live
 * character (Nigel) parting shader to an InstancedMesh or Mesh NodeMaterial.
 *
 * CRITICAL: In Three.js WebGPU NodeMaterial, `instanceMatrix` is applied to `positionLocal`
 * BEFORE `positionNode` executes! Using `positionGeometry.y` (where root base === 0.0)
 * ensures every plant stays 100% pinned at its ground root regardless of terrain elevation,
 * while its stems, fronds & blossoms bend smoothly with rolling wind waves AND part away
 * whenever Nigel or any character walks through them.
 */
export function attachGroundAnchoredSway(
  mat: MeshStandardNodeMaterial,
  uTime: ReturnType<typeof asIslandFloatUniformNode>,
  opts: {
    swayAmp: number;
    swayFreq: number;
    windStr?: number;
    refHeight?: number;
    heroPush?: number;
  }
): MeshStandardNodeMaterial {
  const windStr = THREE.MathUtils.clamp(opts.windStr ?? 1.0, 0.15, 2.2);
  const refHeight = Math.max(0.18, opts.refHeight ?? 0.85);
  const heroPushAmt = THREE.MathUtils.clamp(opts.heroPush ?? 1.0, 0.0, 1.4);
  const baseTiltRad = THREE.MathUtils.clamp(opts.swayAmp * 2.15 * windStr, 0.035, 0.54);

  mat.positionNode = Fn(() => {
    const worldPos = modelWorldMatrix.mul(vec4(positionLocal, 1.0)).xyz;
    const ry = max(float(0.0), positionGeometry.y);
    const hT = clamp(ry.div(float(refHeight)), 0.0, 1.0);

    const windDir = normalize(vec2(0.84, 0.54));
    const windPerp = vec2(windDir.y.negate(), windDir.x);

    // Couple seamlessly to scene live wind intensity (calm breeze -> storm gusts)
    const liveWindScale = clamp(
      float(0.45).add(sharedFloraLiveUniforms.uWindStrength.mul(0.55)),
      0.35,
      1.85
    );
    const maxTilt = float(baseTiltRad).mul(liveWindScale);

    // Coherent rolling breeze wave synchronized with StylizedGrassSystem
    const waveAlong = dot(vec2(worldPos.x, worldPos.z), windDir)
      .mul(0.095)
      .sub(uTime.mul(1.45));
    const rollingWave = sin(waveAlong).mul(0.5).add(0.5);
    const localPhase = worldPos.x.mul(0.38).add(worldPos.z.mul(0.34)).add(uTime.mul(opts.swayFreq));
    const alongAngle = maxTilt.mul(
      float(0.16).add(rollingWave.mul(0.52)).add(sin(localPhase).mul(0.45))
    );
    const crossAngle = sin(localPhase.mul(0.79)).mul(maxTilt.mul(0.32));

    const bendVec = windDir.mul(alongAngle).add(windPerp.mul(crossAngle)).toVar();

    // Live radial character parting (Nigel / any actor walking through flowers, ferns & wheat!)
    if (heroPushAmt > 0.01) {
      If(sharedFloraLiveUniforms.uHeroActive.greaterThan(0.5), () => {
        const heroPos = sharedFloraLiveUniforms.uHeroPos;
        const fromHero = vec2(worldPos.x.sub(heroPos.x), worldPos.z.sub(heroPos.z));
        const hDist = length(fromHero);
        const vertGap = abs(worldPos.y.sub(heroPos.y));
        If(hDist.lessThan(1.9).and(vertGap.lessThan(2.6)), () => {
          const pushFalloff = float(1.0).sub(smoothstep(0.18, 1.9, hDist));
          const pushDir = select(
            hDist.greaterThan(0.001),
            fromHero.div(max(hDist, 0.001)),
            windDir
          );
          const pushAngle = pushFalloff.mul(float(0.95 * heroPushAmt));
          bendVec.addAssign(pushDir.mul(pushAngle));
        });
      });
    }

    const rawTheta = length(bendVec);
    const theta = min(rawTheta, float(1.05));
    const bendDir = select(
      rawTheta.greaterThan(0.0001),
      bendVec.div(max(rawTheta, 0.0001)),
      windDir
    );

    // Ground-locked circular-arc cantilever bend:
    // At root base (positionGeometry.y <= 0): ry = 0, alpha = 0 -> arcHoriz = 0, dipY = 0!
    // Vertical dip preserves stem arc length while keeping root anchored at terrain height.
    const alpha = theta.mul(hT);
    const a2 = alpha.mul(alpha);
    const a4 = a2.mul(a2);
    const sincA = float(1.0).sub(a2.mul(1.0 / 6.0)).add(a4.mul(1.0 / 120.0));
    const coscA = alpha.mul(
      float(0.5).sub(a2.mul(1.0 / 24.0)).add(a4.mul(1.0 / 720.0))
    );

    const arcHoriz = ry.mul(coscA);
    const dipY = ry.mul(float(1.0).sub(sincA));
    return vec3(
      positionLocal.x.add(bendDir.x.mul(arcHoriz)),
      positionLocal.y.sub(dipY),
      positionLocal.z.add(bendDir.y.mul(arcHoriz))
    );
  })();
  return mat;
}

/**
 * Returns a fresh procedural 3D BufferGeometry (with vertex `color` and `normal`)
 * matching the exact botanical specimen rendered in the 3D world for any
 * GrassVarietyKind or GrassExtraPropKind. Used by the real-time 3D Grass & Preset
 * Studio preview in the right-hand Grass Modify panel.
 */
export function createGrassFloraSpecimenGeometry(
  kind: GrassVarietyKind | GrassExtraPropKind,
  variant = 0
): THREE.BufferGeometry | null {
  const v = Math.abs(Math.floor(variant));
  switch (kind) {
    case 'normal':
      return null;
    case 'weedy':
      return createWeedyWheatClumpGeometry(v % 3);
    case 'deadWeed':
      return createDeadWeedGeometry(v % 2);
    case 'indianGrass':
      return createIndianPlumeGeometry();
    case 'carex':
      return createCarexSedgeGeometry();
    case 'blueFescue':
      return createWeedsJsBlueFescueGeometry((v % 2) as 0 | 1);
    case 'variegatedSedge':
      return createWeedsJsVariegatedSedgeGeometry((v % 2) as 0 | 1);
    case 'clover':
      return createCloverCarpetGeometry();
    case 'moss':
      return createSmoothMossClumpGeometry();
    case 'dandelions':
      return v % 3 === 2 ? createDandelionPuffGeometry() : createDandelionYellowGeometry();
    case 'wildflowers':
      return createWeedsJsMeadowWildflowerGeometry((v % 3) as 0 | 1 | 2);
    case 'ferns':
      return createWeedsJsWoodlandFernGeometry((v % 2) as 0 | 1);
    case 'mushrooms': {
      const mushroomVarieties: Array<'flyAgaric' | 'chanterelle' | 'portobello' | 'morel'> = [
        'flyAgaric',
        'chanterelle',
        'portobello',
        'morel',
      ];
      return buildMushroomVarietyGeometry(mushroomVarieties[v % mushroomVarieties.length], {
        cluster: true,
        mutation: 0.36,
        seed: 301 + (v % 4) * 137,
      });
    }
    case 'reeds':
      return createTallReedsGeometry();
    case 'cattails': {
      const { headGeo, stemLeafGeo } = createOrganicCattailVariantParts(v % 3);
      const a = stemLeafGeo.index ? stemLeafGeo.toNonIndexed() : stemLeafGeo.clone();
      const b = headGeo.index ? headGeo.toNonIndexed() : headGeo.clone();
      stemLeafGeo.dispose();
      headGeo.dispose();
      if (a.getAttribute('uv')) a.deleteAttribute('uv');
      if (b.getAttribute('uv')) b.deleteAttribute('uv');
      const merged = mergeGeometries([a, b], false);
      a.dispose();
      b.dispose();
      return merged;
    }
    case 'rocks':
      return createSmoothFieldStoneGeometry();
    case 'twigsLeaves':
      return createTwigsAndLeavesGeometry();
    case 'berryTufts':
      return createBerryTuftGeometry();
    case 'wheatGrain':
      return createWeedsJsHeritageWheatGeometry((v % 2) as 0 | 1);
    case 'butterbur':
      return createWeedsJsButterburGeometry((v % 2) as 0 | 1);
    case 'woodAnemone':
      return createWeedsJsWoodAnemoneGeometry((v % 2) as 0 | 1);
    case 'lavenderLupine':
      return createWeedsJsLavenderLupineGeometry((v % 2) as 0 | 1);
    case 'marshMarigold':
      return createWeedsJsMarshMarigoldGeometry((v % 2) as 0 | 1);
    case 'waterLilies':
      return createWeedsJsWaterLilyGeometry((v % 2) as 0 | 1);
    case 'horsetail':
      return createWeedsJsHorsetailGeometry((v % 2) as 0 | 1);
    case 'wildCarrotYarrow':
      return createWeedsJsWildCarrotYarrowGeometry((v % 2) as 0 | 1);
    case 'foxgloveMullein':
      return createWeedsJsFoxgloveMulleinGeometry((v % 2) as 0 | 1);
    case 'meadowsweetLoosestrife':
      return createWeedsJsMeadowsweetLoosestrifeGeometry((v % 2) as 0 | 1);
    case 'chicoryBurnet':
      return createWeedsJsChicoryBurnetGeometry((v % 2) as 0 | 1);
    case 'brackenFern':
      return createWeedsJsBrackenFernGeometry((v % 2) as 0 | 1);
    case 'wildGarlic':
      return createWeedsJsWildGarlicGeometry((v % 2) as 0 | 1);
    case 'hazelScrub':
      return createWeedsJsHazelScrubGeometry((v % 2) as 0 | 1);
    case 'blackthornBramble':
      return createWeedsJsBlackthornBrambleGeometry((v % 2) as 0 | 1);
    case 'arrowheadRush':
      return createWeedsJsArrowheadRushGeometry((v % 2) as 0 | 1);
    case 'duckweedFrogbit':
      return createWeedsJsDuckweedFrogbitGeometry((v % 2) as 0 | 1);
    default:
      return null;
  }
}

