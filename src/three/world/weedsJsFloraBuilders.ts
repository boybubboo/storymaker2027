import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

/**
 * WeedsJS-inspired Procedural Botanical Geometry Library (LOD-budgeted for GPU Instancing).
 *
 * Adapted from maxliebscher/WeedsJS botanical geometry principles (pleated V-ribbed blades,
 * curved rachis arches, distichous wheat/barley glumes & awns, kidney-folded butterbur parasols,
 * cleft water-lily pads, whorled horsetail joints, and multi-organ woodland & meadow blossoms).
 *
 * Every clump stays within ~65–165 triangles and exports a single non-indexed vertex-colored
 * BufferGeometry rooted strictly at y = 0 so thousands of instanced plants render in one GPU
 * draw call with zero external meshes and silky-smooth performance.
 */

interface MeshBuilder {
  positions: number[];
  normals: number[];
  colors: number[];
}

function createBuilder(): MeshBuilder {
  return { positions: [], normals: [], colors: [] };
}

function makeRng(seed: number): () => number {
  let s = (seed >>> 0) || 1;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function hexToRgb(hex: number, shade = 1.0): [number, number, number] {
  const r = Math.min(1, (((hex >> 16) & 255) / 255) * shade);
  const g = Math.min(1, (((hex >> 8) & 255) / 255) * shade);
  const b = Math.min(1, ((hex & 255) / 255) * shade);
  return [r, g, b];
}

function lerpColorHex(hexA: number, hexB: number, t: number, shade = 1.0): [number, number, number] {
  const k = Math.max(0, Math.min(1, t));
  const ar = ((hexA >> 16) & 255) / 255;
  const ag = ((hexA >> 8) & 255) / 255;
  const ab = (hexA & 255) / 255;
  const br = ((hexB >> 16) & 255) / 255;
  const bg = ((hexB >> 8) & 255) / 255;
  const bb = (hexB & 255) / 255;
  return [
    Math.min(1, (ar + (br - ar) * k) * shade),
    Math.min(1, (ag + (bg - ag) * k) * shade),
    Math.min(1, (ab + (bb - ab) * k) * shade),
  ];
}

const _e1 = new THREE.Vector3();
const _e2 = new THREE.Vector3();
const _fn = new THREE.Vector3();

function pushTri(
  b: MeshBuilder,
  p0: THREE.Vector3,
  p1: THREE.Vector3,
  p2: THREE.Vector3,
  c0: [number, number, number],
  c1: [number, number, number],
  c2: [number, number, number],
  nOverride?: THREE.Vector3
): void {
  let nx: number;
  let ny: number;
  let nz: number;
  if (nOverride) {
    nx = nOverride.x;
    ny = nOverride.y;
    nz = nOverride.z;
  } else {
    _e1.subVectors(p1, p0);
    _e2.subVectors(p2, p0);
    _fn.crossVectors(_e1, _e2);
    const len = _fn.length();
    if (len > 1e-7) {
      nx = _fn.x / len;
      ny = _fn.y / len;
      nz = _fn.z / len;
    } else {
      nx = 0;
      ny = 1;
      nz = 0;
    }
  }
  b.positions.push(p0.x, p0.y, p0.z, p1.x, p1.y, p1.z, p2.x, p2.y, p2.z);
  b.normals.push(nx, ny, nz, nx, ny, nz, nx, ny, nz);
  b.colors.push(c0[0], c0[1], c0[2], c1[0], c1[1], c1[2], c2[0], c2[1], c2[2]);
}

function pushQuad(
  b: MeshBuilder,
  p00: THREE.Vector3,
  p10: THREE.Vector3,
  p11: THREE.Vector3,
  p01: THREE.Vector3,
  c00: [number, number, number],
  c10: [number, number, number],
  c11: [number, number, number],
  c01: [number, number, number],
  nOverride?: THREE.Vector3
): void {
  pushTri(b, p00, p10, p11, c00, c10, c11, nOverride);
  pushTri(b, p00, p11, p01, c00, c11, c01, nOverride);
}

function finalizeBuilder(b: MeshBuilder): THREE.BufferGeometry {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(b.positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(b.normals, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(b.colors, 3));
  geo.computeBoundingSphere();
  return geo;
}

/**
 * Adds a lightweight 3-sided tapered curved stalk along control points.
 * Uses only 6 triangles per segment for super-clean silhouette at minimal cost.
 */
function addCurvedStalk(
  b: MeshBuilder,
  points: THREE.Vector3[],
  radii: number[],
  baseHex: number,
  tipHex: number
): void {
  const up = new THREE.Vector3(0, 1, 0);
  const alt = new THREE.Vector3(1, 0, 0);
  const rings: THREE.Vector3[][] = [];
  const cols: [number, number, number][] = [];

  for (let i = 0; i < points.length; i++) {
    const p = points[i];
    const r = radii[i] ?? radii[radii.length - 1];
    const t = points.length > 1 ? i / (points.length - 1) : 0;
    const tang = new THREE.Vector3();
    if (i === 0) tang.subVectors(points[1], p).normalize();
    else if (i === points.length - 1) tang.subVectors(p, points[i - 1]).normalize();
    else tang.subVectors(points[i + 1], points[i - 1]).normalize();

    const ref = Math.abs(tang.dot(up)) > 0.92 ? alt : up;
    const sideA = new THREE.Vector3().crossVectors(tang, ref).normalize();
    const sideB = new THREE.Vector3().crossVectors(tang, sideA).normalize();

    const ring: THREE.Vector3[] = [];
    for (let k = 0; k < 3; k++) {
      const ang = (k / 3) * Math.PI * 2;
      ring.push(
        p
          .clone()
          .addScaledVector(sideA, Math.cos(ang) * r)
          .addScaledVector(sideB, Math.sin(ang) * r)
      );
    }
    rings.push(ring);
    cols.push(lerpColorHex(baseHex, tipHex, t, 0.92 + 0.14 * t));
  }

  for (let i = 0; i < rings.length - 1; i++) {
    const r0 = rings[i];
    const r1 = rings[i + 1];
    for (let k = 0; k < 3; k++) {
      const kn = (k + 1) % 3;
      pushQuad(b, r0[k], r0[kn], r1[kn], r1[k], cols[i], cols[i], cols[i + 1], cols[i + 1]);
    }
  }
}

/**
 * Adds a WeedsJS-style V-folded arched leaf blade (with raised midrib fold for specular catch).
 */
function addArchedBlade(
  b: MeshBuilder,
  origin: THREE.Vector3,
  azimuth: number,
  length: number,
  rise: number,
  droop: number,
  maxWidth: number,
  baseHex: number,
  tipHex: number,
  segments = 3,
  foldDepth = 0.008
): void {
  const dir = new THREE.Vector3(Math.cos(azimuth), 0, Math.sin(azimuth));
  const side = new THREE.Vector3(-dir.z, 0, dir.x);
  const rows: { l: THREE.Vector3; m: THREE.Vector3; r: THREE.Vector3; c: [number, number, number]; cm: [number, number, number] }[] = [];

  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    const reach = length * t;
    const y = rise * t - droop * t * t;
    // Smooth lanceolate width taper (widest around t = 0.28, sharp tip at t = 1)
    const wProfile = Math.sin(Math.pow(t, 0.72) * Math.PI) * (1 - 0.18 * t);
    const halfW = maxWidth * 0.5 * Math.max(0.0, wProfile);
    const center = origin
      .clone()
      .addScaledVector(dir, reach)
      .add(new THREE.Vector3(0, y, 0));

    const fold = foldDepth * wProfile;
    const lPt = center.clone().addScaledVector(side, -halfW).add(new THREE.Vector3(0, fold, 0));
    const rPt = center.clone().addScaledVector(side, halfW).add(new THREE.Vector3(0, fold, 0));
    const mPt = center.clone();

    const edgeCol = lerpColorHex(baseHex, tipHex, t, 0.94 + 0.14 * t);
    const midCol = lerpColorHex(baseHex, tipHex, Math.min(1, t * 1.12), 1.05 + 0.08 * t);
    rows.push({ l: lPt, m: mPt, r: rPt, c: edgeCol, cm: midCol });
  }

  for (let i = 0; i < segments; i++) {
    const a = rows[i];
    const nxt = rows[i + 1];
    if (i === segments - 1) {
      pushTri(b, a.l, a.m, nxt.m, a.c, a.cm, nxt.cm);
      pushTri(b, a.m, a.r, nxt.m, a.cm, a.c, nxt.cm);
    } else {
      pushQuad(b, a.l, a.m, nxt.m, nxt.l, a.c, a.cm, nxt.cm, nxt.c);
      pushQuad(b, a.m, a.r, nxt.r, nxt.m, a.cm, a.c, nxt.c, nxt.cm);
    }
  }
}

/**
 * Adds a star/cupped blossom head oriented along `upNormal`.
 */
function addFlowerBlossom(
  b: MeshBuilder,
  center: THREE.Vector3,
  upNormal: THREE.Vector3,
  petalCount: number,
  petalLen: number,
  petalWidth: number,
  cupLift: number,
  petalBaseHex: number,
  petalTipHex: number,
  discHex: number,
  discRadius: number
): void {
  const n = upNormal.clone().normalize();
  const ref = Math.abs(n.y) > 0.9 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0);
  const tA = new THREE.Vector3().crossVectors(n, ref).normalize();
  const tB = new THREE.Vector3().crossVectors(n, tA).normalize();

  // Warm domed pollen center (4-sided pyramid cap)
  const apex = center.clone().addScaledVector(n, discRadius * 0.52);
  const cDiscCenter = hexToRgb(discHex, 1.15);
  const cDiscRim = hexToRgb(discHex, 0.82);
  const dPts: THREE.Vector3[] = [];
  for (let k = 0; k < 4; k++) {
    const ang = (k / 4) * Math.PI * 2;
    dPts.push(
      center
        .clone()
        .addScaledVector(tA, Math.cos(ang) * discRadius)
        .addScaledVector(tB, Math.sin(ang) * discRadius)
    );
  }
  for (let k = 0; k < 4; k++) {
    pushTri(b, dPts[k], dPts[(k + 1) % 4], apex, cDiscRim, cDiscRim, cDiscCenter, n);
  }

  // Cupped diamond petals
  const cBase = hexToRgb(petalBaseHex, 0.92);
  const cTip = hexToRgb(petalTipHex, 1.08);
  for (let i = 0; i < petalCount; i++) {
    const ang = (i / petalCount) * Math.PI * 2 + 0.17;
    const radial = tA.clone().multiplyScalar(Math.cos(ang)).addScaledVector(tB, Math.sin(ang));
    const perp = tA.clone().multiplyScalar(-Math.sin(ang)).addScaledVector(tB, Math.cos(ang));

    const pRoot = center.clone().addScaledVector(radial, discRadius * 0.62);
    const pMidL = center
      .clone()
      .addScaledVector(radial, discRadius * 0.5 + petalLen * 0.56)
      .addScaledVector(perp, -petalWidth * 0.5)
      .addScaledVector(n, cupLift * 0.55);
    const pMidR = center
      .clone()
      .addScaledVector(radial, discRadius * 0.5 + petalLen * 0.56)
      .addScaledVector(perp, petalWidth * 0.5)
      .addScaledVector(n, cupLift * 0.55);
    const pTip = center
      .clone()
      .addScaledVector(radial, discRadius * 0.5 + petalLen)
      .addScaledVector(n, cupLift);

    pushTri(b, pRoot, pMidL, pTip, cBase, cTip, cTip);
    pushTri(b, pRoot, pTip, pMidR, cBase, cTip, cTip);
  }
}

