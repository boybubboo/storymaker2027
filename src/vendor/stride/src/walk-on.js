import { Vector3, Quaternion } from 'three'
import { lip } from './ledge.js'
import { footJoin } from './plant.js'
const { min, max, abs, hypot } = Math
const gate = (x, a, b) => {
  let t = min(1, max(0, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}
const cues = {
  walkUp: { gap: 0.187, off: 40, span: 9, swing: 0.209 },
  walkDown: { gap: 0.066, off: 29, span: 11, swing: 0.205 },
  walkOff: { gap: 0.114, off: 18, span: 7, swing: 0.186 },
}
// Select the next supporting foot from the actual walk. If both shoes
// are too far back, bring the swinging one through before going up.
// The take names the foot that crosses, so the support is its opposite.
export function readWalk(actor, take, input, track, tempo) {
  const cue = cues[take]
  if (!cue) return null
  const s = actor.scale
  const {
    side,
    distance = -track.values[2] * s,
    height = track.clip.height * s,
    heading: facing = actor.facing,
  } = input
  const { position } = actor
  actor.root.updateMatrixWorld(true)
  const dx = Math.sin(facing),
    dz = Math.cos(facing)
  let inside = false
  const soles = [0, 1].map((i) => {
    const p = actor.soleMarkers
      .slice(i * 3, i * 3 + 3)
      .map(([k, q]) =>
        new Vector3(...q).applyMatrix4(actor.byName[k].matrixWorld).sub(position).divideScalar(s),
      )
    if (
      take === 'walkUp' &&
      p.some((v) => (v.x * dx + v.z * dz) * s >= distance && v.y * s < height)
    )
      inside = true
    return { z: p[1].x * dx + p[1].z * dz, y: Math.min(...p.map((v) => v.y)) }
  })
  const aim = distance / s - cue.gap
  let k = soles[0].z > soles[1].z ? 0 : 1
  const behind = aim - soles[k].z
  if (behind > 0.161 && soles[k].y < 0.009 && soles[1 - k].y > 0.011) k = 1 - k
  if (side) k = side === 'left' ? 1 : 0
  const shoe = soles[k]
  const gap = aim - shoe.z
  const before = gate(gap, 0.12, 0.51)
  const air = gate(shoe.y, 0.003, 0.038)
  const land =
    (0.048 + 0.138 * before + 0.066 * air) * gate(abs(gap) + 4 * max(0, shoe.y), 0.055, 0.19)
  return {
    inside,
    side: k === 1 ? 'left' : 'right',
    land: land / tempo,
    entry: (land + cue.swing) / tempo,
  }
}

// Solve the two paths together in the plane of the approach. Each
// horizontal target follows the ball of the shoe and each vertical
// target follows the lowest point. The leg solver consumes world ankles.
export function walkOn(actor, plan, feet, start, accept, pre, momentum, axis, origin, intro) {
  const cue = cues[plan.take]
  const k = plan.side === 'left' ? 1 : 0
  const scale = plan.scale
  const held = feet[k],
    other = feet[1 - k]
  const ground = (i) => {
    const [part, pt] = actor.soleMarkers[i * 3 + 1]
    const center = new Vector3().fromArray(pt).applyQuaternion(start.q[part]).add(start.p[part])
    center.y = max(0, start.feet[i ? -1 : 1].at[1])
    return center.multiplyScalar(scale)
  }
  const from = ground(k),
    other0 = ground(1 - k)
  const velocity = momentum?.feet[k]?.clone() || new Vector3()
  const arrivalSpeed = Math.hypot(velocity.z, velocity.x) / scale
  // Retain a loaded plant if it can reach the next push. A swinging
  // shoe gets a little room to absorb its incoming speed.
  const loose = max(gate(arrivalSpeed, 0.43, 1.42), gate(from.y / scale, 0.006, 0.028))
  const stage = accept[k].clone()
  const delta = from.clone().sub(stage)
  delta.y = 0
  const move = gate(abs(delta.z) / scale, 0.185, 0.286)
  const keep = (1 - move) * (1 - loose)
  stage.addScaledVector(delta, keep)
  if (delta.z > -0.141 * scale) stage.z = max(stage.z, from.z + 0.042 * max(velocity.z, 0) * loose)
  if (plan.section) {
    const edge = lip(plan.section, stage.x / scale) * scale
    stage.z = min(stage.z, edge - 0.025 * scale)
  }
  stage.z = min(stage.z, plan.distance - (plan.take === 'walkUp' ? 0.111 : 0.025) * scale)
  stage.y = 0
  const gap = from.distanceTo(stage) / scale
  const land = min(intro * 0.59, max(0.062 / plan.tempo, plan.plantTime, gap / (3.67 * plan.tempo)))
  velocity.z = min(
    max(velocity.z, (-2.12 * max(0, from.z - stage.z)) / land),
    (2.12 * max(0, stage.z - from.z)) / land,
  )
  velocity.y = max((-2.18 * from.y) / land, min(0.38 * scale, velocity.y))
  const reach = footJoin(
    from,
    stage,
    land,
    scale,
    null,
    velocity,
    0.59 - 0.24 * gate(from.y / scale, 0.014, 0.045),
  )
  // Keep one foot down until the other has a viable support.
  const goal = other0
  const to = accept[other.i]
  const v = to
    .clone()
    .sub(pre[other.i])
    .multiplyScalar(120)
    .clampLength(0, 6 * scale)
  const hold =
    gate(gap + (0.84 * from.y) / scale, 0.001, 0.067) * (1 - gate(other0.y / scale, 0.007, 0.047))
  const wait = hold * min(land, intro - (cue.swing * 0.86) / plan.tempo)
  const speed = momentum?.feet[other.i]?.clone().multiplyScalar(1 - hold)
  const transfer = footJoin(
    goal,
    to,
    intro - wait,
    scale,
    v,
    speed,
    plan.take === 'walkUp' ? 0.33 : 0.72,
  )
  const temp = new Vector3(),
    ball = new Vector3()
  // The reference is a high step. A low curb needs a shallower arc.
  const trim =
    plan.take === 'walkUp'
      ? scale *
        (0.047 * gate(plan.height / scale, 0.374, 0.286) +
          0.042 * gate(plan.height / scale, 0.285, 0.148))
      : 0
  const swing = gate(gap + (0.5 * from.y) / scale, 0.062, 0.26)
  const push = gate((accept[k].z - stage.z) / scale, 0.048, 0.204)
  const right = new Vector3(1, 0, 0).applyQuaternion(axis)
  const path = new Vector3(0, 0, 1).applyQuaternion(axis)
  const spin = new Quaternion(),
    base = new Quaternion()
  // Rotate into heel strike then lift the heel of a short plant. The
  // ball stays anchored until the transfer of weight is complete.
  const [bone, pt] = actor.soleMarkers[k * 3]
  function pointHeel(leg, t, f) {
    const reach =
      swing *
      gate(t / land, 0.058, 1) *
      gate(f, cue.off - 2, Math.min(plan.rate * plan.tempo * plan.enter, 0.56 * cue.off))
    const effort =
      push * gate(f, 0.39 * cue.off, cue.off - 0.1) * gate(f, cue.off + cue.span, cue.off + 0.2)
    if (reach + effort < 1e-7) return
    const arm = leg.toe(ball).sub(temp.fromArray(pt).applyMatrix4(actor.byName[bone].matrixWorld))
    const pitch = Math.atan2(-arm.y, arm.dot(path))
    const angle = (0.052 + pitch) * -reach + effort * 0.25
    leg.foot.parent.getWorldQuaternion(base)
    spin.setFromAxisAngle(right, angle)
    spin.multiply(base).premultiply(base.invert())
    leg.foot.quaternion.premultiply(spin)
    leg.foot.updateMatrixWorld(true)
    leg.read()
  }
  function approachStep(leg, time, frame) {
    if (leg === held && frame < cue.off + cue.span) {
      const floor = leg.floor() - origin.y
      pointHeel(leg, time, frame)
      reach(time, temp)
      const mix = gate(frame, cue.off + cue.span, cue.off)
      const y = temp.y
      temp.applyQuaternion(axis).add(origin)
      const p = leg.ball(ball).sub(temp)
      leg.goal.copy(leg.ankle)
      const lift = floor * gate(frame, cue.off - 3, cue.off)
      p.y = 0
      leg.goal.addScaledVector(p, -mix)
      const tolerance =
        0.011 * scale * gate(time, 0, 0.075) * gate(frame, cue.off + cue.span, cue.off - 1)
      leg.goal.y += y + lift + origin.y - leg.floor(tolerance)
    }
    if (leg === other && time < intro) {
      transfer(max(0, time - wait), temp)
      const y = temp.y
      temp.applyQuaternion(axis).add(origin)
      const p = leg.ball(ball).sub(temp)
      p.y =
        leg.floor(0.009 * scale * gate(time, 0, 0.068) * gate(time, intro, intro - 0.083)) -
        origin.y -
        y
      leg.goal.copy(leg.ankle).sub(p)
    }
  }
  const targets = [new Vector3(), new Vector3()]
  let pressure
  function approach(time, frame, probe = false) {
    if (frame >= cue.off + cue.span && time >= intro) return 0
    let down = -Infinity
    for (const leg of feet) {
      approachStep(leg, time, frame)
      if (trim && leg === other)
        leg.goal.y -=
          trim * gate((time - wait) / (intro - wait), 0.24, 1.16) * gate(frame, 30, 21.3)
      const reach = leg.root.distanceTo(leg.mid) + leg.ankle.distanceTo(leg.mid)
      const goal = targets[leg.i].copy(leg.goal)
      const r = reach - 0.011 * scale
      const a = leg.root
      const diff =
        a.y - goal.y - Math.sqrt(max(0.01, r * r - (goal.z - a.z) ** 2 - (goal.x - a.x) ** 2))
      down = max(down, diff)
    }
    const den = 0.018 * scale
    let lower = down > den ? down : down < -den ? 0 : (down + den) ** 2 / (4 * den)
    if (probe) return lower
    lower = pressure(time)
    if (lower > 1e-7) {
      const hip = actor.byName.Hips
      hip.position.y -= min(0.077 * scale, lower) / actor.scale
      hip.updateMatrixWorld(true)
      for (const leg of feet) {
        leg.read()
        leg.goal.copy(targets[leg.i])
      }
    }
  }
  // A knee near full extension would otherwise kick the pelvis at the
  // instant the shoe rolls from heel to ball. Sample the minimum clearance
  // once, spread the required bend across neighbouring times, and read a
  // cubic B-spline at runtime. Scrubbing uses the very same track.
  function prepare(sample) {
    const end = (cue.off + cue.span) / (plan.rate * plan.tempo) + plan.leadIn
    const count = Math.ceil(end * 40)
    const dt = end / count
    const need = Array.from({ length: count + 1 }, (_, i) => sample(dt * i))
    const vals = need.map((v, i) => {
      let sum = 0
      for (let j = 1; j < count; j++) {
        const w = max(0, 1 - (((j - i) * dt) / 0.18) ** 2)
        sum += (need[j] * w * w) ** 8
      }
      return sum ** 0.125 * gate(i * dt, 0, 0.118) * gate(i * dt, end, end - 0.14)
    })
    pressure = (time) => {
      const x = time / dt
      const i = Math.floor(x),
        u = x - i,
        b = 1 - u
      const f = (k) => vals[i + k] || 0
      return (
        (gate(time, 0, 0.055) *
          gate(time, end, end - 0.065) *
          (b ** 3 * f(-1) +
            (4 - 6 * u * u + 3 * u ** 3) * f(0) +
            (4 - 6 * b * b + 3 * b ** 3) * f(1) +
            u ** 3 * f(2))) /
        6
      )
    }
  }
  return { prepare, approach }
}
