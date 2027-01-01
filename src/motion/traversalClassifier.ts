/**
 * Deterministic Traversal Classifier.
 *
 * Classifies contextual transitions from obstacle height, depth/thickness,
 * overhead clearance, and current horizontal speed — delegating geometric
 * plan validation to Stride's MIT `planAction` when available.
 */
import { planAction, type StrideActionPlan, type StrideActor } from '../vendor/stride/core.js';
import type { ObstacleSensorSnapshot } from './obstacleSensor';

export type TraversalKind =
  | 'none'
  | 'stepUp'
  | 'jump'
  | 'shortHop'
  | 'vault'
  | 'climb'
  | 'drop'
  | 'blocked';

export interface TraversalThresholds {
  /** Maximum low obstacle height for automatic seamless step-up (meters). */
  stepUpMaxHeight: number;
  /** Minimum obstacle height worth triggering a step-up instead of flat walk (meters). */
  stepUpMinHeight: number;
  /** Minimum horizontal speed required for a full jump (m/s). */
  jumpMinSpeed: number;
  /** Minimum horizontal speed required for a waist-high vault (m/s). */
  vaultMinSpeed: number;
  /** Waist-high vault band [min, max] in meters (scaled by character leg length). */
  vaultHeightRange: [number, number];
  /** Maximum thickness/depth for a vaultable thin barrier (meters). */
  vaultMaxDepth: number;
  /** Climb / mantle height band [min, max] in meters (scaled by character leg length). */
  climbHeightRange: [number, number];
  /** Minimum drop height ahead to engage drop-off handling (meters). */
  dropMinHeight: number;
  /** Minimum overhead clearance required to jump or vault (meters). */
  minOverheadForAir: number;
  /** Minimum overhead clearance required to stand/climb comfortably (meters). */
  minOverheadForStand: number;
}

export const DEFAULT_TRAVERSAL_THRESHOLDS: TraversalThresholds = {
  stepUpMinHeight: 0.12,
  stepUpMaxHeight: 0.48,
  jumpMinSpeed: 1.05,
  vaultMinSpeed: 1.35,
  vaultHeightRange: [0.54, 1.08],
  vaultMaxDepth: 0.62,
  climbHeightRange: [0.55, 1.85],
  dropMinHeight: 0.46,
  minOverheadForAir: 1.9,
  minOverheadForStand: 1.65,
};

export interface TraversalDecision {
  kind: TraversalKind;
  /** True when the transition can trigger automatically without pressing Spacebar. */
  autoTrigger: boolean;
  /** Reason string for HUD/debug display. */
  reason: string;
  /** Target height delta relative to current feet (positive = up, negative = down). */
  heightDelta: number;
  /** Estimated obstacle depth/thickness (meters). */
  depthMeters: number;
  /** Optional validated Stride native action plan. */
  stridePlan: StrideActionPlan | null;
}

export interface TraversalClassifyInput {
  sensor: ObstacleSensorSnapshot;
  horizontalSpeed: number;
  hasMoveInput: boolean;
  primaryBuffered: boolean;
  primaryHeld: boolean;
  canCoyoteJump: boolean;
  isCrouchingOrCrawling: boolean;
  legLengthMeters?: number;
  strideActor?: StrideActor | null;
  thresholds?: Partial<TraversalThresholds>;
}

const NO_TRAVERSAL: TraversalDecision = {
  kind: 'none',
  autoTrigger: false,
  reason: 'clear path',
  heightDelta: 0,
  depthMeters: 0,
  stridePlan: null,
};

function tryStridePlan(
  actor: StrideActor | null | undefined,
  kind: string,
  sensor: ObstacleSensorSnapshot
): StrideActionPlan | null {
  if (!actor || !sensor.nearestCollider) return sensor.stridePlan;
  try {
    const plan = planAction(actor, {
      kind,
      height: sensor.obstacleHeight,
      depth: sensor.obstacleDepth,
      distance: Math.min(sensor.shin.distance, sensor.waist.distance, sensor.chest.distance),
    });
    return plan?.ok ? plan : null;
  } catch {
    return null;
  }
}

/**
 * Deterministically evaluates the highest-priority traversal transition.
 */
