import type { CustomClipSlot, EntityKind, MotionActorTarget } from '../maker';
import type { FaceParams, MouthShape } from '../../three/animation/voiceDirector';
import type { SculptAssetData } from '../sculpt';
import type { StoryFxCategoryId } from '../../data/storyFxCatalog';
import type {
  StoryFaceHeadPose,
  StoryFaceTeethConfig,
  StoryLipSyncProfile,
  StoryPbrChannelGrade,
  StoryPbrChannelId,
  StorySssPaintSettings,
  StorySurfaceMicroPaintSettings,
  StorySpeechTrackClip,
  StoryVoiceTake,
} from './speechAndFace';
import type {
  StoryAnimationLayer,
  StoryAttachJoint,
  StoryAttachmentKeyframe,
  StoryHandPose,
  StoryLivingLifeSettings,
  StoryMotionChainStep,
  StoryPropSetup,
  StoryPuppetJointPose,
  StoryPuppetPartId,
  StoryWalkGaitSettings,
} from './animationAndProps';
import type {
  StoryCollisionTriggerRule,
  StoryFxLayer,
  StoryFxTiming,
  StoryMaterialFinish,
  StoryPropPhysicsSettings,
  StorySceneKeyframe,
  StorySecondaryMotionSettings,
} from './lookAndRender';

export type StoryLimbPinId = 'leftFoot' | 'rightFoot' | 'leftHand' | 'rightHand';

export interface StoryLimbPinState {
  pinned: boolean;
  /** World-space XYZ position captured when the limb was pinned */
  worldPos?: [number, number, number];
  /** Optional knee/elbow pole aim twist in degrees (-90..90) */
  poleTwistDeg?: number;
}

export type StoryPoseIntentId = 'neutral' | 'walk' | 'action' | 'seated' | 'social';

export type StoryRagdollMode = 'off' | 'settle' | 'ragdoll';

export type StoryBodyMapZoneId =
  | 'headFace'
  | 'torsoFront'
  | 'torsoBack'
  | 'armsHands'
  | 'legsFeet';

export type StoryBodyMapConnectSourceId =
  | 'rightPalm'
  | 'leftPalm'
  | 'bothPalms'
  | 'rightBackOfHand'
  | 'leftBackOfHand'
  | 'rightFingertips'
  | 'leftFingertips'
  | 'rightFootSole'
  | 'leftFootSole'
  | 'rightToeTip'
  | 'leftToeTip';

export type StoryContactAnchorId =
  // Head & Face (19)
  | 'crown'
  | 'backOfHead'
  | 'forehead'
  | 'leftTemple'
  | 'rightTemple'
  | 'leftEar'
  | 'rightEar'
  | 'leftEye'
  | 'rightEye'
  | 'noseBridge'
  | 'nose'
  | 'leftNostril'
  | 'rightNostril'
  | 'leftCheek'
  | 'rightCheek'
  | 'mouth'
  | 'chin'
  | 'frontNeck'
  | 'backNeck'
  // Front Torso & Sides (10)
  | 'leftShoulder'
  | 'rightShoulder'
  | 'leftUnderarm'
  | 'rightUnderarm'
  | 'chest'
  | 'leftChest'
  | 'rightChest'
  | 'belly'
  | 'leftHip'
  | 'rightHip'
  // Back & Seat (7)
  | 'leftShoulderBlade'
  | 'rightShoulderBlade'
  | 'back'
  | 'lowerBack'
  | 'butt'
  | 'leftButtock'
  | 'rightButtock'
  // Arms & Hands (12)
  | 'leftElbow'
  | 'rightElbow'
  | 'leftForearm'
  | 'rightForearm'
  | 'leftWrist'
  | 'rightWrist'
  | 'leftPalm'
  | 'rightPalm'
  | 'leftBackOfHand'
  | 'rightBackOfHand'
  | 'leftFingertips'
  | 'rightFingertips'
  // Legs & Feet (18)
  | 'leftOuterThigh'
  | 'rightOuterThigh'
  | 'leftInnerThigh'
  | 'rightInnerThigh'
  | 'leftKnee'
  | 'rightKnee'
  | 'leftShin'
  | 'rightShin'
  | 'leftAnkle'
  | 'rightAnkle'
  | 'leftFootTop'
  | 'rightFootTop'
  | 'leftHeel'
  | 'rightHeel'
  | 'leftFootSole'
  | 'rightFootSole'
  | 'leftToeTip'
  | 'rightToeTip'
  // Scene Props
  | 'propSurface';

