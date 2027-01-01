import React from 'react';
import type { StoryCloudTypeId, StoryLookSettings } from '../../types/maker';

export type CloudCategoryId = 'all' | 'stylized' | 'high' | 'mid' | 'low' | 'special';

export interface CloudCategoryMeta {
  id: CloudCategoryId;
  label: string;
  shortLabel: string;
  altitudeInfo: string;
}

export const CLOUD_CATEGORIES: CloudCategoryMeta[] = [
  {
    id: 'all',
    label: 'All Clouds',
    shortLabel: 'All',
    altitudeInfo: 'Pixar Puffy + all 15 meteorological cloud formations',
  },
  {
    id: 'stylized',
    label: 'Stylized',
    shortLabel: 'Pixar',
    altitudeInfo: 'Sculpted theatrical cauliflower clouds',
  },
  {
    id: 'high',
    label: 'High-Level',
    shortLabel: 'High',
    altitudeInfo: '16,500+ ft / 5,000+ m · Mostly ice crystals',
  },
  {
    id: 'mid',
    label: 'Mid-Level',
    shortLabel: 'Mid',
    altitudeInfo: '6,500–23,000 ft / 2,000–7,000 m · Ice & water',
  },
  {
    id: 'low',
    label: 'Low & Vertical',
    shortLabel: 'Low',
    altitudeInfo: 'Up to ~6,500 ft / 2,000 m · Mostly water droplets',
  },
  {
    id: 'special',
    label: 'Special & Unusual',
    shortLabel: 'Special',
    altitudeInfo: 'Unique wave, jet, pouch & roll formations',
  },
];

export interface StoryCloudPresetDef {
  id: StoryCloudTypeId;
  shaderIndex: number;
  label: string;
  subtitle: string;
  category: Exclude<CloudCategoryId, 'all'>;
  altitudeTag: string;
  patch: Partial<StoryLookSettings>;
}

