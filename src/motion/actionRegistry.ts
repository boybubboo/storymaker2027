/**
 * Extensible Action & Stance Registry.
 *
 * Allows new moves and stances (sit, crawl, traversal transitions, emotes, or
 * future custom actions) to be added via `registerAction()` without rewriting
 * the motion director state machine.
 *
 * Includes steering lock windows during committed blend-in/blend-out phases
 * so arrow keys cannot snap limbs mid-action.
 */
import type { CustomClipSlot, StoryPuppetJointPose, StoryPuppetPartId } from '../types/maker';
import type { SampledMotionControls } from '../input/controlsBinding';
import type { ObstacleColliderBox, ObstacleSensorSnapshot } from './obstacleSensor';
import type { TraversalDecision } from './traversalClassifier';
import type { StrideAdapter } from './strideAdapter';

export interface ActionActorState {
  position: [number, number, number];
  yawRad: number;
  velocityXZ: [number, number];
  isGrounded: boolean;
  isSeated: boolean;
  isCrawling: boolean;
  seatedSurfaceId?: string;
  seatedSurfaceLabel?: string;
  seatedY?: number;
}

export interface ActionUpdateOutput {
  /** Clip slot hint for the existing rig/Story animator. */
  slot: CustomClipSlot;
  /** True when the action drives its own directional locomotion (e.g., crawl). */
  allowsDirectionalSteering: boolean;
  /** Normalized speed multiplier when directional steering is allowed (e.g., 0.42 for crawl). */
  steeringSpeedScale?: number;
  /** True when steering is strictly locked during a committed transition/blend window. */
  steeringLocked: boolean;
  /** Optional puppet pose overlay (used for sit/crawl/traversal without mutating raw GLBs). */
  puppetPose?: Partial<Record<StoryPuppetPartId, StoryPuppetJointPose>> | null;
  /** Return true when the action has completed and should exit cleanly. */
  done: boolean;
  /** Optional follow-up reason emitted on exit. */
  exitReason?: string;
}

export interface ActionContext {
  actor: ActionActorState;
  controls: SampledMotionControls;
  sensor: ObstacleSensorSnapshot;
  stride: StrideAdapter | null;
  traversal: TraversalDecision | null;
  nearestSeatable: ObstacleColliderBox | null;
  sampleGroundY: (x: number, z: number) => number;
  /** Seconds elapsed since the active action was entered. */
  elapsedSec: number;
  /** True when an exit was requested (e.g. stand up from sit or leave crawl). */
  exitRequested: boolean;
  /** Action-scoped mutable scratch bag (reset on enter). */
  data: Record<string, unknown>;
}

export interface ActionDefinition {
  id: string;
  label: string;
  /** Higher priority wins when multiple actions qualify. */
  priority?: number;
  /** Default crossfade blend duration in seconds when entering this action. */
  blendDuration: number;
  /** Optional exit blend duration in seconds (defaults to blendDuration). */
  exitBlendDuration?: number;
  /** True if steering is locked for the full action duration. */
  locksSteering?: boolean;
  /** Seconds after enter during which steering stays locked to prevent mid-blend snaps. */
  steeringLockInSec?: number;
  /** Seconds before/after exit during which steering stays locked. */
  steeringLockOutSec?: number;
  /** Checks whether this action is eligible to enter given the live context. */
  canEnter(ctx: ActionContext): boolean;
  /** Initializes action state and starts any Stride transitions or pose snap/align. */
  enter(ctx: ActionContext): void;
  /** Advances the action by `dt` seconds and returns frame directives. */
  update(ctx: ActionContext, dt: number): ActionUpdateOutput;
  /** Cleans up state and triggers exit blending back to locomotion. */
  exit(ctx: ActionContext, reason?: string): void;
}

export interface ActiveActionRuntime {
  def: ActionDefinition;
  elapsedSec: number;
  exitRequested: boolean;
  exitCooldownSec: number;
  blendWeight: number;
  data: Record<string, unknown>;
}

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
const smoothstep = (x: number) => {
  const t = clamp01(x);
  return t * t * (3 - 2 * t);
};
const wrapAngle = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

function joint(rxDeg = 0, ryDeg = 0, rzDeg = 0, offsetY = 0, offsetZ = 0): StoryPuppetJointPose {
  return { rxDeg, ryDeg, rzDeg, offsetX: 0, offsetY, offsetZ };
}

