import * as THREE from 'three';
import { MeshStandardNodeMaterial } from 'three/webgpu';
import {
  abs,
  attribute,
  clamp,
  float,
  materialColor,
  materialOpacity,
  mix,
  normalView,
  pow,
  select,
  smoothstep,
  texture,
  uniform,
  uv,
  vec3,
  vec4,
} from 'three/tsl';
import type {
  MossLichenBrushConfig,
  MossLichenPreviewMode,
  MossLichenStroke,
  MossLichenType,
} from '../../types/maker';

/** Shared live uniform for WeedsJS Habitat Field View: 0 = realistic, 1 = coverage heatmap, 2 = moisture heatmap */
const uMossPreviewMode = uniform(0.0);

export function setMossLichenPreviewMode(mode: MossLichenPreviewMode): void {
  uMossPreviewMode.value = mode === 'coverage' ? 1.0 : mode === 'moisture' ? 2.0 : 0.0;
}

export interface MossLichenTypeMeta {
  id: MossLichenType;
  label: string;
  category: 'moss' | 'lichen';
  shortDesc: string;
  defaultColors: [string, string, string];
  defaultScale: number;
  defaultBump: number;
  defaultBreakup: number;
  defaultTopBias: number;
  defaultLichenDust: number;
}

export const MOSS_LICHEN_TYPE_META: MossLichenTypeMeta[] = [
  {
    id: 'velvetCushion',
    label: 'Velvet Cushion',
    category: 'moss',
    shortDesc: 'Dense tufted bryophyte velvet with deep emerald crevices',
    defaultColors: ['#21441C', '#4B7D2B', '#92B84A'],
    defaultScale: 1.35,
    defaultBump: 1.15,
    defaultBreakup: 0.48,
    defaultTopBias: 0.42,
    defaultLichenDust: 0.12,
  },
  {
    id: 'creepingCarpet',
    label: 'Creeping Carpet',
    category: 'moss',
    shortDesc: 'Feathery branching shoots spreading along bark & stone',
    defaultColors: ['#2B4820', '#587F32', '#9FBC56'],
    defaultScale: 1.15,
    defaultBump: 0.95,
    defaultBreakup: 0.62,
    defaultTopBias: 0.3,
    defaultLichenDust: 0.16,
  },
  {
    id: 'starMoss',
    label: 'Star Moss',
    category: 'moss',
    shortDesc: 'Rosette-tipped polytrichum star tufts for damp roots & mossy logs',
    defaultColors: ['#193B20', '#3F7830', '#96C952'],
    defaultScale: 1.4,
    defaultBump: 1.3,
    defaultBreakup: 0.44,
    defaultTopBias: 0.48,
    defaultLichenDust: 0.1,
  },
  {
    id: 'woodlandSheet',
    label: 'Woodland Sheet',
    category: 'moss',
    shortDesc: 'Lush layered forest mat with golden-olive sunlit tips',
    defaultColors: ['#1E3A1F', '#4A6E29', '#B2A843'],
    defaultScale: 0.95,
    defaultBump: 1.25,
    defaultBreakup: 0.45,
    defaultTopBias: 0.55,
    defaultLichenDust: 0.18,
  },
  {
    id: 'crustoseLichen',
    label: 'Silver Crust',
    category: 'lichen',
    shortDesc: 'Dry chalky mineral patches weathering stone & old bark',
    defaultColors: ['#555D4F', '#8F9C7C', '#CBD2BA'],
    defaultScale: 1.2,
    defaultBump: 0.72,
    defaultBreakup: 0.72,
    defaultTopBias: 0.15,
    defaultLichenDust: 0.0,
  },
  {
    id: 'goldenLichen',
    label: 'Golden Crust',
    category: 'lichen',
    shortDesc: 'Sun-baked xanthoria golden-amber crust for exposed boulders & walls',
    defaultColors: ['#69541B', '#C49A2B', '#F0D96B'],
    defaultScale: 1.25,
    defaultBump: 0.78,
    defaultBreakup: 0.68,
    defaultTopBias: 0.2,
    defaultLichenDust: 0.0,
  },
  {
    id: 'reindeerLichen',
    label: 'Reindeer Lichen',
    category: 'lichen',
    shortDesc: 'Delicate branching coral-pale fruticose tufts on stony woodland ground',
    defaultColors: ['#5A6658', '#A5B59C', '#E4EBD9'],
    defaultScale: 1.35,
    defaultBump: 1.05,
    defaultBreakup: 0.64,
    defaultTopBias: 0.34,
    defaultLichenDust: 0.0,
  },
  {
    id: 'folioseLichen',
    label: 'Foliose Rosette',
    category: 'lichen',
    shortDesc: 'Ruffled leafy lichen rings with pale outer rims',
    defaultColors: ['#43584A', '#7FA185', '#D6DEC8'],
    defaultScale: 1.45,
    defaultBump: 0.9,
    defaultBreakup: 0.68,
    defaultTopBias: 0.18,
    defaultLichenDust: 0.0,
  },
  {
    id: 'paleSageLichen',
    label: 'Silver Sage',
    category: 'lichen',
    shortDesc: 'Alpine grey-sage weathering veil with delicate lacy flecks',
    defaultColors: ['#4B584C', '#899A86', '#DCE2CE'],
    defaultScale: 1.05,
    defaultBump: 0.65,
    defaultBreakup: 0.78,
    defaultTopBias: 0.22,
    defaultLichenDust: 0.0,
  },
];

export interface MossLichenColorPreset {
  id: string;
  label: string;
  mossType: MossLichenType;
  colors: [string, string, string];
  hueVariation: number;
  lichenDust: number;
  breakup: number;
  topBias: number;
  moisture?: number;
  shade?: number;
  growth?: number;
  wear?: number;
  mixedColony?: boolean;
}

export const MOSS_LICHEN_PRESETS: MossLichenColorPreset[] = [
  {
    id: 'ancientOak',
    label: 'Ancient Oak',
    mossType: 'velvetCushion',
    colors: ['#1E3E1B', '#4B782A', '#97B34B'],
    hueVariation: 0.45,
    lichenDust: 0.22,
    breakup: 0.52,
    topBias: 0.35,
  },
  {
    id: 'emeraldDamp',
    label: 'Emerald Damp',
    mossType: 'woodlandSheet',
    colors: ['#133322', '#2E7D3F', '#7BC052'],
    hueVariation: 0.35,
    lichenDust: 0.08,
    breakup: 0.42,
    topBias: 0.52,
  },
  {
    id: 'oliveRust',
    label: 'Olive & Amber',
    mossType: 'creepingCarpet',
    colors: ['#3B3E1D', '#6D722D', '#C6973E'],
    hueVariation: 0.55,
    lichenDust: 0.24,
    breakup: 0.58,
    topBias: 0.28,
  },
  {
    id: 'silverSage',
    label: 'Silver Sage',
    mossType: 'paleSageLichen',
    colors: ['#465349', '#819380', '#D9E0CC'],
    hueVariation: 0.28,
    lichenDust: 0.0,
    breakup: 0.76,
    topBias: 0.2,
  },
  {
    id: 'alpineCrust',
    label: 'Alpine Crust',
    mossType: 'crustoseLichen',
    colors: ['#57594D', '#99A174', '#D7D8BF'],
    hueVariation: 0.42,
    lichenDust: 0.0,
    breakup: 0.72,
    topBias: 0.14,
  },
  {
    id: 'goldenLichen',
    label: 'Sunburst Lichen',
    mossType: 'folioseLichen',
    colors: ['#5E5422', '#B59D34', '#E5D57C'],
    hueVariation: 0.48,
    lichenDust: 0.0,
    breakup: 0.68,
    topBias: 0.26,
  },
  {
    id: 'nordicMist',
    label: 'Nordic Teal',
    mossType: 'folioseLichen',
    colors: ['#2C4A47', '#5E9286', '#BDD6C9'],
    hueVariation: 0.36,
    lichenDust: 0.0,
    breakup: 0.65,
    topBias: 0.22,
  },
  {
    id: 'bogShadow',
    label: 'Bog Shadow',
    mossType: 'velvetCushion',
    colors: ['#162417', '#354F29', '#757B3A'],
    hueVariation: 0.5,
    lichenDust: 0.3,
    breakup: 0.56,
    topBias: 0.4,
    moisture: 0.78,
    shade: 0.8,
    growth: 0.76,
    wear: 0.08,
  },
  {
    id: 'weedsGladeMixed',
    label: 'Glade Mixed Colony',
    mossType: 'velvetCushion',
    colors: ['#1B3D1D', '#497B2E', '#97BF4F'],
    hueVariation: 0.48,
    lichenDust: 0.24,
    breakup: 0.46,
    topBias: 0.44,
    moisture: 0.72,
    shade: 0.62,
    growth: 0.74,
    wear: 0.06,
    mixedColony: true,
  },
  {
    id: 'dampStarMoss',
    label: 'Damp Star Roots',
    mossType: 'starMoss',
    colors: ['#163B1F', '#3C7E32', '#9DD058'],
    hueVariation: 0.38,
    lichenDust: 0.1,
    breakup: 0.42,
    topBias: 0.5,
    moisture: 0.86,
    shade: 0.72,
    growth: 0.82,
    wear: 0.0,
  },
  {
    id: 'goldenRockCrust',
    label: 'Golden Sun Crust',
    mossType: 'goldenLichen',
    colors: ['#695218', '#C6992A', '#F1DB6E'],
    hueVariation: 0.44,
    lichenDust: 0.0,
    breakup: 0.68,
    topBias: 0.18,
    moisture: 0.24,
    shade: 0.18,
    growth: 0.45,
    wear: 0.12,
  },
  {
    id: 'alpineReindeer',
    label: 'Reindeer Heath',
    mossType: 'reindeerLichen',
    colors: ['#546252', '#A1B398', '#E6EDDA'],
    hueVariation: 0.34,
    lichenDust: 0.0,
    breakup: 0.6,
    topBias: 0.32,
    moisture: 0.42,
    shade: 0.36,
    growth: 0.62,
    wear: 0.1,
  },
];

export const DEFAULT_MOSS_LICHEN_BRUSH: MossLichenBrushConfig = {
  mossType: 'velvetCushion',
  radius: 1.25,
  strength: 0.85,
  softness: 0.72,
  textureScale: 1.35,
  bumpStrength: 1.1,
  primaryColor: '#1E3E1B',
  secondaryColor: '#4B782A',
  accentColor: '#97B34B',
  hueVariation: 0.45,
  topBias: 0.35,
  weatheringBreakup: 0.52,
  lichenDust: 0.22,
  moisture: 0.68,
  shade: 0.54,
  growth: 0.68,
  wear: 0.0,
  mixedColony: false,
  previewMode: 'realistic',
};

