import * as THREE from 'three';
import { vec3 } from 'three/tsl';
import {
  cliffLine,
  compile,
  formation,
  gorge,
  growthSites,
  outcrop,
  processOf,
  slateFace,
  soilProfile,
  surfaceData,
} from '../../vendor/geolojs/index.js';
import { geometry as geoloThreeGeometry } from '../../vendor/geolojs/three.js';
import {
  fractureTexture,
  gorgeMaterial as geoloGorgeMaterial,
  laminaTexture,
  sandstonePoreTexture,
  stoneMaterial as geoloStoneMaterial,
  surfaceMaps,
  weatherTexture,
} from '../../vendor/geolojs/webgpu.js';
import type {
  GeoloPlacedFeature,
  GeoloRock,
  GeoloStoneSurface,
  TerrainData,
} from '../../types/maker';
import {
  IslandTerrain,
  ensureUpgradedTerrain,
  getTerrainRadius,
  sampleTerrainHeight,
} from '../../utils/terrain';

interface SharedGeoloMaps {
  weather: THREE.Texture;
  fractures: THREE.DataTexture;
  laminae: THREE.Texture;
  pores: THREE.Texture;
  surfaces: Map<string, ReturnType<typeof surfaceMaps>>;
}

let sharedMaps: SharedGeoloMaps | null = null;
const materialCache = new Map<string, THREE.Material>();

function getSharedMaps(): SharedGeoloMaps {
  if (!sharedMaps) {
    sharedMaps = {
      weather: weatherTexture(256, 357) as unknown as THREE.Texture,
      fractures: fractureTexture(256, 173) as unknown as THREE.DataTexture,
      laminae: laminaTexture(256, 421) as unknown as THREE.Texture,
      pores: sandstonePoreTexture(256, 509) as unknown as THREE.Texture,
      surfaces: new Map(),
    };
  }
  return sharedMaps;
}

function getSurfaceMapBundle(surface: GeoloStoneSurface) {
  const maps = getSharedMaps();
  const cached = maps.surfaces.get(surface);
  if (cached) return cached;
  const raw = surfaceData(surface, { size: 256, seed: 42 });
  const built = surfaceMaps(raw);
  maps.surfaces.set(surface, built);
  return built;
}

function getNodeStoneMaterial(
  rock: GeoloRock,
  opts: {
    surface?: GeoloStoneSurface | 'none';
    moss?: number;
    hasWaterDistance?: boolean;
    waterline?: number | null;
    isGorge?: boolean;
    hasOcclusion?: boolean;
    hasJoints?: boolean;
  }
): THREE.Material {
  const surfKey = opts.surface && opts.surface !== 'none' ? opts.surface : 'base';
  const mossBucket = Math.round((opts.moss ?? 0.35) * 10);
  const waterBucket =
    opts.waterline !== undefined && opts.waterline !== null
      ? Math.round(opts.waterline * 2)
      : 'none';
  const cacheKey = [
    opts.isGorge ? 'gorge' : 'stone',
    rock,
    surfKey,
    mossBucket,
    opts.hasWaterDistance ? 1 : 0,
    waterBucket,
    opts.hasOcclusion ? 1 : 0,
    opts.hasJoints ? 1 : 0,
  ].join('|');

  const hit = materialCache.get(cacheKey);
  if (hit) return hit;

  try {
    const maps = getSharedMaps();
    if (
      opts.isGorge &&
      opts.surface !== 'slate' &&
      (rock === 'gohrisch' || rock === 'limestone' || rock === 'sandstone')
    ) {
      const gorgeSurf = getSurfaceMapBundle(
        rock === 'limestone' ? 'travertine' : 'dune'
      );
      const mat = geoloGorgeMaterial(rock, {
        map: gorgeSurf.map as never,
        normalRoughness: gorgeSurf.normalRoughness as never,
        weather: maps.weather as never,
        fractures: maps.fractures as never,
        laminae: maps.laminae as never,
        pores: maps.pores as never,
        waterDistance: Boolean(opts.hasWaterDistance),
      }) as unknown as THREE.MeshStandardMaterial;
      const nodeMat = mat as unknown as { colorNode?: { mul?: (v: unknown) => unknown } };
      if (nodeMat.colorNode && typeof nodeMat.colorNode.mul === 'function') {
        const stoneTint =
          rock === 'limestone'
            ? vec3(0.72, 0.70, 0.66)
            : rock === 'sandstone'
              ? vec3(0.74, 0.68, 0.62)
              : vec3(0.64, 0.61, 0.56);
        (nodeMat as { colorNode: unknown }).colorNode = nodeMat.colorNode.mul(stoneTint);
      }
      mat.envMapIntensity = 0.14;
      mat.metalness = 0.0;
      materialCache.set(cacheKey, mat);
      return mat;
    }

    const surf =
      opts.surface && opts.surface !== 'none'
        ? getSurfaceMapBundle(opts.surface)
        : undefined;
    const mat = geoloStoneMaterial(rock, {
      surface: surf,
      weather: maps.weather as never,
      laminae: maps.laminae as never,
      fractures: maps.fractures as never,
      moss: Math.max(0, Math.min(1, opts.moss ?? 0.35)),
      occlusion: Boolean(opts.hasOcclusion),
      joints: Boolean(opts.hasJoints),
      waterDistance: Boolean(opts.hasWaterDistance),
      waterline: opts.waterline ?? null,
    }) as unknown as THREE.MeshStandardMaterial;
    mat.envMapIntensity = 0.16;
    mat.metalness = 0.0;
    materialCache.set(cacheKey, mat);
    return mat;
  } catch (err) {
    console.warn('[GeoloJS] WebGPU material fallback:', err);
    const fallback = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.92,
      metalness: 0.0,
      envMapIntensity: 0.12,
      side: THREE.DoubleSide,
    });
    materialCache.set(cacheKey, fallback);
    return fallback;
  }
}