/**
 * 1. WeedsJS Heritage Golden Wheat & Barley Clump (`heritage-grains.js`)
 * Arching golden culms, pleated green-gold flag leaves, plump braided distichous
 * grain spikes, and fine sun-catching golden awns (beards).
 * Budget: ~135 triangles per lush 4-stalk sheaf.
 */
export function createWeedsJsHeritageWheatGeometry(variant: 0 | 1 = 0): THREE.BufferGeometry {
  const b = createBuilder();
  const rng = makeRng(variant === 0 ? 4109 : 8821);
  const stalkCount = variant === 0 ? 4 : 3;

  const stemBase = variant === 0 ? 0x6b8f3c : 0x7c9844;
  const stemTop = variant === 0 ? 0xd2a44e : 0xdcb05c;
  const leafBase = 0x568436;
  const leafTip = 0xbec458;
  const hullDark = variant === 0 ? 0xc88d3a : 0xd69f48;
  const hullBright = variant === 0 ? 0xf6cf74 : 0xffe092;
  const awnCol = hexToRgb(0xffe8a8, 1.08);

  for (let s = 0; s < stalkCount; s++) {
    const az = (s / stalkCount) * Math.PI * 2 + (rng() - 0.5) * 0.65;
    const ox = Math.cos(az) * (0.025 + rng() * 0.045);
    const oz = Math.sin(az) * (0.025 + rng() * 0.045);
    const height = (variant === 0 ? 0.66 : 0.78) * (0.86 + rng() * 0.28);
    const lean = 0.09 + rng() * 0.14;
    const dirX = Math.cos(az);
    const dirZ = Math.sin(az);

    const p0 = new THREE.Vector3(ox, 0, oz);
    const p1 = new THREE.Vector3(ox + dirX * lean * 0.34, height * 0.54, oz + dirZ * lean * 0.34);
    const p2 = new THREE.Vector3(ox + dirX * lean, height, oz + dirZ * lean);
    addCurvedStalk(b, [p0, p1, p2], [0.008, 0.006, 0.0045], stemBase, stemTop);

    // 1–2 graceful arched flag leaves per culm
    const leafOrigin = p0.clone().lerp(p1, 0.55 + rng() * 0.35);
    addArchedBlade(
      b,
      leafOrigin,
      az + (rng() - 0.5) * 2.1,
      0.24 + rng() * 0.09,
      0.13 + rng() * 0.05,
      0.14,
      0.032,
      leafBase,
      leafTip,
      2,
      0.006
    );

    // Braided distichous grain ear (head) arching over gracefully
    const earLen = 0.16 + rng() * 0.06;
    const earDroop = 0.045 + rng() * 0.045;
    const rows = 5;
    const earDir = new THREE.Vector3(dirX, 0, dirZ);
    const earSide = new THREE.Vector3(-dirZ, 0, dirX);

    let prevCenter = p2.clone();
    for (let k = 0; k < rows; k++) {
      const t0 = k / rows;
      const t1 = (k + 1) / rows;
      const nextCenter = p2
        .clone()
        .addScaledVector(earDir, earLen * (0.45 * t1 + 0.55 * t1 * t1))
        .add(new THREE.Vector3(0, earLen * (0.78 * t1 - 0.45 * t1 * t1) - earDroop * t1 * t1, 0));

      const sideSign = k % 2 === 0 ? 1 : -1;
      const plump = Math.sin(Math.pow(t0 * 0.85 + 0.12, 0.8) * Math.PI);
      const glumeW = (0.017 + 0.012 * plump);
      const glumeD = (0.014 + 0.008 * plump);

      const mid = prevCenter.clone().lerp(nextCenter, 0.55);
      const shoulder = mid
        .clone()
        .addScaledVector(earSide, sideSign * glumeW)
        .addScaledVector(earDir, glumeD * 0.45);
      const back = mid
        .clone()
        .addScaledVector(earSide, -sideSign * glumeW * 0.65)
        .addScaledVector(earDir, -glumeD * 0.3);
      const tip = nextCenter.clone().addScaledVector(earSide, sideSign * glumeW * 0.35);

      const c0 = lerpColorHex(hullDark, hullBright, t0, 0.88);
      const c1 = lerpColorHex(hullDark, hullBright, t1, 1.08);
      pushTri(b, prevCenter, shoulder, tip, c0, c1, c1);
      pushTri(b, prevCenter, tip, back, c0, c1, c0);

      // Sunlit slender wheat/barley awns (beards) fanning from upper rows
      if (k >= 1 && k <= rows - 1) {
        const awnLen = (variant === 1 ? 0.11 : 0.065) * (0.85 + rng() * 0.3);
        const awnTip = tip
          .clone()
          .addScaledVector(earDir, awnLen * 0.62)
          .addScaledVector(earSide, sideSign * awnLen * 0.22)
          .add(new THREE.Vector3(0, awnLen * 0.72, 0));
        const awnBase2 = tip.clone().addScaledVector(earSide, sideSign * 0.0035);
        pushTri(b, tip, awnBase2, awnTip, c1, c1, awnCol);
      }

      prevCenter = nextCenter;
    }
  }

  return finalizeBuilder(b);
}

/**
 * 2. WeedsJS Woodland / Ostrich Fern Rosette (`ferns.js`)
 * Vase-shaped crown of arching fronds with V-pleated lance-shaped pinnae pairs
 * that taper gracefully to sunlit chartreuse tips.
 * Budget: ~144 triangles per lush fern rosette.
 */
