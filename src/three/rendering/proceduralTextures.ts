import * as THREE from 'three';
import type { GroundTexturePresetId, TerrainTextureSlotId } from '../../types/maker';

export const TERRAIN_TEX_LAYER = {
  GRASS: 0,
  DEEP_ROCKY_DIRT: 1,
  FOREST_GROUND: 2,
  FARM_SOIL: 3,
  WET_MUD: 4,
  CRACKED_EARTH: 5,
  ROCKY_SOIL: 6,
  COUNTRY_TRAIL: 7,
  SAND: 8,
  FALLEN_LEAVES: 9,
  MOSS: 10,
  RIVER_PEBBLES: 11,
  ALPINE_ROCK: 12,
  SNOW: 13,
} as const;

export const TERRAIN_ARRAY_TEX_SIZE = 512;
export const TERRAIN_ARRAY_LAYER_COUNT = 14;

export function resolveGroundTextureLayer(id?: GroundTexturePresetId): number {
  switch (id) {
    case 'forestGround':
      return TERRAIN_TEX_LAYER.FOREST_GROUND;
    case 'farmSoil':
      return TERRAIN_TEX_LAYER.FARM_SOIL;
    case 'wetMud':
      return TERRAIN_TEX_LAYER.WET_MUD;
    case 'crackedEarth':
      return TERRAIN_TEX_LAYER.CRACKED_EARTH;
    case 'rockySoil':
      return TERRAIN_TEX_LAYER.ROCKY_SOIL;
    case 'countryTrail':
      return TERRAIN_TEX_LAYER.COUNTRY_TRAIL;
    case 'fallenLeaves':
      return TERRAIN_TEX_LAYER.FALLEN_LEAVES;
    case 'deepRockyLoam':
    default:
      return TERRAIN_TEX_LAYER.DEEP_ROCKY_DIRT;
  }
}

export interface TerrainTextureAtlas {
  grass: THREE.CanvasTexture;
  grassBump: THREE.CanvasTexture;
  sand: THREE.CanvasTexture;
  sandBump: THREE.CanvasTexture;
  rock: THREE.CanvasTexture;
  rockBump: THREE.CanvasTexture;
  snow: THREE.CanvasTexture;
  snowBump: THREE.CanvasTexture;
  moss: THREE.CanvasTexture;
  mossBump: THREE.CanvasTexture;
  cobble: THREE.CanvasTexture;
  riverbedPebbles: THREE.CanvasTexture;
  riverbedPebblesBump: THREE.CanvasTexture;
  dirt: THREE.CanvasTexture;
  dirtBump: THREE.CanvasTexture;
  leavesFloor: THREE.CanvasTexture;
  leavesFloorBump: THREE.CanvasTexture;
  clumpyDirt: THREE.CanvasTexture;
  forestGround: THREE.CanvasTexture;
  forestGroundBump: THREE.CanvasTexture;
  farmSoil: THREE.CanvasTexture;
  farmSoilBump: THREE.CanvasTexture;
  wetMud: THREE.CanvasTexture;
  wetMudBump: THREE.CanvasTexture;
  crackedEarth: THREE.CanvasTexture;
  crackedEarthBump: THREE.CanvasTexture;
  rockySoil: THREE.CanvasTexture;
  rockySoilBump: THREE.CanvasTexture;
  terrainColorArray: THREE.DataArrayTexture;
  terrainBumpArray: THREE.DataArrayTexture;
  chamferedAshlarStone: THREE.CanvasTexture;
  oakBark: THREE.CanvasTexture;
  oakBarkBump: THREE.CanvasTexture;
  pineBark: THREE.CanvasTexture;
  pineBarkBump: THREE.CanvasTexture;
  birchBark: THREE.CanvasTexture;
  birchBarkBump: THREE.CanvasTexture;
  oakLeaves: THREE.CanvasTexture;
  oakLeavesBump: THREE.CanvasTexture;
  pineLeaves: THREE.CanvasTexture;
  pineLeavesBump: THREE.CanvasTexture;
  birchLeaves: THREE.CanvasTexture;
  birchLeavesBump: THREE.CanvasTexture;
  woodRings: THREE.CanvasTexture;
  dampStoneBrick: THREE.CanvasTexture;
  craggyCaveRock: THREE.CanvasTexture;
  dungeonFlagstone: THREE.CanvasTexture;
  castleFloor: THREE.CanvasTexture;
  castleWall: THREE.CanvasTexture;
  scifiDeck: THREE.CanvasTexture;
  waterNormal: THREE.CanvasTexture;
  toonGradient: THREE.DataTexture;
  glowSprite: THREE.CanvasTexture;
}

let cachedAtlas: TerrainTextureAtlas | null = null;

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

function makeTileCanvas(size = 256): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  return [canvas, ctx];
}

function finishColorTexture(canvas: HTMLCanvasElement): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

function finishDataTexture(canvas: HTMLCanvasElement): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

function createGrassTextures(): { map: THREE.CanvasTexture; bump: THREE.CanvasTexture } {
  const size = 512;
  const [canvas, ctx] = makeTileCanvas(size);
  const [bumpCanvas, bCtx] = makeTileCanvas(size);
  const rand = mulberry32(101);

  // Seamless multi-octave painterly turf bed (zero flat patches, zero tile seams)
  const baseImg = ctx.createImageData(size, size);
  const basePx = baseImg.data;
  const bumpImg = bCtx.createImageData(size, size);
  const bumpPx = bumpImg.data;
  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const macro = sampleSeamlessFbm(u, v, 1.7, 2, 3, false);
      const mid = sampleSeamlessFbm(u + 0.31, v - 0.19, 4.3, 5, 3, false);
      const fine = sampleSeamlessFbm(u - 0.13, v + 0.41, 9.1, 11, 2, true);
      const t = Math.max(0, Math.min(1, macro * 0.48 + mid * 0.34 + fine * 0.18));
      const idx = (y * size + x) * 4;
      // Rich woodland-meadow olive-green base so shadows stay lush and warm, never black
      basePx[idx] = Math.round(76 + t * 44);
      basePx[idx + 1] = Math.round(118 + t * 56);
      basePx[idx + 2] = Math.round(52 + t * 28);
      basePx[idx + 3] = 255;

      const bVal = Math.round(62 + t * 58);
      bumpPx[idx] = bVal;
      bumpPx[idx + 1] = bVal;
      bumpPx[idx + 2] = bVal;
      bumpPx[idx + 3] = 255;
    }
  }
  ctx.putImageData(baseImg, 0, 0);
  bCtx.putImageData(bumpImg, 0, 0);

  // Soft randomly rotated moss/root-shadow blotches to break macro brightness isotropically
  for (let i = 0; i < 340; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const rx = 10 + rand() * 34;
    const ry = rx * (0.45 + rand() * 0.55);
    const angle = rand() * Math.PI * 2;
    const pad = Math.max(rx, ry) + 2;
    const warm = rand() > 0.54;
    const alpha = 0.08 + rand() * 0.12;
    ctx.fillStyle = warm
      ? `rgba(${Math.round(138 + rand() * 28)}, ${Math.round(176 + rand() * 26)}, ${Math.round(74 + rand() * 20)}, ${alpha.toFixed(3)})`
      : `rgba(${Math.round(52 + rand() * 22)}, ${Math.round(92 + rand() * 26)}, ${Math.round(38 + rand() * 18)}, ${alpha.toFixed(3)})`;
    bCtx.fillStyle = warm ? 'rgba(155,155,155,0.12)' : 'rgba(42,42,42,0.14)';
    drawWrappedBounds(size, x - pad, x + pad, y - pad, y + pad, (ox, oy) => {
      ctx.save();
      ctx.translate(x + ox, y + oy);
      ctx.rotate(angle);
      ctx.beginPath();
      ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      bCtx.save();
      bCtx.translate(x + ox, y + oy);
      bCtx.rotate(angle);
      bCtx.beginPath();
      bCtx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
      bCtx.fill();
      bCtx.restore();
    });
  }

  // Helper: draw one curved, tapered grass blade pointing in ANY random 360-deg direction
  const drawBlade = (
    x: number,
    y: number,
    len: number,
    width: number,
    angle: number,
    bend: number,
    fillStyle: string,
    bumpStyle: string
  ) => {
    const dx = Math.cos(angle);
    const dy = Math.sin(angle);
    const nx = -dy;
    const ny = dx;

    const tipX = x + dx * len + nx * bend;
    const tipY = y + dy * len + ny * bend;
    const midX = x + dx * (len * 0.52) + nx * (bend * 0.36);
    const midY = y + dy * (len * 0.52) + ny * (bend * 0.36);
    const hw = width * 0.5;

    const b1x = x + nx * hw;
    const b1y = y + ny * hw;
    const b2x = x - nx * hw;
    const b2y = y - ny * hw;
    const c1x = midX + nx * hw * 0.58;
    const c1y = midY + ny * hw * 0.58;
    const c2x = midX - nx * hw * 0.58;
    const c2y = midY - ny * hw * 0.58;

    const minX = Math.min(b1x, b2x, c1x, c2x, tipX) - 1;
    const maxX = Math.max(b1x, b2x, c1x, c2x, tipX) + 1;
    const minY = Math.min(b1y, b2y, c1y, c2y, tipY) - 1;
    const maxY = Math.max(b1y, b2y, c1y, c2y, tipY) + 1;

    ctx.fillStyle = fillStyle;
    bCtx.fillStyle = bumpStyle;
    drawWrappedBounds(size, minX, maxX, minY, maxY, (ox, oy) => {
      ctx.beginPath();
      ctx.moveTo(b1x + ox, b1y + oy);
      ctx.quadraticCurveTo(c1x + ox, c1y + oy, tipX + ox, tipY + oy);
      ctx.quadraticCurveTo(c2x + ox, c2y + oy, b2x + ox, b2y + oy);
      ctx.closePath();
      ctx.fill();

      bCtx.beginPath();
      bCtx.moveTo(b1x + ox, b1y + oy);
      bCtx.quadraticCurveTo(c1x + ox, c1y + oy, tipX + ox, tipY + oy);
      bCtx.quadraticCurveTo(c2x + ox, c2y + oy, b2x + ox, b2y + oy);
      bCtx.closePath();
      bCtx.fill();
    });
  };

  // Pass 1: Deep shaded understory blades (full 360-deg isotropic distribution)
  for (let i = 0; i < 2400; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const len = 9 + rand() * 17;
    const width = 2.4 + rand() * 2.2;
    const angle = rand() * Math.PI * 2;
    const bend = (rand() - 0.5) * len * 0.62;
    const r = Math.round(52 + rand() * 26);
    const g = Math.round(88 + rand() * 34);
    const b = Math.round(34 + rand() * 22);
    const bVal = Math.round(48 + rand() * 44);
    drawBlade(
      x,
      y,
      len,
      width,
      angle,
      bend,
      `rgba(${r},${g},${b},${(0.55 + rand() * 0.3).toFixed(2)})`,
      `rgba(${bVal},${bVal},${bVal},0.55)`
    );
  }

  // Pass 2: Rich mid-meadow layered blades (soft organic tufts via jittered clusters, never a grid)
  for (let i = 0; i < 3600; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const len = 8 + rand() * 18;
    const width = 1.6 + rand() * 1.9;
    const angle = rand() * Math.PI * 2;
    const bend = (rand() - 0.5) * len * 0.72;
    const sageRoll = rand();
    const r = Math.round((sageRoll > 0.7 ? 96 : 74) + rand() * 34);
    const g = Math.round((sageRoll > 0.7 ? 148 : 126) + rand() * 42);
    const b = Math.round((sageRoll > 0.7 ? 68 : 44) + rand() * 24);
    const bVal = Math.round(115 + rand() * 58);
    drawBlade(
      x,
      y,
      len,
      width,
      angle,
      bend,
      `rgba(${r},${g},${b},${(0.62 + rand() * 0.32).toFixed(2)})`,
      `rgba(${bVal},${bVal},${bVal},0.62)`
    );
  }

  // Pass 3: Sunlit top blades + occasional warm dry straw/oat wisps for natural storybook texture
  for (let i = 0; i < 2300; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const len = 7 + rand() * 16;
    const width = 1.0 + rand() * 1.4;
    const angle = rand() * Math.PI * 2;
    const bend = (rand() - 0.5) * len * 0.8;
    const isDryStraw = rand() < 0.085;
    const r = isDryStraw ? Math.round(176 + rand() * 34) : Math.round(118 + rand() * 46);
    const g = isDryStraw ? Math.round(166 + rand() * 30) : Math.round(168 + rand() * 46);
    const b = isDryStraw ? Math.round(92 + rand() * 26) : Math.round(68 + rand() * 30);
    const bVal = Math.round(182 + rand() * 68);
    drawBlade(
      x,
      y,
      len,
      width,
      angle,
      bend,
      `rgba(${r},${g},${b},${(0.58 + rand() * 0.34).toFixed(2)})`,
      `rgba(${bVal},${bVal},${bVal},0.68)`
    );
  }

  // Pass 4: Scattered tiny clover leaves for gentle Gruffalo-meadow charm
  for (let i = 0; i < 85; i++) {
    const cx = rand() * size;
    const cy = rand() * size;
    const leafR = 2.0 + rand() * 2.2;
    const rot = rand() * Math.PI * 2;
    const pad = leafR * 2.6;
    const g = Math.round(138 + rand() * 38);
    ctx.fillStyle = `rgba(${Math.round(g * 0.58)},${g},${Math.round(g * 0.44)},0.68)`;
    bCtx.fillStyle = 'rgba(218,218,218,0.55)';
    drawWrappedBounds(size, cx - pad, cx + pad, cy - pad, cy + pad, (ox, oy) => {
      for (let k = 0; k < 3; k++) {
        const a = rot + (k * Math.PI * 2) / 3;
        const lx = cx + ox + Math.cos(a) * leafR * 0.9;
        const ly = cy + oy + Math.sin(a) * leafR * 0.9;
        ctx.beginPath();
        ctx.arc(lx, ly, leafR * 0.72, 0, Math.PI * 2);
        ctx.fill();
        bCtx.beginPath();
        bCtx.arc(lx, ly, leafR * 0.72, 0, Math.PI * 2);
        bCtx.fill();
      }
    });
  }

  const map = finishColorTexture(canvas);
  const bump = finishDataTexture(bumpCanvas);
  return { map, bump };
}

function sampleSeamlessFbm(
  u: number,
  v: number,
  seed: number,
  baseFreq: number,
  octaves: number,
  ridged = false
): number {
  let amp = 0.5;
  let freq = baseFreq;
  let sum = 0;
  let norm = 0;
  for (let o = 0; o < octaves; o++) {
    const a1 = u * Math.PI * 2 * freq;
    const a2 = v * Math.PI * 2 * freq;
    const p1 = seed * (o + 1) * 1.37;
    const p2 = seed * (o + 1) * 2.19;
    const n =
      Math.sin(a1 + Math.cos(a2 + p1) * 0.85 + p2) * 0.45 +
      Math.cos(a2 - Math.sin(a1 - p2) * 0.75 + p1) * 0.35 +
      Math.sin(a1 + a2 + p1 * 0.7) * 0.2;
    const val = ridged ? 1.0 - Math.abs(n) : n * 0.5 + 0.5;
    sum += val * amp;
    norm += amp;
    amp *= 0.52;
    freq *= 2;
  }
  return norm > 0 ? sum / norm : 0.5;
}