export type StoryPostureStage = 'stand' | 'squat' | 'sit' | 'lie' | 'roll';

export interface StoryCustomSmartSnapJoin {
  /** Target contact anchor ID (e.g. 'chin', 'rightCheek', 'chest') */
  anchorId: StoryContactAnchorId;
  /** Extremity limb ID (e.g. 'rightHand', 'leftHand', 'rightFoot', 'leftFoot') */
  limbId: StoryLimbPinId;
  /**
   * Offset from the anchor's default resolved world position to the user's manually posed
   * palm/foot position, stored in character basis [right(+X), up(+Y), forward(+Z)] and
   * normalized by character scale so it tracks movement, rotation, and scale cleanly.
   */
  offsetCharLocal: [number, number, number];
  /**
   * Offset from the anchor's default resolved world position to the exact wrist/ankle joint
   * (so IK solves directly to the wrist pivot instead of stretching across a bent hand).
   */
  wristOffsetCharLocal?: [number, number, number];
  /**
   * Unit elbow/knee bend pole direction in the limb's ancestor frame, captured from the
   * user's manual pose (upper -> lower -> wrist/ankle) so both Auto Join and Hover Snap
   * reproduce the exact limb arc.
   */
  poleAncestorLocal: [number, number, number];
  /** Exact manual wrist/ankle rotation saved with the join */
  wristPose: { rxDeg: number; ryDeg: number; rzDeg: number };
  /**
   * Full captured limb chain rotations (shoulder/clavicle, upper arm/leg, lower arm/leg,
   * and hand/foot) so Join, Hover Snap, and Mirror reproduce humeral & forearm axial twist,
   * shoulder lift, and palm cup 1:1 without 2-bone IK holonomy flip.
   */
  savedLimbJoints?: {
    shoulder?: { rxDeg: number; ryDeg: number; rzDeg: number };
    upper: { rxDeg: number; ryDeg: number; rzDeg: number };
    lower: { rxDeg: number; ryDeg: number; rzDeg: number };
    end: { rxDeg: number; ryDeg: number; rzDeg: number };
  };
  /**
   * Captured Hand Poser state (anatomical wristBendDeg / wristRotateDeg / wristTiltDeg plus
   * finger curls & splay) for hand joins so Join, Mirror, and Hover Snap reproduce the exact
   * cupped/rotated hand pose 1:1.
   */
  savedHandPose?: StoryHandPose;
  /** Optional save timestamp */
  savedAt?: number;
}

export interface StorySmartSnapSettings {
  /** Live Poser / Smart Snap active inside Puppet mode */
  enabled: boolean;
  /** Isolated target anchor, 'auto' for nearest compatible anchor, or null for free drag */
  targetAnchor: StoryContactAnchorId | 'auto' | null;
  /** 0..1 magnetic pull & surface-normal wrist/ankle auto-orientation strength */
  strength: number;
  /** Scoped counterbalance on torso/opposite shoulder & standing leg stability while Live Poser drags */
  autoCounterbalance: boolean;
  /** Single-drag posture continuum (Stand -> Squat -> Sit -> Lie Down -> Shoulder Roll) */
  postureFlow?: boolean;
  /** Show a subtle resting guide ring on the isolated target anchor */
  showTargetGuide?: boolean;
  /** User-saved manual contact joins keyed by `${anchorId}:${limbId}` */
  customJoins?: Record<string, StoryCustomSmartSnapJoin>;
  /**
   * Per-character magnetic pin position offsets relative to each anchor's default location,
   * stored in character basis [right(+X), up(+Y), forward(+Z)] normalized by character scale.
   */
  anchorOffsets?: Partial<Record<StoryContactAnchorId, [number, number, number]>>;
}

