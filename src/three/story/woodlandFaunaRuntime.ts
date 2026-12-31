import * as THREE from 'three';
import {
  insectLibrary,
  makeAnimalGroup,
  makeAnimalMotion,
  makeAnimalView,
  makeBumblebee,
  makeCaddisfly,
  makeDamselfly,
  makeDragonfly,
  makeFieldInsect,
  makeFrame,
  makeGroundBeetle,
  makeHawkMoth,
  makeHoverfly,
  makeInsectGroup,
  makeSurface,
  makeWhirligig,
} from '../../vendor/animajs/index.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import type {
  AnimalGroup,
  AnimalLibrary,
  AnimalModel,
  AnimalPose,
  InsectFrame,
  InsectSurface,
} from '../../vendor/animajs/index.d.ts';
import type { StoryFaunaBehaviorId, StoryFaunaConfig } from '../../types/maker';
import {
  getWoodlandFaunaMeta,
  type WoodlandFaunaSpeciesMeta,
} from '../../data/woodlandFaunaCatalog';

const CDN_BASES = [
  'https://cdn.jsdelivr.net/gh/maxliebscher/animaJS@main/assets/',
  'https://raw.githubusercontent.com/maxliebscher/animaJS/main/assets/',
] as const;

const PACK_PROMISES = new Map<string, Promise<AnimalLibrary>>();
const RESOLVED_PACKS = new Map<string, AnimalLibrary>();

async function loadPackFromCdn(packFile: string): Promise<AnimalLibrary> {
  const existing = RESOLVED_PACKS.get(packFile);
  if (existing) return existing;
  const inflight = PACK_PROMISES.get(packFile);
  if (inflight) return inflight;

  const promise = (async () => {
    const loader = new GLTFLoader();
    let lastError: unknown = null;
    for (const base of CDN_BASES) {
      try {
        const gltf = await loader.loadAsync(`${base}${packFile}`);
        const lib = insectLibrary(gltf, null) as AnimalLibrary;
        RESOLVED_PACKS.set(packFile, lib);
        return lib;
      } catch (err) {
        lastError = err;
      }
    }
    PACK_PROMISES.delete(packFile);
    throw lastError instanceof Error
      ? lastError
      : new Error(`Failed to stream ${packFile} from CDN`);
  })();

  PACK_PROMISES.set(packFile, promise);
  return promise;
}

export interface WoodlandFaunaUpdateOptions {
  dt: number;
  camera?: THREE.Camera | null;
  sampleGroundY?: (worldX: number, worldZ: number) => number;
  waterSurfaceY?: number;
  actorPositions?: ReadonlyArray<THREE.Vector3>;
  groupWorldPos?: THREE.Vector3;
  /** Optional scale multiplier synced from the 3D scene item transform (Scale/Resize gizmo) */
  externalScale?: number;
}

export interface WoodlandFaunaRuntimeOptions {
  previewMode?: boolean;
  onReady?: () => void;
  onError?: (err: Error) => void;
}

type MotionFn = (frame: { seconds: number; wind?: THREE.Vector3 }) => AnimalPose | null | undefined;

interface AgentState {
  seed: number;
  phase: number;
  homeX: number;
  homeZ: number;
  scaleMul: number;
  speedMul: number;
  motion: MotionFn;
  lastPos: THREE.Vector3;
  fleeOffsetX: number;
  fleeOffsetZ: number;
  fleeVelX: number;
  fleeVelZ: number;
  scareTimer: number;
}

const ZERO_WIND = new THREE.Vector3(0, 0, 0);
const UP_Y = new THREE.Vector3(0, 1, 0);
const FWD_X = new THREE.Vector3(1, 0, 0);

function hashSeed(str: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h / 4294967295;
}

function seededRand(seed: number, index: number): number {
  const x = Math.sin(seed * 127.1 + index * 311.7) * 43758.5453123;
  return x - Math.floor(x);
}