function getVertexColorMaterial(roughness = 0.92): THREE.MeshStandardMaterial {
  const key = `vc|${roughness.toFixed(2)}`;
  const hit = materialCache.get(key) as THREE.MeshStandardMaterial | undefined;
  if (hit) return hit;
  const mat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness,
    metalness: 0.0,
    envMapIntensity: 0.12,
    side: THREE.DoubleSide,
  });
  materialCache.set(key, mat);
  return mat;
}

function ensureNormalsAndGeo(shape: {
  positions: Float32Array;
  indices: Uint16Array | Uint32Array;
  normals?: Float32Array;
  colors?: Float32Array;
  masks?: Uint8Array;
  crest?: Float32Array;
  toe?: Float32Array;
  rockPositions?: Float32Array;
  visibility?: Float32Array;
  exposure?: Uint8Array;
  joints?: Float32Array;
  waterDistance?: Float32Array;
}): THREE.BufferGeometry {
  const geo = geoloThreeGeometry(shape as never) as unknown as THREE.BufferGeometry;
  if (shape.rockPositions) {
    geo.setAttribute('rockPosition', new THREE.BufferAttribute(shape.rockPositions, 3));
  }
  if (shape.visibility) {
    geo.setAttribute('visibility', new THREE.BufferAttribute(shape.visibility, 1));
  }
  if (shape.exposure) {
    geo.setAttribute('exposure', new THREE.BufferAttribute(shape.exposure, 1, true));
  }
  if (shape.joints) {
    geo.setAttribute('joints', new THREE.BufferAttribute(shape.joints, 2));
  }
  if (shape.waterDistance) {
    geo.setAttribute('waterDistance', new THREE.BufferAttribute(shape.waterDistance, 1));
  }
  if (!geo.attributes.normal) {
    geo.computeVertexNormals();
  }
  geo.computeBoundingSphere();
  geo.computeBoundingBox();
  return geo;
}

function makeFlatGrid(
  halfSpan: number,
  heightAtFn: (x: number, z: number) => number,
  cells = 18
) {
  const step = (halfSpan * 2) / cells;
  const rows: number[][] = [];
  for (let r = 0; r <= cells; r++) {
    const z = -halfSpan + r * step;
    const row: number[] = [];
    for (let c = 0; c <= cells; c++) {
      const x = -halfSpan + c * step;
      row.push(heightAtFn(x, z));
    }
    rows.push(row);
  }
  return {
    origin: [-halfSpan, -halfSpan] as [number, number],
    step: [step, step] as [number, number],
    rows,
  };
}

function buildCurvedPath(length: number, curve: number, segments = 10): [number, number][] {
  const pts: [number, number][] = [];
  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    const s = (t - 0.5) * length;
    const offset = Math.sin(t * Math.PI) * curve * length * 0.25;
    pts.push([s, offset]);
  }
  return pts;
}

function configureMesh(mesh: THREE.Mesh, feat: GeoloPlacedFeature, partName: string) {
  mesh.name = `${partName}_${feat.id}`;
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.userData.isGeoloFeature = true;
  mesh.userData.geoloId = feat.id;
  return mesh;
}

function resamplePolyline(raw: [number, number][], targetSpacing: number, maxPts = 14): [number, number][] {
  const clean: [number, number][] = [];
  for (const pt of raw) {
    if (!Number.isFinite(pt[0]) || !Number.isFinite(pt[1])) continue;
    const prev = clean[clean.length - 1];
    if (!prev || Math.hypot(pt[0] - prev[0], pt[1] - prev[1]) >= 0.4) {
      clean.push([pt[0], pt[1]]);
    }
  }
  if (clean.length < 2) return clean;

  // Light smoothing pass so freehand mouse drags become natural flowing curves
  let pts = clean;
  for (let pass = 0; pass < 2; pass++) {
    if (pts.length < 3) break;
    const next: [number, number][] = [pts[0]];
    for (let i = 1; i < pts.length - 1; i++) {
      next.push([
        pts[i - 1][0] * 0.22 + pts[i][0] * 0.56 + pts[i + 1][0] * 0.22,
        pts[i - 1][1] * 0.22 + pts[i][1] * 0.56 + pts[i + 1][1] * 0.22,
      ]);
    }
    next.push(pts[pts.length - 1]);
    pts = next;
  }

  const cum: number[] = [0];
  for (let i = 1; i < pts.length; i++) {
    cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  }
  const total = cum[cum.length - 1];
  if (total < 1.5) return [pts[0], pts[pts.length - 1]];

  const segCount = Math.max(1, Math.min(maxPts - 1, Math.round(total / Math.max(2.5, targetSpacing))));
  const out: [number, number][] = [];
  let cursor = 1;
  for (let i = 0; i <= segCount; i++) {
    const targetDist = (i / segCount) * total;
    while (cursor < cum.length - 1 && cum[cursor] < targetDist) cursor++;
    const d0 = cum[cursor - 1];
    const d1 = cum[cursor];
    const alpha = d1 > d0 ? (targetDist - d0) / (d1 - d0) : 0;
    out.push([
      pts[cursor - 1][0] + (pts[cursor][0] - pts[cursor - 1][0]) * alpha,
      pts[cursor - 1][1] + (pts[cursor][1] - pts[cursor - 1][1]) * alpha,
    ]);
  }
  return out;
}

