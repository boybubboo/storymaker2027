import type { StoryCloudTypeId } from './maker';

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

export type WeatherSkyQualityMode = 'auto' | 'low' | 'medium' | 'high';
export type HeroCloudFormId =
  | 'none'
  | 'congestus'
  | 'supercell'
  | 'lenticular'
  | 'kelvin-helmholtz'
  | 'mammatus';
export type HeroCloudLightingMode = 'analytic' | 'neural';

export interface HeroCloudFormOption {
  id: HeroCloudFormId;
  label: string;
  blurb: string;
}

export const HERO_CLOUD_FORM_OPTIONS: HeroCloudFormOption[] = [
  { id: 'none', label: 'None', blurb: 'Pure layered sky clouds' },
  { id: 'congestus', label: 'Congestus (Pixar)', blurb: 'Towering sculpted cumulus' },
  { id: 'supercell', label: 'Supercell Anvil', blurb: 'Dramatic storm thunderhead' },
  { id: 'lenticular', label: 'Lenticular Lens', blurb: 'Smooth mountain wave disc' },
  { id: 'mammatus', label: 'Mammatus', blurb: 'Storybook pouch underside' },
  { id: 'kelvin-helmholtz', label: 'Wave Crest', blurb: 'Curling sky billows' },
];

export interface UnifiedWeatherConfig {
  season: WeatherSeasonId;
  activePresetId: string;

  // Volumetric 3D Sky & 3-Layer Cloudscape (AllWeatherJS WebGPU)
  volumetricSkyEnabled?: boolean; // true = AllWeatherJS raymarched sky (auto-falls back on WebGL2)
  skyQuality?: WeatherSkyQualityMode; // 'auto' scales low while animating, medium at rest, high on render
  skyTurbidity?: number; // 1..10 atmospheric clarity (2.6 = crisp storybook woodland)
  cloudCoverage?: number; // 0..1 overall cloud cover
  cloudDevelopment?: number; // 0..1 cumulus vertical puff growth
  cloudStreets?: number; // 0..1 rolling rows along wind
  cloudShelf?: number; // 0..1 low storm shelf bank
  cloudCirrus?: number; // 0..1 high wispy ice fibers
  cloudRipples?: number; // 0..1 mid-altitude altocumulus/cirrocumulus ripples
  cloudStratus?: number; // 0..1 overcast / cirrostratus veil
  cloudSpacing?: number; // 160..1400 m between cloud cells
  cloudVerticalScale?: number; // 1..3.5 vertical exaggeration
  cloudGreenCast?: number; // 0..1 deep storm underside green-slate cast
  rainbowIntensity?: number; // 0..1 sunlit rainbow during showers
  cloudShadowsEnabled?: boolean; // cast moving AllWeatherJS cloud shadows across the glade

  // On-Demand 3D Hero Cloud Volume (AllWeatherJS CloudForm)
  heroCloudForm?: HeroCloudFormId;
  heroCloudLighting?: HeroCloudLightingMode;
  heroCloudBearingDeg?: number; // -180..180 around horizon
  heroCloudDensity?: number; // 0.3..2.6
  heroCloudScale?: number; // 0.45..2.0

  // Wind Squall (leaves/petals/spray) & Living Passing Storm Front
  squallEnabled?: boolean;
  stormFrontActive?: boolean;
  stormFrontDurationSec?: number; // 30..240 s
  stormFrontNonce?: number; // increment to start/replay a passing storm front

  // Multi-Pass Cloud Refinement for Still Framing & Cinema Render Exports
  cloudCinemaSettlePasses?: number; // 0..32 (default 12; averaged passes for grain-free final renders)

  // Procedural Spatial Weather Sound (AllWeatherJS AudioWorklet)
  weatherSoundEnabled?: boolean; // starts/resumes cleanly on user toggle
  weatherSoundVolume?: number; // 0..1 master weather audio level

  // Rain & Snow Shelter (Tree Canopies, Overhanging Roofs & Character Umbrella)
  rainShelterEnabled?: boolean; // stops precipitation under tree canopies & roofs + muffles sound
  umbrellaShelterEnabled?: boolean; // personal umbrella shelter canopy around active character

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
  rainCharacterDrips: boolean; // raindrops hitting characters: micro-splashes, glistening drips & subtle damp sheen
  rainCharacterIntensity?: number; // 0..1 master strength slider to tone character splashes, drips & wet sheen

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
    cloudType?: StoryCloudTypeId;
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

