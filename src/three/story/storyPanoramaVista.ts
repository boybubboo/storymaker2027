import * as THREE from 'three';
import { MeshBasicNodeMaterial, MeshStandardNodeMaterial } from 'three/webgpu';
import {
  clamp,
  float,
  length,
  max,
  mix,
  normalWorld,
  positionLocal,
  positionWorld,
  pow,
  smoothstep,
  uniform,
  uv,
  vec3,
  vec4,
} from 'three/tsl';
import {
  createDefaultStoryPanoramaVista,
  type StoryPanoramaPresetId,
  type StoryPanoramaVistaSettings,
} from '../../types/maker';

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
    subtitle: 'Snowcapped spires',
    swatchTop: '#EBF3FA',
    swatchMid: '#5D7082',
    swatchBot: '#34583D',
    patch: {
      enabled: true,
      presetId: 'alpineSnow',
      mountainScale: 1.35,
      mountainDensity: 0.85,
      mountainColor: '#5B6C7D',
      snowCapped: true,
      snowAmount: 0.62,
      snowColor: '#EFF5FB',
      treeDensity: 0.72,
      treeScale: 1.0,
      treeColor: '#355E3F',
      distanceFade: 0.62,
      fadeFalloff: 1.0,
      horizonFog: 0.52,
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
      mountainScale: 0.88,
      mountainDensity: 0.72,
      mountainColor: '#4A6359',
      snowCapped: false,
      snowAmount: 0.15,
      snowColor: '#E3EEE9',
      treeDensity: 0.96,
      treeScale: 1.3,
      treeColor: '#2D593A',
      distanceFade: 0.74,
      fadeFalloff: 0.85,
      horizonFog: 0.74,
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
      mountainScale: 0.62,
      mountainDensity: 0.9,
      mountainColor: '#5C8253',
      snowCapped: false,
      snowAmount: 0.0,
      snowColor: '#EEF5EF',
      treeDensity: 0.55,
      treeScale: 0.95,
      treeColor: '#426F3D',
      distanceFade: 0.55,
      fadeFalloff: 1.15,
      horizonFog: 0.36,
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
      mountainScale: 1.55,
      mountainDensity: 0.8,
      mountainColor: '#5E606B',
      snowCapped: true,
      snowAmount: 0.32,
      snowColor: '#DCE4EC',
      treeDensity: 0.48,
      treeScale: 0.92,
      treeColor: '#485A3F',
      distanceFade: 0.58,
      fadeFalloff: 0.95,
      horizonFog: 0.58,
    },
  },
  {
    id: 'mesaCanyon',
    label: 'Mesa Canyon',
    subtitle: 'Warm stepped plateaus',
    swatchTop: '#F0CFA0',
    swatchMid: '#B86F45',
    swatchBot: '#7A442C',
    patch: {
      enabled: true,
      presetId: 'mesaCanyon',
      mountainScale: 1.1,
      mountainDensity: 0.68,
      mountainColor: '#A85F3B',
      snowCapped: false,
      snowAmount: 0.0,
      snowColor: '#F3DFC3',
      treeDensity: 0.16,
      treeScale: 0.72,
      treeColor: '#6D6B3C',
      distanceFade: 0.6,
      fadeFalloff: 1.0,
      horizonFog: 0.44,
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
      mountainDensity: 0.46,
      mountainColor: '#55707A',
      snowCapped: false,
      snowAmount: 0.1,
      snowColor: '#E8F2F7',
      treeDensity: 0.62,
      treeScale: 0.96,
      treeColor: '#3A6648',
      distanceFade: 0.72,
      fadeFalloff: 0.9,
      horizonFog: 0.62,
    },
  },
];

