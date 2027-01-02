import * as THREE from 'three';
import type {
  StoryMicroFurPresetId,
  StorySurfaceMicroPaintSession,
  StorySurfaceMicroPaintSettings,
} from '../../types/story';

export interface MicroFurPresetMeta {
  id: StoryMicroFurPresetId;
  label: string;
  blurb: string;
  defaultTileScale: number;
  defaultMicroDepth: number;
  defaultMatteTarget: number;
}

export const MICRO_FUR_PRESET_OPTIONS: MicroFurPresetMeta[] = [
  {
    id: 'muzzleFuzz',
    label: 'Muzzle Fuzz',
    blurb: 'Fine velvety short peach-fuzz hairs for snouts & cheeks',
    defaultTileScale: 34,
    defaultMicroDepth: 0.85,
    defaultMatteTarget: 0.94,
  },
  {
    id: 'velvetFur',
    label: 'Velvet Fur',
    blurb: 'Soft directional short plush coat strands',
    defaultTileScale: 24,
    defaultMicroDepth: 1.05,
    defaultMatteTarget: 0.92,
  },
  {
    id: 'woodlandFur',
    label: 'Woodland Fur',
    blurb: 'Richer Gruffalo-style storybook fur tufts',
    defaultTileScale: 16,
    defaultMicroDepth: 1.25,
    defaultMatteTarget: 0.90,
  },
  {
    id: 'softFelt',
    label: 'Soft Felt',
    blurb: 'Subtle tactile stop-motion wool & felt grain',
    defaultTileScale: 28,
    defaultMicroDepth: 0.9,
    defaultMatteTarget: 0.95,
  },
  {
    id: 'matteOnly',
    label: 'Matte Only',
    blurb: 'Pure velvety matte finish with no added micro-grain',
    defaultTileScale: 24,
    defaultMicroDepth: 0.0,
    defaultMatteTarget: 0.95,
  },
];

export function createDefaultSurfaceMicroPaintSettings(): StorySurfaceMicroPaintSettings {
  return {
    enabled: true,
    preset: 'muzzleFuzz',
    tileScale: 34,
    microDepth: 0.85,
    matteTarget: 0.94,
    masks: {},
  };
}

// --- Seamless 256x256 Procedural Micro-Fur Tile Cache ---
const TILE_RES = 256;
interface SeamlessMicroTile {
  /** Tangent-space derivative dH/dx (-1..1) */
  dx: Float32Array;
  /** Tangent-space derivative dH/dy (-1..1) */
  dy: Float32Array;
  /** Micro roughness modulation (-1..1) to break up plastic highlights */
  roughMod: Float32Array;
}

const microTileCache = new Map<StoryMicroFurPresetId, SeamlessMicroTile>();