function mapBehaviorToActivity(
  meta: WoodlandFaunaSpeciesMeta,
  behavior: StoryFaunaBehaviorId
): string | undefined {
  if (meta.animaKind === 'bird') {
    if (meta.birdActivity === 'swim' && (behavior === 'swim' || behavior === 'glide' || behavior === 'rest' || behavior === 'patrol')) {
      return 'swim';
    }
    if (behavior === 'flock' || behavior === 'soar' || behavior === 'glide' || behavior === 'patrol' || behavior === 'flutter' || behavior === 'scatter' || behavior === 'hover') {
      return 'flight';
    }
    if (behavior === 'forage' || behavior === 'wander' || behavior === 'startle') {
      return meta.birdHabitat === 'wade' ? 'wade' : meta.birdHabitat === 'ground' ? 'forage' : 'perch';
    }
    if (behavior === 'perch' || behavior === 'rest' || behavior === 'climb') {
      return meta.birdHabitat === 'swim' ? 'swim' : meta.birdHabitat === 'ground' ? 'ground' : meta.birdHabitat === 'wade' ? 'wade' : 'perch';
    }
    return meta.birdActivity ?? undefined;
  }

  const m = meta.nativeMotion;
  if (m === 'stride') {
    if (behavior === 'rest' || behavior === 'sleep' || behavior === 'freeze') return 'sit';
    if (behavior === 'trot') return 'trot';
    if (behavior === 'prowl') return 'stalk';
    if (behavior === 'pounce' || behavior === 'bound') return 'jump';
    if (behavior === 'startle') return 'run';
    return 'walk';
  }
  if (m === 'hoof') {
    if (behavior === 'rest' || behavior === 'sleep' || behavior === 'graze' || behavior === 'freeze') return 'idle';
    if (behavior === 'trot') return 'trot';
    if (behavior === 'startle' || behavior === 'bound') return 'run';
    return 'walk';
  }
  if (m === 'bound') {
    if (behavior === 'rest' || behavior === 'freeze' || behavior === 'sleep') return 'idle';
    if (behavior === 'graze' || behavior === 'forage' || behavior === 'wander') return 'hop';
    return 'bound';
  }
  if (m === 'prowl') {
    if (behavior === 'rest' || behavior === 'sleep') return 'idle';
    if (behavior === 'trot' || behavior === 'startle') return 'run';
    return 'walk';
  }
  if (m === 'paddle') {
    if (behavior === 'rest' || behavior === 'sleep') return 'idle';
    if (behavior === 'swim' || behavior === 'glide') return 'swim';
    return 'walk';
  }
  if (m === 'amble' || m === 'dig' || m === 'creep') {
    if (behavior === 'rest' || behavior === 'sleep' || behavior === 'curl' || behavior === 'freeze') return 'idle';
    if (behavior === 'scurry' || behavior === 'startle') return 'run';
    return 'walk';
  }
  return undefined;
}

function makeFixedFrame(x: number, y: number, z: number): InsectFrame {
  const frame = makeFrame();
  frame.position.set(x, y, z);
  frame.up.copy(UP_Y);
  frame.forward.copy(FWD_X);
  frame.across.set(0, 0, 1);
  return frame;
}

function makeStaticProvider(frame: InsectFrame) {
  return () => frame;
}

