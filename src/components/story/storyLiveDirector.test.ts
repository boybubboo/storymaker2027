import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  compileLiveDirectorTake,
  createDefaultLiveDirectorConfig,
  createLiveDirectorRuntime,
  extractCharacterEndStateForNextScene,
  findBestProximityTrigger,
  simplifyRecordedTransformSamples,
  stepLiveDirectorFrame,
  triggerLiveDirectorAction,
  type LiveDirectorInputState,
  type LiveDirectorRecordedSample,
} from './storyLiveDirector';
import type { StageSenseScannedTarget } from './storyStageSense';
import type { StorySceneItem } from '../../types/maker';

function makeEmptyInput(
  overrides: Partial<LiveDirectorInputState> = {}
): LiveDirectorInputState {
  return {
    forward: false,
    backward: false,
    left: false,
    right: false,
    run: false,
    backLock: false,
    cameraForwardXZ: [0, 1],
    cursorNx: 0,
    cursorNy: 0,
    ...overrides,
  };
}

function makeRockTarget(x: number, z: number, height = 0.55): StageSenseScannedTarget {
  return {
    id: 'world_rock_1',
    sourceKind: 'sceneItem',
    sourceId: 'world_rock_1',
    name: 'Forest Boulder',
    tags: ['stepOver'],
    autoTags: ['stepOver'],
    center: [x, height * 0.5, z],
    size: [0.9, height, 0.8],
    minY: 0,
    maxY: height,
    contactPin: [x, height, z],
    baseContactPin: [x, height, z],
    distanceToCamera: 6,
    hasOverride: false,
    physicsReady: true,
  };
}

function makeLogTarget(x: number, z: number, height = 0.45): StageSenseScannedTarget {
  return {
    id: 'world_log_1',
    sourceKind: 'sceneItem',
    sourceId: 'world_log_1',
    name: 'Fallen Log',
    tags: ['sit', 'stepOver'],
    autoTags: ['sit', 'stepOver'],
    center: [x, height * 0.5, z],
    size: [2.2, height, 0.55],
    minY: 0,
    maxY: height,
    contactPin: [x, height, z],
    baseContactPin: [x, height, z],
    distanceToCamera: 6,
    hasOverride: false,
    physicsReady: true,
  };
}

