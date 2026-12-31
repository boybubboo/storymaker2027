import * as THREE from 'three';
import type {
  FloraScatterSettings,
  GameLevel,
  TerrainBrush,
} from '../../types/maker';
import { levelBoardToWorld } from '../../utils/terrain/core';

export type SceneryPreviewMode = 'liveSculpt' | 'dot' | 'spline' | 'areaPaint';

export type SceneryDomainLike =
  | 'terrain'
  | 'caves'
  | 'water'
  | 'grass'
  | 'roads'
  | 'flora'
  | 'buildings'
  | 'assets'
  | 'vista'
  | 'worldMap'
  | string
  | null
  | undefined;

const LIVE_SCULPT_BRUSHES = new Set<TerrainBrush>([
  'terrain',
  'raiseGround',
  'lowerGround',
  'smoothGround',
  'flattenGround',
  'plateauCliff',
  'proceduralRidge',
  'proceduralMesa',
  'proceduralCrag',
  'sculptCracks',
  'hydraulicErosion',
]);

const SPLINE_BRUSHES = new Set<TerrainBrush>([
  'carveRiver',
  'paintRoad',
  'carveCave',
  'carveGeoloGorge',
  'carveGeoloEdge',
  'carveGeoloStones',
]);

const ERASE_BRUSHES = new Set<TerrainBrush>([
  'eraseWater',
  'eraseRoad',
  'eraseTrees',
  'eraseRocks',
  'eraseFlora',
  'eraseCave',
  'eraseTexture',
  'eraseVines',
  'eraseMossLichen',
  'paintGrassErase',
  'weatherClear',
]);

const TERRAIN_PAINT_BRUSHES = new Set<TerrainBrush>([
  'paintDirt',
  'paintSand',
  'paintRock',
  'paintSnow',
  'paintLeaves',
  'paintClumpyDirt',
  'paintCobble',
  'paintMoss',
]);

const WEATHER_BRUSHES = new Set<TerrainBrush>([
  'weatherMoss',
  'weatherCracks',
  'weatherErode',
  'weatherScorch',
  'weatherMud',
  'weatherFrost',
]);

export function isEraseTerrainBrush(brush?: TerrainBrush | null): boolean {
  return Boolean(brush && ERASE_BRUSHES.has(brush));
}

/**
 * Resolves the contextual erase / invert counterpart of the active Scenery brush
 * when the user holds Alt or enables the contextual Erase toggle.
 */
export function resolveContextualEraseBrush(
  domain: SceneryDomainLike,
  brush: TerrainBrush
): TerrainBrush {
  // Invert lowerGround back to raiseGround so Alt always feels symmetric while sculpting
  if (brush === 'lowerGround') return 'raiseGround';
  if (
    brush === 'raiseGround' ||
    brush === 'proceduralRidge' ||
    brush === 'proceduralMesa' ||
    brush === 'proceduralCrag' ||
    brush === 'plateauCliff' ||
    brush === 'terrain'
  ) {
    return 'lowerGround';
  }
  if (brush === 'smoothGround' || brush === 'flattenGround' || brush === 'sculptCracks' || brush === 'hydraulicErosion') {
    return 'lowerGround';
  }
  if (brush === 'carveCave' || brush.startsWith('cave')) {
    return 'eraseCave';
  }
  if (WEATHER_BRUSHES.has(brush)) {
    return 'weatherClear';
  }
  if (TERRAIN_PAINT_BRUSHES.has(brush)) {
    return 'eraseTexture';
  }
  if (brush === 'carveRiver' || brush === 'paintWaterLake' || brush === 'selectWater' || domain === 'water') {
    return 'eraseWater';
  }
  if (brush === 'paintRoad' || domain === 'roads') {
    return 'eraseRoad';
  }
  if (brush === 'paintGrass' || brush === 'paintTallGrass' || brush === 'selectGrass' || domain === 'grass') {
    return 'paintGrassErase';
  }
  if (brush === 'paintVines' || brush === 'paintRoots') {
    return 'eraseVines';
  }
  if (brush === 'paintMossLichen') {
    return 'eraseMossLichen';
  }
  if (brush === 'scatterRock') {
    return 'eraseRocks';
  }
  if (
    brush === 'scatterTree' ||
    brush === 'scatterFlower' ||
    brush === 'scatterPlant' ||
    brush === 'scatterMushroom' ||
    brush === 'scatterCustom' ||
    domain === 'flora'
  ) {
    return 'eraseFlora';
  }
  if (ERASE_BRUSHES.has(brush)) {
    return brush;
  }
  return 'eraseFlora';
}

/** Exact 1-inch minimum brush radius in meters (1 in = 0.0254 m) for single-plant pinpoint placement */
export const PINPOINT_BRUSH_RADIUS_M = 0.0254;
/** Threshold (<= 6 inches) below which flora/grass/rock brushes drop 1 exact plant dead-center */
export const PINPOINT_MODE_MAX_RADIUS_M = 0.15;

const PINPOINT_CAPABLE_BRUSHES = new Set<TerrainBrush>([
  'paintGrass',
  'scatterTree',
  'scatterFlower',
  'scatterPlant',
  'scatterMushroom',
  'scatterRock',
  'scatterCustom',
]);

export function isPinpointFloraBrushRadius(
  brush: TerrainBrush,
  brushRadius?: number
): boolean {
  return (
    typeof brushRadius === 'number' &&
    brushRadius > 0 &&
    brushRadius <= PINPOINT_MODE_MAX_RADIUS_M &&
    PINPOINT_CAPABLE_BRUSHES.has(brush)
  );
}

