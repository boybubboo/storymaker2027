import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { buildSculptedRockGeometry } from '../world/rockBuilder';

/** Deterministic 2D hash in [0, 1) */
function hash2(x: number, y: number, salt: number): number {
  const s = Math.sin(x * 127.1 + y * 311.7 + salt * 74.7) * 43758.5453123;
  return s - Math.floor(s);
}

/** Smooth periodic 2D value noise on [0, period) so textures tile seamlessly with zero edge seams */
function periodicNoise2D(x: number, y: number, period: number, salt: number): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);

  const w = (v: number) => ((v % period) + period) % period;
  const x0 = w(ix);
  const x1 = w(ix + 1);
  const y0 = w(iy);
  const y1 = w(iy + 1);

  const a = hash2(x0, y0, salt);
  const b = hash2(x1, y0, salt);
  const c = hash2(x0, y1, salt);
  const d = hash2(x1, y1, salt);

  return (a + (b - a) * ux) * (1 - uy) + (c + (d - c) * ux) * uy;
}

function periodicFbm2D(u: number, v: number, baseFreq: number, salt: number): number {
  const f1 = Math.max(2, Math.round(baseFreq));
  const f2 = f1 * 2;
  const f3 = f1 * 4;
  return (
    periodicNoise2D(u * f1, v * f1, f1, salt) * 0.56 +
    periodicNoise2D(u * f2, v * f2, f2, salt + 19) * 0.29 +
    periodicNoise2D(u * f3, v * f3, f3, salt + 43) * 0.15
  );
}

function prepColorGeo(src: THREE.BufferGeometry, colorHex: string): THREE.BufferGeometry {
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

function prepTexturedColorGeo(
  src: THREE.BufferGeometry,
  colorHex: string,
  uvOffset: [number, number] = [0, 0],
  uvScale: [number, number] = [1, 1]
): THREE.BufferGeometry {
  const g = src.index ? src.toNonIndexed() : src.clone();
  if (!g.getAttribute('normal')) g.computeVertexNormals();
  const count = g.attributes.position.count;
  const uvAttr = g.getAttribute('uv') as THREE.BufferAttribute | undefined;
  const uvs = new Float32Array(count * 2);
  if (uvAttr) {
    for (let i = 0; i < count; i++) {
      uvs[i * 2] = uvAttr.getX(i) * uvScale[0] + uvOffset[0];
      uvs[i * 2 + 1] = uvAttr.getY(i) * uvScale[1] + uvOffset[1];
    }
  }
  for (const attr of Object.keys(g.attributes)) {
    if (attr !== 'position' && attr !== 'normal') {
      g.deleteAttribute(attr);
    }
  }
  g.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  const c = new THREE.Color(colorHex);
  const cols = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    cols[i * 3] = c.r;
    cols[i * 3 + 1] = c.g;
    cols[i * 3 + 2] = c.b;
  }
  g.setAttribute('color', new THREE.BufferAttribute(cols, 3));
  return g;
}

function mergePartsSafe(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const merged = mergeGeometries(parts, false) ?? parts[0];
  for (const p of parts) {
    if (p !== merged) p.dispose();
  }
  return merged;
}

// ============================================================================
// 1. REALISTIC STREAM BOULDERS & RIVERBED COBBLES (LIGHTWEIGHT CACHED TEXTURES)
// ============================================================================

export interface RiverRockTextureSet {
  stoneMap: THREE.CanvasTexture;
  mossyStoneMap: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  stoneNormalMap: THREE.CanvasTexture;
}

let _cachedRiverRockTextures: RiverRockTextureSet | null = null;

/**
 * Generates a compact, globally cached 256×256 seamless riverstone texture set:
 * - `stoneMap`: mineral-flecked weathered granite/sandstone with hairline cracks & grain
 * - `mossyStoneMap`: weathered stream crag stone with subtle green moss pockets in crevices
 * - `bumpMap`: crisp granular stone relief + micro-fissure cracks
 * Neutral-light albedo so GPU `instanceColor` tints boulders naturally across sandstone,
 * granite, rusty riverstone, and cool slate without extra textures.
 */
export function getSharedRiverRockTextures(): RiverRockTextureSet | null {
  if (_cachedRiverRockTextures) return _cachedRiverRockTextures;
  if (typeof document === 'undefined') return null;

  const size = 512;
  const stoneCanvas = document.createElement('canvas');
  stoneCanvas.width = size;
  stoneCanvas.height = size;
  const stoneCtx = stoneCanvas.getContext('2d');

  const mossCanvas = document.createElement('canvas');
  mossCanvas.width = size;
  mossCanvas.height = size;
  const mossCtx = mossCanvas.getContext('2d');

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bumpCtx = bumpCanvas.getContext('2d');

  const normalCanvas = document.createElement('canvas');
  normalCanvas.width = size;
  normalCanvas.height = size;
  const normalCtx = normalCanvas.getContext('2d');

  if (!stoneCtx || !mossCtx || !bumpCtx || !normalCtx) return null;

  const stoneImg = stoneCtx.createImageData(size, size);
  const mossImg = mossCtx.createImageData(size, size);
  const bumpImg = bumpCtx.createImageData(size, size);
  const normalImg = normalCtx.createImageData(size, size);
  const bumpHeight = new Float32Array(size * size);
  const sd = stoneImg.data;
  const md = mossImg.data;
  const bd = bumpImg.data;
  const nd = normalImg.data;

  for (let py = 0; py < size; py++) {
    const v = py / size;
    for (let px = 0; px < size; px++) {
      const u = px / size;

      // Broad geological mottling & subtle mineral strata
      const macro = periodicFbm2D(u, v, 4, 11);
      const med = periodicFbm2D(u, v, 10, 37);
      const fine = periodicFbm2D(u, v, 24, 83);
      const microGrit = hash2(px, py, 149);

      // Domain-warped hairline rock fracture cracks (matching natural river boulders!)
      const warpU = u + (macro - 0.5) * 0.14;
      const warpV = v + (med - 0.5) * 0.14;
      const crackField = Math.abs(periodicFbm2D(warpU, warpV, 5, 211) - 0.5);
      const crack2 = Math.abs(periodicFbm2D(warpU + 0.37, warpV - 0.21, 9, 307) - 0.5);
      const crackMask =
        THREE.MathUtils.clamp(1.0 - crackField / 0.026, 0, 1) * 0.85 +
        THREE.MathUtils.clamp(1.0 - crack2 / 0.018, 0, 1) * 0.45;
      const crackDark = 1.0 - Math.min(0.62, crackMask * 0.55);

      // Subtle mineral speckling (quartz highlights + mica dark flecks)
      let fleck = 0;
      if (microGrit > 0.86) fleck = 0.11;
      else if (microGrit < 0.11) fleck = -0.13;

      // Subtle pale crustose lichen flecks on natural weathered stone
      const lichenBase = periodicFbm2D(u + 0.63, v + 0.27, 8, 521);
      const lichenMask = THREE.MathUtils.clamp((lichenBase - 0.67) * 5.2, 0, 0.46);
      const lichenR = 0.74 + fine * 0.08;
      const lichenG = 0.76 + fine * 0.07;
      const lichenB = 0.65 + fine * 0.06;

      // Neutral-warm light granite/sandstone base (~0.64..0.86) so instanceColor tints richly
      const strata = Math.sin((v * 5.0 + macro * 1.4) * Math.PI * 2) * 0.04;
      const lum = THREE.MathUtils.clamp(
        0.64 + macro * 0.18 + (med - 0.5) * 0.14 + (fine - 0.5) * 0.12 + strata + fleck,
        0.22,
        0.96
      );
      const warmShift = (macro - 0.5) * 0.06;
      const baseSr = THREE.MathUtils.clamp((lum + warmShift) * crackDark, 0, 1);
      const baseSg = THREE.MathUtils.clamp((lum + warmShift * 0.35) * crackDark, 0, 1);
      const baseSb = THREE.MathUtils.clamp((lum - warmShift * 0.65) * crackDark, 0, 1);
      const sr = THREE.MathUtils.lerp(baseSr, lichenR, lichenMask * 0.45);
      const sg = THREE.MathUtils.lerp(baseSg, lichenG, lichenMask * 0.45);
      const sb = THREE.MathUtils.lerp(baseSb, lichenB, lichenMask * 0.45);

      const idx = (py * size + px) * 4;
      sd[idx] = Math.round(sr * 255);
      sd[idx + 1] = Math.round(sg * 255);
      sd[idx + 2] = Math.round(sb * 255);
      sd[idx + 3] = 255;

      // Mossy river crag variant: organic green-olive moss clumps + ochre/sage crustose lichen patches
      const mossPatch = periodicFbm2D(u + 0.19, v + 0.41, 6, 419);
      const mossAmt = THREE.MathUtils.clamp(
        (mossPatch - 0.55) * 3.9 + crackMask * 0.38 * Math.max(0, mossPatch - 0.40),
        0,
        0.86
      );
      const mossR = 0.23 + fine * 0.14;
      const mossG = 0.45 + fine * 0.22;
      const mossB = 0.15 + fine * 0.08;
      const ochreLichen = THREE.MathUtils.clamp((periodicFbm2D(u + 0.47, v + 0.13, 10, 613) - 0.66) * 4.5, 0, 0.65);
      let mr = THREE.MathUtils.lerp(baseSr, lichenR, lichenMask * 0.82);
      let mg = THREE.MathUtils.lerp(baseSg, lichenG, lichenMask * 0.82);
      let mb = THREE.MathUtils.lerp(baseSb, lichenB, lichenMask * 0.82);
      mr = THREE.MathUtils.lerp(mr, 0.72, ochreLichen * 0.55);
      mg = THREE.MathUtils.lerp(mg, 0.61, ochreLichen * 0.55);
      mb = THREE.MathUtils.lerp(mb, 0.36, ochreLichen * 0.55);
      md[idx] = Math.round(THREE.MathUtils.lerp(mr, mossR, mossAmt) * 255);
      md[idx + 1] = Math.round(THREE.MathUtils.lerp(mg, mossG, mossAmt) * 255);
      md[idx + 2] = Math.round(THREE.MathUtils.lerp(mb, mossB, mossAmt) * 255);
      md[idx + 3] = 255;

      // Granular bump height: carved fissures + rough mineral grain
      const bumpH = THREE.MathUtils.clamp(
        (0.5 + (med - 0.5) * 0.45 + (fine - 0.5) * 0.38 + (microGrit - 0.5) * 0.22) *
          (1.0 - Math.min(0.85, crackMask * 0.78)),
        0,
        1
      );
      bumpHeight[py * size + px] = bumpH;
      const bByte = Math.round(bumpH * 255);
      bd[idx] = bByte;
      bd[idx + 1] = bByte;
      bd[idx + 2] = bByte;
      bd[idx + 3] = 255;
    }
  }

  // Derive seamless tileable tangent-space normal map from stone height & cracks
  const sampleH = (x: number, y: number) => {
    const wx = ((x % size) + size) % size;
    const wy = ((y % size) + size) % size;
    return bumpHeight[wy * size + wx];
  };
  const stoneNormalStrength = 3.4;
  for (let py = 0; py < size; py++) {
    for (let px = 0; px < size; px++) {
      const tl = sampleH(px - 1, py - 1);
      const t = sampleH(px, py - 1);
      const tr = sampleH(px + 1, py - 1);
      const l = sampleH(px - 1, py);
      const r = sampleH(px + 1, py);
      const bl = sampleH(px - 1, py + 1);
      const b = sampleH(px, py + 1);
      const br = sampleH(px + 1, py + 1);
      const dx = (tr + 2 * r + br - (tl + 2 * l + bl)) * stoneNormalStrength;
      const dy = (bl + 2 * b + br - (tl + 2 * t + tr)) * stoneNormalStrength;
      const nx = -dx;
      const ny = dy;
      const nz = 1.0;
      const inv = 1 / Math.hypot(nx, ny, nz);
      const idx = (py * size + px) * 4;
      nd[idx] = Math.round((nx * inv * 0.5 + 0.5) * 255);
      nd[idx + 1] = Math.round((ny * inv * 0.5 + 0.5) * 255);
      nd[idx + 2] = Math.round((nz * inv * 0.5 + 0.5) * 255);
      nd[idx + 3] = 255;
    }
  }

  stoneCtx.putImageData(stoneImg, 0, 0);
  mossCtx.putImageData(mossImg, 0, 0);
  bumpCtx.putImageData(bumpImg, 0, 0);
  normalCtx.putImageData(normalImg, 0, 0);

  const prepTex = (canvas: HTMLCanvasElement, isSrgb: boolean) => {
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = isSrgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.anisotropy = 4;
    tex.needsUpdate = true;
    tex.userData.isSharedPooledTexture = true;
    return tex;
  };

  _cachedRiverRockTextures = {
    stoneMap: prepTex(stoneCanvas, true),
    mossyStoneMap: prepTex(mossCanvas, true),
    bumpMap: prepTex(bumpCanvas, false),
    stoneNormalMap: prepTex(normalCanvas, false),
  };
  return _cachedRiverRockTextures;
}

