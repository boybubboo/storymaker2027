import type { FaceParams, MouthShape } from '../../three/animation/voiceDirector';
import type { StoryFaceHeadPose } from './speechAndFace';
import {
  createDefaultLivingLife,
  type StoryFps,
  type StoryPinTurnStyle,
  type StoryPropPickupHeight,
  type StorySeatSpotPreset,
  type StoryWalkGaitSettings,
} from './animationAndProps';
import {
  createDefaultStoryPanoramaVista,
  type StoryBeatMarker,
  type StoryCameraItem,
  type StoryCameraLookCue,
  type StoryCinemaRenderSettings,
  type StoryLightItem,
  type StoryLookSettings,
} from './lookAndRender';
import type { StorySceneItem } from './sceneAndRig';
import type { WorldMapData } from '../maker';

export type StoryPinAnchorPart = 'butt' | 'hips' | 'feet';

export type StoryPinLocomotionStyle =
  | 'natural'
  | 'optimistic'
  | 'happy'
  | 'sad'
  | 'babySteps'
  | 'slow'
  | 'strut'
  | 'sneaky'
  | 'crouchSneak'
  | 'run'
  | 'sprint';

export type StoryPinEndAction = 'sit' | 'stand' | 'pickUp' | 'throw';

export type StoryShotKeyCategory = 'camera' | 'movement' | 'body';
export type StoryShotCameraMode = 'static' | 'manual' | 'autoFollow';

export interface StoryShotActionCapsule {
  id: string;
  motionPresetId: string;
  /** Optional specific imported CustomMotionPreset.id (e.g. Mixamo Happy Walk) */
  customMotionPresetId?: string;
  durationSec: number;
  speed: number;
  walkDirection?: 'forward' | 'backward';
  walkStyle?: string;
  walkGait?: Partial<StoryWalkGaitSettings>;
  stepOverLeft?: number;
  stepOverRight?: number;
  autoSyncWalkPace?: boolean;
  /** Enables the A -> B draggable yellow Pin Path & Green/Red pins for this walk capsule */
  usePinPath?: boolean;
  sitBlendStart?: number;
  sitBlendEnd?: number;
  turnDeltaDeg?: number;
  turnStepHeight?: number;
  headTurnLRDeg?: number;
  headTiltLRDeg?: number;
  expressionId?: string;
}

export interface StoryStoryboardShotKey {
  id: string;
  /** Normalized 0..1 position inside this shot */
  t: number;
  /** Color-coded track category: camera (cyan), movement (green), body (amber) */
  category?: StoryShotKeyCategory;
  /** 0 = standing, 1 = seated */
  sitBlend?: number;
  headTurnLRDeg?: number;
  headTiltLRDeg?: number;
  stepOverLeft?: number;
  stepOverRight?: number;
  position?: [number, number, number];
  rotationDeg?: [number, number, number];
  cameraPos?: [number, number, number];
  cameraTarget?: [number, number, number];
}

