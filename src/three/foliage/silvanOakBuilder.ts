import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import {
  abs,
  attribute,
  cameraPosition,
  clamp as tslClamp,
  cos,
  dot,
  float,
  materialColor,
  max,
  mix,
  modelWorldMatrix,
  normalWorld,
  normalize,
  positionGeometry,
  positionLocal,
  positionWorld,
  pow,
  sin,
  smoothstep as tslSmoothstep,
  texture,
  uniform,
  uv,
  vec3,
  vec4,
  vertexColor,
} from 'three/tsl';
import type { NodeMaterial } from 'three/webgpu';
import {
  DEFAULT_GRUFFALO_BARK_HEX,
  SILVAN_OAK_SEASONS,
  resolveSilvanOakParams,
  type SilvanOakSeasonMeta,
} from '../../data/canopyEnginePresets';
import type {
  SceneryTextureSlot,
  SilvanOakParams,
  SilvanOakSkeletonData,
  StylizedCanopyConfig,
  SurfaceTextureSettings,
  TreeBarkStyle,
  VisualStyleId,
} from '../../types/maker';
import { getProceduralBarkTextures } from './treeBarkTextures';
import {
  buildSilvanSlicedLogGroup,
  type SilvanLogBranchStubMeta,
} from './silvanLogBuilder';
import { attachBotwPainterlyShader, getSharedBotwUniforms } from '../rendering/botwStyleUtils';
import { applySurfaceTextureToMaterial } from '../rendering/customTextureManager';
import {
  applyHsvShiftLinearTsl,
  safeMaterialReference,
  upgradeToNodeMaterial,
} from '../rendering/nodeMaterialUtils';
import { getTerrainTextureAtlas } from '../rendering/proceduralTextures';
import { applyWorldSnowRgbTsl } from '../world/snowWeatherSystem';
import {
  buildTreeMossMesh,
  hashTreeSeed,
  type BranchAnchor,
} from './treeBaseBuilder';

// ============================================================================
// 1. DETERMINISTIC PRNG & 3D / TILEABLE 2D PROCEDURAL NOISE
// ============================================================================