/**
 * Ensures consecutive stations pass GeoloJS's gorge Jacobian check so rock walls
 * never fold on tight freehand curves.
 */
function buildSafeGorgeStations(
  pathPoints: [number, number][],
  baseY: number,
  terrain: TerrainData | undefined,
  width: number,
  wallH: number,
  depth: number,
  seed: number,
  opts: { rockfall?: boolean; recess?: 'left' | 'right' | 'none'; chock?: boolean }
) {
  const minSpan = Math.max(4.5, width * 0.95);
  let pts = resamplePolyline(pathPoints, minSpan, 12);
  if (pts.length < 2) return null;

  const isFoldFree = (candidate: [number, number][]) => {
    if (candidate.length < 2) return false;
    const legs: [number, number, number][] = [];
    for (let i = 1; i < candidate.length; i++) {
      const dx = candidate[i][0] - candidate[i - 1][0];
      const dz = candidate[i][1] - candidate[i - 1][1];
      const d = Math.hypot(dx, dz);
      if (d < 1.2) return false;
      legs.push([-dz / d, dx / d, d]);
    }
    const normals: [number, number][] = [];
    for (let i = 0; i < candidate.length; i++) {
      const a = legs[i - 1] ?? legs[i];
      const b = legs[i] ?? a;
      const nx = a[0] + b[0];
      const nz = a[1] + b[1];
      const len = Math.hypot(nx, nz);
      if (len < 0.05) return false;
      normals.push([nx / len, nz / len]);
    }
    for (let i = 1; i < candidate.length; i++) {
      const a = legs[i - 1];
      const pN = normals[i - 1];
      const cN = normals[i];
      const turn = Math.abs(cN[0] * pN[1] - cN[1] * pN[0]);
      const span = a[2] * Math.min(a[0] * pN[0] + a[1] * pN[1], a[0] * cN[0] + a[1] * cN[1]);
      if (span <= (width / 2 + 2.8) * turn + 0.15) return false;
    }
    return true;
  };

  // Progressively soften sharp hairpins until every reach satisfies GeoloJS's Jacobian rule
  for (let iter = 0; iter < 8 && !isFoldFree(pts); iter++) {
    if (pts.length <= 2) break;
    const smoothed: [number, number][] = [pts[0]];
    for (let i = 1; i < pts.length - 1; i++) {
      smoothed.push([
        (pts[i - 1][0] + pts[i][0] * 2 + pts[i + 1][0]) * 0.25,
        (pts[i - 1][1] + pts[i][1] * 2 + pts[i + 1][1]) * 0.25,
      ]);
    }
    smoothed.push(pts[pts.length - 1]);
    // Also reduce vertex count on every second iteration to widen tight corners
    if (iter % 2 === 1 && smoothed.length > 3) {
      pts = smoothed.filter((_, idx) => idx === 0 || idx === smoothed.length - 1 || idx % 2 === 0);
    } else {
      pts = smoothed;
    }
  }

  if (!isFoldFree(pts)) {
    pts = [pts[0], pts[pts.length - 1]];
  }

  const originX = pts[0][0];
  const originZ = pts[0][1];
  const yValues: number[] = [];
  for (let i = 0; i < pts.length; i++) {
    const t = i / Math.max(1, pts.length - 1);
    const sampled = sampleTerrainHeight(terrain, pts[i][0], pts[i][1]);
    const rawY = Number.isFinite(sampled) ? sampled - baseY : 0;
    // Gentle downhill flow bias
    const targetY = rawY + (0.5 - t) * Math.max(0, depth * 0.2);
    if (i === 0) {
      yValues.push(targetY);
    } else {
      const prev = yValues[i - 1];
      const segD = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
      const maxDelta = segD * 0.6;
      yValues.push(Math.max(prev - maxDelta, Math.min(prev + maxDelta, targetY)));
    }
  }

  const fallIdx = pts.length > 2 ? Math.floor(pts.length * 0.4) : 0;
  const recessIdx = pts.length > 3 ? Math.floor(pts.length * 0.6) : 0;

  return {
    originX,
    originZ,
    stations: pts.map(([wx, wz], i) => {
      const t = i / Math.max(1, pts.length - 1);
      const w = width * (0.9 + 0.2 * Math.sin(t * Math.PI));
      return {
        id: `sp_${i}`,
        center: [wx - originX, yValues[i], wz - originZ] as [number, number, number],
        width: w,
        left: wallH * (0.9 + 0.18 * Math.sin(i * 1.7 + seed)),
        right: wallH * (0.86 + 0.2 * Math.cos(i * 1.4 + seed)),
        fall: opts.rockfall && i === fallIdx ? ('left' as const) : undefined,
        recess:
          opts.recess && opts.recess !== 'none' && i === recessIdx
            ? opts.recess
            : undefined,
        chock: Boolean(opts.chock && i === fallIdx),
      };
    }),
  };
}

