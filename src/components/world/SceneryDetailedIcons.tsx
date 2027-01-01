import React from 'react';
import type {
  MushroomVarietyId,
  RockPatternKind,
  RockShapeKind,
  TerrainBrushEdgeStyle,
  TerrainBrushFalloff,
  WaterBankStyle,
  WaterSurfaceStyle,
} from '../../types/maker';

/**
 * Shared bold header banner for Scenery domain panels (TERRAIN, WATER, FLORA, GRASS, PATHS).
 * High-contrast, easy to scan, with a color-detailed domain icon badge.
 */
export const SceneryDomainHeader: React.FC<{
  icon: React.ReactNode;
  title: string;
  subtitle?: string;
  accentColor?: string;
  rightSlot?: React.ReactNode;
}> = ({ icon, title, subtitle, accentColor = '#F3C454', rightSlot }) => (
  <div
    className="flex items-center justify-between gap-2.5 px-3 py-2.5 rounded-2xl bg-[#E2ECE0] dark:bg-[#132419] border-2 border-[#365B43] shadow-[inset_0_1px_0_rgba(255,255,255,0.22),0_2px_0_rgba(10,20,14,0.22)]"
    style={{ borderLeftWidth: 5, borderLeftColor: accentColor }}
  >
    <div className="flex items-center gap-2.5 min-w-0">
      <div className="shrink-0">{icon}</div>
      <div className="min-w-0">
        <h2 className="text-[16px] font-display font-black uppercase tracking-[0.08em] leading-none text-slate-900 dark:text-[#FAF6EC] truncate">
          {title}
        </h2>
        {subtitle && (
          <p className="text-[10.5px] font-bold text-[#355942] dark:text-[#9FC0AC] leading-tight mt-0.5 truncate">
            {subtitle}
          </p>
        )}
      </div>
    </div>
    {rightSlot && <div className="shrink-0">{rightSlot}</div>}
  </div>
);

/**
 * Bold, scannable section header inside Scenery domain cards.
 */
export const ScenerySectionHeader: React.FC<{
  title: string;
  badge?: string;
  accentColor?: string;
  rightSlot?: React.ReactNode;
}> = ({ title, badge, accentColor = '#2BB673', rightSlot }) => (
  <div className="flex items-center justify-between gap-2 pb-1.5 border-b border-[#365B43]/35 dark:border-[#365B43]/60">
    <div className="flex items-center gap-2 min-w-0">
      <span
        className="w-1.5 h-4 rounded-full shrink-0"
        style={{ backgroundColor: accentColor }}
        aria-hidden="true"
      />
      <h3 className="text-[12px] font-display font-black uppercase tracking-[0.07em] text-slate-900 dark:text-[#F6F2E7] truncate">
        {title}
      </h3>
      {badge && (
        <span className="px-1.5 py-0.5 rounded-md bg-black/8 dark:bg-white/10 text-[9.5px] font-extrabold text-slate-700 dark:text-[#CBE0D2] shrink-0">
          {badge}
        </span>
      )}
    </div>
    {rightSlot && <div className="shrink-0 flex items-center gap-1.5">{rightSlot}</div>}
  </div>
);

/**
 * Rich color-detailed category icons for the Scenery sidebar & domain headers.
 */
export type SceneryCategoryIconId =
  | 'mountains'
  | 'water'
  | 'grass'
  | 'dirtRoads'
  | 'flora'
  | 'buildings'
  | 'vista'
  | 'groundReact';