/**
 * Builds one of 3 high-detail, vertex-welded, smooth-normal stream boulder variants (~980 tris each):
 * - 0: Weathered river boulder (smoothly sculpted cleavage shelves + organic strata)
 * - 1: Rugged shoreline crag boulder (paired with triplanar mossy crevice shading & moss caps)
 * - 2: Water-worn broad river boulder (smoothly tumbled granite/slate mass)
 */
export function createStreamBoulderGeometry(variant: 0 | 1 | 2): THREE.BufferGeometry {
  const shape = variant === 0 ? 'blocky' : variant === 1 ? 'crag' : 'cobble';
  const seed = variant === 0 ? 19 : variant === 1 ? 47 : 83;
  const variation = variant === 0 ? 0.56 : variant === 1 ? 0.64 : 0.44;
  // Welded indexed mesh (nonIndexed=false) + detail=6 (~980 tris) -> zero polygon facet seams!
  const geo = buildSculptedRockGeometry(shape, variation, seed, 1.0, false, 6);
  // Center boulder vertically with a slightly low anchor so it embeds solidly into riverbanks
  geo.computeBoundingBox();
  if (geo.boundingBox) {
    const centerY = (geo.boundingBox.min.y + geo.boundingBox.max.y) * 0.5;
    geo.translate(0, -centerY * 0.62, 0);
  }
  geo.computeBoundingSphere();
  return geo;
}

/**
 * Builds a smooth, high-detail, vertex-welded oval riverbed cobble/pebble (~500 tris)
 * with zero flat-shaded seams.
 */
export function createRiverPebbleGeometry(variant: 0 | 1): THREE.BufferGeometry {
  const raw = new THREE.IcosahedronGeometry(1.0, 4);
  raw.deleteAttribute('normal');
  raw.deleteAttribute('uv');
  const geo = mergeVertices(raw, 1e-4);
  raw.dispose();
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const seed = variant === 0 ? 11.3 : 27.9;
  const sx = variant === 0 ? 1.12 : 0.94;
  const sy = variant === 0 ? 0.78 : 0.86;
  const sz = variant === 0 ? 0.92 : 1.14;

  for (let i = 0; i < pos.count; i++) {
    const vx = pos.getX(i);
    const vy = pos.getY(i);
    const vz = pos.getZ(i);
    const n =
      1.0 +
      Math.sin(vx * 2.4 + vz * 1.9 + seed) * 0.08 +
      Math.cos(vy * 2.8 - vx * 2.1 + seed * 0.7) * 0.06;
    const flatBottom = vy < -0.25 ? 0.74 : 1.0;
    pos.setXYZ(i, vx * n * sx, vy * n * sy * flatBottom, vz * n * sz);
  }
  geo.computeVertexNormals();

  // Apply clean triplanar-friendly fallback UVs (main rendering uses true GPU triplanar mapping)
  const norm = geo.attributes.normal as THREE.BufferAttribute;
  const uvs = new Float32Array(pos.count * 2);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const ax = Math.abs(norm.getX(i));
    const ay = Math.abs(norm.getY(i));
    const az = Math.abs(norm.getZ(i));
    if (ay >= ax && ay >= az) {
      uvs[i * 2] = x * 0.55 + 0.5;
      uvs[i * 2 + 1] = z * 0.55 + 0.5;
    } else if (ax >= az) {
      uvs[i * 2] = z * 0.55 + 0.5;
      uvs[i * 2 + 1] = y * 0.55 + 0.5;
    } else {
      uvs[i * 2] = x * 0.55 + 0.5;
      uvs[i * 2 + 1] = y * 0.55 + 0.5;
    }
  }
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.computeBoundingSphere();
  return geo;
}

// ============================================================================
// 2. SCULPTED BOTANICAL SHORE & MEADOW WILDFLOWERS (3 DISTINCT SPECIES)
// ============================================================================

/**
 * Helper: appends a sculpted, softly cupped, ribbed botanical petal (3 lengthwise x 2 crosswise
 * strips -> smooth organic spoon shape with base-to-tip vertex color gradient, zero blocky flats!).
 */
