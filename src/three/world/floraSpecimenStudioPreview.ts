import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import type {
  CustomAssetMeta,
  MossLichenType,
  MushroomVarietyId,
  SculptedLogConfig,
  StylizedCanopyConfig,
  SurfaceVineKind,
  SurfaceVineStroke,
  TreeSpeciesType,
  VisualStyleId,
} from '../../types/maker';
import { createDefaultSpeciesConfig } from '../../data/canopyEnginePresets';
import type { PaintableTreeCatalogItem } from '../../utils/vaults/defaultTreeStyles';
import { buildSingleCanopyTreeGroup } from '../foliage/canopyClusterBuilder';
import { buildWeedsJsOtherTree } from '../foliage/weedsJsTreeBuilder';
import { buildGruffaloSculptedLogGroup } from '../foliage/gruffaloLogBuilder';
import { buildMushroomVarietyGeometry } from '../foliage/mushroomBuilder';
import { buildSurfaceVinesGroup } from '../foliage/surfaceVinesBuilder';
import { buildBushByPresetKey, buildBushGroupFromRecipe } from '../foliage/bushMakerBuilder';
import {
  buildBotanicalPresetDocByKey,
  buildFlowerDocFromRecipe,
} from '../foliage/plantMakerBuilder';
import { buildObjectMakerSceneGroup } from '../rendering/objectMakerBuilder';
import { buildExpandedFloraGeometry } from './expandedFloraCatalog';
import { MOSS_LICHEN_TYPE_META } from './mossLichenPainter';
import { forceReleaseRendererContext, probeHardwareWebGL2 } from '../rendering/webglUtils';

export type FloraSpecimenPreviewTarget =
  | {
      kind: 'tree';
      cacheKey: string;
      label: string;
      badge: string;
      treeItem: PaintableTreeCatalogItem;
      gnarl: number;
      levelCanopyOverrides?: Partial<Record<TreeSpeciesType, StylizedCanopyConfig>>;
      visualStyle?: VisualStyleId;
    }
  | {
      kind: 'log';
      cacheKey: string;
      label: string;
      badge: string;
      logConfig: SculptedLogConfig;
    }
  | {
      kind: 'flower' | 'plant';
      cacheKey: string;
      label: string;
      badge: string;
      key: string;
      floating?: boolean;
      submerged?: boolean;
      customAsset?: CustomAssetMeta;
    }
  | {
      kind: 'mushroom';
      cacheKey: string;
      label: string;
      badge: string;
      variety: MushroomVarietyId;
      cluster: boolean;
      mutation: number;
    }
  | {
      kind: 'vine' | 'root';
      cacheKey: string;
      label: string;
      badge: string;
      vineKind: SurfaceVineKind;
      thickness: number;
      leafDensity: number;
      hangLength: number;
    }
  | {
      kind: 'moss';
      cacheKey: string;
      label: string;
      badge: string;
      mossType: MossLichenType;
      colors?: [string, string, string];
      strength?: number;
    }
  | {
      kind: 'custom';
      cacheKey: string;
      label: string;
      badge: string;
      customAsset?: CustomAssetMeta;
    };

function seededRand(seed: number): number {
  const x = Math.sin(seed * 127.1 + 311.7) * 43758.5453123;
  return x - Math.floor(x);
}

/**
 * Converts any Three.js WebGPU NodeMaterial returned by world builders into a standard
 * WebGL-compatible MeshStandardMaterial while preserving maps, vertex colors, alpha cutouts,
 * roughness, metalness, and double-sided foliage rendering.
 */
function ensureWebGLCompatibleMaterials(root: THREE.Object3D): void {
  const convertedMap = new Map<THREE.Material, THREE.Material>();

  const convertMaterial = (
    mat: THREE.Material,
    hasVertexColors: boolean
  ): THREE.Material => {
    const cached = convertedMap.get(mat);
    if (cached) return cached;

    const anyMat = mat as unknown as Record<string, unknown>;
    const isNode =
      Boolean(anyMat.isNodeMaterial) ||
      typeof mat.type === 'string' && mat.type.toLowerCase().includes('node');

    if (!isNode) {
      if (hasVertexColors && 'vertexColors' in anyMat && !anyMat.vertexColors) {
        const cloned = mat.clone();
        (cloned as unknown as Record<string, unknown>).vertexColors = true;
        convertedMap.set(mat, cloned);
        return cloned;
      }
      return mat;
    }

    const baseColor =
      anyMat.color instanceof THREE.Color
        ? anyMat.color.clone()
        : new THREE.Color(hasVertexColors ? 0xffffff : 0x5c8c42);
    const map = anyMat.map instanceof THREE.Texture ? anyMat.map : null;
    const alphaMap = anyMat.alphaMap instanceof THREE.Texture ? anyMat.alphaMap : null;
    const normalMap = anyMat.normalMap instanceof THREE.Texture ? anyMat.normalMap : null;
    const bumpMap = anyMat.bumpMap instanceof THREE.Texture ? anyMat.bumpMap : null;
    const roughness =
      typeof anyMat.roughness === 'number' && Number.isFinite(anyMat.roughness)
        ? THREE.MathUtils.clamp(anyMat.roughness, 0.08, 1.0)
        : 0.72;
    const metalness =
      typeof anyMat.metalness === 'number' && Number.isFinite(anyMat.metalness)
        ? THREE.MathUtils.clamp(anyMat.metalness, 0.0, 0.9)
        : 0.04;
    const transparent = Boolean(anyMat.transparent);
    const opacity =
      typeof anyMat.opacity === 'number' && Number.isFinite(anyMat.opacity)
        ? anyMat.opacity
        : 1.0;
    const rawAlphaTest =
      typeof anyMat.alphaTest === 'number' && Number.isFinite(anyMat.alphaTest)
        ? anyMat.alphaTest
        : 0;
    const alphaTest = rawAlphaTest > 0 ? rawAlphaTest : map && transparent ? 0.32 : 0;
    const side =
      typeof anyMat.side === 'number' ? (anyMat.side as THREE.Side) : THREE.DoubleSide;
    const emissive =
      anyMat.emissive instanceof THREE.Color
        ? anyMat.emissive.clone()
        : new THREE.Color(0x000000);
    const emissiveIntensity =
      typeof anyMat.emissiveIntensity === 'number' ? anyMat.emissiveIntensity : 0;

    const std = new THREE.MeshStandardMaterial({
      color: baseColor,
      vertexColors: Boolean(anyMat.vertexColors) || hasVertexColors,
      map,
      alphaMap,
      normalMap,
      bumpMap,
      bumpScale: typeof anyMat.bumpScale === 'number' ? anyMat.bumpScale : 0.04,
      roughness,
      metalness,
      transparent: alphaTest > 0 ? false : transparent,
      opacity,
      alphaTest,
      side,
      emissive,
      emissiveIntensity,
    });
    std.userData.studioConvertedMaterial = true;
    convertedMap.set(mat, std);
    return std;
  };

  root.traverse((obj) => {
    if (obj.userData?.isShadowProxy) {
      obj.visible = false;
      return;
    }
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh) return;

    const hasVertexColors = Boolean(mesh.geometry?.getAttribute('color'));
    if ((mesh as THREE.InstancedMesh).isInstancedMesh) {
      mesh.frustumCulled = false;
    }

    if (Array.isArray(mesh.material)) {
      mesh.material = mesh.material.map((m) => convertMaterial(m, hasVertexColors));
    } else if (mesh.material) {
      mesh.material = convertMaterial(mesh.material, hasVertexColors);
    }
  });
}