export function createWeedsJsWoodlandFernGeometry(variant: 0 | 1 = 0): THREE.BufferGeometry {
  const b = createBuilder();
  const rng = makeRng(variant === 0 ? 5503 : 7193);
  const frondCount = variant === 0 ? 7 : 6;

  const rootGreen = variant === 0 ? 0x245526 : 0x2d6229;
  const midGreen = variant === 0 ? 0x438a33 : 0x569c39;
  const tipGreen = variant === 0 ? 0x86c446 : 0xa0d650;

  for (let f = 0; f < frondCount; f++) {
    const inner = f >= frondCount - 2;
    const az = (f / frondCount) * Math.PI * 2 + (rng() - 0.5) * 0.34;
    const len = (inner ? 0.38 : 0.56) * (0.86 + rng() * 0.26);
    const rise = (inner ? 0.44 : 0.36) * (0.88 + rng() * 0.22);
    const droop = inner ? 0.14 : 0.28;
    const maxSpan = (inner ? 0.13 : 0.19) * (0.9 + rng() * 0.2);

    const dir = new THREE.Vector3(Math.cos(az), 0, Math.sin(az));
    const side = new THREE.Vector3(-dir.z, 0, dir.x);

    const spineAt = (t: number) =>
      new THREE.Vector3(
        dir.x * len * t,
        Math.max(0.01, rise * Math.sin(t * Math.PI * 0.62) - droop * t * t * t),
        dir.z * len * t
      );

    // 5 stepped pleated pinnae pairs + pointed frond apex = 22 tris per frond!
    const pairs = 5;
    for (let k = 0; k < pairs; k++) {
      const t0 = 0.14 + (k / pairs) * 0.72;
      const t1 = Math.min(0.95, t0 + 0.145);
      const tMid = (t0 + t1) * 0.5;
      const envelope = Math.sin(Math.pow(tMid, 0.75) * Math.PI);
      const span = maxSpan * (0.28 + 0.72 * envelope);
      const vLift = span * 0.24;

      const pA = spineAt(t0);
      const pB = spineAt(t1);
      const forwardBias = dir.clone().multiplyScalar(0.032 * envelope);

      const leftTip = pA
        .clone()
        .lerp(pB, 0.62)
        .addScaledVector(side, -span)
        .add(forwardBias)
        .add(new THREE.Vector3(0, vLift, 0));
      const rightTip = pA
        .clone()
        .lerp(pB, 0.62)
        .addScaledVector(side, span)
        .add(forwardBias)
        .add(new THREE.Vector3(0, vLift, 0));

      const cSpine = lerpColorHex(rootGreen, midGreen, tMid, 0.86);
      const cLeaf = lerpColorHex(midGreen, tipGreen, Math.min(1, tMid * 1.08), 1.06);
      // Left & right V-banked pinnae triangles
      pushTri(b, pA, pB, leftTip, cSpine, cSpine, cLeaf);
      pushTri(b, pA, rightTip, pB, cSpine, cLeaf, cSpine);
    }

    // Frond crown tip
    const pPre = spineAt(0.84);
    const pTip = spineAt(1.0);
    const cPre = lerpColorHex(midGreen, tipGreen, 0.85, 0.98);
    const cTip = hexToRgb(tipGreen, 1.12);
    pushTri(
      b,
      pPre.clone().addScaledVector(side, -0.028),
      pPre.clone().addScaledVector(side, 0.028),
      pTip,
      cPre,
      cPre,
      cTip
    );
  }

  return finalizeBuilder(b);
}

/**
 * 3. WeedsJS Broad Butterbur Parasol Leaves (`butterbur.js`)
 * Iconic shady woodland glade & creek-bank broad kidney-shaped cupped leaves with
 * radial vein folds and leaning fleshy petioles.
 * Budget: ~128 triangles per 4-leaf parasol clump.
 */
export function createWeedsJsButterburGeometry(variant: 0 | 1 = 0): THREE.BufferGeometry {
  const b = createBuilder();
  const rng = makeRng(variant === 0 ? 6311 : 9403);
  const leafCount = 4;
  const stemHex = 0x86904c;
  const leafDark = variant === 0 ? 0x336532 : 0x3c7236;
  const leafBright = variant === 0 ? 0x79a944 : 0x8db84e;

  for (let i = 0; i < leafCount; i++) {
    const az = (i / leafCount) * Math.PI * 2 + (rng() - 0.5) * 0.55;
    const height = [0.44, 0.34, 0.27, 0.21][i] * (0.9 + rng() * 0.2);
    const reach = [0.16, 0.23, 0.26, 0.14][i] * (0.9 + rng() * 0.22);
    const radius = [0.22, 0.18, 0.16, 0.12][i] * (0.9 + rng() * 0.18);
    const cup = i === 3 ? 0.28 : 0.14 + rng() * 0.08;

    const d = new THREE.Vector3(Math.cos(az), 0, Math.sin(az));
    const side = new THREE.Vector3(-d.z, 0, d.x);

    const p0 = new THREE.Vector3(d.x * 0.03, 0, d.z * 0.03);
    const p1 = new THREE.Vector3(d.x * reach * 0.58, height * 0.56, d.z * reach * 0.58);
    const pTop = new THREE.Vector3(d.x * reach, height, d.z * reach);
    addCurvedStalk(b, [p0, p1, pTop], [0.014, 0.011, 0.008], 0x5c6838, stemHex);

    // Kidney-shaped folded parasol fan (10 radial sectors with open basal sinus notch)
    const sectors = 10;
    const leanTilt = 0.22 + (rng() - 0.5) * 0.2;
    const up = new THREE.Vector3(-d.x * leanTilt, 1, -d.z * leanTilt).normalize();
    const fwd = new THREE.Vector3().crossVectors(up, side).normalize();
    const cJoint = lerpColorHex(leafDark, leafBright, 0.22, 0.85);

    const ringPts: THREE.Vector3[] = [];
    const ringCols: [number, number, number][] = [];
    for (let s = 0; s <= sectors; s++) {
      const u = (s / sectors) * 2 - 1; // -1 .. 1
      const phi = u * 2.72; // open kidney sinus notch at back
      const x = Math.cos(phi);
      const y = Math.sin(phi);
      const ribWave = Math.cos(Math.PI * 5 * u);
      const notch = 1 - 0.28 * Math.pow(Math.max(0, (Math.abs(u) - 0.65) * 2.8), 2);
      const r = radius * notch * (0.92 + 0.14 * x + 0.05 * ribWave);
      const hOff = r * (cup + 0.08 * ribWave - 0.18 * (x * 0.5 + 0.5));
      const pt = pTop
        .clone()
        .addScaledVector(fwd, x * r)
        .addScaledVector(side, y * r * 1.08)
        .addScaledVector(up, hOff);
      ringPts.push(pt);
      ringCols.push(lerpColorHex(leafDark, leafBright, 0.58 + 0.28 * (ribWave * 0.5 + 0.5), 0.96 + 0.12 * ribWave));
    }

    for (let s = 0; s < sectors; s++) {
      pushTri(b, pTop, ringPts[s], ringPts[s + 1], cJoint, ringCols[s], ringCols[s + 1]);
    }
  }

  return finalizeBuilder(b);
}

/**
 * 4. WeedsJS Spring Wood Anemone & Wild Garlic Cluster (`spring-woodland.js`)
 * Delicate star-like cream/blush-white woodland blossoms rising over lobed emerald leaves.
 * Budget: ~118 triangles per cluster.
 */
export function createWeedsJsWoodAnemoneGeometry(variant: 0 | 1 = 0): THREE.BufferGeometry {
  const b = createBuilder();
  const rng = makeRng(variant === 0 ? 3187 : 7753);

  // 5 low emerald woodland leaves
  for (let i = 0; i < 5; i++) {
    const az = (i / 5) * Math.PI * 2 + (rng() - 0.5) * 0.5;
    addArchedBlade(
      b,
      new THREE.Vector3(Math.cos(az) * 0.02, 0.01, Math.sin(az) * 0.02),
      az,
      0.16 + rng() * 0.06,
      0.08 + rng() * 0.03,
      0.06,
      0.055,
      0x275b2d,
      0x5fa242,
      2,
      0.008
    );
  }

  // 3 delicate nodding star blossoms
  const flowerCount = 3;
  const petalBase = variant === 0 ? 0xf7eef2 : 0xf4f8eb;
  const petalTip = variant === 0 ? 0xffffff : 0xfff8f2;
  for (let f = 0; f < flowerCount; f++) {
    const az = (f / flowerCount) * Math.PI * 2 + rng() * 0.8;
    const h = 0.19 + rng() * 0.08;
    const reach = 0.05 + rng() * 0.05;
    const p0 = new THREE.Vector3(Math.cos(az) * 0.02, 0, Math.sin(az) * 0.02);
    const p1 = new THREE.Vector3(Math.cos(az) * reach, h, Math.sin(az) * reach);
    addCurvedStalk(b, [p0, p1], [0.0045, 0.003], 0x3b6c31, 0x6ca248);
    const tilt = new THREE.Vector3(Math.cos(az) * 0.35, 1.0, Math.sin(az) * 0.35).normalize();
    addFlowerBlossom(b, p1, tilt, 6, 0.052 + rng() * 0.012, 0.030, 0.014, petalBase, petalTip, 0xf8d242, 0.013);
  }

  return finalizeBuilder(b);
}

/**
 * 5. WeedsJS Lavender / Woodland Bluebell & Lupine Spires (`meadow-flowers.js`)
 * Tall, airy violet-lavender & sapphire-indigo flower spires above silvery-green tufts.
 * Budget: ~132 triangles per 3-spire clump.
 */