/** Formats a brush radius from 1" up to 24m cleanly for compact inspector readouts */
export function formatBrushRadiusLabel(radiusMeters: number, showSingleTag = false): string {
  const r = Math.max(PINPOINT_BRUSH_RADIUS_M, radiusMeters || PINPOINT_BRUSH_RADIUS_M);
  if (r <= 0.038) return showSingleTag ? '1" · 1×1' : '1"';
  if (r < 0.305) {
    const inches = Math.max(1, Math.round(r / 0.0254));
    return showSingleTag && r <= PINPOINT_MODE_MAX_RADIUS_M ? `${inches}" · 1×1` : `${inches}"`;
  }
  if (r < 0.98) return `${Math.round(r * 100)}cm`;
  if (r < 3.0) return `${r.toFixed(1)}m`;
  return `${Math.round(r)}m`;
}

/** Maps brush radius (0.0254m..maxMeters) onto a smooth 0..100 slider with generous inch/cm resolution */
export function brushRadiusToSliderPos(radiusMeters: number, maxMeters = 24): number {
  const minR = PINPOINT_BRUSH_RADIUS_M;
  const clamped = Math.max(minR, Math.min(maxMeters, radiusMeters || minR));
  const norm = (clamped - minR) / Math.max(0.01, maxMeters - minR);
  return Math.round(Math.pow(norm, 1 / 2.25) * 100);
}

/** Inverse of brushRadiusToSliderPos with tidy snapping in inches, cm, and meters */
export function sliderPosToBrushRadius(sliderPos: number, maxMeters = 24): number {
  const t = Math.max(0, Math.min(100, sliderPos)) / 100;
  if (t <= 0.005) return PINPOINT_BRUSH_RADIUS_M;
  const minR = PINPOINT_BRUSH_RADIUS_M;
  const raw = minR + Math.pow(t, 2.25) * (maxMeters - minR);
  if (raw <= 0.038) return PINPOINT_BRUSH_RADIUS_M;
  if (raw < 0.305) {
    const inches = Math.max(1, Math.round(raw / 0.0254));
    return Number((inches * 0.0254).toFixed(4));
  }
  if (raw < 1.0) {
    return Number((Math.round(raw * 20) / 20).toFixed(2));
  }
  if (raw < 3.0) {
    return Number((Math.round(raw * 10) / 10).toFixed(1));
  }
  return Math.round(raw * 2) / 2;
}

/**
 * Classifies how a Scenery brush should feel during pointer drag:
 * - `liveSculpt`: immediate tactile terrain height sculpting
 * - `dot`: single instant placement on click (no preview needed)
 * - `spline`: 60fps terrain-hugging directional 3D spline ribbon -> single commit on release
 * - `areaPaint`: 60fps semi-opaque ground paint swath -> single batched commit on release
 */
export function classifySceneryBrushPreviewMode(
  brush: TerrainBrush,
  floraSettings?: FloraScatterSettings | null,
  brushRadius?: number
): SceneryPreviewMode {
  if (LIVE_SCULPT_BRUSHES.has(brush)) {
    return 'liveSculpt';
  }
  if (
    isPinpointFloraBrushRadius(brush, brushRadius) ||
    (brush === 'scatterTree' && floraSettings?.treePlacementMode === 'dot') ||
    (brush === 'scatterRock' && floraSettings?.rockPlacementMode === 'dot') ||
    (brush === 'scatterMushroom' && (floraSettings?.mushrooms?.placementMode ?? 'dot') === 'dot') ||
    ((brush === 'scatterPlant' || brush === 'scatterFlower' || brush === 'scatterCustom') &&
      floraSettings?.plantPlacementMode === 'dot') ||
    brush === 'cavePlaceDrips' ||
    brush === 'cavePlaceBats' ||
    brush === 'cavePlaceTorch'
  ) {
    return 'dot';
  }
  if (SPLINE_BRUSHES.has(brush)) {
    return 'spline';
  }
  return 'areaPaint';
}

export function resolveEffectiveSceneryBrushRadius(
  brush: TerrainBrush,
  brushRadius: number,
  level?: GameLevel | null
): number {
  const base = Math.max(PINPOINT_BRUSH_RADIUS_M, brushRadius > 0 ? brushRadius : 8);
  if (brush === 'paintRoad') {
    return Math.max(1.4, level?.terrain?.dirtAndRoadConfig?.defaultRoadWidth ?? 3.0);
  }
  if (brush === 'carveRiver' || brush === 'paintWaterLake') {
    return Math.max(1.4, level?.terrain?.waterMakerConfig?.defaultWidth ?? Math.max(1.4, base));
  }
  if (brush === 'carveGeoloGorge') {
    const cfg = (window as unknown as { __makerGeoloDrawConfig?: { width?: number } })
      .__makerGeoloDrawConfig;
    return Math.max(1.8, (cfg?.width ?? base * 2) * 0.5);
  }
  if (brush === 'carveGeoloEdge') {
    const cfg = (window as unknown as { __makerGeoloEdgeConfig?: { setback?: number } })
      .__makerGeoloEdgeConfig;
    return Math.max(1.2, cfg?.setback ? cfg.setback * 1.15 : 1.8);
  }
  if (brush === 'carveGeoloStones') {
    const cfg = (window as unknown as { __makerGeoloStoneConfig?: { spread?: number } })
      .__makerGeoloStoneConfig;
    return Math.max(1.2, (cfg?.spread ?? 4) * 0.55);
  }
  return base;
}

