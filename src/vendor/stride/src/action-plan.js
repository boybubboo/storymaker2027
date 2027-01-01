// World measurements are in metres. Work internally at 1.75 m and change
// reach, clearance and timing with the actor instead of scaling the obstacle.
import { edgeFlight } from './edge-flight.js'
import { probeDescent } from './line-probe.js'
import { pushFrom, climbDot, canFaceClimb, standingReach } from './action-pace.js'
import { Vector3 } from 'three'
import { approachRange, fitsVaultDepth, planRecording } from './take-action.js'
const { PI, abs, min, max, sin, cos, sqrt } = Math
const clamp = (x, a, b) => min(b, max(a, x))
const definitions = {
  // name          rise     approach    depth/length (default, min, max)
  vault: ['Vault', [0.75, 0.59, 0.92], [0.84, 0.61, 1.16], [0.28, 0.1, 0.49]],
  climb: ['Climb', [0.86, 0.5, 1.05], [0.53, 0.46, 0.72]],
  stepUp: ['StepUp', [0.34, 0.14, 0.5], [0.42, 0.33, 0.66]],
  stepDown: ['StepDown', [0.34, 0.14, 0.5], [0.31, 0.21, 0.43]],
  drop: ['Drop', [0.84, 0.46, 1.15], [0.36, 0.23, 0.55]],
  turn: ['TurnInPlace'],
  sidestep: ['Sidestep', null, [0.56, 0.26, 0.78]],
  backstep: ['Backstep', null, [0.48, 0.22, 0.65]],
}
export const actionNames = Object.freeze(Object.keys(definitions))
const reject = (reason) => ({ ok: false, reason })
function fit(value, range, scale) {
  const [standard, low, high] = range
  if (value === undefined) return standard
  if (!Number.isFinite(value)) return null
  const n = value / scale
  return n < low - 1e-6 || n > high + 1e-6 ? null : clamp(n, low, high)
}