export function createWeedsJsLavenderLupineGeometry(variant: 0 | 1 = 0): THREE.BufferGeometry {
  const b = createBuilder();
  const rng = makeRng(variant === 0 ? 2267 : 8017);

  // Basal leafy rosette
  for (let i = 0; i < 5; i++) {
    const az = (i / 5) * Math.PI * 2 + rng() * 0.4;
    addArchedBlade(
      b,
      new THREE.Vector3(0, 0.005, 0),
      az,
      0.19 + rng() * 0.06,
      0.12 + rng() * 0.04,
      0.08,
      0.032,
      variant === 0 ? 0x3c6949 : 0x336339,
      variant === 0 ? 0x7aa47c : 0x6ea952,
      2,
      0.006
    );
  }

  // 3 tiered flower spires
  const flowerDark = variant === 0 ? 0x5c3e9e : 0x3e54b5;
  const flowerBright = variant === 0 ? 0xb48cf6 : 0x86a8ff;
  const budTip = variant === 0 ? 0xd9c2ff : 0xbed4ff;

  for (let s = 0; s < 3; s++) {
    const az = (s / 3) * Math.PI * 2 + rng() * 0.7;
    const h = (0.44 + rng() * 0.16) * (s === 0 ? 1.12 : 0.92);
    const lean = 0.05 + rng() * 0.06;
    const dx = Math.cos(az);
    const dz = Math.sin(az);
    const p0 = new THREE.Vector3(dx * 0.02, 0, dz * 0.02);
    const pMid = new THREE.Vector3(dx * lean * 0.5, h * 0.55, dz * lean * 0.5);
    const pTop = new THREE.Vector3(dx * lean, h, dz * lean);
    addCurvedStalk(b, [p0, pMid, pTop], [0.007, 0.005, 0.003], 0x3e6f40, 0x699555);

    // 4 whorled blossom tiers along the upper 45% of each spire
    for (let tier = 0; tier < 4; tier++) {
      const t = tier / 3;
      const center = pMid.clone().lerp(pTop, 0.1 + t * 0.88);
      const rad = (0.044 - t * 0.024);
      const hSpan = 0.048 - t * 0.012;
      const cLow = lerpColorHex(flowerDark, flowerBright, t * 0.75, 0.92);
      const cHi = lerpColorHex(flowerBright, budTip, t, 1.08);
      const count = tier < 3 ? 3 : 2;
      for (let k = 0; k < count; k++) {
        const a = az + tier * 1.1 + (k / count) * Math.PI * 2;
        const bx = Math.cos(a) * rad;
        const bz = Math.sin(a) * rad;
        const pL = center.clone().add(new THREE.Vector3(bx - bz * 0.45, -hSpan * 0.35, bz + bx * 0.45));
        const pR = center.clone().add(new THREE.Vector3(bx + bz * 0.45, -hSpan * 0.35, bz - bx * 0.45));
        const pU = center.clone().add(new THREE.Vector3(bx * 0.35, hSpan * 0.75, bz * 0.35));
        pushTri(b, pL, pR, pU, cLow, cLow, cHi);
      }
    }
  }

  return finalizeBuilder(b);
}

/**
 * 6. WeedsJS Marsh Marigold Pond-Bank Clump (`aquatics.js`)
 * Glossy dark-emerald heart-shaped wetland leaves crowned with sunny golden-yellow marigold cups.
 * Budget: ~122 triangles per clump.
 */
export function createWeedsJsMarshMarigoldGeometry(variant: 0 | 1 = 0): THREE.BufferGeometry {
  const b = createBuilder();
  const rng = makeRng(variant === 0 ? 5237 : 6841);

  // 5 broad glossy wetland leaves
  for (let i = 0; i < 5; i++) {
    const az = (i / 5) * Math.PI * 2 + (rng() - 0.5) * 0.45;
    addArchedBlade(
      b,
      new THREE.Vector3(Math.cos(az) * 0.03, 0.01, Math.sin(az) * 0.03),
      az,
      0.20 + rng() * 0.06,
      0.11 + rng() * 0.04,
      0.09,
      0.115,
      0x225a2c,
      0x4e8e38,
      2,
      0.012
    );
  }

  // 3 vibrant golden-yellow cupped blooms
  for (let f = 0; f < 3; f++) {
    const az = (f / 3) * Math.PI * 2 + 0.4 + rng() * 0.5;
    const h = 0.22 + rng() * 0.09;
    const r = 0.06 + rng() * 0.05;
    const p0 = new THREE.Vector3(Math.cos(az) * 0.02, 0, Math.sin(az) * 0.02);
    const p1 = new THREE.Vector3(Math.cos(az) * r, h, Math.sin(az) * r);
    addCurvedStalk(b, [p0, p1], [0.006, 0.004], 0x3b6e32, 0x679d42);
    const up = new THREE.Vector3(Math.cos(az) * 0.25, 1, Math.sin(az) * 0.25).normalize();
    addFlowerBlossom(
      b,
      p1,
      up,
      5,
      0.055 + rng() * 0.014,
      0.046,
      0.022,
      0xf4a80c,
      0xffe032,
      0xd97b06,
      0.016
    );
  }

  return finalizeBuilder(b);
}

/**
 * 7. WeedsJS Floating Water Lilies & Cleft Lilypads (`aquatics.js`)
 * Cleft notched pads with gently cupped upturned rims + layered ivory-white or golden-yellow water lily bloom.
 * Budget: ~126 triangles per floating lily cluster.
 */
export function createWeedsJsWaterLilyGeometry(variant: 0 | 1 = 0): THREE.BufferGeometry {
  const b = createBuilder();
  const rng = makeRng(variant === 0 ? 1907 : 8329);
  const yellow = variant === 1;

  const padConfigs = [
    { x: 0.0, z: 0.0, r: 0.20, rot: rng() * Math.PI * 2, y: 0.014 },
    { x: 0.24, z: 0.14, r: 0.15, rot: rng() * Math.PI * 2, y: 0.018 },
    { x: -0.21, z: 0.16, r: 0.16, rot: rng() * Math.PI * 2, y: 0.016 },
    { x: -0.06, z: -0.24, r: 0.13, rot: rng() * Math.PI * 2, y: 0.020 },
  ];

  const padInnerHex = yellow ? 0x3b692e : 0x2f633e;
  const padOuterHex = yellow ? 0x728a3c : 0x5c8539;
  const padRimHex = yellow ? 0x896e37 : 0x6f7437;

  for (let idx = 0; idx < padConfigs.length; idx++) {
    const pc = padConfigs[idx];
    const center = new THREE.Vector3(pc.x, pc.y, pc.z);
    const steps = 10;
    const notch = 0.24;
    const cCenter = hexToRgb(padInnerHex, 0.9);
    const ring: THREE.Vector3[] = [];
    const rCols: [number, number, number][] = [];

    for (let i = 0; i <= steps; i++) {
      const a = -Math.PI + notch + (Math.PI * 2 - 2 * notch) * (i / steps) + pc.rot;
      const lip = 1 + 0.03 * Math.sin(3 * a);
      const rad = pc.r * lip;
      const rimLift = 0.012 + 0.005 * Math.cos(a * 2);
      ring.push(new THREE.Vector3(pc.x + Math.cos(a) * rad, pc.y + rimLift, pc.z + Math.sin(a) * rad));
      rCols.push(lerpColorHex(padOuterHex, padRimHex, i % 3 === 0 ? 0.45 : 0.15, 0.96 + 0.08 * Math.sin(a * 3)));
    }
    const up = new THREE.Vector3(0, 1, 0);
    for (let i = 0; i < steps; i++) {
      pushTri(b, center, ring[i + 1], ring[i], cCenter, rCols[i + 1], rCols[i], up);
    }
  }

  // Layered lotus/water-lily blossom nested in the cluster
  const bloomPos = new THREE.Vector3(0.08, 0.032, 0.05);
  const up = new THREE.Vector3(0, 1, 0);
  // Outer petal ring
  addFlowerBlossom(
    b,
    bloomPos,
    up,
    7,
    0.082,
    0.038,
    0.036,
    yellow ? 0xe5a208 : 0xf2dce0,
    yellow ? 0xffdb38 : 0xfffaf2,
    0xffae12,
    0.022
  );
  // Inner lifted petal crown
  addFlowerBlossom(
    b,
    bloomPos.clone().add(new THREE.Vector3(0, 0.012, 0)),
    up,
    5,
    0.052,
    0.026,
    0.044,
    yellow ? 0xffcb1c : 0xfff4ea,
    yellow ? 0xffe96a : 0xffffff,
    0xffc824,
    0.016
  );

  return finalizeBuilder(b);
}

/**
 * 8. WeedsJS Great Horsetail Pond-Bank Stand (`horsetail.js`)
 * Jointed ancient green stalks with dark nodal sheaths and graceful whorls of emerald needles.
 * Budget: ~120 triangles per 4-stalk stand.
 */