function disposeSpecimenObject(root: THREE.Object3D): void {
  const seenGeo = new Set<THREE.BufferGeometry>();
  const seenMat = new Set<THREE.Material>();

  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh) return;
    if (mesh.geometry && !mesh.userData?.sharedGeometry && !seenGeo.has(mesh.geometry)) {
      seenGeo.add(mesh.geometry);
      mesh.geometry.dispose();
    }
    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    for (const m of mats) {
      if (m && !seenMat.has(m)) {
        seenMat.add(m);
        m.dispose();
      }
    }
  });
}

function createSculptedPlinth(): THREE.Group {
  const group = new THREE.Group();

  const geo = new THREE.CylinderGeometry(1.18, 1.32, 0.24, 32, 4);
  const pos = geo.getAttribute('position');
  const colors = new Float32Array(pos.count * 3);
  const col = new THREE.Color();

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const r = Math.hypot(x, z);
    const ang = Math.atan2(z, x);
    const rimWave =
      Math.sin(ang * 3.0 + 0.6) * 0.038 + Math.cos(ang * 5.0 - 0.8) * 0.024;
    if (r > 0.15) {
      const scale = (r + rimWave * Math.min(1, r)) / r;
      pos.setX(i, x * scale);
      pos.setZ(i, z * scale);
    }
    if (y > 0.05) {
      const dome = Math.max(0, 1 - (r / 1.25) * (r / 1.25)) * 0.045;
      const micro = Math.sin(x * 7.2 + z * 5.8) * 0.009;
      pos.setY(i, y + dome + micro);
      const mossMix = Math.max(0, 1 - r / 1.15);
      col.setRGB(
        0.13 + mossMix * 0.06,
        0.17 + mossMix * 0.11,
        0.11 + mossMix * 0.04
      );
    } else {
      col.setRGB(0.11, 0.1, 0.085);
    }
    colors[i * 3] = col.r;
    colors[i * 3 + 1] = col.g;
    colors[i * 3 + 2] = col.b;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();

  const mat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.94,
    metalness: 0.02,
  });
  const baseMesh = new THREE.Mesh(geo, mat);
  baseMesh.position.y = -0.14;
  baseMesh.receiveShadow = true;
  group.add(baseMesh);

  // Soft radial grounding shadow ring directly under specimens
  const shadowCanvas = document.createElement('canvas');
  shadowCanvas.width = 128;
  shadowCanvas.height = 128;
  const sctx = shadowCanvas.getContext('2d');
  if (sctx) {
    const grad = sctx.createRadialGradient(64, 64, 6, 64, 64, 62);
    grad.addColorStop(0, 'rgba(6, 12, 8, 0.56)');
    grad.addColorStop(0.55, 'rgba(6, 12, 8, 0.24)');
    grad.addColorStop(1, 'rgba(6, 12, 8, 0)');
    sctx.fillStyle = grad;
    sctx.fillRect(0, 0, 128, 128);
  }
  const shadowTex = new THREE.CanvasTexture(shadowCanvas);
  const shadowMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(2.15, 2.15),
    new THREE.MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.85,
    })
  );
  shadowMesh.rotation.x = -Math.PI / 2;
  shadowMesh.position.y = 0.008;
  group.add(shadowMesh);

  return group;
}

const NIGEL_WORLD_HEIGHT_M = 1.6;

/**
 * Sculpted 1.60m upright Nigel silhouette (anthropomorphic horse + strapped closed-umbrella "unicorn horn")
 * built in exact world meters (hooves at y = 0, ear tips at y = 1.60) so Matt can judge
 * true storybook scale for any tree, bush, flower, or mushroom before painting.
 */
