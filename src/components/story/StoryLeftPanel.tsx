import React, { useEffect, useMemo, useState } from 'react';
import {
  Boxes,
  ChevronLeft,
  Clapperboard,
  Layers,
  Package,
  PersonStanding,
  Sun,
} from 'lucide-react';
import type { MakerStore } from '../../store/useMakerStore';
import type {
  AudioClipMeta,
  CustomMotionPreset,
  MotionActorTarget,
  SavedPosePreset,
  StoryAnimationFormatBadge,
  StoryAnimationLayer,
  StoryAttachJoint,
  StoryBeatMarker,
  StoryHandPose,
  StoryLeftTab,
  StoryLightKind,
  StoryLightRole,
  StoryLimbPinId,
  StoryLookSettings,
  StoryPinPathPlan,
  StoryPuppetJointPose,
  StoryPuppetPartId,
  StorySavedSetPreset,
  StorySceneItem,
  StorySceneState,
  StoryStoryboardDraft,
  StoryTransformTool,
  StoryVoiceSourceKind,
  StoryWorldLocation,
} from '../../types/maker';
import { StoryLayersPanel } from './StoryLayersPanel';
import { BASE_LAYER_ID } from './storyLayerCurveHelpers';
import { useAudioLibrary } from '../../utils/audio/useAudioLibrary';
import { analyzeUploadedAudio, saveAudioRecord } from '../../utils/audio/audioVault';
import { uid } from '../../utils/terrain';
import {
  convertClipToMotionPreset,
  parseMotionAssetFile,
  suggestSlotForMotionClip,
} from '../../three/animation/mixamoMotionImporter';
import { classifyMotionPresetDeterministically } from '../project/motionAiClassifier';
import { PreloadReviewModal } from '../common/PreloadReviewModal';
import {
  cleanSuggestedClipName,
  guessAssetCategoryFromFileName,
  guessMotionCategoryForCandidate,
  stripAssetFileExtension,
  type PreloadCandidateItem,
} from '../../utils/importPreloadReview';
import { EMBOSSED_PANEL_CLASS } from '../world/DrawnWorldIcons';
import type {
  StoryAssetPreviewTarget,
  StoryCameraFramingPreset,
  StoryModifyContext,
  StoryMotionPresetDef,
  StorySceneryDomainId,
} from './storyHelpers';
import type { AssetCategoryTab } from './leftPanel/StoryLeftShared';
import { StoryLeftSceneTab } from './leftPanel/StoryLeftSceneTab';
import { StoryLeftAssetsTab } from './leftPanel/StoryLeftAssetsTab';
import { StoryLeftAnimateTab, type StoryAnimateSubTab } from './leftPanel/StoryLeftAnimateTab';
import type { StoryFaceRegion } from './leftPanel/StoryFaceMannequinPicker';
import type { CharacterPinMetrics, TargetPropBounds } from './storyPinPathPlanner';
import type { StoryActionDesignerId } from './storyActionDesigner';
import type { StoryGestureId } from './storyGestureDesigner';
import type { HeadPuppetSettings } from './rightPanel/StoryRightFaceStudio';
import type { LiveDirectorConfig } from './storyLiveDirector';
import type { DeformableGroundConfig } from '../../three/world/deformableGroundConfig';
import { StoryLeftLookTab, type StoryLookSubTab } from './leftPanel/StoryLeftLookTab';
import { StoryLeftStoryboardTab } from './leftPanel/StoryLeftStoryboardTab';
import type { StageSenseScannedTarget } from './storyStageSense';
import { useStoryToolHelp } from './StoryToolHelpContext';
import type { StoryHelpId } from './storyToolHelp';
import type { StoryMirrorSideScope } from '../../three/story/storyMarionetteRig';

