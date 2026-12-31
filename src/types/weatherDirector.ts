export type WeatherSeasonId = 'spring' | 'summer' | 'autumn' | 'winter';

export interface SkyColorBandStop {
  id: string;
  label: string;
  color: string;
  /** Normalized vertical elevation on sky dome: 0 = horizon, 1 = zenith */
  altitude: number;
  /** 0.05..1 transition softness into the next band above */
  transition: number;
}

export interface UnifiedWeatherConfig {
  season: WeatherSeasonId;
  activePresetId: string;

  // Time & Celestial
  timeOfDay: number; // 0..24 hours
  sunShape: number; // 0 = crisp small disc, 1 = large soft cinematic halo
  moonPhase: number; // 0 = new, 0.25 = crescent, 0.5 = half, 0.75 = gibbous, 1 = full
  starDensity: number; // 0..1

  // Wind (unified driver for precip slant, clouds, mist, trees & grass)
  windStrength: number; // 0..1
  windDirectionDeg: number; // 0..360
  windGustiness: number; // 0..1

  // Rain (AllWeatherJS precipitation + puddles + character drips)
  rainEnabled: boolean;
  rainIntensity: number; // 0..1
  rainDropSize: number; // 0 = fine mist/drizzle, 1 = heavy fat drops
  rainVariation: number; // 0 = uniform, 1 = highly varied drop sizes
  rainStreakLength: number; // 0.2..2.0
  rainAutoPuddles: boolean; // auto-drives terrain puddles & optional GroundsJS wet mud
  rainCharacterDrips: boolean; // glistening drips falling off character surfaces

  // Snow (AllWeatherJS precipitation + Pixar stylized flakes + GroundsJS snow auto-coupling)
  snowEnabled: boolean;
  snowIntensity: number; // 0..1
  snowFlakeSize: number; // 0 = tiny powder, 1 = large fluffy flakes
  snowFlakeStyle: number; // 0 = round soft powder, 1 = crisp stylized 6-point crystals
  snowFlakeWeight: number; // 0 = light drifting float, 1 = heavy fast wet snow
  snowVariation: number; // 0 = uniform, 1 = varied sizes & weights
  snowSticking: boolean; // true = sticks & blankets ground/log/trees/vista; false = melts on contact

  // Hail / Sleet
  hailEnabled: boolean;
  hailIntensity: number; // 0..1
  hailSize: number; // 0 = fine sleet, 1 = large bouncing hailstones
  hailVariation: number; // 0..1
  hailBounce: number; // 0..1

  // Fog & Valley Mist (AllWeatherJS createMistBanks + depth fog)
  fogDensity: number; // 0..1
  mistBanks: number; // 0..1
  mistColor: string;

  // Lightning (AllWeatherJS createLightning)
  lightningEnabled: boolean;
  lightningFrequency: number; // 0..1
  lightningStrikeNonce: number; // increment to trigger an immediate forked bolt!

  // Tornado (AllWeatherJS createTornado)
  tornadoEnabled: boolean;
  tornadoWindMs: number; // 25..90 m/s
  tornadoRadius: number; // 12..48 m
  tornadoDistance: number; // 35..160 m from stage
  tornadoAngleDeg: number; // -180..180 around stage

  // Multi-Layer Custom Sky Colors
  customSkyLayersEnabled: boolean;
  skyLayers: SkyColorBandStop[];
}

export interface WeatherSeasonPreset {
  id: string;
  season: WeatherSeasonId;
  label: string;
  blurb: string;
  patch: Partial<UnifiedWeatherConfig>;
  cloudPatch?: {
    cloudDensity?: number;
    cloudOpacity?: number;
    cloudSeparation?: number;
    cloudSoftness?: number;
    stormClouds?: boolean;
    stormIntensity?: number;
  };
}

export const DEFAULT_SKY_LAYERS: SkyColorBandStop[] = [
  { id: 'sky_horizon', label: 'Horizon Glow', color: '#D7ECFA', altitude: 0.0, transition: 0.45 },
  { id: 'sky_lower', label: 'Lower Sky', color: '#87C4F0', altitude: 0.24, transition: 0.5 },
  { id: 'sky_mid', label: 'Mid Sky', color: '#4B8FD6', altitude: 0.58, transition: 0.55 },
  { id: 'sky_zenith', label: 'Zenith', color: '#21539E', altitude: 0.96, transition: 0.5 },
];