function seededRng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(1664525, s) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function getSeamlessMicroTile(preset: StoryMicroFurPresetId): SeamlessMicroTile {
  const existing = microTileCache.get(preset);
  if (existing) return existing;

  const N = TILE_RES;
  const height = new Float32Array(N * N);
  const dx = new Float32Array(N * N);
  const dy = new Float32Array(N * N);
  const roughMod = new Float32Array(N * N);

  if (preset === 'matteOnly') {
    const empty = { dx, dy, roughMod };
    microTileCache.set(preset, empty);
    return empty;
  }

  const rand = seededRng(
    preset === 'muzzleFuzz'
      ? 104729
      : preset === 'velvetFur'
      ? 224737
      : preset === 'woodlandFur'
      ? 350377
      : 479909
  );

  const addStrand = (
    x0: number,
    y0: number,
    angle: number,
    length: number,
    width: number,
    amp: number,
    curl: number
  ) => {
    const steps = Math.max(3, Math.ceil(length * 1.4));
    const halfW = Math.max(0.65, width * 0.5);
    const rCeil = Math.ceil(halfW + 0.5);
    for (let s = 0; s <= steps; s++) {
      const t = s / steps;
      const a = angle + curl * (t - 0.5);
      const px = x0 + Math.cos(a) * (t * length);
      const py = y0 + Math.sin(a) * (t * length);
      // Taper strand softly at root & tip for velvety hair silhouette
      const taper = Math.sin(t * Math.PI);
      const wNow = halfW * (0.45 + 0.55 * taper);
      const wSq = wNow * wNow;
      const cx = Math.floor(px);
      const cy = Math.floor(py);
      for (let oy = -rCeil; oy <= rCeil; oy++) {
        const wy = ((cy + oy) % N + N) % N;
        const dyf = cy + oy - py;
        const rowOff = wy * N;
        for (let ox = -rCeil; ox <= rCeil; ox++) {
          const dxf = cx + ox - px;
          const d2 = dxf * dxf + dyf * dyf;
          if (d2 >= wSq) continue;
          const fall = 1 - d2 / wSq;
          const wx = ((cx + ox) % N + N) % N;
          height[rowOff + wx] += amp * taper * fall * fall;
        }
      }
    }
  };

  if (preset === 'muzzleFuzz') {
    // Delicate ultra-fine short velvety muzzle peach-fuzz hairs + soft pore grain
    for (let i = 0; i < N * N; i++) {
      height[i] = (rand() - 0.5) * 0.14;
    }
    const strandCount = 3400;
    for (let i = 0; i < strandCount; i++) {
      const x0 = rand() * N;
      const y0 = rand() * N;
      const flow = Math.sin((x0 / N) * Math.PI * 4) * 0.18 + Math.cos((y0 / N) * Math.PI * 2) * 0.12;
      const angle = Math.PI * 0.5 + flow + (rand() - 0.5) * 0.42;
      const len = 3.2 + rand() * 4.5;
      const wid = 1.2 + rand() * 0.9;
      const amp = (0.28 + rand() * 0.35) * (rand() < 0.18 ? -0.55 : 1);
      addStrand(x0, y0, angle, len, wid, amp, (rand() - 0.5) * 0.35);
    }
  } else if (preset === 'velvetFur') {
    // Soft plush directional short horse/woodland coat fur
    const strandCount = 2400;
    for (let i = 0; i < strandCount; i++) {
      const x0 = rand() * N;
      const y0 = rand() * N;
      const wave =
        Math.sin((x0 / N) * Math.PI * 4 + Math.cos((y0 / N) * Math.PI * 2) * 0.8) * 0.28;
      const angle = Math.PI * 0.5 + wave + (rand() - 0.5) * 0.36;
      const len = 7.5 + rand() * 7.5;
      const wid = 1.7 + rand() * 1.3;
      const amp = (0.32 + rand() * 0.42) * (rand() < 0.22 ? -0.5 : 1);
      addStrand(x0, y0, angle, len, wid, amp, (rand() - 0.5) * 0.5);
    }
  } else if (preset === 'woodlandFur') {
    // Richer Gruffalo storybook clumped fur tufts
    const tuftCount = 1400;
    for (let i = 0; i < tuftCount; i++) {
      const x0 = rand() * N;
      const y0 = rand() * N;
      const swirl =
        Math.sin((x0 / N) * Math.PI * 2) * 0.35 + Math.cos((y0 / N) * Math.PI * 4) * 0.25;
      const angle = Math.PI * 0.5 + swirl + (rand() - 0.5) * 0.55;
      const len = 11 + rand() * 12;
      const wid = 2.4 + rand() * 2.1;
      const amp = (0.38 + rand() * 0.48) * (rand() < 0.25 ? -0.55 : 1);
      addStrand(x0, y0, angle, len, wid, amp, (rand() - 0.5) * 0.72);
    }
  } else {
    // softFelt: stop-motion needle-felted criss-cross wool fibers
    for (let i = 0; i < N * N; i++) {
      height[i] = (rand() - 0.5) * 0.16;
    }
    const fiberCount = 2600;
    for (let i = 0; i < fiberCount; i++) {
      const x0 = rand() * N;
      const y0 = rand() * N;
      const angle = rand() * Math.PI * 2;
      const len = 5 + rand() * 9;
      const wid = 1.3 + rand() * 1.1;
      const amp = 0.28 + rand() * 0.35;
      addStrand(x0, y0, angle, len, wid, amp, (rand() - 0.5) * 1.1);
    }
  }

  // Normalize height to roughly [-1, 1]
  let mean = 0;
  for (let i = 0; i < N * N; i++) mean += height[i];
  mean /= N * N;
  let maxAbs = 0.001;
  for (let i = 0; i < N * N; i++) {
    height[i] -= mean;
    const a = Math.abs(height[i]);
    if (a > maxAbs) maxAbs = a;
  }
  const invMax = 1 / maxAbs;
  for (let i = 0; i < N * N; i++) {
    height[i] *= invMax;
  }

  // Compute periodic Sobel tangent-space normal slopes + micro-roughness modulation
  const slopeGain = preset === 'woodlandFur' ? 0.95 : preset === 'velvetFur' ? 0.85 : 0.78;
  for (let y = 0; y < N; y++) {
    const ym = (y - 1 + N) % N;
    const yp = (y + 1) % N;
    for (let x = 0; x < N; x++) {
      const xm = (x - 1 + N) % N;
      const xp = (x + 1) % N;
      const tl = height[ym * N + xm];
      const tc = height[ym * N + x];
      const tr = height[ym * N + xp];
      const ml = height[y * N + xm];
      const mc = height[y * N + x];
      const mr = height[y * N + xp];
      const bl = height[yp * N + xm];
      const bc = height[yp * N + x];
      const br = height[yp * N + xp];

      const gx = (tr + 2 * mr + br - (tl + 2 * ml + bl)) * 0.25;
      const gy = (bl + 2 * bc + br - (tl + 2 * tc + tr)) * 0.25;
      const idx = y * N + x;
      dx[idx] = THREE.MathUtils.clamp(-gx * slopeGain, -1, 1);
      dy[idx] = THREE.MathUtils.clamp(-gy * slopeGain, -1, 1);
      // Troughs slightly rougher, hair crests subtly catch soft sheen
      roughMod[idx] = THREE.MathUtils.clamp(-mc * 0.5 + Math.hypot(gx, gy) * 0.4, -1, 1);
    }
  }

  const tile = { dx, dy, roughMod };
  microTileCache.set(preset, tile);
  return tile;
}

// --- Per-Material Runtime State ---
const MASK_RES = 512;
const TEX_RES = 1024;