export function createWeedsJsHorsetailGeometry(variant: 0 | 1 = 0): THREE.BufferGeometry {
  const b = createBuilder();
  const rng = makeRng(variant === 0 ? 4481 : 9091);

  for (let s = 0; s < 4; s++) {
    const az = (s / 4) * Math.PI * 2 + rng() * 0.5;
    const ox = Math.cos(az) * (0.03 + rng() * 0.06);
    const oz = Math.sin(az) * (0.03 + rng() * 0.06);
    const h = (0.48 + rng() * 0.28) * (variant === 0 ? 1.0 : 1.15);
    const lean = 0.03 + rng() * 0.05;
    const dx = Math.cos(az);
    const dz = Math.sin(az);

    const p0 = new THREE.Vector3(ox, 0, oz);
    const p1 = new THREE.Vector3(ox + dx * lean * 0.45, h * 0.52, oz + dz * lean * 0.45);
    const p2 = new THREE.Vector3(ox + dx * lean, h, oz + dz * lean);
    addCurvedStalk(b, [p0, p1, p2], [0.009, 0.007, 0.004], 0x2d5e31, 0x6ea645);

    // 4 whorled needle rings up the stalk
    for (let w = 0; w < 4; w++) {
      const t = 0.26 + w * 0.21;
      const nodePos = t < 0.52 ? p0.clone().lerp(p1, t / 0.52) : p1.clone().lerp(p2, (t - 0.52) / 0.48);
      const needleLen = (0.125 - w * 0.022) * (0.85 + rng() * 0.28);
      const cNode = hexToRgb(0x2d3f22, 0.85);
      const cNeedle = lerpColorHex(0x4b8f38, 0x8cc852, t, 1.04);
      const needles = 5;
      for (let k = 0; k < needles; k++) {
        const na = az + w * 0.63 + (k / needles) * Math.PI * 2;
        const nx = Math.cos(na);
        const nz = Math.sin(na);
        const tip = nodePos.clone().add(new THREE.Vector3(nx * needleLen, needleLen * 0.34, nz * needleLen));
        const baseA = nodePos.clone().add(new THREE.Vector3(-nz * 0.006, 0, nx * 0.006));
        const baseB = nodePos.clone().add(new THREE.Vector3(nz * 0.006, 0, -nx * 0.006));
        pushTri(b, baseA, baseB, tip, cNode, cNode, cNeedle);
      }
    }
  }

  return finalizeBuilder(b);
}

/**
 * 9. WeedsJS Rich Meadow Wildflower Trio (`meadow-flowers.js`)
 * Upgraded botanical wildflower variants:
 *   v0 = Oxeye Daisies + Golden Buttercups
 *   v1 = Purple Knapweed + Pink Red Clover + Cream Yarrow
 *   v2 = Cornflower Blue + Meadow Chamomile + Buttercups
 * Budget: ~128–146 triangles per lush blooming tuft.
 */
export function createWeedsJsMeadowWildflowerGeometry(variant: 0 | 1 | 2 = 0): THREE.BufferGeometry {
  const b = createBuilder();
  const rng = makeRng(variant === 0 ? 1123 : variant === 1 ? 3571 : 6047);

  // 4 soft arched basal meadow leaves
  for (let i = 0; i < 4; i++) {
    const az = (i / 4) * Math.PI * 2 + rng() * 0.6;
    addArchedBlade(
      b,
      new THREE.Vector3(0, 0.004, 0),
      az,
      0.18 + rng() * 0.06,
      0.10 + rng() * 0.04,
      0.08,
      0.036,
      0x316d30,
      0x6fb246,
      2,
      0.006
    );
  }

  const palettes: Array<Array<{ base: number; tip: number; disc: number; petals: number; size: number }>> = [
    [
      { base: 0xf4f5ef, tip: 0xffffff, disc: 0xf5c418, petals: 7, size: 0.056 },
      { base: 0xf4f5ef, tip: 0xffffff, disc: 0xf5c418, petals: 7, size: 0.048 },
      { base: 0xf2b512, tip: 0xffe446, disc: 0xd48b08, petals: 5, size: 0.038 },
    ],
    [
      { base: 0x8642a8, tip: 0xd89ef5, disc: 0x5c2378, petals: 7, size: 0.052 },
      { base: 0xc24c78, tip: 0xf592b6, disc: 0x922f55, petals: 6, size: 0.044 },
      { base: 0xf0eee2, tip: 0xfffcf2, disc: 0xe6d388, petals: 6, size: 0.042 },
    ],
    [
      { base: 0x3866d6, tip: 0x82aeff, disc: 0x263f8c, petals: 6, size: 0.052 },
      { base: 0xf7f5eb, tip: 0xffffff, disc: 0xf6c924, petals: 6, size: 0.044 },
      { base: 0xf5b91a, tip: 0xffe758, disc: 0xd88c0a, petals: 5, size: 0.036 },
    ],
  ];

  const specs = palettes[variant];
  for (let f = 0; f < specs.length; f++) {
    const sp = specs[f];
    const az = (f / specs.length) * Math.PI * 2 + rng() * 0.85;
    const h = 0.24 + rng() * 0.14;
    const reach = 0.06 + rng() * 0.07;
    const p0 = new THREE.Vector3(Math.cos(az) * 0.015, 0, Math.sin(az) * 0.015);
    const pMid = new THREE.Vector3(Math.cos(az) * reach * 0.45, h * 0.55, Math.sin(az) * reach * 0.45);
    const pTop = new THREE.Vector3(Math.cos(az) * reach, h, Math.sin(az) * reach);
    addCurvedStalk(b, [p0, pMid, pTop], [0.0055, 0.0042, 0.0032], 0x387032, 0x6ea848);
    const up = new THREE.Vector3(Math.cos(az) * 0.28, 1.0, Math.sin(az) * 0.28).normalize();
    addFlowerBlossom(b, pTop, up, sp.petals, sp.size, sp.size * 0.48, 0.015, sp.base, sp.tip, sp.disc, sp.size * 0.28);
  }

  return finalizeBuilder(b);
}

/**
 * 10. WeedsJS Blue Fescue Grass Tuft (`blueFescue`)
 * Compact, spiny silvery-blue-teal fountain tufts for stony glade edges & meadows.
 * Budget: ~90 triangles per clump.
 */
export function createWeedsJsBlueFescueGeometry(variant: 0 | 1 = 0): THREE.BufferGeometry {
  const b = createBuilder();
  const rng = makeRng(variant === 0 ? 4127 : 8353);
  const count = 15;
  const baseHex = variant === 0 ? 0x3b636b : 0x446f76;
  const tipHex = variant === 0 ? 0x93c4cb : 0xa5d1d2;
  for (let i = 0; i < count; i++) {
    const ring = i < 6 ? 0 : 1;
    const az = (i / count) * Math.PI * 2 + (rng() - 0.5) * 0.35;
    const h = (ring === 0 ? 0.32 : 0.23) + rng() * 0.08;
    const arch = (ring === 0 ? 0.14 : 0.24) + rng() * 0.07;
    const r0 = ring === 0 ? 0.015 : 0.045;
    addArchedBlade(
      b,
      new THREE.Vector3(Math.cos(az) * r0, 0, Math.sin(az) * r0),
      az,
      h,
      arch,
      0.06 + ring * 0.06,
      0.013,
      baseHex,
      tipHex,
      2,
      0.004
    );
  }
  return finalizeBuilder(b);
}

/**
 * 11. WeedsJS Variegated Forest Sedge (`variegatedSedge`)
 * Broad arching fountain blades with alternating deep emerald & cream-gold sunlit margins.
 * Budget: ~96 triangles per clump.
 */
export function createWeedsJsVariegatedSedgeGeometry(variant: 0 | 1 = 0): THREE.BufferGeometry {
  const b = createBuilder();
  const rng = makeRng(variant === 0 ? 5231 : 9041);
  const count = 12;
  for (let i = 0; i < count; i++) {
    const az = (i / count) * Math.PI * 2 + (rng() - 0.5) * 0.3;
    const isCreamRibbon = i % 3 === 0;
    const h = 0.36 + rng() * 0.14;
    const arch = 0.28 + rng() * 0.14;
    addArchedBlade(
      b,
      new THREE.Vector3(Math.cos(az) * 0.025, 0, Math.sin(az) * 0.025),
      az,
      h,
      arch,
      0.14 + rng() * 0.06,
      0.024,
      isCreamRibbon ? 0x5c8c42 : 0x285c2d,
      isCreamRibbon ? 0xe9e7a8 : 0x72b04b,
      3,
      0.006
    );
  }
  return finalizeBuilder(b);
}

/**
 * 12. WeedsJS Queen Anne's Lace & Wild Yarrow (`wildCarrotYarrow`)
 * Flat lacy compound umbels floating gracefully atop slender branching woodland-edge stalks.
 * Budget: ~122 triangles per cluster.
 */
export function createWeedsJsWildCarrotYarrowGeometry(variant: 0 | 1 = 0): THREE.BufferGeometry {
  const b = createBuilder();
  const rng = makeRng(variant === 0 ? 6143 : 7489);
  const umbelBase = variant === 0 ? 0xf2f4e8 : 0xf7e6ea;
  const umbelTip = variant === 0 ? 0xffffff : 0xfff5f7;
  const umbelCenter = variant === 0 ? 0xd9e0b8 : 0xf0c9d4;

  // Low feathery foliage
  for (let i = 0; i < 4; i++) {
    const az = (i / 4) * Math.PI * 2 + rng() * 0.6;
    addArchedBlade(
      b,
      new THREE.Vector3(0, 0.006, 0),
      az,
      0.20 + rng() * 0.06,
      0.13 + rng() * 0.04,
      0.08,
      0.036,
      0x2f632e,
      0x689f44,
      2,
      0.005
    );
  }

  // 3 tall delicate umbel stems with flat cluster domes
  for (let s = 0; s < 3; s++) {
    const az = (s / 3) * Math.PI * 2 + rng() * 0.85;
    const h = 0.56 + rng() * 0.24;
    const reach = 0.08 + rng() * 0.08;
    const p0 = new THREE.Vector3(Math.cos(az) * 0.02, 0, Math.sin(az) * 0.02);
    const p1 = new THREE.Vector3(Math.cos(az) * reach * 0.5, h * 0.56, Math.sin(az) * reach * 0.5);
    const pTop = new THREE.Vector3(Math.cos(az) * reach, h, Math.sin(az) * reach);
    addCurvedStalk(b, [p0, p1, pTop], [0.006, 0.0045, 0.0032], 0x3b6e32, 0x6ea34a);

    const up = new THREE.Vector3(Math.cos(az) * 0.16, 1.0, Math.sin(az) * 0.16).normalize();
    const umbelR = 0.072 + rng() * 0.022;
    addFlowerBlossom(b, pTop, up, 8, umbelR, umbelR * 0.52, -0.012, umbelBase, umbelTip, umbelCenter, umbelR * 0.34);
  }

  return finalizeBuilder(b);
}