export interface StoryPoseAssistSettings {
  /** Per-extremity world-space IK anchors (feet and hands) */
  pins?: Partial<Record<StoryLimbPinId, StoryLimbPinState>>;
  /** Lightweight pose prior / intent bias blended into Full-Body IK */
  intent?: StoryPoseIntentId;
  /** Automatic collarbone lift when raising hands above shoulder height */
  autoClavicle?: boolean;
  /** Show subtle floor Center-of-Mass balance dot while posing */
  showBalanceDot?: boolean;
  /** Gaze / Look-At magnet target ('camera' or another scene item id, or null/'' for off) */
  gazeTargetId?: string | null;
  /** 0..1 gentle human asymmetry / relaxation polish */
  naturalize?: number;
  /** Physics assist mode: off, springy follow-through settle, or active drop ragdoll */
  physicsMode?: StoryRagdollMode;
  /** Show faint 3D ghost onion-skin of previous/next keyframe pose */
  onionSkin?: boolean;
  /** Show subtle 3D motion arc trail for the selected limb across keyframes */
  motionArc?: boolean;
  /** Optional per-limb knee/elbow pole aim twist in degrees (-90..90) */
  poleTwistDeg?: Partial<Record<StoryLimbPinId, number>>;
  /** Live Poser / Smart Snap semantic contact magnets inside Puppet mode */
  smartSnap?: StorySmartSnapSettings;
}

export interface StoryBodyCollisionSettings {
  /** Master enable for live character body collision */
  enabled: boolean;
  /** Prevent hands, wrists & forearms from clipping into belly, chest, head & thighs */
  selfCollision: boolean;
  /** Allow hips/seat, hands & feet to rest solidly on collision-enabled props (logs, benches, tables) */
  propCollision: boolean;
  /** Preview translucent 3D body collision capsules in the viewport while fitting */
  showColliders?: boolean;
  /** Overall surface clearance padding in meters (-0.06..0.18, default 0.02) */
  clearance: number;
  /** Per-zone capsule thickness multipliers (0.5..2.0, default 1.0) */
  bellyScale: number;
  chestScale: number;
  hipsScale: number;
  headScale: number;
  thighScale: number;
  /** Forward/back belly fit offset in meters (-0.15..0.22) */
  bellyForwardOffset: number;
  /** Vertical seat/bottom contact offset in meters (-0.20..0.20) for sitting flush on logs & benches */
  seatHeightOffset: number;
}

export type StoryPropColliderShape = 'box' | 'cylinder' | 'sphere';

export interface StoryPropColliderSettings {
  /** Recognize this prop as a solid surface for characters (sitting, resting hands, stepping) */
  enabled: boolean;
  /** Primitive collision shell shape */
  shape: StoryPropColliderShape;
  /** Show translucent 3D collider wireframe in viewport while adjusting fit */
  showCollider?: boolean;
  /** Size multipliers relative to the prop's auto-measured bounds (0.2..2.5) */
  sizeScale: [number, number, number];
  /** Local-space center offset in meters (-2..2) */
  offset: [number, number, number];
  /** Cylinder orientation axis ('x' | 'y' | 'z') */
  axis?: 'x' | 'y' | 'z';
  /** Allow a character's hips/seat to sit solidly on top of this prop */
  allowSitSurface?: boolean;
}

export type StoryFaunaCategoryId = 'insects' | 'birds' | 'water' | 'land';

export type StoryFaunaBehaviorId =
  | 'crawl'
  | 'scurry'
  | 'trail'
  | 'hover'
  | 'forage'
  | 'patrol'
  | 'dart'
  | 'flutter'
  | 'land'
  | 'skim'
  | 'glow'
  | 'rest'
  | 'perch'
  | 'flock'
  | 'soar'
  | 'scatter'
  | 'climb'
  | 'school'
  | 'swim'
  | 'hop'
  | 'startle'
  | 'graze'
  | 'freeze'
  | 'bound'
  | 'wander'
  | 'curl'
  | 'sleep'
  | 'prowl'
  | 'pounce'
  | 'bask'
  | 'slither'
  | 'glide'
  | 'trot';

export interface StoryFaunaConfig {
  speciesId: string;
  category: StoryFaunaCategoryId;
  behavior: StoryFaunaBehaviorId;
  count: number;
  size: number;
  sizeVariation: number;
  speed: number;
  wanderRadius: number;
  altitude: number;
  activity: number;
  shyness: number;
  pauseFrequency: number;
  /** Increment to trigger a one-shot scatter / startle cue from the right panel */
  cueNonce?: number;
  /** Optional subtle color tint override */
  tintHex?: string;
}

