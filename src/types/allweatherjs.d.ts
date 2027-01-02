// Subpath type declarations for allweatherjs v0.3.0.
// The root 'allweatherjs' package uses its official node_modules/allweatherjs/src/index.d.ts directly.

declare module 'allweatherjs/weather' {
  export {
    createWeather,
    nextWeather,
    presets,
    sunPosition,
    type Cloudscape,
    type CloudscapeOptions,
    type ObserverPosition,
    type Point2,
    type Point3,
    type RGB,
    type Season,
    type WeatherController,
    type WeatherControls,
    type WeatherOptions,
    type WeatherPreset,
    type WeatherProfile,
    type WeatherQuality,
    type WeatherState,
  } from 'allweatherjs';
}

declare module 'allweatherjs/precipitation' {
  export {
    createPrecipitation,
    type GroundAt,
    type PrecipitationOptics,
    type PrecipitationOptions,
    type PrecipitationReceiver,
    type PrecipitationStats,
  } from 'allweatherjs';
}

declare module 'allweatherjs/lightning' {
  export { createLightning } from 'allweatherjs';
}

declare module 'allweatherjs/directed-strikes' {
  export {
    createDirectedStrikes,
    createStrikeTimeline,
    type StrikeBranch,
    type StrikeChannel,
    type StrikeClosestPoint,
    type StrikeDefinition,
    type StrikeEvent,
    type StrikeLight,
    type StrikePath,
    type StrikeTimeline,
  } from 'allweatherjs';
}

declare module 'allweatherjs/mist' {
  export { createMistBanks } from 'allweatherjs';
}

declare module 'allweatherjs/squall' {
  export {
    createSquall,
    type SquallController,
    type SquallRenderer,
  } from 'allweatherjs';
}

declare module 'allweatherjs/storm-front' {
  export {
    createStormFront,
    stormBendGLSL,
    stormFieldGLSL,
    writeStormUniforms,
    type StormFront,
    type StormFrontOptions,
    type StormFrontSample,
  } from 'allweatherjs';
}

declare module 'allweatherjs/tornado' {
  export {
    createTornado,
    type TornadoOptions,
    type VortexLifeInput,
    type VortexLifeKey,
    type VortexModel,
    type VortexState,
    type VortexWind,
  } from 'allweatherjs';
}

declare module 'allweatherjs/shadow-gpu' {
  import type { CloudShadowUniforms } from 'allweatherjs';
  export function createCloudShadow(
    shadowUniforms: CloudShadowUniforms
  ): (world?: unknown) => unknown;
}

declare module 'allweatherjs/air-gpu' {
  export function createAirVolume(airUniforms: { airVolume: { value: unknown } }): {
    sample: (distance: unknown, elevation: unknown, azimuth: unknown) => unknown;
    apply: (color: unknown, distance: unknown, elevation: unknown, azimuth: unknown) => unknown;
  };
}

declare module 'allweatherjs/sound' {
  export {
    createWeatherSound,
    type WeatherSound,
    type WeatherSoundControls,
    type WeatherSoundFlash,
    type WeatherSoundOptions,
  } from 'allweatherjs';
}

