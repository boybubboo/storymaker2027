import React, { useMemo } from 'react';
import type { GrassExtraPropSlot, GrassFieldConfig } from '../../types/maker';

export interface GrassPatchPreviewProps {
  config: GrassFieldConfig;
  extraProps: GrassExtraPropSlot[];
}

/**
 * Compact live preview viewport at the top of the Grass right-hand panel.
 * Reflects ground/undercoat, blade height/width/color/clump/arch, blade noise
 * (veins/grunge/grain), matte-to-shiny sheen, and active Flora extras in real time.
 */
export const GrassPatchPreview: React.FC<GrassPatchPreviewProps> = ({
  config,
  extraProps,
}) => {
  const primary = config.primaryColor ?? '#4FA846';
  const secondary = config.secondaryColor ?? '#86D15C';
  const heightNorm = Math.max(0.18, Math.min(1.0, (config.bladeHeight ?? 0.38) / 1.15));
  const widthPx = Math.max(1.8, Math.min(8.5, ((config.bladeWidth ?? 0.028) / 0.04) * 3.8));
  const clump = Math.max(0, Math.min(1, config.tuftClumpiness ?? 0.22));
  const arch = Math.max(0, Math.min(1, config.carexMix ?? 0.24));
  const coverage = Math.max(0.2, Math.min(2.2, config.grassCoverage ?? 1.2));
  const underCov = Math.max(0, Math.min(1, config.underlayerCoverage ?? 1.0));
  const noiseStyle = config.bladeNoiseStyle ?? 'veins';
  const noiseStrength = Math.max(0, Math.min(1, config.bladeNoiseStrength ?? 0.35));
  const sheen = Math.max(0, Math.min(1, config.bladeSheen ?? 0.22));
  const activeExtras = extraProps.filter((x) => x.enabled && x.density > 0.04);

  const blades = useMemo(() => {
    const count = Math.round(14 + coverage * 18);
    const out: Array<{
      x: number;
      h: number;
      lean: number;
      col: string;
      depth: number;
    }> = [];
    for (let i = 0; i < count; i++) {
      // Deterministic pseudo-random spread
      const r1 = ((i * 73.13) % 100) / 100;
      const r2 = ((i * 37.91) % 100) / 100;
      const r3 = ((i * 19.47) % 100) / 100;
      const groupCenter = (Math.floor(i / 4) / Math.max(1, Math.ceil(count / 4) - 1)) * 240 + 20;
      const rawX = 14 + r1 * 252;
      const x = rawX * (1 - clump * 0.72) + groupCenter * (clump * 0.72);
      const h = (26 + r2 * 44) * heightNorm;
      const lean = (r3 - 0.5) * (10 + arch * 36);
      const col = i % 3 === 0 ? secondary : primary;
      out.push({ x, h, lean, col, depth: r2 });
    }
    return out.sort((a, b) => a.depth - b.depth);
  }, [coverage, clump, heightNorm, arch, primary, secondary]);

  const floraSprites = useMemo(() => {
    const list: Array<{ x: number; y: number; kind: string; color: string }> = [];
    const palette: Record<string, string> = {
      wildflowers: '#F472B6',
      daisies: '#FFFFFF',
      poppies: '#EF4444',
      buttercups: '#FDE047',
      clover: '#4ADE80',
      ferns: '#22C55E',
      mushrooms: '#E11D48',
      pebbles: '#94A3B8',
      dandelions: '#FEF08A',
      lavender: '#A78BFA',
    };
    activeExtras.slice(0, 6).forEach((slot, sIdx) => {
      const n = Math.max(1, Math.min(4, Math.round(slot.density * 3)));
      for (let j = 0; j < n; j++) {
        const px = 28 + (((sIdx * 47 + j * 63) % 224));
        const py = 74 - (((sIdx * 13 + j * 17) % 16)) * heightNorm;
        list.push({
          x: px,
          y: Math.max(24, py),
          kind: slot.kind,
          color: palette[slot.kind] ?? '#FDE047',
        });
      }
    });
    return list;
  }, [activeExtras, heightNorm]);

  return (
    <div className="relative rounded-2xl overflow-hidden border-2 border-[#365B43] bg-[#101C15] shadow-inner">
      <svg
        viewBox="0 0 280 96"
        className="w-full h-[96px] block"
        aria-label="Live grass patch preview"
      >
        <defs>
          <linearGradient id="grassSkyBg" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#1B3025" />
            <stop offset="100%" stopColor="#0F1C15" />
          </linearGradient>
          <linearGradient id="grassBladeSheen" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#FFFFFF" stopOpacity={0} />
            <stop offset="50%" stopColor="#FFFFFF" stopOpacity={sheen * 0.55} />
            <stop offset="100%" stopColor="#FFFFFF" stopOpacity={0} />
          </linearGradient>
          <pattern id="grassNoiseVeins" width="6" height="10" patternUnits="userSpaceOnUse">
            <path d="M3 0V10" stroke="#0B1F0E" strokeOpacity={noiseStrength * 0.45} strokeWidth="0.9" />
          </pattern>
          <pattern id="grassNoiseGrunge" width="12" height="12" patternUnits="userSpaceOnUse">
            <circle cx="3" cy="3" r="1.4" fill="#1E2914" fillOpacity={noiseStrength * 0.45} />
            <circle cx="9" cy="8" r="1.8" fill="#0B170A" fillOpacity={noiseStrength * 0.4} />
          </pattern>
          <pattern id="grassNoiseGrain" width="6" height="6" patternUnits="userSpaceOnUse">
            <circle cx="2" cy="2" r="0.8" fill="#FFFFFF" fillOpacity={noiseStrength * 0.25} />
            <circle cx="5" cy="4" r="0.8" fill="#000000" fillOpacity={noiseStrength * 0.3} />
          </pattern>
        </defs>

        <rect width="280" height="96" fill="url(#grassSkyBg)" />

        {/* Ground / Dirt base */}
        <path d="M0 78C70 74 210 74 280 78V96H0V78Z" fill="#5D4028" />
        {/* Undercoat moss/grass carpet matching underlayerCoverage */}
        <path
          d="M0 78C70 74 210 74 280 78V87C210 83 70 83 0 87V78Z"
          fill={primary}
          fillOpacity={underCov * 0.92}
        />

        {/* Grass blades */}
        {blades.map((b, i) => {
          const baseY = 82;
          const tipX = b.x + b.lean;
          const tipY = Math.max(8, baseY - b.h);
          const ctrlX = b.x + b.lean * 0.35;
          const ctrlY = baseY - b.h * 0.55;
          const d = `M ${(b.x - widthPx * 0.5).toFixed(1)} ${baseY} Q ${(ctrlX - widthPx * 0.2).toFixed(1)} ${ctrlY.toFixed(1)} ${tipX.toFixed(1)} ${tipY.toFixed(1)} Q ${(ctrlX + widthPx * 0.2).toFixed(1)} ${ctrlY.toFixed(1)} ${(b.x + widthPx * 0.5).toFixed(1)} ${baseY} Z`;
          return (
            <g key={i}>
              <path d={d} fill={b.col} />
              {noiseStyle !== 'none' && noiseStrength > 0.02 && (
                <path
                  d={d}
                  fill={
                    noiseStyle === 'veins'
                      ? 'url(#grassNoiseVeins)'
                      : noiseStyle === 'grunge'
                      ? 'url(#grassNoiseGrunge)'
                      : 'url(#grassNoiseGrain)'
                  }
                />
              )}
              {sheen > 0.04 && <path d={d} fill="url(#grassBladeSheen)" />}
            </g>
          );
        })}

        {/* Active Flora extras preview */}
        {floraSprites.map((sp, i) =>
          sp.kind === 'pebbles' ? (
            <ellipse key={i} cx={sp.x} cy={83} rx={4.5} ry={2.4} fill="#94A3B8" stroke="#475569" strokeWidth="0.7" />
          ) : sp.kind === 'mushrooms' ? (
            <g key={i}>
              <rect x={sp.x - 1.2} y={76} width="2.4" height="6" rx="1" fill="#F3E6D3" />
              <path d={`M ${sp.x - 4.5} 77 C ${sp.x - 4.5} 72 ${sp.x + 4.5} 72 ${sp.x + 4.5} 77 Z`} fill={sp.color} />
            </g>
          ) : (
            <g key={i}>
              <line x1={sp.x} y1={82} x2={sp.x} y2={sp.y} stroke="#22C55E" strokeWidth="1.4" />
              <circle cx={sp.x} cy={sp.y} r={3.6} fill={sp.color} />
              <circle cx={sp.x} cy={sp.y} r={1.3} fill="#FEF08A" />
            </g>
          )
        )}
      </svg>

      {/* Subtle corner badge showing active flora & finish */}
      <div className="pointer-events-none absolute top-1.5 right-1.5 flex items-center gap-1">
        {activeExtras.length > 0 && (
          <span className="px-1.5 py-0.5 rounded-md bg-black/55 text-[8.5px] font-black uppercase text-emerald-300 backdrop-blur-sm">
            +{activeExtras.length} Flora
          </span>
        )}
        <span className="px-1.5 py-0.5 rounded-md bg-black/55 text-[8.5px] font-black uppercase text-amber-200 backdrop-blur-sm">
          {sheen > 0.65 ? 'Shiny' : sheen > 0.3 ? 'Satin' : 'Matte'}
        </span>
      </div>
    </div>
  );
};