export function resolveSceneryBrushAccentHex(
  domain: SceneryDomainLike,
  brush: TerrainBrush,
  isErasing: boolean
): string {
  if (isErasing || isEraseTerrainBrush(brush)) return '#F2545B';
  if (brush === 'carveCave' || brush.startsWith('cave')) return '#22D3EE';
  if (
    domain === 'water' ||
    brush === 'paintWaterLake' ||
    brush === 'carveRiver' ||
    brush === 'carveGeoloGorge' ||
    brush === 'selectWater'
  ) {
    return '#38BDF8';
  }
  if (domain === 'roads' || brush === 'paintRoad') return '#E8B86D';
  if (
    domain === 'grass' ||
    domain === 'flora' ||
    brush.startsWith('scatter') ||
    brush === 'paintGrass' ||
    brush === 'paintTallGrass'
  ) {
    return '#4ADE80';
  }
  if (brush === 'carveGeoloEdge' || brush === 'carveGeoloStones') return '#D9A76A';
  if (domain === 'buildings') return '#F59E0B';
  return '#DEC37E';
}

export function describeSceneryBrushAction(
  domain: SceneryDomainLike,
  brush: TerrainBrush,
  isErasing: boolean
): { verb: string; target: string; releaseHint: string } {
  const eff = isErasing ? resolveContextualEraseBrush(domain, brush) : brush;
  if (domain === 'buildings') {
    return isErasing
      ? { verb: 'Erasing', target: 'Building', releaseHint: 'Click block to remove' }
      : { verb: 'Placing', target: 'Building', releaseHint: 'Click terrain to place' };
  }
  switch (eff) {
    case 'eraseFlora':
      return { verb: 'Erasing', target: 'Flora', releaseHint: 'Release to clear' };
    case 'eraseTrees':
      return { verb: 'Erasing', target: 'Trees', releaseHint: 'Release to clear' };
    case 'eraseRocks':
      return { verb: 'Erasing', target: 'Rocks', releaseHint: 'Release to clear' };
    case 'eraseWater':
      return { verb: 'Erasing', target: 'Water', releaseHint: 'Release to clear' };
    case 'eraseRoad':
      return { verb: 'Erasing', target: 'Road', releaseHint: 'Release to clear' };
    case 'paintGrassErase':
      return { verb: 'Erasing', target: 'Grass', releaseHint: 'Release to clear' };
    case 'eraseCave':
      return { verb: 'Erasing', target: 'Cave', releaseHint: 'Release to remove' };
    case 'eraseTexture':
    case 'weatherClear':
      return { verb: 'Clearing', target: 'Ground Paint', releaseHint: 'Release to clear' };
    case 'eraseVines':
      return { verb: 'Erasing', target: 'Vines', releaseHint: 'Release to clear' };
    case 'eraseMossLichen':
      return { verb: 'Erasing', target: 'Moss & Lichen', releaseHint: 'Release to clear' };
    case 'carveRiver':
      return { verb: 'Drawing', target: 'Stream / River', releaseHint: 'Release to carve' };
    case 'carveGeoloGorge':
      return { verb: 'Drawing', target: 'Gorge / Ravine Spline', releaseHint: 'Release to carve' };
    case 'carveGeoloEdge':
      return { verb: 'Drawing', target: 'Cliff / Bank Edge', releaseHint: 'Release to place wall' };
    case 'carveGeoloStones':
      return { verb: 'Drawing', target: 'Stone Path / Talus', releaseHint: 'Release to place rocks' };
    case 'paintWaterLake':
      return { verb: 'Painting', target: 'Lake / Pond', releaseHint: 'Release to fill' };
    case 'paintRoad':
      return { verb: 'Drawing', target: 'Road / Path', releaseHint: 'Release to lay path' };
    case 'carveCave':
      return { verb: 'Drawing', target: 'Cave Tunnel', releaseHint: 'Release to carve' };
    case 'paintGrass':
    case 'paintTallGrass':
      return { verb: 'Painting', target: 'Grass', releaseHint: 'Release to grow' };
    case 'scatterTree':
      return { verb: 'Painting', target: 'Trees', releaseHint: 'Release to grow' };
    case 'scatterRock':
      return { verb: 'Painting', target: 'Rocks', releaseHint: 'Release to place' };
    case 'scatterFlower':
      return { verb: 'Painting', target: 'Wildflowers', releaseHint: 'Release to bloom' };
    case 'scatterMushroom':
      return { verb: 'Painting', target: 'Mushrooms', releaseHint: 'Release to grow' };
    case 'scatterPlant':
    case 'scatterCustom':
      return { verb: 'Painting', target: 'Flora', releaseHint: 'Release to grow' };
    case 'lowerGround':
      return { verb: isErasing ? 'Lowering' : 'Lowering', target: 'Terrain', releaseHint: 'Drag to sculpt' };
    case 'raiseGround':
      return { verb: 'Raising', target: 'Terrain', releaseHint: 'Drag to sculpt' };
    default:
      return isErasing
        ? { verb: 'Erasing', target: 'Scenery', releaseHint: 'Release to clear' }
        : { verb: 'Painting', target: 'Scenery', releaseHint: 'Release to apply' };
  }
}

export interface StrokeSamplePoint {
  x: number;
  z: number;
}

/**
 * Resamples raw pointer-dragged points along a smooth Catmull-Rom spline so river/road/cave
 * strokes and area paint swaths follow organic curves cleanly with evenly spaced stamps.
 */
