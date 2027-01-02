import type { ColorGradingPresetId, CustomClipSlot, FxEmitterConfig } from '../maker';
import type { FaceParams, MouthShape } from '../../three/animation/voiceDirector';
import type { StoryFaceHeadPose } from './speechAndFace';
import type {
  StoryCurveInterpolation,
  StoryHandPose,
  StoryKeyframeChannelCurve,
  StoryPuppetJointPose,
  StoryPuppetPartId,
} from './animationAndProps';
import type { StoryLimbPinId, StoryLimbPinState } from './sceneAndRig';

export type StoryMaterialFinish =
  | 'default'
  | 'matteClay'
  | 'brushedMetal'
  | 'warmWood'
  | 'stone';

export interface StoryCameraItem {
  id: string;
  /** Optional StoryWorldLocation.id this camera belongs to (undefined = primary world) */
  worldId?: string;
  name: string;
  position: [number, number, number];
  target: [number, number, number];
  fov: number;
  locked?: boolean;
  visible?: boolean;
  dofEnabled?: boolean;
  dofFocusDistance?: number;
  dofFocalLength?: number;
  dofBokehScale?: number;
  lookAtItemId?: string | null;
  /** Optional subject follow-tracking: keeps camera locked at character-relative [right, up, forward] */
  followItemId?: string | null;
  followOffset?: [number, number, number];
  /** Target anchor height mode when framing a character ('head' for close-ups, 'chest' for medium, 'body' for wide) */
  lookAtBone?: 'head' | 'chest' | 'body';
  lookAtOffsetY?: number;
}

export type StoryLightKind = 'directional' | 'point' | 'spot' | 'panel';

export type StoryLightRole = 'key' | 'fill' | 'rim' | 'back' | 'accent';

export type StoryLightSide = 'free' | 'left' | 'right';

export type StoryLightBodyPart =
  | 'body'
  | 'head'
  | 'chest'
  | 'hips'
  | 'leftHand'
  | 'rightHand'
  | 'feet';

export interface StoryLightItem {
  id: string;
  /** Optional StoryWorldLocation.id this light belongs to (undefined = primary world) */
  worldId?: string;
  name: string;
  kind: StoryLightKind;
  /** Studio lighting role (used for auto-discovery & automatic placement) */
  role?: StoryLightRole;
  color: string;
  intensity: number;
  softness: number; // 0..1 (penumbra for Spot, shadow blur for Directional/Point)
  castShadow: boolean;
  position: [number, number, number];
  target: [number, number, number];
  visible: boolean;
  locked?: boolean;
  /** Optional scene character/item ID this light follows & points toward */
  assignedItemId?: string | null;
  /** Specific body part on the assigned character to track & point at */
  targetBodyPart?: StoryLightBodyPart;
  /** Vertical aim offset (meters) on top of the resolved body part / target */
  aimOffsetY?: number;
  /** Side constraint relative to the target character ('left' | 'right' | 'free') */
  lightSide?: StoryLightSide;
  /** When true (and assignedItemId is set), isolate light strictly to that character with zero spill or shadows on others */
  isolateToTarget?: boolean;
  /** Orbit azimuth angle around the assigned character (degrees, 0 = front, 90 = left, 270 = right, 180 = behind) */
  orbitAzimuthDeg?: number;
  /** Orbit elevation angle around the assigned character (degrees, -25..85) */
  orbitElevationDeg?: number;
  /** Distance from the assigned target body part (meters) */
  orbitDistance?: number;
  /** Falloff range for point and spot lights (meters) */
  falloffDistance?: number;
  /** Falloff curve exponent for point and spot lights (0.5 = gentle, 2.0 = inverse-square) */
  decay?: number;
  /** Spotlight beam cone half-angle in degrees (10..78) */
  spotAngleDeg?: number;
  /** Panel / softbox width in meters (0.4..8.0) */
  panelWidth?: number;
  /** Panel / softbox height in meters (0.4..6.0) */
  panelHeight?: number;
}

export type StoryRenderStyle = 'pbr' | 'matte' | 'stylized';