export function createSilvanRng(seed: number): () => number {
  let s = (seed >>> 0) || 1;
  return function next(): number {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function randRange(rng: () => number, min: number, max: number): number {
  return min + (max - min) * rng();
}

function clampNum(x: number, min: number, max: number): number {
  return x < min ? min : x > max ? max : x;
}

function lerpNum(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function smoothstepNum(edge0: number, edge1: number, x: number): number {
  const t = clampNum((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

function hash3(ix: number, iy: number, iz: number): number {
  let n =
    Math.imul(ix, 374761393) +
    Math.imul(iy, 668265263) +
    Math.imul(iz, 2147483647);
  n = (n ^ (n >>> 13)) | 0;
  n = Math.imul(n, 1274126177);
  n = (n ^ (n >>> 16)) >>> 0;
  return n / 2147483648 - 1;
}

function fade(t: number): number {
  return t * t * t * (t * (t * 6 - 15) + 10);
}

export function silvanNoise3D(x: number, y: number, z: number): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const iz = Math.floor(z);

  const fx = fade(x - ix);
  const fy = fade(y - iy);
  const fz = fade(z - iz);

  const n000 = hash3(ix, iy, iz);
  const n100 = hash3(ix + 1, iy, iz);
  const n010 = hash3(ix, iy + 1, iz);
  const n110 = hash3(ix + 1, iy + 1, iz);
  const n001 = hash3(ix, iy, iz + 1);
  const n101 = hash3(ix + 1, iy, iz + 1);
  const n011 = hash3(ix, iy + 1, iz + 1);
  const n111 = hash3(ix + 1, iy + 1, iz + 1);

  const nx00 = lerpNum(n000, n100, fx);
  const nx10 = lerpNum(n010, n110, fx);
  const nx01 = lerpNum(n001, n101, fx);
  const nx11 = lerpNum(n011, n111, fx);

  const nxy0 = lerpNum(nx00, nx10, fy);
  const nxy1 = lerpNum(nx01, nx11, fy);

  return lerpNum(nxy0, nxy1, fz);
}

export function silvanFbm3D(
  x: number,
  y: number,
  z: number,
  octaves = 3,
  lacunarity = 2.05,
  gain = 0.5
): number {
  let sum = 0;
  let amp = 0.5;
  let freq = 1;
  let norm = 0;
  for (let i = 0; i < octaves; i++) {
    sum += amp * silvanNoise3D(x * freq, y * freq, z * freq);
    norm += amp;
    freq *= lacunarity;
    amp *= gain;
  }
  return sum / norm;
}

function hash2Wrap(ix: number, iy: number, periodX: number, periodY: number, seed: number): number {
  const wx = ((ix % periodX) + periodX) % periodX;
  const wy = ((iy % periodY) + periodY) % periodY;
  return hash3(wx, wy, seed);
}

function tileableNoise2D(u: number, v: number, periodX: number, periodY: number, seed = 17): number {
  const x = u * periodX;
  const y = v * periodY;
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = fade(x - ix);
  const fy = fade(y - iy);

  const n00 = hash2Wrap(ix, iy, periodX, periodY, seed);
  const n10 = hash2Wrap(ix + 1, iy, periodX, periodY, seed);
  const n01 = hash2Wrap(ix, iy + 1, periodX, periodY, seed);
  const n11 = hash2Wrap(ix + 1, iy + 1, periodX, periodY, seed);

  return lerpNum(lerpNum(n00, n10, fx), lerpNum(n01, n11, fx), fy);
}

function tileableFbm2D(
  u: number,
  v: number,
  basePeriodX: number,
  basePeriodY: number,
  octaves = 4,
  seed = 17
): number {
  let sum = 0;
  let amp = 0.5;
  let norm = 0;
  let px = basePeriodX;
  let py = basePeriodY;
  for (let i = 0; i < octaves; i++) {
    sum += amp * tileableNoise2D(u, v, px, py, seed + i * 31);
    norm += amp;
    px *= 2;
    py *= 2;
    amp *= 0.5;
  }
  return sum / norm;
}

/**
 * Local ground profile around y = 0 for StoryMaker terrain integration:
 * gives buttress knees a subtle natural root-collar crown near (0,0) while settling cleanly
 * to y = 0 across the plinth/terrain so roots snake over earth and plunge beneath ground.
 */
export function getSilvanGroundY(x: number, z: number): number {
  const r2 = x * x + z * z;
  const collarMound = 0.22 * Math.exp(-r2 / 9.5);
  const microUndulation = 0.045 * silvanNoise3D(x * 0.35 + 3.1, 0.5, z * 0.35 - 1.7) * Math.exp(-r2 / 36.0);
  return collarMound + microUndulation;
}

// ============================================================================
// 2. GNARLED PARALLEL-TRANSPORT SPLINE TUBE BUILDER
// ============================================================================

export interface SilvanRuntimeBurl {
  id: string;
  attachType: 'trunk';
  attachT: number;
  angle: number;
  pos: THREE.Vector3;
  radius: number;
  strength: number;
}

export interface SilvanRuntimeRoot {
  id: string;
  attachT: number;
  angle: number;
  baseRadius: number;
  seed: number;
  points: THREE.Vector3[];
}

export interface SilvanRuntimeBough {
  id: string;
  attachT: number;
  azimuth: number;
  isCrownLeader: boolean;
  baseRadius: number;
  seed: number;
  points: THREE.Vector3[];
}

export interface SilvanRuntimeSkeleton {
  seed: number;
  trunk: {
    points: THREE.Vector3[];
    baseRadius: number;
    topRadius: number;
    fluteCount: number;
    flutePhase: number;
  };
  roots: SilvanRuntimeRoot[];
  boughs: SilvanRuntimeBough[];
  burls: SilvanRuntimeBurl[];
  nextRootId: number;
  nextBoughId: number;
  nextBurlId: number;
}

export interface SilvanSculptHandle {
  id: string;
  kind: 'trunk' | 'bough' | 'root';
  parentId: string;
  pointIndex: number;
  position: THREE.Vector3;
}

export interface SilvanGuideCurve {
  kind: 'trunk' | 'bough' | 'root';
  curve: THREE.CatmullRomCurve3;
}

export interface SilvanFoliageAnchor {
  pos: THREE.Vector3;
  dir: THREE.Vector3;
  scale: number;
}

export interface SilvanFoliageCluster {
  center: THREE.Vector3;
  radius: number;
  anchors: SilvanFoliageAnchor[];
}

interface GnarledSplineTubeOptions {
  curve: THREE.CatmullRomCurve3;
  tubularSegments?: number;
  radialSegments?: number;
  radiusStart?: number;
  radiusEnd?: number;
  taperPower?: number;
  collarFlare?: number;
  collarLength?: number;
  fluteCount?: number;
  fluteDepth?: number;
  fluteDecay?: number;
  flutePhase?: number;
  helicalTwist?: number;
  barkNoiseAmp?: number;
  barkNoiseFreq?: number;
  gnarlRibAmp?: number;
  ovalGravitySquash?: number;
  burls?: SilvanRuntimeBurl[];
  seedOffset?: number;
  uvScaleV?: number;
  uvScaleU?: number;
  aoBase?: number;
  aoTip?: number;
  deadwoodTint?: boolean;
  capTip?: boolean;
  capBase?: boolean;
  radiusModFn?: ((t: number, center: THREE.Vector3) => number) | null;
}

const _tangent = new THREE.Vector3();
const _prevTangent = new THREE.Vector3();
const _normal = new THREE.Vector3();
const _quat = new THREE.Quaternion();
const _radialDir = new THREE.Vector3();
const _pos = new THREE.Vector3();

export function buildGnarledSplineTube({
  curve,
  tubularSegments = 28,
  radialSegments = 12,
  radiusStart = 0.5,
  radiusEnd = 0.15,
  taperPower = 0.85,
  collarFlare = 0.35,
  collarLength = 0.22,
  fluteCount = 0,
  fluteDepth = 0,
  fluteDecay = 2.4,
  flutePhase = 0,
  helicalTwist = 0.8,
  barkNoiseAmp = 0.11,
  barkNoiseFreq = 1.6,
  gnarlRibAmp = 0.06,
  ovalGravitySquash = 0,
  burls = [],
  seedOffset = 0,
  uvScaleV = 0.55,
  uvScaleU = 1.0,
  aoBase = 0.78,
  aoTip = 0.98,
  deadwoodTint = false,
  capTip = true,
  capBase = false,
  radiusModFn = null,
}: GnarledSplineTubeOptions): THREE.BufferGeometry {
  const rings = tubularSegments + 1;
  const cols = radialSegments + 1;

  const centers: THREE.Vector3[] = new Array(rings);
  const tangents: THREE.Vector3[] = new Array(rings);
  const normals: THREE.Vector3[] = new Array(rings);
  const binormals: THREE.Vector3[] = new Array(rings);
  const arcLengths = new Float32Array(rings);

  let totalLen = 0;
  for (let i = 0; i < rings; i++) {
    const t = i / tubularSegments;
    const c = curve.getPoint(t);
    centers[i] = c;
    if (i > 0) {
      totalLen += c.distanceTo(centers[i - 1]);
    }
    arcLengths[i] = totalLen;

    const tan = curve.getTangent(t).normalize();
    tangents[i] = tan;

    if (i === 0) {
      const ref =
        Math.abs(tan.x) < 0.82 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 0, 1);
      _normal.crossVectors(tan, ref).normalize();
      normals[0] = _normal.clone();
      binormals[0] = new THREE.Vector3().crossVectors(tan, normals[0]).normalize();
    } else {
      _prevTangent.copy(tangents[i - 1]);
      _tangent.copy(tan);
      const d = clampNum(_prevTangent.dot(_tangent), -1, 1);
      if (d > 0.99999) {
        normals[i] = normals[i - 1].clone();
      } else {
        _quat.setFromUnitVectors(_prevTangent, _tangent);
        normals[i] = normals[i - 1].clone().applyQuaternion(_quat);
        normals[i].addScaledVector(_tangent, -normals[i].dot(_tangent)).normalize();
      }
      binormals[i] = new THREE.Vector3().crossVectors(_tangent, normals[i]).normalize();
    }
  }

  const tipVertexCount = capTip ? 1 : 0;
  const baseVertexCount = capBase ? 1 : 0;
  const vertCount = rings * cols + tipVertexCount + baseVertexCount;

  const positions = new Float32Array(vertCount * 3);
  const uvs = new Float32Array(vertCount * 2);
  const colors = new Float32Array(vertCount * 3);

  const avgCircumference = Math.PI * (radiusStart + radiusEnd);
  const uRepeats = Math.max(1, Math.round(avgCircumference * 0.42 * uvScaleU));

  let vPtr = 0;
  let uvPtr = 0;
  let cPtr = 0;

  for (let i = 0; i < rings; i++) {
    const t = i / tubularSegments;
    const center = centers[i];
    const N = normals[i];
    const B = binormals[i];
    const T = tangents[i];

    let rBase = radiusEnd + (radiusStart - radiusEnd) * Math.pow(1 - t, taperPower);

    if (collarFlare > 0 && t < collarLength) {
      const k = 1 - t / collarLength;
      rBase *= 1 + collarFlare * k * k * (1.25 - 0.25 * k);
    }

    if (radiusModFn) {
      rBase *= radiusModFn(t, center);
    }

    const lengthWave = 1 + 0.065 * Math.sin(t * Math.PI * 3.5 + seedOffset * 2.1);
    rBase *= lengthWave;

    const twistAngle = t * helicalTwist * Math.PI * 2 + 0.22 * Math.sin(t * 5.0 + seedOffset);

    const horizontality = 1 - Math.abs(T.y);
    const ovalFactor = ovalGravitySquash * horizontality;
    const fluteFade = fluteCount > 0 ? Math.pow(1 - t, fluteDecay) : 0;
    const vCoord = arcLengths[i] * uvScaleV;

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

      // 1. Deep buttress root fluting
      if (fluteFade > 0.002 && fluteDepth > 0) {
        const primaryWave = Math.cos(fluteCount * twistedTheta + flutePhase);
        const harmonicA = 0.42 * Math.cos((fluteCount - 2) * twistedTheta - flutePhase * 0.65);
        const harmonicB = 0.22 * Math.sin((fluteCount + 3) * twistedTheta + flutePhase * 1.3);
        const combined = clampNum((primaryWave + harmonicA + harmonicB) / 1.64, -1, 1);

        const ridge =
          combined > 0 ? Math.pow(combined, 0.85) : -Math.pow(-combined, 1.15) * 0.82;
        localR *= 1 + fluteDepth * fluteFade * ridge;

        if (combined < 0) {
          creviceMask = Math.max(creviceMask, -combined * fluteFade);
        }
      }

      // 2. Spiral gnarl ribs along limbs
      if (gnarlRibAmp > 0) {
        const rib =
          Math.sin(3 * twistedTheta + t * 4.5 + seedOffset) * 0.65 +
          Math.cos(5 * twistedTheta - t * 3.0 + seedOffset * 1.7) * 0.35;
        localR *= 1 + gnarlRibAmp * rib * (1 - 0.55 * t);
        if (rib < -0.25) {
          creviceMask = Math.max(creviceMask, (-rib - 0.25) * 0.5);
        }
      }

      // 3. Reaction-wood vertical ovalization on heavy horizontal boughs
      if (ovalFactor > 0.01) {
        const verticalAlign = Math.abs(_radialDir.y);
        localR *= 1 + ovalFactor * (verticalAlign - 0.5) * 0.34;
      }

      // 4. World-space 3D FBM woody roughness & organic asymmetry
      _pos.copy(center).addScaledVector(_radialDir, localR);
      if (barkNoiseAmp > 0) {
        const n = silvanFbm3D(
          _pos.x * barkNoiseFreq + seedOffset * 13.7,
          _pos.y * barkNoiseFreq * 0.85,
          _pos.z * barkNoiseFreq - seedOffset * 7.3,
          2
        );
        localR *= 1 + barkNoiseAmp * n;
        if (n < 0) {
          creviceMask = Math.max(creviceMask, -n * 0.45);
        }
      }

      // 5. Localized ancient burls & gnarly knots
      if (burls && burls.length > 0) {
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
            localR += burl.strength * falloff * knotRipple;
            creviceMask = Math.max(creviceMask, falloff * 0.28);
          }
        }
      }

      localR = Math.max(localR, 0.008);
      _pos.copy(center).addScaledVector(_radialDir, localR);

      positions[vPtr++] = _pos.x;
      positions[vPtr++] = _pos.y;
      positions[vPtr++] = _pos.z;

      const uCoord =
        (j / radialSegments) * uRepeats + (twistAngle / (Math.PI * 2)) * uRepeats * 0.42;
      uvs[uvPtr++] = uCoord;
      uvs[uvPtr++] = vCoord;

      const tAo = aoBase + (aoTip - aoBase) * smoothstepNum(0.0, 0.45, t);
      const valleyDarken = 1 - clampNum(creviceMask, 0, 1) * 0.42;
      const shade = clampNum(tAo * valleyDarken, 0.34, 1.06);

      if (deadwoodTint) {
        const silver = smoothstepNum(0.25, 0.9, t);
        colors[cPtr++] = shade * (0.94 + 0.16 * silver);
        colors[cPtr++] = shade * (0.91 + 0.18 * silver);
        colors[cPtr++] = shade * (0.87 + 0.21 * silver);
      } else {
        const baseDamp = 0.84 + 0.16 * smoothstepNum(0.0, 1.8, _pos.y);
        colors[cPtr++] = shade * baseDamp;
        colors[cPtr++] = shade * baseDamp * 0.985;
        colors[cPtr++] = shade * baseDamp * 0.96;
      }
    }
  }

  const quadCount = tubularSegments * radialSegments;
  const tipTriCount = capTip ? radialSegments : 0;
  const baseTriCount = capBase ? radialSegments : 0;
  const indices = new Uint32Array((quadCount * 2 + tipTriCount + baseTriCount) * 3);
  let idxPtr = 0;

  for (let i = 0; i < tubularSegments; i++) {
    const rowA = i * cols;
    const rowB = (i + 1) * cols;
    for (let j = 0; j < radialSegments; j++) {
      const a = rowA + j;
      const b = rowB + j;
      const c = rowB + j + 1;
      const d = rowA + j + 1;

      indices[idxPtr++] = a;
      indices[idxPtr++] = d;
      indices[idxPtr++] = b;

      indices[idxPtr++] = d;
      indices[idxPtr++] = c;
      indices[idxPtr++] = b;
    }
  }

  let extraIndex = rings * cols;

  if (capTip) {
    const tipCenter = centers[rings - 1]
      .clone()
      .addScaledVector(tangents[rings - 1], radiusEnd * 0.75);
    positions[vPtr++] = tipCenter.x;
    positions[vPtr++] = tipCenter.y;
    positions[vPtr++] = tipCenter.z;
    uvs[uvPtr++] = 0.5;
    uvs[uvPtr++] = arcLengths[rings - 1] * uvScaleV + 0.05;
    colors[cPtr++] = deadwoodTint ? 1.0 : 0.85;
    colors[cPtr++] = deadwoodTint ? 0.98 : 0.82;
    colors[cPtr++] = deadwoodTint ? 0.95 : 0.78;

    const lastRow = (rings - 1) * cols;
    for (let j = 0; j < radialSegments; j++) {
      indices[idxPtr++] = lastRow + j;
      indices[idxPtr++] = lastRow + j + 1;
      indices[idxPtr++] = extraIndex;
    }
    extraIndex++;
  }

  if (capBase) {
    const baseCenter = centers[0];
    positions[vPtr++] = baseCenter.x;
    positions[vPtr++] = baseCenter.y;
    positions[vPtr++] = baseCenter.z;
    uvs[uvPtr++] = 0.5;
    uvs[uvPtr++] = 0;
    colors[cPtr++] = 0.65;
    colors[cPtr++] = 0.63;
    colors[cPtr++] = 0.6;

    for (let j = 0; j < radialSegments; j++) {
      indices[idxPtr++] = j + 1;
      indices[idxPtr++] = j;
      indices[idxPtr++] = extraIndex;
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geometry.setIndex(new THREE.BufferAttribute(indices, 1));
  geometry.computeVertexNormals();

  const normAttr = geometry.attributes.normal as THREE.BufferAttribute;
  for (let i = 0; i < rings; i++) {
    const i0 = i * cols;
    const iLast = i0 + radialSegments;
    const nx = normAttr.getX(i0) + normAttr.getX(iLast);
    const ny = normAttr.getY(i0) + normAttr.getY(iLast);
    const nz = normAttr.getZ(i0) + normAttr.getZ(iLast);
    const len = Math.hypot(nx, ny, nz) || 1;
    normAttr.setXYZ(i0, nx / len, ny / len, nz / len);
    normAttr.setXYZ(iLast, nx / len, ny / len, nz / len);
  }
  normAttr.needsUpdate = true;

  return geometry;
}

// ============================================================================
// 3. MULTI-LAYERED ANCIENT OAK SKELETON & INTERACTIVE LAYERING / SCULPTING
// ============================================================================

function generateSingleRoot(
  idNum: number,
  angle: number,
  trunkCurve: THREE.CatmullRomCurve3,
  trunkBaseRadius: number,
  rootFlare: number,
  gnarl: number,
  rng: () => number
): SilvanRuntimeRoot {
  const attachT = randRange(rng, 0.12, 0.28);
  const origin = trunkCurve.getPoint(attachT);
  const dirX = Math.cos(angle);
  const dirZ = Math.sin(angle);
  const perpX = -dirZ;
  const perpZ = dirX;

  const rootReach = trunkBaseRadius * (2.4 + rootFlare * 1.85 + randRange(rng, -0.35, 0.8));
  const rootRadius = trunkBaseRadius * randRange(rng, 0.28, 0.42) * (0.7 + 0.32 * rootFlare);

  const points: THREE.Vector3[] = [];
  points.push(
    new THREE.Vector3(
      origin.x + dirX * trunkBaseRadius * 0.34,
      origin.y + randRange(rng, 0.05, 0.28),
      origin.z + dirZ * trunkBaseRadius * 0.34
    )
  );

  const d1 = trunkBaseRadius * (1.05 + 0.38 * rootFlare);
  const s1 = randRange(rng, -0.22, 0.22) * gnarl;
  const x1 = origin.x + dirX * d1 + perpX * s1;
  const z1 = origin.z + dirZ * d1 + perpZ * s1;
  const g1 = getSilvanGroundY(x1, z1);
  points.push(new THREE.Vector3(x1, g1 + rootRadius * randRange(rng, 0.85, 1.42), z1));

  const d2 = rootReach * 0.56;
  const s2 = randRange(rng, -0.65, 0.65) * gnarl;
  const x2 = origin.x + dirX * d2 + perpX * s2;
  const z2 = origin.z + dirZ * d2 + perpZ * s2;
  const g2 = getSilvanGroundY(x2, z2);
  points.push(new THREE.Vector3(x2, g2 + rootRadius * randRange(rng, 0.25, 0.72), z2));

  const d3 = rootReach * 0.84;
  const s3 = s2 * 0.7 + randRange(rng, -0.55, 0.55) * gnarl;
  const x3 = origin.x + dirX * d3 + perpX * s3;
  const z3 = origin.z + dirZ * d3 + perpZ * s3;
  const g3 = getSilvanGroundY(x3, z3);
  points.push(new THREE.Vector3(x3, g3 + rootRadius * randRange(rng, -0.04, 0.28), z3));

  const d4 = rootReach * 1.06;
  const s4 = s3 + randRange(rng, -0.4, 0.4) * gnarl;
  const x4 = origin.x + dirX * d4 + perpX * s4;
  const z4 = origin.z + dirZ * d4 + perpZ * s4;
  const g4 = getSilvanGroundY(x4, z4);
  points.push(new THREE.Vector3(x4, g4 - 0.28, z4));

  return {
    id: `root-${idNum}`,
    attachT,
    angle,
    baseRadius: rootRadius,
    seed: Math.floor(rng() * 1000000),
    points,
  };
}

function generateSingleBough(
  idNum: number,
  attachT: number,
  azimuth: number,
  isCrownLeader: boolean,
  trunkCurve: THREE.CatmullRomCurve3,
  trunkBaseRadius: number,
  trunkTopRadius: number,
  params: SilvanOakParams,
  rng: () => number
): SilvanRuntimeBough {
  const gnarl = params.gnarl;
  const spread = params.spread;
  const droop = params.droop;
  const age = params.age;

  const origin = trunkCurve.getPoint(attachT);
  const trunkRadiusAtAttach = lerpNum(trunkBaseRadius, trunkTopRadius, attachT);

  const dirX = Math.cos(azimuth);
  const dirZ = Math.sin(azimuth);
  const perpX = -dirZ;
  const perpZ = dirX;

  const baseLength =
    (isCrownLeader ? 4.4 : lerpNum(5.7, 4.7, attachT)) *
    (0.76 + 0.28 * age) *
    (0.72 + 0.32 * spread) *
    randRange(rng, 0.86, 1.16);

  const baseRadius =
    trunkRadiusAtAttach *
    (isCrownLeader ? randRange(rng, 0.56, 0.68) : randRange(rng, 0.42, 0.58));

  const startPitch = isCrownLeader
    ? randRange(rng, 0.62, 0.92)
    : lerpNum(0.22, 0.65, attachT) + randRange(rng, -0.1, 0.14);

  const points: THREE.Vector3[] = [];
  points.push(origin.clone());

  const numPts = 4;
  let cur = origin.clone();
  let curAz = azimuth;
  let curPitch = startPitch;

  for (let i = 1; i <= numPts; i++) {
    const frac = i / numPts;
    const segLen = (baseLength / numPts) * (i === 1 ? 0.92 : 1.03);

    curAz += randRange(rng, -0.52, 0.52) * gnarl * (i === 1 ? 0.55 : 1.0);

    const gravityPull = droop * (frac < 0.72 ? 0.48 : -0.12);
    const skyLift = isCrownLeader ? 0.14 : frac > 0.65 ? 0.22 : 0.0;
    curPitch = clampNum(
      curPitch - gravityPull + skyLift + randRange(rng, -0.28, 0.3) * gnarl,
      -0.48,
      1.18
    );

    const cosP = Math.cos(curPitch);
    const sinP = Math.sin(curPitch);
    const stepX = Math.cos(curAz) * cosP * segLen;
    const stepY = sinP * segLen;
    const stepZ = Math.sin(curAz) * cosP * segLen;

    const elbowJitter = randRange(rng, -0.35, 0.35) * gnarl * frac;
    cur = new THREE.Vector3(
      cur.x + stepX + perpX * elbowJitter * 0.4,
      Math.max(getSilvanGroundY(cur.x + stepX, cur.z + stepZ) + 1.35, cur.y + stepY),
      cur.z + stepZ + perpZ * elbowJitter * 0.4
    );
    points.push(cur);
  }

  return {
    id: `bough-${idNum}`,
    attachT,
    azimuth,
    isCrownLeader,
    baseRadius,
    seed: Math.floor(rng() * 1000000),
    points,
  };
}

export function createSilvanOakSkeleton(
  seed: number,
  params: SilvanOakParams
): SilvanRuntimeSkeleton {
  const rng = createSilvanRng(seed);
  const age = params.age;
  const gnarl = params.gnarl;
  const rootFlare = params.rootFlare;

  const baseY = getSilvanGroundY(0, 0);
  const trunkHeight = (4.15 + randRange(rng, -0.35, 0.55)) * (0.78 + 0.28 * age);
  const trunkBaseRadius = (0.76 + randRange(rng, -0.06, 0.09)) * (0.58 + 0.48 * age);
  const trunkTopRadius = trunkBaseRadius * (0.46 + randRange(rng, -0.04, 0.05));

  const leanAngle = randRange(rng, 0, Math.PI * 2);
  const leanStrength = (0.35 + randRange(rng, 0.1, 0.55)) * gnarl;
  const leanDirX = Math.cos(leanAngle);
  const leanDirZ = Math.sin(leanAngle);

  const trunkPoints: THREE.Vector3[] = [];
  const trunkSteps = 5;
  for (let i = 0; i < trunkSteps; i++) {
    const t = i / (trunkSteps - 1);
    const y = baseY - 0.42 + t * (trunkHeight + 0.42);
    const sCurve = Math.sin(t * Math.PI * 1.35) * 0.42 * gnarl;
    const perpX = -leanDirZ;
    const perpZ = leanDirX;
    const jitterX = i === 0 ? 0 : randRange(rng, -0.22, 0.22) * gnarl * t;
    const jitterZ = i === 0 ? 0 : randRange(rng, -0.22, 0.22) * gnarl * t;
    const x = leanDirX * leanStrength * Math.pow(t, 1.35) + perpX * sCurve + jitterX;
    const z = leanDirZ * leanStrength * Math.pow(t, 1.35) + perpZ * sCurve + jitterZ;
    trunkPoints.push(new THREE.Vector3(x, y, z));
  }

  const trunkCurve = new THREE.CatmullRomCurve3(trunkPoints, false, 'centripetal', 0.5);
  const fluteCount = Math.round(5 + clampNum(rootFlare * 2.2, 1, 4));
  const flutePhase = randRange(rng, 0, Math.PI * 2);

  const roots: SilvanRuntimeRoot[] = [];
  const rootCount = Math.max(5, Math.min(9, Math.round(5 + rootFlare * 2.4)));
  for (let r = 0; r < rootCount; r++) {
    const baseAngle =
      (r / rootCount) * Math.PI * 2 +
      flutePhase / Math.max(fluteCount, 1) +
      randRange(rng, -0.24, 0.24);
    roots.push(
      generateSingleRoot(r, baseAngle, trunkCurve, trunkBaseRadius, rootFlare, gnarl, rng)
    );
  }

  const boughs: SilvanRuntimeBough[] = [];
  const boughCount = Math.max(2, Math.min(12, Math.round(params.boughCount)));
  const goldenAngle = 2.399963229728653;
  const startAzimuth = randRange(rng, 0, Math.PI * 2);

  for (let b = 0; b < boughCount; b++) {
    const frac = b / Math.max(1, boughCount - 1);
    const attachT = lerpNum(0.56, 0.98, Math.pow(frac, 0.85));
    const azimuth = startAzimuth + b * goldenAngle + randRange(rng, -0.32, 0.32);
    const isCrownLeader = b === boughCount - 1 || (boughCount >= 6 && b === boughCount - 2);
    boughs.push(
      generateSingleBough(
        b,
        attachT,
        azimuth,
        isCrownLeader,
        trunkCurve,
        trunkBaseRadius,
        trunkTopRadius,
        params,
        rng
      )
    );
  }

  const burls: SilvanRuntimeBurl[] = [];
  const burlCount = Math.round(2 + gnarl * 2.4);
  for (let k = 0; k < burlCount; k++) {
    const t = randRange(rng, 0.16, 0.86);
    const pt = trunkCurve.getPoint(t);
    const ang = randRange(rng, 0, Math.PI * 2);
    const localR = lerpNum(trunkBaseRadius, trunkTopRadius, t);
    const pos = new THREE.Vector3(
      pt.x + Math.cos(ang) * localR * 0.82,
      pt.y,
      pt.z + Math.sin(ang) * localR * 0.82
    );
    burls.push({
      id: `burl-${k}`,
      attachType: 'trunk',
      attachT: t,
      angle: ang,
      pos,
      radius: localR * randRange(rng, 0.38, 0.65),
      strength: localR * randRange(rng, 0.22, 0.42) * (0.65 + 0.45 * gnarl),
    });
  }

  return {
    seed,
    trunk: {
      points: trunkPoints,
      baseRadius: trunkBaseRadius,
      topRadius: trunkTopRadius,
      fluteCount,
      flutePhase,
    },
    roots,
    boughs,
    burls,
    nextRootId: roots.length,
    nextBoughId: boughs.length,
    nextBurlId: burls.length,
  };
}

export function serializeSilvanSkeleton(skel: SilvanRuntimeSkeleton): SilvanOakSkeletonData {
  const round3 = (v: number) => Math.round(v * 1000) / 1000;
  const vec = (p: THREE.Vector3) => ({ x: round3(p.x), y: round3(p.y), z: round3(p.z) });
  return {
    seed: skel.seed,
    trunk: {
      points: skel.trunk.points.map(vec),
      baseRadius: round3(skel.trunk.baseRadius),
      topRadius: round3(skel.trunk.topRadius),
      fluteCount: skel.trunk.fluteCount,
      flutePhase: round3(skel.trunk.flutePhase),
    },
    roots: skel.roots.map((r) => ({
      id: r.id,
      attachT: round3(r.attachT),
      angle: round3(r.angle),
      baseRadius: round3(r.baseRadius),
      seed: r.seed,
      points: r.points.map(vec),
    })),
    boughs: skel.boughs.map((b) => ({
      id: b.id,
      attachT: round3(b.attachT),
      azimuth: round3(b.azimuth),
      isCrownLeader: b.isCrownLeader,
      baseRadius: round3(b.baseRadius),
      seed: b.seed,
      points: b.points.map(vec),
    })),
    burls: skel.burls.map((k) => ({
      id: k.id,
      attachType: 'trunk',
      attachT: round3(k.attachT),
      angle: round3(k.angle),
      pos: vec(k.pos),
      radius: round3(k.radius),
      strength: round3(k.strength),
    })),
    nextRootId: skel.nextRootId,
    nextBoughId: skel.nextBoughId,
    nextBurlId: skel.nextBurlId,
  };
}

export function deserializeSilvanSkeleton(data: SilvanOakSkeletonData): SilvanRuntimeSkeleton {
  const vec = (p: { x: number; y: number; z: number }) => new THREE.Vector3(p.x, p.y, p.z);
  return {
    seed: data.seed,
    trunk: {
      points: data.trunk.points.map(vec),
      baseRadius: data.trunk.baseRadius,
      topRadius: data.trunk.topRadius,
      fluteCount: data.trunk.fluteCount,
      flutePhase: data.trunk.flutePhase,
    },
    roots: data.roots.map((r) => ({
      ...r,
      points: r.points.map(vec),
    })),
    boughs: data.boughs.map((b) => ({
      ...b,
      points: b.points.map(vec),
    })),
    burls: data.burls.map((k) => ({
      ...k,
      pos: vec(k.pos),
    })),
    nextRootId: data.nextRootId ?? data.roots.length,
    nextBoughId: data.nextBoughId ?? data.boughs.length,
    nextBurlId: data.nextBurlId ?? data.burls.length,
  };
}

export function cloneSilvanSkeleton(skeleton: SilvanRuntimeSkeleton): SilvanRuntimeSkeleton {
  return {
    seed: skeleton.seed,
    trunk: {
      ...skeleton.trunk,
      points: skeleton.trunk.points.map((p) => p.clone()),
    },
    roots: skeleton.roots.map((r) => ({
      ...r,
      points: r.points.map((p) => p.clone()),
    })),
    boughs: skeleton.boughs.map((b) => ({
      ...b,
      points: b.points.map((p) => p.clone()),
    })),
    burls: skeleton.burls.map((k) => ({
      ...k,
      pos: k.pos.clone(),
    })),
    nextRootId: skeleton.nextRootId,
    nextBoughId: skeleton.nextBoughId,
    nextBurlId: skeleton.nextBurlId,
  };
}

export function layerSilvanBough(
  skeleton: SilvanRuntimeSkeleton,
  params: SilvanOakParams
): SilvanRuntimeBough {
  const rng = createSilvanRng(skeleton.seed + skeleton.nextBoughId * 7919 + 137);
  const trunkCurve = new THREE.CatmullRomCurve3(skeleton.trunk.points, false, 'centripetal', 0.5);

  const existingAngles = skeleton.boughs.map(
    (b) => ((b.azimuth % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2)
  );
  existingAngles.sort((a, b) => a - b);
  let bestAngle = randRange(rng, 0, Math.PI * 2);
  let maxGap = 0;
  for (let i = 0; i < existingAngles.length; i++) {
    const a = existingAngles[i];
    const next =
      i === existingAngles.length - 1 ? existingAngles[0] + Math.PI * 2 : existingAngles[i + 1];
    const gap = next - a;
    if (gap > maxGap) {
      maxGap = gap;
      bestAngle = a + gap * 0.5;
    }
  }

  const attachT = randRange(rng, 0.58, 0.92);
  const bough = generateSingleBough(
    skeleton.nextBoughId++,
    attachT,
    bestAngle,
    false,
    trunkCurve,
    skeleton.trunk.baseRadius,
    skeleton.trunk.topRadius,
    params,
    rng
  );
  skeleton.boughs.push(bough);
  return bough;
}

export function layerSilvanRoot(
  skeleton: SilvanRuntimeSkeleton,
  params: SilvanOakParams
): SilvanRuntimeRoot {
  const rng = createSilvanRng(skeleton.seed + skeleton.nextRootId * 6151 + 29);
  const trunkCurve = new THREE.CatmullRomCurve3(skeleton.trunk.points, false, 'centripetal', 0.5);
  const angle = randRange(rng, 0, Math.PI * 2);
  const root = generateSingleRoot(
    skeleton.nextRootId++,
    angle,
    trunkCurve,
    skeleton.trunk.baseRadius,
    params.rootFlare,
    params.gnarl,
    rng
  );
  skeleton.roots.push(root);
  return root;
}

export function layerSilvanBurl(
  skeleton: SilvanRuntimeSkeleton,
  params: SilvanOakParams
): SilvanRuntimeBurl {
  const rng = createSilvanRng(skeleton.seed + skeleton.nextBurlId * 4217 + 83);
  const trunkCurve = new THREE.CatmullRomCurve3(skeleton.trunk.points, false, 'centripetal', 0.5);
  const t = randRange(rng, 0.14, 0.85);
  const pt = trunkCurve.getPoint(t);
  const ang = randRange(rng, 0, Math.PI * 2);
  const localR = lerpNum(skeleton.trunk.baseRadius, skeleton.trunk.topRadius, t);
  const burl: SilvanRuntimeBurl = {
    id: `burl-${skeleton.nextBurlId++}`,
    attachType: 'trunk',
    attachT: t,
    angle: ang,
    pos: new THREE.Vector3(
      pt.x + Math.cos(ang) * localR * 0.84,
      pt.y,
      pt.z + Math.sin(ang) * localR * 0.84
    ),
    radius: localR * randRange(rng, 0.42, 0.72),
    strength: localR * randRange(rng, 0.28, 0.48) * (0.7 + 0.4 * params.gnarl),
  };
  skeleton.burls.push(burl);
  return burl;
}

export function moveSilvanSkeletonHandle(
  skeleton: SilvanRuntimeSkeleton,
  handle: { kind: 'trunk' | 'bough' | 'root'; parentId: string; pointIndex: number },
  newPos: THREE.Vector3
): void {
  if (handle.kind === 'trunk') {
    const oldCurve = new THREE.CatmullRomCurve3(skeleton.trunk.points, false, 'centripetal', 0.5);
    const oldBoughOrigins = skeleton.boughs.map((b) => oldCurve.getPoint(b.attachT));
    const oldRootOrigins = skeleton.roots.map((r) => oldCurve.getPoint(r.attachT));

    skeleton.trunk.points[handle.pointIndex].copy(newPos);

    const newCurve = new THREE.CatmullRomCurve3(skeleton.trunk.points, false, 'centripetal', 0.5);

    skeleton.boughs.forEach((bough, idx) => {
      const newOrigin = newCurve.getPoint(bough.attachT);
      const delta = newOrigin.clone().sub(oldBoughOrigins[idx]);
      for (let i = 0; i < bough.points.length; i++) {
        bough.points[i].add(delta);
      }
    });

    skeleton.roots.forEach((root, idx) => {
      const newOrigin = newCurve.getPoint(root.attachT);
      const delta = newOrigin.clone().sub(oldRootOrigins[idx]);
      root.points[0].add(delta);
      root.points[1].addScaledVector(delta, 0.55);
    });

    skeleton.burls.forEach((burl) => {
      const pt = newCurve.getPoint(burl.attachT);
      const localR = lerpNum(skeleton.trunk.baseRadius, skeleton.trunk.topRadius, burl.attachT);
      burl.pos.set(
        pt.x + Math.cos(burl.angle) * localR * 0.82,
        pt.y,
        pt.z + Math.sin(burl.angle) * localR * 0.82
      );
    });
  } else if (handle.kind === 'bough') {
    const bough = skeleton.boughs.find((b) => b.id === handle.parentId);
    if (bough && handle.pointIndex > 0 && bough.points[handle.pointIndex]) {
      const delta = newPos.clone().sub(bough.points[handle.pointIndex]);
      bough.points[handle.pointIndex].copy(newPos);
      for (let i = handle.pointIndex + 1; i < bough.points.length; i++) {
        const weight = 0.65 * Math.pow(0.75, i - handle.pointIndex - 1);
        bough.points[i].addScaledVector(delta, weight);
      }
    }
  } else if (handle.kind === 'root') {
    const root = skeleton.roots.find((r) => r.id === handle.parentId);
    if (root && handle.pointIndex > 0 && root.points[handle.pointIndex]) {
      const clamped = newPos.clone();
      const minSoil = getSilvanGroundY(clamped.x, clamped.z) - 0.15;
      clamped.y = Math.max(clamped.y, minSoil);
      root.points[handle.pointIndex].copy(clamped);
    }
  }
}

// ============================================================================
// 4. MERGED WOOD GEOMETRY BUILDER
// ============================================================================

export function buildSilvanWoodGeometry(
  skeleton: SilvanRuntimeSkeleton,
  params: SilvanOakParams,
  detail: 'studio' | 'forest' = 'studio'
): {
  woodGeometry: THREE.BufferGeometry;
  foliageClusters: SilvanFoliageCluster[];
  handles: SilvanSculptHandle[];
  guideCurves: SilvanGuideCurve[];
  branchTips: THREE.Vector3[];
  branchAnchors: BranchAnchor[];
  trunkCurve: THREE.CatmullRomCurve3;
  trunkTopY: number;
  treeHeight: number;
} {
  const isForest = detail === 'forest';
  const parts: THREE.BufferGeometry[] = [];
  const foliageClusters: SilvanFoliageCluster[] = [];
  const handles: SilvanSculptHandle[] = [];
  const guideCurves: SilvanGuideCurve[] = [];
  const branchTips: THREE.Vector3[] = [];
  const branchAnchors: BranchAnchor[] = [];

  const gnarl = params.gnarl;
  const twist = params.twist;
  const rootFlare = params.rootFlare;
  const droop = params.droop;
  const deadwood = params.deadwood;

  // 1. HERO TRUNK
  const trunkCurve = new THREE.CatmullRomCurve3(skeleton.trunk.points, false, 'centripetal', 0.5);
  guideCurves.push({ kind: 'trunk', curve: trunkCurve });

  skeleton.trunk.points.forEach((pt, idx) => {
    if (idx >= 1) {
      handles.push({
        id: `trunk-${idx}`,
        kind: 'trunk',
        parentId: 'trunk',
        pointIndex: idx,
        position: pt.clone(),
      });
    }
  });

  parts.push(
    buildGnarledSplineTube({
      curve: trunkCurve,
      tubularSegments: isForest ? 24 : 36,
      radialSegments: isForest ? 15 : 22,
      radiusStart: skeleton.trunk.baseRadius,
      radiusEnd: skeleton.trunk.topRadius,
      taperPower: 0.78,
      collarFlare: 0.42 * rootFlare,
      collarLength: 0.34,
      fluteCount: skeleton.trunk.fluteCount,
      fluteDepth: 0.24 * rootFlare,
      fluteDecay: 1.9,
      flutePhase: skeleton.trunk.flutePhase,
      helicalTwist: 0.55 * twist,
      barkNoiseAmp: 0.1 + 0.05 * gnarl,
      barkNoiseFreq: 1.45,
      gnarlRibAmp: 0.075 * gnarl,
      burls: skeleton.burls,
      seedOffset: skeleton.seed * 0.001,
      uvScaleV: 0.52,
      uvScaleU: 1.15,
      aoBase: 0.72,
      aoTip: 0.96,
      capTip: true,
      capBase: false,
      radiusModFn: (t) => {
        const crownSwell = Math.exp(-Math.pow((t - 0.84) / 0.18, 2)) * 0.14;
        return 1 + crownSwell;
      },
    })
  );

  // 2. LAYERED SURFACE BUTTRESS ROOTS + SECONDARY TENDRILS
  for (let r = 0; r < skeleton.roots.length; r++) {
    const root = skeleton.roots[r];
    const rRng = createSilvanRng(root.seed);
    const rootCurve = new THREE.CatmullRomCurve3(root.points, false, 'centripetal', 0.5);
    guideCurves.push({ kind: 'root', curve: rootCurve });

    if (root.points[2]) {
      handles.push({
        id: `${root.id}-pt2`,
        kind: 'root',
        parentId: root.id,
        pointIndex: 2,
        position: root.points[2].clone(),
      });
    }

    parts.push(
      buildGnarledSplineTube({
        curve: rootCurve,
        tubularSegments: isForest ? 13 : 18,
        radialSegments: isForest ? 8 : 10,
        radiusStart: root.baseRadius,
        radiusEnd: root.baseRadius * 0.14,
        taperPower: 0.88,
        collarFlare: 0.48,
        collarLength: 0.25,
        fluteCount: 3,
        fluteDepth: 0.14,
        fluteDecay: 1.8,
        flutePhase: r * 1.4,
        helicalTwist: 0.42 * twist,
        barkNoiseAmp: 0.13,
        barkNoiseFreq: 1.85,
        gnarlRibAmp: 0.08 * gnarl,
        ovalGravitySquash: 0.55,
        seedOffset: r * 7.3 + 1.1,
        uvScaleV: 0.65,
        aoBase: 0.68,
        aoTip: 0.78,
        capTip: true,
      })
    );

    const forkCount = isForest ? 1 : rRng() > 0.35 ? 2 : 1;
    for (let f = 0; f < forkCount; f++) {
      const ft = randRange(rRng, 0.34, 0.68);
      const startPt = rootCurve.getPoint(ft);
      const tangent = rootCurve.getTangent(ft);
      const forkSign = f % 2 === 0 ? 1 : -1;
      const baseDir = new THREE.Vector2(tangent.x, tangent.z);
      if (baseDir.lengthSq() < 1e-4) baseDir.set(Math.cos(root.angle), Math.sin(root.angle));
      baseDir.normalize();
      const rot = forkSign * randRange(rRng, 0.48, 0.95);
      const cosR = Math.cos(rot);
      const sinR = Math.sin(rot);
      const fx = baseDir.x * cosR - baseDir.y * sinR;
      const fz = baseDir.x * sinR + baseDir.y * cosR;
      const len = root.baseRadius * randRange(rRng, 3.6, 5.8);

      const p1x = startPt.x + fx * len * 0.48;
      const p1z = startPt.z + fz * len * 0.48;
      const p2x = startPt.x + fx * len + randRange(rRng, -0.3, 0.3);
      const p2z = startPt.z + fz * len + randRange(rRng, -0.3, 0.3);

      const forkCurve = new THREE.CatmullRomCurve3(
        [
          startPt.clone(),
          new THREE.Vector3(p1x, getSilvanGroundY(p1x, p1z) + root.baseRadius * 0.16, p1z),
          new THREE.Vector3(p2x, getSilvanGroundY(p2x, p2z) - 0.22, p2z),
        ],
        false,
        'centripetal',
        0.5
      );

      parts.push(
        buildGnarledSplineTube({
          curve: forkCurve,
          tubularSegments: isForest ? 7 : 10,
          radialSegments: isForest ? 6 : 7,
          radiusStart: root.baseRadius * lerpNum(0.54, 0.32, ft),
          radiusEnd: 0.032,
          taperPower: 0.95,
          collarFlare: 0.32,
          collarLength: 0.28,
          helicalTwist: 0.28 * twist,
          barkNoiseAmp: 0.12,
          barkNoiseFreq: 2.2,
          gnarlRibAmp: 0.05,
          seedOffset: r * 19 + f * 5,
          uvScaleV: 0.85,
          aoBase: 0.66,
          aoTip: 0.72,
          capTip: true,
        })
      );
    }
  }

  // 3. PRIMARY HERO BOUGHS + SECONDARY CROOKED LIMBS + TWIGS
  for (let b = 0; b < skeleton.boughs.length; b++) {
    const bough = skeleton.boughs[b];
    const bRng = createSilvanRng(bough.seed);
    const boughCurve = new THREE.CatmullRomCurve3(bough.points, false, 'centripetal', 0.5);
    guideCurves.push({ kind: 'bough', curve: boughCurve });

    for (const ptIdx of [2, 4]) {
      if (bough.points[ptIdx]) {
        handles.push({
          id: `${bough.id}-pt${ptIdx}`,
          kind: 'bough',
          parentId: bough.id,
          pointIndex: ptIdx,
          position: bough.points[ptIdx].clone(),
        });
      }
    }

    const boughOrigin = boughCurve.getPoint(0);
    const boughMid = boughCurve.getPoint(0.5);
    const boughEnd = boughCurve.getPoint(1);
    branchTips.push(boughEnd.clone());
    branchAnchors.push({
      origin: boughOrigin.clone(),
      mid: boughMid.clone(),
      tip: boughEnd.clone(),
      length: boughOrigin.distanceTo(boughEnd),
      thickness: bough.baseRadius,
      yaw: Math.atan2(boughEnd.z - boughOrigin.z, boughEnd.x - boughOrigin.x),
    });

    const boughTipR = Math.max(0.055, bough.baseRadius * 0.21);
    parts.push(
      buildGnarledSplineTube({
        curve: boughCurve,
        tubularSegments: isForest ? 15 : 22,
        radialSegments: isForest ? 9 : 12,
        radiusStart: bough.baseRadius,
        radiusEnd: boughTipR,
        taperPower: 0.86,
        collarFlare: 0.44,
        collarLength: 0.2,
        fluteCount: 4,
        fluteDepth: 0.11,
        fluteDecay: 2.5,
        flutePhase: b * 2.1,
        helicalTwist: 0.68 * twist * (b % 2 === 0 ? 1 : -1),
        barkNoiseAmp: 0.11 + 0.04 * gnarl,
        barkNoiseFreq: 1.75,
        gnarlRibAmp: 0.075 * gnarl,
        ovalGravitySquash: 0.48,
        seedOffset: b * 11.7,
        uvScaleV: 0.62,
        aoBase: 0.74,
        aoTip: 0.98,
        capTip: true,
      })
    );

    const subCount = Math.round(4 + randRange(bRng, 0, 2.2));
    for (let s = 0; s < subCount; s++) {
      const st = lerpNum(0.24, 0.93, s / Math.max(1, subCount - 1)) + randRange(bRng, -0.04, 0.04);
      const tClamped = clampNum(st, 0.22, 0.95);
      const sOrigin = boughCurve.getPoint(tClamped);
      const sTan = boughCurve.getTangent(tClamped).normalize();

      const parentR = lerpNum(bough.baseRadius, boughTipR, Math.pow(tClamped, 0.86));
      const isDeadSnag = s === 0 && bRng() < deadwood * 0.72;

      const sideSign = s % 2 === 0 ? 1 : -1;
      const horizTan = new THREE.Vector3(sTan.x, 0, sTan.z);
      if (horizTan.lengthSq() < 0.001) {
        horizTan.set(Math.cos(bough.azimuth), 0, Math.sin(bough.azimuth));
      }
      horizTan.normalize();
      const sideVec = new THREE.Vector3(-horizTan.z * sideSign, 0, horizTan.x * sideSign);

      const spreadAngle = randRange(bRng, 0.55, 1.05);
      const subDir = horizTan
        .clone()
        .multiplyScalar(Math.cos(spreadAngle))
        .addScaledVector(sideVec, Math.sin(spreadAngle));

      const upwardBias = isDeadSnag
        ? randRange(bRng, -0.18, 0.35)
        : lerpNum(0.32, 0.62, tClamped) - droop * 0.22 + randRange(bRng, -0.14, 0.24);
      subDir.y = upwardBias;
      subDir.normalize();

      const subLen =
        (isDeadSnag ? randRange(bRng, 1.2, 2.2) : randRange(bRng, 2.0, 3.4)) *
        lerpNum(1.08, 0.66, tClamped) *
        (0.76 + 0.28 * params.spread);
      const subBaseR = parentR * randRange(bRng, 0.48, 0.66);
      const subTipR = isDeadSnag
        ? Math.max(0.025, subBaseR * 0.34)
        : Math.max(0.024, subBaseR * 0.24);

      const subPts = [sOrigin.clone()];
      let curP = sOrigin.clone();
      const curD = subDir.clone();

      for (let k = 1; k <= 3; k++) {
        const segL = (subLen / 3) * randRange(bRng, 0.85, 1.15);
        curD.x += randRange(bRng, -0.45, 0.45) * gnarl;
        curD.z += randRange(bRng, -0.45, 0.45) * gnarl;
        curD.y +=
          (k === 3 && !isDeadSnag ? 0.26 : -droop * 0.22) +
          randRange(bRng, -0.26, 0.28) * gnarl;
        curD.normalize();

        curP = curP.clone().addScaledVector(curD, segL);
        const floorY = getSilvanGroundY(curP.x, curP.z) + 1.45;
        if (curP.y < floorY) curP.y = floorY;
        subPts.push(curP);
      }

      const subCurve = new THREE.CatmullRomCurve3(subPts, false, 'centripetal', 0.5);
      parts.push(
        buildGnarledSplineTube({
          curve: subCurve,
          tubularSegments: isForest ? 7 : isDeadSnag ? 9 : 11,
          radialSegments: isForest ? 6 : 7,
          radiusStart: subBaseR,
          radiusEnd: subTipR,
          taperPower: 0.92,
          collarFlare: 0.36,
          collarLength: 0.24,
          helicalTwist: 0.45 * twist,
          barkNoiseAmp: 0.1 + 0.04 * gnarl,
          barkNoiseFreq: 2.3,
          gnarlRibAmp: 0.05 * gnarl,
          seedOffset: b * 43 + s * 13,
          uvScaleV: 0.82,
          aoBase: 0.78,
          aoTip: 0.98,
          deadwoodTint: isDeadSnag,
          capTip: true,
        })
      );

      if (isDeadSnag) {
        if (!isForest && bRng() < 0.65) {
          const spStart = subCurve.getPoint(0.55);
          const spDir = curD
            .clone()
            .add(
              new THREE.Vector3(
                randRange(bRng, -0.7, 0.7),
                randRange(bRng, 0.1, 0.6),
                randRange(bRng, -0.7, 0.7)
              )
            )
            .normalize();
          const spCurve = new THREE.CatmullRomCurve3([
            spStart,
            spStart.clone().addScaledVector(spDir, 0.55),
            spStart.clone().addScaledVector(spDir, 1.05).add(new THREE.Vector3(0, 0.2, 0)),
          ]);
          parts.push(
            buildGnarledSplineTube({
              curve: spCurve,
              tubularSegments: 6,
              radialSegments: 5,
              radiusStart: subBaseR * 0.42,
              radiusEnd: 0.016,
              collarFlare: 0.25,
              helicalTwist: 0.3,
              barkNoiseAmp: 0.14,
              deadwoodTint: true,
              capTip: true,
            })
          );
        }
        continue;
      }

      // Layer 4: Outer twigs & volumetric foliage lobe cluster
      const lobeCenter = subCurve.getPoint(0.86).clone();
      lobeCenter.y += 0.35;
      const clusterAnchors: SilvanFoliageAnchor[] = [];

      const twigCount = (isForest ? 2 : 3) + (bRng() > 0.45 ? 1 : 0);
      for (let tw = 0; tw < twigCount; tw++) {
        const twT = lerpNum(0.45, 0.98, tw / Math.max(1, twigCount - 1));
        const twStart = subCurve.getPoint(twT);
        const twTan = subCurve.getTangent(twT);

        const twAz =
          Math.atan2(twTan.z, twTan.x) + (tw % 2 === 0 ? 1 : -1) * randRange(bRng, 0.45, 1.15);
        const twPitch = randRange(bRng, 0.08, 0.78) - droop * 0.16;
        const twLen = randRange(bRng, 0.95, 1.75) * (0.85 + 0.18 * params.spread);

        const twDir = new THREE.Vector3(
          Math.cos(twAz) * Math.cos(twPitch),
          Math.sin(twPitch),
          Math.sin(twAz) * Math.cos(twPitch)
        ).normalize();

        const mid = twStart
          .clone()
          .addScaledVector(twDir, twLen * 0.52)
          .add(
            new THREE.Vector3(
              randRange(bRng, -0.24, 0.24) * gnarl,
              randRange(bRng, -0.1, 0.24),
              randRange(bRng, -0.24, 0.24) * gnarl
            )
          );
        const end = twStart
          .clone()
          .addScaledVector(twDir, twLen)
          .add(
            new THREE.Vector3(
              randRange(bRng, -0.3, 0.3) * gnarl,
              randRange(bRng, 0.05, 0.35),
              randRange(bRng, -0.3, 0.3) * gnarl
            )
          );

        const twCurve = new THREE.CatmullRomCurve3([twStart, mid, end], false, 'centripetal', 0.5);
        const twBaseR = Math.max(0.022, lerpNum(subBaseR, subTipR, twT) * 0.56);

        parts.push(
          buildGnarledSplineTube({
            curve: twCurve,
            tubularSegments: isForest ? 4 : 5,
            radialSegments: isForest ? 4 : 5,
            radiusStart: twBaseR,
            radiusEnd: 0.011,
            collarFlare: 0.2,
            collarLength: 0.3,
            helicalTwist: 0.2,
            barkNoiseAmp: 0.08,
            gnarlRibAmp: 0,
            seedOffset: b * 97 + s * 29 + tw * 7,
            uvScaleV: 1.2,
            aoBase: 0.84,
            aoTip: 0.98,
            capTip: true,
          })
        );

        clusterAnchors.push({
          pos: mid.clone(),
          dir: twDir.clone(),
          scale: randRange(bRng, 0.82, 1.15),
        });
        clusterAnchors.push({
          pos: end.clone(),
          dir: end.clone().sub(mid).normalize(),
          scale: randRange(bRng, 0.92, 1.26),
        });
      }

      const subTipPt = subCurve.getPoint(1);
      const subTipTan = subCurve.getTangent(1);
      branchTips.push(subTipPt.clone());
      clusterAnchors.push({
        pos: subTipPt.clone(),
        dir: subTipTan.clone(),
        scale: randRange(bRng, 1.0, 1.32),
      });

      foliageClusters.push({
        center: lobeCenter,
        radius: 1.95,
        anchors: clusterAnchors,
      });
    }

    // Terminal crown twigs at tip of each primary hero bough
    const tipPt = boughCurve.getPoint(1);
    const tipTan = boughCurve.getTangent(1);
    const tipAnchors: SilvanFoliageAnchor[] = [];
    const tipTwigCount = isForest ? 3 : 4;
    for (let k = 0; k < tipTwigCount; k++) {
      const ang = (k / tipTwigCount) * Math.PI * 2 + randRange(bRng, -0.35, 0.35);
      const dir = tipTan
        .clone()
        .add(
          new THREE.Vector3(
            Math.cos(ang) * 0.72,
            randRange(bRng, 0.2, 0.7),
            Math.sin(ang) * 0.72
          )
        )
        .normalize();
      const len = randRange(bRng, 1.05, 1.85);
      const mid = tipPt.clone().addScaledVector(dir, len * 0.5).add(new THREE.Vector3(0, 0.14, 0));
      const end = tipPt.clone().addScaledVector(dir, len).add(new THREE.Vector3(0, 0.26, 0));
      const twCurve = new THREE.CatmullRomCurve3([tipPt.clone(), mid, end]);
      parts.push(
        buildGnarledSplineTube({
          curve: twCurve,
          tubularSegments: isForest ? 4 : 5,
          radialSegments: isForest ? 4 : 5,
          radiusStart: boughTipR * 0.65,
          radiusEnd: 0.012,
          collarFlare: 0.22,
          barkNoiseAmp: 0.08,
          gnarlRibAmp: 0,
          uvScaleV: 1.2,
          aoBase: 0.86,
          aoTip: 1.0,
          capTip: true,
        })
      );
      tipAnchors.push({ pos: mid, dir, scale: 0.95 });
      tipAnchors.push({ pos: end, dir, scale: 1.18 });
    }
    foliageClusters.push({
      center: tipPt.clone().add(new THREE.Vector3(0, 0.55, 0)),
      radius: 2.1,
      anchors: tipAnchors,
    });
  }

  // Lower trunk weathered silver deadwood snags
  if (deadwood > 0.22) {
    const dRng = createSilvanRng(skeleton.seed + 55103);
    const snagCount = deadwood > 0.68 ? 2 : 1;
    for (let d = 0; d < snagCount; d++) {
      const t = randRange(dRng, 0.34, 0.62);
      const origin = trunkCurve.getPoint(t);
      const az = randRange(dRng, 0, Math.PI * 2);
      const len = (1.35 + deadwood * 1.4) * randRange(dRng, 0.8, 1.25);
      const p1 = origin.clone().add(
        new THREE.Vector3(
          Math.cos(az) * len * 0.52,
          randRange(dRng, 0.15, 0.55),
          Math.sin(az) * len * 0.52
        )
      );
      const p2 = p1.clone().add(
        new THREE.Vector3(
          Math.cos(az + randRange(dRng, -0.5, 0.5)) * len * 0.52,
          randRange(dRng, -0.2, 0.55),
          Math.sin(az + randRange(dRng, -0.5, 0.5)) * len * 0.52
        )
      );
      const snagCurve = new THREE.CatmullRomCurve3([origin, p1, p2]);
      parts.push(
        buildGnarledSplineTube({
          curve: snagCurve,
          tubularSegments: isForest ? 7 : 9,
          radialSegments: isForest ? 6 : 7,
          radiusStart: skeleton.trunk.baseRadius * 0.24,
          radiusEnd: 0.028,
          collarFlare: 0.42,
          collarLength: 0.26,
          helicalTwist: 0.85 * twist,
          barkNoiseAmp: 0.16,
          gnarlRibAmp: 0.09,
          deadwoodTint: true,
          capTip: true,
        })
      );
    }
  }

  const woodGeometry = mergeGeometries(parts, false);
  parts.forEach((g) => g.dispose());

  const vCount = woodGeometry.attributes.position.count;
  woodGeometry.setAttribute(
    'aPaintHsv',
    new THREE.BufferAttribute(new Float32Array(vCount * 3), 3)
  );
  woodGeometry.computeBoundingBox();
  woodGeometry.computeBoundingSphere();

  const trunkTopY = Math.max(1.8, trunkCurve.getPoint(1).y);
  const maxWoodY = woodGeometry.boundingBox?.max.y ?? trunkTopY + 3.5;
  branchAnchors.sort((a, b) => b.length * b.thickness - a.length * a.thickness);

  return {
    woodGeometry,
    foliageClusters,
    handles,
    guideCurves,
    branchTips,
    branchAnchors,
    trunkCurve,
    trunkTopY,
    treeHeight: Math.max(3.5, maxWoodY + 1.2),
  };
}

// ============================================================================
// 5. CACHED 3D COMPOUND OAK SPRIG TEMPLATE & TYPED-ARRAY FOLIAGE MERGER
// ============================================================================

interface CachedSprigTemplate {
  vertCount: number;
  indexCount: number;
  positions: Float32Array;
  normals: Float32Array;
  uvs: Float32Array;
  shades: Float32Array;
  tipFlex: Float32Array;
  indices: Uint16Array;
}

let _cachedSprigTemplate: CachedSprigTemplate | null = null;

function buildSingle3DOakLeafGeometry(
  length: number,
  width: number,
  arch: number,
  vFold: number,
  twist: number,
  shadeTint: number
): THREE.BufferGeometry {
  const cols = 3;
  const rows = 3;
  const positions: number[] = [];
  const uvs: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];

  for (let r = 0; r < rows; r++) {
    const v = r / (rows - 1);
    const zPos = v * length;
    const archY = Math.sin(v * Math.PI) * arch - Math.pow(v, 2.0) * arch * 0.45;
    const localTwist = (v - 0.15) * twist;
    const cosTw = Math.cos(localTwist);
    const sinTw = Math.sin(localTwist);

    for (let c = 0; c < cols; c++) {
      const u = c / (cols - 1);
      const side = (u - 0.5) * 2;
      const lx = side * width * 0.5;
      const ly = Math.abs(side) * vFold * (0.25 + 0.75 * Math.sin(v * Math.PI * 0.92));

      const rx = lx * cosTw - ly * sinTw;
      const ry = lx * sinTw + ly * cosTw + archY;

      positions.push(rx, ry, zPos);
      uvs.push(u, v);

      const lum = clampNum(shadeTint * (0.86 + 0.18 * v), 0.55, 1.15);
      colors.push(lum, lum, lum);
    }
  }

  for (let r = 0; r < rows - 1; r++) {
    for (let c = 0; c < cols - 1; c++) {
      const a = r * cols + c;
      const b = (r + 1) * cols + c;
      const d = r * cols + (c + 1);
      const e = (r + 1) * cols + (c + 1);
      indices.push(a, b, d, d, b, e);
    }
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geom.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geom.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geom.setIndex(indices);
  geom.computeVertexNormals();
  return geom;
}

function getOakSprigTemplate(): CachedSprigTemplate {
  if (_cachedSprigTemplate) return _cachedSprigTemplate;

  const leafGeoms: THREE.BufferGeometry[] = [];
  const rng = createSilvanRng(1337);
  const goldenAngle = 2.399963229728653;

  const leafSpecs = [
    { t: 0.1, yaw: 0.0, pitch: -0.24, roll: 0.38, len: 0.5, wid: 0.31, arch: 0.085, fold: 0.055, twist: 0.25, shade: 0.84 },
    { t: 0.22, yaw: goldenAngle, pitch: -0.1, roll: -0.42, len: 0.53, wid: 0.33, arch: 0.095, fold: 0.06, twist: -0.24, shade: 0.88 },
    { t: 0.36, yaw: goldenAngle * 2, pitch: 0.14, roll: 0.3, len: 0.55, wid: 0.34, arch: 0.1, fold: 0.062, twist: 0.2, shade: 0.92 },
    { t: 0.5, yaw: goldenAngle * 3, pitch: -0.06, roll: -0.35, len: 0.54, wid: 0.33, arch: 0.09, fold: 0.058, twist: -0.28, shade: 0.95 },
    { t: 0.66, yaw: goldenAngle * 4, pitch: 0.32, roll: 0.26, len: 0.52, wid: 0.32, arch: 0.09, fold: 0.055, twist: 0.22, shade: 0.99 },
    { t: 0.8, yaw: goldenAngle * 5, pitch: 0.12, roll: -0.32, len: 0.48, wid: 0.29, arch: 0.08, fold: 0.05, twist: -0.2, shade: 1.03 },
    { t: 0.92, yaw: goldenAngle * 6, pitch: 0.58, roll: 0.14, len: 0.46, wid: 0.28, arch: 0.075, fold: 0.048, twist: 0.16, shade: 1.07 },
  ];

  const shootLength = 0.56;
  const mat = new THREE.Matrix4();
  const euler = new THREE.Euler();
  const quat = new THREE.Quaternion();
  const pos = new THREE.Vector3();
  const scale = new THREE.Vector3(1, 1, 1);

  for (const s of leafSpecs) {
    const g = buildSingle3DOakLeafGeometry(s.len, s.wid, s.arch, s.fold, s.twist, s.shade);
    const radialAngle = s.yaw + randRange(rng, -0.14, 0.14);
    const elevation = s.pitch + randRange(rng, -0.1, 0.1);
    const zOffset = (s.t - 0.45) * shootLength;
    const radOffset = 0.038;

    pos.set(Math.sin(radialAngle) * radOffset, Math.cos(radialAngle) * radOffset * 0.6, zOffset);
    euler.set(-elevation, radialAngle, s.roll, 'YXZ');
    quat.setFromEuler(euler);
    mat.compose(pos, quat, scale);
    g.applyMatrix4(mat);
    leafGeoms.push(g);
  }

  const sprig = mergeGeometries(leafGeoms, false);
  leafGeoms.forEach((g) => g.dispose());

  sprig.computeBoundingBox();
  const center = new THREE.Vector3();
  sprig.boundingBox!.getCenter(center);

  const posAttr = sprig.attributes.position as THREE.BufferAttribute;
  const normAttr = sprig.attributes.normal as THREE.BufferAttribute;
  const uvAttr = sprig.attributes.uv as THREE.BufferAttribute;
  const colAttr = sprig.attributes.color as THREE.BufferAttribute;
  const idxAttr = sprig.getIndex()!;

  const vertCount = posAttr.count;
  const indexCount = idxAttr.count;

  const positions = new Float32Array(vertCount * 3);
  const normals = new Float32Array(vertCount * 3);
  const uvs = new Float32Array(vertCount * 2);
  const shades = new Float32Array(vertCount);
  const tipFlex = new Float32Array(vertCount);
  const indices = new Uint16Array(indexCount);

  const radial = new THREE.Vector3();
  const n = new THREE.Vector3();

  for (let i = 0; i < vertCount; i++) {
    const px = posAttr.getX(i);
    const py = posAttr.getY(i);
    const pz = posAttr.getZ(i);

    positions[i * 3] = px;
    positions[i * 3 + 1] = py;
    positions[i * 3 + 2] = pz;

    radial.set(px - center.x, py - center.y, pz - center.z);
    n.set(normAttr.getX(i), normAttr.getY(i), normAttr.getZ(i));
    if (radial.lengthSq() > 1e-5) {
      radial.normalize();
      n.lerp(radial, 0.38).normalize();
    }
    normals[i * 3] = n.x;
    normals[i * 3 + 1] = n.y;
    normals[i * 3 + 2] = n.z;

    uvs[i * 2] = uvAttr.getX(i);
    uvs[i * 2 + 1] = uvAttr.getY(i);
    shades[i] = colAttr.getX(i);
    tipFlex[i] = smoothstepNum(0.05, 0.55, Math.hypot(px, py, pz));
  }

  for (let i = 0; i < indexCount; i++) {
    indices[i] = idxAttr.getX(i);
  }

  sprig.dispose();
  _cachedSprigTemplate = {
    vertCount,
    indexCount,
    positions,
    normals,
    uvs,
    shades,
    tipFlex,
    indices,
  };
  return _cachedSprigTemplate;
}

export function buildMergedSilvanFoliageGeometry(options: {
  foliageClusters: SilvanFoliageCluster[];
  params: SilvanOakParams;
  season: SilvanOakSeasonMeta;
  seed: number;
  config: StylizedCanopyConfig;
  detail: 'studio' | 'forest';
}): { geometry: THREE.BufferGeometry | null; sprigCount: number; leafCount: number } {
  const { foliageClusters, params, season, seed, config, detail } = options;
  const density = params.leafDensity;
  if (density <= 0.01 || foliageClusters.length === 0) {
    return { geometry: null, sprigCount: 0, leafCount: 0 };
  }

  const rng = createSilvanRng(seed + 99401);
  const isForest = detail === 'forest';

  const crownCenter = new THREE.Vector3();
  let minY = Infinity;
  let maxY = -Infinity;
  for (const c of foliageClusters) {
    crownCenter.add(c.center);
    if (c.center.y < minY) minY = c.center.y;
    if (c.center.y > maxY) maxY = c.center.y;
  }
  crownCenter.divideScalar(foliageClusters.length);
  const heightSpan = Math.max(1.5, maxY - minY);

  const basePerAnchor = isForest ? 1.85 : 2.95;
  const maxSprigs = isForest ? 460 : 1080;

  const paletteColors = season.baseColors.map((hex) => new THREE.Color(hex));
  const globalHueNorm = (config.hueShift ?? 0) / 360;
  const globalSatShift = (config.saturationShift ?? 0) * 0.7;
  const globalValShift = (config.valueShift ?? 0) * 0.55;
  const hasGlobalHsv =
    Math.abs(globalHueNorm) > 1e-4 ||
    Math.abs(globalSatShift) > 1e-4 ||
    Math.abs(globalValShift) > 1e-4;

  interface SprigPlacement {
    px: number;
    py: number;
    pz: number;
    qx: number;
    qy: number;
    qz: number;
    qw: number;
    sx: number;
    sy: number;
    sz: number;
    cnx: number;
    cny: number;
    cnz: number;
    cr: number;
    cg: number;
    cb: number;
    phase: number;
  }

  const placements: SprigPlacement[] = [];
  const outward = new THREE.Vector3();
  const sprigPos = new THREE.Vector3();
  const lobeOut = new THREE.Vector3();
  const crownOut = new THREE.Vector3();
  const aimDir = new THREE.Vector3();
  const zeroVec = new THREE.Vector3(0, 0, 0);
  const upVec = new THREE.Vector3(0, 1, 0);
  const lookMat = new THREE.Matrix4();
  const randQuat = new THREE.Quaternion();
  const alignQuat = new THREE.Quaternion();
  const tmpEuler = new THREE.Euler();
  const color = new THREE.Color();

  for (let ci = 0; ci < foliageClusters.length; ci++) {
    const cluster = foliageClusters[ci];
    for (let ai = 0; ai < cluster.anchors.length; ai++) {
      const anchor = cluster.anchors[ai];
      const count = Math.max(1, Math.round(basePerAnchor * density * randRange(rng, 0.72, 1.3)));

      for (let k = 0; k < count; k++) {
        if (placements.length >= maxSprigs) break;

        const u = rng();
        const v = rng();
        const theta = u * Math.PI * 2;
        const phi = Math.acos(2 * v - 1);
        const rad = Math.pow(rng(), 0.58) * (0.72 + 0.36 * params.leafSize);

        const ox = Math.sin(phi) * Math.cos(theta) * rad * 1.22;
        const oy = Math.cos(phi) * rad * 0.78 + 0.14;
        const oz = Math.sin(phi) * Math.sin(theta) * rad * 1.22;

        sprigPos.set(anchor.pos.x + ox, anchor.pos.y + oy, anchor.pos.z + oz);

        lobeOut.copy(sprigPos).sub(cluster.center);
        if (lobeOut.lengthSq() < 0.001) lobeOut.set(0, 1, 0);
        lobeOut.normalize();

        crownOut.copy(sprigPos).sub(crownCenter);
        crownOut.y *= 1.25;
        if (crownOut.lengthSq() < 0.001) crownOut.set(0, 1, 0);
        crownOut.normalize();

        outward.copy(lobeOut).lerp(crownOut, 0.52).normalize();

        aimDir
          .copy(outward)
          .lerp(anchor.dir, 0.35)
          .add(
            lobeOut.set(
              randRange(rng, -0.58, 0.58),
              randRange(rng, -0.42, 0.46),
              randRange(rng, -0.58, 0.58)
            )
          )
          .normalize();

        lookMat.lookAt(aimDir, zeroVec, upVec);
        alignQuat.setFromRotationMatrix(lookMat);
        tmpEuler.set(
          randRange(rng, -0.7, 0.7),
          randRange(rng, -0.7, 0.7),
          randRange(rng, 0, Math.PI * 2)
        );
        randQuat.setFromEuler(tmpEuler);
        alignQuat.multiply(randQuat);

        const s =
          params.leafSize *
          anchor.scale *
          (isForest ? 1.12 : 1.0) *
          randRange(rng, 0.78, 1.32) *
          (0.94 + 0.14 * smoothstepNum(minY, maxY, sprigPos.y));
        const sy = s * randRange(rng, 0.88, 1.14);

        const baseColor = paletteColors[Math.floor(rng() * paletteColors.length)];
        color.copy(baseColor);
        if (hasGlobalHsv) {
          color.offsetHSL(globalHueNorm, globalSatShift, globalValShift);
        }

        const heightNorm = clampNum((sprigPos.y - minY) / heightSpan, 0, 1);
        const sunExposure = clampNum(outward.y * 0.5 + 0.5, 0, 1);
        const distFromLobe = clampNum(sprigPos.distanceTo(cluster.center) / 1.45, 0, 1);

        const brightness = lerpNum(
          0.56,
          1.24,
          heightNorm * 0.48 + sunExposure * 0.32 + distFromLobe * 0.2
        );
        color.multiplyScalar(brightness * randRange(rng, 0.91, 1.09));

        if (heightNorm > 0.58 && sunExposure > 0.55) {
          color.r = Math.min(1.15, color.r * 1.06);
          color.g = Math.min(1.15, color.g * 1.04);
        }

        placements.push({
          px: sprigPos.x,
          py: sprigPos.y,
          pz: sprigPos.z,
          qx: alignQuat.x,
          qy: alignQuat.y,
          qz: alignQuat.z,
          qw: alignQuat.w,
          sx: s,
          sy,
          sz: s,
          cnx: outward.x,
          cny: outward.y,
          cnz: outward.z,
          cr: color.r,
          cg: color.g,
          cb: color.b,
          phase: rng() * Math.PI * 2,
        });
      }
      if (placements.length >= maxSprigs) break;
    }
    if (placements.length >= maxSprigs) break;
  }

  const sprigCount = placements.length;
  if (sprigCount === 0) {
    return { geometry: null, sprigCount: 0, leafCount: 0 };
  }

  const tpl = getOakSprigTemplate();
  const totalVerts = sprigCount * tpl.vertCount;
  const totalIndices = sprigCount * tpl.indexCount;

  const positions = new Float32Array(totalVerts * 3);
  const normals = new Float32Array(totalVerts * 3);
  const uvs = new Float32Array(totalVerts * 2);
  const colors = new Float32Array(totalVerts * 3);
  const sways = new Float32Array(totalVerts * 2);
  const anchors = new Float32Array(totalVerts * 3);
  const paintHsv = new Float32Array(totalVerts * 3);
  const indices =
    totalVerts > 65535 ? new Uint32Array(totalIndices) : new Uint16Array(totalIndices);

  const vTmp = new THREE.Vector3();
  const nTmp = new THREE.Vector3();
  const qTmp = new THREE.Quaternion();
  const cnTmp = new THREE.Vector3();

  for (let sIdx = 0; sIdx < sprigCount; sIdx++) {
    const p = placements[sIdx];
    qTmp.set(p.qx, p.qy, p.qz, p.qw);
    cnTmp.set(p.cnx, p.cny, p.cnz);

    const vBase = sIdx * tpl.vertCount;
    const iBase = sIdx * tpl.indexCount;

    for (let v = 0; v < tpl.vertCount; v++) {
      const outV3 = (vBase + v) * 3;
      const outV2 = (vBase + v) * 2;

      vTmp.set(
        tpl.positions[v * 3] * p.sx,
        tpl.positions[v * 3 + 1] * p.sy,
        tpl.positions[v * 3 + 2] * p.sz
      );
      vTmp.applyQuaternion(qTmp);

      positions[outV3] = vTmp.x + p.px;
      positions[outV3 + 1] = vTmp.y + p.py;
      positions[outV3 + 2] = vTmp.z + p.pz;

      // Blend individual curved 3D leaf normal with volumetric canopy dome normal (42%)
      nTmp.set(tpl.normals[v * 3], tpl.normals[v * 3 + 1], tpl.normals[v * 3 + 2]);
      nTmp.applyQuaternion(qTmp);
      nTmp.lerp(cnTmp, 0.42).normalize();
      normals[outV3] = nTmp.x;
      normals[outV3 + 1] = nTmp.y;
      normals[outV3 + 2] = nTmp.z;

      uvs[outV2] = tpl.uvs[v * 2];
      uvs[outV2 + 1] = tpl.uvs[v * 2 + 1];

      const shade = tpl.shades[v];
      colors[outV3] = p.cr * shade;
      colors[outV3 + 1] = p.cg * shade;
      colors[outV3 + 2] = p.cb * shade;

      sways[outV2] = tpl.tipFlex[v];
      sways[outV2 + 1] = p.phase;

      anchors[outV3] = p.px;
      anchors[outV3 + 1] = p.py;
      anchors[outV3 + 2] = p.pz;
    }

    for (let k = 0; k < tpl.indexCount; k++) {
      indices[iBase + k] = vBase + tpl.indices[k];
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  geometry.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geometry.setAttribute('aSilvanSway', new THREE.BufferAttribute(sways, 2));
  geometry.setAttribute('aSilvanAnchor', new THREE.BufferAttribute(anchors, 3));
  geometry.setAttribute('aPaintHsv', new THREE.BufferAttribute(paintHsv, 3));
  geometry.setIndex(new THREE.BufferAttribute(indices, 1));
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();

  return {
    geometry,
    sprigCount,
    leafCount: sprigCount * 7,
  };
}

// ============================================================================
// 6. CACHED PROCEDURAL ANCIENT OAK BARK & QUERCUS LEAF PBR TEXTURES
// ============================================================================

interface SilvanBarkTextureSet {
  map: THREE.CanvasTexture;
  normalMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
}

interface SilvanLeafTextureSet {
  map: THREE.CanvasTexture;
  normalMap: THREE.CanvasTexture;
}

let _cachedBarkTextures: SilvanBarkTextureSet | null = null;
const _cachedGruffaloBarkMap = new Map<string, SilvanBarkTextureSet>();
let _cachedLeafTextures: SilvanLeafTextureSet | null = null;

function buildSobelNormalTexture(
  heightData: Float32Array,
  width: number,
  height: number,
  strength = 2.6,
  wrap = true
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;
  const img = ctx.createImageData(width, height);
  const out = img.data;

  const sample = (x: number, y: number): number => {
    const sx = wrap ? ((x % width) + width) % width : clampNum(x, 0, width - 1);
    const sy = wrap ? ((y % height) + height) % height : clampNum(y, 0, height - 1);
    return heightData[sy * width + sx];
  };

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const tl = sample(x - 1, y - 1);
      const t = sample(x, y - 1);
      const tr = sample(x + 1, y - 1);
      const l = sample(x - 1, y);
      const r = sample(x + 1, y);
      const bl = sample(x - 1, y + 1);
      const b = sample(x, y + 1);
      const br = sample(x + 1, y + 1);

      const dx = (tr + 2 * r + br - (tl + 2 * l + bl)) * strength;
      const dy = (bl + 2 * b + br - (tl + 2 * t + tr)) * strength;
      const dz = 1.0;
      const invLen = 1 / Math.hypot(dx, dy, dz);

      const idx = (y * width + x) * 4;
      out[idx] = Math.round((-dx * invLen * 0.5 + 0.5) * 255);
      out[idx + 1] = Math.round((-dy * invLen * 0.5 + 0.5) * 255);
      out[idx + 2] = Math.round((dz * invLen * 0.5 + 0.5) * 255);
      out[idx + 3] = 255;
    }
  }

  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = wrap ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  tex.wrapT = wrap ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

export function getSilvanOakBarkTextures(size = 384): SilvanBarkTextureSet {
  if (_cachedBarkTextures) return _cachedBarkTextures;

  const albedoCanvas = document.createElement('canvas');
  albedoCanvas.width = size;
  albedoCanvas.height = size;
  const albedoCtx = albedoCanvas.getContext('2d')!;
  const albedoImg = albedoCtx.createImageData(size, size);

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = size;
  roughCanvas.height = size;
  const roughCtx = roughCanvas.getContext('2d')!;
  const roughImg = roughCtx.createImageData(size, size);

  const heightField = new Float32Array(size * size);

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;

      const warpU = tileableFbm2D(u, v, 4, 2, 3, 19) * 0.085;
      const warpV = tileableFbm2D(u, v, 3, 3, 2, 53) * 0.04;
      const wu = u + warpU;
      const wv = v + warpV;

      const n1 = tileableFbm2D(wu, wv, 14, 3, 4, 7);
      const ridge1 = 1 - Math.abs(n1);
      const primaryFurrow = Math.pow(clampNum(ridge1, 0, 1), 1.65);

      const n2 = tileableFbm2D(wu + 0.37, wv - 0.19, 26, 6, 3, 101);
      const ridge2 = 1 - Math.abs(n2);
      const secondaryFurrow = Math.pow(clampNum(ridge2, 0, 1), 1.9);

      const plateCrack = tileableFbm2D(u, v, 8, 22, 2, 211);
      const crossCut = smoothstepNum(-0.35, -0.05, plateCrack);
      const microGrain = tileableFbm2D(u, v, 48, 24, 2, 307) * 0.5 + 0.5;

      const h = clampNum(
        (primaryFurrow * 0.62 + secondaryFurrow * 0.26 + microGrain * 0.12) *
          (0.76 + 0.24 * crossCut),
        0,
        1
      );
      heightField[y * size + x] = h;

      const lichenNoise = tileableFbm2D(u, v, 10, 10, 3, 409);
      const lichenMask = smoothstepNum(0.32, 0.58, lichenNoise) * smoothstepNum(0.55, 0.88, h);

      const crevice = smoothstepNum(0.08, 0.45, h);
      const ridgeTop = smoothstepNum(0.52, 0.92, h);

      // Slightly brighter neutral-umber oak bark so StoryMaker sunlit scenes & custom tints shine
      let r = 46 + crevice * 68 + ridgeTop * 52 + (microGrain - 0.5) * 18;
      let g = 37 + crevice * 55 + ridgeTop * 46 + (microGrain - 0.5) * 15;
      let b = 29 + crevice * 42 + ridgeTop * 39 + (microGrain - 0.5) * 12;

      r = r * (1 - lichenMask * 0.42) + 148 * (lichenMask * 0.42);
      g = g * (1 - lichenMask * 0.42) + 158 * (lichenMask * 0.42);
      b = b * (1 - lichenMask * 0.42) + 134 * (lichenMask * 0.42);

      const idx = (y * size + x) * 4;
      albedoImg.data[idx] = clampNum(Math.round(r), 0, 255);
      albedoImg.data[idx + 1] = clampNum(Math.round(g), 0, 255);
      albedoImg.data[idx + 2] = clampNum(Math.round(b), 0, 255);
      albedoImg.data[idx + 3] = 255;

      const roughVal = Math.round(
        clampNum(0.97 - ridgeTop * 0.2 - microGrain * 0.05, 0.65, 0.99) * 255
      );
      roughImg.data[idx] = roughVal;
      roughImg.data[idx + 1] = roughVal;
      roughImg.data[idx + 2] = roughVal;
      roughImg.data[idx + 3] = 255;
    }
  }

  albedoCtx.putImageData(albedoImg, 0, 0);
  roughCtx.putImageData(roughImg, 0, 0);

  const map = new THREE.CanvasTexture(albedoCanvas);
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  map.needsUpdate = true;

  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.anisotropy = 4;
  roughnessMap.needsUpdate = true;

  const normalMap = buildSobelNormalTexture(heightField, size, size, 3.2, true);

  _cachedBarkTextures = { map, normalMap, roughnessMap };
  return _cachedBarkTextures;
}

/**
 * Stylized stop-motion "Gruffalo Bark": warm terra-cotta clay wood with broad hand-carved
 * vertical ribbons, smooth rounded overlapping drip-tab plates, subtle root creases,
 * velvety mahogany crevices, and zero noisy micro-grit.
 */
export function getSilvanGruffaloBarkTextures(
  barkHex = DEFAULT_GRUFFALO_BARK_HEX,
  size = 512
): SilvanBarkTextureSet {
  const normHex = /^#[0-9a-f]{6}$/i.test(barkHex) ? barkHex.toLowerCase() : DEFAULT_GRUFFALO_BARK_HEX.toLowerCase();
  const cached = _cachedGruffaloBarkMap.get(normHex);
  if (cached) return cached;

  const albedoCanvas = document.createElement('canvas');
  albedoCanvas.width = size;
  albedoCanvas.height = size;
  const albedoCtx = albedoCanvas.getContext('2d')!;
  const albedoImg = albedoCtx.createImageData(size, size);

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = size;
  roughCanvas.height = size;
  const roughCtx = roughCanvas.getContext('2d')!;
  const roughImg = roughCtx.createImageData(size, size);

  const rawHeight = new Float32Array(size * size);
  const stripTint = new Float32Array(size * size);
  const tabShadow = new Float32Array(size * size);

  // Build deterministic overlapping hand-carved clay bark strips with smooth rounded "drip/tab" ends
  const rng = createSilvanRng(841921);
  interface ClayStrip {
    u0: number;
    v0: number;
    halfW: number;
    halfH: number;
    lift: number;
    tint: number;
    warpAmp: number;
    warpPhase: number;
    warpFreq: number;
  }
  const strips: ClayStrip[] = [];
  const stripCount = 26;
  for (let i = 0; i < stripCount; i++) {
    const colBase = (i + 0.5) / stripCount;
    const u0 = (colBase + (rng() - 0.5) * 0.045 + 1) % 1;
    const v0 = rng();
    const halfW = 0.02 + rng() * 0.024;
    const halfH = 0.1 + rng() * 0.17;
    const lift = 0.24 + rng() * 0.18;
    const tint = (rng() - 0.5) * 0.14;
    strips.push({
      u0,
      v0,
      halfW,
      halfH,
      lift,
      tint,
      warpAmp: 0.008 + rng() * 0.012,
      warpPhase: rng() * Math.PI * 2,
      warpFreq: 1 + Math.floor(rng() * 2),
    });
  }

  // Secondary narrow vertical clay grooves carved between broader ribbons
  interface CarvedGroove {
    u0: number;
    v0: number;
    halfW: number;
    halfH: number;
    depth: number;
    warpAmp: number;
    warpPhase: number;
  }
  const grooves: CarvedGroove[] = [];
  const grooveCount = 20;
  for (let i = 0; i < grooveCount; i++) {
    grooves.push({
      u0: ((i + 0.25) / grooveCount + (rng() - 0.5) * 0.03 + 1) % 1,
      v0: rng(),
      halfW: 0.0075 + rng() * 0.0085,
      halfH: 0.13 + rng() * 0.22,
      depth: 0.28 + rng() * 0.16,
      warpAmp: 0.01 + rng() * 0.012,
      warpPhase: rng() * Math.PI * 2,
    });
  }

  const wrapDelta = (d: number): number => {
    let x = d - Math.round(d);
    if (x > 0.5) x -= 1;
    if (x < -0.5) x += 1;
    return x;
  };

  for (let y = 0; y < size; y++) {
    const v = y / size;
    const vTau = v * Math.PI * 2;
    for (let x = 0; x < size; x++) {
      const u = x / size;

      // 1. Broad, smooth organic vertical bark flutes (zero noisy micro-grain)
      const flowWarpU = tileableFbm2D(u, v, 2, 1, 2, 31) * 0.036;
      const wu = u + flowWarpU;
      const ribWave = Math.sin(wu * Math.PI * 2 * 10 + tileableNoise2D(u, v, 2, 2, 71) * 1.15);
      // Rounded clay ridge profile: broad smooth crowns + distinct clean grooves
      const ribNorm = ribWave * 0.5 + 0.5;
      const smoothFlute = Math.pow(smoothstepNum(0.06, 0.88, ribNorm), 0.72);
      const broadUndulation = tileableFbm2D(wu, v, 4, 2, 2, 113) * 0.5 + 0.5;

      // Very gentle smooth transverse clay-fold creases (like roots & trunk bends in Gruffalo stills)
      const horizWave = tileableNoise2D(u, v, 3, 18, 173);
      const softCrease = (smoothstepNum(-0.52, -0.18, horizWave) - 1.0) * 0.075;

      let h = 0.24 + smoothFlute * 0.36 + (broadUndulation - 0.5) * 0.1 + softCrease;
      let tBias = (broadUndulation - 0.5) * 0.08;
      let sh = 0;

      // 2. Signature Gruffalo overlapping rounded clay ribbons with rounded drip/tab ends
      for (let s = 0; s < stripCount; s++) {
        const st = strips[s];
        const duRaw = wrapDelta(u - st.u0 + Math.sin(vTau * st.warpFreq + st.warpPhase) * st.warpAmp);
        const dvRaw = wrapDelta(v - st.v0);
        if (Math.abs(duRaw) > st.halfW * 2.1 || Math.abs(dvRaw) > st.halfH + st.halfW * 2.1) {
          continue;
        }
        // Vertical capsule SDF with smooth circular rounded top/bottom tab ends
        const segHalf = Math.max(0.005, st.halfH - st.halfW);
        const clampedDv = clampNum(dvRaw, -segHalf, segHalf);
        const dCap = Math.hypot(duRaw, dvRaw - clampedDv);
        const rCap = st.halfW;

        if (dCap < rCap * 1.48) {
          if (dCap < rCap) {
            const normR = dCap / rCap;
            // Smooth pillowed clay shoulder (rounded, tactile, never sharp)
            const pillow = Math.pow(1 - normR * normR, 0.58);
            const raised = 0.44 + pillow * st.lift;
            if (raised > h) {
              h = raised;
              tBias = st.tint + pillow * 0.05;
            }
          } else {
            // Subtle warm shadow groove hugging the rounded tab lip & sides
            const rimT = 1 - (dCap - rCap) / (rCap * 0.48);
            const sideBias = duRaw > 0 ? 1.15 : 0.72;
            const bottomBias = dvRaw > segHalf ? 1.25 : 0.75;
            sh = Math.max(sh, rimT * rimT * 0.45 * sideBias * bottomBias);
          }
        }
      }

      // 3. Clean carved dark clay channels between bark strips
      for (let g = 0; g < grooveCount; g++) {
        const gr = grooves[g];
        const duRaw = wrapDelta(u - gr.u0 + Math.sin(vTau + gr.warpPhase) * gr.warpAmp);
        const dvRaw = wrapDelta(v - gr.v0);
        if (Math.abs(duRaw) > gr.halfW * 1.6 || Math.abs(dvRaw) > gr.halfH + gr.halfW * 1.6) {
          continue;
        }
        const segHalf = Math.max(0.004, gr.halfH - gr.halfW);
        const clampedDv = clampNum(dvRaw, -segHalf, segHalf);
        const dCap = Math.hypot(duRaw, dvRaw - clampedDv);
        if (dCap < gr.halfW) {
          const t = 1 - dCap / gr.halfW;
          const carve = t * t * (3 - 2 * t) * gr.depth;
          h -= carve;
          sh = Math.max(sh, t * 0.62);
        }
      }

      const idx = y * size + x;
      rawHeight[idx] = clampNum(h - sh * 0.14, 0.02, 1.0);
      stripTint[idx] = tBias;
      tabShadow[idx] = clampNum(sh, 0, 1);
    }
  }

  // Two smooth 3x3 passes on the heightfield so sculpted clay ribbons & rounded tabs feel
  // organically hand-carved with zero blocky edges, letting 3D lighting do the shading
  const heightField = new Float32Array(size * size);
  const blurPass = (src: Float32Array, dst: Float32Array) => {
    for (let y = 0; y < size; y++) {
      const ym = (y - 1 + size) % size;
      const yp = (y + 1) % size;
      for (let x = 0; x < size; x++) {
        const xm = (x - 1 + size) % size;
        const xp = (x + 1) % size;
        dst[y * size + x] =
          (src[ym * size + xm] +
            src[ym * size + x] * 2 +
            src[ym * size + xp] +
            src[y * size + xm] * 2 +
            src[y * size + x] * 4 +
            src[y * size + xp] * 2 +
            src[yp * size + xm] +
            src[yp * size + x] * 2 +
            src[yp * size + xp]) /
          16;
      }
    }
  };
  const blurTmp = new Float32Array(size * size);
  blurPass(rawHeight, blurTmp);
  blurPass(blurTmp, heightField);

  // Consistent single-tone warm terra-cotta clay albedo (barely-noticeable groove AO so
  // real 3D normal lighting shapes the sculpted ribbons without blocky dual-color banding)
  const baseCol = new THREE.Color(normHex);
  const hsl = { h: 0, s: 0, l: 0 };
  baseCol.getHSL(hsl);

  const subtleGrooveCol = new THREE.Color().setHSL(
    (hsl.h - 0.005 + 1) % 1,
    clampNum(hsl.s * 1.04, 0.1, 0.72),
    clampNum(hsl.l * 0.8, 0.14, 0.56)
  );
  const midClayCol = new THREE.Color().setHSL(
    hsl.h,
    clampNum(hsl.s, 0.1, 0.76),
    clampNum(hsl.l * 0.99, 0.2, 0.65)
  );
  const gentleCrownCol = new THREE.Color().setHSL(
    (hsl.h + 0.004) % 1,
    clampNum(hsl.s * 0.96, 0.1, 0.72),
    clampNum(hsl.l + 0.045, 0.26, 0.74)
  );
  const tmpCol = new THREE.Color();

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const pIdx = y * size + x;
      const h = heightField[pIdx];
      const sh = tabShadow[pIdx];
      const tint = stripTint[pIdx];

      const grooveMix = smoothstepNum(0.08, 0.44, h) * (1 - sh * 0.18);
      const crownMix = smoothstepNum(0.55, 0.94, h) * (1 - sh * 0.22);

      tmpCol.copy(subtleGrooveCol).lerp(midClayCol, grooveMix).lerp(gentleCrownCol, crownMix);
      if (Math.abs(tint) > 0.001) {
        tmpCol.offsetHSL(tint * 0.02, tint * 0.04, tint * 0.09);
      }

      const idx = pIdx * 4;
      albedoImg.data[idx] = clampNum(Math.round(tmpCol.r * 255), 0, 255);
      albedoImg.data[idx + 1] = clampNum(Math.round(tmpCol.g * 255), 0, 255);
      albedoImg.data[idx + 2] = clampNum(Math.round(tmpCol.b * 255), 0, 255);
      albedoImg.data[idx + 3] = 255;

      // Soft matte stop-motion clay roughness (smooth crowns ~0.82, matte grooves ~0.93)
      const roughVal = Math.round(clampNum(0.92 - crownMix * 0.1 + sh * 0.03, 0.78, 0.96) * 255);
      roughImg.data[idx] = roughVal;
      roughImg.data[idx + 1] = roughVal;
      roughImg.data[idx + 2] = roughVal;
      roughImg.data[idx + 3] = 255;
    }
  }

  albedoCtx.putImageData(albedoImg, 0, 0);
  roughCtx.putImageData(roughImg, 0, 0);

  const map = new THREE.CanvasTexture(albedoCanvas);
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  map.needsUpdate = true;

  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.anisotropy = 4;
  roughnessMap.needsUpdate = true;

  // Sculpted smooth clay normals carry the bark relief naturally under real scene lighting
  const normalMap = buildSobelNormalTexture(heightField, size, size, 3.1, true);

  const result: SilvanBarkTextureSet = { map, normalMap, roughnessMap };
  _cachedGruffaloBarkMap.set(normHex, result);
  return result;
}

export function getSilvanOakLeafTextures(size = 256): SilvanLeafTextureSet {
  if (_cachedLeafTextures) return _cachedLeafTextures;

  const albedoCanvas = document.createElement('canvas');
  albedoCanvas.width = size;
  albedoCanvas.height = size;
  const ctx = albedoCanvas.getContext('2d')!;
  const img = ctx.createImageData(size, size);
  const heightField = new Float32Array(size * size);

  const oakHalfWidth = (v: number, sideSign: number): number => {
    if (v < 0.04 || v > 0.97) return 0;
    if (v < 0.11) return 0.022;

    const lv = (v - 0.11) / 0.86;
    const envelope =
      Math.sin(Math.pow(lv, 0.72) * Math.PI) * (0.28 + 0.16 * smoothstepNum(0.15, 0.68, lv));
    const asymShift = sideSign > 0 ? 0.0 : 0.032;
    const lobePhase = (lv + asymShift) * Math.PI * 8.2;
    const lobeMod = 0.68 + 0.34 * Math.sin(lobePhase - 0.9);
    const tipBlend = smoothstepNum(0.84, 0.96, lv);
    const tipWidth = Math.sqrt(Math.max(0, 1 - Math.pow((lv - 0.84) / 0.16, 2))) * 0.15;

    return Math.max(0, envelope * lobeMod * (1 - tipBlend) + tipWidth * tipBlend);
  };

  for (let y = 0; y < size; y++) {
    const v = 1 - y / (size - 1);
    for (let x = 0; x < size; x++) {
      const u = x / (size - 1);
      const midX = 0.5 + Math.sin(v * Math.PI) * 0.014;
      const dx = u - midX;
      const absDx = Math.abs(dx);
      const sideSign = dx >= 0 ? 1 : -1;

      const maxW = oakHalfWidth(v, sideSign);
      const idx = (y * size + x) * 4;

      const edgeDist = maxW - absDx;
      const alpha = smoothstepNum(-0.006, 0.014, edgeDist);
      const edgeNorm = maxW > 0.001 ? clampNum(absDx / maxW, 0, 1) : 1;

      const midribW = 0.019 * (1 - v * 0.72);
      const midrib = Math.exp(-Math.pow(absDx / Math.max(0.003, midribW), 2));

      const veinCoord = (v - 0.11 - absDx * 0.58) * 16.5;
      const veinWave = Math.abs(Math.sin(veinCoord * Math.PI));
      const lateralVein =
        Math.pow(1 - veinWave, 9.0) * smoothstepNum(0.11, 0.18, v) * (1 - edgeNorm * 0.35);

      const mottle = tileableFbm2D(u, v, 8, 8, 3, 73) * 0.5 + 0.5;
      const cellDetail = tileableFbm2D(u, v, 24, 24, 2, 131) * 0.5 + 0.5;

      const pillow = Math.sin(veinCoord * Math.PI) * 0.12 * (1 - edgeNorm * 0.5);
      const h = clampNum(
        0.5 + midrib * 0.32 + lateralVein * 0.14 + pillow + (cellDetail - 0.5) * 0.06,
        0,
        1
      );
      heightField[y * size + x] = h;

      const tipBright = smoothstepNum(0.12, 0.92, v) * 0.14;
      const edgeHighlight = smoothstepNum(0.75, 0.98, edgeNorm) * 0.08;
      const veinLift = midrib * 0.22 + lateralVein * 0.12;
      const baseLum = clampNum(
        0.74 + tipBright + edgeHighlight + (mottle - 0.5) * 0.14 + (cellDetail - 0.5) * 0.06,
        0.54,
        0.99
      );

      const isStem = v < 0.12;
      const r = isStem ? 145 : Math.round(clampNum((baseLum * 0.96 + veinLift * 0.18) * 255, 0, 255));
      const g = isStem ? 132 : Math.round(clampNum((baseLum * 1.0 + veinLift * 0.16) * 255, 0, 255));
      const b = isStem ? 98 : Math.round(clampNum((baseLum * 0.88 + veinLift * 0.08) * 255, 0, 255));

      img.data[idx] = r;
      img.data[idx + 1] = g;
      img.data[idx + 2] = b;
      img.data[idx + 3] = Math.round(alpha * 255);
    }
  }

  ctx.putImageData(img, 0, 0);

  const map = new THREE.CanvasTexture(albedoCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.ClampToEdgeWrapping;
  map.wrapT = THREE.ClampToEdgeWrapping;
  map.anisotropy = 4;
  map.needsUpdate = true;

  const normalMap = buildSobelNormalTexture(heightField, size, size, 2.0, false);

  _cachedLeafTextures = { map, normalMap };
  return _cachedLeafTextures;
}

// ============================================================================
// 7. WEBGPU / TSL-NATIVE SILVAN BARK & FOLIAGE NODE MATERIALS
// ============================================================================

const DEFAULT_SILVAN_WIND_UNIFORM = uniform(1.0);
const _silvanFloatWrapCache = new WeakMap<object, ReturnType<typeof float>>();
const _silvanUniformIds = new WeakMap<object, number>();
let _nextSilvanUniformId = 1;

function getSilvanUniformId(u: object): number {
  let id = _silvanUniformIds.get(u);
  if (!id) {
    id = _nextSilvanUniformId++;
    _silvanUniformIds.set(u, id);
  }
  return id;
}

function resolveSilvanFloatNode(u: { value: number }): ReturnType<typeof float> {
  if ((u as unknown as { isNode?: boolean })?.isNode) {
    return u as unknown as ReturnType<typeof float>;
  }
  let cached = _silvanFloatWrapCache.get(u);
  if (!cached) {
    cached = uniform(u.value) as unknown as ReturnType<typeof float>;
    _silvanFloatWrapCache.set(u, cached);
  }
  return cached;
}

const _silvanBarkPosCache = new Map<string, ReturnType<typeof vec3>>();
const _silvanBarkColCache = new Map<string, ReturnType<typeof vec4>>();
const _silvanLeafPosCache = new Map<string, ReturnType<typeof vec3>>();
const _silvanLeafColCache = new Map<string, ReturnType<typeof vec4>>();
const _silvanLeafOpacityCache = new Map<string, ReturnType<typeof vec4>['a']>();
const _silvanLeafEmissiveCache = new Map<string, ReturnType<typeof vec3>>();

function createSilvanBarkNodeMaterial(options: {
  config: StylizedCanopyConfig;
  params: SilvanOakParams;
  style: VisualStyleId;
  sceneryTextures?: Partial<Record<SceneryTextureSlot, SurfaceTextureSettings>>;
  timeUniform: { value: number };
  weatherWindUniform: { value: number };
  treeHeight: number;
}): NodeMaterial {
  const { config, params, style, sceneryTextures, timeUniform, weatherWindUniform, treeHeight } =
    options;
  const barkStyle: TreeBarkStyle = params.barkStyle ?? 'gruffalo';
  const effectiveBarkHex = params.barkColor ?? DEFAULT_GRUFFALO_BARK_HEX;
  const reliefVal = clampNum(config.barkBumpStrength ?? 0.45, 0, 1);

  let barkMap: THREE.Texture;
  let barkNormal: THREE.Texture;
  let barkRoughMap: THREE.Texture | null = null;
  let normalStrength = 1.65 + reliefVal * 1.35;
  let baseRoughness = 0.94;

  if (barkStyle === 'gruffalo') {
    const gruffTex = getSilvanGruffaloBarkTextures(effectiveBarkHex);
    barkMap = gruffTex.map;
    barkNormal = gruffTex.normalMap;
    barkRoughMap = gruffTex.roughnessMap;
    // Let clean sculpted clay normals drive the bark relief over the uniform terra-cotta tone
    normalStrength = 1.35 + reliefVal * 1.15;
    baseRoughness = 0.9;
  } else if (barkStyle === 'ancientSilvan') {
    const ancientTex = getSilvanOakBarkTextures();
    barkMap = ancientTex.map;
    barkNormal = ancientTex.normalMap;
    barkRoughMap = ancientTex.roughnessMap;
  } else {
    const procTex = getProceduralBarkTextures(
      barkStyle,
      effectiveBarkHex,
      config.barkLineIntensity ?? 0.58,
      config.barkLineDensity ?? 1.0
    );
    barkMap = procTex.map;
    barkNormal = procTex.normalMap;
    barkRoughMap = null;
    normalStrength = 1.2 + reliefVal * 1.2;
  }

  const rawMat =
    style === 'celToon'
      ? new THREE.MeshToonMaterial({
          color: '#ffffff',
          map: barkMap,
          normalMap: barkNormal,
          normalScale: new THREE.Vector2(normalStrength * 0.75, normalStrength * 0.75),
          gradientMap: getTerrainTextureAtlas().toonGradient,
        })
      : new THREE.MeshStandardMaterial({
          color: '#ffffff',
          map: barkMap,
          normalMap: barkNormal,
          normalScale: new THREE.Vector2(normalStrength, normalStrength),
          ...(barkRoughMap ? { roughnessMap: barkRoughMap } : {}),
          roughness: baseRoughness,
          metalness: 0.02,
          envMapIntensity: 0.35,
        });

  const effectiveBarkOverride = config.barkTexture ?? sceneryTextures?.treeBark;
  if (effectiveBarkOverride?.textureId) {
    applySurfaceTextureToMaterial(rawMat, effectiveBarkOverride, {
      isToon: style === 'celToon',
    });
  }

  const nodeMat = upgradeToNodeMaterial(rawMat);
  if ((nodeMat as THREE.Material) !== rawMat) {
    rawMat.dispose();
  }

  const mossDark = new THREE.Color('#2a4419');
  const mossBright = new THREE.Color('#5c7e2e');
  if (config.mossColor && config.mossColor.toLowerCase() !== '#5d8e34') {
    const customMoss = new THREE.Color(config.mossColor);
    mossDark.copy(customMoss).multiplyScalar(0.58);
    mossBright.copy(customMoss).multiplyScalar(1.08);
  }

  const isSlicedLog = Boolean(params.logSlice?.enabled);
  nodeMat.userData.uSilvanWindAmp = isSlicedLog
    ? 0
    : Math.max(0, (params.wind ?? 0.65) * (config.windSway ?? 1.0));
  nodeMat.userData.uSilvanTreeHeight = Math.max(2.0, treeHeight);
  nodeMat.userData.uSilvanMoss = clampNum(
    isSlicedLog ? (params.logSlice?.mossAmount ?? 0.62) : (params.moss ?? 0.65),
    0,
    1.25
  );
  nodeMat.userData.uSilvanMossDark = new THREE.Vector3(mossDark.r, mossDark.g, mossDark.b);
  nodeMat.userData.uSilvanMossLight = new THREE.Vector3(mossBright.r, mossBright.g, mossBright.b);
  nodeMat.userData.hasVertexPaintHsv = true;
  nodeMat.userData._vpBakedVertexColors = true;
  nodeMat.vertexColors = false;

  const uTime = resolveSilvanFloatNode(timeUniform);
  const uWeather = resolveSilvanFloatNode(weatherWindUniform);
  const posKey = `silvan_bark_${getSilvanUniformId(uTime)}_${getSilvanUniformId(uWeather)}`;

  let posNode = _silvanBarkPosCache.get(posKey);
  if (!posNode) {
    const uWindAmp = safeMaterialReference('userData.uSilvanWindAmp', 'float', 0.65) as unknown as ReturnType<
      typeof float
    >;
    const uHeight = safeMaterialReference('userData.uSilvanTreeHeight', 'float', 8.0) as unknown as ReturnType<
      typeof float
    >;
    const effWind = uWindAmp.mul(uWeather);
    const worldPos = modelWorldMatrix.mul(vec4(positionLocal, 1.0)).xyz;
    const hNorm = tslClamp(max(0.0, positionGeometry.y).div(uHeight), 0.0, 1.3);
    // Ancient thick oak trunk stays rock-solid at the base, only upper crown limbs sway gently
    const limbFlex = pow(hNorm, 2.25);
    const phase = worldPos.x.mul(0.25).add(worldPos.z.mul(0.29));
    const swayX = sin(uTime.mul(1.25).add(phase)).mul(0.13).mul(effWind).mul(limbFlex);
    const swayZ = cos(uTime.mul(1.05).add(phase.mul(0.85))).mul(0.095).mul(effWind).mul(limbFlex);
    posNode = positionLocal.add(vec3(swayX, float(0.0), swayZ)) as unknown as ReturnType<typeof vec3>;
    _silvanBarkPosCache.set(posKey, posNode);
  }
  nodeMat.positionNode = posNode;

  const mapUuid = (nodeMat as unknown as { map?: THREE.Texture | null }).map?.uuid ?? 'nomap';
  const colKey = `silvan_bark_col_${mapUuid}`;
  let colNode = _silvanBarkColCache.get(colKey);
  if (!colNode) {
    const uMossAmt = safeMaterialReference('userData.uSilvanMoss', 'float', 0.65) as unknown as ReturnType<
      typeof float
    >;
    const uMossDark = safeMaterialReference(
      'userData.uSilvanMossDark',
      'vec3',
      new THREE.Vector3(0.16, 0.27, 0.1)
    ) as unknown as ReturnType<typeof vec3>;
    const uMossLight = safeMaterialReference(
      'userData.uSilvanMossLight',
      'vec3',
      new THREE.Vector3(0.36, 0.49, 0.18)
    ) as unknown as ReturnType<typeof vec3>;

    const wp = positionWorld;
    const patchA = sin(wp.x.mul(1.55).add(wp.z.mul(1.35)))
      .mul(cos(wp.z.mul(1.75).sub(wp.y.mul(1.15))))
      .mul(0.5)
      .add(0.5);
    const patchB = cos(wp.x.mul(4.3).sub(wp.z.mul(3.8)).add(wp.y.mul(2.9)))
      .mul(0.5)
      .add(0.5);
    const patchC = sin(wp.x.mul(9.1).add(wp.y.mul(7.7)).sub(wp.z.mul(8.4)))
      .mul(0.5)
      .add(0.5);
    const mossNoise = patchA.mul(0.52).add(patchB.mul(0.32)).add(patchC.mul(0.16));

    const upFacing = tslSmoothstep(0.24, 0.78, normalWorld.y);
    const rootDamp = float(1.0)
      .sub(tslSmoothstep(0.15, 2.25, positionGeometry.y))
      .mul(tslSmoothstep(-0.1, 0.55, normalWorld.y));
    const mossMask = tslClamp(
      upFacing
        .mul(0.88)
        .add(rootDamp.mul(0.78))
        .mul(tslSmoothstep(0.32, 0.74, mossNoise))
        .mul(uMossAmt)
        .mul(1.35),
      0.0,
      0.92
    );

    const baseBarkRgb = materialColor.rgb.mul(vertexColor().rgb);
    const mossRgb = mix(uMossDark, uMossLight, patchB);
    const mossyBarkRgb = mix(baseBarkRgb, mossRgb, mossMask);

    const vPaintHsv = attribute('aPaintHsv', 'vec3');
    const paintedRgb = applyHsvShiftLinearTsl(mossyBarkRgb, vPaintHsv);
    const snowedRgb = applyWorldSnowRgbTsl(paintedRgb.rgb, {
      isFoliage: false,
      isLeafCard: false,
      isEvergreen: false,
    });
    colNode = vec4(snowedRgb, float(1.0)) as unknown as ReturnType<typeof vec4>;
    _silvanBarkColCache.set(colKey, colNode);
  }
  nodeMat.colorNode = colNode;

  attachBotwPainterlyShader(nodeMat, {
    isFoliage: false,
    rimStrengthScale: 0.7,
    shadowLiftScale: 0.85,
    translucencyScale: 0.0,
    skipWorldSnow: true,
  });
  nodeMat.needsUpdate = true;
  return nodeMat;
}

function createSilvanFoliageNodeMaterial(options: {
  config: StylizedCanopyConfig;
  params: SilvanOakParams;
  season: SilvanOakSeasonMeta;
  style: VisualStyleId;
  timeUniform: { value: number };
  weatherWindUniform: { value: number };
  treeHeight: number;
}): NodeMaterial {
  const { config, params, season, style, timeUniform, weatherWindUniform, treeHeight } = options;
  const leafTex = getSilvanOakLeafTextures();

  const rawMat =
    style === 'celToon'
      ? new THREE.MeshToonMaterial({
          color: '#ffffff',
          map: leafTex.map,
          normalMap: leafTex.normalMap,
          normalScale: new THREE.Vector2(0.75, 0.75),
          alphaTest: 0.42,
          side: THREE.DoubleSide,
          gradientMap: getTerrainTextureAtlas().toonGradient,
        })
      : new THREE.MeshStandardMaterial({
          color: '#ffffff',
          map: leafTex.map,
          normalMap: leafTex.normalMap,
          normalScale: new THREE.Vector2(0.85, 0.85),
          alphaTest: 0.42,
          side: THREE.DoubleSide,
          roughness: 0.66,
          metalness: 0.0,
          envMapIntensity: 0.34,
        });

  const nodeMat = upgradeToNodeMaterial(rawMat);
  if ((nodeMat as THREE.Material) !== rawMat) {
    rawMat.dispose();
  }

  const backlitCol = new THREE.Color(season.backlitColor);
  nodeMat.userData.uSilvanWindAmp = Math.max(0, (params.wind ?? 0.65) * (config.windSway ?? 1.0));
  nodeMat.userData.uSilvanTreeHeight = Math.max(2.0, treeHeight);
  nodeMat.userData.uSilvanBacklit = new THREE.Vector3(backlitCol.r, backlitCol.g, backlitCol.b);
  nodeMat.userData.hasVertexPaintHsv = true;
  nodeMat.userData._vpBakedVertexColors = true;
  nodeMat.vertexColors = false;

  const uTime = resolveSilvanFloatNode(timeUniform);
  const uWeather = resolveSilvanFloatNode(weatherWindUniform);
  const posKey = `silvan_leaf_${getSilvanUniformId(uTime)}_${getSilvanUniformId(uWeather)}`;

  let posNode = _silvanLeafPosCache.get(posKey);
  if (!posNode) {
    const uWindAmp = safeMaterialReference('userData.uSilvanWindAmp', 'float', 0.65) as unknown as ReturnType<
      typeof float
    >;
    const uHeight = safeMaterialReference('userData.uSilvanTreeHeight', 'float', 8.0) as unknown as ReturnType<
      typeof float
    >;
    const effWind = uWindAmp.mul(uWeather);
    const worldPos = modelWorldMatrix.mul(vec4(positionLocal, 1.0)).xyz;

    // Synchronized upper-limb macro sway so leaves ride cleanly with moving boughs
    const hNorm = tslClamp(max(0.0, positionGeometry.y).div(uHeight), 0.0, 1.3);
    const limbFlex = pow(hNorm, 2.25);
    const treePhase = worldPos.x.mul(0.25).add(worldPos.z.mul(0.29));
    const macroX = sin(uTime.mul(1.25).add(treePhase)).mul(0.13).mul(effWind).mul(limbFlex);
    const macroZ = cos(uTime.mul(1.05).add(treePhase.mul(0.85)))
      .mul(0.095)
      .mul(effWind)
      .mul(limbFlex);

    // Per-sprig multi-frequency gust + individual 3D leaf blade tip flutter
    const swayAttr = attribute('aSilvanSway', 'vec2');
    const anchorAttr = attribute('aSilvanAnchor', 'vec3');
    const tipFlex = swayAttr.x;
    const swayPhase = swayAttr.y;

    const gust = sin(
      uTime.mul(1.45).add(anchorAttr.x.mul(0.45)).add(anchorAttr.z.mul(0.35)).add(swayPhase)
    ).add(sin(uTime.mul(2.9).add(anchorAttr.y.mul(0.65)).add(swayPhase.mul(1.7))).mul(0.45));
    const flutter = sin(uTime.mul(4.2).add(positionGeometry.z.mul(6.0)).add(swayPhase)).mul(0.42);
    const swayAmp = effWind.mul(0.125).mul(float(0.35).add(tipFlex.mul(0.65)));

    const dx = macroX.add(gust.add(flutter).mul(swayAmp));
    const dy = gust.mul(0.42).mul(swayAmp).sub(abs(flutter).mul(swayAmp).mul(0.12));
    const dz = macroZ.add(gust.mul(0.65).sub(flutter).mul(swayAmp));

    posNode = positionLocal.add(vec3(dx, dy, dz)) as unknown as ReturnType<typeof vec3>;
    _silvanLeafPosCache.set(posKey, posNode);
  }
  nodeMat.positionNode = posNode;

  const colKey = `silvan_leaf_col_${leafTex.map.uuid}`;
  let colNode = _silvanLeafColCache.get(colKey);
  if (!colNode) {
    const vPaintHsv = attribute('aPaintHsv', 'vec3');
    const baseRgb = materialColor.rgb.mul(vertexColor().rgb);
    const shiftedRgb = applyHsvShiftLinearTsl(baseRgb, vPaintHsv);
    const snowedRgb = applyWorldSnowRgbTsl(shiftedRgb.rgb, {
      isFoliage: true,
      isLeafCard: true,
      isEvergreen: false,
    });
    const texSample = texture(leafTex.map, uv());
    _silvanLeafOpacityCache.set(colKey, texSample.a);
    colNode = vec4(snowedRgb, texSample.a) as unknown as ReturnType<typeof vec4>;
    _silvanLeafColCache.set(colKey, colNode);
  }
  nodeMat.colorNode = colNode;
  const opNode = _silvanLeafOpacityCache.get(colKey);
  if (opNode) nodeMat.opacityNode = opNode;
  nodeMat.alphaTestNode = float(0.42);
  nodeMat.alphaTest = 0.42;
  nodeMat.transparent = false;
  nodeMat.side = THREE.DoubleSide;

  // Warm seasonal backlit subsurface scattering translucency when looking toward sunlight
  const emKey = 'silvan_leaf_sss';
  let emNode = _silvanLeafEmissiveCache.get(emKey);
  if (!emNode) {
    const botwU = getSharedBotwUniforms();
    const uBacklit = safeMaterialReference(
      'userData.uSilvanBacklit',
      'vec3',
      new THREE.Vector3(0.6, 0.73, 0.28)
    ) as unknown as ReturnType<typeof vec3>;
    const viewToLeaf = normalize(positionWorld.sub(cameraPosition));
    const sunForward = pow(tslClamp(dot(viewToLeaf, botwU.uSunDir), 0.0, 1.0), 2.5);
    const crownWrap = tslClamp(dot(normalWorld, botwU.uSunDir).mul(0.55).add(0.45), 0.0, 1.0);
    const topRim = tslSmoothstep(-0.25, 0.85, normalWorld.y);
    const dayGate = float(1.0).sub(tslClamp(botwU.uNightFactor, 0.0, 1.0).mul(0.82));
    emNode = uBacklit
      .mul(vertexColor().rgb)
      .mul(sunForward.mul(0.44).add(crownWrap.mul(topRim).mul(0.11)))
      .mul(dayGate) as unknown as ReturnType<typeof vec3>;
    _silvanLeafEmissiveCache.set(emKey, emNode);
  }
  (nodeMat as unknown as { emissiveNode?: unknown }).emissiveNode = emNode;

  attachBotwPainterlyShader(nodeMat, {
    isFoliage: true,
    rimStrengthScale: 0.88,
    shadowLiftScale: 0.88,
    translucencyScale: 0.85,
    skipWorldSnow: true,
  });
  nodeMat.needsUpdate = true;
  return nodeMat;
}

// ============================================================================
// 8. PUBLIC STORYMAKER BUILD ENTRYPOINT
// ============================================================================

export interface BuiltSilvanOakResult {
  group: THREE.Group;
  branchTips: THREE.Vector3[];
  branchAnchors: BranchAnchor[];
  foliageClusters: SilvanFoliageCluster[];
  handles: SilvanSculptHandle[];
  guideCurves: SilvanGuideCurve[];
  skeleton: SilvanRuntimeSkeleton;
  logStubs?: SilvanLogBranchStubMeta[];
  trunkTopY: number;
  treeHeight: number;
  rootSinkLocal: number;
  stats: {
    boughs: number;
    roots: number;
    burls: number;
    woodTris: number;
    leafCount: number;
  };
}

export function buildSilvanOakGroup(
  config: StylizedCanopyConfig,
  treeKey: string,
  style: VisualStyleId,
  timeUniform: { value: number },
  opts?: {
    baseOnly?: boolean;
    sceneryTextures?: Partial<Record<SceneryTextureSlot, SurfaceTextureSettings>>;
    weatherWindUniform?: { value: number };
    detail?: 'studio' | 'forest';
    previewIndex?: number;
  }
): BuiltSilvanOakResult {
  const params = resolveSilvanOakParams(config);
  const season =
    SILVAN_OAK_SEASONS.find((s) => s.id === params.season) ?? SILVAN_OAK_SEASONS[0];
  const detail = opts?.detail ?? 'studio';
  const weatherWindUniform = opts?.weatherWindUniform ?? DEFAULT_SILVAN_WIND_UNIFORM;

  // Use custom hand-sculpted skeleton on hero preview tree (or placed custom oak),
  // while generating unique sibling variations for non-hero preview trees & forest archetypes
  const useExactCustomSkeleton =
    Boolean(params.customSkeleton) &&
    (opts?.previewIndex === undefined || opts.previewIndex === 1);

  const effectiveSeed = useExactCustomSkeleton
    ? params.customSkeleton!.seed
    : opts?.previewIndex === 1 || treeKey === 'studio_tree_0'
    ? config.seed
    : hashTreeSeed(`${treeKey}_silvan`, config.seed);

  const skeleton = useExactCustomSkeleton
    ? deserializeSilvanSkeleton(params.customSkeleton!)
    : createSilvanOakSkeleton(effectiveSeed, params);

  if (params.logSlice?.enabled) {
    const logBarkMat = createSilvanBarkNodeMaterial({
      config,
      params,
      style,
      sceneryTextures: opts?.sceneryTextures,
      timeUniform,
      weatherWindUniform,
      treeHeight: 3.0,
    });
    const builtLog = buildSilvanSlicedLogGroup({
      skeleton,
      params,
      barkMat: logBarkMat,
      style,
      detail,
    });
    return {
      group: builtLog.group,
      branchTips: [],
      branchAnchors: [],
      foliageClusters: [],
      handles: [],
      guideCurves: [],
      skeleton,
      logStubs: builtLog.branchStubs,
      trunkTopY: builtLog.logHeight,
      treeHeight: builtLog.logHeight,
      rootSinkLocal: 0,
      stats: {
        boughs: skeleton.boughs.length,
        roots: 0,
        burls: skeleton.burls.length,
        woodTris: builtLog.woodTris,
        leafCount: 0,
      },
    };
  }

  const builtWood = buildSilvanWoodGeometry(skeleton, params, detail);

  const group = new THREE.Group();
  group.name = 'SilvanAncientOak';

  const barkMat = createSilvanBarkNodeMaterial({
    config,
    params,
    style,
    sceneryTextures: opts?.sceneryTextures,
    timeUniform,
    weatherWindUniform,
    treeHeight: builtWood.treeHeight,
  });

  const woodMesh = new THREE.Mesh(builtWood.woodGeometry, barkMat);
  woodMesh.name = 'SilvanGnarledOakWood';
  woodMesh.castShadow = true;
  woodMesh.receiveShadow = true;
  woodMesh.userData.paintPart = 'branches';
  group.add(woodMesh);

  let leafCount = 0;
  if (!opts?.baseOnly) {
    const builtLeaves = buildMergedSilvanFoliageGeometry({
      foliageClusters: builtWood.foliageClusters,
      params,
      season,
      seed: effectiveSeed,
      config,
      detail,
    });
    leafCount = builtLeaves.leafCount;

    if (builtLeaves.geometry) {
      const leafMat = createSilvanFoliageNodeMaterial({
        config,
        params,
        season,
        style,
        timeUniform,
        weatherWindUniform,
        treeHeight: builtWood.treeHeight,
      });
      const foliageMesh = new THREE.Mesh(builtLeaves.geometry, leafMat);
      foliageMesh.name = 'SilvanOak3DLeafSprigs';
      foliageMesh.castShadow = true;
      foliageMesh.receiveShadow = true;
      foliageMesh.userData.paintPart = 'leaves';
      group.add(foliageMesh);
    }
  }

  // Optional StoryMaker 3D velvety moss cushions if user enabled 3D moss cushions in Roots & Moss tab
  const extraMossMesh = buildTreeMossMesh({
    config,
    treeKey,
    style,
    trunkCurve: builtWood.trunkCurve,
    rBottom: skeleton.trunk.baseRadius,
    rTop: skeleton.trunk.topRadius,
    branchAnchors: builtWood.branchAnchors,
    detail,
    previewIndex: opts?.previewIndex,
  });
  if (extraMossMesh) {
    group.add(extraMossMesh);
  }

  const woodTris = builtWood.woodGeometry.index
    ? Math.round(builtWood.woodGeometry.index.count / 3)
    : Math.round(builtWood.woodGeometry.attributes.position.count / 3);

  return {
    group,
    branchTips: builtWood.branchTips,
    branchAnchors: builtWood.branchAnchors,
    foliageClusters: builtWood.foliageClusters,
    handles: builtWood.handles,
    guideCurves: builtWood.guideCurves,
    skeleton,
    trunkTopY: builtWood.trunkTopY,
    treeHeight: builtWood.treeHeight,
    rootSinkLocal: 0.05,
    stats: {
      boughs: skeleton.boughs.length,
      roots: skeleton.roots.length,
      burls: skeleton.burls.length,
      woodTris,
      leafCount,
    },
  };
}
