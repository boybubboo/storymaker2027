import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { SculptedLogConfig } from '../../types/maker';
import { getSilvanGruffaloBarkTextures, silvanFbm3D } from './silvanOakBuilder';

export const DEFAULT_SCULPTED_LOG_CONFIG: SculptedLogConfig = {
  scale: 1.0,
  length: 3.2,
  branchCount: 2,
  branchLength: 0.55,
  branchThickness: 1.0,
  taperEnd: 0.18,
  barkEdgeRoughness: 0.48,
  solidEnds: false,
  seed: 419,
};

export function resolveSculptedLogConfig(
  raw?: Partial<SculptedLogConfig> | null
): SculptedLogConfig {
  const clamp = THREE.MathUtils.clamp;
  return {
    scale:
      typeof raw?.scale === 'number' && Number.isFinite(raw.scale)
        ? clamp(raw.scale, 0.3, 2.5)
        : DEFAULT_SCULPTED_LOG_CONFIG.scale,
    length:
      typeof raw?.length === 'number' && Number.isFinite(raw.length)
        ? clamp(raw.length, 1.2, 6.5)
        : DEFAULT_SCULPTED_LOG_CONFIG.length,
    branchCount:
      typeof raw?.branchCount === 'number' && Number.isFinite(raw.branchCount)
        ? Math.round(clamp(raw.branchCount, 0, 8))
        : DEFAULT_SCULPTED_LOG_CONFIG.branchCount,
    branchLength:
      typeof raw?.branchLength === 'number' && Number.isFinite(raw.branchLength)
        ? clamp(raw.branchLength, 0.15, 1.4)
        : DEFAULT_SCULPTED_LOG_CONFIG.branchLength,
    branchThickness:
      typeof raw?.branchThickness === 'number' && Number.isFinite(raw.branchThickness)
        ? clamp(raw.branchThickness, 0.4, 1.8)
        : DEFAULT_SCULPTED_LOG_CONFIG.branchThickness,
    taperEnd:
      typeof raw?.taperEnd === 'number' && Number.isFinite(raw.taperEnd)
        ? clamp(raw.taperEnd, 0, 0.65)
        : DEFAULT_SCULPTED_LOG_CONFIG.taperEnd,
    barkEdgeRoughness:
      typeof raw?.barkEdgeRoughness === 'number' && Number.isFinite(raw.barkEdgeRoughness)
        ? clamp(raw.barkEdgeRoughness, 0, 1)
        : DEFAULT_SCULPTED_LOG_CONFIG.barkEdgeRoughness,
    solidEnds: Boolean(raw?.solidEnds ?? DEFAULT_SCULPTED_LOG_CONFIG.solidEnds),
    seed:
      typeof raw?.seed === 'number' && Number.isFinite(raw.seed)
        ? Math.round(raw.seed)
        : DEFAULT_SCULPTED_LOG_CONFIG.seed,
  };
}

function makeRng(seed: number): () => number {
  let s = (seed | 0) >>> 0 || 419;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = THREE.MathUtils.clamp((x - edge0) / (edge1 - edge0 || 1), 0, 1);
  return t * t * (3 - 2 * t);
}

/**
 * Guarantees a triangle's front face points in the same half-space as `expectedNormal`.
 * Eliminates any possibility of backface-culled/inside-out rims, caps, or walls.
 */
function writeOrientedTri(
  indices: Uint32Array,
  offset: number,
  pos: Float32Array,
  i0: number,
  i1: number,
  i2: number,
  ex: number,
  ey: number,
  ez: number
): number {
  const ax = pos[i0 * 3];
  const ay = pos[i0 * 3 + 1];
  const az = pos[i0 * 3 + 2];
  const ux = pos[i1 * 3] - ax;
  const uy = pos[i1 * 3 + 1] - ay;
  const uz = pos[i1 * 3 + 2] - az;
  const vx = pos[i2 * 3] - ax;
  const vy = pos[i2 * 3 + 1] - ay;
  const vz = pos[i2 * 3 + 2] - az;
  const nx = uy * vz - uz * vy;
  const ny = uz * vx - ux * vz;
  const nz = ux * vy - uy * vx;
  if (nx * ex + ny * ey + nz * ez >= 0) {
    indices[offset] = i0;
    indices[offset + 1] = i1;
    indices[offset + 2] = i2;
  } else {
    indices[offset] = i0;
    indices[offset + 1] = i2;
    indices[offset + 2] = i1;
  }
  return offset + 3;
}

interface LogWoodTextures {
  endGrainMap: THREE.CanvasTexture;
  endGrainBump: THREE.CanvasTexture;
  innerHollowMap: THREE.CanvasTexture;
  innerHollowBump: THREE.CanvasTexture;
}

let _cachedWoodTextures: LogWoodTextures | null = null;