function buildSitPose(progress: number, isGroundSit: boolean): Partial<Record<StoryPuppetPartId, StoryPuppetJointPose>> {
  const w = smoothstep(progress);
  if (isGroundSit) {
    return {
      hips: joint(0, 0, 0, -0.44 * w, -0.05 * w),
      torso: joint(6 * w, 0, 0),
      head: joint(-2 * w, 0, 0),
      leftLeg: joint(-76 * w, -12 * w, 0),
      rightLeg: joint(-76 * w, 12 * w, 0),
      leftLowerLeg: joint(104 * w, 0, 0),
      rightLowerLeg: joint(104 * w, 0, 0),
      leftArm: joint(-26 * w, 0, -6 * w),
      rightArm: joint(-26 * w, 0, 6 * w),
      leftLowerArm: joint(-24 * w, 0, 0),
      rightLowerArm: joint(-24 * w, 0, 0),
    };
  }
  // Abrupt propulsive spring back onto log with real-life arm counterbalance & bump settle:
  // 0.00..0.24: slight crouch, elbows bent, arms rotate FORWARD to wind up
  // 0.24..0.34: abrupt snap launch BACK (minimal rise), bent arms swing sharply BACK
  // 0.34..0.54: crisp drop onto log top, arms come back down quickly, weighted squash
  // 0.54..0.68: little bump UP
  // 0.68..0.84: little bump DOWN
  // 0.84..1.00: soft settle matching slot='sit'
  if (progress <= 0.24) {
    const t = smoothstep(progress / 0.24);
    return {
      hips: joint(10 * t, 0, 0, -0.10 * t, 0),
      torso: joint(12 * t, 0, 0),
      head: joint(-8 * t, 0, 0),
      leftArm: joint(-34 * t, 0, -8 * t),
      rightArm: joint(-34 * t, 0, 8 * t),
      leftLowerArm: joint(-32 * t, 0, 0),
      rightLowerArm: joint(-32 * t, 0, 0),
      leftHand: joint(-6 * t, 0, 0),
      rightHand: joint(-6 * t, 0, 0),
      leftLeg: joint(-26 * t, -2 * t, -2 * t),
      rightLeg: joint(-26 * t, 2 * t, 2 * t),
      leftLowerLeg: joint(48 * t, 0, 0),
      rightLowerLeg: joint(48 * t, 0, 0),
    };
  }
  if (progress <= 0.34) {
    const rawT = (progress - 0.24) / 0.10;
    const t = 1 - Math.pow(1 - rawT, 5.0);
    return {
      hips: joint(lerp(10, -6, t), 0, 0, lerp(-0.10, -0.12, t), lerp(0, -0.02, t)),
      torso: joint(lerp(12, -4, t), 0, 0),
      head: joint(lerp(-8, 3, t), 0, 0),
      leftArm: joint(lerp(-34, 38, t), 0, lerp(-8, -14, t)),
      rightArm: joint(lerp(-34, 38, t), 0, lerp(8, 14, t)),
      leftLowerArm: joint(lerp(-32, -40, t), 0, 0),
      rightLowerArm: joint(lerp(-32, -40, t), 0, 0),
      leftHand: joint(lerp(-6, -12, t), 0, 0),
      rightHand: joint(lerp(-6, -12, t), 0, 0),
      leftLeg: joint(lerp(-26, -64, t), lerp(-2, -3, t), lerp(-2, -3, t)),
      rightLeg: joint(lerp(-26, -64, t), lerp(2, 3, t), lerp(2, 3, t)),
      leftLowerLeg: joint(lerp(48, 74, t), 0, 0),
      rightLowerLeg: joint(lerp(48, 74, t), 0, 0),
    };
  }
  if (progress <= 0.54) {
    const rawT = (progress - 0.34) / 0.20;
    const t = rawT * rawT;
    return {
      hips: joint(lerp(-6, -1, t), 0, 0, lerp(-0.12, -0.78, t), lerp(-0.02, -0.03, t)),
      torso: joint(lerp(-4, 14, t), 0, 0),
      head: joint(lerp(3, -8, t), 0, 0),
      leftArm: joint(lerp(38, 6, t), 0, lerp(-14, -8, t)),
      rightArm: joint(lerp(38, 6, t), 0, lerp(14, 8, t)),
      leftLowerArm: joint(lerp(-40, -22, t), 0, 0),
      rightLowerArm: joint(lerp(-40, -22, t), 0, 0),
      leftHand: joint(lerp(-12, 2, t), 0, 0),
      rightHand: joint(lerp(-12, 2, t), 0, 0),
      leftLeg: joint(lerp(-64, -82, t), lerp(-3, -4, t), lerp(-3, -4, t)),
      rightLeg: joint(lerp(-64, -82, t), lerp(3, 4, t), lerp(3, 4, t)),
      leftLowerLeg: joint(lerp(74, 88, t), 0, 0),
      rightLowerLeg: joint(lerp(74, 88, t), 0, 0),
    };
  }
  if (progress <= 0.68) {
    const t = smoothstep((progress - 0.54) / 0.14);
    return {
      hips: joint(lerp(-1, -4, t), 0, 0, lerp(-0.78, -0.63, t), lerp(-0.03, -0.02, t)),
      torso: joint(lerp(14, 1, t), 0, 0),
      head: joint(lerp(-8, 1, t), 0, 0),
      leftArm: joint(lerp(6, 2, t), 0, lerp(-8, -5, t)),
      rightArm: joint(lerp(6, 2, t), 0, lerp(8, 5, t)),
      leftLowerArm: joint(lerp(-22, -10, t), 0, 0),
      rightLowerArm: joint(lerp(-22, -10, t), 0, 0),
      leftHand: joint(lerp(2, 0, t), 0, 0),
      rightHand: joint(lerp(2, 0, t), 0, 0),
      leftLeg: joint(lerp(-82, -74, t), -4, -4),
      rightLeg: joint(lerp(-82, -74, t), 4, 4),
      leftLowerLeg: joint(lerp(88, 79, t), 0, 0),
      rightLowerLeg: joint(lerp(88, 79, t), 0, 0),
    };
  }
  if (progress <= 0.84) {
    const t = smoothstep((progress - 0.68) / 0.16);
    return {
      hips: joint(lerp(-4, -2, t), 0, 0, lerp(-0.63, -0.71, t), -0.02),
      torso: joint(lerp(1, 8, t), 0, 0),
      head: joint(lerp(1, -4, t), 0, 0),
      leftArm: joint(lerp(2, 0, t), 0, lerp(-5, -2, t)),
      rightArm: joint(lerp(2, 0, t), 0, lerp(5, 2, t)),
      leftLowerArm: joint(lerp(-10, -3, t), 0, 0),
      rightLowerArm: joint(lerp(-10, -3, t), 0, 0),
      leftHand: joint(0, 0, 0),
      rightHand: joint(0, 0, 0),
      leftLeg: joint(lerp(-74, -77, t), -4, -4),
      rightLeg: joint(lerp(-74, -77, t), 4, 4),
      leftLowerLeg: joint(lerp(79, 84, t), 0, 0),
      rightLowerLeg: joint(lerp(79, 84, t), 0, 0),
    };
  }
  const t = smoothstep((progress - 0.84) / 0.16);
  return {
    hips: joint(lerp(-2, -3, t), 0, 0, lerp(-0.71, -0.68, t), -0.02),
    torso: joint(lerp(8, 5, t), 0, 0),
    head: joint(lerp(-4, -2, t), 0, 0),
    leftArm: joint(0, 0, lerp(-2, 0, t)),
    rightArm: joint(0, 0, lerp(2, 0, t)),
    leftLowerArm: joint(lerp(-3, 0, t), 0, 0),
    rightLowerArm: joint(lerp(-3, 0, t), 0, 0),
    leftHand: joint(0, 0, 0),
    rightHand: joint(0, 0, 0),
    leftLeg: joint(lerp(-77, -76, t), -4, -4),
    rightLeg: joint(lerp(-77, -76, t), 4, 4),
    leftLowerLeg: joint(lerp(84, 82, t), 0, 0),
    rightLowerLeg: joint(lerp(84, 82, t), 0, 0),
  };
}

