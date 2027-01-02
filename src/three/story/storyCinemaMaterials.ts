import * as THREE from 'three';
import { MeshBasicNodeMaterial, MeshPhysicalNodeMaterial } from 'three/webgpu';
import {
  abs,
  attribute,
  cameraPosition,
  clamp,
  cos,
  diffuseColor,
  dot,
  float,
  materialEmissive,
  materialRoughness,
  max,
  min,
  mix,
  normalize,
  normalLocal,
  normalWorld,
  positionLocal,
  positionWorld,
  pow,
  sin,
  smoothstep,
  uniform,
  vec3,
} from 'three/tsl';
import type { StoryCinemaRenderSettings, StorySssPaintSettings } from '../../types/maker';

export type StoryCinemaMaterialRole = 'skin' | 'furCloth' | 'eye' | 'rigid';

export interface StoryIsolatedLightInput {
  isDirectional: boolean;
  isSpot?: boolean;
  isPanel?: boolean;
  spotCosOuter?: number;
  spotCosInner?: number;
  decay?: number;
  position: [number, number, number];
  dirToLight: [number, number, number];
  colorR: number;
  colorG: number;
  colorB: number;
  falloffDist: number;
}

const MAX_ISO_LIGHT_SLOTS = 4;

function createIsolatedLightSlot() {
  return {
    uPos: uniform(new THREE.Vector3(0, 2, 2)),
    uDir: uniform(new THREE.Vector3(0, 0.7, 0.7).normalize()),
    uColor: uniform(new THREE.Vector3(0, 0, 0)),
    /** x = active (0|1), y = isDirectional (0|1), z = falloffDist, w = decay */
    uParams: uniform(new THREE.Vector4(0, 0, 12, 1.5)),
    /** x = isSpot (0|1), y = spotCosOuter, z = spotCosInner, w = isPanel (0|1) */
    uParams2: uniform(new THREE.Vector4(0, 0.7, 0.9, 0)),
  };
}

type StoryIsolatedLightSlot = ReturnType<typeof createIsolatedLightSlot>;

interface StoryIsolatedLightsBundle {
  slots: StoryIsolatedLightSlot[];
  nodes: Map<string, TslVec3Node>;
}

function getOrCreateIsolatedLightsBundle(root: THREE.Object3D): StoryIsolatedLightsBundle {
  const existing = root.userData.__storyIsoLightsBundle as StoryIsolatedLightsBundle | undefined;
  if (existing) return existing;
  const bundle: StoryIsolatedLightsBundle = {
    slots: Array.from({ length: MAX_ISO_LIGHT_SLOTS }, () => createIsolatedLightSlot()),
    nodes: new Map<string, TslVec3Node>(),
  };
  root.userData.__storyIsoLightsBundle = bundle;
  return bundle;
}

function findUserDataBundle<T>(root: THREE.Object3D, key: string): T | undefined {
  const direct = root.userData[key] as T | undefined;
  if (direct) return direct;
  let found: T | undefined;
  root.traverse((obj) => {
    if (found) return;
    const candidate = obj.userData?.[key] as T | undefined;
    if (candidate) found = candidate;
  });
  if (found) {
    // Cache pointer on parent wrapper so subsequent frames are O(1)
    root.userData[key] = found;
  }
  return found;
}

const MAX_SSS_LIGHT_SLOTS = 4;

function createSssLightSlot() {
  return {
    uPos: uniform(new THREE.Vector3(0, 2, -2)),
    uDir: uniform(new THREE.Vector3(0, 0.3, -1).normalize()),
    uColor: uniform(new THREE.Vector3(0, 0, 0)),
    /** x = active (0|1), y = isDirectional (0|1), z = falloffDist, w = decay */
    uParams: uniform(new THREE.Vector4(0, 0, 18, 1.2)),
    /** x = isSpot (0|1), y = spotCosOuter, z = spotCosInner, w = isPanel (0|1) */
    uParams2: uniform(new THREE.Vector4(0, 0.5, 0.85, 0)),
  };
}

function createSssPaintBundle() {
  return {
    uStrength: uniform(0.0),
    uTint: uniform(new THREE.Color('#FF7442')),
    uPreview: uniform(0.0),
    lights: Array.from({ length: MAX_SSS_LIGHT_SLOTS }, () => createSssLightSlot()),
    node: null as TslVec3Node | null,
  };
}

type StorySssPaintBundle = ReturnType<typeof createSssPaintBundle>;

function getOrCreateSssPaintBundle(root: THREE.Object3D): StorySssPaintBundle {
  const existing = root.userData.__storySssPaintBundle as StorySssPaintBundle | undefined;
  if (existing) return existing;
  const bundle = createSssPaintBundle();
  root.userData.__storySssPaintBundle = bundle;
  return bundle;
}

/**
 * Syncs all active (or solo'd) scene lights into a character's painted SSS uniform slots
 * so SpotLights, PointLights, Panel lights, Rim lights, and the Sun all drive true backlit translucency.
 */
export function syncStoryCharacterSssLights(
  root: THREE.Object3D,
  lights: readonly StoryIsolatedLightInput[]
): void {
  const bundle = findUserDataBundle<StorySssPaintBundle>(root, '__storySssPaintBundle');
  if (!bundle) return;

  const count = Math.min(lights.length, bundle.lights.length);
  for (let i = 0; i < count; i++) {
    const src = lights[i];
    const slot = bundle.lights[i];
    slot.uPos.value.set(src.position[0], src.position[1], src.position[2]);
    slot.uDir.value.set(src.dirToLight[0], src.dirToLight[1], src.dirToLight[2]);
    if (slot.uDir.value.lengthSq() > 0.00001) {
      slot.uDir.value.normalize();
    } else {
      slot.uDir.value.set(0, 0.4, -0.9).normalize();
    }
    slot.uColor.value.set(src.colorR, src.colorG, src.colorB);
    slot.uParams.value.set(
      1.0,
      src.isDirectional ? 1.0 : 0.0,
      Math.max(1.0, src.falloffDist),
      Math.max(0.35, src.decay ?? 1.2)
    );
    slot.uParams2.value.set(
      src.isSpot ? 1.0 : 0.0,
      src.spotCosOuter ?? 0.5,
      src.spotCosInner ?? 0.85,
      src.isPanel ? 1.0 : 0.0
    );
  }
  for (let i = count; i < bundle.lights.length; i++) {
    const slot = bundle.lights[i];
    slot.uParams.value.set(0.0, 0.0, 18.0, 1.2);
    slot.uParams2.value.set(0.0, 0.5, 0.85, 0.0);
    slot.uColor.value.set(0, 0, 0);
  }
}