export function resampleSmoothStrokePoints(
  rawPoints: StrokeSamplePoint[],
  targetSpacing: number,
  maxPoints = 90
): StrokeSamplePoint[] {
  if (rawPoints.length <= 1) return rawPoints.slice();

  // Deduplicate near-identical consecutive points
  const clean: StrokeSamplePoint[] = [rawPoints[0]];
  for (let i = 1; i < rawPoints.length; i++) {
    const prev = clean[clean.length - 1];
    if (Math.hypot(rawPoints[i].x - prev.x, rawPoints[i].z - prev.z) >= 0.18) {
      clean.push(rawPoints[i]);
    }
  }
  if (clean.length === 1) return clean;

  if (clean.length === 2) {
    const a = clean[0];
    const b = clean[1];
    const dist = Math.hypot(b.x - a.x, b.z - a.z);
    const steps = Math.max(1, Math.min(maxPoints - 1, Math.ceil(dist / Math.max(0.35, targetSpacing))));
    const out: StrokeSamplePoint[] = [];
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      out.push({ x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t });
    }
    return out;
  }

  const vecs = clean.map((p) => new THREE.Vector3(p.x, 0, p.z));
  const curve = new THREE.CatmullRomCurve3(vecs, false, 'centripetal', 0.45);
  const totalLen = Math.max(0.2, curve.getLength());
  const steps = Math.max(2, Math.min(maxPoints - 1, Math.ceil(totalLen / Math.max(0.35, targetSpacing))));
  const out: StrokeSamplePoint[] = [];
  for (let i = 0; i <= steps; i++) {
    const pt = curve.getPointAt(i / steps);
    out.push({ x: pt.x, z: pt.z });
  }
  return out;
}

/**
 * Lightweight, 60fps terrain-hugging 3D preview overlay for responsive Scenery brushing:
 * - `spline` mode: translucent directional ribbon matching exact river/road/cave width + crisp glowing rails & flow chevrons
 * - `areaPaint` mode: velvety semi-opaque terrain-conforming swath with rounded caps & outer rim showing exact coverage
 */
export class SceneryStrokePreviewOverlay {
  public readonly group: THREE.Group;
  private readonly fillGeo: THREE.BufferGeometry;
  private readonly fillMat: THREE.MeshBasicMaterial;
  private readonly fillMesh: THREE.Mesh;
  private readonly lineGeo: THREE.BufferGeometry;
  private readonly lineMat: THREE.LineBasicMaterial;
  private readonly lineSegments: THREE.LineSegments;

  constructor() {
    this.group = new THREE.Group();
    this.group.name = 'SceneryStrokePreviewOverlay';
    this.group.visible = false;
    this.group.renderOrder = 48;

    this.fillGeo = new THREE.BufferGeometry();
    this.fillMat = new THREE.MeshBasicMaterial({
      color: '#4ADE80',
      transparent: true,
      opacity: 0.34,
      depthWrite: false,
      side: THREE.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -3,
      polygonOffsetUnits: -3,
    });
    this.fillMesh = new THREE.Mesh(this.fillGeo, this.fillMat);
    this.fillMesh.frustumCulled = false;
    this.fillMesh.renderOrder = 48;

    this.lineGeo = new THREE.BufferGeometry();
    this.lineMat = new THREE.LineBasicMaterial({
      color: '#FFFFFF',
      transparent: true,
      opacity: 0.88,
      depthWrite: false,
    });
    this.lineSegments = new THREE.LineSegments(this.lineGeo, this.lineMat);
    this.lineSegments.frustumCulled = false;
    this.lineSegments.renderOrder = 49;

    this.group.add(this.fillMesh, this.lineSegments);
  }

  public clear(): void {
    this.group.visible = false;
    this.fillGeo.setDrawRange(0, 0);
    this.lineGeo.setDrawRange(0, 0);
  }