export interface StoryStoryboardShot {
  id: string;
  title: string;
  beatSummary: string;
  durationSec: number;
  characterId: string | null;
  characterName: string;
  targetPropId?: string | null;
  targetPropName?: string | null;
  propSide?: 'onTop' | 'front' | 'behind' | 'left' | 'right';
  propOffset?: [number, number, number];
  motionPresetId: string;
  /** Optional specific imported CustomMotionPreset.id from the Extra/Mixamo library (e.g. 'Happy Walk') */
  customMotionPresetId?: string;
  /** Optional Core Performance Motion Chart slot ID (e.g. 'walk_casual', 'fall_asleep_seated') */
  coreMotionSlotId?: string;
  /** Optional upper-body / additive beat layered cleanly over the base motion */
  overlayMotionSlotId?: string;
  /** Optional specific imported CustomMotionPreset.id layered over the base motion */
  overlayCustomPresetId?: string;
  /** Optional compartmentalized sequence of actions inside this single shot */
  actions?: StoryShotActionCapsule[];
  walkStyle?: string;
  walkDirection?: 'forward' | 'backward';
  walkGait?: Partial<StoryWalkGaitSettings>;
  stepOverLeft?: number;
  stepOverRight?: number;
  autoSyncWalkPace?: boolean;
  /** Optional smooth Stand (0) <-> Sit (1) blend across this shot */
  sitBlendStart?: number;
  sitBlendEnd?: number;
  /** Color-coded micro-keyframes captured via the per-shot scrubber */
  shotKeys?: StoryStoryboardShotKey[];
  motionSpeed: number;
  expressionId: string;
  headTiltLRDeg?: number;
  headTiltFBDeg?: number;
  headTurnLRDeg?: number;
  dialogueText?: string;
  /** Explicit single camera assigned to this shot */
  cameraId?: string | null;
  cameraMode?: StoryShotCameraMode;
  cameraFraming:
    | 'establishing'
    | 'wide'
    | 'medium'
    | 'mcu'
    | 'closeup'
    | 'extremeCloseup'
    | 'lowAngle';
  cameraSide: 'front' | 'threeQuarter' | 'side' | 'behind';
  cameraMove?: 'static' | 'follow' | 'pushIn' | 'pullOut';
  cameraFollow: boolean;
  /** Marks framing/angle/move explicitly requested in script so continuity preserves it */
  explicitCameraCut?: boolean;
  /** Optional prop-less travel blocking intent */
  travelMode?: 'none' | 'towardCamera' | 'awayFromCamera' | 'forward';
  distanceSteps?: number;
  distanceMeters?: number;
  startInDistance?: boolean;
  /** Relative body yaw turn in degrees (+ = left/CCW, - = right/CW, e.g. 180, 270, -90) */
  turnDeltaDeg?: number;
  /** Relative turn foot-lift scale (0.25 = subtle fast skim, 1.0 = natural, 1.5 = high slow step) */
  turnStepHeight?: number;
  /** Rotate head or body toward lookAtTargetName for this shot */
  turnToLook?: boolean;
  lookAtTargetName?: string | null;
  thumbnailUrl?: string;
}

export interface StoryScriptActionOverride {
  beatIndex: number;
  motionPresetId?: string;
  coreMotionSlotId?: string;
  customMotionPresetId?: string;
  acceptedStandIn?: boolean;
}

export interface StoryStoryboardDraft {
  scriptText: string;
  shots: StoryStoryboardShot[];
  generatedBy?: 'ai' | 'local';
  lastNote?: string;
  /** Optional explicit character IDs selected inside 1. Script */
  selectedCharacterIds?: string[];
  /** Optional explicit prop IDs selected inside 1. Script */
  selectedPropIds?: string[];
  /** Optional user-approved stand-in or substitute motion overrides from 2. Check */
  actionOverrides?: Record<number, StoryScriptActionOverride>;
  /** True once the user has run 2. Check for the current scriptText */
  checkedScriptText?: string;
}

export type StoryPinObstacleActionMode = 'stepOver' | 'hopOver' | 'vaultOver' | 'goAround';

export type StoryPinAutoSeatedPreset =
  | 'none'
  | 'handsToLap'
  | 'handsOnKnees'
  | 'foldedHands'
  | 'recline'
  | 'upright';

