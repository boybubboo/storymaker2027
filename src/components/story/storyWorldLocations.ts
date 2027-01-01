import type {
  GameLevel,
  TerrainData,
  WorldLandRegion,
  WorldMapData,
} from '../../types/maker';
import type {
  StorySceneItem,
  StorySceneState,
  StoryWorldCut,
  StoryWorldLocation,
} from '../../types/story';
import {
  IslandTerrain,
  createDefaultMountainConfig,
  getTerrainRadius,
  sampleTerrainHeight,
} from '../../utils/terrain';
import {
  WORLD_MAP_GRID_SIZE,
  buildMovieSetWorldMapAndLevel,
  createEmptyWorldMap,
  createLandLevelFromTemplate,
  createScratchOceanTerrain,
  getWorldMapRadius,
  syncLevelTerrainWithWorldMap,
} from '../../utils/world/worldMap';

export const STORY_WORLD_ACCENTS = [
  '#5A8770', // Forest Glade Moss
  '#6398B5', // Woodland Stream Blue
  '#DEC37E', // Meadow Sun Gold
  '#8E7EB0', // Bear Cave Violet
  '#C67D63', // Autumn Ridge Terracotta
  '#7FA992', // Mist Clearing Sage
] as const;

export const WORLD_EXTENT_PRESETS = [
  { id: 'glade', label: '160m Glade', radius: 160, desc: '320m x 320m' },
  { id: 'meadow', label: '240m Meadow', radius: 240, desc: '480m x 480m' },
  { id: 'woods', label: '400m Deep Woods', radius: 400, desc: '800m x 800m' },
  { id: 'valley', label: '640m Vista', radius: 640, desc: '1280m x 1280m' },
] as const;

export type StoryWorldTemplateId =
  | 'island'
  | 'twoBanks'
  | 'meadowClear'
  | 'emptyOcean'
  | 'nigelGlade';

export function pickNextWorldAccent(existingWorlds: readonly StoryWorldLocation[]): string {
  const used = new Set(existingWorlds.map((w) => w.accentColor));
  const free = STORY_WORLD_ACCENTS.find((c) => !used.has(c));
  if (free) return free;
  return STORY_WORLD_ACCENTS[existingWorlds.length % STORY_WORLD_ACCENTS.length];
}

export function getPrimaryWorldId(sceneState?: Pick<StorySceneState, 'storyWorlds'> | null): string | undefined {
  return sceneState?.storyWorlds?.[0]?.id;
}

export function getActiveWorldId(
  sceneState?: Pick<StorySceneState, 'storyWorlds' | 'activeStoryWorldId'> | null
): string | undefined {
  const worlds = sceneState?.storyWorlds;
  if (!worlds || worlds.length === 0) return sceneState?.activeStoryWorldId;
  if (sceneState?.activeStoryWorldId && worlds.some((w) => w.id === sceneState.activeStoryWorldId)) {
    return sceneState.activeStoryWorldId;
  }
  return worlds[0]?.id;
}

export function doesBelongToWorld(
  itemWorldId: string | undefined,
  targetWorldId: string | undefined,
  primaryWorldId: string | undefined
): boolean {
  if (!targetWorldId) return true;
  if (!itemWorldId) {
    return !primaryWorldId || targetWorldId === primaryWorldId;
  }
  return itemWorldId === targetWorldId;
}

export function doesSceneItemAppearInWorld(
  item: Pick<StorySceneItem, 'kind' | 'worldId'>,
  targetWorldId: string | undefined,
  primaryWorldId: string | undefined
): boolean {
  if (item.kind === 'character') return true;
  return doesBelongToWorld(item.worldId, targetWorldId, primaryWorldId);
}