export function createDefaultUnifiedWeatherConfig(): UnifiedWeatherConfig {
  return {
    season: 'summer',
    activePresetId: 'summer_clear',
    timeOfDay: 14.5,
    sunShape: 0.42,
    moonPhase: 0.75,
    starDensity: 0.55,
    windStrength: 0.22,
    windDirectionDeg: 35,
    windGustiness: 0.25,

    rainEnabled: false,
    rainIntensity: 0.55,
    rainDropSize: 0.45,
    rainVariation: 0.5,
    rainStreakLength: 1.0,
    rainAutoPuddles: true,
    rainCharacterDrips: true,

    snowEnabled: false,
    snowIntensity: 0.65,
    snowFlakeSize: 0.48,
    snowFlakeStyle: 0.45,
    snowFlakeWeight: 0.35,
    snowVariation: 0.6,
    snowSticking: true,

    hailEnabled: false,
    hailIntensity: 0.45,
    hailSize: 0.35,
    hailVariation: 0.5,
    hailBounce: 0.65,

    fogDensity: 0.0,
    mistBanks: 0.0,
    mistColor: '#B8D0DC',

    lightningEnabled: false,
    lightningFrequency: 0.45,
    lightningStrikeNonce: 0,

    tornadoEnabled: false,
    tornadoWindMs: 64,
    tornadoRadius: 24,
    tornadoDistance: 72,
    tornadoAngleDeg: -18,

    customSkyLayersEnabled: false,
    skyLayers: DEFAULT_SKY_LAYERS.map((s) => ({ ...s })),
  };
}