export type StoryAspectPresetId =
  | 'free'
  | '16:9'
  | '4:3'
  | 'instagram'
  | '2.39:1'
  | 'custom';

export type StoryInstagramAspectVariant = '4:5' | '1:1' | '9:16';

export type StoryCinemaPresetId =
  | 'standard'
  | 'woodlandMiniature'
  | 'pixarWarmRim'
  | 'storybookEvening'
  | 'studioCrisp';

export type StoryShadowQuality = 'low' | 'medium' | 'high' | 'ultra';

export type StoryCinemaIblPresetId =
  | 'studioNeutral'
  | 'woodlandGlade'
  | 'pixarSoftbox'
  | 'goldenDusk'
  | 'moonlitGlade';

export interface StoryCinemaRenderSettings {
  presetId: StoryCinemaPresetId;
  // Lighting, Global Illumination & Shadows
  ssgiEnabled: boolean;
  ssgiIntensity: number; // 0.1..1.8
  ssgiRadius: number; // 2..12
  gtaoEnabled: boolean;
  gtaoIntensity: number; // 0.1..1.6
  gtaoRadius: number; // 0.25..2.0
  gtaoSpecularOcclusion?: boolean;
  contactShadowsEnabled: boolean;
  contactShadowIntensity: number; // 0.1..1.0
  ssrEnabled: boolean;
  ssrIntensity: number; // 0.1..1.2
  ssrStochastic?: boolean;
  shadowQuality: StoryShadowQuality;
  rimLightIntensity: number; // 0..2.2
  rimLightColor: string;
  // Lens, Color & Quality
  traaEnabled: boolean;
  sharpenEnabled: boolean;
  sharpenStrength: number; // 0..0.8
  toneMapping: 'agx' | 'aces';
  lutEnabled: boolean;
  lutIntensity: number; // 0..1
  colorGradingEnabled: boolean;
  colorGradingPreset: ColorGradingPresetId;
  saturation: number; // -0.6..0.6
  temperature: number; // -0.6..0.6
  highlightsWarmth: number; // -0.5..0.5
  shadowsCoolness: number; // -0.5..0.5
  lensFlareEnabled: boolean;
  lensFlareIntensity: number; // 0.05..1.0
  chromaticAberrationEnabled: boolean;
  chromaticAberrationIntensity: number; // 0.05..0.5
  filmGrainEnabled: boolean;
  filmGrainIntensity: number; // 0.02..0.22
  motionBlurEnabled?: boolean;
  motionBlurStrength?: number; // 0.1..1.2
  // Phase 2: Tactile Character Shaders (Subsurface Scattering, Velvet Fuzz, Wet Cornea Eyes)
  skinSssEnabled: boolean;
  skinSssStrength: number; // 0..1.5
  skinSssTint: string;
  skinSssWrap: number; // 0.1..0.9
  velvetSheenEnabled: boolean;
  velvetSheenStrength: number; // 0..1.4
  wetEyesEnabled: boolean;
  // Phase 2: 3D Volumetric Sunbeams & Sunlit Forest Dust Motes
  volumetricBeamsEnabled: boolean;
  volumetricBeamIntensity: number; // 0.05..1.5
  volumetricBeamSoftness?: number; // 0.15..1.0 (default 0.62; higher = softer diffused beam edges)
  volumetricBeamColor: string;
  dustMotesEnabled: boolean;
  dustMotesDensity: number; // 0.1..1.5
  // Phase 2: Physical Cinema Bokeh Depth of Field
  cinemaDofEnabled: boolean;
  cinemaDofAutoFocus: boolean;
  cinemaDofFocusDistance: number; // 0.8..30m
  cinemaDofAperture: number; // 0.4..5.5 (bokeh scale)
  cinemaDofFocusRange: number; // 0.8..12m (sharp depth band; smaller = shallower)
  // Phase 3: Studio IBL Environment Dome & Dappled Woodland Canopy Gobo
  iblPreset: StoryCinemaIblPresetId;
  iblIntensity: number; // 0.2..2.2
  iblRotationDeg: number; // 0..360
  canopyGoboEnabled: boolean;
  canopyGoboDensity: number; // 0.2..0.85
  canopyGoboScale: number; // 0.5..2.0
  canopyGoboSway: number; // 0..1.5
  // Phase 3: Tactile Miniature Micro-Surface & Ground Contact Bounce
  tactileGrainEnabled: boolean;
  tactileGrainStrength: number; // 0.05..1.5
  groundBounceEnabled: boolean;
  groundBounceStrength: number; // 0.05..1.5
  groundBounceColor: string;
  // Phase 3: Filmic Halation, Atmospheric Depth Mist & Organic Camera Breath
  halationEnabled: boolean;
  halationIntensity: number; // 0.05..1.2
  depthMistEnabled: boolean;
  depthMistDensity: number; // 0.05..1.2
  depthMistColor: string;
  depthMistNearStart?: number; // 0..18m foreground clear zone
  depthMistFalloff?: number; // 0.25..2.0 backdrop transition curve
  cameraBreathEnabled: boolean;
  cameraBreathIntensity: number; // 0.1..1.5
}

