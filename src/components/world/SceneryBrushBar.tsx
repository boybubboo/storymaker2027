import React from 'react';

export interface SceneryBrushBarProps {
  /** Short active mode label (e.g. "Raise", "Paint Grass", "Erase") */
  modeLabel?: string;
  /** Accent hex color for the sticky bar border & badge */
  accentColor?: string;
  /** Brush radius value */
  radius: number;
  minRadius?: number;
  maxRadius?: number;
  stepRadius?: number;
  /** Formatter for the radius pill */
  formatRadius?: (r: number) => string;
  onChangeRadius: (next: number) => void;
  /** Optional strength / opacity value (0.1 - 1.5) */
  strength?: number;
  minStrength?: number;
  maxStrength?: number;
  stepStrength?: number;
  onChangeStrength?: (next: number) => void;
  /** Optional extra action buttons on the right of the header row */
  rightSlot?: React.ReactNode;
}

/**
 * Shared sticky brush dock pinned at the top of Scenery domain inspectors
 * so Brush Size & Strength stay effortlessly reachable while scrolling.
 */
export const SceneryBrushBar: React.FC<SceneryBrushBarProps> = ({
  modeLabel,
  accentColor = '#2BB673',
  radius,
  minRadius = 2,
  maxRadius = 36,
  stepRadius = 0.5,
  formatRadius = (r) => `${r.toFixed(0)}m`,
  onChangeRadius,
  strength,
  minStrength = 0.15,
  maxStrength = 1.5,
  stepStrength = 0.05,
  onChangeStrength,
  rightSlot,
}) => (
  <div
    className="sticky top-0 z-20 px-2.5 py-2 rounded-xl bg-[#E9F1E7]/95 dark:bg-[#111D15]/95 backdrop-blur-md border-2 border-[#365B43] shadow-[0_4px_10px_rgba(0,0,0,0.18)] space-y-1.5"
    style={{ borderLeftWidth: 4, borderLeftColor: accentColor }}
  >
    {(modeLabel || rightSlot) && (
      <div className="flex items-center justify-between gap-2">
        {modeLabel ? (
          <span className="inline-flex items-center gap-1.5 text-[10px] font-display font-black uppercase tracking-[0.07em] text-slate-900 dark:text-[#F4F7F4] truncate">
            <span
              className="w-2 h-2 rounded-full shrink-0"
              style={{ backgroundColor: accentColor }}
              aria-hidden="true"
            />
            {modeLabel}
          </span>
        ) : (
          <span />
        )}
        {rightSlot && <div className="shrink-0 flex items-center gap-1">{rightSlot}</div>}
      </div>
    )}

    <div className={`grid gap-2 ${typeof strength === 'number' && onChangeStrength ? 'grid-cols-2' : 'grid-cols-1'}`}>
      <label className="block space-y-0.5 min-w-0">
        <div className="flex justify-between items-baseline text-[9.5px] font-extrabold text-slate-700 dark:text-[#CBE0D2]">
          <span>Size</span>
          <span className="tabular-nums text-slate-900 dark:text-[#F3C454]">{formatRadius(radius)}</span>
        </div>
        <input
          type="range"
          min={minRadius}
          max={maxRadius}
          step={stepRadius}
          value={radius}
          onChange={(e) => onChangeRadius(Number(e.target.value))}
          className="w-full h-1.5 accent-[#F3C454] cursor-pointer"
        />
      </label>

      {typeof strength === 'number' && onChangeStrength && (
        <label className="block space-y-0.5 min-w-0">
          <div className="flex justify-between items-baseline text-[9.5px] font-extrabold text-slate-700 dark:text-[#CBE0D2]">
            <span>Power</span>
            <span className="tabular-nums text-slate-900 dark:text-[#86EFAC]">
              {Math.round(strength * 100)}%
            </span>
          </div>
          <input
            type="range"
            min={minStrength}
            max={maxStrength}
            step={stepStrength}
            value={strength}
            onChange={(e) => onChangeStrength(Number(e.target.value))}
            className="w-full h-1.5 accent-[#2BB673] cursor-pointer"
          />
        </label>
      )}
    </div>
  </div>
);
