/**
 * Stride Adapter — Non-destructive bridge around unmodified MIT-licensed Stride v0.2.2
 * Copyright (c) 2026 jakey — https://git.patch.gg/jakey/stride (MIT License)
 * See src/vendor/stride/LICENSE and src/vendor/stride/licenses/ for full notices.
 *
 * Keeps Stride's core solver, `fadeTo` runtime blending, parameter math, and
 * `Stride-settings.json` format intact while normalizing rig scale/height and
 * isolating bone/retargeting offsets away from raw asset loaders and Story Mode
 * facial/lip-sync rigs.
 */
import * as THREE from 'three';
import {
  controls as STRIDE_CONTROLS,
  createMotionRig,
  createRunBlend,
  defaultStyle as STRIDE_DEFAULT_STYLE,
  groups as STRIDE_GROUPS,
  inspectHumanoid,
  normalizeStyle,
  readStyle,
  resolveStyle,
  variations as STRIDE_VARIATIONS,
  writeStyle,
  type StrideActor,
  type StrideActorInput,
  type StrideActionPlan,
  type StrideMotionRig,
  type StrideRunBlend,
  type StrideSolidWorld,
  type StrideStyle,
  type StrideStyleKey,
  type StrideStylePatch,
} from '../vendor/stride/core.js';
import type { RigBoneRole, StoryWalkGaitSettings } from '../types/maker';

export const STRIDE_ATTRIBUTION = Object.freeze({
  name: 'Stride',
  version: '0.2.2',
  author: '@jakey',
  license: 'MIT',
  url: 'https://patch.gg/jakey/stride',
  repository: 'https://git.patch.gg/jakey/stride.git',
  notice: 'Copyright (c) 2026 jakey — MIT License',
});

export {
  STRIDE_CONTROLS,
  STRIDE_DEFAULT_STYLE,
  STRIDE_GROUPS,
  STRIDE_VARIATIONS,
  inspectHumanoid,
  normalizeStyle,
  readStyle,
  resolveStyle,
  writeStyle,
};
export type {
  StrideActionPlan,
  StrideActor,
  StrideActorInput,
  StrideStyle,
  StrideStyleKey,
  StrideStylePatch,
};

export interface StrideStylePreset {
  id: string;
  label: string;
  description: string;
  style: StrideStylePatch;
  handling?: number;
  runStyle?: StrideStylePatch;
}

/** Curated presets aligned with Stride's signed -1..1 style space + height (cm) + handling (0..1). */
export const STRIDE_STYLE_PRESETS: StrideStylePreset[] = [
  {
    id: 'neutral',
    label: 'Neutral',
    description: 'Balanced Stride baseline',
    handling: 0.9,
    style: { weight: 0, stride: 0, swing: 0, cadence: 0, footwork: 0, posture: 0, bounce: 0, relax: 0 },
  },
  {
    id: 'heavy',
    label: 'Heavy & Deliberate',
    description: 'Weighty grounded steps with longer stride and calmer arms',
    handling: 0.62,
    style: { weight: 0.75, stride: 0.45, swing: -0.35, cadence: -0.25, footwork: -0.55, bounce: -0.3, posture: 0.15, relax: -0.2 },
    runStyle: { pace: -0.2, lean: 0.25, weight: 0.6 },
  },
  {
    id: 'nimble',
    label: 'Light & Nimble',
    description: 'Quick light-footed cadence with lively handling',
    handling: 1.0,
    style: { weight: -0.6, stride: -0.15, swing: 0.25, cadence: 0.45, footwork: 0.75, bounce: 0.35, relax: 0.2 },
    runStyle: { pace: 0.45, lean: 0.15, relax: 0.4 },
  },
  {
    id: 'jaunty',
    label: 'Jaunty / Enthusiastic',
    description: 'Springy, bouncy, expressive arm swing and upbeat cadence',
    handling: 0.95,
    style: { weight: -0.35, stride: 0.25, swing: 0.55, cadence: 0.3, footwork: 0.5, bounce: 0.75, energy: 0.65, swagger: 0.35, confidence: 0.45, posture: -0.2 },
    runStyle: { pace: 0.35, lean: 0.1, bounce: 0.55 },
  },
  {
    id: 'wry',
    label: 'Calm & Wry',
    description: 'Unhurried dry-wit stroll with restrained swing and settled posture',
    handling: 0.72,
    style: { weight: 0.25, stride: -0.2, swing: -0.45, cadence: -0.4, footwork: -0.15, bounce: -0.45, energy: -0.45, posture: 0.1, relax: 0.3 },
  },
  {
    id: 'sneaky',
    label: 'Sneaky / Tiptoe',
    description: 'Quiet, low-bounce, short controlled steps',
    handling: 0.92,
    style: { weight: -0.7, stride: -0.45, swing: -0.5, cadence: 0.15, footwork: 0.85, bounce: -0.65, posture: 0.45, relax: -0.35 },
  },
  {
    id: 'heroic',
    label: 'Confident / Heroic',
    description: 'Long commanding stride, chest open, steady tempo',
    handling: 0.88,
    style: { weight: 0.35, stride: 0.5, swing: 0.3, cadence: 0.05, footwork: 0.25, confidence: 0.85, swagger: 0.45, posture: -0.35, energy: 0.45 },
    runStyle: { pace: 0.5, lean: 0.2, confidence: 0.8 },
  },
];

