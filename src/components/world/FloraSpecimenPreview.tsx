import React, { useEffect, useRef, useState } from 'react';
import { Check, Paintbrush, Ruler } from 'lucide-react';
import {
  FloraSpecimenStudioEngine,
  type FloraSpecimenPreviewTarget,
} from '../../three/world/floraSpecimenStudioPreview';

interface FloraSpecimenPreviewProps {
  target: FloraSpecimenPreviewTarget;
  sizeScale?: number;
  isHoverPreview?: boolean;
  onPaintSolo?: () => void;
  isSoloActive?: boolean;
}

function formatSpecimenHeight(meters: number): string {
  if (!Number.isFinite(meters) || meters <= 0) return '';
  if (meters < 1.0) return `${Math.round(meters * 100)}cm`;
  return `${meters.toFixed(1)}m`;
}

/**
 * Interactive 3D studio mini-viewport for the Scenery -> Flora panel.
 * Renders the actual 3D tree, flower, plant, bush, mushroom, moss, vine, root, or custom asset
 * on a sculpted woodland plinth so Matt can inspect every species live before painting.
 */
export const FloraSpecimenPreview: React.FC<FloraSpecimenPreviewProps> = ({
  target,
  sizeScale = 1.0,
  isHoverPreview = false,
  onPaintSolo,
  isSoloActive = false,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<FloraSpecimenStudioEngine | null>(null);
  const [showScaleRef, setShowScaleRef] = useState(false);
  const [specimenHeightM, setSpecimenHeightM] = useState<number>(0);

  const latestRef = useRef({ target, showScaleRef, sizeScale });
  latestRef.current = { target, showScaleRef, sizeScale };

  useEffect(() => {
    const el = mountRef.current;
    if (!el) return;
    const engine = new FloraSpecimenStudioEngine(el);
    engineRef.current = engine;
    const h = engine.setTarget(
      latestRef.current.target,
      latestRef.current.showScaleRef,
      latestRef.current.sizeScale
    );
    setSpecimenHeightM(h);
    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  useEffect(() => {
    const engine = engineRef.current;
    if (!engine) return;
    const h = engine.setTarget(target, showScaleRef, sizeScale);
    setSpecimenHeightM(h);
  }, [target, showScaleRef, sizeScale]);

  const topRightBadge =
    showScaleRef && specimenHeightM > 0
      ? `${formatSpecimenHeight(specimenHeightM)} · Nigel 1.6m`
      : target.badge;

  return (
    <div
      className="relative w-full h-[196px] rounded-2xl overflow-hidden border-2 border-[#365B43] bg-[#0E1D15] select-none"
      title="Drag to spin 3D specimen · Double-click to reset view"
    >
      {/* Dedicated isolated WebGL canvas host */}
      <div ref={mountRef} className="w-full h-full cursor-grab active:cursor-grabbing" />

      {/* Minimal top-left specimen label (solid dark backing, zero backdrop-blur over WebGL) */}
      <div className="pointer-events-none absolute top-2 left-2 right-2 flex items-center justify-between gap-1.5">
        <div
          className={`max-w-[60%] px-2 py-0.5 rounded-lg text-[10.5px] font-display font-black tracking-tight truncate border ${
            isHoverPreview
              ? 'bg-[#193324]/92 border-[#F3C454]/80 text-[#F3C454]'
              : 'bg-[#0C1812]/88 border-[#365B43]/80 text-[#EFE9DB]'
          }`}
        >
          {isHoverPreview ? `Preview · ${target.label}` : target.label}
        </div>
        <span
          className={`px-1.5 py-0.5 rounded-md border text-[9px] font-bold shrink-0 tabular-nums ${
            showScaleRef
              ? 'bg-[#1B2A1E]/92 border-[#F3C454]/70 text-[#F3C454]'
              : 'bg-[#0C1812]/85 border-[#365B43]/70 text-[#9BC4A8]'
          }`}
        >
          {topRightBadge}
        </span>
      </div>

      {/* Bottom bar: Paint Solo + Scale Ref (left) and quiet 3D orbit cue (right) */}
      <div className="pointer-events-none absolute bottom-1.5 left-2 right-2 flex items-center justify-between gap-1.5">
        <div className="flex items-center gap-1">
          {onPaintSolo && (
            <button
              type="button"
              onPointerDown={(e) => e.stopPropagation()}
              onClick={(e) => {
                e.stopPropagation();
                onPaintSolo();
              }}
              title={
                isSoloActive
                  ? `Brush is locked to paint only ${target.label}`
                  : `Switch brush to paint only ${target.label}`
              }
              className={`pointer-events-auto inline-flex items-center gap-1 px-2 py-0.5 rounded-lg border text-[9.5px] font-extrabold transition-colors cursor-pointer ${
                isSoloActive
                  ? 'bg-[#2BB673] border-[#6EE7B7] text-[#091810]'
                  : 'bg-[#0C1812]/90 border-[#365B43] text-[#DCE8DF] hover:border-[#F3C454] hover:text-[#F3C454]'
              }`}
            >
              {isSoloActive ? <Check size={10} /> : <Paintbrush size={10} />}
              <span>{isSoloActive ? 'Solo' : 'Paint Solo'}</span>
            </button>
          )}
          <button
            type="button"
            onPointerDown={(e) => e.stopPropagation()}
            onClick={(e) => {
              e.stopPropagation();
              setShowScaleRef((v) => !v);
            }}
            title={
              showScaleRef
                ? 'Hide 1.6m Nigel scale reference'
                : 'Show 1.6m Nigel silhouette beside this specimen (updates live with Size slider)'
            }
            className={`pointer-events-auto inline-flex items-center gap-1 px-1.5 py-0.5 rounded-lg border text-[9.5px] font-extrabold transition-colors cursor-pointer ${
              showScaleRef
                ? 'bg-[#F3C454] border-[#FCE29F] text-[#171C18]'
                : 'bg-[#0C1812]/90 border-[#365B43] text-[#DCE8DF] hover:border-[#F3C454] hover:text-[#F3C454]'
            }`}
          >
            <Ruler size={10} />
            <span>Scale</span>
          </button>
        </div>
        <span className="text-[9px] font-semibold text-[#8FB49B]/80">3D</span>
      </div>
    </div>
  );
};
