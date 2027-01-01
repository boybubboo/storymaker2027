// The controller works in metres, +Y up, +Z forward. All terrain queries
// take world X, Z and a reference Y. Return a world Y, or null for no hit.
import { Vector3, Quaternion, Raycaster } from 'three'

const v = () => new Vector3()
const q = () => new Quaternion()
const { abs, min, max, sqrt, exp, hypot, tanh } = Math
const clamp = (x, lo, hi) => max(lo, min(hi, x))
function smooth(x) {
  x = clamp(x, 0, 1)
  return x * x * (3 - 2 * x)
}

// Use a dedicated walkable mesh. A heightfield or physics query is cheaper
// on dense scenery. Update moving collision matrices before updating actors.
export function groundFromMesh(surface, { above = 1.2, below = 2.4 } = {}) {
  const objects = Array.isArray(surface) ? surface : [surface]
  if (!objects.length || objects.some((o) => !o?.isObject3D))
    throw new TypeError('Expected walkable Three.js objects.')
  if (!(above >= 0 && below >= 0 && above + below > 0 && Number.isFinite(above + below)))
    throw new RangeError('Invalid ground ray range.')
  for (const o of objects) o.updateWorldMatrix(true, true)
  const ray = new Raycaster(v(), new Vector3(0, -1, 0), 0, above + below)
  const hits = []
  return (x, z, y = 0) => {
    hits.length = 0
    ray.ray.origin.set(x, y + above, z)
    ray.intersectObjects(objects, true, hits)
    return hits.length ? hits[0].point.y : null
  }
}

