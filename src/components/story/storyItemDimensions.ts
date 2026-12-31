import { useEffect, useState } from 'react';

export const METERS_PER_FOOT = 0.3048;
export const METERS_PER_INCH = 0.0254;
export const INCHES_PER_METER = 39.37007874015748;

export interface FeetInchesParts {
  sign: 1 | -1;
  feet: number;
  inches: number;
  totalInches: number;
}

export function metersToFeetInches(meters: number): FeetInchesParts {
  const safe = Number.isFinite(meters) ? meters : 0;
  const sign: 1 | -1 = safe < 0 ? -1 : 1;
  const absInches = Math.abs(safe) * INCHES_PER_METER;
  // Round to nearest 0.1 inch and carry 12.0" cleanly into +1 ft
  let rounded = Math.round(absInches * 10) / 10;
  let feet = Math.floor(rounded / 12);
  let inches = Math.round((rounded - feet * 12) * 10) / 10;
  if (inches >= 12) {
    feet += 1;
    inches = 0;
  }
  return { sign, feet, inches, totalInches: sign * rounded };
}

export function feetInchesToMeters(feet: number, inches: number, sign: 1 | -1 = 1): number {
  const f = Number.isFinite(feet) ? feet : 0;
  const i = Number.isFinite(inches) ? inches : 0;
  return sign * (f * METERS_PER_FOOT + i * METERS_PER_INCH);
}

export function formatFeetInches(meters: number, opts?: { signed?: boolean; decimals?: 0 | 1 }): string {
  const { sign, feet, inches } = metersToFeetInches(meters);
  const decimals = opts?.decimals ?? 0;
  let dispFeet = feet;
  let dispInches = decimals === 0 ? Math.round(inches) : Number(inches.toFixed(1));
  if (dispInches >= 12) {
    dispFeet += 1;
    dispInches = 0;
  }
  const prefix = sign < 0 ? '-' : opts?.signed && (dispFeet > 0 || dispInches > 0) ? '+' : '';
  if (dispFeet === 0) {
    return `${prefix}${dispInches}"`;
  }
  return `${prefix}${dispFeet}' ${dispInches}"`;
}

// ============================================================================
// Live 3D Unscaled Base Dimensions Registry (meters at scale [1, 1, 1])
// ============================================================================

const baseSizeMap = new Map<string, [number, number, number]>();
const listeners = new Set<() => void>();

function emit(): void {
  listeners.forEach((cb) => cb());
}

export function setStoryItemBaseSize(itemId: string, sizeM: [number, number, number]): void {
  const sx = Math.max(0.02, Number.isFinite(sizeM[0]) ? sizeM[0] : 1);
  const sy = Math.max(0.02, Number.isFinite(sizeM[1]) ? sizeM[1] : 1);
  const sz = Math.max(0.02, Number.isFinite(sizeM[2]) ? sizeM[2] : 1);
  const prev = baseSizeMap.get(itemId);
  if (
    prev &&
    Math.abs(prev[0] - sx) < 0.005 &&
    Math.abs(prev[1] - sy) < 0.005 &&
    Math.abs(prev[2] - sz) < 0.005
  ) {
    return;
  }
  baseSizeMap.set(itemId, [sx, sy, sz]);
  emit();
}

export function clearStoryItemBaseSize(itemId: string): void {
  if (baseSizeMap.delete(itemId)) {
    emit();
  }
}

export function getStoryItemBaseSize(
  itemId: string,
  kind: 'character' | 'object' | 'fx' | 'audio'
): [number, number, number] {
  const cached = baseSizeMap.get(itemId);
  if (cached) return cached;
  return kind === 'character' ? [0.64, 1.72, 0.42] : [1.0, 1.0, 1.0];
}

export function useStoryItemBaseSize(
  itemId: string,
  kind: 'character' | 'object' | 'fx' | 'audio'
): [number, number, number] {
  const [size, setSize] = useState<[number, number, number]>(() =>
    getStoryItemBaseSize(itemId, kind)
  );
  useEffect(() => {
    setSize(getStoryItemBaseSize(itemId, kind));
    const onUpdate = () => setSize(getStoryItemBaseSize(itemId, kind));
    listeners.add(onUpdate);
    return () => {
      listeners.delete(onUpdate);
    };
  }, [itemId, kind]);
  return size;
}
