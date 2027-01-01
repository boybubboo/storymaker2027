// Cache dimensionless motion signals once per clip. Use the displacement
// of a fixed contact in world space for each loaded leg. Adding stance
// width along the moving torso direction would drag the foot in a pivot.
const smooth = (x) => ((x = Math.max(0, Math.min(1, x))), x * x * (3 - 2 * x))
const clamp = (x) => Math.max(-1, Math.min(1, x))
export const block = 14,
  stride = 7
export const channels = block + stride * 2
export const links = {
  Start: ['Idle', 'Walk'],
  Launch: ['Idle', 'Run'],
  Settle: ['Walk', 'Idle'],
  Accelerate: ['Walk', 'Run'],
  Decelerate: ['Run', 'Walk'],
  Brake: ['Run', 'Idle'],
  Boost: ['Run', 'Sprint'],
  Ease: ['Sprint', 'Run'],
  Halt: ['Sprint', 'Idle'],
  Jump: ['Idle', 'Idle'],
  Hop: ['Walk', 'Walk'],
  Leap: ['Run', 'Run'],
  Bound: ['Sprint', 'Sprint'],
}

function steps(clip, foot, xyz, values, parts, exitPose, entryPose) {
  const n = clip.travel.length - 1
  const col = parts.indexOf(foot + 'Foot') * 3
  const k = parts.length * 3
  const groups = []
  for (const [side, first, last] of clip.contacts
    .filter((m) => m[0] === foot[0])
    .sort((a, b) => a[1] - b[1])) {
    const group = groups.at(-1)
    if (group && group.last + 1 >= first) group.last = Math.max(last, group.last)
    else groups.push({ first, last })
  }
  // Include a contact which begins at the duplicated seam of a loop.
  if (clip.kind === 'Loop' && groups[0]?.first === 0 && groups.at(-1).last < n)
    groups.push({ first: n, last: n })
  // When a gait narrows the stance, move each shoe into its new lane
  // during its own main swing. Body speed can change while both feet
  // are on the ground, particularly in a reversal.
  const fast = (key) => Number(key === 'Run' || key === 'Sprint')
  const [entry, exit] =
    clip.kind === 'Loop'
      ? [clip.key, clip.key]
      : clip.kind === 'Turn'
        ? [clip.entry, clip.exit]
        : links[clip.key]
  let leaveAt = 0,
    arriveAt = 0
  if (fast(entry) !== fast(exit)) {
    for (let j = 0; j <= groups.length; j++) {
      const a = groups[j - 1]?.last ?? 0
      const b = groups[j]?.first ?? n
      if (b - a > arriveAt - leaveAt) {
        leaveAt = a
        arriveAt = b
      }
    }
  }
  const beforeIdle = clip.kind === 'Turn' ? clip.entry === 'Idle' : links[clip.key]?.[0] === 'Idle'
  const afterIdle = clip.kind === 'Turn' ? clip.exit === 'Idle' : links[clip.key]?.[1] === 'Idle'
  const firstLift = groups[0]?.first === 0 ? groups[0].last : 0
  const lastPlant = groups.at(-1)?.last === n ? groups.at(-1).first : n
  const released = Math.min(firstLift + 34, groups[1]?.first ?? n)
  const catchAt = Math.max(lastPlant - 34, groups.at(-2)?.last ?? 0)
  const left = foot === 'Left' ? 1 : -1
  const p = block + (left > 0 ? 0 : stride)
  function pin(i, from, through, weight) {
    const t = clip.travel
    const r = clip.heading[i]
    // Turns and the running start end halfway through a cycle. In a
    // walking double-support phase both foot offsets must agree with that
    // precise half-stride, including the roll from heel to toe.
    const join = i === n ? exitPose : i === 0 ? entryPose : null
    const x = join ? Math.cos(r) * join[p + 2] + Math.sin(r) * join[p + 3] : xyz[k * i + col]
    const z = join ? Math.cos(r) * join[p + 3] - Math.sin(r) * join[p + 2] : xyz[k * i + col + 2]
    const ax = t[i][0] + x
    const az = t[i][1] + z
    for (let j = from; j <= through; j++) {
      const target = values[j]
      const w = weight(j)
      target[p] += w * (left * Math.cos(r) - target[p])
      target[p + 1] += w * (-left * Math.sin(r) - target[p + 1])
      target[p + 2] += w * (ax - t[j][0] - target[p + 2])
      target[p + 3] += w * (az - t[j][1] - target[p + 3])
    }
  }
  for (let i = 0; i <= n; i++) {
    const h = clip.heading[i]
    const v = values[i]
    v[p] = left * Math.cos(h)
    v[p + 1] = -left * Math.sin(h)
    v[p + 2] = xyz[k * i + col]
    v[p + 3] = xyz[k * i + col + 2]
    const low = clip.clearance[i * 2 + (left > 0 ? 0 : 1)]
    // A staggered stance stays pinned until this particular foot lifts.
    // Decouple it from the shoulder shift to avoid dragging a toe.
    const leave =
      firstLift === n
        ? 1 - smooth(i / n)
        : 1 - smooth((i - firstLift) / Math.max(1, released - firstLift))
    const enter =
      lastPlant === 0 ? smooth(i / n) : smooth((i - catchAt) / Math.max(1, lastPlant - catchAt))
    v[p + 5] = clip.key === 'Idle' ? 1 : Math.max(beforeIdle ? leave : 0, afterIdle ? enter : 0)
    v[p + 6] =
      fast(entry) +
      (fast(exit) - fast(entry)) * smooth((i - leaveAt) / Math.max(1, arriveAt - leaveAt))
    v[p + 4] = Math.tanh(Math.max(0, low - 0.018) / 0.16)
  }
  for (const [index, group] of groups.entries()) {
    const { first, last } = group
    const anchor = first === 0 ? 0 : last === n ? n : Math.round((first + last) * 0.5)
    const before = index
      ? Math.min(12, Math.floor((first - groups[index - 1].last) / 2))
      : Math.min(first, 12)
    const after =
      index + 1 < groups.length
        ? Math.min(12, Math.floor((groups[index + 1].first - last) / 2))
        : Math.min(n - last, 12)
    pin(anchor, first - before, last + after, (i) =>
      i < first ? smooth(1 - (first - i) / before) : i > last ? smooth(1 - (i - last) / after) : 1,
    )
    if (first === 0 && last === n && clip.kind !== 'Loop') pin(n, first, last, (i) => smooth(i / n))
  }
}