function appendCuppedPetal(
  posArr: number[],
  colArr: number[],
  opts: {
    ang: number;
    rStart: number;
    length: number;
    maxHalfW: number;
    liftRad: number;
    curlRad: number;
    cupDepth: number;
    yBase: number;
    roundness: number; // 0.45 = slender daisy petal, 0.85 = broad rose/anemone petal
    colBase: THREE.Color;
    colMid: THREE.Color;
    colTip: THREE.Color;
    headQuat: THREE.Quaternion;
    headPos: THREE.Vector3;
  }
): void {
  const {
    ang,
    rStart,
    length,
    maxHalfW,
    liftRad,
    curlRad,
    cupDepth,
    yBase,
    roundness,
    colBase,
    colMid,
    colTip,
    headQuat,
    headPos,
  } = opts;

  const ca = Math.cos(ang);
  const sa = Math.sin(ang);
  const sx = -sa;
  const sz = ca;

  const rings = 3;
  const rows: Array<[THREE.Vector3, THREE.Vector3, THREE.Vector3, THREE.Color]> = [];
  const tmpC = new THREE.Color();

  for (let i = 0; i <= rings; i++) {
    const t = i / rings;
    // Smooth outward & vertical arc with gentle tip curl
    const curPitch = liftRad + curlRad * t * t;
    const dist = rStart + length * t;
    const r = rStart + (dist - rStart) * Math.cos(curPitch * 0.85);
    const y = yBase + length * Math.sin(curPitch) * t * 0.82;

    // Botanical petal silhouette: narrow claw at base, rounded broad belly, smoothly rounded apex
    const wProfile =
      i === rings
        ? 0.28 * roundness
        : Math.pow(Math.sin(Math.pow(t, 0.68) * Math.PI * 0.88 + 0.14), 0.72) *
          (0.65 + 0.35 * roundness);
    const hw = maxHalfW * wProfile;
    const cup = cupDepth * Math.sin(t * Math.PI);

    const cx = ca * r;
    const cz = sa * r;
    const vL = new THREE.Vector3(cx - sx * hw, y + cup, cz - sz * hw)
      .applyQuaternion(headQuat)
      .add(headPos);
    const vM = new THREE.Vector3(cx, y - cup * 0.22, cz)
      .applyQuaternion(headQuat)
      .add(headPos);
    const vR = new THREE.Vector3(cx + sx * hw, y + cup, cz + sz * hw)
      .applyQuaternion(headQuat)
      .add(headPos);

    if (t < 0.5) tmpC.copy(colBase).lerp(colMid, t * 2);
    else tmpC.copy(colMid).lerp(colTip, (t - 0.5) * 2);
    rows.push([vL, vM, vR, tmpC.clone()]);
  }

  const pushTri = (a: THREE.Vector3, cA: THREE.Color, b: THREE.Vector3, cB: THREE.Color, c: THREE.Vector3, cC: THREE.Color) => {
    posArr.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z);
    colArr.push(cA.r, cA.g, cA.b, cB.r, cB.g, cB.b, cC.r, cC.g, cC.b);
  };

  for (let i = 0; i < rings; i++) {
    const [l0, m0, r0, c0] = rows[i];
    const [l1, m1, r1, c1] = rows[i + 1];
    // Left half of cupped petal
    pushTri(l0, c0, m0, c0, l1, c1);
    pushTri(m0, c0, m1, c1, l1, c1);
    // Right half of cupped petal
    pushTri(m0, c0, r0, c0, m1, c1);
    pushTri(r0, c0, r1, c1, m1, c1);
  }
}

/** Small curved organic basal leaf around wildflower roots */
function createWildflowerLeaf(
  ox: number,
  oz: number,
  yaw: number,
  len: number,
  width: number,
  baseHex: string,
  tipHex: string
): THREE.BufferGeometry {
  const pos: number[] = [];
  const col: number[] = [];
  const c0 = new THREE.Color(baseHex);
  const c1 = new THREE.Color(tipHex);
  const cM = c0.clone().lerp(c1, 0.55);
  const ca = Math.cos(yaw);
  const sa = Math.sin(yaw);
  const sx = -sa;
  const sz = ca;

  const p0 = [ox, 0.008, oz];
  const p1L = [ox + ca * len * 0.45 - sx * width, len * 0.24, oz + sa * len * 0.45 - sz * width];
  const p1M = [ox + ca * len * 0.45, len * 0.20, oz + sa * len * 0.45];
  const p1R = [ox + ca * len * 0.45 + sx * width, len * 0.24, oz + sa * len * 0.45 + sz * width];
  const p2 = [ox + ca * len, len * 0.14, oz + sa * len];

  const tri = (a: number[], cA: THREE.Color, b: number[], cB: THREE.Color, c: number[], cC: THREE.Color) => {
    pos.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
    col.push(cA.r, cA.g, cA.b, cB.r, cB.g, cB.b, cC.r, cC.g, cC.b);
  };
  tri(p0, c0, p1L, cM, p1M, cM);
  tri(p0, c0, p1M, cM, p1R, cM);
  tri(p1L, cM, p2, c1, p1M, cM);
  tri(p1M, cM, p2, c1, p1R, cM);

  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.computeVertexNormals();
  return g;
}

/**
 * Builds one of 3 sculpted botanical wildflower clump variants (lightweight GPU-instanced,
 * ~420-560 tris per clump, zero textures needed, inspired directly by botanical flower references!):
 * - Variant 0: Oxeye Daisy clump (14 cupped ribbed white petals + golden domed pollen center)
 * - Variant 1: Sky-Blue Cupped Anemones + Nodding Fluted Bluebell Trumpet
 * - Variant 2: Layered Coral-Rose Wildflowers + Cream Buttercup companion
 * - Variant 3: Yellow Flag Iris clump (tall sword leaves + golden 3-fall blooms)
 */
