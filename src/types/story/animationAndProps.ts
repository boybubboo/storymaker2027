import type { CustomClipSlot } from '../maker';
import type { FaceParams } from '../../three/animation/voiceDirector';
import type { StoryFaceHeadPose } from './speechAndFace';
import type { StorySceneKeyframe } from './lookAndRender';

export type StoryTransformTool = 'select' | 'move' | 'rotate' | 'scale';

export type StoryViewAngle = 'F' | 'B' | 'T' | 'L' | 'R' | 'H';

export type StoryOrthoViewLockMode = 'off' | 'front' | 'left' | 'right' | 'top';

export type StoryLeftTab = 'scene' | 'assets' | 'animate' | 'layers' | 'look' | 'storyboard';

export type StoryFps = 24 | 30 | 60;

export interface StoryViewportStats {
  totalTriangles: number;
  selectedTriangles: number;
  vramMb: number;
  cpuPct: number;
  jsPct?: number;
  submitPct?: number;
  frameMs?: number;
}

export type StoryCurveInterpolation = 'linear' | 'smooth' | 'snappy' | 'stepped';

export interface StoryKeyframeChannelCurve {
  interp?: StoryCurveInterpolation;
  /** Normalized delta [dt <= 0, dv] for incoming Bezier tangent handle */
  inHandle?: [number, number];
  /** Normalized delta [dt >= 0, dv] for outgoing Bezier tangent handle */
  outHandle?: [number, number];
}

export type StoryAnimLayerBlendMode = 'override' | 'additive';

export type StoryAnimLayerMask =
  | 'fullBody'
  | 'upperBody'
  | 'headFace'
  | 'armsOnly'
  | 'legsOnly';

export interface StoryAnimationLayer {
  id: string;
  name: string;
  isBase?: boolean;
  visible: boolean;
  solo?: boolean;
  weight: number; // 0..1
  blendMode: StoryAnimLayerBlendMode;
  mask: StoryAnimLayerMask;
  fadeIn: number; // seconds
  fadeOut: number; // seconds
  keyframes: StorySceneKeyframe[];
  puppetPose?: Partial<Record<StoryPuppetPartId, StoryPuppetJointPose>>;
  handPoses?: { left?: StoryHandPose; right?: StoryHandPose };
  expressionId?: string;
  visemeId?: string;
  faceParams?: Partial<FaceParams>;
  faceHeadPose?: StoryFaceHeadPose;
}

export type StoryAttachJoint =
  | 'root'
  | 'head'
  | 'neck'
  | 'torso'
  | 'back'
  | 'hips'
  | 'leftShoulder'
  | 'rightShoulder'
  | 'leftHand'
  | 'rightHand'
  | 'leftArm'
  | 'rightArm'
  | 'leftLeg'
  | 'rightLeg'
  | 'leftFoot'
  | 'rightFoot';

export interface StoryAttachmentKeyframe {
  id: string;
  /** Normalized 0..1 of scene duration */
  time: number;
  /** Character item ID to attach to, or null to detach into world space */
  parentItemId: string | null;
  attachJoint?: StoryAttachJoint;
  /** Bone-local placement offset when attached */
  localPosition?: [number, number, number];
  /** Bone-local rotation in degrees when attached */
  localRotationDeg?: [number, number, number];
  /** Scale at this keyframe */
  scale?: [number, number, number];
}

export type StoryPuppetPartId =
  | 'head'
  | 'neck'
  | 'chest'
  | 'torso'
  | 'hips'
  | 'leftShoulder'
  | 'rightShoulder'
  | 'leftArm'
  | 'rightArm'
  | 'leftLowerArm'
  | 'rightLowerArm'
  | 'leftHand'
  | 'rightHand'
  | 'leftLeg'
  | 'rightLeg'
  | 'leftLowerLeg'
  | 'rightLowerLeg'
  | 'leftFoot'
  | 'rightFoot';

export type StoryHandGesturePresetId =
  | 'open'
  | 'together'
  | 'relaxed'
  | 'grip'
  | 'fist'
  | 'thumbsUp'
  | 'point';