export interface StoryPinPathPlan {
  id: string;
  charId: string;
  enabled: boolean;
  showInViewport: boolean;
  anchorPart: StoryPinAnchorPart;
  /** Local offset in character root space when standing (relative to hips/butt or root) */
  greenLocalOffset: [number, number, number];
  /** Green cross rotation offset relative to character local forward (+Z) */
  greenYawOffsetDeg: number;
  /** World-space target coordinate for the Red Cross Marker (e.g. top middle of fallen log) */
  redTargetPos: [number, number, number];
  /** World-space facing direction of Red Cross 'F' arm in degrees (0 = +Z, 90 = +X) */
  redTargetYawDeg: number;
  /** Optional scene object/prop ID under the Red Target Marker */
  redTargetItemId?: string | null;
  /** Surface normal at the Red Target Marker */
  redSurfaceNormal?: [number, number, number];
  locomotionStyle: StoryPinLocomotionStyle;
  endAction: StoryPinEndAction;
  /** Intermediate adjustable ground waypoints [x, z] along the walk path */
  waypoints: [number, number][];
  /** Optional scene obstacle prop IDs that the path should cross or route around */
  stepOverItemIds?: string[];
  /** How to cross selected obstacles: stepOver, hopOver, vaultOver, or goAround */
  obstacleActionMode?: StoryPinObstacleActionMode;
  /** Per-obstacle mode overrides keyed by scene item ID (enables Step Over → Hop → Vault on one path) */
  obstacleModeOverrides?: Record<string, StoryPinObstacleActionMode>;
  /** Optional per-obstacle step-over lead foot override keyed by scene item ID (forces odd/even approach steps naturally) */
  obstacleLeadFootOverrides?: Record<string, 'left' | 'right'>;
  /** Extra vertical clearance (meters) above obstacle tops to prevent leg clipping */
  obstacleClearance?: number;
  /** Automatically decelerate from run/sprint into a short walk step before pivoting to sit */
  autoDecelerateToSit?: boolean;
  /** Seated posture & hand preset automatically applied strictly on the generated sit clip */
  autoSeatedPreset?: StoryPinAutoSeatedPreset;
  /** Normalized start time (0..0.9) on the scene timeline */
  startTimeNorm: number;
  /** Distance in front of the Red Marker's F direction where the character stops to turn & back onto the seat */
  approachDistance: number;
  /** Whether to walk to approach spot in front of target, pivot to match F, and back up as sitting */
  backupBeforeSit: boolean;
  /** Speed multiplier (0.4..2.0) */
  speedMultiplier: number;
  /** Fine vertical contact offset (meters) when seated/landed */
  seatHeightFineTune: number;
  /** Travel direction along the drawn path */
  walkDirection?: 'forward' | 'backward';
  /** Custom gait & stance overrides layered over the chosen locomotionStyle preset */
  customGait?: Partial<StoryWalkGaitSettings>;
  /** How turns and bends are navigated: wide smooth curve, tight corner, or stop-pivot */
  turnStyle?: StoryPinTurnStyle;
  /** Quick seat location preset along a wide prop (bench/log) */
  seatSpotPreset?: StorySeatSpotPreset;
  /** Fine left/right shift (meters) along the seat axis relative to the Red pin */
  seatShiftX?: number;
  /** Reach height hint when endAction is 'pickUp' */
  pickupHeight?: StoryPropPickupHeight;
  /** Target throw range (meters) when endAction is 'throw' */
  throwDistance?: number;
  /** Launch arc elevation angle (degrees) when endAction is 'throw' */
  throwArcHeightDeg?: number;
  /** Walk Designer input mode: full Pin & Path spline or Quick Move & Turn (no path drawing) */
  inputMode?: 'pinPath' | 'quickMove';
  /** Distance (meters) for Quick Move forward/backward walk (0 = turn in place) */
  quickMoveDistanceMeters?: number;
  /** End rotation angle (degrees, + = left, - = right) for Quick Move / Turn */
  quickMoveEndTurnDeg?: number;
  /** Relative turn foot-lift height (0.25..1.5); auto-scales from turn speed if turnStepAutoScale is true */
  turnStepHeight?: number;
  /** When true, quick turns lower foot lift and slow turns raise foot lift automatically */
  turnStepAutoScale?: boolean;
  /** Multiplier for 4-phase obstacle step-over knee & toe lift (0.6..1.5) */
  stepOverLiftScale?: number;
  /** Extra approach/landing clearance (meters) in front of and behind obstacles during step-over */
  stepOverStrideMargin?: number;
  /** World-space pinned landing target [x, y, z] when endAction is 'throw' */
  throwTargetPos?: [number, number, number] | null;
  /** Which hand grasps the prop when endAction is 'pickUp' or 'throw' */
  actionHand?: 'right' | 'left';
  /** Optional pause gap (seconds) between walking up to an object and picking it up */
  pauseBeforePickUpSec?: number;
  /** Optional pause gap (seconds) between picking up an object and throwing it */
  pauseBeforeThrowSec?: number;
  /** Optional explicit color-coded chain link overrides */
  chainLinks?: StoryActionChainLink[];
  /** Optional Phase 3 2-point vertical connector (stairs, ladder, rope, vertical wall + mantle) */
  verticalConnector?: StoryVerticalConnector | null;
}