interface SlotMicroPaintRuntime {
  slotKey: string;
  maskCanvas: HTMLCanvasElement;
  maskCtx: CanvasRenderingContext2D;
  maskData: ImageData;
  hasAnyPaint: boolean;
  loadedMaskUrl: string;
  baseCaptured: boolean;
  baseRoughScalar: number;
  baseHadNormalMap: boolean;
  baseNormalScale: THREE.Vector2;
  baseNormalPixels: Uint8ClampedArray;
  baseRoughPixels: Uint8ClampedArray;
  normalCanvas: HTMLCanvasElement;
  normalCtx: CanvasRenderingContext2D;
  normalImgData: ImageData;
  normalTex: THREE.CanvasTexture;
  roughCanvas: HTMLCanvasElement;
  roughCtx: CanvasRenderingContext2D;
  roughImgData: ImageData;
  roughTex: THREE.CanvasTexture;
  lastAppliedSig: string;
}

interface OrigMaterialSnapshot {
  roughness?: number;
  normalScale?: THREE.Vector2 | null;
  maps?: {
    normalMap?: THREE.Texture | null;
    roughnessMap?: THREE.Texture | null;
  };
}

function getSlotKeyForMaterial(mat: THREE.Material, fallbackIndex: number): string {
  const raw = (mat.name || '').trim();
  if (raw) return raw;
  return `slot_${fallbackIndex}`;
}

function extractTexturePixels(
  tex: THREE.Texture | null | undefined,
  res: number,
  defaultR: number,
  defaultG: number,
  defaultB: number
): Uint8ClampedArray {
  const out = new Uint8ClampedArray(res * res * 4);
  const img = tex?.image as
    | HTMLImageElement
    | HTMLCanvasElement
    | ImageBitmap
    | { width?: number; height?: number; data?: Uint8Array | Uint8ClampedArray }
    | undefined;

  if (
    img &&
    typeof document !== 'undefined' &&
    (('width' in img && (img.width ?? 0) > 0 && (img.height ?? 0) > 0) ||
      img instanceof HTMLImageElement ||
      img instanceof HTMLCanvasElement)
  ) {
    try {
      const c = document.createElement('canvas');
      c.width = res;
      c.height = res;
      const ctx = c.getContext('2d', { willReadFrequently: true });
      if (ctx) {
        if ('data' in img && img.data && img.width && img.height) {
          const tmp = document.createElement('canvas');
          tmp.width = img.width;
          tmp.height = img.height;
          const tctx = tmp.getContext('2d');
          if (tctx) {
            const id = tctx.createImageData(img.width, img.height);
            id.data.set(img.data.subarray(0, id.data.length));
            tctx.putImageData(id, 0, 0);
            if (tex?.flipY) {
              ctx.translate(0, res);
              ctx.scale(1, -1);
            }
            ctx.drawImage(tmp, 0, 0, res, res);
          }
        } else {
          if (tex?.flipY) {
            ctx.translate(0, res);
            ctx.scale(1, -1);
          }
          ctx.drawImage(img as CanvasImageSource, 0, 0, res, res);
        }
        return ctx.getImageData(0, 0, res, res).data;
      }
    } catch {
      // Fall back to uniform default pixels
    }
  }

  for (let i = 0; i < out.length; i += 4) {
    out[i] = defaultR;
    out[i + 1] = defaultG;
    out[i + 2] = defaultB;
    out[i + 3] = 255;
  }
  return out;
}

function getOrCreateSlotRuntime(
  mat: THREE.MeshStandardMaterial,
  slotKey: string
): SlotMicroPaintRuntime {
  const existing = mat.userData.__surfaceMicroPaint as SlotMicroPaintRuntime | undefined;
  if (existing) return existing;

  const maskCanvas = document.createElement('canvas');
  maskCanvas.width = MASK_RES;
  maskCanvas.height = MASK_RES;
  const maskCtx = maskCanvas.getContext('2d', { willReadFrequently: true })!;
  const maskData = maskCtx.createImageData(MASK_RES, MASK_RES);

  const normalCanvas = document.createElement('canvas');
  normalCanvas.width = TEX_RES;
  normalCanvas.height = TEX_RES;
  const normalCtx = normalCanvas.getContext('2d', { willReadFrequently: true })!;
  const normalImgData = normalCtx.createImageData(TEX_RES, TEX_RES);
  const normalTex = new THREE.CanvasTexture(normalCanvas);
  normalTex.flipY = false;
  normalTex.wrapS = THREE.RepeatWrapping;
  normalTex.wrapT = THREE.RepeatWrapping;
  normalTex.colorSpace = THREE.NoColorSpace;

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = TEX_RES;
  roughCanvas.height = TEX_RES;
  const roughCtx = roughCanvas.getContext('2d', { willReadFrequently: true })!;
  const roughImgData = roughCtx.createImageData(TEX_RES, TEX_RES);
  const roughTex = new THREE.CanvasTexture(roughCanvas);
  roughTex.flipY = false;
  roughTex.wrapS = THREE.RepeatWrapping;
  roughTex.wrapT = THREE.RepeatWrapping;
  roughTex.colorSpace = THREE.NoColorSpace;

  const rt: SlotMicroPaintRuntime = {
    slotKey,
    maskCanvas,
    maskCtx,
    maskData,
    hasAnyPaint: false,
    loadedMaskUrl: '',
    baseCaptured: false,
    baseRoughScalar: typeof mat.roughness === 'number' ? mat.roughness : 0.65,
    baseHadNormalMap: Boolean(mat.normalMap),
    baseNormalScale: mat.normalScale ? mat.normalScale.clone() : new THREE.Vector2(1, 1),
    baseNormalPixels: new Uint8ClampedArray(0),
    baseRoughPixels: new Uint8ClampedArray(0),
    normalCanvas,
    normalCtx,
    normalImgData,
    normalTex,
    roughCanvas,
    roughCtx,
    roughImgData,
    roughTex,
    lastAppliedSig: '',
  };
  mat.userData.__surfaceMicroPaint = rt;
  return rt;
}

