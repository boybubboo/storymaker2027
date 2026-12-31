import type {
  GameLevel,
  GameProject,
  ScatterItem,
  TerrainData,
  WaterBodyConfig,
  WorldLandRegion,
  WorldMapData,
} from '../../types/maker';
import {
  IslandTerrain,
  createDefaultDirtAndRoadConfig,
  createDefaultMountainConfig,
  createDefaultWaterMakerConfig,
  createInitialTerrain,
  getTerrainRadius,
  uid,
} from '../terrain';
import {
  buildCanopyConfigFromUserDefaults,
} from '../vaults/defaultTreeStyles';
import { createDefaultCanopyConfig } from '../../data/canopyEnginePresets';

export const WORLD_TERRAIN_YELLOW = '#E5C67E';
export const WORLD_BORDER_GRAY = '#6E7582';

/**
 * Original template island radius (156m) rounded up to 160m, then multiplied by 4 -> 640m radius (1280m x 1280m).
 * Each individual Land / Level map stays at IslandTerrain.radius (156m, 312m x 312m).
 */
export const WORLD_MAP_BASE_RADIUS = Math.ceil(IslandTerrain.radius / 10) * 10; // 160m
export const WORLD_MAP_SCALE = 4;
export const WORLD_MAP_RADIUS = WORLD_MAP_BASE_RADIUS * WORLD_MAP_SCALE; // 640m (1280m x 1280m)
export const WORLD_MAP_GRID_SIZE = 320; // 4m per grid cell across [-640, +640]

export const LAND_REGION_PALETTE = [
  '#20B46A', // Emerald Meadow
  '#F2545B', // Ember Coral
  '#0EA5E9', // Azure Coast
  '#A855F7', // Mystic Violet
  '#F59E0B', // Sunstone Gold
  '#EC4899', // Blossom Rose
  '#14B8A6', // Seafoam Vale
  '#6366F1', // Twilight Indigo
  '#84CC16', // Moss Highlands
  '#F97316', // Canyon Ochre
];

export type WorldMapBrushMode = 'terrain' | 'eraseTerrain' | 'paintLand' | 'clearLand';

export function getWorldMapRadius(worldMap?: Pick<WorldMapData, 'worldRadius'>): number {
  return worldMap?.worldRadius && worldMap.worldRadius > 0
    ? worldMap.worldRadius
    : WORLD_MAP_RADIUS;
}

export function getRegionOrigin(region?: Pick<WorldLandRegion, 'origin'>): [number, number] {
  return region?.origin ?? [0, 0];
}

export function clampRegionOrigin(
  x: number,
  z: number,
  worldRadius = WORLD_MAP_RADIUS
): [number, number] {
  const maxOffset = Math.max(0, worldRadius - 24);
  return [
    Math.round(Math.max(-maxOffset, Math.min(maxOffset, x))),
    Math.round(Math.max(-maxOffset, Math.min(maxOffset, z))),
  ];
}

export function landLocalToWorldMap(
  localX: number,
  localZ: number,
  origin?: [number, number]
): [number, number] {
  const ox = origin?.[0] ?? 0;
  const oz = origin?.[1] ?? 0;
  return [ox + localX, oz + localZ];
}

export function worldMapToLandLocal(
  worldX: number,
  worldZ: number,
  origin?: [number, number]
): [number, number] {
  const ox = origin?.[0] ?? 0;
  const oz = origin?.[1] ?? 0;
  return [worldX - ox, worldZ - oz];
}

export function createEmptyWorldMap(): WorldMapData {
  const size = WORLD_MAP_GRID_SIZE;
  const count = (size + 1) * (size + 1);
  return {
    gridSize: size,
    worldRadius: WORLD_MAP_RADIUS,
    landMask: new Array(count).fill(0),
    regionGrid: new Array(count).fill(0),
    regions: [],
    revision: 1,
  };
}

export function createScratchOceanTerrain(): TerrainData {
  const size = IslandTerrain.gridSize;
  const count = (size + 1) * (size + 1);
  return {
    size,
    heights: new Array(count).fill(IslandTerrain.seaFloor),
    layers: new Array(count).fill(1),
    scatter: [],
    caves: [],
    mountainConfig: createDefaultMountainConfig(),
    waterBodies: [],
    waterMakerConfig: createDefaultWaterMakerConfig(),
    paintedWaterStrokes: [],
    dirtAndRoadConfig: createDefaultDirtAndRoadConfig(),
    roads: [],
    paintedRoadStrokes: [],
    freeformWorld: true,
    revision: 1,
  };
}

export function ensureWorldMapForProject(project: GameProject): WorldMapData {
  const size = WORLD_MAP_GRID_SIZE;
  const targetRadius = WORLD_MAP_RADIUS;
  const expectedLen = (size + 1) * (size + 1);
  const existing = project.worldMap;
  if (
    existing &&
    existing.worldRadius === targetRadius &&
    existing.gridSize === size &&
    existing.landMask.length === expectedLen &&
    existing.regionGrid.length === expectedLen
  ) {
    return existing;
  }

  const landMask = new Array<number>(expectedLen).fill(0);
  const regionGrid = new Array<number>(expectedLen).fill(0);
  const width = size + 1;

  // Upgrade legacy 1:1 (156m / 156-grid) WorldMap into the center of the 4x (640m / 320-grid) WorldMap
  if (
    existing &&
    existing.gridSize > 0 &&
    existing.landMask.length === (existing.gridSize + 1) * (existing.gridSize + 1) &&
    existing.regionGrid.length === existing.landMask.length
  ) {
    const oldSize = existing.gridSize;
    const oldWidth = oldSize + 1;
    const oldRadius =
      existing.worldRadius && existing.worldRadius > 0
        ? existing.worldRadius
        : IslandTerrain.radius;
    const targetStep = (2 * targetRadius) / size;

    for (let row = 0; row <= size; row++) {
      const wz = -targetRadius + row * targetStep;
      if (Math.abs(wz) > oldRadius + 0.01) continue;
      const oldRow = Math.max(
        0,
        Math.min(oldSize, Math.round(((wz + oldRadius) / (2 * oldRadius)) * oldSize))
      );
      for (let col = 0; col <= size; col++) {
        const wx = -targetRadius + col * targetStep;
        if (Math.abs(wx) > oldRadius + 0.01) continue;
        const oldCol = Math.max(
          0,
          Math.min(oldSize, Math.round(((wx + oldRadius) / (2 * oldRadius)) * oldSize))
        );
        const oldIdx = oldRow * oldWidth + oldCol;
        if (existing.landMask[oldIdx] === 1) {
          const idx = row * width + col;
          landMask[idx] = 1;
          regionGrid[idx] = existing.regionGrid[oldIdx] ?? 0;
        }
      }
    }

    return {
      gridSize: size,
      worldRadius: targetRadius,
      landMask,
      regionGrid,
      regions: existing.regions.map((r) => ({
        ...r,
        origin: r.origin ?? [0, 0],
      })),
      revision: (existing.revision ?? 1) + 1,
    };
  }

  const firstOpenLevel =
    project.levels.find((l) => !l.environmentType || l.environmentType === 'openWorld') ??
    project.levels[0];

  const regions: WorldLandRegion[] = [];

  if (firstOpenLevel) {
    const srcTerrain = firstOpenLevel.terrain ?? createInitialTerrain();
    const srcSize = srcTerrain.size;
    const srcWidth = srcSize + 1;
    const srcRadius = IslandTerrain.radius;
    const regionCode = 1;
    regions.push({
      id: `region-${firstOpenLevel.id}`,
      code: regionCode,
      name: firstOpenLevel.name || 'Land 1',
      colorHex: LAND_REGION_PALETTE[0],
      levelId: firstOpenLevel.id,
      origin: [0, 0],
    });
    if (srcTerrain.heights.length === srcWidth * srcWidth) {
      const targetStep = (2 * targetRadius) / size;
      for (let row = 0; row <= size; row++) {
        const wz = -targetRadius + row * targetStep;
        if (Math.abs(wz) > srcRadius + 0.01) continue;
        const srcRow = Math.max(
          0,
          Math.min(srcSize, Math.round(((wz + srcRadius) / (2 * srcRadius)) * srcSize))
        );
        for (let col = 0; col <= size; col++) {
          const wx = -targetRadius + col * targetStep;
          if (Math.abs(wx) > srcRadius + 0.01) continue;
          const srcCol = Math.max(
            0,
            Math.min(srcSize, Math.round(((wx + srcRadius) / (2 * srcRadius)) * srcSize))
          );
          if (srcTerrain.heights[srcRow * srcWidth + srcCol] > IslandTerrain.waterLevel - 0.15) {
            const idx = row * width + col;
            landMask[idx] = 1;
            regionGrid[idx] = regionCode;
          }
        }
      }
    }
  }

  return {
    gridSize: size,
    worldRadius: targetRadius,
    landMask,
    regionGrid,
    regions,
    revision: 1,
  };
}

