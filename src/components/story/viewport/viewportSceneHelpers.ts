import * as THREE from 'three';
import { RectAreaLightNode } from 'three/webgpu';
import { RectAreaLightTexturesLib } from 'three/addons/lights/RectAreaLightTexturesLib.js';
import type {
  RigBoneRole,
  StoryLightBodyPart,
  StoryLightItem,
  StoryLightKind,
} from '../../../types/maker';
import { STORY_LIGHT_BODY_PARTS } from '../storyLightHelpers';
import type { StudioActorRuntime } from '../../../three/animation/universalMotionAdapter';

let _rectAreaLtcReady = false;
export function ensureWebGpuRectAreaLightLTC(): void {
  if (_rectAreaLtcReady) return;
  try {
    RectAreaLightNode.setLTC(RectAreaLightTexturesLib.init());
    _rectAreaLtcReady = true;
  } catch {
    // Safe fallback if already initialized or unsupported environment
  }
}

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
  let depth = 1;
  if (Array.isArray(img) && img[0] && typeof (img[0] as { width?: number }).width === 'number') {
    w = (img[0] as { width: number }).width || 256;
    h = (img[0] as { height?: number }).height || 256;
    const isArrayOr3D =
      Boolean((tex as unknown as { isDataArrayTexture?: boolean }).isDataArrayTexture) ||
      Boolean((tex as unknown as { isData3DTexture?: boolean }).isData3DTexture);
    if (isArrayOr3D) {
      depth = Math.max(1, img.length);
    }
  } else if (img && typeof (img as { width?: number }).width === 'number') {
    w = (img as { width: number }).width || 256;
    h = (img as { height?: number }).height || 256;
    const rawDepth = (img as { depth?: number }).depth;
    if (typeof rawDepth === 'number' && rawDepth > 1) {
      depth = rawDepth;
    }
  }
  const faces = (tex as unknown as { isCubeTexture?: boolean }).isCubeTexture ? 6 : 1;
  const mipFactor = tex.generateMipmaps !== false ? 1.333 : 1;
  const texType = (tex as unknown as { type?: number }).type;
  const bytesPerPixel =
    texType === THREE.FloatType ? 16 : texType === THREE.HalfFloatType ? 8 : 4;
  return w * h * depth * bytesPerPixel * mipFactor * faces;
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

export type StorySceneThreeLight =
  | THREE.DirectionalLight
  | THREE.PointLight
  | THREE.SpotLight
  | THREE.RectAreaLight;

