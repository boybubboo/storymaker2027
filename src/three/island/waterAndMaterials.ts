import type { WorldMapRenderContext } from './types';
import * as THREE from 'three';
import {
  MeshStandardNodeMaterial,
} from 'three/webgpu';
import {
  Fn,
  If,
  Loop,
  abs,
  attribute,
  cameraPosition,
  clamp,
  cos,
  dFdx,
  dFdy,
  dot,
  exp,
  float,
  floor,
  fract,
  int,
  length,
  materialRoughness,
  max,
  min,
  mix,
  normalWorld,
  normalize,
  positionLocal,
  positionWorld,
  pow,
  reflect,
  select,
  sin,
  smoothstep,
  sqrt,
  step,
  texture,
  transformNormalToView,
  uniform,
  vec2,
  vec3,
  vec4,
} from 'three/tsl';
import {
  applyDegradeLayersTsl,
  applyDegradeRoughnessTsl,
} from '../rendering/nodeMaterialUtils';
import {
  attachBotwPainterlyShader,
  createDriftingCloudShadowNode,
  getSharedBotwUniforms,
} from '../rendering/botwStyleUtils';
import { getSharedSnowUniforms } from '../world/snowWeatherSystem';
import { getSharedWaterRippleNodes } from '../rendering/webgpuComputeSystems';
import {
  getWateryFoamCapsTexture,
  getWateryGrainTexture,
} from './wateryMicrostructure';
import type {
  DirtAndRoadConfig,
  MountainProfileConfig,
  ProceduralTerrainConfig,
  SceneryTextureSlot,
  SurfaceTextureSettings,
  TerrainData,
  TerrainQualityTier,
  TerrainTexturePaletteSettings,
  VisualStyleId,
  WaterMakerConfig,
} from '../../types/maker';
import {
  resolveTerrainQualityThresholds,
  type TerrainBrushArea,
} from '../world/chunkedTerrainSystem';
import {
  createDefaultProceduralConfig,
} from '../../utils/world/proceduralTerrain';
import {
  getProcessedSurfaceTextures,
} from '../rendering/customTextureManager';
import {
  IslandTerrain,
  createDefaultDirtAndRoadConfig,
  createDefaultMountainConfig,
  getTerrainRadius,
  resolveTexturePaletteSettings,
  sampleTerrainHeight,
} from '../../utils/terrain';
import {
  TERRAIN_TEX_LAYER,
  getTerrainTextureAtlas,
  resolveGroundTextureLayer,
} from '../rendering/proceduralTextures';
import {
  CLIMATE_TEX_SIZE,
} from '../world/regionalClimateMap';

export const tHash21Tsl = Fn(([pIn]: [any]) => {
  const pv = vec2(pIn).add(vec2(19.371, 47.619));
  const p3 = vec3(fract(vec3(pv.x, pv.y, pv.x).mul(vec3(0.10313, 0.10307, 0.09731)))).toVar();
  p3.addAssign(dot(p3, vec3(p3.y, p3.z, p3.x).add(33.337)));
  return fract(p3.x.add(p3.y).mul(p3.z));
});

export const tNoise2DTsl = Fn(([p]: [any]) => {
  const i = floor(p);
  const fRaw = fract(p);
  const f = fRaw.mul(fRaw).mul(vec2(3.0).sub(fRaw.mul(2.0)));
  const a = tHash21Tsl(i);
  const b = tHash21Tsl(i.add(vec2(1.0, 0.0)));
  const c = tHash21Tsl(i.add(vec2(0.0, 1.0)));
  const d = tHash21Tsl(i.add(vec2(1.0, 1.0)));
  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
});

export const tFbm2DTsl = Fn(([pIn]: [any]) => {
  const v = float(0.0).toVar();
  const a = float(0.5).toVar();
  const p = vec2(pIn).toVar();
  Loop(3, () => {
    v.addAssign(a.mul(tNoise2DTsl(p)));
    const nextP = vec2(p.x.mul(0.8).sub(p.y.mul(0.6)), p.x.mul(0.6).add(p.y.mul(0.8)))
      .mul(2.08)
      .add(vec2(3.1, 7.4));
    p.assign(nextP);
    a.mulAssign(0.48);
  });
  return v;
});

export interface WaterSurfaceNodesParams {
  waterDepthTex: THREE.DataTexture;
  waterDepthTexSize: number;
  terrainWorldRadius: number;
  surfaceYNode: any;
  timeNode: any;
  baseColorNode: any;
  deepColorNode: any;
  maxDepthNode: any;
  opacityNode: any;
  clarityNode?: any;
  murkinessNode?: any;
  foliageReflectionNode?: any;
  surfaceReflectionNode?: any;
  causticStrengthNode?: any;
  shoreFadeNode?: any;
  rippleScaleNode?: any;
  foamBreakupNode?: any;
  refractionStrengthNode?: any;
  sunGlintNode?: any;
  rainRipplesNode?: any;
  atmosphereSyncNode?: any;
  foamAmountNode: any;
  waveSpeedNode: any;
  windRippleNode: any;
  flowVecNode: any;
  selectedGlowNode?: any;
  iceFreezeNode?: any;
  icePackNode?: any;
  iceFractureNode?: any;
  iceSnowRimNode?: any;
  underwaterRaysNode?: any;
  underwaterTintNode?: any;
  boundsFade?: boolean;
  useMeshEdgeFade?: boolean;
}

const GERSTNER_COMPONENTS = [
  { dx: 0.86, dz: 0.51, freq: 3.4, speed: 1.65, amp: 0.0032, steep: 0.14 },
  { dx: -0.62, dz: 0.78, freq: 4.9, speed: 1.45, amp: 0.0024, steep: 0.12 },
  { dx: 0.41, dz: -0.91, freq: 6.8, speed: 1.95, amp: 0.0018, steep: 0.10 },
  { dx: -0.94, dz: -0.34, freq: 9.2, speed: 2.35, amp: 0.0013, steep: 0.09 },
  { dx: 0.19, dz: 0.98, freq: 12.1, speed: 2.8, amp: 0.0009, steep: 0.07 },
  { dx: -0.52, dz: -0.85, freq: 15.6, speed: 3.25, amp: 0.0006, steep: 0.06 },
] as const;

/**
 * Analytic CPU wave height sampler matching the 6-component TSL Gerstner spectrum for buoyancy
 * queries (boats, floating props, swimming actors).
 */
export function sampleWaterWaveHeightAt(
  x: number,
  z: number,
  time: number,
  windRipple = 0.5,
  waveSpeed = 0.5
): number {
  const ampScale = Math.max(0, windRipple) * 0.85;
  if (ampScale <= 0.0001) return 0;
  const speedScale = Math.max(0, waveSpeed) * 1.15;
  let y = 0;
  for (let i = 0; i < GERSTNER_COMPONENTS.length; i++) {
    const c = GERSTNER_COMPONENTS[i];
    const phase = (x * c.dx + z * c.dz) * c.freq + time * c.speed * speedScale;
    y += Math.sin(phase) * c.amp * ampScale;
  }
  return y;
}

/**
 * Unified WebGPU/WebGL2 Water Pro TSL shader shared across ocean/river planes and water bodies:
 * - 6-component directional Gerstner swell + Jacobian crest whitecap folding
 * - Interactive 2D wave-equation ripple height/slope perturbation
 * - Beer-Lambert exponential optical depth absorption + user-tunable Clarity & Murkiness
 * - Counter-scrolling shallow-bed sunlight caustics, backlit turquoise SSS & sky Fresnel glints
 * - Stylized BotW lacy shoreline edge foam, lapping wavelets & crystal shallow riverbed clarity
 */