function getLogWoodTextures(): LogWoodTextures {
  if (_cachedWoodTextures) return _cachedWoodTextures;

  const size = 512;
  // 1. Rich stylized storybook concentric growth-ring end-grain texture
  const egCol = document.createElement('canvas');
  egCol.width = size;
  egCol.height = size;
  const egCtx = egCol.getContext('2d')!;
  const egImg = egCtx.createImageData(size, size);

  const egBump = document.createElement('canvas');
  egBump.width = size;
  egBump.height = size;
  const egBCtx = egBump.getContext('2d')!;
  const egBImg = egBCtx.createImageData(size, size);

  const rng = makeRng(7123);
  const checks: Array<{ ang: number; width: number; len: number; depth: number }> = [];
  for (let c = 0; c < 5; c++) {
    checks.push({
      ang: (c / 5) * Math.PI * 2 + (rng() - 0.5) * 0.65,
      width: 0.015 + rng() * 0.02,
      len: 0.35 + rng() * 0.55,
      depth: 0.55 + rng() * 0.35,
    });
  }

  const half = size * 0.5;
  for (let y = 0; y < size; y++) {
    const dy = (y - half) / half;
    for (let x = 0; x < size; x++) {
      const dx = (x - half) / half;
      const dist = Math.hypot(dx, dy);
      const ang = Math.atan2(dy, dx);

      const wobble =
        Math.sin(ang * 2 + 0.6) * 0.042 +
        Math.cos(ang * 3 - 1.1) * 0.03 +
        Math.sin(ang * 5 + 0.9) * 0.016 +
        silvanFbm3D(dx * 3.2, dy * 3.2, 1.4, 2) * 0.045;
      const rOrg = Math.max(0, dist + wobble);

      const ringWave = Math.sin(rOrg * 14.5 * Math.PI * 2);
      const darkRing = smoothstep(0.26, 0.92, ringWave);
      const fineRing = smoothstep(0.45, 0.95, Math.sin(rOrg * 32.0 * Math.PI * 2)) * 0.32;
      const grain = silvanFbm3D(dx * 14, dy * 14, 2.3, 2) * 0.5 + 0.5;

      const heart = 1 - smoothstep(0.32, 0.72, rOrg);
      const outerLip = smoothstep(0.86, 0.99, rOrg);

      let r = 204 * (1 - heart) + 154 * heart;
      let g = 162 * (1 - heart) + 112 * heart;
      let b = 114 * (1 - heart) + 74 * heart;

      const ringShade = 1 - darkRing * 0.38 - fineRing * 0.16;
      r *= ringShade * (0.91 + grain * 0.17);
      g *= ringShade * (0.91 + grain * 0.17);
      b *= ringShade * (0.9 + grain * 0.17);

      // Warm dark bark-to-wood outer bevel transition
      r = r * (1 - outerLip) + 96 * outerLip;
      g = g * (1 - outerLip) + 64 * outerLip;
      b = b * (1 - outerLip) + 42 * outerLip;

      let bump = 144 - darkRing * 62 - fineRing * 22 + (grain - 0.5) * 32;

      let crack = 0;
      for (let c = 0; c < checks.length; c++) {
        const ch = checks[c];
        if (dist > ch.len) continue;
        let da = Math.abs(ang - ch.ang);
        if (da > Math.PI) da = Math.PI * 2 - da;
        const meander = Math.sin(dist * 12 + c * 1.9) * 0.01;
        const w = ch.width * (1 - dist / (ch.len * 1.15)) + 0.004;
        const dLine = Math.abs(da + meander);
        if (dLine < w) {
          crack = Math.max(crack, (1 - dLine / w) * ch.depth);
        }
      }
      if (crack > 0.01) {
        const f = 1 - crack * 0.65;
        r *= f;
        g *= f;
        b *= f;
        bump -= crack * 92;
      }

      if (dist < 0.055) {
        const p = 1 - dist / 0.055;
        r *= 1 - p * 0.42;
        g *= 1 - p * 0.45;
        b *= 1 - p * 0.48;
        bump -= p * 40;
      }

      const idx = (y * size + x) * 4;
      egImg.data[idx] = THREE.MathUtils.clamp(Math.round(r), 0, 255);
      egImg.data[idx + 1] = THREE.MathUtils.clamp(Math.round(g), 0, 255);
      egImg.data[idx + 2] = THREE.MathUtils.clamp(Math.round(b), 0, 255);
      egImg.data[idx + 3] = 255;

      const bv = THREE.MathUtils.clamp(Math.round(bump), 0, 255);
      egBImg.data[idx] = bv;
      egBImg.data[idx + 1] = bv;
      egBImg.data[idx + 2] = bv;
      egBImg.data[idx + 3] = 255;
    }
  }
  egCtx.putImageData(egImg, 0, 0);
  egBCtx.putImageData(egBImg, 0, 0);

  const endGrainMap = new THREE.CanvasTexture(egCol);
  endGrainMap.colorSpace = THREE.SRGBColorSpace;
  endGrainMap.anisotropy = 4;
  endGrainMap.needsUpdate = true;

  const endGrainBump = new THREE.CanvasTexture(egBump);
  endGrainBump.needsUpdate = true;

  // 2. Warm sculpted fibrous inner hollow timber texture (rich oak tan/brown, never cold flat gray)
  const inSize = 256;
  const inCol = document.createElement('canvas');
  inCol.width = inSize;
  inCol.height = inSize;
  const inCtx = inCol.getContext('2d')!;
  const inImg = inCtx.createImageData(inSize, inSize);

  const inBump = document.createElement('canvas');
  inBump.width = inSize;
  inBump.height = inSize;
  const inBCtx = inBump.getContext('2d')!;
  const inBImg = inBCtx.createImageData(inSize, inSize);

  for (let y = 0; y < inSize; y++) {
    const v = y / inSize;
    for (let x = 0; x < inSize; x++) {
      const u = x / inSize;
      const ang = u * Math.PI * 2;
      const cx = Math.cos(ang);
      const cy = Math.sin(ang);
      const fibers =
        silvanFbm3D(cx * 5.2, cy * 5.2, v * 2.4, 3) * 0.55 +
        silvanFbm3D(cx * 13.0, cy * 13.0, v * 4.5, 2) * 0.28;
      const streaks = Math.sin(ang * 16 + fibers * 4.0) * 0.5 + 0.5;
      const lightMix = THREE.MathUtils.clamp(0.45 + fibers * 0.4 + streaks * 0.18, 0, 1);

      const r = THREE.MathUtils.clamp(Math.round(118 + lightMix * 74), 0, 255);
      const g = THREE.MathUtils.clamp(Math.round(84 + lightMix * 56), 0, 255);
      const b = THREE.MathUtils.clamp(Math.round(52 + lightMix * 36), 0, 255);

      const idx = (y * inSize + x) * 4;
      inImg.data[idx] = r;
      inImg.data[idx + 1] = g;
      inImg.data[idx + 2] = b;
      inImg.data[idx + 3] = 255;

      const bv = THREE.MathUtils.clamp(
        Math.round(122 + fibers * 78 + (streaks - 0.5) * 46),
        0,
        255
      );
      inBImg.data[idx] = bv;
      inBImg.data[idx + 1] = bv;
      inBImg.data[idx + 2] = bv;
      inBImg.data[idx + 3] = 255;
    }
  }
  inCtx.putImageData(inImg, 0, 0);
  inBCtx.putImageData(inBImg, 0, 0);

  const innerHollowMap = new THREE.CanvasTexture(inCol);
  innerHollowMap.colorSpace = THREE.SRGBColorSpace;
  innerHollowMap.wrapS = THREE.RepeatWrapping;
  innerHollowMap.wrapT = THREE.RepeatWrapping;
  innerHollowMap.needsUpdate = true;

  const innerHollowBump = new THREE.CanvasTexture(inBump);
  innerHollowBump.wrapS = THREE.RepeatWrapping;
  innerHollowBump.wrapT = THREE.RepeatWrapping;
  innerHollowBump.needsUpdate = true;

  _cachedWoodTextures = { endGrainMap, endGrainBump, innerHollowMap, innerHollowBump };
  return _cachedWoodTextures;
}

/**
 * Chunky flat-ended bark stave partition around the log circumference.
 * Each stave gets an exact integer number of radial segments so its flat top
 * and split cleft shoulders sit cleanly on vertices (zero jagged triangles!).
 */
interface BarkStave {
  startStep: number;
  endStep: number;
  thicknessBias: number;
  cleftDepth: number;
}

function buildBarkStaves(seed: number): BarkStave[] {
  const rng = makeRng(seed);
  const count = 6 + (rng() > 0.6 ? 1 : 0); // 6 or 7 chunky sculptural bark staves
  const staves: BarkStave[] = [];
  for (let i = 0; i < count; i++) {
    // Modest alternating step offsets so some flat stave ends sit slightly proud of neighbors
    const parityStart = i % 2 === 0 ? 1 : -1;
    const parityEnd = (i + 1) % 2 === 0 ? 1 : -1;
    const startStep = parityStart * (0.28 + rng() * 0.36) + (rng() - 0.5) * 0.22;
    const endStep = parityEnd * (0.28 + rng() * 0.36) + (rng() - 0.5) * 0.22;
    staves.push({
      startStep,
      endStep,
      thicknessBias: (rng() - 0.5) * 0.06,
      cleftDepth: 0.68 + rng() * 0.32,
    });
  }
  return staves;
}

/**
 * Evaluates chunky flat-topped bark stave profile at exact radial column `j`:
 * - Broad dead-flat plateau across ~72% of each stave's width (zero sharp triangular peaks!)
 * - Crisp rounded shoulders dropping cleanly into each split cleft between staves
 * - Smoothly interpolates from unified flush rim (roughness = 0) to deep stepped split staves (roughness = 1)
 */
