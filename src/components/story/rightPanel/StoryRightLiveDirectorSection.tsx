import React, { useMemo, useState } from 'react';
import {
  ArrowRightCircle,
  Check,
  Circle,
  Compass,
  Eye,
  Footprints,
  Gamepad2,
  Gauge,
  Hand,
  Layers,
  Play,
  RotateCcw,
  Save,
  Sparkles,
  Square,
  User,
  Zap,
} from 'lucide-react';
import type {
  StorySceneItem,
  StorySceneState,
  StoryWalkGaitSettings,
} from '../../../types/maker';
import {
  EMBOSSED_TAB_BASE,
  EMBOSSED_TAB_DARK,
  EMBOSSED_TAB_GREEN,
  EMBOSSED_TAB_YELLOW,
} from '../../world/DrawnWorldIcons';
import {
  computeNoSlideMaxGroundSpeed,
  type LiveDirectorConfig,
  type LiveDirectorContextActionKind,
  type LiveDirectorGazeMode,
  type LiveDirectorPassMask,
  type LiveDirectorProximityCandidate,
} from '../storyLiveDirector';
import { STORY_WALK_GAIT_PRESETS } from '../storyWalkGait';
import { SliderNumericPair } from './StoryRightShared';
import { StrideBlendPanel } from './StrideBlendPanel';

export interface LiveDirectorHudSnapshot {
  promptText: string;
  promptAccent: string;
  armedCandidate: LiveDirectorProximityCandidate | null;
  phase: string;
  isSeated: boolean;
  sampleCount: number;
}

export interface StoryRightLiveDirectorSectionProps {
  sceneState: StorySceneState;
  activeCharacter: StorySceneItem | null;
  initialCharacterId?: string;
  config: LiveDirectorConfig;
  countdown: number | null;
  hudSnapshot: LiveDirectorHudSnapshot | null;
  lastTakeSummary?: string | null;
  canUndoTake?: boolean;
  hasNextScene?: boolean;
  onSelectCharacter?: (charId: string) => void;
  onChangeConfig: (patch: Partial<LiveDirectorConfig>) => void;
  onStartRehearse: () => void;
  onStartRecord: () => void;
  onStopLiveDirector: () => void;
  onTriggerAction: (
    action?: LiveDirectorContextActionKind,
    upperBodyOnly?: boolean
  ) => void;
  onUndoLastTake?: () => void;
  onCarryEndPoseToNextScene?: (charId: string) => void;
  onSaveToCharacter?: (charId: string) => void;
}

const FALLBACK_ACTION_OPTIONS: Array<{
  id: LiveDirectorConfig['fallbackSpaceAction'];
  label: string;
}> = [
  { id: 'jump', label: 'Hop / Jump' },
  { id: 'wave', label: 'Friendly Wave' },
  { id: 'talk', label: 'Gesture / Talk' },
  { id: 'sit', label: 'Sit / Stand' },
  { id: 'dance', label: 'Celebrate' },
  { id: 'attack', label: 'Action Strike' },
];

const GAZE_MODES: Array<{ id: LiveDirectorGazeMode; label: string }> = [
  { id: 'pathAhead', label: 'Path Ahead' },
  { id: 'activeProp', label: 'Target Prop' },
  { id: 'camera', label: 'Camera' },
  { id: 'cursor', label: 'Mouse Aim' },
];

export const StoryRightLiveDirectorSection: React.FC<
  StoryRightLiveDirectorSectionProps
