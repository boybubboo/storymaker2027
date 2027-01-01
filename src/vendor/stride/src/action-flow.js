import { departures } from './push-off.js'

// Join a travelling action to the support phase of the next stride. Do not
// put both feet down, wait in idle, and then launch the gait from scratch.
// Values are fractions of the *standing* action's duration.
const paths = {
  // decide, contact, start carrying the other foot, start root blend, run, walk
  vault: [0.524, 0.716, 0.64, 0.654, 0.844, 0.915],
  climb: [0.483, 0.609, 0.763, 0.744, 0.933, 0.933],
  stepUp: [0.29, 0.456, 0.607, 0.641, 0.831, 0.911],
  stepDown: [0.305, 0.518, 0.667, 0.65, 0.862, 0.928],
  drop: [0.491, 0.683, 0.569, 0.64, 0.851, 0.918],
}
export const handoffTime = (kind) => paths[kind]?.[0] ?? Infinity

const mix = (a, b, t) => a + (b - a) * t
function ramp(a, b, t) {
  return Math.min(1, Math.max(0, (t - a) / (b - a)))
}
function smooth(a, b, t) {
  const u = ramp(a, b, t)
  return u * u * (3 - 2 * u)
}

function landingFoot(plan) {
  const sign = plan.side === 'left' ? 1 : -1
  return plan.kind === 'vault' ? -sign : sign
}

export function exitGait(plan, run) {
  if (!run && departures[plan.take]) {
    const phase = departures[plan.take].walk
    return { key: 'Walk', phase: (phase + (plan.phase > 0.5 ? 0.5 : 0)) % 1, cut: 1 }
  }
  if (plan.take)
    return {
      key: plan.game && run && plan.gait !== 'Walk' ? 'Run' : 'Walk',
      phase: plan.phase,
      cut: 1,
    }
  const fast = run && plan.kind !== 'climb'
  const step =
    plan.kind === 'vault' ? (fast ? 0.218 + 0.024 * plan.carry : 0.38) : fast ? 0.094 : 0.278
  const phase = step + (landingFoot(plan) === 1 ? 0.5 : 0)
  return { key: fast ? 'Run' : 'Walk', phase, cut: paths[plan.kind][fast ? 4 : 5] }
}

export function flowRunner(p, exit, still, stride, frameAt, velocity) {
  const [decide, contact, lift, blend] = paths[p.kind]
  const { cut } = exit
  const first = landingFoot(p)
  const tail = frameAt(1),
    start = frameAt(blend)
  const z0 = start.root[2],
    z1 = tail.root[2]
  const span = cut - blend
  const dz0 = (frameAt(blend + 0.001).root[2] - z0) * 1000 * span
  const dz1 = (velocity * p.duration * span) / p.scale
  return function blendOut(frame, t) {
    // Carry the load through the hip at the exact speed of the new gait.
    const u = ramp(blend, cut, t),
      ease = u * u * (3 - 2 * u)
    const z = mix(z0, z1, ease) + u * (1 - u) * (dz0 * (1 - u) - dz1 * u)
    if (t > blend) {
      const local = frame.hips[2] - frame.root[2]
      frame.root[2] = z
      frame.root[1] = mix(frame.root[1], tail.root[1], ease)
      frame.hips[2] = z + mix(local, stride.p.Hips.z - z1, ease)
      frame.hips[1] = mix(frame.hips[1], stride.p.Hips.y, ease)
      frame.hips[0] = mix(frame.hips[0], stride.p.Hips.x, ease)
    }
    const move = smooth(decide, contact, t)
    const reach = smooth(lift, cut, t)
    const arm = smooth(Math.max(decide, cut - 0.269), cut, t)
    frame.exit = smooth(Math.max(decide, cut - 0.203), cut, t)
    const front = frame.feet[first],
      back = frame.feet[-first]
    for (let i = 0; i < 3; i++) {
      front.at[i] += (stride.feet[first].at[i] - still.feet[first].at[i]) * move
      back.at[i] = mix(back.at[i], stride.feet[-first].at[i], reach)
    }
    front.exit = smooth(Math.max(decide, contact - 0.075), contact + 0.019, t)
    back.exit = reach
    back.load *= 1 - reach
    frame.arms[first].exit = frame.arms[-first].exit = arm
    if (t > contact) frame.phase = 'Follow through'
  }
}