/**
 * 13. WeedsJS Great Mullein & Wild Thistle/Teasel Spires (`foxgloveMullein`)
 * Tall, dramatic storybook meadow sentinels: velvety golden mullein spikes & violet thistle/teasel heads.
 * Budget: ~128 triangles per clump.
 */
export function createWeedsJsFoxgloveMulleinGeometry(variant: 0 | 1 = 0): THREE.BufferGeometry {
  const b = createBuilder();
  const rng = makeRng(variant === 0 ? 8117 : 3863);
  const isMullein = variant === 0;

  // Silvery-sage basal rosette leaves
  for (let i = 0; i < 5; i++) {
    const az = (i / 5) * Math.PI * 2 + rng() * 0.45;
    addArchedBlade(
      b,
      new THREE.Vector3(Math.cos(az) * 0.02, 0.008, Math.sin(az) * 0.02),
      az,
      0.22 + rng() * 0.06,
      0.16 + rng() * 0.05,
      0.08,
      0.058,
      isMullein ? 0x4b6e49 : 0x336034,
      isMullein ? 0x94b082 : 0x6b9e56,
      2,
      0.009
    );
  }

  // 2 tall flowering spires
  for (let s = 0; s < 2; s++) {
    const az = s * Math.PI + (rng() - 0.5) * 1.1;
    const h = (s === 0 ? 0.92 : 0.68) + rng() * 0.16;
    const lean = 0.05 + rng() * 0.06;
    const p0 = new THREE.Vector3(Math.cos(az) * 0.02, 0, Math.sin(az) * 0.02);
    const pMid = new THREE.Vector3(Math.cos(az) * lean * 0.45, h * 0.52, Math.sin(az) * lean * 0.45);
    const pTop = new THREE.Vector3(Math.cos(az) * lean, h, Math.sin(az) * lean);
    addCurvedStalk(b, [p0, pMid, pTop], [0.011, 0.008, 0.005], 0x496d3c, 0x7b9b58);

    const tiers = isMullein ? 8 : 4;
    for (let t = 0; t < tiers; t++) {
      const frac = isMullein ? 0.46 + (t / (tiers - 1)) * 0.52 : 0.64 + (t / (tiers - 1)) * 0.34;
      const cx = p0.x + (pTop.x - p0.x) * frac;
      const cy = h * frac;
      const cz = p0.z + (pTop.z - p0.z) * frac;
      const r = (isMullein ? 0.042 : 0.048) * (1.0 - (frac - 0.46) * 0.48);
      const bAngle = t * 2.35 + rng() * 0.5;
      const colA = isMullein
        ? lerpColorHex(0xe5b822, 0xffe466, frac, 1.0)
        : lerpColorHex(0x7c3fa0, 0xd888ec, frac, 1.0);
      const colB = isMullein ? hexToRgb(0xfff08a, 1.08) : hexToRgb(0xf0b0ff, 1.08);
      for (let p = 0; p < 3; p++) {
        const pa = bAngle + (p / 3) * Math.PI * 2;
        const cPt = new THREE.Vector3(cx, cy, cz);
        const pOut = new THREE.Vector3(
          cx + Math.cos(pa) * r,
          cy + (isMullein ? 0.012 : 0.032),
          cz + Math.sin(pa) * r
        );
        const pSide = new THREE.Vector3(
          cx + Math.cos(pa + 0.65) * r * 0.72,
          cy + 0.026,
          cz + Math.sin(pa + 0.65) * r * 0.72
        );
        pushTri(b, cPt, pOut, pSide, colA, colB, colA);
      }
    }
  }

  return finalizeBuilder(b);
}

/**
 * 14. WeedsJS Meadowsweet & Purple Loosestrife (`meadowsweetLoosestrife`)
 * Frothy cream meadowsweet plumes (v0) & vivid magenta-purple loosestrife brook-side spires (v1).
 * Budget: ~122 triangles per clump.
 */
export function createWeedsJsMeadowsweetLoosestrifeGeometry(variant: 0 | 1 = 0): THREE.BufferGeometry {
  const b = createBuilder();
  const rng = makeRng(variant === 0 ? 5591 : 9623);
  const isCream = variant === 0;

  for (let i = 0; i < 4; i++) {
    const az = (i / 4) * Math.PI * 2 + rng() * 0.5;
    addArchedBlade(
      b,
      new THREE.Vector3(0, 0.01, 0),
      az,
      0.28 + rng() * 0.08,
      0.16 + rng() * 0.05,
      0.09,
      0.042,
      0x2c6330,
      0x649f46,
      2,
      0.007
    );
  }

  for (let s = 0; s < 3; s++) {
    const az = (s / 3) * Math.PI * 2 + rng() * 0.7;
    const h = 0.62 + rng() * 0.22;
    const reach = 0.07 + rng() * 0.07;
    const p0 = new THREE.Vector3(Math.cos(az) * 0.02, 0, Math.sin(az) * 0.02);
    const pMid = new THREE.Vector3(Math.cos(az) * reach * 0.5, h * 0.54, Math.sin(az) * reach * 0.5);
    const pTop = new THREE.Vector3(Math.cos(az) * reach, h, Math.sin(az) * reach);
    addCurvedStalk(b, [p0, pMid, pTop], [0.0075, 0.0055, 0.0038], 0x456b38, 0x769f50);

    const florets = 7;
    for (let k = 0; k < florets; k++) {
      const fT = isCream ? 0.74 + (k / (florets - 1)) * 0.26 : 0.52 + (k / (florets - 1)) * 0.46;
      const fx = p0.x + (pTop.x - p0.x) * fT;
      const fy = h * fT;
      const fz = p0.z + (pTop.z - p0.z) * fT;
      const spread = isCream ? 0.055 : 0.036 * (1.2 - (fT - 0.5));
      const a1 = k * 2.1 + s * 1.3;
      const cA = isCream
        ? lerpColorHex(0xe8e5c8, 0xfffdf2, fT, 1.0)
        : lerpColorHex(0x9a2a78, 0xec6ec8, fT, 1.0);
      const cB = isCream ? hexToRgb(0xffffff, 1.06) : hexToRgb(0xff9ce4, 1.06);
      const pBase = new THREE.Vector3(fx, fy, fz);
      const pTip = new THREE.Vector3(
        fx + Math.cos(a1) * spread,
        fy + 0.028,
        fz + Math.sin(a1) * spread
      );
      const pWing = new THREE.Vector3(
        fx + Math.cos(a1 + 0.85) * spread * 0.85,
        fy + 0.042,
        fz + Math.sin(a1 + 0.85) * spread * 0.85
      );
      pushTri(b, pBase, pTip, pWing, cA, cB, cB);
    }
  }

  return finalizeBuilder(b);
}

/**
 * 15. WeedsJS Sky-Blue Chicory & Crimson Great Burnet (`chicoryBurnet`)
 * Airy sunlit meadow wildflowers: vivid azure chicory stars (v0) & bobbing burgundy burnet heads (v1).
 * Budget: ~114 triangles per clump.
 */
export function createWeedsJsChicoryBurnetGeometry(variant: 0 | 1 = 0): THREE.BufferGeometry {
  const b = createBuilder();
  const rng = makeRng(variant === 0 ? 4481 : 6719);
  const isChicory = variant === 0;

  for (let i = 0; i < 4; i++) {
    const az = (i / 4) * Math.PI * 2 + rng() * 0.5;
    addArchedBlade(
      b,
      new THREE.Vector3(0, 0.005, 0),
      az,
      0.18 + rng() * 0.06,
      0.12 + rng() * 0.04,
      0.07,
      0.032,
      0x2f6831,
      0x6aa848,
      2,
      0.005
    );
  }

  for (let s = 0; s < 3; s++) {
    const az = (s / 3) * Math.PI * 2 + rng() * 0.9;
    const h = 0.44 + rng() * 0.22;
    const reach = 0.09 + rng() * 0.08;
    const p0 = new THREE.Vector3(Math.cos(az) * 0.015, 0, Math.sin(az) * 0.015);
    const pMid = new THREE.Vector3(Math.cos(az) * reach * 0.48, h * 0.55, Math.sin(az) * reach * 0.48);
    const pTop = new THREE.Vector3(Math.cos(az) * reach, h, Math.sin(az) * reach);
    addCurvedStalk(b, [p0, pMid, pTop], [0.0055, 0.004, 0.003], 0x3b6e35, 0x6ca14a);
    const up = new THREE.Vector3(Math.cos(az) * 0.25, 1.0, Math.sin(az) * 0.25).normalize();
    if (isChicory) {
      addFlowerBlossom(b, pTop, up, 7, 0.052, 0.026, 0.012, 0x4b8cf5, 0xa8d0ff, 0xf2f7ff, 0.012);
    } else {
      addFlowerBlossom(b, pTop, up, 6, 0.034, 0.024, -0.022, 0x6e142c, 0xb82e52, 0x4a0c1c, 0.016);
    }
  }

  return finalizeBuilder(b);
}

