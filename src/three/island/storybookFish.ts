import * as THREE from 'three';

export interface StorybookFishPaletteEntry {
  key: string;
  dorsalHex: string;
  midHex: string;
  headHex: string;
  bellyHex: string;
  finBaseHex: string;
  finTipHex: string;
  finRayHex: string;
  lipHex: string;
  mouthInteriorHex: string;
}

export interface StorybookFishTextureSet {
  bodyMap: THREE.CanvasTexture;
  bodyBumpMap: THREE.CanvasTexture;
  finMap: THREE.CanvasTexture;
  finBumpMap: THREE.CanvasTexture;
}

export interface StorybookFishGeometries {
  frontBody: THREE.BufferGeometry;
  midBody: THREE.BufferGeometry;
  mouthCavity: THREE.BufferGeometry;
  upperLip: THREE.BufferGeometry;
  lowerLip: THREE.BufferGeometry;
  dorsalFin: THREE.BufferGeometry;
  analFin: THREE.BufferGeometry;
  caudalFin: THREE.BufferGeometry;
  pectoralLeft: THREE.BufferGeometry;
  pectoralRight: THREE.BufferGeometry;
  pelvicLeft: THREE.BufferGeometry;
  pelvicRight: THREE.BufferGeometry;
  eyeSclera: THREE.BufferGeometry;
  eyePupil: THREE.BufferGeometry;
  eyeCatchlight: THREE.BufferGeometry;
}

export const FISH_Z_NOSE = 0.285;
export const FISH_Z_TAIL = -0.225;
export const FISH_MID_PIVOT_Z = -0.02;
export const FISH_TAIL_PIVOT_Z_LOCAL = -0.185; // world-local z = -0.205

export const FRESHWATER_STORYBOOK_PALETTES: StorybookFishPaletteEntry[] = [
  // Rich koi tangerine & creamy pearl belly
  {
    key: 'fw-orange-tangerine',
    dorsalHex: '#D85F22',
    midHex: '#F0964E',
    headHex: '#DF722D',
    bellyHex: '#FBF5EC',
    finBaseHex: '#BD4B18',
    finTipHex: '#F3A25D',
    finRayHex: '#842E0E',
    lipHex: '#E88846',
    mouthInteriorHex: '#3A1E15',
  },
  // Deep mossy emerald & mist-ivory belly
  {
    key: 'fw-green-moss',
    dorsalHex: '#3B7A43',
    midHex: '#76B076',
    headHex: '#46884D',
    bellyHex: '#F4F7F1',
    finBaseHex: '#2B5E32',
    finTipHex: '#6EA86C',
    finRayHex: '#1C4122',
    lipHex: '#5F9960',
    mouthInteriorHex: '#18291B',
  },
  // Warm marmalade-amber orange & ivory belly
  {
    key: 'fw-orange-marmalade',
    dorsalHex: '#CE7620',
    midHex: '#EBA84D',
    headHex: '#D8842A',
    bellyHex: '#FCF7EE',
    finBaseHex: '#B25E14',
    finTipHex: '#EEB262',
    finRayHex: '#7D3E0A',
    lipHex: '#E29840',
    mouthInteriorHex: '#382212',
  },
  // Soft sage-jade green & warm cream belly
  {
    key: 'fw-green-jade',
    dorsalHex: '#2E8262',
    midHex: '#6CB896',
    headHex: '#39906F',
    bellyHex: '#F2F7F4',
    finBaseHex: '#20634A',
    finTipHex: '#60AF8C',
    finRayHex: '#164533',
    lipHex: '#51A07E',
    mouthInteriorHex: '#142921',
  },
  // Bright copper-apricot orange & pearl belly
  {
    key: 'fw-orange-copper',
    dorsalHex: '#C95428',
    midHex: '#EA8D5C',
    headHex: '#D26334',
    bellyHex: '#FAF4ED',
    finBaseHex: '#AA401C',
    finTipHex: '#ED9868',
    finRayHex: '#772910',
    lipHex: '#DE7B4C',
    mouthInteriorHex: '#391D14',
  },
  // Sunlit fern-olive green & pale cream belly
  {
    key: 'fw-green-fern',
    dorsalHex: '#4E8232',
    midHex: '#8FB968',
    headHex: '#5A903B',
    bellyHex: '#F5F7EE',
    finBaseHex: '#396422',
    finTipHex: '#84B05D',
    finRayHex: '#264416',
    lipHex: '#719E4B',
    mouthInteriorHex: '#1E2A14',
  },
];

export const MINNOW_STREAM_PALETTES: StorybookFishPaletteEntry[] = [
  // Olive-brown pebble-camo creek minnow with silver-pearl flanks
  {
    key: 'fw-minnow-olive',
    dorsalHex: '#4C5639',
    midHex: '#929980',
    headHex: '#586043',
    bellyHex: '#EFECE0',
    finBaseHex: '#6E7058',
    finTipHex: '#B6B49B',
    finRayHex: '#4A4B3B',
    lipHex: '#848670',
    mouthInteriorHex: '#22241A',
  },
  // Warm bronze stream dace with sandy-gold lateral shimmer
  {
    key: 'fw-minnow-dace',
    dorsalHex: '#5C5038',
    midHex: '#A69676',
    headHex: '#685B41',
    bellyHex: '#F3EFE4',
    finBaseHex: '#7C6D52',
    finTipHex: '#C2B194',
    finRayHex: '#504534',
    lipHex: '#94866A',
    mouthInteriorHex: '#262017',
  },
  // Cool slate-silver gravel chub blending over river stones
  {
    key: 'fw-minnow-chub',
    dorsalHex: '#4B5350',
    midHex: '#8F9B94',
    headHex: '#565F5B',
    bellyHex: '#EDF0EC',
    finBaseHex: '#68716B',
    finTipHex: '#B0B8B2',
    finRayHex: '#414744',
    lipHex: '#7E8882',
    mouthInteriorHex: '#1D2220',
  },
];

export const REEF_STORYBOOK_PALETTES: StorybookFishPaletteEntry[] = [
  {
    key: 'reef-tang-blue',
    dorsalHex: '#2575D4',
    midHex: '#5FB4EE',
    headHex: '#3289E0',
    bellyHex: '#F3F7FB',
    finBaseHex: '#1B57A6',
    finTipHex: '#59BAF2',
    finRayHex: '#123D7A',
    lipHex: '#469BE4',
    mouthInteriorHex: '#16243A',
  },
  {
    key: 'reef-butterfly-gold',
    dorsalHex: '#E6B11D',
    midHex: '#F7D460',
    headHex: '#ECBC2E',
    bellyHex: '#FCF9ED',
    finBaseHex: '#C88B0E',
    finTipHex: '#FADE75',
    finRayHex: '#8E6108',
    lipHex: '#F0C74A',
    mouthInteriorHex: '#382B10',
  },
  {
    key: 'reef-coral-rose',
    dorsalHex: '#DF5672',
    midHex: '#F491A4',
    headHex: '#E76882',
    bellyHex: '#FBF3F5',
    finBaseHex: '#BA3A56',
    finTipHex: '#F69EB0',
    finRayHex: '#84243A',
    lipHex: '#EC7C92',
    mouthInteriorHex: '#361621',
  },
  {
    key: 'reef-anthias-orange',
    dorsalHex: '#EA6B20',
    midHex: '#F8A360',
    headHex: '#EF7D31',
    bellyHex: '#FCF5EC',
    finBaseHex: '#C64D10',
    finTipHex: '#FAB270',
    finRayHex: '#8C3308',
    lipHex: '#F2924C',
    mouthInteriorHex: '#3A1D12',
  },
  {
    key: 'reef-lagoon-emerald',
    dorsalHex: '#20A07C',
    midHex: '#63D0AF',
    headHex: '#2FB08B',
    bellyHex: '#F0F9F6',
    finBaseHex: '#147A5E',
    finTipHex: '#5ACAA8',
    finRayHex: '#0E5742',
    lipHex: '#46BFA0',
    mouthInteriorHex: '#102C24',
  },
];

