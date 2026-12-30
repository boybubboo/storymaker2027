import * as THREE from 'three';
import { MeshStandardNodeMaterial } from 'three/webgpu';
import {
  attribute,
  clamp,
  float,
  materialColor,
  materialOpacity,
  mix,
  smoothstep,
  texture,
  uv,
  vec4,
  vertexColor,
} from 'three/tsl';
import type {
  MossLichenBrushConfig,
  MossLichenStroke,
  MossLichenType,
} from '../../types/maker';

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
    label: 'Crustose Lichen',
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
};

export function resolveMossLichenBrushConfig(
  cfg?: Partial<MossLichenBrushConfig> | null
): MossLichenBrushConfig {
  const d = DEFAULT_MOSS_LICHEN_BRUSH;
  if (!cfg) return { ...d };
  const validTypes = new Set<MossLichenType>(MOSS_LICHEN_TYPE_META.map((m) => m.id));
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
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

export function getMossTextureBundle(type: MossLichenType): MossTextureBundle {
  const existing = _textureCache.get(type);
  if (existing) return existing;

  const size = 256;
  const seedBase =
    type === 'velvetCushion'
      ? 1011
      : type === 'creepingCarpet'
      ? 2027
      : type === 'woodlandSheet'
      ? 3049
      : type === 'crustoseLichen'
      ? 4093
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

  // Base fill
  dCtx.fillStyle = type.includes('Lichen') ? '#D2D4CE' : '#B8C2AA';
  dCtx.fillRect(0, 0, size, size);
  mCtx.fillStyle = '#080808';
  mCtx.fillRect(0, 0, size, size);

  if (type === 'velvetCushion') {
    // Organic tufted cushion islands + dense micro-velvet fibers
    for (let i = 0; i < 65; i++) {
      const cx = rand() * size;
      const cy = rand() * size;
      const r = 10 + rand() * 24;
      drawWrapped(size, cx, cy, r, (wx, wy) => {
        const g = mCtx.createRadialGradient(wx, wy, r * 0.1, wx, wy, r);
        g.addColorStop(0, 'rgba(255,255,255,0.85)');
        g.addColorStop(0.55, 'rgba(215,215,215,0.55)');
        g.addColorStop(1, 'rgba(0,0,0,0)');
        mCtx.fillStyle = g;
        mCtx.beginPath();
        mCtx.arc(wx, wy, r, 0, Math.PI * 2);
        mCtx.fill();

        const shade = Math.round(145 + rand() * 85);
        const dg = dCtx.createRadialGradient(wx, wy, r * 0.08, wx, wy, r);
        dg.addColorStop(0, `rgba(${shade + 20},${shade + 26},${shade + 10},0.48)`);
        dg.addColorStop(0.7, `rgba(${shade - 20},${shade - 12},${shade - 28},0.28)`);
        dg.addColorStop(1, 'rgba(65,78,56,0)');
        dCtx.fillStyle = dg;
        dCtx.beginPath();
        dCtx.arc(wx, wy, r, 0, Math.PI * 2);
        dCtx.fill();
      });
    }
    // Fine bryophyte velvet tufts
    for (let i = 0; i < 2400; i++) {
      const x = rand() * size;
      const y = rand() * size;
      const r = 0.8 + rand() * 2.1;
      const lum = Math.round(115 + rand() * 135);
      dCtx.fillStyle = `rgba(${lum},${Math.min(255, lum + 12)},${Math.max(40, lum - 16)},0.62)`;
      dCtx.beginPath();
      dCtx.arc(x, y, r, 0, Math.PI * 2);
      dCtx.fill();
      if (rand() < 0.45) {
        mCtx.fillStyle = `rgba(255,255,255,${(0.25 + rand() * 0.45).toFixed(2)})`;
        mCtx.beginPath();
        mCtx.arc(x, y, r * 1.15, 0, Math.PI * 2);
        mCtx.fill();
      }
    }
  } else if (type === 'creepingCarpet') {
    // Feathery branching creeping shoots & lacy moss mats
    for (let i = 0; i < 140; i++) {
      let x = rand() * size;
      let y = rand() * size;
      let angle = rand() * Math.PI * 2;
      const steps = 6 + Math.floor(rand() * 8);
      for (let s = 0; s < steps; s++) {
        angle += (rand() - 0.5) * 1.05;
        const stepLen = 3.5 + rand() * 5.0;
        const nx = x + Math.cos(angle) * stepLen;
        const ny = y + Math.sin(angle) * stepLen;
        const w = 1.6 + (1 - s / steps) * 3.8;
        drawWrapped(size, x, y, w * 2, (wx, wy) => {
          const dnx = wx + (nx - x);
          const dny = wy + (ny - y);
          mCtx.strokeStyle = `rgba(255,255,255,${(0.32 + rand() * 0.5).toFixed(2)})`;
          mCtx.lineWidth = w * 1.25;
          mCtx.lineCap = 'round';
          mCtx.beginPath();
          mCtx.moveTo(wx, wy);
          mCtx.lineTo(dnx, dny);
          mCtx.stroke();

          const lum = Math.round(130 + rand() * 110);
          dCtx.strokeStyle = `rgba(${lum},${Math.min(255, lum + 15)},${Math.max(40, lum - 14)},0.68)`;
          dCtx.lineWidth = w;
          dCtx.lineCap = 'round';
          dCtx.beginPath();
          dCtx.moveTo(wx, wy);
          dCtx.lineTo(dnx, dny);
          dCtx.stroke();
        });
        x = ((nx % size) + size) % size;
        y = ((ny % size) + size) % size;
      }
    }
    // Delicate leafy side needles
    for (let i = 0; i < 1600; i++) {
      const x = rand() * size;
      const y = rand() * size;
      const ang = rand() * Math.PI * 2;
      const len = 1.5 + rand() * 3.5;
      const lum = Math.round(145 + rand() * 105);
      dCtx.strokeStyle = `rgba(${lum},${Math.min(255, lum + 14)},${Math.max(50, lum - 12)},0.58)`;
      dCtx.lineWidth = 0.8 + rand() * 0.8;
      dCtx.beginPath();
      dCtx.moveTo(x, y);
      dCtx.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len);
      dCtx.stroke();
    }
  } else if (type === 'woodlandSheet') {
    // Rich pillowy overlapping mats with organic crevices
    for (let i = 0; i < 52; i++) {
      const cx = rand() * size;
      const cy = rand() * size;
      const rx = 14 + rand() * 28;
      const ry = 10 + rand() * 24;
      const rot = rand() * Math.PI;
      drawWrapped(size, cx, cy, Math.max(rx, ry), (wx, wy) => {
        mCtx.save();
        mCtx.translate(wx, wy);
        mCtx.rotate(rot);
        mCtx.scale(rx, ry);
        const mg = mCtx.createRadialGradient(0, 0, 0.15, 0, 0, 1);
        mg.addColorStop(0, 'rgba(255,255,255,0.9)');
        mg.addColorStop(0.65, 'rgba(220,220,220,0.62)');
        mg.addColorStop(1, 'rgba(0,0,0,0)');
        mCtx.fillStyle = mg;
        mCtx.beginPath();
        mCtx.arc(0, 0, 1, 0, Math.PI * 2);
        mCtx.fill();
        mCtx.restore();

        dCtx.save();
        dCtx.translate(wx, wy);
        dCtx.rotate(rot);
        dCtx.scale(rx, ry);
        const shade = Math.round(135 + rand() * 95);
        const dg = dCtx.createRadialGradient(-0.12, -0.12, 0.08, 0, 0, 1);
        dg.addColorStop(0, `rgba(${Math.min(255, shade + 24)},${Math.min(255, shade + 28)},${shade},0.55)`);
        dg.addColorStop(0.75, `rgba(${shade - 30},${shade - 22},${shade - 38},0.35)`);
        dg.addColorStop(1, 'rgba(40,52,32,0)');
        dCtx.fillStyle = dg;
        dCtx.beginPath();
        dCtx.arc(0, 0, 1, 0, Math.PI * 2);
        dCtx.fill();
        dCtx.restore();
      });
    }
    for (let i = 0; i < 1800; i++) {
      const x = rand() * size;
      const y = rand() * size;
      const r = 1.0 + rand() * 2.4;
      const lum = Math.round(125 + rand() * 125);
      dCtx.fillStyle = `rgba(${lum},${Math.min(255, lum + 10)},${Math.max(45, lum - 15)},0.48)`;
      dCtx.beginPath();
      dCtx.arc(x, y, r, 0, Math.PI * 2);
      dCtx.fill();
    }
  } else if (type === 'crustoseLichen') {
    // Dry chalky mineral crust blotches with cracked areolae
    for (let i = 0; i < 95; i++) {
      const cx = rand() * size;
      const cy = rand() * size;
      const r = 4 + rand() * 16;
      const lobes = 5 + Math.floor(rand() * 5);
      drawWrapped(size, cx, cy, r * 1.4, (wx, wy) => {
        mCtx.fillStyle = `rgba(255,255,255,${(0.45 + rand() * 0.5).toFixed(2)})`;
        mCtx.beginPath();
        for (let k = 0; k <= lobes; k++) {
          const a = (k / lobes) * Math.PI * 2;
          const rr = r * (0.62 + rand() * 0.52);
          const px = wx + Math.cos(a) * rr;
          const py = wy + Math.sin(a) * rr;
          if (k === 0) mCtx.moveTo(px, py);
          else mCtx.lineTo(px, py);
        }
        mCtx.closePath();
        mCtx.fill();

        const lum = Math.round(170 + rand() * 78);
        dCtx.fillStyle = `rgba(${lum},${lum + 2},${Math.max(100, lum - 8)},0.68)`;
        dCtx.beginPath();
        for (let k = 0; k <= lobes; k++) {
          const a = (k / lobes) * Math.PI * 2;
          const rr = r * (0.6 + rand() * 0.5);
          const px = wx + Math.cos(a) * rr;
          const py = wy + Math.sin(a) * rr;
          if (k === 0) dCtx.moveTo(px, py);
          else dCtx.lineTo(px, py);
        }
        dCtx.closePath();
        dCtx.fill();
      });
    }
    // Fine chalky apothecia specks
    for (let i = 0; i < 900; i++) {
      const x = rand() * size;
      const y = rand() * size;
      const r = 0.6 + rand() * 1.8;
      const isDark = rand() < 0.35;
      dCtx.fillStyle = isDark ? 'rgba(92,96,82,0.5)' : 'rgba(248,250,240,0.65)';
      dCtx.beginPath();
      dCtx.arc(x, y, r, 0, Math.PI * 2);
      dCtx.fill();
    }
  } else if (type === 'folioseLichen') {
    // Ruffled rosette lichen rings with scalloped pale lobes
    for (let i = 0; i < 36; i++) {
      const cx = rand() * size;
      const cy = rand() * size;
      const outerR = 11 + rand() * 20;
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
        mCtx.fillStyle = 'rgba(255,255,255,0.88)';
        mCtx.fill();

        const dg = dCtx.createRadialGradient(wx, wy, outerR * 0.12, wx, wy, outerR * 1.15);
        dg.addColorStop(0, 'rgba(130,142,126,0.72)');
        dg.addColorStop(0.62, 'rgba(182,196,174,0.78)');
        dg.addColorStop(0.92, 'rgba(245,248,236,0.92)');
        dg.addColorStop(1, 'rgba(225,232,216,0.3)');
        dCtx.fillStyle = dg;
        dCtx.fill();
        dCtx.strokeStyle = 'rgba(250,252,244,0.7)';
        dCtx.lineWidth = 1.1;
        dCtx.stroke();
      });
    }
    for (let i = 0; i < 650; i++) {
      const x = rand() * size;
      const y = rand() * size;
      const r = 0.7 + rand() * 1.5;
      dCtx.fillStyle = rand() < 0.5 ? 'rgba(240,244,232,0.45)' : 'rgba(110,124,106,0.35)';
      dCtx.beginPath();
      dCtx.arc(x, y, r, 0, Math.PI * 2);
      dCtx.fill();
    }
  } else {
    // paleSageLichen: airy powdery alpine sage veil with lacy flecks
    for (let i = 0; i < 110; i++) {
      const cx = rand() * size;
      const cy = rand() * size;
      const r = 5 + rand() * 18;
      drawWrapped(size, cx, cy, r, (wx, wy) => {
        const mg = mCtx.createRadialGradient(wx, wy, 0, wx, wy, r);
        mg.addColorStop(0, `rgba(255,255,255,${(0.38 + rand() * 0.44).toFixed(2)})`);
        mg.addColorStop(0.6, 'rgba(190,190,190,0.28)');
        mg.addColorStop(1, 'rgba(0,0,0,0)');
        mCtx.fillStyle = mg;
        mCtx.beginPath();
        mCtx.arc(wx, wy, r, 0, Math.PI * 2);
        mCtx.fill();

        const lum = Math.round(178 + rand() * 68);
        const dg = dCtx.createRadialGradient(wx, wy, 0, wx, wy, r);
        dg.addColorStop(0, `rgba(${lum},${lum + 4},${lum - 4},0.48)`);
        dg.addColorStop(1, 'rgba(170,180,165,0)');
        dCtx.fillStyle = dg;
        dCtx.beginPath();
        dCtx.arc(wx, wy, r, 0, Math.PI * 2);
        dCtx.fill();
      });
    }
    for (let i = 0; i < 1500; i++) {
      const x = rand() * size;
      const y = rand() * size;
      const r = 0.6 + rand() * 1.9;
      dCtx.fillStyle =
        rand() < 0.6 ? 'rgba(244,248,236,0.52)' : 'rgba(128,142,126,0.42)';
      dCtx.beginPath();
      dCtx.arc(x, y, r, 0, Math.PI * 2);
      dCtx.fill();
    }
  }

  // Derive smooth tangent-space normal map from combined mask + detail luminance
  const dData = dCtx.getImageData(0, 0, size, size).data;
  const mData = mCtx.getImageData(0, 0, size, size).data;
  const height = new Float32Array(size * size);
  for (let p = 0; p < size * size; p++) {
    const i = p * 4;
    const dl = (dData[i] * 0.299 + dData[i + 1] * 0.587 + dData[i + 2] * 0.114) / 255;
    const ml = mData[i] / 255;
    height[p] = dl * 0.58 + ml * 0.42;
  }

  const normalStrength = type.includes('Lichen') ? 2.8 : 4.2;
  const normalMap = deriveNormalFromHeight(height, size, size, normalStrength);

  const detailMap = new THREE.CanvasTexture(detailCanvas);
  detailMap.colorSpace = THREE.SRGBColorSpace;
  detailMap.wrapS = THREE.RepeatWrapping;
  detailMap.wrapT = THREE.RepeatWrapping;
  detailMap.generateMipmaps = true;
  detailMap.minFilter = THREE.LinearMipmapLinearFilter;
  detailMap.magFilter = THREE.LinearFilter;
  detailMap.anisotropy = 4;
  detailMap.needsUpdate = true;

  const maskMap = new THREE.CanvasTexture(maskCanvas);
  maskMap.colorSpace = THREE.NoColorSpace;
  maskMap.wrapS = THREE.RepeatWrapping;
  maskMap.wrapT = THREE.RepeatWrapping;
  maskMap.generateMipmaps = true;
  maskMap.minFilter = THREE.LinearMipmapLinearFilter;
  maskMap.magFilter = THREE.LinearFilter;
  maskMap.anisotropy = 4;
  maskMap.needsUpdate = true;

  const bundle: MossTextureBundle = { detailMap, maskMap, normalMap };
  _textureCache.set(type, bundle);
  return bundle;
}