export function createWaterSurfaceNodes(params: WaterSurfaceNodesParams) {
  const sharedU = getSharedBotwUniforms();
  const snowU = getSharedSnowUniforms();
  const rippleState = getSharedWaterRippleNodes();
  const wateryGrainTex = getWateryGrainTexture();
  const wateryFoamCapsTex = getWateryFoamCapsTexture();

  const {
    waterDepthTex,
    waterDepthTexSize,
    terrainWorldRadius,
    surfaceYNode,
    timeNode,
    baseColorNode,
    deepColorNode,
    maxDepthNode,
    opacityNode,
    clarityNode = float(0.78),
    murkinessNode = float(0.18),
    foliageReflectionNode = float(0.45),
    surfaceReflectionNode = float(0.74),
    causticStrengthNode = float(0.95),
    shoreFadeNode = float(0.36),
    rippleScaleNode = float(1.0),
    foamBreakupNode = float(0.72),
    refractionStrengthNode = float(0.78),
    sunGlintNode = float(1.0),
    rainRipplesNode = float(0.0),
    atmosphereSyncNode = float(1.0),
    foamAmountNode,
    waveSpeedNode,
    windRippleNode,
    flowVecNode,
    selectedGlowNode,
    iceFreezeNode = float(0.0),
    icePackNode = float(0.0),
    iceFractureNode = float(0.35),
    iceSnowRimNode = float(0.0),
    underwaterRaysNode = float(0.45),
    underwaterTintNode = vec3(0.07, 0.23, 0.26),
    boundsFade = false,
    useMeshEdgeFade = false,
  } = params;

  const evalIceFactor = (wpXZ: any) => {
    const globalFreeze = smoothstep(0.03, 0.26, snowU.uSnowCoverage);
    const localFreeze = clamp(iceFreezeNode, 0.0, 1.0);
    return max(globalFreeze, localFreeze);
  };

  // WateryJS-inspired dual-scale rotated capillary grain + Gerstner swell + interactive ripples + raindrop rings
  const evalWaveNormalAndJacobian = (wpXZ: any, tVal: any, withCapillary: boolean) => {
    const iceFreeze = evalIceFactor(wpXZ);
    const packModeF = clamp(icePackNode, 0.0, 2.0);
    // When packIce (mode=2) or iceEdge (mode=1) is active, water still ripples gently in open gaps
    const isPartialIce = smoothstep(0.5, 1.2, packModeF);
    const calmRatio = mix(float(0.97), float(0.48), isPartialIce);
    const liquidWaveFactor = float(1.0).sub(iceFreeze.mul(calmRatio));
    const speedScaleV = max(0.0, waveSpeedNode).mul(1.05);
    const flowP = wpXZ.sub(flowVecNode.mul(tVal.mul(0.68)));
    const detailGain = mix(0.6, 1.15, sharedU.uWaterDetailLevel);
    const rippleGain = clamp(windRippleNode, 0.0, 2.0);
    const rippleActive = smoothstep(0.0, 0.04, rippleGain);
    const slopeScale = rippleGain.mul(0.78).mul(detailGain).mul(liquidWaveFactor);

    const dHx = float(0.0).toVar();
    const dHz = float(0.0).toVar();
    const jacobianCompress = float(0.0).toVar();

    for (let i = 0; i < GERSTNER_COMPONENTS.length; i++) {
      const gc = GERSTNER_COMPONENTS[i];
      const ph = flowP.x
        .mul(gc.dx)
        .add(flowP.y.mul(gc.dz))
        .mul(gc.freq)
        .add(tVal.mul(gc.speed).mul(speedScaleV));
      const slopeBase = gc.amp * gc.freq * 1.85;
      const c = cos(ph);
      const s = sin(ph);
      dHx.addAssign(c.mul(gc.dx * slopeBase));
      dHz.addAssign(c.mul(gc.dz * slopeBase));
      jacobianCompress.addAssign(s.mul(gc.steep).mul(rippleGain));
    }

    // Interactive 2D wave-equation ripple slope normals (characters wading, splashes)
    const rippleSampleUv = fract(wpXZ.div(rippleState.uExtent));
    const rippleTexel = rippleState.textureNode.sample(rippleSampleUv);
    const rNx = rippleTexel.g.sub(0.5).mul(1.15).mul(rippleState.uStrength).mul(liquidWaveFactor);
    const rNz = rippleTexel.b.sub(0.5).mul(1.15).mul(rippleState.uStrength).mul(liquidWaveFactor);
    const rHeight = abs(rippleTexel.r.sub(0.5)).mul(2.0).mul(liquidWaveFactor);

    // Subtle crystalline ice micro-facets when frozen
    const iceFacetX = sin(wpXZ.x.mul(3.4).add(cos(wpXZ.y.mul(2.7)).mul(1.2))).mul(0.014).mul(iceFreeze);
    const iceFacetZ = cos(wpXZ.y.mul(3.1).sub(sin(wpXZ.x.mul(2.9)).mul(1.2))).mul(0.014).mul(iceFreeze);

    const totalDx = dHx.mul(slopeScale).add(rNx).add(iceFacetX).toVar();
    const totalDz = dHz.mul(slopeScale).add(rNz).add(iceFacetZ).toVar();

    if (withCapillary) {
      const camDistXZ = length(vec2(cameraPosition.x, cameraPosition.z).sub(wpXZ));
      const distAtten = float(1.0).sub(smoothstep(24.0, 110.0, camDistXZ));
      const rScale = clamp(rippleScaleNode, 0.35, 2.5);
      const tGrain = tVal.mul(max(0.18, speedScaleV));

      // WateryJS `still.js` / `water-surface.js`: tight inch-scale capillary frequencies (0.48x, 1.16x rotated, 2.35x micro)
      // paired with dual-phase staggered flow advection so streams never smear or stretch over time
      const flowSpeedMag = length(flowVecNode);
      const flowDirSafe = flowVecNode.div(max(float(0.001), flowSpeedMag));
      const hasFlow = smoothstep(0.01, 0.08, flowSpeedMag);
      const flowCycleSpeed = clamp(flowSpeedMag.mul(0.24), 0.0, 0.85);
      const fPhase0 = fract(tVal.mul(flowCycleSpeed));
      const fPhase1 = fract(fPhase0.add(0.5));
      const fBlend = abs(fPhase0.mul(2.0).sub(1.0));
      const shift0 = flowDirSafe.mul(fPhase0.sub(0.5).mul(1.15).mul(hasFlow));
      const shift1 = flowDirSafe.mul(fPhase1.sub(0.5).mul(1.15).mul(hasFlow));

      const stillDriftA = vec2(tGrain.mul(0.044), tGrain.mul(-0.031));
      const baseUvA = wpXZ.mul(float(0.48).mul(rScale)).add(stillDriftA);
      const gA0 = texture(wateryGrainTex, baseUvA.sub(shift0.mul(0.48)));
      const gA1 = texture(wateryGrainTex, baseUvA.sub(shift1.mul(0.48)));
      const gA = mix(gA0, gA1, fBlend);

      const rotP = vec2(
        wpXZ.x.mul(0.8).sub(wpXZ.y.mul(0.6)),
        wpXZ.x.mul(0.6).add(wpXZ.y.mul(0.8))
      );
      const rotShift0 = vec2(
        shift0.x.mul(0.8).sub(shift0.y.mul(0.6)),
        shift0.x.mul(0.6).add(shift0.y.mul(0.8))
      );
      const rotShift1 = vec2(
        shift1.x.mul(0.8).sub(shift1.y.mul(0.6)),
        shift1.x.mul(0.6).add(shift1.y.mul(0.8))
      );
      const baseUvB = rotP.mul(float(1.16).mul(rScale)).add(vec2(tGrain.mul(-0.068), tGrain.mul(0.052)));
      const gB0 = texture(wateryGrainTex, baseUvB.sub(rotShift0.mul(1.16)));
      const gB1 = texture(wateryGrainTex, baseUvB.sub(rotShift1.mul(1.16)));
      const gB = mix(gB0, gB1, fBlend);

      const baseUvC = wpXZ.mul(float(2.35).mul(rScale)).add(vec2(tGrain.mul(0.084), tGrain.mul(0.058)));
      const gC0 = texture(wateryGrainTex, baseUvC.sub(shift0.mul(1.9)));
      const gC1 = texture(wateryGrainTex, baseUvC.sub(shift1.mul(1.9)));
      const gC = mix(gC0, gC1, fBlend);

      // Un-rotate layer B slope back into world XZ
      const sBx = gB.r.sub(0.5).mul(2.0);
      const sBz = gB.g.sub(0.5).mul(2.0);
      const sBWorldX = sBx.mul(0.8).add(sBz.mul(0.6));
      const sBWorldZ = sBx.mul(-0.6).add(sBz.mul(0.8));

      const sAx = gA.r.sub(0.5).mul(2.0);
      const sAz = gA.g.sub(0.5).mul(2.0);
      const sCx = gC.r.sub(0.5).mul(2.0);
      const sCz = gC.g.sub(0.5).mul(2.0);

      const syncOn = clamp(atmosphereSyncNode, 0.0, 1.0);
      const weatherRain = clamp(snowU.uRainDropRate, 0.0, 1.0).mul(syncOn);

      const capAmp = float(0.28)
        .mul(float(0.36).add(clamp(rippleGain, 0.0, 1.8).mul(0.76)).add(weatherRain.mul(0.28)))
        .mul(rippleActive.mul(0.85).add(0.15))
        .mul(distAtten)
        .mul(detailGain)
        .mul(liquidWaveFactor);

      totalDx.addAssign(sAx.mul(0.46).add(sBWorldX.mul(0.34)).add(sCx.mul(0.20)).mul(capAmp));
      totalDz.addAssign(sAz.mul(0.46).add(sBWorldZ.mul(0.34)).add(sCz.mul(0.20)).mul(capAmp));

      // WateryJS concentric falling raindrop rings (manual slider OR live Glade Weather rain)
      const rainAmt = clamp(max(clamp(rainRipplesNode, 0.0, 1.0), weatherRain), 0.0, 1.0);
      If(rainAmt.greaterThan(0.01).and(camDistXZ.lessThan(55.0)).and(iceFreeze.lessThan(0.5)), () => {
        const rainFade = float(1.0).sub(smoothstep(18.0, 52.0, camDistXZ)).mul(rainAmt).mul(liquidWaveFactor);
        // Two offset Voronoi-like raindrop grids for continuous organic rain rings
        const rUv1 = wpXZ.mul(0.88);
        const cell1 = floor(rUv1);
        const f1 = fract(rUv1);
        const h1 = tHash21Tsl(cell1);
        const h1b = tHash21Tsl(cell1.add(vec2(13.7, 29.3)));
        const dropCenter1 = vec2(float(0.2).add(h1.mul(0.6)), float(0.2).add(h1b.mul(0.6)));
        const dVec1 = f1.sub(dropCenter1);
        const dLen1 = length(dVec1);
        const phase1 = fract(tVal.mul(0.72).add(h1.mul(7.3)));
        const ringRad1 = phase1.mul(0.46);
        const ringDelta1 = dLen1.sub(ringRad1);
        const ringEnv1 = exp(ringDelta1.mul(ringDelta1).negate().mul(160.0))
          .mul(float(1.0).sub(phase1))
          .mul(smoothstep(0.0, 0.08, phase1));
        const ringSlope1 = sin(ringDelta1.mul(46.0)).mul(ringEnv1);
        const dir1 = dVec1.div(max(float(0.001), dLen1));

        const rUv2 = wpXZ.mul(1.24).add(vec2(4.3, 9.1));
        const cell2 = floor(rUv2);
        const f2 = fract(rUv2);
        const h2 = tHash21Tsl(cell2.add(vec2(5.2, 11.8)));
        const h2b = tHash21Tsl(cell2.add(vec2(23.1, 7.4)));
        const dropCenter2 = vec2(float(0.2).add(h2.mul(0.6)), float(0.2).add(h2b.mul(0.6)));
        const dVec2 = f2.sub(dropCenter2);
        const dLen2 = length(dVec2);
        const phase2 = fract(tVal.mul(0.88).add(h2.mul(5.9)).add(0.45));
        const ringRad2 = phase2.mul(0.44);
        const ringDelta2 = dLen2.sub(ringRad2);
        const ringEnv2 = exp(ringDelta2.mul(ringDelta2).negate().mul(185.0))
          .mul(float(1.0).sub(phase2))
          .mul(smoothstep(0.0, 0.08, phase2));
        const ringSlope2 = sin(ringDelta2.mul(52.0)).mul(ringEnv2);
        const dir2 = dVec2.div(max(float(0.001), dLen2));

        totalDx.addAssign(dir1.x.mul(ringSlope1).add(dir2.x.mul(ringSlope2).mul(0.8)).mul(0.22).mul(rainFade));
        totalDz.addAssign(dir1.y.mul(ringSlope1).add(dir2.y.mul(ringSlope2).mul(0.8)).mul(0.22).mul(rainFade));
      });
    }

    const whitecap = smoothstep(0.48, 0.88, jacobianCompress.mul(liquidWaveFactor).add(rHeight.mul(0.5)));
    return {
      normalWorld: normalize(vec3(totalDx.negate(), float(1.0), totalDz.negate())),
      whitecap,
      rippleHeight: rHeight,
    };
  };

  const positionNode = Fn(() => {
    const wpXZV = vec2(positionWorld.x, positionWorld.z);
    const iceFreeze = evalIceFactor(wpXZV);
    const isPartialIceV = smoothstep(0.5, 1.2, clamp(icePackNode, 0.0, 2.0));
    const liquidWaveFactor = float(1.0).sub(iceFreeze.mul(mix(float(0.97), float(0.48), isPartialIceV)));
    const rippleGainV = clamp(windRippleNode, 0.0, 2.0);
    const rippleActiveV = smoothstep(0.0, 0.05, rippleGainV);
    const ampScaleV = rippleGainV.mul(0.75).mul(liquidWaveFactor);
    const speedScaleV = max(0.0, waveSpeedNode).mul(1.05);

    const gx = float(0.0).toVar();
    const gy = float(0.0).toVar();
    const gz = float(0.0).toVar();
    for (let i = 0; i < 4; i++) {
      const gc = GERSTNER_COMPONENTS[i];
      const ph = positionLocal.x
        .mul(gc.dx)
        .add(positionLocal.z.mul(gc.dz))
        .mul(gc.freq)
        .add(timeNode.mul(gc.speed).mul(speedScaleV));
      const a = float(gc.amp).mul(ampScaleV);
      const s = float(gc.steep).mul(a);
      gx.addAssign(cos(ph).mul(s.mul(gc.dx)));
      gz.addAssign(cos(ph).mul(s.mul(gc.dz)));
      gy.addAssign(sin(ph).mul(a));
    }

    // Live splash/wade ripple vertical displacement
    const rippleVertexUv = fract(vec2(positionWorld.x, positionWorld.z).div(rippleState.uExtent));
    const rippleVertexH = rippleState.textureNode
      .sample(rippleVertexUv)
      .r.sub(0.5)
      .mul(0.18)
      .mul(liquidWaveFactor)
      .mul(rippleActiveV.mul(0.8).add(0.2));

    return vec3(
      positionLocal.x.add(gx),
      positionLocal.y.add(gy).add(rippleVertexH),
      positionLocal.z.add(gz)
    );
  })();

  const normalNode = Fn(() => {
    const wave = evalWaveNormalAndJacobian(vec2(positionWorld.x, positionWorld.z), timeNode, true);
    return transformNormalToView(wave.normalWorld);
  })();

  const evalWaterDepthSample = (wpXZ: any) => {
    const meshRadiusNode = float(terrainWorldRadius);
    const meshDiameterNode = float(terrainWorldRadius * 2.0);
    const terrainUv = wpXZ.add(meshRadiusNode).div(meshDiameterNode);
    const texRes = float(waterDepthTexSize);
    const depthUv = clamp(terrainUv, vec2(0.0), vec2(1.0))
      .mul(texRes.sub(1.0))
      .add(0.5)
      .div(texRes);
    const depthSample = texture(waterDepthTex, depthUv);
    const sampledTerrainY = depthSample.r;
    const obstacleWake = clamp(depthSample.g, 0.0, 1.0);
    const bankSlope = clamp(depthSample.b, 0.0, 1.0);

    let terrainY = sampledTerrainY;
    if (boundsFade) {
      const inBounds = smoothstep(0.0, 0.015, terrainUv.x)
        .mul(smoothstep(0.0, 0.015, terrainUv.y))
        .mul(float(1.0).sub(smoothstep(0.985, 1.0, terrainUv.x)))
        .mul(float(1.0).sub(smoothstep(0.985, 1.0, terrainUv.y)));
      terrainY = mix(float(-14.0), sampledTerrainY, inBounds);
    }

    const waterDepth = max(0.0, surfaceYNode.sub(terrainY));
    const depthNorm = clamp(waterDepth.div(max(0.28, maxDepthNode)), 0.0, 1.0);
    const shoreFadeDist = clamp(shoreFadeNode, 0.04, 1.5);
    const effectiveShoreFade = min(
      shoreFadeDist,
      max(float(0.045), maxDepthNode.mul(0.28))
    );
    const shoreSoft = smoothstep(0.0, effectiveShoreFade, waterDepth);
    return { waterDepth, depthNorm, shoreFadeDist, shoreSoft, obstacleWake, bankSlope };
  };

  const evalMeshEdgeFeather = (wpXZ: any) => {
    if (!useMeshEdgeFade) return float(1.0);
    const edgeAttr = attribute('aEdgeFade', 'float');
    const edgeGrain = texture(wateryGrainTex, wpXZ.mul(0.22)).b;
    return smoothstep(0.0, 0.20, edgeAttr.add(edgeGrain.sub(0.5).mul(0.16))).mul(
      smoothstep(0.0, 0.05, edgeAttr)
    );
  };

  const evalIceOverlayFactors = (
    wpXZ: any,
    waterDepth: any,
    iceFreeze: any,
    packMode: any
  ) => {
    const bankProximity = float(1.0).sub(smoothstep(0.04, 1.95, waterDepth));
    const deepGlacialIce = vec3(0.54, 0.77, 0.91);
    const paleFrostIce = vec3(0.83, 0.92, 0.99);
    const baseIceCol = mix(deepGlacialIce, paleFrostIce, bankProximity.mul(0.72).add(0.2));

    const fracScale = mix(float(0.65), float(1.85), clamp(iceFractureNode, 0.0, 1.0));
    const driftShift = flowVecNode.mul(timeNode.mul(0.075));
    const iceXZ = wpXZ.sub(driftShift.mul(smoothstep(1.3, 1.9, packMode)));

    const nIce1 = sin(iceXZ.x.mul(0.42).mul(fracScale).add(cos(iceXZ.y.mul(0.37).mul(fracScale)).mul(1.6)))
      .mul(cos(iceXZ.y.mul(0.46).mul(fracScale).sub(iceXZ.x.mul(0.29).mul(fracScale))))
      .mul(0.5)
      .add(0.5);
    const nIce2 = sin(iceXZ.x.mul(1.38).mul(fracScale).sub(iceXZ.y.mul(1.14).mul(fracScale)).add(nIce1.mul(3.4)))
      .mul(cos(iceXZ.x.mul(0.94).mul(fracScale).add(iceXZ.y.mul(1.52).mul(fracScale)).sub(nIce1.mul(2.6))))
      .mul(0.5)
      .add(0.5);
    const crackWidth = mix(float(0.025), float(0.072), clamp(iceFractureNode, 0.0, 1.0));
    const crackLine1 = float(1.0).sub(smoothstep(0.0, crackWidth, abs(nIce1.sub(0.5))));
    const crackLine2 = float(1.0).sub(smoothstep(0.0, crackWidth.mul(1.15), abs(nIce2.sub(0.48)))).mul(0.72);
    const frostVeins = clamp(crackLine1.add(crackLine2), 0.0, 1.0);

    const edgeReach = mix(float(0.28), float(2.2), iceFreeze);
    const edgeMask = smoothstep(edgeReach, edgeReach.mul(0.35), waterDepth.add(nIce1.sub(0.5).mul(0.45)));
    const floeField = nIce1.mul(0.64).add(nIce2.mul(0.36));
    const packThreshold = mix(float(0.76), float(0.22), iceFreeze);
    const packFloeMask = max(
      smoothstep(packThreshold.sub(0.06), packThreshold.add(0.05), floeField),
      smoothstep(0.35, 0.05, waterDepth)
    );
    const isEdgeMode = smoothstep(0.3, 0.85, packMode).mul(float(1.0).sub(smoothstep(1.2, 1.75, packMode)));
    const isPackMode = smoothstep(1.25, 1.85, packMode);
    const localIceMask = mix(
      mix(iceFreeze, edgeMask.mul(iceFreeze), isEdgeMode),
      packFloeMask.mul(iceFreeze),
      isPackMode
    );

    const snowRimAmt = max(smoothstep(0.15, 0.72, snowU.uSnowCoverage), clamp(iceSnowRimNode, 0.0, 1.0));
    const driftField = sin(iceXZ.x.mul(0.17).add(cos(iceXZ.y.mul(0.15)).mul(1.4)))
      .mul(cos(iceXZ.y.mul(0.19).sub(iceXZ.x.mul(0.12))))
      .mul(0.5)
      .add(0.5);
    const snowDriftOnIce = smoothstep(0.52, 0.84, driftField.mul(0.72).add(nIce1.mul(0.28))).mul(snowRimAmt);
    const bankSnowRim = float(1.0)
      .sub(smoothstep(0.02, 0.72, waterDepth))
      .mul(float(0.68).add(nIce2.mul(0.32)))
      .mul(max(snowRimAmt, smoothstep(0.1, 0.6, iceFreeze).mul(0.5)));
    const snowCoatMask = clamp(max(snowDriftOnIce.mul(0.78), bankSnowRim.mul(0.92)), 0.0, 0.94);

    return { baseIceCol, frostVeins, localIceMask, snowCoatMask };
  };

  /**
   * Shared WateryJS foam supply & 6-tier draining bubble-cap mask (shoreline + boulder collars + downstream wakes + whitecaps).
   */
  const evalWaterFoamFactors = (
    wpXZ: any,
    waterDepth: any,
    shoreFadeDist: any,
    shoreSoft: any,
    obstacleWake: any,
    bankSlope: any,
    meshEdgeFeather: any,
    waveEval: { whitecap: any; rippleHeight: any },
    liquidWaveFactor: any
  ) => {
    const foamGain = clamp(foamAmountNode, 0.0, 1.5);
    const foamZeroGate = smoothstep(0.0, 0.04, foamGain);
    const breakupAmt = clamp(foamBreakupNode, 0.0, 1.0);
    const flowSpeedMag = length(flowVecNode);

    const foamDrift = flowVecNode.mul(timeNode.mul(0.18)).add(vec2(timeNode.mul(0.022), timeNode.mul(-0.017)));
    const fUvMacro = wpXZ.mul(0.34).sub(foamDrift.mul(0.72));
    const fUvMicro = vec2(
      wpXZ.x.mul(0.8).sub(wpXZ.y.mul(0.6)),
      wpXZ.x.mul(0.6).add(wpXZ.y.mul(0.8))
    )
      .mul(0.78)
      .sub(foamDrift.mul(1.15));

    const grainMacro = texture(wateryGrainTex, fUvMacro);
    const grainMicro = texture(wateryGrainTex, fUvMicro);
    const capsMacro = texture(wateryFoamCapsTex, fUvMacro.mul(1.55));
    const capsMicro = texture(wateryFoamCapsTex, fUvMicro.mul(1.85));

    // Tighten bank foam reach on steep canyon walls, widen gently on shallow gravel bars
    const shoreReach = mix(float(0.24), float(0.11), bankSlope);
    const shorePocket = float(1.0)
      .sub(smoothstep(0.02, shoreReach.add(grainMacro.b.mul(0.20)), waterDepth))
      .mul(smoothstep(0.006, max(float(0.024), shoreFadeDist.mul(0.18)), waterDepth));
    const lapPulse = sin(timeNode.mul(1.65).mul(liquidWaveFactor).add(grainMacro.b.mul(6.28)))
      .mul(0.5)
      .add(0.5);
    const shoreSupply = shorePocket
      .mul(float(0.58).add(lapPulse.mul(0.42)))
      .mul(float(0.54).add(grainMacro.b.mul(0.62)));

    // River boulder & log whitewater collars + downstream wake ribbons from waterDepthTex.g
    const wakeGain = float(0.74).add(clamp(flowSpeedMag, 0.0, 2.5).mul(0.36));
    const wakeSupply = obstacleWake
      .mul(wakeGain)
      .mul(float(0.50).add(grainMacro.b.mul(0.56)))
      .mul(float(0.76).add(grainMicro.b.mul(0.34)))
      .mul(liquidWaveFactor.mul(0.78).add(0.22));

    const flowAeration = smoothstep(1.25, 2.75, flowSpeedMag)
      .mul(smoothstep(0.54, 0.88, grainMacro.b.mul(0.62).add(grainMicro.b.mul(0.38))))
      .mul(0.56)
      .mul(liquidWaveFactor);

    const rawFoamSupply = max(
      max(shoreSupply, wakeSupply),
      max(waveEval.whitecap.mul(0.88), max(waveEval.rippleHeight.mul(0.62), flowAeration))
    )
      .mul(foamGain)
      .mul(foamZeroGate)
      .mul(meshEdgeFeather);

    const poreField = grainMacro.a.mul(0.56).add(grainMicro.a.mul(0.44));
    const bubbleLace = max(capsMacro.r, capsMicro.r.mul(0.88));
    const bubbleLit = max(capsMacro.g, capsMicro.g.mul(0.86));
    const bubbleShade = max(capsMacro.b, capsMicro.b.mul(0.86));

    const foamThreshold = mix(float(0.20), float(0.54), breakupAmt);
    const drainedMask = smoothstep(
      foamThreshold.sub(0.14),
      foamThreshold.add(0.28),
      rawFoamSupply.mul(float(0.68).add(poreField.mul(0.56))).add(bubbleLace.mul(rawFoamSupply).mul(0.56))
    );
    const totalFoam = clamp(drainedMask.mul(shoreSoft.mul(0.85).add(0.15)), 0.0, 1.0);

    return { rawFoamSupply, totalFoam, bubbleLit, bubbleShade };
  };

  /**
   * WateryJS `waterBedFocus` signed caustic irradiance:
   * positive crisp filaments brighten refracted bed, negative troughs preserve dark rich shadow contrast.
   */
  const evalWaterBedCausticFlux = (
    wp: any,
    wpXZ: any,
    waterDepth: any,
    shoreSoft: any,
    waveN: any,
    sunDirN: any,
    murkClamped: any,
    clarityClamped: any,
    liquidWaveFactor: any,
    iceFreeze: any
  ) => {
    const fluxOut = float(0.0).toVar();
    const causticGain = clamp(causticStrengthNode, 0.0, 1.6);
    If(
      waterDepth
        .lessThan(4.8)
        .and(causticGain.greaterThan(0.01))
        .and(sharedU.uWaterDetailLevel.greaterThan(0.25))
        .and(iceFreeze.lessThan(0.85)),
      () => {
        const refrGain = clamp(refractionStrengthNode, 0.0, 1.5);
        const flowShift = flowVecNode.mul(timeNode.mul(0.28));
        const sunElev = max(float(0.28), sunDirN.y);
        const clampedBedD = min(waterDepth, float(3.0));
        const refractedXZ = wpXZ
          .sub(vec2(sunDirN.x, sunDirN.z).div(sunElev).mul(clampedBedD.mul(0.34)))
          .add(vec2(waveN.x, waveN.z).mul(min(waterDepth, float(1.8)).mul(0.52).mul(float(0.4).add(refrGain.mul(0.6)))));

        const cDrift = timeNode.mul(max(0.2, waveSpeedNode)).mul(0.105);
        const cUv1 = refractedXZ.mul(0.36).sub(flowShift.mul(0.45)).add(vec2(cDrift, cDrift.mul(-0.72)));
        const rotRefr = vec2(
          refractedXZ.x.mul(0.8).sub(refractedXZ.y.mul(0.6)),
          refractedXZ.x.mul(0.6).add(refractedXZ.y.mul(0.8))
        );
        const cUv2 = rotRefr.mul(0.54).sub(flowShift.mul(0.58)).add(vec2(cDrift.mul(-0.88), cDrift.mul(0.64)));

        const cSample1 = texture(wateryGrainTex, cUv1);
        const cSample2 = texture(wateryGrainTex, cUv2);
        const ridge1 = float(1.0).sub(clamp(abs(cSample1.b.sub(0.5)).mul(2.5), 0.0, 1.0));
        const ridge2 = float(1.0).sub(clamp(abs(cSample2.b.sub(0.52)).mul(2.5), 0.0, 1.0));
        const filaments = pow(clamp(ridge1.mul(ridge2), 0.0, 1.0), 2.8)
          .mul(1.55)
          .add(pow(clamp(min(ridge1, ridge2), 0.0, 1.0), 4.4).mul(0.65));
        const troughShade = ridge1.add(ridge2).mul(0.5).sub(0.48);

        const causticCamDist = length(cameraPosition.sub(wp));
        const causticDistFade = float(1.0).sub(smoothstep(55.0, 145.0, causticCamDist));
        const nearFocus = smoothstep(0.015, 0.14, waterDepth);
        const deepFocus = exp(waterDepth.negate().mul(float(0.42).add(murkClamped.mul(0.95))));
        const syncOnCol = clamp(atmosphereSyncNode, 0.0, 1.0);
        const rainOvercast = clamp(snowU.uRainWetness, 0.0, 1.0).mul(syncOnCol);
        const sunVis = float(1.0).sub(sharedU.uNightFactor.mul(0.84)).mul(float(1.0).sub(rainOvercast.mul(0.62)));

        const causticMask = nearFocus
          .mul(deepFocus)
          .mul(causticDistFade)
          .mul(shoreSoft)
          .mul(sunVis)
          .mul(float(1.0).sub(murkClamped.mul(0.68)))
          .mul(float(0.35).add(clarityClamped.mul(0.75)))
          .mul(liquidWaveFactor);

        fluxOut.assign(
          clamp(
            filaments.sub(0.18).add(troughShade.mul(0.36)).mul(causticMask).mul(causticGain).mul(0.92),
            float(-0.34),
            float(1.52)
          )
        );
      }
    );
    return fluxOut;
  };

  const colorNode = Fn(() => {
    const wp = positionWorld;
    const wpXZ = vec2(wp.x, wp.z);
    const iceFreeze = evalIceFactor(wpXZ);
    const packMode = clamp(icePackNode, 0.0, 2.0);
    const isPartialIceCol = smoothstep(0.5, 1.2, packMode);
    const liquidWaveFactor = float(1.0).sub(iceFreeze.mul(mix(float(0.97), float(0.48), isPartialIceCol)));
    const waveEval = evalWaveNormalAndJacobian(wpXZ, timeNode, true);
    const waveN = waveEval.normalWorld;

    const { waterDepth, depthNorm, shoreFadeDist, shoreSoft, obstacleWake, bankSlope } =
      evalWaterDepthSample(wpXZ);
    const viewDir = normalize(cameraPosition.sub(wp));
    const ndv = clamp(dot(waveN, viewDir), 0.0, 1.0);

    const sunDirN = normalize(sharedU.uSunDir);

    // 1. WateryJS Beer-Lambert optical absorption, depth color transition & silt-cloud pigment
    const clarityClamped = clamp(clarityNode, 0.0, 1.0);
    const murkClamped = clamp(murkinessNode, 0.0, 1.0);
    const pathLen = waterDepth.div(max(float(0.32), ndv));
    const murkRate = float(0.66)
      .add(murkClamped.mul(1.62))
      .mul(float(1.24).sub(clarityClamped.mul(0.48)));
    const transmittance = exp(pathLen.negate().mul(vec3(0.66, 0.27, 0.16)).mul(murkRate));

    const siltCloud = texture(wateryGrainTex, wpXZ.mul(0.065).sub(flowVecNode.mul(timeNode.mul(0.04)))).b;
    const shallowCol = mix(baseColorNode, baseColorNode.mul(vec3(0.94, 1.08, 1.10)), 0.36);
    const beerColor = mix(
      deepColorNode,
      mix(baseColorNode, shallowCol, transmittance.g),
      clamp(transmittance.r.mul(0.34).add(transmittance.b.mul(0.66)), 0.0, 1.0)
    );
    const siltTint = mix(
      beerColor,
      deepColorNode,
      clamp(murkClamped.mul(float(0.46).add(siltCloud.mul(0.28))), 0.0, 0.86)
    );
    const opticalCol = mix(
      shallowCol,
      mix(siltTint, deepColorNode, smoothstep(0.16, 0.88, depthNorm)),
      smoothstep(0.02, 0.36, depthNorm)
    );

    // Animated shallow-bed caustic filaments & refracted light lace
    const causticFluxC = evalWaterBedCausticFlux(
      wp,
      wpXZ,
      waterDepth,
      shoreSoft,
      waveN,
      sunDirN,
      murkClamped,
      clarityClamped,
      liquidWaveFactor,
      iceFreeze
    );
    const causticHighlight = max(float(0.0), causticFluxC);
    const causticTrough = max(float(0.0), causticFluxC.negate());
    const causticBody = opticalCol
      .mul(float(1.0).sub(causticTrough.mul(0.42)))
      .add(mix(shallowCol, vec3(0.56, 0.96, 0.98), 0.52).mul(causticHighlight.mul(0.36)));

    const reflGain = clamp(surfaceReflectionNode, 0.0, 1.5);
    const reflZeroGate = smoothstep(0.0, 0.05, reflGain);
    const fresnel = float(0.04).add(float(0.96).mul(pow(float(1.0).sub(ndv), 3.8)));
    const reflMixAmt = clamp(
      fresnel.mul(mix(0.88, 0.56, clarityClamped.mul(float(1.0).sub(depthNorm)))),
      0.0,
      0.86
    )
      .mul(clamp(reflGain, 0.0, 1.25))
      .mul(reflZeroGate);
    const bodyDepthShade = mix(float(0.86), float(0.64), depthNorm);
    const waterDiffuseBody = causticBody
      .mul(bodyDepthShade)
      .mul(float(1.0).sub(reflMixAmt.mul(0.48)));

    // 2. WateryJS 6-Tier Spatially Packed Bubble-Cap Foam (shoreline, boulder collars, wakes & rapids)
    const meshEdgeFeather = evalMeshEdgeFeather(wpXZ);
    const foamEval = evalWaterFoamFactors(
      wpXZ,
      waterDepth,
      shoreFadeDist,
      shoreSoft,
      obstacleWake,
      bankSlope,
      meshEdgeFeather,
      waveEval,
      liquidWaveFactor
    );
    const { rawFoamSupply, totalFoam, bubbleLit, bubbleShade } = foamEval;

    const aerationGlow = clamp(rawFoamSupply.mul(0.34), 0.0, 0.30).mul(float(1.0).sub(totalFoam.mul(0.55)));
    const aeratedWater = mix(
      waterDiffuseBody,
      mix(shallowCol.mul(0.82), vec3(0.34, 0.78, 0.84), 0.48),
      aerationGlow
    );

    const foamBaseCol = mix(
      mix(shallowCol, vec3(0.94, 0.98, 1.0), 0.84),
      vec3(1.0, 1.0, 1.0),
      clamp(bubbleLit.mul(0.84).add(totalFoam.mul(0.30)), 0.0, 1.0)
    );
    const foamShadedCol = foamBaseCol
      .mul(float(1.0).sub(bubbleShade.mul(0.16)))
      .mul(mix(vec3(1.0), sharedU.uSunColor, 0.14));

    let diffuseWater = mix(aeratedWater, foamShadedCol, totalFoam.mul(0.94));
    if (selectedGlowNode) {
      const orangeHighlight = vec3(0.98, 0.42, 0.04);
      diffuseWater = mix(diffuseWater, orangeHighlight, clamp(selectedGlowNode.mul(0.76), 0.0, 0.85));
    }

    const outRgb = min(diffuseWater, vec3(1.38)).toVar();

    // 3. True Forward Optical Transparency:
    //    - Crystal clear shallow edges reveal real 3D cobbles, pebbles, submerged boulders & terrain caustics
    //    - Exponential Beer-Lambert absorption smoothly deepens opacity into deep pools & murky bogs
    //    - Grazing Fresnel reflection & crisp white foam bubbles remain luminous and solid
    const opacityFactor = clamp(opacityNode, 0.0, 1.0);
    const opacityZeroGate = smoothstep(0.0, 0.04, opacityFactor);
    const absorbFrac = clamp(
      float(1.0).sub(transmittance.g.mul(0.54).add(transmittance.r.mul(0.28)).add(transmittance.b.mul(0.18))),
      0.0,
      1.0
    );
    const shallowAlpha = mix(
      float(0.14),
      float(0.58),
      clamp(murkClamped.mul(0.78).add(float(1.0).sub(clarityClamped).mul(0.46)), 0.0, 1.0)
    );
    const deepAlpha = mix(
      float(0.74),
      float(0.96),
      clamp(depthNorm.mul(0.56).add(murkClamped.mul(0.44)), 0.0, 1.0)
    );
    const beerAlpha = mix(
      shallowAlpha,
      deepAlpha,
      smoothstep(0.02, 0.86, absorbFrac.mul(0.64).add(depthNorm.mul(0.36)))
    ).mul(mix(float(0.35), float(1.0), opacityFactor));
    const fresnelOpacity = fresnel.mul(0.68).mul(reflZeroGate).mul(opacityFactor);
    const liquidAlpha = clamp(max(beerAlpha, fresnelOpacity), 0.0, 0.96);
    const foamSolidAlpha = clamp(totalFoam.mul(1.12).add(aerationGlow.mul(0.55)), 0.0, 0.98);
    const outAlpha = clamp(
      max(liquidAlpha, foamSolidAlpha).mul(shoreSoft).mul(meshEdgeFeather).mul(opacityZeroGate),
      0.0,
      1.0
    ).toVar();

    // 4. WateryJS Snell's Window TIR & underwater teal depth when camera dips below surfaceY
    const isUnderWater = smoothstep(0.05, -0.25, cameraPosition.y.sub(surfaceYNode));
    If(isUnderWater.greaterThan(0.01), () => {
      const ndvUnder = clamp(abs(dot(waveN, viewDir)), 0.0, 1.0);
      const snellWindow = smoothstep(0.54, 0.72, ndvUnder);
      const tirTint = mix(underwaterTintNode, vec3(0.45, 0.85, 0.96), snellWindow.mul(0.65));
      outRgb.assign(mix(outRgb, tirTint, isUnderWater.mul(0.78)));
      outAlpha.assign(mix(outAlpha, mix(float(0.78), float(0.24), snellWindow), isUnderWater.mul(0.85)));
    });

    // 5. Frozen Ice & Snow Rim diffuse surface
    If(iceFreeze.greaterThan(0.002), () => {
      const { baseIceCol, frostVeins, localIceMask, snowCoatMask } = evalIceOverlayFactors(
        wpXZ,
        waterDepth,
        iceFreeze,
        packMode
      );
      const snowTintRgb = vec3(snowU.uSnowTint.r, snowU.uSnowTint.g, snowU.uSnowTint.b);
      const iceWithVeins = mix(baseIceCol, vec3(0.94, 0.98, 1.0), frostVeins.mul(0.68));
      const frozenDiffuse = mix(iceWithVeins, snowTintRgb, snowCoatMask);
      outRgb.assign(mix(outRgb, min(frozenDiffuse, vec3(1.25)), localIceMask));
      const frozenAlpha = clamp(smoothstep(0.0, 0.14, waterDepth).mul(meshEdgeFeather).mul(0.96), 0.0, 0.97);
      outAlpha.assign(mix(outAlpha, max(outAlpha, frozenAlpha), localIceMask));
    });

    return vec4(outRgb as unknown as THREE.Vector3, outAlpha as unknown as number);
  })();

  // Dedicated Emissive Optics: Sky/Woodland Schlick Fresnel + Multi-Lobe GGX Solar Sparkles + Backlit SSS + Caustic Sheen + Snell Window Shafts
  const emissiveNode = Fn(() => {
    const wp = positionWorld;
    const wpXZ = vec2(wp.x, wp.z);
    const waveEvalE = evalWaveNormalAndJacobian(wpXZ, timeNode, true);
    const waveN = waveEvalE.normalWorld;
    const iceFreeze = evalIceFactor(wpXZ);
    const packMode = clamp(icePackNode, 0.0, 2.0);
    const isPartialIce = smoothstep(0.5, 1.2, packMode);
    const liquidWaveFactor = float(1.0).sub(iceFreeze.mul(mix(float(0.97), float(0.48), isPartialIce)));

    const { waterDepth, depthNorm, shoreFadeDist, shoreSoft, obstacleWake, bankSlope } =
      evalWaterDepthSample(wpXZ);
    const meshEdgeFeather = evalMeshEdgeFeather(wpXZ);
    const clarityClamped = clamp(clarityNode, 0.0, 1.0);
    const murkClamped = clamp(murkinessNode, 0.0, 1.0);
    const viewDir = normalize(cameraPosition.sub(wp));
    const ndv = clamp(dot(waveN, viewDir), 0.0, 1.0);
    const sunDirN = normalize(sharedU.uSunDir);

    const syncOnCol = clamp(atmosphereSyncNode, 0.0, 1.0);
    const rainOvercast = clamp(snowU.uRainWetness, 0.0, 1.0).mul(syncOnCol);
    const opacityVisGate = smoothstep(0.0, 0.14, opacityNode);

    // Suppress reflection/glints slightly over solid opaque white foam caps so bubbles keep clean matte-foam contrast
    const foamEvalE = evalWaterFoamFactors(
      wpXZ,
      waterDepth,
      shoreFadeDist,
      shoreSoft,
      obstacleWake,
      bankSlope,
      meshEdgeFeather,
      waveEvalE,
      liquidWaveFactor
    );
    const openWaterVis = float(1.0).sub(clamp(foamEvalE.totalFoam.mul(0.86), 0.0, 0.90));

    // Sunlit cyan-emerald caustic shimmer dancing across shallow riffles
    const causticFluxE = evalWaterBedCausticFlux(
      wp,
      wpXZ,
      waterDepth,
      shoreSoft,
      waveN,
      sunDirN,
      murkClamped,
      clarityClamped,
      liquidWaveFactor,
      iceFreeze
    );
    const causticSheen = mix(sharedU.uSunColor, vec3(0.48, 0.95, 0.98), 0.48)
      .mul(max(float(0.0), causticFluxE))
      .mul(0.28)
      .mul(openWaterVis)
      .mul(opacityVisGate);

    // Physical Schlick Fresnel sky & woodland canopy reflection
    const reflGain = clamp(surfaceReflectionNode, 0.0, 1.5);
    const reflZeroGate = smoothstep(0.0, 0.05, reflGain);
    const reflDir = normalize(reflect(viewDir.negate(), waveN));
    const reflElev = clamp(reflDir.y, 0.0, 1.0);
    const reflMid = mix(sharedU.uSkyHorizon, sharedU.uSkyMid, smoothstep(0.0, 0.36, reflElev));
    const skyReflBase = mix(reflMid, sharedU.uSkyZenith, smoothstep(0.28, 0.92, reflElev));

    const foliageReflAmt = clamp(foliageReflectionNode, 0.0, 1.5).mul(reflZeroGate);
    const canopyUv = wpXZ.mul(0.09).add(vec2(waveN.x, waveN.z).mul(2.4));
    const canopyGrain = texture(wateryGrainTex, canopyUv).b;
    const canopyHorizonMask = float(1.0).sub(smoothstep(0.05, 0.52, reflElev));
    const grazingMask = pow(float(1.0).sub(ndv), 1.65);
    const canopyCov = clamp(
      smoothstep(0.34, 0.78, canopyGrain)
        .mul(canopyHorizonMask)
        .mul(grazingMask)
        .mul(foliageReflAmt)
        .mul(0.58),
      0.0,
      0.54
    );
    const summerCanopy = mix(vec3(0.05, 0.14, 0.09), vec3(0.14, 0.30, 0.15), canopyGrain);
    const autumnCanopy = mix(vec3(0.24, 0.12, 0.05), vec3(0.46, 0.28, 0.09), canopyGrain);
    const fallBlend = clamp(snowU.uFallAmount, 0.0, 1.0).mul(syncOnCol);
    const woodlandReflTint = mix(summerCanopy, autumnCanopy, fallBlend).mul(
      float(1.0).sub(sharedU.uNightFactor.mul(0.78))
    );
    const envReflCol = mix(skyReflBase, woodlandReflTint, canopyCov)
      .mul(float(1.0).sub(sharedU.uNightFactor.mul(0.72)))
      .mul(float(1.0).sub(rainOvercast.mul(0.32)));

    const fresnel = float(0.06).add(float(0.94).mul(pow(float(1.0).sub(ndv), 3.4)));
    const reflMixAmt = clamp(
      fresnel.mul(mix(0.94, 0.66, clarityClamped.mul(float(1.0).sub(depthNorm)))),
      0.0,
      0.92
    )
      .mul(clamp(reflGain, 0.0, 1.25))
      .mul(reflZeroGate)
      .mul(shoreSoft)
      .mul(openWaterVis)
      .mul(opacityVisGate);

    // Multi-Lobe Liquid Solar Specular:
    // 1) Crisp dancing pinpoint capillary glints (accentuated wave tilt catches sun cleanly)
    // 2) Broad silky liquid sheen across wave crests
    const sparkleN = normalize(vec3(waveN.x.mul(1.95), waveN.y, waveN.z.mul(1.95)));
    const halfVec = normalize(viewDir.add(sunDirN));
    const ndhSparkle = clamp(dot(sparkleN, halfVec), 0.0, 1.0);
    const ndhBroad = clamp(dot(waveN, halfVec), 0.0, 1.0);

    const r1 = mix(float(0.045), float(0.11), clamp(murkClamped.mul(0.45), 0.0, 0.6));
    const a1Sq = r1.mul(r1);
    const d1 = ndhSparkle.mul(ndhSparkle).mul(a1Sq.sub(1.0)).add(1.0);
    const ggxSparkle = min(
      float(3.8),
      a1Sq.div(max(float(0.0005), d1.mul(d1).mul(3.14159)))
    ).mul(0.66);

    const r2 = float(0.24);
    const a2Sq = r2.mul(r2);
    const d2 = ndhBroad.mul(ndhBroad).mul(a2Sq.sub(1.0)).add(1.0);
    const ggxSheen = min(
      float(1.6),
      a2Sq.div(max(float(0.002), d2.mul(d2).mul(3.14159)))
    ).mul(0.46);
    const broadGlint = pow(max(0.0, dot(reflDir, sunDirN)), 16.0).mul(0.48);

    const goldenHour = smoothstep(0.01, 0.22, sunDirN.y)
      .mul(float(1.0).sub(smoothstep(0.26, 0.62, sunDirN.y)))
      .mul(float(1.0).sub(sharedU.uNightFactor))
      .mul(syncOnCol);
    const glintWarmCol = mix(vec3(1.0, 0.99, 0.96), mix(sharedU.uSunColor, vec3(1.0, 0.72, 0.34), goldenHour.mul(0.68)), 0.55);
    const glintDayFactor = float(1.0)
      .sub(sharedU.uNightFactor.mul(0.88))
      .mul(float(1.0).sub(rainOvercast.mul(0.48)))
      .mul(float(1.0).add(goldenHour.mul(0.42)));
    const sunGlintBoost = clamp(sunGlintNode, 0.0, 1.8)
      .mul(float(0.38).add(reflGain.mul(0.65)))
      .mul(reflZeroGate)
      .mul(glintDayFactor)
      .mul(shoreSoft)
      .mul(openWaterVis)
      .mul(opacityVisGate);
    const moonGlintBoost = clamp(sunGlintNode, 0.0, 1.8)
      .mul(float(0.38).add(reflGain.mul(0.65)))
      .mul(reflZeroGate)
      .mul(sharedU.uNightFactor)
      .mul(syncOnCol)
      .mul(float(1.0).sub(rainOvercast.mul(0.6)))
      .mul(shoreSoft)
      .mul(openWaterVis)
      .mul(opacityVisGate)
      .mul(0.45);
    const sunGlintCol = glintWarmCol
      .mul(ggxSparkle.add(ggxSheen).add(broadGlint))
      .mul(sunGlintBoost)
      .add(vec3(0.68, 0.82, 1.0).mul(ggxSparkle.mul(0.85).add(broadGlint.mul(0.45))).mul(moonGlintBoost));

    // Gentle backlit shallow subsurface scatter
    const backLight = pow(clamp(dot(viewDir.negate(), sunDirN), 0.0, 1.0), 3.0);
    const sssMask = smoothstep(0.05, 0.65, float(1.0).sub(depthNorm))
      .mul(float(0.24).add(backLight.mul(0.76)))
      .mul(float(1.0).sub(sharedU.uNightFactor.mul(0.86)))
      .mul(float(1.0).sub(rainOvercast.mul(0.4)))
      .mul(shoreSoft)
      .mul(liquidWaveFactor)
      .mul(openWaterVis)
      .mul(opacityVisGate);
    const sssBaseCol = mix(
      mix(baseColorNode, vec3(0.10, 0.56, 0.58), 0.55),
      vec3(0.58, 0.44, 0.2),
      goldenHour.mul(0.48)
    );
    const sssScatter = sssBaseCol.mul(sssMask).mul(0.26);

    const opticalEmissive = causticSheen
      .add(sssScatter)
      .add(envReflCol.mul(reflMixAmt))
      .add(sunGlintCol)
      .mul(meshEdgeFeather)
      .toVar();

    if (selectedGlowNode) {
      opticalEmissive.addAssign(vec3(0.24, 0.08, 0.01).mul(selectedGlowNode));
    }

    const isUnderWater = smoothstep(0.05, -0.25, cameraPosition.y.sub(surfaceYNode));
    If(isUnderWater.greaterThan(0.01), () => {
      const raysAmt = clamp(underwaterRaysNode, 0.0, 1.6);
      const rayUv = wpXZ.mul(0.19).sub(flowVecNode.mul(timeNode.mul(0.08)));
      const rayTex1 = texture(wateryGrainTex, rayUv).b;
      const rayTex2 = texture(wateryGrainTex, rayUv.mul(1.72).add(vec2(timeNode.mul(0.03), timeNode.mul(-0.025)))).b;
      const shaftMask = pow(clamp(rayTex1.mul(rayTex2).mul(1.45), 0.0, 1.0), 1.6).mul(raysAmt);
      const ndvUnder = clamp(abs(dot(waveN, viewDir)), 0.0, 1.0);
      const snellCone = smoothstep(0.54, 0.72, ndvUnder);
      const snellSkyRim = skyReflBase.mul(snellCone.mul(0.55));
      const subSurfaceGlow = vec3(0.32, 0.72, 0.68).mul(shaftMask).add(snellSkyRim);
      opticalEmissive.assign(mix(opticalEmissive, subSurfaceGlow, isUnderWater.mul(0.8)));
    });

    If(iceFreeze.greaterThan(0.002), () => {
      const { localIceMask, snowCoatMask } = evalIceOverlayFactors(
        wpXZ,
        waterDepth,
        iceFreeze,
        packMode
      );
      const iceSpecular = envReflCol
        .mul(clamp(fresnel.mul(0.56).add(0.10), 0.0, 0.68))
        .mul(float(1.0).sub(snowCoatMask));
      opticalEmissive.assign(mix(opticalEmissive, iceSpecular, localIceMask));
    });

    return min(opticalEmissive, vec3(2.8));
  })();

  const roughnessNode = Fn(() => {
    const reflGain = clamp(surfaceReflectionNode, 0.0, 1.5);
    const liquidRough = mix(float(0.76), float(0.055), smoothstep(0.0, 0.22, reflGain));
    const iceFreeze = evalIceFactor(vec2(positionWorld.x, positionWorld.z));
    return mix(liquidRough, float(0.32), iceFreeze.mul(0.75));
  })();

  const clearcoatNode = Fn(() => {
    const wpXZ = vec2(positionWorld.x, positionWorld.z);
    const { shoreSoft } = evalWaterDepthSample(wpXZ);
    const meshEdgeFeather = evalMeshEdgeFeather(wpXZ);
    const reflGain = clamp(surfaceReflectionNode, 0.0, 1.5);
    const reflActive = smoothstep(0.02, 0.25, reflGain);
    const iceFreeze = evalIceFactor(wpXZ);
    const liquidCoat = float(1.0).mul(reflActive).mul(shoreSoft).mul(meshEdgeFeather);
    return mix(liquidCoat, float(0.28).mul(shoreSoft), iceFreeze);
  })();

  const clearcoatRoughnessNode = Fn(() => {
    const reflGain = clamp(surfaceReflectionNode, 0.0, 1.5);
    const liquidCoatRough = mix(float(0.38), float(0.042), smoothstep(0.02, 0.3, reflGain));
    const iceFreeze = evalIceFactor(vec2(positionWorld.x, positionWorld.z));
    return mix(liquidCoatRough, float(0.26), iceFreeze);
  })();

  return {
    positionNode,
    normalNode,
    colorNode,
    emissiveNode,
    roughnessNode,
    clearcoatNode,
    clearcoatRoughnessNode,
  };
}

