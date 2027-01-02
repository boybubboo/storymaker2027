import * as THREE from 'three';
import type { PrecipitationReceiver } from 'allweatherjs';

export interface CharacterRainColliderSphere {
  x: number;
  y: number;
  z: number;
  radius: number;
  /** True when this sphere represents an overhead umbrella canopy rather than the body. */
  isUmbrella?: boolean;
}

export interface CharacterRainActorInput {
  id: string;
  rootGroup: THREE.Object3D | null;
  /** True when the character has an active overhead umbrella protecting their body. */
  hasUmbrella: boolean;
  /** World-space bone-tracked target spheres (head, shoulders, chest, arms, seated thighs/knees, optional umbrella cap). */
  spheres: readonly CharacterRainColliderSphere[];
  sphereCount: number;
}

interface CachedWetMat {
  mat: THREE.MeshStandardMaterial;
  origRoughness: number;
  origColor: THREE.Color;
  lastWet: number;
}

function createMicroSplashTexture(): THREE.CanvasTexture {
  const size = 128;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, size, size);
    const half = size * 0.5;
    // Soft translucent watery mist base
    const base = ctx.createRadialGradient(half, half * 1.05, 4, half, half, half * 0.88);
    base.addColorStop(0, 'rgba(245, 252, 255, 0.58)');
    base.addColorStop(0.42, 'rgba(225, 242, 255, 0.32)');
    base.addColorStop(0.75, 'rgba(210, 234, 252, 0.10)');
    base.addColorStop(1, 'rgba(210, 234, 252, 0)');
    ctx.fillStyle = base;
    ctx.beginPath();
    ctx.arc(half, half, half * 0.88, 0, Math.PI * 2);
    ctx.fill();

    // Delicate splash crown petals radiating upward/outward
    ctx.save();
    ctx.translate(half, half * 1.08);
    const rays = 7;
    for (let i = 0; i < rays; i++) {
      const ang = -Math.PI * 0.88 + (i / (rays - 1)) * Math.PI * 0.76;
      const len = half * (0.58 + (i % 2 === 0 ? 0.24 : 0.08));
      const ex = Math.cos(ang) * len;
      const ey = Math.sin(ang) * len;

      const g = ctx.createLinearGradient(0, 0, ex, ey);
      g.addColorStop(0, 'rgba(255, 255, 255, 0.65)');
      g.addColorStop(0.65, 'rgba(232, 246, 255, 0.48)');
      g.addColorStop(1, 'rgba(255, 255, 255, 0)');
      ctx.strokeStyle = g;
      ctx.lineWidth = i % 2 === 0 ? 4.2 : 3.0;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(ex, ey);
      ctx.stroke();

      // Tiny bead tip at the crown crest
      ctx.fillStyle = 'rgba(255, 255, 255, 0.78)';
      ctx.beginPath();
      ctx.arc(ex * 0.88, ey * 0.88, i % 2 === 0 ? 3.2 : 2.2, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.needsUpdate = true;
  return tex;
}

function createMicroDropletTexture(): THREE.CanvasTexture {
  const size = 64;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, size, size);
    const cx = size * 0.5;
    const cy = size * 0.5;
    const grad = ctx.createRadialGradient(cx - 3, cy - 5, 2, cx, cy, size * 0.44);
    grad.addColorStop(0, 'rgba(255, 255, 255, 0.96)');
    grad.addColorStop(0.38, 'rgba(232, 246, 255, 0.68)');
    grad.addColorStop(0.75, 'rgba(205, 232, 252, 0.22)');
    grad.addColorStop(1, 'rgba(205, 232, 252, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.ellipse(cx, cy, size * 0.24, size * 0.44, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.needsUpdate = true;
  return tex;
}

function createGlisteningDripTexture(): THREE.CanvasTexture {
  const size = 64;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, size, size);
    const cx = size * 0.5;
    // Soft teardrop silhouette
    ctx.beginPath();
    ctx.moveTo(cx, 6);
    ctx.bezierCurveTo(cx + 15, 26, cx + 19, 44, cx, 57);
    ctx.bezierCurveTo(cx - 19, 44, cx - 15, 26, cx, 6);
    ctx.closePath();

    const bodyGrad = ctx.createRadialGradient(cx - 4, 34, 2, cx, 38, 22);
    bodyGrad.addColorStop(0, 'rgba(255, 255, 255, 0.88)');
    bodyGrad.addColorStop(0.45, 'rgba(220, 240, 255, 0.55)');
    bodyGrad.addColorStop(0.85, 'rgba(180, 218, 245, 0.28)');
    bodyGrad.addColorStop(1, 'rgba(170, 212, 242, 0)');
    ctx.fillStyle = bodyGrad;
    ctx.fill();

    // Crisp rim specular highlight on upper-left of water bead
    ctx.fillStyle = 'rgba(255, 255, 255, 0.96)';
    ctx.beginPath();
    ctx.ellipse(cx - 4.5, 31, 3.2, 5.2, -0.25, 0, Math.PI * 2);
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.needsUpdate = true;
  return tex;
}

const SKIP_WET_NAME_RE =
  /eye|cornea|pupil|iris|lash|brow|tooth|teeth|tongue|gum|mouth|glass|lens|spec|aura|glow|gizmo|pin|shadow/i;

