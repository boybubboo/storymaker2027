import React from 'react';
import { Eraser, Paintbrush, RotateCcw, Sparkles, Undo2 } from 'lucide-react';
import {
  MOSS_LICHEN_PRESETS,
  MOSS_LICHEN_TYPE_META,
  resolveMossLichenBrushConfig,
} from '../../../three/world/mossLichenPainter';
import type {
  FloraScatterSettings,
  MossLichenBrushConfig,
  TerrainBrush,
  ViewportTool,
} from '../../../types/maker';
import { FieldLabel } from '../../ui/MakerUI';

interface WorldMossLichenSectionProps {
  activeTool: ViewportTool;
  brush: TerrainBrush;
  setTool: (t: ViewportTool) => void;
  setBrush: (b: TerrainBrush) => void;
  floraCfg: FloraScatterSettings;
  patchFloraSettings: (updater: (cur: FloraScatterSettings) => FloraScatterSettings) => void;
  strokeCount: number;
  onUndoLastStroke: () => void;
  onClearAllStrokes: () => void;
}

export const WorldMossLichenSection: React.FC<WorldMossLichenSectionProps> = ({
  activeTool,
  brush,
  setTool,
  setBrush,
  floraCfg,
  patchFloraSettings,
  strokeCount,
  onUndoLastStroke,
  onClearAllStrokes,
}) => {
  const cfg = resolveMossLichenBrushConfig(floraCfg.mossLichenBrush);
  const isPaintActive = activeTool === 'terrain' && brush === 'paintMossLichen';
  const isEraseActive = activeTool === 'terrain' && brush === 'eraseMossLichen';
  const isLichenType = cfg.mossType.includes('Lichen');

  const patchBrush = (patch: Partial<MossLichenBrushConfig>) => {
    patchFloraSettings((cur) => ({
      ...cur,
      mossLichenBrush: {
        ...resolveMossLichenBrushConfig(cur.mossLichenBrush),
        ...patch,
      },
    }));
  };

  const mossTypes = MOSS_LICHEN_TYPE_META.filter((m) => m.category === 'moss');
  const lichenTypes = MOSS_LICHEN_TYPE_META.filter((m) => m.category === 'lichen');

  return (
    <div className="p-3 rounded-2xl bg-[#D1E2CE] dark:bg-[#0F1C14] border-2 border-[#365B43] space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <Sparkles size={13} className="text-[#4B8B3B] dark:text-[#86EFAC]" />
          <FieldLabel text="Moss & Lichen Painter" />
        </div>
        <span className="text-[10px] font-bold tabular-nums text-[#3C5C47] dark:text-[#9CB0A3]">
          {strokeCount} {strokeCount === 1 ? 'stroke' : 'strokes'}
        </span>
      </div>

      <p className="text-[10px] text-[#3C5C47] dark:text-[#9CB0A3] leading-snug">
        Paint flush, multi-hue moss &amp; weathering lichen directly onto any tree trunk, root, boulder, or cave rock in the scene.
      </p>

      {/* Activate / Erase / Undo / Clear */}
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          onClick={() => {
            setTool('terrain');
            setBrush('paintMossLichen');
          }}
          className={`flex-1 inline-flex items-center justify-center gap-1.5 py-2 px-2 rounded-xl text-xs font-extrabold border-2 transition-colors ${
            isPaintActive
              ? 'bg-[#4B8B3B] border-[#1F3E19] text-white'
              : 'bg-[#E6F0E4] dark:bg-[#1B2F23] border-[#365B43] text-slate-900 dark:text-[#EFE9DB] hover:border-[#F3C454]'
          }`}
        >
          <Paintbrush size={12} />
          <span>{isPaintActive ? 'Painting...' : 'Paint'}</span>
        </button>
        <button
          type="button"
          onClick={() => {
            setTool('terrain');
            setBrush('eraseMossLichen');
          }}
          className={`inline-flex items-center justify-center gap-1 py-2 px-2.5 rounded-xl text-xs font-extrabold border-2 transition-colors ${
            isEraseActive
              ? 'bg-[#DC2626] border-[#7F1D1D] text-white'
              : 'bg-[#E6F0E4] dark:bg-[#1B2F23] border-[#365B43] text-slate-900 dark:text-[#EFE9DB] hover:border-[#EF4444]'
          }`}
          title="Erase painted moss & lichen"
        >
          <Eraser size={12} />
          <span>Erase</span>
        </button>
        <button
          type="button"
          onClick={onUndoLastStroke}
          disabled={strokeCount === 0}
          title="Undo last moss/lichen stroke"
          className="p-2 rounded-xl bg-[#E6F0E4] dark:bg-[#1B2F23] border-2 border-[#365B43] text-slate-900 dark:text-[#EFE9DB] disabled:opacity-35 hover:border-[#F3C454]"
        >
          <Undo2 size={12} />
        </button>
        <button
          type="button"
          onClick={onClearAllStrokes}
          disabled={strokeCount === 0}
          title="Clear all painted moss & lichen"
          className="p-2 rounded-xl bg-[#E6F0E4] dark:bg-[#1B2F23] border-2 border-[#365B43] text-[#3C5C47] dark:text-[#9CB0A3] hover:text-red-500 disabled:opacity-35"
        >
          <RotateCcw size={12} />
        </button>
      </div>

      {/* Moss Types */}
      <div className="space-y-1.5">
        <div className="text-[10px] font-extrabold uppercase tracking-wider text-[#3C5C47] dark:text-[#9CB0A3]">
          Moss Texture Type
        </div>
        <div className="grid grid-cols-3 gap-1">
          {mossTypes.map((t) => {
            const active = cfg.mossType === t.id;
            return (
              <button
                key={t.id}
                type="button"
                title={t.shortDesc}
                onClick={() =>
                  patchBrush({
                    mossType: t.id,
                    textureScale: t.defaultScale,
                    bumpStrength: t.defaultBump,
                    weatheringBreakup: t.defaultBreakup,
                    topBias: t.defaultTopBias,
                    lichenDust: t.defaultLichenDust,
                  })
                }
                className={`py-1.5 px-1 rounded-xl border text-[10px] font-extrabold text-center transition-colors ${
                  active
                    ? 'bg-[#F3C454] border-[#2F503B] text-[#171C18]'
                    : 'bg-[#E6F0E4] dark:bg-[#1B2F23] border-[#365B43] text-slate-900 dark:text-[#EFE9DB] hover:border-[#F3C454]'
                }`}
              >
                <div className="flex justify-center gap-0.5 mb-0.5">
                  {t.defaultColors.map((hex, i) => (
                    <span
                      key={i}
                      className="w-2 h-2 rounded-full border border-black/20"
                      style={{ backgroundColor: hex }}
                    />
                  ))}
                </div>
                <span className="block truncate leading-tight">{t.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Lichen Types */}
      <div className="space-y-1.5">
        <div className="text-[10px] font-extrabold uppercase tracking-wider text-[#3C5C47] dark:text-[#9CB0A3]">
          Lichen Weathering Type
        </div>
        <div className="grid grid-cols-3 gap-1">
          {lichenTypes.map((t) => {
            const active = cfg.mossType === t.id;
            return (
              <button
                key={t.id}
                type="button"
                title={t.shortDesc}
                onClick={() =>
                  patchBrush({
                    mossType: t.id,
                    textureScale: t.defaultScale,
                    bumpStrength: t.defaultBump,
                    weatheringBreakup: t.defaultBreakup,
                    topBias: t.defaultTopBias,
                    lichenDust: 0,
                  })
                }
                className={`py-1.5 px-1 rounded-xl border text-[10px] font-extrabold text-center transition-colors ${
                  active
                    ? 'bg-[#F3C454] border-[#2F503B] text-[#171C18]'
                    : 'bg-[#E6F0E4] dark:bg-[#1B2F23] border-[#365B43] text-slate-900 dark:text-[#EFE9DB] hover:border-[#F3C454]'
                }`}
              >
                <div className="flex justify-center gap-0.5 mb-0.5">
                  {t.defaultColors.map((hex, i) => (
                    <span
                      key={i}
                      className="w-2 h-2 rounded-full border border-black/20"
                      style={{ backgroundColor: hex }}
                    />
                  ))}
                </div>
                <span className="block truncate leading-tight">{t.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Multi-Hue Color Presets */}
      <div className="space-y-1.5">
        <div className="text-[10px] font-extrabold uppercase tracking-wider text-[#3C5C47] dark:text-[#9CB0A3]">
          Multi-Hue Palettes
        </div>
        <div className="grid grid-cols-2 gap-1">
          {MOSS_LICHEN_PRESETS.map((p) => {
            const isMatch =
              cfg.mossType === p.mossType &&
              cfg.primaryColor.toLowerCase() === p.colors[0].toLowerCase() &&
              cfg.secondaryColor.toLowerCase() === p.colors[1].toLowerCase() &&
              cfg.accentColor.toLowerCase() === p.colors[2].toLowerCase();
            return (
              <button
                key={p.id}
                type="button"
                onClick={() =>
                  patchBrush({
                    mossType: p.mossType,
                    primaryColor: p.colors[0],
                    secondaryColor: p.colors[1],
                    accentColor: p.colors[2],
                    hueVariation: p.hueVariation,
                    lichenDust: p.lichenDust,
                    weatheringBreakup: p.breakup,
                    topBias: p.topBias,
                  })
                }
                className={`flex items-center gap-1.5 px-1.5 py-1 rounded-lg border text-[10px] font-bold text-left transition-colors ${
                  isMatch
                    ? 'bg-[#2BB673]/25 border-[#2BB673] text-slate-900 dark:text-white'
                    : 'bg-[#E6F0E4] dark:bg-[#1B2F23] border-[#365B43] text-slate-900 dark:text-[#EFE9DB] hover:border-[#F3C454]'
                }`}
              >
                <span
                  className="w-5 h-3 rounded-sm border border-black/25 shrink-0"
                  style={{
                    background: `linear-gradient(90deg, ${p.colors[0]} 0%, ${p.colors[1]} 52%, ${p.colors[2]} 100%)`,
                  }}
                />
                <span className="truncate">{p.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Custom 3-Hue Swatches */}
      <div className="p-2 rounded-xl bg-[#E6F0E4] dark:bg-[#1B2F23] border border-[#365B43] space-y-2">
        <div className="grid grid-cols-3 gap-1.5 text-[10px] font-bold">
          <label className="flex flex-col items-center gap-1 cursor-pointer">
            <span className="text-[#3C5C47] dark:text-[#9CB0A3]">Base</span>
            <input
              type="color"
              value={cfg.primaryColor}
              onChange={(e) => patchBrush({ primaryColor: e.target.value })}
              className="w-full h-6 rounded border-0 bg-transparent cursor-pointer"
            />
          </label>
          <label className="flex flex-col items-center gap-1 cursor-pointer">
            <span className="text-[#3C5C47] dark:text-[#9CB0A3]">Mid</span>
            <input
              type="color"
              value={cfg.secondaryColor}
              onChange={(e) => patchBrush({ secondaryColor: e.target.value })}
              className="w-full h-6 rounded border-0 bg-transparent cursor-pointer"
            />
          </label>
          <label className="flex flex-col items-center gap-1 cursor-pointer">
            <span className="text-[#3C5C47] dark:text-[#9CB0A3]">Tip / Rim</span>
            <input
              type="color"
              value={cfg.accentColor}
              onChange={(e) => patchBrush({ accentColor: e.target.value })}
              className="w-full h-6 rounded border-0 bg-transparent cursor-pointer"
            />
          </label>
        </div>

        <label className="block space-y-0.5">
          <div className="flex justify-between text-[10px] font-bold">
            <span>Multi-Hue Variation</span>
            <span className="tabular-nums">{Math.round(cfg.hueVariation * 100)}%</span>
          </div>
          <input
            type="range"
            min={0}
            max={1}
            step={0.05}
            value={cfg.hueVariation}
            onChange={(e) => patchBrush({ hueVariation: Number(e.target.value) })}
            className="w-full h-1.5 accent-[#4B8B3B] cursor-pointer"
          />
        </label>
      </div>

      {/* Brush & Surface Controls */}
      <div className="space-y-2 pt-1 border-t border-[#365B43]/50">
        <div className="grid grid-cols-2 gap-2">
          <label className="space-y-0.5">
            <div className="flex justify-between text-[10px] font-bold">
              <span>Brush Size</span>
              <span className="tabular-nums">{cfg.radius.toFixed(2)}m</span>
            </div>
            <input
              type="range"
              min={0.25}
              max={3.5}
              step={0.05}
              value={cfg.radius}
              onChange={(e) => patchBrush({ radius: Number(e.target.value) })}
              className="w-full h-1.5 accent-[#2BB673] cursor-pointer"
            />
          </label>
          <label className="space-y-0.5">
            <div className="flex justify-between text-[10px] font-bold">
              <span>Strength</span>
              <span className="tabular-nums">{Math.round(cfg.strength * 100)}%</span>
            </div>
            <input
              type="range"
              min={0.15}
              max={1}
              step={0.05}
              value={cfg.strength}
              onChange={(e) => patchBrush({ strength: Number(e.target.value) })}
              className="w-full h-1.5 accent-[#2BB673] cursor-pointer"
            />
          </label>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <label className="space-y-0.5">
            <div className="flex justify-between text-[10px] font-bold">
              <span>Texture Scale</span>
              <span className="tabular-nums">{cfg.textureScale.toFixed(2)}x</span>
            </div>
            <input
              type="range"
              min={0.4}
              max={2.8}
              step={0.05}
              value={cfg.textureScale}
              onChange={(e) => patchBrush({ textureScale: Number(e.target.value) })}
              className="w-full h-1.5 accent-[#F3C454] cursor-pointer"
            />
          </label>
          <label className="space-y-0.5">
            <div className="flex justify-between text-[10px] font-bold">
              <span>Surface Bump</span>
              <span className="tabular-nums">{Math.round(cfg.bumpStrength * 100)}%</span>
            </div>
            <input
              type="range"
              min={0}
              max={1.8}
              step={0.05}
              value={cfg.bumpStrength}
              onChange={(e) => patchBrush({ bumpStrength: Number(e.target.value) })}
              className="w-full h-1.5 accent-[#F3C454] cursor-pointer"
            />
          </label>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <label className="space-y-0.5">
            <div className="flex justify-between text-[10px] font-bold">
              <span>Lacy Breakup</span>
              <span className="tabular-nums">{Math.round(cfg.weatheringBreakup * 100)}%</span>
            </div>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={cfg.weatheringBreakup}
              onChange={(e) => patchBrush({ weatheringBreakup: Number(e.target.value) })}
              className="w-full h-1.5 accent-[#4B8B3B] cursor-pointer"
            />
          </label>
          <label className="space-y-0.5">
            <div className="flex justify-between text-[10px] font-bold">
              <span>Upward Bias</span>
              <span className="tabular-nums">{Math.round(cfg.topBias * 100)}%</span>
            </div>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={cfg.topBias}
              onChange={(e) => patchBrush({ topBias: Number(e.target.value) })}
              className="w-full h-1.5 accent-[#4B8B3B] cursor-pointer"
            />
          </label>
        </div>

        {!isLichenType && (
          <label className="block space-y-0.5">
            <div className="flex justify-between text-[10px] font-bold">
              <span>Lichen Dust Glaze</span>
              <span className="tabular-nums">{Math.round(cfg.lichenDust * 100)}%</span>
            </div>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={cfg.lichenDust}
              onChange={(e) => patchBrush({ lichenDust: Number(e.target.value) })}
              className="w-full h-1.5 accent-[#9CA3AF] cursor-pointer"
            />
          </label>
        )}
      </div>
    </div>
  );
};
