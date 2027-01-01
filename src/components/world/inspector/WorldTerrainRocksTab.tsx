import React from 'react';
import {
  ROCK_CLASS_META,
  ROCK_PATTERN_OPTIONS,
  ROCK_SHAPE_OPTIONS,
} from '../../../three/world/rockBuilder';
import type {
  FloraScatterSettings,
  RockPatternKind,
  RockShapeKind,
  TerrainBrush,
  ViewportTool,
} from '../../../types/maker';
import { EMBOSSED_TAB_YELLOW } from '../DrawnWorldIcons';
import {
  DrawnRockPatternIcon,
  DrawnRockShapeIcon,
  DrawnRockTierIcon,
  ScenerySectionHeader,
} from '../SceneryDetailedIcons';
import {
  PINPOINT_MODE_MAX_RADIUS_M,
  brushRadiusToSliderPos,
  formatBrushRadiusLabel,
  sliderPosToBrushRadius,
} from '../../../three/world/sceneryStrokePreview';

interface WorldTerrainRocksTabProps {
  activeTool: ViewportTool;
  brush: TerrainBrush;
  setTool: (t: ViewportTool) => void;
  setBrush: (b: TerrainBrush) => void;
  brushRadius: number;
  setBrushRadius: (r: number) => void;
  floraCfg: FloraScatterSettings;
  patchFloraSettings: (updater: (cur: FloraScatterSettings) => FloraScatterSettings) => void;
  rockCount: number;
  mossLichenStrokeCount: number;
  onUndoMossLichenStroke: () => void;
  onClearMossLichenStrokes: () => void;
}