export function resolveWorldCutAtTime(
  worldCuts: readonly StoryWorldCut[] | undefined,
  worlds: readonly StoryWorldLocation[] | undefined,
  timeNorm: number,
  fallbackWorldId?: string
): { worldId: string | undefined; cut?: StoryWorldCut } {
  const validWorlds = worlds ?? [];
  const defaultId = validWorlds[0]?.id ?? fallbackWorldId;
  if (!worldCuts || worldCuts.length === 0 || validWorlds.length <= 1) {
    return { worldId: defaultId, cut: undefined };
  }
  const validIds = new Set(validWorlds.map((w) => w.id));
  const sorted = [...worldCuts]
    .filter((c) => validIds.has(c.worldId))
    .sort((a, b) => a.time - b.time);
  if (sorted.length === 0) return { worldId: defaultId, cut: undefined };

  const t = Math.max(0, Math.min(1, timeNorm));
  let chosenId = defaultId;
  let chosenCut: StoryWorldCut | undefined = undefined;
  for (let i = 0; i < sorted.length; i++) {
    if (sorted[i].time <= t + 1e-4) {
      chosenId = sorted[i].worldId;
      chosenCut = sorted[i];
    } else {
      break;
    }
  }
  return { worldId: chosenId, cut: chosenCut };
}

export function resolveWorldIdAtTime(
  worldCuts: readonly StoryWorldCut[] | undefined,
  worlds: readonly StoryWorldLocation[] | undefined,
  timeNorm: number,
  fallbackWorldId?: string
): string | undefined {
  return resolveWorldCutAtTime(worldCuts, worlds, timeNorm, fallbackWorldId).worldId;
}

export function countLandCells(worldMap?: Pick<WorldMapData, 'landMask'> | null): number {
  if (!worldMap?.landMask) return 0;
  let count = 0;
  for (let i = 0; i < worldMap.landMask.length; i++) {
    if (worldMap.landMask[i] === 1) count += 1;
  }
  return count;
}

export function createStoryWorldMapShell(
  worldRadius: number,
  name: string,
  levelId: string,
  accentColor: string = STORY_WORLD_ACCENTS[0]
): WorldMapData {
  const base = createEmptyWorldMap();
  const safeRadius = Math.max(IslandTerrain.radius, worldRadius);
  const region: WorldLandRegion = {
    id: `region-${levelId}`,
    code: 1,
    name: name || 'Setting',
    colorHex: accentColor,
    levelId,
    origin: [0, 0],
    worldRadius: safeRadius,
  };
  return {
    ...base,
    worldRadius: safeRadius,
    regions: [region],
  };
}

export function buildStoryWorldTemplateMap(
  templateId: StoryWorldTemplateId,
  worldRadius: number,
  name: string,
  levelId: string,
  accentColor: string = STORY_WORLD_ACCENTS[0]
): WorldMapData {
  const shell = createStoryWorldMapShell(worldRadius, name, levelId, accentColor);
  if (templateId === 'emptyOcean') {
    return shell;
  }
  if (templateId === 'nigelGlade') {
    const movieSet = buildMovieSetWorldMapAndLevel(levelId);
    const safeRadius = Math.max(IslandTerrain.radius, worldRadius);
    return {
      ...movieSet.worldMap,
      worldRadius: safeRadius,
      regions: [
        {
          id: `region-${levelId}`,
          code: 1,
          name: name || "Nigel's Glade",
          colorHex: accentColor,
          levelId,
          origin: [0, 0],
          worldRadius: safeRadius,
        },
      ],
      revision: (movieSet.worldMap.revision ?? 1) + 1,
    };
  }
  const safeRadius = shell.worldRadius ?? Math.max(IslandTerrain.radius, worldRadius);
  const size = shell.gridSize;
  const width = size + 1;
  const step = (2 * safeRadius) / size;
  const landMask = [...shell.landMask];
  const regionGrid = [...shell.regionGrid];

  for (let row = 0; row <= size; row++) {
    const z = -safeRadius + row * step;
    const rowOff = row * width;
    for (let col = 0; col <= size; col++) {
      const x = -safeRadius + col * step;
      const idx = rowOff + col;
      const dist = Math.hypot(x, z);
      const angle = Math.atan2(z, x);
      let isLand = false;

      if (templateId === 'island') {
        const wobble =
          1 + 0.08 * Math.sin(angle * 3 + 0.4) + 0.05 * Math.cos(angle * 5 - 0.7);
        isLand = dist <= safeRadius * 0.56 * wobble;
      } else if (templateId === 'meadowClear') {
        const wobble =
          1 + 0.07 * Math.cos(angle * 4 + 0.2) + 0.04 * Math.sin(angle * 7);
        isLand = dist <= safeRadius * 0.78 * wobble;
      } else if (templateId === 'twoBanks') {
        const outerLimit =
          safeRadius * (0.76 + 0.05 * Math.sin(angle * 4 + 0.9));
        const streamCenterX =
          safeRadius * 0.14 * Math.sin((z / Math.max(1, safeRadius)) * Math.PI * 1.45);
        const streamHalfWidth = Math.max(14, safeRadius * 0.09);
        isLand = dist <= outerLimit && Math.abs(x - streamCenterX) > streamHalfWidth;
      }

      if (isLand) {
        landMask[idx] = 1;
        regionGrid[idx] = 1;
      }
    }
  }

  return {
    ...shell,
    landMask,
    regionGrid,
    revision: 2,
  };
}