const _textureCache = new Map<string, StorybookFishTextureSet>();

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const n = parseInt(clean, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function mixHex(a: string, b: string, t: number): string {
  const [ar, ag, ab] = hexToRgb(a);
  const [br, bg, bb] = hexToRgb(b);
  const u = Math.max(0, Math.min(1, t));
  const r = Math.round(ar + (br - ar) * u);
  const g = Math.round(ag + (bg - ag) * u);
  const bl = Math.round(ab + (bb - ab) * u);
  return `rgb(${r},${g},${bl})`;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0 || 1e-6)));
  return t * t * (3 - 2 * t);
}

/**
 * Curved operculum (gill plate) boundary in body UV space:
 * u in [0..1] (0 = peduncle tail, 1 = nose tip), v in [0..1] (0 = belly, 1 = dorsal ridge).
 */
function operculumEdgeU(v: number): number {
  // Arches smoothly rearward at the mid-flank (v ~ 0.45) and forward at crown & throat
  const arc = Math.sin(Math.min(1, Math.max(0, v)) * Math.PI);
  return 0.72 - 0.085 * arc;
}

/**
 * Generates and caches a crisp 512x512 scalloped-scale body texture + bump map
 * and a 256x256 radiating fin-ray texture + bump map for the given fish palette.
 * Textures are NOT flagged ownedByMaterial so module-level caching stays safe across rebuilds.
 */