export function xformTerrainUvTsl(uvNode: any, params: THREE.Vector4, rotRad: number) {
  const c = cos(float(rotRad));
  const s = sin(float(rotRad));
  const rx = uvNode.x.mul(c).sub(uvNode.y.mul(s));
  const ry = uvNode.x.mul(s).add(uvNode.y.mul(c));
  return vec2(rx, ry).mul(vec2(params.x, params.y)).add(vec2(params.z, params.w));
}

const _sampleIslandFloatUniform = uniform(0);

export function asIslandFloatUniformNode(
  u?: { value: number },
  fallback = 0
): typeof _sampleIslandFloatUniform {
  if (u && (u as unknown as { isNode?: boolean }).isNode) {
    return u as typeof _sampleIslandFloatUniform;
  }
  return uniform(u?.value ?? fallback);
}

export function resolveMountainNoiseIndex(noiseType?: MountainProfileConfig['noiseType']): number {
  if (noiseType === 'ridged') return 1;
  if (noiseType === 'billow') return 2;
  if (noiseType === 'terraced') return 3;
  return 0;
}

export function resolveDirtNoiseIndex(kind?: DirtAndRoadConfig['noiseKind']): number {
  if (kind === 'crackedEarth') return 1;
  if (kind === 'rockyGritty') return 2;
  if (kind === 'patchy') return 3;
  return 0;
}

function resolveRoadSurfaceStyleIndex(style?: DirtAndRoadConfig['surfaceTextureStyle']): number {
  if (style === 'smooth') return 0;
  if (style === 'grooved') return 1;
  if (style === 'bumpy') return 2;
  if (style === 'puddles') return 3;
  if (style === 'rocky') return 4;
  return 1;
}

export interface TerrainMaterialBundle {
  material: THREE.Material;
  updateMountainUniforms: (cfg?: MountainProfileConfig) => void;
  updateProceduralUniforms: (cfg?: ProceduralTerrainConfig) => void;
  updateTerrainQualityUniforms: (tier: TerrainQualityTier) => void;
  updateDirtUniforms: (cfg?: DirtAndRoadConfig) => void;
  updateTexturePaletteUniforms: (cfg?: TerrainTexturePaletteSettings) => void;
  updateUnderlayerUniforms: (contrast?: number, coverage?: number) => void;
  setCaveXRayMode: (enabled: boolean) => void;
  updateWorldMapUniforms: (ctx?: WorldMapRenderContext) => void;
  updateTallGrassColor: (hex?: string) => void;
  updateWaterShorelineUniforms: (cfg?: WaterMakerConfig) => void;
}

