import * as THREE from 'three';
import type { RigBoneRole, StoryLightItem } from '../../../types/maker';
import type { StudioActorRuntime } from '../../../three/animation/universalMotionAdapter';

const _traverseStack: THREE.Object3D[] = [];

export function countMeshTriangles(mesh: THREE.Mesh): number {
  const geo = mesh.geometry;
  if (!geo) return 0;
  const baseTris = geo.index
    ? Math.floor(geo.index.count / 3)
    : geo.attributes?.position
    ? Math.floor(geo.attributes.position.count / 3)
    : 0;
  const instCount = (mesh as THREE.InstancedMesh).isInstancedMesh
    ? Math.max(0, (mesh as THREE.InstancedMesh).count)
    : 1;
  return baseTris * instCount;
}

export function countObjectTriangles(root: THREE.Object3D): number {
  let tris = 0;
  _traverseStack.length = 0;
  _traverseStack.push(root);
  while (_traverseStack.length > 0) {
    const obj = _traverseStack.pop()!;
    if (!obj.visible) continue;
    if ((obj as THREE.Mesh).isMesh) {
      tris += countMeshTriangles(obj as THREE.Mesh);
    }
    const children = obj.children;
    for (let i = 0; i < children.length; i++) {
      _traverseStack.push(children[i]);
    }
  }
  return tris;
}

export function estimateTextureBytes(tex: THREE.Texture, seen: Set<THREE.Texture>): number {
  if (!tex || seen.has(tex)) return 0;
  seen.add(tex);
  const img =
    (tex as unknown as { image?: unknown; source?: { data?: unknown } }).image ??
    (tex as unknown as { source?: { data?: unknown } }).source?.data;
  let w = 256;
  let h = 256;
  if (Array.isArray(img) && img[0] && typeof (img[0] as { width?: number }).width === 'number') {
    w = (img[0] as { width: number }).width || 256;
    h = (img[0] as { height?: number }).height || 256;
  } else if (img && typeof (img as { width?: number }).width === 'number') {
    w = (img as { width: number }).width || 256;
    h = (img as { height?: number }).height || 256;
  }
  const faces = (tex as unknown as { isCubeTexture?: boolean }).isCubeTexture ? 6 : 1;
  const mipFactor = tex.generateMipmaps !== false ? 1.333 : 1;
  return w * h * 4 * mipFactor * faces;
}

export function estimateGeometryBytes(
  geo: THREE.BufferGeometry,
  seen: Set<THREE.BufferGeometry>
): number {
  if (!geo || seen.has(geo)) return 0;
  seen.add(geo);
  let bytes = 0;
  if (geo.index?.array) bytes += geo.index.array.byteLength;
  const attrs = geo.attributes;
  for (const key in attrs) {
    const attr = attrs[key] as THREE.BufferAttribute | undefined;
    if (attr?.array) bytes += attr.array.byteLength;
  }
  const morphAttrs = geo.morphAttributes as Record<
    string,
    (THREE.BufferAttribute | THREE.InterleavedBufferAttribute)[] | undefined
  >;
  for (const key in morphAttrs) {
    const list = morphAttrs[key];
    if (Array.isArray(list)) {
      for (let i = 0; i < list.length; i++) {
        const attr = list[i] as THREE.BufferAttribute | undefined;
        if (attr?.array) bytes += attr.array.byteLength;
      }
    }
  }
  return bytes;
}

export function buildStudioCameraMesh(name: string): THREE.Group {
  const group = new THREE.Group();
  group.name = `StoryCamera_${name}`;

  const bodyMat = new THREE.MeshStandardMaterial({
    color: '#1A2D22',
    roughness: 0.45,
    metalness: 0.35,
  });
  const accentMat = new THREE.MeshStandardMaterial({
    color: '#F3C454',
    roughness: 0.35,
    metalness: 0.25,
  });

  const body = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.28, 0.56), bodyMat);
  group.add(body);

  const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.14, 0.24, 16), bodyMat);
  lens.rotation.x = Math.PI / 2;
  lens.position.set(0, 0, -0.38);
  group.add(lens);

  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.125, 0.018, 8, 20), accentMat);
  ring.position.set(0, 0, -0.49);
  group.add(ring);

  const reelA = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.09, 16), accentMat);
  reelA.rotation.z = Math.PI / 2;
  reelA.position.set(0, 0.22, -0.06);
  group.add(reelA);

  const reelB = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.09, 16), accentMat);
  reelB.rotation.z = Math.PI / 2;
  reelB.position.set(0, 0.22, 0.19);
  group.add(reelB);

  const frustumGeo = new THREE.ConeGeometry(0.62, 1.35, 4, 1, true);
  frustumGeo.rotateX(-Math.PI / 2);
  frustumGeo.rotateZ(Math.PI / 4);
  const frustumMat = new THREE.MeshBasicMaterial({
    color: '#F3C454',
    wireframe: true,
    transparent: true,
    opacity: 0.32,
  });
  const frustum = new THREE.Mesh(frustumGeo, frustumMat);
  frustum.position.set(0, 0, -1.16);
  group.add(frustum);

  return group;
}