function getSssPaintEmissiveNode(bundle: StorySssPaintBundle): TslVec3Node {
  if (bundle.node) return bundle.node;
  const viewDir = normalize(cameraPosition.sub(positionWorld).add(vec3(0.0001)));
  const nW = normalize(normalWorld);
  const ndv = clamp(abs(dot(nW, viewDir)), 0.0, 1.0);
  // Guard pow() base >= 0.0001 so WGSL never emits NaN when ndv === 1.0 or dot <= 0
  const fresnelSoft = pow(max(float(1.0).sub(ndv), 0.0001), 1.85);
  const sssMask = clamp(attribute('sssMask', 'float'), 0.0, 1.0);
  const edgeThin = float(0.55).add(fresnelSoft.mul(0.45));

  let litEnergy: TslVec3Node = vec3(0.0);

  for (let i = 0; i < bundle.lights.length; i++) {
    const slot = bundle.lights[i];
    const active = slot.uParams.x;
    const isDir = slot.uParams.y;
    const falloff = max(slot.uParams.z, 1.0);
    const decayExp = max(slot.uParams.w, 0.35);
    const isSpot = slot.uParams2.x;
    const spotCosOuter = slot.uParams2.y;
    const spotCosInner = max(slot.uParams2.z, spotCosOuter.add(0.002));
    const isPanel = slot.uParams2.w;

    const toLight = slot.uPos.sub(positionWorld);
    const dist = max(dot(toLight, toLight), 0.0001).sqrt();
    const ptDir = toLight.div(dist);
    const lDir = normalize(mix(ptDir, slot.uDir, isDir));
    const ptLin = clamp(float(1.0).sub(dist.div(falloff)), 0.0, 1.0);
    const ptAtten = pow(max(ptLin, 0.0001), decayExp).mul(smoothstep(0.0, 0.02, ptLin));
    const angleCos = dot(ptDir, normalize(slot.uDir));
    const spotCone = smoothstep(spotCosOuter.sub(0.18), spotCosInner, angleCos);
    const spotFactor = mix(float(1.0), spotCone, isSpot);
    const panelFacing = smoothstep(-0.2, 0.45, dot(ptDir, normalize(slot.uDir)));
    const panelFactor = mix(float(1.0), panelFacing, isPanel);
    const atten = mix(ptAtten, float(1.0), isDir).mul(spotFactor).mul(panelFactor).mul(active);

    // Direct through-ear transmission (strongest when light is directly behind the painted ear/snout)
    const directDot = dot(viewDir, lDir.negate());
    const directThrough = pow(max(directDot, 0.0001), 1.4).mul(smoothstep(-0.08, 0.08, directDot));
    // Normal-distorted subsurface scatter (wraps warmly across the curved edge of the ear)
    const distortBack = normalize(lDir.add(nW.mul(0.28))).negate();
    const curvedDot = dot(viewDir, distortBack);
    const curvedBack = pow(max(curvedDot, 0.0001), 1.7).mul(smoothstep(-0.08, 0.08, curvedDot));
    // Gentle back-side ambient scatter so thin backlit ears never clip flat black at oblique angles
    const backHemisphere = max(0.0, dot(nW, lDir).negate().add(0.45)).mul(0.38);

    const transFactor = directThrough.mul(0.95).add(curvedBack.mul(0.85)).add(backHemisphere);
    litEnergy = litEnergy.add(slot.uColor.mul(transFactor).mul(atten));
  }

  // Luminous translucent flesh/ear tint (lifted above dark fur albedo so dark brown/black ears still glow!)
  const glowColor = mix(diffuseColor.rgb, vec3(1.0), 0.78).mul(bundle.uTint);
  const backlit = glowColor
    .mul(min(litEnergy, vec3(3.2)))
    .mul(edgeThin)
    .mul(sssMask)
    .mul(bundle.uStrength);

  // Orange paint mask preview is rendered by a dedicated MeshBasicNodeMaterial overlay mesh
  // so it is 100% immune to dark albedo, lighting solo, and tone mapping.
  bundle.node = min(backlit, vec3(2.4));
  return bundle.node;
}

export function resolveStorySssMeshKey(mesh: THREE.Mesh, fallbackIdx: number): string {
  const raw = (mesh.name || `Mesh_${fallbackIdx}`).trim();
  const geoPart = mesh.geometry?.name ? `_${mesh.geometry.name.trim()}` : '';
  return `${raw}${geoPart}`.toLowerCase().replace(/[^a-z0-9]+/g, '_') || `mesh_${fallbackIdx}`;
}

export function ensureGeometrySssMaskAttribute(geom: THREE.BufferGeometry): THREE.BufferAttribute | null {
  const pos = geom.getAttribute('position');
  if (!pos || pos.count <= 0) return null;
  const existing = geom.getAttribute('sssMask');
  if (existing && existing.count === pos.count) {
    return existing as THREE.BufferAttribute;
  }
  const attr = new THREE.BufferAttribute(new Float32Array(pos.count), 1);
  geom.setAttribute('sssMask', attr);
  return attr;
}

function createSssMaskOverlayMaterial(): MeshBasicNodeMaterial {
  const maskAttr = clamp(attribute('sssMask', 'float'), 0.0, 1.0);
  const fillMask = smoothstep(0.02, 0.35, maskAttr);
  // Bright orange boundary rim around painted SSS regions so edges are unmistakable
  const edgeBand = smoothstep(0.02, 0.18, maskAttr).mul(
    float(1.0).sub(smoothstep(0.32, 0.72, maskAttr))
  );

  const mat = new MeshBasicNodeMaterial({
    transparent: true,
    depthWrite: false,
    depthTest: true,
    side: THREE.DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
    toneMapped: false,
  });
  const nLocal = normalize(normalLocal);
  mat.positionNode = positionLocal.add(nLocal.mul(0.0028));
  mat.colorNode = mix(vec3(1.0, 0.42, 0.04), vec3(1.0, 0.78, 0.14), clamp(edgeBand.mul(1.2), 0.0, 1.0));
  mat.opacityNode = clamp(fillMask.mul(0.62).add(edgeBand.mul(0.55)), 0.0, 0.92);
  return mat;
}

/**
 * Attaches (or reuses) a lightweight MeshBasicNodeMaterial overlay SkinnedMesh/Mesh sharing the
 * source mesh's vertex buffers and `sssMask` attribute — matching the proven characterSegmentOverlay
 * pattern so painted orange areas are always crisp and visible regardless of lighting or solo mode.
 */
function ensureSssMaskOverlayMesh(srcMesh: THREE.Mesh, sharedMat: MeshBasicNodeMaterial): THREE.Mesh | null {
  if (srcMesh.userData?.isStorySssOverlay) return null;
  const existing = srcMesh.userData.__storySssOverlayMesh as THREE.Mesh | undefined;
  if (existing && existing.parent === srcMesh.parent) {
    return existing;
  }
  const srcGeo = srcMesh.geometry;
  const posAttr = srcGeo?.getAttribute('position');
  const normAttr = srcGeo?.getAttribute('normal');
  const sssAttr = ensureGeometrySssMaskAttribute(srcGeo);
  if (!srcGeo || !posAttr || !normAttr || !sssAttr || !srcMesh.parent) return null;

  const isSkinned = Boolean((srcMesh as THREE.SkinnedMesh).isSkinnedMesh);
  const skinIdxAttr = srcGeo.getAttribute('skinIndex');
  const skinWtAttr = srcGeo.getAttribute('skinWeight');
  const idxAttr = srcGeo.getIndex();

  const overlayGeo = new THREE.BufferGeometry();
  overlayGeo.setAttribute('position', posAttr);
  overlayGeo.setAttribute('normal', normAttr);
  overlayGeo.setAttribute('sssMask', sssAttr);
  if (idxAttr) overlayGeo.setIndex(idxAttr);
  if (isSkinned && skinIdxAttr && skinWtAttr) {
    overlayGeo.setAttribute('skinIndex', skinIdxAttr);
    overlayGeo.setAttribute('skinWeight', skinWtAttr);
  }
  if (srcGeo.morphAttributes?.position && srcGeo.morphAttributes.position.length > 0) {
    overlayGeo.morphAttributes.position = srcGeo.morphAttributes.position;
    if (srcGeo.morphAttributes.normal) {
      overlayGeo.morphAttributes.normal = srcGeo.morphAttributes.normal;
    }
    overlayGeo.morphTargetsRelative = Boolean(srcGeo.morphTargetsRelative);
  }

  let overlayMesh: THREE.Mesh;
  if (isSkinned && (srcMesh as THREE.SkinnedMesh).skeleton && skinIdxAttr && skinWtAttr) {
    const srcSkinned = srcMesh as THREE.SkinnedMesh;
    const skOverlay = new THREE.SkinnedMesh(overlayGeo, sharedMat);
    skOverlay.bind(srcSkinned.skeleton, srcSkinned.bindMatrix);
    overlayMesh = skOverlay;
  } else {
    overlayMesh = new THREE.Mesh(overlayGeo, sharedMat);
  }

  overlayMesh.position.copy(srcMesh.position);
  overlayMesh.quaternion.copy(srcMesh.quaternion);
  overlayMesh.scale.copy(srcMesh.scale);
  if (srcMesh.morphTargetInfluences) {
    overlayMesh.morphTargetInfluences = srcMesh.morphTargetInfluences;
    overlayMesh.morphTargetDictionary = srcMesh.morphTargetDictionary;
  }
  overlayMesh.name = `${srcMesh.name || 'Mesh'}_SssMaskOverlay`;
  overlayMesh.userData.noVertexPaint = true;
  overlayMesh.userData.isStorySssOverlay = true;
  overlayMesh.raycast = () => {};
  overlayMesh.frustumCulled = false;
  overlayMesh.renderOrder = 4;
  overlayMesh.castShadow = false;
  overlayMesh.receiveShadow = false;
  overlayMesh.visible = false;

  srcMesh.parent.add(overlayMesh);
  srcMesh.userData.__storySssOverlayMesh = overlayMesh;
  return overlayMesh;
}

