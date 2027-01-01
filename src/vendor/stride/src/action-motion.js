// Original blocking in the space of the obstacle. +Z approaches the lip,
// +X is anatomical left. Foot targets are points under the ankles, so the
// heel can roll up without changing the height of the contact surface.
import { Vector3, Quaternion } from 'three'
import { fitAction } from './performance.js'
const { PI, sin, cos, min, max, abs, sqrt } = Math
const rad = PI / 180
const Y = new Vector3(0, 1, 0)
const V = (...v) => new Vector3(...v)
const mix = (a, b, t) => a + (b - a) * t
const clamp = (x) => min(1, max(0, x))
const ramp = (a, b, t) => clamp((t - a) / (b - a))
function ease(a, b, t) {
  const u = ramp(a, b, t)
  return u * u * (3 - 2 * u)
}
function bell(a, b, t) {
  return sin(PI * ramp(a, b, t)) ** 2
}
// Monotone Hermite segment. Hold a contact between equal keys, with zero
// velocity at the ends of the hold and no overshoot across the surface.
function curve(t, ...rows) {
  const last = rows.length - 1
  if (t <= rows[0][0]) return rows[0].slice(1)
  if (t >= rows[last][0]) return rows[last].slice(1)
  let i = 0
  while (t > rows[i + 1][0]) i++
  const a = rows[i],
    b = rows[i + 1]
  const dt = b[0] - a[0],
    u = (t - a[0]) / dt
  const out = []
  for (let k = 1; k < a.length; k++) {
    function slope(j) {
      if (j === 0 || j === last) return 0
      const l = rows[j - 1],
        m = rows[j],
        r = rows[j + 1]
      const h = (m[k] - l[k]) / (m[0] - l[0]),
        n = (r[k] - m[k]) / (r[0] - m[0])
      return h * n > 0 ? (2 * h * n) / (h + n) : 0
    }
    out.push(
      mix(a[k], b[k], u * u * (3 - 2 * u)) +
        dt * u * (1 - u) * ((1 - u) * slope(i) - u * slope(i + 1)),
    )
  }
  return out
}
const key = (t, at) => [t, ...at, 0, 0, 0]
const shoe = (at, enter, exit = 0, load = 0, options = {}) => ({
  at,
  enter,
  exit,
  load,
  ...options,
})
const hand = (s, x, y, z, opts = {}) => ({ offset: [s * x, y, z], ...opts })
const signs = [1, -1]

function turn(f, m) {
  const { t, s, angle, A, B, style } = m
  const wide = abs(angle) > 1.95,
    energy = min(1, abs(angle) / 1.54)
  const progress = ease(0.064, 0.91, t)
  const heading = angle * progress
  const sway = wide
    ? curve(t, [0, 0], [0.125, -1], [0.347, 0.88], [0.538, -0.95], [0.749, 1], [1, 0])[0]
    : curve(t, [0, 0], [0.176, -1], [0.56, 0.95], [1, 0])[0]
  const push = (0.044 + 0.011 * style.weight) * energy * sway * s
  const bow = (0.042 + 0.011 * style.weight) * energy
  const sink = wide
    ? 0.28 * bell(0, 0.99, t) + 0.68 * bell(0.015, 0.49, t) + 0.7 * bell(0.46, 0.965, t)
    : 0.34 * bell(0.01, 0.95, t) + 0.7 * bell(0.01, 0.53, t) + 0.52 * bell(0.46, 0.96, t)
  const a = V(push, -bow * sink, 0.022 * energy * sin(PI * t)).applyAxisAngle(Y, heading)
  const idle = A.p.Hips.clone().lerp(B.p.Hips, progress)
  f.root = [0, 0, 0]
  f.heading = heading
  f.hips = a.add(idle).toArray()
  const lead = angle / rad
  f.pose = [
    5 + 4.5 * energy,
    -push * 46,
    lead * (ease(0.113, 0.942, t) - progress),
    lead * (ease(0.023, 0.812, t) - progress),
    -1.6 + 1.2 * sin(5 * t),
    lead * (ease(0.005, 0.655, t) - progress),
  ]
  f.enter = ease(0, 0.21, t)
  f.exit = ease(0.73, 1, t)
  for (const r of signs) {
    const inside = s === r
    const spans = wide
      ? inside
        ? [
            [0.07, 0.338],
            [0.491, 0.745],
          ]
        : [
            [0.309, 0.543],
            [0.7, 0.946],
          ]
      : inside
        ? [[0.1, 0.51]]
        : [[0.452, 0.902]]
    let q = 0,
      lift = 0,
      rock = 0
    for (const [i, j] of spans) {
      const u = ramp(i, j, t)
      q += ease(i, j, t) / spans.length
      lift += sin(u * PI) ** 2
      rock += sin(2 * PI * u) * sin(u * PI)
    }
    const start = V(...A.feet[r].at),
      end = V(...B.feet[r].at).applyAxisAngle(Y, -angle)
    const p = start.lerp(end, q)
    p.x += r * 0.034 * lift * energy
    p.z += 0.016 * lift
    p.y += (inside ? 0.073 : 0.064) * lift * (0.44 + 0.56 * energy) * (1 + 0.17 * style.footfall)
    const theta = angle * q
    p.applyAxisAngle(Y, theta)
    const foot = r > 0 ? 'LeftFoot' : 'RightFoot'
    const stop = new Quaternion().setFromAxisAngle(Y, -angle).multiply(B.q[foot])
    const rotation = new Quaternion()
      .setFromAxisAngle(Y, theta)
      .multiply(new Quaternion().setFromAxisAngle(V(1, 0, 0), 0.17 * rock))
      .multiply(A.q[foot].clone().slerp(stop, q))
    const pole = V(r * 0.145, 0.15, 1).applyAxisAngle(Y, mix(theta, heading, 0.27))
    f.feet[r] = shoe(p.toArray(), f.enter, f.exit, 1 - lift, { pole, rotation })
    const lag = s * r * energy * (0.088 * bell(0.03, 0.82, t) - 0.036 * bell(0.61, 1, t))
    f.arms[r] = hand(r, 0.073 + 0.028 * energy, 0.0 - 0.465 + 0.034 * energy, 0.066 + lag, {
      pole: [r * 0.24, -0.46, -1],
      enter: ease(0, 0.32, t),
      exit: ease(0.645, 1, t),
    })
  }
  f.phase = t < 0.19 ? 'Load' : t < 0.79 ? 'Pivot' : 'Settle'
}

