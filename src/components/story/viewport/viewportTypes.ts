import type React from 'react';
import type {
  CustomAssetMeta,
  CustomMotionPreset,
  GameLevel,
  GameProject,
  MossLichenStroke,
  MotionImportCalibration,
  MotionLibraryCategory,
  MotionMixConfig,
  PostProcessingConfig,
  RigBoneRole,
  SavedPosePreset,
  StoryCameraItem,
  StoryFaceHeadPose,
  StoryLightItem,
  StoryLightShaft,
  StoryLimbPinId,
  StoryPbrChannelPreview,
  StoryPbrMaterialSlot,
  StoryPinClickMode,
  StoryPinPathPlan,
  StoryPuppetJointPose,
  StoryPuppetPartId,
  StorySceneItem,
  StorySceneState,
  StorySssPaintSession,
  StorySurfaceMicroPaintSession,
  StoryStoryboardShot,
  StoryTransformTool,
  StoryViewAngle,
  StoryViewportStats,
  TerrainBrush,
  ViewportTool,
} from '../../../types/maker';
import type {
  StoryBodyMapZoneId,
  StoryContactAnchorId,
  StoryCustomSmartSnapJoin,
  StoryHandPose,
  StoryOrthoViewLockMode,
} from '../../../types/story';
import type { UnifiedWeatherConfig } from '../../../types/weatherDirector';
import type { MouthShape } from '../../../three/animation/voiceDirector';
import type {
  LiveFaceCalibrationProfile,
  LiveFaceCaptureFrame,
  LiveFaceRigTuning,
} from '../../../three/facialRig/gnmFaceTracker';
import type { RaycastSnapPinResult } from '../../../three/story/storyBodyMap';
import type {
  StoryRenderExportSettings,
  StoryStillPreviewResult,
} from '../../../three/story/storyCinemaExport';
import type {
  MarionetteOnionMode,
  StoryMirrorSideScope,
} from '../../../three/story/storyMarionetteRig';
import type { ShaftHandlePart } from '../../../three/story/storyVolumetricLight';
import type { DeformableGroundConfig } from '../../../three/world/deformableGroundConfig';
import type { SceneryPreviewMode } from '../../../three/world/sceneryStrokePreview';
import type { AnchorBoneBinding } from '../springBones/SpringBoneManager';
import type { StoryAnimPreviewState } from '../rightPanel/StoryAnimationImportInspector';
import type { StoryMixPreviewState } from '../rightPanel/StoryMotionMixerPanel';
import type { HeadPuppetSettings } from '../rightPanel/StoryRightFaceStudio';
import type { StoryShaftDrawState } from '../rightPanel/StoryLightShaftSection';
import type {
  RecordedLiveFaceFrame,
  RecordedLiveFaceVoice,
} from '../StoryLiveFaceCamOverlay';
import type {
  StoryDesignerCameraAngle,
  StoryDesignerPreviewConfig,
} from '../storyDesignerPreview';
import type {
  StoryAssetPreviewTarget,
  StoryCameraFramingPreset,
  StorySceneryDomainId,
} from '../storyHelpers';
import type {
  LiveDirectorConfig,
  LiveDirectorContextActionKind,
  LiveDirectorProximityCandidate,
  LiveDirectorTakeCompileResult,
} from '../storyLiveDirector';
import type { CharacterPinMetrics } from '../storyPinPathPlanner';
import type { StageSenseScannedTarget } from '../storyStageSense';
import type { StoryWorldBridgeCamera } from '../storyTerrainGround';