export function prepareSignals(clips, parts) {
  const featureCount = parts.length * 3
  const raw = {}
  const byKey = Object.fromEntries(clips.map((c) => [c.key, c]))
  const leftHand = parts.indexOf('LeftHand') * 3,
    rightHand = parts.indexOf('RightHand') * 3
  const l = parts.indexOf('LeftFoot') * 3,
    r = parts.indexOf('RightFoot') * 3
  for (const clip of clips) {
    const xyz = clip.pose[0]
    const n = clip.travel.length - 1
    const values = (raw[clip.key] = [])
    for (let i = 0; i <= n; i++) {
      const off = i * featureCount
      const a = Math.max(0, i - 1),
        b = Math.min(n, i + 1)
      const d = clip.travel
      const speed = (Math.hypot(d[b][0] - d[a][0], d[b][1] - d[a][1]) * clip.rate) / (b - a)
      const angular = ((clip.heading[b] - clip.heading[a]) * clip.rate) / (b - a)
      const h = clip.heading[i]
      const zL = xyz[off + l] * Math.sin(h) + xyz[off + l + 2] * Math.cos(h)
      const zR = xyz[off + r] * Math.sin(h) + xyz[off + r + 2] * Math.cos(h)
      const loL = clip.clearance[i * 2],
        loR = clip.clearance[i * 2 + 1]
      const jog = smooth((speed - 1.04) / 2.85)
      const fast = smooth((speed - 3.88) / 3.1)
      const moving = smooth(speed / 0.93)
      const legLead = clamp((zR - zL) / (0.67 + 0.18 * jog + 0.23 * fast))
      const exchange = Math.tanh((loL - loR) / (0.095 + 0.28 * jog + 0.16 * fast))
      const onFloor = 1 - smooth((Math.min(loL, loR) - 0.005) / 0.135)
      const load = Math.tanh((0.98 - 0.016 * fast - xyz[off + 1]) / 0.045)
      let free = 1
      if (clip.flight) {
        const [start, end] = clip.flight
        free -= 0.68 * smooth(Math.min(i / start, (n - i) / (n - end)))
      }
      // A turn or a braking step can have little travel while its arms
      // and legs are still under load. Fade a resting weight shift only
      // at real connections to Idle, independently of the speed curve.
      const incoming = clip.kind === 'Turn' ? clip.entry : links[clip.key]?.[0]
      const outgoing = clip.kind === 'Turn' ? clip.exit : links[clip.key]?.[1]
      const release = incoming === 'Idle' ? 1 - smooth(i / Math.min(44, n * 0.43)) : 0
      const settle = outgoing === 'Idle' ? 1 - smooth((n - i) / Math.min(53, n * 0.48)) : 0
      const rest = clip.key === 'Idle' ? 1 : release + settle
      // Measure each wrist relative to the belt in the character's moving
      // frame. The captured sides have slightly different travel and timing.
      const reach = (hand) =>
        (xyz[off + hand] - xyz[off]) * Math.sin(h) +
        (xyz[off + hand + 2] - xyz[off + 2]) * Math.cos(h)
      values.push([moving, jog, legLead, exchange, onFloor, load, angular, free, 0, rest,
        reach(leftHand), reach(rightHand), 0, 0])
    }
  }
  // Sample complete cycles first so a corner can use its exit contact.
  for (const loop of [true, false])
    for (const clip of clips) {
      if (loop !== (clip.kind === 'Loop')) continue
      const exit = clip.kind === 'Turn' ? raw[clip.exit] : clip.key === 'Launch' ? raw.Run : null
      const pose = exit && exit[(exit.length - 1) / 2]
      // A sprint halt begins at the second strike. Use the same stance
      // anchor for the first support even when a style lengthens the step.
      const entry = clip.key === 'Halt' ? raw.Sprint[(raw.Sprint.length - 1) / 2] : null
      for (const foot of ['Left', 'Right'])
        steps(clip, foot, clip.pose[0], raw[clip.key], parts, pose, entry)
    }
  for (const clip of clips) {
    const n = clip.travel.length - 1
    const [inKey, outKey] =
      clip.kind === 'Loop'
        ? [clip.key, clip.key]
        : clip.kind === 'Turn'
          ? [clip.entry, clip.exit]
          : links[clip.key]
    const before = raw[inKey],
      after = raw[outKey]
    const start = clip.key === 'Halt' ? (before.length - 1) / 2 : 0
    const end = clip.kind === 'Turn' || clip.key === 'Launch' ? (after.length - 1) / 2 : 0
    function at(f) {
      if (f < 0) return before[(start + f + before.length - 1) % (before.length - 1)]
      if (f > n) return after[(end + f - n) % (after.length - 1)]
      return raw[clip.key][f]
    }
    const data = (clip.signals = new Float32Array(channels * (n + 1)))
    for (let i = 0; i <= n; i++) {
      const row = at(i)
      const p = i * channels
      for (let j = 0; j < channels; j++) {
        // Contact offsets stay exact. Smooth the pressure, arm and
        // pelvic response over the neighbouring 96 Hz samples.
        if (j >= block && (j - block) % stride !== 4) {
          data[p + j] = row[j]
          continue
        }
        let weight = 0,
          val = 0
        for (let t = -11; t <= 11; t++) {
          const w = Math.exp(-(t * t) / (j === 4 || j === 5 ? 28 : 23))
          weight += w
          const f = i + t
          // The delayed arm return is tied to measured leg movement, with
          // the adjoining cycle included at each transition boundary.
          if (j === 8) val += w * clamp((at(f - 6)[2] - at(f + 6)[2]) * 1.38)
          else if (j === 12 || j === 13) {
            // Backward wrist velocity in m/s. A broad window measures the
            // swing through a heel strike without amplifying capture jitter.
            val += w * (at(f - 11)[j - 2] - at(f + 11)[j - 2]) * clip.rate / 22
          } else val += w * at(f)[j]
        }
        data[p + j] = val / weight
      }
    }
  }
  // Smoothing a transition in isolation would make its boundary differ
  // from the same instant in its neighbour. Ease the non-contact channels
  // to the actual adjacent cycle on either side. Contact offsets must stay
  // fixed in world space for as long as the shoe bears weight.
  for (const c of clips) {
    if (c.kind === 'Loop') continue
    const [entry, exit] = c.kind === 'Turn' ? [c.entry, c.exit] : links[c.key]
    const before = byKey[entry],
      after = byKey[exit]
    const n = c.travel.length - 1
    for (const [loop, start, to] of [
      [before, c.key === 'Halt' ? (before.travel.length - 1) / 2 : 0, 1],
      [after, c.kind === 'Turn' || c.key === 'Launch' ? (after.travel.length - 1) / 2 : 0, -1],
    ]) {
      const period = loop.travel.length - 1
      for (let d = 0; d < 9; d++) {
        const i = to === 1 ? d : n - d
        const j = (start + d * to + period) % period
        const mix = 1 - smooth(d / 9)
        for (let k = 0; k < channels; k++) {
          if (k >= block && (k - block) % stride !== 4) continue
          const p = i * channels + k
          c.signals[p] += mix * (loop.signals[j * channels + k] - c.signals[p])
        }
        for (let foot = 0; foot < 2; foot++) {
          const p = 2 * i + foot
          c.pressure[p] = Math.max(c.pressure[p], loop.pressure[2 * j + foot] * mix)
        }
      }
    }
  }
}