function reposition(f, m) {
  const { t, s, d, A, B, style, kind } = m
  const back = kind === 'backstep'
  const power = d / (back ? 0.48 : 0.56)
  const p = ease(0.043, 0.915, t)
  const u = back ? 0 : s * d * p,
    v = back ? -d * p : 0
  const load = bell(0.012, 0.536, t),
    brake = bell(0.522, 0.983, t),
    sweep = bell(0.05, 0.92, t)
  const sway = s * (0.046 * brake - 0.036 * load)
  const hip = A.p.Hips.clone().lerp(B.p.Hips, p)
  hip.x += sway
  hip.y -=
    (0.062 + 0.018 * max(0, power - 1) + 0.012 * style.weight) *
    (load + 0.88 * brake + 0.43 * sweep) *
    power
  f.root = [u, 0, v]
  f.hips = hip.toArray()
  f.pose = [
    6 + (back ? 11 : 7) * sweep,
    back ? sway * 60 : s * (-6 * load + 5 * brake),
    s * (back ? 12 : 5) * sweep,
    -s * (back ? 8 : 5) * sweep,
    1.5,
    s * (back ? 0 : 13) * sweep,
  ]
  f.enter = ease(0, 0.217, t)
  f.exit = ease(0.71, 1, t)
  for (const r of signs) {
    const first = r === s
    const a = first ? 0.087 : 0.455,
      b = first ? 0.518 : 0.917
    const k = ease(a, b, t),
      lift = bell(a, b, t)
    const point = V(...A.feet[r].at).lerp(V(...B.feet[r].at), k)
    point.y += lift * (first ? 0.105 : 0.079) * (0.62 + 0.38 * power)
    point.z += lift * (back ? 0.016 : 0.046)
    point.x += lift * r * (back ? 0.032 : 0.016)
    const pitch = lift * (first ? -5 : 12)
    f.feet[r] = shoe(
      [...point.toArray(), pitch, r * (7 + lift * 7), 0],
      ease(a, a + 0.14, t),
      ease(b - 0.14, b, t),
      1 - lift,
    )
    const swing = (first ? 1 : -1) * sweep
    f.arms[r] = hand(
      r,
      0.084 + (first ? 0.04 : 0.094) * sweep,
      -0.448 + 0.07 * sweep,
      0.083 + swing * (back ? 0.2 : 0.128),
      { pole: [r * 0.43, -0.32, -1] },
    )
  }
  f.phase = t < 0.16 ? 'Load' : t < 0.57 ? 'Step' : 'Recover'
}

