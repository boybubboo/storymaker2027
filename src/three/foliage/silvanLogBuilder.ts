import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { SilvanLogSliceConfig, SilvanOakParams, VisualStyleId } from '../../types/maker';
import { resolveSilvanLogSlice } from '../../data/canopyEnginePresets';
import { getTerrainTextureAtlas } from '../rendering/proceduralTextures';
import { buildMossLichenFilmGroup } from '../world/mossLichenPainter';
import {
  silvanFbm3D,
  type SilvanRuntimeSkeleton,
} from './silvanOakBuilder';

function clampNum(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function smoothstepNum(edge0: number, edge1: number, x: number): number {
  const t = clampNum((x - edge0) / (edge1 - edge0 || 1), 0, 1);
  return t * t * (3 - 2 * t);
}

function createMulberry32(seed: number): () => number {
  let s = seed | 0;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ============================================================================
// 1. PROCEDURAL END-GRAIN GROWTH RINGS & HOLLOW INTERIOR TIMBER TEXTURES
// ============================================================================

interface CachedLogWoodTextureSet {
  endGrainMap: THREE.CanvasTexture;
  endGrainBump: THREE.CanvasTexture;
  hollowInnerMap: THREE.CanvasTexture;
  hollowInnerBump: THREE.CanvasTexture;
}

let _cachedLogTextures: CachedLogWoodTextureSet | null = null;

function createEndGrainCanvasTextures(): { map: THREE.CanvasTexture; bump: THREE.CanvasTexture } {
  const size = 512;
  const colCanvas = document.createElement('canvas');
  colCanvas.width = size;
  colCanvas.height = size;
  const ctx = colCanvas.getContext('2d')!;

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bCtx = bumpCanvas.getContext('2d')!;

  const colImg = ctx.createImageData(size, size);
  const bumpImg = bCtx.createImageData(size, size);
  const cData = colImg.data;
  const bData = bumpImg.data;

  const half = size * 0.5;
  const rng = createMulberry32(9137);
  // Pre-bake 6 organic radial drying checks (heartwood splits)
  const checks: { angle: number; width: number; len: number; depth: number }[] = [];
  for (let i = 0; i < 6; i++) {
    checks.push({
      angle: (i / 6) * Math.PI * 2 + (rng() - 0.5) * 0.55,
      width: 0.012 + rng() * 0.022,
      len: 0.25 + rng() * 0.62,
      depth: 0.55 + rng() * 0.4,
    });
  }

  for (let y = 0; y < size; y++) {
    const dy = (y - half) / half;
    for (let x = 0; x < size; x++) {
      const dx = (x - half) / half;
      const dist = Math.hypot(dx, dy);
      const angle = Math.atan2(dy, dx);

      // Organic wobbly growth rings (not mechanical circles)
      const wobble =
        Math.sin(angle * 3.0 + 0.7) * 0.032 +
        Math.cos(angle * 5.0 - 1.1) * 0.018 +
        Math.sin(angle * 8.0 + dist * 6.0) * 0.009 +
        silvanFbm3D(dx * 3.4, dy * 3.4, 1.2, 2) * 0.045;
      const rOrganic = Math.max(0, dist + wobble);

      // Growth rings: warm earlywood + crisp darker latewood ridges
      const ringFreq = 26.0 + Math.sin(rOrganic * 9.0) * 3.2;
      const ringWave = Math.sin(rOrganic * ringFreq * Math.PI * 2 * 0.5);
      const latewood = smoothstepNum(0.32, 0.92, ringWave);
      const fineGrain =
        silvanFbm3D(dx * 16.0, dy * 16.0, 2.7, 2) * 0.5 + 0.5;

      // Heartwood (rich amber-brown center) -> sapwood (warm cream-oak outer ring) -> bark edge
      const heartMask = 1 - smoothstepNum(0.36, 0.72, rOrganic);
      const barkRimMask = smoothstepNum(0.88, 0.98, rOrganic);

      // Fine medullary rays radiating outward
      const rayVal = Math.pow(
        Math.max(0, Math.sin(angle * 46.0 + silvanFbm3D(dx * 5, dy * 5, 0.4, 1) * 1.4)),
        5.0
      );

      let r = 186 * (1 - heartMask) + 128 * heartMask;
      let g = 148 * (1 - heartMask) + 86 * heartMask;
      let b = 104 * (1 - heartMask) + 52 * heartMask;

      // Darken latewood bands
      const ringDark = 1 - latewood * 0.34;
      r *= ringDark;
      g *= ringDark * 0.97;
      b *= ringDark * 0.93;

      // Subtle ray & grain shimmer
      const grainMod = 0.91 + fineGrain * 0.16 + rayVal * 0.08;
      r *= grainMod;
      g *= grainMod;
      b *= grainMod;

      // Dark bark edge rim
      r = r * (1 - barkRimMask) + 64 * barkRimMask;
      g = g * (1 - barkRimMask) + 46 * barkRimMask;
      b = b * (1 - barkRimMask) + 34 * barkRimMask;

      let bump = 132 - latewood * 36 + (fineGrain - 0.5) * 34 + rayVal * 16;

      // Radial drying checks / cracks
      let crackDark = 0;
      for (let c = 0; c < checks.length; c++) {
        const ch = checks[c];
        if (dist > ch.len) continue;
        let da = Math.abs(angle - ch.angle);
        if (da > Math.PI) da = Math.PI * 2 - da;
        // Slight meander along radial crack
        const meander = Math.sin(dist * 14.0 + c * 2.1) * 0.008;
        const w = ch.width * (1 - dist / (ch.len * 1.15)) + 0.003;
        const dLine = Math.abs(da + meander);
        if (dLine < w) {
          const k = (1 - dLine / w) * ch.depth;
          crackDark = Math.max(crackDark, k);
        }
      }
      if (crackDark > 0.01) {
        const f = 1 - crackDark * 0.78;
        r *= f;
        g *= f;
        b *= f;
        bump -= crackDark * 110;
      }

      // Pith center dot
      if (dist < 0.045) {
        const pith = 1 - dist / 0.045;
        r *= 1 - pith * 0.45;
        g *= 1 - pith * 0.48;
        b *= 1 - pith * 0.5;
        bump -= pith * 45;
      }

      const idx = (y * size + x) * 4;
      cData[idx] = clampNum(Math.round(r), 0, 255);
      cData[idx + 1] = clampNum(Math.round(g), 0, 255);
      cData[idx + 2] = clampNum(Math.round(b), 0, 255);
      cData[idx + 3] = 255;

      const bv = clampNum(Math.round(bump), 0, 255);
      bData[idx] = bv;
      bData[idx + 1] = bv;
      bData[idx + 2] = bv;
      bData[idx + 3] = 255;
    }
  }

  ctx.putImageData(colImg, 0, 0);
  bCtx.putImageData(bumpImg, 0, 0);

  const map = new THREE.CanvasTexture(colCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.ClampToEdgeWrapping;
  map.wrapT = THREE.ClampToEdgeWrapping;
  map.anisotropy = 4;
  map.needsUpdate = true;

  const bump = new THREE.CanvasTexture(bumpCanvas);
  bump.wrapS = THREE.ClampToEdgeWrapping;
  bump.wrapT = THREE.ClampToEdgeWrapping;
  bump.needsUpdate = true;

  return { map, bump };
}

function createHollowInnerCanvasTextures(): { map: THREE.CanvasTexture; bump: THREE.CanvasTexture } {
  const size = 512;
  const colCanvas = document.createElement('canvas');
  colCanvas.width = size;
  colCanvas.height = size;
  const ctx = colCanvas.getContext('2d')!;

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bCtx = bumpCanvas.getContext('2d')!;

  const colImg = ctx.createImageData(size, size);
  const bumpImg = bCtx.createImageData(size, size);
  const cData = colImg.data;
  const bData = bumpImg.data;

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      // Seamless periodic angular sampling along u
      const ang = u * Math.PI * 2;
      const cx = Math.cos(ang);
      const cy = Math.sin(ang);

      // Fibrous longitudinal decayed heartwood grain
      const fibers =
        silvanFbm3D(cx * 5.2, cy * 5.2, v * 2.2, 3) * 0.55 +
        silvanFbm3D(cx * 14.0, cy * 14.0, v * 4.5, 2) * 0.35;
      const rotPatches = silvanFbm3D(cx * 2.1 + 4.0, cy * 2.1 - 3.0, v * 3.1, 2);
      const streaks = Math.sin(ang * 18.0 + fibers * 4.8) * 0.5 + 0.5;

      const lightMix = clampNum(0.42 + fibers * 0.45 + streaks * 0.16, 0, 1);
      const rotDark = smoothstepNum(-0.15, 0.55, rotPatches) * 0.45;

      // Dark weathered umber & warm fibrous heartwood inside the hollow log
      let r = (74 + lightMix * 56) * (1 - rotDark);
      let g = (52 + lightMix * 38) * (1 - rotDark);
      let b = (36 + lightMix * 24) * (1 - rotDark);

      const bump = clampNum(115 + fibers * 70 + (streaks - 0.5) * 44 - rotDark * 40, 0, 255);

      const idx = (y * size + x) * 4;
      cData[idx] = clampNum(Math.round(r), 0, 255);
      cData[idx + 1] = clampNum(Math.round(g), 0, 255);
      cData[idx + 2] = clampNum(Math.round(b), 0, 255);
      cData[idx + 3] = 255;

      const bv = Math.round(bump);
      bData[idx] = bv;
      bData[idx + 1] = bv;
      bData[idx + 2] = bv;
      bData[idx + 3] = 255;
    }
  }

  ctx.putImageData(colImg, 0, 0);
  bCtx.putImageData(bumpImg, 0, 0);

  const map = new THREE.CanvasTexture(colCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.anisotropy = 4;
  map.needsUpdate = true;

  const bump = new THREE.CanvasTexture(bumpCanvas);
  bump.wrapS = THREE.RepeatWrapping;
  bump.wrapT = THREE.RepeatWrapping;
  bump.needsUpdate = true;

  return { map, bump };
}

export function getSilvanLogWoodTextures(): CachedLogWoodTextureSet {
  if (_cachedLogTextures) return _cachedLogTextures;
  const end = createEndGrainCanvasTextures();
  const inner = createHollowInnerCanvasTextures();
  _cachedLogTextures = {
    endGrainMap: end.map,
    endGrainBump: end.bump,
    hollowInnerMap: inner.map,
    hollowInnerBump: inner.bump,
  };
  return _cachedLogTextures;
}

// ============================================================================
// 2. SHARED TRUNK PROFILE EVALUATION (MATCHES STANDING SILVAN TRUNK)
// ============================================================================

export function evaluateSilvanTrunkRadiusAt(
  skeleton: SilvanRuntimeSkeleton,
  params: SilvanOakParams,
  t: number
): number {
  const tc = clampNum(t, 0, 1);
  const baseR = skeleton.trunk.baseRadius;
  const topR = skeleton.trunk.topRadius;
  const rootFlare = params.rootFlare;

  let r = THREE.MathUtils.lerp(baseR, topR, Math.pow(tc, 0.78));
  const collarLength = 0.34;
  const collarFlare = 0.42 * rootFlare;
  if (tc < collarLength) {
    const f = 1 - tc / collarLength;
    r *= 1 + collarFlare * f * f;
  }
  const crownSwell = Math.exp(-Math.pow((tc - 0.84) / 0.18, 2)) * 0.14;
  r *= 1 + crownSwell;
  return Math.max(0.06, r);
}

interface EndSplitPattern {
  angles: number[];
  widths: number[];
  depths: number[];
  splinterPhaseA: number;
  splinterPhaseB: number;
  splinterFreqA: number;
  splinterFreqB: number;
}

function buildEndSplitPattern(seed: number): EndSplitPattern {
  const rng = createMulberry32(seed);
  const count = 3 + Math.floor(rng() * 3); // 3..5 natural radial splits
  const angles: number[] = [];
  const widths: number[] = [];
  const depths: number[] = [];
  for (let i = 0; i < count; i++) {
    angles.push((i / count) * Math.PI * 2 + (rng() - 0.5) * 0.75);
    widths.push(0.14 + rng() * 0.16);
    depths.push(0.55 + rng() * 0.45);
  }
  return {
    angles,
    widths,
    depths,
    splinterPhaseA: rng() * Math.PI * 2,
    splinterPhaseB: rng() * Math.PI * 2,
    splinterFreqA: 3 + Math.floor(rng() * 3),
    splinterFreqB: 6 + Math.floor(rng() * 4),
  };
}

function evalEndSplitOffset(
  theta: number,
  pattern: EndSplitPattern,
  endSplits: number
): { axialJitter: number; notchCut: number } {
  if (endSplits <= 0.005) {
    return { axialJitter: 0, notchCut: 0 };
  }
  // Jagged wood-grain splinter tongues along the tangent
  const waveA = Math.sin(theta * pattern.splinterFreqA + pattern.splinterPhaseA);
  const waveB = Math.cos(theta * pattern.splinterFreqB - pattern.splinterPhaseB);
  const sawTooth = Math.sin(theta * (pattern.splinterFreqB + 3) + pattern.splinterPhaseA * 1.7);
  const axialJitter = (waveA * 0.52 + waveB * 0.32 + sawTooth * 0.16) * endSplits;

  // V-shaped radial split notches cut inward from the log end
  let notchCut = 0;
  for (let i = 0; i < pattern.angles.length; i++) {
    let da = Math.abs(theta - pattern.angles[i]);
    if (da > Math.PI) da = Math.PI * 2 - da;
    const halfW = pattern.widths[i] * (0.65 + 0.5 * endSplits);
    if (da < halfW) {
      const k = Math.pow(1 - da / halfW, 1.55) * pattern.depths[i] * endSplits;
      notchCut = Math.max(notchCut, k);
    }
  }
  return { axialJitter, notchCut };
}

function buildParallelTransportFrames(
  curve: THREE.CatmullRomCurve3,
  tValues: number[]
): {
  centers: THREE.Vector3[];
  tangents: THREE.Vector3[];
  normals: THREE.Vector3[];
  binormals: THREE.Vector3[];
  arcLengths: number[];
} {
  const count = tValues.length;
  const centers: THREE.Vector3[] = [];
  const tangents: THREE.Vector3[] = [];
  const normals: THREE.Vector3[] = [];
  const binormals: THREE.Vector3[] = [];
  const arcLengths: number[] = [0];

  for (let i = 0; i < count; i++) {
    const t = clampNum(tValues[i], 0, 1);
    const p = curve.getPoint(t);
    const tan = curve.getTangent(t).normalize();
    centers.push(p);
    tangents.push(tan);
    if (i > 0) {
      arcLengths.push(arcLengths[i - 1] + p.distanceTo(centers[i - 1]));
    }
  }

  const refAxis = Math.abs(tangents[0].y) < 0.92
    ? new THREE.Vector3(0, 1, 0)
    : new THREE.Vector3(1, 0, 0);
  const n0 = new THREE.Vector3().crossVectors(refAxis, tangents[0]).normalize();
  const b0 = new THREE.Vector3().crossVectors(tangents[0], n0).normalize();
  normals.push(n0);
  binormals.push(b0);

  const axis = new THREE.Vector3();
  const quat = new THREE.Quaternion();
  for (let i = 1; i < count; i++) {
    const prevT = tangents[i - 1];
    const currT = tangents[i];
    const nextN = normals[i - 1].clone();
    axis.crossVectors(prevT, currT);
    const sinA = axis.length();
    if (sinA > 1e-5) {
      axis.divideScalar(sinA);
      const angle = Math.acos(clampNum(prevT.dot(currT), -1, 1));
      quat.setFromAxisAngle(axis, angle);
      nextN.applyQuaternion(quat);
    }
    nextN.addScaledVector(currT, -nextN.dot(currT)).normalize();
    const nextB = new THREE.Vector3().crossVectors(currT, nextN).normalize();
    normals.push(nextN);
    binormals.push(nextB);
  }

  return { centers, tangents, normals, binormals, arcLengths };
}

function attachDefaultPaintHsv(geo: THREE.BufferGeometry): THREE.BufferGeometry {
  const count = geo.attributes.position.count;
  if (!geo.attributes.aPaintHsv) {
    geo.setAttribute('aPaintHsv', new THREE.BufferAttribute(new Float32Array(count * 3), 3));
  }
  return geo;
}

// ============================================================================
// 3. SILVAN SLICED LOG GEOMETRY & MESH BUILDER
// ============================================================================

export interface SilvanLogBranchStubMeta {
  id: string;
  label: string;
  /** Visible stub spline points in final grounded log-local space */
  curvePoints: THREE.Vector3[];
  baseRadius: number;
  /** Current kept length fraction (0 = removed flush, 0.02..1 = fraction along bough) */
  currentLength: number;
  /** True when currently trimmed flush / removed */
  isRemoved: boolean;
  /** True when explicitly overridden in stubCuts */
  isCustomCut: boolean;
  /** End parameter along the original bough spline */
  maxStubT: number;
}

export interface SilvanBranchCutHit {
  stubId: string;
  label: string;
  /** Proposed new length fraction (0..1) if the user clicks here */
  newLengthFrac: number;
  /** Position along the currently visible stub curve (0..1) */
  uVisible: number;
}

export interface BuiltSilvanSlicedLogResult {
  group: THREE.Group;
  woodTris: number;
  logLength: number;
  logHeight: number;
  branchStubs: SilvanLogBranchStubMeta[];
}

export function buildSilvanSlicedLogGroup(options: {
  skeleton: SilvanRuntimeSkeleton;
  params: SilvanOakParams;
  barkMat: THREE.Material;
  style: VisualStyleId;
  detail: 'studio' | 'forest';
}): BuiltSilvanSlicedLogResult {
  const { skeleton, params, barkMat, style, detail } = options;
  const slice: SilvanLogSliceConfig = resolveSilvanLogSlice(params.logSlice);
  const isForest = detail === 'forest';

  const t0 = Math.min(slice.cutStartT, slice.cutEndT);
  const t1 = Math.max(slice.cutStartT, slice.cutEndT);
  const safeT1 = Math.max(t0 + 0.08, Math.min(0.99, t1));
  const safeT0 = Math.max(0.01, Math.min(safeT1 - 0.08, t0));

  const trunkCurve = new THREE.CatmullRomCurve3(
    skeleton.trunk.points,
    false,
    'centripetal',
    0.5
  );

  const tubularSegments = isForest ? 20 : 34;
  const radialSegments = isForest ? 18 : 28;
  const rings = tubularSegments + 1;
  const cols = radialSegments + 1;

  const tValues: number[] = [];
  for (let i = 0; i < rings; i++) {
    const u = i / tubularSegments;
    tValues.push(THREE.MathUtils.lerp(safeT0, safeT1, u));
  }

  const frames = buildParallelTransportFrames(trunkCurve, tValues);
  const totalSpanLen = Math.max(0.45, frames.arcLengths[rings - 1]);

  const seedBase = (slice.splitSeed ?? 407) + skeleton.seed * 7;
  const splitStart = buildEndSplitPattern(seedBase + 11);
  const splitEnd = buildEndSplitPattern(seedBase + 73);

  const gnarl = params.gnarl;
  const twist = params.twist;
  const rootFlare = params.rootFlare;
  const fluteCount = skeleton.trunk.fluteCount;
  const flutePhase = skeleton.trunk.flutePhase;
  const fluteDepth = 0.24 * rootFlare;
  const seedOffset = skeleton.seed * 0.001;
  const burls = skeleton.burls;
  const endTaper = clampNum(slice.endTaper ?? 0, -0.55, 0.55);
  const knotStrength = clampNum(slice.knotStrength ?? 1.0, 0, 2.0);
  const extraKnotCount = clampNum(Math.round(slice.extraKnots ?? 0), 0, 8);
  const stubThickness = clampNum(slice.stubThickness ?? 1.0, 0.4, 1.8);
  const smallBranchCount = clampNum(Math.round(slice.smallBranchCount ?? 0), 0, 10);
  const lengthScale = clampNum(slice.lengthScale ?? 1.0, 0.4, 2.4);

  // Procedural extra knots/burls sculpted directly along the sliced log
  const extraKnotDefs: Array<{ u: number; theta: number; radU: number; radTheta: number; amp: number }> = [];
  if (extraKnotCount > 0 && knotStrength > 0.01) {
    const kRng = createMulberry32((slice.splitSeed ?? 407) * 73 + 19);
    for (let k = 0; k < extraKnotCount; k++) {
      extraKnotDefs.push({
        u: 0.12 + ((k + 0.5) / extraKnotCount) * 0.76 + (kRng() - 0.5) * 0.08,
        theta: kRng() * Math.PI * 2,
        radU: 0.055 + kRng() * 0.045,
        radTheta: 0.34 + kRng() * 0.24,
        amp: (0.14 + kRng() * 0.14) * knotStrength,
      });
    }
  }

  // Compute outer ring points & per-vertex radial directions so end caps & hollow walls match 100%
  const outerPositions = new Float32Array(rings * cols * 3);
  const outerUvs = new Float32Array(rings * cols * 2);
  const outerColors = new Float32Array(rings * cols * 3);
  const outerRadii = new Float32Array(rings * cols);
  const outerAxialShift = new Float32Array(rings * cols);

  const avgR =
    (evaluateSilvanTrunkRadiusAt(skeleton, params, safeT0) +
      evaluateSilvanTrunkRadiusAt(skeleton, params, safeT1)) *
    0.5;
  const uRepeats = Math.max(1, Math.round(avgR * 3.1 * 1.15));

  const _radialDir = new THREE.Vector3();
  const _pos = new THREE.Vector3();

  let vPtr = 0;
  let uvPtr = 0;
  let cPtr = 0;

  for (let i = 0; i < rings; i++) {
    const u = i / tubularSegments;
    const t = tValues[i];
    const center = frames.centers[i];
    const T = frames.tangents[i];
    const N = frames.normals[i];
    const B = frames.binormals[i];

    const rBaseRaw = evaluateSilvanTrunkRadiusAt(skeleton, params, t);
    const taperMult = clampNum(1 - endTaper * (u - 0.5) * 1.4, 0.32, 1.75);
    const rBase = Math.max(0.05, rBaseRaw * taperMult);
    const fluteFade = Math.exp(-t * 1.9);
    const twistAngle = 0.55 * twist * t * Math.PI * 2;
    const vCoord = frames.arcLengths[i] * 0.52;

    // Proximity weights for the two cut ends (0..1)
    const startProx = Math.pow(1 - u, 2.35);
    const endProx = Math.pow(u, 2.35);
    const splitStartProx = Math.pow(1 - u, 3.2);
    const splitEndProx = Math.pow(u, 3.2);

    for (let j = 0; j < cols; j++) {
      const frac = j === radialSegments ? 0 : j / radialSegments;
      const theta = frac * Math.PI * 2;
      const twistedTheta = theta + twistAngle;
      const cosT = Math.cos(theta);
      const sinT = Math.sin(theta);

      _radialDir.set(
        N.x * cosT + B.x * sinT,
        N.y * cosT + B.y * sinT,
        N.z * cosT + B.z * sinT
      );

      let localR = rBase;
      let creviceMask = 0;

      // 1. Original Silvan buttress fluting
      if (fluteFade > 0.002 && fluteDepth > 0) {
        const primaryWave = Math.cos(fluteCount * twistedTheta + flutePhase);
        const harmonicA = 0.42 * Math.cos((fluteCount - 2) * twistedTheta - flutePhase * 0.65);
        const harmonicB = 0.22 * Math.sin((fluteCount + 3) * twistedTheta + flutePhase * 1.3);
        const combined = clampNum((primaryWave + harmonicA + harmonicB) / 1.64, -1, 1);
        const ridge =
          combined > 0 ? Math.pow(combined, 0.85) : -Math.pow(-combined, 1.15) * 0.82;
        localR *= 1 + fluteDepth * fluteFade * ridge;
        if (combined < 0) creviceMask = Math.max(creviceMask, -combined * fluteFade);
      }

      // 2. Original Silvan spiral gnarl ribs
      const gnarlRibAmp = 0.075 * gnarl;
      if (gnarlRibAmp > 0) {
        const rib =
          Math.sin(3 * twistedTheta + t * 4.5 + seedOffset) * 0.65 +
          Math.cos(5 * twistedTheta - t * 3.0 + seedOffset * 1.7) * 0.35;
        localR *= 1 + gnarlRibAmp * rib * (1 - 0.55 * t);
        if (rib < -0.25) creviceMask = Math.max(creviceMask, (-rib - 0.25) * 0.5);
      }

      // 3. Original Silvan 3D FBM bark roughness
      _pos.copy(center).addScaledVector(_radialDir, localR);
      const barkNoiseAmp = 0.1 + 0.05 * gnarl;
      const n = silvanFbm3D(
        _pos.x * 1.45 + seedOffset * 13.7,
        _pos.y * 1.45 * 0.85,
        _pos.z * 1.45 - seedOffset * 7.3,
        2
      );
      localR *= 1 + barkNoiseAmp * n;
      if (n < 0) creviceMask = Math.max(creviceMask, -n * 0.45);

      // 4. Original Silvan localized burls / knots (scaled by knotStrength)
      if (burls && burls.length > 0 && knotStrength > 0.01) {
        for (let b = 0; b < burls.length; b++) {
          const burl = burls[b];
          const dx = _pos.x - burl.pos.x;
          const dy = _pos.y - burl.pos.y;
          const dz = _pos.z - burl.pos.z;
          const dist2 = dx * dx + dy * dy + dz * dz;
          const r2 = burl.radius * burl.radius;
          if (dist2 < r2 * 2.6) {
            const falloff = Math.exp(-dist2 / (r2 * 0.55));
            const knotRipple =
              0.78 +
              0.35 *
                silvanFbm3D(
                  _pos.x * 4.5 + b * 5.1,
                  _pos.y * 4.5,
                  _pos.z * 4.5 - b * 3.7,
                  2
                );
            localR += burl.strength * knotStrength * falloff * knotRipple;
            creviceMask = Math.max(creviceMask, falloff * 0.28 * Math.min(1.4, knotStrength));
          }
        }
      }

      // 4b. Extra post-slice procedural knots / burls (raised woody collar + dark eye dimple)
      if (extraKnotDefs.length > 0) {
        for (let k = 0; k < extraKnotDefs.length; k++) {
          const kn = extraKnotDefs[k];
          const du = (u - kn.u) / kn.radU;
          let dTh = Math.abs(theta - kn.theta);
          if (dTh > Math.PI) dTh = Math.PI * 2 - dTh;
          const dtNorm = dTh / kn.radTheta;
          const d2 = du * du + dtNorm * dtNorm;
          if (d2 < 3.6) {
            const d = Math.sqrt(d2);
            // Outer raised bark collar + recessed knot eye at center
            const swell = Math.exp(-d2 * 0.85);
            const eyeDip = Math.exp(-d2 * 5.2) * 0.42;
            const ringWave = 0.88 + 0.22 * Math.sin(d * 7.5 + k * 2.3);
            localR += rBase * kn.amp * (swell * ringWave - eyeDip);
            creviceMask = Math.max(creviceMask, eyeDip * 1.45 + swell * 0.22);
          }
        }
      }

      // 5. Log End Flare (slight organic outward flare at cut ends)
      if (slice.endFlare > 0.002) {
        const organicWave =
          0.78 +
          0.28 * Math.cos(theta * 4.0 + flutePhase) +
          0.16 * Math.sin(theta * 7.0 - flutePhase * 0.7);
        const flareAmt = (startProx + endProx) * slice.endFlare * organicWave;
        localR *= 1 + flareAmt;
      }

      // 6. Log End Splits & Jagged Splinters
      const s0 = evalEndSplitOffset(theta, splitStart, slice.endSplits);
      const s1 = evalEndSplitOffset(theta, splitEnd, slice.endSplits);

      // Radial split notch pulls bark slightly inward and darkens the fissure
      const notchTotal = s0.notchCut * splitStartProx + s1.notchCut * splitEndProx;
      if (notchTotal > 0.001) {
        localR *= 1 - clampNum(notchTotal * 0.22, 0, 0.28);
        creviceMask = Math.max(creviceMask, notchTotal * 0.95);
      }

      // Axial splinter tongues extend/retract along tangent at the ends
      const maxSplinterLen = Math.min(totalSpanLen * 0.16, rBase * 0.55);
      const axialDelta =
        (-s0.axialJitter * splitStartProx + s1.axialJitter * splitEndProx) * maxSplinterLen +
        (s0.notchCut * splitStartProx - s1.notchCut * splitEndProx) * maxSplinterLen * 0.85;

      localR = Math.max(localR, 0.04);
      outerRadii[i * cols + j] = localR;
      outerAxialShift[i * cols + j] = axialDelta;

      _pos.copy(center).addScaledVector(_radialDir, localR).addScaledVector(T, axialDelta);

      outerPositions[vPtr++] = _pos.x;
      outerPositions[vPtr++] = _pos.y;
      outerPositions[vPtr++] = _pos.z;

      const uCoord =
        (j / radialSegments) * uRepeats + (twistAngle / (Math.PI * 2)) * uRepeats * 0.42;
      outerUvs[uvPtr++] = uCoord;
      outerUvs[uvPtr++] = vCoord;

      const valleyDarken = 1 - clampNum(creviceMask, 0, 1) * 0.46;
      const shade = clampNum(0.92 * valleyDarken, 0.34, 1.04);
      outerColors[cPtr++] = shade;
      outerColors[cPtr++] = shade * 0.985;
      outerColors[cPtr++] = shade * 0.96;
    }
  }

  // Outer bark indices
  const outerIndices = new Uint32Array(tubularSegments * radialSegments * 6);
  let idxPtr = 0;
  for (let i = 0; i < tubularSegments; i++) {
    const rowA = i * cols;
    const rowB = (i + 1) * cols;
    for (let j = 0; j < radialSegments; j++) {
      const a = rowA + j;
      const b = rowB + j;
      const c = rowB + j + 1;
      const d = rowA + j + 1;
      outerIndices[idxPtr++] = a;
      outerIndices[idxPtr++] = d;
      outerIndices[idxPtr++] = b;
      outerIndices[idxPtr++] = d;
      outerIndices[idxPtr++] = c;
      outerIndices[idxPtr++] = b;
    }
  }

  const outerBarkGeo = new THREE.BufferGeometry();
  outerBarkGeo.setAttribute('position', new THREE.BufferAttribute(outerPositions, 3));
  outerBarkGeo.setAttribute('uv', new THREE.BufferAttribute(outerUvs, 2));
  outerBarkGeo.setAttribute('color', new THREE.BufferAttribute(outerColors, 3));
  outerBarkGeo.setIndex(new THREE.BufferAttribute(outerIndices, 1));
  outerBarkGeo.computeVertexNormals();
  // Weld seam normals along j = 0 and j = radialSegments
  const outerNorm = outerBarkGeo.attributes.normal as THREE.BufferAttribute;
  for (let i = 0; i < rings; i++) {
    const i0 = i * cols;
    const iLast = i0 + radialSegments;
    const nx = outerNorm.getX(i0) + outerNorm.getX(iLast);
    const ny = outerNorm.getY(i0) + outerNorm.getY(iLast);
    const nz = outerNorm.getZ(i0) + outerNorm.getZ(iLast);
    const len = Math.hypot(nx, ny, nz) || 1;
    outerNorm.setXYZ(i0, nx / len, ny / len, nz / len);
    outerNorm.setXYZ(iLast, nx / len, ny / len, nz / len);
  }
  outerNorm.needsUpdate = true;

  const barkParts: THREE.BufferGeometry[] = [outerBarkGeo];
  const endGrainParts: THREE.BufferGeometry[] = [];
  const hollowInnerParts: THREE.BufferGeometry[] = [];

  // ============================================================================
  // 3B. SOLID END-GRAIN CAPS OR HOLLOW CAVITY + ANNULAR END RIMS
  // ============================================================================
  const isHollow = slice.hollowness > 0.04;
  const isThroughHollow = slice.hollowness >= 0.52;
  const wallFrac = clampNum(slice.wallThickness, 0.12, 0.48);

  const buildSolidEndCap = (ringIndex: number, flipWinding: boolean): THREE.BufferGeometry => {
    const center = frames.centers[ringIndex];
    const T = frames.tangents[ringIndex];
    const capVerts = cols + 1;
    const pos = new Float32Array(capVerts * 3);
    const uvs = new Float32Array(capVerts * 2);
    const col = new Float32Array(capVerts * 3);

    // Center pith vertex (slightly recessed on split ends for authentic depth)
    const pithShift = (flipWinding ? 1 : -1) * slice.endSplits * 0.035;
    pos[0] = center.x + T.x * pithShift;
    pos[1] = center.y + T.y * pithShift;
    pos[2] = center.z + T.z * pithShift;
    uvs[0] = 0.5;
    uvs[1] = 0.5;
    col[0] = 0.92;
    col[1] = 0.89;
    col[2] = 0.85;

    for (let j = 0; j < cols; j++) {
      const srcIdx = ringIndex * cols + j;
      const vx = outerPositions[srcIdx * 3];
      const vy = outerPositions[srcIdx * 3 + 1];
      const vz = outerPositions[srcIdx * 3 + 2];
      const dst = j + 1;
      pos[dst * 3] = vx;
      pos[dst * 3 + 1] = vy;
      pos[dst * 3 + 2] = vz;

      const frac = j === radialSegments ? 0 : j / radialSegments;
      const theta = frac * Math.PI * 2;
      uvs[dst * 2] = 0.5 + Math.cos(theta) * 0.46;
      uvs[dst * 2 + 1] = 0.5 + Math.sin(theta) * 0.46;
      col[dst * 3] = 0.95;
      col[dst * 3 + 1] = 0.92;
      col[dst * 3 + 2] = 0.88;
    }

    const ind = new Uint32Array(radialSegments * 3);
    let p = 0;
    for (let j = 0; j < radialSegments; j++) {
      if (flipWinding) {
        ind[p++] = 0;
        ind[p++] = j + 2;
        ind[p++] = j + 1;
      } else {
        ind[p++] = 0;
        ind[p++] = j + 1;
        ind[p++] = j + 2;
      }
    }

    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.setIndex(new THREE.BufferAttribute(ind, 1));
    g.computeVertexNormals();
    return g;
  };

  if (!isHollow) {
    endGrainParts.push(buildSolidEndCap(0, true));
    endGrainParts.push(buildSolidEndCap(rings - 1, false));
  } else {
    // Inner radius fraction scales smoothly with wallThickness & hollowness
    const cavityOpenness = smoothstepNum(0.04, 0.55, slice.hollowness);
    const maxInnerRatio = clampNum(1 - wallFrac, 0.36, 0.86);
    const innerRatio = THREE.MathUtils.lerp(0.32, maxInnerRatio, cavityOpenness);

    // Helper to evaluate an inner wall point at (ringIndex, colIndex)
    const evalInnerPoint = (i: number, j: number, radiusScale: number, out: THREE.Vector3) => {
      const center = frames.centers[i];
      const T = frames.tangents[i];
      const N = frames.normals[i];
      const B = frames.binormals[i];
      const frac = j === radialSegments ? 0 : j / radialSegments;
      const theta = frac * Math.PI * 2;
      const cosT = Math.cos(theta);
      const sinT = Math.sin(theta);
      const rOuter = outerRadii[i * cols + j];
      // Subtle organic interior irregularity so the hollow cavity feels rotted, not drilled
      const rotWobble =
        1 +
        0.09 * Math.sin(theta * 3.0 + i * 0.25 + seedBase) +
        0.06 * Math.cos(theta * 5.0 - i * 0.18);
      const rIn = Math.max(0.025, rOuter * innerRatio * radiusScale * rotWobble);
      const axShift = outerAxialShift[i * cols + j] * 0.72;
      out
        .set(
          center.x + (N.x * cosT + B.x * sinT) * rIn + T.x * axShift,
          center.y + (N.y * cosT + B.y * sinT) * rIn + T.y * axShift,
          center.z + (N.z * cosT + B.z * sinT) * rIn + T.z * axShift
        );
    };

    // Annular end-grain rim connecting outer bark lip to inner hollow lip
    const buildAnnularRim = (ringIndex: number, flipWinding: boolean): THREE.BufferGeometry => {
      const pos = new Float32Array(cols * 2 * 3);
      const uvs = new Float32Array(cols * 2 * 2);
      const col = new Float32Array(cols * 2 * 3);
      const tmpIn = new THREE.Vector3();

      for (let j = 0; j < cols; j++) {
        const srcIdx = ringIndex * cols + j;
        const frac = j === radialSegments ? 0 : j / radialSegments;
        const theta = frac * Math.PI * 2;
        const cosT = Math.cos(theta);
        const sinT = Math.sin(theta);

        // Outer ring vertex (index j)
        pos[j * 3] = outerPositions[srcIdx * 3];
        pos[j * 3 + 1] = outerPositions[srcIdx * 3 + 1];
        pos[j * 3 + 2] = outerPositions[srcIdx * 3 + 2];
        uvs[j * 2] = 0.5 + cosT * 0.47;
        uvs[j * 2 + 1] = 0.5 + sinT * 0.47;
        col[j * 3] = 0.94;
        col[j * 3 + 1] = 0.91;
        col[j * 3 + 2] = 0.87;

        // Inner ring vertex (index cols + j)
        evalInnerPoint(ringIndex, j, 1.0, tmpIn);
        const inIdx = cols + j;
        pos[inIdx * 3] = tmpIn.x;
        pos[inIdx * 3 + 1] = tmpIn.y;
        pos[inIdx * 3 + 2] = tmpIn.z;
        const uvInR = 0.47 * innerRatio;
        uvs[inIdx * 2] = 0.5 + cosT * uvInR;
        uvs[inIdx * 2 + 1] = 0.5 + sinT * uvInR;
        // Slightly darkened inner rim AO
        col[inIdx * 3] = 0.68;
        col[inIdx * 3 + 1] = 0.63;
        col[inIdx * 3 + 2] = 0.57;
      }

      const ind = new Uint32Array(radialSegments * 6);
      let p = 0;
      for (let j = 0; j < radialSegments; j++) {
        const o0 = j;
        const o1 = j + 1;
        const i0 = cols + j;
        const i1 = cols + j + 1;
        if (flipWinding) {
          ind[p++] = o0;
          ind[p++] = i0;
          ind[p++] = o1;
          ind[p++] = o1;
          ind[p++] = i0;
          ind[p++] = i1;
        } else {
          ind[p++] = o0;
          ind[p++] = o1;
          ind[p++] = i0;
          ind[p++] = o1;
          ind[p++] = i1;
          ind[p++] = i0;
        }
      }

      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      g.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
      g.setAttribute('color', new THREE.BufferAttribute(col, 3));
      g.setIndex(new THREE.BufferAttribute(ind, 1));
      g.computeVertexNormals();
      return g;
    };

    endGrainParts.push(buildAnnularRim(0, true));
    endGrainParts.push(buildAnnularRim(rings - 1, false));

    if (isThroughHollow) {
      // Continuous open hollow tunnel straight through the entire log
      const inPos = new Float32Array(rings * cols * 3);
      const inUvs = new Float32Array(rings * cols * 2);
      const inCol = new Float32Array(rings * cols * 3);
      const tmpIn = new THREE.Vector3();

      for (let i = 0; i < rings; i++) {
        const u = i / tubularSegments;
        // Ambient occlusion darkens deep inside the middle of the hollow tunnel
        const depthAo = 1 - Math.sin(u * Math.PI) * 0.56;
        const vCoord = frames.arcLengths[i] * 0.65;
        for (let j = 0; j < cols; j++) {
          evalInnerPoint(i, j, 1.0, tmpIn);
          const k = i * cols + j;
          inPos[k * 3] = tmpIn.x;
          inPos[k * 3 + 1] = tmpIn.y;
          inPos[k * 3 + 2] = tmpIn.z;
          inUvs[k * 2] = (j / radialSegments) * 2.0;
          inUvs[k * 2 + 1] = vCoord;
          inCol[k * 3] = depthAo;
          inCol[k * 3 + 1] = depthAo * 0.96;
          inCol[k * 3 + 2] = depthAo * 0.92;
        }
      }

      // Reversed winding so normals point inward into the hollow tunnel
      const inIdx = new Uint32Array(tubularSegments * radialSegments * 6);
      let p = 0;
      for (let i = 0; i < tubularSegments; i++) {
        const rowA = i * cols;
        const rowB = (i + 1) * cols;
        for (let j = 0; j < radialSegments; j++) {
          const a = rowA + j;
          const b = rowB + j;
          const c = rowB + j + 1;
          const d = rowA + j + 1;
          inIdx[p++] = a;
          inIdx[p++] = b;
          inIdx[p++] = d;
          inIdx[p++] = d;
          inIdx[p++] = b;
          inIdx[p++] = c;
        }
      }

      const tunnelGeo = new THREE.BufferGeometry();
      tunnelGeo.setAttribute('position', new THREE.BufferAttribute(inPos, 3));
      tunnelGeo.setAttribute('uv', new THREE.BufferAttribute(inUvs, 2));
      tunnelGeo.setAttribute('color', new THREE.BufferAttribute(inCol, 3));
      tunnelGeo.setIndex(new THREE.BufferAttribute(inIdx, 1));
      tunnelGeo.computeVertexNormals();
      hollowInnerParts.push(tunnelGeo);
    } else {
      // Partial hollow: deep organic cavities carved inward from both ends with a dark back pocket
      const pocketFrac = clampNum((slice.hollowness - 0.04) / 0.48, 0.12, 0.46);
      const pocketRings = Math.max(3, Math.round(tubularSegments * pocketFrac));

      const buildEndPocket = (fromStart: boolean): THREE.BufferGeometry => {
        const pRings = pocketRings + 1;
        const vertCount = pRings * cols + 1;
        const pPos = new Float32Array(vertCount * 3);
        const pUvs = new Float32Array(vertCount * 2);
        const pCol = new Float32Array(vertCount * 3);
        const tmpIn = new THREE.Vector3();

        for (let step = 0; step < pRings; step++) {
          const fracDepth = step / pocketRings; // 0 at mouth, 1 at deep back wall
          const ringIdx = fromStart
            ? Math.min(rings - 1, step)
            : Math.max(0, rings - 1 - step);
          const taper = 1 - Math.pow(fracDepth, 2.1) * 0.45;
          const ao = 1 - fracDepth * 0.72;
          const vCoord = fracDepth * totalSpanLen * pocketFrac * 0.7;

          for (let j = 0; j < cols; j++) {
            evalInnerPoint(ringIdx, j, taper, tmpIn);
            const k = step * cols + j;
            pPos[k * 3] = tmpIn.x;
            pPos[k * 3 + 1] = tmpIn.y;
            pPos[k * 3 + 2] = tmpIn.z;
            pUvs[k * 2] = (j / radialSegments) * 2.0;
            pUvs[k * 2 + 1] = vCoord;
            pCol[k * 3] = ao;
            pCol[k * 3 + 1] = ao * 0.95;
            pCol[k * 3 + 2] = ao * 0.9;
          }
        }

        // Back wall center vertex
        const backRingIdx = fromStart
          ? Math.min(rings - 1, pocketRings)
          : Math.max(0, rings - 1 - pocketRings);
        const backCenter = frames.centers[backRingIdx];
        const centerVertIdx = pRings * cols;
        pPos[centerVertIdx * 3] = backCenter.x;
        pPos[centerVertIdx * 3 + 1] = backCenter.y;
        pPos[centerVertIdx * 3 + 2] = backCenter.z;
        pUvs[centerVertIdx * 2] = 0.5;
        pUvs[centerVertIdx * 2 + 1] = 0.5;
        pCol[centerVertIdx * 3] = 0.22;
        pCol[centerVertIdx * 3 + 1] = 0.2;
        pCol[centerVertIdx * 3 + 2] = 0.18;

        const ind = new Uint32Array((pocketRings * radialSegments * 2 + radialSegments) * 3);
        let p = 0;
        for (let step = 0; step < pocketRings; step++) {
          const rowA = step * cols;
          const rowB = (step + 1) * cols;
          for (let j = 0; j < radialSegments; j++) {
            const a = rowA + j;
            const b = rowB + j;
            const c = rowB + j + 1;
            const d = rowA + j + 1;
            if (fromStart) {
              ind[p++] = a;
              ind[p++] = b;
              ind[p++] = d;
              ind[p++] = d;
              ind[p++] = b;
              ind[p++] = c;
            } else {
              ind[p++] = a;
              ind[p++] = d;
              ind[p++] = b;
              ind[p++] = d;
              ind[p++] = c;
              ind[p++] = b;
            }
          }
        }

        const lastRow = pocketRings * cols;
        for (let j = 0; j < radialSegments; j++) {
          if (fromStart) {
            ind[p++] = centerVertIdx;
            ind[p++] = lastRow + j + 1;
            ind[p++] = lastRow + j;
          } else {
            ind[p++] = centerVertIdx;
            ind[p++] = lastRow + j;
            ind[p++] = lastRow + j + 1;
          }
        }

        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.BufferAttribute(pPos, 3));
        g.setAttribute('uv', new THREE.BufferAttribute(pUvs, 2));
        g.setAttribute('color', new THREE.BufferAttribute(pCol, 3));
        g.setIndex(new THREE.BufferAttribute(ind, 1));
        g.computeVertexNormals();
        return g;
      };

      hollowInnerParts.push(buildEndPocket(true));
      hollowInnerParts.push(buildEndPocket(false));
    }
  }

  // ============================================================================
  // 3C. PRESERVED BRANCH STUBS & KNOTS ROOTED INSIDE [safeT0, safeT1]
  // ============================================================================
  interface RawStubEntry {
    id: string;
    label: string;
    rawCurvePoints: THREE.Vector3[];
    baseRadius: number;
    currentLength: number;
    isRemoved: boolean;
    isCustomCut: boolean;
    maxStubT: number;
  }
  const rawBranchStubs: RawStubEntry[] = [];
  const stubCutsMap = slice.stubCuts ?? {};

  if (skeleton.boughs.length > 0) {
    const stubTubSegs = isForest ? 7 : 12;
    const stubRadSegs = isForest ? 9 : 13;
    const stubCols = stubRadSegs + 1;
    const stubRings = stubTubSegs + 1;
    let branchOrder = 0;

    for (let b = 0; b < skeleton.boughs.length; b++) {
      const bough = skeleton.boughs[b];
      if (bough.attachT < safeT0 + 0.02 || bough.attachT > safeT1 - 0.02) continue;
      if (bough.points.length < 2) continue;

      branchOrder++;
      const hasOverride = typeof stubCutsMap[bough.id] === 'number';
      const lengthFrac = hasOverride
        ? clampNum(stubCutsMap[bough.id], 0, 1)
        : clampNum(slice.stubLength, 0, 1);

      const isRemoved = lengthFrac <= 0.015;
      const bCurve = new THREE.CatmullRomCurve3(bough.points, false, 'centripetal', 0.5);
      // Scale up to 92% of the original bough so users can cut long gnarled branches down cleanly
      const maxStubT = isRemoved ? 0 : clampNum(0.06 + lengthFrac * 0.86, 0.06, 0.92);

      const rawCurvePoints: THREE.Vector3[] = [];
      if (!isRemoved) {
        const sampleCount = 8;
        for (let k = 0; k <= sampleCount; k++) {
          rawCurvePoints.push(bCurve.getPoint((k / sampleCount) * maxStubT));
        }
      }

      rawBranchStubs.push({
        id: bough.id,
        label: `Branch ${branchOrder}`,
        rawCurvePoints,
        baseRadius: bough.baseRadius,
        currentLength: isRemoved ? 0 : lengthFrac,
        isRemoved,
        isCustomCut: hasOverride,
        maxStubT,
      });

      if (isRemoved) continue;

      const sT: number[] = [];
      for (let i = 0; i < stubRings; i++) {
        sT.push((i / stubTubSegs) * maxStubT);
      }
      const bFrames = buildParallelTransportFrames(bCurve, sT);

      const sPos = new Float32Array(stubRings * stubCols * 3);
      const sUv = new Float32Array(stubRings * stubCols * 2);
      const sCol = new Float32Array(stubRings * stubCols * 3);

      let sp = 0;
      let su = 0;
      let sc = 0;
      for (let i = 0; i < stubRings; i++) {
        const u = i / stubTubSegs;
        const center = bFrames.centers[i];
        const T = bFrames.tangents[i];
        const N = bFrames.normals[i];
        const B = bFrames.binormals[i];
        const tBough = sT[i];
        const rStub =
          bough.baseRadius *
          stubThickness *
          THREE.MathUtils.lerp(1.06, 0.36, Math.pow(tBough, 0.85));
        const tipProx = Math.pow(u, 3.0);

        for (let j = 0; j < stubCols; j++) {
          const frac = j === stubRadSegs ? 0 : j / stubRadSegs;
          const theta = frac * Math.PI * 2;
          const cosT = Math.cos(theta);
          const sinT = Math.sin(theta);
          const rx = N.x * cosT + B.x * sinT;
          const ry = N.y * cosT + B.y * sinT;
          const rz = N.z * cosT + B.z * sinT;

          const gnarlMod = 1 + 0.08 * Math.sin(theta * 3 + tBough * 4.5 + b * 2.1);
          const rNow = Math.max(0.024, rStub * gnarlMod);
          const jag =
            slice.endSplits *
            tipProx *
            rStub *
            0.35 *
            Math.sin(theta * 4 + b * 1.9);

          sPos[sp++] = center.x + rx * rNow + T.x * jag;
          sPos[sp++] = center.y + ry * rNow + T.y * jag;
          sPos[sp++] = center.z + rz * rNow + T.z * jag;
          sUv[su++] = (j / stubRadSegs) * 2.0;
          sUv[su++] = bFrames.arcLengths[i] * 0.65;
          const shade = THREE.MathUtils.lerp(0.76, 0.94, u);
          sCol[sc++] = shade;
          sCol[sc++] = shade * 0.98;
          sCol[sc++] = shade * 0.95;
        }
      }

      const sIdx = new Uint32Array(stubTubSegs * stubRadSegs * 6);
      let si = 0;
      for (let i = 0; i < stubTubSegs; i++) {
        const rowA = i * stubCols;
        const rowB = (i + 1) * stubCols;
        for (let j = 0; j < stubRadSegs; j++) {
          const a = rowA + j;
          const b0 = rowB + j;
          const c = rowB + j + 1;
          const d = rowA + j + 1;
          sIdx[si++] = a;
          sIdx[si++] = d;
          sIdx[si++] = b0;
          sIdx[si++] = d;
          sIdx[si++] = c;
          sIdx[si++] = b0;
        }
      }

      const stubGeo = new THREE.BufferGeometry();
      stubGeo.setAttribute('position', new THREE.BufferAttribute(sPos, 3));
      stubGeo.setAttribute('uv', new THREE.BufferAttribute(sUv, 2));
      stubGeo.setAttribute('color', new THREE.BufferAttribute(sCol, 3));
      stubGeo.setIndex(new THREE.BufferAttribute(sIdx, 1));
      stubGeo.computeVertexNormals();
      barkParts.push(stubGeo);

      // End-grain cap on the cut branch stub tip
      const capPos = new Float32Array((stubCols + 1) * 3);
      const capUv = new Float32Array((stubCols + 1) * 2);
      const capCol = new Float32Array((stubCols + 1) * 3);
      const tipC = bFrames.centers[stubRings - 1];
      capPos[0] = tipC.x;
      capPos[1] = tipC.y;
      capPos[2] = tipC.z;
      capUv[0] = 0.5;
      capUv[1] = 0.5;
      capCol[0] = 0.9;
      capCol[1] = 0.87;
      capCol[2] = 0.82;

      const lastRow = (stubRings - 1) * stubCols;
      for (let j = 0; j < stubCols; j++) {
        const src = lastRow + j;
        const dst = j + 1;
        capPos[dst * 3] = sPos[src * 3];
        capPos[dst * 3 + 1] = sPos[src * 3 + 1];
        capPos[dst * 3 + 2] = sPos[src * 3 + 2];
        const theta = (j === stubRadSegs ? 0 : j / stubRadSegs) * Math.PI * 2;
        capUv[dst * 2] = 0.5 + Math.cos(theta) * 0.45;
        capUv[dst * 2 + 1] = 0.5 + Math.sin(theta) * 0.45;
        capCol[dst * 3] = 0.92;
        capCol[dst * 3 + 1] = 0.89;
        capCol[dst * 3 + 2] = 0.85;
      }
      const capIdx = new Uint32Array(stubRadSegs * 3);
      let cp = 0;
      for (let j = 0; j < stubRadSegs; j++) {
        capIdx[cp++] = 0;
        capIdx[cp++] = j + 1;
        capIdx[cp++] = j + 2;
      }
      const stubCap = new THREE.BufferGeometry();
      stubCap.setAttribute('position', new THREE.BufferAttribute(capPos, 3));
      stubCap.setAttribute('uv', new THREE.BufferAttribute(capUv, 2));
      stubCap.setAttribute('color', new THREE.BufferAttribute(capCol, 3));
      stubCap.setIndex(new THREE.BufferAttribute(capIdx, 1));
      stubCap.computeVertexNormals();
      endGrainParts.push(stubCap);
    }
  }

  // 3C-2. Post-slice procedural small gnarled branch shoots along the log
  if (smallBranchCount > 0 && slice.stubLength > 0.02) {
    const sbRng = createMulberry32((slice.splitSeed ?? 407) * 193 + 57);
    const sbTubSegs = isForest ? 5 : 8;
    const sbRadSegs = isForest ? 7 : 10;
    const sbCols = sbRadSegs + 1;
    const sbRings = sbTubSegs + 1;

    for (let sIdx = 0; sIdx < smallBranchCount; sIdx++) {
      const uBranch = clampNum(
        0.12 + ((sIdx + 0.5) / smallBranchCount) * 0.76 + (sbRng() - 0.5) * 0.08,
        0.08,
        0.92
      );
      const ringIdx = Math.min(rings - 1, Math.max(0, Math.round(uBranch * tubularSegments)));
      const theta = sbRng() * Math.PI * 2;
      const center = frames.centers[ringIdx];
      const T = frames.tangents[ringIdx];
      const N = frames.normals[ringIdx];
      const B = frames.binormals[ringIdx];

      const outDir = new THREE.Vector3()
        .addScaledVector(N, Math.cos(theta))
        .addScaledVector(B, Math.sin(theta))
        .normalize();
      const baseTrunkR = evaluateSilvanTrunkRadiusAt(skeleton, params, tValues[ringIdx]) *
        clampNum(1 - endTaper * (uBranch - 0.5) * 1.4, 0.32, 1.75);

      const bLen =
        Math.max(0.28, baseTrunkR * (0.95 + sbRng() * 1.15)) *
        clampNum(slice.stubLength, 0.08, 1.0);
      const bBaseR = Math.max(0.032, baseTrunkR * (0.14 + sbRng() * 0.10) * stubThickness);
      const leanAlong = (sbRng() - 0.3) * 0.55;
      const bendSide = (sbRng() - 0.5) * 0.45;
      const sideDir = new THREE.Vector3().crossVectors(T, outDir).normalize();

      const p0 = center.clone().addScaledVector(outDir, baseTrunkR * 0.72);
      const p1 = center
        .clone()
        .addScaledVector(outDir, baseTrunkR * 0.92 + bLen * 0.48)
        .addScaledVector(T, bLen * leanAlong * 0.45)
        .addScaledVector(sideDir, bLen * bendSide * 0.35);
      const p2 = center
        .clone()
        .addScaledVector(outDir, baseTrunkR * 0.92 + bLen)
        .addScaledVector(T, bLen * leanAlong)
        .addScaledVector(sideDir, bLen * bendSide);

      const sbCurve = new THREE.CatmullRomCurve3([p0, p1, p2], false, 'centripetal', 0.5);
      const sbT: number[] = [];
      for (let i = 0; i < sbRings; i++) sbT.push(i / sbTubSegs);
      const sbFrames = buildParallelTransportFrames(sbCurve, sbT);

      const sbPos = new Float32Array(sbRings * sbCols * 3);
      const sbUv = new Float32Array(sbRings * sbCols * 2);
      const sbCol = new Float32Array(sbRings * sbCols * 3);
      let sp = 0;
      let su = 0;
      let sc = 0;

      for (let i = 0; i < sbRings; i++) {
        const u = i / sbTubSegs;
        const cPt = sbFrames.centers[i];
        const bT = sbFrames.tangents[i];
        const bN = sbFrames.normals[i];
        const bB = sbFrames.binormals[i];
        const rNow = Math.max(0.014, bBaseR * THREE.MathUtils.lerp(1.15, 0.32, Math.pow(u, 0.85)));
        const tipProx = Math.pow(u, 3.0);

        for (let j = 0; j < sbCols; j++) {
          const frac = j === sbRadSegs ? 0 : j / sbRadSegs;
          const th = frac * Math.PI * 2;
          const rx = bN.x * Math.cos(th) + bB.x * Math.sin(th);
          const ry = bN.y * Math.cos(th) + bB.y * Math.sin(th);
          const rz = bN.z * Math.cos(th) + bB.z * Math.sin(th);
          const jag = slice.endSplits * tipProx * rNow * 0.4 * Math.sin(th * 4 + sIdx * 1.7);

          sbPos[sp++] = cPt.x + rx * rNow + bT.x * jag;
          sbPos[sp++] = cPt.y + ry * rNow + bT.y * jag;
          sbPos[sp++] = cPt.z + rz * rNow + bT.z * jag;
          sbUv[su++] = (j / sbRadSegs) * 1.5;
          sbUv[su++] = sbFrames.arcLengths[i] * 0.9;
          const shade = THREE.MathUtils.lerp(0.72, 0.92, u);
          sbCol[sc++] = shade;
          sbCol[sc++] = shade * 0.98;
          sbCol[sc++] = shade * 0.95;
        }
      }

      const sbIdxArr = new Uint32Array(sbTubSegs * sbRadSegs * 6);
      let si = 0;
      for (let i = 0; i < sbTubSegs; i++) {
        const rowA = i * sbCols;
        const rowB = (i + 1) * sbCols;
        for (let j = 0; j < sbRadSegs; j++) {
          const a = rowA + j;
          const b0 = rowB + j;
          const c = rowB + j + 1;
          const d = rowA + j + 1;
          sbIdxArr[si++] = a;
          sbIdxArr[si++] = d;
          sbIdxArr[si++] = b0;
          sbIdxArr[si++] = d;
          sbIdxArr[si++] = c;
          sbIdxArr[si++] = b0;
        }
      }

      const sbGeo = new THREE.BufferGeometry();
      sbGeo.setAttribute('position', new THREE.BufferAttribute(sbPos, 3));
      sbGeo.setAttribute('uv', new THREE.BufferAttribute(sbUv, 2));
      sbGeo.setAttribute('color', new THREE.BufferAttribute(sbCol, 3));
      sbGeo.setIndex(new THREE.BufferAttribute(sbIdxArr, 1));
      sbGeo.computeVertexNormals();
      barkParts.push(sbGeo);

      // End-grain cap on small branch tip
      const tipCenter = sbFrames.centers[sbTubSegs];
      const tipCapPos = new Float32Array((sbRadSegs + 2) * 3);
      const tipCapUv = new Float32Array((sbRadSegs + 2) * 2);
      const tipCapCol = new Float32Array((sbRadSegs + 2) * 3);
      const tipCapIdx = new Uint32Array(sbRadSegs * 3);
      tipCapPos[0] = tipCenter.x;
      tipCapPos[1] = tipCenter.y;
      tipCapPos[2] = tipCenter.z;
      tipCapUv[0] = 0.5;
      tipCapUv[1] = 0.5;
      tipCapCol[0] = 0.96;
      tipCapCol[1] = 0.92;
      tipCapCol[2] = 0.85;
      const lastRow = sbTubSegs * sbCols;
      for (let j = 0; j <= sbRadSegs; j++) {
        const src = (lastRow + j) * 3;
        const dst = (j + 1) * 3;
        tipCapPos[dst] = sbPos[src];
        tipCapPos[dst + 1] = sbPos[src + 1];
        tipCapPos[dst + 2] = sbPos[src + 2];
        const th = (j / sbRadSegs) * Math.PI * 2;
        tipCapUv[(j + 1) * 2] = 0.5 + Math.cos(th) * 0.45;
        tipCapUv[(j + 1) * 2 + 1] = 0.5 + Math.sin(th) * 0.45;
        tipCapCol[dst] = 0.92;
        tipCapCol[dst + 1] = 0.88;
        tipCapCol[dst + 2] = 0.8;
      }
      for (let j = 0; j < sbRadSegs; j++) {
        tipCapIdx[j * 3] = 0;
        tipCapIdx[j * 3 + 1] = j + 1;
        tipCapIdx[j * 3 + 2] = j + 2;
      }
      const tipCapGeo = new THREE.BufferGeometry();
      tipCapGeo.setAttribute('position', new THREE.BufferAttribute(tipCapPos, 3));
      tipCapGeo.setAttribute('uv', new THREE.BufferAttribute(tipCapUv, 2));
      tipCapGeo.setAttribute('color', new THREE.BufferAttribute(tipCapCol, 3));
      tipCapGeo.setIndex(new THREE.BufferAttribute(tipCapIdx, 1));
      tipCapGeo.computeVertexNormals();
      endGrainParts.push(tipCapGeo);
    }
  }

  // Merge geometry parts cleanly
  const mergedBark =
    barkParts.length === 1
      ? barkParts[0]
      : (mergeGeometries(barkParts, false) ?? barkParts[0]);
  if (barkParts.length > 1) barkParts.forEach((g) => g.dispose());

  const mergedEndGrain =
    endGrainParts.length === 1
      ? endGrainParts[0]
      : (mergeGeometries(endGrainParts, false) ?? endGrainParts[0]);
  if (endGrainParts.length > 1) endGrainParts.forEach((g) => g.dispose());

  const mergedHollowInner =
    hollowInnerParts.length === 0
      ? null
      : hollowInnerParts.length === 1
      ? hollowInnerParts[0]
      : (mergeGeometries(hollowInnerParts, false) ?? hollowInnerParts[0]);
  if (hollowInnerParts.length > 1) hollowInnerParts.forEach((g) => g.dispose());

  // ============================================================================
  // 3D. LAY HORIZONTAL ON ITS SIDE + EXACT GROUND FLUSH (y = 0)
  // ============================================================================
  const pStart = frames.centers[0];
  const pEnd = frames.centers[rings - 1];
  const midPt = new THREE.Vector3().addVectors(pStart, pEnd).multiplyScalar(0.5);
  const spineAxis = new THREE.Vector3().subVectors(pEnd, pStart);
  if (spineAxis.lengthSq() < 1e-5) {
    spineAxis.set(0, 1, 0);
  } else {
    spineAxis.normalize();
  }

  const transformMat = new THREE.Matrix4();
  const translateToOrigin = new THREE.Matrix4().makeTranslation(-midPt.x, -midPt.y, -midPt.z);

  if (slice.layHorizontal) {
    // Rotate spineAxis -> +X axis so the fallen log stretches naturally left-to-right
    const alignQuat = new THREE.Quaternion().setFromUnitVectors(
      spineAxis,
      new THREE.Vector3(1, 0, 0)
    );
    // Apply user axial roll around X so they can rotate knots/stubs/moss upward
    const rollQuat = new THREE.Quaternion().setFromAxisAngle(
      new THREE.Vector3(1, 0, 0),
      THREE.MathUtils.degToRad(slice.rollDeg)
    );
    const rotMat = new THREE.Matrix4().makeRotationFromQuaternion(rollQuat.multiply(alignQuat));
    transformMat.multiplyMatrices(rotMat, translateToOrigin);
    if (Math.abs(lengthScale - 1.0) > 0.002) {
      transformMat.premultiply(new THREE.Matrix4().makeScale(lengthScale, 1, 1));
    }
  } else {
    // Keep upright, centered horizontally on XZ
    transformMat.makeTranslation(-midPt.x, 0, -midPt.z);
    if (Math.abs(lengthScale - 1.0) > 0.002) {
      transformMat.premultiply(new THREE.Matrix4().makeScale(1, lengthScale, 1));
    }
  }

  mergedBark.applyMatrix4(transformMat);
  mergedEndGrain.applyMatrix4(transformMat);
  if (mergedHollowInner) mergedHollowInner.applyMatrix4(transformMat);

  // Measure combined bounding box and rest exact lowest bark point flush on y = 0
  mergedBark.computeBoundingBox();
  mergedEndGrain.computeBoundingBox();
  const fullBox = new THREE.Box3();
  if (mergedBark.boundingBox) fullBox.union(mergedBark.boundingBox);
  if (mergedEndGrain.boundingBox) fullBox.union(mergedEndGrain.boundingBox);

  const liftY = isFinite(fullBox.min.y) ? -fullBox.min.y : 0;
  const centerX = isFinite(fullBox.min.x) ? -(fullBox.min.x + fullBox.max.x) * 0.5 : 0;
  const centerZ = isFinite(fullBox.min.z) ? -(fullBox.min.z + fullBox.max.z) * 0.5 : 0;
  const groundMat = new THREE.Matrix4().makeTranslation(centerX, liftY, centerZ);

  mergedBark.applyMatrix4(groundMat);
  mergedEndGrain.applyMatrix4(groundMat);
  if (mergedHollowInner) mergedHollowInner.applyMatrix4(groundMat);

  // Ensure normals & vertex-paint attribute are pristine after baking horizontal transform
  attachDefaultPaintHsv(mergedBark);
  mergedBark.computeBoundingBox();
  mergedBark.computeBoundingSphere();
  mergedEndGrain.computeBoundingBox();
  mergedEndGrain.computeBoundingSphere();
  if (mergedHollowInner) {
    mergedHollowInner.computeBoundingBox();
    mergedHollowInner.computeBoundingSphere();
  }

  const logTextures = getSilvanLogWoodTextures();
  const isToon = style === 'celToon';

  const endGrainMat = isToon
    ? new THREE.MeshToonMaterial({
        color: '#ffffff',
        map: logTextures.endGrainMap,
        vertexColors: true,
        gradientMap: getTerrainTextureAtlas().toonGradient,
      })
    : new THREE.MeshStandardMaterial({
        color: '#ffffff',
        map: logTextures.endGrainMap,
        bumpMap: logTextures.endGrainBump,
        bumpScale: 0.045,
        vertexColors: true,
        roughness: 0.88,
        metalness: 0.02,
      });

  const group = new THREE.Group();
  group.name = 'SilvanSlicedLog';

  const barkMesh = new THREE.Mesh(mergedBark, barkMat);
  barkMesh.name = 'SilvanLogBarkShell';
  barkMesh.castShadow = true;
  barkMesh.receiveShadow = true;
  barkMesh.userData.paintPart = 'branches';
  group.add(barkMesh);

  const endGrainMesh = new THREE.Mesh(mergedEndGrain, endGrainMat);
  endGrainMesh.name = 'SilvanLogEndGrain';
  endGrainMesh.castShadow = true;
  endGrainMesh.receiveShadow = true;
  endGrainMesh.userData.paintPart = 'branches';
  group.add(endGrainMesh);

  let hollowTris = 0;
  if (mergedHollowInner) {
    const hollowMat = isToon
      ? new THREE.MeshToonMaterial({
          color: '#ffffff',
          map: logTextures.hollowInnerMap,
          vertexColors: true,
          gradientMap: getTerrainTextureAtlas().toonGradient,
        })
      : new THREE.MeshStandardMaterial({
          color: '#ffffff',
          map: logTextures.hollowInnerMap,
          bumpMap: logTextures.hollowInnerBump,
          bumpScale: 0.06,
          vertexColors: true,
          roughness: 0.96,
          metalness: 0.01,
        });
    const hollowMesh = new THREE.Mesh(mergedHollowInner, hollowMat);
    hollowMesh.name = 'SilvanLogHollowInterior';
    hollowMesh.castShadow = true;
    hollowMesh.receiveShadow = true;
    hollowMesh.userData.paintPart = 'branches';
    group.add(hollowMesh);
    hollowTris = mergedHollowInner.index
      ? Math.round(mergedHollowInner.index.count / 3)
      : Math.round(mergedHollowInner.attributes.position.count / 3);
  }

  // Render freestyle 3D painted moss & lichen cushions conforming to the sliced log bark
  if (slice.mossLichenStrokes && slice.mossLichenStrokes.length > 0) {
    group.updateMatrixWorld(true);
    const mossFilm = buildMossLichenFilmGroup([barkMesh, endGrainMesh], slice.mossLichenStrokes);
    if (mossFilm.children.length > 0) {
      group.add(mossFilm);
    }
  }

  const barkTris = mergedBark.index
    ? Math.round(mergedBark.index.count / 3)
    : Math.round(mergedBark.attributes.position.count / 3);
  const endTris = mergedEndGrain.index
    ? Math.round(mergedEndGrain.index.count / 3)
    : Math.round(mergedEndGrain.attributes.position.count / 3);

  const finalSize = new THREE.Vector3();
  if (mergedBark.boundingBox) mergedBark.boundingBox.getSize(finalSize);

  const fullLocalMat = new THREE.Matrix4().multiplyMatrices(groundMat, transformMat);
  const branchStubs: SilvanLogBranchStubMeta[] = rawBranchStubs.map((st) => ({
    id: st.id,
    label: st.label,
    curvePoints: st.rawCurvePoints.map((pt) => pt.clone().applyMatrix4(fullLocalMat)),
    baseRadius: st.baseRadius,
    currentLength: st.currentLength,
    isRemoved: st.isRemoved,
    isCustomCut: st.isCustomCut,
    maxStubT: st.maxStubT,
  }));

  return {
    group,
    woodTris: barkTris + endTris + hollowTris,
    logLength: Math.max(finalSize.x, finalSize.z, 0.5),
    logHeight: Math.max(finalSize.y, 0.35),
    branchStubs,
  };
}

// ============================================================================
// 4. INTERACTIVE TRUNK SLICE RING OVERLAY (LIVE CURSOR KEYLINE ON STANDING TRUNK)
// ============================================================================

export class SilvanTrunkSliceOverlay {
  readonly group: THREE.Group;
  private readonly hoverGroup: THREE.Group;
  private readonly cut1Group: THREE.Group;
  private readonly spanGroup: THREE.Group;
  private readonly spanMat: THREE.MeshBasicMaterial;
  private readonly wasteMat: THREE.MeshBasicMaterial;
  private spanMesh: THREE.Mesh | null = null;
  private trunkCurve: THREE.CatmullRomCurve3 | null = null;
  private skeleton: SilvanRuntimeSkeleton | null = null;
  private params: SilvanOakParams | null = null;
  private hostObject: THREE.Object3D | null = null;
  private logStubs: Array<{ meta: SilvanLogBranchStubMeta; curve: THREE.CatmullRomCurve3 }> = [];

  constructor() {
    this.group = new THREE.Group();
    this.group.name = 'SilvanSliceOverlay';
    this.group.visible = false;

    this.hoverGroup = this.createCutRingGroup('#F6D478', '#FFE89E', 0.2);
    this.cut1Group = this.createCutRingGroup('#5CE09B', '#98F5C2', 0.14);
    this.spanGroup = new THREE.Group();
    this.spanMat = new THREE.MeshBasicMaterial({
      color: '#DEC37E',
      transparent: true,
      opacity: 0.14,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.wasteMat = new THREE.MeshBasicMaterial({
      color: '#F07167',
      transparent: true,
      opacity: 0.28,
      side: THREE.DoubleSide,
      depthWrite: false,
    });

    this.group.add(this.hoverGroup);
    this.group.add(this.cut1Group);
    this.group.add(this.spanGroup);
  }

  private createCutRingGroup(ringHex: string, glowHex: string, discOpacity: number): THREE.Group {
    const g = new THREE.Group();
    g.visible = false;

    // Crisp outer keyline torus (unit radius, scaled dynamically to exact trunk girth)
    const torusGeo = new THREE.TorusGeometry(1.0, 0.032, 12, 48);
    const torusMat = new THREE.MeshBasicMaterial({
      color: ringHex,
      transparent: true,
      opacity: 0.96,
      depthTest: false,
    });
    const torus = new THREE.Mesh(torusGeo, torusMat);
    torus.renderOrder = 22;
    g.add(torus);

    // Subtle outer halo ring for high contrast against any bark tone
    const haloGeo = new THREE.TorusGeometry(1.06, 0.014, 8, 48);
    const haloMat = new THREE.MeshBasicMaterial({
      color: glowHex,
      transparent: true,
      opacity: 0.52,
      depthTest: false,
    });
    const halo = new THREE.Mesh(haloGeo, haloMat);
    halo.renderOrder = 21;
    g.add(halo);

    // Translucent slicing plane disc
    const discGeo = new THREE.CircleGeometry(1.0, 36);
    const discMat = new THREE.MeshBasicMaterial({
      color: ringHex,
      transparent: true,
      opacity: discOpacity,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const disc = new THREE.Mesh(discGeo, discMat);
    disc.renderOrder = 20;
    g.add(disc);

    return g;
  }

  bindToTrunk(
    host: THREE.Object3D | null,
    skeleton: SilvanRuntimeSkeleton | null,
    params: SilvanOakParams | null
  ): void {
    this.hostObject = host;
    this.skeleton = skeleton;
    this.params = params;
    if (skeleton && skeleton.trunk.points.length >= 2) {
      this.trunkCurve = new THREE.CatmullRomCurve3(
        skeleton.trunk.points,
        false,
        'centripetal',
        0.5
      );
    } else {
      this.trunkCurve = null;
    }
    this.clearSpanPreview();
  }

  bindToLogStubs(host: THREE.Object3D | null, stubs: SilvanLogBranchStubMeta[]): void {
    this.hostObject = host;
    this.logStubs = stubs
      .filter((s) => !s.isRemoved && s.curvePoints.length >= 2)
      .map((meta) => ({
        meta,
        curve: new THREE.CatmullRomCurve3(meta.curvePoints, false, 'centripetal', 0.5),
      }));
    this.clearSpanPreview();
  }

  projectWorldPointToBranchCut(worldPoint: THREE.Vector3): SilvanBranchCutHit | null {
    if (!this.hostObject || this.logStubs.length === 0) return null;
    this.hostObject.updateWorldMatrix(true, false);
    const invMat = new THREE.Matrix4().copy(this.hostObject.matrixWorld).invert();
    const localPt = worldPoint.clone().applyMatrix4(invMat);

    let best: {
      stub: { meta: SilvanLogBranchStubMeta; curve: THREE.CatmullRomCurve3 };
      u: number;
      dist: number;
    } | null = null;

    const probe = new THREE.Vector3();
    for (let s = 0; s < this.logStubs.length; s++) {
      const stub = this.logStubs[s];
      let bestU = 0;
      let bestD = Infinity;
      const samples = 24;
      for (let i = 0; i <= samples; i++) {
        const u = i / samples;
        stub.curve.getPoint(u, probe);
        const d = probe.distanceTo(localPt);
        if (d < bestD) {
          bestD = d;
          bestU = u;
        }
      }
      // Compute local stub radius at hit spot so hovering anywhere on the branch bark matches
      const tAtHit = bestU * stub.meta.maxStubT;
      const localR =
        stub.meta.baseRadius * THREE.MathUtils.lerp(1.06, 0.36, Math.pow(tAtHit, 0.85));
      // Require pointer to actually be near this branch stub (and slightly past the trunk bark root)
      if (bestD <= Math.max(localR * 1.95, 0.16) && bestU >= 0.04) {
        if (!best || bestD < best.dist) {
          best = { stub, u: bestU, dist: bestD };
        }
      }
    }

    if (!best) return null;
    const { stub, u } = best;
    // Near the trunk collar (< 14% along visible stub), snap to flush removal (0)
    const rawNewFrac = u <= 0.14 ? 0 : stub.meta.currentLength * clampNum(u, 0.08, 0.96);
    return {
      stubId: stub.meta.id,
      label: stub.meta.label,
      newLengthFrac: rawNewFrac,
      uVisible: u,
    };
  }

  updateBranchCutPreview(hit: SilvanBranchCutHit | null): void {
    this.cut1Group.visible = false;
    if (!hit || !this.hostObject || this.logStubs.length === 0) {
      this.hoverGroup.visible = false;
      this.clearSpanPreview();
      return;
    }

    const found = this.logStubs.find((s) => s.meta.id === hit.stubId);
    if (!found) {
      this.hoverGroup.visible = false;
      this.clearSpanPreview();
      return;
    }

    this.hostObject.updateWorldMatrix(true, false);
    const uClamped = clampNum(hit.uVisible, 0.03, 0.97);
    const localPos = found.curve.getPoint(uClamped);
    const localTan = found.curve.getTangent(uClamped).normalize();
    const tAtHit = uClamped * found.meta.maxStubT;
    const localR =
      found.meta.baseRadius * THREE.MathUtils.lerp(1.06, 0.36, Math.pow(tAtHit, 0.85));

    const worldPos = localPos.clone().applyMatrix4(this.hostObject.matrixWorld);
    const normalMat = new THREE.Matrix3().getNormalMatrix(this.hostObject.matrixWorld);
    const worldTan = localTan.clone().applyMatrix3(normalMat).normalize();
    const worldScale = new THREE.Vector3();
    this.hostObject.matrixWorld.decompose(
      new THREE.Vector3(),
      new THREE.Quaternion(),
      worldScale
    );
    const avgScale = (worldScale.x + worldScale.y + worldScale.z) / 3;

    const alignQuat = new THREE.Quaternion().setFromUnitVectors(
      new THREE.Vector3(0, 0, 1),
      worldTan
    );
    this.hoverGroup.position.copy(worldPos);
    this.hoverGroup.quaternion.copy(alignQuat);
    this.hoverGroup.scale.setScalar(Math.max(0.06, localR) * avgScale * 1.32);
    this.hoverGroup.visible = true;

    // Show coral-red translucent sleeve over the outer branch section that will be chopped off
    const segs = 10;
    const radSegs = 14;
    const pts: THREE.Vector3[] = [];
    const rads: number[] = [];
    const startU = hit.newLengthFrac <= 0.01 ? 0.0 : uClamped;
    for (let i = 0; i <= segs; i++) {
      const u = THREE.MathUtils.lerp(startU, 1.0, i / segs);
      pts.push(found.curve.getPoint(u));
      const tB = u * found.meta.maxStubT;
      rads.push(
        Math.max(0.03, found.meta.baseRadius * THREE.MathUtils.lerp(1.06, 0.36, Math.pow(tB, 0.85))) *
          1.2
      );
    }
    const wasteCurve = new THREE.CatmullRomCurve3(pts);
    const tArr = Array.from({ length: segs + 1 }, (_, i) => i / segs);
    const fr = buildParallelTransportFrames(wasteCurve, tArr);
    const cols = radSegs + 1;
    const pos = new Float32Array((segs + 1) * cols * 3);
    let p = 0;
    for (let i = 0; i <= segs; i++) {
      const c = fr.centers[i];
      const N = fr.normals[i];
      const B = fr.binormals[i];
      const r = rads[i];
      for (let j = 0; j < cols; j++) {
        const th = (j === radSegs ? 0 : j / radSegs) * Math.PI * 2;
        const ct = Math.cos(th);
        const st = Math.sin(th);
        pos[p++] = c.x + (N.x * ct + B.x * st) * r;
        pos[p++] = c.y + (N.y * ct + B.y * st) * r;
        pos[p++] = c.z + (N.z * ct + B.z * st) * r;
      }
    }
    const idx = new Uint32Array(segs * radSegs * 6);
    let ip = 0;
    for (let i = 0; i < segs; i++) {
      const rA = i * cols;
      const rB = (i + 1) * cols;
      for (let j = 0; j < radSegs; j++) {
        idx[ip++] = rA + j;
        idx[ip++] = rA + j + 1;
        idx[ip++] = rB + j;
        idx[ip++] = rA + j + 1;
        idx[ip++] = rB + j + 1;
        idx[ip++] = rB + j;
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setIndex(new THREE.BufferAttribute(idx, 1));
    geo.applyMatrix4(this.hostObject.matrixWorld);

    this.clearSpanPreview();
    this.spanMesh = new THREE.Mesh(geo, this.wasteMat);
    this.spanMesh.renderOrder = 19;
    this.spanGroup.add(this.spanMesh);
  }

  setVisible(visible: boolean): void {
    this.group.visible = visible;
    if (!visible) {
      this.hoverGroup.visible = false;
      this.cut1Group.visible = false;
      this.clearSpanPreview();
    }
  }

  projectWorldPointToT(worldPoint: THREE.Vector3): number | null {
    if (!this.trunkCurve || !this.hostObject) return null;
    this.hostObject.updateWorldMatrix(true, false);
    const invMat = new THREE.Matrix4().copy(this.hostObject.matrixWorld).invert();
    const localPt = worldPoint.clone().applyMatrix4(invMat);

    // Coarse-to-fine nearest-point search along trunk spline
    let bestT = 0.5;
    let bestDist2 = Infinity;
    const samples = 48;
    const probe = new THREE.Vector3();
    for (let i = 0; i <= samples; i++) {
      const t = i / samples;
      this.trunkCurve.getPoint(t, probe);
      const d2 = probe.distanceToSquared(localPt);
      if (d2 < bestDist2) {
        bestDist2 = d2;
        bestT = t;
      }
    }

    // Fine refinement
    let step = 1 / samples;
    for (let pass = 0; pass < 4; pass++) {
      const lo = Math.max(0.02, bestT - step);
      const hi = Math.min(0.96, bestT + step);
      for (let i = 0; i <= 8; i++) {
        const t = lo + (hi - lo) * (i / 8);
        this.trunkCurve.getPoint(t, probe);
        const d2 = probe.distanceToSquared(localPt);
        if (d2 < bestDist2) {
          bestDist2 = d2;
          bestT = t;
        }
      }
      step *= 0.28;
    }

    return clampNum(bestT, 0.03, 0.96);
  }

  private placeRingAtT(ringGroup: THREE.Group, t: number): void {
    if (!this.trunkCurve || !this.skeleton || !this.params || !this.hostObject) {
      ringGroup.visible = false;
      return;
    }
    this.hostObject.updateWorldMatrix(true, false);
    const localPos = this.trunkCurve.getPoint(t);
    const localTan = this.trunkCurve.getTangent(t).normalize();
    const localRadius = evaluateSilvanTrunkRadiusAt(this.skeleton, this.params, t);

    // Transform into world space
    const worldPos = localPos.clone().applyMatrix4(this.hostObject.matrixWorld);
    const normalMat = new THREE.Matrix3().getNormalMatrix(this.hostObject.matrixWorld);
    const worldTan = localTan.clone().applyMatrix3(normalMat).normalize();
    const worldScale = new THREE.Vector3();
    this.hostObject.matrixWorld.decompose(
      new THREE.Vector3(),
      new THREE.Quaternion(),
      worldScale
    );
    const avgScale = (worldScale.x + worldScale.y + worldScale.z) / 3;

    // Torus/Circle lie in XY plane with normal +Z; align +Z to trunk tangent
    const alignQuat = new THREE.Quaternion().setFromUnitVectors(
      new THREE.Vector3(0, 0, 1),
      worldTan
    );
    ringGroup.position.copy(worldPos);
    ringGroup.quaternion.copy(alignQuat);
    ringGroup.scale.setScalar(localRadius * avgScale * 1.24);
    ringGroup.visible = true;
  }

  private clearSpanPreview(): void {
    if (this.spanMesh) {
      this.spanGroup.remove(this.spanMesh);
      this.spanMesh.geometry.dispose();
      this.spanMesh = null;
    }
  }

  updatePreview(hoverT: number | null, cut1T: number | null): void {
    if (!this.group.visible || !this.trunkCurve || !this.skeleton || !this.params || !this.hostObject) {
      this.hoverGroup.visible = false;
      this.cut1Group.visible = false;
      this.clearSpanPreview();
      return;
    }

    if (hoverT !== null) {
      this.placeRingAtT(this.hoverGroup, hoverT);
    } else {
      this.hoverGroup.visible = false;
    }

    if (cut1T !== null) {
      this.placeRingAtT(this.cut1Group, cut1T);
    } else {
      this.cut1Group.visible = false;
    }

    // Highlight the kept trunk segment between Cut 1 and live Hover Cut 2
    if (cut1T !== null && hoverT !== null && Math.abs(hoverT - cut1T) >= 0.05) {
      const a = Math.min(cut1T, hoverT);
      const b = Math.max(cut1T, hoverT);
      this.hostObject.updateWorldMatrix(true, false);

      const segs = 12;
      const radSegs = 20;
      const pts: THREE.Vector3[] = [];
      const rads: number[] = [];
      for (let i = 0; i <= segs; i++) {
        const t = THREE.MathUtils.lerp(a, b, i / segs);
        pts.push(this.trunkCurve.getPoint(t));
        rads.push(evaluateSilvanTrunkRadiusAt(this.skeleton, this.params, t) * 1.18);
      }

      const subCurve = new THREE.CatmullRomCurve3(pts);
      const tArr = Array.from({ length: segs + 1 }, (_, i) => i / segs);
      const fr = buildParallelTransportFrames(subCurve, tArr);
      const cols = radSegs + 1;
      const pos = new Float32Array((segs + 1) * cols * 3);
      let p = 0;
      for (let i = 0; i <= segs; i++) {
        const c = fr.centers[i];
        const N = fr.normals[i];
        const B = fr.binormals[i];
        const r = rads[i];
        for (let j = 0; j < cols; j++) {
          const th = (j === radSegs ? 0 : j / radSegs) * Math.PI * 2;
          const ct = Math.cos(th);
          const st = Math.sin(th);
          pos[p++] = c.x + (N.x * ct + B.x * st) * r;
          pos[p++] = c.y + (N.y * ct + B.y * st) * r;
          pos[p++] = c.z + (N.z * ct + B.z * st) * r;
        }
      }
      const idx = new Uint32Array(segs * radSegs * 6);
      let ip = 0;
      for (let i = 0; i < segs; i++) {
        const rA = i * cols;
        const rB = (i + 1) * cols;
        for (let j = 0; j < radSegs; j++) {
          idx[ip++] = rA + j;
          idx[ip++] = rA + j + 1;
          idx[ip++] = rB + j;
          idx[ip++] = rA + j + 1;
          idx[ip++] = rB + j + 1;
          idx[ip++] = rB + j;
        }
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      geo.setIndex(new THREE.BufferAttribute(idx, 1));
      geo.applyMatrix4(this.hostObject.matrixWorld);

      this.clearSpanPreview();
      this.spanMesh = new THREE.Mesh(geo, this.spanMat);
      this.spanMesh.renderOrder = 19;
      this.spanGroup.add(this.spanMesh);
    } else {
      this.clearSpanPreview();
    }
  }

  dispose(): void {
    this.clearSpanPreview();
    this.spanMat.dispose();
    this.wasteMat.dispose();
    const disposeGrp = (g: THREE.Group) => {
      g.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          obj.geometry.dispose();
          if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose());
          else obj.material.dispose();
        }
      });
    };
    disposeGrp(this.hoverGroup);
    disposeGrp(this.cut1Group);
  }
}
