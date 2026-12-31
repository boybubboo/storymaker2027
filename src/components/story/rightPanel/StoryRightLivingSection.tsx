import React from 'react';
import {
  Box,
  Bug,
  Eye,
  EyeOff,
  Feather,
  Fish,
  Focus,
  Mountain,
  RotateCcw,
  Sparkles,
  Trash2,
  TreePine,
  Wind,
} from 'lucide-react';
import {
  resetLivingGroup,
  toggleHiddenScatterId,
  updateLivingSceneControls,
  useLivingSceneControls,
  useLivingSceneSnapshot,
} from '../../../three/island/livingSceneControls';
import {
  EMBOSSED_TAB_BASE,
  EMBOSSED_TAB_DARK,
  EMBOSSED_TAB_GREEN,
  EMBOSSED_TAB_YELLOW,
} from '../../world/DrawnWorldIcons';
import { SliderNumericPair } from './StoryRightShared';

export interface StoryRightLivingSectionProps {
  element: 'fish' | 'dragonflies' | 'birds' | 'wind' | 'heroSetPiece';
  itemId?: string;
  label?: string;
  sub?: string;
  x?: number;
  z?: number;
  onOpenFxAssets?: () => void;
  onDeleteHeroSetPiece?: (id: string, label?: string) => void;
}

