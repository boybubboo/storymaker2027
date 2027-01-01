/**
 * Stride Jump Player — Retargets Jakey's real Stride v0.2.2 motion-captured jump clips
 * (`Jump`, `Hop`, `Leap`, `Bound`) directly from the bundled `driver.json` motion rig onto
 * any Story Mode character rig without touching face, jaw, eye, or lip-sync bones.
 *
 * Copyright (c) 2026 jakey — https://git.patch.gg/jakey/stride (MIT License)
 */
import * as THREE from 'three';
import {
  getSharedStrideMotionRig,
  STRIDE_TO_RIG_ROLE,
  type StrideActor,
} from './strideAdapter';
import type { RigBoneRole } from '../types/maker';

export interface StrideJumpRigTarget {
  getRoleBoneNode(role: RigBoneRole): THREE.Object3D | null;
  resetToRestPose(): void;
}

export type StrideJumpClipKey = 'Jump' | 'Hop' | 'Leap' | 'Bound';

interface StrideRawTrack {
  name: string;
  values: Float32Array;
}

interface StrideRawClip {
  key: string;
  duration: number;
  rate: number;
  travel?: Array<[number, number]>;
  flight?: [number, number];
  animation: {
    tracks: StrideRawTrack[];
  };
}

interface CachedJumpClipData {
  key: StrideJumpClipKey;
  duration: number;
  rate: number;
  frameCount: number;
  travel: Array<[number, number]>;
  flight: [number, number];
  hipsPosValues: Float32Array | null;
  hipsBaseY: number;
  quatTracks: Array<{ boneName: string; values: Float32Array }>;
}

const DEFAULT_JUMP_DURATIONS: Record<StrideJumpClipKey, number> = {
  Jump: 1.4583333,
  Hop: 1.5,
  Leap: 1.2083334,
  Bound: 0.90625,
};

// Reference standing leg length in Stride's skeleton (~0.86m) used to scale travel & height
const STRIDE_REF_LEG_METERS = 0.86;

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const smoothstep01 = (t: number) => {
  const c = clamp(t, 0, 1);
  return c * c * (3 - 2 * c);
};

// Shared singleton actor used solely to read & evaluate the 4 Stride jump clips (zero duplicate JSON load)
let sharedJumpActor: StrideActor | null = null;
const cachedClips = new Map<StrideJumpClipKey, CachedJumpClipData>();

function ensureJumpActor(): StrideActor {
  if (!sharedJumpActor) {
    const rig = getSharedStrideMotionRig();
    const actor = rig.actor({
      style: {},
      responsive: true,
      handling: 1,
      autoTraverse: false,
    });
    actor.root.updateMatrixWorld(true);
    sharedJumpActor = actor;
  }
  return sharedJumpActor;
}

function getClipData(key: StrideJumpClipKey): CachedJumpClipData | null {
  const cached = cachedClips.get(key);
  if (cached) return cached;

  const actor = ensureJumpActor() as StrideActor & { clips?: StrideRawClip[] };
  const raw = actor.clips?.find((c) => c.key === key);
  if (!raw || !raw.animation?.tracks?.length) return null;

  const rate = raw.rate || 96;
  let hipsPosValues: Float32Array | null = null;
  const quatTracks: Array<{ boneName: string; values: Float32Array }> = [];
  let frameCount = 0;

  for (const tr of raw.animation.tracks) {
    if (tr.name === 'Hips.position') {
      hipsPosValues = tr.values;
      frameCount = Math.max(frameCount, Math.floor(tr.values.length / 3));
    } else if (tr.name.endsWith('.quaternion')) {
      const boneName = tr.name.slice(0, -'.quaternion'.length);
      quatTracks.push({ boneName, values: tr.values });
      frameCount = Math.max(frameCount, Math.floor(tr.values.length / 4));
    }
  }

  const hipsBaseY = hipsPosValues && hipsPosValues.length >= 2 ? hipsPosValues[1] : 1.0;
  const data: CachedJumpClipData = {
    key,
    duration: raw.duration || DEFAULT_JUMP_DURATIONS[key],
    rate,
    frameCount: Math.max(1, frameCount),
    travel: Array.isArray(raw.travel) ? raw.travel : [],
    flight: raw.flight ?? [0, Math.max(0, frameCount - 1)],
    hipsPosValues,
    hipsBaseY,
    quatTracks,
  };
  cachedClips.set(key, data);
  return data;
}