const _sssTmpScale = new THREE.Vector3();
const _sssAdjacencyCache = new WeakMap<THREE.BufferGeometry, number[][]>();

/**
 * Builds (and caches per geometry) a fast 1-ring vertex adjacency graph including
 * UV-seam-split coincident vertices so Soften feathers smoothly without seams or edge artifacts.
 */
function getSssGeometryAdjacency(geom: THREE.BufferGeometry): number[][] {
  const cached = _sssAdjacencyCache.get(geom);
  if (cached) return cached;

  const pos = geom.getAttribute('position') as THREE.BufferAttribute | undefined;
  const count = pos?.count ?? 0;
  const adjSet: Array<Set<number>> = Array.from({ length: count }, () => new Set<number>());

  if (pos && count > 0) {
    const link = (a: number, b: number) => {
      if (a === b || a < 0 || b < 0 || a >= count || b >= count) return;
      adjSet[a].add(b);
      adjSet[b].add(a);
    };

    const idx = geom.getIndex();
    if (idx) {
      for (let i = 0; i + 2 < idx.count; i += 3) {
        const a = idx.getX(i);
        const b = idx.getX(i + 1);
        const c = idx.getX(i + 2);
        link(a, b);
        link(b, c);
        link(c, a);
      }
    } else {
      for (let i = 0; i + 2 < count; i += 3) {
        link(i, i + 1);
        link(i + 1, i + 2);
        link(i + 2, i);
      }
    }

    // Bridge UV/normal seam-split duplicate vertices at identical 3D positions
    const seamBuckets = new Map<string, number[]>();
    for (let i = 0; i < count; i++) {
      const k = `${Math.round(pos.getX(i) * 2000)}|${Math.round(pos.getY(i) * 2000)}|${Math.round(pos.getZ(i) * 2000)}`;
      let bucket = seamBuckets.get(k);
      if (!bucket) {
        bucket = [i];
        seamBuckets.set(k, bucket);
      } else {
        bucket.push(i);
      }
    }
    for (const bucket of seamBuckets.values()) {
      if (bucket.length < 2 || bucket.length > 8) continue;
      for (let p = 0; p < bucket.length; p++) {
        for (let q = p + 1; q < bucket.length; q++) {
          link(bucket[p], bucket[q]);
        }
      }
    }
  }

  const adj = adjSet.map((s) => Array.from(s));
  _sssAdjacencyCache.set(geom, adj);
  return adj;
}

/**
 * Stamps a soft spherical brush directly onto a mesh's vertex `sssMask` attribute
 * in rest/local space (supports paint, soften/feather, erase, and L/R symmetry).
 * Returns true if any vertex changed.
 */
export function stampSssMaskOnMesh(
  mesh: THREE.Mesh,
  hitFaceVertexIndex: number,
  hitWorldPoint: THREE.Vector3,
  worldRadius: number,
  mode: 'paint' | 'soften' | 'erase',
  symmetry: boolean,
  strengthStep = 0.42
): boolean {
  const pos = mesh.geometry.getAttribute('position') as THREE.BufferAttribute | undefined;
  const attr = ensureGeometrySssMaskAttribute(mesh.geometry);
  if (!pos || !attr || pos.count === 0) return false;

  mesh.getWorldScale(_sssTmpScale);
  const avgScale = Math.max(0.0005, (Math.abs(_sssTmpScale.x) + Math.abs(_sssTmpScale.y) + Math.abs(_sssTmpScale.z)) / 3);
  const localRadius = Math.max(0.00025, worldRadius / avgScale);
  const localR2 = localRadius * localRadius;

  let cx = 0;
  let cy = 0;
  let cz = 0;
  if ((mesh as THREE.SkinnedMesh).isSkinnedMesh && hitFaceVertexIndex >= 0 && hitFaceVertexIndex < pos.count) {
    // Use rest/bind-pose vertex coordinate so brush stays locked to the anatomical ear/snout regardless of pose
    cx = pos.getX(hitFaceVertexIndex);
    cy = pos.getY(hitFaceVertexIndex);
    cz = pos.getZ(hitFaceVertexIndex);
  } else {
    const localPt = mesh.worldToLocal(hitWorldPoint.clone());
    cx = localPt.x;
    cy = localPt.y;
    cz = localPt.z;
  }

  const arr = attr.array as Float32Array;
  let changed = false;

  if (mode === 'soften') {
    const adj = getSssGeometryAdjacency(mesh.geometry);
    const affected: Array<{ idx: number; next: number }> = [];
    for (let i = 0; i < pos.count; i++) {
      const vx = pos.getX(i);
      const vy = pos.getY(i);
      const vz = pos.getZ(i);

      const dx = vx - cx;
      const dy = vy - cy;
      const dz = vz - cz;
      let d2 = dx * dx + dy * dy + dz * dz;

      if (symmetry) {
        const mdx = vx + cx;
        const md2 = mdx * mdx + dy * dy + dz * dz;
        if (md2 < d2) d2 = md2;
      }

      if (d2 >= localR2) continue;
      const neighbors = adj[i];
      if (!neighbors || neighbors.length === 0) continue;

      let sum = 0;
      for (let n = 0; n < neighbors.length; n++) {
        sum += arr[neighbors[n]];
      }
      const neighborAvg = sum / neighbors.length;
      const t = Math.sqrt(d2) / localRadius;
      const falloff = (1 - t) * (1 - t);
      const prev = arr[i];
      const blend = THREE.MathUtils.clamp(strengthStep * falloff, 0, 0.85);
      const next = THREE.MathUtils.clamp(prev + (neighborAvg - prev) * blend, 0, 1);
      if (Math.abs(next - prev) > 0.0015) {
        affected.push({ idx: i, next });
      }
    }

    if (affected.length > 0) {
      for (let k = 0; k < affected.length; k++) {
        arr[affected[k].idx] = affected[k].next;
      }
      changed = true;
    }
  } else {
    const sign = mode === 'erase' ? -1 : 1;
    let nearestIdx = -1;
    let nearestD2 = Infinity;

    for (let i = 0; i < pos.count; i++) {
      const vx = pos.getX(i);
      const vy = pos.getY(i);
      const vz = pos.getZ(i);

      const dx = vx - cx;
      const dy = vy - cy;
      const dz = vz - cz;
      let d2 = dx * dx + dy * dy + dz * dz;

      if (symmetry) {
        const mdx = vx + cx;
        const md2 = mdx * mdx + dy * dy + dz * dz;
        if (md2 < d2) d2 = md2;
      }

      if (d2 < nearestD2) {
        nearestD2 = d2;
        nearestIdx = i;
      }

      if (d2 >= localR2) continue;
      const t = Math.sqrt(d2) / localRadius;
      const falloff = (1 - t) * (1 - t);
      const prev = arr[i];
      const next = THREE.MathUtils.clamp(prev + sign * strengthStep * falloff, 0, 1);
      if (Math.abs(next - prev) > 0.002) {
        arr[i] = next;
        changed = true;
      }
    }

    // Fallback for micro-brushes on coarse mesh triangles: gently dab the hit/nearest vertex
    if (!changed && nearestIdx >= 0 && nearestD2 < localR2 * 9) {
      const prev = arr[nearestIdx];
      const next = THREE.MathUtils.clamp(prev + sign * strengthStep * 0.7, 0, 1);
      if (Math.abs(next - prev) > 0.002) {
        arr[nearestIdx] = next;
        changed = true;
      }
    }
  }

  if (changed) {
    attr.needsUpdate = true;
  }
  return changed;
}

