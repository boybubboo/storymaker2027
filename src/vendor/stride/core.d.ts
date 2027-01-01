// TypeScript declarations for unmodified MIT-licensed Stride v0.2.2
// Copyright (c) 2026 jakey — https://git.patch.gg/jakey/stride (MIT License)
// See ./LICENSE and ./licenses/ for full attribution and third-party notices.

import type * as THREE from 'three';

export type StrideStyleKey =
  | 'presentation'
  | 'footwork'
  | 'confidence'
  | 'energy'
  | 'fluidity'
  | 'swagger'
  | 'walkRoll'
  | 'carrySide'
  | 'walkDrive'
  | 'restWeight'
  | 'height'
  | 'build'
  | 'proportions'
  | 'shoulders'
  | 'torso'
  | 'waist'
  | 'hips'
  | 'weight'
  | 'footfall'
  | 'cadence'
  | 'stride'
  | 'pace'
  | 'stance'
  | 'bounce'
  | 'posture'
  | 'swing'
  | 'elbow'
  | 'carriage'
  | 'bank'
  | 'relax'
  | 'lean';

export type StrideStyle = Record<StrideStyleKey, number>;
export type StrideStylePatch = Partial<StrideStyle>;

export interface StrideControlSpec {
  key: StrideStyleKey;
  label: string;
  low: string;
  high: string;
  min: number;
  max: number;
  step: number;
  default: number;
  unit?: string;
}

export interface StrideSolidBounds {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  top: number;
  base?: number;
  climbable?: boolean;
}

export interface StrideSolidWorld {
  heightAt(x: number, z: number, supportY?: number): number;
  clear(plan: StrideActionPlan): boolean;
  canClimb?(plan: StrideActionPlan): boolean;
  refresh(): void;
  dispose?(): void;
}

export interface StrideActionPlan {
  ok: boolean;
  reason?: string;
  kind?: string;
  key?: string;
  origin?: THREE.Vector3;
  landing?: THREE.Vector3;
  yaw?: number;
  angle?: number;
  height?: number;
  distance?: number;
  depth?: number;
  duration?: number;
  scale?: number;
  take?: unknown;
}

export interface StrideActorInput {
  x?: number;
  z?: number;
  run?: boolean;
  sprint?: boolean;
  jump?: boolean;
  traverse?: boolean;
  crouch?: boolean;
  effort?: number;
  aim?: number;
  back?: boolean;
}

export interface StrideActor {
  root: THREE.Group;
  position: THREE.Vector3;
  facing: number;
  heading: number;
  speed: number;
  scale: number;
  crouch: number;
  armDrive: number;
  handling: number;
  style: StrideStyle;
  targetStyle: StrideStyle;
  resolvedStyle: StrideStyle;
  byName: Record<string, THREE.Bone>;
  restPose: Record<string, { position: THREE.Vector3; rotation: THREE.Quaternion }>;
  clip: { kind: string; key: string; duration?: number };
  action: {
    kind: string;
    plan: StrideActionPlan;
    progress: number;
    elapsed: number;
    duration: number;
    exit: string;
    phase: string;
    heading: number;
    speed: number;
    holds: Array<{ side: 'left' | 'right'; position: THREE.Vector3; weight: number }>;
  } | null;
  traversal: StrideActionPlan | null;
  groundAt?: (x: number, z: number, supportY?: number) => number;
  world?: StrideSolidWorld;
  step(dt: number, input?: StrideActorInput): void;
  reset(yaw?: number): void;
  setGround(fn: (x: number, z: number, supportY?: number) => number): void;
  fadeTo(values: StrideStylePatch, seconds?: number): StrideStyle;
  tune(values: StrideStylePatch): StrideStyle;
  perform(request: StrideActionPlan | { kind: string; [key: string]: unknown }): boolean;
  dispose?(): void;
}