export interface StoryHandPose {
  preset?: StoryHandGesturePresetId;
  /** Wrist bend forward (+ = palmward flexion) or backward (- = dorsal extension) in degrees (-90..90) */
  wristBendDeg?: number;
  /** Wrist axial rotation / twist in degrees (-120..120) */
  wristRotateDeg?: number;
  /** Wrist side tilt / wave (radial <-> ulnar) in degrees (-60..60) */
  wristTiltDeg?: number;
  fingerBend: number; // -0.5 (extended/open)..1 (curled/closed)
  thumbBend: number; // -0.5 (extended/open)..1 (curled/closed)
  indexBend: number; // -0.5 (extended/open)..1 (curled/closed)
  middleBend: number; // -0.5 (extended/open)..1 (curled/closed)
  ringBend: number; // -0.5 (extended/open)..1 (curled/closed)
  pinkyBend: number; // -0.5 (extended/open)..1 (curled/closed)
  splay?: number; // -0.5 (fingers pressed together) .. 0 (neutral) .. 0.5 (wide spread)
}

export interface StoryPuppetJointPose {
  rxDeg: number;
  ryDeg: number;
  rzDeg: number;
  offsetX: number;
  offsetY: number;
  offsetZ: number;
}

export type StoryMotionStretchMode = 'speed' | 'loop' | 'size';

export type StoryWalkGaitPresetId =
  | 'casual'
  | 'happy'
  | 'optimistic'
  | 'sad'
  | 'proud'
  | 'strut'
  | 'drunk'
  | 'sneaky'
  | 'silly'
  | 'angry'
  | 'scared'
  | 'babySteps'
  | 'slow'
  | 'march'
  | 'runNormal'
  | 'jog'
  | 'sprint'
  | 'scaredRun'
  | 'angryRun'
  | 'skipping'
  | 'sillyRun'
  | 'happyRun'
  | 'sneakyRun'
  | 'drunkRun';

export interface StoryWalkGaitSettings {
  styleId?: StoryWalkGaitPresetId;
  /** Stride length multiplier (0.35..1.65; automatically synced with ground travel so feet don't float) */
  stepLength: number;
  /** Vertical hop/bob amplitude (0..2.0) */
  bob: number;
  /** Side-to-side hip sway (0..2.0) */
  sway: number;
  /** Independent side-to-side upper-body (spine/chest/shoulder) sway (0..2.5; defaults to sway) */
  upperBodySway?: number;
  /** Spine lean posture (-1 proud/upright chest out .. +1 slumped/hunched forward) */
  posture: number;
  /** Clavicle & chest roll (-1 slumped forward .. +1 shoulders pulled back optimistically) */
  shouldersBack: number;
  /** Arm swing multiplier (0..1.85) */
  armSwing: number;
  /** Knee bend & foot lift (0.4..1.7) */
  kneeLift: number;
  /** Foot track spread offset in degrees (-16 narrower .. +16 wider) */
  feetSpreadDeg: number;
  /** Head mood pitch (-1 chin down/sad .. +1 chin up/optimistic) */
  headTilt: number;
  /** Off-balance sideways stagger & uneven lurch (0..1.5, ideal for drunk/stumble/silly) */
  wobble?: number;
  /** Arm outward lift / guard height (-1 tucked tight .. +1 raised/flailing) */
  armHeight?: number;
  /** Upper-body hip & chest counter-twist multiplier (0..2.0) */
  torsoTwist?: number;
  /** Side-to-side playful/wobbly head tilt amount (0..2.0) */
  headSway?: number;
}

export type StoryJointGroupId =
  | 'hips'
  | 'spine'
  | 'chest'
  | 'neck'
  | 'head'
  | 'leftShoulder'
  | 'leftArm'
  | 'leftHand'
  | 'rightShoulder'
  | 'rightArm'
  | 'rightHand'
  | 'leftLeg'
  | 'rightLeg';

export interface StoryMotionClipControls {
  /** Per-joint blend weights (0 = locked out, 1 = full clip influence). Omitted keys follow the clip mask. */
  jointWeights?: Partial<Record<StoryJointGroupId, number>>;
  /** Lock hip horizontal travel (X/Z) so lunging clips stay planted in place. */
  lockRootXZ?: boolean;
  /** Lock hip vertical bob/height (Y) to rest height. */
  lockRootY?: boolean;
  /** 0..1 multiplier on hip bone rotation (0 = steady pelvis, 1 = full clip twist/sway). */
  hipRotationWeight?: number;
  /** 0..2 intensity multiplier on pose deviations from rest pose (1.0 = normal, 1.5 = exaggerated). */
  intensity?: number;
  /** Additive forward/back torso lean offset in degrees (-30..35). */
  torsoLeanOffsetDeg?: number;
  /** Additive shoulder/arm spread offset in degrees (-25..35). */
  shoulderSpreadOffsetDeg?: number;
  /** Allow Story Head Look-At to override the clip's neck/head (default true). */
  allowHeadLookAt?: boolean;
  /** Allow Story speech visemes/expressions/blinks to layer over the clip's face (default true). */
  allowFaceOverrides?: boolean;
  /** Allow manual/keyframed hand grip poses to override the clip's fingers (default true). */
  allowHandGripOverrides?: boolean;
  /** Per-clip hand grip & individual finger overrides (extended -0.5 .. curled 1.0). */
  handPoses?: { left?: StoryHandPose; right?: StoryHandPose };
}