export function createTerrainMaterial(
  biomeGroundHex: string,
  biomeDetailHex: string,
  style: VisualStyleId,
  sceneryTextures?: Partial<Record<SceneryTextureSlot, SurfaceTextureSettings>>,
  timeUniform?: { value: number },
  windUniform?: { value: number },
  mountainConfig?: MountainProfileConfig,
  dirtConfig?: DirtAndRoadConfig,
  worldMapContext?: WorldMapRenderContext,
  tallGrassPatchHex = '#76BD44',
  proceduralConfig?: ProceduralTerrainConfig,
  terrainQuality: TerrainQualityTier = 'balanced',
  underlayerContrast = 0.92,
  climateTex?: THREE.DataTexture,
  terrainWorldRadius = 156,
  texturePaletteSettings?: TerrainTexturePaletteSettings,
  isFreeformBareEarth = false,
  underlayerCoverage = 1.0,
  waterMakerConfig?: WaterMakerConfig
): TerrainMaterialBundle {
  const atlas = getTerrainTextureAtlas();
  const grassTint = new THREE.Color(biomeGroundHex);
  const mossTint = new THREE.Color(biomeDetailHex).lerp(new THREE.Color('#3C8D4B'), 0.45);
  const mtnCfg = mountainConfig ?? createDefaultMountainConfig();
  const procCfg = proceduralConfig ?? createDefaultProceduralConfig();
  const dCfg = dirtConfig ?? createDefaultDirtAndRoadConfig();
  const palCfg = resolveTexturePaletteSettings(texturePaletteSettings);
  const uTallGrassPatchCol = uniform(new THREE.Color(tallGrassPatchHex));

  // Per-texture tactile material & up-close gameplay uniforms
  const uSnowStyle = uniform(new THREE.Vector3(palCfg.snow.finish, palCfg.snow.sparkle, palCfg.snow.relief));
  const uMossStyle = uniform(
    new THREE.Vector4(palCfg.moss.style, palCfg.moss.hueShift, palCfg.moss.clumpSpread, palCfg.moss.fuzziness)
  );
  const uRockStyle = uniform(new THREE.Vector3(palCfg.rocks.style, palCfg.rocks.reflectivity, palCfg.rocks.relief));
  const uCracksStyle = uniform(
    new THREE.Vector3(palCfg.cracks.pattern, palCfg.cracks.depthDarkness, palCfg.cracks.chipWidth)
  );
  const uPebblesStyle = uniform(
    new THREE.Vector4(
      palCfg.pebbles.smoothness,
      palCfg.pebbles.sizeUniformity,
      palCfg.pebbles.density,
      palCfg.pebbles.bump
    )
  );
  const uSandStyle = uniform(new THREE.Vector3(palCfg.sand.warmthHue, palCfg.sand.grainRipple, palCfg.sand.wetSheen));
  const uSoilStyle = uniform(new THREE.Vector3(palCfg.soil.earthTone, palCfg.soil.clumpFurrow, palCfg.soil.gritRelief));
  const uDirtStyle = uniform(new THREE.Vector3(palCfg.dirt.warmthTone, palCfg.dirt.trailGrit, palCfg.dirt.bumpRelief));
  const uGrassStyle = uniform(
    new THREE.Vector3(palCfg.grass.hueVariation, palCfg.grass.bladeDetail, palCfg.grass.patchDapple)
  );
  const uLeavesStyle = uniform(new THREE.Vector3(palCfg.leaves.autumnHueMix, palCfg.leaves.crunchRelief, 0));
  const uAtmosphereMoistureTint = uniform(palCfg.atmosphereMoistureTint !== false ? 1.0 : 0.0);

  const uMtnRockH = uniform(mtnCfg.rockStartHeight);
  const uMtnSnowH = uniform(mtnCfg.snowStartHeight);
  const uMtnBandSoftness = uniform(Math.max(0.18, mtnCfg.bandTransition * 3.8));
  const uMtnNoiseScale = uniform(mtnCfg.noiseScale);
  const uMtnNoiseMode = uniform(resolveMountainNoiseIndex(mtnCfg.noiseType));
  const uMtnRoughness = uniform(mtnCfg.roughness);
  const uMtnRandomness = uniform(mtnCfg.randomness);

  const uProcCliffThreshold = uniform(procCfg.cliffSlopeThreshold);
  const uProcAutoSlopeBlend = uniform(procCfg.autoSlopeBlend);
  const uProcTriplanarStrength = uniform(procCfg.triplanarStrength);
  const uProcMicroNormal = uniform(procCfg.microNormalStrength);
  const uProcCurvatureMoss = uniform(procCfg.curvatureMoss);
  const uTerrainDetailLevel = uniform(resolveTerrainQualityThresholds(terrainQuality).detailLevel);

  const inferDirtTextureId = (dc?: DirtAndRoadConfig): DirtAndRoadConfig['dirtTextureId'] => {
    if (dc?.dirtTextureId) return dc.dirtTextureId;
    if (dc?.noiseKind === 'crackedEarth') return 'crackedEarth';
    if (dc?.noiseKind === 'fineLoam') return 'countryTrail';
    if (dc?.noiseKind === 'patchy') return 'forestGround';
    return 'deepRockyLoam';
  };
  const uDirtTexLayer = uniform(resolveGroundTextureLayer(inferDirtTextureId(dCfg)), 'int');
  const uDirtHeroCol = uniform(new THREE.Color(dCfg.heroColor));
  const uDirtSecCol = uniform(new THREE.Color(dCfg.secondaryColor));
  const uDirtShoreCol = uniform(new THREE.Color(dCfg.shoreEarthColor ?? '#362216'));
  const uDirtAltMix = uniform(
    new THREE.Vector3(
      dCfg.heroAltitudeMix ?? 0.50,
      dCfg.secondaryAltitudeMix ?? 0.68,
      dCfg.shoreAltitudeMix ?? 0.48
    )
  );
  const uDirtEdgeRoughness = uniform(dCfg.edgeRoughness ?? 0.68);
  const uDirtSurfaceStyle = uniform(resolveRoadSurfaceStyleIndex(dCfg.surfaceTextureStyle));
  const uDirtRutStrength = uniform(dCfg.roadRutDepth ?? 0.42);
  const uDirtUseCustom = uniform(1);
  const uDirtNoiseKind = uniform(resolveDirtNoiseIndex(dCfg.noiseKind));
  const uDirtNoiseContrast = uniform(dCfg.noiseContrast);
  const uDirtBumpStrength = uniform(dCfg.bumpStrength);
  const uDirtDegrade = uniform(dCfg.degradeAmount);
  const uDirtPuddleDensity = uniform(dCfg.puddleDensity ?? 0.48);
  const uDirtPuddleScale = uniform(Math.max(0.35, dCfg.puddleScale ?? 1.0));
  const uIsFreeformBareEarth = uniform(isFreeformBareEarth ? 1.0 : 0.0);
  const uUnderlayerContrast = uniform(underlayerContrast);
  const uUnderlayerCoverage = uniform(THREE.MathUtils.clamp(underlayerCoverage, 0, 1));
  const uCaveXRayMode = uniform(0);
  // x: shoreWetness (0..1.5), y: shoreGravelMix (0..1.5), z: rockMossLichen, w: boulderWaterline
  const uShoreConfig = uniform(
    new THREE.Vector4(
      waterMakerConfig?.shoreWetness ?? 0.94,
      waterMakerConfig?.shoreGravelMix ?? 0.72,
      waterMakerConfig?.rockMossLichen ?? 0.95,
      waterMakerConfig?.boulderWaterline ?? 1.0
    )
  );
  // x: shoreMarginDepth (0..2.0), y: active stream/water elevation offset above sea level
  const uShoreMarginDepth = uniform(waterMakerConfig?.shoreMarginDepth ?? 1.0);
  const uShoreWaterY = uniform(
    IslandTerrain.waterLevel + Math.max(-2.0, waterMakerConfig?.waterLevelOffset ?? 0)
  );

  const uWorldMapMode = uniform(worldMapContext?.mode === 'worldMap' ? 1 : 0);
  const uGrayOtherLand = uniform(
    worldMapContext?.mode === 'land' &&
      worldMapContext?.worldMap &&
      (worldMapContext.activeRegionCode ?? 0) > 0
      ? 1
      : 0
  );

  const customGrass = getProcessedSurfaceTextures(sceneryTextures?.grass);
  const customPath = getProcessedSurfaceTextures(sceneryTextures?.pathRoad);
  const customRock = getProcessedSurfaceTextures(sceneryTextures?.rocks);

  const grassUv = customGrass
    ? new THREE.Vector4(
        customGrass.settings.repeatX,
        customGrass.settings.repeatY,
        customGrass.settings.offsetX,
        customGrass.settings.offsetY
      )
    : new THREE.Vector4(1.85, 1.85, 0, 0);
  const grassRot = customGrass ? THREE.MathUtils.degToRad(customGrass.settings.rotationDeg ?? 0) : 0;
  const grassTintStrength = customGrass ? THREE.MathUtils.clamp(customGrass.settings.tintStrength ?? 0.22, 0, 1) : 0.44;

  const pathUv = customPath
    ? new THREE.Vector4(
        customPath.settings.repeatX,
        customPath.settings.repeatY,
        customPath.settings.offsetX,
        customPath.settings.offsetY
      )
    : new THREE.Vector4(1.25, 1.25, 0, 0);
  const cobbleUv = customPath ? pathUv.clone() : new THREE.Vector4(2.75, 2.75, 0, 0);
  const pathRot = customPath ? THREE.MathUtils.degToRad(customPath.settings.rotationDeg ?? 0) : 0;

  const rockUv = customRock
    ? new THREE.Vector4(
        customRock.settings.repeatX,
        customRock.settings.repeatY,
        customRock.settings.offsetX,
        customRock.settings.offsetY
      )
    : new THREE.Vector4(1.15, 1.15, 0, 0);
  const rockRot = customRock ? THREE.MathUtils.degToRad(customRock.settings.rotationDeg ?? 0) : 0;

  const uTime = asIslandFloatUniformNode(timeUniform, 0);
  const uWind = asIslandFloatUniformNode(windUniform, 0.45);
  const customGrassMap = customGrass?.map ?? null;
  const customRockMap = customRock?.map ?? null;
  const customPathMap = customPath?.map ?? null;

  // All 14 terrain materials share two DataArrayTextures (terrainColorArray & terrainBumpArray)
  // so WebGPU stays strictly below maxSampledTexturesPerShaderStage (16) alongside shadows + IBL.
  const sampleTerrainColor = (
    uvNode: any,
    dxNode: any,
    dyNode: any,
    layerNode: any,
    customMap?: THREE.Texture | null
  ) =>
    customMap
      ? texture(customMap, uvNode).grad(dxNode, dyNode)
      : texture(atlas.terrainColorArray, uvNode).depth(layerNode).grad(dxNode, dyNode);

  const sampleTerrainBump = (uvNode: any, dxNode: any, dyNode: any, layerNode: any) =>
    texture(atlas.terrainBumpArray, uvNode).depth(layerNode).grad(dxNode, dyNode);

  const isToon = style === 'celToon';

  // Shared bounded rain puddle mask: strictly flat dirt & rock surfaces (zero on grass),
  // discrete organic pools between ~0.75m (half human) and ~1.30m (3/4 human) wide that never merge.
  const evalRainPuddle = (
    wpXZ: any,
    vW0: any,
    vW1: any,
    vW2: any,
    slopeSin: any,
    wpY: any,
    rainStrength: any,
    notSnow: any
  ) => {
    const dirtAndRock = clamp(
      vW1.z.add(vW2.y).add(vW1.y).add(vW0.y.mul(0.85)).add(vW0.z),
      0.0,
      1.0
    );
    const grassAndFoliage = clamp(vW0.x.add(vW1.x).add(vW2.z).add(vW2.x), 0.0, 1.0);
    const surfaceMask = smoothstep(0.45, 0.72, dirtAndRock).mul(
      float(1.0).sub(smoothstep(0.12, 0.36, grassAndFoliage))
    );
    const flatGround = float(1.0).sub(smoothstep(0.04, 0.2, slopeSin));
    const aboveShore = step(-1.42, wpY);
    const eligible = surfaceMask.mul(flatGround).mul(aboveShore).mul(notSnow);

    const pCellSize = float(3.4);
    const pGrid = wpXZ.div(pCellSize);
    const pCellId = vec2(floor(pGrid.x), floor(pGrid.y));
    const pLocal = vec2(
      fract(pGrid.x).sub(0.5).mul(pCellSize),
      fract(pGrid.y).sub(0.5).mul(pCellSize)
    );

    const hSpawn = tHash21Tsl(pCellId.add(vec2(3.1, 7.7)));
    const hOffX = tHash21Tsl(pCellId.add(vec2(19.3, 5.1))).sub(0.5).mul(1.36);
    const hOffZ = tHash21Tsl(pCellId.add(vec2(11.7, 27.9))).sub(0.5).mul(1.36);
    const hSize = tHash21Tsl(pCellId.add(vec2(41.7, 13.5)));
    const hAngle = tHash21Tsl(pCellId.add(vec2(53.1, 29.4))).mul(6.28318);
    const hAspect = tHash21Tsl(pCellId.add(vec2(71.3, 17.9)));

    const rainGrow = smoothstep(0.08, 0.85, rainStrength);
    const spawnMask = step(mix(float(0.82), float(0.36), rainGrow), hSpawn);

    const ca = cos(hAngle);
    const sa = sin(hAngle);
    const dx = pLocal.x.sub(hOffX);
    const dz = pLocal.y.sub(hOffZ);
    const rx = dx.mul(ca).sub(dz.mul(sa));
    const rz = dx.mul(sa).add(dz.mul(ca));
    const aspect = mix(float(0.88), float(1.12), hAspect);
    const ellDist = length(vec2(rx.mul(aspect), rz.div(aspect)));

    const wobble = tNoise2DTsl(wpXZ.mul(1.85).add(vec2(5.2, 11.8)))
      .sub(0.5)
      .mul(0.15)
      .add(tNoise2DTsl(wpXZ.mul(3.9).sub(vec2(9.1, 4.3))).sub(0.5).mul(0.06));
    const distWarped = ellDist.add(wobble);

    // Radius 0.37m..0.58m -> diameter ~0.75m (half human) to ~1.30m (3/4 human), never larger
    const rad = mix(float(0.37), float(0.58), hSize).mul(
      mix(float(0.72), float(1.0), smoothstep(0.06, 0.72, rainStrength))
    );
    const mask = smoothstep(rad.add(0.045), rad.sub(0.03), distWarped).mul(spawnMask).mul(eligible);
    const rim = smoothstep(rad.add(0.13), rad.add(0.01), distWarped)
      .mul(float(1.0).sub(mask))
      .mul(spawnMask)
      .mul(eligible);

    return { eligible, mask, rim };
  };

  const terrainColorNode = Fn(() => {
    const vW0 = attribute('aW0', 'vec4');
    const vW1 = attribute('aW1', 'vec3');
    const vW2 = attribute('aW2', 'vec3');
    const wp = positionWorld;
    const wn = normalize(normalWorld);
    const wpXZ = vec2(wp.x, wp.z);

    // Fast 2-tap shared procedural fields (8 hashes total instead of 16, reused across all layers, banks, mountains & detail)
    const uvW = wpXZ.mul(0.16);
    const orgMacro = tNoise2DTsl(wpXZ.mul(0.22));
    const orgFine = tNoise2DTsl(wpXZ.mul(0.76).add(vec2(11.3, 4.7)));
    const rotWP = vec2(
      wp.x.mul(0.80).add(wp.z.mul(0.60)),
      wp.z.mul(0.80).sub(wp.x.mul(0.60))
    );
    const tuftNoise = orgFine.mul(0.62).add(tNoise2DTsl(rotWP.mul(1.18).add(vec2(27.4, 15.9))).mul(0.38));
    const edgeJitter = orgMacro.sub(0.5).mul(0.38).add(orgFine.sub(0.5).mul(0.22));

    const dapple1 = tNoise2DTsl(rotWP.mul(0.068).add(vec2(4.3, 19.1))).sub(0.5).mul(2.0);
    const dapple2 = tNoise2DTsl(vec2(wp.x.mul(-0.53).add(wp.z.mul(0.85)), wp.x.mul(0.85).add(wp.z.mul(0.53))).mul(0.145).add(vec2(31.7, 7.2))).sub(0.5);
    const meadowVar = float(0.94).add(dapple1.add(dapple2).mul(0.055)).add(orgFine.sub(0.5).mul(0.09));

    const slopeAmt = clamp(float(1.0).sub(abs(wn.y)), 0.0, 1.0);
    // True sine of slope angle (sin(theta) = sqrt(1 - ny^2)): 25 deg = 0.42, 35 deg = 0.57, 45 deg = 0.71
    const slopeSin = sqrt(clamp(float(1.0).sub(wn.y.mul(wn.y)), 0.0, 1.0));

    // Precompute bank, mountain rock, moss crevice, and snow masks so texture fetches are strictly branch-gated
    const marginDepthSpan = clamp(uShoreMarginDepth, 0.0, 2.2);
    const marginDepthActive = smoothstep(0.0, 0.06, marginDepthSpan);
    const seaElev = wp.y.add(1.65);
    const streamElev = wp.y.sub(uShoreWaterY);
    const bankHalfSpan = float(0.65).mul(mix(float(0.18), float(1.85), clamp(marginDepthSpan.mul(0.5), 0.0, 1.0)));
    const seaBankMask = float(1.0)
      .sub(
        smoothstep(
          float(0.08).add(edgeJitter.mul(0.4)),
          float(0.32).add(bankHalfSpan).add(edgeJitter.mul(0.65)),
          seaElev
        )
      )
      .mul(smoothstep(float(-0.25).sub(bankHalfSpan.mul(0.85)), float(-0.04), seaElev));
    const streamBankMask = float(1.0)
      .sub(
        smoothstep(
          float(0.04).add(edgeJitter.mul(0.28)),
          float(0.18).add(bankHalfSpan.mul(0.75)).add(edgeJitter.mul(0.45)),
          streamElev
        )
      )
      .mul(smoothstep(float(-0.20).sub(bankHalfSpan.mul(0.75)), float(-0.02), streamElev))
      .mul(smoothstep(0.01, 0.16, clamp(vW1.y.add(vW1.z).add(vW2.y).add(vW0.y), 0.0, 1.0)));
    const bankMask = max(seaBankMask, streamBankMask).mul(marginDepthActive);

    const mNoiseBase = orgMacro;
    const mRidged = float(1.0).sub(abs(mNoiseBase.mul(2.0).sub(1.0)));
    const mFineRidged = float(1.0).sub(abs(orgFine.mul(2.0).sub(1.0)));
    const mBillow = abs(mNoiseBase.mul(2.0).sub(1.0));
    const mTerraced = floor(mNoiseBase.mul(5.0)).div(5.0);
    const mNoise = select(
      uMtnNoiseMode.lessThan(0.5),
      mNoiseBase,
      select(
        uMtnNoiseMode.lessThan(1.5),
        mRidged,
        select(uMtnNoiseMode.lessThan(2.5), mBillow, mTerraced)
      )
    );
    const mAlt = wp.y.add(mNoise.sub(0.5).mul(3.6).mul(uMtnRandomness));
    const mRockBand = smoothstep(uMtnRockH.sub(uMtnBandSoftness), uMtnRockH.add(uMtnBandSoftness), mAlt);
    const mSnowBand = smoothstep(uMtnSnowH.sub(uMtnBandSoftness), uMtnSnowH.add(uMtnBandSoftness), mAlt);
    const slopeTrig = clamp(uProcCliffThreshold.add(edgeJitter.mul(0.09)), 0.22, 0.76);

    // Craggy mountain ridge ribs & terrace cliff risers that shed snow and expose chiseled granite
    const terraceStepPhase = fract(wp.y.mul(0.26).add(orgMacro.mul(0.75)).add(sin(wp.x.mul(0.05).sub(wp.z.mul(0.04))).mul(0.35)));
    const terraceRiserMask = smoothstep(0.54, 0.86, terraceStepPhase).mul( float(1.0).sub(smoothstep(0.90, 0.99, terraceStepPhase)) );
    const cragRibMask = smoothstep(0.46, 0.80, mRidged.mul(0.62).add(mFineRidged.mul(0.38)));
    const snowShedMask = clamp(
      smoothstep(0.24, 0.56, slopeSin)
        .mul(0.78)
        .add(cragRibMask.mul(smoothstep(0.14, 0.38, slopeSin)).mul(0.68))
        .add(terraceRiserMask.mul(0.64)),
      0.0,
      0.94
    );

    // Slope-driven switching between Grass (gentle), Scree (mid-slope talus), and Cliff (steep rock wall)
    // IMPORTANT: Preserve hand-painted textures (Grass, Sand, Rocks, Snow, Moss, Pebbles, Dirt, Leaves, Soil) so painted colors pop vividly in 3D!
    const handPaintedNonRockWeight = clamp(
      vW0.x.add(vW0.y).add(vW0.w).add(vW1.x).add(vW1.y).add(vW1.z).add(vW2.x).add(vW2.y).add(vW2.z),
      0.0,
      1.0
    );
    const dirtRoadPreserve = float(1.0)
      .sub(smoothstep(0.12, 0.52, clamp(vW1.z.add(vW2.y.mul(0.92)), 0.0, 1.0)).mul(0.95))
      .mul(float(1.0).sub(handPaintedNonRockWeight.mul(0.84)));
    const screeSlopeBand = smoothstep(slopeTrig.sub(0.16), slopeTrig.sub(0.02), slopeSin)
      .mul(float(1.0).sub(smoothstep(slopeTrig.add(0.06), slopeTrig.add(0.22), slopeSin)))
      .mul(uProcAutoSlopeBlend);
    const highScreeApron = smoothstep(uMtnRockH.sub(uMtnBandSoftness.mul(1.35)), uMtnRockH.add(1.5), mAlt)
      .mul(smoothstep(0.16, 0.34, slopeSin))
      .mul(float(1.0).sub(smoothstep(slopeTrig.add(0.04), slopeTrig.add(0.20), slopeSin)));
    const screeCov = clamp(
      max(screeSlopeBand, highScreeApron.mul(0.78))
        .mul(smoothstep(0.28, 0.62, orgFine.mul(0.6).add(tuftNoise.mul(0.4)).add(0.18)))
        .mul(float(1.0).sub(mSnowBand.mul(float(1.0).sub(snowShedMask)).mul(0.75)))
        .mul(dirtRoadPreserve),
      0.0,
      1.0
    );
    const rockSlope = smoothstep(slopeTrig.sub(0.02), slopeTrig.add(0.18), slopeSin).mul(uProcAutoSlopeBlend);
    const highOutcropRock = mSnowBand.mul(snowShedMask).mul(0.55);
    const rockCov = clamp(
      max(rockSlope, highOutcropRock)
        .mul(float(1.0).sub(mSnowBand.mul(float(1.0).sub(snowShedMask)).mul(0.76)))
        .mul(dirtRoadPreserve),
      0.0,
      1.0
    );
    const snowCov = mSnowBand
      .mul(float(1.0).sub(snowShedMask.mul(0.84)))
      .mul(dirtRoadPreserve)
      .mul(0.25);

    // Dynamic weather snowfall coverage (branch-gated: 0 ALU when uSnowCoverage <= 0.002)
    const uSnow = getSharedSnowUniforms();
    const snowCovWeather = float(0.0).toVar();
    If(uSnow.uSnowCoverage.greaterThan(0.002), () => {
      const snowDriftField = orgMacro.mul(0.66).add(orgFine.mul(0.34));
      const elevFrost = clamp(wp.y.sub(0.8).mul(0.036), -0.05, 0.28);
      const effSnowCov = clamp(uSnow.uSnowCoverage.add(elevFrost.mul(uSnow.uSnowCoverage)), 0.0, 1.0);
      // Steep rocky cliffs shed snow more than gentle slopes/ledges, while roads keep subtle tracks until deeper snow
      const slopeResist = float(1.0).sub(smoothstep(0.32, 0.78, slopeSin).mul(float(0.86).sub(effSnowCov.mul(0.28))));
      const roadPresence = clamp(vW1.y.add(vW1.z.mul(0.75)).add(vW2.y.mul(0.55)), 0.0, 1.0);
      const roadThresholdOffset = roadPresence.mul(0.16).mul(float(1.0).sub(effSnowCov.mul(0.55)));
      const snowThresh = float(1.0).sub(effSnowCov).add(roadThresholdOffset);
      const patch = smoothstep(snowThresh.sub(0.26), snowThresh.add(0.16), snowDriftField.mul(0.68).add(slopeResist.mul(0.46)));
      const aboveWater = smoothstep(-1.42, -0.78, wp.y);
      snowCovWeather.assign(
        clamp(patch.mul(slopeResist).mul(aboveWater).mul(smoothstep(0.0, 0.12, uSnow.uSnowCoverage)), 0.0, 0.95)
      );
    });
    const totalSnowCov = max(snowCov, snowCovWeather);

    const creviceMossMask = smoothstep(0.2, 0.52, slopeSin)
      .mul(float(1.0).sub(smoothstep(0.54, 0.86, slopeSin)))
      .mul(smoothstep(0.46, 0.78, orgMacro))
      .mul(clamp(uProcCurvatureMoss, 0.0, 1.2))
      .mul(float(1.0).sub(mSnowBand))
      .mul(dirtRoadPreserve);

    const grassPresence = clamp(
      vW0.x.add(vW1.x.mul(0.75)).add(vW2.z).sub(bankMask.mul(0.65)),
      0.0,
      1.0
    );
    const dirtOrBankPresence = clamp(
      vW0.y.add(vW1.z).add(vW2.y).add(vW1.y.mul(0.75)).add(bankMask.mul(0.95)),
      0.0,
      1.0
    );
    const sodEdgeActive = grassPresence.greaterThan(0.02).and(dirtOrBankPresence.greaterThan(0.02));

    // Precompute UVs and screen-space partial derivatives in uniform control flow
    // so branch-gated texture().grad(dx, dy) calls compile to textureSampleGrad in WGSL (100% legal inside non-uniform If blocks)
    const dUvWX = dFdx(uvW);
    const dUvWY = dFdy(uvW);
    // Organic isotropic noise-driven domain warp + mirrored golden-angle rotations across 3 scales
    // so zero repeating grid rows, vertical seams, or directional bands appear in the meadow underlay.
    const gNoiseA = tNoise2DTsl(rotWP.mul(0.085).add(vec2(5.7, 13.4))).sub(0.5);
    const gNoiseB = tNoise2DTsl(rotWP.mul(0.145).add(vec2(29.1, 3.8))).sub(0.5);
    const gNoiseC = tNoise2DTsl(vec2(wpXZ.x.mul(-0.62).add(wpXZ.y.mul(0.78)), wpXZ.x.mul(0.78).add(wpXZ.y.mul(0.62))).mul(0.115).add(vec2(17.2, 41.6))).sub(0.5);
    const grassWarpA = vec2(gNoiseA, orgMacro.sub(0.5)).mul(0.34).add(vec2(orgFine.sub(0.5), gNoiseB).mul(0.09));
    const grassWarpB = vec2(gNoiseB.negate(), gNoiseC).mul(0.38).sub(vec2(orgMacro.sub(0.5), orgFine.sub(0.5)).mul(0.08));
    const grassWarpC = vec2(gNoiseC.negate(), gNoiseA.negate()).mul(0.31).add(vec2(orgFine.sub(0.5), gNoiseB).mul(0.07));

    const uvGrass = xformTerrainUvTsl(uvW.mul(0.94).add(grassWarpA), grassUv, grassRot + 0.21);
    const dUvGrassX = dFdx(uvGrass);
    const dUvGrassY = dFdy(uvGrass);
    const uvGrassAlt = xformTerrainUvTsl(
      vec2(uvW.x.negate(), uvW.y).mul(0.73).add(vec2(17.3, 9.1)).add(grassWarpB),
      grassUv,
      grassRot + 1.29
    );
    const dUvGrassAltX = dFdx(uvGrassAlt);
    const dUvGrassAltY = dFdy(uvGrassAlt);
    const uvGrassMacro = xformTerrainUvTsl(
      vec2(uvW.x, uvW.y.negate()).mul(1.31).add(vec2(41.7, 23.9)).add(grassWarpC),
      grassUv,
      grassRot + 2.43
    );
    const dUvGrassMacroX = dFdx(uvGrassMacro);
    const dUvGrassMacroY = dFdy(uvGrassMacro);
    const rockWarp = vec2(orgMacro.sub(0.5), orgFine.sub(0.5)).mul(0.045);
    const uvRock = xformTerrainUvTsl(uvW.mul(1.35).add(rockWarp), rockUv, rockRot);
    const dUvRockX = dFdx(uvRock);
    const dUvRockY = dFdy(uvRock);
    const uvRockAlt = xformTerrainUvTsl(uvW.mul(0.62).add(vec2(13.7, 21.4)).sub(rockWarp), rockUv, rockRot + 0.64);
    const dUvRockAltX = dFdx(uvRockAlt);
    const dUvRockAltY = dFdy(uvRockAlt);
    const uvRockTriX = xformTerrainUvTsl(vec2(wp.z, wp.y).mul(0.24), rockUv, rockRot);
    const dUvRockTriXX = dFdx(uvRockTriX);
    const dUvRockTriXY = dFdy(uvRockTriX);
    const uvRockTriZ = xformTerrainUvTsl(vec2(wp.x, wp.y).mul(0.24), rockUv, rockRot);
    const dUvRockTriZX = dFdx(uvRockTriZ);
    const dUvRockTriZY = dFdy(uvRockTriZ);
    const uvSnow = uvW.mul(0.95).add(rockWarp.mul(0.8));
    const dUvSnowX = dFdx(uvSnow);
    const dUvSnowY = dFdy(uvSnow);
    const uvSnowAlt = xformTerrainUvTsl(uvW.mul(0.52).add(vec2(23.1, 14.8)), new THREE.Vector4(1, 1, 0, 0), 0.71);
    const dUvSnowAltX = dFdx(uvSnowAlt);
    const dUvSnowAltY = dFdy(uvSnowAlt);
    const uvCobble = xformTerrainUvTsl(uvW.add(rockWarp.mul(0.35)), cobbleUv, pathRot);
    const dUvCobbleX = dFdx(uvCobble);
    const dUvCobbleY = dFdy(uvCobble);
    const uvCobbleAlt = xformTerrainUvTsl(
      uvW.mul(0.71).add(vec2(11.4, 19.7)).sub(rockWarp.mul(0.28)),
      cobbleUv,
      pathRot + 0.79
    );
    const dUvCobbleAltX = dFdx(uvCobbleAlt);
    const dUvCobbleAltY = dFdy(uvCobbleAlt);
    const uvDirt = xformTerrainUvTsl(uvW, pathUv, pathRot);
    const dUvDirtX = dFdx(uvDirt);
    const dUvDirtY = dFdy(uvDirt);
    const uvDirtAlt = xformTerrainUvTsl(uvW.mul(0.59).add(vec2(7.9, 15.2)), pathUv, pathRot + 0.68);
    const dUvDirtAltX = dFdx(uvDirtAlt);
    const dUvDirtAltY = dFdy(uvDirtAlt);

    const antiTileBlend = smoothstep(0.22, 0.78, orgMacro.mul(0.7).add(orgFine.mul(0.3)));

    // 1-tap hardware bilinear lookup on regional climate ecotone map
    const climRes = float(CLIMATE_TEX_SIZE);
    const climateUvRaw = clamp(
      wpXZ.add(float(terrainWorldRadius)).div(float(terrainWorldRadius * 2.0)),
      vec2(0.0),
      vec2(1.0)
    );
    const climateUv = climateUvRaw.mul(climRes.sub(1.0)).add(0.5).div(climRes);
    const climateSample = climateTex
      ? texture(climateTex, climateUv)
      : vec4(0.75, 0.56, 0.28, 0.18);
    const climLush = climateSample.r;
    const climWarm = climateSample.g;
    const climHumid = climateSample.b;
    const climShade = climateSample.a;

    // Branch-gated splat layer texture samples with custom per-texture material controls
    const cGrass = vec3(0.32, 0.64, 0.25).toVar();
    const cGrassFineVar = vec3(0.32, 0.64, 0.25).toVar();
    const grassNeeded = vW0.x
      .greaterThan(0.002)
      .or(vW1.x.greaterThan(0.002))
      .or(vW2.z.greaterThan(0.002))
      .or(bankMask.greaterThan(0.01))
      .or(creviceMossMask.greaterThan(0.01))
      .or(sodEdgeActive);
    If(grassNeeded, () => {
      const gTint = mix(
        vec3(1.0),
        vec3(grassTint.r, grassTint.g, grassTint.b),
        float(grassTintStrength)
      );
      const cGrassA = sampleTerrainColor(uvGrass, dUvGrassX, dUvGrassY, int(TERRAIN_TEX_LAYER.GRASS), customGrassMap).rgb;
      const cGrassB = sampleTerrainColor(uvGrassAlt, dUvGrassAltX, dUvGrassAltY, int(TERRAIN_TEX_LAYER.GRASS), customGrassMap).rgb;
      const cGrassC = sampleTerrainColor(uvGrassMacro, dUvGrassMacroX, dUvGrassMacroY, int(TERRAIN_TEX_LAYER.GRASS), customGrassMap).rgb;

      // Competing non-periodic organic patch weights + blade-brightness height-blending
      // so patches trade cleanly between 3 distinct orientations (never ghosting a fixed base grid!).
      const lumA = cGrassA.r.mul(0.299).add(cGrassA.g.mul(0.587)).add(cGrassA.b.mul(0.114));
      const lumB = cGrassB.r.mul(0.299).add(cGrassB.g.mul(0.587)).add(cGrassB.b.mul(0.114));
      const lumC = cGrassC.r.mul(0.299).add(cGrassC.g.mul(0.587)).add(cGrassC.b.mul(0.114));

      const pRawA = gNoiseA.add(0.5).mul(0.58).add(orgMacro.mul(0.42));
      const pRawB = gNoiseB.add(0.5).mul(0.58).add(orgFine.mul(0.42));
      const pRawC = gNoiseC.add(0.5).mul(0.58).add(float(1.0).sub(orgMacro).mul(0.42));

      const wExpA = pow(max(float(0.0001), pRawA.add(lumA.mul(0.26))), float(3.2));
      const wExpB = pow(max(float(0.0001), pRawB.add(lumB.mul(0.26))), float(3.2));
      const wExpC = pow(max(float(0.0001), pRawC.add(lumC.mul(0.26))), float(3.2));
      const wNorm = float(1.0).div(wExpA.add(wExpB).add(wExpC));
      const cGrassBlended = cGrassA
        .mul(wExpA.mul(wNorm))
        .add(cGrassB.mul(wExpB.mul(wNorm)))
        .add(cGrassC.mul(wExpC.mul(wNorm)));

      const cGrassMacro = customGrass
        ? cGrassBlended
        : cGrassBlended.mul(1.12).add(vec3(0.022, 0.048, 0.010));

      // Broad non-repeating storybook meadow tone breakup using rotated noise fields
      const meadowDriftA = dapple1.mul(0.5).add(0.5);
      const meadowDriftB = dapple2.add(0.5);
      const cloverTone = mix(vec3(0.92, 0.99, 0.89), vec3(1.06, 1.04, 0.86), meadowDriftA.mul(0.6).add(meadowDriftB.mul(0.4)));

      const grassUnderlay = float(0.84)
        .add(tuftNoise.mul(float(0.16).add(uGrassStyle.y.mul(0.24))))
        .mul(float(0.86).add(orgMacro.mul(float(0.14).add(uGrassStyle.z.mul(0.24)))));
      const userGrassHueTint = mix(
        vec3(0.82, 1.06, 0.86),
        vec3(1.16, 1.08, 0.72),
        clamp(uGrassStyle.x, 0.0, 1.0)
      );
      const warmMeadowShift = mix(
        vec3(1.0),
        vec3(1.12, 1.05, 0.79),
        smoothstep(0.52, 0.88, climWarm).mul(0.45)
      );
      const regionalGrassTint = customGrass
        ? mix(vec3(1.0), warmMeadowShift.mul(userGrassHueTint).mul(cloverTone), float(grassTintStrength))
        : warmMeadowShift.mul(userGrassHueTint).mul(cloverTone);
      const customUnderlay = customGrass
        ? mix(float(1.0), grassUnderlay, float(0.35 + grassTintStrength * 0.45))
        : grassUnderlay;
      cGrassFineVar.assign(cGrassMacro);
      cGrass.assign(cGrassMacro.mul(gTint).mul(regionalGrassTint).mul(meadowVar).mul(customUnderlay));
    });

    // SAND (Layer 1): Vivid shell-white / golden beach / desert ochre sand with wind ripples & sparkle
    const cSand = vec3(0.86, 0.73, 0.51).toVar();
    const sandNeeded = vW0.y.greaterThan(0.002).or(bankMask.greaterThan(0.01));
    If(sandNeeded, () => {
      const uvSandA = uvW.mul(1.32);
      const uvSandB = uvDirtAlt.mul(0.86);
      const cSandA = sampleTerrainColor(uvSandA, dUvWX.mul(1.32), dUvWY.mul(1.32), int(TERRAIN_TEX_LAYER.SAND)).rgb;
      const cSandB = sampleTerrainColor(uvSandB, dUvDirtAltX.mul(0.86), dUvDirtAltY.mul(0.86), int(TERRAIN_TEX_LAYER.SAND)).rgb;
      const cSandTex = mix(cSandA, cSandB, antiTileBlend.mul(0.45));
      const sandBumpH = sampleTerrainBump(uvSandA, dUvWX.mul(1.32), dUvWY.mul(1.32), int(TERRAIN_TEX_LAYER.SAND)).r;
      const sandGrainCavity = mix(float(0.80), float(1.16), smoothstep(0.18, 0.86, sandBumpH));
      const sandTonePalette = mix(
        vec3(1.06, 1.04, 0.98),
        mix(vec3(1.02, 0.92, 0.74), vec3(0.98, 0.72, 0.44), smoothstep(0.5, 1.0, uSandStyle.x)),
        smoothstep(0.0, 0.5, uSandStyle.x)
      );
      const rippleWave = sin(
        wp.x.mul(3.4).add(wp.z.mul(2.1)).add(sin(wp.z.mul(1.2)).mul(1.6)).add(orgFine.mul(2.2))
      )
        .mul(0.5)
        .add(0.5);
      const rippleShade = mix(
        float(1.0),
        float(0.88).add(rippleWave.mul(0.22)),
        clamp(uSandStyle.y, 0.0, 1.0)
      );
      const sandSparkle = smoothstep(0.74, 0.96, tuftNoise).mul(uSandStyle.z.mul(0.20));
      const cSandRaw = cSandTex
        .mul(sandTonePalette)
        .mul(sandGrainCavity)
        .mul(rippleShade)
        .add(vec3(sandSparkle));
      cSand.assign(cSandRaw);
    });

    // ROCKS (Layer 2): Craggy Alpine (0.0) ↔ Smooth River Stone (0.33) ↔ Stratified Layers (0.67) ↔ Cartoon Pattern (1.0)
    const cRock = vec3(0.52, 0.55, 0.60).toVar();
    const cScree = vec3(0.46, 0.44, 0.41).toVar();
    const rockNeeded = vW0.z
      .greaterThan(0.002)
      .or(vW0.w.greaterThan(0.002))
      .or(rockCov.greaterThan(0.005))
      .or(screeCov.greaterThan(0.005));
    If(rockNeeded, () => {
      const cRockFlatA = sampleTerrainColor(uvRock, dUvRockX, dUvRockY, int(TERRAIN_TEX_LAYER.ALPINE_ROCK), customRockMap).rgb;
      const cRockFlatB = sampleTerrainColor(uvRockAlt, dUvRockAltX, dUvRockAltY, int(TERRAIN_TEX_LAYER.ALPINE_ROCK), customRockMap).rgb;
      const cRockFlat = mix(cRockFlatA, cRockFlatB, antiTileBlend.mul(0.54));
      const cRockFinal = cRockFlat.toVar();
      If(slopeSin.greaterThan(0.12), () => {
        const triWeightsRaw = pow(abs(wn).add(vec3(0.05)), vec3(3.4));
        const triWeights = triWeightsRaw.div(
          triWeightsRaw.x.add(triWeightsRaw.y).add(triWeightsRaw.z).add(0.0001)
        );
        const cRockTri = sampleTerrainColor(
          uvRockTriX,
          dUvRockTriXX,
          dUvRockTriXY,
          int(TERRAIN_TEX_LAYER.ALPINE_ROCK),
          customRockMap
        )
          .rgb.mul(triWeights.x)
          .add(cRockFlat.mul(triWeights.y))
          .add(
            sampleTerrainColor(
              uvRockTriZ,
              dUvRockTriZX,
              dUvRockTriZY,
              int(TERRAIN_TEX_LAYER.ALPINE_ROCK),
              customRockMap
            ).rgb.mul(triWeights.z)
          );
        const rockWallMix = mix(cRockFlat, cRockTri, clamp(uProcTriplanarStrength, 0.0, 1.0));
        cRockFinal.assign(mix(cRockFlat, rockWallMix, smoothstep(0.12, 0.42, slopeSin)));
      });
      const rockStyleV = clamp(uRockStyle.x, 0.0, 1.0);
      const rockReliefV = clamp(uRockStyle.z, 0.0, 1.0);
      const isSmoothStone = smoothstep(0.12, 0.36, rockStyleV).mul(float(1.0).sub(smoothstep(0.48, 0.68, rockStyleV)));
      const isStratified = smoothstep(0.45, 0.68, rockStyleV).mul(float(1.0).sub(smoothstep(0.78, 0.95, rockStyleV)));
      const isCartoonRock = smoothstep(0.72, 0.96, rockStyleV);

      const bandElev = wp.y.add(orgMacro.sub(0.5).mul(2.8)).add(sin(wp.x.mul(0.045).sub(wp.z.mul(0.038))).mul(1.35));
      const bandPhase = fract(bandElev.mul(mix(float(0.32), float(0.85), isStratified)));
      const lowerGraniteBand = smoothstep(0.0, 0.26, bandPhase).mul(float(1.0).sub(smoothstep(0.30, 0.54, bandPhase)));
      const midQuartzVein = smoothstep(0.44, 0.54, bandPhase).mul(float(1.0).sub(smoothstep(0.56, 0.68, bandPhase)));
      const upperBasaltBand = smoothstep(0.66, 0.86, bandPhase);
      const heightColorBand = mix(
        vec3(0.84, 0.88, 0.94),
        vec3(1.06, 0.98, 0.88),
        lowerGraniteBand.mul(0.78)
      );
      const heightColorBand2 = mix(
        heightColorBand,
        vec3(1.18, 1.16, 1.10),
        midQuartzVein.mul(0.76)
      );
      const heightColorBandFinal = mix(
        heightColorBand2,
        vec3(0.64, 0.72, 0.84),
        upperBasaltBand.mul(0.80)
      );

      const strataWave = sin(wp.y.mul(mix(float(2.35), float(5.2), isStratified)).add(orgMacro.mul(5.2)))
        .mul(mix(float(0.22), float(0.42), isStratified))
        .add(sin(wp.y.mul(5.4).add(orgFine.mul(3.8))).mul(0.11));
      const chiseledFacet = mRidged.mul(0.55).add(mFineRidged.mul(0.45)).sub(0.48).mul(mix(float(0.52), float(0.08), isSmoothStone)).mul(float(0.55).add(rockReliefV.mul(0.75)));
      const cartoonSteps = floor(mRidged.mul(4.0)).div(3.0).sub(0.5).mul(0.45);
      const strata = clamp(
        float(0.96).add(strataWave.mul(float(1.0).sub(isSmoothStone.mul(0.75)))).add(mix(chiseledFacet, cartoonSteps, isCartoonRock)),
        0.52,
        1.42
      );

      const shelfUndercut = smoothstep(0.68, 0.95, fract(bandElev.mul(0.44))).mul(smoothstep(0.22, 0.64, slopeSin));
      const fractureCrevice = float(1.0)
        .sub(smoothstep(0.16, 0.54, mRidged.mul(0.65).add(mFineRidged.mul(0.35))))
        .mul(float(0.68).add(float(1.0).sub(orgFine).mul(0.32)));
      const creviceDarkMask = clamp(
        fractureCrevice
          .mul(0.64)
          .add(shelfUndercut.mul(0.52))
          .mul(float(0.45).add(rockReliefV.mul(0.75)))
          .mul(float(1.0).sub(isSmoothStone.mul(0.65))),
        0.0,
        0.84
      );
      const creviceTint = mix(vec3(1.08, 1.10, 1.14), vec3(0.24, 0.29, 0.38), creviceDarkMask);
      const baseRockShaded = cRockFinal
        .mul(heightColorBandFinal)
        .mul(strata)
        .mul(creviceTint)
        .mul(float(1.0).add(mNoise.sub(0.5).mul(0.38).mul(uMtnRoughness)));
      cRock.assign(baseRockShaded);

      const screePebble = smoothstep(0.34, 0.74, tuftNoise.mul(0.65).add(orgFine.mul(0.35)));
      const screeTalusCol = mix(
        baseRockShaded.mul(vec3(0.78, 0.75, 0.70)),
        baseRockShaded.mul(vec3(1.08, 1.03, 0.95)),
        screePebble
      ).mul(mix(vec3(1.0), vec3(0.46, 0.45, 0.44), float(1.0).sub(screePebble).mul(0.48)));
      cScree.assign(screeTalusCol);
    });

    // SNOW (Layer 3): Soft Flat Powder (0.0) ↔ Melted Specular Slush (0.5) ↔ Sparkling Icy Blue-White Crust (1.0)
    const cSnow = vec3(0.95, 0.98, 1.0).toVar();
    If(vW0.w.greaterThan(0.002).or(totalSnowCov.greaterThan(0.005)), () => {
      const snowA = sampleTerrainColor(uvSnow, dUvSnowX, dUvSnowY, int(TERRAIN_TEX_LAYER.SNOW)).rgb;
      const snowB = sampleTerrainColor(uvSnowAlt, dUvSnowAltX, dUvSnowAltY, int(TERRAIN_TEX_LAYER.SNOW)).rgb;
      const snowBase = mix(snowA, snowB, antiTileBlend.mul(0.52)).mul(float(0.96).add(orgFine.mul(0.09)));
      const sastrugiStreak = sin(
        wp.x.mul(0.28).add(wp.z.mul(0.21)).add(orgMacro.mul(5.2)).add(sin(wp.z.mul(0.09)).mul(1.8))
      )
        .mul(0.5)
        .add(0.5);
      const driftRidge = smoothstep(0.16, 0.84, sastrugiStreak.mul(0.64).add(mFineRidged.mul(0.36)));
      const icyTint = mix(
        vec3(0.84, 0.90, 0.97),
        vec3(0.62, 0.82, 0.99),
        clamp(uSnowStyle.x, 0.0, 1.0)
      );
      const driftedSnow = mix(
        icyTint,
        snowBase.mul(vec3(1.06, 1.08, 1.12)),
        mix(float(0.65), driftRidge, clamp(uSnowStyle.z, 0.0, 1.0))
      );
      const sparkleGrain = sin(wp.x.mul(18.5).add(cos(wp.z.mul(17.2)).mul(4.1)))
        .mul(cos(wp.z.mul(19.4).sub(wp.x.mul(14.7))))
        .mul(0.5)
        .add(0.5);
      const powderSheen = smoothstep(0.68, 0.95, sparkleGrain.mul(0.65).add(tuftNoise.mul(0.35)))
        .mul(float(0.05).add(uSnowStyle.y.mul(0.25)));
      cSnow.assign(driftedSnow.add(vec3(powderSheen)));
    });

    // MOSS (Layer 4 & Weathering Moss): Velvet Clumps (0.0) ↔ Thin Stained Lichen (0.5) ↔ Fuzzy Forest Carpet (1.0)
    const cMoss = vec3(0.22, 0.56, 0.24).toVar();
    const mossNeeded = vW1.x
      .greaterThan(0.002)
      .or(bankMask.greaterThan(0.01))
      .or(creviceMossMask.greaterThan(0.005))
      .or(sodEdgeActive);
    If(mossNeeded, () => {
      const clumpScale = mix(float(2.4), float(0.75), clamp(uMossStyle.z, 0.0, 1.0));
      const clumpField = sin(wp.x.mul(clumpScale).add(cos(wp.z.mul(clumpScale)).mul(1.5)))
        .mul(cos(wp.z.mul(clumpScale.mul(1.1)).sub(wp.x.mul(clumpScale.mul(0.6)))))
        .mul(0.5)
        .add(0.5);
      const uvMossA = uvW.mul(1.38);
      const uvMossB = uvDirtAlt.mul(0.92);
      const cMossA = sampleTerrainColor(uvMossA, dUvWX.mul(1.38), dUvWY.mul(1.38), int(TERRAIN_TEX_LAYER.MOSS)).rgb;
      const cMossB = sampleTerrainColor(uvMossB, dUvDirtAltX.mul(0.92), dUvDirtAltY.mul(0.92), int(TERRAIN_TEX_LAYER.MOSS)).rgb;
      const cMossTex = mix(cMossA, cMossB, antiTileBlend.mul(0.42));
      const mossBumpH = sampleTerrainBump(uvMossA, dUvWX.mul(1.38), dUvWY.mul(1.38), int(TERRAIN_TEX_LAYER.MOSS)).r;
      const mossCavity = mix(float(0.68), float(1.22), smoothstep(0.16, 0.86, mossBumpH));
      const deepEmerald = vec3(0.86, 1.08, 0.88);
      const goldenLichen = vec3(1.28, 1.24, 0.64);
      const mossTargetTint = mix(deepEmerald, goldenLichen, clamp(uMossStyle.y.mul(0.85).add(clumpField.mul(0.20)), 0.0, 1.0));
      const clumpCushionShade = mix(
        float(0.80).add(smoothstep(0.25, 0.82, clumpField).mul(0.36)),
        float(0.92).add(tuftNoise.sub(0.5).mul(uMossStyle.w.mul(0.32))),
        clamp(uMossStyle.x, 0.0, 1.0)
      );
      cMoss.assign(cMossTex.mul(mossTargetTint).mul(mossCavity).mul(clumpCushionShade).mul(1.16));
    });

    // RIVERBED & PEBBLES (Layer 5): Seamless organic multi-toned river pebbles, moist sand & submerged stone
    const cCobble = vec3(0.46, 0.44, 0.43).toVar();
    If(vW1.y.greaterThan(0.002), () => {
      const sizeScale = mix(float(1.18), float(0.84), clamp(uPebblesStyle.y, 0.0, 1.0));
      const cRiverA = sampleTerrainColor(
        uvCobble.mul(sizeScale),
        dUvCobbleX.mul(sizeScale),
        dUvCobbleY.mul(sizeScale),
        int(TERRAIN_TEX_LAYER.RIVER_PEBBLES),
        customPathMap
      ).rgb;
      const cRiverB = sampleTerrainColor(
        uvCobbleAlt.mul(sizeScale),
        dUvCobbleAltX.mul(sizeScale),
        dUvCobbleAltY.mul(sizeScale),
        int(TERRAIN_TEX_LAYER.RIVER_PEBBLES),
        customPathMap
      ).rgb;
      const riverBlended = mix(cRiverA, cRiverB, antiTileBlend.mul(0.38));

      // Multi-toned natural river stone palette: warm ochre-tan, cool river slate, olive-moss, dark silt pockets
      const warmStoneTint = vec3(1.14, 1.02, 0.84);
      const coolSlateTint = vec3(0.84, 0.90, 0.96);
      const oliveAlgaeTint = vec3(0.88, 0.98, 0.80);
      const toneSwitch = orgMacro.mul(0.65).add(orgFine.mul(0.35));
      const mineralTint = mix(
        mix(coolSlateTint, warmStoneTint, smoothstep(0.22, 0.68, toneSwitch)),
        oliveAlgaeTint,
        smoothstep(0.68, 0.92, dapple2.add(0.5)).mul(0.48)
      );
      // Subtle natural moist sand pockets between riverbed stones (gritty & never a flat tan sheet)
      const bedSandMicro = tNoise2DTsl(wpXZ.mul(7.6).add(vec2(9.2, 4.1)));
      const sandPocketMask = smoothstep(0.58, 0.88, orgFine.mul(0.55).add(bedSandMicro.mul(0.45)));
      const moistBedSand = mix(vec3(0.42, 0.36, 0.27), vec3(0.54, 0.46, 0.35), bedSandMicro);
      // Gentle crevice contrast controlled by density slider while preserving authentic stone detail
      const stoneLum = dot(riverBlended, vec3(0.299, 0.587, 0.114));
      const contrastBoost = mix(float(0.92), float(1.18), clamp(uPebblesStyle.z, 0.0, 1.0));
      const contrasted = clamp(
        riverBlended.sub(vec3(0.38)).mul(contrastBoost).add(vec3(0.38)),
        vec3(0.04),
        vec3(0.98)
      );
      const crownSheen = smoothstep(0.46, 0.78, stoneLum)
        .mul(clamp(uPebblesStyle.x, 0.0, 1.0))
        .mul(0.06);
      cCobble.assign(
        mix(contrasted.mul(mineralTint).add(vec3(crownSheen)), moistBedSand, sandPocketMask.mul(0.14))
      );
    });

    const vWeather0 = attribute('aWeather0', 'vec4');
    const vWeather1 = attribute('aWeather1', 'vec3');
    const wFrost = vWeather1.x;
    const wSelectMask = vWeather1.y;
    const vGrassUnderlayerCov = clamp(vWeather1.z, 0.0, 1.0);

    // DIRT & ROADS (Layer 6 bare earth / shoulder & Layer 8 road bed):
    // Altitude-mixed Hero / Deep / Shore road colors + 5 unmistakable surface texture modes
    const cDirt = vec3(0.105, 0.055, 0.025).toVar();
    const cRoadSurface = vec3(0.48, 0.33, 0.22).toVar();
    const cBareEarthSoil = vec3(0.098, 0.051, 0.023).toVar();
    const isUnderlayerSparse = vW0.x.greaterThan(0.002).and(vGrassUnderlayerCov.lessThan(0.995));
    const isRoadDirtActive = vW1.z.greaterThan(0.002).or(vW2.y.greaterThan(0.002)).or(isUnderlayerSparse);
    If(isRoadDirtActive, () => {
      const dFbm = orgMacro;
      const dFine = orgFine;
      const dGritHigh = tNoise2DTsl(wpXZ.mul(5.6).add(vec2(13.2, 7.4)));
      const dPebbleGrain = smoothstep(0.56, 0.86, tuftNoise.mul(0.55).add(dGritHigh.mul(0.45)));

      const cDirtA = sampleTerrainColor(uvDirt, dUvDirtX, dUvDirtY, uDirtTexLayer, customPathMap).rgb;
      const cDirtB = sampleTerrainColor(uvDirtAlt, dUvDirtAltX, dUvDirtAltY, uDirtTexLayer, customPathMap).rgb;
      const cDirtBase = mix(cDirtA, cDirtB, antiTileBlend.mul(0.42));
      const dirtTexLum = dot(cDirtBase, vec3(0.35, 0.45, 0.2));

      // Selected 512px textured ground layer (default Deep Rocky Loam, or Forest Ground / Mud / Cracked Earth / Rocky Soil)
      const cSoilA = sampleTerrainColor(
        uvDirt.mul(1.25),
        dUvDirtX.mul(1.25),
        dUvDirtY.mul(1.25),
        uDirtTexLayer
      ).rgb;
      const cSoilB = sampleTerrainColor(
        uvDirtAlt.mul(0.82),
        dUvDirtAltX.mul(0.82),
        dUvDirtAltY.mul(0.82),
        uDirtTexLayer
      ).rgb;
      const cSoilTex = mix(cSoilA, cSoilB, antiTileBlend.mul(0.44));
      const soilTexLum = dot(cSoilTex, vec3(0.35, 0.45, 0.2));
      const soilBumpH = sampleTerrainBump(
        uvDirt.mul(1.25),
        dUvDirtX.mul(1.25),
        dUvDirtY.mul(1.25),
        uDirtTexLayer
      )
        .r.mul(0.62)
        .add(
          sampleTerrainBump(
            uvDirtAlt.mul(0.82),
            dUvDirtAltX.mul(0.82),
            dUvDirtAltY.mul(0.82),
            uDirtTexLayer
          ).r.mul(0.38)
        );
      // Cavity darkening in hollows & crisp highlights on clods/pebbles/twigs (never washes texture into flat paint)
      const soilCavity = mix(float(0.68), float(1.20), smoothstep(0.16, 0.86, soilBumpH));
      const soilGrainContrast = clamp(float(0.58).add(soilTexLum.mul(6.2)), 0.56, 1.52);
      const soilClodMod = float(0.86)
        .add(tNoise2DTsl(wpXZ.mul(2.45).add(vec2(4.2, 9.1))).mul(0.24))
        .add(dGritHigh.sub(0.5).mul(0.16))
        .mul(soilCavity);
      const bareEarthPalette = mix(
        vec3(0.16, 0.092, 0.048),
        vec3(0.088, 0.048, 0.024),
        smoothstep(0.24, 0.78, dFbm.mul(0.62).add(dFine.mul(0.38)))
      );
      const cBareEarth = mix(
        cSoilTex.mul(1.36),
        cSoilTex.mul(bareEarthPalette.mul(5.8)).mul(soilGrainContrast),
        0.34
      ).mul(soilClodMod);
      cBareEarthSoil.assign(cBareEarth);

      // Grain pattern selectors (0=fineLoam, 1=crackedEarth, 2=rockyGritty, 3=patchy)
      const isFineLoamGrain = float(1.0).sub(smoothstep(0.2, 0.8, abs(uDirtNoiseKind.sub(0.0))));
      const isCrackedGrain = float(1.0).sub(smoothstep(0.2, 0.8, abs(uDirtNoiseKind.sub(1.0))));
      const isRockyGrain = float(1.0).sub(smoothstep(0.2, 0.8, abs(uDirtNoiseKind.sub(2.0))));
      const isPatchyGrain = float(1.0).sub(smoothstep(0.2, 0.8, abs(uDirtNoiseKind.sub(3.0))));
      const isRockyModePre = float(1.0).sub(smoothstep(0.2, 0.8, abs(uDirtSurfaceStyle.sub(4.0))));

      // Blend rich 512px clumpy/pebbly soil texture into road & dirt surfaces so texture never washes out into flat paint
      const clumpMixW = clamp(
        float(0.28)
          .add(uDirtStyle.y.mul(0.42))
          .add(isRockyGrain.mul(0.62))
          .add(isRockyModePre.mul(0.48))
          .add(isCrackedGrain.mul(0.32))
          .add(isPatchyGrain.mul(0.34)),
        0.24,
        0.96
      );
      const cDirtCombined = mix(cDirtBase, cSoilTex.mul(1.56), clumpMixW);
      const combinedTexLum = dot(cDirtCombined, vec3(0.35, 0.45, 0.2));

      // Elevation-driven color mixing across Hero (high/mid), Deep (mid/packed), and Shore (lowland/damp)
      const dirtElevN = clamp(wp.y.add(1.6).div(13.5), 0.0, 1.0);
      const wShoreAlt = float(1.0)
        .sub(smoothstep(0.0, 0.42, dirtElevN))
        .mul(uDirtAltMix.z.mul(1.65))
        .add(uDirtAltMix.z.mul(0.14));
      const wDeepAlt = clamp(float(1.0).sub(abs(dirtElevN.sub(0.36)).mul(2.1)), 0.0, 1.0)
        .mul(uDirtAltMix.y.mul(1.45))
        .add(dFbm.mul(uDirtNoiseContrast).mul(0.75))
        .add(uDirtAltMix.y.mul(0.22));
      const wHeroAlt = smoothstep(0.12, 0.78, dirtElevN)
        .mul(uDirtAltMix.x.mul(1.65))
        .add(uDirtAltMix.x.mul(0.38))
        .add(0.16);
      const wDirtColSum = wHeroAlt.add(wDeepAlt).add(wShoreAlt).add(0.001);
      const altBlendedEarth = uDirtHeroCol.rgb
        .mul(wHeroAlt)
        .add(uDirtSecCol.rgb.mul(wDeepAlt))
        .add(uDirtShoreCol.rgb.mul(wShoreAlt))
        .div(wDirtColSum);

      const dirtPalette = mix(
        altBlendedEarth,
        mix(uDirtSecCol.rgb, vec3(0.24, 0.14, 0.08), smoothstep(0.5, 1.0, uDirtStyle.x)),
        smoothstep(0.35, 1.0, uDirtStyle.x).mul(0.28)
      );

      const texContrastStrength = clamp(
        float(0.45).add(uDirtNoiseContrast.mul(0.85)).add(isRockyGrain.mul(0.35)).add(isRockyModePre.mul(0.30)),
        0.35,
        1.55
      );
      const texLumaCentered = combinedTexLum.sub(0.24).mul(texContrastStrength).add(0.24);
      const dirtCavityShade = mix(
        mix(float(0.78), float(1.16), smoothstep(0.18, 0.85, soilBumpH)),
        mix(float(0.56), float(1.24), smoothstep(0.16, 0.86, soilBumpH)),
        clamp(uDirtNoiseContrast.mul(0.6).add(isRockyGrain.mul(0.55)).add(isRockyModePre.mul(0.45)), 0.0, 1.0)
      );
      const noiseMod = float(1.0).add(
        dFine.sub(0.5).mul(float(0.24).add(uDirtNoiseContrast.mul(0.48)))
      );
      const dirtTinted = mix(
        cDirtCombined.mul(dirtPalette.mul(1.72)),
        dirtPalette.mul(clamp(float(0.54).add(texLumaCentered.mul(2.35)), 0.34, 1.55)),
        mix(float(0.62), float(0.42), clamp(clumpMixW.mul(0.7), 0.0, 0.85))
      )
        .mul(noiseMod)
        .mul(dirtCavityShade)
        .toVar();

      // Surface Texture Modes: 0=Smooth, 1=Grooved (wheel ruts + lighter crown), 2=Bumpy, 3=Puddles, 4=Rocky
      const isSmooth = float(1.0).sub(smoothstep(0.2, 0.8, abs(uDirtSurfaceStyle.sub(0.0))));
      const isGrooved = float(1.0).sub(smoothstep(0.2, 0.8, abs(uDirtSurfaceStyle.sub(1.0))));
      const isBumpy = float(1.0).sub(smoothstep(0.2, 0.8, abs(uDirtSurfaceStyle.sub(2.0))));
      const isPuddleMode = float(1.0).sub(smoothstep(0.2, 0.8, abs(uDirtSurfaceStyle.sub(3.0))));
      const isRockyMode = isRockyModePre;

      // Smooth: softly homogenized fine swept earth
      dirtTinted.assign(mix(dirtTinted, dirtPalette.mul(float(0.95).add(dFine.mul(0.12))), isSmooth.mul(0.44)));

      // Grooved: compacted dark dual wheel-track bands with dusty raised center ridge
      const grooveWave = sin(
        wp.x.mul(3.4).add(wp.z.mul(3.4)).add(dFbm.mul(3.8))
      )
        .mul(0.5)
        .add(0.5);
      const rutTrackContrast = smoothstep(0.12, 0.72, vW2.y).mul(float(0.6).add(uDirtRutStrength.mul(0.4)));
      const grooveCol = mix(
        dirtTinted.mul(float(0.66).add(grooveWave.mul(0.32))),
        dirtTinted.mul(1.18),
        smoothstep(0.58, 0.90, grooveWave).mul(0.58)
      );
      // Keep natural stream-bank dirt free of wagon-rut stripes where dirt borders riverbed pebbles
      const notRiverBankDirt = float(1.0).sub(smoothstep(0.02, 0.25, vW1.y));
      dirtTinted.assign(
        mix(
          dirtTinted,
          grooveCol,
          isGrooved.mul(float(0.48).add(rutTrackContrast.mul(0.44))).mul(notRiverBankDirt)
        )
      );

      // Bumpy: clod mounds and recessed hollows
      const clodField = tNoise2DTsl(wpXZ.mul(2.35).add(vec2(4.2, 9.1)))
        .mul(0.62)
        .add(dGritHigh.mul(0.38));
      dirtTinted.assign(
        mix(dirtTinted, dirtTinted.mul(float(0.66).add(clodField.mul(0.68))), isBumpy.mul(0.84))
      );

      // Puddles mode: damp darkened compacted mud basins
      const dampPatch = smoothstep(0.32, 0.70, dFbm.mul(0.62).add(dFine.mul(0.38)));
      dirtTinted.assign(mix(dirtTinted, dirtTinted.mul(0.58), isPuddleMode.mul(dampPatch.mul(0.70))));

      // Cracked dry earth grain: dark fracture crevices + baked earth clods
      const crackHairline = float(1.0).sub(smoothstep(0.0, 0.085, abs(orgFine.sub(0.5))));
      const crackSecondary = float(1.0).sub(smoothstep(0.0, 0.075, abs(dGritHigh.sub(0.5))));
      const dryCracksMask = clamp(crackHairline.mul(0.72).add(crackSecondary.mul(0.55)), 0.0, 1.0);
      dirtTinted.assign(
        mix(dirtTinted, dirtTinted.mul(0.42), isCrackedGrain.mul(dryCracksMask.mul(0.78)))
      );

      // Patchy wild trail grain: organic dark humus blotches & worn mottling
      const humusBlotch = smoothstep(0.38, 0.78, dFbm.mul(0.55).add(tuftNoise.mul(0.45)));
      dirtTinted.assign(
        mix(dirtTinted, dirtTinted.mul(0.60), isPatchyGrain.mul(humusBlotch.mul(0.64)))
      );

      // Rocky mode & rockyGritty grain: dark basalt rock specks, crushed stone chips & textured rock aggregate
      const gravelFine = tNoise2DTsl(wpXZ.mul(11.4).sub(vec2(6.3, 14.8)));
      const gravelChip = smoothstep(0.46, 0.82, dGritHigh.mul(0.5).add(gravelFine.mul(0.5)));
      const darkRockBasin = smoothstep(0.52, 0.84, float(1.0).sub(soilBumpH));
      const rockAggregateStrength = clamp(
        isRockyMode.mul(0.85).add(isRockyGrain.mul(0.68)).add(isFineLoamGrain.mul(0.0)),
        0.0,
        1.0
      );
      const darkSlateSpeck = mix(vec3(0.14, 0.09, 0.06), vec3(0.28, 0.23, 0.19), gravelFine);
      const stoneChipCol = mix(darkSlateSpeck, vec3(0.58, 0.51, 0.43), smoothstep(0.48, 0.90, gravelFine));
      dirtTinted.assign(
        mix(dirtTinted, darkSlateSpeck, rockAggregateStrength.mul(darkRockBasin.mul(0.48)))
      );
      dirtTinted.assign(
        mix(dirtTinted, stoneChipCol, rockAggregateStrength.mul(gravelChip.mul(0.64)))
      );

      // Ground weathering & natural soil variation
      const weatherDark = smoothstep(0.40, 0.84, dFbm.mul(0.5).add(dGritHigh.mul(0.5))).mul(uDirtDegrade);
      dirtTinted.assign(mix(dirtTinted, dirtTinted.mul(0.62), weatherDark.mul(0.58)));

      const gritStoneHue = mix(vec3(0.26, 0.20, 0.15), vec3(0.54, 0.48, 0.41), dGritHigh);
      cRoadSurface.assign(
        mix(
          dirtTinted,
          gritStoneHue,
          dPebbleGrain.mul(uDirtStyle.y.mul(0.44).add(isRockyMode.mul(0.28)).add(isRockyGrain.mul(0.24)))
        )
      );
      cDirt.assign(mix(cRoadSurface, cBareEarth, uIsFreeformBareEarth));
    });

    // SPARSE / PATCHY <-> DENSE GRASS UNDERTEXTURE COVERAGE (blends turf undertexture into natural earth patches per cell)
    If(isUnderlayerSparse, () => {
      const cov = vGrassUnderlayerCov;
      const patchMid = tNoise2DTsl(wpXZ.mul(0.52).add(vec2(7.3, 19.1)));
      const patchClump = tNoise2DTsl(wpXZ.mul(1.65).sub(vec2(11.4, 5.8)));
      const patchField = orgMacro
        .mul(0.42)
        .add(patchMid.mul(0.36))
        .add(patchClump.mul(0.22))
        .add(tuftNoise.sub(0.5).mul(0.16));
      const thresh = float(1.04).sub(cov.mul(1.22));
      const edgeW = mix(float(0.08), float(0.16), cov);
      const rawPatchMask = smoothstep(thresh.sub(edgeW), thresh.add(edgeW), patchField);
      const patchMask = mix(
        rawPatchMask.mul(smoothstep(0.0, 0.04, cov)),
        float(1.0),
        smoothstep(0.95, 1.0, cov)
      );
      // Subtle earthy root rim right around each patchy grass clump so sparse patches look grounded
      const patchRim = patchMask.mul(float(1.0).sub(patchMask)).mul(4.0);
      const earthWithRootRim = mix(cBareEarthSoil, cBareEarthSoil.mul(0.72), patchRim.mul(0.42));
      cGrass.assign(mix(earthWithRootRim, cGrass, patchMask));
    });

    // LEAVES (Layer 7): Crisp fallen oak & birch leaves over dark woodland humus
    const cLeaves = vec3(0.76, 0.44, 0.18).toVar();
    If(vW2.x.greaterThan(0.002), () => {
      const uvLeavesA = uvW.mul(1.22);
      const uvLeavesB = uvDirtAlt.mul(0.86);
      const rawLeavesA = sampleTerrainColor(
        uvLeavesA,
        dUvWX.mul(1.22),
        dUvWY.mul(1.22),
        int(TERRAIN_TEX_LAYER.FALLEN_LEAVES)
      ).rgb;
      const rawLeavesB = sampleTerrainColor(
        uvLeavesB,
        dUvDirtAltX.mul(0.86),
        dUvDirtAltY.mul(0.86),
        int(TERRAIN_TEX_LAYER.FALLEN_LEAVES)
      ).rgb;
      const rawLeaves = mix(rawLeavesA, rawLeavesB, antiTileBlend.mul(0.42));
      const leafBumpH = sampleTerrainBump(
        uvLeavesA,
        dUvWX.mul(1.22),
        dUvWY.mul(1.22),
        int(TERRAIN_TEX_LAYER.FALLEN_LEAVES)
      ).r;
      const leafCavity = mix(float(0.64), float(1.22), smoothstep(0.18, 0.86, leafBumpH));
      const leafHue = mix(
        vec3(1.18, 1.06, 0.72),
        mix(vec3(1.14, 0.92, 0.68), vec3(1.08, 0.68, 0.56), smoothstep(0.5, 1.0, uLeavesStyle.x)),
        smoothstep(0.0, 0.5, uLeavesStyle.x)
      );
      const leafScatterVar = mix(leafHue.mul(0.88), leafHue.mul(1.14), smoothstep(0.25, 0.78, tuftNoise));
      cLeaves.assign(
        rawLeaves
          .mul(leafScatterVar)
          .mul(leafCavity)
          .mul(float(0.92).add(orgFine.sub(0.5).mul(uLeavesStyle.y.mul(0.36))))
      );
    });

    // ROAD BED / WORN SOIL (Layer 8): Full Road & Trail surface + active 512px textured ground layer
    const cClumpyDirt = vec3(0.24, 0.16, 0.10).toVar();
    const clumpyNeeded = vW2.y.greaterThan(0.002).or(vW1.z.greaterThan(0.35)).or(bankMask.greaterThan(0.01)).or(sodEdgeActive);
    If(clumpyNeeded, () => {
      const uvClump = uvDirt.mul(1.22);
      const uvClumpAlt = uvDirtAlt.mul(0.84);
      const rawClumpA = sampleTerrainColor(
        uvClump,
        dUvDirtX.mul(1.22),
        dUvDirtY.mul(1.22),
        uDirtTexLayer
      ).rgb;
      const rawClumpB = sampleTerrainColor(
        uvClumpAlt,
        dUvDirtAltX.mul(0.84),
        dUvDirtAltY.mul(0.84),
        uDirtTexLayer
      ).rgb;
      const rawClump = mix(rawClumpA, rawClumpB, antiTileBlend.mul(0.46));
      const clumpLum = dot(rawClump, vec3(0.35, 0.45, 0.2));
      const clumpBumpH = sampleTerrainBump(
        uvClump,
        dUvDirtX.mul(1.22),
        dUvDirtY.mul(1.22),
        uDirtTexLayer
      )
        .r.mul(0.62)
        .add(
          sampleTerrainBump(
            uvClumpAlt,
            dUvDirtAltX.mul(0.84),
            dUvDirtAltY.mul(0.84),
            uDirtTexLayer
          ).r.mul(0.38)
        );
      // Deep organic cavity darkening + dark rocklike hollows driven by uSoilStyle.y
      const clumpCavity = mix(
        mix(float(0.72), float(1.18), smoothstep(0.18, 0.85, clumpBumpH)),
        mix(float(0.46), float(1.26), smoothstep(0.16, 0.86, clumpBumpH)),
        clamp(uSoilStyle.y, 0.0, 1.0)
      );
      const soilTonePalette = mix(
        vec3(0.16, 0.095, 0.052), // Dark Farm Loam / deep brown organic soil
        mix(
          vec3(0.25, 0.155, 0.092), // Rich Peat
          vec3(0.39, 0.205, 0.125), // Red Clay Loam
          smoothstep(0.5, 1.0, uSoilStyle.x)
        ),
        smoothstep(0.0, 0.5, uSoilStyle.x)
      );
      const roadGrainBoost = float(0.74).add(clumpLum.mul(1.05)).add(tuftNoise.sub(0.5).mul(0.26));
      const styledRoadBed = cRoadSurface.mul(roadGrainBoost).mul(0.92);
      const texturedSoilEarth = mix(
        rawClump.mul(1.42),
        rawClump.mul(soilTonePalette.mul(4.6)).mul(clamp(float(0.65).add(clumpLum.mul(2.4)), 0.55, 1.45)),
        0.52
      ).mul(clumpCavity);
      const soilTexturalBlend = clamp(float(0.34).add(uSoilStyle.y.mul(0.46)), 0.30, 0.82);
      cClumpyDirt.assign(mix(styledRoadBed, texturedSoilEarth, soilTexturalBlend));
    });

    const cTallGrassPatch = mix(
      cGrass.mul(0.9),
      cGrassFineVar.mul(uTallGrassPatchCol).mul(float(0.9).add(tuftNoise.mul(0.28))),
      0.78
    );

    // Blend layers by height plus noise, with a narrow band, so edges are crisped ragged at the exact same shader cost!
    // When Snow (vW0.w) is explicitly painted by the user, keep it bright snow rather than replacing 88% of it with rock!
    const vW0Eff = vec4(
      vW0.x,
      vW0.y,
      clamp(vW0.z.add(vW0.w.mul(snowShedMask.mul(0.22))), 0.0, 1.0),
      vW0.w.mul(float(1.0).sub(snowShedMask.mul(0.18)))
    );
    const raggedNoise = edgeJitter.add(tuftNoise.sub(0.5).mul(0.36));
    const hGrass = float(0.58).add(orgFine.mul(0.38)).add(tuftNoise.mul(0.18));
    const hSand = float(0.46).add(orgMacro.mul(0.28));
    const hRock = float(0.62).add(orgMacro.mul(0.36));
    const hDirt = float(0.48).add(orgFine.mul(0.30));
    const hWornDirt = float(0.46).add(orgFine.mul(0.28)).sub(tuftNoise.mul(0.12));

    // Fine detailed player-scale debris/rock/soil rough edge noise for road & dirt borders
    const debrisMid = tNoise2DTsl(wpXZ.mul(2.85).add(vec2(5.1, 13.7))).sub(0.5);
    const debrisFine = tNoise2DTsl(wpXZ.mul(7.2).sub(vec2(17.3, 8.9))).sub(0.5);
    const debrisMicro = tNoise2DTsl(wpXZ.mul(15.6).add(vec2(3.7, 21.4))).sub(0.5);
    const fineRoadEdgeNoise = debrisMid
      .mul(0.52)
      .add(debrisFine.mul(0.36))
      .add(debrisMicro.mul(0.24));
    const roadEdgeBreakup = fineRoadEdgeNoise.mul(uDirtEdgeRoughness.mul(1.65));

    const w0x = select(vW0Eff.x.greaterThan(0.01), raggedNoise.mul(0.74).add(hGrass.sub(0.5).mul(0.32)).sub(roadEdgeBreakup.mul(0.38)), 0.0);
    const w0y = select(vW0Eff.y.greaterThan(0.01), raggedNoise.mul(-0.55).add(hSand.sub(0.5).mul(0.28)), 0.0);
    const w0z = select(vW0Eff.z.greaterThan(0.01), raggedNoise.mul(0.66).add(hRock.sub(0.5).mul(0.34)), 0.0);
    const w0w = select(vW0Eff.w.greaterThan(0.01), raggedNoise.mul(0.62), 0.0);
    const w1x = select(vW1.x.greaterThan(0.01), raggedNoise.mul(0.68).add(hGrass.sub(0.5).mul(0.24)), 0.0);
    const w1y = select(vW1.y.greaterThan(0.01), raggedNoise.mul(-0.45), 0.0);
    // Smooth (edgeRoughness=0) keeps clean gradual road edge; Rough (edgeRoughness=1) creates fine rocky/debris crumbly border
    const w1z = select(
      vW1.z.greaterThan(0.01),
      mix(float(0.0), raggedNoise.mul(-0.32).add(hDirt.sub(0.5).mul(0.18)).add(roadEdgeBreakup), uDirtEdgeRoughness),
      0.0
    );
    const w2x = select(vW2.x.greaterThan(0.01), raggedNoise.mul(0.60), 0.0);
    const w2y = select(
      vW2.y.greaterThan(0.01),
      mix(float(0.0), raggedNoise.mul(-0.28).add(hWornDirt.sub(0.5).mul(0.16)).add(roadEdgeBreakup.mul(0.92)), uDirtEdgeRoughness),
      0.0
    );
    const w2z = select(vW2.z.greaterThan(0.01), raggedNoise.mul(0.70).add(hGrass.sub(0.5).mul(0.28)), 0.0);

    // Smooth triangle-boundary feathering + multi-scale ragged noise so zero straight polygon lines appear
    const w0Edge = smoothstep(0.0, 0.085, vW0Eff);
    const w1Edge = smoothstep(0.0, 0.085, vW1);
    const w2Edge = smoothstep(0.0, 0.085, vW2);
    const w0Band = clamp(vW0Eff.add(vec4(w0x, w0y, w0z, w0w).mul(0.28).mul(w0Edge)), 0.0, 1.0);
    const roadEdgeGain = mix(float(0.18), float(0.48), uDirtEdgeRoughness);
    const w1Band = clamp(
      vW1.add(vec3(w1x.mul(0.28), w1y.mul(0.28), w1z.mul(roadEdgeGain)).mul(w1Edge)),
      0.0,
      1.0
    );
    const w2Band = clamp(
      vW2.add(vec3(w2x.mul(0.28), w2y.mul(roadEdgeGain), w2z.mul(0.28)).mul(w2Edge)),
      0.0,
      1.0
    );

    const w0 = w0Band.mul(w0Band).mul(w0Edge);
    const w1 = w1Band.mul(w1Band).mul(w1Edge);
    const w2 = w2Band.mul(w2Band).mul(w2Edge);
    const sumW = w0.x
      .add(w0.y)
      .add(w0.z)
      .add(w0.w)
      .add(w1.x)
      .add(w1.y)
      .add(w1.z)
      .add(w2.x)
      .add(w2.y)
      .add(w2.z)
      .add(0.0001);

    // Keep DIRT (w1.z) and SOIL (w2.y) visually distinct so painting Soil gives rich dark garden loam while Dirt gives warm trail earth
    const cRoadDirtMerged = mix(
      cDirt,
      cClumpyDirt,
      clamp(
        smoothstep(0.45, 0.90, orgMacro.mul(0.65).add(orgFine.mul(0.35))).mul(0.16),
        0.0,
        0.24
      )
    );

    const texCol = cGrass
      .mul(w0.x)
      .add(cSand.mul(w0.y))
      .add(cRock.mul(w0.z))
      .add(cSnow.mul(w0.w))
      .add(cMoss.mul(w1.x))
      .add(cCobble.mul(w1.y))
      .add(cRoadDirtMerged.mul(w1.z))
      .add(cLeaves.mul(w2.x))
      .add(cClumpyDirt.mul(w2.y))
      .add(cTallGrassPatch.mul(w2.z))
      .div(sumW)
      .toVar();

    // River & lake banks (only evaluated near shoreline band, and scales smoothly with shore wetness/gravel mix)
    const shoreMixPresence = clamp(max(uShoreConfig.x, uShoreConfig.y), 0.0, 1.0);
    If(bankMask.greaterThan(0.005).and(shoreMixPresence.greaterThan(0.004)), () => {
      const paintedSandRatio = smoothstep(0.08, 0.42, vW0.y);
      const chocolateLoam = mix(cClumpyDirt.mul(0.84), cSand.mul(0.95), 0.55);
      const naturalBankCol = mix(
        mix(cMoss.mul(0.84), chocolateLoam, float(0.42).add(orgFine.mul(0.32))),
        mix(cSand, chocolateLoam, float(0.38).add(orgFine.mul(0.24))),
        paintedSandRatio
      );
      texCol.assign(
        mix(
          texCol,
          naturalBankCol,
          bankMask.mul(mix(0.46, 0.68, paintedSandRatio)).mul(shoreMixPresence)
        )
      );
    });

    // --- ORGANIC CURVED GRASS-TO-DIRT OVERLAP & CREEK-BANK SOD LIP TRANSITION (branch-gated to boundaries only!) ---
    If(sodEdgeActive.and(uUnderlayerContrast.greaterThan(0.01)), () => {
      const turfMacroCurve = orgMacro.sub(0.5).mul(0.52);
      const turfFineClump = tNoise2DTsl(wpXZ.mul(2.1).add(vec2(orgMacro.mul(1.4), orgFine.mul(1.2)))).sub(0.5).mul(0.30);
      const turfFingerClump = tNoise2DTsl(rotWP.mul(4.4).sub(vec2(orgFine.mul(1.6), 3.7))).sub(0.5).mul(0.18);
      const turfMicroRoot = tuftNoise.sub(0.5).mul(0.16);
      const turfOrganicWarp = turfMacroCurve.add(turfFineClump).add(turfFingerClump).add(turfMicroRoot);
      const grassBoundaryField = grassPresence.sub(dirtOrBankPresence.mul(0.84)).add(turfOrganicWarp);

      // Irregular fingers of slightly higher grass creeping onto the dirt lip
      const sodLipMask = smoothstep(-0.06, 0.12, grassBoundaryField)
        .mul(float(1.0).sub(smoothstep(0.18, 0.44, grassBoundaryField)))
        .mul(smoothstep(0.04, 0.24, dirtOrBankPresence))
        .mul(clamp(uUnderlayerContrast, 0.0, 1.5));
      const sodBevelHighlight = float(0.86)
        .add(smoothstep(0.01, 0.18, grassBoundaryField).mul(0.30))
        .add(turfMicroRoot.mul(0.5));
      const fibrousSodCol = mix(
        cGrass.mul(vec3(0.78, 0.90, 0.64)),
        mix(cDirt.mul(0.92), cClumpyDirt.mul(0.96), smoothstep(0.35, 0.8, turfFineClump.add(0.5))),
        tuftNoise.mul(0.65).add(0.15)
      ).mul(sodBevelHighlight);
      texCol.assign(mix(texCol, fibrousSodCol, clamp(sodLipMask.mul(0.92), 0.0, 0.94)));

      // Soft dark earthy undercut/root shadow immediately below the slightly raised turf edge
      const undercutShadowMask = smoothstep(-0.34, -0.10, grassBoundaryField)
        .mul(float(1.0).sub(smoothstep(-0.07, 0.05, grassBoundaryField)))
        .mul(smoothstep(0.05, 0.26, grassPresence))
        .mul(clamp(uUnderlayerContrast, 0.0, 1.5));
      const darkUndercutSoil = mix(
        vec3(0.15, 0.095, 0.06),
        mix(uDirtShoreCol.mul(0.52), cDirt.mul(0.46), 0.52),
        tuftNoise
      );
      texCol.assign(
        mix(
          texCol,
          mix(texCol.mul(0.46), darkUndercutSoil, 0.72),
          clamp(undercutShadowMask.mul(float(0.82).add(slopeAmt.mul(0.48))), 0.0, 0.88)
        )
      );
    });

    // Intricate natural wet shoreline transition: organic FBM-warped damp dark soil, granular silt & embedded gravel (zeroable to 0)
    const dirtBankW = clamp(vW1.z.add(vW2.y), 0.0, 1.0);
    const shoreSandW = clamp(vW0.y, 0.0, 1.0);
    const mudAndSandW = clamp(dirtBankW.add(shoreSandW.mul(0.85)), 0.0, 1.0);
    const shoreWetnessAmt = clamp(uShoreConfig.x, 0.0, 1.5);
    const shoreGravelAmt = clamp(uShoreConfig.y, 0.0, 1.5);
    const marginDepthAmt = clamp(uShoreMarginDepth, 0.0, 2.2);
    const marginDepthGate = smoothstep(0.0, 0.06, marginDepthAmt);
    const gravelActive = shoreGravelAmt.greaterThan(0.004);
    const wetnessActive = shoreWetnessAmt.greaterThan(0.004);
    const marginSeamRaw = smoothstep(0.002, 0.38, vW1.y).mul(smoothstep(0.002, 0.4, mudAndSandW));
    If(
      marginSeamRaw
        .greaterThan(0.004)
        .or(vW2.y.greaterThan(0.04))
        .and(gravelActive.or(wetnessActive))
        .and(marginDepthAmt.greaterThan(0.004)),
      () => {
        const marginFbm = tFbm2DTsl(wpXZ.mul(0.74).add(vec2(4.2, 11.7)));
        const marginWarpA = tNoise2DTsl(wpXZ.mul(1.38).add(vec2(marginFbm.mul(2.4), orgFine.mul(1.8))));
        const marginWarpB = tNoise2DTsl(rotWP.mul(3.65).sub(vec2(orgFine.mul(2.5), 7.4)));
        const marginBreakC = tNoise2DTsl(wpXZ.mul(8.9).add(vec2(13.2, 4.9)));
        const marginGrit = tNoise2DTsl(wpXZ.mul(18.5).sub(vec2(5.7, 17.2)));
        const tinyStoneNoise = tNoise2DTsl(wpXZ.mul(12.2).add(vec2(6.3, 14.1)));

        const marginEdgeJitter = marginFbm
          .sub(0.5)
          .mul(0.54)
          .add(marginWarpA.sub(0.5).mul(0.32))
          .add(marginWarpB.sub(0.5).mul(0.22))
          .add(marginBreakC.sub(0.5).mul(0.14));
        const depthReachScale = mix(float(0.14), float(1.45), clamp(marginDepthAmt.mul(0.5), 0.0, 1.0));
        const pebbleGate = smoothstep(0.0, mix(float(0.34), float(0.08), clamp(marginDepthAmt.mul(0.5), 0.0, 1.0)), vW1.y);
        const mudGate = smoothstep(0.0, mix(float(0.34), float(0.08), clamp(marginDepthAmt.mul(0.5), 0.0, 1.0)), mudAndSandW);
        const fbmPatchBreakup = smoothstep(
          mix(float(0.46), float(0.08), clamp(marginDepthAmt.mul(0.5), 0.0, 1.0)),
          mix(float(0.92), float(0.68), clamp(marginDepthAmt.mul(0.5), 0.0, 1.0)),
          marginFbm.mul(0.52).add(marginWarpB.mul(0.32)).add(marginBreakC.mul(0.16))
        );
        const seamShift = float(marginDepthAmt).sub(1.0).mul(0.16);
        const pebbleWetSeam = smoothstep(0.02, 0.44, vW1.y.add(seamShift).add(marginEdgeJitter.mul(0.62)))
          .mul(pebbleGate)
          .mul(smoothstep(0.02, 0.46, mudAndSandW.add(seamShift).add(marginEdgeJitter.mul(0.62))))
          .mul(mudGate)
          .mul(fbmPatchBreakup)
          .mul(depthReachScale)
          .mul(marginDepthGate);

        const gravelFade = smoothstep(0.0, 0.08, shoreGravelAmt);
        const marginBlendW = clamp(
          pebbleWetSeam.mul(1.38).mul(shoreGravelAmt).mul(gravelFade),
          0.0,
          0.84
        );
        If(marginBlendW.greaterThan(0.004), () => {
          const marginField = marginWarpB.mul(0.52).add(marginBreakC.mul(0.32)).add(marginGrit.mul(0.16));
          const embeddedPebbleMask = smoothstep(
            0.54,
            0.84,
            tinyStoneNoise.mul(0.56).add(marginGrit.mul(0.24)).add(tuftNoise.mul(0.2))
          )
            .mul(pebbleWetSeam)
            .mul(shoreGravelAmt);
          const wetDarkEarthCol = mix(
            vec3(0.075, 0.048, 0.03),
            vec3(0.15, 0.102, 0.064),
            marginField
          );
          const granularSiltCol = mix(
            vec3(0.28, 0.22, 0.15),
            vec3(0.39, 0.32, 0.22),
            marginGrit.mul(0.6).add(marginBreakC.mul(0.4))
          );
          const mudSandMarginCol = mix(
            wetDarkEarthCol,
            granularSiltCol,
            smoothstep(0.38, 0.84, marginField.mul(0.68).add(shoreSandW.mul(0.42)))
          );
          const gravelStoneCol = mix(
            vec3(0.32, 0.3, 0.27),
            vec3(0.52, 0.47, 0.39),
            tinyStoneNoise.mul(0.5).add(tuftNoise.mul(0.5))
          );
          const blendedMarginCol = mix(
            mudSandMarginCol,
            gravelStoneCol,
            clamp(embeddedPebbleMask.mul(0.88), 0.0, 0.92)
          );
          texCol.assign(mix(texCol, blendedMarginCol, marginBlendW));

          const shoreMossPockets = smoothstep(0.56, 0.86, orgMacro.mul(0.55).add(marginWarpB.mul(0.45)))
            .mul(smoothstep(0.04, 0.35, dirtBankW))
            .mul(smoothstep(0.01, 0.25, vW1.y.add(vW1.x)))
            .mul(gravelFade);
          texCol.assign(mix(texCol, cMoss.mul(0.72), clamp(shoreMossPockets.mul(0.58), 0.0, 0.62)));
        });

        const wetFade = smoothstep(0.0, 0.08, shoreWetnessAmt);
        const dampEdgeFactor = clamp(
          pebbleWetSeam
            .mul(1.85)
            .mul(float(0.65).add(marginBreakC.mul(0.45)))
            .add(vW2.y.mul(0.32).mul(fbmPatchBreakup))
            .mul(shoreWetnessAmt)
            .mul(wetFade),
          0.0,
          0.92
        );
        texCol.assign(mix(texCol, texCol.mul(vec3(0.48, 0.44, 0.38)), dampEdgeFactor.mul(0.64)));
      }
    );

    // --- PROCEDURAL DIRT & TRAIL WATER PUDDLES (branch-gated to flat dirt/trail pixels only!) ---
    const isPuddleTextureStyle = float(1.0).sub(smoothstep(0.2, 0.8, abs(uDirtSurfaceStyle.sub(3.0))));
    const effectivePuddleDensity = clamp(
      max(uDirtPuddleDensity, isPuddleTextureStyle.mul(0.62)),
      0.0,
      1.5
    );
    const dirtPuddleLayerW = w2.y.add(w1.z.mul(float(1.0).sub(uIsFreeformBareEarth)));
    const dirtActiveMask = clamp(
      dirtPuddleLayerW.div(sumW),
      0.0,
      1.0
    )
      .mul(float(1.0).sub(smoothstep(0.16, 0.38, slopeAmt)))
      .mul(step(-1.45, wp.y))
      .mul(float(1.0).sub(snowCovWeather));
    If(dirtActiveMask.greaterThan(0.02).and(effectivePuddleDensity.greaterThan(0.01)), () => {
      const puddleUv = wpXZ.mul(float(0.26).div(uDirtPuddleScale));
      const puddleNoise = tNoise2DTsl(puddleUv.add(vec2(19.4, 7.8)))
        .mul(0.72)
        .add(orgFine.mul(0.28));
      const puddleThresh = clamp(float(0.76).sub(effectivePuddleDensity.mul(0.24)), 0.36, 0.85);
      const puddleWetRim = smoothstep(puddleThresh.sub(0.11), puddleThresh.add(0.02), puddleNoise).mul(dirtActiveMask);
      const puddleWaterCore = smoothstep(puddleThresh, puddleThresh.add(0.045), puddleNoise).mul(dirtActiveMask);
      texCol.assign(mix(texCol, texCol.mul(0.54), puddleWetRim.mul(0.68)));
      const viewDir = normalize(cameraPosition.sub(wp));
      const puddleFresnel = clamp(pow(float(1.0).sub(clamp(dot(wn, viewDir), 0.0, 1.0)), 2.6), 0.18, 0.88);
      const puddleRipple = sin(wp.x.mul(6.5).add(wp.z.mul(5.2)).add(uTime.mul(2.4))).mul(0.04);
      const puddleSkyCol = vec3(0.44, 0.58, 0.72).add(vec3(puddleRipple));
      const puddleCol = mix(texCol.mul(0.38), puddleSkyCol, puddleFresnel.mul(0.76));
      texCol.assign(mix(texCol, puddleCol, puddleWaterCore.mul(0.86)));
    });

    // Slope-driven switching: Grass -> Scree (talus mid-slopes) -> Cliff (steep triplanar rock)
    texCol.assign(mix(texCol, cScree, screeCov.mul(isToon ? 0.86 : 0.90)));
    texCol.assign(mix(texCol, cRock, rockCov.mul(isToon ? 0.90 : 0.95)));
    texCol.assign(mix(texCol, cMoss.mul(0.92), clamp(creviceMossMask.mul(0.58), 0.0, 0.65)));
    texCol.assign(mix(texCol, cSnow, totalSnowCov.mul(0.88)));

    const meadowCov = clamp(w0.x.add(w1.x.mul(0.85)).add(w2.z).div(sumW), 0.0, 1.0)
      .mul(smoothstep(0.05, 0.45, vGrassUnderlayerCov))
      .mul(float(1.0).sub(rockCov))
      .mul(float(1.0).sub(screeCov.mul(0.75)))
      .mul(float(1.0).sub(totalSnowCov));
    If(meadowCov.greaterThan(0.05), () => {
      const wDirT = normalize(vec2(0.84, 0.54));
      // Use monotonic steady drift (never `uTime * oscillatingWind`, which whips & flickers!)
      const wUvT = wpXZ.mul(0.052).sub(wDirT.mul(uTime.mul(0.75)));
      const distantWave = smoothstep(0.32, 0.84, tNoise2DTsl(wUvT));
      texCol.addAssign(
        vec3(0.055, 0.075, 0.015).mul(distantWave).mul(meadowCov).mul(clamp(uWind.mul(0.7).add(0.35), 0.25, 1.2))
      );
    });

    // Zero-hash micro-cavity & tactile contrast (physical close-up normal relief handled by branch-gated mat.normalNode)
    const microCavity = float(1.0).sub(
      clamp(float(0.48).sub(orgMacro).mul(0.32).mul(rockCov).mul(uTerrainDetailLevel), 0.0, 0.22)
    );
    const microDetail = float(0.96)
      .add(orgFine.sub(0.5).mul(0.11))
      .add(tuftNoise.sub(0.5).mul(mix(float(0.06), float(0.12), rockCov)));
    const canopyHollowAo = float(1.0).sub(climShade.mul(0.11));
    const lushTintBoost = mix(float(0.94), float(1.05), climLush);
    texCol.mulAssign(microDetail.mul(microCavity).mul(canopyHollowAo).mul(lushTintBoost));

    // Optional Atmosphere Moisture Tint: modulates terrain surfaces with live glade humidity, shaded mossiness,
    // sunlit golden warmth, and sky-horizon ambient bounce so wet/sunlit/mossy spots read naturally at a glance.
    If(uAtmosphereMoistureTint.greaterThan(0.5), () => {
      const sharedAtmo = getSharedBotwUniforms();
      const nonSnowMask = float(1.0).sub(totalSnowCov.mul(0.85));
      const humidMix = clamp(
        climHumid.mul(0.65).add(climShade.mul(0.35)).add(uSnow.uRainWetness.mul(0.5)),
        0.0,
        1.0
      ).mul(nonSnowMask);
      const warmSunMask = clamp(
        climWarm
          .mul(float(1.0).sub(climShade.mul(0.72)))
          .mul(float(1.0).sub(climHumid.mul(0.52)))
          .mul(float(1.0).sub(sharedAtmo.uNightFactor.mul(0.85)))
          .mul(float(1.0).sub(uSnow.uRainWetness.mul(0.65))),
        0.0,
        1.0
      ).mul(nonSnowMask);
      const dampMossColor = vec3(0.76, 0.86, 0.79);
      const sunColVec = vec3(sharedAtmo.uSunColor.r, sharedAtmo.uSunColor.g, sharedAtmo.uSunColor.b);
      const skyHorizVec = vec3(sharedAtmo.uSkyHorizon.r, sharedAtmo.uSkyHorizon.g, sharedAtmo.uSkyHorizon.b);
      const sunWarmTint = mix(vec3(1.0), sunColVec.mul(vec3(1.04, 1.01, 0.94)), float(0.45));
      const skyBounceTint = mix(vec3(1.0), skyHorizVec.mul(0.45).add(vec3(0.62, 0.62, 0.62)), float(0.24));
      texCol.assign(mix(texCol, texCol.mul(dampMossColor), humidMix.mul(0.38)));
      texCol.assign(mix(texCol, texCol.mul(sunWarmTint), warmSunMask.mul(0.42)));
      texCol.mulAssign(skyBounceTint);
    });

    const weatherSum = vWeather0.x.add(vWeather0.y).add(vWeather0.z).add(vWeather0.w).add(wFrost);
    If(weatherSum.greaterThan(0.005), () => {
      const chipFromCrack = vWeather0.y.mul(float(0.35).add(uCracksStyle.z.mul(0.65)));
      const mudWet = vWeather0.w.mul(0.32);
      const baseDegraded = applyDegradeLayersTsl(
        texCol,
        vWeather0.x,
        vWeather0.y.mul(float(0.55).add(uCracksStyle.y.mul(0.65))),
        chipFromCrack,
        vWeather0.z,
        vWeather0.w,
        wFrost,
        float(0.0),
        float(0.0),
        mudWet
      );
      texCol.assign(baseDegraded);

      // Custom Moss & Crack Texture Style overrides on painted weathering channels
      If(vWeather0.x.greaterThan(0.01), () => {
        const lichenThinMask = smoothstep(0.2, 0.7, uMossStyle.x);
        const mossBlendW = clamp(vWeather0.x.mul(mix(float(0.92), float(0.65), lichenThinMask)), 0.0, 0.95);
        texCol.assign(mix(texCol, cMoss, mossBlendW));
      });
      If(vWeather0.y.greaterThan(0.01), () => {
        const crackFreq = mix(float(5.2), float(2.1), clamp(uCracksStyle.x, 0.0, 1.0));
        const crackField1 = abs(
          sin(wp.x.mul(crackFreq).add(cos(wp.z.mul(crackFreq.mul(0.85))).mul(1.8)).add(orgFine.mul(3.4)))
        );
        const crackField2 = abs(
          cos(wp.z.mul(crackFreq.mul(1.15)).sub(sin(wp.x.mul(crackFreq.mul(0.92))).mul(1.7)).sub(orgMacro.mul(3.1)))
        );
        const minCrack = min(crackField1, crackField2);
        const crackWidth = mix(float(0.08), float(0.24), clamp(uCracksStyle.z, 0.0, 1.0));
        const crackCrevice = float(1.0).sub(smoothstep(0.0, crackWidth, minCrack));
        const chipHalo = smoothstep(crackWidth, crackWidth.mul(2.4), minCrack).mul(
          float(1.0).sub(smoothstep(crackWidth.mul(2.4), crackWidth.mul(4.2), minCrack))
        );
        const crackDarkCol = texCol.mul(mix(float(0.45), float(0.12), clamp(uCracksStyle.y, 0.0, 1.0)));
        const chipHighlightCol = texCol.mul(1.18);
        texCol.assign(
          mix(
            mix(texCol, chipHighlightCol, chipHalo.mul(vWeather0.y).mul(uCracksStyle.z.mul(0.75))),
            crackDarkCol,
            clamp(crackCrevice.mul(vWeather0.y).mul(float(0.65).add(uCracksStyle.y.mul(0.45))), 0.0, 0.95)
          )
        );
      });
    });

    const wet = float(1.0).sub(smoothstep(-1.72, float(-1.12).add(edgeJitter.mul(0.25)), wp.y));
    texCol.assign(mix(texCol, texCol.mul(isToon ? 0.64 : 0.6), wet.mul(isToon ? 0.52 : 0.58)));
    const submerged = float(1.0).sub(smoothstep(-2.08, -1.52, wp.y));
    texCol.assign(mix(texCol, vec3(0.11, 0.28, 0.58), submerged.mul(0.78)));

    // Projected animated underwater riverbed & shore bank solar caustics (when submerged)
    If(wp.y.lessThan(-1.35).and(uSnow.uSnowCoverage.lessThan(0.55)), () => {
      const subDepthMask = float(1.0).sub(smoothstep(-1.68, -1.35, wp.y));
      const cUvA = wpXZ.mul(0.62).add(vec2(uTime.mul(0.24), uTime.mul(-0.18)));
      const cUvB = wpXZ.mul(0.86).add(vec2(uTime.mul(-0.19), uTime.mul(0.27)));
      const cnA = abs(sin(cUvA.x.add(sin(cUvA.y.mul(1.3)).mul(0.65))).mul(sin(cUvA.y.add(cos(cUvA.x.mul(1.2)).mul(0.65)))));
      const cnB = abs(sin(cUvB.x.mul(1.25).sub(cos(cUvB.y.mul(1.3)).mul(0.55))).mul(sin(cUvB.y.mul(1.18).add(sin(cUvB.x.mul(1.22)).mul(0.55)))));
      const bedCaustic = pow(float(1.0).sub(clamp(min(cnA, cnB), 0.0, 1.0)), 4.6);
      const depthAtten = exp(max(float(0.0), float(-1.4).sub(wp.y)).mul(-0.34));
      const bedCamFade = float(1.0).sub(smoothstep(65.0, 165.0, length(cameraPosition.sub(wp))));
      texCol.addAssign(vec3(0.26, 0.42, 0.48).mul(bedCaustic).mul(subDepthMask).mul(depthAtten).mul(bedCamFade).mul(0.75));
    });

    // Live rainstorm ground darkening & small discrete reflective rainwater puddles on flat dirt & rock (none on grass)
    If(uSnow.uRainWetness.greaterThan(0.005), () => {
      const dryMask = float(1.0).sub(totalSnowCov);
      const rainStrength = clamp(uSnow.uRainWetness.mul(dryMask), 0.0, 1.0);
      const rainDarkMask = rainStrength.mul(0.36);
      texCol.assign(mix(texCol, texCol.mul(0.74), rainDarkMask));

      const puddle = evalRainPuddle(wpXZ, vW0, vW1, vW2, slopeSin, wp.y, rainStrength, dryMask);
      If(puddle.eligible.greaterThan(0.01), () => {
        // Dark saturated soil/stone rim bordering each puddle
        texCol.assign(mix(texCol, texCol.mul(0.56), puddle.rim.mul(0.68)));

        // Calm rainwater mirror reflection of the sky over darkened wet ground
        const sharedAtmo = getSharedBotwUniforms();
        const viewToCam = normalize(cameraPosition.sub(wp).add(vec3(0.0001)));
        const ndvPuddle = clamp(viewToCam.y, 0.0, 1.0);
        const pFresnel = float(0.08).add(float(0.86).mul(pow(max(float(0.0001), float(1.0).sub(ndvPuddle)), 3.2)));
        const pSkyRefl = mix(sharedAtmo.uSkyHorizon, sharedAtmo.uSkyZenith, clamp(ndvPuddle.mul(0.75).add(0.15), 0.0, 1.0));
        const pDay = float(1.0).sub(sharedAtmo.uNightFactor.mul(0.68));
        const puddleBed = texCol.mul(0.46);
        const puddleCol = mix(puddleBed, pSkyRefl.mul(pDay.mul(0.82).add(0.12)), clamp(pFresnel, 0.16, 0.88));
        texCol.assign(mix(texCol, puddleCol, puddle.mask));
      });
    });

    const vColorAttr = attribute('color', 'vec3');
    // Apply per-vertex height tint ONLY in standard terrain mode; in Land/WorldMap modes vertex color carries mask/region RGB directly
    const useHeightVertexShade = float(1.0).sub(max(uWorldMapMode, uGrayOtherLand));
    texCol.mulAssign(mix(vec3(1.0), vColorAttr, useHeightVertexShade));

    const otherLandMask = step(0.85, vColorAttr.r)
      .mul(uGrayOtherLand)
      .mul(float(1.0).sub(uWorldMapMode));
    const grayLandTone = mix(
      vec3(0.50, 0.44, 0.36),
      vec3(0.42, 0.46, 0.44),
      smoothstep(0.35, 0.75, orgFine)
    )
      .mul(float(0.90).add(clamp(wp.y.mul(0.02), 0.0, 0.12)))
      .mul(float(0.92).add(clamp(wn.y, 0.0, 1.0).mul(0.08)));
    texCol.assign(mix(texCol, grayLandTone, otherLandMask));

    const worldMapShaded = vColorAttr.mul(float(0.93).add(clamp(wn.y, 0.0, 1.0).mul(0.08)));
    texCol.assign(mix(texCol, worldMapShaded, uWorldMapMode));

    // Gentle drifting world-space cloud shadows across open sunlit terrain
    texCol.mulAssign(createDriftingCloudShadowNode(wpXZ));

    // Compute screen-space gradient of wSelectMask in uniform control flow (WGSL forbids dFdx/dFdy inside non-uniform If)
    const selectMaskGrad = length(vec2(dFdx(wSelectMask), dFdy(wSelectMask)));

    // Isolated region overlay (wSelectMask): 3D-shaded orange fill + fine bright orange boundary keyline.
    If(wSelectMask.greaterThan(0.005), () => {
      const selMask = smoothstep(0.18, 0.72, wSelectMask);
      const sunDirSel = normalize(getSharedBotwUniforms().uSunDir);
      const ndlSel = clamp(dot(wn, sunDirSel).mul(0.5).add(0.5), 0.0, 1.0);
      const crestUp = clamp(wn.y, 0.0, 1.0);
      const slopeShadeSel = mix(float(0.62), float(1.08), ndlSel)
        .mul(float(1.0).sub(slopeSin.mul(0.22)))
        .mul(clamp(float(0.86).add(wp.y.mul(0.014)), 0.80, 1.14));
      const orangeShadedDiffuse = mix(
        vec3(0.58, 0.14, 0.008),
        vec3(0.98, 0.40, 0.035),
        clamp(ndlSel.mul(0.72).add(crestUp.mul(0.28)), 0.0, 1.0)
      ).mul(slopeShadeSel);
      texCol.assign(mix(texCol, orangeShadedDiffuse, selMask.mul(0.84)));

      // Crisp fine bright orange keyline along the isolated area edge (~1.5–2.5 px at any zoom)
      const edgeHalfW = max(selectMaskGrad.mul(1.6), float(0.055));
      const edgeDist = abs(wSelectMask.sub(0.24));
      const keyline = float(1.0).sub(smoothstep(edgeHalfW.mul(0.35), edgeHalfW, edgeDist));
      const keylineColor = vec3(1.0, 0.62, 0.08);
      texCol.assign(mix(texCol, keylineColor, clamp(keyline.mul(0.96), 0.0, 1.0)));
    });

    // Live X-Ray Mountain Cave Carver topographic elevation contour rings (gated so 0 ALU outside cave mode)
    If(uCaveXRayMode.greaterThan(0.5), () => {
      const elevMask = smoothstep(1.65, 3.4, wp.y);
      const contourBand = smoothstep(0.84, 0.98, abs(sin(wp.y.mul(Math.PI * 1.35)))).mul(elevMask);
      const gridBand = max(
        smoothstep(0.955, 0.995, abs(sin(wp.x.mul(Math.PI * 0.45)))),
        smoothstep(0.955, 0.995, abs(sin(wp.z.mul(Math.PI * 0.45))))
      ).mul(elevMask);
      texCol.assign(
        mix(
          texCol,
          vec3(0.24, 0.82, 1.0),
          clamp(contourBand.mul(0.45).add(gridBand.mul(0.16)), 0.0, 0.55)
        )
      );
    });

    return vec4(texCol.mul(isToon ? 1.12 : 1.16), float(1.0));
  })();

  const baseTerrainRoughness = customGrass
    ? THREE.MathUtils.clamp(Math.max(0.92, customGrass.settings.roughness ?? 0.96), 0.88, 1.0)
    : 0.97;
  // vertexColors MUST be false because terrainColorNode already consumes attribute('color') explicitly;
  // leaving it true causes WebGPU NodeMaterial to multiply colorNode by vertexColor() a second time (blackening active Land!).
  const mat = new MeshStandardNodeMaterial({
    vertexColors: false,
    roughness: baseTerrainRoughness,
    metalness: 0.0,
    envMapIntensity: 0.16,
    flatShading: false,
  });
  mat.colorNode = terrainColorNode;
  // Physical 3D normal relief: full-range (0..260m) craggy mountain strata/rock relief + close-up (0..28m) grass-blade micro-bump
  mat.normalNode = Fn(() => {
    const wp = positionWorld;
    const wn = normalize(normalWorld);
    const vW0 = attribute('aW0', 'vec4');
    const vW1 = attribute('aW1', 'vec3');
    const vW2 = attribute('aW2', 'vec3');
    const wpXZ = vec2(wp.x, wp.z);
    const slopeSin = sqrt(clamp(float(1.0).sub(wn.y.mul(wn.y)), 0.0, 1.0));
    const gBumpRot = vec2(
      wpXZ.x.mul(0.80).add(wpXZ.y.mul(0.60)),
      wpXZ.y.mul(0.80).sub(wpXZ.x.mul(0.60))
    );
    const gBumpNA = tNoise2DTsl(gBumpRot.mul(0.085).add(vec2(5.7, 13.4))).sub(0.5);
    const gBumpNB = tNoise2DTsl(gBumpRot.mul(0.145).add(vec2(29.1, 3.8))).sub(0.5);
    const gBumpNC = tNoise2DTsl(vec2(wpXZ.x.mul(-0.62).add(wpXZ.y.mul(0.78)), wpXZ.x.mul(0.78).add(wpXZ.y.mul(0.62))).mul(0.115).add(vec2(17.2, 41.6))).sub(0.5);
    const gBumpBaseUv = wpXZ.mul(0.16);
    const uvGrassBump = xformTerrainUvTsl(
      gBumpBaseUv.mul(0.94).add(vec2(gBumpNA, gBumpNB).mul(0.34)),
      grassUv,
      grassRot + 0.21
    );
    const dUvGrassBumpX = dFdx(uvGrassBump);
    const dUvGrassBumpY = dFdy(uvGrassBump);
    const uvGrassBumpAlt = xformTerrainUvTsl(
      vec2(gBumpBaseUv.x.negate(), gBumpBaseUv.y)
        .mul(0.73)
        .add(vec2(17.3, 9.1))
        .add(vec2(gBumpNB.negate(), gBumpNC).mul(0.38)),
      grassUv,
      grassRot + 1.29
    );
    const dUvGrassBumpAltX = dFdx(uvGrassBumpAlt);
    const dUvGrassBumpAltY = dFdy(uvGrassBumpAlt);
    const uvDirtBump = xformTerrainUvTsl(wpXZ.mul(0.20), pathUv, pathRot);
    const dUvDirtBumpX = dFdx(uvDirtBump);
    const dUvDirtBumpY = dFdy(uvDirtBump);
    const uvDirtBumpAlt = xformTerrainUvTsl(wpXZ.mul(0.125).add(vec2(11.7, 23.4)), pathUv, pathRot + 0.68);
    const dUvDirtBumpAltX = dFdx(uvDirtBumpAlt);
    const dUvDirtBumpAltY = dFdy(uvDirtBumpAlt);
    const uvRiverBump = xformTerrainUvTsl(wpXZ.mul(0.16), cobbleUv, pathRot);
    const dUvRiverBumpX = dFdx(uvRiverBump);
    const dUvRiverBumpY = dFdy(uvRiverBump);
    const uvRiverBumpAlt = xformTerrainUvTsl(
      wpXZ.mul(0.16 * 0.71).add(vec2(11.4, 19.7)),
      cobbleUv,
      pathRot + 0.79
    );
    const dUvRiverBumpAltX = dFdx(uvRiverBumpAlt);
    const dUvRiverBumpAltY = dFdy(uvRiverBumpAlt);
    const uvSandBump = wpXZ.mul(0.16 * 1.32);
    const dUvSandBumpX = dFdx(uvSandBump);
    const dUvSandBumpY = dFdy(uvSandBump);
    const uvMossBump = wpXZ.mul(0.16 * 1.38);
    const dUvMossBumpX = dFdx(uvMossBump);
    const dUvMossBumpY = dFdy(uvMossBump);
    const uvLeavesBump = wpXZ.mul(0.16 * 1.22);
    const dUvLeavesBumpX = dFdx(uvLeavesBump);
    const dUvLeavesBumpY = dFdy(uvLeavesBump);
    const uvRockBump = xformTerrainUvTsl(wpXZ.mul(0.16 * 1.35), rockUv, rockRot);
    const dUvRockBumpX = dFdx(uvRockBump);
    const dUvRockBumpY = dFdy(uvRockBump);
    const grassWeight = clamp(vW0.x.add(vW1.x.mul(0.75)).add(vW2.z), 0.0, 1.0)
      .mul(float(1.0).sub(smoothstep(0.28, 0.62, slopeSin)));

    const camDist = length(cameraPosition.sub(wp));
    const closeFade = float(1.0).sub(smoothstep(10.0, 42.0, camDist)).mul(uTerrainDetailLevel).mul(uProcMicroNormal);
    const dirtCloseFade = float(1.0).sub(smoothstep(16.0, 68.0, camDist)).mul(uTerrainDetailLevel).mul(clamp(uProcMicroNormal.mul(0.85).add(0.25), 0.25, 1.4));
    const mtnPresence = clamp(
      max(
        vW0.z.add(vW0.w.mul(0.85)),
        max(smoothstep(0.24, 0.55, slopeSin), smoothstep(7.5, 16.0, wp.y))
      ),
      0.0,
      1.0
    );
    const mtnRangeFade = float(1.0)
      .sub(smoothstep(95.0, 265.0, camDist))
      .mul(mtnPresence)
      .mul(clamp(uProcMicroNormal.mul(0.85).add(0.35), 0.35, 1.4));

    // Per-layer tactile normal boost (Pebbles, Rocks, Soil, Dirt, Moss, Sand, Snow) so up-close gameplay feels 3D & high-res
    const layerReliefBoost = clamp(
      vW0.z.mul(uRockStyle.z.mul(1.35))
        .add(vW1.y.mul(uPebblesStyle.w.mul(1.55)))
        .add(vW2.y.mul(uSoilStyle.z.mul(1.25)))
        .add(vW1.z.mul(mix(uDirtStyle.z.mul(1.15), uSoilStyle.z.mul(1.25), uIsFreeformBareEarth)))
        .add(vW1.x.mul(uMossStyle.w.mul(1.15)))
        .add(vW0.y.mul(uSandStyle.y.mul(0.95)))
        .add(vW0.w.mul(uSnowStyle.z.mul(0.85))),
      0.0,
      1.8
    );

    const perturbedWorld = wn.toVar();
    If(
      closeFade
        .greaterThan(0.01)
        .or(dirtCloseFade.greaterThan(0.01))
        .or(mtnRangeFade.greaterThan(0.01))
        .or(layerReliefBoost.greaterThan(0.02)),
      () => {
      // 1. Multi-scale craggy rock facet & geological strata 3D normal perturbation (visible across entire mountain)
      const cragFreq = float(0.42);
      const cragP = wpXZ.mul(cragFreq).add(vec2(wp.y.mul(0.28), wp.y.mul(-0.22)));
      const crag0 = float(1.0).sub(abs(tNoise2DTsl(cragP).mul(2.0).sub(1.0)));
      const cragX = float(1.0).sub(abs(tNoise2DTsl(cragP.add(vec2(0.14, 0.0))).mul(2.0).sub(1.0))).sub(crag0);
      const cragZ = float(1.0).sub(abs(tNoise2DTsl(cragP.add(vec2(0.0, 0.14))).mul(2.0).sub(1.0))).sub(crag0);

      const fineFreq = mix(float(2.2), float(4.2), max(slopeSin, clamp(layerReliefBoost.mul(0.5), 0.0, 1.0)));
      const fineP = wpXZ.mul(fineFreq).add(vec2(wp.y.mul(1.15), wp.y.mul(-0.95)));
      const fine0 = tNoise2DTsl(fineP);
      const fineX = tNoise2DTsl(fineP.add(vec2(0.11, 0.0))).sub(fine0);
      const fineZ = tNoise2DTsl(fineP.add(vec2(0.0, 0.11))).sub(fine0);

      // Horizontal geological strata & terrace ledge normal step
      const strataPhase = wp.y.mul(2.35).add(crag0.mul(3.4)).add(sin(wp.x.mul(0.08).sub(wp.z.mul(0.06))).mul(1.8));
      const strataDy = cos(strataPhase).mul(0.42).add(cos(wp.y.mul(5.4).add(fine0.mul(2.6))).mul(0.24)).mul(mtnRangeFade);

      const mtnStr = mtnRangeFade.mul(mix(float(0.65), float(1.45), slopeSin)).mul(float(0.6).add(uRockStyle.z.mul(0.8)));
      const closeStr = closeFade.mul(mix(float(0.48), float(1.15), max(slopeSin, layerReliefBoost.mul(0.65))));

      const totalDx = cragX.mul(mtnStr.mul(1.35)).add(fineX.mul(max(mtnStr.mul(0.85), closeStr))).toVar();
      const totalDz = cragZ.mul(mtnStr.mul(1.35)).add(fineZ.mul(max(mtnStr.mul(0.85), closeStr))).toVar();

      If(closeFade.mul(grassWeight).greaterThan(0.01), () => {
        const bumpEps = float(0.006);
        const gH0 = sampleTerrainBump(uvGrassBump, dUvGrassBumpX, dUvGrassBumpY, int(TERRAIN_TEX_LAYER.GRASS)).r;
        const gHx = sampleTerrainBump(uvGrassBump.add(vec2(bumpEps, 0.0)), dUvGrassBumpX, dUvGrassBumpY, int(TERRAIN_TEX_LAYER.GRASS)).r.sub(gH0);
        const gHz = sampleTerrainBump(uvGrassBump.add(vec2(0.0, bumpEps)), dUvGrassBumpX, dUvGrassBumpY, int(TERRAIN_TEX_LAYER.GRASS)).r.sub(gH0);
        const grassBumpStr = grassWeight.mul(closeFade).mul(float(0.85).add(uGrassStyle.y.mul(0.95)));
        totalDx.addAssign(gHx.mul(grassBumpStr));
        totalDz.addAssign(gHz.mul(grassBumpStr));
      });

      // Road & Dirt tactile surface normal relief (Smooth / Grooved / Bumpy / Puddles / Rocky + 512px ground texture bump)
      const roadDirtW = clamp(vW2.y.add(vW1.z.mul(float(1.0).sub(uIsFreeformBareEarth))), 0.0, 1.0);
      If(roadDirtW.greaterThan(0.03).and(dirtCloseFade.greaterThan(0.01)), () => {
        const isSmoothN = float(1.0).sub(smoothstep(0.2, 0.8, abs(uDirtSurfaceStyle.sub(0.0))));
        const isGroovedN = float(1.0).sub(smoothstep(0.2, 0.8, abs(uDirtSurfaceStyle.sub(1.0))));
        const isBumpyN = float(1.0).sub(smoothstep(0.2, 0.8, abs(uDirtSurfaceStyle.sub(2.0))));
        const isRockyN = float(1.0).sub(smoothstep(0.2, 0.8, abs(uDirtSurfaceStyle.sub(4.0))));
        const isRockyGrainN = float(1.0).sub(smoothstep(0.2, 0.8, abs(uDirtNoiseKind.sub(2.0))));

        const dEps = float(0.0042);
        const dH0 = sampleTerrainBump(uvDirtBump, dUvDirtBumpX, dUvDirtBumpY, uDirtTexLayer).r;
        const dHx = sampleTerrainBump(uvDirtBump.add(vec2(dEps, 0.0)), dUvDirtBumpX, dUvDirtBumpY, uDirtTexLayer).r.sub(dH0);
        const dHz = sampleTerrainBump(uvDirtBump.add(vec2(0.0, dEps)), dUvDirtBumpX, dUvDirtBumpY, uDirtTexLayer).r.sub(dH0);

        const bumpFreq = mix(
          float(2.4),
          float(8.6),
          clamp(isRockyN.mul(0.85).add(isRockyGrainN.mul(0.65)).add(isBumpyN.mul(0.35)), 0.0, 1.0)
        );
        const rP = wpXZ.mul(bumpFreq);
        const r0 = tNoise2DTsl(rP);
        const rDx = tNoise2DTsl(rP.add(vec2(0.12, 0.0))).sub(r0);
        const rDz = tNoise2DTsl(rP.add(vec2(0.0, 0.12))).sub(r0);
        const rutRidgeDx = cos(wp.x.mul(3.4).add(wp.z.mul(3.4)).add(r0.mul(2.6))).mul(0.32).mul(isGroovedN).mul(float(0.45).add(uDirtRutStrength.mul(0.55)));
        const styleReliefGain = mix(
          float(0.42),
          float(1.18).add(isBumpyN.mul(0.65)).add(isRockyN.mul(0.92)).add(isRockyGrainN.mul(0.55)),
          float(1.0).sub(isSmoothN)
        );
        const soilWeightBoost = vW2.y.mul(uSoilStyle.z.mul(0.75));
        const roadBumpStr = roadDirtW.mul(dirtCloseFade).mul(float(0.68).add(uDirtBumpStrength.mul(0.72)).add(soilWeightBoost)).mul(styleReliefGain);
        const texReliefGain = roadDirtW.mul(dirtCloseFade).mul(
          float(1.95).add(uDirtStyle.z.mul(1.65)).add(vW2.y.mul(uSoilStyle.z.mul(1.25))).add(isRockyGrainN.mul(0.85))
        );
        totalDx.addAssign(dHx.mul(texReliefGain).add(rDx.mul(roadBumpStr.mul(1.45))).add(rutRidgeDx.mul(roadDirtW).mul(closeFade)));
        totalDz.addAssign(dHz.mul(texReliefGain).add(rDz.mul(roadBumpStr.mul(1.45))).add(rutRidgeDx.mul(roadDirtW).mul(closeFade)));
      });

      // Unpainted Open World bare earthy mud clod, pebble & fissure normal relief
      const bareSoilW = clamp(vW1.z.mul(uIsFreeformBareEarth), 0.0, 1.0);
      If(bareSoilW.greaterThan(0.02).and(dirtCloseFade.greaterThan(0.01)), () => {
        const sEps = float(0.004);
        const uvSoilB = uvDirtBump.mul(1.15);
        const dUvSoilBX = dUvDirtBumpX.mul(1.15);
        const dUvSoilBY = dUvDirtBumpY.mul(1.15);
        const sH0 = sampleTerrainBump(uvSoilB, dUvSoilBX, dUvSoilBY, uDirtTexLayer).r;
        const sHx = sampleTerrainBump(uvSoilB.add(vec2(sEps, 0.0)), dUvSoilBX, dUvSoilBY, uDirtTexLayer).r.sub(sH0);
        const sHz = sampleTerrainBump(uvSoilB.add(vec2(0.0, sEps)), dUvSoilBX, dUvSoilBY, uDirtTexLayer).r.sub(sH0);

        const soilClodP = wpXZ.mul(2.45);
        const soilC0 = tNoise2DTsl(soilClodP);
        const soilCx = tNoise2DTsl(soilClodP.add(vec2(0.14, 0.0))).sub(soilC0);
        const soilCz = tNoise2DTsl(soilClodP.add(vec2(0.0, 0.14))).sub(soilC0);
        const soilGritP = wpXZ.mul(8.6).add(vec2(4.1, 9.3));
        const soilG0 = tNoise2DTsl(soilGritP);
        const soilGx = tNoise2DTsl(soilGritP.add(vec2(0.11, 0.0))).sub(soilG0);
        const soilGz = tNoise2DTsl(soilGritP.add(vec2(0.0, 0.11))).sub(soilG0);

        const soilBumpStr = bareSoilW.mul(dirtCloseFade).mul(float(0.85).add(uSoilStyle.z.mul(0.95)));
        totalDx.addAssign(sHx.mul(2.85).add(soilCx.mul(1.05)).add(soilGx.mul(0.85)).mul(soilBumpStr));
        totalDz.addAssign(sHz.mul(2.85).add(soilCz.mul(1.05)).add(soilGz.mul(0.85)).mul(soilBumpStr));
      });

      // Riverbed gravel & cobble tactile 3D normal relief from terrainBumpArray[RIVER_PEBBLES]
      If(vW1.y.greaterThan(0.02).and(dirtCloseFade.greaterThan(0.01)), () => {
        const rSizeScale = mix(float(1.18), float(0.84), clamp(uPebblesStyle.y, 0.0, 1.0));
        const rEps = float(0.0038);
        const uvRA = uvRiverBump.mul(rSizeScale);
        const dUvRAX = dUvRiverBumpX.mul(rSizeScale);
        const dUvRAY = dUvRiverBumpY.mul(rSizeScale);
        const rH0 = sampleTerrainBump(uvRA, dUvRAX, dUvRAY, int(TERRAIN_TEX_LAYER.RIVER_PEBBLES)).r;
        const rHx = sampleTerrainBump(uvRA.add(vec2(rEps, 0.0)), dUvRAX, dUvRAY, int(TERRAIN_TEX_LAYER.RIVER_PEBBLES)).r.sub(rH0);
        const rHz = sampleTerrainBump(uvRA.add(vec2(0.0, rEps)), dUvRAX, dUvRAY, int(TERRAIN_TEX_LAYER.RIVER_PEBBLES)).r.sub(rH0);
        const riverBumpStr = vW1.y.mul(dirtCloseFade).mul(float(1.35).add(uPebblesStyle.w.mul(1.85)));
        totalDx.addAssign(rHx.mul(riverBumpStr));
        totalDz.addAssign(rHz.mul(riverBumpStr));
      });

      // Sand ripples, Moss cushions, Fallen Leaves & Alpine Rock 512px micro-bump relief
      If(vW0.y.greaterThan(0.02).and(dirtCloseFade.greaterThan(0.01)), () => {
        const sEps = float(0.0045);
        const sh0 = sampleTerrainBump(uvSandBump, dUvSandBumpX, dUvSandBumpY, int(TERRAIN_TEX_LAYER.SAND)).r;
        const shx = sampleTerrainBump(uvSandBump.add(vec2(sEps, 0.0)), dUvSandBumpX, dUvSandBumpY, int(TERRAIN_TEX_LAYER.SAND)).r.sub(sh0);
        const shz = sampleTerrainBump(uvSandBump.add(vec2(0.0, sEps)), dUvSandBumpX, dUvSandBumpY, int(TERRAIN_TEX_LAYER.SAND)).r.sub(sh0);
        const sandBumpStr = vW0.y.mul(dirtCloseFade).mul(float(0.85).add(uSandStyle.y.mul(1.55)));
        totalDx.addAssign(shx.mul(sandBumpStr));
        totalDz.addAssign(shz.mul(sandBumpStr));
      });
      If(vW1.x.greaterThan(0.02).and(dirtCloseFade.greaterThan(0.01)), () => {
        const mEps = float(0.0042);
        const mh0 = sampleTerrainBump(uvMossBump, dUvMossBumpX, dUvMossBumpY, int(TERRAIN_TEX_LAYER.MOSS)).r;
        const mhx = sampleTerrainBump(uvMossBump.add(vec2(mEps, 0.0)), dUvMossBumpX, dUvMossBumpY, int(TERRAIN_TEX_LAYER.MOSS)).r.sub(mh0);
        const mhz = sampleTerrainBump(uvMossBump.add(vec2(0.0, mEps)), dUvMossBumpX, dUvMossBumpY, int(TERRAIN_TEX_LAYER.MOSS)).r.sub(mh0);
        const mossBumpStr = vW1.x.mul(dirtCloseFade).mul(float(0.95).add(uMossStyle.w.mul(1.55)));
        totalDx.addAssign(mhx.mul(mossBumpStr));
        totalDz.addAssign(mhz.mul(mossBumpStr));
      });
      If(vW2.x.greaterThan(0.02).and(dirtCloseFade.greaterThan(0.01)), () => {
        const lEps = float(0.0042);
        const lh0 = sampleTerrainBump(uvLeavesBump, dUvLeavesBumpX, dUvLeavesBumpY, int(TERRAIN_TEX_LAYER.FALLEN_LEAVES)).r;
        const lhx = sampleTerrainBump(uvLeavesBump.add(vec2(lEps, 0.0)), dUvLeavesBumpX, dUvLeavesBumpY, int(TERRAIN_TEX_LAYER.FALLEN_LEAVES)).r.sub(lh0);
        const lhz = sampleTerrainBump(uvLeavesBump.add(vec2(0.0, lEps)), dUvLeavesBumpX, dUvLeavesBumpY, int(TERRAIN_TEX_LAYER.FALLEN_LEAVES)).r.sub(lh0);
        const leafBumpStr = vW2.x.mul(dirtCloseFade).mul(float(1.15).add(uLeavesStyle.y.mul(1.65)));
        totalDx.addAssign(lhx.mul(leafBumpStr));
        totalDz.addAssign(lhz.mul(leafBumpStr));
      });
      If(mtnPresence.greaterThan(0.02).and(dirtCloseFade.greaterThan(0.01)), () => {
        const rkEps = float(0.0045);
        const rkh0 = sampleTerrainBump(uvRockBump, dUvRockBumpX, dUvRockBumpY, int(TERRAIN_TEX_LAYER.ALPINE_ROCK)).r;
        const rkhx = sampleTerrainBump(uvRockBump.add(vec2(rkEps, 0.0)), dUvRockBumpX, dUvRockBumpY, int(TERRAIN_TEX_LAYER.ALPINE_ROCK)).r.sub(rkh0);
        const rkhz = sampleTerrainBump(uvRockBump.add(vec2(0.0, rkEps)), dUvRockBumpX, dUvRockBumpY, int(TERRAIN_TEX_LAYER.ALPINE_ROCK)).r.sub(rkh0);
        const rockBumpStr = mtnPresence.mul(dirtCloseFade).mul(float(0.85).add(uRockStyle.z.mul(1.45)));
        totalDx.addAssign(rkhx.mul(rockBumpStr));
        totalDz.addAssign(rkhz.mul(rockBumpStr));
      });

      // Subtle tactile sod-lip edge bump & embedded shoreline grit pebbles where water laps mud/sand/dirt
      const nGrassBank = clamp(vW0.x.add(vW1.x.mul(0.75)).add(vW2.z), 0.0, 1.0);
      const nDirtBank = clamp(vW1.z.add(vW2.y).add(vW1.y.mul(0.8)).add(vW0.y.mul(0.65)), 0.0, 1.0);
      const sodLipNormalMask = smoothstep(0.05, 0.35, nGrassBank)
        .mul(smoothstep(0.05, 0.35, nDirtBank))
        .mul(dirtCloseFade);
      If(sodLipNormalMask.greaterThan(0.01), () => {
        const lipP = wpXZ.mul(3.1).add(vec2(gBumpNA.mul(2.1), gBumpNB.mul(2.1)));
        const lipH0 = tNoise2DTsl(lipP);
        const lipDx = tNoise2DTsl(lipP.add(vec2(0.14, 0.0))).sub(lipH0);
        const lipDz = tNoise2DTsl(lipP.add(vec2(0.0, 0.14))).sub(lipH0);
        const lipGain = sodLipNormalMask.mul(1.85);
        totalDx.addAssign(lipDx.mul(lipGain));
        totalDz.addAssign(lipDz.mul(lipGain));
      });
      const shoreGritNoise = tNoise2DTsl(wpXZ.mul(2.4).add(vec2(5.1, 12.7))).sub(0.5).mul(0.32);
      const shoreGritMask = smoothstep(0.02, 0.36, vW1.y.add(shoreGritNoise.mul(smoothstep(0.0, 0.08, vW1.y))))
        .mul(smoothstep(0.02, 0.38, clamp(vW1.z.add(vW2.y).add(vW0.y.mul(0.75)), 0.0, 1.0).add(shoreGritNoise)))
        .mul(dirtCloseFade)
        .mul(clamp(uShoreConfig.y, 0.0, 1.5))
        .mul(smoothstep(0.0, 0.08, uShoreConfig.y));
      If(shoreGritMask.greaterThan(0.01), () => {
        const gritP = wpXZ.mul(12.2).add(vec2(3.7, 9.1));
        const grit0 = tNoise2DTsl(gritP);
        const gritDx = tNoise2DTsl(gritP.add(vec2(0.11, 0.0))).sub(grit0);
        const gritDz = tNoise2DTsl(gritP.add(vec2(0.0, 0.11))).sub(grit0);
        const gritGain = shoreGritMask.mul(1.55);
        totalDx.addAssign(gritDx.mul(gritGain));
        totalDz.addAssign(gritDz.mul(gritGain));
      });

      perturbedWorld.assign(normalize(wn.add(vec3(totalDx.negate(), strataDy.negate(), totalDz.negate()))));
    });

    // Flatten rainwater puddle normals to mirror-level water + fine raindrop impact ripples (dirt & rock only)
    const uSnowNorm = getSharedSnowUniforms();
    If(uSnowNorm.uRainWetness.greaterThan(0.005), () => {
      const notSnowNorm = float(1.0).sub(smoothstep(0.15, 0.65, uSnowNorm.uSnowCoverage));
      const rainStrNorm = clamp(uSnowNorm.uRainWetness.mul(notSnowNorm), 0.0, 1.0);
      const puddleN = evalRainPuddle(wpXZ, vW0, vW1, vW2, slopeSin, wp.y, rainStrNorm, notSnowNorm);
      If(puddleN.eligible.greaterThan(0.01), () => {
        // Fine tiled circular raindrop splash rings scaled for small puddles
        const cellUv = fract(wpXZ.mul(1.85)).sub(0.5);
        const cellId = floor(wpXZ.mul(1.85));
        const cellSeed = tHash21Tsl(cellId);
        const dropPhase = fract(uTime.mul(1.25).add(cellSeed));
        const ringDist = length(cellUv);
        const ringWave = sin(ringDist.mul(26.0).sub(dropPhase.mul(14.0)))
          .mul(float(1.0).sub(smoothstep(0.02, 0.44, ringDist)))
          .mul(float(1.0).sub(dropPhase))
          .mul(0.055)
          .mul(rainStrNorm);
        const rippleDir = normalize(vec2(cellUv.x.add(0.0001), cellUv.y.add(0.0001)));
        const calmPuddleN = normalize(vec3(rippleDir.x.mul(ringWave), float(1.0), rippleDir.y.mul(ringWave)));
        perturbedWorld.assign(normalize(mix(perturbedWorld, calmPuddleN, puddleN.mask)));
      });
    });

    const wSelNorm = attribute('aWeather1', 'vec3').y;
    If(wSelNorm.greaterThan(0.01), () => {
      const selMaskNorm = smoothstep(0.18, 0.68, wSelNorm);
      // Keep true geometric terrain normal + 35% surface relief so sculpted hills, ridges & crags read clearly in 3D
      perturbedWorld.assign(normalize(mix(perturbedWorld, wn, selMaskNorm.mul(0.65))));
    });

    return transformNormalToView(perturbedWorld);
  })();
  mat.roughnessNode = Fn(() => {
    const vW0 = attribute('aW0', 'vec4');
    const vW1 = attribute('aW1', 'vec3');
    const vW2 = attribute('aW2', 'vec3');
    const wp = positionWorld;
    const wn = normalize(normalWorld);
    const vWeather0 = attribute('aWeather0', 'vec4');
    const vWeather1 = attribute('aWeather1', 'vec3');
    const wFrostR = vWeather1.x;
    const finalRough = float(baseTerrainRoughness).toVar();
    const weatherSum = vWeather0.x.add(vWeather0.y).add(vWeather0.z).add(vWeather0.w).add(wFrostR);
    If(weatherSum.greaterThan(0.005), () => {
      finalRough.assign(
        applyDegradeRoughnessTsl(
          float(baseTerrainRoughness),
          vWeather0.x,
          vWeather0.y,
          vWeather0.y.mul(0.55),
          vWeather0.z,
          vWeather0.w,
          wFrostR,
          float(0.0),
          float(0.0),
          vWeather0.w.mul(0.32)
        )
      );
    });

    // Apply per-texture specular / reflectivity controls (Melted/Icy Snow, Natural Matte Rocks, Sand, Smooth River Pebbles)
    const snowSpecRough = mix(float(0.96), float(0.52), clamp(uSnowStyle.x.mul(0.75).add(uSnowStyle.y.mul(0.35)), 0.0, 1.0));
    const rockSpecRough = mix(float(0.96), float(0.64), clamp(uRockStyle.y, 0.0, 1.0));
    const sandSpecRough = mix(float(0.94), float(0.66), clamp(uSandStyle.z, 0.0, 1.0));
    const pebbleSpecRough = mix(float(0.94), float(0.64), clamp(uPebblesStyle.x, 0.0, 1.0));
    finalRough.assign(mix(finalRough, snowSpecRough, clamp(vW0.w, 0.0, 1.0)));
    finalRough.assign(mix(finalRough, rockSpecRough, clamp(vW0.z, 0.0, 1.0)));
    finalRough.assign(mix(finalRough, sandSpecRough, clamp(vW0.y, 0.0, 1.0)));
    finalRough.assign(mix(finalRough, pebbleSpecRough, clamp(vW1.y, 0.0, 1.0)));

    // Muddy dirt damp-vs-dry roughness contrast: dusty matte clod crests (0.96) vs subtly damp muddy hollows (0.70..0.82)
    const anyDirtRoughW = clamp(vW1.z.add(vW2.y), 0.0, 1.0);
    const uvDirtRough = xformTerrainUvTsl(vec2(wp.x, wp.z).mul(0.20), pathUv, pathRot);
    const dUvDirtRoughX = dFdx(uvDirtRough);
    const dUvDirtRoughY = dFdy(uvDirtRough);
    If(anyDirtRoughW.greaterThan(0.02), () => {
      const dirtH = sampleTerrainBump(uvDirtRough, dUvDirtRoughX, dUvDirtRoughY, uDirtTexLayer).r;
      const dampPatch = smoothstep(0.32, 0.76, tNoise2DTsl(vec2(wp.x, wp.z).mul(0.14).add(vec2(5.3, 8.7))));
      const mudHollowMask = float(1.0).sub(smoothstep(0.18, 0.54, dirtH)).mul(float(0.45).add(dampPatch.mul(0.55)));
      const dirtRoughVal = mix(float(0.96), float(0.70), clamp(mudHollowMask, 0.0, 0.85));
      finalRough.assign(mix(finalRough, dirtRoughVal, anyDirtRoughW));
    });

    // Subtle matte-damp shoreline moisture only right beside actual water level (zero mirror glare spots on tilted banks!)
    const shoreWaterProx = max(
      smoothstep(uShoreWaterY.add(0.42), uShoreWaterY.sub(0.06), wp.y),
      smoothstep(-0.85, -1.42, wp.y)
    );
    const shoreGrassBlock = float(1.0).sub(smoothstep(0.34, 0.72, clamp(vW0.x.add(vW2.z), 0.0, 1.0)));
    const shoreMudSandW = clamp(vW1.z.add(vW2.y).add(vW0.y.mul(0.85)), 0.0, 1.0);
    const shoreWetJitter = tNoise2DTsl(vec2(wp.x, wp.z).mul(1.85).add(vec2(4.1, 11.7))).sub(0.5).mul(0.34);
    const shoreMarginWet = clamp(
      smoothstep(0.02, 0.38, vW1.y.add(shoreWetJitter.mul(smoothstep(0.0, 0.09, vW1.y))))
        .mul(smoothstep(0.02, 0.4, shoreMudSandW.add(shoreWetJitter.mul(smoothstep(0.0, 0.09, shoreMudSandW)))))
        .mul(2.1)
        .add(vW2.y.mul(0.36))
        .mul(shoreGrassBlock)
        .mul(shoreWaterProx)
        .mul(clamp(uShoreConfig.x, 0.0, 1.5))
        .mul(smoothstep(0.0, 0.08, uShoreConfig.x))
        .mul(smoothstep(0.0, 0.06, clamp(uShoreMarginDepth, 0.0, 2.2)))
        .mul(mix(float(0.35), float(1.45), clamp(uShoreMarginDepth.mul(0.5), 0.0, 1.0))),
      0.0,
      1.0
    );
    If(shoreMarginWet.greaterThan(0.01), () => {
      const sheenMicro = smoothstep(0.28, 0.78, tNoise2DTsl(vec2(wp.x, wp.z).mul(2.6).add(vec2(7.2, 3.9))));
      const wetShoreRough = mix(float(0.84), float(0.64), sheenMicro);
      finalRough.assign(mix(finalRough, wetShoreRough, shoreMarginWet.mul(0.62)));
    });

    If(uAtmosphereMoistureTint.greaterThan(0.5), () => {
      const lowGladeMoisture = smoothstep(1.8, -0.9, wp.y).mul(0.55).add(
        smoothstep(0.42, 0.86, tNoise2DTsl(vec2(wp.x, wp.z).mul(0.08).add(vec2(3.4, 9.1)))).mul(0.45)
      );
      const nonGrassRoughMask = float(1.0).sub(smoothstep(0.45, 0.85, clamp(vW0.x.add(vW2.z), 0.0, 1.0)).mul(0.7));
      finalRough.subAssign(lowGladeMoisture.mul(nonGrassRoughMask).mul(0.10));
    });

    const slopeAmt = clamp(float(1.0).sub(abs(wn.y)), 0.0, 1.0);
    const slopeSinR = sqrt(clamp(float(1.0).sub(wn.y.mul(wn.y)), 0.0, 1.0));
    const uSnowRough = getSharedSnowUniforms();
    If(uSnowRough.uSnowCoverage.greaterThan(0.002), () => {
      const upFlat = float(1.0).sub(smoothstep(0.36, 0.84, slopeAmt));
      const aboveWaterRough = smoothstep(-1.42, -0.78, wp.y);
      finalRough.assign(mix(finalRough, float(0.92), uSnowRough.uSnowCoverage.mul(upFlat).mul(aboveWaterRough)));
    });
    // Only create mirror-smooth reflective puddles on flat dirt & rock when actively raining; keep grass completely puddle-free and matte
    If(uSnowRough.uRainWetness.greaterThan(0.005), () => {
      const notSnowy = float(1.0).sub(smoothstep(0.15, 0.65, uSnowRough.uSnowCoverage));
      const rainStrR = clamp(uSnowRough.uRainWetness.mul(notSnowy), 0.0, 1.0);
      const wpXZ = vec2(wp.x, wp.z);
      const puddleR = evalRainPuddle(wpXZ, vW0, vW1, vW2, slopeSinR, wp.y, rainStrR, notSnowy);
      If(puddleR.eligible.greaterThan(0.01), () => {
        // Slightly damp surrounding dirt/rock without adding sheen to grass
        finalRough.assign(mix(finalRough, float(0.84), rainStrR.mul(0.4).mul(puddleR.eligible)));
        finalRough.assign(mix(finalRough, float(0.04), puddleR.mask));
      });
    });
    const wSelRough = vWeather1.y;
    If(wSelRough.greaterThan(0.01), () => {
      const selMaskRough = smoothstep(0.18, 0.68, wSelRough);
      finalRough.assign(mix(finalRough, float(0.86), selMaskRough));
    });
    return clamp(finalRough, float(0.04), float(1.0));
  })();
  // Subtle shaded warm-orange shadow floor so dark valleys stay readable orange without washing out 3D light & shadows
  mat.emissiveNode = Fn(() => {
    const wSelEm = attribute('aWeather1', 'vec3').y;
    const selMaskEm = smoothstep(0.18, 0.68, wSelEm);
    const upShade = float(0.42).add(clamp(normalize(normalWorld).y, 0.0, 1.0).mul(0.58));
    return vec3(0.14, 0.032, 0.002).mul(upShade).mul(selMaskEm);
  })();
  // Zero Fresnel rim sheen on terrain so grass, dirt, and rock stay naturally matte in direct sunlight
  attachBotwPainterlyShader(mat, { rimStrengthScale: 0.0, shadowLiftScale: 0.85, skipWorldSnow: true });
  return {
    material: mat,
    updateMountainUniforms: (cfg?: MountainProfileConfig) => {
      const m = cfg ?? createDefaultMountainConfig();
      uMtnRockH.value = m.rockStartHeight;
      uMtnSnowH.value = m.snowStartHeight;
      uMtnBandSoftness.value = Math.max(0.18, m.bandTransition * 3.8);
      uMtnNoiseScale.value = m.noiseScale;
      uMtnNoiseMode.value = resolveMountainNoiseIndex(m.noiseType);
      uMtnRoughness.value = m.roughness;
      uMtnRandomness.value = m.randomness;
    },
    updateProceduralUniforms: (cfg?: ProceduralTerrainConfig) => {
      const p = cfg ?? createDefaultProceduralConfig();
      uProcCliffThreshold.value = p.cliffSlopeThreshold;
      uProcAutoSlopeBlend.value = p.autoSlopeBlend;
      uProcTriplanarStrength.value = p.triplanarStrength;
      uProcMicroNormal.value = p.microNormalStrength;
      uProcCurvatureMoss.value = p.curvatureMoss;
    },
    updateTerrainQualityUniforms: (tier: TerrainQualityTier) => {
      uTerrainDetailLevel.value = resolveTerrainQualityThresholds(tier).detailLevel;
    },
    updateDirtUniforms: (cfg?: DirtAndRoadConfig) => {
      const dc = cfg ?? createDefaultDirtAndRoadConfig();
      uDirtTexLayer.value = resolveGroundTextureLayer(inferDirtTextureId(dc));
      uDirtHeroCol.value.set(dc.heroColor);
      uDirtSecCol.value.set(dc.secondaryColor);
      uDirtShoreCol.value.set(dc.shoreEarthColor ?? '#362216');
      uDirtAltMix.value.set(
        dc.heroAltitudeMix ?? 0.50,
        dc.secondaryAltitudeMix ?? 0.68,
        dc.shoreAltitudeMix ?? 0.48
      );
      uDirtEdgeRoughness.value = dc.edgeRoughness ?? 0.68;
      uDirtSurfaceStyle.value = resolveRoadSurfaceStyleIndex(dc.surfaceTextureStyle);
      uDirtRutStrength.value = dc.roadRutDepth ?? 0.42;
      uDirtUseCustom.value = 1;
      uDirtNoiseKind.value = resolveDirtNoiseIndex(dc.noiseKind);
      uDirtNoiseContrast.value = dc.noiseContrast;
      uDirtBumpStrength.value = dc.bumpStrength;
      uDirtDegrade.value = dc.degradeAmount;
      uDirtPuddleDensity.value = dc.puddleDensity ?? 0.48;
      uDirtPuddleScale.value = Math.max(0.35, dc.puddleScale ?? 1.0);
    },
    updateTexturePaletteUniforms: (cfg?: TerrainTexturePaletteSettings) => {
      const pal = resolveTexturePaletteSettings(cfg);
      uSnowStyle.value.set(pal.snow.finish, pal.snow.sparkle, pal.snow.relief);
      uMossStyle.value.set(pal.moss.style, pal.moss.hueShift, pal.moss.clumpSpread, pal.moss.fuzziness);
      uRockStyle.value.set(pal.rocks.style, pal.rocks.reflectivity, pal.rocks.relief);
      uCracksStyle.value.set(pal.cracks.pattern, pal.cracks.depthDarkness, pal.cracks.chipWidth);
      uPebblesStyle.value.set(
        pal.pebbles.smoothness,
        pal.pebbles.sizeUniformity,
        pal.pebbles.density,
        pal.pebbles.bump
      );
      uSandStyle.value.set(pal.sand.warmthHue, pal.sand.grainRipple, pal.sand.wetSheen);
      uSoilStyle.value.set(pal.soil.earthTone, pal.soil.clumpFurrow, pal.soil.gritRelief);
      uDirtStyle.value.set(pal.dirt.warmthTone, pal.dirt.trailGrit, pal.dirt.bumpRelief);
      uGrassStyle.value.set(pal.grass.hueVariation, pal.grass.bladeDetail, pal.grass.patchDapple);
      uLeavesStyle.value.set(pal.leaves.autumnHueMix, pal.leaves.crunchRelief, 0);
      uAtmosphereMoistureTint.value = pal.atmosphereMoistureTint !== false ? 1.0 : 0.0;
    },
    updateUnderlayerUniforms: (contrast?: number, coverage?: number) => {
      if (contrast !== undefined) uUnderlayerContrast.value = contrast;
      if (coverage !== undefined) uUnderlayerCoverage.value = THREE.MathUtils.clamp(coverage, 0, 1);
    },
    setCaveXRayMode: (enabled: boolean) => {
      uCaveXRayMode.value = enabled ? 1 : 0;
    },
    updateWorldMapUniforms: (ctx?: WorldMapRenderContext) => {
      uWorldMapMode.value = ctx?.mode === 'worldMap' ? 1 : 0;
      uGrayOtherLand.value =
        ctx?.mode === 'land' && ctx.worldMap && (ctx.activeRegionCode ?? 0) > 0 ? 1 : 0;
    },
    updateTallGrassColor: (hex?: string) => {
      uTallGrassPatchCol.value.set(hex || '#76BD44');
    },
    updateWaterShorelineUniforms: (cfg?: WaterMakerConfig) => {
      uShoreConfig.value.set(
        cfg?.shoreWetness ?? 0.94,
        cfg?.shoreGravelMix ?? 0.72,
        cfg?.rockMossLichen ?? 0.95,
        cfg?.boulderWaterline ?? 1.0
      );
      uShoreMarginDepth.value = THREE.MathUtils.clamp(cfg?.shoreMarginDepth ?? 1.0, 0, 2.2);
      uShoreWaterY.value = IslandTerrain.waterLevel + Math.max(-2.0, cfg?.waterLevelOffset ?? 0);
    },
  };
}