function evalFlatBarkStaveAtFrac(
  stavePosFloat: number,
  staves: BarkStave[],
  isEndCap: boolean,
  roughness: number
): {
  axialStep: number;
  seamCleft: number;
  radialProfile: number;
} {
  const count = staves.length;
  const wrapped = ((stavePosFloat % count) + count) % count;
  const staveIdx = Math.floor(wrapped) % count;
  const localFrac = wrapped - Math.floor(wrapped); // 0..1 across this stave

  const st = staves[staveIdx];
  const prevSt = staves[(staveIdx - 1 + count) % count];
  const nextSt = staves[(staveIdx + 1) % count];

  const distFromStart = localFrac;
  const distFromEnd = 1 - localFrac;
  const edgeFrac = Math.min(distFromStart, distFromEnd) * 2; // 0 at seam, 1 at stave center

  // Broad flat plateau: 0.00..0.14 is the beveled cleft wall, 0.14..0.86 is a DEAD-FLAT end face
  const cleftHalfWidth = 0.22 + roughness * 0.08;
  const plateauMask = smoothstep(0.0, cleftHalfWidth, edgeFrac);
  const seamCleftRaw = 1 - smoothstep(0.0, cleftHalfWidth * 1.05, edgeFrac);

  const seamDepth = distFromStart < distFromEnd ? prevSt.cleftDepth : st.cleftDepth;
  const seamCleft = seamCleftRaw * seamDepth;

  const myStep = isEndCap ? st.endStep : st.startStep;
  const neighborStep = isEndCap
    ? distFromStart < distFromEnd
      ? prevSt.endStep
      : nextSt.endStep
    : distFromStart < distFromEnd
    ? prevSt.startStep
    : nextSt.startStep;

  // Clean recessed split notch sitting modestly behind the shorter adjacent stave
  const minNeighbor = Math.min(myStep, neighborStep);
  const cleftRecess = minNeighbor - (0.32 + seamDepth * 0.34);

  const rEase = Math.pow(roughness, 0.9);
  const flatAxial = THREE.MathUtils.lerp(cleftRecess, myStep, plateauMask) * rEase;

  // Chunky pillowed bark plate mass + crisp split groove between plates
  const pillowCrown = Math.sin(localFrac * Math.PI) * 0.055 + st.thicknessBias;
  const cleftIndent = -seamCleft * (0.04 + rEase * 0.13);
  const radialProfile = pillowCrown + cleftIndent;

  return {
    axialStep: flatAxial,
    seamCleft: seamCleft * (0.25 + 0.75 * rEase),
    radialProfile,
  };
}

function wrapAngleDiff(a: number, b: number): number {
  let d = Math.abs(a - b) % (Math.PI * 2);
  if (d > Math.PI) d = Math.PI * 2 - d;
  return d;
}

function normalizeGeoForMerge(raw: THREE.BufferGeometry): THREE.BufferGeometry {
  const g = raw.index ? raw.toNonIndexed() : raw.clone();
  for (const attr of Object.keys(g.attributes)) {
    if (attr !== 'position' && attr !== 'normal' && attr !== 'uv' && attr !== 'color') {
      g.deleteAttribute(attr);
    }
  }
  if (!g.getAttribute('normal')) g.computeVertexNormals();
  const count = g.attributes.position.count;
  if (!g.getAttribute('uv')) {
    g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(count * 2), 2));
  }
  if (!g.getAttribute('color')) {
    const cols = new Float32Array(count * 3);
    cols.fill(1);
    g.setAttribute('color', new THREE.BufferAttribute(cols, 3));
  }
  return g;
}

function mergeGeometryList(list: THREE.BufferGeometry[]): THREE.BufferGeometry {
  if (list.length === 1) return list[0];
  const prepped = list.map(normalizeGeoForMerge);
  const merged = mergeGeometries(prepped, false) ?? prepped[0];
  for (const p of prepped) {
    if (p !== merged) p.dispose();
  }
  for (const raw of list) {
    if (raw !== merged) raw.dispose();
  }
  return merged;
}

interface SpineFrame {
  center: THREE.Vector3;
  T: THREE.Vector3;
  N: THREE.Vector3;
  B: THREE.Vector3;
  arcLen: number;
}

function buildSpineFrames(curve: THREE.CatmullRomCurve3, rings: number): SpineFrame[] {
  const frames: SpineFrame[] = [];
  const centers: THREE.Vector3[] = [];
  let arc = 0;

  for (let i = 0; i < rings; i++) {
    const u = i / (rings - 1);
    const pt = curve.getPoint(u);
    const tan = curve.getTangent(u).normalize();
    if (i > 0) arc += pt.distanceTo(centers[i - 1]);
    centers.push(pt);

    if (i === 0) {
      const upRef = Math.abs(tan.y) < 0.9 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(0, 0, 1);
      const B = new THREE.Vector3().crossVectors(tan, upRef).normalize();
      const N = new THREE.Vector3().crossVectors(B, tan).normalize();
      frames.push({ center: pt, T: tan, N, B, arcLen: 0 });
    } else {
      const prev = frames[i - 1];
      const axis = new THREE.Vector3().crossVectors(prev.T, tan);
      const sinA = axis.length();
      const N = prev.N.clone();
      if (sinA > 1e-5) {
        axis.divideScalar(sinA);
        const angle = Math.acos(THREE.MathUtils.clamp(prev.T.dot(tan), -1, 1));
        N.applyAxisAngle(axis, angle).normalize();
      }
      N.addScaledVector(tan, -N.dot(tan)).normalize();
      const B = new THREE.Vector3().crossVectors(tan, N).normalize();
      frames.push({ center: pt, T: tan, N, B, arcLen: arc });
    }
  }
  return frames;
}

/**
 * Builds a watertight, thick-walled Gruffalo-bark woodland log with unmistakable solid mass:
 * - Thick ~34% sculpted bark/wood wall with softly beveled flat-ended split bark staves
 * - Every stave aligns cleanly on exact radial vertices (zero sharp triangles or paper-thin rims)
 * - Orientation-verified triangle winding on outer bark, beveled rims, hollow interior & tree-ring caps
 * - Clean warm woody hollow tunnel by default, OR closed recessed concentric tree-ring ends when `solidEnds` is true
 * - Outward gnarled branches root strictly in the outer bark wall (never piercing the hollow)
 */