function buildCrawlPose(phaseSec: number, moving: boolean): Partial<Record<StoryPuppetPartId, StoryPuppetJointPose>> {
  const cyc = moving ? Math.sin(phaseSec * 7.2) : Math.sin(phaseSec * 1.4) * 0.12;
  const opp = -cyc;
  return {
    hips: joint(58, cyc * 6, 0, -0.46, 0),
    torso: joint(20, opp * 5, 0),
    head: joint(-52, 0, 0),
    leftArm: joint(-58 + cyc * 24, 0, -10),
    rightArm: joint(-58 + opp * 24, 0, 10),
    leftLowerArm: joint(-22 + Math.max(0, cyc) * 14, 0, 0),
    rightLowerArm: joint(-22 + Math.max(0, opp) * 14, 0, 0),
    leftLeg: joint(-74 + opp * 24, 0, -4),
    rightLeg: joint(-74 + cyc * 24, 0, 4),
    leftLowerLeg: joint(96 - Math.max(0, opp) * 18, 0, 0),
    rightLowerLeg: joint(96 - Math.max(0, cyc) * 18, 0, 0),
  };
}

/**
 * First-class **Sit Down** action:
 * - Context-aware snap/align onto nearby seatable surface (log, bench, chair, rock)
 * - Falls back cleanly to a free-ground sit anywhere
 * - Steering locked during sit-down and stand-up blend windows so limbs never snap
 */