export const DrawnSceneryCategoryIcon: React.FC<{
  category: SceneryCategoryIconId;
  size?: number;
  className?: string;
}> = ({ category, size = 34, className = '' }) => {
  switch (category) {
    case 'mountains':
      return (
        <svg width={size} height={size} viewBox="0 0 40 40" fill="none" aria-hidden="true" className={className}>
          <rect x="2" y="2" width="36" height="36" rx="9" fill="#1C3128" stroke="#3E6B50" strokeWidth="1.8" />
          <path d="M5 31L14.5 13L23 25L28 17L35 31H5Z" fill="#7D6B5D" />
          <path d="M5 31L14.5 13L20 26L5 31Z" fill="#9E8774" />
          <path d="M14.5 13L11.2 19.2L14.5 18L17.4 19.8L14.5 13Z" fill="#F1F5F9" />
          <path d="M28 17L25.6 21.4L28 20.5L30.2 21.8L28 17Z" fill="#E2E8F0" />
          <path d="M4 31C11 28.5 28 28.5 36 31V33C36 35.2 34.2 37 32 37H8C5.8 37 4 35.2 4 33V31Z" fill="#3E9C5C" />
        </svg>
      );
    case 'water':
      return (
        <svg width={size} height={size} viewBox="0 0 40 40" fill="none" aria-hidden="true" className={className}>
          <rect x="2" y="2" width="36" height="36" rx="9" fill="#0F2D42" stroke="#38BDF8" strokeWidth="1.8" />
          <path d="M4 18C9 14.5 14 14.5 20 18C26 21.5 31 21.5 36 18V32C36 34.8 33.8 37 31 37H9C6.2 37 4 34.8 4 32V18Z" fill="#0EA5E9" />
          <path d="M4 24C10 21 15 21 20 24C25 27 31 27 36 24V32C36 34.8 33.8 37 31 37H9C6.2 37 4 34.8 4 32V24Z" fill="#0369A1" />
          <path d="M8 18.5C12 16.5 16 16.5 20 18.5C24 20.5 28 20.5 32 18.5" stroke="#BAE6FD" strokeWidth="2.2" strokeLinecap="round" />
          <path d="M10 25C13.5 23.4 16.5 23.4 20 25C23.5 26.6 26.5 26.6 30 25" stroke="#7DD3FC" strokeWidth="1.8" strokeLinecap="round" />
          <circle cx="29" cy="11" r="3" fill="#E0F2FE" fillOpacity="0.85" />
        </svg>
      );
    case 'grass':
      return (
        <svg width={size} height={size} viewBox="0 0 40 40" fill="none" aria-hidden="true" className={className}>
          <rect x="2" y="2" width="36" height="36" rx="9" fill="#173321" stroke="#4ADE80" strokeWidth="1.8" />
          <path d="M4 29C12 27 28 27 36 29V33C36 35.2 34.2 37 32 37H8C5.8 37 4 35.2 4 33V29Z" fill="#7A5230" />
          <path d="M10 30C9 22 7 16 6 12C10 15 12 22 13 30Z" fill="#22C55E" />
          <path d="M16 30C15.5 20 16 13 18.5 8C20 14 20 22 19.5 30Z" fill="#4ADE80" />
          <path d="M22 30C23 21 25 14 28 10C28 16 26.5 23 25.5 30Z" fill="#86EFAC" />
          <path d="M28 30C29.5 23 32 18 34.5 14C34 20 32.5 25 31 30Z" fill="#22C55E" />
          <circle cx="14" cy="16" r="1.8" fill="#FDE047" />
          <circle cx="27" cy="18" r="1.6" fill="#F472B6" />
        </svg>
      );
    case 'dirtRoads':
      return (
        <svg width={size} height={size} viewBox="0 0 40 40" fill="none" aria-hidden="true" className={className}>
          <rect x="2" y="2" width="36" height="36" rx="9" fill="#255734" stroke="#D99B52" strokeWidth="1.8" />
          <path d="M16 3C13 11 26 18 11 37H28C35 22 22 13 24 3H16Z" fill="#C28D55" stroke="#7A4E24" strokeWidth="1.8" />
          <path d="M19.5 7C19 13 25 19 19 33" stroke="#F3D6A4" strokeWidth="1.8" strokeDasharray="3 3" strokeLinecap="round" />
          <circle cx="10" cy="16" r="2.2" fill="#4ADE80" />
          <circle cx="31" cy="25" r="2.4" fill="#4ADE80" />
        </svg>
      );
    case 'flora':
      return (
        <svg width={size} height={size} viewBox="0 0 40 40" fill="none" aria-hidden="true" className={className}>
          <rect x="2" y="2" width="36" height="36" rx="9" fill="#163020" stroke="#34D399" strokeWidth="1.8" />
          <rect x="13" y="22" width="4.2" height="12" rx="1.5" fill="#7C4D2B" />
          <circle cx="15" cy="16" r="8" fill="#16A34A" />
          <circle cx="12" cy="14" r="5" fill="#4ADE80" />
          <rect x="25.5" y="25" width="3.2" height="9" rx="1.2" fill="#6B4226" />
          <path d="M27 11L21 25H33L27 11Z" fill="#15803D" />
          <path d="M27 11L23 20H31L27 11Z" fill="#22C55E" />
          <circle cx="9.5" cy="31" r="2.5" fill="#F472B6" />
          <circle cx="9.5" cy="31" r="1" fill="#FEF08A" />
        </svg>
      );
    case 'buildings':
      return (
        <svg width={size} height={size} viewBox="0 0 40 40" fill="none" aria-hidden="true" className={className}>
          <rect x="2" y="2" width="36" height="36" rx="9" fill="#261E18" stroke="#D99B52" strokeWidth="1.8" />
          <path d="M10 19H30V33H10V19Z" fill="#E7D7BE" stroke="#5C4430" strokeWidth="1.6" />
          <path d="M7 20L20 8L33 20H7Z" fill="#C2593F" stroke="#6B2B1B" strokeWidth="1.6" strokeLinejoin="round" />
          <rect x="17" y="24" width="6" height="9" rx="1.5" fill="#7C4D2B" />
          <rect x="12" y="22" width="3.5" height="3.5" rx="0.6" fill="#FDE047" />
          <rect x="24.5" y="22" width="3.5" height="3.5" rx="0.6" fill="#FDE047" />
        </svg>
      );
    case 'vista':
      return (
        <svg width={size} height={size} viewBox="0 0 40 40" fill="none" aria-hidden="true" className={className}>
          <rect x="2" y="2" width="36" height="36" rx="9" fill="#1D3A52" stroke="#7DD3FC" strokeWidth="1.8" />
          <circle cx="28" cy="12" r="4.5" fill="#FDE047" />
          <path d="M4 27L13 17L21 24L27 19L36 27V33C36 35.2 34.2 37 32 37H8C5.8 37 4 35.2 4 33V27Z" fill="#3B7A57" />
          <path d="M4 30C12 27 26 27 36 30V33C36 35.2 34.2 37 32 37H8C5.8 37 4 35.2 4 33V30Z" fill="#25573C" />
        </svg>
      );
    case 'groundReact':
      return (
        <svg width={size} height={size} viewBox="0 0 40 40" fill="none" aria-hidden="true" className={className}>
          <rect x="2" y="2" width="36" height="36" rx="9" fill="#162A38" stroke="#7DD3FC" strokeWidth="1.8" />
          <path d="M4 26C12 23 28 23 36 26V33C36 35.2 34.2 37 32 37H8C5.8 37 4 35.2 4 33V26Z" fill="#DCEEFB" />
          <ellipse cx="14" cy="29" rx="3.5" ry="1.8" fill="#7FB3D5" />
          <ellipse cx="25" cy="31" rx="3.8" ry="1.9" fill="#7FB3D5" />
          <path d="M20 8V18M15 13H25M16.5 9.5L23.5 16.5M23.5 9.5L16.5 16.5" stroke="#BAE6FD" strokeWidth="2" strokeLinecap="round" />
        </svg>
      );
  }
};

/**
 * Color-detailed Terrain Brush Tip Shape profiles (Smooth, Dome, Peak, Plateau)
 * so you immediately see the exact 3D hill shape you are committing to.
 */
export const DrawnColorBrushTipIcon: React.FC<{
  shape: TerrainBrushFalloff;
  size?: number;
  className?: string;
}> = ({ shape, size = 34, className = '' }) => {
  switch (shape) {
    case 'smooth':
      return (
        <svg width={size} height={Math.round(size * 0.72)} viewBox="0 0 40 28" fill="none" aria-hidden="true" className={className}>
          <rect x="1" y="1" width="38" height="26" rx="6" fill="#152A1E" stroke="#365B43" strokeWidth="1.4" />
          <path d="M3 24C10 24 12 7 20 7C28 7 30 24 37 24H3Z" fill="#8C6239" />
          <path d="M5 23C11 21 13 7 20 7C27 7 29 21 35 23" stroke="#4ADE80" strokeWidth="2.8" strokeLinecap="round" />
        </svg>
      );
    case 'dome':
      return (
        <svg width={size} height={Math.round(size * 0.72)} viewBox="0 0 40 28" fill="none" aria-hidden="true" className={className}>
          <rect x="1" y="1" width="38" height="26" rx="6" fill="#152A1E" stroke="#365B43" strokeWidth="1.4" />
          <path d="M4 24C4 11 11 5 20 5C29 5 36 11 36 24H4Z" fill="#9E6E3E" />
          <path d="M5 23C5.5 11.5 12 6 20 6C28 6 34.5 11.5 35 23" stroke="#86EFAC" strokeWidth="2.8" strokeLinecap="round" />
        </svg>
      );
    case 'peak':
      return (
        <svg width={size} height={Math.round(size * 0.72)} viewBox="0 0 40 28" fill="none" aria-hidden="true" className={className}>
          <rect x="1" y="1" width="38" height="26" rx="6" fill="#152A1E" stroke="#365B43" strokeWidth="1.4" />
          <path d="M4 24L20 4L36 24H4Z" fill="#7D8690" />
          <path d="M20 4L14.5 11L18.5 10L20 12.2L22 10L25.5 11L20 4Z" fill="#F1F5F9" />
          <path d="M4 24L20 4L36 24" stroke="#E2E8F0" strokeWidth="1.8" strokeLinejoin="round" />
        </svg>
      );
    case 'plateau':
      return (
        <svg width={size} height={Math.round(size * 0.72)} viewBox="0 0 40 28" fill="none" aria-hidden="true" className={className}>
          <rect x="1" y="1" width="38" height="26" rx="6" fill="#152A1E" stroke="#365B43" strokeWidth="1.4" />
          <path d="M4 24L11 7H29L36 24H4Z" fill="#C4824E" />
          <path d="M9 14H31M7 19H33" stroke="#8F5328" strokeWidth="1.5" strokeLinecap="round" />
          <path d="M11 7H29" stroke="#FDE047" strokeWidth="2.8" strokeLinecap="round" />
        </svg>
      );
  }
};

