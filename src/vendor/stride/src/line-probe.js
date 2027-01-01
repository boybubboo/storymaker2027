// Probe descents in the direction of travel. A line of parallel sweeps
// measures where each side of the stance actually leaves the upper deck.
// A convex corner has two different normals, so a single face is inadequate.
import { pushFrom } from './action-pace.js'
import { approachRange, planRecording } from './take-action.js'
import { offsets as sides } from './ledge.js'
const { abs, max, min, cos, sin, ceil } = Math

export function probeDescent(actor, heightAt, options, forward, left, right) {
  const facing = actor.facing
  const aim = options.direction ?? facing
  const delta = Math.atan2(sin(aim - facing), cos(aim - facing))
  if (abs(delta) > 0.0001 && abs(delta) < 1.15) {
    // A side edge can arrive before a sharp turn has finished. Intercept
    // it on a checked intermediate heading and finish steering on landing.
    const target = downLine(actor, heightAt, options, aim)
    if (target) {
      if (abs(delta) > 0.199 && target.ahead < 0.765 * actor.scale) {
        const arc = downLine(actor, heightAt, options, facing + Math.sign(delta) * 0.173)
        if (arc?.ok) return arc
      }
      return target
    }
  }
  const slope = abs(left + right - 2 * forward) < 0.0001 ? (left - right) / 0.308 : NaN
  const direct = downLine(actor, heightAt, options, facing, forward, slope)
  if (direct) return direct
  for (const angle of [0.089, -0.089, 0.188, -0.188]) {
    const line = downLine(actor, heightAt, options, facing + angle)
    if (line) return line
  }
}
function downLine(actor, heightAt, options, heading, known, gradient = NaN) {
  const { x, y, z } = actor.position,
    scale = actor.scale
  const yaw = heading,
    c = cos(yaw),
    s = sin(yaw)
  const sample = (u, v) => {
    const h = heightAt(x + scale * (s * u + c * v), z + scale * (c * u - s * v), y, scale)
    return Number.isFinite(h) ? (h - y) / scale : NaN
  }
  const level = (u, v, h) => abs(sample(u, v) - h) < 0.035
  if (!level(0, 0, 0)) return
  function edge(v, lo, hi) {
    if (!level(lo, v, 0)) return NaN
    const step = 0.121
    for (let b = lo + step; b <= hi + step; b += step) {
      const h = sample(b, v)
      if (!Number.isFinite(h) || h > 0.043) return NaN
      if (h > -0.115) continue
      let a = b - step
      for (let k = 0; k < 12; k++) {
        const mid = 0.5 * (a + b)
        if (sample(mid, v) > -0.115) a = mid
        else b = mid
      }
      return 0.5 * (a + b)
    }
    return NaN
  }
  const d = known ?? edge(0, 0, 4.55)
  if (!Number.isFinite(d)) return
  const top = sample(d + 0.045, 0),
    height = -top
  if (!(height >= 0.14 - 1e-6 && height <= 1.15 + 1e-6)) return
  if (options.maxDrop != null && height*scale > options.maxDrop + .0001) return
  const drop = height > 0.46
  const speed = actor.speed / scale
  const walk = speed < 2.13 && (options.walk || d < (drop ? 0.455 : 0.72))
  const take = walk ? (drop ? 'drop' : 'stepDown') : drop ? 'runningDrop' : 'runDown'
  const actual = walk ? (drop ? 'walkOff' : 'walkDown') : take
  const zone = walk
    ? drop
      ? 1.58
      : 0.97
    : drop
      ? 3.36 + 0.46 * pushFrom(speed)
      : 2.22 + 0.26 * pushFrom(speed)
  const ends = []
  let steep = 0
  let prevSlope = Infinity
  for (const side of sides) {
    // A planar edge needs only two extra samples to confirm the
    // intersection in a lane. Re-sweep a bend or a missing corner.
    let at = d
    if (side !== 0) {
      const predicted = d + gradient * side
      at =
        Number.isFinite(predicted) &&
        predicted > 0.047 &&
        level(predicted - 0.001, side, 0) &&
        level(predicted + 0.001, side, top)
          ? predicted
          : edge(side, max(0, d - 0.51), d + 0.48)
    }
    if (!Number.isFinite(at) || !level(at - 0.047, side, 0) || !level(at + 0.047, side, top)) return
    const i = ends.length
    if (i) {
      const slope = (at - ends[i - 1]) / (side - sides[i - 1])
      if (abs(slope) > (walk ? 1.06 : drop ? 1.08 : 1.52)) return
      // A convex corner may shorten a lane, never introduce a notch.
      if (i > 1 && slope > prevSlope + 0.035) return
      prevSlope = slope
      steep = max(steep, abs(slope))
    }
    ends.push(at)
  }
  const advance = !walk && drop ? max(0, steep - 0.72) * 0.155 : 0
  const at = d + advance
  for (const i of [0, 1, 3, 5, 6]) {
    const v = sides[i],
      edge = ends[i]
    const count = ceil((zone + at - edge) / 0.131)
    for (let j = 1; j <= count; j++) {
      const u = edge + 0.048 + ((zone + at - edge - 0.048) * j) / count
      if (!level(u, v, top)) return
    }
  }
  const offer = { take, heading: yaw, ahead: at * scale, diagonal: true }
  if (at > approachRange(actual)) return { ok: false, reason: 'approach', ...offer }
  const pace = min(1, max(0, (speed - 2.68) / 2.26))
  const low = min(1, max(0, (0.49 - height) / 0.25))
  const tempo =
    options.tempo ?? (drop || walk ? 1 : 1 + 0.077 * pace * low + 0.025 * pushFrom(speed))
  const request = {
    kind: drop ? 'drop' : 'stepDown',
    take: actual,
    distance: at * scale,
    height: height * scale,
    heading: yaw,
    side: options.side,
    tempo,
    edgeDistances: Object.freeze(ends.map((d) => d * scale)),
  }
  const plan = planRecording(actor, request)
  if (!plan.ok) return { ...plan, ...offer }
  if (options.clear && !options.clear(plan))
    return { ...offer, ok: false, blocked: true, reason: 'blocked' }
  return { ...offer, request, plan, ok: true }
}