export function createSitAction(): ActionDefinition {
  return {
    id: 'sit',
    label: 'Sit Down',
    priority: 40,
    blendDuration: 0.78,
    exitBlendDuration: 0.42,
    locksSteering: true,
    steeringLockInSec: 0.42,
    steeringLockOutSec: 0.34,
    canEnter(ctx) {
      return ctx.actor.isGrounded && !ctx.actor.isCrawling;
    },
    enter(ctx) {
      const seat = ctx.nearestSeatable;
      const startPos: [number, number, number] = [...ctx.actor.position];
      const startYaw = ctx.actor.yawRad;
      ctx.actor.velocityXZ = [0, 0];

      if (seat) {
        const cx = (seat.minX + seat.maxX) * 0.5;
        const cz = (seat.minZ + seat.maxZ) * 0.5;
        // Align actor facing outward away from the seat center (classic seat approach)
        const awayX = startPos[0] - cx;
        const awayZ = startPos[2] - cz;
        const awayLen = Math.hypot(awayX, awayZ);
        const targetYaw = awayLen > 0.05 ? Math.atan2(awayX, awayZ) : startYaw;
        const seatOffset = Math.min(seat.maxX - seat.minX, seat.maxZ - seat.minZ) * 0.28;
        const groundAtStart = ctx.sampleGroundY(startPos[0], startPos[2]);
        const targetPos: [number, number, number] = [
          cx + (awayLen > 0.05 ? (awayX / awayLen) * seatOffset : 0),
          Math.max(groundAtStart, seat.top - 0.12),
          cz + (awayLen > 0.05 ? (awayZ / awayLen) * seatOffset : 0),
        ];
        ctx.data.isGroundSit = false;
        ctx.data.targetPos = targetPos;
        ctx.data.targetYaw = targetYaw;
        ctx.actor.seatedSurfaceId = seat.id;
        ctx.actor.seatedSurfaceLabel = seat.label;
      } else {
        ctx.data.isGroundSit = true;
        ctx.data.targetPos = [startPos[0], ctx.sampleGroundY(startPos[0], startPos[2]), startPos[2]];
        ctx.data.targetYaw = startYaw;
        ctx.actor.seatedSurfaceId = undefined;
        ctx.actor.seatedSurfaceLabel = undefined;
      }

      ctx.data.startPos = startPos;
      ctx.data.startYaw = startYaw;
      ctx.data.exitStartedAt = -1;
      ctx.actor.isSeated = true;
      ctx.stride?.fadeTo({ bounce: -0.6, energy: -0.45 }, 0.35);
    },
    update(ctx) {
      const startPos = ctx.data.startPos as [number, number, number];
      const targetPos = ctx.data.targetPos as [number, number, number];
      const startYaw = ctx.data.startYaw as number;
      const targetYaw = ctx.data.targetYaw as number;
      const isGroundSit = Boolean(ctx.data.isGroundSit);
      const sitDur = this.blendDuration;
      const standDur = this.exitBlendDuration ?? 0.36;

      // Allow exiting sit after blend-in settles by pressing forward or Spacebar
      if (
        !ctx.exitRequested &&
        ctx.elapsedSec >= sitDur + 0.12 &&
        (ctx.controls.primaryBuffered || ctx.controls.moveForward > 0.25)
      ) {
        ctx.exitRequested = true;
        ctx.data.exitStartedAt = ctx.elapsedSec;
      }

      if (ctx.exitRequested) {
        const startedAt = (ctx.data.exitStartedAt as number) >= 0
          ? (ctx.data.exitStartedAt as number)
          : ctx.elapsedSec;
        ctx.data.exitStartedAt = startedAt;
        const u = clamp01((ctx.elapsedSec - startedAt) / Math.max(0.1, standDur));
        const slideU = clamp01(u / 0.48);
        const slideEase = slideU * slideU * (3 - 2 * slideU);
        const inv = 1 - slideEase;
        ctx.actor.position[0] = lerp(startPos[0], targetPos[0], inv);
        ctx.actor.position[2] = lerp(startPos[2], targetPos[2], inv);
        ctx.actor.position[1] = lerp(
          ctx.sampleGroundY(ctx.actor.position[0], ctx.actor.position[2]),
          targetPos[1],
          inv
        );
        if (isGroundSit) {
          return {
            slot: 'idle',
            allowsDirectionalSteering: false,
            steeringLocked: true,
            puppetPose: buildSitPose(1 - u, true),
            done: u >= 1,
            exitReason: 'standUp',
          };
        }
        // Zero-hop slide off log: bent elbows & arms slightly out until feet hit ground solidly, then stand straight.
        let exitPose: Partial<Record<StoryPuppetPartId, StoryPuppetJointPose>>;
        if (u <= 0.45) {
          const t = (u / 0.45) * (u / 0.45);
          exitPose = {
            hips: joint(lerp(-3, 4, t), 0, 0, lerp(-0.68, -0.44, t), lerp(-0.02, 0, t)),
            torso: joint(lerp(5, 10, t), 0, 0),
            head: joint(lerp(-2, -6, t), 0, 0),
            leftArm: joint(lerp(0, -10, t), 0, lerp(0, -18, t)),
            rightArm: joint(lerp(0, -10, t), 0, lerp(0, 18, t)),
            leftLowerArm: joint(lerp(0, -36, t), 0, 0),
            rightLowerArm: joint(lerp(0, -36, t), 0, 0),
            leftLeg: joint(lerp(-76, -42, t), lerp(-4, -3, t), lerp(-4, -3, t)),
            rightLeg: joint(lerp(-76, -42, t), lerp(4, 3, t), lerp(4, 3, t)),
            leftLowerLeg: joint(lerp(82, 58, t), 0, 0),
            rightLowerLeg: joint(lerp(82, 58, t), 0, 0),
          };
        } else if (u <= 0.56) {
          const t = smoothstep((u - 0.45) / 0.11);
          exitPose = {
            hips: joint(lerp(4, 6, t), 0, 0, lerp(-0.44, -0.18, t), 0),
            torso: joint(10, 0, 0),
            head: joint(-6, 0, 0),
            leftArm: joint(lerp(-10, -8, t), 0, lerp(-18, -16, t)),
            rightArm: joint(lerp(-10, -8, t), 0, lerp(18, 16, t)),
            leftLowerArm: joint(lerp(-36, -34, t), 0, 0),
            rightLowerArm: joint(lerp(-36, -34, t), 0, 0),
            leftLeg: joint(lerp(-42, -24, t), lerp(-3, -2, t), lerp(-3, -2, t)),
            rightLeg: joint(lerp(-42, -24, t), lerp(3, 2, t), lerp(3, 2, t)),
            leftLowerLeg: joint(lerp(58, 42, t), 0, 0),
            rightLowerLeg: joint(lerp(58, 42, t), 0, 0),
          };
        } else {
          const t = smoothstep((u - 0.56) / 0.44);
          exitPose = {
            hips: joint(lerp(6, 0, t), 0, 0, lerp(-0.18, 0, t), 0),
            torso: joint(lerp(10, 0, t), 0, 0),
            head: joint(lerp(-6, 0, t), 0, 0),
            leftArm: joint(lerp(-8, 0, t), 0, lerp(-16, 0, t)),
            rightArm: joint(lerp(-8, 0, t), 0, lerp(16, 0, t)),
            leftLowerArm: joint(lerp(-34, 0, t), 0, 0),
            rightLowerArm: joint(lerp(-34, 0, t), 0, 0),
            leftLeg: joint(lerp(-24, 0, t), lerp(-2, 0, t), lerp(-2, 0, t)),
            rightLeg: joint(lerp(-24, 0, t), lerp(2, 0, t), lerp(2, 0, t)),
            leftLowerLeg: joint(lerp(42, 0, t), 0, 0),
            rightLowerLeg: joint(lerp(42, 0, t), 0, 0),
          };
        }
        return {
          slot: 'idle',
          allowsDirectionalSteering: false,
          steeringLocked: true,
          puppetPose: exitPose,
          done: u >= 1,
          exitReason: 'standUp',
        };
      }

      // Abrupt backward spring straight onto the log top (propels back more than up):
      const u = clamp01(ctx.elapsedSec / Math.max(0.1, sitDur));
      const jumpU = isGroundSit ? smoothstep(u) : clamp01((u - 0.24) / 0.30);
      const backEase = isGroundSit ? jumpU : 1 - Math.pow(1 - jumpU, 4.2);
      ctx.actor.position[0] = lerp(startPos[0], targetPos[0], backEase);
      ctx.actor.position[2] = lerp(startPos[2], targetPos[2], backEase);
      ctx.actor.position[1] = lerp(startPos[1], targetPos[1], backEase);
      const dy = wrapAngle(targetYaw - startYaw);
      ctx.actor.yawRad = wrapAngle(startYaw + dy * backEase);
      ctx.actor.velocityXZ = [0, 0];

      const settled = !isGroundSit && u >= 1;
      let puppetPose: Partial<Record<StoryPuppetPartId, StoryPuppetJointPose>> | null = settled
        ? {
            leftArm: joint(24, 0, 0),
            rightArm: joint(24, 0, 0),
            leftLowerArm: joint(36, 0, 0),
            rightLowerArm: joint(36, 0, 0),
          }
        : buildSitPose(u, isGroundSit);
      if (!settled && !isGroundSit && puppetPose?.hips) {
        // Compensate hips.offsetY against rootY lift so the character never pops upward mid-spring
        const rootLift = ctx.actor.position[1] - startPos[1];
        const compY = Math.max(-0.96, puppetPose.hips.offsetY - rootLift * (1 - u * 0.15));
        puppetPose = {
          ...puppetPose,
          hips: { ...puppetPose.hips, offsetY: compY },
        };
      }
      return {
        slot: settled ? 'sit' : 'idle',
        allowsDirectionalSteering: false,
        steeringLocked: true,
        puppetPose,
        done: false,
      };
    },
    exit(ctx) {
      ctx.actor.isSeated = false;
      ctx.actor.seatedSurfaceId = undefined;
      ctx.actor.seatedSurfaceLabel = undefined;
      ctx.actor.position[1] = ctx.sampleGroundY(ctx.actor.position[0], ctx.actor.position[2]);
      ctx.stride?.fadeTo({ bounce: 0, energy: 0 }, 0.3);
    },
  };
}

