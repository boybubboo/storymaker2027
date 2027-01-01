/**
 * Input bindings, camera-relative/actor-facing steering vector conversion,
 * input buffering (~120–150 ms), and coyote-time helper for the upgraded motion director.
 *
 * Integrates Stride's MIT `createGamepadInput` / `stickMotion` while preserving
 * Arrow keys (with WASD mirror) and Spacebar-only play.
 */
import { createGamepadInput, stickMotion } from '../vendor/stride/core.js';

export type SteeringMode = 'actorFacing' | 'cameraRelative';

export interface MotionKeyBindings {
  forward: string[];
  backward: string[];
  left: string[];
  right: string[];
  primaryAction: string[]; // Spacebar
  secondaryRun: string[]; // Optional pace modifier (Shift)
  secondaryCrouch: string[]; // Optional stance/crawl toggle (C / Control)
  backLock: string[]; // Optional face-locked reverse/strafe (B)
  secondaryAction: string[]; // Held-object secondary action (Alt)
}

export const DEFAULT_MOTION_KEY_BINDINGS: MotionKeyBindings = {
  forward: ['ArrowUp', 'KeyW'],
  backward: ['ArrowDown', 'KeyS'],
  left: ['ArrowLeft', 'KeyA'],
  right: ['ArrowRight', 'KeyD'],
  primaryAction: ['Space'],
  secondaryRun: ['ShiftLeft', 'ShiftRight'],
  secondaryCrouch: ['KeyC', 'ControlLeft', 'ControlRight'],
  backLock: ['KeyB'],
  secondaryAction: ['AltLeft', 'AltRight'],
};

export interface ControlsTimingConfig {
  /** Input buffer window for primary Spacebar / action presses in seconds (default 0.135s). */
  inputBufferSec: number;
  /** Coyote time after stepping off a ledge during which jump commits still succeed (default 0.115s). */
  coyoteTimeSec: number;
}

export const DEFAULT_CONTROLS_TIMING: ControlsTimingConfig = {
  inputBufferSec: 0.135,
  coyoteTimeSec: 0.115,
};

export interface RawMotionInputState {
  forward: boolean;
  backward: boolean;
  left: boolean;
  right: boolean;
  run: boolean;
  crouchHeld: boolean;
  crawlToggled: boolean;
  backLock: boolean;
  primaryHeld: boolean;
  /** Camera forward XZ unit vector (used when steeringMode === 'cameraRelative'). */
  cameraForwardXZ: [number, number];
  /** Optional cursor normalized screen coords (-1..1) for live gaze tracking. */
  cursorNx?: number;
  cursorNy?: number;
}

export interface SampledMotionControls {
  /** Raw directional axes: forward (-1..1), strafe/turn (-1..1). */
  moveForward: number;
  moveRight: number;
  /** Magnitude of directional demand (0..1). */
  magnitude: number;
  hasDirection: boolean;
  /** Normalized world-space wish direction in XZ (computed according to steeringMode). */
  worldWishXZ: [number, number];
  steeringMode: SteeringMode;
  runHeld: boolean;
  /** Combined crawl/crouch demand (secondary toggle OR held crouch OR gamepad B). */
  crouchRequested: boolean;
  backLock: boolean;
  primaryHeld: boolean;
  /** True while a buffered primary action (Spacebar / A button) is active and unconsumed. */
  primaryBuffered: boolean;
  /** Seconds remaining in primary action buffer. */
  primaryBufferRemainingSec: number;
  /** True if the actor is grounded OR within coyote time after leaving ground. */
  canCoyoteJump: boolean;
  /** Seconds remaining in coyote-time window. */
  coyoteRemainingSec: number;
  /** Source of the active directional input. */
  source: 'keyboard' | 'gamepad' | 'virtual' | 'none';
}

export function createDefaultRawMotionInput(): RawMotionInputState {
  return {
    forward: false,
    backward: false,
    left: false,
    right: false,
    run: false,
    crouchHeld: false,
    crawlToggled: false,
    backLock: false,
    primaryHeld: false,
    cameraForwardXZ: [0, -1],
  };
}

/**
 * Computes a world-space XZ wish vector from directional keys/stick.
 * Defaults to `actorFacing` (ArrowLeft/Right turn relative to actor heading)
 * and supports `cameraRelative` (Arrow keys steer relative to active camera view).
 */