interface StoryLeftPanelProps {
  store: MakerStore;
  activeTab: StoryLeftTab;
  onChangeTab: (tab: StoryLeftTab) => void;
  sceneState: StorySceneState;
  selectedIds: string[];
  modifyContext: StoryModifyContext;
  activeCharacter: StorySceneItem | null;
  transformTool: StoryTransformTool;
  onSelectTransformTool: (tool: StoryTransformTool) => void;
  onSelectAndFocus: (
    id: string,
    kind: 'sceneItem' | 'light' | 'lightShaft' | 'camera',
    shouldFocus?: boolean
  ) => void;
  onSelectLivingElement?: (target: {
    element: 'fish' | 'dragonflies' | 'birds' | 'wind' | 'heroSetPiece';
    id?: string;
    label?: string;
    sub?: string;
    x?: number;
    z?: number;
  }) => void;
  onToggleVisibility: (id: string, kind: 'sceneItem' | 'light' | 'lightShaft' | 'camera') => void;
  onToggleShowCameraIcons?: () => void;
  onToggleShowLightIcons?: () => void;
  onToggleLock: (id: string, kind: 'sceneItem' | 'light' | 'lightShaft' | 'camera') => void;
  onDeleteSceneEntity: (id: string, kind: 'sceneItem' | 'light' | 'lightShaft' | 'camera') => void;
  onDownloadCharacter?: (charItemId: string) => Promise<boolean>;
  onDeleteHeroSetPiece?: (id: string, label?: string) => void;
  onAttachPropToParent: (
    propId: string,
    parentItemId: string | null,
    attachJoint?: StoryAttachJoint
  ) => void;
  onAddLight: (
    kindOrOpts?:
      | StoryLightKind
      | { role?: StoryLightRole; kind?: StoryLightKind; targetItemId?: string | null }
  ) => void;
  onFindOrAddLightRole?: (role: StoryLightRole, targetCharId?: string | null) => void;
  onAddLightShaft?: () => void;
  onAddCamera: () => void;
  onSwitchToCamera: (camId: string) => void;
  onResetStudioCamera?: () => void;
  onGoStudioHome?: () => void;
  onSetStudioHome?: () => void;
  switchLiveOnAdd?: boolean;
  onToggleSwitchLiveOnAdd?: () => void;
  onSelectAsset: (asset: StoryAssetPreviewTarget) => void;
  onAddAssetToScene: (asset: StoryAssetPreviewTarget, position?: [number, number, number]) => void;
  onStartDragAsset: (asset: StoryAssetPreviewTarget) => void;
  onSelectMotionPreset: (preset: StoryMotionPresetDef) => void;
  onOpenActionDesigner?: (opts?: {
    actionId?: StoryActionDesignerId;
    characterId?: string;
    targetPropId?: string | null;
    returnToPinPath?: boolean;
  }) => void;
  onOpenGestureDesigner?: (opts?: {
    gestureId?: StoryGestureId;
    characterId?: string;
  }) => void;
  onOpenHeadPuppeteer?: (characterId?: string) => void;
  headPuppet?: HeadPuppetSettings;
  onOpenLiveDirector?: (characterId?: string) => void;
  liveDirector?: LiveDirectorConfig;
  onOpenWalkDesignerFromPinPath?: (charId: string) => void;
  onOpenActionDesignerFromPinPath?: (
    charId: string,
    opts: { actionId?: StoryActionDesignerId; targetPropId?: string | null }
  ) => void;
  onReorderMotionChain: (fromIdx: number, toIdx: number) => void;
  onRemoveMotionChainStep: (stepId: string) => void;
  onToggleMotionChainLoop: () => void;
  isPlayingChain: boolean;
  onTogglePlayMotionChain: () => void;
  onSelectExpression: (expressionId: string) => void;
  onSelectViseme: (visemeId: string) => void;
  isExpressionPresetMode?: boolean;
  onTurnExpressionOff?: () => void;
  selectedFaceRegion?: StoryFaceRegion | null;
  onSelectFaceRegion?: (region: StoryFaceRegion) => void;
  onOpenVoiceStudio?: (mode: StoryVoiceSourceKind, charId: string) => void;
  onOpenRigFaceStudio?: (section: 'rig' | 'voice', charId?: string) => void;
  onChangeDialogueText: (text: string) => void;
  onChangeSpeechAudioClip: (clipId: string) => void;
  onPreviewSpeech: () => void;
  isSpeakingPreview: boolean;
  onSelectPuppetPart: (part: StoryPuppetPartId | null) => void;
  marionetteMode?: boolean;
  onToggleMarionetteMode?: () => void;
  onTogglePuppetMode: () => void;
  onTogglePuppetSymmetry: () => void;
  onToggleKeepFeetPlanted: () => void;
  onToggleAutoBalance: () => void;
  onResetPuppetPose: () => void;
  onUpdatePuppetJoint?: (
    charId: string,
    partId: StoryPuppetPartId,
    pose: Partial<StoryPuppetJointPose>,
    mirrorOpposite?: boolean
  ) => void;
  onCopyPuppetPoseSide?: (
    charId: string,
    fromSide: 'left' | 'right',
    scope?: StoryMirrorSideScope
  ) => void;
  onResetPuppetJoint?: (charId: string, partId: StoryPuppetPartId) => void;
  onUpdateHandPose?: (
    charId: string,
    side: 'left' | 'right' | 'both',
    pose: Partial<StoryHandPose>,
    mirrorOpposite?: boolean,
    options?: { forceKey?: boolean; ignoreSymmetry?: boolean }
  ) => void;
  onToggleLimbPin?: (charId: string, pinId: StoryLimbPinId) => void;
  onApplyLookPreset: (presetId: string) => void;
  onUpdateLook: (patch: Partial<StoryLookSettings>) => void;
  onUpdateLight?: (id: string, patch: Partial<import('../../types/maker').StoryLightItem>) => void;
  onApplySunPreset?: (azimuthDeg: number, elevationDeg: number) => void;
  onApplyCameraFraming: (preset: StoryCameraFramingPreset) => void;
  onChangeActiveFov: (fov: number) => void;
  activeViewportFov: number;
  onAddBeatAtPlayhead: () => void;
  onJumpToBeat: (beat: StoryBeatMarker) => void;
  onSelectBeat: (beatId: string) => void;
  onSelectAnimLayer: (itemId: string, layerId: string) => void;
  onAddAnimLayer: (itemId: string) => void;
  onDuplicateAnimLayer: (itemId: string, layerId: string) => void;
  onMergeAnimLayerDown: (itemId: string, layerId: string) => void;
  onFlattenAllAnimLayers: (itemId: string) => void;
  onDeleteAnimLayer: (itemId: string, layerId: string) => void;
  onUpdateAnimLayer: (itemId: string, layerId: string, patch: Partial<StoryAnimationLayer>) => void;
  onReorderAnimLayers: (itemId: string, fromUpperIdx: number, toUpperIdx: number) => void;
  savedSets?: StorySavedSetPreset[];
  onSaveStorySet?: (name: string) => void;
  onLoadStorySet?: (setId: string, clearAnimation?: boolean) => void;
  onDeleteStorySet?: (setId: string) => void;
  onResetAnimationKeepSet?: () => void;
  animateSubTab?: StoryAnimateSubTab;
  onChangeAnimateSubTab?: (sub: StoryAnimateSubTab) => void;
  pinClickMode?: 'none' | 'placeRed' | 'addWaypoint' | 'placeThrowTarget' | 'placeClimbStart' | 'placeClimbEnd';
  selectedPinTarget?: 'none' | 'green' | 'red';
  onSelectPinTarget?: (target: 'none' | 'green' | 'red') => void;
  onInitOrUpdatePinPlan?: (charId: string, patch?: Partial<StoryPinPathPlan>) => void;
  onDeletePinPlan?: (charId: string) => void;
  onSetPinClickMode?: (mode: 'none' | 'placeRed' | 'addWaypoint' | 'placeThrowTarget' | 'placeClimbStart' | 'placeClimbEnd') => void;
  onSnapRedToPropTop?: (charId: string, propId: string) => void;
  onMatchRedFrontToCamera?: (charId: string) => void;
  onProcessPinPath?: (charId: string) => void;
  onPreviewSeatContact?: (charId: string) => void;
  measureCharacterPinMetrics?: (charId: string) => CharacterPinMetrics;
  measureItemBounds?: (itemId: string) => TargetPropBounds | null;
  getSurfaceHeightBelow?: (x: number, z: number, startY?: number, excludeId?: string) => number;
  storyboardDraft?: StoryStoryboardDraft;
  selectedStoryboardShotId?: string | null;
  onUpdateStoryboardDraft?: (next: StoryStoryboardDraft) => void;
  onSelectStoryboardShot?: (shotId: string) => void;
  onAndActionStoryboard?: () => void;
  autoStageOnGenerate?: boolean;
  onToggleAutoStageOnGenerate?: () => void;
  onFocusCamLookTimeline?: () => void;
  onOpenMotionChart?: () => void;
  onOpenFullVisualBrowser?: () => void;
  springBoneDrawMode?: boolean;
  springBoneDrawSegments?: number;
  onChangeSpringBoneDrawSegments?: (segments: number) => void;
  onToggleSpringBoneDrawMode?: () => void;
  onSelectSpringBoneChain?: (charId: string, chainId: string) => void;
  onToggleSpringBoneVisibility?: (charId: string, chainId: string) => void;
  onDeleteSpringBoneChain?: (charId: string, chainId: string) => void;
  onCloseSpringBonesSection?: () => void;
  isPickingMixSlotB?: boolean;
  onPickAnimForMixSlotB?: (
    preset: CustomMotionPreset,
    formatBadge: StoryAnimationFormatBadge,
    sourceAssetId?: string
  ) => void;
  lookSubTab?: StoryLookSubTab;
  onChangeLookSubTab?: (tab: StoryLookSubTab) => void;
  onSelectSceneryDomain?: (domain: StorySceneryDomainId) => void;
  onToggleWorldSet?: (worldImported: boolean) => void;
  deformableGround?: DeformableGroundConfig;
  onChangeDeformableGround?: (patch: Partial<DeformableGroundConfig>) => void;
  onClearDeformableGround?: () => void;
  onOpenFullWorldBuilder?: () => void;
  storyWorlds?: StoryWorldLocation[];
  activeStoryWorldId?: string;
  onSwitchStoryWorld?: (worldId: string) => void;
  onOpenWorldCreator?: (mode: 'editActive' | 'createNew') => void;
  onDeleteStoryWorld?: (worldId: string) => void;
  onAddWorldCutAtPlayhead?: (transition?: 'cut' | 'dissolve') => void;
  onResetNigelHome?: () => void;
  onOpenSunShadows?: () => void;
  onOpenSkyAtmosphere?: () => void;
  onOpenPanoramaVista?: () => void;
  onOpenPostFx?: () => void;
  onOpenCameraFraming?: () => void;
  openPosesInAssetsNonce?: number;
  savedPoseVersion?: number;
  onSaveCharacterPose?: (charId: string, name: string) => SavedPosePreset | null;
  onApplySavedCharacterPose?: (
    charId: string,
    pose: SavedPosePreset,
    opts?: { mirror?: boolean }
  ) => void;
  onOverwriteSavedCharacterPose?: (charId: string, poseId: string) => SavedPosePreset | null;
  onDeleteSavedPoseByTarget?: (actorTarget: MotionActorTarget, poseId: string) => void;
  stageSenseTargets?: StageSenseScannedTarget[];
  mobileDrawerMode?: boolean;
  isOpen?: boolean;
  onOpenChange?: (open: boolean) => void;
}

