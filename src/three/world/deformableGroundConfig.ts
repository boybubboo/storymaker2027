/**
 * Lightweight pure-TypeScript config and defaults for GroundsJS deformable ground.
 * Kept separate from `deformableGroundSystem.ts` so UI tabs and store/stage shells
 * never statically pull `groundsjs/nodes` + WebGPU TSL nodes into the initial bundle.
 */

export type DeformableGroundSurfaceKind = 'snow' | 'mud' | 'sand' | 'wetSand';
export type DeformableGroundQuality = 'low' | 'medium' | 'high';

export const GROUNDS_JS_DEFAULT_DEPTH: Record<DeformableGroundSurfaceKind, number> = {
  snow: 0.46,
  mud: 0.155,
  sand: 0.124,
  wetSand: 0.074,
};

export interface DeformableGroundConfig {
  enabled: boolean;
  surfaceKind: DeformableGroundSurfaceKind;
  quality: DeformableGroundQuality;
  /** Maximum compression depth in metres (snow default 0.46m, mud 0.155m, sand 0.124m, wetSand 0.074m) */
  depth: number;
  /** Scale of GroundsJS natural surface drifts/undulations (0 = exact terrain only) */
  relief: number;
  /** Width of the sliding high-res reactive tracking window in metres */
  size: number;
  /** Fresh snowfall refill rate in metres per second (0..0.015) */
  snowfall: number;
  /** Wind transport strength for loose snow & dry sand (0..1) */
  wind: number;
  /** World snow blanket coverage (0..1) so trees, props & mountains match GroundsJS snow */
  snowCoverage: number;
}

export function createDefaultDeformableGroundConfig(): DeformableGroundConfig {
  return {
    enabled: false,
    surfaceKind: 'snow',
    quality: 'medium',
    depth: GROUNDS_JS_DEFAULT_DEPTH.snow,
    relief: 0.12,
    size: 16,
    snowfall: 0,
    wind: 0,
    snowCoverage: 0,
  };
}
