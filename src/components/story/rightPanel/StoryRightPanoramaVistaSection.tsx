import React from 'react';
import {
  CloudFog,
  Compass,
  Dices,
  Mountain,
  RotateCcw,
  Snowflake,
  Trees,
} from 'lucide-react';
import {
  createDefaultStoryPanoramaVista,
  type StoryLookSettings,
  type StoryPanoramaVistaSettings,
  type StorySceneState,
} from '../../../types/maker';
import { STORY_PANORAMA_PRESETS } from '../../../three/story/storyPanoramaVista';
import {
  EMBOSSED_TAB_BASE,
  EMBOSSED_TAB_DARK,
  EMBOSSED_TAB_DARKER,
  EMBOSSED_TAB_GREEN,
  EMBOSSED_TAB_YELLOW,
} from '../../world/DrawnWorldIcons';
import { SliderNumericPair } from './StoryRightShared';

const MOUNTAIN_SWATCHES = ['#5B6C7D', '#4A6359', '#5C8253', '#5E606B', '#A85F3B', '#55707A'];
const TREE_SWATCHES = ['#355E3F', '#2D593A', '#426F3D', '#7A6332', '#3B6662', '#8B4D2B'];

export interface StoryRightPanoramaVistaSectionProps {
  sceneState: StorySceneState;
  onUpdateLook: (patch: Partial<StoryLookSettings>) => void;
}