  public update(
    mode: 'spline' | 'areaPaint',
    rawPoints: StrokeSamplePoint[],
    radius: number,
    colorHex: string,
    sampleGroundY: (x: number, z: number) => number
  ): void {
    if (rawPoints.length === 0) {
      this.clear();
      return;
    }

    const halfWidth = Math.max(0.55, mode === 'spline' ? radius * 0.56 : radius);
    const hoverLift = mode === 'spline' ? 0.16 : 0.14;
    const spacing = Math.max(0.45, Math.min(1.4, halfWidth * 0.42));
    const smoothPts = resampleSmoothStrokePoints(rawPoints, spacing, 110);

    const fillPositions: number[] = [];
    const fillIndices: number[] = [];
    const linePositions: number[] = [];

    const pushCapDisc = (cx: number, cz: number, startAng: number, endAng: number, segs: number) => {
      const baseIdx = fillPositions.length / 3;
      const cy = sampleGroundY(cx, cz) + hoverLift;
      fillPositions.push(cx, cy, cz);
      let prevX = 0;
      let prevY = 0;
      let prevZ = 0;
      for (let s = 0; s <= segs; s++) {
        const a = startAng + (endAng - startAng) * (s / segs);
        const px = cx + Math.cos(a) * halfWidth;
        const pz = cz + Math.sin(a) * halfWidth;
        const py = sampleGroundY(px, pz) + hoverLift;
        fillPositions.push(px, py, pz);
        if (s > 0) {
          fillIndices.push(baseIdx, baseIdx + s, baseIdx + s + 1);
          linePositions.push(prevX, prevY + 0.03, prevZ, px, py + 0.03, pz);
        }
        prevX = px;
        prevY = py;
        prevZ = pz;
      }
    };

    if (smoothPts.length === 1) {
      // Single stamp: clean translucent filled disc on the terrain surface
      pushCapDisc(smoothPts[0].x, smoothPts[0].z, 0, Math.PI * 2, 24);
    } else {
      // Terrain-conforming smooth ribbon across 5 cross-section samples (hugs ridges & valleys cleanly!)
      const crossSamples = 4; // 5 vertices across width: -1, -0.5, 0, +0.5, +1
      const stride = crossSamples + 1;
      const ribbonBaseIdx = fillPositions.length / 3;

      const normalsX: number[] = [];
      const normalsZ: number[] = [];
      const tangsX: number[] = [];
      const tangsZ: number[] = [];

      for (let i = 0; i < smoothPts.length; i++) {
        const prev = smoothPts[Math.max(0, i - 1)];
        const next = smoothPts[Math.min(smoothPts.length - 1, i + 1)];
        let dx = next.x - prev.x;
        let dz = next.z - prev.z;
        const len = Math.hypot(dx, dz);
        if (len > 1e-4) {
          dx /= len;
          dz /= len;
        } else {
          dx = 1;
          dz = 0;
        }
        tangsX.push(dx);
        tangsZ.push(dz);
        // Perpendicular to tangent in XZ plane
        normalsX.push(-dz);
        normalsZ.push(dx);
      }

      const leftEdge: Array<[number, number, number]> = [];
      const rightEdge: Array<[number, number, number]> = [];
      const centerLine: Array<[number, number, number]> = [];

      for (let i = 0; i < smoothPts.length; i++) {
        const pt = smoothPts[i];
        const nx = normalsX[i];
        const nz = normalsZ[i];
        for (let c = 0; c <= crossSamples; c++) {
          const frac = (c / crossSamples) * 2 - 1; // -1 .. +1
          const px = pt.x + nx * frac * halfWidth;
          const pz = pt.z + nz * frac * halfWidth;
          const py = sampleGroundY(px, pz) + hoverLift;
          fillPositions.push(px, py, pz);
          if (c === 0) leftEdge.push([px, py + 0.03, pz]);
          if (c === crossSamples) rightEdge.push([px, py + 0.03, pz]);
          if (c === 2) centerLine.push([px, py + 0.04, pz]);
        }
      }

      for (let i = 0; i < smoothPts.length - 1; i++) {
        for (let c = 0; c < crossSamples; c++) {
          const a = ribbonBaseIdx + i * stride + c;
          const b = a + 1;
          const d = a + stride;
          const e = d + 1;
          fillIndices.push(a, d, b, b, d, e);
        }
      }

      // Rounded start & end semi-discs aligned with stroke end tangents
      const startAng = Math.atan2(normalsZ[0], normalsX[0]);
      pushCapDisc(smoothPts[0].x, smoothPts[0].z, startAng, startAng + Math.PI, 10);
      const last = smoothPts.length - 1;
      const endAng = Math.atan2(normalsZ[last], normalsX[last]);
      pushCapDisc(smoothPts[last].x, smoothPts[last].z, endAng - Math.PI, endAng, 10);

      // Crisp left & right glowing border rails
      for (let i = 0; i < smoothPts.length - 1; i++) {
        const l0 = leftEdge[i];
        const l1 = leftEdge[i + 1];
        const r0 = rightEdge[i];
        const r1 = rightEdge[i + 1];
        linePositions.push(l0[0], l0[1], l0[2], l1[0], l1[1], l1[2]);
        linePositions.push(r0[0], r0[1], r0[2], r1[0], r1[1], r1[2]);
      }

      // For spline brushes (streams, rivers, roads, caves): draw crisp centerline + directional flow chevrons!
      if (mode === 'spline') {
        let accumDist = 0;
        const chevronStep = Math.max(2.0, halfWidth * 1.45);
        for (let i = 0; i < smoothPts.length - 1; i++) {
          const c0 = centerLine[i];
          const c1 = centerLine[i + 1];
          linePositions.push(c0[0], c0[1], c0[2], c1[0], c1[1], c1[2]);

          const segDist = Math.hypot(
            smoothPts[i + 1].x - smoothPts[i].x,
            smoothPts[i + 1].z - smoothPts[i].z
          );
          accumDist += segDist;
          if (accumDist >= chevronStep) {
            accumDist = 0;
            const tip = c1;
            const tx = tangsX[i + 1];
            const tz = tangsZ[i + 1];
            const nx = normalsX[i + 1];
            const nz = normalsZ[i + 1];
            const chevBack = Math.min(halfWidth * 0.55, 1.15);
            const chevSpread = Math.min(halfWidth * 0.52, 1.1);
            const lx = tip[0] - tx * chevBack + nx * chevSpread;
            const lz = tip[2] - tz * chevBack + nz * chevSpread;
            const ly = sampleGroundY(lx, lz) + hoverLift + 0.05;
            const rx = tip[0] - tx * chevBack - nx * chevSpread;
            const rz = tip[2] - tz * chevBack - nz * chevSpread;
            const ry = sampleGroundY(rx, rz) + hoverLift + 0.05;
            linePositions.push(lx, ly, lz, tip[0], tip[1] + 0.01, tip[2]);
            linePositions.push(rx, ry, rz, tip[0], tip[1] + 0.01, tip[2]);
          }
        }
      }
    }

    this.fillGeo.setAttribute('position', new THREE.Float32BufferAttribute(fillPositions, 3));
    this.fillGeo.setIndex(fillIndices);
    this.fillGeo.setDrawRange(0, fillIndices.length);
    this.fillGeo.computeVertexNormals();

    this.lineGeo.setAttribute('position', new THREE.Float32BufferAttribute(linePositions, 3));
    this.lineGeo.setDrawRange(0, linePositions.length / 3);

    this.fillMat.color.set(colorHex);
    this.fillMat.opacity = mode === 'spline' ? 0.38 : 0.32;
    this.lineMat.color.set(colorHex).lerp(new THREE.Color('#FFFFFF'), 0.45);
    this.lineMat.opacity = mode === 'spline' ? 0.92 : 0.78;
    this.group.visible = true;
  }

  public dispose(): void {
    this.fillGeo.dispose();
    this.fillMat.dispose();
    this.lineGeo.dispose();
    this.lineMat.dispose();
  }
}

export interface EraseHaloTarget {
  x: number;
  z: number;
  radius: number;
  height: number;
  /** True for the primary/closest magnetic lock target (e.g. nearest building block) */
  isPrimary?: boolean;
}

export interface EraseTargetQueryResult {
  targets: EraseHaloTarget[];
  totalCount: number;
}