export interface WorldMapSample {
  land: number;
  regionCode: number;
  isBorder: boolean;
}

export interface CompactStoredWorldMapData extends Omit<WorldMapData, 'landMask' | 'regionGrid'> {
  landMask?: number[];
  regionGrid?: number[];
  landMaskRle?: number[];
  regionGridRle?: number[];
}

export function encodeNumberArrayRle(arr: readonly number[]): number[] {
  const len = arr.length;
  if (len === 0) return [];
  const out: number[] = [];
  let cur = arr[0] ?? 0;
  let count = 1;
  for (let i = 1; i < len; i++) {
    const v = arr[i] ?? 0;
    if (v === cur) {
      count++;
    } else {
      out.push(cur, count);
      cur = v;
      count = 1;
    }
  }
  out.push(cur, count);
  return out;
}

export function decodeNumberArrayRle(
  rle: readonly number[],
  expectedLength?: number
): number[] {
  let total = 0;
  for (let i = 1; i < rle.length; i += 2) {
    const cnt = rle[i];
    if (cnt > 0) total += cnt;
  }
  const len = expectedLength && expectedLength > 0 ? expectedLength : total;
  const out = new Array<number>(len).fill(0);
  let ptr = 0;
  for (let i = 0; i + 1 < rle.length && ptr < len; i += 2) {
    const val = rle[i] ?? 0;
    const cnt = rle[i + 1] ?? 0;
    const end = Math.min(len, ptr + Math.max(0, cnt));
    for (; ptr < end; ptr++) {
      out[ptr] = val;
    }
  }
  return out;
}

export function compactWorldMapForStorage(worldMap: WorldMapData): CompactStoredWorldMapData {
  return {
    gridSize: worldMap.gridSize,
    worldRadius: worldMap.worldRadius,
    regions: worldMap.regions,
    revision: worldMap.revision,
    landMaskRle: encodeNumberArrayRle(worldMap.landMask),
    regionGridRle: encodeNumberArrayRle(worldMap.regionGrid),
  };
}

export function hydrateWorldMapFromStorage(
  raw: CompactStoredWorldMapData | WorldMapData | undefined
): WorldMapData | undefined {
  if (!raw) return undefined;
  const gridSize = raw.gridSize ?? WORLD_MAP_GRID_SIZE;
  const expectedLen = (gridSize + 1) * (gridSize + 1);
  const compact = raw as CompactStoredWorldMapData;
  const landMask = Array.isArray(compact.landMaskRle)
    ? decodeNumberArrayRle(compact.landMaskRle, expectedLen)
    : Array.isArray(compact.landMask)
    ? compact.landMask
    : [];
  const regionGrid = Array.isArray(compact.regionGridRle)
    ? decodeNumberArrayRle(compact.regionGridRle, expectedLen)
    : Array.isArray(compact.regionGrid)
    ? compact.regionGrid
    : [];
  return {
    gridSize,
    worldRadius: raw.worldRadius,
    landMask,
    regionGrid,
    regions: raw.regions ?? [],
    revision: raw.revision ?? 1,
  };
}

export function sampleWorldMapInto(
  worldMap: WorldMapData | undefined,
  x: number,
  z: number,
  out: WorldMapSample
): WorldMapSample {
  if (!worldMap || worldMap.landMask.length === 0) {
    out.land = 0;
    out.regionCode = 0;
    out.isBorder = false;
    return out;
  }
  const r = worldMap.worldRadius && worldMap.worldRadius > 0 ? worldMap.worldRadius : WORLD_MAP_RADIUS;
  if (x < -r || x > r || z < -r || z > r) {
    out.land = 0;
    out.regionCode = 0;
    out.isBorder = false;
    return out;
  }
  const size = worldMap.gridSize;
  const width = size + 1;
  const invTwoR = size / (2 * r);
  const col = Math.max(0, Math.min(size, Math.round((x + r) * invTwoR)));
  const row = Math.max(0, Math.min(size, Math.round((z + r) * invTwoR)));
  const idx = row * width + col;
  const landMask = worldMap.landMask;
  const regionGrid = worldMap.regionGrid;
  const land = landMask[idx] ?? 0;
  const regionCode = regionGrid[idx] ?? 0;

  let isBorder = false;
  if (land === 1) {
    if (row > 0) {
      const ni = idx - width;
      if (landMask[ni] === 0 || regionGrid[ni] !== regionCode) isBorder = true;
    }
    if (!isBorder && row < size) {
      const ni = idx + width;
      if (landMask[ni] === 0 || regionGrid[ni] !== regionCode) isBorder = true;
    }
    if (!isBorder && col > 0) {
      const ni = idx - 1;
      if (landMask[ni] === 0 || regionGrid[ni] !== regionCode) isBorder = true;
    }
    if (!isBorder && col < size) {
      const ni = idx + 1;
      if (landMask[ni] === 0 || regionGrid[ni] !== regionCode) isBorder = true;
    }
  }

  out.land = land;
  out.regionCode = regionCode;
  out.isBorder = isBorder;
  return out;
}

export function sampleWorldMapAtWorld(
  worldMap: WorldMapData | undefined,
  x: number,
  z: number
): WorldMapSample {
  return sampleWorldMapInto(worldMap, x, z, { land: 0, regionCode: 0, isBorder: false });
}

export function sampleWorldMapForLand(
  worldMap: WorldMapData | undefined,
  localX: number,
  localZ: number,
  regionOrigin?: [number, number]
): { land: number; regionCode: number; isBorder: boolean } {
  const ox = regionOrigin?.[0] ?? 0;
  const oz = regionOrigin?.[1] ?? 0;
  return sampleWorldMapAtWorld(worldMap, ox + localX, oz + localZ);
}

export function applyWorldMapStroke(
  worldMap: WorldMapData,
  mode: WorldMapBrushMode,
  x: number,
  z: number,
  radius: number,
  regionCode?: number,
  autoFillOcean = false
): WorldMapData {
  const size = worldMap.gridSize;
  const width = size + 1;
  const worldRadius = getWorldMapRadius(worldMap);
  const step = (2 * worldRadius) / size;
  const r = Math.max(2, radius);
  const rSq = r * r;

  const minCol = Math.max(1, Math.floor(((x - r + worldRadius) / (2 * worldRadius)) * size) - 1);
  const maxCol = Math.min(size - 1, Math.ceil(((x + r + worldRadius) / (2 * worldRadius)) * size) + 1);
  const minRow = Math.max(1, Math.floor(((z - r + worldRadius) / (2 * worldRadius)) * size) - 1);
  const maxRow = Math.min(size - 1, Math.ceil(((z + r + worldRadius) / (2 * worldRadius)) * size) + 1);

  const srcLand = worldMap.landMask;
  const srcRegion = worldMap.regionGrid;
  let landMask: number[] | null = null;
  let regionGrid: number[] | null = null;

  const ensureCopy = () => {
    if (!landMask) landMask = srcLand.slice();
    if (!regionGrid) regionGrid = srcRegion.slice();
  };

  for (let row = minRow; row <= maxRow; row++) {
    const vz = -worldRadius + row * step;
    const dz = vz - z;
    const dzSq = dz * dz;
    if (dzSq > rSq) continue;
    const rowOff = row * width;

    for (let col = minCol; col <= maxCol; col++) {
      const vx = -worldRadius + col * step;
      const dx = vx - x;
      if (dx * dx + dzSq > rSq) continue;
      const idx = rowOff + col;
      const curLand = (landMask ?? srcLand)[idx];
      const curReg = (regionGrid ?? srcRegion)[idx];

      if (mode === 'terrain') {
        const needLand = curLand !== 1;
        const needReg = Boolean(regionCode && regionCode > 0 && curReg !== regionCode);
        if (needLand || needReg) {
          ensureCopy();
          if (needLand) landMask![idx] = 1;
          if (needReg) regionGrid![idx] = regionCode!;
        }
      } else if (mode === 'eraseTerrain') {
        if (curLand !== 0 || curReg !== 0) {
          ensureCopy();
          landMask![idx] = 0;
          regionGrid![idx] = 0;
        }
      } else if (mode === 'paintLand' && regionCode && regionCode > 0) {
        if (curLand === 1 || autoFillOcean) {
          const needLand = curLand !== 1;
          const needReg = curReg !== regionCode;
          if (needLand || needReg) {
            ensureCopy();
            if (needLand) landMask![idx] = 1;
            if (needReg) regionGrid![idx] = regionCode;
          }
        }
      } else if (mode === 'clearLand') {
        if (curReg !== 0) {
          ensureCopy();
          regionGrid![idx] = 0;
        }
      }
    }
  }

  if (!landMask || !regionGrid) return worldMap;

  return {
    ...worldMap,
    landMask,
    regionGrid,
    revision: worldMap.revision + 1,
  };
}

