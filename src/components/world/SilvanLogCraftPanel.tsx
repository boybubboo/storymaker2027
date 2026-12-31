import React from 'react';
import {
  Dices,
  GitBranch,
  Paintbrush,
  RotateCcw,
  Scissors,
  Sparkles,
  Trees,
} from 'lucide-react';
import {
  DEFAULT_GRUFFALO_BARK_HEX,
  TREE_BARK_STYLE_OPTIONS,
  TREE_MOSS_COLOR_SWATCHES,
} from '../../data/canopyEnginePresets';
import type {
  SilvanLogSliceConfig,
  SilvanOakParams,
  TreeBarkStyle,
} from '../../types/maker';
import type { SilvanLogBranchStubMeta } from '../../three/foliage/silvanLogBuilder';

export type SilvanLogSlicePhase = 'off' | 'pickCut1' | 'pickCut2' | 'crafted';

interface SilvanLogCraftPanelProps {
  phase: Exclude<SilvanLogSlicePhase, 'off'>;
  silCfg: SilvanOakParams;
  logSlice: SilvanLogSliceConfig;
  cut1T: number | null;
  hoverT: number | null;
  treeScale: number;
  mossColor: string;
  branchStubs: SilvanLogBranchStubMeta[];
  trimBranchesEnabled: boolean;
  onToggleTrimBranches: () => void;
  onSetStubCut: (stubId: string, lengthFrac: number | undefined) => void;
  onResetAllStubCuts: () => void;
  onUpdateLogSlice: (
    patch: Partial<SilvanLogSliceConfig>,
    label?: string,
    recordUndo?: boolean
  ) => void;
  onUpdateSilvan: (
    patch: Partial<SilvanOakParams>,
    label?: string,
    recordUndo?: boolean
  ) => void;
  onUpdateScale: (scale: number) => void;
  onUpdateMossColor: (hex: string) => void;
  onGraftLayer: (kind: 'bough' | 'burl') => void;
  onApplyManualSlice: (startT: number, endT: number) => void;
  onResetCut1: () => void;
  onResliceTrunk: () => void;
  onExitLogMode: () => void;
  onOpenMossPainter: () => void;
}

const LogSlider: React.FC<{
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  display?: string;
  accent?: string;
  onChange: (v: number) => void;
}> = ({ label, value, min, max, step, display, accent = '#5A8770', onChange }) => (
  <label className="block space-y-1">
    <div className="flex items-center justify-between gap-2 text-[11px] font-bold text-[#1A201B] dark:text-[#EEF0EC]">
      <span className="truncate">{label}</span>
      <span className="tabular-nums font-mono text-[10px] text-[#555F56] dark:text-[#9CA69D] shrink-0">
        {display ?? value.toFixed(2)}
      </span>
    </div>
    <input
      type="range"
      min={min}
      max={max}
      step={step}
      value={value}
      onChange={(e) => onChange(parseFloat(e.target.value))}
      style={{ accentColor: accent }}
      className="w-full h-1.5 rounded-lg cursor-pointer"
    />
  </label>
);