export function createSculptedWildflowerVariantGeometry(variant: 0 | 1 | 2 | 3): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const tmpUp = new THREE.Vector3(0, 1, 0);

  // Basal botanical leaves anchoring the clump naturally at y = 0
  const leafCount = 5;
  for (let l = 0; l < leafCount; l++) {
    const yaw = (l / leafCount) * Math.PI * 2 + variant * 0.7 + Math.sin(l * 2.3) * 0.25;
    parts.push(
      createWildflowerLeaf(
        Math.cos(yaw) * 0.025,
        Math.sin(yaw) * 0.025,
        yaw,
        0.13 + (l % 2) * 0.04,
        0.026 + (l % 3) * 0.006,
        '#2C662C',
        '#5CA042'
      )
    );
  }

  const buildStem = (ox: number, oz: number, h: number, cx: number, cz: number, r: number, hex: string) => {
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(ox, 0, oz),
      new THREE.Vector3(ox + cx * 0.28, h * 0.36, oz + cz * 0.28),
      new THREE.Vector3(ox + cx * 0.72, h * 0.72, oz + cz * 0.72),
      new THREE.Vector3(ox + cx, h, oz + cz),
    ]);
    const tube = new THREE.TubeGeometry(curve, 6, r, 4, false);
    parts.push(prepColorGeo(tube, hex));
    tube.dispose();
    return curve;
  };

  if (variant === 0) {
    // --- VARIANT 0: SCULPTED OXEYE DAISY CLUMP ---
    const blooms: Array<[number, number, number, number, number, number]> = [
      [0.0, 0.0, 0.42, 0.055, 0.032, 1.08],
      [0.10, 0.07, 0.34, 0.068, 0.042, 0.94],
      [-0.09, 0.06, 0.37, -0.062, 0.045, 0.98],
      [0.04, -0.10, 0.30, 0.035, -0.058, 0.84],
    ];
    const cPetBase = new THREE.Color('#DCE6CE');
    const cPetMid = new THREE.Color('#FAFBF8');
    const cPetTip = new THREE.Color('#FFFFFF');

    const petPos: number[] = [];
    const petCol: number[] = [];

    for (let i = 0; i < blooms.length; i++) {
      const [ox, oz, h, cx, cz, sc] = blooms[i];
      const curve = buildStem(ox, oz, h, cx, cz, 0.0055 * sc, i % 2 === 0 ? '#3F8036' : '#4C8E3E');
      const tip = curve.getPoint(1.0);
      const tan = curve.getTangent(1.0).normalize();
      const quat = new THREE.Quaternion().setFromUnitVectors(tmpUp, tan);

      // Green calyx cup beneath daisy petals
      const calyx = new THREE.ConeGeometry(0.024 * sc, 0.024 * sc, 6);
      calyx.rotateX(Math.PI);
      calyx.translate(0, -0.01 * sc, 0);
      calyx.applyQuaternion(quat);
      calyx.translate(tip.x, tip.y, tip.z);
      parts.push(prepColorGeo(calyx, '#3B6F2E'));
      calyx.dispose();

      // Plump golden-yellow domed pollen center (warm amber collar + bright lemon crown)
      const disc = new THREE.SphereGeometry(0.026 * sc, 9, 6);
      disc.scale(1.0, 0.56, 1.0);
      const dPos = disc.attributes.position as THREE.BufferAttribute;
      const dCols = new Float32Array(dPos.count * 3);
      const cAmber = new THREE.Color('#D97706');
      const cGold = new THREE.Color('#FACC15');
      const cCrown = new THREE.Color('#FEF08A');
      const tmp = new THREE.Color();
      for (let v = 0; v < dPos.count; v++) {
        const yn = THREE.MathUtils.clamp(dPos.getY(v) / (0.015 * sc) * 0.5 + 0.5, 0, 1);
        tmp.copy(cAmber).lerp(cGold, THREE.MathUtils.clamp(yn * 1.4, 0, 1)).lerp(cCrown, Math.max(0, yn - 0.55) * 1.4);
        dCols[v * 3] = tmp.r;
        dCols[v * 3 + 1] = tmp.g;
        dCols[v * 3 + 2] = tmp.b;
      }
      disc.setAttribute('color', new THREE.BufferAttribute(dCols, 3));
      disc.translate(0, 0.006 * sc, 0);
      disc.applyQuaternion(quat);
      disc.translate(tip.x, tip.y, tip.z);
      const discNI = disc.toNonIndexed();
      disc.dispose();
      for (const a of Object.keys(discNI.attributes)) {
        if (a !== 'position' && a !== 'normal' && a !== 'color') discNI.deleteAttribute(a);
      }
      parts.push(discNI);

      // 14 slightly cupped, ribbed daisy ray petals in 2 staggered rings
      const petalCount = i === 3 ? 11 : 14;
      for (let p = 0; p < petalCount; p++) {
        const isUpper = p % 2 === 0;
        const ang = (p / petalCount) * Math.PI * 2 + i * 0.43 + Math.sin(p * 3.1) * 0.04;
        appendCuppedPetal(petPos, petCol, {
          ang,
          rStart: 0.021 * sc,
          length: (0.056 + (p % 3) * 0.005) * sc,
          maxHalfW: 0.0115 * sc,
          liftRad: isUpper ? 0.14 : 0.04,
          curlRad: -0.22,
          cupDepth: 0.004 * sc,
          yBase: (isUpper ? 0.003 : 0.001) * sc,
          roundness: 0.55,
          colBase: cPetBase,
          colMid: cPetMid,
          colTip: cPetTip,
          headQuat: quat,
          headPos: tip,
        });
      }
    }

    const petGeo = new THREE.BufferGeometry();
    petGeo.setAttribute('position', new THREE.Float32BufferAttribute(petPos, 3));
    petGeo.setAttribute('color', new THREE.Float32BufferAttribute(petCol, 3));
    petGeo.computeVertexNormals();
    parts.push(petGeo);
  } else if (variant === 1) {
    // --- VARIANT 1: GOLDEN MEADOW BUTTERCUPS + DELICATE SKY ANEMONE ---
    const buttercups: Array<[number, number, number, number, number, number]> = [
      [-0.03, 0.02, 0.33, -0.05, 0.035, 1.05],
      [0.09, -0.05, 0.29, 0.055, -0.04, 0.94],
      [-0.08, -0.08, 0.26, -0.045, -0.05, 0.88],
      [0.03, 0.08, 0.36, 0.042, 0.048, 0.96],
    ];
    const cButterBase = new THREE.Color('#D97706');
    const cButterMid = new THREE.Color('#FACC15');
    const cButterTip = new THREE.Color('#FEF08A');

    const petPos: number[] = [];
    const petCol: number[] = [];

    for (let i = 0; i < buttercups.length; i++) {
      const [ox, oz, h, cx, cz, sc] = buttercups[i];
      const curve = buildStem(ox, oz, h, cx, cz, 0.0048 * sc, '#3E7B39');
      const tip = curve.getPoint(1.0);
      const tan = curve.getTangent(1.0).normalize();
      const quat = new THREE.Quaternion().setFromUnitVectors(tmpUp, tan);

      const calyx = new THREE.ConeGeometry(0.018 * sc, 0.018 * sc, 5);
      calyx.rotateX(Math.PI);
      calyx.translate(0, -0.008 * sc, 0);
      calyx.applyQuaternion(quat);
      calyx.translate(tip.x, tip.y, tip.z);
      parts.push(prepColorGeo(calyx, '#366830'));
      calyx.dispose();

      // Golden green-amber stamen center
      const center = new THREE.SphereGeometry(0.013 * sc, 6, 5);
      center.scale(1.0, 0.72, 1.0);
      center.translate(0, 0.008 * sc, 0);
      center.applyQuaternion(quat);
      center.translate(tip.x, tip.y, tip.z);
      parts.push(prepColorGeo(center, '#B45309'));
      center.dispose();

      // 5 glossy cupped rounded buttercup petals
      for (let p = 0; p < 5; p++) {
        const ang = (p / 5) * Math.PI * 2 + i * 0.7;
        appendCuppedPetal(petPos, petCol, {
          ang,
          rStart: 0.009 * sc,
          length: 0.048 * sc,
          maxHalfW: 0.026 * sc,
          liftRad: 0.28,
          curlRad: -0.18,
          cupDepth: 0.011 * sc,
          yBase: 0.002 * sc,
          roundness: 0.96,
          colBase: cButterBase,
          colMid: cButterMid,
          colTip: cButterTip,
          headQuat: quat,
          headPos: tip,
        });
      }
    }

    const petGeo = new THREE.BufferGeometry();
    petGeo.setAttribute('position', new THREE.Float32BufferAttribute(petPos, 3));
    petGeo.setAttribute('color', new THREE.Float32BufferAttribute(petCol, 3));
    petGeo.computeVertexNormals();
    parts.push(petGeo);
  } else if (variant === 2) {
    // --- VARIANT 2: WILD PINK BLOSSOMS + BUTTERCUP COMPANION ---
    const roses: Array<[number, number, number, number, number, number]> = [
      [0.01, -0.01, 0.36, 0.05, -0.035, 1.04],
      [-0.09, 0.06, 0.30, -0.06, 0.04, 0.92],
      [0.09, 0.07, 0.28, 0.055, 0.045, 0.88],
    ];
    const cCoralDeep = new THREE.Color('#DB2777');
    const cCoralMid = new THREE.Color('#F472B6');
    const cCoralEdge = new THREE.Color('#FCE7F3');

    const petPos: number[] = [];
    const petCol: number[] = [];

    for (let i = 0; i < roses.length; i++) {
      const [ox, oz, h, cx, cz, sc] = roses[i];
      const curve = buildStem(ox, oz, h, cx, cz, 0.0054 * sc, '#3D7834');
      const tip = curve.getPoint(1.0);
      const tan = curve.getTangent(1.0).normalize();
      const quat = new THREE.Quaternion().setFromUnitVectors(tmpUp, tan);

      const calyx = new THREE.ConeGeometry(0.022 * sc, 0.022 * sc, 6);
      calyx.rotateX(Math.PI);
      calyx.translate(0, -0.009 * sc, 0);
      calyx.applyQuaternion(quat);
      calyx.translate(tip.x, tip.y, tip.z);
      parts.push(prepColorGeo(calyx, '#35662C'));
      calyx.dispose();

      // Warm golden-rose inner stamen bud
      const bud = new THREE.SphereGeometry(0.014 * sc, 7, 5);
      bud.translate(0, 0.013 * sc, 0);
      bud.applyQuaternion(quat);
      bud.translate(tip.x, tip.y, tip.z);
      parts.push(prepColorGeo(bud, '#FBBF24'));
      bud.dispose();

      // 3 layered rose rosette rings (outer broad -> mid cupped -> tight upright inner crown)
      const tiers: Array<[number, number, number, number, number, number]> = [
        // [count, rStart, len, hw, lift, yBase]
        [6, 0.012, 0.062, 0.029, 0.16, 0.002],
        [5, 0.009, 0.048, 0.024, 0.44, 0.006],
        [4, 0.005, 0.032, 0.018, 0.82, 0.010],
      ];
      for (let tIdx = 0; tIdx < tiers.length; tIdx++) {
        const [cnt, rS, len, hw, lift, yb] = tiers[tIdx];
        for (let p = 0; p < cnt; p++) {
          const ang = ((p + tIdx * 0.45) / cnt) * Math.PI * 2 + i * 0.7;
          appendCuppedPetal(petPos, petCol, {
            ang,
            rStart: rS * sc,
            length: len * sc,
            maxHalfW: hw * sc,
            liftRad: lift,
            curlRad: tIdx === 2 ? -0.14 : -0.28,
            cupDepth: (0.012 - tIdx * 0.002) * sc,
            yBase: yb * sc,
            roundness: 0.95,
            colBase: cCoralDeep,
            colMid: cCoralMid,
            colTip: cCoralEdge,
            headQuat: quat,
            headPos: tip,
          });
        }
      }
    }

    // Companion delicate 5-petal cream buttercup blossom
    const bCurve = buildStem(-0.04, -0.09, 0.27, -0.035, -0.045, 0.0044, '#4B8B3C');
    const bTip = bCurve.getPoint(1.0);
    const bTan = bCurve.getTangent(1.0).normalize();
    const bQuat = new THREE.Quaternion().setFromUnitVectors(tmpUp, bTan);
    const bCore = new THREE.SphereGeometry(0.011, 6, 4);
    bCore.translate(0, 0.006, 0);
    bCore.applyQuaternion(bQuat);
    bCore.translate(bTip.x, bTip.y, bTip.z);
    parts.push(prepColorGeo(bCore, '#EAB308'));
    bCore.dispose();

    const cCreamBase = new THREE.Color('#EAB308');
    const cCreamMid = new THREE.Color('#FEF3C7');
    const cCreamTip = new THREE.Color('#FFFBEB');
    for (let p = 0; p < 5; p++) {
      const ang = (p / 5) * Math.PI * 2 + 0.2;
      appendCuppedPetal(petPos, petCol, {
        ang,
        rStart: 0.007,
        length: 0.042,
        maxHalfW: 0.022,
        liftRad: 0.22,
        curlRad: -0.18,
        cupDepth: 0.008,
        yBase: 0.002,
        roundness: 0.9,
        colBase: cCreamBase,
        colMid: cCreamMid,
        colTip: cCreamTip,
        headQuat: bQuat,
        headPos: bTip,
      });
    }

    const petGeo = new THREE.BufferGeometry();
    petGeo.setAttribute('position', new THREE.Float32BufferAttribute(petPos, 3));
    petGeo.setAttribute('color', new THREE.Float32BufferAttribute(petCol, 3));
    petGeo.computeVertexNormals();
    parts.push(petGeo);
  } else {
    // --- VARIANT 3: YELLOW FLAG IRIS (Iris pseudacorus) SWORD BLADES + 3-FALL BLOOMS ---
    // 7 tall upright arching sword-shaped iris leaves from basal fan
    for (let l = 0; l < 7; l++) {
      const yaw = (l - 3) * 0.28 + Math.sin(l * 2.1) * 0.14;
      const spreadX = (l - 3) * 0.016;
      const spreadZ = ((l % 3) - 1) * 0.018;
      const bladeH = 0.44 + (l % 3) * 0.11;
      const segs = 4;
      const pos: number[] = [];
      const col: number[] = [];
      const cLeafBase = new THREE.Color('#27542A');
      const cLeafTip = new THREE.Color('#5A9342');
      const tmpC = new THREE.Color();
      const cosY = Math.cos(yaw);
      const sinY = Math.sin(yaw);

      const addTri = (
        ax: number, ay: number, az: number, ca: THREE.Color,
        bx: number, by: number, bz: number, cb: THREE.Color,
        cx: number, cy: number, cz: number, cc: THREE.Color
      ) => {
        pos.push(ax, ay, az, bx, by, bz, cx, cy, cz);
        col.push(ca.r, ca.g, ca.b, cb.r, cb.g, cb.b, cc.r, cc.g, cc.b);
      };

      let prevLX = spreadX - 0.014 * cosY;
      let prevLY = 0;
      let prevLZ = spreadZ + 0.014 * sinY;
      let prevRX = spreadX + 0.014 * cosY;
      let prevRY = 0;
      let prevRZ = spreadZ - 0.014 * sinY;
      let prevCol = cLeafBase.clone();

      for (let s = 1; s <= segs; s++) {
        const t = s / segs;
        const y = t * bladeH;
        const archOut = Math.pow(t, 1.85) * 0.14;
        const cx = spreadX + Math.sin(yaw) * archOut;
        const cz = spreadZ + Math.cos(yaw) * archOut;
        const hw = Math.max(0.001, 0.016 * (1 - t * 0.88));
        const curCol = cLeafBase.clone().lerp(cLeafTip, t);
        const curLX = cx - hw * cosY;
        const curLZ = cz + hw * sinY;
        const curRX = cx + hw * cosY;
        const curRZ = cz - hw * sinY;
        addTri(prevLX, prevLY, prevLZ, prevCol, prevRX, prevRY, prevRZ, prevCol, curLX, y, curLZ, curCol);
        addTri(prevRX, prevRY, prevRZ, prevCol, curRX, y, curRZ, curCol, curLX, y, curLZ, curCol);
        prevLX = curLX; prevLY = y; prevLZ = curLZ;
        prevRX = curRX; prevRY = y; prevRZ = curRZ;
        prevCol = curCol;
      }
      const bladeGeo = new THREE.BufferGeometry();
      bladeGeo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      bladeGeo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
      bladeGeo.computeVertexNormals();
      parts.push(bladeGeo);
    }

    // 3 upright flower stalks bearing classic 3-fall golden Yellow Flag Iris blooms
    const irisBlooms: Array<[number, number, number, number, number, number]> = [
      [0.0, 0.0, 0.66, 0.04, 0.03, 1.12],
      [-0.06, 0.05, 0.56, -0.05, 0.04, 0.96],
      [0.07, -0.04, 0.51, 0.05, -0.04, 0.90],
    ];
    const cIrisBeard = new THREE.Color('#B45309');
    const cIrisGold = new THREE.Color('#FACC15');
    const cIrisTip = new THREE.Color('#FEF08A');
    const petPos: number[] = [];
    const petCol: number[] = [];

    for (let i = 0; i < irisBlooms.length; i++) {
      const [ox, oz, h, cx, cz, sc] = irisBlooms[i];
      const curve = buildStem(ox, oz, h, cx, cz, 0.0056 * sc, '#396E32');
      const tip = curve.getPoint(1.0);
      const tan = curve.getTangent(1.0).normalize();
      const quat = new THREE.Quaternion().setFromUnitVectors(tmpUp, tan);

      const spathe = new THREE.ConeGeometry(0.014 * sc, 0.042 * sc, 5);
      spathe.translate(0, -0.014 * sc, 0);
      spathe.applyQuaternion(quat);
      spathe.translate(tip.x, tip.y, tip.z);
      parts.push(prepColorGeo(spathe, '#4B7D3B'));
      spathe.dispose();

      // 3 wide drooping "falls" (distinctive iris lower petals)
      for (let p = 0; p < 3; p++) {
        const ang = (p / 3) * Math.PI * 2 + i * 0.55;
        appendCuppedPetal(petPos, petCol, {
          ang,
          rStart: 0.006 * sc,
          length: 0.064 * sc,
          maxHalfW: 0.024 * sc,
          liftRad: -0.25,
          curlRad: -0.62,
          cupDepth: 0.009 * sc,
          yBase: 0.004 * sc,
          roundness: 0.85,
          colBase: cIrisBeard,
          colMid: cIrisGold,
          colTip: cIrisTip,
          headQuat: quat,
          headPos: tip,
        });
      }
      // 3 smaller upright "standards" between the falls
      for (let p = 0; p < 3; p++) {
        const ang = ((p + 0.5) / 3) * Math.PI * 2 + i * 0.55;
        appendCuppedPetal(petPos, petCol, {
          ang,
          rStart: 0.004 * sc,
          length: 0.04 * sc,
          maxHalfW: 0.011 * sc,
          liftRad: 0.92,
          curlRad: 0.25,
          cupDepth: 0.005 * sc,
          yBase: 0.008 * sc,
          roundness: 0.72,
          colBase: cIrisGold,
          colMid: cIrisGold,
          colTip: cIrisTip,
          headQuat: quat,
          headPos: tip,
        });
      }
    }
    const petGeo = new THREE.BufferGeometry();
    petGeo.setAttribute('position', new THREE.Float32BufferAttribute(petPos, 3));
    petGeo.setAttribute('color', new THREE.Float32BufferAttribute(petCol, 3));
    petGeo.computeVertexNormals();
    parts.push(petGeo);
  }

  return mergePartsSafe(parts);
}