export type StoryPinClickMode =
  | 'none'
  | 'placeRed'
  | 'addWaypoint'
  | 'placeThrowTarget'
  | 'placeClimbStart'
  | 'placeClimbEnd';

export type StoryVerticalConnectorKind = 'stairs' | 'ladder' | 'rope' | 'climbWall';

export interface StoryVerticalConnector {
  enabled: boolean;
  kind: StoryVerticalConnectorKind;
  /** World-space bottom or entry point of the climb/stairs */
  startPoint: [number, number, number];
  /** World-space top or exit point of the climb/stairs */
  endPoint: [number, number, number];
  /** Pull up / crawl onto the top ledge or roof after reaching endPoint */
  mantleOntoTop?: boolean;
  /** Optional pause gap (seconds) before starting the climb */
  pauseBeforeClimbSec?: number;
  /** Optional pause gap (seconds) after finishing climb/mantle */
  pauseAfterClimbSec?: number;
  /** Relative climb speed multiplier (0.5..2.0) */
  speedMultiplier?: number;
}

export type StoryActionChainLinkKind = 'walk' | 'pickUp' | 'throw' | 'climb' | 'mantle';

export interface StoryActionChainLink {
  id: string;
  kind: StoryActionChainLinkKind;
  label: string;
  colorHex: string;
  durationSec: number;
  pauseAfterSec: number;
  handSide?: 'right' | 'left';
  targetPropId?: string | null;
  targetPoint?: [number, number, number] | null;
}

export interface StoryStudioCameraPose {
  position: [number, number, number];
  target: [number, number, number];
  fov?: number;
}

export type StoryStageSenseTag = 'pickup' | 'sit' | 'climb' | 'stepOver';

export type StoryStageSenseFilterMode = 'off' | 'all' | StoryStageSenseTag;

export interface StoryStageSenseOverride {
  tags?: StoryStageSenseTag[];
  disabled?: boolean;
  customName?: string;
  /** World-space offset applied to the auto-computed primary contact pin (seat / grip / step top / climb base) */
  contactPinOffset?: [number, number, number];
  /** World-space offset applied to the auto-computed top ledge pin for climbable surfaces */
  ledgePinOffset?: [number, number, number];
  /** Whether this object should use throw/drop physics when interacted with */
  physicsReady?: boolean;
}

export interface StoryStageSenseConfig {
  filterMode: StoryStageSenseFilterMode;
  /** Maximum distance from camera (meters) included in frame scan (8..45, default 22) */
  scanRadiusMeters: number;
  /** Enable per-foot ground IK & slope posture on uneven terrain (default true) */
  terrainAwarenessEnabled?: boolean;
  /** Per-object manual overrides keyed by Stage Sense target ID */
  overrides?: Record<string, StoryStageSenseOverride>;
}