    volumetricSkyEnabled: true,
    skyQuality: 'auto',
    skyTurbidity: 2.6,
    cloudCoverage: 0.36,
    cloudDevelopment: 0.48,
    cloudStreets: 0.28,
    cloudShelf: 0.0,
    cloudCirrus: 0.22,
    cloudRipples: 0.14,
    cloudStratus: 0.0,
    cloudSpacing: 460,
    cloudVerticalScale: 1.25,
    cloudGreenCast: 0.0,
    rainbowIntensity: 0.0,
    cloudShadowsEnabled: true,

    heroCloudForm: 'none',
    heroCloudLighting: 'analytic',
    heroCloudBearingDeg: 18,
    heroCloudDensity: 1.25,
    heroCloudScale: 1.0,

    squallEnabled: false,
    stormFrontActive: false,
    stormFrontDurationSec: 65,
    stormFrontNonce: 0,

    cloudCinemaSettlePasses: 12,

    weatherSoundEnabled: false,
    weatherSoundVolume: 0.65,

    rainShelterEnabled: true,
    umbrellaShelterEnabled: false,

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
    rainCharacterIntensity: 0.65,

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

/**
 * Translates any of StoryMaker's 16 meteorological & storybook cloud catalog IDs
 * into physically layered AllWeatherJS 3D volumetric cloudscape + optional hero volume settings.
 */
export function mapCloudTypeToAllWeatherPatch(
  cloudTypeId: string
): Partial<UnifiedWeatherConfig> {
  switch (cloudTypeId) {
    case 'pixar':
      return {
        cloudCoverage: 0.52,
        cloudDevelopment: 0.76,
        cloudStreets: 0.22,
        cloudShelf: 0.0,
        cloudCirrus: 0.16,
        cloudRipples: 0.08,
        cloudStratus: 0.0,
        cloudSpacing: 430,
        cloudVerticalScale: 1.45,
        cloudGreenCast: 0.0,
        heroCloudForm: 'congestus',
        heroCloudDensity: 1.35,
        heroCloudScale: 1.05,
      };
    case 'cumulus':
      return {
        cloudCoverage: 0.46,
        cloudDevelopment: 0.62,
        cloudStreets: 0.36,
        cloudShelf: 0.0,
        cloudCirrus: 0.14,
        cloudRipples: 0.1,
        cloudStratus: 0.0,
        cloudSpacing: 480,
        cloudVerticalScale: 1.28,
        cloudGreenCast: 0.0,
        heroCloudForm: 'none',
      };
    case 'cirrus':
      return {
        cloudCoverage: 0.16,
        cloudDevelopment: 0.08,
        cloudStreets: 0.12,
        cloudShelf: 0.0,
        cloudCirrus: 0.92,
        cloudRipples: 0.12,
        cloudStratus: 0.04,
        cloudSpacing: 760,
        cloudVerticalScale: 1.0,
        cloudGreenCast: 0.0,
        heroCloudForm: 'none',
      };
    case 'cirrocumulus':
      return {
        cloudCoverage: 0.28,
        cloudDevelopment: 0.12,
        cloudStreets: 0.24,
        cloudShelf: 0.0,
        cloudCirrus: 0.62,
        cloudRipples: 0.85,
        cloudStratus: 0.05,
        cloudSpacing: 520,
        cloudVerticalScale: 1.0,
        cloudGreenCast: 0.0,
        heroCloudForm: 'none',
      };
    case 'cirrostratus':
      return {
        cloudCoverage: 0.42,
        cloudDevelopment: 0.06,
        cloudStreets: 0.1,
        cloudShelf: 0.0,
        cloudCirrus: 0.86,
        cloudRipples: 0.22,
        cloudStratus: 0.56,
        cloudSpacing: 780,
        cloudVerticalScale: 1.0,
        cloudGreenCast: 0.0,
        heroCloudForm: 'none',
      };
    case 'altocumulus':
      return {
        cloudCoverage: 0.54,
        cloudDevelopment: 0.28,
        cloudStreets: 0.42,
        cloudShelf: 0.0,
        cloudCirrus: 0.22,
        cloudRipples: 0.92,
        cloudStratus: 0.12,
        cloudSpacing: 360,
        cloudVerticalScale: 1.08,
        cloudGreenCast: 0.0,
        heroCloudForm: 'none',
      };
    case 'altostratus':
      return {
        cloudCoverage: 0.76,
        cloudDevelopment: 0.18,
        cloudStreets: 0.14,
        cloudShelf: 0.05,
        cloudCirrus: 0.28,
        cloudRipples: 0.36,
        cloudStratus: 0.78,
        cloudSpacing: 560,
        cloudVerticalScale: 1.05,
        cloudGreenCast: 0.0,
        heroCloudForm: 'none',
      };
    case 'nimbostratus':
      return {
        cloudCoverage: 0.92,
        cloudDevelopment: 0.42,
        cloudStreets: 0.12,
        cloudShelf: 0.42,
        cloudCirrus: 0.08,
        cloudRipples: 0.16,
        cloudStratus: 0.94,
        cloudSpacing: 340,
        cloudVerticalScale: 1.35,
        cloudGreenCast: 0.14,
        heroCloudForm: 'none',
      };
    case 'stratus':
      return {
        cloudCoverage: 0.84,
        cloudDevelopment: 0.12,
        cloudStreets: 0.16,
        cloudShelf: 0.24,
        cloudCirrus: 0.05,
        cloudRipples: 0.14,
        cloudStratus: 0.92,
        cloudSpacing: 420,
        cloudVerticalScale: 1.0,
        cloudGreenCast: 0.0,
        heroCloudForm: 'none',
      };
    case 'stratocumulus':
      return {
        cloudCoverage: 0.68,
        cloudDevelopment: 0.38,
        cloudStreets: 0.68,
        cloudShelf: 0.12,
        cloudCirrus: 0.14,
        cloudRipples: 0.48,
        cloudStratus: 0.32,
        cloudSpacing: 340,
        cloudVerticalScale: 1.15,
        cloudGreenCast: 0.0,
        heroCloudForm: 'none',
      };
    case 'cumulonimbus':
      return {
        cloudCoverage: 0.84,
        cloudDevelopment: 0.96,
        cloudStreets: 0.28,
        cloudShelf: 0.72,
        cloudCirrus: 0.52,
        cloudRipples: 0.18,
        cloudStratus: 0.24,
        cloudSpacing: 520,
        cloudVerticalScale: 2.05,
        cloudGreenCast: 0.28,
        heroCloudForm: 'supercell',
        heroCloudDensity: 1.55,
        heroCloudScale: 1.2,
      };
    case 'lenticular':
      return {
        cloudCoverage: 0.24,
        cloudDevelopment: 0.14,
        cloudStreets: 0.16,
        cloudShelf: 0.0,
        cloudCirrus: 0.34,
        cloudRipples: 0.24,
        cloudStratus: 0.06,
        cloudSpacing: 680,
        cloudVerticalScale: 1.1,
        cloudGreenCast: 0.0,
        heroCloudForm: 'lenticular',
        heroCloudDensity: 1.35,
        heroCloudScale: 1.15,
      };
    case 'mammatus':
      return {
        cloudCoverage: 0.78,
        cloudDevelopment: 0.68,
        cloudStreets: 0.2,
        cloudShelf: 0.46,
        cloudCirrus: 0.26,
        cloudRipples: 0.32,
        cloudStratus: 0.44,
        cloudSpacing: 440,
        cloudVerticalScale: 1.5,
        cloudGreenCast: 0.22,
        heroCloudForm: 'mammatus',
        heroCloudDensity: 1.45,
        heroCloudScale: 1.15,
      };
    case 'asperitas':
      return {
        cloudCoverage: 0.82,
        cloudDevelopment: 0.58,
        cloudStreets: 0.72,
        cloudShelf: 0.62,
        cloudCirrus: 0.18,
        cloudRipples: 0.78,
        cloudStratus: 0.52,
        cloudSpacing: 320,
        cloudVerticalScale: 1.4,
        cloudGreenCast: 0.18,
        heroCloudForm: 'kelvin-helmholtz',
        heroCloudDensity: 1.3,
        heroCloudScale: 1.05,
      };
    case 'volutus':
      return {
        cloudCoverage: 0.56,
        cloudDevelopment: 0.42,
        cloudStreets: 0.88,
        cloudShelf: 0.86,
        cloudCirrus: 0.2,
        cloudRipples: 0.24,
        cloudStratus: 0.18,
        cloudSpacing: 420,
        cloudVerticalScale: 1.35,
        cloudGreenCast: 0.1,
        heroCloudForm: 'kelvin-helmholtz',
        heroCloudDensity: 1.25,
        heroCloudScale: 1.1,
      };
    case 'contrails':
      return {
        cloudCoverage: 0.18,
        cloudDevelopment: 0.12,
        cloudStreets: 0.65,
        cloudShelf: 0.0,
        cloudCirrus: 0.78,
        cloudRipples: 0.08,
        cloudStratus: 0.0,
        cloudSpacing: 840,
        cloudVerticalScale: 1.0,
        cloudGreenCast: 0.0,
        heroCloudForm: 'none',
      };
    default:
      return {
        cloudCoverage: 0.44,
        cloudDevelopment: 0.5,
        cloudStreets: 0.3,
        cloudShelf: 0.0,
        cloudCirrus: 0.2,
        cloudRipples: 0.15,
        cloudStratus: 0.0,
        cloudSpacing: 460,
        cloudVerticalScale: 1.2,
        cloudGreenCast: 0.0,
        heroCloudForm: 'none',
      };
  }
}

export const WEATHER_SEASON_PRESETS: WeatherSeasonPreset[] = [
  // SUMMER
  {
    id: 'summer_clear',
    season: 'summer',
    label: 'Cloudless Summer Day',
    blurb: 'Bright blue sky, wispy high cirrus & gentle breeze',
    patch: {
      timeOfDay: 14.5,
      windStrength: 0.18,
      skyTurbidity: 2.2,
      cloudCoverage: 0.14,
      cloudDevelopment: 0.22,
      cloudStreets: 0.15,
      cloudShelf: 0,
      cloudCirrus: 0.28,
      cloudRipples: 0.06,
      cloudStratus: 0,
      cloudVerticalScale: 1.1,
      cloudGreenCast: 0,
      rainbowIntensity: 0,
      heroCloudForm: 'none',
      squallEnabled: false,
      stormFrontActive: false,
      rainEnabled: false,
      snowEnabled: false,
      hailEnabled: false,
      lightningEnabled: false,
      tornadoEnabled: false,
      fogDensity: 0,
      mistBanks: 0,
    },
    cloudPatch: { cloudType: 'cumulus', cloudDensity: 0.14, stormClouds: false, stormIntensity: 0 },
  },
  {
    id: 'summer_pixar',
    season: 'summer',
    label: 'Pixar Puffy Afternoon',
    blurb: 'Warm golden sun with towering 3D sculpted cumulus',
    patch: {
      timeOfDay: 15.5,
      windStrength: 0.28,
      skyTurbidity: 2.4,
      cloudCoverage: 0.52,
      cloudDevelopment: 0.78,
      cloudStreets: 0.24,
      cloudShelf: 0,
      cloudCirrus: 0.18,
      cloudRipples: 0.08,
      cloudStratus: 0,
      cloudSpacing: 430,
      cloudVerticalScale: 1.48,
      cloudGreenCast: 0,
      rainbowIntensity: 0,
      heroCloudForm: 'congestus',
      heroCloudDensity: 1.35,
      heroCloudScale: 1.05,
      squallEnabled: false,
      stormFrontActive: false,
      rainEnabled: false,
      snowEnabled: false,
      hailEnabled: false,
      lightningEnabled: false,
      tornadoEnabled: false,
      fogDensity: 0.04,
      mistBanks: 0,
    },
    cloudPatch: { cloudType: 'pixar', cloudDensity: 0.54, cloudSeparation: 0.88, cloudSoftness: 0.22, stormClouds: false },
  },
  {
    id: 'summer_sweltering',
    season: 'summer',
    label: 'Sweltering Heat Haze',
    blurb: 'High sun, hazy warm horizon & lazy rippled clouds',
    patch: {
      timeOfDay: 13.0,
      sunShape: 0.78,
      windStrength: 0.08,
      skyTurbidity: 5.8,
      cloudCoverage: 0.26,
      cloudDevelopment: 0.24,
      cloudStreets: 0.1,
      cloudShelf: 0,
      cloudCirrus: 0.35,
      cloudRipples: 0.42,
      cloudStratus: 0.12,
      cloudVerticalScale: 1.05,
      cloudGreenCast: 0,
      rainbowIntensity: 0,
      heroCloudForm: 'none',
      squallEnabled: false,
      stormFrontActive: false,
      rainEnabled: false,
      snowEnabled: false,
      hailEnabled: false,
      lightningEnabled: false,
      tornadoEnabled: false,
      fogDensity: 0.22,
      mistBanks: 0.18,
      mistColor: '#E8D5B7',
    },
    cloudPatch: { cloudType: 'altocumulus', cloudDensity: 0.26, cloudSoftness: 0.75, stormClouds: false },
  },
  {
    id: 'summer_overcast',
    season: 'summer',
    label: 'Overcast Gray Day',
    blurb: 'Soft diffused storybook light & layered stratus deck',
    patch: {
      timeOfDay: 12.5,
      windStrength: 0.34,
      skyTurbidity: 3.8,
      cloudCoverage: 0.86,
      cloudDevelopment: 0.22,
      cloudStreets: 0.28,
      cloudShelf: 0.15,
      cloudCirrus: 0.1,
      cloudRipples: 0.26,
      cloudStratus: 0.88,
      cloudVerticalScale: 1.15,
      cloudGreenCast: 0,
      rainbowIntensity: 0,
      heroCloudForm: 'none',
      squallEnabled: false,
      stormFrontActive: false,
      rainEnabled: false,
      snowEnabled: false,
      hailEnabled: false,
      lightningEnabled: false,
      tornadoEnabled: false,
      fogDensity: 0.24,
      mistBanks: 0.22,
      mistColor: '#B5C0C9',
    },
    cloudPatch: { cloudType: 'stratus', cloudDensity: 0.86, cloudOpacity: 0.96, cloudSoftness: 0.72, stormClouds: false },
  },
  {
    id: 'summer_storm',
    season: 'summer',
    label: 'Summer Thunderstorm',
    blurb: 'Towering thunderhead, heavy rain, gusts & cloud-lit lightning',
    patch: {
      timeOfDay: 16.5,
      windStrength: 0.78,
      windGustiness: 0.75,
      skyTurbidity: 4.2,
      cloudCoverage: 0.88,
      cloudDevelopment: 0.94,
      cloudStreets: 0.34,
      cloudShelf: 0.72,
      cloudCirrus: 0.45,
      cloudRipples: 0.18,
      cloudStratus: 0.38,
      cloudVerticalScale: 2.0,
      cloudGreenCast: 0.24,
      rainbowIntensity: 0,
      heroCloudForm: 'supercell',
      heroCloudDensity: 1.5,
      heroCloudScale: 1.15,
      squallEnabled: true,
      stormFrontActive: false,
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
    cloudPatch: { cloudType: 'cumulonimbus', cloudDensity: 0.88, stormClouds: true, stormIntensity: 0.85 },
  },
  {
    id: 'summer_tornado',
    season: 'summer',
    label: 'Supercell & Tornado',
    blurb: 'Swirling funnel, supercell anvil, hail & driving rain',
    patch: {
      timeOfDay: 17.2,
      windStrength: 0.92,
      windGustiness: 0.9,
      skyTurbidity: 4.8,
      cloudCoverage: 0.94,
      cloudDevelopment: 1.0,
      cloudStreets: 0.4,
      cloudShelf: 0.88,
      cloudCirrus: 0.55,
      cloudRipples: 0.22,
      cloudStratus: 0.46,
      cloudVerticalScale: 2.2,
      cloudGreenCast: 0.42,
      rainbowIntensity: 0,
      heroCloudForm: 'supercell',
      heroCloudDensity: 1.75,
      heroCloudScale: 1.3,
      squallEnabled: true,
      stormFrontActive: false,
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
    cloudPatch: { cloudType: 'cumulonimbus', cloudDensity: 0.94, stormClouds: true, stormIntensity: 0.95 },
  },

  // SPRING
  {
    id: 'spring_morning',
    season: 'spring',
    label: 'Fresh Spring Morning',
    blurb: 'Soft dawn light, wispy cirrus & valley mist banks',
    patch: {
      timeOfDay: 7.5,
      windStrength: 0.2,
      skyTurbidity: 2.4,
      cloudCoverage: 0.38,
      cloudDevelopment: 0.34,
      cloudStreets: 0.2,
      cloudShelf: 0,
      cloudCirrus: 0.48,
      cloudRipples: 0.22,
      cloudStratus: 0.08,
      cloudVerticalScale: 1.15,
      cloudGreenCast: 0,
      rainbowIntensity: 0,
      heroCloudForm: 'none',
      squallEnabled: false,
      stormFrontActive: false,
      rainEnabled: false,
      snowEnabled: false,
      hailEnabled: false,
      lightningEnabled: false,
      tornadoEnabled: false,
      fogDensity: 0.16,
      mistBanks: 0.48,
      mistColor: '#C9E0DC',
    },
    cloudPatch: { cloudType: 'cirrus', cloudDensity: 0.38, stormClouds: false },
  },
  {
    id: 'spring_shower',
    season: 'spring',
    label: 'Gentle Spring Shower',
    blurb: 'Sunlit rain shower, shimmering rainbow & drifting petals',
    patch: {
      timeOfDay: 16.0,
      windStrength: 0.32,
      skyTurbidity: 2.6,
      cloudCoverage: 0.64,
      cloudDevelopment: 0.58,
      cloudStreets: 0.28,
      cloudShelf: 0.12,
      cloudCirrus: 0.24,
      cloudRipples: 0.2,
      cloudStratus: 0.22,
      cloudVerticalScale: 1.35,
      cloudGreenCast: 0,
      rainbowIntensity: 0.85,
      heroCloudForm: 'none',
      squallEnabled: true,
      stormFrontActive: false,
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
    cloudPatch: { cloudType: 'cumulus', cloudDensity: 0.65, stormClouds: false },
  },
  {
    id: 'spring_squall',
    season: 'spring',
    label: 'April Hail Squall',
    blurb: 'Passing storm shelf, bouncing sleet & gusty wind',
    patch: {
      timeOfDay: 15.0,
      windStrength: 0.68,
      windGustiness: 0.72,
      skyTurbidity: 3.4,
      cloudCoverage: 0.8,
      cloudDevelopment: 0.74,
      cloudStreets: 0.58,
      cloudShelf: 0.62,
      cloudCirrus: 0.25,
      cloudRipples: 0.32,
      cloudStratus: 0.35,
      cloudVerticalScale: 1.65,
      cloudGreenCast: 0.14,
      rainbowIntensity: 0.25,
      heroCloudForm: 'none',
      squallEnabled: true,
      stormFrontActive: false,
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
    cloudPatch: { cloudType: 'stratocumulus', cloudDensity: 0.8, stormClouds: true, stormIntensity: 0.6 },
  },

  // AUTUMN
  {
    id: 'autumn_crisp',
    season: 'autumn',
    label: 'Golden Crisp Afternoon',
    blurb: 'Low amber sun, drifting autumn leaves & sculpted sky',
    patch: {
      timeOfDay: 16.4,
      sunShape: 0.55,
      windStrength: 0.38,
      skyTurbidity: 2.5,
      cloudCoverage: 0.48,
      cloudDevelopment: 0.46,
      cloudStreets: 0.44,
      cloudShelf: 0,
      cloudCirrus: 0.42,
      cloudRipples: 0.48,
      cloudStratus: 0.06,
      cloudVerticalScale: 1.25,
      cloudGreenCast: 0,
      rainbowIntensity: 0,
      heroCloudForm: 'none',
      squallEnabled: true,
      stormFrontActive: false,
      rainEnabled: false,
      snowEnabled: false,
      hailEnabled: false,
      lightningEnabled: false,
      tornadoEnabled: false,
      fogDensity: 0.1,
      mistBanks: 0.18,
      mistColor: '#D9B898',
    },
    cloudPatch: { cloudType: 'stratocumulus', cloudDensity: 0.48, stormClouds: false },
  },
  {
    id: 'autumn_mist',
    season: 'autumn',
    label: 'Misty Forest Drizzle',
    blurb: 'Low valley fog, nimbostratus veil & wet glade',
    patch: {
      timeOfDay: 9.2,
      windStrength: 0.26,
      skyTurbidity: 4.5,
      cloudCoverage: 0.86,
      cloudDevelopment: 0.24,
      cloudStreets: 0.16,
      cloudShelf: 0.22,
      cloudCirrus: 0.08,
      cloudRipples: 0.18,
      cloudStratus: 0.86,
      cloudVerticalScale: 1.12,
      cloudGreenCast: 0,
      rainbowIntensity: 0,
      heroCloudForm: 'none',
      squallEnabled: false,
      stormFrontActive: false,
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
    cloudPatch: { cloudType: 'nimbostratus', cloudDensity: 0.82, stormClouds: false },
  },
  {
    id: 'autumn_flurries',
    season: 'autumn',
    label: 'First Autumn Flurries',
    blurb: 'Light melting snowflakes in brisk wind',
    patch: {
      timeOfDay: 15.8,
      windStrength: 0.45,
      skyTurbidity: 3.1,
      cloudCoverage: 0.76,
      cloudDevelopment: 0.36,
      cloudStreets: 0.42,
      cloudShelf: 0.14,
      cloudCirrus: 0.22,
      cloudRipples: 0.34,
      cloudStratus: 0.52,
      cloudVerticalScale: 1.2,
      cloudGreenCast: 0,
      rainbowIntensity: 0,
      heroCloudForm: 'none',
      squallEnabled: true,
      stormFrontActive: false,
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
    cloudPatch: { cloudType: 'stratocumulus', cloudDensity: 0.76, stormClouds: false },
  },

  // WINTER
  {
    id: 'winter_crisp',
    season: 'winter',
    label: 'Crisp Winter Sun',
    blurb: 'Bright low sun, ice-veil cirrostratus & clear cold air',
    patch: {
      timeOfDay: 11.5,
      windStrength: 0.18,
      skyTurbidity: 1.9,
      cloudCoverage: 0.28,
      cloudDevelopment: 0.16,
      cloudStreets: 0.18,
      cloudShelf: 0,
      cloudCirrus: 0.72,
      cloudRipples: 0.24,
      cloudStratus: 0.18,
      cloudVerticalScale: 1.05,
      cloudGreenCast: 0,
      rainbowIntensity: 0,
      heroCloudForm: 'none',
      squallEnabled: false,
      stormFrontActive: false,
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
    cloudPatch: { cloudType: 'cirrostratus', cloudDensity: 0.26, stormClouds: false },
  },
  {
    id: 'winter_snowfall',
    season: 'winter',
    label: 'Pixar Gentle Snowfall',
    blurb: 'Soft snow veil with crystal flakes sticking across the glade',
    patch: {
      timeOfDay: 14.8,
      windStrength: 0.28,
      windGustiness: 0.3,
      skyTurbidity: 3.4,
      cloudCoverage: 0.82,
      cloudDevelopment: 0.3,
      cloudStreets: 0.2,
      cloudShelf: 0.12,
      cloudCirrus: 0.18,
      cloudRipples: 0.2,
      cloudStratus: 0.78,
      cloudVerticalScale: 1.2,
      cloudGreenCast: 0,
      rainbowIntensity: 0,
      heroCloudForm: 'none',
      squallEnabled: false,
      stormFrontActive: false,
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
    cloudPatch: { cloudType: 'nimbostratus', cloudDensity: 0.78, stormClouds: false },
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
      skyTurbidity: 5.2,
      cloudCoverage: 0.96,
      cloudDevelopment: 0.58,
      cloudStreets: 0.48,
      cloudShelf: 0.55,
      cloudCirrus: 0.12,
      cloudRipples: 0.16,
      cloudStratus: 0.92,
      cloudVerticalScale: 1.45,
      cloudGreenCast: 0,
      rainbowIntensity: 0,
      heroCloudForm: 'none',
      squallEnabled: true,
      stormFrontActive: false,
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
