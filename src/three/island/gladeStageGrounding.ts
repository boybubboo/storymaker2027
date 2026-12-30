import * as THREE from 'three';
import { MeshStandardNodeMaterial } from 'three/webgpu';
import { attribute, float, texture, uv } from 'three/tsl';
import type {
  CustomAssetMeta,
  ScatterItem,
  StylizedCanopyConfig,
  TerrainData,
} from '../../types/maker';
import { IslandTerrain, sampleTerrainHeight } from '../../utils/terrain';
import { inferRockSizeClass } from '../world/rockBuilder';

export interface GladeStageAnchor {
  id: string;
  kind: 'log' | 'rock';
  x: number;
  y: number;
  z: number;
  radiusX: number;
  radiusZ: number;
  rotation: number;
  slope: number;
}

export interface StylizedTreePlanRef {
  item: ScatterItem;
  y: number;
  config: StylizedCanopyConfig;
}

let cachedHaloTex: THREE.CanvasTexture | null = null;
let cachedPathTex: THREE.CanvasTexture | null = null;

function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function getTrampledWarmthHaloTexture(): THREE.CanvasTexture {
  if (cachedHaloTex) return cachedHaloTex;
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const rand = mulberry32(4207);

  ctx.clearRect(0, 0, size, size);

  const img = ctx.createImageData(size, size);
  const data = img.data;
  const half = size * 0.5;

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = (x - half) / half;
      const dy = (y - half) / half;
      const ang = Math.atan2(dy, dx);
      // Organic hand-painted edge wobble so the halo never reads as a geometric circle
      const wobble =
        Math.sin(ang * 3 + 0.7) * 0.055 +
        Math.cos(ang * 5 - 1.2) * 0.042 +
        Math.sin(ang * 8 + 2.1) * 0.024;
      const d = Math.hypot(dx, dy) + wobble;

      if (d >= 1.0) continue;

      const idx = (y * size + x) * 4;
      // Inner soft contact darkening under the prop + warm pressed-earth/dry-grass mid-ring
      const contactT = Math.max(0, 1 - d / 0.56);
      const contact = contactT * contactT;
      const outerFade = Math.max(0, 1 - Math.max(0, (d - 0.14) / 0.86));
      const soft = outerFade * outerFade * (3 - 2 * outerFade);
      const mottling =
        0.5 +
        0.28 * Math.sin(dx * 7.2 + Math.cos(dy * 6.4) * 1.4) +
        0.22 * Math.cos(dy * 9.5 - dx * 5.8);

      // Blend from rich mossy-umber shadow core to warm toasted-clover/ochre rim
      const r = Math.round(48 * contact + (116 + mottling * 26) * (1 - contact));
      const g = Math.round(39 * contact + (99 + mottling * 22) * (1 - contact));
      const b = Math.round(23 * contact + (52 + mottling * 14) * (1 - contact));
      const alpha = Math.min(1, soft * (0.28 + contact * 0.34) * (0.86 + mottling * 0.22));

      data[idx] = r;
      data[idx + 1] = g;
      data[idx + 2] = b;
      data[idx + 3] = Math.round(alpha * 255);
    }
  }
  ctx.putImageData(img, 0, 0);

  // Subtle scattered dry-straw & loam flecks for close-up storybook grounding texture
  for (let i = 0; i < 160; i++) {
    const a = rand() * Math.PI * 2;
    const dist = (0.15 + Math.pow(rand(), 0.72) * 0.64) * half;
    const fx = half + Math.cos(a) * dist;
    const fy = half + Math.sin(a) * dist;
    const len = 3 + rand() * 6;
    const rot = rand() * Math.PI * 2;
    ctx.strokeStyle =
      rand() > 0.45
        ? `rgba(154, 134, 78, ${(0.12 + rand() * 0.14).toFixed(2)})`
        : `rgba(62, 48, 28, ${(0.12 + rand() * 0.14).toFixed(2)})`;
    ctx.lineWidth = 1.2 + rand() * 1.4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(fx, fy);
    ctx.lineTo(fx + Math.cos(rot) * len, fy + Math.sin(rot) * len);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  cachedHaloTex = tex;
  return tex;
}