export interface StoryMotionChainStep {
  id: string;
  /** Optional StoryWorldLocation.id this motion step belongs to (undefined = primary world) */
  worldId?: string;
  presetId: string;
  label: string;
  slot: CustomClipSlot;
  speed: number;
  blendIn: number;
  blendOut: number;
  mirror: boolean;
  /** Play clip and auto-travel backward (e.g. backward walk cycle) */
  reverse?: boolean;
  loop: boolean;
  /** Normalized timeline start (0..1) and span (0.04..1) */
  startTime?: number;
  durationNorm?: number;
  /** Full uncropped duration of one motion cycle in seconds at 1.0x speed */
  sourceDurationSec?: number;
  /** Start trim offset in seconds into the underlying clip (used by Size mode & Split) */
  trimStartSec?: number;
  /** Freezes final frame pose across the clip span */
  holdPose?: boolean;
  /** Which body region this motion clip drives ('fullBody' default, or 'upperBody'/'armsOnly'/'headFace'/'legsOnly' to layer over another clip) */
  bodyMask?: StoryAnimLayerMask;
  /** Automatically advance character forward in sync with stride length & pace on walk/run clips (default true for walk/run) */
  autoTravel?: boolean;
  /** Expressive walk/run gait customization (bob, sway, posture, shoulders back, step length, mood tilt) */
  walkGait?: StoryWalkGaitSettings;
  /** Optional scene-ready action settings (step-over height, throw distance, sitting spot, turn style, pick-up height) */
  actionSettings?: StoryPropActionSettings;
  /** Fine-grained per-joint isolation, root-motion/hip locks, exaggeration, offsets, and live override controls */
  mixControl?: StoryMotionClipControls;
  /** When true, automatically matches this clip's entry facing direction (yaw) and transitions hips height smoothly from the previous clip's end pose. */
  alignToPrev?: boolean;
  /** Per-clip puppet joint pose overrides (e.g. hands on lap, tilted head, torso recline) */
  puppetPose?: Partial<Record<StoryPuppetPartId, StoryPuppetJointPose>>;
  /** Per-clip hand grip and finger curls */
  handPoses?: { left?: StoryHandPose; right?: StoryHandPose };
}

export type StoryPropSetupRole = 'seat' | 'obstacle' | 'handheld' | 'surface' | 'interactive';
export type StoryPropPickupHeight = 'floor' | 'waist' | 'table' | 'overhead';
export type StoryPropHandShape = 'cup' | 'fist' | 'pinch' | 'palm';
export type StorySeatSpotPreset = 'left' | 'center' | 'right';
export type StoryPinTurnStyle = 'smooth' | 'tight' | 'pivot';

export interface StoryPropGripPreset {
  joint: 'rightHand' | 'leftHand';
  localPosition: [number, number, number];
  localRotationDeg: [number, number, number];
  handShape: StoryPropHandShape;
}

export type StoryObjectInteractionCapability =
  // Feet / Legs
  | 'stepOver'
  | 'stepOn'
  | 'jumpOverStationary'
  | 'jumpOverRunning'
  | 'kick'
  | 'stairs'
  // Hands / Climbing
  | 'vaultOver'
  | 'climbOnto'
  | 'climbVertical'
  | 'ladder'
  | 'rope'
  | 'pushOpen'
  // Carry / Throw / Rest
  | 'pickup'
  | 'throwable'
  | 'sit';

export type StoryPropApproachFacing = 'any' | 'front' | 'back' | 'side';
export type StoryPropSecondaryActionMode = 'singlePress' | 'holdRelease';
export type StoryPropSecondaryActionKind = 'throw' | 'poke' | 'swing' | 'raise' | 'custom';
export type StoryPropSecondaryActionKey = 'Alt' | 'KeyF' | 'KeyE';