export function buildLightFixtureMesh(lightDef: StoryLightItem): {
  group: THREE.Group;
  light: StorySceneThreeLight;
  bulbMat: THREE.MeshBasicMaterial;
  ringMat: THREE.MeshBasicMaterial;
  fixtureVisuals: THREE.Group;
  kind: StoryLightKind;
  spotConeMesh?: THREE.Mesh;
  panelVisualGroup?: THREE.Group;
  panelFaceMat?: THREE.MeshBasicMaterial;
} {
  const group = new THREE.Group();
  group.name = `StoryLight_${lightDef.name}`;
  const fixtureVisuals = new THREE.Group();
  group.add(fixtureVisuals);

  const bulbMat = new THREE.MeshBasicMaterial({ color: lightDef.color });
  const ringMat = new THREE.MeshBasicMaterial({
    color: '#F3C454',
    transparent: true,
    opacity: 0.42,
    side: THREE.DoubleSide,
  });

  let light: StorySceneThreeLight;
  let spotConeMesh: THREE.Mesh | undefined;
  let panelVisualGroup: THREE.Group | undefined;
  let panelFaceMat: THREE.MeshBasicMaterial | undefined;

  if (lightDef.kind === 'directional') {
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.16, 14, 12), bulbMat);
    fixtureVisuals.add(bulb);
    const halo = new THREE.Mesh(new THREE.RingGeometry(0.22, 0.27, 24), ringMat);
    halo.rotation.x = Math.PI / 2;
    fixtureVisuals.add(halo);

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
  } else if (lightDef.kind === 'spot') {
    const angleRad = THREE.MathUtils.degToRad(
      THREE.MathUtils.clamp(lightDef.spotAngleDeg ?? 36, 8, 78)
    );
    const distRange = Math.max(1, lightDef.falloffDistance ?? 18);
    const decayExp = THREE.MathUtils.clamp(lightDef.decay ?? 1.35, 0.5, 2.4);
    const spotLight = new THREE.SpotLight(
      lightDef.color,
      lightDef.intensity * 3.0,
      distRange,
      angleRad,
      THREE.MathUtils.clamp(lightDef.softness ?? 0.45, 0, 1),
      decayExp
    );
    spotLight.castShadow = Boolean(lightDef.castShadow);
    spotLight.shadow.mapSize.set(1024, 1024);
    spotLight.shadow.camera.near = 0.25;
    spotLight.shadow.camera.far = Math.max(12, distRange);
    spotLight.shadow.bias = -0.0005;
    spotLight.shadow.normalBias = 0.025;
    spotLight.target.position.set(lightDef.target[0], lightDef.target[1], lightDef.target[2]);
    group.add(spotLight);

    // Compact theatrical spotlight housing oriented along +Z (matches Object3D.lookAt)
    const housingMat = new THREE.MeshStandardMaterial({
      color: '#1E2520',
      roughness: 0.48,
      metalness: 0.55,
    });
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.11, 0.28, 16), housingMat);
    barrel.rotation.x = Math.PI / 2;
    fixtureVisuals.add(barrel);

    const lens = new THREE.Mesh(new THREE.CircleGeometry(0.125, 16), bulbMat);
    lens.position.z = 0.145;
    fixtureVisuals.add(lens);

    // Wireframe aim cone whose apex starts at the lens and opens along +Z
    const coneGeo = new THREE.ConeGeometry(1, 1, 16, 1, true);
    coneGeo.translate(0, -0.5, 0);
    coneGeo.rotateX(-Math.PI / 2);
    const coneMat = new THREE.MeshBasicMaterial({
      color: lightDef.color,
      wireframe: true,
      transparent: true,
      opacity: 0.28,
    });
    spotConeMesh = new THREE.Mesh(coneGeo, coneMat);
    const coneLen = 1.45;
    const coneRadius = Math.tan(angleRad) * coneLen;
    spotConeMesh.scale.set(coneRadius, coneRadius, coneLen);
    spotConeMesh.position.z = 0.12;
    fixtureVisuals.add(spotConeMesh);

    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.65, 8), ringMat);
    stem.rotation.x = Math.PI / 2;
    stem.position.z = 0.45;
    fixtureVisuals.add(stem);

    light = spotLight;
  } else if (lightDef.kind === 'panel') {
    ensureWebGpuRectAreaLightLTC();
    const w = THREE.MathUtils.clamp(lightDef.panelWidth ?? 2.4, 0.3, 8.0);
    const h = THREE.MathUtils.clamp(lightDef.panelHeight ?? 1.6, 0.3, 6.0);
    const rectLight = new THREE.RectAreaLight(lightDef.color, lightDef.intensity * 1.45, w, h);
    group.add(rectLight);

    // Softbox panel fixture helper oriented along +Z (matches fixtureVisuals.lookAt)
    panelVisualGroup = new THREE.Group();
    const backingMat = new THREE.MeshStandardMaterial({
      color: '#19211C',
      roughness: 0.55,
      metalness: 0.4,
    });
    const backing = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 0.06), backingMat);
    backing.position.z = -0.04;
    panelVisualGroup.add(backing);

    panelFaceMat = new THREE.MeshBasicMaterial({
      color: lightDef.color,
      transparent: true,
      opacity: 0.88,
      side: THREE.DoubleSide,
    });
    const diffuser = new THREE.Mesh(new THREE.PlaneGeometry(0.94, 0.94), panelFaceMat);
    diffuser.position.z = 0.002;
    panelVisualGroup.add(diffuser);
    panelVisualGroup.scale.set(Math.min(w, 2.8) * 0.45, Math.min(h, 2.4) * 0.45, 1);
    fixtureVisuals.add(panelVisualGroup);

    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.08, 10, 8), bulbMat);
    fixtureVisuals.add(bulb);

    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.55, 8), ringMat);
    stem.rotation.x = Math.PI / 2;
    stem.position.z = 0.28;
    fixtureVisuals.add(stem);

    light = rectLight;
  } else {
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.16, 14, 12), bulbMat);
    fixtureVisuals.add(bulb);
    const halo = new THREE.Mesh(new THREE.RingGeometry(0.22, 0.27, 24), ringMat);
    halo.rotation.x = Math.PI / 2;
    fixtureVisuals.add(halo);
    const haloVert = new THREE.Mesh(new THREE.RingGeometry(0.21, 0.24, 24), ringMat);
    fixtureVisuals.add(haloVert);

    const ptLight = new THREE.PointLight(
      lightDef.color,
      lightDef.intensity * 3.2,
      Math.max(1, lightDef.falloffDistance ?? 18),
      THREE.MathUtils.clamp(lightDef.decay ?? 1.4, 0.5, 2.4)
    );
    ptLight.castShadow = lightDef.castShadow;
    ptLight.shadow.radius = 1 + lightDef.softness * 4;
    group.add(ptLight);
    light = ptLight;
  }

  return {
    group,
    light,
    bulbMat,
    ringMat,
    fixtureVisuals,
    kind: lightDef.kind,
    spotConeMesh,
    panelVisualGroup,
    panelFaceMat,
  };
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

const BODY_PART_TO_RIG_ROLE: Partial<Record<StoryLightBodyPart, RigBoneRole>> = {
  head: 'head',
  chest: 'chest',
  hips: 'hips',
  leftHand: 'leftHand',
  rightHand: 'rightHand',
  feet: 'leftFoot',
};

/**
 * Resolves the world-space aim target on an assigned character or prop so lights
 * continuously track the requested body part as the character walks, sits, or emotes.
 */
export function resolveLightTargetWorldPos(
  entry: {
    group: THREE.Group;
    kind: string;
    runtime?: StudioActorRuntime;
  },
  bodyPart: StoryLightBodyPart | undefined,
  aimOffsetY: number | undefined,
  out: THREE.Vector3
): THREE.Vector3 {
  const scaleY = Math.max(0.25, Math.abs(entry.group.scale.y || 1));
  if (entry.kind === 'character') {
    const part: StoryLightBodyPart = bodyPart ?? 'head';
    if (part !== 'body') {
      const role = BODY_PART_TO_RIG_ROLE[part];
      if (role) {
        const boneNode = resolvePuppetPartBoneNode(entry, role, true);
        if (boneNode) {
          boneNode.getWorldPosition(out);
          out.y += aimOffsetY ?? 0;
          return out;
        }
      }
    }
    const frac =
      STORY_LIGHT_BODY_PARTS.find((p) => p.id === part)?.fallbackHeightFrac ?? 1.0;
    out.copy(entry.group.position);
    out.y += frac * scaleY + (aimOffsetY ?? 0);
    return out;
  }

  // Non-character prop/set piece: aim at geometric center above anchor
  out.copy(entry.group.position);
  out.y += 0.65 * scaleY + (aimOffsetY ?? 0);
  return out;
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