function buildMotionForAgent(
  meta: WoodlandFaunaSpeciesMeta,
  model: AnimalModel,
  phase: number,
  ground: InsectSurface,
  water: InsectSurface,
  bed: InsectSurface,
  home: InsectFrame,
  perchFrame: InsectFrame,
  behavior: StoryFaunaBehaviorId,
  customPath?: (seconds: number, out: THREE.Vector2) => void
): MotionFn {
  const key = meta.animaKey;
  const flower = makeStaticProvider(perchFrame);
  const perch = makeStaticProvider(perchFrame);

  // Dedicated factories for the original 8 core insects
  if (meta.packKey === 'core') {
    try {
      if (key === 'dragonfly') {
        return makeDragonfly({
          water,
          phase,
          length: customPath ? undefined : Math.max(0.08, meta.nativeSpan * 1.6),
          width: customPath ? undefined : Math.max(0.05, meta.nativeSpan * 1.0),
          clearance: Math.max(0.04, meta.nativeSpan * 0.8),
          path: customPath,
        }) as MotionFn;
      }
      if (key === 'damselfly') {
        return makeDamselfly({ model: model as never, perch, phase }) as MotionFn;
      }
      if (key === 'caddisfly') {
        return makeCaddisfly({ model: model as never, perch, phase }) as MotionFn;
      }
      if (key === 'hoverfly') {
        return makeHoverfly({ model: model as never, flower, home, phase }) as MotionFn;
      }
      if (key === 'hawk-moth') {
        return makeHawkMoth({ model: model as never, flower, home, phase }) as MotionFn;
      }
      if (key === 'bumblebee') {
        return makeBumblebee({ model: model as never, flower, home, phase }) as MotionFn;
      }
      if (key === 'ground-beetle') {
        return makeGroundBeetle({ ground, phase, path: customPath }) as unknown as MotionFn;
      }
      if (key === 'whirligig-beetle') {
        return makeWhirligig({ model: model as never, water, phase }) as MotionFn;
      }
    } catch {
      // Fall through to generic motion factory if core signature fails
    }
  }

  // Extended insect packs
  if (meta.isInsectPack) {
    try {
      return makeFieldInsect({
        model: model as never,
        ground,
        water,
        home,
        flower,
        perch,
        phase,
      } as never) as MotionFn;
    } catch {
      // Fallback below
    }
  }

  // Animal packs (birds, fish, amphibians, reptiles, mammals, litter, gastropods, twilight)
  const activity = mapBehaviorToActivity(meta, behavior);
  const baseOpts: Record<string, unknown> = {
    model,
    ground,
    water,
    bed,
    home,
    flower,
    perch,
    phase,
    path: customPath,
  };
  if (activity) {
    try {
      return makeAnimalMotion({ ...baseOpts, activity } as never) as MotionFn;
    } catch {
      // Retry without activity if species restricts that gait (e.g. young birds / dust-bathe)
    }
  }
  try {
    return makeAnimalMotion(baseOpts as never) as MotionFn;
  } catch {
    // Last-resort minimal options without custom path
    return makeAnimalMotion({
      model,
      ground,
      water,
      home,
      flower,
      perch,
      phase,
    } as never) as MotionFn;
  }
}

export class WoodlandFaunaRuntime {
  public readonly group = new THREE.Group();
  private config: StoryFaunaConfig;
  private meta: WoodlandFaunaSpeciesMeta;
  private readonly seedBase: number;
  private readonly previewMode: boolean;
  private readonly onReady?: () => void;
  private readonly onError?: (err: Error) => void;

  private animalGroup: AnimalGroup | null = null;
  private model: AnimalModel | null = null;
  private agents: AgentState[] = [];
  private loaded = false;
  private loadError: Error | null = null;
  private disposed = false;
  private loadToken = 0;

  private time = 0;
  private lastCueNonce = 0;
  private view = makeAnimalView({
    maxDistance: 280,
    nearSpans: 5000,
    closeSpans: 5000,
  });

  // Dynamic surface sampling references updated each tick
  private currentGroundFn: ((wx: number, wz: number) => number) | null = null;
  private currentOriginX = 0;
  private currentOriginY = 0;
  private currentOriginZ = 0;
  private currentWaterY = 0;

  private readonly _tmpPos = new THREE.Vector3();
  private readonly _tmpPose: AnimalPose = {
    position: new THREE.Vector3(),
    up: new THREE.Vector3(0, 1, 0),
    forward: new THREE.Vector3(1, 0, 0),
  };
  private readonly _heroLocalPos = new THREE.Vector3();
  private hasHeroLocalPos = false;

  constructor(
    initialConfig: StoryFaunaConfig,
    seedKey: string,
    options?: WoodlandFaunaRuntimeOptions
  ) {
    this.config = { ...initialConfig };
    this.meta = getWoodlandFaunaMeta(initialConfig.speciesId);
    this.seedBase = hashSeed(seedKey || this.meta.id);
    this.previewMode = Boolean(options?.previewMode);
    this.onReady = options?.onReady;
    this.onError = options?.onError;
    this.lastCueNonce = initialConfig.cueNonce ?? 0;
    this.group.name = `woodland_fauna_${this.meta.id}`;
    void this.ensureLoaded();
  }

  public isLoaded(): boolean {
    return this.loaded;
  }