export type StorySceneItemKind = 'character' | 'object' | 'audio' | 'fx' | 'fauna';

export interface StorySceneItem {
  id: string;
  kind: StorySceneItemKind;
  name: string;
  subtitle?: string;
  /** For props/audio/fx/fauna: which StoryWorldLocation.id owns this item (undefined = primary world). Characters appear across all worlds. */
  worldId?: string;
  /** For characters shared across multiple worlds: saved transform per StoryWorldLocation.id */
  perWorldPose?: Record<
    string,
    {
      position: [number, number, number];
      rotationDeg: [number, number, number];
      scale: [number, number, number];
    }
  >;
  /** For woodland fauna groups/creatures */
  fauna?: StoryFaunaConfig;
  /** For characters instantiated via universalMotionAdapter */
  actorTarget?: MotionActorTarget;
  /** For custom GLB / custom asset models */
  customAssetId?: string;
  /** For built-in procedural world/object entities */
  entityKind?: EntityKind;
  styleTint?: string;
  /** Surface material overrides */
  roughness?: number;
  textureStyle?: StoryMaterialFinish;
  /** Object opacity 0..1 (1 = fully opaque) */
  opacity?: number;
  pbrChannelGrades?: Partial<Record<StoryPbrChannelId, StoryPbrChannelGrade>>;
  pbrMaterialGrades?: Record<string, Partial<Record<StoryPbrChannelId, StoryPbrChannelGrade>>>;
  /** Painted backlit subsurface translucency (e.g. ears, snout, fingers) stored sparsely per mesh vertex. */
  sssPaint?: StorySssPaintSettings;
  /** Non-destructive UV-painted matte roughness & high-frequency micro-fur normal detail layered over existing maps. */
  surfaceMicroPaint?: StorySurfaceMicroPaintSettings;
  /** Parenting / Attach To (default / fallback when no timeline attachmentKeys exist) */
  parentItemId?: string | null;
  attachJoint?: StoryAttachJoint;
  /** Timeline-keyframed Attach & Detach events (e.g., pick up, carry, throw) */
  attachmentKeys?: StoryAttachmentKeyframe[];
  /** For audio clips from the Sound library */
  audioClipId?: string;
  clipTrimStart?: number; // 0..0.9
  clipTrimEnd?: number; // 0.1..1
  position: [number, number, number];
  rotationDeg: [number, number, number];
  scale: [number, number, number];
  visible: boolean;
  locked?: boolean;
  animSlot: CustomClipSlot;
  animSpeed: number;
  animMirror?: boolean;
  /** Motion chaining queue */
  motionChain?: StoryMotionChainStep[];
  motionChainLoop?: boolean;
  /** Per-character Live Motion Director defaults (movement speed, step speed, steering, walk feel) */
  liveDirectorDefaults?: StoryLiveDirectorDefaults;
  /** Facial expression, speech & viseme state */
  expressionId?: string;
  visemeId?: string;
  /** Persistent resting/default facial adjustments (e.g. default upper/lower eyelid height) preserved across Neutral & expressions */
  defaultFaceParams?: Partial<FaceParams>;
  faceParams?: Partial<FaceParams>;
  faceHeadPose?: StoryFaceHeadPose;
  faceTeethConfig?: StoryFaceTeethConfig;
  dialogueText?: string;
  speechAudioClipId?: string;
  dialogueStartNorm?: number;
  dialogueDurationNorm?: number;
  /** Saved recorded, uploaded, and TTS voice takes & transcriptions for this character */
  voiceTakes?: StoryVoiceTake[];
  /** Multi-clip speech & phoneme/viseme tracks placed on the Audio & Speech timeline row */
  speechClips?: StorySpeechTrackClip[];
  /** Per-character custom phoneme/viseme default shapes saved for this character's pronunciation */
  characterVisemeDefaults?: Record<string, Partial<MouthShape>>;
  /** Per-character mouth fit & lip-sync timing profile (jaw/width/round scales, anticipation offset, smoothing) */
  lipSyncProfile?: StoryLipSyncProfile;
  /** Natural eye saccades, auto-blinking, subtle breathing, look-at target, and speech emphasis */
  livingLife?: StoryLivingLifeSettings;
  /** Puppet manipulation state */
  puppetMode?: 'FK' | 'IK';
  puppetSymmetry?: boolean;
  puppetClamp?: boolean;
  keepFeetPlanted?: boolean;
  autoBalance?: boolean;
  /** Cascadeur / HumanIK-style world-space limb pins, intent bias, balance, gaze, and physics assist */
  poseAssist?: StoryPoseAssistSettings;
  /** Per-character anatomical capsule self-collision & solid-prop seat/limb contact */
  bodyCollision?: StoryBodyCollisionSettings;
  puppetPose?: Partial<Record<StoryPuppetPartId, StoryPuppetJointPose>>;
  handPoses?: { left?: StoryHandPose; right?: StoryHandPose };
  /** Non-destructive stacked animation layers */
  animationLayers?: StoryAnimationLayer[];
  activeLayerId?: string;
  /** Lightweight Cascadeur-style physics & triggers */
  secondaryMotion?: StorySecondaryMotionSettings;
  springBoneChains?: StorySpringBoneChain[];
  /** Last World Maker terrain Y observed at this item's X/Z so terrain sculpting tracks uphill and downhill cleanly on Sync */
  lastWorldTerrainY?: number;
  propPhysics?: StoryPropPhysicsSettings;
  /** Solid surface collider so characters can sit on logs/benches and rest hands/feet on props */
  propCollider?: StoryPropColliderSettings;
  /** Reusable one-time prop setup (role, seat spot, step-over height, throw distance, pick-up height, grip preset) */
  propSetup?: StoryPropSetup;
  collisionRules?: StoryCollisionTriggerRule[];
  clipStart: number; // normalized 0..1
  clipDuration: number; // normalized 0.05..1
  loop: boolean;
  volume: number; // 0..1 for audio items
  /** Optional non-destructive sculpt layer synced from Sculpt Studio */
  sculptData?: SculptAssetData;
  /** Particle FX catalog & multi-layer emitter state (when kind === 'fx') */
  fxCatalogId?: string;
  fxCategory?: StoryFxCategoryId;
  fxAccentHex?: string;
  fxLayers?: StoryFxLayer[];
  fxTiming?: StoryFxTiming;
  /** Show subtle 3D emitter locator beacon in viewport when unlocked/editing */
  fxShowBeacon?: boolean;
  keyframes: StorySceneKeyframe[];
}

