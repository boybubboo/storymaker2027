// Follow travel, including its changing speed, independently from mouse
// orbit. A critically damped spring follows a linearly moving target, with
// a slower estimate of velocity to recover the lag at a steady pace.
function track(rate, horizontal) {
  let last, goal, value, velocity, pace
  return (dt, x, lead) => {
    if (last === undefined || !(dt > 0) || dt > 0.25 || Math.abs(x - last) > 2.8) {
      last = goal = value = x
      pace = velocity = 0
      return x
    }
    let next = x
    if (horizontal) {
      pace += ((x - last) / dt - pace) * -Math.expm1(-dt * 5.2)
      next += pace * (2 / rate + lead)
    }
    const v = (next - goal) / dt
    const lag = (2 * v) / rate
    const offset = value - goal + lag
    const slope = velocity - v + rate * offset
    const decay = Math.exp(-rate * dt)
    value = next - lag + (offset + dt * slope) * decay
    velocity = v + (velocity - v - rate * dt * slope) * decay
    goal = next
    last = x
    return value
  }
}

// Aim along the change of support. Looking a little way down a ledge
// keeps the landing visible. Let the body fall and compress inside that
// view instead of moving the camera with every vertical impulse.
function excess(x) {
  return x <= 0 ? 0 : x >= 0.09 ? x - 0.045 : (x * x) / 0.18
}

export function chaseHeight(actor) {
  let floor = actor.position.y
  const a = actor.action
  const p = a?.plan
  if (p?.game && p.height && p.landing.y !== p.origin.y) {
    const delta = p.landing.y - p.origin.y
    const t = Math.max(0, Math.min(1, (a.takeProgress - (delta < 0 ? 0.085 : 0.15)) / 0.69))
    const ahead = p.origin.y + delta * t * t * (3 - 2 * t)
    floor += 0.64 * (ahead - floor)
  }
  // No vertical camera oscillation in an ordinary stride.
  const hips = actor.byName.Hips.position.y
  const lift =
    a || actor.clip.kind === 'Air' ? 0.34 * excess(hips - 1.04) - 0.22 * excess(0.93 - hips) : 0
  const room = (actor.frameScale ?? actor.scale) - actor.scale
  return floor + (0.936 - 0.21 * actor.crouch + lift) * actor.scale + 0.936 * room
}

// The signed fraction of half the view width occupied by the displacement
// of the character. Negative puts the player on the left. Move the camera
// and aim together so the movement basis and the lens stay unchanged.
export function shoulderFrame(initial = -0.24) {
  const ease = track(19, false)
  function checked(value) {
    if (!Number.isFinite(value)) throw new TypeError('Use a finite shoulderBias.')
    return Math.min(0.5, Math.max(-0.5, value))
  }
  let bias = checked(initial)
  function swap() {
    bias = bias ? -bias : 0.24
    return bias
  }
  function apply(aim, camera, actor, yaw, pitch, boom, dt) {
    const amount = ease(dt, bias)
    const aspect = camera.aspect || 1
    // Leave room on both sides of the full silhouette on narrow phones.
    const t = Math.max(0, Math.min(1, (aspect - 0.63) / 0.47))
    if (!t || !amount) return
    const c = Math.cos(yaw), s = Math.sin(yaw)
    const p = actor.position
    const depth =
      boom +
      ((p.x - aim.x) * s + (p.z - aim.z) * c) * Math.cos(pitch) -
      (chaseHeight(actor) - aim.y) * Math.sin(pitch)
    const halfWidth = Math.max(0, depth) * Math.tan(((camera.fov || 37) * Math.PI) / 360) *
      aspect / (camera.zoom || 1)
    const offset = halfWidth * amount * t * t * (3 - 2 * t)
    aim.x += c * offset
    aim.z -= s * offset
  }
  return {
    get bias() { return bias },
    set bias(value) { bias = checked(value) },
    swap,
    apply,
  }
}

export function chaseTarget() {
  const x = track(17.5, true),
    y = track(19.5, false),
    z = track(17.5, true)
  // Leave some space on the side where the player is heading. Use a
  // separate, slower spring so tapping a key cannot whip the view. Only
  // move the framing point. The yaw that maps input to the world is fixed.
  const acrossX = track(12.7, false),
    acrossZ = track(12.7, false)
  let px, pz
  return (out, dt, position, height, lead = 0.019, frame) => {
    out.set(x(dt, position.x, lead), y(dt, height, 0), z(dt, position.z, lead))
    const cut =
      !(dt > 0) ||
      dt > 0.25 ||
      px === undefined ||
      Math.hypot(position.x - px, position.z - pz) > 2.8
    px = position.x
    pz = position.z
    let ux = 0,
      uz = 0
    if (frame && !cut) {
      const { actor, command, yaw, width } = frame
      const dx = command?.x || 0,
        dz = command?.z || 0
      const travel = Math.hypot(dx, dz)
      if (travel > 0.15 && actor.handling > 0) {
        const c = Math.cos(yaw),
          s = Math.sin(yaw)
        const target = (c * dx - s * dz) / travel
        const body = Math.sin(actor.facing - yaw)
        const speed = Math.min(1, Math.max(0, actor.speed / (6.6 * actor.scale)))
        const cap = Math.min((0.108 + 0.243 * speed) * actor.scale, width * 0.069)
        const room = cap * actor.handling * (0.53 * target + 0.47 * body) * Math.min(1, speed * 7.9)
        ux = c * room
        uz = -s * room
      }
    }
    out.x += acrossX(cut ? 0 : dt, ux)
    out.z += acrossZ(cut ? 0 : dt, uz)
    return out
  }
}
