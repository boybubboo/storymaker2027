import React from 'react';
import {
  Camera,
  Eye,
  Grid,
  Lightbulb,
  LightbulbOff,
  SlidersHorizontal,
  Sun,
} from 'lucide-react';
import {
  createDefaultStoryCinemaRender,
  type StoryAspectPresetId,
  type StoryCinemaRenderSettings,
  type StoryInstagramAspectVariant,
  type StoryLightItem,
  type StoryLookSettings,
  type StoryRenderStyle,
  type StorySceneState,
} from '../../../types/maker';
import {
  clampNum,
  resolveStoryCinemaSettings,
  STORY_ASPECT_PRESETS,
  STORY_INSTAGRAM_VARIANTS,
  type StoryCameraFramingPreset,
} from '../storyHelpers';
import { STORY_CINEMA_IBL_PRESETS } from '../../../three/story/storyCinemaEnvironment';
import { SunShadowLightSphere } from './SunShadowLightSphere';
import {
  EMBOSSED_TAB_BASE,
  EMBOSSED_TAB_DARK,
  EMBOSSED_TAB_DARKER,
  EMBOSSED_TAB_GREEN,
  EMBOSSED_TAB_YELLOW,
} from '../../world/DrawnWorldIcons';

export interface StoryRightSunShadowsSectionProps {
  sceneState: StorySceneState;
  onUpdateLook: (patch: Partial<StoryLookSettings>) => void;
  onUpdateLight: (id: string, patch: Partial<StoryLightItem>) => void;
  onApplySunPreset?: (azimuthDeg: number, elevationDeg: number) => void;
  onSelectLight: (id: string) => void;
}