export interface StoryViewportActions {
  snapViewAngle: (angle: StoryViewAngle) => void;
  focusSelected: () => void;
  focusTarget: (targetId: string) => void;
  focusDesignerAngle?: (charId: string, angle: StoryDesignerCameraAngle) => void;
  frameCameraPreset: (preset: StoryCameraFramingPreset, fov?: number) => void;
  setActiveFov: (fov: number) => void;
  zoomBy: (factor: number) => void;
  getCameraPose: () => {
    position: [number, number, number];
    target: [number, number, number];
    fov: number;
  } | null;
  getStudioCameraPose: () => {
    position: [number, number, number];
    target: [number, number, number];
    fov: number;
  } | null;
  resetStudioCamera: () => void;
  goToStudioCameraPose: (pose: {
    position: [number, number, number];
    target: [number, number, number];
    fov: number;
  }) => void;
  clearCameraPoseOverride: () => void;
  measureItemBounds: (itemId: string) => {
    min: [number, number, number];
    max: [number, number, number];
    center: [number, number, number];
    size: [number, number, number];
  } | null;
  getItemWorldTransform: (itemId: string) => {
    position: [number, number, number];
    rotationDeg: [number, number, number];
    scale: [number, number, number];
    forwardXZ: [number, number];
  } | null;
  inspectItemPbrChannels: (itemId: string) => StoryPbrChannelPreview[];
  inspectItemPbrMaterials: (itemId: string) => StoryPbrMaterialSlot[];
  getSurfaceHeightBelow: (
    x: number,
    z: number,
    startY?: number,
    excludeItemId?: string
  ) => number;
  measureCharacterPinMetrics: (charId: string) => CharacterPinMetrics;
  getCharacterLimbWorldPos: (
    charId: string,
    pinId: StoryLimbPinId
  ) => [number, number, number] | null;
  captureCharacterRagdollPose: (
    charId: string
  ) => Partial<Record<StoryPuppetPartId, StoryPuppetJointPose>> | null;
  solveSmartSnapJoinPose: (
    charId: string,
    anchorId: StoryContactAnchorId,
    limbChoice?: 'leftHand' | 'rightHand' | 'bothHands' | 'leftFoot' | 'rightFoot',
    opts?: {
      allowMirrorFallback?: boolean;
      actingDelta?: Partial<Record<StoryPuppetPartId, Partial<StoryPuppetJointPose>>>;
      contactSurface?: 'palm' | 'backOfHand' | 'fingertips' | 'footSole' | 'toeTip';
    }
  ) => {
    puppetPatch: Partial<Record<StoryPuppetPartId, Partial<StoryPuppetJointPose>>>;
    handPoses?: Partial<Record<'left' | 'right', StoryHandPose>>;
    usedCustomJoin: boolean;
  } | null;
  joinSmartSnapAnchor: (
    charId: string,
    anchorId: StoryContactAnchorId,
    limbChoice?: 'leftHand' | 'rightHand' | 'bothHands' | 'leftFoot' | 'rightFoot',
    opts?: {
      contactSurface?: 'palm' | 'backOfHand' | 'fingertips' | 'footSole' | 'toeTip';
    }
  ) => boolean;
  captureCustomSmartSnapJoin: (
    charId: string,
    anchorId: StoryContactAnchorId,
    limbChoice?: 'leftHand' | 'rightHand' | 'bothHands' | 'leftFoot' | 'rightFoot'
  ) => StoryCustomSmartSnapJoin[];
  snapBodyMapPinToMesh: (
    charId: string,
    anchorId: StoryContactAnchorId
  ) => RaycastSnapPinResult | null;
  snapBodyMapZoneToMesh: (
    charId: string,
    zoneId: StoryBodyMapZoneId
  ) => Partial<Record<StoryContactAnchorId, RaycastSnapPinResult>>;
  computeAutoGroundOffsetY: (
    charId: string,
    preset: CustomMotionPreset,
    cal?: MotionImportCalibration | null
  ) => number | null;
  bakeMixedMotionPreset: (
    charId: string,
    mixConfig: MotionMixConfig,
    opts: { id: string; name: string; category: MotionLibraryCategory; loop: boolean }
  ) => CustomMotionPreset | null;
  captureThumbnail: () => string | null;
  renderCinemaStill: (
    settings: StoryRenderExportSettings,
    playheadNorm: number
  ) => Promise<StoryStillPreviewResult | null>;
  beginOfflineRenderSession: (settings: StoryRenderExportSettings) => {
    width: number;
    height: number;
    internalWidth: number;
    internalHeight: number;
    clampedByGpu: boolean;
    renderFrame: (options: {
      playheadNorm: number;
      targetCanvas: HTMLCanvasElement;
      durationSec: number;
      dtSec: number;
      samples?: number;
      shutterSpanNorm?: number;
      warmupFrames?: number;
      allowCameraBreath?: boolean;
    }) => Promise<void>;
    dispose: () => void;
  } | null;
  rescanStageSense: () => StageSenseScannedTarget[];
}