export interface StrideIdleStylePreset {
  id: string;
  label: string;
  shortLabel: string;
  description: string;
  /** Breathing tempo multiplier (1.0 = normal resting breath) */
  breathRate: number;
  /** Breathing depth multiplier */
  breathIntensity: number;
  /** Static resting forward(+)/back(-) pitch on spine/chest in degrees */
  posturePitchDeg: number;
  /** Gentle resting weight-shift roll amplitude in degrees */
  swayRollDeg: number;
  /** Gentle resting torso yaw wander amplitude in degrees */
  swayYawDeg: number;
  /** Subtle head lift(-) / droop(+) pitch in degrees */
  headPitchDeg: number;
  /** Subtle head bob/tilt amplitude in degrees */
  headDriftDeg: number;
  /** Secondary sway speed multiplier */
  swayRate: number;
}

/** Curated per-character idle personality styles layered non-destructively while standing still. */
export const STRIDE_IDLE_STYLE_PRESETS: StrideIdleStylePreset[] = [
  {
    id: 'calm',
    label: 'Calm',
    shortLabel: 'Calm',
    description: 'Relaxed everyday breathing and easy weight shift',
    breathRate: 1.0,
    breathIntensity: 1.0,
    posturePitchDeg: 0,
    swayRollDeg: 0.8,
    swayYawDeg: 0.6,
    headPitchDeg: 0,
    headDriftDeg: 0.7,
    swayRate: 0.75,
  },
  {
    id: 'bouncy',
    label: 'Bouncy / Eager',
    shortLabel: 'Bouncy',
    description: 'Upbeat breathing, bright posture, and lively little bob',
    breathRate: 1.55,
    breathIntensity: 1.35,
    posturePitchDeg: -2.5,
    swayRollDeg: 1.9,
    swayYawDeg: 1.8,
    headPitchDeg: -3.2,
    headDriftDeg: 2.2,
    swayRate: 1.75,
  },
  {
    id: 'wry',
    label: 'Calm & Wry',
    shortLabel: 'Wry',
    description: 'Slow unhurried breathing and unbothered minimal sway',
    breathRate: 0.72,
    breathIntensity: 0.82,
    posturePitchDeg: 1.2,
    swayRollDeg: 0.35,
    swayYawDeg: 0.25,
    headPitchDeg: -0.8,
    headDriftDeg: 0.45,
    swayRate: 0.48,
  },
  {
    id: 'alert',
    label: 'Fidgety / Alert',
    shortLabel: 'Alert',
    description: 'Quick attentive breathing and curious side-to-side poise',
    breathRate: 1.7,
    breathIntensity: 1.05,
    posturePitchDeg: 1.5,
    swayRollDeg: 1.4,
    swayYawDeg: 2.4,
    headPitchDeg: -2.0,
    headDriftDeg: 2.5,
    swayRate: 2.1,
  },
  {
    id: 'tired',
    label: 'Sleepy / Slumped',
    shortLabel: 'Sleepy',
    description: 'Deep slow sighs, gentle forward slouch, and heavy settle',
    breathRate: 0.58,
    breathIntensity: 1.45,
    posturePitchDeg: 5.5,
    swayRollDeg: 1.25,
    swayYawDeg: 0.4,
    headPitchDeg: 5.2,
    headDriftDeg: 1.6,
    swayRate: 0.42,
  },
  {
    id: 'heroic',
    label: 'Poised / Proud',
    shortLabel: 'Proud',
    description: 'Chest open, chin up, steady grounded presence',
    breathRate: 0.88,
    breathIntensity: 1.15,
    posturePitchDeg: -4.2,
    swayRollDeg: 0.45,
    swayYawDeg: 0.4,
    headPitchDeg: -3.8,
    headDriftDeg: 0.5,
    swayRate: 0.58,
  },
];

