import React, { useState } from 'react';
import {
  ArrowDownToLine,
  ChevronDown,
  Crosshair,
  Lock,
  Move,
  RotateCcw,
  RotateCw,
  Ruler,
  Scale3d,
  Unlock,
} from 'lucide-react';
import {
  feetInchesToMeters,
  formatFeetInches,
  METERS_PER_FOOT,
  METERS_PER_INCH,
  metersToFeetInches,
  useStoryItemBaseSize,
} from '../storyItemDimensions';
import { clampNum } from '../storyHelpers';
import { SliderNumericPair } from './StoryRightShared';

type TransformSubTab = 'scale' | 'move' | 'rotate';

export interface StoryImperialTransformPanelProps {
  itemId: string;
  itemKind: 'character' | 'object';
  position: [number, number, number];
  rotationDeg: [number, number, number];
  scale: [number, number, number];
  defaultOpen?: boolean;
  onChangePosition: (pos: [number, number, number]) => void;
  onChangeRotation: (rot: [number, number, number]) => void;
  onChangeScale: (scl: [number, number, number]) => void;
  onSnapToGround?: () => void;
  onPlaceAtCenter?: () => void;
  onResetTransform?: () => void;
}

const FeetInchesInputRow: React.FC<{
  label: string;
  meters: number;
  minFeet?: number;
  maxFeet?: number;
  allowNegative?: boolean;
  onChangeMeters: (nextMeters: number) => void;
}> = ({ label, meters, minFeet = 0, maxFeet = 40, allowNegative = false, onChangeMeters }) => {
  const { sign, feet, inches } = metersToFeetInches(meters);
  const signedFeet = sign < 0 ? -feet : feet;
  const displayInches = Math.round(inches * 10) / 10;

  const commit = (nextSignedFeet: number, nextInches: number) => {
    if (allowNegative) {
      const totalM = nextSignedFeet * METERS_PER_FOOT + (nextSignedFeet < 0 ? -Math.abs(nextInches) : nextInches) * METERS_PER_INCH;
      onChangeMeters(totalM);
    } else {
      const clampedF = Math.max(minFeet, Math.min(maxFeet, nextSignedFeet));
      const clampedI = Math.max(0, Math.min(11.9, nextInches));
      const totalM = Math.max(0.03, feetInchesToMeters(clampedF, clampedI, 1));
      onChangeMeters(totalM);
    }
  };

  return (
    <div className="flex items-center justify-between gap-2">
      <span className="text-[11px] font-bold text-slate-700 dark:text-[#CBD4CC] truncate">
        {label}
      </span>
      <div className="flex items-center gap-1 shrink-0">
        <div className="flex items-center rounded-lg bg-[#F3F5F2] dark:bg-[#0E110F] border border-[#BAC4BB] dark:border-[#2C352F] px-1.5 py-0.5">
          <input
            type="number"
            aria-label={`${label} feet`}
            value={signedFeet}
            min={allowNegative ? -maxFeet : minFeet}
            max={maxFeet}
            step={1}
            onChange={(e) => {
              const v = parseInt(e.target.value, 10);
              if (!Number.isNaN(v)) commit(v, displayInches);
            }}
            className="w-10 bg-transparent text-right text-[11px] font-mono font-bold tabular-nums text-slate-900 dark:text-[#ECEFEA] focus:outline-none"
          />
          <span className="text-[10px] font-extrabold text-slate-500 dark:text-[#9AA39C] ml-0.5">
            ft
          </span>
        </div>
        <div className="flex items-center rounded-lg bg-[#F3F5F2] dark:bg-[#0E110F] border border-[#BAC4BB] dark:border-[#2C352F] px-1.5 py-0.5">
          <input
            type="number"
            aria-label={`${label} inches`}
            value={displayInches}
            min={0}
            max={11.9}
            step={0.5}
            onChange={(e) => {
              const v = parseFloat(e.target.value);
              if (!Number.isNaN(v)) commit(signedFeet, v);
            }}
            className="w-10 bg-transparent text-right text-[11px] font-mono font-bold tabular-nums text-slate-900 dark:text-[#ECEFEA] focus:outline-none"
          />
          <span className="text-[10px] font-extrabold text-slate-500 dark:text-[#9AA39C] ml-0.5">
            in
          </span>
        </div>
      </div>
    </div>
  );
};