// Keep terrain pose offsets out of motion matching, style and the authored
// transitions. A frame receives a single world-space solve after the last
// animation substep, independent of the number of substeps.
export function groundSupport(root, joints, legs, sample, treads) {
  function soleHeight(pt, ground, size, swing, fast) {
    const base = height(pt.x, pt.z, ground, 0.48 * size)
    return treads ? treads.foot(pt.x, pt.z, base, swing, fast) : base
  }
  if (typeof sample !== 'function') throw new TypeError('groundAt must be a height function.')
  const hip = joints.Hips
  const savedHip = v()
  const backups = [
    joints.Spine,
    joints.Spine1,
    joints.Neck,
    ...legs.pair.flatMap((leg) => [leg.hip, leg.knee, leg.foot]),
  ].map((node) => [node, q()])
  let posed = false,
    ready = false,
    seat = 0,
    slopeX = 0,
    slopeZ = 0,
    flight = null
  const last = v(),
    fwd = v(),
    left = v(),
    scratch = v(),
    pt = v(),
    from = v(),
    turn = q(),
    inverse = q()
  const shoes = legs.pair.map((leg) => ({
    leg,
    ankle: v(),
    desired: v(),
    shift: v(),
    world: q(),
    tilt: q(),
    gx: 0,
    gz: 0,
    room: Infinity,
    floor: null,
    swing: 0,
    release: 0,
    roll: 0,
    lift: 0,
    points: leg.probes.map(({ node, offset }) => ({
      node,
      offset,
      prev: v(),
      raw: v(),
      delta: v(),
      speed: 0,
    })),
  }))
  function restore() {
    if (!posed) return
    hip.position.copy(savedHip)
    for (const [bone, rotation] of backups) bone.quaternion.copy(rotation)
    posed = false
  }
  function reset() {
    restore()
    seat = slopeX = slopeZ = 0
    ready = false
    flight = null
    for (const shoe of shoes) {
      shoe.shift.set(0, 0, 0)
      shoe.room = Infinity
      shoe.floor = null
      shoe.swing = shoe.release = 0
      shoe.lift = shoe.roll = shoe.gx = shoe.gz = 0
    }
  }
  function height(x, z, y, limit) {
    const h = sample(x, z, y)
    return Number.isFinite(h) && abs(h - y) < limit ? h : y
  }
  function apply(dt, pos, clip, time, heading, speed, distance) {
    const size = root.scale.x
    if (!dt || dt > 0.15 || hypot(pos.x - last.x, pos.z - last.z) > max(0.4, dt * 12) * size)
      reset()
    const ground = sample(pos.x, pos.z, pos.y)
    if (!Number.isFinite(ground)) {
      reset()
      return
    }
    fwd.set(Math.sin(heading), 0, Math.cos(heading))
    left.set(fwd.z, 0, -fwd.x)
    // A jump already contains the ballistic arc. Carry its baseline from
    // launch to landing, so the body doesn't ride over rocks in midair.
    let y = ground,
      air = 0
    if (clip.flight) {
      const [a, b] = clip.flight
      const t = clamp((time * clip.rate - a) / (b - a), 0, 1)
      if (t > 0 && t < 1) {
        const span = (clip.travel[b][1] - clip.travel[a][1]) * distance
        if (!flight) {
          const start = height(
            pos.x - fwd.x * t * span,
            pos.z - fwd.z * t * span,
            ground,
            1.8 * size,
          )
          const end = height(
            pos.x + fwd.x * (1 - t) * span,
            pos.z + fwd.z * (1 - t) * span,
            ground,
            1.8 * size,
          )
          flight = { start, end }
        }
        const blend = smooth((t - 0.71) / 0.29)
        y = (flight.start + (flight.end - flight.start) * t) * (1 - blend) + ground * blend
        air = smooth(min(t, 1 - t) * 8)
      } else flight = null
    } else flight = null
    pos.y = root.position.y = y
    last.copy(pos)
    if (air === 1) {
      ready = false
      seat = 0
      for (const shoe of shoes) {
        shoe.shift.set(0, 0, 0)
        shoe.lift = shoe.swing = shoe.release = 0
        shoe.floor = null
        shoe.roll = 0
      }
      root.updateMatrixWorld(true)
      return
    }
    for (const [bone, rotation] of backups) rotation.copy(bone.quaternion)
    savedHip.copy(hip.position)
    posed = true
    root.updateMatrixWorld(true)
    const response = ready ? 1 - exp(-dt * 16) : 1
    const moving = smooth(speed / 1.65)
    const length = (0.26 + 0.21 * moving) * size
    const width = 0.22 * size
    const ahead = height(pos.x + length * fwd.x, pos.z + length * fwd.z, ground, 0.46 * size)
    const behind = height(pos.x - length * fwd.x, pos.z - length * fwd.z, ground, 0.46 * size)
    const l = height(pos.x + width * left.x, pos.z + width * left.z, ground, 0.38 * size)
    const r = height(pos.x - width * left.x, pos.z - width * left.z, ground, 0.38 * size)
    const rise = (ahead - behind) / (2 * length),
      bank = (l - r) / (2 * width)
    slopeX += (clamp(rise * fwd.x + bank * left.x, -0.49, 0.49) - slopeX) * response
    slopeZ += (clamp(rise * fwd.z + bank * left.z, -0.49, 0.49) - slopeZ) * response
    const incline = slopeX * fwd.x + slopeZ * fwd.z,
      cross = slopeX * left.x + slopeZ * left.z
    const grade = hypot(incline, cross)
    let base = clamp((ahead + behind) / 2 - ground, -0.086 * size, 0.086 * size) * moving * 0.79
    base -= size * (0.127 * abs(incline) + 0.087 * abs(cross)) * (0.52 + 0.48 * moving)
    base *= 1 - air
    const activeStride = smooth((speed - 1.35) / 2.7) * (1 - air)
    const uphill = clamp(incline, -0.255, 0.255) * (incline > 0 ? 0.89 : 0.66)
    let ceiling = Infinity
    let active = grade > 1e-5 || abs(base) > 1e-6
    for (const shoe of shoes) {
      const { leg, points, ankle, desired, shift, world, tilt } = shoe
      ankle.setFromMatrixPosition(leg.foot.matrixWorld)
      leg.foot.getWorldQuaternion(world)
      from.setFromMatrixPosition(leg.hip.matrixWorld)
      let low = Infinity
      for (const p of points) {
        p.delta.copy(p.offset).applyMatrix4(p.node.matrixWorld)
        low = min(low, p.delta.y - y)
        p.speed = ready ? hypot(p.delta.x - p.raw.x, p.delta.z - p.raw.z) / (dt * size) : 0
        p.raw.copy(p.delta)
        p.delta.sub(ankle)
      }
      // Move the stride along the slope before choosing the support
      // point. Near toe-off, a rear boot on a climb would otherwise
      // pull the hips down for a single tick at maximum extension.
      const room = max(0, low) / size
      if (treads) {
        const wanted = smooth((room-.001)/.018)
        const step = ready ? 1 - exp(-dt*25) : 1
        shoe.release += step * (wanted - shoe.release)
        shoe.swing += step * (shoe.release - shoe.swing)
      }
      const reach2 = ankle.distanceToSquared(from)
      const pivot = activeStride * (1 - smooth((room - 0.035) / 0.45))
      const depth = pivot * clamp(from.y - ankle.y, 0, 0.83 * size)
      ankle.addScaledVector(fwd, uphill * depth)
      ankle.addScaledVector(left, 0.07 * cross * depth)
      const load = (1 - air) * (1 - smooth((room - 0.014) / 0.165))
      // Fit pitch and roll before computing the world-space heel / ball /
      // toe lock. Applying tilt after locking creates slip on every tick.
      const radius = 0.105 * size
      const x = ankle.x + shift.x,
        z = ankle.z + shift.z
      const swing=treads?.swing?.(x,z,room,points[0].speed,shoe.swing,activeStride) ?? shoe.swing
      const a = height(x + radius, z, ground, 0.46 * size),
        b = height(x - radius, z, ground, 0.46 * size)
      const c = height(x, z + radius, ground, 0.46 * size),
        d = height(x, z - radius, ground, 0.46 * size)
      const gx = (a - b) / (2 * radius),
        gz = (c - d) / (2 * radius)
      const split = treads?.contains(x, z) || hypot(gx, gz) > 0.62 || abs(a + b - c - d) > 0.06 * size
      const k = ready ? 1 - exp(-dt * (load > 0.75 ? 52 : 23)) : 1
      shoe.gx += ((split ? 0 : gx) - shoe.gx) * k
      shoe.gz += ((split ? 0 : gz) - shoe.gz) * k
      const dx = shoe.gx * load,
        dz = shoe.gz * load
      tilt.set(-dz, 0, dx, 1 + sqrt(1 + dx * dx + dz * dz)).normalize()
      // Roll the trailing boot over its toe when there isn't enough
      // extension left to keep the whole heel down on an uphill stride.
      const step = scratch.subVectors(ankle, from).dot(fwd) / size
      const need =
        hypot(
          ankle.x - from.x,
          ankle.y - from.y + (a + b + c + d) / 4 - y - base,
          ankle.z - from.z,
        ) /
          size -
        leg.a -
        leg.b +
        0.012
      const roll =
        load *
        smooth(grade / 0.096) *
        max(0, tanh(need / 0.045)) *
        (0.23 * smooth((-step - 0.088) / 0.18) - 0.085 * smooth((step - 0.172) / 0.16))
      shoe.roll +=
        (roll - shoe.roll) * (ready ? 1 - exp(-dt * (abs(roll) > abs(shoe.roll) ? 38 : 24)) : 1)
      tilt.premultiply(turn.setFromAxisAngle(left, shoe.roll * (1 - air)))
      world.premultiply(tilt)
      let contact = null,
        best = Infinity
      for (const p of points) {
        p.delta.applyQuaternion(tilt)
        pt.copy(p.delta).add(ankle).add(shift)
        const h = soleHeight(pt, ground, size, swing, activeStride)
        const gap = pt.y - h
        if (gap < best) {
          best = gap
          contact = p
        }
      }
      active ||= abs(best - low) > 1e-5 || abs(dx) + abs(dz) > 1e-5 || shift.lengthSq() > 1e-11
      // The long walk passes a few millimetres off the ground before
      // heel strike. Let the shoe finish its arc before taking weight.
      const arriving = smooth((step + 0.12) / 0.28) * (1 - smooth((speed - 1.5) / 1.9))
      const movingHeel = arriving * smooth((contact.speed - 0.24) / 1.26)
      const lift = movingHeel * 0.014 * (1 - smooth((room - 0.018) / 0.045)) * load
      shoe.lift += (lift - shoe.lift) * (ready ? 1 - exp(-dt * 69) : 1)
      const contactGap = max(room, shoe.room)
      const hold = 1 - smooth((contactGap - 0.002) / 0.011)
      // As grade increases, a moving foot has a narrower interval
      // in which the same part of the sole is carrying weight.
      const sprint = smooth((speed - 4.1) / 2)
      const fast = 1 - smooth((contactGap - 0.006 + 0.001 * sprint) / (0.008 - 0.001 * sprint))
      const grip = hold + (fast - hold) * activeStride * smooth(grade / 0.1)
      const support = load * grip * (1 - movingHeel)
      if (ready && support > 0) {
        pt.copy(contact.prev).sub(contact.delta).sub(ankle)
        pt.y = 0
        if (pt.length() > 0.105 * size) pt.setLength(0.105 * size)
        shift.lerp(pt, support)
      }
      shift.multiplyScalar(exp(-dt * (1 - support) * 22))
      shoe.room = room
      active ||= shoe.lift > 1e-6 || shift.lengthSq() > 1e-11

      desired.copy(ankle).add(shift)
      let raise = -Infinity
      for (const p of points) {
        pt.copy(p.delta).add(desired)
        const h = soleHeight(pt, ground, size, swing, activeStride)
        raise = max(raise, h - pt.y)
      }
      // Preserve clearance in swing and the bend through toe-off. A foot
      // far from contact must never pull the pelvis down over a hollow.
      const follow = (1 - air) * (1 - smooth((room - 0.057) / 0.29))
      const gap = room * (1 - 0.72 * (1 - smooth((room - 0.001) / 0.009)) * leg.pressure)
      const adjust = (raise + (gap + shoe.lift) * size) * follow + base * (1 - follow)
      // A high swinging foot should recover its original bend instead
      // of following every undulation below it. Solve vertical reach
      // at the projected ankle and let the measured floor take priority.
      const carried = activeStride * smooth(room / 0.2) * 0.75
      const xLeg = desired.x - from.x,
        zLeg = desired.z - from.z
      const vertical = sqrt(max(0, reach2 - xLeg * xLeg - zLeg * zLeg))
      const natural = from.y + base - vertical - ankle.y
      const motion = adjust + (natural - adjust) * carried * smooth((vertical / size - 0.12) / 0.26)
      desired.y += max(raise > 0 ? raise * (1 - air) : raise, motion)
      if (treads) {
        // After the heel clears a sharp edge, release the remaining
        // support progressively. Never delay a lift up onto a step.
        const grade = treads.pitch(x,z,activeStride)
        if (ready && shoe.floor !== null && grade > 0) {
          const free = (.52+.48*activeStride) * (1 - .28 * grip)
          desired.y += grade * free * max(0,shoe.floor-desired.y) * exp(-dt*49)
        }
        shoe.floor = desired.y
      }
      const extent = (leg.a + leg.b - 0.004) * size
      const back = desired.z - from.z,
        side = desired.x - from.x
      const drop = sqrt(max(0.004, extent * extent - side * side - back * back))
      if (room < 0.14 && air < 0.9)
        ceiling = min(
          ceiling,
          desired.y + drop - from.y + 0.15 * size * smooth(room / 0.093) + air * 0.25 * size,
        )
    }
    const extra = max(0, base + 0.007 * size - ceiling)
    seat = max(
      seat * exp(-dt * 11),
      min(0.14 * size, extra - 0.007 * size * (1 - exp(-extra / (0.007 * size)))),
    )
    if (!active && seat < 1e-6) {
      for (const s of shoes) for (const p of s.points) p.prev.copy(s.ankle).add(p.delta)
      ready = true
      return
    }
    hip.position.y += (base - seat) / size
    // Small torso compensation, leaving the heading and root upright.
    const lean = incline * moving * (incline > 0 ? 0.36 : 0.19) * (1 - air)
    joints.Spine.rotateX(0.48 * lean).rotateZ(-0.078 * cross * (1 - air))
    joints.Spine1.rotateX(0.52 * lean).rotateZ(-0.061 * cross * (1 - air))
    joints.Neck.rotateX(-0.68 * lean).rotateZ(0.114 * cross * (1 - air))
    root.updateMatrixWorld(true)
    for (const shoe of shoes) {
      const { leg, desired, world, points } = shoe
      leg.target.copy(desired)
      legs.solve(leg, true)
      leg.foot.parent.getWorldQuaternion(inverse).invert()
      leg.foot.quaternion.copy(inverse).multiply(world).normalize()
      leg.foot.updateMatrixWorld(true)
      for (const p of points) p.prev.copy(p.offset).applyMatrix4(p.node.matrixWorld)
    }
    ready = true
  }
  return { restore, reset, apply }
}