/**
 * Reusable per-character Story Modify defaults saved from the bottom of the
 * Character Modify Pre-Flight panel and automatically applied whenever the
 * character is loaded into a new animation or movie scene.
 */
export interface StoryLiveDirectorDefaults {
  steeringMode?: 'actorFacing' | 'cameraRelative';
  walkSpeed?: number;
  runSpeed?: number;
  reverseSpeed?: number;
  stepSpeed?: number;
  inertia?: number;
  turnSpeed?: number;
  turnSmoothing?: number;
  proximityRadius?: number;
  autoAlignWarp?: boolean;
  autoStepHeightFit?: boolean;
  fallbackSpaceAction?:
    | 'jump'
    | 'wave'
    | 'talk'
    | 'sit'
    | 'dance'
    | 'attack'
    | 'point'
    | 'shrug'
    | 'laugh';
  gazeMode?: 'pathAhead' | 'activeProp' | 'camera' | 'cursor';
  autoAnticipationGaze?: boolean;
  glanceBackOnReverse?: boolean;
  microSaccades?: boolean;
  terrainFootIk?: boolean;
  noSlideFootLock?: boolean;
  walkGait?: StoryWalkGaitSettings;
  /** Selected Stride walking style preset id (e.g. 'jaunty', 'wry', 'sneaky') */
  strideWalkPresetId?: string;
  /** Selected character idle personality style preset id (e.g. 'calm', 'bouncy', 'wry') */
  strideIdlePresetId?: string;
  /** Optional separate Stride run style preset id blended via Stride's run blend */
  strideRunPresetId?: string;
  /** Full 35-control Stride style tuning map persisted per character */
  strideStyle?: Record<string, number>;
  /** Continuous crouch depth (0 = standing, 1 = full crouch) */
  crouchDepth?: number;
  /** Automatically step/hop over low obstacles when walking toward them without needing Spacebar */
  autoClearObstacles?: boolean;
  /** Secondary action trigger key when carrying an interactive object */
  secondaryActionKey?: 'Alt' | 'KeyF' | 'KeyE';
}