describe('Live Motion Director engine', () => {
  it('accelerates smoothly forward with stride-locked walk phase and reverses cleanly with over-shoulder glance', () => {
    const cfg = createDefaultLiveDirectorConfig();
    cfg.mode = 'rehearse';
    cfg.steeringMode = 'actorFacing';

    const rt = createLiveDirectorRuntime('char_1', [0, 0, 0], 0);

    // Walk forward for 1.0s
    let lastOut = null;
    for (let i = 0; i < 60; i++) {
      lastOut = stepLiveDirectorFrame({
        runtime: rt,
        config: cfg,
        input: makeEmptyInput({ forward: true }),
        dt: 1 / 60,
        playheadNorm: i / 300,
        sceneDurationSec: 10,
        isRecordingNow: false,
        stageSenseTargets: [],
        sampleGroundY: () => 0,
        legLengthMeters: 0.86,
      });
    }
    assert.ok(lastOut !== null);
    assert.ok(rt.pos[2] > 0.8, `Expected forward travel in +Z, got ${rt.pos[2]}`);
    assert.equal(rt.phase, 'walk');
    assert.ok(rt.stridePhaseSec > 0.5, 'Stride phase should advance while walking');

    const zAfterForward = rt.pos[2];
    const phaseBeforeReverse = rt.stridePhaseSec;

    // Now back up automatically with backward key in actorFacing mode
    let reverseOut = null;
    for (let i = 0; i < 45; i++) {
      reverseOut = stepLiveDirectorFrame({
        runtime: rt,
        config: cfg,
        input: makeEmptyInput({ backward: true }),
        dt: 1 / 60,
        playheadNorm: (60 + i) / 300,
        sceneDurationSec: 10,
        isRecordingNow: false,
        stageSenseTargets: [],
        sampleGroundY: () => 0,
        legLengthMeters: 0.86,
      });
    }
    assert.ok(reverseOut !== null);
    assert.ok(rt.pos[2] < zAfterForward - 0.3, 'Expected backward movement in -Z');
    assert.equal(rt.phase, 'reverse');
    assert.ok(
      rt.stridePhaseSec !== phaseBeforeReverse,
      'Reverse walk should drive stride phase backward to prevent foot sliding'
    );
    assert.ok(
      Math.abs(reverseOut.faceHeadPose.turnLRDeg ?? 0) > 10,
      'Backing up should trigger natural over-the-shoulder glance'
    );
  });

  it('selects stepOver for a rock ahead and sit for a log behind when facing away', () => {
    const rock = makeRockTarget(0, 1.0, 0.5);
    const log = makeLogTarget(0, -0.7, 0.45);

    // Facing +Z toward the rock: should arm stepOver on the rock
    const frontCandidate = findBestProximityTrigger({
      actorPos: [0, 0, 0],
      actorYawRad: 0,
      moveDirXZ: [0, 1],
      isReversing: false,
      isSeated: false,
      proximityRadius: 2.0,
      stageSenseTargets: [rock],
    });
    assert.ok(frontCandidate);
    assert.equal(frontCandidate.actionKind, 'stepOver');
    assert.equal(frontCandidate.target.id, 'world_rock_1');

    // Facing +Z with the log directly behind (-Z): should arm sit on the log!
    const sitCandidate = findBestProximityTrigger({
      actorPos: [0, 0, 0],
      actorYawRad: 0,
      moveDirXZ: [0, -1],
      isReversing: true,
      isSeated: false,
      proximityRadius: 2.0,
      stageSenseTargets: [log],
    });
    assert.ok(sitCandidate);
    assert.equal(sitCandidate.actionKind, 'sit');
    assert.equal(sitCandidate.target.id, 'world_log_1');
  });

  it('executes stepOver with obstacle-height pose frames and sit -> standUp transitions', () => {
    const cfg = createDefaultLiveDirectorConfig();
    cfg.mode = 'rehearse';
    const rock = makeRockTarget(0, 0.9, 0.55);
    const log = makeLogTarget(0, -0.65, 0.45);

    // 1) Step over rock
    const rtStep = createLiveDirectorRuntime('char_1', [0, 0, 0], 0);
    stepLiveDirectorFrame({
      runtime: rtStep,
      config: cfg,
      input: makeEmptyInput({ forward: true }),
      dt: 1 / 60,
      playheadNorm: 0.1,
      sceneDurationSec: 10,
      isRecordingNow: false,
      stageSenseTargets: [rock],
      sampleGroundY: () => 0,
      legLengthMeters: 0.86,
    });
    assert.equal(rtStep.nearestCandidate?.actionKind, 'stepOver');

    const didStep = triggerLiveDirectorAction({
      runtime: rtStep,
      config: cfg,
      sampleGroundY: () => 0,
      legLengthMeters: 0.86,
    });
    assert.equal(didStep, true);
    assert.equal(rtStep.activeAction?.kind, 'stepOver');
    assert.ok((rtStep.activeAction?.poseFrames?.length ?? 0) >= 4);

    // Run through the step-over crossing
    for (let i = 0; i < 85; i++) {
      stepLiveDirectorFrame({
        runtime: rtStep,
        config: cfg,
        input: makeEmptyInput({ forward: true }),
        dt: 1 / 60,
        playheadNorm: 0.1 + i / 300,
        sceneDurationSec: 10,
        isRecordingNow: false,
        stageSenseTargets: [rock],
        sampleGroundY: () => 0,
        legLengthMeters: 0.86,
      });
    }
    assert.ok(rtStep.pos[2] > rock.center[2] + 0.2, 'Actor should clear past the rock');
    assert.equal(rtStep.activeAction, null, 'Step-over should complete cleanly back into walk');

    // 2) Sit down on log behind actor, then press Space again to stand up
    const rtSit = createLiveDirectorRuntime('char_1', [0, 0, 0], 0);
    stepLiveDirectorFrame({
      runtime: rtSit,
      config: cfg,
      input: makeEmptyInput({ backward: true, backLock: true }),
      dt: 1 / 60,
      playheadNorm: 0.2,
      sceneDurationSec: 10,
      isRecordingNow: false,
      stageSenseTargets: [log],
      sampleGroundY: () => 0,
      legLengthMeters: 0.86,
    });
    assert.equal(rtSit.nearestCandidate?.actionKind, 'sit');
    const didSit = triggerLiveDirectorAction({
      runtime: rtSit,
      config: cfg,
      sampleGroundY: () => 0,
      legLengthMeters: 0.86,
    });
    assert.equal(didSit, true);
    assert.equal(rtSit.activeAction?.kind, 'sit');

    for (let i = 0; i < 75; i++) {
      stepLiveDirectorFrame({
        runtime: rtSit,
        config: cfg,
        input: makeEmptyInput(),
        dt: 1 / 60,
        playheadNorm: 0.2 + i / 300,
        sceneDurationSec: 10,
        isRecordingNow: false,
        stageSenseTargets: [log],
        sampleGroundY: () => 0,
        legLengthMeters: 0.86,
      });
    }
    assert.equal(rtSit.isSeated, true, 'Actor should enter seated state on log');

    const didStand = triggerLiveDirectorAction({
      runtime: rtSit,
      config: cfg,
      sampleGroundY: () => 0,
      legLengthMeters: 0.86,
    });
    assert.equal(didStand, true);
    assert.equal(rtSit.activeAction?.kind, 'standUp');
  });

  it('compiles Full Body, Arms Only, and Head & Gaze takes cleanly and carries end pose to next scene', () => {
    const cfg = createDefaultLiveDirectorConfig();
    cfg.mode = 'record';
    cfg.passMask = 'fullBody';

    const rt = createLiveDirectorRuntime('char_1', [0, 0, 0], 0);
    // Record 90 frames of walking + 1 wave gesture
    for (let i = 0; i < 90; i++) {
      if (i === 40) {
        triggerLiveDirectorAction({
          runtime: rt,
          config: cfg,
          forcedAction: 'wave',
          upperBodyOnly: true,
          sampleGroundY: () => 0,
          legLengthMeters: 0.86,
        });
      }
      stepLiveDirectorFrame({
        runtime: rt,
        config: cfg,
        input: makeEmptyInput({ forward: true }),
        dt: 1 / 60,
        playheadNorm: i / 200,
        sceneDurationSec: 10,
        isRecordingNow: true,
        stageSenseTargets: [],
        sampleGroundY: () => 0,
        legLengthMeters: 0.86,
      });
    }

    const fullResult = compileLiveDirectorTake({
      samples: rt.recordedSamples,
      passMask: 'fullBody',
      config: cfg,
      existingScale: [1, 1, 1],
    });
    assert.equal(fullResult.passMask, 'fullBody');
    assert.ok(
      (fullResult.baseKeyframes?.length ?? 0) >= 2 &&
        (fullResult.baseKeyframes?.length ?? 0) < 40,
      'RDP should simplify keyframes'
    );
    assert.ok(
      (fullResult.motionChainSteps?.length ?? 0) >= 1,
      'Should emit locomotion/action motion clips'
    );

    // Verify RDP simplification directly keeps corners while dropping redundant collinear samples
    const makeSample = (t: number, x: number, z: number, yaw: number): LiveDirectorRecordedSample => ({
      timeNorm: t,
      position: [x, 0, z],
      yawDeg: yaw,
      phase: 'walk',
      activeSlot: 'walk',
      speed: 1.5,
      isReversing: false,
    });
    const simplified = simplifyRecordedTransformSamples(
      [
        makeSample(0, 0, 0, 0),
        makeSample(0.1, 0, 1, 0),
        makeSample(0.2, 0, 2, 0),
        makeSample(0.3, 0, 3, 0),
        makeSample(0.4, 1, 3, 90),
      ],
      0.03,
      3
    );
    assert.equal(simplified.length, 3);

    // Arms-only layer compilation
    const armsResult = compileLiveDirectorTake({
      samples: rt.recordedSamples,
      passMask: 'armsOnly',
      config: cfg,
    });
    assert.equal(armsResult.overlayLayer?.mask, 'armsOnly');
    assert.equal(armsResult.overlayLayer?.id, 'layer_live_director_arms');

    // Head & gaze layer compilation
    const headResult = compileLiveDirectorTake({
      samples: rt.recordedSamples,
      passMask: 'headFace',
      config: cfg,
    });
    assert.equal(headResult.overlayLayer?.mask, 'headFace');
    assert.equal(headResult.overlayLayer?.id, 'layer_live_director_head');

    // Carry end pose to next scene
    const mockItem = {
      id: 'char_1',
      name: 'Henry',
      kind: 'character',
      position: [0, 0, 0],
      rotationDeg: [0, 0, 0],
      scale: [1, 1, 1],
      keyframes: fullResult.baseKeyframes,
    } as unknown as StorySceneItem;

    const endState = extractCharacterEndStateForNextScene(mockItem);
    assert.ok(endState.position[2] > 1.0, 'End pose should preserve final world Z position');
  });

  it('performs gradual biomechanical turns with slow lazy head follow (no telegraphing), pivot-stepping, and slider response', () => {
    // 1) Camera-relative sharp 90° turn from standing should ease in gradually (never snap or telegraph head on frame 1)
    const smoothCfg = createDefaultLiveDirectorConfig();
    smoothCfg.mode = 'rehearse';
    smoothCfg.steeringMode = 'cameraRelative';
    smoothCfg.turnSmoothing = 0.8;
    smoothCfg.turnSpeed = 1.0;
    smoothCfg.microSaccades = false;

    const rtSmooth = createLiveDirectorRuntime('char_1', [0, 0, 0], 0);
    const frame1 = stepLiveDirectorFrame({
      runtime: rtSmooth,
      config: smoothCfg,
      input: makeEmptyInput({ right: true }),
      dt: 1 / 60,
      playheadNorm: 0.01,
      sceneDurationSec: 10,
      isRecordingNow: false,
      stageSenseTargets: [],
      sampleGroundY: () => 0,
    });
    // Frame 1 should rotate only a tiny gradual increment and head must NOT telegraph ahead!
    assert.ok(Math.abs(frame1.yawDeg) < 2.0, `Expected gradual frame-1 ease-in, got ${frame1.yawDeg}°`);
    assert.ok(
      Math.abs(frame1.faceHeadPose.turnLRDeg ?? 0) < 0.5,
      `Expected zero frame-1 head telegraphing, got ${frame1.faceHeadPose.turnLRDeg}°`
    );

    // After ~0.4s of holding Right, body is mid-turn while head lags gently behind (opposite sign to body yaw delta)
    let midOut = frame1;
    for (let i = 0; i < 24; i++) {
      midOut = stepLiveDirectorFrame({
        runtime: rtSmooth,
        config: smoothCfg,
        input: makeEmptyInput({ right: true }),
        dt: 1 / 60,
        playheadNorm: (i + 2) / 300,
        sceneDurationSec: 10,
        isRecordingNow: false,
        stageSenseTargets: [],
        sampleGroundY: () => 0,
      });
    }
    assert.ok(Math.abs(midOut.yawDeg) > 12 && Math.abs(midOut.yawDeg) < 88, `Expected incremental mid-turn arc, got ${midOut.yawDeg}°`);
    // Head trails behind body rotation (does NOT jump ahead of the turn)
    assert.ok(
      Math.sign(midOut.faceHeadPose.turnLRDeg ?? 0) !== Math.sign(midOut.yawDeg),
      'Head should lazily lag behind body rotation rather than telegraphing ahead'
    );

    // After releasing the turn key and waiting ~2.5s, head smoothly catches up to face forward (~0°)
    let settledOut = midOut;
    for (let i = 0; i < 160; i++) {
      settledOut = stepLiveDirectorFrame({
        runtime: rtSmooth,
        config: smoothCfg,
        input: makeEmptyInput(),
        dt: 1 / 60,
        playheadNorm: (i + 30) / 300,
        sceneDurationSec: 10,
        isRecordingNow: false,
        stageSenseTargets: [],
        sampleGroundY: () => 0,
      });
    }
    assert.ok(
      Math.abs(settledOut.faceHeadPose.turnLRDeg ?? 0) < 2.5,
      `Expected head to smoothly catch up to forward heading, got ${settledOut.faceHeadPose.turnLRDeg}°`
    );

    // 2) Actor-facing standing turn-in-place should trigger compact pivot-stepping (no frozen statue spin!)
    const puppetCfg = createDefaultLiveDirectorConfig();
    puppetCfg.mode = 'rehearse';
    puppetCfg.steeringMode = 'actorFacing';
    puppetCfg.turnSmoothing = 0.65;
    puppetCfg.turnSpeed = 1.0;

    const rtPivot = createLiveDirectorRuntime('char_1', [0, 0, 0], 0);
    let pivotOut = null;
    for (let i = 0; i < 25; i++) {
      pivotOut = stepLiveDirectorFrame({
        runtime: rtPivot,
        config: puppetCfg,
        input: makeEmptyInput({ left: true }),
        dt: 1 / 60,
        playheadNorm: i / 300,
        sceneDurationSec: 10,
        isRecordingNow: false,
        stageSenseTargets: [],
        sampleGroundY: () => 0,
      });
    }
    assert.ok(pivotOut !== null);
    assert.equal(pivotOut.isLocomotion, true, 'Standing turn should engage incremental pivot-step locomotion');
    assert.ok(
      (pivotOut.gaitOverride?.stepLength ?? 1) < 0.6,
      'In-place pivot step should use compact stepLength so feet step cleanly on the spot'
    );

    // 3) Higher turnSpeed slider should turn noticeably farther in the same time window
    const fastCfg = { ...puppetCfg, turnSpeed: 1.9, turnSmoothing: 0.25 };
    const rtFast = createLiveDirectorRuntime('char_1', [0, 0, 0], 0);
    for (let i = 0; i < 25; i++) {
      stepLiveDirectorFrame({
        runtime: rtFast,
        config: fastCfg,
        input: makeEmptyInput({ left: true }),
        dt: 1 / 60,
        playheadNorm: i / 300,
        sceneDurationSec: 10,
        isRecordingNow: false,
        stageSenseTargets: [],
        sampleGroundY: () => 0,
      });
    }
    assert.ok(
      Math.abs(rtFast.yawRad) > Math.abs(rtPivot.yawRad) * 1.35,
      'Higher turnSpeed + lower turnSmoothing should produce a noticeably faster turn'
    );
  });
});