export function classifyTraversal(input: TraversalClassifyInput): TraversalDecision {
  const {
    sensor,
    horizontalSpeed,
    hasMoveInput,
    primaryBuffered,
    primaryHeld,
    canCoyoteJump,
    isCrouchingOrCrawling,
    legLengthMeters = 0.86,
    strideActor = null,
    thresholds: custom,
  } = input;

  const t: TraversalThresholds = { ...DEFAULT_TRAVERSAL_THRESHOLDS, ...(custom ?? {}) };
  const scale = Math.max(0.7, Math.min(1.35, legLengthMeters / 0.86));
  const stepMin = t.stepUpMinHeight * scale;
  const stepMax = t.stepUpMaxHeight * scale;
  const vaultMinH = t.vaultHeightRange[0] * scale;
  const vaultMaxH = t.vaultHeightRange[1] * scale;
  const vaultMaxD = t.vaultMaxDepth * scale;
  const climbMinH = t.climbHeightRange[0] * scale;
  const climbMaxH = t.climbHeightRange[1] * scale;
  const dropMin = t.dropMinHeight * scale;

  const obsH = sensor.obstacleHeight;
  const obsD = sensor.obstacleDepth;
  const hasForwardObstacle = sensor.shin.hit || sensor.waist.hit || sensor.chest.hit;
  const hasStandRoom = sensor.overheadClearanceMeters >= t.minOverheadForStand * scale;
  const hasAirRoom = sensor.overheadClearanceMeters >= t.minOverheadForAir * scale;

  // 1. Seamless automatic step-up on low curbs/logs without stopping
  if (
    !isCrouchingOrCrawling &&
    hasMoveInput &&
    sensor.shin.hit &&
    !sensor.waist.hit &&
    !sensor.chest.hit &&
    obsH >= stepMin &&
    obsH <= stepMax &&
    hasStandRoom &&
    sensor.hasValidLanding
  ) {
    return {
      kind: 'stepUp',
      autoTrigger: true,
      reason: `step-up (${obsH.toFixed(2)}m)`,
      heightDelta: obsH,
      depthMeters: obsD,
      stridePlan: tryStridePlan(strideActor, 'stepUp', sensor),
    };
  }

  // 2. Drop-off ahead while continuing forward off a ledge
  if (
    !primaryBuffered &&
    hasMoveInput &&
    !hasForwardObstacle &&
    sensor.dropAheadMeters >= dropMin
  ) {
    return {
      kind: 'drop',
      autoTrigger: true,
      reason: `drop-off (${sensor.dropAheadMeters.toFixed(2)}m)`,
      heightDelta: -sensor.dropAheadMeters,
      depthMeters: 0,
      stridePlan:
        sensor.stridePlan?.kind === 'drop' && sensor.stridePlan.ok ? sensor.stridePlan : null,
    };
  }

  // Remaining transitions require Spacebar press (buffered) or hold
  const wantsTraverse = primaryBuffered || primaryHeld;
  if (!wantsTraverse) return NO_TRAVERSAL;

  // 3. Vault over waist-high thin barrier with speed + overhead room
  if (
    !isCrouchingOrCrawling &&
    sensor.waist.hit &&
    !sensor.chest.hit &&
    obsH >= vaultMinH &&
    obsH <= vaultMaxH &&
    obsD <= vaultMaxD &&
    horizontalSpeed >= t.vaultMinSpeed &&
    hasAirRoom &&
    sensor.hasValidLanding
  ) {
    return {
      kind: 'vault',
      autoTrigger: false,
      reason: `vault (${obsH.toFixed(2)}m × ${obsD.toFixed(2)}m @ ${horizontalSpeed.toFixed(1)}m/s)`,
      heightDelta: obsH,
      depthMeters: obsD,
      stridePlan: tryStridePlan(strideActor, 'vault', sensor),
    };
  }

  // 4. Climb / Mantle taller ledge within reach (hold or confirm Spacebar)
  if (
    !isCrouchingOrCrawling &&
    (sensor.waist.hit || sensor.chest.hit) &&
    sensor.obstacleClimbable &&
    obsH >= climbMinH &&
    obsH <= climbMaxH &&
    hasStandRoom &&
    sensor.hasValidLanding &&
    (primaryHeld || primaryBuffered)
  ) {
    return {
      kind: 'climb',
      autoTrigger: false,
      reason: `climb/mantle (${obsH.toFixed(2)}m)`,
      heightDelta: obsH,
      depthMeters: obsD,
      stridePlan: tryStridePlan(strideActor, 'climb', sensor),
    };
  }

  // 5. Speed-gated Jump / Short-Hop / Blocked overhead fallback (with coyote time)
  if (primaryBuffered) {
    if (!hasAirRoom || isCrouchingOrCrawling) {
      return {
        kind: 'blocked',
        autoTrigger: false,
        reason: isCrouchingOrCrawling
          ? 'crawl stance active (exit crawl to jump)'
          : `overhead blocked (${sensor.overheadClearanceMeters.toFixed(2)}m)`,
        heightDelta: 0,
        depthMeters: 0,
        stridePlan: null,
      };
    }
    if (!canCoyoteJump) {
      return {
        kind: 'blocked',
        autoTrigger: false,
        reason: 'airborne (outside coyote window)',
        heightDelta: 0,
        depthMeters: 0,
        stridePlan: null,
      };
    }
    if (horizontalSpeed >= t.jumpMinSpeed) {
      return {
        kind: 'jump',
        autoTrigger: false,
        reason: `full jump (${horizontalSpeed.toFixed(1)}m/s)`,
        heightDelta: 0.72 * scale,
        depthMeters: 0,
        stridePlan: null,
      };
    }
    return {
      kind: 'shortHop',
      autoTrigger: false,
      reason: `short hop (speed ${horizontalSpeed.toFixed(1)} < ${t.jumpMinSpeed.toFixed(1)}m/s)`,
      heightDelta: 0.4 * scale,
      depthMeters: 0,
      stridePlan: null,
    };
  }

  return NO_TRAVERSAL;
}