export function computeRegionWindowRadius(
  worldMap: WorldMapData,
  activeRegionCode?: number,
  regionOrigin?: [number, number],
  explicitRadius?: number
): number {
  const maxAllowed = getWorldMapRadius(worldMap);
  if (explicitRadius && explicitRadius > 0) {
    return Math.max(IslandTerrain.radius, Math.min(maxAllowed, explicitRadius));
  }
  const reg = activeRegionCode ? worldMap.regions?.find((r) => r.code === activeRegionCode) : undefined;
  if (reg?.worldRadius && reg.worldRadius > 0) {
    return Math.max(IslandTerrain.radius, Math.min(maxAllowed, reg.worldRadius));
  }
  const isSingleLevel = !worldMap.regions || worldMap.regions.length <= 1;
  const regionBounds =
    activeRegionCode && activeRegionCode > 0
      ? computeRegionBounds(worldMap, activeRegionCode)
      : null;
  const bounds =
    isSingleLevel || !regionBounds
      ? computeWorldMapLandBounds(worldMap) ?? regionBounds
      : regionBounds;

  if (!bounds || bounds.cellCount === 0) {
    return IslandTerrain.radius;
  }
  const ox = regionOrigin?.[0] ?? (isSingleLevel ? 0 : bounds.centerX);
  const oz = regionOrigin?.[1] ?? (isSingleLevel ? 0 : bounds.centerZ);
  const halfExtent = Math.max(
    Math.abs(bounds.maxX - ox),
    Math.abs(bounds.minX - ox),
    Math.abs(bounds.maxZ - oz),
    Math.abs(bounds.minZ - oz)
  );
  const rounded = Math.ceil((halfExtent + 16) / 10) * 10;
  return Math.max(IslandTerrain.radius, Math.min(maxAllowed, rounded));
}

export function hasManualTerrainEdits(terrain?: TerrainData | null): boolean {
  if (!terrain) return false;
  if (
    terrain.scatter.length > 0 ||
    (terrain.caves?.length ?? 0) > 0 ||
    (terrain.roads?.length ?? 0) > 0 ||
    (terrain.waterBodies?.length ?? 0) > 0
  ) {
    return true;
  }
  for (let i = 0; i < terrain.heights.length; i++) {
    if (terrain.heights[i] > IslandTerrain.baseTop + 0.35) return true;
  }
  for (let i = 0; i < terrain.layers.length; i++) {
    const l = terrain.layers[i] ?? 0;
    if (l !== 0 && l !== 1 && l !== 6) return true;
  }
  return false;
}

export function syncLevelTerrainWithWorldMap(
  rawTerrain: TerrainData | undefined,
  worldMap: WorldMapData,
  activeRegionCode?: number,
  regionOrigin?: [number, number]
): TerrainData {
  const localRadius = computeRegionWindowRadius(
    worldMap,
    activeRegionCode,
    regionOrigin,
    rawTerrain?.worldRadius
  );
  const oldRadius = getTerrainRadius(rawTerrain);
  const scaleChanged = Math.abs(oldRadius - localRadius) > 0.5;
  const hasValidRaw = Boolean(rawTerrain && rawTerrain.size === IslandTerrain.gridSize);

  let base: TerrainData;
  let heights: number[];
  let layers: number[];
  let weathering: number[] | undefined;

  if (!hasValidRaw) {
    base = createScratchOceanTerrain();
    heights = [...base.heights];
    layers = [...base.layers];
    weathering = base.weathering;
  } else if (scaleChanged) {
    if (hasManualTerrainEdits(rawTerrain)) {
      base = rawTerrain!;
      const size = base.size;
      const width = size + 1;
      const localStep = (2 * localRadius) / size;
      heights = new Array<number>(width * width).fill(IslandTerrain.seaFloor);
      layers = new Array<number>(width * width).fill(1);
      weathering = base.weathering ? new Array<number>(width * width).fill(0) : undefined;
      for (let row = 0; row <= size; row++) {
        const vz = -localRadius + row * localStep;
        if (Math.abs(vz) > oldRadius) continue;
        const srcRow = Math.max(
          0,
          Math.min(size, Math.round(((vz + oldRadius) / (2 * oldRadius)) * size))
        );
        for (let col = 0; col <= size; col++) {
          const vx = -localRadius + col * localStep;
          if (Math.abs(vx) > oldRadius) continue;
          const srcCol = Math.max(
            0,
            Math.min(size, Math.round(((vx + oldRadius) / (2 * oldRadius)) * size))
          );
          const dstIdx = row * width + col;
          const srcIdx = srcRow * width + srcCol;
          heights[dstIdx] = base.heights[srcIdx];
          layers[dstIdx] = base.layers[srcIdx];
          if (weathering && base.weathering) {
            weathering[dstIdx] = base.weathering[srcIdx];
          }
        }
      }
    } else {
      const fresh = createScratchOceanTerrain();
      base = {
        ...fresh,
        mountainConfig: rawTerrain?.mountainConfig ?? fresh.mountainConfig,
        dirtAndRoadConfig: rawTerrain?.dirtAndRoadConfig ?? fresh.dirtAndRoadConfig,
      };
      heights = [...base.heights];
      layers = [...base.layers];
      weathering = base.weathering;
    }
  } else {
    base = rawTerrain!;
    heights = [...base.heights];
    layers = [...base.layers];
    weathering = base.weathering;
  }

  const size = base.size;
  const width = size + 1;
  const localStep = (2 * localRadius) / size;
  const ox = regionOrigin?.[0] ?? 0;
  const oz = regionOrigin?.[1] ?? 0;

  // Sample the 4x WorldMap window centered at [ox, oz] onto this Land's local grid
  const localLandMask = new Uint8Array(width * width);
  const localRegionGrid = new Uint16Array(width * width);
  const wmSample: WorldMapSample = { land: 0, regionCode: 0, isBorder: false };
  for (let row = 0; row <= size; row++) {
    const wz = oz + (-localRadius + row * localStep);
    const rowOff = row * width;
    for (let col = 0; col <= size; col++) {
      const wx = ox + (-localRadius + col * localStep);
      sampleWorldMapInto(worldMap, wx, wz, wmSample);
      const idx = rowOff + col;
      localLandMask[idx] = wmSample.land;
      localRegionGrid[idx] = wmSample.regionCode;
    }
  }

  for (let row = 0; row <= size; row++) {
    for (let col = 0; col <= size; col++) {
      const idx = row * width + col;
      const hasLand = localLandMask[idx] === 1;

      if (!hasLand) {
        if (heights[idx] > IslandTerrain.waterLevel - 0.6) {
          // Gentle underwater transition if touching a land cell
          const touchesLand =
            (row > 0 && localLandMask[(row - 1) * width + col] === 1) ||
            (row < size && localLandMask[(row + 1) * width + col] === 1) ||
            (col > 0 && localLandMask[row * width + (col - 1)] === 1) ||
            (col < size && localLandMask[row * width + (col + 1)] === 1);
          heights[idx] = touchesLand ? IslandTerrain.waterLevel - 0.7 : IslandTerrain.seaFloor;
        } else {
          heights[idx] = Math.min(heights[idx], IslandTerrain.waterLevel - 0.65);
        }
        layers[idx] = 1;
        continue;
      }

      const cellCode = localRegionGrid[idx] ?? 0;
      const isCoast =
        row === 0 ||
        row === size ||
        col === 0 ||
        col === size ||
        localLandMask[(row - 1) * width + col] === 0 ||
        localLandMask[(row + 1) * width + col] === 0 ||
        localLandMask[row * width + (col - 1)] === 0 ||
        localLandMask[row * width + (col + 1)] === 0;

      const isOtherLand =
        worldMap.regions.length > 1 &&
        activeRegionCode !== undefined &&
        activeRegionCode > 0 &&
        cellCode > 0 &&
        cellCode !== activeRegionCode;

      if (isOtherLand) {
        // Keep neighboring / bordering lands visible as calm landmass (rendered gray in 2D & 3D)
        if (heights[idx] < IslandTerrain.waterLevel + 0.1) {
          heights[idx] = isCoast ? 0.25 : IslandTerrain.baseTop;
        }
      } else {
        // Active land: preserve sculpted height above sea, raise newly added terrain cells as bare earth (zero grass until painted)
        if (heights[idx] < IslandTerrain.waterLevel - 0.15) {
          heights[idx] = isCoast ? 0.3 : IslandTerrain.baseTop;
          layers[idx] = isCoast ? 1 : 6;
        } else if (!isCoast && Math.abs(heights[idx] - 0.3) < 0.05 && layers[idx] === 1) {
          heights[idx] = IslandTerrain.baseTop;
          layers[idx] = 6;
        } else if (
          isCoast &&
          Math.abs(heights[idx] - IslandTerrain.baseTop) < 0.05 &&
          (layers[idx] === 0 || layers[idx] === 6)
        ) {
          heights[idx] = 0.3;
          layers[idx] = 1;
        }
      }
    }
  }

  return {
    ...base,
    heights,
    layers,
    weathering,
    waterBodies: base.waterBodies ?? [],
    freeformWorld: true,
    worldRadius: localRadius,
    revision: (base.revision ?? 1) + 1,
  };
}

