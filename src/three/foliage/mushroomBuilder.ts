import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { MushroomVarietyId } from '../../types/maker';

export const ALL_MUSHROOM_VARIETIES: MushroomVarietyId[] = [
  'portobello',
  'flyAgaric',
  'morel',
  'chanterelle',
  'amethyst',
  'blueFairy',
];

function makePrng(seed: number): () => number {
  let s = (seed | 0) >>> 0 || 1337;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function normalizePartForMerge(raw: THREE.BufferGeometry): THREE.BufferGeometry {
  const g = raw.index ? raw.toNonIndexed() : raw.clone();
  for (const attr of Object.keys(g.attributes)) {
    if (attr !== 'position' && attr !== 'normal' && attr !== 'color') {
      g.deleteAttribute(attr);
    }
  }
  if (!g.getAttribute('normal')) g.computeVertexNormals();
  if (!g.getAttribute('color')) {
    const count = g.attributes.position.count;
    const cols = new Float32Array(count * 3);
    cols.fill(1);
    g.setAttribute('color', new THREE.BufferAttribute(cols, 3));
  }
  return g;
}

function mergeParts(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const prepped = parts.map(normalizePartForMerge);
  const merged = mergeGeometries(prepped, false) ?? prepped[0];
  for (const p of prepped) {
    if (p !== merged) p.dispose();
  }
  for (const raw of parts) {
    if (raw !== merged) raw.dispose();
  }
  merged.computeBoundingSphere();
  return merged;
}

const _cA = new THREE.Color();
const _cMid = new THREE.Color();
const _cB = new THREE.Color();
const _cTmp = new THREE.Color();

/**
 * Builds an organically curved, base-swollen mushroom stem with optional fibrous vertical
 * shading and root earth tinting. Returns both the geometry and the exact top attachment point & tangent.
 */
function buildCurvedStem(opts: {
  height: number;
  rBottom: number;
  rMid: number;
  rTop: number;
  bendX: number;
  bendZ: number;
  baseHex: string;
  midHex: string;
  topHex: string;
  fluteCount?: number;
  fluteDepth?: number;
  radialSegs?: number;
  heightSegs?: number;
  seed: number;
}): { geo: THREE.BufferGeometry; topPos: THREE.Vector3; topTiltX: number; topTiltZ: number } {
  const {
    height,
    rBottom,
    rMid,
    rTop,
    bendX,
    bendZ,
    baseHex,
    midHex,
    topHex,
    fluteCount = 0,
    fluteDepth = 0,
    radialSegs = 12,
    heightSegs = 9,
    seed,
  } = opts;

  const geo = new THREE.CylinderGeometry(1, 1, height, radialSegs, heightSegs, false);
  geo.translate(0, height * 0.5, 0);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const cols = new Float32Array(pos.count * 3);

  const cBase = new THREE.Color(baseHex);
  const cMid = new THREE.Color(midHex);
  const cTop = new THREE.Color(topHex);

  const curveOffset = (t: number): [number, number] => {
    const s = Math.sin(t * Math.PI * 0.85);
    const s2 = t * t;
    return [bendX * (s * 0.45 + s2 * 0.55), bendZ * (s * 0.45 + s2 * 0.55)];
  };

  for (let i = 0; i < pos.count; i++) {
    const vx = pos.getX(i);
    const vy = pos.getY(i);
    const vz = pos.getZ(i);
    const t = THREE.MathUtils.clamp(vy / Math.max(0.001, height), 0, 1);
    const ang = Math.atan2(vz, vx);

    // Smooth profile: bulbous base swell -> waist -> cap flare
    const baseSwell = Math.exp(-t * 7.5) * 0.24;
    let r =
      t < 0.5
        ? THREE.MathUtils.lerp(rBottom, rMid, t * 2)
        : THREE.MathUtils.lerp(rMid, rTop, (t - 0.5) * 2);
    r *= 1 + baseSwell;

    // Subtle organic lumpy unevenness + optional flutes (Chanterelle/Amethyst)
    const lump = Math.sin(t * 9.5 + ang * 2.0 + seed) * 0.045;
    let flute = 0;
    if (fluteCount > 0 && fluteDepth > 0) {
      const upperT = THREE.MathUtils.smoothstep(t, 0.25, 0.95);
      flute = Math.sin(ang * fluteCount + t * 1.4 + seed) * fluteDepth * upperT;
    }
    const radScale = Math.max(0.004, r * (1 + lump + flute));
    const [cx, cz] = curveOffset(t);

    pos.setXYZ(i, vx * radScale + cx, vy, vz * radScale + cz);

    // Color gradient: earthy base -> clean stalk -> shaded upper neck
    if (t < 0.35) {
      _cTmp.copy(cBase).lerp(cMid, t / 0.35);
    } else {
      _cTmp.copy(cMid).lerp(cTop, (t - 0.35) / 0.65);
    }
    const fiber = Math.sin(ang * 10 + seed * 1.7) * 0.035 + (flute < 0 ? flute * 0.55 : flute * 0.25);
    _cTmp.offsetHSL(0, 0, fiber);
    cols[i * 3] = _cTmp.r;
    cols[i * 3 + 1] = _cTmp.g;
    cols[i * 3 + 2] = _cTmp.b;
  }

  geo.setAttribute('color', new THREE.BufferAttribute(cols, 3));
  geo.computeVertexNormals();

  const [tx, tz] = curveOffset(1);
  const [txPrev, tzPrev] = curveOffset(0.85);
  const topTiltZ = -(tx - txPrev) / Math.max(0.02, height * 0.15) * 0.55;
  const topTiltX = (tz - tzPrev) / Math.max(0.02, height * 0.15) * 0.55;

  return {
    geo,
    topPos: new THREE.Vector3(tx, height, tz),
    topTiltX,
    topTiltZ,
  };
}

/**
 * Builds an optional delicate flared skirt ring (annulus) around the upper stalk (Fly Agaric / Portobello).
 */
function buildAnnulusSkirt(opts: {
  center: THREE.Vector3;
  rInner: number;
  rOuter: number;
  drop: number;
  hex: string;
  seed: number;
}): THREE.BufferGeometry {
  const { center, rInner, rOuter, drop, hex, seed } = opts;
  const segs = 14;
  const geo = new THREE.CylinderGeometry(rInner, rOuter, drop, segs, 2, true);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const cols = new Float32Array(pos.count * 3);
  const col = new THREE.Color(hex);

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const ang = Math.atan2(z, x);
    const isBottom = y < 0;
    const ruffle = isBottom ? 1 + Math.sin(ang * 5 + seed) * 0.12 : 1;
    const yWave = isBottom ? Math.cos(ang * 4 - seed) * drop * 0.16 : 0;
    pos.setXYZ(i, x * ruffle + center.x, y + yWave + center.y - drop * 0.45, z * ruffle + center.z);
    _cTmp.copy(col).offsetHSL(0, 0, isBottom ? -0.05 : 0.02);
    cols[i * 3] = _cTmp.r;
    cols[i * 3 + 1] = _cTmp.g;
    cols[i * 3 + 2] = _cTmp.b;
  }

  geo.setAttribute('color', new THREE.BufferAttribute(cols, 3));
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds a domed cap + sculpted radial pleated underside gills (used for Portobello, Fly Agaric,
 * Amethyst, and Blue Mycena).
 */
function buildDomedCapWithGills(opts: {
  radius: number;
  height: number;
  capCenterHex: string;
  capMidHex?: string;
  capRimHex: string;
  gillDarkHex: string;
  gillLightHex: string;
  gillCount: number;
  bellPointiness?: number;
  rimRuffle?: number;
  unevenVignette?: boolean;
  radSegs?: number;
  ringSegs?: number;
  mutation: number;
  seed: number;
  spots?: { count: number; colorHex: string; spotSize: number };
}): THREE.BufferGeometry {
  const {
    radius,
    height,
    capCenterHex,
    capMidHex,
    capRimHex,
    gillDarkHex,
    gillLightHex,
    gillCount,
    bellPointiness = 0,
    rimRuffle = 0.05,
    unevenVignette = false,
    radSegs = 20,
    ringSegs = 9,
    mutation,
    seed,
    spots,
  } = opts;
  const rand = makePrng(seed + 71);
  const parts: THREE.BufferGeometry[] = [];

  const eccX = 1 + (rand() - 0.5) * 0.24 * mutation;
  const eccZ = 1 + (rand() - 0.5) * 0.24 * mutation;
  const warpPhase = rand() * Math.PI * 2;
  const effRuffle = rimRuffle + mutation * 0.12;

  // Uneven organic vignette phases & off-apex pigment pooling bias (per mushroom instance)
  const vP1 = rand() * Math.PI * 2;
  const vP2 = rand() * Math.PI * 2;
  const vP3 = rand() * Math.PI * 2;
  const vP4 = rand() * Math.PI * 2;
  const biasAngle = rand() * Math.PI * 2;
  const biasMag = 0.09 + rand() * 0.11;
  const biasX = Math.cos(biasAngle) * biasMag;
  const biasZ = Math.sin(biasAngle) * biasMag;

  // 1. Upper cap dome
  const domeGeo = new THREE.SphereGeometry(1, radSegs, ringSegs, 0, Math.PI * 2, 0, Math.PI * 0.54);
  const pos = domeGeo.attributes.position as THREE.BufferAttribute;
  const cols = new Float32Array(pos.count * 3);
  _cA.set(capCenterHex);
  _cB.set(capRimHex);
  if (capMidHex) {
    _cMid.set(capMidHex);
  } else {
    _cMid.copy(_cA).lerp(_cB, 0.5);
  }

  const evalCapPoint = (theta: number, phi: number, out: THREE.Vector3) => {
    const sinP = Math.sin(phi);
    const cosP = Math.cos(phi);
    const edgeT = THREE.MathUtils.clamp(sinP, 0, 1);
    const wave =
      Math.sin(theta * 3 + warpPhase) * 0.045 * (0.4 + mutation) +
      Math.cos(theta * 5 - warpPhase * 0.7) * effRuffle * edgeT * edgeT;
    const bellLift = bellPointiness * Math.pow(Math.max(0, cosP), 1.8) * height * 0.45;
    const r = radius * sinP * (1 + wave);
    const y = Math.pow(Math.max(0, cosP), 0.78) * height + bellLift + Math.sin(theta * 4 + seed) * effRuffle * height * 0.35 * edgeT * edgeT;
    out.set(Math.cos(theta) * r * eccX, y, Math.sin(theta) * r * eccZ);
  };

  const pTmp = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    const ux = pos.getX(i);
    const uy = pos.getY(i);
    const uz = pos.getZ(i);
    const phi = Math.acos(THREE.MathUtils.clamp(uy, -1, 1));
    const theta = Math.atan2(uz, ux);
    evalCapPoint(theta, phi, pTmp);
    pos.setXYZ(i, pTmp.x, pTmp.y, pTmp.z);

    if (unevenVignette) {
      const rNorm = THREE.MathUtils.clamp(phi / (Math.PI * 0.54), 0, 1);
      const offDist = Math.hypot(ux - biasX, uz - biasZ);
      const baseT = THREE.MathUtils.clamp(rNorm * 0.66 + offDist * 0.36, 0, 1);
      const midEnv = Math.sin(rNorm * Math.PI);

      // Asymmetrical dark-to-light bleeding lobes, creeping mid-band tongues, and delicate rim striations
      const lobeWave =
        Math.sin(theta * 2 + vP1) * 0.145 +
        Math.cos(theta * 3 - vP2) * 0.105;
      const tongueWave =
        Math.sin(theta * 5 + rNorm * 3.8 + vP3) * 0.088 * midEnv +
        Math.cos(theta * 7 - rNorm * 4.4 + vP4) * 0.052 * midEnv;
      const washNoise =
        Math.sin(ux * 7.6 + vP1) * Math.cos(uz * 6.9 - vP3) * 0.07 +
        Math.sin((ux - uz) * 11.5 + vP4) * 0.032;
      const rimStreaks = Math.sin(theta * gillCount + vP2) * 0.036 * rNorm * rNorm;

      const warpedT = THREE.MathUtils.clamp(
        baseT + (lobeWave + washNoise) * (0.34 + 0.66 * midEnv) + tongueWave + rimStreaks,
        0,
        1
      );
      const gradT = Math.pow(warpedT, 1.06);

      if (gradT < 0.5) {
        const u = gradT / 0.5;
        const smoothU = u * u * (3 - 2 * u);
        _cTmp.copy(_cA).lerp(_cMid, smoothU);
      } else {
        const u = (gradT - 0.5) / 0.5;
        const smoothU = u * u * (3 - 2 * u);
        _cTmp.copy(_cMid).lerp(_cB, smoothU);
      }

      // Subtle painterly hue & luminance micro-mottle for watercolor depth
      const microL =
        Math.sin(ux * 13.1 + vP2) * Math.cos(uz * 12.4 - vP1) * 0.032 +
        Math.sin(theta * 9 + rNorm * 6 + vP3) * 0.016;
      const microH = Math.sin(theta * 3 - vP4) * 0.014 * (1 - rNorm * 0.4);
      _cTmp.offsetHSL(microH, 0.02 * midEnv, microL);
    } else {
      const edgeT = THREE.MathUtils.clamp(Math.sin(phi), 0, 1);
      const mottle =
        Math.sin(ux * 9.3 + seed) * Math.cos(uz * 8.7 - seed * 0.5) * 0.055 +
        Math.sin((ux + uz) * 17.0 + seed) * 0.025;
      _cTmp.copy(_cA).lerp(_cB, Math.pow(edgeT, 1.35));
      _cTmp.offsetHSL(0, 0, mottle);
    }

    cols[i * 3] = _cTmp.r;
    cols[i * 3 + 1] = _cTmp.g;
    cols[i * 3 + 2] = _cTmp.b;
  }
  domeGeo.setAttribute('color', new THREE.BufferAttribute(cols, 3));
  domeGeo.computeVertexNormals();
  parts.push(domeGeo);

  // 2. Sculpted radial pleated underside gill disk (clearly visible when viewing from eye level!)
  const gillRings = 4;
  const gillSegs = Math.max(24, gillCount);
  const gPositions: number[] = [];
  const gColors: number[] = [];
  const gIndices: number[] = [];
  const cGillDark = new THREE.Color(gillDarkHex);
  const cGillLight = new THREE.Color(gillLightHex);

  for (let rIdx = 0; rIdx <= gillRings; rIdx++) {
    const rt = rIdx / gillRings; // 0 = inner stem collar, 1 = outer cap rim
    const phiOuter = Math.PI * 0.54;
    for (let sIdx = 0; sIdx <= gillSegs; sIdx++) {
      const theta = (sIdx / gillSegs) * Math.PI * 2;
      evalCapPoint(theta, phiOuter, pTmp);
      const frac = 0.16 + rt * 0.83;
      const gx = pTmp.x * frac;
      const gz = pTmp.z * frac;
      // Pleated gill ridge wave along theta
      const pleat = Math.sin(theta * gillCount * 0.5);
      const archY = Math.sin(rt * Math.PI) * height * 0.16;
      const ridgeY = pleat * height * 0.045 * Math.sin(rt * Math.PI);
      const gy = THREE.MathUtils.lerp(height * 0.08, pTmp.y, rt) + archY - ridgeY;
      gPositions.push(gx, gy, gz);

      const ridgeT = pleat * 0.5 + 0.5;
      _cTmp.copy(cGillDark).lerp(cGillLight, ridgeT * 0.72 + rt * 0.22);
      gColors.push(_cTmp.r, _cTmp.g, _cTmp.b);
    }
  }

  const stride = gillSegs + 1;
  for (let rIdx = 0; rIdx < gillRings; rIdx++) {
    for (let sIdx = 0; sIdx < gillSegs; sIdx++) {
      const a = rIdx * stride + sIdx;
      const b = (rIdx + 1) * stride + sIdx;
      const c = (rIdx + 1) * stride + (sIdx + 1);
      const d = rIdx * stride + (sIdx + 1);
      // Downward-facing winding
      gIndices.push(a, b, d, b, c, d);
    }
  }
  const gillGeo = new THREE.BufferGeometry();
  gillGeo.setAttribute('position', new THREE.Float32BufferAttribute(gPositions, 3));
  gillGeo.setAttribute('color', new THREE.Float32BufferAttribute(gColors, 3));
  gillGeo.setIndex(gIndices);
  gillGeo.computeVertexNormals();
  parts.push(gillGeo);

  // 3. Optional sculpted 3D chunky white warty spots (Fly Agaric)
  if (spots && spots.count > 0) {
    const spotCol = new THREE.Color(spots.colorHex);
    const goldenAngle = 2.39996323;
    for (let k = 0; k < spots.count; k++) {
      const f = (k + 0.6) / (spots.count + 0.5);
      const phi = 0.14 + Math.sqrt(f) * (Math.PI * 0.46 - 0.14);
      const theta = k * goldenAngle + (rand() - 0.5) * 0.42 + seed;
      evalCapPoint(theta, phi, pTmp);

      const sR = spots.spotSize * (0.65 + rand() * 0.65) * (1 - f * 0.22);
      const wGeo = new THREE.IcosahedronGeometry(sR, 0);
      wGeo.scale(1.0 + (rand() - 0.5) * 0.35, 0.55 + rand() * 0.28, 1.0 + (rand() - 0.5) * 0.35);

      // Orient wart flush to dome normal
      const surfNorm = new THREE.Vector3(
        Math.cos(theta) * Math.sin(phi),
        Math.cos(phi) * 1.15,
        Math.sin(theta) * Math.sin(phi)
      ).normalize();
      const quat = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), surfNorm);
      wGeo.applyQuaternion(quat);
      wGeo.translate(
        pTmp.x + surfNorm.x * sR * 0.28,
        pTmp.y + surfNorm.y * sR * 0.28,
        pTmp.z + surfNorm.z * sR * 0.28
      );

      const wPos = wGeo.attributes.position as THREE.BufferAttribute;
      const wCols = new Float32Array(wPos.count * 3);
      for (let vi = 0; vi < wPos.count; vi++) {
        _cTmp.copy(spotCol).offsetHSL(0, 0, (rand() - 0.5) * 0.04);
        wCols[vi * 3] = _cTmp.r;
        wCols[vi * 3 + 1] = _cTmp.g;
        wCols[vi * 3 + 2] = _cTmp.b;
      }
      wGeo.setAttribute('color', new THREE.BufferAttribute(wCols, 3));
      wGeo.computeVertexNormals();
      parts.push(wGeo);
    }
  }

  return mergeParts(parts);
}