function isRainHitTargetMesh(obj: THREE.Object3D): obj is THREE.Mesh {
  if (!(obj as THREE.Mesh).isMesh || !obj.visible) return false;
  let cur: THREE.Object3D | null = obj;
  while (cur) {
    if (!cur.visible) return false;
    const ud = cur.userData;
    if (
      ud?._isProceduralFaceGizmo ||
      ud?._isStoryHelper ||
      ud?._isColliderPreview ||
      ud?._isMarionetteOverlay ||
      ud?.ignoreBodyMapSnap
    ) {
      return false;
    }
    const nm = (cur.name || '').toLowerCase();
    if (
      nm.includes('gizmo') ||
      nm.includes('marionette') ||
      nm.includes('collider') ||
      nm.includes('helper') ||
      nm.includes('selectionbox') ||
      nm.includes('pinoverlay')
    ) {
      return false;
    }
    cur = cur.parent;
  }
  return true;
}

export interface CharacterRainImpactSystem {
  readonly group: THREE.Group;
  readonly receiver: PrecipitationReceiver;
  /** Update the live list of posed character bone colliders (zero allocations). */
  setActors: (actors: readonly CharacterRainActorInput[], count: number) => void;
  /** Step micro-splashes, ballistic droplets, rolling drips, and subtle wet-coat sheen. */
  update: (params: {
    dt: number;
    camera: THREE.Camera;
    enabled: boolean;
    intensity: number; // 0..1 user slider
    effectiveRain: number; // 0..1 live rainfall strength
    windX: number;
    windZ: number;
    tint: { r: number; g: number; b: number };
    daylight: number;
    moonlight: number;
    lightningFlash: number;
    groundAt: (x: number, z: number) => number;
    roofAt: (x: number, z: number) => number | null;
  }) => void;
  dispose: () => void;
}

/**
 * Film-grade two-stage character rain collision system wired directly into AllWeatherJS's
 * `PrecipitationReceiver.intercept(...)`:
 *  - Stage 1 (Broadphase): Ultra-fast bone-sphere test skips 99% of drops nowhere near characters.
 *  - Stage 2 (Surface-Exact Raycast): Casts along the true falling rain ray against the live posed
 *    3D character mesh so splashes & drips land dead-on the top of the head, snout, shoulders,
 *    arms, and seated upper thighs/knees with ZERO floating offset.
 *  - Plus subtle progressive wet-coat sheen that dries naturally under glade trees or umbrellas.
 */