export interface StoryCharacterDefaults {
  scale?: [number, number, number];
  rotationDeg?: [number, number, number];
  animSlot?: CustomClipSlot;
  animSpeed?: number;
  animMirror?: boolean;
  expressionId?: string;
  defaultFaceParams?: Partial<FaceParams>;
  faceParams?: Partial<FaceParams>;
  faceHeadPose?: StoryFaceHeadPose;
  faceTeethConfig?: StoryFaceTeethConfig;
  characterVisemeDefaults?: Record<string, Partial<MouthShape>>;
  lipSyncProfile?: StoryLipSyncProfile;
  livingLife?: StoryLivingLifeSettings;
  puppetMode?: 'FK' | 'IK';
  puppetSymmetry?: boolean;
  puppetClamp?: boolean;
  keepFeetPlanted?: boolean;
  autoBalance?: boolean;
  poseAssist?: StoryPoseAssistSettings;
  bodyCollision?: StoryBodyCollisionSettings;
  puppetPose?: Partial<Record<StoryPuppetPartId, StoryPuppetJointPose>>;
  handPoses?: { left?: StoryHandPose; right?: StoryHandPose };
  secondaryMotion?: StorySecondaryMotionSettings;
  springBoneChains?: StorySpringBoneChain[];
  motionChain?: StoryMotionChainStep[];
  motionChainLoop?: boolean;
  liveDirectorDefaults?: StoryLiveDirectorDefaults;
  savedAt?: string;
}

export type StorySpringFalloffCurve = 'linear' | 'easeIn' | 'tipWhip';

export type StorySpringPresetId = 'bouncyEars' | 'flowingTail' | 'softHair' | 'heavyCape';

export interface StorySpringJointOverride {
  /** Optional per-joint restorative stiffness override (0..1); inherits chain stiffness × falloff when omitted */
  stiffness?: number;
  /** Optional per-joint velocity damping override (0..1); inherits chain damping × falloff when omitted */
  damping?: number;
  /** Optional per-joint gravity pull override (-1..1); inherits chain gravity when omitted */
  gravity?: number;
  /** Optional per-joint wind/drag sway override (0..1); inherits chain windDrag when omitted */
  windDrag?: number;
  /** Optional per-joint radial vertex influence radius override (0.04..1.2m); inherits chain influenceRadius when omitted */
  influenceRadius?: number;
}

export interface StorySpringBoneChain {
  id: string;
  name: string;
  visible: boolean;
  /** Number of bone segments (2..12); jointsLocal has segments + 1 points */
  segments: number;
  /** Joint rest positions in character-root local space (root index 0 .. tip index N) */
  jointsLocal: [number, number, number][];
  /** Optional snapshot of originally drawn joints for full rest-pose recovery */
  initialJointsLocal?: [number, number, number][];
  /** Optional procedural rig bone role nearest the root joint for riding animations */
  anchorBoneRole?: string | null;
  /** Optional exact Three.js Bone / Object3D name anchored to the root joint */
  anchorBoneName?: string | null;
  /** Optional 16-element matrix4 of the anchor bone in character-root local space at bind time */
  anchorRestLocalMat?: number[] | null;
  /** Radial volume distance (meters) around each bone segment that deforms mesh vertices */
  influenceRadius: number;
  /** 0..1 restorative spring stiffness toward rest pose */
  stiffness: number;
  /** 0..1 velocity damping / friction */
  damping: number;
  /** -1..1 downward gravity pull */
  gravity: number;
  /** 0..1 subtle wind / directional drag sway */
  windDrag: number;
  /** Root-to-tip stiffness falloff profile */
  falloffCurve: StorySpringFalloffCurve;
  presetId?: StorySpringPresetId;
  /** Optional per-joint physics & influence radius overrides keyed by joint index (0 = root .. N = tip) */
  jointOverrides?: Record<number, StorySpringJointOverride>;
}
