import React, { useEffect, useRef } from 'react';

export interface SunShadowLightSphereProps {
  /** Sun azimuth in degrees (0° = front +Z, 90° = right +X, 180° = back -Z). */
  sunAngleDeg: number;
  /** Sun elevation in degrees (8°..85°). */
  sunElevationDeg: number;
  /** Key directional light color (hex). */
  sunColor: string;
  /** Key directional light intensity (0..4.5). */
  sunIntensity: number;
  /** Key directional light softness (0..1). */
  sunSoftness: number;
  /** Whether direct sun itself is currently contributing light. */
  sunActive: boolean;
  /** Whether cast shadows are effectively visible on the floor. */
  shadowsActive: boolean;
  /** Scene exposure multiplier (0.5..2.0). */
  exposure: number;
  /** Scene contrast multiplier (~0.7..1.5). */
  contrast: number;
  /** Ambient hemisphere fill (0..2.0). */
  ambientFill: number;
  /** Cinema rim backlight intensity. */
  rimIntensity: number;
  /** Cinema rim backlight color (hex). */
  rimColor: string;
  /** Cinema environment IBL intensity (0..2.5). */
  iblIntensity: number;
  /** Active solo light mode, if any. */
  soloMode: 'none' | 'sun' | 'ambient' | 'ibl' | 'rim' | 'other';
  /** Called interactively as the user drags or clicks on the sphere. */
  onChangeSunDirection: (angleDeg: number, elevationDeg: number) => void;
}

