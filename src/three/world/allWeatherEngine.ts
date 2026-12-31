import * as THREE from 'three';
import { createPrecipitation } from 'allweatherjs/precipitation';
import { createLightning } from 'allweatherjs/lightning';
import { createMistBanks } from 'allweatherjs/mist';
import { createTornado, prepareSky } from 'allweatherjs';
import type { SkyColorBandStop, UnifiedWeatherConfig, WeatherSeasonId } from '../../types/weatherDirector';

const SEASON_TO_INDEX: Record<WeatherSeasonId, number> = {
  summer: 0,
  spring: 1,
  autumn: 2,
  winter: 3,
};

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
    // Soft glowing center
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

function createMoonPhaseTexture(phase: number): THREE.CanvasTexture {
  const size = 128;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, size, size);
    const half = size * 0.5;
    const r = half * 0.78;
    // Soft outer moon glow
    const glow = ctx.createRadialGradient(half, half, r * 0.65, half, half, half);
    glow.addColorStop(0, 'rgba(225,240,255,0.35)');
    glow.addColorStop(1, 'rgba(225,240,255,0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(half, half, half, 0, Math.PI * 2);
    ctx.fill();

    // Lit moon disc with phase shadow mask
    ctx.save();
    ctx.beginPath();
    ctx.arc(half, half, r, 0, Math.PI * 2);
    ctx.clip();
    ctx.fillStyle = '#E8F1FF';
    ctx.fillRect(0, 0, size, size);

    // Subtle lunar craters
    ctx.fillStyle = 'rgba(155,175,205,0.32)';
    for (const [cx, cy, cr] of [
      [0.38, 0.42, 0.14],
      [0.62, 0.58, 0.18],
      [0.48, 0.68, 0.1],
      [0.66, 0.34, 0.09],
    ]) {
      ctx.beginPath();
      ctx.arc(size * cx, size * cy, size * cr, 0, Math.PI * 2);
      ctx.fill();
    }

    // Phase terminator (0 = new, 0.5 = half, 1 = full)
    const p = THREE.MathUtils.clamp(phase, 0, 1);
    if (p < 0.98) {
      ctx.fillStyle = 'rgba(12,18,32,0.92)';
      const offset = (p - 0.5) * 2 * r * 2.05;
      ctx.beginPath();
      ctx.arc(half - offset, half, r * 1.04, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.needsUpdate = true;
  return tex;
}

function buildSkyBandTexture(layers: SkyColorBandStop[]): THREE.CanvasTexture {
  const w = 4;
  const h = 256;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  if (ctx) {
    const sorted = [...layers].sort((a, b) => a.altitude - b.altitude);
    const colA = new THREE.Color();
    const colB = new THREE.Color();
    const tmp = new THREE.Color();
    for (let y = 0; y < h; y++) {
      // y=0 top (zenith=1), y=h-1 bottom (horizon=0)
      const alt = 1 - y / (h - 1);
      if (sorted.length === 0) {
        tmp.set('#4B8FD6');
      } else if (sorted.length === 1 || alt <= sorted[0].altitude) {
        tmp.set(sorted[0].color);
      } else if (alt >= sorted[sorted.length - 1].altitude) {
        tmp.set(sorted[sorted.length - 1].color);
      } else {
        let lo = sorted[0];
        let hi = sorted[sorted.length - 1];
        for (let i = 0; i < sorted.length - 1; i++) {
          if (alt >= sorted[i].altitude && alt <= sorted[i + 1].altitude) {
            lo = sorted[i];
            hi = sorted[i + 1];
            break;
          }
        }
        const span = Math.max(1e-4, hi.altitude - lo.altitude);
        const rawT = THREE.MathUtils.clamp((alt - lo.altitude) / span, 0, 1);
        const soft = THREE.MathUtils.clamp(lo.transition, 0.05, 1);
        const edge0 = 0.5 - soft * 0.5;
        const edge1 = 0.5 + soft * 0.5;
        const u = THREE.MathUtils.clamp((rawT - edge0) / Math.max(0.001, edge1 - edge0), 0, 1);
        const eased = u * u * (3 - 2 * u);
        colA.set(lo.color);
        colB.set(hi.color);
        tmp.copy(colA).lerp(colB, eased);
      }
      ctx.fillStyle = `#${tmp.getHexString()}`;
      ctx.fillRect(0, y, w, 1);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export interface AllWeatherEngine {
  readonly group: THREE.Group;
  update: (params: {
    dt: number;
    elapsedSec: number;
    camera: THREE.Camera;
    config: UnifiedWeatherConfig;
    heroWorldPos?: [number, number, number] | null;
    heroHeightMeters?: number;
    sunLight?: THREE.DirectionalLight | null;
  }) => { lightningFlash: number };
  dispose: () => void;
}

/**
 * Unified WebGPU-compatible Weather Engine combining official AllWeatherJS modules
 * (createPrecipitation, createLightning, createMistBanks, createTornado) with Pixar-grade
 * stylized snowflakes, bouncing hail/sleet, character rain drips, celestial sun/moon/stars,
 * and multi-layer custom sky color bands.
 */
export function createAllWeatherEngine(params: {
  renderer: THREE.WebGLRenderer | unknown;
  groundAt: (x: number, z: number) => number;
  originXZ?: [number, number];
}): AllWeatherEngine {
  const { renderer, groundAt } = params;
  const originX = params.originXZ?.[0] ?? 0;
  const originZ = params.originXZ?.[1] ?? 0;

  const group = new THREE.Group();
  group.name = 'UnifiedAllWeatherJSEngine';

  // 1. Official AllWeatherJS Camera-Relative Precipitation (rain splashes/rings + powder snow)
  const precip = createPrecipitation({
    scene: group,
    quality: 'medium',
    seed: 2027,
    groundAt,
  });

  // 2. Official AllWeatherJS Forked Lightning
  const lightning = createLightning({
    scene: group,
    seed: 2027,
    groundAt,
  });
  let strikeId = 0;
  let activeStrike: {
    id: number;
    age: number;
    duration: number;
    x: number;
    z: number;
    cloudY: number;
    seed: number;
  } | null = null;
  let nextAutoStrikeSec = 3.5;
  let lastManualStrikeNonce = 0;

  // 3. Official AllWeatherJS Depth-Tested Valley Mist Banks
  const mist = createMistBanks({
    scene: group,
    groundAt,
    origin: { x: originX, z: originZ },
    radius: 76,
    count: 110,
    seed: 42,
  });

  // 4. Official AllWeatherJS Tornado (lazy-loaded asynchronously on first enable)
  let tornadoCtrl: Awaited<ReturnType<typeof createTornado>> | null = null;
  let tornadoLoading = false;
  let tornadoClock = 0;
  let lastTornadoKey = '';

  const ensureTornado = (cfg: UnifiedWeatherConfig, focusX: number, focusZ: number) => {
    const key = `${Math.round(cfg.tornadoWindMs)}_${Math.round(cfg.tornadoRadius)}_${Math.round(cfg.tornadoDistance)}_${Math.round(cfg.tornadoAngleDeg)}`;
    if (tornadoCtrl && key === lastTornadoKey) return;
    if (tornadoLoading) return;
    tornadoLoading = true;
    lastTornadoKey = key;
    const rad = THREE.MathUtils.degToRad(cfg.tornadoAngleDeg);
    const tx = focusX + Math.sin(rad) * cfg.tornadoDistance;
    const tz = focusZ - Math.cos(rad) * cfg.tornadoDistance;
    void prepareSky()
      .then((fields) =>
        createTornado({
          scene: group,
          renderer,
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
        if (tornadoCtrl) tornadoCtrl.dispose();
        tornadoCtrl = ctrl;
      })
      .catch(() => {
        // Gracefully ignore if WebGPU tornado shader is unavailable on fallback adapter
      })
      .finally(() => {
        tornadoLoading = false;
      });
  };

  // 5. Stylized Pixar Snowflakes (6-point crystal sprites with size/weight/variation)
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
  const flakeRnd = new Float32Array(FLAKE_COUNT * 3); // [sizeRnd, weightRnd, phase]
  for (let i = 0; i < FLAKE_COUNT; i++) {
    flakePos[i * 3] = (Math.random() - 0.5) * 26;
    flakePos[i * 3 + 1] = Math.random() * 14;
    flakePos[i * 3 + 2] = (Math.random() - 0.5) * 26;
    flakeRnd[i * 3] = Math.random();
    flakeRnd[i * 3 + 1] = Math.random();
    flakeRnd[i * 3 + 2] = Math.random() * Math.PI * 2;
  }

  // 6. Bouncing Hail / Sleet Pellets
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

  // 7. Custom Multi-Layer Sky Gradient Dome (optional) + Moon + Stars handled directly by maker-skydome
  const dummy = new THREE.Object3D();
  const camPos = new THREE.Vector3();

  return {
    group,
    update({ dt: rawDt, elapsedSec, camera, config, heroWorldPos, heroHeightMeters = 1.75 }) {
      const dt = THREE.MathUtils.clamp(rawDt, 0.001, 0.08);
      camera.getWorldPosition(camPos);

      const windRad = THREE.MathUtils.degToRad(config.windDirectionDeg);
      const gustWave =
        1 +
        config.windGustiness *
          0.55 *
          (Math.sin(elapsedSec * 0.9) * 0.6 + Math.sin(elapsedSec * 2.3) * 0.4);
      const windSpeedMs = config.windStrength * 14 * gustWave;
      const windX = Math.sin(windRad) * windSpeedMs;
      const windZ = Math.cos(windRad) * windSpeedMs;

      // Solar elevation from Time of Day (6:00 sunrise -> 12:00 noon -> 18:00 sunset)
      const solarAngle = ((config.timeOfDay - 6) / 12) * Math.PI;
      const sunElev = Math.sin(solarAngle);
      const nightAmt = THREE.MathUtils.clamp((-sunElev + 0.12) / 0.35, 0, 1);

      // 1. Official AllWeatherJS Precipitation (rain drops + splashes + rings + powder snow)
      const activeRain = config.rainEnabled ? config.rainIntensity : 0;
      const activeSnowPowder = config.snowEnabled
        ? config.snowIntensity * (1 - config.snowFlakeStyle * 0.45)
        : 0;
      precip.update(
        camera,
        {
          time: elapsedSec,
          rain: activeRain,
          snow: activeSnowPowder,
          wetness: config.rainEnabled ? Math.max(0.4, activeRain) : 0.1,
          windX,
          windZ,
          wind: config.windStrength * 1.4,
          season: SEASON_TO_INDEX[config.season],
        },
        dt
      );

      // 2. Pixar Stylized Snowflakes (size, crystalline style, weight, variation!)
      const showStylizedFlakes = config.snowEnabled && config.snowIntensity > 0.02 && config.snowFlakeStyle > 0.05;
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
          const fall = baseFall * THREE.MathUtils.lerp(1, 0.55 + rWeight * 1.05, config.snowVariation);
          const flutter = (1 - config.snowFlakeWeight * 0.65) * 0.9;

          let fx = flakePos[i * 3] + (windX * 0.35 + Math.sin(elapsedSec * 1.8 + ph) * flutter) * dt;
          let fy = flakePos[i * 3 + 1] - fall * dt;
          let fz = flakePos[i * 3 + 2] + (windZ * 0.35 + Math.cos(elapsedSec * 1.5 + ph) * flutter) * dt;

          // Keep volume wrapped around camera
          if (fx - camPos.x > 13) fx -= 26;
          if (fx - camPos.x < -13) fx += 26;
          if (fz - camPos.z > 13) fz -= 26;
          if (fz - camPos.z < -13) fz += 26;
          const gy = groundAt(fx, fz);
          if (fy < gy - 0.1 || fy > camPos.y + 13) {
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

      // 3. Bouncing Hail / Sleet Pellets
      const showHail = config.hailEnabled && config.hailIntensity > 0.02;
      hailMesh.visible = showHail;
      if (showHail) {
        const activeHail = Math.max(16, Math.floor(HAIL_COUNT * config.hailIntensity));
        hailMesh.count = activeHail;
        const baseScale = THREE.MathUtils.lerp(0.35, 1.9, config.hailSize);
        const bounceCoef = THREE.MathUtils.lerp(0.18, 0.58, config.hailBounce);
        for (let i = 0; i < activeHail; i++) {
          let hx = hailPos[i * 3] + (windX * 0.4 + hailVel[i * 3]) * dt;
          let hy = hailPos[i * 3 + 1] + hailVel[i * 3 + 1] * dt;
          let hz = hailPos[i * 3 + 2] + (windZ * 0.4 + hailVel[i * 3 + 2]) * dt;
          hailVel[i * 3 + 1] -= 18 * dt;

          const gy = groundAt(hx, hz);
          if (hy <= gy + 0.03) {
            if (Math.abs(hailVel[i * 3 + 1]) > 2.2) {
              hy = gy + 0.04;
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

          const sz = baseScale * THREE.MathUtils.lerp(1, 0.45 + hailSizeRnd[i] * 1.2, config.hailVariation);
          dummy.position.set(hx, hy, hz);
          dummy.rotation.set(elapsedSec * 5 + i, elapsedSec * 3, 0);
          dummy.scale.setScalar(sz);
          dummy.updateMatrix();
          hailMesh.setMatrixAt(i, dummy.matrix);
        }
        hailMesh.instanceMatrix.needsUpdate = true;
      }

      // 4. Official AllWeatherJS Mist Banks (kept subtle so distant mountain vista retains full 3D form)
      mist.update(
        camera,
        { time: elapsedSec, night: nightAmt, speed: windSpeedMs },
        config.mistBanks * 0.38
      );

      // 6. Official AllWeatherJS Forked Lightning
      let lightningFlash = 0;
      const triggerManual = config.lightningStrikeNonce !== lastManualStrikeNonce;
      if (triggerManual) {
        lastManualStrikeNonce = config.lightningStrikeNonce;
      }
      if (config.lightningEnabled || triggerManual) {
        if (!activeStrike) {
          nextAutoStrikeSec -= dt;
          if (triggerManual || (config.lightningEnabled && nextAutoStrikeSec <= 0)) {
            strikeId++;
            const ang = (Math.random() - 0.5) * 1.6;
            const dist = 28 + Math.random() * 55;
            const baseX = heroWorldPos ? heroWorldPos[0] : originX;
            const baseZ = heroWorldPos ? heroWorldPos[2] : originZ;
            activeStrike = {
              id: strikeId,
              age: 0,
              duration: 0.65,
              x: baseX + Math.sin(ang) * dist,
              z: baseZ - Math.cos(ang) * dist,
              cloudY: 85 + Math.random() * 35,
              seed: (strikeId * 9973) | 0,
            };
            nextAutoStrikeSec = THREE.MathUtils.lerp(9.0, 1.8, config.lightningFrequency) * (0.6 + Math.random() * 0.8);
          }
        }
        if (activeStrike) {
          activeStrike.age += dt;
          const u = activeStrike.age / activeStrike.duration;
          const pulse =
            u < 0.12
              ? u / 0.12
              : u < 0.28
              ? 1 - (u - 0.12) / 0.22
              : u < 0.36
              ? 0.85
              : Math.max(0, 1 - (u - 0.36) / 0.64);
          lightningFlash = THREE.MathUtils.clamp(pulse, 0, 1);
          lightning.update(camera, {
            strike: {
              id: activeStrike.id,
              seed: activeStrike.seed,
              age: activeStrike.age,
              duration: activeStrike.duration,
              flash: lightningFlash,
              channel: lightningFlash,
              x: activeStrike.x,
              z: activeStrike.z,
              cloudY: activeStrike.cloudY,
              cloud: lightningFlash * 0.85,
            },
          });
          if (activeStrike.age >= activeStrike.duration) {
            activeStrike = null;
            lightning.update(camera, { strike: null });
          }
        }
      } else if (activeStrike) {
        activeStrike = null;
        lightning.update(camera, { strike: null });
      }

      // 7. Official AllWeatherJS Tornado
      if (config.tornadoEnabled) {
        const focusX = heroWorldPos ? heroWorldPos[0] : originX;
        const focusZ = heroWorldPos ? heroWorldPos[2] : originZ;
        ensureTornado(config, focusX, focusZ);
        if (tornadoCtrl) {
          tornadoClock = (tornadoClock + dt) % 20;
          tornadoCtrl.setTime(tornadoClock);
          tornadoCtrl.update(
            camera,
            {
              sun: { x: Math.cos(solarAngle), y: Math.max(0.08, sunElev), z: -0.4 },
              horizon: { r: 0.55, g: 0.62, b: 0.68 },
              night: nightAmt,
              rain: activeRain,
              fog: config.fogDensity,
            },
            { height: 900 }
          );
        }
      } else if (tornadoCtrl) {
        tornadoCtrl.dispose();
        tornadoCtrl = null;
        lastTornadoKey = '';
      }

      return { lightningFlash };
    },
    dispose() {
      precip.dispose();
      lightning.dispose();
      mist.dispose();
      tornadoCtrl?.dispose();
      flakeGeom.dispose();
      flakeMat.dispose();
      flakeTex.dispose();
      hailGeom.dispose();
      hailMat.dispose();
    },
  };
}
