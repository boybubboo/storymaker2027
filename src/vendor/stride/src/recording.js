// Native clock playback of the solved films. No state-machine interpolation,
// new foot paths, or extra standing poses at either end of a performance.
import { Quaternion, Vector3 } from 'three'
import { shapeHands } from './hands.js'
import { fitGrip } from './brace.js'
import { bones, library } from './captures.js'
import { strong } from './pace-data.js'
import { pushFrom } from './action-pace.js'
import { fastVault } from './sprint-data.js'
import { closeFits } from './approach-data.js'
import { fits } from './course-fits.js'
import { travelData } from './travel-data.js'
const { min, max, abs, PI } = Math
const N = 3 + 4 * bones.length
export const recordingNames = Object.freeze(Object.keys(library))
export const travelNames = Object.freeze(Object.keys(travelData))
// Controller-independent versions of every course performance.
export function courseTakes() {
  const sides = ['left', 'right']
  return [
    ...travelNames.flatMap((take) => sides.map((side) => ({ take, side }))),
    ...sides.map((side) => ({ take: 'speedVault', side, incoming: 7, tempo: 1.061 })),
  ]
}
const Y = new Vector3(0, 1, 0)
const cache = new WeakMap()
const clamp = (x) => min(1, max(0, x))
const other = (k) =>
  k.startsWith('Left') ? 'Right' + k.slice(4) : k.startsWith('Right') ? 'Left' + k.slice(5) : k