function parseHexColor(hex: string, fallback: [number, number, number]): [number, number, number] {
  const cleaned = hex.trim().replace(/^#/, '');
  if (cleaned.length === 3) {
    const r = parseInt(cleaned[0] + cleaned[0], 16);
    const g = parseInt(cleaned[1] + cleaned[1], 16);
    const b = parseInt(cleaned[2] + cleaned[2], 16);
    if (Number.isFinite(r) && Number.isFinite(g) && Number.isFinite(b)) {
      return [Math.pow(r / 255, 2.2), Math.pow(g / 255, 2.2), Math.pow(b / 255, 2.2)];
    }
  } else if (cleaned.length >= 6) {
    const r = parseInt(cleaned.slice(0, 2), 16);
    const g = parseInt(cleaned.slice(2, 4), 16);
    const b = parseInt(cleaned.slice(4, 6), 16);
    if (Number.isFinite(r) && Number.isFinite(g) && Number.isFinite(b)) {
      return [Math.pow(r / 255, 2.2), Math.pow(g / 255, 2.2), Math.pow(b / 255, 2.2)];
    }
  }
  return fallback;
}

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp((x - edge0) / Math.max(1e-5, edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

function wrapDeg(deg: number): number {
  return ((deg % 360) + 360) % 360;
}

// Logical rendering dimensions for the offscreen ray-shaded buffer (sharp & ultra-fast)
const BUF_W = 248;
const BUF_H = 152;
const SPHERE_R = 1.0;
const FLOOR_Y = -SPHERE_R;

// Rim light matches StoryViewport3D.tsx: (-6, 4.5, -5.5) normalized
const RIM_RAW = [-6, 4.5, -5.5];
const RIM_LEN = Math.hypot(RIM_RAW[0], RIM_RAW[1], RIM_RAW[2]);
const RIM_DIR_X = RIM_RAW[0] / RIM_LEN;
const RIM_DIR_Y = RIM_RAW[1] / RIM_LEN;
const RIM_DIR_Z = RIM_RAW[2] / RIM_LEN;

// Studio camera looking slightly downward from +Z at sphere center
const CAM_PITCH_RAD = (19 * Math.PI) / 180;
const COS_PITCH = Math.cos(CAM_PITCH_RAD);
const SIN_PITCH = Math.sin(CAM_PITCH_RAD);
const CAM_DIST = 4.65;
const CAM_POS_X = 0;
const CAM_POS_Y = SIN_PITCH * CAM_DIST + 0.14;
const CAM_POS_Z = COS_PITCH * CAM_DIST;

// Camera basis (world up = +Y, target = (0, -0.1, 0))
const TGT_Y = -0.12;
const FWD_X = 0;
const FWD_Y = TGT_Y - CAM_POS_Y;
const FWD_Z = -CAM_POS_Z;
const FWD_LEN = Math.hypot(FWD_X, FWD_Y, FWD_Z);
const CF_X = FWD_X / FWD_LEN;
const CF_Y = FWD_Y / FWD_LEN;
const CF_Z = FWD_Z / FWD_LEN;
// Right = normalize(forward x (0,1,0)) = (1,0,0)
const CR_X = 1;
const CR_Y = 0;
const CR_Z = 0;
// Up = right x forward
const CU_X = CR_Y * CF_Z - CR_Z * CF_Y;
const CU_Y = CR_Z * CF_X - CR_X * CF_Z;
const CU_Z = CR_X * CF_Y - CR_Y * CF_X;
const FOV_SCALE = Math.tan(((36 * Math.PI) / 180) * 0.5);

function projectWorldToCanvas(
  wx: number,
  wy: number,
  wz: number,
  w: number,
  h: number
): { x: number; y: number; depth: number } | null {
  const rx = wx - CAM_POS_X;
  const ry = wy - CAM_POS_Y;
  const rz = wz - CAM_POS_Z;
  const depth = rx * CF_X + ry * CF_Y + rz * CF_Z;
  if (depth <= 0.1) return null;
  const px = rx * CR_X + ry * CR_Y + rz * CR_Z;
  const py = rx * CU_X + ry * CU_Y + rz * CU_Z;
  const aspect = w / h;
  const ndcX = px / (depth * FOV_SCALE * aspect);
  const ndcY = py / (depth * FOV_SCALE);
  return {
    x: (ndcX * 0.5 + 0.5) * w,
    y: (0.5 - ndcY * 0.5) * h,
    depth,
  };
}

export const SunShadowLightSphere: React.FC<SunShadowLightSphereProps> = ({
  sunAngleDeg,
  sunElevationDeg,
  sunColor,
  sunIntensity,
  sunSoftness,
  sunActive,
  shadowsActive,
  exposure,
  contrast,
  ambientFill,
  rimIntensity,
  rimColor,
  iblIntensity,
  soloMode,
  onChangeSunDirection,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const offscreenRef = useRef<HTMLCanvasElement | null>(null);
  const imgDataRef = useRef<ImageData | null>(null);
  const dragRef = useRef<{
    active: boolean;
    pointerId: number;
    startX: number;
    startY: number;
    startAz: number;
    startEl: number;
    moved: boolean;
  } | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    if (!offscreenRef.current) {
      offscreenRef.current = document.createElement('canvas');
      offscreenRef.current.width = BUF_W;
      offscreenRef.current.height = BUF_H;
    }
    const offCtx = offscreenRef.current.getContext('2d');
    if (!offCtx) return;
    if (!imgDataRef.current) {
      imgDataRef.current = offCtx.createImageData(BUF_W, BUF_H);
    }
    const data = imgDataRef.current.data;

    // Unified Story azimuth convention: 0° = +Z, 90° = +X
    const azRad = (sunAngleDeg * Math.PI) / 180;
    const elRad = (clamp(sunElevationDeg, 8, 85) * Math.PI) / 180;
    const lx = Math.sin(azRad) * Math.cos(elRad);
    const ly = Math.sin(elRad);
    const lz = Math.cos(azRad) * Math.cos(elRad);

    const allowSun = sunActive && (soloMode === 'none' || soloMode === 'sun');
    const allowAmbient = soloMode === 'none' || soloMode === 'ambient';
    const allowIbl = soloMode === 'none' || soloMode === 'ibl';
    const allowRim = soloMode === 'none' || soloMode === 'rim';

    const effSunInt = allowSun ? Math.max(0, sunIntensity) * Math.max(0.5, contrast) : 0;
    const effAmbInt = allowAmbient
      ? Math.max(0.02, (ambientFill / Math.max(0.65, contrast)) * 0.34)
      : 0;
    const effIblInt = allowIbl ? clamp(iblIntensity, 0, 2.5) * 0.14 : 0;
    const effRimInt = allowRim ? Math.max(0, rimIntensity) * Math.max(0.5, contrast) * 0.85 : 0;

    const [sr, sg, sb] = parseHexColor(sunColor, [1, 0.94, 0.82]);
    const [rr, rg, rb] = parseHexColor(rimColor, [0.95, 0.72, 0.25]);

    // Soft studio hemisphere colors matching StoryViewport3D.tsx defaults
    const [hemiSkyR, hemiSkyG, hemiSkyB] = parseHexColor('#D8F0E2', [0.72, 0.86, 0.78]);
    const [hemiGndR, hemiGndG, hemiGndB] = parseHexColor('#1A261E', [0.02, 0.04, 0.03]);

    // Neutral warm-grey clay sphere albedo (linear)
    const sphereAlbR = 0.62;
    const sphereAlbG = 0.60;
    const sphereAlbB = 0.56;
    // Studio pedestal disc albedo (linear)
    const floorAlbR = 0.32;
    const floorAlbG = 0.35;
    const floorAlbB = 0.33;

    const aspect = BUF_W / BUF_H;
    const penumbraBase = 0.045 + clamp(sunSoftness, 0, 1) * 0.32;
    const expGain = clamp(exposure, 0.35, 2.2) * 0.92;
    const shadowsEnabled = shadowsActive && allowSun && effSunInt > 0.01;
    const floorRadius = 3.05;

    let idx = 0;
    for (let y = 0; y < BUF_H; y++) {
      const ndcY = 1 - ((y + 0.5) / BUF_H) * 2;
      const sy = ndcY * FOV_SCALE;
      for (let x = 0; x < BUF_W; x++) {
        const ndcX = ((x + 0.5) / BUF_W) * 2 - 1;
        const sx = ndcX * FOV_SCALE * aspect;

        let dx = CF_X + CR_X * sx + CU_X * sy;
        let dy = CF_Y + CR_Y * sx + CU_Y * sy;
        let dz = CF_Z + CR_Z * sx + CU_Z * sy;
        const invLen = 1 / Math.hypot(dx, dy, dz);
        dx *= invLen;
        dy *= invLen;
        dz *= invLen;

        // Ray-sphere intersection (sphere centered at origin, radius = 1)
        const b = CAM_POS_X * dx + CAM_POS_Y * dy + CAM_POS_Z * dz;
        const c = CAM_POS_X * CAM_POS_X + CAM_POS_Y * CAM_POS_Y + CAM_POS_Z * CAM_POS_Z - SPHERE_R * SPHERE_R;
        const disc = b * b - c;
        let tSphere = Infinity;
        if (disc >= 0) {
          const hit = -b - Math.sqrt(disc);
          if (hit > 0) tSphere = hit;
        }

        // Ray-floor intersection (y = FLOOR_Y = -1)
        let tFloor = Infinity;
        if (dy < -1e-4) {
          const tf = (FLOOR_Y - CAM_POS_Y) / dy;
          if (tf > 0) {
            const fx = CAM_POS_X + dx * tf;
            const fz = CAM_POS_Z + dz * tf;
            if (fx * fx + fz * fz <= floorRadius * floorRadius) {
              tFloor = tf;
            }
          }
        }

        // Studio backdrop gradient (deep forest-slate)
        const bgGrad = clamp(0.5 - ndcY * 0.45, 0, 1);
        let lr = 0.015 + bgGrad * 0.022;
        let lg = 0.024 + bgGrad * 0.032;
        let lb = 0.020 + bgGrad * 0.028;

        // Subtle horizon glow aligned with sun azimuth when sun is active
        if (effSunInt > 0.01) {
          const bgDot = Math.max(0, dx * lx + dy * ly + dz * lz);
          const halo = Math.pow(bgDot, 10) * 0.14 * Math.min(1.6, effSunInt);
          lr += sr * halo;
          lg += sg * halo;
          lb += sb * halo;
        }

        if (tSphere < tFloor) {
          // Hit clay sphere
          const hx = CAM_POS_X + dx * tSphere;
          const hy = CAM_POS_Y + dy * tSphere;
          const hz = CAM_POS_Z + dz * tSphere;
          const nx = hx;
          const ny = hy;
          const nz = hz;

          const vx = -dx;
          const vy = -dy;
          const vz = -dz;

          // Subtle ground contact occlusion where sphere touches floor
          const contactAo = smoothstep(-1.0, -0.45, ny) * 0.45 + 0.55;

          // Direct sun diffuse + Blinn-Phong satin highlight
          const ndl = Math.max(0, nx * lx + ny * ly + nz * lz);
          const diffSun = ndl * effSunInt * 0.9;
          let hxL = lx + vx;
          let hyL = ly + vy;
          let hzL = lz + vz;
          const hLen = Math.hypot(hxL, hyL, hzL) || 1;
          hxL /= hLen;
          hyL /= hLen;
          hzL /= hLen;
          const ndh = Math.max(0, nx * hxL + ny * hyL + nz * hzL);
          const specSun = ndl > 0 ? Math.pow(ndh, 28) * effSunInt * 0.32 : 0;

          // Hemisphere ambient fill
          const hemiW = ny * 0.5 + 0.5;
          const ambR = (hemiGndR + (hemiSkyR - hemiGndR) * hemiW) * effAmbInt * contactAo;
          const ambG = (hemiGndG + (hemiSkyG - hemiGndG) * hemiW) * effAmbInt * contactAo;
          const ambB = (hemiGndB + (hemiSkyB - hemiGndB) * hemiW) * effAmbInt * contactAo;

          // Studio IBL softbox wrap & specular sheen
          const ndv = Math.max(0, nx * vx + ny * vy + nz * vz);
          const fresnel = Math.pow(1 - ndv, 3.2);
          const iblTop = smoothstep(-0.3, 0.9, ny) * 0.9 + 0.1;
          const iblWrap = (iblTop * 0.72 + fresnel * 0.85) * effIblInt * contactAo;

          // Rim backlight (Fresnel silhouette weighted by rim light direction)
          const rimWrap = Math.max(0, nx * RIM_DIR_X + ny * RIM_DIR_Y + nz * RIM_DIR_Z) * 0.65 + 0.35;
          const rimAmt = Math.pow(1 - ndv, 2.5) * rimWrap * effRimInt;

          // Subtle warm ground bounce under sphere bottom when sun hits the floor
          const bounce = shadowsActive || allowSun
            ? Math.max(0, -ny) * Math.max(0, ly) * effSunInt * 0.08 * contactAo
            : 0;

          lr =
            sphereAlbR * (sr * diffSun + ambR + iblWrap + sr * bounce) +
            sr * specSun +
            rr * rimAmt;
          lg =
            sphereAlbG * (sg * diffSun + ambG + iblWrap + sg * bounce) +
            sg * specSun +
            rg * rimAmt;
          lb =
            sphereAlbB * (sb * diffSun + ambB + iblWrap + sb * bounce) +
            sb * specSun +
            rb * rimAmt;
        } else if (tFloor < Infinity) {
          // Hit circular studio floor
          const fx = CAM_POS_X + dx * tFloor;
          const fz = CAM_POS_Z + dz * tFloor;
          const rSq = fx * fx + fz * fz;
          const distFromCenter = Math.sqrt(rSq);
          const edgeFade = 1 - smoothstep(floorRadius * 0.74, floorRadius, distFromCenter);

          // Exact ray-sphere shadow test from floor point toward light direction
          let shadowFactor = 1.0;
          if (shadowsEnabled && ly > 0.02) {
            const proj = -(fx * lx + FLOOR_Y * ly + fz * lz);
            if (proj > 0) {
              const cx = fx + lx * proj;
              const cy = FLOOR_Y + ly * proj;
              const cz = fz + lz * proj;
              const closestDist = Math.hypot(cx, cy, cz);
              const softSpan = penumbraBase * (0.65 + Math.min(1.6, proj * 0.32));
              shadowFactor = smoothstep(SPHERE_R - softSpan * 0.38, SPHERE_R + softSpan, closestDist);
            }
          }

          // Tight contact ambient occlusion right underneath sphere base
          const contact = smoothstep(0.18, 0.92, distFromCenter) * 0.56 + 0.44;
          const floorSun = Math.max(0, ly) * effSunInt * shadowFactor * 0.85;
          const ambR = hemiSkyR * effAmbInt * 0.72 * contact;
          const ambG = hemiSkyG * effAmbInt * 0.72 * contact;
          const ambB = hemiSkyB * effAmbInt * 0.72 * contact;
          const iblFloor = effIblInt * 0.6 * contact;

          const flr = floorAlbR * (sr * floorSun + ambR + iblFloor);
          const flg = floorAlbG * (sg * floorSun + ambG + iblFloor);
          const flb = floorAlbB * (sb * floorSun + ambB + iblFloor);

          lr = lr + (flr - lr) * edgeFade;
          lg = lg + (flg - lg) * edgeFade;
          lb = lb + (flb - lb) * edgeFade;
        }

        // Smooth filmic tone curve + sRGB gamma
        const tr = 1 - Math.exp(-Math.max(0, lr) * expGain);
        const tg = 1 - Math.exp(-Math.max(0, lg) * expGain);
        const tb = 1 - Math.exp(-Math.max(0, lb) * expGain);

        data[idx++] = Math.round(clamp(Math.pow(tr, 1 / 2.2), 0, 1) * 255);
        data[idx++] = Math.round(clamp(Math.pow(tg, 1 / 2.2), 0, 1) * 255);
        data[idx++] = Math.round(clamp(Math.pow(tb, 1 / 2.2), 0, 1) * 255);
        data[idx++] = 255;
      }
    }

    offCtx.putImageData(imgDataRef.current, 0, 0);

    // Draw crisp upscaled image + vector orbit ring, compass ticks, and draggable sun handle
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const rect = canvas.getBoundingClientRect();
    const cssW = Math.max(180, Math.round(rect.width || 248));
    const cssH = Math.max(120, Math.round(rect.height || 152));
    if (canvas.width !== Math.round(cssW * dpr) || canvas.height !== Math.round(cssH * dpr)) {
      canvas.width = Math.round(cssW * dpr);
      canvas.height = Math.round(cssH * dpr);
    }

    ctx.save();
    ctx.scale(dpr, dpr);
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(offscreenRef.current, 0, 0, cssW, cssH);

    // Subtle floor ring guide & F/R/B/L compass markers
    ctx.strokeStyle = 'rgba(222, 195, 126, 0.22)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    let started = false;
    for (let i = 0; i <= 48; i++) {
      const a = (i / 48) * Math.PI * 2;
      const pt = projectWorldToCanvas(Math.sin(a) * 1.95, FLOOR_Y + 0.01, Math.cos(a) * 1.95, cssW, cssH);
      if (!pt) continue;
      if (!started) {
        ctx.moveTo(pt.x, pt.y);
        started = true;
      } else {
        ctx.lineTo(pt.x, pt.y);
      }
    }
    ctx.stroke();

    ctx.font = '700 8px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = 'rgba(218, 232, 221, 0.45)';
    const compass: Array<[string, number]> = [
      ['F', 0],
      ['R', 90],
      ['B', 180],
      ['L', 270],
    ];
    for (const [label, deg] of compass) {
      const rad = (deg * Math.PI) / 180;
      const pt = projectWorldToCanvas(
        Math.sin(rad) * 2.28,
        FLOOR_Y + 0.02,
        Math.cos(rad) * 2.28,
        cssW,
        cssH
      );
      if (pt) ctx.fillText(label, pt.x, pt.y);
    }

    // Orbit arc ray & sun handle showing exact 3D sun position around the sphere
    const sunOrbitR = 1.62;
    const sunPt = projectWorldToCanvas(
      lx * sunOrbitR,
      ly * sunOrbitR,
      lz * sunOrbitR,
      cssW,
      cssH
    );
    const sphereCenter = projectWorldToCanvas(0, 0, 0, cssW, cssH);
    if (sunPt && sphereCenter) {
      const behind = lz < -0.05;
      ctx.save();
      ctx.strokeStyle = allowSun
        ? behind
          ? 'rgba(222, 195, 126, 0.35)'
          : 'rgba(255, 240, 196, 0.55)'
        : 'rgba(180, 190, 182, 0.25)';
      ctx.lineWidth = 1.25;
      if (behind) ctx.setLineDash([3, 3]);
      ctx.beginPath();
      ctx.moveTo(sphereCenter.x, sphereCenter.y);
      ctx.lineTo(sunPt.x, sunPt.y);
      ctx.stroke();
      ctx.restore();

      const hr = behind ? 5 : 6;
      ctx.beginPath();
      ctx.arc(sunPt.x, sunPt.y, hr + 3.5, 0, Math.PI * 2);
      ctx.fillStyle = allowSun ? 'rgba(255, 232, 168, 0.24)' : 'rgba(160, 170, 162, 0.14)';
      ctx.fill();

      ctx.beginPath();
      ctx.arc(sunPt.x, sunPt.y, hr, 0, Math.PI * 2);
      if (behind) {
        ctx.fillStyle = 'rgba(22, 30, 26, 0.85)';
        ctx.fill();
        ctx.lineWidth = 2;
        ctx.strokeStyle = allowSun ? sunColor : '#7B877E';
        ctx.stroke();
      } else {
        ctx.fillStyle = allowSun ? sunColor : '#7B877E';
        ctx.fill();
        ctx.lineWidth = 1.5;
        ctx.strokeStyle = '#18201B';
        ctx.stroke();
      }
    }

    ctx.restore();
  }, [
    ambientFill,
    contrast,
    exposure,
    iblIntensity,
    rimColor,
    rimIntensity,
    shadowsActive,
    soloMode,
    sunActive,
    sunAngleDeg,
    sunColor,
    sunElevationDeg,
    sunIntensity,
    sunSoftness,
  ]);

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    dragRef.current = {
      active: true,
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      startAz: sunAngleDeg,
      startEl: sunElevationDeg,
      moved: false,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const st = dragRef.current;
    if (!st || !st.active || st.pointerId !== e.pointerId) return;
    const dx = e.clientX - st.startX;
    const dy = e.clientY - st.startY;
    if (Math.hypot(dx, dy) > 2.5) st.moved = true;
    const nextAz = Math.round(wrapDeg(st.startAz + dx * 1.15));
    const nextEl = Math.round(clamp(st.startEl - dy * 0.65, 8, 85));
    onChangeSunDirection(nextAz, nextEl);
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const st = dragRef.current;
    if (!st || st.pointerId !== e.pointerId) return;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // ignore
    }
    if (!st.moved) {
      // Click directly on canvas snaps sun toward clicked front hemisphere direction
      const rect = e.currentTarget.getBoundingClientRect();
      const nx = clamp(((e.clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1, -1, 1);
      const ny = clamp(1 - ((e.clientY - rect.top) / Math.max(1, rect.height)) * 2, -1, 1);
      const snapAz = Math.round(wrapDeg(Math.atan2(nx, Math.max(0.18, 1 - Math.abs(nx) * 0.5)) * (180 / Math.PI)));
      const snapEl = Math.round(clamp(32 + ny * 48, 8, 85));
      onChangeSunDirection(snapAz, snapEl);
    }
    dragRef.current = null;
  };

  const statusTag = !sunActive
    ? 'Sun Off'
    : soloMode === 'ambient'
    ? 'Ambient Solo'
    : soloMode === 'ibl'
    ? 'IBL Solo'
    : soloMode === 'rim'
    ? 'Rim Solo'
    : !shadowsActive
    ? 'No Shadow'
    : null;

  return (
    <div className="relative rounded-lg overflow-hidden border border-[#2C352F] bg-[#0B120E] select-none">
      <canvas
        ref={canvasRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        title="Drag to orbit Sun Angle and Elevation (click to aim)"
        className="w-full h-[146px] block cursor-grab active:cursor-grabbing touch-none"
      />
      <div className="pointer-events-none absolute top-1.5 left-2 right-2 flex items-center justify-between gap-2 text-[9px] font-mono font-bold text-[#DCE8DC]/80">
        <span>
          {Math.round(wrapDeg(sunAngleDeg))}° · {Math.round(clamp(sunElevationDeg, 8, 85))}°
        </span>
        {statusTag ? (
          <span className="px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-200 border border-amber-400/40">
            {statusTag}
          </span>
        ) : (
          <span className="text-[#DCE8DC]/50 font-sans font-semibold">Drag to move sun</span>
        )}
      </div>
    </div>
  );
};