/** Extracts compact sparse [vertexIndex, byte0to255, ...] masks across all character meshes. */
export function extractStorySssPaintMasks(root: THREE.Object3D): Record<string, number[]> {
  const masks: Record<string, number[]> = {};
  let idx = 0;
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh || !mesh.geometry || mesh.userData?.isStorySssOverlay) return;
    idx += 1;
    const attr = mesh.geometry.getAttribute('sssMask') as THREE.BufferAttribute | undefined;
    if (!attr) return;
    const arr = attr.array as Float32Array;
    const pairs: number[] = [];
    for (let i = 0; i < arr.length; i++) {
      const v = Math.round(THREE.MathUtils.clamp(arr[i], 0, 1) * 255);
      if (v > 2) {
        pairs.push(i, v);
      }
    }
    if (pairs.length > 0) {
      const key = (mesh.userData.__storySssKey as string | undefined) ?? resolveStorySssMeshKey(mesh, idx);
      mesh.userData.__storySssKey = key;
      masks[key] = pairs;
    }
  });
  return masks;
}

/** Syncs a character's saved SSS paint settings & live preview overlay onto its GPU uniforms + vertex buffers. */
export function syncStoryCharacterSssPaint(
  root: THREE.Object3D,
  sssPaint: StorySssPaintSettings | undefined,
  isPreviewActive: boolean,
  applyVertexData = false
): void {
  const bundle = findUserDataBundle<StorySssPaintBundle>(root, '__storySssPaintBundle');
  if (bundle) {
    const active = Boolean(sssPaint?.enabled && sssPaint.strength > 0.01);
    bundle.uStrength.value = active ? THREE.MathUtils.clamp(sssPaint!.strength, 0, 2.5) : 0.0;
    bundle.uTint.value.set(sssPaint?.tint || '#FF7442');
    bundle.uPreview.value = isPreviewActive ? 1.0 : 0.0;
  }

  let sharedOverlayMat = root.userData.__storySssOverlayMat as MeshBasicNodeMaterial | undefined;
  if (isPreviewActive && !sharedOverlayMat) {
    sharedOverlayMat = createSssMaskOverlayMaterial();
    root.userData.__storySssOverlayMat = sharedOverlayMat;
  }

  const savedMasks = sssPaint?.masks ?? {};
  const paintableMeshes: THREE.Mesh[] = [];
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh || !mesh.geometry || mesh.userData?.isStorySssOverlay) return;
    if (mesh.userData?.noVertexPaint) return;
    paintableMeshes.push(mesh);
  });

  for (let i = 0; i < paintableMeshes.length; i++) {
    const mesh = paintableMeshes[i];
    if (applyVertexData) {
      const key = (mesh.userData.__storySssKey as string | undefined) ?? resolveStorySssMeshKey(mesh, i + 1);
      mesh.userData.__storySssKey = key;
      const attr = ensureGeometrySssMaskAttribute(mesh.geometry);
      if (attr) {
        const arr = attr.array as Float32Array;
        arr.fill(0);
        const pairs = savedMasks[key];
        if (pairs && pairs.length >= 2) {
          for (let p = 0; p < pairs.length - 1; p += 2) {
            const vi = pairs[p];
            const val = pairs[p + 1];
            if (vi >= 0 && vi < arr.length) {
              arr[vi] = THREE.MathUtils.clamp(val / 255, 0, 1);
            }
          }
        }
        attr.needsUpdate = true;
      }
    }

    // Toggle dedicated orange mask overlay mesh (created lazily the first time SSS paint mode opens)
    let overlay = mesh.userData.__storySssOverlayMesh as THREE.Mesh | undefined;
    if (isPreviewActive && !overlay && sharedOverlayMat) {
      overlay = ensureSssMaskOverlayMesh(mesh, sharedOverlayMat) ?? undefined;
    }
    if (overlay) {
      overlay.visible = isPreviewActive && mesh.visible;
      if (overlay.visible && overlay.parent === mesh.parent) {
        overlay.position.copy(mesh.position);
        overlay.quaternion.copy(mesh.quaternion);
        overlay.scale.copy(mesh.scale);
      }
    }
  }
}

function getIsolatedLightsEmissiveNode(
  bundle: StoryIsolatedLightsBundle,
  role: StoryCinemaMaterialRole,
  isEyelid: boolean
): TslVec3Node {
  const key = `${role}::${isEyelid ? 'lid' : 'std'}`;
  const cached = bundle.nodes.get(key);
  if (cached) return cached;

  const viewDir = normalize(cameraPosition.sub(positionWorld).add(vec3(0.0001)));
  const nW = normalize(normalWorld);
  const ndv = clamp(abs(dot(nW, viewDir)), 0.0, 1.0);
  const fresnelSoft = pow(float(1.0).sub(ndv), 2.35);

  let total: TslVec3Node = vec3(0.0);

  for (let i = 0; i < bundle.slots.length; i++) {
    const slot = bundle.slots[i];
    const active = slot.uParams.x;
    const isDir = slot.uParams.y;
    const falloff = max(slot.uParams.z, 0.5);
    const decayExp = max(slot.uParams.w, 0.4);
    const isSpot = slot.uParams2.x;
    const spotCosOuter = slot.uParams2.y;
    const spotCosInner = max(slot.uParams2.z, spotCosOuter.add(0.002));
    const isPanel = slot.uParams2.w;

    const toLight = slot.uPos.sub(positionWorld);
    const dist = max(dot(toLight, toLight), 0.0001).sqrt();
    const ptDir = toLight.div(dist);
    const lDir = normalize(mix(ptDir, slot.uDir, isDir));
    const ptAtten = pow(clamp(float(1.0).sub(dist.div(falloff)), 0.0, 1.0), decayExp);
    const angleCos = dot(ptDir, normalize(slot.uDir));
    const spotCone = smoothstep(spotCosOuter, spotCosInner, angleCos);
    const spotFactor = mix(float(1.0), spotCone, isSpot);
    const panelFacing = smoothstep(-0.15, 0.45, dot(ptDir, normalize(slot.uDir)));
    const panelFactor = mix(float(1.0), panelFacing, isPanel);
    const atten = mix(ptAtten, float(1.0), isDir).mul(spotFactor).mul(panelFactor).mul(active);

    if (role === 'eye') {
      // Wet cornea specular catchlight only (no chalky diffuse blow-out over iris/pupil)
      const halfV = normalize(lDir.add(viewDir));
      const specExp = mix(84.0, 28.0, isPanel);
      const glint = pow(max(0.0, dot(nW, halfV)), specExp).mul(mix(0.95, 0.65, isPanel));
      total = total.add(slot.uColor.mul(glint).mul(atten));
    } else {
      const ndl = dot(nW, lDir);
      const baseWrap = isEyelid ? 0.16 : role === 'furCloth' ? 0.28 : 0.24;
      const wrap = mix(float(baseWrap), float(0.45), isPanel);
      const wrappedNdl = clamp(ndl.add(wrap).div(float(1.0).add(wrap)), 0.0, 1.0);
      const litDiffuse = diffuseColor.rgb.mul(slot.uColor).mul(wrappedNdl).mul(0.55);

      if (isEyelid) {
        // Eyelids stay strictly matte: diffuse only, zero rim/specular boost
        total = total.add(litDiffuse.mul(atten));
      } else {
        const rimMask = smoothstep(-0.45, 0.55, ndl).mul(fresnelSoft);
        const rimTint = mix(diffuseColor.rgb.mul(1.15).add(vec3(0.08)), vec3(1.0), 0.45);
        const rimBoost = rimTint
          .mul(slot.uColor)
          .mul(rimMask)
          .mul(role === 'furCloth' ? 0.55 : 0.38);
        total = total.add(litDiffuse.add(rimBoost).mul(atten));
      }
    }
  }

  const clamped = role === 'eye' ? min(total, vec3(1.8)) : min(total, vec3(2.8));
  bundle.nodes.set(key, clamped);
  return clamped;
}