function createNigelScaleReferenceGroup(): THREE.Group {
  const root = new THREE.Group();
  root.name = 'NigelScaleReference_1_6m';

  const bodyMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#F0DC9B'),
    emissive: new THREE.Color('#3C3012'),
    emissiveIntensity: 0.24,
    roughness: 0.44,
    metalness: 0.08,
    transparent: true,
    opacity: 0.78,
  });

  const hornMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#E88B5A'),
    emissive: new THREE.Color('#47210D'),
    emissiveIntensity: 0.25,
    roughness: 0.4,
    metalness: 0.1,
    transparent: true,
    opacity: 0.88,
  });

  const addPart = (
    geo: THREE.BufferGeometry,
    mat: THREE.Material,
    pos: [number, number, number],
    rot: [number, number, number] = [0, 0, 0],
    scale: [number, number, number] = [1, 1, 1]
  ) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(pos[0], pos[1], pos[2]);
    m.rotation.set(rot[0], rot[1], rot[2]);
    m.scale.set(scale[0], scale[1], scale[2]);
    root.add(m);
  };

  // Legs + hooves (standing upright, 0.0 -> 0.68m)
  addPart(new THREE.CapsuleGeometry(0.052, 0.56, 6, 10), bodyMat, [-0.095, 0.34, 0], [0, 0, 0.03]);
  addPart(new THREE.CapsuleGeometry(0.052, 0.56, 6, 10), bodyMat, [0.095, 0.34, 0], [0, 0, -0.03]);
  addPart(new THREE.CylinderGeometry(0.052, 0.06, 0.06, 10), hornMat, [-0.1, 0.03, 0.01]);
  addPart(new THREE.CylinderGeometry(0.052, 0.06, 0.06, 10), hornMat, [0.1, 0.03, 0.01]);

  // Slender upright torso (0.64 -> 1.16m)
  addPart(new THREE.CapsuleGeometry(0.135, 0.34, 8, 12), bodyMat, [0, 0.89, 0], [0.04, 0, 0], [1.0, 1.0, 0.84]);

  // Expressive relaxed arms
  addPart(new THREE.CapsuleGeometry(0.042, 0.38, 6, 10), bodyMat, [-0.19, 0.88, 0.02], [0.08, 0, 0.14]);
  addPart(new THREE.CapsuleGeometry(0.042, 0.38, 6, 10), bodyMat, [0.19, 0.88, 0.02], [-0.06, 0, -0.14]);

  // Neck + goofy upright horse head & long snout (1.14 -> 1.50m)
  addPart(new THREE.CapsuleGeometry(0.072, 0.16, 6, 10), bodyMat, [0, 1.22, 0.01], [0.08, 0, 0]);
  addPart(new THREE.SphereGeometry(0.115, 12, 10), bodyMat, [0, 1.38, 0.02], [0, 0, 0], [0.92, 1.05, 1.0]);
  addPart(new THREE.CapsuleGeometry(0.072, 0.16, 6, 10), bodyMat, [0, 1.34, 0.15], [Math.PI * 0.44, 0, 0], [0.95, 1.0, 0.86]);

  // Perky horse ears reaching exactly 1.60m
  addPart(new THREE.ConeGeometry(0.032, 0.13, 8), bodyMat, [-0.062, 1.535, -0.01], [-0.12, 0, 0.16]);
  addPart(new THREE.ConeGeometry(0.032, 0.13, 8), bodyMat, [0.062, 1.535, -0.01], [-0.12, 0, -0.16]);

  // Little tail + mane tuft
  addPart(new THREE.CapsuleGeometry(0.038, 0.24, 6, 8), bodyMat, [0, 0.56, -0.15], [-0.42, 0, 0]);
  addPart(new THREE.CapsuleGeometry(0.036, 0.18, 5, 8), bodyMat, [0, 1.28, -0.08], [0.15, 0, 0]);

  // Iconic strapped closed umbrella "unicorn horn" tilted proudly off Nigel's brow!
  addPart(new THREE.ConeGeometry(0.026, 0.24, 8), hornMat, [0, 1.52, 0.14], [0.58, 0, 0]);
  addPart(new THREE.TorusGeometry(0.095, 0.012, 6, 16), hornMat, [0, 1.43, 0.03], [Math.PI * 0.52, 0, 0]);

  // Subtle scale-ring footing halo
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(0.18, 0.215, 24),
    new THREE.MeshBasicMaterial({
      color: new THREE.Color('#F3C454'),
      transparent: true,
      opacity: 0.45,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.01;
  root.add(ring);

  root.visible = false;
  return root;
}

function createPondWaterOverlay(): THREE.Mesh {
  const geo = new THREE.CircleGeometry(1.16, 36);
  const mat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#184F4A'),
    roughness: 0.16,
    metalness: 0.12,
    transparent: true,
    opacity: 0.78,
  });
  const water = new THREE.Mesh(geo, mat);
  water.rotation.x = -Math.PI / 2;
  water.position.y = 0.025;
  water.visible = false;
  return water;
}

