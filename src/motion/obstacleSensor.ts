/**
 * Obstacle Sensor — Forward spatial probing (shin, waist, chest, overhead clearance,
 * depth/top-surface, and ledge drop-off) integrated with Stride's MIT `createSolidWorld`
 * and `probeTraversal`, plus Story Mode `StageSenseScannedTarget` colliders.
 */
import * as THREE from 'three';
import {
  createSolidWorld,
  probeTraversal,
  type StrideActionPlan,
  type StrideActor,
  type StrideSolidBounds,
  type StrideSolidWorld,
} from '../vendor/stride/core.js';
import type { StageSenseScannedTarget } from '../components/story/storyStageSense';

export interface ObstacleColliderBox extends StrideSolidBounds {
  id: string;
  label?: string;
  tags?: string[];
  climbable?: boolean;
  seatable?: boolean;
  /** Optional bottom Y of an overhead obstacle (arch/branch/tunnel ceiling). */
  ceilingY?: number;
}

export interface ProbeHit {
  hit: boolean;
  distance: number;
  heightAboveFoot: number;
  colliderId?: string;
  label?: string;
}

export interface ObstacleSensorSnapshot {
  /** Shin probe (~0.22–0.38m height): low curbs, logs, steps. */
  shin: ProbeHit;
  /** Waist probe (~0.75–0.98m height): fences, rails, vaultable barriers. */
  waist: ProbeHit;
  /** Chest probe (~1.25–1.5m height): tall walls, climbable ledges. */
  chest: ProbeHit;
  /** Overhead clearance probe above head for standing/jumping/vaulting. */
  overheadClear: boolean;
  /** Measured clearance above feet to the nearest ceiling/overhang (Infinity if open sky). */
  overheadClearanceMeters: number;
  /** Estimated top surface Y of the nearest forward obstacle relative to world origin. */
  obstacleTopY: number | null;
  /** Estimated obstacle height above character feet (meters). */
  obstacleHeight: number;
  /** Estimated obstacle thickness/depth along travel direction (meters). */
  obstacleDepth: number;
  /** True when a walkable top surface exists behind the front face (vault/climb/step). */
  hasValidLanding: boolean;
  /** Drop height below feet if continuing forward off the current edge (0 if flat/uphill). */
  dropAheadMeters: number;
  /** Ground height directly under the character. */
  groundY: number;
  /** True when the obstacle is explicitly flagged climbable or tall-accessible. */
  obstacleClimbable: boolean;
  /** Nearest forward collider metadata (if any). */
  nearestCollider: ObstacleColliderBox | null;
  /** Optional native traversal plan computed by Stride's `probeTraversal`. */
  stridePlan: StrideActionPlan | null;
}

export interface ObstacleSensorConfig {
  /** Forward probe distance in meters (scales gently with character leg length). */
  probeRangeMeters: number;
  /** Standing height of character used for overhead clearance check (meters). */
  standingHeightMeters: number;
  /** Crouched/crawling height used to confirm crawl-fit clearance (meters). */
  crawlHeightMeters: number;
  /** Horizontal probe sampling step for depth measurement (meters). */
  depthSampleStepMeters: number;
  /** Maximum depth to scan across an obstacle before classifying as deep/wall (meters). */
  maxDepthScanMeters: number;
  /** Drop distance lookahead ahead of the actor's feet (meters). */
  dropLookaheadMeters: number;
}

export const DEFAULT_OBSTACLE_SENSOR_CONFIG: ObstacleSensorConfig = {
  probeRangeMeters: 1.15,
  standingHeightMeters: 1.72,
  crawlHeightMeters: 0.78,
  depthSampleStepMeters: 0.14,
  maxDepthScanMeters: 1.4,
  dropLookaheadMeters: 0.65,
};

/**
 * Converts Story Mode `StageSenseScannedTarget` entries into Stride-compatible
 * world-space collider boxes while preserving seatable/climbable hints.
 */
export function stageSenseTargetsToColliders(
  targets: StageSenseScannedTarget[]
): ObstacleColliderBox[] {
  const out: ObstacleColliderBox[] = [];
  for (const t of targets) {
    const cx = t.center[0];
    const cz = t.center[2];
    const hx = Math.max(0.08, t.size[0] * 0.5);
    const hz = Math.max(0.08, t.size[2] * 0.5);
    const base = t.minY;
    const top = Math.max(base + 0.08, t.tags.includes('sit') ? t.contactPin[1] : t.maxY);
    const lowerName = (t.name ?? '').toLowerCase();
    const isOverhead = /\b(arch|bridge|tunnel|branch|ceiling|overhang|beam|roof|cave)\b/.test(
      lowerName
    );
    out.push({
      id: t.id,
      label: t.name,
      tags: t.tags,
      minX: cx - hx,
      maxX: cx + hx,
      minZ: cz - hz,
      maxZ: cz + hz,
      base,
      top,
      climbable:
        t.tags.includes('climb') ||
        t.tags.includes('stepOver') ||
        !/\b(glass|invisible|barrier)\b/.test(lowerName),
      seatable: t.tags.includes('sit'),
      ...(isOverhead ? { ceilingY: base } : {}),
    });
  }
  return out;
}

