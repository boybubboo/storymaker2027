import * as THREE from 'three';
import type {
  StoryMaterialFinish,
  StoryPbrChannelGrade,
  StoryPbrChannelId,
  StoryPbrChannelPreview,
  StoryRenderStyle,
  StorySceneItem,
} from '../../../types/maker';

export const PBR_CHANNEL_DEFS: { id: StoryPbrChannelId; label: string; isColor: boolean }[] = [
  { id: 'map', label: 'Albedo / Color', isColor: true },
  { id: 'normalMap', label: 'Normal Map', isColor: false },
  { id: 'bumpMap', label: 'Bump Map', isColor: false },
  { id: 'roughnessMap', label: 'Matte / Roughness', isColor: false },
  { id: 'metalnessMap', label: 'Metalness', isColor: false },
  { id: 'alphaMap', label: 'Alpha Map', isColor: false },
  { id: 'aoMap', label: 'AO Map', isColor: false },
  { id: 'emissiveMap', label: 'Emissive Map', isColor: true },
];

const gradedTextureCache = new Map<string, THREE.CanvasTexture>();

export function drawTextureSourceToCanvas(
  tex: THREE.Texture,
  maxSize = 512,
  filterStr?: string
): HTMLCanvasElement | null {
  const img = tex.image as
    | HTMLImageElement
    | HTMLCanvasElement
    | ImageBitmap
    | { data?: Uint8Array | Uint8ClampedArray; width?: number; height?: number }
    | undefined;
  if (!img) return null;
  const rawW = (img as { width?: number }).width ?? 0;
  const rawH = (img as { height?: number }).height ?? 0;
  if (rawW <= 0 || rawH <= 0) return null;

  const scale = Math.min(1, maxSize / Math.max(rawW, rawH));
  const w = Math.max(1, Math.round(rawW * scale));
  const h = Math.max(1, Math.round(rawH * scale));
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  if (filterStr) ctx.filter = filterStr;

  const dataImg = img as { data?: Uint8Array | Uint8ClampedArray; width?: number; height?: number };
  if (dataImg.data && dataImg.width && dataImg.height) {
    const tmp = document.createElement('canvas');
    tmp.width = dataImg.width;
    tmp.height = dataImg.height;
    const tctx = tmp.getContext('2d');
    if (!tctx) return null;
    const clamped = new Uint8ClampedArray(dataImg.data);
    tctx.putImageData(new ImageData(clamped, dataImg.width, dataImg.height), 0, 0);
    ctx.drawImage(tmp, 0, 0, w, h);
  } else {
    ctx.drawImage(img as CanvasImageSource, 0, 0, w, h);
  }
  return canvas;
}

export function buildFilterString(g: StoryPbrChannelGrade, isColor = true): string {
  const b = Math.max(0.05, 1 + (g.brightness ?? 0));
  const c = Math.max(0.05, 1 + (g.contrast ?? 0));
  if (!isColor) {
    return `brightness(${b.toFixed(3)}) contrast(${c.toFixed(3)})`;
  }
  const h = g.hueDeg ?? 0;
  const s = Math.max(0, 1 + (g.saturation ?? 0));
  return `brightness(${b.toFixed(3)}) contrast(${c.toFixed(3)}) hue-rotate(${h.toFixed(1)}deg) saturate(${s.toFixed(3)})`;
}

export function hasPixelGrade(g: StoryPbrChannelGrade | undefined, chId: StoryPbrChannelId): boolean {
  if (!g) return false;
  // Normal maps encode tangent-space XYZ vectors; baking CSS filters skews the neutral (128,128,255) vector.
  if (chId === 'normalMap') return false;
  const isColor = chId === 'map' || chId === 'emissiveMap';
  if (Math.abs(g.brightness ?? 0) > 0.005 || Math.abs(g.contrast ?? 0) > 0.005) return true;
  if (isColor && (Math.abs(g.hueDeg ?? 0) > 0.5 || Math.abs(g.saturation ?? 0) > 0.005)) return true;
  return false;
}

export function hasNonZeroGrade(g: StoryPbrChannelGrade | undefined): boolean {
  if (!g) return false;
  return (
    Math.abs(g.brightness ?? 0) > 0.005 ||
    Math.abs(g.contrast ?? 0) > 0.005 ||
    Math.abs(g.hueDeg ?? 0) > 0.5 ||
    Math.abs(g.saturation ?? 0) > 0.005 ||
    (g.strength !== undefined && Math.abs(g.strength - 1) > 0.005)
  );
}