function createWoodlandDome(): THREE.Mesh {
  const geo = new THREE.SphereGeometry(22, 24, 16);
  const pos = geo.getAttribute('position');
  const colors = new Float32Array(pos.count * 3);
  const top = new THREE.Color('#1C3427');
  const mid = new THREE.Color('#102119');
  const bot = new THREE.Color('#09120E');
  const c = new THREE.Color();

  for (let i = 0; i < pos.count; i++) {
    const ny = THREE.MathUtils.clamp(pos.getY(i) / 22, -1, 1);
    if (ny >= 0) {
      c.copy(mid).lerp(top, Math.pow(ny, 0.75));
    } else {
      c.copy(mid).lerp(bot, Math.pow(-ny, 0.7));
    }
    colors[i * 3] = c.r;
    colors[i * 3 + 1] = c.g;
    colors[i * 3 + 2] = c.b;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return new THREE.Mesh(
    geo,
    new THREE.MeshBasicMaterial({
      vertexColors: true,
      side: THREE.BackSide,
      depthWrite: false,
    })
  );
}

/**
 * Sculpted woodland boulder + optional creeping vine/root stroke showcase prop
 */
function buildVineShowcaseProp(
  vineKind: SurfaceVineKind,
  thickness: number,
  leafDensity: number,
  hangLength: number
): THREE.Group {
  const group = new THREE.Group();

  // Sculpted weathered woodland stone arch / boulder
  const rockGeo = new THREE.IcosahedronGeometry(0.82, 3);
  const rPos = rockGeo.getAttribute('position');
  const rCol = new Float32Array(rPos.count * 3);
  const c = new THREE.Color();
  for (let i = 0; i < rPos.count; i++) {
    let x = rPos.getX(i);
    let y = rPos.getY(i);
    let z = rPos.getZ(i);
    const n =
      Math.sin(x * 3.8 + 0.5) * 0.11 +
      Math.cos(y * 4.4 - z * 3.2) * 0.09 +
      Math.sin(z * 5.2 + x * 2.1) * 0.05;
    x *= 1.08 + n;
    y = y * (1.28 + n * 0.8) + 0.86;
    z *= 0.76 + n;
    if (y < 0.0) y *= 0.18;
    rPos.setXYZ(i, x, y, z);

    const hT = THREE.MathUtils.clamp(y / 1.75, 0, 1);
    c.setRGB(0.24 + hT * 0.14 + n * 0.12, 0.25 + hT * 0.13 + n * 0.1, 0.22 + hT * 0.1);
    rCol[i * 3] = c.r;
    rCol[i * 3 + 1] = c.g;
    rCol[i * 3 + 2] = c.b;
  }
  rockGeo.setAttribute('color', new THREE.BufferAttribute(rCol, 3));
  rockGeo.computeVertexNormals();
  const rockMesh = new THREE.Mesh(
    rockGeo,
    new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.9,
      metalness: 0.04,
    })
  );
  group.add(rockMesh);

  // Build an organic curving stroke climbing across the front & top crest of the boulder
  const points: Array<[number, number, number]> = [];
  const normals: Array<[number, number, number]> = [];
  const steps = 11;
  for (let i = 0; i < steps; i++) {
    const t = i / (steps - 1);
    const angle = THREE.MathUtils.lerp(-0.95, 0.92, t);
    const rx = Math.sin(angle) * 0.78;
    const ry = 0.2 + Math.sin(t * Math.PI) * 1.48 + (t > 0.5 ? (t - 0.5) * 0.22 : 0);
    const rz = Math.cos(angle * 0.85) * 0.66;
    points.push([rx, ry, rz]);
    const nx = rx * 0.6;
    const ny = (ry - 0.8) * 0.5;
    const nz = Math.max(0.25, rz);
    const len = Math.hypot(nx, ny, nz) || 1;
    normals.push([nx / len, ny / len, nz / len]);
  }

  const stroke: SurfaceVineStroke = {
    id: 'studio-vine-preview',
    kind: vineKind,
    points,
    normals,
    radius: THREE.MathUtils.clamp(thickness, 0.04, 0.28),
    leafDensity: THREE.MathUtils.clamp(leafDensity, 0.25, 1.5),
    hangLength: THREE.MathUtils.clamp(hangLength, 0, 2.2),
    seed: 1337,
  };

  const vines = buildSurfaceVinesGroup([stroke]);
  group.add(vines);
  return group;
}

/**
 * Tactile 3D mossy woodland stone & velvet bryophyte / lichen crust preview
 */
function buildMossLichenSpecimen(
  mossType: MossLichenType,
  colorsOverride?: [string, string, string],
  strength = 0.85
): THREE.Group {
  const group = new THREE.Group();
  const meta =
    MOSS_LICHEN_TYPE_META.find((m) => m.id === mossType) ?? MOSS_LICHEN_TYPE_META[0];
  const palette = colorsOverride ?? meta.defaultColors;
  const cDeep = new THREE.Color(palette[0]);
  const cMid = new THREE.Color(palette[1]);
  const cTip = new THREE.Color(palette[2]);
  const isLichen = meta.category === 'lichen';

  // Sculpted dark mossy woodland boulder base
  const rockGeo = new THREE.IcosahedronGeometry(0.92, 4);
  const pos = rockGeo.getAttribute('position');
  const colArr = new Float32Array(pos.count * 3);
  const tmp = new THREE.Color();
  const rockBase = new THREE.Color('#343934');
  const rockDark = new THREE.Color('#222623');

  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    let y = pos.getY(i);
    let z = pos.getZ(i);
    const n1 = Math.sin(x * 3.9 + z * 2.7) * 0.11 + Math.cos(y * 4.5 - x * 2.1) * 0.08;
    const n2 = Math.sin(x * 11.4 + y * 9.8 + z * 10.2) * 0.025;
    x *= 1.15 + n1;
    y = y * (0.76 + n1 * 0.6) + 0.56;
    z *= 0.96 + n1;
    if (y < 0.02) y *= 0.25;

    const upness = THREE.MathUtils.clamp((y - 0.24) / 0.85, 0, 1);
    const patchNoise =
      0.5 +
      0.5 * Math.sin(x * 5.2 + 1.1) * Math.cos(z * 4.8 - 0.7) +
      0.25 * Math.sin((x + z) * 9.3);
    const coverMask = THREE.MathUtils.smoothstep(
      upness * 0.85 + patchNoise * 0.42 * strength,
      0.34,
      0.72
    );

    if (coverMask > 0.15) {
      const loft = isLichen ? 0.015 : 0.045;
      y += coverMask * loft + n2 * coverMask;
    }
    pos.setXYZ(i, x, y, z);

    tmp.copy(rockDark).lerp(rockBase, THREE.MathUtils.clamp(upness + 0.2, 0, 1));
    if (coverMask > 0.02) {
      const mossCol = cDeep
        .clone()
        .lerp(cMid, THREE.MathUtils.clamp(patchNoise * 0.85, 0, 1))
        .lerp(cTip, THREE.MathUtils.clamp(upness * 0.85, 0, 1));
      tmp.lerp(mossCol, coverMask);
    }
    colArr[i * 3] = tmp.r;
    colArr[i * 3 + 1] = tmp.g;
    colArr[i * 3 + 2] = tmp.b;
  }
  rockGeo.setAttribute('color', new THREE.BufferAttribute(colArr, 3));
  rockGeo.computeVertexNormals();

  group.add(
    new THREE.Mesh(
      rockGeo,
      new THREE.MeshStandardMaterial({
        vertexColors: true,
        roughness: isLichen ? 0.88 : 0.92,
        metalness: 0.02,
      })
    )
  );

  // Tactile raised moss cushions or crisp lichen rosettes clustered across the top
  const tuftCount = isLichen ? 26 : 36;
  const tuftGeo = isLichen
    ? new THREE.CylinderGeometry(0.11, 0.13, 0.028, 7)
    : new THREE.IcosahedronGeometry(0.11, 1);
  const tuftMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: isLichen ? 0.84 : 0.95,
    metalness: 0.02,
  });
  const tufts = new THREE.InstancedMesh(tuftGeo, tuftMat, tuftCount);
  const dummy = new THREE.Object3D();
  const tuftCol = new THREE.Color();

  for (let i = 0; i < tuftCount; i++) {
    const a = seededRand(i * 17.3 + 5) * Math.PI * 2;
    const rad = Math.sqrt(seededRand(i * 31.7 + 11)) * 0.78;
    const tx = Math.cos(a) * rad * 1.04;
    const tz = Math.sin(a) * rad * 0.86;
    const domeY = Math.max(0.28, 1.18 - rad * rad * 0.82);
    const sc = (0.55 + seededRand(i * 43.1) * 0.95) * (0.75 + strength * 0.3);
    dummy.position.set(tx, domeY, tz);
    dummy.rotation.set(
      (seededRand(i * 7.1) - 0.5) * 0.45,
      seededRand(i * 13.7) * Math.PI * 2,
      (seededRand(i * 19.9) - 0.5) * 0.45
    );
    dummy.scale.set(sc, isLichen ? sc * 0.65 : sc * 0.72, sc);
    dummy.updateMatrix();
    tufts.setMatrixAt(i, dummy.matrix);

    const tone = seededRand(i * 59.3);
    tuftCol
      .copy(cDeep)
      .lerp(cMid, Math.min(1, tone * 1.25))
      .lerp(cTip, Math.max(0, tone - 0.35) * 1.35);
    tufts.setColorAt(i, tuftCol);
  }
  tufts.instanceMatrix.needsUpdate = true;
  if (tufts.instanceColor) tufts.instanceColor.needsUpdate = true;
  tufts.frustumCulled = false;
  group.add(tufts);

  return group;
}