function ensureBasePixelsCaptured(mat: THREE.MeshStandardMaterial, rt: SlotMicroPaintRuntime) {
  if (rt.baseCaptured) return;
  const orig = mat.userData.__storyOrig as OrigMaterialSnapshot | undefined;
  const baseNormalTex = orig?.maps?.normalMap ?? (mat.normalMap !== rt.normalTex ? mat.normalMap : null);
  const baseRoughTex = orig?.maps?.roughnessMap ?? (mat.roughnessMap !== rt.roughTex ? mat.roughnessMap : null);
  rt.baseRoughScalar =
    typeof orig?.roughness === 'number'
      ? orig.roughness
      : typeof mat.roughness === 'number'
      ? mat.roughness
      : 0.65;
  rt.baseHadNormalMap = Boolean(baseNormalTex);
  rt.baseNormalScale.copy(orig?.normalScale ?? mat.normalScale ?? new THREE.Vector2(1, 1));

  rt.baseNormalPixels = extractTexturePixels(baseNormalTex, TEX_RES, 128, 128, 255);
  const defRoughByte = Math.round(THREE.MathUtils.clamp(rt.baseRoughScalar, 0, 1) * 255);
  rt.baseRoughPixels = extractTexturePixels(baseRoughTex, TEX_RES, 255, defRoughByte, 0);

  // If a base roughnessMap existed AND orig.roughness < 1, pre-bake effective roughness into baseRoughPixels G
  if (baseRoughTex && rt.baseRoughScalar < 0.999) {
    const px = rt.baseRoughPixels;
    const s = rt.baseRoughScalar;
    for (let i = 1; i < px.length; i += 4) {
      px[i] = Math.round(px[i] * s);
    }
  }
  rt.baseCaptured = true;
}