const MAX_ERASE_HALOS = 96;

/**
 * Computes the exact placed objects (trees, rocks, wildflowers, mushrooms, custom flora,
 * canopy trees, cave entrances, vines, or nearest building block) that will be deleted
 * by the active erase brush at the hovered point or along an active erase swath.
 * Mirrors the exact hit-radius math in `applyTerrainBrush` and `useMakerStore`.
 */
export function findEraseTargets(params: {
  domain: SceneryDomainLike;
  effectiveBrush: TerrainBrush;
  isBuildingErase?: boolean;
  points: readonly StrokeSamplePoint[];
  radius: number;
  level: GameLevel | null | undefined;
  customAssets?: ReadonlyArray<{ id: string; category?: string }>;
  maxTargets?: number;
}): EraseTargetQueryResult {
  const {
    domain,
    effectiveBrush,
    isBuildingErase = false,
    points,
    radius,
    level,
    customAssets,
    maxTargets = MAX_ERASE_HALOS,
  } = params;

  if (!level || points.length === 0) {
    return { targets: [], totalCount: 0 };
  }

  const cursor = points[points.length - 1];

  // 1. Buildings domain: single nearest building block within 3.6m (mirrors eraseBuildingBlockAt)
  if (isBuildingErase || domain === 'buildings') {
    const reach = Math.max(2.6, radius || 3.6);
    let best: { x: number; z: number; scale: number; dist: number } | null = null;
    for (const ent of level.entities) {
      if (!ent.buildingBlock) continue;
      const [ex, ez] = levelBoardToWorld(level, ent.position);
      const d = Math.hypot(ex - cursor.x, ez - cursor.z);
      if (d <= reach && (!best || d < best.dist)) {
        best = { x: ex, z: ez, scale: ent.scale ?? 1, dist: d };
      }
    }
    if (!best) return { targets: [], totalCount: 0 };
    return {
      totalCount: 1,
      targets: [
        {
          x: best.x,
          z: best.z,
          radius: Math.max(1.15, Math.min(4.2, best.scale * 1.45)),
          height: Math.max(1.8, Math.min(6.0, best.scale * 2.4)),
          isPrimary: true,
        },
      ],
    };
  }

  const terrain = level.terrain;
  if (!terrain) return { targets: [], totalCount: 0 };

  const withinAnyPoint = (tx: number, tz: number, reach: number): number => {
    let minD = Infinity;
    for (let i = 0; i < points.length; i++) {
      const d = Math.hypot(tx - points[i].x, tz - points[i].z);
      if (d <= reach && d < minD) minD = d;
    }
    return minD;
  };

  // 2. Caves: match cave entrance or any tunnel node (mirrors applyTerrainBrush 'eraseCave')
  if (effectiveBrush === 'eraseCave') {
    const caves = terrain.caves ?? [];
    if (caves.length === 0) return { targets: [], totalCount: 0 };
    const effR = Math.max(radius, 2.2);
    const matches: Array<{ target: EraseHaloTarget; dist: number }> = [];
    for (const cave of caves) {
      const entranceReach = Math.max(2.6, (cave.entranceWidth ?? 1.2) * (cave.scale ?? 1) * 2.8);
      let d = withinAnyPoint(cave.x, cave.z, effR + entranceReach);
      if (d === Infinity && cave.tunnelNodes && cave.tunnelNodes.length > 0) {
        for (const n of cave.tunnelNodes) {
          const nd = withinAnyPoint(n.x, n.z, effR + (n.radius ?? 3.0));
          if (nd < d) d = nd;
        }
      }
      if (d < Infinity) {
        const sc = cave.scale ?? 1;
        matches.push({
          dist: Math.hypot(cave.x - cursor.x, cave.z - cursor.z),
          target: {
            x: cave.x,
            z: cave.z,
            radius: Math.max(2.1, Math.min(7.5, (cave.entranceWidth ?? 1.2) * sc * 1.95)),
            height: Math.max(2.6, Math.min(7.5, (cave.entranceHeight ?? 1.2) * sc * 2.15)),
            isPrimary: true,
          },
        });
      }
    }
    matches.sort((a, b) => a.dist - b.dist);
    return {
      totalCount: matches.length,
      targets: matches.slice(0, maxTargets).map((m) => m.target),
    };
  }

  // 3. Vines: match surface vine polylines (mirrors eraseVines)
  if (effectiveBrush === 'eraseVines') {
    const vines = terrain.surfaceVines ?? [];
    if (vines.length === 0) return { targets: [], totalCount: 0 };
    const effR = Math.max(1.0, radius);
    const matches: Array<{ target: EraseHaloTarget; dist: number }> = [];
    for (const vine of vines) {
      if (!vine.points || vine.points.length === 0) continue;
      let hit = false;
      for (const [vx, , vz] of vine.points) {
        if (withinAnyPoint(vx, vz, effR) < Infinity) {
          hit = true;
          break;
        }
      }
      if (hit) {
        const mid = vine.points[Math.floor(vine.points.length / 2)];
        matches.push({
          dist: Math.hypot(mid[0] - cursor.x, mid[2] - cursor.z),
          target: {
            x: mid[0],
            z: mid[2],
            radius: 0.72,
            height: 0.9,
          },
        });
      }
    }
    matches.sort((a, b) => a.dist - b.dist);
    return {
      totalCount: matches.length,
      targets: matches.slice(0, maxTargets).map((m) => m.target),
    };
  }

  // 4. Flora, Trees & Rocks: match terrain.scatter + canopy tree / custom flora / scenery entities
  if (effectiveBrush === 'eraseFlora' || effectiveBrush === 'eraseTrees' || effectiveBrush === 'eraseRocks') {
    const isFullFlora = effectiveBrush === 'eraseFlora';
    const isRocksOnly = effectiveBrush === 'eraseRocks';
    const effR = Math.max(radius, isFullFlora ? 1.4 : isRocksOnly ? 2.0 : 3.0);
    const assetIds = new Set<string>();
    if (customAssets && !isRocksOnly) {
      for (const a of customAssets) {
        if (
          isFullFlora
            ? a.category === 'tree' || a.category === 'plant' || a.category === 'scenery'
            : a.category === 'tree'
        ) {
          assetIds.add(a.id);
        }
      }
    }

    const matches: Array<{ target: EraseHaloTarget; dist: number }> = [];

    // Scattered flora/rock items
    for (const s of terrain.scatter) {
      const isTreeKind =
        s.kind === 'tree' ||
        s.kind === 'pine' ||
        s.kind === 'oak' ||
        s.kind === 'birch' ||
        s.kind === 'otherTree' ||
        s.kind === 'deadTree';
      if (isRocksOnly) {
        if (s.kind !== 'rock') continue;
      } else if (!isFullFlora) {
        const isTreeScatter =
          isTreeKind || Boolean(s.customAssetId && assetIds.has(s.customAssetId));
        if (!isTreeScatter) continue;
      }
      const d = withinAnyPoint(s.x, s.z, effR);
      if (d === Infinity) continue;

      const sc = Math.max(0.4, s.size || 1);
      let haloR = 0.65;
      let haloH = 1.0;
      if (isTreeKind) {
        haloR = Math.max(0.75, Math.min(2.6, 0.95 * sc));
        haloH = Math.max(1.8, Math.min(6.4, 2.75 * sc));
      } else if (s.kind === 'rock') {
        haloR = Math.max(0.5, Math.min(2.3, 0.78 * sc));
        haloH = Math.max(0.55, Math.min(2.4, 0.92 * sc));
      } else if (s.kind === 'bush' || s.kind === 'berryBush') {
        haloR = Math.max(0.62, Math.min(1.9, 0.85 * sc));
        haloH = Math.max(0.75, Math.min(2.2, 1.15 * sc));
      } else if (s.kind === 'cattail' || s.kind === 'reed') {
        haloR = Math.max(0.38, Math.min(1.05, 0.46 * sc));
        haloH = Math.max(0.9, Math.min(2.2, 1.35 * sc));
      } else if (s.kind === 'mushroom' || s.kind === 'lilypad') {
        haloR = Math.max(0.36, Math.min(1.1, 0.45 * sc));
        haloH = Math.max(0.42, Math.min(1.25, 0.58 * sc));
      } else if (
        s.kind === 'flower' ||
        s.kind === 'plant' ||
        s.kind === 'fern' ||
        s.kind === 'broadleaf' ||
        s.kind === 'tallGrass'
      ) {
        haloR = Math.max(0.38, Math.min(1.15, 0.48 * sc));
        haloH = Math.max(0.45, Math.min(1.4, 0.68 * sc));
      } else {
        haloR = Math.max(0.6, Math.min(2.3, 0.85 * sc));
        haloH = Math.max(0.9, Math.min(4.2, 1.75 * sc));
      }

      matches.push({
        dist: Math.hypot(s.x - cursor.x, s.z - cursor.z),
        target: { x: s.x, z: s.z, radius: haloR, height: haloH },
      });
    }

    // Placed canopy trees & scenery entities
    const entityBaseR = Math.max(radius, isFullFlora ? 1.5 : 3.0);
    for (const ent of level.entities) {
      if (ent.buildingBlock) continue;
      const isTargetEnt =
        Boolean(ent.canopyTree) ||
        Boolean(ent.customAssetId && assetIds.has(ent.customAssetId)) ||
        (isFullFlora && ent.kind === 'scenery');
      if (!isTargetEnt) continue;
      const [ex, ez] = levelBoardToWorld(level, ent.position);
      const reach = ent.canopyTree
        ? Math.max(entityBaseR, (ent.scale ?? 1) * 4.5)
        : entityBaseR;
      const d = withinAnyPoint(ex, ez, reach);
      if (d === Infinity) continue;

      const sc = Math.max(0.5, ent.scale ?? 1);
      matches.push({
        dist: Math.hypot(ex - cursor.x, ez - cursor.z),
        target: {
          x: ex,
          z: ez,
          radius: ent.canopyTree
            ? Math.max(1.2, Math.min(3.6, 1.65 * sc))
            : Math.max(0.85, Math.min(2.8, 1.1 * sc)),
          height: ent.canopyTree
            ? Math.max(2.6, Math.min(7.5, 4.2 * sc))
            : Math.max(1.4, Math.min(5.0, 2.2 * sc)),
          isPrimary: Boolean(ent.canopyTree),
        },
      });
    }

    matches.sort((a, b) => a.dist - b.dist);
    return {
      totalCount: matches.length,
      targets: matches.slice(0, maxTargets).map((m) => m.target),
    };
  }

  return { targets: [], totalCount: 0 };
}