export function getStrideStylePreset(id?: string | null): StrideStylePreset {
  if (!id) return STRIDE_STYLE_PRESETS[0];
  return STRIDE_STYLE_PRESETS.find((p) => p.id === id) ?? STRIDE_STYLE_PRESETS[0];
}

export function getStrideIdleStylePreset(id?: string | null): StrideIdleStylePreset {
  if (!id) return STRIDE_IDLE_STYLE_PRESETS[0];
  return (
    STRIDE_IDLE_STYLE_PRESETS.find((p) => p.id === id) ?? STRIDE_IDLE_STYLE_PRESETS[0]
  );
}

export interface EvaluatedIdleStyleMotion {
  preset: StrideIdleStylePreset;
  breathRate: number;
  breathIntensity: number;
  spineAnglesDeg: [number, number, number];
  chestAnglesDeg: [number, number, number];
  headAnglesDeg: [number, number, number];
}

/**
 * Evaluates a subtle, non-destructive additive idle style layer for a resting character.
 * Uses smooth prime-ratio oscillators so characters feel alive without looping mechanically.
 */
export function evaluateIdleStyleMotion(
  id: string | null | undefined,
  timeSec: number
): EvaluatedIdleStyleMotion {
  const preset = getStrideIdleStylePreset(id);
  const s = timeSec * preset.swayRate;
  const waveA = Math.sin(s * 0.92);
  const waveB = Math.sin(s * 1.47 + 1.1);
  const waveC = Math.sin(s * 0.63 + 2.4);
  const bobPitch = Math.abs(Math.sin(s * 1.85)) * (preset.id === 'bouncy' ? -1.4 : 0);

  const spinePitch = preset.posturePitchDeg * 0.45 + bobPitch * 0.5 + waveB * 0.35;
  const spineYaw = waveC * preset.swayYawDeg * 0.45;
  const spineRoll = waveA * preset.swayRollDeg * 0.55;

  const chestPitch = preset.posturePitchDeg * 0.55 + bobPitch * 0.5 + waveA * 0.45;
  const chestYaw = waveC * preset.swayYawDeg * 0.55;
  const chestRoll = waveA * preset.swayRollDeg * 0.45;

  const headPitch = preset.headPitchDeg + waveB * preset.headDriftDeg * 0.65;
  const headYaw = Math.sin(s * 0.78 + 0.6) * preset.headDriftDeg * 0.95;
  const headRoll = Math.sin(s * 1.12 + 1.9) * preset.headDriftDeg * 0.45;

  return {
    preset,
    breathRate: preset.breathRate,
    breathIntensity: preset.breathIntensity,
    spineAnglesDeg: [spinePitch, spineYaw, spineRoll],
    chestAnglesDeg: [chestPitch, chestYaw, chestRoll],
    headAnglesDeg: [headPitch, headYaw, headRoll],
  };
}