function compositeRegion(
  mat: THREE.MeshStandardMaterial,
  rt: SlotMicroPaintRuntime,
  settings: StorySurfaceMicroPaintSettings,
  minX: number,
  minY: number,
  maxX: number,
  maxY: number
) {
  ensureBasePixelsCaptured(mat, rt);
  const tile = getSeamlessMicroTile(settings.preset);
  const tileScale = THREE.MathUtils.clamp(settings.tileScale ?? 30, 6, 72);
  const microDepth =
    settings.preset === 'matteOnly' ? 0 : THREE.MathUtils.clamp(settings.microDepth ?? 0.85, 0, 2.2);
  const matteTarget = THREE.MathUtils.clamp(settings.matteTarget ?? 0.94, 0.6, 1.0);

  const maskPx = rt.maskData.data;
  const baseN = rt.baseNormalPixels;
  const baseR = rt.baseRoughPixels;
  const outN = rt.normalImgData.data;
  const outR = rt.roughImgData.data;

  const x0 = Math.max(0, Math.floor(minX));
  const y0 = Math.max(0, Math.floor(minY));
  const x1 = Math.min(TEX_RES - 1, Math.ceil(maxX));
  const y1 = Math.min(TEX_RES - 1, Math.ceil(maxY));

  const maskRatio = MASK_RES / TEX_RES;
  const invTexRes = 1 / TEX_RES;
  const tileMul = tileScale * TILE_RES;

  for (let py = y0; py <= y1; py++) {
    const my = Math.min(MASK_RES - 1, (py * maskRatio) | 0);
    const tyf = ((py * invTexRes * tileMul) % TILE_RES + TILE_RES) % TILE_RES;
    const ty0 = tyf | 0;
    const ty1 = (ty0 + 1) & (TILE_RES - 1);
    const fy = tyf - ty0;
    const rowMask = my * MASK_RES;
    const rowOut = py * TEX_RES;
    const rowT0 = ty0 * TILE_RES;
    const rowT1 = ty1 * TILE_RES;

    for (let px = x0; px <= x1; px++) {
      const mx = Math.min(MASK_RES - 1, (px * maskRatio) | 0);
      const mOff = (rowMask + mx) * 4;
      const matteW = maskPx[mOff] / 255;
      const furW = maskPx[mOff + 1] / 255;
      const oOff = (rowOut + px) * 4;

      if (matteW <= 0.002 && furW <= 0.002) {
        outN[oOff] = baseN[oOff];
        outN[oOff + 1] = baseN[oOff + 1];
        outN[oOff + 2] = baseN[oOff + 2];
        outN[oOff + 3] = 255;

        outR[oOff] = baseR[oOff];
        outR[oOff + 1] = baseR[oOff + 1];
        outR[oOff + 2] = baseR[oOff + 2];
        outR[oOff + 3] = 255;
        continue;
      }

      // Bilinear sample seamless tile for crisp, alias-free close-up micro-fur
      const txf = ((px * invTexRes * tileMul) % TILE_RES + TILE_RES) % TILE_RES;
      const tx0 = txf | 0;
      const tx1 = (tx0 + 1) & (TILE_RES - 1);
      const fx = txf - tx0;

      const i00 = rowT0 + tx0;
      const i10 = rowT0 + tx1;
      const i01 = rowT1 + tx0;
      const i11 = rowT1 + tx1;

      const dX =
        (tile.dx[i00] * (1 - fx) + tile.dx[i10] * fx) * (1 - fy) +
        (tile.dx[i01] * (1 - fx) + tile.dx[i11] * fx) * fy;
      const dY =
        (tile.dy[i00] * (1 - fx) + tile.dy[i10] * fx) * (1 - fy) +
        (tile.dy[i01] * (1 - fx) + tile.dy[i11] * fx) * fy;
      const rMod =
        (tile.roughMod[i00] * (1 - fx) + tile.roughMod[i10] * fx) * (1 - fy) +
        (tile.roughMod[i01] * (1 - fx) + tile.roughMod[i11] * fx) * fy;

      // 1. Whiteout tangent-space normal blend: keeps ALL sculpted base normals intact + adds micro-fur above!
      if (furW > 0.002 && microDepth > 0.002) {
        const bx = baseN[oOff] / 127.5 - 1;
        const by = baseN[oOff + 1] / 127.5 - 1;
        const bz = Math.max(0.08, baseN[oOff + 2] / 127.5 - 1);
        const w = furW * microDepth;
        let nx = bx + dX * w;
        let ny = by + dY * w;
        let nz = bz;
        const invL = 1 / Math.max(0.0001, Math.hypot(nx, ny, nz));
        nx *= invL;
        ny *= invL;
        nz *= invL;
        outN[oOff] = Math.round(THREE.MathUtils.clamp(nx * 0.5 + 0.5, 0, 1) * 255);
        outN[oOff + 1] = Math.round(THREE.MathUtils.clamp(ny * 0.5 + 0.5, 0, 1) * 255);
        outN[oOff + 2] = Math.round(THREE.MathUtils.clamp(nz * 0.5 + 0.5, 0, 1) * 255);
        outN[oOff + 3] = 255;
      } else {
        outN[oOff] = baseN[oOff];
        outN[oOff + 1] = baseN[oOff + 1];
        outN[oOff + 2] = baseN[oOff + 2];
        outN[oOff + 3] = 255;
      }

      // 2. Velvety Matte Roughness + Subtle Hair Micro-Roughness Grain (Green channel = glTF/Three.js roughness)
      const baseRoughVal = baseR[oOff + 1] / 255;
      const matteBlend = Math.max(matteW, furW * 0.62);
      const furGrain = furW * rMod * 0.075;
      const finalRough = THREE.MathUtils.clamp(
        baseRoughVal + (matteTarget - baseRoughVal) * matteBlend + furGrain,
        0.04,
        1.0
      );
      outR[oOff] = baseR[oOff];
      outR[oOff + 1] = Math.round(finalRough * 255);
      outR[oOff + 2] = baseR[oOff + 2];
      outR[oOff + 3] = 255;
    }
  }

  const w = x1 - x0 + 1;
  const h = y1 - y0 + 1;
  rt.normalCtx.putImageData(rt.normalImgData, 0, 0, x0, y0, w, h);
  rt.roughCtx.putImageData(rt.roughImgData, 0, 0, x0, y0, w, h);
  rt.normalTex.needsUpdate = true;
  rt.roughTex.needsUpdate = true;

  // Bind composited maps onto material cleanly
  const needsCompile =
    mat.normalMap !== rt.normalTex || mat.roughnessMap !== rt.roughTex;
  if (settings.preset !== 'matteOnly' && settings.microDepth > 0.005) {
    mat.normalMap = rt.normalTex;
    if (!rt.baseHadNormalMap && mat.normalScale) {
      mat.normalScale.set(1, 1);
    }
  }
  mat.roughnessMap = rt.roughTex;
  mat.roughness = 1.0; // exact final roughness is encoded in roughTex G channel
  if (needsCompile) {
    mat.needsUpdate = true;
  }
}

function restoreMaterialFromSurfaceMicroPaint(
  mat: THREE.MeshStandardMaterial,
  rt: SlotMicroPaintRuntime
) {
  const orig = mat.userData.__storyOrig as OrigMaterialSnapshot | undefined;
  let changed = false;
  if (mat.normalMap === rt.normalTex) {
    mat.normalMap = orig?.maps?.normalMap ?? null;
    if (mat.normalScale && rt.baseNormalScale) {
      mat.normalScale.copy(rt.baseNormalScale);
    }
    changed = true;
  }
  if (mat.roughnessMap === rt.roughTex) {
    mat.roughnessMap = orig?.maps?.roughnessMap ?? null;
    mat.roughness = rt.baseRoughScalar;
    changed = true;
  }
  if (changed) {
    mat.needsUpdate = true;
  }
}

function collectPaintableSlotMap(root: THREE.Object3D): Map<string, THREE.MeshStandardMaterial[]> {
  const map = new Map<string, THREE.MeshStandardMaterial[]>();
  const seenMats = new Set<THREE.Material>();
  let idx = 0;
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh || !mesh.material) return;
    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    for (const m of mats) {
      const std = m as THREE.MeshStandardMaterial;
      if (!std || seenMats.has(std)) continue;
      if (
        !std.isMeshStandardMaterial &&
        !(std as unknown as { isMeshPhysicalMaterial?: boolean }).isMeshPhysicalMaterial
      ) {
        continue;
      }
      seenMats.add(std);
      const key = getSlotKeyForMaterial(std, idx++);
      let list = map.get(key);
      if (!list) {
        list = [];
        map.set(key, list);
      }
      list.push(std);
    }
  });
  return map;
}