/**
 * Updates per-character isolated lights (max 4 active slots) in place with zero allocations.
 */
export function syncStoryCharacterIsolatedLights(
  root: THREE.Object3D,
  lights: readonly StoryIsolatedLightInput[]
): void {
  const bundle = findUserDataBundle<StoryIsolatedLightsBundle>(root, '__storyIsoLightsBundle');
  if (!bundle) return;

  const count = Math.min(lights.length, bundle.slots.length);
  for (let i = 0; i < count; i++) {
    const src = lights[i];
    const slot = bundle.slots[i];
    slot.uPos.value.set(src.position[0], src.position[1], src.position[2]);
    slot.uDir.value.set(src.dirToLight[0], src.dirToLight[1], src.dirToLight[2]);
    if (slot.uDir.value.lengthSq() > 0.00001) {
      slot.uDir.value.normalize();
    } else {
      slot.uDir.value.set(0, 0.7, 0.7).normalize();
    }
    slot.uColor.value.set(src.colorR, src.colorG, src.colorB);
    slot.uParams.value.set(
      1.0,
      src.isDirectional ? 1.0 : 0.0,
      Math.max(0.5, src.falloffDist),
      Math.max(0.4, src.decay ?? 1.5)
    );
    slot.uParams2.value.set(
      src.isSpot ? 1.0 : 0.0,
      src.spotCosOuter ?? 0.7,
      src.spotCosInner ?? 0.9,
      src.isPanel ? 1.0 : 0.0
    );
  }
  for (let i = count; i < bundle.slots.length; i++) {
    const slot = bundle.slots[i];
    slot.uParams.value.set(0.0, 0.0, 12.0, 1.5);
    slot.uParams2.value.set(0.0, 0.7, 0.9, 0.0);
    slot.uColor.value.set(0, 0, 0);
  }
}

function createSharedUniforms() {
  return {
    uKeyDir: uniform(new THREE.Vector3(0.45, 0.72, 0.52).normalize()),
    uKeyColor: uniform(new THREE.Color('#FFF4DE')),
    uRimDir: uniform(new THREE.Vector3(-0.62, 0.48, -0.62).normalize()),
    uRimColor: uniform(new THREE.Color('#FFE4A8')),
    uSssStrength: uniform(0.0),
    uSssTint: uniform(new THREE.Color('#E86442')),
    uSssWrap: uniform(0.48),
    uVelvetStrength: uniform(0.0),
    uWetEyesStrength: uniform(0.0),
    // Phase 3: Tactile Miniature Micro-Surface & Ground Contact Bounce
    uTactileGrainStrength: uniform(0.0),
    uGroundBounceStrength: uniform(0.0),
    uGroundBounceColor: uniform(new THREE.Color('#5A7D3A')),
  };
}

export type StoryCinemaMaterialUniforms = ReturnType<typeof createSharedUniforms>;

type TslVec3Node = typeof normalWorld;
type TslFloatNode = typeof normalWorld.x;

let _sharedUniforms: StoryCinemaMaterialUniforms | null = null;
const _roleEmissiveCache = new Map<StoryCinemaMaterialRole, TslVec3Node>();
const _roleRoughnessDeltaCache = new Map<StoryCinemaMaterialRole, TslFloatNode>();

export function getStoryCinemaMaterialUniforms(): StoryCinemaMaterialUniforms {
  if (_sharedUniforms) return _sharedUniforms;
  _sharedUniforms = createSharedUniforms();
  return _sharedUniforms;
}

/**
 * Updates shared Phase 2 character shader uniforms once per frame (zero allocations).
 */
export function syncStoryCinemaMaterialUniforms(
  cinema: StoryCinemaRenderSettings,
  keyDir: THREE.Vector3,
  keyColor: THREE.Color,
  rimDir: THREE.Vector3,
  rimColor: THREE.Color
): void {
  const u = getStoryCinemaMaterialUniforms();
  u.uKeyDir.value.copy(keyDir).normalize();
  u.uKeyColor.value.copy(keyColor);
  u.uRimDir.value.copy(rimDir).normalize();
  u.uRimColor.value.copy(rimColor);

  u.uSssStrength.value = cinema.skinSssEnabled
    ? THREE.MathUtils.clamp(cinema.skinSssStrength ?? 0.55, 0, 1.5)
    : 0;
  u.uSssTint.value.set(cinema.skinSssTint || '#E86442');
  u.uSssWrap.value = THREE.MathUtils.clamp(cinema.skinSssWrap ?? 0.48, 0.1, 0.9);
  u.uVelvetStrength.value = cinema.velvetSheenEnabled
    ? THREE.MathUtils.clamp(cinema.velvetSheenStrength ?? 0.62, 0, 1.4)
    : 0;
  u.uWetEyesStrength.value = cinema.wetEyesEnabled ? 1.0 : 0.0;
  u.uTactileGrainStrength.value = cinema.tactileGrainEnabled
    ? THREE.MathUtils.clamp(cinema.tactileGrainStrength ?? 0.62, 0, 1.5)
    : 0;
  u.uGroundBounceStrength.value = cinema.groundBounceEnabled
    ? THREE.MathUtils.clamp(cinema.groundBounceStrength ?? 0.55, 0, 1.5)
    : 0;
  u.uGroundBounceColor.value.set(cinema.groundBounceColor || '#5A7D3A');
}

const EYELID_RE =
  /(?:eyelid|(?:upper|lower|top|bot|bottom|left|right|eye)[_\-\s]?lid|(?:^|[^a-z])lid(?=$|[^a-z]|[A-Z])|blink|eyecap|eye[_\-\s]?cap)/i;
const EYE_INCLUDE_RE = /(eye|cornea|iris|sclera|pupil|eyeball)/i;
const EYE_EXCLUDE_RE =
  /(?:eyelid|(?:upper|lower|top|bot|bottom|left|right|eye)[_\-\s]?lid|(?:^|[^a-z])lid(?=$|[^a-z]|[A-Z])|blink|eyecap|eye[_\-\s]?cap|eyebrow|eyelash|brow|lash|socket|glass|frame|rim|spectacle)/i;