export function rescaleStoryWorldMap(
  source: WorldMapData,
  nextRadius: number,
  name: string,
  levelId: string,
  accentColor: string = STORY_WORLD_ACCENTS[0]
): WorldMapData {
  const safeRadius = Math.max(IslandTerrain.radius, nextRadius);
  const oldRadius = getWorldMapRadius(source);
  const size = source.gridSize || WORLD_MAP_GRID_SIZE;
  const width = size + 1;
  const nextLand = new Array<number>(width * width).fill(0);
  const nextReg = new Array<number>(width * width).fill(0);
  const nextStep = (2 * safeRadius) / size;

  for (let row = 0; row <= size; row++) {
    const wz = -safeRadius + row * nextStep;
    if (Math.abs(wz) > oldRadius + 0.01) continue;
    const oldRow = Math.max(
      0,
      Math.min(size, Math.round(((wz + oldRadius) / (2 * oldRadius)) * size))
    );
    for (let col = 0; col <= size; col++) {
      const wx = -safeRadius + col * nextStep;
      if (Math.abs(wx) > oldRadius + 0.01) continue;
      const oldCol = Math.max(
        0,
        Math.min(size, Math.round(((wx + oldRadius) / (2 * oldRadius)) * size))
      );
      const oldIdx = oldRow * width + oldCol;
      if (source.landMask[oldIdx] === 1) {
        const dstIdx = row * width + col;
        nextLand[dstIdx] = 1;
        nextReg[dstIdx] = 1;
      }
    }
  }

  return {
    gridSize: size,
    worldRadius: safeRadius,
    landMask: nextLand,
    regionGrid: nextReg,
    regions: [
      {
        id: `region-${levelId}`,
        code: 1,
        name: name || 'Setting',
        colorHex: accentColor,
        levelId,
        origin: [0, 0],
        worldRadius: safeRadius,
      },
    ],
    revision: (source.revision ?? 1) + 1,
  };
}