function getMossMaterial(
  type: MossLichenType,
  bumpStrength: number,
  breakup: number
): MeshStandardNodeMaterial {
  const bumpQ = Math.round(THREE.MathUtils.clamp(bumpStrength, 0, 1.8) * 10) / 10;
  const brkQ = Math.round(THREE.MathUtils.clamp(breakup, 0, 1) * 10) / 10;
  const key = `${type}|b${bumpQ}|k${brkQ}`;
  const cached = _materialCache.get(key);
  if (cached) return cached;

  const bundle = getMossTextureBundle(type);
  const isLichen = type.includes('Lichen');

  const mat = new MeshStandardNodeMaterial({
    color: '#ffffff',
    map: bundle.detailMap,
    normalMap: bundle.normalMap,
    normalScale: new THREE.Vector2(bumpQ * (isLichen ? 0.8 : 1.15), bumpQ * (isLichen ? 0.8 : 1.15)),
    roughness: isLichen ? 0.96 : 0.93,
    metalness: 0.0,
    envMapIntensity: isLichen ? 0.24 : 0.22,
    vertexColors: false,
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
    side: THREE.FrontSide,
  });

  // WebGPU/TSL organic lacy edge dissolve: combines per-vertex brush weight with the
  // procedural moss/lichen mask texture so edges naturally break up into tendrils & flakes!
  const vWeight = attribute('aMossWeight', 'float');
  const texMask = texture(bundle.maskMap, uv()).r;
  const threshold = float(0.18 + brkQ * 0.42);
  const combined = vWeight.mul(mix(float(1.0), texMask.mul(1.25).add(0.15), float(0.45 + brkQ * 0.55)));
  const alpha = smoothstep(threshold, threshold.add(float(0.32)), combined);
  const finalAlpha = clamp(alpha.mul(materialOpacity), float(0.0), float(0.96));

  mat.colorNode = vec4(materialColor.rgb.mul(vertexColor().rgb), finalAlpha);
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

interface BucketAccumulator {
  type: MossLichenType;
  bumpStrength: number;
  breakup: number;
  positions: number[];
  normals: number[];
  uvs: number[];
  colors: number[];
  weights: number[];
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

const MAX_TRIS_PER_BUCKET = 22000;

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

  // Upward-facing / damp ledge bias
  const upFactor = THREE.MathUtils.clamp((ny + 0.35) / 1.15, 0.12, 1.0);
  const biasFactor = THREE.MathUtils.lerp(1.0, upFactor, THREE.MathUtils.clamp(stroke.topBias, 0, 1));

  return THREE.MathUtils.clamp(best * organic * biasFactor * stroke.strength, 0, 1);
}

function writeVertexColor(
  px: number,
  py: number,
  pz: number,
  ny: number,
  stroke: MossLichenStroke,
  outArr: number[]
): void {
  const nColor = fbm3D(px * 1.7 + 11.3, py * 1.7, pz * 1.7 - 7.1, stroke.seed + 131);
  const nAccent = smoothNoise3D(px * 3.8, py * 3.8, pz * 3.8, stroke.seed + 271);

  // Blend 3-hue palette: primary (deep base) -> secondary (mid) -> accent (sunlit tip)
  const upSun = THREE.MathUtils.clamp(ny * 0.45 + 0.5, 0, 1);
  const mixMid = THREE.MathUtils.clamp(nColor * 0.72 + upSun * 0.28, 0, 1);
  _cOut.copy(_cPrimary).lerp(_cSecondary, THREE.MathUtils.clamp(mixMid * 1.35, 0, 1));

  const accentMask = THREE.MathUtils.clamp((nAccent - 0.32) * 1.6 + upSun * 0.22 - 0.18, 0, 1);
  _cOut.lerp(_cAccent, accentMask * 0.75);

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

  // Subdivide long edges up to 2 levels so low-poly rock/trunk faces get smooth organic moss falloff
  if (depth < 2) {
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

  // Flush micro-offset along surface normal (never bulky 3D cushions, zero z-fighting)
  const lift = 0.011;
  const uvScale = THREE.MathUtils.clamp(stroke.textureScale, 0.3, 3.5) * 0.55;

  const verts: [THREE.Vector3, THREE.Vector3, number][] = [
    [pA, nA, wA],
    [pB, nB, wB],
    [pC, nC, wC],
  ];
  for (let i = 0; i < 3; i++) {
    const [p, n, w] = verts[i];
    const px = p.x + n.x * lift;
    const py = p.y + n.y * lift;
    const pz = p.z + n.z * lift;
    bucket.positions.push(px, py, pz);
    bucket.normals.push(n.x, n.y, n.z);
    const [u, v] = computeTriplanarUV(px, py, pz, n.x, n.y, n.z, uvScale);
    bucket.uvs.push(u, v);
    writeVertexColor(p.x, p.y, p.z, n.y, stroke, bucket.colors);
    bucket.weights.push(w);
  }
  bucket.triCount++;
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

  const maxEdge = Math.max(0.28, stroke.radius * 0.42);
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
    const key = `${stroke.mossType}|b${bumpQ}|k${brkQ}`;
    let b = buckets.get(key);
    if (!b) {
      b = {
        type: stroke.mossType,
        bumpStrength: bumpQ,
        breakup: brkQ,
        positions: [],
        normals: [],
        uvs: [],
        colors: [],
        weights: [],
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

  for (const [key, b] of buckets.entries()) {
    if (b.triCount === 0) continue;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(b.positions, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(b.normals, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(b.uvs, 2));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(b.colors, 3));
    geo.setAttribute('aMossWeight', new THREE.Float32BufferAttribute(b.weights, 1));
    geo.computeBoundingSphere();

    const mat = getMossMaterial(b.type, b.bumpStrength, b.breakup);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.name = `MossLichenFilm_${key}`;
    mesh.castShadow = false;
    mesh.receiveShadow = true;
    mesh.renderOrder = 2;
    mesh.userData.isMossLichenFilm = true;
    mesh.userData.noVertexPaint = true;
    group.add(mesh);
  }

  return group;
}

/**
 * Disposes only the generated BufferGeometries of a MossLichenFilmGroup (keeping cached
 * procedural textures and shared TSL NodeMaterials warm across rebuilds).
 */
export function disposeMossLichenFilmGroup(group: THREE.Group | null | undefined): void {
  if (!group) return;
  group.traverse((child) => {
    if (child instanceof THREE.Mesh && child.geometry) {
      child.geometry.dispose();
    }
  });
  group.clear();
}
