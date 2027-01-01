// Deviations of individual strides from the rear-view fit. Keep a small
// independent state per actor. Rotations and timing follow the fitted
// steps. Contact phases are fixed. Angles use parent rest axes in degrees.
import { Quaternion, Vector3 } from 'three'
import { differences } from './stride-data.js'
const { floor, exp, max, min } = Math
const joints = differences.joints
const flip = (s) =>
  s.startsWith('Left') ? 'Right' + s.slice(4) : s.startsWith('Right') ? 'Left' + s.slice(5) : s
const mirror = joints.map((name) => joints.indexOf(flip(name)))
const translation = 3 * joints.length
const pelvis = translation - 3
const width = translation + 3
function decode({ data, start, count, rate, rhythm }) {
  const bytes = Uint8Array.fromBase64
    ? Uint8Array.fromBase64(data)
    : Uint8Array.from(atob(data), (c) => c.charCodeAt(0))
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  const v = new Float32Array(bytes.length / 2)
  for (let j = 0; j < v.length; j++) v[j] = view.getInt16(j * 2, true) / 1024
  return { v, start, n: count * rate, rate, rhythm }
}
const walking = decode(differences.Walk),
  running = decode(differences.Run)
const curve = (k) => (k === 'Walk' ? walking : k === 'Run' || k === 'Sprint' ? running : null)
const clamp = (x) => min(1, max(0, x))
function smooth(x) {
  x = clamp(x)
  return x * x * (3 - 2 * x)
}
function sample(out, gait, u, sign) {
  const fit = curve(gait)
  if (!fit) {
    out.fill(0)
    return
  }
  const { v, n, rate, start } = fit
  const t = (u - start) * rate
  const i = floor(t),
    f = t - i
  const ix = (k) => (((k % n) + n) % n) * width
  const a = ix(i - 1),
    b = ix(i),
    c = ix(i + 1),
    d = ix(i + 2)
  for (let j = 0; j <= joints.length; j++) {
    const xyz = j === joints.length
    const k = 3 * (sign === 1 || xyz ? j : mirror[j])
    for (let p = 0; p < 3; p++) {
      const o = k + p
      const h = v[a + o],
        q = v[b + o],
        r = v[c + o],
        s = v[d + o]
      out[3 * j + p] =
        ((p === 0) !== xyz ? 1 : sign) *
        (q + 0.5 * f * (r - h + f * (2 * h - 5 * q + 4 * r - s + f * (3 * (q - r) + s - h))))
    }
  }
  // The rear take has longer step times. At the quicker cadence scale the
  // vertical component before filtering, leaving the lateral load and
  // rotation intact. The near-straight sprint shin needs more clearance
  // in the final few frames before landing.
  if (gait === 'Run') out[translation + 1] *= 0.68
  if (gait === 'Sprint') out[translation + 1] *= 0.38
}
// The pose and the path use one clock. The zero-mean change in step
// duration keeps the same average speed over a recorded sequence.
export function stepRhythm(k, phase, index) {
  const fit = curve(k)
  if (!fit) return 1
  const { centre, durations } = fit.rhythm
  const n = durations.length
  const t = (((2 * (phase + index - centre)) % n) + n) % n
  const a = floor(t)
  const u = t - a
  const x = durations[(a + n - 1) % n]
  const y = durations[a % n]
  const z = durations[(a + 1) % n]
  const w = durations[(a + 2) % n]
  const change = y + 0.5 * u * (z - x + u * (2 * x - 5 * y + 4 * z - w + u * (3 * (y - z) + w - x)))
  return 1 / (1 + change)
}