export function deriveWorldMapFromLevel(
  level: GameLevel | null | undefined,
  existingWorldMap: WorldMapData | null | undefined,
  targetRadius: number,
  name: string,
  accentColor: string = STORY_WORLD_ACCENTS[0]
): WorldMapData {
  const safeRadius = Math.max(IslandTerrain.radius, targetRadius);
  const levelId = level?.id ?? 'story_level';

  if (existingWorldMap && countLandCells(existingWorldMap) > 0) {
    // If existingWorldMap comes from an older multi-region map (640m) and level belongs to a region with offset,
    // extract around that region's origin so it centers neatly in Story World Creator.
    const matchedReg = existingWorldMap.regions?.find((r) => r.levelId === levelId);
    const ox = matchedReg?.origin?.[0] ?? 0;
    const oz = matchedReg?.origin?.[1] ?? 0;
    const size = existingWorldMap.gridSize || WORLD_MAP_GRID_SIZE;
    const width = size + 1;
    const oldRadius = getWorldMapRadius(existingWorldMap);
    const step = (2 * safeRadius) / size;
    const landMask = new Array<number>(width * width).fill(0);
    const regionGrid = new Array<number>(width * width).fill(0);

    for (let row = 0; row <= size; row++) {
      const wz = oz + (-safeRadius + row * step);
      if (Math.abs(wz) > oldRadius + 0.01) continue;
      const oldRow = Math.max(
        0,
        Math.min(size, Math.round(((wz + oldRadius) / (2 * oldRadius)) * size))
      );
      for (let col = 0; col <= size; col++) {
        const wx = ox + (-safeRadius + col * step);
        if (Math.abs(wx) > oldRadius + 0.01) continue;
        const oldCol = Math.max(
          0,
          Math.min(size, Math.round(((wx + oldRadius) / (2 * oldRadius)) * size))
        );
        const oldIdx = oldRow * width + oldCol;
        const hasCell = existingWorldMap.landMask[oldIdx] === 1;
        const regMatches =
          !matchedReg ||
          existingWorldMap.regions.length <= 1 ||
          (existingWorldMap.regionGrid[oldIdx] ?? 0) === matchedReg.code ||
          (existingWorldMap.regionGrid[oldIdx] ?? 0) === 0;
        if (hasCell && regMatches) {
          const dstIdx = row * width + col;
          landMask[dstIdx] = 1;
          regionGrid[dstIdx] = 1;
        }
      }
    }

    if (landMask.some((v) => v === 1)) {
      return {
        gridSize: size,
        worldRadius: safeRadius,
        landMask,
        regionGrid,
        regions: [
          {
            id: `region-${levelId}`,
            code: 1,
            name: name || level?.name || 'Setting',
            colorHex: accentColor,
            levelId,
            origin: [0, 0],
            worldRadius: safeRadius,
          },
        ],
        revision: (existingWorldMap.revision ?? 1) + 1,
      };
    }
  }

  // Fallback: sample land directly from the level's 3D terrain heights
  const terrain = level?.terrain;
  const shell = createStoryWorldMapShell(safeRadius, name, levelId, accentColor);
  if (!terrain || !terrain.heights?.length) {
    return shell;
  }

  const size = shell.gridSize;
  const width = size + 1;
  const tSize = terrain.size;
  const tWidth = tSize + 1;
  const tRadius = getTerrainRadius(terrain);
  const step = (2 * safeRadius) / size;
  const landMask = [...shell.landMask];
  const regionGrid = [...shell.regionGrid];
  let anyLand = false;

  for (let row = 0; row <= size; row++) {
    const wz = -safeRadius + row * step;
    if (Math.abs(wz) > tRadius + 0.01) continue;
    const tRow = Math.max(
      0,
      Math.min(tSize, Math.round(((wz + tRadius) / (2 * tRadius)) * tSize))
    );
    for (let col = 0; col <= size; col++) {
      const wx = -safeRadius + col * step;
      if (Math.abs(wx) > tRadius + 0.01) continue;
      const tCol = Math.max(
        0,
        Math.min(tSize, Math.round(((wx + tRadius) / (2 * tRadius)) * tSize))
      );
      if ((terrain.heights[tRow * tWidth + tCol] ?? IslandTerrain.seaFloor) > IslandTerrain.waterLevel - 0.15) {
        const idx = row * width + col;
        landMask[idx] = 1;
        regionGrid[idx] = 1;
        anyLand = true;
      }
    }
  }

  return {
    ...shell,
    landMask,
    regionGrid,
    revision: anyLand ? 2 : 1,
  };
}

export function compileWorldMapIntoLevel(
  existingLevel: GameLevel | null | undefined,
  levelId: string,
  name: string,
  worldMap: WorldMapData,
  worldRadius: number
): GameLevel {
  const safeRadius = Math.max(IslandTerrain.radius, worldRadius);
  const baseTerrain: TerrainData = existingLevel?.terrain
    ? { ...existingLevel.terrain, worldRadius: safeRadius }
    : { ...createScratchOceanTerrain(), worldRadius: safeRadius };
  const singleRegionMap: WorldMapData = {
    ...worldMap,
    worldRadius: safeRadius,
    regions: [
      {
        id: `region-${levelId}`,
        code: 1,
        name: name || 'Setting',
        colorHex: STORY_WORLD_ACCENTS[0],
        levelId,
        origin: [0, 0],
        worldRadius: safeRadius,
      },
    ],
  };

  const syncedTerrain = syncLevelTerrainWithWorldMap(
    { ...baseTerrain, worldRadius: safeRadius },
    singleRegionMap,
    1,
    [0, 0]
  );

  if (existingLevel) {
    return {
      ...existingLevel,
      name: name || existingLevel.name,
      terrain: {
        ...syncedTerrain,
        worldRadius: safeRadius,
      },
    };
  }

  const templateLevel = createLandLevelFromTemplate(
    undefined,
    name || 'New Setting',
    singleRegionMap,
    1,
    [0, 0]
  );

  return {
    ...templateLevel,
    id: levelId,
    name: name || 'New Setting',
    terrain: {
      ...syncedTerrain,
      mountainConfig: syncedTerrain.mountainConfig ?? createDefaultMountainConfig(),
      worldRadius: safeRadius,
    },
  };
}

