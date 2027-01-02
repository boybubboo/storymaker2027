import React, { useMemo, useState } from 'react';
import {
  BookmarkPlus,
  Box,
  Bug,
  Camera,
  CameraOff,
  Check,
  ChevronDown,
  ChevronRight,
  Download,
  Eye,
  EyeOff,
  Feather,
  Fish,
  Flag,
  Focus,
  FolderOpen,
  Footprints,
  Home,
  Lightbulb,
  LightbulbOff,
  Link2,
  Loader2,
  Lock,
  Map as MapIcon,
  MapPin,
  Mountain,
  Plus,
  RotateCcw,
  Scissors,
  Search,
  Sparkles,
  Square,
  Sun,
  Trash2,
  TreePine,
  Unlock,
  User,
  Video,
  Wind,
} from 'lucide-react';
import type {
  GameLevel,
  StoryAttachJoint,
  StoryBeatMarker,
  StoryLeftTab,
  StoryLightKind,
  StoryLightRole,
  StorySavedSetPreset,
  StorySceneItem,
  StorySceneState,
  StoryWorldLocation,
} from '../../../types/maker';
import {
  findLightByRole,
  getLightKindLabel,
  getLightRoleLabel,
  inferLightRole,
} from '../storyLightHelpers';
import { doesBelongToWorld, getActiveWorldId, getPrimaryWorldId } from '../storyWorldLocations';
import {
  getHeroSetPiecesFromLevel,
  toggleHiddenScatterId,
  updateLivingSceneControls,
  useLivingSceneControls,
  useLivingSceneSnapshot,
} from '../../../three/island/livingSceneControls';
import { getStoryFxControlGroup } from '../../../data/storyFxCatalog';
import {
  EMBOSSED_TAB_BASE,
  EMBOSSED_TAB_DARK,
  EMBOSSED_TAB_DARKER,
  EMBOSSED_TAB_GREEN,
  EMBOSSED_TAB_YELLOW,
} from '../../world/DrawnWorldIcons';
import {
  formatFrameTimecode,
  STORY_ATTACH_JOINTS,
  type StoryModifyContext,
} from '../storyHelpers';
import { buildCameraTimelineSpans } from '../storyCameraTimeline';
import type { AssetCategoryTab } from './StoryLeftShared';

type SceneFilterKind = 'all' | 'character' | 'prop' | 'living' | 'fx' | 'light' | 'camera';

export interface StoryLeftSceneTabProps {
  sceneState: StorySceneState;
  currentLevel?: GameLevel | null;
  selectedIds: string[];
  modifyContext: StoryModifyContext;
  onChangeTab: (tab: StoryLeftTab) => void;
  onChangeAssetTab: (tab: AssetCategoryTab) => void;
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
  onAddBeatAtPlayhead: () => void;
  onJumpToBeat: (beat: StoryBeatMarker) => void;
  onSelectBeat: (beatId: string) => void;
  savedSets?: StorySavedSetPreset[];
  onSaveStorySet?: (name: string) => void;
  onLoadStorySet?: (setId: string, clearAnimation?: boolean) => void;
  onDeleteStorySet?: (setId: string) => void;
  onResetAnimationKeepSet?: () => void;
  onToggleSoloLight?: (lightId: string) => void;
  storyWorlds?: StoryWorldLocation[];
  activeStoryWorldId?: string;
  onSwitchStoryWorld?: (worldId: string) => void;
  onOpenWorldCreator?: (mode: 'editActive' | 'createNew') => void;
  onDeleteStoryWorld?: (worldId: string) => void;
  onAddWorldCutAtPlayhead?: (transition?: 'cut' | 'dissolve') => void;
  onResetNigelHome?: () => void;
}