function getDesirePathTexture(): THREE.CanvasTexture {
  if (cachedPathTex) return cachedPathTex;
  const width = 256;
  const height = 128;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;
  const rand = mulberry32(9131);

  const img = ctx.createImageData(width, height);
  const data = img.data;

  for (let y = 0; y < height; y++) {
    const v = y / (height - 1); // across path width (0..1)
    const distCenter = Math.abs(v - 0.5) * 2; // 0 at center, 1 at edges
    for (let x = 0; x < width; x++) {
      const u = x / width;
      const au = u * Math.PI * 2;
      // Seamless periodic edge wobble along U so repeated path segments never show seams
      const edgeNoise =
        Math.sin(au * 2 + 0.5) * 0.085 +
        Math.cos(au * 3 - 1.1) * 0.06 +
        Math.sin(au * 5 + 2.3) * 0.035;
      const d = distCenter + edgeNoise;
      if (d >= 1.0) continue;

      const idx = (y * width + x) * 4;
      const mottling =
        0.5 +
        0.26 * Math.sin(au * 3 + Math.cos(v * 9.0) * 1.1) +
        0.16 * Math.cos(au * 6 - v * 12.0) +
        0.08 * Math.sin(au * 9 + v * 16.0);

      // Soft worn core -> warm trampled grass-ochre shoulder -> transparent meadow edge
      const coreT = Math.max(0, 1 - d / 0.52);
      const core = coreT * coreT;
      const outerT = Math.max(0, 1 - Math.max(0, (d - 0.16) / 0.84));
      const soft = outerT * outerT * (3 - 2 * outerT);

      const r = Math.round((134 + mottling * 26) * core + (122 + mottling * 22) * (1 - core));
      const g = Math.round((109 + mottling * 22) * core + (116 + mottling * 20) * (1 - core));
      const b = Math.round((72 + mottling * 14) * core + (64 + mottling * 14) * (1 - core));
      const alpha = Math.min(1, soft * (0.34 + core * 0.34) * (0.88 + mottling * 0.2));

      data[idx] = r;
      data[idx + 1] = g;
      data[idx + 2] = b;
      data[idx + 3] = Math.round(alpha * 255);
    }
  }
  ctx.putImageData(img, 0, 0);

  // Delicate pebble crumbs & pressed grass blades along the worn tread
  for (let i = 0; i < 190; i++) {
    const px = rand() * width;
    const py = height * (0.24 + (rand() + rand()) * 0.26);
    const pr = 1.0 + rand() * 2.2;
    ctx.fillStyle =
      rand() > 0.42
        ? `rgba(164, 146, 112, ${(0.18 + rand() * 0.2).toFixed(2)})`
        : `rgba(82, 66, 44, ${(0.18 + rand() * 0.2).toFixed(2)})`;
    for (const ox of [-width, 0, width]) {
      if (px + ox < -4 || px + ox > width + 4) continue;
      ctx.beginPath();
      ctx.ellipse(px + ox, py, pr * 1.15, pr * 0.8, rand() * Math.PI, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  cachedPathTex = tex;
  return tex;
}

function createHaloMaterial(): MeshStandardNodeMaterial {
  const tex = getTrampledWarmthHaloTexture();
  const sample = texture(tex, uv());
  const mat = new MeshStandardNodeMaterial({
    roughness: 0.96,
    metalness: 0.0,
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -2,
    envMapIntensity: 0.08,
  });
  mat.colorNode = sample.rgb;
  mat.opacityNode = sample.a;
  return mat;
}

function createPathMaterial(): MeshStandardNodeMaterial {
  const tex = getDesirePathTexture();
  const sample = texture(tex, uv());
  const endFade = attribute('aFade', 'float');
  const mat = new MeshStandardNodeMaterial({
    roughness: 0.96,
    metalness: 0.0,
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -3,
    envMapIntensity: 0.08,
  });
  mat.colorNode = sample.rgb;
  mat.opacityNode = sample.a.mul(endFade).mul(float(0.92));
  return mat;
}

function estimateTerrainSlope(terrain: TerrainData, x: number, z: number): number {
  const e = 0.7;
  const hX = sampleTerrainHeight(terrain, x + e, z) - sampleTerrainHeight(terrain, x - e, z);
  const hZ = sampleTerrainHeight(terrain, x, z + e) - sampleTerrainHeight(terrain, x, z - e);
  return Math.hypot(hX, hZ) / (2 * e);
}

const LOG_NAME_RE = /\b(log|stump|bench|seat|fallen|timber)\b/i;
const ROCK_NAME_RE = /\b(rock|boulder|stone|crag)\b/i;

function collectGladeAnchors(
  terrain: TerrainData,
  stylizedCanopyTrees: StylizedTreePlanRef[],
  customAssets: CustomAssetMeta[]
): GladeStageAnchor[] {
  const anchors: GladeStageAnchor[] = [];
  const seenIds = new Set<string>();
  const waterY = IslandTerrain.waterLevel;

  // 1. Cut Silvan oak logs from stylized canopy plan (exact match with Silvan Log Studio slices)
  for (const entry of stylizedCanopyTrees) {
    const isSlicedLog =
      entry.config.treeGeneratorMode === 'silvanOak' &&
      Boolean(entry.config.silvanOak?.logSlice?.enabled);
    if (!isSlicedLog) continue;
    const item = entry.item;
    if (seenIds.has(item.id)) continue;
    const y = sampleTerrainHeight(terrain, item.x, item.z);
    if (y < waterY + 0.06) continue;
    const slope = estimateTerrainSlope(terrain, item.x, item.z);
    if (slope > 0.45) continue;

    const slice = entry.config.silvanOak!.logSlice!;
    const sliceFrac = Math.max(
      0.18,
      Math.min(1.0, Math.abs((slice.cutEndT ?? 0.65) - (slice.cutStartT ?? 0.08)))
    );
    const baseScale = Math.max(0.65, item.size || 1);
    const isHorizontal = slice.layHorizontal !== false;
    const radiusX = isHorizontal
      ? THREE.MathUtils.clamp((1.45 + sliceFrac * 1.95) * baseScale, 1.45, 4.4)
      : THREE.MathUtils.clamp(1.28 * baseScale, 1.1, 3.0);
    const radiusZ = THREE.MathUtils.clamp((isHorizontal ? 1.08 : 1.24) * baseScale, 0.95, 2.8);

    seenIds.add(item.id);
    anchors.push({
      id: item.id,
      kind: 'log',
      x: item.x,
      y,
      z: item.z,
      radiusX,
      radiusZ,
      rotation: item.rotation || 0,
      slope,
    });
  }

  // 2. Hero rocks / boulders & custom log/rock props from terrain scatter
  const assetNameMap = new Map<string, string>();
  for (const a of customAssets) {
    if (a.id && a.name) assetNameMap.set(a.id, a.name);
  }

  for (const item of terrain.scatter) {
    if (seenIds.has(item.id)) continue;

    if (item.kind === 'rock') {
      const rc = inferRockSizeClass(item.rockClass, item.size);
      if (rc === 'pebble' || (item.size || 1) < 0.55) continue;
      const y = sampleTerrainHeight(terrain, item.x, item.z);
      if (y < waterY + 0.08) continue;
      const slope = estimateTerrainSlope(terrain, item.x, item.z);
      if (slope > 0.42) continue;

      const s = Math.max(0.6, item.size || 1);
      seenIds.add(item.id);
      anchors.push({
        id: item.id,
        kind: 'rock',
        x: item.x,
        y,
        z: item.z,
        radiusX: THREE.MathUtils.clamp(1.18 * s, 1.05, 3.6),
        radiusZ: THREE.MathUtils.clamp(1.04 * s, 0.92, 3.2),
        rotation: item.rotation || 0,
        slope,
      });
    } else if (item.kind === 'custom' && item.customAssetId) {
      const label = assetNameMap.get(item.customAssetId) ?? '';
      const isLog = LOG_NAME_RE.test(label);
      const isRock = !isLog && ROCK_NAME_RE.test(label);
      if (!isLog && !isRock) continue;
      const y = sampleTerrainHeight(terrain, item.x, item.z);
      if (y < waterY + 0.08) continue;
      const slope = estimateTerrainSlope(terrain, item.x, item.z);
      if (slope > 0.42) continue;

      const s = Math.max(0.6, item.size || 1);
      seenIds.add(item.id);
      anchors.push({
        id: item.id,
        kind: isLog ? 'log' : 'rock',
        x: item.x,
        y,
        z: item.z,
        radiusX: THREE.MathUtils.clamp((isLog ? 2.0 : 1.2) * s, 1.1, 4.2),
        radiusZ: THREE.MathUtils.clamp((isLog ? 1.1 : 1.05) * s, 0.92, 2.8),
        rotation: item.rotation || 0,
        slope,
      });
    }
  }

  return anchors;
}

function buildConformingHaloGeometry(
  terrain: TerrainData,
  anchor: GladeStageAnchor
): THREE.BufferGeometry {
  const segs = 7;
  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  const cosR = Math.cos(anchor.rotation);
  const sinR = Math.sin(anchor.rotation);
  const eps = 0.25;

  for (let iy = 0; iy <= segs; iy++) {
    const v = iy / segs;
    const lz = (v * 2 - 1) * anchor.radiusZ;
    for (let ix = 0; ix <= segs; ix++) {
      const u = ix / segs;
      const lx = (u * 2 - 1) * anchor.radiusX;
      const wx = anchor.x + lx * cosR - lz * sinR;
      const wz = anchor.z + lx * sinR + lz * cosR;
      const wy = sampleTerrainHeight(terrain, wx, wz) + 0.022;

      const hL = sampleTerrainHeight(terrain, wx - eps, wz);
      const hR = sampleTerrainHeight(terrain, wx + eps, wz);
      const hD = sampleTerrainHeight(terrain, wx, wz - eps);
      const hU = sampleTerrainHeight(terrain, wx, wz + eps);
      const n = new THREE.Vector3(hL - hR, 2 * eps, hD - hU).normalize();

      positions.push(wx, wy, wz);
      normals.push(n.x, n.y, n.z);
      uvs.push(u, v);
    }
  }

  const row = segs + 1;
  for (let iy = 0; iy < segs; iy++) {
    for (let ix = 0; ix < segs; ix++) {
      const a = iy * row + ix;
      const b = a + 1;
      const c = a + row;
      const d = c + 1;
      // +Y-up CCW winding
      indices.push(a, c, b, b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  return geo;
}

function buildDesirePathGeometry(
  terrain: TerrainData,
  a: GladeStageAnchor,
  b: GladeStageAnchor
): THREE.BufferGeometry | null {
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  const dist = Math.hypot(dx, dz);
  if (dist < 1.8) return null;

  const dirX = dx / dist;
  const dirZ = dz / dist;
  const perpX = -dirZ;
  const perpZ = dirX;

  // Tuck endpoints smoothly into each prop's trampled warmth halo
  const startInset = Math.min(dist * 0.24, Math.max(a.radiusX, a.radiusZ) * 0.34);
  const endInset = Math.min(dist * 0.24, Math.max(b.radiusX, b.radiusZ) * 0.34);
  const usableDist = dist - startInset - endInset;
  if (usableDist < 0.75) return null;

  const p0x = a.x + dirX * startInset;
  const p0z = a.z + dirZ * startInset;
  const p3x = b.x - dirX * endInset;
  const p3z = b.z - dirZ * endInset;

  // Deterministic gentle organic storybook S-curve bow
  const hash = Math.sin(a.x * 12.9898 + a.z * 78.233 + b.x * 39.425 + b.z * 51.713) * 43758.5453;
  const frac = hash - Math.floor(hash);
  const side = frac > 0.5 ? 1 : -1;
  const bow = side * THREE.MathUtils.clamp(usableDist * (0.12 + (frac % 0.1) * 0.6), 0.26, 1.35);

  const p1x = p0x + (p3x - p0x) * 0.33 + perpX * bow;
  const p1z = p0z + (p3z - p0z) * 0.33 + perpZ * bow;
  const p2x = p0x + (p3x - p0x) * 0.67 + perpX * (bow * 0.38);
  const p2z = p0z + (p3z - p0z) * 0.67 + perpZ * (bow * 0.38);

  const steps = Math.max(14, Math.min(48, Math.round(usableDist * 3.2)));
  const cross = 4;
  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const fades: number[] = [];
  const indices: number[] = [];

  const bez = (t: number): [number, number] => {
    const it = 1 - t;
    const x = it * it * it * p0x + 3 * it * it * t * p1x + 3 * it * t * t * p2x + t * t * t * p3x;
    const z = it * it * it * p0z + 3 * it * it * t * p1z + 3 * it * t * t * p2z + t * t * t * p3z;
    return [x, z];
  };

  let accLen = 0;
  let prevX = p0x;
  let prevZ = p0z;
  const eps = 0.25;

  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const [cx, cz] = bez(t);
    const [nxPt, nzPt] = bez(Math.min(1, t + 0.01));
    const [pxPt, pzPt] = bez(Math.max(0, t - 0.01));
    if (i > 0) accLen += Math.hypot(cx - prevX, cz - prevZ);
    prevX = cx;
    prevZ = cz;

    let tx = nxPt - pxPt;
    let tz = nzPt - pzPt;
    const tLen = Math.hypot(tx, tz) || 1;
    tx /= tLen;
    tz /= tLen;
    const lx = -tz;
    const lz = tx;

    // Flare slightly wider where the footpath opens into each prop's trampled halo
    const flare = Math.pow(Math.abs(t - 0.5) * 2, 2);
    const halfW = THREE.MathUtils.lerp(0.46, 0.72, flare);
    const wobble = Math.sin(t * Math.PI * 3.0 + frac * 6.28) * 0.06;

    // Smoothly feather ends into both halos
    const fadeStart = THREE.MathUtils.smoothstep(t, 0.0, 0.16);
    const fadeEnd = 1 - THREE.MathUtils.smoothstep(t, 0.84, 1.0);
    const endFade = fadeStart * fadeEnd;

    for (let j = 0; j <= cross; j++) {
      const v = j / cross;
      const off = (v * 2 - 1) * halfW + wobble;
      const wx = cx + lx * off;
      const wz = cz + lz * off;
      const wy = sampleTerrainHeight(terrain, wx, wz) + 0.026;

      const hL = sampleTerrainHeight(terrain, wx - eps, wz);
      const hR = sampleTerrainHeight(terrain, wx + eps, wz);
      const hD = sampleTerrainHeight(terrain, wx, wz - eps);
      const hU = sampleTerrainHeight(terrain, wx, wz + eps);
      const n = new THREE.Vector3(hL - hR, 2 * eps, hD - hU).normalize();

      positions.push(wx, wy, wz);
      normals.push(n.x, n.y, n.z);
      uvs.push(accLen * 0.42, v);
      fades.push(endFade);
    }
  }

  const stride = cross + 1;
  for (let i = 0; i < steps; i++) {
    for (let j = 0; j < cross; j++) {
      const idx0 = i * stride + j;
      const idx1 = idx0 + 1;
      const idx2 = idx0 + stride;
      const idx3 = idx2 + 1;
      indices.push(idx0, idx1, idx2, idx1, idx3, idx2);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setAttribute('aFade', new THREE.Float32BufferAttribute(fades, 1));
  geo.setIndex(indices);
  return geo;
}

/**
 * Builds gentle terrain-conforming "trampled warmth" halos beneath hero glade props
 * (cut Silvan logs, custom logs/stumps, and above-water boulders) plus soft curved
 * desire-paths linking nearby log <-> rock pairings like a storybook stage.
 */
export function buildGladeStageGroundingGroup(
  terrain: TerrainData,
  stylizedCanopyTrees: StylizedTreePlanRef[],
  customAssets: CustomAssetMeta[]
): THREE.Group | null {
  const anchors = collectGladeAnchors(terrain, stylizedCanopyTrees, customAssets);
  if (anchors.length === 0) return null;

  const group = new THREE.Group();
  group.name = 'GladeStageGrounding';

  const haloMat = createHaloMaterial();
  const pathMat = createPathMaterial();

  // 1. Trampled warmth grounding halos under hero logs & boulders (capped for huge open worlds)
  const MAX_HALOS = 80;
  const haloAnchors = anchors.slice(0, MAX_HALOS);
  for (const anchor of haloAnchors) {
    const geo = buildConformingHaloGeometry(terrain, anchor);
    const mesh = new THREE.Mesh(geo, haloMat);
    mesh.receiveShadow = true;
    mesh.castShadow = false;
    mesh.renderOrder = 1;
    mesh.userData.isGladeGrounding = true;
    mesh.userData.skipBotwStyle = true;
    group.add(mesh);
  }

  // 2. Gentle curved desire-paths connecting cozy log <-> rock stage pairings (2.0m..16.0m)
  const logs = anchors.filter((a) => a.kind === 'log');
  const rocks = anchors.filter((a) => a.kind === 'rock');

  const pairs: { a: GladeStageAnchor; b: GladeStageAnchor; dist: number }[] = [];
  for (const log of logs) {
    let bestRock: GladeStageAnchor | null = null;
    let bestDist = Infinity;
    for (const rock of rocks) {
      const d = Math.hypot(log.x - rock.x, log.z - rock.z);
      if (d >= 2.0 && d <= 16.0 && d < bestDist) {
        bestDist = d;
        bestRock = rock;
      }
    }
    if (bestRock) {
      pairs.push({ a: log, b: bestRock, dist: bestDist });
    }
  }
  pairs.sort((p1, p2) => p1.dist - p2.dist);

  // Also link nearby log <-> log pairs only if there are no nearby rocks for a cozy campfire ring
  if (pairs.length === 0 && logs.length >= 2) {
    for (let i = 0; i < logs.length; i++) {
      for (let j = i + 1; j < logs.length; j++) {
        const d = Math.hypot(logs[i].x - logs[j].x, logs[i].z - logs[j].z);
        if (d >= 2.2 && d <= 14.0) {
          pairs.push({ a: logs[i], b: logs[j], dist: d });
        }
      }
    }
    pairs.sort((p1, p2) => p1.dist - p2.dist);
  }

  const MAX_PATHS = 4;
  for (const pair of pairs.slice(0, MAX_PATHS)) {
    const geo = buildDesirePathGeometry(terrain, pair.a, pair.b);
    if (!geo) continue;
    const mesh = new THREE.Mesh(geo, pathMat);
    mesh.receiveShadow = true;
    mesh.castShadow = false;
    mesh.renderOrder = 2;
    mesh.userData.isGladeGrounding = true;
    mesh.userData.skipBotwStyle = true;
    group.add(mesh);
  }

  return group.children.length > 0 ? group : null;
}