export function sampleWorldSurfaceGroundY(
  level: GameLevel | null | undefined,
  x: number,
  z: number
): number {
  if (!level?.terrain) return 0;
  const h = sampleTerrainHeight(level.terrain, x, z);
  if (!Number.isFinite(h)) return IslandTerrain.baseTop;
  return h < IslandTerrain.waterLevel ? IslandTerrain.waterLevel + 0.05 : h;
}

export function snapCharacterForTargetWorld(
  item: StorySceneItem,
  fromWorldId: string | undefined,
  toWorldId: string,
  targetLevel: GameLevel | null | undefined
): StorySceneItem {
  if (item.kind !== 'character') return item;

  const nextPerWorldPose = { ...(item.perWorldPose ?? {}) };
  if (fromWorldId) {
    nextPerWorldPose[fromWorldId] = {
      position: [...item.position],
      rotationDeg: [...item.rotationDeg],
      scale: [...item.scale],
    };
  }

  const savedTargetPose = nextPerWorldPose[toWorldId];
  if (savedTargetPose) {
    const firstKfs = item.keyframes.map((kf, idx) =>
      idx === 0 && (!kf.kind || kf.kind === 'transform')
        ? {
            ...kf,
            position: [...savedTargetPose.position] as [number, number, number],
            rotationDeg: [...savedTargetPose.rotationDeg] as [number, number, number],
            scale: [...savedTargetPose.scale] as [number, number, number],
          }
        : kf
    );
    return {
      ...item,
      perWorldPose: nextPerWorldPose,
      position: [...savedTargetPose.position],
      rotationDeg: [...savedTargetPose.rotationDeg],
      scale: [...savedTargetPose.scale],
      keyframes: firstKfs,
    };
  }

  const targetRadius = getTerrainRadius(targetLevel?.terrain);
  const safeBound = Math.max(8, targetRadius * 0.72);
  const clampedX = Math.max(-safeBound, Math.min(safeBound, item.position[0]));
  const clampedZ = Math.max(-safeBound, Math.min(safeBound, item.position[2]));
  const groundY = Number(sampleWorldSurfaceGroundY(targetLevel, clampedX, clampedZ).toFixed(3));
  const nextPos: [number, number, number] = [clampedX, groundY, clampedZ];

  const firstKfs = item.keyframes.map((kf, idx) =>
    idx === 0 && (!kf.kind || kf.kind === 'transform')
      ? {
          ...kf,
          position: [...nextPos] as [number, number, number],
        }
      : kf
  );

  return {
    ...item,
    perWorldPose: nextPerWorldPose,
    position: nextPos,
    keyframes: firstKfs,
  };
}

