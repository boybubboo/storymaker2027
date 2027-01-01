import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Move3d } from 'lucide-react';
import type {
  GrassExtraPropKind,
  GrassExtraPropSlot,
  GrassFieldConfig,
  GrassVarietyKind,
  GrassVarietySlot,
} from '../../types/maker';
import {
  GrassBladeStudioEngine,
  type GrassStudioPreviewMode,
} from '../../three/world/grassBladeStudioPreview';

interface GrassPatchPreviewProps {
  config: GrassFieldConfig;
  extraProps: GrassExtraPropSlot[];
  varieties?: GrassVarietySlot[];
  activeTab?: 'presets' | 'blades' | 'flora' | 'ground';
  previewLabel?: string | null;
  isHoverPreview?: boolean;
  focusedFloraKind?: GrassVarietyKind | GrassExtraPropKind | null;
  soloFloraInspect?: boolean;
  inspectLabel?: string | null;
}

const NOISE_LABELS: Record<NonNullable<GrassFieldConfig['bladeNoiseStyle']>, string> = {
  none: 'Smooth',
  veins: 'Veins',
  grunge: 'Grunge',
  grain: 'Grain',
};

export const GrassPatchPreview: React.FC<GrassPatchPreviewProps> = ({
  config,
  extraProps,
  varieties = [],
  activeTab = 'blades',
  previewLabel = null,
  isHoverPreview = false,
  focusedFloraKind = null,
  soloFloraInspect = false,
  inspectLabel = null,
}) => {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<GrassBladeStudioEngine | null>(null);

  const [manualMode, setManualMode] = useState<GrassStudioPreviewMode | null>(null);
  const [bladeTabChoice, setBladeTabChoice] = useState<'blade' | 'clump'>('blade');

  // Contextually switch view when changing tabs (Presets/Flora -> Preset diorama, Blades -> Blade/Clump, Ground -> Clump)
  useEffect(() => {
    setManualMode(null);
  }, [activeTab]);

  const isInspectingNormalBlade = Boolean(soloFloraInspect && focusedFloraKind === 'normal');
  const isInspectingFloraSpecimen = Boolean(
    soloFloraInspect && focusedFloraKind && focusedFloraKind !== 'normal'
  );

  const effectiveMode: GrassStudioPreviewMode = useMemo(() => {
    if (isInspectingNormalBlade) return 'clump';
    if (isInspectingFloraSpecimen) return 'preset';
    if (isHoverPreview) return 'preset';
    if (focusedFloraKind && activeTab === 'flora') return 'preset';
    if (manualMode) return manualMode;
    if (activeTab === 'presets' || activeTab === 'flora') return 'preset';
    if (activeTab === 'ground') return 'clump';
    return bladeTabChoice;
  }, [
    isInspectingNormalBlade,
    isInspectingFloraSpecimen,
    isHoverPreview,
    focusedFloraKind,
    activeTab,
    manualMode,
    bladeTabChoice,
  ]);

  // Mount WebGL 3D Studio Engine once
  useEffect(() => {
    const el = hostRef.current;
    if (!el) return;
    const engine = new GrassBladeStudioEngine(el, {
      mode: effectiveMode,
      config,
      varieties,
      extraProps,
      focusedFloraKind,
      soloFloraInspect: isInspectingFloraSpecimen,
    });
    engineRef.current = engine;
    return () => {
      engine.dispose();
      engineRef.current = null;
    };
    // Intentionally mount once and push live state updates via the effect below
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Push live slider, color, preset, and flora updates into the 3D WebGL engine immediately
  useEffect(() => {
    engineRef.current?.updateState({
      mode: effectiveMode,
      config,
      varieties,
      extraProps,
      focusedFloraKind,
      soloFloraInspect: isInspectingFloraSpecimen,
    });
  }, [effectiveMode, config, varieties, extraProps, focusedFloraKind, isInspectingFloraSpecimen]);

  const activeFloraCount = useMemo(() => {
    const varCount = varieties.filter((v) => v.kind !== 'normal' && v.enabled && v.density > 0.02).length;
    const exCount = extraProps.filter((e) => e.enabled && e.density > 0.02).length;
    return varCount + exCount;
  }, [varieties, extraProps]);

  const handleSelectMode = (next: GrassStudioPreviewMode) => {
    setManualMode(next);
    if (activeTab === 'blades' && (next === 'blade' || next === 'clump')) {
      setBladeTabChoice(next);
    }
  };

  const bladeHeightM = (config.bladeHeight ?? 0.44).toFixed(2);
  const bladeWidthCm = ((config.bladeWidth ?? 0.028) * 100).toFixed(1);
  const noiseLabel = NOISE_LABELS[config.bladeNoiseStyle ?? 'veins'];
  const sheenPct = Math.round((config.bladeSheen ?? 0.32) * 100);

  const isInspectHighlight = isHoverPreview || isInspectingFloraSpecimen || isInspectingNormalBlade;

  const topLeftTitle =
    isInspectingFloraSpecimen || isInspectingNormalBlade
      ? `Inspect · ${inspectLabel || 'Specimen'}`
      : isHoverPreview
        ? `Preview · ${previewLabel || 'Preset'}`
        : effectiveMode === 'blade'
          ? `Blade · ${bladeHeightM}m × ${bladeWidthCm}cm`
          : effectiveMode === 'clump'
            ? `Clump · ${Math.round((config.tuftClumpiness ?? 0.16) * 100)}% tuft · ${Math.round((config.carexMix ?? 0.18) * 100)}% arch`
            : previewLabel || 'Preset Diorama';

  const topRightMeta =
    isInspectingFloraSpecimen || isInspectingNormalBlade
      ? '3D Specimen'
      : effectiveMode === 'preset'
        ? activeFloraCount > 0
          ? `${activeFloraCount} flora`
          : 'Turf only'
        : `${noiseLabel} · ${sheenPct}% sheen`;

  return (
    <div
      className={`relative w-full h-[204px] rounded-xl overflow-hidden border select-none transition-colors ${
        isInspectHighlight ? 'border-[#64E386]' : 'border-[#365B43]'
      } bg-[#0C1812] shadow-inner`}
    >
      {/* Live 3D WebGL Botanical Canvas */}
      <div
        ref={hostRef}
        className="w-full h-full cursor-grab active:cursor-grabbing"
        title="Drag to orbit 3D specimen · Double-click to reset view"
      />

      {/* Top minimal contextual readout (no backdrop-blur over WebGL canvas) */}
      <div className="pointer-events-none absolute top-2 inset-x-2 flex items-center justify-between gap-2">
        <div
          className={`px-2 py-0.5 rounded-md border text-[10px] font-bold tracking-wide truncate max-w-[68%] ${
            isInspectHighlight
              ? 'bg-[#112A1C]/92 border-[#52D978]/80 text-[#A7F3B8]'
              : 'bg-[#09140E]/88 border-[#2A4935] text-[#D2F0DA]'
          }`}
        >
          {topLeftTitle}
        </div>
        <div className="px-1.5 py-0.5 rounded-md bg-[#09140E]/86 border border-[#24402E] text-[9.5px] font-semibold text-[#8CB89A] shrink-0">
          {topRightMeta}
        </div>
      </div>

      {/* Bottom mode switcher & quiet orbit hint */}
      <div className="absolute bottom-2 inset-x-2 flex items-center justify-between gap-2 pointer-events-none">
        <div className="pointer-events-auto inline-flex items-center p-0.5 rounded-lg bg-[#09140E]/92 border border-[#2A4A36] shadow-sm">
          {(
            [
              { id: 'blade', label: 'Blade' },
              { id: 'clump', label: 'Clump' },
              { id: 'preset', label: 'Preset' },
            ] as const
          ).map((item) => {
            const active = effectiveMode === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleSelectMode(item.id)}
                className={`px-2.5 py-1 rounded-md text-[10px] font-bold tracking-wide transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#2C6B42] text-white shadow-sm'
                    : 'text-[#8AB398] hover:text-white hover:bg-[#173022]'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </div>

        <div className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-[#09140E]/84 border border-[#223B2B] text-[9px] font-semibold text-[#7AA689]">
          <Move3d className="w-2.5 h-2.5" />
          <span>3D</span>
        </div>
      </div>
    </div>
  );
};