const FUR_CLOTH_RE =
  /(fur|coat|tuft|fuzz|plume|mane|wool|fleece|velvet|felt|cape|cloak|tunic|shirt|pants|trouser|dress|skirt|hood|hat|scarf|hair|brow|lash|tail|wing|feather|cloth|fabric|vest|sleeve|collar|glove|mitten|leaf|foliage|petal)/i;
const RIGID_RE =
  /(teeth|tooth|fang|claw|nail|horn|antler|metal|buckle|armor|armour|sword|shield|glass|lens|frame|shoe|boot|sole|belt|button|gem|jewel|crown|blade|staff|wand|wood|bark|rock|stone)/i;

function isEyelidObject(mesh: THREE.Mesh, mat: THREE.Material): boolean {
  const combined = `${mesh.name || ''} ${mesh.parent?.name || ''} ${mat.name || ''}`;
  return EYELID_RE.test(combined);
}

/**
 * Classifies a character mesh/material so skin receives warm SSS, fur/fabric receives
 * velvety peach-fuzz sheen, eyes receive wet cornea sparkle, and metals/teeth stay crisp.
 */
export function classifyStoryCharacterMaterialRole(
  mesh: THREE.Mesh,
  mat: THREE.Material
): StoryCinemaMaterialRole {
  const meshName = mesh.name || '';
  const parentName = mesh.parent?.name || '';
  const matName = mat.name || '';
  const combined = `${meshName} ${parentName} ${matName}`;

  if (EYE_INCLUDE_RE.test(combined) && !EYE_EXCLUDE_RE.test(combined)) {
    return 'eye';
  }
  const std = mat as THREE.MeshStandardMaterial;
  // In glTF 2.0, metallicFactor defaults to 1.0 whenever a metallicRoughnessTexture (metalnessMap) is present,
  // even when the character is 100% skin/fur/fabric. Only infer pure metal from scalar metalness without a map.
  if (!std.metalnessMap && typeof std.metalness === 'number' && std.metalness >= 0.45) {
    return 'rigid';
  }
  if (RIGID_RE.test(combined)) {
    return 'rigid';
  }
  if (FUR_CLOTH_RE.test(combined)) {
    return 'furCloth';
  }
  return 'skin';
}

function getRoleCinemaEmissiveNode(role: StoryCinemaMaterialRole): TslVec3Node {
  const cached = _roleEmissiveCache.get(role);
  if (cached) return cached;

  const u = getStoryCinemaMaterialUniforms();
  const viewDir = normalize(cameraPosition.sub(positionWorld).add(vec3(0.0001)));
  const nW = normalize(normalWorld);
  const keyDir = normalize(u.uKeyDir);
  const rimDir = normalize(u.uRimDir);

  const ndv = clamp(abs(dot(nW, viewDir)), 0.0, 1.0);
  const ndlKey = dot(nW, keyDir);
  const ndlRim = dot(nW, rimDir);
  const fresnelSoft = pow(float(1.0).sub(ndv), 2.4);
  const fresnelVelvet = pow(float(1.0).sub(ndv), 3.15);

  let extra: TslVec3Node;

  // Phase 3: Miniature Ground Contact Bounce (warm mossy/earthen light reflecting upward onto chins, bellies & undersides)
  const downFacing = float(1.0).sub(smoothstep(-0.88, 0.12, nW.y));
  const lowHeightMask = float(1.0).sub(smoothstep(0.25, 2.8, positionWorld.y)).mul(0.55).add(0.45);
  const groundBounce = diffuseColor.rgb
    .mul(mix(u.uGroundBounceColor, vec3(1.0), 0.18))
    .mul(downFacing)
    .mul(lowHeightMask)
    .mul(u.uGroundBounceStrength);

  if (role === 'eye') {
    // Living wet cornea catchlight: subtle dual specular sparkle from key + rim lights
    const halfKey = normalize(keyDir.add(viewDir));
    const halfRim = normalize(rimDir.add(viewDir));
    const glintKey = pow(max(0.0, dot(nW, halfKey)), 96.0).mul(0.85);
    const glintRim = pow(max(0.0, dot(nW, halfRim)), 64.0).mul(0.38);
    const skyGlint = pow(max(0.0, dot(nW, normalize(vec3(0.18, 0.88, 0.42).add(viewDir)))), 42.0).mul(0.26);
    const corneaSparkle = u.uKeyColor
      .mul(glintKey)
      .add(u.uRimColor.mul(glintRim))
      .add(vec3(0.92, 0.96, 1.0).mul(skyGlint))
      .mul(u.uWetEyesStrength);
    extra = min(corneaSparkle, vec3(0.95));
  } else if (role === 'skin') {
    // 1. Half-Lambert wrapped terminator SSS: turns harsh grey shadow borders into warm rosy skin
    const wrap = clamp(u.uSssWrap, 0.1, 0.9);
    const wrappedKey = clamp(ndlKey.add(wrap).div(float(1.0).add(wrap)), 0.0, 1.0);
    const directKey = max(0.0, ndlKey);
    const terminatorBand = clamp(wrappedKey.sub(directKey), 0.0, 0.72);
    const terminatorScatter = diffuseColor.rgb
      .mul(mix(vec3(1.0), u.uSssTint, 0.78))
      .mul(u.uKeyColor)
      .mul(terminatorBand)
      .mul(0.58);

    // 2. View-dependent backlit translucency (glows warmly through ears, nose tip, fingers & cheeks)
    const backKeyDir = normalize(keyDir.add(nW.mul(0.42))).negate();
    const backRimDir = normalize(rimDir.add(nW.mul(0.42))).negate();
    const backKey = pow(max(0.0, dot(viewDir, backKeyDir)), 2.8);
    const backRim = pow(max(0.0, dot(viewDir, backRimDir)), 2.6);
    const edgeThickness = float(0.28).add(fresnelSoft.mul(0.72));
    const backlitGlow = diffuseColor.rgb
      .mul(u.uSssTint)
      .mul(
        u.uKeyColor
          .mul(backKey.mul(0.65))
          .add(u.uRimColor.mul(backRim.mul(0.52)))
      )
      .mul(edgeThickness);

    const sssTotal = terminatorScatter.add(backlitGlow).mul(u.uSssStrength);

    // 3. Gentle peach-fuzz skin sheen at grazing angles (Pixar/Gruffalo tactile softness)
    const litMask = float(0.32).add(smoothstep(-0.35, 0.65, max(ndlKey, ndlRim)).mul(0.68));
    const peachFuzzTint = mix(diffuseColor.rgb.mul(1.25).add(vec3(0.14)), u.uRimColor, 0.42);
    const peachFuzz = peachFuzzTint
      .mul(fresnelVelvet)
      .mul(litMask)
      .mul(u.uVelvetStrength)
      .mul(0.22);

    extra = min(sssTotal.add(peachFuzz).add(groundBounce.mul(0.38)), vec3(0.68));
  } else if (role === 'furCloth') {
    // Tactile Gruffalo-style velvet/felt/fur grazing sheen + soft backlit fuzz halo
    const litMask = float(0.28).add(smoothstep(-0.4, 0.65, max(ndlKey, ndlRim)).mul(0.72));
    const fuzzColor = mix(diffuseColor.rgb.mul(1.35).add(vec3(0.16)), u.uRimColor, 0.36);
    const velvetHalo = fuzzColor
      .mul(fresnelSoft.mul(0.45).add(fresnelVelvet.mul(0.55)))
      .mul(litMask)
      .mul(u.uVelvetStrength)
      .mul(0.36);

    // Gentle backlit fiber scatter (sunlight catching the fluffy outer fur tips)
    const backFiber = pow(max(0.0, dot(viewDir, keyDir.negate())), 2.6)
      .mul(0.55)
      .add(pow(max(0.0, dot(viewDir, rimDir.negate())), 2.4).mul(0.45));
    const fiberGlow = mix(diffuseColor.rgb, u.uKeyColor, 0.5)
      .mul(backFiber)
      .mul(fresnelSoft)
      .mul(u.uVelvetStrength)
      .mul(0.28);

    // Fine tactile felt/wool micro-sparkle in grazing light
    const pFelt = positionLocal.mul(46.0);
    const feltWeave = sin(pFelt.x.add(cos(pFelt.y.mul(1.3)))).mul(cos(pFelt.z.add(sin(pFelt.x.mul(1.17)))));
    const feltLuster = diffuseColor.rgb
      .mul(max(0.0, feltWeave))
      .mul(fresnelSoft)
      .mul(u.uTactileGrainStrength)
      .mul(0.12);

    extra = min(velvetHalo.add(fiberGlow).add(feltLuster).add(groundBounce.mul(0.34)), vec3(0.6));
  } else {
    // Rigid / metal / teeth: minimal grazing warmth so they sit harmoniously in the frame
    extra = vec3(0.0);
  }

  _roleEmissiveCache.set(role, extra);
  return extra;
}