/**
 * Color-detailed Brush Outer Edge Style icons (Auto, Bladed, Craggy, Clumpy, Soft, Crisp).
 */
export const DrawnBrushEdgeIcon: React.FC<{
  styleId: TerrainBrushEdgeStyle;
  size?: number;
}> = ({ styleId, size = 24 }) => {
  switch (styleId) {
    case 'auto':
      return (
        <svg width={size} height={size} viewBox="0 0 28 28" fill="none" aria-hidden="true">
          <rect x="2" y="2" width="24" height="24" rx="6" fill="#1C3126" />
          <circle cx="14" cy="14" r="7.5" fill="#4ADE80" fillOpacity="0.85" stroke="#FDE047" strokeWidth="1.8" strokeDasharray="3 2" />
          <path d="M14 9L15.3 12.7L19 14L15.3 15.3L14 19L12.7 15.3L9 14L12.7 12.7L14 9Z" fill="#FFFBEB" />
        </svg>
      );
    case 'bladed':
      return (
        <svg width={size} height={size} viewBox="0 0 28 28" fill="none" aria-hidden="true">
          <rect x="2" y="2" width="24" height="24" rx="6" fill="#5E4126" />
          <path d="M3 20L6 11L9 17L12 8L15 16L18 9L21 16L24 11L25 20V24H3V20Z" fill="#4ADE80" />
        </svg>
      );
    case 'craggy':
      return (
        <svg width={size} height={size} viewBox="0 0 28 28" fill="none" aria-hidden="true">
          <rect x="2" y="2" width="24" height="24" rx="6" fill="#3B3F46" />
          <path d="M3 21L7 12L11 15L15 7L20 14L25 10V24H3V21Z" fill="#94A3B8" stroke="#E2E8F0" strokeWidth="1.3" strokeLinejoin="round" />
        </svg>
      );
    case 'clumpy':
      return (
        <svg width={size} height={size} viewBox="0 0 28 28" fill="none" aria-hidden="true">
          <rect x="2" y="2" width="24" height="24" rx="6" fill="#4D3520" />
          <circle cx="9" cy="17" r="4.5" fill="#7AB856" />
          <circle cx="16" cy="15" r="5" fill="#5E9E3F" />
          <circle cx="21" cy="19" r="3.5" fill="#8CD164" />
        </svg>
      );
    case 'feathered':
      return (
        <svg width={size} height={size} viewBox="0 0 28 28" fill="none" aria-hidden="true">
          <rect x="2" y="2" width="24" height="24" rx="6" fill="#2A241E" />
          <circle cx="14" cy="14" r="9" fill="#38BDF8" fillOpacity="0.22" />
          <circle cx="14" cy="14" r="6.2" fill="#38BDF8" fillOpacity="0.48" />
          <circle cx="14" cy="14" r="3.5" fill="#7DD3FC" />
        </svg>
      );
    case 'sharp':
      return (
        <svg width={size} height={size} viewBox="0 0 28 28" fill="none" aria-hidden="true">
          <rect x="2" y="2" width="24" height="24" rx="6" fill="#26292E" />
          <circle cx="14" cy="14" r="7.5" fill="#F3C454" stroke="#FFF7E6" strokeWidth="1.8" />
        </svg>
      );
  }
};

/**
 * Color-detailed 3D Rock Tier, Shape, and Pattern icons so users know what rock they're painting.
 */
export const DrawnRockTierIcon: React.FC<{
  tier: 'largeBoulder' | 'boulder' | 'rock' | 'pebble';
  size?: number;
}> = ({ tier, size = 34 }) => {
  switch (tier) {
    case 'largeBoulder':
      return (
        <svg width={size} height={size} viewBox="0 0 36 36" fill="none" aria-hidden="true">
          <rect x="1.5" y="1.5" width="33" height="33" rx="8" fill="#17281F" stroke="#365B43" strokeWidth="1.5" />
          <path d="M5 29L8 14L17 8L28 12L32 29H5Z" fill="#7C858E" stroke="#374151" strokeWidth="1.6" strokeLinejoin="round" />
          <path d="M8 14L17 8L21 18L12 22L8 14Z" fill="#A5B0BA" />
          <path d="M13 11C16 10 21 10.5 24 12" stroke="#4ADE80" strokeWidth="2.2" strokeLinecap="round" />
        </svg>
      );
    case 'boulder':
      return (
        <svg width={size} height={size} viewBox="0 0 36 36" fill="none" aria-hidden="true">
          <rect x="1.5" y="1.5" width="33" height="33" rx="8" fill="#17281F" stroke="#365B43" strokeWidth="1.5" />
          <path d="M8 28L11 16L19 12L27 17L29 28H8Z" fill="#8A929A" stroke="#374151" strokeWidth="1.6" strokeLinejoin="round" />
          <path d="M11 16L19 12L21 20L13 22L11 16Z" fill="#B4BCC4" />
        </svg>
      );
    case 'rock':
      return (
        <svg width={size} height={size} viewBox="0 0 36 36" fill="none" aria-hidden="true">
          <rect x="1.5" y="1.5" width="33" height="33" rx="8" fill="#17281F" stroke="#365B43" strokeWidth="1.5" />
          <path d="M7 27L10 19L16 17L20 22L19 27H7Z" fill="#949DA6" stroke="#374151" strokeWidth="1.4" strokeLinejoin="round" />
          <path d="M19 27L22 20L27 19L30 27H19Z" fill="#747D86" stroke="#374151" strokeWidth="1.4" strokeLinejoin="round" />
        </svg>
      );
    case 'pebble':
      return (
        <svg width={size} height={size} viewBox="0 0 36 36" fill="none" aria-hidden="true">
          <rect x="1.5" y="1.5" width="33" height="33" rx="8" fill="#17281F" stroke="#365B43" strokeWidth="1.5" />
          <ellipse cx="12" cy="24" rx="5" ry="3.2" fill="#B8B0A0" stroke="#475569" strokeWidth="1.3" />
          <ellipse cx="23" cy="23" rx="4.5" ry="3" fill="#94A3B8" stroke="#475569" strokeWidth="1.3" />
          <ellipse cx="17" cy="17" rx="3.8" ry="2.6" fill="#CBD5E1" stroke="#475569" strokeWidth="1.2" />
          <ellipse cx="26" cy="27" rx="3.5" ry="2.2" fill="#A8A29E" stroke="#475569" strokeWidth="1.2" />
        </svg>
      );
  }
};