// This is also the dry run for a prompt, a physics check or an AI decision.
// Replan on commit. Never carry an old position into a new action.
export function planAction(actor, request) {
  const input = typeof request === 'string' ? { kind: request } : request
  if (input?.take !== undefined) return planRecording(actor, input)
  const kind = input?.kind
  if (!actionNames.includes(kind)) return reject('unknown-action')
  if (actor.action) return reject('busy')
  if (actor.clip.kind === 'Air' || actor.clip.kind === 'Turn') return reject('unstable')
  if (input.side !== undefined && !['left', 'right'].includes(input.side)) return reject('side')
  const [key, vertical, approach, bar] = definitions[kind]
  const scale = actor.scale,
    style = actor.resolvedStyle,
    speed = actor.speed / scale
  if (!vertical && speed > 0.42) return reject('slow-down')
  const h = vertical ? fit(input.height, vertical, scale) : 0
  const runningDefault = speed > 0.42 && input.distance === undefined
  const d =
    runningDefault && kind === 'stepUp'
      ? 0.655
      : runningDefault && kind === 'climb'
        ? 0.665
        : approach
          ? fit(input.distance, approach, scale)
          : 0
  const w = bar ? fit(input.depth, bar, scale) : 0
  if (h === null) return reject('height')
  if (d === null) return reject('distance')
  if (w === null) return reject('depth')
  const angle = kind === 'turn' ? (input.angle ?? (input.side === 'right' ? -PI : PI) * 0.5) : 0
  if (
    !Number.isFinite(angle) ||
    (abs(angle) < PI / 12 - 1e-6 && kind === 'turn') ||
    abs(angle) > PI + 1e-6
  )
    return reject('angle')
  if (
    input.tempo !== undefined &&
    !(Number.isFinite(input.tempo) && input.tempo >= 0.72 && input.tempo <= 1.32)
  )
    return reject('tempo')
  // A moving boot can already be in front of the hips. A pose that starts
  // inside the wall cannot be recovered without jumping a visible contact.
  if ((kind === 'stepUp' || kind === 'climb') && d < 0.653 && speed > 0.12) {
    actor.root.updateMatrixWorld(true)
    const foot = new Vector3()
    for (const [name, point] of actor.soleMarkers) {
      foot.fromArray(point).applyMatrix4(actor.byName[name].matrixWorld).sub(actor.position)
      const extent = (foot.x * sin(actor.facing) + foot.z * cos(actor.facing)) / scale
      if (extent > d - (d < 0.45 ? 0.067 : 0.04) && foot.y / scale < h + 0.012)
        return reject('foot-at-edge')
    }
  }
  // Push from the loaded foot. At idle use a repeatable left lead unless specified.
  let sign = input.side === 'right' ? -1 : 1
  if (angle) sign = Math.sign(angle)
  else if (vertical && speed > 0.35 && !input.side) {
    actor.root.updateMatrixWorld(true)
    const a = actor.byName.LeftFoot.matrixWorld.elements,
      b = actor.byName.RightFoot.matrixWorld.elements
    const past = (a[14] - b[14]) * cos(actor.facing) + (a[12] - b[12]) * sin(actor.facing)
    sign = a[13] - b[13] - 0.86 * past >= 0 ? 1 : -1
  }
  let x = 0,
    y = 0,
    z = 0,
    duration
  const pace = clamp((speed - 0.65) / 3.5, 0, 1)
  const tallStep = kind === 'stepUp' || kind === 'stepDown'
  const carry = clamp((speed - 1.35) / 2.45, 0, 1) * (tallStep ? clamp((0.5 - h) / 0.109, 0, 1) : 1)
  switch (kind) {
    case 'vault':
      z = d + w + 0.62 + 0.175 * carry
      duration = 1.393 + 0.215 * (d - 0.84) + 0.19 * (w - 0.28) + 0.158 * (h - 0.75) - 0.265 * pace
      // Reaching a higher rail from very close takes an extra moment.
      duration += max(0, h - 0.75) * (0.24 + 1.4 * max(0, 0.84 - d) + 0.86 * max(0, 0.28 - w))
      break
    case 'climb':
      y = h
      z = d + 0.39
      duration = 1.704 + 0.73 * (h - 0.68) - 0.225 * pace
      break
    case 'stepUp':
      y = h
      z = d + 0.43 + 0.126 * carry
      duration = 0.962 + 0.57 * (h - 0.25) - 0.201 * pace - 0.094 * carry
      break
    case 'stepDown':
      y = -h
      z = d + 0.48 + 0.128 * carry
      duration = 0.967 + 0.49 * (h - 0.27) - 0.176 * pace - 0.083 * carry
      break
    case 'drop':
      y = -h
      z = d + 0.88 + 0.226 * carry
      duration = 1.028 + 0.38 * (h - 0.6) - 0.112 * pace
      break
    case 'turn':
      duration = 0.431 + 0.276 * abs(angle)
      break
    case 'sidestep':
      x = sign * d
      duration = 0.635 + 0.468 * d
      break
    case 'backstep':
      z = -d
      duration = 0.69 + 0.507 * d
      break
  }
  const response =
    1 + 0.065 * style.weight - 0.04 * style.footfall - 0.04 * style.response - 0.035 * style.energy
  duration *= (sqrt(scale) * response) / (input.tempo ?? 1)
  const yaw = input.heading ?? actor.facing
  if (!Number.isFinite(yaw) || Math.cos(yaw - actor.facing) < Math.cos(0.2))
    return reject('heading')
  const c = cos(yaw),
    s = sin(yaw)
  const origin = actor.position
  const landing = Object.freeze({
    x: origin.x + (c * x + s * z) * scale,
    y: origin.y + y * scale,
    z: origin.z + (c * z - s * x) * scale,
  })
  return Object.freeze({
    ok: true,
    key,
    kind,
    side: sign === 1 ? 'left' : 'right',
    duration,
    angle,
    height: h * scale,
    distance: d * scale,
    depth: w * scale,
    landing,
    scale,
    yaw,
    speed,
    carry,
    origin: Object.freeze({ x: origin.x, y: origin.y, z: origin.z }),
  })
}

