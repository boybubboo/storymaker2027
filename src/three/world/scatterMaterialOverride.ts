import * as THREE from 'three';
import type {
  ScatterItem,
  ScatterMaterialOverride,
  ScatterPartMaterialOverride,
  SceneryTextureSlot,
} from '../../types/maker';
import { applySurfaceTextureToMaterial } from '../rendering/customTextureManager';

export interface ScatterPartDescriptor {
  id: string;
  label: string;
  defaultSlot: SceneryTextureSlot;
  defaultSwatch: string;
  defaultRoughness: number;
}

export interface ScatterDisplayMeta {
  label: string;
  subtitle: string;
  accentHex: string;
  parts: ScatterPartDescriptor[];
}

export function isSculptedLogScatter(item: ScatterItem): boolean {
  return item.treePresetId === 'base:log' || Boolean(item.logConfig) || Boolean(item.silvanLogSlice?.enabled);
}

export function getScatterDisplayMeta(item: ScatterItem): ScatterDisplayMeta {
  if (isSculptedLogScatter(item)) {
    return {
      label: 'Sculpted Log',
      subtitle: 'Woodland Prop',
      accentHex: '#8F513D',
      parts: [
        { id: 'bark', label: 'Outer Bark', defaultSlot: 'treeBark', defaultSwatch: '#8F513D', defaultRoughness: 0.9 },
        { id: 'endGrain', label: 'End Grain', defaultSlot: 'woodStructures', defaultSwatch: '#C8A072', defaultRoughness: 0.88 },
        { id: 'inner', label: 'Hollow', defaultSlot: 'treeBark', defaultSwatch: '#7A583A', defaultRoughness: 0.94 },
      ],
    };
  }

  switch (item.kind) {
    case 'cattail':
      return {
        label: 'Cattail',
        subtitle: 'Waterside Flora',
        accentHex: '#6E3F20',
        parts: [
          { id: 'head', label: 'Velvet Head', defaultSlot: 'treeBark', defaultSwatch: '#6B3E20', defaultRoughness: 0.95 },
          { id: 'stems', label: 'Stems & Leaves', defaultSlot: 'flowerStems', defaultSwatch: '#5C8A3A', defaultRoughness: 0.78 },
        ],
      };
    case 'reed':
      return {
        label: 'Riverbank Reed',
        subtitle: 'Waterside Flora',
        accentHex: '#648E40',
        parts: [
          { id: 'all', label: 'Reed Blades', defaultSlot: 'flowerStems', defaultSwatch: '#648E40', defaultRoughness: 0.74 },
        ],
      };
    case 'rock':
      return {
        label:
          item.rockClass === 'boulder'
            ? 'Boulder'
            : item.rockClass === 'pebble'
            ? 'Pebble'
            : 'Rock',
        subtitle: 'Stone & Terrain',
        accentHex: item.rockPrimaryColor ?? '#868980',
        parts: [
          { id: 'all', label: 'Stone Surface', defaultSlot: 'rocks', defaultSwatch: item.rockPrimaryColor ?? '#868980', defaultRoughness: 0.88 },
        ],
      };
    case 'mushroom':
      return {
        label: 'Mushroom',
        subtitle: 'Woodland Fungi',
        accentHex: '#C2553E',
        parts: [
          { id: 'cap', label: 'Cap', defaultSlot: 'flowerPetals', defaultSwatch: '#C2553E', defaultRoughness: 0.62 },
          { id: 'stem', label: 'Stem & Gills', defaultSlot: 'woodStructures', defaultSwatch: '#E4DAC8', defaultRoughness: 0.78 },
        ],
      };
    case 'flower':
      return {
        label: 'Wildflower',
        subtitle: 'Meadow Flora',
        accentHex: '#E07AA2',
        parts: [
          { id: 'petals', label: 'Petals', defaultSlot: 'flowerPetals', defaultSwatch: '#E07AA2', defaultRoughness: 0.56 },
          { id: 'stems', label: 'Stems & Leaves', defaultSlot: 'flowerStems', defaultSwatch: '#4F8238', defaultRoughness: 0.76 },
        ],
      };
    case 'lilypad':
      return {
        label: 'Lilypad',
        subtitle: 'Pond Flora',
        accentHex: '#3E844A',
        parts: [
          { id: 'all', label: 'Pad Surface', defaultSlot: 'bushes', defaultSwatch: '#3E844A', defaultRoughness: 0.58 },
        ],
      };
    case 'pine':
    case 'oak':
    case 'birch':
    case 'tree':
    case 'otherTree':
    case 'deadTree': {
      const treeName =
        item.kind === 'pine'
          ? 'Pine Tree'
          : item.kind === 'birch'
          ? 'Birch Tree'
          : item.kind === 'deadTree'
          ? 'Dead Tree'
          : item.kind === 'otherTree' && item.otherTreeSpecies
          ? `${item.otherTreeSpecies.charAt(0).toUpperCase()}${item.otherTreeSpecies.slice(1)} Tree`
          : 'Oak Tree';
      return {
        label: treeName,
        subtitle: 'Woodland Tree',
        accentHex: '#4E7D44',
        parts: [
          { id: 'bark', label: 'Trunk & Bark', defaultSlot: 'treeBark', defaultSwatch: '#7E543A', defaultRoughness: 0.88 },
          { id: 'canopy', label: 'Canopy & Leaves', defaultSlot: 'treeCanopy', defaultSwatch: '#4B823E', defaultRoughness: 0.78 },
        ],
      };
    }
    case 'fern':
    case 'broadleaf':
    case 'plant':
    case 'bush':
    case 'berryBush':
    case 'tallGrass': {
      const plantName =
        item.kind === 'fern'
          ? 'Woodland Fern'
          : item.kind === 'broadleaf'
          ? 'Broadleaf Plant'
          : item.kind === 'berryBush'
          ? 'Berry Bush'
          : item.kind === 'tallGrass'
          ? 'Grass Tuft'
          : 'Woodland Plant';
      return {
        label: plantName,
        subtitle: 'Forest Foliage',
        accentHex: '#4E8A3D',
        parts: [
          { id: 'all', label: 'Foliage Surface', defaultSlot: 'bushes', defaultSwatch: '#4E8A3D', defaultRoughness: 0.78 },
        ],
      };
    }
    default:
      return {
        label: 'Scene Prop',
        subtitle: 'World Object',
        accentHex: '#6F8B78',
        parts: [
          { id: 'all', label: 'Surface', defaultSlot: 'rocks', defaultSwatch: '#8A8E82', defaultRoughness: 0.82 },
        ],
      };
  }
}

