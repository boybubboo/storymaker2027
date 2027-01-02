/**
 * Pure TypeScript terrain heightmap helpers for GeoloJS features (gorges, cliff edges,
 * water canyon walls). Kept separate from `geoloBridge.ts` so store/UI modules do not
 * statically import `src/vendor/geolojs/*` or Three.js WebGPU TSL nodes.
 */
import type { GeoloPlacedFeature, TerrainData } from '../../types/maker';
import {
  ensureUpgradedTerrain,
  getTerrainRadius,
  sampleTerrainHeight,
} from '../../utils/terrain';

function clamp(v: number, lo: number, hi: number) {
  return Math.max(lo, Math.min(hi, v));
}

function smoothstep(edge0: number, edge1: number, x: number) {
  const t = clamp((x - edge0) / Math.max(0.0001, edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

/**
 * Carves a winding GeoloJS river gorge directly into the terrain heightmap,
 * painting sand/cobble riverbed layers and steep cliff rock + weathering cracks
 * along the valley walls so the 3D gorge mesh integrates seamlessly.
 */
export function carveGeoloGorgeIntoTerrain(
  rawTerrain: TerrainData,
  feat: GeoloPlacedFeature
): TerrainData {
  const terrain = ensureUpgradedTerrain(rawTerrain);
  const size = terrain.size;
  const stride = size + 1;
  const r = getTerrainRadius(terrain);
  const heights = terrain.heights.slice();
  const layers = terrain.layers.slice();
  const weather = terrain.weathering ? terrain.weathering.slice() : new Array(stride * stride).fill(0);

  const hasCustomPath = Array.isArray(feat.pathPoints) && feat.pathPoints.length >= 2;
  const depth = Math.max(0.6, (feat.depth ?? 2.8) * (hasCustomPath ? 1 : feat.scale));
  const halfWidth = Math.max(1.8, (feat.width ?? 7) * 0.55 * (hasCustomPath ? 1 : feat.scale));
  const bankFeather = Math.max(3.2, halfWidth * 1.4);

  if (hasCustomPath) {
    const pts = feat.pathPoints!;
    const cum: number[] = [0];
    let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
    for (let i = 0; i < pts.length; i++) {
      if (pts[i][0] < minX) minX = pts[i][0];
      if (pts[i][0] > maxX) maxX = pts[i][0];
      if (pts[i][1] < minZ) minZ = pts[i][1];
      if (pts[i][1] > maxZ) maxZ = pts[i][1];
      if (i > 0) {
        cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
      }
    }
    const pad = halfWidth + bankFeather + 2;
    const totalLen = Math.max(0.001, cum[cum.length - 1]);
    const sampledGroundAtPts = pts.map(([px, pz]) => sampleTerrainHeight(terrain, px, pz));

    for (let iz = 0; iz <= size; iz++) {
      const wz = (iz / size) * 2 * r - r;
      if (wz < minZ - pad || wz > maxZ + pad) continue;
      for (let ix = 0; ix <= size; ix++) {
        const wx = (ix / size) * 2 * r - r;
        if (wx < minX - pad || wx > maxX + pad) continue;

        let bestDist = Infinity;
        let bestS = 0;
        let bestLocalGround = 0;
        for (let i = 0; i < pts.length - 1; i++) {
          const ax = pts[i][0], az = pts[i][1];
          const bx = pts[i + 1][0], bz = pts[i + 1][1];
          const abx = bx - ax, abz = bz - az;
          const ab2 = abx * abx + abz * abz;
          const tSeg = ab2 > 1e-6 ? clamp(((wx - ax) * abx + (wz - az) * abz) / ab2, 0, 1) : 0;
          const px = ax + abx * tSeg;
          const pz = az + abz * tSeg;
          const d = Math.hypot(wx - px, wz - pz);
          if (d < bestDist) {
            bestDist = d;
            bestS = cum[i] + Math.sqrt(ab2) * tSeg;
            bestLocalGround =
              sampledGroundAtPts[i] * (1 - tSeg) + sampledGroundAtPts[i + 1] * tSeg;
          }
        }

        if (bestDist >= halfWidth + bankFeather) continue;
        const u = bestS / totalLen;
        const endFade = smoothstep(0, 0.08, u) * (1 - smoothstep(0.92, 1, u));
        const endFadeSafe = Math.max(endFade, 0.25);
        const channelMask = 1 - smoothstep(halfWidth * 0.62, halfWidth + bankFeather * 0.35, bestDist);
        const wallBand =
          smoothstep(halfWidth * 0.52, halfWidth * 0.96, bestDist) *
          (1 - smoothstep(halfWidth * 0.96, halfWidth + bankFeather, bestDist));

        const idx = iz * stride + ix;
        const targetFloor = bestLocalGround - depth;
        const carved =
          heights[idx] * (1 - channelMask * endFadeSafe) + targetFloor * (channelMask * endFadeSafe);
        const shoulder = wallBand * endFadeSafe * Math.min(1.2, depth * 0.2);
        heights[idx] = Math.min(heights[idx], carved) + shoulder;

        if (channelMask * endFadeSafe > 0.42) {
          layers[idx] = bestDist < halfWidth * 0.45 ? 5 : 1; // cobble bed / sandy edge
        } else if (wallBand * endFadeSafe > 0.32) {
          layers[idx] = 2; // rock cliff walls
          weather[idx] = Math.max(weather[idx] ?? 0, 0.55 * endFadeSafe);
        }
      }
    }

    return {
      ...terrain,
      heights,
      layers,
      weathering: weather,
      revision: terrain.revision + 1,
    };
  }

  const length = Math.max(12, feat.length ?? 40) * Math.max(0.3, feat.scale);
  const halfLen = length * 0.54;
  const meander = feat.meander ?? 0.35;
  const cosY = Math.cos(-feat.yaw);
  const sinY = Math.sin(-feat.yaw);
  const baseY = sampleTerrainHeight(terrain, feat.x, feat.z);

  for (let iz = 0; iz <= size; iz++) {
    const wz = (iz / size) * 2 * r - r;
    const dz = wz - feat.z;
    for (let ix = 0; ix <= size; ix++) {
      const wx = (ix / size) * 2 * r - r;
      const dx = wx - feat.x;
      // Local gorge space
      const lx = dx * cosY - dz * sinY;
      const lz = dx * sinY + dz * cosY;

      if (Math.abs(lz) > halfLen + bankFeather) continue;
      const t = clamp(lz / length + 0.5, 0, 1);
      const centerX = Math.sin(t * Math.PI * 1.65) * meander * (length * 0.16);
      const distAcross = Math.abs(lx - centerX);
      const endFade = 1 - smoothstep(halfLen * 0.72, halfLen + bankFeather * 0.65, Math.abs(lz));
      if (endFade <= 0.001) continue;

      const idx = iz * stride + ix;
      if (distAcross < halfWidth + bankFeather) {
        const channelMask = 1 - smoothstep(halfWidth * 0.62, halfWidth + bankFeather * 0.35, distAcross);
        const wallBand =
          smoothstep(halfWidth * 0.52, halfWidth * 0.96, distAcross) *
          (1 - smoothstep(halfWidth * 0.96, halfWidth + bankFeather, distAcross));

        // Subtle stepped river gorge floor with slight downhill gradient
        const targetFloor = baseY - depth + (0.5 - t) * depth * 0.25;
        const carved = heights[idx] * (1 - channelMask * endFade) + targetFloor * (channelMask * endFade);
        // Raise slight shoulder lip along cliff top for dramatic gorge framing
        const shoulder = wallBand * endFade * Math.min(1.6, depth * 0.22);
        heights[idx] = Math.min(heights[idx], carved) + shoulder;

        if (channelMask * endFade > 0.45) {
          layers[idx] = distAcross < halfWidth * 0.42 ? 5 : 1; // cobble bed / sandy edge
        } else if (wallBand * endFade > 0.32) {
          layers[idx] = 2; // rock cliff walls
          weather[idx] = Math.max(weather[idx] ?? 0, 0.55 * endFade);
        }
      }
    }
  }

  return {
    ...terrain,
    heights,
    layers,
    weathering: weather,
    revision: terrain.revision + 1,
  };
}

/**
 * Cuts a stepped river bank / cliff-line / slate cut terrace into the terrain heightmap
 * directly behind a placed cliff-line, slate wall, or soil profile cross-section.
 */
export function carveGeoloCliffEdgeIntoTerrain(
  rawTerrain: TerrainData,
  feat: GeoloPlacedFeature
): TerrainData {
  const terrain = ensureUpgradedTerrain(rawTerrain);
  const size = terrain.size;
  const stride = size + 1;
  const r = getTerrainRadius(terrain);
  const heights = terrain.heights.slice();
  const layers = terrain.layers.slice();

  const hasCustomPath = Array.isArray(feat.pathPoints) && feat.pathPoints.length >= 2;
  const raiseH = Math.max(0.8, (feat.height ?? 3.6) * (hasCustomPath ? 1 : feat.scale) * 0.72);

  if (hasCustomPath) {
    const pts = feat.pathPoints!;
    const cum: number[] = [0];
    let minX = Infinity;
    let maxX = -Infinity;
    let minZ = Infinity;
    let maxZ = -Infinity;
    for (let i = 0; i < pts.length; i++) {
      minX = Math.min(minX, pts[i][0]);
      maxX = Math.max(maxX, pts[i][0]);
      minZ = Math.min(minZ, pts[i][1]);
      maxZ = Math.max(maxZ, pts[i][1]);
      if (i > 0) {
        cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
      }
    }
    const pad = 16;
    const totalLen = Math.max(0.001, cum[cum.length - 1]);
    const sampledGroundAtPts = pts.map(([px, pz]) => sampleTerrainHeight(terrain, px, pz));

    for (let iz = 0; iz <= size; iz++) {
      const wz = (iz / size) * 2 * r - r;
      if (wz < minZ - pad || wz > maxZ + pad) continue;
      for (let ix = 0; ix <= size; ix++) {
        const wx = (ix / size) * 2 * r - r;
        if (wx < minX - pad || wx > maxX + pad) continue;

        let bestDist = Infinity;
        let bestS = 0;
        let bestSignedBack = 0;
        let bestGround = 0;

        for (let i = 0; i < pts.length - 1; i++) {
          const ax = pts[i][0];
          const az = pts[i][1];
          const bx = pts[i + 1][0];
          const bz = pts[i + 1][1];
          const abx = bx - ax;
          const abz = bz - az;
          const ab2 = abx * abx + abz * abz;
          const len = Math.sqrt(Math.max(1e-6, ab2));
          const tSeg = ab2 > 1e-6 ? clamp(((wx - ax) * abx + (wz - az) * abz) / ab2, 0, 1) : 0;
          const px = ax + abx * tSeg;
          const pz = az + abz * tSeg;
          const d = Math.hypot(wx - px, wz - pz);
          if (d < bestDist) {
            bestDist = d;
            bestS = cum[i] + len * tSeg;
            // Same outward normal (-dz, dx) used by cliffLine setback & crest
            const nx = -abz / len;
            const nz = abx / len;
            bestSignedBack = (wx - px) * nx + (wz - pz) * nz;
            bestGround = sampledGroundAtPts[i] * (1 - tSeg) + sampledGroundAtPts[i + 1] * tSeg;
          }
        }

        if (bestDist > 15 || bestSignedBack < -3.5 || bestSignedBack > 14) continue;
        const u = bestS / totalLen;
        const endFade = Math.max(0.25, smoothstep(0, 0.08, u) * (1 - smoothstep(0.92, 1, u)));
        const stepMask =
          smoothstep(-0.8, 2.2, bestSignedBack) * (1 - smoothstep(7.5, 13.5, bestSignedBack));
        const frontCut = 1 - smoothstep(-0.5, 1.2, Math.abs(bestSignedBack + 1.2));
        const idx = iz * stride + ix;

        if (stepMask > 0.01) {
          const target = bestGround + raiseH;
          heights[idx] =
            heights[idx] * (1 - stepMask * endFade) +
            Math.max(heights[idx], target) * (stepMask * endFade);
          if (Math.abs(bestSignedBack) < 2.2 && endFade > 0.35) {
            layers[idx] = feat.category === 'soilProfile' ? 6 : 2;
          }
        } else if (frontCut > 0.2) {
          heights[idx] -= frontCut * endFade * 0.35;
        }
      }
    }

    return {
      ...terrain,
      heights,
      layers,
      revision: terrain.revision + 1,
    };
  }

  const length = Math.max(6, feat.length ?? 20) * Math.max(0.3, feat.scale);
  const halfLen = length * 0.52;
  const curve = feat.curve ?? 0.25;
  const cosY = Math.cos(-feat.yaw);
  const sinY = Math.sin(-feat.yaw);
  const baseY = sampleTerrainHeight(terrain, feat.x, feat.z);

  for (let iz = 0; iz <= size; iz++) {
    const wz = (iz / size) * 2 * r - r;
    const dz = wz - feat.z;
    for (let ix = 0; ix <= size; ix++) {
      const wx = (ix / size) * 2 * r - r;
      const dx = wx - feat.x;
      const lx = dx * cosY - dz * sinY;
      const lz = dx * sinY + dz * cosY;

      if (Math.abs(lx) > halfLen + 4) continue;
      const t = clamp(lx / length + 0.5, 0, 1);
      const curveZ = Math.sin(t * Math.PI) * curve * length * 0.25;
      const signedBack = curveZ - lz; // positive behind the cliff face
      if (signedBack < -3.5 || signedBack > 14) continue;

      const endFade = 1 - smoothstep(halfLen * 0.75, halfLen + 3.5, Math.abs(lx));
      const stepMask = smoothstep(-0.8, 2.2, signedBack) * (1 - smoothstep(7.5, 13.5, signedBack));
      const frontCut = 1 - smoothstep(-0.5, 1.2, Math.abs(signedBack + 1.2));
      const idx = iz * stride + ix;

      if (stepMask > 0.01) {
        const target = baseY + raiseH;
        heights[idx] = heights[idx] * (1 - stepMask * endFade) + Math.max(heights[idx], target) * (stepMask * endFade);
        if (Math.abs(signedBack) < 2.1 && endFade > 0.35) {
          layers[idx] = feat.category === 'soilProfile' ? 6 : 2; // dirt or rock
        }
      } else if (frontCut > 0.2) {
        heights[idx] -= frontCut * endFade * 0.35;
      }
    }
  }

  return {
    ...terrain,
    heights,
    layers,
    revision: terrain.revision + 1,
  };
}

/**
 * Builds a paired GeoloJS rock/slate canyon wall feature hugging a painted water channel stroke.
 * Returns null for `terrainSoil` and `iceShelf` which render purely through sculpted terrain & water frost.
 */
export function buildGeoloWaterSidesFeature(
  strokePts: [number, number][],
  strokeId: string,
  sideWallMaterial: string | undefined,
  width = 5.5,
  wallHeight = 2.6,
  moss = 0.65
): GeoloPlacedFeature | null {
  if (!strokePts || strokePts.length < 2) return null;
  if (
    sideWallMaterial !== 'geoloLimestone' &&
    sideWallMaterial !== 'geoloGohrisch' &&
    sideWallMaterial !== 'geoloSandstone' &&
    sideWallMaterial !== 'slateWall'
  ) {
    return null;
  }

  const mid = strokePts[Math.floor(strokePts.length / 2)];
  const gorgeMat =
    sideWallMaterial === 'geoloLimestone'
      ? 'limestone'
      : sideWallMaterial === 'geoloSandstone'
        ? 'sandstone'
        : 'gohrisch';
  const isSlate = sideWallMaterial === 'slateWall';
  const totalSpan = strokePts.reduce(
    (acc, p, i) => (i === 0 ? 0 : acc + Math.hypot(p[0] - strokePts[i - 1][0], p[1] - strokePts[i - 1][1])),
    0
  );

  return {
    id: `water-side-${strokeId}`,
    label: isSlate
      ? 'Slate Water Sides'
      : gorgeMat === 'limestone'
        ? 'Limestone Water Sides'
        : gorgeMat === 'sandstone'
          ? 'Sandstone Water Sides'
          : 'Gohrisch Water Sides',
    category: 'gorge',
    x: mid[0],
    yOffset: -Math.max(0.54, wallHeight * 0.28),
    z: mid[1],
    yaw: 0,
    scale: 1,
    seed: 42,
    lod: 'near',
    rock: isSlate ? 'granite' : gorgeMat,
    stoneSurface: isSlate ? 'slate' : 'none',
    moss,
    weathering: 0.45,
    gorgeMaterial: gorgeMat,
    length: Math.max(8, Math.round(totalSpan)),
    width: Math.max(2.4, width * 1.12),
    depth: Math.max(1.8, wallHeight * 0.72),
    wallHeight: Math.max(1.6, wallHeight),
    meander: 0,
    rockfall: true,
    recess: 'none',
    chock: false,
    scree: 36,
    carved: true,
    pathPoints: strokePts.map(([px, pz]) => [px, pz] as [number, number]),
  };
}