export type StorySkyMoodId =
  | 'studio'
  | 'clear'
  | 'golden'
  | 'dusk'
  | 'night'
  | 'mist'
  | 'storm';

export type StoryWeatherKind = 'none' | 'rain' | 'storm' | 'snow' | 'fireflies';

export type StoryPanoramaPresetId =
  | 'off'
  | 'alpineSnow'
  | 'deciduousGrove'
  | 'rollingHills'
  | 'mistyForest'
  | 'highlandRidges'
  | 'mesaCanyon'
  | 'islandRing';

export interface StoryPanoramaVistaSettings {
  enabled: boolean;
  presetId: StoryPanoramaPresetId;
  /** Deterministic seed for peaks and distant forest placement */
  seed: number;
  /** Horizontal rotation around the stage in degrees (0..360) */
  rotationDeg: number;
  /** Radius/distance from center stage in meters (42..300) */
  distance: number;
  /** Vertical elevation offset in meters (-24..24) */
  elevationY: number;
  /** Mountain peak height scale (0.25..2.5) */
  mountainScale: number;
  /** Mountain fullness / coverage around the horizon (0..1) */
  mountainDensity: number;
  /** Base mountain rock color hex */
  mountainColor: string;
  /** Toggle snowcapped alpine peaks */
  snowCapped: boolean;
  /** How far down the peaks snow extends (0..1) */
  snowAmount: number;
  /** Snow tint color hex */
  snowColor: string;
  /** Distant 3D tree ring density (0..1) */
  treeDensity: number;
  /** Distant tree height scale (0.4..2.2) */
  treeScale: number;
  /** Distant forest color hex */
  treeColor: string;
  /** Atmospheric perspective distance fade strength (0..1) */
  distanceFade: number;
  /** Curve of distance fade onset (0.2..2.0; lower = starts fading closer) */
  fadeFalloff: number;
  /** Low-lying layered valley mist hugging the mountain bases (0..1) */
  horizonFog: number;
  /** Optional explicit haze/fade color hex; empty string auto-matches sky/fog color */
  fadeColor: string;
  /** Craggy granite rock texture & gully relief intensity (0..1.5) */
  rockTextureStrength?: number;
  /** Wind-swept textured snow detail & ridge wrap intensity (0..1.5) */
  snowTextureStrength?: number;
  /** Lush mossy alpine foothill tint transitioning into rock & snow */
  foothillGreenTint?: string;
  /** Multi-layered mountain ranges at independent depths, spreads & heights */
  mountainLayers?: StoryPanoramaMountainLayers;
  /** Multiple rows of distant pine or birch/oak trees at independent depths & spreads */
  treeRows?: StoryPanoramaTreeRowConfig[];
}

export interface StoryPanoramaMountainLayerConfig {
  enabled: boolean;
  /** Distance multiplier relative to base panorama distance (0.5..2.2) */
  depth: number;
  /** Radial spread / band thickness multiplier (0.35..2.0) */
  spread: number;
  /** Independent vertical height multiplier for this mountain tier (0.2..2.2) */
  height: number;
}