// The lead leg meets the destination, then the body passes over it. The
// second boot has its own toe-off and clearance around the near corner.
function step(f, m) {
  const { t, s, d, h, A, B, kind, carry: r } = m
  const up = kind === 'stepUp',
    H = up ? h : -h
  const L = A.feet[s].at,
    R = A.feet[-s].at
  const endL = B.feet[s].at,
    endR = B.feet[-s].at
  const land = up ? 0.456 : 0.518
  const move = ease(0.03, 0.974, t),
    shift = curve(
      t,
      [0, 0],
      [0.205, -0.062],
      [0.42, -0.036],
      [0.65, 0.064],
      [0.806, 0.049],
      [1, 0],
    )[0]
  let [z, y, bend] = up
    ? curve(
        t,
        [0, 0, A.p.Hips.y, 5],
        [0.19, approach(m), 0.956, 15],
        [0.417, d - 0.135 + 0.064 * r, 0.89 + 0.215 * h, 26 + h * 12],
        [0.558, d + 0.022 + 0.066 * r, 0.916 + 0.34 * h, 27 + 6 * h],
        [0.72, d + 0.245 + 0.066 * r, 0.99 + 0.82 * h, 16],
        [0.91, d + 0.393 + 0.112 * r, 1.003 + h, 6],
        [1, BZ(m), B.p.Hips.y, 4],
      )
    : curve(
        t,
        [0, 0, A.p.Hips.y, 5],
        [0.19, approach(m), 0.975, 11],
        [0.375, d - 0.038 + 0.056 * r, 0.94 - 0.415 * h - 0.022 * r, 15],
        [0.53, d + 0.164 + 0.045 * r, 0.899 - h - 0.031 * r, 17],
        [0.621, d + 0.253 + 0.035 * r, 0.873 - h, 20],
        [0.82, d + 0.412 + 0.086 * r, 0.982 - h, 9],
        [1, BZ(m), B.p.Hips.y, 4],
      )
  // A running stride reaches farther across the step. Travel over
  // the leading foot before extending its knee on the lower heights.
  if (up) z += 0.052 * r * (1 - ease(0.15, 0.31, h)) * bell(0.27, 0.635, t)
  f.root = [0, H * ease(up ? 0.394 : 0.25, up ? 0.846 : 0.627, t), z]
  f.hips = [
    mix(A.p.Hips.x, B.p.Hips.x, move) + s * shift,
    y,
    z + mix(A.p.Hips.z, B.p.Hips.z - BZ(m), move),
  ]
  const swing = curve(t, [0, 0], [0.316, 1], [0.5, 0.754], [0.804, -0.49], [1, 0])[0]
  f.pose = [bend, s * shift * 57, -s * swing * 9, s * swing * 9, up ? 6 : 13, -s * swing * 4]
  if (up) {
    f.feet[s] = shoe(
      curve(
        t,
        key(m.start ? 0.004 : 0.073, L),
        [
          0.219,
          s * 0.126,
          h * 0.68 + 0.081 + 0.029 * clamp((h - 0.311) / 0.189),
          d - 0.304,
          9,
          6 * s,
          0,
        ],
        [0.318, s * 0.134, h + 0.103, d - 0.086 + 0.038 * r, -5, 4 * s, 0],
        [0.391, s * 0.131, h + 0.073, d + 0.169 + 0.092 * r, -7, 5 * s, 0],
        key(land, endL),
      ),
      ease(0.07, 0.229, t),
      ease(0.327, land, t),
      ease(0, 0.065, 0.07 - t) + ease(land - 0.08, land, t),
    )
    const long = clamp((d - R[2] - 0.501) / 0.29)
    const push = 0.495 - 0.162 * long - 0.082 * r * (1 - long),
      toe = 0.312 - 0.237 * long - 0.073 * r * (1 - long)
    const roll = ease(toe, push, t)
    // Keep the trailing shin clear when taking a tall step close to the face.
    const tight = clamp((0.43 - d) / 0.1) * clamp((h - 0.37) / 0.13)
    if (m.start)
      f.hips[1] +=
        clamp((h - 0.364) / 0.136) * (0.039 * bell(0.28, 0.65, t) + 0.021 * bell(0.437, 0.662, t))
    f.hips[1] += 0.017 * tight * bell(0.337, 0.62, t)
    f.feet[-s] = shoe(
      curve(
        t,
        key(toe, R),
        [push, R[0], 0, R[2], 34 + 22 * long - 6 * tight, -4 * s, 0],
        [0.621 - 0.038 * long - 0.043 * r, -s * 0.147, h * 0.78 + 0.085, d - 0.255, 38, -6 * s, 0],
        [0.738 - 0.043 * r, -s * 0.146, h + 0.112, d - 0.009, 17, -6 * s, 0],
        [0.825 - 0.029 * r, -s * 0.14, h + 0.051, d + 0.253 + 0.079 * r, -2, -6 * s, 0],
        key(0.922, endR),
      ),
      ease(toe, push - 0.04, t),
      ease(0.769, 0.922, t),
      1 - ease(push - 0.024, push + 0.037, t) + ease(0.82, 0.922, t),
      {
        roll:
          (0.102 + 0.067 * long - 0.017 * tight) * roll * (1 - ease(push, 0.673 - 0.051 * long, t)),
      },
    )
  } else {
    f.feet[s] = shoe(
      curve(
        t,
        key(m.start ? 0.004 : 0.055, L),
        [0.235, s * 0.128, 0.085, d + 0.026 + 0.036 * r, -5, 4 * s, 0],
        [0.33, s * 0.132, 0.026, d + 0.203 + 0.057 * r, 4, 4 * s, 0],
        [0.455, s * 0.14, -0.767 * h, d + 0.362 + 0.095 * r, 4, 5 * s, 0],
        key(land, endL),
      ),
      ease(0.055, 0.224, t),
      ease(0.418, land, t),
      1 - ease(0.024, 0.103, t) + ease(land - 0.07, land, t),
    )
    f.feet[-s] = shoe(
      curve(
        t,
        key(0.359, R),
        [0.535, R[0], 0, R[2], 44, -6 * s, 0],
        [0.663, -s * 0.13, 0.044, d - 0.022, 40, -5 * s, 0],
        [0.748, -s * 0.135, 0.018, d + 0.156, 22, -6 * s, 0],
        [0.872, -s * 0.145, -0.846 * h, d + 0.384 + 0.102 * r, 3, -6 * s, 0],
        key(0.937, endR),
      ),
      ease(0.346, 0.512, t),
      ease(0.815, 0.937, t),
      1 - ease(0.518, 0.595, t) + ease(0.835, 0.937, t),
      { roll: 0.145 * ease(0.356, 0.546, t) * (1 - ease(0.558, 0.711, t)) },
    )
  }
  for (const r of signs) {
    const front = r === s ? -1 : 1
    f.arms[r] = hand(
      r,
      0.068 + (up ? 0.035 : 0.1) * bell(0.03, 0.928, t),
      -0.467 + 0.08 * abs(swing) + 0.026 * bell(0.14, 0.82, t),
      0.059 + 0.246 * front * swing,
      { pole: [r * 0.32, -0.3, -1] },
    )
  }
  f.phase = t < land ? 'Reach' : t < 0.745 ? 'Transfer' : 'Recover'
}