/**
 * Projects a freehand polyline onto its dominant chord axis so GeoloJS `cliffLine`
 * receives strictly monotonic `s` stations and orthogonal `crest` offsets (`along(crest) === s`).
 */
function buildSafeCliffLineStations(
  pathPoints: [number, number][],
  terrain: TerrainData | undefined,
  baseY: number,
  height: number,
  setback: number,
  seed: number
): {
  originX: number;
  originZ: number;
  stations: { id: string; toe: [number, number, number]; crest: [number, number, number] }[];
} | null {
  const pts = resamplePolyline(pathPoints, 2.2, 14);
  if (pts.length < 2) return null;
  const originX = pts[0][0];
  const originZ = pts[0][1];
  const endX = pts[pts.length - 1][0];
  const endZ = pts[pts.length - 1][1];
  const chordX = endX - originX;
  const chordZ = endZ - originZ;
  const chordLen = Math.hypot(chordX, chordZ);
  if (chordLen < 1.0) return null;
  const ax = chordX / chordLen;
  const az = chordZ / chordLen;
  // Perpendicular horizontal normal so dot(normal, chordAxis) === 0
  const nx = -az;
  const nz = ax;

  const projected: Array<{ s: number; u: number; wx: number; wz: number }> = [];
  let lastS = -0.15;
  for (let i = 0; i < pts.length; i++) {
    const dx = pts[i][0] - originX;
    const dz = pts[i][1] - originZ;
    const s = dx * ax + dz * az;
    const u = dx * nx + dz * nz;
    if (i === 0) {
      projected.push({ s: 0, u: 0, wx: originX, wz: originZ });
      lastS = 0;
    } else if (i === pts.length - 1) {
      const finalS = Math.max(lastS + 0.25, s);
      projected.push({ s: finalS, u, wx: pts[i][0], wz: pts[i][1] });
    } else if (s > lastS + 0.22 && s < chordLen - 0.18) {
      projected.push({ s, u, wx: pts[i][0], wz: pts[i][1] });
      lastS = s;
    }
  }

  if (projected.length < 2) return null;
  const stations = projected.map((st, i) => {
    const lx = st.s * ax + st.u * nx;
    const lz = st.s * az + st.u * nz;
    const localGround = sampleTerrainHeight(terrain, st.wx, st.wz);
    const toeY = (Number.isFinite(localGround) ? localGround - baseY : 0) - 0.35;
    const localH = height * (0.86 + 0.22 * Math.sin(i * 1.4 + seed));
    return {
      id: `cl_p_${i}`,
      toe: [lx, toeY, lz] as [number, number, number],
      crest: [lx + nx * setback, toeY + localH + 0.35, lz + nz * setback] as [
        number,
        number,
        number,
      ],
    };
  });
  return { originX, originZ, stations };
}

