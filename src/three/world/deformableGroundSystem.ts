import * as THREE from 'three';
import {
  createReactiveGround,
  type GroundStamp,
  type ReactiveGround,
  type ReactiveMaterial,
  type ReactiveQuality,
  type ReactiveSample,
} from 'groundsjs/nodes';

export type DeformableGroundSurfaceKind = ReactiveMaterial;
export type DeformableGroundQuality = ReactiveQuality;

export const GROUNDS_JS_DEFAULT_DEPTH: Record<ReactiveMaterial, number> = {
  snow: 0.46,
  mud: 0.155,
  sand: 0.124,
  wetSand: 0.074,
};

export interface DeformableGroundConfig {
  enabled: boolean;
  surfaceKind: DeformableGroundSurfaceKind;
  quality: DeformableGroundQuality;
  /** Maximum compression depth in metres (snow default 0.46m, mud 0.155m, sand 0.124m, wetSand 0.074m) */
  depth: number;
  /** Scale of GroundsJS natural surface drifts/undulations (0 = exact terrain only) */
  relief: number;
  /** Width of the sliding high-res reactive tracking window in metres */
  size: number;
  /** Fresh snowfall refill rate in metres per second (0..0.015) */
  snowfall: number;
  /** Wind transport strength for loose snow & dry sand (0..1) */
  wind: number;
  /** World snow blanket coverage (0..1) so trees, props & mountains match GroundsJS snow */
  snowCoverage: number;
}

export function createDefaultDeformableGroundConfig(): DeformableGroundConfig {
  return {
    enabled: false,
    surfaceKind: 'snow',
    quality: 'medium',
    depth: GROUNDS_JS_DEFAULT_DEPTH.snow,
    relief: 0.12,
    size: 16,
    snowfall: 0,
    wind: 0,
    snowCoverage: 0,
  };
}

export interface DeformableGroundSystem {
  readonly group: THREE.Group;
  readonly config: DeformableGroundConfig;
  /** True when the underlying GroundsJS ReactiveGround needs to be rebuilt (material/quality/depth/relief/size changed) */
  needsRebuild: (next: DeformableGroundConfig) => boolean;
  applyLiveParams: (next: DeformableGroundConfig) => void;
  moveWindow: (x: number, z: number) => void;
  stampFoot: (params: {
    x: number;
    z: number;
    fromX?: number;
    fromZ?: number;
    yawRad: number;
    side: -1 | 1;
    width?: number;
    length?: number;
    pressure?: number;
    impact?: number;
    drag?: boolean;
  }) => boolean;
  stampProp: (params: {
    x: number;
    z: number;
    fromX?: number;
    fromZ?: number;
    width?: number;
    length?: number;
    pressure?: number;
  }) => boolean;
  surfaceAt: (x: number, z: number) => ReactiveSample | null;
  clear: () => void;
  stepAndUpdate: (dt: number) => void;
  dispose: () => void;
}

/**
 * Wraps the official GroundsJS WebGPU/TSL ReactiveGround (`groundsjs/nodes`) so it conforms
 * directly to StoryMaker's island terrain, uses StoryMaker's scene sun & shadows, and stamps
 * real-time footprints, snow banks, loose snow chunks, mud seepage film, and prop tracks.
 */
export function createDeformableGroundSystem(params: {
  centerX: number;
  centerZ: number;
  sampleGroundY: (x: number, z: number) => number;
  config: DeformableGroundConfig;
}): DeformableGroundSystem {
  const cfg: DeformableGroundConfig = { ...params.config };
  const sampleScratch: Partial<ReactiveSample> & { normal: [number, number, number] } = {
    normal: [0, 1, 0],
  };

  let reactive: ReactiveGround | null = null;
  const holder = new THREE.Group();
  holder.name = 'GroundsJSReactiveHost';

  if (cfg.enabled) {
    // Lift undisturbed reactive top by full compression depth (+ 3cm margin) above the underlying
    // island mesh so even the deepest 100%-compressed footprints stay completely above the base
    // terrain and never let the flat terrain poke through GroundsJS's sculpted cavity floor.
    const safeDepth = THREE.MathUtils.clamp(cfg.depth, 0.03, 0.75);
    const bedLift = safeDepth + 0.03;
    reactive = createReactiveGround({
      material: cfg.surfaceKind,
      quality: cfg.quality,
      depth: safeDepth,
      relief: THREE.MathUtils.clamp(cfg.relief, 0, 1.5),
      size: THREE.MathUtils.clamp(cfg.size, 8, 28),
      centre: [params.centerX, params.centerZ],
      snowfall: THREE.MathUtils.clamp(cfg.snowfall, 0, 0.02),
      wind: THREE.MathUtils.clamp(cfg.wind, 0, 1),
      light: 'daylight',
      height: (x: number, z: number) => params.sampleGroundY(x, z) + bedLift,
    });
    reactive.group.name = 'GroundsJSReactiveGround';
    holder.add(reactive.group);
    reactive.update();
  }

  return {
    group: holder,
    config: cfg,
    needsRebuild(next) {
      return (
        next.enabled !== cfg.enabled ||
        next.surfaceKind !== cfg.surfaceKind ||
        next.quality !== cfg.quality ||
        Math.abs(next.depth - cfg.depth) > 0.004 ||
        Math.abs(next.relief - cfg.relief) > 0.01 ||
        Math.abs(next.size - cfg.size) > 0.25
      );
    },
    applyLiveParams(next) {
      cfg.snowfall = next.snowfall;
      cfg.wind = next.wind;
      cfg.snowCoverage = next.snowCoverage;
      reactive?.setWeather({
        snowfall: THREE.MathUtils.clamp(next.snowfall, 0, 0.02),
        wind: THREE.MathUtils.clamp(next.wind, 0, 1),
      });
    },
    moveWindow(x, z) {
      reactive?.move(x, z);
    },
    stampFoot({ x, z, fromX, fromZ, yawRad, side, width = 0.14, length = 0.28, pressure = 0.96, impact = 0.3, drag = false }) {
      if (!reactive) return false;
      const mark: GroundStamp = {
        kind: 'foot',
        x,
        z,
        ...(fromX !== undefined && fromZ !== undefined ? { fromX, fromZ } : {}),
        dx: Math.sin(yawRad),
        dz: Math.cos(yawRad),
        side,
        width,
        length,
        pressure,
        impact,
        drag,
      };
      return reactive.stamp(mark);
    },
    stampProp({ x, z, fromX, fromZ, width = 0.38, length = 0.48, pressure = 0.92 }) {
      if (!reactive) return false;
      const dx = fromX !== undefined ? x - fromX : 0;
      const dz = fromZ !== undefined ? z - fromZ : 1;
      const len = Math.hypot(dx, dz);
      const mark: GroundStamp = {
        kind: 'sledge',
        x,
        z,
        ...(fromX !== undefined && fromZ !== undefined ? { fromX, fromZ } : {}),
        dx: len > 1e-4 ? dx / len : 0,
        dz: len > 1e-4 ? dz / len : 1,
        width,
        length,
        pressure,
        drag: true,
      };
      return reactive.stamp(mark);
    },
    surfaceAt(x, z) {
      if (!reactive) return null;
      return reactive.surfaceAt(x, z, sampleScratch);
    },
    clear() {
      reactive?.clear();
    },
    stepAndUpdate(dt) {
      if (!reactive) return;
      reactive.step(THREE.MathUtils.clamp(dt, 0.001, 0.08));
      reactive.update();
    },
    dispose() {
      if (reactive) {
        holder.remove(reactive.group);
        reactive.dispose();
        reactive = null;
      }
    },
  };
}