export function buildGruffaloSculptedLogGroup(
  rawConfig?: Partial<SculptedLogConfig> | null,
  opts?: { detail?: 'studio' | 'forest'; barkHex?: string }
): THREE.Group {
  const cfg = resolveSculptedLogConfig(rawConfig);
  const isForest = opts?.detail === 'forest';
  const seed = cfg.seed ?? 419;
  const rng = makeRng(seed);

  const length = cfg.length;
  const baseRadius = 0.48;
  const wallFraction = 0.34; // Chunky, unmistakable sculpted thickness (~16cm thick rim!)
  const roughness = cfg.barkEdgeRoughness;
  const taperEnd = cfg.taperEnd;
  const solidEnds = Boolean(cfg.solidEnds);

  const staves = buildBarkStaves(seed * 17 + 23);
  const segsPerStave = isForest ? 9 : 12;
  const tubSegs = isForest ? 24 : 36;
  const radSegs = staves.length * segsPerStave;
  const rings = tubSegs + 1;
  const cols = radSegs + 1;

  // Gentle organic horizontal spine along X with subtle storybook bow
  const bowZ = (rng() - 0.5) * Math.min(0.24, length * 0.055);
  const bowY = 0.025 + rng() * 0.04;
  const halfLen = length * 0.5;
  const spineCurve = new THREE.CatmullRomCurve3(
    [
      new THREE.Vector3(-halfLen, 0.01, -bowZ * 0.42),
      new THREE.Vector3(-halfLen * 0.34, bowY, bowZ * 0.52),
      new THREE.Vector3(halfLen * 0.34, bowY * 0.72, bowZ * 0.32),
      new THREE.Vector3(halfLen, 0.0, -bowZ * 0.46),
    ],
    false,
    'centripetal',
    0.5
  );
  const frames = buildSpineFrames(spineCurve, rings);

  const twistRate = (rng() > 0.5 ? 1 : -1) * (0.09 + rng() * 0.08);

  // Subtle organic burls along the bark barrel
  const burlCount = 2 + Math.floor(rng() * 2);
  const burls: Array<{ u: number; theta: number; radU: number; radT: number; amp: number }> = [];
  for (let b = 0; b < burlCount; b++) {
    burls.push({
      u: 0.22 + ((b + 0.5) / burlCount) * 0.56 + (rng() - 0.5) * 0.08,
      theta: rng() * Math.PI * 2,
      radU: 0.06 + rng() * 0.04,
      radT: 0.38 + rng() * 0.24,
      amp: 0.055 + rng() * 0.05,
    });
  }

  const evalBaseRadiusAt = (u: number): number => {
    const taperMult = THREE.MathUtils.lerp(1.06, Math.max(0.38, 1.0 - taperEnd), Math.pow(u, 0.92));
    const buttSwell = Math.exp(-u * 4.8) * 0.095;
    return baseRadius * (taperMult + buttSwell);
  };

  const outerPos = new Float32Array(rings * cols * 3);
  const outerUv = new Float32Array(rings * cols * 2);
  const outerCol = new Float32Array(rings * cols * 3);
  const outerRadii = new Float32Array(rings * cols);

  const innerPos = new Float32Array(rings * cols * 3);
  const innerUv = new Float32Array(rings * cols * 2);
  const innerCol = new Float32Array(rings * cols * 3);
  const innerRadii = new Float32Array(rings * cols);
  const ringAxialOffset = new Float32Array(rings * cols);
  const ringSeamCleft = new Float32Array(rings * cols);

  const uRepeats = Math.max(2, Math.round(baseRadius * 4.4));
  const _radDir = new THREE.Vector3();
  const _pt = new THREE.Vector3();

  let oVP = 0;
  let oUP = 0;
  let oCP = 0;
  let iVP = 0;
  let iUP = 0;
  let iCP = 0;

  for (let i = 0; i < rings; i++) {
    const u = i / tubSegs;
    const { center, T, N, B, arcLen } = frames[i];
    const rNominal = evalBaseRadiusAt(u);
    const twistStaves = twistRate * u * staves.length;
    const twistRad = twistRate * u * Math.PI * 2;
    const vCoord = arcLen * 0.54;

    // Smooth proximity weights so split stave ends transition cleanly into the barrel
    const startProx = Math.pow(1 - u, 2.7);
    const endProx = Math.pow(u, 2.7);
    const endCleftCarry = Math.max(Math.pow(1 - u, 1.35), Math.pow(u, 1.35));

    const depthInHollow = Math.sin(u * Math.PI);
    const hollowAO = THREE.MathUtils.lerp(0.95, 0.36, Math.pow(depthInHollow, 0.78));

    for (let j = 0; j < cols; j++) {
      const frac = j === radSegs ? 0 : j / radSegs;
      const theta = frac * Math.PI * 2;
      const tTheta = theta + twistRad;
      const cosT = Math.cos(theta);
      const sinT = Math.sin(theta);

      _radDir.set(N.x * cosT + B.x * sinT, N.y * cosT + B.y * sinT, N.z * cosT + B.z * sinT);

      // Exact stave coordinate so flat tops & split clefts align strictly with mesh columns
      const staveCoordStart = frac * staves.length;
      const staveCoordEnd = frac * staves.length + twistStaves;
      const stStart = evalFlatBarkStaveAtFrac(staveCoordStart, staves, false, roughness);
      const stEnd = evalFlatBarkStaveAtFrac(staveCoordEnd, staves, true, roughness);

      const radialStave = stStart.radialProfile * (1 - u) + stEnd.radialProfile * u;
      const seamCleft =
        (stStart.seamCleft * (1 - u) + stEnd.seamCleft * u) * (0.34 + 0.66 * endCleftCarry);
      ringSeamCleft[i * cols + j] = seamCleft;

      const fbm = silvanFbm3D(
        (center.x + _radDir.x * rNominal) * 1.55 + seed * 0.13,
        (center.y + _radDir.y * rNominal) * 1.55,
        (center.z + _radDir.z * rNominal) * 1.55 - seed * 0.09,
        2
      );
      const barkRib = Math.sin(tTheta * 11 + u * 4.5 + seed * 0.3) * 0.014;

      // Subtle end flare on chunky bark plates so each end reads with weighty mass
      const staveEndMass = (startProx + endProx) * (0.055 + roughness * 0.04) * (1 - seamCleft);

      let outerR =
        rNominal *
        (1 + radialStave * (0.52 + 0.48 * endCleftCarry) + fbm * 0.05 + barkRib + staveEndMass);
      let crevice = seamCleft * 0.94 + Math.max(0, -fbm * 0.32);

      for (let b = 0; b < burls.length; b++) {
        const burl = burls[b];
        const du = (u - burl.u) / burl.radU;
        const dt = wrapAngleDiff(theta, burl.theta) / burl.radT;
        const d2 = du * du + dt * dt;
        if (d2 < 3.2) {
          const swell = Math.exp(-d2 * 0.9);
          outerR += rNominal * burl.amp * swell;
          crevice = Math.max(crevice, swell * 0.18);
        }
      }

      outerR = Math.max(0.14, outerR);
      outerRadii[i * cols + j] = outerR;

      // Modest, flat-topped stepped axial protrusion (chunky organic unevenness, never spiky!)
      const maxEdgeTravel = Math.min(length * 0.072, rNominal * 0.42);
      const axialOuter =
        (-stStart.axialStep * startProx + stEnd.axialStep * endProx) * maxEdgeTravel;
      ringAxialOffset[i * cols + j] = axialOuter;

      _pt.copy(center).addScaledVector(_radDir, outerR).addScaledVector(T, axialOuter);
      outerPos[oVP++] = _pt.x;
      outerPos[oVP++] = _pt.y;
      outerPos[oVP++] = _pt.z;

      outerUv[oUP++] = (j / radSegs) * uRepeats + (twistRad / (Math.PI * 2)) * uRepeats * 0.32;
      outerUv[oUP++] = vCoord;

      const barkShade = THREE.MathUtils.clamp(0.98 - crevice * 0.48, 0.32, 1.02);
      outerCol[oCP++] = barkShade;
      outerCol[oCP++] = barkShade * 0.98;
      outerCol[oCP++] = barkShade * 0.955;

      // Inner hollow timber wall (guaranteed thick solid margin below outerR everywhere!)
      const innerOrganic = 1 + Math.sin(tTheta * 4 + u * 5.2 + seed) * 0.02 + fbm * 0.024;
      const rawInnerR = rNominal * (1 - wallFraction) * innerOrganic;
      // Guarantee minimum wall thickness of at least 14% of nominal radius even inside deep splits!
      const minWall = rNominal * 0.14;
      const innerR = Math.max(0.06, Math.min(rawInnerR, outerR - minWall));
      innerRadii[i * cols + j] = innerR;

      // Inner lip matches outer axial step so every stave end face stays flat & thick
      _pt.copy(center).addScaledVector(_radDir, innerR).addScaledVector(T, axialOuter);
      innerPos[iVP++] = _pt.x;
      innerPos[iVP++] = _pt.y;
      innerPos[iVP++] = _pt.z;

      innerUv[iUP++] = (j / radSegs) * 2.2;
      innerUv[iUP++] = vCoord * 1.05;

      const inShade = THREE.MathUtils.clamp(
        hollowAO * (0.96 - seamCleft * 0.28 + fbm * 0.09),
        0.24,
        0.98
      );
      innerCol[iCP++] = inShade;
      innerCol[iCP++] = inShade * 0.965;
      innerCol[iCP++] = inShade * 0.92;
    }
  }

  // Outer bark triangles (verified outward radial normals)
  const outerIndices = new Uint32Array(tubSegs * radSegs * 6);
  let idxP = 0;
  for (let i = 0; i < tubSegs; i++) {
    const rA = i * cols;
    const rB = (i + 1) * cols;
    const { N, B } = frames[i];
    for (let j = 0; j < radSegs; j++) {
      const a = rA + j;
      const b = rB + j;
      const c = rB + j + 1;
      const d = rA + j + 1;
      const midTheta = ((j + 0.5) / radSegs) * Math.PI * 2;
      const rx = N.x * Math.cos(midTheta) + B.x * Math.sin(midTheta);
      const ry = N.y * Math.cos(midTheta) + B.y * Math.sin(midTheta);
      const rz = N.z * Math.cos(midTheta) + B.z * Math.sin(midTheta);
      idxP = writeOrientedTri(outerIndices, idxP, outerPos, a, d, b, rx, ry, rz);
      idxP = writeOrientedTri(outerIndices, idxP, outerPos, d, c, b, rx, ry, rz);
    }
  }

  const outerBarkGeo = new THREE.BufferGeometry();
  outerBarkGeo.setAttribute('position', new THREE.BufferAttribute(outerPos, 3));
  outerBarkGeo.setAttribute('uv', new THREE.BufferAttribute(outerUv, 2));
  outerBarkGeo.setAttribute('color', new THREE.BufferAttribute(outerCol, 3));
  outerBarkGeo.setIndex(new THREE.BufferAttribute(outerIndices, 1));
  outerBarkGeo.computeVertexNormals();
  // Weld longitudinal seam normals cleanly
  const oNorm = outerBarkGeo.attributes.normal as THREE.BufferAttribute;
  for (let i = 0; i < rings; i++) {
    const i0 = i * cols;
    const iL = i0 + radSegs;
    const nx = oNorm.getX(i0) + oNorm.getX(iL);
    const ny = oNorm.getY(i0) + oNorm.getY(iL);
    const nz = oNorm.getZ(i0) + oNorm.getZ(iL);
    const l = Math.hypot(nx, ny, nz) || 1;
    oNorm.setXYZ(i0, nx / l, ny / l, nz / l);
    oNorm.setXYZ(iL, nx / l, ny / l, nz / l);
  }
  oNorm.needsUpdate = true;

  // Inner hollow wall triangles (verified inward radial normals)
  const innerIndices = new Uint32Array(tubSegs * radSegs * 6);
  let iIdxP = 0;
  for (let i = 0; i < tubSegs; i++) {
    const rA = i * cols;
    const rB = (i + 1) * cols;
    const { N, B } = frames[i];
    for (let j = 0; j < radSegs; j++) {
      const a = rA + j;
      const b = rB + j;
      const c = rB + j + 1;
      const d = rA + j + 1;
      const midTheta = ((j + 0.5) / radSegs) * Math.PI * 2;
      const rx = -(N.x * Math.cos(midTheta) + B.x * Math.sin(midTheta));
      const ry = -(N.y * Math.cos(midTheta) + B.y * Math.sin(midTheta));
      const rz = -(N.z * Math.cos(midTheta) + B.z * Math.sin(midTheta));
      iIdxP = writeOrientedTri(innerIndices, iIdxP, innerPos, a, b, d, rx, ry, rz);
      iIdxP = writeOrientedTri(innerIndices, iIdxP, innerPos, d, b, c, rx, ry, rz);
    }
  }

  const innerHollowGeo = new THREE.BufferGeometry();
  innerHollowGeo.setAttribute('position', new THREE.BufferAttribute(innerPos, 3));
  innerHollowGeo.setAttribute('uv', new THREE.BufferAttribute(innerUv, 2));
  innerHollowGeo.setAttribute('color', new THREE.BufferAttribute(innerCol, 3));
  innerHollowGeo.setIndex(new THREE.BufferAttribute(innerIndices, 1));
  innerHollowGeo.computeVertexNormals();

  // ============================================================================
  // CHUNKY BEVELED FLAT-ENDED ANNULAR RIMS (+ OPTIONAL RECESSED TREE-RING CAPS)
  // ============================================================================
  const endGrainParts: THREE.BufferGeometry[] = [];
  const barkParts: THREE.BufferGeometry[] = [outerBarkGeo];

  /**
   * Builds a thick, softly-beveled 4-ring annular end face connecting outer bark
   * seamlessly to the inner hollow edge with mathematically verified outward normals!
   */
  const buildBeveledAnnularRim = (
    ringIndex: number,
    outwardSign: 1 | -1
  ): THREE.BufferGeometry => {
    const row = ringIndex * cols;
    const { center, T, N, B } = frames[ringIndex];
    const radialSteps = 4; // 0=outer lip, 1=outer bevel shoulder, 2=inner bevel shoulder, 3=inner lip
    const rPos = new Float32Array(cols * radialSteps * 3);
    const rUv = new Float32Array(cols * radialSteps * 2);
    const rCol = new Float32Array(cols * radialSteps * 3);

    const outTx = T.x * outwardSign;
    const outTy = T.y * outwardSign;
    const outTz = T.z * outwardSign;

    for (let j = 0; j < cols; j++) {
      const src = row + j;
      const frac = j === radSegs ? 0 : j / radSegs;
      const theta = frac * Math.PI * 2;
      const cosT = Math.cos(theta);
      const sinT = Math.sin(theta);

      const rx = N.x * cosT + B.x * sinT;
      const ry = N.y * cosT + B.y * sinT;
      const rz = N.z * cosT + B.z * sinT;

      const oR = outerRadii[src];
      const iR = innerRadii[src];
      const wallW = Math.max(0.04, oR - iR);
      const baseAx = ringAxialOffset[src];
      const cleft = ringSeamCleft[src];
      // Soft clay-sculpted chamfer lift across the flat end plateau
      const bevelLift = Math.min(0.026, wallW * 0.17) * (1 - cleft * 0.55) * outwardSign;

      const radii = [oR, oR - wallW * 0.17, iR + wallW * 0.17, iR];
      const axials = [baseAx, baseAx + bevelLift, baseAx + bevelLift, baseAx];
      const uvRadii = [0.49, 0.45, 0.34, 0.30];
      // Subtle sculpted rim shading: darker bark-lip outer/inner edge framing a warm bright flat end face
      const cleftDim = 1 - cleft * 0.38;
      const shades = [0.72 * cleftDim, 0.98 * cleftDim, 0.95 * cleftDim, 0.70 * cleftDim];

      for (let k = 0; k < radialSteps; k++) {
        const dst = j * radialSteps + k;
        const rad = radii[k];
        const ax = axials[k];
        rPos[dst * 3] = center.x + rx * rad + T.x * ax;
        rPos[dst * 3 + 1] = center.y + ry * rad + T.y * ax;
        rPos[dst * 3 + 2] = center.z + rz * rad + T.z * ax;
        rUv[dst * 2] = 0.5 + cosT * uvRadii[k];
        rUv[dst * 2 + 1] = 0.5 + sinT * uvRadii[k];
        const sh = shades[k];
        rCol[dst * 3] = sh;
        rCol[dst * 3 + 1] = sh * 0.965;
        rCol[dst * 3 + 2] = sh * 0.915;
      }
    }

    const rIdx = new Uint32Array(radSegs * (radialSteps - 1) * 6);
    let p = 0;
    for (let j = 0; j < radSegs; j++) {
      const midTheta = ((j + 0.5) / radSegs) * Math.PI * 2;
      const rx = N.x * Math.cos(midTheta) + B.x * Math.sin(midTheta);
      const ry = N.y * Math.cos(midTheta) + B.y * Math.sin(midTheta);
      const rz = N.z * Math.cos(midTheta) + B.z * Math.sin(midTheta);

      for (let k = 0; k < radialSteps - 1; k++) {
        const a = j * radialSteps + k;
        const b = j * radialSteps + (k + 1);
        const c = (j + 1) * radialSteps + (k + 1);
        const d = (j + 1) * radialSteps + k;

        // Expected normal tilts slightly outward on outer bevel (k=0), axial on flat face (k=1), inward on inner bevel (k=2)
        const radBias = k === 0 ? 0.35 : k === 2 ? -0.35 : 0;
        const ex = outTx + rx * radBias;
        const ey = outTy + ry * radBias;
        const ez = outTz + rz * radBias;

        p = writeOrientedTri(rIdx, p, rPos, a, b, d, ex, ey, ez);
        p = writeOrientedTri(rIdx, p, rPos, d, b, c, ex, ey, ez);
      }
    }

    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(rPos, 3));
    g.setAttribute('uv', new THREE.BufferAttribute(rUv, 2));
    g.setAttribute('color', new THREE.BufferAttribute(rCol, 3));
    g.setIndex(new THREE.BufferAttribute(rIdx, 1));
    g.computeVertexNormals();
    return g;
  };

  endGrainParts.push(buildBeveledAnnularRim(0, -1));
  endGrainParts.push(buildBeveledAnnularRim(rings - 1, 1));

  /**
   * Optional Solid Closed Tree-Ring End Cap:
   * Seals the hollow opening with a recessed solid heartwood disc showing concentric growth rings,
   * framed cleanly inside the chunky split bark collar (verified outward winding!).
   */
  if (solidEnds) {
    const buildSolidTreeRingCap = (
      ringIndex: number,
      outwardSign: 1 | -1
    ): THREE.BufferGeometry => {
      const row = ringIndex * cols;
      const { center, T, N, B } = frames[ringIndex];

      const outTx = T.x * outwardSign;
      const outTy = T.y * outwardSign;
      const outTz = T.z * outwardSign;

      let minProtrude = 0;
      for (let j = 0; j < cols; j++) {
        const ax = ringAxialOffset[row + j] * outwardSign;
        if (ax < minProtrude) minProtrude = ax;
      }
      const corePlaneAxial = (minProtrude - 0.045) * outwardSign;

      const capRings = 4;
      const totalVerts = 1 + capRings * cols;
      const cPos = new Float32Array(totalVerts * 3);
      const cUv = new Float32Array(totalVerts * 2);
      const cCol = new Float32Array(totalVerts * 3);

      const pithAx = corePlaneAxial + 0.015 * outwardSign;
      cPos[0] = center.x + T.x * pithAx;
      cPos[1] = center.y + T.y * pithAx;
      cPos[2] = center.z + T.z * pithAx;
      cUv[0] = 0.5;
      cUv[1] = 0.5;
      cCol[0] = 0.96;
      cCol[1] = 0.93;
      cCol[2] = 0.89;

      for (let rStep = 0; rStep < capRings; rStep++) {
        for (let j = 0; j < cols; j++) {
          const src = row + j;
          const frac = j === radSegs ? 0 : j / radSegs;
          const theta = frac * Math.PI * 2;
          const cosT = Math.cos(theta);
          const sinT = Math.sin(theta);

          const rx = N.x * cosT + B.x * sinT;
          const ry = N.y * cosT + B.y * sinT;
          const rz = N.z * cosT + B.z * sinT;

          const iR = innerRadii[src];
          const lipAx = ringAxialOffset[src];

          let rad: number;
          let ax: number;
          let uvR: number;
          let sh: number;

          if (rStep === 0) {
            rad = iR * 1.005;
            ax = lipAx;
            uvR = 0.48;
            sh = 0.62;
          } else if (rStep === 1) {
            rad = iR * 0.985;
            ax = corePlaneAxial;
            uvR = 0.46;
            sh = 0.78;
          } else if (rStep === 2) {
            rad = iR * 0.62;
            const wave = Math.sin(theta * 3 + ringIndex) * 0.008;
            ax = corePlaneAxial + (0.011 + wave) * outwardSign;
            uvR = 0.29;
            sh = 0.97;
          } else {
            rad = iR * 0.26;
            ax = corePlaneAxial + 0.014 * outwardSign;
            uvR = 0.13;
            sh = 0.98;
          }

          const dst = 1 + rStep * cols + j;
          cPos[dst * 3] = center.x + rx * rad + T.x * ax;
          cPos[dst * 3 + 1] = center.y + ry * rad + T.y * ax;
          cPos[dst * 3 + 2] = center.z + rz * rad + T.z * ax;
          cUv[dst * 2] = 0.5 + cosT * uvR;
          cUv[dst * 2 + 1] = 0.5 + sinT * uvR;
          cCol[dst * 3] = sh;
          cCol[dst * 3 + 1] = sh * 0.97;
          cCol[dst * 3 + 2] = sh * 0.93;
        }
      }

      const quadCount = (capRings - 1) * radSegs;
      const triCount = quadCount * 2 + radSegs;
      const cIdx = new Uint32Array(triCount * 3);
      let p = 0;

      for (let rStep = 0; rStep < capRings - 1; rStep++) {
        const rowA = 1 + rStep * cols;
        const rowB = 1 + (rStep + 1) * cols;
        for (let j = 0; j < radSegs; j++) {
          const a = rowA + j;
          const b = rowB + j;
          const c = rowB + j + 1;
          const d = rowA + j + 1;

          // Step 0->1 is the recessed inner collar wall (faces inward radially!), Steps 1->3 face outward along T * outwardSign!
          if (rStep === 0) {
            const midTheta = ((j + 0.5) / radSegs) * Math.PI * 2;
            const inX = -(N.x * Math.cos(midTheta) + B.x * Math.sin(midTheta));
            const inY = -(N.y * Math.cos(midTheta) + B.y * Math.sin(midTheta));
            const inZ = -(N.z * Math.cos(midTheta) + B.z * Math.sin(midTheta));
            p = writeOrientedTri(cIdx, p, cPos, a, b, d, inX, inY, inZ);
            p = writeOrientedTri(cIdx, p, cPos, d, b, c, inX, inY, inZ);
          } else {
            p = writeOrientedTri(cIdx, p, cPos, a, b, d, outTx, outTy, outTz);
            p = writeOrientedTri(cIdx, p, cPos, d, b, c, outTx, outTy, outTz);
          }
        }
      }

      const innerRow = 1 + (capRings - 1) * cols;
      for (let j = 0; j < radSegs; j++) {
        const a = innerRow + j;
        const b = innerRow + j + 1;
        p = writeOrientedTri(cIdx, p, cPos, a, 0, b, outTx, outTy, outTz);
      }

      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(cPos, 3));
      g.setAttribute('uv', new THREE.BufferAttribute(cUv, 2));
      g.setAttribute('color', new THREE.BufferAttribute(cCol, 3));
      g.setIndex(new THREE.BufferAttribute(cIdx, 1));
      g.computeVertexNormals();
      return g;
    };

    endGrainParts.push(buildSolidTreeRingCap(0, -1));
    endGrainParts.push(buildSolidTreeRingCap(rings - 1, 1));
  }

  // ============================================================================
  // OUTWARD GNARLED BRANCHES (anchored strictly in the outer bark wall — NEVER inside hollow!)
  // ============================================================================
  if (cfg.branchCount > 0) {
    const bRng = makeRng(seed * 71 + 313);
    const bTubSegs = isForest ? 6 : 9;
    const bRadSegs = isForest ? 8 : 12;
    const bRings = bTubSegs + 1;
    const bCols = bRadSegs + 1;

    for (let bIdx = 0; bIdx < cfg.branchCount; bIdx++) {
      const uBranch = THREE.MathUtils.clamp(
        0.2 + ((bIdx + 0.5) / cfg.branchCount) * 0.6 + (bRng() - 0.5) * 0.08,
        0.16,
        0.84
      );
      const rIdx = Math.min(rings - 1, Math.max(0, Math.round(uBranch * tubSegs)));
      const { center, T, N, B } = frames[rIdx];

      const sideSign = bIdx % 2 === 0 ? 1 : -1;
      const elevAngle = -0.25 + bRng() * 1.3;
      const azimuth = sideSign * (0.55 + bRng() * 1.05);
      const theta = Math.atan2(Math.sin(azimuth) * Math.cos(elevAngle), Math.sin(elevAngle));
      const outDir = new THREE.Vector3()
        .addScaledVector(N, Math.cos(theta))
        .addScaledVector(B, Math.sin(theta))
        .normalize();
      if (outDir.y < -0.1) {
        outDir.y = Math.abs(outDir.y) * 0.65 + 0.25;
        outDir.normalize();
      }

      const colIndex =
        Math.round(
          ((((theta % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2)) / (Math.PI * 2)) * radSegs
        ) % radSegs;
      const localOuterR = outerRadii[rIdx * cols + colIndex] || evalBaseRadiusAt(uBranch);

      // Anchor strictly in the thick outer bark shell (0.86 * outerR >> innerR ~ 0.66 * outerR)
      const bLen = (0.3 + bRng() * 0.34) * cfg.branchLength * (0.85 + localOuterR * 1.05);
      const bBaseR = THREE.MathUtils.clamp(
        localOuterR * (0.21 + bRng() * 0.1) * cfg.branchThickness,
        0.036,
        localOuterR * 0.45
      );

      const leanAlong = (bRng() - 0.35) * 0.48;
      const crookSide = (bRng() - 0.5) * 0.38;
      const sideVec = new THREE.Vector3().crossVectors(T, outDir).normalize();

      const p0 = center.clone().addScaledVector(outDir, localOuterR * 0.86);
      const p1 = center
        .clone()
        .addScaledVector(outDir, localOuterR * 0.96 + bLen * 0.48)
        .addScaledVector(T, bLen * leanAlong * 0.45)
        .addScaledVector(sideVec, bLen * crookSide * 0.35)
        .add(new THREE.Vector3(0, bLen * 0.12, 0));
      const p2 = center
        .clone()
        .addScaledVector(outDir, localOuterR * 0.96 + bLen)
        .addScaledVector(T, bLen * leanAlong)
        .addScaledVector(sideVec, bLen * crookSide)
        .add(new THREE.Vector3(0, bLen * 0.22, 0));

      const bCurve = new THREE.CatmullRomCurve3([p0, p1, p2], false, 'centripetal', 0.5);
      const bFrames = buildSpineFrames(bCurve, bRings);

      const bPos = new Float32Array(bRings * bCols * 3);
      const bUv = new Float32Array(bRings * bCols * 2);
      const bCol = new Float32Array(bRings * bCols * 3);
      let bp = 0;
      let bu = 0;
      let bc = 0;

      for (let i = 0; i < bRings; i++) {
        const uB = i / bTubSegs;
        const fr = bFrames[i];
        const collarFlare = Math.exp(-uB * 5.8) * 0.42;
        const rB = Math.max(
          0.024,
          bBaseR * (THREE.MathUtils.lerp(1.0, 0.46, Math.pow(uB, 0.84)) + collarFlare)
        );
        const tipProx = Math.pow(uB, 3.2);

        for (let j = 0; j < bCols; j++) {
          const frac = j === bRadSegs ? 0 : j / bRadSegs;
          const th = frac * Math.PI * 2;
          const rx = fr.N.x * Math.cos(th) + fr.B.x * Math.sin(th);
          const ry = fr.N.y * Math.cos(th) + fr.B.y * Math.sin(th);
          const rz = fr.N.z * Math.cos(th) + fr.B.z * Math.sin(th);

          const gnarlR = rB * (1 + 0.07 * Math.sin(th * 3 + uB * 5 + bIdx * 1.9));
          const flatNotch = Math.tanh(Math.sin(th * 2 + bIdx * 1.7) * 3.0) * 0.28;
          const tipStep = roughness * tipProx * rB * flatNotch;

          bPos[bp++] = fr.center.x + rx * gnarlR + fr.T.x * tipStep;
          bPos[bp++] = fr.center.y + ry * gnarlR + fr.T.y * tipStep;
          bPos[bp++] = fr.center.z + rz * gnarlR + fr.T.z * tipStep;

          bUv[bu++] = (j / bRadSegs) * 1.4;
          bUv[bu++] = fr.arcLen * 0.72;

          const sh = THREE.MathUtils.lerp(0.76, 0.96, uB);
          bCol[bc++] = sh;
          bCol[bc++] = sh * 0.985;
          bCol[bc++] = sh * 0.96;
        }
      }

      const bIdxArr = new Uint32Array(bTubSegs * bRadSegs * 6);
      let bi = 0;
      for (let i = 0; i < bTubSegs; i++) {
        const rA = i * bCols;
        const rB = (i + 1) * bCols;
        const fr = bFrames[i];
        for (let j = 0; j < bRadSegs; j++) {
          const a = rA + j;
          const b0 = rB + j;
          const c = rB + j + 1;
          const d = rA + j + 1;
          const midTh = ((j + 0.5) / bRadSegs) * Math.PI * 2;
          const rx = fr.N.x * Math.cos(midTh) + fr.B.x * Math.sin(midTh);
          const ry = fr.N.y * Math.cos(midTh) + fr.B.y * Math.sin(midTh);
          const rz = fr.N.z * Math.cos(midTh) + fr.B.z * Math.sin(midTh);
          bi = writeOrientedTri(bIdxArr, bi, bPos, a, d, b0, rx, ry, rz);
          bi = writeOrientedTri(bIdxArr, bi, bPos, d, c, b0, rx, ry, rz);
        }
      }

      const bGeo = new THREE.BufferGeometry();
      bGeo.setAttribute('position', new THREE.BufferAttribute(bPos, 3));
      bGeo.setAttribute('uv', new THREE.BufferAttribute(bUv, 2));
      bGeo.setAttribute('color', new THREE.BufferAttribute(bCol, 3));
      bGeo.setIndex(new THREE.BufferAttribute(bIdxArr, 1));
      bGeo.computeVertexNormals();
      barkParts.push(bGeo);

      // Blunt end-grain cap at broken branch stub tip (verified outward tip normal)
      const capPos = new Float32Array((bCols + 1) * 3);
      const capUv = new Float32Array((bCols + 1) * 2);
      const capCol = new Float32Array((bCols + 1) * 3);
      const tipFrame = bFrames[bRings - 1];
      const tipC = tipFrame.center;
      capPos[0] = tipC.x;
      capPos[1] = tipC.y;
      capPos[2] = tipC.z;
      capUv[0] = 0.5;
      capUv[1] = 0.5;
      capCol[0] = 0.92;
      capCol[1] = 0.88;
      capCol[2] = 0.82;

      const lastRow = (bRings - 1) * bCols;
      for (let j = 0; j < bCols; j++) {
        const src = lastRow + j;
        const dst = j + 1;
        capPos[dst * 3] = bPos[src * 3];
        capPos[dst * 3 + 1] = bPos[src * 3 + 1];
        capPos[dst * 3 + 2] = bPos[src * 3 + 2];
        const th = (j === bRadSegs ? 0 : j / bRadSegs) * Math.PI * 2;
        capUv[dst * 2] = 0.5 + Math.cos(th) * 0.45;
        capUv[dst * 2 + 1] = 0.5 + Math.sin(th) * 0.45;
        capCol[dst * 3] = 0.92;
        capCol[dst * 3 + 1] = 0.88;
        capCol[dst * 3 + 2] = 0.82;
      }
      const capIdx = new Uint32Array(bRadSegs * 3);
      let cp = 0;
      for (let j = 0; j < bRadSegs; j++) {
        cp = writeOrientedTri(
          capIdx,
          cp,
          capPos,
          0,
          j + 1,
          j + 2,
          tipFrame.T.x,
          tipFrame.T.y,
          tipFrame.T.z
        );
      }
      const bCap = new THREE.BufferGeometry();
      bCap.setAttribute('position', new THREE.BufferAttribute(capPos, 3));
      bCap.setAttribute('uv', new THREE.BufferAttribute(capUv, 2));
      bCap.setAttribute('color', new THREE.BufferAttribute(capCol, 3));
      bCap.setIndex(new THREE.BufferAttribute(capIdx, 1));
      bCap.computeVertexNormals();
      endGrainParts.push(bCap);
    }
  }

  const mergedBark = mergeGeometryList(barkParts);
  const mergedEndGrain = mergeGeometryList(endGrainParts);

  // Rest flush on ground at y = 0
  mergedBark.computeBoundingBox();
  const minY = mergedBark.boundingBox ? mergedBark.boundingBox.min.y : -baseRadius;
  const liftY = -minY - 0.025;
  mergedBark.translate(0, liftY, 0);
  mergedEndGrain.translate(0, liftY, 0);
  innerHollowGeo.translate(0, liftY, 0);

  mergedBark.computeBoundingBox();
  mergedBark.computeBoundingSphere();
  mergedEndGrain.computeBoundingBox();
  mergedEndGrain.computeBoundingSphere();
  innerHollowGeo.computeBoundingBox();
  innerHollowGeo.computeBoundingSphere();

  const barkHex = opts?.barkHex ?? '#8F513D';
  const gruffTex = getSilvanGruffaloBarkTextures(barkHex, 512);
  gruffTex.map.wrapS = gruffTex.map.wrapT = THREE.RepeatWrapping;
  gruffTex.normalMap.wrapS = gruffTex.normalMap.wrapT = THREE.RepeatWrapping;
  gruffTex.roughnessMap.wrapS = gruffTex.roughnessMap.wrapT = THREE.RepeatWrapping;

  const barkMat = new THREE.MeshStandardMaterial({
    color: '#ffffff',
    map: gruffTex.map,
    normalMap: gruffTex.normalMap,
    normalScale: new THREE.Vector2(1.75, 1.75),
    roughnessMap: gruffTex.roughnessMap,
    roughness: 0.9,
    metalness: 0.02,
    vertexColors: true,
    envMapIntensity: 0.35,
  });

  const woodTex = getLogWoodTextures();
  const endGrainMat = new THREE.MeshStandardMaterial({
    color: '#ffffff',
    map: woodTex.endGrainMap,
    bumpMap: woodTex.endGrainBump,
    bumpScale: 0.055,
    vertexColors: true,
    roughness: 0.88,
    metalness: 0.02,
  });

  const group = new THREE.Group();
  group.name = 'GruffaloSculptedLog';

  const barkMesh = new THREE.Mesh(mergedBark, barkMat);
  barkMesh.name = 'GruffaloLogBark';
  barkMesh.castShadow = true;
  barkMesh.receiveShadow = true;
  barkMesh.userData.paintPart = 'branches';
  group.add(barkMesh);

  const endMesh = new THREE.Mesh(mergedEndGrain, endGrainMat);
  endMesh.name = 'GruffaloLogEndGrain';
  endMesh.castShadow = true;
  endMesh.receiveShadow = true;
  endMesh.userData.paintPart = 'branches';
  group.add(endMesh);

  if (!solidEnds) {
    const innerMat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      map: woodTex.innerHollowMap,
      bumpMap: woodTex.innerHollowBump,
      bumpScale: 0.06,
      vertexColors: true,
      roughness: 0.94,
      metalness: 0.01,
    });

    const innerMesh = new THREE.Mesh(innerHollowGeo, innerMat);
    innerMesh.name = 'GruffaloLogHollowInterior';
    innerMesh.castShadow = true;
    innerMesh.receiveShadow = true;
    innerMesh.userData.paintPart = 'branches';
    group.add(innerMesh);
  } else {
    innerHollowGeo.dispose();
  }

  return group;
}