function buildCustomAssetObject(asset: CustomAssetMeta): THREE.Group | null {
  try {
    if (asset.treeRecipe) {
      const sp = asset.treeRecipe.treeType ?? 'oak';
      const cfg: StylizedCanopyConfig = {
        ...createDefaultSpeciesConfig(sp),
        ...asset.treeRecipe,
        enabled: true,
        targetTrees: 'matching',
      };
      return buildSingleCanopyTreeGroup(
        cfg,
        `flora-studio-custom-${asset.id}`,
        'painterlyPBR',
        { value: 0 },
        cfg.foliageBaseColor,
        { detail: 'forest' }
      );
    }
    if (asset.bushRecipe) {
      return buildBushGroupFromRecipe(asset.bushRecipe, { detail: 'world' });
    }
    if (asset.flowerRecipe) {
      const doc = buildFlowerDocFromRecipe(asset.flowerRecipe);
      return buildObjectMakerSceneGroup(doc, false).root;
    }
    if (asset.objectRecipe) {
      return buildObjectMakerSceneGroup(asset.objectRecipe, false).root;
    }
  } catch {
    // Graceful fallback below
  }
  return null;
}

function buildSpecimenGroup(target: FloraSpecimenPreviewTarget): {
  object: THREE.Object3D;
  showWater: boolean;
  sinkOffset: number;
} {
  try {
    if (target.kind === 'log') {
      const logObj = buildGruffaloSculptedLogGroup(target.logConfig, { detail: 'studio' });
      // Gentle 3/4 diagonal angle so both hollow open end, broken bark rim & branches are showcased
      logObj.rotation.y = 0.34;
      return { object: logObj, showWater: false, sinkOffset: 0.01 };
    }

    if (target.kind === 'tree') {
      const item = target.treeItem;
      let treeObj: THREE.Object3D;
      if (item.scatterKind === 'otherTree' && item.otherTreeSpecies) {
        treeObj = buildWeedsJsOtherTree({
          species: item.otherTreeSpecies,
          seed: 42,
          gnarl: target.gnarl,
          timeUniform: { value: 0 },
        });
      } else {
        const overrideCfg =
          item.id.startsWith('base:') && target.levelCanopyOverrides?.[item.studioSpecies]?.enabled
            ? target.levelCanopyOverrides[item.studioSpecies]
            : undefined;
        const rawBaseCfg: StylizedCanopyConfig = item.buildConfig
          ? item.buildConfig()
          : overrideCfg
            ? { ...overrideCfg, enabled: true }
            : createDefaultSpeciesConfig(item.studioSpecies, {
                enabled: true,
                targetTrees: 'matching',
              });
        // Never allow a stale trunk-slice log override to hijack a standing tree specimen (e.g. Oak)
        const baseCfg: StylizedCanopyConfig = rawBaseCfg.silvanOak?.logSlice?.enabled
          ? {
              ...rawBaseCfg,
              silvanOak: {
                ...rawBaseCfg.silvanOak,
                logSlice: undefined,
              },
            }
          : rawBaseCfg;
        const cfg: StylizedCanopyConfig = {
          ...baseCfg,
          gnarlAmount:
            baseCfg.gnarlAmount !== undefined
              ? THREE.MathUtils.clamp(
                  baseCfg.gnarlAmount * (0.65 + target.gnarl * 0.9),
                  0,
                  1
                )
              : target.gnarl * 0.55,
        };
        treeObj = buildSingleCanopyTreeGroup(
          cfg,
          `flora-studio-${item.id}`,
          target.visualStyle ?? 'painterlyPBR',
          { value: 0 },
          item.swatchHex,
          { detail: 'forest' }
        );
      }
      return { object: treeObj, showWater: false, sinkOffset: 0.02 };
    }

    if (target.kind === 'flower' || target.kind === 'plant') {
      const key = target.key;
      let obj: THREE.Object3D | null = null;
      if (key.startsWith('flora:')) {
        const geo = buildExpandedFloraGeometry(key, 0);
        const mesh = new THREE.Mesh(
          geo,
          new THREE.MeshStandardMaterial({
            vertexColors: true,
            roughness: 0.64,
            metalness: 0.02,
            side: THREE.DoubleSide,
          })
        );
        mesh.userData.sharedGeometry = true;
        obj = mesh;
      } else if (key.startsWith('bush:')) {
        obj = buildBushByPresetKey(key);
      } else if (key.startsWith('flower:') || key.startsWith('plant:')) {
        const doc = buildBotanicalPresetDocByKey(key);
        if (doc) {
          obj = buildObjectMakerSceneGroup(doc, false).root;
        }
      } else if (target.customAsset) {
        obj = buildCustomAssetObject(target.customAsset);
      }

      if (obj) {
        return {
          object: obj,
          showWater: Boolean(target.floating || target.submerged),
          sinkOffset: target.floating ? -0.02 : 0.0,
        };
      }
    }

    if (target.kind === 'mushroom') {
      const geo = buildMushroomVarietyGeometry(target.variety, {
        cluster: target.cluster,
        mutation: target.mutation,
        seed: 301,
      });
      const mesh = new THREE.Mesh(
        geo,
        new THREE.MeshStandardMaterial({
          vertexColors: true,
          roughness: 0.56,
          metalness: 0.02,
          side: THREE.DoubleSide,
        })
      );
      return { object: mesh, showWater: false, sinkOffset: 0.005 };
    }

    if (target.kind === 'vine' || target.kind === 'root') {
      return {
        object: buildVineShowcaseProp(
          target.vineKind,
          target.thickness,
          target.leafDensity,
          target.hangLength
        ),
        showWater: false,
        sinkOffset: 0.01,
      };
    }

    if (target.kind === 'moss') {
      return {
        object: buildMossLichenSpecimen(
          target.mossType,
          target.colors,
          target.strength ?? 0.85
        ),
        showWater: false,
        sinkOffset: 0.01,
      };
    }

    if (target.kind === 'custom' && target.customAsset) {
      const obj = buildCustomAssetObject(target.customAsset);
      if (obj) {
        return { object: obj, showWater: false, sinkOffset: 0.01 };
      }
    }
  } catch {
    // Fall through to graceful botanical sprout fallback
  }

  // Graceful procedural sprout fallback if a custom GLB has no editable recipe
  const fallback = buildExpandedFloraGeometry('flora:woodFern', 0);
  const fallbackMesh = new THREE.Mesh(
    fallback,
    new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.65,
      metalness: 0.02,
      side: THREE.DoubleSide,
    })
  );
  fallbackMesh.userData.sharedGeometry = true;
  return { object: fallbackMesh, showWater: false, sinkOffset: 0 };
}

