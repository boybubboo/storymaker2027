import React from 'react';
import {
  Box,
  Camera,
  ChevronRight,
  CloudSun,
  Film,
  Globe,
  Image as ImageIcon,
  Lightbulb,
  Map as MapIcon,
  Mountain,
  Plus,
  RotateCcw,
  Route,
  Snowflake,
  Sparkles,
  Sprout,
  Sun,
  Trees,
  Waves,
} from 'lucide-react';
import {
  GROUNDS_JS_DEFAULT_DEPTH,
  type DeformableGroundConfig,
  type DeformableGroundQuality,
  type DeformableGroundSurfaceKind,
} from '../../../three/world/deformableGroundSystem';
import type { MakerStore } from '../../../store/useMakerStore';
import type {
  StoryLookSettings,
  StorySceneState,
} from '../../../types/maker';
import {
  COLOR_GRADING_PRESETS,
  resolvePostProcessingConfig,
} from '../../../data/postProcessingPresets';
import {
  STORY_ASPECT_PRESETS,
  STORY_LOOK_PRESETS,
  STORY_SKY_MOOD_PRESETS,
  type StorySceneryDomainId,
} from '../storyHelpers';
import {
  EMBOSSED_TAB_BASE,
  EMBOSSED_TAB_DARK,
  EMBOSSED_TAB_DARKER,
  EMBOSSED_TAB_GREEN,
  EMBOSSED_TAB_YELLOW,
} from '../../world/DrawnWorldIcons';

const LookSectionLabel: React.FC<{ title: string; icon?: React.ReactNode }> = ({ title, icon }) => (
  <div className="flex items-center gap-1.5 text-[10px] font-extrabold uppercase tracking-wider text-slate-600 dark:text-[#9AA39C] px-0.5">
    {icon}
    <span>{title}</span>
  </div>
);

export type StoryLookSubTab = 'scenery' | 'lighting';

export interface StoryLeftLookTabProps {
  store: MakerStore;
  sceneState: StorySceneState;
  activeViewportFov: number;
  lookSubTab: StoryLookSubTab;
  onChangeLookSubTab: (tab: StoryLookSubTab) => void;
  activeSceneryDomain: StorySceneryDomainId | null;
  onSelectSceneryDomain: (domain: StorySceneryDomainId) => void;
  onToggleWorldSet: (worldImported: boolean) => void;
  deformableGround?: DeformableGroundConfig;
  onChangeDeformableGround?: (patch: Partial<DeformableGroundConfig>) => void;
  onClearDeformableGround?: () => void;
  onOpenFullWorldBuilder: () => void;
  isSunShadowsOpen?: boolean;
  onOpenSunShadows?: () => void;
  isSkyAtmosphereOpen?: boolean;
  onOpenSkyAtmosphere?: () => void;
  isPanoramaVistaOpen?: boolean;
  onOpenPanoramaVista?: () => void;
  isPostFxOpen?: boolean;
  onOpenPostFx?: () => void;
  isCameraFramingOpen?: boolean;
  onOpenCameraFraming?: () => void;
  onApplyLookPreset: (presetId: string) => void;
  onUpdateLook: (patch: Partial<StoryLookSettings>) => void;
}

const SCENERY_CATEGORIES: Array<{
  id: StorySceneryDomainId;
  label: string;
  hint: string;
  accent: string;
  Icon: React.FC<{ size?: number; className?: string }>;
}> = [
  {
    id: 'mountains',
    label: 'Terrain, Rocks & Caves',
    hint: 'Sculpt, paint ground, rocks & caves',
    accent: '#CF8B57',
    Icon: Mountain,
  },
  {
    id: 'water',
    label: 'Water',
    hint: 'Lakes, rivers & shoreline',
    accent: '#6398B5',
    Icon: Waves,
  },
  {
    id: 'grass',
    label: 'Grass & Meadows',
    hint: 'Lush blades & turf fields',
    accent: '#5A8770',
    Icon: Sprout,
  },
  {
    id: 'dirtRoads',
    label: 'Paths & Roads',
    hint: 'Dirt trails, stone & bridges',
    accent: '#B88454',
    Icon: Route,
  },
  {
    id: 'flora',
    label: 'Flora & Trees',
    hint: 'Trees, bushes & wildflowers',
    accent: '#5A8770',
    Icon: Trees,
  },
  {
    id: 'buildings',
    label: 'Buildings',
    hint: 'Walls, roofs, arches & doors',
    accent: '#CF8B57',
    Icon: Box,
  },
];