export function resolveMossLichenBrushConfig(
  cfg?: Partial<MossLichenBrushConfig> | null
): MossLichenBrushConfig {
  const d = DEFAULT_MOSS_LICHEN_BRUSH;
  if (!cfg) return { ...d };
  const validTypes = new Set<MossLichenType>(MOSS_LICHEN_TYPE_META.map((m) => m.id));
  const validPreview =
    cfg.previewMode === 'coverage' || cfg.previewMode === 'moisture' ? cfg.previewMode : 'realistic';
  return {
    mossType: cfg.mossType && validTypes.has(cfg.mossType) ? cfg.mossType : d.mossType,
    radius: THREE.MathUtils.clamp(cfg.radius ?? d.radius, 0.2, 4.5),
    strength: THREE.MathUtils.clamp(cfg.strength ?? d.strength, 0.1, 1.0),
    softness: THREE.MathUtils.clamp(cfg.softness ?? d.softness, 0.15, 1.0),
    textureScale: THREE.MathUtils.clamp(cfg.textureScale ?? d.textureScale, 0.35, 3.0),
    bumpStrength: THREE.MathUtils.clamp(cfg.bumpStrength ?? d.bumpStrength, 0.0, 1.8),
    primaryColor: cfg.primaryColor ?? d.primaryColor,
    secondaryColor: cfg.secondaryColor ?? d.secondaryColor,
    accentColor: cfg.accentColor ?? d.accentColor,
    hueVariation: THREE.MathUtils.clamp(cfg.hueVariation ?? d.hueVariation, 0.0, 1.0),
    topBias: THREE.MathUtils.clamp(cfg.topBias ?? d.topBias, 0.0, 1.0),
    weatheringBreakup: THREE.MathUtils.clamp(cfg.weatheringBreakup ?? d.weatheringBreakup, 0.0, 1.0),
    lichenDust: THREE.MathUtils.clamp(cfg.lichenDust ?? d.lichenDust, 0.0, 1.0),
    moisture: THREE.MathUtils.clamp(cfg.moisture ?? d.moisture ?? 0.68, 0.0, 1.0),
    shade: THREE.MathUtils.clamp(cfg.shade ?? d.shade ?? 0.54, 0.0, 1.0),
    growth: THREE.MathUtils.clamp(cfg.growth ?? d.growth ?? 0.68, 0.0, 1.0),
    wear: THREE.MathUtils.clamp(cfg.wear ?? d.wear ?? 0.0, 0.0, 1.0),
    mixedColony: Boolean(cfg.mixedColony),
    previewMode: validPreview,
  };
}

// -----------------------------------------------------------------------------
// Deterministic 3D Noise Utilities (seamless, fast, zero GC)
// -----------------------------------------------------------------------------