  public getLoadError(): Error | null {
    return this.loadError;
  }

  public getNativeSpan(): number {
    return this.model?.span ?? this.meta.nativeSpan ?? 0.25;
  }

  public getHeroLocalPosition(out: THREE.Vector3): THREE.Vector3 | null {
    if (!this.hasHeroLocalPos) return null;
    return out.copy(this._heroLocalPos);
  }

  public getHeroBounds(out: THREE.Box3): THREE.Box3 | null {
    if (!this.hasHeroLocalPos || !this.model) return null;
    const span = Math.max(0.004, this.model.span || this.meta.nativeSpan || 0.25);
    const half = span * 0.52;
    const cx = this._heroLocalPos.x;
    const cy = this._heroLocalPos.y;
    const cz = this._heroLocalPos.z;

    out.makeEmpty();
    const m = new THREE.Matrix4();
    const localBox = new THREE.Box3();
    const meshBox = new THREE.Box3();
    const maxAllowedExtent = span * 4.5;

    if (this.animalGroup) {
      for (const part of this.animalGroup.parts) {
        const mesh = part.mesh as THREE.Mesh & { isInstancedMesh?: boolean; count?: number; getMatrixAt?: (i: number, out: THREE.Matrix4) => void };
        if (!mesh.visible) continue;
        const geo = part.geo;
        if (!geo) continue;
        if (!geo.boundingBox) geo.computeBoundingBox();
        if (!geo.boundingBox) continue;

        if (mesh.isInstancedMesh && mesh.getMatrixAt && (mesh.count ?? 0) > 0) {
          const count = Math.min(mesh.count ?? 0, 1);
          for (let i = 0; i < count; i++) {
            mesh.getMatrixAt(i, m);
            localBox.copy(geo.boundingBox).applyMatrix4(m);
            if (
              Number.isFinite(localBox.min.x) &&
              localBox.getSize(this._tmpPos).length() < maxAllowedExtent
            ) {
              out.union(localBox);
            }
          }
        } else if (!mesh.isInstancedMesh) {
          meshBox.copy(geo.boundingBox);
          // SkinnedMesh bones deform around heroLocalPos; place bounds near the hero position
          const size = meshBox.getSize(this._tmpPos);
          if (size.length() > 0 && size.length() < maxAllowedExtent) {
            out.expandByPoint(
              this._tmpPos.set(cx - half, cy - Math.min(half, size.y * 0.45), cz - half)
            );
            out.expandByPoint(
              this._tmpPos.set(cx + half, cy + Math.max(half * 0.7, size.y * 0.55), cz + half)
            );
          }
        }
      }
    }

    if (out.isEmpty()) {
      out.set(
        new THREE.Vector3(cx - half, cy - half * 0.5, cz - half),
        new THREE.Vector3(cx + half, cy + half * 0.5, cz + half)
      );
    }
    return out;
  }

  public updateConfig(next: StoryFaunaConfig): void {
    const prevSpecies = this.meta.id;
    const prevBehavior = this.config.behavior;
    const prevCount = this.config.count;
    const prevRadius = this.config.wanderRadius;
    const prevCue = this.lastCueNonce;

    this.config = { ...next };
    this.meta = getWoodlandFaunaMeta(next.speciesId);

    const nextCue = next.cueNonce ?? 0;
    if (nextCue !== prevCue) {
      this.lastCueNonce = nextCue;
      this.triggerScatter();
    }

    if (this.meta.id !== prevSpecies) {
      void this.ensureLoaded();
      return;
    }

    if (
      this.loaded &&
      this.model &&
      (next.count !== prevCount ||
        next.behavior !== prevBehavior ||
        Math.abs(next.wanderRadius - prevRadius) > 0.2)
    ) {
      this.rebuildAgents();
    }
  }

  public triggerScatter(): void {
    for (let i = 0; i < this.agents.length; i++) {
      const a = this.agents[i];
      const ang = seededRand(this.seedBase, i * 17 + Math.floor(this.time * 10)) * Math.PI * 2;
      const burst = this.meta.domain === 'air' ? 2.4 : 1.6;
      a.fleeVelX = Math.cos(ang) * burst;
      a.fleeVelZ = Math.sin(ang) * burst;
      a.scareTimer = 2.6;
    }
  }