export const StoryRightPanoramaVistaSection: React.FC<StoryRightPanoramaVistaSectionProps> = ({
  sceneState,
  onUpdateLook,
}) => {
  const look = sceneState.look;
  const panorama: StoryPanoramaVistaSettings = createDefaultStoryPanoramaVista(look.panorama);
  const patchPanorama = (patch: Partial<StoryPanoramaVistaSettings>) =>
    onUpdateLook({ panorama: { ...panorama, ...patch } });

  return (
    <div className="space-y-3 text-slate-900 dark:text-[#ECEFEA]">
      {/* Enable / Master Toggle */}
      <div className="p-3 rounded-2xl bg-[#E7ECE5]/85 dark:bg-[#161A17] border border-[#BAC4BB] dark:border-[#2C352F] space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-xs font-display font-extrabold uppercase tracking-wider text-[#856A28] dark:text-[#DEC37E]">
            <Mountain size={14} />
            <span>Distant Panorama</span>
          </div>
          <button
            type="button"
            onClick={() => patchPanorama({ enabled: !panorama.enabled })}
            className={`px-2.5 py-1 rounded-lg text-[10px] font-extrabold uppercase ${EMBOSSED_TAB_BASE} ${
              panorama.enabled ? EMBOSSED_TAB_GREEN : EMBOSSED_TAB_DARKER
            }`}
          >
            {panorama.enabled ? 'On' : 'Off'}
          </button>
        </div>

        {/* Visual Panorama Presets */}
        <div className="grid grid-cols-2 gap-1.5">
          {STORY_PANORAMA_PRESETS.map((preset) => {
            const active = panorama.enabled && panorama.presetId === preset.id;
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => patchPanorama({ ...preset.patch, enabled: true })}
                className={`p-2 rounded-xl border text-left space-y-1 transition-colors ${
                  active
                    ? 'bg-[#DEC37E]/18 border-[#DEC37E]'
                    : 'bg-[#DCE3DA]/65 dark:bg-[#1E2420] border-[#BAC4BB] dark:border-[#2C352F] hover:border-[#DEC37E]/65'
                }`}
              >
                <div
                  className="h-5 w-full rounded-lg border border-black/15"
                  style={{
                    background: `linear-gradient(180deg, ${preset.swatchTop} 0%, ${preset.swatchMid} 55%, ${preset.swatchBot} 100%)`,
                  }}
                />
                <div className="text-[11px] font-extrabold leading-tight truncate">
                  {preset.label}
                </div>
                <div className="text-[9.5px] text-slate-600 dark:text-[#9AA39C] truncate">
                  {preset.subtitle}
                </div>
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() =>
              patchPanorama({ seed: Math.floor(Math.random() * 90000) + 100, enabled: true })
            }
            className={`flex-1 py-1.5 px-2 rounded-lg text-[10px] font-extrabold inline-flex items-center justify-center gap-1 ${EMBOSSED_TAB_BASE} ${EMBOSSED_TAB_DARK}`}
          >
            <Dices size={12} />
            <span>Re-Roll Peaks</span>
          </button>
          <button
            type="button"
            onClick={() => onUpdateLook({ panorama: createDefaultStoryPanoramaVista({ enabled: false }) })}
            className={`py-1.5 px-2.5 rounded-lg text-[10px] font-extrabold inline-flex items-center justify-center gap-1 ${EMBOSSED_TAB_BASE} ${EMBOSSED_TAB_DARKER}`}
          >
            <RotateCcw size={11} />
            <span>Reset</span>
          </button>
        </div>
      </div>

      {/* Position, Rotation & Framing */}
      <div className="p-3 rounded-2xl bg-[#E7ECE5]/85 dark:bg-[#161A17] border border-[#BAC4BB] dark:border-[#2C352F] space-y-2.5">
        <div className="flex items-center gap-1.5 text-[11px] font-display font-extrabold uppercase tracking-wider text-[#3E6450] dark:text-[#7FA992]">
          <Compass size={13} />
          <span>Position &amp; Framing</span>
        </div>

        <SliderNumericPair
          label="Rotate Horizon"
          value={panorama.rotationDeg}
          min={0}
          max={360}
          step={1}
          unit="°"
          onChange={(rotationDeg) => patchPanorama({ rotationDeg })}
        />
        <SliderNumericPair
          label="Distance"
          value={panorama.distance}
          min={42}
          max={300}
          step={2}
          unit="m"
          onChange={(distance) => patchPanorama({ distance })}
        />
        <SliderNumericPair
          label="Elevation"
          value={panorama.elevationY}
          min={-24}
          max={24}
          step={0.5}
          unit="m"
          onChange={(elevationY) => patchPanorama({ elevationY })}
        />
      </div>

      {/* Mountains & Snowcaps */}
      <div className="p-3 rounded-2xl bg-[#E7ECE5]/85 dark:bg-[#161A17] border border-[#BAC4BB] dark:border-[#2C352F] space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-[11px] font-display font-extrabold uppercase tracking-wider text-[#3E6450] dark:text-[#7FA992]">
            <Mountain size={13} />
            <span>Mountains &amp; Snowcaps</span>
          </div>
          <button
            type="button"
            onClick={() => patchPanorama({ snowCapped: !panorama.snowCapped })}
            className={`px-2 py-0.5 rounded-lg text-[10px] font-extrabold inline-flex items-center gap-1 ${EMBOSSED_TAB_BASE} ${
              panorama.snowCapped ? EMBOSSED_TAB_YELLOW : EMBOSSED_TAB_DARK
            }`}
          >
            <Snowflake size={10} />
            <span>{panorama.snowCapped ? 'Snow On' : 'Snow Off'}</span>
          </button>
        </div>

        <SliderNumericPair
          label="Peak Height"
          value={panorama.mountainScale}
          min={0.25}
          max={2.5}
          step={0.05}
          unit="×"
          onChange={(mountainScale) => patchPanorama({ mountainScale })}
        />
        <SliderNumericPair
          label="Mountain Fullness"
          value={Math.round(panorama.mountainDensity * 100)}
          min={0}
          max={100}
          step={2}
          unit="%"
          onChange={(v) => patchPanorama({ mountainDensity: v / 100 })}
        />
        {panorama.snowCapped && (
          <SliderNumericPair
            label="Snowcap Reach"
            value={Math.round(panorama.snowAmount * 100)}
            min={0}
            max={100}
            step={2}
            unit="%"
            onChange={(v) => patchPanorama({ snowAmount: v / 100 })}
          />
        )}

        <div className="flex items-center justify-between gap-2 pt-0.5">
          <span className="text-[11px] font-bold text-slate-700 dark:text-[#CBD4CC]">
            Rock Tint
          </span>
          <div className="flex items-center gap-1">
            {MOUNTAIN_SWATCHES.map((hex) => (
              <button
                key={hex}
                type="button"
                onClick={() => patchPanorama({ mountainColor: hex })}
                style={{ backgroundColor: hex }}
                className={`w-4 h-4 rounded-full border ${
                  panorama.mountainColor.toLowerCase() === hex.toLowerCase()
                    ? 'border-white ring-2 ring-[#DEC37E]'
                    : 'border-black/25'
                }`}
                aria-label={`Mountain color ${hex}`}
              />
            ))}
            <input
              type="color"
              value={panorama.mountainColor}
              onChange={(e) => patchPanorama({ mountainColor: e.target.value })}
              className="w-5 h-5 rounded cursor-pointer border-0 bg-transparent"
            />
          </div>
        </div>
      </div>

      {/* Distant Trees */}
      <div className="p-3 rounded-2xl bg-[#E7ECE5]/85 dark:bg-[#161A17] border border-[#BAC4BB] dark:border-[#2C352F] space-y-2.5">
        <div className="flex items-center gap-1.5 text-[11px] font-display font-extrabold uppercase tracking-wider text-[#3E6450] dark:text-[#7FA992]">
          <Trees size={13} />
          <span>Distant Forest Ring</span>
        </div>
        <SliderNumericPair
          label="Tree Density"
          value={Math.round(panorama.treeDensity * 100)}
          min={0}
          max={100}
          step={2}
          unit="%"
          onChange={(v) => patchPanorama({ treeDensity: v / 100 })}
        />
        <SliderNumericPair
          label="Tree Scale"
          value={panorama.treeScale}
          min={0.4}
          max={2.2}
          step={0.05}
          unit="×"
          onChange={(treeScale) => patchPanorama({ treeScale })}
        />
        <div className="flex items-center justify-between gap-2 pt-0.5">
          <span className="text-[11px] font-bold text-slate-700 dark:text-[#CBD4CC]">
            Forest Tint
          </span>
          <div className="flex items-center gap-1">
            {TREE_SWATCHES.map((hex) => (
              <button
                key={hex}
                type="button"
                onClick={() => patchPanorama({ treeColor: hex })}
                style={{ backgroundColor: hex }}
                className={`w-4 h-4 rounded-full border ${
                  panorama.treeColor.toLowerCase() === hex.toLowerCase()
                    ? 'border-white ring-2 ring-[#5A8770]'
                    : 'border-black/25'
                }`}
                aria-label={`Forest color ${hex}`}
              />
            ))}
            <input
              type="color"
              value={panorama.treeColor}
              onChange={(e) => patchPanorama({ treeColor: e.target.value })}
              className="w-5 h-5 rounded cursor-pointer border-0 bg-transparent"
            />
          </div>
        </div>
      </div>

      {/* Realistic Distance Fade & Horizon Valley Fog */}
      <div className="p-3 rounded-2xl bg-[#E7ECE5]/85 dark:bg-[#161A17] border border-[#BAC4BB] dark:border-[#2C352F] space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-[11px] font-display font-extrabold uppercase tracking-wider text-[#3E6450] dark:text-[#7FA992]">
            <CloudFog size={13} />
            <span>Distance Fade &amp; Fog</span>
          </div>
          <button
            type="button"
            onClick={() => patchPanorama({ fadeColor: '' })}
            className="text-[10px] font-bold text-[#3E6450] dark:text-[#7FA992] underline underline-offset-2"
          >
            Match Sky
          </button>
        </div>
        <SliderNumericPair
          label="Distance Fade"
          value={Math.round(panorama.distanceFade * 100)}
          min={0}
          max={100}
          step={2}
          unit="%"
          onChange={(v) => patchPanorama({ distanceFade: v / 100 })}
        />
        <SliderNumericPair
          label="Fade Falloff Curve"
          value={panorama.fadeFalloff}
          min={0.25}
          max={2.2}
          step={0.05}
          onChange={(fadeFalloff) => patchPanorama({ fadeFalloff })}
        />
        <SliderNumericPair
          label="Valley Mist / Fog"
          value={Math.round(panorama.horizonFog * 100)}
          min={0}
          max={100}
          step={2}
          unit="%"
          onChange={(v) => patchPanorama({ horizonFog: v / 100 })}
        />
        <div className="flex items-center justify-between gap-2 pt-0.5">
          <span className="text-[11px] font-bold text-slate-700 dark:text-[#CBD4CC]">
            Haze / Fade Color
          </span>
          <input
            type="color"
            value={panorama.fadeColor || look.fogColor || look.skyColor || '#A8C4D8'}
            onChange={(e) => patchPanorama({ fadeColor: e.target.value })}
            className="w-7 h-6 rounded-lg cursor-pointer border border-[#BAC4BB] dark:border-[#2C352F] bg-transparent p-0"
          />
        </div>
      </div>
    </div>
  );
};
