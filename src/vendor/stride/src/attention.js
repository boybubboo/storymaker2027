// Anticipation and release belong to the controller. The recorded body
// supplies the support chain. A separate bracing pass lets the spine
// follow the gaze without pulling the hands off the obstacle.
import { Quaternion, Vector3 } from 'three'
import { braceMask, yawAroundUp } from './brace.js'
const { PI, exp, min, max, sin, cos, atan2, hypot } = Math
const rad = PI / 180
const ramp = (a, b, t) => {
  const u = max(0, min(1, (t - a) / (b - a)))
  return u * u * (3 - 2 * u)
}
const limit = (x, amount) => max(-amount, min(amount, x))
const windowAt = (t, a, b, c, d) => ramp(a, b, t) * ramp(d, c, t)

export function attention(rotate, bones, bind) {
  const restForward = new Vector3(0, 0, 1).applyQuaternion(bind.get(bones.Head).clone().invert())
  const normal = new Vector3(),
    axis = new Vector3(),
    q = new Quaternion(),
    parent = new Quaternion()
  let preparation = 0,
    gather = 0,
    rate = 0,
    look = 0,
    lead = 0,
    follow = 0
  let depth = 0,
    fall = 0
  // A cancelled request can reverse the gather before the shoe lifts.
  // Retain velocity through both the catch and the recovery.
  function lower(dt, value) {
    if (!value && Math.abs(depth) < 0.000001 && Math.abs(fall) < 0.0001) {
      depth = fall = 0
      return 0
    }
    const omega = 33
    const decay = exp(-dt * omega)
    const e = depth - value
    const next = fall + omega * e
    depth = value + (e + dt * next) * decay
    fall = (fall - dt * omega * next) * decay
    return depth
  }
  function reset() {
    depth = fall = 0
    preparation = gather = rate = look = lead = follow = 0
  }
  function drive(dt, direction) {
    look += (direction - look) * (1 - exp(-dt * 15))
    lead += (look - lead) * (1 - exp(-dt * 12))
    follow += (lead - follow) * (1 - exp(-dt * 8))
  }
  function approach(dt, amount, style, target = 0) {
    // A late press or a cancelled reach must not jerk an elbow.
    const omega = 31
    const decay = exp(-dt * omega)
    const error = gather - target
    const next = rate + error * omega
    gather = target + (error + dt * next) * decay
    rate = (rate - dt * omega * next) * decay
    drive(dt, 0)
    preparation += (amount - preparation) * (1 - exp(-dt * (amount > preparation ? 19 : 12)))
    const d = preparation * (1 + 0.29 * style.energy + 0.14 * style.weight)
    if (d < 0.0001 && gather < 0.0001) return
    // Let the clavicles move toward the work before the arm extends.
    rotate('Spine', 1.62 * d)
    rotate('Spine1', 1.18 * d)
    rotate('Spine2', 0.74 * d)
    rotate('Neck', -1.1 * d)
    rotate('Head', -1.6 * d)
    for (const side of ['Left', 'Right']) {
      const sign = side === 'Left' ? 1 : -1
      rotate(side + 'Shoulder', 0, -sign * 3.2 * d, -sign * 2.6 * d)
      rotate(side + 'Arm', -5.8 * d, 0, sign * 2.2 * d)
      rotate(side + 'ForeArm', 7.6 * d, 0, -sign * 1.6 * d)
      rotate(side + 'Hand', 3.2 * d, sign * 2.7 * d)
      if (gather > 0.0001) {
        // Read the elbow in actor space. Each clavicle may already be
        // following the turn or lifting in response to the last step.
        const arm = bones[side + 'Arm'],
          fore = bones[side + 'ForeArm']
        arm.getWorldQuaternion(parent)
        axis
          .copy(fore.position)
          .applyQuaternion(parent)
          .applyQuaternion(q.copy(bones.Hips.parent.quaternion).invert())
        const elevation = atan2(axis.z, -axis.y) / rad
        const reach = limit((33 - elevation) * 0.62, 59) * gather
        rotate(side + 'Arm', -reach, 0, sign * 1.1 * gather)
        rotate(side + 'ForeArm', 11 * gather)
        rotate(side + 'Hand', -8 * gather, sign * 2 * gather)
      }
    }
  }
  // Aim in the level approach frame. The head still has the roll, bounce,
  // and most of the yaw of the recorded pose. Split only the correction
  // between neck and skull, without altering either shoulder.
  function aim(actor, pitch, yaw, weight) {
    const head = bones.Head
    head.updateWorldMatrix(true, false)
    normal.copy(restForward).applyQuaternion(head.getWorldQuaternion(q))
    normal.applyQuaternion(parent.copy(actor.root.quaternion).invert())
    const actual = atan2(normal.x, normal.z)
    const turn = limit(atan2(sin(yaw - actual), cos(yaw - actual)), 0.54)
    const down = limit(pitch + atan2(normal.y, hypot(normal.x, normal.z)), 0.34)
    axis.set(down, turn, 0).applyQuaternion(actor.root.quaternion)
    const angle = axis.length()
    if (angle < 0.00001 || weight === 0) return
    axis.divideScalar(angle)
    for (const node of [bones.Neck, head]) {
      const w = node === head ? 0.59 : 0.41
      node.parent.getWorldQuaternion(parent).invert()
      q.setFromAxisAngle(axis, angle * w * weight)
      q.premultiply(parent).multiply(parent.invert())
      node.quaternion.premultiply(q).normalize()
    }
  }
  const turning = () => limit(lead * 0.68, 0.53)
  const leaning = () => -follow * 0.056
  function cross(actor, state, style, poseBend) {
    const p = state.plan
    if (!p.game || !p.height) return
    const time = state.elapsed * p.tempo
    const remaining = (state.duration - state.elapsed) * p.tempo
    const release = ramp(0.194, 0, remaining)
    const w = ramp(0, 0.179, time) * (1 - release)
    if (w <= 0 && release === 0) return
    const moving = ramp(0.22, 5.41, p.speed)
    const vault = p.kind === 'vault',
      climb = p.kind === 'climb',
      drop = p.kind === 'drop'
    const up = p.kind === 'stepUp',
      step = up || p.kind === 'stepDown'
    const sign = p.side === 'left' ? 1 : -1
    const u = state.frame / (p.rate * p.movieDuration * p.tempo)
    const engage = windowAt(u, 0.016, 0.226, 0.58, 0.9)
    const hit = windowAt(u, 0.54, 0.69, 0.79, 0.983)
    let occupied = 0
    for (const h of state.holds) occupied = max(occupied, h.weight)
    const open = 1 - ramp(0, 0.78, occupied)
    const forward = lead * ramp(0.36, 0.77, u)
    const effort = 1 + 0.24 * style.expression + 0.15 * style.fluidity
    const braced = p.take === 'speedVault' || p.take === 'mantle'
    const free = braced ? 1 - braceMask(state) : open
    const force = w * free * effort
    const recover = hit * (0.52 + 0.46 * moving)
    // Hand control passes between this free swing and the bracing
    // pass as the grip takes the load and releases it.
    const kinetic =
      force *
      ((drop ? (p.gait === 'Walk' ? 1.1 : 3.8) : up ? 3.3 : 2.4) * recover +
        (climb ? 2.3 : vault ? 1.8 : 2.5) * engage +
        1.4 * style.posture)
    const turn =
      force *
      ((braced ? 0 : follow * 9.4) + sign * (style.twist * 2.1 + (0.8 + style.swagger) * recover))
    const balance = force * sign * (step ? 2.65 : 1.1) * (engage - 1.64 * recover)
    rotate('Spine', 0.35 * kinetic, 0.19 * turn, 0.36 * balance)
    rotate('Spine1', 0.43 * kinetic, 0.46 * turn, 0.36 * balance)
    rotate('Spine2', 0.22 * kinetic, 0.35 * turn, 0.28 * balance)
    const pulse = windowAt(u, 0.15, 0.43, 0.52, 0.8)
    const unload = windowAt(u, 0.46, 0.64, 0.73, 0.94)
    for (const side of ['Left', 'Right']) {
      const s = side === 'Left' ? 1 : -1
      const free = side.toLowerCase() === p.side
      const grip = state.holds.find((h) => h.side === side.toLowerCase())
      const use = w * (1 - ramp(0, 0.71, grip?.weight ?? 0)) * effort
      if (!use) continue
      const trailing = free ? 1 : -1
      // A counterbalancing forearm stays loose. Follow the reach with a
      // softer wrist, then lead the next swing from the collarbone.
      const curl = vault
        ? free
          ? 15.5 * pulse
          : 10.1 * unload
        : climb
          ? (free ? 11.8 : 16) * unload
          : drop
            ? 6.8 * pulse
            : 3.3 * engage
      const sweep = (step ? 6.15 : 3.6) * (engage - recover) * trailing
      const width = (step ? 3.1 : 2.2) * (1 + 0.34 * trailing) * hit
      const leadArm = sign === s
      const arm = use * (0.46 + 0.54 * open)
      rotate(
        side + 'Shoulder',
        0,
        -s * (sweep * 0.58 + 1.6 * recover) * arm,
        s * (1.35 * engage - 2.23 * hit) * arm,
      )
      rotate(
        side + 'Arm',
        arm * (sweep + curl * 0.35),
        0,
        s * arm * (width + 2.1 * style.carriage + (leadArm && vault ? -4.2 * pulse : 0)),
      )
      rotate(
        side + 'ForeArm',
        -use * (curl + 2.65 * style.elbow + 0.9 * recover),
        s * arm * (4.9 * recover - 2.2 * engage),
      )
      rotate(
        side + 'Hand',
        use * (6.9 * unload - 5.7 * engage),
        s * use * (4.4 * recover + 3.8 * trailing * pulse),
        -s * arm * 4.6 * engage,
      )
    }
    const pitch = climb
      ? 14 + 26 * engage - 9 * unload
      : drop
        ? 16 + 13 * engage + 4 * hit
        : vault
          ? 16 + 9 * pulse
          : 11 + 8 * engage
    const attention = (vault ? sign * 2.9 * (engage - hit) : 0) * rad
    aim(
      actor,
      pitch * rad,
      attention + (braced ? 0 : 0.59 * forward),
      w * (step ? 0.45 : climb ? 0.66 : 0.59),
    )
    if (braced) {
      yawAroundUp(bones.Spine1, 9.4 * rad * follow * w * free)
      const watch = w * lead * (0.075 + 0.345 * ramp(0.14, 0.69, u))
      yawAroundUp(bones.Neck, watch * 0.53)
      yawAroundUp(bones.Head, watch * 0.47)
    }
    poseBend(turning() * release, leaning() * release)
    actor.root.updateMatrixWorld(true)
    for (const h of state.holds)
      bones[h.side === 'left' ? 'LeftHand' : 'RightHand'].getWorldPosition(h.position)
  }
  return {
    reset,
    approach,
    lower,
    drive,
    cross,
    get banking() {
      return follow
    },
    get turning() {
      return turning()
    },
    get leaning() {
      return leaning()
    },
    snapshot: () => [preparation, look, lead, follow, gather, rate, depth, fall],
    restore(s) {
      ;[preparation, look, lead, follow, gather, rate, depth, fall] = s
    },
  }
}