/**
 * Selects the authentic Stride jump clip based on current momentum & directional input:
 * - Standing still with no move input -> `Jump` (vertical crouch, launch, land)
 * - Walking or moving from idle -> `Hop` (lead leg swings forward, springy forward hop)
 * - Running -> `Leap` (long athletic running leap)
 * - Sprinting -> `Bound` (high-speed sprint bound)
 */
export function chooseStrideJumpClip(
  speedMetersPerSec: number,
  hasMoveInput: boolean,
  isRunning = false
): StrideJumpClipKey {
  if (speedMetersPerSec >= 3.8 || (isRunning && speedMetersPerSec >= 3.2)) return 'Bound';
  if ((isRunning && (hasMoveInput || speedMetersPerSec >= 0.4)) || speedMetersPerSec >= 1.75) {
    return 'Leap';
  }
  if (hasMoveInput || speedMetersPerSec >= 0.25) return 'Hop';
  return 'Jump';
}

export function getStrideJumpDuration(key: StrideJumpClipKey): number {
  const data = getClipData(key);
  return data ? data.duration : DEFAULT_JUMP_DURATIONS[key];
}

export interface StrideJumpRootSample {
  forwardTravelMeters: number;
  sideTravelMeters: number;
  hipHeightDeltaMeters: number;
  durationSec: number;
  normU: number;
  inFlight: boolean;
}

/**
 * Samples Stride's exact root travel curve (`extras.travel`) and pelvis height arc (`Hips.position.y`)
 * scaled to the character's measured leg length.
 */
export function sampleStrideJumpRoot(
  key: StrideJumpClipKey,
  elapsedSec: number,
  legLengthMeters = STRIDE_REF_LEG_METERS
): StrideJumpRootSample {
  const data = getClipData(key);
  const durationSec = data ? data.duration : DEFAULT_JUMP_DURATIONS[key];
  const scale = clamp(legLengthMeters / STRIDE_REF_LEG_METERS, 0.3, 1.85);
  const tClamped = clamp(elapsedSec, 0, durationSec);
  const normU = durationSec > 1e-4 ? tClamped / durationSec : 1;

  if (!data) {
    return {
      forwardTravelMeters: 0,
      sideTravelMeters: 0,
      hipHeightDeltaMeters: Math.sin(normU * Math.PI) * 0.45 * scale,
      durationSec,
      normU,
      inFlight: normU > 0.22 && normU < 0.78,
    };
  }

  const maxIdx = Math.max(0, data.frameCount - 1);
  const fIdx = clamp(tClamped * data.rate, 0, maxIdx);
  const i0 = Math.floor(fIdx);
  const i1 = Math.min(maxIdx, i0 + 1);
  const alpha = fIdx - i0;

  // Forward & lateral root travel from Stride's extras.travel table
  let forwardTravel = 0;
  let sideTravel = 0;
  if (data.travel.length > 0) {
    const tMax = data.travel.length - 1;
    const ti0 = Math.min(tMax, i0);
    const ti1 = Math.min(tMax, i1);
    const p0 = data.travel[ti0];
    const p1 = data.travel[ti1];
    sideTravel = lerp(p0[0], p1[0], alpha) * scale;
    forwardTravel = lerp(p0[1], p1[1], alpha) * scale;
  }

  // Exact pelvis height delta relative to frame 0 (negative during crouch dip, positive in flight)
  let hipDelta = 0;
  if (data.hipsPosValues && data.hipsPosValues.length >= 3) {
    const y0 = data.hipsPosValues[i0 * 3 + 1];
    const y1 = data.hipsPosValues[i1 * 3 + 1];
    hipDelta = (lerp(y0, y1, alpha) - data.hipsBaseY) * scale;
  }

  const inFlight = fIdx >= data.flight[0] && fIdx <= data.flight[1];
  return {
    forwardTravelMeters: forwardTravel,
    sideTravelMeters: sideTravel,
    hipHeightDeltaMeters: hipDelta,
    durationSec,
    normU,
    inFlight,
  };
}