/**
 * Estimates exact UV brush radius at a hit triangle from world-space edge length vs UV edge length,
 * so the painted dab size matches the on-screen 3D cursor ring accurately on any UV island!
 */
const _vA = new THREE.Vector3();
const _vB = new THREE.Vector3();
const _vC = new THREE.Vector3();
const _uvA = new THREE.Vector2();
const _uvB = new THREE.Vector2();
const _uvC = new THREE.Vector2();

function estimateUvRadiusAtHit(
  mesh: THREE.Mesh,
  face: THREE.Face | null | undefined,
  worldRadius: number
): number {
  const geom = mesh.geometry;
  const posAttr = geom?.getAttribute('position') as THREE.BufferAttribute | undefined;
  const uvAttr = geom?.getAttribute('uv') as THREE.BufferAttribute | undefined;
  if (!face || !posAttr || !uvAttr) {
    return THREE.MathUtils.clamp(worldRadius * 0.45, 0.008, 0.16);
  }
  _vA.fromBufferAttribute(posAttr, face.a).applyMatrix4(mesh.matrixWorld);
  _vB.fromBufferAttribute(posAttr, face.b).applyMatrix4(mesh.matrixWorld);
  _vC.fromBufferAttribute(posAttr, face.c).applyMatrix4(mesh.matrixWorld);
  _uvA.fromBufferAttribute(uvAttr, face.a);
  _uvB.fromBufferAttribute(uvAttr, face.b);
  _uvC.fromBufferAttribute(uvAttr, face.c);

  const wLen1 = _vA.distanceTo(_vB);
  const wLen2 = _vA.distanceTo(_vC);
  const uvLen1 = _uvA.distanceTo(_uvB);
  const uvLen2 = _uvA.distanceTo(_uvC);

  let ratioSum = 0;
  let count = 0;
  if (wLen1 > 1e-5 && uvLen1 > 1e-6 && uvLen1 < 0.5) {
    ratioSum += uvLen1 / wLen1;
    count++;
  }
  if (wLen2 > 1e-5 && uvLen2 > 1e-6 && uvLen2 < 0.5) {
    ratioSum += uvLen2 / wLen2;
    count++;
  }
  const uvPerMeter = count > 0 ? ratioSum / count : 0.45;
  return THREE.MathUtils.clamp(worldRadius * uvPerMeter, 0.005, 0.22);
}

/**
 * Stamps one soft-feathered brush dab into a material's UV Matte/Micro-Fur mask
 * and immediately re-composites ONLY the dirty pixel patch (< 0.5ms for silky 60fps painting!).
 */