export interface RegionBoundsResult {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  centerX: number;
  centerZ: number;
  centroidX: number;
  centroidZ: number;
  cellCount: number;
}

export function computeRegionBounds(
  worldMap: WorldMapData,
  regionCode: number
): RegionBoundsResult | null {
  if (!regionCode || regionCode <= 0) return null;
  const size = worldMap.gridSize;
  const width = size + 1;
  const r = getWorldMapRadius(worldMap);
  const step = (2 * r) / size;

  let minX = Infinity;
  let maxX = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;
  let sx = 0;
  let sz = 0;
  let count = 0;

  for (let row = 0; row <= size; row++) {
    const vz = -r + row * step;
    const rowOff = row * width;
    for (let col = 0; col <= size; col++) {
      const idx = rowOff + col;
      if (worldMap.landMask[idx] !== 1) continue;
      if ((worldMap.regionGrid[idx] ?? 0) !== regionCode) continue;
      const vx = -r + col * step;
      if (vx < minX) minX = vx;
      if (vx > maxX) maxX = vx;
      if (vz < minZ) minZ = vz;
      if (vz > maxZ) maxZ = vz;
      sx += vx;
      sz += vz;
      count += 1;
    }
  }

  if (count === 0) return null;
  return {
    minX,
    maxX,
    minZ,
    maxZ,
    centerX: (minX + maxX) * 0.5,
    centerZ: (minZ + maxZ) * 0.5,
    centroidX: sx / count,
    centroidZ: sz / count,
    cellCount: count,
  };
}

export function computeWorldMapLandBounds(worldMap: WorldMapData): RegionBoundsResult | null {
  const size = worldMap.gridSize;
  const width = size + 1;
  const r = getWorldMapRadius(worldMap);
  const step = (2 * r) / size;

  let minX = Infinity;
  let maxX = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;
  let sx = 0;
  let sz = 0;
  let count = 0;

  for (let row = 0; row <= size; row++) {
    const vz = -r + row * step;
    const rowOff = row * width;
    for (let col = 0; col <= size; col++) {
      const idx = rowOff + col;
      if (worldMap.landMask[idx] !== 1) continue;
      const vx = -r + col * step;
      if (vx < minX) minX = vx;
      if (vx > maxX) maxX = vx;
      if (vz < minZ) minZ = vz;
      if (vz > maxZ) maxZ = vz;
      sx += vx;
      sz += vz;
      count += 1;
    }
  }

  if (count === 0) return null;
  return {
    minX,
    maxX,
    minZ,
    maxZ,
    centerX: (minX + maxX) * 0.5,
    centerZ: (minZ + maxZ) * 0.5,
    centroidX: sx / count,
    centroidZ: sz / count,
    cellCount: count,
  };
}

export function computeRegionCentroids(
  worldMap: WorldMapData
): Map<number, { x: number; z: number; cellCount: number }> {
  const size = worldMap.gridSize;
  const width = size + 1;
  const r = getWorldMapRadius(worldMap);
  const step = (2 * r) / size;
  const accum = new Map<number, { sx: number; sz: number; count: number }>();

  for (let row = 0; row <= size; row++) {
    const vz = -r + row * step;
    for (let col = 0; col <= size; col++) {
      if (worldMap.landMask[row * width + col] !== 1) continue;
      const code = worldMap.regionGrid[row * width + col] ?? 0;
      if (code <= 0) continue;
      const vx = -r + col * step;
      const entry = accum.get(code);
      if (entry) {
        entry.sx += vx;
        entry.sz += vz;
        entry.count += 1;
      } else {
        accum.set(code, { sx: vx, sz: vz, count: 1 });
      }
    }
  }

  const out = new Map<number, { x: number; z: number; cellCount: number }>();
  accum.forEach((v, code) => {
    if (v.count > 0) {
      out.set(code, {
        x: v.sx / v.count,
        z: v.sz / v.count,
        cellCount: v.count,
      });
    }
  });
  return out;
}

export function findNextRegionCode(regions: WorldLandRegion[]): number {
  const used = new Set(regions.map((r) => r.code));
  for (let c = 1; c < 255; c++) {
    if (!used.has(c)) return c;
  }
  return regions.length + 1;
}

export function pickNextRegionColor(regions: WorldLandRegion[]): string {
  const used = new Set(regions.map((r) => r.colorHex.toUpperCase()));
  for (const hex of LAND_REGION_PALETTE) {
    if (!used.has(hex.toUpperCase())) return hex;
  }
  return LAND_REGION_PALETTE[regions.length % LAND_REGION_PALETTE.length];
}

export function createLandLevelFromTemplate(
  baseLevel: GameLevel | undefined,
  name: string,
  worldMap: WorldMapData,
  regionCode: number,
  regionOrigin?: [number, number]
): GameLevel {
  const levelId = uid();
  const terrain = syncLevelTerrainWithWorldMap(
    createScratchOceanTerrain(),
    worldMap,
    regionCode,
    regionOrigin
  );
  return {
    id: levelId,
    name,
    style: 'openWorld',
    environmentType: 'openWorld',
    visualStyle: baseLevel?.visualStyle ?? 'painterlyPBR',
    biome: 'island',
    sky: 'sunny',
    sunAngle: 45,
    timeOfDay: 11.5,
    autoCycleTime: false,
    autoCycleSeasons: false,
    fog: 0,
    cloudDensity: 0,
    cloudOpacity: 0,
    volumetricFogEnabled: false,
    godRaysEnabled: false,
    atmosphericDust: 0,
    hasStart: true,
    hasPortal: false,
    completeCondition: 'reachPortal',
    requiredCount: 0,
    objectives: [],
    entities: [],
    promotedVillagePieces: [],
    terrain,
    grass: {
      enabled: true,
      quality: 'ultra',
      viewDistance: 72,
      bladeHeight: 0.27,
      bladeWidth: 0.028,
      windWaveStrength: 0.9,
      tipGlow: 0.55,
      interactiveParting: true,
    },
    audio: baseLevel?.audio
      ? { ...baseLevel.audio }
      : {
          mood: 'adventure',
          coin: 'coin',
          hit: 'hit',
          door: 'creak',
          portal: 'chime',
          jump: 'jump',
          step: 'step',
        },
    weather: 'none',
    vistaPreset: 'none',
    vistaDensity: 0,
    vistaTreeDensity: 0,
    vistaItems: [],
    canopyEngine: baseLevel?.canopyEngine?.enabled
      ? buildCanopyConfigFromUserDefaults(JSON.parse(JSON.stringify(baseLevel.canopyEngine)))
      : buildCanopyConfigFromUserDefaults(baseLevel?.canopyEngine),
    wind: 0.25,
    canSwim: true,
    notes: '',
    startPoint: { x: 0.5, y: 0.55 },
  };
}

/** Radius in meters for the cozy Movie Set forest glade island (~68m diameter). */
export const MOVIE_SET_GLADE_RADIUS = 34;

/**
 * Builds the default "Movie Set" open-world scene: a cozy, small organic dot of
 * land sized for staging a forest glade with room to sculpt and plant around it,
 * pre-assigned to a single Land ("Movie Set") so it opens straight into Shape Your Land.
 */