export const StoryRightLivingSection: React.FC<StoryRightLivingSectionProps> = ({
  element,
  itemId,
  label,
  sub,
  x,
  z,
  onOpenFxAssets,
  onDeleteHeroSetPiece,
}) => {
  const ctrl = useLivingSceneControls();
  const snap = useLivingSceneSnapshot();

  if (element === 'fish') {
    return (
      <div className="space-y-3">
        <div className="p-2.5 rounded-xl bg-[#D1E2CE]/75 dark:bg-[#0F1C14] border-2 border-[#365B43] space-y-2">
          <div className="flex items-center gap-2">
            <span className="text-[#3F6B82] dark:text-[#78B5C9] shrink-0">
              <Fish size={15} />
            </span>
            <div className="min-w-0 flex-1">
              <div className="text-xs font-extrabold truncate text-slate-900 dark:text-[#ECEFEA]">
                Brook Fish
              </div>
              <div className="text-[10px] font-bold text-slate-600 dark:text-[#9CB0A3]">
                {snap.fishCount} active ·{' '}
                {ctrl.fishSpecies === 'minnows'
                  ? 'native stream minnows'
                  : ctrl.fishSpecies === 'mixed'
                    ? 'minnows & mottled brook fish'
                    : ctrl.fishSpecies === 'koi'
                      ? 'orange & green mottled AI'
                      : 'brook preset species AI'}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-1.5">
            <button
              type="button"
              onClick={() => updateLivingSceneControls({ fishVisible: !ctrl.fishVisible })}
              className={`py-1.5 px-2 rounded-lg text-[10px] font-black inline-flex items-center justify-center gap-1 ${EMBOSSED_TAB_BASE} ${
                ctrl.fishVisible ? EMBOSSED_TAB_GREEN : EMBOSSED_TAB_DARK
              }`}
            >
              {ctrl.fishVisible ? <Eye size={12} /> : <EyeOff size={12} />}
              <span>{ctrl.fishVisible ? 'Visible' : 'Hidden'}</span>
            </button>
            <button
              type="button"
              onClick={() =>
                window.dispatchEvent(new CustomEvent('storymaker:toss-fish-food'))
              }
              title="Toss crumbs into the brook (shortcut: B)"
              className={`py-1.5 px-2 rounded-lg text-[10px] font-black inline-flex items-center justify-center gap-1 ${EMBOSSED_TAB_BASE} ${EMBOSSED_TAB_YELLOW}`}
            >
              <Sparkles size={12} />
              <span>Feed (B)</span>
            </button>
            <button
              type="button"
              onClick={() => resetLivingGroup('fish')}
              title="Reset all brook fish controls to defaults"
              className={`py-1.5 px-2 rounded-lg text-[10px] font-black inline-flex items-center justify-center gap-1 ${EMBOSSED_TAB_BASE} ${EMBOSSED_TAB_DARK}`}
            >
              <RotateCcw size={11} />
              <span>Reset</span>
            </button>
          </div>
        </div>

        <div className="p-2.5 rounded-xl bg-[#D1E2CE]/75 dark:bg-[#0F1C14] border-2 border-[#365B43] space-y-2.5">
          <div className="text-[10px] font-black uppercase tracking-wider text-emerald-900 dark:text-[#F3C454]">
            Species, Size &amp; Spread
          </div>
          <div className="grid grid-cols-4 gap-1">
            {(
              [
                { id: 'auto', label: 'Brook' },
                { id: 'minnows', label: 'Minnows' },
                { id: 'mixed', label: 'Mixed' },
                { id: 'koi', label: 'Koi' },
              ] as const
            ).map((opt) => {
              const active = ctrl.fishSpecies === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => updateLivingSceneControls({ fishSpecies: opt.id })}
                  className={`py-1 px-1 rounded-lg text-[9.5px] font-black ${EMBOSSED_TAB_BASE} ${
                    active ? EMBOSSED_TAB_GREEN : EMBOSSED_TAB_DARK
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
          <SliderNumericPair
            label="Fish Amount"
            value={ctrl.fishAmount}
            min={0}
            max={2.0}
            step={0.05}
            unit="×"
            onChange={(v) => updateLivingSceneControls({ fishAmount: v })}
          />
          <SliderNumericPair
            label="Fish Size"
            value={ctrl.fishSize}
            min={0.25}
            max={2.2}
            step={0.05}
            unit="×"
            onChange={(v) => updateLivingSceneControls({ fishSize: v })}
          />
          <SliderNumericPair
            label="Channel Spread"
            value={ctrl.fishSpread}
            min={0.25}
            max={1.8}
            step={0.05}
            unit="×"
            onChange={(v) => updateLivingSceneControls({ fishSpread: v })}
          />
          <SliderNumericPair
            label="Swim Depth"
            value={ctrl.fishDepth}
            min={0.08}
            max={0.65}
            step={0.01}
            unit="m"
            onChange={(v) => updateLivingSceneControls({ fishDepth: v })}
          />
        </div>

        <div className="p-2.5 rounded-xl bg-[#D1E2CE]/75 dark:bg-[#0F1C14] border-2 border-[#365B43] space-y-2.5">
          <div className="text-[10px] font-black uppercase tracking-wider text-emerald-900 dark:text-[#F3C454]">
            Movement &amp; Intelligence
          </div>
          <SliderNumericPair
            label="Swim Speed"
            value={ctrl.fishSpeed}
            min={0.2}
            max={2.5}
            step={0.05}
            unit="×"
            onChange={(v) => updateLivingSceneControls({ fishSpeed: v })}
          />
          <SliderNumericPair
            label="Tail Swish Boost"
            value={ctrl.fishTailBoost}
            min={0.4}
            max={2.2}
            step={0.05}
            unit="×"
            onChange={(v) => updateLivingSceneControls({ fishTailBoost: v })}
          />
          <SliderNumericPair
            label="Mouth Pucker Rate"
            value={ctrl.fishPuckerRate}
            min={0.0}
            max={2.5}
            step={0.05}
            unit="×"
            onChange={(v) => updateLivingSceneControls({ fishPuckerRate: v })}
          />
          <SliderNumericPair
            label="Spook Radius (0 = Brave)"
            value={ctrl.fishSpookRadius}
            min={0.0}
            max={8.5}
            step={0.1}
            unit="m"
            onChange={(v) => updateLivingSceneControls({ fishSpookRadius: v })}
          />
          <SliderNumericPair
            label="Food Sense Range"
            value={ctrl.fishFoodRange}
            min={2.0}
            max={18.0}
            step={0.5}
            unit="m"
            onChange={(v) => updateLivingSceneControls({ fishFoodRange: v })}
          />
        </div>
      </div>
    );
  }

  if (element === 'dragonflies') {
    return (
      <div className="space-y-3">
        <div className="p-2.5 rounded-xl bg-[#D1E2CE]/75 dark:bg-[#0F1C14] border-2 border-[#365B43] space-y-2">
          <div className="flex items-center gap-2">
            <span className="text-[#5A8770] dark:text-[#8BB59D] shrink-0">
              <Bug size={15} />
            </span>
            <div className="min-w-0 flex-1">
              <div className="text-xs font-extrabold truncate text-slate-900 dark:text-[#ECEFEA]">
                Water Dragonflies
              </div>
              <div className="text-[10px] font-bold text-slate-600 dark:text-[#9CB0A3]">
                {snap.dragonflyCount} hovering above the brook
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              onClick={() =>
                updateLivingSceneControls({ dragonfliesVisible: !ctrl.dragonfliesVisible })
              }
              className={`py-1.5 px-2 rounded-lg text-[10px] font-black inline-flex items-center justify-center gap-1 ${EMBOSSED_TAB_BASE} ${
                ctrl.dragonfliesVisible ? EMBOSSED_TAB_GREEN : EMBOSSED_TAB_DARK
              }`}
            >
              {ctrl.dragonfliesVisible ? <Eye size={12} /> : <EyeOff size={12} />}
              <span>{ctrl.dragonfliesVisible ? 'Visible' : 'Hidden'}</span>
            </button>
            <button
              type="button"
              onClick={() => resetLivingGroup('dragonflies')}
              className={`py-1.5 px-2 rounded-lg text-[10px] font-black inline-flex items-center justify-center gap-1 ${EMBOSSED_TAB_BASE} ${EMBOSSED_TAB_DARK}`}
            >
              <RotateCcw size={11} />
              <span>Reset</span>
            </button>
          </div>
        </div>

        <div className="p-2.5 rounded-xl bg-[#D1E2CE]/75 dark:bg-[#0F1C14] border-2 border-[#365B43] space-y-2.5">
          <div className="text-[10px] font-black uppercase tracking-wider text-emerald-900 dark:text-[#F3C454]">
            Size &amp; Spread
          </div>
          <SliderNumericPair
            label="Dragonfly Size (0.64× natural)"
            value={ctrl.dragonflySize}
            min={0.28}
            max={2.4}
            step={0.04}
            unit="×"
            onChange={(v) => updateLivingSceneControls({ dragonflySize: v })}
          />
          <SliderNumericPair
            label="Dart &amp; Drift Spread"
            value={ctrl.dragonflySpread}
            min={0.2}
            max={2.5}
            step={0.05}
            unit="×"
            onChange={(v) => updateLivingSceneControls({ dragonflySpread: v })}
          />
          <SliderNumericPair
            label="Hover Height Offset"
            value={ctrl.dragonflyHeightOffset}
            min={-0.3}
            max={1.8}
            step={0.05}
            unit="m"
            onChange={(v) => updateLivingSceneControls({ dragonflyHeightOffset: v })}
          />
        </div>

        <div className="p-2.5 rounded-xl bg-[#D1E2CE]/75 dark:bg-[#0F1C14] border-2 border-[#365B43] space-y-2.5">
          <div className="text-[10px] font-black uppercase tracking-wider text-emerald-900 dark:text-[#F3C454]">
            Flight &amp; Wings
          </div>
          <SliderNumericPair
            label="Flight Speed"
            value={ctrl.dragonflySpeed}
            min={0.2}
            max={2.5}
            step={0.05}
            unit="×"
            onChange={(v) => updateLivingSceneControls({ dragonflySpeed: v })}
          />
          <SliderNumericPair
            label="Wing Flap Speed"
            value={ctrl.dragonflyFlapSpeed}
            min={0.3}
            max={2.2}
            step={0.05}
            unit="×"
            onChange={(v) => updateLivingSceneControls({ dragonflyFlapSpeed: v })}
          />
        </div>

        {onOpenFxAssets && (
          <button
            type="button"
            onClick={onOpenFxAssets}
            className={`w-full py-2 px-2.5 rounded-xl text-[10.5px] font-black inline-flex items-center justify-center gap-1.5 ${EMBOSSED_TAB_BASE} ${EMBOSSED_TAB_YELLOW}`}
          >
            <Sparkles size={12} />
            <span>Add Custom FX Swarm (Colors, Count &amp; Paths)</span>
          </button>
        )}
      </div>
    );
  }

  if (element === 'birds') {
    return (
      <div className="space-y-3">
        <div className="p-2.5 rounded-xl bg-[#D1E2CE]/75 dark:bg-[#0F1C14] border-2 border-[#365B43] space-y-2">
          <div className="flex items-center gap-2">
            <span className="text-[#856A28] dark:text-[#DEC37E] shrink-0">
              <Feather size={15} />
            </span>
            <div className="min-w-0 flex-1">
              <div className="text-xs font-extrabold truncate text-slate-900 dark:text-[#ECEFEA]">
                Sky Bird Flock
              </div>
              <div className="text-[10px] font-bold text-slate-600 dark:text-[#9CB0A3]">
                {snap.birdCount} boid-flocking birds overhead
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              onClick={() => updateLivingSceneControls({ birdsVisible: !ctrl.birdsVisible })}
              className={`py-1.5 px-2 rounded-lg text-[10px] font-black inline-flex items-center justify-center gap-1 ${EMBOSSED_TAB_BASE} ${
                ctrl.birdsVisible ? EMBOSSED_TAB_GREEN : EMBOSSED_TAB_DARK
              }`}
            >
              {ctrl.birdsVisible ? <Eye size={12} /> : <EyeOff size={12} />}
              <span>{ctrl.birdsVisible ? 'Visible' : 'Hidden'}</span>
            </button>
            <button
              type="button"
              onClick={() => resetLivingGroup('birds')}
              className={`py-1.5 px-2 rounded-lg text-[10px] font-black inline-flex items-center justify-center gap-1 ${EMBOSSED_TAB_BASE} ${EMBOSSED_TAB_DARK}`}
            >
              <RotateCcw size={11} />
              <span>Reset</span>
            </button>
          </div>
        </div>

        <div className="p-2.5 rounded-xl bg-[#D1E2CE]/75 dark:bg-[#0F1C14] border-2 border-[#365B43] space-y-2.5">
          <div className="text-[10px] font-black uppercase tracking-wider text-emerald-900 dark:text-[#F3C454]">
            Size &amp; Flock Spread
          </div>
          <SliderNumericPair
            label="Bird Size"
            value={ctrl.birdSize}
            min={0.45}
            max={2.4}
            step={0.05}
            unit="×"
            onChange={(v) => updateLivingSceneControls({ birdSize: v })}
          />
          <SliderNumericPair
            label="Flock Orbit Spread"
            value={ctrl.birdSpread}
            min={0.4}
            max={2.2}
            step={0.05}
            unit="×"
            onChange={(v) => updateLivingSceneControls({ birdSpread: v })}
          />
          <SliderNumericPair
            label="Cruise Altitude Offset"
            value={ctrl.birdAltitudeOffset}
            min={-6}
            max={16}
            step={0.5}
            unit="m"
            onChange={(v) => updateLivingSceneControls({ birdAltitudeOffset: v })}
          />
        </div>

        <div className="p-2.5 rounded-xl bg-[#D1E2CE]/75 dark:bg-[#0F1C14] border-2 border-[#365B43] space-y-2.5">
          <div className="text-[10px] font-black uppercase tracking-wider text-emerald-900 dark:text-[#F3C454]">
            Flight &amp; Wingbeat
          </div>
          <SliderNumericPair
            label="Flight Speed"
            value={ctrl.birdSpeed}
            min={0.2}
            max={2.5}
            step={0.05}
            unit="×"
            onChange={(v) => updateLivingSceneControls({ birdSpeed: v })}
          />
          <SliderNumericPair
            label="Wing Flap Speed"
            value={ctrl.birdFlapSpeed}
            min={0.3}
            max={2.2}
            step={0.05}
            unit="×"
            onChange={(v) => updateLivingSceneControls({ birdFlapSpeed: v })}
          />
          <SliderNumericPair
            label="Wing Flap Sweep"
            value={ctrl.birdFlapSweep}
            min={0.4}
            max={1.8}
            step={0.05}
            unit="×"
            onChange={(v) => updateLivingSceneControls({ birdFlapSweep: v })}
          />
        </div>

        {onOpenFxAssets && (
          <button
            type="button"
            onClick={onOpenFxAssets}
            className={`w-full py-2 px-2.5 rounded-xl text-[10.5px] font-black inline-flex items-center justify-center gap-1.5 ${EMBOSSED_TAB_BASE} ${EMBOSSED_TAB_YELLOW}`}
          >
            <Sparkles size={12} />
            <span>Add Perching Songbirds or V-Flock (FX)</span>
          </button>
        )}
      </div>
    );
  }

  if (element === 'wind') {
    const compassLabels = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
    const compass =
      compassLabels[Math.round((((ctrl.windDirectionDeg % 360) + 360) % 360) / 45) % 8];
    const windPct = Math.round(ctrl.windStrength * 100);
    const activeMood =
      !ctrl.windEnabled
        ? 'off'
        : ctrl.windStrength <= 0.25
        ? 'calm'
        : ctrl.windStrength <= 0.6
        ? 'breeze'
        : ctrl.windStrength <= 1.05
        ? 'blustery'
        : 'storm';

    return (
      <div className="space-y-3">
        <div className="p-2.5 rounded-xl bg-[#D1E2CE]/75 dark:bg-[#0F1C14] border-2 border-[#365B43] space-y-2">
          <div className="flex items-center gap-2">
            <span className="text-[#3F6B82] dark:text-[#8BB59D] shrink-0">
              <Wind size={15} />
            </span>
            <div className="min-w-0 flex-1">
              <div className="text-xs font-extrabold truncate text-slate-900 dark:text-[#ECEFEA]">
                Scene Wind
              </div>
              <div className="text-[10px] font-bold text-slate-600 dark:text-[#9CB0A3]">
                {ctrl.windEnabled
                  ? `Active · ${windPct}% · ${Math.round(ctrl.windDirectionDeg)}° ${compass}`
                  : 'Off · completely still'}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              onClick={() => updateLivingSceneControls({ windEnabled: !ctrl.windEnabled })}
              className={`py-1.5 px-2 rounded-lg text-[10px] font-black inline-flex items-center justify-center gap-1 ${EMBOSSED_TAB_BASE} ${
                ctrl.windEnabled ? EMBOSSED_TAB_GREEN : EMBOSSED_TAB_DARK
              }`}
            >
              <Wind size={12} />
              <span>{ctrl.windEnabled ? 'Wind On' : 'Wind Off'}</span>
            </button>
            <button
              type="button"
              onClick={() => resetLivingGroup('wind')}
              className={`py-1.5 px-2 rounded-lg text-[10px] font-black inline-flex items-center justify-center gap-1 ${EMBOSSED_TAB_BASE} ${EMBOSSED_TAB_DARK}`}
            >
              <RotateCcw size={11} />
              <span>Reset</span>
            </button>
          </div>
        </div>

        <div className="p-2.5 rounded-xl bg-[#D1E2CE]/75 dark:bg-[#0F1C14] border-2 border-[#365B43] space-y-2">
          <div className="text-[10px] font-black uppercase tracking-wider text-emerald-900 dark:text-[#F3C454]">
            Quick Moods
          </div>
          <div className="grid grid-cols-4 gap-1">
            {(
              [
                { id: 'calm', label: 'Calm', strength: 0.18, gust: 0.15, speed: 0.65 },
                { id: 'breeze', label: 'Breeze', strength: 0.45, gust: 0.35, speed: 1.0 },
                { id: 'blustery', label: 'Blustery', strength: 0.88, gust: 0.65, speed: 1.35 },
                { id: 'storm', label: 'Storm', strength: 1.35, gust: 0.9, speed: 1.85 },
              ] as const
            ).map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() =>
                  updateLivingSceneControls({
                    windEnabled: true,
                    windStrength: m.strength,
                    windGustiness: m.gust,
                    windSpeed: m.speed,
                  })
                }
                className={`py-1.5 px-1 rounded-lg text-[10px] font-black ${EMBOSSED_TAB_BASE} ${
                  activeMood === m.id ? EMBOSSED_TAB_YELLOW : EMBOSSED_TAB_DARK
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>
        </div>

        <div
          className={`p-2.5 rounded-xl bg-[#D1E2CE]/75 dark:bg-[#0F1C14] border-2 border-[#365B43] space-y-2.5 transition-opacity ${
            ctrl.windEnabled ? 'opacity-100' : 'opacity-60'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <div className="text-[10px] font-black uppercase tracking-wider text-emerald-900 dark:text-[#F3C454]">
              Strength &amp; Direction
            </div>
            <span className="text-[10px] font-black tabular-nums text-slate-700 dark:text-[#DCE8DC]">
              {Math.round(ctrl.windDirectionDeg)}° {compass}
            </span>
          </div>
          <SliderNumericPair
            label="Strength"
            value={ctrl.windStrength}
            min={0.0}
            max={1.5}
            step={0.02}
            unit="×"
            onChange={(v) => updateLivingSceneControls({ windStrength: v })}
          />
          <SliderNumericPair
            label="Direction"
            value={ctrl.windDirectionDeg}
            min={0}
            max={360}
            step={1}
            unit="°"
            onChange={(v) => updateLivingSceneControls({ windDirectionDeg: v })}
          />
        </div>

        <div
          className={`p-2.5 rounded-xl bg-[#D1E2CE]/75 dark:bg-[#0F1C14] border-2 border-[#365B43] space-y-2.5 transition-opacity ${
            ctrl.windEnabled ? 'opacity-100' : 'opacity-60'
          }`}
        >
          <div className="text-[10px] font-black uppercase tracking-wider text-emerald-900 dark:text-[#F3C454]">
            Organic Gusts
          </div>
          <SliderNumericPair
            label="Organic Gustiness"
            value={ctrl.windGustiness}
            min={0.0}
            max={1.0}
            step={0.02}
            unit=""
            onChange={(v) => updateLivingSceneControls({ windGustiness: v })}
          />
          <SliderNumericPair
            label="Gust Cadence"
            value={ctrl.windSpeed}
            min={0.2}
            max={2.2}
            step={0.05}
            unit="×"
            onChange={(v) => updateLivingSceneControls({ windSpeed: v })}
          />
          <p className="text-[10px] text-slate-600 dark:text-[#9CB0A3] leading-snug pt-0.5">
            {ctrl.windEnabled
              ? 'Drives trees, canopy foliage, grass, reeds, drifting clouds, and weather across the glade.'
              : 'Wind is off. Trees, grass, foliage, clouds, and weather are held completely still.'}
          </p>
        </div>
      </div>
    );
  }

  // One-off Hero Set Piece (Mossy Log, Mossy Rock, custom log/bridge)
  const isHidden = itemId ? ctrl.hiddenScatterIds.includes(itemId) : false;
  const isLog = label?.toLowerCase().includes('log');
  const isRock = label?.toLowerCase().includes('rock');
  return (
    <div className="space-y-3">
      <div className="p-2.5 rounded-xl bg-[#D1E2CE]/75 dark:bg-[#0F1C14] border-2 border-[#365B43] space-y-2">
        <div className="flex items-center gap-2">
          <span className="text-[#856A28] dark:text-[#DEC37E] shrink-0">
            {isLog ? <TreePine size={15} /> : isRock ? <Mountain size={15} /> : <Box size={15} />}
          </span>
          <div className="min-w-0 flex-1">
            <div className="text-xs font-extrabold truncate text-slate-900 dark:text-[#ECEFEA]">
              {label ?? 'Hero Set Piece'}
            </div>
            <div className="text-[10px] font-bold text-slate-600 dark:text-[#9CB0A3]">
              {sub ?? 'One-off controllable stage piece'}
            </div>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-1.5">
          {itemId && (
            <button
              type="button"
              onClick={() => toggleHiddenScatterId(itemId)}
              className={`py-1.5 px-2 rounded-lg text-[10px] font-black inline-flex items-center justify-center gap-1 ${EMBOSSED_TAB_BASE} ${
                !isHidden ? EMBOSSED_TAB_GREEN : EMBOSSED_TAB_DARK
              }`}
            >
              {isHidden ? <EyeOff size={12} /> : <Eye size={12} />}
              <span>{isHidden ? 'Hidden' : 'Visible'}</span>
            </button>
          )}
          {typeof x === 'number' && typeof z === 'number' && (
            <button
              type="button"
              onClick={() =>
                window.dispatchEvent(
                  new CustomEvent('storymaker:focus-world-point', {
                    detail: { x, z, radius: 2.2 },
                  })
                )
              }
              className={`py-1.5 px-2 rounded-lg text-[10px] font-black inline-flex items-center justify-center gap-1 ${EMBOSSED_TAB_BASE} ${EMBOSSED_TAB_YELLOW}`}
            >
              <Focus size={12} />
              <span>Frame</span>
            </button>
          )}
        </div>
        {itemId && onDeleteHeroSetPiece && (
          <button
            type="button"
            onClick={() => onDeleteHeroSetPiece(itemId, label)}
            className="w-full py-1.5 px-2 rounded-lg text-[10px] font-black inline-flex items-center justify-center gap-1.5 border-2 border-[#8E3B42] bg-[#B4535A]/15 hover:bg-[#B4535A]/25 text-[#8E3B42] dark:text-[#F09A9F] transition-colors"
          >
            <Trash2 size={12} />
            <span>Delete {label ?? 'Set Piece'}</span>
          </button>
        )}
      </div>

      {typeof x === 'number' && typeof z === 'number' && (
        <div className="p-2.5 rounded-xl bg-[#D1E2CE]/75 dark:bg-[#0F1C14] border-2 border-[#365B43] space-y-1">
          <div className="text-[10px] font-black uppercase tracking-wider text-emerald-900 dark:text-[#F3C454]">
            Stage Position
          </div>
          <div className="flex items-center gap-3 text-[11px] font-bold tabular-nums text-slate-800 dark:text-[#DCE8DC]">
            <span>X: {x.toFixed(2)}m</span>
            <span>Z: {z.toFixed(2)}m</span>
          </div>
          <p className="text-[10px] text-slate-600 dark:text-[#9CB0A3] leading-snug pt-0.5">
            Hide or frame this hero piece anytime without rebuilding terrain or flora.
          </p>
        </div>
      )}
    </div>
  );
};