/**
 * First-class **Crawl** action:
 * - Enters automatically under low-clearance overhangs OR via manual secondary toggle (`C`)
 * - Allows directional arrow-key crawling at reduced grounded speed
 * - Locks steering during transition-in/out blends and refuses to stand under low ceilings
 */
export function createCrawlAction(): ActionDefinition {
  return {
    id: 'crawl',
    label: 'Crawl',
    priority: 35,
    blendDuration: 0.28,
    exitBlendDuration: 0.28,
    locksSteering: false,
    steeringLockInSec: 0.24,
    steeringLockOutSec: 0.22,
    canEnter(ctx) {
      if (ctx.actor.isSeated) return false;
      const lowOverhead = ctx.sensor.overheadClearanceMeters < 1.52;
      return ctx.actor.isGrounded && (ctx.controls.crouchRequested || lowOverhead);
    },
    enter(ctx) {
      ctx.actor.isCrawling = true;
      ctx.data.crawlPhase = 0;
      ctx.data.exitStartedAt = -1;
      ctx.stride?.fadeTo({ posture: 0.72, bounce: -0.75, footwork: -0.35, cadence: -0.25 }, 0.25);
    },
    update(ctx, dt) {
      const lowOverhead = ctx.sensor.overheadClearanceMeters < 1.58;
      const inLock = ctx.elapsedSec < (this.steeringLockInSec ?? 0.24);

      if (!ctx.exitRequested && ctx.elapsedSec > 0.22 && !ctx.controls.crouchRequested && !lowOverhead) {
        ctx.exitRequested = true;
        ctx.data.exitStartedAt = ctx.elapsedSec;
      }

      if (ctx.exitRequested) {
        // Safety: if player moved back beneath a low ceiling, cancel exit immediately
        if (lowOverhead) {
          ctx.exitRequested = false;
          ctx.data.exitStartedAt = -1;
        } else {
          const startedAt = (ctx.data.exitStartedAt as number) >= 0
            ? (ctx.data.exitStartedAt as number)
            : ctx.elapsedSec;
          const u = clamp01((ctx.elapsedSec - startedAt) / Math.max(0.1, this.exitBlendDuration ?? 0.28));
          return {
            slot: 'crouch',
            allowsDirectionalSteering: false,
            steeringLocked: true,
            puppetPose: buildCrawlPose((ctx.data.crawlPhase as number) ?? 0, false),
            done: u >= 1,
            exitReason: 'standFromCrawl',
          };
        }
      }

      const speed = Math.hypot(ctx.actor.velocityXZ[0], ctx.actor.velocityXZ[1]);
      const moving = speed > 0.08 && !inLock;
      ctx.data.crawlPhase = ((ctx.data.crawlPhase as number) ?? 0) + dt * (moving ? 1.0 : 0.35);

      return {
        slot: 'crouch',
        allowsDirectionalSteering: !inLock,
        steeringSpeedScale: 0.42,
        steeringLocked: inLock,
        puppetPose: buildCrawlPose(ctx.data.crawlPhase as number, moving),
        done: false,
      };
    },
    exit(ctx) {
      ctx.actor.isCrawling = false;
      ctx.stride?.fadeTo({ posture: 0, bounce: 0, footwork: 0, cadence: 0 }, 0.28);
    },
  };
}

