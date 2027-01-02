import type {
  StoryLightBodyPart,
  StoryLightItem,
  StoryLightKind,
  StoryLightRole,
  StoryLightSide,
  StorySceneItem,
} from '../../types/maker';

export interface StoryLightRoleSpec {
  role: StoryLightRole;
  label: string;
  shortLabel: string;
  defaultName: string;
  defaultKind: StoryLightKind;
  color: string;
  intensity: number;
  softness: number;
  castShadow: boolean;
  azimuthDeg: number;
  elevationDeg: number;
  distance: number;
  side: StoryLightSide;
  targetBodyPart: StoryLightBodyPart;
  spotAngleDeg: number;
  panelWidth: number;
  panelHeight: number;
  falloffDistance: number;
  decay: number;
}

export const STORY_LIGHT_ROLE_ORDER: readonly StoryLightRole[] = [
  'key',
  'fill',
  'rim',
  'back',
  'accent',
];

export const STORY_LIGHT_ROLE_SPECS: Record<StoryLightRole, StoryLightRoleSpec> = {
  key: {
    role: 'key',
    label: 'Key Light',
    shortLabel: 'Key',
    defaultName: 'Key Light',
    defaultKind: 'spot',
    color: '#FFF4DC',
    intensity: 2.2,
    softness: 0.45,
    castShadow: true,
    azimuthDeg: 38,
    elevationDeg: 38,
    distance: 4.0,
    side: 'left',
    targetBodyPart: 'head',
    spotAngleDeg: 38,
    panelWidth: 2.4,
    panelHeight: 1.8,
    falloffDistance: 18,
    decay: 1.35,
  },
  fill: {
    role: 'fill',
    label: 'Fill Light',
    shortLabel: 'Fill',
    defaultName: 'Fill Panel',
    defaultKind: 'panel',
    color: '#CFE3FF',
    intensity: 2.4,
    softness: 0.8,
    castShadow: false,
    azimuthDeg: 318,
    elevationDeg: 18,
    distance: 3.8,
    side: 'right',
    targetBodyPart: 'chest',
    spotAngleDeg: 58,
    panelWidth: 2.8,
    panelHeight: 2.1,
    falloffDistance: 18,
    decay: 1.15,
  },
  rim: {
    role: 'rim',
    label: 'Rim Light',
    shortLabel: 'Rim',
    defaultName: 'Rim Light',
    defaultKind: 'spot',
    color: '#FFD986',
    intensity: 2.4,
    softness: 0.35,
    castShadow: false,
    azimuthDeg: 215,
    elevationDeg: 28,
    distance: 3.2,
    side: 'right',
    targetBodyPart: 'head',
    spotAngleDeg: 30,
    panelWidth: 1.6,
    panelHeight: 2.2,
    falloffDistance: 16,
    decay: 1.35,
  },
  back: {
    role: 'back',
    label: 'Back Light',
    shortLabel: 'Back',
    defaultName: 'Back Light',
    defaultKind: 'spot',
    color: '#FFF0CE',
    intensity: 2.1,
    softness: 0.5,
    castShadow: false,
    azimuthDeg: 180,
    elevationDeg: 34,
    distance: 3.5,
    side: 'free',
    targetBodyPart: 'head',
    spotAngleDeg: 44,
    panelWidth: 2.4,
    panelHeight: 1.8,
    falloffDistance: 16,
    decay: 1.3,
  },
  accent: {
    role: 'accent',
    label: 'Accent',
    shortLabel: 'Accent',
    defaultName: 'Accent Light',
    defaultKind: 'point',
    color: '#FFE6A8',
    intensity: 1.4,
    softness: 0.6,
    castShadow: false,
    azimuthDeg: 75,
    elevationDeg: 22,
    distance: 2.8,
    side: 'left',
    targetBodyPart: 'chest',
    spotAngleDeg: 40,
    panelWidth: 1.8,
    panelHeight: 1.4,
    falloffDistance: 14,
    decay: 1.4,
  },
};

export const STORY_LIGHT_BODY_PARTS: ReadonlyArray<{
  id: StoryLightBodyPart;
  label: string;
  shortLabel: string;
  fallbackHeightFrac: number;
}> = [
  { id: 'head', label: 'Head & Face', shortLabel: 'Head', fallbackHeightFrac: 1.48 },
  { id: 'chest', label: 'Chest / Torso', shortLabel: 'Chest', fallbackHeightFrac: 1.12 },
  { id: 'body', label: 'Whole Body', shortLabel: 'Body', fallbackHeightFrac: 0.95 },
  { id: 'hips', label: 'Hips / Waist', shortLabel: 'Hips', fallbackHeightFrac: 0.82 },
  { id: 'leftHand', label: 'Left Hand', shortLabel: 'L Hand', fallbackHeightFrac: 0.92 },
  { id: 'rightHand', label: 'Right Hand', shortLabel: 'R Hand', fallbackHeightFrac: 0.92 },
  { id: 'feet', label: 'Feet / Ground', shortLabel: 'Feet', fallbackHeightFrac: 0.14 },
];