export interface WaterDepthObstacle {
  x: number;
  z: number;
  rx: number;
  rz: number;
  ry: number;
  topY: number;
  waterY: number;
  flowDx: number;
  flowDz: number;
  wakeStrength?: number;
}

const TERRAIN_WATER_OBSTACLES = new WeakMap<object, WaterDepthObstacle[]>();

export function registerWaterDepthObstacles(
  terrain: TerrainData | null | undefined,
  obstacles: WaterDepthObstacle[]
): void {
  if (!terrain) return;
  const key: object = terrain.heights ?? terrain;
  TERRAIN_WATER_OBSTACLES.set(key, obstacles);
}

export function getWaterDepthObstacles(
  terrain: TerrainData | null | undefined
): WaterDepthObstacle[] {
  if (!terrain) return [];
  const key: object = terrain.heights ?? terrain;
  return TERRAIN_WATER_OBSTACLES.get(key) ?? [];
}

export function packFloatRgbaToHalfFloat(src: Float32Array, dst: Uint16Array): void {
  const len = src.length;
  for (let i = 0; i < len; i += 4) {
    dst[i] = THREE.DataUtils.toHalfFloat(src[i]);
    dst[i + 1] = THREE.DataUtils.toHalfFloat(src[i + 1]);
    dst[i + 2] = THREE.DataUtils.toHalfFloat(src[i + 2]);
    dst[i + 3] = 15360; // 1.0 in IEEE 754 binary16
  }
}

