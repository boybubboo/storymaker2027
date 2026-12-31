import * as THREE from 'three';
import type { WaterMakerConfig } from '../../types/maker';

/**
 * WateryJS-inspired procedural optical microstructure & presets.
 *
 * Synthesizes two seamless, tileable RGBA DataTextures once (lazily cached):
 * 1. `waterGrain` (256x256):
 *    - R, G: Periodic FFT broadband capillary-wave slopes (dH/dx, dH/dz) packed into [0..1]
 *    - B:    Anisotropic organic foam density field (replaces vector sine bands)
 *    - A:    Variable-sized draining bubble pores with raised capillary meniscus rims
 * 2. `foamCaps` (256x256):
 *    - R:    Multi-scale bubble-cap openness / lacy froth mask
 *    - G:    Sunlit directional bubble rim highlight
 *    - B:    Shadowed bubble underside occlusion
 *    - A:    Bubble coverage density
 *
 * Inspired by WateryJS (https://github.com/maxliebscher/WateryJS) and adapted for
 * Three.js WebGPU/WebGL2 TSL materials.
 */

export type WateryOpticalPresetId =
  | 'woodlandBrook'
  | 'forestPond'
  | 'turquoiseLagoon'
  | 'peatMoor'
  | 'glacialTarn'
  | 'oceanSwell'
  | 'rapids'
  | 'waterfallPool'
  | 'spillway'
  | 'underLilies'
  | 'rainyPool'
  | 'coastalSurf'
  | 'sunnyBeach'
  | 'mangroveShallows'
  | 'iceEdge'
  | 'iciclesPool'
  | 'glacierSheet'
  | 'packIce'
  | 'frozenFalls';

export interface WateryOpticalPreset {
  id: WateryOpticalPresetId;
  label: string;
  tagline: string;
  swatchShallow: string;
  swatchDeep: string;
  patch: Partial<WaterMakerConfig>;
}

/**
 * Physically calibrated optical presets adapted from WateryJS (`src/presets.js`)
 * with Gruffalo-grade storybook woodland color harmony.
 */