export function normalizeDeg360(deg: number): number {
  const n = deg % 360;
  return n < 0 ? n + 360 : n;
}

/**
 * Keeps an orbit azimuth angle constrained to the requested character-relative side.
 * 0° = directly in front, 90° = Left (+X), 270° = Right (-X), 180° = behind.
 */
export function clampAzimuthForSide(azimuthDeg: number, side: StoryLightSide | undefined): number {
  const az = normalizeDeg360(azimuthDeg);
  if (!side || side === 'free') return az;
  if (side === 'left') {
    if (az > 180) {
      // Mirror across front/back plane so any right-side coordinate lands symmetrically on the left
      const mirrored = normalizeDeg360(360 - az);
      return Math.max(8, Math.min(172, mirrored));
    }
    return Math.max(8, Math.min(172, az));
  }
  // side === 'right' (188..352)
  if (az < 180) {
    const mirrored = normalizeDeg360(360 - az);
    return Math.max(188, Math.min(352, mirrored));
  }
  return Math.max(188, Math.min(352, az));
}

export function mirrorAzimuthSide(azimuthDeg: number): number {
  const az = normalizeDeg360(azimuthDeg);
  return Math.round(normalizeDeg360(360 - az));
}

export function getSideBoundsForRole(side: StoryLightSide): { min: number; max: number } {
  if (side === 'left') return { min: 8, max: 172 };
  if (side === 'right') return { min: 188, max: 352 };
  return { min: 0, max: 360 };
}

export function inferLightRole(light: StoryLightItem): StoryLightRole {
  if (light.role) return light.role;
  const n = `${light.id} ${light.name}`.toLowerCase();
  if (/\bkey\b|\bsun\b/.test(n) || light.kind === 'directional') return 'key';
  if (/\brim\b|\bedge\b|\bkick/.test(n)) return 'rim';
  if (/\bfill\b|\bbounce\b|\bsoftbox\b/.test(n)) return 'fill';
  if (/\bback\b|\bhair\b|\bhalo\b/.test(n)) return 'back';
  if (typeof light.orbitAzimuthDeg === 'number') {
    const az = normalizeDeg360(light.orbitAzimuthDeg);
    if (az >= 162 && az <= 198) return 'back';
    if (az > 105 && az < 255) return 'rim';
    if (light.kind === 'panel' || light.intensity <= 1.25) return 'fill';
    return 'key';
  }
  if (light.kind === 'panel') return 'fill';
  return 'accent';
}

export function getLightKindLabel(kind: StoryLightKind): string {
  switch (kind) {
    case 'directional':
      return 'Sun';
    case 'spot':
      return 'Spot';
    case 'panel':
      return 'Panel';
    case 'point':
    default:
      return 'Point';
  }
}

export function getLightRoleLabel(role: StoryLightRole): string {
  return STORY_LIGHT_ROLE_SPECS[role]?.shortLabel ?? 'Accent';
}

/**
 * Finds the best matching existing light for a requested cinematic role
 * (preferring a light already targeting `targetCharId`, then world-level lights).
 */
export function findLightByRole(
  lights: readonly StoryLightItem[],
  role: StoryLightRole,
  opts?: { targetCharId?: string | null; worldId?: string | null }
): StoryLightItem | undefined {
  const worldId = opts?.worldId;
  const matchesWorld = (l: StoryLightItem) => !worldId || !l.worldId || l.worldId === worldId;
  const pool = lights.filter(matchesWorld);

  if (opts?.targetCharId) {
    const charMatch = pool.find(
      (l) => l.assignedItemId === opts.targetCharId && inferLightRole(l) === role
    );
    if (charMatch) return charMatch;
  }

  return pool.find((l) => inferLightRole(l) === role);
}

/**
 * Automatically detects the next uncovered role in the standard 4-point rig:
 * Key -> Rim -> Fill -> Back -> Accent.
 */
export function detectNextMissingLightRole(
  lights: readonly StoryLightItem[],
  opts?: { targetCharId?: string | null; worldId?: string | null }
): StoryLightRole {
  const priority: StoryLightRole[] = ['key', 'rim', 'fill', 'back'];
  for (const role of priority) {
    if (!findLightByRole(lights, role, opts)) {
      return role;
    }
  }
  return 'accent';
}

/**
 * Computes world-space light position + target from character-relative orbit settings.
 */