function hash3(xi: number, yi: number, zi: number, seed: number): number {
  let h =
    (seed | 0) ^
    Math.imul(xi, 374761393) ^
    Math.imul(yi, 668265263) ^
    Math.imul(zi, 2147483647);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function smoothNoise3D(x: number, y: number, z: number, seed: number): number {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const zi = Math.floor(z);
  const xf = x - xi;
  const yf = y - yi;
  const zf = z - zi;
  const u = xf * xf * (3 - 2 * xf);
  const v = yf * yf * (3 - 2 * yf);
  const w = zf * zf * (3 - 2 * zf);

  const n000 = hash3(xi, yi, zi, seed);
  const n100 = hash3(xi + 1, yi, zi, seed);
  const n010 = hash3(xi, yi + 1, zi, seed);
  const n110 = hash3(xi + 1, yi + 1, zi, seed);
  const n001 = hash3(xi, yi, zi + 1, seed);
  const n101 = hash3(xi + 1, yi, zi + 1, seed);
  const n011 = hash3(xi, yi + 1, zi + 1, seed);
  const n111 = hash3(xi + 1, yi + 1, zi + 1, seed);

  const x00 = n000 + (n100 - n000) * u;
  const x10 = n010 + (n110 - n010) * u;
  const x01 = n001 + (n101 - n001) * u;
  const x11 = n011 + (n111 - n011) * u;

  const y0 = x00 + (x10 - x00) * v;
  const y1 = x01 + (x11 - x01) * v;
  return y0 + (y1 - y0) * w;
}

function fbm3D(x: number, y: number, z: number, seed: number): number {
  return (
    smoothNoise3D(x, y, z, seed) * 0.56 +
    smoothNoise3D(x * 2.13, y * 2.13, z * 2.13, seed + 19) * 0.29 +
    smoothNoise3D(x * 4.47, y * 4.47, z * 4.47, seed + 47) * 0.15
  );
}

function makePrng(seed: number): () => number {
  let s = seed >>> 0 || 1;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// -----------------------------------------------------------------------------
// Procedural Seamless PBR Moss & Lichen Texture Generator (Cached)
// -----------------------------------------------------------------------------

export interface MossTextureBundle {
  detailMap: THREE.CanvasTexture;
  maskMap: THREE.CanvasTexture;
  normalMap: THREE.CanvasTexture;
}

const _textureCache = new Map<MossLichenType, MossTextureBundle>();
const _materialCache = new Map<string, MeshStandardNodeMaterial>();

function drawWrapped(
  size: number,
  cx: number,
  cy: number,
  r: number,
  fn: (wx: number, wy: number) => void
): void {
  const xs = cx - r < 0 ? [0, size] : cx + r > size ? [0, -size] : [0];
  const ys = cy - r < 0 ? [0, size] : cy + r > size ? [0, -size] : [0];
  for (const dx of xs) {
    for (const dy of ys) {
      fn(cx + dx, cy + dy);
    }
  }
}

function deriveNormalFromHeight(
  heightData: Float32Array,
  w: number,
  h: number,
  strength: number
): THREE.CanvasTexture {
  const normCanvas = document.createElement('canvas');
  normCanvas.width = w;
  normCanvas.height = h;
  const nCtx = normCanvas.getContext('2d')!;
  const out = nCtx.createImageData(w, h);
  const nd = out.data;

  const sample = (x: number, y: number) => {
    const wx = ((x % w) + w) % w;
    const wy = ((y % h) + h) % h;
    return heightData[wy * w + wx];
  };

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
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
      const nx = -dx;
      const ny = dy;
      const nz = 1.0;
      const inv = 1 / Math.hypot(nx, ny, nz);

      const idx = (y * w + x) * 4;
      nd[idx] = Math.round((nx * inv * 0.5 + 0.5) * 255);
      nd[idx + 1] = Math.round((ny * inv * 0.5 + 0.5) * 255);
      nd[idx + 2] = Math.round((nz * inv * 0.5 + 0.5) * 255);
      nd[idx + 3] = 255;
    }
  }
  nCtx.putImageData(out, 0, 0);

  const tex = new THREE.CanvasTexture(normCanvas);
  tex.colorSpace = THREE.NoColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates crisp 512x512 seamless bryophyte micro-velvet & lichen textures.
 * Zero blurry radial circles: packed with thousands of fine fibrous shoots, dark micro-crevice AO,
 * lacy feathered edge masks, and subtle high-frequency velvet normal grain.
 */
export function getMossTextureBundle(type: MossLichenType): MossTextureBundle {
  const existing = _textureCache.get(type);
  if (existing) return existing;

  const size = 512;
  const seedBase =
    type === 'velvetCushion'
      ? 1011
      : type === 'creepingCarpet'
      ? 2027
      : type === 'starMoss'
      ? 2689
      : type === 'woodlandSheet'
      ? 3049
      : type === 'crustoseLichen'
      ? 4093
      : type === 'goldenLichen'
      ? 4657
      : type === 'reindeerLichen'
      ? 4931
      : type === 'folioseLichen'
      ? 5119
      : 6173;
  const rand = makePrng(seedBase);

  const detailCanvas = document.createElement('canvas');
  detailCanvas.width = size;
  detailCanvas.height = size;
  const dCtx = detailCanvas.getContext('2d')!;

  const maskCanvas = document.createElement('canvas');
  maskCanvas.width = size;
  maskCanvas.height = size;
  const mCtx = maskCanvas.getContext('2d')!;

  // Rich mid-dark velvety base so crevices read deep and plush rather than washed out
  const isLichen = type.includes('Lichen');
  dCtx.fillStyle = isLichen ? '#9CA196' : '#58664B';
  dCtx.fillRect(0, 0, size, size);
  mCtx.fillStyle = '#080808';
  mCtx.fillRect(0, 0, size, size);

  if (type === 'velvetCushion' || type === 'woodlandSheet') {
    const isSheet = type === 'woodlandSheet';
    // Layer 1: Organic mottled colony density envelope for soft feathered breakup (never crisp circles)
    for (let i = 0; i < (isSheet ? 160 : 190); i++) {
      const cx = rand() * size;
      const cy = rand() * size;
      const r = isSheet ? 16 + rand() * 34 : 12 + rand() * 26;
      const a0 = 0.28 + rand() * 0.36;
      drawWrapped(size, cx, cy, r, (wx, wy) => {
        const mg = mCtx.createRadialGradient(wx, wy, 0, wx, wy, r);
        mg.addColorStop(0, `rgba(255,255,255,${a0.toFixed(2)})`);
        mg.addColorStop(0.55, `rgba(215,215,215,${(a0 * 0.52).toFixed(2)})`);
        mg.addColorStop(1, 'rgba(0,0,0,0)');
        mCtx.fillStyle = mg;
        mCtx.beginPath();
        mCtx.arc(wx, wy, r, 0, Math.PI * 2);
        mCtx.fill();

        const shade = Math.round((isSheet ? 95 : 88) + rand() * 68);
        const dg = dCtx.createRadialGradient(wx, wy, 0, wx, wy, r);
        dg.addColorStop(0, `rgba(${shade + 12},${shade + 16},${shade},0.34)`);
        dg.addColorStop(0.7, `rgba(${Math.max(30, shade - 22)},${Math.max(32, shade - 18)},${Math.max(24, shade - 26)},0.22)`);
        dg.addColorStop(1, 'rgba(40,48,32,0)');
        dCtx.fillStyle = dg;
        dCtx.beginPath();
        dCtx.arc(wx, wy, r, 0, Math.PI * 2);
        dCtx.fill();
      });
    }

    // Layer 2: Thousands of dark crevice shadows (micro-AO between moss shoots)
    for (let i = 0; i < 6500; i++) {
      const x = rand() * size;
      const y = rand() * size;
      const ang = rand() * Math.PI * 2;
      const len = 1.6 + rand() * 3.8;
      dCtx.strokeStyle = `rgba(38,44,30,${(0.32 + rand() * 0.34).toFixed(2)})`;
      dCtx.lineWidth = 0.8 + rand() * 0.9;
      dCtx.beginPath();
      dCtx.moveTo(x, y);
      dCtx.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len);
      dCtx.stroke();
    }

    // Layer 3: Dense crisp bryophyte micro-tufts & radiating tiny leafy shoots
    const shootCount = isSheet ? 14000 : 16500;
    for (let i = 0; i < shootCount; i++) {
      const x = rand() * size;
      const y = rand() * size;
      const ang = rand() * Math.PI * 2;
      const len = (isSheet ? 2.6 : 2.0) + rand() * (isSheet ? 5.8 : 4.6);
      const ex = x + Math.cos(ang) * len;
      const ey = y + Math.sin(ang) * len;
      const lum = Math.round(118 + Math.pow(rand(), 0.72) * 134);
      const warmShift = isSheet ? Math.round(rand() * 24) : Math.round(rand() * 14);
      dCtx.strokeStyle = `rgba(${Math.min(255, lum + warmShift)},${Math.min(255, lum + 18)},${Math.max(45, lum - 28)},${(0.55 + rand() * 0.38).toFixed(2)})`;
      dCtx.lineWidth = 0.7 + rand() * 0.95;
      dCtx.lineCap = 'round';
      dCtx.beginPath();
      dCtx.moveTo(x, y);
      dCtx.lineTo(ex, ey);
      dCtx.stroke();

      // Tiny bright velvet tip sparkle
      if (rand() < 0.35) {
        dCtx.fillStyle = `rgba(${Math.min(255, lum + 28 + warmShift)},${Math.min(255, lum + 34)},${Math.max(60, lum - 12)},0.75)`;
        dCtx.beginPath();
        dCtx.arc(ex, ey, 0.55 + rand() * 0.7, 0, Math.PI * 2);
        dCtx.fill();
      }
      if (i % 4 === 0) {
        mCtx.strokeStyle = `rgba(255,255,255,${(0.35 + rand() * 0.45).toFixed(2)})`;
        mCtx.lineWidth = 1.2 + rand() * 1.1;
        mCtx.beginPath();
        mCtx.moveTo(x, y);
        mCtx.lineTo(ex, ey);
        mCtx.stroke();
      }
    }
  } else if (type === 'creepingCarpet') {
    // Feathery branching pinnate moss fronds creeping over stone/bark
    for (let i = 0; i < 420; i++) {
      let x = rand() * size;
      let y = rand() * size;
      let angle = rand() * Math.PI * 2;
      const steps = 8 + Math.floor(rand() * 10);
      for (let s = 0; s < steps; s++) {
        angle += (rand() - 0.5) * 0.95;
        const stepLen = 3.2 + rand() * 4.8;
        const nx = x + Math.cos(angle) * stepLen;
        const ny = y + Math.sin(angle) * stepLen;
        const lum = Math.round(115 + (s / steps) * 85 + rand() * 48);
        drawWrapped(size, x, y, 8, (wx, wy) => {
          const dnx = wx + (nx - x);
          const dny = wy + (ny - y);
          // Dark contact crevice shadow under stem
          dCtx.strokeStyle = 'rgba(34,42,26,0.42)';
          dCtx.lineWidth = 2.1;
          dCtx.beginPath();
          dCtx.moveTo(wx + 0.8, wy + 0.8);
          dCtx.lineTo(dnx + 0.8, dny + 0.8);
          dCtx.stroke();

          // Stem
          dCtx.strokeStyle = `rgba(${Math.min(255, lum)},${Math.min(255, lum + 18)},${Math.max(40, lum - 26)},0.82)`;
          dCtx.lineWidth = 1.2;
          dCtx.lineCap = 'round';
          dCtx.beginPath();
          dCtx.moveTo(wx, wy);
          dCtx.lineTo(dnx, dny);
          dCtx.stroke();

          // Paired pinnate leaflets along both sides of the stem
          const pAng = angle + Math.PI * 0.5;
          const leafLen = 2.6 + rand() * 2.8;
          for (const side of [-1, 1]) {
            const la = pAng * side + angle * (1 - side) * 0.35 + (rand() - 0.5) * 0.25;
            const lx = wx + Math.cos(la) * leafLen;
            const ly = wy + Math.sin(la) * leafLen;
            dCtx.strokeStyle = `rgba(${Math.min(255, lum + 18)},${Math.min(255, lum + 28)},${Math.max(48, lum - 20)},0.78)`;
            dCtx.lineWidth = 1.05;
            dCtx.beginPath();
            dCtx.moveTo(wx, wy);
            dCtx.lineTo(lx, ly);
            dCtx.stroke();

            mCtx.strokeStyle = 'rgba(255,255,255,0.68)';
            mCtx.lineWidth = 1.5;
            mCtx.beginPath();
            mCtx.moveTo(wx, wy);
            mCtx.lineTo(lx, ly);
            mCtx.stroke();
          }
        });
        x = ((nx % size) + size) % size;
        y = ((ny % size) + size) % size;
      }
    }
    // Fine undergrowth needles filling crevices
    for (let i = 0; i < 6000; i++) {
      const x = rand() * size;
      const y = rand() * size;
      const ang = rand() * Math.PI * 2;
      const len = 1.8 + rand() * 3.8;
      const lum = Math.round(125 + rand() * 115);
      dCtx.strokeStyle = `rgba(${lum},${Math.min(255, lum + 16)},${Math.max(45, lum - 22)},0.58)`;
      dCtx.lineWidth = 0.75;
      dCtx.beginPath();
      dCtx.moveTo(x, y);
      dCtx.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len);
      dCtx.stroke();
    }
  } else if (type === 'starMoss') {
    // Dense Polytrichum star rosettes packed seamlessly over dark velvet shadow
    for (let i = 0; i < 4200; i++) {
      const x = rand() * size;
      const y = rand() * size;
      const ang = rand() * Math.PI * 2;
      const len = 1.5 + rand() * 3.2;
      dCtx.strokeStyle = 'rgba(30,44,28,0.45)';
      dCtx.lineWidth = 1.0;
      dCtx.beginPath();
      dCtx.moveTo(x, y);
      dCtx.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len);
      dCtx.stroke();
    }
    for (let i = 0; i < 950; i++) {
      const cx = rand() * size;
      const cy = rand() * size;
      const r = 4.2 + rand() * 7.8;
      const rays = 6 + Math.floor(rand() * 4);
      const rot = rand() * Math.PI * 2;
      drawWrapped(size, cx, cy, r * 1.25, (wx, wy) => {
        const mg = mCtx.createRadialGradient(wx, wy, 0.5, wx, wy, r * 1.08);
        mg.addColorStop(0, 'rgba(255,255,255,0.88)');
        mg.addColorStop(0.65, 'rgba(210,210,210,0.48)');
        mg.addColorStop(1, 'rgba(0,0,0,0)');
        mCtx.fillStyle = mg;
        mCtx.beginPath();
        mCtx.arc(wx, wy, r * 1.08, 0, Math.PI * 2);
        mCtx.fill();

        const baseLum = Math.round(108 + rand() * 98);
        // Dark rosette pocket behind star
        dCtx.fillStyle = 'rgba(32,46,28,0.52)';
        dCtx.beginPath();
        dCtx.arc(wx, wy, r * 0.55, 0, Math.PI * 2);
        dCtx.fill();
        for (let k = 0; k < rays; k++) {
          const a = rot + (k / rays) * Math.PI * 2 + (rand() - 0.5) * 0.2;
          const lr = r * (0.82 + rand() * 0.34);
          const tipX = wx + Math.cos(a) * lr;
          const tipY = wy + Math.sin(a) * lr;
          dCtx.strokeStyle = `rgba(${Math.min(255, baseLum + 20)},${Math.min(255, baseLum + 38)},${Math.max(40, baseLum - 22)},0.88)`;
          dCtx.lineWidth = 1.0 + rand() * 0.85;
          dCtx.lineCap = 'round';
          dCtx.beginPath();
          dCtx.moveTo(wx, wy);
          dCtx.lineTo(tipX, tipY);
          dCtx.stroke();
        }
        dCtx.fillStyle = `rgba(${Math.min(255, baseLum + 55)},${Math.min(255, baseLum + 70)},${Math.max(60, baseLum + 8)},0.92)`;
        dCtx.beginPath();
        dCtx.arc(wx, wy, 1.1 + rand() * 0.9, 0, Math.PI * 2);
        dCtx.fill();
      });
    }
  } else if (type === 'reindeerLichen') {
    // Cladonia Reindeer Lichen: dense coral-like forked fruticose branches with frosted pale tips
    dCtx.fillStyle = '#5F695D';
    dCtx.fillRect(0, 0, size, size);
    for (let i = 0; i < 620; i++) {
      const cx = rand() * size;
      const cy = rand() * size;
      const baseR = 7 + rand() * 14;
      drawWrapped(size, cx, cy, baseR * 1.4, (wx, wy) => {
        const mg = mCtx.createRadialGradient(wx, wy, 0.5, wx, wy, baseR * 1.1);
        mg.addColorStop(0, 'rgba(255,255,255,0.82)');
        mg.addColorStop(0.68, 'rgba(190,190,190,0.42)');
        mg.addColorStop(1, 'rgba(0,0,0,0)');
        mCtx.fillStyle = mg;
        mCtx.beginPath();
        mCtx.arc(wx, wy, baseR * 1.1, 0, Math.PI * 2);
        mCtx.fill();

        const forks = 4 + Math.floor(rand() * 3);
        for (let f = 0; f < forks; f++) {
          const a1 = (f / forks) * Math.PI * 2 + (rand() - 0.5) * 0.45;
          const mx = wx + Math.cos(a1) * baseR * 0.56;
          const my = wy + Math.sin(a1) * baseR * 0.56;
          // Under-shadow for crisp 3D depth
          dCtx.strokeStyle = 'rgba(42,48,42,0.52)';
          dCtx.lineWidth = 2.4;
          dCtx.lineCap = 'round';
          dCtx.beginPath();
          dCtx.moveTo(wx + 0.9, wy + 0.9);
          dCtx.lineTo(mx + 0.9, my + 0.9);
          dCtx.stroke();

          dCtx.strokeStyle = 'rgba(166,178,158,0.9)';
          dCtx.lineWidth = 1.65;
          dCtx.beginPath();
          dCtx.moveTo(wx, wy);
          dCtx.lineTo(mx, my);
          dCtx.stroke();

          for (const side of [-0.52, 0.52]) {
            const a2 = a1 + side + (rand() - 0.5) * 0.25;
            const ex = mx + Math.cos(a2) * baseR * 0.48;
            const ey = my + Math.sin(a2) * baseR * 0.48;
            dCtx.strokeStyle = 'rgba(218,226,210,0.92)';
            dCtx.lineWidth = 1.1;
            dCtx.beginPath();
            dCtx.moveTo(mx, my);
            dCtx.lineTo(ex, ey);
            dCtx.stroke();

            for (const s2 of [-0.45, 0.45]) {
              const a3 = a2 + s2;
              const tx = ex + Math.cos(a3) * baseR * 0.26;
              const ty = ey + Math.sin(a3) * baseR * 0.26;
              dCtx.strokeStyle = 'rgba(244,248,238,0.9)';
              dCtx.lineWidth = 0.72;
              dCtx.beginPath();
              dCtx.moveTo(ex, ey);
              dCtx.lineTo(tx, ty);
              dCtx.stroke();
            }
          }
        }
      });
    }
  } else if (type === 'goldenLichen') {
    // Rich golden-amber granular velvety crust with tiny fruiting apothecia cups
    dCtx.fillStyle = '#73571A';
    dCtx.fillRect(0, 0, size, size);
    for (let i = 0; i < 360; i++) {
      const cx = rand() * size;
      const cy = rand() * size;
      const r = 5 + rand() * 14;
      const lobes = 7 + Math.floor(rand() * 5);
      drawWrapped(size, cx, cy, r * 1.35, (wx, wy) => {
        mCtx.fillStyle = `rgba(255,255,255,${(0.42 + rand() * 0.46).toFixed(2)})`;
        mCtx.beginPath();
        dCtx.beginPath();
        for (let k = 0; k <= lobes * 2; k++) {
          const a = (k / (lobes * 2)) * Math.PI * 2;
          const rr = r * (k % 2 === 0 ? 0.9 + rand() * 0.28 : 0.56 + rand() * 0.18);
          const px = wx + Math.cos(a) * rr;
          const py = wy + Math.sin(a) * rr;
          if (k === 0) {
            mCtx.moveTo(px, py);
            dCtx.moveTo(px, py);
          } else {
            mCtx.lineTo(px, py);
            dCtx.lineTo(px, py);
          }
        }
        mCtx.closePath();
        dCtx.closePath();
        mCtx.fill();

        const lum = Math.round(165 + rand() * 78);
        dCtx.fillStyle = `rgba(${Math.min(255, lum + 24)},${Math.max(95, lum - 12)},${Math.max(30, lum - 110)},0.78)`;
        dCtx.fill();
      });
    }
    // Fine velvety golden micro-tufts & cups
    for (let i = 0; i < 9500; i++) {
      const x = rand() * size;
      const y = rand() * size;
      const r = 0.65 + rand() * 1.45;
      const bright = rand();
      dCtx.fillStyle =
        bright < 0.25
          ? 'rgba(110,76,18,0.62)'
          : bright < 0.72
          ? 'rgba(218,162,48,0.72)'
          : 'rgba(248,218,108,0.82)';
      dCtx.beginPath();
      dCtx.arc(x, y, r, 0, Math.PI * 2);
      dCtx.fill();
    }
  } else if (type === 'crustoseLichen') {
    dCtx.fillStyle = '#6B7266';
    dCtx.fillRect(0, 0, size, size);
    for (let i = 0; i < 340; i++) {
      const cx = rand() * size;
      const cy = rand() * size;
      const r = 4 + rand() * 14;
      const lobes = 6 + Math.floor(rand() * 5);
      drawWrapped(size, cx, cy, r * 1.35, (wx, wy) => {
        mCtx.fillStyle = `rgba(255,255,255,${(0.38 + rand() * 0.48).toFixed(2)})`;
        mCtx.beginPath();
        for (let k = 0; k <= lobes; k++) {
          const a = (k / lobes) * Math.PI * 2;
          const rr = r * (0.6 + rand() * 0.5);
          const px = wx + Math.cos(a) * rr;
          const py = wy + Math.sin(a) * rr;
          if (k === 0) mCtx.moveTo(px, py);
          else mCtx.lineTo(px, py);
        }
        mCtx.closePath();
        mCtx.fill();
        const lum = Math.round(145 + rand() * 92);
        dCtx.fillStyle = `rgba(${lum},${lum + 2},${Math.max(92, lum - 8)},0.64)`;
        dCtx.beginPath();
        dCtx.arc(wx, wy, r * 0.82, 0, Math.PI * 2);
        dCtx.fill();
      });
    }
    for (let i = 0; i < 7500; i++) {
      const x = rand() * size;
      const y = rand() * size;
      const r = 0.55 + rand() * 1.35;
      dCtx.fillStyle = rand() < 0.38 ? 'rgba(68,72,62,0.52)' : 'rgba(232,236,222,0.68)';
      dCtx.beginPath();
      dCtx.arc(x, y, r, 0, Math.PI * 2);
      dCtx.fill();
    }
  } else if (type === 'folioseLichen') {
    dCtx.fillStyle = '#536256';
    dCtx.fillRect(0, 0, size, size);
    for (let i = 0; i < 165; i++) {
      const cx = rand() * size;
      const cy = rand() * size;
      const outerR = 9 + rand() * 18;
      const lobes = 9 + Math.floor(rand() * 7);
      const rot = rand() * Math.PI * 2;
      drawWrapped(size, cx, cy, outerR * 1.35, (wx, wy) => {
        mCtx.beginPath();
        dCtx.beginPath();
        for (let k = 0; k <= lobes * 2; k++) {
          const a = rot + (k / (lobes * 2)) * Math.PI * 2;
          const wave = k % 2 === 0 ? 1.0 + rand() * 0.22 : 0.62 + rand() * 0.16;
          const rr = outerR * wave;
          const px = wx + Math.cos(a) * rr;
          const py = wy + Math.sin(a) * rr;
          if (k === 0) {
            mCtx.moveTo(px, py);
            dCtx.moveTo(px, py);
          } else {
            mCtx.lineTo(px, py);
            dCtx.lineTo(px, py);
          }
        }
        mCtx.closePath();
        dCtx.closePath();
        mCtx.fillStyle = 'rgba(255,255,255,0.86)';
        mCtx.fill();

        const dg = dCtx.createRadialGradient(wx, wy, outerR * 0.1, wx, wy, outerR * 1.12);
        dg.addColorStop(0, 'rgba(98,112,96,0.74)');
        dg.addColorStop(0.65, 'rgba(164,182,158,0.8)');
        dg.addColorStop(0.95, 'rgba(232,238,222,0.9)');
        dg.addColorStop(1, 'rgba(210,220,202,0.2)');
        dCtx.fillStyle = dg;
        dCtx.fill();
      });
    }
    for (let i = 0; i < 4500; i++) {
      const x = rand() * size;
      const y = rand() * size;
      dCtx.fillStyle = rand() < 0.45 ? 'rgba(65,78,66,0.45)' : 'rgba(236,242,228,0.58)';
      dCtx.beginPath();
      dCtx.arc(x, y, 0.55 + rand() * 1.25, 0, Math.PI * 2);
      dCtx.fill();
    }
  } else {
    // paleSageLichen: lacy alpine sage filaments & fine powdery flecks
    dCtx.fillStyle = '#606B5E';
    dCtx.fillRect(0, 0, size, size);
    for (let i = 0; i < 320; i++) {
      const cx = rand() * size;
      const cy = rand() * size;
      const r = 6 + rand() * 16;
      drawWrapped(size, cx, cy, r, (wx, wy) => {
        const mg = mCtx.createRadialGradient(wx, wy, 0, wx, wy, r);
        mg.addColorStop(0, `rgba(255,255,255,${(0.32 + rand() * 0.42).toFixed(2)})`);
        mg.addColorStop(0.65, 'rgba(185,185,185,0.26)');
        mg.addColorStop(1, 'rgba(0,0,0,0)');
        mCtx.fillStyle = mg;
        mCtx.beginPath();
        mCtx.arc(wx, wy, r, 0, Math.PI * 2);
        mCtx.fill();
      });
    }
    for (let i = 0; i < 8500; i++) {
      const x = rand() * size;
      const y = rand() * size;
      const ang = rand() * Math.PI * 2;
      const len = 1.2 + rand() * 3.4;
      dCtx.strokeStyle =
        rand() < 0.55 ? 'rgba(232,238,224,0.68)' : 'rgba(128,142,126,0.58)';
      dCtx.lineWidth = 0.7 + rand() * 0.7;
      dCtx.beginPath();
      dCtx.moveTo(x, y);
      dCtx.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len);
      dCtx.stroke();
    }
  }

  // Derive subtle high-frequency velvety micro-normal map ONLY from fine detail luminance
  // (NEVER from big smooth radial mask circles, which created the glossy lily-pad rings!)
  const dData = dCtx.getImageData(0, 0, size, size).data;
  const height = new Float32Array(size * size);
  for (let p = 0; p < size * size; p++) {
    const i = p * 4;
    height[p] = (dData[i] * 0.299 + dData[i + 1] * 0.587 + dData[i + 2] * 0.114) / 255;
  }

  // Gentle micro-fiber relief so velvet moss never catches plastic specular highlights
  const normalStrength = isLichen ? 1.35 : 1.75;
  const normalMap = deriveNormalFromHeight(height, size, size, normalStrength);

  const detailMap = new THREE.CanvasTexture(detailCanvas);
  detailMap.colorSpace = THREE.SRGBColorSpace;
  detailMap.wrapS = THREE.RepeatWrapping;
  detailMap.wrapT = THREE.RepeatWrapping;
  detailMap.generateMipmaps = true;
  detailMap.minFilter = THREE.LinearMipmapLinearFilter;
  detailMap.magFilter = THREE.LinearFilter;
  detailMap.anisotropy = 8;
  detailMap.needsUpdate = true;

  const maskMap = new THREE.CanvasTexture(maskCanvas);
  maskMap.colorSpace = THREE.NoColorSpace;
  maskMap.wrapS = THREE.RepeatWrapping;
  maskMap.wrapT = THREE.RepeatWrapping;
  maskMap.generateMipmaps = true;
  maskMap.minFilter = THREE.LinearMipmapLinearFilter;
  maskMap.magFilter = THREE.LinearFilter;
  maskMap.anisotropy = 8;
  maskMap.needsUpdate = true;

  const bundle: MossTextureBundle = { detailMap, maskMap, normalMap };
  _textureCache.set(type, bundle);
  return bundle;
}