export const WATERY_OPTICAL_PRESETS: WateryOpticalPreset[] = [
  {
    id: 'woodlandBrook',
    label: 'Woodland Brook',
    tagline: 'Clear babbling forest stream with crisp bed caustics & lacy stone froth',
    swatchShallow: '#4FA7A2',
    swatchDeep: '#123A3E',
    patch: {
      wateryPresetId: 'woodlandBrook',
      waterColor: '#4FA7A2',
      deepColor: '#123A3E',
      clarity: 0.86,
      murkiness: 0.14,
      opacity: 0.82,
      shoreFade: 0.34,
      causticStrength: 1.05,
      refractionStrength: 0.78,
      surfaceStyle: 'flowing',
      windRipple: 0.62,
      rippleScale: 1.08,
      waveSpeed: 0.92,
      flowSpeed: 1.25,
      surfaceReflection: 0.74,
      foliageReflection: 0.42,
      sunGlint: 1.05,
      foamAmount: 0.66,
      foamBreakup: 0.72,
      rainRipples: 0.0,
      swampMist: false,
      iceFreeze: 0,
      icePackMode: 'sheet',
      iceFracture: 0.2,
      iceSnowRim: 0,
      underwaterLightRays: 0.45,
      underwaterFogDensity: 0.2,
      underwaterTint: '#16464A',
    },
  },
  {
    id: 'rapids',
    label: 'Whitewater Rapids',
    tagline: 'Churning aerated whitewater froth over river boulders',
    swatchShallow: '#43B4B8',
    swatchDeep: '#144B57',
    patch: {
      wateryPresetId: 'rapids',
      waterColor: '#43B4B8',
      deepColor: '#144B57',
      clarity: 0.76,
      murkiness: 0.12,
      opacity: 0.85,
      shoreFade: 0.28,
      causticStrength: 0.95,
      refractionStrength: 0.9,
      surfaceStyle: 'rapids',
      windRipple: 1.32,
      rippleScale: 1.35,
      waveSpeed: 1.85,
      flowSpeed: 2.55,
      surfaceReflection: 0.8,
      foliageReflection: 0.26,
      sunGlint: 1.22,
      foamAmount: 1.38,
      foamBreakup: 0.54,
      rainRipples: 0.0,
      swampMist: false,
      iceFreeze: 0,
      icePackMode: 'sheet',
      iceFracture: 0.2,
      iceSnowRim: 0,
      underwaterLightRays: 0.35,
      underwaterFogDensity: 0.22,
      underwaterTint: '#134955',
    },
  },
  {
    id: 'waterfallPool',
    label: 'Waterfall Plunge',
    tagline: 'Deep emerald plunge basin ringed by frothy mist ripples',
    swatchShallow: '#40AEAB',
    swatchDeep: '#0B3644',
    patch: {
      wateryPresetId: 'waterfallPool',
      waterColor: '#40AEAB',
      deepColor: '#0B3644',
      clarity: 0.8,
      murkiness: 0.18,
      opacity: 0.84,
      shoreFade: 0.32,
      causticStrength: 1.1,
      refractionStrength: 0.88,
      surfaceStyle: 'rapids',
      windRipple: 1.05,
      rippleScale: 1.2,
      waveSpeed: 1.48,
      flowSpeed: 1.65,
      surfaceReflection: 0.82,
      foliageReflection: 0.4,
      sunGlint: 1.18,
      foamAmount: 1.26,
      foamBreakup: 0.58,
      rainRipples: 0.15,
      swampMist: false,
      iceFreeze: 0,
      icePackMode: 'sheet',
      iceFracture: 0.15,
      iceSnowRim: 0,
      underwaterLightRays: 0.65,
      underwaterFogDensity: 0.26,
      underwaterTint: '#0D3B49',
    },
  },
  {
    id: 'spillway',
    label: 'Spillway Chute',
    tagline: 'Fast glass-sheeted weir flow with crisp parallel streaks',
    swatchShallow: '#4EAEC0',
    swatchDeep: '#103D54',
    patch: {
      wateryPresetId: 'spillway',
      waterColor: '#4EAEC0',
      deepColor: '#103D54',
      clarity: 0.88,
      murkiness: 0.1,
      opacity: 0.82,
      shoreFade: 0.24,
      causticStrength: 1.15,
      refractionStrength: 0.96,
      surfaceStyle: 'spillway',
      windRipple: 0.82,
      rippleScale: 1.42,
      waveSpeed: 1.95,
      flowSpeed: 2.8,
      surfaceReflection: 0.92,
      foliageReflection: 0.22,
      sunGlint: 1.38,
      foamAmount: 1.18,
      foamBreakup: 0.48,
      rainRipples: 0.0,
      swampMist: false,
      iceFreeze: 0,
      icePackMode: 'sheet',
      iceFracture: 0.1,
      iceSnowRim: 0,
      underwaterLightRays: 0.5,
      underwaterFogDensity: 0.18,
      underwaterTint: '#114157',
    },
  },
  {
    id: 'forestPond',
    label: 'Forest Pond',
    tagline: 'Tranquil glade pool with mossy reflections & soft feathering edges',
    swatchShallow: '#4C8B74',
    swatchDeep: '#152F27',
    patch: {
      wateryPresetId: 'forestPond',
      waterColor: '#4C8B74',
      deepColor: '#152F27',
      clarity: 0.68,
      murkiness: 0.34,
      opacity: 0.86,
      shoreFade: 0.44,
      causticStrength: 0.65,
      refractionStrength: 0.58,
      surfaceStyle: 'glassy',
      windRipple: 0.28,
      rippleScale: 0.92,
      waveSpeed: 0.42,
      flowSpeed: 0.08,
      surfaceReflection: 0.86,
      foliageReflection: 0.64,
      sunGlint: 0.85,
      foamAmount: 0.24,
      foamBreakup: 0.78,
      rainRipples: 0.0,
      swampMist: false,
      iceFreeze: 0,
      icePackMode: 'sheet',
      iceFracture: 0.15,
      iceSnowRim: 0,
      underwaterLightRays: 0.4,
      underwaterFogDensity: 0.35,
      underwaterTint: '#153129',
    },
  },
  {
    id: 'underLilies',
    label: 'Under Lilies',
    tagline: 'Dappled jade sub-surface sunbeams drifting beneath floating pads',
    swatchShallow: '#4D9B7E',
    swatchDeep: '#0D2926',
    patch: {
      wateryPresetId: 'underLilies',
      waterColor: '#4D9B7E',
      deepColor: '#0D2926',
      clarity: 0.84,
      murkiness: 0.22,
      opacity: 0.74,
      shoreFade: 0.46,
      causticStrength: 1.24,
      refractionStrength: 0.7,
      surfaceStyle: 'glassy',
      windRipple: 0.22,
      rippleScale: 0.86,
      waveSpeed: 0.34,
      flowSpeed: 0.06,
      surfaceReflection: 0.68,
      foliageReflection: 0.88,
      sunGlint: 0.76,
      foamAmount: 0.12,
      foamBreakup: 0.85,
      rainRipples: 0.0,
      swampMist: false,
      iceFreeze: 0,
      icePackMode: 'sheet',
      iceFracture: 0.1,
      iceSnowRim: 0,
      underwaterLightRays: 1.25,
      underwaterFogDensity: 0.24,
      underwaterTint: '#184A3E',
    },
  },
  {
    id: 'rainyPool',
    label: 'Rainy Pool',
    tagline: 'Active raindrop ring interference across dark slate-teal water',
    swatchShallow: '#467E8A',
    swatchDeep: '#122733',
    patch: {
      wateryPresetId: 'rainyPool',
      waterColor: '#467E8A',
      deepColor: '#122733',
      clarity: 0.62,
      murkiness: 0.38,
      opacity: 0.88,
      shoreFade: 0.4,
      causticStrength: 0.38,
      refractionStrength: 0.64,
      surfaceStyle: 'rippling',
      windRipple: 0.66,
      rippleScale: 1.15,
      waveSpeed: 0.74,
      flowSpeed: 0.14,
      surfaceReflection: 0.92,
      foliageReflection: 0.48,
      sunGlint: 0.65,
      foamAmount: 0.34,
      foamBreakup: 0.74,
      rainRipples: 0.92,
      swampMist: false,
      iceFreeze: 0,
      icePackMode: 'sheet',
      iceFracture: 0.1,
      iceSnowRim: 0,
      underwaterLightRays: 0.2,
      underwaterFogDensity: 0.42,
      underwaterTint: '#142B36',
    },
  },
  {
    id: 'turquoiseLagoon',
    label: 'Lagoon',
    tagline: 'Luminous shallow turquoise fading into clear sunlit sapphire depth',
    swatchShallow: '#3CC2C9',
    swatchDeep: '#0B496E',
    patch: {
      wateryPresetId: 'turquoiseLagoon',
      waterColor: '#3CC2C9',
      deepColor: '#0B496E',
      clarity: 0.94,
      murkiness: 0.06,
      opacity: 0.78,
      shoreFade: 0.36,
      causticStrength: 1.32,
      refractionStrength: 0.92,
      surfaceStyle: 'rippling',
      windRipple: 0.48,
      rippleScale: 1.0,
      waveSpeed: 0.66,
      flowSpeed: 0.22,
      surfaceReflection: 0.78,
      foliageReflection: 0.22,
      sunGlint: 1.25,
      foamAmount: 0.48,
      foamBreakup: 0.68,
      rainRipples: 0.0,
      swampMist: false,
      iceFreeze: 0,
      icePackMode: 'sheet',
      iceFracture: 0.1,
      iceSnowRim: 0,
      underwaterLightRays: 1.05,
      underwaterFogDensity: 0.14,
      underwaterTint: '#0D5578',
    },
  },
  {
    id: 'sunnyBeach',
    label: 'Sunny Beach',
    tagline: 'Warm sunlit sandbar shallows with lacy receding shore foam',
    swatchShallow: '#4AD0CE',
    swatchDeep: '#0F5C82',
    patch: {
      wateryPresetId: 'sunnyBeach',
      waterColor: '#4AD0CE',
      deepColor: '#0F5C82',
      clarity: 0.96,
      murkiness: 0.05,
      opacity: 0.76,
      shoreFade: 0.52,
      causticStrength: 1.4,
      refractionStrength: 0.86,
      surfaceStyle: 'rippling',
      windRipple: 0.54,
      rippleScale: 0.94,
      waveSpeed: 0.86,
      flowSpeed: 0.38,
      surfaceReflection: 0.82,
      foliageReflection: 0.1,
      sunGlint: 1.38,
      foamAmount: 0.92,
      foamBreakup: 0.72,
      rainRipples: 0.0,
      swampMist: false,
      iceFreeze: 0,
      icePackMode: 'sheet',
      iceFracture: 0.1,
      iceSnowRim: 0,
      underwaterLightRays: 0.95,
      underwaterFogDensity: 0.12,
      underwaterTint: '#116388',
    },
  },
  {
    id: 'coastalSurf',
    label: 'Coastal Surf',
    tagline: 'Rolling shorebreak crests with airy lacy sea-foam trails',
    swatchShallow: '#38A8BF',
    swatchDeep: '#0B3B63',
    patch: {
      wateryPresetId: 'coastalSurf',
      waterColor: '#38A8BF',
      deepColor: '#0B3B63',
      clarity: 0.72,
      murkiness: 0.18,
      opacity: 0.87,
      shoreFade: 0.58,
      causticStrength: 0.88,
      refractionStrength: 0.92,
      surfaceStyle: 'oceanSwell',
      windRipple: 1.18,
      rippleScale: 0.9,
      waveSpeed: 1.42,
      flowSpeed: 0.84,
      surfaceReflection: 0.88,
      foliageReflection: 0.1,
      sunGlint: 1.34,
      foamAmount: 1.35,
      foamBreakup: 0.56,
      rainRipples: 0.0,
      swampMist: false,
      iceFreeze: 0,
      icePackMode: 'sheet',
      iceFracture: 0.1,
      iceSnowRim: 0,
      underwaterLightRays: 0.58,
      underwaterFogDensity: 0.24,
      underwaterTint: '#0C416A',
    },
  },
  {
    id: 'mangroveShallows',
    label: 'Mangroves',
    tagline: 'Warm tea-olive tidal shallows threaded between roots',
    swatchShallow: '#5E8A6E',
    swatchDeep: '#1A342B',
    patch: {
      wateryPresetId: 'mangroveShallows',
      waterColor: '#5E8A6E',
      deepColor: '#1A342B',
      clarity: 0.56,
      murkiness: 0.44,
      opacity: 0.88,
      shoreFade: 0.5,
      causticStrength: 0.54,
      refractionStrength: 0.52,
      surfaceStyle: 'glassy',
      windRipple: 0.26,
      rippleScale: 0.84,
      waveSpeed: 0.36,
      flowSpeed: 0.16,
      surfaceReflection: 0.82,
      foliageReflection: 0.78,
      sunGlint: 0.84,
      foamAmount: 0.22,
      foamBreakup: 0.8,
      rainRipples: 0.0,
      swampMist: false,
      iceFreeze: 0,
      icePackMode: 'sheet',
      iceFracture: 0.1,
      iceSnowRim: 0,
      underwaterLightRays: 0.62,
      underwaterFogDensity: 0.38,
      underwaterTint: '#1D392E',
    },
  },
  {
    id: 'peatMoor',
    label: 'Peat Moor',
    tagline: 'Atmospheric amber-tannin woodland bog with velvety dark sheen',
    swatchShallow: '#6E633D',
    swatchDeep: '#1E2316',
    patch: {
      wateryPresetId: 'peatMoor',
      waterColor: '#6E633D',
      deepColor: '#1E2316',
      clarity: 0.26,
      murkiness: 0.78,
      opacity: 0.93,
      shoreFade: 0.48,
      causticStrength: 0.16,
      refractionStrength: 0.32,
      surfaceStyle: 'murkySwamp',
      windRipple: 0.2,
      rippleScale: 0.85,
      waveSpeed: 0.28,
      flowSpeed: 0.05,
      surfaceReflection: 0.72,
      foliageReflection: 0.56,
      sunGlint: 0.68,
      foamAmount: 0.18,
      foamBreakup: 0.82,
      rainRipples: 0.0,
      swampMist: true,
      iceFreeze: 0,
      icePackMode: 'sheet',
      iceFracture: 0.1,
      iceSnowRim: 0,
      underwaterLightRays: 0.12,
      underwaterFogDensity: 0.72,
      underwaterTint: '#222618',
    },
  },
  {
    id: 'glacialTarn',
    label: 'Glacial Tarn',
    tagline: 'Crisp mountain snowmelt pool with cool mineral glow & diamond glints',
    swatchShallow: '#68B7C7',
    swatchDeep: '#14334C',
    patch: {
      wateryPresetId: 'glacialTarn',
      waterColor: '#68B7C7',
      deepColor: '#14334C',
      clarity: 0.82,
      murkiness: 0.22,
      opacity: 0.84,
      shoreFade: 0.3,
      causticStrength: 0.88,
      refractionStrength: 0.72,
      surfaceStyle: 'rippling',
      windRipple: 0.36,
      rippleScale: 1.22,
      waveSpeed: 0.54,
      flowSpeed: 0.18,
      surfaceReflection: 0.94,
      foliageReflection: 0.24,
      sunGlint: 1.35,
      foamAmount: 0.34,
      foamBreakup: 0.74,
      rainRipples: 0.0,
      swampMist: false,
      iceFreeze: 0,
      icePackMode: 'edge',
      iceFracture: 0.32,
      iceSnowRim: 0.28,
      underwaterLightRays: 0.6,
      underwaterFogDensity: 0.22,
      underwaterTint: '#163B57',
    },
  },
  {
    id: 'oceanSwell',
    label: 'Ocean Swell',
    tagline: 'Deep coastal teal-blue chop with frothy whitecap webs & bright sparkle',
    swatchShallow: '#28859E',
    swatchDeep: '#092442',
    patch: {
      wateryPresetId: 'oceanSwell',
      waterColor: '#28859E',
      deepColor: '#092442',
      clarity: 0.64,
      murkiness: 0.26,
      opacity: 0.9,
      shoreFade: 0.56,
      causticStrength: 0.76,
      refractionStrength: 0.85,
      surfaceStyle: 'oceanSwell',
      windRipple: 1.05,
      rippleScale: 0.88,
      waveSpeed: 1.18,
      flowSpeed: 0.58,
      surfaceReflection: 0.88,
      foliageReflection: 0.14,
      sunGlint: 1.3,
      foamAmount: 0.98,
      foamBreakup: 0.62,
      rainRipples: 0.0,
      swampMist: false,
      iceFreeze: 0,
      icePackMode: 'sheet',
      iceFracture: 0.1,
      iceSnowRim: 0,
      underwaterLightRays: 0.55,
      underwaterFogDensity: 0.3,
      underwaterTint: '#0A2C4C',
    },
  },
  {
    id: 'iceEdge',
    label: 'Ice Edge',
    tagline: 'Crystalline frost shelves encroaching from cold banks into open water',
    swatchShallow: '#8EC9DC',
    swatchDeep: '#13314A',
    patch: {
      wateryPresetId: 'iceEdge',
      waterColor: '#77BACE',
      deepColor: '#13314A',
      clarity: 0.78,
      murkiness: 0.16,
      opacity: 0.88,
      shoreFade: 0.28,
      causticStrength: 0.62,
      refractionStrength: 0.64,
      surfaceStyle: 'icy',
      windRipple: 0.24,
      rippleScale: 1.18,
      waveSpeed: 0.38,
      flowSpeed: 0.22,
      surfaceReflection: 0.96,
      foliageReflection: 0.18,
      sunGlint: 1.42,
      foamAmount: 0.28,
      foamBreakup: 0.72,
      rainRipples: 0.0,
      swampMist: false,
      iceFreeze: 0.62,
      icePackMode: 'edge',
      iceFracture: 0.48,
      iceSnowRim: 0.68,
      underwaterLightRays: 0.48,
      underwaterFogDensity: 0.24,
      underwaterTint: '#173A57',
    },
  },
  {
    id: 'iciclesPool',
    label: 'Icicles & Frost',
    tagline: 'Mirror-cold glacial basin with frosted banks and sparkling rime',
    swatchShallow: '#9AD4E8',
    swatchDeep: '#173B59',
    patch: {
      wateryPresetId: 'iciclesPool',
      waterColor: '#88C8DC',
      deepColor: '#173B59',
      clarity: 0.86,
      murkiness: 0.1,
      opacity: 0.89,
      shoreFade: 0.24,
      causticStrength: 0.72,
      refractionStrength: 0.68,
      surfaceStyle: 'icy',
      windRipple: 0.16,
      rippleScale: 1.32,
      waveSpeed: 0.24,
      flowSpeed: 0.12,
      surfaceReflection: 1.04,
      foliageReflection: 0.14,
      sunGlint: 1.56,
      foamAmount: 0.22,
      foamBreakup: 0.8,
      rainRipples: 0.0,
      swampMist: false,
      iceFreeze: 0.48,
      icePackMode: 'edge',
      iceFracture: 0.62,
      iceSnowRim: 0.85,
      underwaterLightRays: 0.56,
      underwaterFogDensity: 0.2,
      underwaterTint: '#1B4463',
    },
  },
  {
    id: 'glacierSheet',
    label: 'Glacier Sheet',
    tagline: 'Solid blue-white frozen surface laced with crystal fracture veins',
    swatchShallow: '#BEE7F4',
    swatchDeep: '#356C8F',
    patch: {
      wateryPresetId: 'glacierSheet',
      waterColor: '#A9DCF0',
      deepColor: '#2E6285',
      clarity: 0.48,
      murkiness: 0.28,
      opacity: 0.96,
      shoreFade: 0.2,
      causticStrength: 0.24,
      refractionStrength: 0.3,
      surfaceStyle: 'icy',
      windRipple: 0.08,
      rippleScale: 1.4,
      waveSpeed: 0.08,
      flowSpeed: 0.02,
      surfaceReflection: 1.08,
      foliageReflection: 0.1,
      sunGlint: 1.62,
      foamAmount: 0.14,
      foamBreakup: 0.85,
      rainRipples: 0.0,
      swampMist: false,
      iceFreeze: 0.98,
      icePackMode: 'sheet',
      iceFracture: 0.72,
      iceSnowRim: 0.92,
      underwaterLightRays: 0.22,
      underwaterFogDensity: 0.3,
      underwaterTint: '#2E6285',
    },
  },
  {
    id: 'packIce',
    label: 'Pack Ice Floes',
    tagline: 'Fractured drifting ice plates bobbing in dark frigid current',
    swatchShallow: '#B4DFEE',
    swatchDeep: '#0D2940',
    patch: {
      wateryPresetId: 'packIce',
      waterColor: '#6EB4C9',
      deepColor: '#0D2940',
      clarity: 0.68,
      murkiness: 0.22,
      opacity: 0.92,
      shoreFade: 0.3,
      causticStrength: 0.45,
      refractionStrength: 0.56,
      surfaceStyle: 'icy',
      windRipple: 0.44,
      rippleScale: 1.1,
      waveSpeed: 0.55,
      flowSpeed: 0.35,
      surfaceReflection: 0.98,
      foliageReflection: 0.12,
      sunGlint: 1.48,
      foamAmount: 0.44,
      foamBreakup: 0.68,
      rainRipples: 0.0,
      swampMist: false,
      iceFreeze: 0.78,
      icePackMode: 'packIce',
      iceFracture: 0.88,
      iceSnowRim: 0.74,
      underwaterLightRays: 0.35,
      underwaterFogDensity: 0.28,
      underwaterTint: '#11334E',
    },
  },
  {
    id: 'frozenFalls',
    label: 'Frozen Falls',
    tagline: 'Glacial plunge basin beneath frozen cascades & ice-rimmed pools',
    swatchShallow: '#AEE1F2',
    swatchDeep: '#1B496B',
    patch: {
      wateryPresetId: 'frozenFalls',
      waterColor: '#8ED0E4',
      deepColor: '#1B496B',
      clarity: 0.74,
      murkiness: 0.16,
      opacity: 0.92,
      shoreFade: 0.26,
      causticStrength: 0.58,
      refractionStrength: 0.52,
      surfaceStyle: 'icy',
      windRipple: 0.28,
      rippleScale: 1.28,
      waveSpeed: 0.45,
      flowSpeed: 0.42,
      surfaceReflection: 1.05,
      foliageReflection: 0.12,
      sunGlint: 1.54,
      foamAmount: 0.56,
      foamBreakup: 0.72,
      rainRipples: 0.0,
      swampMist: false,
      iceFreeze: 0.82,
      icePackMode: 'edge',
      iceFracture: 0.68,
      iceSnowRim: 0.96,
      underwaterLightRays: 0.42,
      underwaterFogDensity: 0.24,
      underwaterTint: '#1D4D70',
    },
  },
];