const LEFT_TABS: {
  id: StoryLeftTab;
  label: string;
  fullLabel: string;
  helpId: StoryHelpId;
  icon: React.FC<{ size?: number; strokeWidth?: number; className?: string }>;
}[] = [
  { id: 'scene', label: 'Scene', fullLabel: 'Scene Outliner', helpId: 'tabScene', icon: Boxes },
  { id: 'assets', label: 'Assets', fullLabel: 'Assets Library', helpId: 'tabAssets', icon: Package },
  { id: 'animate', label: 'Anim', fullLabel: 'Animation & Pose', helpId: 'tabAnimate', icon: PersonStanding },
  { id: 'layers', label: 'Layers', fullLabel: 'Animation Layers', helpId: 'tabLayers', icon: Layers },
  { id: 'look', label: 'Look', fullLabel: 'Lighting & Look', helpId: 'tabLook', icon: Sun },
  { id: 'storyboard', label: 'Board', fullLabel: 'Storyboard', helpId: 'tabBoard', icon: Clapperboard },
];

export const StoryLeftPanel: React.FC<StoryLeftPanelProps> = ({
  store,
  activeTab,
  onChangeTab,
  sceneState,
  selectedIds,
  modifyContext,
  activeCharacter,
  transformTool: _transformTool,
  onSelectTransformTool: _onSelectTransformTool,
  onSelectAndFocus,
  onSelectLivingElement,
  onToggleVisibility,
  onToggleShowCameraIcons,
  onToggleShowLightIcons,
  onToggleLock,
  onDeleteSceneEntity,
  onDownloadCharacter,
  onDeleteHeroSetPiece,
  onAttachPropToParent,
  onAddLight,
  onFindOrAddLightRole,
  onAddLightShaft,
  onAddCamera,
  onSwitchToCamera,
  onResetStudioCamera,
  onGoStudioHome,
  onSetStudioHome,
  switchLiveOnAdd = false,
  onToggleSwitchLiveOnAdd,
  onSelectAsset,
  onAddAssetToScene,
  onStartDragAsset,
  onSelectMotionPreset,
  onOpenActionDesigner,
  onOpenGestureDesigner,
  onOpenHeadPuppeteer,
  headPuppet,
  onOpenLiveDirector,
  liveDirector,
  onOpenWalkDesignerFromPinPath,
  onOpenActionDesignerFromPinPath,
  onReorderMotionChain,
  onRemoveMotionChainStep,
  onToggleMotionChainLoop,
  isPlayingChain,
  onTogglePlayMotionChain,
  onSelectExpression,
  onSelectViseme,
  isExpressionPresetMode,
  onTurnExpressionOff,
  selectedFaceRegion,
  onSelectFaceRegion,
  onOpenVoiceStudio,
  onOpenRigFaceStudio,
  onChangeDialogueText,
  onChangeSpeechAudioClip,
  onPreviewSpeech,
  isSpeakingPreview,
  onSelectPuppetPart,
  marionetteMode = false,
  onToggleMarionetteMode,
  onTogglePuppetMode,
  onTogglePuppetSymmetry,
  onToggleKeepFeetPlanted,
  onToggleAutoBalance,
  onResetPuppetPose,
  onUpdatePuppetJoint,
  onCopyPuppetPoseSide,
  onResetPuppetJoint,
  onUpdateHandPose,
  onToggleLimbPin,
  onApplyLookPreset,
  onUpdateLook,
  onUpdateLight,
  onApplySunPreset,
  onApplyCameraFraming,
  onChangeActiveFov,
  activeViewportFov,
  onAddBeatAtPlayhead,
  onJumpToBeat,
  onSelectBeat,
  onSelectAnimLayer,
  onAddAnimLayer,
  onDuplicateAnimLayer,
  onMergeAnimLayerDown,
  onFlattenAllAnimLayers,
  onDeleteAnimLayer,
  onUpdateAnimLayer,
  onReorderAnimLayers,
  savedSets,
  onSaveStorySet,
  onLoadStorySet,
  onDeleteStorySet,
  onResetAnimationKeepSet,
  animateSubTab,
  onChangeAnimateSubTab,
  pinClickMode,
  selectedPinTarget,
  onSelectPinTarget,
  onInitOrUpdatePinPlan,
  onDeletePinPlan,
  onSetPinClickMode,
  onSnapRedToPropTop,
  onMatchRedFrontToCamera,
  onProcessPinPath,
  onPreviewSeatContact,
  measureCharacterPinMetrics,
  measureItemBounds,
  getSurfaceHeightBelow,
  storyboardDraft,
  selectedStoryboardShotId = null,
  onUpdateStoryboardDraft,
  onSelectStoryboardShot,
  onAndActionStoryboard,
  autoStageOnGenerate = true,
  onToggleAutoStageOnGenerate,
  onFocusCamLookTimeline,
  onOpenMotionChart,
  onOpenFullVisualBrowser,
  springBoneDrawMode,
  springBoneDrawSegments,
  onChangeSpringBoneDrawSegments,
  onToggleSpringBoneDrawMode,
  onSelectSpringBoneChain,
  onToggleSpringBoneVisibility,
  onDeleteSpringBoneChain,
  onCloseSpringBonesSection,
  isPickingMixSlotB = false,
  onPickAnimForMixSlotB,
  lookSubTab = 'scenery',
  onChangeLookSubTab,
  onSelectSceneryDomain,
  onToggleWorldSet,
  deformableGround,
  onChangeDeformableGround,
  onClearDeformableGround,
  onOpenFullWorldBuilder,
  storyWorlds,
  activeStoryWorldId,
  onSwitchStoryWorld,
  onOpenWorldCreator,
  onDeleteStoryWorld,
  onAddWorldCutAtPlayhead,
  onResetNigelHome,
  onOpenSunShadows,
  onOpenSkyAtmosphere,
  onOpenPanoramaVista,
  onOpenPostFx,
  onOpenCameraFraming,
  stageSenseTargets = [],
  openPosesInAssetsNonce = 0,
  savedPoseVersion = 0,
  onSaveCharacterPose,
  onApplySavedCharacterPose,
  onOverwriteSavedCharacterPose,
  onDeleteSavedPoseByTarget,
  mobileDrawerMode = false,
  isOpen = false,
  onOpenChange,
}) => {
  const { showTips, hoverBind } = useStoryToolHelp();
  const { clips: audioClips } = useAudioLibrary();
  const [assetTab, setAssetTab] = useState<AssetCategoryTab>('all');
  const [importStatus, setImportStatus] = useState<string | null>(null);

  useEffect(() => {
    if (openPosesInAssetsNonce > 0) {
      setAssetTab('animation');
    }
  }, [openPosesInAssetsNonce]);

  type StoryLeftPreloadPayload =
    | { fileKind: 'zip'; file: File }
    | { fileKind: 'glb'; file: File }
    | {
        fileKind: 'embeddedClip';
        source: Awaited<ReturnType<typeof parseMotionAssetFile>>;
        clipIndex: number;
        fileName: string;
      }
    | { fileKind: 'audio'; file: File; tieToSpeech: boolean };

  const [pendingFilePreload, setPendingFilePreload] = useState<
    PreloadCandidateItem<StoryLeftPreloadPayload>[] | null
  >(null);
  const [committingFilePreload, setCommittingFilePreload] = useState(false);

  const handleImportFiles = async (files: FileList | null, tieToSpeech = false) => {
    if (!files || files.length === 0) return;
    setImportStatus('Scanning files...');
    try {
      const candidates: PreloadCandidateItem<StoryLeftPreloadPayload>[] = [];
      let unsupportedCount = 0;

      for (const file of Array.from(files)) {
        const lower = file.name.toLowerCase();
        if (lower.endsWith('.zip')) {
          candidates.push({
            id: `zip_${candidates.length}`,
            kind: 'character',
            selected: true,
            name: stripAssetFileExtension(file.name) || 'Character',
            originalName: file.name,
            detail: 'Character package (.zip)',
            byteSize: file.size,
            payload: { fileKind: 'zip', file },
          });
        } else if (lower.endsWith('.glb') || lower.endsWith('.gltf')) {
          const guessedCat = guessAssetCategoryFromFileName(file.name, 'prop');
          candidates.push({
            id: `glb_${candidates.length}`,
            kind: 'asset3d',
            selected: true,
            name: stripAssetFileExtension(file.name) || '3D Asset',
            originalName: file.name,
            detail: '3D Model',
            assetCategory: guessedCat,
            byteSize: file.size,
            payload: { fileKind: 'glb', file },
          });
          // Also inspect embedded animation clips so user can pick & rename them (opt-in)
          try {
            const parsed = await parseMotionAssetFile(file);
            if (parsed.clips.length > 0) {
              parsed.clips.forEach((rawClip, ci) => {
                const base =
                  rawClip.name && !/^mixamo\.com$/i.test(rawClip.name.trim())
                    ? rawClip.name
                    : `${stripAssetFileExtension(file.name)} Clip ${ci + 1}`;
                const suggested = cleanSuggestedClipName(base);
                const slot = suggestSlotForMotionClip(suggested);
                candidates.push({
                  id: `glbclip_${candidates.length}_${ci}`,
                  kind: 'motion',
                  selected: false,
                  name: suggested,
                  originalName: rawClip.name || file.name,
                  detail: `Embedded clip in ${file.name}`,
                  slot,
                  motionCategory: guessMotionCategoryForCandidate(slot, suggested),
                  loop: slot === 'walk' || slot === 'run' || slot === 'idle',
                  durationSec: rawClip.duration,
                  payload: {
                    fileKind: 'embeddedClip',
                    source: parsed,
                    clipIndex: ci,
                    fileName: file.name,
                  },
                });
              });
            }
          } catch {
            // Non-rigged static GLB has no extractable clips
          }
        } else if (/\.(mp3|wav|ogg|m4a|webm)$/i.test(lower) || file.type.startsWith('audio/')) {
          candidates.push({
            id: `audio_${candidates.length}`,
            kind: 'audio',
            selected: true,
            name: stripAssetFileExtension(file.name) || 'Audio Clip',
            originalName: file.name,
            detail: tieToSpeech ? 'Links to speech track' : 'Audio file',
            audioKind: tieToSpeech ? 'voice' : 'sfx',
            byteSize: file.size,
            payload: { fileKind: 'audio', file, tieToSpeech },
          });
        } else {
          unsupportedCount++;
        }
      }

      if (candidates.length > 0) {
        setPendingFilePreload(candidates);
        setImportStatus(null);
      } else if (unsupportedCount > 0) {
        setImportStatus('Unsupported file. Use .character.zip, .glb, .gltf, .mp3, .wav, or .ogg.');
      }
    } catch (err) {
      setImportStatus(err instanceof Error ? err.message : 'Import failed');
    }
  };

  const handleConfirmFilePreload = async (
    selectedItems: PreloadCandidateItem<StoryLeftPreloadPayload>[]
  ) => {
    if (selectedItems.length === 0) {
      setPendingFilePreload(null);
      return;
    }
    setCommittingFilePreload(true);
    setImportStatus('Importing selected files...');
    try {
      let count = 0;
      let lastLabel = '';
      const activeActorTarget = activeCharacter?.actorTarget;
      const targetMeta =
        activeActorTarget?.kind === 'customAsset'
          ? store.customAssets.find((a) => a.id === activeActorTarget.assetId)
          : undefined;
      const actorTarget: MotionActorTarget = activeActorTarget ?? {
        kind: 'standardHumanoid',
        category: 'hero',
        label: 'Standard Humanoid',
      };

      for (const item of selectedItems) {
        const p = item.payload;
        if (p.fileKind === 'zip') {
          const meta = await store.importSavedCharacterZip(p.file, {
            replaceExisting: true,
            nameOverride: item.name,
          });
          lastLabel = meta.name;
          count++;
        } else if (p.fileKind === 'glb') {
          const cat = item.assetCategory ?? 'prop';
          const meta = await store.uploadCustomGlb(p.file, cat, {
            nameOverride: item.name,
            categoryOverride: cat,
          });
          lastLabel = meta.name;
          count++;
        } else if (p.fileKind === 'embeddedClip') {
          const slot = item.slot ?? suggestSlotForMotionClip(item.name);
          const result = convertClipToMotionPreset({
            source: p.source,
            clipIndex: p.clipIndex,
            name: item.name,
            slot,
            loop: item.loop,
            universalLibrary: true,
            autoCategorize: true,
            targetRig: targetMeta?.rigSettings ?? null,
          });
          const classified = classifyMotionPresetDeterministically({
            ...result.preset,
            name: item.name,
            slot,
            category: item.motionCategory ?? result.preset.category,
            ...(item.loop !== undefined ? { loop: item.loop } : {}),
          });
          await store.saveUniversalMotionPreset(classified, actorTarget, targetMeta);
          lastLabel = classified.name;
          count++;
        } else if (p.fileKind === 'audio') {
          const buf = await p.file.arrayBuffer();
          const info = await analyzeUploadedAudio(buf, p.file.type || 'audio/mpeg');
          const clipId = `audio_${uid()}`;
          const meta: AudioClipMeta = {
            id: clipId,
            name: item.name,
            kind: item.audioKind ?? (p.tieToSpeech ? 'voice' : 'sfx'),
            category: 'custom',
            source: 'uploaded',
            mimeType: p.file.type || 'audio/mpeg',
            byteSize: buf.byteLength,
            durationSec: info.durationSec || 1.5,
            loop: false,
            waveformPeaks: info.peaks,
            createdAt: new Date().toISOString(),
          };
          await saveAudioRecord(meta, buf, true);
          if (p.tieToSpeech) {
            onChangeSpeechAudioClip(clipId);
          }
          lastLabel = meta.name;
          count++;
        }
      }

      setPendingFilePreload(null);
      if (count === 1) {
        setImportStatus(`Imported ${lastLabel}`);
      } else if (count > 1) {
        setImportStatus(`Imported ${count} items`);
      }
    } catch (err) {
      setImportStatus(err instanceof Error ? err.message : 'Import failed');
    } finally {
      setCommittingFilePreload(false);
    }
  };

  const layerTargetItem = useMemo(() => {
    const picked = selectedIds
      .map((id) => sceneState.items.find((i) => i.id === id))
      .find((i) => i && i.kind !== 'audio');
    return picked ?? activeCharacter ?? null;
  }, [selectedIds, sceneState.items, activeCharacter]);

  const activeTabMeta = LEFT_TABS.find((t) => t.id === activeTab) ?? LEFT_TABS[0];
  const ActiveTabIcon = activeTabMeta.icon;

  const panelBody = (
    <div className="relative flex-1 min-h-0 flex flex-col overflow-hidden bg-[#DDE6DC] dark:bg-[#1E2C23]">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 z-20 shadow-[inset_4px_5px_12px_rgba(0,0,0,0.14),inset_-2px_-2px_6px_rgba(255,255,255,0.28)] dark:shadow-[inset_5px_6px_14px_rgba(0,0,0,0.62),inset_-1px_-1px_0_rgba(155,194,172,0.08)]"
      />
      <div className="story-inset-well flex-1 min-h-0 overflow-y-auto maker-scroll p-3 space-y-4 relative z-10">
        {activeTab === 'scene' && (
          <StoryLeftSceneTab
            sceneState={sceneState}
            currentLevel={store.currentLevel}
            selectedIds={selectedIds}
            modifyContext={modifyContext}
            onChangeTab={onChangeTab}
            onChangeAssetTab={setAssetTab}
            onSelectAndFocus={onSelectAndFocus}
            onSelectLivingElement={onSelectLivingElement}
            onToggleVisibility={onToggleVisibility}
            onToggleShowCameraIcons={onToggleShowCameraIcons}
            onToggleShowLightIcons={onToggleShowLightIcons}
            onToggleLock={onToggleLock}
            onDeleteSceneEntity={onDeleteSceneEntity}
            onDownloadCharacter={onDownloadCharacter}
            onDeleteHeroSetPiece={onDeleteHeroSetPiece}
            onAttachPropToParent={onAttachPropToParent}
            onAddLight={onAddLight}
            onFindOrAddLightRole={onFindOrAddLightRole}
            onAddLightShaft={onAddLightShaft}
            onAddCamera={onAddCamera}
            onSwitchToCamera={onSwitchToCamera}
            onResetStudioCamera={onResetStudioCamera}
            onGoStudioHome={onGoStudioHome}
            onSetStudioHome={onSetStudioHome}
            switchLiveOnAdd={switchLiveOnAdd}
            onToggleSwitchLiveOnAdd={onToggleSwitchLiveOnAdd}
            onAddBeatAtPlayhead={onAddBeatAtPlayhead}
            onJumpToBeat={onJumpToBeat}
            onSelectBeat={onSelectBeat}
            savedSets={savedSets}
            onSaveStorySet={onSaveStorySet}
            onLoadStorySet={onLoadStorySet}
            onDeleteStorySet={onDeleteStorySet}
            onResetAnimationKeepSet={onResetAnimationKeepSet}
            onToggleSoloLight={(lightId) => {
              const turningOn = sceneState.look.soloLightId !== lightId;
              const target = sceneState.lights.find((l) => l.id === lightId);
              if (turningOn && target && !target.visible && onUpdateLight) {
                onUpdateLight(lightId, { visible: true });
              }
              onUpdateLook({
                soloLightId: turningOn ? lightId : null,
              });
            }}
            storyWorlds={storyWorlds}
            activeStoryWorldId={activeStoryWorldId}
            onSwitchStoryWorld={onSwitchStoryWorld}
            onOpenWorldCreator={onOpenWorldCreator}
            onDeleteStoryWorld={onDeleteStoryWorld}
            onAddWorldCutAtPlayhead={onAddWorldCutAtPlayhead}
            onResetNigelHome={onResetNigelHome}
          />
        )}

        {activeTab === 'assets' && (
          <StoryLeftAssetsTab
            store={store}
            audioClips={audioClips}
            activeCharacter={activeCharacter}
            assetTab={assetTab}
            onChangeAssetTab={setAssetTab}
            modifyContext={modifyContext}
            importStatus={importStatus}
            onImportFiles={handleImportFiles}
            onSelectAsset={onSelectAsset}
            onAddAssetToScene={onAddAssetToScene}
            onStartDragAsset={onStartDragAsset}
            isPickingMixSlotB={isPickingMixSlotB}
            onPickAnimForMixSlotB={onPickAnimForMixSlotB}
            onOpenFullVisualBrowser={onOpenFullVisualBrowser}
            openPosesInAssetsNonce={openPosesInAssetsNonce}
            savedPoseVersion={savedPoseVersion}
            onSaveCharacterPose={onSaveCharacterPose}
            onApplySavedCharacterPose={onApplySavedCharacterPose}
            onOverwriteSavedCharacterPose={onOverwriteSavedCharacterPose}
            onDeleteSavedPoseByTarget={onDeleteSavedPoseByTarget}
          />
        )}

        {activeTab === 'animate' && (
          <StoryLeftAnimateTab
            sceneState={sceneState}
            activeCharacter={activeCharacter}
            modifyContext={modifyContext}
            audioClips={audioClips}
            animateSubTab={animateSubTab}
            onChangeAnimateSubTab={onChangeAnimateSubTab}
            onImportFiles={handleImportFiles}
            onSelectMotionPreset={onSelectMotionPreset}
            onOpenActionDesigner={onOpenActionDesigner}
            onOpenGestureDesigner={onOpenGestureDesigner}
            onOpenHeadPuppeteer={onOpenHeadPuppeteer}
            headPuppet={headPuppet}
            onOpenLiveDirector={onOpenLiveDirector}
            liveDirector={liveDirector}
            onOpenWalkDesignerFromPinPath={onOpenWalkDesignerFromPinPath}
            onOpenActionDesignerFromPinPath={onOpenActionDesignerFromPinPath}
            onReorderMotionChain={onReorderMotionChain}
            onRemoveMotionChainStep={onRemoveMotionChainStep}
            onToggleMotionChainLoop={onToggleMotionChainLoop}
            isPlayingChain={isPlayingChain}
            onTogglePlayMotionChain={onTogglePlayMotionChain}
            onSelectExpression={onSelectExpression}
            onSelectViseme={onSelectViseme}
            isExpressionPresetMode={isExpressionPresetMode}
            onTurnExpressionOff={onTurnExpressionOff}
            selectedFaceRegion={selectedFaceRegion}
            onSelectFaceRegion={onSelectFaceRegion}
            onOpenVoiceStudio={onOpenVoiceStudio}
            onOpenRigFaceStudio={onOpenRigFaceStudio}
            onSelectCharacterForVoice={(charId) => onSelectAndFocus(charId, 'sceneItem', false)}
            onChangeDialogueText={onChangeDialogueText}
            onChangeSpeechAudioClip={onChangeSpeechAudioClip}
            onPreviewSpeech={onPreviewSpeech}
            isSpeakingPreview={isSpeakingPreview}
            onSelectPuppetPart={onSelectPuppetPart}
            marionetteMode={marionetteMode}
            onToggleMarionetteMode={onToggleMarionetteMode}
            onTogglePuppetMode={onTogglePuppetMode}
            onTogglePuppetSymmetry={onTogglePuppetSymmetry}
            onToggleKeepFeetPlanted={onToggleKeepFeetPlanted}
            onToggleAutoBalance={onToggleAutoBalance}
            onResetPuppetPose={onResetPuppetPose}
            onUpdatePuppetJoint={onUpdatePuppetJoint}
            onCopyPuppetPoseSide={onCopyPuppetPoseSide}
            onResetPuppetJoint={onResetPuppetJoint}
            onUpdateHandPose={onUpdateHandPose}
            onToggleLimbPin={onToggleLimbPin}
            pinClickMode={pinClickMode}
            selectedPinTarget={selectedPinTarget}
            onSelectPinTarget={onSelectPinTarget}
            onInitOrUpdatePinPlan={onInitOrUpdatePinPlan}
            onDeletePinPlan={onDeletePinPlan}
            onSetPinClickMode={onSetPinClickMode}
            onSnapRedToPropTop={onSnapRedToPropTop}
            onMatchRedFrontToCamera={onMatchRedFrontToCamera}
            onProcessPinPath={onProcessPinPath}
            onPreviewSeatContact={onPreviewSeatContact}
            measureCharacterPinMetrics={measureCharacterPinMetrics}
            measureItemBounds={measureItemBounds}
            getSurfaceHeightBelow={getSurfaceHeightBelow}
            springBoneDrawMode={springBoneDrawMode}
            springBoneDrawSegments={springBoneDrawSegments}
            onChangeSpringBoneDrawSegments={onChangeSpringBoneDrawSegments}
            onToggleSpringBoneDrawMode={onToggleSpringBoneDrawMode}
            onSelectSpringBoneChain={onSelectSpringBoneChain}
            onToggleSpringBoneVisibility={onToggleSpringBoneVisibility}
            onDeleteSpringBoneChain={onDeleteSpringBoneChain}
            onCloseSpringBonesSection={onCloseSpringBonesSection}
            stageSenseTargets={stageSenseTargets}
          />
        )}

        {activeTab === 'layers' && (
          <StoryLayersPanel
            targetItem={layerTargetItem}
            selectedLayerId={
              modifyContext?.kind === 'animLayer' &&
              modifyContext.itemId === layerTargetItem?.id
                ? modifyContext.layerId
                : layerTargetItem?.activeLayerId ?? BASE_LAYER_ID
            }
            onSelectLayer={onSelectAnimLayer}
            onAddLayer={onAddAnimLayer}
            onDuplicateLayer={onDuplicateAnimLayer}
            onMergeLayerDown={onMergeAnimLayerDown}
            onFlattenAllLayers={onFlattenAllAnimLayers}
            onDeleteLayer={onDeleteAnimLayer}
            onUpdateLayer={onUpdateAnimLayer}
            onReorderLayers={onReorderAnimLayers}
          />
        )}

        {activeTab === 'look' && (
          <StoryLeftLookTab
            store={store}
            sceneState={sceneState}
            activeViewportFov={activeViewportFov}
            lookSubTab={lookSubTab}
            onChangeLookSubTab={(tab) => onChangeLookSubTab?.(tab)}
            activeSceneryDomain={
              modifyContext?.kind === 'worldScenery' ? modifyContext.domain : null
            }
            onSelectSceneryDomain={(dom) => onSelectSceneryDomain?.(dom)}
            onToggleWorldSet={(w) => onToggleWorldSet?.(w)}
            deformableGround={deformableGround}
            onChangeDeformableGround={onChangeDeformableGround}
            onClearDeformableGround={onClearDeformableGround}
            onOpenFullWorldBuilder={() => onOpenFullWorldBuilder?.()}
            isSunShadowsOpen={modifyContext?.kind === 'sunShadows'}
            onOpenSunShadows={onOpenSunShadows}
            isSkyAtmosphereOpen={modifyContext?.kind === 'skyAtmosphere'}
            onOpenSkyAtmosphere={onOpenSkyAtmosphere}
            isPanoramaVistaOpen={modifyContext?.kind === 'panoramaVista'}
            onOpenPanoramaVista={onOpenPanoramaVista}
            isPostFxOpen={modifyContext?.kind === 'postFx'}
            onOpenPostFx={onOpenPostFx}
            isCameraFramingOpen={modifyContext?.kind === 'cameraFraming'}
            onOpenCameraFraming={onOpenCameraFraming}
            onApplyLookPreset={onApplyLookPreset}
            onUpdateLook={onUpdateLook}
          />
        )}

        {activeTab === 'storyboard' && storyboardDraft && onUpdateStoryboardDraft && onSelectStoryboardShot && onAndActionStoryboard && (
          <StoryLeftStoryboardTab
            sceneState={sceneState}
            draft={storyboardDraft}
            selectedShotId={selectedStoryboardShotId}
            onUpdateDraft={onUpdateStoryboardDraft}
            onSelectShot={onSelectStoryboardShot}
            onAndAction={onAndActionStoryboard}
            autoStageOnGenerate={autoStageOnGenerate}
            onToggleAutoStageOnGenerate={onToggleAutoStageOnGenerate}
            onFocusCamLookTimeline={onFocusCamLookTimeline}
            coreMotionBindings={store.currentProject?.coreMotionBindings}
            customMotionLibrary={store.currentProject?.customMotionLibrary}
            onOpenMotionChart={onOpenMotionChart}
            stageSenseTargets={stageSenseTargets}
          />
        )}
      </div>
    </div>
  );

  const preloadModal = pendingFilePreload ? (
    <PreloadReviewModal
      open
      title="Review Files Before Import"
      subtitle="Choose which assets, audio clips, or embedded animations to load and rename or recategorize them first."
      items={pendingFilePreload}
      busy={committingFilePreload}
      confirmLabel="Import Selected"
      onCancel={() => setPendingFilePreload(null)}
      onConfirm={handleConfirmFilePreload}
    />
  ) : null;

  if (mobileDrawerMode) {
    return (
      <>
        <aside
          aria-label="Story Left Studio Dock"
          data-ai-dock-anchor="left-panel"
          className={`w-full flex-1 h-full min-h-0 flex flex-col rounded-2xl overflow-hidden ${EMBOSSED_PANEL_CLASS}`}
        >
          <div
            role="tablist"
            aria-label="Story Studio Sections"
            className="relative z-20 shrink-0 p-1.5 bg-[#E7ECE5] dark:bg-[#0E110F] border-b border-[#BAC4BB] dark:border-[#2C352F] shadow-[0_2px_6px_rgba(0,0,0,0.08)] dark:shadow-[0_3px_8px_rgba(0,0,0,0.45)] grid grid-cols-6 gap-1"
          >
            {LEFT_TABS.map((tab) => {
              const active = activeTab === tab.id;
              const Icon = tab.icon;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  aria-label={tab.fullLabel}
                  title={showTips ? undefined : tab.fullLabel}
                  onClick={() => onChangeTab(tab.id)}
                  {...hoverBind(tab.helpId)}
                  className={`py-1.5 px-1 rounded-xl border-2 flex flex-col items-center justify-center gap-0.5 text-[9.5px] leading-none tracking-tight uppercase whitespace-nowrap transition-all active:translate-y-[0.5px] ${
                    active
                      ? 'bg-[#DEC37E] hover:bg-[#E5CC8D] border-[#5A8770] dark:border-[#7FA992] text-[#1B1D19] font-black tracking-wide shadow-[inset_0_1px_0_rgba(255,255,255,0.58),inset_0_-1.5px_0_rgba(122,96,30,0.28),0_1.5px_2px_rgba(0,0,0,0.2)]'
                      : 'bg-[#E2E7E0] dark:bg-[#191E1B] hover:bg-[#EAEFE8] dark:hover:bg-[#212824] border-[#5A8770] dark:border-[#7FA992] text-slate-700 dark:text-[#CDD4CE] font-extrabold shadow-[inset_0_1px_0_rgba(255,255,255,0.5),inset_0_-1px_0_rgba(0,0,0,0.11),0_1px_2px_rgba(0,0,0,0.12)] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.07),inset_0_-1px_0_rgba(0,0,0,0.4),0_1px_2px_rgba(0,0,0,0.25)]'
                  }`}
                >
                  <Icon size={16} strokeWidth={active ? 2.6 : 2.3} className="shrink-0" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>
          {panelBody}
        </aside>
        {preloadModal}
      </>
    );
  }

  return (
    <>
      <div className="pointer-events-none absolute inset-y-0 left-0 z-30 flex items-stretch">
        <div
          className={`flex items-stretch h-full transition-transform duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] motion-reduce:transition-none will-change-transform ${
            isOpen ? 'translate-x-0' : '-translate-x-[calc(100%-46px)]'
          }`}
        >
          {/* Sliding Panel Drawer */}
          <aside
            aria-label="Story Left Studio Dock"
            aria-hidden={!isOpen}
            data-ai-dock-anchor={isOpen ? 'left-panel' : undefined}
            className={`relative z-10 w-[310px] xl:w-[336px] shrink-0 h-full min-h-0 flex flex-col rounded-r-2xl overflow-hidden border-l-0 ${EMBOSSED_PANEL_CLASS} transition-shadow duration-200 ${
              isOpen
                ? 'pointer-events-auto shadow-[10px_0_32px_rgba(0,0,0,0.34)]'
                : 'pointer-events-none shadow-none'
            }`}
          >
            {/* Full-width Clickable Top Header to Slide Panel Back In */}
            <button
              type="button"
              onClick={() => onOpenChange?.(false)}
              aria-label={`Hide ${activeTabMeta.fullLabel} panel`}
              title="Click to slide panel back in"
              tabIndex={isOpen ? 0 : -1}
              className="group relative z-20 shrink-0 w-full px-3.5 py-2.5 flex items-center justify-between gap-2.5 bg-[#E7ECE5] dark:bg-[#0E110F] hover:bg-[#DCE3D9] dark:hover:bg-[#171D19] border-b border-[#BAC4BB] dark:border-[#2C352F] shadow-[0_2px_6px_rgba(0,0,0,0.08)] dark:shadow-[0_3px_8px_rgba(0,0,0,0.45)] text-left transition-colors duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#DEC37E]"
            >
              <span className="flex items-center gap-2.5 min-w-0">
                <span className="w-7 h-7 rounded-lg flex items-center justify-center shrink-0 bg-[#DEC37E] border border-[#9B854B]/75 text-[#1B1D19] shadow-[inset_0_1px_0_rgba(255,255,255,0.58)]">
                  <ActiveTabIcon size={15} strokeWidth={2.5} />
                </span>
                <span className="flex flex-col min-w-0">
                  <span className="text-[12px] font-black tracking-wide uppercase text-slate-900 dark:text-[#EEF2EC] truncate leading-tight">
                    {activeTabMeta.fullLabel}
                  </span>
                  <span className="text-[10px] font-medium text-slate-500 dark:text-[#8E9B92] leading-tight group-hover:text-slate-700 dark:group-hover:text-[#B8C5BC] transition-colors">
                    Click to tuck away
                  </span>
                </span>
              </span>
              <span className="shrink-0 w-7 h-7 rounded-lg flex items-center justify-center border border-[#BAC4BB]/70 dark:border-[#2C352F] bg-white/40 dark:bg-[#1A201C] text-slate-600 dark:text-[#A9B7AD] group-hover:text-slate-900 dark:group-hover:text-[#DEC37E] group-hover:border-[#9B854B]/60 transition-colors">
                <ChevronLeft
                  size={16}
                  strokeWidth={2.5}
                  className="transition-transform duration-150 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:-translate-x-0.5"
                />
              </span>
            </button>

            {panelBody}
          </aside>

          {/* Vertical Edge Tabs (always tucked cleanly against the panel / left screen edge) */}
          <div
            role="tablist"
            aria-orientation="vertical"
            aria-label="Story Studio Sections"
            className="relative z-0 w-[46px] shrink-0 self-center flex flex-col gap-1.5 pointer-events-none"
          >
            {LEFT_TABS.map((tab) => {
              const isSelected = activeTab === tab.id;
              const isVisuallyOpen = isOpen && isSelected;
              const Icon = tab.icon;
              return (
                <div key={tab.id} className="relative h-[40px] w-[46px]">
                  <button
                    type="button"
                    role="tab"
                    aria-selected={isVisuallyOpen}
                    aria-expanded={isVisuallyOpen}
                    aria-label={tab.fullLabel}
                    title={showTips ? undefined : tab.fullLabel}
                    onClick={() => {
                      if (isOpen && isSelected) {
                        onOpenChange?.(false);
                      } else {
                        onChangeTab(tab.id);
                        onOpenChange?.(true);
                      }
                    }}
                    {...hoverBind(tab.helpId)}
                    className={`group pointer-events-auto absolute right-0 top-0 h-[40px] w-[132px] rounded-r-xl border-2 border-l-0 border-[#5A8770] dark:border-[#7FA992] flex items-center justify-end cursor-pointer transition-transform duration-[180ms] ease-[cubic-bezier(0.16,1,0.3,1)] motion-reduce:transition-none will-change-transform hover:translate-x-[86px] focus-visible:translate-x-[86px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#DEC37E] ${
                      isSelected
                        ? isVisuallyOpen
                          ? 'bg-[#DEC37E] hover:bg-[#E5CC8D] text-[#1B1D19] font-semibold tracking-wide shadow-[inset_0_1px_0_rgba(255,255,255,0.6),inset_0_-1.5px_0_rgba(122,96,30,0.28),3px_2px_10px_rgba(0,0,0,0.3)]'
                          : 'bg-[#DEC37E] hover:bg-[#E5CC8D] text-[#1B1D19] font-semibold tracking-wide shadow-[inset_0_1px_0_rgba(255,255,255,0.52),inset_0_-1.5px_0_rgba(122,96,30,0.25),2px_2px_8px_rgba(0,0,0,0.26)]'
                        : 'bg-[#E7ECE5]/95 dark:bg-[#141815]/95 text-slate-700 dark:text-[#D4DDD6] shadow-[2px_2px_8px_rgba(0,0,0,0.24)] backdrop-blur-sm hover:bg-[#F3F5F2] dark:hover:bg-[#1F2722] hover:text-slate-950 dark:hover:text-[#F4F7F4]'
                    }`}
                  >
                    <span
                      className={`flex-1 pl-3 pr-1 text-left text-[11px] font-extrabold uppercase tracking-wide whitespace-nowrap opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100 transition-opacity duration-150 ${
                        isSelected ? 'text-[#1B1D19]' : ''
                      }`}
                    >
                      {tab.label}
                    </span>
                    <span className="w-[46px] h-full shrink-0 flex items-center justify-center">
                      <Icon size={18} strokeWidth={isSelected ? 2.5 : 2.1} />
                    </span>
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      </div>
      {preloadModal}
    </>
  );
};