export interface StoryWorldLocation {
  id: string;
  name: string;
  /** Dedicated GameLevel.id storing this world's 3D terrain, scatter, water, roads, and caves */
  levelId: string;
  /** World half-extent in meters (e.g. 160 = 320m across, 240 = 480m, 400 = 800m, 640 = 1280m) */
  worldRadius: number;
  /** 2D bird's-eye landmass mask used to paint & regenerate this world inside Story */
  worldMap?: WorldMapData;
  accentColor: string;
  thumbnailDataUrl?: string;
  createdAt: string;
  updatedAt: string;
  /** Per-world atmosphere/lighting/vista snapshot restored when cutting back to this world */
  look?: StoryLookSettings;
  studioCamera?: StoryStudioCameraPose;
  studioHomeCamera?: StoryStudioCameraPose;
  worldImported?: boolean;
  activeCameraId?: string;
}

export interface StoryWorldCut {
  id: string;
  worldId: string;
  /** Normalized 0..1 position along the story timeline where this world setting takes over */
  time: number;
  label?: string;
  transition?: 'cut' | 'dissolve';
}

export interface StorySceneState {
  cameras: StoryCameraItem[];
  lights: StoryLightItem[];
  activeCameraId: string; // 'studio' for the default orbit camera or a StoryCameraItem.id
  /** Persisted free Studio Orbit camera pose so returning to Studio Orbit restores the exact last view */
  studioCamera?: StoryStudioCameraPose;
  /** User-saved Studio Orbit Home framing restored whenever the top Home button is pressed */
  studioHomeCamera?: StoryStudioCameraPose;
  items: StorySceneItem[];
  worldImported: boolean;
  /** Multi-world settings/locations belonging to this story (e.g. Forest Glade, The Stream, Bear Cave) */
  storyWorlds?: StoryWorldLocation[];
  /** Currently active world setting ID in the Scene panel & 3D viewport */
  activeStoryWorldId?: string;
  /** Timeline cuts switching non-linearly between saved worlds during Play All movie playback */
  worldCuts?: StoryWorldCut[];
  /** Whether the timeline shows only the active world's tracks/clips or all worlds at once */
  timelineWorldFilter?: 'activeWorld' | 'allWorlds';
  showGrid: boolean;
  showCameraIcons?: boolean;
  showLightIcons?: boolean;
  duration: number; // seconds
  fps?: StoryFps;
  loop: boolean;
  autoKey?: boolean;
  timelineZoom?: number;
  smoothPathStrength?: number;
  timelineVisibleTracks?: StoryTimelineVisibleTracks;
  cameraLookCues?: StoryCameraLookCue[];
  beats?: StoryBeatMarker[];
  look: StoryLookSettings;
  visemeStrength?: number;
  customVisemeOverrides?: Record<string, Partial<MouthShape>>;
  customExpressionOverrides?: Record<string, Partial<FaceParams>>;
  customExpressionHeadOverrides?: Record<string, Partial<StoryFaceHeadPose>>;
  pinPathPlans?: Record<string, StoryPinPathPlan>;
  storyboardDraft?: StoryStoryboardDraft;
  /** Custom shaped volumetric light shafts attached to characters or drawn in 3D */
  lightShafts?: StoryLightShaft[];
  /** Stage Sense interactive world object scanner, filter, contact pin overrides & terrain awareness */
  stageSense?: StoryStageSenseConfig;
}