function buildFeatureGroup(
  feat: GeoloPlacedFeature,
  terrain: TerrainData | undefined
): THREE.Group {
  const group = new THREE.Group();
  group.name = `GeoloFeature_${feat.id}`;
  group.userData.isGeoloFeature = true;
  group.userData.geoloId = feat.id;

  const baseY = sampleTerrainHeight(terrain, feat.x, feat.z) + (feat.yOffset ?? 0);
  const safeBaseY = Number.isFinite(baseY) ? baseY : 0;

  try {
    if (feat.category === 'formation') {
      const kind = feat.formationKind ?? 'landform';
      const form = feat.formationForm ?? 'fold';
      const control = processOf(kind as never, form as never) as string;
      const shape = formation({
        id: feat.id,
        kind: kind as never,
        form: form as never,
        seed: feat.seed,
        lod: feat.lod,
        bend: feat.bend ?? 0.35,
        root: feat.root ?? 1.2,
        count: feat.count,
        [control]: feat.process ?? 0.55,
      });

      const geo = ensureNormalsAndGeo(shape);
      const mat = getNodeStoneMaterial(feat.rock ?? (shape.rock as GeoloRock), {
        surface: feat.stoneSurface,
        moss: feat.moss,
        waterline: feat.waterLevel ?? null,
      });
      const mesh = configureMesh(new THREE.Mesh(geo, mat), feat, 'GeoloFormation');
      group.add(mesh);

      // Keep local position & uniform scale
      group.position.set(feat.x, safeBaseY - 0.15 * feat.scale, feat.z);
      group.rotation.y = feat.yaw;
      group.scale.setScalar(Math.max(0.15, feat.scale));
      return group;
    }

    if (feat.category === 'gorge') {
      const width = Math.max(3, feat.width ?? 7);
      const wallH = Math.max(2.5, feat.wallHeight ?? 7.5);
      const hasCustomPath = Array.isArray(feat.pathPoints) && feat.pathPoints.length >= 2;
      let stations: {
        id: string;
        center: [number, number, number];
        width: number;
        left: number;
        right: number;
        fall?: 'left' | 'right';
        recess?: 'left' | 'right';
        chock?: boolean;
      }[];
      let anchorX = feat.x;
      let anchorZ = feat.z;
      let anchorYaw = feat.yaw;
      let anchorScale = Math.max(0.25, feat.scale);

      const builtFromPath = hasCustomPath
        ? buildSafeGorgeStations(
            feat.pathPoints!,
            safeBaseY,
            terrain,
            width,
            wallH,
            feat.depth ?? 2.2,
            feat.seed,
            { rockfall: feat.rockfall, recess: feat.recess, chock: feat.chock }
          )
        : null;

      if (builtFromPath) {
        stations = builtFromPath.stations;
        anchorX = builtFromPath.originX;
        anchorZ = builtFromPath.originZ;
        anchorYaw = 0;
        anchorScale = 1;
      } else {
        const length = Math.max(12, feat.length ?? 40);
        const meander = feat.meander ?? 0.35;
        const nStations = 6;
        stations = [];
        for (let i = 0; i < nStations; i++) {
          const t = i / (nStations - 1);
          const sz = (t - 0.5) * length;
          const sx = Math.sin(t * Math.PI * 1.65) * meander * (length * 0.16);
          const slopeY = (0.5 - t) * Math.max(0, (feat.depth ?? 2.2) * 0.35);
          const w = width * (0.85 + 0.3 * Math.sin(t * Math.PI));
          stations.push({
            id: `st_${i}`,
            center: [sx, slopeY, sz] as [number, number, number],
            width: w,
            left: wallH * (0.9 + 0.2 * Math.sin(i * 1.7 + feat.seed)),
            right: wallH * (0.85 + 0.25 * Math.cos(i * 1.4 + feat.seed)),
            fall:
              feat.rockfall && i === 2
                ? ('left' as const)
                : undefined,
            recess:
              feat.recess && feat.recess !== 'none' && i === 3
                ? feat.recess
                : undefined,
            chock: Boolean(feat.chock && i === 2),
          });
        }
      }

      const result = gorge({
        stations,
        material: (feat.gorgeMaterial ?? 'gohrisch') as never,
        seed: feat.seed,
        lod: feat.lod,
        rockfall: feat.rockfall !== false,
        scree: Math.max(0, Math.min(96, Math.round(feat.scree ?? 24))),
      });

      const mat = getNodeStoneMaterial(
        feat.stoneSurface === 'slate' ? 'granite' : ((feat.gorgeMaterial ?? 'gohrisch') as GeoloRock),
        {
          surface: feat.stoneSurface,
          moss: feat.moss,
          isGorge: feat.stoneSurface !== 'slate',
          hasOcclusion: true,
          hasJoints: true,
        }
      );

      for (const sec of result.sections) {
        if (sec.rock.indices.length > 0) {
          const rockGeo = ensureNormalsAndGeo(sec.rock);
          group.add(configureMesh(new THREE.Mesh(rockGeo, mat), feat, `GorgeRock_${sec.id}`));
        }
        if (sec.bed.indices.length > 0) {
          const bedGeo = ensureNormalsAndGeo(sec.bed);
          const bedMat = getVertexColorMaterial(0.92);
          group.add(configureMesh(new THREE.Mesh(bedGeo, bedMat), feat, `GorgeBed_${sec.id}`));
        }
      }

      // Sink bed deeply into carved banks so rock walls emerge organically out of the stream edges
      const sinkY = feat.carved ? -(feat.depth ?? 2.2) * 0.78 : -(feat.depth ?? 2.2);
      const anchorGround = hasCustomPath ? sampleTerrainHeight(terrain, anchorX, anchorZ) : safeBaseY;
      group.position.set(
        anchorX,
        (Number.isFinite(anchorGround) ? anchorGround : safeBaseY) + (feat.yOffset ?? 0) + sinkY,
        anchorZ
      );
      group.rotation.y = anchorYaw;
      group.scale.setScalar(anchorScale);
      return group;
    }

    if (feat.category === 'cliffLine') {
      const length = Math.max(6, feat.length ?? 20);
      const h = Math.max(1.2, feat.height ?? 3.8);
      const setback = Math.max(0.2, feat.setback ?? 1.4);
      const curve = feat.curve ?? 0.3;
      const hasCustomPath = Array.isArray(feat.pathPoints) && feat.pathPoints.length >= 2;
      const customStations = hasCustomPath
        ? buildSafeCliffLineStations(feat.pathPoints!, terrain, safeBaseY, h, setback, feat.seed)
        : null;

      let anchorX = feat.x;
      let anchorZ = feat.z;
      let anchorYaw = feat.yaw;
      let anchorScale = Math.max(0.2, feat.scale);
      let stations: {
        id: string;
        toe: [number, number, number];
        crest: [number, number, number];
      }[];

      if (customStations) {
        stations = customStations.stations;
        anchorX = customStations.originX;
        anchorZ = customStations.originZ;
        anchorYaw = 0;
        anchorScale = 1;
      } else {
        const pts = buildCurvedPath(length, curve, 5);
        stations = pts.map(([px, pz], i) => {
          const localH = h * (0.86 + 0.24 * Math.sin(i * 1.4 + feat.seed));
          return {
            id: `cl_${i}`,
            toe: [px, -0.35, pz] as [number, number, number],
            crest: [px, localH, pz - setback] as [number, number, number],
          };
        });
      }

      const anchorGround = hasCustomPath ? sampleTerrainHeight(terrain, anchorX, anchorZ) : safeBaseY;
      const safeAnchorY = Number.isFinite(anchorGround) ? anchorGround : safeBaseY;

      const res = cliffLine({
        id: feat.id,
        stations,
        kind: (feat.cliffLineKind ?? 'sandstone') as never,
        seed: feat.seed,
        depth: Math.max(0.4, feat.depth ?? 1.6),
        erosion: Math.max(0, Math.min(1, feat.erosion ?? 0.45)),
        waterLevel: feat.waterLevel ?? IslandTerrain.waterLevel - safeAnchorY,
        lod: feat.lod,
      });

      const geo = ensureNormalsAndGeo(res);
      const rockByKind: Record<string, GeoloRock> = {
        loess: 'badland',
        chalk: 'limestone',
        sandstone: 'sandstone',
        slate: 'granite',
      };
      const surfByKind: Record<string, GeoloStoneSurface | 'none'> = {
        loess: 'dune',
        chalk: 'marble',
        sandstone: 'none',
        slate: 'slate',
      };
      const kindKey = feat.cliffLineKind ?? 'sandstone';
      const mat = getNodeStoneMaterial(rockByKind[kindKey] ?? 'sandstone', {
        surface: feat.stoneSurface && feat.stoneSurface !== 'none'
          ? feat.stoneSurface
          : surfByKind[kindKey],
        moss: feat.moss,
      });
      group.add(configureMesh(new THREE.Mesh(geo, mat), feat, 'GeoloCliffLine'));
      group.position.set(anchorX, safeAnchorY, anchorZ);
      group.rotation.y = anchorYaw;
      group.scale.setScalar(anchorScale);
      return group;
    }

    if (feat.category === 'slateFace') {
      const length = Math.max(4, feat.length ?? 14);
      const h = Math.max(1.5, feat.height ?? 4.2);
      const curve = feat.curve ?? 0.22;
      const hasCustomPath = Array.isArray(feat.pathPoints) && feat.pathPoints.length >= 2;
      const resampled = hasCustomPath ? resamplePolyline(feat.pathPoints!, 2.0, 18) : [];
      const useCustom = resampled.length >= 2;
      const anchorX = useCustom ? resampled[0][0] : feat.x;
      const anchorZ = useCustom ? resampled[0][1] : feat.z;
      const path: [number, number][] = useCustom
        ? resampled.map(([wx, wz]) => [wx - anchorX, wz - anchorZ])
        : buildCurvedPath(length, curve, 6);
      const dipRad = ((feat.dipAngle ?? 26) * Math.PI) / 180;
      const dip: [number, number, number] = [
        Math.sin(dipRad) * 0.45,
        Math.cos(dipRad),
        0.22,
      ];
      const res = slateFace({
        id: feat.id,
        path,
        foot: -0.35,
        top: h,
        sheer: feat.sheer ?? false,
        dip,
        rough: Math.max(0, Math.min(1, feat.rough ?? 0.5)),
        joint: Math.max(0.1, Math.min(1, feat.joint ?? 0.5)),
        plate: Math.max(0.1, Math.min(2, feat.plate ?? 0.7)),
        lod: feat.lod,
        seed: feat.seed,
      });
      const geo = ensureNormalsAndGeo(res);
      const mat = getNodeStoneMaterial('granite', {
        surface: feat.stoneSurface && feat.stoneSurface !== 'none'
          ? feat.stoneSurface
          : 'slate',
        moss: feat.moss,
      });
      const anchorGround = useCustom ? sampleTerrainHeight(terrain, anchorX, anchorZ) : safeBaseY;
      group.add(configureMesh(new THREE.Mesh(geo, mat), feat, 'GeoloSlateFace'));
      group.position.set(anchorX, Number.isFinite(anchorGround) ? anchorGround : safeBaseY, anchorZ);
      group.rotation.y = useCustom ? 0 : feat.yaw;
      group.scale.setScalar(useCustom ? 1 : Math.max(0.2, feat.scale));
      return group;
    }

    if (feat.category === 'soilProfile') {
      const length = Math.max(4, feat.length ?? 12);
      const h = Math.max(1.2, feat.height ?? 2.8);
      const hasCustomPath = Array.isArray(feat.pathPoints) && feat.pathPoints.length >= 2;
      const resampled = hasCustomPath ? resamplePolyline(feat.pathPoints!, 2.0, 18) : [];
      const useCustom = resampled.length >= 2;
      const anchorX = useCustom ? resampled[0][0] : feat.x;
      const anchorZ = useCustom ? resampled[0][1] : feat.z;
      const path: [number, number][] = useCustom
        ? resampled.map(([wx, wz]) => [wx - anchorX, wz - anchorZ])
        : buildCurvedPath(length, feat.curve ?? 0.16, 8);
      const res = soilProfile({
        id: feat.id,
        seed: feat.seed,
        lod: feat.lod,
        path,
        top: h,
        preset: (feat.soilPreset ?? 'forestBrownEarth') as never,
        toolMarks: feat.toolMarks ?? false,
        slumps: feat.slumps ?? true,
      });
      const geo = ensureNormalsAndGeo(res);
      const mat = getVertexColorMaterial(0.95);
      const anchorGround = useCustom ? sampleTerrainHeight(terrain, anchorX, anchorZ) : safeBaseY;
      group.add(configureMesh(new THREE.Mesh(geo, mat), feat, 'GeoloSoilProfile'));
      group.position.set(
        anchorX,
        (Number.isFinite(anchorGround) ? anchorGround : safeBaseY) - 0.15,
        anchorZ
      );
      group.rotation.y = useCustom ? 0 : feat.yaw;
      group.scale.setScalar(useCustom ? 1 : Math.max(0.2, feat.scale));
      return group;
    }

    if (feat.category === 'outcrop') {
      const rock = feat.rock ?? 'sandstone';
      const form = feat.outcropForm ?? 'shelf';
      const res = outcrop({
        id: feat.id,
        rock: rock as never,
        form: form as never,
        seed: feat.seed,
        lod: feat.lod,
        cut: feat.cut ?? false,
        profile: 'game',
        detach: feat.detach
          ? {
              source: [0.3, 1.4, 0.25],
              size: [1.5, 0.85, 0.7],
              x: 0.4,
              z: 2.8,
              yaw: 0.35,
            }
          : undefined,
      });
      const geo = ensureNormalsAndGeo(res);
      const mat = getNodeStoneMaterial(rock, {
        surface: feat.stoneSurface,
        moss: feat.moss,
      });
      group.add(configureMesh(new THREE.Mesh(geo, mat), feat, 'GeoloOutcrop'));
      if (res.detached && res.detached.indices.length > 0) {
        const slabGeo = ensureNormalsAndGeo(res.detached);
        const slabMesh = configureMesh(new THREE.Mesh(slabGeo, mat), feat, 'GeoloDetachedSlab');
        slabMesh.position.set(0.3, -0.1, 2.4);
        group.add(slabMesh);
      }
      group.position.set(feat.x, safeBaseY - 0.2 * feat.scale, feat.z);
      group.rotation.y = feat.yaw;
      group.scale.setScalar(Math.max(0.2, feat.scale));
      return group;
    }

    if (feat.category === 'stoneScatter') {
      const spread = Math.max(2, feat.spread ?? 7);
      const hasCustomPath = Array.isArray(feat.pathPoints) && feat.pathPoints.length >= 2;
      const resampledPath = hasCustomPath ? resamplePolyline(feat.pathPoints!, 2.0, 20) : [];
      const useCustomPath = resampledPath.length >= 2;
      const anchorX = feat.x;
      const anchorZ = feat.z;
      const anchorGround = useCustomPath ? sampleTerrainHeight(terrain, anchorX, anchorZ) : safeBaseY;
      const safeAnchorY = Number.isFinite(anchorGround) ? anchorGround : safeBaseY;

      let gridHalfSpan = spread + 2;
      let relLine: [number, number][] | null = null;
      if (useCustomPath) {
        relLine = resampledPath.map(([wx, wz]) => [wx - anchorX, wz - anchorZ] as [number, number]);
        let maxR = 2;
        for (const [rx, rz] of relLine) {
          maxR = Math.max(maxR, Math.abs(rx), Math.abs(rz));
        }
        gridHalfSpan = Math.min(80, maxR + Math.max(3.5, spread));
      }

      const localTerrain = makeFlatGrid(
        gridHalfSpan,
        useCustomPath
          ? (lx, lz) => sampleTerrainHeight(terrain, anchorX + lx, anchorZ + lz) - safeAnchorY
          : () => 0,
        useCustomPath ? 24 : 8
      );
      const kind = feat.stoneKind ?? 'boulder';
      const rock = feat.rock ?? 'granite';
      const count = Math.max(1, Math.min(64, Math.round(feat.count ?? 12)));
      const minD = Math.max(0.12, feat.minDia ?? 0.45);
      const maxD = Math.max(minD + 0.1, feat.maxDia ?? 1.45);

      const sectionSpec = useCustomPath && relLine
        ? {
            id: feat.id,
            line: relLine,
            width:
              feat.scatterMode === 'talusFan'
                ? Math.max(2.6, spread * 0.85)
                : feat.scatterMode === 'cluster'
                  ? Math.max(2.2, spread * 0.72)
                  : Math.max(1.2, spread * 0.45),
            kind: kind as never,
            rock: rock as never,
            count,
            diameter: [minD, maxD] as [number, number],
            settings: {
              weathering: feat.weathering ?? 0.45,
              age: feat.age ?? 0.6,
              transport: feat.transport ?? (feat.scatterMode === 'lining' ? 0.5 : 0.35),
              toolMarks: feat.toolMarks ?? false,
              embed: 0.16,
            },
          }
        : feat.scatterMode === 'talusFan'
          ? {
              id: feat.id,
              area: [
                [-spread * 0.5, -spread * 0.2],
                [spread * 0.5, -spread * 0.2],
                [spread * 0.75, spread * 0.75],
                [-spread * 0.75, spread * 0.75],
              ] as [number, number][],
              kind: kind as never,
              rock: rock as never,
              count,
              diameter: [minD, maxD] as [number, number],
              settings: {
                weathering: feat.weathering ?? 0.45,
                age: feat.age ?? 0.65,
                transport: feat.transport ?? 0.3,
                toolMarks: feat.toolMarks ?? false,
                embed: 0.18,
              },
            }
          : feat.scatterMode === 'lining'
            ? {
                id: feat.id,
                line: [
                  [-spread, 0],
                  [0, spread * 0.2],
                  [spread, 0],
                ] as [number, number][],
                width: 1.6,
                kind: kind as never,
                rock: rock as never,
                count,
                diameter: [minD, maxD] as [number, number],
                settings: {
                  weathering: feat.weathering ?? 0.4,
                  age: feat.age ?? 0.55,
                  transport: feat.transport ?? 0.5,
                  embed: 0.16,
                },
              }
            : {
                id: feat.id,
                area: [
                  [-spread, -spread],
                  [spread, -spread],
                  [spread, spread],
                  [-spread, spread],
                ] as [number, number][],
                kind: kind as never,
                rock: rock as never,
                count,
                diameter: [minD, maxD] as [number, number],
                settings: {
                  weathering: feat.weathering ?? 0.45,
                  age: feat.age ?? 0.6,
                  transport: feat.transport ?? 0.35,
                  toolMarks: feat.toolMarks ?? false,
                  embed: 0.14,
                },
              };

      const compiled = compile({
        seed: feat.seed,
        rock: rock as never,
        lod: feat.lod,
        terrain: localTerrain,
        sections: [sectionSpec],
        occlusion: { resolution: 16, directions: 8, radius: 2.5 },
      });

      const mat = getNodeStoneMaterial(rock, {
        surface: feat.stoneSurface,
        moss: feat.moss,
        hasOcclusion: true,
      });

      for (const cell of compiled.cells) {
        const geo = ensureNormalsAndGeo(cell);
        group.add(configureMesh(new THREE.Mesh(geo, mat), feat, `GeoloStone_${cell.key}`));
      }

      // Snap center gently onto terrain slope
      group.position.set(anchorX, safeAnchorY, anchorZ);
      group.rotation.y = useCustomPath ? 0 : feat.yaw;
      group.scale.setScalar(useCustomPath ? 1 : Math.max(0.2, feat.scale));
      return group;
    }
  } catch (err) {
    console.warn(`[GeoloJS] Failed to build ${feat.category} (${feat.id}):`, err);
  }

  return group;
}