/**
 * Phase 3 Tactile Micro-Grain roughness breakup (zero-UV 3D object-space organic pattern).
 * Prevents plastic CGI sheen on skin/clay and adds woven wool/felt texture micro-variation.
 */
function getRoleCinemaRoughnessDeltaNode(role: StoryCinemaMaterialRole): TslFloatNode | null {
  if (role === 'eye' || role === 'rigid') return null;
  const cached = _roleRoughnessDeltaCache.get(role);
  if (cached) return cached;

  const u = getStoryCinemaMaterialUniforms();
  const freq = role === 'furCloth' ? 68.0 : 42.0;
  const amp = role === 'furCloth' ? 0.16 : 0.095;
  const p = positionLocal.mul(freq);
  const w1 = sin(p.x.add(p.y.mul(0.73)).add(cos(p.z.mul(1.19))));
  const w2 = cos(p.y.mul(1.41).sub(p.z.mul(0.87)).add(sin(p.x.mul(1.31))));
  const w3 = sin(p.z.mul(1.67).add(p.x.mul(0.61)).sub(p.y.mul(1.09)));
  const microGrain = w1.mul(w2).add(w3.mul(0.45)).mul(0.5);
  const delta = clamp(microGrain.mul(amp).mul(u.uTactileGrainStrength), -0.22, 0.22);

  _roleRoughnessDeltaCache.set(role, delta);
  return delta;
}

function copyStandardPropsToPhysicalNode(
  src: THREE.MeshStandardMaterial & Partial<THREE.MeshPhysicalMaterial>
): MeshPhysicalNodeMaterial {
  const phys = new MeshPhysicalNodeMaterial();
  phys.name = src.name;
  phys.color.copy(src.color ?? new THREE.Color('#ffffff'));
  phys.map = src.map ?? null;
  phys.alphaMap = src.alphaMap ?? null;
  phys.normalMap = src.normalMap ?? null;
  if (src.normalScale) phys.normalScale.copy(src.normalScale);
  phys.bumpMap = src.bumpMap ?? null;
  phys.bumpScale = src.bumpScale ?? 1;
  phys.roughness = typeof src.roughness === 'number' ? src.roughness : 0.65;
  phys.metalness = typeof src.metalness === 'number' ? src.metalness : 0.0;
  phys.roughnessMap = src.roughnessMap ?? null;
  phys.metalnessMap = src.metalnessMap ?? null;
  phys.emissive.copy(src.emissive ?? new THREE.Color('#000000'));
  phys.emissiveIntensity = src.emissiveIntensity ?? 1;
  phys.emissiveMap = src.emissiveMap ?? null;
  phys.aoMap = src.aoMap ?? null;
  phys.aoMapIntensity = src.aoMapIntensity ?? 1;
  phys.envMapIntensity = src.envMapIntensity ?? 1;
  phys.clearcoat = src.clearcoat ?? 0;
  phys.clearcoatMap = src.clearcoatMap ?? null;
  phys.clearcoatRoughness = src.clearcoatRoughness ?? 0;
  phys.clearcoatRoughnessMap = src.clearcoatRoughnessMap ?? null;
  phys.clearcoatNormalMap = src.clearcoatNormalMap ?? null;
  if (src.clearcoatNormalScale) phys.clearcoatNormalScale.copy(src.clearcoatNormalScale);
  phys.sheen = src.sheen ?? 0;
  phys.sheenRoughness = src.sheenRoughness ?? 0.85;
  phys.sheenRoughnessMap = src.sheenRoughnessMap ?? null;
  if (src.sheenColor) phys.sheenColor.copy(src.sheenColor);
  phys.sheenColorMap = src.sheenColorMap ?? null;
  phys.ior = src.ior ?? 1.5;
  phys.dispersion = src.dispersion ?? 0;
  phys.specularIntensity = src.specularIntensity ?? 1;
  phys.specularIntensityMap = src.specularIntensityMap ?? null;
  if (src.specularColor) phys.specularColor.copy(src.specularColor);
  phys.specularColorMap = src.specularColorMap ?? null;
  phys.diffuseRoughness = (src as { diffuseRoughness?: number }).diffuseRoughness ?? 0;

  phys.vertexColors = src.vertexColors;
  phys.side = src.side;
  phys.transparent = src.transparent;
  phys.opacity = src.opacity;
  phys.alphaTest = src.alphaTest;
  phys.depthWrite = src.depthWrite;
  phys.depthTest = src.depthTest;
  phys.flatShading = src.flatShading;
  phys.fog = src.fog;
  phys.blending = src.blending;
  phys.polygonOffset = src.polygonOffset;
  phys.polygonOffsetFactor = src.polygonOffsetFactor;
  phys.polygonOffsetUnits = src.polygonOffsetUnits;
  phys.userData = { ...src.userData };
  return phys;
}

/**
 * Upgrades all eligible materials inside a Story character hierarchy to WebGPU-native
 * MeshPhysicalNodeMaterial with shared TSL Subsurface Scattering, Velvet Fuzz Sheen,
 * and Wet Cornea Eye clearcoat. Completely idempotent and safe with `applyMaterialLookOverrides`.
 */