const tracks = {
  vault: [
    [23, 'Approach'],
    [31, 'Reach'],
    [35, 'Plant'],
    [42, 'Takeoff'],
    [51, 'Tuck'],
    [61, 'Clear'],
    [67, 'Absorb'],
  ],
  frontVault: [
    [20, 'Approach'],
    [25, 'Reach'],
    [29, 'Plant'],
    [35, 'Takeoff'],
    [40, 'Tuck'],
    [45, 'Clear'],
    [49, 'Absorb'],
  ],
  climb: [
    [17, 'Approach'],
    [23, 'Reach'],
    [28, 'Load'],
    [34, 'Push'],
    [43, 'Transfer'],
    [53, 'Press'],
  ],
  highClimb: [
    [16, 'Approach'],
    [21, 'Reach'],
    [41, 'Load'],
    [53, 'Push'],
    [62, 'Plant'],
    [74, 'Transfer'],
    [84, 'Press'],
  ],
  stepUp: [
    [11, 'Load'],
    [22, 'Lift'],
    [35, 'Transfer'],
    [50, 'Rise'],
  ],
  curbUp: [
    [30, 'Load'],
    [40, 'Step'],
    [53, 'Transfer'],
  ],
  stepDown: [
    [17, 'Load'],
    [30, 'Reach'],
    [39, 'Lower'],
    [55, 'Transfer'],
  ],
  curbDown: [
    [73, 'Load'],
    [88, 'Step'],
    [104, 'Transfer'],
  ],
  drop: [
    [31, 'Approach'],
    [37, 'Push'],
    [50, 'Fall'],
    [59, 'Absorb'],
  ],
  turn: [
    [31, 'Look'],
    [42, 'Shift'],
    [57, 'Pivot'],
  ],
  reverse: [
    [80, 'Look'],
    [93, 'Pivot'],
    [107, 'Transfer'],
  ],
  sidestep: [
    [22, 'Load'],
    [37, 'Reach'],
    [57, 'Transfer'],
  ],
  backstep: [
    [19, 'Load'],
    [38, 'Step'],
    [55, 'Transfer'],
  ],
  crouch: [
    [31, 'Lower'],
    [100, 'Low walk'],
    [118, 'Rise'],
  ],
}
const palm = {
  vault: [[-1, 32, 53]],
  frontVault: [[-1, 25, 41]],
  climb: [
    [1, 34, 40],
    [-1, 24, 40],
  ],
  highClimb: [
    [1, 19, 52],
    [-1, 20, 66],
  ],
}
export function decodeTrack(key) {
  const clip = library[key] ?? travelData[key]
  if (!recordingNames.includes(key) && !travelNames.includes(key))
    throw new RangeError('Unknown performance ' + key)
  return decodeFrames(clip)
}
export function decodeFrames(clip) {
  if (cache.has(clip)) return cache.get(clip)
  const bytes = Uint8Array.fromBase64
    ? Uint8Array.fromBase64(clip.data)
    : Uint8Array.from(atob(clip.data), (c) => c.charCodeAt(0))
  const data = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  const values = new Float32Array(bytes.byteLength / 2)
  for (let i = 0; i < values.length; i++)
    values[i] = data.getInt16(i * 2, true) / (i % N < 3 ? 10000 : 32767)
  const info = frameReader(clip, values)
  cache.set(clip, info)
  return info
}
function frameReader(clip, values) {
  const frames = values.length / N
  const read = (t, out) => {
    const p = clamp(t) * (frames - 1)
    const i = min(frames - 2, Math.floor(p))
    const f = p - i,
      g = 1 - f
    const a = i * N,
      b = a + N,
      c = max(0, a - N),
      d = min((frames - 1) * N, b + N)
    // At the boundaries use a one-sided tangent. Reusing the end pose
    // as a neighbour would halve the speed of the entering and leaving joints.
    const u = f * g * 0.5
    for (let k = 0; k < N; k++)
      out[k] =
        g * values[a + k] +
        f * values[b + k] +
        u *
          (g * (c === a ? 0 : 2 * values[a + k] - values[c + k] - values[b + k]) +
            f * (d === b ? 0 : 2 * values[b + k] - values[a + k] - values[d + k]))
    return out
  }
  return { read, clip, values, frames }
}
// Use the two adjacent solutions with the same stance intervals. Their
// local rotations are in the same bind space and share the same clock.
const anchors = new WeakMap()
function blendRows(x, y, weight, end) {
  const rows = new Float32Array(x.length)
  for (let j = 0; j < x.length; j += N) {
    const ease = end ? clamp((end - j / N) / 12) : 1
    const t = weight * ease * ease * (3 - 2 * ease)
    for (let n = j; n < j + 3; n++) rows[n] = x[n] * (1 - t) + y[n] * t
    for (let n = j + 3; n < j + N; n += 4) {
      const same =
        x[n] * y[n] + x[n + 1] * y[n + 1] + x[n + 2] * y[n + 2] + x[n + 3] * y[n + 3] >= 0
      const m = same ? t : -t
      for (let k = n; k < n + 4; k++) rows[k] = x[k] * (1 - t) + y[k] * m
    }
  }
  return rows
}
function between(list, measure, base) {
  function get(k) {
    if (!k[1]) return base
    if (!anchors.has(k)) anchors.set(k, decodeFrames({ data: k[1] }).values)
    return anchors.get(k)
  }
  if (list.length === 1) return get(list[0])
  let i = 1
  while (i < list.length - 1 && list[i][0] < measure) i++
  const a = list[i - 1],
    b = list[i]
  const t = clamp((measure - a[0]) / (b[0] - a[0]))
  return t < 1e-7 ? get(a) : t > 1 - 1e-7 ? get(b) : blendRows(get(a), get(b), t)
}
function sizedTrack(key, opt, scale) {
  const base = decodeTrack(key)
  const list = fits[key]
  if (!list) return base
  const source = base.clip
  const property = source.height ? 'height' : 'distance'
  const nominal = list.find(([, data]) => data === null)[0]
  const measure = opt[property] === undefined ? nominal : opt[property] / scale
  const lo = list[0][0],
    hi = list[list.length - 1][0]
  if (
    (opt[property] !== undefined && !Number.isFinite(opt[property])) ||
    measure < lo - 1e-7 ||
    measure > hi + 1e-7
  ) {
    const error = new RangeError(
      'Use a ' +
        property +
        ' between ' +
        (lo * scale).toFixed(3) +
        ' and ' +
        (hi * scale).toFixed(3) +
        ' m for ' +
        key +
        '.',
    )
    error.reason = property
    throw error
  }
  let rows = between(list, measure, base.values)
  if (strong[key] && opt.incoming > 5.02) {
    const fast = between(strong[key], measure)
    const weight = pushFrom(opt.incoming)
    rows = weight === 1 ? fast : blendRows(rows, fast, weight)
  }
  if (key === 'speedVault' && opt.incoming > 4.96) {
    // Fast runners cover more ground between toe-off and release.
    // Fade back to the short take when a late press leaves less room.
    const fast = between(fastVault, measure)
    const space = Number.isFinite(opt.distance) ? opt.distance / scale : Infinity
    const effort = clamp((opt.incoming - 4.96) / 2.04)
    const room = clamp((space + rows[2] + 0.034) / (rows[2] - fast[2]))
    const weight = min(effort, room)
    if (weight > 0) rows = weight === 1 ? fast : blendRows(rows, fast, weight)
  }
  // Interpolate the two-foot start against the moving approach. The
  // reference clock and the latter half of the crossing remain identical.
  const close = closeFits[key]
  if (close && Number.isFinite(opt.distance) && opt.distance / scale < -rows[2]) {
    const near = between(close, measure)
    const weight = clamp((-rows[2] - opt.distance / scale) / (near[2] - rows[2]))
    rows = blendRows(rows, near, weight, key === 'speedVault' ? 39 : 33)
  }
  if (source.height && rows === base.values) return base
  return frameReader({ ...source, height: Math.sign(source.height) * measure, measure }, rows)
}