// --- Deterministic PRNG (Mulberry32) ---
function createRng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function gaussianRand(rng: () => number): number {
  const u1 = Math.max(1e-7, rng());
  const u2 = rng();
  return Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
}

// --- In-place Radix-2 1D & 2D Inverse FFT (power-of-two N) ---
function fft1dInPlace(re: Float32Array, im: Float32Array, inverse: boolean): void {
  const n = re.length;
  // Bit-reversal permutation
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) {
      let tmp = re[i];
      re[i] = re[j];
      re[j] = tmp;
      tmp = im[i];
      im[i] = im[j];
      im[j] = tmp;
    }
  }

  const sign = inverse ? 1 : -1;
  for (let len = 2; len <= n; len <<= 1) {
    const half = len >> 1;
    const ang = (sign * 2 * Math.PI) / len;
    const wCos = Math.cos(ang);
    const wSin = Math.sin(ang);
    for (let i = 0; i < n; i += len) {
      let curRe = 1;
      let curIm = 0;
      for (let j = 0; j < half; j++) {
        const uRe = re[i + j];
        const uIm = im[i + j];
        const vRe = re[i + j + half] * curRe - im[i + j + half] * curIm;
        const vIm = re[i + j + half] * curIm + im[i + j + half] * curRe;
        re[i + j] = uRe + vRe;
        im[i + j] = uIm + vIm;
        re[i + j + half] = uRe - vRe;
        im[i + j + half] = uIm - vIm;
        const nextRe = curRe * wCos - curIm * wSin;
        curIm = curRe * wSin + curIm * wCos;
        curRe = nextRe;
      }
    }
  }

  if (inverse) {
    const invN = 1 / n;
    for (let i = 0; i < n; i++) {
      re[i] *= invN;
      im[i] *= invN;
    }
  }
}