/**
 * Converts a Three.js Box3 into an ObstacleColliderBox.
 */
export function box3ToCollider(
  id: string,
  box: THREE.Box3,
  options?: { label?: string; climbable?: boolean; seatable?: boolean; ceilingY?: number }
): ObstacleColliderBox {
  return {
    id,
    label: options?.label,
    minX: box.min.x,
    maxX: box.max.x,
    minZ: box.min.z,
    maxZ: box.max.z,
    base: box.min.y,
    top: box.max.y,
    climbable: options?.climbable ?? true,
    seatable: options?.seatable ?? false,
    ceilingY: options?.ceilingY,
  };
}

function emptyHit(heightAboveFoot: number): ProbeHit {
  return { hit: false, distance: Infinity, heightAboveFoot };
}

function boxContainsXZ(b: ObstacleColliderBox, x: number, z: number, pad = 0): boolean {
  return x >= b.minX - pad && x <= b.maxX + pad && z >= b.minZ - pad && z <= b.maxZ + pad;
}

export class ObstacleSensor {
  public config: ObstacleSensorConfig;
  private colliders: ObstacleColliderBox[] = [];
  private solidWorld: StrideSolidWorld | null = null;
  private extraMeshes: THREE.Object3D[] = [];

  constructor(config?: Partial<ObstacleSensorConfig>) {
    this.config = { ...DEFAULT_OBSTACLE_SENSOR_CONFIG, ...(config ?? {}) };
  }

  /** Replaces active collider boxes and rebuilds Stride's real `createSolidWorld`. */
  public setColliders(
    colliders: ObstacleColliderBox[],
    heightAt?: (x: number, z: number, supportY?: number) => number,
    meshes?: THREE.Object3D[]
  ): void {
    this.colliders = colliders;
    this.extraMeshes = meshes ?? [];
    if (colliders.length > 0 || this.extraMeshes.length > 0) {
      const solidInputs: Array<THREE.Object3D | StrideSolidBounds> = [
        ...colliders,
        ...this.extraMeshes,
      ];
      this.solidWorld = createSolidWorld(solidInputs, heightAt ? { heightAt } : undefined);
    } else {
      this.solidWorld = null;
    }
  }

  public getSolidWorld(): StrideSolidWorld | null {
    return this.solidWorld;
  }

  public refresh(): void {
    this.solidWorld?.refresh();
  }

  /** Returns the nearest seatable collider within radius meters, if any. */
  public findNearestSeatable(
    pos: [number, number, number],
    maxRadius = 2.0
  ): ObstacleColliderBox | null {
    let best: ObstacleColliderBox | null = null;
    let bestDist = maxRadius;
    for (const c of this.colliders) {
      if (!c.seatable) continue;
      const cx = (c.minX + c.maxX) * 0.5;
      const cz = (c.minZ + c.maxZ) * 0.5;
      const d = Math.hypot(cx - pos[0], cz - pos[2]);
      const radPad = Math.max(c.maxX - c.minX, c.maxZ - c.minZ) * 0.45;
      const surfaceD = Math.max(0, d - radPad);
      if (surfaceD <= bestDist) {
        bestDist = surfaceD;
        best = c;
      }
    }
    return best;
  }

  /** Measures overhead vertical clearance (feet -> lowest overhang/ceiling) at (x, footY, z). */
  public measureOverheadClearance(x: number, footY: number, z: number, radius = 0.24): number {
    let minClear = Infinity;
    for (const c of this.colliders) {
      if (typeof c.ceilingY !== 'number') continue;
      if (!boxContainsXZ(c, x, z, radius)) continue;
      if (c.ceilingY > footY + 0.15) {
        minClear = Math.min(minClear, c.ceilingY - footY);
      }
    }
    return minClear;
  }

