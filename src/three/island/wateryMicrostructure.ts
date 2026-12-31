import * as THREE from 'three';
import type { WaterMakerConfig } from '../../types/maker';

/**
 * WateryJS-inspired procedural optical microstructure & presets.
 *
 * Synthesizes two seamless, tileable RGBA DataTextures once (lazily cached):
 * 1. `waterGrain` (256x256):
 *    - R, G: Periodic FFT broadband capillary-wave slopes (dH/dx, dH/dz) packed into [0..1]
 *    - B:    Anisotropic organic foam density field (replaces vector sine bands)
 *    - A:    Variable-sized draining bubble pores with raised capillary meniscus rims
 * 2. `foamCaps` (256x256):
 *    - R:    Multi-scale bubble-cap openness / lacy froth mask
 *    - G:    Sunlit directional bubble rim highlight
 *    - B:    Shadowed bubble underside occlusion
 *    - A:    Bubble coverage density
 *
 * Inspired by WateryJS (https://github.com/maxliebscher/WateryJS) and adapted for
 * Three.js WebGPU/WebGL2 TSL materials.
 */

export type WateryOpticalPresetId =
  | 'woodlandBrook'
  | 'forestPond'
  | 'turquoiseLagoon'
  | 'peatMoor'
  | 'glacialTarn'
  | 'oceanSwell';

export interface WateryOpticalPreset {
  id: WateryOpticalPresetId;
  label: string;
  tagline: string;
  swatchShallow: string;
  swatchDeep: string;
  patch: Partial<WaterMakerConfig>;
}

/**
 * Physically calibrated optical presets adapted from WateryJS (`src/presets.js`)
 * with Gruffalo-grade storybook woodland color harmony.
 */