/**
 * Computes a smooth crossfade envelope in/out of the Stride jump clip so takeoff and landing
 * seamlessly blend with the character's live walk/idle pose.
 */
export function computeStrideJumpBlendWeight(
  elapsedSec: number,
  durationSec: number
): number {
  const fadeIn = clamp(elapsedSec / 0.085, 0, 1);
  const fadeOut = clamp((durationSec - elapsedSec) / 0.14, 0, 1);
  return smoothstep01(Math.min(fadeIn, fadeOut));
}

interface RetargetBonePair {
  role: RigBoneRole;
  strideBone: THREE.Object3D;
  targetBone: THREE.Object3D;
  frameOffsetQuat: THREE.Quaternion;
}

// Pre-allocated scratch math objects (zero GC per frame)
const _yAxis = new THREE.Vector3(0, 1, 0);
const _qSample0 = new THREE.Quaternion();
const _qSample1 = new THREE.Quaternion();
const _qStrideWorld = new THREE.Quaternion();
const _qTargetWorld = new THREE.Quaternion();
const _qParentWorldInv = new THREE.Quaternion();
const _qLocalOut = new THREE.Quaternion();
const _savedGroupQuat = new THREE.Quaternion();
const _bindEuler = new THREE.Euler(0, 0, 0, 'YXZ');

/**
 * Per-viewport helper that binds Stride's real jump skeleton onto the active character's
 * `ProceduralRigAnimator` bones in rest pose and smoothly applies any jump clip frame-by-frame.
 */
export class StrideJumpRetargeter {
  private boundCharId: string | null = null;
  private boundRig: StrideJumpRigTarget | null = null;
  private pairs: RetargetBonePair[] = [];

  public bindIfNeeded(
    charId: string,
    rig: StrideJumpRigTarget,
    charGroup: THREE.Object3D,
    localForwardOffsetRad: number,
    basePitchRad = 0,
    baseRollRad = 0
  ): boolean {
    if (this.boundCharId === charId && this.boundRig === rig && this.pairs.length > 0) {
      return true;
    }

    const actor = ensureJumpActor();
    this.pairs = [];

    // Collect valid unique bone pairs in strict parent -> child order
    const seenRoles = new Set<RigBoneRole>();
    const rawPairs: Array<{ role: RigBoneRole; strideName: string; strideBone: THREE.Object3D; targetBone: THREE.Object3D }> = [];
    for (const [strideName, role] of STRIDE_TO_RIG_ROLE) {
      if (seenRoles.has(role)) continue;
      const strideBone = actor.byName[strideName];
      const strideRest = actor.restPose?.[strideName];
      const targetBone = rig.getRoleBoneNode(role);
      if (!strideBone || !strideRest || !targetBone) continue;
      seenRoles.add(role);
      rawPairs.push({ role, strideName, strideBone, targetBone });
    }

    if (rawPairs.length === 0) {
      this.boundCharId = null;
      this.boundRig = null;
      return false;
    }

    // Snapshot live pose & group orientation so rest-pose calibration causes zero visual flicker
    _savedGroupQuat.copy(charGroup.quaternion);
    const savedBoneQuats = rawPairs.map((p) => p.targetBone.quaternion.clone());

    // Align character's visual forward to world +Z (matching Stride's identity +Z forward)
    _bindEuler.set(basePitchRad, -localForwardOffsetRad, baseRollRad, 'YXZ');
    charGroup.quaternion.setFromEuler(_bindEuler);
    rig.resetToRestPose();
    charGroup.updateMatrixWorld(true);

    for (const p of rawPairs) {
      const strideRestWorldQuat = actor.restPose[p.strideName].rotation;
      const targetRestWorldQuat = p.targetBone.getWorldQuaternion(new THREE.Quaternion());
      // offset = inverse(strideRestWorld) * targetRestWorld
      const frameOffsetQuat = strideRestWorldQuat
        .clone()
        .invert()
        .multiply(targetRestWorldQuat);

      this.pairs.push({
        role: p.role,
        strideBone: p.strideBone,
        targetBone: p.targetBone,
        frameOffsetQuat,
      });
    }

    // Restore live orientation & pose immediately
    charGroup.quaternion.copy(_savedGroupQuat);
    for (let i = 0; i < rawPairs.length; i++) {
      rawPairs[i].targetBone.quaternion.copy(savedBoneQuats[i]);
    }
    charGroup.updateMatrixWorld(true);

    this.boundCharId = charId;
    this.boundRig = rig;
    return true;
  }