function getMossMaterial(
  type: MossLichenType,
  bumpStrength: number,
  breakup: number,
  moisture = 0.68
): MeshStandardNodeMaterial {
  const bumpQ = Math.round(THREE.MathUtils.clamp(bumpStrength, 0, 1.8) * 10) / 10;
  const brkQ = Math.round(THREE.MathUtils.clamp(breakup, 0, 1) * 10) / 10;
  const moistQ = Math.round(THREE.MathUtils.clamp(moisture, 0, 1) * 10) / 10;
  const key = `${type}|b${bumpQ}|k${brkQ}|m${moistQ}`;
  const cached = _materialCache.get(key);
  if (cached) return cached;

  const bundle = getMossTextureBundle(type);
  const isLichen = type.includes('Lichen');

  // Authentic bryophyte/lichen roughness: ultra-matte velvety fuzz (NEVER glossy plastic!)
  const surfaceRoughness = isLichen
    ? THREE.MathUtils.clamp(0.99 - moistQ * 0.04, 0.93, 0.99)
    : THREE.MathUtils.clamp(0.98 - moistQ * 0.08, 0.89, 0.98);

  const mat = new MeshStandardNodeMaterial({
    color: '#ffffff',
    map: bundle.detailMap,
    normalMap: bundle.normalMap,
    normalScale: new THREE.Vector2(bumpQ * (isLichen ? 0.34 : 0.42), bumpQ * (isLichen ? 0.34 : 0.42)),
    roughness: surfaceRoughness,
    metalness: 0.0,
    envMapIntensity: isLichen ? 0.05 : 0.06 + moistQ * 0.04,
    vertexColors: true,
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
    side: THREE.FrontSide,
  });

  // WebGPU/TSL organic lacy edge dissolve + direct detailMap sampling + live Habitat Field View!
  const vWeight = attribute('aMossWeight', 'float');
  const vMoisture = attribute('aMossMoisture', 'float');
  const vColor = attribute('color', 'vec3');
  const texDetail = texture(bundle.detailMap, uv()).rgb;
  const texMask = texture(bundle.maskMap, uv()).r;
  const threshold = float(0.14 + brkQ * 0.38);
  const combined = vWeight.mul(mix(float(1.0), texMask.mul(1.35).add(0.10), float(0.45 + brkQ * 0.55)));
  const alpha = smoothstep(threshold, threshold.add(float(0.30)), combined);
  const finalAlpha = clamp(alpha.mul(materialOpacity), float(0.0), float(0.97));

  // Sample detailMap directly (fixes the old bug where colorNode dropped material.map completely!)
  // Subtle micro-contrast preserves deep bryophyte crevice shadow and velvety warm tips.
  const detailBoost = mix(vec3(0.42), texDetail.mul(1.42), float(0.92));
  const softFuzz = pow(clamp(float(1.0).sub(abs(normalView.z)), float(0.0), float(1.0)), float(4.2));
  const fuzzTint = isLichen ? vec3(0.86, 0.88, 0.82) : vec3(0.58, 0.72, 0.36);
  const realisticRgb = vColor
    .mul(detailBoost)
    .mul(materialColor.rgb)
    .add(fuzzTint.mul(softFuzz.mul(float(isLichen ? 0.025 : 0.045))));

  // Live diagnostic field maps (Coverage: deep blue -> emerald -> warm amber; Moisture: terracotta dry -> cyan-emerald wet)
  const covCol = mix(
    mix(vec3(0.12, 0.24, 0.48), vec3(0.22, 0.76, 0.42), smoothstep(float(0.05), float(0.55), vWeight)),
    vec3(0.98, 0.82, 0.24),
    smoothstep(float(0.55), float(0.98), vWeight)
  );
  const moistCol = mix(
    mix(vec3(0.84, 0.46, 0.20), vec3(0.44, 0.78, 0.42), smoothstep(float(0.1), float(0.55), vMoisture)),
    vec3(0.12, 0.68, 0.92),
    smoothstep(float(0.55), float(0.95), vMoisture)
  );
  const modeIsCov = uMossPreviewMode.greaterThan(0.5).and(uMossPreviewMode.lessThan(1.5));
  const modeIsMoist = uMossPreviewMode.greaterThan(1.5);
  const displayRgb = select(modeIsMoist, moistCol, select(modeIsCov, covCol, realisticRgb));

  mat.colorNode = vec4(displayRgb, finalAlpha);
  mat.opacityNode = finalAlpha;
  mat.userData.isMossLichenFilm = true;
  mat.userData.noVertexPaint = true;
  mat.needsUpdate = true;

  _materialCache.set(key, mat);
  return mat;
}