export interface StoryViewport3DProps {
  project: GameProject | null;
  currentLevel: GameLevel | null;
  customAssets: CustomAssetMeta[];
  sceneState: StorySceneState;
  syncNonce?: number;
  selectedIds: string[];
  transformTool: StoryTransformTool;
  panMode: boolean;
  viewLocked?: boolean;
  isPlaying: boolean;
  isPreviewMode?: boolean;
  isAnimateMode?: boolean;
  playhead: number;
  speakingTargetId: string | null;
  speakingMouth: Partial<MouthShape> | null;
  speakingMeta?: {
    energy: number;
    headPitchMod: number;
    headYawMod: number;
    headRollMod: number;
    browRaiseMod: number;
  } | null;
  draggingAssetRef: React.MutableRefObject<StoryAssetPreviewTarget | null>;
  viewportActionsRef: React.MutableRefObject<StoryViewportActions | null>;
  initialCameraPose?: StoryWorldBridgeCamera | null;
  onConsumeInitialCameraPose?: () => void;
  onCameraPoseChange?: (pose: StoryWorldBridgeCamera) => void;
  onSelectIds: (ids: string[]) => void;
  selectedWorldScatterId?: string | null;
  onSelectWorldScatter?: (scatterId: string | null) => void;
  onPromoteWorldWaterEcoProp?: (prop: {
    kind: 'cattail' | 'reed' | 'lilypad';
    x: number;
    z: number;
    rotation: number;
    size: number;
  }) => void;
  onUpdateSceneItem: (id: string, patch: Partial<StorySceneItem>) => void;
  onUpdateLight: (id: string, patch: Partial<StoryLightItem>) => void;
  onUpdateLightShaft?: (id: string, patch: Partial<StoryLightShaft>) => void;
  onUpdateCamera: (id: string, patch: Partial<StoryCameraItem>) => void;
  onUpdateStudioCamera?: (pose: {
    position: [number, number, number];
    target: [number, number, number];
    fov: number;
  }) => void;
  onCameraPoseDirtyChange?: (dirty: boolean) => void;
  onUserOrbitStart?: () => void;
  onStatsChange?: (stats: StoryViewportStats) => void;
  viewportStats?: StoryViewportStats;
  sssPaintSession?: StorySssPaintSession | null;
  surfaceMicroPaintSession?: StorySurfaceMicroPaintSession | null;
  viewportNavSpeed?: number;
  orbitCharacterPivot?: boolean;
  selectedCharacterName?: string;
  selectedPuppetPart?: StoryPuppetPartId | null;
  onSelectPuppetPart?: (part: StoryPuppetPartId | null, itemId?: string) => void;
  onUpdatePuppetJoint?: (
    charId: string,
    partId: StoryPuppetPartId,
    pose: Partial<StoryPuppetJointPose>,
    mirrorOpposite?: boolean
  ) => void;
  onBatchUpdatePuppetJoints?: (
    charId: string,
    updates: Partial<Record<StoryPuppetPartId, Partial<StoryPuppetJointPose>>>,
    mirrorOpposite?: boolean,
    ignoreSymmetry?: boolean
  ) => void;
  onUpdateHandPose?: (
    charId: string,
    side: 'left' | 'right' | 'both',
    posePatch: Partial<StoryHandPose>,
    mirrorToOpposite?: boolean,
    options?: { forceKey?: boolean; ignoreSymmetry?: boolean }
  ) => void;
  onToggleLimbPin?: (charId: string, pinId: StoryLimbPinId) => void;
  onSetLimbPinsBatch?: (charId: string, pinIds: StoryLimbPinId[], pinned: boolean) => void;
  onSwapPlantedFoot?: (charId: string) => void;
  onKeyLimbPins?: (charId: string) => void;
  onUnpinAllLimbs?: (charId: string) => void;
  onCaptureRagdollPose?: (charId: string) => void;
  marionetteMode?: boolean;
  onToggleMarionetteMode?: () => void;
  smartSnapPinAdjustActive?: boolean;
  smartSnapPinZone?: StoryBodyMapZoneId | 'all';
  smartSnapPinMirrorPaired?: boolean;
  smartSnapPinPalmPreview?: boolean;
  smartSnapPinSurfaceConform?: boolean;
  orthoLockMode?: StoryOrthoViewLockMode;
  onChangeOrthoLockMode?: (mode: StoryOrthoViewLockMode) => void;
  onSelectSmartSnapAnchor?: (charId: string, anchorId: StoryContactAnchorId) => void;
  onUpdateSmartSnapAnchorOffset?: (
    charId: string,
    anchorId: StoryContactAnchorId,
    offset: [number, number, number] | null,
    mirrorPaired?: boolean,
    normal?: [number, number, number] | null
  ) => void;
  marionetteFullBodyReach?: boolean;
  onToggleMarionetteFullBodyReach?: () => void;
  marionetteOnionMode?: MarionetteOnionMode;
  onCycleMarionetteOnionMode?: () => void;
  marionetteShowTrail?: boolean;
  onToggleMarionetteShowTrail?: () => void;
  onMirrorFullPuppetPose?: (charId: string) => void;
  onCopyPuppetPoseSide?: (
    charId: string,
    fromSide: 'left' | 'right',
    scope?: StoryMirrorSideScope
  ) => void;
  onSmoothPuppetKeyframes?: (charId: string) => void;
  activeCharacterSavedPoseCount?: number;
  onSaveCharacterPose?: (charId: string, name: string) => SavedPosePreset | null;
  onResetCharacterPose?: (charId: string) => void;
  onOpenPosesInAssets?: () => void;
  onDropAssetAt: (asset: StoryAssetPreviewTarget, position: [number, number, number]) => void;
  onCollisionTriggered?: (sourceItemId: string, ruleId: string) => void;
  activePinCharId?: string | null;
  pinClickMode?: StoryPinClickMode;
  selectedPinTarget?: 'none' | 'green' | 'red';
  onSelectPinTarget?: (target: 'none' | 'green' | 'red') => void;
  onUpdatePinPathPlan?: (charId: string, patch: Partial<StoryPinPathPlan>) => void;
  onFinishPinClickMode?: () => void;
  headPuppet?: HeadPuppetSettings;
  headPuppetCharId?: string | null;
  onHeadPuppetViewportClick?: (action: 'start' | 'stop') => void;
  liveDirector?: LiveDirectorConfig;
  liveDirectorCharId?: string | null;
  liveDirectorCountdown?: number | null;
  deformableGround?: DeformableGroundConfig;
  deformableGroundClearNonce?: number;
  unifiedWeather?: UnifiedWeatherConfig;
  liveDirectorActionRequest?: {
    nonce: number;
    action?: LiveDirectorContextActionKind;
    upperBodyOnly?: boolean;
  } | null;
  onLiveDirectorStop?: () => void;
  onLiveDirectorHudUpdate?: (hud: {
    promptText: string;
    promptAccent: string;
    armedCandidate: LiveDirectorProximityCandidate | null;
    phase: string;
    isSeated: boolean;
    sampleCount: number;
  } | null) => void;
  onCommitLiveDirectorTake?: (charId: string, result: LiveDirectorTakeCompileResult) => void;
  previewStoryboardShot?: StoryStoryboardShot | null;
  isPreviewingStoryboardShot?: boolean;
  previewShotProgress?: number;
  previewCompiledScene?: StorySceneState | null;
  previewShotStartNorm?: number;
  previewShotEndNorm?: number;
  springBoneDrawMode?: boolean;
  springBoneDrawSegments?: number;
  selectedSpringChainId?: string | null;
  selectedSpringJointIndex?: number | null;
  springResetNonce?: number;
  onCreateSpringBoneChain?: (
    charId: string,
    jointsLocal: [number, number, number][],
    anchorBinding?: AnchorBoneBinding
  ) => void;
  onSelectSpringBoneChain?: (charId: string, chainId: string) => void;
  onSelectSpringBoneJoint?: (jointIndex: number | null) => void;
  onUpdateSpringBoneJoint?: (
    charId: string,
    chainId: string,
    jointIndex: number,
    nextLocalPos: [number, number, number],
    anchorBinding?: AnchorBoneBinding
  ) => void;
  onCancelSpringBoneDrawMode?: () => void;
  shaftDrawState?: StoryShaftDrawState | null;
  onPickShaftDrawPoint?: (point: [number, number, number]) => void;
  onCancelShaftDraw?: () => void;
  shaftHandleMode?: ShaftHandlePart;
  onChangeShaftHandleMode?: (mode: ShaftHandlePart) => void;
  onChangeTransformTool?: (tool: StoryTransformTool) => void;
  onToggleSoloLight?: (lightId: string) => void;
  onToggleLightIcons?: () => void;
  onCommitHeadPuppetFrames?: (
    charId: string,
    frames: { time: number; faceHeadPose: StoryFaceHeadPose }[]
  ) => void;
  liveFaceCamOpen?: boolean;
  liveFaceCharId?: string | null;
  liveFaceCharName?: string;
  liveFacePlayheadRef?: React.MutableRefObject<number>;
  liveFaceCaptureRef?: React.MutableRefObject<LiveFaceCaptureFrame | null>;
  previewTeethOpenCharId?: string | null;
  previewVisemeTarget?: { characterId?: string; visemeId: string } | null;
  jawCalibrationPreview?: { characterId: string; rawJaw: number } | null;
  liveFaceTuning?: LiveFaceRigTuning;
  liveFaceCalibration?: LiveFaceCalibrationProfile | null;
  liveFaceRecenterNonce?: number;
  onZeroLiveFaceNeutral?: (baselines: Record<string, number>) => void;
  onToggleLiveFaceLowLight?: () => void;
  onSetLiveFaceIsPlaying?: (playing: boolean) => void;
  onCommitLiveFaceFrames?: (
    charId: string,
    frames: RecordedLiveFaceFrame[],
    voiceRecording?: RecordedLiveFaceVoice
  ) => void;
  onCloseLiveFaceCam?: () => void;
  liveFaceReviewTake?: {
    charName: string;
    hasVoice: boolean;
    frameCount: number;
  } | null;
  onPlayLiveFaceReviewTake?: () => void;
  onRetakeLiveFaceTake?: () => void;
  onDismissLiveFaceReviewTake?: () => void;
  storyAnimPreview?: StoryAnimPreviewState | null;
  storyMixPreview?: StoryMixPreviewState | null;
  designerPreview?: StoryDesignerPreviewConfig | null;
  onChangeDesignerSlowMo?: (slowMo: number) => void;
  onToggleDesignerSoloStage?: () => void;
  onExitDesignerPreview?: () => void;
  selectedStageSenseTargetId?: string | null;
  onSelectStageSenseTarget?: (targetId: string) => void;
  onStageSenseTargetsChange?: (targets: StageSenseScannedTarget[]) => void;
  postProcessing?: PostProcessingConfig;
  isPhoneViewport?: boolean;
  mobileForcePortraitFrame?: boolean;
  sceneryBrushActive?: boolean;
  sceneryDomain?: StorySceneryDomainId | null;
  sceneryTool?: ViewportTool;
  sceneryBrush?: TerrainBrush;
  sceneryBrushRadius?: number;
  sceneryEraseActive?: boolean;
  onSceneryTerrainStroke?: (
    x: number,
    z: number,
    radius: number,
    recordUndo: boolean,
    brushOverride?: TerrainBrush
  ) => void;
  onSceneryStrokeBatchCommit?: (
    brush: TerrainBrush,
    points: Array<{ x: number; z: number }>,
    radius: number
  ) => void;
  onSceneryCaveStrokeCommit?: (
    points: Array<{ x: number; z: number; floorY: number; radius: number; height: number }>
  ) => void;
  onSceneryPlaceBuildingAt?: (x: number, y: number, z: number) => void;
  onSceneryEraseBuildingAt?: (x: number, z: number, radius: number) => void;
  onSceneryStrokeEnd?: () => void;
  onCommitMossLichenStroke?: (stroke: MossLichenStroke) => void;
  onEraseMossLichenAt?: (
    point: [number, number, number],
    radius: number,
    recordUndo: boolean
  ) => void;
  onSceneryDragPreviewChange?: (
    state: { dragging: boolean; mode: SceneryPreviewMode; isErasing: boolean } | null
  ) => void;
  onSceneryEraseTargetCountChange?: (count: number) => void;
}