/**
 * Factory creating registered traversal actions (`stepUp`, `vault`, `climb`, `drop`, `jump`, `shortHop`)
 * so every move shares the exact same plugin lifecycle and steering-lock guarantees.
 */
function createTraversalAction(
  id: 'stepUp' | 'vault' | 'climb' | 'drop' | 'jump' | 'shortHop',
  label: string,
  durationSec: number,
  slot: CustomClipSlot,
  priority: number
): ActionDefinition {
  return {
    id,
    label,
    priority,
    blendDuration: Math.min(0.18, durationSec * 0.3),
    exitBlendDuration: Math.min(0.2, durationSec * 0.28),
    locksSteering: id !== 'stepUp',
    steeringLockInSec: durationSec * 0.85,
    canEnter(ctx) {
      return ctx.traversal?.kind === id;
    },
    enter(ctx) {
      const startPos: [number, number, number] = [...ctx.actor.position];
      const deltaH = ctx.traversal?.heightDelta ?? 0;
      const forwardDist =
        id === 'stepUp'
          ? 0.65
          : id === 'vault'
          ? Math.max(0.95, (ctx.traversal?.depthMeters ?? 0.3) + 0.8)
          : id === 'climb'
          ? 0.72
          : id === 'drop'
          ? 0.7
          : 0;
      const fx = Math.sin(ctx.actor.yawRad);
      const fz = Math.cos(ctx.actor.yawRad);
      const endX = startPos[0] + fx * forwardDist;
      const endZ = startPos[2] + fz * forwardDist;
      const endY =
        id === 'jump' || id === 'shortHop'
          ? ctx.sampleGroundY(endX, endZ)
          : id === 'drop'
          ? ctx.sampleGroundY(endX, endZ)
          : Math.max(startPos[1] + deltaH, ctx.sampleGroundY(endX, endZ));

      ctx.data.startPos = startPos;
      ctx.data.endPos = [endX, endY, endZ];
      ctx.data.peakLift =
        id === 'jump'
          ? 0.72
          : id === 'shortHop'
          ? 0.38
          : id === 'vault'
          ? 0.42
          : id === 'climb'
          ? 0.28
          : id === 'stepUp'
          ? 0.14
          : 0.08;
      ctx.data.duration = durationSec;

      // Delegate to Stride's native action solver if a validated Stride plan is attached
      if (ctx.traversal?.stridePlan && ctx.stride) {
        ctx.stride.perform(ctx.traversal.stridePlan);
      }
    },
    update(ctx) {
      const dur = (ctx.data.duration as number) ?? durationSec;
      const u = clamp01(ctx.elapsedSec / Math.max(0.08, dur));
      const eased = smoothstep(u);
      const startPos = ctx.data.startPos as [number, number, number];
      const endPos = ctx.data.endPos as [number, number, number];
      const peakLift = (ctx.data.peakLift as number) ?? 0.2;

      if (id === 'jump' || id === 'shortHop') {
        const groundY = ctx.sampleGroundY(ctx.actor.position[0], ctx.actor.position[2]);
        ctx.actor.position[1] = groundY + Math.sin(u * Math.PI) * peakLift;
      } else {
        ctx.actor.position[0] = lerp(startPos[0], endPos[0], eased);
        ctx.actor.position[2] = lerp(startPos[2], endPos[2], eased);
        ctx.actor.position[1] = lerp(startPos[1], endPos[1], eased) + Math.sin(u * Math.PI) * peakLift;
      }

      const locks = id !== 'stepUp' && u < 0.88;
      return {
        slot,
        allowsDirectionalSteering: id === 'stepUp' || id === 'jump' || id === 'shortHop',
        steeringSpeedScale: id === 'stepUp' ? 0.92 : 0.75,
        steeringLocked: locks,
        puppetPose: null,
        done: u >= 1,
        exitReason: `${id}Complete`,
      };
    },
    exit(ctx) {
      if (id === 'jump' || id === 'shortHop' || id === 'drop') {
        ctx.actor.position[1] = ctx.sampleGroundY(ctx.actor.position[0], ctx.actor.position[2]);
      }
    },
  };
}