/**
 * Half-submerged weathered driftwood log draped with lush moss cushions along the top ridge.
 */
export function createMossyDriftwoodGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.68, -0.04, 0.05),
    new THREE.Vector3(-0.22, 0.02, -0.03),
    new THREE.Vector3(0.24, 0.05, 0.04),
    new THREE.Vector3(0.68, -0.02, -0.02),
  ]);
  const trunkGeo = new THREE.TubeGeometry(curve, 14, 0.145, 9, false);
  const tPos = trunkGeo.attributes.position as THREE.BufferAttribute;
  const tCols = new Float32Array(tPos.count * 3);
  const cBarkDark = new THREE.Color('#3B2A1C');
  const cBarkMid = new THREE.Color('#5A4330');
  const cBarkBleach = new THREE.Color('#786452');
  const tmpC = new THREE.Color();

  for (let i = 0; i < tPos.count; i++) {
    const x = tPos.getX(i);
    const y = tPos.getY(i);
    const z = tPos.getZ(i);
    const endTaper = 1 - Math.pow(Math.abs(x) / 0.72, 2.2) * 0.28;
    const ridge = Math.sin(Math.atan2(z, y) * 7.0 + x * 4.5) * 0.012;
    tPos.setXYZ(i, x, y * endTaper + ridge, z * endTaper + ridge * 0.6);
    const dampT = THREE.MathUtils.clamp((y + 0.12) / 0.26, 0, 1);
    tmpC.copy(cBarkDark).lerp(cBarkMid, dampT * 0.85).lerp(cBarkBleach, Math.max(0, dampT - 0.55) * 0.7);
    tCols[i * 3] = tmpC.r;
    tCols[i * 3 + 1] = tmpC.g;
    tCols[i * 3 + 2] = tmpC.b;
  }
  trunkGeo.setAttribute('color', new THREE.BufferAttribute(tCols, 3));
  trunkGeo.computeVertexNormals();
  const trunkNI = trunkGeo.toNonIndexed();
  trunkGeo.dispose();
  for (const a of Object.keys(trunkNI.attributes)) {
    if (a !== 'position' && a !== 'normal' && a !== 'color') trunkNI.deleteAttribute(a);
  }
  parts.push(trunkNI);

  // Stub broken branch fork
  const branchCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.06, 0.04, 0.02),
    new THREE.Vector3(0.18, 0.14, 0.14),
    new THREE.Vector3(0.28, 0.22, 0.24),
  ]);
  const branchGeo = new THREE.TubeGeometry(branchCurve, 6, 0.055, 6, false);
  parts.push(prepColorGeo(branchGeo, '#4B3828'));
  branchGeo.dispose();

  // Soft velvet moss cushions resting along top ridge of driftwood
  const mossSpots: Array<[number, number, number, number, number, number]> = [
    [-0.32, 0.11, -0.01, 0.24, 0.065, 0.13],
    [0.02, 0.14, 0.02, 0.28, 0.075, 0.14],
    [0.34, 0.12, 0.03, 0.22, 0.06, 0.12],
  ];
  const cMossDeep = new THREE.Color('#2E5A27');
  const cMossLush = new THREE.Color('#5A8E3D');
  for (const [mx, my, mz, sx, sy, sz] of mossSpots) {
    const pad = new THREE.SphereGeometry(1.0, 9, 6);
    pad.scale(sx, sy, sz);
    const pPos = pad.attributes.position as THREE.BufferAttribute;
    const pCols = new Float32Array(pPos.count * 3);
    for (let i = 0; i < pPos.count; i++) {
      const py = pPos.getY(i);
      const px = pPos.getX(i);
      const lump = Math.sin(px * 18.0 + pPos.getZ(i) * 16.0) * 0.012;
      pPos.setY(i, py + lump);
      const topF = THREE.MathUtils.clamp(py / Math.max(0.01, sy) * 0.5 + 0.5, 0, 1);
      tmpC.copy(cMossDeep).lerp(cMossLush, topF);
      pCols[i * 3] = tmpC.r;
      pCols[i * 3 + 1] = tmpC.g;
      pCols[i * 3 + 2] = tmpC.b;
    }
    pad.setAttribute('color', new THREE.BufferAttribute(pCols, 3));
    pad.translate(mx, my, mz);
    pad.computeVertexNormals();
    const padNI = pad.toNonIndexed();
    pad.dispose();
    for (const a of Object.keys(padNI.attributes)) {
      if (a !== 'position' && a !== 'normal' && a !== 'color') padNI.deleteAttribute(a);
    }
    parts.push(padNI);
  }

  return mergePartsSafe(parts);
}

