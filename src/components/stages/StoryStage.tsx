import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { StoryOrthoViewLockMode } from '../../types/story';
import { ChevronUp, CircleDot, Droplets, Eraser, FlipHorizontal2, Info, Paintbrush, Pause, Play, Redo2, RotateCcw, Sparkles, Sun, X } from 'lucide-react';
import {
  brushRadiusToSliderPos,
  classifySceneryBrushPreviewMode,
  describeSceneryBrushAction,
  formatBrushRadiusLabel,
  isEraseTerrainBrush,
  resolveSceneryBrushAccentHex,
  sliderPosToBrushRadius,
  type SceneryPreviewMode,
} from '../../three/world/sceneryStrokePreview';
import {
  createDefaultMushroomScatterConfig,
  getActiveFlowerVariantKeys,
  getActivePlantVariantKeys,
  resolveFloraScatterSettings,
} from '../../three/world/rockBuilder';
import {
  requestOpenContextualAiModal,
  useRegisterStudioAiBridge,
} from '../../ai/studioBridge';
import { sanitizeAndApplyStoryDirectorResult } from '../../ai/appliers/storyDirector';
import { isLocomotionSlot } from '../story/storyWalkGait';
import { removeHiddenScatterId } from '../../three/island/livingSceneControls';
import type { MakerStore } from '../../store/useMakerStore';
import {
  saveLibraryAsDefault,
  serializePhonemeLibrary,
  type MouthShape,
} from '../../three/animation/voiceDirector';
import { buildNativeStoryAnimationLibrary } from '../../data/motionLibrary';
import { cloneStoryFxLayers } from '../../data/storyFxCatalog';
import { createDefaultFaunaConfig } from '../../data/woodlandFaunaCatalog';
import {
  createDefaultLivingLife,
  type BuildingBlockConfig,
  type BuildingMaterialId,
  type BuildingShapeId,
  type GameLevel,
  type StoryAnimationLayer,
  type StoryAttachJoint,
  type StoryAttachmentKeyframe,
  type StoryBeatMarker,
  type StoryCameraItem,
  type StoryCameraLookCue,
  type StoryCinemaPresetId,
  type StoryFps,
  type StoryLeftTab,
  type StoryLightItem,
  type StoryLightKind,
  type StoryLightRole,
  type StoryLookSettings,
  type StoryMotionChainStep,
  type StorySceneItem,
  type StorySceneKeyframe,
  type StorySceneState,
  type StoryTransformTool,
  type StoryViewAngle,
  type StoryViewportStats,
  type StoryWorldCut,
  type StoryWorldLocation,
  type TerrainBrush,
  type ViewportTool,
  type WorldMapData,
} from '../../types/maker';
import { AudioEngine } from '../../utils/audio/audio';
import { resolveStoryItemLinkedAssetId } from '../../utils/storySync';
import {
  IslandTerrain,
  clearSelectedGrassMask,
  clearSelectedTextureMask,
  clearSelectedWaterMask,
  createDefaultWaterMakerConfig,
  createInitialTerrain,
  levelWorldToBoard,
  rebuildPaintedWaterOnTerrain,
  resolveWaterEcosystemProps,
  sampleTerrainHeight,
  uid,
} from '../../utils/terrain';
import {
  carveGeoloCliffEdgeIntoTerrain,
  carveGeoloGorgeIntoTerrain,
} from '../../three/world/geoloTerrainHelpers';
import type {
  GeoloCliffLineKind,
  GeoloGorgeMaterial,
  GeoloLod,
  GeoloPlacedFeature,
  GeoloRock,
  GeoloSoilPreset,
  GeoloStoneKind,
  GeoloStoneSurface,
  PaintedWaterStroke,
  StorySssPaintSession,
  StorySurfaceMicroPaintSession,
} from '../../types/maker';
import { StoryLeftPanel } from '../story/StoryLeftPanel';
import type { StoryLookSubTab } from '../story/leftPanel/StoryLeftLookTab';
import type { ActiveBlockToolAdjustments } from '../world/WorldDomainInspector';
import type { StoryDesignerPreviewConfig } from '../story/storyDesignerPreview';
import { cloneSpringBoneChains } from '../story/springBones/SpringBoneManager';
import type { StoryAnimateSubTab } from '../story/leftPanel/StoryLeftAnimateTab';
import type { HeadPuppetSettings } from '../story/rightPanel/StoryRightFaceStudio';
import type { LiveDirectorHudSnapshot } from '../story/rightPanel/StoryRightLiveDirectorSection';
import {
  createDefaultDeformableGroundConfig,
  GROUNDS_JS_DEFAULT_DEPTH,
  type DeformableGroundConfig,
} from '../../three/world/deformableGroundConfig';
import {
  createDefaultUnifiedWeatherConfig,
  type UnifiedWeatherConfig,
} from '../../types/weatherDirector';
import {
  applyLiveDirectorDefaults,
  createDefaultLiveDirectorConfig,
  extractCharacterEndStateForNextScene,
  extractLiveDirectorDefaults,
  type LiveDirectorConfig,
  type LiveDirectorContextActionKind,
  type LiveDirectorTakeCompileResult,
} from '../story/storyLiveDirector';
import type {
  RecordedLiveFaceFrame,
  RecordedLiveFaceVoice,
} from '../story/StoryLiveFaceCamOverlay';
import {
  loadLiveFaceCalibration,
  loadLiveFaceRigTuning,
  saveLiveFaceCalibration,
  saveLiveFaceRigTuning,
  type LiveFaceCalibrationProfile,
  type LiveFaceCaptureFrame,
  type LiveFaceRigTuning,
} from '../../three/facialRig/gnmFaceTracker';
import type { StoryMixPreviewState } from '../story/rightPanel/StoryMotionMixerPanel';
import { compileStoryboardToScene } from '../story/storyStoryboarder';
import { MotionBrowserPanel } from '../motion/MotionBrowserPanel';
import {
  inferUnifiedCoreCategory,
  mapCoreCategoryToLegacyCategory,
  sortMotionLibraryWithAi,
} from '../project/motionAiClassifier';
import { CoreMotionChartLoader } from '../project/CoreMotionChartLoader';
import {
  bakeSingleStoryboardShotToScene,
  compileStoryboardStateMachine,
  stageCharacterForFirstStoryboardShot,
} from '../story/storyStoryboardCompiler';
import {
  regroundStoryItemsForWorldToggle,
  sampleStoryWorldGroundY,
  shiftStoryCamerasForWorldToggle,
} from '../story/storyTerrainGround';
import { DEFAULT_STAGE_SENSE_CONFIG } from '../story/storyStageSense';
import {
  buildPromotedSceneItemFromStageSense,
  findStageSenseTargetByName,
} from '../story/storyStageSenseBridge';
import type { StoryStageSenseOverride } from '../../types/story';
import {
  buildStoryCharacterDefaultsPatch,
  formatSavedDefaultDate,
  mergeCharacterCalibrationIntoDefaults,
  mergeLiveStoryCharacterTweaksIntoAssetMeta,
  resolveLinkedCustomAssetId,
  resolveStoryCharacterDefaults,
  saveLocalStoryCharacterDefaults,
} from '../story/storyCharacterDefaults';
import { enrichCustomAssetVoiceMeta } from '../../three/animation/voiceDirector';
import { getAssetBlob } from '../../utils/vaults/assetVault';
import { buildCharacterArchive, saveBlobToDesktop } from '../../utils/storage/makerArchive';
import type { JawCalibrationPreviewState } from '../story/rightPanel/StoryJawCalibrationBar';
import { StoryRightPanel } from '../story/StoryRightPanel';
import {
  buildStudioLightForRole,
  detectNextMissingLightRole,
  findLightByRole,
  getLightRoleLabel,
} from '../story/storyLightHelpers';
import {
  StoryTimeline,
  type StorySeamLoopWindow,
  type TimelineSelectionTarget,
} from '../story/StoryTimeline';
import {
  applyBatchDeleteTimelineTargets,
  applyBatchMoveTimelineTargets,
  applyPasteTimelineClipboard,
  clipboardItemCount,
  type StoryTimelineClipboard,
  type TimelineBatchMoveOrigin,
  type TimelineSelectableTarget,
} from '../story/storyTimelineClipboard';
import {
  MaybeMobileDrawer,
  MaybeMobileTimelineDock,
  MaybeMobileTopBar,
} from '../story/StoryMobileShell';
import { StoryToolbar } from '../story/StoryToolbar';
import { useIsPhoneViewport } from '../../hooks/useIsPhoneViewport';
import {
  StoryHoverHelpOverlay,
  StoryToolHelpProvider,
} from '../story/StoryToolHelpContext';
import {
  StoryViewport3D,
  type StoryViewportActions,
} from '../story/StoryViewport3D';
import type { MarionetteOnionMode } from '../../three/story/storyMarionetteRig';
import {
  bakePropPhysicsKeyframes,
  buildCharacterPhonemeLibrary,
  clampNum,
  evaluateItemAttachmentAtTime,
  formatFrameTimecode,
  getStoryCharacterVoiceKey,
  hasActiveCinemaPostEffects,
  resolveAnimationFormatBadge,
  resolveBaseClipInsertWindow,
  resolveMotionChainSpans,
  resolveStoryCinemaSettings,
  smoothKeyframesPath,
  stepTimelineFrame,
  STORY_ATTACH_JOINTS,
  STORY_BACKDROPS,
  STORY_CINEMA_PRESETS,
  STORY_LOOK_PRESETS,
  STORY_MOTION_PRESETS,
  type StoryAssetPreviewTarget,
  type StoryCameraFramingPreset,
  type StoryModifyContext,
  type StorySceneryDomainId,
} from '../story/storyHelpers';
import {
  bakeAllLayersToBase,
  BASE_LAYER_ID,
  commitLayerPatchToItem,
  createDefaultBaseLayerMeta,
  evaluateLayeredCharacterMotionAndFace,
  evaluateLayeredItemTransform,
  getActiveTargetLayer,
  getNormalizedItemLayers,
  mergeLayerDown,
} from '../story/storyLayerCurveHelpers';
import {
  playStoryAudioScrubGrain,
  stopAudioScrubGrain,
} from '../story/storySpeechEnhancements';
import {
  normalizeStorySceneState,
  upsertKeyframeIntoList,
} from '../story/stage/storyStageHelpers';
import { useStoryLightShaftAndSpringBones } from '../story/stage/useStoryLightShaftAndSpringBones';
import { useStoryMotionMixerActions } from '../story/stage/useStoryMotionMixerActions';
import { useStoryPlaybackLoop } from '../story/stage/useStoryPlaybackLoop';
import { useStoryPuppetAndSmartSnap } from '../story/stage/useStoryPuppetAndSmartSnap';
import { useStoryRenderExport } from '../story/stage/useStoryRenderExport';
import { useStorySpeechAndFace } from '../story/stage/useStorySpeechAndFace';
import { useStoryStageSenseAndPinPath } from '../story/stage/useStoryStageSenseAndPinPath';
const StoryWorldCreator = React.lazy(() =>
  import('../story/StoryWorldCreator').then((m) => ({ default: m.StoryWorldCreator }))
);
import { buildMovieSetWorldMapAndLevel } from '../../utils/world/worldMap';
import {
  NIGEL_STUDIO_CAMERA,
  STORY_WORLD_ACCENTS,
  applyNigelHomePoseToItem,
  compileWorldMapIntoLevel,
  doesBelongToWorld,
  doesSceneItemAppearInWorld,
  ensureInitialStoryWorldList,
  getPrimaryWorldId,
  isNigelCharacterItem,
  pickNextWorldAccent,
  snapCharacterForTargetWorld,
} from '../story/storyWorldLocations';

export const StoryStage: React.FC<{ store: MakerStore }> = ({ store }) => {
  const { currentProject, currentLevel, customAssets, bundledDefaultCharacterId } = store;

  const bundledDefaultCharacter = useMemo(
    () =>
      bundledDefaultCharacterId
        ? customAssets.find((a) => a.id === bundledDefaultCharacterId) ?? null
        : null,
    [bundledDefaultCharacterId, customAssets]
  );

  const sceneState: StorySceneState = useMemo(
    () => normalizeStorySceneState(currentProject?.storyScene, bundledDefaultCharacter),
    [currentProject?.storyScene, bundledDefaultCharacter]
  );

  const updateStoryScene = useCallback(
    (
      updater: (prev: StorySceneState) => StorySceneState,
      undoOpt:
        | boolean
        | {
            recordUndo?: boolean;
            label?: string;
            coalesceKey?: string;
            coalesceWindowMs?: number;
          } = true
    ) => {
      const label =
        typeof undoOpt === 'object' && undoOpt.label ? undoOpt.label : 'Story Scene Edit';
      store.updateProject(
        label,
        (p) => ({
          ...p,
          storyScene: updater(normalizeStorySceneState(p.storyScene, bundledDefaultCharacter)),
        }),
        undoOpt
      );
    },
    [store, bundledDefaultCharacter]
  );

  const [leftTab, setLeftTab] = useState<StoryLeftTab>('scene');
  const [leftPanelOpen, setLeftPanelOpen] = useState<boolean>(false);
  const setLeftTabAndOpen: React.Dispatch<React.SetStateAction<StoryLeftTab>> = useCallback(
    (action) => {
      setLeftTab(action);
      setLeftPanelOpen(true);
    },
    []
  );
  const [lookSubTab, setLookSubTab] = useState<StoryLookSubTab>('scenery');
  const [sceneryTool, setSceneryTool] = useState<ViewportTool>('move');
  const [sssPaintSession, setSssPaintSessionRaw] = useState<StorySssPaintSession | null>(null);
  const [surfaceMicroPaintSession, setSurfaceMicroPaintSessionRaw] =
    useState<StorySurfaceMicroPaintSession | null>(null);
  const setSssPaintSession = useCallback((next: StorySssPaintSession | null) => {
    if (next) setSurfaceMicroPaintSessionRaw(null);
    setSssPaintSessionRaw(next);
  }, []);
  const setSurfaceMicroPaintSession = useCallback((next: StorySurfaceMicroPaintSession | null) => {
    if (next) setSssPaintSessionRaw(null);
    setSurfaceMicroPaintSessionRaw(next);
  }, []);
  const [sceneryBrush, setSceneryBrush] = useState<TerrainBrush>('raiseGround');
  const lastPaintBrushByDomainRef = useRef<Partial<Record<StorySceneryDomainId, TerrainBrush>>>({});
  const [sceneryBrushRadius, setSceneryBrushRadius] = useState<number>(8);
  const [sceneryBuildShape, setSceneryBuildShape] = useState<BuildingShapeId>('wallCube');
  const [sceneryBuildMaterial, setSceneryBuildMaterial] =
    useState<BuildingMaterialId>('hewnStone');
  const [sceneryBlockAdj, setSceneryBlockAdj] = useState<ActiveBlockToolAdjustments>({
    rotation: 0,
    scale: 1,
    scaleX: 1,
    scaleY: 1,
    scaleZ: 1,
    edgeWear: 0.25,
  });
  const [sceneryScatterAssetId, setSceneryScatterAssetId] = useState<string | null>(null);
  const [sceneryEraseLock, setSceneryEraseLock] = useState<boolean>(false);
  const [sceneryAltHeld, setSceneryAltHeld] = useState<boolean>(false);
  const [sceneryDragPreview, setSceneryDragPreview] = useState<{
    dragging: boolean;
    mode: SceneryPreviewMode;
    isErasing: boolean;
  } | null>(null);
  const [sceneryEraseTargetCount, setSceneryEraseTargetCount] = useState<number>(0);
  const [timelineTucked, setTimelineTucked] = useState<boolean>(false);
  const prevLookSceneryEditingRef = useRef<boolean>(false);
  const [animateSubTab, setAnimateSubTab] = useState<StoryAnimateSubTab>('mannequin');
  const [audioScrubEnabled, setAudioScrubEnabled] = useState<boolean>(true);
  const [selectedStoryboardShotId, setSelectedStoryboardShotId] = useState<string | null>(null);
  const [isPreviewingStoryboardShot, setIsPreviewingStoryboardShot] = useState<boolean>(false);
  const [loopStoryboardShotPreview, setLoopStoryboardShotPreview] = useState<boolean>(false);
  const [previewShotProgress, setPreviewShotProgress] = useState<number>(0);
  const [viewportPreviewSource, setViewportPreviewSource] = useState<'main' | 'shot'>('main');
  const [marionetteMode, setMarionetteMode] = useState<boolean>(false);
  const [orthoLockMode, setOrthoLockMode] = useState<StoryOrthoViewLockMode>('off');
  const [viewportNavSpeed, setViewportNavSpeedState] = useState<number>(() => {
    try {
      const raw = window.localStorage.getItem('storymaker:viewportNavSpeed');
      const parsed = raw ? Number(raw) : NaN;
      if (Number.isFinite(parsed) && parsed >= 0.1 && parsed <= 2.0) return parsed;
    } catch {
      // ignore storage errors
    }
    return 1.0;
  });
  const setViewportNavSpeed = useCallback((next: number) => {
    const clamped = Math.max(0.1, Math.min(2.0, Math.round(next * 100) / 100));
    setViewportNavSpeedState(clamped);
    try {
      window.localStorage.setItem('storymaker:viewportNavSpeed', String(clamped));
    } catch {
      // ignore
    }
  }, []);
  const [orbitCharacterPivot, setOrbitCharacterPivotState] = useState<boolean>(() => {
    try {
      const raw = window.localStorage.getItem('storymaker:orbitCharacterPivot');
      if (raw === '0' || raw === 'false') return false;
      if (raw === '1' || raw === 'true') return true;
    } catch {
      // ignore
    }
    return true;
  });
  const toggleOrbitCharacterPivot = useCallback(() => {
    setOrbitCharacterPivotState((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem('storymaker:orbitCharacterPivot', next ? '1' : '0');
      } catch {
        // ignore
      }
      return next;
    });
  }, []);
  const isPhone = useIsPhoneViewport();
  const [mobileTopMenuOpen, setMobileTopMenuOpen] = useState<boolean>(false);
  const [mobileLeftOpen, setMobileLeftOpen] = useState<boolean>(false);
  const [mobileRightOpen, setMobileRightOpen] = useState<boolean>(false);
  const [mobileTimelineOpen, setMobileTimelineOpen] = useState<boolean>(false);
  const [mobileFrameMode, setMobileFrameMode] = useState<'full' | '9:16'>('full');
  const [marionetteFullBodyReach, setMarionetteFullBodyReach] = useState<boolean>(true);
  const [marionetteOnionMode, setMarionetteOnionMode] = useState<MarionetteOnionMode>('drag');
  const [marionetteShowTrail, setMarionetteShowTrail] = useState<boolean>(true);
  const [openPosesInAssetsNonce, setOpenPosesInAssetsNonce] = useState(0);

  const viewportActionsRef = useRef<StoryViewportActions | null>(null);
  const [selectedIds, setSelectedIds] = useState<string[]>(() => {
    const first = sceneState.items[0]?.id;
    return first ? [first] : [];
  });
  const [modifyContext, setModifyContext] = useState<StoryModifyContext>(() => {
    const first = sceneState.items[0]?.id;
    return first ? { kind: 'sceneItem', itemId: first } : null;
  });
  const [transformTool, setTransformTool] = useState<StoryTransformTool>('select');
  const [panMode, setPanMode] = useState(false);
  const [viewLocked, setViewLocked] = useState(false);
  const [activeViewAngle, setActiveViewAngle] = useState<StoryViewAngle | null>(null);
  const [viewportStats, setViewportStats] = useState<StoryViewportStats>({
    totalTriangles: 0,
    selectedTriangles: 0,
    vramMb: 0,
    cpuPct: 0,
    jsPct: 0,
    submitPct: 0,
    frameMs: 0,
  });

  const [isPlaying, setIsPlaying] = useState(false);
  const [playhead, setPlayhead] = useState(0);
  const [seamLoopWindow, setSeamLoopWindow] = useState<StorySeamLoopWindow | null>(null);
  const seamLoopWindowRef = useRef<StorySeamLoopWindow | null>(null);
  seamLoopWindowRef.current = seamLoopWindow;
  const [activeViewportFov, setActiveViewportFov] = useState(45);
  const [cameraPoseDirty, setCameraPoseDirty] = useState(false);
  const [switchLiveOnAdd, setSwitchLiveOnAdd] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem('story_switch_live_on_add') === '1';
    } catch {
      return false;
    }
  });
  const handleToggleSwitchLiveOnAdd = useCallback(() => {
    setSwitchLiveOnAdd((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem('story_switch_live_on_add', next ? '1' : '0');
      } catch {
        // Ignore storage errors
      }
      return next;
    });
  }, []);

  // Live Puppet Record state
  const [isRecording, setIsRecording] = useState(false);
  const [recordCountdown, setRecordCountdown] = useState<number | null>(null);
  const [useCountdown, setUseCountdown] = useState(true);

  // One-click Fullscreen Preview ("Play Show")
  const [isPreviewMode, setIsPreviewMode] = useState(false);

  // In-Story Multi-World Settings & Play All Movie Mode
  const [worldCreatorMode, setWorldCreatorMode] = useState<'editActive' | 'createNew' | null>(null);
  const [isPlayingAllMovie, setIsPlayingAllMovie] = useState(false);
  const [worldDissolveCurtain, setWorldDissolveCurtain] = useState<{
    active: boolean;
    fadingOut: boolean;
    worldName?: string;
    nonce: number;
  }>({ active: false, fadingOut: false, nonce: 0 });

  useEffect(() => {
    if (!isPlaying && isPlayingAllMovie) {
      setIsPlayingAllMovie(false);
    }
  }, [isPlaying, isPlayingAllMovie]);

  const storyWorldsMeta = useMemo(
    () =>
      ensureInitialStoryWorldList(
        sceneState,
        currentLevel,
        currentProject?.worldMap ?? null
      ),
    [sceneState, currentLevel, currentProject?.worldMap]
  );

  const handleSwitchStoryWorld = useCallback(
    (
      targetWorldId: string,
      opts?: { fromPlayback?: boolean; transition?: 'cut' | 'dissolve' }
    ) => {
      const proj = currentProject;
      if (!proj) return;
      let nextLevelId: string | null = null;
      let nextPrimaryWorldId: string | undefined;
      let nextWorldIdsSnapshot: Set<string> = new Set();

      if (opts?.transition === 'dissolve') {
        const targetWorldObj = storyWorldsMeta.worlds.find((w) => w.id === targetWorldId);
        setWorldDissolveCurtain({
          active: true,
          fadingOut: false,
          worldName: targetWorldObj?.name,
          nonce: Date.now(),
        });
        setTimeout(() => {
          setWorldDissolveCurtain((c) => ({ ...c, fadingOut: true }));
        }, 160);
        setTimeout(() => {
          setWorldDissolveCurtain({ active: false, fadingOut: false, nonce: 0 });
        }, 520);
      }

      store.updateProject(
        'Switch Story Setting',
        (p) => {
          const curScene = normalizeStorySceneState(p.storyScene, bundledDefaultCharacter);
          const curLevel =
            p.levels.find((l) => l.id === store.selectedLevelID) ?? p.levels[0] ?? null;
          const ensured = ensureInitialStoryWorldList(curScene, curLevel, p.worldMap ?? null);
          const targetWorld = ensured.worlds.find((w) => w.id === targetWorldId);
          if (!targetWorld) return p;

          nextLevelId = targetWorld.levelId;
          nextPrimaryWorldId = ensured.primaryWorldId;
          nextWorldIdsSnapshot = new Set(ensured.worlds.map((w) => w.id));

          if (ensured.activeWorldId === targetWorldId && curScene.storyWorlds?.length) {
            return p;
          }

          const targetLevel =
            p.levels.find((l) => l.id === targetWorld.levelId) ?? curLevel;
          const nowIso = new Date().toISOString();
          const updatedWorlds = ensured.worlds.map((w) =>
            w.id === ensured.activeWorldId
              ? {
                  ...w,
                  look: curScene.look,
                  studioCamera: curScene.studioCamera,
                  studioHomeCamera: curScene.studioHomeCamera,
                  worldImported: curScene.worldImported,
                  activeCameraId: curScene.activeCameraId,
                  updatedAt: nowIso,
                }
              : w
          );

          const snappedItems = curScene.items.map((item) =>
            item.kind === 'character'
              ? snapCharacterForTargetWorld(
                  item,
                  ensured.activeWorldId,
                  targetWorldId,
                  targetLevel
                )
              : item
          );

          const candidateCamId = targetWorld.activeCameraId ?? curScene.activeCameraId;
          const validCam =
            candidateCamId === 'studio' ||
            curScene.cameras.some(
              (c) =>
                c.id === candidateCamId &&
                doesBelongToWorld(c.worldId, targetWorldId, ensured.primaryWorldId)
            )
              ? candidateCamId
              : 'studio';

          return {
            ...p,
            ...(targetWorld.worldMap ? { worldMap: targetWorld.worldMap } : {}),
            storyScene: {
              ...curScene,
              storyWorlds: updatedWorlds,
              activeStoryWorldId: targetWorldId,
              items: snappedItems,
              look: targetWorld.look ? { ...targetWorld.look } : curScene.look,
              studioCamera: targetWorld.studioCamera ?? curScene.studioCamera,
              studioHomeCamera: targetWorld.studioHomeCamera,
              worldImported:
                targetWorld.worldImported !== undefined
                  ? targetWorld.worldImported
                  : true,
              activeCameraId: validCam,
            },
          };
        },
        opts?.fromPlayback ? false : true
      );

      if (nextLevelId) {
        store.setSelectedLevelID(nextLevelId);
        store.setWorldEditorScope(nextLevelId);
      }
      if (!opts?.fromPlayback && nextWorldIdsSnapshot.has(targetWorldId)) {
        viewportActionsRef.current?.clearCameraPoseOverride();
        setSelectedIds((prevSel) =>
          prevSel.filter((id) => {
            const it = sceneState.items.find((x) => x.id === id);
            if (it) return doesSceneItemAppearInWorld(it, targetWorldId, nextPrimaryWorldId);
            const lt = sceneState.lights.find((l) => l.id === id);
            if (lt) return doesBelongToWorld(lt.worldId, targetWorldId, nextPrimaryWorldId);
            const cam = sceneState.cameras.find((c) => c.id === id);
            if (cam) return doesBelongToWorld(cam.worldId, targetWorldId, nextPrimaryWorldId);
            return false;
          })
        );
      }
    },
    [bundledDefaultCharacter, currentProject, sceneState.cameras, sceneState.items, sceneState.lights, store]
  );

  const handleCommitWorldDraft = useCallback(
    (payload: {
      worldId?: string;
      name: string;
      worldRadius: number;
      worldMap: WorldMapData;
      accentColor: string;
      activateAndGenerate3D?: boolean;
      presetKind?: 'nigelGlade';
    }): string => {
      let resolvedWorldId = payload.worldId || `world_${uid()}`;
      let resolvedLevelId: string | null = null;
      const nowIso = new Date().toISOString();

      store.updateProject(
        payload.activateAndGenerate3D ? 'Generate 3D Story World' : 'Save Story World',
        (p) => {
          const curScene = normalizeStorySceneState(p.storyScene, bundledDefaultCharacter);
          const curLevel =
            p.levels.find((l) => l.id === store.selectedLevelID) ?? p.levels[0] ?? null;
          const ensured = ensureInitialStoryWorldList(curScene, curLevel, p.worldMap ?? null);
          const existingWorld = payload.worldId
            ? ensured.worlds.find((w) => w.id === payload.worldId)
            : undefined;

          resolvedWorldId = existingWorld?.id ?? resolvedWorldId;
          const targetLevelId = existingWorld?.levelId ?? `story_lvl_${uid()}`;
          resolvedLevelId = targetLevelId;
          const prevLevel = p.levels.find((l) => l.id === targetLevelId) ?? null;

          const isNigelGlade = payload.presetKind === 'nigelGlade';
          let compiledLevel: GameLevel;
          if (isNigelGlade) {
            const gladePreset = buildMovieSetWorldMapAndLevel(targetLevelId);
            compiledLevel = {
              ...gladePreset.level,
              name: payload.name || "Nigel's Glade",
            };
            if (compiledLevel.terrain) {
              compiledLevel.terrain = {
                ...compiledLevel.terrain,
                worldRadius: Math.max(IslandTerrain.radius, payload.worldRadius),
              };
            }
          } else {
            compiledLevel = compileWorldMapIntoLevel(
              prevLevel,
              targetLevelId,
              payload.name,
              payload.worldMap,
              payload.worldRadius
            );
          }
          const hasLevel = p.levels.some((l) => l.id === targetLevelId);
          const nextLevels = hasLevel
            ? p.levels.map((l) => (l.id === targetLevelId ? compiledLevel : l))
            : [...p.levels, compiledLevel];

          const newWorldEntry: StoryWorldLocation = existingWorld
            ? {
                ...existingWorld,
                name: payload.name,
                worldRadius: payload.worldRadius,
                worldMap: payload.worldMap,
                accentColor: payload.accentColor,
                worldImported: true,
                updatedAt: nowIso,
                studioCamera: isNigelGlade ? NIGEL_STUDIO_CAMERA : existingWorld.studioCamera,
              }
            : {
                id: resolvedWorldId,
                name: payload.name,
                levelId: targetLevelId,
                worldRadius: payload.worldRadius,
                worldMap: payload.worldMap,
                accentColor: payload.accentColor,
                createdAt: nowIso,
                updatedAt: nowIso,
                worldImported: true,
                look: curScene.look,
                studioCamera: isNigelGlade ? NIGEL_STUDIO_CAMERA : curScene.studioCamera,
                activeCameraId: 'studio',
              };

          const baseWorlds = ensured.worlds.map((w) =>
            w.id === ensured.activeWorldId
              ? {
                  ...w,
                  look: curScene.look,
                  studioCamera: curScene.studioCamera,
                  studioHomeCamera: curScene.studioHomeCamera,
                  worldImported: curScene.worldImported,
                  activeCameraId: curScene.activeCameraId,
                }
              : w
          );
          const nextWorlds = existingWorld
            ? baseWorlds.map((w) => (w.id === existingWorld.id ? newWorldEntry : w))
            : [...baseWorlds, newWorldEntry];

          const shouldActivate = payload.activateAndGenerate3D || !existingWorld;
          const snappedItems = shouldActivate
            ? curScene.items.map((item) => {
                if (item.kind === 'character') {
                  if (isNigelGlade && isNigelCharacterItem(item)) {
                    return applyNigelHomePoseToItem(item, resolvedWorldId, compiledLevel);
                  }
                  if (resolvedWorldId !== ensured.activeWorldId) {
                    return snapCharacterForTargetWorld(
                      item,
                      ensured.activeWorldId,
                      resolvedWorldId,
                      compiledLevel
                    );
                  }
                }
                return item;
              })
            : curScene.items;

          return {
            ...p,
            levels: nextLevels,
            ...(shouldActivate ? { worldMap: payload.worldMap } : {}),
            storyScene: {
              ...curScene,
              storyWorlds: nextWorlds,
              activeStoryWorldId: shouldActivate ? resolvedWorldId : ensured.activeWorldId,
              timelineWorldFilter:
                curScene.timelineWorldFilter ??
                (nextWorlds.length > 1 ? 'activeWorld' : 'allWorlds'),
              worldImported: shouldActivate ? true : curScene.worldImported,
              items: snappedItems,
              studioCamera: isNigelGlade ? NIGEL_STUDIO_CAMERA : curScene.studioCamera,
              studioHomeCamera: shouldActivate
                ? existingWorld?.studioHomeCamera
                : curScene.studioHomeCamera,
            },
            updatedAt: nowIso,
          };
        },
        true
      );

      if (resolvedLevelId && (payload.activateAndGenerate3D || !payload.worldId)) {
        store.setSelectedLevelID(resolvedLevelId);
        store.setWorldEditorScope(resolvedLevelId);
      }
      if (payload.activateAndGenerate3D) {
        setWorldCreatorMode(null);
      }
      return resolvedWorldId;
    },
    [bundledDefaultCharacter, store]
  );

  const handleDeleteStoryWorld = useCallback(
    (worldId: string) => {
      let nextLevelId: string | null = null;
      store.updateProject(
        'Delete Story Setting',
        (p) => {
          const curScene = normalizeStorySceneState(p.storyScene, bundledDefaultCharacter);
          const curLevel =
            p.levels.find((l) => l.id === store.selectedLevelID) ?? p.levels[0] ?? null;
          const ensured = ensureInitialStoryWorldList(curScene, curLevel, p.worldMap ?? null);
          if (ensured.worlds.length <= 1) return p;
          const removed = ensured.worlds.find((w) => w.id === worldId);
          const remaining = ensured.worlds.filter((w) => w.id !== worldId);
          const nextActive =
            ensured.activeWorldId === worldId ? remaining[0] : ensured.activeWorld;
          nextLevelId = nextActive.levelId;
          const nextLevels = removed
            ? p.levels.filter(
                (l) =>
                  l.id !== removed.levelId ||
                  remaining.some((rw) => rw.levelId === l.id)
              )
            : p.levels;

          return {
            ...p,
            levels: nextLevels.length > 0 ? nextLevels : p.levels,
            ...(nextActive.worldMap ? { worldMap: nextActive.worldMap } : {}),
            storyScene: {
              ...curScene,
              storyWorlds: remaining,
              activeStoryWorldId: nextActive.id,
              worldCuts: (curScene.worldCuts ?? []).filter((c) => c.worldId !== worldId),
            },
          };
        },
        true
      );
      if (nextLevelId) {
        store.setSelectedLevelID(nextLevelId);
        store.setWorldEditorScope(nextLevelId);
      }
    },
    [bundledDefaultCharacter, store]
  );

  const handleAddWorldCutAtPlayhead = useCallback(
    (worldId?: string, transition?: 'cut' | 'dissolve') => {
      const targetWorldId = worldId ?? storyWorldsMeta.activeWorldId;
      const targetWorld = storyWorldsMeta.worlds.find((w) => w.id === targetWorldId);
      if (!targetWorld) return;
      const t = clampNum(Math.round(playhead * 1000) / 1000, 0, 1);
      const chosenTransition = transition ?? 'cut';
      updateStoryScene(
        (prev) => {
          const existing = prev.worldCuts ?? [];
          const near = existing.find((c) => Math.abs(c.time - t) < 0.015);
          const nextCut: StoryWorldCut = near
            ? { ...near, worldId: targetWorldId, label: targetWorld.name, transition: chosenTransition }
            : {
                id: `wcut_${uid()}`,
                worldId: targetWorldId,
                time: t,
                label: targetWorld.name,
                transition: chosenTransition,
              };
          const nextCuts = near
            ? existing.map((c) => (c.id === near.id ? nextCut : c))
            : [...existing, nextCut];
          return {
            ...prev,
            storyWorlds: prev.storyWorlds?.length ? prev.storyWorlds : storyWorldsMeta.worlds,
            activeStoryWorldId: prev.activeStoryWorldId ?? storyWorldsMeta.activeWorldId,
            worldCuts: nextCuts.sort((a, b) => a.time - b.time),
          };
        },
        { label: `${chosenTransition === 'dissolve' ? 'Dissolve' : 'Cut'} to ${targetWorld.name}` }
      );
    },
    [playhead, storyWorldsMeta.activeWorldId, storyWorldsMeta.worlds, updateStoryScene]
  );

  const handleToggleWorldCutTransition = useCallback(
    (cutId: string) => {
      updateStoryScene(
        (prev) => ({
          ...prev,
          worldCuts: (prev.worldCuts ?? []).map((c) =>
            c.id === cutId
              ? { ...c, transition: c.transition === 'dissolve' ? 'cut' : 'dissolve' }
              : c
          ),
        }),
        { label: 'Toggle Cut Transition' }
      );
    },
    [updateStoryScene]
  );

  const handleResetNigelHome = useCallback(() => {
    const activeWorld = storyWorldsMeta.activeWorld;
    const targetLevel = currentLevel ?? currentProject?.levels[0] ?? null;
    updateStoryScene(
      (prev) => {
        let found = false;
        const nextItems = prev.items.map((it) => {
          if (it.kind === 'character' && (isNigelCharacterItem(it) || !found)) {
            found = true;
            return applyNigelHomePoseToItem(it, activeWorld.id, targetLevel);
          }
          return it;
        });
        return {
          ...prev,
          items: nextItems,
          studioCamera: NIGEL_STUDIO_CAMERA,
        };
      },
      { label: 'Reset Nigel to Glade Log' }
    );
  }, [currentLevel, currentProject?.levels, storyWorldsMeta.activeWorld, updateStoryScene]);

  const handleMoveWorldCut = useCallback(
    (cutId: string, nextTime: number) => {
      updateStoryScene(
        (prev) => ({
          ...prev,
          worldCuts: (prev.worldCuts ?? [])
            .map((c) => (c.id === cutId ? { ...c, time: clampNum(nextTime, 0, 1) } : c))
            .sort((a, b) => a.time - b.time),
        }),
        { label: 'Move World Cut', coalesceKey: `story:moveWorldCut:${cutId}` }
      );
    },
    [updateStoryScene]
  );

  const handleDeleteWorldCut = useCallback(
    (cutId: string) => {
      updateStoryScene(
        (prev) => ({
          ...prev,
          worldCuts: (prev.worldCuts ?? []).filter((c) => c.id !== cutId),
        }),
        { label: 'Delete World Cut' }
      );
    },
    [updateStoryScene]
  );

  // Live Main-Viewport Designer Preview (Walk/Run, Action, Gesture Designers)
  const [designerPreview, setDesignerPreview] = useState<StoryDesignerPreviewConfig | null>(null);
  const [designerSlowMo, setDesignerSlowMo] = useState<number>(1);
  const [designerSoloStage, setDesignerSoloStage] = useState<boolean>(false);
  const [designerStageActive, setDesignerStageActive] = useState<boolean>(true);
  const [isPlayingChain, setIsPlayingChain] = useState(false);

  const draggingAssetRef = useRef<StoryAssetPreviewTarget | null>(null);
  const activeAudioNodesRef = useRef<AudioBufferSourceNode[]>([]);
  const triggeredAudioThisLoopRef = useRef<Set<string>>(new Set());
  const countdownTimerRef = useRef<number | null>(null);
  const playheadRef = useRef(0);
  playheadRef.current = playhead;
  const sceneStateRef = useRef(sceneState);
  sceneStateRef.current = sceneState;
  const [jawCalibrationPreview, setJawCalibrationPreview] =
    useState<JawCalibrationPreviewState | null>(null);

  const activeCharacter = useMemo(() => {
    const primaryId = selectedIds[0];
    if (primaryId) {
      const exact = sceneState.items.find(
        (i) => i.id === primaryId && i.kind === 'character'
      );
      if (exact) return exact;
      const prop = sceneState.items.find((i) => i.id === primaryId);
      if (prop?.parentItemId) {
        const parent = sceneState.items.find(
          (i) => i.id === prop.parentItemId && i.kind === 'character'
        );
        if (parent) return parent;
      }
    }
    return sceneState.items.find((i) => i.kind === 'character') ?? null;
  }, [selectedIds, sceneState.items]);

  const stopAllSceneAudio = useCallback(() => {
    for (const node of activeAudioNodesRef.current) {
      try {
        node.stop();
      } catch {
        // ignore
      }
    }
    activeAudioNodesRef.current = [];
    triggeredAudioThisLoopRef.current.clear();
  }, []);

  const handleApplyLookPreset = useCallback(
    (presetId: string, recordUndo = true) => {
      const preset = STORY_LOOK_PRESETS.find((p) => p.id === presetId);
      if (!preset) return;
      const rad = ((preset.patch.sunAngleDeg ?? 42) * Math.PI) / 180;
      const keyPos: [number, number, number] = [
        Number((Math.sin(rad) * 8).toFixed(2)),
        8.5,
        Number((Math.cos(rad) * 8).toFixed(2)),
      ];
      const bd = preset.patch.backdropId
        ? STORY_BACKDROPS.find((b) => b.id === preset.patch.backdropId)
        : undefined;
      updateStoryScene(
        (prev) => {
          const nextWorldImported = bd ? Boolean(bd.worldImported) : prev.worldImported;
          const nextItems = regroundStoryItemsForWorldToggle(
            prev.items,
            prev.worldImported,
            nextWorldImported,
            currentLevel
          );
          const nextCameras = shiftStoryCamerasForWorldToggle(
            prev.cameras,
            prev.worldImported,
            nextWorldImported,
            currentLevel
          );
          const matchedCinema = STORY_CINEMA_PRESETS.find((c) => c.id === preset.id);
          return {
            ...prev,
            worldImported: nextWorldImported,
            items: nextItems,
            cameras: nextCameras,
            look: {
              ...prev.look,
              ...preset.patch,
              presetId: preset.id,
              ...(matchedCinema ? { cinema: { ...matchedCinema.cinema } } : {}),
            },
            lights: prev.lights.map((l, idx) =>
              idx === 0 || l.id === 'light_key_sun' || l.id === 'key_light'
                ? {
                    ...l,
                    color: preset.keyColor,
                    intensity: preset.keyIntensity,
                    position: keyPos,
                  }
                : l
            ),
          };
        },
        recordUndo ? { label: `Apply Look: ${preset.label}` } : false
      );
    },
    [currentLevel, updateStoryScene]
  );

  const handleUpdateSceneItem = useCallback(
    (id: string, patch: Partial<StorySceneItem>) => {
      const tNow = playheadRef.current;
      updateStoryScene(
        (prev) => ({
          ...prev,
          items: prev.items.map((item) => {
            if (item.id !== id) return item;
            const activeLayer = getActiveTargetLayer(item);
            const isTransformEdit = Boolean(patch.position || patch.rotationDeg || patch.scale);
            const isFaceEdit =
              'faceParams' in patch ||
              'faceHeadPose' in patch ||
              'expressionId' in patch ||
              'visemeId' in patch;

            const syncFaceKeyframes = (
              kfs: StorySceneKeyframe[],
              source: {
                position: [number, number, number];
                rotationDeg: [number, number, number];
                scale: [number, number, number];
                puppetPose?: StorySceneItem['puppetPose'];
                handPoses?: StorySceneItem['handPoses'];
                expressionId?: string;
                visemeId?: string;
                faceParams?: StorySceneItem['faceParams'];
                faceHeadPose?: StorySceneItem['faceHeadPose'];
              }
            ): StorySceneKeyframe[] => {
              const faceKfs = kfs.filter(
                (k) =>
                  k.kind === 'face' ||
                  Boolean(k.faceParams) ||
                  Boolean(k.faceHeadPose) ||
                  Boolean(k.expressionId) ||
                  Boolean(k.visemeId) ||
                  Boolean(k.mouthShape)
              );
              const delta = isRecording ? 0.018 : 0.025;
              const hasNearFaceKf = faceKfs.some((k) => Math.abs(k.time - tNow) < delta);
              const targetTime =
                !prev.autoKey && !isRecording && !hasNearFaceKf && faceKfs.length === 1
                  ? faceKfs[0].time
                  : tNow;
              if (!prev.autoKey && !isRecording && faceKfs.length === 0) {
                return kfs;
              }
              return upsertKeyframeIntoList(
                kfs,
                {
                  position: source.position,
                  rotationDeg: source.rotationDeg,
                  scale: source.scale,
                  puppetPose: source.puppetPose,
                  handPoses: source.handPoses,
                  expressionId: source.expressionId,
                  visemeId: source.visemeId,
                  faceParams: source.faceParams,
                  faceHeadPose: source.faceHeadPose,
                },
                'face',
                targetTime,
                delta
              );
            };

            if (!activeLayer.isBase && (isTransformEdit || isFaceEdit)) {
              const nonLayerPatch = { ...patch };
              delete nonLayerPatch.position;
              delete nonLayerPatch.rotationDeg;
              delete nonLayerPatch.scale;
              delete nonLayerPatch.faceParams;
              delete nonLayerPatch.faceHeadPose;
              delete nonLayerPatch.expressionId;
              delete nonLayerPatch.visemeId;

              const withMeta = { ...item, ...nonLayerPatch };
              return commitLayerPatchToItem(withMeta, activeLayer.id, (layer) => {
                let nextLayer: StoryAnimationLayer = {
                  ...layer,
                  ...('expressionId' in patch ? { expressionId: patch.expressionId } : {}),
                  ...('visemeId' in patch ? { visemeId: patch.visemeId } : {}),
                  ...('faceParams' in patch ? { faceParams: patch.faceParams } : {}),
                  ...('faceHeadPose' in patch ? { faceHeadPose: patch.faceHeadPose } : {}),
                };
                if (isTransformEdit) {
                  const baseOnlyItem: StorySceneItem = {
                    ...item,
                    animationLayers: [{ ...createDefaultBaseLayerMeta(), keyframes: [] }],
                  };
                  const baseEval = evaluateLayeredItemTransform(baseOnlyItem, tNow, prev.duration);
                  const targetPos = patch.position ?? item.position;
                  const targetRot = patch.rotationDeg ?? item.rotationDeg;
                  const targetScale = patch.scale ?? item.scale;
                  const layerPos: [number, number, number] =
                    activeLayer.blendMode === 'additive'
                      ? [
                          Number((targetPos[0] - baseEval.position[0]).toFixed(2)),
                          Number((targetPos[1] - baseEval.position[1]).toFixed(2)),
                          Number((targetPos[2] - baseEval.position[2]).toFixed(2)),
                        ]
                      : targetPos;
                  const layerRot: [number, number, number] =
                    activeLayer.blendMode === 'additive'
                      ? [
                          Number((targetRot[0] - baseEval.rotationDeg[0]).toFixed(1)),
                          Number((targetRot[1] - baseEval.rotationDeg[1]).toFixed(1)),
                          Number((targetRot[2] - baseEval.rotationDeg[2]).toFixed(1)),
                        ]
                      : targetRot;
                  const layerScale: [number, number, number] =
                    activeLayer.blendMode === 'additive'
                      ? [
                          Number((targetScale[0] / Math.max(0.05, baseEval.scale[0])).toFixed(2)),
                          Number((targetScale[1] / Math.max(0.05, baseEval.scale[1])).toFixed(2)),
                          Number((targetScale[2] / Math.max(0.05, baseEval.scale[2])).toFixed(2)),
                        ]
                      : targetScale;
                  const isTransformKf = (k: { kind?: string }) => !k.kind || k.kind === 'transform';
                  const layerTransformKfs = nextLayer.keyframes.filter(isTransformKf);
                  const nextKfs =
                    prev.autoKey || isRecording || layerTransformKfs.length > 1 || layerTransformKfs.length === 0
                      ? upsertKeyframeIntoList(
                          nextLayer.keyframes,
                          {
                            position: layerPos,
                            rotationDeg: layerRot,
                            scale: layerScale,
                            puppetPose: nextLayer.puppetPose,
                            handPoses: nextLayer.handPoses,
                            expressionId: nextLayer.expressionId,
                            visemeId: nextLayer.visemeId,
                            faceParams: nextLayer.faceParams,
                            faceHeadPose: nextLayer.faceHeadPose,
                          },
                          'transform',
                          tNow,
                          isRecording ? 0.018 : 0.025,
                          prev.activeStoryWorldId
                        )
                      : nextLayer.keyframes.map((k) =>
                          isTransformKf(k)
                            ? {
                                ...k,
                                position: layerPos,
                                rotationDeg: layerRot,
                                scale: layerScale,
                              }
                            : k
                        );
                  nextLayer = { ...nextLayer, keyframes: nextKfs };
                }
                if (isFaceEdit) {
                  nextLayer = {
                    ...nextLayer,
                    keyframes: syncFaceKeyframes(nextLayer.keyframes, {
                      position: [0, 0, 0],
                      rotationDeg: [0, 0, 0],
                      scale: [1, 1, 1],
                      puppetPose: nextLayer.puppetPose,
                      handPoses: nextLayer.handPoses,
                      expressionId: nextLayer.expressionId,
                      visemeId: nextLayer.visemeId,
                      faceParams: nextLayer.faceParams,
                      faceHeadPose: nextLayer.faceHeadPose,
                    }),
                  };
                }
                return nextLayer;
              });
            }

            const updated = { ...item, ...patch };
            if (isTransformEdit) {
              const isTransformKf = (k: { kind?: string }) => !k.kind || k.kind === 'transform';
              const transformKfs = updated.keyframes.filter(isTransformKf);
              if (prev.autoKey || isRecording || transformKfs.length > 1) {
                updated.keyframes = upsertKeyframeIntoList(
                  updated.keyframes,
                  {
                    position: updated.position,
                    rotationDeg: updated.rotationDeg,
                    scale: updated.scale,
                    puppetPose: updated.puppetPose,
                    handPoses: updated.handPoses,
                    expressionId: updated.expressionId,
                    visemeId: updated.visemeId,
                  },
                  'transform',
                  tNow,
                  isRecording ? 0.018 : 0.025,
                  prev.activeStoryWorldId
                );
              } else if (transformKfs.length === 1) {
                updated.keyframes = updated.keyframes.map((k) =>
                  isTransformKf(k)
                    ? {
                        ...k,
                        position: updated.position,
                        rotationDeg: updated.rotationDeg,
                        scale: updated.scale,
                      }
                    : k
                );
              } else {
                updated.keyframes = [
                  ...updated.keyframes,
                  {
                    id: `kf_${uid()}`,
                    ...(prev.activeStoryWorldId ? { worldId: prev.activeStoryWorldId } : {}),
                    time: 0,
                    kind: 'transform',
                    position: updated.position,
                    rotationDeg: updated.rotationDeg,
                    scale: updated.scale,
                  },
                ];
              }
            }
            if (isFaceEdit) {
              updated.keyframes = syncFaceKeyframes(updated.keyframes, updated);
            }
            return updated;
          }),
        }),
        {
          label: 'Edit Scene Item',
          coalesceKey: isRecording ? 'story:liveRecord' : `story:item:${id}`,
          coalesceWindowMs: isRecording ? 1500 : 600,
        }
      );

      if (patch.liveDirectorDefaults && lastHydratedLiveDirCharRef.current === id) {
        const nextDefaults = patch.liveDirectorDefaults;
        setLiveDirector((prev) => applyLiveDirectorDefaults(prev, nextDefaults));
      }

      if (
        'lipSyncProfile' in patch ||
        'characterVisemeDefaults' in patch ||
        'defaultFaceParams' in patch ||
        'faceTeethConfig' in patch ||
        'liveDirectorDefaults' in patch
      ) {
        const curItem = sceneStateRef.current.items.find(
          (it) => it.id === id && it.kind === 'character'
        );
        if (curItem) {
          const nextItem: StorySceneItem = { ...curItem, ...patch };
          const linkedAssetId = resolveLinkedCustomAssetId(
            nextItem.actorTarget,
            store.currentProject?.heroCustomAssetId,
            store.currentLevel?.entities
          );
          const linkedMeta = linkedAssetId
            ? store.customAssets.find((a) => a.id === linkedAssetId)
            : undefined;
          const mergedDefaults = mergeCharacterCalibrationIntoDefaults(
            linkedMeta?.storyDefaults,
            nextItem
          );
          saveLocalStoryCharacterDefaults(nextItem.actorTarget, mergedDefaults);
          if (linkedMeta) {
            void store.updateCustomAssetMeta({
              ...linkedMeta,
              storyDefaults: mergedDefaults,
            });
          }
        }
      }
    },
    [isRecording, store, updateStoryScene]
  );

  const {
    springBoneDrawMode,
    setSpringBoneDrawMode,
    selectedSpringJointIndex,
    setSelectedSpringJointIndex,
    springBoneDrawSegments,
    setSpringBoneDrawSegments,
    springResetNonce,
    shaftDrawState,
    setShaftDrawState,
    shaftHandleMode,
    setShaftHandleMode,
    handleAddLightShaftForCharacter,
    handleAddStandaloneLightShaft,
    handleUpdateLightShaft,
    handleDeleteLightShaft,
    handlePickShaftDrawPoint,
    handleCreateSpringBoneChain,
    handleSelectSpringBoneChain,
    handleUpdateSpringBoneChain,
    handleUpdateSpringBoneJoint,
    handleToggleSpringBoneVisibility,
    handleResetSpringBoneChain,
    handleDeleteSpringBoneChain,
    handleExitSpringBoneEdit,
  } = useStoryLightShaftAndSpringBones({
    items: sceneState.items,
    lightShafts: sceneState.lightShafts,
    leftTab,
    isPlaying,
    isPlayingChain,
    updateStoryScene,
    setSelectedIds,
    setModifyContext,
    setTransformTool,
    setLeftTab: setLeftTabAndOpen,
  });

  const {
    renderExportSettings,
    stillPreview,
    setStillPreview,
    isRenderingStill,
    renderProgress,
    renderResult,
    renderError,
    handleUpdateRenderExportSettings,
    handleClearRenderResult,
    handlePreviewStill,
    handleCancelVideoRender,
    handleStartVideoRender,
  } = useStoryRenderExport({
    sceneState,
    viewportActionsRef,
    playheadRef,
    setIsPlaying,
    setPlayhead,
  });

  const [liveDirector, setLiveDirector] = useState<LiveDirectorConfig>(() =>
    createDefaultLiveDirectorConfig()
  );
  const [deformableGround, setDeformableGround] = useState<DeformableGroundConfig>(() =>
    createDefaultDeformableGroundConfig()
  );
  const [deformableGroundClearNonce, setDeformableGroundClearNonce] = useState(0);
  const [unifiedWeather, setUnifiedWeather] = useState<UnifiedWeatherConfig>(() =>
    createDefaultUnifiedWeatherConfig()
  );

  // Holistic Weather -> GroundsJS & World coupling (snow auto-blankets ground/log/trees/vista; rain drives puddles/mud)
  const handleChangeUnifiedWeather = useCallback(
    (patch: Partial<UnifiedWeatherConfig>) => {
      setUnifiedWeather((prev) => {
        const next = { ...prev, ...patch };
        if (next.snowEnabled && next.snowSticking) {
          setDeformableGround((dg) => ({
            ...dg,
            enabled: true,
            surfaceKind: 'snow',
            depth:
              dg.surfaceKind === 'snow' && dg.enabled
                ? dg.depth
                : GROUNDS_JS_DEFAULT_DEPTH.snow,
            snowfall: Number((next.snowIntensity * 0.008).toFixed(4)),
            wind: next.windStrength,
            snowCoverage: Math.max(0.72, Number((0.45 + next.snowIntensity * 0.55).toFixed(2))),
          }));
        } else if (
          (patch.snowEnabled === false || patch.snowSticking === false) &&
          !next.rainEnabled
        ) {
          setDeformableGround((dg) =>
            dg.surfaceKind === 'snow'
              ? { ...dg, enabled: false, snowfall: 0, snowCoverage: 0 }
              : dg
          );
        } else if (next.rainEnabled && next.rainAutoPuddles && !next.snowEnabled) {
          setDeformableGround((dg) =>
            dg.surfaceKind === 'snow' && dg.enabled
              ? {
                  ...dg,
                  surfaceKind: 'mud',
                  depth: GROUNDS_JS_DEFAULT_DEPTH.mud,
                  snowfall: 0,
                  snowCoverage: 0,
                }
              : { ...dg, snowCoverage: 0 }
          );
        }
        return next;
      });
    },
    []
  );
  const [liveDirectorCountdown, setLiveDirectorCountdown] = useState<number | null>(null);
  const [liveDirectorHud, setLiveDirectorHud] = useState<LiveDirectorHudSnapshot | null>(null);
  const [liveDirectorActionReq, setLiveDirectorActionReq] = useState<{
    nonce: number;
    action?: LiveDirectorContextActionKind;
    upperBodyOnly?: boolean;
  } | null>(null);
  const [lastLiveTakeSummary, setLastLiveTakeSummary] = useState<string | null>(null);
  const liveDirectorCountdownTimerRef = useRef<number | null>(null);

  const clearLiveDirectorCountdown = useCallback(() => {
    if (liveDirectorCountdownTimerRef.current !== null) {
      window.clearInterval(liveDirectorCountdownTimerRef.current);
      liveDirectorCountdownTimerRef.current = null;
    }
    setLiveDirectorCountdown(null);
  }, []);

  useEffect(() => {
    return () => {
      if (liveDirectorCountdownTimerRef.current !== null) {
        window.clearInterval(liveDirectorCountdownTimerRef.current);
      }
    };
  }, []);

  const {
    activeCameraIdRef,
    lastCueSyncPlayheadRef,
    handleSelectActiveCamera,
  } = useStoryPlaybackLoop({
    sceneState,
    isPlaying,
    isPlayingAllMovie,
    isRecording,
    playbackSpeedScale: liveDirector.mode === 'record' ? liveDirector.recordSpeed : 1,
    playhead,
    playheadRef,
    seamLoopWindowRef,
    activeAudioNodesRef,
    triggeredAudioThisLoopRef,
    viewportActionsRef,
    stopAllSceneAudio,
    updateStoryScene,
    handleApplyLookPreset,
    onSwitchStoryWorld: handleSwitchStoryWorld,
    setPlayhead,
    setIsPlaying,
    setIsRecording,
    setActiveViewAngle,
    setCameraPoseDirty,
    setJawCalibrationPreview,
  });

  const {
    storyAnimPreview,
    setStoryAnimPreview,
    storyMixPreview,
    setStoryMixPreview,
    mixerTarget,
    mixerExternalSlotB,
    isPickingMixSlotB,
    setIsPickingMixSlotB,
    mixerCatalog,
    handleApplyMotionToCharacter,
    handleAddMotionToChain,
    handleCommitAnimToTimeline,
    handleOpenMixer,
    handleCloseMixer,
    handlePickAnimForMixSlotB,
    handleBakeMixedMotion,
    handleReorderMotionChain,
    handleRemoveMotionChainStep,
    handleUpdateMotionStep,
    handleApplyPoseToClip,
    handleSplitMotionStep,
    handleDuplicateMotionStep,
    handleDeleteMotionStep,
  } = useStoryMotionMixerActions({
    store,
    customAssets,
    bundledDefaultCharacter,
    sceneState,
    activeCharacter,
    playhead,
    modifyContext,
    viewportActionsRef,
    updateStoryScene,
    handleUpdateSceneItem,
    setPlayhead,
    setIsPlaying,
    setIsPlayingChain,
    setSelectedIds,
    setModifyContext,
  });

  const {
    selectedFaceRegion,
    setSelectedFaceRegion,
    isExpressionPresetMode,
    setIsExpressionPresetMode,
    isSpeakingPreview,
    speakingTargetId,
    speakingMouth,
    speakingMeta,
    handlePreviewSpeech,
    handleOpenVoiceStudio,
    handleInsertSpeechClip,
    handleMoveSpeechClip,
    handleUpdateSpeechClipWords,
    handleGenerateSpeechClipReactions,
    handleApplyCharacterExpression,
    handleResetFaceToNeutral,
    handleDeleteSpeechClip,
    handleSelectTimelinePhoneme,
    handleUpdateTimelineChipPhoneme,
    handleUpdateTimelineChipShape,
    handleResetTimelineChipShape,
    handleSplitTimelineChip,
    handleDeleteTimelineChip,
  } = useStorySpeechAndFace({
    sceneState,
    activeCharacter,
    isRecording,
    audioScrubEnabled,
    modifyContext,
    playheadRef,
    updateStoryScene,
    setSelectedIds,
    setLeftTab: setLeftTabAndOpen,
    setAnimateSubTab,
    setModifyContext,
    setIsPlaying,
    setPlayhead,
  });

  const {
    smartSnapPinAdjustActive,
    setSmartSnapPinAdjustActive,
    smartSnapPinMirrorPaired,
    setSmartSnapPinMirrorPaired,
    smartSnapPinPalmPreview,
    setSmartSnapPinPalmPreview,
    smartSnapPinZone,
    setSmartSnapPinZone,
    smartSnapPinSurfaceConform,
    setSmartSnapPinSurfaceConform,
    savedPoseVersion,
    selectedPuppetPart,
    handleUpdatePuppetJoint,
    handleBatchUpdatePuppetJoints,
    handleJoinSmartSnapAnchor,
    handleSaveCustomSmartSnapJoin,
    handleMirrorCustomSmartSnapJoin,
    handleSelectSmartSnapAnchor,
    handleUpdateSmartSnapAnchorOffset,
    handleResetBodyMapZone,
    handleResetFacialAnchorOffsets,
    handleSnapBodyMapPinToMesh,
    handleSnapBodyMapZoneToMesh,
    getCharacterBodyMapContext,
    handleApplyPosturePreset,
    handleInsertContactBeat,
    handleSelectPuppetPart,
    handleResetPuppetJoint,
    handleToggleLimbPin,
    handleSetLimbPinsBatch,
    handleSwapPlantedFoot,
    handleKeyLimbPins,
    handleUnpinAllLimbs,
    handleMirrorFullPuppetPose,
    handleCopyPuppetPoseSide,
    handleSmoothPuppetKeyframes,
    handleCaptureRagdollPose,
    handleSaveCharacterDefaults,
    getCharacterSavedPoses,
    handleResetCharacterPose,
    handleSaveCharacterPose,
    handleOverwriteSavedCharacterPose,
    handleDeleteSavedPoseByTarget,
    handleApplySavedCharacterPose,
    handleRevertCharacterToZero,
    handleResetCharacterToNeutral,
    handleUpdateHandPose,
  } = useStoryPuppetAndSmartSnap({
    store,
    sceneState,
    sceneStateRef,
    activeCharacter,
    selectedIds,
    modifyContext,
    isRecording,
    isPlaying,
    isPreviewMode,
    springBoneDrawMode,
    shaftDrawState,
    playheadRef,
    viewportActionsRef,
    updateStoryScene,
    setSelectedIds,
    setModifyContext,
    setTransformTool,
    setPlayhead,
  });

  const {
    stageSenseTargets,
    setStageSenseTargets,
    pinClickMode,
    setPinClickMode,
    selectedPinTarget,
    setSelectedPinTarget,
    handleUpdateStageSense,
    handleUpdateStageSenseOverride,
    handleResetStageSenseOverride,
    handlePromoteStageSenseTarget,
    handleDropItemToSurface,
    handleQuickWalkToTarget,
    handleQuickSitOnProp,
    handleQuickConverseOverlay,
    handleInitOrUpdatePinPlan,
    handleDeletePinPlan,
    handleSnapRedToPropTop,
    handleMatchRedFrontToCamera,
    handleProcessPinPath,
    handleDirectStageSenseAction,
    handlePreviewSeatContact,
    handleOpenPinPathPlanner,
    handleSaveStorySet,
    handleLoadStorySet,
    handleDeleteStorySet,
    handleResetAnimationKeepSet,
  } = useStoryStageSenseAndPinPath({
    store,
    currentProject,
    currentLevel,
    sceneState,
    activeCharacter,
    leftTab,
    animateSubTab,
    isPreviewMode,
    playheadRef,
    viewportActionsRef,
    updateStoryScene,
    handleUpdateSceneItem,
    setLeftTab: setLeftTabAndOpen,
    setAnimateSubTab,
    setSelectedIds,
    setModifyContext,
    setIsPlaying,
    setIsRecording,
    setPlayhead,
  });

  const storyboardDraft = sceneState.storyboardDraft ?? { scriptText: '', shots: [] };
  const activeStoryboardShot =
    leftTab === 'storyboard' && selectedStoryboardShotId
      ? storyboardDraft.shots.find((s) => s.id === selectedStoryboardShotId) ?? null
      : null;

  // Unified WYSIWYG Shot Preview: compiles Shots 1..N in memory so Shot N always starts
  // from Shot N-1's exact world position, facing, and posture for EVERY motion type.
  const compiledShotPreview = useMemo(() => {
    if (
      viewportPreviewSource !== 'shot' ||
      !activeStoryboardShot ||
      storyboardDraft.shots.length === 0
    ) {
      return null;
    }
    try {
      const shots = storyboardDraft.shots;
      const shotIdx = shots.findIndex((s) => s.id === activeStoryboardShot.id);
      if (shotIdx < 0) return null;
      const { nextScene } = compileStoryboardStateMachine(shots, sceneState, {
        measureItemBounds: (id) => viewportActionsRef.current?.measureItemBounds(id) ?? null,
        sampleGroundY: (x, z, excludePropId) =>
          viewportActionsRef.current?.getSurfaceHeightBelow(x, z, 20, excludePropId) ?? 0,
        coreMotionBindings: currentProject?.coreMotionBindings,
        customMotionLibrary: currentProject?.customMotionLibrary,
      });
      const totalDur = Math.max(0.5, nextScene.duration);
      let startSec = 0;
      for (let i = 0; i < shotIdx; i++) {
        startSec += Math.max(1.0, shots[i].durationSec);
      }
      const durSec = Math.max(1.0, shots[shotIdx].durationSec);
      return {
        previewScene: nextScene,
        shotStartNorm: Math.max(0, Math.min(1, startSec / totalDur)),
        shotEndNorm: Math.max(0, Math.min(1, (startSec + durSec) / totalDur)),
      };
    } catch (err) {
      console.error('Shot preview compile failed:', err);
      return null;
    }
  }, [
    viewportPreviewSource,
    activeStoryboardShot?.id,
    storyboardDraft.shots,
    sceneState.items,
    sceneState.cameras,
    sceneState.pinPathPlans,
    currentProject?.coreMotionBindings,
    currentProject?.customMotionLibrary,
  ]);

  useEffect(() => {
    if (!isPreviewingStoryboardShot || !activeStoryboardShot) return;
    const durSec = Math.max(0.5, activeStoryboardShot.durationSec || 2.5);
    let rafId = 0;
    let lastMs = performance.now();
    const tick = (nowMs: number) => {
      const dtSec = Math.min(0.1, Math.max(0, (nowMs - lastMs) / 1000));
      lastMs = nowMs;
      let hitEnd = false;
      setPreviewShotProgress((prev) => {
        const next = prev + dtSec / durSec;
        if (next >= 1) {
          if (loopStoryboardShotPreview) {
            return next - Math.floor(next);
          }
          hitEnd = true;
          return 1;
        }
        return next;
      });
      if (hitEnd) {
        setIsPreviewingStoryboardShot(false);
        return;
      }
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [
    isPreviewingStoryboardShot,
    loopStoryboardShotPreview,
    activeStoryboardShot?.id,
    activeStoryboardShot?.durationSec,
  ]);

  const handleSelectStoryboardShot = useCallback(
    (shotId: string) => {
      setSelectedStoryboardShotId(shotId);
      setIsPreviewingStoryboardShot(false);
      setPreviewShotProgress(0);
      setViewportPreviewSource('shot');
      setModifyContext({ kind: 'storyboardShot', shotId });
      const shot = (sceneState.storyboardDraft?.shots ?? []).find((s) => s.id === shotId);
      if (shot) {
        if (shot.characterId) {
          setSelectedIds([shot.characterId]);
        }
        viewportActionsRef.current?.frameCameraPreset(shot.cameraFraming);
      }
    },
    [sceneState.storyboardDraft]
  );

  const [showMotionChartModal, setShowMotionChartModal] = useState(false);
  const [showFullMotionBrowser, setShowFullMotionBrowser] = useState(false);
  const nativeStoryLibrary = useMemo(() => buildNativeStoryAnimationLibrary(), []);
  const [autoStageOnGenerate, setAutoStageOnGenerate] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem('story_auto_stage_on_generate') !== '0';
    } catch {
      return true;
    }
  });
  const handleToggleAutoStageOnGenerate = useCallback(() => {
    setAutoStageOnGenerate((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem('story_auto_stage_on_generate', next ? '1' : '0');
      } catch {
        // Ignore storage errors
      }
      return next;
    });
  }, []);

  const handleFocusCamLookTimeline = useCallback(() => {
    setIsPlaying(false);
    setPlayhead(0);
    lastCueSyncPlayheadRef.current = 0;
    const firstCue = (sceneState.cameraLookCues ?? [])
      .filter((c) => c.kind === 'camera')
      .sort((a, b) => a.time - b.time)[0];
    if (firstCue) {
      setModifyContext({ kind: 'cameraLookCue', cueId: firstCue.id });
    }
    if (firstCue?.cameraId) {
      activeCameraIdRef.current = firstCue.cameraId;
      viewportActionsRef.current?.clearCameraPoseOverride();
      setCameraPoseDirty(false);
    }
    updateStoryScene(
      (prev) => ({
        ...prev,
        timelineZoom: 1,
        timelineVisibleTracks: {
          ...(prev.timelineVisibleTracks ?? {}),
          camLook: true,
        },
        ...(firstCue?.cameraId ? { activeCameraId: firstCue.cameraId } : {}),
      }),
      false
    );
  }, [sceneState.cameraLookCues, updateStoryScene]);

  const handleAndActionStoryboard = useCallback(() => {
    const shots = sceneState.storyboardDraft?.shots ?? [];
    if (shots.length === 0) return;
    setIsPreviewingStoryboardShot(false);
    setViewportPreviewSource('main');
    updateStoryScene(
      (prev) => {
        // Auto-promote any World Scatter / World Entity referenced by name in storyboard shots
        // so Board AI shots can pick up, throw, sit on, or step over scanned Stage Sense objects.
        let workingScene = prev;
        if (stageSenseTargets.length > 0) {
          const existingPropNames = new Set(
            prev.items
              .filter((i) => i.kind === 'object')
              .map((i) => i.name.trim().toLowerCase())
          );
          const promotedItems: StorySceneItem[] = [];
          const nextOverrides: Record<string, StoryStageSenseOverride> = {
            ...(prev.stageSense?.overrides ?? {}),
          };
          const promotedTargetIds = new Set<string>();

          for (const shot of shots) {
            const refName = shot.targetPropName?.trim();
            if (!refName) continue;
            if (existingPropNames.has(refName.toLowerCase())) continue;
            const matched = findStageSenseTargetByName(refName, stageSenseTargets);
            if (
              !matched ||
              matched.sourceKind === 'sceneItem' ||
              matched.sourceKind === 'worldTerrainCliff' ||
              promotedTargetIds.has(matched.id)
            ) {
              continue;
            }
            promotedTargetIds.add(matched.id);
            existingPropNames.add(matched.name.trim().toLowerCase());
            const newId = `prop_${uid()}`;
            const promoted = buildPromotedSceneItemFromStageSense(matched, newId);
            promotedItems.push(promoted);
            nextOverrides[matched.id] = {
              ...(nextOverrides[matched.id] ?? {}),
              disabled: true,
            };
            nextOverrides[`ss_item_${newId}`] = {
              ...(nextOverrides[matched.id] ?? {}),
              disabled: false,
              tags: [...matched.tags],
              physicsReady: matched.physicsReady,
            };
          }

          if (promotedItems.length > 0) {
            workingScene = {
              ...prev,
              items: [...prev.items, ...promotedItems],
              stageSense: {
                ...DEFAULT_STAGE_SENSE_CONFIG,
                ...(prev.stageSense ?? {}),
                overrides: nextOverrides,
              },
            };
          }
        }

        const compiled = compileStoryboardToScene(shots, workingScene, {
          measureItemBounds: (id) =>
            viewportActionsRef.current?.measureItemBounds(id) ?? null,
          sampleGroundY: (x, z, excludePropId) =>
            viewportActionsRef.current?.getSurfaceHeightBelow(x, z, 20, excludePropId) ?? 0,
          coreMotionBindings: currentProject?.coreMotionBindings,
          customMotionLibrary: currentProject?.customMotionLibrary,
        }).nextScene;
        return {
          ...compiled,
          timelineZoom: 1,
          timelineVisibleTracks: {
            ...(compiled.timelineVisibleTracks ?? {}),
            camLook: true,
          },
        };
      },
      { label: 'AND ACTION! (Compile Storyboard)' }
    );
    setPlayhead(0);
    setIsPlaying(true);
  }, [
    sceneState.storyboardDraft,
    stageSenseTargets,
    updateStoryScene,
    currentProject?.coreMotionBindings,
    currentProject?.customMotionLibrary,
  ]);

  const handleAddStoryboardShotToTimeline = useCallback(
    (shotId: string) => {
      const shots = sceneState.storyboardDraft?.shots ?? [];
      if (shots.length === 0) return;
      setIsPreviewingStoryboardShot(false);
      setViewportPreviewSource('main');
      let startNorm = 0;
      updateStoryScene(
        (prev) => {
          const res = bakeSingleStoryboardShotToScene(shotId, shots, prev, {
            measureItemBounds: (id) =>
              viewportActionsRef.current?.measureItemBounds(id) ?? null,
            sampleGroundY: (x, z, excludePropId) =>
              viewportActionsRef.current?.getSurfaceHeightBelow(x, z, 20, excludePropId) ?? 0,
          });
          startNorm = res.shotStartNorm;
          return res.nextScene;
        },
        { label: 'Add Shot to Timeline' }
      );
      setPlayhead(startNorm);
    },
    [sceneState.storyboardDraft, updateStoryScene]
  );

  const [headPuppet, setHeadPuppet] = useState<HeadPuppetSettings>({
    mode: 'off',
    smoothing: 0.16,
    range: 1.0,
    lockTilt: false,
    lockTurn: false,
  });
  const [liveFaceCamOpen, setLiveFaceCamOpen] = useState(false);
  const [liveFaceTuning, setLiveFaceTuning] = useState<LiveFaceRigTuning>(() =>
    loadLiveFaceRigTuning()
  );
  const [liveFaceCalibration, setLiveFaceCalibration] =
    useState<LiveFaceCalibrationProfile | null>(() => loadLiveFaceCalibration());
  const [liveFaceRecenterNonce, setLiveFaceRecenterNonce] = useState(0);
  const [lastLiveFaceTake, setLastLiveFaceTake] = useState<{
    charId: string;
    charName: string;
    startTimeNorm: number;
    frameCount: number;
    hasVoice: boolean;
  } | null>(null);
  const liveFaceCaptureRef = useRef<LiveFaceCaptureFrame | null>(null);
  const [previewTeethOpenCharId, setPreviewTeethOpenCharId] = useState<string | null>(null);

  useEffect(() => {
    saveLiveFaceRigTuning(liveFaceTuning);
  }, [liveFaceTuning]);

  useEffect(() => {
    saveLiveFaceCalibration(liveFaceCalibration);
  }, [liveFaceCalibration]);

  useEffect(() => {
    if (leftTab === 'animate' && animateSubTab === 'face') {
      setActiveViewAngle('H');
      const raf = requestAnimationFrame(() => {
        viewportActionsRef.current?.snapViewAngle('H');
      });
      return () => cancelAnimationFrame(raf);
    }
  }, [leftTab, animateSubTab]);
  useEffect(() => {
    const isDesignerContext =
      modifyContext?.kind === 'motionPreset' ||
      modifyContext?.kind === 'actionDesigner' ||
      modifyContext?.kind === 'gestureDesigner';
    if (isDesignerContext) {
      setDesignerStageActive(true);
    } else {
      setDesignerPreview((prev) => (prev ? null : prev));
    }
  }, [modifyContext?.kind]);

  useEffect(() => {
    if (isPreviewMode) {
      setDesignerPreview((prev) => (prev ? null : prev));
    }
  }, [isPreviewMode]);

  // Register contextual Story Director AI bridge
  useRegisterStudioAiBridge({
    id: 'story-director',
    context: 'story',
    title: 'Story Director AI',
    subtitle: 'Turns scripts or stage notes into blocked motion layers, eye-lines, dialogue timing, and camera cuts.',
    saveLabel: 'Apply to Story Timeline',
    getSnapshot: () => ({
      durationSec: sceneState.duration,
      lookPresetId: sceneState.look.presetId,
      activeCameraId: sceneState.activeCameraId,
      characters: sceneState.items
        .filter((i) => i.kind === 'character')
        .map((c) => ({
          id: c.id,
          name: c.name,
          position: c.position,
          rotationDeg: c.rotationDeg,
          expressionId: c.expressionId,
          dialogueText: c.dialogueText,
          motionChainCount: (c.motionChain ?? []).length,
        })),
      objects: sceneState.items
        .filter((i) => i.kind === 'object')
        .map((o) => ({ id: o.id, name: o.name, position: o.position })),
      cameras: sceneState.cameras.map((cam) => ({
        id: cam.id,
        name: cam.name,
        position: cam.position,
      })),
    }),
    applyResult: (rawData, options) => {
      const { nextScene, summary } = sanitizeAndApplyStoryDirectorResult(sceneState, rawData, {
        modifyExisting: options?.modifyExisting ?? true,
      });
      updateStoryScene(() => nextScene, { label: 'AI Direct Scene' });
      return summary;
    },
  });

  const setActiveStoryActorTarget = store.setActiveStoryActorTarget;
  useEffect(() => {
    setActiveStoryActorTarget(activeCharacter?.actorTarget ?? null);
  }, [activeCharacter?.actorTarget, setActiveStoryActorTarget]);

  const selectedCharacterName = useMemo(() => {
    const selectedChar = sceneState.items.find(
      (i) => selectedIds.includes(i.id) && i.kind === 'character'
    );
    if (selectedChar) return selectedChar.name;
    const primaryItem = selectedIds[0]
      ? sceneState.items.find((i) => i.id === selectedIds[0])
      : null;
    if (primaryItem?.parentItemId) {
      const parentChar = sceneState.items.find(
        (i) => i.id === primaryItem.parentItemId && i.kind === 'character'
      );
      if (parentChar) return parentChar.name;
    }
    return 'None';
  }, [selectedIds, sceneState.items]);

  useEffect(() => {
    const validIds = new Set([
      ...sceneState.items.map((i) => i.id),
      ...sceneState.lights.map((l) => l.id),
      ...sceneState.cameras.map((c) => c.id),
    ]);
    setSelectedIds((prev) => {
      const next = prev.filter((id) => validIds.has(id));
      return next.length !== prev.length ? next : prev;
    });
  }, [currentProject?.id, sceneState.items, sceneState.lights, sceneState.cameras]);

  useEffect(() => {
    if (sceneState.activeCameraId === 'studio') {
      setActiveViewportFov(45);
    } else {
      const cam = sceneState.cameras.find((c) => c.id === sceneState.activeCameraId);
      if (cam) setActiveViewportFov(cam.fov);
    }
  }, [sceneState.activeCameraId, sceneState.cameras]);

  const activeSceneryDomain: StorySceneryDomainId | null =
    leftTab === 'look' && modifyContext?.kind === 'worldScenery' ? modifyContext.domain : null;
  const isEditingScenery =
    leftTab === 'look' &&
    (lookSubTab === 'scenery' || modifyContext?.kind === 'worldScenery');
  const sceneryBrushActive = Boolean(
    activeSceneryDomain &&
      sceneState.worldImported &&
      (sceneryTool === 'terrain' ||
        (activeSceneryDomain === 'buildings' && sceneryTool === 'add'))
  );

  // Auto-tuck bottom timeline while sculpting/editing scenery in Look, and restore when switching away
  useEffect(() => {
    const wasEditing = prevLookSceneryEditingRef.current;
    if (isEditingScenery && !wasEditing) {
      setTimelineTucked(true);
    } else if (!isEditingScenery && wasEditing) {
      setTimelineTucked(false);
    }
    prevLookSceneryEditingRef.current = isEditingScenery;
    if (!activeSceneryDomain) {
      setSceneryTool((prev) => (prev === 'move' ? prev : 'move'));
      setSceneryEraseLock(false);
    }
  }, [isEditingScenery, activeSceneryDomain]);

  const sceneryEraseActive = sceneryBrushActive && (sceneryEraseLock || sceneryAltHeld);

  // Exit SSS or Surface Micro-Fur painting cleanly on Escape
  useEffect(() => {
    if (!sssPaintSession && !surfaceMicroPaintSession) return;
    const onKeyDown = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape' && !ev.defaultPrevented) {
        setSssPaintSessionRaw(null);
        setSurfaceMicroPaintSessionRaw(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [sssPaintSession, surfaceMicroPaintSession]);

  // Track Alt (contextual erase) and Esc (disarm when idle) cleanly while a Scenery brush is armed
  useEffect(() => {
    if (!sceneryBrushActive) {
      setSceneryAltHeld(false);
      setSceneryDragPreview(null);
      return;
    }
    const onKeyDown = (ev: KeyboardEvent) => {
      if (ev.key === 'Alt') {
        ev.preventDefault();
        setSceneryAltHeld(true);
      } else if (ev.key === 'Escape' && !ev.defaultPrevented) {
        setSceneryEraseLock(false);
        setSceneryTool('move');
      }
    };
    const onKeyUp = (ev: KeyboardEvent) => {
      if (ev.key === 'Alt') {
        setSceneryAltHeld(false);
      }
    };
    const onBlur = () => setSceneryAltHeld(false);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
    };
  }, [sceneryBrushActive]);

  // Esc exits Play Show fullscreen preview cleanly
  useEffect(() => {
    if (!isPreviewMode) return;
    const onKey = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') {
        setIsPreviewMode(false);
        setIsPlaying(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isPreviewMode]);

  const handleStoryUndo = useCallback(() => {
    if (!store.canUndo) return;
    viewportActionsRef.current?.clearCameraPoseOverride();
    setCameraPoseDirty(false);
    store.undo();
  }, [store]);

  const handleStoryRedo = useCallback(() => {
    if (!store.canRedo) return;
    viewportActionsRef.current?.clearCameraPoseOverride();
    setCameraPoseDirty(false);
    store.redo();
  }, [store]);

  const storyUndoStateRef = useRef({
    canUndo: store.canUndo,
    canRedo: store.canRedo,
    handleStoryUndo,
    handleStoryRedo,
  });
  storyUndoStateRef.current = {
    canUndo: store.canUndo,
    canRedo: store.canRedo,
    handleStoryUndo,
    handleStoryRedo,
  };

  // Global Story section keyboard Undo / Redo shortcuts (Ctrl/Cmd+Z, Ctrl/Cmd+Shift+Z, Ctrl/Cmd+Y)
  useEffect(() => {
    const onKeyDown = (ev: KeyboardEvent) => {
      if (ev.defaultPrevented || !(ev.ctrlKey || ev.metaKey) || ev.altKey) return;
      const target = ev.target as HTMLElement | null;
      if (target) {
        const tag = target.tagName;
        if (
          tag === 'INPUT' ||
          tag === 'TEXTAREA' ||
          tag === 'SELECT' ||
          target.isContentEditable
        ) {
          const inputType = (target as HTMLInputElement).type;
          if (
            tag !== 'INPUT' ||
            (inputType !== 'range' &&
              inputType !== 'checkbox' &&
              inputType !== 'button' &&
              inputType !== 'color')
          ) {
            return;
          }
        }
      }
      const cur = storyUndoStateRef.current;
      const key = ev.key.toLowerCase();
      if (key === 'z') {
        if (ev.shiftKey) {
          if (cur.canRedo) {
            ev.preventDefault();
            cur.handleStoryRedo();
          }
        } else if (cur.canUndo) {
          ev.preventDefault();
          cur.handleStoryUndo();
        }
      } else if (key === 'y') {
        if (cur.canRedo) {
          ev.preventDefault();
          cur.handleStoryRedo();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  useEffect(
    () => () => {
      if (countdownTimerRef.current !== null) {
        window.clearInterval(countdownTimerRef.current);
      }
    },
    []
  );

  const handleApplyCinemaPreset = useCallback(
    (presetId: StoryCinemaPresetId) => {
      const def = STORY_CINEMA_PRESETS.find((p) => p.id === presetId);
      if (!def) return;
      updateStoryScene(
        (prev) => ({
          ...prev,
          look: {
            ...prev.look,
            ...(def.lookExtras ?? {}),
            cinema: { ...def.cinema },
          },
        }),
        { label: `Cinema Look: ${def.label}` }
      );
    },
    [updateStoryScene]
  );

  const handleViewportSelectIds = useCallback(
    (ids: string[]) => {
      setSelectedIds(ids);
      const firstId = ids[0];
      if (!firstId) {
        setModifyContext(null);
        return;
      }
      if (sceneState.items.some((i) => i.id === firstId)) {
        setModifyContext({ kind: 'sceneItem', itemId: firstId });
      } else if (sceneState.lights.some((l) => l.id === firstId)) {
        setModifyContext({ kind: 'light', lightId: firstId });
      } else if ((sceneState.lightShafts ?? []).some((s) => s.id === firstId)) {
        setModifyContext({ kind: 'lightShaft', shaftId: firstId });
      } else if (sceneState.cameras.some((c) => c.id === firstId)) {
        setModifyContext({ kind: 'camera', cameraId: firstId });
      }
    },
    [sceneState.items, sceneState.lights, sceneState.lightShafts, sceneState.cameras]
  );

  const handleSelectAndFocus = useCallback(
    (id: string, kind: 'sceneItem' | 'light' | 'lightShaft' | 'camera', shouldFocus = false) => {
      setSelectedIds([id]);
      if (kind === 'sceneItem') setModifyContext({ kind: 'sceneItem', itemId: id });
      else if (kind === 'light') setModifyContext({ kind: 'light', lightId: id });
      else if (kind === 'lightShaft') {
        setModifyContext({ kind: 'lightShaft', shaftId: id });
        setShaftHandleMode('whole');
      } else setModifyContext({ kind: 'camera', cameraId: id });
      if (shouldFocus) {
        viewportActionsRef.current?.focusTarget(id);
      }
    },
    []
  );

  const handleUpdateLight = useCallback(
    (id: string, patch: Partial<StoryLightItem>) => {
      updateStoryScene(
        (prev) => {
          const nextLights = prev.lights.map((l) => (l.id === id ? { ...l, ...patch } : l));
          const updated = nextLights.find((l) => l.id === id);
          let nextLook = prev.look;
          if (
            updated &&
            updated.kind === 'directional' &&
            !updated.isolateToTarget &&
            (patch.position || patch.target || patch.kind === 'directional')
          ) {
            const dx = updated.position[0] - updated.target[0];
            const dy = updated.position[1] - updated.target[1];
            const dz = updated.position[2] - updated.target[2];
            const dist = Math.hypot(dx, dy, dz);
            if (dist > 0.2) {
              const azDeg = Math.round(((Math.atan2(dx, dz) * 180) / Math.PI + 360) % 360);
              const elDeg = Math.round(
                Math.max(8, Math.min(85, (Math.asin(Math.max(-1, Math.min(1, dy / dist))) * 180) / Math.PI))
              );
              nextLook = {
                ...prev.look,
                sunAngleDeg: azDeg,
                sunElevationDeg: elDeg,
              };
            }
          }
          return {
            ...prev,
            look: nextLook,
            lights: nextLights,
          };
        },
        { label: 'Edit Light', coalesceKey: `story:light:${id}` }
      );
    },
    [updateStoryScene]
  );

  const handleUpdateCamera = useCallback(
    (id: string, patch: Partial<StoryCameraItem>) => {
      updateStoryScene(
        (prev) => ({
          ...prev,
          cameras: prev.cameras.map((cam) => {
            if (cam.id !== id) return cam;
            if (cam.locked && patch.locked !== false) {
              const {
                position: _position,
                target: _target,
                followOffset: _followOffset,
                lookAtItemId: _lookAtItemId,
                followItemId: _followItemId,
                ...allowedPatch
              } = patch;
              return Object.keys(allowedPatch).length > 0 ? { ...cam, ...allowedPatch } : cam;
            }
            return { ...cam, ...patch };
          }),
        }),
        { label: 'Edit Camera', coalesceKey: `story:camera:${id}` }
      );
    },
    [updateStoryScene]
  );

  const handleToggleVisibility = useCallback(
    (id: string, kind: 'sceneItem' | 'light' | 'lightShaft' | 'camera') => {
      if (kind === 'sceneItem') {
        updateStoryScene((prev) => ({
          ...prev,
          items: prev.items.map((item) =>
            item.id === id ? { ...item, visible: !item.visible } : item
          ),
        }));
      } else if (kind === 'light') {
        updateStoryScene((prev) => ({
          ...prev,
          lights: prev.lights.map((l) =>
            l.id === id ? { ...l, visible: !l.visible } : l
          ),
        }));
      } else if (kind === 'lightShaft') {
        updateStoryScene((prev) => ({
          ...prev,
          lightShafts: (prev.lightShafts ?? []).map((s) =>
            s.id === id ? { ...s, enabled: !s.enabled } : s
          ),
        }));
      } else if (kind === 'camera') {
        updateStoryScene((prev) => ({
          ...prev,
          cameras: prev.cameras.map((c) =>
            c.id === id ? { ...c, visible: c.visible === false ? true : false } : c
          ),
        }));
      }
    },
    [updateStoryScene]
  );

  const handleToggleCameraIcons = useCallback(() => {
    updateStoryScene((prev) => ({
      ...prev,
      showCameraIcons: prev.showCameraIcons === true ? false : true,
    }));
  }, [updateStoryScene]);

  const handleToggleLightIcons = useCallback(() => {
    updateStoryScene((prev) => ({
      ...prev,
      showLightIcons: prev.showLightIcons === false ? true : false,
    }));
  }, [updateStoryScene]);

  const handleToggleLock = useCallback(
    (id: string, kind: 'sceneItem' | 'light' | 'lightShaft' | 'camera') => {
      updateStoryScene((prev) => ({
        ...prev,
        items:
          kind === 'sceneItem'
            ? prev.items.map((i) => (i.id === id ? { ...i, locked: !i.locked } : i))
            : prev.items,
        lights:
          kind === 'light'
            ? prev.lights.map((l) => (l.id === id ? { ...l, locked: !l.locked } : l))
            : prev.lights,
        lightShafts:
          kind === 'lightShaft'
            ? (prev.lightShafts ?? []).map((s) =>
                s.id === id ? { ...s, locked: !s.locked } : s
              )
            : prev.lightShafts,
        cameras:
          kind === 'camera'
            ? prev.cameras.map((c) => (c.id === id ? { ...c, locked: !c.locked } : c))
            : prev.cameras,
      }));
    },
    [updateStoryScene]
  );

  const handleDeleteSceneEntity = useCallback(
    (id: string, kind: 'sceneItem' | 'light' | 'lightShaft' | 'camera') => {
      if (kind === 'lightShaft') {
        setShaftDrawState((prev) => (prev?.shaftId === id ? null : prev));
      }
      updateStoryScene(
        (prev) => ({
          ...prev,
          activeCameraId:
            kind === 'camera' && prev.activeCameraId === id ? 'studio' : prev.activeCameraId,
          cameras: kind === 'camera' ? prev.cameras.filter((c) => c.id !== id) : prev.cameras,
          lights: kind === 'light' ? prev.lights.filter((l) => l.id !== id) : prev.lights,
          lightShafts:
            kind === 'lightShaft'
              ? (prev.lightShafts ?? []).filter((s) => s.id !== id)
              : kind === 'sceneItem'
              ? (prev.lightShafts ?? []).map((s) =>
                  s.anchorItemId === id ? { ...s, anchorItemId: null } : s
                )
              : prev.lightShafts,
          look:
            kind === 'light' && prev.look.soloLightId === id
              ? { ...prev.look, soloLightId: null }
              : prev.look,
          items:
            kind === 'sceneItem'
              ? prev.items
                  .filter((i) => i.id !== id)
                  .map((i) =>
                    i.parentItemId === id
                      ? { ...i, parentItemId: null, attachJoint: undefined }
                      : i
                  )
              : prev.items,
        }),
        true
      );
      setSelectedIds((prev) => prev.filter((x) => x !== id));
      setModifyContext((prev) => {
        if (!prev) return null;
        if (prev.kind === 'sceneItem' && prev.itemId === id) return null;
        if (prev.kind === 'light' && prev.lightId === id) return null;
        if (prev.kind === 'lightShaft' && prev.shaftId === id) return null;
        if (prev.kind === 'camera' && prev.cameraId === id) return null;
        return prev;
      });
    },
    [updateStoryScene]
  );

  const handleDeleteHeroSetPiece = useCallback(
    (scatterId: string, label?: string) => {
      store.deleteScatterItem(scatterId, label);
      removeHiddenScatterId(scatterId);
      setModifyContext((prev) =>
        prev?.kind === 'livingElement' &&
        prev.element === 'heroSetPiece' &&
        prev.id === scatterId
          ? null
          : prev
      );
    },
    [store]
  );

  // Auto-select newly placed Story props (e.g. crafted Silvan Sliced Log from Tree Maker)
  useEffect(() => {
    const onSelectStoryItem = (ev: Event) => {
      const itemId = (ev as CustomEvent<{ itemId?: string }>).detail?.itemId;
      if (!itemId) return;
      setLeftTab('scene');
      setSelectedIds([itemId]);
      setModifyContext({ kind: 'sceneItem', itemId });
    };
    window.addEventListener('storymaker:select-story-item', onSelectStoryItem);
    return () => window.removeEventListener('storymaker:select-story-item', onSelectStoryItem);
  }, []);

  const handleAttachPropToParent = useCallback(
    (propId: string, parentItemId: string | null, attachJoint?: StoryAttachJoint) => {
      const targetItem = sceneState.items.find((i) => i.id === propId);
      const parentItem = parentItemId
        ? sceneState.items.find((i) => i.id === parentItemId)
        : null;
      const isFx = targetItem?.kind === 'fx';
      const resolvedJoint: StoryAttachJoint | undefined = parentItemId
        ? parentItem?.kind === 'object'
          ? 'root'
          : attachJoint ?? (isFx ? 'head' : 'rightHand')
        : undefined;
      const defaultAttachOffset: [number, number, number] = !parentItemId
        ? [0.8, 0, 0]
        : isFx && resolvedJoint === 'head'
        ? [0, 0.35, 0]
        : [0, 0, 0];
      handleUpdateSceneItem(propId, {
        parentItemId,
        attachJoint: resolvedJoint,
        position: defaultAttachOffset,
      });
    },
    [handleUpdateSceneItem, sceneState.items]
  );

  const resolveDefaultLightTargetItem = useCallback(
    (explicitTargetId?: string | null): StorySceneItem | null => {
      if (explicitTargetId !== undefined) {
        return explicitTargetId
          ? sceneState.items.find((i) => i.id === explicitTargetId) ?? null
          : null;
      }
      const selectedTarget = sceneState.items.find(
        (i) => i.id === selectedIds[0] && (i.kind === 'character' || i.kind === 'object')
      );
      if (selectedTarget) return selectedTarget;
      const selectedLight = sceneState.lights.find((l) => l.id === selectedIds[0]);
      if (selectedLight?.assignedItemId) {
        const linked = sceneState.items.find((i) => i.id === selectedLight.assignedItemId);
        if (linked) return linked;
      }
      return activeCharacter;
    },
    [activeCharacter, sceneState.items, sceneState.lights, selectedIds]
  );

  const handleAddLight = useCallback(
    (
      kindOrOpts?:
        | StoryLightKind
        | {
            role?: StoryLightRole;
            kind?: StoryLightKind;
            targetItemId?: string | null;
          }
    ) => {
      const explicitKind = typeof kindOrOpts === 'string' ? kindOrOpts : kindOrOpts?.kind;
      const isSun = explicitKind === 'directional';
      const hasCanonicalSun = sceneState.lights.some((l) => l.id === 'light_key_sun');
      const hasAnySun = sceneState.lights.some((l) => l.kind === 'directional');
      const newId = isSun && !hasCanonicalSun ? 'light_key_sun' : `light_${uid()}`;
      const idx = sceneState.lights.length + 1;
      const optsObj = typeof kindOrOpts === 'object' ? kindOrOpts : undefined;

      let newLight: StoryLightItem;
      let actionLabel = 'Add Studio Light';

      if (isSun) {
        newLight = {
          id: newId,
          name: hasAnySun ? `Sun Light ${idx}` : 'Key Sun Light',
          kind: 'directional',
          role: optsObj?.role ?? 'key',
          color: '#FFF5E0',
          intensity: 1.75,
          softness: 0.45,
          castShadow: true,
          position: [6, 10, 7],
          target: [0, 0.8, 0],
          visible: true,
          locked: false,
        };
        actionLabel = 'Add Key Sun Light';
      } else {
        const targetItem = resolveDefaultLightTargetItem(optsObj?.targetItemId);
        const role =
          optsObj?.role ??
          detectNextMissingLightRole(sceneState.lights, {
            targetCharId: targetItem?.id ?? null,
            worldId: sceneState.activeStoryWorldId,
          });
        const existingOnTarget = targetItem
          ? sceneState.lights.filter((l) => l.assignedItemId === targetItem.id)
          : sceneState.lights;
        newLight = buildStudioLightForRole({
          id: newId,
          role,
          existingCount: sceneState.lights.length,
          targetItem,
          worldId: sceneState.activeStoryWorldId,
          kindOverride: explicitKind,
          existingLightsOnTarget: existingOnTarget,
        });
        actionLabel = `Add ${getLightRoleLabel(role)} Light`;
      }

      updateStoryScene(
        (prev) => {
          const taggedLight: StoryLightItem = prev.activeStoryWorldId
            ? { ...newLight, worldId: prev.activeStoryWorldId }
            : newLight;
          return {
            ...prev,
            lights: isSun ? [taggedLight, ...prev.lights] : [...prev.lights, taggedLight],
          };
        },
        { label: actionLabel }
      );
      setSelectedIds([newId]);
      setModifyContext({ kind: 'light', lightId: newId });
      setLeftTab('scene');
    },
    [
      resolveDefaultLightTargetItem,
      sceneState.activeStoryWorldId,
      sceneState.lights,
      updateStoryScene,
    ]
  );

  const handleFindOrAddLightRole = useCallback(
    (role: StoryLightRole, targetCharId?: string | null) => {
      const targetItem = resolveDefaultLightTargetItem(targetCharId);
      const existing = findLightByRole(sceneState.lights, role, {
        targetCharId: targetItem?.id ?? null,
        worldId: sceneState.activeStoryWorldId,
      });
      if (existing) {
        if (!existing.visible) {
          handleUpdateLight(existing.id, { visible: true });
        }
        setSelectedIds([existing.id]);
        setModifyContext({ kind: 'light', lightId: existing.id });
        setLeftTab('scene');
        return;
      }
      handleAddLight({ role, targetItemId: targetItem?.id ?? null });
    },
    [
      handleAddLight,
      handleUpdateLight,
      resolveDefaultLightTargetItem,
      sceneState.activeStoryWorldId,
      sceneState.lights,
    ]
  );

  const handleUpdateStudioCamera = useCallback(
    (pose: { position: [number, number, number]; target: [number, number, number]; fov: number }) => {
      updateStoryScene((prev) => {
        const cur = prev.studioCamera;
        if (
          cur &&
          cur.position[0] === pose.position[0] &&
          cur.position[1] === pose.position[1] &&
          cur.position[2] === pose.position[2] &&
          cur.target[0] === pose.target[0] &&
          cur.target[1] === pose.target[1] &&
          cur.target[2] === pose.target[2] &&
          (cur.fov ?? 45) === pose.fov
        ) {
          return prev;
        }
        return { ...prev, studioCamera: pose };
      }, false);
    },
    [updateStoryScene]
  );

  const isStudioCameraMoved = useMemo(() => {
    const sc = sceneState.studioCamera;
    if (!sc) return false;
    return (
      Math.hypot(sc.position[0] - 4.8, sc.position[1] - 3.2, sc.position[2] - 6.2) > 0.08 ||
      Math.hypot(sc.target[0], sc.target[1] - 0.85, sc.target[2]) > 0.08 ||
      Math.abs((sc.fov ?? 45) - 45) > 0.5
    );
  }, [sceneState.studioCamera]);

  const handleResetStudioCamera = useCallback(() => {
    setActiveViewAngle(null);
    viewportActionsRef.current?.resetStudioCamera();
    updateStoryScene((prev) => {
      if (!prev.studioCamera) return prev;
      return { ...prev, studioCamera: undefined };
    }, false);
  }, [updateStoryScene]);

  const handleSetStudioHome = useCallback(() => {
    if (sceneState.activeCameraId !== 'studio') return;
    const pose =
      viewportActionsRef.current?.getStudioCameraPose() ??
      viewportActionsRef.current?.getCameraPose() ??
      sceneState.studioCamera;
    if (!pose) return;
    const savedPose = {
      position: [...pose.position] as [number, number, number],
      target: [...pose.target] as [number, number, number],
      fov: pose.fov ?? 45,
    };
    updateStoryScene((prev) => ({
      ...prev,
      studioHomeCamera: savedPose,
    }), true);
  }, [sceneState.activeCameraId, sceneState.studioCamera, updateStoryScene]);

  const handleGoStudioHome = useCallback(() => {
    const homePose = sceneState.studioHomeCamera;
    if (!homePose) return;
    const exactHome = {
      position: [...homePose.position] as [number, number, number],
      target: [...homePose.target] as [number, number, number],
      fov: homePose.fov ?? 45,
    };
    setActiveViewAngle(null);
    setOrthoLockMode('off');
    viewportActionsRef.current?.goToStudioCameraPose(exactHome);
    if (sceneState.activeCameraId !== 'studio') {
      handleSelectActiveCamera('studio');
    }
    updateStoryScene((prev) => ({
      ...prev,
      studioCamera: exactHome,
    }), false);
  }, [
    handleSelectActiveCamera,
    sceneState.activeCameraId,
    sceneState.studioHomeCamera,
    updateStoryScene,
  ]);

  const handleAddCamera = useCallback(() => {
    const pose =
      viewportActionsRef.current?.getStudioCameraPose() ??
      sceneState.studioCamera ??
      viewportActionsRef.current?.getCameraPose();
    const newId = `cam_${uid()}`;
    const idx = sceneState.cameras.length + 1;
    const newCam: StoryCameraItem = {
      id: newId,
      name: `Camera ${idx}`,
      position: pose?.position ?? [4.8, 3.2, 6.2],
      target: pose?.target ?? [0, 0.85, 0],
      fov: pose?.fov ?? 45,
      locked: false,
      dofEnabled: false,
      lookAtItemId: null,
    };
    if (switchLiveOnAdd) {
      setActiveViewAngle(null);
      lastCueSyncPlayheadRef.current = playheadRef.current;
      activeCameraIdRef.current = newId;
      viewportActionsRef.current?.clearCameraPoseOverride();
      setCameraPoseDirty(false);
    }
    updateStoryScene(
      (prev) => ({
        ...prev,
        cameras: [
          ...prev.cameras,
          prev.activeStoryWorldId
            ? { ...newCam, worldId: prev.activeStoryWorldId }
            : newCam,
        ],
        ...(switchLiveOnAdd ? { activeCameraId: newId } : {}),
      }),
      true
    );
    setSelectedIds([newId]);
    setModifyContext({ kind: 'camera', cameraId: newId });
    setLeftTab('scene');
  }, [sceneState.cameras.length, sceneState.studioCamera, switchLiveOnAdd, updateStoryScene]);

  const handleMatchCameraToCurrentView = useCallback(
    (camId: string) => {
      const targetCam = sceneState.cameras.find((c) => c.id === camId);
      if (targetCam?.locked) return;
      const pose = viewportActionsRef.current?.getCameraPose();
      if (!pose) return;
      handleUpdateCamera(camId, {
        position: pose.position,
        target: pose.target,
        fov: pose.fov,
      });
    },
    [handleUpdateCamera, sceneState.cameras]
  );

  const handleApplyBackdrop = useCallback(
    (backdropId: string) => {
      const bd = STORY_BACKDROPS.find((b) => b.id === backdropId);
      if (!bd) return;
      updateStoryScene(
        (prev) => {
          const nextWorldImported = Boolean(bd.worldImported);
          return {
            ...prev,
            worldImported: nextWorldImported,
            items: regroundStoryItemsForWorldToggle(
              prev.items,
              prev.worldImported,
              nextWorldImported,
              currentLevel
            ),
            cameras: shiftStoryCamerasForWorldToggle(
              prev.cameras,
              prev.worldImported,
              nextWorldImported,
              currentLevel
            ),
            look: {
              ...prev.look,
              backdropId: bd.id,
              skyColor: bd.skyColor,
              fogColor: bd.skyColor,
            },
          };
        },
        true
      );
    },
    [currentLevel, updateStoryScene]
  );

  const handleAddAssetToScene = useCallback(
    (asset: StoryAssetPreviewTarget, dropPosition?: [number, number, number]) => {
      if (asset.kind === 'backdrop') {
        handleApplyBackdrop(asset.backdropId);
        return;
      }
      if (asset.kind === 'animation') {
        const targetChar =
          activeCharacter ?? sceneState.items.find((i) => i.kind === 'character') ?? null;
        if (targetChar) {
          const cal = asset.preset.calibration ?? {};
          const mask =
            asset.preset.defaultBodyMask ??
            (asset.preset.upperBodyFriendly ? 'upperBody' : 'fullBody');
          const safeDur = Math.max(1, sceneState.duration);
          const trimStart = Math.max(0, Math.min(0.95, cal.trimStartNorm ?? 0));
          const trimEnd = Math.max(trimStart + 0.05, Math.min(1, cal.trimEndNorm ?? 1));
          const speed = cal.speed ?? 1;
          const srcDur = Math.max(0.25, asset.preset.duration || 1.2);
          const trimmedSec = srcDur * (trimEnd - trimStart);
          const clipNorm = clampNum(trimmedSec / Math.max(0.1, speed) / safeDur, 0.05, 0.92);
          const existing = targetChar.motionChain ?? [];
          const isOverlayMask = mask !== 'fullBody';
          const baseOnly = existing.filter((s) => !s.bodyMask || s.bodyMask === 'fullBody');
          const baseSpans = resolveMotionChainSpans(baseOnly);
          const { startTime, durationNorm: resolvedDurNorm } = isOverlayMask
            ? {
                startTime: clampNum(playhead, 0, 0.92),
                durationNorm: clampNum(clipNorm, 0.05, Math.max(0.05, 1 - clampNum(playhead, 0, 0.92))),
              }
            : resolveBaseClipInsertWindow(baseSpans, playhead, clipNorm);
          const step: StoryMotionChainStep = {
            id: `mstep_${uid()}`,
            ...(sceneState.activeStoryWorldId ? { worldId: sceneState.activeStoryWorldId } : {}),
            slot: asset.preset.slot,
            label: asset.preset.name,
            presetId: asset.preset.id,
            speed,
            mirror: Boolean(cal.mirror),
            holdPose: false,
            loop: asset.preset.loop,
            blendIn: asset.preset.blendInSec ?? 0.25,
            blendOut: asset.preset.blendOutSec ?? 0.25,
            startTime,
            durationNorm: resolvedDurNorm,
            sourceDurationSec: srcDur,
            trimStartSec: trimStart * srcDur,
            bodyMask: mask,
            autoTravel: isLocomotionSlot(asset.preset.slot) ? !cal.lockRootXZ : undefined,
            mixControl:
              cal.lockRootXZ || cal.lockRootY || cal.hipRotationWeight !== undefined
                ? {
                    lockRootXZ: cal.lockRootXZ,
                    lockRootY: cal.lockRootY,
                    hipRotationWeight: cal.hipRotationWeight,
                  }
                : undefined,
          };
          handleUpdateSceneItem(targetChar.id, {
            motionChain: [...existing, step],
            puppetPose: undefined,
          });
          setSelectedIds([targetChar.id]);
        }
        return;
      }
      const newId = `story_${uid()}`;
      const nonAudioItems = sceneState.items.filter((i) => i.kind !== 'audio');
      const isOccupied = (cx: number, cz: number) =>
        nonAudioItems.some(
          (item) => Math.hypot(item.position[0] - cx, item.position[2] - cz) < 0.65
        );
      const candidateX = [0, -1.25, 1.25, -2.5, 2.5, -3.75, 3.75];
      const freeX = candidateX.find((x) => !isOccupied(x, 0));
      const defaultX =
        freeX !== undefined ? freeX : ((nonAudioItems.length % 5) - 2) * 1.25;
      const spawnX = dropPosition ? dropPosition[0] : defaultX;
      const spawnZ = dropPosition ? dropPosition[2] : 0;
      const defaultTerrainY =
        sceneState.worldImported && currentLevel
          ? Math.round(sampleStoryWorldGroundY(currentLevel, spawnX, spawnZ) * 1000) / 1000
          : 0;
      const spawnY = dropPosition
        ? sceneState.worldImported
          ? dropPosition[1]
          : 0
        : defaultTerrainY;
      const spawnPos: [number, number, number] = [spawnX, spawnY, spawnZ];

      let newItem: StorySceneItem;
      if (asset.kind === 'character') {
        const targetEntityId =
          'entityId' in asset.actorTarget ? asset.actorTarget.entityId : undefined;
        const linkedAssetId =
          asset.actorTarget.kind === 'customAsset'
            ? asset.actorTarget.assetId
            : asset.actorTarget.kind === 'builtInHero'
            ? store.currentProject?.heroCustomAssetId
            : targetEntityId
            ? store.currentLevel?.entities.find((e) => e.id === targetEntityId)?.customAssetId
            : undefined;
        const linkedAssetMeta = linkedAssetId
          ? store.customAssets.find((a) => a.id === linkedAssetId)
          : undefined;
        const inheritedSpringChains = cloneSpringBoneChains(linkedAssetMeta?.springBoneChains);
        const savedDefaults = resolveStoryCharacterDefaults(
          linkedAssetMeta?.storyDefaults,
          asset.actorTarget
        );
        const defaultsPatch = savedDefaults
          ? buildStoryCharacterDefaultsPatch(savedDefaults)
          : undefined;
        newItem = {
          id: newId,
          kind: 'character',
          name: asset.name,
          subtitle: asset.subtitle,
          actorTarget: asset.actorTarget,
          position: spawnPos,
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
          puppetMode: 'FK',
          puppetSymmetry: false,
          puppetClamp: true,
          keepFeetPlanted: true,
          autoBalance: true,
          livingLife: createDefaultLivingLife(),
          secondaryMotion: {
            enabled: false,
            bounciness: 0.45,
            damping: 0.55,
            drag: 0.35,
          },
          ...(inheritedSpringChains.length > 0 ? { springBoneChains: inheritedSpringChains } : {}),
          ...(defaultsPatch ?? {}),
          clipStart: 0,
          clipDuration: 1,
          loop: true,
          volume: 1,
          keyframes: [
            {
              id: `kf_${uid()}`,
              time: 0,
              kind: 'transform',
              position: spawnPos,
              rotationDeg: defaultsPatch?.rotationDeg ?? [0, 0, 0],
              scale: defaultsPatch?.scale ?? [1, 1, 1],
            },
          ],
        };
      } else if (asset.kind === 'fx') {
        const fxSpawnPos: [number, number, number] = [
          spawnPos[0],
          dropPosition ? spawnPos[1] : spawnPos[1] + (asset.fxItem.defaultSpawnHeight ?? 0),
          spawnPos[2],
        ];
        newItem = {
          id: newId,
          kind: 'fx',
          name: asset.name,
          subtitle: asset.subtitle,
          fxCatalogId: asset.fxItem.id,
          fxCategory: asset.fxItem.category,
          fxAccentHex: asset.fxItem.accentHex,
          fxLayers: cloneStoryFxLayers(asset.fxItem.layers),
          fxTiming: {
            mode: 'always',
            startNorm: 0,
            endNorm: 1,
          },
          fxShowBeacon: true,
          position: fxSpawnPos,
          rotationDeg: [0, 0, 0],
          scale: [1, 1, 1],
          visible: true,
          locked: false,
          animSlot: 'idle',
          animSpeed: 1,
          clipStart: 0,
          clipDuration: 1,
          loop: true,
          volume: 1,
          keyframes: [
            {
              id: `kf_${uid()}`,
              time: 0,
              kind: 'transform',
              position: fxSpawnPos,
              rotationDeg: [0, 0, 0],
              scale: [1, 1, 1],
            },
          ],
        };
      } else if (asset.kind === 'fauna') {
        const defaultFaunaCfg = createDefaultFaunaConfig(asset.faunaSpecies.id);
        let fx = spawnPos[0];
        let fz = spawnPos[2];
        let fy = spawnPos[1];

        if (!dropPosition) {
          const livePose = viewportActionsRef.current?.getCameraPose();
          if (livePose) {
            const dx = livePose.target[0] - livePose.position[0];
            const dz = livePose.target[2] - livePose.position[2];
            const horizDist = Math.hypot(dx, dz);
            if (horizDist > 16) {
              // If looking way off into the distance, place comfortably in front of the camera
              const inv = 7 / horizDist;
              fx = livePose.position[0] + dx * inv;
              fz = livePose.position[2] + dz * inv;
            } else {
              fx = livePose.target[0];
              fz = livePose.target[2];
            }
          }
          fx = Math.round(fx * 100) / 100;
          fz = Math.round(fz * 100) / 100;
          fy =
            sceneState.worldImported && currentLevel
              ? Math.round(sampleStoryWorldGroundY(currentLevel, fx, fz) * 1000) / 1000
              : 0;
        }

        const faunaSpawnPos: [number, number, number] = [fx, fy, fz];
        newItem = {
          id: newId,
          kind: 'fauna',
          name: asset.name,
          subtitle: asset.subtitle,
          fauna: defaultFaunaCfg,
          position: faunaSpawnPos,
          rotationDeg: [0, 0, 0],
          scale: [1, 1, 1],
          visible: true,
          locked: false,
          animSlot: 'idle',
          animSpeed: 1,
          clipStart: 0,
          clipDuration: 1,
          loop: true,
          volume: 1,
          keyframes: [
            {
              id: `kf_${uid()}`,
              time: 0,
              kind: 'transform',
              position: faunaSpawnPos,
              rotationDeg: [0, 0, 0],
              scale: [1, 1, 1],
            },
          ],
        };
      } else if (asset.kind === 'audio') {
        newItem = {
          id: newId,
          kind: 'audio',
          name: asset.name,
          subtitle: asset.subtitle,
          audioClipId: asset.audioClip.id,
          position: [0, 0, 0],
          rotationDeg: [0, 0, 0],
          scale: [1, 1, 1],
          visible: true,
          locked: false,
          animSlot: 'idle',
          animSpeed: 1,
          clipStart: clampNum(playhead, 0, 0.85),
          clipDuration: clampNum(
            asset.audioClip.durationSec / Math.max(1, sceneState.duration),
            0.08,
            1
          ),
          clipTrimStart: 0,
          loop: false,
          volume: 0.85,
          keyframes: [],
        };
      } else {
        const linkedObjMeta = asset.customAssetId
          ? store.customAssets.find((a) => a.id === asset.customAssetId)
          : undefined;
        const inheritedObjSpringChains = cloneSpringBoneChains(linkedObjMeta?.springBoneChains);
        newItem = {
          id: newId,
          kind: 'object',
          name: asset.name,
          subtitle: asset.subtitle,
          customAssetId: asset.customAssetId,
          entityKind: asset.entityKind,
          styleTint: asset.styleTint,
          roughness: 0.65,
          textureStyle: 'default',
          propPhysics: {
            mode: 'static',
            gravityScale: 1.0,
            bounciness: 0.42,
            friction: 0.55,
          },
          ...(inheritedObjSpringChains.length > 0
            ? { springBoneChains: inheritedObjSpringChains }
            : {}),
          position: spawnPos,
          rotationDeg: [0, 0, 0],
          scale: [1, 1, 1],
          visible: true,
          locked: false,
          animSlot: 'idle',
          animSpeed: 1,
          clipStart: 0,
          clipDuration: 1,
          loop: true,
          volume: 1,
          keyframes: [
            {
              id: `kf_${uid()}`,
              time: 0,
              kind: 'transform',
              position: spawnPos,
              rotationDeg: [0, 0, 0],
              scale: [1, 1, 1],
            },
          ],
        };
      }

      updateStoryScene(
        (prev) => ({
          ...prev,
          items: [
            ...prev.items,
            newItem.kind !== 'character' && prev.activeStoryWorldId
              ? { ...newItem, worldId: prev.activeStoryWorldId }
              : newItem,
          ],
        }),
        true
      );
      setSelectedIds([newId]);
      setModifyContext({ kind: 'sceneItem', itemId: newId });
    },
    [
      handleApplyBackdrop,
      playhead,
      sceneState.duration,
      sceneState.items,
      store.currentLevel?.entities,
      store.currentProject?.heroCustomAssetId,
      store.customAssets,
      updateStoryScene,
    ]
  );

  // Keyframe CRUD (layer-aware: records/edits onto active target layer)
  const handleAddKeyframeForSelected = useCallback(() => {
    const targetIds = selectedIds.filter((id) =>
      sceneState.items.some((i) => i.id === id && i.kind !== 'audio')
    );
    if (targetIds.length === 0) return;
    const t = clampNum(Math.round(playhead * 1000) / 1000, 0, 1);
    updateStoryScene(
      (prev) => ({
        ...prev,
        items: prev.items.map((item) => {
          if (!targetIds.includes(item.id) || item.kind === 'audio') return item;
          const activeLayer = getActiveTargetLayer(item);
          return commitLayerPatchToItem(item, activeLayer.id, (layer) => ({
            ...layer,
            keyframes: upsertKeyframeIntoList(
              layer.keyframes,
              {
                position: layer.isBase
                  ? item.position
                  : activeLayer.blendMode === 'additive'
                  ? [0, 0, 0]
                  : item.position,
                rotationDeg: layer.isBase
                  ? item.rotationDeg
                  : activeLayer.blendMode === 'additive'
                  ? [0, 0, 0]
                  : item.rotationDeg,
                scale: layer.isBase
                  ? item.scale
                  : activeLayer.blendMode === 'additive'
                  ? [1, 1, 1]
                  : item.scale,
                puppetPose: layer.puppetPose,
                handPoses: layer.handPoses,
                expressionId: layer.expressionId,
                visemeId: layer.visemeId,
              },
              layer.puppetPose ? 'pose' : 'transform',
              t,
              0.02,
              prev.activeStoryWorldId
            ),
          }));
        }),
      }),
      true
    );
  }, [playhead, sceneState.items, selectedIds, updateStoryScene, upsertKeyframeIntoList]);

  const handleMoveKeyframe = useCallback(
    (itemId: string, kfId: string, nextTime: number) => {
      updateStoryScene(
        (prev) => ({
          ...prev,
          items: prev.items.map((item) => {
            if (item.id !== itemId) return item;
            const activeLayer = getActiveTargetLayer(item);
            return commitLayerPatchToItem(item, activeLayer.id, (layer) => ({
              ...layer,
              keyframes: layer.keyframes
                .map((kf) =>
                  kf.id === kfId ? { ...kf, time: clampNum(nextTime, 0, 1) } : kf
                )
                .sort((a, b) => a.time - b.time),
            }));
          }),
        }),
        { label: 'Move Keyframe', coalesceKey: `story:moveKf:${itemId}:${kfId}` }
      );
    },
    [updateStoryScene]
  );

  const handleUpdateKeyframe = useCallback(
    (itemId: string, kfId: string, patch: Partial<StorySceneKeyframe>) => {
      updateStoryScene(
        (prev) => ({
          ...prev,
          items: prev.items.map((item) => {
            if (item.id !== itemId) return item;
            const activeLayer = getActiveTargetLayer(item);
            return commitLayerPatchToItem(item, activeLayer.id, (layer) => ({
              ...layer,
              keyframes: layer.keyframes
                .map((kf) => (kf.id === kfId ? { ...kf, ...patch } : kf))
                .sort((a, b) => a.time - b.time),
            }));
          }),
        }),
        { label: 'Edit Keyframe', coalesceKey: `story:editKf:${itemId}:${kfId}` }
      );
    },
    [updateStoryScene]
  );

  const handleToggleHoldKeyframe = useCallback(
    (itemId: string, kfId: string) => {
      updateStoryScene(
        (prev) => ({
          ...prev,
          items: prev.items.map((item) => {
            if (item.id !== itemId) return item;
            const activeLayer = getActiveTargetLayer(item);
            return commitLayerPatchToItem(item, activeLayer.id, (layer) => ({
              ...layer,
              keyframes: layer.keyframes.map((kf) =>
                kf.id === kfId
                  ? {
                      ...kf,
                      holdPose: !kf.holdPose,
                      curvePreset: !kf.holdPose ? 'stepped' : 'linear',
                    }
                  : kf
              ),
            }));
          }),
        }),
        true
      );
    },
    [updateStoryScene]
  );

  const handleDuplicateKeyframe = useCallback(
    (itemId: string, kfId: string) => {
      const newKfId = `kf_${uid()}`;
      updateStoryScene(
        (prev) => ({
          ...prev,
          items: prev.items.map((item) => {
            if (item.id !== itemId) return item;
            const activeLayer = getActiveTargetLayer(item);
            const orig = activeLayer.keyframes.find((k) => k.id === kfId);
            if (!orig) return item;
            const copy: StorySceneKeyframe = {
              ...orig,
              id: newKfId,
              time: clampNum(orig.time + 0.06, 0, 1),
            };
            return commitLayerPatchToItem(item, activeLayer.id, (layer) => ({
              ...layer,
              keyframes: [...layer.keyframes, copy].sort((a, b) => a.time - b.time),
            }));
          }),
        }),
        true
      );
      setModifyContext({ kind: 'keyframe', itemId, keyframeId: newKfId });
    },
    [updateStoryScene]
  );

  const handleDeleteKeyframe = useCallback(
    (itemId: string, kfId: string) => {
      updateStoryScene(
        (prev) => ({
          ...prev,
          items: prev.items.map((item) => {
            if (item.id !== itemId) return item;
            const activeLayer = getActiveTargetLayer(item);
            return commitLayerPatchToItem(item, activeLayer.id, (layer) => ({
              ...layer,
              keyframes: layer.keyframes.filter((kf) => kf.id !== kfId),
            }));
          }),
        }),
        true
      );
      setModifyContext((prev) =>
        prev?.kind === 'keyframe' && prev.keyframeId === kfId
          ? { kind: 'sceneItem', itemId }
          : prev
      );
    },
    [updateStoryScene]
  );

  const handleUpdateLayerKeyframes = useCallback(
    (
      itemId: string,
      layerId: string,
      nextKeyframes: StorySceneKeyframe[],
      undoOpt:
        | boolean
        | { recordUndo?: boolean; label?: string; coalesceKey?: string; coalesceWindowMs?: number } = true
    ) => {
      updateStoryScene(
        (prev) => ({
          ...prev,
          items: prev.items.map((item) =>
            item.id === itemId
              ? commitLayerPatchToItem(item, layerId, (layer) => ({
                  ...layer,
                  keyframes: [...nextKeyframes].sort((a, b) => a.time - b.time),
                }))
              : item
          ),
        }),
        typeof undoOpt === 'boolean'
          ? undoOpt
            ? { label: 'Edit Curves', coalesceKey: `story:curves:${itemId}:${layerId}` }
            : false
          : undoOpt
      );
    },
    [updateStoryScene]
  );

  // Animation Layers CRUD (Base + Stacked Upper Layers)
  const handleSelectAnimLayer = useCallback(
    (itemId: string, layerId: string) => {
      updateStoryScene((prev) => ({
        ...prev,
        items: prev.items.map((item) =>
          item.id === itemId ? { ...item, activeLayerId: layerId } : item
        ),
      }));
      setModifyContext({ kind: 'animLayer', itemId, layerId });
    },
    [updateStoryScene]
  );

  const handleAddAnimLayer = useCallback(
    (itemId: string) => {
      const newLayerId = `layer_${uid()}`;
      updateStoryScene(
        (prev) => ({
          ...prev,
          items: prev.items.map((item) => {
            if (item.id !== itemId) return item;
            const layers = getNormalizedItemLayers(item);
            const upperCount = layers.length - 1;
            const newLayer: StoryAnimationLayer = {
              id: newLayerId,
              name: `Layer ${upperCount + 1}`,
              isBase: false,
              visible: true,
              solo: false,
              weight: 1,
              blendMode: 'override',
              mask: 'fullBody',
              fadeIn: 0,
              fadeOut: 0,
              keyframes: [],
            };
            const baseMeta = {
              ...layers[0],
              keyframes: [],
              puppetPose: undefined,
              handPoses: undefined,
              expressionId: undefined,
              visemeId: undefined,
            };
            return {
              ...item,
              activeLayerId: newLayerId,
              animationLayers: [baseMeta, ...layers.slice(1), newLayer],
            };
          }),
        }),
        true
      );
      setModifyContext({ kind: 'animLayer', itemId, layerId: newLayerId });
    },
    [updateStoryScene]
  );

  const handleDuplicateAnimLayer = useCallback(
    (itemId: string, layerId: string) => {
      const newLayerId = `layer_${uid()}`;
      updateStoryScene(
        (prev) => ({
          ...prev,
          items: prev.items.map((item) => {
            if (item.id !== itemId) return item;
            const layers = getNormalizedItemLayers(item);
            const idx = layers.findIndex((l) => l.id === layerId);
            const src = layers[idx] ?? layers[0];
            const copy: StoryAnimationLayer = {
              ...src,
              id: newLayerId,
              name: `${src.name} Copy`,
              isBase: false,
              keyframes: src.keyframes.map((k) => ({ ...k, id: `kf_${uid()}` })),
              puppetPose: src.puppetPose ? { ...src.puppetPose } : undefined,
              handPoses: src.handPoses ? { ...src.handPoses } : undefined,
            };
            const baseMeta = {
              ...layers[0],
              keyframes: [],
              puppetPose: undefined,
              handPoses: undefined,
              expressionId: undefined,
              visemeId: undefined,
            };
            const upper = [...layers.slice(1)];
            const insertAt = idx <= 0 ? upper.length : idx;
            upper.splice(insertAt, 0, copy);
            return {
              ...item,
              activeLayerId: newLayerId,
              animationLayers: [baseMeta, ...upper],
            };
          }),
        }),
        true
      );
      setModifyContext({ kind: 'animLayer', itemId, layerId: newLayerId });
    },
    [updateStoryScene]
  );

  const handleUpdateAnimLayer = useCallback(
    (itemId: string, layerId: string, patch: Partial<StoryAnimationLayer>) => {
      updateStoryScene(
        (prev) => ({
          ...prev,
          items: prev.items.map((item) =>
            item.id === itemId
              ? commitLayerPatchToItem(item, layerId, (layer) => ({
                  ...layer,
                  ...patch,
                  isBase: layer.isBase,
                  blendMode: layer.isBase ? 'override' : patch.blendMode ?? layer.blendMode,
                }))
              : item
          ),
        }),
        { label: 'Edit Animation Layer', coalesceKey: `story:layer:${itemId}:${layerId}` }
      );
    },
    [updateStoryScene]
  );

  const handleDeleteAnimLayer = useCallback(
    (itemId: string, layerId: string) => {
      if (layerId === BASE_LAYER_ID) return;
      updateStoryScene(
        (prev) => ({
          ...prev,
          items: prev.items.map((item) => {
            if (item.id !== itemId) return item;
            const layers = getNormalizedItemLayers(item);
            const upper = layers.slice(1).filter((l) => l.id !== layerId);
            const baseMeta = {
              ...layers[0],
              keyframes: [],
              puppetPose: undefined,
              handPoses: undefined,
              expressionId: undefined,
              visemeId: undefined,
            };
            const nextActive =
              item.activeLayerId === layerId
                ? upper[upper.length - 1]?.id ?? BASE_LAYER_ID
                : item.activeLayerId ?? BASE_LAYER_ID;
            return {
              ...item,
              activeLayerId: nextActive,
              animationLayers: [baseMeta, ...upper],
            };
          }),
        }),
        true
      );
      setModifyContext((prev) =>
        prev?.kind === 'animLayer' && prev.layerId === layerId
          ? { kind: 'animLayer', itemId, layerId: BASE_LAYER_ID }
          : prev
      );
    },
    [updateStoryScene]
  );

  const handleReorderAnimLayers = useCallback(
    (itemId: string, fromUpperIdx: number, toUpperIdx: number) => {
      updateStoryScene(
        (prev) => ({
          ...prev,
          items: prev.items.map((item) => {
            if (item.id !== itemId) return item;
            const layers = getNormalizedItemLayers(item);
            const upper = [...layers.slice(1)];
            if (
              fromUpperIdx < 0 ||
              fromUpperIdx >= upper.length ||
              toUpperIdx < 0 ||
              toUpperIdx >= upper.length
            ) {
              return item;
            }
            const [moved] = upper.splice(fromUpperIdx, 1);
            upper.splice(toUpperIdx, 0, moved);
            const baseMeta = {
              ...layers[0],
              keyframes: [],
              puppetPose: undefined,
              handPoses: undefined,
              expressionId: undefined,
              visemeId: undefined,
            };
            return {
              ...item,
              animationLayers: [baseMeta, ...upper],
            };
          }),
        }),
        true
      );
    },
    [updateStoryScene]
  );

  const handleMergeAnimLayerDown = useCallback(
    (itemId: string, layerId: string) => {
      let targetAfterMerge = BASE_LAYER_ID;
      updateStoryScene(
        (prev) => ({
          ...prev,
          items: prev.items.map((item) => {
            if (item.id !== itemId) return item;
            const merged = mergeLayerDown(item, layerId, prev.duration, () => `kf_${uid()}`);
            targetAfterMerge = merged.activeLayerId ?? BASE_LAYER_ID;
            return merged;
          }),
        }),
        true
      );
      setModifyContext({ kind: 'animLayer', itemId, layerId: targetAfterMerge });
    },
    [updateStoryScene]
  );

  const handleFlattenAllAnimLayers = useCallback(
    (itemId: string) => {
      updateStoryScene(
        (prev) => ({
          ...prev,
          items: prev.items.map((item) =>
            item.id === itemId
              ? bakeAllLayersToBase(item, prev.duration, () => `kf_${uid()}`)
              : item
          ),
        }),
        true
      );
      setModifyContext({ kind: 'animLayer', itemId, layerId: BASE_LAYER_ID });
    },
    [updateStoryScene]
  );

  const handleBatchDeleteTimelineTargets = useCallback(
    (targets: TimelineSelectableTarget[], label = 'Delete Timeline Selection') => {
      if (targets.length === 0) return;
      const deletedAudioIds = new Set(
        targets.filter((t) => t.kind === 'audioClip').map((t) => t.itemId)
      );
      const deletedSpeechByChar = new Map<string, Set<string>>();
      for (const t of targets) {
        if (t.kind !== 'speechClip') continue;
        const s = deletedSpeechByChar.get(t.charId) ?? new Set<string>();
        s.add(t.clipId);
        deletedSpeechByChar.set(t.charId, s);
      }
      const deletedSpeechClipIds = new Set(
        targets.filter((t) => t.kind === 'speechClip').map((t) => t.clipId)
      );
      updateStoryScene(
        (prev) => {
          const next = applyBatchDeleteTimelineTargets(prev, targets);
          if (deletedSpeechByChar.size === 0) return next;
          return {
            ...next,
            items: next.items.map((it) => {
              const dropIds = deletedSpeechByChar.get(it.id);
              if (!dropIds || dropIds.size === 0) return it;
              const noSpeechLeft = (it.speechClips?.length ?? 0) === 0;
              const isDropReactKf = (kfId: string) => {
                for (const cid of dropIds) {
                  if (kfId.startsWith(`kf_vreact_${cid}_`)) return true;
                }
                return false;
              };
              const cleanKf = (k: StorySceneKeyframe): StorySceneKeyframe => {
                if (!noSpeechLeft) return k;
                const copy = { ...k };
                if (copy.visemeId && copy.visemeId !== 'rest') copy.visemeId = 'rest';
                delete copy.mouthShape;
                return copy;
              };
              const nextLayers = (it.animationLayers ?? []).map((layer) => ({
                ...layer,
                ...(noSpeechLeft ? { visemeId: 'rest' } : {}),
                keyframes: layer.keyframes
                  .filter((k) => !isDropReactKf(k.id))
                  .map(cleanKf),
              }));
              const nextItemKfs = (it.keyframes ?? [])
                .filter((k) => !isDropReactKf(k.id))
                .map(cleanKf);
              return {
                ...it,
                ...(noSpeechLeft ? { visemeId: 'rest' } : {}),
                keyframes: nextItemKfs,
                animationLayers: nextLayers.length > 0 ? nextLayers : it.animationLayers,
              };
            }),
          };
        },
        { label }
      );
      if (deletedAudioIds.size > 0) {
        setSelectedIds((prev) => prev.filter((id) => !deletedAudioIds.has(id)));
      }
      setModifyContext((prev) => {
        if (!prev) return prev;
        if (
          prev.kind === 'viseme' &&
          prev.speechClipId &&
          deletedSpeechClipIds.has(prev.speechClipId)
        ) {
          return prev.characterId ? { kind: 'sceneItem', itemId: prev.characterId } : null;
        }
        if (
          prev.kind === 'motionClip' &&
          targets.some((t) => t.kind === 'motionClip' && t.stepId === prev.stepId)
        ) {
          return { kind: 'sceneItem', itemId: prev.itemId };
        }
        if (
          prev.kind === 'keyframe' &&
          targets.some((t) => t.kind === 'keyframe' && t.keyframeId === prev.keyframeId)
        ) {
          return { kind: 'sceneItem', itemId: prev.itemId };
        }
        if (
          prev.kind === 'sceneItem' &&
          deletedAudioIds.has(prev.itemId)
        ) {
          return null;
        }
        if (
          prev.kind === 'cameraLookCue' &&
          targets.some((t) => t.kind === 'cameraLookCue' && t.cueId === prev.cueId)
        ) {
          return null;
        }
        if (
          prev.kind === 'beat' &&
          targets.some((t) => t.kind === 'beat' && t.beatId === prev.beatId)
        ) {
          return null;
        }
        return prev;
      });
    },
    [updateStoryScene]
  );

  const handlePasteTimelineClipboard = useCallback(
    (
      clipboard: StoryTimelineClipboard,
      pastePlayheadNorm: number,
      preferredMotionItemId: string | null
    ): TimelineSelectableTarget[] => {
      const count = clipboardItemCount(clipboard);
      if (count === 0) return [];
      const fixedIds = Array.from({ length: count + 4 }, () => uid());
      const makeFixedId = () => {
        let i = 0;
        return () => fixedIds[i++] ?? uid();
      };
      const preview = applyPasteTimelineClipboard(
        sceneState,
        clipboard,
        pastePlayheadNorm,
        preferredMotionItemId,
        makeFixedId()
      );
      updateStoryScene(
        (prev) =>
          applyPasteTimelineClipboard(
            prev,
            clipboard,
            pastePlayheadNorm,
            preferredMotionItemId,
            makeFixedId()
          ).nextScene,
        { label: count === 1 ? 'Paste Clip' : `Paste ${count} Clips` }
      );
      const first = preview.pastedTargets[0];
      if (first) {
        if (first.kind === 'audioClip') {
          setSelectedIds([first.itemId]);
          setModifyContext({ kind: 'sceneItem', itemId: first.itemId });
        } else if (first.kind === 'speechClip') {
          setSelectedIds([first.charId]);
          setModifyContext({ kind: 'sceneItem', itemId: first.charId });
        } else {
          setModifyContext(first);
        }
      }
      return preview.pastedTargets;
    },
    [sceneState, updateStoryScene]
  );

  const handleBatchMoveTimelineTargets = useCallback(
    (origins: TimelineBatchMoveOrigin[], dxNorm: number) => {
      if (origins.length === 0) return;
      updateStoryScene(
        (prev) => applyBatchMoveTimelineTargets(prev, origins, dxNorm),
        { label: 'Move Selected Clips', coalesceKey: 'story:batchMoveTimeline' }
      );
    },
    [updateStoryScene]
  );

  const handleDuplicateAudioClip = useCallback(
    (itemId: string) => {
      const copyId = `story_${uid()}`;
      updateStoryScene(
        (prev) => {
          const orig = prev.items.find((i) => i.id === itemId);
          if (!orig) return prev;
          const nextStart = clampNum(orig.clipStart + orig.clipDuration, 0, 0.94);
          const copy: StorySceneItem = {
            ...orig,
            id: copyId,
            name: `${orig.name} Copy`,
            clipStart: nextStart,
            clipDuration: clampNum(orig.clipDuration, 0.04, 1 - nextStart),
          };
          return { ...prev, items: [...prev.items, copy] };
        },
        true
      );
      setSelectedIds([copyId]);
      setModifyContext({ kind: 'sceneItem', itemId: copyId });
    },
    [updateStoryScene]
  );

  // Camera & Look Cues + Story Beats
  const handleAddCameraLookCue = useCallback(
    (kind: 'camera' | 'look') => {
      const cueTime = clampNum(playhead, 0, 1);
      if (kind === 'camera') {
        const activeCamId = sceneState.activeCameraId;
        const cam =
          activeCamId === 'studio'
            ? sceneState.cameras[0]
            : sceneState.cameras.find((c) => c.id === activeCamId);
        const targetCamId = cam?.id ?? 'studio';
        const targetLabel = cam?.name ?? 'Studio Orbit';
        const livePose = viewportActionsRef.current?.getCameraPose() ?? null;
        const posePatch = livePose
          ? {
              position: livePose.position,
              target: livePose.target,
              fov: livePose.fov,
            }
          : cam
          ? {
              position: cam.position,
              target: cam.target,
              fov: cam.fov,
            }
          : {};

        let resultCueId = `cue_${uid()}`;
        updateStoryScene(
          (prev) => {
            const existing = (prev.cameraLookCues ?? []).find(
              (c) =>
                c.kind === 'camera' &&
                c.cameraId === targetCamId &&
                Math.abs(c.time - cueTime) < 0.004
            );
            if (existing) {
              resultCueId = existing.id;
              return {
                ...prev,
                cameraLookCues: (prev.cameraLookCues ?? [])
                  .map((c) =>
                    c.id === existing.id
                      ? { ...c, label: targetLabel, ...posePatch }
                      : c
                  )
                  .sort((a, b) => a.time - b.time),
              };
            }
            const newCue: StoryCameraLookCue = {
              id: resultCueId,
              ...(prev.activeStoryWorldId ? { worldId: prev.activeStoryWorldId } : {}),
              time: cueTime,
              kind: 'camera',
              label: targetLabel,
              cameraId: targetCamId,
              ease: 'smooth',
              ...posePatch,
            };
            return {
              ...prev,
              cameraLookCues: [...(prev.cameraLookCues ?? []), newCue].sort(
                (a, b) => a.time - b.time
              ),
            };
          },
          { label: 'Key Camera View' }
        );
        viewportActionsRef.current?.clearCameraPoseOverride();
        setCameraPoseDirty(false);
        setModifyContext({ kind: 'cameraLookCue', cueId: resultCueId });
        return;
      }

      const cueId = `cue_${uid()}`;
      const lp =
        STORY_LOOK_PRESETS.find((p) => p.id === sceneState.look.presetId) ??
        STORY_LOOK_PRESETS[0];
      const cue: StoryCameraLookCue = {
        id: cueId,
        time: cueTime,
        kind: 'look',
        label: lp.label,
        lookPresetId: lp.id,
      };
      updateStoryScene(
        (prev) => ({
          ...prev,
          cameraLookCues: [
            ...(prev.cameraLookCues ?? []),
            prev.activeStoryWorldId ? { ...cue, worldId: prev.activeStoryWorldId } : cue,
          ].sort((a, b) => a.time - b.time),
        }),
        true
      );
      setModifyContext({ kind: 'cameraLookCue', cueId });
    },
    [playhead, sceneState.activeCameraId, sceneState.cameras, sceneState.look.presetId, updateStoryScene]
  );

  const handleUpdateCameraCueFromLive = useCallback(
    (cueId: string) => {
      const livePose = viewportActionsRef.current?.getCameraPose();
      if (!livePose) return;
      updateStoryScene(
        (prev) => ({
          ...prev,
          cameraLookCues: (prev.cameraLookCues ?? []).map((c) =>
            c.id === cueId && c.kind === 'camera'
              ? {
                  ...c,
                  position: livePose.position,
                  target: livePose.target,
                  fov: livePose.fov,
                }
              : c
          ),
        }),
        { label: 'Update Camera Key' }
      );
      viewportActionsRef.current?.clearCameraPoseOverride();
      setCameraPoseDirty(false);
    },
    [updateStoryScene]
  );

  const handleMoveCameraLookCue = useCallback(
    (cueId: string, nextTime: number) => {
      updateStoryScene(
        (prev) => ({
          ...prev,
          cameraLookCues: (prev.cameraLookCues ?? [])
            .map((c) => (c.id === cueId ? { ...c, time: clampNum(nextTime, 0, 1) } : c))
            .sort((a, b) => a.time - b.time),
        }),
        { label: 'Move Cue', coalesceKey: `story:moveCue:${cueId}` }
      );
    },
    [updateStoryScene]
  );

  const handleUpdateCameraLookCue = useCallback(
    (cueId: string, patch: Partial<StoryCameraLookCue>) => {
      updateStoryScene(
        (prev) => ({
          ...prev,
          cameraLookCues: (prev.cameraLookCues ?? [])
            .map((c) => (c.id === cueId ? { ...c, ...patch } : c))
            .sort((a, b) => a.time - b.time),
        }),
        { label: 'Edit Cue', coalesceKey: `story:editCue:${cueId}` }
      );
    },
    [updateStoryScene]
  );

  const handleDeleteCameraLookCue = useCallback(
    (cueId: string) => {
      updateStoryScene(
        (prev) => ({
          ...prev,
          cameraLookCues: (prev.cameraLookCues ?? []).filter((c) => c.id !== cueId),
        }),
        true
      );
      setModifyContext((prev) =>
        prev?.kind === 'cameraLookCue' && prev.cueId === cueId ? null : prev
      );
    },
    [updateStoryScene]
  );

  const handleAddBeatAtPlayhead = useCallback(() => {
    const beatId = `beat_${uid()}`;
    const idx = (sceneState.beats ?? []).length + 1;
    const beat: StoryBeatMarker = {
      id: beatId,
      time: clampNum(playhead, 0, 1),
      name: `Beat ${idx}`,
      cameraId: sceneState.activeCameraId,
      color: '#5A8770',
    };
    updateStoryScene(
      (prev) => ({
        ...prev,
        beats: [
          ...(prev.beats ?? []),
          prev.activeStoryWorldId ? { ...beat, worldId: prev.activeStoryWorldId } : beat,
        ].sort((a, b) => a.time - b.time),
      }),
      true
    );
    setModifyContext({ kind: 'beat', beatId });
  }, [playhead, sceneState.activeCameraId, sceneState.beats, updateStoryScene]);

  const handleJumpToBeat = useCallback(
    (beat: StoryBeatMarker) => {
      setIsPlaying(false);
      setPlayhead(clampNum(beat.time, 0, 1));
      if (beat.cameraId) {
        updateStoryScene((prev) => ({ ...prev, activeCameraId: beat.cameraId! }));
      }
    },
    [updateStoryScene]
  );

  const handleMoveBeat = useCallback(
    (beatId: string, nextTime: number) => {
      updateStoryScene(
        (prev) => ({
          ...prev,
          beats: (prev.beats ?? [])
            .map((b) => (b.id === beatId ? { ...b, time: clampNum(nextTime, 0, 1) } : b))
            .sort((a, b) => a.time - b.time),
        }),
        { label: 'Move Beat', coalesceKey: `story:moveBeat:${beatId}` }
      );
    },
    [updateStoryScene]
  );

  const handleUpdateBeat = useCallback(
    (beatId: string, patch: Partial<StoryBeatMarker>) => {
      updateStoryScene(
        (prev) => ({
          ...prev,
          beats: (prev.beats ?? [])
            .map((b) => (b.id === beatId ? { ...b, ...patch } : b))
            .sort((a, b) => a.time - b.time),
        }),
        { label: 'Edit Beat', coalesceKey: `story:editBeat:${beatId}` }
      );
    },
    [updateStoryScene]
  );

  const handleDeleteBeat = useCallback(
    (beatId: string) => {
      updateStoryScene(
        (prev) => ({
          ...prev,
          beats: (prev.beats ?? []).filter((b) => b.id !== beatId),
        }),
        true
      );
      setModifyContext((prev) =>
        prev?.kind === 'beat' && prev.beatId === beatId ? null : prev
      );
    },
    [updateStoryScene]
  );

  // Live Puppet Record Mode + Path Smoothing + Physics Bake + Collision Triggers
  const handleToggleRecord = useCallback(() => {
    if (recordCountdown !== null) {
      if (countdownTimerRef.current !== null) {
        window.clearInterval(countdownTimerRef.current);
        countdownTimerRef.current = null;
      }
      setRecordCountdown(null);
      return;
    }
    if (isRecording) {
      setIsRecording(false);
      setIsPlaying(false);
      return;
    }

    if (!useCountdown) {
      if (playheadRef.current >= 0.98) setPlayhead(0);
      setIsRecording(true);
      setIsPlaying(true);
      return;
    }

    let count = 3;
    setRecordCountdown(count);
    countdownTimerRef.current = window.setInterval(() => {
      count -= 1;
      if (count <= 0) {
        if (countdownTimerRef.current !== null) {
          window.clearInterval(countdownTimerRef.current);
          countdownTimerRef.current = null;
        }
        setRecordCountdown(null);
        if (playheadRef.current >= 0.98) setPlayhead(0);
        setIsRecording(true);
        setIsPlaying(true);
      } else {
        setRecordCountdown(count);
      }
    }, 650);
  }, [isRecording, recordCountdown, useCountdown]);

  const handleSmoothItemPath = useCallback(
    (itemId: string, strength: number) => {
      updateStoryScene(
        (prev) => ({
          ...prev,
          smoothPathStrength: strength,
          items: prev.items.map((item) => {
            if (item.id !== itemId) return item;
            const activeLayer = getActiveTargetLayer(item);
            return commitLayerPatchToItem(item, activeLayer.id, (layer) => ({
              ...layer,
              keyframes: smoothKeyframesPath(layer.keyframes, strength),
            }));
          }),
        }),
        true
      );
    },
    [updateStoryScene]
  );

  const handleKeyAttachObject = useCallback(
    (
      itemId: string,
      parentItemId: string,
      attachJoint: StoryAttachJoint,
      fitOverride?: {
        localPosition?: [number, number, number];
        localRotationDeg?: [number, number, number];
        scale?: [number, number, number];
      }
    ) => {
      const tNow = clampNum(Math.round(playheadRef.current * 1000) / 1000, 0, 1);
      const jointSpec =
        STORY_ATTACH_JOINTS.find((j) => j.id === attachJoint) ?? STORY_ATTACH_JOINTS[0];
      updateStoryScene(
        (prev) => ({
          ...prev,
          items: prev.items.map((item) => {
            if (item.id !== itemId) return item;
            const curAtt = evaluateItemAttachmentAtTime(item, tNow);
            const sameParentJoint =
              curAtt.parentItemId === parentItemId && curAtt.attachJoint === attachJoint;
            const defOff: [number, number, number] = jointSpec.defaultOffset
              ? [jointSpec.defaultOffset[0], jointSpec.defaultOffset[1], jointSpec.defaultOffset[2]]
              : [0, 0, 0];
            const curPos: [number, number, number] = curAtt.localPosition
              ? [curAtt.localPosition[0], curAtt.localPosition[1], curAtt.localPosition[2]]
              : [item.position[0], item.position[1], item.position[2]];
            const curRot: [number, number, number] = curAtt.localRotationDeg
              ? [curAtt.localRotationDeg[0], curAtt.localRotationDeg[1], curAtt.localRotationDeg[2]]
              : [item.rotationDeg[0], item.rotationDeg[1], item.rotationDeg[2]];
            const curScale: [number, number, number] = curAtt.scale
              ? [curAtt.scale[0], curAtt.scale[1], curAtt.scale[2]]
              : [item.scale[0], item.scale[1], item.scale[2]];

            const localPosition: [number, number, number] =
              fitOverride?.localPosition ?? (sameParentJoint ? curPos : defOff);
            const localRotationDeg: [number, number, number] =
              fitOverride?.localRotationDeg ?? (sameParentJoint ? curRot : [0, 0, 0]);
            const nextScale: [number, number, number] =
              fitOverride?.scale ?? (sameParentJoint ? curScale : [item.scale[0], item.scale[1], item.scale[2]]);

            const existingKeys = [...(item.attachmentKeys ?? [])].sort(
              (a, b) => a.time - b.time
            );
            // If statically attached before tNow without keys, preserve initial state at t=0
            if (existingKeys.length === 0 && tNow > 0.01) {
              existingKeys.push({
                id: `att_${uid()}`,
                time: 0,
                parentItemId: item.parentItemId ?? null,
                attachJoint: item.attachJoint ?? 'rightHand',
                localPosition: item.parentItemId ? [...item.position] : [0, 0, 0],
                localRotationDeg: item.parentItemId ? [...item.rotationDeg] : [0, 0, 0],
                scale: [...item.scale],
              });
            }

            const nextKey: StoryAttachmentKeyframe = {
              id: `att_${uid()}`,
              time: tNow,
              parentItemId,
              attachJoint,
              localPosition: [...localPosition],
              localRotationDeg: [...localRotationDeg],
              scale: [...nextScale],
            };

            const nearIdx = existingKeys.findIndex((k) => Math.abs(k.time - tNow) < 0.015);
            const nextKeys =
              nearIdx >= 0
                ? existingKeys.map((k, idx) =>
                    idx === nearIdx ? { ...nextKey, id: k.id } : k
                  )
                : [...existingKeys, nextKey].sort((a, b) => a.time - b.time);

            return {
              ...item,
              parentItemId,
              attachJoint,
              position: [...localPosition],
              rotationDeg: [...localRotationDeg],
              scale: [...nextScale],
              attachmentKeys: nextKeys,
            };
          }),
        }),
        { label: `Attach Object (${jointSpec.shortLabel})` }
      );
    },
    [updateStoryScene]
  );

  const handleDetachObjectAtPlayhead = useCallback(
    (itemId: string, opts?: { withPhysicsThrow?: boolean }) => {
      const tNow = clampNum(Math.round(playheadRef.current * 1000) / 1000, 0, 1);
      const liveWorld = viewportActionsRef.current?.getItemWorldTransform(itemId) ?? null;
      const sampleGroundY = (x: number, z: number, y: number): number => {
        const hit = viewportActionsRef.current?.getSurfaceHeightBelow(x, z, y + 1.5, itemId);
        return typeof hit === 'number' && Number.isFinite(hit) ? hit : 0;
      };

      updateStoryScene(
        (prev) => ({
          ...prev,
          items: prev.items.map((item) => {
            if (item.id !== itemId) return item;
            const curAtt = evaluateItemAttachmentAtTime(item, tNow);
            const existingKeys = [...(item.attachmentKeys ?? [])].sort(
              (a, b) => a.time - b.time
            );

            // Preserve prior held state at t=0 if user detaches mid-timeline from a static attachment
            if (existingKeys.length === 0 && curAtt.parentItemId && tNow > 0.01) {
              const prevPos = curAtt.localPosition ?? item.position;
              const prevRot = curAtt.localRotationDeg ?? item.rotationDeg;
              const prevScale = curAtt.scale ?? item.scale;
              existingKeys.push({
                id: `att_${uid()}`,
                time: 0,
                parentItemId: curAtt.parentItemId,
                attachJoint: curAtt.attachJoint,
                localPosition: [prevPos[0], prevPos[1], prevPos[2]],
                localRotationDeg: [prevRot[0], prevRot[1], prevRot[2]],
                scale: [prevScale[0], prevScale[1], prevScale[2]],
              });
            }

            const detachKey: StoryAttachmentKeyframe = {
              id: `att_${uid()}`,
              time: tNow,
              parentItemId: null,
              attachJoint: curAtt.attachJoint,
              localPosition: [0, 0, 0],
              localRotationDeg: [0, 0, 0],
              scale: liveWorld ? [...liveWorld.scale] : [...item.scale],
            };

            const nearIdx = existingKeys.findIndex((k) => Math.abs(k.time - tNow) < 0.015);
            const nextKeys =
              tNow <= 0.01 && existingKeys.length <= 1
                ? []
                : nearIdx >= 0
                ? existingKeys.map((k, idx) =>
                    idx === nearIdx ? { ...detachKey, id: k.id } : k
                  )
                : [...existingKeys, detachKey].sort((a, b) => a.time - b.time);

            const worldPos: [number, number, number] = liveWorld
              ? [...liveWorld.position]
              : [...item.position];
            const worldRot: [number, number, number] = liveWorld
              ? [...liveWorld.rotationDeg]
              : [...item.rotationDeg];
            const worldScale: [number, number, number] = liveWorld
              ? [...liveWorld.scale]
              : [...item.scale];

            if (opts?.withPhysicsThrow) {
              const basePhys = item.propPhysics ?? {
                mode: 'dynamic' as const,
                gravityScale: 1.0,
                bounciness: 0.42,
                friction: 0.52,
                throwSpeed: 4.8,
                throwAngleDeg: 32,
                throwYawDeg: 0,
                spinRate: 180,
              };
              const throwPhys = {
                ...basePhys,
                mode: 'dynamic' as const,
                throwSpeed:
                  basePhys.throwSpeed !== undefined && basePhys.throwSpeed > 0.05
                    ? basePhys.throwSpeed
                    : 4.8,
                throwAngleDeg:
                  basePhys.throwAngleDeg !== undefined ? basePhys.throwAngleDeg : 32,
                spinRate: basePhys.spinRate !== undefined ? basePhys.spinRate : 180,
              };

              const baked = bakePropPhysicsKeyframes(
                item,
                throwPhys,
                tNow,
                prev.duration,
                () => `kf_${uid()}`,
                {
                  startPosition: worldPos,
                  startRotationDeg: worldRot,
                  startScale: worldScale,
                  forwardXZ: liveWorld?.forwardXZ,
                  sampleGroundY,
                }
              );

              const preservedBefore = item.keyframes.filter((k) => k.time < tNow - 0.01);
              return {
                ...item,
                parentItemId: nextKeys.length > 0 ? item.parentItemId : null,
                position: worldPos,
                rotationDeg: worldRot,
                scale: worldScale,
                propPhysics: throwPhys,
                attachmentKeys: nextKeys,
                keyframes: [...preservedBefore, ...baked].sort((a, b) => a.time - b.time),
              };
            }

            // Standard clean detach: stamp exact world transform keyframe at tNow so there is zero pop
            const nextKeyframes = upsertKeyframeIntoList(
              item.keyframes,
              {
                position: worldPos,
                rotationDeg: worldRot,
                scale: worldScale,
              },
              'transform',
              tNow,
              0.015
            );

            return {
              ...item,
              parentItemId: nextKeys.length > 0 ? item.parentItemId : null,
              position: worldPos,
              rotationDeg: worldRot,
              scale: worldScale,
              attachmentKeys: nextKeys,
              keyframes: nextKeyframes,
            };
          }),
        }),
        { label: opts?.withPhysicsThrow ? 'Detach & Throw Object' : 'Detach Object' }
      );
    },
    [updateStoryScene, upsertKeyframeIntoList]
  );

  const handleUpdateAttachmentOffset = useCallback(
    (
      itemId: string,
      patch: {
        localPosition?: [number, number, number];
        localRotationDeg?: [number, number, number];
        scale?: [number, number, number];
      }
    ) => {
      const tNow = playheadRef.current;
      updateStoryScene(
        (prev) => ({
          ...prev,
          items: prev.items.map((item) => {
            if (item.id !== itemId) return item;
            const evalAtt = evaluateItemAttachmentAtTime(item, tNow);
            if (evalAtt.activeKey && item.attachmentKeys && item.attachmentKeys.length > 0) {
              const targetKeyId = evalAtt.activeKey.id;
              return {
                ...item,
                position: patch.localPosition ?? item.position,
                rotationDeg: patch.localRotationDeg ?? item.rotationDeg,
                scale: patch.scale ?? item.scale,
                attachmentKeys: item.attachmentKeys.map((k) =>
                  k.id !== targetKeyId
                    ? k
                    : {
                        ...k,
                        localPosition: patch.localPosition ?? k.localPosition,
                        localRotationDeg: patch.localRotationDeg ?? k.localRotationDeg,
                        scale: patch.scale ?? k.scale,
                      }
                ),
              };
            }
            return {
              ...item,
              position: patch.localPosition ?? item.position,
              rotationDeg: patch.localRotationDeg ?? item.rotationDeg,
              scale: patch.scale ?? item.scale,
            };
          }),
        }),
        false
      );
    },
    [updateStoryScene]
  );

  const handleDeleteAttachmentKey = useCallback(
    (itemId: string, attachKeyId: string) => {
      updateStoryScene(
        (prev) => ({
          ...prev,
          items: prev.items.map((item) => {
            if (item.id !== itemId) return item;
            const remaining = (item.attachmentKeys ?? []).filter((k) => k.id !== attachKeyId);
            return {
              ...item,
              attachmentKeys: remaining,
              parentItemId: remaining.length === 0 ? null : item.parentItemId,
            };
          }),
        }),
        { label: 'Delete Attachment Key' }
      );
    },
    [updateStoryScene]
  );

  const handleKeyItemTransform = useCallback(
    (itemId: string) => {
      const tNow = clampNum(Math.round(playheadRef.current * 1000) / 1000, 0, 1);
      const liveWorld = viewportActionsRef.current?.getItemWorldTransform(itemId) ?? null;
      updateStoryScene(
        (prev) => ({
          ...prev,
          items: prev.items.map((item) => {
            if (item.id !== itemId || item.kind === 'audio') return item;
            const evalAtt = evaluateItemAttachmentAtTime(item, tNow);
            if (evalAtt.parentItemId) {
              // Key the current bone-local placement if currently attached
              const attPos = evalAtt.localPosition ?? item.position;
              const attRot = evalAtt.localRotationDeg ?? item.rotationDeg;
              const attScale = evalAtt.scale ?? item.scale;
              const nextKey: StoryAttachmentKeyframe = {
                id: `att_${uid()}`,
                time: tNow,
                parentItemId: evalAtt.parentItemId,
                attachJoint: evalAtt.attachJoint,
                localPosition: [attPos[0], attPos[1], attPos[2]],
                localRotationDeg: [attRot[0], attRot[1], attRot[2]],
                scale: [attScale[0], attScale[1], attScale[2]],
              };
              const existing = [...(item.attachmentKeys ?? [])].sort((a, b) => a.time - b.time);
              const nearIdx = existing.findIndex((k) => Math.abs(k.time - tNow) < 0.015);
              const nextKeys =
                nearIdx >= 0
                  ? existing.map((k, idx) => (idx === nearIdx ? { ...nextKey, id: k.id } : k))
                  : [...existing, nextKey].sort((a, b) => a.time - b.time);
              return { ...item, attachmentKeys: nextKeys };
            }
            const pos = liveWorld ? liveWorld.position : item.position;
            const rot = liveWorld ? liveWorld.rotationDeg : item.rotationDeg;
            const scl = liveWorld ? liveWorld.scale : item.scale;
            const activeLayer = getActiveTargetLayer(item);
            return commitLayerPatchToItem(item, activeLayer.id, (layer) => ({
              ...layer,
              keyframes: upsertKeyframeIntoList(
                layer.keyframes,
                {
                  position: layer.isBase ? pos : [0, 0, 0],
                  rotationDeg: layer.isBase ? rot : [0, 0, 0],
                  scale: layer.isBase ? scl : [1, 1, 1],
                },
                'transform',
                tNow,
                0.015
              ),
            }));
          }),
        }),
        { label: 'Key Object Transform' }
      );
    },
    [updateStoryScene, upsertKeyframeIntoList]
  );

  const handleBakePropPhysics = useCallback(
    (itemId: string) => {
      const tNow = clampNum(Math.round(playheadRef.current * 1000) / 1000, 0, 1);
      const curItem = sceneState.items.find((i) => i.id === itemId);
      if (curItem) {
        const curAtt = evaluateItemAttachmentAtTime(curItem, tNow);
        if (curAtt.parentItemId) {
          handleDetachObjectAtPlayhead(itemId, { withPhysicsThrow: true });
          return;
        }
      }
      const liveWorld = viewportActionsRef.current?.getItemWorldTransform(itemId) ?? null;
      const sampleGroundY = (x: number, z: number, y: number): number => {
        const hit = viewportActionsRef.current?.getSurfaceHeightBelow(x, z, y + 1.5, itemId);
        return typeof hit === 'number' && Number.isFinite(hit) ? hit : 0;
      };
      updateStoryScene(
        (prev) => ({
          ...prev,
          items: prev.items.map((item) => {
            if (item.id !== itemId) return item;
            const phys = {
              mode: 'dynamic' as const,
              gravityScale: item.propPhysics?.gravityScale ?? 1.0,
              bounciness: item.propPhysics?.bounciness ?? 0.42,
              friction: item.propPhysics?.friction ?? 0.55,
              throwSpeed: item.propPhysics?.throwSpeed ?? 0,
              throwAngleDeg: item.propPhysics?.throwAngleDeg ?? 25,
              throwYawDeg: item.propPhysics?.throwYawDeg ?? 0,
              spinRate: item.propPhysics?.spinRate ?? 90,
            };
            const baked = bakePropPhysicsKeyframes(
              item,
              phys,
              tNow,
              prev.duration,
              () => `kf_${uid()}`,
              {
                startPosition: liveWorld?.position,
                startRotationDeg: liveWorld?.rotationDeg,
                startScale: liveWorld?.scale,
                forwardXZ: liveWorld?.forwardXZ,
                sampleGroundY,
              }
            );
            const preservedBefore = item.keyframes.filter((k) => k.time < tNow - 0.01);
            return {
              ...item,
              propPhysics: phys,
              keyframes: [...preservedBefore, ...baked].sort((a, b) => a.time - b.time),
            };
          }),
        }),
        { label: 'Simulate & Bake Prop Physics' }
      );
    },
    [handleDetachObjectAtPlayhead, sceneState.items, updateStoryScene]
  );

  const handleCollisionTriggered = useCallback(
    (sourceItemId: string, ruleId: string) => {
      const srcItem = sceneState.items.find((i) => i.id === sourceItemId);
      const rule = srcItem?.collisionRules?.find((r) => r.id === ruleId);
      if (!rule) return;

      if (rule.actionKind === 'motion' && rule.motionSlot) {
        const targetChar =
          srcItem?.kind === 'character'
            ? srcItem
            : sceneState.items.find((i) => i.id === rule.targetItemId && i.kind === 'character') ??
              activeCharacter;
        if (targetChar) {
          updateStoryScene(
            (prev) => ({
              ...prev,
              items: prev.items.map((it) =>
                it.id === targetChar.id ? { ...it, animSlot: rule.motionSlot! } : it
              ),
            }),
            false
          );
        }
      } else if (rule.actionKind === 'expression' && rule.expressionId) {
        const targetChar =
          srcItem?.kind === 'character'
            ? srcItem
            : sceneState.items.find((i) => i.id === rule.targetItemId && i.kind === 'character') ??
              activeCharacter;
        if (targetChar) {
          updateStoryScene(
            (prev) => ({
              ...prev,
              items: prev.items.map((it) =>
                it.id === targetChar.id ? { ...it, expressionId: rule.expressionId } : it
              ),
            }),
            false
          );
        }
      } else if (rule.actionKind === 'sound' && rule.audioClipId) {
        void (async () => {
          const res = await AudioEngine.getClipBuffer(rule.audioClipId!);
          if (!res.buffer) return;
          const ctx = AudioEngine.getContext();
          if (!ctx) return;
          if (ctx.state === 'suspended') await ctx.resume();
          const src = ctx.createBufferSource();
          src.buffer = res.buffer;
          src.connect(ctx.destination);
          src.start(0);
        })();
      }
    },
    [activeCharacter, sceneState.items, updateStoryScene]
  );

  const handleSelectTimelineTarget = useCallback(
    (target: TimelineSelectionTarget) => {
      if (!target) {
        setModifyContext((prev) => {
          if (!prev) return prev;
          if (
            prev.kind === 'motionClip' ||
            prev.kind === 'keyframe' ||
            prev.kind === 'cameraLookCue' ||
            prev.kind === 'beat'
          ) {
            return null;
          }
          if (prev.kind === 'sceneItem') {
            const it = sceneState.items.find((i) => i.id === prev.itemId);
            if (it?.kind === 'audio') return null;
          }
          return prev;
        });
        return;
      }
      if (target.kind === 'motionClip') {
        setSelectedIds([target.itemId]);
        setModifyContext({
          kind: 'motionClip',
          itemId: target.itemId,
          stepId: target.stepId,
        });
      } else if (target.kind === 'keyframe') {
        setSelectedIds([target.itemId]);
        setModifyContext({
          kind: 'keyframe',
          itemId: target.itemId,
          keyframeId: target.keyframeId,
        });
      } else if (target.kind === 'audioClip') {
        setSelectedIds([target.itemId]);
        setModifyContext({ kind: 'sceneItem', itemId: target.itemId });
      } else if (target.kind === 'speechClip') {
        setSelectedIds([target.charId]);
      } else if (target.kind === 'cameraLookCue') {
        setModifyContext({ kind: 'cameraLookCue', cueId: target.cueId });
      } else if (target.kind === 'beat') {
        setModifyContext({ kind: 'beat', beatId: target.beatId });
      }
    },
    [sceneState.items]
  );

  // Active Motion Chain sequenced playback loop (from ANIMATE panel quick preview)
  useEffect(() => {
    if (!isPlayingChain || !activeCharacter) return;
    const chain = activeCharacter.motionChain ?? [];
    if (chain.length === 0) {
      setIsPlayingChain(false);
      return;
    }

    let stepIdx = 0;
    const charId = activeCharacter.id;
    const applyStep = (idx: number) => {
      const s = chain[idx];
      if (!s) return;
      updateStoryScene(
        (prev) => ({
          ...prev,
          items: prev.items.map((it) =>
            it.id === charId
              ? {
                  ...it,
                  animSlot: s.slot,
                  animSpeed: s.speed,
                  animMirror: s.mirror,
                  puppetPose: undefined,
                }
              : it
          ),
        }),
        false
      );
    };

    applyStep(0);
    const intervalId = window.setInterval(() => {
      stepIdx += 1;
      if (stepIdx >= chain.length) {
        if (activeCharacter.motionChainLoop) {
          stepIdx = 0;
        } else {
          setIsPlayingChain(false);
          return;
        }
      }
      applyStep(stepIdx);
    }, 2200);

    return () => {
      window.clearInterval(intervalId);
    };
  }, [
    isPlayingChain,
    activeCharacter?.id,
    activeCharacter?.motionChain,
    activeCharacter?.motionChainLoop,
    updateStoryScene,
  ]);

  const hydrateLiveDirectorForCharacter = useCallback(
    (charId?: string | null) => {
      if (!charId) return;
      const targetChar = sceneState.items.find((i) => i.id === charId && i.kind === 'character');
      if (!targetChar) return;
      const assetMeta = targetChar.customAssetId
        ? store.customAssets.find((a) => a.id === targetChar.customAssetId)
        : undefined;
      const savedDefaults =
        targetChar.liveDirectorDefaults ??
        resolveStoryCharacterDefaults(assetMeta?.storyDefaults, targetChar.actorTarget)
          ?.liveDirectorDefaults;
      setLiveDirector((prev) => {
        const freshBase = createDefaultLiveDirectorConfig();
        const hydrated = applyLiveDirectorDefaults(freshBase, savedDefaults);
        return {
          ...hydrated,
          mode: prev.mode,
          passMask: prev.passMask,
          recordSpeed: prev.recordSpeed,
        };
      });
    },
    [sceneState.items, store.customAssets]
  );

  // Auto-restore saved per-character Live Motion Director defaults when switching characters
  const lastHydratedLiveDirCharRef = useRef<string | null>(null);
  useEffect(() => {
    const targetId =
      modifyContext?.kind === 'liveDirector'
        ? modifyContext.characterId ?? activeCharacter?.id ?? null
        : activeCharacter?.id ?? null;
    if (!targetId || targetId === lastHydratedLiveDirCharRef.current) return;
    lastHydratedLiveDirCharRef.current = targetId;
    hydrateLiveDirectorForCharacter(targetId);
  }, [modifyContext, activeCharacter?.id, hydrateLiveDirectorForCharacter]);

  const handleDownloadCompleteCharacter = useCallback(
    async (charItemId: string): Promise<boolean> => {
      const charItem = sceneState.items.find(
        (i) => i.id === charItemId && i.kind === 'character'
      );
      if (!charItem) return false;
      const assetId =
        charItem.customAssetId ??
        resolveLinkedCustomAssetId(
          charItem.actorTarget,
          store.currentProject?.heroCustomAssetId,
          store.currentLevel?.entities
        );
      if (!assetId) return false;
      const baseAsset = store.customAssets.find((a) => a.id === assetId);
      if (!baseAsset) return false;

      // Persist all live character tweaks (Motion Director speeds/foot-lock, pose, face, visemes, spring bones)
      handleSaveCharacterDefaults(charItem.id);

      const buffer = await getAssetBlob(baseAsset.id);
      if (!buffer || buffer.byteLength === 0) return false;

      const isActiveLiveDirChar =
        ((modifyContext?.kind === 'liveDirector' ? modifyContext.characterId : undefined) ??
          activeCharacter?.id) === charItem.id;
      const liveDirDefaultsNow = isActiveLiveDirChar
        ? extractLiveDirectorDefaults(liveDirector)
        : charItem.liveDirectorDefaults;

      const sceneWithLatest =
        liveDirDefaultsNow
          ? {
              ...sceneState,
              items: sceneState.items.map((it) =>
                it.id === charItem.id ? { ...it, liveDirectorDefaults: liveDirDefaultsNow } : it
              ),
            }
          : sceneState;

      const exportMeta = mergeLiveStoryCharacterTweaksIntoAssetMeta(
        enrichCustomAssetVoiceMeta(baseAsset),
        sceneWithLatest,
        store.currentProject?.heroCustomAssetId,
        store.currentLevel?.entities
      );
      const archive = await buildCharacterArchive(
        exportMeta,
        buffer,
        charItem.name || baseAsset.name
      );
      const outcome = await saveBlobToDesktop(archive.blob, archive.filename, {
        description: 'Maker Character Package (.character.zip)',
        accept: { 'application/zip': ['.zip'] },
      });
      return outcome !== 'cancelled';
    },
    [
      sceneState,
      store.currentProject?.heroCustomAssetId,
      store.currentLevel?.entities,
      store.customAssets,
      handleSaveCharacterDefaults,
      modifyContext,
      activeCharacter?.id,
      liveDirector,
    ]
  );

  const handleOpenLiveDirector = useCallback(
    (charId?: string) => {
      const targetId =
        charId ??
        activeCharacter?.id ??
        sceneState.items.find((i) => i.kind === 'character')?.id;
      if (targetId && !selectedIds.includes(targetId)) {
        setSelectedIds([targetId]);
      }
      if (targetId) {
        lastHydratedLiveDirCharRef.current = targetId;
        hydrateLiveDirectorForCharacter(targetId);
      }
      setModifyContext({ kind: 'liveDirector', characterId: targetId });
      const scanned = viewportActionsRef.current?.rescanStageSense?.();
      if (scanned) setStageSenseTargets(scanned);
    },
    [activeCharacter?.id, sceneState.items, selectedIds, hydrateLiveDirectorForCharacter]
  );

  const handleStartLiveDirectorRehearse = useCallback(() => {
    clearLiveDirectorCountdown();
    const scanned = viewportActionsRef.current?.rescanStageSense?.();
    if (scanned) setStageSenseTargets(scanned);
    setLiveDirector((prev) => {
      const next = { ...prev, mode: 'rehearse' as const };
      if (next.passMask !== 'fullBody') {
        setIsPlaying(true);
      } else {
        setIsPlaying(false);
      }
      setIsRecording(false);
      return next;
    });
  }, [clearLiveDirectorCountdown]);

  const handleStartLiveDirectorRecord = useCallback(() => {
    clearLiveDirectorCountdown();
    const scanned = viewportActionsRef.current?.rescanStageSense?.();
    if (scanned) setStageSenseTargets(scanned);
    setIsPlaying(false);
    setIsRecording(false);
    setLiveDirector((prev) => ({ ...prev, mode: 'countdown' }));
    let remaining = 3;
    setLiveDirectorCountdown(remaining);
    liveDirectorCountdownTimerRef.current = window.setInterval(() => {
      remaining -= 1;
      if (remaining <= 0) {
        if (liveDirectorCountdownTimerRef.current !== null) {
          window.clearInterval(liveDirectorCountdownTimerRef.current);
          liveDirectorCountdownTimerRef.current = null;
        }
        setLiveDirectorCountdown(null);
        setLiveDirector((prev) => ({ ...prev, mode: 'record' }));
        setIsPlaying(true);
        setIsRecording(true);
      } else {
        setLiveDirectorCountdown(remaining);
      }
    }, 650);
  }, [clearLiveDirectorCountdown]);

  useEffect(() => {
    if (liveDirector.mode === 'record' && !isPlaying && !isRecording) {
      setLiveDirector((prev) =>
        prev.mode === 'record' ? { ...prev, mode: 'off' } : prev
      );
    }
  }, [isPlaying, isRecording, liveDirector.mode]);

  const handleStopLiveDirector = useCallback(() => {
    clearLiveDirectorCountdown();
    setLiveDirector((prev) => (prev.mode === 'off' ? prev : { ...prev, mode: 'off' }));
    setIsPlaying(false);
    setIsRecording(false);
  }, [clearLiveDirectorCountdown]);

  const handleTriggerLiveDirectorAction = useCallback(
    (action?: LiveDirectorContextActionKind, upperBodyOnly?: boolean) => {
      setLiveDirectorActionReq((prev) => ({
        nonce: (prev?.nonce ?? 0) + 1,
        action,
        upperBodyOnly,
      }));
    },
    []
  );

  const handleCommitLiveDirectorTake = useCallback(
    (charId: string, result: LiveDirectorTakeCompileResult) => {
      if (!result) return;
      if (result.passMask === 'fullBody') {
        const nextBaseKfs = result.baseKeyframes ?? [];
        const nextChainSteps = result.motionChainSteps ?? [];
        if (nextBaseKfs.length === 0 && nextChainSteps.length === 0) return;
        const takeStartNorm =
          nextBaseKfs.length > 0
            ? nextBaseKfs[0].time
            : nextChainSteps[0]?.startTime ?? 0;
        const takeEndNorm =
          nextBaseKfs.length > 0
            ? nextBaseKfs[nextBaseKfs.length - 1].time
            : (nextChainSteps[nextChainSteps.length - 1]?.startTime ?? 0) +
              (nextChainSteps[nextChainSteps.length - 1]?.durationNorm ?? 0.05);
        updateStoryScene(
          (prev) => ({
            ...prev,
            items: prev.items.map((it) => {
              if (it.id !== charId) return it;
              const existingKfs = it.keyframes ?? [];
              const lo = takeStartNorm - 0.005;
              const hi = takeEndNorm + 0.005;
              const keptKfs = existingKfs.filter(
                (kf) => kf.time < lo || kf.time > hi || kf.kind === 'face'
              );
              const mergedKfs = [...keptKfs, ...nextBaseKfs].sort(
                (a, b) => a.time - b.time
              );
              const existingChain = (it.motionChain ?? []).filter((s) => {
                const sStart = s.startTime ?? 0;
                const sEnd = sStart + (s.durationNorm ?? 0.1);
                return sEnd <= lo || sStart >= hi;
              });
              const mergedChain = [...existingChain, ...nextChainSteps].sort(
                (a, b) => (a.startTime ?? 0) - (b.startTime ?? 0)
              );
              const lastKf = nextBaseKfs[nextBaseKfs.length - 1];
              return {
                ...it,
                keyframes: mergedKfs,
                motionChain: mergedChain,
                motionChainLoop: false,
                ...(lastKf
                  ? {
                      position: lastKf.position,
                      rotationDeg: lastKf.rotationDeg,
                    }
                  : {}),
              };
            }),
          }),
          { label: 'Record Live Director Take' }
        );
        setLastLiveTakeSummary(result.summary);
        return;
      }

      if (result.overlayLayer) {
        const layer = result.overlayLayer;
        updateStoryScene(
          (prev) => ({
            ...prev,
            items: prev.items.map((it) => {
              if (it.id !== charId) return it;
              const layers = getNormalizedItemLayers(it);
              const hasLayer = layers.some((l) => l.id === layer.id);
              const updatedLayers = hasLayer
                ? layers.map((l) => (l.id === layer.id ? { ...l, ...layer, visible: true } : l))
                : [...layers, layer];
              const baseSerialized = {
                ...updatedLayers[0],
                keyframes: [],
                puppetPose: undefined,
                handPoses: undefined,
                expressionId: undefined,
                visemeId: undefined,
                faceParams: undefined,
                faceHeadPose: undefined,
              };
              const upperSerialized = updatedLayers.slice(1);
              return {
                ...it,
                animationLayers: [baseSerialized, ...upperSerialized],
              };
            }),
          }),
          { label: `Record Live Director ${layer.name}` }
        );
        setLastLiveTakeSummary(result.summary);
      }
    },
    [updateStoryScene]
  );

  const handleCarryLiveEndPoseToNextScene = useCallback(
    (charId: string) => {
      const target = sceneState.items.find((i) => i.id === charId);
      if (!target) return;
      const carry = extractCharacterEndStateForNextScene(target);
      updateStoryScene(
        (prev) => ({
          ...prev,
          items: prev.items.map((it) => {
            if (it.id !== charId) return it;
            return {
              ...it,
              position: carry.position,
              rotationDeg: carry.rotationDeg,
              puppetPose: carry.puppetPose,
              faceHeadPose: carry.faceHeadPose,
              keyframes: [],
              motionChain: [],
              animationLayers: undefined,
              activeLayerId: undefined,
            };
          }),
        }),
        { label: 'Carry End Pose to Next Scene' }
      );
      playheadRef.current = 0;
      setPlayhead(0);
      setIsPlaying(false);
      setLastLiveTakeSummary(
        `Carried ${target.name}'s end pose to t = 0.0s — ready for the next beat.`
      );
    },
    [sceneState.items, updateStoryScene]
  );

  // ArrowLeft / ArrowRight step the main timeline frame by frame (Shift + Arrow jumps 10 frames)
  useEffect(() => {
    if (isRenderingStill || renderProgress || liveDirector.mode !== 'off') return;
    const onFrameStepKeyDown = (ev: KeyboardEvent) => {
      if (ev.defaultPrevented || ev.ctrlKey || ev.metaKey || ev.altKey) return;
      if (ev.key !== 'ArrowLeft' && ev.key !== 'ArrowRight') return;
      const target = ev.target as HTMLElement | null;
      if (target) {
        const tag = target.tagName;
        if (
          tag === 'INPUT' ||
          tag === 'TEXTAREA' ||
          tag === 'SELECT' ||
          target.isContentEditable
        ) {
          return;
        }
      }
      ev.preventDefault();
      const step = (ev.key === 'ArrowRight' ? 1 : -1) * (ev.shiftKey ? 10 : 1);
      const nextNorm = stepTimelineFrame(
        playheadRef.current,
        sceneState.duration,
        sceneState.fps ?? 30,
        step
      );
      playheadRef.current = nextNorm;
      setIsPreviewingStoryboardShot(false);
      setViewportPreviewSource('main');
      setIsPlaying(false);
      setPlayhead(nextNorm);
      if (audioScrubEnabled) {
        playStoryAudioScrubGrain(sceneState, nextNorm);
      }
    };
    window.addEventListener('keydown', onFrameStepKeyDown);
    return () => window.removeEventListener('keydown', onFrameStepKeyDown);
  }, [
    audioScrubEnabled,
    isRenderingStill,
    liveDirector.mode,
    renderProgress,
    sceneState,
  ]);

  const handleUpdateLook = useCallback(
    (patch: Partial<StoryLookSettings>) => {
      updateStoryScene(
        (prev) => {
          const nextLook = { ...prev.look, ...patch };
          let nextLights = prev.lights;
          if (
            typeof patch.sunAngleDeg === 'number' ||
            typeof patch.sunElevationDeg === 'number'
          ) {
            const keyIdx = prev.lights.findIndex((l) => l.id === 'light_key_sun');
            const fallbackDirIdx = prev.lights.findIndex((l) => l.kind === 'directional');
            const targetIdx = keyIdx >= 0 ? keyIdx : fallbackDirIdx;
            if (targetIdx >= 0) {
              const targetLight = prev.lights[targetIdx];
              const t = targetLight.target ?? [0, 0.8, 0];
              const curDx = targetLight.position[0] - t[0];
              const curDy = targetLight.position[1] - t[1];
              const curDz = targetLight.position[2] - t[2];
              const curDist = Math.hypot(curDx, curDy, curDz);
              const dist =
                curDist > 1.0 ? curDist : prev.worldImported ? 18 : 12;
              const currentElDeg =
                curDist > 0.2
                  ? Math.max(
                      8,
                      Math.min(
                        85,
                        (Math.asin(Math.max(-1, Math.min(1, curDy / curDist))) * 180) / Math.PI
                      )
                    )
                  : nextLook.sunElevationDeg ?? 46;
              const azRad = ((nextLook.sunAngleDeg ?? 42) * Math.PI) / 180;
              const elDeg =
                typeof patch.sunElevationDeg === 'number'
                  ? Math.max(8, Math.min(85, patch.sunElevationDeg))
                  : currentElDeg;
              const elRad = (elDeg * Math.PI) / 180;
              const horiz = Math.cos(elRad) * dist;
              const keyPos: [number, number, number] = [
                Number((t[0] + Math.sin(azRad) * horiz).toFixed(2)),
                Number((t[1] + Math.sin(elRad) * dist).toFixed(2)),
                Number((t[2] + Math.cos(azRad) * horiz).toFixed(2)),
              ];
              nextLights = prev.lights.map((l, i) =>
                i === targetIdx ? { ...l, position: keyPos } : l
              );
            }
          }
          return { ...prev, look: nextLook, lights: nextLights };
        },
        { label: 'Edit Scene Look', coalesceKey: 'story:look' }
      );
    },
    [updateStoryScene]
  );

  const handleApplySunPreset = useCallback(
    (azimuthDeg: number, elevationDeg: number) => {
      updateStoryScene(
        (prev) => {
          const charItem =
            prev.items.find((it) => it.kind === 'character' && selectedIds.includes(it.id)) ??
            prev.items.find((it) => it.kind === 'character' && it.visible);
          const center: [number, number, number] = charItem
            ? [charItem.position[0], charItem.position[1] + 0.9, charItem.position[2]]
            : [0, 0.8, 0];
          const rotRad = charItem ? (charItem.rotationDeg[1] * Math.PI) / 180 : 0;
          const worldAzDeg = azimuthDeg + (charItem ? charItem.rotationDeg[1] : 0);
          const normAz = ((worldAzDeg % 360) + 360) % 360;
          const azRad = (normAz * Math.PI) / 180;
          const elRad = (Math.max(8, Math.min(85, elevationDeg)) * Math.PI) / 180;
          const dist = prev.worldImported ? 18 : 12;
          const horiz = Math.cos(elRad) * dist;
          void rotRad;
          const keyPos: [number, number, number] = [
            Number((center[0] + Math.sin(azRad) * horiz).toFixed(2)),
            Number((center[1] + Math.sin(elRad) * dist).toFixed(2)),
            Number((center[2] + Math.cos(azRad) * horiz).toFixed(2)),
          ];
          const keyIdx = prev.lights.findIndex((l) => l.id === 'light_key_sun');
          const fallbackDirIdx = prev.lights.findIndex((l) => l.kind === 'directional');
          const targetIdx = keyIdx >= 0 ? keyIdx : fallbackDirIdx;
          const nextLights =
            targetIdx >= 0
              ? prev.lights.map((l, i) =>
                  i === targetIdx ? { ...l, position: keyPos, target: center, visible: true } : l
                )
              : prev.lights;
          return {
            ...prev,
            look: {
              ...prev.look,
              sunAngleDeg: Math.round(normAz),
              sunElevationDeg: Math.round(elevationDeg),
            },
            lights: nextLights,
          };
        },
        { label: 'Set Key Sun Angle' }
      );
    },
    [selectedIds, updateStoryScene]
  );

  const handleApplyCameraFraming = useCallback(
    (preset: StoryCameraFramingPreset) => {
      const targetFov = preset === 'closeup' ? 32 : preset === 'wide' ? 52 : 42;
      setActiveViewportFov(targetFov);
      viewportActionsRef.current?.frameCameraPreset(preset, targetFov);
      if (sceneState.activeCameraId !== 'studio') {
        handleUpdateCamera(sceneState.activeCameraId, { fov: targetFov });
      }
    },
    [handleUpdateCamera, sceneState.activeCameraId]
  );

  const handleChangeActiveFov = useCallback(
    (fov: number) => {
      setActiveViewportFov(fov);
      viewportActionsRef.current?.setActiveFov(fov);
      if (sceneState.activeCameraId !== 'studio') {
        handleUpdateCamera(sceneState.activeCameraId, { fov });
      }
    },
    [handleUpdateCamera, sceneState.activeCameraId]
  );

  const handleChangeOrthoLockMode = useCallback((mode: StoryOrthoViewLockMode) => {
    setOrthoLockMode(mode);
    setActiveViewAngle(
      mode === 'front'
        ? 'F'
        : mode === 'left'
        ? 'L'
        : mode === 'right'
        ? 'R'
        : mode === 'top'
        ? 'T'
        : null
    );
  }, []);

  const handleTogglePreviewMode = useCallback(() => {
    setIsPreviewMode((prev) => {
      const next = !prev;
      if (next) {
        setOrthoLockMode('off');
        setIsRecording(false);
        setPlayhead(0);
        if (storyWorldsMeta.worlds.length > 1) {
          setIsPlayingAllMovie(true);
        }
        setIsPlaying(true);
      } else {
        setIsPlaying(false);
        setIsPlayingAllMovie(false);
      }
      return next;
    });
  }, [storyWorldsMeta.worlds.length]);

  const handleToggleWorldSet = useCallback(
    (nextWorldImported: boolean) => {
      let targetLevel = currentLevel;
      if (nextWorldImported) {
        const ensured = store.ensureMovieSetWorldForStory();
        targetLevel = ensured.level ?? currentLevel;
      } else {
        setSceneryTool('move');
      }
      updateStoryScene(
        (prev) => {
          if (prev.worldImported === nextWorldImported) return prev;
          return {
            ...prev,
            worldImported: nextWorldImported,
            items: regroundStoryItemsForWorldToggle(
              prev.items,
              prev.worldImported,
              nextWorldImported,
              targetLevel
            ),
            cameras: shiftStoryCamerasForWorldToggle(
              prev.cameras,
              prev.worldImported,
              nextWorldImported,
              targetLevel
            ),
          };
        },
        { label: nextWorldImported ? 'Switch to 3D World Set' : 'Switch to Studio Floor' }
      );
    },
    [currentLevel, store, updateStoryScene]
  );

  const handleSelectSceneryDomain = useCallback(
    (domain: StorySceneryDomainId) => {
      if (!sceneState.worldImported) {
        handleToggleWorldSet(true);
      }
      store.setActiveWorldDomain(domain);
      setLeftTabAndOpen('look');
      setLookSubTab('scenery');
      setModifyContext({ kind: 'worldScenery', domain });
      if (domain === 'buildings') {
        setSceneryTool('add');
      } else {
        setSceneryTool('terrain');
        if (domain === 'mountains') setSceneryBrush('raiseGround');
        else if (domain === 'water') setSceneryBrush('paintWaterLake');
        else if (domain === 'grass') setSceneryBrush('paintGrass');
        else if (domain === 'dirtRoads') setSceneryBrush('paintRoad');
        else if (domain === 'flora') setSceneryBrush('scatterTree');
      }
    },
    [sceneState.worldImported, handleToggleWorldSet, store]
  );

  const buildSceneryBrushOptions = useCallback(
    (effectiveBrush: TerrainBrush, isStart = false) => {
      const floraCfg = resolveFloraScatterSettings(currentLevel?.terrain?.floraScatterSettings);
      const activeFlowerKeys = getActiveFlowerVariantKeys(floraCfg);
      const activePlantKeys = getActivePlantVariantKeys(floraCfg);
      const isDot =
        (effectiveBrush === 'scatterTree' && floraCfg.treePlacementMode === 'dot') ||
        (effectiveBrush === 'scatterRock' && floraCfg.rockPlacementMode === 'dot') ||
        (effectiveBrush === 'scatterMushroom' &&
          (floraCfg.mushrooms?.placementMode ?? 'dot') === 'dot') ||
        ((effectiveBrush === 'scatterPlant' ||
          effectiveBrush === 'scatterFlower' ||
          effectiveBrush === 'scatterCustom') &&
          floraCfg.plantPlacementMode === 'dot');
      return {
        strength: store.terrainBrushStrength,
        falloff: store.terrainBrushFalloff,
        isStrokeStart: isStart,
        ...(effectiveBrush === 'scatterRock' ? { rockConfig: floraCfg.rocks } : {}),
        ...(effectiveBrush === 'scatterTree' ? { treeConfig: floraCfg.trees } : {}),
        ...(effectiveBrush === 'scatterMushroom' ? { mushroomConfig: floraCfg.mushrooms } : {}),
        ...(isDot ? { singleItem: true } : {}),
        ...(effectiveBrush === 'scatterFlower'
          ? {
              botanicalVariantKey: activeFlowerKeys[0],
              botanicalVariantKeys: activeFlowerKeys,
              itemSizeScale: floraCfg.flowerSizeScale,
              itemSizeVariation: floraCfg.flowerSizeVariation,
            }
          : {}),
        ...(effectiveBrush === 'scatterPlant'
          ? {
              botanicalVariantKey: activePlantKeys[0],
              botanicalVariantKeys: activePlantKeys,
              itemSizeScale: floraCfg.plantSizeScale,
              itemSizeVariation: floraCfg.plantSizeVariation,
            }
          : {}),
        ...(effectiveBrush === 'scatterCustom'
          ? {
              itemSizeScale: floraCfg.customSizeScale,
              itemSizeVariation: floraCfg.customSizeVariation,
            }
          : {}),
      };
    },
    [currentLevel, store.terrainBrushFalloff, store.terrainBrushStrength]
  );

  const handleSceneryTerrainStroke = useCallback(
    (
      x: number,
      z: number,
      radius: number,
      recordUndo: boolean,
      brushOverride?: TerrainBrush
    ) => {
      const effBrush = brushOverride ?? sceneryBrush;
      store.applyBrush(
        effBrush,
        x,
        z,
        radius,
        recordUndo,
        effBrush === 'scatterCustom' ? sceneryScatterAssetId ?? undefined : undefined,
        buildSceneryBrushOptions(effBrush, recordUndo)
      );
    },
    [store, sceneryBrush, sceneryScatterAssetId, buildSceneryBrushOptions]
  );

  const handleSceneryStrokeBatchCommit = useCallback(
    (brush: TerrainBrush, points: Array<{ x: number; z: number }>, radius: number) => {
      if (brush === 'carveGeoloGorge') {
        if (points.length < 2) return;
        const winCfg = (
          window as unknown as {
            __makerGeoloDrawConfig?: {
              gorgeMat: GeoloGorgeMaterial;
              width: number;
              depth: number;
              wallHeight: number;
              rockfall: boolean;
              recess: 'none' | 'left' | 'right';
              chock: boolean;
              scree: number;
              carve: boolean;
              fillWater: boolean;
              rock: GeoloRock;
              stoneSurface: GeoloStoneSurface | 'none';
              moss: number;
              seed: number;
              lod: GeoloLod;
            };
          }
        ).__makerGeoloDrawConfig;

        const cfg = winCfg ?? {
          gorgeMat: 'gohrisch' as GeoloGorgeMaterial,
          width: Math.max(4.5, radius * 2),
          depth: 2.8,
          wallHeight: 7.5,
          rockfall: true,
          recess: 'left' as const,
          chock: true,
          scree: 24,
          carve: true,
          fillWater: false,
          rock: 'gohrisch' as GeoloRock,
          stoneSurface: 'none' as const,
          moss: 0.45,
          seed: 42,
          lod: 'mid' as GeoloLod,
        };

        const pathPts: [number, number][] = [];
        for (const p of points) {
          const prev = pathPts[pathPts.length - 1];
          if (!prev || Math.hypot(p.x - prev[0], p.z - prev[1]) >= 0.8) {
            pathPts.push([Math.round(p.x * 100) / 100, Math.round(p.z * 100) / 100]);
          }
        }
        if (pathPts.length < 2) return;
        const totalSpan = pathPts.reduce(
          (acc, p, i) =>
            i === 0 ? 0 : acc + Math.hypot(p[0] - pathPts[i - 1][0], p[1] - pathPts[i - 1][1]),
          0
        );
        if (totalSpan < 2.0) return;

        const midPt = pathPts[Math.floor(pathPts.length / 2)];
        const feat: GeoloPlacedFeature = {
          id: `geo_gorge_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
          label: `${cfg.gorgeMat === 'gohrisch' ? 'Gohrisch' : cfg.gorgeMat === 'limestone' ? 'Limestone' : 'Sandstone'} Gorge`,
          category: 'gorge',
          x: midPt[0],
          yOffset: 0,
          z: midPt[1],
          yaw: 0,
          scale: 1,
          seed: cfg.seed,
          lod: cfg.lod,
          rock: cfg.gorgeMat,
          stoneSurface: cfg.stoneSurface,
          moss: cfg.moss,
          weathering: 0.5,
          gorgeMaterial: cfg.gorgeMat,
          length: Math.round(totalSpan),
          width: cfg.width,
          depth: cfg.depth,
          wallHeight: cfg.wallHeight,
          meander: 0,
          rockfall: cfg.rockfall,
          recess: cfg.recess,
          chock: cfg.chock,
          scree: cfg.scree,
          carved: cfg.carve,
          pathPoints: pathPts,
        };

        store.updateLevel('draw gorge spline', (lvl) => {
          let next = lvl.terrain ?? createInitialTerrain();
          if (cfg.carve) {
            next = carveGeoloGorgeIntoTerrain(next, feat);
          }
          return {
            ...lvl,
            terrain: {
              ...next,
              geoloFeatures: [...(next.geoloFeatures ?? []), feat],
              revision: next.revision + 1,
            },
          };
        });
        return;
      }

      if (brush === 'carveGeoloEdge') {
        if (points.length < 2) return;
        const winEdge = (
          window as unknown as {
            __makerGeoloEdgeConfig?: {
              edgeCategory: 'cliffLine' | 'slateFace' | 'soilProfile';
              cliffKind: GeoloCliffLineKind;
              edgeHeight: number;
              setback: number;
              edgeErosion: number;
              dipAngle: number;
              soilPreset: GeoloSoilPreset;
              carveEdge: boolean;
              rock: GeoloRock;
              stoneSurface: GeoloStoneSurface | 'none';
              moss: number;
              seed: number;
              lod: GeoloLod;
            };
          }
        ).__makerGeoloEdgeConfig;

        const cfg = winEdge ?? {
          edgeCategory: 'cliffLine' as const,
          cliffKind: 'sandstone' as GeoloCliffLineKind,
          edgeHeight: 3.6,
          setback: 1.4,
          edgeErosion: 0.45,
          dipAngle: 26,
          soilPreset: 'forestBrownEarth' as GeoloSoilPreset,
          carveEdge: true,
          rock: 'sandstone' as GeoloRock,
          stoneSurface: 'none' as const,
          moss: 0.4,
          seed: 42,
          lod: 'mid' as GeoloLod,
        };

        const pathPts: [number, number][] = [];
        for (const p of points) {
          const prev = pathPts[pathPts.length - 1];
          if (!prev || Math.hypot(p.x - prev[0], p.z - prev[1]) >= 0.7) {
            pathPts.push([Math.round(p.x * 100) / 100, Math.round(p.z * 100) / 100]);
          }
        }
        if (pathPts.length < 2) return;
        const totalSpan = pathPts.reduce(
          (acc, p, i) =>
            i === 0 ? 0 : acc + Math.hypot(p[0] - pathPts[i - 1][0], p[1] - pathPts[i - 1][1]),
          0
        );
        if (totalSpan < 1.5) return;

        const midPt = pathPts[Math.floor(pathPts.length / 2)];
        const feat: GeoloPlacedFeature = {
          id: `geo_${cfg.edgeCategory}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
          label:
            cfg.edgeCategory === 'slateFace'
              ? 'Slate Wall Spline'
              : cfg.edgeCategory === 'soilProfile'
                ? 'Soil Bank Cut'
                : `${cfg.cliffKind[0].toUpperCase()}${cfg.cliffKind.slice(1)} Bank Edge`,
          category: cfg.edgeCategory,
          x: midPt[0],
          yOffset: 0,
          z: midPt[1],
          yaw: 0,
          scale: 1,
          seed: cfg.seed,
          lod: cfg.lod,
          rock: cfg.edgeCategory === 'slateFace' ? 'granite' : cfg.rock,
          stoneSurface: cfg.stoneSurface,
          moss: cfg.moss,
          weathering: 0.45,
          cliffLineKind: cfg.cliffKind,
          length: Math.round(totalSpan),
          height: cfg.edgeHeight,
          setback: cfg.setback,
          curve: 0,
          erosion: cfg.edgeErosion,
          dipAngle: cfg.dipAngle,
          soilPreset: cfg.soilPreset,
          slumps: true,
          sheer: false,
          rough: 0.5,
          joint: 0.5,
          plate: 0.7,
          carved: cfg.carveEdge,
          pathPoints: pathPts,
        };

        store.updateLevel('draw edge spline', (lvl) => {
          let next = lvl.terrain ?? createInitialTerrain();
          if (cfg.carveEdge) {
            next = carveGeoloCliffEdgeIntoTerrain(next, feat);
          }
          return {
            ...lvl,
            terrain: {
              ...next,
              geoloFeatures: [...(next.geoloFeatures ?? []), feat],
              revision: next.revision + 1,
            },
          };
        });
        return;
      }

      if (brush === 'carveGeoloStones') {
        if (points.length < 2) return;
        const winStone = (
          window as unknown as {
            __makerGeoloStoneConfig?: {
              stoneKind: GeoloStoneKind;
              scatterMode: 'cluster' | 'talusFan' | 'lining';
              stoneCount: number;
              stoneSpread: number;
              rock: GeoloRock;
              stoneSurface: GeoloStoneSurface | 'none';
              moss: number;
              seed: number;
              lod: GeoloLod;
            };
          }
        ).__makerGeoloStoneConfig;

        const cfg = winStone ?? {
          stoneKind: 'boulder' as GeoloStoneKind,
          scatterMode: 'lining' as const,
          stoneCount: 16,
          stoneSpread: 4,
          rock: 'granite' as GeoloRock,
          stoneSurface: 'none' as const,
          moss: 0.45,
          seed: 42,
          lod: 'mid' as GeoloLod,
        };

        const pathPts: [number, number][] = [];
        for (const p of points) {
          const prev = pathPts[pathPts.length - 1];
          if (!prev || Math.hypot(p.x - prev[0], p.z - prev[1]) >= 0.7) {
            pathPts.push([Math.round(p.x * 100) / 100, Math.round(p.z * 100) / 100]);
          }
        }
        if (pathPts.length < 2) return;
        const midPt = pathPts[Math.floor(pathPts.length / 2)];
        const feat: GeoloPlacedFeature = {
          id: `geo_stones_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
          label: `${cfg.stoneKind[0].toUpperCase()}${cfg.stoneKind.slice(1)} Path`,
          category: 'stoneScatter',
          x: midPt[0],
          yOffset: 0,
          z: midPt[1],
          yaw: 0,
          scale: 1,
          seed: cfg.seed,
          lod: cfg.lod,
          rock: cfg.rock,
          stoneSurface: cfg.stoneSurface,
          moss: cfg.moss,
          weathering: 0.45,
          stoneKind: cfg.stoneKind,
          scatterMode: cfg.scatterMode,
          count: cfg.stoneCount,
          spread: cfg.stoneSpread,
          minDia: cfg.stoneKind === 'pebble' || cfg.stoneKind === 'chip' ? 0.16 : 0.45,
          maxDia: cfg.stoneKind === 'pebble' || cfg.stoneKind === 'chip' ? 0.45 : 1.35,
          age: 0.6,
          transport: cfg.scatterMode === 'lining' ? 0.55 : 0.35,
          pathPoints: pathPts,
        };

        store.updateLevel('draw stone path spline', (lvl) => {
          const next = lvl.terrain ?? createInitialTerrain();
          return {
            ...lvl,
            terrain: {
              ...next,
              geoloFeatures: [...(next.geoloFeatures ?? []), feat],
              revision: next.revision + 1,
            },
          };
        });
        return;
      }

      store.applyBrushStrokeBatch(
        brush,
        points,
        radius,
        brush === 'scatterCustom' ? sceneryScatterAssetId ?? undefined : undefined,
        buildSceneryBrushOptions(brush, true)
      );
    },
    [store, sceneryScatterAssetId, buildSceneryBrushOptions]
  );

  const handleSceneryEraseBuildingAt = useCallback(
    (x: number, z: number, radius: number) => {
      store.eraseBuildingBlockAt(x, z, radius);
    },
    [store]
  );

  const handleSceneryCaveStrokeCommit = useCallback(
    (points: Array<{ x: number; z: number; floorY: number; radius: number; height: number }>) => {
      if (!points.length) return;
      store.commitCaveStroke({
        points: points.map((p) => ({
          x: p.x,
          z: p.z,
          radius: p.radius,
          height: p.height,
        })),
        floorY: points[0].floorY,
      });
    },
    [store]
  );

  const handleSceneryPlaceBuildingAt = useCallback(
    (x: number, y: number, z: number) => {
      if (!currentLevel) return;
      const pos = levelWorldToBoard(currentLevel, x, z);
      const bbPatch: Partial<BuildingBlockConfig> = {
        ...(sceneryBlockAdj.scaleX !== 1 ? { scaleX: sceneryBlockAdj.scaleX } : {}),
        ...(sceneryBlockAdj.scaleY !== 1 ? { scaleY: sceneryBlockAdj.scaleY } : {}),
        ...(sceneryBlockAdj.scaleZ !== 1 ? { scaleZ: sceneryBlockAdj.scaleZ } : {}),
        ...(sceneryBlockAdj.edgeWear > 0 || sceneryBuildMaterial === 'sandstone'
          ? { edgeWear: sceneryBlockAdj.edgeWear }
          : {}),
        ...(sceneryBuildShape === 'archway' && sceneryBlockAdj.archStyle
          ? { archStyle: sceneryBlockAdj.archStyle }
          : {}),
        ...(sceneryBuildShape === 'windowWall' && sceneryBlockAdj.windowStyle
          ? { windowStyle: sceneryBlockAdj.windowStyle }
          : {}),
        ...(sceneryBuildShape === 'fence' && sceneryBlockAdj.fenceStyle
          ? { fenceStyle: sceneryBlockAdj.fenceStyle }
          : {}),
      };
      store.addBuildingBlockEntity(sceneryBuildShape, sceneryBuildMaterial, pos, {
        elevationY: y,
        rotation: sceneryBlockAdj.rotation,
        scale: sceneryBlockAdj.scale,
        ...(Object.keys(bbPatch).length > 0 ? { buildingBlockPatch: bbPatch } : {}),
      });
    },
    [currentLevel, sceneryBuildShape, sceneryBuildMaterial, sceneryBlockAdj, store]
  );

  const handleSceneryStrokeEnd = useCallback(() => {
    if (!sceneState.worldImported || !currentLevel) return;
    // Gently re-ground characters resting on the sculpted terrain without creating a separate undo step
    updateStoryScene(
      (prev) => {
        let changed = false;
        const nextItems = prev.items.map((item) => {
          if (item.locked || item.kind === 'audio' || item.parentItemId) return item;
          if (item.kind !== 'character') return item;
          const plantedY = sampleStoryWorldGroundY(currentLevel, item.position[0], item.position[2]);
          if (Math.abs(plantedY - item.position[1]) < 0.02) return item;
          changed = true;
          return {
            ...item,
            position: [item.position[0], Number(plantedY.toFixed(3)), item.position[2]] as [
              number,
              number,
              number,
            ],
          };
        });
        return changed ? { ...prev, items: nextItems } : prev;
      },
      false
    );
  }, [sceneState.worldImported, currentLevel, updateStoryScene]);

  const handleEditCharacterFromStory = useCallback((charId?: string) => {
    const targetChar =
      (charId
        ? sceneState.items.find((i) => i.id === charId && i.kind === 'character')
        : null) ?? activeCharacter;
    if (!targetChar) return;
    const actor = targetChar.actorTarget;
    if (actor?.kind === 'monsterBlueprint') {
      const ent = actor.entityId
        ? currentLevel?.entities.find((e) => e.id === actor.entityId)
        : undefined;
      store.openMonsterMaker({
        entityId: actor.entityId ?? null,
        blueprint: ent?.monsterConfig ?? null,
      });
      return;
    }
    const linkedAssetId = resolveStoryItemLinkedAssetId(
      targetChar,
      currentProject,
      currentLevel
    );
    const isBuiltInHero =
      actor?.kind === 'builtInHero' || actor?.kind === 'standardHumanoid';
    const entityId =
      actor && 'entityId' in actor ? (actor.entityId ?? null) : null;
    store.openCharacterMaker(linkedAssetId ?? undefined, {
      storyItemId: targetChar.id,
      itemName: targetChar.name,
      initialAssetId: linkedAssetId,
      isBuiltInHero,
      entityId,
      defaultPresetId: 'stylizedHumanoid',
    });
  }, [activeCharacter, currentLevel, currentProject, sceneState.items, store]);

  return (
    <StoryToolHelpProvider>
    <div
      className={
        isPreviewMode
          ? 'fixed inset-0 z-50 flex flex-col bg-[#0B0D0C] overflow-hidden'
          : 'h-full min-h-0 flex flex-col bg-[#E4E7E3] dark:bg-[#0B0D0C] overflow-hidden'
      }
    >
      {/* Top Toolbar */}
      {!isPreviewMode && (
        <MaybeMobileTopBar
          enabled={isPhone}
          leftTabLabel={
            leftTab === 'storyboard'
              ? 'Board'
              : leftTab.charAt(0).toUpperCase() + leftTab.slice(1)
          }
          leftOpen={mobileLeftOpen}
          onToggleLeft={() => {
            setMobileRightOpen(false);
            setMobileTopMenuOpen(false);
            setMobileLeftOpen((v) => !v);
          }}
          toolsOpen={mobileTopMenuOpen}
          onToggleTools={() => setMobileTopMenuOpen((v) => !v)}
          rightOpen={mobileRightOpen}
          hasSelection={selectedIds.length > 0}
          onToggleRight={() => {
            setMobileLeftOpen(false);
            setMobileTopMenuOpen(false);
            setMobileRightOpen((v) => !v);
          }}
          frameMode={mobileFrameMode}
          onChangeFrameMode={setMobileFrameMode}
        >
        <StoryToolbar
          isPhoneViewport={isPhone}
          transformTool={transformTool}
          onSelectTransformTool={setTransformTool}
          activeViewAngle={activeViewAngle}
          onSnapViewAngle={(angle) => {
            setActiveViewAngle(angle);
            if (orthoLockMode !== 'off') {
              if (angle === 'F') {
                setOrthoLockMode('front');
              } else if (angle === 'L') {
                setOrthoLockMode('left');
              } else if (angle === 'R') {
                setOrthoLockMode('right');
              } else if (angle === 'T') {
                setOrthoLockMode('top');
              } else {
                setOrthoLockMode('off');
                viewportActionsRef.current?.snapViewAngle(angle);
              }
            } else {
              viewportActionsRef.current?.snapViewAngle(angle);
            }
          }}
          viewLocked={viewLocked}
          onToggleViewLocked={() => setViewLocked((v) => !v)}
          orthoLockMode={orthoLockMode}
          onToggleOrthoLock={() => {
            if (orthoLockMode !== 'off') {
              handleChangeOrthoLockMode('off');
            } else if (activeViewAngle === 'L') {
              handleChangeOrthoLockMode('left');
            } else if (activeViewAngle === 'R') {
              handleChangeOrthoLockMode('right');
            } else if (activeViewAngle === 'T') {
              handleChangeOrthoLockMode('top');
            } else {
              handleChangeOrthoLockMode('front');
            }
          }}
          onFocusSelected={() => viewportActionsRef.current?.focusSelected()}
          hasSelection={selectedIds.length > 0}
          viewportNavSpeed={viewportNavSpeed}
          onChangeViewportNavSpeed={setViewportNavSpeed}
          orbitCharacterPivot={orbitCharacterPivot}
          onToggleOrbitCharacterPivot={toggleOrbitCharacterPivot}
          selectedCharacterName={
            activeCharacter && selectedIds.includes(activeCharacter.id)
              ? activeCharacter.name
              : undefined
          }
          cameras={sceneState.cameras}
          activeCameraId={sceneState.activeCameraId}
          onSelectCamera={handleSelectActiveCamera}
          studioCameraMoved={isStudioCameraMoved}
          onResetStudioCamera={handleResetStudioCamera}
          hasStudioHome={Boolean(sceneState.studioHomeCamera)}
          onGoStudioHome={handleGoStudioHome}
          onSetStudioHome={handleSetStudioHome}
          showGrid={sceneState.showGrid}
          onToggleGrid={() =>
            updateStoryScene((prev) => ({ ...prev, showGrid: !prev.showGrid }))
          }
          showCameraIcons={sceneState.showCameraIcons === true}
          onToggleCameraIcons={handleToggleCameraIcons}
          showLightIcons={sceneState.showLightIcons !== false}
          onToggleLightIcons={handleToggleLightIcons}
          panMode={panMode}
          onTogglePanMode={() => setPanMode((p) => !p)}
          onZoomIn={() => viewportActionsRef.current?.zoomBy(0.8)}
          onZoomOut={() => viewportActionsRef.current?.zoomBy(1.25)}
          canUndo={store.canUndo}
          canRedo={store.canRedo}
          undoLabel={store.undoLabel}
          redoLabel={store.redoLabel}
          onUndo={handleStoryUndo}
          onRedo={handleStoryRedo}
          onOpenAiDirector={() => requestOpenContextualAiModal('story')}
          isRenderPanelOpen={modifyContext?.kind === 'renderSettings'}
          cinemaActive={hasActiveCinemaPostEffects(resolveStoryCinemaSettings(sceneState.look))}
          onToggleRenderPanel={() =>
            setModifyContext((prev) =>
              prev?.kind === 'renderSettings' ? null : { kind: 'renderSettings' }
            )
          }
          isPreviewMode={isPreviewMode}
          onTogglePreviewMode={handleTogglePreviewMode}
          stageSenseConfig={sceneState.stageSense}
          stageSenseTargets={stageSenseTargets}
          onChangeStageSense={handleUpdateStageSense}
          onRescanStageSense={() => {
            const scanned = viewportActionsRef.current?.rescanStageSense?.();
            if (scanned) setStageSenseTargets(scanned);
          }}
        />
        </MaybeMobileTopBar>
      )}

      {/* Core Left Dock · Center 3D Viewport · Right MODIFY Dock + Bottom Timeline */}
      <div
        className={
          isPreviewMode
            ? 'flex-1 min-h-0 flex flex-col relative overflow-hidden'
            : isPhone
            ? 'flex-1 min-h-0 flex flex-col overflow-hidden'
            : 'flex-1 min-h-0 py-2 sm:py-2.5 pr-2 sm:pr-2.5 pl-0 flex flex-col gap-2 overflow-hidden'
        }
      >
        <div
          className={
            isPreviewMode
              ? 'flex-1 min-h-0 flex overflow-hidden'
              : isPhone
              ? 'relative flex-1 min-h-0 flex overflow-hidden'
              : 'relative flex-1 min-h-0 flex flex-col lg:flex-row gap-2 sm:gap-2.5 overflow-hidden'
          }
        >
          {!isPreviewMode && (
            <MaybeMobileDrawer
              enabled={isPhone}
              side="left"
              title="Studio Panel"
              open={mobileLeftOpen}
              onClose={() => setMobileLeftOpen(false)}
            >
            <StoryLeftPanel
              mobileDrawerMode={isPhone}
              isOpen={leftPanelOpen}
              onOpenChange={setLeftPanelOpen}
              store={store}
              activeTab={leftTab}
              onChangeTab={(nextTab) => {
                setLeftTab(nextTab);
                setLeftPanelOpen(true);
                if (nextTab === 'look') {
                  if (
                    lookSubTab === 'scenery' &&
                    modifyContext?.kind !== 'worldScenery' &&
                    modifyContext?.kind !== 'panoramaVista'
                  ) {
                    if (sceneState.worldImported) {
                      setModifyContext({ kind: 'worldScenery', domain: 'mountains' });
                    }
                  } else if (
                    lookSubTab === 'lighting' &&
                    modifyContext?.kind !== 'sunShadows' &&
                    modifyContext?.kind !== 'skyAtmosphere' &&
                    modifyContext?.kind !== 'postFx' &&
                    modifyContext?.kind !== 'cameraFraming'
                  ) {
                    setModifyContext({ kind: 'sunShadows' });
                  }
                }
              }}
              sceneState={sceneState}
              selectedIds={selectedIds}
              modifyContext={modifyContext}
              activeCharacter={activeCharacter}
              transformTool={transformTool}
              onSelectTransformTool={setTransformTool}
              onSelectAndFocus={handleSelectAndFocus}
              onSelectLivingElement={(target) => {
                setSelectedIds([]);
                setModifyContext({
                  kind: 'livingElement',
                  element: target.element,
                  id: target.id,
                  label: target.label,
                  sub: target.sub,
                  x: target.x,
                  z: target.z,
                });
              }}
              onToggleVisibility={handleToggleVisibility}
              onToggleShowCameraIcons={handleToggleCameraIcons}
              onToggleShowLightIcons={handleToggleLightIcons}
              onToggleLock={handleToggleLock}
              onDeleteSceneEntity={handleDeleteSceneEntity}
              onDownloadCharacter={handleDownloadCompleteCharacter}
              onDeleteHeroSetPiece={handleDeleteHeroSetPiece}
              onAttachPropToParent={handleAttachPropToParent}
              onAddLight={handleAddLight}
              onFindOrAddLightRole={handleFindOrAddLightRole}
              onAddLightShaft={handleAddStandaloneLightShaft}
              onAddCamera={handleAddCamera}
              onSwitchToCamera={handleSelectActiveCamera}
              onResetStudioCamera={handleResetStudioCamera}
              onGoStudioHome={handleGoStudioHome}
              onSetStudioHome={handleSetStudioHome}
              switchLiveOnAdd={switchLiveOnAdd}
              onToggleSwitchLiveOnAdd={handleToggleSwitchLiveOnAdd}
              onSelectAsset={(asset) => setModifyContext({ kind: 'asset', asset })}
              onAddAssetToScene={(asset, pos) => handleAddAssetToScene(asset, pos)}
              onStartDragAsset={(asset) => {
                draggingAssetRef.current = asset;
              }}
              onSelectMotionPreset={(preset) =>
                setModifyContext({ kind: 'motionPreset', preset })
              }
              onOpenActionDesigner={(opts) =>
                setModifyContext({
                  kind: 'actionDesigner',
                  actionId: opts?.actionId,
                  characterId: opts?.characterId ?? activeCharacter?.id,
                  targetPropId: opts?.targetPropId ?? null,
                  returnToPinPath: opts?.returnToPinPath,
                })
              }
              onOpenGestureDesigner={(opts) =>
                setModifyContext({
                  kind: 'gestureDesigner',
                  gestureId: opts?.gestureId,
                  characterId: opts?.characterId ?? activeCharacter?.id,
                })
              }
              onOpenHeadPuppeteer={(charId) =>
                setModifyContext({
                  kind: 'headPuppeteer',
                  characterId: charId ?? activeCharacter?.id,
                })
              }
              headPuppet={headPuppet}
              onOpenLiveDirector={handleOpenLiveDirector}
              liveDirector={liveDirector}
              onOpenWalkDesignerFromPinPath={(charId) => {
                setSelectedIds([charId]);
                const walkPreset =
                  STORY_MOTION_PRESETS.find((p) => p.id === 'mot_walk') ??
                  STORY_MOTION_PRESETS[0];
                setModifyContext({
                  kind: 'motionPreset',
                  preset: walkPreset,
                  returnToPinPath: true,
                });
              }}
              onOpenActionDesignerFromPinPath={(charId, opts) => {
                setSelectedIds([charId]);
                setModifyContext({
                  kind: 'actionDesigner',
                  actionId: opts.actionId,
                  characterId: charId,
                  targetPropId: opts.targetPropId ?? null,
                  returnToPinPath: true,
                });
              }}
              onReorderMotionChain={handleReorderMotionChain}
              onRemoveMotionChainStep={handleRemoveMotionChainStep}
              onToggleMotionChainLoop={() => {
                if (!activeCharacter) return;
                handleUpdateSceneItem(activeCharacter.id, {
                  motionChainLoop: !activeCharacter.motionChainLoop,
                });
              }}
              isPlayingChain={isPlayingChain}
              onTogglePlayMotionChain={() => setIsPlayingChain((p) => !p)}
              onSelectExpression={(expressionId) => {
                if (activeCharacter) {
                  if (expressionId === 'neutral') {
                    handleResetFaceToNeutral(activeCharacter.id);
                  } else {
                    handleApplyCharacterExpression(activeCharacter.id, expressionId);
                  }
                } else {
                  setSelectedFaceRegion(null);
                  setIsExpressionPresetMode(true);
                }
              }}
              isExpressionPresetMode={isExpressionPresetMode}
              onTurnExpressionOff={() => {
                if (activeCharacter) {
                  handleResetFaceToNeutral(activeCharacter.id);
                } else {
                  setIsExpressionPresetMode(false);
                }
              }}
              selectedFaceRegion={selectedFaceRegion}
              onSelectFaceRegion={(region) => {
                setSelectedFaceRegion(region);
                setIsExpressionPresetMode(false);
                if (region !== 'tongue' && activeCharacter && modifyContext?.kind === 'viseme') {
                  setModifyContext({ kind: 'sceneItem', itemId: activeCharacter.id });
                }
              }}
              onOpenVoiceStudio={handleOpenVoiceStudio}
              onOpenRigFaceStudio={(section, charId) => {
                const targetItem = sceneState.items.find((i) => i.id === (charId ?? activeCharacter?.id));
                if (targetItem?.customAssetId) {
                  store.openMotionStudio(targetItem.customAssetId, section);
                } else if (targetItem?.actorTarget) {
                  store.openMotionStudioForTarget(targetItem.actorTarget, undefined, section);
                } else {
                  store.openMotionStudio(undefined, section);
                }
              }}
              onSelectViseme={(visemeId) => {
                if (activeCharacter) {
                  updateStoryScene((prev) => ({
                    ...prev,
                    items: prev.items.map((it) => {
                      if (it.id !== activeCharacter.id) return it;
                      const activeLayer = getActiveTargetLayer(it);
                      return commitLayerPatchToItem(it, activeLayer.id, (layer) => {
                        const nextLayer = { ...layer, visemeId };
                        if (prev.autoKey || isRecording) {
                          nextLayer.keyframes = upsertKeyframeIntoList(
                            layer.keyframes,
                            {
                              position: layer.isBase ? it.position : [0, 0, 0],
                              rotationDeg: layer.isBase ? it.rotationDeg : [0, 0, 0],
                              scale: layer.isBase ? it.scale : [1, 1, 1],
                              puppetPose: layer.puppetPose,
                              handPoses: layer.handPoses,
                              expressionId: layer.expressionId,
                              visemeId,
                            },
                            'face',
                            playheadRef.current,
                            0.02
                          );
                        }
                        return nextLayer;
                      });
                    }),
                  }));
                }
                setModifyContext({
                  kind: 'viseme',
                  visemeId,
                  expressionId: activeCharacter?.expressionId,
                  characterId: activeCharacter?.id,
                });
              }}
              onChangeDialogueText={(dialogueText) => {
                if (activeCharacter) {
                  handleUpdateSceneItem(activeCharacter.id, { dialogueText });
                }
              }}
              onChangeSpeechAudioClip={(speechAudioClipId) => {
                if (activeCharacter) {
                  handleUpdateSceneItem(activeCharacter.id, {
                    speechAudioClipId: speechAudioClipId || undefined,
                  });
                }
              }}
              onPreviewSpeech={() => {
                void handlePreviewSpeech();
              }}
              isSpeakingPreview={isSpeakingPreview}
              onSelectPuppetPart={(part) => handleSelectPuppetPart(part)}
              marionetteMode={marionetteMode}
              onToggleMarionetteMode={() => {
                setMarionetteMode((prev) => {
                  const next = !prev;
                  if (next && activeCharacter && activeCharacter.puppetMode !== 'IK') {
                    handleUpdateSceneItem(activeCharacter.id, { puppetMode: 'IK' });
                  }
                  return next;
                });
              }}
              onTogglePuppetMode={() => {
                if (!activeCharacter) return;
                handleUpdateSceneItem(activeCharacter.id, {
                  puppetMode: activeCharacter.puppetMode === 'IK' ? 'FK' : 'IK',
                });
              }}
              onTogglePuppetSymmetry={() => {
                if (!activeCharacter) return;
                handleUpdateSceneItem(activeCharacter.id, {
                  puppetSymmetry: !activeCharacter.puppetSymmetry,
                });
              }}
              onToggleKeepFeetPlanted={() => {
                if (!activeCharacter) return;
                handleUpdateSceneItem(activeCharacter.id, {
                  keepFeetPlanted: !(activeCharacter.keepFeetPlanted ?? true),
                });
              }}
              onToggleAutoBalance={() => {
                if (!activeCharacter) return;
                handleUpdateSceneItem(activeCharacter.id, {
                  autoBalance: !(activeCharacter.autoBalance ?? true),
                });
              }}
              onResetPuppetPose={() => {
                if (!activeCharacter) return;
                updateStoryScene((prev) => ({
                  ...prev,
                  items: prev.items.map((item) => {
                    if (item.id !== activeCharacter.id) return item;
                    const activeLayer = getActiveTargetLayer(item);
                    return commitLayerPatchToItem(item, activeLayer.id, (layer) => ({
                      ...layer,
                      puppetPose: undefined,
                      keyframes: layer.keyframes.map((k) =>
                        k.puppetPose ? { ...k, puppetPose: undefined } : k
                      ),
                    }));
                  }),
                }));
              }}
              onUpdatePuppetJoint={handleUpdatePuppetJoint}
              onCopyPuppetPoseSide={handleCopyPuppetPoseSide}
              onResetPuppetJoint={handleResetPuppetJoint}
              onUpdateHandPose={handleUpdateHandPose}
              onToggleLimbPin={handleToggleLimbPin}
              onApplyLookPreset={handleApplyLookPreset}
              onUpdateLook={handleUpdateLook}
              onUpdateLight={handleUpdateLight}
              onApplySunPreset={handleApplySunPreset}
              onApplyCameraFraming={handleApplyCameraFraming}
              onChangeActiveFov={handleChangeActiveFov}
              activeViewportFov={activeViewportFov}
              onAddBeatAtPlayhead={handleAddBeatAtPlayhead}
              onJumpToBeat={handleJumpToBeat}
              onSelectBeat={(beatId) => setModifyContext({ kind: 'beat', beatId })}
              onSelectAnimLayer={handleSelectAnimLayer}
              onAddAnimLayer={handleAddAnimLayer}
              onDuplicateAnimLayer={handleDuplicateAnimLayer}
              onMergeAnimLayerDown={handleMergeAnimLayerDown}
              onFlattenAllAnimLayers={handleFlattenAllAnimLayers}
              onDeleteAnimLayer={handleDeleteAnimLayer}
              onUpdateAnimLayer={handleUpdateAnimLayer}
              onReorderAnimLayers={handleReorderAnimLayers}
              savedSets={currentProject?.savedStorySets ?? []}
              onSaveStorySet={handleSaveStorySet}
              onLoadStorySet={handleLoadStorySet}
              onDeleteStorySet={handleDeleteStorySet}
              onResetAnimationKeepSet={handleResetAnimationKeepSet}
              animateSubTab={animateSubTab}
              onChangeAnimateSubTab={(sub) => {
                setAnimateSubTab(sub);
                if (sub === 'face') {
                  setActiveViewAngle('H');
                  viewportActionsRef.current?.snapViewAngle('H');
                }
              }}
              pinClickMode={pinClickMode}
              selectedPinTarget={selectedPinTarget}
              onSelectPinTarget={setSelectedPinTarget}
              onInitOrUpdatePinPlan={handleInitOrUpdatePinPlan}
              onDeletePinPlan={handleDeletePinPlan}
              onSetPinClickMode={setPinClickMode}
              onSnapRedToPropTop={handleSnapRedToPropTop}
              onMatchRedFrontToCamera={handleMatchRedFrontToCamera}
              onProcessPinPath={(charId) => handleProcessPinPath(charId, false)}
              onPreviewSeatContact={handlePreviewSeatContact}
              measureCharacterPinMetrics={(charId) =>
                viewportActionsRef.current?.measureCharacterPinMetrics(charId) ?? {
                  standingHipsY: 0.84,
                  standingButtLocal: [0, 0.77, -0.09],
                  sittingButtLocal: [0, 0.115, -0.025],
                  legLengthMeters: 0.78,
                  scaleY: 1,
                }
              }
              measureItemBounds={(itemId) =>
                viewportActionsRef.current?.measureItemBounds(itemId) ?? null
              }
              getSurfaceHeightBelow={(x, z, startY, excludeId) =>
                viewportActionsRef.current?.getSurfaceHeightBelow(x, z, startY, excludeId) ?? 0
              }
              openPosesInAssetsNonce={openPosesInAssetsNonce}
              savedPoseVersion={savedPoseVersion}
              onSaveCharacterPose={handleSaveCharacterPose}
              onApplySavedCharacterPose={handleApplySavedCharacterPose}
              onOverwriteSavedCharacterPose={handleOverwriteSavedCharacterPose}
              onDeleteSavedPoseByTarget={handleDeleteSavedPoseByTarget}
              storyboardDraft={storyboardDraft}
              selectedStoryboardShotId={selectedStoryboardShotId}
              onUpdateStoryboardDraft={(nextDraft) =>
                updateStoryScene(
                  (prev) => {
                    const prevFirstId = prev.storyboardDraft?.shots?.[0]?.id ?? null;
                    const nextFirst = nextDraft.shots[0] ?? null;
                    let updated: StorySceneState = { ...prev, storyboardDraft: nextDraft };
                    if (autoStageOnGenerate && nextFirst && nextFirst.id !== prevFirstId) {
                      updated = stageCharacterForFirstStoryboardShot(nextFirst, updated, {
                        measureItemBounds: (id) =>
                          viewportActionsRef.current?.measureItemBounds(id) ?? null,
                        sampleGroundY: (x, z, excludePropId) =>
                          viewportActionsRef.current?.getSurfaceHeightBelow(
                            x,
                            z,
                            20,
                            excludePropId
                          ) ?? 0,
                      });
                    }
                    return updated;
                  },
                  { label: 'Edit Storyboard', coalesceKey: 'story:storyboard', coalesceWindowMs: 500 }
                )
              }
              onSelectStoryboardShot={handleSelectStoryboardShot}
              onAndActionStoryboard={handleAndActionStoryboard}
              autoStageOnGenerate={autoStageOnGenerate}
              onToggleAutoStageOnGenerate={handleToggleAutoStageOnGenerate}
              onFocusCamLookTimeline={handleFocusCamLookTimeline}
              onOpenMotionChart={() => setShowMotionChartModal(true)}
              onOpenFullVisualBrowser={() => setShowFullMotionBrowser(true)}
              springBoneDrawMode={springBoneDrawMode}
              springBoneDrawSegments={springBoneDrawSegments}
              onChangeSpringBoneDrawSegments={setSpringBoneDrawSegments}
              onToggleSpringBoneDrawMode={() => setSpringBoneDrawMode((m) => !m)}
              onSelectSpringBoneChain={handleSelectSpringBoneChain}
              onToggleSpringBoneVisibility={handleToggleSpringBoneVisibility}
              onDeleteSpringBoneChain={handleDeleteSpringBoneChain}
              onCloseSpringBonesSection={handleExitSpringBoneEdit}
              isPickingMixSlotB={isPickingMixSlotB}
              onPickAnimForMixSlotB={handlePickAnimForMixSlotB}
              lookSubTab={lookSubTab}
              onChangeLookSubTab={(nextSub) => {
                setLookSubTab(nextSub);
                if (nextSub === 'lighting') {
                  setSceneryTool('move');
                  if (
                    modifyContext?.kind !== 'sunShadows' &&
                    modifyContext?.kind !== 'skyAtmosphere' &&
                    modifyContext?.kind !== 'postFx' &&
                    modifyContext?.kind !== 'cameraFraming'
                  ) {
                    setModifyContext({ kind: 'sunShadows' });
                  }
                } else if (nextSub === 'scenery' && sceneState.worldImported) {
                  if (
                    modifyContext?.kind !== 'worldScenery' &&
                    modifyContext?.kind !== 'panoramaVista'
                  ) {
                    setModifyContext({ kind: 'worldScenery', domain: 'mountains' });
                  }
                }
              }}
              onSelectSceneryDomain={handleSelectSceneryDomain}
              onToggleWorldSet={handleToggleWorldSet}
              deformableGround={deformableGround}
              onChangeDeformableGround={(patch) =>
                setDeformableGround((prev) => ({ ...prev, ...patch }))
              }
              onClearDeformableGround={() => setDeformableGroundClearNonce((n) => n + 1)}
              onOpenFullWorldBuilder={() => {
                setSceneryTool('move');
                setIsPlaying(false);
                setWorldCreatorMode('editActive');
              }}
              storyWorlds={storyWorldsMeta.worlds}
              activeStoryWorldId={storyWorldsMeta.activeWorldId}
              onSwitchStoryWorld={handleSwitchStoryWorld}
              onOpenWorldCreator={(mode) => {
                setSceneryTool('move');
                setIsPlaying(false);
                setWorldCreatorMode(mode);
              }}
              onDeleteStoryWorld={handleDeleteStoryWorld}
              onAddWorldCutAtPlayhead={(trans?: 'cut' | 'dissolve') => handleAddWorldCutAtPlayhead(undefined, trans)}
              onResetNigelHome={handleResetNigelHome}
              onOpenSunShadows={() => {
                setSceneryTool('move');
                setModifyContext({ kind: 'sunShadows' });
              }}
              onOpenSkyAtmosphere={() => {
                setSceneryTool('move');
                setModifyContext({ kind: 'skyAtmosphere' });
              }}
              onOpenPanoramaVista={() => {
                setSceneryTool('move');
                setModifyContext({ kind: 'panoramaVista' });
              }}
              onOpenPostFx={() => {
                setSceneryTool('move');
                setModifyContext({ kind: 'postFx' });
              }}
              onOpenCameraFraming={() => {
                setSceneryTool('move');
                setModifyContext({ kind: 'cameraFraming' });
              }}
              stageSenseTargets={stageSenseTargets}
            />
            </MaybeMobileDrawer>
          )}

          <div className="relative flex-1 min-w-0 min-h-0 flex">
          {worldCreatorMode && (
            <React.Suspense fallback={null}>
              <StoryWorldCreator
                worlds={storyWorldsMeta.worlds}
                activeWorldId={storyWorldsMeta.activeWorldId}
                initialMode={worldCreatorMode}
                levels={currentProject?.levels ?? []}
                projectWorldMap={currentProject?.worldMap ?? null}
                onCommitWorldDraft={handleCommitWorldDraft}
                onSelectExistingWorld={(worldId) => handleSwitchStoryWorld(worldId)}
                onDeleteWorld={handleDeleteStoryWorld}
                onClose={() => setWorldCreatorMode(null)}
              />
            </React.Suspense>
          )}

          {/* Gruffalo-style Atmospheric Crossfade Dissolve Curtain */}
          {worldDissolveCurtain.active && (
            <div
              className={`pointer-events-none absolute inset-0 z-20 transition-opacity duration-300 flex items-center justify-center ${
                worldDissolveCurtain.fadingOut ? 'opacity-0' : 'opacity-100'
              } bg-gradient-to-b from-[#18231C]/92 via-[#111613]/88 to-[#0B0F0D]/92 backdrop-blur-[2px]`}
            >
              <div className="flex flex-col items-center gap-1.5 transform transition-transform duration-300">
                <span className="w-2.5 h-2.5 rounded-full bg-[#DEC37E] shadow-[0_0_12px_#DEC37E]" />
                <span className="text-xs font-display font-black tracking-widest uppercase text-[#FAF6E9] drop-shadow-md">
                  {worldDissolveCurtain.worldName ?? 'Scene Transition'}
                </span>
              </div>
            </div>
          )}

          <StoryViewport3D
            isPhoneViewport={isPhone}
            mobileForcePortraitFrame={isPhone && mobileFrameMode === '9:16'}
            project={currentProject}
            postProcessing={currentProject?.postProcessing}
            currentLevel={currentLevel}
            customAssets={customAssets}
            sceneState={sceneState}
            syncNonce={store.storySyncNonce}
            selectedIds={selectedIds}
            transformTool={transformTool}
            panMode={panMode}
            viewLocked={viewLocked}
            isPlaying={isPlaying || isPlayingChain}
            isPreviewMode={isPreviewMode}
            isAnimateMode={leftTab === 'animate'}
            playhead={playhead}
            speakingTargetId={speakingTargetId}
            speakingMouth={speakingMouth}
            speakingMeta={speakingMeta}
            previewVisemeTarget={
              !isPlaying &&
              !isPlayingChain &&
              !isRecording &&
              modifyContext?.kind === 'viseme' &&
              !modifyContext.chipId
                ? {
                    characterId: modifyContext.characterId ?? activeCharacter?.id,
                    visemeId: modifyContext.visemeId,
                  }
                : null
            }
            draggingAssetRef={draggingAssetRef}
            viewportActionsRef={viewportActionsRef}
            initialCameraPose={store.pendingStoryCameraPose}
            onConsumeInitialCameraPose={store.consumePendingStoryCameraPose}
            onCameraPoseChange={store.setLastStoryCameraPose}
            onSelectIds={handleViewportSelectIds}
            selectedWorldScatterId={
              modifyContext?.kind === 'worldScatter' ? modifyContext.scatterId : null
            }
            onSelectWorldScatter={(scatterId) => {
              if (scatterId) {
                setSelectedIds([]);
                setModifyContext({ kind: 'worldScatter', scatterId });
                if (isPhone) setMobileRightOpen(true);
              } else {
                setModifyContext((prev) => (prev?.kind === 'worldScatter' ? null : prev));
              }
            }}
            onPromoteWorldWaterEcoProp={(prop) => {
              const newId = store.promoteWaterEcoScatterProp(prop);
              setSelectedIds([]);
              setModifyContext({ kind: 'worldScatter', scatterId: newId });
              if (isPhone) setMobileRightOpen(true);
            }}
            onUpdateSceneItem={handleUpdateSceneItem}
            onUpdateLight={handleUpdateLight}
            onUpdateLightShaft={handleUpdateLightShaft}
            onUpdateCamera={handleUpdateCamera}
            onUpdateStudioCamera={handleUpdateStudioCamera}
            onCameraPoseDirtyChange={setCameraPoseDirty}
            onUserOrbitStart={() => setActiveViewAngle(null)}
            onStatsChange={setViewportStats}
            viewportStats={viewportStats}
            selectedCharacterName={selectedCharacterName}
            selectedPuppetPart={selectedPuppetPart}
            onSelectPuppetPart={handleSelectPuppetPart}
            onUpdatePuppetJoint={handleUpdatePuppetJoint}
            onBatchUpdatePuppetJoints={handleBatchUpdatePuppetJoints}
            onUpdateHandPose={handleUpdateHandPose}
            onToggleLimbPin={handleToggleLimbPin}
            onSetLimbPinsBatch={handleSetLimbPinsBatch}
            onSwapPlantedFoot={handleSwapPlantedFoot}
            onKeyLimbPins={handleKeyLimbPins}
            onUnpinAllLimbs={handleUnpinAllLimbs}
            onCaptureRagdollPose={handleCaptureRagdollPose}
            marionetteMode={marionetteMode}
            smartSnapPinAdjustActive={smartSnapPinAdjustActive}
            smartSnapPinMirrorPaired={smartSnapPinMirrorPaired}
            smartSnapPinPalmPreview={smartSnapPinPalmPreview}
            smartSnapPinZone={smartSnapPinZone}
            smartSnapPinSurfaceConform={smartSnapPinSurfaceConform}
            orthoLockMode={orthoLockMode}
            onChangeOrthoLockMode={handleChangeOrthoLockMode}
            viewportNavSpeed={viewportNavSpeed}
            orbitCharacterPivot={orbitCharacterPivot}
            onSelectSmartSnapAnchor={handleSelectSmartSnapAnchor}
            onUpdateSmartSnapAnchorOffset={handleUpdateSmartSnapAnchorOffset}
            onToggleMarionetteMode={() => {
              setMarionetteMode((prev) => {
                const next = !prev;
                if (next && activeCharacter && activeCharacter.puppetMode !== 'IK') {
                  handleUpdateSceneItem(activeCharacter.id, { puppetMode: 'IK' });
                }
                return next;
              });
            }}
            marionetteFullBodyReach={marionetteFullBodyReach}
            onToggleMarionetteFullBodyReach={() => setMarionetteFullBodyReach((v) => !v)}
            marionetteOnionMode={marionetteOnionMode}
            onCycleMarionetteOnionMode={() =>
              setMarionetteOnionMode((prev) =>
                prev === 'drag' ? 'always' : prev === 'always' ? 'off' : 'drag'
              )
            }
            marionetteShowTrail={marionetteShowTrail}
            onToggleMarionetteShowTrail={() => setMarionetteShowTrail((v) => !v)}
            onMirrorFullPuppetPose={handleMirrorFullPuppetPose}
            onCopyPuppetPoseSide={handleCopyPuppetPoseSide}
            onSmoothPuppetKeyframes={handleSmoothPuppetKeyframes}
            activeCharacterSavedPoseCount={getCharacterSavedPoses(activeCharacter).length}
            onSaveCharacterPose={handleSaveCharacterPose}
            onResetCharacterPose={handleResetCharacterPose}
            onOpenPosesInAssets={() => {
              setLeftTabAndOpen('assets');
              setOpenPosesInAssetsNonce((n) => n + 1);
            }}
            onDropAssetAt={(asset, pos) => handleAddAssetToScene(asset, pos)}
            onCollisionTriggered={handleCollisionTriggered}
            activePinCharId={activeCharacter?.id ?? null}
            pinClickMode={pinClickMode}
            selectedPinTarget={selectedPinTarget}
            onSelectPinTarget={setSelectedPinTarget}
            onUpdatePinPathPlan={handleInitOrUpdatePinPlan}
            onFinishPinClickMode={() => setPinClickMode('none')}
            headPuppet={headPuppet}
            headPuppetCharId={activeCharacter?.id ?? null}
            liveDirector={liveDirector}
            liveDirectorCharId={
              activeCharacter?.id ??
              (modifyContext?.kind === 'liveDirector'
                ? modifyContext.characterId ?? null
                : null)
            }
            liveDirectorCountdown={liveDirectorCountdown}
            deformableGround={deformableGround}
            deformableGroundClearNonce={deformableGroundClearNonce}
            unifiedWeather={unifiedWeather}
            liveDirectorActionRequest={liveDirectorActionReq}
            onLiveDirectorStop={handleStopLiveDirector}
            onLiveDirectorHudUpdate={setLiveDirectorHud}
            onCommitLiveDirectorTake={handleCommitLiveDirectorTake}
            previewStoryboardShot={
              viewportPreviewSource === 'shot' ? activeStoryboardShot : null
            }
            isPreviewingStoryboardShot={
              viewportPreviewSource === 'shot' && isPreviewingStoryboardShot
            }
            previewShotProgress={previewShotProgress}
            previewCompiledScene={compiledShotPreview?.previewScene ?? null}
            previewShotStartNorm={compiledShotPreview?.shotStartNorm ?? 0}
            previewShotEndNorm={compiledShotPreview?.shotEndNorm ?? 1}
            springBoneDrawMode={springBoneDrawMode}
            springBoneDrawSegments={springBoneDrawSegments}
            selectedSpringChainId={
              modifyContext?.kind === 'springBoneChain' ? modifyContext.chainId : null
            }
            selectedSpringJointIndex={selectedSpringJointIndex}
            springResetNonce={springResetNonce}
            onCreateSpringBoneChain={handleCreateSpringBoneChain}
            onSelectSpringBoneChain={handleSelectSpringBoneChain}
            onSelectSpringBoneJoint={setSelectedSpringJointIndex}
            onUpdateSpringBoneJoint={handleUpdateSpringBoneJoint}
            onCancelSpringBoneDrawMode={() => setSpringBoneDrawMode(false)}
            shaftDrawState={shaftDrawState}
            shaftHandleMode={shaftHandleMode}
            onChangeShaftHandleMode={setShaftHandleMode}
            onChangeTransformTool={setTransformTool}
            onToggleSoloLight={(lightId) => {
              const turningOn = sceneState.look.soloLightId !== lightId;
              const target = sceneState.lights.find((l) => l.id === lightId);
              if (turningOn && target && !target.visible) {
                handleUpdateLight(lightId, { visible: true });
              }
              handleUpdateLook({ soloLightId: turningOn ? lightId : null });
            }}
            onToggleLightIcons={handleToggleLightIcons}
            storyAnimPreview={storyAnimPreview}
            storyMixPreview={storyMixPreview}
            onPickShaftDrawPoint={handlePickShaftDrawPoint}
            onCancelShaftDraw={() => setShaftDrawState(null)}
            onHeadPuppetViewportClick={(action) => {
              if (action === 'start') {
                setHeadPuppet((prev) => ({ ...prev, mode: 'record' }));
                setIsPlaying(true);
              } else {
                setHeadPuppet((prev) => ({ ...prev, mode: 'off' }));
                setIsPlaying(false);
              }
            }}
            onCommitHeadPuppetFrames={(charId, frames) => {
              if (frames.length === 0) return;
              const HEAD_LAYER_ID = 'layer_head_puppet';
              updateStoryScene(
                (prev) => ({
                  ...prev,
                  items: prev.items.map((it) => {
                    if (it.id !== charId) return it;
                    const layers = getNormalizedItemLayers(it);
                    const hasHeadLayer = layers.some((l) => l.id === HEAD_LAYER_ID);
                    const nextKfs = frames.map((f) => ({
                      id: `kf_${uid()}`,
                      time: clampNum(f.time, 0, 1),
                      kind: 'face' as const,
                      position: [0, 0, 0] as [number, number, number],
                      rotationDeg: [0, 0, 0] as [number, number, number],
                      scale: [1, 1, 1] as [number, number, number],
                      faceHeadPose: f.faceHeadPose,
                    }));
                    const updatedLayers = hasHeadLayer
                      ? layers
                      : [
                          ...layers,
                          {
                            id: HEAD_LAYER_ID,
                            name: 'Head Puppet',
                            isBase: false,
                            visible: true,
                            solo: false,
                            weight: 1,
                            blendMode: 'override' as const,
                            mask: 'headFace' as const,
                            fadeIn: 0.1,
                            fadeOut: 0.1,
                            keyframes: [],
                          },
                        ];
                    const baseSerialized = {
                      ...updatedLayers[0],
                      keyframes: [],
                      puppetPose: undefined,
                      handPoses: undefined,
                      expressionId: undefined,
                      visemeId: undefined,
                      faceParams: undefined,
                      faceHeadPose: undefined,
                    };
                    const upperSerialized = updatedLayers.slice(1).map((l) =>
                      l.id === HEAD_LAYER_ID
                        ? { ...l, visible: true, mask: 'headFace' as const, keyframes: nextKfs }
                        : l
                    );
                    return {
                      ...it,
                      animationLayers: [baseSerialized, ...upperSerialized],
                    };
                  }),
                }),
                { label: 'Record Head Puppet Layer' }
              );
            }}
            liveFaceCamOpen={liveFaceCamOpen}
            liveFaceCharId={activeCharacter?.id ?? null}
            liveFaceCharName={activeCharacter?.name ?? 'Character'}
            liveFacePlayheadRef={playheadRef}
            liveFaceCaptureRef={liveFaceCaptureRef}
            previewTeethOpenCharId={previewTeethOpenCharId}
            jawCalibrationPreview={jawCalibrationPreview}
            liveFaceTuning={liveFaceTuning}
            liveFaceCalibration={liveFaceCalibration}
            liveFaceRecenterNonce={liveFaceRecenterNonce}
            onZeroLiveFaceNeutral={(baselines) => {
              setLiveFaceCalibration((prev) => ({
                baselines: { ...(prev?.baselines ?? {}), ...baselines },
                peaks: { ...(prev?.peaks ?? {}) },
                completedSteps: Array.from(new Set([...(prev?.completedSteps ?? []), 'neutral'])),
                updatedAt: new Date().toISOString(),
              }));
            }}
            onToggleLiveFaceLowLight={() =>
              setLiveFaceTuning((prev) => ({
                ...prev,
                lowLightBoost: !prev.lowLightBoost,
              }))
            }
            onSetLiveFaceIsPlaying={setIsPlaying}
            onCloseLiveFaceCam={() => setLiveFaceCamOpen(false)}
            onCommitLiveFaceFrames={(
              charId: string,
              frames: RecordedLiveFaceFrame[],
              voiceRecording?: RecordedLiveFaceVoice
            ) => {
              if (frames.length === 0 && !voiceRecording) return;
              const LIVE_FACE_LAYER_ID = 'layer_live_face_cam';
              const LIVE_FACE_VOICE_ITEM_ID = `live_face_voice_${charId}`;
              updateStoryScene(
                (prev) => {
                  const updatedItems =
                    frames.length > 0
                      ? prev.items.map((it) => {
                          if (it.id !== charId) return it;
                          const layers = getNormalizedItemLayers(it);
                          const hasLayer = layers.some((l) => l.id === LIVE_FACE_LAYER_ID);
                          const nextKfs = frames.map((f) => ({
                            id: `kf_${uid()}`,
                            time: clampNum(f.time, 0, 1),
                            kind: 'face' as const,
                            position: [0, 0, 0] as [number, number, number],
                            rotationDeg: [0, 0, 0] as [number, number, number],
                            scale: [1, 1, 1] as [number, number, number],
                            faceParams: f.faceParams,
                            mouthShape: f.mouthShape,
                            faceHeadPose: f.faceHeadPose,
                          }));
                          const updatedLayers = hasLayer
                            ? layers
                            : [
                                ...layers,
                                {
                                  id: LIVE_FACE_LAYER_ID,
                                  name: 'Live Face Cam',
                                  isBase: false,
                                  visible: true,
                                  solo: false,
                                  weight: 1,
                                  blendMode: 'override' as const,
                                  mask: 'headFace' as const,
                                  fadeIn: 0.08,
                                  fadeOut: 0.08,
                                  keyframes: [],
                                },
                              ];
                          const baseSerialized = {
                            ...updatedLayers[0],
                            keyframes: [],
                            puppetPose: undefined,
                            handPoses: undefined,
                            expressionId: undefined,
                            visemeId: undefined,
                            faceParams: undefined,
                            faceHeadPose: undefined,
                          };
                          const upperSerialized = updatedLayers.slice(1).map((l) =>
                            l.id === LIVE_FACE_LAYER_ID
                              ? { ...l, visible: true, mask: 'headFace' as const, keyframes: nextKfs }
                              : l
                          );
                          return {
                            ...it,
                            animationLayers: [baseSerialized, ...upperSerialized],
                          };
                        })
                      : prev.items;

                  if (!voiceRecording) {
                    return { ...prev, items: updatedItems };
                  }

                  const voiceItem: StorySceneItem = {
                    id: LIVE_FACE_VOICE_ITEM_ID,
                    kind: 'audio',
                    name: voiceRecording.name,
                    subtitle: 'Live Face Cam Voice',
                    audioClipId: voiceRecording.audioClipId,
                    position: [0, 0, 0],
                    rotationDeg: [0, 0, 0],
                    scale: [1, 1, 1],
                    visible: true,
                    locked: false,
                    animSlot: 'idle',
                    animSpeed: 1,
                    clipStart: clampNum(voiceRecording.startTimeNorm, 0, 0.96),
                    clipDuration: clampNum(
                      voiceRecording.durationSec / Math.max(1, prev.duration),
                      0.04,
                      1
                    ),
                    clipTrimStart: 0,
                    loop: false,
                    volume: 1,
                    keyframes: [],
                  };

                  const hasExistingVoice = updatedItems.some(
                    (it) => it.id === LIVE_FACE_VOICE_ITEM_ID
                  );
                  return {
                    ...prev,
                    items: hasExistingVoice
                      ? updatedItems.map((it) =>
                          it.id === LIVE_FACE_VOICE_ITEM_ID ? voiceItem : it
                        )
                      : [...updatedItems, voiceItem],
                  };
                },
                {
                  label: voiceRecording
                    ? 'Record Live Face Cam + Voice'
                    : 'Record Live Face Cam Layer',
                }
              );

              // Cue playhead back to the start of the recorded take so pressing Play previews it immediately
              const cueTime = voiceRecording
                ? clampNum(voiceRecording.startTimeNorm, 0, 0.98)
                : frames.length > 0
                ? clampNum(frames[0].time, 0, 0.98)
                : playheadRef.current;
              playheadRef.current = cueTime;
              triggeredAudioThisLoopRef.current.clear();
              setPlayhead(cueTime);
              const targetCharName =
                sceneState.items.find((it) => it.id === charId)?.name ??
                activeCharacter?.name ??
                'Character';
              setLastLiveFaceTake({
                charId,
                charName: targetCharName,
                startTimeNorm: cueTime,
                frameCount: frames.length,
                hasVoice: Boolean(voiceRecording),
              });
            }}
            liveFaceReviewTake={lastLiveFaceTake}
            onPlayLiveFaceReviewTake={() => {
              if (!lastLiveFaceTake) return;
              if (isPlaying) {
                setIsPlaying(false);
                playheadRef.current = lastLiveFaceTake.startTimeNorm;
                triggeredAudioThisLoopRef.current.clear();
                setPlayhead(lastLiveFaceTake.startTimeNorm);
                return;
              }
              playheadRef.current = lastLiveFaceTake.startTimeNorm;
              triggeredAudioThisLoopRef.current.clear();
              setPlayhead(lastLiveFaceTake.startTimeNorm);
              setIsPlaying(true);
            }}
            onRetakeLiveFaceTake={() => {
              if (!lastLiveFaceTake) return;
              setIsPlaying(false);
              playheadRef.current = lastLiveFaceTake.startTimeNorm;
              triggeredAudioThisLoopRef.current.clear();
              setPlayhead(lastLiveFaceTake.startTimeNorm);
              setSelectedIds([lastLiveFaceTake.charId]);
              setModifyContext({ kind: 'sceneItem', itemId: lastLiveFaceTake.charId });
              setLastLiveFaceTake(null);
              setLiveFaceCamOpen(true);
            }}
            onDismissLiveFaceReviewTake={() => setLastLiveFaceTake(null)}
            selectedStageSenseTargetId={
              modifyContext?.kind === 'stageSenseTarget' ? modifyContext.targetId : null
            }
            onSelectStageSenseTarget={(targetId) => {
              if (!targetId) {
                setModifyContext((prev) => (prev?.kind === 'stageSenseTarget' ? null : prev));
                return;
              }
              setModifyContext({ kind: 'stageSenseTarget', targetId });
            }}
            onStageSenseTargetsChange={setStageSenseTargets}
            designerPreview={!isPreviewMode && designerStageActive ? designerPreview : null}
            onChangeDesignerSlowMo={setDesignerSlowMo}
            onToggleDesignerSoloStage={() => setDesignerSoloStage((v) => !v)}
            onExitDesignerPreview={() => setDesignerStageActive(false)}
            sceneryBrushActive={sceneryBrushActive}
            sceneryDomain={activeSceneryDomain}
            sceneryTool={sceneryTool}
            sceneryBrush={sceneryBrush}
            sceneryBrushRadius={sceneryBrushRadius}
            sceneryEraseActive={sceneryEraseActive}
            onSceneryTerrainStroke={handleSceneryTerrainStroke}
            onSceneryStrokeBatchCommit={handleSceneryStrokeBatchCommit}
            onSceneryCaveStrokeCommit={handleSceneryCaveStrokeCommit}
            onSceneryPlaceBuildingAt={handleSceneryPlaceBuildingAt}
            onSceneryEraseBuildingAt={handleSceneryEraseBuildingAt}
            onSceneryStrokeEnd={handleSceneryStrokeEnd}
            onCommitMossLichenStroke={(stroke) => store.addMossLichenStroke(stroke)}
            onEraseMossLichenAt={(pt, rad, rec) => store.eraseMossLichenAt(pt, rad, rec)}
            onSceneryDragPreviewChange={setSceneryDragPreview}
            onSceneryEraseTargetCountChange={setSceneryEraseTargetCount}
            sssPaintSession={sssPaintSession}
            surfaceMicroPaintSession={surfaceMicroPaintSession}
          />
          {surfaceMicroPaintSession && !isPreviewMode && (() => {
            const targetItem = sceneState.items.find((x) => x.id === surfaceMicroPaintSession.itemId);
            const hasMask = Object.keys(targetItem?.surfaceMicroPaint?.masks ?? {}).length > 0;
            const mode = surfaceMicroPaintSession.mode;
            const isErasing = mode === 'erase';
            const isSoftening = mode === 'soften';
            const isFurOnly = mode === 'fur';
            const SMP_MIN_R = 0.004;
            const SMP_MAX_R = 0.28;
            const smpSliderT = Math.pow(
              Math.max(
                0,
                Math.min(1, (surfaceMicroPaintSession.radius - SMP_MIN_R) / (SMP_MAX_R - SMP_MIN_R))
              ),
              1 / 2.2
            );
            const smpSizeLabel =
              surfaceMicroPaintSession.radius < 0.01
                ? `${Math.round(surfaceMicroPaintSession.radius * 1000)} mm`
                : surfaceMicroPaintSession.radius < 0.03
                ? `${(surfaceMicroPaintSession.radius * 100).toFixed(1)} cm`
                : `${Math.round(surfaceMicroPaintSession.radius * 100)} cm`;
            return (
              <div className="pointer-events-none absolute inset-x-0 bottom-3 z-30 flex justify-center px-3">
                <div
                  className={`pointer-events-auto flex flex-wrap items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-xl border shadow-lg transition-colors ${
                    isErasing
                      ? 'bg-[#2B1719] border-[#F2545B]/60 text-[#FFE8EA]'
                      : isSoftening
                      ? 'bg-[#12222C] border-[#38BDF8]/60 text-[#E6F6FF]'
                      : 'bg-[#E7ECE5] dark:bg-[#161A17] border-[#BAC4BB] dark:border-[#2C352F] text-slate-900 dark:text-[#F0F2EF]'
                  }`}
                >
                  <span className="flex items-center gap-1.5 text-[10.5px] font-bold tracking-wide whitespace-nowrap pr-1">
                    <Sparkles
                      size={12}
                      className={
                        isErasing
                          ? 'text-[#FF8C92]'
                          : isSoftening
                          ? 'text-[#7DD3FC]'
                          : isFurOnly
                          ? 'text-[#F3C454]'
                          : 'text-[#2BB673]'
                      }
                    />
                    <span
                      className={
                        isErasing
                          ? 'text-[#FF8C92]'
                          : isSoftening
                          ? 'text-[#7DD3FC]'
                          : isFurOnly
                          ? 'text-[#C99B2E] dark:text-[#F3C454]'
                          : 'text-[#1F8A56] dark:text-[#52D995]'
                      }
                    >
                      {isErasing
                        ? 'Erasing Surface'
                        : isSoftening
                        ? 'Softening Edge'
                        : mode === 'matte'
                        ? 'Painting Matte'
                        : mode === 'fur'
                        ? 'Painting Micro-Fur'
                        : 'Matte + Micro-Fur'}
                    </span>
                  </span>

                  <span className="h-4 w-px bg-black/15 dark:bg-white/15 shrink-0" aria-hidden="true" />

                  <button
                    type="button"
                    onClick={() =>
                      setSurfaceMicroPaintSession({ ...surfaceMicroPaintSession, mode: 'matteFur' })
                    }
                    title="Knock down shine AND paint soft UV micro-fur detail at once"
                    className={`px-2 py-1 rounded-lg border text-[10px] font-bold flex items-center gap-1 whitespace-nowrap transition-colors ${
                      mode === 'matteFur'
                        ? 'bg-[#2BB673] text-[#0D1A13] border-[#52D995]'
                        : 'bg-[#D3DDD1] dark:bg-[#1E2420] border-[#BAC4BB] dark:border-[#2C352F] text-slate-700 dark:text-[#C5D1C8]'
                    }`}
                  >
                    <Paintbrush size={11} />
                    <span>Matte + Fur</span>
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      setSurfaceMicroPaintSession({ ...surfaceMicroPaintSession, mode: 'matte' })
                    }
                    title="Only knock down specular shine (keep smooth matte)"
                    className={`px-2 py-1 rounded-lg border text-[10px] font-bold whitespace-nowrap transition-colors ${
                      mode === 'matte'
                        ? 'bg-[#2BB673] text-[#0D1A13] border-[#52D995]'
                        : 'bg-[#D3DDD1] dark:bg-[#1E2420] border-[#BAC4BB] dark:border-[#2C352F] text-slate-700 dark:text-[#C5D1C8]'
                    }`}
                  >
                    Matte
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      setSurfaceMicroPaintSession({ ...surfaceMicroPaintSession, mode: 'fur' })
                    }
                    title="Only paint UV micro-fur normal grain above existing normals"
                    className={`px-2 py-1 rounded-lg border text-[10px] font-bold whitespace-nowrap transition-colors ${
                      mode === 'fur'
                        ? 'bg-[#F3C454] text-[#171C18] border-[#C99B2E]'
                        : 'bg-[#D3DDD1] dark:bg-[#1E2420] border-[#BAC4BB] dark:border-[#2C352F] text-slate-700 dark:text-[#C5D1C8]'
                    }`}
                  >
                    Fur Only
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      setSurfaceMicroPaintSession({ ...surfaceMicroPaintSession, mode: 'soften' })
                    }
                    title="Feather transitions smoothly between painted & unpainted skin"
                    className={`px-2 py-1 rounded-lg border text-[10px] font-bold flex items-center gap-1 whitespace-nowrap transition-colors ${
                      isSoftening
                        ? 'bg-[#0284C7] text-white border-[#38BDF8]'
                        : 'bg-[#D3DDD1] dark:bg-[#1E2420] border-[#BAC4BB] dark:border-[#2C352F] text-slate-700 dark:text-[#C5D1C8]'
                    }`}
                  >
                    <Droplets size={11} />
                    <span>Soften</span>
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      setSurfaceMicroPaintSession({ ...surfaceMicroPaintSession, mode: 'erase' })
                    }
                    title="Restore original shine & normals (or hold Alt while brushing)"
                    className={`px-2 py-1 rounded-lg border text-[10px] font-bold flex items-center gap-1 whitespace-nowrap transition-colors ${
                      isErasing
                        ? 'bg-[#F2545B] text-white border-[#FF858B]'
                        : 'bg-[#D3DDD1] dark:bg-[#1E2420] border-[#BAC4BB] dark:border-[#2C352F] text-slate-700 dark:text-[#C5D1C8]'
                    }`}
                  >
                    <Eraser size={11} />
                    <span>Erase</span>
                  </button>

                  <label className="flex items-center gap-1.5 px-1 text-[10px] font-semibold text-slate-600 dark:text-[#A4B3A8]">
                    <span>Size</span>
                    <input
                      type="range"
                      min={0}
                      max={1}
                      step={0.01}
                      value={smpSliderT}
                      onChange={(e) => {
                        const t = Number(e.target.value);
                        const nextRadius = Number(
                          (SMP_MIN_R + (SMP_MAX_R - SMP_MIN_R) * Math.pow(t, 2.2)).toFixed(4)
                        );
                        setSurfaceMicroPaintSession({
                          ...surfaceMicroPaintSession,
                          radius: nextRadius,
                        });
                      }}
                      className={`w-20 ${
                        isErasing
                          ? 'accent-[#F2545B]'
                          : isSoftening
                          ? 'accent-[#38BDF8]'
                          : isFurOnly
                          ? 'accent-[#F3C454]'
                          : 'accent-[#2BB673]'
                      }`}
                    />
                    <span className="font-mono min-w-[3.1rem] text-right">{smpSizeLabel}</span>
                  </label>

                  <button
                    type="button"
                    onClick={() =>
                      setSurfaceMicroPaintSession({
                        ...surfaceMicroPaintSession,
                        symmetry: !surfaceMicroPaintSession.symmetry,
                      })
                    }
                    title="Mirror strokes left-to-right across the character's face & body"
                    className={`px-2 py-1 rounded-lg border text-[10px] font-bold flex items-center gap-1 whitespace-nowrap transition-colors ${
                      surfaceMicroPaintSession.symmetry
                        ? 'bg-[#F3C454] text-[#171C18] border-[#C99B2E]'
                        : 'bg-[#D3DDD1] dark:bg-[#1E2420] border-[#BAC4BB] dark:border-[#2C352F] text-slate-700 dark:text-[#C5D1C8]'
                    }`}
                  >
                    <FlipHorizontal2 size={11} />
                    <span>L/R</span>
                  </button>

                  {hasMask && targetItem && (
                    <button
                      type="button"
                      onClick={() =>
                        handleUpdateSceneItem(targetItem.id, {
                          surfaceMicroPaint: {
                            enabled: targetItem.surfaceMicroPaint?.enabled ?? true,
                            preset: targetItem.surfaceMicroPaint?.preset ?? 'muzzleFuzz',
                            tileScale: targetItem.surfaceMicroPaint?.tileScale ?? 34,
                            microDepth: targetItem.surfaceMicroPaint?.microDepth ?? 0.85,
                            matteTarget: targetItem.surfaceMicroPaint?.matteTarget ?? 0.94,
                            masks: {},
                          },
                        })
                      }
                      title="Clear painted matte & micro-fur on this character"
                      className="px-1.5 py-1 rounded-lg border border-[#BAC4BB] dark:border-[#2C352F] bg-[#D3DDD1] dark:bg-[#1E2420] text-slate-700 dark:text-[#C5D1C8] text-[10px] font-bold flex items-center gap-0.5 whitespace-nowrap"
                    >
                      <X size={11} />
                      <span>Clear</span>
                    </button>
                  )}

                  <span className="h-4 w-px bg-black/15 dark:bg-white/15 shrink-0" aria-hidden="true" />

                  <button
                    type="button"
                    disabled={!store.canUndo}
                    onClick={handleStoryUndo}
                    title="Undo last stroke"
                    className="px-2 py-1 rounded-lg border text-[10px] font-bold disabled:opacity-40 flex items-center gap-1 bg-[#D3DDD1] dark:bg-[#1E2420] border-[#BAC4BB] dark:border-[#2C352F] text-slate-700 dark:text-[#C5D1C8]"
                  >
                    <RotateCcw size={11} />
                    <span>Undo</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setSurfaceMicroPaintSession(null)}
                    title="Finish painting Matte & Micro-Fur (Esc)"
                    className="px-2.5 py-1 rounded-lg bg-[#5A8770] text-[#F4F7F4] border border-[#3F6351] hover:bg-[#4F7963] text-[10px] font-bold whitespace-nowrap"
                  >
                    Done (Esc)
                  </button>
                </div>
              </div>
            );
          })()}
          {sssPaintSession && !isPreviewMode && (() => {
            const targetItem = sceneState.items.find((x) => x.id === sssPaintSession.itemId);
            const hasMask = Object.keys(targetItem?.sssPaint?.masks ?? {}).length > 0;
            const mode = sssPaintSession.mode;
            const isErasing = mode === 'erase';
            const isSoftening = mode === 'soften';
            const SSS_MIN_R = 0.003;
            const SSS_MAX_R = 0.35;
            const sssSliderT = Math.pow(
              Math.max(0, Math.min(1, (sssPaintSession.radius - SSS_MIN_R) / (SSS_MAX_R - SSS_MIN_R))),
              1 / 2.2
            );
            const sssSizeLabel =
              sssPaintSession.radius < 0.01
                ? `${Math.round(sssPaintSession.radius * 1000)} mm`
                : sssPaintSession.radius < 0.03
                ? `${(sssPaintSession.radius * 100).toFixed(1)} cm`
                : `${Math.round(sssPaintSession.radius * 100)} cm`;
            return (
              <div className="pointer-events-none absolute inset-x-0 bottom-3 z-30 flex justify-center px-3">
                <div
                  className={`pointer-events-auto flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border shadow-lg transition-colors ${
                    isErasing
                      ? 'bg-[#2B1719] border-[#F2545B]/60 text-[#FFE8EA]'
                      : isSoftening
                      ? 'bg-[#12222C] border-[#38BDF8]/60 text-[#E6F6FF]'
                      : 'bg-[#E7ECE5] dark:bg-[#161A17] border-[#BAC4BB] dark:border-[#2C352F] text-slate-900 dark:text-[#F0F2EF]'
                  }`}
                >
                  <span className="flex items-center gap-1.5 text-[10.5px] font-bold tracking-wide whitespace-nowrap pr-1">
                    <Sun
                      size={12}
                      className={
                        isErasing ? 'text-[#FF8C92]' : isSoftening ? 'text-[#7DD3FC]' : 'text-[#F97316]'
                      }
                    />
                    <span
                      className={
                        isErasing
                          ? 'text-[#FF8C92]'
                          : isSoftening
                          ? 'text-[#7DD3FC]'
                          : 'text-[#EA580C] dark:text-[#FB923C]'
                      }
                    >
                      {isErasing ? 'Erasing SSS' : isSoftening ? 'Softening SSS' : 'Painting SSS'}
                    </span>
                  </span>

                  <span className="h-4 w-px bg-black/15 dark:bg-white/15 shrink-0" aria-hidden="true" />

                  <button
                    type="button"
                    onClick={() => setSssPaintSession({ ...sssPaintSession, mode: 'paint' })}
                    className={`px-2 py-1 rounded-lg border text-[10px] font-bold flex items-center gap-1 whitespace-nowrap transition-colors ${
                      mode === 'paint'
                        ? 'bg-[#F97316] text-white border-[#EA580C]'
                        : 'bg-[#D3DDD1] dark:bg-[#1E2420] border-[#BAC4BB] dark:border-[#2C352F] text-slate-700 dark:text-[#C5D1C8]'
                    }`}
                  >
                    <Paintbrush size={11} />
                    <span>Brush</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setSssPaintSession({ ...sssPaintSession, mode: 'soften' })}
                    title="Soften & feather painted SSS edges (brush across sharp transitions)"
                    className={`px-2 py-1 rounded-lg border text-[10px] font-bold flex items-center gap-1 whitespace-nowrap transition-colors ${
                      isSoftening
                        ? 'bg-[#0284C7] text-white border-[#38BDF8]'
                        : 'bg-[#D3DDD1] dark:bg-[#1E2420] border-[#BAC4BB] dark:border-[#2C352F] text-slate-700 dark:text-[#C5D1C8]'
                    }`}
                  >
                    <Droplets size={11} />
                    <span>Soften</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setSssPaintSession({ ...sssPaintSession, mode: 'erase' })}
                    title="Erase painted translucency (or hold Alt while brushing)"
                    className={`px-2 py-1 rounded-lg border text-[10px] font-bold flex items-center gap-1 whitespace-nowrap transition-colors ${
                      isErasing
                        ? 'bg-[#F2545B] text-white border-[#FF858B]'
                        : 'bg-[#D3DDD1] dark:bg-[#1E2420] border-[#BAC4BB] dark:border-[#2C352F] text-slate-700 dark:text-[#C5D1C8]'
                    }`}
                  >
                    <Eraser size={11} />
                    <span>Erase</span>
                  </button>

                  <label className="flex items-center gap-1.5 px-1 text-[10px] font-semibold text-slate-600 dark:text-[#A4B3A8]">
                    <span>Size</span>
                    <input
                      type="range"
                      min={0}
                      max={1}
                      step={0.01}
                      value={sssSliderT}
                      onChange={(e) => {
                        const t = Number(e.target.value);
                        const nextRadius = Number(
                          (SSS_MIN_R + (SSS_MAX_R - SSS_MIN_R) * Math.pow(t, 2.2)).toFixed(4)
                        );
                        setSssPaintSession({ ...sssPaintSession, radius: nextRadius });
                      }}
                      className={`w-24 ${
                        isErasing ? 'accent-[#F2545B]' : isSoftening ? 'accent-[#38BDF8]' : 'accent-[#F97316]'
                      }`}
                    />
                    <span className="font-mono min-w-[3.1rem] text-right">
                      {sssSizeLabel}
                    </span>
                  </label>

                  <button
                    type="button"
                    onClick={() =>
                      setSssPaintSession({ ...sssPaintSession, symmetry: !sssPaintSession.symmetry })
                    }
                    title="Mirror strokes left-to-right (paint both ears at once)"
                    className={`px-2 py-1 rounded-lg border text-[10px] font-bold flex items-center gap-1 whitespace-nowrap transition-colors ${
                      sssPaintSession.symmetry
                        ? 'bg-[#F3C454] text-[#171C18] border-[#C99B2E]'
                        : 'bg-[#D3DDD1] dark:bg-[#1E2420] border-[#BAC4BB] dark:border-[#2C352F] text-slate-700 dark:text-[#C5D1C8]'
                    }`}
                  >
                    <FlipHorizontal2 size={11} />
                    <span>L/R</span>
                  </button>

                  <label
                    title="Show or hide the orange painted area indicator on the mesh"
                    className="inline-flex items-center gap-1 px-1.5 py-1 rounded-lg border border-[#BAC4BB] dark:border-[#2C352F] bg-[#D3DDD1] dark:bg-[#1E2420] text-[10px] font-bold text-slate-700 dark:text-[#C5D1C8] cursor-pointer whitespace-nowrap select-none"
                  >
                    <input
                      type="checkbox"
                      checked={sssPaintSession.showMask !== false}
                      onChange={(e) =>
                        setSssPaintSession({ ...sssPaintSession, showMask: e.target.checked })
                      }
                      className="w-3 h-3 accent-[#F97316] cursor-pointer"
                    />
                    <span className="text-[#EA580C] dark:text-[#FB923C]">Mask</span>
                  </label>

                  {hasMask && targetItem && (
                    <button
                      type="button"
                      onClick={() =>
                        handleUpdateSceneItem(targetItem.id, {
                          sssPaint: {
                            enabled: targetItem.sssPaint?.enabled ?? true,
                            strength: targetItem.sssPaint?.strength ?? 1.25,
                            tint: targetItem.sssPaint?.tint ?? '#FF7442',
                            masks: {},
                          },
                        })
                      }
                      title="Clear painted SSS area on this character"
                      className="px-1.5 py-1 rounded-lg border border-[#BAC4BB] dark:border-[#2C352F] bg-[#D3DDD1] dark:bg-[#1E2420] text-slate-700 dark:text-[#C5D1C8] text-[10px] font-bold flex items-center gap-0.5 whitespace-nowrap"
                    >
                      <X size={11} />
                      <span>Clear</span>
                    </button>
                  )}

                  <span className="h-4 w-px bg-black/15 dark:bg-white/15 shrink-0" aria-hidden="true" />

                  <button
                    type="button"
                    disabled={!store.canUndo}
                    onClick={handleStoryUndo}
                    title="Undo last stroke"
                    className="px-2 py-1 rounded-lg border text-[10px] font-bold disabled:opacity-40 flex items-center gap-1 bg-[#D3DDD1] dark:bg-[#1E2420] border-[#BAC4BB] dark:border-[#2C352F] text-slate-700 dark:text-[#C5D1C8]"
                  >
                    <RotateCcw size={11} />
                    <span>Undo</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setSssPaintSession(null)}
                    title="Finish painting SSS (Esc)"
                    className="px-2.5 py-1 rounded-lg bg-[#5A8770] text-[#F4F7F4] border border-[#3F6351] hover:bg-[#4F7963] text-[10px] font-bold whitespace-nowrap"
                  >
                    Done (Esc)
                  </button>
                </div>
              </div>
            );
          })()}
          {!sssPaintSession && !surfaceMicroPaintSession && activeSceneryDomain && sceneState.worldImported && !isPreviewMode && (() => {
            const isIsolateBrushActive =
              sceneryBrush === 'selectTexture' ||
              sceneryBrush === 'selectWater' ||
              sceneryBrush === 'selectGrass';
            const isErasingUi =
              !isIsolateBrushActive && (sceneryEraseActive || isEraseTerrainBrush(sceneryBrush));
            const actionInfo = describeSceneryBrushAction(
              activeSceneryDomain,
              sceneryBrush,
              sceneryEraseActive
            );
            const dotColor = resolveSceneryBrushAccentHex(
              activeSceneryDomain,
              sceneryBrush,
              sceneryEraseActive
            );
            const floraCfgNow = resolveFloraScatterSettings(
              currentLevel?.terrain?.floraScatterSettings
            );
            const previewKind = classifySceneryBrushPreviewMode(
              sceneryBrush,
              currentLevel?.terrain?.floraScatterSettings
            );
            const showRadiusSlider = previewKind !== 'dot';

            // Remember the last active painting brush per domain so Brush returns right where you left off
            if (!isIsolateBrushActive && !isEraseTerrainBrush(sceneryBrush)) {
              lastPaintBrushByDomainRef.current[activeSceneryDomain] = sceneryBrush;
            }

            // Determine whether the active domain/brush supports Dot (1x1) placement
            const dotTargetKind: 'trees' | 'mushrooms' | 'plants' | 'rocks' | null =
              sceneryBrush === 'scatterTree' || sceneryBrush === 'eraseTrees'
                ? 'trees'
                : sceneryBrush === 'scatterMushroom'
                ? 'mushrooms'
                : sceneryBrush === 'scatterFlower' ||
                  sceneryBrush === 'scatterPlant' ||
                  sceneryBrush === 'scatterCustom' ||
                  sceneryBrush === 'eraseFlora'
                ? 'plants'
                : sceneryBrush === 'scatterRock' || sceneryBrush === 'eraseRocks'
                ? 'rocks'
                : null;
            const isDotModeActive =
              dotTargetKind === 'trees'
                ? (floraCfgNow.treePlacementMode ?? 'brush') === 'dot'
                : dotTargetKind === 'mushrooms'
                ? (floraCfgNow.mushrooms?.placementMode ?? 'dot') === 'dot'
                : dotTargetKind === 'plants'
                ? (floraCfgNow.plantPlacementMode ?? 'brush') === 'dot'
                : dotTargetKind === 'rocks'
                ? (floraCfgNow.rockPlacementMode ?? 'brush') === 'dot'
                : false;

            const setDotPlacementMode = (mode: 'brush' | 'dot') => {
              if (!dotTargetKind) return;
              setSceneryEraseLock(false);
              setSceneryTool('terrain');
              if (isEraseTerrainBrush(sceneryBrush)) {
                const fallbackPaint =
                  dotTargetKind === 'trees'
                    ? 'scatterTree'
                    : dotTargetKind === 'rocks'
                    ? 'scatterRock'
                    : dotTargetKind === 'mushrooms'
                    ? 'scatterMushroom'
                    : 'scatterFlower';
                setSceneryBrush(lastPaintBrushByDomainRef.current[activeSceneryDomain] ?? fallbackPaint);
              }
              store.updateLevel(
                `set ${dotTargetKind} placement ${mode}`,
                (lvl) => {
                  const base = lvl.terrain ?? createInitialTerrain();
                  const curFlora = resolveFloraScatterSettings(base.floraScatterSettings);
                  const nextFlora =
                    dotTargetKind === 'trees'
                      ? { ...curFlora, treePlacementMode: mode }
                      : dotTargetKind === 'rocks'
                      ? { ...curFlora, rockPlacementMode: mode }
                      : dotTargetKind === 'mushrooms'
                      ? {
                          ...curFlora,
                          mushrooms: {
                            ...(curFlora.mushrooms ?? createDefaultMushroomScatterConfig()),
                            placementMode: mode,
                          },
                        }
                      : { ...curFlora, plantPlacementMode: mode };
                  return {
                    ...lvl,
                    terrain: {
                      ...base,
                      floraScatterSettings: nextFlora,
                    },
                  };
                },
                true
              );
            };

            const defaultBrushForDomain = (): TerrainBrush => {
              const saved = lastPaintBrushByDomainRef.current[activeSceneryDomain];
              if (
                saved &&
                saved !== 'selectTexture' &&
                saved !== 'selectWater' &&
                saved !== 'selectGrass' &&
                !isEraseTerrainBrush(saved)
              ) {
                return saved;
              }
              if (activeSceneryDomain === 'water') return 'paintWaterLake';
              if (activeSceneryDomain === 'grass') return 'paintGrass';
              if (activeSceneryDomain === 'dirtRoads') return 'paintRoad';
              if (activeSceneryDomain === 'flora') return 'scatterTree';
              return 'raiseGround';
            };

            const isolateBrushForDomain: TerrainBrush | null =
              activeSceneryDomain === 'mountains'
                ? 'selectTexture'
                : activeSceneryDomain === 'water'
                ? 'selectWater'
                : activeSceneryDomain === 'grass'
                ? 'selectGrass'
                : null;

            const hasWaterSel = Boolean(
              (currentLevel?.terrain?.selectedWaterMask ?? []).some((v) => v > 0.1) ||
                (currentLevel?.terrain?.paintedWaterStrokes ?? []).some((s) => s.highlighted) ||
                (currentLevel?.terrain?.waterBodies ?? []).some((wb) => wb.highlighted)
            );
            const hasGrassSel = Boolean(
              (currentLevel?.terrain?.selectedGrassMask ?? []).some((v) => v > 0.1)
            );
            const hasTexSel = Boolean(
              (currentLevel?.terrain?.selectedTextureMask ?? []).some((v) => v > 0.05)
            );
            const hasIsolatedForDomain =
              activeSceneryDomain === 'water'
                ? hasWaterSel
                : activeSceneryDomain === 'grass'
                ? hasGrassSel
                : activeSceneryDomain === 'mountains'
                ? hasTexSel
                : false;

            const handleDockBrush = () => {
              setSceneryEraseLock(false);
              setSceneryTool('terrain');
              const target = defaultBrushForDomain();
              setSceneryBrush(target);
              if (dotTargetKind && isDotModeActive) {
                setDotPlacementMode('brush');
              }
            };

            const handleDockErase = () => {
              setSceneryTool('terrain');
              if (activeSceneryDomain === 'water') {
                setSceneryEraseLock(false);
                setSceneryBrush('eraseWater');
              } else if (activeSceneryDomain === 'grass') {
                setSceneryEraseLock(false);
                setSceneryBrush('paintGrassErase');
              } else if (sceneryBrush === 'scatterRock' || sceneryBrush === 'eraseRocks') {
                setSceneryEraseLock(false);
                setSceneryBrush('eraseRocks');
              } else if (sceneryBrush === 'scatterTree' || sceneryBrush === 'eraseTrees') {
                setSceneryEraseLock(false);
                setSceneryBrush('eraseTrees');
              } else if (
                sceneryBrush === 'scatterFlower' ||
                sceneryBrush === 'scatterPlant' ||
                sceneryBrush === 'scatterMushroom' ||
                sceneryBrush === 'scatterCustom' ||
                sceneryBrush === 'eraseFlora'
              ) {
                setSceneryEraseLock(false);
                setSceneryBrush('eraseFlora');
              } else if (sceneryBrush === 'paintMossLichen' || sceneryBrush === 'eraseMossLichen') {
                setSceneryEraseLock(false);
                setSceneryBrush('eraseMossLichen');
              } else if (
                sceneryBrush === 'paintVines' ||
                sceneryBrush === 'paintRoots' ||
                sceneryBrush === 'eraseVines'
              ) {
                setSceneryEraseLock(false);
                setSceneryBrush('eraseVines');
              } else {
                setSceneryEraseLock((v) => !v);
              }
            };

            return (
              <div className="pointer-events-none absolute inset-x-0 bottom-3 z-30 flex justify-center px-3">
                <div
                  className={`pointer-events-auto flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border shadow-lg transition-colors ${
                    isErasingUi
                      ? 'bg-[#2B1719] border-[#F2545B]/60 text-[#FFE8EA]'
                      : 'bg-[#E7ECE5] dark:bg-[#161A17] border-[#BAC4BB] dark:border-[#2C352F] text-slate-900 dark:text-[#F0F2EF]'
                  }`}
                >
                  <span className="flex items-center gap-1.5 text-[10.5px] font-bold tracking-wide whitespace-nowrap pr-1">
                    <span
                      className="w-2 h-2 rounded-full shrink-0"
                      style={{ backgroundColor: dotColor }}
                    />
                    <span
                      className={
                        isErasingUi
                          ? 'text-[#FF8C92]'
                          : isIsolateBrushActive
                          ? 'text-[#FB923C]'
                          : 'text-[#3F6351] dark:text-[#98C4AD]'
                      }
                    >
                      {actionInfo.verb} {actionInfo.target}
                    </span>
                    {isErasingUi && sceneryEraseTargetCount > 0 && (
                      <span className="px-1.5 py-0.5 rounded bg-[#F2545B]/25 border border-[#FF858B]/50 text-[10px] font-mono font-bold text-[#FFD5D8]">
                        {sceneryEraseTargetCount}
                      </span>
                    )}
                  </span>

                  {sceneryDragPreview?.dragging ? (
                    <span className="text-[10px] font-semibold opacity-85 whitespace-nowrap">
                      {actionInfo.releaseHint} · Esc cancels
                    </span>
                  ) : (
                    <>
                      <span className="h-4 w-px bg-black/15 dark:bg-white/15 shrink-0" aria-hidden="true" />

                      {/* BRUSH */}
                      <button
                        type="button"
                        onClick={handleDockBrush}
                        className={`px-2 py-1 rounded-lg border text-[10px] font-bold flex items-center gap-1 whitespace-nowrap transition-colors ${
                          sceneryTool === 'terrain' &&
                          !isErasingUi &&
                          !isIsolateBrushActive &&
                          !(dotTargetKind && isDotModeActive)
                            ? activeSceneryDomain === 'water'
                              ? 'bg-[#0EA5E9] text-white border-[#0284C7]'
                              : 'bg-[#2BB673] text-[#0D1A12] border-[#208A56]'
                            : 'bg-[#D3DDD1] dark:bg-[#1E2420] border-[#BAC4BB] dark:border-[#2C352F] text-slate-700 dark:text-[#C5D1C8] hover:text-slate-900 dark:hover:text-white'
                        }`}
                      >
                        <Paintbrush size={11} />
                        <span>Brush</span>
                      </button>

                      {/* DOT (shown automatically for plants, flowers, mushrooms, trees, rocks) */}
                      {dotTargetKind && (
                        <button
                          type="button"
                          onClick={() => setDotPlacementMode(isDotModeActive ? 'brush' : 'dot')}
                          title="Place one single item dead-center per click"
                          className={`px-2 py-1 rounded-lg border text-[10px] font-bold flex items-center gap-1 whitespace-nowrap transition-colors ${
                            sceneryTool === 'terrain' && !isErasingUi && isDotModeActive
                              ? 'bg-[#F3C454] text-[#171C18] border-[#C99B2E]'
                              : 'bg-[#D3DDD1] dark:bg-[#1E2420] border-[#BAC4BB] dark:border-[#2C352F] text-slate-700 dark:text-[#C5D1C8] hover:text-slate-900 dark:hover:text-white'
                          }`}
                        >
                          <CircleDot size={11} />
                          <span>Dot</span>
                        </button>
                      )}

                      {/* ERASE */}
                      <button
                        type="button"
                        onClick={handleDockErase}
                        title="Erase painted area or items (or hold Alt while brushing)"
                        className={`px-2 py-1 rounded-lg border text-[10px] font-bold flex items-center gap-1 whitespace-nowrap transition-colors ${
                          isErasingUi
                            ? 'bg-[#F2545B] text-white border-[#FF858B]'
                            : 'bg-[#D3DDD1] dark:bg-[#1E2420] border-[#BAC4BB] dark:border-[#2C352F] text-slate-700 dark:text-[#C5D1C8] hover:text-slate-900 dark:hover:text-white'
                        }`}
                      >
                        <Eraser size={11} />
                        <span>{sceneryAltHeld ? 'Erasing' : 'Erase'}</span>
                      </button>

                      {/* SIZE */}
                      {showRadiusSlider && (
                        <label
                          className={`flex items-center gap-1.5 px-1 text-[10px] font-semibold ${
                            isErasingUi
                              ? 'text-[#F5B4B8]'
                              : 'text-slate-600 dark:text-[#A4B3A8]'
                          }`}
                        >
                          <span>Size</span>
                          <input
                            type="range"
                            min={0}
                            max={100}
                            step={1}
                            value={brushRadiusToSliderPos(sceneryBrushRadius, 24)}
                            onChange={(e) =>
                              setSceneryBrushRadius(
                                sliderPosToBrushRadius(Number(e.target.value), 24)
                              )
                            }
                            className={`w-20 ${isErasingUi ? 'accent-[#F2545B]' : isIsolateBrushActive ? 'accent-[#F97316]' : 'accent-[#5A8770]'}`}
                          />
                          <span className="font-mono min-w-[2.4rem] text-right">
                            {formatBrushRadiusLabel(sceneryBrushRadius)}
                          </span>
                        </label>
                      )}

                      {/* ISOLATE + info hover tooltip (available on terrain, grass, and water) */}
                      {isolateBrushForDomain && (
                        <div className="relative flex items-center gap-1 group">
                          <button
                            type="button"
                            onClick={() => {
                              setSceneryEraseLock(false);
                              setSceneryTool('terrain');
                              setSceneryBrush(isolateBrushForDomain);
                            }}
                            className={`px-2 py-1 rounded-lg border text-[10px] font-bold flex items-center gap-1 whitespace-nowrap transition-colors ${
                              isIsolateBrushActive
                                ? 'bg-[#F97316] text-white border-[#EA580C]'
                                : 'bg-[#D3DDD1] dark:bg-[#1E2420] border-[#BAC4BB] dark:border-[#2C352F] text-slate-700 dark:text-[#C5D1C8] hover:text-slate-900 dark:hover:text-white'
                            }`}
                          >
                            <span>Isolate</span>
                            <Info size={11} className={isIsolateBrushActive ? 'text-white/90' : 'opacity-70'} />
                          </button>
                          <div className="pointer-events-none opacity-0 group-hover:opacity-100 transition-opacity absolute bottom-full left-1/2 -translate-x-1/2 mb-2 w-60 p-2.5 rounded-xl bg-[#161A17] border border-white/15 shadow-xl text-[10.5px] leading-snug text-[#E7ECE5] z-50">
                            Paint over only the areas you want to control with the sliders. A small orange dot marks the active control panel, and a bright orange outline shows the isolated edge.
                          </div>
                          {hasIsolatedForDomain && (
                            <button
                              type="button"
                              onClick={() => {
                                store.updateLevel(
                                  `clear ${activeSceneryDomain} isolation`,
                                  (lvl) => {
                                    const t = lvl.terrain ?? createInitialTerrain();
                                    return {
                                      ...lvl,
                                      terrain:
                                        activeSceneryDomain === 'water'
                                          ? clearSelectedWaterMask(t)
                                          : activeSceneryDomain === 'grass'
                                          ? clearSelectedGrassMask(t)
                                          : clearSelectedTextureMask(t),
                                    };
                                  },
                                  true
                                );
                              }}
                              title="Clear isolated area (sliders return to global)"
                              className="px-1.5 py-1 rounded-lg border border-[#BAC4BB] dark:border-[#2C352F] bg-[#D3DDD1] dark:bg-[#1E2420] hover:bg-[#c6d3c4] dark:hover:bg-[#2a332d] text-slate-700 dark:text-[#C5D1C8] text-[10px] font-bold flex items-center gap-0.5 whitespace-nowrap transition-colors"
                            >
                              <X size={11} />
                              <span>Clear</span>
                            </button>
                          )}
                        </div>
                      )}

                      <span className="h-4 w-px bg-black/15 dark:bg-white/15 shrink-0" aria-hidden="true" />

                      {/* UNDO / REDO */}
                      <button
                        type="button"
                        disabled={!store.canUndo}
                        onClick={handleStoryUndo}
                        title="Undo last stroke"
                        className="px-2 py-1 rounded-lg border text-[10px] font-bold disabled:opacity-40 flex items-center gap-1 bg-[#D3DDD1] dark:bg-[#1E2420] border-[#BAC4BB] dark:border-[#2C352F] text-slate-700 dark:text-[#C5D1C8] hover:text-slate-900 dark:hover:text-white"
                      >
                        <RotateCcw size={11} />
                        <span>Undo</span>
                      </button>
                      <button
                        type="button"
                        disabled={!store.canRedo}
                        onClick={handleStoryRedo}
                        title="Redo stroke"
                        className="p-1 rounded-lg border text-[10px] font-bold disabled:opacity-40 flex items-center bg-[#D3DDD1] dark:bg-[#1E2420] border-[#BAC4BB] dark:border-[#2C352F] text-slate-700 dark:text-[#C5D1C8] hover:text-slate-900 dark:hover:text-white"
                        aria-label="Redo"
                      >
                        <Redo2 size={11} />
                      </button>

                      {/* DONE */}
                      <button
                        type="button"
                        onClick={() => {
                          setSceneryEraseLock(false);
                          setSceneryTool('move');
                        }}
                        title="Finish brushing and return to camera orbit (Esc)"
                        className="px-2.5 py-1 rounded-lg bg-[#5A8770] text-[#F4F7F4] border border-[#3F6351] hover:bg-[#4F7963] text-[10px] font-bold whitespace-nowrap"
                      >
                        Done (Esc)
                      </button>
                    </>
                  )}
                </div>
              </div>
            );
          })()}
          </div>

          {!isPreviewMode && (
            <MaybeMobileDrawer
              enabled={isPhone}
              side="right"
              title="Modify Inspector"
              open={mobileRightOpen}
              onClose={() => setMobileRightOpen(false)}
            >
            <StoryRightPanel
              mobileDrawerMode={isPhone}
              store={store}
              sceneState={sceneState}
              selectedIds={selectedIds}
              modifyContext={modifyContext}
              onDeleteHeroSetPiece={handleDeleteHeroSetPiece}
              onCloseWorldScatter={() =>
                setModifyContext((prev) => (prev?.kind === 'worldScatter' ? null : prev))
              }
              onFocusWorldScatter={(item) => {
                window.dispatchEvent(
                  new CustomEvent('storymaker:focus-world-point', {
                    detail: {
                      x: item.x,
                      z: item.z,
                      radius: Math.max(1.2, item.size * 1.4),
                    },
                  })
                );
              }}
              onDeleteWorldScatter={(scatterId) => {
                store.deleteScatterItem(scatterId);
                setModifyContext((prev) =>
                  prev?.kind === 'worldScatter' && prev.scatterId === scatterId ? null : prev
                );
              }}
              onOpenFxAssets={() => {
                setLeftTabAndOpen('assets');
              }}
              activeCharacter={activeCharacter}
              playhead={playhead}
              isFaceTabActive={leftTab === 'animate' && animateSubTab === 'face'}
              isExpressionPresetMode={isExpressionPresetMode}
              selectedFaceRegion={selectedFaceRegion}
              headPuppet={headPuppet}
              onChangeHeadPuppet={(patch) =>
                setHeadPuppet((prev) => ({ ...prev, ...patch }))
              }
              onToggleRecordHeadPuppet={() => {
                setHeadPuppet((prev) => {
                  if (prev.mode === 'armed' || prev.mode === 'record') {
                    setIsPlaying(false);
                    return { ...prev, mode: 'off' };
                  }
                  return { ...prev, mode: 'armed' };
                });
              }}
              onClearHeadPuppetLayer={(charId) => {
                updateStoryScene(
                  (prev) => ({
                    ...prev,
                    items: prev.items.map((it) => {
                      if (it.id !== charId) return it;
                      const nextLayers = (it.animationLayers ?? []).filter(
                        (l) => l.id !== 'layer_head_puppet'
                      );
                      return {
                        ...it,
                        activeLayerId:
                          it.activeLayerId === 'layer_head_puppet'
                            ? undefined
                            : it.activeLayerId,
                        animationLayers: nextLayers,
                      };
                    }),
                  }),
                  { label: 'Delete Head Puppet Recording' }
                );
              }}
              liveDirector={liveDirector}
              liveDirectorCountdown={liveDirectorCountdown}
              liveDirectorHud={liveDirectorHud}
              liveDirectorLastTakeSummary={lastLiveTakeSummary}
              canUndoLiveTake={store.canUndo}
              onChangeLiveDirector={(patch) => {
                const next = { ...liveDirector, ...patch };
                setLiveDirector(next);
                const targetCharId =
                  (modifyContext?.kind === 'liveDirector'
                    ? modifyContext.characterId
                    : undefined) ?? activeCharacter?.id;
                if (targetCharId) {
                  const nextDefaults = extractLiveDirectorDefaults(next);
                  updateStoryScene(
                    (s) => ({
                      ...s,
                      items: s.items.map((it) =>
                        it.id === targetCharId
                          ? { ...it, liveDirectorDefaults: nextDefaults }
                          : it
                      ),
                    }),
                    { recordUndo: false }
                  );
                }
              }}
              onStartLiveDirectorRehearse={handleStartLiveDirectorRehearse}
              onStartLiveDirectorRecord={handleStartLiveDirectorRecord}
              onStopLiveDirector={handleStopLiveDirector}
              onTriggerLiveDirectorAction={handleTriggerLiveDirectorAction}
              onUndoLiveTake={handleStoryUndo}
              onCarryLiveEndPoseToNextScene={handleCarryLiveEndPoseToNextScene}
              stageSenseTargets={stageSenseTargets}
              onSelectStageSenseTarget={(targetId) =>
                setModifyContext({ kind: 'stageSenseTarget', targetId })
              }
              onUpdateStageSenseOverride={handleUpdateStageSenseOverride}
              onResetStageSenseOverride={handleResetStageSenseOverride}
              onPromoteStageSenseTarget={handlePromoteStageSenseTarget}
              onSelectSceneItemFromStageSense={(itemId) => {
                setSelectedIds([itemId]);
                setModifyContext({ kind: 'sceneItem', itemId });
              }}
              onRescanStageSense={() => {
                const scanned = viewportActionsRef.current?.rescanStageSense?.();
                if (scanned) setStageSenseTargets(scanned);
              }}
              onDirectStageSenseAction={handleDirectStageSenseAction}
              liveFaceCamOpen={liveFaceCamOpen}
              liveFaceCaptureRef={liveFaceCaptureRef}
              previewTeethOpenCharId={previewTeethOpenCharId}
              onChangePreviewTeethOpenCharId={setPreviewTeethOpenCharId}
              jawCalibrationPreview={jawCalibrationPreview}
              onChangeJawCalibrationPreview={setJawCalibrationPreview}
              liveFaceTuning={liveFaceTuning}
              liveFaceCalibration={liveFaceCalibration}
              onChangeLiveFaceTuning={setLiveFaceTuning}
              onChangeLiveFaceCalibration={setLiveFaceCalibration}
              onOpenLiveFaceCam={() => setLiveFaceCamOpen(true)}
              onRecenterLiveFaceHead={() => setLiveFaceRecenterNonce((n) => n + 1)}
              onToggleLiveFaceCam={() => setLiveFaceCamOpen((open) => !open)}
              onClearLiveFaceCamLayer={(charId) => {
                updateStoryScene(
                  (prev) => ({
                    ...prev,
                    items: prev.items.map((it) => {
                      if (it.id !== charId) return it;
                      const nextLayers = (it.animationLayers ?? []).filter(
                        (l) => l.id !== 'layer_live_face_cam'
                      );
                      return {
                        ...it,
                        activeLayerId:
                          it.activeLayerId === 'layer_live_face_cam'
                            ? undefined
                            : it.activeLayerId,
                        animationLayers: nextLayers,
                      };
                    }),
                  }),
                  { label: 'Delete Live Face Cam Recording' }
                );
              }}
              onSelectFaceRegion={setSelectedFaceRegion}
              onExitExpressionPresetMode={() => setIsExpressionPresetMode(false)}
              onSaveExpressionOverride={(expressionId, faceParams, headPose) => {
                updateStoryScene(
                  (prev) => {
                    const nextHeadOverrides = { ...(prev.customExpressionHeadOverrides ?? {}) };
                    if (headPose) {
                      nextHeadOverrides[expressionId] = headPose;
                    } else {
                      delete nextHeadOverrides[expressionId];
                    }
                    return {
                      ...prev,
                      customExpressionOverrides: {
                        ...(prev.customExpressionOverrides ?? {}),
                        [expressionId]: faceParams,
                      },
                      customExpressionHeadOverrides: nextHeadOverrides,
                    };
                  },
                  { label: 'Save Expression Default' }
                );
              }}
              onAddAssetToScene={(asset) => handleAddAssetToScene(asset)}
              onApplyBackdrop={handleApplyBackdrop}
              onUpdateSceneItem={handleUpdateSceneItem}
              onToggleLimbPin={handleToggleLimbPin}
              onSetLimbPinsBatch={handleSetLimbPinsBatch}
              onKeyLimbPins={handleKeyLimbPins}
              onUnpinAllLimbs={handleUnpinAllLimbs}
              onCaptureRagdollPose={handleCaptureRagdollPose}
              onSelectCharacterExpression={handleApplyCharacterExpression}
              onResetFaceToNeutral={handleResetFaceToNeutral}
              onKeyFaceExpression={(itemId, expressionId, faceParams) => {
                const t = clampNum(Math.round(playheadRef.current * 1000) / 1000, 0, 1);
                updateStoryScene(
                  (prev) => ({
                    ...prev,
                    items: prev.items.map((it) => {
                      if (it.id !== itemId) return it;
                      const activeLayer = getActiveTargetLayer(it);
                      return commitLayerPatchToItem(it, activeLayer.id, (layer) => ({
                        ...layer,
                        expressionId,
                        faceParams,
                        keyframes: upsertKeyframeIntoList(
                          layer.keyframes,
                          {
                            position: layer.isBase ? it.position : [0, 0, 0],
                            rotationDeg: layer.isBase ? it.rotationDeg : [0, 0, 0],
                            scale: layer.isBase ? it.scale : [1, 1, 1],
                            puppetPose: layer.puppetPose,
                            handPoses: layer.handPoses,
                            expressionId,
                            visemeId: layer.visemeId,
                            faceParams,
                            faceHeadPose: layer.isBase ? it.faceHeadPose : layer.faceHeadPose,
                          },
                          'face',
                          t,
                          0.025
                        ),
                      }));
                    }),
                  }),
                  { label: 'Key Face Expression' }
                );
              }}
              onUpdateLight={handleUpdateLight}
              onUpdateCamera={handleUpdateCamera}
              onSwitchToCamera={handleSelectActiveCamera}
              onMatchCameraToCurrentView={handleMatchCameraToCurrentView}
              onApplyMotionToCharacter={handleApplyMotionToCharacter}
              onAddMotionToChain={handleAddMotionToChain}
              onSelectCharacterForActionDesigner={(charId) => {
                setSelectedIds([charId]);
              }}
              onOpenWalkDesigner={(opts) => {
                const walkPreset =
                  STORY_MOTION_PRESETS.find((p) => p.id === 'mot_walk') ??
                  STORY_MOTION_PRESETS[0];
                setModifyContext({
                  kind: 'motionPreset',
                  preset: walkPreset,
                  returnToPinPath: opts?.returnToPinPath,
                });
              }}
              onOpenActionDesigner={(opts) =>
                setModifyContext({
                  kind: 'actionDesigner',
                  actionId: opts?.actionId,
                  characterId: opts?.characterId ?? activeCharacter?.id,
                  targetPropId: opts?.targetPropId ?? null,
                  returnToPinPath: opts?.returnToPinPath,
                })
              }
              onOpenGestureDesigner={(opts) =>
                setModifyContext({
                  kind: 'gestureDesigner',
                  gestureId: opts?.gestureId,
                  characterId: opts?.characterId ?? activeCharacter?.id,
                })
              }
              onOpenHeadPuppeteer={(charId) =>
                setModifyContext({
                  kind: 'headPuppeteer',
                  characterId: charId ?? activeCharacter?.id,
                })
              }
              onOpenPinPath={() => {
                setLeftTabAndOpen('animate');
                setAnimateSubTab('pinPath');
              }}
              onReturnToPinPath={() => {
                setLeftTabAndOpen('animate');
                setAnimateSubTab('pinPath');
                if (activeCharacter) {
                  setModifyContext({ kind: 'sceneItem', itemId: activeCharacter.id });
                } else {
                  setModifyContext(null);
                }
              }}
              onApplyActionToPinPath={(payload) => {
                const modeMap: Record<string, 'stepOver' | 'hopOver' | 'vaultOver' | undefined> = {
                  stepOver: 'stepOver',
                  jumpOver: 'hopOver',
                  runningJump: 'hopOver',
                  vaultOver: 'vaultOver',
                  climbOver: 'vaultOver',
                };
                const mappedObstacleMode = modeMap[payload.actionId];
                const patch: Partial<import('../../types/maker').StoryPinPathPlan> = {};
                if (mappedObstacleMode) {
                  patch.obstacleActionMode = mappedObstacleMode;
                  if (mappedObstacleMode === 'stepOver' && typeof payload.approachDistance === 'number') {
                    patch.stepOverStrideMargin = Math.max(0.08, Math.min(0.45, payload.approachDistance));
                  }
                  if (payload.targetPropId) {
                    const existing = sceneState.pinPathPlans?.[payload.characterId]?.stepOverItemIds ?? [];
                    if (!existing.includes(payload.targetPropId)) {
                      patch.stepOverItemIds = [...existing, payload.targetPropId];
                    }
                  }
                } else if (payload.actionId === 'standToSit') {
                  patch.endAction = 'sit';
                  patch.anchorPart = 'butt';
                  if (payload.targetPropId) patch.redTargetItemId = payload.targetPropId;
                } else if (payload.actionId === 'pickUp' || payload.actionId === 'putDown') {
                  patch.endAction = 'pickUp';
                  if (payload.actionSettings.pickupHeight) {
                    patch.pickupHeight = payload.actionSettings.pickupHeight;
                  }
                  if (payload.targetPropId) patch.redTargetItemId = payload.targetPropId;
                } else if (payload.actionId === 'throwObject') {
                  patch.endAction = 'throw';
                  if (payload.targetPropId) patch.redTargetItemId = payload.targetPropId;
                }
                if (Object.keys(patch).length > 0) {
                  handleInitOrUpdatePinPlan(payload.characterId, patch);
                }
                setLeftTabAndOpen('animate');
                setAnimateSubTab('pinPath');
                setModifyContext({ kind: 'sceneItem', itemId: payload.characterId });
              }}
              onRebakePinPath={(charId) => {
                handleProcessPinPath(charId, false);
              }}
              measureCharacterPinMetrics={(charId) =>
                viewportActionsRef.current?.measureCharacterPinMetrics(charId) ?? {
                  standingHipsY: 0.84,
                  standingButtLocal: [0, 0.77, -0.09],
                  sittingButtLocal: [0, 0.115, -0.025],
                  legLengthMeters: 0.78,
                  scaleY: 1,
                }
              }
              measureItemBounds={(itemId) =>
                viewportActionsRef.current?.measureItemBounds(itemId) ?? null
              }
              onSelectPuppetPart={(part) => handleSelectPuppetPart(part)}
              onUpdatePuppetJoint={handleUpdatePuppetJoint}
              onCopyPuppetPoseSide={handleCopyPuppetPoseSide}
              onResetPuppetJoint={handleResetPuppetJoint}
              marionetteMode={marionetteMode}
              smartSnapPinAdjustActive={smartSnapPinAdjustActive}
              onSetSmartSnapPinAdjustActive={setSmartSnapPinAdjustActive}
              smartSnapPinMirrorPaired={smartSnapPinMirrorPaired}
              onSetSmartSnapPinMirrorPaired={setSmartSnapPinMirrorPaired}
              smartSnapPinPalmPreview={smartSnapPinPalmPreview}
              onSetSmartSnapPinPalmPreview={setSmartSnapPinPalmPreview}
              smartSnapPinZone={smartSnapPinZone}
              onSetSmartSnapPinZone={setSmartSnapPinZone}
              smartSnapPinSurfaceConform={smartSnapPinSurfaceConform}
              onSetSmartSnapPinSurfaceConform={setSmartSnapPinSurfaceConform}
              orthoLockMode={orthoLockMode}
              onChangeOrthoLockMode={handleChangeOrthoLockMode}
              onUpdateSmartSnapAnchorOffset={handleUpdateSmartSnapAnchorOffset}
              onResetFacialAnchorOffsets={handleResetFacialAnchorOffsets}
              onResetBodyMapZone={handleResetBodyMapZone}
              onSnapBodyMapPinToMesh={handleSnapBodyMapPinToMesh}
              onSnapBodyMapZoneToMesh={handleSnapBodyMapZoneToMesh}
              getCharacterBodyMapContext={getCharacterBodyMapContext}
              onSetMarionetteMode={(next) => {
                setMarionetteMode(next);
                if (next && activeCharacter && activeCharacter.puppetMode !== 'IK') {
                  handleUpdateSceneItem(activeCharacter.id, { puppetMode: 'IK' });
                }
              }}
              onInsertContactBeat={handleInsertContactBeat}
              onJoinSmartSnapAnchor={handleJoinSmartSnapAnchor}
              onSaveCustomSmartSnapJoin={handleSaveCustomSmartSnapJoin}
              onMirrorCustomSmartSnapJoin={handleMirrorCustomSmartSnapJoin}
              onApplyPosturePreset={handleApplyPosturePreset}
              onResetCharacterToNeutral={handleResetCharacterToNeutral}
              onSaveCharacterDefaults={handleSaveCharacterDefaults}
              onDownloadCharacter={handleDownloadCompleteCharacter}
              onRevertCharacterToZero={handleRevertCharacterToZero}
              onEditCharacterFromStory={handleEditCharacterFromStory}
              getSavedCharacterDefaultInfo={(charItem) => {
                const linkedAssetId = resolveLinkedCustomAssetId(
                  charItem.actorTarget,
                  store.currentProject?.heroCustomAssetId,
                  store.currentLevel?.entities
                );
                const linkedMeta = linkedAssetId
                  ? store.customAssets.find((a) => a.id === linkedAssetId)
                  : undefined;
                const resolved = resolveStoryCharacterDefaults(
                  linkedMeta?.storyDefaults,
                  charItem.actorTarget
                );
                return {
                  hasDefault: Boolean(resolved),
                  savedDate: formatSavedDefaultDate(resolved?.savedAt),
                };
              }}
              onUpdateHandPose={handleUpdateHandPose}
              onUpdateVisemeOverride={(visemeId, patch) => {
                updateStoryScene(
                  (prev) => ({
                    ...prev,
                    customVisemeOverrides: {
                      ...(prev.customVisemeOverrides ?? {}),
                      [visemeId]: {
                        ...(prev.customVisemeOverrides?.[visemeId] ?? {}),
                        ...patch,
                      },
                    },
                  }),
                  { label: 'Edit Mouth Shape', coalesceKey: `story:viseme:${visemeId}` }
                );
              }}
              onResetVisemeOverride={(visemeId) => {
                updateStoryScene(
                  (prev) => {
                    const next = { ...(prev.customVisemeOverrides ?? {}) };
                    delete next[visemeId];
                    const targetCharId =
                      modifyContext?.kind === 'viseme' && modifyContext.characterId
                        ? modifyContext.characterId
                        : activeCharacter?.id;
                    return {
                      ...prev,
                      customVisemeOverrides: next,
                      items: prev.items.map((it) => {
                        if (it.id !== targetCharId || !it.characterVisemeDefaults) return it;
                        const nextCharDef = { ...it.characterVisemeDefaults };
                        delete nextCharDef[visemeId];
                        return { ...it, characterVisemeDefaults: nextCharDef };
                      }),
                    };
                  },
                  { label: 'Reset Mouth Shape' }
                );
              }}
              onChangeVisemeStrength={(visemeStrength) =>
                updateStoryScene(
                  (prev) => ({ ...prev, visemeStrength }),
                  { label: 'Adjust Mouth Intensity', coalesceKey: 'story:visemeStrength' }
                )
              }
              onSaveVisemeOverride={(visemeId, shape) => {
                const targetCharId =
                  modifyContext?.kind === 'viseme' && modifyContext.characterId
                    ? modifyContext.characterId
                    : activeCharacter?.id;
                const targetChar = targetCharId
                  ? sceneState.items.find((i) => i.id === targetCharId) ?? activeCharacter
                  : activeCharacter;
                if (targetChar) {
                  // Save ALL pending customVisemeOverrides together with the active viseme
                  // so editing multiple phonemes (O, E, EE, etc.) never leaves sibling edits unsaved.
                  const nextCharacterVisemeDefaults: Record<string, Partial<MouthShape>> = {
                    ...(targetChar.characterVisemeDefaults ?? {}),
                    ...(sceneState.customVisemeOverrides ?? {}),
                    [visemeId]: { ...shape },
                  };
                  const nextTargetChar: StorySceneItem = {
                    ...targetChar,
                    characterVisemeDefaults: nextCharacterVisemeDefaults,
                  };
                  const updatedLib = buildCharacterPhonemeLibrary(nextTargetChar);
                  const serializedLib = serializePhonemeLibrary(updatedLib);
                  const charKey = getStoryCharacterVoiceKey(targetChar);
                  saveLibraryAsDefault(updatedLib, charKey, targetChar.name);
                  const linkedAssetId =
                    targetChar.customAssetId ??
                    resolveLinkedCustomAssetId(
                      nextTargetChar.actorTarget,
                      store.currentProject?.heroCustomAssetId,
                      store.currentLevel?.entities
                    );
                  if (linkedAssetId) {
                    saveLibraryAsDefault(updatedLib, `customAsset:${linkedAssetId}`, targetChar.name);
                    saveLibraryAsDefault(updatedLib, `asset:${linkedAssetId}`, targetChar.name);
                  }
                  updateStoryScene(
                    (prev) => ({
                      ...prev,
                      customVisemeOverrides: {},
                      items: prev.items.map((it) =>
                        it.id !== targetChar.id
                          ? it
                          : {
                              ...it,
                              characterVisemeDefaults: {
                                ...(it.characterVisemeDefaults ?? {}),
                                ...(prev.customVisemeOverrides ?? {}),
                                [visemeId]: { ...shape },
                              },
                            }
                      ),
                    }),
                    { label: `Save Default Phoneme (${visemeId}) for ${targetChar.name}` }
                  );
                  const linkedMeta = linkedAssetId
                    ? store.customAssets.find((a) => a.id === linkedAssetId)
                    : undefined;
                  const mergedDefaults = mergeCharacterCalibrationIntoDefaults(
                    linkedMeta?.storyDefaults,
                    nextTargetChar
                  );
                  saveLocalStoryCharacterDefaults(nextTargetChar.actorTarget, mergedDefaults);
                  if (linkedMeta) {
                    void store.updateCustomAssetMeta({
                      ...linkedMeta,
                      storyDefaults: mergedDefaults,
                      ...(linkedMeta.rigSettings
                        ? {
                            rigSettings: {
                              ...linkedMeta.rigSettings,
                              visemeLibrary: serializedLib,
                              ...(typeof nextTargetChar.lipSyncProfile?.strength === 'number'
                                ? { visemeMouthIntensity: nextTargetChar.lipSyncProfile.strength }
                                : {}),
                            },
                          }
                        : {}),
                    });
                  }
                } else {
                  updateStoryScene((prev) => ({ ...prev }), { label: 'Save Mouth Shape' });
                }
              }}
              onOpenVoiceStudio={handleOpenVoiceStudio}
              onCloseVoiceStudio={() => {
                if (activeCharacter) {
                  setModifyContext({ kind: 'sceneItem', itemId: activeCharacter.id });
                } else {
                  setModifyContext(null);
                }
              }}
              onInsertSpeechClip={handleInsertSpeechClip}
              onUpdateTimelineChipPhoneme={handleUpdateTimelineChipPhoneme}
              onUpdateTimelineChipShape={handleUpdateTimelineChipShape}
              onResetTimelineChipShape={handleResetTimelineChipShape}
              onSplitTimelineChip={handleSplitTimelineChip}
              onDeleteTimelineChip={handleDeleteTimelineChip}
              onKeyAttachObject={handleKeyAttachObject}
              onDetachObjectAtPlayhead={handleDetachObjectAtPlayhead}
              onUpdateAttachmentOffset={handleUpdateAttachmentOffset}
              onDeleteAttachmentKey={handleDeleteAttachmentKey}
              onKeyItemTransform={handleKeyItemTransform}
              onBakePropPhysics={handleBakePropPhysics}
              onSmoothItemPath={handleSmoothItemPath}
              onUpdateMotionStep={handleUpdateMotionStep}
              onApplyPoseToClip={handleApplyPoseToClip}
              onSplitMotionStep={handleSplitMotionStep}
              onDuplicateMotionStep={handleDuplicateMotionStep}
              onDeleteMotionStep={handleDeleteMotionStep}
              onUpdateKeyframe={handleUpdateKeyframe}
              onJumpToTime={(t) => {
                setIsPlaying(false);
                setPlayhead(t);
              }}
              onDuplicateKeyframe={handleDuplicateKeyframe}
              onDeleteKeyframe={handleDeleteKeyframe}
              onUpdateCameraLookCue={handleUpdateCameraLookCue}
              onUpdateCameraCueFromLive={handleUpdateCameraCueFromLive}
              onDeleteCameraLookCue={handleDeleteCameraLookCue}
              onUpdateBeat={handleUpdateBeat}
              onJumpToBeat={handleJumpToBeat}
              onDeleteBeat={handleDeleteBeat}
              onUpdateAnimLayer={handleUpdateAnimLayer}
              onSelectAnimLayer={handleSelectAnimLayer}
              onDropItemToSurface={handleDropItemToSurface}
              onQuickWalkToTarget={handleQuickWalkToTarget}
              onQuickSitOnProp={handleQuickSitOnProp}
              onQuickConverseOverlay={handleQuickConverseOverlay}
              onOpenPinPathPlanner={handleOpenPinPathPlanner}
              inspectItemPbrChannels={(itemId: string) =>
                viewportActionsRef.current?.inspectItemPbrChannels(itemId) ?? []
              }
              inspectItemPbrMaterials={(itemId: string) =>
                viewportActionsRef.current?.inspectItemPbrMaterials(itemId) ?? []
              }
              sssPaintSession={sssPaintSession}
              onChangeSssPaintSession={setSssPaintSession}
              surfaceMicroPaintSession={surfaceMicroPaintSession}
              onChangeSurfaceMicroPaintSession={setSurfaceMicroPaintSession}
              storyboardShots={storyboardDraft.shots}
              isPreviewingStoryboardShot={isPreviewingStoryboardShot}
              loopStoryboardShotPreview={loopStoryboardShotPreview}
              onToggleLoopStoryboardShotPreview={setLoopStoryboardShotPreview}
              previewShotProgress={previewShotProgress}
              onPreviewShotProgressChange={(t) => {
                setViewportPreviewSource('shot');
                setPreviewShotProgress(t);
              }}
              onAddStoryboardShotToTimeline={handleAddStoryboardShotToTimeline}
              transformTool={transformTool}
              onChangeTransformTool={setTransformTool}
              selectedSpringJointIndex={selectedSpringJointIndex}
              onSelectSpringBoneJoint={setSelectedSpringJointIndex}
              onUpdateSpringBoneChain={handleUpdateSpringBoneChain}
              onResetSpringBoneChain={handleResetSpringBoneChain}
              onDeleteSpringBoneChain={handleDeleteSpringBoneChain}
              onDoneEditingSpringBone={handleExitSpringBoneEdit}
              onTogglePreviewStoryboardShot={() => {
                setViewportPreviewSource('shot');
                setIsPreviewingStoryboardShot((p) => {
                  if (!p && previewShotProgress >= 0.99) {
                    setPreviewShotProgress(0);
                  }
                  return !p;
                });
              }}
              onCaptureStoryboardShotThumb={(shotId) => {
                const thumb = viewportActionsRef.current?.captureThumbnail();
                if (!thumb) return;
                updateStoryScene((prev) => {
                  const curDraft = prev.storyboardDraft ?? { scriptText: '', shots: [] };
                  return {
                    ...prev,
                    storyboardDraft: {
                      ...curDraft,
                      shots: curDraft.shots.map((s) =>
                        s.id === shotId ? { ...s, thumbnailUrl: thumb } : s
                      ),
                    },
                  };
                });
              }}
              onUpdateStoryboardShot={(shotId, patch) => {
                updateStoryScene((prev) => {
                  const curDraft = prev.storyboardDraft ?? { scriptText: '', shots: [] };
                  return {
                    ...prev,
                    storyboardDraft: {
                      ...curDraft,
                      shots: curDraft.shots.map((s) =>
                        s.id === shotId ? { ...s, ...patch } : s
                      ),
                    },
                  };
                });
                if (patch.cameraFraming) {
                  viewportActionsRef.current?.frameCameraPreset(patch.cameraFraming);
                }
              }}
              onUpdateLook={handleUpdateLook}
              unifiedWeather={unifiedWeather}
              onChangeUnifiedWeather={handleChangeUnifiedWeather}
              onApplyCinemaPreset={handleApplyCinemaPreset}
              onOpenCinemaRender={() => setModifyContext({ kind: 'renderSettings' })}
              onOpenFullVisualBrowser={() => setShowFullMotionBrowser(true)}
              renderExportSettings={renderExportSettings}
              stillPreview={stillPreview}
              isRenderingStill={isRenderingStill}
              renderProgress={renderProgress}
              renderResult={renderResult}
              renderError={renderError}
              onUpdateRenderExportSettings={handleUpdateRenderExportSettings}
              onPreviewStill={handlePreviewStill}
              onClearStillPreview={() => setStillPreview(null)}
              onStartVideoRender={handleStartVideoRender}
              onCancelVideoRender={handleCancelVideoRender}
              onClearRenderResult={handleClearRenderResult}
              shaftDrawState={shaftDrawState}
              shaftHandleMode={shaftHandleMode}
              onChangeShaftHandleMode={setShaftHandleMode}
              onSelectLightShaft={(shaftId) => handleSelectAndFocus(shaftId, 'lightShaft', true)}
              onAddLightShaftForCharacter={handleAddLightShaftForCharacter}
              onUpdateLightShaft={handleUpdateLightShaft}
              onDeleteLightShaft={handleDeleteLightShaft}
              onStartDrawLightShaft={(shaftId) => {
                handleUpdateLightShaft(shaftId, { sourceMode: 'customLine' });
                setShaftDrawState({ shaftId, step: 'target' });
              }}
              onCancelDrawLightShaft={() => setShaftDrawState(null)}
              storyAnimPreview={storyAnimPreview}
              onChangeStoryAnimPreview={setStoryAnimPreview}
              onRequestAutoGroundAnim={(charId, preset, cal) =>
                viewportActionsRef.current?.computeAutoGroundOffsetY(charId, preset, cal) ?? null
              }
              onCommitAnimToTimeline={handleCommitAnimToTimeline}
              onAnimPresetSaved={(updated, formatBadge, sourceAssetId) => {
                setModifyContext({
                  kind: 'asset',
                  asset: {
                    kind: 'animation',
                    id: `anim_${updated.id}`,
                    name: updated.name,
                    subtitle: `${updated.duration.toFixed(1)}s · ${updated.slot}`,
                    preset: updated,
                    formatBadge,
                    sourceAssetId,
                    imported: formatBadge !== 'NATIVE',
                  },
                });
              }}
              onAnimPresetDeleted={() => {
                setStoryAnimPreview(null);
                setModifyContext(null);
              }}
              mixerTarget={mixerTarget}
              mixerExternalSlotB={mixerExternalSlotB}
              mixerCatalog={mixerCatalog}
              storyMixPreview={storyMixPreview}
              onChangeStoryMixPreview={setStoryMixPreview}
              isPickingMixSlotB={isPickingMixSlotB}
              onTogglePickMixSlotB={(picking) => {
                setIsPickingMixSlotB(picking);
                if (picking) setLeftTabAndOpen('assets');
              }}
              onOpenMixer={handleOpenMixer}
              onCloseMixer={handleCloseMixer}
              onBakeMixedMotion={handleBakeMixedMotion}
              onSavedMixedMotion={() => {
                setLeftTabAndOpen('assets');
              }}
              onAddMixedToTimeline={(charId, savedPreset) => {
                handleCommitAnimToTimeline(
                  charId,
                  savedPreset,
                  savedPreset.calibration ?? {},
                  savedPreset.defaultBodyMask ?? 'fullBody'
                );
                handleCloseMixer();
              }}
              designerSlowMo={designerSlowMo}
              onChangeDesignerSlowMo={setDesignerSlowMo}
              designerSoloStage={designerSoloStage}
              onToggleDesignerSoloStage={() => setDesignerSoloStage((v) => !v)}
              designerStageActive={designerStageActive}
              onSetDesignerStageActive={setDesignerStageActive}
              onFocusDesignerAngle={(charId, angle) => {
                viewportActionsRef.current?.focusDesignerAngle?.(charId, angle);
              }}
              onChangeDesignerPreview={setDesignerPreview}
              onApplySunPreset={handleApplySunPreset}
              onSelectLight={(lightId) => handleSelectAndFocus(lightId, 'light', true)}
              activeViewportFov={activeViewportFov}
              onApplyCameraFraming={handleApplyCameraFraming}
              onChangeActiveFov={handleChangeActiveFov}
              sceneryTool={sceneryTool}
              onChangeSceneryTool={setSceneryTool}
              sceneryBrush={sceneryBrush}
              onChangeSceneryBrush={setSceneryBrush}
              sceneryBrushRadius={sceneryBrushRadius}
              onChangeSceneryBrushRadius={setSceneryBrushRadius}
              sceneryBuildShape={sceneryBuildShape}
              onChangeSceneryBuildShape={setSceneryBuildShape}
              sceneryBuildMaterial={sceneryBuildMaterial}
              onChangeSceneryBuildMaterial={setSceneryBuildMaterial}
              sceneryBlockAdj={sceneryBlockAdj}
              onChangeSceneryBlockAdj={setSceneryBlockAdj}
              sceneryScatterAssetId={sceneryScatterAssetId}
              onChangeSceneryScatterAssetId={setSceneryScatterAssetId}
              sceneryEraseActive={sceneryEraseActive}
              sceneryEraseLock={sceneryEraseLock}
              onToggleSceneryEraseLock={() => setSceneryEraseLock((v) => !v)}
              onDisarmSceneryBrush={() => {
                setSceneryEraseLock(false);
                setSceneryTool('move');
              }}
            />
            </MaybeMobileDrawer>
          )}
          {!isPreviewMode && !isPhone && <StoryHoverHelpOverlay />}
        </div>

        {/* Full-Width Drag-Resizable Bottom 3-Track Timeline & Curve Editor (auto-tucked while sculpting scenery) */}
        {!isPreviewMode && !isPhone && timelineTucked ? (
          <div className="shrink-0 ml-2 sm:ml-2.5 h-8 px-3 rounded-xl bg-[#E7ECE5] dark:bg-[#141715] border border-[#BAC4BB] dark:border-[#2C352F] flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  stopAudioScrubGrain();
                  setSeamLoopWindow(null);
                  setIsPreviewingStoryboardShot(false);
                  setViewportPreviewSource('main');
                  if (!isPlaying && playhead >= 0.99) setPlayhead(0);
                  setIsPlaying((p) => !p);
                }}
                className="px-2 py-0.5 rounded-md bg-[#5A8770] text-[#F4F7F4] border border-[#3F6351] hover:bg-[#4F7963] text-[10px] font-bold flex items-center gap-1"
                title={isPlaying ? 'Pause' : 'Play'}
              >
                {isPlaying ? <Pause size={11} /> : <Play size={11} />}
                <span>{isPlaying ? 'Pause' : 'Play'}</span>
              </button>
              <span className="text-[11px] font-mono font-bold text-[#856A28] dark:text-[#DEC37E]">
                {formatFrameTimecode(playhead, sceneState.duration, sceneState.fps ?? 30)}
              </span>
              <span className="text-[11px] text-slate-600 dark:text-[#8E9D92]">
                Timeline tucked while shaping scenery
              </span>
            </div>
            <button
              type="button"
              onClick={() => setTimelineTucked(false)}
              className="px-2.5 py-0.5 rounded-md bg-[#D3DDD1] dark:bg-[#1E2420] border border-[#BAC4BB] dark:border-[#2C352F] text-[10px] font-bold text-slate-800 dark:text-[#E2EAE4] hover:border-[#5A8770] flex items-center gap-1"
            >
              <ChevronUp size={12} />
              Show Timeline
            </button>
          </div>
        ) : !isPreviewMode && (
          <div className={isPhone || isPreviewMode ? 'contents' : 'shrink-0 pl-2 sm:pl-2.5'}>
          <MaybeMobileTimelineDock
            enabled={isPhone}
            open={mobileTimelineOpen}
            onToggleOpen={() => setMobileTimelineOpen((v) => !v)}
            isPlaying={isPlaying}
            playhead={playhead}
            durationSec={sceneState.duration}
            fps={sceneState.fps ?? 30}
            onTogglePlay={() => {
              stopAudioScrubGrain();
              setSeamLoopWindow(null);
              setIsPreviewingStoryboardShot(false);
              setViewportPreviewSource('main');
              if (!isPlaying && playhead >= 0.99) setPlayhead(0);
              setIsPlaying((p) => !p);
            }}
            onScrub={(t) => {
              setSeamLoopWindow(null);
              setIsPreviewingStoryboardShot(false);
              setViewportPreviewSource('main');
              setIsPlaying(false);
              setPlayhead(t);
              if (audioScrubEnabled) {
                playStoryAudioScrubGrain(sceneState, t);
              }
            }}
          >
          <StoryTimeline
            isPhoneViewport={isPhone}
            sceneState={sceneState}
            selectedIds={selectedIds}
            activeCharacter={activeCharacter}
            modifyContext={modifyContext}
            seamLoopWindow={seamLoopWindow}
            onToggleSeamLoop={(seam) => {
              stopAudioScrubGrain();
              setIsPreviewingStoryboardShot(false);
              setViewportPreviewSource('main');
              if (seamLoopWindow?.seamId === seam.seamId) {
                setSeamLoopWindow(null);
                setIsPlaying(false);
                return;
              }
              const dur = Math.max(0.5, sceneState.duration);
              const halfNorm = Math.min(0.45, Math.max(0.015, 0.4 / dur));
              const startNorm = clampNum(seam.seamNorm - halfNorm, 0, 0.98);
              const endNorm = clampNum(seam.seamNorm + halfNorm, startNorm + 0.02, 1);
              setSeamLoopWindow({
                seamId: seam.seamId,
                seamNorm: seam.seamNorm,
                startNorm,
                endNorm,
                speed: 0.35,
                label: seam.label,
              });
              playheadRef.current = startNorm;
              setPlayhead(startNorm);
              setIsPlaying(true);
            }}
            onCycleSeamLoopSpeed={() => {
              setSeamLoopWindow((prev) => {
                if (!prev) return null;
                const nextSpeed = prev.speed < 0.25 ? 0.5 : prev.speed < 0.45 ? 0.2 : 0.35;
                return { ...prev, speed: nextSpeed };
              });
            }}
            onClearSeamLoop={() => {
              setSeamLoopWindow(null);
              setIsPlaying(false);
            }}
            isPlaying={isPlaying}
            isPlayingAllMovie={isPlayingAllMovie}
            playhead={playhead}
            isRecording={isRecording}
            recordCountdown={recordCountdown}
            useCountdown={useCountdown}
            onToggleUseCountdown={() => setUseCountdown((u) => !u)}
            onToggleRecord={handleToggleRecord}
            canUndo={store.canUndo}
            canRedo={store.canRedo}
            undoLabel={store.undoLabel}
            redoLabel={store.redoLabel}
            onUndo={handleStoryUndo}
            onRedo={handleStoryRedo}
            onTogglePlay={() => {
              stopAudioScrubGrain();
              setSeamLoopWindow(null);
              setIsPreviewingStoryboardShot(false);
              setViewportPreviewSource('main');
              setIsPlayingAllMovie(false);
              if (!isPlaying && playhead >= 0.99) setPlayhead(0);
              setIsPlaying((p) => !p);
            }}
            onTogglePlayAllMovie={() => {
              stopAudioScrubGrain();
              setSeamLoopWindow(null);
              setIsPreviewingStoryboardShot(false);
              setViewportPreviewSource('main');
              if (isPlaying && isPlayingAllMovie) {
                setIsPlaying(false);
                setIsPlayingAllMovie(false);
              } else {
                if (playhead >= 0.99) setPlayhead(0);
                setIsPlayingAllMovie(true);
                setIsPlaying(true);
              }
            }}
            onStop={() => {
              stopAudioScrubGrain();
              setSeamLoopWindow(null);
              setIsPreviewingStoryboardShot(false);
              setViewportPreviewSource('main');
              setIsPlaying(false);
              setIsPlayingAllMovie(false);
              setIsRecording(false);
              setPlayhead(0);
            }}
            onScrub={(t) => {
              setSeamLoopWindow(null);
              setIsPreviewingStoryboardShot(false);
              setViewportPreviewSource('main');
              setIsPlaying(false);
              setPlayhead(t);
              if (
                modifyContext?.kind === 'viseme' &&
                !modifyContext.chipId &&
                sceneState.items.some(
                  (it) => (it.speechClips && it.speechClips.length > 0) || Boolean(it.dialogueText?.trim())
                )
              ) {
                const targetId = modifyContext.characterId ?? activeCharacter?.id;
                setModifyContext(targetId ? { kind: 'sceneItem', itemId: targetId } : null);
              }
              if (audioScrubEnabled) {
                playStoryAudioScrubGrain(sceneState, t);
              }
            }}
            onToggleLoop={() =>
              updateStoryScene((prev) => ({ ...prev, loop: !prev.loop }), { label: 'Toggle Loop' })
            }
            onChangeFps={(fps: StoryFps) =>
              updateStoryScene((prev) => ({ ...prev, fps }), { label: 'Change FPS' })
            }
            onToggleAutoKey={() =>
              updateStoryScene((prev) => ({ ...prev, autoKey: !prev.autoKey }), {
                label: 'Toggle Auto-Key',
              })
            }
            onChangeDuration={(dur) =>
              updateStoryScene((prev) => ({ ...prev, duration: dur }), {
                label: 'Change Duration',
                coalesceKey: 'story:duration',
              })
            }
            onChangeZoom={(timelineZoom) =>
              updateStoryScene((prev) => ({ ...prev, timelineZoom }), false)
            }
            onUpdateVisibleTracks={(timelineVisibleTracks) =>
              updateStoryScene((prev) => ({ ...prev, timelineVisibleTracks }), false)
            }
            onSelectTimelineTarget={handleSelectTimelineTarget}
            onAddKeyframeForSelected={handleAddKeyframeForSelected}
            onMoveKeyframe={handleMoveKeyframe}
            onToggleHoldKeyframe={handleToggleHoldKeyframe}
            onDuplicateKeyframe={handleDuplicateKeyframe}
            onDeleteKeyframe={handleDeleteKeyframe}
            onUpdateMotionStep={handleUpdateMotionStep}
            onSplitMotionStep={handleSplitMotionStep}
            onDuplicateMotionStep={handleDuplicateMotionStep}
            onDeleteMotionStep={handleDeleteMotionStep}
            onBatchDeleteTimelineTargets={handleBatchDeleteTimelineTargets}
            onPasteTimelineClipboard={handlePasteTimelineClipboard}
            onBatchMoveTimelineTargets={handleBatchMoveTimelineTargets}
            onUpdateSceneItem={handleUpdateSceneItem}
            onDeleteSceneItem={(id) => handleDeleteSceneEntity(id, 'sceneItem')}
            onDuplicateAudioClip={handleDuplicateAudioClip}
            onAddCameraLookCue={handleAddCameraLookCue}
            onSelectActiveCamera={handleSelectActiveCamera}
            cameraPoseDirty={cameraPoseDirty}
            onMoveCameraLookCue={handleMoveCameraLookCue}
            onDeleteCameraLookCue={handleDeleteCameraLookCue}
            onAddBeatAtPlayhead={handleAddBeatAtPlayhead}
            onJumpToBeat={handleJumpToBeat}
            onMoveBeat={handleMoveBeat}
            onSmoothRecordedPath={() => {
              const target =
                selectedIds
                  .map((id) => sceneState.items.find((i) => i.id === id))
                  .find((i) => i && i.kind !== 'audio') ?? activeCharacter;
              if (target) {
                handleSmoothItemPath(target.id, sceneState.smoothPathStrength ?? 0.35);
              }
            }}
            onUpdateLayerKeyframes={handleUpdateLayerKeyframes}
            audioScrubEnabled={audioScrubEnabled}
            onToggleAudioScrub={() => {
              setAudioScrubEnabled((prev) => {
                if (prev) stopAudioScrubGrain();
                return !prev;
              });
            }}
            onMoveSpeechClip={handleMoveSpeechClip}
            onDeleteSpeechClip={handleDeleteSpeechClip}
            onUpdateSpeechClipWords={handleUpdateSpeechClipWords}
            onGenerateSpeechClipReactions={handleGenerateSpeechClipReactions}
            onSelectTimelinePhoneme={handleSelectTimelinePhoneme}
            storyWorlds={storyWorldsMeta.worlds}
            activeStoryWorldId={storyWorldsMeta.activeWorldId}
            onSwitchStoryWorld={(id) => handleSwitchStoryWorld(id)}
            onChangeTimelineWorldFilter={(mode) =>
              updateStoryScene((prev) => ({ ...prev, timelineWorldFilter: mode }), false)
            }
            onAddWorldCutAtPlayhead={(id) => handleAddWorldCutAtPlayhead(id)}
            onToggleWorldCutTransition={handleToggleWorldCutTransition}
            onMoveWorldCut={handleMoveWorldCut}
            onDeleteWorldCut={handleDeleteWorldCut}
          />
          </MaybeMobileTimelineDock>
          </div>
        )}

        {/* Floating Fullscreen Play Show Controls */}
        {isPreviewMode && (
          <div
            className={
              isPhone
                ? 'pointer-events-none fixed inset-x-0 top-[max(0.75rem,env(safe-area-inset-top))] z-[60] pl-[max(1rem,env(safe-area-inset-left))] pr-[max(1rem,env(safe-area-inset-right))] flex items-center justify-between'
                : 'pointer-events-none fixed inset-x-0 top-3 z-[60] px-4 flex items-center justify-between'
            }
          >
            <div className="pointer-events-auto px-3 py-1.5 rounded-xl bg-[#E7ECE5]/92 dark:bg-[#111412]/90 border border-[#BAC4BB] dark:border-[#2C352F] backdrop-blur-sm flex items-center gap-2 text-xs font-mono font-bold text-[#856A28] dark:text-[#DEC37E] shadow-lg">
              <button
                type="button"
                onClick={() => {
                  if (!isPlaying && playhead >= 0.99) setPlayhead(0);
                  setIsPlaying((p) => !p);
                }}
                className="p-1.5 rounded-lg bg-[#5A8770] text-[#F4F7F4] border border-[#3F6351] hover:bg-[#4F7963]"
                title={isPlaying ? 'Pause' : 'Play'}
              >
                {isPlaying ? <Pause size={12} /> : <Play size={12} fill="currentColor" />}
              </button>
              <span>
                {formatFrameTimecode(playhead, sceneState.duration, sceneState.fps ?? 30)}
              </span>
            </div>

            <button
              type="button"
              onClick={handleTogglePreviewMode}
              className="pointer-events-auto px-3.5 py-1.5 rounded-xl bg-[#DEC37E] text-[#1B1D19] border border-[#9B854B]/75 dark:border-[#2C332D] text-xs font-extrabold uppercase tracking-wide inline-flex items-center gap-1.5 shadow-xl hover:bg-[#E5CC8D]"
            >
              <X size={13} strokeWidth={2.8} />
              <span>Edit (Esc)</span>
            </button>
          </div>
        )}

        {/* Core Performance Motion Chart Loader Modal */}
        {showMotionChartModal && (
          <div
            className="fixed inset-0 z-[70] bg-black/75 flex items-center justify-center p-3 sm:p-4"
            onClick={() => setShowMotionChartModal(false)}
          >
            <div
              className="w-full max-w-6xl h-[86dvh] rounded-2xl bg-white dark:bg-[#171A23] border border-slate-200 dark:border-white/[0.1] shadow-2xl p-5 flex flex-col overflow-hidden"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex justify-end -mb-1 shrink-0">
                <button
                  type="button"
                  aria-label="Close Core Motion Chart"
                  onClick={() => setShowMotionChartModal(false)}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/[0.06]"
                >
                  <X size={16} />
                </button>
              </div>
              <div className="flex-1 min-h-0">
                <CoreMotionChartLoader
                  store={store}
                  onCloseHost={() => setShowMotionChartModal(false)}
                  onOpenFullVisualBrowser={() => {
                    setShowMotionChartModal(false);
                    setShowFullMotionBrowser(true);
                  }}
                />
              </div>
            </div>
          </div>
        )}

        {/* Full-Page Bird's-Eye Visual Motion Library & Sorter */}
        {showFullMotionBrowser && (
          <MotionBrowserPanel
            projectName={currentProject?.name ?? 'Story'}
            customLibrary={currentProject?.customMotionLibrary ?? []}
            savedSequences={currentProject?.motionSequences ?? []}
            builtInChains={[]}
            builtInPresetsOverride={nativeStoryLibrary}
            activePresetId={
              modifyContext?.kind === 'asset' && modifyContext.asset.kind === 'animation'
                ? modifyContext.asset.preset.id
                : null
            }
            activeSlot={activeCharacter?.animSlot ?? 'idle'}
            assignLabel={activeStoryboardShot ? 'Use on Shot' : 'Add to Timeline'}
            chainLabel="Timeline"
            importLabel="Bulk Import / Chart"
            onPreviewPreset={(preset) => {
              const badge = resolveAnimationFormatBadge(preset);
              setModifyContext({
                kind: 'asset',
                asset: {
                  kind: 'animation',
                  id: `anim_${preset.id}`,
                  name: preset.name,
                  subtitle: `${preset.duration.toFixed(1)}s · ${preset.slot}`,
                  preset,
                  formatBadge: badge,
                  imported: badge !== 'NATIVE',
                },
              });
            }}
            onAssignPreset={(preset) => {
              const badge = resolveAnimationFormatBadge(preset);
              if (activeStoryboardShot) {
                const isNative = badge === 'NATIVE';
                const nativeMotionId = isNative
                  ? STORY_MOTION_PRESETS.find((m) => m.slot === preset.slot)?.id
                  : undefined;
                const dur = Math.min(
                  12,
                  Math.max(0.5, Number((preset.duration || 2.0).toFixed(2)))
                );
                updateStoryScene((prev) => {
                  const curDraft = prev.storyboardDraft ?? { scriptText: '', shots: [] };
                  return {
                    ...prev,
                    storyboardDraft: {
                      ...curDraft,
                      shots: curDraft.shots.map((s) => {
                        if (s.id !== activeStoryboardShot.id) return s;
                        const baseActions =
                          s.actions && s.actions.length > 0
                            ? s.actions
                            : [
                                {
                                  id: `cap_${uid()}`,
                                  motionPresetId: s.motionPresetId,
                                  durationSec: s.durationSec,
                                  speed: s.motionSpeed,
                                  walkDirection: s.walkDirection ?? 'forward',
                                  walkStyle: s.walkStyle ?? 'casual',
                                  autoSyncWalkPace: s.autoSyncWalkPace !== false,
                                },
                              ];
                        const nextActions = baseActions.map((a, idx) =>
                          idx === 0
                            ? {
                                ...a,
                                ...(nativeMotionId ? { motionPresetId: nativeMotionId } : {}),
                                customMotionPresetId: isNative ? undefined : preset.id,
                                durationSec: dur,
                              }
                            : a
                        );
                        return {
                          ...s,
                          ...(nativeMotionId ? { motionPresetId: nativeMotionId } : {}),
                          customMotionPresetId: isNative ? undefined : preset.id,
                          actions: nextActions,
                        };
                      }),
                    },
                  };
                });
              } else {
                handleAddAssetToScene({
                  kind: 'animation',
                  id: `anim_${preset.id}`,
                  name: preset.name,
                  subtitle: `${preset.duration.toFixed(1)}s · ${preset.slot}`,
                  preset,
                  formatBadge: badge,
                  imported: badge !== 'NATIVE',
                });
              }
            }}
            onAddPresetToChain={(preset) => {
              const badge = resolveAnimationFormatBadge(preset);
              handleAddAssetToScene({
                kind: 'animation',
                id: `anim_${preset.id}`,
                name: preset.name,
                subtitle: `${preset.duration.toFixed(1)}s · ${preset.slot}`,
                preset,
                formatBadge: badge,
                imported: badge !== 'NATIVE',
              });
            }}
            onDeletePreset={(presetId) => {
              void store.deleteUniversalMotionPreset(
                presetId,
                activeCharacter?.actorTarget ?? {
                  kind: 'standardHumanoid',
                  category: 'hero',
                  label: 'Standard Humanoid',
                }
              );
            }}
            onUpdatePresetMeta={(presetId, patch) => {
              store.updateMotionPresetMeta(presetId, patch);
            }}
            onAiSortAll={async () => {
              const lib = currentProject?.customMotionLibrary ?? [];
              if (lib.length === 0) return;
              const { presets } = await sortMotionLibraryWithAi(lib);
              const normalized = presets.map((p) => {
                const cc = inferUnifiedCoreCategory(p);
                return {
                  ...p,
                  coreCategory: cc,
                  category: mapCoreCategoryToLegacyCategory(cc),
                };
              });
              store.importMotionPresetsBulk(normalized);
            }}
            onOpenBulkImport={() => {
              setShowFullMotionBrowser(false);
              setShowMotionChartModal(true);
            }}
            onImportMotionPack={(presets, sequences) => {
              store.importMotionPresetsBulk(presets, sequences);
            }}
            onLoadSequence={() => {}}
            onDeleteSequence={(seqId) => store.deleteMotionSequence(seqId)}
            onClose={() => setShowFullMotionBrowser(false)}
          />
        )}
      </div>
    </div>
    </StoryToolHelpProvider>
  );
};