export interface StoryPropSecondaryAction {
  enabled: boolean;
  mode: StoryPropSecondaryActionMode;
  kind: StoryPropSecondaryActionKind;
  key?: StoryPropSecondaryActionKey;
  label?: string;
  holdLabel?: string;
  releaseLabel?: string;
}

export interface StoryPropClimbPathPoint {
  id: string;
  /** Local-space point relative to the prop center (meters) */
  localPos: [number, number, number];
  /** Optional outward surface normal for hand/foot placement */
  normal?: [number, number, number];
  side?: 'left' | 'right' | 'both';
}

export interface StoryPropSetup {
  role?: StoryPropSetupRole;
  /** Assigned Action Chain interaction capability (Feet / Hands / Carry & Throw) */
  capability?: StoryObjectInteractionCapability;
  /** Whether the assigned capability is currently live/active for Action Chains (default true) */
  capabilityActive?: boolean;
  /** Optional custom proximity radius (meters) overriding director default for primary Space action */
  primaryTriggerRadius?: number;
  /** Optional approach facing hint for primary Space interaction */
  approachFacing?: StoryPropApproachFacing;
  /** Local X/Y/Z offset from prop top/center where the character's hips land */
  seatOffset?: [number, number, number];
  /** Default sitting spot preset across wide seats (bench/log) */
  seatSpotPreset?: StorySeatSpotPreset;
  /** Local front facing offset in degrees for sitting */
  seatYawOffsetDeg?: number;
  /** Extra vertical clearance (meters) above this prop when stepping/hopping over */
  stepOverClearance?: number;
  /** Target throw distance (meters) when tossed or thrown */
  throwDistance?: number;
  /** Pick-up height hint so the right reach/clip is chosen automatically */
  pickupHeight?: StoryPropPickupHeight;
  /** Saved grip placement and hand shape for handheld props */
  gripPreset?: StoryPropGripPreset;
  /** Secondary action triggered (e.g. Alt key) while the character carries this object */
  secondaryAction?: StoryPropSecondaryAction;
  /** Ordered spline contact points along curved trunks, cliffs, or rocks for climb hand/foot IK */
  climbPathPoints?: StoryPropClimbPathPoint[];
  savedAt?: string;
}

export interface StoryStepOverObstacleBounds {
  centerXZ: [number, number];
  topY: number;
  halfDepth: number;
}

export interface StoryPropActionSettings {
  stepOverHeight?: number;
  stepOverObstacle?: StoryStepOverObstacleBounds;
  /** Exact planned lead foot calculated from the approach walk's integer step count */
  stepOverLeadSide?: 'left' | 'right';
  throwDistance?: number;
  seatSpotPreset?: StorySeatSpotPreset;
  pickupHeight?: StoryPropPickupHeight;
  /** Hand performing a Pick Up action for live 2-bone reach IK */
  pickupHand?: 'left' | 'right';
  /** Exact world-space grasp point on the target prop so the reaching palm physically touches it */
  pickupTargetWorldPos?: [number, number, number];
  /** Full normalized timeline span [start, end] of the combined Reach + Pick Up & Stand motion */
  pickupSpanStartNorm?: number;
  pickupSpanEndNorm?: number;
  /** Normalized progress within the Pick Up span where fingers close on the prop (default 0.48) */
  pickupGrabU?: number;
  turnStyle?: StoryPinTurnStyle;
  turnStepHeight?: number;
  turnStepSpeed?: number;
  turnDeltaDeg?: number;
}

export interface StoryLivingLifeSettings {
  enabled: boolean;
  autoBlink: boolean;
  eyeSaccades: boolean;
  breathing: boolean;
  dialogueHeadMotion: boolean;
  lookAtTargetId?: string | null;
  /** When true, head, neck, and upper torso twist naturally toward lookAtTargetId; when false, eyes only. */
  headFollow?: boolean;
  /** 0..1 amount of upper-torso shoulder twist when looking sideways or behind the shoulder. */
  headFollowTorso?: number;
}

export function createDefaultLivingLife(): StoryLivingLifeSettings {
  return {
    enabled: true,
    autoBlink: true,
    eyeSaccades: true,
    breathing: true,
    dialogueHeadMotion: true,
    lookAtTargetId: null,
    headFollow: true,
    headFollowTorso: 0.75,
  };
}