// -----------------------------------------------------------------------------
// Conformal Surface Triangle Extraction (Meshes + InstancedMesh + BatchedMesh)
// -----------------------------------------------------------------------------

interface TuftInstance {
  px: number;
  py: number;
  pz: number;
  nx: number;
  ny: number;
  nz: number;
  r: number;
  g: number;
  b: number;
  scale: number;
  yaw: number;
}

interface BucketAccumulator {
  type: MossLichenType;
  bumpStrength: number;
  breakup: number;
  moisture: number;
  positions: number[];
  normals: number[];
  uvs: number[];
  colors: number[];
  weights: number[];
  moistures: number[];
  tufts: TuftInstance[];
  triCount: number;
}

const _tmpBox = new THREE.Box3();
const _tmpSphere = new THREE.Sphere();
const _strokeBox = new THREE.Box3();
const _strokeCenter = new THREE.Vector3();
const _matWorld = new THREE.Matrix4();
const _instMat = new THREE.Matrix4();
const _normMat = new THREE.Matrix3();
const _vA = new THREE.Vector3();
const _vB = new THREE.Vector3();
const _vC = new THREE.Vector3();
const _nA = new THREE.Vector3();
const _nB = new THREE.Vector3();
const _nC = new THREE.Vector3();
const _edge1 = new THREE.Vector3();
const _edge2 = new THREE.Vector3();
const _faceN = new THREE.Vector3();
const _cPrimary = new THREE.Color();
const _cSecondary = new THREE.Color();
const _cAccent = new THREE.Color();
const _cLichen = new THREE.Color('#D5DAC5');
const _cOut = new THREE.Color();
const _hslTmp = { h: 0, s: 0, l: 0 };

const MAX_TRIS_PER_BUCKET = 26000;
const MAX_TUFTS_PER_BUCKET = 2600;

// -----------------------------------------------------------------------------
// Procedural 3D Bryophyte & Lichen Micro-Tuft Geometries (Cached, GPU-Instanced)
// -----------------------------------------------------------------------------

interface TuftGeoBuf {
  pos: number[];
  norm: number[];
  col: number[];
}

function createTuftBuf(): TuftGeoBuf {
  return { pos: [], norm: [], col: [] };
}

function pushTuftTri(
  b: TuftGeoBuf,
  a: THREE.Vector3,
  bb: THREE.Vector3,
  c: THREE.Vector3,
  ca: number,
  cb: number,
  cc: number,
  tint?: [number, number, number]
): void {
  _edge1.subVectors(bb, a);
  _edge2.subVectors(c, a);
  _faceN.crossVectors(_edge1, _edge2);
  const len = _faceN.length();
  if (len > 1e-6) _faceN.divideScalar(len);
  else _faceN.set(0, 1, 0);
  const tr = tint ? tint[0] : 1;
  const tg = tint ? tint[1] : 1;
  const tb = tint ? tint[2] : 1;
  b.pos.push(a.x, a.y, a.z, bb.x, bb.y, bb.z, c.x, c.y, c.z);
  b.norm.push(_faceN.x, _faceN.y, _faceN.z, _faceN.x, _faceN.y, _faceN.z, _faceN.x, _faceN.y, _faceN.z);
  b.col.push(ca * tr, ca * tg, ca * tb, cb * tr, cb * tg, cb * tb, cc * tr, cc * tg, cc * tb);
}

function finalizeTuftBuf(b: TuftGeoBuf): THREE.BufferGeometry {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(b.pos, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(b.norm, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(b.col, 3));
  geo.computeBoundingSphere();
  return geo;
}

/** Pointed curved bryophyte shoot blade rooted at origin */
function addMicroBlade(
  b: TuftGeoBuf,
  ox: number,
  oy: number,
  oz: number,
  az: number,
  tilt: number,
  len: number,
  width: number,
  baseShade: number,
  tipShade: number,
  tint?: [number, number, number]
): void {
  const dx = Math.cos(az);
  const dz = Math.sin(az);
  const sx = -dz * (width * 0.5);
  const sz = dx * (width * 0.5);
  const reach = Math.sin(tilt) * len;
  const h = Math.cos(tilt) * len;
  const midX = ox + dx * reach * 0.52;
  const midY = oy + h * 0.58;
  const midZ = oz + dz * reach * 0.52;
  const tipX = ox + dx * reach * 1.12;
  const tipY = oy + h * 0.92;
  const tipZ = oz + dz * reach * 1.12;

  const pBL = new THREE.Vector3(ox - sx, oy, oz - sz);
  const pBR = new THREE.Vector3(ox + sx, oy, oz + sz);
  const pML = new THREE.Vector3(midX - sx * 0.68, midY, midZ - sz * 0.68);
  const pMR = new THREE.Vector3(midX + sx * 0.68, midY, midZ + sz * 0.68);
  const pT = new THREE.Vector3(tipX, tipY, tipZ);

  const midShade = (baseShade + tipShade) * 0.54;
  pushTuftTri(b, pBL, pBR, pMR, baseShade, baseShade, midShade, tint);
  pushTuftTri(b, pBL, pMR, pML, baseShade, midShade, midShade, tint);
  pushTuftTri(b, pML, pMR, pT, midShade, midShade, tipShade, tint);
}

/** Dichotomous tapered twig segment for 3D Reindeer Lichen antlers */
function addAntlerBranch(
  b: TuftGeoBuf,
  start: THREE.Vector3,
  dir: THREE.Vector3,
  len: number,
  r0: number,
  r1: number,
  depth: number,
  rng: () => number,
  baseShade: number,
  tipShade: number
): void {
  const end = start.clone().addScaledVector(dir, len);
  const ref = Math.abs(dir.y) > 0.9 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0);
  const sideA = new THREE.Vector3().crossVectors(dir, ref).normalize();
  const sideB = new THREE.Vector3().crossVectors(dir, sideA).normalize();

  const c0 = baseShade;
  const c1 = THREE.MathUtils.lerp(baseShade, tipShade, depth === 0 ? 0.55 : 0.9);
  for (let k = 0; k < 3; k++) {
    const a0 = (k / 3) * Math.PI * 2;
    const a1 = ((k + 1) / 3) * Math.PI * 2;
    const p00 = start.clone().addScaledVector(sideA, Math.cos(a0) * r0).addScaledVector(sideB, Math.sin(a0) * r0);
    const p10 = start.clone().addScaledVector(sideA, Math.cos(a1) * r0).addScaledVector(sideB, Math.sin(a1) * r0);
    const p01 = end.clone().addScaledVector(sideA, Math.cos(a0) * r1).addScaledVector(sideB, Math.sin(a0) * r1);
    const p11 = end.clone().addScaledVector(sideA, Math.cos(a1) * r1).addScaledVector(sideB, Math.sin(a1) * r1);
    pushTuftTri(b, p00, p10, p11, c0, c0, c1);
    pushTuftTri(b, p00, p11, p01, c0, c1, c1);
  }

  if (depth <= 0) return;
  const forks = 2 + (rng() < 0.35 ? 1 : 0);
  for (let f = 0; f < forks; f++) {
    const spread = 0.42 + rng() * 0.38;
    const phi = (f / forks) * Math.PI * 2 + rng() * 1.4;
    const nextDir = dir
      .clone()
      .addScaledVector(sideA, Math.cos(phi) * spread)
      .addScaledVector(sideB, Math.sin(phi) * spread);
    nextDir.y = Math.max(0.18, nextDir.y + 0.14);
    nextDir.normalize();
    addAntlerBranch(
      b,
      end,
      nextDir,
      len * (0.64 + rng() * 0.16),
      r1 * 0.95,
      r1 * 0.52,
      depth - 1,
      rng,
      c1,
      tipShade
    );
  }
}

const _tuftGeoCache = new Map<MossLichenType, THREE.BufferGeometry>();
const _tuftMatCache = new Map<MossLichenType, MeshStandardNodeMaterial>();