export function getOrCreateGradedTexture(
  origTex: THREE.Texture,
  grade: StoryPbrChannelGrade,
  isColor: boolean
): THREE.Texture {
  const sig = `${origTex.uuid}|${isColor ? 'c' : 'd'}|${(grade.brightness ?? 0).toFixed(2)}|${(
    grade.contrast ?? 0
  ).toFixed(2)}|${isColor ? (grade.hueDeg ?? 0).toFixed(1) : '0'}|${
    isColor ? (grade.saturation ?? 0).toFixed(2) : '0'
  }`;
  const cached = gradedTextureCache.get(sig);
  if (cached) return cached;

  const canvas = drawTextureSourceToCanvas(origTex, 512, buildFilterString(grade, isColor));
  if (!canvas) return origTex;
  const nextTex = new THREE.CanvasTexture(canvas);
  nextTex.flipY = origTex.flipY;
  nextTex.wrapS = origTex.wrapS;
  nextTex.wrapT = origTex.wrapT;
  nextTex.repeat.copy(origTex.repeat);
  nextTex.offset.copy(origTex.offset);
  nextTex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  nextTex.needsUpdate = true;
  gradedTextureCache.set(sig, nextTex);
  return nextTex;
}

export function resolveMaterialSlotKeyAndLabel(
  mat: THREE.MeshStandardMaterial,
  mesh: THREE.Mesh,
  fallbackIdx: number
): { key: string; label: string } {
  const rawName = (mat.name || mesh.name || `Part_${fallbackIdx}`).trim();
  const cleanLabel = rawName
    .replace(/^Procedural_/i, '')
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase())
    .trim();
  const key = rawName.toLowerCase().replace(/[^a-z0-9]+/g, '_') || `part_${fallbackIdx}`;
  return { key, label: cleanLabel || `Part ${fallbackIdx}` };
}

export function buildChannelPreviewsForMaterials(
  mats: THREE.MeshStandardMaterial[]
): StoryPbrChannelPreview[] {
  const firstByChannel: Partial<
    Record<StoryPbrChannelId, { tex: THREE.Texture | null; mat: THREE.MeshStandardMaterial }>
  > = {};
  const fallbackMat = mats[0] ?? null;
  for (const mat of mats) {
    const origMaps = (
      mat.userData.__storyOrig as { maps?: Record<StoryPbrChannelId, THREE.Texture | null> } | undefined
    )?.maps;
    for (const ch of PBR_CHANNEL_DEFS) {
      if (firstByChannel[ch.id]?.tex) continue;
      const tex =
        origMaps?.[ch.id] ??
        ((mat as unknown as Record<string, THREE.Texture | null>)[ch.id] ?? null);
      if (tex) {
        firstByChannel[ch.id] = { tex, mat };
      }
    }
  }
  return PBR_CHANNEL_DEFS.map((ch) => {
    const found = firstByChannel[ch.id];
    const tex = found?.tex ?? null;
    const mat = found?.mat ?? fallbackMat;
    let thumbnailUrl: string | undefined;
    if (tex) {
      const c = drawTextureSourceToCanvas(tex, 96);
      if (c) {
        try {
          thumbnailUrl = c.toDataURL('image/png');
        } catch {
          // ignore cross-origin
        }
      }
    }
    let solidHex: string | undefined;
    let valueLabel: string | undefined;
    if (mat) {
      const origColor = (mat.userData.__storyOrig as { color?: THREE.Color | null } | undefined)
        ?.color;
      const col = origColor ?? mat.color;
      if (ch.id === 'map' && col) solidHex = `#${col.getHexString()}`;
      if (ch.id === 'emissiveMap' && mat.emissive) solidHex = `#${mat.emissive.getHexString()}`;
      if (ch.id === 'roughnessMap' && typeof mat.roughness === 'number') {
        valueLabel = `Rough ${mat.roughness.toFixed(2)}`;
      }
      if (ch.id === 'metalnessMap' && typeof mat.metalness === 'number') {
        valueLabel = `Metal ${mat.metalness.toFixed(2)}`;
      }
      if (ch.id === 'alphaMap' && typeof mat.opacity === 'number') {
        valueLabel = `Alpha ${mat.opacity.toFixed(2)}`;
      }
    }
    return {
      id: ch.id,
      label: ch.label,
      hasTexture: Boolean(tex),
      thumbnailUrl,
      solidHex,
      valueLabel,
    };
  });
}