  private async ensureLoaded(): Promise<void> {
    const token = ++this.loadToken;
    this.loaded = false;
    this.loadError = null;
    this.disposeGroupOnly();

    const meta = this.meta;
    try {
      const lib = await loadPackFromCdn(meta.packFile);
      if (this.disposed || token !== this.loadToken) return;
      const model = lib.get(meta.animaKey as never) as AnimalModel | undefined;
      if (!model) {
        throw new Error(`Species "${meta.animaKey}" not found inside ${meta.packFile}`);
      }
      this.model = model;
      this.rebuildAgents();
      this.loaded = true;

      // Immediately place first pose so root.visible flips true and Box3 is accurate for preview framing
      this.update({ dt: 0.016, groupWorldPos: this._tmpPos.set(0, 0, 0) });
      this.onReady?.();
    } catch (err) {
      if (this.disposed || token !== this.loadToken) return;
      const error = err instanceof Error ? err : new Error(String(err));
      this.loadError = error;
      this.onError?.(error);
    }
  }

  private createGroundSurface(): InsectSurface {
    return makeSurface({
      origin: new THREE.Vector3(0, 0, 0),
      height: (lx: number, lz: number) => {
        if (this.previewMode || !this.currentGroundFn) return 0;
        const wy = this.currentGroundFn(this.currentOriginX + lx, this.currentOriginZ + lz);
        return Number.isFinite(wy) ? wy - this.currentOriginY : 0;
      },
    });
  }

  private createWaterSurface(): InsectSurface {
    return makeSurface({
      origin: new THREE.Vector3(0, 0, 0),
      height: () => {
        if (this.previewMode) return 0;
        return this.currentWaterY - this.currentOriginY;
      },
    });
  }

  private createBedSurface(): InsectSurface {
    return makeSurface({
      origin: new THREE.Vector3(0, 0, 0),
      height: (lx: number, lz: number) => {
        if (this.previewMode) return -0.35;
        if (!this.currentGroundFn) return this.currentWaterY - this.currentOriginY - 0.6;
        const wy = this.currentGroundFn(this.currentOriginX + lx, this.currentOriginZ + lz);
        return Number.isFinite(wy) ? wy - this.currentOriginY : this.currentWaterY - this.currentOriginY - 0.6;
      },
    });
  }