function descend(f, m) {
  const { t, d, h, s, A, B, style, carry: r } = m
  const L = A.feet[s].at,
    R = A.feet[-s].at
  const land = 0.683
  const H = -h
  const [z, y, tilt] = curve(
    t,
    [0, 0, A.p.Hips.y, 4],
    [0.154, approach(m), 0.922, 21],
    [0.269, d - 0.028 + 0.041 * r, 1.012, 16],
    [0.41, d + 0.184 + 0.085 * r, 1.012 - 0.125 * (h + 0.09), 11],
    [0.536, d + 0.385 + 0.135 * r, 1.012 - 0.426 * (h + 0.09), 12],
    [0.637, d + 0.562 + 0.175 * r, 1.012 - 0.79 * (h + 0.09), 16],
    [land, d + 0.64 + 0.184 * r, 0.922 + H, 24],
    [0.774, d + 0.757 + 0.192 * r, 0.759 + H - 0.026 * style.weight, 43],
    [0.863, d + 0.838 + 0.213 * r, 0.874 + H, 23],
    [1, d + 0.88 + 0.226 * r, B.p.Hips.y, 5],
  )
  const progress = ease(0, 1, t)
  const lift = bell(0.077, 0.53, t),
    hit = bell(0.64, 0.95, t)
  f.root = [0, H * ease(0.305, 0.767, t), z]
  f.hips = [mix(A.p.Hips.x, B.p.Hips.x, progress) - s * 0.037 * lift + s * 0.021 * hit, y, z]
  f.pose = [tilt, 2.5 * s * (lift - hit), -9 * s * lift, 8 * s * lift, 11 + 7 * lift, -s * 4 * lift]
  f.feet[s] = shoe(
    curve(
      t,
      key(m.start ? 0.004 : 0.079, L),
      [0.278, 0.102 * s, 0.114, d + 0.225 + 0.082 * r, -7, 5 * s, 0],
      [0.437, 0.106 * s, 0.105 - 0.08 * h, d + 0.477 + 0.126 * r, 3, 4 * s, 0],
      [0.572, 0.116 * s, 0.045 - 0.49 * h, d + 0.652 + 0.182 * r, 11, 5 * s, 0],
      [0.649, 0.124 * s, 0.02 - 0.85 * h, d + 0.798 + 0.213 * r, 8, 6 * s, 0],
      key(land, B.feet[s].at),
    ),
    ease(0.074, 0.24, t),
    ease(0.606, land + 0.037, t),
    1 - ease(0.04, 0.138, t) + ease(land - 0.04, land, t),
  )
  f.feet[-s] = shoe(
    curve(
      t,
      key(0.18, R),
      [0.276, R[0], 0, R[2], 37, -7 * s, 0],
      [0.421, -0.125 * s, 0.091, d - 0.006, 39, -7 * s, 0],
      [0.491, -0.122 * s, 0.059, d + 0.198, 34, -5 * s, 0],
      [0.628, -0.125 * s, 0.03 - 0.624 * h, d + 0.485 + 0.106 * r, 26, -7 * s, 0],
      [0.682, -0.149 * s, 0.021 - 0.955 * h, d + 0.739 + 0.179 * r, 6, -7 * s, 0],
      key(0.732, B.feet[-s].at),
    ),
    ease(0.17, 0.287, t),
    ease(0.654, 0.739, t),
    1 - ease(0.264, 0.317, t) + ease(0.673, 0.732, t),
    { roll: 0.122 * ease(0.17, 0.305, t) * (1 - ease(0.31, 0.455, t)) },
  )
  const spread = bell(0.091, 0.857, t)
  for (const r of signs) {
    const g = r * s
    const [x, y, z] = curve(
      t,
      [0, 0.081, -0.463, 0.074],
      [0.185, 0.121, -0.413, -0.16],
      [0.372, 0.232, -0.33, 0.019 - 0.159 * g],
      [0.545, 0.355, -0.19, 0.092 - 0.148 * g],
      [0.682, 0.239, -0.225, 0.214 - 0.109 * g],
      [0.782, 0.132, -0.318, 0.268],
      [0.909, 0.083, -0.463, -0.046],
      [1, 0.076, -0.46, 0.046],
    )
    f.arms[r] = hand(r, x, y, z, {
      pole: [r * (0.56 + 0.71 * spread), -0.55, -1],
      lift: 6 * spread,
      exit: ease(0.741, 0.995, t),
    })
  }
  f.enter = ease(0, 0.169, t)
  f.exit = ease(0.791, 1, t)
  f.phase = t < 0.285 ? 'Push' : t < land ? 'Fall' : t < 0.826 ? 'Absorb' : 'Recover'
}

