import * as THREE from 'three';
import { MeshBasicNodeMaterial, MeshStandardNodeMaterial } from 'three/webgpu';
import {
  attribute,
  clamp,
  float,
  length,
  max,
  mix,
  normalWorld,
  positionLocal,
  positionWorld,
  pow,
  sin,
  smoothstep,
  texture,
  uniform,
  uv,
  vec2,
  vec3,
  vec4,
  vertexColor,
} from 'three/tsl';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import {
  createDefaultStoryPanoramaVista,
  DEFAULT_STORY_PANORAMA_MOUNTAIN_LAYERS,
  DEFAULT_STORY_PANORAMA_TREE_ROWS,
  type GameLevel,
  type StoryPanoramaHorizonConiferLayerConfig,
  type StoryPanoramaMountainLayerConfig,
  type StoryPanoramaPresetId,
  type StoryPanoramaTreeRowConfig,
  type StoryPanoramaVistaSettings,
  type StylizedCanopyConfig,
} from '../../types/maker';
import { createDefaultSpeciesConfig } from '../../data/canopyEnginePresets';
import { resolveEffectiveVistaTreeConfig } from '../../utils/vaults/defaultTreeStyles';
import { buildSingleCanopyTreeGroup } from '../foliage/canopyClusterBuilder';
import { getProceduralPineFrondTextures } from '../foliage/treeBarkTextures';
import { getTerrainTextureAtlas } from '../rendering/proceduralTextures';
import { IslandTerrain } from '../../utils/terrain';

export interface StoryPanoramaPresetMeta {
  id: StoryPanoramaPresetId;
  label: string;
  subtitle: string;
  swatchTop: string;
  swatchMid: string;
  swatchBot: string;
  patch: Partial<StoryPanoramaVistaSettings>;
}

export const STORY_PANORAMA_PRESETS: StoryPanoramaPresetMeta[] = [
  {
    id: 'alpineSnow',
    label: 'Alpine Peaks',
    subtitle: 'Snow-wrapped spires & pines',
    swatchTop: '#EFF5FC',
    swatchMid: '#5A6773',
    swatchBot: '#34583D',
    patch: {
      enabled: true,
      presetId: 'alpineSnow',
      mountainScale: 1.3,
      mountainDensity: 0.85,
      mountainColor: '#5A6773',
      foothillGreenTint: '#466838',
      snowCapped: true,
      snowAmount: 0.62,
      snowColor: '#F1F6FB',
      rockTextureStrength: 1.0,
      snowTextureStrength: 1.0,
      treeDensity: 0.78,
      treeScale: 1.05,
      treeColor: '#315C3C',
      distanceFade: 0.56,
      fadeFalloff: 1.05,
      horizonFog: 0.46,
      mountainLayers: {
        horizonConifers: { enabled: true, depth: 0.62, spread: 0.34, height: 1.05, density: 0.85, color: '' },
        foothill: { enabled: true, depth: 0.78, spread: 0.85, height: 0.44 },
        midRange: { enabled: true, depth: 1.08, spread: 1.0, height: 0.86 },
        alpinePeaks: { enabled: true, depth: 1.46, spread: 1.15, height: 1.42 },
      },
      treeRows: DEFAULT_STORY_PANORAMA_TREE_ROWS.map((r) => ({ ...r })),
    },
  },
  {
    id: 'deciduousGrove',
    label: 'Deciduous Grove',
    subtitle: 'Birch & oak wooded hills',
    swatchTop: '#CDE2C6',
    swatchMid: '#5D8648',
    swatchBot: '#3E6534',
    patch: {
      enabled: true,
      presetId: 'deciduousGrove',
      mountainScale: 0.95,
      mountainDensity: 0.86,
      mountainColor: '#5B6D5A',
      foothillGreenTint: '#527B3F',
      snowCapped: false,
      snowAmount: 0.0,
      snowColor: '#EDF3F0',
      rockTextureStrength: 0.85,
      snowTextureStrength: 0.8,
      treeDensity: 0.86,
      treeScale: 1.12,
      treeColor: '#568341',
      distanceFade: 0.56,
      fadeFalloff: 1.05,
      horizonFog: 0.42,
      mountainLayers: {
        horizonConifers: { enabled: true, depth: 0.56, spread: 0.36, height: 1.0, density: 0.78, color: '' },
        foothill: { enabled: true, depth: 0.74, spread: 0.98, height: 0.54 },
        midRange: { enabled: true, depth: 1.08, spread: 1.12, height: 0.88 },
        alpinePeaks: { enabled: true, depth: 1.48, spread: 1.1, height: 1.08 },
      },
      treeRows: [
        {
          id: 'row_decid_front',
          label: 'Front Birch & Oak',
          enabled: true,
          species: 'birchOak',
          depth: 0.64,
          spread: 0.48,
          density: 0.82,
          scale: 1.08,
          color: '#5E8D45',
        },
        {
          id: 'row_decid_mid',
          label: 'Sunlit Oak Grove',
          enabled: true,
          species: 'birchOak',
          depth: 0.78,
          spread: 0.62,
          density: 0.76,
          scale: 1.16,
          color: '#4D7B3B',
        },
        {
          id: 'row_decid_ridge',
          label: 'Ridge Birch Row',
          enabled: true,
          species: 'birchOak',
          depth: 0.94,
          spread: 0.75,
          density: 0.68,
          scale: 1.2,
          color: '#6C984C',
        },
      ],
    },
  },
  {
    id: 'mistyForest',
    label: 'Misty Pines',
    subtitle: 'Deep woodland valley',
    swatchTop: '#A4C2B5',
    swatchMid: '#456B55',
    swatchBot: '#294734',
    patch: {
      enabled: true,
      presetId: 'mistyForest',
      mountainScale: 0.92,
      mountainDensity: 0.78,
      mountainColor: '#4A6359',
      foothillGreenTint: '#3A5E3B',
      snowCapped: false,
      snowAmount: 0.12,
      snowColor: '#E3EEE9',
      rockTextureStrength: 0.85,
      snowTextureStrength: 0.8,
      treeDensity: 0.96,
      treeScale: 1.25,
      treeColor: '#2D593A',
      distanceFade: 0.7,
      fadeFalloff: 0.88,
      horizonFog: 0.68,
      mountainLayers: {
        horizonConifers: { enabled: true, depth: 0.55, spread: 0.42, height: 1.2, density: 0.95, color: '' },
        foothill: { enabled: true, depth: 0.72, spread: 0.95, height: 0.55 },
        midRange: { enabled: true, depth: 1.06, spread: 1.1, height: 0.9 },
        alpinePeaks: { enabled: true, depth: 1.5, spread: 1.05, height: 1.05 },
      },
      treeRows: [
        { ...DEFAULT_STORY_PANORAMA_TREE_ROWS[0], density: 0.95, scale: 1.25, color: '#2B5638' },
        { ...DEFAULT_STORY_PANORAMA_TREE_ROWS[1], density: 0.75, scale: 1.15, color: '#4A733E' },
        { ...DEFAULT_STORY_PANORAMA_TREE_ROWS[2], density: 0.9, scale: 1.3, color: '#214531' },
      ],
    },
  },
  {
    id: 'rollingHills',
    label: 'Rolling Hills',
    subtitle: 'Gentle green swells',
    swatchTop: '#CBE4DA',
    swatchMid: '#6E9A62',
    swatchBot: '#467040',
    patch: {
      enabled: true,
      presetId: 'rollingHills',
      mountainScale: 0.68,
      mountainDensity: 0.9,
      mountainColor: '#5C8253',
      foothillGreenTint: '#548244',
      snowCapped: false,
      snowAmount: 0.0,
      snowColor: '#EEF5EF',
      rockTextureStrength: 0.6,
      snowTextureStrength: 0.6,
      treeDensity: 0.58,
      treeScale: 0.98,
      treeColor: '#426F3D',
      distanceFade: 0.52,
      fadeFalloff: 1.15,
      horizonFog: 0.34,
      mountainLayers: {
        horizonConifers: { enabled: true, depth: 0.55, spread: 0.32, height: 0.95, density: 0.65, color: '' },
        foothill: { enabled: true, depth: 0.74, spread: 1.05, height: 0.52 },
        midRange: { enabled: true, depth: 1.12, spread: 1.2, height: 0.72 },
        alpinePeaks: { enabled: false, depth: 1.5, spread: 1.1, height: 0.95 },
      },
      treeRows: [
        { ...DEFAULT_STORY_PANORAMA_TREE_ROWS[0], species: 'birchOak', density: 0.62, scale: 1.0, color: '#588642' },
        { ...DEFAULT_STORY_PANORAMA_TREE_ROWS[1], species: 'birchOak', density: 0.55, scale: 1.08, color: '#4B7639' },
        { ...DEFAULT_STORY_PANORAMA_TREE_ROWS[2], species: 'pine', density: 0.45, scale: 0.95, color: '#335E3A' },
      ],
    },
  },
  {
    id: 'highlandRidges',
    label: 'Highland Crags',
    subtitle: 'Rugged dramatic ridge',
    swatchTop: '#C9D2DC',
    swatchMid: '#686A74',
    swatchBot: '#4F5A45',
    patch: {
      enabled: true,
      presetId: 'highlandRidges',
      mountainScale: 1.5,
      mountainDensity: 0.82,
      mountainColor: '#5E606B',
      foothillGreenTint: '#4D5C3E',
      snowCapped: true,
      snowAmount: 0.38,
      snowColor: '#E1E8F0',
      rockTextureStrength: 1.25,
      snowTextureStrength: 1.15,
      treeDensity: 0.5,
      treeScale: 0.92,
      treeColor: '#485A3F',
      distanceFade: 0.54,
      fadeFalloff: 0.95,
      horizonFog: 0.52,
      mountainLayers: {
        horizonConifers: { enabled: true, depth: 0.6, spread: 0.34, height: 0.92, density: 0.72, color: '' },
        foothill: { enabled: true, depth: 0.76, spread: 0.88, height: 0.5 },
        midRange: { enabled: true, depth: 1.08, spread: 1.05, height: 1.0 },
        alpinePeaks: { enabled: true, depth: 1.44, spread: 1.18, height: 1.52 },
      },
      treeRows: [
        { ...DEFAULT_STORY_PANORAMA_TREE_ROWS[0], density: 0.58, scale: 0.95, color: '#38523A' },
        { ...DEFAULT_STORY_PANORAMA_TREE_ROWS[1], density: 0.36, scale: 0.9, color: '#586942' },
        { ...DEFAULT_STORY_PANORAMA_TREE_ROWS[2], density: 0.45, scale: 1.0, color: '#2F4634' },
      ],
    },
  },
  {
    id: 'mesaCanyon',
    label: 'Mesa Canyon',
    subtitle: 'Fluted red-rock buttes',
    swatchTop: '#F0CFA0',
    swatchMid: '#C2673D',
    swatchBot: '#873E22',
    patch: {
      enabled: true,
      presetId: 'mesaCanyon',
      mountainScale: 1.22,
      mountainDensity: 0.78,
      mountainColor: '#C2673D',
      foothillGreenTint: '#D89662',
      snowCapped: false,
      snowAmount: 0.0,
      snowColor: '#F3DFC3',
      rockTextureStrength: 1.25,
      snowTextureStrength: 0.6,
      treeDensity: 0.0,
      treeScale: 0.75,
      treeColor: '#6D6B3C',
      distanceFade: 0.52,
      fadeFalloff: 1.05,
      horizonFog: 0.36,
      mountainLayers: {
        horizonConifers: { enabled: false, depth: 0.59, spread: 0.28, height: 0.82, density: 0.35, color: '' },
        foothill: { enabled: true, depth: 0.74, spread: 0.82, height: 0.48 },
        midRange: { enabled: true, depth: 1.04, spread: 0.96, height: 0.92 },
        alpinePeaks: { enabled: true, depth: 1.38, spread: 1.08, height: 1.36 },
      },
      treeRows: [
        { ...DEFAULT_STORY_PANORAMA_TREE_ROWS[0], enabled: false, density: 0.2, scale: 0.75, color: '#6D6B3C' },
        { ...DEFAULT_STORY_PANORAMA_TREE_ROWS[1], enabled: false },
        { ...DEFAULT_STORY_PANORAMA_TREE_ROWS[2], enabled: false },
      ],
    },
  },
  {
    id: 'islandRing',
    label: 'Coastal Ring',
    subtitle: 'Distant bay headlands',
    swatchTop: '#B8D9EA',
    swatchMid: '#5E808E',
    swatchBot: '#39635B',
    patch: {
      enabled: true,
      presetId: 'islandRing',
      mountainScale: 0.92,
      mountainDensity: 0.52,
      mountainColor: '#55707A',
      foothillGreenTint: '#3F6B4E',
      snowCapped: false,
      snowAmount: 0.1,
      snowColor: '#E8F2F7',
      rockTextureStrength: 0.9,
      snowTextureStrength: 0.85,
      treeDensity: 0.62,
      treeScale: 0.96,
      treeColor: '#3A6648',
      distanceFade: 0.68,
      fadeFalloff: 0.92,
      horizonFog: 0.56,
      mountainLayers: {
        horizonConifers: { enabled: true, depth: 0.65, spread: 0.34, height: 0.95, density: 0.72, color: '' },
        foothill: { enabled: true, depth: 0.82, spread: 0.9, height: 0.45 },
        midRange: { enabled: true, depth: 1.18, spread: 1.0, height: 0.82 },
        alpinePeaks: { enabled: true, depth: 1.56, spread: 1.05, height: 1.15 },
      },
      treeRows: DEFAULT_STORY_PANORAMA_TREE_ROWS.map((r) => ({ ...r, density: r.density * 0.72 })),
    },
  },
];