export function isPartOverrideActive(part?: ScatterPartMaterialOverride | null): boolean {
  if (!part) return false;
  if (part.texture?.enabled && part.texture.textureId) return true;
  if (part.tintHex && (part.tintStrength ?? 0) > 0.01) return true;
  if (typeof part.bumpStrength === 'number' && part.bumpStrength > 0.01) return true;
  if (typeof part.roughness === 'number') return true;
  if (typeof part.brightness === 'number' && Math.abs(part.brightness) > 0.01) return true;
  return false;
}

export function hasActiveScatterMaterialOverride(item?: ScatterItem | null): boolean {
  if (!item?.materialOverride?.parts) return false;
  return Object.values(item.materialOverride.parts).some((p) => isPartOverrideActive(p));
}

export function collectScatterOverrideTextureIds(scatter?: ScatterItem[] | null): string[] {
  if (!scatter || scatter.length === 0) return [];
  const ids = new Set<string>();
  for (let i = 0; i < scatter.length; i++) {
    const parts = scatter[i].materialOverride?.parts;
    if (!parts) continue;
    for (const part of Object.values(parts)) {
      if (part?.texture?.enabled && part.texture.textureId) {
        ids.add(part.texture.textureId);
      }
    }
  }
  return Array.from(ids);
}

/**
 * Compact signature that detects any per-object materialOverride, scale, or rotation edit
 * so WorldViewport3D refreshes scatter cleanly even when scatter.length is unchanged.
 */