  private rebuildAgents(): void {
    this.disposeGroupOnly();
    const model = this.model;
    if (!model) return;

    const meta = this.meta;
    const count = this.previewMode
      ? 1
      : Math.max(1, Math.min(meta.maxCount, Math.round(this.config.count)));

    const group = meta.isInsectPack
      ? (makeInsectGroup(this.group, model as never, count) as unknown as AnimalGroup)
      : makeAnimalGroup(this.group, model as never, count, { batchFar: false });

    // Prevent transparent insect/bird wings from casting opaque rectangular shadows
    for (const part of group.parts) {
      part.mesh.castShadow = !part.side;
      part.mesh.receiveShadow = true;
    }

    this.animalGroup = group;

    const ground = this.createGroundSurface();
    const water = this.createWaterSurface();
    const bed = this.createBedSurface();

    const span = Math.max(0.008, model.span || meta.nativeSpan || 0.25);
    const orbitRadius = this.previewMode
      ? Math.max(0.04, Math.min(0.45, span * 0.42))
      : Math.max(0.35, this.config.wanderRadius);

    const agents: AgentState[] = [];
    for (let i = 0; i < count; i++) {
      const r1 = seededRand(this.seedBase, i * 11 + 1);
      const r2 = seededRand(this.seedBase, i * 11 + 2);
      const r3 = seededRand(this.seedBase, i * 11 + 3);
      const phase = r1 * Math.PI * 2;
      const dist = this.previewMode ? 0 : orbitRadius * (0.15 + 0.72 * Math.sqrt(r2));
      const ang = r3 * Math.PI * 2;
      const homeX = Math.cos(ang) * dist;
      const homeZ = Math.sin(ang) * dist;

      const scaleVar = Math.max(0, Math.min(0.8, this.config.sizeVariation ?? 0.25));
      const scaleMul = this.previewMode ? 1 : 1 + (r2 - 0.5) * 2 * scaleVar;
      const speedMul = this.previewMode ? 1 : 0.85 + r3 * 0.35;

      const homeY = this.previewMode
        ? 0
        : meta.domain === 'air'
        ? Math.max(0.35, this.config.altitude)
        : 0;
      const home = makeFixedFrame(homeX, homeY, homeZ);
      const perchFrame = makeFixedFrame(homeX, Math.max(0, homeY - 0.15), homeZ);

      const customPath = this.previewMode
        ? (seconds: number, out: THREE.Vector2) => {
            const w = seconds * 0.55 + phase;
            out.set(Math.cos(w) * orbitRadius * 0.25, Math.sin(w) * orbitRadius * 0.18);
          }
        : (seconds: number, out: THREE.Vector2) => {
            const w = seconds * (0.32 + 0.12 * speedMul) + phase;
            const lx = homeX + Math.sin(w) * orbitRadius * 0.55 + Math.cos(w * 2.1 + phase) * orbitRadius * 0.14;
            const lz = homeZ + Math.cos(w * 0.85) * orbitRadius * 0.52 + Math.sin(w * 1.7) * orbitRadius * 0.12;
            out.set(lx, lz);
          };

      const motion = buildMotionForAgent(
        meta,
        model,
        phase,
        ground,
        water,
        bed,
        home,
        perchFrame,
        this.config.behavior,
        customPath
      );

      agents.push({
        seed: r1,
        phase,
        homeX,
        homeZ,
        scaleMul,
        speedMul,
        motion,
        lastPos: new THREE.Vector3(homeX, homeY, homeZ),
        fleeOffsetX: 0,
        fleeOffsetZ: 0,
        fleeVelX: 0,
        fleeVelZ: 0,
        scareTimer: 0,
      });
    }

    this.agents = agents;
  }