export const WATERY_OPTICAL_PRESETS: WateryOpticalPreset[] = [
  {
    id: 'woodlandBrook',
    label: 'Woodland Brook',
    tagline: 'Clear babbling forest stream with crisp bed caustics & lacy stone froth',
    swatchShallow: '#4FA7A2',
    swatchDeep: '#123A3E',
    patch: {
      wateryPresetId: 'woodlandBrook',
      waterColor: '#4FA7A2',
      deepColor: '#123A3E',
      clarity: 0.86,
      murkiness: 0.14,
      opacity: 0.82,
      shoreFade: 0.34,
      causticStrength: 1.05,
      refractionStrength: 0.78,
      surfaceStyle: 'flowing',
      windRipple: 0.62,
      rippleScale: 1.08,
      waveSpeed: 0.92,
      flowSpeed: 1.25,
      surfaceReflection: 0.74,
      foliageReflection: 0.42,
      sunGlint: 1.05,
      foamAmount: 0.66,
      foamBreakup: 0.72,
      rainRipples: 0.0,
      swampMist: false,
    },
  },
  {
    id: 'forestPond',
    label: 'Forest Pond',
    tagline: 'Tranquil glade pool with mossy reflections & soft feathering edges',
    swatchShallow: '#4C8B74',
    swatchDeep: '#152F27',
    patch: {
      wateryPresetId: 'forestPond',
      waterColor: '#4C8B74',
      deepColor: '#152F27',
      clarity: 0.68,
      murkiness: 0.34,
      opacity: 0.86,
      shoreFade: 0.44,
      causticStrength: 0.65,
      refractionStrength: 0.58,
      surfaceStyle: 'glassy',
      windRipple: 0.28,
      rippleScale: 0.92,
      waveSpeed: 0.42,
      flowSpeed: 0.08,
      surfaceReflection: 0.86,
      foliageReflection: 0.64,
      sunGlint: 0.85,
      foamAmount: 0.24,
      foamBreakup: 0.78,
      rainRipples: 0.0,
      swampMist: false,
    },
  },
  {
    id: 'turquoiseLagoon',
    label: 'Lagoon',
    tagline: 'Luminous shallow turquoise fading into clear sunlit sapphire depth',
    swatchShallow: '#3CC2C9',
    swatchDeep: '#0B496E',
    patch: {
      wateryPresetId: 'turquoiseLagoon',
      waterColor: '#3CC2C9',
      deepColor: '#0B496E',
      clarity: 0.94,
      murkiness: 0.06,
      opacity: 0.78,
      shoreFade: 0.36,
      causticStrength: 1.32,
      refractionStrength: 0.92,
      surfaceStyle: 'rippling',
      windRipple: 0.48,
      rippleScale: 1.0,
      waveSpeed: 0.66,
      flowSpeed: 0.22,
      surfaceReflection: 0.78,
      foliageReflection: 0.22,
      sunGlint: 1.25,
      foamAmount: 0.48,
      foamBreakup: 0.68,
      rainRipples: 0.0,
      swampMist: false,
    },
  },
  {
    id: 'peatMoor',
    label: 'Peat Moor',
    tagline: 'Atmospheric amber-tannin woodland bog with velvety dark sheen',
    swatchShallow: '#6E633D',
    swatchDeep: '#1E2316',
    patch: {
      wateryPresetId: 'peatMoor',
      waterColor: '#6E633D',
      deepColor: '#1E2316',
      clarity: 0.26,
      murkiness: 0.78,
      opacity: 0.93,
      shoreFade: 0.48,
      causticStrength: 0.16,
      refractionStrength: 0.32,
      surfaceStyle: 'murkySwamp',
      windRipple: 0.2,
      rippleScale: 0.85,
      waveSpeed: 0.28,
      flowSpeed: 0.05,
      surfaceReflection: 0.72,
      foliageReflection: 0.56,
      sunGlint: 0.68,
      foamAmount: 0.18,
      foamBreakup: 0.82,
      rainRipples: 0.0,
      swampMist: true,
    },
  },
  {
    id: 'glacialTarn',
    label: 'Glacial Tarn',
    tagline: 'Crisp mountain snowmelt pool with cool mineral glow & diamond glints',
    swatchShallow: '#68B7C7',
    swatchDeep: '#14334C',
    patch: {
      wateryPresetId: 'glacialTarn',
      waterColor: '#68B7C7',
      deepColor: '#14334C',
      clarity: 0.82,
      murkiness: 0.22,
      opacity: 0.84,
      shoreFade: 0.3,
      causticStrength: 0.88,
      refractionStrength: 0.72,
      surfaceStyle: 'rippling',
      windRipple: 0.36,
      rippleScale: 1.22,
      waveSpeed: 0.54,
      flowSpeed: 0.18,
      surfaceReflection: 0.94,
      foliageReflection: 0.24,
      sunGlint: 1.35,
      foamAmount: 0.34,
      foamBreakup: 0.74,
      rainRipples: 0.0,
      swampMist: false,
    },
  },
  {
    id: 'oceanSwell',
    label: 'Ocean Swell',
    tagline: 'Deep coastal teal-blue chop with frothy whitecap webs & bright sparkle',
    swatchShallow: '#28859E',
    swatchDeep: '#092442',
    patch: {
      wateryPresetId: 'oceanSwell',
      waterColor: '#28859E',
      deepColor: '#092442',
      clarity: 0.64,
      murkiness: 0.26,
      opacity: 0.9,
      shoreFade: 0.56,
      causticStrength: 0.76,
      refractionStrength: 0.85,
      surfaceStyle: 'oceanSwell',
      windRipple: 1.05,
      rippleScale: 0.88,
      waveSpeed: 1.18,
      flowSpeed: 0.58,
      surfaceReflection: 0.88,
      foliageReflection: 0.14,
      sunGlint: 1.3,
      foamAmount: 0.98,
      foamBreakup: 0.62,
      rainRipples: 0.0,
      swampMist: false,
    },
  },
];

// --- Deterministic PRNG (Mulberry32) ---
function createRng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function gaussianRand(rng: () => number): number {
  const u1 = Math.max(1e-7, rng());
  const u2 = rng();
  return Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
}

// --- In-place Radix-2 1D & 2D Inverse FFT (power-of-two N) ---
function fft1dInPlace(re: Float32Array, im: Float32Array, inverse: boolean): void {
  const n = re.length;
  // Bit-reversal permutation
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) {
      let tmp = re[i];
      re[i] = re[j];
      re[j] = tmp;
      tmp = im[i];
      im[i] = im[j];
      im[j] = tmp;
    }
  }

  const sign = inverse ? 1 : -1;
  for (let len = 2; len <= n; len <<= 1) {
    const half = len >> 1;
    const ang = (sign * 2 * Math.PI) / len;
    const wCos = Math.cos(ang);
    const wSin = Math.sin(ang);
    for (let i = 0; i < n; i += len) {
      let curRe = 1;
      let curIm = 0;
      for (let j = 0; j < half; j++) {
        const uRe = re[i + j];
        const uIm = im[i + j];
        const vRe = re[i + j + half] * curRe - im[i + j + half] * curIm;
        const vIm = re[i + j + half] * curIm + im[i + j + half] * curRe;
        re[i + j] = uRe + vRe;
        im[i + j] = uIm + vIm;
        re[i + j + half] = uRe - vRe;
        im[i + j + half] = uIm - vIm;
        const nextRe = curRe * wCos - curIm * wSin;
        curIm = curRe * wSin + curIm * wCos;
        curRe = nextRe;
      }
    }
  }

  if (inverse) {
    const invN = 1 / n;
    for (let i = 0; i < n; i++) {
      re[i] *= invN;
      im[i] *= invN;
    }
  }
}