/** Canonical mapping from Stride's calibrated skeleton bone names to the app's RigBoneRole keys. */
export const STRIDE_TO_RIG_ROLE: ReadonlyArray<[string, RigBoneRole]> = [
  ['Hips', 'hips'],
  ['Spine', 'spine'],
  ['Spine1', 'spine'],
  ['Spine2', 'chest'],
  ['Neck', 'neck'],
  ['Head', 'head'],
  ['LeftShoulder', 'leftShoulder'],
  ['LeftArm', 'leftUpperArm'],
  ['LeftForeArm', 'leftLowerArm'],
  ['LeftHand', 'leftHand'],
  ['RightShoulder', 'rightShoulder'],
  ['RightArm', 'rightUpperArm'],
  ['RightForeArm', 'rightLowerArm'],
  ['RightHand', 'rightHand'],
  ['LeftUpLeg', 'leftUpperLeg'],
  ['LeftLeg', 'leftLowerLeg'],
  ['LeftFoot', 'leftFoot'],
  ['RightUpLeg', 'rightUpperLeg'],
  ['RightLeg', 'rightLowerLeg'],
  ['RightFoot', 'rightFoot'],
];

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

/**
 * Translates an existing app StoryWalkGaitSettings object into a Stride style patch
 * so existing Story Mode gait presets seamlessly drive Stride's `fadeTo()` pipeline.
 */
export function storyWalkGaitToStridePatch(gait: Partial<StoryWalkGaitSettings>): StrideStylePatch {
  const patch: StrideStylePatch = {};
  if (typeof gait.stepLength === 'number') {
    patch.stride = clamp((gait.stepLength - 1.0) * 1.6, -1, 1);
  }
  if (typeof gait.armSwing === 'number') {
    patch.swing = clamp((gait.armSwing - 1.0) * 1.4, -1, 1);
  }
  if (typeof gait.bob === 'number') {
    patch.bounce = clamp((gait.bob - 1.0) * 1.25, -1, 1);
  }
  if (typeof gait.sway === 'number') {
    patch.swagger = clamp((gait.sway - 0.45) * 1.15, -1, 1);
  }
  if (typeof gait.posture === 'number') {
    patch.posture = clamp(gait.posture, -1, 1);
  }
  if (typeof gait.shouldersBack === 'number') {
    patch.confidence = clamp(gait.shouldersBack, -1, 1);
  }
  if (typeof gait.kneeLift === 'number') {
    patch.footwork = clamp((gait.kneeLift - 1.0) * 1.2, -1, 1);
  }
  if (typeof gait.armHeight === 'number') {
    patch.carriage = clamp(gait.armHeight * 1.4, -1, 1);
  }
  if (typeof gait.feetSpreadDeg === 'number') {
    patch.stance = clamp(gait.feetSpreadDeg / 16, -1, 1);
  }
  return patch;
}

/**
 * Maps Stride's live interpolated style back onto a StoryWalkGaitSettings patch
 * so existing procedural/Story rig layers reflect Stride's live blends without
 * requiring destructive mesh replacement.
 */
export function strideStyleToStoryWalkGait(
  style: Partial<StrideStyle>,
  base: StoryWalkGaitSettings
): StoryWalkGaitSettings {
  const s = normalizeStyle(style);
  return {
    ...base,
    stepLength: clamp(1.0 + s.stride * 0.45, 0.45, 1.55),
    armSwing: clamp(1.0 + s.swing * 0.58, 0.15, 1.75),
    bob: clamp(1.0 + s.bounce * 0.62 - s.weight * 0.18, 0.2, 1.9),
    sway: clamp(0.45 + s.swagger * 0.65 + s.walkRoll * 0.3, 0.05, 1.9),
    posture: clamp(s.posture, -1, 1),
    shouldersBack: clamp(s.confidence, -1, 1),
    kneeLift: clamp(1.0 + s.footwork * 0.42 - s.weight * 0.16, 0.4, 1.6),
    armHeight: clamp(s.carriage * 0.45, -0.6, 0.6),
    feetSpreadDeg: clamp(s.stance * 12, -14, 16),
    torsoTwist: clamp(1.0 + s.energy * 0.35 + s.swagger * 0.25, 0.3, 1.8),
  };
}

