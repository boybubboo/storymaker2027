# Modular Stride Motion Director

This package upgrades the app's biped motion director using the **unmodified MIT-licensed [Stride](https://patch.gg/jakey/stride) v0.2.2 core** by `@jakey` (`src/vendor/stride/`), preserving full MIT attribution (`src/vendor/stride/LICENSE` and `src/vendor/stride/licenses/`).

## Module Layout

| File | Responsibility |
| --- | --- |
| `src/vendor/stride/` | Unmodified MIT `jakey/stride` v0.2.2 (`core.js`, `src/`, `assets/driver.json`, `LICENSE`, `licenses/`, `patch.json`, plus ambient `core.d.ts`) |
| `src/input/controlsBinding.ts` | Arrow keys (+ WASD mirror), Spacebar primary action, optional secondary bindings (`Shift` run, `C`/`Ctrl` crawl toggle, `Alt` back-lock), `actorFacing` default with live `cameraRelative` toggle, ~135 ms input buffering, ~115 ms coyote time, and Stride gamepad support (`createGamepadInput`, `stickMotion`) |
| `src/motion/strideAdapter.ts` | Thin non-destructive adapter around Stride's real `createMotionRig`, `createRunBlend`, `actor.fadeTo()`, `readStyle`/`writeStyle` (`Stride-settings.json`), curated style presets, `StoryWalkGaitSettings` bridge, and `RigBoneRole` rest-pose retargeting (without mutating raw GLB assets or overwriting face/lip-sync rigs) |
| `src/motion/obstacleSensor.ts` | Feeds `StageSenseScannedTarget` / `Box3` / meshes into Stride's `createSolidWorld` and casts 5 deterministic forward probes (`shin`, `waist`, `chest`, `overhead`, `topSurface`/depth) plus ledge drop-off lookahead and Stride's native `probeTraversal` |
| `src/motion/traversalClassifier.ts` | Deterministic classification of `stepUp`, speed-gated `jump` (with `shortHop` / `blocked` fallback), `vault`, `climb` / mantle, and `drop`, delegating geometric plans to Stride's `planAction` |
| `src/motion/actionRegistry.ts` | Extensible plugin registry (`registerAction`, `canEnter`, `enter`, `update`, `exit`, `blendDuration`) with steering lock windows during committed transitions. Ships first-class **`sit`**, **`crawl`**, traversal plugins, and **`quickBow`** example plugin |
| `src/motion/motionDirector.ts` | Orchestrates all modules with live preset/`fadeTo` blending, `Stride-settings.json` import/export, steering mode switching (`actorFacing` default / `cameraRelative`), and debug telemetry snapshot |
| `src/components/story/rightPanel/StrideBlendPanel.tsx` | Collapsible Story Mode director UI for live Stride presets, `fadeTo` sliders, handling, and `Stride-settings.json` import/export |

## Migration Notes (Wiring Existing Biped Rigs & Scene Triggers)

1. **Create a director per active biped (raw GLB/skeleton untouched):**
   ```ts
   import { MotionDirector } from '@/motion';

   const director = new MotionDirector({
     config: { steeringMode: 'actorFacing', legLengthMeters: 0.86 },
     position: [0, 0, 0],
     sampleGroundY: (x, z) => sampleGroundHeight(x, z),
   });
   ```
2. **Bind your existing `ProceduralRigAnimator` non-destructively (keeps jaw/eyes/lip-sync intact):**
   ```ts
   director.stride.bindRetargetTarget(rigAnimator);
   ```
3. **Sync existing scene triggers / colliders (`StageSenseScannedTarget` or Three.js `Box3`):**
   ```ts
   director.syncStageSenseTargets(stageSenseTargets);
   ```
4. **Drive keyboard/input in your loop:**
   - Forward `keydown` / `keyup` to `director.controls.handleKeyDown(ev)` / `handleKeyUp(ev)`.
   - Toggle steering mode anytime with `director.setSteeringMode('cameraRelative')` or `'actorFacing'`.
   - Call `const frame = director.step(dt, cameraForwardXZ)` each tick and apply `frame.position`, `frame.yawRad`, `frame.walkGait` (and optionally `director.stride.applyRetargetBlend(weight)`).
5. **Add future custom moves without touching the director:**
   ```ts
   director.registerAction({
     id: 'stretchYawn',
     label: 'Stretch & Yawn',
     blendDuration: 0.3,
     locksSteering: true,
     steeringLockInSec: 0.3,
     canEnter: (ctx) => ctx.actor.isGrounded && !ctx.actor.isCrawling,
     enter: () => {},
     update: (ctx) => ({ slot: 'stretchYawn', allowsDirectionalSteering: false, steeringLocked: true, done: ctx.elapsedSec >= 1.2 }),
     exit: () => {},
   });
   ```

## Verification Checklist

- [ ] **Arrow-key locomotion:** `actorFacing` default (`↑`/`↓` forward/back, `←`/`→` turn) and live toggle to `cameraRelative`
- [ ] **Stride blending:** Switch presets (`Heavy`, `Nimble`, `Jaunty`, `Calm & Wry`, `Sneaky`, `Heroic`), drag `weight`/`stride`/`swing`/`cadence`/`footwork`/`height`/`handling`, export & reload `Stride-settings.json`
- [ ] **Step-up:** Walk toward a low obstacle (0.12–0.48 m) with overhead clearance -> smooth automatic transition without stopping
- [ ] **Speed-gated jump:** Press Spacebar below `jumpMinSpeed` -> `shortHop`; at/above threshold -> full `jump`; under low ceiling -> `blocked`
- [ ] **Vault:** Approach waist-high thin barrier (≤0.62 m deep) at speed with overhead clearance -> Spacebar triggers `vault`
- [ ] **Climb / Mantle:** Approach taller climbable ledge (0.55–1.85 m) with valid landing -> hold/press Spacebar triggers `climb`
- [ ] **Drop:** Continue forward off an elevated ledge (≥0.46 m drop) -> `drop` handling engages
- [ ] **Sit:** Trigger `sit` near a seatable surface (aligns & snaps onto log/rock/bench) and in open space (free-ground sit); steering stays locked during blend-in/out; Spacebar or `↑` stands up smoothly
- [ ] **Crawl:** Toggle `C` or enter under an overhang (<1.52 m) -> directional arrow-key crawling with low-ceiling stand-up lock
- [ ] **Dummy future move:** Trigger registered `quickBow` plugin via `director.triggerAction('quickBow')` (verifies zero-rewrite extensibility)

## Attribution

Stride v0.2.2 — Copyright (c) 2026 jakey — MIT License (`src/vendor/stride/LICENSE`). Third-party notices bundled in `src/vendor/stride/licenses/`.