/**
 * 16. WeedsJS Tall Bracken & Royal Woodland Fern (`brackenFern`)
 * Stately tiered forest bracken fronds with warm olive-emerald pinnae & young fiddlehead shoots.
 * Budget: ~136 triangles per clump.
 */
export function createWeedsJsBrackenFernGeometry(variant: 0 | 1 = 0): THREE.BufferGeometry {
  const b = createBuilder();
  const rng = makeRng(variant === 0 ? 7321 : 2917);
  const frondCount = 5;
  const stemCol = 0x526b2d;
  const darkCol = variant === 0 ? 0x265c26 : 0x396926;
  const brightCol = variant === 0 ? 0x6ba638 : 0x9ab23e;

  for (let f = 0; f < frondCount; f++) {
    const az = (f / frondCount) * Math.PI * 2 + (rng() - 0.5) * 0.45;
    const dx = Math.cos(az);
    const dz = Math.sin(az);
    const side = new THREE.Vector3(-dz, 0, dx);
    const h = 0.64 + rng() * 0.22;
    const reach = 0.54 + rng() * 0.18;

    const p0 = new THREE.Vector3(dx * 0.02, 0, dz * 0.02);
    const p1 = new THREE.Vector3(dx * reach * 0.34, h * 0.68, dz * reach * 0.34);
    const p2 = new THREE.Vector3(dx * reach, h * 0.84, dz * reach);
    addCurvedStalk(b, [p0, p1, p2], [0.009, 0.006, 0.003], stemCol, brightCol);

    const tiers = 5;
    for (let t = 0; t < tiers; t++) {
      const frac = 0.34 + (t / (tiers - 1)) * 0.62;
      const spine = new THREE.Vector3(
        p1.x + (p2.x - p1.x) * ((frac - 0.34) / 0.66),
        p1.y + (p2.y - p1.y) * ((frac - 0.34) / 0.66) + Math.sin(frac * Math.PI) * 0.04,
        p1.z + (p2.z - p1.z) * ((frac - 0.34) / 0.66)
      );
      const span = 0.24 * (1.08 - (t / tiers) * 0.78);
      const cA = lerpColorHex(darkCol, brightCol, 0.2 + frac * 0.45, 0.94);
      const cB = lerpColorHex(darkCol, brightCol, 0.55 + frac * 0.4, 1.06);
      for (const sgn of [-1, 1]) {
        const tip = spine
          .clone()
          .addScaledVector(side, sgn * span)
          .add(new THREE.Vector3(dx * 0.06, -0.028, dz * 0.06));
        const fwd = spine.clone().add(new THREE.Vector3(dx * 0.095, 0.012, dz * 0.095));
        if (sgn > 0) {
          pushTri(b, spine, tip, fwd, cA, cB, cA);
        } else {
          pushTri(b, spine, fwd, tip, cA, cA, cB);
        }
      }
    }
  }

  return finalizeBuilder(b);
}

/**
 * 17. WeedsJS Wild Garlic / Ramsons (`wildGarlic`)
 * Broad glossy lance-shaped emerald woodland leaves topped with crisp white star-ball blooms.
 * Budget: ~118 triangles per clump.
 */
export function createWeedsJsWildGarlicGeometry(variant: 0 | 1 = 0): THREE.BufferGeometry {
  const b = createBuilder();
  const rng = makeRng(variant === 0 ? 3413 : 8821);

  for (let i = 0; i < 6; i++) {
    const az = (i / 6) * Math.PI * 2 + (rng() - 0.5) * 0.4;
    addArchedBlade(
      b,
      new THREE.Vector3(Math.cos(az) * 0.02, 0.005, Math.sin(az) * 0.02),
      az,
      0.26 + rng() * 0.07,
      0.16 + rng() * 0.05,
      0.09,
      0.064,
      0x1d5a26,
      0x58a63c,
      2,
      0.012
    );
  }

  for (let f = 0; f < 3; f++) {
    const az = (f / 3) * Math.PI * 2 + rng() * 0.9;
    const h = 0.28 + rng() * 0.09;
    const reach = 0.04 + rng() * 0.05;
    const p0 = new THREE.Vector3(Math.cos(az) * 0.015, 0, Math.sin(az) * 0.015);
    const pTop = new THREE.Vector3(Math.cos(az) * reach, h, Math.sin(az) * reach);
    addCurvedStalk(b, [p0, pTop], [0.0048, 0.0034], 0x3b7232, 0x76b850);
    const up = new THREE.Vector3(Math.cos(az) * 0.22, 1.0, Math.sin(az) * 0.22).normalize();
    addFlowerBlossom(b, pTop, up, 6, 0.048, 0.022, 0.018, 0xf2f8ec, 0xffffff, 0xe8f4c8, 0.011);
  }

  return finalizeBuilder(b);
}

/**
 * 18. WeedsJS Woodland Hazel Scrub Bush (`hazelScrub`)
 * Natural wild multi-stem woodland understory shrub with arching hazel twigs & rounded broad leaves.
 * Budget: ~144 triangles per bush.
 */
export function createWeedsJsHazelScrubGeometry(variant: 0 | 1 = 0): THREE.BufferGeometry {
  const b = createBuilder();
  const rng = makeRng(variant === 0 ? 5077 : 9209);
  const stemCount = 5;
  const leafDark = variant === 0 ? 0x265928 : 0x346629;
  const leafBright = variant === 0 ? 0x6ea83e : 0x89ba46;

  for (let s = 0; s < stemCount; s++) {
    const az = (s / stemCount) * Math.PI * 2 + (rng() - 0.5) * 0.45;
    const dx = Math.cos(az);
    const dz = Math.sin(az);
    const h = 0.72 + rng() * 0.34;
    const reach = 0.46 + rng() * 0.22;

    const p0 = new THREE.Vector3(dx * 0.04, 0, dz * 0.04);
    const p1 = new THREE.Vector3(dx * reach * 0.48, h * 0.55, dz * reach * 0.48);
    const p2 = new THREE.Vector3(dx * reach, h, dz * reach);
    addCurvedStalk(b, [p0, p1, p2], [0.016, 0.011, 0.006], 0x524230, 0x766146);

    // 4 broad hazel leaf clusters along upper arching shoot
    for (let l = 0; l < 4; l++) {
      const t = 0.42 + (l / 3) * 0.56;
      const base = new THREE.Vector3().lerpVectors(p1, p2, (t - 0.42) / 0.58);
      const lAz = az + (l % 2 === 0 ? 1 : -1) * (0.65 + rng() * 0.35);
      addArchedBlade(
        b,
        base,
        lAz,
        0.18 + rng() * 0.06,
        0.22 + rng() * 0.07,
        0.09,
        0.125,
        leafDark,
        leafBright,
        1,
        0.016
      );
    }
  }

  return finalizeBuilder(b);
}

/**
 * 19. WeedsJS Wild Blackthorn & Bramble Thicket (`blackthornBramble`)
 * Arching woodland blackberry / blackthorn canes with dark forest leaves, blossoms & dark berries.
 * Budget: ~148 triangles per thicket clump.
 */
export function createWeedsJsBlackthornBrambleGeometry(variant: 0 | 1 = 0): THREE.BufferGeometry {
  const b = createBuilder();
  const rng = makeRng(variant === 0 ? 6397 : 1847);
  const caneCount = 5;
  const hasBlossoms = variant === 1;

  for (let c = 0; c < caneCount; c++) {
    const az = (c / caneCount) * Math.PI * 2 + (rng() - 0.5) * 0.5;
    const dx = Math.cos(az);
    const dz = Math.sin(az);
    const h = 0.52 + rng() * 0.28;
    const reach = 0.52 + rng() * 0.24;

    const p0 = new THREE.Vector3(dx * 0.03, 0, dz * 0.03);
    const p1 = new THREE.Vector3(dx * reach * 0.5, h, dz * reach * 0.5);
    const p2 = new THREE.Vector3(dx * reach, h * 0.58, dz * reach);
    addCurvedStalk(b, [p0, p1, p2], [0.013, 0.009, 0.005], 0x4b2c2a, 0x6b3f36);

    for (let l = 0; l < 3; l++) {
      const t = 0.3 + l * 0.32;
      const base = new THREE.Vector3().lerpVectors(p0, p2, t);
      base.y = h * Math.sin(t * Math.PI * 0.85);
      const lAz = az + (l % 2 === 0 ? 0.72 : -0.72);
      addArchedBlade(
        b,
        base,
        lAz,
        0.15 + rng() * 0.05,
        0.18 + rng() * 0.06,
        0.08,
        0.095,
        0x1d4724,
        0x4c7c34,
        1,
        0.012
      );
    }

    // Berry cluster (dusky blackberries / sloes) or white blackthorn blossoms
    const accentPt = p1.clone().add(new THREE.Vector3(dx * 0.08, 0.03, dz * 0.08));
    if (hasBlossoms) {
      addFlowerBlossom(b, accentPt, new THREE.Vector3(0, 1, 0), 5, 0.036, 0.02, 0.01, 0xf8f3f5, 0xffffff, 0xf0d668, 0.01);
    } else {
      const colB = hexToRgb(0x281938, 1.0);
      const colHi = hexToRgb(0x4c3068, 1.12);
      for (let k = 0; k < 3; k++) {
        const ka = (k / 3) * Math.PI * 2 + c;
        const bc = accentPt.clone().add(new THREE.Vector3(Math.cos(ka) * 0.028, -0.018, Math.sin(ka) * 0.028));
        pushTri(
          b,
          bc.clone().add(new THREE.Vector3(-0.016, 0, -0.01)),
          bc.clone().add(new THREE.Vector3(0.016, 0, -0.01)),
          bc.clone().add(new THREE.Vector3(0, 0.026, 0.014)),
          colB,
          colB,
          colHi
        );
      }
    }
  }

  return finalizeBuilder(b);
}