export const DrawnRockShapeIcon: React.FC<{
  shape: RockShapeKind;
  size?: number;
}> = ({ shape, size = 28 }) => {
  switch (shape) {
    case 'mixed':
      return (
        <svg width={size} height={size} viewBox="0 0 32 32" fill="none" aria-hidden="true">
          <rect x="1.5" y="1.5" width="29" height="29" rx="7" fill="#182920" />
          <path d="M5 24L9 13L16 11L19 24H5Z" fill="#94A3B8" />
          <ellipse cx="22" cy="21" rx="5.5" ry="4" fill="#B8B0A0" />
        </svg>
      );
    case 'crag':
      return (
        <svg width={size} height={size} viewBox="0 0 32 32" fill="none" aria-hidden="true">
          <rect x="1.5" y="1.5" width="29" height="29" rx="7" fill="#182920" />
          <path d="M5 25L12 7L18 14L22 9L27 25H5Z" fill="#8C96A0" stroke="#E2E8F0" strokeWidth="1.2" strokeLinejoin="round" />
        </svg>
      );
    case 'cobble':
      return (
        <svg width={size} height={size} viewBox="0 0 32 32" fill="none" aria-hidden="true">
          <rect x="1.5" y="1.5" width="29" height="29" rx="7" fill="#182920" />
          <ellipse cx="16" cy="18" rx="10" ry="7" fill="#A8B2BC" />
          <path d="M10 15C13 13 19 13 22 15" stroke="#E2E8F0" strokeWidth="1.8" strokeLinecap="round" />
        </svg>
      );
    case 'slab':
      return (
        <svg width={size} height={size} viewBox="0 0 32 32" fill="none" aria-hidden="true">
          <rect x="1.5" y="1.5" width="29" height="29" rx="7" fill="#182920" />
          <path d="M4 21L9 14H24L28 21V24H4V21Z" fill="#9CA3AF" />
          <path d="M9 14H24L28 21H4L9 14Z" fill="#CBD5E1" />
        </svg>
      );
    case 'blocky':
      return (
        <svg width={size} height={size} viewBox="0 0 32 32" fill="none" aria-hidden="true">
          <rect x="1.5" y="1.5" width="29" height="29" rx="7" fill="#182920" />
          <path d="M6 12L16 8L26 12V22L16 26L6 22V12Z" fill="#7C858E" />
          <path d="M6 12L16 8L26 12L16 16L6 12Z" fill="#B8C2CC" />
          <path d="M16 16V26" stroke="#374151" strokeWidth="1.4" />
        </svg>
      );
  }
};

export const DrawnRockPatternIcon: React.FC<{
  pattern: RockPatternKind;
  size?: number;
}> = ({ pattern, size = 28 }) => {
  switch (pattern) {
    case 'solid':
      return (
        <svg width={size} height={size} viewBox="0 0 32 32" fill="none" aria-hidden="true">
          <rect x="2" y="2" width="28" height="28" rx="7" fill="#8A929A" stroke="#CBD5E1" strokeWidth="1.4" />
          <path d="M6 10C10 8 15 8 19 10" stroke="#CBD5E1" strokeOpacity="0.6" strokeWidth="2" strokeLinecap="round" />
        </svg>
      );
    case 'speckled':
      return (
        <svg width={size} height={size} viewBox="0 0 32 32" fill="none" aria-hidden="true">
          <rect x="2" y="2" width="28" height="28" rx="7" fill="#8A929A" stroke="#CBD5E1" strokeWidth="1.4" />
          <circle cx="9" cy="10" r="1.8" fill="#E2E8F0" />
          <circle cx="16" cy="9" r="1.5" fill="#334155" />
          <circle cx="22" cy="13" r="2" fill="#E2E8F0" />
          <circle cx="12" cy="18" r="2" fill="#334155" />
          <circle cx="21" cy="22" r="1.6" fill="#475569" />
          <circle cx="10" cy="24" r="1.5" fill="#F1F5F9" />
        </svg>
      );
    case 'stratified':
      return (
        <svg width={size} height={size} viewBox="0 0 32 32" fill="none" aria-hidden="true">
          <rect x="2" y="2" width="28" height="28" rx="7" fill="#9E7E5F" stroke="#E2E8F0" strokeWidth="1.4" />
          <path d="M3 10H29" stroke="#C8A882" strokeWidth="3.5" />
          <path d="M3 17H29" stroke="#6E533B" strokeWidth="3" />
          <path d="M3 24H29" stroke="#B5916B" strokeWidth="3.5" />
        </svg>
      );
    case 'marbled':
      return (
        <svg width={size} height={size} viewBox="0 0 32 32" fill="none" aria-hidden="true">
          <rect x="2" y="2" width="28" height="28" rx="7" fill="#64748B" stroke="#CBD5E1" strokeWidth="1.4" />
          <path d="M5 24C10 19 14 14 27 8" stroke="#F8FAFC" strokeWidth="2.2" strokeLinecap="round" />
          <path d="M10 27C15 21 20 19 26 16" stroke="#CBD5E1" strokeWidth="1.5" strokeLinecap="round" />
        </svg>
      );
    case 'mossyCracks':
      return (
        <svg width={size} height={size} viewBox="0 0 32 32" fill="none" aria-hidden="true">
          <rect x="2" y="2" width="28" height="28" rx="7" fill="#6B7280" stroke="#CBD5E1" strokeWidth="1.4" />
          <path d="M16 5L13 14L19 19L15 27" stroke="#1F2937" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
          <circle cx="14" cy="14" r="3.2" fill="#4ADE80" />
          <circle cx="18" cy="19" r="3" fill="#22C55E" />
          <circle cx="11" cy="17" r="2.2" fill="#86EFAC" />
        </svg>
      );
  }
};

/**
 * Color-detailed Water Tools, Bank Moods, Preset Categories, and Surface Styles.
 */
export const DrawnWaterToolIcon: React.FC<{
  tool: 'carveRiver' | 'paintWaterLake' | 'selectWater' | 'eraseWater';
  size?: number;
}> = ({ tool, size = 34 }) => {
  switch (tool) {
    case 'carveRiver':
      return (
        <svg width={size} height={size} viewBox="0 0 36 36" fill="none" aria-hidden="true">
          <rect x="1.5" y="1.5" width="33" height="33" rx="8" fill="#225A34" stroke="#38BDF8" strokeWidth="1.6" />
          <path d="M13 2.5C9 10 23 17 15 33.5H23C30 17 16 10 21 2.5H13Z" fill="#0EA5E9" stroke="#9C6F40" strokeWidth="2" />
          <path d="M16.5 7C15 12 22 17 18.5 29" stroke="#BAE6FD" strokeWidth="1.6" strokeLinecap="round" strokeDasharray="3 2.5" />
        </svg>
      );
    case 'paintWaterLake':
      return (
        <svg width={size} height={size} viewBox="0 0 36 36" fill="none" aria-hidden="true">
          <rect x="1.5" y="1.5" width="33" height="33" rx="8" fill="#225A34" stroke="#38BDF8" strokeWidth="1.6" />
          <ellipse cx="18" cy="19" rx="11.5" ry="8.5" fill="#0284C7" stroke="#D9B777" strokeWidth="2.2" />
          <ellipse cx="18" cy="18.5" rx="7.5" ry="5" fill="#38BDF8" fillOpacity="0.6" />
          <path d="M12 18C14.5 16.8 17.5 16.8 20 18M15 21.5C17.5 20.5 20.5 20.5 23 21.5" stroke="#E0F2FE" strokeWidth="1.6" strokeLinecap="round" />
        </svg>
      );
    case 'selectWater':
      return (
        <svg width={size} height={size} viewBox="0 0 36 36" fill="none" aria-hidden="true">
          <rect x="1.5" y="1.5" width="33" height="33" rx="8" fill="#2A1C11" stroke="#F97316" strokeWidth="1.8" />
          <ellipse cx="17" cy="21" rx="10" ry="6.5" fill="#F97316" fillOpacity="0.35" stroke="#FB923C" strokeWidth="2" strokeDasharray="3 2" />
          <path d="M22 7L27 12L17 22H12V17L22 7Z" fill="#FDE047" stroke="#FFFBEB" strokeWidth="1.5" strokeLinejoin="round" />
        </svg>
      );
    case 'eraseWater':
      return (
        <svg width={size} height={size} viewBox="0 0 36 36" fill="none" aria-hidden="true">
          <rect x="1.5" y="1.5" width="33" height="33" rx="8" fill="#2B161B" stroke="#FB7185" strokeWidth="1.6" />
          <path d="M10 25L18 11L27 16L19 28H10V25Z" fill="#FDA4AF" stroke="#881337" strokeWidth="1.6" strokeLinejoin="round" />
          <path d="M12 22L21 26" stroke="#FFFFFF" strokeWidth="2" strokeLinecap="round" />
          <path d="M8 29H28" stroke="#FB7185" strokeWidth="1.8" strokeLinecap="round" />
        </svg>
      );
  }
};