/** Shared lazy motion rig so multiple characters reuse cached motion-matching tables. */
let sharedMotionRig: StrideMotionRig | null = null;
export function getSharedStrideMotionRig(): StrideMotionRig {
  if (!sharedMotionRig) {
    sharedMotionRig = createMotionRig();
  }
  return sharedMotionRig;
}

export interface StrideAdapterOptions {
  /** Initial style patch (weight, stride, swing, cadence, footwork, height, etc.). */
  initialStyle?: StrideStylePatch;
  /** Optional distinct running style blended via Stride's `createRunBlend`. */
  runStyle?: StrideStylePatch;
  /** Handling responsiveness in [0, 1]. */
  handling?: number;
  /** Physical actor height in centimeters (145..207) or leg length in meters. */
  size?: { height?: number; legLength?: number } | null;
  /** Optional pre-built StrideSolidWorld for native traversal queries. */
  world?: StrideSolidWorld | null;
  /** Optional ground height query callback. */
  groundAt?: (x: number, z: number, supportY?: number) => number;
  /** Initial world position [x, y, z]. */
  position?: [number, number, number];
  /** Initial facing yaw in radians. */
  headingRad?: number;
}

export interface StrideRetargetBoneTarget {
  getRoleBoneNode(role: RigBoneRole): THREE.Object3D | null | undefined;
}

interface RetargetRestPair {
  role: RigBoneRole;
  strideName: string;
  targetBone: THREE.Object3D;
  targetRestWorldQuat: THREE.Quaternion;
  strideRestWorldQuat: THREE.Quaternion;
  /** Precomputed rest offset converting Stride bone frame to target rig bone frame. */
  frameOffsetQuat: THREE.Quaternion;
}

// Pre-allocated scratch math helpers (zero GC in per-frame updates)
const _qA = new THREE.Quaternion();
const _qB = new THREE.Quaternion();
const _qParentInv = new THREE.Quaternion();
const _vA = new THREE.Vector3();

/**
 * Lightweight per-character wrapper around Stride's real `StrideActor`.
 * Never mutates source GLB loaders or destroys facial/lip-sync bones.
 */
export class StrideAdapter {
  public readonly rig: StrideMotionRig;
  public readonly actor: StrideActor;
  private runBlend: StrideRunBlend | null = null;
  private targetStylePatch: StrideStylePatch;
  private retargetPairs: RetargetRestPair[] = [];
  private retargetSourceBound = false;
  private disposed = false;

  constructor(options: StrideAdapterOptions = {}) {
    this.rig = getSharedStrideMotionRig();
    const initial = normalizeStyle(options.initialStyle ?? {});
    this.targetStylePatch = { ...initial };
    const handling = clamp(options.handling ?? 0.9, 0, 1);

    this.actor = this.rig.actor({
      style: initial,
      size: options.size ?? null,
      responsive: true,
      handling,
      autoTraverse: options.world
        ? {
            heightAt: options.world.heightAt,
            clear: options.world.clear,
            canClimb: options.world.canClimb,
          }
        : false,
    });

    if (options.groundAt) {
      this.actor.setGround(options.groundAt);
    }
    if (options.position) {
      this.actor.position.set(options.position[0], options.position[1], options.position[2]);
      this.actor.root.position.copy(this.actor.position);
    }
    if (typeof options.headingRad === 'number' && Number.isFinite(options.headingRad)) {
      this.actor.reset(options.headingRad);
    }
    if (options.runStyle) {
      this.runBlend = createRunBlend(this.actor, options.runStyle, { walk: initial });
    }
  }

  /** Smoothly blends Stride movement/build parameters over `seconds` via native `actor.fadeTo()`. */
  public fadeTo(patch: StrideStylePatch, seconds = 0.35): StrideStyle {
    if (this.disposed) return normalizeStyle(this.targetStylePatch);
    const merged = normalizeStyle({ ...this.targetStylePatch, ...patch });
    this.targetStylePatch = merged;
    return this.actor.fadeTo(patch, Math.max(0, seconds));
  }