function getMossTuftGeometry(type: MossLichenType): THREE.BufferGeometry {
  const existing = _tuftGeoCache.get(type);
  if (existing) return existing;

  const b = createTuftBuf();
  const rng = makePrng(type.length * 7919 + type.charCodeAt(0) * 131);

  if (type === 'reindeerLichen') {
    // True 3D coral-like branching fruticose antlers (matches WeedsJS reference!)
    const stems = 4;
    for (let s = 0; s < stems; s++) {
      const ang = (s / stems) * Math.PI * 2 + rng() * 0.6;
      const rad = 0.015 + rng() * 0.025;
      const start = new THREE.Vector3(Math.cos(ang) * rad, -0.004, Math.sin(ang) * rad);
      const dir = new THREE.Vector3(Math.cos(ang) * 0.38, 0.9 + rng() * 0.2, Math.sin(ang) * 0.38).normalize();
      addAntlerBranch(b, start, dir, 0.055 + rng() * 0.022, 0.0075, 0.0048, 2, rng, 0.58, 1.18);
    }
  } else if (type === 'starMoss') {
    // Dense Polytrichum upright stems crowned with 6-pointed leafy star rosettes
    const rosettes = 4;
    for (let r = 0; r < rosettes; r++) {
      const ra = (r / rosettes) * Math.PI * 2 + rng() * 0.7;
      const rr = r === 0 ? 0 : 0.032 + rng() * 0.028;
      const ox = Math.cos(ra) * rr;
      const oz = Math.sin(ra) * rr;
      const stemH = 0.022 + rng() * 0.028;
      const rays = 6;
      const baseRot = rng() * Math.PI * 2;
      for (let k = 0; k < rays; k++) {
        const a = baseRot + (k / rays) * Math.PI * 2 + (rng() - 0.5) * 0.18;
        addMicroBlade(b, ox, -0.004, oz, a, 0.86 + rng() * 0.24, 0.048 + rng() * 0.022, 0.016, 0.45, 1.18);
      }
      // Upright inner crown bud shoots
      for (let k = 0; k < 3; k++) {
        const a = baseRot + (k / 3) * Math.PI * 2 + 0.4;
        addMicroBlade(b, ox, stemH * 0.3, oz, a, 0.32 + rng() * 0.18, 0.036 + rng() * 0.014, 0.013, 0.65, 1.24);
      }
    }
  } else if (type === 'creepingCarpet') {
    // Feathery fern-like pinnate creeping shoots hugging closely along the surface
    const fronds = 5;
    for (let f = 0; f < fronds; f++) {
      const az = (f / fronds) * Math.PI * 2 + (rng() - 0.5) * 0.55;
      const dirX = Math.cos(az);
      const dirZ = Math.sin(az);
      const sideX = -dirZ;
      const sideZ = dirX;
      const segs = 4;
      for (let s = 0; s < segs; s++) {
        const t = (s + 0.3) / segs;
        const dist = t * 0.095;
        const px = dirX * dist;
        const pz = dirZ * dist;
        const py = 0.004 + Math.sin(t * Math.PI) * 0.014;
        const pinnaLen = (1 - t * 0.42) * 0.034;
        for (const side of [-1, 1]) {
          const leafAz = az + side * 1.12;
          addMicroBlade(b, px + sideX * side * 0.002, py, pz + sideZ * side * 0.002, leafAz, 1.18 + rng() * 0.18, pinnaLen, 0.013, 0.55, 1.12);
        }
      }
      addMicroBlade(b, dirX * 0.085, 0.008, dirZ * 0.085, az, 1.12, 0.03, 0.012, 0.62, 1.18);
    }
  } else if (type.includes('Lichen')) {
    // Ruffled foliose/golden/crustose lichen flakes & tiny tufted granular cushions
    const isGolden = type === 'goldenLichen';
    const flakes = isGolden ? 10 : 7;
    for (let i = 0; i < flakes; i++) {
      const az = (i / flakes) * Math.PI * 2 + rng() * 0.55;
      const dist = rng() * (isGolden ? 0.048 : 0.056);
      const ox = Math.cos(az) * dist;
      const oz = Math.sin(az) * dist;
      const tilt = isGolden ? 0.65 + rng() * 0.48 : 1.05 + rng() * 0.32;
      const len = isGolden ? 0.028 + rng() * 0.018 : 0.038 + rng() * 0.024;
      const w = isGolden ? 0.022 + rng() * 0.014 : 0.028 + rng() * 0.016;
      const tint: [number, number, number] | undefined = isGolden ? [1.08, 0.94, 0.68] : undefined;
      addMicroBlade(b, ox, -0.002, oz, az, tilt, len, w, 0.58, 1.14, tint);
    }
  } else {
    // velvetCushion & woodlandSheet: plush dense micro-moss tuft (12 fanning pointed shoots!)
    const isSheet = type === 'woodlandSheet';
    const blades = 12;
    for (let i = 0; i < blades; i++) {
      const az = (i / blades) * Math.PI * 2 + (rng() - 0.5) * 0.45;
      const ring = i < 4 ? 0.01 : 0.024 + rng() * 0.03;
      const ox = Math.cos(az) * ring;
      const oz = Math.sin(az) * ring;
      const tilt = i < 4 ? 0.16 + rng() * 0.24 : 0.42 + rng() * 0.48;
      const len = (isSheet ? 0.048 : 0.038) + rng() * (isSheet ? 0.032 : 0.024);
      const w = (isSheet ? 0.017 : 0.014) + rng() * 0.008;
      const warmTint: [number, number, number] | undefined =
        isSheet && i % 3 === 0 ? [1.1, 1.05, 0.72] : undefined;
      addMicroBlade(b, ox, -0.004, oz, az, tilt, len, w, 0.42, 1.22, warmTint);
    }
  }

  const geo = finalizeTuftBuf(b);
  _tuftGeoCache.set(type, geo);
  return geo;
}

function getMossTuftMaterial(type: MossLichenType): MeshStandardNodeMaterial {
  const existing = _tuftMatCache.get(type);
  if (existing) return existing;

  const isLichen = type.includes('Lichen');
  const mat = new MeshStandardNodeMaterial({
    color: '#ffffff',
    vertexColors: true,
    roughness: isLichen ? 0.98 : 0.95,
    metalness: 0.0,
    envMapIntensity: isLichen ? 0.05 : 0.07,
    side: THREE.DoubleSide,
  });
  mat.userData.isMossLichenFilm = true;
  mat.userData.noVertexPaint = true;
  _tuftMatCache.set(type, mat);
  return mat;
}

function shouldSkipPaintObject(obj: THREE.Object3D): boolean {
  let cur: THREE.Object3D | null = obj;
  while (cur) {
    if (
      !cur.visible ||
      cur.userData?.isMossLichenFilm ||
      cur.userData?.isSurfaceVine ||
      cur.userData?.waterBodyId ||
      cur.userData?.isOceanWater ||
      cur.userData?.isWater ||
      cur.userData?.isGrass ||
      cur.userData?.isCaveXRayOverlay ||
      cur.userData?.isWinterDeciduousFoliage ||
      cur.userData?.paintPart === 'leaves' ||
      cur.name === 'StylizedGrassGroup' ||
      cur.name === 'VolumetricAtmosphere'
    ) {
      return true;
    }
    cur = cur.parent;
  }
  return false;
}

function collectCandidateMeshes(roots: THREE.Object3D[]): THREE.Mesh[] {
  const out: THREE.Mesh[] = [];
  for (const root of roots) {
    root.traverse((obj) => {
      if (!(obj instanceof THREE.Mesh) || !obj.visible) return;
      if (shouldSkipPaintObject(obj)) return;
      const mat = Array.isArray(obj.material) ? obj.material[0] : obj.material;
      if (mat && mat.transparent && mat.opacity < 0.45) return;
      out.push(obj);
    });
  }
  return out;
}

function computeTriplanarUV(px: number, py: number, pz: number, nx: number, ny: number, nz: number, scale: number): [number, number] {
  const ax = Math.abs(nx);
  const ay = Math.abs(ny);
  const az = Math.abs(nz);
  if (ay >= ax && ay >= az) {
    return [px * scale, pz * scale];
  }
  if (ax >= ay && ax >= az) {
    return [pz * scale, py * scale];
  }
  return [px * scale, py * scale];
}

function evalStrokeVertexWeight(
  px: number,
  py: number,
  pz: number,
  nx: number,
  ny: number,
  nz: number,
  stroke: MossLichenStroke
): number {
  const r = Math.max(0.18, stroke.radius);
  const rSq = r * r;
  const softness = THREE.MathUtils.clamp(stroke.softness, 0.15, 1.0);
  const innerCore = 1 - softness;
  let best = 0;

  for (let i = 0; i < stroke.points.length; i++) {
    const pt = stroke.points[i];
    const dx = px - pt[0];
    const dy = py - pt[1];
    const dz = pz - pt[2];
    const dSq = dx * dx + dy * dy + dz * dz;
    if (dSq >= rSq) continue;

    // Gentle back-face rejection relative to stroke normal so paint doesn't bleed through thin boulders/trunks
    const sn = stroke.normals[i];
    if (sn) {
      const dotN = nx * sn[0] + ny * sn[1] + nz * sn[2];
      if (dotN < -0.22) continue;
    }

    const normDist = Math.sqrt(dSq) / r;
    let falloff = 1.0;
    if (normDist > innerCore) {
      const t = (normDist - innerCore) / Math.max(0.001, softness);
      falloff = 1 - t * t * (3 - 2 * t);
    }
    if (falloff > best) best = falloff;
  }

  if (best <= 0.002) return 0;

  // Organic 3D clump breakup so edges never read like circular airbrush stamps
  const n = fbm3D(px * 2.15, py * 2.15, pz * 2.15, stroke.seed);
  const breakupAmt = THREE.MathUtils.clamp(stroke.weatheringBreakup, 0, 1);
  const organic = THREE.MathUtils.lerp(1.0, THREE.MathUtils.clamp((n - 0.12) * 1.45, 0.0, 1.15), breakupAmt * 0.85);

  // WeedsJS ecological habitat: Moisture + Shade + Colony Growth + Wear trail attenuation
  const moisture = THREE.MathUtils.clamp(stroke.moisture ?? 0.68, 0, 1);
  const shade = THREE.MathUtils.clamp(stroke.shade ?? 0.54, 0, 1);
  const growth = THREE.MathUtils.clamp(stroke.growth ?? 0.68, 0, 1);
  const wear = THREE.MathUtils.clamp(stroke.wear ?? 0, 0, 1);
  const isLichen = stroke.mossType.includes('Lichen');

  // Upward-facing / damp ledge bias (high shade lets moss creep further down shaded vertical faces!)
  const effectiveTopBias = THREE.MathUtils.clamp(stroke.topBias * (1.0 - shade * 0.45), 0, 1);
  const upFactor = THREE.MathUtils.clamp((ny + 0.35) / 1.15, 0.12, 1.0);
  const biasFactor = THREE.MathUtils.lerp(1.0, upFactor, effectiveTopBias);

  // Habitat vigor: moss loves moisture+shade; lichen thrives even in dry sunlit rock
  const habitatFactor = isLichen
    ? THREE.MathUtils.lerp(0.86, 1.12, 1.0 - moisture * 0.45 + (1 - shade) * 0.2)
    : THREE.MathUtils.lerp(0.55, 1.24, moisture * 0.62 + shade * 0.38);

  // Growth boosts outer fringe expansion smoothly
  const growthMult = THREE.MathUtils.lerp(0.62, 1.22, growth);

  // Wear carves natural organic bare-stone / pressed-trail clearings
  let wearKeep = 1.0;
  if (wear > 0.01) {
    const wearN = fbm3D(px * 1.35 + 37.1, py * 1.35, pz * 1.35 - 19.4, stroke.seed + 709);
    const wornPatch = THREE.MathUtils.clamp((wearN - (0.68 - wear * 0.52)) * 2.8, 0, 1);
    wearKeep = THREE.MathUtils.clamp(1.0 - wornPatch * wear * 1.05, 0.0, 1.0);
  }

  return THREE.MathUtils.clamp(
    best * organic * biasFactor * habitatFactor * growthMult * wearKeep * stroke.strength,
    0,
    1
  );
}

const _cDryOlive = new THREE.Color('#8A853E');
const _cWetEmerald = new THREE.Color('#1B5C28');
const _cGoldenCrust = new THREE.Color('#D4B14A');

function computeLocalMoisture(
  px: number,
  py: number,
  pz: number,
  ny: number,
  stroke: MossLichenStroke
): number {
  const baseM = THREE.MathUtils.clamp(stroke.moisture ?? 0.68, 0, 1);
  const shade = THREE.MathUtils.clamp(stroke.shade ?? 0.54, 0, 1);
  const micro = fbm3D(px * 1.4 - 5.2, py * 1.4, pz * 1.4 + 9.7, stroke.seed + 523);
  const crevice = THREE.MathUtils.clamp((1 - ny) * 0.25 + shade * 0.22 - 0.14, -0.18, 0.28);
  return THREE.MathUtils.clamp(baseM + (micro - 0.5) * 0.34 + crevice, 0, 1);
}