// Draw the knees between the arms. The hands reach at slightly different
// times, share the load, then peel off separately as the planted foot drives.
function mantle(f, m) {
  const { t, d, h, s, A, B, style } = m
  const L = A.feet[s].at,
    R = A.feet[-s].at
  const rise = clamp((h - 0.52) / 0.5)
  const [x, y, z, lean, bank, twist] = curve(
    t,
    [0, A.p.Hips.x, A.p.Hips.y, 0, 4, 0, 0],
    [
      0.125,
      -0.019 * s,
      0.917 - 0.112 * (1 - rise),
      max(0.012, d - 0.513),
      32 + 14 * (1 - rise),
      -3,
      -4,
    ],
    [0.221, -0.052 * s, 0.824 - 0.182 * (1 - rise), d - 0.475, 53 + 12 * (1 - rise), -4, -6],
    [0.315, -0.067 * s, 0.857 - 0.194 * (1 - rise), d - 0.458, 62, 0, -5],
    [0.423, -0.061 * s, h + 0.257, d - 0.381, 74, 2, 3],
    [0.514, -0.012 * s, h + 0.374, d - 0.239, 82, 12, 6],
    [0.598, 0.04 * s, h + 0.518, d - 0.055, 65, 6, 8],
    [0.701, 0.083 * s, h + 0.666, d + 0.138, 44, 2, 4],
    [0.819, 0.064 * s, h + 0.892, d + 0.305, 26, -2, -3],
    [0.933, 0.012 * s, h + 0.994, d + 0.386, 12, -1, -2],
    [1, B.p.Hips.x, B.p.Hips.y, d + 0.39, 6, 0, 0],
  )
  f.root = [0, h * ease(0.29, 0.84, t), z]
  f.hips = [x, y, z]
  f.pose = [
    lean,
    s * bank * 0.67,
    -s * twist,
    s * twist * 0.84,
    4 + 16 * bell(0, 0.633, t),
    s * (-3 + 3 * bell(0.28, 0.7, t)),
  ]
  f.enter = ease(0, 0.185, t)
  f.exit = ease(0.827, 1, t)
  const lift = 0.046 * style.footfall
  const lead = curve(
    t,
    key(m.start ? 0.018 : 0.206, L),
    [0.305, s * 0.195, 0.086, d - 0.482, 22, 12 * s, 5 * s],
    [0.39, s * 0.305, h * 0.46, d - 0.408, 43, 21 * s, 15 * s],
    [0.439, s * 0.365, h - 0.067, d - 0.222, 31, 28 * s, 18 * s],
    [0.49, s * 0.361, h + 0.077 + lift * 0.4, d + 0.038, 12, 24 * s, 14 * s],
    [0.53, s * 0.281, h + 0.075, d + 0.198, 1, 13 * s, 7 * s],
    key(0.609, B.feet[s].at),
  )
  f.feet[s] = shoe(
    lead,
    ease(m.start ? 0.018 : 0.206, 0.32, t),
    ease(0.529, 0.609, t),
    (m.start ? 0 : 1 - ease(0.206, 0.283, t)) + ease(0.546, 0.609, t),
    { pole: V(s * (0.15 + 1.49 * bell(0.212, 0.8, t)), 0.17 + 0.22 * bell(0.29, 0.735, t), 1) },
  )
  const trailing = curve(
    t,
    key(0.256, R),
    [0.355, R[0], 0, R[2], 42, -6 * s, 0],
    [0.456, -s * 0.132, max(0.048, h - 0.687), d - 0.473, 59, -5 * s, 0],
    [0.567, -s * 0.14, h - 0.47, d - 0.417, 53, -5 * s, 0],
    [0.667, -s * 0.168, h - 0.216, d - 0.272, 43, -8 * s, 0],
    [0.737, -s * 0.176, h + 0.058, d - 0.115, 34, -6 * s, 0],
    [0.8, -s * 0.163, h + 0.13, d + 0.078, 17, -6 * s, 0],
    [0.867, -s * 0.145, h + 0.073, d + 0.254, 0, -6 * s, 0],
    key(0.932, B.feet[-s].at),
  )
  f.feet[-s] = shoe(
    trailing,
    ease(0.25, 0.348, t),
    ease(0.816, 0.932, t),
    1 - ease(0.349, 0.391, t) + ease(0.841, 0.936, t),
    {
      roll: 0.134 * ease(0.25, 0.358, t) * (1 - ease(0.361, 0.458, t)),
      pole: V(-0.18 * s, 0.1, 1),
    },
  )
  for (const r of signs) {
    const lead = r === s
    const timing = lead ? 0 : 0.027
    const grip =
      ease(0.025, 0.203 + timing, t) * (1 - ease(lead ? 0.432 : 0.608, lead ? 0.621 : 0.75, t))
    const width = (lead ? 0.119 : 0.298) + 0.01 * style.build
    const anchor = V(r * width, h + 0.049, d + (lead ? 0.131 : 0.143))
    const [u, v, w] = curve(
      t,
      [0, 0.069, -0.46, 0.075],
      [0.138, 0.105, -0.202, 0.212],
      [0.342, 0.156, -0.313, 0.131],
      [0.512, lead ? -0.111 : 0.13, lead ? -0.351 : -0.265, lead ? 0.265 : 0.023],
      [0.592, lead ? -0.143 : 0.139, lead ? -0.281 : -0.327, lead ? 0.377 : -0.016],
      [0.644, lead ? -0.046 : 0.159, lead ? -0.19 : -0.314, lead ? 0.408 : -0.095],
      [0.692, lead ? 0.043 : 0.166, lead ? -0.217 : -0.31, lead ? 0.342 : -0.128],
      [0.765, 0.103, -0.354, lead ? 0.228 : -0.151],
      [0.933, 0.088, -0.449, 0.064],
      [1, 0.066, -0.466, 0.075],
    )
    f.arms[r] = hand(r, u, v, w, {
      anchor,
      grip,
      // The lead hand peels inside the rising knee. The trailing
      // forearm tracks outside the thigh until the second foot settles.
      transfer: lead ? 1 - 0.78 * bell(0.401, 0.968, t) : 1 - 0.277 * bell(0.58, 0.982, t),
      peel: lead ? -0.032 * bell(0.463, 0.784, t) : 0.163 * bell(0.611, 0.974, t),
      drop: lead ? 0.112 * bell(0.495, 0.797, t) : 0,
      palmYaw: -r * 9,
      arc:
        (0.073 + 0.097 * clamp((h - 0.851) / 0.199)) * bell(0.029, 0.198 + timing, t) +
        (lead ? 0.069 : 0) * bell(0.567, 0.796, t) +
        (lead ? 0.034 * bell(0.448, 0.735, t) : 0.043 * bell(0.613, 0.776, t)),
      flat:
        ease(0.044, 0.134 + timing, t) * (1 - ease(lead ? 0.527 : 0.648, lead ? 0.662 : 0.769, t)),
      pole: [
        r * (0.415 + grip * 0.68 - (lead ? 0.94 * bell(0.457, 0.787, t) : 0)),
        -0.28 + grip * (lead ? 0.97 : 0.7),
        -1,
      ],
      lift: grip * 8,
      reach: grip * 12,
      enter: ease(0, 0.137, t),
    })
  }
  f.phase =
    t < 0.224 ? 'Reach' : t < 0.413 ? 'Pull' : t < 0.591 ? 'Plant' : t < 0.809 ? 'Press' : 'Recover'
}