export function buildLightFixtureMesh(lightDef: StoryLightItem): {
  group: THREE.Group;
  light: THREE.DirectionalLight | THREE.PointLight;
  bulbMat: THREE.MeshBasicMaterial;
  ringMat: THREE.MeshBasicMaterial;
  fixtureVisuals: THREE.Group;
} {
  const group = new THREE.Group();
  group.name = `StoryLight_${lightDef.name}`;
  const fixtureVisuals = new THREE.Group();
  group.add(fixtureVisuals);

  const bulbMat = new THREE.MeshBasicMaterial({ color: lightDef.color });
  const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.16, 14, 12), bulbMat);
  fixtureVisuals.add(bulb);

  const ringMat = new THREE.MeshBasicMaterial({
    color: '#F3C454',
    transparent: true,
    opacity: 0.42,
    side: THREE.DoubleSide,
  });
  const halo = new THREE.Mesh(new THREE.RingGeometry(0.22, 0.27, 24), ringMat);
  halo.rotation.x = Math.PI / 2;
  fixtureVisuals.add(halo);

  let light: THREE.DirectionalLight | THREE.PointLight;
  if (lightDef.kind === 'directional') {
    const dirLight = new THREE.DirectionalLight(lightDef.color, lightDef.intensity);
    dirLight.castShadow = lightDef.castShadow;
    dirLight.shadow.mapSize.set(1024, 1024);
    dirLight.shadow.radius = 1 + lightDef.softness * 5;
    dirLight.target.position.set(lightDef.target[0], lightDef.target[1], lightDef.target[2]);
    dirLight.shadow.camera.left = -16;
    dirLight.shadow.camera.right = 16;
    dirLight.shadow.camera.top = 16;
    dirLight.shadow.camera.bottom = -16;
    dirLight.shadow.camera.near = 0.5;
    dirLight.shadow.camera.far = 90;
    dirLight.shadow.bias = -0.0005;
    dirLight.shadow.normalBias = 0.035;
    group.add(dirLight);
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.55, 8), ringMat);
    stem.rotation.x = Math.PI / 2;
    stem.position.z = 0.35;
    fixtureVisuals.add(stem);
    light = dirLight;
  } else {
    const ptLight = new THREE.PointLight(lightDef.color, lightDef.intensity * 3.2, 28, 1.4);
    ptLight.castShadow = lightDef.castShadow;
    ptLight.shadow.radius = 1 + lightDef.softness * 4;
    group.add(ptLight);
    light = ptLight;
  }

  return { group, light, bulbMat, ringMat, fixtureVisuals };
}

export function resolveCharacterBoneNode(
  entry: { group: THREE.Group; runtime?: StudioActorRuntime },
  role: RigBoneRole
): THREE.Object3D | null {
  const viaRig = entry.runtime?.instance.proceduralRig?.getRoleBoneNode(role);
  if (viaRig) return viaRig;
  const roleLower = role.toLowerCase();
  let found: THREE.Object3D | null = null;
  entry.group.traverse((obj) => {
    if (found) return;
    if (obj.name && obj.name.toLowerCase() === roleLower) {
      found = obj;
    }
  });
  return found;
}

export const PUPPET_ROLE_FALLBACKS: Partial<Record<RigBoneRole, RigBoneRole[]>> = {
  leftShoulder: ['leftUpperArm'],
  rightShoulder: ['rightUpperArm'],
  chest: ['spine', 'hips'],
  neck: ['head', 'chest'],
};

export function resolvePuppetPartBoneNode(
  entry: { group: THREE.Group; runtime?: StudioActorRuntime },
  role: RigBoneRole,
  allowFallback = true
): THREE.Object3D | null {
  const direct = resolveCharacterBoneNode(entry, role);
  if (direct || !allowFallback) return direct;
  const fallbacks = PUPPET_ROLE_FALLBACKS[role];
  if (fallbacks) {
    for (const fb of fallbacks) {
      const node = resolveCharacterBoneNode(entry, fb);
      if (node) return node;
    }
  }
  return null;
}

export function computeWorldUnitsPerPixel(
  cam: THREE.Camera,
  worldPoint: THREE.Vector3,
  viewportHeightPx: number
): number {
  const h = Math.max(1, viewportHeightPx);
  const orthoCam = cam as THREE.OrthographicCamera;
  if (orthoCam.isOrthographicCamera) {
    return (orthoCam.top - orthoCam.bottom) / Math.max(0.05, orthoCam.zoom) / h;
  }
  const perspCam = cam as THREE.PerspectiveCamera;
  const dist = Math.max(0.35, cam.position.distanceTo(worldPoint));
  const fovRad = THREE.MathUtils.degToRad(perspCam.fov || 45);
  return (2 * dist * Math.tan(fovRad / 2)) / h;
}

export function updateOrthoCameraFrustum(
  ortho: THREE.OrthographicCamera,
  halfHeight: number,
  width: number,
  height: number
): void {
  const aspect = Math.max(1, width) / Math.max(1, height);
  const hh = Math.max(0.18, halfHeight);
  ortho.left = -hh * aspect;
  ortho.right = hh * aspect;
  ortho.top = hh;
  ortho.bottom = -hh;
  ortho.updateProjectionMatrix();
}