export interface StrideMotionRig {
  motionOnly?: boolean;
  actor(options?: {
    style?: StrideStylePatch;
    size?: { height?: number; legLength?: number } | null;
    responsive?: boolean;
    handling?: number;
    minStride?: number;
    solids?: THREE.Object3D | THREE.Box3 | StrideSolidBounds | Array<THREE.Object3D | THREE.Box3 | StrideSolidBounds>;
    autoTraverse?: boolean | {
      solids?: unknown;
      heightAt?: (x: number, z: number, supportY?: number) => number;
      clear?: (plan: StrideActionPlan) => boolean;
      canClimb?: (plan: StrideActionPlan) => boolean;
      collide?: (actor: StrideActor, previousSupport: THREE.Vector3) => void;
      maxDrop?: number;
    };
    articulation?: boolean;
  }): StrideActor;
  remove(actorOrPlayer: unknown): void;
  dispose?(): void;
}

export interface StrideRunBlend {
  update(input?: StrideActorInput): void;
  reset(): void;
}

export interface StrideGamepadInput {
  read(): {
    right: number;
    forward: number;
    run: boolean;
    effort: number;
    lookX: number;
    lookY: number;
    center: boolean;
    jump: boolean;
    traverse: boolean;
    crouch: boolean;
    sprint: boolean;
    active: boolean;
  } | null;
  sample(pad: Gamepad | null): ReturnType<StrideGamepadInput['read']>;
  reset(): void;
}

export declare const controls: StrideControlSpec[];
export declare const groups: Array<[string, Array<[StrideStyleKey, string, string, string]>]>;
export declare const variations: Array<[StrideStyleKey, string, string, string]>;
export declare const defaultStyle: StrideStyle;
export declare const startingStyle: StrideStyle;
export declare const actionNames: readonly string[];

export declare function createMotionRig(): StrideMotionRig;
export declare function attachStride(options?: Record<string, unknown>): Promise<unknown>;
export declare function normalizeStyle(raw?: StrideStylePatch | null, base?: StrideStylePatch): StrideStyle;
export declare function readStyle(text: string): StrideStylePatch;
export declare function writeStyle(style: StrideStylePatch, extra?: Record<string, unknown>): string;
export declare function resolveStyle(style: StrideStylePatch): StrideStyle;
export declare function createRunBlend(
  actor: StrideActor,
  run: StrideStylePatch,
  options?: { walk?: StrideStylePatch; enter?: number; exit?: number }
): StrideRunBlend;
export declare function createSolidWorld(
  solids:
    | THREE.Object3D
    | THREE.Box3
    | StrideSolidBounds
    | Array<THREE.Object3D | THREE.Box3 | StrideSolidBounds>,
  options?: { heightAt?: (x: number, z: number, supportY?: number) => number }
): StrideSolidWorld;
export declare function groundFromMesh(
  mesh: THREE.Object3D,
  options?: Record<string, unknown>
): (x: number, z: number, supportY?: number) => number;
export declare function stairGround(options: {
  origin: [number, number, number];
  yaw: number;
  count: number;
  rise: number;
  tread: number;
  width: number;
  landing?: number;
  groundAt?: (x: number, z: number, supportY?: number) => number;
}): ((x: number, z: number, supportY?: number) => number) & {
  surface(x: number, z: number, supportY?: number): number;
};
export declare function planAction(
  actor: StrideActor,
  request: { kind: string; [key: string]: unknown }
): StrideActionPlan;
export declare function probeTraversal(
  actor: StrideActor,
  heightAt?: (x: number, z: number, supportY?: number) => number,
  options?: {
    game?: boolean;
    clear?: (plan: StrideActionPlan) => boolean;
    canClimb?: (plan: StrideActionPlan) => boolean;
    jump?: boolean;
    maxDrop?: number;
    seekClimb?: boolean;
    walk?: boolean;
    direction?: number;
  }
): StrideActionPlan | null;
export declare function createGamepadInput(options?: { index?: number }): StrideGamepadInput;
export declare function stickMotion(
  right: number,
  forward: number,
  wasRunning?: boolean
): { right: number; forward: number; run: boolean; effort: number };
export declare function inspectHumanoid(model: THREE.Object3D): Record<string, unknown>;
export declare function bindHumanoid(
  actor: StrideActor,
  model: THREE.Object3D,
  options?: Record<string, unknown>
): Record<string, unknown>;