/**
 * 20. WeedsJS Arrowhead & Flowering Rush (`arrowheadRush`)
 * Pond-edge marginal wetland flora: broad arrow-shaped Sagittaria blades + delicate pink/white stalks.
 * Budget: ~116 triangles per clump.
 */
export function createWeedsJsArrowheadRushGeometry(variant: 0 | 1 = 0): THREE.BufferGeometry {
  const b = createBuilder();
  const rng = makeRng(variant === 0 ? 4871 : 8647);
  const isPinkRush = variant === 1;

  for (let i = 0; i < 6; i++) {
    const az = (i / 6) * Math.PI * 2 + (rng() - 0.5) * 0.4;
    const dx = Math.cos(az);
    const dz = Math.sin(az);
    const side = new THREE.Vector3(-dz, 0, dx);
    const h = 0.36 + rng() * 0.16;
    const reach = 0.12 + rng() * 0.10;
    const p0 = new THREE.Vector3(dx * 0.02, 0, dz * 0.02);
    const pTop = new THREE.Vector3(dx * reach, h, dz * reach);
    addCurvedStalk(b, [p0, pTop], [0.008, 0.005], 0x2e6432, 0x5ca042);

    // Classic pointed arrowhead leaf blade
    const tip = pTop.clone().add(new THREE.Vector3(dx * 0.12, 0.09, dz * 0.12));
    const lBarb = pTop.clone().addScaledVector(side, -0.072).add(new THREE.Vector3(-dx * 0.055, -0.045, -dz * 0.055));
    const rBarb = pTop.clone().addScaledVector(side, 0.072).add(new THREE.Vector3(-dx * 0.055, -0.045, -dz * 0.055));
    const cBase = hexToRgb(0x28622e, 0.94);
    const cTip = hexToRgb(0x6eb648, 1.08);
    pushTri(b, pTop, lBarb, tip, cBase, cBase, cTip);
    pushTri(b, pTop, tip, rBarb, cBase, cTip, cBase);
  }

  // 2 wetland flower stalks
  for (let f = 0; f < 2; f++) {
    const az = f * Math.PI + rng() * 0.8;
    const h = 0.54 + rng() * 0.14;
    const p0 = new THREE.Vector3(0, 0, 0);
    const pTop = new THREE.Vector3(Math.cos(az) * 0.07, h, Math.sin(az) * 0.07);
    addCurvedStalk(b, [p0, pTop], [0.006, 0.004], 0x346b34, 0x62a446);
    addFlowerBlossom(
      b,
      pTop,
      new THREE.Vector3(0, 1, 0),
      isPinkRush ? 6 : 3,
      isPinkRush ? 0.052 : 0.046,
      0.028,
      0.014,
      isPinkRush ? 0xe88cb2 : 0xf4f6f0,
      isPinkRush ? 0xffd0e4 : 0xffffff,
      isPinkRush ? 0xb54472 : 0xf5cf38,
      0.013
    );
  }

  return finalizeBuilder(b);
}

/**
 * 21. WeedsJS Floating Duckweed & Frogbit Mat (`duckweedFrogbit`)
 * Tiny shimmering emerald duckweed clusters & heart-shaped frogbit pads floating flush on pond water.
 * Budget: ~84 triangles per floating patch.
 */
export function createWeedsJsDuckweedFrogbitGeometry(variant: 0 | 1 = 0): THREE.BufferGeometry {
  const b = createBuilder();
  const rng = makeRng(variant === 0 ? 7019 : 3529);

  // 16 tiny flat shimmering duckweed & frogbit pads scattered across a ~0.46m pond patch
  const padCount = 16;
  for (let i = 0; i < padCount; i++) {
    const a = rng() * Math.PI * 2;
    const rad = Math.sqrt(rng()) * 0.22;
    const cx = Math.cos(a) * rad;
    const cz = Math.sin(a) * rad;
    const r = i < 5 ? 0.036 + rng() * 0.024 : 0.014 + rng() * 0.014;
    const y = 0.006 + (i % 3) * 0.0015;
    const center = new THREE.Vector3(cx, y, cz);
    const colA = hexToRgb(i < 5 ? 0x387c34 : 0x56a83c, 0.96);
    const colB = hexToRgb(i < 5 ? 0x72be48 : 0x92d454, 1.08);
    const sides = i < 5 ? 5 : 3;
    for (let s = 0; s < sides; s++) {
      const a0 = (s / sides) * Math.PI * 2 + a;
      const a1 = ((s + 1) / sides) * Math.PI * 2 + a;
      pushTri(
        b,
        center,
        new THREE.Vector3(cx + Math.cos(a0) * r, y, cz + Math.sin(a0) * r),
        new THREE.Vector3(cx + Math.cos(a1) * r, y, cz + Math.sin(a1) * r),
        colA,
        colB,
        colB
      );
    }
  }

  // 1 delicate miniature snow-white frogbit blossom on variant 1
  if (variant === 1) {
    addFlowerBlossom(
      b,
      new THREE.Vector3(0.02, 0.024, -0.01),
      new THREE.Vector3(0, 1, 0),
      3,
      0.032,
      0.024,
      0.01,
      0xf6f8f2,
      0xffffff,
      0xf7d036,
      0.009
    );
  }

  return finalizeBuilder(b);
}

/** Convenience helper so tests/diagnostics can measure geometry budget cleanly. */
export function getWeedsJsFloraTriangleCounts(): Record<string, number> {
  const builders: Record<string, () => THREE.BufferGeometry> = {
    wheatGrain_v0: () => createWeedsJsHeritageWheatGeometry(0),
    wheatGrain_v1: () => createWeedsJsHeritageWheatGeometry(1),
    woodlandFern_v0: () => createWeedsJsWoodlandFernGeometry(0),
    butterbur_v0: () => createWeedsJsButterburGeometry(0),
    woodAnemone_v0: () => createWeedsJsWoodAnemoneGeometry(0),
    lavenderLupine_v0: () => createWeedsJsLavenderLupineGeometry(0),
    marshMarigold_v0: () => createWeedsJsMarshMarigoldGeometry(0),
    waterLilies_v0: () => createWeedsJsWaterLilyGeometry(0),
    horsetail_v0: () => createWeedsJsHorsetailGeometry(0),
    meadowWildflower_v0: () => createWeedsJsMeadowWildflowerGeometry(0),
    blueFescue_v0: () => createWeedsJsBlueFescueGeometry(0),
    variegatedSedge_v0: () => createWeedsJsVariegatedSedgeGeometry(0),
    wildCarrotYarrow_v0: () => createWeedsJsWildCarrotYarrowGeometry(0),
    foxgloveMullein_v0: () => createWeedsJsFoxgloveMulleinGeometry(0),
    meadowsweetLoosestrife_v0: () => createWeedsJsMeadowsweetLoosestrifeGeometry(0),
    chicoryBurnet_v0: () => createWeedsJsChicoryBurnetGeometry(0),
    brackenFern_v0: () => createWeedsJsBrackenFernGeometry(0),
    wildGarlic_v0: () => createWeedsJsWildGarlicGeometry(0),
    hazelScrub_v0: () => createWeedsJsHazelScrubGeometry(0),
    blackthornBramble_v0: () => createWeedsJsBlackthornBrambleGeometry(0),
    arrowheadRush_v0: () => createWeedsJsArrowheadRushGeometry(0),
    duckweedFrogbit_v0: () => createWeedsJsDuckweedFrogbitGeometry(0),
  };
  const out: Record<string, number> = {};
  for (const [k, fn] of Object.entries(builders)) {
    const g = fn();
    const pos = g.getAttribute('position');
    out[k] = Math.round((pos ? pos.count : 0) / 3);
    g.dispose();
  }
  return out;
}

// Re-export mergeGeometries reference usage check silence if unused
void mergeGeometries;