// ============================================================================
// 3. REALISTIC DRAGONFLIES: SEMI-TRANSPARENT VEINED WINGS + TEXTURED SEGMENTED BODY + BLACK SPHERE EYES
// ============================================================================

export interface DragonflyTextureSet {
  wingMap: THREE.CanvasTexture;
  bodyMap: THREE.CanvasTexture;
  bodyBumpMap: THREE.CanvasTexture;
}

let _cachedDragonflyTextures: DragonflyTextureSet | null = null;

/**
 * Generates compact, globally cached 256×128 dragonfly wing & 128×128 segmented chitin textures:
 * - `wingMap`: Semi-transparent gossamer membrane with crisp branching chitin veins,
 *   organic Voronoi cellular venation network, amber-dark pterostigma cell near wingtip,
 *   and delicate iridescent pearl-aqua/violet shimmer!
 * - `bodyMap` + `bodyBumpMap`: Segmented metallic tergite bands & subtle thoracic armor markings.
 */
export function getSharedDragonflyTextures(): DragonflyTextureSet | null {
  if (_cachedDragonflyTextures) return _cachedDragonflyTextures;
  if (typeof document === 'undefined') return null;

  // --- A. SEMI-TRANSPARENT RETICULATED VEINED WING TEXTURE (256x128 RGBA) ---
  const wW = 256;
  const wH = 128;
  const wingCanvas = document.createElement('canvas');
  wingCanvas.width = wW;
  wingCanvas.height = wH;
  const wCtx = wingCanvas.getContext('2d');

  // --- B. SEGMENTED METALLIC CHITIN BODY TEXTURE (128x128 RGB + Bump) ---
  const bSize = 128;
  const bodyCanvas = document.createElement('canvas');
  bodyCanvas.width = bSize;
  bodyCanvas.height = bSize;
  const bCtx = bodyCanvas.getContext('2d');

  const bodyBumpCanvas = document.createElement('canvas');
  bodyBumpCanvas.width = bSize;
  bodyBumpCanvas.height = bSize;
  const bbCtx = bodyBumpCanvas.getContext('2d');

  if (!wCtx || !bCtx || !bbCtx) return null;

  // 1) Render dragonfly wing membrane + Voronoi cellular venation pixel-by-pixel for ultra-crisp veins
  const wingImg = wCtx.createImageData(wW, wH);
  const wd = wingImg.data;

  // Generate deterministic jittered Voronoi cell centers for organic reticulated wing cells
  const cellCols = 26;
  const cellRows = 10;
  const cellPts = new Float32Array(cellCols * cellRows * 2);
  for (let r = 0; r < cellRows; r++) {
    for (let c = 0; c < cellCols; c++) {
      const idx = (r * cellCols + c) * 2;
      cellPts[idx] = (c + 0.18 + hash2(c, r, 13) * 0.64) / cellCols;
      cellPts[idx + 1] = (r + 0.18 + hash2(c, r, 29) * 0.64) / cellRows;
    }
  }

  for (let py = 0; py < wH; py++) {
    const v = py / (wH - 1); // 0 = leading edge costa (top of canvas), 1 = trailing margin
    for (let px = 0; px < wW; px++) {
      const u = px / (wW - 1); // 0 = thorax wing hinge, 1 = rounded outer wingtip

      // Anatomical dragonfly wing boundary:
      // Leading edge sits nearly straight near v ≈ 0.08..0.14 with slight arch toward tip
      const leadV = 0.08 + 0.06 * Math.pow(u, 2.2) + 0.04 * Math.pow(1 - u, 3.0);
      // Trailing edge swells smoothly near mid-inner span and rounds gracefully into the wingtip
      const tipRound = Math.pow(Math.max(0, 1.0 - Math.pow(Math.max(0, (u - 0.52) / 0.48), 2.1)), 0.52);
      const baseTaper = THREE.MathUtils.smoothstep(u, 0.0, 0.22);
      const trailV = leadV + (0.28 + 0.56 * baseTaper) * tipRound;

      const idx = (py * wW + px) * 4;
      if (v < leadV || v > trailV || u > 0.992 || u < 0.008) {
        wd[idx + 3] = 0;
        continue;
      }

      const dLead = v - leadV;
      const dTrail = trailV - v;
      const edgeDist = Math.min(dLead, dTrail, 1.0 - u);
      const spanV = (v - leadV) / Math.max(0.01, trailV - leadV); // 0 = leading .. 1 = trailing

      // Voronoi cell distance difference (F2 - F1) produces crisp organic polygonal cross-veins!
      // Cells get finer near the trailing margin & outer tip just like real dragonfly wings
      const scaleX = 1.0 + spanV * 0.45 + u * 0.22;
      const su = u * scaleX;
      const sv = v * (1.0 + spanV * 0.35);
      const gc = Math.min(cellCols - 1, Math.max(0, Math.floor(su * cellCols)));
      const gr = Math.min(cellRows - 1, Math.max(0, Math.floor(sv * cellRows)));
      let d1 = 999;
      let d2 = 999;
      for (let dr = -1; dr <= 1; dr++) {
        const nr = gr + dr;
        if (nr < 0 || nr >= cellRows) continue;
        for (let dc = -1; dc <= 1; dc++) {
          const nc = gc + dc;
          if (nc < 0 || nc >= cellCols) continue;
          const pIdx = (nr * cellCols + nc) * 2;
          const dx = (cellPts[pIdx] - su) * 2.0; // aspect compensation (256x128)
          const dy = cellPts[pIdx + 1] - sv;
          const dist = Math.hypot(dx, dy);
          if (dist < d1) {
            d2 = d1;
            d1 = dist;
          } else if (dist < d2) {
            d2 = dist;
          }
        }
      }
      const cellEdge = d2 - d1;
      const fineVein = 1.0 - THREE.MathUtils.smoothstep(cellEdge, 0.004, 0.014);

      // Primary longitudinal structural veins (costa, radius, media, cubitus)
      const costaVein = 1.0 - THREE.MathUtils.smoothstep(dLead, 0.006, 0.024);
      const marginVein = 1.0 - THREE.MathUtils.smoothstep(edgeDist, 0.004, 0.016);
      const longV1 = 1.0 - THREE.MathUtils.smoothstep(Math.abs(spanV - 0.16), 0.006, 0.022);
      const longV2 = 1.0 - THREE.MathUtils.smoothstep(Math.abs(spanV - (0.34 + u * 0.08)), 0.005, 0.019);
      const longV3 = 1.0 - THREE.MathUtils.smoothstep(Math.abs(spanV - (0.58 - u * 0.06)), 0.004, 0.017);
      const mainVein = Math.max(costaVein, marginVein * 0.9, longV1 * 0.85, longV2 * 0.72, longV3 * 0.58);
      const veinMask = Math.max(mainVein, fineVein * 0.78);

      // Iconic dark-amber pterostigma rectangle near outer leading wingtip (u = 0.74..0.86)
      const isPtero =
        u > 0.73 && u < 0.86 && dLead > 0.01 && dLead < 0.085 && spanV < 0.24;

      // Delicate semi-transparent iridescent gossamer tint (aqua-pearl -> faint lilac shimmer)
      const iridWave = Math.sin(u * 9.5 + spanV * 4.2) * 0.5 + 0.5;
      const baseGlow = Math.pow(Math.max(0, 1.0 - u * 1.45), 1.6);
      let memR = 175 + iridWave * 45 + baseGlow * 20;
      let memG = 228 + (1 - iridWave) * 20;
      let memB = 248;
      let alpha = 0.22 + baseGlow * 0.16 + (1.0 - spanV) * 0.06;

      if (isPtero) {
        memR = 164;
        memG = 104;
        memB = 28;
        alpha = 0.86;
      }

      // Blend crisp dark chitin veins over the translucent membrane
      const veinR = 26;
      const veinG = 32;
      const veinB = 38;
      const outR = THREE.MathUtils.lerp(memR, veinR, veinMask);
      const outG = THREE.MathUtils.lerp(memG, veinG, veinMask);
      const outB = THREE.MathUtils.lerp(memB, veinB, veinMask);
      const outA = THREE.MathUtils.clamp(Math.max(alpha, veinMask * 0.92), 0, 1);

      wd[idx] = Math.round(outR);
      wd[idx + 1] = Math.round(outG);
      wd[idx + 2] = Math.round(outB);
      wd[idx + 3] = Math.round(outA * 255);
    }
  }
  wCtx.putImageData(wingImg, 0, 0);

  // 2) Render segmented metallic chitin body texture + bump map (v runs along body length)
  const bodyImg = bCtx.createImageData(bSize, bSize);
  const bumpImg = bbCtx.createImageData(bSize, bSize);
  const bd = bodyImg.data;
  const bbd = bumpImg.data;

  for (let py = 0; py < bSize; py++) {
    const v = py / (bSize - 1); // 0..1 along abdomen/thorax
    // 9 crisp anatomical tergite segment rings along length
    const segPos = (v * 9.0) % 1.0;
    const seamDark =
      segPos < 0.12
        ? 0.34 + (segPos / 0.12) * 0.66
        : segPos > 0.9
        ? 0.34 + ((1.0 - segPos) / 0.1) * 0.66
        : 1.0;
    // Slight ridge highlight near front edge of each tergite ring
    const ringCrown = 0.88 + 0.18 * Math.sin(segPos * Math.PI);

    for (let px = 0; px < bSize; px++) {
      const u = px / (bSize - 1); // wraps around body circumference (0.5 = dorsal midline)
      const dorsalDist = Math.abs(Math.sin(u * Math.PI)); // 1 at dorsal/ventral, 0 at sides
      const microChitin = periodicFbm2D(u, v, 12, 71);

      // Authentic dark dorsal chevron/bar accents on each segment (like reference photos!)
      const dorsalSpot =
        dorsalDist > 0.72 && segPos > 0.24 && segPos < 0.76
          ? 0.62 + 0.38 * (1.0 - THREE.MathUtils.smoothstep(dorsalDist, 0.72, 0.95))
          : 1.0;

      // Pale metallic specular sheen band along the flanks
      const flankSheen = 0.92 + 0.16 * (1.0 - dorsalDist);
      const val = THREE.MathUtils.clamp(
        (0.82 + (microChitin - 0.5) * 0.14) * seamDark * ringCrown * dorsalSpot * flankSheen,
        0.16,
        1.0
      );

      const idx = (py * bSize + px) * 4;
      bd[idx] = Math.round(val * 255);
      bd[idx + 1] = Math.round(THREE.MathUtils.clamp(val * 1.02, 0, 1) * 255);
      bd[idx + 2] = Math.round(THREE.MathUtils.clamp(val * 1.04, 0, 1) * 255);
      bd[idx + 3] = 255;

      const bH = THREE.MathUtils.clamp(seamDark * (0.65 + microChitin * 0.35), 0, 1);
      const bByte = Math.round(bH * 255);
      bbd[idx] = bByte;
      bbd[idx + 1] = bByte;
      bbd[idx + 2] = bByte;
      bbd[idx + 3] = 255;
    }
  }
  bCtx.putImageData(bodyImg, 0, 0);
  bbCtx.putImageData(bumpImg, 0, 0);

  const prepTex = (canvas: HTMLCanvasElement, isSrgb: boolean, clampEdges: boolean) => {
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = isSrgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    tex.wrapS = clampEdges ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
    tex.wrapT = clampEdges ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
    tex.anisotropy = 4;
    tex.needsUpdate = true;
    tex.userData.isSharedPooledTexture = true;
    return tex;
  };

  _cachedDragonflyTextures = {
    wingMap: prepTex(wingCanvas, true, true),
    bodyMap: prepTex(bodyCanvas, true, false),
    bodyBumpMap: prepTex(bodyBumpCanvas, false, false),
  };
  return _cachedDragonflyTextures;
}

