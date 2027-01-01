/**
 * Upgraded Motion Director orchestrating:
 *  - Unmodified MIT Stride v0.2.2 core (`StrideAdapter`)
 *  - `ControlsBinding` (Arrow keys + Spacebar, actorFacing default, cameraRelative option, buffering, coyote time)
 *  - `ObstacleSensor` (shin, waist, chest, overhead clearance, depth/top-surface, drop)
 *  - `TraversalClassifier` (stepUp, speed-gated jump/shortHop/blocked, vault, climb, drop)
 *  - `ActionRegistry` (sit, crawl, traversal plugins, steering lock windows, extensible custom moves)
 */
import type { CustomClipSlot, StoryPuppetJointPose, StoryPuppetPartId, StoryWalkGaitSettings } from '../types/maker';
import {
  ControlsBinding,
  type SampledMotionControls,
  type SteeringMode,
} from '../input/controlsBinding';
import {
  ObstacleSensor,
  stageSenseTargetsToColliders,
  type ObstacleColliderBox,
  type ObstacleSensorSnapshot,
} from './obstacleSensor';
import {
  StrideAdapter,
  STRIDE_ATTRIBUTION,
  STRIDE_STYLE_PRESETS,
  strideStyleToStoryWalkGait,
  storyWalkGaitToStridePatch,
  type StrideStyle,
  type StrideStylePatch,
} from './strideAdapter';
import {
  classifyTraversal,
  type TraversalDecision,
  type TraversalThresholds,
} from './traversalClassifier';
import {
  ActionRegistry,
  createDefaultActionRegistry,
  type ActionActorState,
  type ActionContext,
  type ActionDefinition,
} from './actionRegistry';
import type { StageSenseScannedTarget } from '../components/story/storyStageSense';
import { DEFAULT_STORY_WALK_GAIT } from '../components/story/storyWalkGait';

export interface MotionDirectorConfig {
  steeringMode: SteeringMode;
  walkSpeed: number;
  runSpeed: number;
  reverseSpeed: number;
  legLengthMeters: number;
  handling: number;
  inputBufferSec: number;
  coyoteTimeSec: number;
  thresholds?: Partial<TraversalThresholds>;
}

export const DEFAULT_MOTION_DIRECTOR_CONFIG: MotionDirectorConfig = {
  steeringMode: 'actorFacing',
  walkSpeed: 1.4,
  runSpeed: 3.1,
  reverseSpeed: 0.9,
  legLengthMeters: 0.86,
  handling: 0.9,
  inputBufferSec: 0.135,
  coyoteTimeSec: 0.115,
};

export interface MotionDirectorDebugSnapshot {
  steeringMode: SteeringMode;
  activeActionId: string | null;
  activeActionLabel: string | null;
  steeringLocked: boolean;
  isSeated: boolean;
  isCrawling: boolean;
  horizontalSpeed: number;
  position: [number, number, number];
  yawDeg: number;
  traversal: TraversalDecision;
  sensor: ObstacleSensorSnapshot;
  strideStyle: StrideStyle;
  strideClip: string;
  bufferRemainingSec: number;
  coyoteRemainingSec: number;
  registeredActions: string[];
  attribution: typeof STRIDE_ATTRIBUTION;
}

export interface MotionDirectorFrameOutput {
  position: [number, number, number];
  yawRad: number;
  speed: number;
  slot: CustomClipSlot;
  isReversing: boolean;
  steeringLocked: boolean;
  activeActionId: string | null;
  traversal: TraversalDecision;
  sensor: ObstacleSensorSnapshot;
  controls: SampledMotionControls;
  puppetPose: Partial<Record<StoryPuppetPartId, StoryPuppetJointPose>> | null;
  /** Live walk gait translated from Stride's interpolated style for Story Mode rig continuity. */
  walkGait: StoryWalkGaitSettings;
  debug: MotionDirectorDebugSnapshot;
}

const wrapAngle = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

export class MotionDirector {
  public readonly controls: ControlsBinding;
  public readonly sensor: ObstacleSensor;
  public readonly registry: ActionRegistry;
  public readonly stride: StrideAdapter;
  public readonly config: MotionDirectorConfig;

  public readonly actor: ActionActorState = {
    position: [0, 0, 0],
    yawRad: 0,
    velocityXZ: [0, 0],
    isGrounded: true,
    isSeated: false,
    isCrawling: false,
  };

  private yawVelRad = 0;
  private lastGroundY = 0;
  private baseWalkGait: StoryWalkGaitSettings = { ...DEFAULT_STORY_WALK_GAIT };
  private sampleGroundY: (x: number, z: number) => number = () => 0;
  private disposed = false;