function stampUvDabOnMaterial(
  mat: THREE.MeshStandardMaterial,
  slotKey: string,
  uv: THREE.Vector2,
  uvRadius: number,
  mode: StorySurfaceMicroPaintSession['mode'],
  flow: number,
  settings: StorySurfaceMicroPaintSettings
): boolean {
  const rt = getOrCreateSlotRuntime(mat, slotKey);
  ensureBasePixelsCaptured(mat, rt);

  const cx = (((uv.x % 1) + 1) % 1) * MASK_RES;
  const cy = (((uv.y % 1) + 1) % 1) * MASK_RES;
  const radPx = Math.max(2.5, uvRadius * MASK_RES);
  const radSq = radPx * radPx;

  const minMx = Math.max(0, Math.floor(cx - radPx));
  const maxMx = Math.min(MASK_RES - 1, Math.ceil(cx + radPx));
  const minMy = Math.max(0, Math.floor(cy - radPx));
  const maxMy = Math.min(MASK_RES - 1, Math.ceil(cy + radPx));

  const data = rt.maskData.data;
  const str = THREE.MathUtils.clamp(flow, 0.1, 1.0);
  let changed = false;

  if (mode === 'soften') {
    // Soften/feather both R & G channels smoothly inside brush disc
    const copy = new Uint8ClampedArray((maxMx - minMx + 1) * (maxMy - minMy + 1) * 2);
    const wBox = maxMx - minMx + 1;
    for (let y = minMy; y <= maxMy; y++) {
      for (let x = minMx; x <= maxMx; x++) {
        const d2 = (x - cx) * (x - cx) + (y - cy) * (y - cy);
        if (d2 > radSq) continue;
        let sumR = 0;
        let sumG = 0;
        let cnt = 0;
        for (let oy = -2; oy <= 2; oy++) {
          const sy = Math.min(MASK_RES - 1, Math.max(0, y + oy));
          for (let ox = -2; ox <= 2; ox++) {
            const sx = Math.min(MASK_RES - 1, Math.max(0, x + ox));
            const off = (sy * MASK_RES + sx) * 4;
            sumR += data[off];
            sumG += data[off + 1];
            cnt++;
          }
        }
        const bi = ((y - minMy) * wBox + (x - minMx)) * 2;
        copy[bi] = Math.round(sumR / cnt);
        copy[bi + 1] = Math.round(sumG / cnt);
      }
    }
    for (let y = minMy; y <= maxMy; y++) {
      for (let x = minMx; x <= maxMx; x++) {
        const d2 = (x - cx) * (x - cx) + (y - cy) * (y - cy);
        if (d2 > radSq) continue;
        const t = 1 - Math.sqrt(d2) / radPx;
        const w = t * t * (3 - 2 * t) * str * 0.65;
        const off = (y * MASK_RES + x) * 4;
        const bi = ((y - minMy) * wBox + (x - minMx)) * 2;
        data[off] = Math.round(data[off] + (copy[bi] - data[off]) * w);
        data[off + 1] = Math.round(data[off + 1] + (copy[bi + 1] - data[off + 1]) * w);
        data[off + 3] = 255;
        changed = true;
      }
    }
  } else {
    for (let y = minMy; y <= maxMy; y++) {
      const dy = y - cy;
      for (let x = minMx; x <= maxMx; x++) {
        const dx = x - cx;
        const d2 = dx * dx + dy * dy;
        if (d2 > radSq) continue;
        const t = 1 - Math.sqrt(d2) / radPx;
        // Smoothstep airbrush falloff for seamless Gruffalo-quality blending
        const w = t * t * (3 - 2 * t) * str * 0.55;
        const off = (y * MASK_RES + x) * 4;
        if (mode === 'erase') {
          const prevR = data[off];
          const prevG = data[off + 1];
          data[off] = Math.max(0, Math.round(prevR * (1 - w)));
          data[off + 1] = Math.max(0, Math.round(prevG * (1 - w)));
          if (data[off] !== prevR || data[off + 1] !== prevG) changed = true;
        } else {
          if (mode === 'matteFur' || mode === 'matte') {
            const nextR = Math.min(255, Math.round(data[off] + (255 - data[off]) * w));
            if (nextR !== data[off]) {
              data[off] = nextR;
              changed = true;
            }
          }
          if (mode === 'matteFur' || mode === 'fur') {
            const nextG = Math.min(255, Math.round(data[off + 1] + (255 - data[off + 1]) * w));
            if (nextG !== data[off + 1]) {
              data[off + 1] = nextG;
              changed = true;
            }
          }
        }
        data[off + 3] = 255;
      }
    }
  }

  if (!changed) return false;

  rt.hasAnyPaint = true;
  const scaleToTex = TEX_RES / MASK_RES;
  compositeRegion(
    mat,
    rt,
    settings,
    minMx * scaleToTex - 2,
    minMy * scaleToTex - 2,
    maxMx * scaleToTex + 2,
    maxMy * scaleToTex + 2
  );
  return true;
}

const _symLocal = new THREE.Vector3();
const _symWorld = new THREE.Vector3();
const _symNormLocal = new THREE.Vector3();
const _symNormWorld = new THREE.Vector3();
const _symOrigin = new THREE.Vector3();
const _symDir = new THREE.Vector3();
const _symMatInv = new THREE.Matrix4();
const _symRaycaster = new THREE.Raycaster();
const _symNormMat = new THREE.Matrix3();

/**
 * Stamps a Matte / Micro-Fur brush stroke onto a raycast hit on a character mesh,
 * with optional true 3D mirrored symmetry across the character's local X axis.
 */
export function stampSurfaceMicroPaintAtHit(params: {
  characterRoot: THREE.Object3D;
  hit: THREE.Intersection;
  worldRadius: number;
  mode: StorySurfaceMicroPaintSession['mode'];
  symmetry: boolean;
  flow: number;
  settings: StorySurfaceMicroPaintSettings;
}): boolean {
  const { characterRoot, hit, worldRadius, mode, symmetry, flow, settings } = params;
  const mesh = hit.object as THREE.Mesh;
  if (!mesh.isMesh || !hit.uv) return false;

  const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
  const matIdx = hit.face?.materialIndex ?? 0;
  const rawMat = (mats[matIdx] ?? mats[0]) as THREE.MeshStandardMaterial | undefined;
  if (
    !rawMat ||
    (!rawMat.isMeshStandardMaterial &&
      !(rawMat as unknown as { isMeshPhysicalMaterial?: boolean }).isMeshPhysicalMaterial)
  ) {
    return false;
  }

  const slotKey = getSlotKeyForMaterial(rawMat, matIdx);
  const uvRadius = estimateUvRadiusAtHit(mesh, hit.face, worldRadius);
  let didPaint = stampUvDabOnMaterial(rawMat, slotKey, hit.uv, uvRadius, mode, flow, settings);

  // Mirror across character's local X=0 plane using a short inward raycast (works on ANY UV layout!)
  if (symmetry) {
    characterRoot.updateMatrixWorld(true);
    _symMatInv.copy(characterRoot.matrixWorld).invert();
    _symLocal.copy(hit.point).applyMatrix4(_symMatInv);
    if (Math.abs(_symLocal.x) > 0.004) {
      _symLocal.x = -_symLocal.x;
      _symWorld.copy(_symLocal).applyMatrix4(characterRoot.matrixWorld);

      if (hit.face) {
        _symNormMat.getNormalMatrix(mesh.matrixWorld);
        _symNormWorld.copy(hit.face.normal).applyMatrix3(_symNormMat).normalize();
        _symNormLocal.copy(_symNormWorld).transformDirection(_symMatInv);
        _symNormLocal.x = -_symNormLocal.x;
        _symNormWorld.copy(_symNormLocal).transformDirection(characterRoot.matrixWorld).normalize();
      } else {
        _symNormWorld.set(0, 0, 1);
      }

      _symOrigin.copy(_symWorld).addScaledVector(_symNormWorld, 0.16);
      _symDir.copy(_symNormWorld).negate();
      _symRaycaster.set(_symOrigin, _symDir);
      _symRaycaster.near = 0.002;
      _symRaycaster.far = 0.36;
      const symHits = _symRaycaster.intersectObject(characterRoot, true);
      for (const sh of symHits) {
        const sMesh = sh.object as THREE.Mesh;
        if (!sMesh.isMesh || !sMesh.visible || !sh.uv) continue;
        const sMats = Array.isArray(sMesh.material) ? sMesh.material : [sMesh.material];
        const sIdx = sh.face?.materialIndex ?? 0;
        const sMat = (sMats[sIdx] ?? sMats[0]) as THREE.MeshStandardMaterial | undefined;
        if (
          !sMat ||
          (!sMat.isMeshStandardMaterial &&
            !(sMat as unknown as { isMeshPhysicalMaterial?: boolean }).isMeshPhysicalMaterial)
        ) {
          continue;
        }
        const sKey = getSlotKeyForMaterial(sMat, sIdx);
        const sUvRad = estimateUvRadiusAtHit(sMesh, sh.face, worldRadius);
        if (stampUvDabOnMaterial(sMat, sKey, sh.uv, sUvRad, mode, flow, settings)) {
          didPaint = true;
        }
        break;
      }
    }
  }

  return didPaint;
}

