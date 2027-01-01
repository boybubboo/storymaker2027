// Motion Lab fits are sampled in the action frame. Each take is retimed by
// actual heel, toe and palm events in pipeline/actions/pack.py. Mirror in
// the bind frame, not by applying a negative scale to the rendered skin.
import { Quaternion, Vector3 } from 'three'
import { names, takes } from './take-data.js'

const Y = new Vector3(0, 1, 0)
const decoded = new Map()
const { min, max, abs, PI } = Math
const clamp = (t, a = 0, b = 1) => min(b, max(a, t))
const mix = (a, b, t) => a + (b - a) * t
const smooth = (a, b, t) => {
  const u = clamp((t - a) / (b - a))
  return u * u * (3 - 2 * u)
}
const relative = [
  'Hips',
  ...['Left', 'Right'].flatMap((side) =>
    ['Arm', 'ForeArm', 'Hand', 'UpLeg', 'Leg', 'Foot'].map((label) => side + label),
  ),
]
const other = (name) =>
  name.startsWith('Left')
    ? 'Right' + name.slice(4)
    : name.startsWith('Right')
      ? 'Left' + name.slice(5)
      : name
const joints = [...names, ...relative]
const mirrors = joints.map(other)
const stride = names.length * 4 + relative.length * 3
function unpack(data) {
  if (decoded.has(data)) return decoded.get(data)
  const bytes = Uint8Array.fromBase64
    ? Uint8Array.fromBase64(data.frames)
    : Uint8Array.from(atob(data.frames), (c) => c.charCodeAt(0))
  const reader = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  const values = new Float32Array(bytes.byteLength / 2)
  for (let i = 0; i < values.length; i++)
    values[i] = reader.getInt16(i * 2, true) / (i % stride < names.length * 4 ? 32767 : 10000)
  decoded.set(data, values)
  return values
}