export function ensureInitialStoryWorldList(
  sceneState: StorySceneState,
  currentLevel: GameLevel | null | undefined,
  projectWorldMap: WorldMapData | null | undefined
): {
  worlds: StoryWorldLocation[];
  primaryWorldId: string;
  activeWorldId: string;
  activeWorld: StoryWorldLocation;
} {
  if (sceneState.storyWorlds && sceneState.storyWorlds.length > 0) {
    const worlds = sceneState.storyWorlds;
    const primaryWorldId = worlds[0].id;
    const activeWorld =
      (sceneState.activeStoryWorldId
        ? worlds.find((w) => w.id === sceneState.activeStoryWorldId)
        : undefined) ?? worlds[0];
    return {
      worlds,
      primaryWorldId,
      activeWorldId: activeWorld.id,
      activeWorld,
    };
  }

  const nowIso = new Date().toISOString();
  const radius = getTerrainRadius(currentLevel?.terrain);
  const levelId = currentLevel?.id ?? 'story_level_primary';
  const rawName = currentLevel?.name;
  const name =
    !rawName || rawName === 'Movie Set' || rawName === 'Level 1'
      ? "Nigel's Glade"
      : rawName;
  const defaultWorld: StoryWorldLocation = {
    id: 'world_primary',
    name,
    levelId,
    worldRadius: Math.max(IslandTerrain.radius, radius),
    worldMap: deriveWorldMapFromLevel(
      currentLevel,
      projectWorldMap,
      Math.max(IslandTerrain.radius, radius),
      name,
      STORY_WORLD_ACCENTS[0]
    ),
    accentColor: STORY_WORLD_ACCENTS[0],
    createdAt: nowIso,
    updatedAt: nowIso,
    look: sceneState.look,
    studioCamera: sceneState.studioCamera ?? NIGEL_STUDIO_CAMERA,
    worldImported: sceneState.worldImported,
    activeCameraId: sceneState.activeCameraId,
  };

  return {
    worlds: [defaultWorld],
    primaryWorldId: defaultWorld.id,
    activeWorldId: defaultWorld.id,
    activeWorld: defaultWorld,
  };
}

export const NIGEL_HOME_GLADE_POSITION: [number, number, number] = [
  -1.55,
  IslandTerrain.baseTop,
  0.35,
];

export const NIGEL_HOME_GLADE_ROTATION_DEG: [number, number, number] = [0, 32, 0];

export const NIGEL_STUDIO_CAMERA = {
  position: [0.5, 4.9, 13.6] as [number, number, number],
  target: [1.1, 1.85, -0.6] as [number, number, number],
  fov: 46,
};

export function isNigelCharacterItem(
  item: Pick<StorySceneItem, 'id' | 'name'>
): boolean {
  if (item.id === 'story_hero_1') return true;
  const lowerName = item.name?.toLowerCase() ?? '';
  return lowerName.includes('nigel') || item.id.toLowerCase().includes('nigel');
}

export function getDefaultNigelGladePose(level?: GameLevel | null): {
  position: [number, number, number];
  rotationDeg: [number, number, number];
  scale: [number, number, number];
} {
  const sampled = sampleWorldSurfaceGroundY(
    level,
    NIGEL_HOME_GLADE_POSITION[0],
    NIGEL_HOME_GLADE_POSITION[2]
  );
  const groundY = level?.terrain ? sampled : IslandTerrain.baseTop;
  return {
    position: [
      NIGEL_HOME_GLADE_POSITION[0],
      Number(groundY.toFixed(3)),
      NIGEL_HOME_GLADE_POSITION[2],
    ],
    rotationDeg: [...NIGEL_HOME_GLADE_ROTATION_DEG],
    scale: [1, 1, 1],
  };
}

export function applyNigelHomePoseToItem(
  item: StorySceneItem,
  worldId: string,
  level?: GameLevel | null
): StorySceneItem {
  if (item.kind !== 'character') return item;
  const homePose = getDefaultNigelGladePose(level);
  const nextPerWorldPose = { ...(item.perWorldPose ?? {}) };
  nextPerWorldPose[worldId] = {
    position: [...homePose.position],
    rotationDeg: [...homePose.rotationDeg],
    scale: [...homePose.scale],
  };

  const nextKeyframes = item.keyframes.map((kf, idx) =>
    idx === 0 && (!kf.kind || kf.kind === 'transform')
      ? {
          ...kf,
          position: [...homePose.position] as [number, number, number],
          rotationDeg: [...homePose.rotationDeg] as [number, number, number],
          scale: [...homePose.scale] as [number, number, number],
        }
      : kf
  );

  return {
    ...item,
    perWorldPose: nextPerWorldPose,
    position: [...homePose.position],
    rotationDeg: [...homePose.rotationDeg],
    scale: [...homePose.scale],
    keyframes: nextKeyframes,
  };
}