function ifft2d(re: Float32Array, im: Float32Array, n: number): void {
  const rowRe = new Float32Array(n);
  const rowIm = new Float32Array(n);
  // Rows
  for (let y = 0; y < n; y++) {
    const off = y * n;
    for (let x = 0; x < n; x++) {
      rowRe[x] = re[off + x];
      rowIm[x] = im[off + x];
    }
    fft1dInPlace(rowRe, rowIm, true);
    for (let x = 0; x < n; x++) {
      re[off + x] = rowRe[x];
      im[off + x] = rowIm[x];
    }
  }
  // Columns
  for (let x = 0; x < n; x++) {
    for (let y = 0; y < n; y++) {
      rowRe[y] = re[y * n + x];
      rowIm[y] = im[y * n + x];
    }
    fft1dInPlace(rowRe, rowIm, true);
    for (let y = 0; y < n; y++) {
      re[y * n + x] = rowRe[y];
      im[y * n + x] = rowIm[y];
    }
  }
}

function normalizeField(arr: Float32Array): { min: number; max: number; std: number } {
  let sum = 0;
  for (let i = 0; i < arr.length; i++) sum += arr[i];
  const mean = sum / arr.length;
  let sq = 0;
  let min = Infinity;
  let max = -Infinity;
  for (let i = 0; i < arr.length; i++) {
    const v = arr[i] - mean;
    arr[i] = v;
    sq += v * v;
    if (v < min) min = v;
    if (v > max) max = v;
  }
  return { min, max, std: Math.sqrt(sq / arr.length) || 1 };
}