  public applyPose(
    key: StrideJumpClipKey,
    elapsedSec: number,
    visualYawRad: number,
    weight: number
  ): boolean {
    if (this.pairs.length === 0 || weight <= 1e-4) return false;
    const data = getClipData(key);
    if (!data) return false;

    const actor = ensureJumpActor();
    const tClamped = clamp(elapsedSec, 0, data.duration);
    const maxIdx = Math.max(0, data.frameCount - 1);
    const fIdx = clamp(tClamped * data.rate, 0, maxIdx);
    const i0 = Math.floor(fIdx);
    const i1 = Math.min(maxIdx, i0 + 1);
    const alpha = fIdx - i0;

    // Rotate Stride's root to match the character's current visual heading (+Z forward)
    actor.root.position.set(0, 0, 0);
    actor.root.quaternion.setFromAxisAngle(_yAxis, visualYawRad);

    // Slerp every bone track in the Stride clip onto the shared Stride skeleton
    for (let t = 0; t < data.quatTracks.length; t++) {
      const tr = data.quatTracks[t];
      const bone = actor.byName[tr.boneName];
      if (!bone) continue;
      const o0 = i0 * 4;
      const o1 = i1 * 4;
      _qSample0.set(tr.values[o0], tr.values[o0 + 1], tr.values[o0 + 2], tr.values[o0 + 3]);
      if (i1 !== i0 && alpha > 1e-4) {
        _qSample1.set(tr.values[o1], tr.values[o1 + 1], tr.values[o1 + 2], tr.values[o1 + 3]);
        _qSample0.slerp(_qSample1, alpha);
      }
      bone.quaternion.copy(_qSample0);
    }

    actor.root.updateMatrixWorld(true);

    // Retarget world rotations in parent -> child order onto the character rig
    const w = clamp(weight, 0, 1);
    for (let i = 0; i < this.pairs.length; i++) {
      const pair = this.pairs[i];
      pair.strideBone.getWorldQuaternion(_qStrideWorld);
      _qTargetWorld.copy(_qStrideWorld).multiply(pair.frameOffsetQuat);

      const parent = pair.targetBone.parent;
      if (parent) {
        parent.updateMatrixWorld(true);
        parent.getWorldQuaternion(_qParentWorldInv).invert();
        _qLocalOut.copy(_qParentWorldInv).multiply(_qTargetWorld);
      } else {
        _qLocalOut.copy(_qTargetWorld);
      }

      if (w >= 0.999) {
        pair.targetBone.quaternion.copy(_qLocalOut);
      } else {
        pair.targetBone.quaternion.slerp(_qLocalOut, w);
      }
    }

    return true;
  }

  public reset(): void {
    this.boundCharId = null;
    this.boundRig = null;
    this.pairs = [];
  }
}