/**
 * Dummy future move plugin (`quickBow`) demonstrating how new custom moves
 * register cleanly without touching the motion director core.
 */
export function createQuickBowExampleAction(): ActionDefinition {
  return {
    id: 'quickBow',
    label: 'Quick Bow (Plugin Example)',
    priority: 15,
    blendDuration: 0.25,
    exitBlendDuration: 0.25,
    locksSteering: true,
    steeringLockInSec: 0.9,
    canEnter(ctx) {
      return ctx.actor.isGrounded && !ctx.actor.isSeated && !ctx.actor.isCrawling;
    },
    enter() {},
    update(ctx) {
      const u = clamp01(ctx.elapsedSec / 0.95);
      const bow = Math.sin(u * Math.PI);
      return {
        slot: 'greetBow',
        allowsDirectionalSteering: false,
        steeringLocked: true,
        puppetPose: {
          torso: joint(28 * bow, 0, 0),
          head: joint(16 * bow, 0, 0),
          leftArm: joint(10 * bow, 0, -10 * bow),
          rightArm: joint(10 * bow, 0, 10 * bow),
        },
        done: u >= 1,
        exitReason: 'bowComplete',
      };
    },
    exit() {},
  };
}

export class ActionRegistry {
  private readonly actions = new Map<string, ActionDefinition>();
  private active: ActiveActionRuntime | null = null;