function writeVertexColor(
  px: number,
  py: number,
  pz: number,
  ny: number,
  localMoisture: number,
  stroke: MossLichenStroke,
  outArr: number[]
): void {
  const nColor = fbm3D(px * 1.7 + 11.3, py * 1.7, pz * 1.7 - 7.1, stroke.seed + 131);
  const nAccent = smoothNoise3D(px * 3.8, py * 3.8, pz * 3.8, stroke.seed + 271);
  const shade = THREE.MathUtils.clamp(stroke.shade ?? 0.54, 0, 1);
  const isLichen = stroke.mossType.includes('Lichen');

  // Blend 3-hue palette: primary (deep base) -> secondary (mid) -> accent (sunlit tip)
  const upSun = THREE.MathUtils.clamp(ny * 0.45 + 0.5 - shade * 0.22, 0, 1);
  const mixMid = THREE.MathUtils.clamp(nColor * 0.72 + upSun * 0.28, 0, 1);
  _cOut.copy(_cPrimary).lerp(_cSecondary, THREE.MathUtils.clamp(mixMid * 1.35, 0, 1));

  const accentMask = THREE.MathUtils.clamp((nAccent - 0.32) * 1.6 + upSun * 0.22 - 0.18, 0, 1);
  _cOut.lerp(_cAccent, accentMask * 0.75);

  // WeedsJS ecological moisture & shade tinting
  if (!isLichen) {
    if (localMoisture < 0.48) {
      const dryAmt = THREE.MathUtils.clamp((0.48 - localMoisture) / 0.48, 0, 1);
      _cOut.lerp(_cDryOlive, dryAmt * 0.48);
    } else if (localMoisture > 0.65) {
      const wetAmt = THREE.MathUtils.clamp((localMoisture - 0.65) / 0.35, 0, 1);
      _cOut.lerp(_cWetEmerald, wetAmt * 0.26);
    }
    if (shade > 0.55) {
      _cOut.multiplyScalar(1.0 - (shade - 0.55) * 0.26);
    }
  }

  // WeedsJS Mixed Colony mode: exposed/drier upper pockets naturally crust over with pale silver & golden lichen!
  if (stroke.mixedColony) {
    const colonyN = fbm3D(px * 2.6 + 19.4, py * 2.6, pz * 2.6 - 13.8, stroke.seed + 881);
    const exposedLichen = THREE.MathUtils.clamp(
      (1.0 - localMoisture) * 0.75 + upSun * 0.35 + (colonyN - 0.52) * 1.4 - 0.24,
      0,
      1
    );
    if (exposedLichen > 0.05) {
      const isGoldPatch = nAccent > 0.64;
      _cOut.lerp(isGoldPatch ? _cGoldenCrust : _cLichen, exposedLichen * 0.78);
    }
  }

  // Optional lichen dust speckle glaze on moss types
  if (stroke.lichenDust > 0.02) {
    const lichenN = smoothNoise3D(px * 5.2, py * 5.2, pz * 5.2, stroke.seed + 419);
    const lMask = THREE.MathUtils.clamp((lichenN - 0.62) * 3.1, 0, 1) * stroke.lichenDust;
    if (lMask > 0.01) {
      _cOut.lerp(_cLichen, lMask * 0.72);
    }
  }

  // Subtle organic hue/saturation/value jitter across the patch
  if (stroke.hueVariation > 0.01) {
    const j = (nAccent - 0.5) * 2.0 * stroke.hueVariation;
    _cOut.getHSL(_hslTmp, THREE.SRGBColorSpace);
    const nh = (((_hslTmp.h + j * 0.055) % 1) + 1) % 1;
    const ns = THREE.MathUtils.clamp(_hslTmp.s + j * 0.12, 0.05, 1);
    const nl = THREE.MathUtils.clamp(_hslTmp.l + (nColor - 0.5) * 0.14 * stroke.hueVariation, 0.04, 0.92);
    _cOut.setHSL(nh, ns, nl, THREE.SRGBColorSpace);
  }

  outArr.push(_cOut.r, _cOut.g, _cOut.b);
}

function emitSubdividedTriangle(
  pA: THREE.Vector3,
  pB: THREE.Vector3,
  pC: THREE.Vector3,
  nA: THREE.Vector3,
  nB: THREE.Vector3,
  nC: THREE.Vector3,
  stroke: MossLichenStroke,
  bucket: BucketAccumulator,
  depth: number,
  maxEdge: number
): void {
  if (bucket.triCount >= MAX_TRIS_PER_BUCKET) return;

  // Subdivide long edges up to 3 levels so low-poly ground/rock/trunk faces get smooth organic moss falloff
  if (depth < 3) {
    const ab = pA.distanceTo(pB);
    const bc = pB.distanceTo(pC);
    const ca = pC.distanceTo(pA);
    if (Math.max(ab, bc, ca) > maxEdge) {
      const mAB = pA.clone().add(pB).multiplyScalar(0.5);
      const mBC = pB.clone().add(pC).multiplyScalar(0.5);
      const mCA = pC.clone().add(pA).multiplyScalar(0.5);
      const nAB = nA.clone().add(nB).normalize();
      const nBC = nB.clone().add(nC).normalize();
      const nCA = nC.clone().add(nA).normalize();
      emitSubdividedTriangle(pA, mAB, mCA, nA, nAB, nCA, stroke, bucket, depth + 1, maxEdge);
      emitSubdividedTriangle(mAB, pB, mBC, nAB, nB, nBC, stroke, bucket, depth + 1, maxEdge);
      emitSubdividedTriangle(mCA, mBC, pC, nCA, nBC, nC, stroke, bucket, depth + 1, maxEdge);
      emitSubdividedTriangle(mAB, mBC, mCA, nAB, nBC, nCA, stroke, bucket, depth + 1, maxEdge);
      return;
    }
  }

  const wA = evalStrokeVertexWeight(pA.x, pA.y, pA.z, nA.x, nA.y, nA.z, stroke);
  const wB = evalStrokeVertexWeight(pB.x, pB.y, pB.z, nB.x, nB.y, nB.z, stroke);
  const wC = evalStrokeVertexWeight(pC.x, pC.y, pC.z, nC.x, nC.y, nC.z, stroke);
  if (wA < 0.015 && wB < 0.015 && wC < 0.015) return;

  // WeedsJS Colony Growth loft: flat conformal lichen film (0.008m) up to plush velvet cushion rise (0.024m)
  const isLichen = stroke.mossType.includes('Lichen');
  const growth = THREE.MathUtils.clamp(stroke.growth ?? 0.68, 0, 1);
  const baseLift = 0.008;
  const maxCushionLoft = isLichen ? 0.004 : 0.016 * growth;
  // Crisp high-density triplanar UV scale so 512x512 fibrous tufts stay razor-sharp close up
  const uvScale = THREE.MathUtils.clamp(stroke.textureScale, 0.35, 3.5) * 1.45;

  const verts: [THREE.Vector3, THREE.Vector3, number][] = [
    [pA, nA, wA],
    [pB, nB, wB],
    [pC, nC, wC],
  ];
  const colorStartIdx = bucket.colors.length;
  for (let i = 0; i < 3; i++) {
    const [p, n, w] = verts[i];
    const loft = baseLift + maxCushionLoft * w * w;
    const px = p.x + n.x * loft;
    const py = p.y + n.y * loft;
    const pz = p.z + n.z * loft;
    bucket.positions.push(px, py, pz);
    bucket.normals.push(n.x, n.y, n.z);
    const [u, v] = computeTriplanarUV(px, py, pz, n.x, n.y, n.z, uvScale);
    bucket.uvs.push(u, v);
    const localM = computeLocalMoisture(p.x, p.y, p.z, n.y, stroke);
    writeVertexColor(p.x, p.y, p.z, n.y, localM, stroke, bucket.colors);
    bucket.weights.push(w);
    bucket.moistures.push(localM);
  }
  bucket.triCount++;

  // Scatter real 3D GPU-instanced micro-tufts / star rosettes / reindeer antlers across covered moss faces
  const avgW = (wA + wB + wC) / 3;
  if (avgW > 0.24 && bucket.tufts.length < MAX_TUFTS_PER_BUCKET) {
    _edge1.subVectors(pB, pA);
    _edge2.subVectors(pC, pA);
    _faceN.crossVectors(_edge1, _edge2);
    const area = _faceN.length() * 0.5;
    if (area > 0.0005) {
      const densityPerM2 =
        stroke.mossType === 'reindeerLichen'
          ? 24
          : isLichen
          ? 18
          : stroke.mossType === 'starMoss'
          ? 34
          : 42;
      const desired = area * densityPerM2 * Math.pow(avgW, 0.85) * (0.6 + growth * 0.65);
      const count = Math.min(4, Math.floor(desired) + (hash3(
        Math.round(pA.x * 97),
        Math.round(pA.y * 97),
        Math.round(pA.z * 97),
        stroke.seed + bucket.triCount
      ) < desired % 1 ? 1 : 0));

      const rAvg = (bucket.colors[colorStartIdx] + bucket.colors[colorStartIdx + 3] + bucket.colors[colorStartIdx + 6]) / 3;
      const gAvg = (bucket.colors[colorStartIdx + 1] + bucket.colors[colorStartIdx + 4] + bucket.colors[colorStartIdx + 7]) / 3;
      const bAvg = (bucket.colors[colorStartIdx + 2] + bucket.colors[colorStartIdx + 5] + bucket.colors[colorStartIdx + 8]) / 3;

      for (let t = 0; t < count && bucket.tufts.length < MAX_TUFTS_PER_BUCKET; t++) {
        const sSeed = stroke.seed + bucket.triCount * 17 + t * 53;
        let u1 = hash3(Math.round(pB.x * 53), Math.round(pC.z * 53), t + 1, sSeed);
        let u2 = hash3(Math.round(pA.z * 61), Math.round(pB.y * 61), t + 7, sSeed + 13);
        if (u1 + u2 > 1) {
          u1 = 1 - u1;
          u2 = 1 - u2;
        }
        const u0 = 1 - u1 - u2;
        const wInterp = u0 * wA + u1 * wB + u2 * wC;
        if (wInterp < 0.22) continue;

        const nx = u0 * nA.x + u1 * nB.x + u2 * nC.x;
        const ny = u0 * nA.y + u1 * nB.y + u2 * nC.y;
        const nz = u0 * nA.z + u1 * nB.z + u2 * nC.z;
        const nLen = Math.hypot(nx, ny, nz) || 1;
        const nnx = nx / nLen;
        const nny = ny / nLen;
        const nnz = nz / nLen;
        const loft = baseLift + maxCushionLoft * wInterp * wInterp;
        const px = u0 * pA.x + u1 * pB.x + u2 * pC.x + nnx * (loft - 0.004);
        const py = u0 * pA.y + u1 * pB.y + u2 * pC.y + nny * (loft - 0.004);
        const pz = u0 * pA.z + u1 * pB.z + u2 * pC.z + nnz * (loft - 0.004);

        const scVar = 0.72 + hash3(t, Math.round(px * 41), Math.round(pz * 41), sSeed + 29) * 0.62;
        const weightScale = 0.55 + wInterp * 0.52;
        const growthScale = 0.55 + growth * 0.8;
        const colVar = 0.84 + hash3(Math.round(px * 71), t, Math.round(py * 71), sSeed + 71) * 0.34;
        const yaw = hash3(Math.round(pz * 37), t + 3, Math.round(px * 37), sSeed + 41) * Math.PI * 2;

        bucket.tufts.push({
          px,
          py,
          pz,
          nx: nnx,
          ny: nny,
          nz: nnz,
          r: Math.min(1, rAvg * colVar),
          g: Math.min(1, gAvg * colVar),
          b: Math.min(1, bAvg * colVar),
          scale: scVar * weightScale * growthScale * (stroke.mossType === 'reindeerLichen' ? 1.15 : 1.0),
          yaw,
        });
      }
    }
  }
}