export const WEATHER_SEASON_PRESETS: WeatherSeasonPreset[] = [
  // SUMMER
  {
    id: 'summer_clear',
    season: 'summer',
    label: 'Cloudless Summer Day',
    blurb: 'Bright blue sky, gentle breeze',
    patch: {
      timeOfDay: 14.5,
      windStrength: 0.18,
      rainEnabled: false,
      snowEnabled: false,
      hailEnabled: false,
      lightningEnabled: false,
      tornadoEnabled: false,
      fogDensity: 0,
      mistBanks: 0,
    },
    cloudPatch: { cloudDensity: 0.12, stormClouds: false, stormIntensity: 0 },
  },
  {
    id: 'summer_pixar',
    season: 'summer',
    label: 'Pixar Puffy Afternoon',
    blurb: 'Warm sun with sculpted cumulus clouds',
    patch: {
      timeOfDay: 15.5,
      windStrength: 0.28,
      rainEnabled: false,
      snowEnabled: false,
      hailEnabled: false,
      lightningEnabled: false,
      tornadoEnabled: false,
      fogDensity: 0.04,
      mistBanks: 0,
    },
    cloudPatch: { cloudDensity: 0.54, cloudSeparation: 0.88, cloudSoftness: 0.22, stormClouds: false },
  },
  {
    id: 'summer_sweltering',
    season: 'summer',
    label: 'Sweltering Heat Haze',
    blurb: 'High sun, hazy warm horizon, still air',
    patch: {
      timeOfDay: 13.0,
      sunShape: 0.78,
      windStrength: 0.08,
      rainEnabled: false,
      snowEnabled: false,
      hailEnabled: false,
      lightningEnabled: false,
      tornadoEnabled: false,
      fogDensity: 0.22,
      mistBanks: 0.18,
      mistColor: '#E8D5B7',
    },
    cloudPatch: { cloudDensity: 0.22, cloudSoftness: 0.75, stormClouds: false },
  },
  {
    id: 'summer_overcast',
    season: 'summer',
    label: 'Overcast Gray Day',
    blurb: 'Soft diffused light, thick gray cloud deck',
    patch: {
      timeOfDay: 12.5,
      windStrength: 0.34,
      rainEnabled: false,
      snowEnabled: false,
      hailEnabled: false,
      lightningEnabled: false,
      tornadoEnabled: false,
      fogDensity: 0.24,
      mistBanks: 0.22,
      mistColor: '#B5C0C9',
    },
    cloudPatch: { cloudDensity: 0.86, cloudOpacity: 0.96, cloudSoftness: 0.72, stormClouds: false },
  },
  {
    id: 'summer_storm',
    season: 'summer',
    label: 'Summer Thunderstorm',
    blurb: 'Heavy rain, puddles, gusts & forked lightning',
    patch: {
      timeOfDay: 16.5,
      windStrength: 0.78,
      windGustiness: 0.75,
      rainEnabled: true,
      rainIntensity: 0.85,
      rainDropSize: 0.72,
      rainVariation: 0.65,
      rainAutoPuddles: true,
      rainCharacterDrips: true,
      snowEnabled: false,
      hailEnabled: false,
      lightningEnabled: true,
      lightningFrequency: 0.68,
      tornadoEnabled: false,
      fogDensity: 0.28,
      mistBanks: 0.42,
      mistColor: '#7C8B99',
    },
    cloudPatch: { cloudDensity: 0.88, stormClouds: true, stormIntensity: 0.85 },
  },
  {
    id: 'summer_tornado',
    season: 'summer',
    label: 'Supercell & Tornado',
    blurb: 'Swirling funnel, hail, lightning & driving rain',
    patch: {
      timeOfDay: 17.2,
      windStrength: 0.92,
      windGustiness: 0.9,
      rainEnabled: true,
      rainIntensity: 0.65,
      rainAutoPuddles: true,
      rainCharacterDrips: true,
      snowEnabled: false,
      hailEnabled: true,
      hailIntensity: 0.55,
      hailSize: 0.55,
      lightningEnabled: true,
      lightningFrequency: 0.8,
      tornadoEnabled: true,
      tornadoWindMs: 68,
      tornadoRadius: 24,
      fogDensity: 0.34,
      mistBanks: 0.55,
      mistColor: '#69747D',
    },
    cloudPatch: { cloudDensity: 0.94, stormClouds: true, stormIntensity: 0.95 },
  },

  // SPRING
  {
    id: 'spring_morning',
    season: 'spring',
    label: 'Fresh Spring Morning',
    blurb: 'Soft dawn light & valley mist banks',
    patch: {
      timeOfDay: 7.5,
      windStrength: 0.2,
      rainEnabled: false,
      snowEnabled: false,
      hailEnabled: false,
      lightningEnabled: false,
      tornadoEnabled: false,
      fogDensity: 0.16,
      mistBanks: 0.48,
      mistColor: '#C9E0DC',
    },
    cloudPatch: { cloudDensity: 0.38, stormClouds: false },
  },
  {
    id: 'spring_shower',
    season: 'spring',
    label: 'Gentle Spring Shower',
    blurb: 'Light sunlit rain, puddles & character drips',
    patch: {
      timeOfDay: 11.0,
      windStrength: 0.32,
      rainEnabled: true,
      rainIntensity: 0.48,
      rainDropSize: 0.32,
      rainVariation: 0.55,
      rainAutoPuddles: true,
      rainCharacterDrips: true,
      snowEnabled: false,
      hailEnabled: false,
      lightningEnabled: false,
      tornadoEnabled: false,
      fogDensity: 0.14,
      mistBanks: 0.3,
      mistColor: '#B5CFD8',
    },
    cloudPatch: { cloudDensity: 0.65, stormClouds: false },
  },
  {
    id: 'spring_squall',
    season: 'spring',
    label: 'April Hail Squall',
    blurb: 'Passing rain, bouncing sleet & gusty wind',
    patch: {
      timeOfDay: 15.0,
      windStrength: 0.68,
      windGustiness: 0.72,
      rainEnabled: true,
      rainIntensity: 0.58,
      rainAutoPuddles: true,
      snowEnabled: false,
      hailEnabled: true,
      hailIntensity: 0.52,
      hailSize: 0.3,
      lightningEnabled: true,
      lightningFrequency: 0.32,
      tornadoEnabled: false,
      fogDensity: 0.2,
      mistBanks: 0.35,
    },
    cloudPatch: { cloudDensity: 0.8, stormClouds: true, stormIntensity: 0.6 },
  },

  // AUTUMN
  {
    id: 'autumn_crisp',
    season: 'autumn',
    label: 'Golden Crisp Afternoon',
    blurb: 'Low amber sun, cool breeze, scattered clouds',
    patch: {
      timeOfDay: 16.4,
      sunShape: 0.55,
      windStrength: 0.36,
      rainEnabled: false,
      snowEnabled: false,
      hailEnabled: false,
      lightningEnabled: false,
      tornadoEnabled: false,
      fogDensity: 0.1,
      mistBanks: 0.18,
      mistColor: '#D9B898',
    },
    cloudPatch: { cloudDensity: 0.48, stormClouds: false },
  },
  {
    id: 'autumn_mist',
    season: 'autumn',
    label: 'Misty Forest Drizzle',
    blurb: 'Low valley fog, fine drizzle & wet earth',
    patch: {
      timeOfDay: 9.2,
      windStrength: 0.26,
      rainEnabled: true,
      rainIntensity: 0.38,
      rainDropSize: 0.22,
      rainVariation: 0.45,
      rainAutoPuddles: true,
      rainCharacterDrips: true,
      snowEnabled: false,
      hailEnabled: false,
      lightningEnabled: false,
      tornadoEnabled: false,
      fogDensity: 0.44,
      mistBanks: 0.74,
      mistColor: '#B5C2C7',
    },
    cloudPatch: { cloudDensity: 0.82, stormClouds: false },
  },
  {
    id: 'autumn_flurries',
    season: 'autumn',
    label: 'First Autumn Flurries',
    blurb: 'Light melting snowflakes in brisk wind',
    patch: {
      timeOfDay: 15.8,
      windStrength: 0.45,
      rainEnabled: false,
      snowEnabled: true,
      snowIntensity: 0.42,
      snowFlakeSize: 0.35,
      snowFlakeStyle: 0.55,
      snowFlakeWeight: 0.25,
      snowVariation: 0.65,
      snowSticking: false,
      hailEnabled: false,
      lightningEnabled: false,
      tornadoEnabled: false,
      fogDensity: 0.18,
      mistBanks: 0.25,
      mistColor: '#C4D1DC',
    },
    cloudPatch: { cloudDensity: 0.76, stormClouds: false },
  },

  // WINTER
  {
    id: 'winter_crisp',
    season: 'winter',
    label: 'Crisp Winter Sun',
    blurb: 'Bright low sun over deep snow & clear sky',
    patch: {
      timeOfDay: 11.5,
      windStrength: 0.18,
      rainEnabled: false,
      snowEnabled: true,
      snowIntensity: 0.12,
      snowFlakeSize: 0.32,
      snowFlakeStyle: 0.7,
      snowFlakeWeight: 0.2,
      snowVariation: 0.5,
      snowSticking: true,
      hailEnabled: false,
      lightningEnabled: false,
      tornadoEnabled: false,
      fogDensity: 0.08,
      mistBanks: 0.12,
      mistColor: '#D6E6F5',
    },
    cloudPatch: { cloudDensity: 0.26, stormClouds: false },
  },
  {
    id: 'winter_snowfall',
    season: 'winter',
    label: 'Pixar Gentle Snowfall',
    blurb: 'Varied stylized flakes sticking to ground, log & trees',
    patch: {
      timeOfDay: 14.8,
      windStrength: 0.28,
      windGustiness: 0.3,
      rainEnabled: false,
      snowEnabled: true,
      snowIntensity: 0.68,
      snowFlakeSize: 0.58,
      snowFlakeStyle: 0.65,
      snowFlakeWeight: 0.32,
      snowVariation: 0.72,
      snowSticking: true,
      hailEnabled: false,
      lightningEnabled: false,
      tornadoEnabled: false,
      fogDensity: 0.22,
      mistBanks: 0.3,
      mistColor: '#CFE1F2',
    },
    cloudPatch: { cloudDensity: 0.78, stormClouds: false },
  },
  {
    id: 'winter_blizzard',
    season: 'winter',
    label: 'Heavy Blizzard',
    blurb: 'Driving heavy snow, howling wind & whiteout mist',
    patch: {
      timeOfDay: 15.5,
      windStrength: 0.88,
      windGustiness: 0.85,
      rainEnabled: false,
      snowEnabled: true,
      snowIntensity: 0.98,
      snowFlakeSize: 0.75,
      snowFlakeStyle: 0.35,
      snowFlakeWeight: 0.8,
      snowVariation: 0.82,
      snowSticking: true,
      hailEnabled: false,
      lightningEnabled: false,
      tornadoEnabled: false,
      fogDensity: 0.52,
      mistBanks: 0.76,
      mistColor: '#D5E3F0',
    },
    cloudPatch: { cloudDensity: 0.95, stormClouds: true, stormIntensity: 0.75 },
  },
  {
    id: 'winter_sleet',
    season: 'winter',
    label: 'Freezing Sleet & Ice',
    blurb: 'Mixed icy sleet pellets, slush & freezing fog',
    patch: {
      timeOfDay: 13.8,
      windStrength: 0.58,
      rainEnabled: true,
      rainIntensity: 0.35,
      rainDropSize: 0.3,
      rainAutoPuddles: true,
      snowEnabled: true,
      snowIntensity: 0.45,
      snowFlakeSize: 0.3,
      snowFlakeStyle: 0.2,
      snowFlakeWeight: 0.85,
      snowSticking: true,
      hailEnabled: true,
      hailIntensity: 0.62,
      hailSize: 0.22,
      hailBounce: 0.82,
      lightningEnabled: false,
      tornadoEnabled: false,
      fogDensity: 0.35,
      mistBanks: 0.48,
      mistColor: '#C1D1DE',
    },
    cloudPatch: { cloudDensity: 0.88, stormClouds: false },
  },
];
