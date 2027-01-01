import * as THREE from 'three';
import type { ScatterItem } from '../../types/maker';
import type { IslandSceneHandles } from '../island/types';

export interface WaterEcoPropItemMeta {
  x: number;
  z: number;
  rotation: number;
  size: number;
}

export interface WaterEcoPropUserData {
  kind: 'cattail' | 'reed' | 'lilypad';
  items: WaterEcoPropItemMeta[];
}

export type ScatterPickResult =
  | {
      kind: 'scatter';
      scatterId: string;
      distance: number;
      point: THREE.Vector3;
    }
  | {
      kind: 'waterEcoProp';
      propKind: 'cattail' | 'reed' | 'lilypad';
      x: number;
      z: number;
      rotation: number;
      size: number;
      distance: number;
      point: THREE.Vector3;
    };

/**
 * Raycasts ONLY the scene's prop containers (custom/hero scatter, instanced/batched scatter,
 * canopy trees, and riverbank water-ecosystem props) — skipping grass blades, terrain, water,
 * and sky so picking logs, cattails, reeds, rocks, and trees is instant and rock-solid in both
 * World Mode and Story Mode.
 */
export function raycastWorldScatterProps(
  raycaster: THREE.Raycaster,
  handles: IslandSceneHandles | null | undefined,
  scatterList: ScatterItem[] | undefined
): ScatterPickResult | null {
  if (!handles) return null;

  const targets: THREE.Object3D[] = [];
  if (handles.customScatterGroups?.visible) {
    targets.push(handles.customScatterGroups);
  }
  if (handles.instancedGroup?.visible) {
    targets.push(handles.instancedGroup);
  }
  if (handles.canopyTreesGroup?.visible) {
    targets.push(handles.canopyTreesGroup);
  }
  const riverEco = handles.getRiverbedEcosystemGroup?.();
  if (riverEco?.visible) {
    targets.push(riverEco);
  }
  if (targets.length === 0) return null;

  const hits = raycaster.intersectObjects(targets, true);
  if (hits.length === 0) return null;

  const list = scatterList ?? [];

  for (const hit of hits) {
    // Skip invisible sub-objects or overlays
    let cur: THREE.Object3D | null = hit.object;
    let skip = false;
    let directScatterId: string | null = null;
    while (cur) {
      if (
        !cur.visible ||
        cur.userData?.isGround ||
        cur.userData?.waterBodyId ||
        cur.userData?.caveId ||
        cur.userData?.isOceanWater ||
        cur.userData?.isWater ||
        cur.userData?.isGrass ||
        cur.userData?.isSurfaceVine ||
        cur.userData?.isMossLichenFilm ||
        cur.userData?.isCaveXRayOverlay
      ) {
        skip = true;
        break;
      }
      if (typeof cur.userData?.scatterId === 'string' && cur.userData.scatterId.length > 0) {
        directScatterId = cur.userData.scatterId;
        break;
      }
      cur = cur.parent;
    }
    if (skip) continue;

    // 1. Direct group/mesh scatterId (sculpted logs, hero cattails, hero rocks, hero mushrooms, canopy trees, custom props)
    if (directScatterId) {
      return {
        kind: 'scatter',
        scatterId: directScatterId,
        distance: hit.distance,
        point: hit.point.clone(),
      };
    }

    // 2. Direct InstancedMesh scatterInstanceIds lookup (batched cattails, etc.)
    if (
      hit.object instanceof THREE.InstancedMesh &&
      Array.isArray(hit.object.userData?.scatterInstanceIds) &&
      typeof hit.instanceId === 'number'
    ) {
      const directId = hit.object.userData.scatterInstanceIds[hit.instanceId];
      if (typeof directId === 'string' && directId.length > 0) {
        return {
          kind: 'scatter',
          scatterId: directId,
          distance: hit.distance,
          point: hit.point.clone(),
        };
      }
    }

    // 3. Auto-generated Riverbank Water Ecosystem props (cattails, reeds, lilypads)
    //    Promotes the clicked individual plant into a real Hero ScatterItem on click!
    const ecoMeta = hit.object.userData?.waterEcoProp as WaterEcoPropUserData | undefined;
    if (ecoMeta && typeof hit.instanceId === 'number') {
      const inst = ecoMeta.items[hit.instanceId];
      if (inst) {
        // If there is already a promoted ScatterItem right here, select it instead of duplicating
        for (let i = 0; i < list.length; i++) {
          const it = list[i];
          if (it.kind === ecoMeta.kind && Math.hypot(it.x - inst.x, it.z - inst.z) <= 0.65) {
            return {
              kind: 'scatter',
              scatterId: it.id,
              distance: hit.distance,
              point: hit.point.clone(),
            };
          }
        }
        return {
          kind: 'waterEcoProp',
          propKind: ecoMeta.kind,
          x: inst.x,
          z: inst.z,
          rotation: inst.rotation,
          size: Math.max(0.45, Math.min(2.6, inst.size || 1)),
          distance: hit.distance,
          point: hit.point.clone(),
        };
      }
    }

    // Skip non-promotable water ecosystem props (pebbles, duckweed, bank grass tufts, dragonflies)
    // so the ray can still pass through to an actual scatter prop behind them
    if (riverEco) {
      let inRiverEco = false;
      let p: THREE.Object3D | null = hit.object;
      while (p) {
        if (p === riverEco) {
          inRiverEco = true;
          break;
        }
        p = p.parent;
      }
      if (inRiverEco) continue;
    }

    // 4. Proximity match for BatchedMesh / InstancedMesh scatter items (reeds, rocks, mushrooms, flowers, ferns, lilypads, trees)
    if (list.length > 0) {
      const hx = hit.point.x;
      const hz = hit.point.z;
      let bestId: string | null = null;
      let bestDist = Infinity;
      for (let i = 0; i < list.length; i++) {
        const it = list[i];
        const maxR = Math.max(1.25, it.size * 1.95);
        const d = Math.hypot(it.x - hx, it.z - hz);
        if (d <= maxR && d < bestDist) {
          bestDist = d;
          bestId = it.id;
        }
      }
      if (bestId) {
        return {
          kind: 'scatter',
          scatterId: bestId,
          distance: hit.distance,
          point: hit.point.clone(),
        };
      }
    }
  }

  return null;
}
