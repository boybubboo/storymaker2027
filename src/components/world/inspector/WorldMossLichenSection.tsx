import React, { useEffect, useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  Droplets,
  Eye,
  Layers,
  RotateCcw,
  Sparkles,
  Sun,
  Undo2,
} from 'lucide-react';
import {
  MOSS_LICHEN_PRESETS,
  MOSS_LICHEN_TYPE_META,
  resolveMossLichenBrushConfig,
  setMossLichenPreviewMode,
} from '../../../three/world/mossLichenPainter';
import type {
  FloraScatterSettings,
  MossLichenBrushConfig,
  MossLichenPreviewMode,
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
  floraCfg,
  patchFloraSettings,
  strokeCount,
  onUndoLastStroke,
  onClearAllStrokes,
}) => {
  const cfg = resolveMossLichenBrushConfig(floraCfg.mossLichenBrush);
  const isLichenType = cfg.mossType.includes('Lichen');

  const [speciesTab, setSpeciesTab] = useState<'moss' | 'lichen'>(isLichenType ? 'lichen' : 'moss');
  const [showFineTune, setShowFineTune] = useState(false);

  const previewMode: MossLichenPreviewMode = cfg.previewMode ?? 'realistic';

  useEffect(() => {
    setMossLichenPreviewMode(previewMode);
    return () => {
      // Restore realistic moss view when leaving the moss painter panel
      setMossLichenPreviewMode('realistic');
    };
  }, [previewMode]);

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
  const visibleSpecies = speciesTab === 'moss' ? mossTypes : lichenTypes;

  const moisture = cfg.moisture ?? 0.68;
  const shade = cfg.shade ?? 0.54;
  const growth = cfg.growth ?? 0.68;
  const wear = cfg.wear ?? 0.0;

  return (
    <div className="p-2.5 rounded-2xl bg-[#D1E2CE] dark:bg-[#0F1C14] border-2 border-[#365B43] space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 min-w-0">
          <Sparkles size={13} className="text-[#4B8B3B] dark:text-[#86EFAC] shrink-0" />
          <FieldLabel text="Moss & Lichen" />
          <span className="text-[10px] font-bold tabular-nums text-[#3C5C47] dark:text-[#9CB0A3] shrink-0">
            · {strokeCount}
          </span>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={onUndoLastStroke}
            disabled={strokeCount === 0}
            title="Undo last moss/lichen stroke"
            className="p-1.5 rounded-lg bg-[#E6F0E4] dark:bg-[#1B2F23] border border-[#365B43] text-slate-900 dark:text-[#EFE9DB] disabled:opacity-35 hover:border-[#F3C454]"
          >
            <Undo2 size={11} />
          </button>
          <button
            type="button"
            onClick={onClearAllStrokes}
            disabled={strokeCount === 0}
            title="Clear all painted moss & lichen"
            className="p-1.5 rounded-lg bg-[#E6F0E4] dark:bg-[#1B2F23] border border-[#365B43] text-[#3C5C47] dark:text-[#9CB0A3] hover:text-red-500 disabled:opacity-35"
          >
            <RotateCcw size={11} />
          </button>
        </div>
      </div>

      {/* Species Selector: Mosses / Lichens + Mixed Colony toggle */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between gap-1.5">
          <div className="inline-flex rounded-lg bg-[#C2D6BE] dark:bg-[#16271C] p-0.5 border border-[#365B43]/60">
            <button
              type="button"
              onClick={() => setSpeciesTab('moss')}
              className={`px-2 py-0.5 rounded-md text-[10px] font-extrabold transition-colors ${
                speciesTab === 'moss'
                  ? 'bg-[#4B8B3B] text-white'
                  : 'text-[#2F4D39] dark:text-[#A8BDB0]'
              }`}
            >
              Mosses ({mossTypes.length})
            </button>
            <button
              type="button"
              onClick={() => setSpeciesTab('lichen')}
              className={`px-2 py-0.5 rounded-md text-[10px] font-extrabold transition-colors ${
                speciesTab === 'lichen'
                  ? 'bg-[#6F826A] text-white'
                  : 'text-[#2F4D39] dark:text-[#A8BDB0]'
              }`}
            >
              Lichens ({lichenTypes.length})
            </button>
          </div>
          <button
            type="button"
            onClick={() => patchBrush({ mixedColony: !cfg.mixedColony })}
            title="Auto-blend lush damp moss in shaded crevices with dry silver & golden crust lichen on exposed crests"
            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-lg border text-[10px] font-extrabold transition-colors ${
              cfg.mixedColony
                ? 'bg-[#2BB673] border-[#1A5939] text-white'
                : 'bg-[#E6F0E4] dark:bg-[#1B2F23] border-[#365B43] text-[#2F4D39] dark:text-[#B9CCBE] hover:border-[#F3C454]'
            }`}
          >
            <Layers size={10} />
            <span>Mixed Colony</span>
          </button>
        </div>

        <div className={`grid ${visibleSpecies.length <= 4 ? 'grid-cols-2' : 'grid-cols-3'} gap-1`}>
          {visibleSpecies.map((t) => {
            const active = cfg.mossType === t.id;
            return (
              <button
                key={t.id}
                type="button"
                title={t.shortDesc}
                onClick={() =>
                  patchBrush({
                    mossType: t.id,
                    primaryColor: t.defaultColors[0],
                    secondaryColor: t.defaultColors[1],
                    accentColor: t.defaultColors[2],
                    textureScale: t.defaultScale,
                    bumpStrength: t.defaultBump,
                    weatheringBreakup: t.defaultBreakup,
                    topBias: t.defaultTopBias,
                    lichenDust: t.defaultLichenDust,
                  })
                }
                className={`py-1.5 px-1.5 rounded-xl border text-[10px] font-extrabold text-center transition-colors ${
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

      {/* Ecological Habitat Controls (WeedsJS Moss Studio) */}
      <div className="p-2.5 rounded-xl bg-[#E6F0E4] dark:bg-[#16271C] border border-[#365B43]/80 space-y-2">
        <div className="flex items-center justify-between">
          <span className="text-[10px] font-extrabold uppercase tracking-wider text-[#2F503B] dark:text-[#9FD6AE] flex items-center gap-1">
            <Droplets size={11} /> Habitat &amp; Colony
          </span>
          <div className="inline-flex items-center gap-0.5 rounded-md bg-[#D1E2CE] dark:bg-[#0F1C14] p-0.5 border border-[#365B43]/50">
            <Eye size={10} className="mx-1 text-[#3C5C47] dark:text-[#9CB0A3]" />
            {(['realistic', 'coverage', 'moisture'] as MossLichenPreviewMode[]).map((mode) => (
              <button
                key={mode}
                type="button"
                onClick={() => patchBrush({ previewMode: mode })}
                title={
                  mode === 'realistic'
                    ? 'Realistic shaded moss & velvet sheen'
                    : mode === 'coverage'
                    ? 'Inspect colony coverage density'
                    : 'Inspect surface moisture distribution'
                }
                className={`px-1.5 py-0.5 rounded text-[9px] font-extrabold capitalize transition-colors ${
                  previewMode === mode
                    ? 'bg-[#2BB673] text-white'
                    : 'text-[#3C5C47] dark:text-[#9CB0A3] hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {mode === 'realistic' ? 'Look' : mode === 'coverage' ? 'Cover' : 'Moist'}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <label className="space-y-0.5" title="Drives lush damp emerald velvet & dewy sheen vs dry sun-baked olive">
            <div className="flex justify-between text-[10px] font-bold">
              <span>Moisture</span>
              <span className="tabular-nums">{Math.round(moisture * 100)}%</span>
            </div>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={moisture}
              onChange={(e) => patchBrush({ moisture: Number(e.target.value) })}
              className="w-full h-1.5 accent-[#2596BE] cursor-pointer"
            />
          </label>
          <label className="space-y-0.5" title="High shade lets moss climb shaded bark/rock crevices and deepens emerald shadow">
            <div className="flex justify-between text-[10px] font-bold">
              <span className="inline-flex items-center gap-0.5">
                <Sun size={9} /> Shade
              </span>
              <span className="tabular-nums">{Math.round(shade * 100)}%</span>
            </div>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={shade}
              onChange={(e) => patchBrush({ shade: Number(e.target.value) })}
              className="w-full h-1.5 accent-[#3A7D44] cursor-pointer"
            />
          </label>
          <label className="space-y-0.5" title="Controls colony spread & sculptural velvet cushion thickness">
            <div className="flex justify-between text-[10px] font-bold">
              <span>Colony Growth</span>
              <span className="tabular-nums">{Math.round(growth * 100)}%</span>
            </div>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={growth}
              onChange={(e) => patchBrush({ growth: Number(e.target.value) })}
              className="w-full h-1.5 accent-[#4B8B3B] cursor-pointer"
            />
          </label>
          <label className="space-y-0.5" title="Carves natural bare rock & foot-worn gaps inside the moss colony">
            <div className="flex justify-between text-[10px] font-bold">
              <span>Wear / Trails</span>
              <span className="tabular-nums">{Math.round(wear * 100)}%</span>
            </div>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={wear}
              onChange={(e) => patchBrush({ wear: Number(e.target.value) })}
              className="w-full h-1.5 accent-[#B47B38] cursor-pointer"
            />
          </label>
        </div>
      </div>

      {/* Core Brush Size & Strength */}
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

      {/* Quick Habitat & Multi-Hue Presets */}
      <div className="space-y-1.5">
        <div className="text-[10px] font-extrabold uppercase tracking-wider text-[#3C5C47] dark:text-[#9CB0A3]">
          Habitat Presets
        </div>
        <div className="grid grid-cols-2 gap-1">
          {MOSS_LICHEN_PRESETS.map((p) => {
            const isMatch =
              cfg.mossType === p.mossType &&
              cfg.primaryColor.toLowerCase() === p.colors[0].toLowerCase() &&
              cfg.secondaryColor.toLowerCase() === p.colors[1].toLowerCase() &&
              cfg.accentColor.toLowerCase() === p.colors[2].toLowerCase() &&
              Boolean(cfg.mixedColony) === Boolean(p.mixedColony);
            return (
              <button
                key={p.id}
                type="button"
                onClick={() => {
                  setSpeciesTab(p.mossType.includes('Lichen') ? 'lichen' : 'moss');
                  patchBrush({
                    mossType: p.mossType,
                    primaryColor: p.colors[0],
                    secondaryColor: p.colors[1],
                    accentColor: p.colors[2],
                    hueVariation: p.hueVariation,
                    lichenDust: p.lichenDust,
                    weatheringBreakup: p.breakup,
                    topBias: p.topBias,
                    moisture: p.moisture ?? 0.68,
                    shade: p.shade ?? 0.54,
                    growth: p.growth ?? 0.68,
                    wear: p.wear ?? 0.0,
                    mixedColony: Boolean(p.mixedColony),
                  });
                }}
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

      {/* Collapsible Fine-Tune Palette & Surface Detail */}
      <div className="pt-1 border-t border-[#365B43]/50">
        <button
          type="button"
          onClick={() => setShowFineTune((v) => !v)}
          className="w-full flex items-center justify-between text-[10px] font-extrabold uppercase tracking-wider text-[#3C5C47] dark:text-[#9CB0A3] hover:text-slate-900 dark:hover:text-white py-0.5"
        >
          <span>Palette &amp; Surface Detail</span>
          {showFineTune ? <ChevronDown size={12} /> : <ChevronRight size={12} />}
        </button>

        {showFineTune && (
          <div className="mt-2 space-y-2.5">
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
        )}
      </div>
    </div>
  );
};
