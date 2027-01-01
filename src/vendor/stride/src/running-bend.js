// Curved running uses the current stance. An authored cut, pivot or
// reversal has its own steps and still takes priority. All limits are
// evaluated in seconds and metres, regardless of animation playback rate.
const { abs, exp, max, sin, cos, sign, tanh, atan } = Math
const smooth = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t))
export function runningBend() {
  let press = 0,
    shorter = 0,
    lateral = 0,
    balance = 0,
    curvature = 0
  function reset() {
    press = shorter = lateral = balance = curvature = 0
  }
  function update(dt, goal, rate, speed, support, style, amount, planted = 0) {
    if (!(dt > 0)) return goal
    // Let a player make small corrections directly. As demand approaches
    // the available lateral acceleration, the same input describes a
    // wider arc at speed. An outside step can still load the turn harder.
    const run = smooth((speed - 2.34) / 1.95)
    const fast = smooth((speed - 4.74) / 2.46)
    const grip = (0.94 + 0.06 * support) * (1 - 0.083 * style.weight + 0.065 * style.response)
    const limit = (9.47 + 1.06 * fast) * grip
    const angular = limit / max(1, speed)
    const effort = abs(goal) / angular
    const moving = amount * run
    const edge = 0.62
    const soft = effort > edge ? edge + (1 - edge) * tanh((effort - edge) / (1 - edge)) : effort
    const next = goal + moving * (sign(goal) * soft * angular - goal)
    // Shorten the step on the way in, leave the clock turning over and
    // push out more gradually. Smooth both the braking and the release.
    const load = moving * smooth((effort - 0.39) / 1.03)
    const want = (0.139 + 0.074 * fast) * load
    press += (want - press) * (1 - exp(-dt * (want > press ? 21 : 9)))
    shorter += (press - shorter) * (1 - exp(-dt * 16))
    if (shorter < 0.00001 && !want) shorter = press = 0
    // Place the mass inside the line described by the feet. The hips
    // follow the intended exit before the stance leg has fully unloaded.
    const force = moving * speed * (0.59 * next + 0.41 * rate)
    const inverseRadius = force / max(1, speed * speed)
    curvature += (inverseRadius - curvature) * (1 - exp(-dt * 27))
    if (!inverseRadius && abs(curvature) < 0.00001) curvature = 0
    const lean = planted || atan(force / 9.81)
    lateral += (lean - lateral) * (1 - exp(-dt * 14))
    balance += (lateral - balance) * (1 - exp(-dt * 13))
    if (!lean && abs(lateral) + abs(balance) < 0.00001) lateral = balance = 0
    return next
  }
  // A captured cut contains its own braking stride. Let its foot take
  // the load. Keep the first step and the outgoing cadence unchanged.
  function plant(clip, clock, side, amount) {
    if (clip.kind !== 'Turn' || (clip.entry !== 'Sprint' && clip.entry !== 'Run')) return 0
    const goal = clip.heading.at(-1)
    const p = clock / clip.duration
    const window = smooth((p - 0.025) / 0.24) * smooth((0.78 - p) / 0.32)
    return side * sign(goal) * window * amount * (1 - smooth((abs(goal) - 1.66) / 1.21))
  }
  function settle(rate, clip, clock, tempo, amount) {
    const weight = abs(plant(clip, clock, 1, amount))
    if (!weight) return rate
    const maxRate = clip.entry === 'Sprint' ? 0.935 : 1.02
    const over = max(0, tempo * rate - maxRate)
    return rate - (weight * (over - 0.045 * tanh(over / 0.045))) / tempo
  }
  function load(hip, heading) {
    if (!(shorter || balance)) return
    const shift = 0.092 * balance
    hip.position.x += shift * cos(heading)
    hip.position.z -= shift * sin(heading)
    hip.position.y -= 0.024 * balance * balance + 0.045 * shorter
  }
  return {
    update,
    reset,
    load,
    plant,
    settle,
    get curvature() {
      return curvature
    },
    get shorten() {
      return shorter
    },
    get roll() {
      return -0.324 * balance
    },
    get gaze() {
      return 0.25 * lateral
    },
    snapshot: () => ({ press, shorter, lateral, balance, curvature }),
    restore(v) {
      ;({ press, shorter, lateral, balance, curvature } = v)
    },
  }
}