export const SilvanLogCraftPanel: React.FC<SilvanLogCraftPanelProps> = ({
  phase,
  silCfg,
  logSlice,
  cut1T,
  hoverT,
  treeScale,
  mossColor,
  branchStubs,
  trimBranchesEnabled,
  onToggleTrimBranches,
  onSetStubCut,
  onResetAllStubCuts,
  onUpdateLogSlice,
  onUpdateSilvan,
  onUpdateScale,
  onUpdateMossColor,
  onGraftLayer,
  onApplyManualSlice,
  onResetCut1,
  onResliceTrunk,
  onExitLogMode,
  onOpenMossPainter,
}) => {
  const isPicking = phase === 'pickCut1' || phase === 'pickCut2';

  if (isPicking) {
    const startPct = Math.round((cut1T ?? logSlice.cutStartT) * 100);
    const endPct = Math.round(
      (phase === 'pickCut2' && hoverT !== null ? hoverT : logSlice.cutEndT) * 100
    );

    return (
      <div className="space-y-4">
        {/* Step Progress Strip */}
        <div className="p-3.5 rounded-xl bg-[#F3F5F2] dark:bg-[#161A17] border border-[#DEC37E]/60 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <div className="w-7 h-7 rounded-lg bg-[#DEC37E]/20 border border-[#DEC37E]/50 flex items-center justify-center text-[#856A28] dark:text-[#DEC37E]">
                <Scissors size={14} />
              </div>
              <div>
                <h3 className="text-xs font-extrabold text-[#1A201B] dark:text-[#EEF0EC]">
                  Slice Trunk into Log
                </h3>
                <p className="text-[10px] font-semibold text-[#555F56] dark:text-[#9CA69D]">
                  {phase === 'pickCut1'
                    ? 'Step 1 of 2 · Click trunk for first cut'
                    : 'Step 2 of 2 · Click trunk for second cut'}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onExitLogMode}
              className="px-2.5 py-1 rounded-lg bg-[#ECEFE9] dark:bg-[#1E2420] border border-[#BAC4BB] dark:border-[#2C352F] text-[10px] font-bold text-[#555F56] dark:text-[#CBD4CC] hover:text-[#1A201B] dark:hover:text-white"
            >
              Cancel
            </button>
          </div>

          <div className="grid grid-cols-3 gap-1.5 text-[10px] font-extrabold">
            <div
              className={`px-2 py-1.5 rounded-lg border text-center ${
                phase === 'pickCut1'
                  ? 'bg-[#DEC37E]/20 border-[#DEC37E] text-[#856A28] dark:text-[#DEC37E]'
                  : 'bg-[#5A8770]/15 border-[#5A8770]/50 text-[#3E6450] dark:text-[#7FA992]'
              }`}
            >
              1. Cut Start
            </div>
            <div
              className={`px-2 py-1.5 rounded-lg border text-center ${
                phase === 'pickCut2'
                  ? 'bg-[#DEC37E]/20 border-[#DEC37E] text-[#856A28] dark:text-[#DEC37E]'
                  : 'bg-[#ECEFE9] dark:bg-[#1E2420] border-[#BAC4BB] dark:border-[#2C352F] text-[#7A847B]'
              }`}
            >
              2. Cut End
            </div>
            <div className="px-2 py-1.5 rounded-lg border bg-[#ECEFE9] dark:bg-[#1E2420] border-[#BAC4BB] dark:border-[#2C352F] text-[#7A847B] text-center">
              3. Lay &amp; Craft
            </div>
          </div>

          <p className="text-[11px] leading-relaxed text-[#4A544B] dark:text-[#B5C0B6]">
            {phase === 'pickCut1'
              ? 'Move your cursor along the standing oak trunk — the golden keyline hugs its exact girth. Click to lock your first cut, or drag anywhere to orbit.'
              : 'Now glide to a second spot on the trunk to define the log length and click. Everything outside your two cuts disappears and the log rolls onto its side.'}
          </p>

          {phase === 'pickCut2' && (
            <div className="flex items-center justify-between pt-1">
              <span className="text-[10px] font-mono tabular-nums text-[#5A8770] dark:text-[#7FA992] font-bold">
                Cut 1 locked at {startPct}% height
              </span>
              <button
                type="button"
                onClick={onResetCut1}
                className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-[#ECEFE9] dark:bg-[#1E2420] border border-[#BAC4BB] dark:border-[#2C352F] text-[10px] font-bold hover:border-[#DEC37E]"
              >
                <RotateCcw size={10} />
                <span>Repick Cut 1</span>
              </button>
            </div>
          )}

          {/* Direct numeric cut fallback */}
          <div className="pt-2 border-t border-[#BAC4BB]/60 dark:border-[#2C352F] space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-extrabold uppercase tracking-wider text-[#555F56] dark:text-[#9CA69D]">
                Or Slice by Height
              </span>
              <span className="text-[10px] font-mono tabular-nums text-[#555F56] dark:text-[#9CA69D]">
                {Math.min(startPct, endPct)}% → {Math.max(startPct, endPct)}%
              </span>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <LogSlider
                label="Lower Cut"
                value={logSlice.cutStartT}
                min={0.04}
                max={0.84}
                step={0.01}
                display={`${Math.round(logSlice.cutStartT * 100)}%`}
                onChange={(v) =>
                  onUpdateLogSlice({
                    cutStartT: Math.min(v, logSlice.cutEndT - 0.1),
                  })
                }
              />
              <LogSlider
                label="Upper Cut"
                value={logSlice.cutEndT}
                min={0.16}
                max={0.96}
                step={0.01}
                display={`${Math.round(logSlice.cutEndT * 100)}%`}
                onChange={(v) =>
                  onUpdateLogSlice({
                    cutEndT: Math.max(v, logSlice.cutStartT + 0.1),
                  })
                }
              />
            </div>
            <button
              type="button"
              onClick={() => onApplyManualSlice(logSlice.cutStartT, logSlice.cutEndT)}
              className="w-full py-2 px-3 rounded-xl bg-[#DEC37E] hover:bg-[#D2B46A] text-[#1B1D19] text-xs font-extrabold inline-flex items-center justify-center gap-1.5"
            >
              <Scissors size={13} />
              <span>Slice Selected Section</span>
            </button>
          </div>

          <p className="text-[10px] font-semibold text-[#5A8770] dark:text-[#7FA992]">
            Full tree tools remain active below — shape your tree before slicing both ends.
          </p>
        </div>
      </div>
    );
  }

  // CRAFTED LOG FINISH PANEL
  const hollowLabel =
    logSlice.hollowness <= 0.04
      ? 'Solid Rings'
      : logSlice.hollowness < 0.52
      ? `Carved Ends (${Math.round(logSlice.hollowness * 100)}%)`
      : `Through-Hollow (${Math.round(logSlice.hollowness * 100)}%)`;

  const splitsLabel =
    logSlice.endSplits <= 0.04
      ? 'Clean Saw Cut'
      : logSlice.endSplits < 0.55
      ? `Weathered (${Math.round(logSlice.endSplits * 100)}%)`
      : `Splintered (${Math.round(logSlice.endSplits * 100)}%)`;

  return (
    <div className="space-y-3.5">
      {/* Compact Log Header Bar */}
      <div className="p-3 rounded-xl bg-[#F3F5F2] dark:bg-[#161A17] border border-[#DEC37E]/50 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-7 h-7 rounded-lg bg-[#DEC37E]/20 border border-[#DEC37E]/50 flex items-center justify-center text-[#856A28] dark:text-[#DEC37E] shrink-0">
            <Scissors size={13} />
          </div>
          <div className="min-w-0">
            <span className="text-xs font-extrabold block truncate">
              Silvan Sliced Log
            </span>
            <span className="text-[10px] font-mono tabular-nums text-[#555F56] dark:text-[#9CA69D] block">
              Trunk {Math.round(Math.min(logSlice.cutStartT, logSlice.cutEndT) * 100)}%–
              {Math.round(Math.max(logSlice.cutStartT, logSlice.cutEndT) * 100)}%
            </span>
          </div>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={onResliceTrunk}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#DEC37E]/18 hover:bg-[#DEC37E]/28 border border-[#DEC37E]/60 text-[#856A28] dark:text-[#DEC37E] text-[11px] font-extrabold"
          >
            <Scissors size={11} />
            <span>Re-Slice</span>
          </button>
          <button
            type="button"
            onClick={onExitLogMode}
            title="Return to standing full Silvan oak tree"
            className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg bg-[#ECEFE9] dark:bg-[#1E2420] border border-[#BAC4BB] dark:border-[#2C352F] text-[11px] font-bold text-[#555F56] dark:text-[#CBD4CC] hover:text-[#1A201B] dark:hover:text-white"
          >
            <Trees size={11} />
            <span>Tree</span>
          </button>
        </div>
      </div>

      {/* Length, End Taper & Scale */}
      <div className="p-3 rounded-xl bg-[#F3F5F2] dark:bg-[#161A17] border border-[#BAC4BB] dark:border-[#2C352F] space-y-3">
        <span className="text-[11px] font-extrabold uppercase tracking-wider text-[#555F56] dark:text-[#9CA69D] block">
          Log Length, Taper &amp; Orientation
        </span>
        <div className="grid grid-cols-2 gap-3">
          <LogSlider
            label="Log Length"
            value={logSlice.lengthScale ?? 1.0}
            min={0.4}
            max={2.4}
            step={0.04}
            accent="#DEC37E"
            display={`${(logSlice.lengthScale ?? 1.0).toFixed(2)}×`}
            onChange={(v) => onUpdateLogSlice({ lengthScale: v }, 'log length')}
          />
          <LogSlider
            label="End Taper"
            value={logSlice.endTaper ?? 0}
            min={-0.55}
            max={0.55}
            step={0.02}
            accent="#DEC37E"
            display={
              Math.abs(logSlice.endTaper ?? 0) < 0.02
                ? 'Even'
                : `${(logSlice.endTaper ?? 0) > 0 ? '+' : ''}${Math.round((logSlice.endTaper ?? 0) * 100)}%`
            }
            onChange={(v) => onUpdateLogSlice({ endTaper: v }, 'log end taper')}
          />
          <LogSlider
            label="End Flare"
            value={logSlice.endFlare}
            min={0}
            max={0.55}
            step={0.01}
            accent="#DEC37E"
            display={`${Math.round(logSlice.endFlare * 100)}%`}
            onChange={(v) => onUpdateLogSlice({ endFlare: v }, 'log end flare')}
          />
          <LogSlider
            label="Overall Scale"
            value={treeScale}
            min={0.35}
            max={3.5}
            step={0.05}
            display={`${treeScale.toFixed(2)}×`}
            onChange={onUpdateScale}
          />
          <LogSlider
            label="Axial Roll"
            value={logSlice.rollDeg}
            min={-180}
            max={180}
            step={3}
            display={`${Math.round(logSlice.rollDeg)}°`}
            onChange={(v) => onUpdateLogSlice({ rollDeg: v }, 'log axial roll')}
          />
          <LogSlider
            label="Gnarl &amp; Ribs"
            value={silCfg.gnarl}
            min={0.1}
            max={1.65}
            step={0.02}
            display={`${Math.round(silCfg.gnarl * 100)}%`}
            onChange={(v) => onUpdateSilvan({ gnarl: v })}
          />
        </div>
      </div>

      {/* Hollow Core & Wall Thickness */}
      <div className="p-3 rounded-xl bg-[#F3F5F2] dark:bg-[#161A17] border border-[#BAC4BB] dark:border-[#2C352F] space-y-3">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] font-extrabold uppercase tracking-wider text-[#555F56] dark:text-[#9CA69D]">
            Interior Hollow &amp; Wall Thickness
          </span>
          <div className="flex items-center gap-1">
            {(
              [
                { label: 'Solid', val: 0 },
                { label: 'Carved', val: 0.36 },
                { label: 'Tunnel', val: 0.82 },
              ] as const
            ).map((p) => (
              <button
                key={p.label}
                type="button"
                onClick={() => onUpdateLogSlice({ hollowness: p.val }, `log ${p.label.toLowerCase()}`, true)}
                className={`px-1.5 py-0.5 rounded-md text-[9.5px] font-extrabold border ${
                  Math.abs(logSlice.hollowness - p.val) < 0.14
                    ? 'bg-[#DEC37E]/25 border-[#DEC37E] text-[#856A28] dark:text-[#DEC37E]'
                    : 'bg-[#ECEFE9] dark:bg-[#1E2420] border-[#BAC4BB] dark:border-[#2C352F] text-[#555F56] dark:text-[#9CA69D]'
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>
        </div>
        <LogSlider
          label="Hollow Interior"
          value={logSlice.hollowness}
          min={0}
          max={1}
          step={0.02}
          accent="#DEC37E"
          display={hollowLabel}
          onChange={(v) => onUpdateLogSlice({ hollowness: v }, 'log hollowness')}
        />
        <LogSlider
          label="Interior Wall Thickness"
          value={logSlice.wallThickness}
          min={0.12}
          max={0.48}
          step={0.01}
          accent="#DEC37E"
          display={logSlice.hollowness <= 0.04 ? 'Solid (0% hollow)' : `${Math.round(logSlice.wallThickness * 100)}%`}
          onChange={(v) =>
            onUpdateLogSlice(
              {
                wallThickness: v,
                ...(logSlice.hollowness <= 0.04 ? { hollowness: 0.6 } : {}),
              },
              'log wall thickness'
            )
          }
        />
      </div>

      {/* Bark End Splits & Knot Control */}
      <div className="p-3 rounded-xl bg-[#F3F5F2] dark:bg-[#161A17] border border-[#BAC4BB] dark:border-[#2C352F] space-y-3">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] font-extrabold uppercase tracking-wider text-[#555F56] dark:text-[#9CA69D]">
            Bark End Splits &amp; Knots
          </span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => onGraftLayer('burl')}
              className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-[#DEC37E]/15 hover:bg-[#DEC37E]/25 border border-[#DEC37E]/45 text-[#856A28] dark:text-[#DEC37E] text-[10px] font-extrabold"
            >
              <GitBranch size={10} />
              <span>+ Burl</span>
            </button>
            <button
              type="button"
              onClick={() =>
                onUpdateLogSlice(
                  { splitSeed: Math.floor(Math.random() * 90000) + 100 },
                  're-roll log splits & knots',
                  true
                )
              }
              title="Randomize bark end splits, knots & small branches"
              className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-[#ECEFE9] dark:bg-[#1E2420] border border-[#BAC4BB] dark:border-[#2C352F] hover:border-[#DEC37E] text-[10px] font-bold"
            >
              <Dices size={10} />
              <span>Re-Roll</span>
            </button>
          </div>
        </div>
        <LogSlider
          label="Bark End Splits"
          value={logSlice.endSplits}
          min={0}
          max={1}
          step={0.02}
          accent="#DEC37E"
          display={splitsLabel}
          onChange={(v) => onUpdateLogSlice({ endSplits: v }, 'log end splits')}
        />
        <div className="grid grid-cols-2 gap-3">
          <LogSlider
            label="Extra Knots"
            value={logSlice.extraKnots ?? 0}
            min={0}
            max={8}
            step={1}
            accent="#DEC37E"
            display={`${Math.round(logSlice.extraKnots ?? 0)}`}
            onChange={(v) => onUpdateLogSlice({ extraKnots: Math.round(v) }, 'log extra knots')}
          />
          <LogSlider
            label="Knot Relief"
            value={logSlice.knotStrength ?? 1.0}
            min={0}
            max={2.0}
            step={0.05}
            accent="#DEC37E"
            display={`${Math.round((logSlice.knotStrength ?? 1.0) * 100)}%`}
            onChange={(v) => onUpdateLogSlice({ knotStrength: v }, 'log knot relief')}
          />
        </div>
      </div>

      {/* Branch Trimming — Click on log branches or fine-tune each cut */}
      <div className="p-3 rounded-xl bg-[#F3F5F2] dark:bg-[#161A17] border border-[#BAC4BB] dark:border-[#2C352F] space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 min-w-0">
            <Scissors size={12} className="text-[#856A28] dark:text-[#DEC37E] shrink-0" />
            <span className="text-[11px] font-extrabold uppercase tracking-wider text-[#555F56] dark:text-[#9CA69D] truncate">
              Branch Trimming
            </span>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            {(branchStubs.some((s) => s.isCustomCut) ||
              Object.keys(logSlice.stubCuts ?? {}).length > 0) && (
              <button
                type="button"
                onClick={onResetAllStubCuts}
                className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-[#ECEFE9] dark:bg-[#1E2420] border border-[#BAC4BB] dark:border-[#2C352F] hover:border-[#5A8770] text-[10px] font-bold text-[#555F56] dark:text-[#CBD4CC]"
              >
                <RotateCcw size={10} />
                <span>Restore All</span>
              </button>
            )}
            <button
              type="button"
              onClick={onToggleTrimBranches}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border text-[10px] font-extrabold transition-colors ${
                trimBranchesEnabled
                  ? 'bg-[#DEC37E] border-[#8F7434] text-[#1B1D19]'
                  : 'bg-[#ECEFE9] dark:bg-[#1E2420] border-[#BAC4BB] dark:border-[#2C352F] text-[#555F56] dark:text-[#CBD4CC] hover:border-[#DEC37E]'
              }`}
            >
              <Scissors size={10} />
              <span>{trimBranchesEnabled ? 'Click to Trim' : 'Trim Off'}</span>
            </button>
          </div>
        </div>

        {branchStubs.length === 0 ? (
          <div className="flex items-center justify-between gap-2 pt-0.5">
            <p className="text-[11px] text-[#5F6960] dark:text-[#8F9A90] leading-snug">
              No branches grew inside this trunk section yet.
            </p>
            <button
              type="button"
              onClick={() => onGraftLayer('bough')}
              className="shrink-0 inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#5A8770]/15 hover:bg-[#5A8770]/25 border border-[#5A8770]/45 text-[#3E6450] dark:text-[#7FA992] text-[10px] font-extrabold"
            >
              <GitBranch size={10} />
              <span>+ Branch</span>
            </button>
          </div>
        ) : (
          <>
            {trimBranchesEnabled && branchStubs.some((s) => !s.isRemoved) && (
              <p className="text-[10px] leading-snug text-[#6F5C2A] dark:text-[#DEC37E]/90">
                Glide over any branch on the log and click to cut it cleanly — drag anywhere to orbit.
              </p>
            )}
            <div className="space-y-1.5 max-h-40 overflow-y-auto pr-0.5">
              {branchStubs.map((stub) => {
                const effectiveVal = stub.isRemoved ? 0 : stub.currentLength;
                const pctLabel = stub.isRemoved
                  ? 'Flush'
                  : `${Math.round(effectiveVal * 100)}%`;
                return (
                  <div
                    key={stub.id}
                    className={`flex items-center gap-2 px-2 py-1.5 rounded-lg border ${
                      stub.isRemoved
                        ? 'bg-[#ECEFE9]/60 dark:bg-[#141815] border-[#BAC4BB]/60 dark:border-[#242B26] opacity-75'
                        : 'bg-[#ECEFE9] dark:bg-[#1C211E] border-[#BAC4BB] dark:border-[#2C352F]'
                    }`}
                  >
                    <span className="text-[10px] font-extrabold text-[#1A201B] dark:text-[#EEF0EC] w-16 truncate shrink-0">
                      {stub.label}
                    </span>
                    <input
                      type="range"
                      min={0}
                      max={1}
                      step={0.02}
                      value={effectiveVal}
                      onChange={(e) => {
                        const v = parseFloat(e.target.value);
                        onSetStubCut(stub.id, v <= 0.015 ? 0 : v);
                      }}
                      style={{ accentColor: stub.isRemoved ? '#9CA69D' : '#DEC37E' }}
                      className="flex-1 min-w-0 h-1.5 rounded-lg cursor-pointer"
                    />
                    <span className="tabular-nums font-mono text-[10px] text-[#555F56] dark:text-[#9CA69D] w-9 text-right shrink-0">
                      {pctLabel}
                    </span>
                    {!stub.isRemoved ? (
                      <button
                        type="button"
                        title={`Trim ${stub.label} flush`}
                        onClick={() => onSetStubCut(stub.id, 0)}
                        className="p-1 rounded-md bg-[#F07167]/15 hover:bg-[#F07167]/28 border border-[#F07167]/40 text-[#B4433B] dark:text-[#F4938B] shrink-0"
                      >
                        <Scissors size={10} />
                      </button>
                    ) : (
                      <button
                        type="button"
                        title={`Restore ${stub.label}`}
                        onClick={() => onSetStubCut(stub.id, undefined)}
                        className="p-1 rounded-md bg-[#5A8770]/18 hover:bg-[#5A8770]/30 border border-[#5A8770]/45 text-[#3E6450] dark:text-[#7FA992] shrink-0"
                      >
                        <RotateCcw size={10} />
                      </button>
                    )}
                    {!stub.isRemoved && stub.isCustomCut && (
                      <button
                        type="button"
                        title={`Reset ${stub.label} to default`}
                        onClick={() => onSetStubCut(stub.id, undefined)}
                        className="p-1 rounded-md bg-[#ECEFE9] dark:bg-[#1E2420] border border-[#BAC4BB] dark:border-[#2C352F] text-[#555F56] dark:text-[#9CA69D] hover:text-[#1A201B] dark:hover:text-white shrink-0"
                      >
                        <RotateCcw size={10} />
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </>
        )}
      </div>

      {/* Small Branch & Stub Controls */}
      <div className="p-3 rounded-xl bg-[#F3F5F2] dark:bg-[#161A17] border border-[#BAC4BB] dark:border-[#2C352F] space-y-3">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] font-extrabold uppercase tracking-wider text-[#555F56] dark:text-[#9CA69D]">
            Small Branches &amp; Stubs
          </span>
          <button
            type="button"
            onClick={() => onGraftLayer('bough')}
            className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-[#5A8770]/15 hover:bg-[#5A8770]/25 border border-[#5A8770]/45 text-[#3E6450] dark:text-[#7FA992] text-[10px] font-extrabold"
          >
            <GitBranch size={10} />
            <span>+ Graft Branch</span>
          </button>
        </div>

        <div className="grid grid-cols-3 gap-2.5">
          <LogSlider
            label="Small Branches"
            value={logSlice.smallBranchCount ?? 0}
            min={0}
            max={10}
            step={1}
            display={`${Math.round(logSlice.smallBranchCount ?? 0)}`}
            onChange={(v) => onUpdateLogSlice({ smallBranchCount: Math.round(v) }, 'log small branches')}
          />
          <LogSlider
            label="Branch Length"
            value={logSlice.stubLength}
            min={0}
            max={1}
            step={0.02}
            display={logSlice.stubLength <= 0.02 ? 'Flush' : `${Math.round(logSlice.stubLength * 100)}%`}
            onChange={(v) => onUpdateLogSlice({ stubLength: v }, 'log branch length')}
          />
          <LogSlider
            label="Thickness"
            value={logSlice.stubThickness ?? 1.0}
            min={0.4}
            max={1.8}
            step={0.04}
            display={`${Math.round((logSlice.stubThickness ?? 1.0) * 100)}%`}
            onChange={(v) => onUpdateLogSlice({ stubThickness: v }, 'log branch thickness')}
          />
        </div>
      </div>

      {/* Moss & Direct Paint Shortcut */}
      <div className="p-3 rounded-xl bg-[#F3F5F2] dark:bg-[#161A17] border border-[#BAC4BB] dark:border-[#2C352F] space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] font-extrabold uppercase tracking-wider text-[#555F56] dark:text-[#9CA69D]">
            Moss &amp; Hand Painting
          </span>
          <button
            type="button"
            onClick={onOpenMossPainter}
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#5A8770]/18 hover:bg-[#5A8770]/28 border border-[#5A8770]/50 text-[#3E6450] dark:text-[#7FA992] text-[11px] font-extrabold"
          >
            <Paintbrush size={11} />
            <span>Paint Moss on Log</span>
          </button>
        </div>

        <LogSlider
          label="Natural Top-Side Moss"
          value={logSlice.mossAmount}
          min={0}
          max={1.2}
          step={0.02}
          accent="#5D8E34"
          display={`${Math.round(logSlice.mossAmount * 100)}%`}
          onChange={(v) => onUpdateLogSlice({ mossAmount: v }, 'log moss amount')}
        />

        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] font-bold text-[#555F56] dark:text-[#9CA69D]">
            Moss Tone
          </span>
          <div className="flex items-center gap-1.5">
            {TREE_MOSS_COLOR_SWATCHES.map((sw) => {
              const active = mossColor.toLowerCase() === sw.hex.toLowerCase();
              return (
                <button
                  key={sw.id}
                  type="button"
                  title={sw.label}
                  onClick={() => onUpdateMossColor(sw.hex)}
                  style={{ backgroundColor: sw.hex }}
                  className={`w-5 h-5 rounded-full border-2 transition-transform ${
                    active ? 'border-white scale-110 shadow-sm' : 'border-black/25 hover:scale-105'
                  }`}
                />
              );
            })}
            <input
              type="color"
              value={mossColor}
              onChange={(e) => onUpdateMossColor(e.target.value)}
              className="w-6 h-5 rounded cursor-pointer border border-[#BAC4BB] dark:border-[#2C352F] bg-transparent"
            />
          </div>
        </div>
      </div>

      {/* Bark Style & Color */}
      <div className="p-3 rounded-xl bg-[#F3F5F2] dark:bg-[#161A17] border border-[#BAC4BB] dark:border-[#2C352F] space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] font-extrabold uppercase tracking-wider text-[#555F56] dark:text-[#9CA69D]">
            Bark Style &amp; Tone
          </span>
          <div className="flex items-center gap-1.5">
            <Sparkles size={11} className="text-[#9B5642]" />
            <input
              type="color"
              value={silCfg.barkColor ?? DEFAULT_GRUFFALO_BARK_HEX}
              onChange={(e) => onUpdateSilvan({ barkColor: e.target.value }, 'log bark tone')}
              className="w-6 h-5 rounded cursor-pointer border border-[#BAC4BB] dark:border-[#2C352F] bg-transparent"
            />
          </div>
        </div>
        <div className="grid grid-cols-3 gap-1.5">
          {TREE_BARK_STYLE_OPTIONS.map((b) => {
            const activeBark = (silCfg.barkStyle ?? 'gruffalo') === b.id;
            return (
              <button
                key={b.id}
                type="button"
                onClick={() =>
                  onUpdateSilvan(
                    { barkStyle: b.id as TreeBarkStyle },
                    `log bark style ${b.label}`,
                    true
                  )
                }
                className={`py-1.5 px-2 rounded-lg text-[11px] font-bold border transition-colors whitespace-nowrap truncate ${
                  activeBark
                    ? 'bg-[#9B5642]/18 border-[#9B5642] text-[#7E3F2D] dark:text-[#E29A83]'
                    : 'bg-[#ECEFE9] dark:bg-[#1E2420] border-[#BAC4BB] dark:border-[#2C352F] text-[#1A201B] dark:text-[#CBD4CC]'
                }`}
              >
                {b.label}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};