export const StoryImperialTransformPanel: React.FC<StoryImperialTransformPanelProps> = ({
  itemId,
  itemKind,
  position,
  rotationDeg,
  scale,
  defaultOpen = true,
  onChangePosition,
  onChangeRotation,
  onChangeScale,
  onSnapToGround,
  onPlaceAtCenter,
  onResetTransform,
}) => {
  const [open, setOpen] = useState(defaultOpen);
  const [subTab, setSubTab] = useState<TransformSubTab>('scale');
  const [uniformScale, setUniformScale] = useState(true);

  const baseSize = useStoryItemBaseSize(itemId, itemKind);
  const curWidthM = baseSize[0] * Math.abs(scale[0]);
  const curHeightM = baseSize[1] * Math.abs(scale[1]);
  const curDepthM = baseSize[2] * Math.abs(scale[2]);

  const setUniformFromHeightM = (targetHeightM: number) => {
    const ratio = clampNum(targetHeightM / Math.max(0.05, baseSize[1]), 0.05, 15);
    const s = Number(ratio.toFixed(3));
    onChangeScale([s, s, s]);
  };

  const setAxisFromMeters = (axis: 0 | 1 | 2, targetM: number) => {
    const ratio = clampNum(targetM / Math.max(0.05, baseSize[axis]), 0.05, 15);
    const s = Number(ratio.toFixed(3));
    if (uniformScale) {
      onChangeScale([s, s, s]);
    } else {
      const next: [number, number, number] = [scale[0], scale[1], scale[2]];
      next[axis] = s;
      onChangeScale(next);
    }
  };

  const quickHeightPresets =
    itemKind === 'character'
      ? [
          { label: `3' 6"`, m: feetInchesToMeters(3, 6) },
          { label: `5' 6"`, m: feetInchesToMeters(5, 6) },
          { label: `6' 0"`, m: feetInchesToMeters(6, 0) },
          { label: `8' 0"`, m: feetInchesToMeters(8, 0) },
        ]
      : [
          { label: `2' 0"`, m: feetInchesToMeters(2, 0) },
          { label: `4' 0"`, m: feetInchesToMeters(4, 0) },
          { label: `6' 0"`, m: feetInchesToMeters(6, 0) },
          { label: `10' 0"`, m: feetInchesToMeters(10, 0) },
        ];

  const curHeightFt = Number((curHeightM / METERS_PER_FOOT).toFixed(2));
  const maxSliderFt = Math.max(24, Math.ceil(curHeightFt * 1.5));

  return (
    <div
      data-testid="imperial-transform-panel"
      className="rounded-xl bg-[#E7ECE5]/80 dark:bg-[#161A17] border border-[#BAC4BB] dark:border-[#2C352F] overflow-hidden"
    >
      {/* Collapsible Header */}
      <button
        type="button"
        data-testid="imperial-transform-toggle"
        onClick={() => setOpen((v) => !v)}
        className="w-full px-3 py-2 flex items-center justify-between gap-2 hover:bg-black/[0.03] dark:hover:bg-white/[0.03] transition-colors text-left"
      >
        <div className="flex items-center gap-1.5 min-w-0">
          <Ruler size={12.5} className="text-[#856A28] dark:text-[#DEC37E] shrink-0" />
          <span className="text-[11px] font-display font-extrabold uppercase tracking-wider text-[#2D4F3E] dark:text-[#DEC37E] truncate">
            Position, Scale &amp; Size
          </span>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <span
            data-testid="imperial-header-summary"
            className="text-[10px] font-mono font-bold tabular-nums text-slate-600 dark:text-[#9CB0A3]"
          >
            H {formatFeetInches(curHeightM)} · W {formatFeetInches(curWidthM)}
          </span>
          <ChevronDown
            size={13}
            className={`text-slate-500 dark:text-[#9AA39C] transition-transform ${open ? 'rotate-180' : ''}`}
          />
        </div>
      </button>

      {open && (
        <div className="px-3 pb-3 pt-1 border-t border-[#BAC4BB]/60 dark:border-[#2C352F] space-y-2.5">
          {/* Live Imperial Measurements Strip */}
          <div
            data-testid="imperial-measurements-strip"
            className="grid grid-cols-3 gap-1.5 p-2 rounded-lg bg-[#DCE3DA]/75 dark:bg-[#0E110F] border border-[#BAC4BB]/80 dark:border-[#2C352F]"
          >
            <div className="text-center">
              <div className="text-[9px] font-extrabold uppercase tracking-wider text-slate-500 dark:text-[#8E9B92]">
                Width (X)
              </div>
              <div className="text-xs font-mono font-extrabold tabular-nums text-slate-900 dark:text-[#ECEFEA]">
                {formatFeetInches(curWidthM, { decimals: 1 })}
              </div>
            </div>
            <div className="text-center border-x border-[#BAC4BB]/70 dark:border-[#2C352F]">
              <div className="text-[9px] font-extrabold uppercase tracking-wider text-[#856A28] dark:text-[#DEC37E]">
                Height (Y)
              </div>
              <div className="text-xs font-mono font-extrabold tabular-nums text-[#856A28] dark:text-[#DEC37E]">
                {formatFeetInches(curHeightM, { decimals: 1 })}
              </div>
            </div>
            <div className="text-center">
              <div className="text-[9px] font-extrabold uppercase tracking-wider text-slate-500 dark:text-[#8E9B92]">
                Depth (Z)
              </div>
              <div className="text-xs font-mono font-extrabold tabular-nums text-slate-900 dark:text-[#ECEFEA]">
                {formatFeetInches(curDepthM, { decimals: 1 })}
              </div>
            </div>
          </div>

          {/* Sub-Tabs: Scale (ft/in) | Position (ft/in) | Rotate (°) */}
          <div className="grid grid-cols-3 gap-1">
            {(
              [
                { id: 'scale', label: 'Scale (ft/in)', icon: <Scale3d size={11} /> },
                { id: 'move', label: 'Position', icon: <Move size={11} /> },
                { id: 'rotate', label: 'Rotate', icon: <RotateCw size={11} /> },
              ] as const
            ).map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setSubTab(t.id)}
                className={`py-1.5 px-1.5 rounded-lg text-[10px] font-extrabold border inline-flex items-center justify-center gap-1 transition-colors ${
                  subTab === t.id
                    ? 'bg-[#5A8770] border-[#3E6450] text-white'
                    : 'bg-[#F3F5F2] dark:bg-[#111412] border-[#BAC4BB] dark:border-[#2C352F] text-slate-700 dark:text-[#CBD4CC] hover:border-[#DEC37E]'
                }`}
              >
                {t.icon}
                <span className="truncate">{t.label}</span>
              </button>
            ))}
          </div>

          {/* SCALE TAB (Imperial Feet & Inches) */}
          {subTab === 'scale' && (
            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10px] font-bold text-slate-600 dark:text-[#9AA39C]">
                  Proportional Lock ({((scale[0] + scale[1] + scale[2]) / 3).toFixed(2)}×)
                </span>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => setUniformScale((v) => !v)}
                    className={`px-2 py-0.5 rounded-md text-[10px] font-extrabold border inline-flex items-center gap-1 transition-colors ${
                      uniformScale
                        ? 'bg-[#5A8770]/20 border-[#5A8770] text-[#2D4F3E] dark:text-[#8BB59D]'
                        : 'bg-[#F3F5F2] dark:bg-[#111412] border-[#BAC4BB] dark:border-[#2C352F] text-slate-600 dark:text-[#9AA39C]'
                    }`}
                  >
                    {uniformScale ? <Lock size={9.5} /> : <Unlock size={9.5} />}
                    <span>{uniformScale ? 'Locked' : 'Free X/Y/Z'}</span>
                  </button>
                  <button
                    type="button"
                    title="Reset scale to 1.0×"
                    onClick={() => onChangeScale([1, 1, 1])}
                    className="p-1 rounded-md bg-[#F3F5F2] dark:bg-[#111412] border border-[#BAC4BB] dark:border-[#2C352F] text-slate-600 dark:text-[#9AA39C] hover:text-[#DEC37E]"
                  >
                    <RotateCcw size={10} />
                  </button>
                </div>
              </div>

              {uniformScale ? (
                <div className="space-y-2">
                  <FeetInchesInputRow
                    label="Height"
                    meters={curHeightM}
                    minFeet={0}
                    maxFeet={60}
                    onChangeMeters={setUniformFromHeightM}
                  />
                  <label className="block space-y-1">
                    <div className="flex items-center justify-between text-[10px] font-bold text-slate-600 dark:text-[#9AA39C]">
                      <span>Quick Height Slider</span>
                      <span className="font-mono tabular-nums text-[#856A28] dark:text-[#DEC37E]">
                        {formatFeetInches(curHeightM, { decimals: 1 })}
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0.25}
                      max={maxSliderFt}
                      step={0.0833}
                      value={clampNum(curHeightFt, 0.25, maxSliderFt)}
                      onChange={(e) => setUniformFromHeightM(parseFloat(e.target.value) * METERS_PER_FOOT)}
                      style={{ accentColor: '#DEC37E' }}
                      className="w-full h-1.5 rounded-lg cursor-pointer"
                    />
                  </label>
                  <div className="grid grid-cols-4 gap-1">
                    {quickHeightPresets.map((p) => (
                      <button
                        key={p.label}
                        type="button"
                        onClick={() => setUniformFromHeightM(p.m)}
                        className="py-1 px-1 rounded-md bg-[#F3F5F2] dark:bg-[#111412] border border-[#BAC4BB] dark:border-[#2C352F] hover:border-[#DEC37E] text-[10px] font-mono font-extrabold text-slate-800 dark:text-[#ECEFEA]"
                      >
                        {p.label}
                      </button>
                    ))}
                  </div>
                </div>
              ) : (
                <div className="space-y-2">
                  <FeetInchesInputRow
                    label="Width (X)"
                    meters={curWidthM}
                    minFeet={0}
                    maxFeet={60}
                    onChangeMeters={(m) => setAxisFromMeters(0, m)}
                  />
                  <FeetInchesInputRow
                    label="Height (Y)"
                    meters={curHeightM}
                    minFeet={0}
                    maxFeet={60}
                    onChangeMeters={(m) => setAxisFromMeters(1, m)}
                  />
                  <FeetInchesInputRow
                    label="Depth (Z)"
                    meters={curDepthM}
                    minFeet={0}
                    maxFeet={60}
                    onChangeMeters={(m) => setAxisFromMeters(2, m)}
                  />
                </div>
              )}
            </div>
          )}

          {/* POSITION TAB (Imperial Feet & Inches) */}
          {subTab === 'move' && (
            <div className="space-y-2">
              <FeetInchesInputRow
                label="Left / Right (X)"
                meters={position[0]}
                maxFeet={400}
                allowNegative
                onChangeMeters={(m) => onChangePosition([Number(m.toFixed(3)), position[1], position[2]])}
              />
              <FeetInchesInputRow
                label="Elevation (Y)"
                meters={position[1]}
                maxFeet={200}
                allowNegative
                onChangeMeters={(m) => onChangePosition([position[0], Number(m.toFixed(3)), position[2]])}
              />
              <FeetInchesInputRow
                label="Fwd / Back (Z)"
                meters={position[2]}
                maxFeet={400}
                allowNegative
                onChangeMeters={(m) => onChangePosition([position[0], position[1], Number(m.toFixed(3))])}
              />
              {(onSnapToGround || onPlaceAtCenter || onResetTransform) && (
                <div className="flex items-center gap-1.5 pt-1">
                  {onSnapToGround && (
                    <button
                      type="button"
                      onClick={onSnapToGround}
                      className="flex-1 py-1 px-2 rounded-lg bg-[#5A8770]/15 hover:bg-[#5A8770]/25 border border-[#5A8770]/45 text-[#2D4F3E] dark:text-[#8BB59D] text-[10px] font-extrabold inline-flex items-center justify-center gap-1"
                    >
                      <ArrowDownToLine size={10.5} />
                      <span>Drop to Surface</span>
                    </button>
                  )}
                  {onPlaceAtCenter && (
                    <button
                      type="button"
                      onClick={onPlaceAtCenter}
                      className="py-1 px-2 rounded-lg bg-[#F3F5F2] dark:bg-[#111412] border border-[#BAC4BB] dark:border-[#2C352F] hover:border-[#DEC37E] text-[10px] font-extrabold inline-flex items-center justify-center gap-1"
                    >
                      <Crosshair size={10.5} />
                      <span>Center</span>
                    </button>
                  )}
                </div>
              )}
            </div>
          )}

          {/* ROTATE TAB (Degrees) */}
          {subTab === 'rotate' && (
            <div className="space-y-2">
              {(['Tilt X (Pitch)', 'Turn Y (Yaw)', 'Roll Z'] as const).map((lbl, idx) => (
                <SliderNumericPair
                  key={lbl}
                  label={lbl}
                  value={clampNum(rotationDeg[idx], -180, 180)}
                  min={-180}
                  max={180}
                  step={1}
                  unit="°"
                  onChange={(val) => {
                    const next: [number, number, number] = [rotationDeg[0], rotationDeg[1], rotationDeg[2]];
                    next[idx] = Number(val.toFixed(1));
                    onChangeRotation(next);
                  }}
                />
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
