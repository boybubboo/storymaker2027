import * as THREE from 'three';
import { MeshStandardNodeMaterial } from 'three/webgpu';
import {
  Fn,
  attribute,
  cameraPosition,
  clamp,
  cos,
  dot,
  float,
  max,
  mix,
  modelWorldMatrix,
  normalize,
  positionGeometry,
  positionLocal,
  pow,
  sin,
  smoothstep,
  vec3,
  vec4,
} from 'three/tsl';
import type { OtherTreeSpeciesId } from '../../types/maker';
import { asIslandFloatUniformNode } from '../island/waterAndMaterials';

interface GeoBuf {
  pos: number[];
  norm: number[];
  col: number[];
}

function makeBuf(): GeoBuf {
  return { pos: [], norm: [], col: [] };
}

function makeRng(seed: number): () => number {
  let s = (seed >>> 0) || 1;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const _cA = new THREE.Color();
const _cB = new THREE.Color();
const _e1 = new THREE.Vector3();
const _e2 = new THREE.Vector3();
const _nTmp = new THREE.Vector3();

function hexRgb(hex: number, mul = 1): [number, number, number] {
  _cA.setHex(hex);
  return [_cA.r * mul, _cA.g * mul, _cA.b * mul];
}

function lerpHex(hexA: number, hexB: number, t: number, mul = 1): [number, number, number] {
  _cA.setHex(hexA);
  _cB.setHex(hexB);
  _cA.lerp(_cB, THREE.MathUtils.clamp(t, 0, 1));
  return [_cA.r * mul, _cA.g * mul, _cA.b * mul];
}

function pushTri(
  b: GeoBuf,
  a: THREE.Vector3,
  bb: THREE.Vector3,
  c: THREE.Vector3,
  ca: [number, number, number],
  cb: [number, number, number],
  cc: [number, number, number]
): void {
  _e1.subVectors(bb, a);
  _e2.subVectors(c, a);
  _nTmp.crossVectors(_e1, _e2);
  const len = _nTmp.length();
  if (len > 1e-6) _nTmp.divideScalar(len);
  else _nTmp.set(0, 1, 0);

  b.pos.push(a.x, a.y, a.z, bb.x, bb.y, bb.z, c.x, c.y, c.z);
  b.norm.push(_nTmp.x, _nTmp.y, _nTmp.z, _nTmp.x, _nTmp.y, _nTmp.z, _nTmp.x, _nTmp.y, _nTmp.z);
  b.col.push(ca[0], ca[1], ca[2], cb[0], cb[1], cb[2], cc[0], cc[1], cc[2]);
}

function pushQuad(
  b: GeoBuf,
  a: THREE.Vector3,
  bb: THREE.Vector3,
  c: THREE.Vector3,
  d: THREE.Vector3,
  ca: [number, number, number],
  cb: [number, number, number],
  cc: [number, number, number],
  cd: [number, number, number]
): void {
  pushTri(b, a, bb, c, ca, cb, cc);
  pushTri(b, a, c, d, ca, cc, cd);
}

/** Tapered multi-segment organic wood limb with optional mottled plate-bark color variation */
function addBranchTube(
  b: GeoBuf,
  pts: THREE.Vector3[],
  radii: number[],
  sides: number,
  colBase: number,
  colTop: number,
  mottleCol?: number,
  rng?: () => number
): void {
  const rings: THREE.Vector3[][] = [];
  const ringCols: [number, number, number][][] = [];
  const upRef = new THREE.Vector3(0, 1, 0);
  const altRef = new THREE.Vector3(1, 0, 0);

  for (let i = 0; i < pts.length; i++) {
    const p = pts[i];
    const r = radii[i];
    const tan = new THREE.Vector3();
    if (i === 0) tan.subVectors(pts[1], pts[0]);
    else if (i === pts.length - 1) tan.subVectors(pts[i], pts[i - 1]);
    else tan.subVectors(pts[i + 1], pts[i - 1]);
    if (tan.lengthSq() < 1e-8) tan.set(0, 1, 0);
    else tan.normalize();

    const ref = Math.abs(tan.dot(upRef)) > 0.92 ? altRef : upRef;
    const right = new THREE.Vector3().crossVectors(tan, ref).normalize();
    const fwd = new THREE.Vector3().crossVectors(right, tan).normalize();

    const t = pts.length > 1 ? i / (pts.length - 1) : 0;
    const ring: THREE.Vector3[] = [];
    const cols: [number, number, number][] = [];

    for (let s = 0; s < sides; s++) {
      const ang = (s / sides) * Math.PI * 2;
      const flute = i === 0 ? 1.0 + Math.sin(ang * 4) * 0.12 : 1.0;
      const cx = Math.cos(ang) * r * flute;
      const cy = Math.sin(ang) * r * flute;
      const vp = p
        .clone()
        .addScaledVector(right, cx)
        .addScaledVector(fwd, cy);
      ring.push(vp);

      let c = lerpHex(colBase, colTop, t, 0.92 + (s % 2) * 0.08);
      if (mottleCol !== undefined && rng && rng() < 0.34) {
        c = lerpHex(colBase, mottleCol, 0.55 + rng() * 0.4, 1.0);
      }
      cols.push(c);
    }
    rings.push(ring);
    ringCols.push(cols);
  }

  for (let i = 0; i < rings.length - 1; i++) {
    const r0 = rings[i];
    const r1 = rings[i + 1];
    const c0 = ringCols[i];
    const c1 = ringCols[i + 1];
    for (let s = 0; s < sides; s++) {
      const sn = (s + 1) % sides;
      pushQuad(b, r0[s], r0[sn], r1[sn], r1[s], c0[s], c0[sn], c1[sn], c1[s]);
    }
  }
}

/** Layered organic storybook foliage puff built from crossed ruffled leaf fans (never boxy spheres!) */
function addLeafCluster(
  b: GeoBuf,
  center: THREE.Vector3,
  rx: number,
  ry: number,
  rz: number,
  darkHex: number,
  midHex: number,
  brightHex: number,
  rng: () => number,
  leafCards = 6
): void {
  for (let i = 0; i < leafCards; i++) {
    const az = (i / leafCards) * Math.PI * 2 + (rng() - 0.5) * 0.55;
    const elev = (rng() - 0.35) * 0.72;
    const ox = (rng() - 0.5) * rx * 0.45;
    const oy = (rng() - 0.3) * ry * 0.45;
    const oz = (rng() - 0.5) * rz * 0.45;

    const dir = new THREE.Vector3(
      Math.cos(az) * Math.cos(elev),
      Math.sin(elev),
      Math.sin(az) * Math.cos(elev)
    ).normalize();
    const side = new THREE.Vector3(-dir.z, 0.15 * (rng() - 0.5), dir.x).normalize();
    const up = new THREE.Vector3().crossVectors(side, dir).normalize();

    const len = rx * (0.72 + rng() * 0.44);
    const wid = rz * (0.42 + rng() * 0.24);
    const base = center.clone().add(new THREE.Vector3(ox, oy, oz));
    const mid = base.clone().addScaledVector(dir, len * 0.52).addScaledVector(up, ry * 0.18);
    const tip = base.clone().addScaledVector(dir, len).addScaledVector(up, -ry * 0.08);
    const pL = mid.clone().addScaledVector(side, -wid);
    const pR = mid.clone().addScaledVector(side, wid);

    const sunT = THREE.MathUtils.clamp((oy / Math.max(0.1, ry) + 0.55) * 0.85, 0, 1);
    const cBase = lerpHex(darkHex, midHex, sunT * 0.55, 0.88);
    const cMid = lerpHex(midHex, brightHex, sunT * 0.65, 1.0);
    const cTip = lerpHex(midHex, brightHex, Math.min(1, sunT + 0.25), 1.08);

    pushTri(b, base, pL, pR, cBase, cMid, cMid);
    pushTri(b, pL, tip, pR, cMid, cTip, cMid);
  }
}

/** Cascading weeping willow frond curtain hanging downward from a bough tip */
function addWillowCurtainStrand(
  b: GeoBuf,
  anchor: THREE.Vector3,
  length: number,
  swayYaw: number,
  rng: () => number
): void {
  const segs = 4;
  const dx = Math.cos(swayYaw);
  const dz = Math.sin(swayYaw);
  const side = new THREE.Vector3(-dz, 0, dx);
  const darkHex = 0x3b6e2c;
  const midHex = 0x6ea83b;
  const tipHex = 0xb8d95a;

  let prevL = anchor.clone().addScaledVector(side, -0.14);
  let prevR = anchor.clone().addScaledVector(side, 0.14);
  let prevCol = hexRgb(darkHex, 0.94);

  for (let i = 1; i <= segs; i++) {
    const t = i / segs;
    const w = 0.16 * (1.0 - t * 0.72) * (0.85 + rng() * 0.3);
    const drift = Math.sin(t * Math.PI * 0.8) * 0.14;
    const cur = new THREE.Vector3(
      anchor.x + dx * drift,
      anchor.y - length * t,
      anchor.z + dz * drift
    );
    const curCol =
      t < 0.55
        ? lerpHex(darkHex, midHex, t / 0.55, 1.0)
        : lerpHex(midHex, tipHex, (t - 0.55) / 0.45, 1.06);

    if (i === segs) {
      pushTri(b, prevL, prevR, cur, prevCol, prevCol, curCol);
    } else {
      const curL = cur.clone().addScaledVector(side, -w);
      const curR = cur.clone().addScaledVector(side, w);
      pushQuad(b, prevL, prevR, curR, curL, prevCol, prevCol, curCol, curCol);
      prevL = curL;
      prevR = curR;
      prevCol = curCol;
    }
  }
}

/** Upright creamy Horse Chestnut blossom "candle" cone sitting atop sunlit boughs */
function addChestnutCandle(b: GeoBuf, base: THREE.Vector3, height: number): void {
  const r = height * 0.24;
  const tip = base.clone().add(new THREE.Vector3(0, height, 0));
  const cBase = hexRgb(0xf2e4d8, 0.96);
  const cTip = hexRgb(0xfffcf5, 1.12);
  for (let i = 0; i < 4; i++) {
    const a0 = (i / 4) * Math.PI * 2;
    const a1 = ((i + 1) / 4) * Math.PI * 2;
    pushTri(
      b,
      base.clone().add(new THREE.Vector3(Math.cos(a0) * r, 0, Math.sin(a0) * r)),
      base.clone().add(new THREE.Vector3(Math.cos(a1) * r, 0, Math.sin(a1) * r)),
      tip,
      cBase,
      cBase,
      cTip
    );
  }
}

function finalizeBuf(b: GeoBuf): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(b.pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(b.norm, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(b.col, 3));
  g.computeBoundingBox();
  g.computeBoundingSphere();
  return g;
}

const _barkMaterialCache = new Map<string, MeshStandardNodeMaterial>();
const _foliageMaterialCache = new Map<string, MeshStandardNodeMaterial>();

function getOtherTreeBarkMaterial(species: OtherTreeSpeciesId): MeshStandardNodeMaterial {
  const cached = _barkMaterialCache.get(species);
  if (cached) return cached;
  const mat = new MeshStandardNodeMaterial({
    color: '#ffffff',
    vertexColors: true,
    roughness: species === 'beech' ? 0.78 : species === 'plane' ? 0.84 : 0.92,
    metalness: 0.0,
    envMapIntensity: 0.25,
  });
  _barkMaterialCache.set(species, mat);
  return mat;
}

function getOtherTreeFoliageMaterial(
  species: OtherTreeSpeciesId,
  timeUniform: { value: number }
): MeshStandardNodeMaterial {
  const isWillow = species === 'willow';
  const key = `${species}`;
  const cached = _foliageMaterialCache.get(key);
  if (cached) return cached;

  const mat = new MeshStandardNodeMaterial({
    color: '#ffffff',
    vertexColors: true,
    roughness: isWillow ? 0.62 : 0.68,
    metalness: 0.0,
    side: THREE.DoubleSide,
    envMapIntensity: 0.32,
  });

  const uTime = asIslandFloatUniformNode(timeUniform);
  const amp = float(isWillow ? 0.16 : 0.085);
  const freq = float(isWillow ? 1.55 : 1.15);

  // Gentle breeze sway: willow fronds ripple gracefully; broadleaf crowns breathe gently
  mat.positionNode = Fn(() => {
    const pos = positionLocal.toVar();
    const worldOrigin = modelWorldMatrix.mul(vec4(0.0, 0.0, 0.0, 1.0)).xyz;
    const phase = worldOrigin.x.mul(0.31).add(worldOrigin.z.mul(0.27)).add(positionGeometry.x.mul(0.45));
    const swayMask = smoothstep(float(1.1), float(4.2), max(float(0.0), positionGeometry.y));
    const gust = sin(uTime.mul(freq).add(phase));
    const crossGust = cos(uTime.mul(freq.mul(0.76)).add(phase.mul(1.25)));
    pos.x.addAssign(gust.mul(amp).mul(swayMask));
    pos.z.addAssign(crossGust.mul(amp.mul(0.65)).mul(swayMask));
    return pos;
  })();

  // WeedsJS backlit canopy chlorophyll glow
  mat.emissiveNode = Fn(() => {
    const worldPos = modelWorldMatrix.mul(vec4(positionLocal, 1.0)).xyz;
    const viewDir = normalize(cameraPosition.sub(worldPos).add(vec3(0.0001)));
    const sunDir = normalize(vec3(0.45, 0.78, 0.42));
    const backDot = clamp(dot(viewDir.negate(), sunDir), 0.0, 1.0);
    const glow = pow(backDot, 2.4).mul(0.28).add(0.04);
    const vCol = attribute('color', 'vec3');
    return vCol.mul(vec3(1.12, 1.06, 0.74)).mul(glow);
  })();

  _foliageMaterialCache.set(key, mat);
  return mat;
}

export interface WeedsJsOtherTreeOptions {
  species: OtherTreeSpeciesId;
  seed: number;
  gnarl?: number;
  timeUniform: { value: number };
}

/**
 * Builds one of the 5 WeedsJS "Other" storybook woodland trees:
 * - `willow`: Weeping Willow with leaning furrowed bole & cascading curtain fronds
 * - `beech`: Woodland Beech with fluted silver-grey bark & layered horizontal boughs
 * - `linden`: Linden / Lime with warm furrowed trunk & tall heart-shaped emerald dome
 * - `horseChestnut`: Horse Chestnut with broad sturdy crown & upright cream blossom candles
 * - `plane`: London Plane with mottled cream-olive plate bark & grand spreading park crown
 */
export function buildWeedsJsOtherTree(opts: WeedsJsOtherTreeOptions): THREE.Group {
  const { species, seed, timeUniform } = opts;
  const gnarl = THREE.MathUtils.clamp(opts.gnarl ?? 0.35, 0, 1);
  const rng = makeRng(seed);
  const bark = makeBuf();
  const leaves = makeBuf();

  const group = new THREE.Group();
  group.name = `WeedsJsOtherTree_${species}`;

  if (species === 'willow') {
    const trunkH = 3.2 + rng() * 0.9;
    const leanX = (rng() - 0.5) * (0.85 + gnarl * 0.9);
    const leanZ = (rng() - 0.5) * (0.85 + gnarl * 0.9);
    const p0 = new THREE.Vector3(0, -0.18, 0);
    const p1 = new THREE.Vector3(leanX * 0.35, trunkH * 0.42, leanZ * 0.35);
    const p2 = new THREE.Vector3(leanX * 0.82, trunkH * 0.78, leanZ * 0.82);
    const pTop = new THREE.Vector3(leanX, trunkH, leanZ);
    addBranchTube(bark, [p0, p1, p2, pTop], [0.46, 0.34, 0.28, 0.23], 7, 0x453b2b, 0x5c503a);

    // 4 gnarled buttress surface roots
    for (let r = 0; r < 4; r++) {
      const ra = (r / 4) * Math.PI * 2 + rng() * 0.6;
      const rEnd = new THREE.Vector3(Math.cos(ra) * 0.92, -0.16, Math.sin(ra) * 0.92);
      const rMid = new THREE.Vector3(Math.cos(ra) * 0.48, 0.22, Math.sin(ra) * 0.48);
      addBranchTube(bark, [new THREE.Vector3(0, 0.38, 0), rMid, rEnd], [0.16, 0.11, 0.05], 5, 0x3b3324, 0x4d432f);
    }

    // 6 wide arching weeping limbs + cascading leaf curtains!
    const boughCount = 6;
    for (let b = 0; b < boughCount; b++) {
      const az = (b / boughCount) * Math.PI * 2 + (rng() - 0.5) * 0.38;
      const reach = 2.4 + rng() * 1.15;
      const rise = 1.6 + rng() * 0.95;
      const dx = Math.cos(az);
      const dz = Math.sin(az);
      const bStart = pTop.clone().add(new THREE.Vector3(dx * 0.1, -0.15, dz * 0.1));
      const bMid = bStart.clone().add(new THREE.Vector3(dx * reach * 0.55, rise, dz * reach * 0.55));
      const bTip = bStart.clone().add(new THREE.Vector3(dx * reach, rise * 0.65, dz * reach));
      addBranchTube(bark, [bStart, bMid, bTip], [0.16, 0.1, 0.045], 5, 0x544834, 0x6b5d42);

      // Crown upper puff
      addLeafCluster(leaves, bMid.clone().add(new THREE.Vector3(0, 0.45, 0)), 1.35, 0.78, 1.15, 0x366428, 0x6ea63a, 0xa8d152, rng, 6);
      addLeafCluster(leaves, bTip.clone().add(new THREE.Vector3(0, 0.2, 0)), 1.15, 0.68, 1.05, 0x3d702c, 0x7cb542, 0xb8dc5c, rng, 5);

      // 6 cascading curtain strands draped from mid-bough out to drooping tip!
      for (let s = 0; s < 6; s++) {
        const frac = 0.42 + (s / 5) * 0.58;
        const anchor = new THREE.Vector3().lerpVectors(bMid, bTip, (frac - 0.42) / 0.58);
        anchor.x += (rng() - 0.5) * 0.65;
        anchor.z += (rng() - 0.5) * 0.65;
        anchor.y += 0.15 + (rng() - 0.5) * 0.25;
        const strandLen = Math.min(anchor.y - 0.35, 2.2 + rng() * 1.45);
        if (strandLen > 0.6) {
          addWillowCurtainStrand(leaves, anchor, strandLen, az + (rng() - 0.5) * 0.8, rng);
        }
      }
    }
    // High dome crown cap
    addLeafCluster(leaves, pTop.clone().add(new THREE.Vector3(0, 1.9, 0)), 1.7, 0.9, 1.5, 0x3a6c2a, 0x75b03e, 0xb4da56, rng, 7);
  } else if (species === 'beech') {
    // Woodland Beech: smooth fluted silver-grey bark + sweeping horizontal emerald tiers
    const trunkH = 5.4 + rng() * 1.1;
    const bendX = (rng() - 0.5) * (0.4 + gnarl * 0.6);
    const bendZ = (rng() - 0.5) * (0.4 + gnarl * 0.6);
    const p0 = new THREE.Vector3(0, -0.18, 0);
    const p1 = new THREE.Vector3(bendX * 0.4, trunkH * 0.38, bendZ * 0.4);
    const p2 = new THREE.Vector3(bendX * 0.85, trunkH * 0.72, bendZ * 0.85);
    const pTop = new THREE.Vector3(bendX, trunkH, bendZ);
    addBranchTube(bark, [p0, p1, p2, pTop], [0.42, 0.32, 0.22, 0.11], 7, 0x707472, 0x919691);

    for (let r = 0; r < 5; r++) {
      const ra = (r / 5) * Math.PI * 2 + rng() * 0.5;
      addBranchTube(
        bark,
        [new THREE.Vector3(0, 0.35, 0), new THREE.Vector3(Math.cos(ra) * 0.55, 0.12, Math.sin(ra) * 0.55), new THREE.Vector3(Math.cos(ra) * 1.0, -0.15, Math.sin(ra) * 1.0)],
        [0.14, 0.09, 0.04],
        5,
        0x666a68,
        0x7f8480
      );
    }

    const tiers = [
      { hFrac: 0.48, count: 5, reach: 2.75, ry: 0.55 },
      { hFrac: 0.70, count: 5, reach: 2.25, ry: 0.52 },
      { hFrac: 0.90, count: 4, reach: 1.55, ry: 0.48 },
    ];
    for (let ti = 0; ti < tiers.length; ti++) {
      const tier = tiers[ti];
      for (let i = 0; i < tier.count; i++) {
        const az = (i / tier.count) * Math.PI * 2 + ti * 0.62 + (rng() - 0.5) * 0.35;
        const dx = Math.cos(az);
        const dz = Math.sin(az);
        const bStart = new THREE.Vector3(bendX * tier.hFrac, trunkH * tier.hFrac, bendZ * tier.hFrac);
        const bMid = bStart.clone().add(new THREE.Vector3(dx * tier.reach * 0.55, 0.35, dz * tier.reach * 0.55));
        const bTip = bStart.clone().add(new THREE.Vector3(dx * tier.reach, 0.22 + rng() * 0.35, dz * tier.reach));
        addBranchTube(bark, [bStart, bMid, bTip], [0.11, 0.07, 0.03], 5, 0x767b78, 0x8e938e);
        addLeafCluster(leaves, bMid.clone().add(new THREE.Vector3(0, 0.25, 0)), 1.35, tier.ry, 1.15, 0x225525, 0x4b8a32, 0x8fc046, rng, 6);
        addLeafCluster(leaves, bTip.clone().add(new THREE.Vector3(0, 0.18, 0)), 1.25, tier.ry, 1.05, 0x275e29, 0x559836, 0x9ecd4d, rng, 6);
      }
    }
    addLeafCluster(leaves, pTop.clone().add(new THREE.Vector3(0, 0.65, 0)), 1.6, 0.85, 1.45, 0x29622a, 0x5ca038, 0xa8d452, rng, 7);
  } else if (species === 'linden') {
    // Linden / Lime: warm furrowed trunk + tall graceful heart-shaped lime-emerald crown
    const trunkH = 5.2 + rng() * 1.1;
    const leanX = (rng() - 0.5) * (0.35 + gnarl * 0.55);
    const leanZ = (rng() - 0.5) * (0.35 + gnarl * 0.55);
    const p0 = new THREE.Vector3(0, -0.18, 0);
    const pMid = new THREE.Vector3(leanX * 0.5, trunkH * 0.5, leanZ * 0.5);
    const pTop = new THREE.Vector3(leanX, trunkH, leanZ);
    addBranchTube(bark, [p0, pMid, pTop], [0.38, 0.26, 0.12], 7, 0x53483c, 0x6f6254);

    const boughCount = 7;
    for (let b = 0; b < boughCount; b++) {
      const az = (b / boughCount) * Math.PI * 2 + (rng() - 0.5) * 0.4;
      const hFrac = 0.44 + (b % 3) * 0.18;
      const reach = (2.35 - (b % 3) * 0.42) * (0.9 + rng() * 0.2);
      const dx = Math.cos(az);
      const dz = Math.sin(az);
      const bStart = new THREE.Vector3(leanX * hFrac, trunkH * hFrac, leanZ * hFrac);
      const bTip = bStart.clone().add(new THREE.Vector3(dx * reach, 1.15 + rng() * 0.45, dz * reach));
      addBranchTube(bark, [bStart, bTip], [0.11, 0.04], 5, 0x5d5144, 0x766858);
      addLeafCluster(leaves, bTip, 1.38, 0.92, 1.25, 0x2c682c, 0x5ea63a, 0xa8d954, rng, 7);
    }
    addLeafCluster(leaves, pTop.clone().add(new THREE.Vector3(0, 1.1, 0)), 1.55, 1.25, 1.45, 0x32702f, 0x68b23e, 0xb5e25c, rng, 8);
  } else if (species === 'horseChestnut') {
    // Horse Chestnut: broad heavy dome crown dotted with upright creamy spring blossom candles!
    const trunkH = 4.6 + rng() * 0.9;
    const leanX = (rng() - 0.5) * (0.45 + gnarl * 0.55);
    const leanZ = (rng() - 0.5) * (0.45 + gnarl * 0.55);
    const p0 = new THREE.Vector3(0, -0.18, 0);
    const pMid = new THREE.Vector3(leanX * 0.5, trunkH * 0.5, leanZ * 0.5);
    const pTop = new THREE.Vector3(leanX, trunkH, leanZ);
    addBranchTube(bark, [p0, pMid, pTop], [0.46, 0.34, 0.18], 7, 0x3e322a, 0x59493d);

    const boughCount = 7;
    for (let b = 0; b < boughCount; b++) {
      const az = (b / boughCount) * Math.PI * 2 + (rng() - 0.5) * 0.35;
      const hFrac = 0.5 + (b % 2) * 0.22;
      const reach = 2.4 + rng() * 0.7;
      const dx = Math.cos(az);
      const dz = Math.sin(az);
      const bStart = new THREE.Vector3(leanX * hFrac, trunkH * hFrac, leanZ * hFrac);
      const bTip = bStart.clone().add(new THREE.Vector3(dx * reach, 0.75 + rng() * 0.45, dz * reach));
      addBranchTube(bark, [bStart, bTip], [0.14, 0.05], 5, 0x493b31, 0x625042);

      addLeafCluster(leaves, bTip, 1.5, 0.92, 1.38, 0x1b4d24, 0x3d7c30, 0x7cb042, rng, 7);
      // 2 upright spring chestnut blossom candles per outer bough!
      for (let c = 0; c < 2; c++) {
        const cp = bTip.clone().add(new THREE.Vector3((rng() - 0.5) * 1.1, 0.55 + rng() * 0.3, (rng() - 0.5) * 1.1));
        addChestnutCandle(leaves, cp, 0.34 + rng() * 0.12);
      }
    }
    addLeafCluster(leaves, pTop.clone().add(new THREE.Vector3(0, 1.25, 0)), 1.9, 1.1, 1.8, 0x1f5527, 0x448834, 0x86ba46, rng, 8);
    addChestnutCandle(leaves, pTop.clone().add(new THREE.Vector3(0.3, 2.0, -0.2)), 0.38);
    addChestnutCandle(leaves, pTop.clone().add(new THREE.Vector3(-0.4, 1.9, 0.35)), 0.36);
  } else {
    // London Plane (`plane`): iconic mottled cream/olive flaking bark + grand wide storybook canopy
    const trunkH = 5.6 + rng() * 1.1;
    const bendX = (rng() - 0.5) * (0.5 + gnarl * 0.65);
    const bendZ = (rng() - 0.5) * (0.5 + gnarl * 0.65);
    const p0 = new THREE.Vector3(0, -0.18, 0);
    const p1 = new THREE.Vector3(bendX * 0.45, trunkH * 0.4, bendZ * 0.45);
    const p2 = new THREE.Vector3(bendX * 0.85, trunkH * 0.74, bendZ * 0.85);
    const pTop = new THREE.Vector3(bendX, trunkH, bendZ);
    addBranchTube(bark, [p0, p1, p2, pTop], [0.48, 0.38, 0.27, 0.15], 7, 0x6f6853, 0x9b9579, 0xd8d2b4, rng);

    const boughCount = 7;
    for (let b = 0; b < boughCount; b++) {
      const az = (b / boughCount) * Math.PI * 2 + (rng() - 0.5) * 0.38;
      const hFrac = 0.52 + (b % 3) * 0.16;
      const reach = 2.75 + rng() * 0.85;
      const dx = Math.cos(az);
      const dz = Math.sin(az);
      const bStart = new THREE.Vector3(bendX * hFrac, trunkH * hFrac, bendZ * hFrac);
      const bMid = bStart.clone().add(new THREE.Vector3(dx * reach * 0.5, 0.55, dz * reach * 0.5));
      const bTip = bStart.clone().add(new THREE.Vector3(dx * reach, 0.9 + rng() * 0.55, dz * reach));
      addBranchTube(bark, [bStart, bMid, bTip], [0.15, 0.1, 0.045], 5, 0x7c755e, 0xa8a384, 0xded9bc, rng);

      addLeafCluster(leaves, bMid.clone().add(new THREE.Vector3(0, 0.35, 0)), 1.55, 0.82, 1.38, 0x30612a, 0x609536, 0xa5c84a, rng, 6);
      addLeafCluster(leaves, bTip.clone().add(new THREE.Vector3(0, 0.22, 0)), 1.5, 0.8, 1.35, 0x35692c, 0x6ba23a, 0xb2d252, rng, 6);
    }
    addLeafCluster(leaves, pTop.clone().add(new THREE.Vector3(0, 1.0, 0)), 1.95, 1.05, 1.85, 0x386d2e, 0x72a83c, 0xb8d854, rng, 8);
  }

  const barkGeo = finalizeBuf(bark);
  const leafGeo = finalizeBuf(leaves);

  const barkMesh = new THREE.Mesh(barkGeo, getOtherTreeBarkMaterial(species));
  barkMesh.name = `WeedsJsOtherTreeBark_${species}`;
  barkMesh.castShadow = true;
  barkMesh.receiveShadow = true;
  barkMesh.userData.paintPart = 'trunk';
  group.add(barkMesh);

  const leafMesh = new THREE.Mesh(leafGeo, getOtherTreeFoliageMaterial(species, timeUniform));
  leafMesh.name = `WeedsJsOtherTreeFoliage_${species}`;
  leafMesh.castShadow = true;
  leafMesh.receiveShadow = true;
  leafMesh.userData.paintPart = 'leaves';
  leafMesh.userData.isWinterDeciduousFoliage = true;
  group.add(leafMesh);

  return group;
}

export function getWeedsJsOtherTreeTriangleCounts(): Record<OtherTreeSpeciesId, { bark: number; foliage: number }> {
  const dummyTime = { value: 0 };
  const speciesList: OtherTreeSpeciesId[] = ['willow', 'beech', 'linden', 'horseChestnut', 'plane'];
  const out = {} as Record<OtherTreeSpeciesId, { bark: number; foliage: number }>;
  for (const sp of speciesList) {
    const g = buildWeedsJsOtherTree({ species: sp, seed: 101, gnarl: 0.4, timeUniform: dummyTime });
    const barkMesh = g.children[0] as THREE.Mesh;
    const leafMesh = g.children[1] as THREE.Mesh;
    out[sp] = {
      bark: Math.round((barkMesh.geometry.getAttribute('position')?.count ?? 0) / 3),
      foliage: Math.round((leafMesh.geometry.getAttribute('position')?.count ?? 0) / 3),
    };
    barkMesh.geometry.dispose();
    leafMesh.geometry.dispose();
  }
  return out;
}