export function computeWorldWishXZ(params: {
  moveForward: number;
  moveRight: number;
  steeringMode: SteeringMode;
  actorYawRad: number;
  cameraForwardXZ: [number, number];
}): [number, number] {
  const { moveForward, moveRight, steeringMode, actorYawRad, cameraForwardXZ } = params;
  if (Math.abs(moveForward) < 1e-4 && Math.abs(moveRight) < 1e-4) {
    return [0, 0];
  }

  if (steeringMode === 'cameraRelative') {
    const camLen = Math.hypot(cameraForwardXZ[0], cameraForwardXZ[1]);
    const cfx = camLen > 1e-4 ? cameraForwardXZ[0] / camLen : 0;
    const cfz = camLen > 1e-4 ? cameraForwardXZ[1] / camLen : -1;
    // Right vector in Three.js Y-up: cross(camFwd, up) = (-cfz, cfx)
    const crx = -cfz;
    const crz = cfx;
    const wx = cfx * moveForward + crx * moveRight;
    const wz = cfz * moveForward + crz * moveRight;
    const wl = Math.hypot(wx, wz);
    return wl > 1e-4 ? [wx / wl, wz / wl] : [0, 0];
  }

  // actorFacing: forward projects along actor heading; left/right are steering yaw inputs
  const fx = Math.sin(actorYawRad);
  const fz = Math.cos(actorYawRad);
  if (Math.abs(moveForward) > 1e-4) {
    const sign = moveForward >= 0 ? 1 : -1;
    return [fx * sign, fz * sign];
  }
  return [0, 0];
}

export class ControlsBinding {
  public bindings: MotionKeyBindings;
  public timing: ControlsTimingConfig;
  public steeringMode: SteeringMode;
  public readonly raw: RawMotionInputState = createDefaultRawMotionInput();

  private readonly gamepad = createGamepadInput();
  private primaryBufferSec = 0;
  private secondaryBufferSec = 0;
  private coyoteSec = 0;
  private wasGrounded = true;
  private virtualMoveX = 0;
  private virtualMoveY = 0;
  private virtualRun = false;

  constructor(options?: {
    steeringMode?: SteeringMode;
    bindings?: Partial<MotionKeyBindings>;
    timing?: Partial<ControlsTimingConfig>;
  }) {
    this.steeringMode = options?.steeringMode ?? 'actorFacing';
    this.bindings = {
      ...DEFAULT_MOTION_KEY_BINDINGS,
      ...(options?.bindings ?? {}),
    };
    this.timing = {
      inputBufferSec: Math.max(
        0.05,
        Math.min(0.3, options?.timing?.inputBufferSec ?? DEFAULT_CONTROLS_TIMING.inputBufferSec)
      ),
      coyoteTimeSec: Math.max(
        0.02,
        Math.min(0.3, options?.timing?.coyoteTimeSec ?? DEFAULT_CONTROLS_TIMING.coyoteTimeSec)
      ),
    };
  }

  public setSteeringMode(mode: SteeringMode): void {
    this.steeringMode = mode;
  }

  public setBindings(patch: Partial<MotionKeyBindings>): void {
    this.bindings = { ...this.bindings, ...patch };
  }

  public setCameraForwardXZ(x: number, z: number): void {
    this.raw.cameraForwardXZ[0] = x;
    this.raw.cameraForwardXZ[1] = z;
  }

  public setVirtualStick(right: number, forward: number, run = false): void {
    const sampled = stickMotion(right, forward, this.virtualRun);
    this.virtualMoveX = sampled.right;
    this.virtualMoveY = sampled.forward;
    this.virtualRun = run || sampled.run;
  }

  public triggerPrimaryAction(): void {
    this.primaryBufferSec = this.timing.inputBufferSec;
  }

  public consumePrimaryBuffer(): boolean {
    if (this.primaryBufferSec > 0) {
      this.primaryBufferSec = 0;
      return true;
    }
    return false;
  }

  public toggleCrawl(): boolean {
    this.raw.crawlToggled = !this.raw.crawlToggled;
    return this.raw.crawlToggled;
  }

  public setCrawlToggled(active: boolean): void {
    this.raw.crawlToggled = active;
  }

  public consumeSecondaryCrouchPress(): boolean {
    if (this.secondaryBufferSec > 0) {
      this.secondaryBufferSec = 0;
      return true;
    }
    return false;
  }

  public handleKeyDown(ev: KeyboardEvent): { consumed: boolean; action?: string } {
    const code = ev.code;
    const key = ev.key;
    const matches = (list: string[]) => list.includes(code) || list.includes(key);

    if (matches(this.bindings.forward)) {
      this.raw.forward = true;
      return { consumed: true, action: 'forward' };
    }
    if (matches(this.bindings.backward)) {
      this.raw.backward = true;
      return { consumed: true, action: 'backward' };
    }
    if (matches(this.bindings.left)) {
      this.raw.left = true;
      return { consumed: true, action: 'left' };
    }
    if (matches(this.bindings.right)) {
      this.raw.right = true;
      return { consumed: true, action: 'right' };
    }
    if (matches(this.bindings.secondaryRun)) {
      this.raw.run = true;
      return { consumed: true, action: 'run' };
    }
    if (matches(this.bindings.backLock)) {
      this.raw.backLock = true;
      return { consumed: true, action: 'backLock' };
    }
    if (matches(this.bindings.secondaryCrouch)) {
      this.raw.crouchHeld = true;
      if (!ev.repeat) {
        this.raw.crawlToggled = !this.raw.crawlToggled;
        this.secondaryBufferSec = this.timing.inputBufferSec;
      }
      return { consumed: true, action: 'crouchToggle' };
    }
    if (matches(this.bindings.primaryAction)) {
      this.raw.primaryHeld = true;
      if (!ev.repeat) {
        this.primaryBufferSec = this.timing.inputBufferSec;
      }
      return { consumed: true, action: 'primary' };
    }
    return { consumed: false };
  }