export const DrawnWaterBankStyleIcon: React.FC<{
  styleId: WaterBankStyle;
  size?: number;
}> = ({ styleId, size = 34 }) => {
  switch (styleId) {
    case 'wildDirt':
      return (
        <svg width={size} height={Math.round(size * 0.72)} viewBox="0 0 40 28" fill="none" aria-hidden="true">
          <rect x="1" y="1" width="38" height="26" rx="6" fill="#12212B" />
          <path d="M2 10H13L17 22H23L27 10H38V26H2V10Z" fill="#8C5D32" />
          <path d="M2 8H14V11H2V8ZM26 8H38V11H26V8Z" fill="#4ADE80" />
          <path d="M13.5 13H26.5L23 22H17L13.5 13Z" fill="#38BDF8" fillOpacity="0.82" />
          <circle cx="18.5" cy="22.5" r="1.6" fill="#C2B59B" />
          <circle cx="21.5" cy="22.5" r="1.6" fill="#94A3B8" />
        </svg>
      );
    case 'mossyForest':
      return (
        <svg width={size} height={Math.round(size * 0.72)} viewBox="0 0 40 28" fill="none" aria-hidden="true">
          <rect x="1" y="1" width="38" height="26" rx="6" fill="#12261C" />
          <path d="M2 10H13L17 22H23L27 10H38V26H2V10Z" fill="#3F6E38" />
          <path d="M2 8C7 7 11 7 15 11H2V8ZM25 11C29 7 33 7 38 8V11H25Z" fill="#6EE7B7" />
          <path d="M13.5 13H26.5L23 22H17L13.5 13Z" fill="#2DD4BF" fillOpacity="0.78" />
        </svg>
      );
    case 'stonyBrook':
      return (
        <svg width={size} height={Math.round(size * 0.72)} viewBox="0 0 40 28" fill="none" aria-hidden="true">
          <rect x="1" y="1" width="38" height="26" rx="6" fill="#182026" />
          <path d="M2 11H13L17 22H23L27 11H38V26H2V11Z" fill="#78716C" />
          <ellipse cx="9" cy="12" rx="4" ry="2.2" fill="#A8A29E" />
          <ellipse cx="31" cy="12" rx="4" ry="2.2" fill="#A8A29E" />
          <path d="M13.5 13H26.5L23 22H17L13.5 13Z" fill="#38BDF8" fillOpacity="0.85" />
          <circle cx="18" cy="22" r="2" fill="#CBD5E1" />
          <circle cx="22" cy="22" r="1.8" fill="#94A3B8" />
        </svg>
      );
  }
};