export interface StoryPanoramaHorizonConiferLayerConfig extends StoryPanoramaMountainLayerConfig {
  /** Horizon treeline density (0..1) */
  density: number;
  /** Optional canopy tint hex; empty string matches the scene's conifer colors */
  color: string;
}

export interface StoryPanoramaMountainLayers {
  horizonConifers: StoryPanoramaHorizonConiferLayerConfig;
  foothill: StoryPanoramaMountainLayerConfig;
  midRange: StoryPanoramaMountainLayerConfig;
  alpinePeaks: StoryPanoramaMountainLayerConfig;
}

export type StoryPanoramaTreeSpecies = 'pine' | 'birchOak';

export interface StoryPanoramaTreeRowConfig {
  id: string;
  label: string;
  enabled: boolean;
  species: StoryPanoramaTreeSpecies;
  /** Distance multiplier relative to base panorama distance (0.42..1.6) */
  depth: number;
  /** Radial band spread multiplier (0.15..1.5) */
  spread: number;
  /** Row tree density (0..1) */
  density: number;
  /** Row tree height scale (0.4..2.2) */
  scale: number;
  /** Canopy tint hex */
  color: string;
}

export const DEFAULT_STORY_PANORAMA_MOUNTAIN_LAYERS: StoryPanoramaMountainLayers = {
  horizonConifers: {
    enabled: true,
    depth: 0.62,
    spread: 0.34,
    height: 1.05,
    density: 0.85,
    color: '',
  },
  foothill: { enabled: true, depth: 0.78, spread: 0.85, height: 0.44 },
  midRange: { enabled: true, depth: 1.08, spread: 1.0, height: 0.86 },
  alpinePeaks: { enabled: true, depth: 1.46, spread: 1.15, height: 1.42 },
};

export const DEFAULT_STORY_PANORAMA_TREE_ROWS: StoryPanoramaTreeRowConfig[] = [
  {
    id: 'row_pine_front',
    label: 'Front Pines',
    enabled: true,
    species: 'pine',
    depth: 0.72,
    spread: 0.48,
    density: 0.8,
    scale: 1.05,
    color: '#2F5B3A',
  },
  {
    id: 'row_pine_mid',
    label: 'Midland Pines',
    enabled: true,
    species: 'pine',
    depth: 0.78,
    spread: 0.58,
    density: 0.74,
    scale: 1.12,
    color: '#295136',
  },
  {
    id: 'row_pine_ridge',
    label: 'Highland Pines',
    enabled: true,
    species: 'pine',
    depth: 0.94,
    spread: 0.72,
    density: 0.7,
    scale: 1.18,
    color: '#234632',
  },
  {
    id: 'row_pine_alpine',
    label: 'Back Peak Pines',
    enabled: true,
    species: 'pine',
    depth: 1.3,
    spread: 0.88,
    density: 0.76,
    scale: 1.38,
    color: '#1E3D30',
  },
];

export const DEFAULT_STORY_PANORAMA_VISTA: StoryPanoramaVistaSettings = {
  enabled: true,
  presetId: 'alpineSnow',
  seed: 1042,
  rotationDeg: 0,
  distance: 195,
  elevationY: -3.5,
  mountainScale: 1.3,
  mountainDensity: 0.85,
  mountainColor: '#5A6773',
  snowCapped: true,
  snowAmount: 0.62,
  snowColor: '#F1F6FB',
  treeDensity: 0.78,
  treeScale: 1.05,
  treeColor: '#315C3C',
  distanceFade: 0.56,
  fadeFalloff: 1.05,
  horizonFog: 0.46,
  fadeColor: '',
  rockTextureStrength: 1.0,
  snowTextureStrength: 1.0,
  foothillGreenTint: '#466838',
  mountainLayers: DEFAULT_STORY_PANORAMA_MOUNTAIN_LAYERS,
  treeRows: DEFAULT_STORY_PANORAMA_TREE_ROWS,
};