export function recording(actor, input) {
  const opt = typeof input === 'string' ? { take: input } : input
  const key = opt?.take
  if (!recordingNames.includes(key) && !travelNames.includes(key))
    throw new RangeError('Unknown performance ' + key)
  const track = sizedTrack(key, opt, actor.scale)
  const { clip, values, read } = track
  const { first, last, source, height, width } = clip
  const tempo = opt.tempo ?? 1
  if (!(Number.isFinite(tempo) && tempo > 0)) throw new RangeError('Use a positive playback rate.')
  if (opt.side !== undefined && !['left', 'right'].includes(opt.side))
    throw new RangeError('Use a left or right lead.')
  const lead = opt.side ? (opt.side === 'left' ? 1 : -1) : clip.lead
  const sign = lead * clip.lead
  const rate = clip.rate ?? 24
  const duration = (last - first) / rate / tempo
  const scale = actor.scale
  const side = lead === 1 ? 'left' : 'right'
  const start = new Vector3(values[0], max(0, -height), values[2])
  const travel = new Vector3().fromArray(values, values.length - N).sub(start)
  travel.x *= sign
  travel.y = width ? 0 : height
  // For a single short step the root displacement is measured between
  // supports. Lateral sway belongs on the pelvis, not on the mover.
  const dx = key === 'shuffle' ? sign * clip.measure - travel.x : 0
  const dz = key === 'retreat' ? -clip.measure - travel.z : 0
  travel.x += dx
  travel.z += dz
  const landing = travel.multiplyScalar(scale)
  const edge = (clip.edge - start.z) * scale
  const kind =
    clip.kind ??
    (key === 'frontVault'
      ? 'vault'
      : key === 'highClimb'
        ? 'climb'
        : key === 'curbUp'
          ? 'stepUp'
          : key === 'curbDown'
            ? 'stepDown'
            : key === 'reverse'
              ? 'turn'
              : key)
  const angle = kind === 'turn' ? lead * (key === 'reverse' || clip.reverse ? PI : 0.5 * PI) : 0
  const plan = {
    duration,
    rate,
    game: clip.rate === 60,
    gait: clip.gait,
    incoming: opt.incoming,
    entry: clip.entry,
    exit: clip.exit,
    landing,
    scale,
    yaw: clip.yaw,
    mirrored: sign < 0,
    key,
    kind,
    side,
    first,
    last,
    source,
    take: key,
    edge,
    angle,
    depth: width * scale,
    height: abs(height) * scale,
    distance:
      kind === 'sidestep'
        ? abs(landing.x)
        : kind === 'backstep'
          ? abs(landing.z)
          : height
            ? edge
            : 0,
  }
  const fit = fitGrip(actor, plan)
  const driver = bones.map((k, i) => {
    const name = sign > 0 ? k : other(k)
    const b = actor.byName[name]
    const from = actor.restPose[b.parent.name]?.rotation.clone().invert() ?? new Quaternion()
    const to = actor.restPose[name].rotation
    return { b, offset: 3 + i * 4, from, to }
  })
  const row = new Float32Array(N)
  const marker = new Vector3()
  const base = opt.origin ? new Vector3().copy(opt.origin) : new Vector3()
  const rotation = new Quaternion().setFromAxisAngle(Y, opt.heading ?? 0)
  const offset = new Vector3()
  const forwardAxis = new Vector3(0, 0, 1).applyQuaternion(rotation)
  function sample(t) {
    const u = clamp(t)
    read(u, row)
    const frame = first + (last - first) * u
    const phase = (clip.phases ?? tracks[key]).find(([end]) => frame < end)?.[1] ?? 'Recover'
    for (const { b, offset: i, from, to } of driver)
      b.quaternion
        .set(row[i], sign * row[i + 1], sign * row[i + 2], row[i + 3])
        .normalize()
        .premultiply(from)
        .multiply(to)
    const rootY =
      width || !height ? 0 : max(0, min(1, (row[1] - start.y - 1.003) / height)) * height
    const weight = u * u * (3 - 2 * u)
    offset
      .set(sign * (row[0] - start.x) + dx * weight, rootY, row[2] - start.z + dz * weight)
      .multiplyScalar(scale)
      .applyQuaternion(rotation)
    actor.position.copy(base).add(offset)
    actor.root.position.copy(actor.position)
    actor.root.quaternion.copy(rotation)
    actor.byName.Hips.position.set(-dx * weight, row[1] - start.y - rootY, -dz * weight)
    fit?.(frame)
    actor.articulation?.update(false)
    actor.root.updateMatrixWorld(true)
    const load = [1e4, 1e4]
    for (const [name, local] of actor.soleMarkers) {
      const j = name[0] === 'L' ? 0 : 1
      marker.fromArray(local).applyMatrix4(actor.byName[name].matrixWorld).sub(base)
      const forward = marker.dot(forwardAxis)
      const ground =
        forward < edge
          ? 0
          : width
            ? forward < edge + width * scale
              ? height * scale
              : 0
            : height * scale
      load[j] = min(load[j], max(0, marker.y - ground) / scale)
    }
    const holds = []
    for (const [who, a, b] of clip.palm ?? palm[key] ?? []) {
      const fade = clip.rate === 60 ? 8 : 3
      const w = clamp(1 + min(frame - a, b - frame) / fade)
      // Allow a retargeted glove to clear the edge before the palm
      // rotates flat. This is a reach hint, independent of load.
      const early = clip.rate === 60 && frame < a ? clamp(1 + (frame - a) / 13) : 0
      // Open before the fingertips cross the lip. On the narrow rail
      // the distal fingers can wrap around once the weight is down.
      const mix = (x) => {
        const v = clamp(x)
        return v * v * (3 - 2 * v)
      }
      const aperture =
        mix((frame - a + rate * 0.213) / (rate * 0.113)) *
        mix((b + rate * 0.135 - frame) / (rate * 0.085))
      // On a fixed prop the fingers of a shorter actor may only reach
      // the top face. Ease the knuckles open before moving them inside it.
      const wrap = 1 - mix(((opt.gripDepth ?? width) - 0.22) / 0.02)
      const hook =
        kind === 'vault' && width > 0.2 && width < 0.25
          ? wrap * mix((frame - a) / (rate * 0.075)) * mix((b - frame) / (rate * 0.082))
          : 0
      if (w > 0 || early > 0 || aperture > 0) {
        const left = sign * who === 1
        const side = left ? 'left' : 'right'
        const point = actor.byName[left ? 'LeftHand' : 'RightHand'].getWorldPosition(new Vector3())
        const hand = {
          side,
          weight: w * w * (3 - 2 * w),
          position: point,
          aperture,
          hook,
          reach: early * early * (3 - 2 * early),
        }
        // A second placement may begin preparing before the previous
        // one has completely faded. Solve each arm once.
        const i = holds.findIndex((h) => h.side === side)
        if (i < 0) holds.push(hand)
        else {
          const prev = holds[i]
          hand.aperture = max(hand.aperture, prev.aperture)
          hand.weight = max(hand.weight, prev.weight)
          hand.reach = max(hand.reach, prev.reach)
          holds[i] = hand
        }
      }
    }
    const status = {
      plan,
      frame,
      phase,
      progress: u,
      elapsed: u * duration,
      duration,
      kind,
      holds,
      load: load.map((v) => 1 - clamp((v - 0.006) / 0.048)),
    }
    shapeHands(actor.root, actor.byName, status)
    return status
  }
  function frameAt(t) {
    const f = clamp(t) * (last - first)
    if (!clip.sampleFrames) return first + f
    const i = min(last - 1, Math.floor(f))
    return clip.sampleFrames[i] + (clip.sampleFrames[i + 1] - clip.sampleFrames[i]) * (f - i)
  }
  return { sample, plan, start, frameAt, track }
}