export const DrawnWaterSurfaceIcon: React.FC<{
  surface: WaterSurfaceStyle;
  size?: number;
}> = ({ surface, size = 24 }) => {
  switch (surface) {
    case 'glassy':
      return (
        <svg width={size} height={size} viewBox="0 0 28 28" fill="none" aria-hidden="true">
          <rect x="2" y="2" width="24" height="24" rx="6" fill="#0369A1" />
          <path d="M6 12H22M8 17H20" stroke="#E0F2FE" strokeWidth="1.8" strokeLinecap="round" />
          <circle cx="20" cy="8" r="2.2" fill="#FEF08A" />
        </svg>
      );
    case 'rippling':
      return (
        <svg width={size} height={size} viewBox="0 0 28 28" fill="none" aria-hidden="true">
          <rect x="2" y="2" width="24" height="24" rx="6" fill="#0284C7" />
          <path d="M5 11C8 9 11 9 14 11C17 13 20 13 23 11" stroke="#BAE6FD" strokeWidth="1.8" strokeLinecap="round" />
          <path d="M5 17C8 15 11 15 14 17C17 19 20 19 23 17" stroke="#7DD3FC" strokeWidth="1.8" strokeLinecap="round" />
        </svg>
      );
    case 'flowing':
      return (
        <svg width={size} height={size} viewBox="0 0 28 28" fill="none" aria-hidden="true">
          <rect x="2" y="2" width="24" height="24" rx="6" fill="#0EA5E9" />
          <path d="M5 11H19L16 8M5 17H22L19 20" stroke="#E0F2FE" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    case 'rapids':
      return (
        <svg width={size} height={size} viewBox="0 0 28 28" fill="none" aria-hidden="true">
          <rect x="2" y="2" width="24" height="24" rx="6" fill="#0284C7" />
          <path d="M4 16L9 10L14 15L19 9L24 16" stroke="#FFFFFF" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
          <circle cx="9" cy="19" r="1.6" fill="#E0F2FE" />
          <circle cx="16" cy="20" r="1.8" fill="#FFFFFF" />
          <circle cx="21" cy="18" r="1.4" fill="#E0F2FE" />
        </svg>
      );
    case 'murkySwamp':
    default:
      return (
        <svg width={size} height={size} viewBox="0 0 28 28" fill="none" aria-hidden="true">
          <rect x="2" y="2" width="24" height="24" rx="6" fill="#2F4A33" />
          <ellipse cx="14" cy="16" rx="8" ry="4.5" fill="#4D7C4F" />
          <circle cx="10" cy="14" r="1.6" fill="#A3E635" />
          <circle cx="18" cy="18" r="1.2" fill="#BEF264" />
        </svg>
      );
  }
};

/**
 * Color-detailed Flora Category Icons (Trees, Flowers, Plants, Mushrooms, Moss, Vines, Roots, Logs, Custom).
 */
export type FloraCategoryIconId =
  | 'trees'
  | 'flowers'
  | 'plants'
  | 'mushrooms'
  | 'moss'
  | 'vines'
  | 'roots'
  | 'logs'
  | 'custom';

export const DrawnFloraCategoryIcon: React.FC<{
  category: FloraCategoryIconId;
  size?: number;
}> = ({ category, size = 26 }) => {
  switch (category) {
    case 'trees':
      return (
        <svg width={size} height={size} viewBox="0 0 32 32" fill="none" aria-hidden="true">
          <rect x="1.5" y="1.5" width="29" height="29" rx="7" fill="#162E1F" />
          <rect x="14" y="19" width="4" height="9" rx="1" fill="#8C5A32" />
          <circle cx="16" cy="13" r="8" fill="#16A34A" />
          <circle cx="13" cy="11" r="4.5" fill="#4ADE80" />
        </svg>
      );
    case 'flowers':
      return (
        <svg width={size} height={size} viewBox="0 0 32 32" fill="none" aria-hidden="true">
          <rect x="1.5" y="1.5" width="29" height="29" rx="7" fill="#2A1626" />
          <path d="M16 17V27" stroke="#4ADE80" strokeWidth="2.2" strokeLinecap="round" />
          <circle cx="16" cy="9" r="3.5" fill="#F472B6" />
          <circle cx="21" cy="13" r="3.5" fill="#EC4899" />
          <circle cx="11" cy="13" r="3.5" fill="#EC4899" />
          <circle cx="13" cy="18" r="3.2" fill="#F472B6" />
          <circle cx="19" cy="18" r="3.2" fill="#F472B6" />
          <circle cx="16" cy="14" r="3" fill="#FDE047" />
        </svg>
      );
    case 'plants':
      return (
        <svg width={size} height={size} viewBox="0 0 32 32" fill="none" aria-hidden="true">
          <rect x="1.5" y="1.5" width="29" height="29" rx="7" fill="#152B1E" />
          <path d="M16 26C16 18 11 12 6 10C10 15 12 20 13 26Z" fill="#22C55E" />
          <path d="M16 26C16 18 21 12 26 10C22 15 20 20 19 26Z" fill="#4ADE80" />
          <path d="M16 26C15 17 15.5 11 16 6C17.5 11 18 17 17 26Z" fill="#86EFAC" />
        </svg>
      );
    case 'mushrooms':
      return (
        <svg width={size} height={size} viewBox="0 0 32 32" fill="none" aria-hidden="true">
          <rect x="1.5" y="1.5" width="29" height="29" rx="7" fill="#261B16" />
          <rect x="13.5" y="17" width="5" height="9.5" rx="2" fill="#F3E6D3" />
          <path d="M6 18C6 11 10.5 7 16 7C21.5 7 26 11 26 18H6Z" fill="#DC2626" />
          <circle cx="12" cy="13" r="1.8" fill="#FFFBEB" />
          <circle cx="19" cy="12" r="2" fill="#FFFBEB" />
          <circle cx="16" cy="16" r="1.4" fill="#FFFBEB" />
        </svg>
      );
    case 'moss':
      return (
        <svg width={size} height={size} viewBox="0 0 32 32" fill="none" aria-hidden="true">
          <rect x="1.5" y="1.5" width="29" height="29" rx="7" fill="#1C2E19" />
          <circle cx="11" cy="18" r="5.5" fill="#4D8B3A" />
          <circle cx="19" cy="15" r="6" fill="#65A30D" />
          <circle cx="21" cy="21" r="4.5" fill="#84CC16" />
          <circle cx="13" cy="21" r="3.5" fill="#A3E635" />
        </svg>
      );
    case 'vines':
      return (
        <svg width={size} height={size} viewBox="0 0 32 32" fill="none" aria-hidden="true">
          <rect x="1.5" y="1.5" width="29" height="29" rx="7" fill="#152B1E" />
          <path d="M8 6C16 10 12 18 22 26" stroke="#22C55E" strokeWidth="2.4" strokeLinecap="round" />
          <ellipse cx="14" cy="10" rx="3.2" ry="2" transform="rotate(-25 14 10)" fill="#4ADE80" />
          <ellipse cx="11" cy="17" rx="3.2" ry="2" transform="rotate(20 11 17)" fill="#86EFAC" />
          <ellipse cx="20" cy="20" rx="3.2" ry="2" transform="rotate(-20 20 20)" fill="#4ADE80" />
        </svg>
      );
    case 'roots':
      return (
        <svg width={size} height={size} viewBox="0 0 32 32" fill="none" aria-hidden="true">
          <rect x="1.5" y="1.5" width="29" height="29" rx="7" fill="#261B12" />
          <path d="M16 6V14M16 14C13 18 9 20 6 25M16 14C16 19 15 22 14 26M16 14C19 18 23 20 26 25" stroke="#C28B56" strokeWidth="2.6" strokeLinecap="round" />
        </svg>
      );
    case 'logs':
      return (
        <svg width={size} height={size} viewBox="0 0 32 32" fill="none" aria-hidden="true">
          <rect x="1.5" y="1.5" width="29" height="29" rx="7" fill="#241A12" />
          <rect x="6" y="13" width="17" height="10" rx="4" fill="#8C5A32" />
          <ellipse cx="23" cy="18" rx="3.5" ry="5" fill="#E5C49F" stroke="#6B4226" strokeWidth="1.5" />
          <ellipse cx="23" cy="18" rx="1.6" ry="2.4" stroke="#9C6B3E" strokeWidth="1.2" />
          <path d="M10 13C12 11 15 11 17 13" stroke="#4ADE80" strokeWidth="2" strokeLinecap="round" />
        </svg>
      );
    case 'custom':
      return (
        <svg width={size} height={size} viewBox="0 0 32 32" fill="none" aria-hidden="true">
          <rect x="1.5" y="1.5" width="29" height="29" rx="7" fill="#1E2030" />
          <path d="M16 6L25 11V21L16 26L7 21V11L16 6Z" fill="#6366F1" stroke="#C7D2FE" strokeWidth="1.5" strokeLinejoin="round" />
          <path d="M16 6L25 11L16 16L7 11L16 6Z" fill="#818CF8" />
          <path d="M16 16V26" stroke="#C7D2FE" strokeWidth="1.4" />
        </svg>
      );
  }
};

/**
 * Illustrated mini-mushroom icons for each mushroom variety.
 */
export const DrawnMushroomVarietyIcon: React.FC<{
  variety: MushroomVarietyId;
  capHex: string;
  accentHex: string;
  stemHex: string;
  size?: number;
}> = ({ variety, capHex, accentHex, stemHex, size = 24 }) => (
  <svg width={size} height={size} viewBox="0 0 28 28" fill="none" aria-hidden="true" className="shrink-0">
    <rect x="1" y="1" width="26" height="26" rx="6" fill="#17241B" />
    <rect x="11.5" y="14.5" width="5" height="9" rx="2" fill={stemHex} />
    {variety === 'morel' ? (
      <>
        <ellipse cx="14" cy="11.5" rx="5.5" ry="7" fill={capHex} />
        <circle cx="12" cy="9" r="1.2" fill={accentHex} />
        <circle cx="16" cy="10" r="1.2" fill={accentHex} />
        <circle cx="13.5" cy="13.5" r="1.3" fill={accentHex} />
      </>
    ) : variety === 'chanterelle' ? (
      <path d="M6 10C9 15 11 16 14 16C17 16 19 15 22 10C18 11.5 10 11.5 6 10Z" fill={capHex} stroke={accentHex} strokeWidth="1.2" strokeLinejoin="round" />
    ) : (
      <>
        <path d="M5.5 15.5C5.5 9.5 9.5 6 14 6C18.5 6 22.5 9.5 22.5 15.5H5.5Z" fill={capHex} />
        <circle cx="11" cy="11.5" r="1.4" fill={accentHex} />
        <circle cx="16.5" cy="10.5" r="1.6" fill={accentHex} />
        <circle cx="14.5" cy="14" r="1.1" fill={accentHex} />
      </>
    )}
  </svg>
);

/**
 * Illustrated mini-landscape thumbnail card for Grass presets.
 */
export const DrawnGrassPresetThumb: React.FC<{
  swatch: string;
  accentSwatch: string;
  className?: string;
}> = ({ swatch, accentSwatch, className = '' }) => (
  <svg viewBox="0 0 80 34" fill="none" aria-hidden="true" className={`w-full h-8 rounded-lg ${className}`}>
    <rect width="80" height="34" rx="6" fill="#132219" />
    <path d="M0 24C18 19 38 26 58 20C66 18 74 20 80 22V34H0V24Z" fill={swatch} />
    <path d="M0 28C22 25 46 31 80 26V34H0V28Z" fill={accentSwatch} fillOpacity="0.65" />
    <path d="M10 24L8 12M14 23L15 10M24 23L22 13M28 24L30 11M42 25L40 12M47 24L49 10M60 22L58 11M66 22L69 12" stroke={accentSwatch} strokeWidth="2.1" strokeLinecap="round" />
    <circle cx="18" cy="16" r="1.6" fill="#FEF08A" />
    <circle cx="52" cy="17" r="1.5" fill="#FDE047" />
    <circle cx="34" cy="18" r="1.4" fill="#FFFFFF" fillOpacity="0.85" />
  </svg>
);

/**
 * Illustrated mini-scene thumbnail card for Cave surface presets.
 */
export const DrawnCavePresetThumb: React.FC<{
  presetId: string;
  className?: string;
}> = ({ presetId, className = '' }) => {
  const isCrystal = presetId.toLowerCase().includes('crystal') || presetId.toLowerCase().includes('glow');
  const isFlooded = presetId.toLowerCase().includes('flood') || presetId.toLowerCase().includes('puddle') || presetId.toLowerCase().includes('spring');
  const isLush = presetId.toLowerCase().includes('lush') || presetId.toLowerCase().includes('moss') || presetId.toLowerCase().includes('overgrown');
  const isStalactite = presetId.toLowerCase().includes('stalactite') || presetId.toLowerCase().includes('vault');
  const wallFill = isLush ? '#3A4F38' : isCrystal ? '#2B2F4A' : '#4B453F';
  const glowColor = isCrystal ? '#38BDF8' : isFlooded ? '#0EA5E9' : isLush ? '#4ADE80' : '#F3C454';

  return (
    <svg viewBox="0 0 80 34" fill="none" aria-hidden="true" className={`w-full h-8 rounded-lg ${className}`}>
      <rect width="80" height="34" rx="6" fill="#121418" />
      {/* Cave outer rock arch */}
      <path d="M0 34V0H80V34H58C58 18 50 9 40 9C30 9 22 18 22 34H0Z" fill={wallFill} />
      {/* Ambient interior glow */}
      <ellipse cx="40" cy="24" rx="14" ry="9" fill={glowColor} fillOpacity="0.24" />
      {isStalactite && (
        <path d="M31 10L33 17L35 10M39 9L41 18L43 9M46 11L48 16L50 11" stroke="#CBD5E1" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
      )}
      {isCrystal && (
        <>
          <path d="M27 32L29 22L32 32Z" fill="#7DD3FC" />
          <path d="M48 32L51 20L54 32Z" fill="#C084FC" />
          <circle cx="40" cy="18" r="2.2" fill="#E0F2FE" />
        </>
      )}
      {isLush && (
        <>
          <path d="M24 16C28 19 32 14 36 17M44 17C48 14 52 19 56 16" stroke="#4ADE80" strokeWidth="2.4" strokeLinecap="round" />
          <circle cx="29" cy="28" r="3" fill="#22C55E" />
          <circle cx="51" cy="28" r="3" fill="#4ADE80" />
        </>
      )}
      {isFlooded && (
        <path d="M22 28C30 26 50 26 58 28V34H22V28Z" fill="#0EA5E9" fillOpacity="0.85" />
      )}
      {!isFlooded && (
        <path d="M22 30H58V34H22V30Z" fill="#2E2A26" />
      )}
    </svg>
  );
};

/**
 * 14 vibrant color-detailed picture icons for the top-level Water Systems grid:
 * River, Stream, Creek, Pond, Lake, Rapids, Beach, Waterfall, Lagoon, Mangroves,
 * Open Sea, Icicles, Frozen, Cove.
 */
export type WaterSystemIconId =
  | 'river'
  | 'stream'
  | 'creek'
  | 'pond'
  | 'lake'
  | 'rapids'
  | 'beach'
  | 'waterfall'
  | 'lagoon'
  | 'mangroves'
  | 'openSea'
  | 'icicles'
  | 'frozen'
  | 'cove';

export const DrawnWaterSystemIcon: React.FC<{
  system: WaterSystemIconId;
  className?: string;
}> = ({ system, className = '' }) => {
  const wrap = (children: React.ReactNode, bg = '#0F2A3F') => (
    <svg viewBox="0 0 88 40" fill="none" aria-hidden="true" className={`w-full h-5 rounded-md shrink-0 ${className}`}>
      <rect width="88" height="40" rx="7" fill={bg} />
      {children}
    </svg>
  );

  switch (system) {
    case 'river':
      return wrap(
        <>
          <path d="M0 0H88V40H0V0Z" fill="#225735" />
          <path d="M24 0C16 14 48 22 34 40H64C76 22 46 14 56 0H24Z" fill="#0284C7" stroke="#A67C52" strokeWidth="2.5" />
          <path d="M38 4C34 14 56 22 47 36" stroke="#BAE6FD" strokeWidth="2.2" strokeLinecap="round" strokeDasharray="5 4" />
        </>
      );
    case 'stream':
      return wrap(
        <>
          <path d="M0 0H88V40H0V0Z" fill="#2B6E3E" />
          <path d="M32 0C22 14 58 24 44 40H58C72 24 38 14 48 0H32Z" fill="#0EA5E9" stroke="#C4A484" strokeWidth="1.8" />
          <path d="M40 5C36 14 58 24 51 35" stroke="#E0F2FE" strokeWidth="1.8" strokeLinecap="round" />
          <circle cx="18" cy="14" r="5" fill="#4ADE80" fillOpacity="0.55" />
          <circle cx="72" cy="24" r="6" fill="#22C55E" fillOpacity="0.55" />
        </>
      );
    case 'creek':
      return wrap(
        <>
          <path d="M0 0H88V40H0V0Z" fill="#356D43" />
          <path d="M36 0C42 15 24 24 42 40H53C38 24 56 15 47 0H36Z" fill="#2DD4BF" />
          <circle cx="28" cy="22" r="3.5" fill="#94A3B8" />
          <circle cx="58" cy="14" r="3" fill="#CBD5E1" />
          <circle cx="52" cy="30" r="2.8" fill="#94A3B8" />
          <path d="M42 6C45 14 35 23 46 34" stroke="#CCFBF1" strokeWidth="1.6" strokeLinecap="round" />
        </>
      );
    case 'pond':
      return wrap(
        <>
          <path d="M0 0H88V40H0V0Z" fill="#275E38" />
          <ellipse cx="44" cy="21" rx="30" ry="13.5" fill="#0D9488" stroke="#6EE7B7" strokeWidth="2" />
          <ellipse cx="44" cy="21" rx="22" ry="9" fill="#14B8A6" fillOpacity="0.5" />
          <circle cx="34" cy="19" r="4" fill="#4ADE80" />
          <path d="M34 19L37 17" stroke="#0D9488" strokeWidth="1.5" />
          <circle cx="54" cy="24" r="3.5" fill="#22C55E" />
          <circle cx="54" cy="23.5" r="1.4" fill="#F472B6" />
        </>
      );
    case 'lake':
      return wrap(
        <>
          <rect width="88" height="17" fill="#7DD3FC" />
          <path d="M0 17L18 7L34 15L54 5L72 14L88 9V18H0V17Z" fill="#475569" />
          <rect y="17" width="88" height="23" fill="#0369A1" />
          <path d="M12 23H42M48 29H76M20 33H56" stroke="#BAE6FD" strokeWidth="1.8" strokeLinecap="round" />
        </>
      );
    case 'rapids':
      return wrap(
        <>
          <path d="M0 0H88V40H0V0Z" fill="#0369A1" />
          <path d="M0 24L16 14L30 22L48 11L66 22L88 12V40H0V24Z" fill="#0EA5E9" />
          <path d="M8 22L18 14L28 21M36 20L48 10L60 19M64 21L76 13L86 19" stroke="#FFFFFF" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
          <circle cx="24" cy="29" r="3.5" fill="#64748B" />
          <circle cx="58" cy="28" r="4" fill="#475569" />
          <circle cx="34" cy="27" r="1.8" fill="#E0F2FE" />
          <circle cx="67" cy="27" r="2" fill="#FFFFFF" />
        </>
      );
    case 'beach':
      return wrap(
        <>
          <rect width="88" height="18" fill="#7DD3FC" />
          <rect y="15" width="88" height="14" fill="#0EA5E9" />
          <path d="M0 26C22 22 44 30 66 25C76 23 82 24 88 26V40H0V26Z" fill="#FDE68A" />
          <path d="M0 25C22 21 44 29 66 24C76 22 82 23 88 25" stroke="#FFFFFF" strokeWidth="2.4" strokeLinecap="round" />
          <circle cx="72" cy="8" r="4.5" fill="#FEF08A" />
        </>
      );
    case 'waterfall':
      return wrap(
        <>
          <rect width="88" height="40" fill="#1E3A5F" />
          <rect width="26" height="32" fill="#57534E" />
          <rect x="62" width="26" height="32" fill="#57534E" />
          <rect x="26" y="0" width="36" height="31" fill="#38BDF8" />
          <path d="M32 0V28M42 0V28M52 0V28" stroke="#E0F2FE" strokeWidth="2.6" strokeLinecap="round" />
          <ellipse cx="44" cy="31" rx="22" ry="5" fill="#E0F2FE" />
          <rect y="31" width="88" height="9" fill="#0284C7" />
        </>
      );
    case 'lagoon':
      return wrap(
        <>
          <rect width="88" height="16" fill="#67E8F9" />
          <path d="M0 16C18 10 28 16 44 12C60 8 72 15 88 12V40H0V16Z" fill="#06B6D4" />
          <ellipse cx="44" cy="26" rx="28" ry="8" fill="#22D3EE" fillOpacity="0.6" />
          <path d="M22 25C30 22 38 22 46 25M48 30C56 27 64 27 72 30" stroke="#ECFEFF" strokeWidth="1.8" strokeLinecap="round" />
          <circle cx="14" cy="14" r="7" fill="#16A34A" />
          <circle cx="76" cy="12" r="6" fill="#22C55E" />
        </>
      );
    case 'mangroves':
      return wrap(
        <>
          <rect width="88" height="24" fill="#1E4032" />
          <rect y="22" width="88" height="18" fill="#3F6E57" />
          <path d="M18 16C15 24 12 28 10 34M18 16C20 24 22 28 24 34M18 16C25 22 28 27 30 33" stroke="#784E2C" strokeWidth="2.4" strokeLinecap="round" />
          <path d="M64 14C60 22 57 28 55 34M64 14C67 22 70 28 73 34" stroke="#784E2C" strokeWidth="2.4" strokeLinecap="round" />
          <circle cx="19" cy="11" r="10" fill="#15803D" />
          <circle cx="64" cy="10" r="11" fill="#16A34A" />
          <path d="M6 31H82" stroke="#99F6E4" strokeOpacity="0.5" strokeWidth="1.6" strokeLinecap="round" />
        </>
      );
    case 'openSea':
      return wrap(
        <>
          <rect width="88" height="16" fill="#38BDF8" />
          <rect y="16" width="88" height="24" fill="#075985" />
          <path d="M0 22C14 18 28 26 44 22C60 18 74 26 88 22V40H0V22Z" fill="#0369A1" />
          <path d="M0 30C16 26 32 34 48 30C64 26 76 33 88 30" stroke="#7DD3FC" strokeWidth="2" strokeLinecap="round" />
          <circle cx="44" cy="14" r="5" fill="#FDE047" fillOpacity="0.85" />
        </>
      );
    case 'icicles':
      return wrap(
        <>
          <rect width="88" height="40" fill="#164E63" />
          <rect width="88" height="8" fill="#E0F2FE" />
          <path d="M8 8L12 29L16 8M22 8L27 36L32 8M38 8L41 24L44 8M50 8L55 34L60 8M66 8L70 26L74 8M78 8L81 20L84 8" fill="#BAE6FD" stroke="#F0F9FF" strokeWidth="1" strokeLinejoin="round" />
        </>
      );
    case 'frozen':
      return wrap(
        <>
          <rect width="88" height="40" fill="#BAE6FD" />
          <path d="M0 22L28 16L58 24L88 18V40H0V22Z" fill="#7DD3FC" />
          <path d="M18 6L28 20L12 34M56 4L48 18L66 36" stroke="#FFFFFF" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M40 12V20M36 16H44" stroke="#0369A1" strokeWidth="1.6" strokeLinecap="round" />
        </>
      );
    case 'cove':
      return wrap(
        <>
          <rect width="88" height="40" fill="#0EA5E9" />
          <path d="M0 0H28C16 14 14 26 24 40H0V0Z" fill="#6B7280" />
          <path d="M88 0H58C72 14 70 26 60 40H88V0Z" fill="#78716C" />
          <path d="M22 2C12 14 10 26 20 38" stroke="#4ADE80" strokeWidth="3.5" strokeLinecap="round" />
          <path d="M66 2C78 14 76 26 66 38" stroke="#4ADE80" strokeWidth="3.5" strokeLinecap="round" />
          <ellipse cx="44" cy="22" rx="16" ry="9" fill="#38BDF8" fillOpacity="0.65" />
          <path d="M35 22C40 20 48 20 53 22" stroke="#E0F2FE" strokeWidth="1.8" strokeLinecap="round" />
        </>
      );
  }
};