export function computeCharacterOrbitWorldPosition(
  targetCenter: [number, number, number],
  targetYawDeg: number,
  orbitAzimuthDeg: number,
  orbitElevationDeg: number,
  orbitDistance: number,
  side?: StoryLightSide
): [number, number, number] {
  const safeAz = clampAzimuthForSide(orbitAzimuthDeg, side);
  const azRad = ((safeAz + targetYawDeg) * Math.PI) / 180;
  const elRad = (Math.max(-35, Math.min(85, orbitElevationDeg)) * Math.PI) / 180;
  const dist = Math.max(0.5, orbitDistance);
  const cosEl = Math.cos(elRad);
  return [
    Number((targetCenter[0] + Math.sin(azRad) * cosEl * dist).toFixed(2)),
    Number((targetCenter[1] + Math.sin(elRad) * dist).toFixed(2)),
    Number((targetCenter[2] + Math.cos(azRad) * cosEl * dist).toFixed(2)),
  ];
}

/**
 * Builds a complete, ready-to-render StoryLightItem for any discovered/requested role,
 * automatically choosing optimal type (Spot / Panel / Point), character target, body part, and side.
 */
export function buildStudioLightForRole(params: {
  id: string;
  role: StoryLightRole;
  existingCount: number;
  targetItem?: StorySceneItem | null;
  worldId?: string;
  kindOverride?: StoryLightKind;
  existingLightsOnTarget?: readonly StoryLightItem[];
}): StoryLightItem {
  const spec = STORY_LIGHT_ROLE_SPECS[params.role];
  const kind = params.kindOverride ?? spec.defaultKind;

  // Smart non-colliding side detection: if Key already sits on Left, nudge Fill/Rim to Right (and vice versa)
  let chosenSide = spec.side;
  let chosenAz = spec.azimuthDeg;
  const keyOnTarget = params.existingLightsOnTarget?.find((l) => inferLightRole(l) === 'key');
  if (keyOnTarget && params.role === 'fill') {
    const keyAz = normalizeDeg360(keyOnTarget.orbitAzimuthDeg ?? 38);
    if (keyAz > 180) {
      chosenSide = 'left';
      chosenAz = 42;
    } else {
      chosenSide = 'right';
      chosenAz = 318;
    }
  } else if (keyOnTarget && params.role === 'rim') {
    const keyAz = normalizeDeg360(keyOnTarget.orbitAzimuthDeg ?? 38);
    if (keyAz > 180) {
      chosenSide = 'left';
      chosenAz = 145;
    } else {
      chosenSide = 'right';
      chosenAz = 215;
    }
  }

  const target = params.targetItem;
  const isCharacter = Boolean(target && target.kind === 'character');
  const bodyPart: StoryLightBodyPart = isCharacter ? spec.targetBodyPart : 'body';
  const heightFrac =
    STORY_LIGHT_BODY_PARTS.find((p) => p.id === bodyPart)?.fallbackHeightFrac ?? 1.0;
  const scaleY = target ? Math.max(0.25, Math.abs(target.scale[1] || 1)) : 1;
  const tgtWorld: [number, number, number] = target
    ? [
        target.position[0],
        Number((target.position[1] + (isCharacter ? heightFrac * scaleY : 0.7 * scaleY)).toFixed(2)),
        target.position[2],
      ]
    : [0, 1.0, 0];

  const posWorld = computeCharacterOrbitWorldPosition(
    tgtWorld,
    target ? target.rotationDeg[1] : 0,
    chosenAz,
    spec.elevationDeg,
    spec.distance,
    chosenSide
  );

  const duplicateRoleCount = (params.existingLightsOnTarget ?? []).filter(
    (l) => inferLightRole(l) === params.role
  ).length;
  const charSuffix = target ? ` (${target.name})` : '';
  const numSuffix = duplicateRoleCount > 0 ? ` ${duplicateRoleCount + 1}` : '';

  return {
    id: params.id,
    ...(params.worldId ? { worldId: params.worldId } : {}),
    name: `${spec.defaultName}${numSuffix}${charSuffix}`,
    kind,
    role: params.role,
    color: spec.color,
    intensity: spec.intensity,
    softness: spec.softness,
    castShadow: kind === 'panel' ? false : spec.castShadow,
    position: posWorld,
    target: tgtWorld,
    visible: true,
    locked: false,
    assignedItemId: target?.id ?? null,
    targetBodyPart: bodyPart,
    lightSide: chosenSide,
    orbitAzimuthDeg: chosenAz,
    orbitElevationDeg: spec.elevationDeg,
    orbitDistance: spec.distance,
    falloffDistance: spec.falloffDistance,
    decay: spec.decay,
    spotAngleDeg: spec.spotAngleDeg,
    panelWidth: spec.panelWidth,
    panelHeight: spec.panelHeight,
  };
}