export function buildMovieSetWorldMapAndLevel(levelId?: string): {
  worldMap: WorldMapData;
  level: GameLevel;
} {
  const resolvedLevelId = levelId ?? uid();
  const worldMap = createEmptyWorldMap();
  const wmSize = worldMap.gridSize;
  const wmWidth = wmSize + 1;
  const wmRadius = getWorldMapRadius(worldMap);
  const wmStep = (2 * wmRadius) / wmSize;

  const gladeEdgeRadius = (angle: number) =>
    MOVIE_SET_GLADE_RADIUS +
    2.6 * Math.sin(angle * 3 + 0.55) +
    1.8 * Math.cos(angle * 5 - 0.8);

  for (let row = 0; row <= wmSize; row++) {
    const wz = -wmRadius + row * wmStep;
    if (Math.abs(wz) > MOVIE_SET_GLADE_RADIUS + 8) continue;
    const rowOff = row * wmWidth;
    for (let col = 0; col <= wmSize; col++) {
      const wx = -wmRadius + col * wmStep;
      if (Math.abs(wx) > MOVIE_SET_GLADE_RADIUS + 8) continue;
      const dist = Math.hypot(wx, wz);
      const angle = Math.atan2(wz, wx);
      if (dist <= gladeEdgeRadius(angle)) {
        const idx = rowOff + col;
        worldMap.landMask[idx] = 1;
        worldMap.regionGrid[idx] = 1;
      }
    }
  }

  worldMap.regions = [
    {
      id: `region-${resolvedLevelId}`,
      code: 1,
      name: 'Movie Set',
      colorHex: LAND_REGION_PALETTE[0],
      levelId: resolvedLevelId,
      origin: [0, 0],
    },
  ];
  worldMap.revision = 2;

  const terrain = syncLevelTerrainWithWorldMap(
    createScratchOceanTerrain(),
    worldMap,
    1,
    [0, 0]
  );

  // Winding woodland brook meandering along the right/east side of the clearing
  const streamPoints: [number, number][] = [
    [12.4, -24.5],
    [10.2, -16.0],
    [8.8, -8.0],
    [8.3, -1.0],
    [8.8, 6.5],
    [10.4, 14.5],
    [12.6, 23.5],
  ];
  const sampleStreamDist = (px: number, pz: number): number => {
    let minD = Infinity;
    for (let i = 0; i < streamPoints.length - 1; i++) {
      const [ax, az] = streamPoints[i];
      const [bx, bz] = streamPoints[i + 1];
      const vx = bx - ax;
      const vz = bz - az;
      const lenSq = vx * vx + vz * vz || 1;
      const t = Math.max(0, Math.min(1, ((px - ax) * vx + (pz - az) * vz) / lenSq));
      const d = Math.hypot(px - (ax + vx * t), pz - (az + vz * t));
      if (d < minD) minD = d;
    }
    return minD;
  };

  // Sculpt a flat central forest clearing framed by gentle mossy knolls and an organic stepped-bank brook
  const tSize = terrain.size;
  const tWidth = tSize + 1;
  const tRadius = getTerrainRadius(terrain);
  const tStep = (2 * tRadius) / tSize;
  const streamWaterSurfaceY = IslandTerrain.baseTop - 0.30; // ~0.85m: exposes a cozy damp dirt shelf below the grass turf
  const streamWaterOffset = Number((streamWaterSurfaceY - IslandTerrain.waterLevel).toFixed(3));
  const streamBedHalfW = 1.68;
  const streamDirtOuterW = 3.15;
  const streamBankOuterW = 4.65;

  for (let row = 0; row <= tSize; row++) {
    const vz = -tRadius + row * tStep;
    if (Math.abs(vz) > MOVIE_SET_GLADE_RADIUS + 10) continue;
    const rowOff = row * tWidth;
    for (let col = 0; col <= tSize; col++) {
      const vx = -tRadius + col * tStep;
      if (Math.abs(vx) > MOVIE_SET_GLADE_RADIUS + 10) continue;
      const idx = rowOff + col;
      const curH = terrain.heights[idx];
      if (curH <= IslandTerrain.waterLevel + 0.15) continue;

      const dist = Math.hypot(vx, vz);
      const angle = Math.atan2(vz, vx);
      const edgeR = gladeEdgeRadius(angle);

      let h = IslandTerrain.baseTop;
      let layer = 0;

      if (dist <= 13) {
        h = IslandTerrain.baseTop;
        layer = 0;
      } else if (dist < edgeR - 2.5) {
        const innerT = Math.min(1, Math.max(0, (dist - 13) / 9));
        const outerT = Math.min(1, Math.max(0, (edgeR - 2.5 - dist) / 7));
        const ringEnv = innerT * innerT * (3 - 2 * innerT) * (outerT * outerT * (3 - 2 * outerT));
        const knoll =
          0.32 +
          0.42 * (0.5 + 0.5 * Math.sin(angle * 2 + 0.4)) +
          0.26 * (0.5 + 0.5 * Math.cos(angle * 4 - 1.1));
        h = IslandTerrain.baseTop + ringEnv * knoll;
        layer = dist > edgeR - 4.5 ? 1 : dist > 16.5 && Math.sin(angle * 5 + dist * 0.4) > 0.25 ? 4 : 0;
      } else {
        h = curH;
        layer = 1;
      }

      // Gently carve the meandering brook with organic noise-broken scalloped banks:
      // meadow grass (baseTop) -> slight ~0.18m sod-lip drop -> damp earth/mud margin -> pebbled riverbed (layer 5)
      const bankWobble =
        Math.sin(vz * 0.38 + vx * 0.23 + Math.cos(vx * 0.27 - vz * 0.19) * 1.15) * 0.46 +
        Math.cos(vz * 0.82 - vx * 0.46 + Math.sin(vz * 0.44 + vx * 0.37) * 0.9) * 0.26 +
        Math.sin(vz * 1.78 + vx * 1.34) * 0.14 +
        Math.cos(vz * 3.1 - vx * 2.4) * 0.07;
      const shelfPinch = 0.86 + 0.26 * (0.5 + 0.5 * Math.sin(vz * 0.31 + Math.cos(vx * 0.25) * 0.8 + 1.1));
      const sDist = sampleStreamDist(vx, vz) + bankWobble;
      const localBedHalfW = streamBedHalfW * shelfPinch;
      const localDirtOuterW =
        streamDirtOuterW +
        Math.max(0, Math.sin(vz * 0.51 + Math.cos(vx * 0.38) * 0.9 - 0.6)) * 0.55;
      const localBankOuterW = Math.max(localDirtOuterW + 1.1, streamBankOuterW);

      if (sDist < localBankOuterW && dist < edgeR - 1.5) {
        const bedTargetY = Math.max(IslandTerrain.waterLevel + 0.28, streamWaterSurfaceY - 0.44);
        const dirtShelfLowY = streamWaterSurfaceY - 0.04; // gently dipped wet edge where pebbles meet dirt
        const dirtShelfHighY = streamWaterSurfaceY + 0.14; // ~0.99m: lowered ~16cm below meadow grass (1.15m)
        const bankRimY = h;

        let carvedY = bankRimY;
        if (sDist <= localBedHalfW * 0.65) {
          carvedY = bedTargetY;
        } else if (sDist <= localBedHalfW) {
          const u = (sDist - localBedHalfW * 0.65) / Math.max(0.1, localBedHalfW * 0.35);
          const sm = u * u * (3 - 2 * u);
          carvedY = bedTargetY + (dirtShelfLowY - bedTargetY) * sm;
        } else if (sDist <= localDirtOuterW) {
          // Gentle slightly lower dirt shelf before stepping softly up to the grass turf lip
          const u = (sDist - localBedHalfW) / Math.max(0.1, localDirtOuterW - localBedHalfW);
          const sm = u * u * (3 - 2 * u);
          carvedY = dirtShelfLowY + (dirtShelfHighY - dirtShelfLowY) * sm;
        } else {
          // Subtle sod-lip rise from the lowered dirt shelf up to meadow grass height
          const u = (sDist - localDirtOuterW) / Math.max(0.1, localBankOuterW - localDirtOuterW);
          const lipCurve = 1 - Math.pow(1 - u, 2.2);
          carvedY = dirtShelfHighY + (bankRimY - dirtShelfHighY) * lipCurve;
        }

        h = Math.min(h, carvedY);
        const edgeJitter =
          Math.sin(vx * 1.15 + vz * 0.92 + Math.cos(vz * 0.7 - vx * 0.55) * 0.9) * 0.24 +
          Math.cos(vz * 2.15 - vx * 1.48) * 0.14 +
          Math.sin(vx * 3.6 - vz * 2.9) * 0.07;
        const dLayer = sDist + edgeJitter;
        const mudSandMix =
          Math.sin(vz * 1.42 + vx * 1.18 + Math.cos(vx * 0.9 - vz * 0.7) * 1.1) * 0.45 +
          Math.cos(vz * 0.65 - vx * 0.95) * 0.35 +
          Math.sin(vz * 2.75 - vx * 2.15) * 0.2;
        if (dLayer < localBedHalfW + 0.12) {
          layer = 5; // organic multi-toned river pebbles & submerged stones
        } else if (dLayer < localBedHalfW + 0.62) {
          // Intricately damp wet-margin mosaic: soft dark wet earth, patchy silt, and embedded gravel
          layer = mudSandMix > 0.42 ? 1 : mudSandMix > -0.22 ? 8 : 6;
        } else if (dLayer < localDirtOuterW + 0.28) {
          layer = mudSandMix < -0.18 ? 8 : 6; // dark wet earth & damp riverbank margin meeting grass
        } else if (dLayer < localBankOuterW - 0.15 && Math.sin(vz * 0.72 + vx * 0.64) > 0.22) {
          layer = 4; // damp moss pockets along the shaded upper bank
        }
      }

      terrain.heights[idx] = Number(h.toFixed(3));
      terrain.layers[idx] = layer;
    }
  }

  // Register the live meandering woodland stream water body
  const gladeStream: WaterBodyConfig = {
    id: `glade-stream-${resolvedLevelId}`,
    name: 'Glade Brook',
    kind: 'stream',
    center: [9.5, 0],
    points: streamPoints,
    radiusX: 4.5,
    radiusZ: 24.5,
    width: 3.1,
    waterLevelOffset: streamWaterOffset,
    waterColor: '#4BA4B0',
    deepMurkColor: '#255D5B',
    opacity: 0.8,
    clarity: 0.93,
    murkiness: 0.07,
    foliageReflection: 0.98,
    surfaceReflection: 0.56,
    causticStrength: 0.96,
    fishSpecies: 'mixed',
    depth: 0.85,
    foamAmount: 0.22,
    waveSpeed: 0.62,
    windRipple: 0.48,
    flowSpeed: 0.85,
    flowAngleDeg: 175,
    bankSlope: 0.68,
    bankSmoothness: 0.78,
    shoreNoise: 0.64,
    swampMist: false,
  };
  terrain.waterBodies = [gladeStream];
  terrain.waterMakerConfig = {
    presetId: 'naturalBrook',
    defaultWidth: 3.6,
    depth: 0.34,
    lockDepth: true,
    waterLevelOffset: streamWaterOffset,
    autoHugGround: true,
    bankSlope: 0.76,
    bankBench: 0.6,
    bedRoughness: 0.45,
    edgeRoughness: 0.66,
    topRimSoil: 'grass',
    bankSoil: 'mud',
    bedSoil: 'pebbles',
    topRimAltitude: 0.3,
    bankTransitionAltitude: -0.14,
    layerContrast: 0.78,
    grassOverhangEnabled: true,
    bankStyle: 'wildDirt',
    bankTintColor: '#4B3626',
    bedTintColor: '#8E8472',
    shoreWetness: 1.15,
    shoreGravelMix: 0.96,
    rockMossLichen: 1.12,
    boulderWaterline: 1.15,
    surfaceStyle: 'rippling',
    waterColor: '#4BA4B0',
    deepColor: '#255D5B',
    clarity: 0.93,
    murkiness: 0.07,
    opacity: 0.8,
    foliageReflection: 0.98,
    surfaceReflection: 0.56,
    causticStrength: 0.96,
    foamAmount: 0.22,
    waveSpeed: 0.62,
    windRipple: 0.48,
    flowSpeed: 0.85,
    swampMist: false,
    fishSpecies: 'mixed',
    ecosystemProps: [
      { id: 'wprop-lilypads', kind: 'lilypads', enabled: false, density: 0.3 },
      { id: 'wprop-duckweed', kind: 'duckweed', enabled: false, density: 0.2 },
      { id: 'wprop-dragonflies', kind: 'dragonflies', enabled: true, density: 0.72 },
      { id: 'wprop-reeds', kind: 'reeds', enabled: true, density: 0.9 },
      { id: 'wprop-cattails', kind: 'cattails', enabled: true, density: 0.62 },
      { id: 'wprop-largeRocks', kind: 'largeRocks', enabled: true, density: 0.95 },
      { id: 'wprop-bankWeeds', kind: 'bankWeeds', enabled: true, density: 1.08 },
      { id: 'wprop-wildflowers', kind: 'wildflowers', enabled: true, density: 1.12 },
      { id: 'wprop-ferns', kind: 'ferns', enabled: true, density: 0.82 },
      { id: 'wprop-mossyLogs', kind: 'mossyLogs', enabled: false, density: 0 },
      { id: 'wprop-pebbles', kind: 'pebbles', enabled: true, density: 1.32 },
      { id: 'wprop-underwaterWeeds', kind: 'underwaterWeeds', enabled: true, density: 0.82 },
      { id: 'wprop-fish', kind: 'fish', enabled: true, density: 0.9 },
      { id: 'wprop-coral', kind: 'coral', enabled: false, density: 0.5 },
      { id: 'wprop-seaweed', kind: 'seaweed', enabled: false, density: 0.5 },
      { id: 'wprop-shells', kind: 'shells', enabled: false, density: 0.4 },
    ],
    includeOceanLife: false,
  };

  // Build curated storybook glade staging:
  // Center: Nigel's mossy cut log (left) + Tiny's flat-topped crossword boulder (right)
  // Backdrop: rooty Silvan oak semicircle framing the clearing with an open south camera sightline
  // Side: wet stream boulders, stepping stones, reeds, cattails, ferns & wildflower pockets
  const scatter: ScatterItem[] = [
    // --- HERO CENTER STAGE ---
    // Nigel's fallen mossy Silvan oak log (left-center, angled gently toward Tiny's rock)
    {
      id: 'glade-hero-log',
      kind: 'oak',
      x: -2.6,
      z: -0.35,
      size: 0.92,
      rotation: 0.36,
      silvanSeed: 48271,
      silvanMoss: 0.86,
      silvanRootFlare: 1.35,
      silvanLogSlice: {
        enabled: true,
        cutStartT: 0.08,
        cutEndT: 0.64,
        layHorizontal: true,
        rollDeg: 0,
        hollowness: 0.16,
        wallThickness: 0.28,
        endFlare: 0.22,
        endSplits: 0.34,
        stubLength: 0.28,
        mossAmount: 0.82,
        splitSeed: 14,
      },
    },
    // Tiny's mossy flat-topped crossword & tea boulder (right-center across the desire-path)
    {
      id: 'glade-hero-rock',
      kind: 'rock',
      rockClass: 'boulder',
      rockShape: 'slab',
      rockPattern: 'mossyCracks',
      rockPrimaryColor: '#8B8D82',
      rockSecondaryColor: '#66735B',
      rockPatternNoise: 0.55,
      rockShapeVariation: 0.32,
      x: 2.75,
      z: 0.25,
      size: 1.12,
      rotation: -0.42,
    },

    // --- ROOTY SILVAN OAK BACKDROP (semicircle behind stage, open south lens) ---
    { id: 'glade-oak-nw1', kind: 'oak', x: -11.8, z: -6.2, size: 1.18, rotation: 0.72, silvanSeed: 48271, silvanRootFlare: 1.56, silvanMoss: 0.82 },
    { id: 'glade-oak-nw2', kind: 'oak', x: -7.8, z: -11.2, size: 1.32, rotation: 2.15, silvanSeed: 19374, silvanRootFlare: 1.62, silvanMoss: 0.78 },
    { id: 'glade-oak-n1', kind: 'oak', x: -1.4, z: -13.6, size: 1.38, rotation: 1.24, silvanSeed: 73109, silvanRootFlare: 1.58, silvanMoss: 0.84 },
    { id: 'glade-oak-ne1', kind: 'oak', x: 5.2, z: -12.4, size: 1.22, rotation: 3.05, silvanSeed: 48271, silvanRootFlare: 1.52, silvanMoss: 0.76 },
    { id: 'glade-oak-w1', kind: 'oak', x: -14.2, z: 0.8, size: 1.24, rotation: 4.18, silvanSeed: 19374, silvanRootFlare: 1.58, silvanMoss: 0.82 },
    { id: 'glade-oak-w2', kind: 'oak', x: -16.8, z: -9.8, size: 1.36, rotation: 5.02, silvanSeed: 73109, silvanRootFlare: 1.55, silvanMoss: 0.80 },
    { id: 'glade-oak-n2', kind: 'oak', x: -4.8, z: -19.2, size: 1.44, rotation: 0.35, silvanSeed: 19374, silvanRootFlare: 1.60, silvanMoss: 0.80 },
    { id: 'glade-oak-n3', kind: 'oak', x: 2.6, z: -20.5, size: 1.40, rotation: 2.75, silvanSeed: 48271, silvanRootFlare: 1.58, silvanMoss: 0.82 },
    // Far bank oaks across the stream on the right side
    { id: 'glade-oak-e1', kind: 'oak', x: 15.8, z: -9.4, size: 1.28, rotation: 1.88, silvanSeed: 73109, silvanRootFlare: 1.56, silvanMoss: 0.84 },
    { id: 'glade-oak-e2', kind: 'oak', x: 14.4, z: -0.6, size: 1.22, rotation: 3.92, silvanSeed: 48271, silvanRootFlare: 1.52, silvanMoss: 0.80 },
    { id: 'glade-oak-e3', kind: 'oak', x: 16.2, z: 8.6, size: 1.18, rotation: 0.94, silvanSeed: 19374, silvanRootFlare: 1.50, silvanMoss: 0.78 },
    // Outer front-left framing oak (keeps central south camera corridor open)
    { id: 'glade-oak-sw', kind: 'oak', x: -13.6, z: 8.4, size: 1.12, rotation: 2.42, silvanSeed: 73109, silvanRootFlare: 1.48, silvanMoss: 0.78 },

    // --- STREAM BOULDERS, STEPPING STONES & FIELD STONES ---
    { id: 'glade-srock-1', kind: 'rock', rockClass: 'rock', rockShape: 'cobble', rockPattern: 'mossyCracks', rockPrimaryColor: '#7C8279', rockSecondaryColor: '#5C6C54', x: 7.1, z: -5.4, size: 0.72, rotation: 0.5 },
    { id: 'glade-srock-2', kind: 'rock', rockClass: 'rock', rockShape: 'cobble', rockPattern: 'speckled', rockPrimaryColor: '#8A867A', rockSecondaryColor: '#676E5A', x: 10.1, z: -3.2, size: 0.86, rotation: 1.9 },
    { id: 'glade-srock-3', kind: 'rock', rockClass: 'boulder', rockShape: 'cobble', rockPattern: 'mossyCracks', rockPrimaryColor: '#787E76', rockSecondaryColor: '#5A6B50', x: 10.3, z: 4.1, size: 0.94, rotation: 2.8 },
    { id: 'glade-srock-4', kind: 'rock', rockClass: 'rock', rockShape: 'cobble', rockPattern: 'speckled', rockPrimaryColor: '#858278', rockSecondaryColor: '#5F6C56', x: 6.9, z: 5.2, size: 0.66, rotation: 0.9 },
    { id: 'glade-srock-5', kind: 'rock', rockClass: 'rock', rockShape: 'slab', rockPattern: 'mossyCracks', rockPrimaryColor: '#8A8C82', rockSecondaryColor: '#647258', x: 7.4, z: 10.8, size: 0.78, rotation: 1.2 },
    // Gentle stepping stones across the shallow brook bend
    { id: 'glade-step-1', kind: 'rock', rockClass: 'rock', rockShape: 'slab', rockPattern: 'speckled', rockPrimaryColor: '#919084', rockSecondaryColor: '#6C7362', x: 7.9, z: 2.1, size: 0.62, rotation: 0.25 },
    { id: 'glade-step-2', kind: 'rock', rockClass: 'rock', rockShape: 'slab', rockPattern: 'speckled', rockPrimaryColor: '#8E8E82', rockSecondaryColor: '#6A7160', x: 8.85, z: 1.85, size: 0.58, rotation: 1.15 },
    { id: 'glade-step-3', kind: 'rock', rockClass: 'rock', rockShape: 'slab', rockPattern: 'speckled', rockPrimaryColor: '#8B8B80', rockSecondaryColor: '#656E5D', x: 9.75, z: 2.25, size: 0.60, rotation: 2.4 },
    // Accent stones grounding Tiny's rock & Nigel's log
    { id: 'glade-accent-r1', kind: 'rock', rockClass: 'rock', rockShape: 'cobble', rockPattern: 'mossyCracks', x: 3.9, z: -0.7, size: 0.42, rotation: 0.8 },
    { id: 'glade-accent-r2', kind: 'rock', rockClass: 'rock', rockShape: 'cobble', rockPattern: 'mossyCracks', x: -4.2, z: -1.4, size: 0.46, rotation: 2.1 },

    // --- CATTAILS & REEDS ALONG STREAM EDGES ---
    { id: 'glade-cattail-1', kind: 'cattail', x: 9.9, z: -8.6, size: 1.05, rotation: 0.4 },
    { id: 'glade-cattail-2', kind: 'cattail', x: 7.3, z: -2.9, size: 0.96, rotation: 1.6 },
    { id: 'glade-cattail-3', kind: 'cattail', x: 10.2, z: 6.4, size: 1.10, rotation: 2.5 },
    { id: 'glade-cattail-4', kind: 'cattail', x: 7.6, z: 8.2, size: 0.94, rotation: 0.8 },
    { id: 'glade-reed-1', kind: 'reed', x: 7.4, z: -7.1, size: 1.08, rotation: 1.1 },
    { id: 'glade-reed-2', kind: 'reed', x: 9.8, z: -1.8, size: 0.96, rotation: 2.3 },
    { id: 'glade-reed-3', kind: 'reed', x: 7.1, z: 3.8, size: 1.02, rotation: 3.1 },
    { id: 'glade-reed-4', kind: 'reed', x: 10.5, z: 9.4, size: 1.12, rotation: 0.5 },
  ];

  // Woodland ferns tucked gently around tree roots, log ends, Tiny's rock, and stream banks
  const fernSpots: [number, number, number][] = [
    [-4.3, -0.9, 0.92], [-4.1, 0.7, 0.78], [-1.1, -1.7, 0.72],
    [3.8, -0.4, 0.86], [3.5, 1.3, 0.76], [1.9, -1.6, 0.68],
    [-10.1, -5.6, 1.18], [-6.8, -9.8, 1.24], [-1.8, -11.9, 1.16],
    [4.4, -10.8, 1.12], [-12.4, 0.4, 1.22], [-10.8, 6.2, 1.06],
    [6.6, -4.6, 0.96], [10.9, -3.9, 1.04], [11.2, 3.2, 1.08],
    [6.4, 6.1, 0.92], [13.2, -1.4, 1.16], [12.9, 7.2, 1.08],
    [-7.8, -4.2, 0.95], [1.2, -7.8, 0.88], [-3.8, -8.2, 1.02],
  ];
  fernSpots.forEach(([x, z, size], i) => {
    scatter.push({
      id: `glade-fern-${i}`,
      kind: 'fern',
      x,
      z,
      size,
      rotation: (i * 2.39996) % (Math.PI * 2),
    });
  });

  // Scattered storybook wildflowers & tiny mushrooms framing the edges (open center stage!)
  const flowerSpots: [number, number, number][] = [
    [-5.1, -2.4, 0.9], [-6.2, 1.9, 0.95], [-3.4, -3.8, 0.85],
    [0.8, -3.9, 0.9], [4.5, -2.8, 0.96], [5.1, 2.8, 0.88],
    [-0.9, 4.1, 0.82], [-5.2, 4.6, 0.92], [2.4, 4.4, 0.84],
    [-8.4, -7.5, 1.05], [3.1, -8.9, 1.0], [11.9, -6.2, 1.0],
    [12.1, 0.9, 0.92], [11.8, 6.5, 0.98], [-9.6, 3.6, 0.94],
  ];
  flowerSpots.forEach(([x, z, size], i) => {
    scatter.push({
      id: `glade-flower-${i}`,
      kind: 'flower',
      x,
      z,
      size,
      rotation: (i * 1.61803 * Math.PI) % (Math.PI * 2),
    });
  });

  const mushroomSpots: [number, number, number][] = [
    [-4.6, -1.2, 0.92], [3.4, -1.3, 0.86], [-10.6, -6.8, 1.04],
    [-7.1, -10.4, 0.98], [13.5, -0.2, 1.02], [-12.8, 1.4, 0.96],
  ];
  mushroomSpots.forEach(([x, z, size], i) => {
    scatter.push({
      id: `glade-shroom-${i}`,
      kind: 'mushroom',
      mushroomCluster: true,
      x,
      z,
      size,
      rotation: (i * 1.9) % (Math.PI * 2),
    });
  });

  terrain.scatter = scatter;
  terrain.revision = (terrain.revision ?? 1) + 1;

  // Rooty Gruffalo-style Silvan Oak canopy configuration driving every oak & Nigel's cut log
  const baseCanopy =
    buildCanopyConfigFromUserDefaults(undefined, { forceEnable: true, ignoreAutoApplyFlag: true }) ??
    createDefaultCanopyConfig({ treeType: 'oak', seed: 48271 });
  const gladeCanopyConfig = {
    ...baseCanopy,
    enabled: true,
    targetTrees: 'oak' as const,
    treeGeneratorMode: 'silvanOak' as const,
    treeType: 'oak' as const,
    seed: 48271,
    treeScale: 1.02,
    barkColor: '#8F513D',
    foliageBaseColor: '#486E34',
    silvanOak: {
      presetId: 'fangorn' as const,
      season: 'fangorn' as const,
      barkStyle: 'gruffalo' as const,
      barkColor: '#8F513D',
      age: 1.18,
      gnarl: 1.06,
      twist: 1.22,
      rootFlare: 1.52,
      spread: 1.22,
      droop: 0.30,
      boughCount: 6,
      deadwood: 0.36,
      leafDensity: 1.08,
      leafSize: 1.04,
      moss: 0.80,
      wind: 0.55,
    },
  };

  const level: GameLevel = {
    id: resolvedLevelId,
    name: 'Movie Set',
    style: 'openWorld',
    environmentType: 'openWorld',
    visualStyle: 'painterlyPBR',
    biome: 'forest',
    sky: 'golden',
    sunAngle: 38,
    timeOfDay: 15.6,
    autoCycleTime: false,
    autoCycleSeasons: false,
    fog: 0.11,
    cloudDensity: 0.28,
    cloudOpacity: 0.45,
    volumetricFogEnabled: false,
    godRaysEnabled: true,
    atmosphericDust: 0.22,
    hasStart: true,
    hasPortal: false,
    completeCondition: 'reachPortal',
    requiredCount: 0,
    objectives: [],
    entities: [],
    promotedVillagePieces: [],
    terrain,
    grass: {
      enabled: true,
      quality: 'ultra',
      viewDistance: 68,
      bladeHeight: 0.28,
      bladeWidth: 0.028,
      windWaveStrength: 0.85,
      tipGlow: 0.55,
      interactiveParting: true,
    },
    audio: {
      mood: 'adventure',
      coin: 'coin',
      hit: 'hit',
      door: 'creak',
      portal: 'chime',
      jump: 'jump',
      step: 'step',
    },
    weather: 'none',
    vistaPreset: 'none',
    vistaDensity: 0,
    vistaTreeDensity: 0,
    vistaItems: [],
    canopyEngine: gladeCanopyConfig,
    wind: 0.22,
    canSwim: true,
    notes: 'Storybook forest glade with Nigel’s mossy log, Tiny’s crossword rock, rooty Silvan oaks, and a winding side brook.',
    startPoint: { x: 0.5, y: 0.51 },
  };

  return { worldMap, level };
}