  /** Immediately applies Stride parameters without blending. */
  public tune(patch: StrideStylePatch): StrideStyle {
    if (this.disposed) return normalizeStyle(this.targetStylePatch);
    const merged = normalizeStyle({ ...this.targetStylePatch, ...patch });
    this.targetStylePatch = merged;
    return this.actor.tune(patch);
  }

  /** Sets Stride turning/acceleration responsiveness in [0, 1]. */
  public setHandling(value: number): void {
    this.actor.handling = clamp(value, 0, 1);
  }

  /** Applies a curated Stride preset by id with smooth crossfade. */
  public applyPreset(presetId: string, seconds = 0.4): boolean {
    const preset = STRIDE_STYLE_PRESETS.find((p) => p.id === presetId);
    if (!preset) return false;
    this.fadeTo(preset.style, seconds);
    if (typeof preset.handling === 'number') {
      this.setHandling(preset.handling);
    }
    if (preset.runStyle) {
      this.runBlend = createRunBlend(this.actor, preset.runStyle, {
        walk: normalizeStyle(preset.style),
      });
    } else {
      this.runBlend = null;
    }
    return true;
  }

  /** Updates ground sampling callback used by Stride foot placement and traversal. */
  public setGround(fn: (x: number, z: number, supportY?: number) => number): void {
    this.actor.setGround(fn);
  }

  /** Teleports the internal Stride actor and resets velocity/history cleanly. */
  public syncTransform(position: [number, number, number], headingRad: number): void {
    this.actor.position.set(position[0], position[1], position[2]);
    this.actor.root.position.copy(this.actor.position);
    this.actor.facing = headingRad;
    this.actor.heading = headingRad;
    this.actor.root.quaternion.setFromAxisAngle(_vA.set(0, 1, 0), headingRad);
  }

  /** Steps Stride's real locomotion/blending solver for one frame. */
  public step(dt: number, input: StrideActorInput): void {
    if (this.disposed) return;
    if (this.runBlend) {
      this.runBlend.update(input);
    }
    const safeDt = clamp(dt, 0, 0.08);
    if (safeDt > 0) {
      this.actor.step(safeDt, input);
    }
  }

  /** Attempts to execute a native Stride action plan (vault, climb, stepUp, stepDown, drop, etc.). */
  public perform(planOrRequest: StrideActionPlan | { kind: string; [key: string]: unknown }): boolean {
    if (this.disposed) return false;
    return this.actor.perform(planOrRequest);
  }

  /** Returns the current live-interpolated Stride style snapshot. */
  public getLiveStyle(): StrideStyle {
    return { ...this.actor.style };
  }

  /** Returns the target (post-fade) Stride style snapshot. */
  public getTargetStyle(): StrideStyle {
    return { ...this.actor.targetStyle };
  }

  /** Computes the live scale factor derived from Stride's height (cm) setting (145–207, neutral 175). */
  public getNormalizedHeightScale(): number {
    const h = this.actor.style?.height ?? 175;
    return clamp(h / 175, 0.82, 1.18);
  }

  /**
   * Exports current style + handling in `Stride-settings.json` format via Stride's `writeStyle()`.
   */
  public exportSettingsJson(extra?: Record<string, unknown>): string {
    return writeStyle(this.actor.targetStyle, {
      handling: this.actor.handling,
      ...(extra ?? {}),
    });
  }

  /**
   * Imports a `Stride-settings.json` payload via Stride's `readStyle()` and smoothly blends to it.
   */
  public importSettingsJson(jsonText: string, blendSeconds = 0.35): {
    ok: boolean;
    style?: StrideStyle;
    error?: string;
  } {
    try {
      const parsedObj = JSON.parse(jsonText) as Record<string, unknown>;
      const patch = readStyle(jsonText);
      const next = this.fadeTo(patch, blendSeconds);
      if (typeof parsedObj.handling === 'number' && Number.isFinite(parsedObj.handling)) {
        this.setHandling(parsedObj.handling);
      }
      return { ok: true, style: next };
    } catch (err) {
      return {
        ok: false,
        error: err instanceof Error ? err.message : 'Invalid Stride settings JSON',
      };
    }
  }

