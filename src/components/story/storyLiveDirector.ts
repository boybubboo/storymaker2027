import type {
  CustomClipSlot,
  StoryAnimationLayer,
  StoryFaceHeadPose,
  StoryLiveDirectorDefaults,
  StoryMotionChainStep,
  StoryPuppetJointPose,
  StoryPuppetPartId,
  StorySceneItem,
  StorySceneKeyframe,
  StoryStageSenseTag,
  StoryWalkGaitSettings,
} from '../../types/maker';
import { uid } from '../../utils/terrain';
import { clampNum } from './storyHelpers';
import {
  assessObstacleClearance,
  buildStepOverFootLockFrames,
  NEUTRAL_STEP_PUPPET_POSE,
  type ObstacleClearanceAssessment,
  type TimedPuppetPoseFrame,
} from './storyLocomotionMotion';
import { STAGE_SENSE_TAG_META, type StageSenseScannedTarget } from './storyStageSense';
import { stageSenseTargetToBounds } from './storyStageSenseBridge';
import { DEFAULT_STORY_WALK_GAIT } from './storyWalkGait';
import {
  chooseStrideJumpClip,
  getStrideJumpDuration,
  sampleStrideJumpRoot,
  type StrideJumpClipKey,
} from '../../motion/strideJumpPlayer';

export type LiveDirectorMode = 'off' | 'rehearse' | 'countdown' | 'record';
export type LiveDirectorPassMask = 'fullBody' | 'armsOnly' | 'headFace';
export type LiveDirectorSteeringMode = 'cameraRelative' | 'actorFacing';
export type LiveDirectorGazeMode = 'pathAhead' | 'activeProp' | 'camera' | 'cursor';
export type LiveDirectorRecordSpeed = 1.0 | 0.5;

export type LiveDirectorContextActionKind =
  | 'stepOver'
  | 'sit'
  | 'standUp'
  | 'pickup'
  | 'climb'
  | 'jump'
  | 'wave'
  | 'talk'
  | 'point'
  | 'shrug'
  | 'laugh'
  | 'dance'
  | 'attack';

export interface LiveDirectorHotkeySlot {
  key: '1' | '2' | '3' | '4' | '5';
  action: Exclude<LiveDirectorContextActionKind, 'stepOver' | 'pickup' | 'climb' | 'standUp'>;
  label: string;
  upperBodyOnly: boolean;
}

export interface LiveDirectorConfig {
  mode: LiveDirectorMode;
  passMask: LiveDirectorPassMask;
  steeringMode: LiveDirectorSteeringMode;
  walkSpeed: number; // Overall movement speed in m/s (0.15..3.5)
  runSpeed: number; // m/s (0.3..7.5)
  reverseSpeed: number; // m/s (0.1..2.5)
  stepSpeed: number; // Independent leg/arm step cadence multiplier (0.25..2.5)
  inertia: number; // 0..1 (higher = softer, more cinematic stop/start damping)
  turnSpeed: number; // 0.35..2.2 (multiplier on human pivot/arc angular rate)
  turnSmoothing: number; // 0..1 (gradual spring ease, head/shoulder lead & back-foot pivot feel)
  recordSpeed: LiveDirectorRecordSpeed;
  proximityRadius: number; // meters (0.4..4.5)
  autoAlignWarp: boolean;
  autoStepHeightFit: boolean;
  fallbackSpaceAction: Exclude<
    LiveDirectorContextActionKind,
    'stepOver' | 'pickup' | 'climb' | 'standUp'
  >;
  hotkeySlots: LiveDirectorHotkeySlot[];
  gazeMode: LiveDirectorGazeMode;
  autoAnticipationGaze: boolean;
  glanceBackOnReverse: boolean;
  microSaccades: boolean;
  terrainFootIk: boolean;
  /** Priority zero-slide foot lock: caps movement speed to physical stride reach and drives root from locked stance foot */
  noSlideFootLock: boolean;
  walkGait: StoryWalkGaitSettings;
  strideWalkPresetId?: string;
  strideIdlePresetId?: string;
  strideRunPresetId?: string;
  strideStyle?: Record<string, number>;
  /** Continuous crouch depth (0 = standing, 1 = full crouch) */
  crouchDepth?: number;
  /** Automatically step over low obstacles while walking toward them without pressing Space */
  autoClearObstacles?: boolean;
  /** Secondary key for held-object actions (default 'Alt') */
  secondaryActionKey?: 'Alt' | 'KeyF' | 'KeyE';
}

export const DEFAULT_LIVE_DIRECTOR_HOTKEYS: LiveDirectorHotkeySlot[] = [
  { key: '1', action: 'wave', label: 'Wave', upperBodyOnly: true },
  { key: '2', action: 'talk', label: 'Talk', upperBodyOnly: true },
  { key: '3', action: 'point', label: 'Point', upperBodyOnly: true },
  { key: '4', action: 'shrug', label: 'Shrug', upperBodyOnly: true },
  { key: '5', action: 'laugh', label: 'Laugh', upperBodyOnly: true },
];

export function createDefaultLiveDirectorConfig(
  walkGait?: Partial<StoryWalkGaitSettings>
): LiveDirectorConfig {
  return {
    mode: 'off',
    passMask: 'fullBody',
    steeringMode: 'actorFacing',
    walkSpeed: 1.25,
    runSpeed: 2.6,
    reverseSpeed: 0.85,
    stepSpeed: 1.0,
    inertia: 0.45,
    turnSpeed: 1.0,
    turnSmoothing: 0.62,
    recordSpeed: 1.0,
    proximityRadius: 1.1,
    autoAlignWarp: true,
    autoStepHeightFit: true,
    fallbackSpaceAction: 'jump',
    hotkeySlots: DEFAULT_LIVE_DIRECTOR_HOTKEYS.map((h) => ({ ...h })),
    gazeMode: 'pathAhead',
    autoAnticipationGaze: true,
    glanceBackOnReverse: true,
    microSaccades: true,
    terrainFootIk: true,
    noSlideFootLock: true,
    walkGait: { ...DEFAULT_STORY_WALK_GAIT, ...(walkGait ?? {}) },
    strideWalkPresetId: 'neutral',
    strideIdlePresetId: 'calm',
    strideRunPresetId: 'neutral',
    crouchDepth: 0,
    autoClearObstacles: true,
    secondaryActionKey: 'Alt',
  };
}

/**
 * Extracts the persistent per-character Live Motion Director tuning (excluding ephemeral runtime mode/pass).
 */
export function extractLiveDirectorDefaults(
  config: LiveDirectorConfig
): StoryLiveDirectorDefaults {
  return {
    steeringMode: config.steeringMode,
    walkSpeed: config.walkSpeed,
    runSpeed: config.runSpeed,
    reverseSpeed: config.reverseSpeed,
    stepSpeed: config.stepSpeed,
    inertia: config.inertia,
    turnSpeed: config.turnSpeed,
    turnSmoothing: config.turnSmoothing,
    proximityRadius: config.proximityRadius,
    autoAlignWarp: config.autoAlignWarp,
    autoStepHeightFit: config.autoStepHeightFit,
    fallbackSpaceAction: config.fallbackSpaceAction,
    gazeMode: config.gazeMode,
    autoAnticipationGaze: config.autoAnticipationGaze,
    glanceBackOnReverse: config.glanceBackOnReverse,
    microSaccades: config.microSaccades,
    terrainFootIk: config.terrainFootIk,
    noSlideFootLock: config.noSlideFootLock,
    walkGait: { ...config.walkGait },
    strideWalkPresetId: config.strideWalkPresetId ?? 'neutral',
    strideIdlePresetId: config.strideIdlePresetId ?? 'calm',
    strideRunPresetId: config.strideRunPresetId ?? 'neutral',
    ...(config.strideStyle ? { strideStyle: { ...config.strideStyle } } : {}),
    crouchDepth: config.crouchDepth ?? 0,
    autoClearObstacles: config.autoClearObstacles ?? true,
    secondaryActionKey: config.secondaryActionKey ?? 'Alt',
  };
}

/**
 * Merges saved per-character Live Motion Director defaults onto a base config, preserving mode/passMask.
 */
export function applyLiveDirectorDefaults(
  base: LiveDirectorConfig,
  saved?: StoryLiveDirectorDefaults | null
): LiveDirectorConfig {
  if (!saved) return base;
  return {
    ...base,
    ...(saved.steeringMode !== undefined ? { steeringMode: saved.steeringMode } : {}),
    ...(typeof saved.walkSpeed === 'number' ? { walkSpeed: saved.walkSpeed } : {}),
    ...(typeof saved.runSpeed === 'number' ? { runSpeed: saved.runSpeed } : {}),
    ...(typeof saved.reverseSpeed === 'number' ? { reverseSpeed: saved.reverseSpeed } : {}),
    ...(typeof saved.stepSpeed === 'number' ? { stepSpeed: saved.stepSpeed } : {}),
    ...(typeof saved.inertia === 'number' ? { inertia: saved.inertia } : {}),
    ...(typeof saved.turnSpeed === 'number' ? { turnSpeed: saved.turnSpeed } : {}),
    ...(typeof saved.turnSmoothing === 'number' ? { turnSmoothing: saved.turnSmoothing } : {}),
    ...(typeof saved.proximityRadius === 'number' ? { proximityRadius: saved.proximityRadius } : {}),
    ...(typeof saved.autoAlignWarp === 'boolean' ? { autoAlignWarp: saved.autoAlignWarp } : {}),
    ...(typeof saved.autoStepHeightFit === 'boolean' ? { autoStepHeightFit: saved.autoStepHeightFit } : {}),
    ...(saved.fallbackSpaceAction !== undefined ? { fallbackSpaceAction: saved.fallbackSpaceAction } : {}),
    ...(saved.gazeMode !== undefined ? { gazeMode: saved.gazeMode } : {}),
    ...(typeof saved.autoAnticipationGaze === 'boolean' ? { autoAnticipationGaze: saved.autoAnticipationGaze } : {}),
    ...(typeof saved.glanceBackOnReverse === 'boolean' ? { glanceBackOnReverse: saved.glanceBackOnReverse } : {}),
    ...(typeof saved.microSaccades === 'boolean' ? { microSaccades: saved.microSaccades } : {}),
    ...(typeof saved.terrainFootIk === 'boolean' ? { terrainFootIk: saved.terrainFootIk } : {}),
    ...(typeof saved.noSlideFootLock === 'boolean' ? { noSlideFootLock: saved.noSlideFootLock } : {}),
    walkGait: saved.walkGait
      ? { ...base.walkGait, ...saved.walkGait }
      : { ...base.walkGait },
    ...(saved.strideWalkPresetId !== undefined
      ? { strideWalkPresetId: saved.strideWalkPresetId }
      : {}),
    ...(saved.strideIdlePresetId !== undefined
      ? { strideIdlePresetId: saved.strideIdlePresetId }
      : {}),
    ...(saved.strideRunPresetId !== undefined
      ? { strideRunPresetId: saved.strideRunPresetId }
      : {}),
    ...(saved.strideStyle ? { strideStyle: { ...saved.strideStyle } } : {}),
    ...(typeof saved.crouchDepth === 'number'
      ? { crouchDepth: clampNum(saved.crouchDepth, 0, 1) }
      : {}),
    ...(typeof saved.autoClearObstacles === 'boolean'
      ? { autoClearObstacles: saved.autoClearObstacles }
      : {}),
    ...(saved.secondaryActionKey !== undefined
      ? { secondaryActionKey: saved.secondaryActionKey }
      : {}),
  };
}

export interface LiveDirectorInputState {
  forward: boolean;
  backward: boolean;
  left: boolean;
  right: boolean;
  run: boolean;
  /** Forces face-locked reverse/strafe walking even in cameraRelative steering */
  backLock: boolean;
  /** Camera forward XZ unit vector (used for cameraRelative steering) */
  cameraForwardXZ: [number, number];
  /** Optional cursor normalized screen coordinates (-1..1) for live cursor gaze */
  cursorNx?: number;
  cursorNy?: number;
}

export interface LiveDirectorProximityCandidate {
  target: StageSenseScannedTarget;
  actionKind: 'stepOver' | 'sit' | 'pickup' | 'climb';
  label: string;
  accentHex: string;
  distance: number;
  score: number;
  entryPosXZ: [number, number];
  entryYawRad: number;
  exitPosXZ: [number, number];
  seatY: number;
  clearance?: ObstacleClearanceAssessment;
}

export type LiveDirectorMotionPhase =
  | 'idle'
  | 'walk'
  | 'run'
  | 'reverse'
  | 'warpLeadIn'
  | 'actionActive'
  | 'seated'
  | 'standUp';

export interface LiveDirectorActiveAction {
  id: string;
  kind: LiveDirectorContextActionKind;
  label: string;
  upperBodyOnly: boolean;
  targetId?: string;
  targetName?: string;
  startPos: [number, number, number];
  entryPos: [number, number, number];
  endPos: [number, number, number];
  startYawRad: number;
  entryYawRad: number;
  endYawRad: number;
  warpDurationSec: number;
  actionDurationSec: number;
  elapsedSec: number;
  /** Optional sculpted puppet pose timeline (e.g. obstacle-fitted step-over or sit) */
  poseFrames?: TimedPuppetPoseFrame[];
  /** Authentic Stride v0.2.2 jump clip key (`Jump`, `Hop`, `Leap`, `Bound`) driving live pose & root arc */
  strideClipKey?: StrideJumpClipKey;
  /** Multiplier on Stride travel so a running jump never slows down below incoming momentum */
  jumpTravelScale?: number;
}

export interface LiveDirectorRecordedSample {
  timeNorm: number;
  position: [number, number, number];
  yawDeg: number;
  phase: LiveDirectorMotionPhase;
  speed: number;
  isReversing: boolean;
  activeSlot: CustomClipSlot;
  actionKind?: LiveDirectorContextActionKind;
  targetName?: string;
  puppetPose?: Partial<Record<StoryPuppetPartId, StoryPuppetJointPose>>;
  faceHeadPose?: StoryFaceHeadPose;
  upperGestureAction?: LiveDirectorContextActionKind;
}

export interface LiveDirectorRuntimeState {
  charId: string;
  pos: [number, number, number];
  velXZ: [number, number];
  yawRad: number;
  /** Second-order angular velocity (rad/s) for gradual ease-in / ease-out turning */
  yawVelRad: number;
  turnRateRad: number;
  /** Remaining desired heading turn (rad) used for cranio-caudal head/shoulder anticipation */
  turnIntentRad: number;
  /** Smoothly damped upper-body torso twist (deg) during turns */
  torsoTwistDeg: number;
  /** World-space lazy head heading (rad) so head follows smoothly without telegraphing taps */
  headWorldYawRad: number;
  /** Angular velocity (rad/s) for critically-damped lazy head follow */
  headWorldYawVelRad: number;
  /** 0..1 blend weight for in-place pivot stepping so feet pick up instead of sliding */
  pivotStepWeight: number;
  stridePhaseSec: number;
  phase: LiveDirectorMotionPhase;
  isSeated: boolean;
  seatedPropId?: string;
  seatedPropName?: string;
  seatedY?: number;
  activeAction: LiveDirectorActiveAction | null;
  upperGesture: {
    action: LiveDirectorContextActionKind;
    label: string;
    elapsedSec: number;
    durationSec: number;
  } | null;
  nearestCandidate: LiveDirectorProximityCandidate | null;
  /** Currently carried prop (set after picking up an interactive item) */
  carriedItemId?: string;
  carriedItemName?: string;
  /** Active secondary held-item action state (press-and-hold wind-up -> release, or single-press) */
  secondaryAction?: {
    phase: 'holding' | 'releasing';
    kind: 'throw' | 'poke' | 'swing' | 'raise' | 'custom';
    mode: 'singlePress' | 'holdRelease';
    elapsedSec: number;
    durationSec: number;
    label: string;
    itemId?: string;
  } | null;
  /** Smoothly damped head additive pose [tiltFBDeg, turnLRDeg, tiltLRDeg] */
  headPoseDeg: [number, number, number];
  /** Smooth eye saccade timer */
  saccadeClockSec: number;
  /** Stride-style dual-timescale inertial follow-through state (pelvis velocity delta -> torso/head/arms lag & settle) */
  inertiaFastVel: [number, number, number];
  inertiaSlowVel: [number, number, number];
  inertiaTail: [number, number, number];
  inertiaPrevPos: [number, number, number];
  inertiaSamples: number;
  /** Recorded performance samples during active take */
  recordedSamples: LiveDirectorRecordedSample[];
  lastRecordTimeNorm: number;
  recordingStartTimeNorm: number;
}