export const WorldTerrainRocksTab: React.FC<WorldTerrainRocksTabProps> = ({
  activeTool,
  brush,
  setTool,
  setBrush,
  brushRadius,
  setBrushRadius,
  floraCfg,
  patchFloraSettings,
  rockCount,
}) => {
  const rockCfg = floraCfg.rocks;
  const rockBrushActive = activeTool === 'terrain' && brush === 'scatterRock';
  const rockEraseActive = activeTool === 'terrain' && brush === 'eraseRocks';

  return (
    <div className="space-y-3">
      <div className="p-3 rounded-2xl bg-[#D1E2CE] dark:bg-[#0F1C14] border-2 border-[#365B43] space-y-2.5">
        <ScenerySectionHeader
          title="3D Rock Brush"
          badge={`${rockCount} placed`}
          accentColor="#F3C454"
        />
        <div className="grid grid-cols-2 gap-1.5">
          <button
            type="button"
            onClick={() => {
              setTool('terrain');
              setBrush('scatterRock');
            }}
            className={`py-2 px-2.5 rounded-xl text-xs font-display font-black uppercase tracking-wide border-2 transition-all ${
              rockBrushActive
                ? EMBOSSED_TAB_YELLOW
                : 'bg-[#E6F0E4] dark:bg-[#1B2F23] border-[#365B43] text-slate-900 dark:text-[#EFE9DB] hover:border-[#F3C454]'
            }`}
          >
            Paint Rocks
          </button>
          <button
            type="button"
            onClick={() => {
              setTool('terrain');
              setBrush('eraseRocks');
            }}
            className={`py-2 px-2.5 rounded-xl text-xs font-display font-black uppercase tracking-wide border-2 transition-all ${
              rockEraseActive
                ? 'bg-rose-600 border-rose-800 text-white shadow-sm'
                : 'bg-[#E6F0E4] dark:bg-[#1B2F23] border-[#365B43] text-slate-900 dark:text-[#EFE9DB] hover:border-rose-500'
            }`}
          >
            Erase Rocks
          </button>
        </div>
        <div className="grid grid-cols-2 gap-1 p-0.5 rounded-xl bg-[#E6F0E4] dark:bg-[#1B2F23] border border-[#365B43]">
          <button
            type="button"
            onClick={() => {
              setTool('terrain');
              setBrush('scatterRock');
              patchFloraSettings((cur) => ({ ...cur, rockPlacementMode: 'brush' }));
            }}
            className={`py-1.5 rounded-lg text-[11px] font-extrabold transition-colors ${
              (floraCfg.rockPlacementMode ?? 'brush') === 'brush'
                ? 'bg-[#2BB673] text-[#0D1A12]'
                : 'text-[#3C5C47] dark:text-[#9CB0A3] hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            Brush Spray
          </button>
          <button
            type="button"
            onClick={() => {
              setTool('terrain');
              setBrush('scatterRock');
              patchFloraSettings((cur) => ({ ...cur, rockPlacementMode: 'dot' }));
            }}
            className={`py-1.5 rounded-lg text-[11px] font-extrabold transition-colors ${
              floraCfg.rockPlacementMode === 'dot'
                ? 'bg-[#F3C454] text-[#171C18]'
                : 'text-[#3C5C47] dark:text-[#9CB0A3] hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            Dot 1×1
          </button>
        </div>
        <label className="block space-y-0.5 pt-1">
          <div className="flex justify-between text-[11px] font-semibold">
            <span>{rockEraseActive ? 'Erase Radius' : 'Brush Radius'}</span>
            <span
              className={`tabular-nums font-bold ${
                brushRadius <= PINPOINT_MODE_MAX_RADIUS_M
                  ? 'text-amber-600 dark:text-[#F3C454]'
                  : ''
              }`}
            >
              {formatBrushRadiusLabel(brushRadius, true)}
            </span>
          </div>
          <input
            type="range"
            min={0}
            max={100}
            step={1}
            value={brushRadiusToSliderPos(brushRadius, 24)}
            onChange={(e) => setBrushRadius(sliderPosToBrushRadius(Number(e.target.value), 24))}
            className="w-full accent-[#2BB673]"
            title="Slide all the way left (1 inch) to place one single rock dead-center per click"
          />
        </label>
      </div>

      <div className="p-3 rounded-2xl bg-[#D1E2CE] dark:bg-[#0F1C14] border-2 border-[#365B43] space-y-3">
        <ScenerySectionHeader
          title="Rock Sizes to Paint"
          badge="Tick any mix"
          accentColor="#2BB673"
        />

        <div className="space-y-1.5">
          {ROCK_CLASS_META.map((tier) => {
            const enabled = rockCfg.enabledTiers[tier.id];
            return (
              <label
                key={tier.id}
                className={`flex items-center gap-2.5 p-2 rounded-xl border-2 cursor-pointer transition-colors ${
                  enabled
                    ? 'bg-[#E6F0E4] dark:bg-[#1B2F23] border-[#2BB673]'
                    : 'bg-[#E6F0E4]/50 dark:bg-[#1B2F23]/40 border-[#365B43]/60 opacity-70'
                }`}
              >
                <input
                  type="checkbox"
                  checked={enabled}
                  onChange={(e) =>
                    patchFloraSettings((cur) => ({
                      ...cur,
                      rocks: {
                        ...cur.rocks,
                        enabledTiers: {
                          ...cur.rocks.enabledTiers,
                          [tier.id]: e.target.checked,
                        },
                      },
                    }))
                  }
                  className="w-3.5 h-3.5 accent-[#2BB673] shrink-0"
                />
                <DrawnRockTierIcon tier={tier.id} size={34} />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-xs font-extrabold leading-tight">{tier.label}</span>
                    <span className="text-[9.5px] font-bold text-[#1D8A52] dark:text-[#6EE7B7] shrink-0">
                      {tier.interactionLabel}
                    </span>
                  </div>
                  <p className="text-[10px] text-[#3C5C47] dark:text-[#9CB0A3] leading-snug mt-0.5">
                    {tier.description}
                  </p>
                </div>
              </label>
            );
          })}
        </div>

        <div className="space-y-2 pt-2 border-t border-[#365B43]/60">
          <label className="block space-y-0.5">
            <div className="flex justify-between text-[11px] font-bold">
              <span>Rock Size</span>
              <span className="tabular-nums text-[#1D8A52] dark:text-[#F3C454]">
                {(rockCfg.sizeScale ?? 0.72).toFixed(2)}×
              </span>
            </div>
            <input
              type="range"
              min={0.15}
              max={2.2}
              step={0.05}
              value={rockCfg.sizeScale ?? 0.72}
              onChange={(e) =>
                patchFloraSettings((cur) => ({
                  ...cur,
                  rocks: { ...cur.rocks, sizeScale: Number(e.target.value) },
                }))
              }
              className="w-full h-1.5 accent-[#2BB673] cursor-pointer"
            />
            <div className="flex justify-between text-[9.5px] font-semibold text-[#3C5C47] dark:text-[#9CB0A3]">
              <span>Tiny</span>
              <span>Normal</span>
              <span>Giant</span>
            </div>
          </label>

          <label className="block space-y-0.5">
            <div className="flex justify-between text-[11px] font-bold">
              <span>Size Variation</span>
              <span className="tabular-nums text-[#1D8A52] dark:text-[#F3C454]">
                {(rockCfg.sizeVariation ?? 0.45) <= 0.05
                  ? 'Same'
                  : (rockCfg.sizeVariation ?? 0.45) >= 0.85
                  ? 'Random'
                  : `${Math.round((rockCfg.sizeVariation ?? 0.45) * 100)}%`}
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={rockCfg.sizeVariation ?? 0.45}
              onChange={(e) =>
                patchFloraSettings((cur) => ({
                  ...cur,
                  rocks: { ...cur.rocks, sizeVariation: Number(e.target.value) },
                }))
              }
              className="w-full h-1.5 accent-[#F3C454] cursor-pointer"
            />
            <div className="flex justify-between text-[9.5px] font-semibold text-[#3C5C47] dark:text-[#9CB0A3]">
              <span>Same</span>
              <span>Random</span>
            </div>
          </label>
        </div>

        {ROCK_CLASS_META.some((t) => rockCfg.enabledTiers[t.id]) && (
          <details className="pt-2 border-t border-[#365B43]/60 group">
            <summary className="text-[10.5px] font-extrabold uppercase tracking-wider text-[#3C5C47] dark:text-[#9CB0A3] cursor-pointer select-none">
              Fine-Tune Per-Tier Size Ranges
            </summary>
            <div className="space-y-2 mt-2">
              {ROCK_CLASS_META.filter((t) => rockCfg.enabledTiers[t.id]).map((tier) => {
                const range = rockCfg.tierScales[tier.id];
                return (
                  <div
                    key={tier.id}
                    className="p-2 rounded-xl bg-[#E6F0E4] dark:bg-[#1B2F23] border border-[#365B43] space-y-1.5"
                  >
                    <div className="flex items-center justify-between text-[11px] font-bold">
                      <span>{tier.label}</span>
                      <span className="tabular-nums text-[#1D8A52] dark:text-[#F3C454]">
                        {range.minSize.toFixed(2)} – {range.maxSize.toFixed(2)}
                      </span>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <label className="block text-[10px] font-semibold text-[#3C5C47] dark:text-[#9CB0A3]">
                        <span>Min</span>
                        <input
                          type="range"
                          min={tier.sliderMin}
                          max={tier.sliderMax}
                          step={tier.sliderStep}
                          value={range.minSize}
                          onChange={(e) => {
                            const nextMin = Number(e.target.value);
                            patchFloraSettings((cur) => ({
                              ...cur,
                              rocks: {
                                ...cur.rocks,
                                tierScales: {
                                  ...cur.rocks.tierScales,
                                  [tier.id]: {
                                    minSize: nextMin,
                                    maxSize: Math.max(nextMin, cur.rocks.tierScales[tier.id].maxSize),
                                  },
                                },
                              },
                            }));
                          }}
                          className="w-full accent-[#2BB673]"
                        />
                      </label>
                      <label className="block text-[10px] font-semibold text-[#3C5C47] dark:text-[#9CB0A3]">
                        <span>Max</span>
                        <input
                          type="range"
                          min={tier.sliderMin}
                          max={tier.sliderMax}
                          step={tier.sliderStep}
                          value={range.maxSize}
                          onChange={(e) => {
                            const nextMax = Number(e.target.value);
                            patchFloraSettings((cur) => ({
                              ...cur,
                              rocks: {
                                ...cur.rocks,
                                tierScales: {
                                  ...cur.rocks.tierScales,
                                  [tier.id]: {
                                    minSize: Math.min(cur.rocks.tierScales[tier.id].minSize, nextMax),
                                    maxSize: nextMax,
                                  },
                                },
                              },
                            }));
                          }}
                          className="w-full accent-[#2BB673]"
                        />
                      </label>
                    </div>
                  </div>
                );
              })}
            </div>
          </details>
        )}

        <div className="space-y-2.5 pt-2 border-t border-[#365B43]/60">
          <ScenerySectionHeader
            title="Rock Shape & Surface"
            accentColor="#F3C454"
          />

          <div className="space-y-1.5">
            <span className="text-[11px] font-extrabold text-slate-800 dark:text-[#EFE9DB]">Shape Style</span>
            <div className="grid grid-cols-3 gap-1.5">
              {ROCK_SHAPE_OPTIONS.map((s) => {
                const active = rockCfg.shape === s.id;
                return (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() =>
                      patchFloraSettings((cur) => ({
                        ...cur,
                        rocks: { ...cur.rocks, shape: s.id as RockShapeKind },
                      }))
                    }
                    className={`p-1.5 rounded-xl border-2 flex flex-col items-center gap-1 text-center transition-all ${
                      active
                        ? 'bg-[#F3C454] border-[#254230] text-[#171C18]'
                        : 'bg-[#E6F0E4] dark:bg-[#1B2F23] border-[#365B43] text-slate-900 dark:text-[#EFE9DB] hover:border-[#F3C454]'
                    }`}
                  >
                    <DrawnRockShapeIcon shape={s.id} size={28} />
                    <span className="text-[9.5px] font-black leading-tight">{s.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-1.5">
            <span className="text-[11px] font-extrabold text-slate-800 dark:text-[#EFE9DB]">Surface Pattern</span>
            <div className="grid grid-cols-3 gap-1.5">
              {ROCK_PATTERN_OPTIONS.map((p) => {
                const active = rockCfg.pattern === p.id;
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() =>
                      patchFloraSettings((cur) => ({
                        ...cur,
                        rocks: { ...cur.rocks, pattern: p.id as RockPatternKind },
                      }))
                    }
                    className={`p-1.5 rounded-xl border-2 flex flex-col items-center gap-1 text-center transition-all ${
                      active
                        ? 'bg-[#F3C454] border-[#254230] text-[#171C18]'
                        : 'bg-[#E6F0E4] dark:bg-[#1B2F23] border-[#365B43] text-slate-900 dark:text-[#EFE9DB] hover:border-[#F3C454]'
                    }`}
                  >
                    <DrawnRockPatternIcon pattern={p.id} size={28} />
                    <span className="text-[9.5px] font-black leading-tight">{p.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-1.5 pt-1">
            {(
              [
                { id: 'single', label: 'Single Color' },
                { id: 'gradient', label: '2-Color Gradient' },
              ] as const
            ).map((mode) => (
              <button
                key={mode.id}
                type="button"
                onClick={() =>
                  patchFloraSettings((cur) => ({
                    ...cur,
                    rocks: { ...cur.rocks, colorMode: mode.id },
                  }))
                }
                className={`py-1.5 px-2 rounded-xl text-[11px] font-bold border whitespace-nowrap ${
                  rockCfg.colorMode === mode.id
                    ? 'bg-[#F3C454] border-[#2F503B] text-[#171C18]'
                    : 'bg-[#E6F0E4] dark:bg-[#1B2F23] border-[#365B43] text-slate-900 dark:text-[#EFE9DB]'
                }`}
              >
                {mode.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2">
            <label className="flex-1 flex items-center justify-between gap-2 px-2 py-1.5 rounded-xl bg-[#E6F0E4] dark:bg-[#1B2F23] border border-[#365B43] text-[11px] font-bold">
              <span>Color A</span>
              <input
                type="color"
                value={rockCfg.primaryColor}
                onChange={(e) =>
                  patchFloraSettings((cur) => ({
                    ...cur,
                    rocks: { ...cur.rocks, primaryColor: e.target.value },
                  }))
                }
                className="w-6 h-5 rounded border-0 bg-transparent cursor-pointer"
              />
            </label>
            {rockCfg.colorMode === 'gradient' && (
              <label className="flex-1 flex items-center justify-between gap-2 px-2 py-1.5 rounded-xl bg-[#E6F0E4] dark:bg-[#1B2F23] border border-[#365B43] text-[11px] font-bold">
                <span>Color B</span>
                <input
                  type="color"
                  value={rockCfg.secondaryColor}
                  onChange={(e) =>
                    patchFloraSettings((cur) => ({
                      ...cur,
                      rocks: { ...cur.rocks, secondaryColor: e.target.value },
                    }))
                  }
                  className="w-6 h-5 rounded border-0 bg-transparent cursor-pointer"
                />
              </label>
            )}
          </div>

          <label className="block space-y-0.5">
            <div className="flex justify-between text-[11px] font-semibold">
              <span>Color Variation</span>
              <span className="tabular-nums">{Math.round(rockCfg.colorVariation * 100)}%</span>
            </div>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={rockCfg.colorVariation}
              onChange={(e) =>
                patchFloraSettings((cur) => ({
                  ...cur,
                  rocks: { ...cur.rocks, colorVariation: Number(e.target.value) },
                }))
              }
              className="w-full accent-[#2BB673]"
            />
          </label>

          <label className="block space-y-0.5">
            <div className="flex justify-between text-[11px] font-semibold">
              <span>Pattern Noise</span>
              <span className="tabular-nums">{Math.round(rockCfg.patternNoise * 100)}%</span>
            </div>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={rockCfg.patternNoise}
              onChange={(e) =>
                patchFloraSettings((cur) => ({
                  ...cur,
                  rocks: { ...cur.rocks, patternNoise: Number(e.target.value) },
                }))
              }
              className="w-full accent-[#2BB673]"
            />
          </label>

          <label className="block space-y-0.5">
            <div className="flex justify-between text-[11px] font-semibold">
              <span>Shape Irregularity</span>
              <span className="tabular-nums">{Math.round(rockCfg.shapeVariation * 100)}%</span>
            </div>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={rockCfg.shapeVariation}
              onChange={(e) =>
                patchFloraSettings((cur) => ({
                  ...cur,
                  rocks: { ...cur.rocks, shapeVariation: Number(e.target.value) },
                }))
              }
              className="w-full accent-[#20B46A]"
            />
          </label>
        </div>
      </div>

      <p className="px-2 text-[10.5px] font-semibold text-[#3C5C47] dark:text-[#9CB0A3]">
        Tip: Want to brush moss or lichen onto your rocks? Open <strong>Scenery → Flora → Moss</strong>.
      </p>
    </div>
  );
};