  constructor(options?: {
    config?: Partial<MotionDirectorConfig>;
    initialStyle?: StrideStylePatch;
    position?: [number, number, number];
    headingRad?: number;
    sampleGroundY?: (x: number, z: number) => number;
    registry?: ActionRegistry;
  }) {
    this.config = { ...DEFAULT_MOTION_DIRECTOR_CONFIG, ...(options?.config ?? {}) };
    this.controls = new ControlsBinding({
      steeringMode: this.config.steeringMode,
      timing: {
        inputBufferSec: this.config.inputBufferSec,
        coyoteTimeSec: this.config.coyoteTimeSec,
      },
    });
    this.sensor = new ObstacleSensor();
    this.registry = options?.registry ?? createDefaultActionRegistry();
    this.sampleGroundY = options?.sampleGroundY ?? (() => 0);

    if (options?.position) {
      this.actor.position = [...options.position];
      this.lastGroundY = options.position[1];
    }
    if (typeof options?.headingRad === 'number') {
      this.actor.yawRad = options.headingRad;
    }

    this.stride = new StrideAdapter({
      initialStyle: options?.initialStyle,
      handling: this.config.handling,
      position: this.actor.position,
      headingRad: this.actor.yawRad,
      groundAt: (x, z) => this.sampleGroundY(x, z),
      size: { legLength: this.config.legLengthMeters },
    });
  }

  /** Switches live between `'actorFacing'` (default) and `'cameraRelative'` Arrow-key steering. */
  public setSteeringMode(mode: SteeringMode): void {
    this.config.steeringMode = mode;
    this.controls.setSteeringMode(mode);
  }

  public getSteeringMode(): SteeringMode {
    return this.controls.steeringMode;
  }

  public setGroundSampler(fn: (x: number, z: number) => number): void {
    this.sampleGroundY = fn;
    this.stride.setGround((x, z) => fn(x, z));
  }

  /** Feeds Story Mode StageSense targets into the ObstacleSensor + Stride solid world. */
  public syncStageSenseTargets(targets: StageSenseScannedTarget[]): void {
    const colliders = stageSenseTargetsToColliders(targets);
    this.sensor.setColliders(colliders, (x, z) => this.sampleGroundY(x, z));
  }

  /** Feeds arbitrary AABB colliders directly into the ObstacleSensor + Stride solid world. */
  public setColliders(colliders: ObstacleColliderBox[]): void {
    this.sensor.setColliders(colliders, (x, z) => this.sampleGroundY(x, z));
  }

  /** Registers a new move/stance plugin into the extensible ActionRegistry. */
  public registerAction(def: ActionDefinition): void {
    this.registry.registerAction(def);
  }

  /** Triggers any registered action by id (e.g. `'sit'`, `'crawl'`, `'quickBow'`). */
  public triggerAction(actionId: string): boolean {
    const sensorSnap = this.senseCurrent(false, false);
    const ctx = this.buildActionContext(this.controls.step(0, this.actor.yawRad, this.actor.isGrounded), sensorSnap, null);
    return this.registry.enter(actionId, ctx);
  }

  /** Smoothly blends Stride movement parameters via `actor.fadeTo()`. */
  public fadeStrideStyle(patch: StrideStylePatch, seconds = 0.35): StrideStyle {
    return this.stride.fadeTo(patch, seconds);
  }

  /** Applies a curated Stride style preset by id (`neutral`, `heavy`, `nimble`, `jaunty`, `wry`, `sneaky`, `heroic`). */
  public applyStridePreset(presetId: string, seconds = 0.4): boolean {
    return this.stride.applyPreset(presetId, seconds);
  }

  /** Bridges an existing StoryWalkGaitSettings preset directly into Stride's live blend pipeline. */
  public applyStoryWalkGait(gait: Partial<StoryWalkGaitSettings>, seconds = 0.35): StrideStyle {
    this.baseWalkGait = { ...this.baseWalkGait, ...gait };
    const patch = storyWalkGaitToStridePatch(gait);
    return this.stride.fadeTo(patch, seconds);
  }

  public getStridePresets() {
    return STRIDE_STYLE_PRESETS;
  }

  /** Exports `Stride-settings.json`-compatible configuration text. */
  public exportStrideSettingsJson(): string {
    return this.stride.exportSettingsJson({ steeringMode: this.config.steeringMode });
  }

  /** Imports a `Stride-settings.json` payload and smoothly blends onto the live actor. */
  public importStrideSettingsJson(jsonText: string, blendSeconds = 0.35) {
    return this.stride.importSettingsJson(jsonText, blendSeconds);
  }

  private senseCurrent(jumpPressed: boolean, primaryHeld: boolean): ObstacleSensorSnapshot {
    const horizSpeed = Math.hypot(this.actor.velocityXZ[0], this.actor.velocityXZ[1]);
    return this.sensor.sense({
      actorPos: this.actor.position,
      actorYawRad: this.actor.yawRad,
      sampleGroundY: this.sampleGroundY,
      legLengthMeters: this.config.legLengthMeters,
      strideActor: this.stride.actor,
      horizontalSpeed: horizSpeed,
      jumpPressed,
      primaryHeld,
    });
  }