// The reference viewer uses the same time correspondence as gameplay.
export function sourceSample(key, t) {
  const { times, source, lead } = takes[key]
  const u = clamp(t) * (times.length - 1)
  const i = min(times.length - 2, Math.floor(u))
  return { source, lead, frame: mix(times[i], times[i + 1], u - i) }
}
function sample(key, t, side = 1) {
  const take = takes[key],
    values = unpack(take)
  const u = clamp(t) * (take.times.length - 1)
  const i = min(take.times.length - 2, Math.floor(u)),
    local = u - i
  const flip = side * take.lead
  const keys = flip === 1 ? joints : mirrors
  let index = stride * i
  function get() {
    const k = index++
    return mix(values[k], values[k + stride], local)
  }
  const q = {},
    p = {}
  for (let j = 0; j < names.length; j++)
    q[keys[j]] = new Quaternion(get(), get() * flip, get() * flip, get()).normalize()
  for (let j = names.length; j < keys.length; j++)
    p[keys[j]] = new Vector3(get() * flip, get(), get())
  return { q, p }
}
function merge(a, b, w) {
  if (w <= 0) return a
  if (w >= 1) return b
  for (const key of names) a.q[key].slerp(b.q[key], w)
  for (const key of relative) a.p[key].lerp(b.p[key], w)
  return a
}
function turnBy(rec, angle) {
  const yaw = new Quaternion().setFromAxisAngle(Y, angle)
  for (const key of names) rec.q[key].premultiply(yaw)
  for (const key of relative) rec.p[key].applyQuaternion(yaw)
}
function choose(m) {
  const { kind, t, s, h, angle } = m
  if (kind === 'turn') {
    const wide = abs(angle) > 1.95
    const key = wide ? 'reverse' : 'turn'
    const reference = sample(key, t, s)
    const step = wide ? PI : PI * 0.5
    const progress = smooth(wide ? 0.105 : 0.197, wide ? 0.848 : 0.808, t)
    turnBy(reference, (angle - s * step) * progress)
    return reference
  }
  if (kind === 'vault') {
    const profile = sample(kind, t, s),
      front = sample('frontVault', t, s)
    // The front view carries the lateral tuck, lean and the path of the
    // free arm. Read forward travel and clearance in the profile camera.
    const hip = profile.p.Hips.clone()
    const weight =
      0.088 +
      0.746 * smooth(0.125, 0.312, t) * (1 - smooth(0.61, 0.923, t)) +
      0.422 * smooth(0.64, 0.89, t)
    const result = merge(profile, front, weight)
    result.p.Hips.copy(hip)
    return result
  }
  if (kind === 'climb')
    return merge(sample(kind, t, s), sample('highClimb', t, s), smooth(0.58, 1.035, h))
  if (kind === 'stepUp' || kind === 'stepDown') {
    const low = kind === 'stepUp' ? 'curbUp' : 'curbDown'
    return merge(sample(low, t, s), sample(kind, t, s), smooth(0.138, 0.49, h))
  }
  return sample(kind, t, s)
}
const limits = new Map()
function ends(key, s) {
  const id = key + s
  if (!limits.has(id)) limits.set(id, [sample(key, 0, s).p, sample(key, 1, s).p])
  return limits.get(id)
}
function reposition(f, m, ref) {
  const { kind, t, s, A, B, d } = m
  const back = kind === 'backstep'
  const [a, b] = ends(kind, s)
  const axis = back ? 'z' : 'x',
    i = back ? 2 : 0
  const hip = ref.p.Hips
  const body = clamp((hip[axis] - a.Hips[axis]) / (b.Hips[axis] - a.Hips[axis]), -0.09, 1.09)
  const amount = back ? -d : s * d
  const release = smooth(0, 0.12, t) * (1 - smooth(0.9, 1, t))
  const root = mix(f.root[i], amount * clamp(body), 0.86 * release)
  f.root[i] = root
  f.hips[i] = mix(f.hips[i], mix(A.p.Hips[axis], B.p.Hips[axis], body), 0.9 * release)
  const dip = clamp(hip.y - mix(a.Hips.y, b.Hips.y, t), -0.15, 0.021)
  f.hips[1] = mix(f.hips[1], mix(A.p.Hips.y, B.p.Hips.y, t) + dip, 0.89 * release)
  if (back) f.hips[0] = mix(f.hips[0], hip.x, 0.58 * release)
  for (const leg of [1, -1]) {
    const lead = leg === s
    const key = leg === 1 ? 'LeftFoot' : 'RightFoot'
    const foot = f.feet[leg],
      point = ref.p[key]
    const start = A.feet[leg].at,
      finish = B.feet[leg].at
    const delta = point[axis] + hip[axis] - a[key][axis] - a.Hips[axis]
    const span = b[key][axis] + b.Hips[axis] - a[key][axis] - a.Hips[axis]
    const progress = clamp(delta / span)
    const window =
      smooth(lead ? 0.087 : 0.455, lead ? 0.21 : 0.589, t) *
      (1 - smooth(lead ? 0.414 : 0.82, lead ? 0.518 : 0.917, t))
    foot.at[i] = mix(foot.at[i], mix(start[i], finish[i], progress), window * 0.78)
    foot.at[1] = mix(foot.at[1], clamp(point.y + hip.y, 0.015, 0.115), window * 0.68)
    foot.at[3] *= back ? 0.84 : 0.56
  }
}
export function fitAction(f, m) {
  const { t, s, kind, h, angle, style } = m
  const rec = choose(m),
    hip = rec.p.Hips
  const load = max(f.arms[1].grip ?? 0, f.arms[-1].grip ?? 0)
  const ease = f.enter * (1 - f.exit)
  rec.weight = 0.95
  rec.arms = 0.96
  rec.legs = 0.76
  if (kind === 'turn') {
    const amount = clamp(abs(angle) / (PI * 0.5))
    const ref = hip.clone().multiplyScalar(0.64 * amount)
    const w = ease * 0.79
    f.hips[0] = mix(f.hips[0], ref.x, w)
    f.hips[2] = mix(f.hips[2], ref.z, w)
    f.hips[1] = mix(f.hips[1], clamp(hip.y, 0.963, 1.014), w)
    rec.weight = 0.2 + 0.76 * amount
    rec.arms = 0.15 + 0.82 * amount
    rec.legs = 0.34 * amount
  } else if (kind === 'sidestep' || kind === 'backstep') {
    reposition(f, m, rec)
  } else if (kind === 'vault') {
    const support = smooth(0.145, 0.29, t) * (1 - smooth(0.548, 0.731, t))
    const y = hip.y + support * (h - 0.914)
    f.hips[1] = mix(f.hips[1], clamp(y, f.hips[1] - 0.073, f.hips[1] + 0.061), 0.72 * ease)
    f.hips[0] = mix(f.hips[0], s * (0.013 + 0.128 * support), 0.66 * ease)
    rec.weight = 0.87
    rec.legs = 0.214
    rec.pelvis = 0.685
    for (const r of [s, -s]) {
      const at = f.feet[r].at
      const sample = rec.p[r > 0 ? 'LeftFoot' : 'RightFoot']
      const arc = smooth(0.274, 0.418, t) * (1 - smooth(0.506, r === s ? 0.638 : 0.651, t))
      at[0] = mix(at[0], s * clamp(s * sample.x + 0.11, 0.275, 0.7), arc * 0.29)
      const raised = clamp(sample.y + hip.y + h - 0.91, h + 0.101, h + 0.314)
      at[1] = mix(at[1], raised, arc * 0.2)
    }
  } else if (kind === 'climb') {
    const mixHigh = smooth(0.58, 1.035, h)
    const extra = (h - mix(0.674, 1.17, mixHigh)) * smooth(0.255, 0.551, t)
    const cross = smooth(0.429, 0.577, t) * (1 - smooth(0.658, 0.765, t))
    f.hips[1] = mix(
      f.hips[1],
      clamp(hip.y + extra, f.hips[1] - 0.098, f.hips[1] + 0.075),
      ease * 0.72 * (1 - 0.94 * cross),
    )
    rec.pelvis = 0.89 - 0.57 * cross
    rec.trail = -s
    rec.rear = 0.48 * (1 - cross)
    f.hips[0] = mix(f.hips[0], clamp(hip.x, -0.11, 0.11), ease * 0.48)
    rec.legs = 0.52
    rec.weight = 0.89
  } else if (kind === 'drop') {
    const shift = h - 0.487
    const height = hip.y - 0.487 - shift * smooth(0.477, 0.673, t)
    f.hips[1] = mix(f.hips[1], clamp(height, f.hips[1] - 0.077, f.hips[1] + 0.067), ease * 0.84)
    f.hips[0] = mix(f.hips[0], hip.x, 0.46 * ease)
    // The take ends on two close contacts. Keep the swinging boot
    // extended below the hips and let the second boot catch it once
    // the heel has passed the lip, independent of the ledge height.
    const u = clamp((t - 0.282) / 0.401)
    const flight = 1.024 - (h + 0.09) * u * u + 0.055 * u * (1 - u)
    const air = smooth(0.277, 0.388, t) * (1 - smooth(0.618, 0.702, t))
    f.hips[1] = mix(f.hips[1], flight, air * 0.87)
    for (const sign of [s, -s]) {
      const front = sign === s
      const foot = f.feet[sign].at
      const strength = front
        ? smooth(0.22, 0.428, t) * (1 - smooth(0.583, 0.678, t))
        : smooth(0.412, 0.558, t) * (1 - smooth(0.649, 0.714, t))
      const source = rec.p[sign > 0 ? 'LeftFoot' : 'RightFoot']
      const forward = f.hips[2] + clamp(source.z, front ? 0.105 : -0.088, front ? 0.252 : 0.081)
      foot[2] = mix(foot[2], forward, strength * (front ? 0.77 : 0.836))
      const straight = f.hips[1] + clamp(source.y, -0.979, -0.909)
      const above = Math.max(-h + 0.006, straight)
      const edge = smooth(m.d + 0.1, m.d + 0.264, foot[2])
      foot[1] = mix(foot[1], above, strength * edge * (front ? 0.88 : 0.961))
      foot[3] *= 1 - strength * 0.741
    }
    rec.arms = 0.918
  } else {
    const up = kind === 'stepUp'
    const referenceHeight = mix(0.117, up ? 0.626 : 0.492, smooth(0.138, 0.49, h))
    const delta = (h - referenceHeight) * (up ? 1 : -1)
    const source =
      hip.y - (up ? 0 : referenceHeight) + delta * smooth(up ? 0.471 : 0.235, up ? 0.803 : 0.523, t)
    // Transfer the preload and recovery without crossing a planted leg.
    const cross = smooth(0.317, 0.451, t) * (1 - smooth(0.574, 0.686, t)) * smooth(0.301, 0.488, h)
    f.hips[1] = mix(
      f.hips[1],
      clamp(source, f.hips[1] - 0.064, f.hips[1] + 0.035),
      ease * 0.86 * (1 - cross),
    )
    rec.pelvis = 0.92 - 0.865 * cross
    rec.trail = -s
    rec.rear = 0.69 * (1 - cross)
    f.hips[0] = mix(f.hips[0], clamp(hip.x, -0.079, 0.079), ease * 0.51)
    rec.weight = 0.92
  }
  rec.guard = ['turn', 'stepUp', 'stepDown', 'sidestep', 'backstep'].includes(kind)
  rec.support = load
  rec.style = style
  f.capture = rec
}

// Phase follows the two feet of the live gait. A reversal during a crouch
// redraws the same physical stance, regardless of how long F has been down.
export function fitPosture(f, A, level, velocity, swing, movement, style) {
  const rising = smooth(0.03, 2.57, -velocity) * (1 - smooth(0.48, 0.976, level)) * 0.66
  const rest = merge(sample('lower', level, -1), sample('rise', 1 - level, -1), rising)
  const delta = A.p.LeftFoot.y - A.p.RightFoot.y
  const low = sample('low', 0.25 + 0.25 * swing, -1)
  const walk = smooth(0.128, 0.78, Math.hypot(movement, delta * 5.8))
  const rec = merge(rest, low, level * walk)
  rec.weight = 0.475
  rec.arms = 0.49
  rec.legs = 0.14
  rec.style = style
  rec.support = 0
  rec.crouch = true
  f.capture = rec
}