// Reusable scratch transforms (zero GC on pointermove)
const _haloPos = new THREE.Vector3();
const _haloQuat = new THREE.Quaternion();
const _haloScale = new THREE.Vector3();
const _haloMat4 = new THREE.Matrix4();
const _haloColPrimary = new THREE.Color('#FF9CA1');
const _haloColDefault = new THREE.Color('#FF525C');
const _haloColAuraPrimary = new THREE.Color('#FF757C');
const _haloColAuraDefault = new THREE.Color('#F2545B');

/**
 * Lightweight 3-draw-call InstancedMesh magnetic highlight halo overlay for Alt-Erase precision.
 * Draws a crisp coral-red ground ring, soft inner ground aura, and tapered translucent vertical
 * silhouette veil around every object inside the erase zone before clicking or releasing.
 */
export class EraseTargetHaloOverlay {
  public readonly group: THREE.Group;
  private readonly ringGeo: THREE.RingGeometry;
  private readonly ringMat: THREE.MeshBasicMaterial;
  private readonly ringMesh: THREE.InstancedMesh;

  private readonly auraGeo: THREE.CircleGeometry;
  private readonly auraMat: THREE.MeshBasicMaterial;
  private readonly auraMesh: THREE.InstancedMesh;

  private readonly veilGeo: THREE.CylinderGeometry;
  private readonly veilMat: THREE.MeshBasicMaterial;
  private readonly veilMesh: THREE.InstancedMesh;