export interface LiveDirectorFrameOutput {
  position: [number, number, number];
  yawRad: number;
  yawDeg: number;
  slot: CustomClipSlot;
  /** Playback time fed into deterministic rig evaluator */
  animTimeSec: number;
  speedScale: number;
  isLocomotion: boolean;
  isReversing: boolean;
  /** Optional temporary gait override (e.g. compact in-place pivot-step stride while turning on the spot) */
  gaitOverride?: StoryWalkGaitSettings | null;
  /** Optional sculpted full-body or upper-body puppet pose override (step-over, sit, banking lean) */
  puppetPose: Partial<Record<StoryPuppetPartId, StoryPuppetJointPose>> | null;
  /** Optional natural head gaze pose (reverse glance, anticipation glance, cursor aim) */
  faceHeadPose: StoryFaceHeadPose;
  /** Currently armed proximity trigger (for the non-recorded viewport HUD prompt) */
  armedTrigger: LiveDirectorProximityCandidate | null;
  /** Human-readable HUD prompt text (e.g. "[SPACE] Step Over · Mossy Rock") */
  hudPromptText: string;
  hudPromptAccent: string;
}

function wrapAngleRad(a: number): number {
  let r = (a + Math.PI) % (Math.PI * 2);
  if (r < 0) r += Math.PI * 2;
  return r - Math.PI;
}