export function buildGeoloFeaturesGroup(terrain?: TerrainData | null): THREE.Group {
  const root = new THREE.Group();
  root.name = 'GeoloFeaturesGroup';
  root.userData.isGeoloFeature = true;
  const list = terrain?.geoloFeatures;
  if (!list || list.length === 0) return root;

  for (const feat of list) {
    const child = buildFeatureGroup(feat, terrain ?? undefined);
    root.add(child);
  }
  return root;
}

/**
 * Sample potential moss / fern / plant growth sites across a GeoloJS formation
 * using GeoloJS's real `growthSites()` analyzer.
 */
export function countGeoloGrowthSites(feat: GeoloPlacedFeature): number {
  try {
    if (feat.category === 'formation') {
      const kind = feat.formationKind ?? 'landform';
      const form = feat.formationForm ?? 'fold';
      const shape = formation({
        id: feat.id,
        kind: kind as never,
        form: form as never,
        seed: feat.seed,
        lod: 'mid',
      });
      return growthSites(shape as never, { spacing: 0.45, minUp: 0.48 }).length;
    }
    if (feat.category === 'outcrop') {
      const shape = outcrop({
        id: feat.id,
        rock: (feat.rock ?? 'sandstone') as never,
        form: (feat.outcropForm ?? 'shelf') as never,
        seed: feat.seed,
        lod: 'mid',
      });
      return growthSites(shape as never, { spacing: 0.45, minUp: 0.5 }).length;
    }
  } catch {
    return 0;
  }
  return 0;
}

export {
  carveGeoloGorgeIntoTerrain,
  carveGeoloCliffEdgeIntoTerrain,
  buildGeoloWaterSidesFeature,
} from './geoloTerrainHelpers';