export function createDefaultStoryPanoramaVista(
  overrides: Partial<StoryPanoramaVistaSettings> = {}
): StoryPanoramaVistaSettings {
  const baseLayers = DEFAULT_STORY_PANORAMA_MOUNTAIN_LAYERS;
  const ovLayers = overrides.mountainLayers;
  const mountainLayers: StoryPanoramaMountainLayers = {
    horizonConifers: { ...baseLayers.horizonConifers, ...(ovLayers?.horizonConifers ?? {}) },
    foothill: { ...baseLayers.foothill, ...(ovLayers?.foothill ?? {}) },
    midRange: { ...baseLayers.midRange, ...(ovLayers?.midRange ?? {}) },
    alpinePeaks: { ...baseLayers.alpinePeaks, ...(ovLayers?.alpinePeaks ?? {}) },
  };
  const treeRows: StoryPanoramaTreeRowConfig[] =
    overrides.treeRows && overrides.treeRows.length > 0
      ? overrides.treeRows.map((row, idx) => ({
          ...(DEFAULT_STORY_PANORAMA_TREE_ROWS[idx] ?? DEFAULT_STORY_PANORAMA_TREE_ROWS[0]),
          ...row,
        }))
      : DEFAULT_STORY_PANORAMA_TREE_ROWS.map((row) => ({ ...row }));
  return {
    ...DEFAULT_STORY_PANORAMA_VISTA,
    ...overrides,
    mountainLayers,
    treeRows,
  };
}

export type StoryCloudTypeId =
  | 'cumulus'
  | 'pixar'
  | 'cirrus'
  | 'cirrocumulus'
  | 'cirrostratus'
  | 'altocumulus'
  | 'altostratus'
  | 'nimbostratus'
  | 'stratus'
  | 'stratocumulus'
  | 'cumulonimbus'
  | 'contrails'
  | 'lenticular'
  | 'mammatus'
  | 'asperitas'
  | 'volutus';

export interface StoryLookSettings {
  presetId: string;
  backdropId: string;
  sunAngleDeg: number;
  sunElevationDeg?: number;
  shadowSpread?: number;
  exposure: number;
  ambientFill: number;
  fogDensity: number;
  fogColor: string;
  skyColor: string;
  skyDomeEnabled?: boolean;
  skyMoodId?: StorySkyMoodId;
  skyZenithColor?: string;
  skyMidColor?: string;
  skyHorizonBand?: number;
  skyHorizonContrast?: number;
  skyVignette?: number;
  cloudType?: StoryCloudTypeId;
  cloudDensity?: number;
  cloudOpacity?: number;
  cloudSoftness?: number;
  cloudSeparation?: number;
  cloudEdgeDetail?: number;
  cloudTopColor?: string;
  cloudTopLight?: number;
  cloudShadowColor?: string;
  cloudShadowDepth?: number;
  cloudSpeed?: number;
  cloudScale?: number;
  cloudHeight?: number;
  cloudShapeMorph?: number; // 0..1 formation-specific structure/morph character
  cloudContrast?: number; // 0.4..2.0 tonal separation between lit tops & shadowed undersides
  cloudBacklight?: number; // 0..1.8 silver-lining forward scattering (dual-lobe HG)
  cloudPowder?: number; // 0..1.5 multi-scattering internal light bounce inside thick masses
  cloudSunRays?: number; // 0..1.5 crepuscular god rays piercing cloud gaps
  cloudHazeBlend?: number; // 0..1.0 aerial perspective horizon haze blend
  stormClouds?: boolean;
  stormIntensity?: number;
  weatherKind?: StoryWeatherKind;
  weatherIntensity?: number;
  weatherWind?: number;
  weatherWindAngleDeg?: number;
  renderStyle: StoryRenderStyle;
  contrast: number;
  godRaysEnabled?: boolean;
  godRaysIntensity?: number;
  bloomEnabled?: boolean;
  bloomIntensity?: number;
  vignetteEnabled?: boolean;
  vignetteIntensity?: number;
  vignetteSoftness?: number;
  aspectPreset?: StoryAspectPresetId;
  instagramVariant?: StoryInstagramAspectVariant;
  customAspectWidth?: number;
  customAspectHeight?: number;
  framingRuleOfThirds?: boolean;
  framingMatteOpacity?: number;
  /** When set, solos only this light source ('ambient' | 'ibl' | 'rim' | StoryLightItem.id) and mutes all others */
  soloLightId?: string | null;
  /** Distant 360° panorama vista (mountains, snowcaps, trees, valley fog & distance fade) */
  panorama?: StoryPanoramaVistaSettings;
  cinema?: StoryCinemaRenderSettings;
}