> = ({
  sceneState,
  activeCharacter,
  initialCharacterId,
  config,
  countdown,
  hudSnapshot,
  lastTakeSummary,
  canUndoTake = false,
  hasNextScene = false,
  onSelectCharacter,
  onChangeConfig,
  onStartRehearse,
  onStartRecord,
  onStopLiveDirector,
  onTriggerAction,
  onUndoLastTake,
  onCarryEndPoseToNextScene,
  onSaveToCharacter,
}) => {
  const [savedFlash, setSavedFlash] = useState(false);
  const characters = useMemo(
    () => sceneState.items.filter((item) => item.kind === 'character'),
    [sceneState.items]
  );

  const targetChar = useMemo(() => {
    if (activeCharacter && activeCharacter.kind === 'character') return activeCharacter;
    if (initialCharacterId) {
      const found = characters.find((c) => c.id === initialCharacterId);
      if (found) return found;
    }
    return characters[0] ?? null;
  }, [activeCharacter, initialCharacterId, characters]);

  const walkPresets = useMemo(
    () => STORY_WALK_GAIT_PRESETS.filter((p) => p.category === 'walk').slice(0, 6),
    []
  );

  if (!targetChar) {
    return (
      <div className="p-3 rounded-xl bg-[#D1E2CE]/65 dark:bg-[#0F1C14] border-2 border-[#365B43] text-xs text-slate-700 dark:text-[#9CB0A3] leading-relaxed">
        Add a character to the scene to drive them live with arrow keys and record motion takes.
      </div>
    );
  }

  const isRunning = config.mode !== 'off';
  const isRecording = config.mode === 'record';
  const isCountdown = config.mode === 'countdown';

  const patchGait = (patch: Partial<StoryWalkGaitSettings>) => {
    onChangeConfig({
      walkGait: {
        ...config.walkGait,
        ...patch,
      },
    });
  };

  return (
    <div className="space-y-3">
      {/* Actor Selector */}
      {characters.length > 1 && (
        <div className="p-2.5 rounded-xl bg-[#D1E2CE]/65 dark:bg-[#0F1C14] border border-[#365B43] flex items-center gap-2">
          <User size={13} className="text-emerald-900 dark:text-[#F3C454] shrink-0" />
          <span className="text-[10px] font-black uppercase tracking-wider text-slate-700 dark:text-[#9CB0A3] shrink-0">
            Actor
          </span>
          <select
            aria-label="Select character for Live Motion Director"
            value={targetChar.id}
            onChange={(e) => {
              if (e.target.value) onSelectCharacter?.(e.target.value);
            }}
            className="flex-1 min-w-0 px-2 py-1 rounded-lg bg-[#E6F0E4] dark:bg-[#15251B] border border-[#365B43] text-xs font-extrabold text-slate-900 dark:text-white focus:outline-none focus:border-[#F3C454]"
          >
            {characters.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </div>
      )}

      {/* 1. PERFORMANCE DECK */}
      <div className="p-3 rounded-xl bg-[#D1E2CE]/65 dark:bg-[#0F1C14] border-2 border-[#365B43] space-y-2.5">
        <div className="flex items-start gap-2">
          <div className="w-8 h-8 rounded-lg bg-[#365B43]/20 dark:bg-[#0B1710] border border-[#365B43] flex items-center justify-center text-emerald-900 dark:text-[#F3C454] shrink-0">
            <Gamepad2 size={15} />
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-black text-slate-900 dark:text-[#F4EFE4] leading-tight">
                Live Motion Director
              </span>
              {isRunning && (
                <span
                  className={`px-1.5 py-0.5 rounded text-[9.5px] font-black uppercase ${
                    isRecording
                      ? 'bg-[#EF4444]/20 text-[#EF4444] border border-[#EF4444]/40'
                      : isCountdown
                      ? 'bg-[#F3C454]/20 text-[#856A28] dark:text-[#F3C454] border border-[#F3C454]/40'
                      : 'bg-[#2BB673]/20 text-[#1D7A4D] dark:text-[#2BB673] border border-[#2BB673]/40'
                  }`}
                >
                  {isCountdown && countdown !== null
                    ? `Ready ${countdown}`
                    : isRecording
                    ? 'REC'
                    : 'LIVE'}
                </span>
              )}
            </div>
            <p className="text-[10.5px] leading-snug text-slate-600 dark:text-[#9CB0A3] mt-0.5">
              Drive with ↑↓←→/WASD, press Space near props to interact, Alt for held-item actions, and 1–5 for pure gestures.
            </p>
          </div>
        </div>

        {/* Pass Mask Selector (Multi-Pass Layering) */}
        <div className="space-y-1">
          <div className="flex items-center justify-between text-[10px] font-black uppercase tracking-wider text-slate-700 dark:text-[#9CB0A3]">
            <span className="inline-flex items-center gap-1">
              <Layers size={11} />
              <span>Recording Pass</span>
            </span>
            <span>
              {config.passMask === 'fullBody'
                ? 'Base Walk & Actions'
                : config.passMask === 'armsOnly'
                ? 'Overdub Arms'
                : 'Overdub Head/Gaze'}
            </span>
          </div>
          <div className="grid grid-cols-3 gap-1">
            {(
              [
                { id: 'fullBody', label: '1. Full Body' },
                { id: 'armsOnly', label: '2. Arms' },
                { id: 'headFace', label: '3. Head/Gaze' },
              ] as Array<{ id: LiveDirectorPassMask; label: string }>
            ).map((pm) => (
              <button
                key={pm.id}
                type="button"
                onClick={() => onChangeConfig({ passMask: pm.id })}
                className={`py-1.5 px-1.5 rounded-lg text-[10.5px] font-extrabold border transition-colors whitespace-nowrap ${
                  config.passMask === pm.id
                    ? 'bg-[#DEC37E] border-[#856A28] text-[#171C18]'
                    : 'bg-[#E6F0E4] dark:bg-[#15251B] border-[#365B43] text-slate-800 dark:text-[#CBE0D2]'
                }`}
              >
                {pm.label}
              </button>
            ))}
          </div>
        </div>

        {/* Rehearse / Record / Stop Controls */}
        <div className="grid grid-cols-2 gap-1.5 pt-0.5">
          <button
            type="button"
            onClick={() => (config.mode === 'rehearse' ? onStopLiveDirector() : onStartRehearse())}
            className={`py-2 px-2 rounded-xl text-[11px] font-black inline-flex items-center justify-center gap-1.5 ${EMBOSSED_TAB_BASE} ${
              config.mode === 'rehearse' ? EMBOSSED_TAB_YELLOW : EMBOSSED_TAB_GREEN
            }`}
          >
            {config.mode === 'rehearse' ? <Square size={12} /> : <Play size={12} />}
            <span>{config.mode === 'rehearse' ? 'Stop Rehearse' : 'Rehearse'}</span>
          </button>

          <button
            type="button"
            onClick={() =>
              isRecording || isCountdown ? onStopLiveDirector() : onStartRecord()
            }
            className={`py-2 px-2 rounded-xl text-[11px] font-black inline-flex items-center justify-center gap-1.5 ${EMBOSSED_TAB_BASE} ${
              isRecording || isCountdown
                ? 'bg-[#B4535A] border-[#7F2E34] text-white'
                : EMBOSSED_TAB_DARK
            }`}
          >
            {isRecording || isCountdown ? (
              <>
                <Square size={11} fill="currentColor" />
                <span>Stop &amp; Save Take</span>
              </>
            ) : (
              <>
                <Circle size={11} fill="#EF4444" className="text-[#EF4444]" />
                <span>Record Take</span>
              </>
            )}
          </button>
        </div>

        {/* Slow-Mo 0.5x + Undo Take + Carry to Next Scene */}
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() =>
              onChangeConfig({ recordSpeed: config.recordSpeed < 1 ? 1.0 : 0.5 })
            }
            className={`flex-1 py-1.5 px-2 rounded-lg text-[10.5px] font-extrabold border inline-flex items-center justify-center gap-1 ${
              config.recordSpeed < 1
                ? 'bg-[#6398B5]/25 border-[#6398B5] text-slate-900 dark:text-[#BAE6FD]'
                : 'bg-[#E6F0E4] dark:bg-[#15251B] border-[#365B43] text-slate-700 dark:text-[#9CB0A3]'
            }`}
            title="Record complex timing at half speed, then play back at full 1x speed"
          >
            <Gauge size={11} />
            <span>{config.recordSpeed < 1 ? 'Slow-Mo 0.5× ON' : 'Speed: 1.0×'}</span>
          </button>

          {onUndoLastTake && (
            <button
              type="button"
              disabled={!canUndoTake}
              onClick={onUndoLastTake}
              className="py-1.5 px-2.5 rounded-lg text-[10.5px] font-extrabold border bg-[#E6F0E4] dark:bg-[#15251B] border-[#365B43] text-slate-800 dark:text-[#CBE0D2] disabled:opacity-40 inline-flex items-center gap-1"
              title="Undo the last compiled live take"
            >
              <RotateCcw size={11} />
              <span>Undo</span>
            </button>
          )}
        </div>

        {onCarryEndPoseToNextScene && (
          <button
            type="button"
            onClick={() => onCarryEndPoseToNextScene(targetChar.id)}
            className="w-full py-1.5 px-2.5 rounded-lg text-[10.5px] font-extrabold border border-[#5A8770]/60 bg-[#5A8770]/15 hover:bg-[#5A8770]/25 text-[#2C5540] dark:text-[#A4D8BD] inline-flex items-center justify-center gap-1.5 transition-colors"
            title="Copy this character's final position, facing, posture & gait directly into the start of the next scene"
          >
            <ArrowRightCircle size={12} />
            <span>
              {hasNextScene
                ? 'Carry End Pose → Next Scene'
                : 'Create Next Scene From End Pose'}
            </span>
          </button>
        )}

        {lastTakeSummary && (
          <div className="px-2.5 py-1.5 rounded-lg bg-[#2BB673]/15 border border-[#2BB673]/40 text-[10.5px] font-bold text-[#1B6B44] dark:text-[#8BE2B5]">
            {lastTakeSummary}
          </div>
        )}
      </div>

      {/* 2. CHARACTER STYLE (CONTEXTUAL WALK, IDLE, RUN & ALL 35 STRIDE CONTROLS) */}
      <StrideBlendPanel
        characterName={targetChar.name}
        walkGait={config.walkGait}
        handling={1 - Math.max(0, Math.min(1, config.inertia))}
        activeWalkPresetId={config.strideWalkPresetId ?? 'neutral'}
        activeIdlePresetId={config.strideIdlePresetId ?? 'calm'}
        activeRunPresetId={config.strideRunPresetId ?? 'neutral'}
        strideStyle={config.strideStyle}
        defaultExpanded={true}
        onApplyGait={(nextGait) => onChangeConfig({ walkGait: nextGait })}
        onSelectWalkPreset={(presetId) => onChangeConfig({ strideWalkPresetId: presetId })}
        onSelectIdlePreset={(presetId) => onChangeConfig({ strideIdlePresetId: presetId })}
        onSelectRunPreset={(presetId) => onChangeConfig({ strideRunPresetId: presetId })}
        onChangeStrideStyle={(nextStyle) => onChangeConfig({ strideStyle: nextStyle })}
        onChangeHandling={(h) => onChangeConfig({ inertia: Number((1 - h).toFixed(2)) })}
      />

      {/* 3. SPACE ACTION, SECONDARY ACTION & PURE GESTURES (1-5) */}
      <div className="p-3 rounded-xl bg-[#D1E2CE]/65 dark:bg-[#0F1C14] border border-[#365B43] space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] font-black uppercase tracking-wider text-slate-800 dark:text-[#E5ECE6] inline-flex items-center gap-1.5">
            <Zap size={12} className="text-[#DEC37E]" />
            <span>Space Action &amp; Triggers</span>
          </span>
          {isRunning && (
            <button
              type="button"
              onClick={() => onTriggerAction()}
              className="px-2 py-0.5 rounded-md bg-[#DEC37E] text-[#171C18] text-[10px] font-black"
            >
              Fire Space
            </button>
          )}
        </div>

        {/* Live Armed Target Indicator */}
        <div
          className="px-2.5 py-1.5 rounded-lg border text-[11px] font-extrabold flex items-center justify-between gap-2"
          style={{
            borderColor: `${hudSnapshot?.promptAccent ?? '#365B43'}77`,
            backgroundColor: `${hudSnapshot?.promptAccent ?? '#365B43'}18`,
          }}
        >
          <span className="truncate text-slate-900 dark:text-[#F4EFE4]">
            {hudSnapshot ? hudSnapshot.promptText : 'Start Rehearse or Record to arm triggers'}
          </span>
          {hudSnapshot?.armedCandidate && (
            <span className="text-[10px] font-mono opacity-80 shrink-0">
              {hudSnapshot.armedCandidate.distance.toFixed(1)}m
            </span>
          )}
        </div>

        <SliderNumericPair
          label="Proximity Trigger Radius"
          value={config.proximityRadius}
          min={0.4}
          max={4.5}
          step={0.05}
          unit="m"
          onChange={(v) => onChangeConfig({ proximityRadius: v })}
        />

        <div className="grid grid-cols-2 gap-1.5">
          <label className="flex items-center gap-1.5 px-2 py-1.5 rounded-lg bg-[#E6F0E4] dark:bg-[#15251B] border border-[#365B43]/70 text-[10.5px] font-bold cursor-pointer">
            <input
              type="checkbox"
              checked={config.autoAlignWarp}
              onChange={(e) => onChangeConfig({ autoAlignWarp: e.target.checked })}
              className="accent-[#2BB673]"
            />
            <span>Auto-Align Warp</span>
          </label>
          <label className="flex items-center gap-1.5 px-2 py-1.5 rounded-lg bg-[#E6F0E4] dark:bg-[#15251B] border border-[#365B43]/70 text-[10.5px] font-bold cursor-pointer">
            <input
              type="checkbox"
              checked={config.autoStepHeightFit}
              onChange={(e) => onChangeConfig({ autoStepHeightFit: e.target.checked })}
              className="accent-[#2BB673]"
            />
            <span>Auto Step Height</span>
          </label>
        </div>

        {/* Auto-Clear Low Obstacles & Secondary Held-Item Key */}
        <label className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-[#E6F0E4] dark:bg-[#15251B] border border-[#2BB673]/50 text-[10.5px] font-extrabold text-slate-800 dark:text-[#E5ECE6] cursor-pointer">
          <span className="inline-flex items-center gap-1.5">
            <input
              type="checkbox"
              checked={config.autoClearObstacles !== false}
              onChange={(e) => onChangeConfig({ autoClearObstacles: e.target.checked })}
              className="accent-[#2BB673]"
            />
            <span>Auto-Clear Low Obstacles</span>
          </span>
          <span className="text-[9.5px] font-bold text-[#208A56] dark:text-[#6EE7B7]">
            No Space
          </span>
        </label>

        <div className="flex items-center justify-between gap-2 px-2 py-1.5 rounded-lg bg-[#E6F0E4] dark:bg-[#15251B] border border-[#365B43]/70">
          <span className="text-[10px] font-bold text-slate-700 dark:text-[#9CB0A3]">
            Secondary Held-Item Key
          </span>
          <div className="inline-flex items-center gap-1">
            {(
              [
                { id: 'Alt', label: 'Alt' },
                { id: 'KeyF', label: 'F' },
                { id: 'KeyE', label: 'E' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => onChangeConfig({ secondaryActionKey: opt.id })}
                className={`px-2 py-0.5 rounded text-[10px] font-black border transition-colors ${
                  (config.secondaryActionKey ?? 'Alt') === opt.id
                    ? 'bg-[#DEC37E] border-[#856A28] text-[#171C18]'
                    : 'bg-[#D1E2CE]/60 dark:bg-[#0F1C14] border-[#365B43]/70 text-slate-700 dark:text-[#9CB0A3]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <label className="block space-y-1">
          <span className="text-[10px] font-bold text-slate-700 dark:text-[#9CB0A3]">
            Spacebar Fallback (when no prop is nearby)
          </span>
          <select
            value={config.fallbackSpaceAction}
            onChange={(e) =>
              onChangeConfig({
                fallbackSpaceAction: e.target.value as LiveDirectorConfig['fallbackSpaceAction'],
              })
            }
            className="w-full px-2 py-1.5 rounded-lg bg-[#E6F0E4] dark:bg-[#15251B] border border-[#365B43] text-xs font-bold text-slate-900 dark:text-white"
          >
            {FALLBACK_ACTION_OPTIONS.map((opt) => (
              <option key={opt.id} value={opt.id}>
                {opt.label}
              </option>
            ))}
          </select>
        </label>

        {/* Pure Gesture Hotkeys 1-5 */}
        <div className="space-y-1">
          <span className="text-[10px] font-black uppercase tracking-wider text-slate-700 dark:text-[#9CB0A3] inline-flex items-center gap-1">
            <Hand size={10} />
            <span>Gesture Keys (1–5)</span>
          </span>
          <div className="grid grid-cols-5 gap-1">
            {config.hotkeySlots.map((hk) => (
              <button
                key={hk.key}
                type="button"
                onClick={() => onTriggerAction(hk.action, hk.upperBodyOnly)}
                className="py-1.5 px-1 rounded-lg bg-[#E6F0E4] dark:bg-[#15251B] hover:border-[#DEC37E] border border-[#365B43] text-center transition-colors"
                title={`Press ${hk.key} to trigger ${hk.label}${hk.upperBodyOnly ? ' (upper-body safe while walking)' : ''}`}
              >
                <div className="text-[10px] font-black text-[#856A28] dark:text-[#DEC37E]">
                  [{hk.key}]
                </div>
                <div className="text-[9.5px] font-bold truncate text-slate-800 dark:text-[#CBE0D2]">
                  {hk.label.split(' ')[0]}
                </div>
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* 3. WALK & STEERING FEEL */}
      <div className="p-3 rounded-xl bg-[#D1E2CE]/65 dark:bg-[#0F1C14] border border-[#365B43] space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] font-black uppercase tracking-wider text-slate-800 dark:text-[#E5ECE6] inline-flex items-center gap-1.5">
            <Footprints size={12} className="text-[#2BB673]" />
            <span>Walk Feel &amp; Steering</span>
          </span>
          <Compass size={12} className="text-[#3C5C47] dark:text-[#9CB0A3]" />
        </div>

        <div className="grid grid-cols-2 gap-1">
          <button
            type="button"
            onClick={() => onChangeConfig({ steeringMode: 'actorFacing' })}
            className={`py-1.5 px-2 rounded-lg text-[10.5px] font-extrabold border ${
              config.steeringMode === 'actorFacing'
                ? 'bg-[#DEC37E] border-[#856A28] text-[#171C18]'
                : 'bg-[#E6F0E4] dark:bg-[#15251B] border-[#365B43] text-slate-700 dark:text-[#9CB0A3]'
            }`}
          >
            ←→ Turn · ↓ Back
          </button>
          <button
            type="button"
            onClick={() => onChangeConfig({ steeringMode: 'cameraRelative' })}
            className={`py-1.5 px-2 rounded-lg text-[10.5px] font-extrabold border ${
              config.steeringMode === 'cameraRelative'
                ? 'bg-[#2BB673] border-[#208A56] text-[#0D1A12]'
                : 'bg-[#E6F0E4] dark:bg-[#15251B] border-[#365B43] text-slate-700 dark:text-[#9CB0A3]'
            }`}
          >
            Camera Dir (B Back)
          </button>
        </div>

        {/* Gait Preset Strip */}
        <div className="grid grid-cols-3 gap-1">
          {walkPresets.map((preset) => (
            <button
              key={preset.id}
              type="button"
              onClick={() => onChangeConfig({ walkGait: { ...preset.gait } })}
              className={`py-1 px-1.5 rounded-lg text-[10px] font-extrabold border truncate ${
                config.walkGait.styleId === preset.id
                  ? 'bg-[#2BB673]/25 border-[#2BB673] text-slate-900 dark:text-white'
                  : 'bg-[#E6F0E4] dark:bg-[#15251B] border-[#365B43]/70 text-slate-700 dark:text-[#9CB0A3]'
              }`}
            >
              {preset.shortLabel}
            </button>
          ))}
        </div>

        {/* Continuous Crouch Depth (0..1) */}
        <div className="pt-1 border-t border-[#365B43]/35">
          <SliderNumericPair
            label="Crouch Depth (Posture)"
            value={Math.round((config.crouchDepth ?? 0) * 100)}
            min={0}
            max={100}
            step={5}
            unit="%"
            onChange={(v) => onChangeConfig({ crouchDepth: v / 100 })}
          />
        </div>

        <div className="space-y-2">
          <SliderNumericPair
            label="Movement Speed"
            value={Number(config.walkSpeed.toFixed(2))}
            min={0.15}
            max={3.5}
            step={0.05}
            unit="m/s"
            onChange={(v) =>
              onChangeConfig({
                walkSpeed: v,
                reverseSpeed: Number(Math.max(0.1, v * 0.68).toFixed(2)),
                runSpeed: Number(Math.max(0.3, v * 2.08).toFixed(2)),
              })
            }
          />
          <SliderNumericPair
            label="Step Speed (Leg Cadence)"
            value={Number((config.stepSpeed ?? 1.0).toFixed(2))}
            min={0.25}
            max={2.5}
            step={0.05}
            unit="×"
            onChange={(v) => onChangeConfig({ stepSpeed: v })}
          />
          {(() => {
            const noSlideOn = config.noSlideFootLock !== false;
            const estCap = computeNoSlideMaxGroundSpeed({
              legLengthMeters: 0.78,
              stepSpeed: config.stepSpeed ?? 1.0,
              stepLengthScale: config.walkGait.stepLength ?? 1.0,
            }).maxGroundSpeed;
            const isCapped = noSlideOn && config.walkSpeed > estCap + 0.04;
            return (
              <div className="space-y-1">
                <label className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-[#E6F0E4] dark:bg-[#15251B] border border-[#2BB673]/60 text-[10.5px] font-extrabold text-slate-800 dark:text-[#E5ECE6] cursor-pointer">
                  <span className="inline-flex items-center gap-1.5">
                    <input
                      type="checkbox"
                      checked={noSlideOn}
                      onChange={(e) => onChangeConfig({ noSlideFootLock: e.target.checked })}
                      className="accent-[#2BB673]"
                    />
                    <span>No-Slide Foot Lock</span>
                  </span>
                  <span className="text-[9.5px] font-bold text-[#208A56] dark:text-[#2BB673]">
                    {noSlideOn ? 'Priority On' : 'Off'}
                  </span>
                </label>
                {isCapped && (
                  <div className="px-2 py-1 rounded-md bg-[#DEC37E]/20 border border-[#DEC37E]/50 text-[9.5px] font-bold text-[#856A28] dark:text-[#DEC37E]">
                    Speed capped (~{estCap.toFixed(2)} m/s) to prevent foot sliding — raise Step Speed to walk faster.
                  </div>
                )}
              </div>
            );
          })()}
          <SliderNumericPair
            label="Turn Speed (Pivot Rate)"
            value={Number((config.turnSpeed ?? 1.0).toFixed(2))}
            min={0.35}
            max={2.2}
            step={0.05}
            unit="×"
            onChange={(v) => onChangeConfig({ turnSpeed: v })}
          />
          <SliderNumericPair
            label="Turn Smoothing (Human Arc)"
            value={Math.round((config.turnSmoothing ?? 0.62) * 100)}
            min={0}
            max={100}
            step={5}
            unit="%"
            onChange={(v) => onChangeConfig({ turnSmoothing: v / 100 })}
          />
          <SliderNumericPair
            label="Start / Stop Inertia"
            value={Math.round(config.inertia * 100)}
            min={0}
            max={100}
            step={5}
            unit="%"
            onChange={(v) => onChangeConfig({ inertia: v / 100 })}
          />
          <div className="grid grid-cols-2 gap-2">
            <SliderNumericPair
              label="Body Sway"
              value={Number((config.walkGait.sway ?? 0.45).toFixed(2))}
              min={0}
              max={1.8}
              step={0.05}
              onChange={(v) => patchGait({ sway: v, upperBodySway: v })}
            />
            <SliderNumericPair
              label="Bounce / Bob"
              value={Number((config.walkGait.bob ?? 1.0).toFixed(2))}
              min={0}
              max={2.0}
              step={0.05}
              onChange={(v) => patchGait({ bob: v })}
            />
            <SliderNumericPair
              label="Arm Swing"
              value={Number((config.walkGait.armSwing ?? 1.0).toFixed(2))}
              min={0}
              max={2.0}
              step={0.05}
              onChange={(v) => patchGait({ armSwing: v })}
            />
            <SliderNumericPair
              label="Step Length"
              value={Number((config.walkGait.stepLength ?? 1.0).toFixed(2))}
              min={0.55}
              max={1.5}
              step={0.05}
              onChange={(v) => patchGait({ stepLength: v })}
            />
          </div>

          {onSaveToCharacter && targetChar && (
            <button
              type="button"
              onClick={() => {
                onSaveToCharacter(targetChar.id);
                setSavedFlash(true);
                window.setTimeout(() => setSavedFlash(false), 1800);
              }}
              className="w-full py-1.5 px-2.5 rounded-lg bg-[#2BB673]/20 hover:bg-[#2BB673]/30 border border-[#2BB673]/60 text-[10.5px] font-black text-slate-900 dark:text-[#E5ECE6] inline-flex items-center justify-center gap-1.5 transition-colors"
              title="Saves Movement Speed, Step Speed, Steering, Walk Style, and Gaze into this character's defaults (included in .character.zip exports)"
            >
              {savedFlash ? (
                <>
                  <Check size={12} className="text-[#2BB673]" />
                  <span>Saved Motion Settings to {targetChar.name}</span>
                </>
              ) : (
                <>
                  <Save size={12} className="text-[#2BB673]" />
                  <span>Save Motion Settings to Character</span>
                </>
              )}
            </button>
          )}
        </div>
      </div>

      {/* 4. NATURAL GAZE & LIVING MOTION */}
      <div className="p-3 rounded-xl bg-[#D1E2CE]/65 dark:bg-[#0F1C14] border border-[#365B43] space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] font-black uppercase tracking-wider text-slate-800 dark:text-[#E5ECE6] inline-flex items-center gap-1.5">
            <Eye size={12} className="text-[#6398B5]" />
            <span>Natural Gaze &amp; Life</span>
          </span>
          <Sparkles size={12} className="text-[#DEC37E]" />
        </div>

        <div className="grid grid-cols-2 gap-1">
          {GAZE_MODES.map((gm) => (
            <button
              key={gm.id}
              type="button"
              onClick={() => onChangeConfig({ gazeMode: gm.id })}
              className={`py-1 px-2 rounded-lg text-[10.5px] font-extrabold border ${
                config.gazeMode === gm.id
                  ? 'bg-[#6398B5]/25 border-[#6398B5] text-slate-900 dark:text-white'
                  : 'bg-[#E6F0E4] dark:bg-[#15251B] border-[#365B43]/70 text-slate-700 dark:text-[#9CB0A3]'
              }`}
            >
              {gm.label}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-2 gap-1.5">
          <label className="flex items-center gap-1.5 px-2 py-1.5 rounded-lg bg-[#E6F0E4] dark:bg-[#15251B] border border-[#365B43]/70 text-[10px] font-bold cursor-pointer">
            <input
              type="checkbox"
              checked={config.autoAnticipationGaze}
              onChange={(e) => onChangeConfig({ autoAnticipationGaze: e.target.checked })}
              className="accent-[#6398B5]"
            />
            <span>Anticipation Look</span>
          </label>
          <label className="flex items-center gap-1.5 px-2 py-1.5 rounded-lg bg-[#E6F0E4] dark:bg-[#15251B] border border-[#365B43]/70 text-[10px] font-bold cursor-pointer">
            <input
              type="checkbox"
              checked={config.glanceBackOnReverse}
              onChange={(e) => onChangeConfig({ glanceBackOnReverse: e.target.checked })}
              className="accent-[#6398B5]"
            />
            <span>Glance Back</span>
          </label>
          <label className="flex items-center gap-1.5 px-2 py-1.5 rounded-lg bg-[#E6F0E4] dark:bg-[#15251B] border border-[#365B43]/70 text-[10px] font-bold cursor-pointer">
            <input
              type="checkbox"
              checked={config.microSaccades}
              onChange={(e) => onChangeConfig({ microSaccades: e.target.checked })}
              className="accent-[#6398B5]"
            />
            <span>Micro-Saccades</span>
          </label>
          <label className="flex items-center gap-1.5 px-2 py-1.5 rounded-lg bg-[#E6F0E4] dark:bg-[#15251B] border border-[#365B43]/70 text-[10px] font-bold cursor-pointer">
            <input
              type="checkbox"
              checked={config.terrainFootIk}
              onChange={(e) => onChangeConfig({ terrainFootIk: e.target.checked })}
              className="accent-[#6398B5]"
            />
            <span>Terrain Foot IK</span>
          </label>
        </div>
      </div>
    </div>
  );
};