  public update(opts: WoodlandFaunaUpdateOptions): void {
    const { dt, camera, sampleGroundY, waterSurfaceY, actorPositions, groupWorldPos, externalScale } = opts;
    if (this.disposed || !this.animalGroup || !this.model) return;

    const clampedDt = Math.min(0.05, Math.max(0.001, dt));
    const speedFactor = this.previewMode
      ? Math.max(0.35, Math.min(1.4, this.config.speed || 0.85))
      : Math.max(0.05, (this.config.speed || 1) * (0.55 + (this.config.activity ?? 0.7) * 0.65));
    const isResting =
      !this.previewMode &&
      (this.config.behavior === 'rest' ||
        this.config.behavior === 'sleep' ||
        this.config.behavior === 'freeze' ||
        this.config.behavior === 'bask' ||
        this.config.behavior === 'curl');

    this.time += clampedDt * (isResting ? 0.25 : speedFactor);

    this.currentGroundFn = sampleGroundY ?? null;
    if (groupWorldPos) {
      this.currentOriginX = groupWorldPos.x;
      this.currentOriginY = groupWorldPos.y;
      this.currentOriginZ = groupWorldPos.z;
    } else {
      this.currentOriginX = 0;
      this.currentOriginY = 0;
      this.currentOriginZ = 0;
    }
    this.currentWaterY = waterSurfaceY ?? this.currentOriginY;

    if (camera) {
      this.view.update(camera);
    }

    const activeView = camera ? this.view : null;
    const extScale =
      externalScale != null && Number.isFinite(externalScale) && externalScale > 0
        ? externalScale
        : 1;
    const baseSize = this.previewMode
      ? 1
      : Math.max(0.05, (this.config.size || 1) * extScale);
    const meta = this.meta;
    const shyness = this.previewMode ? 0 : Math.max(0, Math.min(1, this.config.shyness ?? 0.5));
    const altOffset = this.previewMode
      ? 0
      : meta.domain === 'air'
      ? Math.max(0, this.config.altitude - meta.defaultAltitude)
      : meta.domain === 'underwater'
      ? this.config.altitude
      : 0;

    this.hasHeroLocalPos = false;
    this.animalGroup.reset(activeView);

    for (let i = 0; i < this.agents.length; i++) {
      const a = this.agents[i];
      let pose: AnimalPose | null | undefined = null;
      try {
        pose = a.motion({ seconds: this.time * a.speedMul, wind: ZERO_WIND });
      } catch {
        continue;
      }
      if (!pose || pose.visible === false) continue;

      // Update gentle flee / scatter offsets in scene mode
      if (!this.previewMode) {
        if (actorPositions && actorPositions.length > 0 && shyness > 0.05) {
          const wx = this.currentOriginX + pose.position.x + a.fleeOffsetX;
          const wz = this.currentOriginZ + pose.position.z + a.fleeOffsetZ;
          const triggerDist = 1.6 + shyness * 2.6;
          for (let j = 0; j < actorPositions.length; j++) {
            const actor = actorPositions[j];
            const dx = wx - actor.x;
            const dz = wz - actor.z;
            const dSq = dx * dx + dz * dz;
            if (dSq > 0.0001 && dSq < triggerDist * triggerDist) {
              const d = Math.sqrt(dSq);
              const push = (1 - d / triggerDist) * shyness * 2.2;
              a.fleeVelX += (dx / d) * push * clampedDt * 6;
              a.fleeVelZ += (dz / d) * push * clampedDt * 6;
              a.scareTimer = Math.max(a.scareTimer, 1.5);
            }
          }
        }
        a.fleeOffsetX += a.fleeVelX * clampedDt;
        a.fleeOffsetZ += a.fleeVelZ * clampedDt;
        const damp = Math.exp(-clampedDt * (a.scareTimer > 0 ? 1.8 : 0.9));
        a.fleeVelX *= damp;
        a.fleeVelZ *= damp;
        if (a.scareTimer > 0) {
          a.scareTimer = Math.max(0, a.scareTimer - clampedDt);
        } else {
          const returnDamp = Math.exp(-clampedDt * 0.65);
          a.fleeOffsetX *= returnDamp;
          a.fleeOffsetZ *= returnDamp;
        }
      }

      const finalScale = Math.max(0.05, baseSize * a.scaleMul * (pose.scale ?? 1));
      const localX = pose.position.x + a.fleeOffsetX;
      const localY = pose.position.y + altOffset;
      const localZ = pose.position.z + a.fleeOffsetZ;

      if (!this.hasHeroLocalPos) {
        this._heroLocalPos.set(localX, localY, localZ);
        this.hasHeroLocalPos = true;
      }
      a.lastPos.set(localX, localY, localZ);

      // animaJS group.js & skin.js premultiply by root.matrixWorld.invert(), so
      // pose.position (and any world-space foot targets) must be passed in WORLD space.
      this._tmpPose.position.set(
        this.currentOriginX + localX,
        this.currentOriginY + localY,
        this.currentOriginZ + localZ
      );

      let placedFeet = pose.feet;
      if (
        !this.previewMode &&
        pose.feet &&
        pose.feet.length > 0 &&
        (this.currentOriginX !== 0 || this.currentOriginY !== 0 || this.currentOriginZ !== 0)
      ) {
        placedFeet = pose.feet.map((f) => ({
          ...f,
          position: new THREE.Vector3(
            f.position.x + this.currentOriginX,
            f.position.y + this.currentOriginY,
            f.position.z + this.currentOriginZ
          ),
        }));
      }

      const placed: AnimalPose = {
        ...pose,
        position: this._tmpPose.position,
        ...(placedFeet ? { feet: placedFeet } : {}),
        scale: finalScale,
      };

      try {
        this.animalGroup.place(placed);
      } catch {
        // Keep other agents alive even if one frame exceeds local bounds
      }
    }

    try {
      this.animalGroup.finish();
    } catch {
      // Ignore finish errors on disposed/partial groups
    }
  }

  private disposeGroupOnly(): void {
    if (this.animalGroup) {
      try {
        this.animalGroup.dispose();
      } catch {
        // ignore
      }
      this.animalGroup = null;
    }
    this.agents = [];
    this.hasHeroLocalPos = false;
  }

  public dispose(): void {
    this.disposed = true;
    this.loadToken++;
    this.disposeGroupOnly();
    this.model = null;
  }
}
