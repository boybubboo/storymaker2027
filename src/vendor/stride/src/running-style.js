// Optional. Give any actor a distinct run without changing the walk,
// anatomy or held contacts. Drive this with the same input as step().
import { normalizeStyle } from './style.js'

export function createRunBlend(actor, run, { walk = actor.targetStyle, enter = .36, exit = .39 } = {}) {
  if (!(Number.isFinite(enter) && Number.isFinite(exit) && enter > 0 && exit > 0))
    throw new RangeError('Run style blend times must be positive seconds.')
  const base = normalizeStyle(walk)
  const fast = normalizeStyle(run,base)
  let running = false
  function update(input = {}) {
    if (actor.action || actor.clip.kind === 'Air') return
    const moving = Math.hypot(input.x || 0, input.z || 0) > .15
    const wantsRun = moving && !input.crouch && !!(input.run || input.sprint)
    // Finish a braking stride in the same style. A new walk command
    // blends immediately and an interrupted brake can resume the run.
    const hold = running && !moving && !input.crouch && actor.speed > 1.83*actor.scale
    if (hold || wantsRun === running) return
    running = wantsRun
    actor.fadeTo(running ? fast : base, running ? enter : exit)
  }
  function reset() {
    if (running || actor.targetStyle !== base) actor.tune(base)
    running = false
  }
  return { update, reset }
}