function ifft2d(re: Float32Array, im: Float32Array, n: number): void {
  const rowRe = new Float32Array(n);
  const rowIm = new Float32Array(n);
  // Rows
  for (let y = 0; y < n; y++) {
    const off = y * n;
    for (let x = 0; x < n; x++) {
      rowRe[x] = re[off + x];
      rowIm[x] = im[off + x];
    }
    fft1dInPlace(rowRe, rowIm, true);
    for (let x = 0; x < n; x++) {
      re[off + x] = rowRe[x];
      im[off + x] = rowIm[x];
    }
  }
  // Columns
  for (let x = 0; x < n; x++) {
    for (let y = 0; y < n; y++) {
      rowRe[y] = re[y * n + x];
      rowIm[y] = im[y * n + x];
    }
    fft1dInPlace(rowRe, rowIm, true);
    for (let y = 0; y < n; y++) {
      re[y * n + x] = rowRe[y];
      im[y * n + x] = rowIm[y];
    }
  }
}

function normalizeField(arr: Float32Array): { min: number; max: number; std: number } {
  let sum = 0;
  for (let i = 0; i < arr.length; i++) sum += arr[i];
  const mean = sum / arr.length;
  let sq = 0;
  let min = Infinity;
  let max = -Infinity;
  for (let i = 0; i < arr.length; i++) {
    const v = arr[i] - mean;
    arr[i] = v;
    sq += v * v;
    if (v < min) min = v;
    if (v > max) max = v;
  }
  return { min, max, std: Math.sqrt(sq / arr.length) || 1 };
}

/**
 * Generates WateryJS's periodic capillary-slope & foam-pore grain DataTexture.
 * RG = seamless capillary wave slope (dH/dx, dH/dz),
 * B  = organic broadband foam density,
 * A  = variable-sized draining clear bubble pores with raised capillary rims.
 */
