// Preserve the blended ankle path instead of lifting the pelvis whenever
// quaternion interpolation straightens the knee. No edits to the source rig.
import { component, point } from './sampling.js'
import { Vector3, Quaternion, Matrix4 } from 'three'

export function legSupport(root, joints, markers, features) {
  const stride = features.length * 3
  const probes = markers.map(([name, xyz]) => ({
    node: joints[name],
    offset: new Vector3().fromArray(xyz),
  }))
  const legs = ['Left', 'Right'].map((name, i) => {
    const hip = joints[name + 'UpLeg'],
      knee = joints[name + 'Leg'],
      foot = joints[name + 'Foot']
    return {
      hip,
      forward: new Vector3(0, 0, 1).applyQuaternion(
        hip.getWorldQuaternion(new Quaternion()).invert(),
      ),
      knee,
      foot,
      feature: features.indexOf(name + 'Foot') * 3,
      probes: probes.slice(i * 3, i * 3 + 3),
      target: new Vector3(),
      a: knee.position.length(),
      b: foot.position.length(),
      low: 0,
      pressure: 0,
      arc: 0,
      unload: 0,
      last: [new Vector3(), new Vector3(), new Vector3()],
      shift: new Vector3(),
    }
  })
  const temp = new Vector3(),
    start = new Vector3(),
    mid = new Vector3(),
    end = new Vector3()
  const axis = new Vector3(),
    pole = new Vector3(),
    hint = new Vector3()
  const v = new Vector3(),
    w = new Vector3(),
    dir = new Vector3()
  const rotation = new Quaternion(),
    parent = new Quaternion(),
    ankle = new Quaternion()
  const axes = new Matrix4()
  function orientation(node) {
    return root.scale.x === 1 ? node.matrixWorld : axes.extractRotation(node.matrixWorld)
  }
  function worldSpin(bone, from, to) {
    parent.setFromRotationMatrix(orientation(bone.parent)).invert()
    v.copy(from).normalize().applyQuaternion(parent)
    w.copy(to).normalize().applyQuaternion(parent)
    bone.quaternion.premultiply(rotation.setFromUnitVectors(v, w)).normalize()
  }
  function solve(leg, styled, dynamic = false) {
    const { hip, knee, foot, target } = leg
    const scale = root.scale.x,
      a = leg.a * scale,
      b = leg.b * scale
    start.setFromMatrixPosition(hip.matrixWorld)
    mid.setFromMatrixPosition(knee.matrixWorld)
    end.setFromMatrixPosition(foot.matrixWorld)
    if ((!dynamic || Math.max(turn, transfer) < 0.0005) && end.distanceToSquared(target) < 1e-11)
      return
    // Preserve foot orientation and use the current knee as the pole.
    ankle.setFromRotationMatrix(orientation(foot))
    axis.subVectors(target, start)
    // Only spend part of the available knee bend on a foot lock. A hard
    // reach limit makes the inverse solution change too quickly at release.
    const length = Math.max(Math.abs(a - b) + 0.001, axis.length())
    // Move the reach limit in only as an offset becomes necessary. Tying
    // the band to the vector length keeps it smooth across the point
    // where a horizontal adjustment changes from lengthening to shortening.
    const anatomical = Number(styled)
    // When a pivot passes through full extension, the offset can
    // change sign in one tick. Retain compliance across that zero and
    // as the toe lifts. Secondary adjustments already have this bend.
    const offset = target.distanceTo(end) / scale
    // A second request can arrive while a plant is still off the new
    // stride line. Ease into the reach limit before the foot unloads.
    const carried = smooth(clamp((offset - 0.005) / 0.029)) * carry
    const soft = dynamic
      ? 0.014 * turn +
        0.017 * Math.max(transfer, turn) * smooth(clamp((leg.low + 0.023) / 0.052)) +
        0.013 * carried * (1 - turn)
      : 0
    const width =
      scale *
      ((0.021 - anatomical * (0.002 + 0.014 * leg.pressure)) * Math.tanh(offset / 0.032) + soft)
    const max = a + b - 0.075 * width
    const d =
      width < 1e-12
        ? Math.min(length, max)
        : length < max - width
          ? length
          : max - width * Math.exp((max - width - length) / width)
    axis.normalize()
    const base = 0.5 * (d + (a * a - b * b) / d)
    const height = Math.sqrt(Math.max(0, a * a - base * base))
    pole.subVectors(mid, start)
    dir.subVectors(end, start).normalize()
    pole.addScaledVector(dir, -pole.dot(dir))
    if (styled) {
      // At full extension the measured knee pole is singular. Transport
      // the anatomical forward vector with the actual thigh, then blend
      // toward it continuously before the plane becomes ill-conditioned.
      const align = hint
        .copy(leg.forward)
        .applyQuaternion(parent.setFromRotationMatrix(orientation(hip)))
      align.addScaledVector(dir, -align.dot(dir)).normalize()
      const radius = pole.length() / scale
      pole.addScaledVector(align, anatomical * 0.048 * scale * Math.exp((-radius * radius) / 0.004))
    }
    if (pole.lengthSq() < 1e-9) pole.set(0, 0, 1).applyQuaternion(root.quaternion)
    pole.addScaledVector(axis, -pole.dot(axis)).normalize()
    hint.copy(axis).multiplyScalar(base).addScaledVector(pole, height)
    worldSpin(hip, dir.subVectors(mid, start), hint)
    hip.updateMatrixWorld(true)
    mid.setFromMatrixPosition(knee.matrixWorld)
    end.setFromMatrixPosition(foot.matrixWorld)
    worldSpin(knee, dir.subVectors(end, mid), hint.copy(axis).multiplyScalar(d).add(start).sub(mid))
    knee.updateMatrixWorld(true)
    foot.quaternion.setFromRotationMatrix(orientation(knee)).invert().multiply(ankle).normalize()
    foot.updateMatrixWorld(true)
  }
  function record(c, i) {
    if (!c.clearance) {
      c.clearance = new Float32Array(c.travel.length * 2)
      c.pressure = new Float32Array(c.clearance.length)
      const n = c.travel.length
      for (const [side, start, end] of c.contacts) {
        const window = c.kind === 'Loop' ? [1 - n, 0, n - 1] : [0]
        for (const offset of window) {
          for (
            let f = Math.max(0, start + offset - 5);
            f <= Math.min(n - 1, end + offset + 5);
            f++
          ) {
            const t = Math.max(0, start + offset - f, f - end - offset)
            const k = f * 2 + (side === 'L' ? 0 : 1)
            c.pressure[k] = Math.max(c.pressure[k], smooth(1 - t / 6))
          }
        }
      }
    }
    for (let j = 0; j < 2; j++) {
      let low = Infinity
      for (const { node, offset } of legs[j].probes)
        low = Math.min(low, temp.copy(offset).applyMatrix4(node.matrixWorld).y)
      c.clearance[2 * i + j] = low
    }
  }
  let walking = 0,
    corner = 0,
    transfer = 0,
    carry = 0,
    turn = 0
  function layer(c, i, k, f, mirror, mix, rotation, longPlant, curve) {
    const turning = c.kind === 'Turn'
    const changing = turning || c.key === 'Ease' || c.key === 'Halt' || c.key === 'Launch'
    walking += (Number(c.key === 'Walk') - walking) * mix
    corner += (Number(turning) - corner) * mix
    transfer += (Number(changing) - transfer) * mix
    // Landing while braking or jumping keeps a planted toe behind a
    // much longer swing than a level step. Include interrupted layers.
    carry += (Number(c.kind === 'Air' || c.key === 'Ease') - carry) * mix
    const poses = c.pose[mirror < 0 ? 1 : 0]
    for (let j = 0; j < 2; j++) {
      const leg = legs[j]
      const ia = stride * i + leg.feature,
        ib = stride * k + leg.feature
      if (curve) point(temp, poses, leg.feature, stride, curve)
      else temp.fromArray(poses, ia).lerp(v.fromArray(poses, ib), f)
      if (rotation) temp.applyQuaternion(rotation)
      leg.target.lerp(temp, mix)
      const m = mirror < 0 ? 1 - j : j
      const planted = longPlant && c.key === 'Settle' && m === 1
      leg.planted = planted
      const h = planted
        ? 0
        : curve
          ? component(c.clearance, m, 2, curve)
          : c.clearance[i * 2 + m] * (1 - f) + c.clearance[k * 2 + m] * f
      leg.low += (h - leg.low) * mix
      const pressure = planted ? 1 : c.pressure[i * 2 + m] * (1 - f) + c.pressure[k * 2 + m] * f
      leg.pressure += (pressure - leg.pressure) * mix
      // Clear the floor through terminal swing. An early heel that
      // skims the ground reads like a sliding step even before loading.
      const tick = i + (k - i) * f
      let arc = 0,
        free = 0
      if (m === 0 && mix < 1 && turn && (c.key === 'Accelerate' || c.key === 'Decelerate')) {
        // Let the incoming heel complete its swing before loading. Both
        // pace changes use the same lead side, including when mirrored.
        arc = 0.108 * (1 - mix) * smooth(clamp((0.585 - mix) / 0.44)) * smooth(clamp(turn / 0.52))
      } else if (c.key === 'Walk' && turn && mix < 1) {
        // An incoming walking heel can be ahead of the pivot's contact.
        // Keep the heel swinging until the new leg is ready to accept load.
        const phase = (tick / (c.travel.length - 1) + m * 0.5) % 1
        // Measured heel lift and load windows in fractions of a stride.
        const freeHeel =
          smooth(clamp((phase - 27 / 128) / (12 / 128))) *
          smooth(clamp((66 / 128 - phase) / (11 / 128)))
        arc = 0.098 * (1 - mix) * smooth(clamp(turn / 0.45)) * freeHeel
      } else if (c.key === 'Launch' && m === 1 && mix < 1) {
        // While redirecting the first step, let a braking foot lift
        // through the swing instead of carrying its previous lock into
        // the next plant. An ordinary launch keeps its own contacts.
        const transfer = smooth(clamp((1 - mix) / 0.38))
        free =
          smooth(clamp((tick - 15) / 10)) * smooth(clamp((44 - tick) / 9)) * transfer * (2 - mix)
        arc = 0.033 * free
      } else if (c.key === 'Settle') {
        if (m === 0) arc = 0.014 * smooth(clamp((tick - 25) / 11)) * smooth(clamp((48 - tick) / 10))
        else if (!planted) {
          arc = 0.032 * smooth(clamp((tick - 51) / 11)) * smooth(clamp((76 - tick) / 14))
          free = smooth(clamp((tick - 52) / 10)) * smooth(clamp((75 - tick) / 6))
        }
      }
      leg.arc += mix * (arc - leg.arc)
      leg.unload += mix * (free - leg.unload)
    }
  }
  const previous = new Vector3(),
    next = new Vector3(),
    step = new Vector3()
  const smooth = (x) => x * x * (3 - 2 * x)
  const clamp = (x) => Math.max(0, Math.min(1, x))
  let live = false
  let ready = false,
    supportHeight = 0,
    supportSpeed = 0
  function reset() {
    ready = live = false
    supportHeight = supportSpeed = turn = 0
    loadCentre.set(0, 0, 0)
    loadSpeed.set(0, 0, 0)
    for (const leg of legs) {
      leg.shift.set(0, 0, 0)
      leg.pivotHold = 0
      leg.walkTwist = 0
      leg.pin = 0
      leg.planted = false
      leg.free = 0
      leg.gather = 0
      leg.lift = 0
    }
  }
  const gatherStarts = {
    // Toe-off, last supporting contact (L / R) on the original 96Hz clock.
    Halt: [
      [81, 102],
      [47, 81],
    ],
    Brake: [
      [52, 73],
      [18, 52],
    ],
    Settle: [
      [8, 48],
      [61, 75],
    ],
  }
  const forward = new Vector3()
  // Compress the last step while the foot is in the air. Once it
  // lands, the rest of the stride ends over that same patch of floor.
  function gather(dt, c, t, side, toRest, mix) {
    live = true
    const gait = c && gatherStarts[c.key]
    forward.set(0, 0, 1).applyQuaternion(root.quaternion)
    const f = t * 96
    let error = 0
    if (gait) {
      const index = Math.min(c.travel.length - 1, Math.floor(f))
      const after = Math.min(index + 1, c.travel.length - 1)
      const left =
        c.travel.at(-1)[1] -
        c.travel[index][1] -
        (c.travel[after][1] - c.travel[index][1]) * (f - index)
      const expected =
        toRest ??
        left *
          (1 -
            (c.key === 'Halt' ? 0.358 : c.key === 'Settle' ? 0.153 : 0.277) *
              smooth(clamp(left / 0.19)))
      error = Math.max(-0.34, Math.min(0.105, expected - left))
    }
    for (let j = 0; j < 2; j++) {
      const leg = legs[j]
      if (!gait) {
        leg.gather *= Math.exp(-dt * 14)
        if (Math.abs(leg.gather) < 0.0001) leg.gather = 0
        continue
      }
      const [start, land] = gait[side < 0 ? 1 - j : j]
      const w = smooth(clamp((f - start) / (land - start - 2)))
      leg.gather = w * error * mix
    }
  }
  const loadCentre = new Vector3(),
    loadSpeed = new Vector3(),
    centre = new Vector3()
  function turnShoe(leg, dt, bending, curvature) {
    const { target, foot } = leg
    // On a walk the step spans most of a change in direction. Counter
    // rotate through support, easing the heel free before the knee binds.
    if (bending || leg.walkTwist) {
      const planted =
        walking *
        smooth(clamp((leg.pressure - 0.12) / 0.7)) *
        smooth(clamp((0.035 - leg.low) / 0.03))
      const step = (leg.walkTwist - bending * dt * planted) * Math.exp(-13 * dt * (1 - planted))
      leg.walkTwist = Math.max(-0.85, Math.min(step, 0.85))
      if (Math.abs(leg.walkTwist) < 1e-5) leg.walkTwist = 0
    }
    if (curvature || leg.walkTwist) {
      const weight = 1 - smooth(clamp((leg.low - 0.055) / 0.28))
      const angle = Math.abs(leg.walkTwist)
      const lock =
        angle < 0.32
          ? leg.walkTwist
          : Math.sign(leg.walkTwist) * (0.32 + 0.36 * Math.tanh((angle - 0.32) / 0.36))
      // Lay each running step along the arc. The shoe points toward
      // the tangent at its ball, about 8 cm ahead of the ankle. Bend
      // the ankle path as well, with a shorter stride for the inside leg.
      const twist = lock + weight * 0.28 * Math.tanh((curvature * (target.z + 0.08)) / 0.28)
      const bend = weight * curvature * target.z
      target.z -= target.x * bend
      target.x += 0.5 * target.z * bend
      parent.setFromRotationMatrix(orientation(foot.parent)).invert()
      axis.set(0, 1, 0).applyQuaternion(parent)
      foot.quaternion.premultiply(rotation.setFromAxisAngle(axis, twist)).normalize()
      foot.updateMatrixWorld(true)
    }
  }
  function update(
    dt,
    blending,
    hold,
    speed,
    styled = false,
    rest = 0,
    compression = 0,
    bending = 0,
    curvature = 0,
  ) {
    // The hips recover as the player turns out. The loaded toe keeps
    // its contact until that particular shoe is free to move again.
    turn = live ? Math.max(corner, turn * Math.exp(-4 * dt)) : 0
    if (turn < 0.0001) turn = 0
    centre.set(0, 0, 0)
    let shares = 0
    const settle = smooth(clamp(rest / 0.6))
    const steering = smooth(clamp((Math.abs(bending) - 0.041) / 1.45))
    let drop = 0
    // Keep the same reach curve at exact sample times and between
    // them, including the frame where a retiring blend disappears.
    const active = blending || hold || styled || (live && Math.max(turn, transfer) > 0.0004)
    const scale = root.scale.x
    root.updateMatrixWorld(true)
    for (const leg of legs) {
      const { foot, probes, target, shift, last } = leg
      const correct = (leg.correct = active || !!leg.gather || shift.lengthSq() > 1e-10)
      if (bending || curvature || leg.walkTwist) turnShoe(leg, dt, bending, curvature)
      end.setFromMatrixPosition(foot.matrixWorld)
      const fast = smooth(clamp((speed - 5.09) / 1.51))
      // As the sole unloads, return to the animated knee angle. An
      // extended leg needs only millimeters of reach to change its bend.
      const flight = 1 - Math.exp(-(Math.max(0, leg.low) ** 2) / 0.123 ** 2)
      // Restore bend faster than position. Releasing both together
      // would drag a trailing heel forward as soon as the toe unloads.
      const residual = live
        ? Math.min(1, 1.5 * leg.pin) * (1 - Math.exp(-shift.lengthSq() / (0.084 * scale) ** 2))
        : 0
      const release = Math.max(fast, 0.33 * residual) * flight
      const unloadKnee = Math.max(fast, residual) * flight
      if (blending || styled || leg.planted) {
        target.multiplyScalar(scale).applyQuaternion(root.quaternion).add(root.position)
        let low = Infinity
        for (const p of probes)
          low = Math.min(low, temp.copy(p.offset).applyMatrix4(p.node.matrixWorld).y)
        // The lowest marker can switch from toe to heel in mid-air.
        // Interpolating a minimum across that switch can introduce a
        // corner in the knee curve. Use the fitted ankle for these tiny
        // differences. Retain full correction near the floor and when
        // blending two very different strides.
        const predicted = (low + target.y - end.y - root.position.y) / scale
        const miss = leg.low + (styled ? leg.lift : 0) - predicted
        const free = smooth(clamp((Math.min(leg.low, predicted) - 0.006) / 0.022))
        const contact =
          smooth(clamp((0.113 - leg.low) / 0.09)) * (1 - free * Math.exp(-((miss / 0.005) ** 2)))
        target.y += miss * scale * contact
      } else target.copy(end)
      if (live) target.y += leg.arc * scale
      if (leg.gather) target.addScaledVector(forward, leg.gather * scale)
      // Use the lowest and slowest part of the shoe. The heel, ball, and
      // toe can take over from one another without restarting the lock.
      let best = Infinity,
        level = Infinity
      for (let i = 0; i < probes.length; i++) {
        const p = probes[i]
        next.copy(p.offset).applyMatrix4(p.node.matrixWorld).sub(end).add(target)
        // Store the height relative to the actor. A changing base elevation
        // must not masquerade as a moving or lifted shoe.
        next.y -= root.position.y
        previous.copy(last[i])
        last[i].copy(next)
        const h = Math.max(next.y, previous.y)
        const score = h + Math.min(0.005, next.distanceTo(previous) * 0.32)
        if (score < best) {
          best = score
          level = h
          step.subVectors(next, previous).y = 0
        }
      }
      leg.pivotHold = live
        ? Math.max(
            steering,
            corner,
            smooth(clamp(corner / 0.157)) * (1 - smooth(clamp((speed - 1.56) / 0.76))),
            leg.pivotHold * Math.exp(-dt * (0.071 + 2 * (1 - leg.pressure))),
          )
        : 0
      if (leg.pivotHold < 0.0001) leg.pivotHold = 0
      if (!correct) {
        leg.correct = live && leg.arc > 0
        continue
      }
      const near = smooth(clamp((0.028 - level / scale) / 0.027))
      // A redirected stride can leave an old plant beyond full leg
      // extension. Ease pressure there before the heel lifts. Preserve
      // the lock if the leg can still reach the original patch of ground.
      const reachError = live
        ? start.setFromMatrixPosition(leg.hip.matrixWorld).sub(target).sub(shift).length() / scale -
          leg.a -
          leg.b
        : 0
      const pivot = live
        ? leg.pin *
          smooth(clamp((shift.length() / scale - 0.084) / 0.155)) *
          smooth(clamp((reachError + 0.012) / 0.045))
        : 0
      // A styled stride can come within millimetres of the ground
      // with the heel still moving forward. Let it finish the swing.
      const landing =
        styled && !hold && !blending && dt > 0
          ? Math.exp(-step.lengthSq() / ((0.26 + 0.095 * speed) * dt * scale) ** 2)
          : 1
      const load =
        near *
        smooth(clamp(leg.pressure / 0.82)) *
        (live ? 1 - leg.unload : 1) *
        (1 - 0.74 * pivot) *
        landing
      if (ready && load > 0) {
        shift.addScaledVector(step, -load)
      }
      if (load > 0.97) leg.free = 0
      else {
        leg.free = (leg.free || 0) + (1 - load) * dt
        const rate = Math.min(26, leg.free * 144) + (live ? leg.unload * 39 : 0) + 11 * pivot
        shift.multiplyScalar(Math.exp(-dt * rate * (1 - load)))
      }
      const amount = shift.length() / scale
      const over = Math.max(0, amount - 0.061)
      // Keep the same knee plane and reach tolerance after rest.
      // Release each foot's correction only when its own toe unloads.
      leg.pin = Math.max(settle, leg.pin * Math.exp(-dt * 6 * (1 - load)))
      if (leg.pin < 1e-5) leg.pin = 0
      const support = Math.max(leg.pin, leg.pivotHold)
      if (over > 0)
        target.y +=
          (1 - 0.75 * turn) * (1 - support) * scale * 0.047 * (1 - Math.exp(-(over * over) / 0.012))
      const reach = 0.061 + 0.212 * support
      const allowance = 0.092 + 0.095 * support
      const limit =
        amount > reach ? (reach + allowance * Math.tanh((amount - reach) / allowance)) / amount : 1
      target.addScaledVector(shift, limit * (1 - release))
      const balance = Math.max(turn, leg.pivotHold * 0.84)
      if (balance) {
        const contact = 1 - smooth(clamp((leg.low - 0.008) / 0.106))
        const share = contact * balance
        centre.addScaledVector(shift, share * limit * (1 - release))
        shares += share
      }
      if (fast && blending) {
        const adapt = smooth(clamp((leg.low - 0.018) / 0.15)) * fast
        target.lerp(end, adapt * 0.18)
      }
      if (unloadKnee && target.distanceToSquared(end) > 1e-10) {
        // Soften changes of radius as soon as the shoe leaves support.
        start.setFromMatrixPosition(leg.hip.matrixWorld)
        const radius = end.distanceTo(start)
        const desired = Math.max(0.00001, axis.subVectors(target, start).length())
        target.addScaledVector(axis, (radius / desired - 1) * unloadKnee * 0.86)
      }
      // A stop can leave the rear heel farther from the hip than
      // in the recorded idle. Share the last bit of reach between the
      // two legs instead of raising the ankle when that lock persists.
      if (support && load > 0) {
        start.setFromMatrixPosition(leg.hip.matrixWorld).sub(target)
        const reach = (leg.a + leg.b - 0.004) * scale
        const rise = Math.sqrt(Math.max(0.001, reach * reach - start.x ** 2 - start.z ** 2))
        const excess = Math.min(0.042 * scale, start.y - rise)
        const pin = smooth(clamp(shift.length() / (0.015 * scale)))
        if (excess > 0) drop = Math.max(drop, pin * load * excess * support)
      }
    }
    // Unloading the trailing toe can release a long contact in
    // one frame. The hip recovers over several frames. The shins
    // continue following both original ankle targets during recovery.
    if (dt > 0 && (drop || supportHeight)) {
      const omega = 34
      const decay = Math.exp(-dt * omega)
      const diff = supportHeight - drop
      const rate = supportSpeed + omega * diff
      supportHeight = drop + (diff + rate * dt) * decay
      supportSpeed = (supportSpeed - omega * rate * dt) * decay
      if (!drop && supportHeight < 0.00001) supportHeight = supportSpeed = 0
      drop = supportHeight
    }
    // Resolve the horizontal part of an overlong pivot through the
    // pelvis. Filter the correction in world space so the changing
    // heading cannot rotate the planted foot. A swinging foot follows
    // the pelvis progressively as it clears the floor.
    const balancing = shares > 0 || loadCentre.lengthSq() > 1e-11 || loadSpeed.lengthSq() > 1e-8
    if (balancing) {
      centre.multiplyScalar(0.67 / Math.max(1, shares))
      const gap = centre.length() / (scale * 0.082)
      if (gap) centre.multiplyScalar(Math.tanh(gap) / gap)
      const omega = 37
      const decay = Math.exp(-dt * omega)
      v.copy(loadCentre).sub(centre)
      w.copy(loadSpeed).addScaledVector(v, omega)
      loadCentre
        .copy(centre)
        .addScaledVector(v, decay)
        .addScaledVector(w, dt * decay)
      loadSpeed.addScaledVector(w, -omega * dt).multiplyScalar(decay)
      joints.Hips.position.addScaledVector(
        v.copy(loadCentre).applyQuaternion(rotation.copy(root.quaternion).invert()),
        1 / scale,
      )
      for (const leg of legs) {
        const free = smooth(clamp((leg.low - 0.052) / 0.227))
        leg.target.addScaledVector(loadCentre, free)
      }
    }
    // Take some of the push out of the last toe-off before the obstacle.
    // Leave a loaded sole in place. The recovering foot can follow the hip.
    if (compression > 0.000001) {
      drop += compression * scale
      for (const leg of legs) {
        const free = smooth(clamp((leg.low - 0.057) / 0.174))
        leg.target.y -= compression * scale * free * 0.73
      }
    }
    if (drop > 0 || balancing) {
      joints.Hips.position.y -= drop / scale
      joints.Hips.updateMatrixWorld(true)
    }
    for (const leg of legs) {
      if (leg.correct || drop > 0 || balancing) solve(leg, styled || leg.pin, live)
    }
    ready = true
  }
  // Continue the lateral lock of the last planted toe on a climb.
  // Normal pressure and release take over from the first moving frame.
  function pushOff(pins, styled) {
    for (let i = 0; i < 2; i++) {
      if (!pins[i]) continue
      const leg = legs[i]
      const probe = leg.probes.at(-1)
      next.copy(probe.offset).applyMatrix4(probe.node.matrixWorld)
      leg.shift
        .subVectors(pins[i], next)
        .setY(0)
        .clampLength(0, 0.064 * root.scale.x)
      next.set(0, 0, 1).applyQuaternion(root.quaternion)
      leg.shift.addScaledVector(next, -leg.shift.dot(next))
      leg.target.setFromMatrixPosition(leg.foot.matrixWorld).add(leg.shift)
      solve(leg, styled)
    }
  }
  return { record, layer, update, gather, reset, solve, pushOff, pair: legs }
}
