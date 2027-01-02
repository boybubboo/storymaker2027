import * as THREE from 'three';
import { createWeather } from 'allweatherjs/weather';
import { createPrecipitation } from 'allweatherjs/precipitation';
import { createLightning } from 'allweatherjs/lightning';
import { createMistBanks } from 'allweatherjs/mist';
import { createSquall } from 'allweatherjs/squall';
import { createStormFront } from 'allweatherjs/storm-front';
import { createWeatherSound, type WeatherSound } from 'allweatherjs/sound';
import {
  createTornado,
  createWeatherSky,
  prepareCloudForm,
  prepareSky,
  type CloudForm,
  type CloudFormKind,
  type CloudFormVolume,
  type CloudShadowUniforms,
  type Cloudscape,
  type Season,
  type SkyFields,
  type SquallController,
  type StormFront,
  type StrikeEnvelope,
  type WeatherController,
  type WeatherQuality,
  type WeatherSky,
  type WeatherState,
} from 'allweatherjs';
import type {
  HeroCloudFormId,
  UnifiedWeatherConfig,
  WeatherSeasonId,
} from '../../types/weatherDirector';
import {
  getSharedWeatherAudioContext,
  isWeatherAudioSupported,
} from './weatherAudioContext';
import {
  createCharacterRainImpactSystem,
  type CharacterRainActorInput,
  type CharacterRainColliderSphere,
} from './characterRainImpactSystem';

export type { CharacterRainActorInput, CharacterRainColliderSphere };

const SEASON_TO_INDEX: Record<WeatherSeasonId, Season> = {
  summer: 0,
  spring: 1,
  autumn: 2,
  winter: 3,
};

const SEASON_DAY_OF_YEAR: Record<WeatherSeasonId, number> = {
  summer: 195,
  spring: 112,
  autumn: 282,
  winter: 18,
};

// Module-level GPU/CPU data caches shared across scene reloads
const cachedSkyFieldsByTurbidity = new Map<string, Promise<SkyFields & { turbidity: number; groundAlbedo: number }>>();
const cachedCloudFormVolumes = new Map<CloudFormKind, Promise<CloudFormVolume>>();
const resolvedCloudFormVolumes = new Map<CloudFormKind, CloudFormVolume>();

function getCachedSkyFields(turbidity: number) {
  const rounded = Math.round(THREE.MathUtils.clamp(turbidity, 1, 10) * 2) / 2;
  const key = rounded.toFixed(1);
  let p = cachedSkyFieldsByTurbidity.get(key);
  if (!p) {
    p = prepareSky({ turbidity: rounded, groundAlbedo: 0.22 }).catch((err) => {
      cachedSkyFieldsByTurbidity.delete(key);
      throw err;
    });
    cachedSkyFieldsByTurbidity.set(key, p);
  }
  return p;
}

function getCachedCloudFormVolume(kind: CloudFormKind): Promise<CloudFormVolume> {
  let p = cachedCloudFormVolumes.get(kind);
  if (!p) {
    p = prepareCloudForm(kind)
      .then((vol) => {
        resolvedCloudFormVolumes.set(kind, vol);
        return vol;
      })
      .catch((err) => {
        cachedCloudFormVolumes.delete(kind);
        throw err;
      });
    cachedCloudFormVolumes.set(kind, p);
  }
  return p;
}

/**
 * AllWeatherJS volumetric sky & squall shaders support native WebGPURenderer
 * (renderer.backend.isWebGPUBackend === true) or standard THREE.WebGLRenderer,
 * and explicitly throw on WebGPURenderer running its WebGL fallback backend.
 */
export function supportsAllWeatherVolumetricSky(renderer: unknown): boolean {
  if (!renderer || typeof renderer !== 'object') return false;
  const r = renderer as {
    isWebGPURenderer?: boolean;
    isWebGLRenderer?: boolean;
    backend?: { isWebGPUBackend?: boolean };
  };
  if (r.isWebGPURenderer) {
    return r.backend?.isWebGPUBackend === true;
  }
  return Boolean(r.isWebGLRenderer);
}

function isPerspectiveSkyCamera(camera: THREE.Camera | null | undefined): camera is THREE.PerspectiveCamera {
  if (!camera) return false;
  const maybe = camera as THREE.PerspectiveCamera & { isArrayCamera?: boolean };
  return Boolean(maybe.isPerspectiveCamera && !maybe.isArrayCamera);
}