/**
 * Clean default Story Mode stage: flat clearing with a natural 3D grass cover
 * growing directly over rich textured dirt — no logs, rocks, trees, water, or props.
 */
export function buildGrassyDirtStageWorldMapAndLevel(levelId?: string): {
  worldMap: WorldMapData;
  level: GameLevel;
} {
  const resolvedLevelId = levelId ?? uid();
  const worldMap = createEmptyWorldMap();
  const wmSize = worldMap.gridSize;
  const wmWidth = wmSize + 1;
  const wmRadius = getWorldMapRadius(worldMap);
  const wmStep = (2 * wmRadius) / wmSize;
  const stageRadius = MOVIE_SET_GLADE_RADIUS * 2; // 2x larger island (~68m radius, ~136m across)
  // Smooth, organic, imperfect island coastline (gentle lobes & coves — no sharp corners or blocky steps)
  const organicEdgeRadius = (angle: number) =>
    stageRadius +
    5.6 * Math.sin(angle * 2 + 0.65) +
    4.0 * Math.cos(angle * 3 - 0.9) +
    2.1 * Math.sin(angle * 5 + 1.4) +
    1.0 * Math.cos(angle * 7 - 0.35);

  for (let row = 0; row <= wmSize; row++) {
    const wz = -wmRadius + row * wmStep;
    if (Math.abs(wz) > stageRadius + 22) continue;
    const rowOff = row * wmWidth;
    for (let col = 0; col <= wmSize; col++) {
      const wx = -wmRadius + col * wmStep;
      if (Math.abs(wx) > stageRadius + 22) continue;
      const dist = Math.hypot(wx, wz);
      const angle = Math.atan2(wz, wx);
      if (dist <= organicEdgeRadius(angle) + 3.5) {
        const idx = rowOff + col;
        worldMap.landMask[idx] = 1;
        worldMap.regionGrid[idx] = 1;
      }
    }
  }

  worldMap.regions = [
    {
      id: `region-${resolvedLevelId}`,
      code: 1,
      name: 'Story Stage',
      colorHex: LAND_REGION_PALETTE[0],
      levelId: resolvedLevelId,
      origin: [0, 0],
    },
  ];
  worldMap.revision = 2;

  const terrain = createScratchOceanTerrain();
  const tSize = terrain.size;
  const tWidth = tSize + 1;
  const tRadius = getTerrainRadius(terrain);
  const tStep = (2 * tRadius) / tSize;
  const cellCount = tWidth * tWidth;
  const grassUnderlayerGrid = new Array<number>(cellCount).fill(0);

  // Sculpt directly at full terrain vertex resolution with a smooth coastal slope so the
  // shoreline contours organically into the water with zero grid stair-stepping.
  const shoreInnerMargin = 4.5;
  const shoreOuterMargin = 4.2;

  for (let row = 0; row <= tSize; row++) {
    const vz = -tRadius + row * tStep;
    const rowOff = row * tWidth;
    for (let col = 0; col <= tSize; col++) {
      const vx = -tRadius + col * tStep;
      const idx = rowOff + col;
      const dist = Math.hypot(vx, vz);
      const angle = Math.atan2(vz, vx);
      const edgeR = organicEdgeRadius(angle);

      // Soft organic micro-variation along the coastal slope so it feels hand-shaped
      const microWobble =
        0.55 * Math.sin(vx * 0.14 + vz * 0.11) +
        0.35 * Math.cos(vx * 0.23 - vz * 0.19);
      const innerR = edgeR - shoreInnerMargin + microWobble;
      const outerR = edgeR + shoreOuterMargin + microWobble;

      if (dist <= innerR) {
        terrain.heights[idx] = IslandTerrain.baseTop;
        terrain.layers[idx] = 0;
      } else if (dist < outerR) {
        const t = (dist - innerR) / Math.max(0.01, outerR - innerR);
        // Smoothstep S-curve from flat meadow top down into sea floor
        const sm = t * t * (3 - 2 * t);
        const h = IslandTerrain.baseTop + (IslandTerrain.seaFloor - IslandTerrain.baseTop) * sm;
        terrain.heights[idx] = Number(h.toFixed(3));
        terrain.layers[idx] = h > IslandTerrain.waterLevel + 0.25 ? 0 : 1;
      } else {
        terrain.heights[idx] = IslandTerrain.seaFloor;
        terrain.layers[idx] = 1;
      }
    }
  }

  terrain.grassUnderlayerGrid = grassUnderlayerGrid;
  terrain.scatter = [];
  terrain.waterBodies = [];
  terrain.caves = [];
  terrain.roads = [];
  terrain.paintedRoadStrokes = [];
  terrain.paintedWaterStrokes = [];
  terrain.revision = 2;

  const level: GameLevel = {
    id: resolvedLevelId,
    name: 'New Story Stage',
    style: 'openWorld',
    environmentType: 'openWorld',
    visualStyle: 'painterlyPBR',
    biome: 'meadow',
    sky: 'golden',
    sunAngle: 40,
    timeOfDay: 14.5,
    autoCycleTime: false,
    autoCycleSeasons: false,
    fog: 0.06,
    cloudDensity: 0.22,
    cloudOpacity: 0.4,
    volumetricFogEnabled: false,
    godRaysEnabled: false,
    atmosphericDust: 0,
    hasStart: true,
    hasPortal: false,
    completeCondition: 'reachPortal',
    requiredCount: 0,
    objectives: [],
    entities: [],
    promotedVillagePieces: [],
    terrain,
    grass: {
      enabled: true,
      quality: 'ultra',
      grassCoverage: 1.25,
      underlayerCoverage: 0,
      viewDistance: 92,
      bladeHeight: 0.28,
      bladeWidth: 0.028,
      windWaveStrength: 0.85,
      tipGlow: 0.55,
      interactiveParting: true,
    },
    audio: {
      mood: 'calm',
      coin: 'coin',
      hit: 'hit',
      door: 'creak',
      portal: 'chime',
      jump: 'jump',
      step: 'step',
    },
    weather: 'none',
    vistaPreset: 'none',
    vistaDensity: 0,
    vistaTreeDensity: 0,
    vistaItems: [],
    wind: 0.2,
    canSwim: true,
    notes: 'Clean story stage with grass cover over textured dirt.',
    startPoint: { x: 0.5, y: 0.68 },
  };

  return { worldMap, level };
}