export const STORY_CLOUD_CATALOG: StoryCloudPresetDef[] = [
  // Stylized
  {
    id: 'pixar',
    shaderIndex: 1,
    label: 'Pixar Puffy',
    subtitle: 'Sculpted cauliflower',
    category: 'stylized',
    altitudeTag: 'Stylized',
    patch: {
      cloudType: 'pixar',
      cloudSeparation: 0.88,
      cloudEdgeDetail: 0.58,
      cloudSoftness: 0.22,
      cloudDensity: 0.54,
      cloudOpacity: 0.96,
      cloudScale: 1.15,
      cloudHeight: 4,
      cloudTopLight: 1.28,
      cloudShadowDepth: 0.72,
      cloudTopColor: '#FFFDF7',
      cloudShadowColor: '#8CA8D4',
      stormClouds: false,
      stormIntensity: 0,
    },
  },

  // High-level (16,500+ ft / 5,000+ m, mostly ice)
  {
    id: 'cirrus',
    shaderIndex: 2,
    label: 'Cirrus',
    subtitle: 'Wispy ice streaks',
    category: 'high',
    altitudeTag: '20,000+ ft',
    patch: {
      cloudType: 'cirrus',
      cloudSeparation: 0.2,
      cloudEdgeDetail: 0.85,
      cloudSoftness: 0.86,
      cloudDensity: 0.56,
      cloudOpacity: 0.78,
      cloudScale: 1.15,
      cloudHeight: 32,
      cloudTopLight: 1.25,
      cloudShadowDepth: 0.22,
      cloudTopColor: '#F8FBFF',
      cloudShadowColor: '#B8CDE8',
      stormClouds: false,
      stormIntensity: 0,
    },
  },
  {
    id: 'cirrocumulus',
    shaderIndex: 3,
    label: 'Cirrocumulus',
    subtitle: 'Small high ripples',
    category: 'high',
    altitudeTag: '18,000+ ft',
    patch: {
      cloudType: 'cirrocumulus',
      cloudSeparation: 0.35,
      cloudEdgeDetail: 0.78,
      cloudSoftness: 0.45,
      cloudDensity: 0.62,
      cloudOpacity: 0.84,
      cloudScale: 0.95,
      cloudHeight: 28,
      cloudTopLight: 1.22,
      cloudShadowDepth: 0.34,
      cloudTopColor: '#FFFFFF',
      cloudShadowColor: '#ADC4E0',
      stormClouds: false,
      stormIntensity: 0,
    },
  },
  {
    id: 'cirrostratus',
    shaderIndex: 4,
    label: 'Cirrostratus',
    subtitle: 'Thin 22° halo veil',
    category: 'high',
    altitudeTag: '20,000+ ft',
    patch: {
      cloudType: 'cirrostratus',
      cloudSeparation: 0.0,
      cloudEdgeDetail: 0.62,
      cloudSoftness: 0.84,
      cloudDensity: 0.66,
      cloudOpacity: 0.78,
      cloudScale: 1.2,
      cloudHeight: 30,
      cloudTopLight: 1.28,
      cloudShadowDepth: 0.24,
      cloudTopColor: '#F6FAFF',
      cloudShadowColor: '#8CA8CE',
      stormClouds: false,
      stormIntensity: 0,
    },
  },

  // Mid-level (6,500–23,000 ft / 2,000–7,000 m, ice and water)
  {
    id: 'altocumulus',
    shaderIndex: 5,
    label: 'Altocumulus',
    subtitle: 'Patchy mid puffs',
    category: 'mid',
    altitudeTag: '12,000 ft',
    patch: {
      cloudType: 'altocumulus',
      cloudSeparation: 0.45,
      cloudEdgeDetail: 0.66,
      cloudSoftness: 0.44,
      cloudDensity: 0.58,
      cloudOpacity: 0.9,
      cloudScale: 1.0,
      cloudHeight: 16,
      cloudTopLight: 1.15,
      cloudShadowDepth: 0.56,
      cloudTopColor: '#FBFBF8',
      cloudShadowColor: '#8B9EB8',
      stormClouds: false,
      stormIntensity: 0,
    },
  },
  {
    id: 'altostratus',
    shaderIndex: 6,
    label: 'Altostratus',
    subtitle: 'Flat sun-dimming sheet',
    category: 'mid',
    altitudeTag: '14,000 ft',
    patch: {
      cloudType: 'altostratus',
      cloudSeparation: 0.0,
      cloudEdgeDetail: 0.56,
      cloudSoftness: 0.76,
      cloudDensity: 0.78,
      cloudOpacity: 0.88,
      cloudScale: 1.15,
      cloudHeight: 14,
      cloudTopLight: 1.02,
      cloudShadowDepth: 0.72,
      cloudTopColor: '#D6DFEB',
      cloudShadowColor: '#5B6C82',
      stormClouds: false,
      stormIntensity: 0,
    },
  },
  {
    id: 'nimbostratus',
    shaderIndex: 7,
    label: 'Nimbostratus',
    subtitle: 'Steady rain/snow layer',
    category: 'mid',
    altitudeTag: '6,500–18k ft',
    patch: {
      cloudType: 'nimbostratus',
      cloudSeparation: 0.0,
      cloudEdgeDetail: 0.64,
      cloudSoftness: 0.68,
      cloudDensity: 0.88,
      cloudOpacity: 0.97,
      cloudScale: 1.12,
      cloudHeight: 6,
      cloudTopLight: 0.86,
      cloudShadowDepth: 1.28,
      cloudTopColor: '#9AA8BA',
      cloudShadowColor: '#1E2736',
      stormClouds: false,
      stormIntensity: 0.52,
    },
  },

  // Low-level & vertical (up to ~6,500 ft / 2,000 m, mostly water)
  {
    id: 'cumulus',
    shaderIndex: 0,
    label: 'Cumulus',
    subtitle: 'Fair-weather puffs',
    category: 'low',
    altitudeTag: '3,500 ft',
    patch: {
      cloudType: 'cumulus',
      cloudSeparation: 0.32,
      cloudEdgeDetail: 0.68,
      cloudSoftness: 0.56,
      cloudDensity: 0.48,
      cloudOpacity: 0.9,
      cloudScale: 1.0,
      cloudHeight: 4,
      cloudTopLight: 1.1,
      cloudShadowDepth: 0.55,
      cloudTopColor: '',
      cloudShadowColor: '',
      stormClouds: false,
      stormIntensity: 0,
    },
  },
  {
    id: 'stratus',
    shaderIndex: 8,
    label: 'Stratus',
    subtitle: 'Low blanket / fog',
    category: 'low',
    altitudeTag: '1,200 ft',
    patch: {
      cloudType: 'stratus',
      cloudSeparation: 0.0,
      cloudEdgeDetail: 0.52,
      cloudSoftness: 0.82,
      cloudDensity: 0.78,
      cloudOpacity: 0.92,
      cloudScale: 1.22,
      cloudHeight: -8,
      cloudTopLight: 0.98,
      cloudShadowDepth: 0.78,
      cloudTopColor: '#E5EAF0',
      cloudShadowColor: '#566578',
      stormClouds: false,
      stormIntensity: 0,
    },
  },
  {
    id: 'stratocumulus',
    shaderIndex: 9,
    label: 'Stratocumulus',
    subtitle: 'Rolling low layers',
    category: 'low',
    altitudeTag: '4,500 ft',
    patch: {
      cloudType: 'stratocumulus',
      cloudSeparation: 0.2,
      cloudEdgeDetail: 0.58,
      cloudSoftness: 0.56,
      cloudDensity: 0.72,
      cloudOpacity: 0.92,
      cloudScale: 1.1,
      cloudHeight: 0,
      cloudTopLight: 1.0,
      cloudShadowDepth: 0.78,
      cloudTopColor: '#E5EBF2',
      cloudShadowColor: '#66778D',
      stormClouds: false,
      stormIntensity: 0,
    },
  },
  {
    id: 'cumulonimbus',
    shaderIndex: 10,
    label: 'Cumulonimbus',
    subtitle: 'Severe storm towers',
    category: 'low',
    altitudeTag: 'Vertical tower',
    patch: {
      cloudType: 'cumulonimbus',
      cloudSeparation: 0.55,
      cloudEdgeDetail: 0.86,
      cloudSoftness: 0.48,
      cloudDensity: 0.78,
      cloudOpacity: 0.98,
      cloudScale: 1.22,
      cloudHeight: 6,
      cloudTopLight: 1.24,
      cloudShadowDepth: 1.35,
      cloudTopColor: '#E2E9F2',
      cloudShadowColor: '#1E293B',
      stormClouds: true,
      stormIntensity: 0.78,
    },
  },

  // Special & unusual
  {
    id: 'contrails',
    shaderIndex: 11,
    label: 'Contrails',
    subtitle: 'Jet exhaust trails',
    category: 'special',
    altitudeTag: '35,000 ft',
    patch: {
      cloudType: 'contrails',
      cloudSeparation: 0.0,
      cloudEdgeDetail: 0.58,
      cloudSoftness: 0.56,
      cloudDensity: 0.58,
      cloudOpacity: 0.88,
      cloudScale: 1.0,
      cloudHeight: 28,
      cloudTopLight: 1.28,
      cloudShadowDepth: 0.26,
      cloudTopColor: '#FFFFFF',
      cloudShadowColor: '#AFC6E6',
      stormClouds: false,
      stormIntensity: 0,
    },
  },
  {
    id: 'lenticular',
    shaderIndex: 12,
    label: 'Lenticular',
    subtitle: 'Mountain lenses',
    category: 'special',
    altitudeTag: 'Wave cap',
    patch: {
      cloudType: 'lenticular',
      cloudSeparation: 0.5,
      cloudEdgeDetail: 0.52,
      cloudSoftness: 0.68,
      cloudDensity: 0.56,
      cloudOpacity: 0.88,
      cloudScale: 1.15,
      cloudHeight: 14,
      cloudTopLight: 1.24,
      cloudShadowDepth: 0.68,
      cloudTopColor: '#FFF7EE',
      cloudShadowColor: '#6D7E9D',
      stormClouds: false,
      stormIntensity: 0,
    },
  },
  {
    id: 'mammatus',
    shaderIndex: 13,
    label: 'Mammatus',
    subtitle: 'Pouch-like bases',
    category: 'special',
    altitudeTag: 'Anvil base',
    patch: {
      cloudType: 'mammatus',
      cloudSeparation: 0.15,
      cloudEdgeDetail: 0.62,
      cloudSoftness: 0.54,
      cloudDensity: 0.78,
      cloudOpacity: 0.96,
      cloudScale: 1.05,
      cloudHeight: 6,
      cloudTopLight: 1.12,
      cloudShadowDepth: 1.22,
      cloudTopColor: '#EDD4C2',
      cloudShadowColor: '#363E54',
      stormClouds: false,
      stormIntensity: 0,
    },
  },
  {
    id: 'asperitas',
    shaderIndex: 14,
    label: 'Asperitas',
    subtitle: 'Rough wave sky',
    category: 'special',
    altitudeTag: 'Turbulent',
    patch: {
      cloudType: 'asperitas',
      cloudSeparation: 0.0,
      cloudEdgeDetail: 0.84,
      cloudSoftness: 0.52,
      cloudDensity: 0.84,
      cloudOpacity: 0.96,
      cloudScale: 1.08,
      cloudHeight: 4,
      cloudTopLight: 1.1,
      cloudShadowDepth: 1.28,
      cloudTopColor: '#D2DBE6',
      cloudShadowColor: '#1E293B',
      stormClouds: false,
      stormIntensity: 0,
    },
  },
  {
    id: 'volutus',
    shaderIndex: 15,
    label: 'Volutus',
    subtitle: 'Roll clouds',
    category: 'special',
    altitudeTag: 'Low arc',
    patch: {
      cloudType: 'volutus',
      cloudSeparation: 0.4,
      cloudEdgeDetail: 0.46,
      cloudSoftness: 0.36,
      cloudDensity: 0.62,
      cloudOpacity: 0.94,
      cloudScale: 1.1,
      cloudHeight: -4,
      cloudTopLight: 1.1,
      cloudShadowDepth: 0.92,
      cloudTopColor: '#EFF3F8',
      cloudShadowColor: '#4D6078',
      stormClouds: false,
      stormIntensity: 0,
    },
  },
];