export function signalLayer(pair) {
  const values = new Float64Array(block)
  for (const leg of pair) leg.bias = new Float64Array(stride)
  function sample(c, i, j, t, side, mix, angle) {
    const data = c.signals
    const a = i * channels,
      b = j * channels
    function get(idx) {
      return data[a + idx] + (data[b + idx] - data[a + idx]) * t
    }
    for (let m = 0; m < block; m++) {
      const k = side < 0 && m >= 10 ? m ^ 1 : m
      const value = (m === 2 || m === 3 || m === 6 || m === 8 ? side : 1) * get(k)
      values[m] += (value - values[m]) * mix
    }
    const sn = angle ? Math.sin(angle) : 0,
      cs = angle ? Math.cos(angle) : 1
    for (let k = 0; k < 2; k++) {
      const start = block + (side === 1 ? k : 1 - k) * stride
      const out = pair[k].bias
      for (let l = 0; l < 4; l += 2) {
        const x = get(start + l) * side,
          z = get(start + l + 1)
        out[l] += (cs * x + sn * z - out[l]) * mix
        out[l + 1] += (cs * z - sn * x - out[l + 1]) * mix
      }
      out[4] += (get(start + 4) - out[4]) * mix
      out[5] += (get(start + 5) - out[5]) * mix
      out[6] += (get(start + 6) - out[6]) * mix
    }
  }
  return { values, sample }
}