/**
 * Returns true if the level is an open-world level that already has a sculpted/painted landmass.
 */
export function hasOpenWorldLandMass(
  level: GameLevel | null | undefined,
  worldMap?: WorldMapData | null
): boolean {
  if (!level) return false;
  const env = level.environmentType ?? 'openWorld';
  if (env !== 'openWorld') return false;
  if (worldMap && worldMap.regions.length > 0) {
    let landCount = 0;
    for (let i = 0; i < worldMap.landMask.length; i++) {
      if (worldMap.landMask[i] === 1) {
        landCount++;
        if (landCount >= 4) return true;
      }
    }
  }
  const heights = level.terrain?.heights;
  if (heights && heights.length > 0) {
    let aboveWater = 0;
    for (let i = 0; i < heights.length; i++) {
      if (heights[i] > IslandTerrain.waterLevel + 0.1) {
        aboveWater++;
        if (aboveWater >= 4) return true;
      }
    }
  }
  return false;
}

/**
 * Checks whether a project is ready to open directly into 3D Shape Your Land
 * (e.g., the single-land Movie Set open-world preset).
 */
export function getInitialOpenWorldLandScope(
  project: GameProject | null | undefined
): { ready: boolean; levelId: string | null; regionCode: number | null } {
  const firstLevel = project?.levels?.[0];
  if (!project || !firstLevel) return { ready: false, levelId: null, regionCode: null };
  const env = firstLevel.environmentType ?? 'openWorld';
  if (env !== 'openWorld') {
    return { ready: true, levelId: firstLevel.id, regionCode: null };
  }
  const wm = project.worldMap;
  if (
    wm &&
    wm.regions.length === 1 &&
    wm.regions[0].levelId === firstLevel.id &&
    hasOpenWorldLandMass(firstLevel, wm)
  ) {
    return {
      ready: true,
      levelId: firstLevel.id,
      regionCode: wm.regions[0].code,
    };
  }
  return { ready: false, levelId: null, regionCode: null };
}