export interface StorySceneKeyframe {
  id: string;
  /** Optional StoryWorldLocation.id this keyframe belongs to (undefined = primary world) */
  worldId?: string;
  time: number; // normalized 0..1 of scene duration
  kind?: 'transform' | 'pose' | 'face';
  holdPose?: boolean;
  curvePreset?: StoryCurveInterpolation;
  channelCurves?: Record<string, StoryKeyframeChannelCurve>;
  position: [number, number, number];
  rotationDeg: [number, number, number];
  scale: [number, number, number];
  puppetPose?: Partial<Record<StoryPuppetPartId, StoryPuppetJointPose>>;
  handPoses?: { left?: StoryHandPose; right?: StoryHandPose };
  expressionId?: string;
  visemeId?: string;
  faceParams?: Partial<FaceParams>;
  mouthShape?: Partial<MouthShape>;
  faceHeadPose?: StoryFaceHeadPose;
  /** Optional per-limb world-space IK lock states (L Foot, R Foot, L Hand, R Hand) evaluated step-hold across the timeline */
  limbPins?: Partial<Record<StoryLimbPinId, StoryLimbPinState>>;
}

export type StoryCameraEase = 'smooth' | 'linear' | 'hold';

export interface StoryCameraLookCue {
  id: string;
  /** Optional StoryWorldLocation.id this cue belongs to (undefined = primary world) */
  worldId?: string;
  time: number; // 0..1 normalized
  kind: 'camera' | 'look';
  label: string;
  cameraId?: string;
  lookPresetId?: string;
  /** Optional captured lens pose for keyframed camera movement on the same camera */
  position?: [number, number, number];
  target?: [number, number, number];
  fov?: number;
  /** Transition easing to the next cue of the same camera (default: 'smooth') */
  ease?: StoryCameraEase;
}

export interface StoryBeatMarker {
  id: string;
  /** Optional StoryWorldLocation.id this beat marker belongs to (undefined = primary world) */
  worldId?: string;
  time: number; // 0..1 normalized
  name: string;
  cameraId?: string | null;
  color?: string;
}

export interface StorySecondaryMotionSettings {
  enabled: boolean;
  bounciness: number; // 0..1
  damping: number; // 0.05..1
  drag: number; // 0..1
}

export interface StoryPropPhysicsSettings {
  mode: 'static' | 'dynamic';
  gravityScale: number; // 0..3 (0 = Zero-G Float)
  bounciness: number; // 0..0.95
  friction: number; // 0..1
  /** Optional initial throw/launch speed in m/s when baking or detaching with throw */
  throwSpeed?: number; // 0..14
  /** Vertical launch pitch angle in degrees (-45..80) */
  throwAngleDeg?: number;
  /** Horizontal direction offset in degrees (-180..180) relative to forward */
  throwYawDeg?: number;
  /** Tumble/spin speed in deg/s */
  spinRate?: number;
}

export interface StoryCollisionTriggerRule {
  id: string;
  sourceItemId: string;
  targetItemId: string;
  actionKind: 'motion' | 'expression' | 'sound';
  motionSlot?: CustomClipSlot;
  expressionId?: string;
  audioClipId?: string;
}

export interface StoryFxLayer {
  id: string;
  name: string;
  enabled: boolean;
  config: FxEmitterConfig;
  offset?: [number, number, number];
}

export interface StoryFxTiming {
  /** 'always' emits throughout the scene; 'window' emits only when playhead is inside [startNorm, endNorm] */
  mode: 'always' | 'window';
  startNorm: number; // 0..1
  endNorm: number; // 0..1
}