/**
 * Generates WateryJS's periodic capillary-slope & foam-pore grain DataTexture.
 * RG = seamless capillary wave slope (dH/dx, dH/dz),
 * B  = organic broadband foam density,
 * A  = variable-sized draining clear bubble pores with raised capillary rims.
 */
function buildWateryGrainTexture(size = 256, seed = 6138): THREE.DataTexture {
  const count = size * size;
  const rng = createRng(seed);

  // 1. Periodic broadband capillary height spectrum -> analytic dx/dz slope spectra
  const dxRe = new Float32Array(count);
  const dxIm = new Float32Array(count);
  const dzRe = new Float32Array(count);
  const dzIm = new Float32Array(count);
  const foamRe = new Float32Array(count);
  const foamIm = new Float32Array(count);

  const half = size >> 1;
  for (let iy = 0; iy < size; iy++) {
    const ky = iy <= half ? iy : iy - size;
    for (let ix = 0; ix < size; ix++) {
      const kx = ix <= half ? ix : ix - size;
      const k2 = kx * kx + ky * ky;
      if (k2 === 0) continue;
      const k = Math.sqrt(k2);
      const idx = iy * size + ix;

      // WateryJS capillary wave spectrum: crisp mid-high facets with natural facet edges
      const envLow = 1 - Math.exp(-k2 / 12);
      const envHigh = Math.exp(-k2 / (half * half * 0.46));
      const amp = (envLow * envHigh) / Math.pow(k, 1.48);
      const aRe = gaussianRand(rng) * amp;
      const aIm = gaussianRand(rng) * amp;

      dxRe[idx] = -kx * aIm;
      dxIm[idx] = kx * aRe;
      dzRe[idx] = -ky * aIm;
      dzIm[idx] = ky * aRe;

      // Anisotropic stretched organic foam cloud spectrum (matches WateryJS stretched foam pockets)
      const kFoam = Math.sqrt(kx * kx * 0.68 + ky * ky * 1.42);
      const foamAmp =
        ((1 - Math.exp(-(kFoam * kFoam) / 5.5)) * Math.exp(-(kFoam * kFoam) / (half * half * 0.18))) /
        Math.pow(Math.max(1, kFoam), 1.35);
      foamRe[idx] = gaussianRand(rng) * foamAmp;
      foamIm[idx] = gaussianRand(rng) * foamAmp;
    }
  }

  ifft2d(dxRe, dxIm, size);
  ifft2d(dzRe, dzIm, size);
  ifft2d(foamRe, foamIm, size);

  const dxStats = normalizeField(dxRe);
  const dzStats = normalizeField(dzRe);
  const foamStats = normalizeField(foamRe);
  // Crisp WateryJS slope gain so capillary ripples catch specular sparkles clearly
  const slopeNorm = Math.max(dxStats.std, dzStats.std) * 2.42;

  // 2. WateryJS `makeWaterGrain`: power-law draining bubble pores with crisp capillary meniscus rims
  const pores = new Float32Array(count);
  pores.fill(0.68);

  const poreCount = 195;
  for (let p = 0; p < poreCount; p++) {
    const cx = rng() * size;
    const cy = rng() * size;
    // Skewed power-law size curve: many tiny draining pores + distinct medium & large clear bubble windows
    const u = rng();
    const radius = 1.65 + 2.8 * Math.pow(u, 3) + 14.5 * Math.pow(u, 11);
    const rimRadius = radius * 1.32;
    const rMax = Math.ceil(rimRadius + 1);

    for (let dy = -rMax; dy <= rMax; dy++) {
      const py = ((Math.floor(cy) + dy) % size + size) % size;
      const fdy = py - cy;
      const wdy = fdy > half ? fdy - size : fdy < -half ? fdy + size : fdy;
      for (let dx = -rMax; dx <= rMax; dx++) {
        const px = ((Math.floor(cx) + dx) % size + size) % size;
        const fdx = px - cx;
        const wdx = fdx > half ? fdx - size : fdx < -half ? fdx + size : fdx;
        const dist = Math.hypot(wdx, wdy);
        if (dist > rimRadius) continue;

        const idx = py * size + px;
        if (dist < radius) {
          const t = dist / radius;
          const carve = t * t * t;
          pores[idx] = Math.min(pores[idx], 0.02 + carve * 0.54);
        } else {
          const t = (dist - radius) / (rimRadius - radius);
          const rim = Math.sin(t * Math.PI);
          pores[idx] = Math.min(1.0, pores[idx] + rim * 0.28);
        }
      }
    }
  }

  const rgba = new Uint8Array(count * 4);
  for (let i = 0; i < count; i++) {
    const sx = Math.max(-1, Math.min(1, dxRe[i] / slopeNorm));
    const sz = Math.max(-1, Math.min(1, dzRe[i] / slopeNorm));
    const foamN = 1 / (1 + Math.exp(-(foamRe[i] / (foamStats.std * 1.05))));
    const microGrit = Math.min(1, Math.hypot(sx, sz) * 0.36);
    const foamVal = Math.max(0, Math.min(1, foamN * 0.86 + microGrit * 0.14));

    rgba[i * 4 + 0] = Math.round((sx * 0.5 + 0.5) * 255);
    rgba[i * 4 + 1] = Math.round((sz * 0.5 + 0.5) * 255);
    rgba[i * 4 + 2] = Math.round(foamVal * 255);
    rgba[i * 4 + 3] = Math.round(Math.max(0, Math.min(1, pores[i])) * 255);
  }

  const tex = new THREE.DataTexture(rgba, size, size, THREE.RGBAFormat);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.colorSpace = THREE.NoColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates WateryJS's 256x256 6-tier spatially packed projected bubble-cap foam DataTexture (`makeCaps`).
 * Smaller bubbles pack naturally into the interstices between larger bubbles using a toroidal signed room field,
 * creating crisp lacy river/ocean bubble webs instead of blurry overlapping blobs.
 * R = lacy bubble ring openness, G = sunlit upper rim highlight, B = underside occlusion, A = coverage.
 */
function buildWateryFoamCapsTexture(size = 256, seed = 5491): THREE.DataTexture {
  const count = size * size;
  const rng = createRng(seed);
  const half = size >> 1;

  const openField = new Float32Array(count);
  const litField = new Float32Array(count);
  const shadeField = new Float32Array(count);
  const covField = new Float32Array(count);
  // Minimum remaining clearance to any previously placed bubble (spatial packing room field)
  const roomField = new Float32Array(count);
  roomField.fill(size * 0.5);

  const lx = 0.72;
  const ly = -0.69;

  // WateryJS 6-tier nested bubble radii & target packing coverage
  const tiers: Array<{ minR: number; maxR: number; targetFrac: number; openW: number; rimW: number }> = [
    { minR: 5.8, maxR: 8.6, targetFrac: 0.095, openW: 0.86, rimW: 0.9 },
    { minR: 3.6, maxR: 5.4, targetFrac: 0.12, openW: 0.92, rimW: 0.95 },
    { minR: 2.2, maxR: 3.4, targetFrac: 0.15, openW: 0.95, rimW: 0.96 },
    { minR: 1.45, maxR: 2.1, targetFrac: 0.2, openW: 0.88, rimW: 0.9 },
    { minR: 0.95, maxR: 1.4, targetFrac: 0.28, openW: 0.78, rimW: 0.82 },
    { minR: 0.68, maxR: 0.94, targetFrac: 0.36, openW: 0.66, rimW: 0.72 },
  ];

  const texArea = size * size;
  for (const tier of tiers) {
    const avgR = (tier.minR + tier.maxR) * 0.5;
    const avgBubbleArea = Math.PI * avgR * avgR;
    const targetCount = Math.round((texArea * tier.targetFrac) / Math.max(1.5, avgBubbleArea));
    let placed = 0;
    const maxAttempts = Math.min(targetCount * 3, 28000);

    for (let attempt = 0; attempt < maxAttempts && placed < targetCount; attempt++) {
      const cx = rng() * size;
      const cy = rng() * size;
      const ix = ((Math.floor(cx) % size) + size) % size;
      const iy = ((Math.floor(cy) % size) + size) % size;
      const r = tier.minR + Math.pow(rng(), 1.35) * (tier.maxR - tier.minR);

      // Respect non-overlapping packing room (slight 16% film pinch allowed for natural soap-raft cells)
      if (roomField[iy * size + ix] < r * 0.84) continue;
      placed++;

      const rPad = Math.ceil(r + 1.25);
      const roomPad = Math.ceil(r * 1.18 + 1.6);
      const bubbleOpacity = 0.62 + rng() * 0.38;

      for (let dy = -roomPad; dy <= roomPad; dy++) {
        const py = ((Math.floor(cy) + dy) % size + size) % size;
        const fdy = py - cy;
        const wdy = fdy > half ? fdy - size : fdy < -half ? fdy + size : fdy;
        for (let dx = -roomPad; dx <= roomPad; dx++) {
          const px = ((Math.floor(cx) + dx) % size + size) % size;
          const fdx = px - cx;
          const wdx = fdx > half ? fdx - size : fdx < -half ? fdx + size : fdx;
          const dist = Math.hypot(wdx, wdy);
          const idx = py * size + px;

          if (dist < roomField[idx] + r) {
            roomField[idx] = Math.min(roomField[idx], Math.max(0, dist - r));
          }
          if (dist > r || Math.abs(dx) > rPad || Math.abs(dy) > rPad) continue;

          const u = dist / r;
          // Crisp glassy meniscus ring peaking tightly near u=0.80 with translucent film dome inside
          const ring = Math.exp(-Math.pow((u - 0.8) / 0.19, 2));
          const dome = Math.sqrt(Math.max(0, 1 - u * u));
          const nx = wdx / Math.max(0.001, r);
          const ny = wdy / Math.max(0.001, r);
          const directional = nx * lx + ny * ly;

          const openContrib = (ring * 0.84 + dome * 0.22) * tier.openW * bubbleOpacity;
          const litContrib =
            Math.max(0, directional * 0.9 + 0.24) * (ring * 0.88 + dome * 0.3) * tier.rimW * bubbleOpacity;
          const shadeContrib =
            Math.max(0, -directional * 0.92 + 0.16) * ring * tier.rimW * bubbleOpacity;
          const covContrib = (ring * 0.88 + dome * 0.38) * bubbleOpacity;

          openField[idx] = Math.max(openField[idx], openContrib);
          litField[idx] = Math.max(litField[idx], litContrib);
          shadeField[idx] = Math.max(shadeField[idx], shadeContrib);
          covField[idx] = Math.min(1, Math.max(covField[idx], covContrib * 0.92));
        }
      }
    }
  }

  const rgba = new Uint8Array(count * 4);
  for (let i = 0; i < count; i++) {
    rgba[i * 4 + 0] = Math.round(Math.max(0, Math.min(1, openField[i])) * 255);
    rgba[i * 4 + 1] = Math.round(Math.max(0, Math.min(1, litField[i])) * 255);
    rgba[i * 4 + 2] = Math.round(Math.max(0, Math.min(1, shadeField[i])) * 255);
    rgba[i * 4 + 3] = Math.round(Math.max(0, Math.min(1, covField[i])) * 255);
  }

  const tex = new THREE.DataTexture(rgba, size, size, THREE.RGBAFormat);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.colorSpace = THREE.NoColorSpace;
  tex.needsUpdate = true;
  return tex;
}

let cachedWateryGrainTex: THREE.DataTexture | null = null;
let cachedWateryFoamCapsTex: THREE.DataTexture | null = null;

/** Lazily-built shared WateryJS capillary slope + foam-pore grain texture */
export function getWateryGrainTexture(): THREE.DataTexture {
  if (!cachedWateryGrainTex) {
    cachedWateryGrainTex = buildWateryGrainTexture(256, 6138);
  }
  return cachedWateryGrainTex;
}

/** Lazily-built shared WateryJS 256x256 6-tier packed bubble-cap foam texture */
export function getWateryFoamCapsTexture(): THREE.DataTexture {
  if (!cachedWateryFoamCapsTex) {
    cachedWateryFoamCapsTex = buildWateryFoamCapsTexture(256, 5491);
  }
  return cachedWateryFoamCapsTex;
}
