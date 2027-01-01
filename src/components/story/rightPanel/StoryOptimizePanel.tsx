import React, { useEffect, useState } from 'react';
import { ChevronDown, ChevronRight, Cpu, Gauge, Zap } from 'lucide-react';
import {
  applyPerformanceProfile,
  probeWebGpuAdapterLabel,
  updatePerformanceOptimizerConfig,
  useGpuAdapterStatus,
  usePerformanceOptimizer,
  type PerformanceProfileId,
} from '../../../three/rendering/performanceOptimizer';

export const StoryOptimizePanel: React.FC = () => {
  const cfg = usePerformanceOptimizer();
  const gpu = useGpuAdapterStatus();
  const [open, setOpen] = useState(true);

  useEffect(() => {
    void probeWebGpuAdapterLabel();
  }, []);

  const profiles: Array<{ id: PerformanceProfileId; label: string; hint: string }> = [
    { id: 'animate', label: 'Animate', hint: '60fps+ fast posing & playback' },
    { id: 'balanced', label: 'Balanced', hint: 'Auto-tuned sharpness & grass' },
    { id: 'cinema', label: 'Cinema', hint: 'Max DPR & full grass radius' },
  ];

  const dprOptions = [0.75, 1.0, 1.25, 1.5, 2.0];
  const fpsTargets: Array<30 | 60 | 90 | 120> = [30, 60, 90, 120];
  const isManualGrass = cfg.grassScaleOverride !== null;

  return (
    <section className="rounded-xl bg-[#D1E2CE]/75 dark:bg-[#0F1C14] border-2 border-[#365B43] overflow-hidden">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="w-full px-2.5 py-2 flex items-center justify-between gap-2 text-left hover:bg-black/5 dark:hover:bg-white/5 transition-colors"
      >
        <div className="flex items-center gap-1.5 min-w-0">
          {open ? (
            <ChevronDown size={13} className="text-[#F3C454] shrink-0" />
          ) : (
            <ChevronRight size={13} className="text-[#F3C454] shrink-0" />
          )}
          <Zap size={13} className="text-[#F3C454] shrink-0" />
          <span className="text-[11px] font-display font-black uppercase tracking-wider text-slate-900 dark:text-[#F3C454] truncate">
            Optimize &amp; GPU
          </span>
        </div>
        <span
          className={`px-1.5 py-0.5 rounded-md text-[9px] font-black uppercase shrink-0 ${
            gpu.backend === 'webgpu' && !gpu.isFallback
              ? 'bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 border border-emerald-500/40'
              : 'bg-amber-500/20 text-amber-700 dark:text-amber-300 border border-amber-500/40'
          }`}
        >
          {gpu.backend === 'webgpu' ? 'WebGPU' : gpu.backend === 'webgl' ? 'WebGL' : 'GPU'}
        </span>
      </button>

      {open && (
        <div className="px-2.5 pb-2.5 pt-1.5 space-y-2.5 border-t border-[#365B43]/50">
          {/* Live GPU Adapter Readout */}
          <div className="px-2 py-1.5 rounded-lg bg-[#E6F0E4] dark:bg-[#09120D] border border-[#365B43]/70 flex items-center gap-1.5 text-[10px] font-bold">
            <Cpu size={12} className={gpu.isFallback ? 'text-amber-400 shrink-0' : 'text-emerald-400 shrink-0'} />
            <span className="truncate text-slate-800 dark:text-[#D9E7DC]" title={gpu.label}>
              {gpu.label}
            </span>
          </div>

          {/* 1-Click Modes: Animate | Balanced | Cinema */}
          <div className="grid grid-cols-3 gap-1">
            {profiles.map((p) => {
              const active = cfg.profile === p.id;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => applyPerformanceProfile(p.id)}
                  title={p.hint}
                  className={`py-1.5 px-1 rounded-lg text-[10px] font-display font-black uppercase tracking-tight border-2 transition ${
                    active
                      ? 'bg-[#F3C454] border-[#254230] text-[#171C18]'
                      : 'bg-[#E6F0E4] dark:bg-[#17281E] border-[#365B43] text-slate-800 dark:text-[#D9E7DC] hover:border-[#F3C454]'
                  }`}
                >
                  {p.label}
                </button>
              );
            })}
          </div>

          {/* Resolution Scale (DPR) */}
          <div className="space-y-1">
            <div className="flex items-center justify-between text-[10px] font-extrabold text-slate-700 dark:text-[#CBE0D2]">
              <span>Render Resolution (DPR)</span>
              <span className="tabular-nums text-[#D97706] dark:text-[#F3C454]">
                {cfg.pixelRatioScale.toFixed(2)}×
              </span>
            </div>
            <div className="grid grid-cols-5 gap-1">
              {dprOptions.map((val) => {
                const active = Math.abs(cfg.pixelRatioScale - val) < 0.01;
                return (
                  <button
                    key={val}
                    type="button"
                    onClick={() => updatePerformanceOptimizerConfig({ pixelRatioScale: val })}
                    className={`py-1 rounded-md text-[9.5px] font-bold border transition ${
                      active
                        ? 'bg-[#2BB673] border-[#208A56] text-[#0D1A12]'
                        : 'bg-[#E6F0E4] dark:bg-[#17281E] border-[#365B43]/80 text-slate-700 dark:text-[#C5D1C8]'
                    }`}
                  >
                    {val}×
                  </button>
                );
              })}
            </div>
          </div>

          {/* Dynamic Grass Target FPS & Scale Lock */}
          <div className="space-y-1.5 pt-1 border-t border-[#365B43]/40">
            <div className="flex items-center justify-between text-[10px] font-extrabold text-slate-700 dark:text-[#CBE0D2]">
              <span className="inline-flex items-center gap-1">
                <Gauge size={11} />
                Grass FPS Target
              </span>
              <div className="grid grid-cols-4 gap-0.5">
                {fpsTargets.map((fps) => (
                  <button
                    key={fps}
                    type="button"
                    onClick={() => updatePerformanceOptimizerConfig({ grassTargetFps: fps })}
                    className={`px-1.5 py-0.5 rounded text-[9px] font-black border ${
                      cfg.grassTargetFps === fps
                        ? 'bg-[#0EA5E9] border-[#0369A1] text-white'
                        : 'bg-[#E6F0E4] dark:bg-[#17281E] border-[#365B43]/70 text-slate-600 dark:text-[#B3C4B8]'
                    }`}
                  >
                    {fps}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-0.5">
              <div className="flex items-center justify-between text-[10px] font-bold text-slate-700 dark:text-[#CBE0D2]">
                <span>Grass View Scale</span>
                <div className="flex items-center gap-1.5">
                  <span className="tabular-nums text-[9.5px] text-[#D97706] dark:text-[#F3C454]">
                    {isManualGrass ? `${Math.round((cfg.grassScaleOverride ?? 1) * 100)}%` : 'Auto'}
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      updatePerformanceOptimizerConfig({
                        grassScaleOverride: isManualGrass ? null : 0.72,
                      })
                    }
                    className={`px-1.5 py-0.5 rounded text-[8.5px] font-black uppercase border ${
                      !isManualGrass
                        ? 'bg-[#2BB673]/25 border-[#2BB673] text-emerald-700 dark:text-emerald-300'
                        : 'bg-[#E6F0E4] dark:bg-[#17281E] border-[#365B43]/70 text-slate-500'
                    }`}
                  >
                    {isManualGrass ? 'Lock' : 'Auto'}
                  </button>
                </div>
              </div>
              <input
                type="range"
                min={0.35}
                max={1.0}
                step={0.05}
                value={cfg.grassScaleOverride ?? 1.0}
                onChange={(e) =>
                  updatePerformanceOptimizerConfig({
                    grassScaleOverride: Number(e.target.value),
                  })
                }
                className="w-full h-1.5 accent-[#2BB673] cursor-pointer"
              />
            </div>
          </div>

          {/* Smart Animation Toggles */}
          <div className="space-y-1 pt-1 border-t border-[#365B43]/40 text-[10px] font-bold text-slate-800 dark:text-[#D9E7DC]">
            <label className="flex items-center justify-between gap-2 cursor-pointer">
              <span>Cache Static Shadows</span>
              <input
                type="checkbox"
                checked={cfg.freezeStaticShadows}
                onChange={(e) =>
                  updatePerformanceOptimizerConfig({ freezeStaticShadows: e.target.checked })
                }
                className="accent-[#2BB673] w-3.5 h-3.5"
              />
            </label>
            <label className="flex items-center justify-between gap-2 cursor-pointer">
              <span>Pause Background Wind</span>
              <input
                type="checkbox"
                checked={cfg.pauseWindSway}
                onChange={(e) =>
                  updatePerformanceOptimizerConfig({ pauseWindSway: e.target.checked })
                }
                className="accent-[#2BB673] w-3.5 h-3.5"
              />
            </label>
            <label className="flex items-center justify-between gap-2 cursor-pointer">
              <span>Auto-Sharpen When Idle</span>
              <input
                type="checkbox"
                checked={cfg.autoSharpenWhenIdle}
                onChange={(e) =>
                  updatePerformanceOptimizerConfig({ autoSharpenWhenIdle: e.target.checked })
                }
                className="accent-[#2BB673] w-3.5 h-3.5"
              />
            </label>
          </div>
        </div>
      )}
    </section>
  );
};