// A lateral, one-palm vault. Sweep the free knee to the outside before
// bringing the other shoe over the top. The supporting hand stays on the
// same point in world space while the shoulder passes it.
function vault(f, m) {
  const { t, d, h, w, s, A, B, style } = m,
    far = d + w
  const L = A.feet[s].at,
    R = A.feet[-s].at
  const rise = clamp((h - 0.59) / 0.33),
    close = max(0, 0.84 - d)
  const [x, y, z, pitch, roll, twist] = curve(
    t,
    [0, A.p.Hips.x, A.p.Hips.y, 0, 4, 0, 0],
    [0.119, 0.011 * s, 0.886 - 0.026 * style.weight, d * 0.245 - 0.39 * close, 29, 11, 12],
    [0.195, 0.028 * s, 0.924 + 0.056 * rise, d * 0.419 - 0.535 * close, 40, 26, 16],
    [0.282, 0.069 * s, h + 0.274, d - 0.31, 40, 50, 12],
    [0.378, 0.128 * s, h + 0.439, d - 0.102, 25, 68, 4],
    [0.465, 0.151 * s, h + 0.503, d + 0.132, 16, 73, -9],
    [0.556, 0.132 * s, h + 0.47, far + 0.053, 14, 56, -16],
    [0.637, 0.079 * s, h + 0.332, far + 0.236, 18, 28, -11],
    [0.711, 0.027 * s, 0.909, far + 0.357 + 0.096 * m.carry, 26, 9, -6],
    [0.782, 0.034 * s, 0.839 - 0.025 * style.weight, far + 0.474 + 0.13 * m.carry, 34, 2, 1],
    [0.89, 0.004 * s, 0.95, far + 0.579 + 0.157 * m.carry, 14, -3, 6],
    [1, B.p.Hips.x, B.p.Hips.y, far + 0.62 + 0.175 * m.carry, 5, 0, 0],
  )
  f.root = [0, 0, z]
  f.hips = [x, y, z]
  f.pose = [
    pitch,
    s * roll,
    -s * twist,
    s * twist,
    8 + 14 * bell(0, 0.632, t),
    -s * 5 * bell(0.03, 0.744, t),
  ]
  f.enter = ease(0, 0.161, t)
  f.exit = ease(0.825, 1, t)
  const tight = clamp((0.751 - d) / 0.137) * (1 - ease(0.59, 0.762, h))
  const alpha = bell(0.15, 0.771, t)
  // Both takes come down on the side of the bracing palm. Keep the
  // outside knee high while the inside foot passes underneath it. In a
  // running exit that same foot takes the first stance of the next stride.
  const take = clamp((h - 0.59) / 0.33)
  const drive = m.carry
  const first = curve(
    t,
    key(m.start ? 0 : 0.048, L),
    [0.144, s * 0.155, 0.104, d * 0.235 - 0.44 * close, 12, 5 * s, 0],
    [0.242, s * 0.267, 0.162 + 0.091 * take, d - 0.55 + 0.27 * close, 27, 12 * s, 12 * s],
    [0.315, s * 0.431, h * 0.59, d - 0.432 + 0.23 * close, 35, 19 * s, 23 * s],
    [0.371, s * 0.596, h + 0.005, d - 0.263 + 0.11 * close, 22, 23 * s, 42 * s],
    [0.43, s * 0.765, h + 0.187, d + 0.019 + 0.15 * (w - 0.28), 1, 18 * s, 53 * s],
    [0.491, s * 0.772, h + 0.201, far + 0.071, -7, 13 * s, 52 * s],
    [0.555, s * 0.657, h + 0.082, far + 0.329, -5, 10 * s, 33 * s],
    [0.622, s * 0.471, 0.474 + 0.138 * take, far + 0.527 + 0.054 * drive, 7, 8 * s, 23 * s],
    [0.69, s * 0.269, 0.331 + 0.048 * take, far + 0.71 + 0.103 * drive, 13, 8 * s, 9 * s],
    [0.774, s * 0.149, 0.177, far + 0.821 + 0.155 * drive, 1, 7 * s, 3 * s],
    [0.848, s * 0.127, 0.075, far + 0.703 + 0.177 * drive, -7, 5 * s, 0],
    key(0.91, B.feet[s].at),
  )
  f.feet[s] = shoe(
    first,
    ease(m.start ? 0 : 0.041, 0.194, t),
    ease(0.777, 0.926, t),
    1 - ease(0.051, 0.093, t) + ease(0.832, 0.91, t),
    {
      pole: V(s * (0.134 + 0.98 * alpha), 0.12 + 0.74 * alpha, 1),
    },
  )
  const last = curve(
    t,
    key(0.125, R),
    [0.247, R[0], 0, R[2], 39, -5 * s, 0],
    [0.304, s * -0.019, 0.158 + 0.081 * take, d * 0.4 - 0.139 - 0.42 * close, 59, 0, 6 * s],
    [0.357, s * 0.131, h - 0.301, d - 0.434 + 0.062 * close, 54, 8 * s, 15 * s],
    [0.414, s * 0.317, h + 0.079, d - 0.172 + 0.051 * close, 37, 13 * s, 27 * s],
    [0.455, s * 0.438, h + 0.151, d + 0.099 + 0.48 * (w - 0.28), 22, 17 * s, 34 * s],
    [0.499, s * 0.472, h + 0.068, far + 0.131, 13, 10 * s, 31 * s],
    [0.543, s * 0.397, h - 0.117, far + 0.259, 16, 5 * s, 25 * s],
    [0.601, s * 0.182, h * 0.453 + 0.05 * take, far + 0.397 + 0.065 * drive, 14, 1 * s, 14 * s],
    [0.659, s * -0.026, 0.109 + 0.065 * take, far + 0.514 + 0.124 * drive, 5, -4 * s, 6 * s],
    key(0.716, B.feet[-s].at),
  )
  f.feet[-s] = shoe(
    last,
    ease(0.118, 0.24, t),
    ease(0.624, 0.732, t),
    1 - ease(0.246, 0.289, t) + ease(0.666, 0.716, t),
    {
      roll: 0.133 * ease(0.124, 0.24, t) * (1 - ease(0.24, 0.327, t)),
      pole: V(
        s *
          (-0.116 +
            0.645 * alpha +
            0.292 * bell(0.259, 0.424, t) +
            0.322 * tight * bell(0.136, 0.376, t)),
        0.085 + 0.099 * alpha,
        1,
      ),
    },
  )
  const contact = 0.059 + min(0.021, (w - 0.28) * 0.091)
  const anchor = V(-s * 0.285, h + 0.049, d + contact)
  const farReach = clamp((d - 0.88) / 0.28) * (1 - rise)
  const grip = ease(0.066 + 0.034 * farReach, 0.296, t) * (1 - ease(0.513, 0.689, t))
  const [u, v, r] = curve(
    t,
    [0, 0.081, -0.45, 0.091],
    [0.179, 0.038, -0.179, 0.4],
    [0.438, 0.17, -0.31, 0.136],
    [0.622, 0.2, -0.27, -0.264],
    [0.734, 0.135, -0.306, -0.159],
    [0.862, 0.078, -0.44, 0.174],
    [1, 0.068, -0.46, 0.06],
  )
  f.arms[-s] = hand(-s, u, v, r, {
    grip,
    anchor,
    arc:
      (0.068 + 0.076 * rise) * bell(0.05, 0.285, t) +
      0.069 * bell(0.523, 0.706, t) +
      0.11 * farReach * bell(0.14, 0.297, t),
    flat: ease(0.056, 0.212, t) * (1 - ease(0.57, 0.704, t)),
    pole: [-s * (0.34 + 0.77 * grip), -0.035, -1],
    palmYaw: -s * 15,
    lip: [far, h, ease(0.47, 0.621, t)],
    lift: grip * 6,
    reach: grip * 7,
  })
  const [a, b, c] = curve(
    t,
    [0, 0.084, -0.445, 0.08],
    [0.145, 0.204, -0.342, -0.156],
    [0.304, 0.365, -0.116, -0.252],
    [0.437, 0.392, 0.04, -0.183],
    [0.563, 0.393, 0.031, 0.112],
    [0.695, 0.226, -0.18, 0.318],
    [0.789, 0.121, -0.297, 0.307],
    [0.93, 0.082, -0.444, -0.04],
    [1, 0.071, -0.46, 0.076],
  )
  f.arms[s] = hand(s, a, b, c, {
    pole: [s * (0.28 - 0.49 * alpha), -0.26 + 0.495 * alpha, -1],
    lift: 8 * alpha,
  })
  f.phase =
    t < 0.21
      ? 'Drive'
      : t < 0.284
        ? 'Reach'
        : t < 0.478
          ? 'Support'
          : t < 0.716
            ? 'Clear'
            : t < 0.84
              ? 'Absorb'
              : 'Recover'
}

