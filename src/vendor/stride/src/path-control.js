// A short look ahead in the measured path. Heading follows the foot
// carrying the runner. The spring carries momentum across a cancelled
// request without holding the new input until a crossfade completes.
const { sin, cos, atan2, exp, max, min, abs, hypot } = Math
const wrap = (x) => atan2(sin(x), cos(x))
const smooth = (x) => ((x = min(1, max(0, x))), x * x * (3 - 2 * x))

function position(clip, frame, axis) {
  const j = min(clip.travel.length - 2, Math.floor(frame))
  const v = clip.travel[j][axis]
  return v + (clip.travel[j + 1][axis] - v) * (frame - j)
}
export function pathControl(setting = 1) {
  let level = Number.isFinite(setting) ? min(1, max(0, setting)) : 1
  let heading = 0,
    rate = 0,
    intent = 0,
    amount = level
  function reset() {
    intent = rate = heading = 0
    amount = level
  }
  function begin(dir, moving, dt) {
    intent = moving ? dir : NaN
    amount += (level - amount) * -Math.expm1(-dt * 10)
  }
  // Projecting the entire outgoing rotation through a change of mind
  // locks the initial trajectory in even after a short directional tap.
  function projection(clip, yaw, side, dt, progress) {
    if (clip.kind !== 'Turn' || !Number.isFinite(intent)) return dt
    const remain = abs(wrap(intent - yaw - side * clip.heading.at(-1)))
    const braking = 1 - smooth((abs(progress) - 0.31) / 0.86)
    return dt * (1 - 0.83 * amount * braking * smooth((remain - 0.67) / 0.82))
  }
  // A running bend can use the current step. As speed builds, limit
  // curvature and give the planted shoe more authority than a free leg.
  function bend(target, maxRate, pace, load, style) {
    if (!target || !amount) return target
    const speed = smooth((pace - 0.85) / 3.75)
    const grip = 1 - 0.145 * speed * (1 - load)
    const limit =
      maxRate *
      grip *
      (0.87 - 0.065 * speed + 0.098 * smooth((pace - 5) / 1.89) - 0.085 * style.weight)
    const direct = max(-maxRate, min(maxRate, target))
    const weighted = limit * Math.tanh(target / limit)
    return direct + amount * (weighted - direct)
  }
  // Release the spin of an interrupted turn without freezing the swing.
  // A shoulder committed to a step can finish rotating while the planted
  // leg still gives the player a chance to steer the next one.
  function release(clip, yaw, side, angle) {
    if (clip.kind !== 'Turn' || !Number.isFinite(intent) || !amount) return 0
    const heading = side * clip.heading.at(-1)
    const residual = wrap(intent - yaw - angle)
    const spin = Math.sign(heading)
    const change = smooth((abs(wrap(intent - yaw - heading)) - 0.48) / 0.8)
    return amount * 0.88 * change * smooth((0.71 - spin * residual) / 0.85)
  }
  // The next heel will meet the ground after the blend has begun.
  // Choose its stance in the direction it will be travelling by then.
  function plant(current, next, yaw, predicted) {
    if (
      !amount ||
      !Number.isFinite(intent) ||
      current.kind !== 'Turn' ||
      current.exit !== 'Walk' ||
      next.key !== 'Walk'
    )
      return predicted
    const difference = wrap(intent - yaw - predicted)
    return predicted + amount * 0.44 * Math.tanh(1.6 * difference)
  }
  function update(dt, yaw, clip, clock, side, previous, velocity, pace, load, style) {
    const turn = clip.kind === 'Turn'
    const leaving = previous?.clip.kind === 'Turn'
    const aligned =
      Number.isFinite(intent) && clip.kind !== 'Air' && hypot(velocity.x, velocity.z) > 0.000005
    let aim = 0
    if (aligned && amount && (turn || leaving)) {
      const sprint = smooth((pace - 4.5) / 2.3)
      const angle = atan2(velocity.x, velocity.z)
      const error = wrap(intent - yaw - angle)
      let focus = 0
      if (turn) {
        const total = abs(clip.heading.at(-1))
        const horizon = min(clip.travel.length - 1, (clock + 0.122 + 0.03 * sprint) * clip.rate)
        const x = position(clip, horizon, 0) - position(clip, clock * clip.rate, 0)
        const z = position(clip, horizon, 1) - position(clip, clock * clip.rate, 1)
        const arc = hypot(x, z) > 0.00001 ? sin(atan2(side * x, z) - angle) : 0
        const direct = sin(error)
        const support = 0.83 + 0.17 * load
        const priority = 1 - smooth((total - 1.86) / 1.23)
        focus = (0.16 * direct + 0.195 * arc) * priority * support
        if (clip.entry === 'Idle') focus *= smooth(3 * pace)
        // Share a running quarter-turn across the approaching and
        // departing support. The recorded cut still owns its exit.
        if ((clip.entry === 'Sprint' || clip.entry === 'Run') && total < 1.82) {
          const end = side * clip.heading.at(-1)
          const desired = end * smooth((clock / clip.duration - 0.044) / 0.77)
          const warm = smooth((clock / clip.duration - 0.075) / 0.17)
          const share = 0.58 * warm * (1 - smooth((abs(wrap(intent - yaw - end)) - 0.41) / 0.68))
          focus += share * (wrap(desired - angle) + 0.067 * sin(error) - focus)
        }
      } else if (leaving) {
        const warmup = abs(previous.clip.heading.at(-1)) > 2 ? 0.157 : 0.33
        focus = warmup * sin(error)
      }
      const limit = 0.21 - 0.038 * sprint
      aim = limit * Math.tanh(focus / limit) * amount
    }
    const omega =
      (23.5 - 4.1 * smooth((pace - 4.5) / 2.3)) *
      (1 + 0.085 * style.response - 0.125 * style.weight)
    const decay = exp(-dt * omega),
      x = heading - aim,
      v = rate + omega * x
    const start = heading
    heading = aim + (x + v * dt) * decay
    rate = (rate - omega * v * dt) * decay
    if (!aim && abs(heading) + abs(rate) < 1e-7) heading = rate = 0
    return 0.5 * (start + heading)
  }
  return {
    reset,
    begin,
    plant,
    release,
    bend,
    projection,
    update,
    get turn() {
      return heading
    },
    get amount() {
      return amount
    },
    set value(v) {
      if (Number.isFinite(v)) level = min(1, max(0, v))
    },
    get value() {
      return level
    },
    snapshot: () => ({ heading, rate, intent, amount }),
    restore(v) {
      ;({ heading, rate, intent, amount } = v)
    },
  }
}
