import { useEffect, useState } from 'react';
import * as THREE from 'three';
import type { GameLevel, ScatterItem } from '../../types/maker';
import {
  hideBatchEntry,
  setBatchEntryMatrix,
  type BatchEntryRef,
} from '../foliage/batchedScatterBuilder';
import type { IslandSceneHandles } from './types';

export interface LivingSceneControlsState {
  // Brook Fish (intelligent river/pond fish)
  fishVisible: boolean;
  /** Multiplier for how many fish inhabit the river/pond (0.0..2.0). */
  fishAmount: number;
  /** Multiplier for fish swim speed, tail beat cadence & lip pucker rhythm (0.2..2.5). */
  fishSpeed: number;
  /** Multiplier for sculpted fish body scale (0.45..2.2). */
  fishSize: number;
  /** Multiplier for lateral lane spread across the wet channel (0.25..1.8). */
  fishSpread: number;
  /** Preferred depth below the water surface in meters (0.08..0.65). */
  fishDepth: number;
  /** Multiplier for tail swish amplitude & frequency (0.4..2.2). */
  fishTailBoost: number;
  /** Multiplier for randomized mouth pucker session frequency (0.0..2.5). */
  fishPuckerRate: number;
  /** Character-in-water spook radius in meters; 0 disables fleeing (0.0..8.5). */
  fishSpookRadius: number;
  /** Detection range for tossed food crumbs in meters (2.0..18.0). */
  fishFoodRange: number;
  /** Fish species appearance ('auto' uses water preset/body, or override to minnows / koi / mixed). */
  fishSpecies: 'auto' | 'minnows' | 'koi' | 'mixed';

  // Water Ecosystem Dragonflies (TSL GPU-animated hovering swarms)
  dragonfliesVisible: boolean;
  dragonflySize: number;
  dragonflySpeed: number;
  dragonflySpread: number;
  dragonflyHeightOffset: number;
  dragonflyFlapSpeed: number;

  // Sky Birds (WildlifeFlockingSystem boids)
  birdsVisible: boolean;
  birdSpeed: number;
  birdSize: number;
  birdSpread: number;
  birdAltitudeOffset: number;
  birdFlapSpeed: number;
  birdFlapSweep: number;

  // Scene Wind (always present in every scene; switch off for complete stillness)
  windEnabled: boolean;
  /** Base wind strength multiplier (0.0..1.5). */
  windStrength: number;
  /** Wind direction angle in degrees (0..360). */
  windDirectionDeg: number;
  /** Organic rolling gust strength (0.0..1.0). */
  windGustiness: number;
  /** Gust cycle cadence multiplier (0.2..2.2). */
  windSpeed: number;

  /** IDs of individual/one-off hero scatter set pieces currently hidden via Eye toggle. */
  hiddenScatterIds: string[];
}

export interface LivingSceneSnapshot {
  fishCount: number;
  dragonflyCount: number;
  birdCount: number;
  source: 'none' | 'world' | 'story';
}

export interface HeroSetPieceSummary {
  id: string;
  label: string;
  sub: string;
  x: number;
  z: number;
  kind: 'log' | 'rock' | 'prop';
}

export interface DragonflyLivingUniforms {
  uDfPhase: { value: number };
  uDfWingPhase: { value: number };
  uDfSize: { value: number };
  uDfSpread: { value: number };
  uDfHeight: { value: number };
}

export const DEFAULT_LIVING_CONTROLS: LivingSceneControlsState = {
  fishVisible: true,
  fishAmount: 1.0,
  fishSpeed: 1.0,
  fishSize: 1.0,
  fishSpread: 1.0,
  fishDepth: 0.28,
  fishTailBoost: 1.0,
  fishPuckerRate: 1.0,
  fishSpookRadius: 4.1,
  fishFoodRange: 9.5,
  fishSpecies: 'auto',

  dragonfliesVisible: true,
  dragonflySize: 0.64,
  dragonflySpeed: 1.0,
  dragonflySpread: 1.0,
  dragonflyHeightOffset: 0.0,
  dragonflyFlapSpeed: 1.0,

  birdsVisible: true,
  birdSpeed: 1.0,
  birdSize: 1.0,
  birdSpread: 1.0,
  birdAltitudeOffset: 0.0,
  birdFlapSpeed: 1.0,
  birdFlapSweep: 1.0,

  windEnabled: true,
  windStrength: 0.45,
  windDirectionDeg: 32,
  windGustiness: 0.35,
  windSpeed: 1.0,

  hiddenScatterIds: [],
};