/**
 * Builds a Honeycomb Morel: tall conical/ovoid deeply pitted cellular cap with dark recessed
 * cavities and pale cream-tan honeycomb ridges, atop a stout creamy stalk.
 */
function buildSingleMorel(mutation: number, seed: number): THREE.BufferGeometry {
  const rand = makePrng(seed);
  const parts: THREE.BufferGeometry[] = [];

  const stemH = 0.14 + (rand() - 0.5) * 0.04 * mutation;
  const stem = buildCurvedStem({
    height: stemH,
    rBottom: 0.052,
    rMid: 0.042,
    rTop: 0.046,
    bendX: (rand() - 0.5) * 0.03 * (0.3 + mutation),
    bendZ: (rand() - 0.5) * 0.03 * (0.3 + mutation),
    baseHex: '#D8CAA8',
    midHex: '#ECE3C8',
    topHex: '#DFD4B8',
    fluteCount: 7,
    fluteDepth: 0.06,
    radialSegs: 12,
    heightSegs: 6,
    seed,
  });
  parts.push(stem.geo);

  // Tall conical honeycomb cap with real 3D Voronoi pits!
  const capH = 0.25 + (rand() - 0.5) * 0.08 * mutation;
  const capR = 0.088 + (rand() - 0.5) * 0.025 * mutation;
  const uSegs = 28;
  const vSegs = 20;
  const capGeo = new THREE.SphereGeometry(1, uSegs, vSegs);
  const pos = capGeo.attributes.position as THREE.BufferAttribute;
  const cols = new Float32Array(pos.count * 3);

  // Generate 30 Voronoi honeycomb pit sites on the unit cone surface (wrapped around theta)
  const cellSites: Array<[number, number]> = [];
  for (let k = 0; k < 32; k++) {
    const row = Math.floor(k / 5);
    const col = k % 5;
    const vt = THREE.MathUtils.clamp((row + 0.5 + (rand() - 0.5) * 0.55) / 6.5, 0.06, 0.94);
    const ut = (((col + (row % 2) * 0.5 + (rand() - 0.5) * 0.45) / 5) % 1 + 1) % 1;
    cellSites.push([ut, vt]);
  }

  const cRidge = new THREE.Color('#E3D7BD');
  const cMidWall = new THREE.Color('#786852');
  const cPitDark = new THREE.Color('#1E1A15');
  const eccX = 1 + (rand() - 0.5) * 0.22 * mutation;
  const eccZ = 1 + (rand() - 0.5) * 0.22 * mutation;
  const tipBendX = (rand() - 0.5) * 0.055 * mutation;
  const tipBendZ = (rand() - 0.5) * 0.055 * mutation;

  for (let i = 0; i < pos.count; i++) {
    const ux = pos.getX(i);
    const uy = pos.getY(i); // -1..1
    const uz = pos.getZ(i);
    const vt = (uy + 1) * 0.5; // 0 = bottom, 1 = apex
    const theta = Math.atan2(uz, ux);
    const ut = (theta / (Math.PI * 2) + 1) % 1;

    // Morel silhouette: plump rounded lower skirt tapering cleanly to a blunt conical apex
    const profile =
      Math.pow(Math.sin(Math.pow(vt, 0.82) * Math.PI), 0.72) * (1.12 - vt * 0.48);

    // Distance to closest & second-closest Voronoi pit site (f2 - f1 defines crisp honeycomb ridges!)
    let d1 = 999;
    let d2 = 999;
    for (let k = 0; k < cellSites.length; k++) {
      let du = Math.abs(ut - cellSites[k][0]);
      if (du > 0.5) du = 1 - du;
      const dv = (vt - cellSites[k][1]) * 1.18;
      // Scale angular distance by local circumference so cells stay rounded near the tip
      const uWeight = Math.max(0.38, profile * 1.15);
      const dist = Math.hypot(du * uWeight * 1.85, dv * 1.45);
      if (dist < d1) {
        d2 = d1;
        d1 = dist;
      } else if (dist < d2) {
        d2 = dist;
      }
    }

    const edgeMetric = THREE.MathUtils.clamp((d2 - d1) * 7.2, 0, 1); // 0 = on ridge, 1 = deep pit center
    const ridgeMask = 1 - THREE.MathUtils.smoothstep(edgeMetric, 0.08, 0.58);
    const pitDepth = THREE.MathUtils.smoothstep(edgeMetric, 0.14, 0.72);
    const disp = 1.0 + ridgeMask * 0.18 - pitDepth * 0.22;

    const r = Math.max(0.002, capR * profile * disp);
    const px = Math.cos(theta) * r * eccX + tipBendX * vt * vt;
    const py = vt * capH;
    const pz = Math.sin(theta) * r * eccZ + tipBendZ * vt * vt;
    pos.setXYZ(i, px, py, pz);

    // Crisp color contrast: pale cream ridges vs deep dark espresso honeycomb cavities
    if (ridgeMask > 0.35) {
      _cTmp.copy(cMidWall).lerp(cRidge, (ridgeMask - 0.35) / 0.65);
    } else {
      _cTmp.copy(cPitDark).lerp(cMidWall, ridgeMask / 0.35);
    }
    cols[i * 3] = _cTmp.r;
    cols[i * 3 + 1] = _cTmp.g;
    cols[i * 3 + 2] = _cTmp.b;
  }

  capGeo.setAttribute('color', new THREE.BufferAttribute(cols, 3));
  capGeo.rotateX(stem.topTiltX);
  capGeo.rotateZ(stem.topTiltZ);
  capGeo.translate(stem.topPos.x, stem.topPos.y - 0.018, stem.topPos.z);
  capGeo.computeVertexNormals();
  parts.push(capGeo);

  return mergeParts(parts);
}