export function computeScatterOverrideSignature(scatter?: ScatterItem[] | null): string {
  if (!scatter || scatter.length === 0) return '';
  const chunks: string[] = [];
  for (let i = 0; i < scatter.length; i++) {
    const it = scatter[i];
    if (!it.materialOverride && !it.logConfig) continue;
    const parts = it.materialOverride?.parts;
    if (parts) {
      const partSig = Object.entries(parts)
        .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
        .map(([k, p]) => {
          const t = p.texture;
          const tSig =
            t && t.enabled && t.textureId
              ? `${t.textureId}:${t.repeatX.toFixed(2)}:${t.repeatY.toFixed(2)}:${Math.round(
                  t.rotationDeg
                )}:${t.offsetX.toFixed(2)}:${t.offsetY.toFixed(2)}:${t.flipX ? 1 : 0}${
                  t.flipY ? 1 : 0
                }:${t.bumpStrength.toFixed(2)}:${t.roughness.toFixed(2)}:${Math.round(
                  t.hueShift
                )}:${t.saturation.toFixed(2)}:${t.value.toFixed(2)}:${t.contrast.toFixed(2)}:${
                  t.weathering ?? 'none'
                }:${(t.weatheringIntensity ?? 0.65).toFixed(2)}:${(t.tintStrength ?? 0.15).toFixed(2)}`
              : '';
          return `${k}=${p.tintHex ?? ''}:${(p.tintStrength ?? 0).toFixed(2)}:${(
            p.bumpStrength ?? -1
          ).toFixed(2)}:${(p.roughness ?? -1).toFixed(2)}:${(p.brightness ?? 0).toFixed(2)}:${tSig}`;
        })
        .join(',');
      chunks.push(
        `${it.id}@${it.size.toFixed(2)}@${it.rotation.toFixed(2)}[${partSig}]`
      );
    }
  }
  return chunks.join('|');
}

// ============================================================================
// PROCEDURAL SEAMLESS TACTILE ORGANIC MICRO-BUMP TEXTURE
// Gives instant stop-motion / velvety / clay / stone bump relief even before uploading an image!
// ============================================================================
let _sharedMicroBumpTex: THREE.CanvasTexture | null = null;

export function getOrganicMicroBumpTexture(): THREE.CanvasTexture {
  if (_sharedMicroBumpTex) return _sharedMicroBumpTex;
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const img = ctx.createImageData(size, size);

  const hash = (x: number, y: number, seed: number) => {
    const n = Math.sin(x * 127.1 + y * 311.7 + seed * 74.7) * 43758.5453;
    return n - Math.floor(n);
  };

  const smoothTileNoise = (u: number, v: number, freq: number, seed: number) => {
    const gx = u * freq;
    const gy = v * freq;
    const ix = Math.floor(gx);
    const iy = Math.floor(gy);
    const fx = gx - ix;
    const fy = gy - iy;
    const sx = fx * fx * (3 - 2 * fx);
    const sy = fy * fy * (3 - 2 * fy);
    const x0 = ((ix % freq) + freq) % freq;
    const x1 = (x0 + 1) % freq;
    const y0 = ((iy % freq) + freq) % freq;
    const y1 = (y0 + 1) % freq;
    const a = hash(x0, y0, seed);
    const b = hash(x1, y0, seed);
    const c = hash(x0, y1, seed);
    const d = hash(x1, y1, seed);
    return (a * (1 - sx) + b * sx) * (1 - sy) + (c * (1 - sx) + d * sx) * sy;
  };

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      // Layered organic fiber + clay dimple grain (seamless tileable)
      const coarse = smoothTileNoise(u, v, 8, 1);
      const mid = smoothTileNoise(u, v, 20, 2);
      const fine = smoothTileNoise(u, v, 48, 3);
      const fiber = smoothTileNoise(u * 2, v, 14, 4);
      const val = coarse * 0.34 + mid * 0.3 + fine * 0.22 + fiber * 0.14;
      const byte = THREE.MathUtils.clamp(Math.round(val * 255), 0, 255);
      const idx = (y * size + x) * 4;
      img.data[idx] = byte;
      img.data[idx + 1] = byte;
      img.data[idx + 2] = byte;
      img.data[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 3);
  tex.needsUpdate = true;
  _sharedMicroBumpTex = tex;
  return tex;
}

/**
 * Applies a single ScatterPartMaterialOverride cleanly onto any MeshStandardMaterial
 * (including WebGPU MeshStandardNodeMaterial) without breaking wind sway or vertex colors.
 */
