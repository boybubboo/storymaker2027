// Lightweight path for games that already own the character.
import { normalizeStyle } from './src/style.js'
import { createMotionRig } from './src/motion-rig.js'
import { attach } from './src/attach.js'
export { recordingNames, travelNames, courseTakes, recording } from './src/recording.js'
export { createMotionRig }
export { gaits, gaitTakes, gaitClip } from './src/gaits.js'
export { postureNames, postureTakes, postureClip } from './src/posture-clips.js'
export { actionNames, planAction, probeTraversal } from './src/action-plan.js'
export { createSteering, pivotTempo, pivotView } from './src/steering.js'
export { createGamepadInput, stickMotion } from './src/input.js'
export { traversalAssist } from './src/assist.js'
export { createRunBlend } from './src/running-style.js'
export { createSolidWorld } from './src/solids.js'
export { groundFromMesh } from './src/ground.js'
export { stairGround } from './src/stairs.js'
export { inspectHumanoid, bindHumanoid } from './src/humanoid.js'
export {
  controls,
  groups,
  variations,
  defaultStyle,
  normalizeStyle,
  readStyle,
  writeStyle,
  resolveStyle,
} from './src/style.js'
export const startingStyle = normalizeStyle({})
export function attachStride(options = {}) {
  if (options.modelURL != null)
    return Promise.reject(new TypeError('Load the character first and pass {model}.'))
  return attach(options, createMotionRig, startingStyle)
}