export function createCharacterRainImpactSystem(): CharacterRainImpactSystem {
  const group = new THREE.Group();
  group.name = 'CharacterRainImpactSystem';

  const MAX_ACTORS = 8;
  const MAX_SPHERES_PER_ACTOR = 18;
  const MAX_SPHERES = MAX_ACTORS * MAX_SPHERES_PER_ACTOR;

  // Packed actor broadphase: [cx, cy, cz, boundR]
  const actorBound = new Float32Array(MAX_ACTORS * 4);
  const actorSphereStart = new Int16Array(MAX_ACTORS);
  const actorSphereCount = new Int16Array(MAX_ACTORS);
  const actorHasUmbrella = new Uint8Array(MAX_ACTORS);
  const actorHitsThisFrame = new Int16Array(MAX_ACTORS);
  const actorIds: string[] = new Array(MAX_ACTORS).fill('');
  const actorRoots: (THREE.Object3D | null)[] = new Array(MAX_ACTORS).fill(null);
  let actorCount = 0;

  // Packed bone spheres: [x, y, z, radius, isUmbrella]
  const sphereData = new Float32Array(MAX_SPHERES * 5);

  // Persistent per-character wetness map & cached mesh/material snapshots
  const wetnessById = new Map<string, number>();
  const wetMatCache = new WeakMap<THREE.Object3D, CachedWetMat[]>();
  const hitMeshCache = new WeakMap<THREE.Object3D, THREE.Mesh[]>();
  const touchedRoots = new Set<THREE.Object3D>();

  let isEnabled = false;
  let currentIntensity = 0.65;
  let currentWindX = 0;
  let currentWindZ = 0;
  let ambientSpawnCarry = 0;
  let interceptRaycastsThisFrame = 0;
  const MAX_INTERCEPT_RAYCASTS_PER_FRAME = 10;

  // --- Layer 1: Micro-Splash Crowns ---
  const SPLASH_MAX = 140;
  const splashTex = createMicroSplashTexture();
  const splashGeom = new THREE.PlaneGeometry(1, 1);
  const splashMat = new THREE.MeshBasicMaterial({
    map: splashTex,
    transparent: true,
    opacity: 0.62,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const splashMesh = new THREE.InstancedMesh(splashGeom, splashMat, SPLASH_MAX);
  splashMesh.name = 'CharacterRainMicroSplashes';
  splashMesh.frustumCulled = false;
  splashMesh.visible = false;
  group.add(splashMesh);

  // [x, y, z, nx, ny, nz, age, maxAge, baseSize, roll]
  const splashState = new Float32Array(SPLASH_MAX * 10);
  const splashAlive = new Uint8Array(SPLASH_MAX);
  let splashCursor = 0;

  // --- Layer 2: Ballistic Micro-Bounce Droplets ---
  const SPRAY_MAX = 240;
  const sprayTex = createMicroDropletTexture();
  const sprayGeom = new THREE.PlaneGeometry(1, 1);
  const sprayMat = new THREE.MeshBasicMaterial({
    map: sprayTex,
    transparent: true,
    opacity: 0.72,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const sprayMesh = new THREE.InstancedMesh(sprayGeom, sprayMat, SPRAY_MAX);
  sprayMesh.name = 'CharacterRainMicroSpray';
  sprayMesh.frustumCulled = false;
  sprayMesh.visible = false;
  group.add(sprayMesh);

  // [x, y, z, vx, vy, vz, age, maxAge, size]
  const sprayState = new Float32Array(SPRAY_MAX * 9);
  const sprayAlive = new Uint8Array(SPRAY_MAX);
  let sprayCursor = 0;

  // --- Layer 3: Glistening Rolling & Falling Character Drips ---
  const DRIP_MAX = 150;
  const dripTex = createGlisteningDripTexture();
  const dripGeom = new THREE.PlaneGeometry(1, 1);
  const dripMat = new THREE.MeshBasicMaterial({
    map: dripTex,
    transparent: true,
    opacity: 0.78,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const dripMesh = new THREE.InstancedMesh(dripGeom, dripMat, DRIP_MAX);
  dripMesh.name = 'CharacterRainGlisteningDrips';
  dripMesh.frustumCulled = false;
  dripMesh.visible = false;
  group.add(dripMesh);

  // [x, y, z, vx, vy, vz, age, clingDur, maxAge, size]
  const dripState = new Float32Array(DRIP_MAX * 10);
  const dripAlive = new Uint8Array(DRIP_MAX);
  let dripCursor = 0;

  // Scratch objects (zero GC per frame)
  const _dummy = new THREE.Object3D();
  const _camPos = new THREE.Vector3();
  const _camUp = new THREE.Vector3();
  const _camRight = new THREE.Vector3();
  const _vel = new THREE.Vector3();
  const _tmpColor = new THREE.Color();
  const _raycaster = new THREE.Raycaster();
  const _rayOrigin = new THREE.Vector3();
  const _rayDir = new THREE.Vector3();
  const _hitNormal = new THREE.Vector3();
  const _normMat = new THREE.Matrix3();
  const _rayHits: THREE.Intersection[] = [];

  const getActorHitMeshes = (root: THREE.Object3D): THREE.Mesh[] => {
    let meshes = hitMeshCache.get(root);
    if (meshes) return meshes;
    meshes = [];
    root.traverse((obj) => {
      if (isRainHitTargetMesh(obj)) {
        meshes!.push(obj);
      }
    });
    hitMeshCache.set(root, meshes);
    return meshes;
  };

  /**
   * Casts a rain ray onto the character's live posed 3D mesh surface.
   * Returns true and writes exact impact point & outward unit normal into outPos/outNorm.
   */
  const raycastActorSurface = (
    root: THREE.Object3D,
    ox: number,
    oy: number,
    oz: number,
    dx: number,
    dy: number,
    dz: number,
    maxDist: number,
    outPos: THREE.Vector3,
    outNorm: THREE.Vector3
  ): boolean => {
    const meshes = getActorHitMeshes(root);
    if (meshes.length === 0) return false;
    _rayOrigin.set(ox, oy, oz);
    _rayDir.set(dx, dy, dz).normalize();
    _raycaster.set(_rayOrigin, _rayDir);
    _raycaster.near = 0.005;
    _raycaster.far = maxDist;
    _rayHits.length = 0;
    _raycaster.intersectObjects(meshes, false, _rayHits);
    if (_rayHits.length === 0) return false;

    const hit = _rayHits[0];
    outPos.copy(hit.point);
    if (hit.face) {
      _normMat.getNormalMatrix(hit.object.matrixWorld);
      outNorm.copy(hit.face.normal).applyMatrix3(_normMat).normalize();
      // Ensure normal faces back toward the incoming raindrop
      if (outNorm.dot(_rayDir) > 0) {
        outNorm.negate();
      }
    } else {
      outNorm.set(0, 1, 0);
    }
    return true;
  };

  const _exactHitPos = new THREE.Vector3();

  const spawnSplashAt = (
    hx: number,
    hy: number,
    hz: number,
    nx: number,
    ny: number,
    nz: number,
    dropRadius: number,
    scaleMul: number
  ) => {
    const idx = splashCursor;
    splashCursor = (splashCursor + 1) % SPLASH_MAX;
    const b = idx * 10;
    // Kiss the exact mesh surface (5mm clearance prevents z-fighting with zero floating gap)
    splashState[b] = hx + nx * 0.005;
    splashState[b + 1] = hy + ny * 0.005;
    splashState[b + 2] = hz + nz * 0.005;
    splashState[b + 3] = nx;
    splashState[b + 4] = ny;
    splashState[b + 5] = nz;
    splashState[b + 6] = 0;
    splashState[b + 7] = 0.10 + Math.random() * 0.08;
    const dropFactor = THREE.MathUtils.clamp((dropRadius || 0.0014) * 520, 0.7, 1.3);
    splashState[b + 8] = (0.036 + Math.random() * 0.030) * dropFactor * scaleMul;
    splashState[b + 9] = (Math.random() - 0.5) * 0.55;
    splashAlive[idx] = 1;
  };

  const spawnSprayBurst = (
    hx: number,
    hy: number,
    hz: number,
    nx: number,
    ny: number,
    nz: number,
    count: number,
    scaleMul: number
  ) => {
    for (let k = 0; k < count; k++) {
      const idx = sprayCursor;
      sprayCursor = (sprayCursor + 1) % SPRAY_MAX;
      const b = idx * 9;
      const spd = (0.48 + Math.random() * 0.95) * (0.75 + scaleMul * 0.35);
      const spreadX = (Math.random() - 0.5) * 1.15;
      const spreadY = 0.25 + Math.random() * 0.8;
      const spreadZ = (Math.random() - 0.5) * 1.15;
      let vx = nx * 0.9 + spreadX;
      let vy = Math.max(0.22, ny * 1.0 + spreadY);
      let vz = nz * 0.9 + spreadZ;
      const invLen = 1 / Math.max(0.001, Math.hypot(vx, vy, vz));
      vx = vx * invLen * spd + currentWindX * 0.14;
      vy = vy * invLen * spd;
      vz = vz * invLen * spd + currentWindZ * 0.14;

      sprayState[b] = hx + nx * 0.006;
      sprayState[b + 1] = hy + ny * 0.006;
      sprayState[b + 2] = hz + nz * 0.006;
      sprayState[b + 3] = vx;
      sprayState[b + 4] = vy;
      sprayState[b + 5] = vz;
      sprayState[b + 6] = 0;
      sprayState[b + 7] = 0.14 + Math.random() * 0.15;
      sprayState[b + 8] = (0.0085 + Math.random() * 0.0085) * scaleMul;
      sprayAlive[idx] = 1;
    }
  };

  const spawnDripAt = (
    hx: number,
    hy: number,
    hz: number,
    nx: number,
    ny: number,
    nz: number,
    scaleMul: number
  ) => {
    const idx = dripCursor;
    dripCursor = (dripCursor + 1) % DRIP_MAX;
    const b = idx * 10;
    const clingDur = 0.14 + Math.random() * 0.22;
    dripState[b] = hx + nx * 0.006;
    dripState[b + 1] = hy + ny * 0.006;
    dripState[b + 2] = hz + nz * 0.006;
    dripState[b + 3] = nx * 0.12 + currentWindX * 0.04;
    dripState[b + 4] = -0.14;
    dripState[b + 5] = nz * 0.12 + currentWindZ * 0.04;
    dripState[b + 6] = 0;
    dripState[b + 7] = clingDur;
    dripState[b + 8] = clingDur + 0.52 + Math.random() * 0.34;
    dripState[b + 9] = (0.011 + Math.random() * 0.0095) * scaleMul;
    dripAlive[idx] = 1;
  };

  const getCachedWetMats = (root: THREE.Object3D): CachedWetMat[] => {
    let list = wetMatCache.get(root);
    if (list) return list;
    list = [];
    const seen = new Set<THREE.Material>();
    root.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (!mesh.isMesh || !mesh.material) return;
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      for (let i = 0; i < mats.length; i++) {
        const m = mats[i] as THREE.MeshStandardMaterial;
        if (!m || seen.has(m)) continue;
        if (
          !m.isMeshStandardMaterial &&
          !(m as unknown as { isMeshPhysicalMaterial?: boolean }).isMeshPhysicalMaterial
        ) {
          continue;
        }
        if (m.transparent || m.opacity < 0.95) continue;
        const nameCombo = `${mesh.name ?? ''} ${m.name ?? ''}`;
        if (SKIP_WET_NAME_RE.test(nameCombo)) continue;
        seen.add(m);
        list.push({
          mat: m,
          origRoughness: typeof m.roughness === 'number' ? m.roughness : 0.72,
          origColor: m.color ? m.color.clone() : new THREE.Color(1, 1, 1),
          lastWet: 0,
        });
      }
    });
    wetMatCache.set(root, list);
    touchedRoots.add(root);
    return list;
  };

  const applyWetnessToRoot = (root: THREE.Object3D, wetFactor: number) => {
    const mats = getCachedWetMats(root);
    for (let i = 0; i < mats.length; i++) {
      const entry = mats[i];
      const hasMicroPaint = Boolean(
        (entry.mat.userData as { __surfaceMicroPaint?: { hasAnyPaint?: boolean } })
          ?.__surfaceMicroPaint?.hasAnyPaint
      );
      if (
        !hasMicroPaint &&
        Math.abs(entry.lastWet - wetFactor) < 0.008 &&
        !(wetFactor === 0 && entry.lastWet !== 0)
      ) {
        continue;
      }
      entry.lastWet = wetFactor;
      const baseRough = hasMicroPaint ? 1.0 : entry.origRoughness;
      if (wetFactor <= 0.002) {
        entry.mat.roughness = baseRough;
        entry.mat.color.copy(entry.origColor);
      } else {
        const targetRough = hasMicroPaint
          ? Math.max(0.86, baseRough * 0.92)
          : Math.max(0.56, baseRough * 0.80);
        entry.mat.roughness = THREE.MathUtils.lerp(baseRough, targetRough, wetFactor);
        entry.mat.color.copy(entry.origColor).multiplyScalar(1 - wetFactor * 0.13);
      }
    }
  };

  const restoreAllWetMaterials = () => {
    touchedRoots.forEach((root) => {
      const mats = wetMatCache.get(root);
      if (!mats) return;
      for (let i = 0; i < mats.length; i++) {
        const entry = mats[i];
        if (entry.lastWet !== 0) {
          const hasMicroPaint = Boolean(
            (entry.mat.userData as { __surfaceMicroPaint?: { hasAnyPaint?: boolean } })
              ?.__surfaceMicroPaint?.hasAnyPaint
          );
          entry.mat.roughness = hasMicroPaint ? 1.0 : entry.origRoughness;
          entry.mat.color.copy(entry.origColor);
          entry.lastWet = 0;
        }
      }
    });
  };

  const receiver: PrecipitationReceiver = {
    intercept(x0, y0, z0, x1, y1, z1, dropRadius = 0.0014) {
      if (!isEnabled || currentIntensity <= 0.01 || actorCount === 0) return false;

      const dx = x1 - x0;
      const dy = y1 - y0;
      const dz = z1 - z0;
      const segLenSq = dx * dx + dy * dy + dz * dz;
      if (segLenSq < 1e-8) return false;
      const invSegLenSq = 1 / segLenSq;

      let bestT = 2;
      let hitActor = -1;
      let hitSphereBase = -1;

      for (let a = 0; a < actorCount; a++) {
        const ab = a * 4;
        const cx = actorBound[ab];
        const cy = actorBound[ab + 1];
        const cz = actorBound[ab + 2];
        const br = actorBound[ab + 3];

        // Stage 1: Ultra-fast broadphase closest-point-on-segment vs actor bounding sphere
        let tBroad = ((cx - x0) * dx + (cy - y0) * dy + (cz - z0) * dz) * invSegLenSq;
        if (tBroad < 0) tBroad = 0;
        else if (tBroad > 1) tBroad = 1;
        const bx = x0 + dx * tBroad - cx;
        const by = y0 + dy * tBroad - cy;
        const bz = z0 + dz * tBroad - cz;
        if (bx * bx + by * by + bz * bz > br * br) continue;

        // Check bone spheres (including umbrella dome if active)
        const start = actorSphereStart[a];
        const end = start + actorSphereCount[a];
        for (let s = start; s < end; s++) {
          const sb = s * 5;
          const sx = sphereData[sb];
          const sy = sphereData[sb + 1];
          const sz = sphereData[sb + 2];
          const sr = sphereData[sb + 3];

          const fx = x0 - sx;
          const fy = y0 - sy;
          const fz = z0 - sz;
          const bCoef = fx * dx + fy * dy + fz * dz;
          const cCoef = fx * fx + fy * fy + fz * fz - sr * sr;
          if (cCoef <= 0) {
            if (0 < bestT) {
              bestT = 0;
              hitActor = a;
              hitSphereBase = sb;
            }
            continue;
          }
          if (bCoef > 0) continue;
          const disc = bCoef * bCoef - segLenSq * cCoef;
          if (disc < 0) continue;
          const tHit = (-bCoef - Math.sqrt(disc)) * invSegLenSq;
          if (tHit >= 0 && tHit <= 1 && tHit < bestT) {
            bestT = tHit;
            hitActor = a;
            hitSphereBase = sb;
          }
        }
      }

      if (hitActor < 0 || hitSphereBase < 0) return false;

      const isUmbrella = sphereData[hitSphereBase + 4] > 0.5;
      let hx = x0 + dx * bestT;
      let hy = y0 + dy * bestT;
      let hz = z0 + dz * bestT;
      let nx = 0;
      let ny = 1;
      let nz = 0;

      if (isUmbrella) {
        const sx = sphereData[hitSphereBase];
        const sy = sphereData[hitSphereBase + 1];
        const sz = sphereData[hitSphereBase + 2];
        const nLen = Math.hypot(hx - sx, hy - sy, hz - sz);
        if (nLen > 1e-4) {
          nx = (hx - sx) / nLen;
          ny = (hy - sy) / nLen;
          nz = (hz - sz) / nLen;
        }
      } else {
        // Stage 2: Exact mesh-surface raycast so ZERO splashes ever float off shoulders or head!
        const root = actorRoots[hitActor];
        if (!root || interceptRaycastsThisFrame >= MAX_INTERCEPT_RAYCASTS_PER_FRAME) {
          return false;
        }
        interceptRaycastsThisFrame++;
        const segLen = Math.sqrt(segLenSq);
        const hitMesh = raycastActorSurface(
          root,
          x0,
          y0,
          z0,
          dx,
          dy,
          dz,
          segLen + 0.08,
          _exactHitPos,
          _hitNormal
        );
        if (!hitMesh) {
          // Drop passed through air gap beside slender head/shoulders/limbs — let it keep falling naturally!
          return false;
        }
        hx = _exactHitPos.x;
        hy = _exactHitPos.y;
        hz = _exactHitPos.z;
        nx = _hitNormal.x;
        ny = _hitNormal.y;
        nz = _hitNormal.z;
        actorHitsThisFrame[hitActor]++;
      }

      const scaleMul = 0.58 + currentIntensity * 0.54;
      if (Math.random() <= 0.4 + currentIntensity * 0.6) {
        spawnSplashAt(hx, hy, hz, nx, ny, nz, dropRadius, scaleMul);
        const sprayCount = currentIntensity > 0.62 ? 3 : currentIntensity > 0.25 ? 2 : 1;
        spawnSprayBurst(hx, hy, hz, nx, ny, nz, sprayCount, scaleMul);
      }
      if (Math.random() <= 0.24 + currentIntensity * 0.42) {
        spawnDripAt(hx, hy, hz, nx, ny, nz, scaleMul);
      }

      return true;
    },
  };

  return {
    group,
    receiver,
    setActors(actors, count) {
      const n = Math.min(MAX_ACTORS, count);
      actorCount = n;
      let sCursor = 0;
      for (let a = 0; a < n; a++) {
        const src = actors[a];
        actorIds[a] = src.id;
        actorRoots[a] = src.rootGroup;
        actorHasUmbrella[a] = src.hasUmbrella ? 1 : 0;
        actorSphereStart[a] = sCursor;

        const sc = Math.min(MAX_SPHERES_PER_ACTOR, src.sphereCount, MAX_SPHERES - sCursor);
        actorSphereCount[a] = sc;

        let minX = Infinity;
        let minY = Infinity;
        let minZ = Infinity;
        let maxX = -Infinity;
        let maxY = -Infinity;
        let maxZ = -Infinity;

        for (let i = 0; i < sc; i++) {
          const sp = src.spheres[i];
          const sb = (sCursor + i) * 5;
          const r = Math.max(0.06, sp.radius);
          sphereData[sb] = sp.x;
          sphereData[sb + 1] = sp.y;
          sphereData[sb + 2] = sp.z;
          sphereData[sb + 3] = r;
          sphereData[sb + 4] = sp.isUmbrella ? 1 : 0;

          if (sp.x - r < minX) minX = sp.x - r;
          if (sp.y - r < minY) minY = sp.y - r;
          if (sp.z - r < minZ) minZ = sp.z - r;
          if (sp.x + r > maxX) maxX = sp.x + r;
          if (sp.y + r > maxY) maxY = sp.y + r;
          if (sp.z + r > maxZ) maxZ = sp.z + r;
        }
        sCursor += sc;

        const ab = a * 4;
        if (sc > 0) {
          const cx = (minX + maxX) * 0.5;
          const cy = (minY + maxY) * 0.5;
          const cz = (minZ + maxZ) * 0.5;
          const hx = (maxX - minX) * 0.5;
          const hy = (maxY - minY) * 0.5;
          const hz = (maxZ - minZ) * 0.5;
          actorBound[ab] = cx;
          actorBound[ab + 1] = cy;
          actorBound[ab + 2] = cz;
          actorBound[ab + 3] = Math.hypot(hx, hy, hz) + 0.14;
        } else {
          actorBound[ab] = 0;
          actorBound[ab + 1] = -1e4;
          actorBound[ab + 2] = 0;
          actorBound[ab + 3] = 0;
        }
      }
    },
    update({
      dt,
      camera,
      enabled,
      intensity,
      effectiveRain,
      windX,
      windZ,
      tint,
      daylight,
      moonlight,
      lightningFlash,
      groundAt,
      roofAt,
    }) {
      interceptRaycastsThisFrame = 0;
      isEnabled = enabled && effectiveRain > 0.015 && intensity > 0.01;
      currentIntensity = THREE.MathUtils.clamp(intensity, 0, 1);
      currentWindX = windX;
      currentWindZ = windZ;

      camera.getWorldPosition(_camPos);
      _camRight.setFromMatrixColumn(camera.matrixWorld, 0).normalize();
      _camUp.setFromMatrixColumn(camera.matrixWorld, 1).normalize();

      // Tint splash, spray & drip highlights with live sky/sun/moon/lightning luminance
      const lightLevel = THREE.MathUtils.clamp(
        0.38 + daylight * 0.58 + moonlight * 0.25 + lightningFlash * 0.45,
        0.25,
        1.25
      );
      _tmpColor.setRGB(
        THREE.MathUtils.clamp((0.76 + tint.r * 0.24) * lightLevel, 0.22, 1.0),
        THREE.MathUtils.clamp((0.83 + tint.g * 0.17) * lightLevel, 0.26, 1.0),
        THREE.MathUtils.clamp((0.90 + tint.b * 0.10) * lightLevel, 0.34, 1.0)
      );
      splashMat.color.copy(_tmpColor);
      sprayMat.color.copy(_tmpColor);
      dripMat.color.copy(_tmpColor);
      splashMat.opacity = 0.22 + currentIntensity * 0.52;
      sprayMat.opacity = 0.30 + currentIntensity * 0.56;
      dripMat.opacity = 0.34 + currentIntensity * 0.56;

      // Progressive character wetness + surface-exact downward rain raycasts across head, shoulders, arms & seated thighs/knees
      const scaleMul = 0.58 + currentIntensity * 0.54;
      const fallDirX = THREE.MathUtils.clamp(windX * 0.06, -0.45, 0.45);
      const fallDirY = -1.0;
      const fallDirZ = THREE.MathUtils.clamp(windZ * 0.06, -0.45, 0.45);

      for (let a = 0; a < actorCount; a++) {
        const id = actorIds[a];
        const root = actorRoots[a];
        const ab = a * 4;
        const cx = actorBound[ab];
        const cy = actorBound[ab + 1];
        const cz = actorBound[ab + 2];
        const hits = actorHitsThisFrame[a];
        actorHitsThisFrame[a] = 0;

        const roofY = roofAt(cx, cz);
        const bodyTopY = cy + actorBound[ab + 3] * 0.65;
        const shelteredByOverhead = roofY !== null && roofY > bodyTopY - 0.15;
        const bodyExposed =
          enabled &&
          effectiveRain > 0.02 &&
          !actorHasUmbrella[a] &&
          !shelteredByOverhead;

        let wet = wetnessById.get(id) ?? 0;
        if (bodyExposed || (enabled && effectiveRain > 0.02 && hits > 0 && !actorHasUmbrella[a])) {
          wet = Math.min(1, wet + dt * (0.13 * effectiveRain + Math.min(0.18, hits * 0.025)));
        } else {
          wet = Math.max(0, wet - dt * 0.15);
        }
        wetnessById.set(id, wet);

        if (root) {
          applyWetnessToRoot(root, enabled ? wet * currentIntensity : 0);
        }

        // In close-to-mid framing (< 20m), project downward rain rays directly onto the character's true 3D mesh surface!
        const distSq =
          (cx - _camPos.x) * (cx - _camPos.x) +
          (cy - _camPos.y) * (cy - _camPos.y) +
          (cz - _camPos.z) * (cz - _camPos.z);
        if (
          isEnabled &&
          distSq < 400 &&
          actorSphereCount[a] > 0 &&
          (bodyExposed || actorHasUmbrella[a])
        ) {
          const rate = effectiveRain * (7 + currentIntensity * 16);
          ambientSpawnCarry += rate * dt;
          let guard = 0;
          while (ambientSpawnCarry >= 1 && guard < 4) {
            ambientSpawnCarry -= 1;
            guard++;
            const start = actorSphereStart[a];
            const sc = actorSphereCount[a];

            if (actorHasUmbrella[a]) {
              // Umbrella canopy dome splashes & rim drips
              let umbIdx = -1;
              for (let i = 0; i < sc; i++) {
                if (sphereData[(start + i) * 5 + 4] > 0.5) {
                  umbIdx = start + i;
                  break;
                }
              }
              if (umbIdx >= 0) {
                const sb = umbIdx * 5;
                const sx = sphereData[sb];
                const sy = sphereData[sb + 1];
                const sz = sphereData[sb + 2];
                const sr = sphereData[sb + 3];
                const theta = Math.random() * Math.PI * 2;
                const cosPhi = 0.35 + Math.random() * 0.65;
                const sinPhi = Math.sqrt(Math.max(0, 1 - cosPhi * cosPhi));
                const nx = Math.cos(theta) * sinPhi;
                const ny = cosPhi;
                const nz = Math.sin(theta) * sinPhi;
                const hx = sx + nx * sr;
                const hy = sy + ny * sr;
                const hz = sz + nz * sr;
                const spotRoof = roofAt(hx, hz);
                if (spotRoof !== null && spotRoof > hy + 0.25) continue;

                spawnSplashAt(hx, hy, hz, nx, ny, nz, 0.0014, scaleMul);
                spawnSprayBurst(hx, hy, hz, nx, ny, nz, currentIntensity > 0.55 ? 2 : 1, scaleMul);
                if (Math.random() < 0.35 + currentIntensity * 0.35) {
                  const rimAng = Math.random() * Math.PI * 2;
                  const rnx = Math.cos(rimAng);
                  const rnz = Math.sin(rimAng);
                  spawnDripAt(
                    sx + rnx * sr * 0.96,
                    sy + sr * 0.14,
                    sz + rnz * sr * 0.96,
                    rnx,
                    0.05,
                    rnz,
                    scaleMul
                  );
                }
              }
            } else if (root) {
              // Pick ANY body target zone (head, snout, shoulders, forearms, AND seated upper thighs & knees!)
              const chosenIdx = start + Math.floor(Math.random() * sc);
              const sb = chosenIdx * 5;
              const sx = sphereData[sb];
              const sy = sphereData[sb + 1];
              const sz = sphereData[sb + 2];
              const sr = sphereData[sb + 3];

              // Jitter horizontally within the bone's footprint and cast a downward rain ray onto the ACTUAL 3D mesh!
              const ang = Math.random() * Math.PI * 2;
              const rOff = Math.sqrt(Math.random()) * sr * 0.85;
              const tx = sx + Math.cos(ang) * rOff;
              const tz = sz + Math.sin(ang) * rOff;
              const castLift = Math.max(0.55, sr * 2.8);
              const ox = tx - fallDirX * castLift;
              const oy = sy + castLift;
              const oz = tz - fallDirZ * castLift;

              const hit = raycastActorSurface(
                root,
                ox,
                oy,
                oz,
                fallDirX,
                fallDirY,
                fallDirZ,
                castLift + sr * 2.4,
                _exactHitPos,
                _hitNormal
              );
              if (!hit) continue;
              // Prefer upward-facing surfaces (top of head, snout, shoulders, arms, seated thighs & knees)
              if (_hitNormal.y < 0.08) continue;

              const spotRoof = roofAt(_exactHitPos.x, _exactHitPos.z);
              if (spotRoof !== null && spotRoof > _exactHitPos.y + 0.2) continue;

              spawnSplashAt(
                _exactHitPos.x,
                _exactHitPos.y,
                _exactHitPos.z,
                _hitNormal.x,
                _hitNormal.y,
                _hitNormal.z,
                0.0014,
                scaleMul
              );
              spawnSprayBurst(
                _exactHitPos.x,
                _exactHitPos.y,
                _exactHitPos.z,
                _hitNormal.x,
                _hitNormal.y,
                _hitNormal.z,
                currentIntensity > 0.55 ? 2 : 1,
                scaleMul
              );
              if (Math.random() < 0.34 + currentIntensity * 0.36) {
                spawnDripAt(
                  _exactHitPos.x,
                  _exactHitPos.y,
                  _exactHitPos.z,
                  _hitNormal.x,
                  _hitNormal.y,
                  _hitNormal.z,
                  scaleMul
                );
              }
            }
          }
          if (ambientSpawnCarry > 6) ambientSpawnCarry = 0;
        }
      }

      if (!enabled && actorCount === 0) {
        restoreAllWetMaterials();
      }

      // --- Step & Upload Layer 1: Micro-Splash Crowns ---
      let activeSplashes = 0;
      for (let i = 0; i < SPLASH_MAX; i++) {
        if (!splashAlive[i]) continue;
        const b = i * 10;
        const age = splashState[b + 6] + dt;
        const maxAge = splashState[b + 7];
        if (age >= maxAge) {
          splashAlive[i] = 0;
          continue;
        }
        splashState[b + 6] = age;
        const u = age / maxAge;
        const envelope = u < 0.28 ? 0.35 + (u / 0.28) * 0.65 : Math.max(0, 1 - (u - 0.28) / 0.72);
        const sz = splashState[b + 8] * (0.65 + u * 0.75) * envelope;
        if (sz <= 0.002) continue;

        _dummy.position.set(
          splashState[b] + splashState[b + 3] * (u * 0.018),
          splashState[b + 1] + splashState[b + 4] * (u * 0.022),
          splashState[b + 2] + splashState[b + 5] * (u * 0.018)
        );
        _dummy.quaternion.copy(camera.quaternion);
        _dummy.rotateZ(splashState[b + 9]);
        _dummy.scale.set(sz, sz * (0.85 + (1 - u) * 0.3), sz);
        _dummy.updateMatrix();
        splashMesh.setMatrixAt(activeSplashes++, _dummy.matrix);
      }
      splashMesh.count = activeSplashes;
      splashMesh.visible = activeSplashes > 0;
      if (activeSplashes > 0) {
        splashMesh.instanceMatrix.needsUpdate = true;
      }

      // --- Step & Upload Layer 2: Ballistic Micro-Bounce Droplets ---
      let activeSprays = 0;
      for (let i = 0; i < SPRAY_MAX; i++) {
        if (!sprayAlive[i]) continue;
        const b = i * 9;
        const age = sprayState[b + 6] + dt;
        const maxAge = sprayState[b + 7];
        if (age >= maxAge) {
          sprayAlive[i] = 0;
          continue;
        }
        sprayState[b + 6] = age;
        sprayState[b + 4] -= 9.8 * dt;
        sprayState[b] += sprayState[b + 3] * dt;
        sprayState[b + 1] += sprayState[b + 4] * dt;
        sprayState[b + 2] += sprayState[b + 5] * dt;

        const u = age / maxAge;
        const fade = u < 0.7 ? 1 : Math.max(0, 1 - (u - 0.7) / 0.3);
        const sz = sprayState[b + 8] * fade;
        if (sz <= 0.001) continue;

        _vel.set(sprayState[b + 3], sprayState[b + 4], sprayState[b + 5]);
        const vxScreen = _vel.dot(_camRight);
        const vyScreen = _vel.dot(_camUp);
        const screenSpd = Math.hypot(vxScreen, vyScreen);
        const stretch = THREE.MathUtils.clamp(1 + screenSpd * 0.65, 1, 2.8);

        _dummy.position.set(sprayState[b], sprayState[b + 1], sprayState[b + 2]);
        _dummy.quaternion.copy(camera.quaternion);
        if (screenSpd > 0.05) {
          _dummy.rotateZ(Math.atan2(vyScreen, vxScreen) - Math.PI * 0.5);
        }
        _dummy.scale.set(sz, sz * stretch, sz);
        _dummy.updateMatrix();
        sprayMesh.setMatrixAt(activeSprays++, _dummy.matrix);
      }
      sprayMesh.count = activeSprays;
      sprayMesh.visible = activeSprays > 0;
      if (activeSprays > 0) {
        sprayMesh.instanceMatrix.needsUpdate = true;
      }

      // --- Step & Upload Layer 3: Glistening Character Drips ---
      let activeDrips = 0;
      for (let i = 0; i < DRIP_MAX; i++) {
        if (!dripAlive[i]) continue;
        const b = i * 10;
        const age = dripState[b + 6] + dt;
        const clingDur = dripState[b + 7];
        const maxAge = dripState[b + 8];
        if (age >= maxAge) {
          dripAlive[i] = 0;
          continue;
        }
        dripState[b + 6] = age;

        let stretch = 1.1;
        let swell = 1.0;
        if (age < clingDur) {
          const cu = age / Math.max(0.01, clingDur);
          swell = 0.55 + cu * 0.55;
          dripState[b] += dripState[b + 3] * dt * 0.45;
          dripState[b + 1] += dripState[b + 4] * dt * (0.3 + cu * 0.7);
          dripState[b + 2] += dripState[b + 5] * dt * 0.45;
        } else {
          dripState[b + 4] -= 9.8 * dt;
          dripState[b] += (dripState[b + 3] + currentWindX * 0.12) * dt;
          dripState[b + 1] += dripState[b + 4] * dt;
          dripState[b + 2] += (dripState[b + 5] + currentWindZ * 0.12) * dt;
          stretch = THREE.MathUtils.clamp(1.15 + Math.abs(dripState[b + 4]) * 0.28, 1.15, 2.8);
          const gy = groundAt(dripState[b], dripState[b + 2]);
          if (dripState[b + 1] <= gy + 0.02) {
            dripAlive[i] = 0;
            continue;
          }
        }

        const tailFade = age > maxAge - 0.12 ? Math.max(0, (maxAge - age) / 0.12) : 1;
        const sz = dripState[b + 9] * swell * tailFade;
        if (sz <= 0.001) continue;

        _dummy.position.set(dripState[b], dripState[b + 1], dripState[b + 2]);
        _dummy.quaternion.copy(camera.quaternion);
        _dummy.scale.set(sz * 0.78, sz * stretch, sz);
        _dummy.updateMatrix();
        dripMesh.setMatrixAt(activeDrips++, _dummy.matrix);
      }
      dripMesh.count = activeDrips;
      dripMesh.visible = activeDrips > 0;
      if (activeDrips > 0) {
        dripMesh.instanceMatrix.needsUpdate = true;
      }
    },
    dispose() {
      restoreAllWetMaterials();
      touchedRoots.clear();
      wetnessById.clear();
      splashGeom.dispose();
      splashMat.dispose();
      splashTex.dispose();
      sprayGeom.dispose();
      sprayMat.dispose();
      sprayTex.dispose();
      dripGeom.dispose();
      dripMat.dispose();
      dripTex.dispose();
    },
  };
}