/**
 * Builds a Golden Chanterelle: wavy ruffled golden-yellow trumpet/funnel cap with decurrent
 * false-gill ridges running continuously down a curved tapering golden-ochre stem.
 */
function buildSingleChanterelle(mutation: number, seed: number): THREE.BufferGeometry {
  const rand = makePrng(seed);
  const height = 0.27 + (rand() - 0.5) * 0.08 * mutation;
  const maxCapR = 0.165 + (rand() - 0.5) * 0.045 * mutation;
  const bendX = (rand() - 0.5) * 0.07 * (0.4 + mutation);
  const bendZ = (rand() - 0.5) * 0.07 * (0.4 + mutation);

  const radSegs = 28;
  const rings = 16;
  const positions: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];

  const cStemBase = new THREE.Color('#B58328');
  const cGillOchre = new THREE.Color('#D79B26');
  const cGillRidge = new THREE.Color('#F5C33A');
  const cCapGold = new THREE.Color('#F8C626');
  const cCapRim = new THREE.Color('#FFE054');

  const wavePhase = rand() * Math.PI * 2;
  const ruffleAmp = 0.14 + mutation * 0.18;
  const eccX = 1 + (rand() - 0.5) * 0.32 * (0.3 + mutation);
  const eccZ = 1 + (rand() - 0.5) * 0.32 * (0.3 + mutation);

  // Continuous revolved trumpet profile:
  // ring 0..9: stem flaring smoothly outward into ruffled funnel underside (decurrent gill flutes!)
  // ring 10..16: rolled outer rim dipping inward into the shallow concave golden top cup!
  const profilePoints: Array<{ r: number; y: number; zone: 'stem' | 'gill' | 'rim' | 'cup' }> = [];
  for (let k = 0; k <= 9; k++) {
    const t = k / 9;
    const r = 0.024 + Math.pow(t, 2.35) * (maxCapR - 0.024);
    const y = t * height * 0.94;
    profilePoints.push({ r, y, zone: t < 0.38 ? 'stem' : 'gill' });
  }
  // Rolled rim + concave dipped funnel center
  profilePoints.push({ r: maxCapR * 1.03, y: height * 0.99, zone: 'rim' });
  profilePoints.push({ r: maxCapR * 0.94, y: height * 1.02, zone: 'rim' });
  profilePoints.push({ r: maxCapR * 0.74, y: height * 0.96, zone: 'cup' });
  profilePoints.push({ r: maxCapR * 0.48, y: height * 0.89, zone: 'cup' });
  profilePoints.push({ r: maxCapR * 0.22, y: height * 0.84, zone: 'cup' });
  profilePoints.push({ r: 0.002, y: height * 0.82, zone: 'cup' });

  const totalRings = profilePoints.length;
  for (let rIdx = 0; rIdx < totalRings; rIdx++) {
    const pr = profilePoints[rIdx];
    const flareT = THREE.MathUtils.clamp((pr.r - 0.024) / Math.max(0.01, maxCapR), 0, 1);
    const hT = THREE.MathUtils.clamp(pr.y / Math.max(0.01, height), 0, 1);
    const cx = bendX * (hT * hT);
    const cz = bendZ * (hT * hT);

    for (let sIdx = 0; sIdx <= radSegs; sIdx++) {
      const theta = (sIdx / radSegs) * Math.PI * 2;
      // Organic wavy lobed funnel rim
      const lobeWave =
        Math.sin(theta * 3 + wavePhase) * 0.14 +
        Math.cos(theta * 5 - wavePhase * 0.6) * 0.09 +
        Math.sin(theta * 7 + seed) * 0.05;
      const yRuffle =
        (Math.sin(theta * 3 + wavePhase) * 0.55 + Math.cos(theta * 5 + seed) * 0.45) *
        ruffleAmp *
        height *
        0.34 *
        flareT;

      // Sculpted decurrent false-gill flutes running down the underside & upper stem
      const gillWave = Math.sin(theta * 22 + hT * 2.5 + seed);
      const gillDepth = pr.zone === 'gill' ? 0.075 : pr.zone === 'stem' ? 0.03 * hT : 0;
      const rMod = 1 + lobeWave * flareT * (0.65 + mutation * 0.55) + gillWave * gillDepth;

      const px = Math.cos(theta) * pr.r * rMod * eccX + cx;
      const pz = Math.sin(theta) * pr.r * rMod * eccZ + cz;
      const py = pr.y + yRuffle;
      positions.push(px, py, pz);

      if (pr.zone === 'stem') {
        _cTmp.copy(cStemBase).lerp(cGillOchre, hT * 1.4);
      } else if (pr.zone === 'gill') {
        _cTmp.copy(cGillOchre).lerp(cGillRidge, gillWave * 0.5 + 0.5);
      } else if (pr.zone === 'rim') {
        _cTmp.copy(cCapGold).lerp(cCapRim, 0.55);
      } else {
        _cTmp.copy(cCapGold).lerp(cGillOchre, (1 - flareT) * 0.25);
      }
      colors.push(_cTmp.r, _cTmp.g, _cTmp.b);
    }
  }

  const stride = radSegs + 1;
  for (let rIdx = 0; rIdx < totalRings - 1; rIdx++) {
    for (let sIdx = 0; sIdx < radSegs; sIdx++) {
      const a = rIdx * stride + sIdx;
      const b = (rIdx + 1) * stride + sIdx;
      const c = (rIdx + 1) * stride + (sIdx + 1);
      const d = rIdx * stride + (sIdx + 1);
      indices.push(a, d, b, b, d, c);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  geo.computeBoundingSphere();
  return geo;
}

/**
 * Builds a single mushroom of any of the 6 woodland varieties with organic mutation.
 */
function buildSingleVarietyMushroom(
  variety: MushroomVarietyId,
  mutation: number,
  seed: number
): THREE.BufferGeometry {
  if (variety === 'morel') {
    return buildSingleMorel(mutation, seed);
  }
  if (variety === 'chanterelle') {
    return buildSingleChanterelle(mutation, seed);
  }

  const rand = makePrng(seed);
  const parts: THREE.BufferGeometry[] = [];

  if (variety === 'portobello') {
    const stemH = 0.22 + (rand() - 0.5) * 0.06 * mutation;
    const stem = buildCurvedStem({
      height: stemH,
      rBottom: 0.052,
      rMid: 0.042,
      rTop: 0.046,
      bendX: (rand() - 0.5) * 0.055 * (0.35 + mutation),
      bendZ: (rand() - 0.5) * 0.055 * (0.35 + mutation),
      baseHex: '#C5AC8C',
      midHex: '#E3D3BA',
      topHex: '#D8C5A6',
      seed,
    });
    parts.push(stem.geo);

    const capR = 0.185 + (rand() - 0.5) * 0.045 * mutation;
    const capH = 0.095 + (rand() - 0.5) * 0.03 * mutation;
    const cap = buildDomedCapWithGills({
      radius: capR,
      height: capH,
      capCenterHex: '#9C7155',
      capRimHex: '#BC9374',
      gillDarkHex: '#2F2824',
      gillLightHex: '#594D46',
      gillCount: 34,
      rimRuffle: 0.035,
      mutation,
      seed,
    });
    cap.rotateX(stem.topTiltX + (rand() - 0.5) * 0.16 * mutation);
    cap.rotateZ(stem.topTiltZ + (rand() - 0.5) * 0.16 * mutation);
    cap.translate(stem.topPos.x, stem.topPos.y - 0.014, stem.topPos.z);
    parts.push(cap);
    return mergeParts(parts);
  }

  if (variety === 'flyAgaric') {
    const stemH = 0.26 + (rand() - 0.5) * 0.08 * mutation;
    const stem = buildCurvedStem({
      height: stemH,
      rBottom: 0.054,
      rMid: 0.036,
      rTop: 0.042,
      bendX: (rand() - 0.5) * 0.06 * (0.35 + mutation),
      bendZ: (rand() - 0.5) * 0.06 * (0.35 + mutation),
      baseHex: '#DFDDD2',
      midHex: '#F6F4EC',
      topHex: '#EEECE2',
      seed,
    });
    parts.push(stem.geo);

    const skirtCenter = new THREE.Vector3(
      stem.topPos.x * 0.82,
      stemH * 0.78,
      stem.topPos.z * 0.82
    );
    parts.push(
      buildAnnulusSkirt({
        center: skirtCenter,
        rInner: 0.036,
        rOuter: 0.066,
        drop: 0.036,
        hex: '#F2EFE6',
        seed,
      })
    );

    const capR = 0.175 + (rand() - 0.5) * 0.04 * mutation;
    const capH = 0.105 + (rand() - 0.5) * 0.032 * mutation;
    const cap = buildDomedCapWithGills({
      radius: capR,
      height: capH,
      capCenterHex: '#D8271E',
      capRimHex: '#E54230',
      gillDarkHex: '#CFC9BA',
      gillLightHex: '#F4F1E8',
      gillCount: 30,
      rimRuffle: 0.04,
      mutation,
      seed,
      spots: { count: 19, colorHex: '#FAF7F0', spotSize: capR * 0.095 },
    });
    cap.rotateX(stem.topTiltX + (rand() - 0.5) * 0.18 * mutation);
    cap.rotateZ(stem.topTiltZ + (rand() - 0.5) * 0.18 * mutation);
    cap.translate(stem.topPos.x, stem.topPos.y - 0.015, stem.topPos.z);
    parts.push(cap);
    return mergeParts(parts);
  }

  if (variety === 'amethyst') {
    const stemH = 0.25 + (rand() - 0.5) * 0.07 * mutation;
    const stem = buildCurvedStem({
      height: stemH,
      rBottom: 0.032,
      rMid: 0.024,
      rTop: 0.028,
      bendX: (rand() - 0.5) * 0.075 * (0.4 + mutation),
      bendZ: (rand() - 0.5) * 0.075 * (0.4 + mutation),
      baseHex: '#735398',
      midHex: '#9C78C4',
      topHex: '#B18ED8',
      fluteCount: 8,
      fluteDepth: 0.09,
      seed,
    });
    parts.push(stem.geo);

    const capR = 0.145 + (rand() - 0.5) * 0.035 * mutation;
    const capH = 0.072 + (rand() - 0.5) * 0.025 * mutation;
    const cap = buildDomedCapWithGills({
      radius: capR,
      height: capH,
      capCenterHex: '#6F46A6',
      capRimHex: '#B892E3',
      gillDarkHex: '#4F307A',
      gillLightHex: '#9570C4',
      gillCount: 26,
      rimRuffle: 0.11,
      mutation,
      seed,
    });
    cap.rotateX(stem.topTiltX + (rand() - 0.5) * 0.22 * mutation);
    cap.rotateZ(stem.topTiltZ + (rand() - 0.5) * 0.22 * mutation);
    cap.translate(stem.topPos.x, stem.topPos.y - 0.012, stem.topPos.z);
    parts.push(cap);
    return mergeParts(parts);
  }

  // blueFairy (Blue Mycena: slender bell cap with an uneven deep-indigo to icy-blue vignette)
  const stemH = 0.29 + (rand() - 0.5) * 0.08 * mutation;
  const stem = buildCurvedStem({
    height: stemH,
    rBottom: 0.024,
    rMid: 0.016,
    rTop: 0.019,
    bendX: (rand() - 0.5) * 0.08 * (0.4 + mutation),
    bendZ: (rand() - 0.5) * 0.08 * (0.4 + mutation),
    baseHex: '#35567D',
    midHex: '#9ACFE9',
    topHex: '#4A89CF',
    seed,
  });
  parts.push(stem.geo);

  const capR = 0.115 + (rand() - 0.5) * 0.028 * mutation;
  const capH = 0.105 + (rand() - 0.5) * 0.03 * mutation;
  const cap = buildDomedCapWithGills({
    radius: capR,
    height: capH,
    capCenterHex: '#0C214A',
    capMidHex: '#256EC8',
    capRimHex: '#ACE6FF',
    gillDarkHex: '#1C447A',
    gillLightHex: '#CBEFFF',
    gillCount: 24,
    bellPointiness: 0.55,
    rimRuffle: 0.06,
    unevenVignette: true,
    radSegs: 32,
    ringSegs: 15,
    mutation,
    seed,
  });
  cap.rotateX(stem.topTiltX + (rand() - 0.5) * 0.22 * mutation);
  cap.rotateZ(stem.topTiltZ + (rand() - 0.5) * 0.22 * mutation);
  cap.translate(stem.topPos.x, stem.topPos.y - 0.014, stem.topPos.z);
  parts.push(cap);
  return mergeParts(parts);
}

/**
 * Builds either a standalone individual mushroom OR an organic 3-mushroom cluster
 * (tall hero + 2 leaning smaller siblings) with controllable mutation.
 */
export function buildMushroomVarietyGeometry(
  variety: MushroomVarietyId,
  opts: { cluster: boolean; mutation: number; seed: number }
): THREE.BufferGeometry {
  const { cluster, mutation, seed } = opts;
  if (!cluster) {
    return buildSingleVarietyMushroom(variety, mutation, seed);
  }

  const rand = makePrng(seed + 503);
  const parts: THREE.BufferGeometry[] = [];
  const main = buildSingleVarietyMushroom(variety, mutation, seed);
  parts.push(main);

  // Two smaller leaning siblings nestled around the main stalk (matching the reference photo)
  const siblings: Array<{ scale: number; dist: number; yaw: number; tilt: number }> = [
    { scale: 0.62 + rand() * 0.14, dist: 0.125, yaw: 0.4 + rand() * 1.1, tilt: 0.18 + mutation * 0.14 },
    { scale: 0.46 + rand() * 0.14, dist: 0.115, yaw: 3.1 + rand() * 1.2, tilt: 0.22 + mutation * 0.16 },
  ];

  siblings.forEach((sib, idx) => {
    const g = buildSingleVarietyMushroom(variety, mutation, seed + (idx + 1) * 97);
    g.scale(sib.scale, sib.scale, sib.scale);
    g.rotateZ(-sib.tilt);
    g.rotateY(sib.yaw);
    g.translate(Math.cos(sib.yaw) * sib.dist, -0.004, Math.sin(sib.yaw) * sib.dist);
    parts.push(g);
  });

  return mergeParts(parts);
}

const _archetypeCache = new Map<string, THREE.BufferGeometry[]>();

/**
 * Returns 4 cached geometry archetypes per `(variety, cluster)` spanning low → high mutation
 * so `BatchedMesh` renders hundreds of individually mutated mushrooms in 1 draw call at 60fps!
 */
export function getCachedMushroomArchetypes(
  variety: MushroomVarietyId,
  cluster: boolean
): THREE.BufferGeometry[] {
  const key = `${variety}|${cluster ? 'c' : 's'}`;
  const existing = _archetypeCache.get(key);
  if (existing) return existing;

  const baseSeed =
    variety === 'portobello'
      ? 1101
      : variety === 'flyAgaric'
      ? 2203
      : variety === 'morel'
      ? 3307
      : variety === 'chanterelle'
      ? 4409
      : variety === 'amethyst'
      ? 5501
      : 6607;

  const tiers = [0.08, 0.38, 0.72, 1.0];
  const geos = tiers.map((m, idx) =>
    buildMushroomVarietyGeometry(variety, {
      cluster,
      mutation: m,
      seed: baseSeed + idx * 173 + (cluster ? 911 : 0),
    })
  );

  _archetypeCache.set(key, geos);
  return geos;
}

/**
 * Computes a subtle per-instance tint color (around `#FFFFFF`) driven by `mutation` & `seed`
 * so individual mushrooms within the same variety have natural organic hue & value variety.
 */
export function computeMushroomMutationTint(
  mutation: number,
  seed: number,
  target = new THREE.Color()
): THREE.Color {
  const rand = makePrng(seed + 887);
  const m = THREE.MathUtils.clamp(mutation, 0, 1);
  const r = 1.0 + (rand() - 0.5) * 0.18 * m;
  const g = 1.0 + (rand() - 0.5) * 0.16 * m;
  const b = 1.0 + (rand() - 0.5) * 0.16 * m;
  return target.setRGB(
    THREE.MathUtils.clamp(r, 0.78, 1.18),
    THREE.MathUtils.clamp(g, 0.78, 1.18),
    THREE.MathUtils.clamp(b, 0.78, 1.18)
  );
}