export interface StoryLightShaft {
  id: string;
  /** Optional saved StoryWorldLocation.id this shaft belongs to (undefined = primary world) */
  worldId?: string;
  name: string;
  enabled: boolean;
  /** Prevent accidental 3D gizmo movement in viewport */
  locked?: boolean;
  /** Character or item ID this shaft anchors to in 'sun' mode (and tracks when moving) */
  anchorItemId?: string | null;
  /** Optional world-space offset from anchored character so user can move the shaft around while staying linked */
  anchorOffset?: [number, number, number];
  /** 'sun' follows active key sun direction; 'customLine' spans targetPos -> sourcePos */
  sourceMode: 'sun' | 'customLine';
  /** Landing/bottom point of the shaft in world space (used in 'customLine' mode) */
  targetPos: [number, number, number];
  /** Origin/top point of the shaft in world space (used in 'customLine' mode) */
  sourcePos: [number, number, number];
  color: string;
  intensity: number; // 0.05..2.0
  /** Top/source tube or cone radius (meters) */
  sourceRadius: number; // 0.06..4.5
  /** Bottom/target tube or cone radius (meters) */
  targetRadius: number; // 0.15..8.0
  /** Shaft length in 'sun' mode (meters) */
  length: number; // 2..28
  /** Longitudinal brightness falloff (0.25 = even tube, 2.5 = dramatic top-to-bottom falloff) */
  falloff: number; // 0.25..2.8
  /** Edge Fresnel softness (0.6 = crisp theatrical beam, 4.0 = dreamy haze) */
  edgeSoftness: number; // 0.6..4.0
  /** Canopy/blinds streak contrast inside the shaft (0..1) */
  dappleAmount: number;
  /** Streak frequency across the shaft circumference (1..12) */
  dappleScale: number;
  /** Organic turbulence, shifting wisps & cluster jitter (0..1) */
  randomness: number;
  /** Number of overlapping rays in the shaft cluster (1..7) */
  shaftCount: number;
  dustEnabled: boolean;
  dustDensity: number; // 0.05..2.0
  /** Particle size multiplier (0.12 = ultra-fine realistic specks, 1.8 = soft thick bokeh) */
  dustSize: number;
  /** Random flight speed multiplier (0 = still, 2.5 = brisk breeze) */
  dustSpeed: number;
  /** Random meandering/curl drift amplitude (0..2.0) */
  dustRandomness: number;
  /** Keep dust motes strictly sparkling inside the shaped shaft volume */
  dustConfineToShaft: boolean;
}

export function createDefaultStoryLightShaft(
  overrides: Partial<StoryLightShaft> & { id: string }
): StoryLightShaft {
  return {
    name: 'Light Shaft',
    enabled: true,
    locked: false,
    anchorItemId: null,
    anchorOffset: [0, 0, 0],
    sourceMode: 'sun',
    targetPos: [0, 0.2, 0],
    sourcePos: [3.2, 7.5, 2.8],
    color: '#FFE6A8',
    intensity: 0.95,
    sourceRadius: 0.45,
    targetRadius: 1.85,
    length: 12,
    falloff: 1.0,
    edgeSoftness: 1.85,
    dappleAmount: 0.55,
    dappleScale: 4.5,
    randomness: 0.45,
    shaftCount: 1,
    dustEnabled: true,
    dustDensity: 0.85,
    dustSize: 0.38,
    dustSpeed: 0.55,
    dustRandomness: 0.7,
    dustConfineToShaft: true,
    ...overrides,
  };
}

export type StoryTimelineTrackCategory = 'camLook' | 'audio' | 'character' | 'emotions' | 'prop';

export interface StoryTimelineVisibleTracks {
  hideEmpty?: boolean;
  camLook?: boolean;
  audio?: boolean;
  character?: boolean;
  emotions?: boolean;
  prop?: boolean;
}

export interface StorySavedSetPreset {
  id: string;
  name: string;
  createdAt: string;
  thumbnailDataUrl?: string;
  cameras: StoryCameraItem[];
  lights: StoryLightItem[];
  activeCameraId: string;
  items: StorySceneItem[];
  look: StoryLookSettings;
  worldImported: boolean;
  duration: number;
  visemeStrength?: number;
  customVisemeOverrides?: Record<string, Partial<MouthShape>>;
  customExpressionOverrides?: Record<string, Partial<FaceParams>>;
  customExpressionHeadOverrides?: Record<string, Partial<StoryFaceHeadPose>>;
}