const DEFAULT_SNAPSHOT: LivingSceneSnapshot = {
  fishCount: 0,
  dragonflyCount: 0,
  birdCount: 0,
  source: 'none',
};

let controlsState: LivingSceneControlsState = { ...DEFAULT_LIVING_CONTROLS };
let snapshotState: LivingSceneSnapshot = { ...DEFAULT_SNAPSHOT };

const controlListeners = new Set<() => void>();
const snapshotListeners = new Set<() => void>();

function emitControls() {
  controlListeners.forEach((cb) => cb());
}

function emitSnapshot() {
  snapshotListeners.forEach((cb) => cb());
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

export function getLivingSceneControls(): LivingSceneControlsState {
  return controlsState;
}

export function updateLivingSceneControls(patch: Partial<LivingSceneControlsState>): void {
  const next: LivingSceneControlsState = {
    ...controlsState,
    ...patch,
    ...(patch.fishAmount !== undefined ? { fishAmount: clamp(patch.fishAmount, 0.0, 2.0) } : {}),
    ...(patch.fishSpeed !== undefined ? { fishSpeed: clamp(patch.fishSpeed, 0.2, 2.5) } : {}),
    ...(patch.fishSize !== undefined ? { fishSize: clamp(patch.fishSize, 0.25, 2.2) } : {}),
    ...(patch.fishSpread !== undefined ? { fishSpread: clamp(patch.fishSpread, 0.25, 1.8) } : {}),
    ...(patch.fishDepth !== undefined ? { fishDepth: clamp(patch.fishDepth, 0.08, 0.65) } : {}),
    ...(patch.fishTailBoost !== undefined ? { fishTailBoost: clamp(patch.fishTailBoost, 0.4, 2.2) } : {}),
    ...(patch.fishPuckerRate !== undefined ? { fishPuckerRate: clamp(patch.fishPuckerRate, 0.0, 2.5) } : {}),
    ...(patch.fishSpookRadius !== undefined ? { fishSpookRadius: clamp(patch.fishSpookRadius, 0.0, 8.5) } : {}),
    ...(patch.fishFoodRange !== undefined ? { fishFoodRange: clamp(patch.fishFoodRange, 2.0, 18.0) } : {}),
    ...(patch.dragonflySize !== undefined ? { dragonflySize: clamp(patch.dragonflySize, 0.28, 2.4) } : {}),
    ...(patch.dragonflySpeed !== undefined ? { dragonflySpeed: clamp(patch.dragonflySpeed, 0.2, 2.5) } : {}),
    ...(patch.dragonflySpread !== undefined ? { dragonflySpread: clamp(patch.dragonflySpread, 0.2, 2.5) } : {}),
    ...(patch.dragonflyHeightOffset !== undefined
      ? { dragonflyHeightOffset: clamp(patch.dragonflyHeightOffset, -0.3, 1.8) }
      : {}),
    ...(patch.dragonflyFlapSpeed !== undefined
      ? { dragonflyFlapSpeed: clamp(patch.dragonflyFlapSpeed, 0.3, 2.2) }
      : {}),
    ...(patch.birdSpeed !== undefined ? { birdSpeed: clamp(patch.birdSpeed, 0.2, 2.5) } : {}),
    ...(patch.birdSize !== undefined ? { birdSize: clamp(patch.birdSize, 0.45, 2.4) } : {}),
    ...(patch.birdSpread !== undefined ? { birdSpread: clamp(patch.birdSpread, 0.4, 2.2) } : {}),
    ...(patch.birdAltitudeOffset !== undefined
      ? { birdAltitudeOffset: clamp(patch.birdAltitudeOffset, -6.0, 16.0) }
      : {}),
    ...(patch.birdFlapSpeed !== undefined ? { birdFlapSpeed: clamp(patch.birdFlapSpeed, 0.3, 2.2) } : {}),
    ...(patch.birdFlapSweep !== undefined ? { birdFlapSweep: clamp(patch.birdFlapSweep, 0.4, 1.8) } : {}),
    ...(patch.windStrength !== undefined ? { windStrength: clamp(patch.windStrength, 0.0, 1.5) } : {}),
    ...(patch.windDirectionDeg !== undefined
      ? { windDirectionDeg: ((patch.windDirectionDeg % 360) + 360) % 360 }
      : {}),
    ...(patch.windGustiness !== undefined ? { windGustiness: clamp(patch.windGustiness, 0.0, 1.0) } : {}),
    ...(patch.windSpeed !== undefined ? { windSpeed: clamp(patch.windSpeed, 0.2, 2.2) } : {}),
  };

  let changed = false;
  (Object.keys(next) as (keyof LivingSceneControlsState)[]).forEach((k) => {
    if (k === 'hiddenScatterIds') {
      const a = next.hiddenScatterIds;
      const b = controlsState.hiddenScatterIds;
      if (a !== b && (a.length !== b.length || a.some((id, i) => id !== b[i]))) {
        changed = true;
      }
    } else if (next[k] !== controlsState[k]) {
      changed = true;
    }
  });
  if (!changed) return;

  controlsState = next;
  emitControls();
}

export function resetLivingGroup(group: 'fish' | 'dragonflies' | 'birds' | 'wind'): void {
  if (group === 'fish') {
    updateLivingSceneControls({
      fishVisible: DEFAULT_LIVING_CONTROLS.fishVisible,
      fishAmount: DEFAULT_LIVING_CONTROLS.fishAmount,
      fishSpeed: DEFAULT_LIVING_CONTROLS.fishSpeed,
      fishSize: DEFAULT_LIVING_CONTROLS.fishSize,
      fishSpread: DEFAULT_LIVING_CONTROLS.fishSpread,
      fishDepth: DEFAULT_LIVING_CONTROLS.fishDepth,
      fishTailBoost: DEFAULT_LIVING_CONTROLS.fishTailBoost,
      fishPuckerRate: DEFAULT_LIVING_CONTROLS.fishPuckerRate,
      fishSpookRadius: DEFAULT_LIVING_CONTROLS.fishSpookRadius,
      fishFoodRange: DEFAULT_LIVING_CONTROLS.fishFoodRange,
      fishSpecies: DEFAULT_LIVING_CONTROLS.fishSpecies,
    });
  } else if (group === 'dragonflies') {
    updateLivingSceneControls({
      dragonfliesVisible: DEFAULT_LIVING_CONTROLS.dragonfliesVisible,
      dragonflySize: DEFAULT_LIVING_CONTROLS.dragonflySize,
      dragonflySpeed: DEFAULT_LIVING_CONTROLS.dragonflySpeed,
      dragonflySpread: DEFAULT_LIVING_CONTROLS.dragonflySpread,
      dragonflyHeightOffset: DEFAULT_LIVING_CONTROLS.dragonflyHeightOffset,
      dragonflyFlapSpeed: DEFAULT_LIVING_CONTROLS.dragonflyFlapSpeed,
    });
  } else if (group === 'wind') {
    updateLivingSceneControls({
      windEnabled: DEFAULT_LIVING_CONTROLS.windEnabled,
      windStrength: DEFAULT_LIVING_CONTROLS.windStrength,
      windDirectionDeg: DEFAULT_LIVING_CONTROLS.windDirectionDeg,
      windGustiness: DEFAULT_LIVING_CONTROLS.windGustiness,
      windSpeed: DEFAULT_LIVING_CONTROLS.windSpeed,
    });
  } else {
    updateLivingSceneControls({
      birdsVisible: DEFAULT_LIVING_CONTROLS.birdsVisible,
      birdSpeed: DEFAULT_LIVING_CONTROLS.birdSpeed,
      birdSize: DEFAULT_LIVING_CONTROLS.birdSize,
      birdSpread: DEFAULT_LIVING_CONTROLS.birdSpread,
      birdAltitudeOffset: DEFAULT_LIVING_CONTROLS.birdAltitudeOffset,
      birdFlapSpeed: DEFAULT_LIVING_CONTROLS.birdFlapSpeed,
      birdFlapSweep: DEFAULT_LIVING_CONTROLS.birdFlapSweep,
    });
  }
}

/**
 * Returns the live scalar wind level (0 when Wind is switched off) with smooth
 * multi-octave organic gusts for natural storybook trees, grass, water, and clouds.
 */
export function computeEffectiveSceneWind(
  elapsedSec: number,
  state: LivingSceneControlsState = controlsState
): number {
  if (!state.windEnabled || state.windStrength <= 0.001) return 0;
  const gustT = elapsedSec * 0.55 * state.windSpeed;
  const gustWave =
    0.5 +
    0.32 * Math.sin(gustT) +
    0.18 * Math.sin(gustT * 2.31 + 1.4) +
    0.12 * Math.cos(gustT * 0.67 - 0.8);
  const gustMod = 1.0 + (gustWave - 0.5) * 1.15 * state.windGustiness;
  return Math.max(0, state.windStrength * gustMod);
}

export function toggleHiddenScatterId(id: string): void {
  const exists = controlsState.hiddenScatterIds.includes(id);
  const nextIds = exists
    ? controlsState.hiddenScatterIds.filter((x) => x !== id)
    : [...controlsState.hiddenScatterIds, id];
  updateLivingSceneControls({ hiddenScatterIds: nextIds });
}

export function removeHiddenScatterId(id: string): void {
  if (!controlsState.hiddenScatterIds.includes(id)) return;
  updateLivingSceneControls({
    hiddenScatterIds: controlsState.hiddenScatterIds.filter((x) => x !== id),
  });
}

export function subscribeLivingSceneControls(cb: () => void): () => void {
  controlListeners.add(cb);
  return () => controlListeners.delete(cb);
}

export function useLivingSceneControls(): LivingSceneControlsState {
  const [state, setState] = useState<LivingSceneControlsState>(controlsState);
  useEffect(() => {
    setState(controlsState);
    return subscribeLivingSceneControls(() => setState(controlsState));
  }, []);
  return state;
}

export function getLivingSceneSnapshot(): LivingSceneSnapshot {
  return snapshotState;
}

export function setLivingSceneSnapshot(patch: Partial<LivingSceneSnapshot>): void {
  const next: LivingSceneSnapshot = { ...snapshotState, ...patch };
  if (
    next.fishCount === snapshotState.fishCount &&
    next.dragonflyCount === snapshotState.dragonflyCount &&
    next.birdCount === snapshotState.birdCount &&
    next.source === snapshotState.source
  ) {
    return;
  }
  snapshotState = next;
  emitSnapshot();
}

export function subscribeLivingSceneSnapshot(cb: () => void): () => void {
  snapshotListeners.add(cb);
  return () => snapshotListeners.delete(cb);
}

export function useLivingSceneSnapshot(): LivingSceneSnapshot {
  const [snap, setSnap] = useState<LivingSceneSnapshot>(snapshotState);
  useEffect(() => {
    setSnap(snapshotState);
    return subscribeLivingSceneSnapshot(() => setSnap(snapshotState));
  }, []);
  return snap;
}

export function getLivingControlsVisibilitySignature(state: LivingSceneControlsState): string {
  return `${state.dragonfliesVisible ? 1 : 0}|${state.hiddenScatterIds.slice().sort().join(',')}`;
}

export interface LivingScatterMatrixCache {
  handlesRef: IslandSceneHandles | null;
  savedBatchMatrices: Map<string, { entry: BatchEntryRef; matrix: THREE.Matrix4 }[]>;
}

export function createLivingScatterMatrixCache(): LivingScatterMatrixCache {
  return {
    handlesRef: null,
    savedBatchMatrices: new Map(),
  };
}

export function countDragonfliesInHandles(handles: IslandSceneHandles | null | undefined): number {
  if (!handles) return 0;
  const bodies = handles.group.getObjectByName('WaterDragonfliesBodies') as THREE.InstancedMesh | undefined;
  return bodies && bodies.isInstancedMesh ? bodies.count : 0;
}

/**
 * Smoothly advances accumulated dragonfly drift/flap phase uniforms & applies live
 * size/spread/height offsets with ZERO phase jumps and ZERO GPU rebuilds.
 */
export function syncDragonflyLivingUniforms(
  handles: IslandSceneHandles | null | undefined,
  state: LivingSceneControlsState,
  dt: number
): void {
  if (!handles || !state.dragonfliesVisible) return;
  const bodies = handles.group.getObjectByName('WaterDragonfliesBodies');
  const u = bodies?.userData?.livingUniforms as DragonflyLivingUniforms | undefined;
  if (!u) return;
  const safeDt = Math.min(0.08, Math.max(0.0, dt));
  u.uDfPhase.value += safeDt * 1.25 * state.dragonflySpeed;
  u.uDfWingPhase.value += safeDt * 40.0 * state.dragonflyFlapSpeed;
  u.uDfSize.value = state.dragonflySize;
  u.uDfSpread.value = state.dragonflySpread;
  u.uDfHeight.value = state.dragonflyHeightOffset;
}

/**
 * Applies live visibility toggles for dragonflies and one-off hero scatter set pieces
 * (logs, hero rocks, custom bridges) with zero GPU rebuild.
 */
export function applyLivingVisibilityToHandles(
  handles: IslandSceneHandles | null | undefined,
  state: LivingSceneControlsState,
  cache: LivingScatterMatrixCache
): void {
  if (!handles) return;
  if (cache.handlesRef !== handles) {
    cache.handlesRef = handles;
    cache.savedBatchMatrices.clear();
  }

  const dfBodies = handles.group.getObjectByName('WaterDragonfliesBodies');
  if (dfBodies) dfBodies.visible = state.dragonfliesVisible;
  const dfWings = handles.group.getObjectByName('WaterDragonfliesWings');
  if (dfWings) dfWings.visible = state.dragonfliesVisible;

  const hiddenSet = new Set(state.hiddenScatterIds);

  const syncBatched = (id: string, entries: BatchEntryRef[] | undefined, x: number, y: number, z: number) => {
    if (!entries || entries.length === 0) return;
    const isHidden = hiddenSet.has(id);
    if (isHidden) {
      if (!cache.savedBatchMatrices.has(id)) {
        const saved = entries.map((entry) => {
          const mat = new THREE.Matrix4();
          entry.mesh.getMatrixAt(entry.instanceId, mat);
          return { entry, matrix: mat };
        });
        cache.savedBatchMatrices.set(id, saved);
        for (const entry of entries) {
          hideBatchEntry(entry, x, y - 60, z);
        }
      }
    } else if (cache.savedBatchMatrices.has(id)) {
      const saved = cache.savedBatchMatrices.get(id)!;
      for (const s of saved) {
        setBatchEntryMatrix(s.entry, s.matrix);
      }
      cache.savedBatchMatrices.delete(id);
    }
  };

  for (const tr of handles.choppableTrees ?? []) {
    const isHidden = hiddenSet.has(tr.id);
    if (tr.treeGroup) {
      tr.treeGroup.visible = !isHidden && !tr.chopped;
    } else if (tr.batchedEntries && tr.batchedEntries.length > 0) {
      if (!tr.chopped) syncBatched(tr.id, tr.batchedEntries, tr.x, tr.y, tr.z);
    }
  }

  for (const hs of handles.harvestableScatter ?? []) {
    const isHidden = hiddenSet.has(hs.id);
    if (hs.group) {
      hs.group.visible = !isHidden && !hs.collected;
    } else if (hs.batchedEntries && hs.batchedEntries.length > 0) {
      if (!hs.collected) syncBatched(hs.id, hs.batchedEntries, hs.x, hs.y, hs.z);
    }
  }
}

function humanizeScatterId(item: ScatterItem): string {
  if (item.id === 'glade-hero-log') return 'Mossy Log';
  if (item.id === 'glade-hero-rock') return 'Mossy Rock';
  const cleaned = item.id
    .replace(/^glade-hero-/, '')
    .replace(/^custom-/, '')
    .replace(/[-_]+/g, ' ')
    .replace(/\b\w/g, (m) => m.toUpperCase());
  return cleaned || item.kind;
}

/**
 * Returns ONLY individual, one-off controllable hero set pieces from a level's scatter
 * (e.g. fallen logs, Nigel's log, Tiny's rock, bridges, custom one-off pieces), intentionally
 * excluding mass flora/grass/flowers/ferns/bushes/pebbles/backdrop oaks.
 */
export function getHeroSetPiecesFromLevel(level: GameLevel | null | undefined): HeroSetPieceSummary[] {
  const scatter = level?.terrain?.scatter;
  if (!scatter || scatter.length === 0) return [];
  const results: HeroSetPieceSummary[] = [];

  for (const item of scatter) {
    const idLower = item.id.toLowerCase();
    const isMassBackdrop =
      idLower.startsWith('glade-oak-') ||
      idLower.startsWith('glade-srock-') ||
      idLower.startsWith('glade-step-') ||
      idLower.startsWith('glade-reed-') ||
      idLower.startsWith('glade-cat-') ||
      idLower.startsWith('glade-fern-') ||
      idLower.startsWith('glade-flower-') ||
      idLower.startsWith('glade-bush-') ||
      idLower.startsWith('glade-mush-') ||
      idLower.startsWith('glade-pebble-');
    if (isMassBackdrop) continue;

    const isHero = idLower.includes('hero');
    const isLog = Boolean(item.silvanLogSlice?.enabled) || idLower.includes('log');
    const isBridge = idLower.includes('bridge');
    const isOneOff =
      isHero || isLog || isBridge || idLower.includes('bench') || idLower.includes('stump');

    if (!isOneOff) continue;

    const kind: HeroSetPieceSummary['kind'] = isLog
      ? 'log'
      : item.kind === 'rock'
      ? 'rock'
      : 'prop';
    const sub =
      item.id === 'glade-hero-log'
        ? "One-off set piece · Nigel's log"
        : item.id === 'glade-hero-rock'
        ? "One-off set piece · Tiny's rock"
        : isLog
        ? 'One-off fallen log'
        : kind === 'rock'
        ? 'Hero boulder'
        : 'One-off set piece';

    results.push({
      id: item.id,
      label: humanizeScatterId(item),
      sub,
      x: item.x,
      z: item.z,
      kind,
    });
  }

  return results;
}