export class FloraSpecimenStudioEngine {
  private readonly container: HTMLElement;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene: THREE.Scene;
  private readonly camera: THREE.PerspectiveCamera;
  private readonly pmremTarget: THREE.WebGLRenderTarget;
  private readonly isSoftwareGl: boolean;

  private readonly plinthGroup: THREE.Group;
  private readonly waterOverlay: THREE.Mesh;
  private readonly specimenAnchor: THREE.Group;
  private readonly nigelGroup: THREE.Group;

  private currentSpecimen: THREE.Object3D | null = null;
  private currentSpecimenInner: THREE.Object3D | null = null;
  private currentCacheKey = '';
  private currentKind: FloraSpecimenPreviewTarget['kind'] = 'tree';
  private rawBox = new THREE.Box3();
  private rawSize = new THREE.Vector3(1, 1, 1);
  private rawCenter = new THREE.Vector3();
  private rawSinkOffset = 0;
  private showScaleRef = false;
  private activeSizeScale = 1.0;

  private disposed = false;
  private frameId = 0;
  private timerId = 0;
  private lastTickMs = 0;

  // Smooth interactive orbit turntable
  private yaw = 0.42;
  private targetYaw = 0.42;
  private pitch = 0.28;
  private targetPitch = 0.28;
  private camDist = 3.05;
  private targetCamDist = 3.05;
  private focusY = 0.72;
  private targetFocusY = 0.72;

  private dragging = false;
  private pointerId = -1;
  private lastPointerX = 0;
  private lastPointerY = 0;
  private userOrbitedRecentlyUntil = 0;

  private resizeObserver: ResizeObserver | null = null;
  private readonly _box = new THREE.Box3();
  private readonly _size = new THREE.Vector3();
  private readonly _center = new THREE.Vector3();

  constructor(container: HTMLElement) {
    this.container = container;
    const probe = probeHardwareWebGL2();
    this.isSoftwareGl = probe.isSoftwareGl;

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      alpha: false,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: false,
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    this.renderer.setPixelRatio(
      this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2)
    );
    this.renderer.shadowMap.enabled = false;

    const canvas = this.renderer.domElement;
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    canvas.style.display = 'block';
    canvas.style.touchAction = 'none';
    this.container.appendChild(canvas);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#0E1D15');
    this.scene.fog = new THREE.FogExp2('#0E1D15', 0.045);

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.pmremTarget = pmrem.fromScene(new RoomEnvironment(), 0.04);
    this.scene.environment = this.pmremTarget.texture;
    pmrem.dispose();

    const w = Math.max(120, container.clientWidth || 260);
    const h = Math.max(120, container.clientHeight || 196);
    this.camera = new THREE.PerspectiveCamera(34, w / h, 0.05, 80);
    this.renderer.setSize(w, h, false);

    // Storybook woodland 3-point lighting rig
    const hemi = new THREE.HemisphereLight('#DDF3DE', '#261D15', 0.95);
    this.scene.add(hemi);

    const key = new THREE.DirectionalLight('#FFF1D4', 1.95);
    key.position.set(3.2, 5.4, 3.8);
    this.scene.add(key);

    const fill = new THREE.DirectionalLight('#86BBD8', 0.65);
    fill.position.set(-3.4, 2.6, 2.0);
    this.scene.add(fill);

    const rim = new THREE.DirectionalLight('#C8F59B', 1.05);
    rim.position.set(-1.6, 3.4, -3.8);
    this.scene.add(rim);

    this.scene.add(createWoodlandDome());

    this.plinthGroup = createSculptedPlinth();
    this.scene.add(this.plinthGroup);

    this.waterOverlay = createPondWaterOverlay();
    this.scene.add(this.waterOverlay);

    this.specimenAnchor = new THREE.Group();
    this.scene.add(this.specimenAnchor);

    this.nigelGroup = createNigelScaleReferenceGroup();
    this.scene.add(this.nigelGroup);