export const StoryLeftSceneTab: React.FC<StoryLeftSceneTabProps> = ({
  sceneState,
  currentLevel = null,
  selectedIds,
  modifyContext,
  onChangeTab,
  onChangeAssetTab,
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
  onAddBeatAtPlayhead,
  onJumpToBeat,
  onSelectBeat,
  savedSets = [],
  onSaveStorySet,
  onLoadStorySet,
  onDeleteStorySet,
  onResetAnimationKeepSet,
  onToggleSoloLight,
  storyWorlds = [],
  activeStoryWorldId,
  onSwitchStoryWorld,
  onOpenWorldCreator,
  onDeleteStoryWorld,
  onAddWorldCutAtPlayhead,
  onResetNigelHome,
}) => {
  const [cutTransitionMode, setCutTransitionMode] = useState<'cut' | 'dissolve'>('cut');
  const [sceneFilter, setSceneFilter] = useState<SceneFilterKind>('all');
  const [sceneSearch, setSceneSearch] = useState('');
  const [downloadingCharId, setDownloadingCharId] = useState<string | null>(null);
  const [downloadedCharId, setDownloadedCharId] = useState<string | null>(null);
  const [dragPropId, setDragPropId] = useState<string | null>(null);
  const [dropCharId, setDropCharId] = useState<string | null>(null);
  const [setsOpen, setSetsOpen] = useState(true);
  const [newSetName, setNewSetName] = useState('');
  const livingCtrl = useLivingSceneControls();
  const livingSnap = useLivingSceneSnapshot();

  const primaryWorldId = getPrimaryWorldId(sceneState) ?? storyWorlds[0]?.id;
  const resolvedActiveWorldId =
    activeStoryWorldId ?? getActiveWorldId(sceneState) ?? storyWorlds[0]?.id;
  const activeWorldObj =
    storyWorlds.find((w) => w.id === resolvedActiveWorldId) ?? storyWorlds[0] ?? null;

  const sceneQ = sceneSearch.trim().toLowerCase();
  const heroSetPieces = useMemo(
    () =>
      getHeroSetPiecesFromLevel(currentLevel).filter(
        (sp) => !sceneQ || sp.label.toLowerCase().includes(sceneQ) || sp.sub.toLowerCase().includes(sceneQ)
      ),
    [currentLevel, sceneQ]
  );
  const showFishRow =
    livingSnap.fishCount > 0 && (!sceneQ || 'brook fish swimming pond river stream'.includes(sceneQ));
  const showDragonflyRow =
    livingSnap.dragonflyCount > 0 && (!sceneQ || 'dragonflies dragonfly water insects'.includes(sceneQ));
  const showBirdRow =
    livingSnap.birdCount > 0 && (!sceneQ || 'birds flock sky wildlife'.includes(sceneQ));
  const livingFxItems = useMemo(
    () =>
      sceneState.items.filter((i) => {
        if (i.kind !== 'fx') return false;
        if (!doesBelongToWorld(i.worldId, resolvedActiveWorldId, primaryWorldId)) return false;
        const isWildlifeFx = (i.fxLayers ?? []).some(
          (l) => getStoryFxControlGroup(l.config.preset) === 'wildlife'
        );
        if (!isWildlifeFx) return false;
        return !sceneQ || i.name.toLowerCase().includes(sceneQ);
      }),
    [sceneState.items, sceneQ, resolvedActiveWorldId, primaryWorldId]
  );
  const showWindRow =
    !sceneQ || 'wind breeze gusts atmosphere storm calm'.includes(sceneQ);
  const livingCount =
    1 +
    (livingSnap.fishCount > 0 ? 1 : 0) +
    (livingSnap.dragonflyCount > 0 ? 1 : 0) +
    (livingSnap.birdCount > 0 ? 1 : 0) +
    livingFxItems.length +
    heroSetPieces.length;
  const characters = useMemo(
    () =>
      sceneState.items.filter(
        (i) =>
          i.kind === 'character' &&
          (!sceneQ || i.name.toLowerCase().includes(sceneQ))
      ),
    [sceneState.items, sceneQ]
  );

  const props = useMemo(
    () =>
      sceneState.items.filter(
        (i) =>
          i.kind === 'object' &&
          doesBelongToWorld(i.worldId, resolvedActiveWorldId, primaryWorldId) &&
          (!sceneQ || i.name.toLowerCase().includes(sceneQ))
      ),
    [sceneState.items, sceneQ, resolvedActiveWorldId, primaryWorldId]
  );

  const unattachedProps = useMemo(
    () => props.filter((p) => !p.parentItemId),
    [props]
  );

  const fxItems = useMemo(
    () =>
      sceneState.items.filter(
        (i) =>
          i.kind === 'fx' &&
          doesBelongToWorld(i.worldId, resolvedActiveWorldId, primaryWorldId) &&
          (!sceneQ || i.name.toLowerCase().includes(sceneQ))
      ),
    [sceneState.items, sceneQ, resolvedActiveWorldId, primaryWorldId]
  );

  const unattachedFxItems = useMemo(
    () => fxItems.filter((f) => !f.parentItemId),
    [fxItems]
  );

  const faunaItems = useMemo(
    () =>
      sceneState.items.filter(
        (i) =>
          i.kind === 'fauna' &&
          doesBelongToWorld(i.worldId, resolvedActiveWorldId, primaryWorldId) &&
          (!sceneQ || i.name.toLowerCase().includes(sceneQ))
      ),
    [sceneState.items, sceneQ, resolvedActiveWorldId, primaryWorldId]
  );

  const attachableTargets = useMemo(
    () =>
      sceneState.items.filter(
        (i) =>
          i.kind === 'character' ||
          (i.kind === 'object' &&
            doesBelongToWorld(i.worldId, resolvedActiveWorldId, primaryWorldId))
      ),
    [sceneState.items, resolvedActiveWorldId, primaryWorldId]
  );

  const lights = useMemo(
    () =>
      (sceneState.lights ?? []).filter(
        (l) =>
          doesBelongToWorld(l.worldId, resolvedActiveWorldId, primaryWorldId) &&
          (!sceneQ || l.name.toLowerCase().includes(sceneQ))
      ),
    [sceneState.lights, sceneQ, resolvedActiveWorldId, primaryWorldId]
  );

  const lightShafts = useMemo(
    () =>
      (sceneState.lightShafts ?? []).filter(
        (s) =>
          doesBelongToWorld(s.worldId, resolvedActiveWorldId, primaryWorldId) &&
          (!sceneQ || s.name.toLowerCase().includes(sceneQ))
      ),
    [sceneState.lightShafts, sceneQ, resolvedActiveWorldId, primaryWorldId]
  );

  const cameras = useMemo(
    () =>
      sceneState.cameras.filter(
        (c) =>
          doesBelongToWorld(c.worldId, resolvedActiveWorldId, primaryWorldId) &&
          (!sceneQ || c.name.toLowerCase().includes(sceneQ))
      ),
    [sceneState.cameras, sceneQ, resolvedActiveWorldId, primaryWorldId]
  );

  const cameraShotStatus = useMemo(() => {
    const map = new Map<string, string>();
    const cueCounts = new Map<string, number>();
    const moveCounts = new Map<string, number>();

    for (const cue of sceneState.cameraLookCues ?? []) {
      if (cue.kind === 'camera' && cue.cameraId) {
        cueCounts.set(cue.cameraId, (cueCounts.get(cue.cameraId) ?? 0) + 1);
      }
    }

    const { spans } = buildCameraTimelineSpans(
      sceneState.cameraLookCues,
      sceneState.cameras
    );
    for (const span of spans) {
      if (span.isMoving) {
        moveCounts.set(span.cameraId, (moveCounts.get(span.cameraId) ?? 0) + 1);
      }
    }

    for (const cam of sceneState.cameras) {
      const cues = cueCounts.get(cam.id) ?? 0;
      const moves = moveCounts.get(cam.id) ?? 0;
      if (cues === 0) {
        map.set(cam.id, 'Not keyed yet');
      } else if (moves > 0) {
        map.set(cam.id, `Keyed · ${moves} move${moves === 1 ? '' : 's'}`);
      } else {
        map.set(cam.id, cues > 1 ? `Keyed · Static (${cues} keys)` : 'Keyed · Static');
      }
    }
    return map;
  }, [sceneState.cameraLookCues, sceneState.cameras]);

  const renderItemRow = (
    id: string,
    kind: 'sceneItem' | 'light' | 'lightShaft' | 'camera',
    label: string,
    sub: string,
    icon: React.ReactNode,
    visible: boolean,
    locked: boolean,
    opts?: {
      indented?: boolean;
      canDelete?: boolean;
      isCharacterDropTarget?: boolean;
      propItem?: StorySceneItem;
      camIsLive?: boolean;
      onCamView?: () => void;
      isSolo?: boolean;
      onToggleSolo?: () => void;
      extraActions?: React.ReactNode;
    }
  ) => {
    const isSelected = selectedIds.includes(id);
    const isDropOver = opts?.isCharacterDropTarget && dropCharId === id;
    const isLiveCam = Boolean(opts?.camIsLive);

    return (
      <div
        key={id}
        draggable={Boolean(opts?.propItem)}
        onDragStart={(e) => {
          if (!opts?.propItem) return;
          setDragPropId(opts.propItem.id);
          e.dataTransfer.setData('text/plain', opts.propItem.id);
          e.dataTransfer.effectAllowed = 'move';
        }}
        onDragEnd={() => {
          setDragPropId(null);
          setDropCharId(null);
        }}
        onDragOver={(e) => {
          if (!opts?.isCharacterDropTarget || !dragPropId) return;
          e.preventDefault();
          setDropCharId(id);
        }}
        onDragLeave={() => {
          if (dropCharId === id) setDropCharId(null);
        }}
        onDrop={(e) => {
          if (!opts?.isCharacterDropTarget || !dragPropId) return;
          e.preventDefault();
          onAttachPropToParent(dragPropId, id, 'rightHand');
          setDragPropId(null);
          setDropCharId(null);
        }}
        onClick={() => onSelectAndFocus(id, kind)}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') onSelectAndFocus(id, kind);
        }}
        className={`group px-2.5 py-2 rounded-xl border flex items-center gap-2 cursor-pointer transition-colors ${
          opts?.indented ? 'ml-5' : ''
        } ${
          isDropOver
            ? 'bg-[#5A8770]/22 border-[#5A8770]'
            : isLiveCam && isSelected
            ? 'bg-[#6398B5]/18 border-[#6398B5] shadow-[inset_3px_0_0_#6398B5] text-slate-900 dark:text-[#ECEFEA]'
            : isLiveCam
            ? 'bg-[#6398B5]/12 border-[#6398B5]/80 shadow-[inset_3px_0_0_#6398B5] text-slate-900 dark:text-[#ECEFEA]'
            : isSelected
            ? 'bg-[#DEC37E]/18 border-[#DEC37E] text-slate-900 dark:text-[#ECEFEA]'
            : 'bg-[#E7ECE5]/80 dark:bg-[#161A17] border-[#BAC4BB] dark:border-[#2C352F] hover:border-[#DEC37E]/65'
        }`}
      >
        <span
          className={`shrink-0 ${
            isLiveCam ? 'text-[#3F6B82] dark:text-[#6398B5]' : 'text-[#856A28] dark:text-[#DEC37E]'
          }`}
        >
          {icon}
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5 min-w-0">
            <span className="text-xs font-extrabold truncate leading-tight text-slate-900 dark:text-[#ECEFEA]">
              {label}
            </span>
            {isLiveCam && (
              <span className="inline-flex items-center gap-1 px-1.5 py-[1px] rounded-full bg-[#6398B5]/20 border border-[#6398B5]/70 text-[10px] font-extrabold uppercase tracking-wider text-[#3F6B82] dark:text-[#8EB6CD] shrink-0">
                <span className="w-1.5 h-1.5 rounded-full bg-[#6398B5]" />
                Live
              </span>
            )}
          </div>
          <div
            className={`text-[11px] font-medium truncate leading-tight ${
              isLiveCam ? 'text-[#3F6B82] dark:text-[#8EB6CD]' : 'text-slate-600 dark:text-[#9AA39C]'
            }`}
          >
            {sub}
          </div>
        </div>

        <div className="flex items-center gap-0.5 shrink-0">
          {opts?.extraActions}
          {opts?.onCamView && !isLiveCam && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                opts.onCamView?.();
              }}
              className="px-2 py-0.5 rounded-md text-[10px] font-extrabold uppercase border mr-0.5 bg-[#DCE3DA] dark:bg-[#191E1B] text-slate-700 dark:text-[#CDD4CE] border-[#BAC4BB] dark:border-[#2C352F] hover:border-[#6398B5] hover:text-[#3F6B82] dark:hover:text-[#8EB6CD]"
            >
              View
            </button>
          )}
          {opts?.onToggleSolo && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                opts.onToggleSolo?.();
              }}
              title={opts.isSolo ? `Exit solo on ${label}` : `Solo ${label} (mute all other lights)`}
              aria-label={opts.isSolo ? `Exit solo on ${label}` : `Solo ${label}`}
              className={`px-1.5 py-0.5 rounded-md text-[10px] font-extrabold uppercase border mr-0.5 ${
                opts.isSolo
                  ? 'bg-[#DEC37E] text-[#1A160B] border-[#B69A54]'
                  : 'bg-[#DCE3DA] dark:bg-[#191E1B] text-slate-700 dark:text-[#CDD4CE] border-[#BAC4BB] dark:border-[#2C352F] hover:border-[#DEC37E]'
              }`}
            >
              S
            </button>
          )}
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onSelectAndFocus(id, kind, true);
            }}
            title={`Frame ${label} in camera view`}
            aria-label={`Frame ${label} in camera view`}
            className="p-1 rounded-md text-slate-500 dark:text-[#9AA39C] hover:text-[#DEC37E]"
          >
            <Focus size={13} />
          </button>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onToggleVisibility(id, kind);
            }}
            title={
              kind === 'camera'
                ? visible
                  ? 'Hide camera icon in viewport'
                  : 'Show camera icon in viewport'
                : visible
                ? 'Hide'
                : 'Show'
            }
            aria-label={visible ? `Hide ${label}` : `Show ${label}`}
            className="p-1 rounded-md text-slate-500 dark:text-[#9AA39C] hover:text-[#DEC37E]"
          >
            {visible ? <Eye size={13} /> : <EyeOff size={13} className="opacity-45" />}
          </button>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onToggleLock(id, kind);
            }}
            title={locked ? 'Unlock' : 'Lock transform'}
            aria-label={locked ? `Unlock ${label}` : `Lock ${label}`}
            className={`p-1 rounded-md transition-colors ${
              locked
                ? 'text-[#DEC37E]'
                : 'text-slate-500 dark:text-[#9AA39C] hover:text-[#DEC37E]'
            }`}
          >
            {locked ? <Lock size={13} /> : <Unlock size={13} className="opacity-65" />}
          </button>
          {opts?.canDelete !== false && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onDeleteSceneEntity(id, kind);
              }}
              title={`Delete ${label}`}
              aria-label={`Delete ${label}`}
              className="p-1 rounded-md text-slate-500 dark:text-[#9AA39C] hover:text-[#B4535A]"
            >
              <Trash2 size={13} />
            </button>
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-3.5">
      {/* World / Setting Switcher Card */}
      {storyWorlds.length > 0 && (
        <div className="p-2.5 rounded-xl border bg-[#EBF0E9] dark:bg-[#161A17] border-[#BAC4BB] dark:border-[#2C352F] shadow-[inset_0_1px_0_rgba(255,255,255,0.5),0_2px_4px_rgba(0,0,0,0.1)] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.06),0_3px_6px_rgba(0,0,0,0.38)] space-y-2">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 min-w-0">
              <span
                className="w-2.5 h-2.5 rounded-full shrink-0 border border-black/20"
                style={{ backgroundColor: activeWorldObj?.accentColor ?? '#5A8770' }}
              />
              <span className="text-[10px] font-black uppercase tracking-[0.07em] text-slate-600 dark:text-[#9AA89F] truncate">
                Setting / World
              </span>
            </div>
            {storyWorlds.length > 1 && (
              <span className="text-[9.5px] font-bold tabular-nums text-[#3D6A54] dark:text-[#96C7AC]">
                {storyWorlds.length} saved
              </span>
            )}
          </div>

          <div className="flex items-center gap-1.5">
            <select
              value={resolvedActiveWorldId ?? ''}
              onChange={(e) => {
                if (e.target.value && onSwitchStoryWorld) {
                  onSwitchStoryWorld(e.target.value);
                }
              }}
              aria-label="Active Story World Setting"
              className="flex-1 min-w-0 h-8 px-2 rounded-lg text-xs font-bold bg-[#F7F9F6] dark:bg-[#0F1311] text-slate-900 dark:text-[#ECEFEA] border border-[#BAC4BB] dark:border-[#323C35] focus:outline-none focus:border-[#DEC37E]"
            >
              {storyWorlds.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.name} ({w.worldRadius * 2}m)
                </option>
              ))}
            </select>

            {onOpenWorldCreator && (
              <button
                type="button"
                onClick={() => onOpenWorldCreator('editActive')}
                title="Open Bird's-Eye 2D Map of this setting"
                className={`h-8 px-2 rounded-lg text-[10.5px] inline-flex items-center gap-1 shrink-0 ${EMBOSSED_TAB_BASE} ${EMBOSSED_TAB_DARK}`}
              >
                <MapIcon size={13} />
                <span>2D</span>
              </button>
            )}

            {onOpenWorldCreator && (
              <button
                type="button"
                onClick={() => onOpenWorldCreator('createNew')}
                title="Paint & add a new world setting to this Story"
                className={`h-8 px-2 rounded-lg text-[10.5px] inline-flex items-center gap-1 shrink-0 ${EMBOSSED_TAB_BASE} ${EMBOSSED_TAB_GREEN}`}
              >
                <Plus size={13} strokeWidth={2.5} />
                <span>New</span>
              </button>
            )}
          </div>

          <div className="flex items-center justify-between gap-1.5 pt-0.5 flex-wrap">
            {onResetNigelHome && (
              <button
                type="button"
                onClick={onResetNigelHome}
                title="Ground and snap Nigel directly to his home spot beside his mossy glade log"
                className={`h-7 px-2 rounded-lg text-[10px] inline-flex items-center gap-1 ${EMBOSSED_TAB_BASE} ${EMBOSSED_TAB_YELLOW}`}
              >
                <Sparkles size={11} strokeWidth={2.4} />
                <span>Nigel Home</span>
              </button>
            )}
            {storyWorlds.length > 1 && onAddWorldCutAtPlayhead && (
              <div className="flex-1 flex items-center gap-1 min-w-[150px]">
                <button
                  type="button"
                  onClick={() => onAddWorldCutAtPlayhead(cutTransitionMode)}
                  title={`Mark a ${cutTransitionMode === 'dissolve' ? 'dissolve' : 'cut'} to this world at the timeline playhead`}
                  className={`flex-1 h-7 px-2 rounded-lg text-[10px] inline-flex items-center justify-center gap-1.5 ${EMBOSSED_TAB_BASE} ${EMBOSSED_TAB_DARKER}`}
                >
                  <Scissors size={11} />
                  <span>{cutTransitionMode === 'dissolve' ? 'Dissolve @ Playhead' : 'Cut @ Playhead'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setCutTransitionMode((m) => (m === 'cut' ? 'dissolve' : 'cut'))}
                  title={cutTransitionMode === 'cut' ? 'Mode: Instant Cut (click for Soft Dissolve)' : 'Mode: Soft Dissolve (click for Instant Cut)'}
                  className={`h-7 px-1.5 rounded-lg text-[9px] font-black uppercase tracking-wider shrink-0 transition-colors ${
                    cutTransitionMode === 'dissolve'
                      ? 'bg-[#DEC37E]/25 text-[#DEC37E] border border-[#DEC37E]/40'
                      : 'bg-black/10 dark:bg-white/10 text-slate-600 dark:text-[#BAC4BE] border border-[#BAC4BB] dark:border-[#2C352F]'
                  }`}
                >
                  {cutTransitionMode === 'dissolve' ? 'Fade' : 'Cut'}
                </button>
              </div>
            )}
            {storyWorlds.length > 1 && onDeleteStoryWorld && activeWorldObj && (
              <button
                type="button"
                onClick={() => onDeleteStoryWorld(activeWorldObj.id)}
                title={`Remove "${activeWorldObj.name}" from this Story`}
                className="h-7 px-2 rounded-lg text-[10px] font-bold text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 border border-transparent hover:border-rose-500/30 inline-flex items-center justify-center"
              >
                <Trash2 size={12} />
              </button>
            )}
          </div>
        </div>
      )}

      {/* Search & Filter */}
      <div className="space-y-2">
        <div className="relative">
          <Search
            size={14}
            className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-500 dark:text-[#9AA39C]"
          />
          <input
            type="text"
            value={sceneSearch}
            onChange={(e) => setSceneSearch(e.target.value)}
            placeholder="Filter scene items..."
            className="w-full pl-8 pr-3 py-1.5 rounded-xl bg-[#F3F5F2] dark:bg-[#0E110F] border border-[#BAC4BB] dark:border-[#2C352F] text-xs font-semibold text-slate-900 dark:text-[#ECEFEA] placeholder:text-slate-400 dark:placeholder:text-[#7E8881] focus:outline-none focus:border-[#DEC37E]"
          />
        </div>

        <div className="flex items-center gap-1 overflow-x-auto [scrollbar-width:none]">
          {(
            [
              { id: 'all', label: 'All' },
              { id: 'character', label: 'Characters' },
              { id: 'prop', label: 'Props' },
              { id: 'living', label: livingCount > 0 ? `Living (${livingCount})` : 'Living' },
              { id: 'fx', label: `FX (${fxItems.length})` },
              { id: 'light', label: 'Lights' },
              { id: 'camera', label: 'Cameras' },
            ] as const
          ).map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setSceneFilter(f.id)}
              className={`px-2 py-1 rounded-lg text-[10px] font-extrabold whitespace-nowrap shrink-0 ${EMBOSSED_TAB_BASE} ${
                sceneFilter === f.id ? EMBOSSED_TAB_YELLOW : EMBOSSED_TAB_DARKER
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>

      {/* Living Creatures, Atmosphere Wind, FX Wildlife & One-Off Hero Set Pieces (select to tune on the right!) */}
      {(sceneFilter === 'all' || sceneFilter === 'living') &&
        (showWindRow ||
          showFishRow ||
          showDragonflyRow ||
          showBirdRow ||
          livingFxItems.length > 0 ||
          heroSetPieces.length > 0 ||
          sceneFilter === 'living') && (
          <section className="space-y-1.5">
            <div className="flex items-center justify-between px-0.5">
              <span className="text-xs font-display font-extrabold uppercase tracking-wider text-[#2D4F3E] dark:text-[#8BB59D]">
                Living &amp; Set Pieces ({livingCount})
              </span>
              <span className="text-[9.5px] font-bold text-slate-500 dark:text-[#8F9A93]">
                Select to tune →
              </span>
            </div>

            {!showWindRow &&
            !showFishRow &&
            !showDragonflyRow &&
            !showBirdRow &&
            livingFxItems.length === 0 &&
            heroSetPieces.length === 0 ? (
              <div className="px-3 py-2.5 rounded-xl bg-[#DCE3DA]/55 dark:bg-[#0E110F] border border-dashed border-[#BAC4BB] dark:border-[#2C352F] text-[11px] text-slate-600 dark:text-[#9AA39C]">
                No matching living elements found.
              </div>
            ) : (
              <div className="space-y-1.5">
                {showWindRow && (() => {
                  const isSel =
                    modifyContext?.kind === 'livingElement' && modifyContext.element === 'wind';
                  const windPct = Math.round(livingCtrl.windStrength * 100);
                  const windMood =
                    livingCtrl.windStrength <= 0.25
                      ? 'calm'
                      : livingCtrl.windStrength <= 0.6
                      ? 'breeze'
                      : livingCtrl.windStrength <= 1.05
                      ? 'blustery'
                      : 'storm';
                  return (
                    <div
                      role="button"
                      tabIndex={0}
                      onClick={() => onSelectLivingElement?.({ element: 'wind' })}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          onSelectLivingElement?.({ element: 'wind' });
                        }
                      }}
                      className={`px-2.5 py-2 rounded-xl border flex items-center gap-2 cursor-pointer transition-colors ${
                        isSel
                          ? 'bg-[#DEC37E]/18 border-[#DEC37E] text-slate-900 dark:text-[#ECEFEA]'
                          : 'bg-[#E7ECE5]/80 dark:bg-[#161A17] border-[#BAC4BB] dark:border-[#2C352F] hover:border-[#DEC37E]/65'
                      }`}
                    >
                      <span
                        className={`shrink-0 ${
                          livingCtrl.windEnabled
                            ? 'text-[#3F6B82] dark:text-[#8BB59D]'
                            : 'text-slate-400 dark:text-[#66706A]'
                        }`}
                      >
                        <Wind size={14} />
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="text-xs font-extrabold truncate text-slate-900 dark:text-[#ECEFEA]">
                          Scene Wind
                        </div>
                        <div className="text-[10px] text-slate-600 dark:text-[#9AA39C] truncate">
                          {livingCtrl.windEnabled
                            ? `On · ${windPct}% ${windMood}`
                            : 'Off · still'}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          updateLivingSceneControls({ windEnabled: !livingCtrl.windEnabled });
                        }}
                        title={
                          livingCtrl.windEnabled
                            ? 'Switch wind off for complete stillness'
                            : 'Switch scene wind back on'
                        }
                        className={`px-2 py-1 rounded-lg text-[9.5px] font-extrabold shrink-0 ${EMBOSSED_TAB_BASE} ${
                          livingCtrl.windEnabled ? EMBOSSED_TAB_GREEN : EMBOSSED_TAB_DARK
                        }`}
                      >
                        {livingCtrl.windEnabled ? 'On' : 'Off'}
                      </button>
                    </div>
                  );
                })()}

                {showFishRow && (() => {
                  const isSel =
                    modifyContext?.kind === 'livingElement' && modifyContext.element === 'fish';
                  return (
                    <div
                      role="button"
                      tabIndex={0}
                      onClick={() => onSelectLivingElement?.({ element: 'fish' })}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          onSelectLivingElement?.({ element: 'fish' });
                        }
                      }}
                      className={`px-2.5 py-2 rounded-xl border flex items-center gap-2 cursor-pointer transition-colors ${
                        isSel
                          ? 'bg-[#DEC37E]/18 border-[#DEC37E] text-slate-900 dark:text-[#ECEFEA]'
                          : 'bg-[#E7ECE5]/80 dark:bg-[#161A17] border-[#BAC4BB] dark:border-[#2C352F] hover:border-[#DEC37E]/65'
                      }`}
                    >
                      <span className="text-[#3F6B82] dark:text-[#78B5C9] shrink-0">
                        <Fish size={14} />
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="text-xs font-extrabold truncate text-slate-900 dark:text-[#ECEFEA]">
                          Brook Fish
                        </div>
                        <div className="text-[10px] text-slate-600 dark:text-[#9AA39C] truncate">
                          {livingSnap.fishCount} swimming · {livingCtrl.fishSpeed.toFixed(1)}× speed · {livingCtrl.fishSize.toFixed(1)}× size
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          window.dispatchEvent(new CustomEvent('storymaker:toss-fish-food'));
                        }}
                        title="Toss crumbs into the brook (shortcut: B)"
                        className={`px-2 py-1 rounded-lg text-[9.5px] font-extrabold shrink-0 ${EMBOSSED_TAB_BASE} ${EMBOSSED_TAB_GREEN}`}
                      >
                        Feed
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          updateLivingSceneControls({ fishVisible: !livingCtrl.fishVisible });
                        }}
                        title={livingCtrl.fishVisible ? 'Hide brook fish' : 'Show brook fish'}
                        className="p-1 rounded-md text-slate-600 dark:text-[#9AA39C] hover:text-slate-900 dark:hover:text-[#ECEFEA] shrink-0"
                      >
                        {livingCtrl.fishVisible ? <Eye size={13} /> : <EyeOff size={13} />}
                      </button>
                    </div>
                  );
                })()}

                {showDragonflyRow && (() => {
                  const isSel =
                    modifyContext?.kind === 'livingElement' &&
                    modifyContext.element === 'dragonflies';
                  return (
                    <div
                      role="button"
                      tabIndex={0}
                      onClick={() => onSelectLivingElement?.({ element: 'dragonflies' })}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          onSelectLivingElement?.({ element: 'dragonflies' });
                        }
                      }}
                      className={`px-2.5 py-2 rounded-xl border flex items-center gap-2 cursor-pointer transition-colors ${
                        isSel
                          ? 'bg-[#DEC37E]/18 border-[#DEC37E] text-slate-900 dark:text-[#ECEFEA]'
                          : 'bg-[#E7ECE5]/80 dark:bg-[#161A17] border-[#BAC4BB] dark:border-[#2C352F] hover:border-[#DEC37E]/65'
                      }`}
                    >
                      <span className="text-[#5A8770] dark:text-[#8BB59D] shrink-0">
                        <Bug size={14} />
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="text-xs font-extrabold truncate text-slate-900 dark:text-[#ECEFEA]">
                          Water Dragonflies
                        </div>
                        <div className="text-[10px] text-slate-600 dark:text-[#9AA39C] truncate">
                          {livingSnap.dragonflyCount} hovering · {livingCtrl.dragonflySize.toFixed(1)}× size · {livingCtrl.dragonflySpread.toFixed(1)}× spread
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          updateLivingSceneControls({
                            dragonfliesVisible: !livingCtrl.dragonfliesVisible,
                          });
                        }}
                        title={
                          livingCtrl.dragonfliesVisible ? 'Hide dragonflies' : 'Show dragonflies'
                        }
                        className="p-1 rounded-md text-slate-600 dark:text-[#9AA39C] hover:text-slate-900 dark:hover:text-[#ECEFEA] shrink-0"
                      >
                        {livingCtrl.dragonfliesVisible ? <Eye size={13} /> : <EyeOff size={13} />}
                      </button>
                    </div>
                  );
                })()}

                {showBirdRow && (() => {
                  const isSel =
                    modifyContext?.kind === 'livingElement' && modifyContext.element === 'birds';
                  return (
                    <div
                      role="button"
                      tabIndex={0}
                      onClick={() => onSelectLivingElement?.({ element: 'birds' })}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          onSelectLivingElement?.({ element: 'birds' });
                        }
                      }}
                      className={`px-2.5 py-2 rounded-xl border flex items-center gap-2 cursor-pointer transition-colors ${
                        isSel
                          ? 'bg-[#DEC37E]/18 border-[#DEC37E] text-slate-900 dark:text-[#ECEFEA]'
                          : 'bg-[#E7ECE5]/80 dark:bg-[#161A17] border-[#BAC4BB] dark:border-[#2C352F] hover:border-[#DEC37E]/65'
                      }`}
                    >
                      <span className="text-[#856A28] dark:text-[#DEC37E] shrink-0">
                        <Feather size={14} />
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="text-xs font-extrabold truncate text-slate-900 dark:text-[#ECEFEA]">
                          Sky Birds
                        </div>
                        <div className="text-[10px] text-slate-600 dark:text-[#9AA39C] truncate">
                          {livingSnap.birdCount} soaring · {livingCtrl.birdSpeed.toFixed(1)}× speed · {livingCtrl.birdSize.toFixed(1)}× size
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          updateLivingSceneControls({ birdsVisible: !livingCtrl.birdsVisible });
                        }}
                        title={livingCtrl.birdsVisible ? 'Hide birds' : 'Show birds'}
                        className="p-1 rounded-md text-slate-600 dark:text-[#9AA39C] hover:text-slate-900 dark:hover:text-[#ECEFEA] shrink-0"
                      >
                        {livingCtrl.birdsVisible ? <Eye size={13} /> : <EyeOff size={13} />}
                      </button>
                    </div>
                  );
                })()}

                {/* Placed FX Wildlife Emitters (Butterflies, Bees, Fireflies, FX Dragonflies, FX Birds) */}
                {livingFxItems.map((fxItem) => {
                  const isSel = selectedIds.includes(fxItem.id);
                  const mainLayer = fxItem.fxLayers?.[0];
                  const subText = mainLayer
                    ? `FX · ${mainLayer.config.critterCount} critters · ${mainLayer.config.roamRadius.toFixed(1)}m spread`
                    : 'FX Wildlife Emitter';
                  return (
                    <div
                      key={fxItem.id}
                      role="button"
                      tabIndex={0}
                      onClick={() => onSelectAndFocus(fxItem.id, 'sceneItem')}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          onSelectAndFocus(fxItem.id, 'sceneItem');
                        }
                      }}
                      className={`px-2.5 py-2 rounded-xl border flex items-center gap-2 cursor-pointer transition-colors ${
                        isSel
                          ? 'bg-[#DEC37E]/18 border-[#DEC37E] text-slate-900 dark:text-[#ECEFEA]'
                          : 'bg-[#E7ECE5]/80 dark:bg-[#161A17] border-[#BAC4BB] dark:border-[#2C352F] hover:border-[#DEC37E]/65'
                      }`}
                    >
                      <span
                        className="shrink-0"
                        style={{ color: fxItem.fxAccentHex ?? '#F3C454' }}
                      >
                        <Sparkles size={14} />
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="text-xs font-extrabold truncate text-slate-900 dark:text-[#ECEFEA]">
                          {fxItem.name}
                        </div>
                        <div className="text-[10px] text-slate-600 dark:text-[#9AA39C] truncate">
                          {subText}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onToggleVisibility(fxItem.id, 'sceneItem');
                        }}
                        title={fxItem.visible ? `Hide ${fxItem.name}` : `Show ${fxItem.name}`}
                        className="p-1 rounded-md text-slate-600 dark:text-[#9AA39C] hover:text-slate-900 dark:hover:text-[#ECEFEA] shrink-0"
                      >
                        {fxItem.visible ? <Eye size={13} /> : <EyeOff size={13} />}
                      </button>
                    </div>
                  );
                })}

                {heroSetPieces.map((sp) => {
                  const isHidden = livingCtrl.hiddenScatterIds.includes(sp.id);
                  const isSel =
                    modifyContext?.kind === 'livingElement' &&
                    modifyContext.element === 'heroSetPiece' &&
                    modifyContext.id === sp.id;
                  return (
                    <div
                      key={sp.id}
                      role="button"
                      tabIndex={0}
                      onClick={() =>
                        onSelectLivingElement?.({
                          element: 'heroSetPiece',
                          id: sp.id,
                          label: sp.label,
                          sub: sp.sub,
                          x: sp.x,
                          z: sp.z,
                        })
                      }
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          onSelectLivingElement?.({
                            element: 'heroSetPiece',
                            id: sp.id,
                            label: sp.label,
                            sub: sp.sub,
                            x: sp.x,
                            z: sp.z,
                          });
                        }
                      }}
                      className={`px-2.5 py-2 rounded-xl border flex items-center gap-2 cursor-pointer transition-colors ${
                        isSel
                          ? 'bg-[#DEC37E]/18 border-[#DEC37E] text-slate-900 dark:text-[#ECEFEA]'
                          : 'bg-[#E7ECE5]/80 dark:bg-[#161A17] border-[#BAC4BB] dark:border-[#2C352F] hover:border-[#DEC37E]/65'
                      }`}
                    >
                      <span className="text-[#856A28] dark:text-[#DEC37E] shrink-0">
                        {sp.kind === 'log' ? (
                          <TreePine size={14} />
                        ) : sp.kind === 'rock' ? (
                          <Mountain size={14} />
                        ) : (
                          <Box size={14} />
                        )}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="text-xs font-extrabold truncate text-slate-900 dark:text-[#ECEFEA]">
                          {sp.label}
                        </div>
                        <div className="text-[10px] text-slate-600 dark:text-[#9AA39C] truncate">
                          {sp.sub}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          window.dispatchEvent(
                            new CustomEvent('storymaker:focus-world-point', {
                              detail: { x: sp.x, z: sp.z, radius: 2.2 },
                            })
                          );
                        }}
                        title={`Frame camera on ${sp.label}`}
                        className="p-1 rounded-md text-slate-600 dark:text-[#9AA39C] hover:text-slate-900 dark:hover:text-[#ECEFEA] shrink-0"
                      >
                        <Focus size={13} />
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          toggleHiddenScatterId(sp.id);
                        }}
                        title={isHidden ? `Show ${sp.label}` : `Hide ${sp.label}`}
                        className="p-1 rounded-md text-slate-600 dark:text-[#9AA39C] hover:text-slate-900 dark:hover:text-[#ECEFEA] shrink-0"
                      >
                        {isHidden ? <EyeOff size={13} /> : <Eye size={13} />}
                      </button>
                      {onDeleteHeroSetPiece && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onDeleteHeroSetPiece(sp.id, sp.label);
                          }}
                          title={`Delete ${sp.label}`}
                          aria-label={`Delete ${sp.label}`}
                          className="p-1 rounded-md text-slate-500 dark:text-[#9AA39C] hover:text-[#B4535A] shrink-0"
                        >
                          <Trash2 size={13} />
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        )}

      {/* Characters + Attached Children */}
      {(sceneFilter === 'all' || sceneFilter === 'character') && (
        <section className="space-y-1.5">
          <div className="flex items-center justify-between px-0.5">
            <span className="text-xs font-display font-extrabold uppercase tracking-wider text-[#856A28] dark:text-[#DEC37E]">
              Characters ({characters.length})
            </span>
            <button
              type="button"
              onClick={() => {
                onChangeTab('assets');
                onChangeAssetTab('character');
              }}
              className="text-[11px] font-extrabold text-[#2D4F3E] dark:text-[#8BB59D] hover:underline"
            >
              + Add
            </button>
          </div>

          {characters.length === 0 ? (
            <div className="p-2.5 rounded-xl bg-[#DCE3DA]/55 dark:bg-[#0E110F] border border-dashed border-[#BAC4BB] dark:border-[#2C352F] text-xs text-slate-600 dark:text-[#9AA39C]">
              No characters in scene. Add one from ASSETS.
            </div>
          ) : (
            <div className="space-y-1.5">
              {characters.map((char) => {
                const children = sceneState.items.filter(
                  (p) =>
                    (p.kind === 'object' || p.kind === 'fx') &&
                    p.parentItemId === char.id &&
                    (!sceneQ || p.name.toLowerCase().includes(sceneQ))
                );
                const canDownloadChar = Boolean(onDownloadCharacter && char.customAssetId);
                const isDownloadingThis = downloadingCharId === char.id;
                const isDownloadedThis = downloadedCharId === char.id;
                return (
                  <div key={char.id} className="space-y-1">
                    {renderItemRow(
                      char.id,
                      'sceneItem',
                      char.name,
                      `Motion: ${char.animSlot} · ${children.length} attached`,
                      <User size={14} />,
                      char.visible,
                      Boolean(char.locked),
                      {
                        isCharacterDropTarget: true,
                        extraActions: canDownloadChar ? (
                          <button
                            type="button"
                            disabled={isDownloadingThis}
                            onClick={async (e) => {
                              e.stopPropagation();
                              if (!onDownloadCharacter || isDownloadingThis) return;
                              setDownloadingCharId(char.id);
                              try {
                                const saved = await onDownloadCharacter(char.id);
                                if (saved) {
                                  setDownloadedCharId(char.id);
                                  window.setTimeout(() => {
                                    setDownloadedCharId((cur) => (cur === char.id ? null : cur));
                                  }, 2200);
                                }
                              } finally {
                                setDownloadingCharId((cur) => (cur === char.id ? null : cur));
                              }
                            }}
                            title={`Save & download ${char.name} locally as a complete .character.zip package with all modifications`}
                            aria-label={`Download complete character ${char.name}`}
                            className="px-1.5 py-0.5 mr-0.5 rounded-md bg-[#F3C454] hover:bg-[#F7D275] active:scale-95 text-[#171C18] border border-[#856A28] inline-flex items-center gap-0.5 text-[10px] font-black shadow-sm transition-all disabled:opacity-60"
                          >
                            {isDownloadingThis ? (
                              <Loader2 size={11} className="animate-spin" />
                            ) : isDownloadedThis ? (
                              <Check size={11} />
                            ) : (
                              <Download size={11} />
                            )}
                            <span>{isDownloadedThis ? 'Saved' : 'Save'}</span>
                          </button>
                        ) : undefined,
                      }
                    )}
                    {children.map((child) => {
                      const jointLabel =
                        STORY_ATTACH_JOINTS.find((j) => j.id === (child.attachJoint ?? 'root'))
                          ?.label ?? 'Root';
                      return renderItemRow(
                        child.id,
                        'sceneItem',
                        child.name,
                        child.kind === 'fx'
                          ? `FX · Attached to ${jointLabel}`
                          : `Attached to ${jointLabel}`,
                        child.kind === 'fx' ? (
                          <Sparkles size={13} style={{ color: child.fxAccentHex ?? '#F3C454' }} />
                        ) : (
                          <Link2 size={13} />
                        ),
                        child.visible,
                        Boolean(child.locked),
                        { indented: true, propItem: child }
                      );
                    })}
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* Props */}
      {(sceneFilter === 'all' || sceneFilter === 'prop') && (
        <section className="space-y-1.5">
          <div className="flex items-center justify-between px-0.5">
            <span className="text-xs font-display font-extrabold uppercase tracking-wider text-[#856A28] dark:text-[#DEC37E]">
              Props ({sceneFilter === 'prop' ? props.length : unattachedProps.length})
            </span>
            <button
              type="button"
              onClick={() => {
                onChangeTab('assets');
                onChangeAssetTab('prop');
              }}
              className="text-[11px] font-extrabold text-[#2D4F3E] dark:text-[#8BB59D] hover:underline"
            >
              + Add
            </button>
          </div>

          {(sceneFilter === 'prop' ? props : unattachedProps).length === 0 ? (
            <div className="p-2.5 rounded-xl bg-[#DCE3DA]/55 dark:bg-[#0E110F] border border-dashed border-[#BAC4BB] dark:border-[#2C352F] text-xs text-slate-600 dark:text-[#9AA39C]">
              Drag props onto a character row above to attach, or add props from ASSETS.
            </div>
          ) : (
            <div className="space-y-1.5">
              {(sceneFilter === 'prop' ? props : unattachedProps).map((prop) => {
                const parentChar = prop.parentItemId
                  ? sceneState.items.find((c) => c.id === prop.parentItemId)
                  : null;
                return (
                  <div key={prop.id} className="space-y-1">
                    {renderItemRow(
                      prop.id,
                      'sceneItem',
                      prop.name,
                      parentChar ? `Attached: ${parentChar.name}` : prop.subtitle ?? 'Scene Prop',
                      <Box size={14} />,
                      prop.visible,
                      Boolean(prop.locked),
                      { propItem: prop }
                    )}
                    {sceneState.items.some((i) => i.kind === 'character') && (
                      <div className="pl-2 pr-1 flex items-center gap-1.5 text-[11px]">
                        <span className="text-slate-600 dark:text-[#9AA39C] font-semibold shrink-0">
                          Attach To:
                        </span>
                        <select
                          aria-label={`Attach ${prop.name} to parent`}
                          value={prop.parentItemId ?? ''}
                          onChange={(e) => {
                            const nextParent = e.target.value || null;
                            onAttachPropToParent(
                              prop.id,
                              nextParent,
                              nextParent ? prop.attachJoint ?? 'rightHand' : 'root'
                            );
                          }}
                          className="flex-1 min-w-0 px-2 py-1 rounded-lg bg-[#F3F5F2] dark:bg-[#0E110F] border border-[#BAC4BB] dark:border-[#2C352F] text-[11px] font-bold text-slate-900 dark:text-[#ECEFEA] focus:outline-none focus:border-[#DEC37E]"
                        >
                          <option value="">World Ground (None)</option>
                          {sceneState.items
                            .filter((i) => i.kind === 'character')
                            .map((c) => (
                              <option key={c.id} value={c.id}>
                                {c.name}
                              </option>
                            ))}
                        </select>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* Woodland Fauna */}
      {sceneFilter === 'all' && faunaItems.length > 0 && (
        <section className="space-y-1.5">
          <div className="flex items-center justify-between px-0.5">
            <span className="text-xs font-display font-extrabold uppercase tracking-wider text-[#2D7A52] dark:text-[#7CD6A5]">
              Fauna ({faunaItems.length})
            </span>
            <button
              type="button"
              onClick={() => {
                onChangeTab('assets');
                onChangeAssetTab('fauna');
              }}
              className="text-[11px] font-extrabold text-[#2D4F3E] dark:text-[#8BB59D] hover:underline"
            >
              + Add Fauna
            </button>
          </div>
          <div className="space-y-1.5">
            {faunaItems.map((fi) => {
              const cat = fi.fauna?.category ?? 'land';
              const beh = fi.fauna?.behavior ?? 'wander';
              const cnt = fi.fauna?.count ?? 1;
              return renderItemRow(
                fi.id,
                'sceneItem',
                fi.name,
                `${cnt > 1 ? `${cnt}× · ` : ''}${beh}`,
                cat === 'insects' ? (
                  <Bug size={14} className="text-[#8AB852]" />
                ) : cat === 'birds' ? (
                  <Feather size={14} className="text-[#78B5C9]" />
                ) : cat === 'water' ? (
                  <Fish size={14} className="text-[#5EA4B8]" />
                ) : (
                  <Footprints size={14} className="text-[#D4A45E]" />
                ),
                fi.visible,
                Boolean(fi.locked),
                { propItem: fi }
              );
            })}
          </div>
        </section>
      )}

      {/* Particle FX */}
      {(sceneFilter === 'all' || sceneFilter === 'fx') && (
        <section className="space-y-1.5">
          <div className="flex items-center justify-between px-0.5">
            <span className="text-xs font-display font-extrabold uppercase tracking-wider text-[#856A28] dark:text-[#DEC37E]">
              Particle FX ({sceneFilter === 'fx' ? fxItems.length : unattachedFxItems.length})
            </span>
            <button
              type="button"
              onClick={() => {
                onChangeTab('assets');
                onChangeAssetTab('fx');
              }}
              className="text-[11px] font-extrabold text-[#2D4F3E] dark:text-[#8BB59D] hover:underline"
            >
              + Add FX
            </button>
          </div>

          {(sceneFilter === 'fx' ? fxItems : unattachedFxItems).length === 0 ? (
            <div className="p-2.5 rounded-xl bg-[#DCE3DA]/55 dark:bg-[#0E110F] border border-dashed border-[#BAC4BB] dark:border-[#2C352F] text-xs text-slate-600 dark:text-[#9AA39C]">
              Add fireflies, campfires, steam, birds, or storybook emotes from ASSETS → Particle FX.
            </div>
          ) : (
            <div className="space-y-1.5">
              {(sceneFilter === 'fx' ? fxItems : unattachedFxItems).map((fxItem) => {
                const parentTarget = fxItem.parentItemId
                  ? sceneState.items.find((t) => t.id === fxItem.parentItemId)
                  : null;
                const layerCount = fxItem.fxLayers?.length ?? 1;
                const subText = parentTarget
                  ? `Attached: ${parentTarget.name}`
                  : `${layerCount > 1 ? `${layerCount} layers · ` : ''}${fxItem.subtitle ?? 'Particle FX'}`;
                return (
                  <div key={fxItem.id} className="space-y-1">
                    {renderItemRow(
                      fxItem.id,
                      'sceneItem',
                      fxItem.name,
                      subText,
                      <Sparkles size={14} style={{ color: fxItem.fxAccentHex ?? '#DEC37E' }} />,
                      fxItem.visible,
                      Boolean(fxItem.locked),
                      { propItem: fxItem }
                    )}
                    {attachableTargets.length > 0 && (
                      <div className="pl-2 pr-1 flex items-center gap-1.5 text-[11px]">
                        <span className="text-slate-600 dark:text-[#9AA39C] font-semibold shrink-0">
                          Attach To:
                        </span>
                        <select
                          aria-label={`Attach ${fxItem.name} to character or prop`}
                          value={fxItem.parentItemId ?? ''}
                          onChange={(e) => {
                            const nextParent = e.target.value || null;
                            const targetObj = nextParent
                              ? sceneState.items.find((i) => i.id === nextParent)
                              : null;
                            onAttachPropToParent(
                              fxItem.id,
                              nextParent,
                              nextParent
                                ? targetObj?.kind === 'object'
                                  ? 'root'
                                  : fxItem.attachJoint ?? 'head'
                                : 'root'
                            );
                          }}
                          className="flex-1 min-w-0 px-2 py-1 rounded-lg bg-[#F3F5F2] dark:bg-[#0E110F] border border-[#BAC4BB] dark:border-[#2C352F] text-[11px] font-bold text-slate-900 dark:text-[#ECEFEA] focus:outline-none focus:border-[#DEC37E]"
                        >
                          <option value="">World Space (None)</option>
                          {attachableTargets.map((t) => (
                            <option key={t.id} value={t.id}>
                              {t.kind === 'character' ? `Character: ${t.name}` : `Prop: ${t.name}`}
                            </option>
                          ))}
                        </select>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* Lights */}
      {(sceneFilter === 'all' || sceneFilter === 'light') && (
        <section className="space-y-1.5">
          <div className="flex items-center justify-between gap-1 px-0.5">
            <span className="text-xs font-display font-extrabold uppercase tracking-wider text-[#856A28] dark:text-[#DEC37E]">
              Lights ({lights.length + lightShafts.length})
            </span>
            <div className="flex items-center gap-1.5 shrink-0">
              {sceneState.look.soloLightId && onToggleSoloLight && (
                <button
                  type="button"
                  onClick={() => onToggleSoloLight(sceneState.look.soloLightId!)}
                  className={`px-2 py-0.5 rounded-lg text-[10px] font-extrabold uppercase ${EMBOSSED_TAB_BASE} ${EMBOSSED_TAB_YELLOW}`}
                >
                  Exit Solo
                </button>
              )}
              {onToggleShowLightIcons && (
                <button
                  type="button"
                  onClick={onToggleShowLightIcons}
                  title={
                    sceneState.showLightIcons === false
                      ? 'Show light source icons when selected'
                      : 'Hide all light source icons (keeps lights shining)'
                  }
                  aria-label={
                    sceneState.showLightIcons === false
                      ? 'Show light source icons'
                      : 'Hide light source icons'
                  }
                  className={`px-2 py-0.5 rounded-lg text-[10px] font-extrabold inline-flex items-center gap-1 border transition-colors ${
                    sceneState.showLightIcons === false
                      ? 'bg-[#DEC37E]/20 text-[#856A28] dark:text-[#DEC37E] border-[#DEC37E]'
                      : 'bg-[#E7ECE5] dark:bg-[#191E1B] text-slate-700 dark:text-[#CDD4CE] border-[#BAC4BB] dark:border-[#2C352F] hover:border-[#DEC37E]'
                  }`}
                >
                  {sceneState.showLightIcons === false ? (
                    <>
                      <LightbulbOff size={11} className="text-[#856A28] dark:text-[#DEC37E]" />
                      <span>Icons Off</span>
                    </>
                  ) : (
                    <>
                      <Lightbulb size={11} />
                      <span>Icons</span>
                    </>
                  )}
                </button>
              )}
              {!lights.some((l) => l.kind === 'directional') && (
                <button
                  type="button"
                  onClick={() => onAddLight('directional')}
                  className={`px-2 py-0.5 rounded-lg text-[10px] font-extrabold inline-flex items-center gap-0.5 ${EMBOSSED_TAB_BASE} ${EMBOSSED_TAB_YELLOW}`}
                  title="Add a directional Key Sun Light back into the scene"
                >
                  <Sun size={10} />
                  <span>+ Sun</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => onAddLight()}
                title="Automatically detects the next missing studio role (Key, Rim, Fill, Back)"
                className="text-[11px] font-extrabold text-[#2D4F3E] dark:text-[#8BB59D] hover:underline"
              >
                + Light
              </button>
              {onAddLightShaft && (
                <button
                  type="button"
                  onClick={onAddLightShaft}
                  className="text-[11px] font-extrabold text-[#2D4F3E] dark:text-[#8BB59D] hover:underline"
                  title="Add a movable volumetric light shaft to the scene"
                >
                  + Shaft
                </button>
              )}
            </div>
          </div>
          {onFindOrAddLightRole && (
            <div className="grid grid-cols-4 gap-1 px-0.5">
              {(['key', 'fill', 'rim', 'back'] as const).map((role) => {
                const match = findLightByRole(lights, role, {
                  worldId: resolvedActiveWorldId,
                });
                const isRoleSelected = Boolean(match && selectedIds.includes(match.id));
                const roleLabel = getLightRoleLabel(role);
                return (
                  <button
                    key={role}
                    type="button"
                    onClick={() => onFindOrAddLightRole(role)}
                    title={
                      match
                        ? `Select ${match.name} (${getLightKindLabel(match.kind)})`
                        : `Auto-create ${roleLabel} light for the active character`
                    }
                    className={`py-1 px-1.5 rounded-lg text-[10px] font-extrabold inline-flex items-center justify-center gap-1 ${EMBOSSED_TAB_BASE} ${
                      isRoleSelected
                        ? EMBOSSED_TAB_YELLOW
                        : match
                        ? EMBOSSED_TAB_GREEN
                        : EMBOSSED_TAB_DARK
                    }`}
                  >
                    <span>{match ? roleLabel : `+ ${roleLabel}`}</span>
                  </button>
                );
              })}
            </div>
          )}
          <div className="space-y-1.5">
            {lights.map((l) => {
              const roleLabel = getLightRoleLabel(inferLightRole(l));
              const kindLabel = getLightKindLabel(l.kind);
              const assignedTarget = l.assignedItemId
                ? sceneState.items.find((it) => it.id === l.assignedItemId)
                : null;
              const subText = `${kindLabel} · ${roleLabel} · ${l.intensity.toFixed(1)}${
                assignedTarget ? ` · ${assignedTarget.name}` : ''
              }`;
              const iconNode =
                l.kind === 'directional' ? (
                  <Sun size={14} className="text-[#DEC37E]" />
                ) : l.kind === 'spot' ? (
                  <Focus size={14} style={{ color: l.color }} />
                ) : l.kind === 'panel' ? (
                  <Square size={14} style={{ color: l.color }} />
                ) : (
                  <Lightbulb size={14} style={{ color: l.color }} />
                );
              return renderItemRow(
                l.id,
                'light',
                l.name,
                subText,
                iconNode,
                l.visible,
                Boolean(l.locked),
                {
                  canDelete: lights.length > 1,
                  isSolo: sceneState.look.soloLightId === l.id,
                  onToggleSolo: onToggleSoloLight ? () => onToggleSoloLight(l.id) : undefined,
                }
              );
            })}
            {lightShafts.map((s) => {
              const anchorName = s.anchorItemId
                ? sceneState.items.find((i) => i.id === s.anchorItemId)?.name
                : null;
              const modeLabel =
                s.sourceMode === 'customLine'
                  ? 'Custom Beam'
                  : anchorName
                  ? `Sun · ${anchorName}`
                  : 'Sun Shaft';
              return renderItemRow(
                s.id,
                'lightShaft',
                s.name,
                `${modeLabel} · ${s.intensity.toFixed(1)}`,
                <Sparkles size={14} style={{ color: s.color }} />,
                s.enabled,
                Boolean(s.locked),
                {
                  canDelete: true,
                }
              );
            })}
          </div>
        </section>
      )}

      {/* Cameras */}
      {(sceneFilter === 'all' || sceneFilter === 'camera') && (
        <section className="space-y-1.5">
          <div className="flex items-center justify-between px-0.5">
            <span className="text-xs font-display font-extrabold uppercase tracking-wider text-[#856A28] dark:text-[#DEC37E]">
              Cameras ({cameras.length + 1})
            </span>
            <div className="flex items-center gap-1.5">
              {onToggleShowCameraIcons && (
                <button
                  type="button"
                  onClick={onToggleShowCameraIcons}
                  title={
                    sceneState.showCameraIcons !== true
                      ? 'Show selected camera icon in viewport'
                      : 'Hide camera icons in viewport'
                  }
                  aria-label={
                    sceneState.showCameraIcons !== true
                      ? 'Show selected camera icon in viewport'
                      : 'Hide camera icons in viewport'
                  }
                  className={`px-2 py-0.5 rounded-lg text-[10px] font-extrabold inline-flex items-center gap-1 border transition-colors ${
                    sceneState.showCameraIcons === true
                      ? 'bg-[#DEC37E]/20 text-[#856A28] dark:text-[#DEC37E] border-[#DEC37E]'
                      : 'bg-[#E7ECE5] dark:bg-[#191E1B] text-slate-600 dark:text-[#9AA39C] border-[#BAC4BB] dark:border-[#2C352F] hover:border-[#DEC37E]'
                  }`}
                >
                  {sceneState.showCameraIcons !== true ? (
                    <>
                      <EyeOff size={11} className="opacity-75" />
                      <span>Icons Off</span>
                    </>
                  ) : (
                    <>
                      <Eye size={11} className="text-[#856A28] dark:text-[#DEC37E]" />
                      <span>Icons On</span>
                    </>
                  )}
                </button>
              )}
              <button
                type="button"
                onClick={onAddCamera}
                title="Add new Story Camera at current framing"
                className="px-2 py-0.5 rounded-lg text-[10.5px] font-extrabold inline-flex items-center gap-1 bg-[#5A8770]/18 hover:bg-[#5A8770]/28 border border-[#5A8770]/60 text-[#2D4F3E] dark:text-[#8BB59D] transition-colors"
              >
                <Plus size={11} strokeWidth={2.7} />
                <span>Add Camera</span>
              </button>
            </div>
          </div>

          {onToggleSwitchLiveOnAdd && (
            <button
              type="button"
              role="switch"
              aria-checked={switchLiveOnAdd}
              onClick={onToggleSwitchLiveOnAdd}
              className="w-full px-2.5 py-1.5 rounded-xl bg-[#DCE3DA]/55 dark:bg-[#0E110F] border border-[#BAC4BB] dark:border-[#2C352F] hover:border-[#6398B5]/60 flex items-center justify-between gap-2 transition-colors"
            >
              <span className="text-[11px] font-bold text-slate-700 dark:text-[#CDD4CE]">
                Switch live on add
              </span>
              <span
                className={`relative inline-flex h-4 w-7 shrink-0 items-center rounded-full border transition-colors ${
                  switchLiveOnAdd
                    ? 'bg-[#6398B5] border-[#4A7C98]'
                    : 'bg-[#DCE3DA] dark:bg-[#191E1B] border-[#BAC4BB] dark:border-[#2C352F]'
                }`}
              >
                <span
                  className={`inline-block h-2.5 w-2.5 rounded-full bg-white transition-transform ${
                    switchLiveOnAdd ? 'translate-x-3.5' : 'translate-x-0.5'
                  }`}
                />
              </span>
            </button>
          )}

          {(() => {
            const sc = sceneState.studioCamera;
            const homeCam = sceneState.studioHomeCamera;
            const isStudioMoved = Boolean(
              sc &&
                (Math.hypot(sc.position[0] - 4.8, sc.position[1] - 3.2, sc.position[2] - 6.2) > 0.08 ||
                  Math.hypot(sc.target[0], sc.target[1] - 0.85, sc.target[2]) > 0.08 ||
                  Math.abs((sc.fov ?? 45) - 45) > 0.5)
            );
            const isStudioLive = sceneState.activeCameraId === 'studio';
            return (
              <div
                className={`group/studio w-full rounded-xl border flex items-center justify-between gap-1 transition-colors ${
                  isStudioLive
                    ? 'bg-[#5A8770]/16 border-[#5A8770] shadow-[inset_3px_0_0_#5A8770]'
                    : 'bg-[#E7ECE5]/80 dark:bg-[#161A17] border-[#BAC4BB] dark:border-[#2C352F] hover:border-[#DEC37E]/65'
                }`}
              >
                <button
                  type="button"
                  onClick={() => onSwitchToCamera('studio')}
                  className="flex-1 min-w-0 px-2.5 py-2 flex items-center gap-2 text-left"
                >
                  <Video size={14} className="text-[#5A8770] dark:text-[#8BB59D] shrink-0" />
                  <span className="text-xs font-extrabold truncate text-slate-900 dark:text-[#ECEFEA]">
                    Studio Orbit
                  </span>
                  {isStudioLive && (
                    <span className="inline-flex items-center gap-1 px-1.5 py-[1px] rounded-full bg-[#5A8770]/20 border border-[#5A8770]/70 text-[10px] font-extrabold uppercase tracking-wider text-[#2D4F3E] dark:text-[#8BB59D] shrink-0">
                      <span className="w-1.5 h-1.5 rounded-full bg-[#5A8770]" />
                      Live
                    </span>
                  )}
                </button>
                <div className="flex items-center gap-0.5 pr-1 shrink-0">
                  {homeCam && onGoStudioHome && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onGoStudioHome();
                      }}
                      title="Go to saved Studio Home framing"
                      aria-label="Go to saved Studio Home framing"
                      className="p-1 rounded-lg text-[#8C702D] dark:text-[#DEC37E] hover:bg-black/5 dark:hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#DEC37E]/70 transition-colors shrink-0"
                    >
                      <Home size={12} />
                    </button>
                  )}
                  {isStudioLive && onSetStudioHome && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onSetStudioHome();
                      }}
                      title="Set current Studio Orbit framing as Home"
                      aria-label="Set current Studio Orbit framing as Home"
                      className="p-1 rounded-lg text-slate-600 dark:text-[#C5CDC6] hover:text-slate-950 dark:hover:text-[#DEC37E] hover:bg-black/5 dark:hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#DEC37E]/70 transition-colors shrink-0"
                    >
                      <MapPin size={12} />
                    </button>
                  )}
                  {isStudioMoved && onResetStudioCamera && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onResetStudioCamera();
                      }}
                      title="Reset Studio Orbit to default view"
                      aria-label="Reset Studio Orbit to default view"
                      className="p-1 rounded-lg text-slate-500 dark:text-[#9AA39C] hover:text-slate-900 dark:hover:text-[#DEC37E] hover:bg-black/5 dark:hover:bg-white/10 opacity-0 group-hover/studio:opacity-100 focus-visible:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#DEC37E]/70 transition-opacity duration-150 shrink-0"
                    >
                      <RotateCcw size={12} />
                    </button>
                  )}
                </div>
              </div>
            );
          })()}

          <div className="space-y-1.5">
            {cameras.map((cam) =>
              renderItemRow(
                cam.id,
                'camera',
                cam.name,
                cameraShotStatus.get(cam.id) ?? 'Not keyed yet',
                <Camera size={14} />,
                cam.visible !== false && sceneState.showCameraIcons === true,
                Boolean(cam.locked),
                {
                  canDelete: cameras.length > 1,
                  camIsLive: sceneState.activeCameraId === cam.id,
                  onCamView: () => onSwitchToCamera(cam.id),
                }
              )
            )}
          </div>
        </section>
      )}

      {/* Story Beats / Shot Markers */}
      {sceneFilter === 'all' && (
        <section className="space-y-1.5 pt-2 border-t border-[#BAC4BB]/70 dark:border-[#262E29]">
          <div className="flex items-center justify-between px-0.5">
            <span className="text-xs font-display font-extrabold uppercase tracking-wider text-[#2D4F3E] dark:text-[#8BB59D]">
              Story Beats ({(sceneState.beats ?? []).length})
            </span>
            <button
              type="button"
              onClick={onAddBeatAtPlayhead}
              className="text-[11px] font-extrabold text-[#2D4F3E] dark:text-[#8BB59D] hover:underline"
            >
              + Add Beat
            </button>
          </div>

          {(sceneState.beats ?? []).length === 0 ? (
            <div className="p-2.5 rounded-xl bg-[#DCE3DA]/55 dark:bg-[#0E110F] border border-dashed border-[#BAC4BB] dark:border-[#2C352F] text-xs text-slate-600 dark:text-[#9AA39C]">
              Add Story Beats to mark key moments and jump between shots.
            </div>
          ) : (
            <div className="space-y-1">
              {[...(sceneState.beats ?? [])]
                .sort((a, b) => a.time - b.time)
                .map((beat) => {
                  const isSel =
                    modifyContext?.kind === 'beat' && modifyContext.beatId === beat.id;
                  const camLabel = beat.cameraId
                    ? beat.cameraId === 'studio'
                      ? 'Studio'
                      : sceneState.cameras.find((c) => c.id === beat.cameraId)?.name ?? 'Cam'
                    : null;
                  return (
                    <button
                      key={beat.id}
                      type="button"
                      onClick={() => {
                        onJumpToBeat(beat);
                        onSelectBeat(beat.id);
                      }}
                      className={`w-full px-2.5 py-1.5 rounded-xl border flex items-center justify-between gap-2 text-left transition-colors ${
                        isSel
                          ? 'bg-[#DEC37E]/18 border-[#DEC37E]'
                          : 'bg-[#E7ECE5]/80 dark:bg-[#161A17] border-[#BAC4BB] dark:border-[#2C352F] hover:border-[#5A8770]'
                      }`}
                    >
                      <div className="flex items-center gap-1.5 min-w-0">
                        <Flag size={12} className="text-[#5A8770] dark:text-[#8BB59D] shrink-0" />
                        <span className="text-xs font-extrabold truncate text-slate-900 dark:text-[#ECEFEA]">
                          {beat.name}
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        {camLabel && (
                          <span className="text-[10px] font-bold text-[#3F6B82] dark:text-[#6398B5]">
                            {camLabel}
                          </span>
                        )}
                        <span className="text-[10px] font-mono tabular-nums text-slate-600 dark:text-[#9AA39C]">
                          {formatFrameTimecode(
                            beat.time,
                            sceneState.duration,
                            sceneState.fps ?? 30
                          )}
                        </span>
                      </div>
                    </button>
                  );
                })}
            </div>
          )}
        </section>
      )}

      {/* Reusable Saved Sets & Cast Library */}
      {sceneFilter === 'all' && (onSaveStorySet || onResetAnimationKeepSet) && (
        <section className="space-y-2 pt-2 border-t border-[#BAC4BB]/70 dark:border-[#262E29]">
          <button
            type="button"
            onClick={() => setSetsOpen((o) => !o)}
            className="w-full flex items-center justify-between px-0.5 text-left"
          >
            <span className="inline-flex items-center gap-1.5 text-xs font-display font-extrabold uppercase tracking-wider text-[#856A28] dark:text-[#DEC37E]">
              {setsOpen ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
              <span>Saved Sets ({savedSets.length})</span>
            </span>
          </button>

          {setsOpen && (
            <div className="space-y-2">
              {onSaveStorySet && (
                <div className="flex items-center gap-1.5">
                  <input
                    type="text"
                    value={newSetName}
                    onChange={(e) => setNewSetName(e.target.value)}
                    placeholder="e.g. Forest Glade Set..."
                    className="min-w-0 flex-1 px-2.5 py-1.5 rounded-xl bg-[#F3F5F2] dark:bg-[#0E110F] border border-[#BAC4BB] dark:border-[#2C352F] text-xs font-bold text-slate-900 dark:text-[#ECEFEA] focus:border-[#DEC37E] focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      const trimmed = newSetName.trim() || `Set ${savedSets.length + 1}`;
                      onSaveStorySet(trimmed);
                      setNewSetName('');
                    }}
                    className={`px-2.5 py-1.5 rounded-xl text-[10px] font-extrabold inline-flex items-center gap-1 shrink-0 ${EMBOSSED_TAB_BASE} ${EMBOSSED_TAB_YELLOW}`}
                    title="Snapshot current cast, rigged faces, props, cameras, and lighting"
                  >
                    <BookmarkPlus size={12} />
                    <span>Save Set</span>
                  </button>
                </div>
              )}

              {onResetAnimationKeepSet && (
                <button
                  type="button"
                  onClick={onResetAnimationKeepSet}
                  className={`w-full py-1.5 px-2.5 rounded-xl text-[11px] font-extrabold inline-flex items-center justify-center gap-1.5 ${EMBOSSED_TAB_BASE} ${EMBOSSED_TAB_DARK}`}
                  title="Clear motion clips, keyframes & dialogue for a fresh episode while keeping cast, props, cameras & lights"
                >
                  <RotateCcw size={11} className="text-[#5A8770]" />
                  <span>New Episode (Keep Set, Clear Motion)</span>
                </button>
              )}

              {savedSets.length === 0 ? (
                <div className="p-2.5 rounded-xl bg-[#DCE3DA]/55 dark:bg-[#0E110F] border border-dashed border-[#BAC4BB] dark:border-[#2C352F] text-[11px] text-slate-600 dark:text-[#9AA39C]">
                  Save your stage, rigged cast, cameras, and forest lighting once to reuse across episodes.
                </div>
              ) : (
                <div className="space-y-1.5">
                  {savedSets.map((preset) => {
                    const castCount = preset.items.filter((i) => i.kind === 'character').length;
                    const propCount = preset.items.filter((i) => i.kind === 'object').length;
                    return (
                      <div
                        key={preset.id}
                        className="p-2.5 rounded-2xl bg-[#E7ECE5]/80 dark:bg-[#161A17] border border-[#BAC4BB] dark:border-[#2C352F] space-y-1.5"
                      >
                        <div className="flex items-center gap-2">
                          {preset.thumbnailDataUrl ? (
                            <img
                              src={preset.thumbnailDataUrl}
                              alt={preset.name}
                              className="w-12 h-7 rounded-md object-cover border border-[#BAC4BB] dark:border-[#2C352F] shrink-0"
                            />
                          ) : (
                            <div
                              className="w-12 h-7 rounded-md border border-[#BAC4BB] dark:border-[#2C352F] shrink-0"
                              style={{
                                background: `linear-gradient(135deg, ${preset.look.skyColor}, #5A8770)`,
                              }}
                            />
                          )}
                          <div className="min-w-0 flex-1">
                            <div className="text-xs font-extrabold truncate text-slate-900 dark:text-[#ECEFEA]">
                              {preset.name}
                            </div>
                            <div className="text-[10px] text-slate-600 dark:text-[#9AA39C] truncate">
                              {castCount} cast · {propCount} props · {preset.cameras.length} cams
                            </div>
                          </div>
                          {onDeleteStorySet && (
                            <button
                              type="button"
                              onClick={() => onDeleteStorySet(preset.id)}
                              title="Delete saved set"
                              className="p-1 rounded-md text-slate-500 dark:text-[#9AA39C] hover:text-[#B4535A] shrink-0"
                            >
                              <Trash2 size={12} />
                            </button>
                          )}
                        </div>
                        {onLoadStorySet && (
                          <div className="grid grid-cols-2 gap-1.5">
                            <button
                              type="button"
                              onClick={() => onLoadStorySet(preset.id, false)}
                              className={`py-1.5 px-2 rounded-lg text-[10px] font-extrabold inline-flex items-center justify-center gap-1 ${EMBOSSED_TAB_BASE} ${EMBOSSED_TAB_GREEN}`}
                            >
                              <FolderOpen size={11} />
                              <span>Load Full</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => onLoadStorySet(preset.id, true)}
                              className={`py-1.5 px-2 rounded-lg text-[10px] font-extrabold inline-flex items-center justify-center gap-1 ${EMBOSSED_TAB_BASE} ${EMBOSSED_TAB_DARK}`}
                              title="Load set & cast with a blank timeline for a new episode"
                            >
                              <RotateCcw size={10} />
                              <span>Load Blank Ep</span>
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </section>
      )}
    </div>
  );
};