// ============================================================================
// Procedural Tileable Textures (Rock Strata, Wind-Swept Snow, Pine & Broadleaf)
// ============================================================================

interface VistaTextureBundle {
  rockTex: THREE.CanvasTexture;
  sandstoneTex: THREE.CanvasTexture;
  snowTex: THREE.CanvasTexture;
  pineTex: THREE.CanvasTexture;
  broadleafTex: THREE.CanvasTexture;
}

let cachedVistaTextures: VistaTextureBundle | null = null;

function createSeededRng(seed: number): () => number {
  let s = (seed >>> 0) || 1;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hash2Periodic(ix: number, iy: number, period: number, seed: number): number {
  const px = ((ix % period) + period) % period;
  const py = ((iy % period) + period) % period;
  const s = Math.sin(px * 127.1 + py * 311.7 + seed * 74.7) * 43758.5453123;
  return s - Math.floor(s);
}

function periodicValueNoise2D(u: number, v: number, period: number, seed: number): number {
  const x = u * period;
  const y = v * period;
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);
  const a = hash2Periodic(ix, iy, period, seed);
  const b = hash2Periodic(ix + 1, iy, period, seed);
  const c = hash2Periodic(ix, iy + 1, period, seed);
  const d = hash2Periodic(ix + 1, iy + 1, period, seed);
  return (a + (b - a) * ux) * (1 - uy) + (c + (d - c) * ux) * uy;
}

function periodicFbm2D(u: number, v: number, basePeriod: number, octaves: number, seed: number): number {
  let sum = 0;
  let amp = 0.5;
  let norm = 0;
  let period = basePeriod;
  for (let o = 0; o < octaves; o++) {
    sum += periodicValueNoise2D(u, v, period, seed + o * 17.3) * amp;
    norm += amp;
    amp *= 0.5;
    period *= 2;
  }
  return sum / norm;
}

function configureRepeatingTexture(canvas: HTMLCanvasElement): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

function buildGraniteRockTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return configureRepeatingTexture(canvas);

  const img = ctx.createImageData(size, size);
  const data = img.data;

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      // Craggy alpine granite: vertical erosion streaks + angled strata + sharp ridge fissures
      const macro = periodicFbm2D(u, v, 4, 4, 11.2);
      const streak = periodicFbm2D(u * 2.0, v * 0.5, 8, 3, 29.7);
      const crag = 1.0 - Math.abs(periodicFbm2D(u + macro * 0.14, v + macro * 0.08, 8, 4, 53.1) * 2.0 - 1.0);
      const fissure = Math.pow(crag, 2.2);
      const strata = 0.5 + 0.5 * Math.sin((v * 14.0 + macro * 3.8 + u * 2.0) * Math.PI * 2);
      const grit = periodicValueNoise2D(u, v, 64, 91.3);

      // Combine into realistic high-contrast craggy granite value (0.28..1.0)
      const val =
        0.34 +
        macro * 0.24 +
        fissure * 0.26 +
        strata * 0.08 +
        streak * 0.10 +
        (grit - 0.5) * 0.14;
      const clamped = Math.max(0.18, Math.min(1.0, val));

      // Subtle mineral warmth/coolness variation so rock feels natural
      const warmShift = (macro - 0.5) * 16;
      const idx = (y * size + x) * 4;
      data[idx] = Math.max(0, Math.min(255, Math.round(clamped * 238 + warmShift)));
      data[idx + 1] = Math.max(0, Math.min(255, Math.round(clamped * 236 + warmShift * 0.4)));
      data[idx + 2] = Math.max(0, Math.min(255, Math.round(clamped * 242 - warmShift * 0.6)));
      data[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return configureRepeatingTexture(canvas);
}

function buildWindSweptSnowTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return configureRepeatingTexture(canvas);

  const img = ctx.createImageData(size, size);
  const data = img.data;

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      // Diagonal wind-swept sastrugi snow drifts + patchy snow-breakup noise + crystal grain
      const driftWarp = periodicFbm2D(u, v, 4, 3, 141.5);
      const sastrugi = periodicFbm2D(
        (u + v * 0.45 + driftWarp * 0.12) % 1,
        (v * 2.0 - u * 0.25 + 2.0) % 1,
        6,
        4,
        167.2
      );
      const patchMask = periodicFbm2D(u, v, 6, 4, 211.9);
      const sparkle = periodicValueNoise2D(u, v, 64, 251.3);

      // R = bright crisp snow surface relief, G = snow patchiness breakup mask, B = cool drift shadow
      const snowRelief = Math.max(0.55, Math.min(1.0, 0.72 + sastrugi * 0.24 + (sparkle - 0.5) * 0.12));
      const breakup = Math.max(0.0, Math.min(1.0, patchMask * 0.72 + sastrugi * 0.28));
      const driftShadow = Math.max(0.0, Math.min(1.0, 0.52 + (sastrugi - 0.5) * 0.85));

      const idx = (y * size + x) * 4;
      data[idx] = Math.round(snowRelief * 255);
      data[idx + 1] = Math.round(breakup * 255);
      data[idx + 2] = Math.round(driftShadow * 255);
      data[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return configureRepeatingTexture(canvas);
}

function buildPineFoliageTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return configureRepeatingTexture(canvas);

  const img = ctx.createImageData(size, size);
  const data = img.data;
  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      // Layered radiating pine needle fronds + branch shadow pockets
      const frond = periodicFbm2D(u * 2.0, v * 1.0, 8, 3, 307.1);
      const needle = periodicValueNoise2D(u, v, 48, 331.4);
      const stripe = 0.5 + 0.5 * Math.sin((u * 18.0 + frond * 2.6) * Math.PI * 2);
      const lum = Math.max(0.32, Math.min(1.0, 0.48 + frond * 0.28 + stripe * 0.14 + (needle - 0.5) * 0.18));
      const idx = (y * size + x) * 4;
      data[idx] = Math.round(lum * 224);
      data[idx + 1] = Math.round(Math.min(1, lum * 1.08) * 246);
      data[idx + 2] = Math.round(lum * 204);
      data[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return configureRepeatingTexture(canvas);
}

function buildBroadleafFoliageTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return configureRepeatingTexture(canvas);

  const img = ctx.createImageData(size, size);
  const data = img.data;
  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      // Dappled birch/oak leaf clusters with crisp sunlit leaf dots & deep interior pockets
      const cluster = periodicFbm2D(u, v, 6, 4, 419.3);
      const leafDot = periodicValueNoise2D(u, v, 32, 443.7);
      const fineLeaf = periodicValueNoise2D(u, v, 64, 467.1);
      const dapple = Math.max(
        0.26,
        Math.min(1.0, 0.36 + cluster * 0.34 + leafDot * 0.24 + (fineLeaf - 0.5) * 0.14)
      );
      const idx = (y * size + x) * 4;
      data[idx] = Math.round(Math.min(1, dapple * 1.04) * 238);
      data[idx + 1] = Math.round(Math.min(1, dapple * 1.1) * 248);
      data[idx + 2] = Math.round(dapple * 198);
      data[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return configureRepeatingTexture(canvas);
}

function buildSandstoneStrataTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return configureRepeatingTexture(canvas);

  const img = ctx.createImageData(size, size);
  const data = img.data;

  for (let y = 0; y < size; y++) {
    const v = y / size;
    // Natural warm terracotta sandstone sedimentary bands (subtle weathering ledges, not dark stripes)
    const bandA = Math.sin(v * Math.PI * 6.0);
    const bandB = Math.sin(v * Math.PI * 14.0 + 1.1);
    const groove = Math.pow(Math.max(0, 1.0 - Math.abs(Math.sin(v * Math.PI * 4.0 + 0.4))), 7.0);
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const warp = periodicFbm2D(u, v, 4, 3, 521.7);
      const strata =
        0.74 +
        0.10 * Math.sin((v * 4.0 + warp * 0.18) * Math.PI * 2) +
        0.06 * bandA +
        0.04 * bandB;
      // Crisp vertical sandstone fracture cracks separating flutes/columns
      const vCrackRaw = 1.0 - Math.abs(periodicFbm2D(u * 2.0, v * 0.5, 5, 3, 577.3) * 2.0 - 1.0);
      const vCrack = Math.pow(vCrackRaw, 4.5);
      const grit = periodicValueNoise2D(u, v, 64, 613.1);

      const lum = Math.max(
        0.54,
        Math.min(1.0, strata * (1.0 - groove * 0.24) * (1.0 - vCrack * 0.20) + (grit - 0.5) * 0.10)
      );
      // Warm terracotta-to-ochre mineral color variation across strata
      const ochreBoost = Math.max(0, bandB * 0.5 + 0.5) * 18;
      const idx = (y * size + x) * 4;
      data[idx] = Math.max(0, Math.min(255, Math.round(lum * 252 + ochreBoost * 0.5)));
      data[idx + 1] = Math.max(0, Math.min(255, Math.round(lum * 232 + ochreBoost * 0.4)));
      data[idx + 2] = Math.max(0, Math.min(255, Math.round(lum * 212 + ochreBoost * 0.2)));
      data[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return configureRepeatingTexture(canvas);
}

function getVistaTextures(): VistaTextureBundle {
  if (!cachedVistaTextures) {
    cachedVistaTextures = {
      rockTex: buildGraniteRockTexture(),
      sandstoneTex: buildSandstoneStrataTexture(),
      snowTex: buildWindSweptSnowTexture(),
      pineTex: buildPineFoliageTexture(),
      broadleafTex: buildBroadleafFoliageTexture(),
    };
  }
  return cachedVistaTextures;
}

// ============================================================================
// Sculpted 3D Individual Alpine Peaks Geometry
// ============================================================================

interface SculptedPeakDef {
  angle: number;
  radialPos: number; // 0..1 within ring band
  angularWidth: number;
  radialWidth: number;
  summitHeight: number;
  ridgeCount: number;
  ridgePhase: number;
  sharpness: number;
  skew: number;
}

type MountainTierKind = 'foothill' | 'midRange' | 'alpinePeaks';

interface MountainRingBuildResult {
  geometry: THREE.BufferGeometry;
  sampleHeight: (angle: number, radius: number) => number;
  innerRadius: number;
  outerRadius: number;
}

function wrapAngleDiff(a: number, b: number): number {
  let d = a - b;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}

function buildSculptedMountainRing(opts: {
  innerRadius: number;
  outerRadius: number;
  heightScale: number;
  tierHeight: number;
  angularSegs: number;
  radialSegs: number;
  density: number;
  seed: number;
  presetId: StoryPanoramaPresetId;
  tierKind: MountainTierKind;
}): MountainRingBuildResult {
  const {
    innerRadius,
    outerRadius,
    heightScale,
    tierHeight,
    angularSegs,
    radialSegs,
    density,
    seed,
    presetId,
    tierKind,
  } = opts;

  const isMesa = presetId === 'mesaCanyon';
  const isHills = presetId === 'rollingHills';
  const isIsland = presetId === 'islandRing';
  const isHighland = presetId === 'highlandRidges';
  const rng = createSeededRng(Math.round(seed * 97) + (tierKind === 'alpinePeaks' ? 301 : tierKind === 'midRange' ? 173 : 59));

  // Generate individual sculpted 3D mountain peaks around the 360° horizon
  const basePeakCount =
    tierKind === 'alpinePeaks'
      ? Math.round(14 + density * 14)
      : tierKind === 'midRange'
      ? Math.round(12 + density * 14)
      : Math.round(10 + density * 12);

  const peaks: SculptedPeakDef[] = [];
  const baseMaxH =
    (isHills ? 22 : isHighland ? 48 : 42) * Math.max(0.15, tierHeight) * Math.max(0.2, heightScale);

  for (let i = 0; i < basePeakCount; i++) {
    const baseAngle = ((i + 0.5) / basePeakCount) * Math.PI * 2 + (rng() - 0.5) * (Math.PI / basePeakCount) * 1.15;
    // Open natural valleys/gaps when density is lower
    const clusterGate =
      0.5 +
      0.5 * Math.sin(baseAngle * (isIsland ? 3 : 2) + seed * 0.41 + (tierKind === 'midRange' ? 1.7 : 0));
    const skipThreshold = THREE.MathUtils.lerp(0.72, 0.0, THREE.MathUtils.clamp(density, 0, 1));
    if (clusterGate < skipThreshold && rng() > 0.25) continue;

    // Hero spires mixed with medium flanking peaks & broad alpine shoulders (Ref Images 1 & 2)
    const isHeroSpire = tierKind === 'alpinePeaks' && rng() > 0.45;
    const heightJitter = isHeroSpire ? 0.88 + rng() * 0.28 : 0.46 + rng() * 0.42;
    const summitHeight = baseMaxH * heightJitter;

    peaks.push({
      angle: baseAngle,
      radialPos: 0.36 + rng() * 0.28,
      angularWidth: (0.20 + rng() * 0.16) * (isHills ? 1.35 : 1.0),
      radialWidth: 0.46 + rng() * 0.24,
      summitHeight,
      ridgeCount: isHills ? 3 : 4 + Math.floor(rng() * 3), // 4..6 radiating arête ridges per peak
      ridgePhase: rng() * Math.PI * 2,
      sharpness: isHills ? 0.88 : isHighland || isHeroSpire ? 1.32 : 1.15,
      skew: (rng() - 0.5) * 0.28,
    });

    // Add a natural flanking shoulder ridge beside hero spires so peaks feel sculpted, not isolated cones
    if (isHeroSpire && !isHills) {
      const side = rng() > 0.5 ? 1 : -1;
      peaks.push({
        angle: baseAngle + side * (0.11 + rng() * 0.08),
        radialPos: 0.32 + rng() * 0.32,
        angularWidth: 0.16 + rng() * 0.11,
        radialWidth: 0.40 + rng() * 0.18,
        summitHeight: summitHeight * (0.52 + rng() * 0.22),
        ridgeCount: 3 + Math.floor(rng() * 2),
        ridgePhase: rng() * Math.PI * 2,
        sharpness: 1.18,
        skew: -side * 0.2,
      });
    }
  }

  const radialSpan = Math.max(8, outerRadius - innerRadius);

  const evaluatePoint = (
    angle: number,
    v: number
  ): { y: number; localPeakNormH: number; ridgeCrest: number; gullyCrevice: number } => {
    // Smooth skirt taper at inner (v=0) and outer (v=1) edges so rings sit seamlessly in the terrain/fog
    const edgeEnv =
      v < 0.14
        ? THREE.MathUtils.smoothstep(v, 0, 0.14)
        : v > 0.86
        ? 1.0 - THREE.MathUtils.smoothstep(v, 0.86, 1.0)
        : 1.0;

    let bestH = 0;
    let secondH = 0;
    let bestSummit = 1;
    let bestRidge = 0;
    let bestGully = 0;

    for (let i = 0; i < peaks.length; i++) {
      const p = peaks[i];
      const da = wrapAngleDiff(angle, p.angle);
      if (Math.abs(da) > p.angularWidth * 2.4) continue;
      const dr = v - p.radialPos;
      if (Math.abs(dr) > p.radialWidth * 2.2) continue;

      // Normalized 2D polar coordinates relative to THIS peak's summit
      const nx = (da + dr * p.skew * 0.35) / p.angularWidth;
      const ny = dr / p.radialWidth;
      const dist = Math.hypot(nx, ny);
      if (dist >= 1.55) continue;

      const localTheta = Math.atan2(ny, nx);

      // Sharp radiating arête ridges (Matterhorn pyramidal facets) + craggy rock silhouette noise
      const ridgeWave = Math.cos(localTheta * p.ridgeCount + p.ridgePhase);
      const ridgeCrest = Math.pow(Math.max(0, ridgeWave * 0.5 + 0.5), 1.85);

      // Secondary finer radial erosion gullies carved down the flanks (Ref Image 1!)
      const gullyFreq = p.ridgeCount * 3 + 5;
      const gullyWave = Math.sin(localTheta * gullyFreq + p.ridgePhase * 1.7 + dist * 2.8);
      const gullyCarve = Math.max(0, -gullyWave) * THREE.MathUtils.smoothstep(dist, 0.08, 0.88);

      // High-frequency craggy rock silhouette displacement so ridges look jagged & natural, never smooth cones
      const cragNoise =
        (Math.sin(localTheta * 11 + dist * 9.5 + p.ridgePhase) * 0.5 +
          Math.cos(localTheta * 19 - dist * 13.0 + p.angle * 7) * 0.5) *
        (isHills ? 0.02 : 0.095) *
        THREE.MathUtils.smoothstep(dist, 0.06, 0.72);

      // Effective radial distance pinched outward along ridges & inward along gullies
      const ridgeStretch =
        1.0 +
        (ridgeCrest - 0.35) * (isHills ? 0.1 : 0.36) -
        gullyCarve * (isHills ? 0.04 : 0.15) +
        cragNoise;
      const effDist = dist / Math.max(0.55, ridgeStretch);
      if (effDist >= 1.38) continue;

      let cone = Math.max(0, 1.0 - effDist / 1.38);
      // Concave alpine spire profile with sculpted craggy shoulders
      cone = isHills
        ? cone * cone * (3 - 2 * cone)
        : Math.pow(cone, p.sharpness) * (1.0 - gullyCarve * 0.18 + cragNoise * 0.55);

      if (isMesa) {
        cone = Math.min(0.86, Math.round(cone * 3.8) / 3.8);
      }

      const h = cone * p.summitHeight;
      if (h > bestH) {
        secondH = bestH;
        bestH = h;
        bestSummit = p.summitHeight;
        bestRidge = ridgeCrest * THREE.MathUtils.smoothstep(cone, 0.15, 0.85);
        bestGully = gullyCarve * THREE.MathUtils.smoothstep(cone, 0.08, 0.72);
      } else if (h > secondH) {
        secondH = h;
      }
    }

    // Soft saddle blend between overlapping neighboring peaks so ridges flow organically
    const saddleBoost = secondH > 0.01 ? Math.min(bestH, secondH) * 0.16 : 0;
    const rawY = (bestH + saddleBoost) * edgeEnv;

    // Crucial: normalize height against THIS specific peak's summit so snow wraps around EACH peak individually!
    const localPeakNormH = bestSummit > 0.5 ? THREE.MathUtils.clamp(bestH / bestSummit, 0, 1) : 0;

    return {
      y: rawY,
      localPeakNormH,
      ridgeCrest: THREE.MathUtils.clamp(bestRidge, 0, 1),
      gullyCrevice: THREE.MathUtils.clamp(bestGully, 0, 1),
    };
  };

  const cols = angularSegs + 1;
  const rows = radialSegs + 1;
  const positions = new Float32Array(cols * rows * 3);
  const peakData = new Float32Array(cols * rows * 3); // x=localPeakNormH, y=ridgeCrest, z=gullyCrevice
  const uvs = new Float32Array(cols * rows * 2);
  const indices: number[] = [];

  for (let r = 0; r < rows; r++) {
    const v = r / radialSegs;
    const radius = innerRadius + radialSpan * v;
    const skirtDrop = r === 0 || r === rows - 1 ? 3.2 : 0;

    for (let c = 0; c < cols; c++) {
      const u = c / angularSegs;
      const angle = u * Math.PI * 2;
      const sample = evaluatePoint(angle, v);

      const idx = r * cols + c;
      positions[idx * 3] = Math.cos(angle) * radius;
      positions[idx * 3 + 1] = sample.y - skirtDrop;
      positions[idx * 3 + 2] = Math.sin(angle) * radius;

      peakData[idx * 3] = sample.localPeakNormH;
      peakData[idx * 3 + 1] = sample.ridgeCrest;
      peakData[idx * 3 + 2] = sample.gullyCrevice;

      uvs[idx * 2] = u * 16;
      uvs[idx * 2 + 1] = v * 4;
    }
  }

  for (let r = 0; r < radialSegs; r++) {
    for (let c = 0; c < angularSegs; c++) {
      const a = r * cols + c;
      const b = a + 1;
      const d = (r + 1) * cols + c;
      const e = d + 1;
      indices.push(a, d, b, b, d, e);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setAttribute('aPeakData', new THREE.BufferAttribute(peakData, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();

  const sampleHeight = (angle: number, radius: number): number => {
    const v = (radius - innerRadius) / radialSpan;
    if (v <= 0 || v >= 1) return 0;
    return evaluatePoint(angle, v).y;
  };

  return { geometry: geo, sampleHeight, innerRadius, outerRadius };
}

// ============================================================================
// Sculpted 3D Red-Rock Sandstone Canyon Buttes, Stepped Shelves & Talus Boulders
// ============================================================================

function appendCanyonRockColumn(
  positions: number[],
  uvs: number[],
  peakData: number[],
  cx: number,
  baseY: number,
  cz: number,
  radiusX: number,
  radiusZ: number,
  height: number,
  sides: number,
  tiers: number,
  rng: () => number,
  opts?: {
    topFlatness?: number;
    baseFlare?: number;
    notchDepth?: number;
    skewX?: number;
    skewZ?: number;
    tiltX?: number;
    tiltZ?: number;
  }
): void {
  const topFlatness = opts?.topFlatness ?? 0.52;
  const baseFlare = opts?.baseFlare ?? 1.48;
  const notchDepth = opts?.notchDepth ?? 0.09;
  // Asymmetric base skew: shifts the lower flared base left/right relative to the summit
  const skewX = opts?.skewX ?? 0;
  const skewZ = opts?.skewZ ?? 0;
  const tiltX = opts?.tiltX ?? 0;
  const tiltZ = opts?.tiltZ ?? 0;

  // Per-corner angular irregularity & directional asymmetric shoulder bulge near the base
  const cornerRadii: number[] = [];
  const cornerAngles: number[] = [];
  const phase = rng() * Math.PI * 2;
  const shoulderDir = rng() * Math.PI * 2;
  for (let i = 0; i < sides; i++) {
    const a = (i / sides) * Math.PI * 2 + phase + (rng() - 0.5) * (0.45 / sides);
    cornerAngles.push(a);
    cornerRadii.push(0.76 + rng() * 0.44);
  }

  // Build ring vertices at each strata tier with flared asymmetric base & battered angled walls
  const ringVerts: Array<Array<[number, number, number]>> = [];
  const ringNormH: number[] = [];
  const ringNotchAO: number[] = [];

  for (let t = 0; t <= tiers; t++) {
    const frac = t / tiers;
    // Non-linear battered taper: wide sweeping flare at the base, angled inward toward varied top
    const baseFoot = Math.pow(1.0 - frac, 1.75) * (baseFlare - 1.0);
    const linearTaper = 1.0 - frac * (1.0 - topFlatness);
    const taper = linearTaper + baseFoot;
    const isNotch = t > 0 && t < tiers && t % 2 === 1;
    const strataScale = isNotch ? taper * (1.0 - notchDepth) : taper;
    const y = baseY + frac * height;

    // Skew the broader base asymmetrically away from the summit center
    const baseSkewWeight = Math.pow(1.0 - frac, 1.45);
    const shiftX = skewX * baseSkewWeight + tiltX * frac * height;
    const shiftZ = skewZ * baseSkewWeight + tiltZ * frac * height;

    const ring: Array<[number, number, number]> = [];
    for (let i = 0; i < sides; i++) {
      const a = cornerAngles[i];
      // Asymmetric directional shoulder flare: one side slopes out broader while the other stays steeper
      const asymShoulder = 1.0 + Math.cos(a - shoulderDir) * 0.24 * baseSkewWeight;
      const cr = cornerRadii[i] * asymShoulder * (0.94 + 0.12 * Math.sin(t * 2.1 + i * 1.7 + phase));
      const px = cx + shiftX + Math.cos(a) * radiusX * cr * strataScale;
      const pz = cz + shiftZ + Math.sin(a) * radiusZ * cr * strataScale;
      ring.push([px, y, pz]);
    }
    ringVerts.push(ring);
    ringNormH.push(frac);
    ringNotchAO.push(isNotch ? 0.85 : t === 0 ? 0.55 : 0.12);
  }

  // Beveled mesa/crag cap ring slightly inset & raised
  const topRing = ringVerts[tiers];
  const capRing: Array<[number, number, number]> = [];
  const capCenterX = cx + tiltX * height;
  const capCenterZ = cz + tiltZ * height;
  const capY = baseY + height + Math.min(1.6, height * 0.05);
  for (let i = 0; i < sides; i++) {
    const [tx, , tz] = topRing[i];
    capRing.push([
      capCenterX + (tx - capCenterX) * 0.82,
      capY + (rng() - 0.5) * 0.45,
      capCenterZ + (tz - capCenterZ) * 0.82,
    ]);
  }

  const pushTri = (
    p0: [number, number, number],
    p1: [number, number, number],
    p2: [number, number, number],
    h0: number,
    h1: number,
    h2: number,
    ridge: number,
    ao0: number,
    ao1: number,
    ao2: number
  ) => {
    positions.push(p0[0], p0[1], p0[2], p1[0], p1[1], p1[2], p2[0], p2[1], p2[2]);
    uvs.push(0, h0, 1, h1, 0.5, h2);
    peakData.push(h0, ridge, ao0, h1, ridge, ao1, h2, ridge, ao2);
  };

  // Side faceted strata walls (outward-facing CCW winding so directional sunlight catches every facet!)
  for (let t = 0; t < tiers; t++) {
    const rBot = ringVerts[t];
    const rTop = ringVerts[t + 1];
    const hBot = ringNormH[t];
    const hTop = ringNormH[t + 1];
    const aoBot = ringNotchAO[t];
    const aoTop = ringNotchAO[t + 1];

    for (let i = 0; i < sides; i++) {
      const next = (i + 1) % sides;
      const ridge = i % 2 === 0 ? 0.85 : 0.35;
      pushTri(rBot[i], rTop[i], rBot[next], hBot, hTop, hBot, ridge, aoBot, aoTop, aoBot);
      pushTri(rBot[next], rTop[i], rTop[next], hBot, hTop, hTop, ridge, aoBot, aoTop, aoTop);
    }
  }

  // Beveled shoulder connecting top tier to flat mesa cap (outward-facing)
  for (let i = 0; i < sides; i++) {
    const next = (i + 1) % sides;
    pushTri(topRing[i], capRing[i], topRing[next], 0.96, 1.0, 0.96, 0.95, 0.1, 0.05, 0.1);
    pushTri(topRing[next], capRing[i], capRing[next], 0.96, 1.0, 1.0, 0.95, 0.1, 0.05, 0.05);
  }

  // Flat mesa top cap (upward-facing +Y normal)
  const centerTop: [number, number, number] = [capCenterX, capY + 0.12, capCenterZ];
  for (let i = 0; i < sides; i++) {
    const next = (i + 1) % sides;
    pushTri(centerTop, capRing[next], capRing[i], 1.0, 1.0, 1.0, 0.75, 0.05, 0.08, 0.08);
  }
}

function appendTalusBoulder(
  positions: number[],
  uvs: number[],
  peakData: number[],
  cx: number,
  baseY: number,
  cz: number,
  sx: number,
  sy: number,
  sz: number,
  yaw: number,
  rng: () => number
): void {
  // Chiseled angular sandstone boulder resting on the stepped base shelf
  const cosY = Math.cos(yaw);
  const sinY = Math.sin(yaw);
  const xform = (lx: number, ly: number, lz: number): [number, number, number] => [
    cx + lx * cosY - lz * sinY,
    baseY + ly,
    cz + lx * sinY + lz * cosY,
  ];
  const top: [number, number, number][] = [
    xform(-sx * 0.65, sy, -sz * 0.55),
    xform(sx * 0.72, sy * 0.88, -sz * 0.5),
    xform(sx * 0.58, sy * 0.94, sz * 0.68),
    xform(-sx * 0.6, sy * 0.82, sz * 0.62),
  ];
  const bot: [number, number, number][] = [
    xform(-sx * (0.95 + rng() * 0.15), -0.35, -sz * 0.9),
    xform(sx * (0.98 + rng() * 0.15), -0.35, -sz * 0.88),
    xform(sx * 0.92, -0.35, sz * 0.95),
    xform(-sx * 0.94, -0.35, sz * 0.92),
  ];

  const tri = (a: [number, number, number], b: [number, number, number], c: [number, number, number], ridge: number, ao: number) => {
    positions.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
    uvs.push(0, 0, 1, 0, 0.5, 1);
    peakData.push(0.18, ridge, ao, 0.18, ridge, ao, 0.25, ridge, ao);
  };

  for (let i = 0; i < 4; i++) {
    const n = (i + 1) % 4;
    tri(bot[i], top[i], bot[n], 0.72, 0.45);
    tri(bot[n], top[i], top[n], 0.72, 0.35);
  }
  tri(top[0], top[2], top[1], 0.9, 0.1);
  tri(top[0], top[3], top[2], 0.9, 0.1);
}

function buildCanyonButteRing(opts: {
  innerRadius: number;
  outerRadius: number;
  heightScale: number;
  tierHeight: number;
  density: number;
  seed: number;
  tierKind: MountainTierKind;
}): MountainRingBuildResult {
  const { innerRadius, outerRadius, heightScale, tierHeight, density, seed, tierKind } = opts;
  const rng = createSeededRng(
    Math.round(seed * 131) + (tierKind === 'alpinePeaks' ? 701 : tierKind === 'midRange' ? 409 : 197)
  );

  const positions: number[] = [];
  const uvs: number[] = [];
  const peakData: number[] = [];

  const clusterCount =
    tierKind === 'alpinePeaks'
      ? Math.round(10 + density * 12)
      : tierKind === 'midRange'
      ? Math.round(11 + density * 12)
      : Math.round(9 + density * 10);

  const baseMaxH = 38 * Math.max(0.18, tierHeight) * Math.max(0.25, heightScale);
  const midR = (innerRadius + outerRadius) * 0.5;
  const halfSpan = Math.max(8, (outerRadius - innerRadius) * 0.5);

  const clusterFootprints: Array<{ x: number; z: number; r: number; h: number }> = [];

  for (let c = 0; c < clusterCount; c++) {
    const angle = ((c + 0.5) / clusterCount) * Math.PI * 2 + (rng() - 0.5) * (Math.PI / clusterCount) * 0.95;
    // Leave dramatic open desert canyon vistas & passes between formations
    const gate = 0.5 + 0.5 * Math.sin(angle * 2 + seed * 0.53 + (tierKind === 'midRange' ? 1.5 : 0));
    const skipGate = THREE.MathUtils.lerp(0.68, 0.0, THREE.MathUtils.clamp(density, 0, 1));
    if (gate < skipGate && rng() > 0.25) continue;

    const r = midR + (rng() - 0.5) * halfSpan * 1.15;
    const cx = Math.cos(angle) * r;
    const cz = Math.sin(angle) * r;
    const formationH = baseMaxH * (0.58 + rng() * 0.54);
    const formationR = (13.0 + rng() * 9.0) * Math.sqrt(Math.max(0.45, heightScale)) * (tierKind === 'alpinePeaks' ? 1.28 : 1.04);

    // Horizon tangent vector so asymmetric base skews visibly left or right from the viewer's perspective
    const tangentX = -Math.sin(angle);
    const tangentZ = Math.cos(angle);
    const radialX = Math.cos(angle);
    const radialZ = Math.sin(angle);
    const skewDir = rng() > 0.5 ? 1 : -1;
    const skewAmt = formationR * (0.28 + rng() * 0.36) * skewDir;
    const skewX = tangentX * skewAmt + radialX * (rng() - 0.5) * formationR * 0.22;
    const skewZ = tangentZ * skewAmt + radialZ * (rng() - 0.5) * formationR * 0.22;

    // 1. Broad asymmetric dusty sandstone apron + 2 stepped horizontal rock base shelves (skewed left/right!)
    const shelfH1 = Math.max(2.4, formationH * 0.13);
    const shelfH2 = Math.max(3.0, formationH * 0.21);
    appendCanyonRockColumn(
      positions,
      uvs,
      peakData,
      cx + skewX * 0.55,
      -3.2,
      cz + skewZ * 0.55,
      formationR * 1.65,
      formationR * 1.42,
      shelfH1 + 3.2,
      10,
      2,
      rng,
      {
        topFlatness: 0.78,
        baseFlare: 1.38,
        notchDepth: 0.08,
        skewX: skewX * 0.35,
        skewZ: skewZ * 0.35,
      }
    );
    appendCanyonRockColumn(
      positions,
      uvs,
      peakData,
      cx + skewX * 0.28,
      shelfH1 - 0.6,
      cz + skewZ * 0.28,
      formationR * 1.24,
      formationR * 1.08,
      shelfH2,
      9,
      2,
      rng,
      {
        topFlatness: 0.76,
        baseFlare: 1.32,
        notchDepth: 0.1,
        skewX: skewX * 0.25,
        skewZ: skewZ * 0.25,
      }
    );

    const archetypeRoll = rng();
    const isTwinGate = tierKind !== 'foothill' && archetypeRoll > 0.72;
    const isBroadMesa = archetypeRoll <= 0.38;

    if (isTwinGate) {
      // Twin Monument Canyon Gate (Ref Image 3: two battered, flared-base monoliths framing a narrow pass)
      const sep = formationR * (0.58 + rng() * 0.14);
      for (const side of [-1, 1]) {
        const px = cx + tangentX * side * sep;
        const pz = cz + tangentZ * side * sep;
        const pH = formationH * (0.82 + rng() * 0.26);
        const pR = formationR * (0.44 + rng() * 0.12);
        const towerTopFlat = 0.52 + rng() * 0.24; // varied medium-to-broad flat mesa caps
        appendCanyonRockColumn(positions, uvs, peakData, px, shelfH1, pz, pR, pR * 0.9, pH, 8, 5, rng, {
          topFlatness: towerTopFlat,
          baseFlare: 1.48 + rng() * 0.24,
          notchDepth: 0.1,
          skewX: tangentX * side * pR * 0.35,
          skewZ: tangentZ * side * pR * 0.35,
          tiltX: -tangentX * side * 0.04,
          tiltZ: -tangentZ * side * 0.04,
        });
        // Flanking buttress ribs stepping down the outer flank of each gate tower
        for (let b = 0; b < 4; b++) {
          const ba = (side > 0 ? 0 : Math.PI) + (rng() - 0.5) * 2.2;
          const bx = px + Math.cos(ba) * pR * (0.78 + rng() * 0.38);
          const bz = pz + Math.sin(ba) * pR * (0.78 + rng() * 0.38);
          appendCanyonRockColumn(
            positions,
            uvs,
            peakData,
            bx,
            shelfH1,
            bz,
            pR * (0.48 + rng() * 0.22),
            pR * (0.44 + rng() * 0.18),
            pH * (0.36 + rng() * 0.38),
            7,
            4,
            rng,
            {
              topFlatness: 0.42 + rng() * 0.3,
              baseFlare: 1.45,
              notchDepth: 0.11,
              skewX: Math.cos(ba) * pR * 0.25,
              skewZ: Math.sin(ba) * pR * 0.25,
            }
          );
        }
      }
    } else {
      // Broad Stepped Mesa (Ref Image 2) OR Tapered Cathedral Spire Butte (Ref Image 1)
      // Main summit offset slightly opposite the base skew so the silhouette is authentically asymmetric!
      const mainX = cx - skewX * 0.22;
      const mainZ = cz - skewZ * 0.22;
      const mainR = formationR * (isBroadMesa ? 0.62 + rng() * 0.14 : 0.48 + rng() * 0.12);
      const mainTopFlat = isBroadMesa
        ? 0.58 + rng() * 0.20 // broad flat mesa plateau
        : 0.30 + rng() * 0.20; // tapered craggy spire summit

      appendCanyonRockColumn(positions, uvs, peakData, mainX, shelfH1, mainZ, mainR, mainR * 0.88, formationH, 8, 5, rng, {
        topFlatness: mainTopFlat,
        baseFlare: 1.52 + rng() * 0.28,
        notchDepth: 0.1,
        skewX: skewX * 0.55,
        skewZ: skewZ * 0.55,
        tiltX: (rng() - 0.5) * 0.08,
        tiltZ: (rng() - 0.5) * 0.08,
      });

      // Secondary companion butte/spire tucked asymmetrically toward the skewed flank
      const secX = cx + skewX * 0.65 + radialX * (rng() - 0.5) * mainR * 0.5;
      const secZ = cz + skewZ * 0.65 + radialZ * (rng() - 0.5) * mainR * 0.5;
      appendCanyonRockColumn(
        positions,
        uvs,
        peakData,
        secX,
        shelfH1,
        secZ,
        mainR * (0.68 + rng() * 0.18),
        mainR * (0.62 + rng() * 0.16),
        formationH * (0.64 + rng() * 0.22),
        7,
        5,
        rng,
        {
          topFlatness: 0.38 + rng() * 0.32,
          baseFlare: 1.48 + rng() * 0.25,
          notchDepth: 0.11,
          skewX: skewX * 0.4,
          skewZ: skewZ * 0.4,
        }
      );

      // 5–7 stepped shoulder buttresses biased toward the skewed flank so the base sweeps out asymmetrically
      const buttressCount = tierKind === 'foothill' ? 5 : 7;
      for (let b = 0; b < buttressCount; b++) {
        const ba = (b / buttressCount) * Math.PI * 2 + (rng() - 0.5) * 0.55;
        const bDist = mainR * (0.78 + rng() * 0.58);
        const bx = cx + skewX * 0.35 + Math.cos(ba) * bDist;
        const bz = cz + skewZ * 0.35 + Math.sin(ba) * bDist;
        const bR = mainR * (0.38 + rng() * 0.26);
        const bH = formationH * (0.28 + rng() * 0.44);
        appendCanyonRockColumn(positions, uvs, peakData, bx, shelfH1, bz, bR, bR * 0.86, bH, 6, 4, rng, {
          topFlatness: 0.36 + rng() * 0.34,
          baseFlare: 1.42 + rng() * 0.25,
          notchDepth: 0.12,
          skewX: Math.cos(ba) * bR * 0.35,
          skewZ: Math.sin(ba) * bR * 0.35,
        });
      }
    }

    // 3. Scattered angular talus boulders resting around the asymmetric stepped base shelves
    const boulderCount = 9;
    for (let k = 0; k < boulderCount; k++) {
      const ka = rng() * Math.PI * 2;
      const kDist = formationR * (0.95 + rng() * 0.65);
      const bx = cx + skewX * 0.45 + Math.cos(ka) * kDist;
      const bz = cz + skewZ * 0.45 + Math.sin(ka) * kDist;
      const bs = (1.2 + rng() * 2.1) * Math.sqrt(Math.max(0.5, heightScale));
      appendTalusBoulder(positions, uvs, peakData, bx, shelfH1 * 0.55, bz, bs * 1.25, bs * 0.8, bs * 0.95, rng() * Math.PI * 2, rng);
    }

    clusterFootprints.push({ x: cx + skewX * 0.4, z: cz + skewZ * 0.4, r: formationR * 1.55, h: shelfH1 });
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setAttribute('aPeakData', new THREE.Float32BufferAttribute(peakData, 3));
  geo.computeVertexNormals();

  const sampleHeight = (angle: number, radius: number): number => {
    const wx = Math.cos(angle) * radius;
    const wz = Math.sin(angle) * radius;
    let best = 0;
    for (const fp of clusterFootprints) {
      const d = Math.hypot(wx - fp.x, wz - fp.z);
      if (d < fp.r) {
        best = Math.max(best, fp.h * (1 - d / fp.r));
      }
    }
    return best;
  };

  return { geometry: geo, sampleHeight, innerRadius, outerRadius };
}

// ============================================================================
// Textured Distant Pine & Birch/Oak Tree Prototypes (Ref Images 3 & 4)
// ============================================================================

function buildTexturedPinePrototypeGeometry(): THREE.BufferGeometry {
  // Multi-tiered evergreen pine with tapered bark trunk + 5 sweeping drooping frond skirts
  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];

  let vOffset = 0;
  const nTmp = new THREE.Vector3();

  // 1. Warm brown bark trunk (6-sided tapered cylinder)
  const trunkSegs = 6;
  const trunkBaseR = 0.24;
  const trunkTopR = 0.08;
  const trunkH = 2.6;
  const trunkBaseStart = vOffset;
  for (let i = 0; i <= trunkSegs; i++) {
    const u = i / trunkSegs;
    const a = u * Math.PI * 2;
    const cx = Math.cos(a);
    const sz = Math.sin(a);
    positions.push(cx * trunkBaseR, 0, sz * trunkBaseR);
    normals.push(cx, 0.1, sz);
    uvs.push(u, 0);
    colors.push(0.42, 0.28, 0.17);
    vOffset++;

    positions.push(cx * trunkTopR, trunkH, sz * trunkTopR);
    normals.push(cx, 0.1, sz);
    uvs.push(u, 1);
    colors.push(0.50, 0.34, 0.21);
    vOffset++;
  }
  for (let i = 0; i < trunkSegs; i++) {
    const a = trunkBaseStart + i * 2;
    const b = a + 1;
    const c = a + 2;
    const d = a + 3;
    indices.push(a, c, b, b, c, d);
  }

  // 2. Five sweeping layered evergreen needle tiers with scalloped branch tips
  const tiers = [
    { yBase: 1.05, yMid: 1.65, yTop: 3.15, rad: 1.85, segs: 10, phase: 0.0, shade: 0.78 },
    { yBase: 2.1, yMid: 2.65, yTop: 4.15, rad: 1.56, segs: 10, phase: 0.31, shade: 0.86 },
    { yBase: 3.15, yMid: 3.65, yTop: 5.1, rad: 1.26, segs: 9, phase: 0.62, shade: 0.93 },
    { yBase: 4.15, yMid: 4.55, yTop: 5.95, rad: 0.92, segs: 8, phase: 0.95, shade: 0.98 },
    { yBase: 5.05, yMid: 5.4, yTop: 6.75, rad: 0.54, segs: 7, phase: 1.25, shade: 1.05 },
  ];

  for (const tier of tiers) {
    const apexIdx = vOffset++;
    positions.push(0, tier.yTop, 0);
    normals.push(0, 1, 0);
    uvs.push(0.5, 1.0);
    colors.push(tier.shade * 1.08, tier.shade * 1.12, tier.shade * 0.94);

    const midStart = vOffset;
    for (let i = 0; i <= tier.segs; i++) {
      const u = i / tier.segs;
      const a = u * Math.PI * 2 + tier.phase;
      const frondOut = 0.84 + 0.24 * Math.sin(i * 2.7 + tier.phase * 4);
      const rMid = tier.rad * 0.58 * frondOut;
      const cx = Math.cos(a);
      const sz = Math.sin(a);
      positions.push(cx * rMid, tier.yMid, sz * rMid);
      nTmp.set(cx, 0.72, sz).normalize();
      normals.push(nTmp.x, nTmp.y, nTmp.z);
      uvs.push(u * 2.0, 0.5);
      colors.push(tier.shade * 0.96, tier.shade * 1.02, tier.shade * 0.88);
      vOffset++;
    }

    const outerStart = vOffset;
    for (let i = 0; i <= tier.segs; i++) {
      const u = i / tier.segs;
      const a = u * Math.PI * 2 + tier.phase;
      // Organic drooping & upturned frond tip variation
      const tipJitter = 0.82 + 0.32 * Math.sin(i * 3.1 + tier.phase * 5);
      const rOut = tier.rad * tipJitter;
      const yDrop = tier.yBase + (i % 2 === 0 ? 0.16 : -0.14);
      const cx = Math.cos(a);
      const sz = Math.sin(a);
      positions.push(cx * rOut, yDrop, sz * rOut);
      nTmp.set(cx, 0.45, sz).normalize();
      normals.push(nTmp.x, nTmp.y, nTmp.z);
      uvs.push(u * 2.0, 0.0);
      colors.push(tier.shade * 0.82, tier.shade * 0.92, tier.shade * 0.78);
      vOffset++;
    }

    for (let i = 0; i < tier.segs; i++) {
      indices.push(apexIdx, midStart + i + 1, midStart + i);
      indices.push(midStart + i, midStart + i + 1, outerStart + i);
      indices.push(midStart + i + 1, outerStart + i + 1, outerStart + i);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);
  return geo;
}

function buildTexturedBroadleafPrototypeGeometry(): THREE.BufferGeometry {
  // Birch / Oak distant tree: visible light-grey/warm trunk + 6 overlapping dappled canopy lobes
  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];

  let vOffset = 0;

  // 1. Slender birch/oak trunk
  const trunkSegs = 6;
  const trunkBaseR = 0.24;
  const trunkTopR = 0.11;
  const trunkH = 3.2;
  const trunkStart = vOffset;
  for (let i = 0; i <= trunkSegs; i++) {
    const u = i / trunkSegs;
    const a = u * Math.PI * 2;
    const cx = Math.cos(a);
    const sz = Math.sin(a);
    positions.push(cx * trunkBaseR, 0, sz * trunkBaseR);
    normals.push(cx, 0.08, sz);
    uvs.push(u, 0);
    colors.push(0.68, 0.63, 0.56);
    vOffset++;

    positions.push(cx * trunkTopR, trunkH, sz * trunkTopR);
    normals.push(cx, 0.08, sz);
    uvs.push(u, 1);
    colors.push(0.76, 0.72, 0.65);
    vOffset++;
  }
  for (let i = 0; i < trunkSegs; i++) {
    const a = trunkStart + i * 2;
    const b = a + 1;
    const c = a + 2;
    const d = a + 3;
    indices.push(a, c, b, b, c, d);
  }

  // 2. Multi-lobed leafy birch/oak crown clusters
  const lobes = [
    { cx: 0.0, cy: 4.55, cz: 0.0, rx: 1.75, ry: 1.65, rz: 1.75, shade: 0.96 },
    { cx: 0.95, cy: 3.75, cz: 0.55, rx: 1.32, ry: 1.18, rz: 1.28, shade: 0.88 },
    { cx: -0.92, cy: 3.85, cz: 0.45, rx: 1.28, ry: 1.15, rz: 1.22, shade: 0.90 },
    { cx: 0.25, cy: 3.7, cz: -0.95, rx: 1.35, ry: 1.2, rz: 1.25, shade: 0.84 },
    { cx: -0.45, cy: 5.35, cz: -0.2, rx: 1.25, ry: 1.15, rz: 1.2, shade: 1.08 },
    { cx: 0.55, cy: 5.2, cz: 0.3, rx: 1.12, ry: 1.05, rz: 1.1, shade: 1.05 },
  ];

  const latSegs = 6;
  const lonSegs = 8;
  const nTmp = new THREE.Vector3();

  for (const lobe of lobes) {
    const start = vOffset;
    for (let lat = 0; lat <= latSegs; lat++) {
      const v = lat / latSegs;
      const phi = v * Math.PI;
      const sinPhi = Math.sin(phi);
      const cosPhi = Math.cos(phi);
      for (let lon = 0; lon <= lonSegs; lon++) {
        const u = lon / lonSegs;
        const theta = u * Math.PI * 2;
        const dx = sinPhi * Math.cos(theta);
        const dy = cosPhi;
        const dz = sinPhi * Math.sin(theta);

        // Slight organic leafy bumpiness
        const bump = 0.92 + 0.14 * Math.sin(theta * 3 + phi * 2.5 + lobe.cx * 4);
        positions.push(
          lobe.cx + dx * lobe.rx * bump,
          lobe.cy + dy * lobe.ry * bump,
          lobe.cz + dz * lobe.rz * bump
        );
        nTmp.set(dx, dy * 0.85 + 0.25, dz).normalize();
        normals.push(nTmp.x, nTmp.y, nTmp.z);
        uvs.push(u * 2.0, v * 2.0);

        const topLight = 0.78 + 0.34 * (dy * 0.5 + 0.5);
        colors.push(
          lobe.shade * topLight * 0.95,
          lobe.shade * topLight * 1.04,
          lobe.shade * topLight * 0.86
        );
        vOffset++;
      }
    }
    const stride = lonSegs + 1;
    for (let lat = 0; lat < latSegs; lat++) {
      for (let lon = 0; lon < lonSegs; lon++) {
        const a = start + lat * stride + lon;
        const b = a + 1;
        const c = a + stride;
        const d = c + 1;
        indices.push(a, c, b, b, c, d);
      }
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);
  return geo;
}

// ============================================================================
// StoryPanoramaVistaRig — Multi-Layer Textured Alpine Mountains & Forest Rows
// ============================================================================

const HORIZON_CONIFER_ZERO_TIME = { value: 0 };

interface SceneConiferPrototype {
  sig: string;
  trunkGeo: THREE.BufferGeometry;
  foliageGeo: THREE.BufferGeometry;
  trunkTex: THREE.Texture | null;
  foliageTex: THREE.Texture | null;
  dispose: () => void;
}

interface HorizonConiferRuntime {
  trunkInst: THREE.InstancedMesh;
  foliageInst: THREE.InstancedMesh;
  trunkMat: MeshStandardNodeMaterial;
  foliageMat: MeshStandardNodeMaterial;
  uTintColor: { value: THREE.Color };
  uHasTint: { value: number };
}

function normalizeExtractedPartGeometry(
  mesh: THREE.Mesh,
  mat: THREE.Material | undefined,
  sinkY: number
): THREE.BufferGeometry {
  const cloned = mesh.geometry.clone();
  cloned.applyMatrix4(mesh.matrixWorld);
  if (sinkY > 0) {
    cloned.translate(0, -sinkY, 0);
  }
  const geo = cloned.index ? cloned.toNonIndexed() : cloned;
  if (geo !== cloned) cloned.dispose();

  if (!geo.attributes.normal) {
    geo.computeVertexNormals();
  }
  const posAttr = geo.attributes.position as THREE.BufferAttribute;
  const vCount = posAttr.count;
  if (!geo.attributes.uv) {
    geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(vCount * 2), 2));
  }

  const stdMat = mat as THREE.MeshStandardMaterial | undefined;
  const matColor = stdMat?.color ? stdMat.color.clone() : new THREE.Color('#FFFFFF');
  const hsvShift =
    mat?.userData?.uHsvShift instanceof THREE.Vector3 ? mat.userData.uHsvShift : null;
  if (
    hsvShift &&
    (Math.abs(hsvShift.x) > 1e-4 || Math.abs(hsvShift.y) > 1e-4 || Math.abs(hsvShift.z) > 1e-4)
  ) {
    matColor.offsetHSL(hsvShift.x, hsvShift.y, hsvShift.z);
  }

  const useGeoColors =
    Boolean(geo.attributes.color) &&
    (Boolean(stdMat?.vertexColors) || Boolean(mat?.userData?._vpBakedVertexColors));
  const srcCol = useGeoColors ? (geo.attributes.color as THREE.BufferAttribute) : null;
  const cols = new Float32Array(vCount * 3);
  for (let i = 0; i < vCount; i++) {
    const r = srcCol && i < srcCol.count ? srcCol.getX(i) * matColor.r : matColor.r;
    const g = srcCol && i < srcCol.count ? srcCol.getY(i) * matColor.g : matColor.g;
    const b = srcCol && i < srcCol.count ? srcCol.getZ(i) * matColor.b : matColor.b;
    cols[i * 3] = r;
    cols[i * 3 + 1] = g;
    cols[i * 3 + 2] = b;
  }

  // Keep only the canonical attributes so mergeGeometries never fails on extra attrs (e.g. aHsvShift)
  const clean = new THREE.BufferGeometry();
  clean.setAttribute('position', geo.attributes.position);
  clean.setAttribute('normal', geo.attributes.normal);
  clean.setAttribute('uv', geo.attributes.uv);
  clean.setAttribute('color', new THREE.BufferAttribute(cols, 3));
  geo.dispose();
  return clean;
}

function buildSceneConiferPrototype(
  rawCfg: StylizedCanopyConfig,
  sig: string,
  sceneryTextures?: GameLevel['sceneryTextures']
): SceneConiferPrototype {
  const cfg: StylizedCanopyConfig = {
    ...rawCfg,
    treeType: 'conifer',
    windSway: 0,
  };

  const archetype = buildSingleCanopyTreeGroup(
    cfg,
    'panorama_horizon_conifer_proto',
    'painterlyPBR',
    HORIZON_CONIFER_ZERO_TIME,
    undefined,
    {
      detail: 'forest',
      sceneryTextures,
    }
  );
  archetype.updateMatrixWorld(true);
  const sinkY = (archetype.userData.rootSinkLocal as number | undefined) ?? 0;

  const trunkParts: THREE.BufferGeometry[] = [];
  const foliageParts: THREE.BufferGeometry[] = [];
  const atlas = getTerrainTextureAtlas();
  const pineTexPair = getProceduralPineFrondTextures();
  let trunkTex: THREE.Texture | null = atlas.pineBark;
  let foliageTex: THREE.Texture | null = pineTexPair.map;

  const seenGeos = new Set<THREE.BufferGeometry>();
  const seenMats = new Set<THREE.Material>();

  archetype.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh || !mesh.geometry) return;
    if (mesh.userData?.isShadowProxy || mesh.name === 'ConiferShadowProxy') {
      seenGeos.add(mesh.geometry);
      const pm = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      for (const m of pm) if (m) seenMats.add(m);
      return;
    }

    const mat = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material;
    const stdMat = mat as THREE.MeshStandardMaterial | undefined;
    const isFoliage = mesh.userData?.paintPart === 'leaves';
    const partGeo = normalizeExtractedPartGeometry(mesh, mat, sinkY);

    if (isFoliage) {
      if (stdMat?.map) foliageTex = stdMat.map;
      foliageParts.push(partGeo);
    } else {
      if (stdMat?.map) trunkTex = stdMat.map;
      trunkParts.push(partGeo);
    }

    seenGeos.add(mesh.geometry);
    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    for (const m of mats) if (m) seenMats.add(m);
  });

  // Dispose only the temporary archetype geometries and materials (never shared texture atlases)
  for (const g of seenGeos) g.dispose();
  for (const m of seenMats) m.dispose();

  const mergedTrunk =
    trunkParts.length > 0
      ? mergeGeometries(trunkParts, false) ?? new THREE.BufferGeometry()
      : new THREE.BufferGeometry();
  const mergedFoliage =
    foliageParts.length > 0
      ? mergeGeometries(foliageParts, false) ?? buildTexturedPinePrototypeGeometry()
      : buildTexturedPinePrototypeGeometry();

  for (const g of trunkParts) g.dispose();
  for (const g of foliageParts) g.dispose();

  mergedTrunk.computeBoundingSphere();
  mergedFoliage.computeBoundingSphere();

  return {
    sig,
    trunkGeo: mergedTrunk,
    foliageGeo: mergedFoliage,
    trunkTex,
    foliageTex,
    dispose: () => {
      mergedTrunk.dispose();
      mergedFoliage.dispose();
    },
  };
}

function computeConiferConfigSignature(
  cfg: StylizedCanopyConfig,
  levelKey: string
): string {
  return [
    levelKey,
    cfg.seed,
    cfg.treeType,
    cfg.trunkHeight,
    cfg.trunkThickness,
    cfg.trunkTaper,
    cfg.canopyHeight,
    cfg.coniferTiers,
    cfg.coniferLeavesPerTier,
    cfg.coniferShape,
    cfg.coniferScarcity,
    cfg.coniferDroop,
    cfg.coniferWidth,
    cfg.coniferTopColor,
    cfg.coniferBottomColor,
    cfg.coniferGradientStrength,
    cfg.coniferWholeTopColor,
    cfg.coniferWholeBottomColor,
    cfg.coniferWholeGradientStrength,
    cfg.barkColor,
    cfg.barkStyle,
    cfg.hueShift,
    cfg.saturationShift,
    cfg.valueShift,
    cfg.canopyTexture?.textureId ?? '',
    cfg.barkTexture?.textureId ?? '',
  ].join('|');
}

interface TreeRowRuntime {
  id: string;
  mesh: THREE.InstancedMesh;
  mat: MeshStandardNodeMaterial;
  uRowColor: { value: THREE.Color };
}

export class StoryPanoramaVistaRig {
  public readonly group: THREE.Group;

  private mountainGroup: THREE.Group;
  private mountainMeshes: THREE.Mesh[] = [];
  private treeRowRuntimes: TreeRowRuntime[] = [];
  private horizonConiferRuntime: HorizonConiferRuntime | null = null;
  private sceneConiferProto: SceneConiferPrototype | null = null;
  private cachedConiferLevelRef: GameLevel | null = null;
  private cachedConiferCfg: StylizedCanopyConfig | null = null;
  private cachedConiferSig = '';
  private fogBandMesh: THREE.Mesh;

  private mountainMat: MeshStandardNodeMaterial;
  private fogBandMat: MeshBasicNodeMaterial;

  private uMountainColor = uniform(new THREE.Color('#5A6773'));
  private uFoothillGreen = uniform(new THREE.Color('#466838'));
  private uSnowColor = uniform(new THREE.Color('#F1F6FB'));
  private uSnowEnabled = uniform(1.0);
  private uSnowAmount = uniform(0.62);
  private uRockTexStrength = uniform(1.0);
  private uSnowTexStrength = uniform(1.0);
  private uIsCanyon = uniform(0.0);
  private uFadeColor = uniform(new THREE.Color('#B5D0E3'));
  private uDistanceFade = uniform(0.56);
  private uFadeFalloff = uniform(1.05);
  private uHorizonFog = uniform(0.46);
  private uBaseY = uniform(-3.5);
  private uFadeStart = uniform(60.0);
  private uFadeEnd = uniform(250.0);

  private builtSignature = '';
  private pineProtoGeo: THREE.BufferGeometry;
  private broadleafProtoGeo: THREE.BufferGeometry;

  constructor() {
    this.group = new THREE.Group();
    this.group.name = 'StoryPanoramaVistaRig';
    this.group.visible = false;

    this.mountainGroup = new THREE.Group();
    this.mountainGroup.name = 'StoryPanoramaMountains';
    this.group.add(this.mountainGroup);

    this.pineProtoGeo = buildTexturedPinePrototypeGeometry();
    this.broadleafProtoGeo = buildTexturedBroadleafPrototypeGeometry();

    const { rockTex, sandstoneTex, snowTex } = getVistaTextures();

    // TSL Sculpted Mountain Material:
    // - Triplanar world-space craggy granite rock texture + erosion gullies
    // - Lush alpine mossy foothills transitioning naturally into rock
    // - Individual 3D peak-wrapped wind-swept textured snow (never a flat blurred strip!)
    this.mountainMat = new MeshStandardNodeMaterial({
      color: '#FFFFFF',
      roughness: 0.9,
      metalness: 0.0,
      side: THREE.DoubleSide,
    });

    const peakDataAttr = attribute('aPeakData', 'vec3'); // x=localPeakNormH, y=ridgeCrest, z=gullyCrevice

    this.mountainMat.colorNode = (() => {
      const wp = positionWorld;
      const dist = length(wp.xz);
      const distNorm = clamp(
        dist.sub(this.uFadeStart).div(max(float(16.0), this.uFadeEnd.sub(this.uFadeStart))),
        0.0,
        1.0
      );
      const fadeCurve = pow(distNorm, clamp(this.uFadeFalloff, 0.25, 2.2));
      const atmosFade = clamp(fadeCurve.mul(this.uDistanceFade).mul(1.05), 0.0, 0.94);

      const relH = wp.y.sub(this.uBaseY);
      const localPeakNormH = peakDataAttr.x;
      const ridgeCrest = peakDataAttr.y;
      const gullyCrevice = peakDataAttr.z;

      // Multi-scale world-space triplanar-style rock texture sampling (zero stretching on cliffs)
      const uvRockXZ = wp.xz.mul(0.055);
      const uvRockSide = vec2(wp.x.add(wp.z).mul(0.048), wp.y.mul(0.075));
      const steepness = clamp(float(1.0).sub(normalWorld.y), 0.0, 1.0);

      const rockFlat = texture(rockTex, uvRockXZ).rgb;
      const rockCliff = texture(rockTex, uvRockSide).rgb;
      const rockDetail = texture(rockTex, uvRockSide.mul(2.9).add(vec2(0.31, 0.17))).rgb;
      const rawRockTex = mix(rockFlat, rockCliff, smoothstep(0.18, 0.65, steepness));
      // Boost craggy micro-contrast so rock ribs & strata read crisply even from afar
      const contrastedRock = clamp(rawRockTex.sub(0.5).mul(1.45).add(0.52), 0.16, 1.15);
      const combinedRock = mix(
        vec3(0.82, 0.82, 0.84),
        contrastedRock.mul(rockDetail.mul(0.55).add(0.62)),
        clamp(this.uRockTexStrength, 0.0, 1.5)
      );

      // Darken deep erosion gullies & highlight sharp sunlit craggy ridges
      const gullyShadow = float(1.0).sub(gullyCrevice.mul(0.45));
      const ridgeHighlight = float(1.0).add(ridgeCrest.mul(0.28));
      const valleyAO = smoothstep(float(-2.0), float(18.0), relH).mul(0.28).add(0.72);
      const craggyRockCol = combinedRock
        .mul(this.uMountainColor)
        .mul(gullyShadow)
        .mul(ridgeHighlight)
        .mul(valleyAO);

      // Lush mossy alpine foothills on lower gentle slopes (Ref Image 1)
      const foothillAltMask = float(1.0).sub(smoothstep(float(6.0), float(26.0), relH));
      const foothillPeakMask = float(1.0).sub(smoothstep(float(0.36), float(0.74), localPeakNormH));
      const foothillSlopeMask = smoothstep(0.42, 0.80, normalWorld.y);
      const mossTexVar = contrastedRock.g.mul(0.55).add(0.62);
      const foothillCol = this.uFoothillGreen.mul(mossTexVar).mul(gullyShadow.mul(0.78).add(0.22));
      const foothillBlend = clamp(
        foothillAltMask.mul(0.65).add(foothillPeakMask.mul(0.55)).mul(foothillSlopeMask),
        0.0,
        0.90
      );
      const rockAndFoothillCol = mix(craggyRockCol, foothillCol, foothillBlend);

      // Individual 3D Peak-Wrapped Textured Snow (Ref Images 1 & 2):
      // Sample wind-swept snow texture at two scales in 3D space so snow wraps realistically around each peak
      const uvSnowMacro = vec2(wp.x.add(wp.z.mul(0.7)).mul(0.036), wp.y.mul(0.062));
      const uvSnowFine = wp.xz.mul(0.11).add(vec2(wp.y.mul(0.05), wp.y.mul(-0.04)));
      const snowSampleA = texture(snowTex, uvSnowMacro);
      const snowSampleB = texture(snowTex, uvSnowFine);

      const snowRelief = mix(
        float(0.95),
        snowSampleA.r.mul(0.6).add(snowSampleB.r.mul(0.4)).mul(1.08),
        clamp(this.uSnowTexStrength, 0.0, 1.5)
      );
      const snowBreakup = snowSampleA.g.mul(0.55).add(snowSampleB.g.mul(0.45));
      const snowDriftShade = snowSampleA.b;

      // Snowline wraps down from EACH individual peak's summit (localPeakNormH = 1.0 at summit)
      // plus clings deeper into carved couloirs/gullies while exposing sheer granite arête ribs!
      const snowThreshold = mix(float(0.90), float(0.24), clamp(this.uSnowAmount, 0.0, 1.0));
      const breakupWarp = snowBreakup.sub(0.5).mul(0.38).mul(clamp(this.uSnowTexStrength, 0.25, 1.5));
      const effectivePeakPos = localPeakNormH
        .add(gullyCrevice.mul(0.24))
        .sub(ridgeCrest.mul(0.20))
        .add(breakupWarp);

      // Crisp textured snowline transition (jagged snowy tongues & rocky patches, never a blurry strip!)
      const peakWrapMask = smoothstep(snowThreshold.sub(0.06), snowThreshold.add(0.06), effectivePeakPos);

      // Slope-dependent snow cling tuned for steep Matterhorn-style alpine faces:
      // sheer rock veins poke through while upper flanks & ledges wrap in bright 3D textured snow
      const slopeCling = smoothstep(0.12, 0.56, normalWorld.y.add(snowBreakup.sub(0.46).mul(0.32)));
      const summitCapBoost = smoothstep(0.72, 0.96, localPeakNormH).mul(0.58);
      const altSnowGate = smoothstep(float(5.0), float(15.0), relH);
      const snowMask = clamp(
        peakWrapMask
          .mul(clamp(slopeCling.add(summitCapBoost), 0.0, 1.0))
          .mul(altSnowGate)
          .mul(this.uSnowEnabled),
        0.0,
        0.98
      );

      // 3D Snow shading: crisp sunlit alpine white vs cool glacial sky-blue shadows in drifts & shaded faces
      const sunFacing = clamp(normalWorld.x.mul(0.62).add(normalWorld.y.mul(0.58)).add(normalWorld.z.mul(0.38)), 0.0, 1.0);
      const coolShadowTint = vec3(0.54, 0.69, 0.86);
      const snowLitCol = mix(
        coolShadowTint.mul(this.uSnowColor),
        this.uSnowColor.mul(1.12),
        clamp(sunFacing.mul(0.78).add(snowDriftShade.mul(0.32)), 0.14, 1.0)
      ).mul(snowRelief);

      // Crisp dark rocky scree edge where snow patches meet exposed granite
      const snowEdge = snowMask.mul(float(1.0).sub(snowMask)).mul(4.0);
      const alpineSurfaceCol = mix(rockAndFoothillCol, snowLitCol, snowMask).mul(
        float(1.0).sub(snowEdge.mul(0.22))
      );

      // Red-Rock Sandstone Canyon Shading (when uIsCanyon > 0.5):
      // Warm terracotta horizontal sedimentary strata on sunlit faceted walls + dusty ochre sand on flat mesa tops & ledges
      const uvStrata = vec2(wp.x.add(wp.z.mul(0.75)).mul(0.024), wp.y.mul(0.042));
      const uvStrataFine = vec2(wp.x.sub(wp.z).mul(0.06), wp.y.mul(0.11));
      const strataA = texture(sandstoneTex, uvStrata).rgb;
      const strataB = texture(sandstoneTex, uvStrataFine).rgb;
      const strataTex = mix(
        vec3(0.95, 0.92, 0.88),
        strataA.mul(strataB.mul(0.32).add(0.78)),
        clamp(this.uRockTexStrength, 0.0, 1.25)
      );
      const canyonFaceLight = clamp(
        normalWorld.x.mul(0.45).add(normalWorld.y.mul(0.42)).add(normalWorld.z.mul(0.35)),
        -0.25,
        1.0
      );
      const canyonCreviceShadow = float(1.0).sub(gullyCrevice.mul(0.28));
      const canyonEdgeWarmth = float(1.0).add(ridgeCrest.mul(0.18));
      const canyonWallCol = strataTex
        .mul(this.uMountainColor)
        .mul(canyonCreviceShadow)
        .mul(canyonEdgeWarmth)
        .mul(canyonFaceLight.mul(0.38).add(0.95));

      // Warm dusty ochre sand settles on upward-facing flat mesa caps & stepped base shelves
      const flatLedgeMask = smoothstep(0.62, 0.90, normalWorld.y);
      const dustySandCol = strataB.mul(0.25).add(0.84).mul(this.uFoothillGreen).mul(canyonCreviceShadow.mul(0.25).add(0.8));
      const canyonSurfaceCol = mix(canyonWallCol, dustySandCol, flatLedgeMask.mul(0.76));

      const surfaceCol = mix(alpineSurfaceCol, canyonSurfaceCol, this.uIsCanyon);

      // Low-lying valley mist hugging the mountain bases
      const baseMist = float(1.0)
        .sub(smoothstep(float(0.0), float(18.0), relH))
        .mul(this.uHorizonFog)
        .mul(0.82);
      const misted = mix(surfaceCol, this.uFadeColor, clamp(baseMist, 0.0, 0.9));

      return mix(misted, this.uFadeColor, atmosFade);
    })();

    // Soft curved horizon valley fog skirt
    const fogGeo = new THREE.CylinderGeometry(1.0, 1.0, 34, 64, 1, true);
    this.fogBandMat = new MeshBasicNodeMaterial({
      color: '#FFFFFF',
      transparent: true,
      depthWrite: false,
      side: THREE.BackSide,
    });
    this.fogBandMat.colorNode = vec4(
      this.uFadeColor,
      pow(float(1.0).sub(clamp(uv().y, 0.0, 1.0)), 1.65).mul(this.uHorizonFog).mul(0.56)
    );
    this.fogBandMesh = new THREE.Mesh(fogGeo, this.fogBandMat);
    this.fogBandMesh.name = 'StoryPanoramaFogBand';
    this.fogBandMesh.renderOrder = 1;
    this.group.add(this.fogBandMesh);
  }

  private createTreeRowMaterial(species: 'pine' | 'birchOak', colorHex: string): {
    mat: MeshStandardNodeMaterial;
    uRowColor: { value: THREE.Color };
  } {
    const { pineTex, broadleafTex } = getVistaTextures();
    const foliageTex = species === 'birchOak' ? broadleafTex : pineTex;
    const uRowColor = uniform(new THREE.Color(colorHex));

    const mat = new MeshStandardNodeMaterial({
      color: '#FFFFFF',
      roughness: 0.86,
      metalness: 0.0,
    });

    mat.colorNode = (() => {
      const wp = positionWorld;
      const dist = length(wp.xz);
      const distNorm = clamp(
        dist.sub(this.uFadeStart.mul(0.95)).div(max(float(16.0), this.uFadeEnd.sub(this.uFadeStart))),
        0.0,
        1.0
      );
      const fadeCurve = pow(distNorm, clamp(this.uFadeFalloff, 0.25, 2.2));
      const atmosFade = clamp(fadeCurve.mul(this.uDistanceFade).mul(0.94), 0.0, 0.88);

      // Textured needles / dappled birch-oak leaves + trunk preservation
      const vCol = vertexColor().rgb;
      const texCol = texture(foliageTex, uv()).rgb;
      const isCrown = smoothstep(float(0.85), float(1.75), positionLocal.y);
      const crownShade = smoothstep(float(0.0), float(6.5), positionLocal.y).mul(0.32).add(0.68);
      // Subtle per-tree world-space hue/brightness dapple so forest rows feel richly alive
      const worldDapple = sin(wp.x.mul(0.37).add(wp.z.mul(0.29))).mul(0.10).add(0.96);

      const trunkCol = vCol.mul(0.92);
      const foliageCol = texCol.mul(vCol).mul(uRowColor).mul(crownShade).mul(worldDapple).mul(1.22);
      const baseCol = mix(trunkCol, foliageCol, isCrown);

      const relH = wp.y.sub(this.uBaseY);
      const valleyMist = float(1.0)
        .sub(smoothstep(float(0.0), float(11.0), relH))
        .mul(this.uHorizonFog)
        .mul(0.72);
      const misted = mix(baseCol, this.uFadeColor, clamp(valleyMist, 0.0, 0.85));
      return mix(misted, this.uFadeColor, atmosFade);
    })();

    return { mat, uRowColor };
  }

  private createHorizonConiferMaterial(
    part: 'trunk' | 'foliage',
    mapTex: THREE.Texture | null,
    tintHex: string
  ): {
    mat: MeshStandardNodeMaterial;
    uTintColor: { value: THREE.Color };
    uHasTint: { value: number };
  } {
    const hasTint = Boolean(tintHex && tintHex.trim().length > 0);
    const uTintColor = uniform(new THREE.Color(hasTint ? tintHex : '#FFFFFF'));
    const uHasTint = uniform(hasTint ? 1.0 : 0.0);

    const mat = new MeshStandardNodeMaterial({
      color: '#FFFFFF',
      roughness: part === 'trunk' ? 0.9 : 0.86,
      metalness: 0.0,
      envMapIntensity: 0.34,
    });

    mat.colorNode = (() => {
      const wp = positionWorld;
      const dist = length(wp.xz);
      const distNorm = clamp(
        dist.sub(this.uFadeStart.mul(0.95)).div(max(float(16.0), this.uFadeEnd.sub(this.uFadeStart))),
        0.0,
        1.0
      );
      const fadeCurve = pow(distNorm, clamp(this.uFadeFalloff, 0.25, 2.2));
      const atmosFade = clamp(fadeCurve.mul(this.uDistanceFade).mul(0.94), 0.0, 0.88);

      const vCol = vertexColor().rgb;
      let baseCol = mapTex ? texture(mapTex, uv()).rgb.mul(vCol) : vCol;

      if (part === 'foliage') {
        const worldDapple = sin(wp.x.mul(0.31).add(wp.z.mul(0.27))).mul(0.08).add(0.96);
        const lum = baseCol.r.mul(0.299).add(baseCol.g.mul(0.587)).add(baseCol.b.mul(0.114));
        const tinted = uTintColor.mul(lum.mul(1.85).add(0.22));
        baseCol = mix(baseCol, tinted, uHasTint).mul(worldDapple);
      }

      const relH = wp.y.sub(this.uBaseY);
      const valleyMist = float(1.0)
        .sub(smoothstep(float(0.0), float(10.0), relH))
        .mul(this.uHorizonFog)
        .mul(0.62);
      const misted = mix(baseCol, this.uFadeColor, clamp(valleyMist, 0.0, 0.82));
      return mix(misted, this.uFadeColor, atmosFade);
    })();

    return { mat, uTintColor, uHasTint };
  }

  private ensureSceneConiferPrototype(level?: GameLevel | null): SceneConiferPrototype {
    const levelRef = level ?? null;
    if (levelRef !== this.cachedConiferLevelRef || !this.cachedConiferCfg) {
      this.cachedConiferLevelRef = levelRef;
      const resolved = levelRef ? resolveEffectiveVistaTreeConfig(levelRef, 'conifer') : null;
      this.cachedConiferCfg = resolved ?? createDefaultSpeciesConfig('conifer', { windSway: 0 });
      this.cachedConiferSig = computeConiferConfigSignature(
        this.cachedConiferCfg,
        levelRef?.id ?? 'default'
      );
    }

    if (this.sceneConiferProto && this.sceneConiferProto.sig === this.cachedConiferSig) {
      return this.sceneConiferProto;
    }

    if (this.sceneConiferProto) {
      this.sceneConiferProto.dispose();
      this.sceneConiferProto = null;
    }

    try {
      this.sceneConiferProto = buildSceneConiferPrototype(
        this.cachedConiferCfg,
        this.cachedConiferSig,
        levelRef?.sceneryTextures
      );
    } catch {
      const fallbackTrunk = new THREE.BufferGeometry();
      const fallbackFoliage = buildTexturedPinePrototypeGeometry();
      this.sceneConiferProto = {
        sig: this.cachedConiferSig,
        trunkGeo: fallbackTrunk,
        foliageGeo: fallbackFoliage,
        trunkTex: null,
        foliageTex: getVistaTextures().pineTex,
        dispose: () => {
          fallbackTrunk.dispose();
          fallbackFoliage.dispose();
        },
      };
    }

    return this.sceneConiferProto;
  }

  public update(
    rawCfg: StoryPanoramaVistaSettings | undefined,
    fallbackHazeHex: string,
    cameraPos?: THREE.Vector3,
    level?: GameLevel | null
  ): void {
    if (!rawCfg || !rawCfg.enabled || rawCfg.presetId === 'off') {
      this.group.visible = false;
      return;
    }
    const cfg = createDefaultStoryPanoramaVista(rawCfg);
    this.group.visible = true;

    const fadeHex = cfg.fadeColor?.trim() || fallbackHazeHex || '#A8C4D8';
    this.uMountainColor.value.set(cfg.mountainColor);
    this.uFoothillGreen.value.set(cfg.foothillGreenTint ?? '#466838');
    this.uSnowColor.value.set(cfg.snowColor);
    this.uSnowEnabled.value = cfg.snowCapped ? 1.0 : 0.0;
    this.uSnowAmount.value = THREE.MathUtils.clamp(cfg.snowAmount, 0, 1);
    this.uRockTexStrength.value = THREE.MathUtils.clamp(cfg.rockTextureStrength ?? 1.0, 0, 1.5);
    this.uSnowTexStrength.value = THREE.MathUtils.clamp(cfg.snowTextureStrength ?? 1.0, 0, 1.5);
    this.uIsCanyon.value = cfg.presetId === 'mesaCanyon' ? 1.0 : 0.0;
    this.uFadeColor.value.set(fadeHex);
    this.uDistanceFade.value = THREE.MathUtils.clamp(cfg.distanceFade, 0, 1);
    this.uFadeFalloff.value = THREE.MathUtils.clamp(cfg.fadeFalloff, 0.25, 2.2);
    this.uHorizonFog.value = THREE.MathUtils.clamp(cfg.horizonFog, 0, 1);
    this.uBaseY.value = cfg.elevationY;

    const dist = THREE.MathUtils.clamp(cfg.distance, 42, 420);
    this.uFadeStart.value = dist * 0.55;
    this.uFadeEnd.value = dist * 2.25;

    // Live zero-rebuild rotation & vertical elevation
    this.group.position.set(
      cameraPos ? cameraPos.x * 0.08 : 0,
      cfg.elevationY,
      cameraPos ? cameraPos.z * 0.08 : 0
    );
    this.mountainGroup.rotation.y = THREE.MathUtils.degToRad(cfg.rotationDeg);

    // Position soft fog skirt snugly around the foothill valley
    const fogRadius = dist * 1.15;
    this.fogBandMesh.scale.set(fogRadius, 1.0, fogRadius);
    this.fogBandMesh.position.y = 14;
    this.fogBandMesh.visible = cfg.horizonFog > 0.01;

    // Live zero-rebuild per-row tree color updates
    const rows = cfg.treeRows ?? DEFAULT_STORY_PANORAMA_TREE_ROWS;
    for (const rt of this.treeRowRuntimes) {
      const matched = rows.find((r) => r.id === rt.id);
      if (matched) {
        rt.uRowColor.value.set(matched.color || cfg.treeColor);
      }
    }

    const ml = cfg.mountainLayers ?? DEFAULT_STORY_PANORAMA_MOUNTAIN_LAYERS;
    const hc: StoryPanoramaHorizonConiferLayerConfig =
      ml.horizonConifers ?? DEFAULT_STORY_PANORAMA_MOUNTAIN_LAYERS.horizonConifers;

    // Live zero-rebuild tint update for the 4th horizon conifer layer
    if (this.horizonConiferRuntime) {
      const hasTint = Boolean(hc.color && hc.color.trim().length > 0);
      this.horizonConiferRuntime.uHasTint.value = hasTint ? 1.0 : 0.0;
      if (hasTint) {
        this.horizonConiferRuntime.uTintColor.value.set(hc.color);
      }
    }

    // Track active scene conifer config signature without calling localStorage every frame
    if ((level ?? null) !== this.cachedConiferLevelRef || !this.cachedConiferCfg) {
      this.cachedConiferLevelRef = level ?? null;
      const resolved = level ? resolveEffectiveVistaTreeConfig(level, 'conifer') : null;
      this.cachedConiferCfg = resolved ?? createDefaultSpeciesConfig('conifer', { windSway: 0 });
      this.cachedConiferSig = computeConiferConfigSignature(
        this.cachedConiferCfg,
        level?.id ?? 'default'
      );
    }

    // Build structural signature covering all 4 vista layers & tree rows
    const mlSig = (l: StoryPanoramaMountainLayerConfig) =>
      `${l.enabled ? 1 : 0}:${l.depth.toFixed(2)}:${l.spread.toFixed(2)}:${l.height.toFixed(2)}`;
    const hcSig = `${mlSig(hc)}:${(hc.density ?? 0.85).toFixed(2)}:${this.cachedConiferSig}`;
    const trSig = rows
      .map(
        (r) =>
          `${r.id}:${r.enabled ? 1 : 0}:${r.species}:${r.depth.toFixed(2)}:${r.spread.toFixed(2)}:${r.density.toFixed(2)}:${r.scale.toFixed(2)}`
      )
      .join(',');

    const sig = `${cfg.presetId}|${cfg.seed}|${Math.round(dist)}|${Math.round(cfg.elevationY * 10)}|${cfg.mountainScale.toFixed(2)}|${cfg.mountainDensity.toFixed(2)}|${cfg.treeDensity.toFixed(2)}|${cfg.treeScale.toFixed(2)}|${hcSig}|${mlSig(ml.foothill)}|${mlSig(ml.midRange)}|${mlSig(ml.alpinePeaks)}|${trSig}`;
    if (sig !== this.builtSignature) {
      this.builtSignature = sig;
      this.rebuildGeometry(cfg, dist, level);
    }
  }

  private clearBuiltMeshes(): void {
    for (const m of this.mountainMeshes) {
      this.mountainGroup.remove(m);
      m.geometry.dispose();
    }
    this.mountainMeshes = [];

    for (const rt of this.treeRowRuntimes) {
      this.mountainGroup.remove(rt.mesh);
      rt.mesh.dispose();
      rt.mat.dispose();
    }
    this.treeRowRuntimes = [];

    if (this.horizonConiferRuntime) {
      this.mountainGroup.remove(this.horizonConiferRuntime.trunkInst);
      this.mountainGroup.remove(this.horizonConiferRuntime.foliageInst);
      this.horizonConiferRuntime.trunkInst.dispose();
      this.horizonConiferRuntime.foliageInst.dispose();
      this.horizonConiferRuntime.trunkMat.dispose();
      this.horizonConiferRuntime.foliageMat.dispose();
      this.horizonConiferRuntime = null;
    }
  }

  private rebuildGeometry(
    cfg: StoryPanoramaVistaSettings,
    dist: number,
    level?: GameLevel | null
  ): void {
    this.clearBuiltMeshes();

    const ml = cfg.mountainLayers ?? DEFAULT_STORY_PANORAMA_MOUNTAIN_LAYERS;
    const builtRings: MountainRingBuildResult[] = [];

    if (cfg.mountainDensity > 0.02) {
      const tiers: Array<{
        kind: MountainTierKind;
        name: string;
        layer: StoryPanoramaMountainLayerConfig;
        baseBandWidth: number;
        seedOffset: number;
        angularSegs: number;
        radialSegs: number;
      }> = [
        {
          kind: 'foothill',
          name: 'StoryPanoramaFoothills',
          layer: ml.foothill,
          baseBandWidth: 0.36,
          seedOffset: 23.1,
          angularSegs: 168,
          radialSegs: 16,
        },
        {
          kind: 'midRange',
          name: 'StoryPanoramaMidPeaks',
          layer: ml.midRange,
          baseBandWidth: 0.48,
          seedOffset: 11.7,
          angularSegs: 192,
          radialSegs: 20,
        },
        {
          kind: 'alpinePeaks',
          name: 'StoryPanoramaAlpineSpires',
          layer: ml.alpinePeaks,
          baseBandWidth: 0.62,
          seedOffset: 0.0,
          angularSegs: 216,
          radialSegs: 24,
        },
      ];

      for (const t of tiers) {
        if (!t.layer.enabled) continue;
        const centerR = dist * THREE.MathUtils.clamp(t.layer.depth, 0.45, 2.4);
        const halfBand = dist * t.baseBandWidth * THREE.MathUtils.clamp(t.layer.spread, 0.3, 2.2) * 0.5;
        const innerR = Math.max(28, centerR - halfBand);
        const outerR = Math.max(innerR + 14, centerR + halfBand);

        const built =
          cfg.presetId === 'mesaCanyon'
            ? buildCanyonButteRing({
                innerRadius: innerR,
                outerRadius: outerR,
                heightScale: cfg.mountainScale,
                tierHeight: t.layer.height,
                density: cfg.mountainDensity,
                seed: cfg.seed + t.seedOffset,
                tierKind: t.kind,
              })
            : buildSculptedMountainRing({
                innerRadius: innerR,
                outerRadius: outerR,
                heightScale: cfg.mountainScale,
                tierHeight: t.layer.height,
                angularSegs: t.angularSegs,
                radialSegs: t.radialSegs,
                density: cfg.mountainDensity,
                seed: cfg.seed + t.seedOffset,
                presetId: cfg.presetId,
                tierKind: t.kind,
              });
        builtRings.push(built);

        const mesh = new THREE.Mesh(built.geometry, this.mountainMat);
        mesh.name = t.name;
        mesh.castShadow = false;
        mesh.receiveShadow = false;
        this.mountainGroup.add(mesh);
        this.mountainMeshes.push(mesh);
      }
    }

    // Helper to seat distant trees accurately onto the multi-layered foothills & slopes
    const sampleGroundY = (angle: number, radius: number): number => {
      let maxH = 0;
      for (const ring of builtRings) {
        if (radius >= ring.innerRadius && radius <= ring.outerRadius) {
          const h = ring.sampleHeight(angle, radius);
          if (h > maxH) maxH = h;
        }
      }
      return maxH;
    };

    // Multi-row distant forest bands (Pine & Birch/Oak) at independent depths, spreads & heights
    const rows: StoryPanoramaTreeRowConfig[] = cfg.treeRows ?? DEFAULT_STORY_PANORAMA_TREE_ROWS;
    const globalTreeDensity = THREE.MathUtils.clamp(cfg.treeDensity, 0, 1);
    const globalTreeScale = THREE.MathUtils.clamp(cfg.treeScale, 0.4, 2.2);

    rows.forEach((row, rowIdx) => {
      if (!row.enabled) return;
      const effectiveDensity = THREE.MathUtils.clamp(row.density * Math.max(0.25, globalTreeDensity), 0, 1);
      const treeCount = Math.round(effectiveDensity * 185);
      if (treeCount <= 0) return;

      const rng = createSeededRng(cfg.seed + 911 + rowIdx * 233);
      const protoGeo = row.species === 'birchOak' ? this.broadleafProtoGeo : this.pineProtoGeo;
      const { mat, uRowColor } = this.createTreeRowMaterial(row.species, row.color || cfg.treeColor);

      const inst = new THREE.InstancedMesh(protoGeo, mat, treeCount);
      inst.name = `StoryPanoramaTrees_${row.id}`;
      inst.castShadow = false;
      inst.receiveShadow = false;

      const dummy = new THREE.Object3D();
      const centerR = dist * THREE.MathUtils.clamp(row.depth, 0.4, 2.4);
      const bandWidth = dist * 0.32 * THREE.MathUtils.clamp(row.spread, 0.15, 2.0);
      const minR = Math.max(24, centerR - bandWidth * 0.5);
      const baseScale = THREE.MathUtils.clamp(row.scale, 0.4, 2.4) * globalTreeScale * (dist / 125);
      const isBackPeakRow = row.depth >= 1.12;
      // Strict dry-land threshold above water surface so zero trees ever stand in the water!
      const minDryLocalY = Math.max(2.1, IslandTerrain.waterLevel - cfg.elevationY + 0.55);
      const maxTimberlineY = 38 * cfg.mountainScale;

      let placedCount = 0;
      for (let i = 0; i < treeCount; i++) {
        let angle = (i / treeCount) * Math.PI * 2 + (rng() - 0.5) * (Math.PI / treeCount) * 1.6;
        let r = minR + rng() * bandWidth;
        let terrainY = sampleGroundY(angle, r);

        const isValidSpot = (y: number) =>
          y >= minDryLocalY && (!isBackPeakRow || y <= maxTimberlineY);

        if (!isValidSpot(terrainY)) {
          for (let attempt = 0; attempt < 8; attempt++) {
            const tryAngle = angle + (rng() - 0.5) * 0.22;
            const tryR = minR + rng() * bandWidth;
            const tryY = sampleGroundY(tryAngle, tryR);
            if (isValidSpot(tryY)) {
              angle = tryAngle;
              r = tryR;
              terrainY = tryY;
              break;
            }
          }
        }

        // Skip placing any tree that still lands in water or an open valley gap
        if (!isValidSpot(terrainY)) continue;

        const s = baseScale * (0.74 + rng() * 0.62);
        const yPos = terrainY - 0.55;

        dummy.position.set(Math.cos(angle) * r, yPos, Math.sin(angle) * r);
        dummy.rotation.set(
          (rng() - 0.5) * 0.06,
          rng() * Math.PI * 2,
          (rng() - 0.5) * 0.06
        );
        dummy.scale.set(
          s * (0.85 + rng() * 0.3),
          s * (0.82 + rng() * 0.44),
          s * (0.85 + rng() * 0.3)
        );
        dummy.updateMatrix();
        inst.setMatrixAt(placedCount++, dummy.matrix);
      }

      if (placedCount === 0) {
        inst.dispose();
        mat.dispose();
        return;
      }
      inst.count = placedCount;

      inst.instanceMatrix.needsUpdate = true;
      inst.computeBoundingSphere();
      this.mountainGroup.add(inst);
      this.treeRowRuntimes.push({ id: row.id, mesh: inst, mat, uRowColor });
    });

    // 4th Vista Layer: Front Horizon Conifer Treeline at the very base of the front mountain range
    // Uses the exact same procedural conifer tree model as the rest of the scene.
    const hc: StoryPanoramaHorizonConiferLayerConfig =
      ml.horizonConifers ?? DEFAULT_STORY_PANORAMA_MOUNTAIN_LAYERS.horizonConifers;
    if (hc.enabled) {
      const hcDensity = THREE.MathUtils.clamp(hc.density ?? 0.85, 0, 1);
      const hcCount = Math.round(hcDensity * 240);
      if (hcCount > 0) {
        const proto = this.ensureSceneConiferPrototype(level);
        const { mat: trunkMat } = this.createHorizonConiferMaterial('trunk', proto.trunkTex, '');
        const {
          mat: foliageMat,
          uTintColor,
          uHasTint,
        } = this.createHorizonConiferMaterial('foliage', proto.foliageTex, hc.color ?? '');

        const trunkInst = new THREE.InstancedMesh(proto.trunkGeo, trunkMat, hcCount);
        trunkInst.name = 'StoryPanoramaHorizonConifers_Trunk';
        trunkInst.castShadow = false;
        trunkInst.receiveShadow = false;

        const foliageInst = new THREE.InstancedMesh(proto.foliageGeo, foliageMat, hcCount);
        foliageInst.name = 'StoryPanoramaHorizonConifers_Foliage';
        foliageInst.castShadow = false;
        foliageInst.receiveShadow = false;

        const rng = createSeededRng(cfg.seed + 4271);
        const dummy = new THREE.Object3D();
        const centerR = dist * THREE.MathUtils.clamp(hc.depth, 0.35, 2.2);
        const bandWidth = dist * 0.22 * THREE.MathUtils.clamp(hc.spread, 0.1, 2.0);
        const minR = Math.max(20, centerR - bandWidth * 0.5);
        const baseScale =
          THREE.MathUtils.clamp(hc.height, 0.2, 2.4) *
          THREE.MathUtils.clamp(cfg.treeScale, 0.4, 2.2) *
          (dist / 125);
        // Keep the front treeline continuous & grounded just above waterline along the base of the front range
        const baseHorizonY = Math.max(0.0, IslandTerrain.waterLevel - cfg.elevationY + 0.15);

        for (let i = 0; i < hcCount; i++) {
          const angle =
            (i / hcCount) * Math.PI * 2 + (rng() - 0.5) * (Math.PI / hcCount) * 1.45;
          const r = minR + rng() * bandWidth;
          const terrainY = sampleGroundY(angle, r);
          const groundY = terrainY > baseHorizonY ? terrainY - 0.55 : baseHorizonY - 0.35;

          const s = baseScale * (0.76 + rng() * 0.58);
          dummy.position.set(Math.cos(angle) * r, groundY, Math.sin(angle) * r);
          dummy.rotation.set(
            (rng() - 0.5) * 0.05,
            rng() * Math.PI * 2,
            (rng() - 0.5) * 0.05
          );
          dummy.scale.set(
            s * (0.86 + rng() * 0.28),
            s * (0.84 + rng() * 0.42),
            s * (0.86 + rng() * 0.28)
          );
          dummy.updateMatrix();
          trunkInst.setMatrixAt(i, dummy.matrix);
          foliageInst.setMatrixAt(i, dummy.matrix);
        }

        trunkInst.count = hcCount;
        foliageInst.count = hcCount;
        trunkInst.instanceMatrix.needsUpdate = true;
        foliageInst.instanceMatrix.needsUpdate = true;
        trunkInst.computeBoundingSphere();
        foliageInst.computeBoundingSphere();

        this.mountainGroup.add(trunkInst);
        this.mountainGroup.add(foliageInst);
        this.horizonConiferRuntime = {
          trunkInst,
          foliageInst,
          trunkMat,
          foliageMat,
          uTintColor,
          uHasTint,
        };
      }
    }
  }

  public dispose(): void {
    this.clearBuiltMeshes();
    if (this.sceneConiferProto) {
      this.sceneConiferProto.dispose();
      this.sceneConiferProto = null;
    }
    this.pineProtoGeo.dispose();
    this.broadleafProtoGeo.dispose();
    this.mountainMat.dispose();
    this.fogBandMesh.geometry.dispose();
    this.fogBandMat.dispose();
  }
}