function buildWateryGrainTexture(size = 256, seed = 41927): THREE.DataTexture {
  const count = size * size;
  const rng = createRng(seed);

  // 1. Periodic broadband capillary height spectrum -> analytic dx/dz slope spectra
  const dxRe = new Float32Array(count);
  const dxIm = new Float32Array(count);
  const dzRe = new Float32Array(count);
  const dzIm = new Float32Array(count);
  const foamRe = new Float32Array(count);
  const foamIm = new Float32Array(count);

  const half = size >> 1;
  for (let iy = 0; iy < size; iy++) {
    const ky = iy <= half ? iy : iy - size;
    for (let ix = 0; ix < size; ix++) {
      const kx = ix <= half ? ix : ix - size;
      const k2 = kx * kx + ky * ky;
      if (k2 === 0) continue;
      const k = Math.sqrt(k2);
      const idx = iy * size + ix;

      // Capillary spectrum: peaks in mid-high frequencies (k ~ 5..36) for crisp liquid facets
      const envLow = 1 - Math.exp(-k2 / 14);
      const envHigh = Math.exp(-k2 / (half * half * 0.42));
      const amp = (envLow * envHigh) / Math.pow(k, 1.55);
      const aRe = gaussianRand(rng) * amp;
      const aIm = gaussianRand(rng) * amp;

      // Derivative in Fourier space: d/dx -> i * kx * H(k)
      dxRe[idx] = -kx * aIm;
      dxIm[idx] = kx * aRe;
      dzRe[idx] = -ky * aIm;
      dzIm[idx] = ky * aRe;

      // Organic stretched foam cloud spectrum (slightly anisotropic, rich mid-band)
      const kFoam = Math.sqrt(kx * kx * 0.72 + ky * ky * 1.35);
      const foamAmp =
        ((1 - Math.exp(-(kFoam * kFoam) / 6)) * Math.exp(-(kFoam * kFoam) / (half * half * 0.16))) /
        Math.pow(Math.max(1, kFoam), 1.38);
      foamRe[idx] = gaussianRand(rng) * foamAmp;
      foamIm[idx] = gaussianRand(rng) * foamAmp;
    }
  }

  ifft2d(dxRe, dxIm, size);
  ifft2d(dzRe, dzIm, size);
  ifft2d(foamRe, foamIm, size);

  const dxStats = normalizeField(dxRe);
  const dzStats = normalizeField(dzRe);
  const foamStats = normalizeField(foamRe);
  const slopeNorm = Math.max(dxStats.std, dzStats.std) * 2.85;

  // 2. Draining bubble pores with capillary meniscus rims (WateryJS `makeWaterGrain` alpha channel)
  // Start around neutral froth (0.68), carve clear bubble windows (0.04) with bright capillary rims (0.96)
  const pores = new Float32Array(count);
  pores.fill(0.66);

  const poreCount = 130;
  for (let p = 0; p < poreCount; p++) {
    const cx = rng() * size;
    const cy = rng() * size;
    // Skewed power-law size distribution: many small bubbles, a few big draining holes
    const u = rng();
    const radius = 2.6 + Math.pow(u, 2.35) * (size * 0.068);
    const rimRadius = radius * 1.34;
    const rMax = Math.ceil(rimRadius + 1);

    for (let dy = -rMax; dy <= rMax; dy++) {
      const py = ((Math.floor(cy) + dy) % size + size) % size;
      const fdy = py - cy;
      const wdy = fdy > half ? fdy - size : fdy < -half ? fdy + size : fdy;
      for (let dx = -rMax; dx <= rMax; dx++) {
        const px = ((Math.floor(cx) + dx) % size + size) % size;
        const fdx = px - cx;
        const wdx = fdx > half ? fdx - size : fdx < -half ? fdx + size : fdx;
        const dist = Math.hypot(wdx, wdy);
        if (dist > rimRadius) continue;

        const idx = py * size + px;
        if (dist < radius) {
          // Clear drained interior
          const t = dist / radius;
          const carve = t * t * t; // sharp meniscus drop toward center
          pores[idx] = Math.min(pores[idx], 0.05 + carve * 0.52);
        } else {
          // Raised capillary meniscus rim around the popped pore
          const t = (dist - radius) / (rimRadius - radius);
          const rim = Math.sin(t * Math.PI);
          pores[idx] = Math.min(1.0, pores[idx] + rim * 0.24);
        }
      }
    }
  }

  const rgba = new Uint8Array(count * 4);
  for (let i = 0; i < count; i++) {
    const sx = Math.max(-1, Math.min(1, dxRe[i] / slopeNorm));
    const sz = Math.max(-1, Math.min(1, dzRe[i] / slopeNorm));
    const foamN = 1 / (1 + Math.exp(-(foamRe[i] / (foamStats.std * 1.15))));
    // Modulate foam density gently by high-freq slope magnitude for fine frothy grit
    const microGrit = Math.min(1, Math.hypot(sx, sz) * 0.35);
    const foamVal = Math.max(0, Math.min(1, foamN * 0.86 + microGrit * 0.14));

    rgba[i * 4 + 0] = Math.round((sx * 0.5 + 0.5) * 255);
    rgba[i * 4 + 1] = Math.round((sz * 0.5 + 0.5) * 255);
    rgba[i * 4 + 2] = Math.round(foamVal * 255);
    rgba[i * 4 + 3] = Math.round(Math.max(0, Math.min(1, pores[i])) * 255);
  }

  const tex = new THREE.DataTexture(rgba, size, size, THREE.RGBAFormat);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.colorSpace = THREE.NoColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates WateryJS's multi-scale projected bubble-cap foam DataTexture (`makeCaps`).
 * R = bubble cap openness / lacy foam mask
 * G = sunlit bubble rim highlight
 * B = shadowed bubble underside rim
 * A = bubble coverage
 */
function buildWateryFoamCapsTexture(size = 256, seed = 88317): THREE.DataTexture {
  const count = size * size;
  const rng = createRng(seed);
  const half = size >> 1;

  const openField = new Float32Array(count);
  const litField = new Float32Array(count);
  const shadeField = new Float32Array(count);
  const covField = new Float32Array(count);

  // Light direction across bubble caps (upper-left sun, diagonal)
  const lx = 0.72;
  const ly = -0.69;

  // Three bubble tiers: coarse foam domes, medium bubbles, and fine airy micro-froth
  const tiers = [
    { count: 72, minR: 6.5, maxR: 13.5, openW: 0.78, rimW: 0.85 },
    { count: 190, minR: 3.1, maxR: 6.6, openW: 0.92, rimW: 0.95 },
    { count: 420, minR: 1.4, maxR: 3.2, openW: 0.68, rimW: 0.72 },
  ];

  for (const tier of tiers) {
    for (let b = 0; b < tier.count; b++) {
      const cx = rng() * size;
      const cy = rng() * size;
      const r = tier.minR + Math.pow(rng(), 1.45) * (tier.maxR - tier.minR);
      const rPad = Math.ceil(r + 1.5);
      const bubbleOpacity = 0.58 + rng() * 0.42;

      for (let dy = -rPad; dy <= rPad; dy++) {
        const py = ((Math.floor(cy) + dy) % size + size) % size;
        const fdy = py - cy;
        const wdy = fdy > half ? fdy - size : fdy < -half ? fdy + size : fdy;
        for (let dx = -rPad; dx <= rPad; dx++) {
          const px = ((Math.floor(cx) + dx) % size + size) % size;
          const fdx = px - cx;
          const wdx = fdx > half ? fdx - size : fdx < -half ? fdx + size : fdx;
          const dist = Math.hypot(wdx, wdy);
          if (dist > r) continue;

          const u = dist / r; // 0 at bubble center, 1 at rim
          const idx = py * size + px;

          // Thin lacy bubble ring peaking near u = 0.78..0.95, hollower translucent dome center
          const ring = Math.exp(-Math.pow((u - 0.82) / 0.22, 2));
          const dome = Math.sqrt(Math.max(0, 1 - u * u));
          const nx = wdx / Math.max(0.001, r);
          const ny = wdy / Math.max(0.001, r);
          const directional = nx * lx + ny * ly;

          const openContrib = (ring * 0.76 + dome * 0.28) * tier.openW * bubbleOpacity;
          const litContrib =
            Math.max(0, directional * 0.85 + 0.25) * (ring * 0.82 + dome * 0.35) * tier.rimW * bubbleOpacity;
          const shadeContrib =
            Math.max(0, -directional * 0.9 + 0.15) * ring * tier.rimW * bubbleOpacity;
          const covContrib = (ring * 0.85 + dome * 0.45) * bubbleOpacity;

          openField[idx] = Math.max(openField[idx], openContrib);
          litField[idx] = Math.max(litField[idx], litContrib);
          shadeField[idx] = Math.max(shadeField[idx], shadeContrib);
          covField[idx] = Math.min(1, covField[idx] + covContrib * 0.65);
        }
      }
    }
  }

  const rgba = new Uint8Array(count * 4);
  for (let i = 0; i < count; i++) {
    rgba[i * 4 + 0] = Math.round(Math.max(0, Math.min(1, openField[i])) * 255);
    rgba[i * 4 + 1] = Math.round(Math.max(0, Math.min(1, litField[i])) * 255);
    rgba[i * 4 + 2] = Math.round(Math.max(0, Math.min(1, shadeField[i])) * 255);
    rgba[i * 4 + 3] = Math.round(Math.max(0, Math.min(1, covField[i])) * 255);
  }

  const tex = new THREE.DataTexture(rgba, size, size, THREE.RGBAFormat);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.colorSpace = THREE.NoColorSpace;
  tex.needsUpdate = true;
  return tex;
}

let cachedWateryGrainTex: THREE.DataTexture | null = null;
let cachedWateryFoamCapsTex: THREE.DataTexture | null = null;

/** Lazily-built shared WateryJS capillary slope + foam-pore grain texture */
export function getWateryGrainTexture(): THREE.DataTexture {
  if (!cachedWateryGrainTex) {
    cachedWateryGrainTex = buildWateryGrainTexture(256, 41927);
  }
  return cachedWateryGrainTex;
}

/** Lazily-built shared WateryJS multi-scale bubble-cap foam texture */
export function getWateryFoamCapsTexture(): THREE.DataTexture {
  if (!cachedWateryFoamCapsTex) {
    cachedWateryFoamCapsTex = buildWateryFoamCapsTexture(256, 88317);
  }
  return cachedWateryFoamCapsTex;
}