  /**
   * Samples all 5 directional probes (shin, waist, chest, overhead, top-surface/depth)
   * plus drop-off lookahead and Stride's native `probeTraversal`.
   */
  public sense(params: {
    actorPos: [number, number, number];
    actorYawRad: number;
    moveDirXZ?: [number, number];
    sampleGroundY: (x: number, z: number) => number;
    legLengthMeters?: number;
    strideActor?: StrideActor | null;
    horizontalSpeed?: number;
    jumpPressed?: boolean;
    primaryHeld?: boolean;
  }): ObstacleSensorSnapshot {
    const {
      actorPos,
      actorYawRad,
      moveDirXZ,
      sampleGroundY,
      legLengthMeters = 0.86,
      strideActor = null,
      horizontalSpeed = 0,
      jumpPressed = false,
      primaryHeld = false,
    } = params;

    const footX = actorPos[0];
    const footY = actorPos[1];
    const footZ = actorPos[2];
    const groundY = sampleGroundY(footX, footZ);

    const dirLen = moveDirXZ ? Math.hypot(moveDirXZ[0], moveDirXZ[1]) : 0;
    const dx = dirLen > 0.05 ? moveDirXZ![0] / dirLen : Math.sin(actorYawRad);
    const dz = dirLen > 0.05 ? moveDirXZ![1] / dirLen : Math.cos(actorYawRad);

    const scale = Math.max(0.65, Math.min(1.4, legLengthMeters / 0.86));
    const shinH = 0.28 * scale;
    const waistH = 0.86 * scale;
    const chestH = 1.36 * scale;
    const range = this.config.probeRangeMeters * scale;

    const shin = emptyHit(shinH);
    const waist = emptyHit(waistH);
    const chest = emptyHit(chestH);

    // Sample forward along the probe ray in fine deterministic steps (no per-frame allocations)
    const steps = 10;
    let nearestCollider: ObstacleColliderBox | null = null;
    let nearestDist = Infinity;
    const recordNearest = (c: ObstacleColliderBox, dist: number) => {
      if (dist < nearestDist) {
        nearestDist = dist;
        nearestCollider = c;
      }
    };

    for (let i = 1; i <= steps; i++) {
      const dist = (range * i) / steps;
      const sx = footX + dx * dist;
      const sz = footZ + dz * dist;

      for (const c of this.colliders) {
        if (typeof c.ceilingY === 'number' && c.ceilingY > footY + 0.2) continue;
        if (!boxContainsXZ(c, sx, sz, 0.16)) continue;
        const baseY = c.base ?? sampleGroundY(sx, sz);

        const checkBand = (target: ProbeHit, probeY: number) => {
          if (target.hit) return;
          if (probeY >= baseY - 0.05 && probeY <= c.top) {
            target.hit = true;
            target.distance = dist;
            target.colliderId = c.id;
            target.label = c.label;
            recordNearest(c, dist);
          }
        };

        checkBand(shin, footY + shinH);
        checkBand(waist, footY + waistH);
        checkBand(chest, footY + chestH);
      }
    }

    let obstacleTopY: number | null = null;
    let obstacleHeight = 0;
    let obstacleDepth = 0;
    let hasValidLanding = false;

    const hitCollider = nearestCollider as ObstacleColliderBox | null;
    if (hitCollider) {
      obstacleTopY = hitCollider.top;
      obstacleHeight = Math.max(0, hitCollider.top - footY);

      // Estimate obstacle depth/thickness along travel ray
      const startD = Math.min(shin.distance, waist.distance, chest.distance);
      const safeStart = Number.isFinite(startD) ? startD : 0.2;
      let exitD = safeStart;
      for (
        let d = safeStart;
        d <= safeStart + this.config.maxDepthScanMeters;
        d += this.config.depthSampleStepMeters
      ) {
        const tx = footX + dx * d;
        const tz = footZ + dz * d;
        if (boxContainsXZ(hitCollider, tx, tz, 0.04)) {
          exitD = d;
        } else {
          break;
        }
      }
      obstacleDepth = Math.max(0.12, exitD - safeStart + this.config.depthSampleStepMeters * 0.5);

      // Validate overhead clearance above the obstacle's landing top
      const farX = footX + dx * (exitD + 0.35);
      const farZ = footZ + dz * (exitD + 0.35);
      const topClear = this.measureOverheadClearance(farX, hitCollider.top, farZ);
      hasValidLanding = topClear >= this.config.standingHeightMeters * 0.9;
    }

    // Overhead clearance right above the actor AND just ahead
    const hereClear = this.measureOverheadClearance(footX, footY, footZ);
    const aheadClear = this.measureOverheadClearance(
      footX + dx * 0.45,
      footY,
      footZ + dz * 0.45
    );
    const overheadClearanceMeters = Math.min(hereClear, aheadClear);
    const overheadClear = overheadClearanceMeters >= this.config.standingHeightMeters;

    // Ledge drop-off lookahead
    const lookX = footX + dx * this.config.dropLookaheadMeters;
    const lookZ = footZ + dz * this.config.dropLookaheadMeters;
    const aheadGroundY = this.solidWorld
      ? this.solidWorld.heightAt(lookX, lookZ, footY)
      : sampleGroundY(lookX, lookZ);
    const dropAheadMeters = Math.max(0, footY - aheadGroundY);

    // Optional native Stride probeTraversal query against our solid world
    let stridePlan: StrideActionPlan | null = null;
    if (strideActor && this.solidWorld) {
      stridePlan = probeTraversal(strideActor, this.solidWorld.heightAt, {
        game: true,
        clear: this.solidWorld.clear,
        canClimb: this.solidWorld.canClimb,
        jump: jumpPressed,
        seekClimb: primaryHeld || jumpPressed,
        walk: horizontalSpeed < 2.1,
        direction: Math.atan2(dx, dz),
      });
    }

    return {
      shin,
      waist,
      chest,
      overheadClear,
      overheadClearanceMeters,
      obstacleTopY,
      obstacleHeight,
      obstacleDepth,
      hasValidLanding,
      dropAheadMeters,
      groundY,
      obstacleClimbable: hitCollider ? hitCollider.climbable !== false : false,
      nearestCollider: hitCollider,
      stridePlan,
    };
  }
}