function createSeededRng(seed: number): () => number {
  let s = (seed >>> 0) || 1;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hash1(n: number): number {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

function periodicRidgeNoise(
  angle: number,
  freq: number,
  seed: number,
  sharpness = 1.6
): number {
  const raw =
    Math.sin(angle * freq + seed * 1.13) * 0.55 +
    Math.sin(angle * freq * 2.0 - seed * 0.71) * 0.28 +
    Math.sin(angle * freq * 3.0 + seed * 2.37) * 0.17;
  const ridge = 1.0 - Math.abs(raw);
  return Math.pow(Math.max(0, ridge), sharpness);
}

function buildMountainRingGeometry(opts: {
  innerRadius: number;
  outerRadius: number;
  heightScale: number;
  angularSegs: number;
  radialSegs: number;
  density: number;
  seed: number;
  presetId: StoryPanoramaPresetId;
  ringLayer: 'inner' | 'outer';
}): THREE.BufferGeometry {
  const {
    innerRadius,
    outerRadius,
    heightScale,
    angularSegs,
    radialSegs,
    density,
    seed,
    presetId,
    ringLayer,
  } = opts;

  const isMesa = presetId === 'mesaCanyon';
  const isHills = presetId === 'rollingHills';
  const isIsland = presetId === 'islandRing';
  const isHighland = presetId === 'highlandRidges';
  const layerMult = ringLayer === 'outer' ? 1.0 : 0.48;
  const sharpness = isHills ? 0.95 : isHighland ? 2.1 : 1.55;
  const peakFreqA = ringLayer === 'outer' ? 5 : 4;
  const peakFreqB = ringLayer === 'outer' ? 9 : 7;

  const cols = angularSegs + 1;
  const rows = radialSegs + 1;
  const positions = new Float32Array(cols * rows * 3);
  const heights = new Float32Array(cols * rows);
  const uvs = new Float32Array(cols * rows * 2);
  const indices: number[] = [];

  for (let r = 0; r < rows; r++) {
    const v = r / radialSegs; // 0 = inner base, 0.55 = ridge crest, 1 = outer skirt
    const radius = innerRadius + (outerRadius - innerRadius) * v;
    // Asymmetric mountain cross-section: gentler slope facing camera, steep dramatic back
    const profile =
      v < 0.58
        ? Math.pow(Math.sin((v / 0.58) * Math.PI * 0.5), 1.35)
        : Math.pow(Math.cos(((v - 0.58) / 0.42) * Math.PI * 0.5), 1.15);

    for (let c = 0; c < cols; c++) {
      const u = c / angularSegs;
      const angle = u * Math.PI * 2;

      const rA = periodicRidgeNoise(angle, peakFreqA, seed + 1.3, sharpness);
      const rB = periodicRidgeNoise(angle, peakFreqB, seed + 7.9, sharpness * 0.9);
      const rC = periodicRidgeNoise(angle, peakFreqA * 3, seed + 19.4, 1.35);

      let elev = (rA * 0.56 + rB * 0.3 + rC * 0.14);

      // Cluster peaks with open valleys based on mountainDensity
      const clusterMask =
        0.5 +
        0.5 * Math.sin(angle * (isIsland ? 3 : 2) + seed * 0.43 + (ringLayer === 'inner' ? 1.8 : 0));
      const minThreshold = THREE.MathUtils.lerp(0.68, 0.04, THREE.MathUtils.clamp(density, 0, 1));
      const coverage = THREE.MathUtils.smoothstep(clusterMask, minThreshold - 0.18, minThreshold + 0.25);

      if (isMesa) {
        // Quantized stepped flat-top canyon plateaus
        const raw = elev * coverage;
        elev = Math.min(0.86, Math.round(raw * 3.8) / 3.8);
      } else {
        elev = elev * (0.14 + 0.86 * coverage);
      }

      const maxH = (isHills ? 22 : isHighland ? 48 : 40) * layerMult * heightScale;
      const y = Math.max(0, elev * profile * maxH) - (r === 0 || r === rows - 1 ? 2.5 : 0);

      const idx = r * cols + c;
      positions[idx * 3] = Math.cos(angle) * radius;
      positions[idx * 3 + 1] = y;
      positions[idx * 3 + 2] = Math.sin(angle) * radius;
      heights[idx] = Math.max(0, elev * profile);
      uvs[idx * 2] = u * 4;
      uvs[idx * 2 + 1] = v;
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
  geo.setAttribute('aNormHeight', new THREE.BufferAttribute(heights, 1));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function buildDistantPinePrototypeGeometry(): THREE.BufferGeometry {
  // Lightweight 3-tier stylized evergreen cone tree (minimal tris, crisp silhouette against sky/fog)
  const positions: number[] = [];
  const normals: number[] = [];
  const indices: number[] = [];
  const tiers = [
    { yBase: 0.4, yTop: 3.1, rad: 1.55, segs: 7 },
    { yBase: 1.9, yTop: 4.9, rad: 1.18, segs: 7 },
    { yBase: 3.4, yTop: 6.4, rad: 0.72, segs: 6 },
  ];

  let vOffset = 0;
  const nTmp = new THREE.Vector3();
  for (const tier of tiers) {
    // Apex vertex
    positions.push(0, tier.yTop, 0);
    normals.push(0, 1, 0);
    const apexIdx = vOffset++;
    const ringStart = vOffset;
    for (let i = 0; i < tier.segs; i++) {
      const a = (i / tier.segs) * Math.PI * 2;
      const cx = Math.cos(a);
      const sz = Math.sin(a);
      positions.push(cx * tier.rad, tier.yBase, sz * tier.rad);
      nTmp.set(cx, 0.55, sz).normalize();
      normals.push(nTmp.x, nTmp.y, nTmp.z);
      vOffset++;
    }
    for (let i = 0; i < tier.segs; i++) {
      const next = (i + 1) % tier.segs;
      indices.push(apexIdx, ringStart + next, ringStart + i);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setIndex(indices);
  return geo;
}

export class StoryPanoramaVistaRig {
  public readonly group: THREE.Group;

  private mountainGroup: THREE.Group;
  private innerRingMesh: THREE.Mesh | null = null;
  private outerRingMesh: THREE.Mesh | null = null;
  private treeInstMesh: THREE.InstancedMesh | null = null;
  private fogBandMesh: THREE.Mesh;

  private mountainMat: MeshStandardNodeMaterial;
  private treeMat: MeshStandardNodeMaterial;
  private fogBandMat: MeshBasicNodeMaterial;

  private uMountainColor = uniform(new THREE.Color('#5B6C7D'));
  private uSnowColor = uniform(new THREE.Color('#EFF5FB'));
  private uSnowEnabled = uniform(1.0);
  private uSnowAmount = uniform(0.62);
  private uTreeColor = uniform(new THREE.Color('#355E3F'));
  private uFadeColor = uniform(new THREE.Color('#B5D0E3'));
  private uDistanceFade = uniform(0.62);
  private uFadeFalloff = uniform(1.0);
  private uHorizonFog = uniform(0.52);
  private uBaseY = uniform(-3.5);
  private uFadeStart = uniform(55.0);
  private uFadeEnd = uniform(210.0);

  private builtSignature = '';
  private treeProtoGeo: THREE.BufferGeometry;

  constructor() {
    this.group = new THREE.Group();
    this.group.name = 'StoryPanoramaVistaRig';
    this.group.visible = false;

    this.mountainGroup = new THREE.Group();
    this.mountainGroup.name = 'StoryPanoramaMountains';
    this.group.add(this.mountainGroup);

    this.treeProtoGeo = buildDistantPinePrototypeGeometry();

    // TSL Mountain Material with realistic slope snowcaps + exponential atmospheric distance fade
    this.mountainMat = new MeshStandardNodeMaterial({
      color: '#FFFFFF',
      roughness: 0.94,
      metalness: 0.0,
      side: THREE.DoubleSide,
    });
    this.mountainMat.colorNode = (() => {
      const wp = positionWorld;
      const dist = length(wp.xz);
      const distNorm = clamp(
        dist.sub(this.uFadeStart).div(max(float(12.0), this.uFadeEnd.sub(this.uFadeStart))),
        0.0,
        1.0
      );
      const fadeCurve = pow(distNorm, clamp(this.uFadeFalloff, 0.25, 2.2));
      const atmosFade = clamp(fadeCurve.mul(this.uDistanceFade).mul(1.08), 0.0, 0.96);

      // Rock shading + snowline + slope-based alpine snow accumulation
      const relH = wp.y.sub(this.uBaseY);
      const snowStart = mix(float(36.0), float(7.5), clamp(this.uSnowAmount, 0.0, 1.0));
      const heightSnow = smoothstep(snowStart.sub(5.0), snowStart.add(6.5), relH);
      const slopeSnow = smoothstep(0.32, 0.78, normalWorld.y);
      const snowMask = clamp(heightSnow.mul(slopeSnow.mul(0.8).add(0.25)).mul(this.uSnowEnabled), 0.0, 0.96);

      const valleyDarken = smoothstep(float(-2.0), float(18.0), relH).mul(0.32).add(0.68);
      const rockCol = this.uMountainColor.mul(valleyDarken);
      const surfaceCol = mix(rockCol, this.uSnowColor, snowMask);

      // Low-lying valley mist clinging around mountain bases
      const baseMist = float(1.0)
        .sub(smoothstep(float(0.0), float(19.0), relH))
        .mul(this.uHorizonFog)
        .mul(0.85);
      const misted = mix(surfaceCol, this.uFadeColor, clamp(baseMist, 0.0, 0.92));

      return mix(misted, this.uFadeColor, atmosFade);
    })();

    // TSL Distant Forest Ring Material matching mountain atmospheric fade seamlessly
    this.treeMat = new MeshStandardNodeMaterial({
      color: '#FFFFFF',
      roughness: 0.88,
      metalness: 0.0,
    });
    this.treeMat.colorNode = (() => {
      const wp = positionWorld;
      const dist = length(wp.xz);
      const distNorm = clamp(
        dist.sub(this.uFadeStart.mul(0.82)).div(max(float(12.0), this.uFadeEnd.sub(this.uFadeStart))),
        0.0,
        1.0
      );
      const fadeCurve = pow(distNorm, clamp(this.uFadeFalloff, 0.25, 2.2));
      const atmosFade = clamp(fadeCurve.mul(this.uDistanceFade).mul(1.05), 0.0, 0.95);
      const crownShade = smoothstep(float(0.0), float(6.5), positionLocal.y).mul(0.35).add(0.65);
      const baseCol = this.uTreeColor.mul(crownShade);

      const relH = wp.y.sub(this.uBaseY);
      const valleyMist = float(1.0)
        .sub(smoothstep(float(0.0), float(11.0), relH))
        .mul(this.uHorizonFog)
        .mul(0.75);
      const misted = mix(baseCol, this.uFadeColor, clamp(valleyMist, 0.0, 0.88));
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
      pow(float(1.0).sub(clamp(uv().y, 0.0, 1.0)), 1.65).mul(this.uHorizonFog).mul(0.62)
    );
    this.fogBandMesh = new THREE.Mesh(fogGeo, this.fogBandMat);
    this.fogBandMesh.name = 'StoryPanoramaFogBand';
    this.fogBandMesh.renderOrder = 1;
    this.group.add(this.fogBandMesh);
  }

  public update(
    rawCfg: StoryPanoramaVistaSettings | undefined,
    fallbackHazeHex: string,
    cameraPos?: THREE.Vector3
  ): void {
    if (!rawCfg || !rawCfg.enabled || rawCfg.presetId === 'off') {
      this.group.visible = false;
      return;
    }
    const cfg = createDefaultStoryPanoramaVista(rawCfg);
    this.group.visible = true;

    const fadeHex = cfg.fadeColor?.trim() || fallbackHazeHex || '#A8C4D8';
    this.uMountainColor.value.set(cfg.mountainColor);
    this.uSnowColor.value.set(cfg.snowColor);
    this.uSnowEnabled.value = cfg.snowCapped ? 1.0 : 0.0;
    this.uSnowAmount.value = THREE.MathUtils.clamp(cfg.snowAmount, 0, 1);
    this.uTreeColor.value.set(cfg.treeColor);
    this.uFadeColor.value.set(fadeHex);
    this.uDistanceFade.value = THREE.MathUtils.clamp(cfg.distanceFade, 0, 1);
    this.uFadeFalloff.value = THREE.MathUtils.clamp(cfg.fadeFalloff, 0.25, 2.2);
    this.uHorizonFog.value = THREE.MathUtils.clamp(cfg.horizonFog, 0, 1);
    this.uBaseY.value = cfg.elevationY;

    const dist = THREE.MathUtils.clamp(cfg.distance, 42, 300);
    this.uFadeStart.value = dist * 0.55;
    this.uFadeEnd.value = dist * 2.05;

    // Live zero-rebuild rotation & vertical elevation
    this.group.position.set(
      cameraPos ? cameraPos.x * 0.08 : 0,
      cfg.elevationY,
      cameraPos ? cameraPos.z * 0.08 : 0
    );
    this.mountainGroup.rotation.y = THREE.MathUtils.degToRad(cfg.rotationDeg);

    // Position soft fog skirt snugly inside the outer mountain ring
    const fogRadius = dist * 1.18;
    this.fogBandMesh.scale.set(fogRadius, 1.0, fogRadius);
    this.fogBandMesh.position.y = 14;
    this.fogBandMesh.visible = cfg.horizonFog > 0.01;

    // Rebuild geometry only when structural parameters change
    const sig = `${cfg.presetId}|${cfg.seed}|${Math.round(dist)}|${cfg.mountainScale.toFixed(2)}|${cfg.mountainDensity.toFixed(2)}|${cfg.treeDensity.toFixed(2)}|${cfg.treeScale.toFixed(2)}`;
    if (sig !== this.builtSignature) {
      this.builtSignature = sig;
      this.rebuildGeometry(cfg, dist);
    }
  }

  private rebuildGeometry(cfg: StoryPanoramaVistaSettings, dist: number): void {
    if (this.innerRingMesh) {
      this.mountainGroup.remove(this.innerRingMesh);
      this.innerRingMesh.geometry.dispose();
      this.innerRingMesh = null;
    }
    if (this.outerRingMesh) {
      this.mountainGroup.remove(this.outerRingMesh);
      this.outerRingMesh.geometry.dispose();
      this.outerRingMesh = null;
    }
    if (this.treeInstMesh) {
      this.mountainGroup.remove(this.treeInstMesh);
      this.treeInstMesh.dispose();
      this.treeInstMesh = null;
    }

    if (cfg.mountainDensity > 0.02) {
      const innerGeo = buildMountainRingGeometry({
        innerRadius: dist * 0.78,
        outerRadius: dist * 1.18,
        heightScale: cfg.mountainScale,
        angularSegs: 120,
        radialSegs: 8,
        density: cfg.mountainDensity,
        seed: cfg.seed + 13.7,
        presetId: cfg.presetId,
        ringLayer: 'inner',
      });
      this.innerRingMesh = new THREE.Mesh(innerGeo, this.mountainMat);
      this.innerRingMesh.name = 'StoryPanoramaInnerHills';
      this.innerRingMesh.castShadow = false;
      this.innerRingMesh.receiveShadow = false;
      this.mountainGroup.add(this.innerRingMesh);

      const outerGeo = buildMountainRingGeometry({
        innerRadius: dist * 1.06,
        outerRadius: dist * 1.72,
        heightScale: cfg.mountainScale,
        angularSegs: 144,
        radialSegs: 10,
        density: cfg.mountainDensity,
        seed: cfg.seed,
        presetId: cfg.presetId,
        ringLayer: 'outer',
      });
      this.outerRingMesh = new THREE.Mesh(outerGeo, this.mountainMat);
      this.outerRingMesh.name = 'StoryPanoramaOuterPeaks';
      this.outerRingMesh.castShadow = false;
      this.outerRingMesh.receiveShadow = false;
      this.mountainGroup.add(this.outerRingMesh);
    }

    // Instanced distant forest ring along the inner foothill belt
    const treeCount = Math.round(THREE.MathUtils.clamp(cfg.treeDensity, 0, 1) * 260);
    if (treeCount > 0) {
      const rng = createSeededRng(cfg.seed + 911);
      const inst = new THREE.InstancedMesh(this.treeProtoGeo, this.treeMat, treeCount);
      inst.name = 'StoryPanoramaTrees';
      inst.castShadow = false;
      inst.receiveShadow = false;
      const dummy = new THREE.Object3D();
      const baseScale = THREE.MathUtils.clamp(cfg.treeScale, 0.4, 2.2) * (dist / 100);
      for (let i = 0; i < treeCount; i++) {
        const angle = (i / treeCount) * Math.PI * 2 + (rng() - 0.5) * 0.14;
        const r = dist * (0.76 + rng() * 0.24);
        const s = baseScale * (0.72 + rng() * 0.68);
        const hillY =
          Math.max(0, (hash1(i + cfg.seed) - 0.15) * 2.5) *
          cfg.mountainScale *
          THREE.MathUtils.clamp((r - dist * 0.76) / (dist * 0.24), 0, 1);
        dummy.position.set(Math.cos(angle) * r, hillY - 0.4, Math.sin(angle) * r);
        dummy.rotation.set(0, rng() * Math.PI * 2, 0);
        dummy.scale.set(s * (0.85 + rng() * 0.3), s * (0.85 + rng() * 0.42), s * (0.85 + rng() * 0.3));
        dummy.updateMatrix();
        inst.setMatrixAt(i, dummy.matrix);
      }
      inst.instanceMatrix.needsUpdate = true;
      inst.computeBoundingSphere();
      this.treeInstMesh = inst;
      this.mountainGroup.add(inst);
    }
  }

  public dispose(): void {
    if (this.innerRingMesh) {
      this.innerRingMesh.geometry.dispose();
      this.innerRingMesh = null;
    }
    if (this.outerRingMesh) {
      this.outerRingMesh.geometry.dispose();
      this.outerRingMesh = null;
    }
    if (this.treeInstMesh) {
      this.treeInstMesh.dispose();
      this.treeInstMesh = null;
    }
    this.treeProtoGeo.dispose();
    this.fogBandMesh.geometry.dispose();
    this.mountainMat.dispose();
    this.treeMat.dispose();
    this.fogBandMat.dispose();
  }
}