/**
 * Extracts compact PNG dataURLs for all painted UV slots on a character (called once on mouse-up).
 */
export function extractSurfaceMicroPaintMasks(characterRoot: THREE.Object3D): Record<string, string> {
  const out: Record<string, string> = {};
  const slots = collectPaintableSlotMap(characterRoot);
  slots.forEach((mats, slotKey) => {
    const primary = mats[0];
    const rt = primary?.userData.__surfaceMicroPaint as SlotMicroPaintRuntime | undefined;
    if (!rt) return;
    // Check if any pixel actually has non-zero R or G
    const d = rt.maskData.data;
    let nonZero = false;
    for (let i = 0; i < d.length; i += 4) {
      if (d[i] > 2 || d[i + 1] > 2) {
        nonZero = true;
        break;
      }
    }
    rt.hasAnyPaint = nonZero;
    if (!nonZero) return;
    rt.maskCtx.putImageData(rt.maskData, 0, 0);
    const url = rt.maskCanvas.toDataURL('image/png');
    rt.loadedMaskUrl = url;
    out[slotKey] = url;
  });
  return out;
}

/**
 * Synchronizes saved/updated `StorySurfaceMicroPaintSettings` onto a character's materials.
 * Restores original sculpted normal & roughness maps cleanly when disabled or cleared.
 */
export function syncStorySurfaceMicroPaint(
  characterRoot: THREE.Object3D,
  settings: StorySurfaceMicroPaintSettings | undefined
): void {
  const slots = collectPaintableSlotMap(characterRoot);
  const masks = settings?.masks ?? {};
  const maskKeys = Object.keys(masks);
  const active = Boolean(settings?.enabled && maskKeys.length > 0);
  const paramSig = settings
    ? `${settings.enabled ? 1 : 0}|${settings.preset}|${settings.tileScale}|${settings.microDepth.toFixed(2)}|${settings.matteTarget.toFixed(2)}`
    : 'off';

  slots.forEach((mats, slotKey) => {
    const savedUrl = masks[slotKey];
    for (const mat of mats) {
      const existing = mat.userData.__surfaceMicroPaint as SlotMicroPaintRuntime | undefined;
      if (!active || !savedUrl) {
        if (existing) {
          existing.maskData.data.fill(0);
          existing.hasAnyPaint = false;
          existing.loadedMaskUrl = '';
          existing.lastAppliedSig = '';
          restoreMaterialFromSurfaceMicroPaint(mat, existing);
        }
        continue;
      }

      const rt = getOrCreateSlotRuntime(mat, slotKey);
      const fullSig = `${paramSig}|${savedUrl.length}|${savedUrl.slice(-24)}`;
      if (rt.lastAppliedSig === fullSig && mat.roughnessMap === rt.roughTex) {
        continue;
      }

      if (rt.loadedMaskUrl === savedUrl && rt.hasAnyPaint) {
        rt.lastAppliedSig = fullSig;
        compositeRegion(mat, rt, settings!, 0, 0, TEX_RES - 1, TEX_RES - 1);
      } else {
        rt.loadedMaskUrl = savedUrl;
        rt.lastAppliedSig = fullSig;
        const img = new Image();
        img.onload = () => {
          if (rt.loadedMaskUrl !== savedUrl) return;
          rt.maskCtx.clearRect(0, 0, MASK_RES, MASK_RES);
          rt.maskCtx.drawImage(img, 0, 0, MASK_RES, MASK_RES);
          rt.maskData = rt.maskCtx.getImageData(0, 0, MASK_RES, MASK_RES);
          rt.hasAnyPaint = true;
          compositeRegion(mat, rt, settings!, 0, 0, TEX_RES - 1, TEX_RES - 1);
        };
        img.src = savedUrl;
      }
    }
  });
}