export function populateWaterDepthTexture(
  terrain: TerrainData,
  data: Float32Array,
  size: number,
  brushArea?: TerrainBrushArea,
  halfData?: Uint16Array
): void {
  const worldRadius = getTerrainRadius(terrain);
  const worldDiameter = worldRadius * 2;
  const maxIdx = size - 1;
  const texelWorld = worldDiameter / Math.max(1, maxIdx);
  let rStart = 0;
  let rEnd = maxIdx;
  let cStart = 0;
  let cEnd = maxIdx;

  if (brushArea) {
    const pad = ('radius' in brushArea ? brushArea.radius : 0) + 12.0;
    const minX = 'minX' in brushArea ? brushArea.minX : brushArea.x;
    const maxX = 'maxX' in brushArea ? brushArea.maxX : brushArea.x;
    const minZ = 'minZ' in brushArea ? brushArea.minZ : brushArea.z;
    const maxZ = 'maxZ' in brushArea ? brushArea.maxZ : brushArea.z;
    cStart = Math.max(0, Math.floor(((minX - pad + worldRadius) / worldDiameter) * maxIdx));
    cEnd = Math.min(maxIdx, Math.ceil(((maxX + pad + worldRadius) / worldDiameter) * maxIdx));
    rStart = Math.max(0, Math.floor(((minZ - pad + worldRadius) / worldDiameter) * maxIdx));
    rEnd = Math.min(maxIdx, Math.ceil(((maxZ + pad + worldRadius) / worldDiameter) * maxIdx));
  }

  const slopeStep = Math.max(0.35, texelWorld);
  for (let row = rStart; row <= rEnd; row++) {
    const wz = -worldRadius + (row / maxIdx) * worldDiameter;
    const rowOff = row * size;
    for (let col = cStart; col <= cEnd; col++) {
      const wx = -worldRadius + (col / maxIdx) * worldDiameter;
      const idx = (rowOff + col) * 4;
      const h = sampleTerrainHeight(terrain, wx, wz);
      const hx = sampleTerrainHeight(terrain, wx + slopeStep, wz) - h;
      const hz = sampleTerrainHeight(terrain, wx, wz + slopeStep) - h;
      const grad = Math.hypot(hx, hz) / slopeStep;
      const slopeNorm = Math.max(0, Math.min(1, (grad - 0.25) / 1.15));

      data[idx] = h;
      data[idx + 1] = 0;
      data[idx + 2] = slopeNorm;
      data[idx + 3] = 1.0;
    }
  }

  // Stamp submerged/emergent river boulders & driftwood logs into waterDepthTex:
  // R raises effective ground near obstacle collar -> crisp tight zero-refraction contact rim;
  // G stamps upstream bow-wave collar + downstream lacy V-wake foam ribbon!
  const obstacles = getWaterDepthObstacles(terrain);
  for (let oi = 0; oi < obstacles.length; oi++) {
    const ob = obstacles[oi];
    const rMax = Math.max(ob.rx, ob.rz);
    const wakeReach = rMax * 2.4 + 0.65;
    const obCStart = Math.max(cStart, Math.floor(((ob.x - wakeReach + worldRadius) / worldDiameter) * maxIdx));
    const obCEnd = Math.min(cEnd, Math.ceil(((ob.x + wakeReach + worldRadius) / worldDiameter) * maxIdx));
    const obRStart = Math.max(rStart, Math.floor(((ob.z - wakeReach + worldRadius) / worldDiameter) * maxIdx));
    const obREnd = Math.min(rEnd, Math.ceil(((ob.z + wakeReach + worldRadius) / worldDiameter) * maxIdx));
    if (obCStart > obCEnd || obRStart > obREnd) continue;

    const cosY = Math.cos(ob.ry);
    const sinY = Math.sin(ob.ry);
    const invRx = 1 / Math.max(0.18, ob.rx);
    const invRz = 1 / Math.max(0.18, ob.rz);
    const hasFlow = Math.hypot(ob.flowDx, ob.flowDz) > 0.05;
    const fLen = Math.max(0.001, Math.hypot(ob.flowDx, ob.flowDz));
    const fDx = ob.flowDx / fLen;
    const fDz = ob.flowDz / fLen;
    const pDx = -fDz;
    const pDz = fDx;
    const wStr = ob.wakeStrength ?? 0.92;
    const collarHeight = Math.min(ob.topY, ob.waterY + 0.14);

    for (let row = obRStart; row <= obREnd; row++) {
      const wz = -worldRadius + (row / maxIdx) * worldDiameter;
      const dz = wz - ob.z;
      const rowOff = row * size;
      for (let col = obCStart; col <= obCEnd; col++) {
        const wx = -worldRadius + (col / maxIdx) * worldDiameter;
        const dx = wx - ob.x;

        // Rotated ellipse normalized radius
        const lx = dx * cosY - dz * sinY;
        const lz = dx * sinY + dz * cosY;
        const eDist = Math.hypot(lx * invRx, lz * invRz);

        const idx = (rowOff + col) * 4;
        if (eDist < 1.32) {
          const domeBlend = eDist <= 0.85 ? 1.0 : Math.max(0, 1.0 - (eDist - 0.85) / 0.47);
          const smoothDome = domeBlend * domeBlend * (3 - 2 * domeBlend);
          const stampedY = collarHeight - (1.0 - smoothDome) * 0.28;
          if (stampedY > data[idx]) {
            data[idx] = stampedY;
          }
          // Tight aerated collar ring around emergent/shallow stone perimeter (peaks right around eDist = 0.82..1.18)
          const ringDelta = (eDist - 0.96) / 0.28;
          const collarFoam = Math.exp(-ringDelta * ringDelta) * wStr;
          if (collarFoam > data[idx + 1]) {
            data[idx + 1] = Math.min(1.0, collarFoam);
          }
        }

        if (hasFlow) {
          const along = dx * fDx + dz * fDz;
          const cross = Math.abs(dx * pDx + dz * pDz);
          // Downstream bubbly wake behind rock + subtle upstream bow cushion
          if (along > -rMax * 0.3 && along < wakeReach) {
            const wakeAlongT = Math.max(0, along) / wakeReach;
            const wakeHalfW = rMax * (0.72 + wakeAlongT * 0.48);
            const crossNorm = cross / Math.max(0.15, wakeHalfW);
            if (crossNorm < 1.0) {
              const bowBoost = along < rMax * 0.35 ? 0.92 : 0.72;
              const edgeCarve = Math.exp(-Math.pow((crossNorm - 0.58) / 0.38, 2)) * 0.55 + (1 - crossNorm) * 0.45;
              const fadeDown = Math.pow(Math.max(0, 1 - wakeAlongT), 1.35);
              const wakeVal = fadeDown * edgeCarve * bowBoost * wStr;
              if (wakeVal > data[idx + 1]) {
                data[idx + 1] = Math.min(1.0, wakeVal);
              }
            }
          }
        }
      }
    }
  }

  if (halfData) {
    for (let row = rStart; row <= rEnd; row++) {
      const rowOff = row * size;
      for (let col = cStart; col <= cEnd; col++) {
        const idx = (rowOff + col) * 4;
        halfData[idx] = THREE.DataUtils.toHalfFloat(data[idx]);
        halfData[idx + 1] = THREE.DataUtils.toHalfFloat(data[idx + 1]);
        halfData[idx + 2] = THREE.DataUtils.toHalfFloat(data[idx + 2]);
        halfData[idx + 3] = 15360;
      }
    }
  }
}