function lerpNum(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function smoothstep01(t: number): number {
  const c = clampNum(t, 0, 1);
  return c * c * (3 - 2 * c);
}

export function createLiveDirectorRuntime(
  charId: string,
  initialPos: [number, number, number],
  initialYawDeg: number,
  initialSeated = false
): LiveDirectorRuntimeState {
  return {
    charId,
    pos: [initialPos[0], initialPos[1], initialPos[2]],
    velXZ: [0, 0],
    yawRad: (initialYawDeg * Math.PI) / 180,
    yawVelRad: 0,
    turnRateRad: 0,
    turnIntentRad: 0,
    torsoTwistDeg: 0,
    headWorldYawRad: (initialYawDeg * Math.PI) / 180,
    headWorldYawVelRad: 0,
    pivotStepWeight: 0,
    stridePhaseSec: 0,
    phase: initialSeated ? 'seated' : 'idle',
    isSeated: initialSeated,
    activeAction: null,
    upperGesture: null,
    nearestCandidate: null,
    secondaryAction: null,
    headPoseDeg: [0, 0, 0],
    saccadeClockSec: 0,
    inertiaFastVel: [0, 0, 0],
    inertiaSlowVel: [0, 0, 0],
    inertiaTail: [0, 0, 0],
    inertiaPrevPos: [initialPos[0], initialPos[1], initialPos[2]],
    inertiaSamples: 0,
    recordedSamples: [],
    lastRecordTimeNorm: -1,
    recordingStartTimeNorm: 0,
  };
}

/**
 * Evaluates a TimedPuppetPoseFrame[] sequence at normalized u in [0, 1].
 */
export function sampleTimedPuppetPoseFrames(
  frames: TimedPuppetPoseFrame[],
  u: number
): Partial<Record<StoryPuppetPartId, StoryPuppetJointPose>> {
  if (frames.length === 0) return NEUTRAL_STEP_PUPPET_POSE;
  const clamped = clampNum(u, 0, 1);
  if (clamped <= frames[0].u) return frames[0].puppetPose;
  if (clamped >= frames[frames.length - 1].u) return frames[frames.length - 1].puppetPose;

  let a = frames[0];
  let b = frames[frames.length - 1];
  for (let i = 0; i < frames.length - 1; i++) {
    if (clamped >= frames[i].u && clamped <= frames[i + 1].u) {
      a = frames[i];
      b = frames[i + 1];
      break;
    }
  }
  const span = Math.max(1e-4, b.u - a.u);
  const rawT = clampNum((clamped - a.u) / span, 0, 1);
  const t = b.curvePreset === 'smooth' ? smoothstep01(rawT) : rawT;

  const partKeys = new Set<StoryPuppetPartId>([
    ...(Object.keys(a.puppetPose) as StoryPuppetPartId[]),
    ...(Object.keys(b.puppetPose) as StoryPuppetPartId[]),
  ]);
  const out: Partial<Record<StoryPuppetPartId, StoryPuppetJointPose>> = {};
  for (const part of partKeys) {
    const pa = a.puppetPose[part] ?? { rxDeg: 0, ryDeg: 0, rzDeg: 0, offsetX: 0, offsetY: 0, offsetZ: 0 };
    const pb = b.puppetPose[part] ?? { rxDeg: 0, ryDeg: 0, rzDeg: 0, offsetX: 0, offsetY: 0, offsetZ: 0 };
    out[part] = {
      rxDeg: lerpNum(pa.rxDeg ?? 0, pb.rxDeg ?? 0, t),
      ryDeg: lerpNum(pa.ryDeg ?? 0, pb.ryDeg ?? 0, t),
      rzDeg: lerpNum(pa.rzDeg ?? 0, pb.rzDeg ?? 0, t),
      offsetX: lerpNum(pa.offsetX ?? 0, pb.offsetX ?? 0, t),
      offsetY: lerpNum(pa.offsetY ?? 0, pb.offsetY ?? 0, t),
      offsetZ: lerpNum(pa.offsetZ ?? 0, pb.offsetZ ?? 0, t),
    };
  }
  return out;
}

function jp(
  rxDeg: number,
  ryDeg: number,
  rzDeg: number,
  offsetX = 0,
  offsetY = 0,
  offsetZ = 0
): StoryPuppetJointPose {
  return { rxDeg, ryDeg, rzDeg, offsetX, offsetY, offsetZ };
}

function mergeAdditivePuppetPose(
  base: Partial<Record<StoryPuppetPartId, StoryPuppetJointPose>> | null,
  add: Partial<Record<StoryPuppetPartId, StoryPuppetJointPose>> | null
): Partial<Record<StoryPuppetPartId, StoryPuppetJointPose>> | null {
  if (!add) return base;
  if (!base) return add;
  const out: Partial<Record<StoryPuppetPartId, StoryPuppetJointPose>> = { ...base };
  for (const [k, v] of Object.entries(add) as Array<[StoryPuppetPartId, StoryPuppetJointPose]>) {
    if (!v) continue;
    const prev = out[k];
    if (!prev) {
      out[k] = v;
    } else {
      out[k] = {
        rxDeg: Number((prev.rxDeg + v.rxDeg).toFixed(2)),
        ryDeg: Number((prev.ryDeg + v.ryDeg).toFixed(2)),
        rzDeg: Number((prev.rzDeg + v.rzDeg).toFixed(2)),
        offsetX: Number(((prev.offsetX ?? 0) + (v.offsetX ?? 0)).toFixed(4)),
        offsetY: Number(((prev.offsetY ?? 0) + (v.offsetY ?? 0)).toFixed(4)),
        offsetZ: Number(((prev.offsetZ ?? 0) + (v.offsetZ ?? 0)).toFixed(4)),
      };
    }
  }
  return out;
}

/**
 * Builds natural sit-down (or stand-up when reversed) puppet pose frames for smooth clay-like seating.
 */
export function buildSitTransitionPoseFrames(
  mode: 'sitDown' | 'standUp'
): TimedPuppetPoseFrame[] {
  // Beat 1 (0..0.24): Slight knee crouch — bend elbows and rotate arms FORWARD to wind up the jump.
  const crouchCoil: Partial<Record<StoryPuppetPartId, StoryPuppetJointPose>> = {
    hips: jp(10, 0, 0, 0, -0.10, 0),
    torso: jp(12, 0, 0),
    head: jp(-8, 0, 0),
    leftArm: jp(-34, 0, -8),
    rightArm: jp(-34, 0, 8),
    leftLowerArm: jp(-32, 0, 0),
    rightLowerArm: jp(-32, 0, 0),
    leftHand: jp(-6, 0, 0),
    rightHand: jp(-6, 0, 0),
    leftLeg: jp(-26, -2, -2),
    leftLowerLeg: jp(48, 0, 0),
    leftFoot: jp(-20, 0, 0),
    rightLeg: jp(-26, 2, 2),
    rightLowerLeg: jp(48, 0, 0),
    rightFoot: jp(-20, 0, 0),
  };

  // Beat 2 (0.24..0.34): Abrupt propulsive spring BACK onto the log (minimal upward rise) —
  // bent arms swing sharply BACK behind the torso as legs tuck briskly.
  const springLaunch: Partial<Record<StoryPuppetPartId, StoryPuppetJointPose>> = {
    hips: jp(-6, 0, 0, 0, -0.12, -0.02),
    torso: jp(-4, 0, 0),
    head: jp(3, 0, 0),
    leftArm: jp(38, 0, -14),
    rightArm: jp(38, 0, 14),
    leftLowerArm: jp(-40, 0, 0),
    rightLowerArm: jp(-40, 0, 0),
    leftHand: jp(-12, 0, 0),
    rightHand: jp(-12, 0, 0),
    leftLeg: jp(-64, -3, -3),
    leftLowerLeg: jp(74, 0, 0),
    leftFoot: jp(10, 0, 0),
    rightLeg: jp(-64, 3, 3),
    rightLowerLeg: jp(74, 0, 0),
    rightFoot: jp(10, 0, 0),
  };

  // Beat 3 (0.34..0.54): Bum hits the log top — arms rotate briskly BACK DOWN right to his sides
  // while elbows are still slightly bent, then straighten out through the bump settle.
  const landSquash: Partial<Record<StoryPuppetPartId, StoryPuppetJointPose>> = {
    hips: jp(-1, 0, 0, 0, -0.78, -0.03),
    torso: jp(14, 0, 0),
    head: jp(-8, 0, 0),
    leftArm: jp(6, 0, -8),
    rightArm: jp(6, 0, 8),
    leftLowerArm: jp(-22, 0, 0),
    rightLowerArm: jp(-22, 0, 0),
    leftHand: jp(2, 0, 0),
    rightHand: jp(2, 0, 0),
    leftLeg: jp(-82, -4, -4),
    leftLowerLeg: jp(88, 0, 0),
    leftFoot: jp(6, 0, 0),
    rightLeg: jp(-82, 4, 4),
    rightLowerLeg: jp(88, 0, 0),
    rightFoot: jp(6, 0, 0),
  };

  // Beat 3b (0.54..0.68): Little bump UP off the log top while elbows straighten out.
  const landBumpUp: Partial<Record<StoryPuppetPartId, StoryPuppetJointPose>> = {
    hips: jp(-4, 0, 0, 0, -0.63, -0.02),
    torso: jp(1, 0, 0),
    head: jp(1, 0, 0),
    leftArm: jp(2, 0, -5),
    rightArm: jp(2, 0, 5),
    leftLowerArm: jp(-10, 0, 0),
    rightLowerArm: jp(-10, 0, 0),
    leftHand: jp(0, 0, 0),
    rightHand: jp(0, 0, 0),
    leftLeg: jp(-74, -4, -4),
    leftLowerLeg: jp(79, 0, 0),
    leftFoot: jp(3, 0, 0),
    rightLeg: jp(-74, 4, 4),
    rightLowerLeg: jp(79, 0, 0),
    rightFoot: jp(3, 0, 0),
  };

  // Beat 3c (0.68..0.84): Little secondary bump DOWN — arms hanging straight by his sides.
  const landBumpDown: Partial<Record<StoryPuppetPartId, StoryPuppetJointPose>> = {
    hips: jp(-2, 0, 0, 0, -0.71, -0.02),
    torso: jp(8, 0, 0),
    head: jp(-4, 0, 0),
    leftArm: jp(0, 0, -2),
    rightArm: jp(0, 0, 2),
    leftLowerArm: jp(-3, 0, 0),
    rightLowerArm: jp(-3, 0, 0),
    leftHand: jp(0, 0, 0),
    rightHand: jp(0, 0, 0),
    leftLeg: jp(-77, -4, -4),
    leftLowerLeg: jp(84, 0, 0),
    leftFoot: jp(5, 0, 0),
    rightLeg: jp(-77, 4, 4),
    rightLowerLeg: jp(84, 0, 0),
    rightFoot: jp(5, 0, 0),
  };

  // Beat 4 (0.84..1.00): Soft settle with straight relaxed arms hanging naturally by his sides.
  const seatedPose: Partial<Record<StoryPuppetPartId, StoryPuppetJointPose>> = {
    hips: jp(-3, 0, 0, 0, -0.68, -0.02),
    torso: jp(5, 0, 0),
    head: jp(-2, 0, 0),
    leftArm: jp(0, 0, 0),
    rightArm: jp(0, 0, 0),
    leftLowerArm: jp(0, 0, 0),
    rightLowerArm: jp(0, 0, 0),
    leftHand: jp(0, 0, 0),
    rightHand: jp(0, 0, 0),
    leftLeg: jp(-76, -4, -4),
    leftLowerLeg: jp(82, 0, 0),
    leftFoot: jp(4, 0, 0),
    rightLeg: jp(-76, 4, 4),
    rightLowerLeg: jp(82, 0, 0),
    rightFoot: jp(4, 0, 0),
  };

  if (mode === 'sitDown') {
    return [
      { u: 0, curvePreset: 'smooth', puppetPose: NEUTRAL_STEP_PUPPET_POSE },
      { u: 0.24, curvePreset: 'smooth', puppetPose: crouchCoil },
      { u: 0.34, curvePreset: 'linear', puppetPose: springLaunch },
      { u: 0.54, curvePreset: 'linear', puppetPose: landSquash },
      { u: 0.68, curvePreset: 'smooth', puppetPose: landBumpUp },
      { u: 0.84, curvePreset: 'smooth', puppetPose: landBumpDown },
      { u: 1, curvePreset: 'smooth', puppetPose: seatedPose },
    ];
  }
  // Stand-up (slide off log — NO hop!):
  // Beat 1 (0.00..0.45): Slide straight forward & down off the edge of the log, elbows bent & arms out a little.
  const slideOffLog: Partial<Record<StoryPuppetPartId, StoryPuppetJointPose>> = {
    hips: jp(4, 0, 0, 0, -0.44, 0),
    torso: jp(10, 0, 0),
    head: jp(-6, 0, 0),
    leftArm: jp(-10, 0, -18),
    rightArm: jp(-10, 0, 18),
    leftLowerArm: jp(-36, 0, 0),
    rightLowerArm: jp(-36, 0, 0),
    leftHand: jp(-4, 0, 0),
    rightHand: jp(-4, 0, 0),
    leftLeg: jp(-42, -3, -3),
    leftLowerLeg: jp(58, 0, 0),
    leftFoot: jp(-14, 0, 0),
    rightLeg: jp(-42, 3, 3),
    rightLowerLeg: jp(58, 0, 0),
    rightFoot: jp(-14, 0, 0),
  };

  // Beat 2 (0.45..0.56): Feet hit the ground solidly — knees absorb the weight, elbows still bent & arms out a little.
  const landFeetSolid: Partial<Record<StoryPuppetPartId, StoryPuppetJointPose>> = {
    hips: jp(6, 0, 0, 0, -0.18, 0),
    torso: jp(10, 0, 0),
    head: jp(-6, 0, 0),
    leftArm: jp(-8, 0, -16),
    rightArm: jp(-8, 0, 16),
    leftLowerArm: jp(-34, 0, 0),
    rightLowerArm: jp(-34, 0, 0),
    leftHand: jp(-2, 0, 0),
    rightHand: jp(-2, 0, 0),
    leftLeg: jp(-24, -2, -2),
    leftLowerLeg: jp(42, 0, 0),
    leftFoot: jp(-16, 0, 0),
    rightLeg: jp(-24, 2, 2),
    rightLowerLeg: jp(42, 0, 0),
    rightFoot: jp(-16, 0, 0),
  };

  return [
    { u: 0, curvePreset: 'smooth', puppetPose: seatedPose },
    { u: 0.45, curvePreset: 'linear', puppetPose: slideOffLog },
    { u: 0.56, curvePreset: 'smooth', puppetPose: landFeetSolid },
    { u: 1, curvePreset: 'smooth', puppetPose: NEUTRAL_STEP_PUPPET_POSE },
  ];
}

/**
 * Scores all nearby Stage Sense targets & scene props with object capabilities to pick the
 * most natural Spacebar interaction right now (e.g. Step Over a rock ahead, Sit On a log behind).
 */
export function findBestProximityTrigger(params: {
  actorPos: [number, number, number];
  actorYawRad: number;
  moveDirXZ: [number, number];
  isReversing: boolean;
  isSeated: boolean;
  proximityRadius: number;
  legLengthMeters?: number;
  stageSenseTargets: StageSenseScannedTarget[];
  sceneItems?: StorySceneItem[];
}): LiveDirectorProximityCandidate | null {
  const {
    actorPos,
    actorYawRad,
    moveDirXZ,
    isReversing,
    isSeated,
    proximityRadius,
    legLengthMeters = 0.86,
    stageSenseTargets,
    sceneItems = [],
  } = params;

  if (isSeated || stageSenseTargets.length === 0) return null;

  const fwdX = Math.sin(actorYawRad);
  const fwdZ = Math.cos(actorYawRad);
  const moveLen = Math.hypot(moveDirXZ[0], moveDirXZ[1]);
  const mvX = moveLen > 0.05 ? moveDirXZ[0] / moveLen : fwdX;
  const mvZ = moveLen > 0.05 ? moveDirXZ[1] / moveLen : fwdZ;

  // Map sceneItem explicit propSetup capability so author-assigned actions always win!
  const itemCapMap = new Map<string, StoryStageSenseTag[]>();
  for (const it of sceneItems) {
    if (it.propSetup?.capabilityActive === false) continue;
    const cap = it.propSetup?.capability;
    if (!cap) continue;
    const mapped: StoryStageSenseTag[] = [];
    if (
      cap === 'stepOver' ||
      cap === 'stepOn' ||
      cap === 'jumpOverStationary' ||
      cap === 'jumpOverRunning'
    ) {
      mapped.push('stepOver');
    }
    if (cap === 'sit') mapped.push('sit');
    if (cap === 'pickup' || cap === 'throwable') {
      mapped.push('pickup');
    }
    if (
      cap === 'climbOnto' ||
      cap === 'climbVertical' ||
      cap === 'vaultOver' ||
      cap === 'ladder' ||
      cap === 'rope' ||
      cap === 'stairs'
    ) {
      mapped.push('climb');
    }
    if (mapped.length > 0) itemCapMap.set(it.id, mapped);
  }

  let best: LiveDirectorProximityCandidate | null = null;
  const maxDist = Math.max(0.4, proximityRadius);

  for (const target of stageSenseTargets) {
    const effectiveTags =
      (target.sourceKind === 'sceneItem' ? itemCapMap.get(target.sourceId) : undefined) ??
      target.tags;
    if (!effectiveTags || effectiveTags.length === 0) continue;

    const dx = target.contactPin[0] - actorPos[0];
    const dz = target.contactPin[2] - actorPos[2];
    const horizDist = Math.hypot(dx, dz);
    const radiusPad = Math.max(target.size[0], target.size[2]) * 0.5;
    const surfaceDist = Math.max(0, horizDist - radiusPad);
    const sourceItem =
      target.sourceKind === 'sceneItem'
        ? sceneItems.find((it) => it.id === target.sourceId)
        : undefined;
    const effectiveMaxDist = sourceItem?.propSetup?.primaryTriggerRadius
      ? Math.max(0.4, sourceItem.propSetup.primaryTriggerRadius)
      : maxDist;
    if (surfaceDist > effectiveMaxDist) continue;

    const dirX = horizDist > 1e-4 ? dx / horizDist : fwdX;
    const dirZ = horizDist > 1e-4 ? dz / horizDist : fwdZ;
    const facingDot = fwdX * dirX + fwdZ * dirZ; // +1 facing prop, -1 facing away (ready to sit!)
    const moveDot = mvX * dirX + mvZ * dirZ;

    // Score each eligible tag on this target
    for (const tag of effectiveTags) {
      let score = (1 - surfaceDist / Math.max(0.4, effectiveMaxDist)) * 1.4;
      let reportedDist = surfaceDist;
      let entryPosXZ: [number, number] = [actorPos[0], actorPos[2]];
      let exitPosXZ: [number, number] = [actorPos[0], actorPos[2]];
      let entryYawRad = actorYawRad;
      let clearance: ObstacleClearanceAssessment | undefined;

      if (tag === 'sit') {
        // Measure sit reach from the contact pin using the seat's narrow depth (not a long log's full half-length)
        const seatPad = Math.min(target.size[0], target.size[2]) * 0.5;
        const sitSurfaceDist = Math.max(0, horizDist - seatPad);
        if (sitSurfaceDist > Math.min(effectiveMaxDist, 1.9)) continue;
        reportedDist = sitSurfaceDist;
        score = (1 - sitSurfaceDist / Math.max(0.4, effectiveMaxDist)) * 1.4;
        // Huge natural bonus when facing AWAY from the log/stump (backed up right in front of it!)
        const backFacingBonus = facingDot < -0.15 ? 1.45 + (-facingDot) * 0.9 : 0.25;
        const reverseBonus = isReversing ? 0.85 : 0;
        score += backFacingBonus + reverseBonus;

        // Respect the animator's exact backed-up placement in front of the log — NEVER force a
        // step forward to a hardcoded standDist before sitting.
        const outwardX = horizDist > 0.05 ? -dirX : fwdX;
        const outwardZ = horizDist > 0.05 ? -dirZ : fwdZ;
        entryPosXZ = [actorPos[0], actorPos[2]];
        exitPosXZ = [target.contactPin[0], target.contactPin[2]];
        entryYawRad = facingDot < -0.15 ? actorYawRad : Math.atan2(outwardX, outwardZ);
      } else if (tag === 'stepOver') {
        // Must be generally in front of actor / along movement direction
        if (facingDot < 0.22 && moveDot < 0.35) continue;
        score += Math.max(0, facingDot) * 0.95 + Math.max(0, moveDot) * 0.75;
        const bounds = stageSenseTargetToBounds(target);
        clearance = assessObstacleClearance({
          bounds,
          groundY: actorPos[1],
          crossingDirXZ: [dirX, dirZ],
          legLengthMeters,
          propId: target.sourceId,
        });
        const halfDepth = Math.max(0.24, clearance.propDepthMeters * 0.5);
        entryPosXZ = [
          target.center[0] - dirX * (halfDepth + 0.34),
          target.center[2] - dirZ * (halfDepth + 0.34),
        ];
        exitPosXZ = [
          target.center[0] + dirX * (halfDepth + 0.44),
          target.center[2] + dirZ * (halfDepth + 0.44),
        ];
        entryYawRad = Math.atan2(dirX, dirZ);
      } else if (tag === 'pickup') {
        if (facingDot < 0.35) continue;
        score += facingDot * 0.95;
        const reachDist = Math.max(0.45, radiusPad + 0.35);
        entryPosXZ = [
          target.contactPin[0] - dirX * reachDist,
          target.contactPin[2] - dirZ * reachDist,
        ];
        exitPosXZ = [...entryPosXZ];
        entryYawRad = Math.atan2(dirX, dirZ);
      } else if (tag === 'climb') {
        if (facingDot < 0.35) continue;
        score += facingDot * 0.85;
        const approachDist = Math.max(0.42, radiusPad + 0.28);
        entryPosXZ = [
          target.contactPin[0] - dirX * approachDist,
          target.contactPin[2] - dirZ * approachDist,
        ];
        exitPosXZ = target.ledgePin
          ? [target.ledgePin[0], target.ledgePin[2]]
          : [target.center[0], target.center[2]];
        entryYawRad = Math.atan2(dirX, dirZ);
      } else {
        continue;
      }

      if (!best || score > best.score) {
        const meta = STAGE_SENSE_TAG_META[tag] ?? {
          label: tag,
          colorHex: '#DEC37E',
        };
        best = {
          target,
          actionKind: tag,
          label: `${meta.label} · ${target.name}`,
          accentHex: meta.colorHex,
          distance: Number(reportedDist.toFixed(2)),
          score,
          entryPosXZ,
          entryYawRad,
          exitPosXZ,
          seatY: target.contactPin[1],
          clearance,
        };
      }
    }
  }

  return best;
}

/**
 * Triggers the Spacebar (smart context action) or a quick hotkey (1–5) on the live actor.
 */
export function triggerLiveDirectorAction(params: {
  runtime: LiveDirectorRuntimeState;
  config: LiveDirectorConfig;
  forcedAction?: LiveDirectorContextActionKind;
  upperBodyOnly?: boolean;
  sampleGroundY: (x: number, z: number) => number;
  legLengthMeters?: number;
  hasMoveInput?: boolean;
  isRunning?: boolean;
}): boolean {
  const {
    runtime,
    config,
    forcedAction,
    upperBodyOnly = false,
    sampleGroundY,
    legLengthMeters = 0.86,
    hasMoveInput,
    isRunning,
  } = params;

  // Pass 2 (armsOnly) or upper-body hotkey fires a non-blocking gesture while walking or idling!
  const isGestureKind =
    forcedAction === 'wave' ||
    forcedAction === 'talk' ||
    forcedAction === 'point' ||
    forcedAction === 'shrug' ||
    forcedAction === 'laugh' ||
    forcedAction === 'dance';
  if (config.passMask === 'armsOnly' || (upperBodyOnly && isGestureKind)) {
    const gestureAct = forcedAction ?? 'wave';
    const labelMap: Record<string, string> = {
      wave: 'Wave',
      talk: 'Talk',
      point: 'Point',
      shrug: 'Shrug',
      laugh: 'Laugh',
      dance: 'Celebrate',
    };
    const durMap: Record<string, number> = {
      wave: 1.45,
      talk: 1.7,
      point: 1.25,
      shrug: 1.15,
      laugh: 1.6,
      dance: 1.65,
    };
    runtime.upperGesture = {
      action: gestureAct,
      label: labelMap[gestureAct] ?? 'Action',
      elapsedSec: 0,
      durationSec: durMap[gestureAct] ?? 1.4,
    };
    return true;
  }

  // Don't double-trigger a full-body action while one is mid-flight
  if (runtime.activeAction) return false;

  // Standing back up from seated pose
  if (runtime.isSeated && (!forcedAction || forcedAction === 'sit' || forcedAction === 'standUp')) {
    const standPos: [number, number, number] = [
      runtime.pos[0] + Math.sin(runtime.yawRad) * 0.34,
      sampleGroundY(
        runtime.pos[0] + Math.sin(runtime.yawRad) * 0.34,
        runtime.pos[2] + Math.cos(runtime.yawRad) * 0.34
      ),
      runtime.pos[2] + Math.cos(runtime.yawRad) * 0.34,
    ];
    runtime.activeAction = {
      id: `act_${uid()}`,
      kind: 'standUp',
      label: 'Stand Up',
      upperBodyOnly: false,
      startPos: [...runtime.pos],
      entryPos: [...runtime.pos],
      endPos: standPos,
      startYawRad: runtime.yawRad,
      entryYawRad: runtime.yawRad,
      endYawRad: runtime.yawRad,
      warpDurationSec: 0,
      actionDurationSec: 0.72,
      elapsedSec: 0,
      poseFrames: buildSitTransitionPoseFrames('standUp'),
    };
    runtime.phase = 'standUp';
    return true;
  }

  // Contextual proximity prop action when Spacebar pressed without a forced override
  const cand = !forcedAction ? runtime.nearestCandidate : null;
  if (cand) {
    // Never walk/warp forward before sitting — launch the reach-back & palm-pivot lift right where the actor stands.
    const warpSec =
      cand.actionKind === 'sit'
        ? 0
        : config.autoAlignWarp
        ? 0.18
        : 0;
    const entryY = sampleGroundY(cand.entryPosXZ[0], cand.entryPosXZ[1]);
    // In slot='sit', proceduralRigAnimator shifts hips by -0.8 * refLen (leaving hips at rootY + 0.2 * refLen).
    // Offset rootY below cand.seatY so the butt rests right on the log top and the upper body/hands stay
    // level with standing height instead of lifting a foot above the log.
    const sitRootOffset = Math.max(0.06, Math.min(0.28, legLengthMeters * 0.14));
    const exitY =
      cand.actionKind === 'sit'
        ? Math.max(entryY, cand.seatY - sitRootOffset)
        : cand.actionKind === 'climb' && cand.target.ledgePin
        ? cand.target.ledgePin[1]
        : sampleGroundY(cand.exitPosXZ[0], cand.exitPosXZ[1]);

    let poseFrames: TimedPuppetPoseFrame[] | undefined;
    let actionDur = 0.85;

    if (cand.actionKind === 'stepOver') {
      const propH = cand.clearance?.propHeightMeters ?? Math.max(0.2, cand.target.size[1]);
      const propD = cand.clearance?.propDepthMeters ?? Math.max(0.28, Math.min(cand.target.size[0], cand.target.size[2]));
      const liftScale = config.autoStepHeightFit
        ? clampNum((propH / Math.max(0.3, legLengthMeters * 0.55)), 0.72, 1.45)
        : 1.0;
      poseFrames = buildStepOverFootLockFrames({
        propHeightMeters: propH,
        legLengthMeters,
        liftScale,
        leadSide: Math.sin(runtime.stridePhaseSec * Math.PI * 2) >= 0 ? 'left' : 'right',
      });
      actionDur = clampNum(0.72 + propD * 0.35, 0.72, 1.25);
    } else if (cand.actionKind === 'sit') {
      poseFrames = buildSitTransitionPoseFrames('sitDown');
      actionDur = 0.78;
    } else if (cand.actionKind === 'pickup') {
      actionDur = 0.92;
    } else if (cand.actionKind === 'climb') {
      actionDur = 1.05;
    }

    runtime.activeAction = {
      id: `act_${uid()}`,
      kind: cand.actionKind,
      label: cand.label,
      upperBodyOnly: false,
      targetId: cand.target.sourceId,
      targetName: cand.target.name,
      startPos: [...runtime.pos],
      entryPos: [cand.entryPosXZ[0], entryY, cand.entryPosXZ[1]],
      endPos: [cand.exitPosXZ[0], exitY, cand.exitPosXZ[1]],
      startYawRad: runtime.yawRad,
      entryYawRad: cand.entryYawRad,
      endYawRad: cand.entryYawRad,
      warpDurationSec: warpSec,
      actionDurationSec: actionDur,
      elapsedSec: 0,
      poseFrames,
    };
    runtime.phase = warpSec > 0 ? 'warpLeadIn' : 'actionActive';
    return true;
  }

  // Fallback non-prop action (Jump / Wave / Talk / Sit in place / Dance / Attack)
  const act = forcedAction ?? config.fallbackSpaceAction;
  if (act === 'sit') {
    runtime.activeAction = {
      id: `act_${uid()}`,
      kind: 'sit',
      label: 'Sit Down',
      upperBodyOnly: false,
      startPos: [...runtime.pos],
      entryPos: [...runtime.pos],
      endPos: [...runtime.pos],
      startYawRad: runtime.yawRad,
      entryYawRad: runtime.yawRad,
      endYawRad: runtime.yawRad,
      warpDurationSec: 0,
      actionDurationSec: 0.72,
      elapsedSec: 0,
      poseFrames: buildSitTransitionPoseFrames('sitDown'),
    };
    runtime.phase = 'actionActive';
    return true;
  }

  if (act === 'jump') {
    const horizSpeed = Math.hypot(runtime.velXZ[0], runtime.velXZ[1]);
    const movingNow = hasMoveInput ?? horizSpeed >= 0.2;
    const runningNow = Boolean(
      isRunning || runtime.phase === 'run' || horizSpeed >= Math.max(1.5, config.walkSpeed * 1.3)
    );
    const strideClipKey = chooseStrideJumpClip(horizSpeed, movingNow, runningNow);
    const jumpDur = getStrideJumpDuration(strideClipKey);
    const fullRoot = sampleStrideJumpRoot(strideClipKey, jumpDur, legLengthMeters);
    const naturalAvgSpeed = jumpDur > 0.05 ? fullRoot.forwardTravelMeters / jumpDur : 0;
    const jumpTravelScale =
      strideClipKey !== 'Jump' && naturalAvgSpeed > 0.25 && horizSpeed > naturalAvgSpeed
        ? clampNum(horizSpeed / naturalAvgSpeed, 1.0, 1.65)
        : 1.0;
    const totalFwdTravel = fullRoot.forwardTravelMeters * jumpTravelScale;
    const endX = runtime.pos[0] + Math.sin(runtime.yawRad) * totalFwdTravel;
    const endZ = runtime.pos[2] + Math.cos(runtime.yawRad) * totalFwdTravel;
    const endY = sampleGroundY(endX, endZ);

    runtime.activeAction = {
      id: `act_${uid()}`,
      kind: 'jump',
      label: strideClipKey,
      upperBodyOnly: false,
      startPos: [...runtime.pos],
      entryPos: [...runtime.pos],
      endPos: [endX, endY, endZ],
      startYawRad: runtime.yawRad,
      entryYawRad: runtime.yawRad,
      endYawRad: runtime.yawRad,
      warpDurationSec: 0,
      actionDurationSec: jumpDur,
      elapsedSec: 0,
      strideClipKey,
      jumpTravelScale,
    };
    runtime.phase = 'actionActive';
    return true;
  }

  const dur =
    act === 'wave'
      ? 1.35
      : act === 'talk'
      ? 1.5
      : act === 'dance'
      ? 1.8
      : 0.75;

  runtime.activeAction = {
    id: `act_${uid()}`,
    kind: act,
    label: act.charAt(0).toUpperCase() + act.slice(1),
    upperBodyOnly: false,
    startPos: [...runtime.pos],
    entryPos: [...runtime.pos],
    endPos: [...runtime.pos],
    startYawRad: runtime.yawRad,
    entryYawRad: runtime.yawRad,
    endYawRad: runtime.yawRad,
    warpDurationSec: 0,
    actionDurationSec: dur,
    elapsedSec: 0,
  };
  runtime.phase = 'actionActive';
  return true;
}

function actionKindToClipSlot(kind: LiveDirectorContextActionKind): CustomClipSlot {
  switch (kind) {
    case 'sit':
      // Drive the reach-back -> palm-pivot lift -> settle transition cleanly on 'idle' so
      // it never snaps into sitting legs early or double-bends the knees before reaching the log.
      return 'idle';
    case 'jump':
    case 'climb':
      return 'jump';
    case 'wave':
      return 'wave';
    case 'talk':
    case 'point':
    case 'shrug':
    case 'laugh':
      return 'talk';
    case 'dance':
      return 'dance';
    case 'attack':
    case 'pickup':
      return 'attack';
    case 'standUp':
      return 'idle';
    case 'stepOver':
    default:
      return 'walk';
  }
}

function evaluateUpperGesturePose(
  action: LiveDirectorContextActionKind,
  elapsedSec: number,
  durationSec: number
): Partial<Record<StoryPuppetPartId, StoryPuppetJointPose>> | null {
  const u = clampNum(elapsedSec / Math.max(0.2, durationSec), 0, 1);
  const env = Math.sin(u * Math.PI);
  if (action === 'point') {
    const reach = smoothstep01(Math.min(1, u / 0.25)) * smoothstep01(Math.min(1, (1 - u) / 0.3));
    return {
      rightArm: jp(-78 * reach, 6 * reach, -8 * reach),
      rightLowerArm: jp(-10 * reach, 0, 0),
      torso: jp(4 * reach, -10 * reach, 0),
      head: jp(-2 * reach, -8 * reach, 0),
    };
  }
  if (action === 'shrug') {
    const lift = smoothstep01(Math.min(1, u / 0.28)) * smoothstep01(Math.min(1, (1 - u) / 0.32));
    return {
      leftArm: jp(-18 * lift, -10 * lift, 32 * lift),
      rightArm: jp(-18 * lift, 10 * lift, -32 * lift),
      leftLowerArm: jp(-78 * lift, -18 * lift, 0),
      rightLowerArm: jp(-78 * lift, 18 * lift, 0),
      head: jp(-4 * lift, 0, 9 * lift),
      torso: jp(-3 * lift, 0, 0),
    };
  }
  if (action === 'laugh') {
    const shake = Math.sin(elapsedSec * 16) * env;
    return {
      torso: jp(-14 * env + shake * 4, 0, shake * 2),
      head: jp(-18 * env + shake * 5, 0, shake * 3),
      leftArm: jp(-24 * env, 0, 14 * env),
      rightArm: jp(-24 * env, 0, -14 * env),
      leftLowerArm: jp(-64 * env, 0, 0),
      rightLowerArm: jp(-64 * env, 0, 0),
    };
  }
  return null;
}

function evaluateSecondaryActionPose(
  sec: NonNullable<LiveDirectorRuntimeState['secondaryAction']>
): Partial<Record<StoryPuppetPartId, StoryPuppetJointPose>> {
  const u = clampNum(sec.elapsedSec / Math.max(0.15, sec.durationSec), 0, 1);
  if (sec.phase === 'holding') {
    const wind = smoothstep01(Math.min(1, sec.elapsedSec / 0.26));
    if (sec.kind === 'throw') {
      return {
        torso: jp(-8 * wind, 28 * wind, 0),
        rightArm: jp(-132 * wind, 18 * wind, -28 * wind),
        rightLowerArm: jp(-64 * wind, 0, 0),
        leftArm: jp(-34 * wind, 0, 22 * wind),
        head: jp(-4 * wind, -14 * wind, 0),
      };
    }
    if (sec.kind === 'raise') {
      return {
        rightArm: jp(-148 * wind, 0, -10 * wind),
        rightLowerArm: jp(-18 * wind, 0, 0),
      };
    }
    return {
      torso: jp(-5 * wind, 18 * wind, 0),
      rightArm: jp(-68 * wind, 12 * wind, -18 * wind),
      rightLowerArm: jp(-72 * wind, 0, 0),
    };
  }
  const snap = Math.sin(u * Math.PI);
  if (sec.kind === 'throw') {
    return {
      torso: jp(22 * snap, -30 * snap, 0),
      rightArm: jp(-42 * (1 - u) + 18 * u, -16 * snap, -8 * snap),
      rightLowerArm: jp(-18 * (1 - u), 0, 0),
      leftArm: jp(24 * snap, 0, 16 * snap),
    };
  }
  if (sec.kind === 'poke') {
    const thrust = Math.sin(u * Math.PI);
    return {
      torso: jp(10 * thrust, -14 * thrust, 0),
      rightArm: jp(-86 * thrust, -6 * thrust, 0),
      rightLowerArm: jp(-8 * (1 - thrust), 0, 0),
    };
  }
  if (sec.kind === 'swing') {
    const sweep = Math.sin(u * Math.PI);
    return {
      torso: jp(8 * sweep, -36 * u + 20 * (1 - u), 0),
      rightArm: jp(-76 * sweep, -42 * u + 32 * (1 - u), -14 * sweep),
      rightLowerArm: jp(-22 * sweep, 0, 0),
    };
  }
  return {
    rightArm: jp(-130 * snap, 0, -8 * snap),
    rightLowerArm: jp(-20 * snap, 0, 0),
  };
}

/**
 * Triggers the held-object secondary action (e.g. Alt key).
 * Supports both `holdRelease` (wind arm back until released) and `singlePress` (e.g. poke).
 */
export function triggerLiveDirectorSecondaryPress(params: {
  runtime: LiveDirectorRuntimeState;
  sceneItems?: StorySceneItem[];
}): boolean {
  const { runtime, sceneItems = [] } = params;
  if (runtime.activeAction || runtime.isSeated) return false;
  const item = runtime.carriedItemId
    ? sceneItems.find((it) => it.id === runtime.carriedItemId)
    : undefined;
  const secCfg = item?.propSetup?.secondaryAction;
  const kind = secCfg?.enabled ? secCfg.kind : 'poke';
  const mode = secCfg?.enabled ? secCfg.mode : 'singlePress';
  const label =
    mode === 'holdRelease'
      ? secCfg?.holdLabel || (kind === 'throw' ? 'Winding Throw' : `Holding ${kind}`)
      : secCfg?.label || kind.charAt(0).toUpperCase() + kind.slice(1);

  if (mode === 'holdRelease') {
    runtime.secondaryAction = {
      phase: 'holding',
      kind,
      mode,
      elapsedSec: 0,
      durationSec: 0.45,
      label,
      itemId: item?.id,
    };
  } else {
    runtime.secondaryAction = {
      phase: 'releasing',
      kind,
      mode,
      elapsedSec: 0,
      durationSec: kind === 'swing' ? 0.56 : 0.46,
      label,
      itemId: item?.id,
    };
  }
  return true;
}

/**
 * Completes a `holdRelease` secondary action when the key is let go (e.g., releasing Alt throws the stick).
 */
export function releaseLiveDirectorSecondary(params: {
  runtime: LiveDirectorRuntimeState;
  sceneItems?: StorySceneItem[];
}): { releasedThrowItemId?: string } {
  const { runtime, sceneItems = [] } = params;
  const sec = runtime.secondaryAction;
  if (!sec || sec.phase !== 'holding') return {};
  const item = sec.itemId ? sceneItems.find((it) => it.id === sec.itemId) : undefined;
  const secCfg = item?.propSetup?.secondaryAction;
  runtime.secondaryAction = {
    phase: 'releasing',
    kind: sec.kind,
    mode: sec.mode,
    elapsedSec: 0,
    durationSec: sec.kind === 'throw' ? 0.58 : 0.48,
    label: secCfg?.releaseLabel || (sec.kind === 'throw' ? 'Throw!' : sec.kind),
    itemId: sec.itemId,
  };
  if (sec.kind === 'throw' && runtime.carriedItemId) {
    const thrownId = runtime.carriedItemId;
    runtime.carriedItemId = undefined;
    runtime.carriedItemName = undefined;
    return { releasedThrowItemId: thrownId };
  }
  return {};
}

/**
 * Computes the physical maximum ground speed (m/s) a character of leg length `legLengthMeters`
 * can walk at a given Step Speed & Step Length without the planted stance foot sliding.
 */
export function computeNoSlideMaxGroundSpeed(params: {
  legLengthMeters: number;
  stepSpeed: number;
  stepLengthScale: number;
  isReversing?: boolean;
  isRunning?: boolean;
}): { maxStepLengthMeters: number; stepDurationSec: number; maxGroundSpeed: number } {
  const effLeg = clampNum(params.legLengthMeters, 0.24, 1.85);
  const safeStepLenScale = clampNum(params.stepLengthScale, 0.55, 1.5);
  const safeStepSpeed = clampNum(params.stepSpeed, 0.25, 2.5);
  const strideMult = params.isReversing ? 0.46 : params.isRunning ? 1.02 : 0.62;
  const maxStrideMult = params.isReversing ? 0.54 : params.isRunning ? 1.24 : 0.72;
  const baseStepDur = params.isRunning ? 0.31 : 0.52;
  const maxStepLengthMeters = clampNum(
    effLeg * strideMult * safeStepLenScale,
    effLeg * 0.14,
    effLeg * maxStrideMult
  );
  const stepDurationSec = clampNum((baseStepDur * safeStepLenScale) / safeStepSpeed, 0.14, 1.6);
  return {
    maxStepLengthMeters,
    stepDurationSec,
    maxGroundSpeed: maxStepLengthMeters / stepDurationSec,
  };
}

/**
 * Advances the Live Director character controller by `dt` seconds with smooth inertia damping,
 * stride-locked walk/run/reverse phase, motion-warped proximity actions, and living natural gaze.
 */
export function stepLiveDirectorFrame(params: {
  runtime: LiveDirectorRuntimeState;
  config: LiveDirectorConfig;
  input: LiveDirectorInputState;
  dt: number;
  playheadNorm: number;
  sceneDurationSec: number;
  isRecordingNow: boolean;
  stageSenseTargets: StageSenseScannedTarget[];
  sceneItems?: StorySceneItem[];
  sampleGroundY: (x: number, z: number) => number;
  legLengthMeters?: number;
}): LiveDirectorFrameOutput {
  const {
    runtime,
    config,
    input,
    dt: rawDt,
    playheadNorm,
    sceneDurationSec,
    isRecordingNow,
    stageSenseTargets,
    sceneItems,
    sampleGroundY,
    legLengthMeters = 0.86,
  } = params;

  const dt = clampNum(rawDt, 0.001, 0.08);
  runtime.saccadeClockSec += dt;

  // Advance upper-body gesture timer (if active)
  if (runtime.upperGesture) {
    runtime.upperGesture.elapsedSec += dt;
    if (runtime.upperGesture.elapsedSec >= runtime.upperGesture.durationSec) {
      runtime.upperGesture = null;
    }
  }

  let outSlot: CustomClipSlot = runtime.isSeated ? 'sit' : 'idle';
  let outAnimTimeSec = runtime.stridePhaseSec;
  let outSpeedScale = 1.0;
  let isLocomotion = false;
  let isReversing = false;
  let gaitOverride: StoryWalkGaitSettings | null = null;
  let puppetPose: Partial<Record<StoryPuppetPartId, StoryPuppetJointPose>> | null = null;
  let moveDirXZ: [number, number] = [Math.sin(runtime.yawRad), Math.cos(runtime.yawRad)];

  // Only drive full-body locomotion/actions in Pass 1 (fullBody)
  if (config.passMask === 'fullBody') {
    // 1. Active motion-warped / sculpted action takes precedence
    if (runtime.activeAction) {
      const act = runtime.activeAction;
      act.elapsedSec += dt;
      const totalDur = act.warpDurationSec + act.actionDurationSec;

      if (act.warpDurationSec > 0 && act.elapsedSec < act.warpDurationSec) {
        // Micro-warp lead-in: smoothly guide last step into exact contactPin entry pose
        const wu = smoothstep01(act.elapsedSec / act.warpDurationSec);
        runtime.pos[0] = lerpNum(act.startPos[0], act.entryPos[0], wu);
        runtime.pos[2] = lerpNum(act.startPos[2], act.entryPos[2], wu);
        runtime.pos[1] = sampleGroundY(runtime.pos[0], runtime.pos[2]);
        const dyaw = wrapAngleRad(act.entryYawRad - act.startYawRad);
        runtime.yawRad = wrapAngleRad(act.startYawRad + dyaw * wu);
        runtime.stridePhaseSec += dt * 1.15;
        runtime.phase = 'warpLeadIn';
        outSlot = 'walk';
        outAnimTimeSec = runtime.stridePhaseSec;
        isLocomotion = true;
      } else {
        const au = clampNum(
          (act.elapsedSec - act.warpDurationSec) / Math.max(0.05, act.actionDurationSec),
          0,
          1
        );
        if (act.kind === 'sit') {
          // Abrupt backward spring onto the log top (propels BACK more than UP):
          //  - 0.00..0.24: Stay planted while knees crouch & bent arms swing forward.
          //  - 0.24..0.54: Sharp explosive spring straight back onto endPos (zero clearing hop).
          //  - 0.54..1.00: Firmly landed on log while a clear bump up & down sells the weight.
          const jumpU = clampNum((au - 0.24) / 0.30, 0, 1);
          const backEase = 1 - Math.pow(1 - jumpU, 4.2);
          runtime.pos[0] = lerpNum(act.entryPos[0], act.endPos[0], backEase);
          runtime.pos[2] = lerpNum(act.entryPos[2], act.endPos[2], backEase);
          runtime.pos[1] = lerpNum(act.entryPos[1], act.endPos[1], backEase);
          const dyawSit = wrapAngleRad(act.endYawRad - act.entryYawRad);
          runtime.yawRad = wrapAngleRad(act.entryYawRad + dyawSit * backEase);
        } else if (act.kind === 'jump' && act.strideClipKey) {
          // Drive exact root travel & pelvis height arc from Jakey's Stride clip
          const localElapsed = Math.max(0, act.elapsedSec - act.warpDurationSec);
          const rootSample = sampleStrideJumpRoot(
            act.strideClipKey,
            localElapsed,
            legLengthMeters
          );
          const fwdX = Math.sin(act.entryYawRad);
          const fwdZ = Math.cos(act.entryYawRad);
          const rightX = Math.cos(act.entryYawRad);
          const rightZ = -Math.sin(act.entryYawRad);
          const tScale = act.jumpTravelScale ?? 1.0;
          const fwdTravel = rootSample.forwardTravelMeters * tScale;
          runtime.pos[0] =
            act.entryPos[0] +
            fwdX * fwdTravel +
            rightX * rootSample.sideTravelMeters;
          runtime.pos[2] =
            act.entryPos[2] +
            fwdZ * fwdTravel +
            rightZ * rootSample.sideTravelMeters;
          const groundY = sampleGroundY(runtime.pos[0], runtime.pos[2]);
          runtime.pos[1] = groundY + rootSample.hipHeightDeltaMeters;
          runtime.yawRad = act.entryYawRad;
          runtime.phase = 'actionActive';
          // Keep clean 'idle' (or 'run' for Leap/Bound) underneath so takeoff/landing blends seamlessly
          outSlot =
            act.strideClipKey === 'Leap' || act.strideClipKey === 'Bound'
              ? 'run'
              : act.strideClipKey === 'Hop'
              ? 'walk'
              : 'idle';
          outAnimTimeSec =
            outSlot === 'idle' ? runtime.saccadeClockSec : runtime.stridePhaseSec;
        } else {
          const eased = smoothstep01(au);
          runtime.pos[0] = lerpNum(act.entryPos[0], act.endPos[0], eased);
          runtime.pos[2] = lerpNum(act.entryPos[2], act.endPos[2], eased);

          if (act.kind === 'jump') {
            const groundY = sampleGroundY(runtime.pos[0], runtime.pos[2]);
            const arcY = Math.sin(au * Math.PI) * 0.62;
            runtime.pos[1] = groundY + arcY;
          } else if (act.kind === 'standUp') {
            // Slide forward & downward off the log cleanly with zero upward hop:
            //  - 0.00..0.48: root glides smoothly forward & down onto endPos (feet hit ground solidly).
            //  - 0.48..1.00: firmly planted on ground while straightening up.
            const slideU = clampNum(au / 0.48, 0, 1);
            const slideEase = slideU * slideU * (3 - 2 * slideU);
            runtime.pos[0] = lerpNum(act.entryPos[0], act.endPos[0], slideEase);
            runtime.pos[2] = lerpNum(act.entryPos[2], act.endPos[2], slideEase);
            runtime.pos[1] = lerpNum(act.entryPos[1], act.endPos[1], slideEase);
          } else if (act.kind === 'climb') {
            const groundY = lerpNum(act.entryPos[1], act.endPos[1], eased);
            runtime.pos[1] = groundY + Math.sin(au * Math.PI) * 0.25;
          } else {
            runtime.pos[1] = sampleGroundY(runtime.pos[0], runtime.pos[2]);
          }

          const dyaw = wrapAngleRad(act.endYawRad - act.entryYawRad);
          runtime.yawRad = wrapAngleRad(act.entryYawRad + dyaw * eased);
          runtime.phase = act.kind === 'standUp' ? 'standUp' : 'actionActive';
          outSlot = actionKindToClipSlot(act.kind);
          outAnimTimeSec = au * act.actionDurationSec;
        }

        if (act.poseFrames && outSlot !== 'sit') {
          let poseSampleU = au;
          if (act.kind === 'sit') {
            // Shape non-linear abrupt spring & quick drop curve:
            //   0.24..0.34: ultra-abrupt snap launch (easeOutQuint)
            //   0.34..0.54: crisp fast drop onto the log & rapid arm drop (easeInQuad)
            if (au > 0.24 && au <= 0.34) {
              const t = (au - 0.24) / 0.10;
              poseSampleU = 0.24 + (1 - Math.pow(1 - t, 5.0)) * 0.10;
            } else if (au > 0.34 && au <= 0.54) {
              const t = (au - 0.34) / 0.20;
              poseSampleU = 0.34 + t * t * 0.20;
            }
          }
          const sampledPose = sampleTimedPuppetPoseFrames(act.poseFrames, poseSampleU);
          if (act.kind === 'sit' && sampledPose.hips) {
            // Drive hips in WORLD space so rising runtime.pos[1] onto the log NEVER stacks on top of
            // hips.offsetY to launch the character upward. He propels back at low height, hits the log
            // with a weighted squash, bumps UP, bumps DOWN, and settles seamlessly into slot='sit'.
            const targetSitDrop = clampNum(legLengthMeters * 0.8, 0.32, 0.9);
            const standHipsWorldY = act.entryPos[1] + legLengthMeters;
            const seatedHipsWorldY = act.endPos[1] + legLengthMeters - targetSitDrop;
            const crouchHipsWorldY = standHipsWorldY - legLengthMeters * 0.095;
            // Minimal rise — stays below standing hip height so the spring reads as propelling BACK.
            const springPeakHipsWorldY = Math.min(
              standHipsWorldY - legLengthMeters * 0.04,
              Math.max(standHipsWorldY - legLengthMeters * 0.04, seatedHipsWorldY)
            );
            const squashHipsWorldY = seatedHipsWorldY - legLengthMeters * 0.085;
            const bumpUpHipsWorldY = seatedHipsWorldY + legLengthMeters * 0.048;
            const bumpDownHipsWorldY = seatedHipsWorldY - legLengthMeters * 0.028;

            let desiredHipsWorldY = seatedHipsWorldY;
            if (au <= 0.24) {
              desiredHipsWorldY = lerpNum(
                standHipsWorldY,
                crouchHipsWorldY,
                smoothstep01(au / 0.24)
              );
            } else if (au <= 0.34) {
              const t = (au - 0.24) / 0.10;
              const springOut = 1 - Math.pow(1 - t, 5.0);
              desiredHipsWorldY = lerpNum(crouchHipsWorldY, springPeakHipsWorldY, springOut);
            } else if (au <= 0.54) {
              const t = (au - 0.34) / 0.20;
              desiredHipsWorldY = lerpNum(springPeakHipsWorldY, squashHipsWorldY, t * t);
            } else if (au <= 0.68) {
              desiredHipsWorldY = lerpNum(
                squashHipsWorldY,
                bumpUpHipsWorldY,
                smoothstep01((au - 0.54) / 0.14)
              );
            } else if (au <= 0.84) {
              desiredHipsWorldY = lerpNum(
                bumpUpHipsWorldY,
                bumpDownHipsWorldY,
                smoothstep01((au - 0.68) / 0.16)
              );
            } else {
              desiredHipsWorldY = lerpNum(
                bumpDownHipsWorldY,
                seatedHipsWorldY,
                smoothstep01((au - 0.84) / 0.16)
              );
            }

            const compensatedOffsetY = desiredHipsWorldY - (runtime.pos[1] + legLengthMeters);
            puppetPose = {
              ...sampledPose,
              hips: {
                ...sampledPose.hips,
                offsetY: clampNum(compensatedOffsetY, -0.96, 0.2),
              },
            };
          } else if (act.kind === 'standUp' && sampledPose.hips) {
            // World-space hips strictly SLIDE DOWN off the log until feet hit ground solidly
            // (zero upward hop!), hold a brief grounded knee absorb, then stand up straight.
            const targetSitDrop = clampNum(legLengthMeters * 0.8, 0.32, 0.9);
            const seatedHipsWorldY = act.entryPos[1] + legLengthMeters - targetSitDrop;
            const standHipsWorldY = act.endPos[1] + legLengthMeters;
            const landDipHipsWorldY = Math.min(
              seatedHipsWorldY,
              standHipsWorldY - legLengthMeters * 0.15
            );

            let desiredHipsWorldY = standHipsWorldY;
            if (au <= 0.45) {
              const t = au / 0.45;
              // Crisp gravity slide downward off the log edge
              desiredHipsWorldY = lerpNum(seatedHipsWorldY, landDipHipsWorldY, t * t);
            } else if (au <= 0.56) {
              desiredHipsWorldY = landDipHipsWorldY;
            } else {
              desiredHipsWorldY = lerpNum(
                landDipHipsWorldY,
                standHipsWorldY,
                smoothstep01((au - 0.56) / 0.44)
              );
            }

            const compensatedOffsetY = desiredHipsWorldY - (runtime.pos[1] + legLengthMeters);
            puppetPose = {
              ...sampledPose,
              hips: {
                ...sampledPose.hips,
                offsetY: clampNum(compensatedOffsetY, -0.96, 0.2),
              },
            };
          } else {
            puppetPose = sampledPose;
          }
        }

        if (act.elapsedSec >= totalDur) {
          if (act.kind === 'sit') {
            runtime.isSeated = true;
            runtime.seatedPropId = act.targetId;
            runtime.seatedPropName = act.targetName;
            runtime.seatedY = act.endPos[1];
            runtime.phase = 'seated';
            runtime.velXZ = [0, 0];
          } else if (act.kind === 'standUp') {
            runtime.isSeated = false;
            runtime.seatedPropId = undefined;
            runtime.seatedPropName = undefined;
            runtime.seatedY = undefined;
            runtime.phase = 'idle';
          } else if (act.kind === 'stepOver') {
            // Preserve forward walking momentum cleanly out of step-over!
            const carrySpd = input.forward || input.left || input.right ? config.walkSpeed * 0.85 : 0;
            runtime.velXZ = [
              Math.sin(runtime.yawRad) * carrySpd,
              Math.cos(runtime.yawRad) * carrySpd,
            ];
            runtime.phase = carrySpd > 0.1 ? 'walk' : 'idle';
          } else if (act.kind === 'pickup') {
            if (act.targetId) {
              runtime.carriedItemId = act.targetId;
              runtime.carriedItemName = act.targetName ?? 'Item';
            }
            runtime.phase = 'idle';
          } else if (act.kind === 'jump' && act.strideClipKey) {
            runtime.pos[1] = sampleGroundY(runtime.pos[0], runtime.pos[2]);
            const stillMoving = Boolean(input.forward || input.left || input.right);
            if (stillMoving && act.strideClipKey !== 'Jump') {
              const carrySpd =
                input.run || act.strideClipKey === 'Leap' || act.strideClipKey === 'Bound'
                  ? config.runSpeed
                  : config.walkSpeed * 0.95;
              runtime.velXZ = [
                Math.sin(runtime.yawRad) * carrySpd,
                Math.cos(runtime.yawRad) * carrySpd,
              ];
              runtime.phase =
                input.run || act.strideClipKey === 'Leap' || act.strideClipKey === 'Bound'
                  ? 'run'
                  : 'walk';
            } else {
              runtime.velXZ = [0, 0];
              runtime.phase = 'idle';
            }
          } else {
            runtime.phase = 'idle';
          }
          runtime.activeAction = null;
        }
      }
    } else if (runtime.isSeated) {
      // Seated idle — pushing forward smoothly stands up!
      if (input.forward) {
        triggerLiveDirectorAction({
          runtime,
          config,
          forcedAction: 'standUp',
          sampleGroundY,
          legLengthMeters,
        });
      }
      runtime.velXZ = [0, 0];
      runtime.phase = 'seated';
      outSlot = 'sit';
      outAnimTimeSec = runtime.saccadeClockSec;
      // slot='sit' already drives the full seated leg pose (never double-bend legs!).
      // Layer an arms-only cancel pose (+24° upper arm, +36° forearm) to offset slot='sit's
      // lap-bent arms (-0.42/-0.62 rad) so arms stay straight down by his sides with zero pop.
      puppetPose = {
        leftArm: jp(24, 0, 0),
        rightArm: jp(24, 0, 0),
        leftLowerArm: jp(36, 0, 0),
        rightLowerArm: jp(36, 0, 0),
      };
    } else {
      // 2. Biomechanical Human Locomotion & Gradual Pixar-Style Turning
      // Principles (Hollands, Patla & Vickers human steering kinematics):
      //  a) Top-down cranio-caudal sequence: Head anticipates first -> Shoulders/Torso twist -> Hips follow.
      //  b) Second-order angular spring (yawVelRad): never snaps on frame 1; eases in and settles with weight.
      //  c) Stance-foot ("back-foot") pivot modulation: turning torque pulses subtly during single-leg stance
      //     instead of gliding at a mechanical constant angular velocity.
      //  d) Speed-coupled turning arc: running arcs wider with centripetal bank; sharp turns decelerate
      //     momentarily to pivot on the back foot rather than crab-sliding sideways.
      //  e) Standing pivot-step: turning in place lifts the feet incrementally instead of rotating like a statue.
      const inFwd = (input.forward ? 1 : 0) - (input.backward ? 1 : 0);
      const inStrafe = (input.right ? 1 : 0) - (input.left ? 1 : 0);
      const hasMoveInput = inFwd !== 0 || inStrafe !== 0;

      const linearInertia = clampNum(config.inertia ?? 0.45, 0, 1);
      const turnSpeedMult = clampNum(config.turnSpeed ?? 1.0, 0.35, 2.2);
      const turnSmooth = clampNum(config.turnSmoothing ?? 0.62, 0, 1);

      // Linear acceleration/deceleration time constant
      const tau = 0.04 + linearInertia * 0.2;
      const dampAlpha = 1 - Math.exp(-dt / tau);
      const prevYaw = runtime.yawRad;
      const curLinSpeed = Math.hypot(runtime.velXZ[0], runtime.velXZ[1]);

      // Back-foot / stance-phase pivot pulse: peaks twice per stride cycle when one foot is planted.
      // In actorFacing mode keep turning fluid and continuous while Left/Right is held.
      const stancePulse = Math.abs(Math.cos(runtime.stridePhaseSec * Math.PI * 2));
      const stancePivotFactor =
        config.steeringMode === 'actorFacing'
          ? curLinSpeed > 0.12 || runtime.pivotStepWeight > 0.15
            ? lerpNum(1.0, 0.92 + 0.14 * stancePulse, turnSmooth * 0.5)
            : 1.0
          : curLinSpeed > 0.12 || runtime.pivotStepWeight > 0.15
          ? lerpNum(1.0, 0.7 + 0.5 * stancePulse, turnSmooth * 0.85)
          : 1.0;

      // Speed-dependent human max turning rate (rad/s):
      //  - Brisk walk can pivot crisply on the back foot (~2.25 rad/s * turnSpeed)
      //  - Fast run widens into a sweeping curved arc (centripetal momentum limit)
      //  - Standing pivot steps incrementally at a comfortable human cadence (~1.85 rad/s * turnSpeed)
      const baseHumanTurnRad =
        curLinSpeed < 0.3
          ? 1.95
          : curLinSpeed <= config.walkSpeed * 1.15
          ? 2.25
          : 2.25 / (1 + Math.max(0, curLinSpeed - config.walkSpeed) * 0.28 * (0.45 + turnSmooth * 0.8));
      const smoothRateScale = lerpNum(1.35, 0.72, turnSmooth);
      const maxTurnRateRad = baseHumanTurnRad * turnSpeedMult * smoothRateScale * stancePivotFactor;

      let desiredYawVel = 0;
      let desiredVx = 0;
      let desiredVz = 0;
      let nextTurnIntentRad = 0;

      const noSlideOn = config.noSlideFootLock !== false;
      const noSlideFwdCap = computeNoSlideMaxGroundSpeed({
        legLengthMeters,
        stepSpeed: config.stepSpeed ?? 1.0,
        stepLengthScale: config.walkGait.stepLength ?? 1.0,
        isReversing: false,
      }).maxGroundSpeed;
      const noSlideRunCap = computeNoSlideMaxGroundSpeed({
        legLengthMeters,
        stepSpeed: config.stepSpeed ?? 1.0,
        stepLengthScale: config.walkGait.stepLength ?? 1.0,
        isReversing: false,
        isRunning: true,
      }).maxGroundSpeed;
      const noSlideRevCap = computeNoSlideMaxGroundSpeed({
        legLengthMeters,
        stepSpeed: config.stepSpeed ?? 1.0,
        stepLengthScale: config.walkGait.stepLength ?? 1.0,
        isReversing: true,
      }).maxGroundSpeed;
      const effWalkSpeed = noSlideOn ? Math.min(config.walkSpeed, noSlideFwdCap) : config.walkSpeed;
      const effRunSpeed = noSlideOn ? Math.min(config.runSpeed, noSlideRunCap) : config.runSpeed;
      const effReverseSpeed = noSlideOn
        ? Math.min(config.reverseSpeed, noSlideRevCap)
        : config.reverseSpeed;

      if (config.steeringMode === 'actorFacing') {
        // Puppet / Actor-Facing steering: Left/Right turn fluidly as long as held; Back walks backwards!
        if (inStrafe !== 0) {
          // Left (+1 yaw CCW around +Y), Right (-1 yaw CW around +Y)
          desiredYawVel = -inStrafe * maxTurnRateRad;
          nextTurnIntentRad = -inStrafe * (0.55 + turnSmooth * 0.35);
        }
        // Smooth responsive angular inertia: begins turning fluidly right away and settles cleanly on release
        const angTau = 0.025 + turnSmooth * 0.13;
        const angAlpha = 1 - Math.exp(-dt / angTau);
        runtime.yawVelRad += (desiredYawVel - runtime.yawVelRad) * angAlpha;
        if (Math.abs(runtime.yawVelRad) < 0.004 && inStrafe === 0) {
          runtime.yawVelRad = 0;
        }
        runtime.yawRad = wrapAngleRad(runtime.yawRad + runtime.yawVelRad * dt);

        const fx = Math.sin(runtime.yawRad);
        const fz = Math.cos(runtime.yawRad);
        if (inFwd > 0) {
          const spd = input.run ? effRunSpeed : effWalkSpeed;
          // Gentle natural slowdown while executing a hard turning carve
          const carveFactor =
            1 - clampNum(Math.abs(runtime.yawVelRad) / 4.2, 0, 0.28) * turnSmooth;
          desiredVx = fx * spd * carveFactor;
          desiredVz = fz * spd * carveFactor;
        } else if (inFwd < 0) {
          isReversing = true;
          desiredVx = -fx * effReverseSpeed;
          desiredVz = -fz * effReverseSpeed;
        }
      } else {
        // Camera-Relative steering with biomechanical curved turns & back-foot pivots
        const camLen = Math.hypot(input.cameraForwardXZ[0], input.cameraForwardXZ[1]);
        const cfx = camLen > 1e-4 ? input.cameraForwardXZ[0] / camLen : 0;
        const cfz = camLen > 1e-4 ? input.cameraForwardXZ[1] / camLen : -1;
        // Right vector in Three.js Y-up: cross(camFwd, up) = (-cfz, cfx)
        const crx = -cfz;
        const crz = cfx;

        let wishX = cfx * inFwd + crx * inStrafe;
        let wishZ = cfz * inFwd + crz * inStrafe;
        const wishLen = Math.hypot(wishX, wishZ);
        if (wishLen > 1e-4) {
          wishX /= wishLen;
          wishZ /= wishLen;

          const fx = Math.sin(runtime.yawRad);
          const fz = Math.cos(runtime.yawRad);
          const moveVsFaceDot = wishX * fx + wishZ * fz;

          // Auto reverse when holding BackLock OR backing directly into a nearby sit-tagged prop
          const backingNearSit =
            inFwd < 0 &&
            runtime.nearestCandidate?.actionKind === 'sit' &&
            runtime.nearestCandidate.distance < 1.6;
          if ((input.backLock && moveVsFaceDot < -0.25) || backingNearSit) {
            isReversing = true;
            desiredVx = wishX * effReverseSpeed;
            desiredVz = wishZ * effReverseSpeed;
            desiredYawVel = 0;
          } else {
            const targetYaw = Math.atan2(wishX, wishZ);
            const headingErr = wrapAngleRad(targetYaw - runtime.yawRad);
            nextTurnIntentRad = headingErr;

            // Proportional angular velocity capped by biomechanical maxTurnRateRad
            const kp = lerpNum(9.5, 2.9, turnSmooth);
            desiredYawVel = clampNum(headingErr * kp, -maxTurnRateRad, maxTurnRateRad);

            // Second-order angular spring: smooth ease-in (no frame-1 snap!) and weighty settle
            const angTau = 0.032 + turnSmooth * 0.22;
            const angAlpha = 1 - Math.exp(-dt / angTau);
            runtime.yawVelRad += (desiredYawVel - runtime.yawVelRad) * angAlpha;
            // Prevent overshoot when very close to target heading
            const stepYaw = runtime.yawVelRad * dt;
            if (
              Math.abs(headingErr) < 0.04 &&
              Math.sign(stepYaw) === Math.sign(headingErr) &&
              Math.abs(stepYaw) > Math.abs(headingErr)
            ) {
              runtime.yawRad = targetYaw;
              runtime.yawVelRad *= 0.25;
            } else {
              runtime.yawRad = wrapAngleRad(runtime.yawRad + stepYaw);
            }

            // Align travel direction with actual facing during gradual turns (no sideways sliding!)
            const newFx = Math.sin(runtime.yawRad);
            const newFz = Math.cos(runtime.yawRad);
            const spd = input.run ? effRunSpeed : effWalkSpeed;
            const alignCos = Math.cos(headingErr);
            // On sharp >45° turnarounds, briefly ease linear speed so the actor pivots cleanly on the back foot
            const turnSlowdown = lerpNum(
              1.0,
              0.24 + 0.76 * clampNum((alignCos + 0.15) / 1.15, 0, 1),
              turnSmooth
            );
            // Blend between pure facing-driven arc (at high turnSmooth) and responsive wish dir (at 0% turnSmooth)
            const faceFollowBlend = clampNum(turnSmooth * 0.92, 0, 0.92);
            let steerX = lerpNum(wishX, newFx, faceFollowBlend);
            let steerZ = lerpNum(wishZ, newFz, faceFollowBlend);
            const steerLen = Math.hypot(steerX, steerZ);
            if (steerLen > 1e-4) {
              steerX /= steerLen;
              steerZ /= steerLen;
            }
            desiredVx = steerX * spd * turnSlowdown;
            desiredVz = steerZ * spd * turnSlowdown;
          }
        } else {
          // Key released: smoothly bleed off angular velocity with natural follow-through
          const settleTau = 0.035 + turnSmooth * 0.14;
          runtime.yawVelRad *= Math.exp(-dt / settleTau);
          if (Math.abs(runtime.yawVelRad) < 0.01) runtime.yawVelRad = 0;
          runtime.yawRad = wrapAngleRad(runtime.yawRad + runtime.yawVelRad * dt);
        }
      }

      // Smoothly track anticipation intent (decays cleanly once turn finishes)
      const intentAlpha = 1 - Math.exp(-dt / 0.07);
      runtime.turnIntentRad += (nextTurnIntentRad - runtime.turnIntentRad) * intentAlpha;

      runtime.velXZ[0] += (desiredVx - runtime.velXZ[0]) * dampAlpha;
      runtime.velXZ[1] += (desiredVz - runtime.velXZ[1]) * dampAlpha;

      const curSpeed = Math.hypot(runtime.velXZ[0], runtime.velXZ[1]);
      if (curSpeed < 0.025 && !hasMoveInput) {
        runtime.velXZ[0] = 0;
        runtime.velXZ[1] = 0;
      }

      const finalSpeed = Math.hypot(runtime.velXZ[0], runtime.velXZ[1]);
      runtime.pos[0] += runtime.velXZ[0] * dt;
      runtime.pos[2] += runtime.velXZ[1] * dt;
      runtime.pos[1] = sampleGroundY(runtime.pos[0], runtime.pos[2]);

      const rawTurnRate = wrapAngleRad(runtime.yawRad - prevYaw) / dt;
      runtime.turnRateRad += (rawTurnRate - runtime.turnRateRad) * (1 - Math.exp(-dt / 0.14));

      // Calm follow-through torso twist (driven smoothly by actual rotation, never jerking on key taps)
      const rawTwistTarget = clampNum(
        -runtime.turnRateRad * 4.5 * (0.3 + turnSmooth * 0.65),
        -12,
        12
      );
      const twistAlpha = 1 - Math.exp(-dt / 0.24);
      runtime.torsoTwistDeg += (rawTwistTarget - runtime.torsoTwistDeg) * twistAlpha;

      // Detect signed forward/backward velocity relative to facing direction
      const fx = Math.sin(runtime.yawRad);
      const fz = Math.cos(runtime.yawRad);
      const signedFwdSpeed = runtime.velXZ[0] * fx + runtime.velXZ[1] * fz;
      if (signedFwdSpeed < -0.12) isReversing = true;

      // Detect in-place pivot turning (low linear speed, active angular rotation)
      const absTurnRate = Math.abs(runtime.turnRateRad);
      const isPivotStepping = finalSpeed <= 0.14 && absTurnRate > 0.12;
      const pivotTarget = isPivotStepping ? 1 : 0;
      runtime.pivotStepWeight +=
        (pivotTarget - runtime.pivotStepWeight) * (1 - Math.exp(-dt / 0.09));

      const stepSpeedMult = clampNum(config.stepSpeed ?? 1.0, 0.2, 3.0);

      if (finalSpeed > 0.08) {
        moveDirXZ = [runtime.velXZ[0] / finalSpeed, runtime.velXZ[1] / finalSpeed];
        const isRunningNow =
          !isReversing &&
          effRunSpeed > effWalkSpeed + 0.1 &&
          finalSpeed > (effWalkSpeed + effRunSpeed) * 0.48;
        runtime.phase = isReversing ? 'reverse' : isRunningNow ? 'run' : 'walk';
        outSlot = isRunningNow ? 'run' : 'walk';
        isLocomotion = true;

        // Independent Movement Speed vs Step Speed:
        //  - Movement Speed (walkSpeed/reverseSpeed/runSpeed) controls ground travel speed
        //  - Step Speed (stepSpeed) independently controls leg/arm cycle rate (ramped smoothly by inertia ratio)
        const activeTargetSpeed = Math.max(
          0.12,
          isRunningNow ? effRunSpeed : isReversing ? effReverseSpeed : effWalkSpeed
        );
        const speedRatio = clampNum(finalSpeed / activeTargetSpeed, 0, 1.5);
        const stepLenNorm = clampNum(config.walkGait.stepLength ?? 1.0, 0.55, 1.55);
        const baseCyclesPerSec =
          (isRunningNow ? 1.55 : isReversing ? 0.95 : 1.08) / stepLenNorm;
        const pivotPhaseAdd = absTurnRate * 0.14 * stepSpeedMult * dt;
        const phaseDelta = speedRatio * baseCyclesPerSec * stepSpeedMult * dt + pivotPhaseAdd;
        // Reverse walk plays walk phase smoothly backward!
        runtime.stridePhaseSec += isReversing ? -phaseDelta : phaseDelta;
        if (runtime.stridePhaseSec < 0) runtime.stridePhaseSec += 1000;
        outAnimTimeSec = runtime.stridePhaseSec;
        outSpeedScale = clampNum(speedRatio * stepSpeedMult, 0.25, 2.5);

        // Physically grounded centripetal banking lean (proportional to speed * turnRate!) + torso lead twist
        const speedNorm = clampNum(finalSpeed / Math.max(0.8, config.walkSpeed), 0.25, 2.1);
        const bankDeg = clampNum(
          -runtime.turnRateRad * speedNorm * (3.2 + turnSmooth * 3.8),
          -12,
          12
        );
        const twistDeg = Number(runtime.torsoTwistDeg.toFixed(1));
        const hipShiftX = clampNum(
          -runtime.turnRateRad * 0.018 * (0.4 + turnSmooth * 0.6),
          -0.04,
          0.04
        );
        if (Math.abs(bankDeg) > 0.3 || Math.abs(twistDeg) > 0.3) {
          puppetPose = {
            torso: jp(isReversing ? -4 : 1.5, twistDeg, Number(bankDeg.toFixed(1))),
            hips: jp(0, Number((-twistDeg * 0.25).toFixed(1)), Number((bankDeg * 0.35).toFixed(1)), Number(hipShiftX.toFixed(3)), -0.012 * Math.min(1, absTurnRate), 0),
          };
        }
      } else if (runtime.pivotStepWeight > 0.12) {
        // Standing incremental pivot-step: feet visibly pick up & step around instead of sliding on ice!
        runtime.phase = 'walk';
        outSlot = 'walk';
        isLocomotion = true;
        const pivotStepRate = Math.max(0.35, absTurnRate * 0.48) * stepSpeedMult;
        runtime.stridePhaseSec += pivotStepRate * dt;
        outAnimTimeSec = runtime.stridePhaseSec;
        outSpeedScale = clampNum(pivotStepRate, 0.25, 2.2);

        // Compact step-in-place gait so feet pick up neatly without striding forward!
        gaitOverride = {
          ...config.walkGait,
          stepLength: clampNum((config.walkGait.stepLength ?? 1.0) * 0.38, 0.25, 0.55),
          armSwing: clampNum((config.walkGait.armSwing ?? 1.0) * 0.45, 0.15, 0.7),
          bob: clampNum((config.walkGait.bob ?? 1.0) * 0.55, 0.2, 0.9),
        };

        const twistDeg = Number(runtime.torsoTwistDeg.toFixed(1));
        const shiftDir = Math.sign(runtime.turnRateRad || runtime.turnIntentRad || 1);
        const pivotHipX = Number((shiftDir * 0.028 * runtime.pivotStepWeight).toFixed(3));
        const pivotHipY = Number((-0.024 * runtime.pivotStepWeight).toFixed(3));
        puppetPose = {
          torso: jp(2.5 * runtime.pivotStepWeight, twistDeg, Number((-runtime.turnRateRad * 1.8).toFixed(1))),
          hips: jp(0, Number((-twistDeg * 0.3).toFixed(1)), 0, pivotHipX, pivotHipY, 0),
        };
      } else {
        runtime.phase = 'idle';
        outSlot = 'idle';
        outAnimTimeSec = runtime.saccadeClockSec;
        if (Math.abs(runtime.torsoTwistDeg) > 0.4) {
          puppetPose = {
            torso: jp(0, Number(runtime.torsoTwistDeg.toFixed(1)), 0),
          };
        }
      }
    }

    // Re-evaluate nearby Stage Sense proximity trigger
    runtime.nearestCandidate = findBestProximityTrigger({
      actorPos: runtime.pos,
      actorYawRad: runtime.yawRad,
      moveDirXZ,
      isReversing,
      isSeated: runtime.isSeated,
      proximityRadius: config.proximityRadius,
      legLengthMeters,
      stageSenseTargets,
      sceneItems,
    });

    // Optional Auto-Clear Low Obstacles: automatically step over low obstacles while walking toward them
    if (
      config.autoClearObstacles &&
      !runtime.activeAction &&
      !runtime.isSeated &&
      input.forward &&
      runtime.nearestCandidate?.actionKind === 'stepOver' &&
      runtime.nearestCandidate.distance < 0.72
    ) {
      triggerLiveDirectorAction({
        runtime,
        config,
        sampleGroundY,
        legLengthMeters,
      });
    }
  }

  // 3. Natural Head & Eye Gaze (Lazy World-Space Follow, Reverse Glance, Cursor Aim, Micro-Saccades)
  // World-space critically-damped lazy head follow:
  // Keeps the head calm during single or rapid multi-tap turns (zero key-press telegraphing),
  // then smoothly glides around in ONE fluid sweep to catch up to the new body heading.
  const turnSmoothForHead = clampNum(config.turnSmoothing ?? 0.62, 0, 1);
  const headFollowTau = 0.22 + turnSmoothForHead * 0.30;
  const headOmega = 1.0 / headFollowTau;
  const headWorldErr = wrapAngleRad(runtime.yawRad - runtime.headWorldYawRad);
  const headSpringAcc =
    headWorldErr * headOmega * headOmega - 2 * headOmega * runtime.headWorldYawVelRad;
  runtime.headWorldYawVelRad += headSpringAcc * dt;
  runtime.headWorldYawRad = wrapAngleRad(
    runtime.headWorldYawRad + runtime.headWorldYawVelRad * dt
  );
  // Keep natural anatomical neck limit (±38°) during rapid 180° turns
  const clampedNeckLagRad = clampNum(
    wrapAngleRad(runtime.headWorldYawRad - runtime.yawRad),
    -0.66,
    0.66
  );
  runtime.headWorldYawRad = wrapAngleRad(runtime.yawRad + clampedNeckLagRad);

  let targetTiltFB = 0;
  let targetTurnLR = 0;
  let targetTiltLR = 0;
  let headDampTau = 0.22;

  if (config.gazeMode === 'cursor' || config.passMask === 'headFace') {
    const nx = clampNum(input.cursorNx ?? 0, -1, 1);
    const ny = clampNum(input.cursorNy ?? 0, -1, 1);
    targetTurnLR = nx * 46;
    targetTiltFB = ny * 28;
    targetTiltLR = -nx * 10;
    headDampTau = 0.1;
  } else if (isReversing && config.glanceBackOnReverse) {
    // Natural human over-the-shoulder glance back toward the log when backing up!
    targetTurnLR = 44;
    targetTiltFB = 12;
    targetTiltLR = -8;
    headDampTau = 0.16;
  } else if (
    config.autoAnticipationGaze &&
    runtime.nearestCandidate &&
    runtime.nearestCandidate.distance < config.proximityRadius * 0.85
  ) {
    // Subtle natural glance toward the rock/log you're about to interact with!
    const cand = runtime.nearestCandidate;
    const dx = cand.target.contactPin[0] - runtime.pos[0];
    const dz = cand.target.contactPin[2] - runtime.pos[2];
    const worldAngle = Math.atan2(dx, dz);
    const relYawDeg = (wrapAngleRad(worldAngle - runtime.yawRad) * 180) / Math.PI;
    targetTurnLR = clampNum(relYawDeg * 0.55, -45, 45);
    targetTiltFB = cand.actionKind === 'stepOver' || cand.actionKind === 'pickup' ? 16 : 8;
    headDampTau = 0.2;
  } else if (config.gazeMode === 'pathAhead') {
    // Lazy follow: head lags smoothly behind the turning body and catches up in one fluid motion
    targetTurnLR = (clampedNeckLagRad * 180) / Math.PI;
    targetTiltLR = clampNum(-runtime.turnRateRad * 2.0, -5, 5);
    headDampTau = 0.16;
  }

  if (config.microSaccades) {
    const t = runtime.saccadeClockSec;
    targetTurnLR += Math.sin(t * 0.83) * 2.0 + Math.sin(t * 2.17) * 0.9;
    targetTiltFB += Math.cos(t * 0.67) * 1.2;
  }

  const headAlpha = 1 - Math.exp(-dt / headDampTau);
  runtime.headPoseDeg[0] += (targetTiltFB - runtime.headPoseDeg[0]) * headAlpha;
  runtime.headPoseDeg[1] += (targetTurnLR - runtime.headPoseDeg[1]) * headAlpha;
  runtime.headPoseDeg[2] += (targetTiltLR - runtime.headPoseDeg[2]) * headAlpha;

  const faceHeadPose: StoryFaceHeadPose = {
    tiltFBDeg: Number(runtime.headPoseDeg[0].toFixed(2)),
    turnLRDeg: Number(runtime.headPoseDeg[1].toFixed(2)),
    tiltLRDeg: Number(runtime.headPoseDeg[2].toFixed(2)),
  };

  // Advance active secondary held-item action timer
  if (runtime.secondaryAction) {
    runtime.secondaryAction.elapsedSec += dt;
    if (
      runtime.secondaryAction.phase === 'releasing' &&
      runtime.secondaryAction.elapsedSec >= runtime.secondaryAction.durationSec
    ) {
      runtime.secondaryAction = null;
    }
  }

  // Stride-style dual-timescale pelvis velocity-delta inertia physics:
  // At constant walk/run speed fastVel === slowVel (zero offset). Whenever speed changes
  // (Walk -> Run burst, Run -> Walk/Stop brake, or hard lateral carve), spine, chest,
  // neck/head, and arms absorb & follow through naturally like real body mass.
  const canApplyBodyInertia =
    config.passMask === 'fullBody' &&
    !runtime.isSeated &&
    (!runtime.activeAction || runtime.activeAction.kind === 'stepOver');

  if (canApplyBodyInertia && dt > 1e-4 && dt <= 0.16) {
    const legRefScale = clampNum(legLengthMeters / 0.86, 0.35, 1.85);
    const vx = (runtime.pos[0] - runtime.inertiaPrevPos[0]) / (legRefScale * dt);
    const vy = (runtime.pos[1] - runtime.inertiaPrevPos[1]) / (legRefScale * dt);
    const vz = (runtime.pos[2] - runtime.inertiaPrevPos[2]) / (legRefScale * dt);
    runtime.inertiaPrevPos[0] = runtime.pos[0];
    runtime.inertiaPrevPos[1] = runtime.pos[1];
    runtime.inertiaPrevPos[2] = runtime.pos[2];

    const vSq = vx * vx + vy * vy + vz * vz;
    if (vSq > 256) {
      runtime.inertiaSamples = 0;
      runtime.inertiaFastVel = [0, 0, 0];
      runtime.inertiaSlowVel = [0, 0, 0];
      runtime.inertiaTail = [0, 0, 0];
    } else {
      runtime.inertiaSamples += 1;
      if (runtime.inertiaSamples === 2) {
        runtime.inertiaFastVel = [vx, vy, vz];
        runtime.inertiaSlowVel = [vx, vy, vz];
      } else if (runtime.inertiaSamples >= 3) {
        const sWeight = clampNum(config.strideStyle?.weight ?? 0, -1, 1);
        const sEnergy = clampNum(config.strideStyle?.energy ?? 0, -1, 1);
        const h = dt * (1 - 0.14 * sWeight + 0.09 * sEnergy);
        const gainFast = -Math.expm1(-h * 34);
        const gainSlow = -Math.expm1(-h * 6.5);
        const gainTail = -Math.expm1(-h * 11.5);

        runtime.inertiaFastVel[0] += (vx - runtime.inertiaFastVel[0]) * gainFast;
        runtime.inertiaFastVel[1] += (vy - runtime.inertiaFastVel[1]) * gainFast;
        runtime.inertiaFastVel[2] += (vz - runtime.inertiaFastVel[2]) * gainFast;

        runtime.inertiaSlowVel[0] += (vx - runtime.inertiaSlowVel[0]) * gainSlow;
        runtime.inertiaSlowVel[1] += (vy - runtime.inertiaSlowVel[1]) * gainSlow;
        runtime.inertiaSlowVel[2] += (vz - runtime.inertiaSlowVel[2]) * gainSlow;

        const bodyWorldX = runtime.inertiaFastVel[0] - runtime.inertiaSlowVel[0];
        const bodyWorldY = runtime.inertiaFastVel[1] - runtime.inertiaSlowVel[1];
        const bodyWorldZ = runtime.inertiaFastVel[2] - runtime.inertiaSlowVel[2];

        runtime.inertiaTail[0] += (bodyWorldX - runtime.inertiaTail[0]) * gainTail;
        runtime.inertiaTail[1] += (bodyWorldY - runtime.inertiaTail[1]) * gainTail;
        runtime.inertiaTail[2] += (bodyWorldZ - runtime.inertiaTail[2]) * gainTail;

        // Project world velocity delta onto character-local axes:
        // forward = (sin(yaw), cos(yaw)), right = (-cos(yaw), sin(yaw))
        const sy = Math.sin(runtime.yawRad);
        const cy = Math.cos(runtime.yawRad);
        const localBodyZ = bodyWorldX * sy + bodyWorldZ * cy;
        const localBodyX = -bodyWorldX * cy + bodyWorldZ * sy;
        const localBodyY = bodyWorldY;

        const localTailZ = runtime.inertiaTail[0] * sy + runtime.inertiaTail[2] * cy;
        const localTailX = -runtime.inertiaTail[0] * cy + runtime.inertiaTail[2] * sy;
        const localTailY = runtime.inertiaTail[1];

        const surge = Math.tanh(localBodyZ * 2.15);
        const side = Math.tanh(localBodyX * 1.65);
        const rise = Math.tanh(localBodyY * 1.9);

        const drag = Math.tanh(localTailZ * 2.35);
        const bankTail = Math.tanh(localTailX * 1.75);
        const release = Math.tanh(localTailY * 2.1);

        const intensity = clampNum(1 + 0.22 * sWeight + 0.18 * sEnergy, 0.55, 1.5);
        const impulseMag = Math.hypot(surge, side, rise);
        if (impulseMag > 0.015 || Math.hypot(drag, bankTail, release) > 0.015) {
          // Positive surge (Walk -> Run): torso lags back (-rx), chest yields, hips absorb slightly;
          // Negative surge (Run -> Walk/Stop): upper body pitches smoothly forward (+rx) then settles.
          const trunkPitchDeg = clampNum((-12.5 * surge + 5.5 * rise) * intensity, -16, 16);
          const trunkRollDeg = clampNum((-7.5 * side) * intensity, -12, 12);
          const neckPitchDeg = clampNum((-4.8 * surge - 1.8 * trunkPitchDeg * 0.22) * intensity, -10, 10);
          const headPitchDeg = clampNum((6.2 * drag - 3.2 * release - 0.2 * trunkPitchDeg) * intensity, -12, 12);
          const headRollDeg = clampNum((4.4 * bankTail) * intensity, -9, 9);

          const armPitchDeg = clampNum((15.5 * surge - 6.2 * drag) * intensity, -22, 22);
          const armRollDeg = clampNum((-6.2 * side + 3.0 * release) * intensity, -12, 12);
          const forePitchDeg = clampNum((-11.0 * drag + 5.8 * surge) * intensity, -18, 18);
          const hipDipY = -clampNum((Math.abs(surge) * 0.024 + Math.max(0, -rise) * 0.014) * intensity, 0, 0.034);

          const inertiaPose: Partial<Record<StoryPuppetPartId, StoryPuppetJointPose>> = {
            hips: jp(0, 0, Number((trunkRollDeg * 0.25).toFixed(2)), 0, Number(hipDipY.toFixed(4)), 0),
            torso: jp(Number((trunkPitchDeg * 0.56).toFixed(2)), 0, Number((trunkRollDeg * 0.58).toFixed(2))),
            chest: jp(Number((trunkPitchDeg * 0.62).toFixed(2)), 0, Number((trunkRollDeg * 0.44).toFixed(2))),
            neck: jp(Number(neckPitchDeg.toFixed(2)), 0, Number((-trunkRollDeg * 0.28).toFixed(2))),
            head: jp(Number(headPitchDeg.toFixed(2)), 0, Number(headRollDeg.toFixed(2))),
            leftArm: jp(Number(armPitchDeg.toFixed(2)), 0, Number(armRollDeg.toFixed(2))),
            rightArm: jp(Number(armPitchDeg.toFixed(2)), 0, Number(armRollDeg.toFixed(2))),
            leftLowerArm: jp(Number(forePitchDeg.toFixed(2)), 0, 0),
            rightLowerArm: jp(Number(forePitchDeg.toFixed(2)), 0, 0),
          };
          puppetPose = mergeAdditivePuppetPose(puppetPose, inertiaPose);
        }
      }
    }
  } else {
    runtime.inertiaPrevPos[0] = runtime.pos[0];
    runtime.inertiaPrevPos[1] = runtime.pos[1];
    runtime.inertiaPrevPos[2] = runtime.pos[2];
    runtime.inertiaSamples = 1;
    runtime.inertiaFastVel = [0, 0, 0];
    runtime.inertiaSlowVel = [0, 0, 0];
    runtime.inertiaTail = [0, 0, 0];
  }

  // Layer continuous crouch depth (0..1) cleanly when standing or walking (not during seated/actions)
  const crouchDepth = clampNum(config.crouchDepth ?? 0, 0, 1);
  if (crouchDepth > 0.02 && !runtime.isSeated && !runtime.activeAction) {
    const cDrop = -0.26 * crouchDepth;
    const cPose: Partial<Record<StoryPuppetPartId, StoryPuppetJointPose>> = {
      hips: jp(0, 0, 0, 0, Number(cDrop.toFixed(3)), 0),
      torso: jp(Number((18 * crouchDepth).toFixed(1)), 0, 0),
      head: jp(Number((-12 * crouchDepth).toFixed(1)), 0, 0),
      leftLeg: jp(Number((-28 * crouchDepth).toFixed(1)), 0, 0),
      rightLeg: jp(Number((-28 * crouchDepth).toFixed(1)), 0, 0),
      leftLowerLeg: jp(Number((48 * crouchDepth).toFixed(1)), 0, 0),
      rightLowerLeg: jp(Number((48 * crouchDepth).toFixed(1)), 0, 0),
    };
    puppetPose = mergeAdditivePuppetPose(puppetPose, cPose);
  }

  // Overlay active upper-body gesture slot & custom gesture pose (point/shrug/laugh)
  if (runtime.upperGesture && !runtime.activeAction) {
    if (config.passMask === 'fullBody' && runtime.phase === 'idle') {
      outSlot = actionKindToClipSlot(runtime.upperGesture.action);
      outAnimTimeSec = runtime.upperGesture.elapsedSec;
    }
    const gPose = evaluateUpperGesturePose(
      runtime.upperGesture.action,
      runtime.upperGesture.elapsedSec,
      runtime.upperGesture.durationSec
    );
    if (gPose) {
      puppetPose = puppetPose ? { ...puppetPose, ...gPose } : gPose;
    }
  }

  // Layer active held-object secondary action (wind-up / throw / poke / swing / raise)
  if (runtime.secondaryAction && !runtime.activeAction) {
    const sPose = evaluateSecondaryActionPose(runtime.secondaryAction);
    puppetPose = puppetPose ? { ...puppetPose, ...sPose } : sPose;
  }

  // 4. Record performance sample into lightweight buffer when Recording
  if (isRecordingNow) {
    const recT = clampNum(playheadNorm, 0, 1);
    const secSinceLast =
      runtime.lastRecordTimeNorm < 0
        ? 999
        : Math.abs(recT - runtime.lastRecordTimeNorm) * Math.max(1, sceneDurationSec);
    if (secSinceLast >= 0.05) {
      runtime.lastRecordTimeNorm = recT;
      runtime.recordedSamples.push({
        timeNorm: Number(recT.toFixed(4)),
        position: [
          Number(runtime.pos[0].toFixed(3)),
          Number(runtime.pos[1].toFixed(3)),
          Number(runtime.pos[2].toFixed(3)),
        ],
        yawDeg: Number(((runtime.yawRad * 180) / Math.PI).toFixed(1)),
        phase: runtime.phase,
        speed: Number(Math.hypot(runtime.velXZ[0], runtime.velXZ[1]).toFixed(2)),
        isReversing,
        activeSlot: outSlot,
        actionKind: runtime.activeAction?.kind,
        targetName: runtime.activeAction?.targetName,
        puppetPose: puppetPose ? JSON.parse(JSON.stringify(puppetPose)) : undefined,
        faceHeadPose,
        upperGestureAction: runtime.upperGesture?.action,
      });
    }
  }

  // 5. Build crisp non-recorded HUD trigger prompt
  let hudPromptText = '';
  let hudPromptAccent = '#DEC37E';
  const secKeyLabel =
    config.secondaryActionKey === 'KeyF'
      ? 'F'
      : config.secondaryActionKey === 'KeyE'
      ? 'E'
      : 'ALT';
  if (runtime.secondaryAction) {
    hudPromptText =
      runtime.secondaryAction.phase === 'holding'
        ? `[Release ${secKeyLabel}] ${runtime.secondaryAction.label}`
        : runtime.secondaryAction.label;
    hudPromptAccent = '#DEC37E';
  } else if (runtime.isSeated) {
    hudPromptText = `[SPACE] Stand Up${runtime.seatedPropName ? ` · ${runtime.seatedPropName}` : ''}`;
    hudPromptAccent = '#CF8B57';
  } else if (runtime.nearestCandidate) {
    hudPromptText = `[SPACE] ${runtime.nearestCandidate.label}`;
    hudPromptAccent = runtime.nearestCandidate.accentHex;
  } else if (runtime.carriedItemId) {
    const heldItem = sceneItems?.find((it) => it.id === runtime.carriedItemId);
    const heldSec = heldItem?.propSetup?.secondaryAction;
    const heldHint = heldSec?.enabled
      ? heldSec.mode === 'holdRelease'
        ? `Hold ${secKeyLabel} to ${heldSec.holdLabel ?? heldSec.kind}`
        : `Tap ${secKeyLabel} to ${heldSec.label ?? heldSec.kind}`
      : `Tap ${secKeyLabel} to Poke`;
    hudPromptText = `Holding ${runtime.carriedItemName ?? 'Item'} · [${heldHint}]`;
    hudPromptAccent = '#6398B5';
  } else {
    const fb = config.fallbackSpaceAction;
    hudPromptText = `[SPACE] ${fb.charAt(0).toUpperCase() + fb.slice(1)}`;
    hudPromptAccent = '#5A8770';
  }

  return {
    position: [runtime.pos[0], runtime.pos[1], runtime.pos[2]],
    yawRad: runtime.yawRad,
    yawDeg: (runtime.yawRad * 180) / Math.PI,
    slot: outSlot,
    animTimeSec: outAnimTimeSec,
    speedScale: outSpeedScale,
    isLocomotion,
    isReversing,
    gaitOverride,
    puppetPose,
    faceHeadPose,
    armedTrigger: runtime.nearestCandidate,
    hudPromptText,
    hudPromptAccent,
  };
}

/**
 * Douglas-Peucker (RDP) curve simplification for recorded transform samples so a 10s take
 * compiles into ~12–20 crisp, editable timeline keyframes instead of 600 jittery frames!
 */
export function simplifyRecordedTransformSamples(
  samples: LiveDirectorRecordedSample[],
  posToleranceM = 0.08,
  yawToleranceDeg = 7.5
): LiveDirectorRecordedSample[] {
  if (samples.length <= 2) return [...samples];

  // Always preserve exact action/phase boundary frames so transitions stay razor-accurate
  const pinnedIndices = new Set<number>([0, samples.length - 1]);
  for (let i = 1; i < samples.length - 1; i++) {
    const prev = samples[i - 1];
    const cur = samples[i];
    if (
      cur.phase !== prev.phase ||
      cur.actionKind !== prev.actionKind ||
      cur.isReversing !== prev.isReversing ||
      Boolean(cur.puppetPose) !== Boolean(prev.puppetPose)
    ) {
      pinnedIndices.add(i);
    }
  }

  const keep = new Set<number>(pinnedIndices);
  const rdp = (startIdx: number, endIdx: number) => {
    if (endIdx <= startIdx + 1) return;
    const a = samples[startIdx];
    const b = samples[endIdx];
    const dt = Math.max(1e-5, b.timeNorm - a.timeNorm);

    let maxErr = 0;
    let splitIdx = -1;
    for (let i = startIdx + 1; i < endIdx; i++) {
      const s = samples[i];
      const u = (s.timeNorm - a.timeNorm) / dt;
      const ix = lerpNum(a.position[0], b.position[0], u);
      const iy = lerpNum(a.position[1], b.position[1], u);
      const iz = lerpNum(a.position[2], b.position[2], u);
      const posErr = Math.hypot(s.position[0] - ix, s.position[1] - iy, s.position[2] - iz);

      const dYaw = ((((b.yawDeg - a.yawDeg) + 540) % 360) - 180);
      const iYaw = a.yawDeg + dYaw * u;
      const yawErr = Math.abs((((s.yawDeg - iYaw) + 540) % 360) - 180);

      const normErr = Math.max(posErr / posToleranceM, yawErr / yawToleranceDeg);
      if (normErr > maxErr) {
        maxErr = normErr;
        splitIdx = i;
      }
    }
    if (maxErr > 1.0 && splitIdx > startIdx) {
      keep.add(splitIdx);
      rdp(startIdx, splitIdx);
      rdp(splitIdx, endIdx);
    }
  };

  const sortedPins = Array.from(pinnedIndices).sort((x, y) => x - y);
  for (let p = 0; p < sortedPins.length - 1; p++) {
    rdp(sortedPins[p], sortedPins[p + 1]);
  }

  return Array.from(keep)
    .sort((x, y) => x - y)
    .map((idx) => samples[idx]);
}

export interface LiveDirectorTakeCompileResult {
  passMask: LiveDirectorPassMask;
  /** Compiled clean keyframes (Pass 1 fullBody base track) */
  baseKeyframes?: StorySceneKeyframe[];
  /** Compiled seam-aligned motionChain clips (Pass 1 fullBody) */
  motionChainSteps?: StoryMotionChainStep[];
  /** Compiled overlay layer (Pass 2 armsOnly or Pass 3 headFace) */
  overlayLayer?: StoryAnimationLayer;
  summary: string;
}

/**
 * Compiles a recorded live performance buffer into clean, editable Story timeline keyframes,
 * seam-aligned motionChain clips, or isolated upper-body / head-gaze overlay layers.
 */
export function compileLiveDirectorTake(params: {
  samples: LiveDirectorRecordedSample[];
  passMask: LiveDirectorPassMask;
  config: LiveDirectorConfig;
  existingScale?: [number, number, number];
  existingRotXZ?: [number, number];
}): LiveDirectorTakeCompileResult {
  const {
    samples,
    passMask,
    config,
    existingScale = [1, 1, 1],
    existingRotXZ = [0, 0],
  } = params;

  if (samples.length === 0) {
    return { passMask, summary: 'No frames recorded.' };
  }

  const ordered = [...samples].sort((a, b) => a.timeNorm - b.timeNorm);

  // Pass 3: Isolated Head & Gaze layer
  if (passMask === 'headFace') {
    const thinned: LiveDirectorRecordedSample[] = [];
    for (let i = 0; i < ordered.length; i++) {
      if (i === 0 || i === ordered.length - 1 || i % 2 === 0) {
        thinned.push(ordered[i]);
      }
    }
    const keyframes: StorySceneKeyframe[] = thinned.map((s) => ({
      id: `kf_${uid()}`,
      time: clampNum(s.timeNorm, 0, 1),
      kind: 'face',
      position: [0, 0, 0],
      rotationDeg: [0, 0, 0],
      scale: [1, 1, 1],
      faceHeadPose: s.faceHeadPose,
    }));
    return {
      passMask,
      overlayLayer: {
        id: 'layer_live_director_head',
        name: 'Live Gaze & Head',
        isBase: false,
        visible: true,
        solo: false,
        weight: 1,
        blendMode: 'override',
        mask: 'headFace',
        fadeIn: 0.12,
        fadeOut: 0.12,
        keyframes,
      },
      summary: `Compiled ${keyframes.length} smooth Head & Gaze keyframes on isolated Head/Face layer.`,
    };
  }

  // Pass 2: Isolated Arms / Upper-Body gesture layer
  if (passMask === 'armsOnly') {
    const gestureKfs: StorySceneKeyframe[] = [];
    let lastAct: LiveDirectorContextActionKind | undefined;
    for (const s of ordered) {
      if (s.upperGestureAction !== lastAct) {
        lastAct = s.upperGestureAction;
        const armPose: Partial<Record<StoryPuppetPartId, StoryPuppetJointPose>> =
          s.upperGestureAction === 'wave'
            ? {
                rightArm: jp(-125, 0, -22),
                rightLowerArm: jp(-28, 0, 14),
              }
            : s.upperGestureAction === 'talk'
            ? {
                leftArm: jp(-32, 8, 14),
                rightArm: jp(-38, -10, -16),
                leftLowerArm: jp(-52, 0, 0),
                rightLowerArm: jp(-58, 0, 0),
              }
            : s.upperGestureAction === 'dance'
            ? {
                leftArm: jp(-95, 0, 28),
                rightArm: jp(-95, 0, -28),
              }
            : {
                leftArm: jp(0, 0, 0),
                rightArm: jp(0, 0, 0),
                leftLowerArm: jp(0, 0, 0),
                rightLowerArm: jp(0, 0, 0),
              };
        gestureKfs.push({
          id: `kf_${uid()}`,
          time: clampNum(s.timeNorm, 0, 1),
          kind: 'pose',
          curvePreset: 'smooth',
          position: [0, 0, 0],
          rotationDeg: [0, 0, 0],
          scale: [1, 1, 1],
          puppetPose: armPose,
        });
      }
    }
    return {
      passMask,
      overlayLayer: {
        id: 'layer_live_director_arms',
        name: 'Live Arm Gestures',
        isBase: false,
        visible: true,
        solo: false,
        weight: 1,
        blendMode: 'override',
        mask: 'armsOnly',
        fadeIn: 0.14,
        fadeOut: 0.16,
        keyframes: gestureKfs,
      },
      summary: `Compiled ${gestureKfs.length} Arm Gesture beats on isolated Arms layer.`,
    };
  }

  // Pass 1 (fullBody): Simplify transform track + build contiguous seam-aligned motionChain clips!
  const simplified = simplifyRecordedTransformSamples(ordered, 0.08, 7.5);
  const baseKeyframes: StorySceneKeyframe[] = simplified.map((s) => ({
    id: `kf_${uid()}`,
    time: clampNum(s.timeNorm, 0, 1),
    kind: s.puppetPose ? 'pose' : 'transform',
    curvePreset: 'smooth',
    position: [...s.position],
    rotationDeg: [existingRotXZ[0], s.yawDeg, existingRotXZ[1]],
    scale: [...existingScale],
    ...(s.puppetPose ? { puppetPose: s.puppetPose } : {}),
    ...(s.faceHeadPose ? { faceHeadPose: s.faceHeadPose } : {}),
  }));

  // Group contiguous motion segments into clean motionChain clips
  interface RawSeg {
    slot: CustomClipSlot;
    label: string;
    startNorm: number;
    endNorm: number;
    speed: number;
    isReversing: boolean;
    loop: boolean;
    holdPose: boolean;
  }
  const segs: RawSeg[] = [];
  const segLabelFor = (s: LiveDirectorRecordedSample): { slot: CustomClipSlot; label: string; loop: boolean; holdPose: boolean } => {
    if (s.phase === 'seated') return { slot: 'sit', label: s.targetName ? `Sit (${s.targetName})` : 'Seated', loop: true, holdPose: true };
    if (s.actionKind === 'stepOver') return { slot: 'walk', label: s.targetName ? `Step Over (${s.targetName})` : 'Step Over', loop: false, holdPose: false };
    if (s.actionKind === 'sit') return { slot: 'sit', label: s.targetName ? `Sit On (${s.targetName})` : 'Sit Down', loop: false, holdPose: true };
    if (s.actionKind === 'standUp') return { slot: 'idle', label: 'Stand Up', loop: false, holdPose: false };
    if (s.actionKind === 'pickup') return { slot: 'attack', label: s.targetName ? `Pick Up (${s.targetName})` : 'Pick Up', loop: false, holdPose: false };
    if (s.actionKind === 'climb') return { slot: 'jump', label: s.targetName ? `Climb (${s.targetName})` : 'Climb', loop: false, holdPose: false };
    if (s.actionKind) return { slot: s.activeSlot, label: s.actionKind.charAt(0).toUpperCase() + s.actionKind.slice(1), loop: false, holdPose: false };
    if (s.phase === 'reverse') return { slot: 'walk', label: 'Walk Back', loop: true, holdPose: false };
    if (s.phase === 'run') return { slot: 'run', label: 'Run', loop: true, holdPose: false };
    if (s.phase === 'walk' || s.phase === 'warpLeadIn') return { slot: 'walk', label: 'Walk', loop: true, holdPose: false };
    return { slot: 'idle', label: 'Idle', loop: true, holdPose: false };
  };

  const compiledStepSpeed = clampNum(config.stepSpeed ?? 1.0, 0.25, 2.5);
  for (const s of ordered) {
    const info = segLabelFor(s);
    const prev = segs[segs.length - 1];
    const sampleStepRate = s.isReversing
      ? 0.85 * compiledStepSpeed
      : clampNum((s.speed / Math.max(0.15, config.walkSpeed)) * compiledStepSpeed, 0.35, 2.5);
    if (prev && prev.slot === info.slot && prev.label === info.label && prev.isReversing === s.isReversing) {
      prev.endNorm = s.timeNorm;
      prev.speed = (prev.speed + sampleStepRate) * 0.5;
    } else {
      segs.push({
        slot: info.slot,
        label: info.label,
        startNorm: s.timeNorm,
        endNorm: s.timeNorm,
        speed: sampleStepRate,
        isReversing: s.isReversing,
        loop: info.loop,
        holdPose: info.holdPose,
      });
    }
  }

  const motionChainSteps: StoryMotionChainStep[] = segs
    .filter((sg, idx) => sg.endNorm - sg.startNorm >= 0.008 || idx === segs.length - 1)
    .map((sg) => ({
      id: `step_${uid()}`,
      presetId: `mot_${sg.slot}`,
      label: sg.label,
      slot: sg.slot,
      startTime: Number(clampNum(sg.startNorm, 0, 0.99).toFixed(4)),
      durationNorm: Number(Math.max(0.015, sg.endNorm - sg.startNorm).toFixed(4)),
      speed: Number(clampNum(sg.speed, 0.5, 2.2).toFixed(2)),
      mirror: false,
      reverse: sg.isReversing || undefined,
      loop: sg.loop,
      holdPose: sg.holdPose,
      blendIn: 0.22,
      blendOut: 0.22,
      ...(sg.slot === 'walk' || sg.slot === 'run'
        ? { walkGait: { ...config.walkGait } }
        : {}),
    }));

  return {
    passMask,
    baseKeyframes,
    motionChainSteps,
    summary: `Compiled ${baseKeyframes.length} smooth path keyframes & ${motionChainSteps.length} motion clips.`,
  };
}

/**
 * Extracts a character's end-of-scene state so "Continue Cast into Next Scene" starts the
 * next shot at the exact final position, facing, posture, and gait with zero manual re-blocking.
 */
export function extractCharacterEndStateForNextScene(item: StorySceneItem): {
  position: [number, number, number];
  rotationDeg: [number, number, number];
  motionSlot: CustomClipSlot;
  puppetPose?: Partial<Record<StoryPuppetPartId, StoryPuppetJointPose>>;
  faceHeadPose?: StoryFaceHeadPose;
  walkGait?: StoryWalkGaitSettings;
} {
  const kfs = [...(item.keyframes ?? [])].sort((a, b) => a.time - b.time);
  const lastKf = kfs[kfs.length - 1];
  const chain = item.motionChain ?? [];
  const lastStep = chain[chain.length - 1];
  return {
    position: lastKf ? [...lastKf.position] : [...item.position],
    rotationDeg: lastKf ? [...lastKf.rotationDeg] : [...item.rotationDeg],
    motionSlot: lastStep?.slot ?? 'idle',
    puppetPose: lastKf?.puppetPose ?? item.puppetPose,
    faceHeadPose: lastKf?.faceHeadPose ?? item.faceHeadPose,
    walkGait: lastStep?.walkGait,
  };
}