  /** Registers or overrides a named action/stance plugin. */
  public registerAction(def: ActionDefinition): void {
    this.actions.set(def.id, def);
  }

  public unregisterAction(id: string): boolean {
    if (this.active?.def.id === id) {
      this.active = null;
    }
    return this.actions.delete(id);
  }

  public getAction(id: string): ActionDefinition | undefined {
    return this.actions.get(id);
  }

  public listActions(): ActionDefinition[] {
    return Array.from(this.actions.values()).sort(
      (a, b) => (b.priority ?? 0) - (a.priority ?? 0)
    );
  }

  public getActiveActionId(): string | null {
    return this.active?.def.id ?? null;
  }

  public getActiveAction(): ActiveActionRuntime | null {
    return this.active;
  }

  public canEnter(id: string, ctx: ActionContext): boolean {
    const def = this.actions.get(id);
    if (!def) return false;
    return def.canEnter(ctx);
  }

  /** Enters the specified registered action, exiting any previous active action cleanly. */
  public enter(id: string, ctx: ActionContext): boolean {
    const def = this.actions.get(id);
    if (!def) return false;
    const probeCtx: ActionContext = { ...ctx, elapsedSec: 0, exitRequested: false, data: {} };
    if (!def.canEnter(probeCtx)) return false;

    if (this.active) {
      this.exit(ctx, `interruptedBy:${id}`);
    }

    const runtime: ActiveActionRuntime = {
      def,
      elapsedSec: 0,
      exitRequested: false,
      exitCooldownSec: 0,
      blendWeight: 0,
      data: {},
    };
    this.active = runtime;
    const enterCtx: ActionContext = {
      ...ctx,
      elapsedSec: 0,
      exitRequested: false,
      data: runtime.data,
    };
    def.enter(enterCtx);
    return true;
  }

  /** Requests a graceful exit of the currently active action (respects blend-out lock). */
  public requestExit(): boolean {
    if (!this.active) return false;
    this.active.exitRequested = true;
    return true;
  }

  /** Immediately exits the active action and invokes its cleanup hook. */
  public exit(ctx: ActionContext, reason?: string): void {
    if (!this.active) return;
    const prev = this.active;
    this.active = null;
    prev.def.exit(
      {
        ...ctx,
        elapsedSec: prev.elapsedSec,
        exitRequested: true,
        data: prev.data,
      },
      reason
    );
  }

  /** Advances the active action plugin by `dt` seconds. Returns null when idle/locomoting. */
  public update(ctx: ActionContext, dt: number): ActionUpdateOutput | null {
    if (!this.active) return null;
    const rt = this.active;
    rt.elapsedSec += dt;
    const blendIn = Math.max(0.05, rt.def.blendDuration);
    rt.blendWeight = clamp01(rt.elapsedSec / blendIn);

    const actionCtx: ActionContext = {
      ...ctx,
      elapsedSec: rt.elapsedSec,
      exitRequested: rt.exitRequested,
      data: rt.data,
    };
    const out = rt.def.update(actionCtx, dt);
    rt.exitRequested = actionCtx.exitRequested;

    if (out.done) {
      this.exit(ctx, out.exitReason ?? 'completed');
    }
    return out;
  }

  /** Returns the blend duration (seconds) for an action id. */
  public getBlendDuration(id: string): number {
    return this.actions.get(id)?.blendDuration ?? 0.25;
  }
}

/** Creates an ActionRegistry pre-populated with Sit, Crawl, traversal moves, and example plugin. */
export function createDefaultActionRegistry(): ActionRegistry {
  const registry = new ActionRegistry();
  registry.registerAction(createSitAction());
  registry.registerAction(createCrawlAction());
  registry.registerAction(createTraversalAction('stepUp', 'Step Up', 0.34, 'walk', 55));
  registry.registerAction(createTraversalAction('vault', 'Vault', 0.56, 'jump', 52));
  registry.registerAction(createTraversalAction('climb', 'Climb / Mantle', 0.82, 'climbVertical', 50));
  registry.registerAction(createTraversalAction('drop', 'Drop Down', 0.45, 'jump', 48));
  registry.registerAction(createTraversalAction('jump', 'Full Jump', 0.62, 'jump', 45));
  registry.registerAction(createTraversalAction('shortHop', 'Short Hop', 0.44, 'jump', 44));
  registry.registerAction(createQuickBowExampleAction());
  return registry;
}