export function applyMaterialLookOverrides(
  root: THREE.Object3D,
  item: StorySceneItem,
  renderStyle: StoryRenderStyle
): void {
  const finish: StoryMaterialFinish = item.textureStyle ?? 'default';
  const hasExplicitTint = Boolean(item.styleTint);
  const explicitColor = hasExplicitTint ? new THREE.Color(item.styleTint!) : null;
  const woodColor = new THREE.Color('#B7793F');

  let matAutoIdx = 0;
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh || !mesh.material) return;
    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    mats.forEach((rawMat) => {
      const mat = rawMat as THREE.MeshStandardMaterial;
      if (!mat || typeof mat !== 'object') return;
      matAutoIdx += 1;
      if (!mat.userData.__storyMatKey) {
        mat.userData.__storyMatKey = resolveMaterialSlotKeyAndLabel(mat, mesh, matAutoIdx).key;
      }
      const slotKey = mat.userData.__storyMatKey as string;
      if (!mat.userData.__storyOrig) {
        mat.userData.__storyOrig = {
          color: mat.color ? mat.color.clone() : null,
          roughness: typeof mat.roughness === 'number' ? mat.roughness : 0.65,
          metalness: typeof mat.metalness === 'number' ? mat.metalness : 0.08,
          envMapIntensity: typeof mat.envMapIntensity === 'number' ? mat.envMapIntensity : 1,
          opacity: typeof mat.opacity === 'number' ? mat.opacity : 1,
          transparent: Boolean(mat.transparent),
          normalScale: mat.normalScale ? mat.normalScale.clone() : null,
          bumpScale: typeof mat.bumpScale === 'number' ? mat.bumpScale : 1,
          aoMapIntensity: typeof mat.aoMapIntensity === 'number' ? mat.aoMapIntensity : 1,
          emissiveIntensity: typeof mat.emissiveIntensity === 'number' ? mat.emissiveIntensity : 1,
          maps: {
            map: mat.map ?? null,
            normalMap: mat.normalMap ?? null,
            bumpMap: mat.bumpMap ?? null,
            roughnessMap: mat.roughnessMap ?? null,
            metalnessMap: mat.metalnessMap ?? null,
            alphaMap: mat.alphaMap ?? null,
            aoMap: mat.aoMap ?? null,
            emissiveMap: mat.emissiveMap ?? null,
          } as Record<StoryPbrChannelId, THREE.Texture | null>,
        };
      }
      const orig = mat.userData.__storyOrig as {
        color: THREE.Color | null;
        roughness: number;
        metalness: number;
        envMapIntensity: number;
        opacity: number;
        transparent: boolean;
        normalScale: THREE.Vector2 | null;
        bumpScale: number;
        aoMapIntensity: number;
        emissiveIntensity: number;
        maps: Record<StoryPbrChannelId, THREE.Texture | null>;
      };

      const globalGrades = item.pbrChannelGrades ?? {};
      const partGrades = item.pbrMaterialGrades?.[slotKey] ?? {};
      const grades: Partial<Record<StoryPbrChannelId, StoryPbrChannelGrade>> = { ...globalGrades };
      for (const ch of PBR_CHANNEL_DEFS) {
        if (partGrades[ch.id] && hasNonZeroGrade(partGrades[ch.id])) {
          grades[ch.id] = partGrades[ch.id];
        }
      }
      for (const ch of PBR_CHANNEL_DEFS) {
        const origTex = orig.maps[ch.id];
        const chGrade = grades[ch.id];
        if (origTex) {
          (mat as unknown as Record<string, THREE.Texture | null>)[ch.id] = hasPixelGrade(chGrade, ch.id)
            ? getOrCreateGradedTexture(origTex, chGrade!, ch.isColor)
            : origTex;
        }
      }

      if (mat.color && orig.color) {
        if (explicitColor) {
          mat.color.copy(orig.color).lerp(explicitColor, 0.72);
        } else if (finish === 'warmWood') {
          mat.color.copy(orig.color).lerp(woodColor, 0.45);
        } else {
          mat.color.copy(orig.color);
        }
        const mapGrade = grades.map;
        if (!orig.maps.map && hasNonZeroGrade(mapGrade)) {
          const hsl = { h: 0, s: 0, l: 0 };
          mat.color.getHSL(hsl);
          hsl.h = (((hsl.h + (mapGrade?.hueDeg ?? 0) / 360) % 1) + 1) % 1;
          hsl.s = THREE.MathUtils.clamp(hsl.s * (1 + (mapGrade?.saturation ?? 0)), 0, 1);
          const cFac = 1 + (mapGrade?.contrast ?? 0);
          const bOff = (mapGrade?.brightness ?? 0) * 0.45;
          hsl.l = THREE.MathUtils.clamp((hsl.l - 0.5) * cFac + 0.5 + bOff, 0, 1);
          mat.color.setHSL(hsl.h, hsl.s, hsl.l);
        }
      }

      if (typeof mat.roughness === 'number') {
        let targetRough = item.roughness ?? orig.roughness;
        if (grades.roughnessMap?.strength !== undefined) {
          targetRough = THREE.MathUtils.clamp(
            targetRough * Math.max(0, grades.roughnessMap.strength),
            0.04,
            1
          );
        } else if (!orig.maps.roughnessMap && grades.roughnessMap?.brightness) {
          targetRough = THREE.MathUtils.clamp(
            targetRough + grades.roughnessMap.brightness * 0.5,
            0.04,
            1
          );
        }
        let targetMetal = orig.metalness;
        if (grades.metalnessMap?.strength !== undefined) {
          targetMetal = THREE.MathUtils.clamp(
            orig.metalness === 0 && grades.metalnessMap.strength > 1
              ? Math.min(1, (grades.metalnessMap.strength - 1) * 0.5)
              : targetMetal * Math.max(0, grades.metalnessMap.strength),
            0,
            1
          );
        }
        if (finish === 'matteClay') {
          targetRough = Math.max(targetRough, 0.88);
          targetMetal = 0.03;
        } else if (finish === 'brushedMetal') {
          targetRough = Math.min(targetRough, 0.28);
          targetMetal = 0.82;
        } else if (finish === 'warmWood') {
          targetRough = Math.max(targetRough, 0.72);
          targetMetal = 0.04;
        } else if (finish === 'stone') {
          targetRough = Math.max(targetRough, 0.92);
          targetMetal = 0.02;
        }
        if (renderStyle === 'matte') {
          targetRough = Math.min(1, targetRough + 0.18);
          targetMetal *= 0.4;
        } else if (renderStyle === 'stylized') {
          targetRough = 0.86;
          targetMetal = 0.02;
        }
        mat.roughness = THREE.MathUtils.clamp(targetRough, 0.04, 1);
        if (typeof mat.metalness === 'number') {
          mat.metalness = THREE.MathUtils.clamp(targetMetal, 0, 1);
        }
      }

      if (typeof mat.envMapIntensity === 'number') {
        mat.envMapIntensity =
          renderStyle === 'stylized'
            ? 0.22
            : renderStyle === 'matte'
            ? 0.45
            : orig.envMapIntensity;
      }

      if (mat.normalScale && orig.normalScale) {
        const nBoost =
          grades.normalMap?.strength !== undefined
            ? grades.normalMap.strength
            : 1 + (grades.normalMap?.contrast ?? 0) * 0.8 + (grades.normalMap?.brightness ?? 0) * 0.5;
        mat.normalScale.copy(orig.normalScale).multiplyScalar(Math.max(0, nBoost));
      }
      if (typeof mat.bumpScale === 'number') {
        const bBoost =
          grades.bumpMap?.strength !== undefined
            ? grades.bumpMap.strength
            : 1 + (grades.bumpMap?.contrast ?? 0) * 0.8 + (grades.bumpMap?.brightness ?? 0) * 0.5;
        mat.bumpScale = orig.bumpScale * Math.max(0, bBoost);
      }
      if (typeof mat.aoMapIntensity === 'number') {
        const aoBoost = grades.aoMap?.strength ?? 1;
        mat.aoMapIntensity = orig.aoMapIntensity * THREE.MathUtils.clamp(aoBoost, 0, 3);
      }
      if (typeof mat.emissiveIntensity === 'number') {
        const emBoost = grades.emissiveMap?.strength ?? 1;
        mat.emissiveIntensity = orig.emissiveIntensity * THREE.MathUtils.clamp(emBoost, 0, 4);
      }
      const itemOpacity = THREE.MathUtils.clamp(item.opacity ?? 1, 0, 1);
      const alphaStrength = grades.alphaMap?.strength;
      if (alphaStrength !== undefined) {
        mat.opacity = THREE.MathUtils.clamp(orig.opacity * alphaStrength * itemOpacity, 0, 1);
        mat.transparent = mat.opacity < 0.99 || orig.transparent;
      } else if (!orig.maps.alphaMap && grades.alphaMap && hasNonZeroGrade(grades.alphaMap)) {
        const gradedOp = THREE.MathUtils.clamp(
          orig.opacity + (grades.alphaMap.brightness ?? 0) * 0.85,
          0.05,
          1
        );
        mat.opacity = gradedOp * itemOpacity;
        mat.transparent = mat.opacity < 0.99 || orig.transparent;
      } else {
        mat.opacity = orig.opacity * itemOpacity;
        mat.transparent = mat.opacity < 0.99 || orig.transparent;
      }
      mat.needsUpdate = true;
    });
  });
}