// Measure the face and the usable width of both approach and landing.
// In game mode direction is the intended world yaw. seekClimb allows
// a deliberate press to find a ledge beyond the forward ray.
// Games with their own sweeps may skip this entirely and pass measured faces.
export function probeTraversal(actor, heightAt = actor.groundAt, options = {}) {
  if (actor.inFlight) {
    const flight = options.game && options.jump && typeof heightAt === 'function'
      ? edgeFlight(actor, heightAt, options, true) : null
    return flight ? { ok:false, flight } : reject('busy')
  }
  const primary = scanFace(actor, heightAt, options, actor.facing)
  // A fresh jump takes precedence over an automatic step down. Regular
  // descents retain their captured footwork. Use a longer fall only if
  // the measured height or the short landing rules those out.
  if (options.game && typeof heightAt === 'function' && !actor.action) {
    const fallback = (primary.descending && primary.blocked &&
      ['height','unsafe-landing'].includes(primary.reason)) || primary.reason === 'uneven-face'
    if (options.jump || fallback) {
      const flight = edgeFlight(actor, heightAt, options, !!options.jump)
      if (flight?.prepare) return { ok: false, take: 'drop', reason: 'approach', pending:flight.jump ? flight : undefined,
        ahead: flight.edge, heading: flight.yaw }
      if (flight) return { ...primary, flight }
    }
  }
  if (!options.game || primary.ok || primary.take || primary.blocked || actor.action) return primary
  // The stick can turn toward a wall before the character finishes a
  // running turn. A deliberate climb may also start close to the wall,
  // where the forward ray would pass the end of an otherwise usable lip.
  const aim = options.direction
  if (Number.isFinite(aim) && cos(aim - actor.facing) < 0.985) {
    const toward = scanFace(actor, heightAt, options, aim)
    if (
      (toward.take === 'mantle' || toward.alignStep) &&
      (toward.ok || toward.reason === 'approach' || toward.reason === 'unstable')
    ) return toward
  }
  // A diagonal input can point at the shared corner of two ledges. Try
  // each neighbouring face, accepting only a supported climb or descent.
  if (primary.reason !== 'uneven-face' && !options.seekClimb) return primary
  let best = null
  if (options.seekClimb && (!Number.isFinite(aim) || cos(aim - actor.facing) >= climbDot)) {
    // The middle ray can miss by a shoulder at the end of a crate.
    // Look either side only on a deliberate request. Re-measure the
    // actual two-hand strip and footing in the actor's coordinate frame.
    for (const offset of [.21,-.21]) {
      const near = scanFace(actor, heightAt, options, actor.facing, offset)
      if ((near.take === 'mantle' || near.alignStep) && (near.ok || near.reason === 'approach') &&
          near.ahead < 3.85 * actor.scale &&
          (!Number.isFinite(aim) || cos(aim - near.heading) >= climbDot)) return near
    }
  }
  for (const offset of [PI / 4, -PI / 4]) {
    const side = scanFace(actor, heightAt, options, actor.facing + offset)
    if (options.seekClimb && (side.take === 'mantle' || side.alignStep) && side.ahead <= 1.62 * actor.scale &&
        (side.ok || side.reason === 'approach') &&
        (!Number.isFinite(aim) || cos(aim - side.heading) >= climbDot)) return side
    if (primary.reason !== 'uneven-face' ||
        !['drop', 'runningDrop', 'stepDown', 'runDown'].includes(side.take)) continue
    if (!(side.ok || side.reason === 'approach') || Math.cos(side.heading - actor.facing) < 0.63)
      continue
    if (!best || side.ahead < best.ahead - 0.003) best = side
  }
  return best ?? primary
}
function scanFace(actor, heightAt, options, heading, sideRay = 0) {
  const { clear, tempo, game = false, walk = false } = options
  let { side } = options
  if (typeof heightAt !== 'function') return reject('no-surface')
  if (actor.action) return reject('busy')
  const { x, y, z } = actor.position,
    scale = actor.scale
  let yaw = heading,
    c = cos(yaw),
    s = sin(yaw)
  function sample(u, v) {
    const h = heightAt(x + (s * u + c * v) * scale, z + (c * u - s * v) * scale, y, scale)
    return Number.isFinite(h) ? (h - y) / scale : NaN
  }
  function level(u, h, v = 0) {
    return abs(sample(u, v) - h) < 0.035
  }
  function edge(from, base, to, step, lateral = 0) {
    for (let b = from + step; b <= to + 1e-6; b += step) {
      const next = sample(b, lateral)
      if (!Number.isFinite(next) && !(game && base > 0)) return NaN
      if (abs(next - base) < 0.115) continue
      let a = b - step
      for (let i = 0; i < 12; i++) {
        const m = (a + b) / 2
        if (abs(sample(m, lateral) - base) < 0.115) a = m
        else b = m
      }
      return (a + b) * 0.5
    }
    return Infinity
  }
  // A solid low prop can need the same alignment as a hand climb.
  // Leave the original heightfield / recorded course rules intact.
  const solid = game && !!heightAt.canClimb
  const ledge = h => h > .5 || (solid && h >= .1399)
  if (!level(0, 0)) return reject('unstable')
  let d = game ? edge(0, 0, sideRay ? 4.2 : 7.32, 0.136, sideRay) : edge(0, 0, 1.24, 0.035)
  if (!Number.isFinite(d)) return reject(d === Infinity ? 'no-edge' : 'void')
  let lane = sideRay, inset = 0
  if (game) {
    // Estimate the face normal from two short parallel sweeps, then
    // measure support and clearance in the frame of the ledge.
    let near = max(0, d - 0.232)
    let stop = d + 0.27
    let left = edge(near, 0, stop, 0.061, sideRay + 0.154)
    let right = edge(near, 0, stop, 0.061, sideRay - 0.154)
    // Extend the sweeps only for steep approaches to a high face.
    const wide = (!Number.isFinite(left + right) || abs(right - left) > 0.39 ||
      min(left, right) <= near + 0.001) &&
      ledge(sample(d + 0.036, sideRay))
    if (wide) {
      near = max(0, d - 0.48)
      stop = d + 0.52
      left = edge(near, 0, stop, 0.061, sideRay + 0.154)
      right = edge(near, 0, stop, 0.061, sideRay - 0.154)
    }
    // Pay for the extra ankle and landing checks only when an angled
    // descent is possible. The common flat and square approaches use the
    // same height queries as an ordinary rail, wall or step.
    if (
      !sideRay && heading === actor.facing &&
      d < 4.7 &&
      (!Number.isFinite(left + right) ||
        abs(left - d) > 0.0004 ||
        abs(right - d) > 0.0004 ||
        (options.direction !== undefined && cos(options.direction - yaw) < 0.9999999)) &&
      sample(d + 0.036, 0) < -0.115
    ) {
      const hit = probeDescent(actor, heightAt, options, d, left, right)
      if (hit) return hit
    }
    // At the end of a rail one of the two sweeps can miss. Use a
    // second point on the supported side, then validate the whole arc.
    let error
    if (Number.isFinite(left + right)) {
      error = Math.atan2(right - left, 0.308)
      const a = left - d, b = right - d
      if (solid && a+b>.01 && sample(d+.036,sideRay)>.5) {
        // On a curved lip, projecting a tangent from a glancing hit can
        // miss the whole top. Fit a circle through the measured hits and
        // check a fourth sample before using its radial direction.
        const w = .154
        const u = (2*w*w+a*a+b*b)/(2*(a+b))
        const v = (w*w+a*a-2*u*a)/(2*w)
        const check = edge(near,0,stop,.048,sideRay+.077) - d
        const residual = abs(check*(check-2*u)+.077*(.077-2*v))
        if (u>0 && residual < .006 && d+u>0) {
          const radial = Math.atan2(v+sideRay,d+u)
          const q = Math.atan2(right-left,.308)
          const round = abs(q-radial)>.028
          if (round) {
            error = radial
            sideRay = 0
            lane = 0
          }
        }
      }
    } else {
      const sign = Number.isFinite(left) ? 1 : -1
      const p = sign === 1 ? left : right
      const q = edge(near, 0, stop, 0.048, sideRay + sign * 0.056)
      if (!Number.isFinite(p + q)) return reject('uneven-face')
      error = Math.atan2(sign * (q - p), 0.098)
    }
    if (abs(error) > (wide ? 1.19 : 0.915)) return reject('uneven-face')
    if (abs(error) > 0.00025) {
      yaw += error
      c = cos(yaw)
      s = sin(yaw)
      // On a finite platform the perpendicular projection can miss
      // the end of the wall while the player's route hits the middle.
      // Measure the intended landing strip, but never commit from it.
      const along = d * cos(error) + sideRay * sin(error)
      const cross = sideRay * cos(error) - d * sin(error)
      const projected = edge(0, 0, d + 0.204, 0.136)
      const toward = options.direction ?? (options.seekClimb ? actor.facing : NaN)
      if (abs(cross) > 0.08 && cos(toward - yaw) >= climbDot &&
          (sideRay || sin(toward - yaw) * cross > 0) &&
          !(projected < along - 0.028) && ledge(sample(along + 0.048, cross)) &&
          (!Number.isFinite(projected) || projected > along + 0.028 ||
           !level(along + 0.048, sample(along + 0.048, cross), -Math.sign(cross) * 0.38))) {
        lane = cross
        d = edge(0, 0, along + 0.204, 0.136, lane)
      } else { d = projected; lane = 0 }
      if (!Number.isFinite(d)) return reject('uneven-face')
    }
  }
  const top = sample(d + 0.036, lane)
  if (!Number.isFinite(top) || abs(top) < 0.1399) return reject('height')
  const up = top > 0,
    h = abs(top),
    far = up ? edge(d + 0.036, top, d + 1.03, 0.035, lane) : Infinity
  if (Number.isNaN(far)) return reject('void')
  const rail = far < d + 0.54
  const kind = rail
    ? 'vault'
    : up
      ? h <= 0.5
        ? 'stepUp'
        : 'climb'
      : h <= 0.46
        ? 'stepDown'
        : 'drop'
  const alignStep = solid && kind === 'stepUp'
  const alignLedge = kind === 'climb' || alignStep
  if (lane && !alignLedge) return reject('uneven-face')
  const width = kind === 'vault' ? 0.76 : kind === 'climb' ? game ? 0.336 : 0.38 : alignStep ? .301 : 0.26
  const start = rail ? far : d
  const exit = rail ? 0 : top
  function fitsLip(offset) {
    // On a rounded top the outside fingers sit slightly farther in
    // than the centre of the lip. Test the actual palm depth as well.
    const support = game && kind === 'climb' ? (h > 1.56 ? .067 : .092) : .048
    for (const v of [-width, -width * 0.5, 0, width * 0.5, width])
      if (!level(d - 0.048, 0, offset + v) || !level(d + support, top, offset + v))
        return false
    return true
  }
  if (game && rail) {
    // A speed vault uses a single palm 24–28 cm off the centreline.
    // Require actual rail under that hand. The legs on the other side
    // may swing through empty space, never through a post or higher lip.
    const mid = (d + far) / 2
    function span(sign) {
      let open = false,
        usable = 0
      for (const offset of [0.058, 0.133, 0.212, 0.278, 0.362, 0.461, 0.585, 0.705, 0.802]) {
        const v = offset * sign
        if (!level(d - 0.048, 0, v) || !level(far + 0.04, 0, v)) return -1
        if (!open && level(d + 0.04, top, v) && level(mid, top, v) && level(far - 0.04, top, v)) {
          usable = offset
        } else {
          if (!level(d + 0.04, 0, v) || !level(mid, 0, v) || !level(far - 0.04, 0, v)) return -1
          open = true
        }
      }
      return usable
    }
    const l = span(1),
      r = span(-1)
    if (l < 0 || r < 0 || l + r < 0.58) return reject('uneven-face')
    // The named side leads with the leg. Its opposite hand plants.
    if (l < 0.36) {
      if (side === 'right' || r < 0.36) return reject('narrow-or-uneven')
      side = 'left'
    } else if (r < 0.36) {
      if (side === 'left') return reject('narrow-or-uneven')
      side = 'right'
    }
  } else {
    // A projected lane describes a later point in the run. From near
    // the end, find the smallest safe supporting step reachable *now*.
    if (game && alignLedge && (sideRay || !lane || d <= 1.5)) {
      if (fitsLip(0)) lane = 0
      else {
        for (let i = 1; i <= (solid && options.seekClimb ? 31 : 22) && !inset; i++) {
          const offset = i * 0.02
          if (fitsLip(offset)) inset = offset
          else if (fitsLip(-offset)) inset = -offset
        }
        if (inset) lane = 0
      }
    }
    if (!inset && !fitsLip(lane)) return reject('uneven-face')
    if (rail) {
      for (const v of [-width, -width * 0.5, 0, width * 0.5, width])
        if (!level(far - 0.039, top, v) || !level(far + 0.04, 0, v))
          return reject('narrow-or-uneven')
    }
  }
  const request = { kind, side, tempo, height: h * scale, distance: d * scale }
  if (inset) request.inset = inset * scale
  if (solid && kind === 'climb' && d < .554) request.closeFace = true
  if (rail) request.depth = (far - d) * scale
  if (game) {
    const blocked = (reason) => ({
      ok: false,
      reason,
      blocked: true,
      descending: !up,
      ahead: d * scale,
      heading: yaw,
    })
    if (!up && options.maxDrop != null && h*scale > options.maxDrop + .0001)
      return blocked('drop-limit')
    const step = kind === 'stepUp' || kind === 'stepDown'
    const allowed = options.canClimb ?? heightAt.canClimb
    const climbable = offset => {
      if (!up || !allowed) return true
      const u = d + 0.054
      for (const v of [offset - 0.25, offset, offset + 0.25])
        if (!allowed(x+(s*u+c*v)*scale,z+(c*u-s*v)*scale,y,scale)) return false
      return true
    }
    if (!climbable(lane + inset)) return blocked('not-climbable')
    if (rail && cos(yaw - actor.facing) < cos(0.548)) return reject('uneven-face')
    const forward = cos(yaw - actor.facing)
    const inputDot = Number.isFinite(options.direction) ? cos(yaw - options.direction) : 0
    if (alignLedge && !canFaceClimb(forward, inputDot)) return reject('uneven-face')
    const easy =
      (step || kind === 'drop') &&
      (walk || d < (up ? 0.96 : step ? 0.72 : 0.455)) &&
      (actor.speed / scale < 2.13 || (alignStep && d < .958))
    const take = easy
      ? kind
      : {
          vault: 'speedVault',
          stepUp: 'runUp',
          stepDown: 'runDown',
          climb: 'mantle',
          drop: 'runningDrop',
        }[kind]
    // Report a long approach before the distances overlap the action.
    // Unsupported surfaces never receive an affirmative traversal prompt.
    if (
      (rail && (h < 0.59 - 1e-6 || h > 0.92 + 1e-6 || !fitsVaultDepth(far - d))) ||
      (kind === 'climb' && h > 1.75 + 1e-6) ||
      (kind === 'drop' && h > 1.15 + 1e-6)
    )
      return blocked(rail && !fitsVaultDepth(far - d) ? 'depth' : 'height')
    const offer = { take, ahead: d * scale, heading: yaw, ...(alignStep ? { alignStep } : {}) }
    const drive = pushFrom(actor.speed / scale)
    request.heading = yaw
    request.take = easy ? { stepUp: 'walkUp', stepDown: 'walkDown', drop: 'walkOff' }[kind] : take
    if (tempo === undefined && take === 'speedVault') {
      // Keep the extra cadence of a sprint through the hand plant.
      const rush = Math.max(0, Math.min(1, (actor.speed / scale - 4.77) / 2.23))
      request.tempo = 1 + 0.061 * rush * rush * (3 - 2 * rush)
    } else if (tempo === undefined && (take === 'runUp' || take === 'runDown')) {
      // A kerb gets less of a check than a knee-high step. Two steps
      // at running speed stay on the cadence of the incoming feet.
      const pace = clamp((actor.speed / scale - 2.68) / 2.26, 0, 1)
      const low = clamp((0.49 - h) / 0.25, 0, 1)
      request.tempo = 1 + (take === 'runUp' ? 0.099 : 0.077) * pace * low + 0.025 * drive
    } else if (tempo === undefined && take === 'mantle') {
      request.tempo = 1 + 0.061 * drive
    }
    // Check the entire platform and exit, including the additional
    // displacement of the running push and the next foot strike.
    const zone = {
      speedVault: 2.32,
      runUp: 1.78 + 0.21 * drive,
      runDown: 2.22 + 0.26 * drive,
      stepUp: 0.94,
      stepDown: 0.97,
      drop: 1.58,
      mantle: 2.25 + 0.23 * drive,
      runningDrop: 3.36 + 0.46 * drive,
    }
    const first = solid && kind === 'climb' ? .074 : .055
    const count = Math.ceil((zone[take] - first) / .138)
    // Check the top independently from the run-out. A crate can fit
    // both hands and feet even if there is no room for a running stride.
    const minRoom = .70
    function roomAt(offset) {
      let last = 0
      for (let i = 0; i <= count; i++) {
        const u = first + ((zone[take] - first) * i) / count
        for (const v of [-0.28, 0, 0.28]) {
          if (!level(start + u, exit, v + offset)) {
            if (!last) return 0
            let lo = last, hi = u
            for (let i = 0; i < 8; i++) {
              const mid = (lo + hi) / 2
              if ([-.28,0,.28].every(w => level(start + mid, exit, w + offset))) lo = mid
              else hi = mid
            }
            return lo >= minRoom - .0006 ? max(minRoom,lo) : lo
          }
        }
        last = u
      }
      return Infinity
    }
    const room = roomAt(lane + inset)
    if (Number.isFinite(room)) {
      if ((kind !== 'climb' && kind !== 'stepUp') || room < minRoom) return blocked('unsafe-landing')
      request.topRoom = room * scale
    }
    // A projected lane only reserves the input. Both actual palms and
    // the entire exit still have to fit after the runner's final step.
    const oblique = alignLedge && (actor.speed / scale > 0.42
      ? inputDot >= climbDot || (options.seekClimb && !Number.isFinite(options.direction))
      : forward >= cos(standingReach) && !lane)
    const approach = () => ({
      ok: false, reason: 'approach', ...offer, ...(lane ? { lane: lane * scale } : {}),
    })
    if (d > approachRange(request.take) || (!oblique && (lane || forward < cos(0.199))))
      return approach()
    if (oblique && (actor.clip.kind === 'Turn' || forward < cos(0.034))) request.align = true
    let plan = planAction(actor, request)
    if (!plan.ok) return lane ? approach() : { ...plan, ...offer }
    if (lane && !plan.lateral) return approach()
    if (plan.lateral) {
      // Approaching the far end of the lip, shorten the supporting
      // step once before giving up. Never narrow the palm checks.
      if (!fitsLip(plan.lateral / scale)) {
        if (lane) return approach()
        request.shortPlant = true
        plan = planAction(actor, request)
        if (!plan.ok || !fitsLip(plan.lateral / scale)) return approach()
      }
      if (!climbable(plan.lateral / scale)) return blocked('not-climbable')
      const actual = roomAt(plan.lateral / scale)
      if (actual < minRoom) return blocked('unsafe-landing')
      if (actual < room) {
        request.topRoom = actual * scale
        plan = planAction(actor, request)
        if (!plan.ok) return blocked(plan.reason)
      }
    }
    if (clear && !clear(plan)) return blocked('blocked')
    return { ok: true, request, plan, ...offer }
  }
  const runout =
    kind === 'drop'
      ? 1.18 + 0.23 * Number(actor.speed > 1.35 * scale)
      : rail
        ? 0.986 + 0.179 * Number(actor.speed > 1.35 * scale)
        : 0.78 + 0.13 * Number(actor.speed > 1.35 * scale)
  for (let i = 0; i <= 9; i++)
    for (const v of [-0.24, 0, 0.24])
      if (!level(start + 0.05 + ((runout - 0.05) * i) / 9, exit, v)) return reject('unsafe-landing')
  const plan = planAction(actor, request)
  if (!plan.ok) return plan
  if (clear && !clear(plan)) return reject('blocked')
  return { ok: true, request, plan }
}