  /**
   * Captures rest-pose bone alignment pairs for non-destructive pose transfer onto an existing
   * app rig without cloning/replacing meshes or disturbing facial/jaw/lip-sync morph targets.
   */
  public bindRetargetTarget(target: StrideRetargetBoneTarget): number {
    this.retargetPairs = [];
    this.actor.root.updateMatrixWorld(true);
    const seenRoles = new Set<RigBoneRole>();

    for (const [strideName, role] of STRIDE_TO_RIG_ROLE) {
      if (seenRoles.has(role)) continue;
      const strideRest = this.actor.restPose?.[strideName];
      const targetBone = target.getRoleBoneNode(role);
      if (!strideRest || !targetBone) continue;

      seenRoles.add(role);
      targetBone.updateMatrixWorld(true);
      const targetRestWorldQuat = targetBone.getWorldQuaternion(new THREE.Quaternion());
      const strideRestWorldQuat = strideRest.rotation.clone();
      // offset = inverse(strideRestWorld) * targetRestWorld
      const frameOffsetQuat = strideRestWorldQuat.clone().invert().multiply(targetRestWorldQuat);

      this.retargetPairs.push({
        role,
        strideName,
        targetBone,
        targetRestWorldQuat,
        strideRestWorldQuat,
        frameOffsetQuat,
      });
    }
    this.retargetSourceBound = this.retargetPairs.length > 0;
    return this.retargetPairs.length;
  }

  /**
   * Non-destructively blends Stride's calibrated skeleton world rotations onto bound rig bones.
   * Facial/jaw/eye/hand-finger bones are intentionally excluded so lip-sync & hand rigs stay intact.
   */
  public applyRetargetBlend(weight = 1.0, mask?: ReadonlySet<RigBoneRole>): void {
    if (!this.retargetSourceBound || weight <= 1e-4) return;
    const w = clamp(weight, 0, 1);
    this.actor.root.updateMatrixWorld(true);

    for (const pair of this.retargetPairs) {
      if (mask && !mask.has(pair.role)) continue;
      const strideBone = this.actor.byName[pair.strideName];
      if (!strideBone) continue;

      strideBone.getWorldQuaternion(_qA);
      // Desired target world quaternion: strideWorld * frameOffset
      _qA.multiply(pair.frameOffsetQuat);

      const parent = pair.targetBone.parent;
      if (parent) {
        parent.updateMatrixWorld(true);
        parent.getWorldQuaternion(_qParentInv).invert();
        _qB.copy(_qParentInv).multiply(_qA);
      } else {
        _qB.copy(_qA);
      }

      if (w >= 0.999) {
        pair.targetBone.quaternion.copy(_qB);
      } else {
        pair.targetBone.quaternion.slerp(_qB, w);
      }
    }
  }

  /** Returns live normalized speed, cadence drive, and crouch factor from Stride's core actor. */
  public getMetrics(): {
    speed: number;
    armDrive: number;
    crouch: number;
    scale: number;
    clipKey: string;
    clipKind: string;
    actionActive: boolean;
    actionKind: string | null;
    handling: number;
  } {
    return {
      speed: this.actor.speed,
      armDrive: this.actor.armDrive,
      crouch: this.actor.crouch,
      scale: this.actor.scale,
      clipKey: this.actor.clip?.key ?? 'Idle',
      clipKind: this.actor.clip?.kind ?? 'Idle',
      actionActive: Boolean(this.actor.action),
      actionKind: this.actor.action?.kind ?? null,
      handling: this.actor.handling,
    };
  }

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.retargetPairs = [];
    this.retargetSourceBound = false;
    this.runBlend?.reset();
    this.rig.remove(this.actor);
  }
}