function extractTrianglesFromGeometry(
  geo: THREE.BufferGeometry,
  worldMat: THREE.Matrix4,
  stroke: MossLichenStroke,
  strokeBox: THREE.Box3,
  bucket: BucketAccumulator,
  indexStart = 0,
  indexCount = -1
): void {
  const posAttr = geo.attributes.position as THREE.BufferAttribute | undefined;
  if (!posAttr) return;
  const normAttr = geo.attributes.normal as THREE.BufferAttribute | undefined;
  const index = geo.index;

  const totalIndices = indexCount >= 0 ? indexCount : index ? index.count : posAttr.count;
  const endIdx = indexStart + totalIndices;
  _normMat.getNormalMatrix(worldMat);

  const maxEdge = Math.max(0.18, stroke.radius * 0.28);
  const sMinX = strokeBox.min.x;
  const sMinY = strokeBox.min.y;
  const sMinZ = strokeBox.min.z;
  const sMaxX = strokeBox.max.x;
  const sMaxY = strokeBox.max.y;
  const sMaxZ = strokeBox.max.z;

  for (let i = indexStart; i + 2 < endIdx; i += 3) {
    if (bucket.triCount >= MAX_TRIS_PER_BUCKET) break;
    const i0 = index ? index.getX(i) : i;
    const i1 = index ? index.getX(i + 1) : i + 1;
    const i2 = index ? index.getX(i + 2) : i + 2;

    _vA.fromBufferAttribute(posAttr, i0).applyMatrix4(worldMat);
    _vB.fromBufferAttribute(posAttr, i1).applyMatrix4(worldMat);
    _vC.fromBufferAttribute(posAttr, i2).applyMatrix4(worldMat);

    // Fast triangle AABB reject against stroke bounds
    const tMaxX = Math.max(_vA.x, _vB.x, _vC.x);
    if (tMaxX < sMinX) continue;
    const tMinX = Math.min(_vA.x, _vB.x, _vC.x);
    if (tMinX > sMaxX) continue;
    const tMaxY = Math.max(_vA.y, _vB.y, _vC.y);
    if (tMaxY < sMinY) continue;
    const tMinY = Math.min(_vA.y, _vB.y, _vC.y);
    if (tMinY > sMaxY) continue;
    const tMaxZ = Math.max(_vA.z, _vB.z, _vC.z);
    if (tMaxZ < sMinZ) continue;
    const tMinZ = Math.min(_vA.z, _vB.z, _vC.z);
    if (tMinZ > sMaxZ) continue;

    if (normAttr) {
      _nA.fromBufferAttribute(normAttr, i0).applyMatrix3(_normMat).normalize();
      _nB.fromBufferAttribute(normAttr, i1).applyMatrix3(_normMat).normalize();
      _nC.fromBufferAttribute(normAttr, i2).applyMatrix3(_normMat).normalize();
    } else {
      _edge1.subVectors(_vB, _vA);
      _edge2.subVectors(_vC, _vA);
      _faceN.crossVectors(_edge1, _edge2).normalize();
      _nA.copy(_faceN);
      _nB.copy(_faceN);
      _nC.copy(_faceN);
    }

    emitSubdividedTriangle(_vA, _vB, _vC, _nA, _nB, _nC, stroke, bucket, 0, maxEdge);
  }
}

/**
 * Rebuilds a flush, razor-thin, conformal, multi-hue procedural Moss & Lichen surface film
 * across any rocks, trees, and cave walls hit by `strokes`. Works identically on regular Meshes,
 * InstancedMeshes, and BatchedMeshes under WebGPURenderer & WebGL2 fallback!
 */
export function buildMossLichenFilmGroup(
  targetRoots: THREE.Object3D[],
  strokes: MossLichenStroke[] | undefined | null
): THREE.Group {
  const group = new THREE.Group();
  group.name = 'MossLichenFilmGroup';
  group.userData.isMossLichenFilm = true;
  group.userData.noVertexPaint = true;

  if (!strokes || strokes.length === 0 || targetRoots.length === 0) {
    return group;
  }

  for (const r of targetRoots) {
    r.updateMatrixWorld(true);
  }
  const candidates = collectCandidateMeshes(targetRoots);
  if (candidates.length === 0) return group;

  // Precompute local geometry bounding boxes once
  const geoBoxes = new WeakMap<THREE.BufferGeometry, THREE.Box3>();
  const getGeoBox = (geo: THREE.BufferGeometry): THREE.Box3 => {
    let b = geoBoxes.get(geo);
    if (!b) {
      if (!geo.boundingBox) geo.computeBoundingBox();
      b = geo.boundingBox ? geo.boundingBox.clone() : new THREE.Box3();
      geoBoxes.set(geo, b);
    }
    return b;
  };

  const buckets = new Map<string, BucketAccumulator>();
  const getBucket = (stroke: MossLichenStroke): BucketAccumulator => {
    const bumpQ = Math.round(THREE.MathUtils.clamp(stroke.bumpStrength, 0, 1.8) * 10) / 10;
    const brkQ = Math.round(THREE.MathUtils.clamp(stroke.weatheringBreakup, 0, 1) * 10) / 10;
    const moistQ = Math.round(THREE.MathUtils.clamp(stroke.moisture ?? 0.68, 0, 1) * 10) / 10;
    const key = `${stroke.mossType}|b${bumpQ}|k${brkQ}|m${moistQ}`;
    let b = buckets.get(key);
    if (!b) {
      b = {
        type: stroke.mossType,
        bumpStrength: bumpQ,
        breakup: brkQ,
        moisture: moistQ,
        positions: [],
        normals: [],
        uvs: [],
        colors: [],
        weights: [],
        moistures: [],
        tufts: [],
        triCount: 0,
      };
      buckets.set(key, b);
    }
    return b;
  };

  for (const stroke of strokes) {
    if (!stroke.points || stroke.points.length === 0) continue;

    // Build stroke world AABB
    _strokeBox.makeEmpty();
    for (const [px, py, pz] of stroke.points) {
      _strokeCenter.set(px, py, pz);
      _strokeBox.expandByPoint(_strokeCenter);
    }
    _strokeBox.expandByScalar(stroke.radius);

    _cPrimary.set(stroke.colors[0] || '#1E3E1B');
    _cSecondary.set(stroke.colors[1] || '#4B782A');
    _cAccent.set(stroke.colors[2] || '#97B34B');

    const bucket = getBucket(stroke);

    for (const mesh of candidates) {
      if (bucket.triCount >= MAX_TRIS_PER_BUCKET) break;

      if (mesh instanceof THREE.InstancedMesh) {
        const geo = mesh.geometry;
        const localBox = getGeoBox(geo);
        const count = mesh.count;
        for (let idx = 0; idx < count; idx++) {
          mesh.getMatrixAt(idx, _instMat);
          _matWorld.multiplyMatrices(mesh.matrixWorld, _instMat);
          _tmpBox.copy(localBox).applyMatrix4(_matWorld);
          if (!_tmpBox.intersectsBox(_strokeBox)) continue;
          extractTrianglesFromGeometry(geo, _matWorld, stroke, _strokeBox, bucket);
        }
      } else if (mesh instanceof THREE.BatchedMesh) {
        const anyBatch = mesh as THREE.BatchedMesh & {
          _instanceInfo?: Array<{ active: boolean; geometryIndex: number }>;
          _drawRanges?: Array<{ start: number; count: number }>;
          getInstanceCount?: () => number;
        };
        const instCount = anyBatch.getInstanceCount ? anyBatch.getInstanceCount() : 0;
        const geo = mesh.geometry;
        const info = anyBatch._instanceInfo;
        const ranges = anyBatch._drawRanges;
        if (info && ranges && instCount > 0) {
          for (let idx = 0; idx < instCount; idx++) {
            const ii = info[idx];
            if (!ii || !ii.active) continue;
            const range = ranges[ii.geometryIndex];
            if (!range || range.count <= 0) continue;
            mesh.getMatrixAt(idx, _instMat);
            _matWorld.multiplyMatrices(mesh.matrixWorld, _instMat);
            extractTrianglesFromGeometry(
              geo,
              _matWorld,
              stroke,
              _strokeBox,
              bucket,
              range.start,
              range.count
            );
          }
        }
      } else {
        const geo = mesh.geometry;
        const localBox = getGeoBox(geo);
        _tmpBox.copy(localBox).applyMatrix4(mesh.matrixWorld);
        if (!_tmpBox.intersectsBox(_strokeBox)) continue;
        // Quick sphere reject for very small meshes far from stroke
        _tmpBox.getBoundingSphere(_tmpSphere);
        if (!_strokeBox.intersectsSphere(_tmpSphere)) continue;
        extractTrianglesFromGeometry(geo, mesh.matrixWorld, stroke, _strokeBox, bucket);
      }
    }
  }

  const upVec = new THREE.Vector3(0, 1, 0);
  const tNormal = new THREE.Vector3();
  const qAlign = new THREE.Quaternion();
  const qYaw = new THREE.Quaternion();
  const tPos = new THREE.Vector3();
  const tScale = new THREE.Vector3();
  const tMat = new THREE.Matrix4();
  const tCol = new THREE.Color();

  for (const [key, b] of buckets.entries()) {
    if (b.triCount === 0) continue;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(b.positions, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(b.normals, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(b.uvs, 2));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(b.colors, 3));
    geo.setAttribute('aMossWeight', new THREE.Float32BufferAttribute(b.weights, 1));
    geo.setAttribute('aMossMoisture', new THREE.Float32BufferAttribute(b.moistures, 1));
    geo.computeBoundingSphere();

    const mat = getMossMaterial(b.type, b.bumpStrength, b.breakup, b.moisture);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.name = `MossLichenFilm_${key}`;
    mesh.castShadow = false;
    mesh.receiveShadow = true;
    mesh.renderOrder = 2;
    mesh.userData.isMossLichenFilm = true;
    mesh.userData.noVertexPaint = true;
    group.add(mesh);

    // Emit GPU-instanced 3D micro-tufts / star rosettes / feathery fronds / reindeer antlers on top!
    if (b.tufts.length > 0) {
      const tuftGeo = getMossTuftGeometry(b.type);
      const tuftMat = getMossTuftMaterial(b.type);
      const inst = new THREE.InstancedMesh(tuftGeo, tuftMat, b.tufts.length);
      inst.name = `MossLichenTufts_${key}`;
      inst.castShadow = false;
      inst.receiveShadow = true;
      inst.userData.isMossLichenFilm = true;
      inst.userData.noVertexPaint = true;
      inst.userData.sharedGeometry = true;

      for (let i = 0; i < b.tufts.length; i++) {
        const tf = b.tufts[i];
        tNormal.set(tf.nx, tf.ny, tf.nz);
        qAlign.setFromUnitVectors(upVec, tNormal);
        qYaw.setFromAxisAngle(upVec, tf.yaw);
        qAlign.multiply(qYaw);
        tPos.set(tf.px, tf.py, tf.pz);
        tScale.setScalar(tf.scale);
        tMat.compose(tPos, qAlign, tScale);
        inst.setMatrixAt(i, tMat);
        tCol.setRGB(tf.r, tf.g, tf.b);
        inst.setColorAt(i, tCol);
      }
      inst.instanceMatrix.needsUpdate = true;
      if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
      inst.computeBoundingSphere();
      group.add(inst);
    }
  }

  return group;
}

/**
 * Disposes only the generated BufferGeometries of a MossLichenFilmGroup (keeping cached
 * procedural textures, shared 3D tuft geometries, and shared TSL NodeMaterials warm across rebuilds).
 */
export function disposeMossLichenFilmGroup(group: THREE.Group | null | undefined): void {
  if (!group) return;
  group.traverse((child) => {
    if (child instanceof THREE.Mesh && child.geometry && !child.userData?.sharedGeometry) {
      child.geometry.dispose();
    }
  });
  group.clear();
}