// Work from the continuous controls used by the gait layer. Keep the
// expression in the shoulders, free hand, gaze and centre of pressure.
// Supports have priority over style while a palm or sole is carrying weight.
function characterMotion(f, m) {
  const { t, style: v, kind, s } = m
  const travel = kind === 'vault' || kind === 'climb'
  const supported = travel ? max(f.arms[1].grip ?? 0, f.arms[-1].grip ?? 0) : 0
  const motion = bell(0, 1, t)
  const free = (1 - supported) * (travel ? 0.48 : 1)
  const weight = free * motion
  const counter = s * sin(t * 2 * PI) * weight
  f.pose[0] += weight * (3.8 * v.posture - 0.85 * v.confidence)
  f.pose[1] += counter * (2.5 * v.sway + 1.4 * v.bank)
  f.pose[2] -= counter * (2.7 * v.twist + 1.6 * v.swagger)
  f.pose[3] += counter * (4 * v.twist + 1.8 * v.swagger)
  f.pose[4] += motion * (1.4 * v.posture - 3.6 * v.confidence - 0.63 * v.energy)
  f.pose[5] += counter * (3.2 * v.fluidity + 1.48 * v.swagger)
  f.hips[0] += counter * (0.016 * v.sway + 0.007 * v.swagger)
  for (const r of signs) {
    const a = f.arms[r]
    if (a.anchor) continue
    const k = motion * (travel ? 0.55 : 1)
    const arm = a.offset
    arm[0] += r * k * (0.032 * v.carriage + 0.015 * v.stance + 0.018 * v.build)
    arm[1] += k * (0.032 * v.elbow + 0.018 * v.energy)
    arm[2] += k * (0.18 * (arm[2] - 0.073) * v.swing - 0.023 * v.confidence)
    a.lift = (a.lift ?? 0) + k * (1.4 * v.energy - 0.83 * v.fluidity)
    a.pole[0] += r * k * (0.12 * v.elbow + 0.14 * v.carriage)
  }
}