  public handleKeyUp(ev: KeyboardEvent): boolean {
    const code = ev.code;
    const key = ev.key;
    const matches = (list: string[]) => list.includes(code) || list.includes(key);

    if (matches(this.bindings.forward)) {
      this.raw.forward = false;
      return true;
    }
    if (matches(this.bindings.backward)) {
      this.raw.backward = false;
      return true;
    }
    if (matches(this.bindings.left)) {
      this.raw.left = false;
      return true;
    }
    if (matches(this.bindings.right)) {
      this.raw.right = false;
      return true;
    }
    if (matches(this.bindings.secondaryRun)) {
      this.raw.run = false;
      return true;
    }
    if (matches(this.bindings.backLock)) {
      this.raw.backLock = false;
      return true;
    }
    if (matches(this.bindings.secondaryCrouch)) {
      this.raw.crouchHeld = false;
      return true;
    }
    if (matches(this.bindings.primaryAction)) {
      this.raw.primaryHeld = false;
      return true;
    }
    return false;
  }

  public reset(): void {
    this.raw.forward = false;
    this.raw.backward = false;
    this.raw.left = false;
    this.raw.right = false;
    this.raw.run = false;
    this.raw.crouchHeld = false;
    this.raw.backLock = false;
    this.raw.primaryHeld = false;
    this.virtualMoveX = 0;
    this.virtualMoveY = 0;
    this.virtualRun = false;
    this.primaryBufferSec = 0;
    this.secondaryBufferSec = 0;
    this.coyoteSec = 0;
    this.wasGrounded = true;
    this.gamepad.reset();
  }

  /**
   * Advances input buffer & coyote timers and returns the unified control snapshot.
   */
  public step(dt: number, actorYawRad: number, isGrounded: boolean): SampledMotionControls {
    const safeDt = Math.max(0, Math.min(0.1, dt));
    if (this.primaryBufferSec > 0) {
      this.primaryBufferSec = Math.max(0, this.primaryBufferSec - safeDt);
    }
    if (this.secondaryBufferSec > 0) {
      this.secondaryBufferSec = Math.max(0, this.secondaryBufferSec - safeDt);
    }

    if (isGrounded) {
      this.coyoteSec = this.timing.coyoteTimeSec;
    } else if (this.wasGrounded) {
      this.coyoteSec = this.timing.coyoteTimeSec;
    } else if (this.coyoteSec > 0) {
      this.coyoteSec = Math.max(0, this.coyoteSec - safeDt);
    }
    this.wasGrounded = isGrounded;

    const kbFwd = (this.raw.forward ? 1 : 0) - (this.raw.backward ? 1 : 0);
    const kbRight = (this.raw.right ? 1 : 0) - (this.raw.left ? 1 : 0);

    let moveForward = kbFwd;
    let moveRight = kbRight;
    let runHeld = this.raw.run;
    let crouchRequested = this.raw.crawlToggled;
    let primaryHeld = this.raw.primaryHeld;
    let source: SampledMotionControls['source'] =
      kbFwd !== 0 || kbRight !== 0 ? 'keyboard' : 'none';

    // Virtual touch/UI stick fallback
    if (source === 'none' && (Math.abs(this.virtualMoveX) > 0.05 || Math.abs(this.virtualMoveY) > 0.05)) {
      moveForward = this.virtualMoveY;
      moveRight = this.virtualMoveX;
      runHeld = runHeld || this.virtualRun;
      source = 'virtual';
    }

    // Standard Gamepad via Stride's real MIT createGamepadInput
    const pad = this.gamepad.read();
    if (pad) {
      if (pad.jump) this.primaryBufferSec = this.timing.inputBufferSec;
      if (pad.traverse) primaryHeld = true;
      if (pad.crouch) crouchRequested = true;
      if (source === 'none' && (Math.abs(pad.forward) > 0.05 || Math.abs(pad.right) > 0.05)) {
        moveForward = pad.forward;
        moveRight = pad.right;
        runHeld = runHeld || pad.run || pad.sprint;
        source = 'gamepad';
      }
    }

    const magnitude = Math.min(1, Math.hypot(moveForward, moveRight));
    const worldWishXZ = computeWorldWishXZ({
      moveForward,
      moveRight,
      steeringMode: this.steeringMode,
      actorYawRad,
      cameraForwardXZ: this.raw.cameraForwardXZ,
    });

    return {
      moveForward,
      moveRight,
      magnitude,
      hasDirection: magnitude > 0.05,
      worldWishXZ,
      steeringMode: this.steeringMode,
      runHeld,
      crouchRequested,
      backLock: this.raw.backLock,
      primaryHeld,
      primaryBuffered: this.primaryBufferSec > 0,
      primaryBufferRemainingSec: this.primaryBufferSec,
      canCoyoteJump: isGrounded || this.coyoteSec > 0,
      coyoteRemainingSec: this.coyoteSec,
      source,
    };
  }
}