export function upgradeStoryCharacterCinemaMaterials(root: THREE.Object3D): void {
  const upgradedMap = new Map<string, MeshPhysicalNodeMaterial>();
  const isoBundle = getOrCreateIsolatedLightsBundle(root);
  const sssPaintBundle = getOrCreateSssPaintBundle(root);
  let sssMeshIdx = 0;

  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh || !mesh.material) return;
    sssMeshIdx += 1;
    if (!mesh.userData.__storySssKey) {
      mesh.userData.__storySssKey = resolveStorySssMeshKey(mesh, sssMeshIdx);
    }
    const isArr = Array.isArray(mesh.material);
    const mats = isArr ? (mesh.material as THREE.Material[]) : [mesh.material as THREE.Material];
    let changed = false;

    const nextMats = mats.map((rawMat) => {
      if (!rawMat || typeof rawMat !== 'object') return rawMat;
      if (rawMat.userData?.__storyCinemaRole && rawMat.userData?.__storyCinemaSssReady) {
        const r = rawMat.userData.__storyCinemaRole as StoryCinemaMaterialRole;
        if (r !== 'eye') {
          ensureGeometrySssMaskAttribute(mesh.geometry);
        }
        return rawMat;
      }

      const isStdOrPhys =
        (rawMat as THREE.MeshStandardMaterial).isMeshStandardMaterial ||
        (rawMat as THREE.MeshPhysicalMaterial).isMeshPhysicalMaterial;
      if (!isStdOrPhys) return rawMat;

      const isEyelid = isEyelidObject(mesh, rawMat);
      const role = isEyelid ? 'skin' : classifyStoryCharacterMaterialRole(mesh, rawMat);

      // Attach sssMask on all non-eye character meshes so user-painted translucency always works
      // (even on meshes containing keywords like "horn" on a unicorn or textured metallicRoughness).
      // Unpainted vertices default to 0.0 so rigid parts remain visually untouched.
      if (role !== 'eye') {
        ensureGeometrySssMaskAttribute(mesh.geometry);
      }

      const cacheKey = `${rawMat.uuid}::${role}::${isEyelid ? 'lid' : 'std'}`;
      const existing = upgradedMap.get(cacheKey);
      if (existing) {
        changed = true;
        return existing;
      }

      const phys =
        rawMat instanceof MeshPhysicalNodeMaterial
          ? rawMat
          : copyStandardPropsToPhysicalNode(
              rawMat as THREE.MeshStandardMaterial & Partial<THREE.MeshPhysicalMaterial>
            );

      phys.userData.__storyCinemaRole = role;
      phys.userData.__storyCinemaSssReady = true;
      phys.userData.__storyCinemaIsEyelid = isEyelid;
      phys.userData.__storyCinemaBaseClearcoat = phys.clearcoat ?? 0;
      phys.userData.__storyCinemaBaseClearcoatRoughness = phys.clearcoatRoughness ?? 0.1;
      phys.userData.__storyCinemaBaseSheen = phys.sheen ?? 0;
      phys.userData.__storyCinemaBaseSheenRoughness = phys.sheenRoughness ?? 0.85;
      phys.userData.__storyCinemaBaseEnv = phys.envMapIntensity ?? 1;
      phys.userData.__storyCinemaBaseRoughness = isEyelid
        ? Math.max(phys.roughness ?? 0.86, 0.86)
        : phys.roughness ?? 0.65;

      if (isEyelid) {
        phys.clearcoat = 0;
        phys.clearcoatRoughness = 1.0;
        phys.roughness = Math.max(phys.roughness ?? 0.86, 0.86);
        phys.diffuseRoughness = Math.max(phys.diffuseRoughness ?? 0, 0.78);
        phys.metalness = 0;
        phys.envMapIntensity = Math.min(phys.envMapIntensity ?? 1, 0.55);
      } else if (role === 'furCloth') {
        // r188 EON diffuseRoughness delivers soft velvet/felt/fur grazing light falloff
        phys.diffuseRoughness = Math.max(phys.diffuseRoughness ?? 0, 0.84);
      } else if (role === 'skin') {
        phys.diffuseRoughness = Math.max(phys.diffuseRoughness ?? 0, 0.52);
      } else if (role === 'eye') {
        phys.diffuseRoughness = 0;
      }

      const extraNode = getRoleCinemaEmissiveNode(role);
      const isoNode = getIsolatedLightsEmissiveNode(isoBundle, role, isEyelid);
      const sssPaintNode = role !== 'eye' ? getSssPaintEmissiveNode(sssPaintBundle) : null;
      const combinedExtra = sssPaintNode ? extraNode.add(isoNode).add(sssPaintNode) : extraNode.add(isoNode);
      const prevEmissive = phys.emissiveNode;
      if (prevEmissive && (prevEmissive as unknown as { isNode?: boolean }).isNode) {
        phys.emissiveNode = vec3(prevEmissive as unknown as TslVec3Node).add(combinedExtra);
      } else {
        phys.emissiveNode = materialEmissive.add(combinedExtra);
      }

      const roughDelta = getRoleCinemaRoughnessDeltaNode(role);
      if (roughDelta && !phys.roughnessNode) {
        phys.roughnessNode = clamp(
          materialRoughness.add(roughDelta),
          isEyelid ? 0.78 : 0.14,
          0.98
        );
      }
      phys.needsUpdate = true;

      if (phys !== rawMat) {
        upgradedMap.set(cacheKey, phys);
        changed = true;
      }
      return phys;
    });

    if (changed) {
      mesh.material = isArr ? nextMats : nextMats[0];
    }
  });
}

/**
 * Syncs physical material-level properties (wet eye clearcoat, physical Charlie velvet sheen)
 * whenever the user toggles Phase 2 character finish controls.
 */
export function applyStoryCharacterCinemaPhysicalProps(
  root: THREE.Object3D,
  cinema: StoryCinemaRenderSettings
): void {
  const velvetOn = Boolean(cinema.velvetSheenEnabled && cinema.velvetSheenStrength > 0.01);
  const velvetStr = THREE.MathUtils.clamp(cinema.velvetSheenStrength ?? 0.62, 0, 1.4);
  const wetEyesOn = Boolean(cinema.wetEyesEnabled);

  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh || !mesh.material) return;
    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    for (const m of mats) {
      if (!(m instanceof MeshPhysicalNodeMaterial)) continue;
      const role = m.userData?.__storyCinemaRole as StoryCinemaMaterialRole | undefined;
      if (!role) continue;

      if (role === 'eye' && !m.userData?.__storyCinemaIsEyelid) {
        const baseCc = (m.userData.__storyCinemaBaseClearcoat as number) ?? 0;
        const baseCcR = (m.userData.__storyCinemaBaseClearcoatRoughness as number) ?? 0.1;
        const baseEnv = (m.userData.__storyCinemaBaseEnv as number) ?? 1;
        const baseR = (m.userData.__storyCinemaBaseRoughness as number) ?? 0.25;
        m.clearcoat = wetEyesOn ? 1.0 : baseCc;
        m.clearcoatRoughness = wetEyesOn ? 0.03 : baseCcR;
        m.ior = wetEyesOn ? 1.376 : 1.5;
        m.envMapIntensity = wetEyesOn ? Math.max(baseEnv, 1.5) : baseEnv;
        m.roughness = wetEyesOn ? Math.min(baseR, 0.11) : baseR;
      } else if (m.userData?.__storyCinemaIsEyelid) {
        const baseEnv = (m.userData.__storyCinemaBaseEnv as number) ?? 1;
        const baseR = (m.userData.__storyCinemaBaseRoughness as number) ?? 0.86;
        m.clearcoat = 0;
        m.clearcoatRoughness = 1.0;
        m.metalness = 0;
        m.roughness = Math.max(baseR, 0.86);
        m.envMapIntensity = Math.min(baseEnv, 0.55);
        m.sheen = 0;
      } else if (role === 'furCloth') {
        const baseSheen = (m.userData.__storyCinemaBaseSheen as number) ?? 0;
        const baseSheenR = (m.userData.__storyCinemaBaseSheenRoughness as number) ?? 0.85;
        m.sheen = velvetOn ? THREE.MathUtils.clamp(velvetStr * 0.78, 0, 1) : baseSheen;
        m.sheenRoughness = velvetOn ? 0.68 : baseSheenR;
        if (velvetOn) {
          m.sheenColor.copy(m.color).lerp(new THREE.Color('#FFF4DF'), 0.45);
        }
      } else if (role === 'skin') {
        const baseSheen = (m.userData.__storyCinemaBaseSheen as number) ?? 0;
        const baseSheenR = (m.userData.__storyCinemaBaseSheenRoughness as number) ?? 0.85;
        m.sheen = velvetOn ? THREE.MathUtils.clamp(velvetStr * 0.34, 0, 0.65) : baseSheen;
        m.sheenRoughness = velvetOn ? 0.78 : baseSheenR;
        if (velvetOn) {
          m.sheenColor.set(cinema.skinSssTint || '#E86442').lerp(new THREE.Color('#FFF1E0'), 0.55);
        }
      }
    }
  });
}