export const TEXTURE_MATERIAL_KEYS = [
  'map',
  'normalMap',
  'roughnessMap',
  'metalnessMap',
  'aoMap',
  'emissiveMap',
  'alphaMap',
  'bumpMap',
  'displacementMap',
  'envMap',
  'lightMap',
  'specularMap',
  'clearcoatMap',
  'clearcoatNormalMap',
  'clearcoatRoughnessMap',
  'sheenColorMap',
  'transmissionMap',
  'thicknessMap',
] as const;

export interface LimbIkChainSpec {
  upperPart: StoryPuppetPartId;
  lowerPart: StoryPuppetPartId;
  endPart: StoryPuppetPartId;
  upperRole: RigBoneRole;
  lowerRole: RigBoneRole;
  endRole: RigBoneRole;
  poleChar: [number, number, number];
}

export const LIMB_IK_CHAINS: Partial<Record<StoryPuppetPartId, LimbIkChainSpec>> = {
  leftHand: {
    upperPart: 'leftArm',
    lowerPart: 'leftLowerArm',
    endPart: 'leftHand',
    upperRole: 'leftUpperArm',
    lowerRole: 'leftLowerArm',
    endRole: 'leftHand',
    poleChar: [0.25, -0.35, -1],
  },
  leftLowerArm: {
    upperPart: 'leftArm',
    lowerPart: 'leftLowerArm',
    endPart: 'leftHand',
    upperRole: 'leftUpperArm',
    lowerRole: 'leftLowerArm',
    endRole: 'leftHand',
    poleChar: [0.25, -0.35, -1],
  },
  rightHand: {
    upperPart: 'rightArm',
    lowerPart: 'rightLowerArm',
    endPart: 'rightHand',
    upperRole: 'rightUpperArm',
    lowerRole: 'rightLowerArm',
    endRole: 'rightHand',
    poleChar: [-0.25, -0.35, -1],
  },
  rightLowerArm: {
    upperPart: 'rightArm',
    lowerPart: 'rightLowerArm',
    endPart: 'rightHand',
    upperRole: 'rightUpperArm',
    lowerRole: 'rightLowerArm',
    endRole: 'rightHand',
    poleChar: [-0.25, -0.35, -1],
  },
  leftFoot: {
    upperPart: 'leftLeg',
    lowerPart: 'leftLowerLeg',
    endPart: 'leftFoot',
    upperRole: 'leftUpperLeg',
    lowerRole: 'leftLowerLeg',
    endRole: 'leftFoot',
    poleChar: [0.05, 0, 1],
  },
  leftLowerLeg: {
    upperPart: 'leftLeg',
    lowerPart: 'leftLowerLeg',
    endPart: 'leftFoot',
    upperRole: 'leftUpperLeg',
    lowerRole: 'leftLowerLeg',
    endRole: 'leftFoot',
    poleChar: [0.05, 0, 1],
  },
  rightFoot: {
    upperPart: 'rightLeg',
    lowerPart: 'rightLowerLeg',
    endPart: 'rightFoot',
    upperRole: 'rightUpperLeg',
    lowerRole: 'rightLowerLeg',
    endRole: 'rightFoot',
    poleChar: [-0.05, 0, 1],
  },
  rightLowerLeg: {
    upperPart: 'rightLeg',
    lowerPart: 'rightLowerLeg',
    endPart: 'rightFoot',
    upperRole: 'rightUpperLeg',
    lowerRole: 'rightLowerLeg',
    endRole: 'rightFoot',
    poleChar: [-0.05, 0, 1],
  },
};

export const AIM_CHILD_ROLES: Partial<Record<StoryPuppetPartId, RigBoneRole>> = {
  leftShoulder: 'leftUpperArm',
  rightShoulder: 'rightUpperArm',
  leftArm: 'leftLowerArm',
  rightArm: 'rightLowerArm',
  leftLeg: 'leftLowerLeg',
  rightLeg: 'rightLowerLeg',
  torso: 'chest',
  chest: 'head',
  neck: 'head',
};