    this.bindEvents(canvas);
    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(this.container);

    this.lastTickMs = performance.now();
    this.scheduleNextFrame();
  }

  private bindEvents(canvas: HTMLCanvasElement): void {
    const onPointerDown = (e: PointerEvent) => {
      this.dragging = true;
      this.pointerId = e.pointerId;
      this.lastPointerX = e.clientX;
      this.lastPointerY = e.clientY;
      this.userOrbitedRecentlyUntil = performance.now() + 4500;
      try {
        canvas.setPointerCapture(e.pointerId);
      } catch {
        // ignore
      }
    };
    const onPointerMove = (e: PointerEvent) => {
      if (!this.dragging || e.pointerId !== this.pointerId) return;
      const dx = e.clientX - this.lastPointerX;
      const dy = e.clientY - this.lastPointerY;
      this.lastPointerX = e.clientX;
      this.lastPointerY = e.clientY;
      this.targetYaw -= dx * 0.011;
      this.targetPitch = THREE.MathUtils.clamp(this.targetPitch + dy * 0.0085, 0.06, 1.12);
      this.userOrbitedRecentlyUntil = performance.now() + 4500;
    };
    const onPointerUp = (e: PointerEvent) => {
      if (e.pointerId !== this.pointerId) return;
      this.dragging = false;
      this.pointerId = -1;
    };
    const onDblClick = () => {
      this.targetYaw = 0.42;
      this.targetPitch = 0.28;
      this.userOrbitedRecentlyUntil = 0;
    };
    const onContextLost = (e: Event) => {
      e.preventDefault();
    };

    canvas.addEventListener('pointerdown', onPointerDown);
    canvas.addEventListener('pointermove', onPointerMove);
    canvas.addEventListener('pointerup', onPointerUp);
    canvas.addEventListener('pointercancel', onPointerUp);
    canvas.addEventListener('dblclick', onDblClick);
    canvas.addEventListener('webglcontextlost', onContextLost);

    this.unbindEvents = () => {
      canvas.removeEventListener('pointerdown', onPointerDown);
      canvas.removeEventListener('pointermove', onPointerMove);
      canvas.removeEventListener('pointerup', onPointerUp);
      canvas.removeEventListener('pointercancel', onPointerUp);
      canvas.removeEventListener('dblclick', onDblClick);
      canvas.removeEventListener('webglcontextlost', onContextLost);
    };
  }

  private unbindEvents: () => void = () => {};

  private handleResize(): void {
    if (this.disposed) return;
    const w = Math.max(120, this.container.clientWidth);
    const h = Math.max(120, this.container.clientHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h, false);
  }

  public setTarget(
    target: FloraSpecimenPreviewTarget,
    showScaleRef = this.showScaleRef,
    sizeScale = this.activeSizeScale
  ): number {
    if (this.disposed) return 0;
    this.showScaleRef = showScaleRef;
    this.activeSizeScale = THREE.MathUtils.clamp(sizeScale || 1.0, 0.12, 3.0);

    if (target.cacheKey === this.currentCacheKey && this.currentSpecimen) {
      return this.applyLayoutAndFraming();
    }
    this.currentCacheKey = target.cacheKey;
    this.currentKind = target.kind;

    if (this.currentSpecimen) {
      this.specimenAnchor.remove(this.currentSpecimen);
      disposeSpecimenObject(this.currentSpecimen);
      this.currentSpecimen = null;
      this.currentSpecimenInner = null;
    }

    const built = buildSpecimenGroup(target);
    ensureWebGLCompatibleMaterials(built.object);

    const wrapper = new THREE.Group();
    wrapper.add(built.object);
    wrapper.updateMatrixWorld(true);

    // Measure unscaled world-meter bounds once so toggling Scale Ref or dragging Size is instant
    this._box.makeEmpty();
    wrapper.traverse((node) => {
      const m = node as THREE.Mesh;
      if (!m.isMesh || !m.visible || !m.geometry) return;
      if (!m.geometry.boundingBox) m.geometry.computeBoundingBox();
      if (!m.geometry.boundingBox) return;
      const b = m.geometry.boundingBox.clone();
      b.applyMatrix4(m.matrixWorld);
      this._box.union(b);
    });

    if (this._box.isEmpty()) {
      this._box.setFromObject(wrapper);
    }

    this.rawBox.copy(this._box);
    this._box.getSize(this.rawSize);
    this._box.getCenter(this.rawCenter);
    this.rawSinkOffset = built.sinkOffset;

    this.specimenAnchor.add(wrapper);
    this.currentSpecimen = wrapper;
    this.currentSpecimenInner = built.object;
    this.waterOverlay.visible = built.showWater;

    return this.applyLayoutAndFraming();
  }

  public setScaleReference(showScaleRef: boolean, sizeScale: number): number {
    if (this.disposed) return 0;
    this.showScaleRef = showScaleRef;
    this.activeSizeScale = THREE.MathUtils.clamp(sizeScale || 1.0, 0.12, 3.0);
    return this.applyLayoutAndFraming();
  }

  private applyLayoutAndFraming(): number {
    const inner = this.currentSpecimenInner;
    if (!inner) return 0;

    const rawHeight = Math.max(0.08, this.rawSize.y);
    const rawHoriz = Math.max(0.08, this.rawSize.x, this.rawSize.z);

    // Real-world height in meters with current Size slider applied
    const worldScale =
      this.currentKind === 'moss' || this.currentKind === 'vine' || this.currentKind === 'root'
        ? 1.0
        : this.activeSizeScale;
    const worldHeightM = rawHeight * worldScale;
    const worldHorizM = rawHoriz * worldScale;

    if (!this.showScaleRef) {
      this.nigelGroup.visible = false;

      const fitSpan =
        this.currentKind === 'log'
          ? Math.max(rawHeight * 1.15, rawHoriz * 0.86)
          : Math.max(rawHeight * 1.02, rawHoriz * 0.88);
      const desiredSpan =
        this.currentKind === 'tree'
          ? 1.72
          : this.currentKind === 'log'
          ? 1.88
          : 1.56;
      const scale = THREE.MathUtils.clamp(desiredSpan / fitSpan, 0.04, 18.0);

      inner.scale.setScalar(scale);
      inner.position.set(
        -this.rawCenter.x * scale,
        -this.rawBox.min.y * scale - this.rawSinkOffset,
        -this.rawCenter.z * scale
      );

      const finalHeight = rawHeight * scale;
      const finalHoriz = rawHoriz * scale;
      this.targetFocusY = THREE.MathUtils.clamp(finalHeight * 0.46, 0.24, 0.92);
      const radius = Math.max(finalHeight * 0.54, finalHoriz * 0.52, 0.55);
      const fovRad = THREE.MathUtils.degToRad(this.camera.fov * 0.5);
      this.targetCamDist = THREE.MathUtils.clamp(
        (radius / Math.sin(fovRad)) * 1.18,
        1.95,
        4.35
      );
    } else {
      // Exact 1:1 world-meter comparison side-by-side with 1.60m Nigel!
      this.nigelGroup.visible = true;

      // Place Nigel nicely beside the specimen's silhouette (underneath outer branches for wide trees)
      const specOffsetHalf =
        this.currentKind === 'tree'
          ? Math.min(worldHorizM * 0.34, 1.35)
          : Math.min(worldHorizM * 0.52, 1.1);
      const gapM = Math.max(0.28, specOffsetHalf + 0.32);
      const totalWidthM = Math.max(worldHorizM, gapM + 0.55);
      const combinedHeightM = Math.max(worldHeightM, NIGEL_WORLD_HEIGHT_M);
      const fitWorldSpan = Math.max(combinedHeightM * 1.04, totalWidthM * 0.86);
      const unitScale = THREE.MathUtils.clamp(1.74 / fitWorldSpan, 0.04, 4.5);

      const specScale = worldScale * unitScale;
      const pairCenterOffsetX = gapM * 0.42 * unitScale;

      inner.scale.setScalar(specScale);
      inner.position.set(
        -this.rawCenter.x * specScale - pairCenterOffsetX,
        -this.rawBox.min.y * specScale - this.rawSinkOffset * 0.5,
        -this.rawCenter.z * specScale
      );

      this.nigelGroup.scale.setScalar(unitScale);
      this.nigelGroup.position.set(gapM * unitScale - pairCenterOffsetX, 0.0, 0.08 * unitScale);
      this.nigelGroup.rotation.y = -0.35;

      const finalHeight = combinedHeightM * unitScale;
      const finalWidth = totalWidthM * unitScale;
      this.targetFocusY = THREE.MathUtils.clamp(finalHeight * 0.47, 0.28, 0.96);
      const radius = Math.max(finalHeight * 0.55, finalWidth * 0.5, 0.62);
      const fovRad = THREE.MathUtils.degToRad(this.camera.fov * 0.5);
      this.targetCamDist = THREE.MathUtils.clamp(
        (radius / Math.sin(fovRad)) * 1.24,
        2.1,
        4.6
      );
    }

    if (this.isSoftwareGl) {
      this.focusY = this.targetFocusY;
      this.camDist = this.targetCamDist;
      this.yaw = this.targetYaw;
      this.pitch = this.targetPitch;
    }

    return worldHeightM;
  }

  private scheduleNextFrame(): void {
    if (this.disposed) return;
    if (this.isSoftwareGl) {
      const gl = this.renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync ? gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0) : null;
      gl.flush();
      const poll = () => {
        if (this.disposed) {
          if (sync) gl.deleteSync(sync);
          return;
        }
        const state = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
        if (state === gl.UNSIGNALED) {
          this.timerId = window.setTimeout(poll, 8);
        } else {
          if (sync) gl.deleteSync(sync);
          this.timerId = window.setTimeout(() => this.tick(), 90);
        }
      };
      this.timerId = window.setTimeout(poll, 8);
    } else {
      this.frameId = requestAnimationFrame(() => this.tick());
    }
  }

  private tick(): void {
    if (this.disposed) return;
    const now = performance.now();
    const dt = Math.min(0.06, Math.max(0.001, (now - this.lastTickMs) / 1000));
    this.lastTickMs = now;

    if (!this.isSoftwareGl && !this.dragging && now > this.userOrbitedRecentlyUntil) {
      this.targetYaw += dt * 0.22;
    }

    const damp = this.isSoftwareGl ? 100 : 10;
    this.yaw = THREE.MathUtils.damp(this.yaw, this.targetYaw, damp, dt);
    this.pitch = THREE.MathUtils.damp(this.pitch, this.targetPitch, damp, dt);
    this.camDist = THREE.MathUtils.damp(this.camDist, this.targetCamDist, damp, dt);
    this.focusY = THREE.MathUtils.damp(this.focusY, this.targetFocusY, damp, dt);

    const cosP = Math.cos(this.pitch);
    this.camera.position.set(
      Math.sin(this.yaw) * cosP * this.camDist,
      this.focusY + Math.sin(this.pitch) * this.camDist,
      Math.cos(this.yaw) * cosP * this.camDist
    );
    this.camera.lookAt(0, this.focusY, 0);

    this.renderer.render(this.scene, this.camera);
    this.scheduleNextFrame();
  }

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    if (this.frameId) cancelAnimationFrame(this.frameId);
    if (this.timerId) clearTimeout(this.timerId);
    this.unbindEvents();
    this.resizeObserver?.disconnect();
    this.resizeObserver = null;

    if (this.currentSpecimen) {
      this.specimenAnchor.remove(this.currentSpecimen);
      disposeSpecimenObject(this.currentSpecimen);
      this.currentSpecimen = null;
    }
    disposeSpecimenObject(this.plinthGroup);
    disposeSpecimenObject(this.nigelGroup);
    if (this.waterOverlay.geometry) this.waterOverlay.geometry.dispose();
    (this.waterOverlay.material as THREE.Material).dispose();
    this.pmremTarget.dispose();

    const dom = this.renderer.domElement;
    forceReleaseRendererContext(this.renderer);
    if (dom.parentElement) dom.parentElement.removeChild(dom);
  }
}