export function resolveCloudShaderIndex(id?: StoryCloudTypeId): number {
  if (!id) return 0;
  const found = STORY_CLOUD_CATALOG.find((c) => c.id === id);
  return found ? found.shaderIndex : 0;
}

export function resolveActiveCloudTypeId(look: Pick<StoryLookSettings, 'cloudType' | 'cloudSeparation' | 'stormClouds' | 'cloudSoftness' | 'cloudEdgeDetail'>): StoryCloudTypeId {
  if (look.cloudType) return look.cloudType;
  if (look.stormClouds) return 'cumulonimbus';
  if ((look.cloudSeparation ?? 0) > 0.65 && (look.cloudSoftness ?? 0.62) < 0.45) return 'pixar';
  if ((look.cloudSoftness ?? 0.62) > 0.8 && (look.cloudEdgeDetail ?? 0.65) > 0.75) return 'cirrus';
  return 'cumulus';
}

export const CloudTypeThumbnail: React.FC<{ id: StoryCloudTypeId }> = ({ id }) => {
  switch (id) {
    case 'pixar':
      return (
        <svg viewBox="0 0 64 32" className="w-full h-full block" preserveAspectRatio="none">
          <rect width="64" height="32" fill="#2A62C9" />
          <g fill="#FFFDF7">
            <ellipse cx="32" cy="23" rx="19" ry="6.5" fill="#8CA8D4" />
            <circle cx="21" cy="18" r="7.5" />
            <circle cx="43" cy="18" r="7" />
            <circle cx="32" cy="13" r="8.5" />
            <circle cx="13" cy="22" r="4.2" />
            <circle cx="51" cy="21" r="4.2" />
          </g>
          <path d="M27 7.5 A8 8 0 0 1 37 7.5" stroke="#FFF" strokeWidth="1.2" fill="none" strokeLinecap="round" />
        </svg>
      );
    case 'cirrus':
      return (
        <svg viewBox="0 0 64 32" className="w-full h-full block" preserveAspectRatio="none">
          <rect width="64" height="32" fill="#1E4B9E" />
          <path d="M4 10 C18 7, 36 12, 58 8" stroke="#F8FBFF" strokeWidth="1.8" fill="none" strokeLinecap="round" opacity="0.82" />
          <path d="M8 17 C24 13, 42 18, 60 13" stroke="#FFFFFF" strokeWidth="2.4" fill="none" strokeLinecap="round" opacity="0.88" />
          <path d="M2 24 C18 21, 36 25, 52 21" stroke="#E2EEFF" strokeWidth="1.3" fill="none" strokeLinecap="round" opacity="0.62" />
        </svg>
      );
    case 'cirrocumulus':
      return (
        <svg viewBox="0 0 64 32" className="w-full h-full block" preserveAspectRatio="none">
          <rect width="64" height="32" fill="#2354AD" />
          {[8, 15, 22].map((y, row) =>
            [6, 15, 24, 33, 42, 51, 59].map((x, col) => (
              <ellipse
                key={`${row}-${col}`}
                cx={x + (row % 2) * 3}
                cy={y + (col % 2) * 1.1}
                rx="3.3"
                ry="1.7"
                fill="#FFFFFF"
                opacity={0.62 + ((row + col) % 3) * 0.12}
              />
            ))
          )}
        </svg>
      );
    case 'cirrostratus':
      return (
        <svg viewBox="0 0 64 32" className="w-full h-full block" preserveAspectRatio="none">
          <rect width="64" height="32" fill="#4676C2" />
          <rect width="64" height="32" fill="#EBF3FF" opacity="0.32" />
          <circle cx="32" cy="16" r="11.5" fill="none" stroke="#FFFDF5" strokeWidth="2" opacity="0.72" />
          <circle cx="32" cy="16" r="3.4" fill="#FFF7D6" opacity="0.95" />
        </svg>
      );
    case 'altocumulus':
      return (
        <svg viewBox="0 0 64 32" className="w-full h-full block" preserveAspectRatio="none">
          <rect width="64" height="32" fill="#3B6FB6" />
          {[
            [12, 11, 7],
            [29, 9, 8.5],
            [49, 12, 7.5],
            [20, 21, 8],
            [42, 22, 9],
          ].map(([cx, cy, rx], i) => (
            <g key={i}>
              <ellipse cx={cx} cy={cy + 2} rx={rx} ry="3.2" fill="#8B9EB8" opacity="0.88" />
              <ellipse cx={cx} cy={cy} rx={rx * 0.92} ry="3.4" fill="#FFFFFF" opacity="0.95" />
            </g>
          ))}
        </svg>
      );
    case 'altostratus':
      return (
        <svg viewBox="0 0 64 32" className="w-full h-full block" preserveAspectRatio="none">
          <rect width="64" height="32" fill="#7D8FA3" />
          <rect x="0" y="6" width="64" height="12" fill="#9EB0C4" opacity="0.55" />
          <circle cx="38" cy="14" r="5" fill="#F8F4E3" opacity="0.48" />
          <rect x="0" y="21" width="64" height="11" fill="#68788B" opacity="0.65" />
        </svg>
      );
    case 'nimbostratus':
      return (
        <svg viewBox="0 0 64 32" className="w-full h-full block" preserveAspectRatio="none">
          <rect width="64" height="32" fill="#2A3442" />
          <rect x="0" y="0" width="64" height="18" fill="#465468" />
          <path d="M12 20 L8 31 M22 20 L18 31 M34 20 L30 31 M44 20 L40 31 M55 20 L51 31" stroke="#9BB6D4" strokeWidth="1.2" opacity="0.65" />
        </svg>
      );
    case 'stratus':
      return (
        <svg viewBox="0 0 64 32" className="w-full h-full block" preserveAspectRatio="none">
          <rect width="64" height="32" fill="#9BA8B7" />
          <rect x="0" y="10" width="64" height="8" fill="#D5DCE4" opacity="0.6" />
          <rect x="0" y="20" width="64" height="12" fill="#B7C3D0" opacity="0.82" />
        </svg>
      );
    case 'stratocumulus':
      return (
        <svg viewBox="0 0 64 32" className="w-full h-full block" preserveAspectRatio="none">
          <rect width="64" height="32" fill="#536E8F" />
          <path d="M-2 16 Q10 8 22 14 Q36 7 50 14 Q58 9 66 15 L66 26 L-2 26 Z" fill="#677A92" />
          <path d="M-2 14 Q10 6 22 12 Q36 5 50 12 Q58 7 66 13 L66 18 L-2 18 Z" fill="#E9EFF5" opacity="0.92" />
        </svg>
      );
    case 'cumulonimbus':
      return (
        <svg viewBox="0 0 64 32" className="w-full h-full block" preserveAspectRatio="none">
          <rect width="64" height="32" fill="#1C293B" />
          <ellipse cx="32" cy="7" rx="22" ry="4.5" fill="#DCE4EE" />
          <path d="M22 10 L42 10 L46 25 L18 25 Z" fill="#56677D" />
          <rect x="10" y="22" width="44" height="7" rx="3" fill="#253245" />
          <path d="M33 23 L29 28 L33 28 L30 32" stroke="#FDE047" strokeWidth="1.5" fill="none" strokeLinecap="round" />
        </svg>
      );
    case 'contrails':
      return (
        <svg viewBox="0 0 64 32" className="w-full h-full block" preserveAspectRatio="none">
          <rect width="64" height="32" fill="#1F59B5" />
          <line x1="2" y1="26" x2="62" y2="5" stroke="#FFFFFF" strokeWidth="2.2" opacity="0.9" />
          <line x1="2" y1="26" x2="62" y2="5" stroke="#CBE2FF" strokeWidth="5" opacity="0.22" />
          <line x1="0" y1="12" x2="54" y2="28" stroke="#FFFFFF" strokeWidth="1.5" opacity="0.72" />
          <circle cx="56" cy="7" r="1.4" fill="#FFF" />
        </svg>
      );
    case 'lenticular':
      return (
        <svg viewBox="0 0 64 32" className="w-full h-full block" preserveAspectRatio="none">
          <rect width="64" height="32" fill="#28589E" />
          <path d="M0 32 L16 20 L30 28 L46 18 L64 32 Z" fill="#1C2C3F" />
          <ellipse cx="32" cy="11" rx="20" ry="3.6" fill="#90A0B8" />
          <ellipse cx="32" cy="9.5" rx="18" ry="3.2" fill="#FFF9F2" />
          <ellipse cx="32" cy="15.5" rx="13" ry="2.4" fill="#CBD6E4" opacity="0.88" />
        </svg>
      );
    case 'mammatus':
      return (
        <svg viewBox="0 0 64 32" className="w-full h-full block" preserveAspectRatio="none">
          <rect width="64" height="32" fill="#3B4259" />
          <rect width="64" height="12" fill="#4D546C" />
          {[8, 19, 31, 43, 55].map((cx, i) => (
            <circle key={i} cx={cx} cy={13 + (i % 2) * 2} r="6.8" fill={i % 2 ? '#C8B0A6' : '#E2CBBF'} />
          ))}
          <rect width="64" height="11" fill="#3E445A" opacity="0.72" />
        </svg>
      );
    case 'asperitas':
      return (
        <svg viewBox="0 0 64 32" className="w-full h-full block" preserveAspectRatio="none">
          <rect width="64" height="32" fill="#253244" />
          <path d="M0 14 Q8 4 16 14 T32 13 T48 15 T64 11 L64 26 L0 26 Z" fill="#8C9DB2" opacity="0.82" />
          <path d="M0 19 Q10 11 20 20 T42 18 T64 21 L64 32 L0 32 Z" fill="#1B2636" opacity="0.9" />
        </svg>
      );
    case 'volutus':
      return (
        <svg viewBox="0 0 64 32" className="w-full h-full block" preserveAspectRatio="none">
          <rect width="64" height="32" fill="#355F94" />
          <ellipse cx="32" cy="18" rx="30" ry="6.2" fill="#4D6078" />
          <ellipse cx="32" cy="15.8" rx="29" ry="4.4" fill="#EEF3F8" />
        </svg>
      );
    case 'cumulus':
    default:
      return (
        <svg viewBox="0 0 64 32" className="w-full h-full block" preserveAspectRatio="none">
          <rect width="64" height="32" fill="#3A78C9" />
          <ellipse cx="32" cy="22" rx="18" ry="4.5" fill="#9FB3CA" />
          <circle cx="22" cy="19" r="5.5" fill="#FFFFFF" />
          <circle cx="32" cy="15" r="7" fill="#FFFFFF" />
          <circle cx="42" cy="19" r="5.2" fill="#FFFFFF" />
        </svg>
      );
  }
};