const actions = {
  turn,
  sidestep: reposition,
  backstep: reposition,
  stepUp: step,
  stepDown: step,
  drop: descend,
  climb: mantle,
  vault,
}
function BZ(m) {
  return m.d + (m.kind === 'stepUp' ? 0.43 + 0.126 * m.carry : 0.48 + 0.128 * m.carry)
}
function approach(m) {
  if (m.kind === 'stepUp') return mix(0.064 + max(0, m.d - 0.42) * 0.7, m.d * 0.39 - 0.007, m.carry)
  if (m.kind === 'stepDown') return mix(0.1, m.d * 0.45 + 0.015, m.carry)
  return mix(m.d * 0.39, m.d * 0.51 + 0.015, m.carry)
}
export function motionFrame(p, t, A, B, style) {
  const s = p.side === 'left' ? 1 : -1
  const m = {
    t,
    s,
    carry: p.carry,
    start: p.speed > 0.33,
    kind: p.kind,
    angle: p.angle,
    h: p.height / p.scale,
    d: p.distance / p.scale,
    w: p.depth / p.scale,
    A,
    B,
    style,
  }
  const f = { enter: ease(0, 0.199, t), exit: ease(0.812, 1, t), heading: 0, feet: {}, arms: {} }
  if (p.height) {
    // If the swing foot of the incoming run is still in the air, plant
    // it before pushing off. A distant vault includes one approach step.
    const stance = A.feet[-s],
      a = stance.at
    const extra = p.kind === 'vault' ? max(0, m.d - 0.924) : 0
    const stepIn = extra > 0.008 && p.speed < 0.75
    const pre = stepIn ? 0.146 : 0.102
    const move = stepIn || a[1] > 0.016
    const plant = move
      ? [
          mix(a[0], -0.107 * s, 0.72),
          0,
          min(
            m.d -
              (p.kind === 'climb'
                ? 0.302
                : p.kind === 'stepUp'
                  ? 0.275
                  : p.kind === 'vault'
                    ? 0.485
                    : 0.238),
            max(a[2] + 0.064, extra + 0.016),
          ),
        ]
      : a
    if (move) m.A = { ...A, feet: { ...A.feet, [-s]: { ...stance, at: plant } } }
    actions[p.kind](f, m)
    const support = f.feet[-s]
    if (move) {
      const u = ease(0, pre, t),
        height = (stepIn ? 0.055 : 0.021) * bell(0, pre, t)
      if (t < pre) {
        for (let i = 0; i < 3; i++) support.at[i] = mix(a[i], support.at[i], u)
        support.at[1] += height
      }
      support.enter = max(support.enter, u)
      support.load *= ease(pre * 0.4, pre, t)
    }
    if (m.start && t < 0.3) {
      const swing = f.feet[s],
        air = A.feet[s].at
      // The trailing foot of a run is travelling forward at entry.
      // Holding it still while the pelvis advances locks the knee.
      const rear = clamp((-air[2] - 0.135) / 0.23)
      const release = min(4.25, p.speed) * p.duration * t * max(0, 1 - t / 0.181) ** 2
      swing.at[2] += rear * release
      swing.at[1] += rear * release * 0.22
      if (p.kind !== 'climb') {
        swing.enter = max(swing.enter, ease(0, 0.19, t))
        swing.at[1] += (0.024 + 0.064 * clamp(-air[2] * 2)) * bell(0, 0.24, t)
        swing.load *= 1 - ease(0, 0.047, t)
      }
    }
    if (p.speed > 0.2 && t < 0.192) {
      // Preserve the incoming root velocity as the body loads. This avoids
      // a frame of zero forward speed when an action interrupts a run.
      const span =
        p.kind === 'vault' ? 0.119 : p.kind === 'climb' ? 0.125 : p.kind === 'drop' ? 0.154 : 0.19
      const dz =
        p.kind === 'vault'
          ? m.d * 0.245 - 0.39 * max(0, 0.84 - m.d)
          : p.kind === 'climb'
            ? max(0.012, m.d - 0.513)
            : approach(m)
      const coast = min(p.speed * p.duration, (2.38 * dz) / span) * t * max(0, 1 - t / span) ** 2
      f.hips[2] += coast
      f.root[2] += coast
    }
  } else actions[p.kind](f, m)
  fitAction(f, m)
  characterMotion(f, m)
  // Settle to the actual input poses. In particular the idle is asymmetric
  // and can already be breathing when the action starts.
  for (let i = 0; i < 3; i++) {
    const k = ['x', 'y', 'z'][i]
    if (p.height && p.speed > 0.2 && i === 2)
      f.hips[i] += (A.p.Hips.z - (f.hips[2] - f.root[2])) * (1 - ease(0, 0.15, t))
    else f.hips[i] += (A.p.Hips[k] - f.hips[i]) * (1 - ease(0, 0.079, t))
    f.hips[i] += (B.p.Hips[k] - f.hips[i]) * ease(0.945, 1, t)
  }
  return f
}