function createMossTextures(): { map: THREE.CanvasTexture; bump: THREE.CanvasTexture } {
  const size = 512;
  const [canvas, ctx] = makeTileCanvas(size);
  const [bCanvas, bCtx] = makeTileCanvas(size);
  const rand = mulberry32(202);
  const img = ctx.createImageData(size, size);
  const data = img.data;
  const bImg = bCtx.createImageData(size, size);
  const bData = bImg.data;

  // Seamless 512x512 velvety bryophyte cushion carpet with deep shaded crevices
  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const macro = sampleSeamlessFbm(u, v, 2.3, 3, 4, false);
      const cushion = sampleSeamlessFbm(u + 0.17, v - 0.23, 5.1, 7, 3, true);
      const fineTuft = sampleSeamlessFbm(u - 0.31, v + 0.19, 8.7, 16, 2, true);
      const grain = (rand() - 0.5) * 0.08;
      const t = Math.max(0, Math.min(1, macro * 0.44 + cushion * 0.36 + fineTuft * 0.20 + grain));

      const r = Math.round(52 + t * 78);
      const g = Math.round(88 + t * 92);
      const b = Math.round(38 + t * 44);
      const idx = (y * size + x) * 4;
      data[idx] = r;
      data[idx + 1] = g;
      data[idx + 2] = b;
      data[idx + 3] = 255;

      const bv = Math.max(0, Math.min(255, Math.round(36 + t * 185)));
      bData[idx] = bv;
      bData[idx + 1] = bv;
      bData[idx + 2] = bv;
      bData[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  bCtx.putImageData(bImg, 0, 0);

  // Soft cushion domes & dark damp spore pockets
  for (let i = 0; i < 160; i++) {
    const cx = rand() * size;
    const cy = rand() * size;
    const rad = 8 + rand() * 20;
    const isCrevice = rand() < 0.32;
    drawWrappedBounds(size, cx - rad - 2, cx + rad + 2, cy - rad - 2, cy + rad + 2, (ox, oy) => {
      const cg = ctx.createRadialGradient(cx + ox, cy + oy, 1, cx + ox, cy + oy, rad);
      if (isCrevice) {
        cg.addColorStop(0, 'rgba(22, 42, 18, 0.48)');
        cg.addColorStop(1, 'rgba(22, 42, 18, 0)');
      } else {
        cg.addColorStop(0, 'rgba(138, 184, 82, 0.34)');
        cg.addColorStop(1, 'rgba(138, 184, 82, 0)');
      }
      ctx.fillStyle = cg;
      ctx.beginPath();
      ctx.arc(cx + ox, cy + oy, rad, 0, Math.PI * 2);
      ctx.fill();

      const bg = bCtx.createRadialGradient(cx + ox, cy + oy, 1, cx + ox, cy + oy, rad);
      bg.addColorStop(0, isCrevice ? 'rgba(16, 16, 16, 0.56)' : 'rgba(228, 228, 228, 0.44)');
      bg.addColorStop(1, isCrevice ? 'rgba(16, 16, 16, 0)' : 'rgba(228, 228, 228, 0)');
      bCtx.fillStyle = bg;
      bCtx.beginPath();
      bCtx.arc(cx + ox, cy + oy, rad, 0, Math.PI * 2);
      bCtx.fill();
    });
  }

  // Tiny radial star-tuft moss rosettes & fine fibrous fronds
  for (let i = 0; i < 680; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const arms = 4 + Math.floor(rand() * 3);
    const baseAng = rand() * Math.PI * 2;
    const len = 3.2 + rand() * 5.2;
    const warmTip = rand() > 0.42;
    ctx.strokeStyle = warmTip ? 'rgba(176, 214, 108, 0.44)' : 'rgba(42, 78, 32, 0.40)';
    ctx.lineWidth = 1.05;
    bCtx.strokeStyle = warmTip ? 'rgba(244, 244, 244, 0.46)' : 'rgba(54, 54, 54, 0.38)';
    bCtx.lineWidth = 1.05;
    drawWrappedBounds(size, x - len - 2, x + len + 2, y - len - 2, y + len + 2, (ox, oy) => {
      for (let aIdx = 0; aIdx < arms; aIdx++) {
        const ang = baseAng + (aIdx / arms) * Math.PI * 2 + (rand() - 0.5) * 0.35;
        ctx.beginPath();
        ctx.moveTo(x + ox, y + oy);
        ctx.lineTo(x + ox + Math.cos(ang) * len, y + oy + Math.sin(ang) * len);
        ctx.stroke();

        bCtx.beginPath();
        bCtx.moveTo(x + ox, y + oy);
        bCtx.lineTo(x + ox + Math.cos(ang) * len, y + oy + Math.sin(ang) * len);
        bCtx.stroke();
      }
    });
  }

  const map = finishColorTexture(canvas);
  const bump = finishDataTexture(bCanvas);
  map.anisotropy = 8;
  bump.anisotropy = 8;
  return { map, bump };
}

function createSandTextures(): { map: THREE.CanvasTexture; bump: THREE.CanvasTexture } {
  const size = 512;
  const [canvas, ctx] = makeTileCanvas(size);
  const [bCanvas, bCtx] = makeTileCanvas(size);
  const rand = mulberry32(303);
  const img = ctx.createImageData(size, size);
  const data = img.data;
  const bImg = bCtx.createImageData(size, size);
  const bData = bImg.data;

  // Seamless 512x512 crisp wind-rippled quartz & shell sand with mineral grain
  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const macro = sampleSeamlessFbm(u, v, 3.7, 2, 4, false);
      const warp = sampleSeamlessFbm(u + 0.23, v - 0.14, 7.1, 4, 3, false);
      const ripple = Math.sin((v * 8 + u * 2 + macro * 1.15 + warp * 0.45) * Math.PI * 2) * 0.5 + 0.5;
      const microCrest = Math.pow(ripple, 1.35);
      const gritHash = ((Math.sin(x * 127.1 + y * 311.7) * 43758.5453) % 1 + 1) % 1;
      const grainShade = (gritHash - 0.5) * 0.14 + (rand() - 0.5) * 0.06;
      const t = Math.max(0, Math.min(1, macro * 0.34 + microCrest * 0.52 + grainShade + 0.07));

      const r = Math.round(182 + t * 62);
      const g = Math.round(154 + t * 56);
      const b = Math.round(108 + t * 44);
      const idx = (y * size + x) * 4;
      data[idx] = Math.min(255, r);
      data[idx + 1] = Math.min(255, g);
      data[idx + 2] = Math.min(255, b);
      data[idx + 3] = 255;

      const bv = Math.max(0, Math.min(255, Math.round(52 + microCrest * 138 + (gritHash - 0.5) * 46)));
      bData[idx] = bv;
      bData[idx + 1] = bv;
      bData[idx + 2] = bv;
      bData[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  bCtx.putImageData(bImg, 0, 0);

  // Tiny pale shell fragments, quartz glints & dark mineral sand flecks
  for (let i = 0; i < 950; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const rx = 0.8 + rand() * 1.9;
    const ry = 0.6 + rand() * 1.4;
    const ang = rand() * Math.PI;
    const pTone = rand();
    const fill =
      pTone > 0.76
        ? 'rgba(250, 242, 224, 0.54)'
        : pTone > 0.34
        ? 'rgba(164, 134, 92, 0.44)'
        : 'rgba(98, 74, 48, 0.46)';
    const bShade = pTone > 0.76 ? 'rgba(245, 245, 245, 0.55)' : 'rgba(65, 65, 65, 0.42)';
    const pad = 4;
    drawWrappedBounds(size, x - pad, x + pad, y - pad, y + pad, (ox, oy) => {
      ctx.save();
      ctx.translate(x + ox, y + oy);
      ctx.rotate(ang);
      ctx.fillStyle = fill;
      ctx.beginPath();
      ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      bCtx.save();
      bCtx.translate(x + ox, y + oy);
      bCtx.rotate(ang);
      bCtx.fillStyle = bShade;
      bCtx.beginPath();
      bCtx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
      bCtx.fill();
      bCtx.restore();
    });
  }

  const map = finishColorTexture(canvas);
  const bump = finishDataTexture(bCanvas);
  map.anisotropy = 8;
  bump.anisotropy = 8;
  return { map, bump };
}

function createRockTexture(): THREE.CanvasTexture {
  const size = 512;
  const [canvas, ctx] = makeTileCanvas(size);
  const rand = mulberry32(404);
  const img = ctx.createImageData(size, size);
  const data = img.data;

  // High-contrast chiseled alpine granite & stratified cliff rock field
  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const macroRidged = sampleSeamlessFbm(u, v, 4.1, 2, 4, true);
      const fineCrag = sampleSeamlessFbm(u + 0.31, v - 0.19, 8.3, 5, 3, true);
      // Horizontal geological strata bands & terraced bedding planes
      const warpV = v + (macroRidged - 0.5) * 0.14;
      const strataA = Math.sin(warpV * Math.PI * 2 * 6) * 0.5 + 0.5;
      const strataB = Math.cos((warpV * 14 + u * 2) * Math.PI * 2) * 0.5 + 0.5;
      const crevice = Math.pow(Math.max(0, 1.0 - fineCrag * 1.15), 2.2);
      const mineralGrit = (rand() - 0.5) * 0.08;

      const baseLum =
        86 +
        macroRidged * 54 +
        fineCrag * 38 +
        (strataA - 0.5) * 28 +
        (strataB - 0.5) * 16 -
        crevice * 58 +
        mineralGrit * 42;
      const warmVein = strataA > 0.62 ? (strataA - 0.62) * 24 : 0;
      const coolSlate = strataA < 0.38 ? (0.38 - strataA) * 22 : 0;

      const r = Math.max(24, Math.min(235, Math.round(baseLum + warmVein - coolSlate * 0.5)));
      const g = Math.max(26, Math.min(238, Math.round(baseLum + warmVein * 0.4 + coolSlate * 0.2)));
      const b = Math.max(30, Math.min(245, Math.round(baseLum - warmVein * 0.5 + coolSlate * 1.1 + 8)));
      const idx = (y * size + x) * 4;
      data[idx] = r;
      data[idx + 1] = g;
      data[idx + 2] = b;
      data[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);

  // Chiseled angular rock blocks & faceted cliff plates with sunlit upper ledges and deep underside crevices
  for (let i = 0; i < 135; i++) {
    const cx = rand() * size;
    const cy = rand() * size;
    const rx = 20 + rand() * 48;
    const ry = 11 + rand() * 26;
    const lum = Math.round(82 + rand() * 86);
    const coolBias = Math.round((rand() - 0.42) * 16);
    const j1 = (rand() - 0.5) * 0.36;
    const j2 = (rand() - 0.5) * 0.36;
    const j3 = (rand() - 0.5) * 0.36;
    const pad = Math.max(rx, ry) * 1.3 + 8;
    drawWrappedBounds(size, cx - pad, cx + pad, cy - pad, cy + pad, (ox, oy) => {
      const p0x = cx + ox - rx * (0.96 + j1);
      const p0y = cy + oy + ry * 0.06;
      const p1x = cx + ox - rx * (0.36 - j2);
      const p1y = cy + oy - ry * (0.94 + j3);
      const p2x = cx + ox + rx * (0.52 + j1);
      const p2y = cy + oy - ry * (0.78 - j2);
      const p3x = cx + ox + rx * (0.98 - j3);
      const p3y = cy + oy - ry * 0.04;
      const p4x = cx + ox + rx * (0.60 + j2);
      const p4y = cy + oy + ry * (0.88 + j1);
      const p5x = cx + ox - rx * (0.44 - j3);
      const p5y = cy + oy + ry * (0.82 - j1);

      ctx.beginPath();
      ctx.moveTo(p0x, p0y);
      ctx.lineTo(p1x, p1y);
      ctx.lineTo(p2x, p2y);
      ctx.lineTo(p3x, p3y);
      ctx.lineTo(p4x, p4y);
      ctx.lineTo(p5x, p5y);
      ctx.closePath();
      ctx.fillStyle = `rgba(${lum - coolBias}, ${lum}, ${Math.min(255, lum + coolBias + 10)}, 0.52)`;
      ctx.fill();

      // Crisp sunlit upper shelf bevel
      ctx.strokeStyle = 'rgba(228, 236, 246, 0.42)';
      ctx.lineWidth = 2.0;
      ctx.beginPath();
      ctx.moveTo(p0x, p0y);
      ctx.lineTo(p1x, p1y);
      ctx.lineTo(p2x, p2y);
      ctx.lineTo(p3x, p3y);
      ctx.stroke();

      // Deep dark rock fracture undercut shadow along bottom edge
      ctx.strokeStyle = 'rgba(24, 29, 38, 0.58)';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(p3x, p3y);
      ctx.lineTo(p4x, p4y);
      ctx.lineTo(p5x, p5y);
      ctx.lineTo(p0x, p0y);
      ctx.stroke();
    });
  }

  // Pronounced sedimentary fissure cracks & terraced strata seams (periodic in X)
  for (let i = 0; i < 26; i++) {
    const baseY = ((i + rand() * 0.65) / 26) * size;
    const amp1 = 5 + rand() * 14;
    const amp2 = 2 + rand() * 7;
    const ph1 = rand() * Math.PI * 2;
    const ph2 = rand() * Math.PI * 2;
    for (const oy of [-size, 0, size]) {
      if (oy < 0 && baseY + amp1 + amp2 <= size) continue;
      if (oy > 0 && baseY - amp1 - amp2 >= 0) continue;
      // Dark fissure seam
      ctx.strokeStyle = 'rgba(26, 31, 40, 0.54)';
      ctx.lineWidth = 1.8 + rand() * 2.4;
      ctx.beginPath();
      for (let x = 0; x <= size; x += 10) {
        const t = (x / size) * Math.PI * 2;
        const y = baseY + oy + Math.sin(t + ph1) * amp1 + Math.cos(t * 2 + ph2) * amp2;
        if (x === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();

      // Bright quartz/granite lip immediately below the fissure
      ctx.strokeStyle = 'rgba(214, 222, 234, 0.34)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      for (let x = 0; x <= size; x += 10) {
        const t = (x / size) * Math.PI * 2;
        const y = baseY + oy + 2.2 + Math.sin(t + ph1) * amp1 + Math.cos(t * 2 + ph2) * amp2;
        if (x === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
  }

  return finishColorTexture(canvas);
}

function createSnowTexture(): THREE.CanvasTexture {
  const size = 512;
  const [canvas, ctx] = makeTileCanvas(size);
  const rand = mulberry32(505);
  const img = ctx.createImageData(size, size);
  const data = img.data;

  // Wind-carved alpine snow with sastrugi wave ridges and cool shadow troughs
  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const drift = sampleSeamlessFbm(u, v, 6.4, 2, 4, false);
      const sastrugi = sampleSeamlessFbm(u * 1.5, v + (drift - 0.5) * 0.18, 9.2, 4, 3, true);
      const sparkle = (rand() - 0.5) * 0.04;
      const shade = Math.max(0, Math.min(1, drift * 0.48 + sastrugi * 0.52 + sparkle));

      const r = Math.round(196 + shade * 56);
      const g = Math.round(212 + shade * 42);
      const b = Math.round(234 + shade * 21);
      const idx = (y * size + x) * 4;
      data[idx] = r;
      data[idx + 1] = g;
      data[idx + 2] = b;
      data[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);

  // Crisp wind-swept sastrugi crust ribs (periodic across tile)
  for (let i = 0; i < 22; i++) {
    const baseY = ((i + rand() * 0.6) / 22) * size;
    const amp1 = 8 + rand() * 16;
    const amp2 = 3 + rand() * 8;
    const ph1 = rand() * Math.PI * 2;
    const ph2 = rand() * Math.PI * 2;
    for (const oy of [-size, 0, size]) {
      if (oy < 0 && baseY + amp1 + amp2 <= size) continue;
      if (oy > 0 && baseY - amp1 - amp2 >= 0) continue;
      ctx.strokeStyle = 'rgba(164, 188, 218, 0.34)';
      ctx.lineWidth = 2.4 + rand() * 2.2;
      ctx.beginPath();
      for (let x = 0; x <= size; x += 12) {
        const t = (x / size) * Math.PI * 2;
        const y = baseY + oy + Math.sin(t + ph1) * amp1 + Math.cos(t * 2 + ph2) * amp2;
        if (x === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();

      ctx.strokeStyle = 'rgba(255, 255, 255, 0.52)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      for (let x = 0; x <= size; x += 12) {
        const t = (x / size) * Math.PI * 2;
        const y = baseY + oy - 2.0 + Math.sin(t + ph1) * amp1 + Math.cos(t * 2 + ph2) * amp2;
        if (x === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
  }

  return finishColorTexture(canvas);
}

/**
 * Seamless 512x512 organic riverbed gravel & river-stone cobble albedo + synchronized
 * luminance-derived bump heightmap, backed directly by `/assets/aistudio/image_75101fb7.png`
 * with an instant organic frame-0 fallback matching its gravel-and-stone mineral palette.
 */
function createRiverbedPebblesTextures(
  onAsyncSliceUpdate?: (colorCanvas: HTMLCanvasElement, bumpCanvas: HTMLCanvasElement) => void
): {
  map: THREE.CanvasTexture;
  bump: THREE.CanvasTexture;
} {
  const size = 512;
  const [canvas, ctx] = makeTileCanvas(size);
  const [bumpCanvas, bCtx] = makeTileCanvas(size);
  const rand = mulberry32(75101);

  // Instant frame-0 organic wet gravel & river-stone fallback (zero circular grids)
  ctx.fillStyle = '#5B5254';
  ctx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#484848';
  bCtx.fillRect(0, 0, size, size);

  const drawOrganicStone = (
    cx: number,
    cy: number,
    rx: number,
    ry: number,
    rot: number,
    sides: number,
    fillCol: string,
    bumpVal: number
  ) => {
    const pts: Array<[number, number]> = [];
    for (let s = 0; s < sides; s++) {
      const a = (s / sides) * Math.PI * 2 + (rand() - 0.5) * 0.28;
      const radMod = 0.78 + rand() * 0.34;
      const lx = Math.cos(a) * rx * radMod;
      const ly = Math.sin(a) * ry * radMod;
      const cr = Math.cos(rot);
      const sr = Math.sin(rot);
      pts.push([cx + lx * cr - ly * sr, cy + lx * sr + ly * cr]);
    }
    const maxR = Math.max(rx, ry) * 1.35 + 3;
    drawWrappedBounds(size, cx - maxR, cx + maxR, cy - maxR, cy + maxR, (ox, oy) => {
      // Soft dark recessed crevice shadow
      ctx.fillStyle = 'rgba(34, 30, 32, 0.55)';
      ctx.beginPath();
      pts.forEach(([px, py], i) => {
        if (i === 0) ctx.moveTo(px + ox + 1.5, py + oy + 2.0);
        else ctx.lineTo(px + ox + 1.5, py + oy + 2.0);
      });
      ctx.closePath();
      ctx.fill();

      // Main sub-angular rounded river stone
      ctx.fillStyle = fillCol;
      ctx.beginPath();
      pts.forEach(([px, py], i) => {
        if (i === 0) ctx.moveTo(px + ox, py + oy);
        else ctx.lineTo(px + ox, py + oy);
      });
      ctx.closePath();
      ctx.fill();

      // Synchronized height bump
      bCtx.fillStyle = `rgb(${bumpVal},${bumpVal},${bumpVal})`;
      bCtx.beginPath();
      pts.forEach(([px, py], i) => {
        if (i === 0) bCtx.moveTo(px + ox, py + oy);
        else bCtx.lineTo(px + ox, py + oy);
      });
      bCtx.closePath();
      bCtx.fill();
    });
  };

  // Layer 1: dense fine dark gravel matrix
  for (let i = 0; i < 420; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = 3.5 + rand() * 6.5;
    const base = Math.round(78 + rand() * 38);
    const mauve = Math.round((rand() - 0.35) * 16);
    drawOrganicStone(
      x,
      y,
      r * (0.85 + rand() * 0.4),
      r * (0.7 + rand() * 0.4),
      rand() * Math.PI,
      5,
      `rgb(${base + mauve}, ${base + 2}, ${base + 4})`,
      Math.round(92 + rand() * 44)
    );
  }
  // Layer 2: medium & larger sub-angular river cobbles
  for (let i = 0; i < 88; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = 10 + rand() * 18;
    const base = Math.round(118 + rand() * 48);
    const warm = Math.round((rand() - 0.45) * 20);
    const moss = rand() > 0.62 ? 8 : 0;
    drawOrganicStone(
      x,
      y,
      r * (0.82 + rand() * 0.42),
      r * (0.7 + rand() * 0.38),
      rand() * Math.PI,
      6,
      `rgb(${base + warm}, ${base + moss + Math.round(warm * 0.35)}, ${base - Math.round(warm * 0.25) + 4})`,
      Math.round(168 + rand() * 64)
    );
  }

  const map = finishColorTexture(canvas);
  const bump = finishDataTexture(bumpCanvas);
  map.anisotropy = 8;
  bump.anisotropy = 8;

  // Load the seamless riverbed gravel & cobble texture and derive its tactile stone heightmap
  if (typeof Image !== 'undefined') {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      try {
        ctx.clearRect(0, 0, size, size);
        ctx.drawImage(img, 0, 0, size, size);
        const srcData = ctx.getImageData(0, 0, size, size);
        const px = srcData.data;
        const bumpImg = bCtx.createImageData(size, size);
        const bpx = bumpImg.data;

        for (let i = 0; i < px.length; i += 4) {
          const r = px[i];
          const g = px[i + 1];
          const b = px[i + 2];
          // Bright stone crowns sit proud; dark wet gravel crevices recede for crisp directional shading
          const lum = 0.29 * r + 0.58 * g + 0.13 * b;
          const bumpVal = Math.max(0, Math.min(255, Math.round((lum - 46) * 1.85)));
          bpx[i] = bumpVal;
          bpx[i + 1] = bumpVal;
          bpx[i + 2] = bumpVal;
          bpx[i + 3] = 255;
        }

        bCtx.putImageData(bumpImg, 0, 0);
        map.needsUpdate = true;
        bump.needsUpdate = true;
        onAsyncSliceUpdate?.(canvas, bumpCanvas);
      } catch {
        // Keep procedural organic gravel fallback if canvas readback is unavailable
      }
    };
    img.src = '/assets/aistudio/image_75101fb7.png';
  }

  return { map, bump };
}

function createCobbleTexture(): THREE.CanvasTexture {
  const size = 256;
  const [canvas, ctx] = makeTileCanvas(size);
  const rand = mulberry32(606);

  // Recessed mossy & earthy flagstone mortar bed
  ctx.fillStyle = '#3F463E';
  ctx.fillRect(0, 0, size, size);

  // Hand-fitted polygonal quarried flagstone courses (zero circular stones!)
  const rows = 6;
  const cols = 5;
  const rowH = size / rows;
  const colW = size / cols;

  // Build a periodic grid of jittered corner vertices so neighboring flagstones fit together cleanly
  const vxGrid: number[][] = [];
  const vyGrid: number[][] = [];
  for (let r = 0; r < rows; r++) {
    vxGrid[r] = [];
    vyGrid[r] = [];
    const stagger = (r % 2) * (colW * 0.46);
    for (let c = 0; c < cols; c++) {
      vxGrid[r][c] = c * colW + stagger + (rand() - 0.5) * (colW * 0.24);
      vyGrid[r][c] = r * rowH + (rand() - 0.5) * (rowH * 0.22);
    }
  }

  const getCorner = (r: number, c: number): [number, number] => {
    const wr = ((r % rows) + rows) % rows;
    const wc = ((c % cols) + cols) % cols;
    const wrapX = Math.floor(c / cols) * size;
    const wrapY = Math.floor(r / rows) * size;
    const rowShift = ((r - wr) / rows) * ((rows % 2) * (colW * 0.46));
    return [vxGrid[wr][wc] + wrapX + rowShift, vyGrid[wr][wc] + wrapY];
  };

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const [x0, y0] = getCorner(r, c);
      const [x1, y1] = getCorner(r, c + 1);
      const [x2, y2] = getCorner(r + 1, c + 1);
      const [x3, y3] = getCorner(r + 1, c);
      const cx = (x0 + x1 + x2 + x3) * 0.25;
      const cy = (y0 + y1 + y2 + y3) * 0.25;

      // Inset each corner slightly for mortar gap + chamfered 6-to-8-point chiseled flagstone polygon
      const inset = 0.84;
      const m01x = (x0 + x1) * 0.5 + (rand() - 0.5) * 3.2;
      const m01y = (y0 + y1) * 0.5 + (rand() - 0.5) * 2.2;
      const m23x = (x2 + x3) * 0.5 + (rand() - 0.5) * 3.2;
      const m23y = (y2 + y3) * 0.5 + (rand() - 0.5) * 2.2;
      const rawPts: [number, number][] = [
        [x0, y0],
        [m01x, m01y],
        [x1, y1],
        [x2, y2],
        [m23x, m23y],
        [x3, y3],
      ];
      const poly: [number, number][] = rawPts.map(([px, py]) => [
        cx + (px - cx) * inset,
        cy + (py - cy) * inset,
      ]);

      const tone = Math.round(126 + rand() * 44);
      const warm = Math.round((rand() - 0.42) * 16);
      const rCol = tone + warm;
      const gCol = tone + Math.round(warm * 0.35);
      const bCol = tone - Math.round(warm * 0.55) + 4;

      const minX = Math.min(...poly.map((p) => p[0])) - 4;
      const maxX = Math.max(...poly.map((p) => p[0])) + 4;
      const minY = Math.min(...poly.map((p) => p[1])) - 4;
      const maxY = Math.max(...poly.map((p) => p[1])) + 4;

      drawWrappedBounds(size, minX, maxX, minY, maxY, (ox, oy) => {
        // Dark mortar recess shadow
        ctx.fillStyle = 'rgba(26, 30, 26, 0.55)';
        ctx.beginPath();
        poly.forEach(([px, py], idx) => {
          if (idx === 0) ctx.moveTo(px + ox + 1.5, py + oy + 1.8);
          else ctx.lineTo(px + ox + 1.5, py + oy + 1.8);
        });
        ctx.closePath();
        ctx.fill();

        // Main chiseled flagstone body
        ctx.fillStyle = `rgb(${rCol}, ${gCol}, ${bCol})`;
        ctx.beginPath();
        poly.forEach(([px, py], idx) => {
          if (idx === 0) ctx.moveTo(px + ox, py + oy);
          else ctx.lineTo(px + ox, py + oy);
        });
        ctx.closePath();
        ctx.fill();

        // Chiseled top-left bevel highlight edge (polygonal, never circular)
        ctx.strokeStyle = 'rgba(232, 228, 218, 0.34)';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(poly[5][0] + ox, poly[5][1] + oy);
        ctx.lineTo(poly[0][0] + ox, poly[0][1] + oy);
        ctx.lineTo(poly[1][0] + ox, poly[1][1] + oy);
        ctx.lineTo(poly[2][0] + ox, poly[2][1] + oy);
        ctx.stroke();

        // Subtle stone cleavage hairline across slab face
        ctx.strokeStyle = 'rgba(58, 54, 48, 0.22)';
        ctx.lineWidth = 1.0;
        ctx.beginPath();
        ctx.moveTo(
          cx + ox + (poly[0][0] - cx) * 0.55,
          cy + oy + (poly[0][1] - cy) * 0.55
        );
        ctx.lineTo(cx + ox, cy + oy + (rand() - 0.5) * 4);
        ctx.lineTo(
          cx + ox + (poly[3][0] - cx) * 0.55,
          cy + oy + (poly[3][1] - cy) * 0.55
        );
        ctx.stroke();
      });
    }
  }

  return finishColorTexture(canvas);
}

function createWaterNormalTexture(): THREE.CanvasTexture {
  const size = 256;
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = (x / size) * Math.PI * 2;
      const v = (y / size) * Math.PI * 2;
      const dx =
        Math.cos(u * 3 + v * 2) * 0.35 +
        Math.cos(u * 5 - v * 4) * 0.22 +
        Math.sin(u * 2 + v * 6) * 0.15;
      const dy =
        Math.sin(u * 2 + v * 4) * 0.35 +
        Math.cos(u * 4 + v * 3) * 0.22 -
        Math.cos(u * 6 - v * 2) * 0.15;
      const nx = Math.max(-1, Math.min(1, -dx * 0.7));
      const ny = Math.max(-1, Math.min(1, -dy * 0.7));
      const nz = Math.sqrt(Math.max(0.01, 1 - nx * nx - ny * ny));
      const idx = (y * size + x) * 4;
      data[idx] = Math.round((nx * 0.5 + 0.5) * 255);
      data[idx + 1] = Math.round((ny * 0.5 + 0.5) * 255);
      data[idx + 2] = Math.round((nz * 0.5 + 0.5) * 255);
      data[idx + 3] = 255;
    }
  }
  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.needsUpdate = true;
  // Convert to CanvasTexture for universal browser compatibility
  const [canvas, ctx] = makeTileCanvas(size);
  const imgData = new ImageData(new Uint8ClampedArray(data.buffer), size, size);
  ctx.putImageData(imgData, 0, 0);
  tex.dispose();
  const cTex = new THREE.CanvasTexture(canvas);
  cTex.wrapS = THREE.RepeatWrapping;
  cTex.wrapT = THREE.RepeatWrapping;
  cTex.needsUpdate = true;
  return cTex;
}

function createToonGradientTexture(): THREE.DataTexture {
  const colors = new Uint8Array([
    82, 82, 98, 255,
    148, 148, 162, 255,
    218, 218, 224, 255,
    255, 255, 255, 255,
  ]);
  const tex = new THREE.DataTexture(colors, 4, 1, THREE.RGBAFormat);
  tex.minFilter = THREE.NearestFilter;
  tex.magFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  return tex;
}

function createGlowSpriteTexture(): THREE.CanvasTexture {
  const size = 64;
  const half = size / 2;
  const radius = half * 0.76;
  const [canvas, ctx] = makeTileCanvas(size);
  const grad = ctx.createRadialGradient(half, half, 0.5, half, half, radius);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.28, 'rgba(255,244,180,0.82)');
  grad.addColorStop(0.62, 'rgba(255,220,120,0.22)');
  grad.addColorStop(1, 'rgba(255,200,90,0)');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(half, half, radius, 0, Math.PI * 2);
  ctx.fill();
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createDampStoneBrickTexture(): THREE.CanvasTexture {
  const size = 256;
  const [canvas, ctx] = makeTileCanvas(size);
  const rand = mulberry32(707);

  // Dark damp mortar
  ctx.fillStyle = '#20242A';
  ctx.fillRect(0, 0, size, size);

  const rows = 5;
  const cols = 4;
  const bh = size / rows;
  const bw = size / cols;

  for (let r = 0; r < rows; r++) {
    const offset = (r % 2) * (bw * 0.5);
    for (let c = -1; c <= cols; c++) {
      const x = c * bw + offset + 2;
      const y = r * bh + 2;
      const w = bw - 4;
      const h = bh - 4;
      const shade = Math.round(62 + rand() * 32);
      const blue = shade + 6;
      ctx.fillStyle = `rgb(${shade}, ${shade + 2}, ${blue})`;
      ctx.fillRect(x, y, w, h);

      // Top highlight & bottom shadow bevel
      ctx.fillStyle = 'rgba(185, 195, 210, 0.14)';
      ctx.fillRect(x, y, w, 4);
      ctx.fillStyle = 'rgba(10, 12, 16, 0.35)';
      ctx.fillRect(x, y + h - 4, w, 4);

      // Damp vertical water streak on occasional blocks
      if (rand() > 0.6) {
        const sx = x + 6 + rand() * (w - 14);
        ctx.fillStyle = 'rgba(20, 26, 30, 0.38)';
        ctx.fillRect(sx, y, 5 + rand() * 7, h);
      }

      // Mossy creep in mortar / corners
      if (rand() > 0.58) {
        ctx.fillStyle = 'rgba(54, 102, 58, 0.42)';
        ctx.beginPath();
        ctx.arc(x + rand() * w, y + h, 6 + rand() * 10, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  // Grit & pit speckles
  for (let i = 0; i < 650; i++) {
    const x = rand() * size;
    const y = rand() * size;
    ctx.fillStyle = rand() > 0.5 ? 'rgba(15,17,22,0.34)' : 'rgba(160,170,185,0.16)';
    ctx.fillRect(x, y, 2, 2);
  }

  return finishColorTexture(canvas);
}

function createCraggyCaveRockTexture(): THREE.CanvasTexture {
  const size = 256;
  const [canvas, ctx] = makeTileCanvas(size);
  const rand = mulberry32(808);

  ctx.fillStyle = '#363942';
  ctx.fillRect(0, 0, size, size);

  // Overlapping jagged strata facets
  for (let i = 0; i < 220; i++) {
    const cx = rand() * size;
    const cy = rand() * size;
    const rx = 14 + rand() * 28;
    const ry = 8 + rand() * 18;
    const lum = Math.round(42 + rand() * 44);
    ctx.fillStyle = `rgba(${lum}, ${lum + 3}, ${lum + 8}, 0.55)`;
    drawWrappedBounds(size, cx - rx, cx + rx, cy - ry, cy + ry, (ox, oy) => {
      ctx.beginPath();
      ctx.moveTo(cx + ox - rx, cy + oy);
      ctx.lineTo(cx + ox - rx * 0.3, cy + oy - ry);
      ctx.lineTo(cx + ox + rx * 0.7, cy + oy - ry * 0.6);
      ctx.lineTo(cx + ox + rx, cy + oy + ry * 0.4);
      ctx.lineTo(cx + ox, cy + oy + ry);
      ctx.closePath();
      ctx.fill();
    });
  }

  // Damp moss flecks inside cave crevices
  for (let i = 0; i < 90; i++) {
    const x = rand() * size;
    const y = rand() * size;
    ctx.fillStyle = 'rgba(56, 108, 62, 0.34)';
    ctx.beginPath();
    ctx.arc(x, y, 4 + rand() * 9, 0, Math.PI * 2);
    ctx.fill();
  }

  return finishColorTexture(canvas);
}

function createDungeonFlagstoneTexture(): THREE.CanvasTexture {
  const size = 256;
  const [canvas, ctx] = makeTileCanvas(size);
  const rand = mulberry32(909);

  ctx.fillStyle = '#1E2229';
  ctx.fillRect(0, 0, size, size);

  const tiles = 4;
  const step = size / tiles;
  for (let r = 0; r < tiles; r++) {
    for (let c = 0; c < tiles; c++) {
      const ox = (r % 2) * (step * 0.45);
      const x = ((c * step + ox) % size) + 2;
      const y = r * step + 2;
      const w = step - 4;
      const h = step - 4;
      const tone = Math.round(64 + rand() * 24);
      for (const wrapX of [-size, 0, size]) {
        if (wrapX < 0 && x + w <= size) continue;
        if (wrapX > 0 && x >= 0) continue;
        ctx.fillStyle = `rgb(${tone}, ${tone + 3}, ${tone + 8})`;
        ctx.fillRect(x + wrapX, y, w, h);
        ctx.strokeStyle = 'rgba(130, 142, 160, 0.14)';
        ctx.lineWidth = 1.5;
        ctx.strokeRect(x + wrapX + 1, y + 1, w - 2, h - 2);
      }
      // Occasional crack
      if (rand() > 0.5) {
        ctx.strokeStyle = 'rgba(18, 20, 26, 0.55)';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(x + w * 0.2, y + h * 0.25);
        ctx.lineTo(x + w * 0.52, y + h * 0.55);
        ctx.lineTo(x + w * 0.78, y + h * 0.48);
        ctx.stroke();
      }
    }
  }

  // Mossy joints
  for (let i = 0; i < 65; i++) {
    const x = rand() * size;
    const y = rand() * size;
    ctx.fillStyle = 'rgba(58, 108, 60, 0.32)';
    ctx.beginPath();
    ctx.arc(x, y, 3 + rand() * 7, 0, Math.PI * 2);
    ctx.fill();
  }

  return finishColorTexture(canvas);
}

function createCastleFloorTexture(): THREE.CanvasTexture {
  const size = 256;
  const [canvas, ctx] = makeTileCanvas(size);
  const rand = mulberry32(1010);

  ctx.fillStyle = '#756F65';
  ctx.fillRect(0, 0, size, size);

  const n = 4;
  const step = size / n;
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      const shade = Math.round(145 + rand() * 26);
      ctx.fillStyle = `rgb(${shade + 8}, ${shade + 4}, ${shade - 4})`;
      ctx.fillRect(c * step + 2, r * step + 2, step - 4, step - 4);
      ctx.strokeStyle = 'rgba(255, 250, 240, 0.22)';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(c * step + 3, r * step + 3, step - 6, step - 6);
    }
  }
  return finishColorTexture(canvas);
}

function createCastleWallTexture(): THREE.CanvasTexture {
  const size = 256;
  const [canvas, ctx] = makeTileCanvas(size);
  const rand = mulberry32(1111);

  ctx.fillStyle = '#625E5A';
  ctx.fillRect(0, 0, size, size);

  const rows = 6;
  const cols = 4;
  const bh = size / rows;
  const bw = size / cols;
  for (let r = 0; r < rows; r++) {
    const off = (r % 2) * (bw * 0.5);
    for (let c = -1; c <= cols; c++) {
      const v = Math.round(130 + rand() * 28);
      ctx.fillStyle = `rgb(${v + 6}, ${v + 2}, ${v - 4})`;
      ctx.fillRect(c * bw + off + 2, r * bh + 2, bw - 4, bh - 4);
    }
  }
  return finishColorTexture(canvas);
}

function createScifiDeckTexture(): THREE.CanvasTexture {
  const size = 256;
  const [canvas, ctx] = makeTileCanvas(size);

  ctx.fillStyle = '#1E2534';
  ctx.fillRect(0, 0, size, size);

  ctx.strokeStyle = '#33415C';
  ctx.lineWidth = 3;
  ctx.strokeRect(4, 4, size - 8, size - 8);
  ctx.strokeRect(size / 2 + 4, 4, size / 2 - 8, size / 2 - 8);
  ctx.strokeRect(4, size / 2 + 4, size / 2 - 8, size / 2 - 8);

  // Ribbed treads
  ctx.fillStyle = '#2A344B';
  for (let i = 20; i < 110; i += 14) {
    ctx.fillRect(20, i, 84, 5);
    ctx.fillRect(148, i + 128, 84, 5);
  }

  // Cyan micro conduit line
  ctx.fillStyle = 'rgba(56, 189, 248, 0.5)';
  ctx.fillRect(0, size / 2 - 2, size, 4);
  ctx.fillRect(size / 2 - 2, 0, 4, size);

  return finishColorTexture(canvas);
}

function createDirtTrailTexture(): THREE.CanvasTexture {
  const size = 512;
  const [canvas, ctx] = makeTileCanvas(size);
  const rand = mulberry32(1212);

  // High-detail compacted earthy trail with multi-scale grain, subtle striations & warm mineral variance
  const imgData = ctx.createImageData(size, size);
  const data = imgData.data;
  for (let py = 0; py < size; py++) {
    const v = py / size;
    for (let px = 0; px < size; px++) {
      const u = px / size;
      const n1 = sampleSeamlessFbm(u, v, 1212, 3, 4, false);
      const n2 = sampleSeamlessFbm(u + 0.31, v + 0.47, 1229, 8, 3, true);
      const nFine = sampleSeamlessFbm(u + 0.17, v + 0.63, 1261, 20, 2, false);
      const striation = sampleSeamlessFbm(u * 0.65, v * 2.4, 1247, 5, 2, false);
      const grit = ((Math.sin(px * 12.9898 + py * 78.233) * 43758.5453) % 1 + 1) % 1;
      const blend = n1 * 0.44 + n2 * 0.24 + nFine * 0.18 + striation * 0.14 + (grit - 0.5) * 0.08;
      const r = Math.max(76, Math.min(212, Math.round(115 + blend * 60)));
      const g = Math.max(58, Math.min(182, Math.round(90 + blend * 49)));
      const b = Math.max(40, Math.min(148, Math.round(66 + blend * 38)));
      const idx = (py * size + px) * 4;
      data[idx] = r;
      data[idx + 1] = g;
      data[idx + 2] = b;
      data[idx + 3] = 255;
    }
  }
  ctx.putImageData(imgData, 0, 0);

  // Crushed stone, flint grit, dry soil clods, and embedded tiny pebbles
  for (let i = 0; i < 420; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const w = 1.8 + rand() * 5.2;
    const h = 1.2 + rand() * 3.6;
    const ang = rand() * Math.PI;
    const pick = rand();
    ctx.fillStyle =
      pick > 0.72
        ? 'rgba(206, 194, 174, 0.46)'
        : pick > 0.36
        ? 'rgba(136, 108, 78, 0.38)'
        : 'rgba(62, 44, 29, 0.44)';
    drawWrappedBounds(size, x - 7, x + 7, y - 7, y + 7, (ox, oy) => {
      ctx.save();
      ctx.translate(x + ox, y + oy);
      ctx.rotate(ang);
      ctx.beginPath();
      ctx.moveTo(-w * 0.52, -h * 0.32);
      ctx.lineTo(w * 0.15, -h * 0.54);
      ctx.lineTo(w * 0.54, h * 0.1);
      ctx.lineTo(w * 0.06, h * 0.52);
      ctx.lineTo(-w * 0.44, h * 0.28);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    });
  }

  // Fine organic dried root/straw flecks
  for (let i = 0; i < 120; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const len = 5 + rand() * 13;
    const ang = rand() * Math.PI * 2;
    ctx.strokeStyle = rand() > 0.45 ? 'rgba(68, 48, 30, 0.34)' : 'rgba(176, 150, 110, 0.24)';
    ctx.lineWidth = 0.8 + rand() * 0.9;
    drawWrappedBounds(size, x - len, x + len, y - len, y + len, (ox, oy) => {
      ctx.beginPath();
      ctx.moveTo(x + ox, y + oy);
      ctx.lineTo(x + ox + Math.cos(ang) * len, y + oy + Math.sin(ang) * len);
      ctx.stroke();
    });
  }

  return finishColorTexture(canvas);
}

function createLeavesFloorTextures(): { map: THREE.CanvasTexture; bump: THREE.CanvasTexture } {
  const size = 512;
  const [canvas, ctx] = makeTileCanvas(size);
  const [bCanvas, bCtx] = makeTileCanvas(size);
  const rand = mulberry32(1313);

  // Seamless 512x512 dark woodland humus underlayment + bump
  const imgData = ctx.createImageData(size, size);
  const data = imgData.data;
  const bDataImg = bCtx.createImageData(size, size);
  const bData = bDataImg.data;
  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const n1 = sampleSeamlessFbm(u, v, 13.1, 3, 4, false);
      const n2 = sampleSeamlessFbm(u + 0.27, v - 0.19, 29.3, 12, 2, true);
      const t = Math.max(0, Math.min(1, n1 * 0.64 + n2 * 0.36));
      const idx = (y * size + x) * 4;
      data[idx] = Math.round(44 + t * 42);
      data[idx + 1] = Math.round(30 + t * 28);
      data[idx + 2] = Math.round(18 + t * 18);
      data[idx + 3] = 255;
      const bv = Math.round(34 + t * 68);
      bData[idx] = bv;
      bData[idx + 1] = bv;
      bData[idx + 2] = bv;
      bData[idx + 3] = 255;
    }
  }
  ctx.putImageData(imgData, 0, 0);
  bCtx.putImageData(bDataImg, 0, 0);

  const drawFallenLeaf = (
    target: CanvasRenderingContext2D,
    cx: number,
    cy: number,
    len: number,
    wid: number,
    ang: number,
    fill: string,
    vein?: string,
    isOak?: boolean
  ) => {
    target.save();
    target.translate(cx, cy);
    target.rotate(ang);
    target.beginPath();
    if (isOak) {
      target.moveTo(-len * 0.55, 0);
      target.bezierCurveTo(-len * 0.36, -wid * 0.42, -len * 0.18, -wid * 0.85, -len * 0.04, -wid * 0.45);
      target.bezierCurveTo(len * 0.08, -wid * 0.96, len * 0.26, -wid * 0.88, len * 0.32, -wid * 0.44);
      target.bezierCurveTo(len * 0.44, -wid * 0.58, len * 0.54, -wid * 0.18, len * 0.55, 0);
      target.bezierCurveTo(len * 0.54, wid * 0.18, len * 0.44, wid * 0.58, len * 0.32, wid * 0.44);
      target.bezierCurveTo(len * 0.26, wid * 0.88, len * 0.08, wid * 0.96, -len * 0.04, wid * 0.45);
      target.bezierCurveTo(-len * 0.18, wid * 0.85, -len * 0.36, wid * 0.42, -len * 0.55, 0);
    } else {
      target.moveTo(-len * 0.56, 0);
      target.quadraticCurveTo(-len * 0.1, -wid * 0.86, len * 0.54, 0);
      target.quadraticCurveTo(-len * 0.1, wid * 0.86, -len * 0.56, 0);
    }
    target.closePath();
    target.fillStyle = fill;
    target.fill();
    if (vein) {
      target.strokeStyle = vein;
      target.lineWidth = 0.9;
      target.beginPath();
      target.moveTo(-len * 0.56, 0);
      target.lineTo(len * 0.42, 0);
      target.moveTo(-len * 0.16, 0);
      target.lineTo(len * 0.04, -wid * 0.42);
      target.moveTo(-len * 0.16, 0);
      target.lineTo(len * 0.04, wid * 0.42);
      target.moveTo(len * 0.08, 0);
      target.lineTo(len * 0.24, -wid * 0.34);
      target.moveTo(len * 0.08, 0);
      target.lineTo(len * 0.24, wid * 0.34);
      target.stroke();
    }
    target.restore();
  };

  // Multi-layered woodland fallen leaves (deep damp brown bottom -> warm russet/ochre top)
  const leafPalette = [
    '#6E3E20',
    '#8A4D24',
    '#A85E29',
    '#C47A30',
    '#D49B3E',
    '#784228',
    '#5C632E',
    '#9B4124',
  ];
  for (let pass = 0; pass < 3; pass++) {
    const count = pass === 0 ? 220 : pass === 1 ? 240 : 210;
    const bBase = pass === 0 ? 110 : pass === 1 ? 168 : 222;
    for (let i = 0; i < count; i++) {
      const x = rand() * size;
      const y = rand() * size;
      const len = (pass === 2 ? 12 : 10) + rand() * 14;
      const wid = len * (0.46 + rand() * 0.22);
      const ang = rand() * Math.PI * 2;
      const col = leafPalette[Math.floor(rand() * leafPalette.length)];
      const isOak = rand() > 0.48;
      const pad = len * 0.72 + 4;
      const bv = Math.min(255, Math.round(bBase + (rand() - 0.5) * 36));
      drawWrappedBounds(size, x - pad, x + pad, y - pad, y + pad, (ox, oy) => {
        drawFallenLeaf(ctx, x + ox + 1.8, y + oy + 2.2, len, wid, ang, 'rgba(18, 10, 5, 0.38)', undefined, isOak);
        drawFallenLeaf(ctx, x + ox, y + oy, len, wid, ang, col, 'rgba(245, 224, 178, 0.24)', isOak);
        drawFallenLeaf(bCtx, x + ox, y + oy, len, wid, ang, `rgb(${bv},${bv},${bv})`, 'rgba(255,255,255,0.34)', isOak);
      });
    }
  }

  // Scattered broken forest twigs & acorns slivers
  for (let i = 0; i < 65; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const len = 10 + rand() * 24;
    const ang = rand() * Math.PI * 2;
    const pad = len + 3;
    drawWrappedBounds(size, x - pad, x + pad, y - pad, y + pad, (ox, oy) => {
      ctx.strokeStyle = 'rgba(54, 34, 18, 0.76)';
      ctx.lineWidth = 1.6 + rand() * 1.4;
      ctx.beginPath();
      ctx.moveTo(x + ox, y + oy);
      ctx.lineTo(x + ox + Math.cos(ang) * len, y + oy + Math.sin(ang) * len);
      ctx.stroke();

      bCtx.strokeStyle = 'rgba(240, 240, 240, 0.72)';
      bCtx.lineWidth = ctx.lineWidth;
      bCtx.beginPath();
      bCtx.moveTo(x + ox, y + oy);
      bCtx.lineTo(x + ox + Math.cos(ang) * len, y + oy + Math.sin(ang) * len);
      bCtx.stroke();
    });
  }

  const map = finishColorTexture(canvas);
  const bump = finishDataTexture(bCanvas);
  map.anisotropy = 8;
  bump.anisotropy = 8;
  return { map, bump };
}

function createClumpyDirtTextures(): { map: THREE.CanvasTexture; bump: THREE.CanvasTexture } {
  const size = 512;
  const [canvas, ctx] = makeTileCanvas(size);
  const [bumpCanvas, bCtx] = makeTileCanvas(size);
  const rand = mulberry32(1419);

  // Rich 512x512 earthy muddy loam with synchronized clod/pebble/fissure heightmap
  const imgData = ctx.createImageData(size, size);
  const data = imgData.data;
  const bumpImg = bCtx.createImageData(size, size);
  const bData = bumpImg.data;

  for (let py = 0; py < size; py++) {
    const v = py / size;
    for (let px = 0; px < size; px++) {
      const u = px / size;
      const nBroad = sampleSeamlessFbm(u, v, 1419, 3, 4, false);
      const nRidged = sampleSeamlessFbm(u + 0.19, v + 0.27, 1433, 7, 3, true);
      const nClod = sampleSeamlessFbm(u + 0.61, v + 0.13, 1471, 14, 3, true);
      const nMicro = sampleSeamlessFbm(u + 0.43, v + 0.61, 1451, 28, 2, false);
      // Subtle dried-mud fracture hairlines where ridged noise dips near zero
      const crackRaw = Math.abs(sampleSeamlessFbm(u + 0.08, v + 0.72, 1493, 6, 2, false) - 0.5);
      const crackMask = crackRaw < 0.022 ? 1.0 - crackRaw / 0.022 : 0.0;
      const fineSand = ((Math.sin(px * 127.1 + py * 311.7) * 43758.5453) % 1 + 1) % 1;

      const hVal = Math.max(
        0,
        Math.min(
          1,
          nBroad * 0.34 +
            nRidged * 0.30 +
            nClod * 0.22 +
            nMicro * 0.14 +
            (fineSand - 0.5) * 0.08 -
            crackMask * 0.32
        )
      );

      // Keep the same rich earthy muddy brown tone while adding micro-cavity & mineral depth
      const shade = hVal * 0.92 + (nBroad - 0.5) * 0.12;
      const warmClay = Math.max(0, nClod - 0.55) * 24;
      const r = Math.max(28, Math.min(136, Math.round(48 + shade * 60 + warmClay * 0.55 - crackMask * 20)));
      const g = Math.max(19, Math.min(104, Math.round(34 + shade * 46 + warmClay * 0.32 - crackMask * 15)));
      const b = Math.max(12, Math.min(78, Math.round(22 + shade * 33 - crackMask * 10)));

      const idx = (py * size + px) * 4;
      data[idx] = r;
      data[idx + 1] = g;
      data[idx + 2] = b;
      data[idx + 3] = 255;

      const bv = Math.max(0, Math.min(255, Math.round(hVal * 235)));
      bData[idx] = bv;
      bData[idx + 1] = bv;
      bData[idx + 2] = bv;
      bData[idx + 3] = 255;
    }
  }
  ctx.putImageData(imgData, 0, 0);
  bCtx.putImageData(bumpImg, 0, 0);

  // Recessed dark damp mud depressions & boot/rain craters (drawn on both albedo and bump)
  for (let i = 0; i < 65; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const rx = 8 + rand() * 20;
    const ry = 6 + rand() * 16;
    const ang = rand() * Math.PI;
    const pad = Math.max(rx, ry) + 2;
    drawWrappedBounds(size, x - pad, x + pad, y - pad, y + pad, (ox, oy) => {
      ctx.save();
      ctx.translate(x + ox, y + oy);
      ctx.rotate(ang);
      const cg = ctx.createRadialGradient(0, 0, 1, 0, 0, rx);
      cg.addColorStop(0, 'rgba(24, 15, 8, 0.42)');
      cg.addColorStop(0.7, 'rgba(34, 22, 13, 0.22)');
      cg.addColorStop(1, 'rgba(34, 22, 13, 0)');
      ctx.fillStyle = cg;
      ctx.scale(1, ry / rx);
      ctx.beginPath();
      ctx.arc(0, 0, rx, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      bCtx.save();
      bCtx.translate(x + ox, y + oy);
      bCtx.rotate(ang);
      const bg = bCtx.createRadialGradient(0, 0, 1, 0, 0, rx);
      bg.addColorStop(0, 'rgba(12, 12, 12, 0.62)');
      bg.addColorStop(0.75, 'rgba(42, 42, 42, 0.28)');
      bg.addColorStop(1, 'rgba(90, 90, 90, 0)');
      bCtx.fillStyle = bg;
      bCtx.scale(1, ry / rx);
      bCtx.beginPath();
      bCtx.arc(0, 0, rx, 0, Math.PI * 2);
      bCtx.fill();
      bCtx.restore();
    });
  }

  // Raised crumbly soil clods & earthy lumps (irregular polygons with rim shadow + high bump crest)
  for (let i = 0; i < 380; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const rx = 2.4 + rand() * 7.5;
    const ry = 1.8 + rand() * 5.8;
    const ang = rand() * Math.PI * 2;
    const sides = 5 + Math.floor(rand() * 3);
    const pts: Array<[number, number]> = [];
    for (let s = 0; s < sides; s++) {
      const a = (s / sides) * Math.PI * 2;
      const rr = 0.68 + rand() * 0.44;
      pts.push([Math.cos(a) * rx * rr, Math.sin(a) * ry * rr]);
    }
    const pad = Math.max(rx, ry) + 4;
    const isLightClod = rand() > 0.45;
    const clodFill = isLightClod
      ? `rgba(${Math.round(92 + rand() * 30)}, ${Math.round(67 + rand() * 24)}, ${Math.round(44 + rand() * 18)}, 0.62)`
      : `rgba(${Math.round(52 + rand() * 22)}, ${Math.round(37 + rand() * 16)}, ${Math.round(24 + rand() * 12)}, 0.66)`;
    const bumpShade = Math.round(175 + rand() * 75);

    drawWrappedBounds(size, x - pad, x + pad, y - pad, y + pad, (ox, oy) => {
      // Soft contact shadow under clod
      ctx.save();
      ctx.translate(x + ox + 1.4, y + oy + 1.5);
      ctx.rotate(ang);
      ctx.fillStyle = 'rgba(18, 11, 6, 0.36)';
      ctx.beginPath();
      pts.forEach(([px2, py2], idx2) => (idx2 === 0 ? ctx.moveTo(px2, py2) : ctx.lineTo(px2, py2)));
      ctx.closePath();
      ctx.fill();
      ctx.restore();

      // Soil clod body
      ctx.save();
      ctx.translate(x + ox, y + oy);
      ctx.rotate(ang);
      ctx.fillStyle = clodFill;
      ctx.beginPath();
      pts.forEach(([px2, py2], idx2) => (idx2 === 0 ? ctx.moveTo(px2, py2) : ctx.lineTo(px2, py2)));
      ctx.closePath();
      ctx.fill();
      ctx.restore();

      // Synchronized raised bump crest
      bCtx.save();
      bCtx.translate(x + ox, y + oy);
      bCtx.rotate(ang);
      bCtx.fillStyle = `rgba(${bumpShade}, ${bumpShade}, ${bumpShade}, 0.65)`;
      bCtx.beginPath();
      pts.forEach(([px2, py2], idx2) => (idx2 === 0 ? bCtx.moveTo(px2, py2) : bCtx.lineTo(px2, py2)));
      bCtx.closePath();
      bCtx.fill();
      bCtx.restore();
    });
  }

  // Embedded tiny gravel stones, quartz/ochre grit, & pebble bits (high bump relief!)
  for (let i = 0; i < 460; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const rx = 1.0 + rand() * 2.8;
    const ry = 0.8 + rand() * 2.2;
    const ang = rand() * Math.PI;
    const pick = rand();
    const stoneCol =
      pick > 0.72
        ? 'rgba(168, 152, 128, 0.68)'
        : pick > 0.38
        ? 'rgba(128, 108, 86, 0.62)'
        : 'rgba(84, 72, 62, 0.66)';
    const pad = Math.max(rx, ry) + 2;
    drawWrappedBounds(size, x - pad, x + pad, y - pad, y + pad, (ox, oy) => {
      ctx.save();
      ctx.translate(x + ox, y + oy);
      ctx.rotate(ang);
      ctx.fillStyle = stoneCol;
      ctx.beginPath();
      ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      bCtx.save();
      bCtx.translate(x + ox, y + oy);
      bCtx.rotate(ang);
      bCtx.fillStyle = 'rgba(248, 248, 248, 0.78)';
      bCtx.beginPath();
      bCtx.ellipse(0, 0, rx * 0.95, ry * 0.95, 0, 0, Math.PI * 2);
      bCtx.fill();
      bCtx.restore();
    });
  }

  // Fine organic root fibrils, tiny woody twig slivers, & dark humus flecks
  for (let i = 0; i < 210; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const len = 6 + rand() * 18;
    const ang = rand() * Math.PI * 2;
    const isLight = rand() > 0.58;
    ctx.strokeStyle = isLight ? 'rgba(128, 96, 66, 0.36)' : 'rgba(26, 17, 10, 0.44)';
    ctx.lineWidth = 0.9 + rand() * 1.2;
    bCtx.strokeStyle = isLight ? 'rgba(210, 210, 210, 0.32)' : 'rgba(32, 32, 32, 0.38)';
    bCtx.lineWidth = ctx.lineWidth;
    drawWrappedBounds(size, x - len, x + len, y - len, y + len, (ox, oy) => {
      const mx = x + ox + Math.cos(ang + 0.35) * (len * 0.55);
      const my = y + oy + Math.sin(ang + 0.35) * (len * 0.55);
      const ex = x + ox + Math.cos(ang) * len;
      const ey = y + oy + Math.sin(ang) * len;
      ctx.beginPath();
      ctx.moveTo(x + ox, y + oy);
      ctx.quadraticCurveTo(mx, my, ex, ey);
      ctx.stroke();

      bCtx.beginPath();
      bCtx.moveTo(x + ox, y + oy);
      bCtx.quadraticCurveTo(mx, my, ex, ey);
      bCtx.stroke();
    });
  }

  return {
    map: finishColorTexture(canvas),
    bump: finishDataTexture(bumpCanvas),
  };
}

function createForestGroundTextures(): { map: THREE.CanvasTexture; bump: THREE.CanvasTexture } {
  const size = 512;
  const [canvas, ctx] = makeTileCanvas(size);
  const [bCanvas, bCtx] = makeTileCanvas(size);
  const rand = mulberry32(2411);

  const img = ctx.createImageData(size, size);
  const data = img.data;
  const bImg = bCtx.createImageData(size, size);
  const bData = bImg.data;

  // Damp peat-rich woodland humus base with mossy patches & decomposed bark pockets
  for (let py = 0; py < size; py++) {
    const v = py / size;
    for (let px = 0; px < size; px++) {
      const u = px / size;
      const macro = sampleSeamlessFbm(u, v, 24.1, 2, 4, false);
      const mid = sampleSeamlessFbm(u + 0.19, v - 0.27, 41.7, 6, 3, true);
      const fine = sampleSeamlessFbm(u - 0.33, v + 0.41, 63.3, 18, 2, false);
      const mossMix = Math.max(0, macro * 0.65 + mid * 0.35 - 0.62) * 2.4;
      const h = Math.max(0, Math.min(1, macro * 0.42 + mid * 0.38 + fine * 0.20));

      const r = Math.round(42 + h * 46 - mossMix * 8);
      const g = Math.round(31 + h * 34 + mossMix * 24);
      const b = Math.round(20 + h * 22 - mossMix * 6);
      const idx = (py * size + px) * 4;
      data[idx] = Math.max(18, Math.min(132, r));
      data[idx + 1] = Math.max(16, Math.min(120, g));
      data[idx + 2] = Math.max(10, Math.min(84, b));
      data[idx + 3] = 255;

      const bv = Math.max(0, Math.min(255, Math.round(36 + h * 155)));
      bData[idx] = bv;
      bData[idx + 1] = bv;
      bData[idx + 2] = bv;
      bData[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  bCtx.putImageData(bImg, 0, 0);

  // Criss-crossing dry brown pine needles & woodland duff carpet (4 layers)
  for (let i = 0; i < 1650; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const len = 8 + rand() * 16;
    const ang = rand() * Math.PI * 2;
    const tone = rand();
    const cFill =
      tone > 0.72
        ? 'rgba(154, 102, 54, 0.56)'
        : tone > 0.42
        ? 'rgba(116, 74, 39, 0.54)'
        : tone > 0.16
        ? 'rgba(72, 46, 26, 0.56)'
        : 'rgba(84, 106, 48, 0.44)';
    const bv = tone > 0.42 ? 198 : 138;
    const pad = len + 3;
    drawWrappedBounds(size, x - pad, x + pad, y - pad, y + pad, (ox, oy) => {
      ctx.strokeStyle = cFill;
      ctx.lineWidth = 1.0 + rand() * 0.9;
      ctx.beginPath();
      ctx.moveTo(x + ox, y + oy);
      ctx.lineTo(x + ox + Math.cos(ang) * len, y + oy + Math.sin(ang) * len);
      ctx.stroke();

      bCtx.strokeStyle = `rgba(${bv},${bv},${bv},0.52)`;
      bCtx.lineWidth = ctx.lineWidth;
      bCtx.beginPath();
      bCtx.moveTo(x + ox, y + oy);
      bCtx.lineTo(x + ox + Math.cos(ang) * len, y + oy + Math.sin(ang) * len);
      bCtx.stroke();
    });
  }

  // Bark flakes, cone scales & woodland pebbles
  for (let i = 0; i < 180; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const rx = 2.5 + rand() * 5.8;
    const ry = 1.2 + rand() * 3.0;
    const ang = rand() * Math.PI * 2;
    const pad = Math.max(rx, ry) + 3;
    const darkBark = rand() > 0.45;
    drawWrappedBounds(size, x - pad, x + pad, y - pad, y + pad, (ox, oy) => {
      ctx.save();
      ctx.translate(x + ox, y + oy);
      ctx.rotate(ang);
      ctx.fillStyle = darkBark ? 'rgba(68, 42, 24, 0.72)' : 'rgba(138, 96, 62, 0.62)';
      ctx.fillRect(-rx, -ry, rx * 2, ry * 2);
      ctx.restore();

      bCtx.save();
      bCtx.translate(x + ox, y + oy);
      bCtx.rotate(ang);
      bCtx.fillStyle = 'rgba(218, 218, 218, 0.68)';
      bCtx.fillRect(-rx, -ry, rx * 2, ry * 2);
      bCtx.restore();
    });
  }

  const map = finishColorTexture(canvas);
  const bump = finishDataTexture(bCanvas);
  map.anisotropy = 8;
  bump.anisotropy = 8;
  return { map, bump };
}

function createFarmSoilTextures(): { map: THREE.CanvasTexture; bump: THREE.CanvasTexture } {
  const size = 512;
  const [canvas, ctx] = makeTileCanvas(size);
  const [bCanvas, bCtx] = makeTileCanvas(size);
  const rand = mulberry32(2517);

  const img = ctx.createImageData(size, size);
  const data = img.data;
  const bImg = bCtx.createImageData(size, size);
  const bData = bImg.data;

  // Aerated dark loamy garden soil with crumbly micro-aggregates
  for (let py = 0; py < size; py++) {
    const v = py / size;
    for (let px = 0; px < size; px++) {
      const u = px / size;
      const macro = sampleSeamlessFbm(u, v, 25.2, 3, 4, false);
      const clod = sampleSeamlessFbm(u + 0.14, v - 0.37, 52.3, 12, 3, true);
      const crumb = sampleSeamlessFbm(u - 0.29, v + 0.22, 74.9, 26, 2, false);
      const h = Math.max(0, Math.min(1, macro * 0.36 + clod * 0.38 + crumb * 0.26));

      const r = Math.round(38 + h * 58);
      const g = Math.round(25 + h * 41);
      const b = Math.round(16 + h * 28);
      const idx = (py * size + px) * 4;
      data[idx] = r;
      data[idx + 1] = g;
      data[idx + 2] = b;
      data[idx + 3] = 255;

      const bv = Math.max(0, Math.min(255, Math.round(28 + h * 196)));
      bData[idx] = bv;
      bData[idx + 1] = bv;
      bData[idx + 2] = bv;
      bData[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  bCtx.putImageData(bImg, 0, 0);

  // Soft organic loam crumbs & tiny white calcite/mineral specks
  for (let i = 0; i < 620; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const rx = 1.4 + rand() * 4.4;
    const ry = 1.2 + rand() * 3.8;
    const ang = rand() * Math.PI * 2;
    const light = rand() > 0.42;
    const col = light ? 'rgba(96, 66, 42, 0.56)' : 'rgba(28, 17, 10, 0.58)';
    const bShade = light ? 204 : 42;
    const pad = Math.max(rx, ry) + 2;
    drawWrappedBounds(size, x - pad, x + pad, y - pad, y + pad, (ox, oy) => {
      ctx.save();
      ctx.translate(x + ox, y + oy);
      ctx.rotate(ang);
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      bCtx.save();
      bCtx.translate(x + ox, y + oy);
      bCtx.rotate(ang);
      bCtx.fillStyle = `rgba(${bShade},${bShade},${bShade},0.58)`;
      bCtx.beginPath();
      bCtx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
      bCtx.fill();
      bCtx.restore();
    });
  }

  const map = finishColorTexture(canvas);
  const bump = finishDataTexture(bCanvas);
  map.anisotropy = 8;
  bump.anisotropy = 8;
  return { map, bump };
}

function createWetMudTextures(): { map: THREE.CanvasTexture; bump: THREE.CanvasTexture } {
  const size = 512;
  const [canvas, ctx] = makeTileCanvas(size);
  const [bCanvas, bCtx] = makeTileCanvas(size);
  const rand = mulberry32(2623);

  const img = ctx.createImageData(size, size);
  const data = img.data;
  const bImg = bCtx.createImageData(size, size);
  const bData = bImg.data;

  // Slick alluvial wet chocolate mud with glossy viscous swirl ridges
  for (let py = 0; py < size; py++) {
    const v = py / size;
    for (let px = 0; px < size; px++) {
      const u = px / size;
      const flow = sampleSeamlessFbm(u, v, 26.2, 2, 4, false);
      const ridge = sampleSeamlessFbm(u + flow * 0.22, v - flow * 0.18, 49.4, 5, 3, true);
      const silt = sampleSeamlessFbm(u - 0.11, v + 0.31, 88.1, 14, 2, false);
      const h = Math.max(0, Math.min(1, flow * 0.44 + ridge * 0.42 + silt * 0.14));

      const r = Math.round(28 + h * 54);
      const g = Math.round(19 + h * 39);
      const b = Math.round(13 + h * 27);
      const idx = (py * size + px) * 4;
      data[idx] = r;
      data[idx + 1] = g;
      data[idx + 2] = b;
      data[idx + 3] = 255;

      const bv = Math.max(0, Math.min(255, Math.round(24 + h * 204)));
      bData[idx] = bv;
      bData[idx + 1] = bv;
      bData[idx + 2] = bv;
      bData[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  bCtx.putImageData(bImg, 0, 0);

  // Mud depressions, rain/boot pockmarks with raised squeezed rims
  for (let i = 0; i < 85; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const rx = 7 + rand() * 19;
    const ry = rx * (0.65 + rand() * 0.45);
    const ang = rand() * Math.PI * 2;
    const pad = rx + 5;
    drawWrappedBounds(size, x - pad, x + pad, y - pad, y + pad, (ox, oy) => {
      ctx.save();
      ctx.translate(x + ox, y + oy);
      ctx.rotate(ang);
      const g = ctx.createRadialGradient(0, 0, 1, 0, 0, rx);
      g.addColorStop(0, 'rgba(18, 11, 7, 0.56)');
      g.addColorStop(0.76, 'rgba(42, 28, 19, 0.34)');
      g.addColorStop(0.92, 'rgba(84, 62, 44, 0.28)');
      g.addColorStop(1, 'rgba(84, 62, 44, 0)');
      ctx.fillStyle = g;
      ctx.scale(1, ry / rx);
      ctx.beginPath();
      ctx.arc(0, 0, rx, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      bCtx.save();
      bCtx.translate(x + ox, y + oy);
      bCtx.rotate(ang);
      const bg = bCtx.createRadialGradient(0, 0, 1, 0, 0, rx);
      bg.addColorStop(0, 'rgba(14, 14, 14, 0.72)');
      bg.addColorStop(0.78, 'rgba(205, 205, 205, 0.46)');
      bg.addColorStop(1, 'rgba(128, 128, 128, 0)');
      bCtx.fillStyle = bg;
      bCtx.scale(1, ry / rx);
      bCtx.beginPath();
      bCtx.arc(0, 0, rx, 0, Math.PI * 2);
      bCtx.fill();
      bCtx.restore();
    });
  }

  const map = finishColorTexture(canvas);
  const bump = finishDataTexture(bCanvas);
  map.anisotropy = 8;
  bump.anisotropy = 8;
  return { map, bump };
}

function createCrackedEarthTextures(): { map: THREE.CanvasTexture; bump: THREE.CanvasTexture } {
  const size = 512;
  const [canvas, ctx] = makeTileCanvas(size);
  const [bCanvas, bCtx] = makeTileCanvas(size);
  const rand = mulberry32(2731);

  // Build seamless periodic 8x8 Voronoi jittered seed grid for authentic polygonal clay plates
  const cells = 8;
  const seedX = new Float32Array(cells * cells);
  const seedY = new Float32Array(cells * cells);
  const plateShade = new Float32Array(cells * cells);
  for (let cy = 0; cy < cells; cy++) {
    for (let cx = 0; cx < cells; cx++) {
      const i = cy * cells + cx;
      seedX[i] = cx + 0.16 + rand() * 0.68;
      seedY[i] = cy + 0.16 + rand() * 0.68;
      plateShade[i] = (rand() - 0.5) * 0.18;
    }
  }

  const img = ctx.createImageData(size, size);
  const data = img.data;
  const bImg = bCtx.createImageData(size, size);
  const bData = bImg.data;

  for (let py = 0; py < size; py++) {
    const v = py / size;
    const gy = v * cells;
    const cy0 = Math.floor(gy);
    for (let px = 0; px < size; px++) {
      const u = px / size;
      const gx = u * cells;
      const cx0 = Math.floor(gx);
      const warpX = (sampleSeamlessFbm(u, v, 27.1, 4, 3, false) - 0.5) * 0.24;
      const warpY = (sampleSeamlessFbm(u + 0.37, v + 0.19, 41.3, 4, 3, false) - 0.5) * 0.24;
      const qx = gx + warpX;
      const qy = gy + warpY;

      let d1 = 99;
      let d2 = 99;
      let bestIdx = 0;
      for (let dy = -1; dy <= 1; dy++) {
        const ny = (cy0 + dy + cells) % cells;
        const shiftY = Math.floor((cy0 + dy) / cells) * cells - (cy0 + dy < 0 && cy0 + dy > -cells ? cells : 0);
        const wrapYOff = cy0 + dy < 0 ? -cells : cy0 + dy >= cells ? cells : 0;
        for (let dx = -1; dx <= 1; dx++) {
          const nx = (cx0 + dx + cells) % cells;
          const wrapXOff = cx0 + dx < 0 ? -cells : cx0 + dx >= cells ? cells : 0;
          const ci = ny * cells + nx;
          const sx = seedX[ci] + wrapXOff + shiftY * 0;
          const sy = seedY[ci] + wrapYOff;
          const d = Math.hypot(qx - sx, qy - sy);
          if (d < d1) {
            d2 = d1;
            d1 = d;
            bestIdx = ci;
          } else if (d < d2) {
            d2 = d;
          }
        }
      }

      // Edge distance between nearest & second-nearest Voronoi cell -> sharp desiccation cracks
      const edgeGap = Math.max(0, d2 - d1);
      const crackT = Math.min(1, edgeGap / 0.095);
      const curlHighlight = edgeGap >= 0.085 && edgeGap < 0.18 ? (1 - Math.abs(edgeGap - 0.13) / 0.05) * 0.18 : 0;
      const fineGrit = sampleSeamlessFbm(u, v, 53.7, 18, 2, false);
      const sandSpeck = ((Math.sin(px * 127.1 + py * 311.7) * 43758.5453) % 1 + 1) % 1;
      const plateT = Math.max(0, Math.min(1, 0.56 + plateShade[bestIdx] + (fineGrit - 0.5) * 0.22 + (sandSpeck - 0.5) * 0.1 + curlHighlight));
      const plateLum = (0.28 + plateT * 0.72) * (0.14 + crackT * 0.86);

      const r = Math.max(14, Math.min(185, Math.round(plateLum * 126)));
      const g = Math.max(10, Math.min(148, Math.round(plateLum * 92)));
      const b = Math.max(7, Math.min(116, Math.round(plateLum * 66)));

      const idx = (py * size + px) * 4;
      data[idx] = r;
      data[idx + 1] = g;
      data[idx + 2] = b;
      data[idx + 3] = 255;

      const plateBump = 110 + crackT * 108 + (fineGrit - 0.5) * 32 + curlHighlight * 90;
      const bv = Math.max(0, Math.min(255, Math.round(crackT < 0.45 ? crackT * 50 : plateBump)));
      bData[idx] = bv;
      bData[idx + 1] = bv;
      bData[idx + 2] = bv;
      bData[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  bCtx.putImageData(bImg, 0, 0);

  // Dusty gritty mineral particles scattered on the dry baked clay plates
  for (let i = 0; i < 380; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = 0.8 + rand() * 1.8;
    ctx.fillStyle = rand() > 0.5 ? 'rgba(176, 146, 114, 0.42)' : 'rgba(54, 36, 22, 0.44)';
    ctx.fillRect(x, y, r, r);
  }

  const map = finishColorTexture(canvas);
  const bump = finishDataTexture(bCanvas);
  map.anisotropy = 8;
  bump.anisotropy = 8;
  return { map, bump };
}

function createRockySoilTextures(): { map: THREE.CanvasTexture; bump: THREE.CanvasTexture } {
  const size = 512;
  const [canvas, ctx] = makeTileCanvas(size);
  const [bCanvas, bCtx] = makeTileCanvas(size);
  const rand = mulberry32(2839);

  const img = ctx.createImageData(size, size);
  const data = img.data;
  const bImg = bCtx.createImageData(size, size);
  const bData = bImg.data;

  // Coarse gritty dark umber earth matrix
  for (let py = 0; py < size; py++) {
    const v = py / size;
    for (let px = 0; px < size; px++) {
      const u = px / size;
      const n1 = sampleSeamlessFbm(u, v, 28.4, 3, 4, false);
      const n2 = sampleSeamlessFbm(u + 0.22, v - 0.14, 44.1, 11, 3, true);
      const grit = ((Math.sin(px * 91.7 + py * 217.3) * 43758.5453) % 1 + 1) % 1;
      const h = Math.max(0, Math.min(1, n1 * 0.45 + n2 * 0.40 + (grit - 0.5) * 0.15));

      const r = Math.round(40 + h * 54);
      const g = Math.round(28 + h * 40);
      const b = Math.round(19 + h * 28);
      const idx = (py * size + px) * 4;
      data[idx] = r;
      data[idx + 1] = g;
      data[idx + 2] = b;
      data[idx + 3] = 255;

      const bv = Math.max(0, Math.min(255, Math.round(32 + h * 116)));
      bData[idx] = bv;
      bData[idx + 1] = bv;
      bData[idx + 2] = bv;
      bData[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  bCtx.putImageData(bImg, 0, 0);

  const drawRockChip = (cx: number, cy: number, rx: number, ry: number, rot: number, tone: number, bumpV: number) => {
    const sides = 5 + Math.floor(rand() * 2);
    const pts: Array<[number, number]> = [];
    for (let s = 0; s < sides; s++) {
      const a = (s / sides) * Math.PI * 2 + (rand() - 0.5) * 0.28;
      const rr = 0.72 + rand() * 0.42;
      const lx = Math.cos(a) * rx * rr;
      const ly = Math.sin(a) * ry * rr;
      pts.push([cx + lx * Math.cos(rot) - ly * Math.sin(rot), cy + lx * Math.sin(rot) + ly * Math.cos(rot)]);
    }
    const pad = Math.max(rx, ry) * 1.4 + 3;
    const warm = Math.round((rand() - 0.45) * 24);
    const fill = `rgb(${Math.min(220, tone + warm)}, ${Math.min(220, tone + Math.round(warm * 0.4))}, ${Math.max(20, tone - Math.round(warm * 0.4) + 2)})`;
    drawWrappedBounds(size, cx - pad, cx + pad, cy - pad, cy + pad, (ox, oy) => {
      // Dark socket crevice around rock
      ctx.fillStyle = 'rgba(16, 10, 6, 0.62)';
      ctx.beginPath();
      pts.forEach(([px2, py2], idx2) => (idx2 === 0 ? ctx.moveTo(px2 + ox + 1.4, py2 + oy + 1.6) : ctx.lineTo(px2 + ox + 1.4, py2 + oy + 1.6)));
      ctx.closePath();
      ctx.fill();

      // Faceted stone chunk
      ctx.fillStyle = fill;
      ctx.beginPath();
      pts.forEach(([px2, py2], idx2) => (idx2 === 0 ? ctx.moveTo(px2 + ox, py2 + oy) : ctx.lineTo(px2 + ox, py2 + oy)));
      ctx.closePath();
      ctx.fill();

      // Crisp mineral edge bevel
      ctx.strokeStyle = 'rgba(220, 212, 198, 0.28)';
      ctx.lineWidth = 1.1;
      ctx.stroke();

      bCtx.fillStyle = `rgb(${bumpV},${bumpV},${bumpV})`;
      bCtx.beginPath();
      pts.forEach(([px2, py2], idx2) => (idx2 === 0 ? bCtx.moveTo(px2 + ox, py2 + oy) : bCtx.lineTo(px2 + ox, py2 + oy)));
      bCtx.closePath();
      bCtx.fill();
    });
  };

  // Fine gravel scree
  for (let i = 0; i < 620; i++) {
    drawRockChip(rand() * size, rand() * size, 1.8 + rand() * 3.6, 1.4 + rand() * 3.0, rand() * Math.PI, Math.round(68 + rand() * 68), Math.round(140 + rand() * 58));
  }
  // Bold angular rocks & basalt/slate chunks embedded in dirt
  for (let i = 0; i < 150; i++) {
    drawRockChip(rand() * size, rand() * size, 5.2 + rand() * 11.5, 4.0 + rand() * 9.0, rand() * Math.PI, Math.round(78 + rand() * 88), Math.round(186 + rand() * 64));
  }

  const map = finishColorTexture(canvas);
  const bump = finishDataTexture(bCanvas);
  map.anisotropy = 8;
  bump.anisotropy = 8;
  return { map, bump };
}

function deriveBumpFromCanvas(sourceCanvas: HTMLCanvasElement, contrast = 1.5, bias = -32): THREE.CanvasTexture {
  const size = sourceCanvas.width;
  const [bCanvas, bCtx] = makeTileCanvas(size);
  const sCtx = sourceCanvas.getContext('2d')!;
  const px = sCtx.getImageData(0, 0, size, size).data;
  const bImg = bCtx.createImageData(size, size);
  const bData = bImg.data;
  for (let i = 0; i < px.length; i += 4) {
    const lum = 0.299 * px[i] + 0.587 * px[i + 1] + 0.114 * px[i + 2];
    const bv = Math.max(0, Math.min(255, Math.round((lum + bias) * contrast)));
    bData[i] = bv;
    bData[i + 1] = bv;
    bData[i + 2] = bv;
    bData[i + 3] = 255;
  }
  bCtx.putImageData(bImg, 0, 0);
  const bump = finishDataTexture(bCanvas);
  bump.anisotropy = 8;
  return bump;
}

function createChamferedAshlarStoneTexture(): THREE.CanvasTexture {
  const size = 256;
  const [canvas, ctx] = makeTileCanvas(size);
  const rand = mulberry32(1515);

  ctx.fillStyle = '#363A42';
  ctx.fillRect(0, 0, size, size);

  const rows = 5;
  const cols = 4;
  const bh = size / rows;
  const bw = size / cols;

  for (let r = 0; r < rows; r++) {
    const offset = (r % 2) * (bw * 0.48);
    for (let c = -1; c <= cols; c++) {
      const x = c * bw + offset + 2.5;
      const y = r * bh + 2.5;
      const w = bw - 5;
      const h = bh - 5;
      const shade = Math.round(108 + rand() * 34);
      ctx.fillStyle = `rgb(${shade + 4}, ${shade + 2}, ${shade - 4})`;
      ctx.fillRect(x, y, w, h);
      // Chamfer highlight & shadow edge
      ctx.strokeStyle = 'rgba(235, 240, 248, 0.28)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(x + 1, y + h - 1);
      ctx.lineTo(x + 1, y + 1);
      ctx.lineTo(x + w - 1, y + 1);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(18, 22, 28, 0.42)';
      ctx.beginPath();
      ctx.moveTo(x + w - 1, y + 1);
      ctx.lineTo(x + w - 1, y + h - 1);
      ctx.lineTo(x + 1, y + h - 1);
      ctx.stroke();
    }
  }

  return finishColorTexture(canvas);
}

function drawWrappedBounds(
  size: number,
  minX: number,
  maxX: number,
  minY: number,
  maxY: number,
  drawFn: (ox: number, oy: number) => void
) {
  const crossLeft = minX < 0;
  const crossRight = maxX > size;
  const crossTop = minY < 0;
  const crossBottom = maxY > size;

  drawFn(0, 0);
  if (crossRight) drawFn(-size, 0);
  if (crossLeft) drawFn(size, 0);
  if (crossBottom) {
    drawFn(0, -size);
    if (crossRight) drawFn(-size, -size);
    if (crossLeft) drawFn(size, -size);
  }
  if (crossTop) {
    drawFn(0, size);
    if (crossRight) drawFn(-size, size);
    if (crossLeft) drawFn(size, size);
  }
}

function drawWrapped(
  size: number,
  drawFn: (ox: number, oy: number) => void,
  cx?: number,
  cy?: number,
  pad = 48
) {
  if (cx !== undefined && cy !== undefined) {
    drawWrappedBounds(size, cx - pad, cx + pad, cy - pad, cy + pad, drawFn);
    return;
  }
  drawWrappedBounds(size, -1, size + 1, -1, size + 1, drawFn);
}

function drawLeafBlade(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  len: number,
  wid: number,
  angle: number,
  fill: string,
  veinStroke?: string
) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(angle);
  ctx.beginPath();
  ctx.moveTo(0, -len * 0.5);
  ctx.quadraticCurveTo(wid * 0.85, -len * 0.1, 0, len * 0.5);
  ctx.quadraticCurveTo(-wid * 0.85, -len * 0.1, 0, -len * 0.5);
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  if (veinStroke) {
    ctx.strokeStyle = veinStroke;
    ctx.lineWidth = Math.max(0.8, wid * 0.08);
    ctx.beginPath();
    ctx.moveTo(0, -len * 0.38);
    ctx.lineTo(0, len * 0.36);
    ctx.stroke();
  }
  ctx.restore();
}

function createOakBarkTextures(): { map: THREE.CanvasTexture; bump: THREE.CanvasTexture } {
  const size = 512;
  const [canvas, ctx] = makeTileCanvas(size);
  const [bCanvas, bCtx] = makeTileCanvas(size);
  const rand = mulberry32(1414);

  // Warm weathered oak bark base
  ctx.fillStyle = '#7C5336';
  ctx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, size, size);

  // Broad vertical tonal variation bands
  for (let i = 0; i < 36; i++) {
    const bx = rand() * size;
    const bw = 12 + rand() * 28;
    const tone = rand();
    ctx.fillStyle =
      tone > 0.55
        ? 'rgba(148, 106, 72, 0.22)'
        : tone > 0.25
        ? 'rgba(84, 54, 34, 0.26)'
        : 'rgba(104, 72, 48, 0.22)';
    for (const ox of [-size, 0, size]) {
      if (ox < 0 && bx + bw <= size) continue;
      if (ox > 0 && bx >= 0) continue;
      ctx.fillRect(bx + ox, 0, bw, size);
    }
  }

  // Deep undulating vertical bark ridges & fissured furrows (seamlessly tiled in Y via 2*PI harmonics)
  const ridgeCount = 26;
  for (let r = 0; r < ridgeCount; r++) {
    const baseX = (r / ridgeCount) * size + (rand() - 0.5) * 10;
    const freq1 = 1 + Math.floor(rand() * 2);
    const freq2 = 2 + Math.floor(rand() * 3);
    const phase1 = rand() * Math.PI * 2;
    const phase2 = rand() * Math.PI * 2;
    const amp1 = 5 + rand() * 9;
    const amp2 = 2 + rand() * 4;
    const furrowW = 3.2 + rand() * 4.5;
    const ridgeW = 6.5 + rand() * 7.5;
    const maxOffset = amp1 + amp2 + furrowW + ridgeW;

    const tracePath = (c: CanvasRenderingContext2D, ox: number, shiftX: number) => {
      c.beginPath();
      const steps = 48;
      for (let s = 0; s <= steps; s++) {
        const t = s / steps;
        const y = t * size;
        const wave =
          Math.sin(t * Math.PI * 2 * freq1 + phase1) * amp1 +
          Math.sin(t * Math.PI * 2 * freq2 + phase2) * amp2;
        const x = baseX + wave + shiftX + ox;
        if (s === 0) c.moveTo(x, y);
        else c.lineTo(x, y);
      }
    };

    for (const ox of [-size, 0, size]) {
      if (ox < 0 && baseX + maxOffset <= size) continue;
      if (ox > 0 && baseX - maxOffset >= 0) continue;
      // Sunlit raised bark ridge beside the furrow
      tracePath(ctx, ox, furrowW * 0.72);
      ctx.strokeStyle = rand() > 0.4 ? 'rgba(164, 120, 84, 0.52)' : 'rgba(144, 102, 68, 0.48)';
      ctx.lineWidth = ridgeW;
      ctx.lineCap = 'round';
      ctx.stroke();

      tracePath(bCtx, ox, furrowW * 0.72);
      bCtx.strokeStyle = 'rgba(228, 228, 228, 0.62)';
      bCtx.lineWidth = ridgeW;
      bCtx.lineCap = 'round';
      bCtx.stroke();

      // Deep dark fissure trough
      tracePath(ctx, ox, 0);
      ctx.strokeStyle = 'rgba(42, 24, 14, 0.74)';
      ctx.lineWidth = furrowW;
      ctx.stroke();

      tracePath(bCtx, ox, 0);
      bCtx.strokeStyle = 'rgba(24, 24, 24, 0.78)';
      bCtx.lineWidth = furrowW;
      bCtx.stroke();
    }
  }

  // Fine fibrous bark grain striations & short diagonal bark splits
  for (let i = 0; i < 420; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const len = 16 + rand() * 44;
    const dx = (rand() - 0.5) * 6;
    const bright = rand() > 0.52;
    ctx.strokeStyle = bright ? 'rgba(182, 140, 102, 0.34)' : 'rgba(46, 28, 16, 0.42)';
    ctx.lineWidth = 1.2 + rand() * 1.6;
    bCtx.strokeStyle = bright ? 'rgba(215, 215, 215, 0.38)' : 'rgba(35, 35, 35, 0.46)';
    bCtx.lineWidth = ctx.lineWidth;
    drawWrappedBounds(
      size,
      Math.min(x, x + dx) - 2,
      Math.max(x, x + dx) + 2,
      y - 2,
      y + len + 2,
      (ox, oy) => {
        ctx.beginPath();
        ctx.moveTo(x + ox, y + oy);
        ctx.lineTo(x + ox + dx, y + oy + len);
        ctx.stroke();
        bCtx.beginPath();
        bCtx.moveTo(x + ox, y + oy);
        bCtx.lineTo(x + ox + dx, y + oy + len);
        bCtx.stroke();
      }
    );
  }

  // Occasional gnarled bark knots & soft weathered lichen flecks
  for (let i = 0; i < 6; i++) {
    const kx = rand() * size;
    const ky = rand() * size;
    const rx = 7 + rand() * 7;
    const ry = 12 + rand() * 11;
    drawWrappedBounds(size, kx - rx - 4, kx + rx + 4, ky - ry - 4, ky + ry + 4, (ox, oy) => {
      ctx.fillStyle = 'rgba(54, 34, 20, 0.72)';
      ctx.beginPath();
      ctx.ellipse(kx + ox, ky + oy, rx, ry, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(156, 114, 80, 0.65)';
      ctx.lineWidth = 3;
      ctx.stroke();

      bCtx.fillStyle = 'rgba(30, 30, 30, 0.78)';
      bCtx.beginPath();
      bCtx.ellipse(kx + ox, ky + oy, rx * 0.75, ry * 0.75, 0, 0, Math.PI * 2);
      bCtx.fill();
      bCtx.strokeStyle = 'rgba(235, 235, 235, 0.75)';
      bCtx.lineWidth = 4;
      bCtx.stroke();
    });
  }

  for (let i = 0; i < 28; i++) {
    const lx = rand() * size;
    const ly = rand() * size;
    const lr = 4 + rand() * 8;
    const lAngle = rand() * Math.PI;
    ctx.fillStyle = 'rgba(128, 146, 102, 0.22)';
    drawWrappedBounds(size, lx - lr * 1.3, lx + lr * 1.3, ly - lr * 1.3, ly + lr * 1.3, (ox, oy) => {
      ctx.beginPath();
      ctx.ellipse(lx + ox, ly + oy, lr * 0.75, lr * 1.25, lAngle, 0, Math.PI * 2);
      ctx.fill();
    });
  }

  return { map: finishColorTexture(canvas), bump: finishDataTexture(bCanvas) };
}

function createPineBarkTextures(): { map: THREE.CanvasTexture; bump: THREE.CanvasTexture } {
  const size = 512;
  const [canvas, ctx] = makeTileCanvas(size);
  const [bCanvas, bCtx] = makeTileCanvas(size);
  const rand = mulberry32(1515);

  // Deep dark carved conifer crevice base (inspired by warm stylized interlocking wood-bark plates)
  ctx.fillStyle = '#25140A';
  ctx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#181818';
  bCtx.fillRect(0, 0, size, size);

  // Non-uniform variable-width columns summing exactly to 1.0 (organic wide slabs + slim flanking strips!)
  const colWeights = [0.145, 0.088, 0.132, 0.168, 0.096, 0.128, 0.085, 0.158];
  const colStarts: number[] = [];
  const colWidths: number[] = [];
  let accumX = 0;
  for (const w of colWeights) {
    colStarts.push(accumX);
    colWidths.push(w * size);
    accumX += w * size;
  }

  for (let c = 0; c < colWeights.length; c++) {
    const cw = colWidths[c];
    const cxBase = colStarts[c] + cw * 0.5;
    const platesInCol = cw > 70 ? 2 + (c % 2) : 3 + (c % 2);
    const colStartY = ((c * 0.373 + rand() * 0.19) % 1.0) * size;
    let curY = colStartY;

    for (let p = 0; p < platesInCol; p++) {
      const isLast = p === platesInCol - 1;
      const avgH = size / platesInCol;
      const spanH = isLast ? size - (curY - colStartY) : avgH * (0.74 + rand() * 0.52);
      const cy = (curY + spanH * 0.5) % size;
      curY += spanH;

      const cx = cxBase + (rand() - 0.5) * 2.4;
      const pw = (cw - 3.2) * 0.5;
      const ph = (spanH - 4.2) * 0.5;
      const phase = rand() * Math.PI * 2;
      const topSlope = (rand() - 0.5) * 9.0;
      const botSlope = (rand() - 0.5) * 9.0;
      const sideWave = (rand() - 0.5) * Math.min(5.5, pw * 0.22);

      // Warm amber-cedar stylized palette with subtle natural per-plate warmth variation
      const toneShift = (rand() - 0.5) * 24;
      const rTone = Math.round(THREE.MathUtils.clamp(146 + toneShift, 114, 178));
      const gTone = Math.round(THREE.MathUtils.clamp(100 + toneShift * 0.72, 74, 128));
      const bTone = Math.round(THREE.MathUtils.clamp(64 + toneShift * 0.48, 44, 88));
      const bumpVal = Math.round(176 + rand() * 54);
      const hasSplit = pw > 24 && rand() > 0.38;
      const splitFromBot = rand() > 0.45;
      const splitOffX = (rand() - 0.5) * pw * 0.55;
      const splitDepth = ph * (0.36 + rand() * 0.34);
      const hasPinKnot = rand() > 0.42;
      const knotOffX = (rand() - 0.5) * pw * 0.7;
      const knotOffY = (rand() - 0.5) * ph * 0.6;

      const traceSlab = (target: CanvasRenderingContext2D, ox: number, oy: number, inset = 0) => {
        const x = cx + ox;
        const y = cy + oy;
        const w = Math.max(4, pw - inset);
        const h = Math.max(8, ph - inset);
        const r = Math.min(7, w * 0.34);
        target.beginPath();
        target.moveTo(x - w + r, y - h + topSlope);
        target.quadraticCurveTo(x, y - h + topSlope * 0.35 - 1.5, x + w - r, y - h - topSlope);
        target.quadraticCurveTo(x + w, y - h - topSlope + r * 0.5, x + w + sideWave * 0.4, y - h * 0.35);
        target.bezierCurveTo(
          x + w - sideWave,
          y - h * 0.05,
          x + w + sideWave * 0.8,
          y + h * 0.42,
          x + w - r * 0.3,
          y + h + botSlope - r
        );
        target.quadraticCurveTo(x + w - r * 0.4, y + h + botSlope, x + w - r * 1.4, y + h + botSlope);
        target.quadraticCurveTo(x, y + h + botSlope * 0.35 + 1.5, x - w + r * 1.4, y + h - botSlope);
        target.quadraticCurveTo(x - w + r * 0.2, y + h - botSlope, x - w - sideWave * 0.3, y + h * 0.4);
        target.bezierCurveTo(
          x - w + sideWave,
          y + h * 0.04,
          x - w - sideWave * 0.7,
          y - h * 0.42,
          x - w + r,
          y - h + topSlope
        );
        target.closePath();
      };

      drawWrappedBounds(size, cx - pw - 10, cx + pw + 10, cy - ph - 12, cy + ph + 12, (ox, oy) => {
        // Recessed crevice shadow beneath bark slab
        traceSlab(ctx, ox + 2.5, oy + 3.2, 0);
        ctx.fillStyle = 'rgba(24, 12, 5, 0.92)';
        ctx.fill();

        // Main sculpted bark plate with subtle horizontal cylindrical shading
        traceSlab(ctx, ox, oy, 0);
        const grad = ctx.createLinearGradient(cx + ox - pw, cy + oy, cx + ox + pw, cy + oy);
        grad.addColorStop(0.0, `rgb(${Math.min(255, rTone + 26)}, ${Math.min(255, gTone + 20)}, ${Math.min(255, bTone + 12)})`);
        grad.addColorStop(0.32, `rgb(${rTone}, ${gTone}, ${bTone})`);
        grad.addColorStop(0.82, `rgb(${Math.max(0, rTone - 18)}, ${Math.max(0, gTone - 15)}, ${Math.max(0, bTone - 12)})`);
        grad.addColorStop(1.0, `rgb(${Math.max(0, rTone - 38)}, ${Math.max(0, gTone - 30)}, ${Math.max(0, bTone - 22)})`);
        ctx.fillStyle = grad;
        ctx.fill();

        ctx.save();
        ctx.clip();

        // Soft painterly weathering shadow wash inside plate so no two slabs look identical
        const washGrad = ctx.createRadialGradient(
          cx + ox + Math.sin(phase) * pw * 0.4,
          cy + oy + Math.cos(phase) * ph * 0.35,
          2,
          cx + ox,
          cy + oy,
          Math.max(pw * 1.4, ph * 0.7)
        );
        washGrad.addColorStop(0, 'rgba(64, 38, 22, 0.24)');
        washGrad.addColorStop(1, 'rgba(64, 38, 22, 0.0)');
        ctx.fillStyle = washGrad;
        ctx.fillRect(cx + ox - pw - 8, cy + oy - ph - 12, pw * 2 + 16, ph * 2 + 24);

        // Warm sunlit beveled edge highlight (left & bottom chisel catch-light)
        traceSlab(ctx, ox + 2.2, oy + 1.8, 1.5);
        ctx.strokeStyle = `rgba(${Math.min(255, rTone + 56)}, ${Math.min(255, gTone + 44)}, ${Math.min(255, bTone + 26)}, 0.56)`;
        ctx.lineWidth = 3.2;
        ctx.stroke();

        // Flowing organic vertical grain strokes inside slab
        const grainCount = Math.max(2, Math.round(pw / 10));
        for (let g = 0; g < grainCount; g++) {
          const frac = grainCount === 1 ? 0 : (g / (grainCount - 1) - 0.5) * 1.4;
          const gx = cx + ox + frac * pw;
          const wobble = Math.sin(phase + g * 1.9) * 3.4;
          ctx.strokeStyle = g % 2 === 0 ? 'rgba(48, 26, 13, 0.36)' : 'rgba(218, 168, 118, 0.28)';
          ctx.lineWidth = 1.35;
          ctx.beginPath();
          ctx.moveTo(gx, cy + oy - ph * 0.88);
          ctx.bezierCurveTo(
            gx + wobble,
            cy + oy - ph * 0.28,
            gx - wobble * 0.8,
            cy + oy + ph * 0.28,
            gx + wobble * 0.35,
            cy + oy + ph * 0.88
          );
          ctx.stroke();
        }

        // Tapered V-split check biting into wide slabs (signature look from reference)
        if (hasSplit) {
          const sx = cx + ox + splitOffX;
          ctx.fillStyle = 'rgba(26, 13, 6, 0.94)';
          ctx.beginPath();
          if (splitFromBot) {
            ctx.moveTo(sx - 3.0, cy + oy + ph + 8);
            ctx.lineTo(sx + 0.6, cy + oy + ph - splitDepth);
            ctx.lineTo(sx + 3.0, cy + oy + ph + 8);
          } else {
            ctx.moveTo(sx - 3.0, cy + oy - ph - 8);
            ctx.lineTo(sx - 0.6, cy + oy - ph + splitDepth);
            ctx.lineTo(sx + 3.0, cy + oy - ph - 8);
          }
          ctx.closePath();
          ctx.fill();
        }

        // Tiny weathered vertical bark pin-knot / wood dimple
        if (hasPinKnot) {
          ctx.fillStyle = 'rgba(34, 18, 9, 0.72)';
          ctx.beginPath();
          ctx.ellipse(cx + ox + knotOffX, cy + oy + knotOffY, 1.5, 4.2, 0.05, 0, Math.PI * 2);
          ctx.fill();
        }

        ctx.restore();

        // Crisp dark carved crevice outline
        traceSlab(ctx, ox, oy, 0);
        ctx.strokeStyle = 'rgba(28, 14, 7, 0.92)';
        ctx.lineWidth = 2.6;
        ctx.stroke();

        // Matching deep-relief bump slab
        traceSlab(bCtx, ox, oy, 0);
        bCtx.fillStyle = `rgb(${bumpVal}, ${bumpVal}, ${bumpVal})`;
        bCtx.fill();
        bCtx.strokeStyle = 'rgba(18, 18, 18, 0.94)';
        bCtx.lineWidth = 3.2;
        bCtx.stroke();
      });
    }
  }

  return { map: finishColorTexture(canvas), bump: finishDataTexture(bCanvas) };
}

function createBirchBarkTextures(): { map: THREE.CanvasTexture; bump: THREE.CanvasTexture } {
  const size = 512;
  const [canvas, ctx] = makeTileCanvas(size);
  const [bCanvas, bCtx] = makeTileCanvas(size);
  const rand = mulberry32(1313);

  ctx.fillStyle = '#EFECE4';
  ctx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#C8C8C8';
  bCtx.fillRect(0, 0, size, size);

  // Organic papery birch peel patches & warm tan inner-bark peeks (wrapped in X & Y — no full-width horizontal stripes!)
  for (let i = 0; i < 110; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const rx = 28 + rand() * 56;
    const ry = 5 + rand() * 11;
    const warm = rand();
    const tilt = (rand() - 0.5) * 0.08;
    const fill =
      warm > 0.72
        ? 'rgba(210, 186, 150, 0.34)'
        : warm > 0.35
        ? 'rgba(226, 222, 212, 0.46)'
        : 'rgba(182, 178, 168, 0.3)';
    const bFill = warm > 0.5 ? 'rgba(225, 225, 225, 0.35)' : 'rgba(155, 155, 155, 0.3)';
    drawWrappedBounds(size, x - rx - 4, x + rx + 4, y - ry - 4, y + ry + 4, (ox, oy) => {
      ctx.fillStyle = fill;
      ctx.beginPath();
      ctx.ellipse(x + ox, y + oy, rx, ry, tilt, 0, Math.PI * 2);
      ctx.fill();

      bCtx.fillStyle = bFill;
      bCtx.beginPath();
      ctx.ellipse(x + ox, y + oy, rx, ry, tilt, 0, Math.PI * 2);
      bCtx.fill();
    });
  }

  // Tapered organic charcoal lenticels (classic birch dashes wrapped cleanly across X and Y)
  for (let i = 0; i < 135; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const w = 14 + rand() * 58;
    const h = 2.2 + rand() * 5.2;
    const dark = rand() > 0.28;
    const tilt = (rand() - 0.5) * 0.06;
    const cStyle = dark ? 'rgba(42, 39, 36, 0.86)' : 'rgba(98, 90, 80, 0.65)';
    const bStyle = dark ? 'rgba(42, 42, 42, 0.82)' : 'rgba(84, 84, 84, 0.62)';
    drawWrappedBounds(
      size,
      x - w * 0.5 - 3,
      x + w * 0.5 + 3,
      y - h * 0.5 - 3,
      y + h * 0.5 + 3,
      (ox, oy) => {
        ctx.fillStyle = cStyle;
        ctx.beginPath();
        ctx.ellipse(x + ox, y + oy, w * 0.5, h * 0.5, tilt, 0, Math.PI * 2);
        ctx.fill();
        bCtx.fillStyle = bStyle;
        bCtx.beginPath();
        bCtx.ellipse(x + ox, y + oy, w * 0.5, h * 0.5, 0, 0, Math.PI * 2);
        bCtx.fill();
      }
    );
  }

  // A few gnarled dark diamond bark knots / scars
  for (let i = 0; i < 12; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const w = 22 + rand() * 34;
    const h = 10 + rand() * 14;
    drawWrappedBounds(size, x - w * 0.5, x + w * 0.5, y - h * 0.7, y + h * 0.7, (ox, oy) => {
      ctx.fillStyle = 'rgba(48, 44, 40, 0.88)';
      ctx.beginPath();
      ctx.moveTo(x + ox - w * 0.5, y + oy);
      ctx.quadraticCurveTo(x + ox, y + oy - h * 0.7, x + ox + w * 0.5, y + oy);
      ctx.quadraticCurveTo(x + ox, y + oy + h * 0.7, x + ox - w * 0.5, y + oy);
      ctx.fill();

      bCtx.fillStyle = 'rgba(26, 26, 26, 0.9)';
      bCtx.beginPath();
      bCtx.moveTo(x + ox - w * 0.5, y + oy);
      bCtx.quadraticCurveTo(x + ox, y + oy - h * 0.7, x + ox + w * 0.5, y + oy);
      bCtx.quadraticCurveTo(x + ox, y + oy + h * 0.7, x + ox - w * 0.5, y + oy);
      bCtx.fill();
    });
  }

  return { map: finishColorTexture(canvas), bump: finishDataTexture(bCanvas) };
}

function createOakLeavesTextures(): { map: THREE.CanvasTexture; bump: THREE.CanvasTexture } {
  const size = 512;
  const [canvas, ctx] = makeTileCanvas(size);
  const [bCanvas, bCtx] = makeTileCanvas(size);
  const rand = mulberry32(1616);

  // Deep interior foliage shadow pockets (neutral-bright so instance green multiplies vividly)
  ctx.fillStyle = '#7A8672';
  ctx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#2B2B2B';
  bCtx.fillRect(0, 0, size, size);

  // Soft depth mottling
  for (let i = 0; i < 110; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = 18 + rand() * 32;
    const shade = Math.round(108 + rand() * 44);
    ctx.fillStyle = `rgba(${shade}, ${shade + 8}, ${shade - 8}, 0.45)`;
    drawWrappedBounds(size, x - r, x + r, y - r, y + r, (ox, oy) => {
      ctx.beginPath();
      ctx.arc(x + ox, y + oy, r, 0, Math.PI * 2);
      ctx.fill();
    });
  }

  // Three layered depths of overlapping broadleaf rosettes (shadow -> mid -> sunlit crown)
  const layers = [
    { count: 140, lenMin: 20, lenMax: 30, lumMin: 148, lumMax: 178, bumpMin: 78, bumpMax: 120, veins: false },
    { count: 165, lenMin: 18, lenMax: 27, lumMin: 186, lumMax: 218, bumpMin: 132, bumpMax: 182, veins: true },
    { count: 130, lenMin: 15, lenMax: 23, lumMin: 222, lumMax: 252, bumpMin: 192, bumpMax: 245, veins: true },
  ];

  for (const layer of layers) {
    for (let i = 0; i < layer.count; i++) {
      const cx = rand() * size;
      const cy = rand() * size;
      const rosetteCount = 3 + Math.floor(rand() * 3);
      const baseAngle = rand() * Math.PI * 2;
      const lum = Math.round(layer.lumMin + rand() * (layer.lumMax - layer.lumMin));
      const warmShift = Math.round((rand() - 0.45) * 14);
      const fill = `rgb(${Math.min(255, lum + warmShift)}, ${Math.min(255, lum + 5)}, ${Math.max(0, lum - 10 - warmShift * 0.5)})`;
      const vein = layer.veins ? `rgba(255, 255, 238, 0.36)` : undefined;
      const bVal = Math.round(layer.bumpMin + rand() * (layer.bumpMax - layer.bumpMin));
      const bFill = `rgb(${bVal}, ${bVal}, ${bVal})`;
      const bVein = layer.veins ? `rgba(255, 255, 255, 0.45)` : undefined;

      for (let k = 0; k < rosetteCount; k++) {
        const ang = baseAngle + (k / rosetteCount) * Math.PI * 2 + (rand() - 0.5) * 0.4;
        const len = layer.lenMin + rand() * (layer.lenMax - layer.lenMin);
        const wid = len * (0.48 + rand() * 0.14);
        const lx = cx + Math.cos(ang) * (len * 0.42);
        const ly = cy + Math.sin(ang) * (len * 0.42);
        const pad = len * 0.56 + 3;

        drawWrappedBounds(size, lx - pad, lx + pad, ly - pad, ly + pad, (ox, oy) => {
          // Soft drop shadow beneath each leaf for crisp separation
          drawLeafBlade(ctx, lx + ox + 1.5, ly + oy + 2.2, len, wid, ang + Math.PI * 0.5, 'rgba(38, 48, 34, 0.32)');
          drawLeafBlade(ctx, lx + ox, ly + oy, len, wid, ang + Math.PI * 0.5, fill, vein);
          drawLeafBlade(bCtx, lx + ox, ly + oy, len, wid, ang + Math.PI * 0.5, bFill, bVein);
        });
      }
    }
  }

  return { map: finishColorTexture(canvas), bump: finishDataTexture(bCanvas) };
}

function createPineLeavesTextures(): { map: THREE.CanvasTexture; bump: THREE.CanvasTexture } {
  const size = 512;
  const [canvas, ctx] = makeTileCanvas(size);
  const [bCanvas, bCtx] = makeTileCanvas(size);
  const rand = mulberry32(1717);

  // Shadowed evergreen bough interior
  ctx.fillStyle = '#70806E';
  ctx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#282828';
  bCtx.fillRect(0, 0, size, size);

  // Layered downward-fanning conifer needle sprays (matches cone/tier UV orientation)
  const layers = [
    { count: 160, lenMin: 24, lenMax: 36, lumMin: 142, lumMax: 175, bumpMin: 76, bumpMax: 122 },
    { count: 180, lenMin: 20, lenMax: 32, lumMin: 184, lumMax: 218, bumpMin: 136, bumpMax: 186 },
    { count: 140, lenMin: 16, lenMax: 26, lumMin: 222, lumMax: 252, bumpMin: 196, bumpMax: 248 },
  ];

  for (const layer of layers) {
    for (let i = 0; i < layer.count; i++) {
      const cx = rand() * size;
      const cy = rand() * size;
      const sprayAngle = Math.PI * 0.5 + (rand() - 0.5) * 0.55; // fanning downward along boughs
      const needles = 7 + Math.floor(rand() * 4);
      const len = layer.lenMin + rand() * (layer.lenMax - layer.lenMin);
      const lum = Math.round(layer.lumMin + rand() * (layer.lumMax - layer.lumMin));
      const bVal = Math.round(layer.bumpMin + rand() * (layer.bumpMax - layer.bumpMin));
      const pad = len + 4;

      drawWrappedBounds(size, cx - pad, cx + pad, cy - 4, cy + pad, (ox, oy) => {
        for (let n = 0; n < needles; n++) {
          const frac = (n / (needles - 1)) - 0.5;
          const ang = sprayAngle + frac * 1.15;
          const nLen = len * (1.0 - Math.abs(frac) * 0.32);
          const x0 = cx + ox;
          const y0 = cy + oy;
          const x1 = x0 + Math.cos(ang) * nLen;
          const y1 = y0 + Math.sin(ang) * nLen;

          // Subtle dark backing stroke for needle separation
          ctx.strokeStyle = 'rgba(34, 48, 36, 0.35)';
          ctx.lineWidth = 3.4;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(x0, y0 + 1.5);
          ctx.lineTo(x1, y1 + 1.5);
          ctx.stroke();

          // Bright needle frond
          const tipBoost = Math.round((1 - Math.abs(frac)) * 12);
          ctx.strokeStyle = `rgb(${Math.min(255, lum - 6 + tipBoost)}, ${Math.min(255, lum + 6 + tipBoost)}, ${Math.min(255, lum - 4 + tipBoost)})`;
          ctx.lineWidth = 2.1;
          ctx.beginPath();
          ctx.moveTo(x0, y0);
          ctx.lineTo(x1, y1);
          ctx.stroke();

          bCtx.strokeStyle = `rgb(${bVal}, ${bVal}, ${bVal})`;
          bCtx.lineWidth = 2.4;
          bCtx.lineCap = 'round';
          bCtx.beginPath();
          bCtx.moveTo(x0, y0);
          bCtx.lineTo(x1, y1);
          bCtx.stroke();
        }
      });
    }
  }

  return { map: finishColorTexture(canvas), bump: finishDataTexture(bCanvas) };
}

function createBirchLeavesTextures(): { map: THREE.CanvasTexture; bump: THREE.CanvasTexture } {
  const size = 512;
  const [canvas, ctx] = makeTileCanvas(size);
  const [bCanvas, bCtx] = makeTileCanvas(size);
  const rand = mulberry32(1818);

  // Airy dappled birch canopy interior
  ctx.fillStyle = '#899880';
  ctx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#383838';
  bCtx.fillRect(0, 0, size, size);

  const layers = [
    { count: 240, lenMin: 12, lenMax: 18, lumMin: 154, lumMax: 184, bumpMin: 82, bumpMax: 126 },
    { count: 280, lenMin: 11, lenMax: 16, lumMin: 194, lumMax: 226, bumpMin: 138, bumpMax: 190 },
    { count: 240, lenMin: 9, lenMax: 14, lumMin: 228, lumMax: 254, bumpMin: 198, bumpMax: 248 },
  ];

  for (const layer of layers) {
    for (let i = 0; i < layer.count; i++) {
      const cx = rand() * size;
      const cy = rand() * size;
      const ang = rand() * Math.PI * 2;
      const len = layer.lenMin + rand() * (layer.lenMax - layer.lenMin);
      const wid = len * 0.56;
      const lum = Math.round(layer.lumMin + rand() * (layer.lumMax - layer.lumMin));
      const bVal = Math.round(layer.bumpMin + rand() * (layer.bumpMax - layer.bumpMin));
      const fill = `rgb(${Math.min(255, lum + 4)}, ${Math.min(255, lum + 6)}, ${Math.max(0, lum - 12)})`;
      const bFill = `rgb(${bVal}, ${bVal}, ${bVal})`;
      const pad = len * 0.6 + 3;

      drawWrappedBounds(size, cx - pad, cx + pad, cy - pad, cy + pad, (ox, oy) => {
        drawLeafBlade(ctx, cx + ox + 1.2, cy + oy + 1.6, len, wid, ang, 'rgba(42, 54, 38, 0.28)');
        drawLeafBlade(ctx, cx + ox, cy + oy, len, wid, ang, fill, 'rgba(255, 255, 240, 0.3)');
        drawLeafBlade(bCtx, cx + ox, cy + oy, len, wid, ang, bFill);
      });
    }
  }

  return { map: finishColorTexture(canvas), bump: finishDataTexture(bCanvas) };
}

function createWoodRingsTexture(): THREE.CanvasTexture {
  const size = 256;
  const [canvas, ctx] = makeTileCanvas(size);
  const rand = mulberry32(1919);
  const cx = size * 0.5;
  const cy = size * 0.5;

  // Outer sapwood ring
  ctx.fillStyle = '#E2C496';
  ctx.fillRect(0, 0, size, size);

  // Heartwood warm radial gradient
  const grad = ctx.createRadialGradient(cx, cy, 4, cx, cy, size * 0.48);
  grad.addColorStop(0, '#B98856');
  grad.addColorStop(0.55, '#D4AE7A');
  grad.addColorStop(0.9, '#E4C89B');
  grad.addColorStop(1, '#754C2E');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  // Concentric organic annual growth rings
  for (let r = 8; r < size * 0.47; r += 6 + rand() * 3.5) {
    ctx.strokeStyle = rand() > 0.4 ? 'rgba(122, 80, 44, 0.48)' : 'rgba(154, 106, 62, 0.34)';
    ctx.lineWidth = 1.4 + rand() * 1.4;
    ctx.beginPath();
    const wobblePhase = rand() * Math.PI * 2;
    for (let a = 0; a <= 48; a++) {
      const ang = (a / 48) * Math.PI * 2;
      const rad = r + Math.sin(ang * 3 + wobblePhase) * 2.2 + Math.cos(ang * 5 - wobblePhase) * 1.1;
      const x = cx + Math.cos(ang) * rad;
      const y = cy + Math.sin(ang) * rad;
      if (a === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.stroke();
  }

  // Subtle radial drying cracks
  for (let i = 0; i < 6; i++) {
    const ang = rand() * Math.PI * 2;
    const len = 24 + rand() * 72;
    ctx.strokeStyle = 'rgba(72, 44, 24, 0.45)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + Math.cos(ang) * len, cy + Math.sin(ang) * len);
    ctx.stroke();
  }

  return finishColorTexture(canvas);
}

function copyCanvasToArraySlice(
  canvas: HTMLCanvasElement,
  dst: Uint8Array,
  layerIndex: number,
  targetSize = TERRAIN_ARRAY_TEX_SIZE
): void {
  const sliceByteSize = targetSize * targetSize * 4;
  const offset = layerIndex * sliceByteSize;
  let srcCanvas = canvas;
  if (canvas.width !== targetSize || canvas.height !== targetSize) {
    const [tmp, tmpCtx] = makeTileCanvas(targetSize);
    tmpCtx.drawImage(canvas, 0, 0, targetSize, targetSize);
    srcCanvas = tmp;
  }
  const ctx = srcCanvas.getContext('2d');
  if (!ctx) return;
  const px = ctx.getImageData(0, 0, targetSize, targetSize).data;
  dst.set(px, offset);
}

export function getTerrainTextureAtlas(): TerrainTextureAtlas {
  if (!cachedAtlas) {
    const texSize = TERRAIN_ARRAY_TEX_SIZE;
    const layerCount = TERRAIN_ARRAY_LAYER_COUNT;
    const colorArrayData = new Uint8Array(texSize * texSize * layerCount * 4);
    const bumpArrayData = new Uint8Array(texSize * texSize * layerCount * 4);

    const terrainColorArray = new THREE.DataArrayTexture(colorArrayData, texSize, texSize, layerCount);
    terrainColorArray.format = THREE.RGBAFormat;
    terrainColorArray.type = THREE.UnsignedByteType;
    terrainColorArray.colorSpace = THREE.SRGBColorSpace;
    terrainColorArray.wrapS = THREE.RepeatWrapping;
    terrainColorArray.wrapT = THREE.RepeatWrapping;
    terrainColorArray.generateMipmaps = true;
    terrainColorArray.minFilter = THREE.LinearMipmapLinearFilter;
    terrainColorArray.magFilter = THREE.LinearFilter;
    terrainColorArray.anisotropy = 8;

    const terrainBumpArray = new THREE.DataArrayTexture(bumpArrayData, texSize, texSize, layerCount);
    terrainBumpArray.format = THREE.RGBAFormat;
    terrainBumpArray.type = THREE.UnsignedByteType;
    terrainBumpArray.colorSpace = THREE.NoColorSpace;
    terrainBumpArray.wrapS = THREE.RepeatWrapping;
    terrainBumpArray.wrapT = THREE.RepeatWrapping;
    terrainBumpArray.generateMipmaps = true;
    terrainBumpArray.minFilter = THREE.LinearMipmapLinearFilter;
    terrainBumpArray.magFilter = THREE.LinearFilter;
    terrainBumpArray.anisotropy = 8;

    const grassTex = createGrassTextures();
    const sandTex = createSandTextures();
    const rockMap = createRockTexture();
    const rockBump = deriveBumpFromCanvas(rockMap.image as HTMLCanvasElement, 1.45, -36);
    const snowMap = createSnowTexture();
    const snowBump = deriveBumpFromCanvas(snowMap.image as HTMLCanvasElement, 2.2, -165);
    const mossTex = createMossTextures();
    const dirtTrailMap = createDirtTrailTexture();
    const dirtTrailBump = deriveBumpFromCanvas(dirtTrailMap.image as HTMLCanvasElement, 1.55, -52);
    const leavesTex = createLeavesFloorTextures();
    const clumpyDirtTex = createClumpyDirtTextures();
    const forestGroundTex = createForestGroundTextures();
    const farmSoilTex = createFarmSoilTextures();
    const wetMudTex = createWetMudTextures();
    const crackedEarthTex = createCrackedEarthTextures();
    const rockySoilTex = createRockySoilTextures();
    const riverbedTex = createRiverbedPebblesTextures((asyncColorCanvas, asyncBumpCanvas) => {
      copyCanvasToArraySlice(asyncColorCanvas, colorArrayData, TERRAIN_TEX_LAYER.RIVER_PEBBLES);
      copyCanvasToArraySlice(asyncBumpCanvas, bumpArrayData, TERRAIN_TEX_LAYER.RIVER_PEBBLES);
      terrainColorArray.needsUpdate = true;
      terrainBumpArray.needsUpdate = true;
      invalidateTerrainLayerThumbnail(TERRAIN_TEX_LAYER.RIVER_PEBBLES);
    });

    const packPair = (layer: number, colorTex: THREE.CanvasTexture, bumpTex: THREE.CanvasTexture) => {
      copyCanvasToArraySlice(colorTex.image as HTMLCanvasElement, colorArrayData, layer);
      copyCanvasToArraySlice(bumpTex.image as HTMLCanvasElement, bumpArrayData, layer);
    };

    packPair(TERRAIN_TEX_LAYER.GRASS, grassTex.map, grassTex.bump);
    packPair(TERRAIN_TEX_LAYER.DEEP_ROCKY_DIRT, clumpyDirtTex.map, clumpyDirtTex.bump);
    packPair(TERRAIN_TEX_LAYER.FOREST_GROUND, forestGroundTex.map, forestGroundTex.bump);
    packPair(TERRAIN_TEX_LAYER.FARM_SOIL, farmSoilTex.map, farmSoilTex.bump);
    packPair(TERRAIN_TEX_LAYER.WET_MUD, wetMudTex.map, wetMudTex.bump);
    packPair(TERRAIN_TEX_LAYER.CRACKED_EARTH, crackedEarthTex.map, crackedEarthTex.bump);
    packPair(TERRAIN_TEX_LAYER.ROCKY_SOIL, rockySoilTex.map, rockySoilTex.bump);
    packPair(TERRAIN_TEX_LAYER.COUNTRY_TRAIL, dirtTrailMap, dirtTrailBump);
    packPair(TERRAIN_TEX_LAYER.SAND, sandTex.map, sandTex.bump);
    packPair(TERRAIN_TEX_LAYER.FALLEN_LEAVES, leavesTex.map, leavesTex.bump);
    packPair(TERRAIN_TEX_LAYER.MOSS, mossTex.map, mossTex.bump);
    packPair(TERRAIN_TEX_LAYER.RIVER_PEBBLES, riverbedTex.map, riverbedTex.bump);
    packPair(TERRAIN_TEX_LAYER.ALPINE_ROCK, rockMap, rockBump);
    packPair(TERRAIN_TEX_LAYER.SNOW, snowMap, snowBump);
    terrainColorArray.needsUpdate = true;
    terrainBumpArray.needsUpdate = true;

    const oakBark = createOakBarkTextures();
    const pineBark = createPineBarkTextures();
    const birchBark = createBirchBarkTextures();
    const oakLeaves = createOakLeavesTextures();
    const pineLeaves = createPineLeavesTextures();
    const birchLeaves = createBirchLeavesTextures();

    cachedAtlas = {
      grass: grassTex.map,
      grassBump: grassTex.bump,
      sand: sandTex.map,
      sandBump: sandTex.bump,
      rock: rockMap,
      rockBump,
      snow: snowMap,
      snowBump,
      moss: mossTex.map,
      mossBump: mossTex.bump,
      cobble: createCobbleTexture(),
      riverbedPebbles: riverbedTex.map,
      riverbedPebblesBump: riverbedTex.bump,
      dirt: dirtTrailMap,
      dirtBump: clumpyDirtTex.bump,
      leavesFloor: leavesTex.map,
      leavesFloorBump: leavesTex.bump,
      clumpyDirt: clumpyDirtTex.map,
      forestGround: forestGroundTex.map,
      forestGroundBump: forestGroundTex.bump,
      farmSoil: farmSoilTex.map,
      farmSoilBump: farmSoilTex.bump,
      wetMud: wetMudTex.map,
      wetMudBump: wetMudTex.bump,
      crackedEarth: crackedEarthTex.map,
      crackedEarthBump: crackedEarthTex.bump,
      rockySoil: rockySoilTex.map,
      rockySoilBump: rockySoilTex.bump,
      terrainColorArray,
      terrainBumpArray,
      chamferedAshlarStone: createChamferedAshlarStoneTexture(),
      oakBark: oakBark.map,
      oakBarkBump: oakBark.bump,
      pineBark: pineBark.map,
      pineBarkBump: pineBark.bump,
      birchBark: birchBark.map,
      birchBarkBump: birchBark.bump,
      oakLeaves: oakLeaves.map,
      oakLeavesBump: oakLeaves.bump,
      pineLeaves: pineLeaves.map,
      pineLeavesBump: pineLeaves.bump,
      birchLeaves: birchLeaves.map,
      birchLeavesBump: birchLeaves.bump,
      woodRings: createWoodRingsTexture(),
      dampStoneBrick: createDampStoneBrickTexture(),
      craggyCaveRock: createCraggyCaveRockTexture(),
      dungeonFlagstone: createDungeonFlagstoneTexture(),
      castleFloor: createCastleFloorTexture(),
      castleWall: createCastleWallTexture(),
      scifiDeck: createScifiDeckTexture(),
      waterNormal: createWaterNormalTexture(),
      toonGradient: createToonGradientTexture(),
      glowSprite: createGlowSpriteTexture(),
    };
  }
  return cachedAtlas;
}

const terrainLayerThumbCache = new Map<string, string>();
const terrainThumbListeners = new Set<() => void>();

function invalidateTerrainLayerThumbnail(layerIndex: number): void {
  const prefix = `${layerIndex}:`;
  for (const key of terrainLayerThumbCache.keys()) {
    if (key.startsWith(prefix)) {
      terrainLayerThumbCache.delete(key);
    }
  }
  terrainThumbListeners.forEach((cb) => {
    try {
      cb();
    } catch {
      // Ignore subscriber errors
    }
  });
}

export function subscribeTerrainThumbnailUpdates(cb: () => void): () => void {
  terrainThumbListeners.add(cb);
  return () => {
    terrainThumbListeners.delete(cb);
  };
}

export function resolveTerrainSlotLayer(
  slotId: TerrainTextureSlotId,
  dirtTextureId?: GroundTexturePresetId
): number {
  switch (slotId) {
    case 'grass':
      return TERRAIN_TEX_LAYER.GRASS;
    case 'dirt':
      return resolveGroundTextureLayer(dirtTextureId);
    case 'soil':
      return TERRAIN_TEX_LAYER.FARM_SOIL;
    case 'sand':
      return TERRAIN_TEX_LAYER.SAND;
    case 'rocks':
      return TERRAIN_TEX_LAYER.ALPINE_ROCK;
    case 'snow':
      return TERRAIN_TEX_LAYER.SNOW;
    case 'cracks':
      return TERRAIN_TEX_LAYER.CRACKED_EARTH;
    case 'pebbles':
      return TERRAIN_TEX_LAYER.RIVER_PEBBLES;
    case 'moss':
      return TERRAIN_TEX_LAYER.MOSS;
    case 'leaves':
      return TERRAIN_TEX_LAYER.FALLEN_LEAVES;
    default:
      return TERRAIN_TEX_LAYER.DEEP_ROCKY_DIRT;
  }
}

/**
 * Renders a crisp, warm-lit miniature swatch directly from the live 512x512 procedural terrain
 * color + bump arrays so UI brush cards and preset chips show real surface grain, cracks & grit.
 */
export function getTerrainLayerThumbnailUrl(layerIndex: number, size = 64): string {
  if (typeof document === 'undefined') return '';
  const safeLayer = Math.max(0, Math.min(TERRAIN_ARRAY_LAYER_COUNT - 1, layerIndex | 0));
  const safeSize = Math.max(24, Math.min(128, size | 0));
  const key = `${safeLayer}:${safeSize}`;
  const cached = terrainLayerThumbCache.get(key);
  if (cached) return cached;

  const atlas = getTerrainTextureAtlas();
  const colorData = atlas.terrainColorArray.image?.data as Uint8Array | undefined;
  const bumpData = atlas.terrainBumpArray.image?.data as Uint8Array | undefined;
  if (!colorData || !bumpData) return '';

  const texSize = TERRAIN_ARRAY_TEX_SIZE;
  const sliceStride = texSize * texSize * 4;
  const baseOffset = safeLayer * sliceStride;
  if (baseOffset + sliceStride > colorData.length || baseOffset + sliceStride > bumpData.length) {
    return '';
  }

  const [canvas, ctx] = makeTileCanvas(safeSize);
  const imgData = ctx.createImageData(safeSize, safeSize);
  const out = imgData.data;

  // Sample a 340x340 crop with 2x2 sub-texel averaging so clods, cracks & grit read sharply at 40-64px
  const cropSpan = 340;
  const step = cropSpan / safeSize;
  const lx = -0.58;
  const ly = -0.62;
  const lz = 0.52;

  for (let y = 0; y < safeSize; y++) {
    const sy0 = Math.floor(y * step);
    const sy1 = Math.min(texSize - 1, Math.floor((y + 0.5) * step));
    for (let x = 0; x < safeSize; x++) {
      const sx0 = Math.floor(x * step);
      const sx1 = Math.min(texSize - 1, Math.floor((x + 0.5) * step));

      const i00 = baseOffset + (sy0 * texSize + sx0) * 4;
      const i10 = baseOffset + (sy0 * texSize + sx1) * 4;
      const i01 = baseOffset + (sy1 * texSize + sx0) * 4;
      const i11 = baseOffset + (sy1 * texSize + sx1) * 4;

      const rAvg = (colorData[i00] + colorData[i10] + colorData[i01] + colorData[i11]) * 0.25;
      const gAvg = (colorData[i00 + 1] + colorData[i10 + 1] + colorData[i01 + 1] + colorData[i11 + 1]) * 0.25;
      const bAvg = (colorData[i00 + 2] + colorData[i10 + 2] + colorData[i01 + 2] + colorData[i11 + 2]) * 0.25;

      // Directional micro-relief shading from 512px bump heightmap
      const sxL = (sx0 - 2 + texSize) % texSize;
      const sxR = (sx0 + 2) % texSize;
      const syU = (sy0 - 2 + texSize) % texSize;
      const syD = (sy0 + 2) % texSize;
      const hL = bumpData[baseOffset + (sy0 * texSize + sxL) * 4] / 255;
      const hR = bumpData[baseOffset + (sy0 * texSize + sxR) * 4] / 255;
      const hU = bumpData[baseOffset + (syU * texSize + sx0) * 4] / 255;
      const hD = bumpData[baseOffset + (syD * texSize + sx0) * 4] / 255;

      const nx = (hL - hR) * 2.4;
      const ny = (hU - hD) * 2.4;
      const nLen = Math.hypot(nx, ny, 1);
      const ndl = Math.max(0.45, Math.min(1.42, ((nx / nLen) * lx + (ny / nLen) * ly + (1 / nLen) * lz) * 1.48));

      const p = (y * safeSize + x) * 4;
      out[p] = Math.min(255, Math.max(0, Math.round(rAvg * ndl)));
      out[p + 1] = Math.min(255, Math.max(0, Math.round(gAvg * ndl)));
      out[p + 2] = Math.min(255, Math.max(0, Math.round(bAvg * ndl)));
      out[p + 3] = 255;
    }
  }

  ctx.putImageData(imgData, 0, 0);
  const url = canvas.toDataURL('image/png');
  terrainLayerThumbCache.set(key, url);
  return url;
}

export function getGroundPresetThumbnailUrl(presetId: GroundTexturePresetId, size = 64): string {
  return getTerrainLayerThumbnailUrl(resolveGroundTextureLayer(presetId), size);
}

export function getTerrainSlotThumbnailUrl(
  slotId: TerrainTextureSlotId,
  dirtTextureId?: GroundTexturePresetId,
  size = 64
): string {
  return getTerrainLayerThumbnailUrl(resolveTerrainSlotLayer(slotId, dirtTextureId), size);
}