  private lastCount = 0;

  constructor(maxInstances = MAX_ERASE_HALOS) {
    this.group = new THREE.Group();
    this.group.name = 'EraseTargetHaloOverlay';
    this.group.visible = false;
    this.group.renderOrder = 51;

    // 1. Crisp outer magnetic ground ring
    this.ringGeo = new THREE.RingGeometry(0.83, 1.0, 28);
    this.ringGeo.rotateX(-Math.PI / 2);
    this.ringMat = new THREE.MeshBasicMaterial({
      color: '#FFFFFF',
      transparent: true,
      opacity: 0.92,
      side: THREE.DoubleSide,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -4,
      polygonOffsetUnits: -4,
    });
    this.ringMesh = new THREE.InstancedMesh(this.ringGeo, this.ringMat, maxInstances);
    this.ringMesh.count = 0;
    this.ringMesh.frustumCulled = false;
    this.ringMesh.renderOrder = 52;

    // 2. Soft coral-red ground aura disc inside the ring
    this.auraGeo = new THREE.CircleGeometry(0.83, 24);
    this.auraGeo.rotateX(-Math.PI / 2);
    this.auraMat = new THREE.MeshBasicMaterial({
      color: '#FFFFFF',
      transparent: true,
      opacity: 0.22,
      side: THREE.DoubleSide,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -3,
      polygonOffsetUnits: -3,
    });
    this.auraMesh = new THREE.InstancedMesh(this.auraGeo, this.auraMat, maxInstances);
    this.auraMesh.count = 0;
    this.auraMesh.frustumCulled = false;
    this.auraMesh.renderOrder = 51;

    // 3. Soft open-ended tapered vertical silhouette veil anchored at base (y = 0..1)
    this.veilGeo = new THREE.CylinderGeometry(0.72, 0.96, 1.0, 20, 1, true);
    this.veilGeo.translate(0, 0.5, 0);
    this.veilMat = new THREE.MeshBasicMaterial({
      color: '#FFFFFF',
      transparent: true,
      opacity: 0.16,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.veilMesh = new THREE.InstancedMesh(this.veilGeo, this.veilMat, maxInstances);
    this.veilMesh.count = 0;
    this.veilMesh.frustumCulled = false;
    this.veilMesh.renderOrder = 50;

    this.group.add(this.veilMesh, this.auraMesh, this.ringMesh);
  }

  public clear(): void {
    if (!this.group.visible && this.lastCount === 0) return;
    this.group.visible = false;
    this.ringMesh.count = 0;
    this.auraMesh.count = 0;
    this.veilMesh.count = 0;
    this.lastCount = 0;
  }

  public update(
    targets: readonly EraseHaloTarget[],
    sampleGroundY: (x: number, z: number) => number
  ): void {
    const count = Math.min(targets.length, this.ringMesh.instanceMatrix.count);
    if (count === 0) {
      this.clear();
      return;
    }

    _haloQuat.identity();
    for (let i = 0; i < count; i++) {
      const t = targets[i];
      const gy = sampleGroundY(t.x, t.z);

      // Ground ring + inner aura flush over terrain
      _haloPos.set(t.x, gy + 0.19, t.z);
      _haloScale.set(t.radius, 1, t.radius);
      _haloMat4.compose(_haloPos, _haloQuat, _haloScale);
      this.ringMesh.setMatrixAt(i, _haloMat4);
      this.auraMesh.setMatrixAt(i, _haloMat4);

      // Tapered vertical silhouette veil enveloping the trunk / boulder / block
      _haloPos.set(t.x, gy + 0.08, t.z);
      _haloScale.set(t.radius, t.height, t.radius);
      _haloMat4.compose(_haloPos, _haloQuat, _haloScale);
      this.veilMesh.setMatrixAt(i, _haloMat4);

      const isPrim = Boolean(t.isPrimary);
      this.ringMesh.setColorAt(i, isPrim ? _haloColPrimary : _haloColDefault);
      this.auraMesh.setColorAt(i, isPrim ? _haloColAuraPrimary : _haloColAuraDefault);
      this.veilMesh.setColorAt(i, isPrim ? _haloColAuraPrimary : _haloColAuraDefault);
    }

    this.ringMesh.count = count;
    this.auraMesh.count = count;
    this.veilMesh.count = count;
    this.ringMesh.instanceMatrix.needsUpdate = true;
    this.auraMesh.instanceMatrix.needsUpdate = true;
    this.veilMesh.instanceMatrix.needsUpdate = true;
    if (this.ringMesh.instanceColor) this.ringMesh.instanceColor.needsUpdate = true;
    if (this.auraMesh.instanceColor) this.auraMesh.instanceColor.needsUpdate = true;
    if (this.veilMesh.instanceColor) this.veilMesh.instanceColor.needsUpdate = true;

    this.lastCount = count;
    this.group.visible = true;
  }

  public dispose(): void {
    this.ringGeo.dispose();
    this.ringMat.dispose();
    this.auraGeo.dispose();
    this.auraMat.dispose();
    this.veilGeo.dispose();
    this.veilMat.dispose();
  }
}