export function applyScatterPartOverrideToMaterial(
  mat: THREE.Material,
  override: ScatterPartMaterialOverride | undefined,
  opts?: { baseTintHex?: string }
): void {
  if (!override || !isPartOverrideActive(override)) return;
  if (!(mat instanceof THREE.MeshStandardMaterial) && !(mat instanceof THREE.MeshToonMaterial)) {
    return;
  }

  // Snapshot baseline material color/bump/roughness once so repeated slider updates never compound
  if (!mat.userData.__origBaseCaptured) {
    mat.userData.__origBaseCaptured = true;
    mat.userData.__origColorHex = `#${mat.color.getHexString()}`;
    mat.userData.__origRoughness = 'roughness' in mat ? mat.roughness : 0.82;
    mat.userData.__origBumpScale = 'bumpScale' in mat ? mat.bumpScale : 0.025;
    mat.userData.__origHasMap = Boolean(mat.map);
    mat.userData.__origMap = mat.map;
    mat.userData.__origBumpMap = 'bumpMap' in mat ? mat.bumpMap : null;
    mat.userData.__origNormalMap = mat.normalMap;
    mat.userData.__origNormalScale = mat.normalScale ? mat.normalScale.clone() : new THREE.Vector2(1, 1);
  }

  const origColorHex = (mat.userData.__origColorHex as string) || opts?.baseTintHex || '#FFFFFF';
  const origRoughness = typeof mat.userData.__origRoughness === 'number' ? mat.userData.__origRoughness : 0.82;
  const origBumpScale = typeof mat.userData.__origBumpScale === 'number' ? mat.userData.__origBumpScale : 0.025;

  const hasCustomImage = Boolean(override.texture?.enabled && override.texture.textureId);

  if (hasCustomImage && override.texture) {
    const applied = applySurfaceTextureToMaterial(mat, override.texture, {
      baseTintHex: override.tintHex || opts?.baseTintHex,
      isToon: mat instanceof THREE.MeshToonMaterial,
    });
    if (applied) {
      // Layer optional direct tint & brightness nudge over the custom texture
      if (override.tintHex && (override.tintStrength ?? 0) > 0.01) {
        const tintCol = new THREE.Color(override.tintHex);
        mat.color.set('#FFFFFF').lerp(tintCol, THREE.MathUtils.clamp(override.tintStrength ?? 0, 0, 1));
      }
      if (typeof override.brightness === 'number' && Math.abs(override.brightness) > 0.01) {
        const lift = 1 + THREE.MathUtils.clamp(override.brightness, -0.45, 0.45);
        mat.color.multiplyScalar(lift);
      }
      // Allow quick bump/roughness sliders to refine on top if explicitly set
      if (typeof override.roughness === 'number' && 'roughness' in mat) {
        mat.roughness = THREE.MathUtils.clamp(override.roughness, 0.05, 1.0);
      }
      mat.needsUpdate = true;
      return;
    }
  }

  // Restore original procedural maps when no custom image is active
  mat.map = (mat.userData.__origMap as THREE.Texture | null) ?? null;
  mat.normalMap = (mat.userData.__origNormalMap as THREE.Texture | null) ?? null;
  if (mat.userData.__origNormalScale instanceof THREE.Vector2 && mat.normalScale) {
    mat.normalScale.copy(mat.userData.__origNormalScale);
  }
  if ('bumpMap' in mat) {
    mat.bumpMap = (mat.userData.__origBumpMap as THREE.Texture | null) ?? null;
  }

  // Direct color tint (works seamlessly with both textured & vertex-colored meshes!)
  const baseCol = new THREE.Color(origColorHex);
  if (override.tintHex && (override.tintStrength ?? 0) > 0.01) {
    const tintCol = new THREE.Color(override.tintHex);
    baseCol.lerp(tintCol, THREE.MathUtils.clamp(override.tintStrength ?? 0, 0, 1));
  }
  if (typeof override.brightness === 'number' && Math.abs(override.brightness) > 0.01) {
    const lift = 1 + THREE.MathUtils.clamp(override.brightness, -0.45, 0.45);
    baseCol.multiplyScalar(lift);
  }
  mat.color.copy(baseCol);

  // Roughness override
  if ('roughness' in mat) {
    mat.roughness =
      typeof override.roughness === 'number'
        ? THREE.MathUtils.clamp(override.roughness, 0.05, 1.0)
        : origRoughness;
  }

  // Instant organic tactile bump relief (enhances existing bump/normal map OR attaches micro-bump!)
  if (typeof override.bumpStrength === 'number') {
    const bStr = THREE.MathUtils.clamp(override.bumpStrength, 0, 1);
    if (bStr > 0.01) {
      if (mat.normalMap && mat.normalScale) {
        const boost = 0.6 + bStr * 2.4;
        const origNS = mat.userData.__origNormalScale as THREE.Vector2;
        mat.normalScale.set(origNS.x * boost, origNS.y * boost);
      } else if ('bumpMap' in mat) {
        if (!mat.bumpMap) {
          mat.bumpMap = getOrganicMicroBumpTexture();
        }
        mat.bumpScale = Math.max(origBumpScale, 0.012) + bStr * 0.14;
      }
    } else if ('bumpScale' in mat) {
      mat.bumpScale = origBumpScale;
    }
  }

  mat.needsUpdate = true;
}