export function createDefaultStoryLights(): StoryLightItem[] {
  return [
    {
      id: 'light_key_sun',
      name: 'Key Sun Light',
      kind: 'directional',
      role: 'key',
      color: '#FFF5E0',
      intensity: 1.75,
      softness: 0.45,
      castShadow: true,
      position: [6, 10, 7],
      target: [0, 0.8, 0],
      visible: true,
      locked: false,
    },
    {
      id: 'light_rim_gold',
      name: 'Rim Accent Light',
      kind: 'point',
      role: 'rim',
      lightSide: 'right',
      targetBodyPart: 'head',
      color: '#F3C454',
      intensity: 0.9,
      softness: 0.6,
      castShadow: false,
      position: [-4.5, 3.6, -4.5],
      target: [0, 0.8, 0],
      visible: true,
      locked: false,
    },
  ];
}

export function createDefaultStoryCinemaRender(): StoryCinemaRenderSettings {
  return {
    presetId: 'standard',
    ssgiEnabled: false,
    ssgiIntensity: 0.65,
    ssgiRadius: 4.5,
    gtaoEnabled: false,
    gtaoIntensity: 0.72,
    gtaoRadius: 0.75,
    gtaoSpecularOcclusion: true,
    contactShadowsEnabled: false,
    contactShadowIntensity: 0.5,
    ssrEnabled: false,
    ssrIntensity: 0.4,
    ssrStochastic: true,
    shadowQuality: 'medium',
    rimLightIntensity: 0.45,
    rimLightColor: '#F3C454',
    traaEnabled: false,
    sharpenEnabled: false,
    sharpenStrength: 0.22,
    toneMapping: 'agx',
    lutEnabled: false,
    lutIntensity: 0.5,
    colorGradingEnabled: false,
    colorGradingPreset: 'neutral',
    saturation: 0.0,
    temperature: 0.0,
    highlightsWarmth: 0.0,
    shadowsCoolness: 0.0,
    lensFlareEnabled: false,
    lensFlareIntensity: 0.35,
    chromaticAberrationEnabled: false,
    chromaticAberrationIntensity: 0.12,
    filmGrainEnabled: false,
    filmGrainIntensity: 0.06,
    motionBlurEnabled: false,
    motionBlurStrength: 0.45,
    skinSssEnabled: false,
    skinSssStrength: 0.55,
    skinSssTint: '#E86442',
    skinSssWrap: 0.48,
    velvetSheenEnabled: false,
    velvetSheenStrength: 0.62,
    wetEyesEnabled: false,
    volumetricBeamsEnabled: false,
    volumetricBeamIntensity: 0.55,
    volumetricBeamSoftness: 0.62,
    volumetricBeamColor: '#FFE6A8',
    dustMotesEnabled: false,
    dustMotesDensity: 0.65,
    cinemaDofEnabled: false,
    cinemaDofAutoFocus: true,
    cinemaDofFocusDistance: 4.2,
    cinemaDofAperture: 2.4,
    cinemaDofFocusRange: 3.4,
    iblPreset: 'studioNeutral',
    iblIntensity: 1.0,
    iblRotationDeg: 0,
    canopyGoboEnabled: false,
    canopyGoboDensity: 0.52,
    canopyGoboScale: 1.0,
    canopyGoboSway: 0.65,
    tactileGrainEnabled: false,
    tactileGrainStrength: 0.62,
    groundBounceEnabled: false,
    groundBounceStrength: 0.55,
    groundBounceColor: '#5A7D3A',
    halationEnabled: false,
    halationIntensity: 0.45,
    depthMistEnabled: false,
    depthMistDensity: 0.35,
    depthMistColor: '#A8C7B8',
    depthMistNearStart: 3.2,
    depthMistFalloff: 1.0,
    cameraBreathEnabled: false,
    cameraBreathIntensity: 0.45,
  };
}

