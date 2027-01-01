// Upper-body momentum from a braking step. In the last part of the
// crossing the nominal pose is already approaching a stand or walk.
// Carry each joint past that boundary with its own velocity. Only the
// inertial offset survives the return to play. This begins after the
// loaded palms have left the support. Frequencies are in radians/s.
import { Quaternion, Vector3 } from 'three'

export function recoil(bones) {
  const parts = []
  const add = (name, frequency, amount, limit) =>
    parts.push({
      bone: bones[name],
      frequency,
      amount,
      limit,
      last: new Quaternion(),
      offset: new Vector3(),
      rate: new Vector3(),
      change: new Quaternion(),
    })
  add('Spine', 16, 0.64, 0.072)
  add('Spine1', 17, 0.6, 0.063)
  add('Spine2', 19, 0.62, 0.063)
  add('Neck', 20, 0.58, 0.053)
  add('Head', 21, 0.46, 0.061)
  for (const side of ['Left', 'Right']) {
    add(side + 'Shoulder', 17, 0.67, 0.097)
    add(side + 'Arm', 15, 0.78, 0.232)
    add(side + 'ForeArm', 18, 0.74, 0.24)
    add(side + 'Hand', 13, 0.77, 0.205)
  }
  let time = -1,
    tail = -1,
    load = 0
  const dq = new Quaternion(),
    velocity = new Vector3(),
    diff = new Vector3(),
    start = new Vector3(),
    next = new Vector3(),
    v = new Vector3()
  const bend = (u) => {
    u = Math.min(1, Math.max(0, u))
    return u * u * (3 - 2 * u)
  }
  const reset = () => {
    time = -1
    tail = -1
  }
  function step(dt, style, action) {
    const live = action?.catching
    if (!live && time < 0) return
    const first = live && time < 0
    if (first) load = action.exit === 'Walk' ? 0.37 : action.plan.gait === 'Walk' ? 0.64 : 1
    if (!live && action) {
      reset()
      return
    }
    const free = live ? 0 : Math.max(0, tail) + dt
    if (free > 0.426) {
      reset()
      return
    }
    const delay = 1 - 0.12 * style.weight + 0.055 * style.energy
    const response = 1 + 0.25 * style.expression + 0.13 * style.weight + 0.18 * style.fluidity
    const zeta = 0.59
    const sin = Math.sqrt(1 - zeta * zeta)

    for (const { bone, frequency, amount, limit, last, offset, rate, change } of parts) {
      const input = bone.quaternion
      if (first) {
        last.copy(input)
        offset.set(0, 0, 0)
        rate.set(0, 0, 0)
        change.identity()
        continue
      }
      if (dt > 1e-7) {
        const omega = frequency * delay
        if (live) {
          dq.copy(last).invert().premultiply(input)
          const s = dq.w < 0 ? -1 : 1
          velocity.set(s * dq.x, s * dq.y, s * dq.z)
          const len = velocity.length()
          if (len > 1e-8) velocity.multiplyScalar((2 * Math.atan2(len, s * dq.w)) / (len * dt))
          velocity.clampLength(0, 14)
          last.copy(input)
          if (time === 0) rate.copy(velocity)
        } else velocity.set(0, 0, 0)
        // Exact damped spring in the local parent's tangent frame.
        // The target rotates at the measured speed during this sample.
        diff.copy(offset).addScaledVector(velocity, (2 * zeta) / omega)
        start.copy(rate).sub(velocity)
        const d = Math.exp(-zeta * omega * dt)
        const a = d * Math.cos(omega * sin * dt),
          b = (d * Math.sin(omega * sin * dt)) / (omega * sin)
        next
          .copy(diff)
          .multiplyScalar(a + b * zeta * omega)
          .addScaledVector(start, b)
        v.copy(start)
          .multiplyScalar(a - b * zeta * omega)
          .addScaledVector(diff, -b * omega * omega)
        offset.copy(next).addScaledVector(velocity, (-2 * zeta) / omega)
        rate.copy(v).add(velocity)
        const size = offset.length()
        const gain =
          load * amount * response * bend((time + dt) / 0.151) * (1 - bend((free - 0.2) / 0.225))
        const angle = limit * Math.tanh((size * gain) / limit)
        if (size > 1e-8) change.setFromAxisAngle(v.copy(offset).divideScalar(size), angle)
        else change.identity()
      }
      input.premultiply(change)
    }
    time = first ? 0 : time + dt
    tail = free
  }
  // Evaluate the chest at the end of this step before capturing its
  // angular velocity. A zero-time copy must read exactly the same pose.
  function weight(dt, action) {
    if (time < 0 || (action && !action.catching)) return 0
    const free = action ? 0 : Math.max(0, tail) + dt
    return load * bend((time + dt) / 0.26) * Math.exp(-free * 5) * (1 - bend((free - 0.27) / 0.155))
  }
  return {
    step,
    reset,
    weight,
    clearance: () => (time < 0 ? 0 : bend(time / 0.121) * (1 - bend((tail - 0.167) / 0.258))),
    snapshot: () => ({
      time,
      tail,
      load,
      state:
        time < 0
          ? null
          : parts.map((p) => [p.last.clone(), p.offset.clone(), p.rate.clone(), p.change.clone()]),
    }),
    restore(o) {
      reset()
      if (!o?.state) return
      time = o.time
      tail = o.tail
      load = o.load
      parts.forEach(({ last, offset, rate, change }, i) =>
        [last, offset, rate, change].forEach((v, j) => v.copy(o.state[i][j])),
      )
    },
  }
}