/**
 * Infers the semantic part id ('head', 'stems', 'bark', 'endGrain', 'inner', 'canopy', 'cap', 'stem', 'petals', 'all')
 * from a mesh's explicit `userData.scatterPart` or mesh name.
 */
function resolveMeshPartId(mesh: THREE.Mesh, item: ScatterItem): string {
  const explicit = mesh.userData?.scatterPart;
  if (typeof explicit === 'string' && explicit.length > 0) return explicit;

  const n = (mesh.name || '').toLowerCase();
  const pp = String(mesh.userData?.paintPart || '').toLowerCase();

  if (isSculptedLogScatter(item)) {
    if (n.includes('endgrain') || n.includes('end_grain') || n.includes('cap')) return 'endGrain';
    if (n.includes('hollow') || n.includes('inner')) return 'inner';
    return 'bark';
  }
  if (item.kind === 'cattail') {
    if (n.includes('head')) return 'head';
    if (n.includes('stem') || n.includes('leaf')) return 'stems';
  }
  if (item.kind === 'mushroom') {
    if (n.includes('cap')) return 'cap';
    if (n.includes('stem') || n.includes('stalk') || n.includes('gill')) return 'stem';
  }
  if (item.kind === 'flower') {
    if (n.includes('petal') || n.includes('blossom') || n.includes('bloom') || n.includes('head')) {
      return 'petals';
    }
    if (n.includes('stem') || n.includes('leaf') || n.includes('stalk')) return 'stems';
  }
  if (
    item.kind === 'pine' ||
    item.kind === 'oak' ||
    item.kind === 'birch' ||
    item.kind === 'tree' ||
    item.kind === 'otherTree' ||
    item.kind === 'deadTree'
  ) {
    if (
      n.includes('leaf') ||
      n.includes('leaves') ||
      n.includes('canopy') ||
      n.includes('foliage') ||
      n.includes('needle') ||
      n.includes('crown') ||
      pp === 'canopy'
    ) {
      return 'canopy';
    }
    return 'bark';
  }
  return 'all';
}

/**
 * Clones materials on a standalone Hero Prop group (once) and applies the item's ScatterMaterialOverride.
 * Safe to call repeatedly during live slider drags without mutating any shared batch materials!
 */
export function applyScatterMaterialOverrideToObject(
  root: THREE.Object3D,
  item: ScatterItem
): void {
  const override: ScatterMaterialOverride | undefined = item.materialOverride;
  if (!override || !hasActiveScatterMaterialOverride(item)) return;

  root.traverse((node) => {
    if (!(node instanceof THREE.Mesh)) return;
    const partId = resolveMeshPartId(node, item);
    const partOverride = override.parts[partId] ?? override.parts.all;
    if (!partOverride || !isPartOverrideActive(partOverride)) return;

    const applyOne = (m: THREE.Material): THREE.Material => {
      const target = m.userData?.__heroClonedFor === item.id ? m : m.clone();
      target.userData = { ...target.userData, __heroClonedFor: item.id };
      applyScatterPartOverrideToMaterial(target, partOverride);
      return target;
    };

    if (Array.isArray(node.material)) {
      node.material = node.material.map(applyOne);
    } else if (node.material) {
      node.material = applyOne(node.material);
    }
  });
}
