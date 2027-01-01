// The controller treats crouching as a continuous input. These four
// portable samples also work in a player that only understands clips.
import { crouchRate, lowStrideScale } from './crouch.js'
const labels = {
  crouchDown: 'CrouchDown',
  crouchIdle: 'CrouchIdle',
  crouchWalk: 'CrouchWalk',
  standUp: 'StandUp',
}
export const postureNames = Object.freeze(Object.keys(labels))
export function postureTakes(crouch = 1) {
  return postureNames.map((kind) => ({ kind, crouch }))
}
const smooth = (u) => u * u * (3 - 2 * u)
export function postureClip(actor, request) {
  const { kind, crouch = 1 } = typeof request === 'string' ? { kind: request } : (request ?? {})
  if (!postureNames.includes(kind)) return null
  if (!Number.isFinite(crouch) || crouch <= 0 || crouch > 1)
    throw new RangeError('Use a crouch depth greater than zero and up to one.')
  const walking = kind === 'crouchWalk',
    idle = kind === 'crouchIdle',
    loop = walking || idle
  const source = actor.clips.find((c) => c.key === (walking ? 'Walk' : 'Idle'))
  const rate = crouchRate(crouch) * actor.clipRate(source, source.duration * 0.5)
  const seconds = kind === 'crouchDown' ? 0.62 : 0.7
  const duration = loop
    ? source.duration / rate
    : seconds * Math.sqrt(actor.scale) * (1 + 0.093 * actor.resolvedStyle.weight)
  const [x, z] = source.travel.at(-1)
  const travel = actor.distanceScale * (walking ? lowStrideScale(crouch) : 1)
  const landing = { x: x * travel, y: 0, z: z * travel }
  const plan = { key: labels[kind], kind, duration, landing, crouch, loop, scale: actor.scale }
  function sample(t, cycle = 0) {
    const u = Math.min(1, Math.max(0, t))
    const a = loop ? crouch : (kind === 'standUp' ? 1 - smooth(u) : smooth(u)) * crouch
    actor.seek(source.key, loop ? u * source.duration : 0, cycle, { crouch: a })
    const load = walking
      ? ['L', 'R'].map((side) =>
          Number(
            source.contacts.some(
              ([s, from, to]) =>
                s === side &&
                u * (source.travel.length - 1) >= from - 1e-6 &&
                u * (source.travel.length - 1) <= to + 1e-6,
            ),
          ),
        )
      : [1, 1]
    return {
      load,
      holds: [],
      phase: walking ? 'Low walk' : idle ? 'Hold' : kind === 'standUp' ? 'Rise' : 'Lower',
    }
  }
  return { plan, sample }
}
