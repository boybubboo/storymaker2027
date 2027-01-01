// A single unbroken locomotion cycle. The portable and interactive
// players both use the controller's style, contact timing and travel.
import { stepRhythm } from './stride-variation.js'

export const gaits = Object.freeze(['Idle', 'Walk', 'Run', 'Sprint'])
export const gaitTakes = () => gaits.map((clip) => ({ kind: 'gait', clip }))
export function gaitClip(actor, request) {
  if (request?.kind !== 'gait') return null
  const key = request.clip
  const c = actor.clips.find((c) => c.key === key)
  if (!gaits.includes(key) || !c) throw new RangeError('Unknown gait ' + key)
  const n = c.travel.length - 1
  const seconds = new Float64Array(n + 1)
  for (let i = 1; i <= n; i++)
    seconds[i] = seconds[i - 1] + 1 / (c.rate * actor.clipRate(c, (i - 0.5) / c.rate))
  const duration = seconds[n]
  const [x, z] = c.travel[n]
  const landing = { x: x * actor.distanceScale, y: 0, z: z * actor.distanceScale }
  function sample(t, cycle = 0) {
    const time = Math.min(1, Math.max(0, t)) * duration
    let l = 0,
      r = n
    while (r > l + 1) {
      const i = (l + r) >> 1
      if (seconds[i] <= time) l = i
      else r = i
    }
    const f = l + (time - seconds[l]) / (seconds[r] - seconds[l])
    actor.seek(key, f / c.rate, cycle, { sequence: !!request.sequence })
    const load = ['L', 'R'].map((side) =>
      Number(c.contacts.some(([s, a, b]) => s === side && f >= a - 1e-5 && f <= b + 1e-5)),
    )
    const phase =
      key === 'Idle'
        ? 'Idle'
        : load[0] && load[1]
          ? 'Transfer'
          : load[0]
            ? 'Left plant'
            : load[1]
              ? 'Right plant'
              : 'Flight'
    return { phase, holds: [], load }
  }
  // Keep scrubbing and source comparison phase-addressable. When playing
  // the measured sequence, advance the clock just as the controller does.
  function advance(seconds, dt, cycle = 0) {
    if (!Number.isFinite(dt) || dt <= 0) return seconds
    if (!request.sequence || key === 'Idle') return seconds + dt
    while (dt > 1e-10) {
      const tick = Math.min(dt, 1 / 96)
      seconds += tick * stepRhythm(key, (seconds + tick * 0.5) / duration, cycle)
      dt -= tick
    }
    return seconds
  }
  return {
    sample,
    advance,
    plan: { kind: 'gait', key, loop: true, landing, duration, scale: actor.scale },
  }
}