export const StoryLeftLookTab: React.FC<StoryLeftLookTabProps> = ({
  store,
  sceneState,
  activeViewportFov,
  lookSubTab,
  onChangeLookSubTab,
  activeSceneryDomain,
  onSelectSceneryDomain,
  onToggleWorldSet,
  deformableGround,
  onChangeDeformableGround,
  onClearDeformableGround,
  onOpenFullWorldBuilder,
  isSunShadowsOpen = false,
  onOpenSunShadows,
  isSkyAtmosphereOpen = false,
  onOpenSkyAtmosphere,
  isPanoramaVistaOpen = false,
  onOpenPanoramaVista,
  isPostFxOpen = false,
  onOpenPostFx,
  isCameraFramingOpen = false,
  onOpenCameraFraming,
  onApplyLookPreset,
  onUpdateLook,
}) => {
  const { currentProject, currentLevel } = store;
  const levels = currentProject?.levels ?? [];
  const look = sceneState.look;

  const keyLight =
    sceneState.lights.find((l) => l.id === 'light_key_sun' || l.id === 'key_light') ??
    sceneState.lights.find((l) => l.kind === 'directional') ??
    null;

  const soloId = look.soloLightId ?? null;
  const postFxCfg = resolvePostProcessingConfig(currentProject?.postProcessing);
  const activePostFxPreset = COLOR_GRADING_PRESETS.find(
    (p) => p.id === postFxCfg.colorGradingPreset
  );
  const activeSkyMood = STORY_SKY_MOOD_PRESETS.find((m) => m.id === (look.skyMoodId ?? 'clearDay'));
  const activeAspect = STORY_ASPECT_PRESETS.find((a) => a.id === (look.aspectPreset ?? 'free'));

  const weatherKind = look.weatherKind ?? 'none';
  const weatherLabel =
    weatherKind === 'none'
      ? 'Clear'
      : weatherKind === 'rain'
      ? 'Rain'
      : weatherKind === 'snow'
      ? 'Snow'
      : weatherKind === 'storm'
      ? 'Storm'
      : 'Fireflies';

  return (
    <div className="space-y-3">
      {/* Two-Tab Contextual Switcher: Scenery | Light & Sky */}
      <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-[#D5DDD3] dark:bg-[#111412] border border-[#BAC4BB] dark:border-[#2C352F]">
        <button
          type="button"
          onClick={() => onChangeLookSubTab('scenery')}
          className={`py-1.5 px-2 rounded-lg text-[11px] font-bold inline-flex items-center justify-center gap-1.5 transition-all ${EMBOSSED_TAB_BASE} ${
            lookSubTab === 'scenery' ? EMBOSSED_TAB_YELLOW : EMBOSSED_TAB_DARK
          }`}
        >
          <Mountain size={12} />
          <span>Scenery</span>
        </button>
        <button
          type="button"
          onClick={() => onChangeLookSubTab('lighting')}
          className={`py-1.5 px-2 rounded-lg text-[11px] font-bold inline-flex items-center justify-center gap-1.5 transition-all ${EMBOSSED_TAB_BASE} ${
            lookSubTab === 'lighting' ? EMBOSSED_TAB_YELLOW : EMBOSSED_TAB_DARK
          }`}
        >
          <CloudSun size={12} />
          <span>Light &amp; Sky</span>
        </button>
      </div>

      {/* TAB 1: SCENERY (World Creation Right Inside Story) */}
      {lookSubTab === 'scenery' ? (
        <div className="space-y-3">
          {/* Set Mode Toggle: Studio Floor vs 3D World Set */}
          <div className="rounded-xl p-2 bg-[#D8E0D6] dark:bg-[#161A17] border border-[#BAC4BB] dark:border-[#2C352F] space-y-2">
            <div className="grid grid-cols-2 gap-1">
              <button
                type="button"
                onClick={() => onToggleWorldSet(false)}
                className={`py-1.5 px-2 rounded-lg text-[10px] font-bold inline-flex items-center justify-center gap-1 ${EMBOSSED_TAB_BASE} ${
                  !sceneState.worldImported ? EMBOSSED_TAB_GREEN : EMBOSSED_TAB_DARK
                }`}
              >
                <span>Studio Floor</span>
              </button>
              <button
                type="button"
                onClick={() => onToggleWorldSet(true)}
                className={`py-1.5 px-2 rounded-lg text-[10px] font-bold inline-flex items-center justify-center gap-1 ${EMBOSSED_TAB_BASE} ${
                  sceneState.worldImported ? EMBOSSED_TAB_GREEN : EMBOSSED_TAB_DARK
                }`}
              >
                <Globe size={11} />
                <span>3D World Set</span>
              </button>
            </div>

            {/* Compact Location / Set Switcher */}
            {levels.length > 0 && (
              <div className="flex items-center gap-1.5">
                <select
                  value={currentLevel?.id ?? levels[0]?.id ?? ''}
                  onChange={(e) => {
                    store.setSelectedLevelID(e.target.value);
                    if (!sceneState.worldImported) onToggleWorldSet(true);
                  }}
                  aria-label="Active location set"
                  className="flex-1 min-w-0 px-2 py-1.5 rounded-lg bg-[#E7ECE5] dark:bg-[#111412] border border-[#BAC4BB] dark:border-[#2C352F] text-[11px] font-bold text-slate-900 dark:text-[#ECEFEA] focus:outline-none focus:border-[#DEC37E]"
                >
                  {levels.map((lvl) => (
                    <option key={lvl.id} value={lvl.id} className="bg-white dark:bg-[#161A17]">
                      {lvl.name}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() => {
                    store.addLevel();
                    if (!sceneState.worldImported) onToggleWorldSet(true);
                  }}
                  title="Create a new location set"
                  className={`px-2 py-1.5 rounded-lg text-[10px] font-bold inline-flex items-center gap-1 shrink-0 ${EMBOSSED_TAB_BASE} ${EMBOSSED_TAB_DARK}`}
                >
                  <Plus size={11} />
                  <span>New</span>
                </button>
              </div>
            )}
          </div>

          {/* Scenery Categories (Left = Choose, Right = Tune & Brush) */}
          <div className="space-y-1.5">
            <LookSectionLabel
              title="Build Scenery"
              icon={<Mountain size={12} className="text-[#856A28] dark:text-[#DEC37E]" />}
            />

            {SCENERY_CATEGORIES.map((cat) => {
              const Icon = cat.Icon;
              const active = activeSceneryDomain === cat.id;
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => onSelectSceneryDomain(cat.id)}
                  className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-xl text-left transition-all ${EMBOSSED_TAB_BASE} ${
                    active ? EMBOSSED_TAB_YELLOW : EMBOSSED_TAB_DARK
                  }`}
                >
                  <span
                    className="w-7 h-7 rounded-lg border border-[#BAC4BB] dark:border-[#2C352F] flex items-center justify-center shrink-0"
                    style={
                      active
                        ? { backgroundColor: 'rgba(27,29,25,0.12)', color: '#1B1D19' }
                        : { backgroundColor: `${cat.accent}22`, color: cat.accent }
                    }
                  >
                    <Icon size={14} />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="text-[11px] font-extrabold leading-tight truncate">
                      {cat.label}
                    </div>
                    <div
                      className={`text-[10px] font-medium truncate ${
                        active
                          ? 'text-[#1B1D19]/75'
                          : 'text-slate-600 dark:text-[#9AA39C]'
                      }`}
                    >
                      {cat.hint}
                    </div>
                  </div>
                  <ChevronRight
                    size={13}
                    className={`shrink-0 ${
                      active ? 'text-[#1B1D19]' : 'text-slate-500 dark:text-[#7E8981]'
                    }`}
                  />
                </button>
              );
            })}

            {/* Panorama Vista (Horizon Backdrop — moved into Scenery) */}
            {onOpenPanoramaVista && (
              <button
                type="button"
                onClick={onOpenPanoramaVista}
                className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-xl text-left transition-all ${EMBOSSED_TAB_BASE} ${
                  isPanoramaVistaOpen ? EMBOSSED_TAB_YELLOW : EMBOSSED_TAB_DARK
                }`}
              >
                <span
                  className="w-7 h-7 rounded-lg border border-[#BAC4BB] dark:border-[#2C352F] flex items-center justify-center shrink-0"
                  style={
                    isPanoramaVistaOpen
                      ? { backgroundColor: 'rgba(27,29,25,0.12)', color: '#1B1D19' }
                      : { backgroundColor: '#5A877022', color: '#5A8770' }
                  }
                >
                  <ImageIcon size={14} />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="text-[11px] font-extrabold leading-tight truncate">
                    Panorama Vista
                  </div>
                  <div
                    className={`text-[10px] font-medium truncate ${
                      isPanoramaVistaOpen
                        ? 'text-[#1B1D19]/75'
                        : 'text-slate-600 dark:text-[#9AA39C]'
                    }`}
                  >
                    {look.panorama?.enabled ? '360° horizon active' : '360° distant backdrop'}
                  </div>
                </div>
                <ChevronRight
                  size={13}
                  className={`shrink-0 ${
                    isPanoramaVistaOpen ? 'text-[#1B1D19]' : 'text-slate-500 dark:text-[#7E8981]'
                  }`}
                />
              </button>
            )}
          </div>

          {/* Official GroundsJS Reactive Ground (Snow, Mud, Sand, Wet Sand) */}
          {deformableGround && onChangeDeformableGround && (
            <div className="p-2.5 rounded-xl bg-[#D1E2CE]/65 dark:bg-[#0F1C14] border border-[#365B43] space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10.5px] font-black uppercase tracking-wider text-slate-800 dark:text-[#E5ECE6] inline-flex items-center gap-1.5">
                  <Snowflake size={12} className="text-[#7CC4FA]" />
                  <span>GroundsJS Reactive Ground</span>
                </span>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() =>
                      onChangeDeformableGround({
                        enabled: !deformableGround.enabled,
                        ...(!deformableGround.enabled && deformableGround.surfaceKind === 'snow'
                          ? { snowCoverage: Math.max(0.8, deformableGround.snowCoverage) }
                          : deformableGround.enabled
                          ? { snowCoverage: 0 }
                          : {}),
                      })
                    }
                    className={`px-2 py-0.5 rounded-md text-[9.5px] font-black border ${
                      deformableGround.enabled
                        ? 'bg-[#2BB673] border-[#208A56] text-[#0D1A12]'
                        : 'bg-[#E6F0E4] dark:bg-[#15251B] border-[#365B43] text-slate-700 dark:text-[#9CB0A3]'
                    }`}
                  >
                    {deformableGround.enabled ? 'On' : 'Off'}
                  </button>
                  {onClearDeformableGround && (
                    <button
                      type="button"
                      onClick={onClearDeformableGround}
                      title="Reset all GroundsJS tracks & footprints"
                      className="p-1 rounded-md bg-[#E6F0E4] dark:bg-[#15251B] border border-[#365B43] text-slate-700 dark:text-[#9CB0A3] hover:text-[#DEC37E]"
                    >
                      <RotateCcw size={11} />
                    </button>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-4 gap-1">
                {(
                  [
                    { id: 'snow', label: 'Snow' },
                    { id: 'mud', label: 'Mud' },
                    { id: 'sand', label: 'Sand' },
                    { id: 'wetSand', label: 'Wet Sand' },
                  ] as Array<{ id: DeformableGroundSurfaceKind; label: string }>
                ).map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() =>
                      onChangeDeformableGround({
                        enabled: true,
                        surfaceKind: m.id,
                        depth: GROUNDS_JS_DEFAULT_DEPTH[m.id],
                        snowCoverage: m.id === 'snow' ? Math.max(0.82, deformableGround.snowCoverage) : 0,
                      })
                    }
                    className={`py-1 px-1 rounded-lg text-[9.5px] font-black border text-center transition-colors ${
                      deformableGround.enabled && deformableGround.surfaceKind === m.id
                        ? 'bg-[#DEC37E] border-[#856A28] text-[#171C18]'
                        : 'bg-[#E6F0E4] dark:bg-[#15251B] border-[#365B43]/70 text-slate-700 dark:text-[#9CB0A3]'
                    }`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>

              <div className="space-y-1.5 text-[10px] font-bold text-slate-700 dark:text-[#BFD4C5]">
                <div className="flex items-center justify-between gap-2">
                  <span>Detail Quality</span>
                  <div className="grid grid-cols-3 gap-1">
                    {(['low', 'medium', 'high'] as DeformableGroundQuality[]).map((q) => (
                      <button
                        key={q}
                        type="button"
                        onClick={() => onChangeDeformableGround({ quality: q })}
                        className={`px-2 py-0.5 rounded text-[9px] font-black uppercase border ${
                          deformableGround.quality === q
                            ? 'bg-[#2BB673]/30 border-[#2BB673] text-slate-900 dark:text-white'
                            : 'bg-[#E6F0E4] dark:bg-[#15251B] border-[#365B43]/70 text-slate-600 dark:text-[#9CB0A3]'
                        }`}
                      >
                        {q}
                      </button>
                    ))}
                  </div>
                </div>

                <label className="block space-y-0.5">
                  <div className="flex justify-between">
                    <span>Surface Depth</span>
                    <span className="tabular-nums">{deformableGround.depth.toFixed(2)} m</span>
                  </div>
                  <input
                    type="range"
                    min={0.04}
                    max={0.65}
                    step={0.01}
                    value={deformableGround.depth}
                    onChange={(e) =>
                      onChangeDeformableGround({ depth: Number(e.target.value) })
                    }
                    className="w-full accent-[#2BB673]"
                  />
                </label>

                <label className="block space-y-0.5">
                  <div className="flex justify-between">
                    <span>Natural Drifts / Relief</span>
                    <span className="tabular-nums">{Math.round(deformableGround.relief * 100)}%</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.05}
                    value={deformableGround.relief}
                    onChange={(e) =>
                      onChangeDeformableGround({ relief: Number(e.target.value) })
                    }
                    className="w-full accent-[#DEC37E]"
                  />
                </label>

                <div className="grid grid-cols-2 gap-2">
                  <label className="block space-y-0.5">
                    <div className="flex justify-between">
                      <span>Snowfall Refill</span>
                      <span className="tabular-nums">
                        {deformableGround.snowfall <= 0.0001
                          ? 'Off'
                          : `${(deformableGround.snowfall * 1000).toFixed(0)} mm/s`}
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={0.015}
                      step={0.001}
                      value={deformableGround.snowfall}
                      onChange={(e) =>
                        onChangeDeformableGround({ snowfall: Number(e.target.value) })
                      }
                      className="w-full accent-[#7CC4FA]"
                    />
                  </label>
                  <label className="block space-y-0.5">
                    <div className="flex justify-between">
                      <span>Wind Drift</span>
                      <span className="tabular-nums">{Math.round(deformableGround.wind * 100)}%</span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={1}
                      step={0.05}
                      value={deformableGround.wind}
                      onChange={(e) =>
                        onChangeDeformableGround({ wind: Number(e.target.value) })
                      }
                      className="w-full accent-[#6398B5]"
                    />
                  </label>
                </div>

                <label className="block space-y-0.5">
                  <div className="flex justify-between">
                    <span>World Snow Blanket</span>
                    <span className="tabular-nums">{Math.round(deformableGround.snowCoverage * 100)}%</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.05}
                    value={deformableGround.snowCoverage}
                    onChange={(e) =>
                      onChangeDeformableGround({ snowCoverage: Number(e.target.value) })
                    }
                    className="w-full accent-[#7CC4FA]"
                  />
                </label>
              </div>
            </div>
          )}

          {/* Dedicated Entry to Full World Map Builder (for multi-location worlds) */}
          <div className="pt-2 border-t border-[#BAC4BB] dark:border-[#2C352F]">
            <button
              type="button"
              onClick={onOpenFullWorldBuilder}
              className={`w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-left transition-all ${EMBOSSED_TAB_BASE} ${EMBOSSED_TAB_DARKER}`}
            >
              <span className="w-7 h-7 rounded-lg bg-[#5A8770]/15 border border-[#5A8770]/40 flex items-center justify-center text-[#3D6A54] dark:text-[#7FA992] shrink-0">
                <MapIcon size={14} />
              </span>
              <div className="min-w-0 flex-1">
                <div className="text-[11px] font-extrabold leading-tight truncate">
                  Open Full World Map Builder
                </div>
                <div className="text-[10px] font-medium text-slate-600 dark:text-[#9AA39C] truncate">
                  Build multi-location worlds &amp; regions
                </div>
              </div>
              <ChevronRight size={13} className="text-slate-500 dark:text-[#7E8981] shrink-0" />
            </button>
          </div>
        </div>
      ) : (
        /* TAB 2: LIGHT & SKY (Refactored Left = Choose, Right = Tune) */
        <div className="space-y-3">
          {soloId && (
            <div className="rounded-xl px-2.5 py-2 border border-[#DEC37E]/80 bg-[#DEC37E]/15 flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 min-w-0">
                <Lightbulb size={12} className="text-[#856A28] dark:text-[#DEC37E] shrink-0" />
                <span className="text-[11px] font-bold text-[#6E561D] dark:text-[#F4E3B4] truncate">
                  Solo Light Active
                </span>
              </div>
              <button
                type="button"
                onClick={() => onUpdateLook({ soloLightId: null })}
                className={`px-2 py-0.5 rounded-md text-[10px] shrink-0 ${EMBOSSED_TAB_BASE} ${EMBOSSED_TAB_YELLOW}`}
              >
                Show All
              </button>
            </div>
          )}

          {/* Visual Mood Presets */}
          <div className="space-y-1.5">
            <LookSectionLabel
              title="Lighting & Atmosphere Moods"
              icon={<Sparkles size={12} className="text-[#856A28] dark:text-[#DEC37E]" />}
            />
            <div className="grid grid-cols-2 gap-1.5">
              {STORY_LOOK_PRESETS.map((p) => {
                const active = look.presetId === p.id;
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => onApplyLookPreset(p.id)}
                    className={`p-2 rounded-xl border text-left transition-all ${
                      active
                        ? 'bg-[#DEC37E]/25 border-[#DEC37E] shadow-[inset_0_1px_0_rgba(255,255,255,0.22)]'
                        : 'bg-[#DCE3DA] dark:bg-[#191E1B] border-[#BAC4BB] dark:border-[#2C352F] hover:border-[#DEC37E]/65'
                    }`}
                  >
                    <div
                      className="h-5 rounded-md mb-1.5 border border-black/15"
                      style={{
                        background: `linear-gradient(135deg, ${p.swatchA}, ${p.swatchB})`,
                      }}
                    />
                    <div className="text-[11px] font-bold text-slate-900 dark:text-[#ECEFEA] truncate">
                      {p.label}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Clickable Lighting & Framing Category Cards (Open Right Inspector) */}
          <div className="space-y-1.5 pt-2 border-t border-[#BAC4BB] dark:border-[#2C352F]">
            <LookSectionLabel
              title="Tune in Inspector"
              icon={<Sun size={12} className="text-[#856A28] dark:text-[#DEC37E]" />}
            />

            {/* Direct Sun & Shadows */}
            {onOpenSunShadows && (
              <button
                type="button"
                onClick={onOpenSunShadows}
                className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-xl text-left transition-all ${EMBOSSED_TAB_BASE} ${
                  isSunShadowsOpen ? EMBOSSED_TAB_YELLOW : EMBOSSED_TAB_DARK
                }`}
              >
                <span
                  className="w-7 h-7 rounded-lg border border-[#BAC4BB] dark:border-[#2C352F] flex items-center justify-center shrink-0"
                  style={
                    isSunShadowsOpen
                      ? { backgroundColor: 'rgba(27,29,25,0.12)', color: '#1B1D19' }
                      : { backgroundColor: '#DEC37E22', color: '#B5923A' }
                  }
                >
                  <Sun size={14} />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="text-[11px] font-extrabold leading-tight truncate">
                    Direct Sun &amp; Shadows
                  </div>
                  <div
                    className={`text-[10px] font-medium truncate ${
                      isSunShadowsOpen
                        ? 'text-[#1B1D19]/75'
                        : 'text-slate-600 dark:text-[#9AA39C]'
                    }`}
                  >
                    {Math.round(look.sunAngleDeg ?? 42)}° ·{' '}
                    {Math.round((keyLight?.intensity ?? 1.8) * 50)}% ·{' '}
                    {keyLight?.castShadow !== false ? 'Shadows On' : 'Shadows Off'}
                  </div>
                </div>
                <ChevronRight
                  size={13}
                  className={`shrink-0 ${
                    isSunShadowsOpen ? 'text-[#1B1D19]' : 'text-slate-500 dark:text-[#7E8981]'
                  }`}
                />
              </button>
            )}

            {/* Weather (Seasons, AllWeatherJS, Clouds & Sky) */}
            {onOpenSkyAtmosphere && (
              <button
                type="button"
                onClick={onOpenSkyAtmosphere}
                className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-xl text-left transition-all ${EMBOSSED_TAB_BASE} ${
                  isSkyAtmosphereOpen ? EMBOSSED_TAB_YELLOW : EMBOSSED_TAB_DARK
                }`}
              >
                <span
                  className="w-7 h-7 rounded-lg border border-[#BAC4BB] dark:border-[#2C352F] flex items-center justify-center shrink-0"
                  style={
                    isSkyAtmosphereOpen
                      ? { backgroundColor: 'rgba(27,29,25,0.12)', color: '#1B1D19' }
                      : { backgroundColor: '#6398B522', color: '#6398B5' }
                  }
                >
                  <CloudSun size={14} />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="text-[11px] font-extrabold leading-tight truncate">
                    Weather
                  </div>
                  <div
                    className={`text-[10px] font-medium truncate ${
                      isSkyAtmosphereOpen
                        ? 'text-[#1B1D19]/75'
                        : 'text-slate-600 dark:text-[#9AA39C]'
                    }`}
                  >
                    Seasons, Rain, Snow, Clouds &amp; Sky
                  </div>
                </div>
                <ChevronRight
                  size={13}
                  className={`shrink-0 ${
                    isSkyAtmosphereOpen ? 'text-[#1B1D19]' : 'text-slate-500 dark:text-[#7E8981]'
                  }`}
                />
              </button>
            )}

            {/* Post-FX & Color */}
            {onOpenPostFx && (
              <div
                className={`w-full flex items-center gap-2 px-2.5 py-2 rounded-xl transition-all ${EMBOSSED_TAB_BASE} ${
                  isPostFxOpen ? EMBOSSED_TAB_YELLOW : EMBOSSED_TAB_DARK
                }`}
              >
                <button
                  type="button"
                  onClick={onOpenPostFx}
                  className="flex-1 min-w-0 flex items-center gap-2.5 text-left"
                >
                  <span
                    className="w-7 h-7 rounded-lg border border-[#BAC4BB] dark:border-[#2C352F] flex items-center justify-center shrink-0"
                    style={
                      isPostFxOpen
                        ? { backgroundColor: 'rgba(27,29,25,0.12)', color: '#1B1D19' }
                        : { backgroundColor: '#CF8B5722', color: '#CF8B57' }
                    }
                  >
                    <Film size={14} />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="text-[11px] font-extrabold leading-tight truncate">
                      Post-FX &amp; Color
                    </div>
                    <div
                      className={`text-[10px] font-medium truncate ${
                        isPostFxOpen
                          ? 'text-[#1B1D19]/75'
                          : 'text-slate-600 dark:text-[#9AA39C]'
                      }`}
                    >
                      {postFxCfg.enabled
                        ? activePostFxPreset?.label ?? 'Custom Grade'
                        : 'Off'}
                    </div>
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    store.updateProject('toggle post processing', (p) => ({
                      ...p,
                      postProcessing: {
                        ...resolvePostProcessingConfig(p.postProcessing),
                        enabled: !resolvePostProcessingConfig(p.postProcessing).enabled,
                      },
                    }))
                  }
                  className={`px-2 py-0.5 rounded-md text-[10px] font-bold shrink-0 ${EMBOSSED_TAB_BASE} ${
                    postFxCfg.enabled ? EMBOSSED_TAB_GREEN : EMBOSSED_TAB_DARKER
                  }`}
                >
                  {postFxCfg.enabled ? 'On' : 'Off'}
                </button>
              </div>
            )}

            {/* Camera & Framing */}
            {onOpenCameraFraming && (
              <button
                type="button"
                onClick={onOpenCameraFraming}
                className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-xl text-left transition-all ${EMBOSSED_TAB_BASE} ${
                  isCameraFramingOpen ? EMBOSSED_TAB_YELLOW : EMBOSSED_TAB_DARK
                }`}
              >
                <span
                  className="w-7 h-7 rounded-lg border border-[#BAC4BB] dark:border-[#2C352F] flex items-center justify-center shrink-0"
                  style={
                    isCameraFramingOpen
                      ? { backgroundColor: 'rgba(27,29,25,0.12)', color: '#1B1D19' }
                      : { backgroundColor: '#5A877022', color: '#5A8770' }
                  }
                >
                  <Camera size={14} />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="text-[11px] font-extrabold leading-tight truncate">
                    Camera &amp; Framing
                  </div>
                  <div
                    className={`text-[10px] font-medium truncate ${
                      isCameraFramingOpen
                        ? 'text-[#1B1D19]/75'
                        : 'text-slate-600 dark:text-[#9AA39C]'
                    }`}
                  >
                    {activeAspect?.label ?? 'Free'} · FOV {Math.round(activeViewportFov)}°
                  </div>
                </div>
                <ChevronRight
                  size={13}
                  className={`shrink-0 ${
                    isCameraFramingOpen ? 'text-[#1B1D19]' : 'text-slate-500 dark:text-[#7E8981]'
                  }`}
                />
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