export function createDefaultStoryLook(): StoryLookSettings {
  return {
    presetId: 'studioNeutral',
    backdropId: 'darkStudio',
    sunAngleDeg: 42,
    sunElevationDeg: 46,
    shadowSpread: 20,
    exposure: 1.0,
    ambientFill: 0.95,
    fogDensity: 0.0,
    fogColor: '#0A1F13',
    skyColor: '#0A1F13',
    skyDomeEnabled: false,
    skyMoodId: 'studio',
    skyZenithColor: '',
    skyMidColor: '',
    skyHorizonBand: 0.34,
    skyHorizonContrast: 1.0,
    skyVignette: 0.0,
    cloudDensity: 0.52,
    cloudOpacity: 0.85,
    cloudSoftness: 0.62,
    cloudSeparation: 0.0,
    cloudEdgeDetail: 0.65,
    cloudTopColor: '',
    cloudTopLight: 1.05,
    cloudShadowColor: '',
    cloudShadowDepth: 0.55,
    cloudSpeed: 0.85,
    cloudScale: 1.0,
    cloudHeight: 0,
    stormClouds: false,
    stormIntensity: 0.75,
    weatherKind: 'none',
    weatherIntensity: 0.65,
    weatherWind: 0.45,
    weatherWindAngleDeg: 32,
    renderStyle: 'pbr',
    contrast: 1.0,
    godRaysEnabled: false,
    godRaysIntensity: 0.72,
    bloomEnabled: true,
    bloomIntensity: 0.35,
    vignetteEnabled: false,
    vignetteIntensity: 0.24,
    vignetteSoftness: 0.58,
    aspectPreset: 'free',
    instagramVariant: '4:5',
    customAspectWidth: 16,
    customAspectHeight: 9,
    framingRuleOfThirds: false,
    framingMatteOpacity: 0.72,
    panorama: createDefaultStoryPanoramaVista({ enabled: true }),
    cinema: createDefaultStoryCinemaRender(),
  };
}

export function createDefaultStoryScene(): StorySceneState {
  return {
    cameras: [
      {
        id: 'cam_main',
        name: 'Camera 1',
        position: [0, 2.2, 6.5],
        target: [0, 0.9, 0],
        fov: 45,
        locked: false,
        dofEnabled: false,
        lookAtItemId: null,
      },
    ],
    lights: createDefaultStoryLights(),
    activeCameraId: 'studio',
    items: [
      {
        id: 'story_hero_1',
        kind: 'character',
        name: 'Standard Humanoid',
        subtitle: 'Articulated studio character',
        actorTarget: {
          kind: 'standardHumanoid',
          category: 'hero',
          label: 'Standard Humanoid',
        },
        position: [0, 0, 0],
        rotationDeg: [0, 0, 0],
        scale: [1, 1, 1],
        visible: true,
        locked: false,
        animSlot: 'idle',
        animSpeed: 1,
        animMirror: false,
        expressionId: 'neutral',
        visemeId: 'rest',
        dialogueText: '',
        livingLife: createDefaultLivingLife(),
        puppetMode: 'FK',
        puppetSymmetry: false,
        puppetClamp: true,
        keepFeetPlanted: true,
        autoBalance: true,
        secondaryMotion: {
          enabled: false,
          bounciness: 0.45,
          damping: 0.55,
          drag: 0.35,
        },
        clipStart: 0,
        clipDuration: 1,
        loop: true,
        volume: 1,
        keyframes: [
          {
            id: 'kf_hero_start',
            time: 0,
            kind: 'transform',
            position: [0, 0, 0],
            rotationDeg: [0, 0, 0],
            scale: [1, 1, 1],
          },
        ],
      },
    ],
    worldImported: false,
    showGrid: true,
    showCameraIcons: false,
    showLightIcons: true,
    duration: 8,
    fps: 30,
    loop: true,
    autoKey: false,
    timelineZoom: 1,
    smoothPathStrength: 0.35,
    timelineVisibleTracks: {
      hideEmpty: true,
    },
    cameraLookCues: [],
    beats: [
      {
        id: 'beat_intro',
        time: 0,
        name: 'Opening',
        cameraId: 'studio',
        color: '#2BB673',
      },
    ],
    look: createDefaultStoryLook(),
    visemeStrength: 1.0,
    customVisemeOverrides: {},
    customExpressionOverrides: {},
    customExpressionHeadOverrides: {},
  };
}