  private buildActionContext(
    controls: SampledMotionControls,
    sensor: ObstacleSensorSnapshot,
    traversal: TraversalDecision | null
  ): ActionContext {
    return {
      actor: this.actor,
      controls,
      sensor,
      stride: this.stride,
      traversal,
      nearestSeatable: this.sensor.findNearestSeatable(this.actor.position, 2.2),
      sampleGroundY: this.sampleGroundY,
      elapsedSec: 0,
      exitRequested: false,
      data: {},
    };
  }

  /** Advances the unified motion director by `dt` seconds. */
  public step(dtRaw: number, cameraForwardXZ?: [number, number]): MotionDirectorFrameOutput {
    const dt = clamp(dtRaw, 0.001, 0.08);
    if (cameraForwardXZ) {
      this.controls.setCameraForwardXZ(cameraForwardXZ[0], cameraForwardXZ[1]);
    }

    const curSpeed = Math.hypot(this.actor.velocityXZ[0], this.actor.velocityXZ[1]);
    const sampled = this.controls.step(dt, this.actor.yawRad, this.actor.isGrounded);

    // 1. Sense obstacles ahead & overhead clearance
    const sensorSnap = this.senseCurrent(sampled.primaryBuffered, sampled.primaryHeld);
    this.lastGroundY = sensorSnap.groundY;
    this.actor.isGrounded = Math.abs(this.actor.position[1] - this.lastGroundY) <= 0.08 || this.actor.isSeated;

    // 2. Deterministic traversal classification
    const traversal = classifyTraversal({
      sensor: sensorSnap,
      horizontalSpeed: curSpeed,
      hasMoveInput: sampled.hasDirection,
      primaryBuffered: sampled.primaryBuffered,
      primaryHeld: sampled.primaryHeld,
      canCoyoteJump: sampled.canCoyoteJump,
      isCrouchingOrCrawling: this.actor.isCrawling,
      legLengthMeters: this.config.legLengthMeters,
      strideActor: this.stride.actor,
      thresholds: this.config.thresholds,
    });

    const baseCtx = this.buildActionContext(sampled, sensorSnap, traversal);

    // 3. Evaluate automatic or buffered entry into registered actions when no action owns the character
    if (!this.registry.getActiveActionId()) {
      const lowOverhead = sensorSnap.overheadClearanceMeters < 1.52;
      if (lowOverhead || sampled.crouchRequested) {
        if (this.registry.canEnter('crawl', baseCtx)) {
          this.registry.enter('crawl', baseCtx);
        }
      } else if (traversal.kind !== 'none' && traversal.kind !== 'blocked') {
        if (traversal.autoTrigger || sampled.primaryBuffered || sampled.primaryHeld) {
          if (this.registry.canEnter(traversal.kind, baseCtx)) {
            this.registry.enter(traversal.kind, baseCtx);
            if (!traversal.autoTrigger) this.controls.consumePrimaryBuffer();
          }
        }
      }
    }

    // 4. Advance active registered action plugin (if any)
    const activeOut = this.registry.update(baseCtx, dt);
    const steeringLocked = activeOut?.steeringLocked ?? false;
    const allowsSteer = activeOut ? activeOut.allowsDirectionalSteering : true;
    const steerScale = activeOut?.steeringSpeedScale ?? 1.0;

    let isReversing = false;
    let outSlot: CustomClipSlot = activeOut?.slot ?? 'idle';

    // 5. Locomotion steering (respects steering lock windows during committed blends!)
    if (!steeringLocked && allowsSteer) {
      const handling = this.stride.actor.handling;
      const tau = 0.045 + (1 - handling) * 0.19;
      const alpha = 1 - Math.exp(-dt / tau);
      const maxTurnRate = (2.15 + handling * 0.85);

      let targetVx = 0;
      let targetVz = 0;
      let desiredYawVel = 0;

      if (this.config.steeringMode === 'actorFacing') {
        if (Math.abs(sampled.moveRight) > 0.05) {
          desiredYawVel = -sampled.moveRight * maxTurnRate;
        }
        const angAlpha = 1 - Math.exp(-dt / (0.03 + (1 - handling) * 0.12));
        this.yawVelRad += (desiredYawVel - this.yawVelRad) * angAlpha;
        this.actor.yawRad = wrapAngle(this.actor.yawRad + this.yawVelRad * dt);

        const fx = Math.sin(this.actor.yawRad);
        const fz = Math.cos(this.actor.yawRad);
        if (sampled.moveForward > 0.05) {
          const spd = (sampled.runHeld ? this.config.runSpeed : this.config.walkSpeed) * steerScale;
          targetVx = fx * spd * sampled.moveForward;
          targetVz = fz * spd * sampled.moveForward;
        } else if (sampled.moveForward < -0.05) {
          isReversing = true;
          targetVx = fx * this.config.reverseSpeed * sampled.moveForward * steerScale;
          targetVz = fz * this.config.reverseSpeed * sampled.moveForward * steerScale;
        }
      } else {
        // cameraRelative steering
        const wx = sampled.worldWishXZ[0];
        const wz = sampled.worldWishXZ[1];
        if (sampled.hasDirection && (Math.abs(wx) > 1e-4 || Math.abs(wz) > 1e-4)) {
          const spd = (sampled.runHeld ? this.config.runSpeed : this.config.walkSpeed) * steerScale;
          targetVx = wx * spd;
          targetVz = wz * spd;
          if (!sampled.backLock) {
            const targetYaw = Math.atan2(wx, wz);
            const err = wrapAngle(targetYaw - this.actor.yawRad);
            desiredYawVel = clamp(err * (3.2 + handling * 4.5), -maxTurnRate, maxTurnRate);
            const angAlpha = 1 - Math.exp(-dt / (0.04 + (1 - handling) * 0.14));
            this.yawVelRad += (desiredYawVel - this.yawVelRad) * angAlpha;
            this.actor.yawRad = wrapAngle(this.actor.yawRad + this.yawVelRad * dt);
          } else {
            isReversing = true;
          }
        } else {
          this.yawVelRad *= 1 - alpha;
        }
      }

      this.actor.velocityXZ[0] += (targetVx - this.actor.velocityXZ[0]) * alpha;
      this.actor.velocityXZ[1] += (targetVz - this.actor.velocityXZ[1]) * alpha;
      this.actor.position[0] += this.actor.velocityXZ[0] * dt;
      this.actor.position[2] += this.actor.velocityXZ[1] * dt;

      if (!activeOut) {
        this.actor.position[1] = this.sampleGroundY(this.actor.position[0], this.actor.position[2]);
        const nextSpeed = Math.hypot(this.actor.velocityXZ[0], this.actor.velocityXZ[1]);
        outSlot =
          nextSpeed < 0.08
            ? 'idle'
            : sampled.runHeld && nextSpeed > this.config.walkSpeed * 1.15
            ? 'run'
            : 'walk';
      }
    } else if (steeringLocked) {
      this.yawVelRad = 0;
    }

    // 6. Step real Stride core actor so style blending, cadence & bone rigs stay live
    const strideWish =
      steeringLocked || !allowsSteer
        ? { x: 0, z: 0 }
        : { x: this.actor.velocityXZ[0], z: this.actor.velocityXZ[1] };
    this.stride.syncTransform(this.actor.position, this.actor.yawRad);
    this.stride.step(dt, {
      x: strideWish.x,
      z: strideWish.z,
      run: sampled.runHeld && !this.actor.isCrawling,
      crouch: this.actor.isCrawling,
      jump: traversal.kind === 'jump' && sampled.primaryBuffered,
      traverse: sampled.primaryHeld,
      back: isReversing,
    });

    const horizontalSpeed = Math.hypot(this.actor.velocityXZ[0], this.actor.velocityXZ[1]);
    const activeActionId = this.registry.getActiveActionId();
    const activeDef = activeActionId ? this.registry.getAction(activeActionId) : undefined;
    const liveStrideStyle = this.stride.getLiveStyle();
    const metrics = this.stride.getMetrics();

    const debug: MotionDirectorDebugSnapshot = {
      steeringMode: this.config.steeringMode,
      activeActionId,
      activeActionLabel: activeDef?.label ?? null,
      steeringLocked,
      isSeated: this.actor.isSeated,
      isCrawling: this.actor.isCrawling,
      horizontalSpeed,
      position: [...this.actor.position] as [number, number, number],
      yawDeg: (this.actor.yawRad * 180) / Math.PI,
      traversal,
      sensor: sensorSnap,
      strideStyle: liveStrideStyle,
      strideClip: metrics.clipKey,
      bufferRemainingSec: sampled.primaryBufferRemainingSec,
      coyoteRemainingSec: sampled.coyoteRemainingSec,
      registeredActions: this.registry.listActions().map((a) => a.id),
      attribution: STRIDE_ATTRIBUTION,
    };

    return {
      position: [...this.actor.position] as [number, number, number],
      yawRad: this.actor.yawRad,
      speed: horizontalSpeed,
      slot: outSlot,
      isReversing,
      steeringLocked,
      activeActionId,
      traversal,
      sensor: sensorSnap,
      controls: sampled,
      puppetPose: activeOut?.puppetPose ?? null,
      walkGait: strideStyleToStoryWalkGait(liveStrideStyle, this.baseWalkGait),
      debug,
    };
  }

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.stride.dispose();
  }
}
