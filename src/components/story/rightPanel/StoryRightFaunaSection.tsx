import React, { useState } from 'react';
import {
  Bird,
  Bug,
  Fish,
  Footprints,
  Maximize2,
  Minus,
  Plus,
  RotateCcw,
  Sparkles,
  Target,
} from 'lucide-react';
import type { StoryFaunaBehaviorId, StoryFaunaConfig, StorySceneItem } from '../../../types/maker';
import {
  FAUNA_BEHAVIOR_META,
  WOODLAND_FAUNA_CATALOG,
  createDefaultFaunaConfig,
  getWoodlandFaunaMeta,
} from '../../../data/woodlandFaunaCatalog';
import {
  EMBOSSED_TAB_BASE,
  EMBOSSED_TAB_DARK,
  EMBOSSED_TAB_GREEN,
  EMBOSSED_TAB_YELLOW,
} from '../../world/DrawnWorldIcons';
import { SliderNumericPair } from './StoryRightShared';

interface StoryRightFaunaSectionProps {
  sceneItem: StorySceneItem;
  onUpdateSceneItem: (id: string, patch: Partial<StorySceneItem>) => void;
  onDropItemToSurface?: (id: string) => void;
}

export const StoryRightFaunaSection: React.FC<StoryRightFaunaSectionProps> = ({
  sceneItem,
  onUpdateSceneItem,
  onDropItemToSurface,
}) => {
  const [showResize, setShowResize] = useState(false);
  const cfg = sceneItem.fauna ?? createDefaultFaunaConfig('robin');
  const meta = getWoodlandFaunaMeta(cfg.speciesId);
  const categorySpecies = WOODLAND_FAUNA_CATALOG.filter((s) => s.category === meta.category);
  const isTinyBug = meta.nativeSpan < 0.08;
  const isSmallCritter = meta.nativeSpan < 0.35;
  const maxSize = isTinyBug ? 16 : isSmallCritter ? 6 : 4;
  const minSize = isTinyBug ? 0.5 : 0.25;
  const sizePresets = isTinyBug
    ? [
        { label: '1× Real', value: 1 },
        { label: '3×', value: 3 },
        { label: '6×', value: 6 },
        { label: '12×', value: 12 },
      ]
    : isSmallCritter
    ? [
        { label: '0.5×', value: 0.5 },
        { label: '1× Real', value: 1 },
        { label: '2×', value: 2 },
        { label: '4×', value: 4 },
      ]
    : [
        { label: '0.5×', value: 0.5 },
        { label: '1× Real', value: 1 },
        { label: '1.5×', value: 1.5 },
        { label: '2.5×', value: 2.5 },
      ];

  const patchFauna = (patch: Partial<StoryFaunaConfig>, renameTo?: string) => {
    onUpdateSceneItem(sceneItem.id, {
      ...(renameTo ? { name: renameTo } : {}),
      fauna: {
        ...cfg,
        ...patch,
      },
    });
  };

  const applySize = (nextRaw: number) => {
    const clamped = Math.round(Math.max(minSize, Math.min(maxSize, nextRaw)) * 100) / 100;
    onUpdateSceneItem(sceneItem.id, {
      scale: [1, 1, 1],
      fauna: {
        ...cfg,
        size: clamped,
      },
    });
  };

  const estSpanMeters =
    meta.nativeSpan *
    (cfg.size || 1) *
    ((Math.abs(sceneItem.scale[0]) + Math.abs(sceneItem.scale[1]) + Math.abs(sceneItem.scale[2])) / 3 || 1);
  const estSizeLabel =
    estSpanMeters < 0.95
      ? `${(estSpanMeters * 100).toFixed(estSpanMeters < 0.1 ? 1 : 0)}cm`
      : `${estSpanMeters.toFixed(2)}m`;

  const CategoryIcon =
    meta.category === 'insects'
      ? Bug
      : meta.category === 'birds'
      ? Bird
      : meta.category === 'water'
      ? Fish
      : Footprints;

  return (
    <div className="space-y-3">
      {/* Species Header & Quick Actions */}
      <div className="p-2.5 rounded-xl bg-[#D1E2CE]/75 dark:bg-[#0F1C14] border-2 border-[#365B43] space-y-2.5">
        <div className="flex items-center gap-2">
          <span
            className="w-8 h-8 rounded-xl border border-black/25 flex items-center justify-center shrink-0"
            style={{ backgroundColor: `${meta.primaryHex}33`, color: meta.accentHex }}
          >
            <CategoryIcon size={16} />
          </span>
          <div className="min-w-0 flex-1">
            <div className="text-xs font-black uppercase tracking-wider truncate text-slate-900 dark:text-[#ECEFEA]">
              {meta.name}
            </div>
            <div className="text-[10px] font-bold text-slate-600 dark:text-[#9CB0A3]">
              {meta.habitatTag} · {meta.category}
            </div>
          </div>
        </div>

        <p className="text-[10.5px] leading-snug text-slate-700 dark:text-[#CBD8CD]">
          {meta.summary}
        </p>

        <div className="grid grid-cols-4 gap-1.5">
          <button
            type="button"
            onClick={() => patchFauna({ cueNonce: (cfg.cueNonce ?? 0) + 1 })}
            title="Startle or scatter this wildlife right now"
            className={`py-1.5 px-1.5 rounded-lg text-[10px] font-black inline-flex items-center justify-center gap-1 ${EMBOSSED_TAB_BASE} ${EMBOSSED_TAB_YELLOW}`}
          >
            <Sparkles size={11} />
            <span>Scatter</span>
          </button>
          <button
            type="button"
            onClick={() => setShowResize((v) => !v)}
            aria-pressed={showResize}
            title="Quickly resize this animal or insect"
            className={`py-1.5 px-1.5 rounded-lg text-[10px] font-black inline-flex items-center justify-center gap-1 ${EMBOSSED_TAB_BASE} ${
              showResize ? EMBOSSED_TAB_GREEN : EMBOSSED_TAB_DARK
            }`}
          >
            <Maximize2 size={11} />
            <span>Resize</span>
          </button>
          {onDropItemToSurface ? (
            <button
              type="button"
              onClick={() => onDropItemToSurface(sceneItem.id)}
              title="Snap home anchor onto terrain surface"
              className={`py-1.5 px-1.5 rounded-lg text-[10px] font-black inline-flex items-center justify-center gap-1 ${EMBOSSED_TAB_BASE} ${EMBOSSED_TAB_DARK}`}
            >
              <Target size={11} />
              <span>Ground</span>
            </button>
          ) : (
            <div />
          )}
          <button
            type="button"
            onClick={() => {
              onUpdateSceneItem(sceneItem.id, {
                scale: [1, 1, 1],
                fauna: createDefaultFaunaConfig(meta.id),
              });
            }}
            title="Reset species settings to defaults"
            className={`py-1.5 px-1.5 rounded-lg text-[10px] font-black inline-flex items-center justify-center gap-1 ${EMBOSSED_TAB_BASE} ${EMBOSSED_TAB_DARK}`}
          >
            <RotateCcw size={11} />
            <span>Reset</span>
          </button>
        </div>

        {showResize && (
          <div className="pt-2 border-t border-[#365B43]/50 space-y-1.5">
            <div className="flex items-center justify-between gap-1.5">
              <button
                type="button"
                onClick={() => applySize((cfg.size || 1) / 1.25)}
                title="Shrink by 25%"
                className={`p-1.5 rounded-lg ${EMBOSSED_TAB_BASE} ${EMBOSSED_TAB_DARK}`}
              >
                <Minus size={11} />
              </button>
              <div className="text-center min-w-0 flex-1">
                <div className="text-[11px] font-mono tabular-nums font-black text-slate-900 dark:text-[#F3C454]">
                  {(cfg.size || 1).toFixed(2)}×
                </div>
                <div className="text-[9.5px] font-bold text-slate-600 dark:text-[#9CB0A3]">
                  ~{estSizeLabel}
                </div>
              </div>
              <button
                type="button"
                onClick={() => applySize((cfg.size || 1) * 1.25)}
                title="Enlarge by 25%"
                className={`p-1.5 rounded-lg ${EMBOSSED_TAB_BASE} ${EMBOSSED_TAB_DARK}`}
              >
                <Plus size={11} />
              </button>
            </div>
            <div className="grid grid-cols-4 gap-1">
              {sizePresets.map((p) => {
                const isActive = Math.abs((cfg.size || 1) - p.value) < 0.05;
                return (
                  <button
                    key={p.label}
                    type="button"
                    onClick={() => applySize(p.value)}
                    className={`py-1 rounded-lg text-[9.5px] font-black border transition-colors ${
                      isActive
                        ? 'bg-[#2BB673] border-[#1D8A52] text-[#0D1A12]'
                        : 'bg-[#E6F0E4] dark:bg-[#191E1B] border-[#365B43]/70 text-slate-900 dark:text-[#DCE8DC] hover:border-[#F3C454]'
                    }`}
                  >
                    {p.label}
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* BEHAVIOR PRESETS (most important!) */}
      <div className="p-2.5 rounded-xl bg-[#D1E2CE]/75 dark:bg-[#0F1C14] border-2 border-[#365B43] space-y-2">
        <div className="text-[10.5px] font-black uppercase tracking-wider text-emerald-900 dark:text-[#F3C454]">
          BEHAVIOR
        </div>
        <div className="grid grid-cols-2 gap-1.5">
          {meta.behaviors.map((behId: StoryFaunaBehaviorId) => {
            const bMeta = FAUNA_BEHAVIOR_META[behId];
            const active = cfg.behavior === behId;
            return (
              <button
                key={behId}
                type="button"
                title={bMeta.hint}
                onClick={() => patchFauna({ behavior: behId })}
                className={`py-1.5 px-2 rounded-lg text-[10.5px] font-black truncate ${EMBOSSED_TAB_BASE} ${
                  active ? EMBOSSED_TAB_GREEN : EMBOSSED_TAB_DARK
                }`}
              >
                {bMeta.label}
              </button>
            );
          })}
        </div>
        <div className="text-[10px] font-medium text-slate-600 dark:text-[#9CB0A3] leading-snug">
          {FAUNA_BEHAVIOR_META[cfg.behavior]?.hint}
        </div>
      </div>

      {/* SPECIES SWAP (within same category) */}
      <div className="p-2.5 rounded-xl bg-[#D1E2CE]/75 dark:bg-[#0F1C14] border-2 border-[#365B43] space-y-1.5">
        <div className="text-[10.5px] font-black uppercase tracking-wider text-emerald-900 dark:text-[#F3C454]">
          SPECIES
        </div>
        <div className="grid grid-cols-2 gap-1 max-h-36 overflow-y-auto pr-0.5">
          {categorySpecies.map((sp) => {
            const active = sp.id === meta.id;
            return (
              <button
                key={sp.id}
                type="button"
                onClick={() => {
                  const defaults = createDefaultFaunaConfig(sp.id);
                  patchFauna(
                    {
                      ...defaults,
                      wanderRadius: cfg.wanderRadius,
                    },
                    sp.name
                  );
                }}
                className={`py-1 px-2 rounded-lg text-[10px] font-bold border inline-flex items-center gap-1.5 min-w-0 transition-colors ${
                  active
                    ? 'bg-[#2BB673] border-[#1D8A52] text-[#0D1A12]'
                    : 'bg-[#E6F0E4] dark:bg-[#191E1B] border-[#365B43]/70 text-slate-900 dark:text-[#DCE8DC] hover:border-[#F3C454]'
                }`}
              >
                <span
                  className="w-2.5 h-2.5 rounded-full border border-black/25 shrink-0"
                  style={{ backgroundColor: sp.primaryHex }}
                />
                <span className="truncate">{sp.name}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* MOTION & REALISM DIALS */}
      <div className="p-2.5 rounded-xl bg-[#D1E2CE]/75 dark:bg-[#0F1C14] border-2 border-[#365B43] space-y-2.5">
        <div className="text-[10.5px] font-black uppercase tracking-wider text-emerald-900 dark:text-[#F3C454]">
          GROUP &amp; MOTION
        </div>
        <SliderNumericPair
          label="Count"
          value={cfg.count}
          min={1}
          max={meta.maxCount}
          step={1}
          unit=""
          onChange={(v) => patchFauna({ count: Math.round(v) })}
        />
        <SliderNumericPair
          label="Size"
          value={cfg.size}
          min={minSize}
          max={maxSize}
          step={isTinyBug ? 0.1 : 0.05}
          unit="×"
          onChange={(v) => applySize(v)}
        />
        <SliderNumericPair
          label="Variation"
          value={cfg.sizeVariation}
          min={0}
          max={0.85}
          step={0.05}
          unit=""
          onChange={(v) => patchFauna({ sizeVariation: v })}
        />
        <SliderNumericPair
          label="Speed"
          value={cfg.speed}
          min={0.2}
          max={2.2}
          step={0.05}
          unit="×"
          onChange={(v) => patchFauna({ speed: v })}
        />
        <SliderNumericPair
          label="Wander Area"
          value={cfg.wanderRadius}
          min={0.8}
          max={16}
          step={0.2}
          unit="m"
          onChange={(v) => patchFauna({ wanderRadius: v })}
        />
        {(meta.domain === 'air' || meta.domain === 'underwater') && (
          <SliderNumericPair
            label={meta.domain === 'air' ? 'Flight Height' : 'Water Depth'}
            value={cfg.altitude}
            min={meta.domain === 'air' ? 0.4 : -1.2}
            max={meta.domain === 'air' ? 12 : 0}
            step={0.1}
            unit="m"
            onChange={(v) => patchFauna({ altitude: v })}
          />
        )}
        <SliderNumericPair
          label="Activity"
          value={cfg.activity}
          min={0.15}
          max={1.5}
          step={0.05}
          unit=""
          onChange={(v) => patchFauna({ activity: v })}
        />
        <SliderNumericPair
          label="Pause Often"
          value={cfg.pauseFrequency}
          min={0}
          max={0.95}
          step={0.05}
          unit=""
          onChange={(v) => patchFauna({ pauseFrequency: v })}
        />
        <SliderNumericPair
          label="Shyness"
          value={cfg.shyness}
          min={0}
          max={1}
          step={0.05}
          unit=""
          onChange={(v) => patchFauna({ shyness: v })}
        />
      </div>
    </div>
  );
};