export function strideVariation(rotate, legs, hips) {
  const pair = legs.pair
  const root = hips.parent
  const prev = new Quaternion(),
    undo = new Quaternion(),
    tmp = new Vector3()
  const movement = pair.map(() => ({ ankle: new Vector3(), free: 0 }))
  function transfer(strength, walk) {
    // Hips move in parent space. Preserve the unmodified ankle and shoe
    // orientation near support. The walk can straighten a loaded leg
    // fully. In a run the fitted knee has room and the pose needs to
    // continue through flight, even when the free shin straightens.
    if (
      !strength ||
      (value[translation] === 0 && value[translation + 1] === 0 && value[pelvis] === 0)
    )
      return
    root.updateMatrixWorld(true)
    let weight = 1
    for (let i = 0; i < 2; i++) {
      const leg = pair[i],
        m = movement[i]
      m.ankle.setFromMatrixPosition(leg.foot.matrixWorld)
      m.free = smooth((leg.low - 0.038) / 0.128)
      if (walk) {
        const span =
          m.ankle.distanceTo(tmp.setFromMatrixPosition(leg.hip.matrixWorld)) / root.scale.x
        const unlocked = smooth((leg.a + leg.b - span - 0.008) / 0.036)
        weight = min(weight, m.free + (1 - m.free) * unlocked)
      }
    }
    const w = weight * strength
    if (w < 0.0001) return
    prev.copy(hips.quaternion)
    rotate('Hips', value[pelvis] * w, value[pelvis + 1] * w, value[pelvis + 2] * w)
    hips.position.addScaledVector(tmp.fromArray(value, translation), 0.001 * w)
    undo.copy(hips.quaternion).invert().multiply(prev)
    for (const leg of pair) leg.hip.quaternion.premultiply(undo)
    hips.updateMatrixWorld(true)
    for (let i = 0; i < 2; i++) {
      const leg = pair[i],
        m = movement[i]
      if (m.free === 1) continue
      leg.target.copy(m.ankle).lerp(tmp.setFromMatrixPosition(leg.foot.matrixWorld), m.free)
      legs.solve(leg, false)
    }
  }
  const value = new Float32Array(width)
  const speed = new Float32Array(width)
  const target = new Float32Array(width)
  let influence = '',
    last = '',
    previous = 0,
    index = 0
  function clear() {
    influence = last = ''
    previous = index = 0
    value.fill(0)
    speed.fill(0)
  }
  // An obstacle interrupts the gait, but it should not restart the
  // sequence of recorded strides. A long mantle can span two cycles.
  // The action has already captured the visible offsets at its entry.
  function cross(plan) {
    const period = plan.gait === 'Walk' ? 1.333 : 0.646
    const cycles = Math.max(1, Math.round(plan.movieDuration / period))
    const next = (index + cycles) % 6
    clear()
    index = next
  }
  function apply(k, strength) {
    const walk = k === 'Walk'
    transfer(strength, walk)
    for (let j = 0; j < joints.length - 1; j++) {
      let w = strength
      // A boot only inherits the unaveraged swing when the whole sole
      // has cleared the support surface. No correction survives a plant.
      if (j >= 13) {
        if (!curve(k)) continue
        const leg = pair[j < 16 ? 0 : 1]
        w *= smooth((leg.low - 0.033) / (walk ? 0.089 : 0.159))
      }
      rotate(joints[j], value[3 * j] * w, value[3 * j + 1] * w, value[3 * j + 2] * w)
    }
  }
  function play(dt, k, phase, side, amount) {
    if (dt > 0) {
      if (last === k && phase < previous - 0.48) index = (index + 1) % 6
      last = k
      previous = phase
      const fit = curve(k)
      // Carry the departing gait's support rules while its measured
      // residual fades. Swapping rules on the first braking frame
      // produces a one-frame lurch in the pelvis and shoulders.
      if (fit) influence = k
      // Preview and live play use the same recorded phases. A short
      // critically damped filter carries the offset across interruptions.
      sample(
        target,
        k,
        index + phase + (fit ? 2 / (64 * (k === 'Walk' ? 1.33 : k === 'Run' ? 0.646 : 0.563)) : 0),
        side,
      )
      const omega = 64,
        decay = exp(-omega * dt)
      for (let i = 0; i < width; i++) {
        const delta = value[i] - target[i],
          v = speed[i] + omega * delta
        value[i] = target[i] + (delta + v * dt) * decay
        speed[i] = (speed[i] - omega * v * dt) * decay
      }
    }
    apply(influence, amount)
  }
  function review(k, phase, cycle, amount) {
    index = cycle
    previous = phase
    influence = last = k
    sample(value, k, cycle + phase, 1)
    apply(influence, amount)
  }
  return {
    clear,
    cross,
    play,
    rhythm: (key, phase) => stepRhythm(key, phase, index),
    review,
    snapshot: () => ({
      influence,
      last,
      previous,
      index,
      value: value.slice(),
      speed: speed.slice(),
    }),
    restore(s) {
      influence = s.influence
      last = s.last
      previous = s.previous
      index = s.index
      value.set(s.value)
      speed.set(s.speed)
    },
  }
}