function createStylizedFlakeTexture(): THREE.CanvasTexture {
  const size = 128;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, size, size);
    const half = size * 0.5;
    ctx.translate(half, half);
    const grad = ctx.createRadialGradient(0, 0, 2, 0, 0, half * 0.85);
    grad.addColorStop(0, 'rgba(255,255,255,1)');
    grad.addColorStop(0.45, 'rgba(235,246,255,0.85)');
    grad.addColorStop(1, 'rgba(220,238,255,0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(0, 0, half * 0.85, 0, Math.PI * 2);
    ctx.fill();

    // 6-point stylized Pixar crystal arms
    ctx.strokeStyle = 'rgba(255,255,255,0.96)';
    ctx.lineCap = 'round';
    for (let i = 0; i < 6; i++) {
      ctx.save();
      ctx.rotate((i * Math.PI) / 3);
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(0, -half * 0.78);
      ctx.stroke();

      ctx.lineWidth = 3.2;
      for (const frac of [0.38, 0.62]) {
        const y = -half * 0.78 * frac;
        const arm = half * 0.24 * (1.15 - frac * 0.5);
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(-arm, y - arm * 0.75);
        ctx.moveTo(0, y);
        ctx.lineTo(arm, y - arm * 0.75);
        ctx.stroke();
      }
      ctx.restore();
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.needsUpdate = true;
  return tex;
}

function buildHeroCloudFormPlacement(
  kind: CloudFormKind,
  volume: CloudFormVolume,
  config: UnifiedWeatherConfig,
  originX: number,
  originZ: number
): CloudForm {
  const bearingDeg = config.heroCloudBearingDeg ?? 18;
  const rad = THREE.MathUtils.degToRad(bearingDeg);
  const scale = THREE.MathUtils.clamp(config.heroCloudScale ?? 1.0, 0.45, 2.0);
  const density = THREE.MathUtils.clamp(config.heroCloudDensity ?? 1.25, 0.25, 2.8);

  // Calibrated storybook distances & proportions so the sculpted 3D volume frames majestically behind the glade
  let dist = 1650;
  let baseY = 420;
  let sizeX = 1150;
  let sizeY = 760;
  let sizeZ = 1050;
  let edge = 0.12;
  let drift = 0.28;

  switch (kind) {
    case 'congestus':
      dist = 1550;
      baseY = 440;
      sizeX = 1050;
      sizeY = 820;
      sizeZ = 980;
      edge = 0.14;
      drift = 0.32;
      break;
    case 'supercell':
      dist = 2400;
      baseY = 760;
      sizeX = 2400;
      sizeY = 1420;
      sizeZ = 2150;
      edge = 0.12;
      drift = 0.2;
      break;
    case 'lenticular':
      dist = 1750;
      baseY = 620;
      sizeX = 1380;
      sizeY = 340;
      sizeZ = 1180;
      edge = 0.08;
      drift = 0.05;
      break;
    case 'mammatus':
      dist = 1400;
      baseY = 580;
      sizeX = 1680;
      sizeY = 480;
      sizeZ = 1450;
      edge = 0.16;
      drift = 0.25;
      break;
    case 'kelvin-helmholtz':
      dist = 1500;
      baseY = 640;
      sizeX = 1550;
      sizeY = 390;
      sizeZ = 720;
      edge = 0.1;
      drift = 0.38;
      break;
  }

  return {
    volume,
    position: {
      x: originX + Math.sin(rad) * dist,
      y: baseY * (0.85 + scale * 0.15),
      z: originZ - Math.cos(rad) * dist,
    },
    size: {
      x: sizeX * scale,
      y: sizeY * scale,
      z: sizeZ * scale,
    },
    bearing: bearingDeg,
    density,
    drift,
    edge,
  };
}

export interface AllWeatherAtmosphereSnapshot {
  sunDir: { x: number; y: number; z: number };
  moonDir: { x: number; y: number; z: number };
  tint: { r: number; g: number; b: number };
  horizon: { r: number; g: number; b: number };
  sunlight: number;
  ambient: number;
  daylight: number;
  moonlight: number;
  sunset: number;
  night: number;
  wetness: number;
  snowCover: number;
  rain: number;
  snow: number;
  storm: number;
  clouds: number;
  charge: number;
}

export interface WeatherShelterDisc {
  x: number;
  z: number;
  radius: number;
  /** World Y height of the canopy/roof underside or umbrella top blocking precipitation. */
  roofY: number;
  /** Optional minimum world Y (below this height the volume is not overhead). */
  minY?: number;
}

export interface AllWeatherUpdateResult {
  lightningFlash: number;
  volumetricSkyActive: boolean;
  skyReady: boolean;
  skySupported: boolean;
  stormFrontRunning: boolean;
  stormFrontProgress: number;
  cameraShelter: number;
  weatherSoundActive: boolean;
  shadowUniforms: CloudShadowUniforms | null;
  atmosphere: AllWeatherAtmosphereSnapshot;
}

export interface AllWeatherEngine {
  readonly group: THREE.Group;
  readonly supportsVolumetricSky: boolean;
  /** Populate static world canopy & overhanging roof shelter discs once on world load. */
  setStaticShelters: (discs: readonly WeatherShelterDisc[]) => void;
  /** Refresh dynamic shelter discs (active character umbrella + placed overhanging props). */
  setDynamicShelters: (discs: readonly WeatherShelterDisc[], count?: number) => void;
  /** Refresh live bone-tracked character rain colliders (head, shoulders, torso, arms, umbrella). */
  setCharacterRainActors: (actors: readonly CharacterRainActorInput[], count: number) => void;
  update: (params: {
    dt: number;
    elapsedSec: number;
    camera: THREE.Camera;
    config: UnifiedWeatherConfig;
    heroWorldPos?: [number, number, number] | null;
    heroHeightMeters?: number;
    sunLight?: THREE.DirectionalLight | null;
    isInteractiveMotion?: boolean;
    isOfflineRender?: boolean;
    lookCloudDensity?: number;
    lookStormActive?: boolean;
    lookStormIntensity?: number;
  }) => AllWeatherUpdateResult;
  dispose: () => void;
}

/**
 * Full hybrid WebGPU Weather Engine powered by official AllWeatherJS v0.3.0:
 * - Unified `createWeather()` physics core (solar geometry, sky tint/horizon, moisture, lightning charge)
 * - Volumetric raymarched 3D Sky & 3-layer clouds (`createWeatherSky({ staged: true, atmosphere: true })`)
 * - On-demand 3D sculpted hero cloud volumes (`prepareCloudForm` + `prepareCloudForms`)
 * - Passing `createStormFront()`, windborne `createSquall()` (petals/leaves/spray),
 *   `createPrecipitation()`, `createLightning()`, `createMistBanks()`, and `createTornado()`
 * - Plus StoryMaker's Pixar 6-point stylized crystal snowflakes and bouncing hail/sleet pellets!
 */
export function createAllWeatherEngine(params: {
  scene: THREE.Scene;
  renderer: THREE.WebGLRenderer | unknown;
  groundAt: (x: number, z: number) => number;
  originXZ?: [number, number];
}): AllWeatherEngine {
  const { scene, renderer, groundAt } = params;
  const originX = params.originXZ?.[0] ?? 0;
  const originZ = params.originXZ?.[1] ?? 0;
  const skySupported = supportsAllWeatherVolumetricSky(renderer);

  const group = new THREE.Group();
  group.name = 'UnifiedAllWeatherJSEngine';

  let disposed = false;

  // 0. Fast O(1) Spatial Hash Rain/Snow Shelter Engine (Tree Canopies, Roofs & Character Umbrella)
  const SHELTER_CELL_SIZE = 10;
  let shelterActive = true;
  let staticShelterData = new Float32Array(0); // packed [x, z, radiusSq, roofY, minY]
  const staticShelterGrid = new Map<number, number[]>();
  const MAX_DYNAMIC_SHELTERS = 48;
  const dynamicShelterData = new Float32Array(MAX_DYNAMIC_SHELTERS * 5);
  let dynamicShelterCount = 0;

  const shelterCellKey = (cx: number, cz: number) => (cx + 2048) * 4096 + (cz + 2048);

  const setStaticShelters = (discs: readonly WeatherShelterDisc[]) => {
    staticShelterGrid.clear();
    const count = discs.length;
    if (count === 0) {
      staticShelterData = new Float32Array(0);
      return;
    }
    const packed = new Float32Array(count * 5);
    for (let i = 0; i < count; i++) {
      const d = discs[i];
      const r = Math.max(0.25, d.radius);
      const base = i * 5;
      packed[base] = d.x;
      packed[base + 1] = d.z;
      packed[base + 2] = r * r;
      packed[base + 3] = d.roofY;
      packed[base + 4] = d.minY ?? -1e6;

      const minCx = Math.floor((d.x - r) / SHELTER_CELL_SIZE);
      const maxCx = Math.floor((d.x + r) / SHELTER_CELL_SIZE);
      const minCz = Math.floor((d.z - r) / SHELTER_CELL_SIZE);
      const maxCz = Math.floor((d.z + r) / SHELTER_CELL_SIZE);
      for (let cx = minCx; cx <= maxCx; cx++) {
        for (let cz = minCz; cz <= maxCz; cz++) {
          const key = shelterCellKey(cx, cz);
          let bucket = staticShelterGrid.get(key);
          if (!bucket) {
            bucket = [];
            staticShelterGrid.set(key, bucket);
          }
          bucket.push(base);
        }
      }
    }
    staticShelterData = packed;
  };

  const setDynamicShelters = (discs: readonly WeatherShelterDisc[], count?: number) => {
    const n = Math.min(MAX_DYNAMIC_SHELTERS, count ?? discs.length);
    dynamicShelterCount = n;
    for (let i = 0; i < n; i++) {
      const d = discs[i];
      const r = Math.max(0.25, d.radius);
      const base = i * 5;
      dynamicShelterData[base] = d.x;
      dynamicShelterData[base + 1] = d.z;
      dynamicShelterData[base + 2] = r * r;
      dynamicShelterData[base + 3] = d.roofY;
      dynamicShelterData[base + 4] = d.minY ?? -1e6;
    }
  };

  const queryRoofAt = (x: number, z: number): number | null => {
    if (!shelterActive) return null;
    let bestRoofY = -Infinity;

    // Check dynamic shelters (character umbrella + overhanging props)
    for (let i = 0; i < dynamicShelterCount; i++) {
      const base = i * 5;
      const dx = x - dynamicShelterData[base];
      const dz = z - dynamicShelterData[base + 1];
      if (dx * dx + dz * dz <= dynamicShelterData[base + 2]) {
        const ry = dynamicShelterData[base + 3];
        if (ry > bestRoofY) bestRoofY = ry;
      }
    }

    // Check static world tree canopies & structures in O(1) via spatial cell
    if (staticShelterGrid.size > 0) {
      const cx = Math.floor(x / SHELTER_CELL_SIZE);
      const cz = Math.floor(z / SHELTER_CELL_SIZE);
      const bucket = staticShelterGrid.get(shelterCellKey(cx, cz));
      if (bucket) {
        for (let i = 0; i < bucket.length; i++) {
          const base = bucket[i];
          const dx = x - staticShelterData[base];
          const dz = z - staticShelterData[base + 1];
          if (dx * dx + dz * dz <= staticShelterData[base + 2]) {
            const ry = staticShelterData[base + 3];
            if (ry > bestRoofY) bestRoofY = ry;
          }
        }
      }
    }

    return bestRoofY > -1e5 ? bestRoofY : null;
  };

  // Static-only roof lookup (tree canopies & fixed structures, excluding character umbrellas)
  const queryStaticRoofAt = (x: number, z: number): number | null => {
    if (!shelterActive || staticShelterGrid.size === 0) return null;
    let bestRoofY = -Infinity;
    const cx = Math.floor(x / SHELTER_CELL_SIZE);
    const cz = Math.floor(z / SHELTER_CELL_SIZE);
    const bucket = staticShelterGrid.get(shelterCellKey(cx, cz));
    if (bucket) {
      for (let i = 0; i < bucket.length; i++) {
        const base = bucket[i];
        const dx = x - staticShelterData[base];
        const dz = z - staticShelterData[base + 1];
        if (dx * dx + dz * dz <= staticShelterData[base + 2]) {
          const ry = staticShelterData[base + 3];
          if (ry > bestRoofY) bestRoofY = ry;
        }
      }
    }
    return bestRoofY > -1e5 ? bestRoofY : null;
  };

  // Bone-tracked Character Rain Impacts, Micro-Splashes, Glistening Drips & Subtle Wet-Coat Sheen
  const charRain = createCharacterRainImpactSystem();
  group.add(charRain.group);

  // Spatial AudioWorklet Weather Sound state (lazy-initialized on user gesture)
  let weatherSound: WeatherSound | null = null;
  let weatherSoundPlaying = false;
  let weatherSoundPlayPending = false;
  let weatherSoundFailed = false;
  let lastWeatherSoundVol = -1;
  let smoothedCameraShelter = 0;
  let lastIsOfflineFrame = false;
  const lastCamPos = new THREE.Vector3();
  const lastCamRight = new THREE.Vector3(1, 0, 0);

  // 1. Unified AllWeatherJS Simulation Controller
  let weatherSeason: WeatherSeasonId = 'summer';
  let weatherCtrl: WeatherController = createWeather({
    preset: { clouds: 0.36, speed: 3.0, rain: 0, fog: 0, snow: 0, storm: 0 },
    hour: 14.5,
    day: SEASON_DAY_OF_YEAR.summer,
    latitude: 44,
    north: 12,
    season: SEASON_TO_INDEX.summer,
    direction: 35,
    seed: 2027,
    timeScale: 0,
    forecastEvery: 0,
    transition: 0.55,
    flashes: true,
    rainbow: 0,
    onLightning: (flash) => {
      if (weatherSound && weatherSoundPlaying && !lastIsOfflineFrame) {
        weatherSound.lightning(
          { x: flash.x, y: flash.y, z: flash.z, strength: flash.strength },
          lastCamPos,
          lastCamRight
        );
      }
    },
    cloudscape: {
      spacing: 460,
      verticalScale: 1.25,
      development: 0.48,
      streets: 0.28,
      shelf: 0,
      cirrus: 0.22,
      ripples: 0.14,
      stratus: 0,
      green: 0,
      bearing: 35,
    },
  });

  let lastAppliedControlKey = '';
  let lastAppliedHour = 14.5;
  let lastAppliedDir = 35;
  let lastCloudscapeKey = '';
  let lastStormFrontNonce = 0;
  let lastStormFrontActive = false;
  let activeStormFront: StormFront | null = null;
  let stormFrontElapsed = 0;

  // 2. Volumetric 3D Sky (lazy async WebGPU init, zero-crash fallback on WebGL2)
  let weatherSky: WeatherSky | null = null;
  let skyInitInFlight = false;
  let skyInitFailed = false;
  let skyCameraBound: THREE.PerspectiveCamera | null = null;
  let skyConfigKey = '';
  let skyGenToken = 0;

  // 3D Hero Cloud Form state
  let lastHeroFormKey = '';
  let heroFormLoadingKind: CloudFormKind | null = null;
  let heroFormGenToken = 0;

  const ensureVolumetricSky = (
    camera: THREE.PerspectiveCamera,
    config: UnifiedWeatherConfig,
    quality: WeatherQuality
  ) => {
    if (!skySupported || skyInitFailed || disposed) return;
    const turb = Math.round(THREE.MathUtils.clamp(config.skyTurbidity ?? 2.6, 1, 10) * 2) / 2;
    const formLighting = config.heroCloudLighting === 'neural' ? 'neural' : 'analytic';
    const settlePasses = Math.round(THREE.MathUtils.clamp(config.cloudCinemaSettlePasses ?? 12, 0, 32));
    const nextKey = `${turb.toFixed(1)}_${formLighting}_s${settlePasses}`;

    if (weatherSky && skyConfigKey === nextKey) return;
    if (skyInitInFlight && skyConfigKey === nextKey) return;

    skyConfigKey = nextKey;
    skyInitInFlight = true;
    const token = ++skyGenToken;

    void getCachedSkyFields(turb)
      .then((fields) => {
        if (disposed || token !== skyGenToken) return null;
        return createWeatherSky({
          scene,
          renderer: renderer as THREE.WebGLRenderer,
          camera,
          quality,
          fields,
          atmosphere: true,
          staged: true,
          turbidity: turb,
          groundAlbedo: 0.22,
          cloudFormLighting: formLighting,
          settle: settlePasses,
        });
      })
      .then((sky) => {
        if (!sky) return;
        if (disposed || token !== skyGenToken) {
          sky.dispose();
          return;
        }
        if (weatherSky) {
          weatherSky.dispose();
        }
        weatherSky = sky;
        skyCameraBound = camera;
        lastHeroFormKey = ''; // trigger hero cloud form sync onto new sky
      })
      .catch((err) => {
        if (token === skyGenToken) {
          skyInitFailed = true;
          console.warn('[AllWeatherEngine] Volumetric sky unavailable, falling back to procedural skydome:', err);
        }
      })
      .finally(() => {
        if (token === skyGenToken) {
          skyInitInFlight = false;
        }
      });
  };

  // 3. Official AllWeatherJS Camera-Relative Precipitation (with canopy/roof/umbrella shelter + character impact receiver!)
  const precip = createPrecipitation({
    scene: group,
    quality: 'medium',
    seed: 2027,
    groundAt,
    roofAt: queryRoofAt,
    receiver: charRain.receiver,
    dropDiameters: [0.0012, 0.0044],
    exposure: 0.016,
  });

  // 4. Official AllWeatherJS Forked Lightning
  const lightning = createLightning({
    scene: group,
    seed: 2027,
    groundAt,
  });
  let manualStrikeId = 9000;
  let manualStrike: {
    id: number;
    age: number;
    duration: number;
    x: number;
    z: number;
    cloudY: number;
  } | null = null;
  let lastManualStrikeNonce = 0;

  // 5. Official AllWeatherJS Depth-Tested Valley Mist Banks
  const mist = createMistBanks({
    scene: group,
    groundAt,
    origin: { x: originX, z: originZ },
    radius: 76,
    count: 110,
    seed: 42,
  });

  // 6. Official AllWeatherJS Squall (autumn leaves, spring petals, storm spray)
  let squallCtrl: SquallController | null = null;
  let squallLoading = false;
  let squallFailed = false;
  const ensureSquall = () => {
    if (squallCtrl || squallLoading || squallFailed || !skySupported || disposed) return;
    squallLoading = true;
    void createSquall(renderer as THREE.WebGLRenderer)
      .then((ctrl) => {
        if (disposed) {
          ctrl.dispose();
          return;
        }
        ctrl.attach(group);
        squallCtrl = ctrl;
      })
      .catch(() => {
        squallFailed = true;
      })
      .finally(() => {
        squallLoading = false;
      });
  };

  // 7. Official AllWeatherJS Tornado (lazy-loaded on first enable)
  let tornadoCtrl: Awaited<ReturnType<typeof createTornado>> | null = null;
  let tornadoLoading = false;
  let tornadoClock = 0;
  let lastTornadoKey = '';

  const ensureTornado = (cfg: UnifiedWeatherConfig, focusX: number, focusZ: number) => {
    if (!skySupported || disposed) return;
    const key = `${Math.round(cfg.tornadoWindMs)}_${Math.round(cfg.tornadoRadius)}_${Math.round(cfg.tornadoDistance)}_${Math.round(cfg.tornadoAngleDeg)}`;
    if (tornadoCtrl && key === lastTornadoKey) return;
    if (tornadoLoading) return;
    tornadoLoading = true;
    lastTornadoKey = key;
    const rad = THREE.MathUtils.degToRad(cfg.tornadoAngleDeg);
    const tx = focusX + Math.sin(rad) * cfg.tornadoDistance;
    const tz = focusZ - Math.cos(rad) * cfg.tornadoDistance;
    void getCachedSkyFields(cfg.skyTurbidity ?? 2.6)
      .then((fields) =>
        createTornado({
          scene: group,
          renderer: renderer as THREE.WebGLRenderer,
          fields,
          groundAt,
          seed: 7,
          cloudBase: 140,
          debris: 320,
          path: [
            { time: 0, x: tx - 14, z: tz },
            { time: 20, x: tx + 14, z: tz + 8 },
          ],
          life: [
            { time: 0, wind: cfg.tornadoWindMs, radius: cfg.tornadoRadius, moisture: 1 },
            { time: 20, wind: cfg.tornadoWindMs, radius: cfg.tornadoRadius, moisture: 1 },
          ],
        })
      )
      .then((ctrl) => {
        if (disposed) {
          ctrl.dispose();
          return;
        }
        if (tornadoCtrl) tornadoCtrl.dispose();
        tornadoCtrl = ctrl;
      })
      .catch(() => {
        // Gracefully ignore if WebGPU tornado shader is unavailable
      })
      .finally(() => {
        tornadoLoading = false;
      });
  };

  // 8. Stylized Pixar Snowflakes (6-point crystal sprites with size/weight/variation)
  const FLAKE_COUNT = 520;
  const flakeTex = createStylizedFlakeTexture();
  const flakeGeom = new THREE.PlaneGeometry(0.12, 0.12);
  const flakeMat = new THREE.MeshBasicMaterial({
    map: flakeTex,
    transparent: true,
    opacity: 0.92,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const flakeMesh = new THREE.InstancedMesh(flakeGeom, flakeMat, FLAKE_COUNT);
  flakeMesh.name = 'PixarStylizedSnowflakes';
  flakeMesh.frustumCulled = false;
  flakeMesh.visible = false;
  group.add(flakeMesh);
  const flakePos = new Float32Array(FLAKE_COUNT * 3);
  const flakeRnd = new Float32Array(FLAKE_COUNT * 3);
  for (let i = 0; i < FLAKE_COUNT; i++) {
    flakePos[i * 3] = (Math.random() - 0.5) * 26;
    flakePos[i * 3 + 1] = Math.random() * 14;
    flakePos[i * 3 + 2] = (Math.random() - 0.5) * 26;
    flakeRnd[i * 3] = Math.random();
    flakeRnd[i * 3 + 1] = Math.random();
    flakeRnd[i * 3 + 2] = Math.random() * Math.PI * 2;
  }

  // 9. Bouncing Hail / Sleet Pellets
  const HAIL_COUNT = 260;
  const hailGeom = new THREE.IcosahedronGeometry(0.032, 0);
  const hailMat = new THREE.MeshStandardMaterial({
    color: '#E8F4FF',
    roughness: 0.18,
    metalness: 0.05,
  });
  const hailMesh = new THREE.InstancedMesh(hailGeom, hailMat, HAIL_COUNT);
  hailMesh.name = 'AllWeatherHailSleet';
  hailMesh.frustumCulled = false;
  hailMesh.visible = false;
  group.add(hailMesh);
  const hailPos = new Float32Array(HAIL_COUNT * 3);
  const hailVel = new Float32Array(HAIL_COUNT * 3);
  const hailSizeRnd = new Float32Array(HAIL_COUNT);
  for (let i = 0; i < HAIL_COUNT; i++) {
    hailPos[i * 3] = (Math.random() - 0.5) * 22;
    hailPos[i * 3 + 1] = 2 + Math.random() * 14;
    hailPos[i * 3 + 2] = (Math.random() - 0.5) * 22;
    hailVel[i * 3 + 1] = -9 - Math.random() * 4;
    hailSizeRnd[i] = Math.random();
  }

  const dummy = new THREE.Object3D();
  const camPos = new THREE.Vector3();

  const syncHeroCloudForm = (
    sky: WeatherSky,
    config: UnifiedWeatherConfig,
    state: WeatherState
  ) => {
    const kind: HeroCloudFormId = config.heroCloudForm ?? 'none';
    const bearing = Math.round((config.heroCloudBearingDeg ?? 18) / 2) * 2;
    const density = Math.round((config.heroCloudDensity ?? 1.25) * 20) / 20;
    const scale = Math.round((config.heroCloudScale ?? 1.0) * 20) / 20;
    const key = `${kind}|${bearing}|${density}|${scale}`;
    if (key === lastHeroFormKey) return;

    if (kind === 'none') {
      lastHeroFormKey = key;
      heroFormGenToken++;
      sky.setCloudForms([]);
      return;
    }

    const cached = resolvedCloudFormVolumes.get(kind);
    const lightDir = state.night > 0.55 ? state.moon : state.sun;
    const normLight = {
      x: lightDir.x || 0.3,
      y: Math.max(0.08, lightDir.y || 0.6),
      z: lightDir.z || -0.4,
    };

    if (cached) {
      lastHeroFormKey = key;
      const token = ++heroFormGenToken;
      const placement = buildHeroCloudFormPlacement(kind, cached, config, originX, originZ);
      void sky.prepareCloudForms([placement], normLight).catch(() => {
        if (token === heroFormGenToken) {
          sky.setCloudForms([placement]);
        }
      });
      return;
    }

    if (heroFormLoadingKind === kind) return;
    heroFormLoadingKind = kind;
    const token = ++heroFormGenToken;
    void getCachedCloudFormVolume(kind)
      .then((vol) => {
        if (disposed || !weatherSky || weatherSky !== sky || token !== heroFormGenToken) return;
        lastHeroFormKey = key;
        const placement = buildHeroCloudFormPlacement(kind, vol, config, originX, originZ);
        return sky.prepareCloudForms([placement], normLight);
      })
      .catch(() => {})
      .finally(() => {
        if (heroFormLoadingKind === kind) heroFormLoadingKind = null;
      });
  };

  return {
    group,
    supportsVolumetricSky: skySupported,
    setStaticShelters,
    setDynamicShelters,
    setCharacterRainActors: charRain.setActors,
    update({
      dt: rawDt,
      elapsedSec,
      camera,
      config,
      heroWorldPos,
      isInteractiveMotion = false,
      isOfflineRender = false,
      lookCloudDensity,
      lookStormActive = false,
      lookStormIntensity = 0,
    }) {
      const dt = THREE.MathUtils.clamp(rawDt, 0.001, 0.08);
      shelterActive = config.rainShelterEnabled !== false;
      lastIsOfflineFrame = isOfflineRender;
      camera.getWorldPosition(camPos);
      lastCamPos.copy(camPos);
      lastCamRight.setFromMatrixColumn(camera.matrixWorld, 0).normalize();

      // Keep season & day-of-year aligned smoothly
      if (config.season !== weatherSeason) {
        weatherSeason = config.season;
        weatherCtrl.state.season = SEASON_TO_INDEX[config.season];
        weatherCtrl.state.day = SEASON_DAY_OF_YEAR[config.season];
      }

      // Sync solar clock; invalidate temporal cloud history on abrupt hour jumps
      const targetHour = THREE.MathUtils.clamp(config.timeOfDay, 0, 23.99);
      if (Math.abs(targetHour - lastAppliedHour) > 0.005) {
        const bigJump = Math.abs(targetHour - lastAppliedHour) > 0.25;
        weatherCtrl.setHour(targetHour);
        lastAppliedHour = targetHour;
        if (bigJump && weatherSky) {
          weatherSky.invalidateHistory();
        }
      }

      // Sync wind direction
      if (Math.abs(config.windDirectionDeg - lastAppliedDir) > 0.5) {
        weatherCtrl.setDirection(config.windDirectionDeg);
        lastAppliedDir = config.windDirectionDeg;
      }

      // Passing Storm Front lifecycle
      const wantsFront = Boolean(config.stormFrontActive);
      const frontNonce = config.stormFrontNonce ?? 0;
      if (wantsFront && (!lastStormFrontActive || frontNonce !== lastStormFrontNonce)) {
        const dur = THREE.MathUtils.clamp(config.stormFrontDurationSec ?? 65, 25, 240);
        const front = createStormFront({
          duration: dur,
          direction: config.windDirectionDeg,
          origin: { x: originX, z: originZ },
          seed: 2027 + frontNonce * 31,
        });
        activeStormFront = front;
        stormFrontElapsed = 0;
        weatherCtrl.setStormFront(front);
        lastStormFrontActive = true;
        lastStormFrontNonce = frontNonce;
      } else if (!wantsFront && lastStormFrontActive) {
        activeStormFront = null;
        stormFrontElapsed = 0;
        weatherCtrl.setStormFront(null);
        lastStormFrontActive = false;
      }

      // Compute unified weather targets (do NOT call weather.set while stormFront is active or it cancels it!)
      const activeRain = config.rainEnabled ? THREE.MathUtils.clamp(config.rainIntensity, 0, 1) : 0;
      const activeSnow = config.snowEnabled ? THREE.MathUtils.clamp(config.snowIntensity, 0, 1) : 0;
      const derivedStorm = Math.max(
        lookStormActive ? Math.max(0.55, lookStormIntensity) : 0,
        config.tornadoEnabled ? 0.96 : 0,
        config.lightningEnabled ? 0.45 + config.lightningFrequency * 0.52 : 0,
        activeRain > 0.65 ? (activeRain - 0.5) * 1.4 : 0
      );
      const cloudCoverBase =
        typeof config.cloudCoverage === 'number'
          ? config.cloudCoverage
          : typeof lookCloudDensity === 'number'
          ? lookCloudDensity
          : 0.42;
      const targetClouds = THREE.MathUtils.clamp(
        Math.max(cloudCoverBase, derivedStorm > 0.35 ? 0.72 + derivedStorm * 0.24 : 0),
        0,
        1
      );
      const gustWave =
        1 +
        config.windGustiness *
          0.42 *
          (Math.sin(elapsedSec * 0.85) * 0.6 + Math.sin(elapsedSec * 2.1) * 0.4);
      const targetSpeedMs = THREE.MathUtils.clamp(config.windStrength * 14.5 * gustWave, 0.4, 24);
      const targetFog = THREE.MathUtils.clamp(config.fogDensity, 0, 1);

      if (!weatherCtrl.stormFront) {
        activeStormFront = null;
        const controlKey = `${targetClouds.toFixed(2)}|${Math.round(targetSpeedMs * 2)}|${activeRain.toFixed(2)}|${targetFog.toFixed(2)}|${activeSnow.toFixed(2)}|${derivedStorm.toFixed(2)}`;
        if (controlKey !== lastAppliedControlKey) {
          lastAppliedControlKey = controlKey;
          weatherCtrl.set({
            clouds: targetClouds,
            speed: targetSpeedMs,
            rain: activeRain,
            fog: targetFog,
            snow: activeSnow,
            storm: THREE.MathUtils.clamp(derivedStorm, 0, 1),
          });
        }
      } else {
        stormFrontElapsed += dt;
      }

      // Sync rainbow & 3-layer cloudscape directly onto state (instant, preserves flow continuity!)
      const state = weatherCtrl.update(dt, { x: camPos.x, y: camPos.y, z: camPos.z });
      state.rainbow = THREE.MathUtils.clamp(config.rainbowIntensity ?? 0, 0, 1);

      const csBearingRad = THREE.MathUtils.degToRad(config.windDirectionDeg);
      const csSpacing = THREE.MathUtils.clamp(config.cloudSpacing ?? 460, 160, 1400);
      const csVScale = THREE.MathUtils.clamp(config.cloudVerticalScale ?? 1.25, 1, 3.5);
      const csDev = THREE.MathUtils.clamp(config.cloudDevelopment ?? 0.48, 0, 1);
      const csStreets = THREE.MathUtils.clamp(config.cloudStreets ?? 0.28, 0, 1);
      const csShelf = THREE.MathUtils.clamp(
        Math.max(config.cloudShelf ?? 0, derivedStorm > 0.55 ? (derivedStorm - 0.45) * 0.85 : 0),
        0,
        1
      );
      const csCirrus = THREE.MathUtils.clamp(config.cloudCirrus ?? 0.22, 0, 1);
      const csRipples = THREE.MathUtils.clamp(config.cloudRipples ?? 0.14, 0, 1);
      const csStratus = THREE.MathUtils.clamp(config.cloudStratus ?? 0, 0, 1);
      const csGreen = THREE.MathUtils.clamp(config.cloudGreenCast ?? 0, 0, 1);
      const csKey = `${Math.round(csSpacing)}|${csVScale.toFixed(2)}|${csDev.toFixed(2)}|${csStreets.toFixed(2)}|${csShelf.toFixed(2)}|${csCirrus.toFixed(2)}|${csRipples.toFixed(2)}|${csStratus.toFixed(2)}|${csGreen.toFixed(2)}|${Math.round(config.windDirectionDeg / 5)}`;
      if (csKey !== lastCloudscapeKey || !state.cloudscape) {
        lastCloudscapeKey = csKey;
        const prevOriginX = state.cloudscape?.originX ?? state.flow.x;
        const prevOriginZ = state.cloudscape?.originZ ?? state.flow.z;
        const nextCloudscape: Cloudscape = {
          spacing: csSpacing,
          verticalScale: csVScale,
          middleHeight: 920,
          cirrusHeight: 1650,
          development: csDev,
          streets: csStreets,
          shelf: csShelf,
          cirrus: csCirrus,
          ripples: csRipples,
          stratus: csStratus,
          green: csGreen,
          axisX: Math.sin(csBearingRad),
          axisZ: -Math.cos(csBearingRad),
          originX: prevOriginX,
          originZ: prevOriginZ,
          shower: null,
          opening: null,
        };
        state.cloudscape = nextCloudscape;
      }

      // Manual "Strike Lightning Now" button injects a real StrikeEnvelope so BOTH 3D clouds AND bolt illuminate!
      const triggerManual = config.lightningStrikeNonce !== lastManualStrikeNonce;
      if (triggerManual) {
        lastManualStrikeNonce = config.lightningStrikeNonce;
        manualStrikeId++;
        const ang = (Math.random() - 0.5) * 1.45;
        const dist = 36 + Math.random() * 58;
        const baseX = heroWorldPos ? heroWorldPos[0] : originX;
        const baseZ = heroWorldPos ? heroWorldPos[2] : originZ;
        manualStrike = {
          id: manualStrikeId,
          age: 0,
          duration: 0.72,
          x: baseX + Math.sin(ang) * dist,
          z: baseZ - Math.cos(ang) * dist,
          cloudY: 110 + Math.random() * 45,
        };
        if (weatherSound && weatherSoundPlaying && !isOfflineRender) {
          weatherSound.lightning(
            { x: manualStrike.x, y: manualStrike.cloudY, z: manualStrike.z, strength: 1.0 },
            camPos,
            lastCamRight
          );
        }
      }

      let lightningFlash = 0;
      if (manualStrike) {
        manualStrike.age += dt;
        const u = manualStrike.age / manualStrike.duration;
        const bolt =
          u < 0.08
            ? u / 0.08
            : u < 0.24
            ? 1 - (u - 0.08) / 0.2
            : u < 0.34
            ? 0.88
            : Math.max(0, 1 - (u - 0.34) / 0.66);
        const returnStroke = u > 0.05 && u < 0.38 ? Math.max(0, 1 - Math.abs(u - 0.16) / 0.16) : 0;
        const afterglow = Math.max(0, 1 - u);
        const charge = THREE.MathUtils.clamp(bolt * 0.92 + returnStroke * 0.45, 0, 1);
        const envelope: StrikeEnvelope = {
          id: manualStrike.id,
          age: manualStrike.age,
          leader: u < 0.12 ? u / 0.12 : 0,
          bolt,
          returnStroke,
          impact: returnStroke,
          afterglow,
          charge,
          source: {
            id: manualStrike.id,
            x: manualStrike.x,
            y: manualStrike.cloudY,
            z: manualStrike.z,
            strength: 1.0,
            spread: 1.45,
          },
          cloudX: manualStrike.x,
          cloudZ: manualStrike.z,
        };
        state.strike = envelope;
        state.charge = Math.max(state.charge, charge);
        lightningFlash = charge;
        if (manualStrike.age >= manualStrike.duration) {
          manualStrike = null;
        }
      } else if (!config.lightningEnabled && !weatherCtrl.stormFront) {
        state.strike = null;
        state.charge = 0;
      } else {
        lightningFlash = THREE.MathUtils.clamp(
          Math.max(state.charge, state.strike?.bolt ?? 0, state.strike?.returnStroke ?? 0),
          0,
          1
        );
      }

      // Resolve effective volumetric sky quality (keep animation buttery smooth!)
      const qualityMode = config.skyQuality ?? 'auto';
      const effectiveQuality: WeatherQuality = isOfflineRender
        ? 'high'
        : qualityMode === 'low' || qualityMode === 'medium' || qualityMode === 'high'
        ? qualityMode
        : isInteractiveMotion
        ? 'low'
        : 'medium';

      // Step Volumetric 3D Sky (only on native WebGPU + PerspectiveCamera + volumetric enabled + not custom painted layers)
      const wantsVolumetricSky =
        skySupported &&
        config.volumetricSkyEnabled !== false &&
        !config.customSkyLayersEnabled &&
        isPerspectiveSkyCamera(camera);

      let volumetricSkyActive = false;
      if (wantsVolumetricSky) {
        ensureVolumetricSky(camera, config, effectiveQuality);
        if (weatherSky) {
          if (skyCameraBound !== camera) {
            weatherSky.setCamera(camera);
            skyCameraBound = camera;
          }
          syncHeroCloudForm(weatherSky, config, state);
          weatherSky.sky.visible = true;
          weatherSky.update(state, effectiveQuality);

          // Multi-Pass Cloud Refinement for final Cinema Renders (grain-free R2 jittered accumulation!)
          if (isOfflineRender) {
            const settlePasses = Math.round(
              THREE.MathUtils.clamp(config.cloudCinemaSettlePasses ?? 12, 0, 32)
            );
            if (settlePasses > 0) {
              const maxSteps = Math.min(96, settlePasses * 6);
              for (let step = 0; step < maxSteps; step++) {
                const st = weatherSky.stats();
                const needSettle = (st?.history?.settling ?? 0) > 0;
                const needFormLight = (st?.formLighting?.pending ?? 0) > 0;
                if (!needSettle && !needFormLight) break;
                weatherSky.update(state, 'high');
              }
            }
          }
          volumetricSkyActive = true;
        }
      } else if (weatherSky) {
        weatherSky.sky.visible = false;
      }

      // Step Official AllWeatherJS Precipitation (rain streaks, splashes, puddle rings, fine snow)
      const activeSnowPowder = config.snowEnabled
        ? activeSnow * (1 - config.snowFlakeStyle * 0.45)
        : 0;
      const precipState: WeatherState = {
        ...state,
        rain: weatherCtrl.stormFront ? Math.max(activeRain, state.rain) : activeRain,
        snow: activeSnowPowder,
      };
      precip.update(camera, precipState, dt);

      // Step Bone-Tracked Character Rain Impacts, Micro-Splashes, Glistening Drips & Damp Sheen
      charRain.update({
        dt,
        camera,
        enabled: Boolean(config.rainCharacterDrips),
        intensity: THREE.MathUtils.clamp(config.rainCharacterIntensity ?? 0.65, 0, 1),
        effectiveRain: precipState.rain,
        windX: state.windX,
        windZ: state.windZ,
        tint: state.tint,
        daylight: state.daylight,
        moonlight: state.moonlight,
        lightningFlash,
        groundAt,
        roofAt: queryStaticRoofAt,
      });

      // Compute 5-point camera/listener canopy shelter factor (0 = open sky, 1 = deep under canopy/roof)
      let targetCameraShelter = 0;
      if (shelterActive) {
        const sampleR = 1.15;
        let hits = 0;
        const r0 = queryRoofAt(camPos.x, camPos.z);
        if (r0 !== null && r0 > camPos.y - 0.35) hits += 2;
        const r1 = queryRoofAt(camPos.x + sampleR, camPos.z);
        if (r1 !== null && r1 > camPos.y - 0.35) hits += 1;
        const r2 = queryRoofAt(camPos.x - sampleR, camPos.z);
        if (r2 !== null && r2 > camPos.y - 0.35) hits += 1;
        const r3 = queryRoofAt(camPos.x, camPos.z + sampleR);
        if (r3 !== null && r3 > camPos.y - 0.35) hits += 1;
        const r4 = queryRoofAt(camPos.x, camPos.z - sampleR);
        if (r4 !== null && r4 > camPos.y - 0.35) hits += 1;
        targetCameraShelter = hits / 6;
      }
      smoothedCameraShelter = THREE.MathUtils.lerp(
        smoothedCameraShelter,
        targetCameraShelter,
        Math.min(1, dt * 5.5)
      );

      // Step Procedural Spatial Weather Sound (AllWeatherJS AudioWorklet)
      const wantsSound =
        Boolean(config.weatherSoundEnabled) &&
        !isOfflineRender &&
        !disposed &&
        !weatherSoundFailed &&
        isWeatherAudioSupported();
      const targetSoundVol = THREE.MathUtils.clamp(config.weatherSoundVolume ?? 0.65, 0, 1);

      if (wantsSound) {
        const audioCtx = getSharedWeatherAudioContext();
        if (audioCtx && audioCtx.state === 'running') {
          if (!weatherSound) {
            try {
              weatherSound = createWeatherSound(audioCtx, {
                seed: 2027,
                volume: targetSoundVol,
              });
              lastWeatherSoundVol = targetSoundVol;
            } catch (err) {
              weatherSoundFailed = true;
              console.warn('[AllWeatherEngine] Procedural weather sound unavailable:', err);
            }
          }
          if (weatherSound) {
            const windSpeedSq = state.windX * state.windX + state.windZ * state.windZ;
            const windPan =
              windSpeedSq > 0.04
                ? THREE.MathUtils.clamp(
                    (state.windX * lastCamRight.x + state.windZ * lastCamRight.z) /
                      Math.sqrt(windSpeedSq),
                    -1,
                    1
                  )
                : 0;
            const audioPatch = {
              rain: THREE.MathUtils.clamp(
                Math.max(
                  precipState.rain,
                  config.hailEnabled ? config.hailIntensity * 0.45 : 0
                ),
                0,
                1
              ),
              wind: THREE.MathUtils.clamp(state.wind, 0, 1),
              storm: THREE.MathUtils.clamp(state.storm, 0, 1),
              snow: config.snowEnabled ? THREE.MathUtils.clamp(config.snowIntensity, 0, 1) : 0,
              shelter: smoothedCameraShelter,
              drips: smoothedCameraShelter > 0.14 ? null : 0,
              gutter: smoothedCameraShelter > 0.35 ? null : 0,
              season: config.season,
              windPan,
              gust: THREE.MathUtils.clamp(
                config.windGustiness * (0.5 + 0.5 * Math.sin(elapsedSec * 1.15)),
                0,
                1
              ),
            };
            if (Math.abs(targetSoundVol - lastWeatherSoundVol) > 0.005) {
              weatherSound.setVolume(targetSoundVol);
              lastWeatherSoundVol = targetSoundVol;
            }
            if (!weatherSoundPlaying && !weatherSoundPlayPending) {
              weatherSoundPlayPending = true;
              void weatherSound
                .play(audioPatch)
                .then(() => {
                  if (!disposed) {
                    weatherSoundPlaying = true;
                  }
                })
                .catch((err) => {
                  weatherSoundFailed = true;
                  console.warn('[AllWeatherEngine] AudioWorklet weather sound failed to start:', err);
                })
                .finally(() => {
                  weatherSoundPlayPending = false;
                });
            } else if (weatherSoundPlaying) {
              weatherSound.update(audioPatch);
            }
          }
        }
      } else if (weatherSound && weatherSoundPlaying) {
        weatherSound.stop();
        weatherSoundPlaying = false;
      }

      // Step Official AllWeatherJS Squall (autumn leaves, spring petals, storm spray)
      const wantsSquall =
        skySupported &&
        (Boolean(config.squallEnabled) ||
          Boolean(weatherCtrl.stormFront) ||
          derivedStorm > 0.55);
      if (wantsSquall) {
        ensureSquall();
        if (squallCtrl) {
          squallCtrl.advect(state, dt);
          const groundHere = groundAt(camPos.x, camPos.z);
          squallCtrl.update(
            camera,
            {
              ...state,
              wind: Math.max(state.wind, config.squallEnabled ? 0.85 : state.wind),
            },
            config.season,
            effectiveQuality,
            {
              groundY: Number.isFinite(groundHere) ? groundHere : 0,
            }
          );
        }
      } else if (squallCtrl) {
        // Turn off cleanly by passing zero wind/precip
        squallCtrl.update(
          camera,
          { ...state, rain: 0, snow: 0, wind: 0, passage: null },
          'summer',
          'low'
        );
      }

      // Step Official AllWeatherJS Forked Lightning (100% synced to state.strike!)
      if (state.strike) {
        lightning.update(camera, state);
      } else {
        lightning.update(camera, { ...state, strike: null });
      }

      // Step Official AllWeatherJS Valley Mist Banks
      mist.update(camera, state, THREE.MathUtils.clamp(config.mistBanks * 0.42, 0, 1));

      // Step Stylized Pixar 6-Point Crystal Snowflakes
      const showStylizedFlakes =
        config.snowEnabled && config.snowIntensity > 0.02 && config.snowFlakeStyle > 0.05;
      flakeMesh.visible = showStylizedFlakes;
      if (showStylizedFlakes) {
        const activeCount = Math.max(
          20,
          Math.floor(FLAKE_COUNT * config.snowIntensity * (0.35 + config.snowFlakeStyle * 0.65))
        );
        flakeMesh.count = activeCount;
        const baseFall = THREE.MathUtils.lerp(0.65, 3.4, config.snowFlakeWeight);
        const baseSize = THREE.MathUtils.lerp(0.35, 1.85, config.snowFlakeSize);
        for (let i = 0; i < activeCount; i++) {
          const rSize = flakeRnd[i * 3];
          const rWeight = flakeRnd[i * 3 + 1];
          const ph = flakeRnd[i * 3 + 2];
          const sz = baseSize * THREE.MathUtils.lerp(1, 0.45 + rSize * 1.35, config.snowVariation);
          const fall =
            baseFall * THREE.MathUtils.lerp(1, 0.55 + rWeight * 1.05, config.snowVariation);
          const flutter = (1 - config.snowFlakeWeight * 0.65) * 0.9;

          let fx =
            flakePos[i * 3] + (state.windX * 0.42 + Math.sin(elapsedSec * 1.8 + ph) * flutter) * dt;
          let fy = flakePos[i * 3 + 1] - fall * dt;
          let fz =
            flakePos[i * 3 + 2] +
            (state.windZ * 0.42 + Math.cos(elapsedSec * 1.5 + ph) * flutter) * dt;

          if (fx - camPos.x > 13) fx -= 26;
          if (fx - camPos.x < -13) fx += 26;
          if (fz - camPos.z > 13) fz -= 26;
          if (fz - camPos.z < -13) fz += 26;
          const gy = groundAt(fx, fz);
          const roofY = queryRoofAt(fx, fz);
          const blockedByRoof = roofY !== null && roofY > gy + 0.4 && fy <= roofY;
          if (fy < gy - 0.1 || fy > camPos.y + 13 || blockedByRoof) {
            fx = camPos.x + (Math.random() - 0.5) * 26;
            fz = camPos.z + (Math.random() - 0.5) * 26;
            fy = camPos.y + 5 + Math.random() * 7;
          }
          flakePos[i * 3] = fx;
          flakePos[i * 3 + 1] = fy;
          flakePos[i * 3 + 2] = fz;

          dummy.position.set(fx, fy, fz);
          dummy.quaternion.copy(camera.quaternion);
          dummy.rotateZ(elapsedSec * (0.6 + rSize) + ph);
          dummy.scale.setScalar(sz);
          dummy.updateMatrix();
          flakeMesh.setMatrixAt(i, dummy.matrix);
        }
        flakeMesh.instanceMatrix.needsUpdate = true;
      }

      // Step Bouncing Hail / Sleet Pellets
      const showHail = config.hailEnabled && config.hailIntensity > 0.02;
      hailMesh.visible = showHail;
      if (showHail) {
        const activeHail = Math.max(16, Math.floor(HAIL_COUNT * config.hailIntensity));
        hailMesh.count = activeHail;
        const baseScale = THREE.MathUtils.lerp(0.35, 1.9, config.hailSize);
        const bounceCoef = THREE.MathUtils.lerp(0.18, 0.58, config.hailBounce);
        for (let i = 0; i < activeHail; i++) {
          let hx = hailPos[i * 3] + (state.windX * 0.45 + hailVel[i * 3]) * dt;
          let hy = hailPos[i * 3 + 1] + hailVel[i * 3 + 1] * dt;
          let hz = hailPos[i * 3 + 2] + (state.windZ * 0.45 + hailVel[i * 3 + 2]) * dt;
          hailVel[i * 3 + 1] -= 18 * dt;

          const gy = groundAt(hx, hz);
          const roofY = queryRoofAt(hx, hz);
          const floorY = roofY !== null && roofY > gy + 0.4 ? roofY : gy;
          if (hy <= floorY + 0.03) {
            if (Math.abs(hailVel[i * 3 + 1]) > 2.2) {
              hy = floorY + 0.04;
              hailVel[i * 3 + 1] = Math.abs(hailVel[i * 3 + 1]) * bounceCoef;
              hailVel[i * 3] = (Math.random() - 0.5) * 2.2;
              hailVel[i * 3 + 2] = (Math.random() - 0.5) * 2.2;
            } else {
              hx = camPos.x + (Math.random() - 0.5) * 20;
              hz = camPos.z + (Math.random() - 0.5) * 20;
              hy = camPos.y + 6 + Math.random() * 8;
              hailVel[i * 3] = 0;
              hailVel[i * 3 + 1] = -10 - Math.random() * 4;
              hailVel[i * 3 + 2] = 0;
            }
          }
          hailPos[i * 3] = hx;
          hailPos[i * 3 + 1] = hy;
          hailPos[i * 3 + 2] = hz;

          const sz =
            baseScale * THREE.MathUtils.lerp(1, 0.45 + hailSizeRnd[i] * 1.2, config.hailVariation);
          dummy.position.set(hx, hy, hz);
          dummy.rotation.set(elapsedSec * 5 + i, elapsedSec * 3, 0);
          dummy.scale.setScalar(sz);
          dummy.updateMatrix();
          hailMesh.setMatrixAt(i, dummy.matrix);
        }
        hailMesh.instanceMatrix.needsUpdate = true;
      }

      // Step Official AllWeatherJS Tornado
      if (config.tornadoEnabled) {
        const focusX = heroWorldPos ? heroWorldPos[0] : originX;
        const focusZ = heroWorldPos ? heroWorldPos[2] : originZ;
        ensureTornado(config, focusX, focusZ);
        if (tornadoCtrl) {
          tornadoClock = (tornadoClock + dt) % 20;
          tornadoCtrl.setTime(tornadoClock);
          tornadoCtrl.update(camera, state, { height: 900 });
        }
      } else if (tornadoCtrl) {
        tornadoCtrl.dispose();
        tornadoCtrl = null;
        lastTornadoKey = '';
      }

      const stormFrontRunning = Boolean(weatherCtrl.stormFront);
      const stormFrontProgress =
        activeStormFront && stormFrontRunning
          ? THREE.MathUtils.clamp(stormFrontElapsed / Math.max(1, activeStormFront.duration), 0, 1)
          : 0;

      return {
        lightningFlash,
        volumetricSkyActive,
        skyReady: Boolean(weatherSky),
        skySupported,
        stormFrontRunning,
        stormFrontProgress,
        cameraShelter: smoothedCameraShelter,
        weatherSoundActive: weatherSoundPlaying,
        shadowUniforms: volumetricSkyActive && weatherSky ? weatherSky.shadowUniforms : null,
        atmosphere: {
          sunDir: { x: state.sun.x, y: state.sun.y, z: state.sun.z },
          moonDir: { x: state.moon.x, y: state.moon.y, z: state.moon.z },
          tint: { r: state.tint.r, g: state.tint.g, b: state.tint.b },
          horizon: { r: state.horizon.r, g: state.horizon.g, b: state.horizon.b },
          sunlight: state.sunlight,
          ambient: state.ambient,
          daylight: state.daylight,
          moonlight: state.moonlight,
          sunset: state.sunset,
          night: state.night,
          wetness: state.wetness,
          snowCover: state.snowCover,
          rain: state.rain,
          snow: state.snow,
          storm: state.storm,
          clouds: state.clouds,
          charge: state.charge,
        },
      };
    },
    dispose() {
      disposed = true;
      skyGenToken++;
      heroFormGenToken++;
      weatherSound?.dispose();
      weatherSound = null;
      weatherSoundPlaying = false;
      weatherSky?.dispose();
      weatherSky = null;
      squallCtrl?.dispose();
      squallCtrl = null;
      precip.dispose();
      charRain.dispose();
      lightning.dispose();
      mist.dispose();
      tornadoCtrl?.dispose();
      tornadoCtrl = null;
      staticShelterGrid.clear();
      flakeGeom.dispose();
      flakeMat.dispose();
      flakeTex.dispose();
      hailGeom.dispose();
      hailMat.dispose();
    },
  };
}