export const StoryRightSunShadowsSection: React.FC<StoryRightSunShadowsSectionProps> = ({
  sceneState,
  onUpdateLook,
  onUpdateLight,
  onApplySunPreset,
  onSelectLight,
}) => {
  const look = sceneState.look;
  const keySunLight =
    sceneState.lights.find((l) => l.id === 'light_key_sun' || l.id === 'key_light') ??
    sceneState.lights.find((l) => l.kind === 'directional') ??
    sceneState.lights[0] ??
    null;

  const soloId = look.soloLightId ?? null;
  const isSunSolo = Boolean(keySunLight && soloId === keySunLight.id);
  const isAmbientSolo = soloId === 'ambient';
  const isIblSolo = soloId === 'ibl';
  const isRimSolo = soloId === 'rim';
  const toggleSolo = (id: string) => {
    const turningOn = soloId !== id;
    if (turningOn && keySunLight && id === keySunLight.id && !keySunLight.visible) {
      onUpdateLight(keySunLight.id, { visible: true });
    }
    onUpdateLook({ soloLightId: turningOn ? id : null });
  };

  const ambientPct = Math.round((look.ambientFill ?? 0.95) * 100);
  const keySunHidden = Boolean(keySunLight && keySunLight.visible === false);
  const keySunIsolated = Boolean(keySunLight && keySunLight.isolateToTarget && keySunLight.assignedItemId);
  const keySunMutedBySolo = Boolean(keySunLight && soloId && soloId !== keySunLight.id);
  const shadowsOn = keySunLight ? keySunLight.castShadow !== false : true;
  const shadowsEffectivelyOn = Boolean(shadowsOn && !keySunHidden && !keySunIsolated && !keySunMutedBySolo);
  const cinema = resolveStoryCinemaSettings(look);
  const patchCinema = (patch: Partial<StoryCinemaRenderSettings>) =>
    onUpdateLook({
      cinema: {
        ...createDefaultStoryCinemaRender(),
        ...cinema,
        ...patch,
      },
    });
  const liveSunElDeg = (() => {
    if (!keySunLight) return look.sunElevationDeg ?? 46;
    const dx = keySunLight.position[0] - keySunLight.target[0];
    const dy = keySunLight.position[1] - keySunLight.target[1];
    const dz = keySunLight.position[2] - keySunLight.target[2];
    const dist = Math.hypot(dx, dy, dz);
    if (dist <= 0.2) return look.sunElevationDeg ?? 46;
    return Math.round(
      clampNum((Math.asin(clampNum(dy / dist, -1, 1)) * 180) / Math.PI, 8, 85)
    );
  })();
  const sphereSoloMode: 'none' | 'sun' | 'ambient' | 'ibl' | 'rim' | 'other' = !soloId
    ? 'none'
    : isSunSolo
    ? 'sun'
    : isAmbientSolo
    ? 'ambient'
    : isIblSolo
    ? 'ibl'
    : isRimSolo
    ? 'rim'
    : 'other';

  return (
    <div className="space-y-3">
      {soloId && (
        <div className="rounded-xl px-3 py-2 border border-[#DEC37E]/80 bg-[#DEC37E]/15 flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 min-w-0">
            <Lightbulb size={13} className="text-[#856A28] dark:text-[#DEC37E] shrink-0" />
            <span className="text-[11px] font-bold text-[#6E561D] dark:text-[#F4E3B4] truncate">
              Solo:{' '}
              {soloId === 'ambient'
                ? 'Ambient Fill'
                : soloId === 'ibl'
                ? 'Environment IBL'
                : soloId === 'rim'
                ? 'Rim Backlight'
                : sceneState.lights.find((l) => l.id === soloId)?.name ?? 'Light'}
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

      {/* Direct Sun & Shadows Card */}
      <div className="rounded-xl bg-[#D8E0D6] dark:bg-[#161A17] border border-[#BAC4BB] dark:border-[#2C352F] p-3 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-700 dark:text-[#C5CCC6]">
            <Sun size={13} className="text-[#9E7D2B] dark:text-[#DEC37E]" />
            <span>Direct Sun &amp; Shadows</span>
          </div>
          {keySunLight && (
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => toggleSolo(keySunLight.id)}
                title="Isolate Direct Sun so you can inspect its exact light & shadow contribution"
                className={`px-2 py-0.5 rounded-md text-[10px] font-bold inline-flex items-center gap-1 ${EMBOSSED_TAB_BASE} ${
                  isSunSolo ? EMBOSSED_TAB_YELLOW : EMBOSSED_TAB_DARK
                }`}
              >
                {isSunSolo ? <Lightbulb size={10} /> : <LightbulbOff size={10} />}
                <span>Solo</span>
              </button>
              <button
                type="button"
                onClick={() => onSelectLight(keySunLight.id)}
                className={`px-2 py-0.5 rounded-md text-[10px] font-bold ${EMBOSSED_TAB_BASE} ${EMBOSSED_TAB_DARK}`}
              >
                Select
              </button>
            </div>
          )}
        </div>

        {keySunLight && (keySunHidden || keySunIsolated) && (
          <div className="rounded-lg px-2.5 py-2 border border-amber-500/60 bg-amber-500/15 flex items-center justify-between gap-2">
            <span className="text-[10px] font-bold text-amber-900 dark:text-amber-200 leading-tight">
              {keySunHidden
                ? 'Direct Sun is turned off — light & shadows are hidden.'
                : 'Direct Sun is isolated to one character — global shadows are off.'}
            </span>
            <button
              type="button"
              onClick={() =>
                onUpdateLight(
                  keySunLight.id,
                  keySunHidden ? { visible: true } : { isolateToTarget: false }
                )
              }
              className={`px-2 py-0.5 rounded-md text-[10px] font-bold shrink-0 ${EMBOSSED_TAB_BASE} ${EMBOSSED_TAB_YELLOW}`}
            >
              {keySunHidden ? 'Turn On' : 'Un-isolate'}
            </button>
          </div>
        )}

        {/* Interactive Light & Shadow Preview Sphere */}
        <SunShadowLightSphere
          sunAngleDeg={look.sunAngleDeg ?? 42}
          sunElevationDeg={liveSunElDeg}
          sunColor={keySunLight?.color ?? '#FFF8E7'}
          sunIntensity={keySunLight?.intensity ?? 1.8}
          sunSoftness={keySunLight?.softness ?? 0.35}
          sunActive={!keySunHidden && !keySunIsolated}
          shadowsActive={shadowsEffectivelyOn}
          exposure={look.exposure ?? 1.05}
          contrast={look.contrast ?? 1.04}
          ambientFill={look.ambientFill ?? 0.95}
          rimIntensity={cinema.rimLightIntensity ?? 0.45}
          rimColor={cinema.rimLightColor || '#F3C454'}
          iblIntensity={cinema.iblIntensity ?? 1.0}
          soloMode={sphereSoloMode}
          onChangeSunDirection={(sunAngleDeg, sunElevationDeg) =>
            onUpdateLook({ sunAngleDeg, sunElevationDeg })
          }
        />

        {/* Direction Presets */}
        {onApplySunPreset && (
          <div className="grid grid-cols-2 gap-1.5">
            {[
              { label: '3/4 Front-Right', az: 38, el: 48 },
              { label: '3/4 Front-Left', az: 322, el: 48 },
              { label: 'High Overhead', az: 30, el: 74 },
              { label: 'Back Rim', az: 160, el: 34 },
            ].map((sp) => (
              <button
                key={sp.label}
                type="button"
                onClick={() => onApplySunPreset(sp.az, sp.el)}
                className={`py-1.5 rounded-lg text-[10px] font-bold ${EMBOSSED_TAB_BASE} ${EMBOSSED_TAB_DARKER}`}
              >
                {sp.label}
              </button>
            ))}
          </div>
        )}

        <label className="block space-y-1">
          <div className="flex justify-between text-[11px] font-semibold text-slate-600 dark:text-[#9AA39C]">
            <span>Sun Angle</span>
            <span className="font-mono text-[#856A28] dark:text-[#DEC37E]">
              {Math.round(look.sunAngleDeg ?? 42)}°
            </span>
          </div>
          <input
            type="range"
            min={0}
            max={360}
            step={1}
            value={Math.round(look.sunAngleDeg ?? 42)}
            onChange={(e) => {
              const deg = Number(e.target.value);
              onUpdateLook({ sunAngleDeg: deg });
            }}
            className="w-full accent-[#DEC37E]"
          />
        </label>

        {keySunLight && (
          <>
            <label className="block space-y-1">
              <div className="flex justify-between text-[11px] font-semibold text-slate-600 dark:text-[#9AA39C]">
                <span>Sun Height</span>
                <span className="font-mono text-[#856A28] dark:text-[#DEC37E]">
                  {keySunLight.position[1].toFixed(1)}m
                </span>
              </div>
              <input
                type="range"
                min={1.2}
                max={20}
                step={0.2}
                value={keySunLight.position[1]}
                onChange={(e) =>
                  onUpdateLight(keySunLight.id, {
                    position: [
                      keySunLight.position[0],
                      Number(e.target.value),
                      keySunLight.position[2],
                    ],
                  })
                }
                className="w-full accent-[#DEC37E]"
              />
            </label>

            <label className="block space-y-1">
              <div className="flex justify-between text-[11px] font-semibold text-slate-600 dark:text-[#9AA39C]">
                <span>Sun Strength</span>
                <span className="font-mono text-[#856A28] dark:text-[#DEC37E]">
                  {Math.round((keySunLight.intensity ?? 1.8) * 50)}%
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={4.5}
                step={0.05}
                value={keySunLight.intensity ?? 1.8}
                onChange={(e) =>
                  onUpdateLight(keySunLight.id, { intensity: Number(e.target.value) })
                }
                className="w-full accent-[#DEC37E]"
              />
            </label>

            <div className="flex items-center justify-between pt-0.5">
              <span className="text-[11px] font-semibold text-slate-600 dark:text-[#9AA39C]">
                Sun Color
              </span>
              <div className="flex items-center gap-1.5">
                {['#FFF8E7', '#FFD59E', '#A8C8FF', '#FF9F6E'].map((hex) => (
                  <button
                    key={hex}
                    type="button"
                    onClick={() => onUpdateLight(keySunLight.id, { color: hex })}
                    title={hex}
                    className={`w-4 h-4 rounded-full border ${
                      keySunLight.color.toUpperCase() === hex
                        ? 'border-slate-900 dark:border-white scale-110'
                        : 'border-black/25'
                    }`}
                    style={{ backgroundColor: hex }}
                  />
                ))}
                <input
                  type="color"
                  value={keySunLight.color}
                  onChange={(e) => onUpdateLight(keySunLight.id, { color: e.target.value })}
                  className="w-5 h-5 rounded cursor-pointer border-0 bg-transparent"
                />
              </div>
            </div>
          </>
        )}

        <div className="pt-2 border-t border-[#BAC4BB]/70 dark:border-[#2C352F]/70 space-y-2">
          {keySunLight && (
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold text-slate-600 dark:text-[#9AA39C]">
                Cast Shadows
              </span>
              <button
                type="button"
                onClick={() => onUpdateLight(keySunLight.id, { castShadow: !shadowsOn })}
                className={`px-2.5 py-0.5 rounded-md text-[10px] font-bold ${EMBOSSED_TAB_BASE} ${
                  shadowsEffectivelyOn ? EMBOSSED_TAB_GREEN : EMBOSSED_TAB_DARK
                }`}
              >
                {shadowsEffectivelyOn ? 'On' : shadowsOn ? 'Muted' : 'Off'}
              </button>
            </div>
          )}

          {shadowsOn && (
            <label className="block space-y-1">
              <div className="flex justify-between text-[11px] font-semibold text-slate-600 dark:text-[#9AA39C]">
                <span>Shadow Area</span>
                <span className="font-mono text-[#856A28] dark:text-[#DEC37E]">
                  {Math.round(look.shadowSpread ?? (sceneState.worldImported ? 22 : 10))}m
                </span>
              </div>
              <input
                type="range"
                min={6}
                max={36}
                step={1}
                value={look.shadowSpread ?? (sceneState.worldImported ? 22 : 10)}
                onChange={(e) => onUpdateLook({ shadowSpread: Number(e.target.value) })}
                className="w-full accent-[#DEC37E]"
              />
            </label>
          )}
        </div>
      </div>

      {/* Exposure & Fill Lighting Card */}
      <div className="rounded-xl bg-[#D8E0D6] dark:bg-[#161A17] border border-[#BAC4BB] dark:border-[#2C352F] p-3 space-y-2.5">
        <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-700 dark:text-[#C5CCC6]">
          <SlidersHorizontal size={12} className="text-[#4F7D66] dark:text-[#7FA992]" />
          <span>Exposure &amp; Fill Balance</span>
        </div>

        <label className="block space-y-1">
          <div className="flex justify-between text-[11px] font-semibold text-slate-600 dark:text-[#9AA39C]">
            <span>Scene Exposure</span>
            <span className="font-mono text-[#856A28] dark:text-[#DEC37E]">
              {(look.exposure ?? 1.05).toFixed(2)}
            </span>
          </div>
          <input
            type="range"
            min={0.5}
            max={2.0}
            step={0.05}
            value={look.exposure ?? 1.05}
            onChange={(e) => onUpdateLook({ exposure: Number(e.target.value) })}
            className="w-full accent-[#DEC37E]"
          />
        </label>

        {/* Ambient Fill */}
        <label className="block space-y-1 pt-1 border-t border-[#BAC4BB]/60 dark:border-[#2C352F]/60">
          <div className="flex items-center justify-between gap-1.5 text-[11px] font-semibold text-slate-600 dark:text-[#9AA39C]">
            <div className="flex items-center gap-1.5">
              <span>Ambient Fill</span>
              <button
                type="button"
                onClick={(e) => {
                  e.preventDefault();
                  toggleSolo('ambient');
                }}
                className={`px-1.5 py-0.5 rounded text-[9px] font-bold ${EMBOSSED_TAB_BASE} ${
                  isAmbientSolo ? EMBOSSED_TAB_YELLOW : EMBOSSED_TAB_DARK
                }`}
              >
                Solo
              </button>
            </div>
            <span className="font-mono text-[#856A28] dark:text-[#DEC37E]">{ambientPct}%</span>
          </div>
          <input
            type="range"
            min={0}
            max={2.0}
            step={0.05}
            value={look.ambientFill ?? 0.95}
            onChange={(e) => onUpdateLook({ ambientFill: Number(e.target.value) })}
            className="w-full accent-[#5A8770]"
          />
        </label>

        {/* Studio IBL (Lighting Dome) */}
        <div className="pt-2 border-t border-[#BAC4BB]/60 dark:border-[#2C352F]/60 space-y-2">
          <label className="block space-y-1">
            <div className="flex items-center justify-between gap-1.5 text-[11px] font-semibold text-slate-600 dark:text-[#9AA39C]">
              <div className="flex items-center gap-1.5">
                <span>Studio IBL</span>
                <button
                  type="button"
                  onClick={(e) => {
                    e.preventDefault();
                    toggleSolo('ibl');
                  }}
                  className={`px-1.5 py-0.5 rounded text-[9px] font-bold inline-flex items-center gap-0.5 ${EMBOSSED_TAB_BASE} ${
                    isIblSolo ? EMBOSSED_TAB_YELLOW : EMBOSSED_TAB_DARK
                  }`}
                >
                  {isIblSolo ? <Lightbulb size={9} /> : <LightbulbOff size={9} />}
                  <span>Solo</span>
                </button>
              </div>
              <span className="font-mono text-[#856A28] dark:text-[#DEC37E]">
                {Math.round((cinema.iblIntensity ?? 1.0) * 100)}%
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={2.2}
              step={0.05}
              value={cinema.iblIntensity ?? 1.0}
              onChange={(e) => patchCinema({ iblIntensity: Number(e.target.value) })}
              className="w-full accent-[#5A8770]"
            />
          </label>

          {isIblSolo && (
            <div className="rounded-lg bg-[#C9D3C7]/60 dark:bg-[#101612] border border-[#DEC37E]/50 p-2 space-y-2">
              <div className="text-[9.5px] font-bold uppercase tracking-wider text-[#6E561D] dark:text-[#DEC37E]">
                Lighting Dome Preset
              </div>
              <div className="grid grid-cols-3 gap-1">
                {STORY_CINEMA_IBL_PRESETS.map((dome) => {
                  const active = cinema.iblPreset === dome.id;
                  return (
                    <button
                      key={dome.id}
                      type="button"
                      onClick={() => patchCinema({ iblPreset: dome.id })}
                      className={`p-1 rounded-md border text-left space-y-0.5 transition-colors ${
                        active
                          ? 'bg-[#DEC37E]/25 border-[#DEC37E] text-slate-900 dark:text-[#F4E3B4]'
                          : 'bg-[#E3EBE1] dark:bg-[#161E18] border-[#BAC4BB] dark:border-[#2C352F] text-slate-700 dark:text-[#C5CCC6] hover:border-[#DEC37E]/60'
                      }`}
                    >
                      <div
                        className="h-2 w-full rounded-sm border border-black/25"
                        style={{
                          background: `linear-gradient(180deg, ${dome.swatchTop}, ${dome.swatchBottom})`,
                        }}
                      />
                      <div className="text-[8.5px] font-extrabold truncate whitespace-nowrap">
                        {dome.label}
                      </div>
                    </button>
                  );
                })}
              </div>
              <label className="block space-y-1">
                <div className="flex justify-between text-[10px] font-semibold text-slate-600 dark:text-[#9AA39C]">
                  <span>Catchlight Rotation</span>
                  <span className="font-mono text-[#856A28] dark:text-[#DEC37E]">
                    {Math.round(cinema.iblRotationDeg ?? 0)}°
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={360}
                  step={5}
                  value={cinema.iblRotationDeg ?? 0}
                  onChange={(e) => patchCinema({ iblRotationDeg: Number(e.target.value) })}
                  className="w-full accent-[#DEC37E]"
                />
              </label>
            </div>
          )}
        </div>

        {/* Silhouette Rim Backlight */}
        <div className="pt-2 border-t border-[#BAC4BB]/60 dark:border-[#2C352F]/60 space-y-2">
          <label className="block space-y-1">
            <div className="flex items-center justify-between gap-1.5 text-[11px] font-semibold text-slate-600 dark:text-[#9AA39C]">
              <div className="flex items-center gap-1.5">
                <span>Rim Light</span>
                <button
                  type="button"
                  onClick={(e) => {
                    e.preventDefault();
                    toggleSolo('rim');
                  }}
                  className={`px-1.5 py-0.5 rounded text-[9px] font-bold inline-flex items-center gap-0.5 ${EMBOSSED_TAB_BASE} ${
                    isRimSolo ? EMBOSSED_TAB_YELLOW : EMBOSSED_TAB_DARK
                  }`}
                >
                  {isRimSolo ? <Lightbulb size={9} /> : <LightbulbOff size={9} />}
                  <span>Solo</span>
                </button>
              </div>
              <span className="font-mono text-[#856A28] dark:text-[#DEC37E]">
                {Math.round((cinema.rimLightIntensity ?? 0.45) * 100)}%
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={2.2}
              step={0.05}
              value={cinema.rimLightIntensity ?? 0.45}
              onChange={(e) => patchCinema({ rimLightIntensity: Number(e.target.value) })}
              className="w-full accent-[#DEC37E]"
            />
          </label>

          {isRimSolo && (
            <div className="rounded-lg bg-[#C9D3C7]/60 dark:bg-[#101612] border border-[#DEC37E]/50 p-2 space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10px] font-semibold text-slate-600 dark:text-[#9AA39C]">
                  Rim Tint
                </span>
                <div className="flex items-center gap-1.5">
                  {['#FFE4A8', '#FF9F5A', '#93C5FD', '#A7F3D0'].map((hex) => (
                    <button
                      key={hex}
                      type="button"
                      onClick={() => patchCinema({ rimLightColor: hex })}
                      title={hex}
                      className={`w-4 h-4 rounded-full border ${
                        (cinema.rimLightColor || '#F3C454').toUpperCase() === hex
                          ? 'border-slate-900 dark:border-white scale-110'
                          : 'border-black/25'
                      }`}
                      style={{ backgroundColor: hex }}
                    />
                  ))}
                  <input
                    type="color"
                    aria-label="Rim light color"
                    value={cinema.rimLightColor || '#F3C454'}
                    onChange={(e) => patchCinema({ rimLightColor: e.target.value })}
                    className="w-5 h-5 rounded cursor-pointer border-0 bg-transparent"
                  />
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export interface StoryRightCameraFramingSectionProps {
  sceneState: StorySceneState;
  activeViewportFov: number;
  onUpdateLook: (patch: Partial<StoryLookSettings>) => void;
  onApplyCameraFraming: (preset: StoryCameraFramingPreset) => void;
  onChangeActiveFov: (fov: number) => void;
}

export const StoryRightCameraFramingSection: React.FC<StoryRightCameraFramingSectionProps> = ({
  sceneState,
  activeViewportFov,
  onUpdateLook,
  onApplyCameraFraming,
  onChangeActiveFov,
}) => {
  const look = sceneState.look;
  const activeAspectPreset: StoryAspectPresetId = look.aspectPreset ?? 'free';
  const activeInstagramVariant: StoryInstagramAspectVariant = look.instagramVariant ?? '4:5';
  const matteOpacityPct = Math.round((look.framingMatteOpacity ?? 0.72) * 100);
  const renderStyle: StoryRenderStyle = look.renderStyle ?? 'pbr';
  const contrast = look.contrast ?? 1.04;

  return (
    <div className="space-y-3">
      {/* Shot Framing & Lens */}
      <div className="rounded-xl bg-[#D8E0D6] dark:bg-[#161A17] border border-[#BAC4BB] dark:border-[#2C352F] p-3 space-y-2.5">
        <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-700 dark:text-[#C5CCC6]">
          <Camera size={12} className="text-[#4F7D66] dark:text-[#7FA992]" />
          <span>Shot Framing &amp; Lens</span>
        </div>

        <div className="grid grid-cols-2 gap-1.5">
          {(
            [
              { id: 'wide', label: 'Wide Shot' },
              { id: 'medium', label: 'Medium Shot' },
              { id: 'closeup', label: 'Close-Up' },
              { id: 'lowAngle', label: 'Low Angle' },
            ] as const
          ).map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => onApplyCameraFraming(f.id)}
              className={`py-1.5 rounded-lg text-[11px] font-bold ${EMBOSSED_TAB_BASE} ${EMBOSSED_TAB_DARKER}`}
            >
              {f.label}
            </button>
          ))}
        </div>

        <label className="block space-y-1">
          <div className="flex justify-between text-[11px] font-semibold text-slate-600 dark:text-[#9AA39C]">
            <span>Lens Field of View</span>
            <span className="font-mono text-[#856A28] dark:text-[#DEC37E]">
              {Math.round(activeViewportFov)}°
            </span>
          </div>
          <input
            type="range"
            min={24}
            max={75}
            step={1}
            value={Math.round(activeViewportFov)}
            onChange={(e) => onChangeActiveFov(Number(e.target.value))}
            className="w-full accent-[#DEC37E]"
          />
        </label>

        {/* Aspect Framing */}
        <div className="pt-2 border-t border-[#BAC4BB]/70 dark:border-[#2C352F]/70 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold text-slate-600 dark:text-[#9AA39C]">
              Aspect Framing
            </span>
            <button
              type="button"
              onClick={() =>
                onUpdateLook({ framingRuleOfThirds: !look.framingRuleOfThirds })
              }
              className={`px-2 py-0.5 rounded-md text-[10px] font-bold inline-flex items-center gap-1 ${EMBOSSED_TAB_BASE} ${
                look.framingRuleOfThirds ? EMBOSSED_TAB_YELLOW : EMBOSSED_TAB_DARK
              }`}
              title="Overlay a subtle Rule of Thirds composition grid"
            >
              <Grid size={10} />
              <span>Thirds</span>
            </button>
          </div>

          <div className="grid grid-cols-3 gap-1">
            {STORY_ASPECT_PRESETS.map((ap) => {
              const active = activeAspectPreset === ap.id;
              return (
                <button
                  key={ap.id}
                  type="button"
                  onClick={() => onUpdateLook({ aspectPreset: ap.id })}
                  title={ap.hint}
                  className={`py-1.5 px-1.5 rounded-lg text-[10px] flex flex-col items-center leading-tight ${EMBOSSED_TAB_BASE} ${
                    active ? EMBOSSED_TAB_YELLOW : EMBOSSED_TAB_DARK
                  }`}
                >
                  <span className="font-bold truncate max-w-full">{ap.label}</span>
                  <span className="text-[9px] opacity-80 truncate max-w-full">{ap.hint}</span>
                </button>
              );
            })}
          </div>

          {activeAspectPreset === 'instagram' && (
            <div className="grid grid-cols-3 gap-1">
              {STORY_INSTAGRAM_VARIANTS.map((iv) => {
                const active = activeInstagramVariant === iv.id;
                return (
                  <button
                    key={iv.id}
                    type="button"
                    onClick={() => onUpdateLook({ instagramVariant: iv.id })}
                    className={`py-1 px-1.5 rounded-lg text-[10px] font-bold ${EMBOSSED_TAB_BASE} ${
                      active ? EMBOSSED_TAB_GREEN : EMBOSSED_TAB_DARKER
                    }`}
                  >
                    {iv.label}
                  </button>
                );
              })}
            </div>
          )}

          {activeAspectPreset === 'custom' && (
            <div className="flex items-center gap-1.5 text-[10px]">
              <span className="font-semibold text-slate-600 dark:text-[#9AA39C]">W : H</span>
              <input
                type="number"
                min={1}
                max={40}
                step={0.1}
                value={look.customAspectWidth ?? 16}
                onChange={(e) =>
                  onUpdateLook({
                    customAspectWidth: clampNum(Number(e.target.value) || 16, 1, 40),
                  })
                }
                className="w-16 px-2 py-1 rounded-md bg-white dark:bg-[#111412] border border-[#BAC4BB] dark:border-[#2C352F] text-slate-900 dark:text-[#ECEFEA] font-mono"
              />
              <span className="font-bold text-slate-500">:</span>
              <input
                type="number"
                min={1}
                max={40}
                step={0.1}
                value={look.customAspectHeight ?? 9}
                onChange={(e) =>
                  onUpdateLook({
                    customAspectHeight: clampNum(Number(e.target.value) || 9, 1, 40),
                  })
                }
                className="w-16 px-2 py-1 rounded-md bg-white dark:bg-[#111412] border border-[#BAC4BB] dark:border-[#2C352F] text-slate-900 dark:text-[#ECEFEA] font-mono"
              />
            </div>
          )}

          {activeAspectPreset !== 'free' && (
            <label className="block space-y-1">
              <div className="flex justify-between text-[11px] font-semibold text-slate-600 dark:text-[#9AA39C]">
                <span>Crop Matte Darkness</span>
                <span className="font-mono text-[#856A28] dark:text-[#DEC37E]">
                  {matteOpacityPct}%
                </span>
              </div>
              <input
                type="range"
                min={0.15}
                max={0.96}
                step={0.05}
                value={look.framingMatteOpacity ?? 0.72}
                onChange={(e) => onUpdateLook({ framingMatteOpacity: Number(e.target.value) })}
                className="w-full accent-[#DEC37E]"
              />
            </label>
          )}
        </div>

        <div className="flex items-center justify-between pt-2 border-t border-[#BAC4BB]/70 dark:border-[#2C352F]/70">
          <span className="text-[11px] font-semibold text-slate-600 dark:text-[#9AA39C]">
            Lens Vignette
          </span>
          <button
            type="button"
            onClick={() => onUpdateLook({ vignetteEnabled: !look.vignetteEnabled })}
            className={`px-2.5 py-0.5 rounded-md text-[10px] font-bold ${EMBOSSED_TAB_BASE} ${
              look.vignetteEnabled ? EMBOSSED_TAB_GREEN : EMBOSSED_TAB_DARK
            }`}
          >
            {look.vignetteEnabled ? 'On' : 'Off'}
          </button>
        </div>
      </div>

      {/* Surface Finish & Contrast */}
      <div className="rounded-xl bg-[#D8E0D6] dark:bg-[#161A17] border border-[#BAC4BB] dark:border-[#2C352F] p-3 space-y-2.5">
        <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-700 dark:text-[#C5CCC6]">
          <Eye size={12} className="text-[#4F7D66] dark:text-[#7FA992]" />
          <span>Surface Finish &amp; Contrast</span>
        </div>

        <div className="grid grid-cols-3 gap-1">
          {(
            [
              { id: 'pbr', label: 'Standard' },
              { id: 'matte', label: 'Matte' },
              { id: 'stylized', label: 'Stylized' },
            ] as const
          ).map((mf) => (
            <button
              key={mf.id}
              type="button"
              onClick={() => onUpdateLook({ renderStyle: mf.id })}
              className={`py-1.5 rounded-lg text-[10px] font-bold ${EMBOSSED_TAB_BASE} ${
                renderStyle === mf.id ? EMBOSSED_TAB_YELLOW : EMBOSSED_TAB_DARK
              }`}
            >
              {mf.label}
            </button>
          ))}
        </div>

        <label className="block space-y-1">
          <div className="flex justify-between text-[11px] font-semibold text-slate-600 dark:text-[#9AA39C]">
            <span>Contrast</span>
            <span className="font-mono text-[#856A28] dark:text-[#DEC37E]">
              {Math.round(contrast * 100)}%
            </span>
          </div>
          <input
            type="range"
            min={0.75}
            max={1.4}
            step={0.02}
            value={contrast}
            onChange={(e) => onUpdateLook({ contrast: Number(e.target.value) })}
            className="w-full accent-[#DEC37E]"
          />
        </label>
      </div>
    </div>
  );
};