export function getStorybookFishTextures(
  palette: StorybookFishPaletteEntry
): StorybookFishTextureSet {
  const cached = _textureCache.get(palette.key);
  if (cached) return cached;

  // --- BODY ALBEDO & BUMP (512 x 512) ---
  const BW = 512;
  const BH = 512;
  const bodyCanvas = document.createElement('canvas');
  bodyCanvas.width = BW;
  bodyCanvas.height = BH;
  const bCtx = bodyCanvas.getContext('2d')!;

  const bodyBumpCanvas = document.createElement('canvas');
  bodyBumpCanvas.width = BW;
  bodyBumpCanvas.height = BH;
  const bbCtx = bodyBumpCanvas.getContext('2d')!;

  // Base vertical gradient from pearlescent belly (bottom, v=0, canvas y=BH) to dorsal (top, v=1, canvas y=0)
  const bgGrad = bCtx.createLinearGradient(0, 0, 0, BH);
  bgGrad.addColorStop(0.0, mixHex(palette.dorsalHex, '#0E2438', 0.12));
  bgGrad.addColorStop(0.22, palette.dorsalHex);
  bgGrad.addColorStop(0.46, palette.midHex);
  bgGrad.addColorStop(0.62, mixHex(palette.midHex, palette.bellyHex, 0.72));
  bgGrad.addColorStop(0.76, palette.bellyHex);
  bgGrad.addColorStop(1.0, mixHex(palette.bellyHex, '#C9D3DC', 0.25));
  bCtx.fillStyle = bgGrad;
  bCtx.fillRect(0, 0, BW, BH);

  // Neutral bump height base
  bbCtx.fillStyle = '#808080';
  bbCtx.fillRect(0, 0, BW, BH);

  // Draw crisp overlapping scalloped fish scales from tailward (left, u=0) to headward (right, u=operculum)
  // Front scales overlap rear scales, so paint column-by-column left->right!
  const cols = 12;
  const rows = 11;
  const scaleSpanU = 0.73; // scales cover tail -> gill edge
  const colStep = (scaleSpanU * BW) / cols;
  const rowStep = BH / rows;
  const scaleRx = colStep * 0.72;
  const scaleRy = rowStep * 0.64;

  // Clip scale drawing smoothly behind the dorsal crown cap and behind the gill operculum
  bCtx.save();
  bbCtx.save();
  bCtx.beginPath();
  bbCtx.beginPath();
  bCtx.moveTo(0, 0);
  bbCtx.moveTo(0, 0);
  for (let s = 0; s <= 40; s++) {
    const v = 1 - s / 40; // top -> bottom
    const x = (operculumEdgeU(v) + 0.015) * BW;
    const y = (s / 40) * BH;
    bCtx.lineTo(x, y);
    bbCtx.lineTo(x, y);
  }
  bCtx.lineTo(0, BH);
  bCtx.closePath();
  bCtx.clip();
  bbCtx.lineTo(0, BH);
  bbCtx.closePath();
  bbCtx.clip();

  for (let c = -1; c <= cols; c++) {
    const stagger = c % 2 === 0 ? 0 : 0.5;
    for (let r = -1; r <= rows + 1; r++) {
      const cx = (c + 0.5) * colStep;
      const cy = (r + stagger) * rowStep;
      const v = 1 - cy / BH; // 1 = top dorsal, 0 = bottom belly

      // Smooth dorsal ridge band stays softly unscaled like the reference photo
      if (v > 0.87) continue;
      const scaleFade = 1 - smoothstep(0.70, 0.85, v);
      if (scaleFade <= 0.02) continue;

      // Subtle individual scale lightness variation for organic hand-crafted richness
      const hash = Math.sin(c * 12.9898 + r * 78.233) * 43758.5453;
      const jitter = (hash - Math.floor(hash)) * 0.14 - 0.07;

      // Per-scale color blend matching Matt's reference:
      // dorsal scales = deep sky-blue crown fading to pale icy bottom edge
      // middle transition band = sky top fading smoothly into pearlescent white belly
      // belly scales = crisp warm/cool creamy white with gentle underside shadow
      const bandT = smoothstep(0.32, 0.68, v + jitter * 0.55);
      const topCol = mixHex(
        palette.bellyHex,
        mixHex(palette.midHex, palette.dorsalHex, smoothstep(0.55, 0.92, v)),
        bandT
      );
      const botCol = mixHex(
        palette.bellyHex,
        mixHex(palette.midHex, palette.bellyHex, 0.45),
        smoothstep(0.45, 0.80, v + jitter * 0.3)
      );

      // Deepened soft drop shadow cast rearward onto neighboring scales
      bCtx.save();
      bCtx.translate(cx - 2.8, cy + 1.2);
      bCtx.beginPath();
      bCtx.ellipse(0, 0, scaleRx * 1.05, scaleRy * 1.04, 0, Math.PI * 0.40, Math.PI * 1.60);
      bCtx.fillStyle = `rgba(14, 28, 44, ${(0.34 * scaleFade).toFixed(3)})`;
      bCtx.fill();
      bCtx.restore();

      // Scale pillow fill (curved scallop pointing left/tailward!)
      bCtx.save();
      bCtx.translate(cx, cy);
      const sGrad = bCtx.createRadialGradient(
        scaleRx * 0.25,
        -scaleRy * 0.16,
        scaleRy * 0.1,
        -scaleRx * 0.18,
        0,
        scaleRx * 1.15
      );
      sGrad.addColorStop(0.0, mixHex(topCol, '#FFFFFF', 0.18 + jitter * 0.35));
      sGrad.addColorStop(0.55, topCol);
      sGrad.addColorStop(1.0, botCol);

      bCtx.beginPath();
      bCtx.ellipse(0, 0, scaleRx, scaleRy, 0, Math.PI * 0.38, Math.PI * 1.62);
      bCtx.lineTo(scaleRx * 0.55, -scaleRy * 0.9);
      bCtx.lineTo(scaleRx * 0.55, scaleRy * 0.9);
      bCtx.closePath();
      bCtx.globalAlpha = Math.max(0.20, Math.min(1, scaleFade * 1.08));
      bCtx.fillStyle = sGrad;
      bCtx.fill();

      // Tactile concentric growth rings + fine radial scale striations (Gruffalo-style storybook grain)
      bCtx.strokeStyle = `rgba(18, 36, 56, ${(0.14 * scaleFade).toFixed(3)})`;
      bCtx.lineWidth = 1.0;
      for (let g = 0; g < 2; g++) {
        const gf = 0.56 + g * 0.22;
        bCtx.beginPath();
        bCtx.ellipse(0.1 * scaleRx, 0, scaleRx * gf, scaleRy * gf, 0, Math.PI * 0.56, Math.PI * 1.44);
        bCtx.stroke();
      }
      bCtx.strokeStyle = `rgba(255, 255, 255, ${(0.13 * scaleFade).toFixed(3)})`;
      bCtx.lineWidth = 0.9;
      for (let k = -2; k <= 2; k++) {
        const ang = Math.PI + k * 0.30;
        bCtx.beginPath();
        bCtx.moveTo(Math.cos(ang) * scaleRx * 0.20, Math.sin(ang) * scaleRy * 0.20);
        bCtx.lineTo(Math.cos(ang) * scaleRx * 0.92, Math.sin(ang) * scaleRy * 0.92);
        bCtx.stroke();
      }

      // Soft chalky matte inner rim right along trailing curved edge (never shiny plastic)
      bCtx.beginPath();
      bCtx.ellipse(0, 0, scaleRx * 0.95, scaleRy * 0.95, 0, Math.PI * 0.50, Math.PI * 1.50);
      bCtx.strokeStyle = `rgba(255,255,255,${(0.22 * scaleFade).toFixed(3)})`;
      bCtx.lineWidth = 1.4;
      bCtx.stroke();

      // Deep shaded outer crescent groove for unmistakable overlapping depth
      bCtx.beginPath();
      bCtx.ellipse(0, 0, scaleRx * 1.02, scaleRy * 1.02, 0, Math.PI * 0.44, Math.PI * 1.56);
      bCtx.strokeStyle = `rgba(14,28,44,${(0.42 * scaleFade).toFixed(3)})`;
      bCtx.lineWidth = 2.4;
      bCtx.stroke();
      bCtx.restore();

      // Rich high-relief bump map pillow dome + etched growth rings & radial striations
      bbCtx.save();
      bbCtx.translate(cx, cy);
      const bGrad = bbCtx.createRadialGradient(
        scaleRx * 0.24,
        0,
        scaleRy * 0.08,
        -scaleRx * 0.14,
        0,
        scaleRx * 1.08
      );
      bGrad.addColorStop(0.0, '#F0F0F0');
      bGrad.addColorStop(0.60, '#B4B4B4');
      bGrad.addColorStop(0.88, '#424242');
      bGrad.addColorStop(1.0, '#101010');
      bbCtx.beginPath();
      bbCtx.ellipse(0, 0, scaleRx, scaleRy, 0, Math.PI * 0.42, Math.PI * 1.58);
      bbCtx.lineTo(scaleRx * 0.52, -scaleRy * 0.9);
      bbCtx.lineTo(scaleRx * 0.52, scaleRy * 0.9);
      bbCtx.closePath();
      bbCtx.globalAlpha = scaleFade;
      bbCtx.fillStyle = bGrad;
      bbCtx.fill();

      // Etched concentric growth ridges
      bbCtx.strokeStyle = 'rgba(40,40,40,0.55)';
      bbCtx.lineWidth = 1.25;
      for (let g = 0; g < 2; g++) {
        const gf = 0.54 + g * 0.24;
        bbCtx.beginPath();
        bbCtx.ellipse(0.08 * scaleRx, 0, scaleRx * gf, scaleRy * gf, 0, Math.PI * 0.54, Math.PI * 1.46);
        bbCtx.stroke();
      }
      // Subtle radiating tactile grooves across each scale
      bbCtx.strokeStyle = 'rgba(255,255,255,0.28)';
      bbCtx.lineWidth = 1.0;
      for (let k = -2; k <= 2; k++) {
        const ang = Math.PI + k * 0.30;
        bbCtx.beginPath();
        bbCtx.moveTo(Math.cos(ang) * scaleRx * 0.18, Math.sin(ang) * scaleRy * 0.18);
        bbCtx.lineTo(Math.cos(ang) * scaleRx * 0.94, Math.sin(ang) * scaleRy * 0.94);
        bbCtx.stroke();
      }
      // Crisp dark carved edge around scale overlap lip
      bbCtx.beginPath();
      bbCtx.ellipse(0, 0, scaleRx * 1.01, scaleRy * 1.01, 0, Math.PI * 0.45, Math.PI * 1.55);
      bbCtx.strokeStyle = 'rgba(8,8,8,0.85)';
      bbCtx.lineWidth = 2.6;
      bbCtx.stroke();
      bbCtx.restore();
    }
  }
  bCtx.restore();
  bbCtx.restore();

  // Smooth velvety dorsal back blend over top edge so scales melt organically into the crown
  const crownGrad = bCtx.createLinearGradient(0, 0, 0, BH * 0.30);
  crownGrad.addColorStop(0.0, mixHex(palette.dorsalHex, '#12304C', 0.16));
  crownGrad.addColorStop(0.45, palette.dorsalHex);
  crownGrad.addColorStop(1.0, 'rgba(0,0,0,0)');
  bCtx.fillStyle = crownGrad;
  bCtx.fillRect(0, 0, BW, BH * 0.30);

  // --- SMOOTH HEAD & OPERCULUM (GILL PLATE) ---
  bCtx.save();
  bCtx.beginPath();
  bCtx.moveTo(BW, 0);
  for (let s = 0; s <= 40; s++) {
    const v = 1 - s / 40;
    const x = operculumEdgeU(v) * BW;
    const y = (s / 40) * BH;
    bCtx.lineTo(x, y);
  }
  bCtx.lineTo(BW, BH);
  bCtx.closePath();
  const headGrad = bCtx.createLinearGradient(BW * 0.65, 0, BW, BH);
  headGrad.addColorStop(0.0, mixHex(palette.dorsalHex, '#163552', 0.12));
  headGrad.addColorStop(0.35, palette.headHex);
  headGrad.addColorStop(0.75, mixHex(palette.headHex, palette.midHex, 0.25));
  headGrad.addColorStop(1.0, mixHex(palette.headHex, '#102C44', 0.24));
  bCtx.fillStyle = headGrad;
  bCtx.fill();
  bCtx.restore();

  // Operculum raised shadow crease + subtle sunlit rim highlight along trailing edge
  const drawOperculumCurve = (ctx: CanvasRenderingContext2D, offsetX: number) => {
    ctx.beginPath();
    for (let s = 0; s <= 36; s++) {
      const v = 1 - s / 36;
      const x = operculumEdgeU(v) * BW + offsetX;
      const y = (s / 36) * BH;
      if (s === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
  };

  drawOperculumCurve(bCtx, -3);
  bCtx.strokeStyle = 'rgba(10, 26, 44, 0.42)';
  bCtx.lineWidth = 7;
  bCtx.stroke();

  drawOperculumCurve(bCtx, 2.5);
  bCtx.strokeStyle = 'rgba(255, 255, 255, 0.24)';
  bCtx.lineWidth = 3;
  bCtx.stroke();

  // Secondary subtle inner pre-operculum cheek curve (just like the reference fish!)
  bCtx.save();
  bCtx.beginPath();
  bCtx.moveTo(BW * 0.72, BH * 0.16);
  bCtx.quadraticCurveTo(BW * 0.695, BH * 0.46, BW * 0.755, BH * 0.72);
  bCtx.strokeStyle = 'rgba(10, 26, 44, 0.22)';
  bCtx.lineWidth = 4;
  bCtx.lineCap = 'round';
  bCtx.stroke();
  bCtx.restore();

  // Operculum crease in bump map
  drawOperculumCurve(bbCtx, -2.5);
  bbCtx.strokeStyle = '#202020';
  bbCtx.lineWidth = 8;
  bbCtx.stroke();
  drawOperculumCurve(bbCtx, 2.5);
  bbCtx.strokeStyle = '#DCDCDC';
  bbCtx.lineWidth = 4;
  bbCtx.stroke();

  // Tiny sculpted nostril dimple near upper snout
  bCtx.fillStyle = 'rgba(12, 24, 38, 0.55)';
  bCtx.beginPath();
  bCtx.ellipse(BW * 0.905, BH * 0.365, 3.2, 2.3, -0.25, 0, Math.PI * 2);
  bCtx.fill();
  bbCtx.fillStyle = '#303030';
  bbCtx.beginPath();
  bbCtx.ellipse(BW * 0.905, BH * 0.365, 3.6, 2.6, -0.25, 0, Math.PI * 2);
  bbCtx.fill();

  // Subtle shaded mouth smile crease sweeping back from snout lips
  bCtx.save();
  bCtx.beginPath();
  bCtx.moveTo(BW, BH * 0.53);
  bCtx.quadraticCurveTo(BW * 0.92, BH * 0.555, BW * 0.85, BH * 0.585);
  bCtx.strokeStyle = 'rgba(10, 22, 36, 0.62)';
  bCtx.lineWidth = 5;
  bCtx.lineCap = 'round';
  bCtx.stroke();
  bCtx.restore();

  bbCtx.save();
  bbCtx.beginPath();
  bbCtx.moveTo(BW, BH * 0.53);
  bbCtx.quadraticCurveTo(BW * 0.92, BH * 0.555, BW * 0.85, BH * 0.585);
  bbCtx.strokeStyle = '#181818';
  bbCtx.lineWidth = 7;
  bbCtx.lineCap = 'round';
  bbCtx.stroke();
  bbCtx.restore();

  // Soft warm highlight on plump snout lips
  const lipGrad = bCtx.createLinearGradient(BW * 0.92, BH * 0.49, BW, BH * 0.59);
  lipGrad.addColorStop(0.0, 'rgba(255,255,255,0)');
  lipGrad.addColorStop(0.55, palette.lipHex);
  lipGrad.addColorStop(1.0, mixHex(palette.lipHex, '#FFFFFF', 0.22));
  bCtx.save();
  bCtx.globalAlpha = 0.35;
  bCtx.fillStyle = lipGrad;
  bCtx.fillRect(BW * 0.91, BH * 0.48, BW * 0.09, BH * 0.13);
  bCtx.restore();

  // Deterministic organic mottled noise hue variety + fine matte mineral grain across body & head skin.
  // Hue rotation uses Rodrigues' formula around (1,1,1)/sqrt(3) so zero per-pixel RGB<->HSL overhead.
  const bImg = bCtx.getImageData(0, 0, BW, BH);
  const bbImg = bbCtx.getImageData(0, 0, BW, BH);
  const bData = bImg.data;
  const bbData = bbImg.data;
  let keyHash = 0;
  for (let c = 0; c < palette.key.length; c++) {
    keyHash = (keyHash * 31 + palette.key.charCodeAt(c)) >>> 0;
  }
  const pPhaseX = (keyHash % 97) * 0.13;
  const pPhaseY = ((keyHash >>> 5) % 89) * 0.17;
  let grainSeed = (1337 ^ keyHash) >>> 0;
  const invSqrt3 = 1 / Math.sqrt(3);

  for (let y = 0; y < BH; y++) {
    const ny = y / BH;
    for (let x = 0; x < BW; x++) {
      const nx = x / BW;
      const i = (y * BW + x) * 4;

      // Multi-octave organic skin mottling (broad patches + medium scale clusters + subtle ripple)
      const n1 = Math.sin(nx * 9.5 + pPhaseX + Math.sin(ny * 7.2 + pPhaseY) * 1.15);
      const n2 = Math.cos(ny * 15.8 - pPhaseY + Math.sin(nx * 13.4 - pPhaseX * 0.7) * 0.9);
      const n3 = Math.sin((nx * 27.0 + ny * 23.0) + pPhaseX * 1.9) * Math.cos((nx * 19.0 - ny * 29.0) + pPhaseY);
      const mottle = n1 * 0.48 + n2 * 0.34 + n3 * 0.18; // ~[-1..1]

      // Keep fine painterly grain on top of hue variety
      grainSeed = (grainSeed * 1664525 + 1013904223) >>> 0;
      const g = ((grainSeed >>> 24) / 255 - 0.5);

      const r0 = bData[i];
      const g0 = bData[i + 1];
      const b0 = bData[i + 2];

      // Stronger mottled hue shift on saturated orange/green skin, delicate whisper on creamy belly
      const maxC = Math.max(r0, g0, b0);
      const minC = Math.min(r0, g0, b0);
      const chromaMask = Math.min(1, (maxC - minC) / 72);
      const hueRad = (mottle * 0.34 + g * 0.12) * (0.14 + 0.86 * chromaMask); // up to ~±21° organic drift
      const cosA = Math.cos(hueRad);
      const sinA = Math.sin(hueRad);
      const k = (1 - cosA) / 3;
      const s = sinA * invSqrt3;

      // Subtle mottled value/brightness & saturation breathing for living hand-painted skin
      const valScale = 1 + mottle * (0.045 + 0.05 * chromaMask) + g * 0.045;
      const rRot = (r0 * (cosA + k) + g0 * (k - s) + b0 * (k + s)) * valScale;
      const gRot = (r0 * (k + s) + g0 * (cosA + k) + b0 * (k - s)) * valScale;
      const bRot = (r0 * (k - s) + g0 * (k + s) + b0 * (cosA + k)) * valScale;

      bData[i] = Math.max(0, Math.min(255, rRot));
      bData[i + 1] = Math.max(0, Math.min(255, gRot));
      bData[i + 2] = Math.max(0, Math.min(255, bRot));

      const bumpVal = Math.max(0, Math.min(255, bbData[i] + g * 34 + mottle * 10));
      bbData[i] = bumpVal;
      bbData[i + 1] = bumpVal;
      bbData[i + 2] = bumpVal;
    }
  }
  bCtx.putImageData(bImg, 0, 0);
  bbCtx.putImageData(bbImg, 0, 0);

  const bodyMap = new THREE.CanvasTexture(bodyCanvas);
  bodyMap.colorSpace = THREE.SRGBColorSpace;
  bodyMap.anisotropy = 4;
  bodyMap.wrapS = THREE.ClampToEdgeWrapping;
  bodyMap.wrapT = THREE.ClampToEdgeWrapping;

  const bodyBumpMap = new THREE.CanvasTexture(bodyBumpCanvas);
  bodyBumpMap.colorSpace = THREE.NoColorSpace;
  bodyBumpMap.anisotropy = 4;
  bodyBumpMap.wrapS = THREE.ClampToEdgeWrapping;
  bodyBumpMap.wrapT = THREE.ClampToEdgeWrapping;

  // --- FIN-RAY ALBEDO (RGBA WITH TRANSLUCENT WEBBING!) & BUMP (256 x 256) ---
  // Reuses the existing 256x256 canvas alpha channel -> zero extra GPU passes or memory!
  // u = 0..1 across fin chord (leading -> trailing), v = 0..1 from fin root (canvas bottom) -> tip (canvas top)
  const FW = 256;
  const FH = 256;
  const finCanvas = document.createElement('canvas');
  finCanvas.width = FW;
  finCanvas.height = FH;
  const fCtx = finCanvas.getContext('2d')!;
  fCtx.clearRect(0, 0, FW, FH);

  const finBumpCanvas = document.createElement('canvas');
  finBumpCanvas.width = FW;
  finBumpCanvas.height = FH;
  const fbCtx = finBumpCanvas.getContext('2d')!;

  const [fbR, fbG, fbB] = hexToRgb(palette.finBaseHex);
  const [ftR, ftG, ftB] = hexToRgb(palette.finTipHex);
  const [frR, frG, frB] = hexToRgb(palette.finRayHex);

  // Translucent gossamer membrane webbing (solid at root, delicately see-through mid-blade & tips)
  const finGrad = fCtx.createLinearGradient(0, FH, 0, 0);
  finGrad.addColorStop(0.0, `rgba(${fbR},${fbG},${fbB},0.94)`);
  finGrad.addColorStop(0.24, `rgba(${Math.round((fbR + ftR) * 0.5)},${Math.round((fbG + ftG) * 0.5)},${Math.round((fbB + ftB) * 0.5)},0.64)`);
  finGrad.addColorStop(0.62, `rgba(${ftR},${ftG},${ftB},0.42)`);
  finGrad.addColorStop(1.0, `rgba(${ftR},${ftG},${ftB},0.28)`);
  fCtx.fillStyle = finGrad;
  fCtx.fillRect(0, 0, FW, FH);

  fbCtx.fillStyle = '#6C6C6C';
  fbCtx.fillRect(0, 0, FW, FH);

  // Firmer, more opaque radiating fin rays over the translucent webbing
  const rayCount = 26;
  for (let i = 0; i <= rayCount; i++) {
    const t = i / rayCount;
    const x = t * FW;
    const rayW = (FW / rayCount) * 0.44;
    const rayColGrad = fCtx.createLinearGradient(0, FH, 0, 0);
    rayColGrad.addColorStop(0.0, `rgba(${frR},${frG},${frB},0.94)`);
    rayColGrad.addColorStop(0.45, `rgba(${frR},${frG},${frB},0.72)`);
    rayColGrad.addColorStop(0.85, `rgba(${fbR},${fbG},${fbB},0.56)`);
    rayColGrad.addColorStop(1.0, `rgba(${ftR},${ftG},${ftB},0.38)`);

    // Narrow core ray ridge + gentle tapered soft halo
    fCtx.save();
    fCtx.fillStyle = rayColGrad;
    fCtx.fillRect(x - rayW * 0.42, 0, rayW * 0.84, FH);
    fCtx.globalAlpha = 0.28;
    fCtx.fillStyle = `rgb(${fbR},${fbG},${fbB})`;
    fCtx.fillRect(x - rayW * 0.9, 0, rayW * 1.8, FH);
    fCtx.restore();

    const brGrad = fbCtx.createLinearGradient(x - rayW, 0, x + rayW, 0);
    brGrad.addColorStop(0.0, '#585858');
    brGrad.addColorStop(0.46, '#EAEAEA');
    brGrad.addColorStop(0.82, '#2C2C2C');
    brGrad.addColorStop(1.0, '#585858');
    fbCtx.fillStyle = brGrad;
    fbCtx.fillRect(x - rayW, 0, rayW * 2, FH);
  }

  // Subtle papery cross-grain across rays for handcrafted matte texture
  const fbImg = fbCtx.getImageData(0, 0, FW, FH);
  const fbData = fbImg.data;
  for (let y = 0; y < FH; y++) {
    const band = Math.sin(y * 0.55) * 8;
    for (let x = 0; x < FW; x++) {
      grainSeed = (grainSeed * 1664525 + 1013904223) >>> 0;
      const gn = ((grainSeed >>> 24) / 255 - 0.5) * 20;
      const idx = (y * FW + x) * 4;
      const bv = Math.max(0, Math.min(255, fbData[idx] + band + gn));
      fbData[idx] = bv;
      fbData[idx + 1] = bv;
      fbData[idx + 2] = bv;
    }
  }
  fbCtx.putImageData(fbImg, 0, 0);

  // Subtle soft darkening right along base root where fin meets body
  const rootAo = fCtx.createLinearGradient(0, FH, 0, FH * 0.72);
  rootAo.addColorStop(0.0, 'rgba(10, 26, 44, 0.34)');
  rootAo.addColorStop(1.0, 'rgba(10, 26, 44, 0)');
  fCtx.save();
  fCtx.globalCompositeOperation = 'source-atop';
  fCtx.fillStyle = rootAo;
  fCtx.fillRect(0, FH * 0.72, FW, FH * 0.28);
  fCtx.restore();

  const finMap = new THREE.CanvasTexture(finCanvas);
  finMap.colorSpace = THREE.SRGBColorSpace;
  finMap.anisotropy = 4;
  finMap.wrapS = THREE.ClampToEdgeWrapping;
  finMap.wrapT = THREE.ClampToEdgeWrapping;

  const finBumpMap = new THREE.CanvasTexture(finBumpCanvas);
  finBumpMap.colorSpace = THREE.NoColorSpace;
  finBumpMap.anisotropy = 4;
  finBumpMap.wrapS = THREE.ClampToEdgeWrapping;
  finBumpMap.wrapT = THREE.ClampToEdgeWrapping;

  const set: StorybookFishTextureSet = { bodyMap, bodyBumpMap, finMap, finBumpMap };
  _textureCache.set(palette.key, set);
  return set;
}

interface BodyCrossSection {
  z: number;
  topY: number;
  botY: number;
  halfW: number;
}

/**
 * Evaluates the smooth storybook fish cross-section along normalized body length t in [0..1]:
 * t = 0 -> snout tip (+Z), t = 1 -> rounded caudal peduncle end (-Z).
 */
function sampleBodyCrossSection(tRaw: number): BodyCrossSection {
  const t = Math.max(0, Math.min(1, tRaw));
  const z = THREE.MathUtils.lerp(FISH_Z_NOSE, FISH_Z_TAIL, t);

  // Plump arched dorsal profile peaking slightly forward of center (t ~ 0.43), sloping gracefully to peduncle
  let topY: number;
  if (t < 0.43) {
    const u = t / 0.43;
    topY = 0.008 + 0.136 * Math.pow(Math.sin(u * Math.PI * 0.5), 0.78);
  } else {
    const u = (t - 0.43) / 0.57;
    const base = 0.144 * Math.pow(Math.cos(u * Math.PI * 0.46), 1.38);
    // Flare very slightly at the peduncle root so tail joins smoothly
    const peduncleFloor = 0.044 * smoothstep(0.62, 0.92, t);
    const endRound = 1 - Math.pow(smoothstep(0.95, 1.0, t), 1.7) * 0.92;
    topY = Math.max(base, peduncleFloor) * endRound;
  }

  // Smooth rounded belly curving neatly down under the chest and rising to the peduncle
  let botY: number;
  if (t < 0.42) {
    const u = t / 0.42;
    botY = -(0.022 + 0.120 * Math.pow(Math.sin(u * Math.PI * 0.5), 0.80));
  } else {
    const u = (t - 0.42) / 0.58;
    const base = 0.142 * Math.pow(Math.cos(u * Math.PI * 0.46), 1.48);
    const peduncleFloor = 0.042 * smoothstep(0.62, 0.92, t);
    const endRound = 1 - Math.pow(smoothstep(0.95, 1.0, t), 1.7) * 0.92;
    botY = -Math.max(base, peduncleFloor) * endRound;
  }

  // Lateral plumpness: full rounded cheeks, thickest at mid-torso, slimming to muscular peduncle
  let halfW: number;
  if (t < 0.38) {
    const u = t / 0.38;
    halfW = 0.008 + 0.080 * Math.pow(Math.sin(u * Math.PI * 0.5), 0.72);
  } else {
    const u = (t - 0.38) / 0.62;
    const base = 0.088 * Math.pow(Math.cos(u * Math.PI * 0.48), 1.25);
    const peduncleFloor = 0.026 * smoothstep(0.68, 0.92, t);
    const endRound = 1 - Math.pow(smoothstep(0.94, 1.0, t), 1.6) * 0.92;
    halfW = Math.max(base, peduncleFloor) * endRound;
  }

  return { z, topY, botY, halfW };
}

/**
 * Builds a high-detail welded loft segment of the fish body with smooth normals,
 * sculpted open lips on the nose segment, raised gill operculum rim, and global body UVs.
 */
function buildBodySegmentLoft(
  tStart: number,
  tEnd: number,
  lengthSegs: number,
  radialSegs: number,
  localOriginZ: number,
  overlapShrinkAtStart: number,
  includeNoseSculpt: boolean
): THREE.BufferGeometry {
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i <= lengthSegs; i++) {
    const segFrac = i / lengthSegs;
    const t = THREE.MathUtils.lerp(tStart, tEnd, segFrac);
    const sec = sampleBodyCrossSection(t);

    // Gently taper the hidden start lip on midBodyGroup so bending never causes z-fighting
    const shrink =
      overlapShrinkAtStart > 0
        ? THREE.MathUtils.lerp(1 - overlapShrinkAtStart, 1.0, smoothstep(0, 0.22, segFrac))
        : 1.0;

    // Gentle raised operculum gill collar right behind the eye for unmistakable 3D silhouette
    const gillBump = Math.exp(-Math.pow((t - 0.34) / 0.026, 2)) * 0.0045;

    const centerY = (sec.topY + sec.botY) * 0.5;
    const halfH = Math.max(0.004, (sec.topY - sec.botY) * 0.5) * shrink;
    const halfW = Math.max(0.003, sec.halfW) * shrink + gillBump;

    // Global UV u: 1 at nose, 0 at peduncle end
    const u = 1 - t;

    for (let j = 0; j <= radialSegs; j++) {
      // theta: 0 = top ridge (+Y), PI/2 = right side (+X), PI = bottom belly (-Y), 3PI/2 = left side (-X)
      const theta = (j / radialSegs) * Math.PI * 2;
      const sinT = Math.sin(theta);
      const cosT = Math.cos(theta);

      // Slightly plumper upper cheeks & subtly tucked chin cross-section
      const plumpFactor = 1.0 + 0.06 * Math.pow(Math.abs(sinT), 1.5);
      let x = sinT * halfW * plumpFactor;
      let y = centerY + cosT * halfH;
      let z = sec.z - localOriginZ;

      // Sculpted slightly open upper & lower lips on the nose tip (matches reference photo!)
      if (includeNoseSculpt && t < 0.14) {
        const mouthBand = Math.exp(-Math.pow((cosT + 0.28) / 0.28, 2));
        const noseWeight = 1 - smoothstep(0.0, 0.13, t);
        // Push mouth cleft slightly inward
        const indent = mouthBand * noseWeight * 0.018;
        z -= indent;
        // Swell upper and lower lip rims just around the open cleft
        const upperLip = Math.exp(-Math.pow((cosT - 0.02) / 0.18, 2)) * noseWeight;
        const lowerLip = Math.exp(-Math.pow((cosT + 0.60) / 0.18, 2)) * noseWeight;
        z += (upperLip * 0.009 + lowerLip * 0.008);
        x *= 1 + (upperLip + lowerLip) * 0.12;
        y += upperLip * 0.004 - lowerLip * 0.004;
      }

      // Close very end gently into a rounded point (no open hole at snout or tail peduncle)
      if (t <= 0.001) {
        x = 0;
        y = -0.01;
        z = FISH_Z_NOSE + 0.006 - localOriginZ;
      } else if (t >= 0.999) {
        x = 0;
        y = 0;
        z = FISH_Z_TAIL - 0.004 - localOriginZ;
      }

      positions.push(x, y, z);
      // Symmetrical vertical UV v: 1 at top dorsal (cosT=+1), 0 at bottom belly (cosT=-1)
      const v = cosT * 0.5 + 0.5;
      uvs.push(u, v);
    }
  }

  const rowStride = radialSegs + 1;
  for (let i = 0; i < lengthSegs; i++) {
    for (let j = 0; j < radialSegs; j++) {
      const a = i * rowStride + j;
      const b = a + 1;
      const c = (i + 1) * rowStride + j;
      const d = c + 1;
      // Verified outward winding: (b-a)x(c-a) points radially outward along +Y at theta=0
      indices.push(a, b, c);
      indices.push(b, d, c);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Adds a rounded cap ring inside the cut joint of frontBody so wide S-wave bends never expose an opening.
 */
function buildFrontBodyWithJointCap(): THREE.BufferGeometry {
  const tCut = (FISH_Z_NOSE - (FISH_MID_PIVOT_Z - 0.042)) / (FISH_Z_NOSE - FISH_Z_TAIL); // z = -0.062
  const geo = buildBodySegmentLoft(0, tCut, 24, 28, 0, 0, true);
  // Keep geometry open inside midBody — midBody extends forward into frontBody past the pivot!
  return geo;
}

/**
 * Builds a closed, gently pillowed 3D fin blade from parametric base & tip curves.
 * Every fin has genuine 3D thickness, soft rounded edges, and radiating fin-ray UVs (u=0..1 chord, v=0..1 root->tip).
 */
function buildPillowedFinGeometry(
  chordSegs: number,
  spanSegs: number,
  samplePoint: (u: number, v: number, target: THREE.Vector3) => void,
  sampleThickness: (u: number, v: number) => number,
  thicknessNormal: (u: number, v: number, out: THREE.Vector3) => void
): THREE.BufferGeometry {
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  const pt = new THREE.Vector3();
  const nrm = new THREE.Vector3();
  const stride = chordSegs + 1;
  const sideVertCount = (spanSegs + 1) * stride;

  // side = 0 -> +normal face, side = 1 -> -normal face
  for (let side = 0; side < 2; side++) {
    const sign = side === 0 ? 1 : -1;
    for (let iv = 0; iv <= spanSegs; iv++) {
      const v = iv / spanSegs;
      for (let iu = 0; iu <= chordSegs; iu++) {
        const u = iu / chordSegs;
        samplePoint(u, v, pt);
        thicknessNormal(u, v, nrm);
        const halfT = sampleThickness(u, v) * sign;
        positions.push(pt.x + nrm.x * halfT, pt.y + nrm.y * halfT, pt.z + nrm.z * halfT);
        uvs.push(u, v);
      }
    }
  }

  // Front (+nrm) and back (-nrm) faces
  for (let iv = 0; iv < spanSegs; iv++) {
    for (let iu = 0; iu < chordSegs; iu++) {
      const a = iv * stride + iu;
      const b = a + 1;
      const c = (iv + 1) * stride + iu;
      const d = c + 1;
      indices.push(a, b, c);
      indices.push(b, d, c);

      const ba = sideVertCount + a;
      const bb = sideVertCount + b;
      const bc = sideVertCount + c;
      const bd = sideVertCount + d;
      indices.push(ba, bc, bb);
      indices.push(bb, bc, bd);
    }
  }

  // Stitch outer perimeter edges so fins look sculpted and watertight from all angles
  for (let iu = 0; iu < chordSegs; iu++) {
    // Tip edge (iv = spanSegs)
    const a = spanSegs * stride + iu;
    const b = a + 1;
    const ba = sideVertCount + a;
    const bb = sideVertCount + b;
    indices.push(a, b, ba);
    indices.push(b, bb, ba);
  }
  for (let iv = 0; iv < spanSegs; iv++) {
    // Leading edge (iu = 0)
    const a = iv * stride;
    const c = (iv + 1) * stride;
    const ba = sideVertCount + a;
    const bc = sideVertCount + c;
    indices.push(a, c, ba);
    indices.push(c, bc, ba);

    // Trailing edge (iu = chordSegs)
    const ar = iv * stride + chordSegs;
    const cr = (iv + 1) * stride + chordSegs;
    const bar = sideVertCount + ar;
    const bcr = sideVertCount + cr;
    indices.push(ar, bar, cr);
    indices.push(cr, bar, bcr);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Creates a complete set of high-detail storybook fish geometries matching Matt's reference:
 * plump smooth lofted body, sculpted open lips, sweeping ribbed dorsal fin, rounded fan pectoral
 * & pelvic fins, curved anal fin, firmly-attached FORKED CRESCENT caudal tail (never inverted!),
 * and expressive white-sclera + glossy-black-pupil + catchlight eyes.
 */
export function createStorybookFishGeometries(): StorybookFishGeometries {
  // 1. Front torso + head (extends past midBody pivot z=-0.02 back to z=-0.062)
  const frontBody = buildFrontBodyWithJointCap();

  // 2. Tapered mid-body + caudal peduncle (starts inside frontBody at local z=+0.036, ends at peduncle tip)
  const tMidStart = (FISH_Z_NOSE - (FISH_MID_PIVOT_Z + 0.036)) / (FISH_Z_NOSE - FISH_Z_TAIL);
  const midBody = buildBodySegmentLoft(tMidStart, 1.0, 18, 28, FISH_MID_PIVOT_Z, 0.045, false);

  // 3. Articulated mouth assembly (centered at origin; positioned at snout pivot inside bodyGroup)
  const mouthCavity = new THREE.SphereGeometry(0.022, 12, 9);
  mouthCavity.scale(1.12, 0.85, 0.82);

  // Smooth rounded upper & lower lip cushions that lift, drop & pucker forward cleanly!
  const upperLip = new THREE.SphereGeometry(0.021, 12, 8);
  upperLip.scale(1.26, 0.42, 0.72);
  upperLip.translate(0, 0.008, 0.008);

  const lowerLip = new THREE.SphereGeometry(0.020, 12, 8);
  lowerLip.scale(1.18, 0.40, 0.70);
  lowerLip.translate(0, -0.008, 0.006);

  // 4. Sweeping ribbed Dorsal Fin (arched peak just behind head, graceful rounded taper rearward)
  const dorsalFin = buildPillowedFinGeometry(
    18,
    7,
    (u, v, out) => {
      // Root runs along the arched back from z = +0.08 down to z = -0.115, sunk slightly inside torso
      const baseZ = THREE.MathUtils.lerp(0.082, -0.115, u);
      const t = (FISH_Z_NOSE - baseZ) / (FISH_Z_NOSE - FISH_Z_TAIL);
      const baseY = sampleBodyCrossSection(t).topY - 0.022;
      // Reference silhouette: steep curved leading peak around u=0.22, smoothly tapering rear lobe
      const profileH =
        Math.pow(Math.sin(Math.pow(u, 0.62) * Math.PI), 0.72) * 0.088 +
        Math.sin(u * Math.PI) * 0.014;
      const tipZ = baseZ - v * THREE.MathUtils.lerp(0.045, 0.025, u);
      const tipY = baseY + profileH;
      out.set(0, THREE.MathUtils.lerp(baseY, tipY, v), THREE.MathUtils.lerp(baseZ, tipZ, v));
    },
    (u, v) => {
      const edgeFade = Math.sin(u * Math.PI) * 0.45 + 0.55;
      return Math.max(0.0018, (1 - Math.pow(v, 0.85)) * 0.011 * edgeFade);
    },
    (_u, _v, out) => out.set(1, 0, 0)
  );

  // 5. Curved Anal Fin (mounted under the rear lower belly of midBodyGroup)
  const analFin = buildPillowedFinGeometry(
    12,
    5,
    (u, v, out) => {
      const baseZ = THREE.MathUtils.lerp(-0.005, -0.125, u); // local to midBodyGroup (world -0.025..-0.145)
      const worldZ = baseZ + FISH_MID_PIVOT_Z;
      const t = (FISH_Z_NOSE - worldZ) / (FISH_Z_NOSE - FISH_Z_TAIL);
      const baseY = sampleBodyCrossSection(t).botY + 0.020;
      const height = Math.sin(Math.pow(u, 0.72) * Math.PI) * 0.056;
      const zSweep = baseZ - v * (0.025 + u * 0.016);
      out.set(0, baseY - v * height, zSweep);
    },
    (u, v) => {
      const edgeFade = Math.sin(u * Math.PI) * 0.4 + 0.6;
      return Math.max(0.0015, (1 - Math.pow(v, 0.85)) * 0.008 * edgeFade);
    },
    (_u, _v, out) => out.set(1, 0, 0)
  );

  // 6. Sculpted Forked Crescent Caudal Tail Fin (firmly embedded inside peduncle, flaring BACKWARD toward -Z!)
  const caudalFin = buildPillowedFinGeometry(
    20,
    9,
    (u, v, out) => {
      // u = 0 (lower lobe) .. 0.5 (center fork notch) .. 1.0 (upper lobe)
      const s = u * 2 - 1; // -1 .. +1
      const absS = Math.abs(s);

      // Root embedded inside rounded caudal peduncle (local z = +0.016 at center, sweeping gently rearward)
      const rootZ = 0.014 - absS * absS * 0.010;
      const rootY = s * 0.036;

      // Sweeping forked crescent outer curve extending BACKWARD toward -Z
      // Deep graceful notch at s=0 (z = -0.105), crisp curved tips at |s|=1 (z = -0.195, y = ±0.136)
      const lobeLen = 0.118 + Math.pow(absS, 1.35) * 0.094;
      const tipZ = rootZ - lobeLen;
      // Smooth curved upper/lower flare (slight rounded fullness on trailing lobe outer edge)
      const tipY = s * (0.042 + Math.pow(absS, 0.88) * 0.094);

      // Gentle graceful wave bulge along fin ray length
      const curveZ = THREE.MathUtils.lerp(rootZ, tipZ, Math.pow(v, 0.96));
      const curveY = THREE.MathUtils.lerp(rootY, tipY, Math.pow(v, 1.08));
      out.set(0, curveY, curveZ);
    },
    (u, v) => {
      const s = Math.abs(u * 2 - 1);
      const rootThickness = THREE.MathUtils.lerp(0.016, 0.008, s);
      return Math.max(0.0018, (1 - Math.pow(v, 0.78)) * rootThickness);
    },
    (_u, _v, out) => out.set(1, 0, 0)
  );

  // 7. Rounded Fan Pectoral Fins (left = -X side, right = +X side), pivoted right at base behind gill cover!
  const buildPectoralFin = (side: -1 | 1): THREE.BufferGeometry =>
    buildPillowedFinGeometry(
      12,
      7,
      (u, v, out) => {
        // Fan chord: u=0 (upper leading edge) -> u=1 (lower rounded edge)
        const fanAngle = THREE.MathUtils.lerp(0.32, -0.58, u);
        // Rounded teardrop fan reach matching reference photo
        const reach = (0.088 + 0.042 * Math.sin(Math.pow(u, 0.65) * Math.PI)) * v;
        const flareOut = Math.sin(v * Math.PI * 0.52) * (0.036 + 0.014 * (1 - u));
        // Slight graceful cup curving gently inward near outer tip
        const z = -reach * Math.cos(fanAngle) + 0.008 * (1 - v);
        const y = reach * Math.sin(fanAngle) * 0.62;
        const x = side * (flareOut - 0.004 * v * v);
        out.set(x, y, z);
      },
      (u, v) => {
        const edgeFade = Math.sin(u * Math.PI) * 0.4 + 0.6;
        return Math.max(0.0016, (1 - Math.pow(v, 0.8)) * 0.007 * edgeFade);
      },
      (_u, _v, out) => out.set(0.25 * side, 0.96, 0.1).normalize()
    );

  // 8. Paired Sculpted Pelvic Fins (underneath rounded chest/belly)
  const buildPelvicFin = (side: -1 | 1): THREE.BufferGeometry =>
    buildPillowedFinGeometry(
      10,
      5,
      (u, v, out) => {
        const rootZ = THREE.MathUtils.lerp(0.008, -0.024, u);
        const length = (0.042 + 0.036 * Math.sin(Math.pow(u, 0.55) * Math.PI)) * v;
        const x = side * (0.008 + v * 0.030);
        const y = -length * 0.82;
        const z = rootZ - length * 0.62;
        out.set(x, y, z);
      },
      (u, v) => {
        const edgeFade = Math.sin(u * Math.PI) * 0.4 + 0.6;
        return Math.max(0.0014, (1 - Math.pow(v, 0.82)) * 0.0055 * edgeFade);
      },
      (_u, _v, out) => out.set(0.88 * side, 0.44, 0.18).normalize()
    );

  // 9. Expressive Storybook Eye parts (crisp white sclera, glossy black pupil, bright catchlight)
  const eyeSclera = new THREE.SphereGeometry(0.026, 16, 12);
  const eyePupil = new THREE.SphereGeometry(0.0155, 14, 10);
  const eyeCatchlight = new THREE.SphereGeometry(0.0048, 8, 6);

  return {
    frontBody,
    midBody,
    mouthCavity,
    upperLip,
    lowerLip,
    dorsalFin,
    analFin,
    caudalFin,
    pectoralLeft: buildPectoralFin(-1),
    pectoralRight: buildPectoralFin(1),
    pelvicLeft: buildPelvicFin(-1),
    pelvicRight: buildPelvicFin(1),
    eyeSclera,
    eyePupil,
    eyeCatchlight,
  };
}