export interface DragonflyGeometryParts {
  bodyGeo: THREE.BufferGeometry;
  wingGeo: THREE.BufferGeometry;
}

/**
 * Builds sculpted, lightweight dragonfly body & veined-wing geometries:
 * - `bodyGeo`: Prominent glossy jet-black compound-eye spheres, compact head, sculpted thorax,
 *   6 delicate tucked legs, 9-segment physically pinched abdomen with chitin UVs, & twin tail cerci.
 * - `wingGeo`: 4 gently cambered anatomical wings (longer forewings + broader hindwings)
 *   hinged cleanly at |x| = 0.015 so the GPU wing-beat shader pivots directly at the thorax!
 */
export function createDragonflyBodyAndWingGeometries(): DragonflyGeometryParts {
  const bodyParts: THREE.BufferGeometry[] = [];

  // 1. Sculpted metallic thorax (broad arched dragonfly mid-body)
  const thorax = new THREE.SphereGeometry(0.023, 10, 8);
  thorax.scale(0.84, 0.88, 1.48);
  thorax.translate(0, 0.004, 0.036);
  bodyParts.push(prepTexturedColorGeo(thorax, '#F4F9FF', [0, 0], [1, 0.35]));
  thorax.dispose();

  // 2. Compact head capsule tucked cleanly in front of thorax
  const head = new THREE.SphereGeometry(0.016, 8, 6);
  head.scale(1.12, 0.92, 0.82);
  head.translate(0, 0.003, 0.075);
  bodyParts.push(prepTexturedColorGeo(head, '#DCE7F2', [0, 0], [0.5, 0.2]));
  head.dispose();

  // 3. Prominent glossy jet-black compound-eye spheres (requested specifically by user!)
  for (const side of [-1, 1]) {
    const eye = new THREE.SphereGeometry(0.0145, 10, 8);
    eye.scale(0.92, 1.05, 1.02);
    eye.translate(side * 0.0125, 0.005, 0.082);
    // Deep jet-black vertex color so eyes stay rich glossy obsidian spheres regardless of body tint!
    bodyParts.push(prepTexturedColorGeo(eye, '#06070A', [0.5, 0.5], [0.01, 0.01]));
    eye.dispose();
  }

  // 4. 6 delicate slender dark legs tucked neatly beneath the thorax
  const legZ = [0.056, 0.040, 0.024];
  for (let l = 0; l < 3; l++) {
    for (const side of [-1, 1]) {
      const leg = new THREE.CylinderGeometry(0.0014, 0.001, 0.032, 4);
      leg.rotateZ(side * 0.52);
      leg.rotateX(0.35 - l * 0.18);
      leg.translate(side * 0.015, -0.017, legZ[l]);
      bodyParts.push(prepTexturedColorGeo(leg, '#181C22', [0.5, 0.5], [0.01, 0.01]));
      leg.dispose();
    }
  }

  // 5. Long slender 9-segment physically pinched abdomen along -Z (with clean cylindrical UVs!)
  const radSegs = 8;
  const lenSegs = 27; // 3 rings per segment * 9 segments = crisp visible tergite rings!
  const abdLen = 0.265;
  const abdStartZ = 0.008;
  const abdPos: number[] = [];
  const abdUvs: number[] = [];
  const abdCols: number[] = [];
  const abdIdx: number[] = [];
  const ringStride = radSegs + 1;

  const cAbdBright = new THREE.Color('#FFFFFF');
  const cAbdSeam = new THREE.Color('#8E98A4');
  const tmpC = new THREE.Color();

  for (let iy = 0; iy <= lenSegs; iy++) {
    const t = iy / lenSegs; // 0 = thorax waist .. 1 = rear tail tip
    const z = abdStartZ - t * abdLen;
    // Slight graceful downward arch of a hovering dragonfly tail
    const yOff = -Math.sin(t * Math.PI) * 0.008 - t * 0.005;

    // Anatomical taper: narrow waist -> slightly fuller S2-S3 -> slender long tail -> slight club -> pointed tip
    const baseR =
      t < 0.08
        ? THREE.MathUtils.lerp(0.012, 0.0135, t / 0.08)
        : t < 0.88
        ? THREE.MathUtils.lerp(0.0132, 0.0072, (t - 0.08) / 0.8)
        : THREE.MathUtils.lerp(0.0072, 0.0022, (t - 0.88) / 0.12);

    // Physical segment pinch at each of the 9 tergite boundaries
    const segFrac = (t * 9.0) % 1.0;
    const pinch = 0.86 + 0.14 * Math.sin(segFrac * Math.PI);
    const rx = baseR * pinch;
    const ry = baseR * pinch * 0.88;

    tmpC.copy(cAbdSeam).lerp(cAbdBright, 0.35 + 0.65 * Math.sin(segFrac * Math.PI));

    for (let ix = 0; ix <= radSegs; ix++) {
      const ang = ((ix % radSegs) / radSegs) * Math.PI * 2;
      abdPos.push(Math.cos(ang) * rx, yOff + Math.sin(ang) * ry, z);
      abdUvs.push(ix / radSegs, t);
      abdCols.push(tmpC.r, tmpC.g, tmpC.b);
    }
  }

  for (let iy = 0; iy < lenSegs; iy++) {
    for (let ix = 0; ix < radSegs; ix++) {
      const a = iy * ringStride + ix;
      const b = a + 1;
      const c = (iy + 1) * ringStride + ix;
      const d = c + 1;
      abdIdx.push(a, b, c, b, d, c);
    }
  }

  const abdGeoIdx = new THREE.BufferGeometry();
  abdGeoIdx.setAttribute('position', new THREE.Float32BufferAttribute(abdPos, 3));
  abdGeoIdx.setAttribute('uv', new THREE.Float32BufferAttribute(abdUvs, 2));
  abdGeoIdx.setAttribute('color', new THREE.Float32BufferAttribute(abdCols, 3));
  abdGeoIdx.setIndex(abdIdx);
  abdGeoIdx.computeVertexNormals();
  const abdGeo = abdGeoIdx.toNonIndexed();
  abdGeoIdx.dispose();
  bodyParts.push(abdGeo);

  // 6. Twin delicate terminal tail cerci clasps at rear tip of abdomen
  for (const side of [-1, 1]) {
    const cercus = new THREE.ConeGeometry(0.0018, 0.018, 4);
    cercus.rotateX(-Math.PI * 0.5);
    cercus.rotateY(side * 0.14);
    cercus.translate(side * 0.003, -0.005, abdStartZ - abdLen - 0.007);
    bodyParts.push(prepTexturedColorGeo(cercus, '#1E242B', [0.5, 0.5], [0.01, 0.01]));
    cercus.dispose();
  }

  const bodyGeo = mergePartsSafe(bodyParts);

  // --- 4 SCULPTED, GENTLY CAMBERED SEMI-TRANSPARENT ANATOMICAL WINGS ---
  // Each wing starts cleanly at |x| = 0.015 (thorax wing hinge) with 3 span segments for natural arch
  const wingParts: THREE.BufferGeometry[] = [];
  const hingeX = 0.015;
  const wingConfigs: Array<{
    side: -1 | 1;
    len: number;
    chord: number;
    zOffset: number;
    yOffset: number;
    sweepYaw: number;
    dihedral: number;
    phaseOffset: number;
  }> = [
    // Forewings: longer, swept slightly forward (+Z as span increases), sleek tip
    { side: -1, len: 0.225, chord: 0.056, zOffset: 0.044, yOffset: 0.013, sweepYaw: -0.12, dihedral: 0.06, phaseOffset: 0.0 },
    { side: 1, len: 0.225, chord: 0.056, zOffset: 0.044, yOffset: 0.013, sweepYaw: 0.12, dihedral: 0.06, phaseOffset: 0.0 },
    // Hindwings: slightly shorter, broader trailing base, swept slightly back (-Z as span increases)
    { side: -1, len: 0.205, chord: 0.068, zOffset: 0.016, yOffset: 0.011, sweepYaw: 0.14, dihedral: 0.03, phaseOffset: 1.15 },
    { side: 1, len: 0.205, chord: 0.068, zOffset: 0.016, yOffset: 0.011, sweepYaw: -0.14, dihedral: 0.03, phaseOffset: 1.15 },
  ];

  for (const wc of wingConfigs) {
    const spanSegs = 3;
    const pos: number[] = [];
    const uvs: number[] = [];
    const phases: number[] = [];
    const indices: number[] = [];
    const cosY = Math.cos(wc.sweepYaw);
    const sinY = Math.sin(wc.sweepYaw);

    for (let s = 0; s <= spanSegs; s++) {
      const u = s / spanSegs; // 0 = wing hinge, 1 = wingtip
      const localSpan = u * wc.len;
      // Gentle anatomical dihedral & camber arch across span
      const liftY = wc.yOffset + localSpan * wc.dihedral + Math.sin(u * Math.PI) * 0.005;

      // Leading edge (v = 0 -> canvas top) is +Z forward, trailing edge (v = 1 -> canvas bottom) is -Z back
      const zLeadLocal = wc.chord * 0.32;
      const zTrailLocal = -wc.chord * 0.68;

      const xSpan = wc.side * localSpan;
      // Rotate span & chord by subtle sweepYaw around the wing hinge (hingeX, zOffset)
      const lx = wc.side * hingeX + (xSpan * cosY - zLeadLocal * sinY);
      const lz = wc.zOffset + (xSpan * sinY + zLeadLocal * cosY);
      const tx = wc.side * hingeX + (xSpan * cosY - zTrailLocal * sinY);
      const tz = wc.zOffset + (xSpan * sinY + zTrailLocal * cosY);

      // UV flipY=true in Three.js CanvasTexture: uv.y = 1 maps to canvas top (py=0 = leading edge costa!)
      pos.push(lx, liftY + 0.002, lz);
      uvs.push(u, 1.0);
      phases.push(wc.phaseOffset);
      pos.push(tx, liftY - 0.002, tz);
      uvs.push(u, 0.0);
      phases.push(wc.phaseOffset);
    }

    for (let s = 0; s < spanSegs; s++) {
      const r0 = s * 2;
      const r1 = r0 + 2;
      if (wc.side > 0) {
        indices.push(r0, r0 + 1, r1, r0 + 1, r1 + 1, r1);
      } else {
        indices.push(r0, r1, r0 + 1, r0 + 1, r1, r1 + 1);
      }
    }

    const wg = new THREE.BufferGeometry();
    wg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    wg.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    wg.setAttribute('aWingPhase', new THREE.Float32BufferAttribute(phases, 1));
    wg.setIndex(indices);
    wg.computeVertexNormals();
    const wgNI = wg.toNonIndexed();
    wg.dispose();
    wingParts.push(wgNI);
  }

  const wingGeo = mergePartsSafe(wingParts);
  return { bodyGeo, wingGeo };
}
