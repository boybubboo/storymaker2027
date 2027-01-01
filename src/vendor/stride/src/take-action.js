// Play a fitted take as a controller action. Preserve the original clock and
// pose through the skill. Only the ends meet the live locomotion controller.
// +Z is the approach direction. A landing and surface are in world space.
import { Quaternion, Vector3 } from 'three'
import { approachTime, matchArrival, leavingTurn, standingReach } from './action-pace.js'
import {
  departures,
  pushWindow,
  flightCurve,
  releaseToe,
  walkingStep,
  stopStep,
} from './push-off.js'
import { sectionFor, clearLip, lip } from './ledge.js'
import { readWalk, walkOn } from './walk-on.js'
import { incoming } from './momentum.js'
import { arrival, entrySide } from './arrival.js'
import { footJoin, supportLegs } from './plant.js'
import { recording, recordingNames, travelNames, decodeTrack } from './recording.js'
const { PI, abs, sin, cos, min, max, hypot } = Math
const yAxis = new Vector3(0, 1, 0)
const clamp = (x) => min(1, max(0, x))
const smooth = (x) => ((x = clamp(x)), x * x * (3 - 2 * x))
const gate = (x, a, b) => smooth((x - a) / (b - a))
const wrap = (x) => Math.atan2(sin(x), cos(x))
const reject = (reason) => ({ ok: false, reason })
// Input blend (seconds), outgoing blend, tail in idle, gait phase,
// forward reach of an optional extra settle step, vertical correction cue.
const join = {
  speedVault: [0.192, 0.141, 0.218, 0.416],
  runUp: [0.177, 0.131, 0.201, 0.457],
  // For a standing exit, collect the trailing foot only once its
  // toe is above the lip. Until then it stays in the lower frame.
  walkUp: [0.299, 0.213, 0.148, 0.387],
  walkDown: [0.274, 0.204, 0.258, 0.374],
  // Continue past the two-foot catch into a later phase of the
  // walking stride. The extra 6.7 cm keeps the support ankle in place.
  walkOff: [0.273, 0.219, 0.26, 0.407, 0.067],
  runDown: [0.179, 0.146, 0.213, 0.384],
  mantle: [0.193, 0.131, 0.211, 0.292],
  runningDrop: [0.178, 0.139, 0.212, 0.893],
  pivot: [0.145, 0.125, 0],
  pivot180: [0.163, 0.159, 0],
  shuffle: [0.131, 0.13, 0],
  retreat: [0.143, 0.137, 0],
  vault: [0.313, 0.31, 0.29, 0.517, 0.016],
  frontVault: [0.233, 0.32, 0.21, 0.403, 0.115],
  climb: [0.302, 0.287, 0.21, 0.403, 0.066],
  highClimb: [0.26, 0.43, 0.25, 0.32, 0.16],
  stepUp: [0.338, 0.318, 0.19, 0.522, 0.035],
  curbUp: [0.26, 0.33, 0.16, 0.53, 0.12],
  stepDown: [0.268, 0.255, 0.145, 0.417, 0.206, 36, 44],
  curbDown: [0.24, 0.29, 0.18, 0.29, 0.09, 78, 90],
  drop: [0.268, 0.3, 0.18, 0.411, 0.081, 38, 50],
  turn: [0.3, 0.38, 0.07],
  reverse: [0.25, 0.36, 0.13],
  sidestep: [0.32, 0.32, 0.12],
  backstep: [0.29, 0.32, 0.12],
  crouch: [0.21, 0.3, 0.22, 0.32, 0.12],
}
const keys = {
  vault: 'Vault',
  climb: 'Climb',
  stepUp: 'StepUp',
  stepDown: 'StepDown',
  drop: 'Drop',
  turn: 'TurnInPlace',
  backstep: 'Backstep',
  sidestep: 'Sidestep',
  crouch: 'LowWalk',
}
// Blend back into the moving gait from the last planted step. The body
// can travel a little farther when leaving on a run than when stopping.
// These windows end on the last sample of the unmodified take.
const touchFrames = { speedVault: 7, runUp: 5, runDown: 7, mantle: 7, runningDrop: 6 }
const limits = {
  walkUp: [0.318, 0.87],
  walkDown: [0.202, 0.63],
  walkOff: [0.211, 0.745],
  speedVault: [0.642, 2.248],
  runUp: [0.958, 1.551],
  runDown: [0.719, 1.209],
  mantle: [0.554, 1.47],
  runningDrop: [0.452, 1.189],
  vault: [1.28, 1.98],
  frontVault: [1.12, 1.84],
  stepUp: [0.535, 0.95],
  stepDown: [0.222, 0.655],
  climb: [0.655, 1.06],
  highClimb: [0.616, 1.01],
  drop: [0.21, 0.71],
  curbUp: [0.45, 0.94],
  curbDown: [0.39, 0.84],
}
export function approachRange(take) {
  return limits[take]?.[1] ?? 0
}
// The support hand is close to the centre of the 22 cm reference rail.
// Match its centre in world space when the level and outfit scale differ.
// Bounds allow a supported palm and space behind it for the trailing shoe.
export function fitsVaultDepth(depth, scale = 1) {
  const d = depth / scale
  // The two face searches can differ by ~21 micrometres after bisection.
  return d >= 0.18 - 5e-5 && d <= 0.27 + 5e-5
}
export function planRecording(actor, input) {
  const take = input.take
  if (!recordingNames.includes(take) && !travelNames.includes(take)) return reject('unknown-take')
  if (actor.action) return reject('busy')
  // An assisted mantle has its own last supporting step. Once a turn
  // is underway it can receive the live pose and finish the rotation.
  const ledge = take === 'mantle' || take === 'walkUp' || take === 'runUp'
  const align = input.align === true && ledge
  const advancing = align && actor.speed > 0.42 * actor.scale
  const canGather = advancing && actor.time >= min(0.12, 0.25 * actor.clip.duration)
  if (
    actor.clip.kind === 'Air' ||
    (actor.clip.kind === 'Turn' && !canGather && !leavingTurn(actor, take, input.heading))
  )
    return reject('unstable')
  if (input.side !== undefined && !['left', 'right'].includes(input.side)) return reject('side')
  const tempo = input.tempo ?? 1
  if (!(Number.isFinite(tempo) && tempo >= 0.72 && tempo <= 1.32)) return reject('tempo')
  const scale = actor.scale,
    speed = actor.speed / scale
  const track = decodeTrack(take)
  const section = input.edgeDistances === undefined ? undefined : sectionFor(input, take, scale)
  if (input.edgeDistances !== undefined && !section) return reject('edge-distances')
  const descending = take === 'runDown' || take === 'runningDrop'
  const near = descending && speed > 2.1
  const slow = readWalk(actor, take, input, track, tempo)
  const lead = input.side ?? slow?.side ?? entrySide(actor, track.clip)
  let movie
  try {
    movie = recording(actor, {
      take,
      side: lead,
      tempo,
      incoming: speed,
      height: input.height,
      distance: input.distance,
    })
  } catch (error) {
    if (error instanceof RangeError && error.reason) return reject(error.reason)
    throw error
  }
  const p = movie.plan
  const { angle, side, kind } = p
  if (input.kind && input.kind !== kind) return reject('kind')
  if (!p.height && speed > 0.54) return reject('slow-down')
  const distance = input.distance ?? p.distance
  const height = input.height ?? p.height
  const depth = input.depth ?? p.depth
  if (!Number.isFinite(distance) || distance < 0) return reject('distance')
  if (limits[take]) {
    const [lo, hi] = limits[take]
    const limit = input.closeFace && take === 'mantle' && speed < 1.4 ? .32 : lo
    if (distance < (near ? 0.263 : limit) * scale - 1e-5 || distance > hi * scale + 1e-5)
      return reject('distance')
  } else if (abs(distance - p.distance) > 1e-4) return reject('distance')
  const allowance =
    take === 'drop' ? 0.218 : take === 'stepDown' ? 0.151 : take === 'curbDown' ? 0.027 : 0.001
  if (!Number.isFinite(height) || height < 0 || abs(height - p.height) > allowance * scale)
    return reject('height')
  const rail = take === 'speedVault'
  if (
    !Number.isFinite(depth) ||
    (rail ? !fitsVaultDepth(depth, scale) : abs(depth - p.depth) > 0.001 * scale)
  )
    return reject('depth')
  if (
    input.angle !== undefined &&
    (!Number.isFinite(input.angle) || abs(input.angle - angle) > 1e-5)
  )
    return reject('angle')
  const yaw = input.heading ?? actor.facing
  const entryYaw = wrap(actor.facing - yaw)
  const turnLimit = advancing ? PI / 2 + 0.0051 : align ? standingReach : 0.2
  if (!Number.isFinite(yaw) || abs(entryYaw) > turnLimit) return reject('heading')
  if (slow?.inside) return reject('foot-at-edge')
  const anchor =
    distance - p.distance + (rail && abs(depth - p.depth) > 1e-4 ? 0.5 * (depth - p.depth) : 0)
  const lift = p.landing.y < 0 ? -height : p.landing.y > 0 ? height : 0
  const travel = p.landing.clone()
  // Continue the incoming tangent and take the weight onto the
  // supporting leg. The lateral velocity falls to zero before the
  // first palm can plant, so the rest of the take has fixed anchors.
  const turnIn = ledge && (take === 'mantle' || align) && abs(entryYaw) > 0.00025 ? entryYaw : 0
  const gatherTime = (input.shortPlant ? 0.132 : 0.171) / tempo
  const inset = input.inset ?? 0
  if (!Number.isFinite(inset) || abs(inset) > 0.621 * scale || (inset && !ledge))
    return reject('inset')
  const tangent = advancing ? speed * sin(turnIn) : 0
  const lateral = inset || max(-0.33, min(0.33, tangent * gatherTime * 0.4)) * scale
  travel.x += lateral
  travel.y = lift
  travel.z += anchor
  let compact = 0
  if (input.topRoom !== undefined) {
    const room = input.topRoom / scale
    if (!['mantle','walkUp','runUp'].includes(take) || !Number.isFinite(room) || room < .70) return reject('top-room')
    const stop = distance + min(take === 'walkUp' ? .4 : .82, room * 0.5) * scale
    compact = max(0, travel.z - stop)
    travel.z -= compact
  }
  // A turn about the feet need not drift down the deck on every repeat.
  if (kind === 'turn') travel.set(0, 0, 0)
  if (kind === 'sidestep') travel.z = 0
  if (kind === 'backstep') travel.x = 0
  const [enter, leave, tail, phase, advance = 0] = join[take]
  const ratio = clamp(speed / ((p.gait === 'Walk' ? 1.09 : 4.96) * tempo))
  const walkIn =
    take === 'speedVault'
      ? gate(distance / scale, 0.64, 1.44)
      : take === 'mantle'
        ? gate(distance / scale, 0.55, 0.98)
        : 1
  const pause =
    p.game && height ? (enter * (0.31 + 0.69 * walkIn) * (1 - ratio)) / (1 + ratio) / tempo : 0
  // When turning off a narrow platform, the approaching stride can
  // already be under way. Join the take at the corresponding point.
  // Subtract the same time from the lead so the inertial blend retains
  // its full duration and the rest of the take stays at native speed.
  const skip = near ? min(0.152, max(0, -anchor / scale - 0.092) / 3.73) / tempo : 0
  const baseLead = slow
    ? min((0.96 * enter) / tempo, max(pause, slow.entry - enter / tempo, (0.86 * anchor) / scale))
    : p.game && height
      ? matchArrival(movie, anchor, speed, enter / tempo + skip, pause) - skip
      : pause
  // Let the final step absorb a larger change of direction. The
  // recording runs on its original clock from first contact onward.
  const leadIn = turnIn || inset
    ? max(baseLead, abs(turnIn) / 5.1 - enter / tempo, abs(inset) / (1.27 * scale) - enter / tempo)
    : baseLead
  const origin = actor.position.clone()
  const landing = travel.applyAxisAngle(yAxis, yaw).add(origin)
  return Object.freeze({
    ok: true,
    rate: p.rate,
    game: p.game,
    gait: p.gait,
    key: keys[kind],
    kind,
    take,
    tempo,
    angle,
    yaw,
    ...(compact ? { compact } : {}),
    ...(turnIn || inset ? { turnIn, lateral, gatherTime } : {}),
    ...(inset ? { inset, tangent } : {}),
    section,
    origin: Object.freeze({ ...origin }),
    landing: Object.freeze({ ...landing }),
    side,
    scale,
    speed,
    distance,
    height,
    depth,
    anchor,
    extraY: p.game ? 0 : lift - p.landing.y,
    enter: enter / tempo + skip,
    skip,
    leave: leave / tempo,
    duration: p.duration + (compact ? 0 : tail / tempo) + leadIn,
    movieDuration: p.duration,
    leadIn,
    plantTime: slow?.land,
    phase: !compact && phase !== undefined ? (phase + (p.mirrored ? 0.5 : 0)) % 1 : null,
    advance: advance * scale,
    clearance: compact ? 0 : departures[take] ? 0.175 * scale : advance * scale,
    carry: 0,
  })
}
function extract(actor, pose, offset) {
  const q = {}
  for (const b of actor.bones) {
    const v = pose.q[b.name]
    q[b.name] = b.name === 'Hips' ? v.clone() : pose.q[b.parent.name].clone().invert().multiply(v)
  }
  return { q, hips: pose.p.Hips.clone().sub(offset) }
}
export function recordedAction(actor, rig, plan, start, elapsed = 0, saved) {
  const { take, kind, scale, origin, angle, yaw, movieDuration: span, duration, leadIn } = plan
  const movie = recording(actor, {
    take,
    side: plan.side,
    tempo: plan.tempo,
    incoming: plan.speed,
    height: plan.height,
    distance: plan.distance,
    gripDepth: plan.depth / scale,
  })
  const initial = extract(actor, start, new Vector3())
  const momentum = saved ? saved.momentum : incoming(actor, plan, initial, start)
  const inertia = new Quaternion()
  const target = new Vector3().subVectors(plan.landing, origin).applyAxisAngle(yAxis, -yaw)
  const displacement = target.clone().divideScalar(scale)
  const clip = { kind: 'Action', key: plan.key, duration }
  const rawEnd = movie.plan.landing.clone().multiplyScalar(scale / actor.scale)
  const correction = target.clone().sub(rawEnd)
  // Keep the original wall, wrist and knee registration through the pull.
  if (plan.compact) correction.z += plan.compact
  const skip = plan.skip ?? 0
  const intro = plan.enter + leadIn
  // A standing finish uses one extra step. Integrate the speed change
  // over the tail, so the root never has to stop on a single frame.
  // Save the real standing target before arrival() samples the incoming
  // track on this skeleton. Otherwise stopping lands in the first pose
  // of the crossing and the next update snaps straight to idle.
  const standing = saved?.finish ?? rig.snapshot(displacement, angle)
  const easeIn = plan.game
    ? arrival(actor, movie, initial, momentum, intro, 1 - (2 * (leadIn + skip)) / intro, skip)
    : null
  const brake = plan.game && plan.height ? duration - span - leadIn : 0
  const pushTime = max(brake, pushWindow(plan))
  let outro = plan.leave,
    extra = 0,
    settle,
    catchFoot,
    transfer,
    drive
  const axis = new Quaternion().setFromAxisAngle(yAxis, yaw)
  let finish,
    terminal,
    status,
    exit,
    decided = false,
    velocity = 0,
    speed = saved?.speed ?? plan.speed
  const hip = actor.byName.Hips,
    stable = new Vector3(),
    current = new Vector3()
  const sampleRoot = () => current.copy(actor.position).multiplyScalar(scale / actor.scale)
  const { values, frames } = movie.track
  const stride = values.length / frames
  const baseV = (values[stride + 2] - values[2]) * scale * plan.rate * plan.tempo
  const velocityChange = Math.max(
    -1.8,
    Math.min(
      3.65,
      (momentum?.velocity.z ?? plan.speed * scale) - baseV * (1 - (2 * (leadIn + skip)) / intro),
    ),
  )
  // Close approaches from rest have less space than the running take.
  // Integrate the two boundary speeds across the available distance. If a
  // cubic would reverse, split it into two nonnegative velocity lobes.
  function gather() {
    if (!plan.game || !plan.height) return null
    const row = new Float32Array(stride)
    const forward = (t) => (movie.track.read(t / span, row)[2] - values[2]) * scale + correction.z
    const z = forward(plan.enter)
    if (z <= 0.002 * scale) return null
    const delta = 0.35 / (plan.rate * plan.tempo)
    const outgoing = max(
      0,
      (forward(plan.enter + delta) - forward(plan.enter - delta)) / (2 * delta),
    )
    const approaching = max(0, momentum?.velocity.z ?? plan.speed * scale)
    const a = (approaching * intro) / z,
      b = (outgoing * intro) / z,
      n = a + b
    return n <= 3
      ? (u) => z * (smooth(u) + u * (1 - u) * (a * (1 - u) - b * u))
      : (u) => (z * (a * (1 - (1 - u) ** n) + b * u ** n)) / n
  }
  const pull = gather()
  const trim = take === 'stepDown' ? 0.222 : 0
  let exitPoint,
    goal = target
  function refresh(pose) {
    finish = pose ?? rig.snapshot(displacement, angle)
    terminal = extract(actor, finish, displacement)
  }
  refresh(standing)
  const feet = supportLegs(actor)
  const aim = new Vector3()
  const before = actor.position.clone()
  const reachDuration = take === 'frontVault' ? 0.261 : plan.enter
  const sweep = (time, clock) => {
    const move = plan.lateral || 0
    if (plan.inset) {
      // Close the last hand width during the approach, before the palm
      // takes load. Keep the initial sideways velocity but bound overshoot.
      const t = clamp(clock === undefined ? time / plan.enter : clock / intro)
      const tangent = max(-0.35, min(0.35, (plan.tangent * intro * scale) / move))
      return (correction.x - move) * smooth(time / span) +
        move * (smooth(t) + tangent * t * (1 - t) ** 2)
    }
    clock ??= time
    const t = move ? clamp(clock / plan.gatherTime) : 0
    return (correction.x - move) * smooth(time / span) + move * t * (2.5 - t * (2 - 0.5 * t))
  }
  // Sample *future* endpoints once. Chasing a time-varying ankle during a
  // fast swing can double its speed near the middle of a rotation blend.
  const solesAt = (time, ball = false) => {
    movie.sample(time / span)
    return feet.map((leg) => {
      leg.read()
      const sole = ball ? leg.ball(new Vector3()) : leg.ankle.clone()
      sole.y = leg.floor()
      sole.multiplyScalar(scale / actor.scale)
      if (kind === 'turn' || kind === 'sidestep') sole.z += correction.z * smooth(time / span)
      else sole.z += correction.z * gate(time, 0, reachDuration)
      sole.x += sweep(time)
      return sole
    })
  }
  const walk = plan.plantTime !== undefined
  const end = solesAt(plan.enter, walk),
    pre = solesAt(plan.enter - 1 / 120, walk)
  // The first contact often happens five frames before the rest of the
  // pose converges. Let the shoe land while the shoulders are still turning.
  const touch = touchFrames[take] / (plan.rate * plan.tempo)
  const contacts = touch ? solesAt(touch) : null
  const braced = plan.game && (kind === 'vault' || kind === 'climb')
  const runningStep = take === 'runUp' || take === 'runDown' || take === 'runningDrop'
  const paths = walk
    ? null
    : feet.map((leg, i) => {
        const from = new Vector3(...start.feet[i ? -1 : 1].at).multiplyScalar(scale)
        const v = end[i].clone().sub(pre[i]).multiplyScalar(120)
        v.clampLength(0, (plan.game ? 8.4 : 4) * scale)
        if (end[i].y < 0.008 * scale) v.y = 0
        // A near-straight leg magnifies tiny changes in ankle distance. While
        // the boot is free, keep the knee bend from the entering performance.
        // A short gather at a hand support can also arrive on a low heel.
        const thigh = start.p[leg.side + 'UpLeg'],
          shin = start.p[leg.side + 'Leg'],
          foot = start.p[leg.side + 'Foot']
        const slack = thigh.distanceTo(shin) + shin.distanceTo(foot) - thigh.distanceTo(foot)
        const landing = end[i].y < 0.013 * scale
        const lift = from.y / scale
        let release = 1
        if (landing) release = braced ? 1 - gate(lift, 0.044, 0.065) : 0
        leg.free =
          plan.game && plan.height
            ? gate(lift, 0.004, 0.028) * (1 - gate(slack, 0.03, 0.115)) * release
            : 0
        leg.delay = min((landing ? 0.105 : 0.153) / plan.tempo, intro * 0.81)
        const incomingVelocity = momentum?.feet[i]
        if (contacts && end[i].y < 0.009 * scale && contacts[i].y < 0.014 * scale) {
          const step = contacts[i]
          step.z += correction.z * (1 - gate(touch, 0, reachDuration))
          const distance = from.distanceTo(step) / scale
          const loaded = 1 - gate(from.y / scale, 0.006, 0.068)
          const when = max(
            touch + leadIn,
            distance / (5.08 * plan.tempo),
            intro * (0.48 + 0.42 * loaded),
          )
          if (when < intro - 0.012 / plan.tempo) {
            const velocity = incomingVelocity?.clone()
            if (velocity)
              velocity.y = max((-2.15 * max(0, from.y)) / when, min(velocity.y, 0.65 * scale))
            // On a late press there may be just one frame between touching
            // down and rolling forward. Integrate half the exit speed and
            // bound any additional displacement by time squared. The cubic
            // then has finite acceleration even at a very short contact.
            const sweep = intro - when
            const meetPoint = end[i].clone().addScaledVector(v, -0.5 * sweep)
            const residual = step.clone().sub(meetPoint)
            const length = residual.length(),
              room = scale * 10 * sweep * sweep
            if (length > 0)
              step
                .copy(meetPoint)
                .addScaledVector(residual, (room * Math.tanh(length / room)) / length)
            step.y = max(0, step.y)
            const meet = footJoin(from, step, when, scale, undefined, velocity, 0.2 + 0.8 * loaded)
            const roll = footJoin(step, end[i], intro - when, scale, v, undefined, 0)
            return (time, out) => (time < when ? meet(time, out) : roll(time - when, out))
          }
        }
        // The free boot is already moving into a lifted target. A second
        // full lifting arc doubles the early knee flexion on steps and drops.
        const arc = runningStep && !landing ? 0.32 : 1
        return footJoin(from, end[i], intro, scale, v, incomingVelocity, arc)
      })
  const terrain = walk
    ? walkOn(actor, plan, feet, start, end, pre, momentum, axis, origin, intro)
    : null
  actor.position.copy(before)
  function launch(at) {
    const delta = 1 / (plan.rate * plan.tempo)
    const row = new Float32Array(stride)
    const forward = (t) => (movie.track.read(t / span, row)[2] - values[2]) * scale + correction.z
    return { z: forward(at), initial: (forward(at + delta) - forward(at - delta)) / (2 * delta) }
  }
  // The captured pull has two palm plants and a high leading knee.
  // Once the last palm is unloaded, collect the trailing foot on the
  // measured top instead of playing the two running strides past it.
  if (plan.compact) {
    const event = span * (take === 'runUp' ? .595 : take === 'walkUp' ? .80 : .65)
    outro = span - event
    const from = solesAt(event)
    const after = solesAt(event + 1 / 240)
    actor.position.copy(before)
    const stance = from[0].y < from[1].y ? 0 : 1
    drive = { ...launch(event), window: outro }
    settle = from.map((at, i) => {
      const end = new Vector3(...finish.feet[i ? -1 : 1].at).multiplyScalar(scale)
      const planted = i === stance
      const delay = planted ? 0.49 * outro : 0
      const span = planted ? outro - delay : 0.52 * outro
      const v = planted ? new Vector3() : after[i].sub(at).multiplyScalar(240).clampLength(0, 4 * scale)
      at.y = max(0, at.y - target.y)
      end.y = 0
      const step = footJoin(at, end, span, scale, undefined, v, planted ? 0.72 : 0.35)
      return (t, out) => {
        step(clamp((t - delay) / span) * span, out)
        out.y += target.y
      }
    })
  }
  function follow(next, v, poseAtExit) {
    decided = true
    if (!next) {
      if (brake > 0) {
        extra = brake
        outro = 2 * brake
        const event = span - brake
        const base = actor.position.clone()
        const feet0 = solesAt(event)
        const feet1 = solesAt(event + 1 / 240)
        actor.position.copy(base)
        const support = plan.phase < 0.5 ? 1 : 0
        if (departures[take]) {
          drive = { ...launch(event), window: outro }
          const [name, offset] = actor.soleMarkers[(1 - support) * 3 + 1]
          const plant = new Vector3()
            .fromArray(offset)
            .applyQuaternion(finish.q[name])
            .add(finish.p[name])
            .multiplyScalar(scale)
            .applyQuaternion(axis)
            .add(origin)
          const leg = feet[1 - support]
          const first = (t) => {
            movie.sample(t / span)
            return leg
              .ball(new Vector3())
              .multiplyScalar(scale / actor.scale)
              .add(correction)
              .applyQuaternion(axis)
              .add(origin)
          }
          const start = first(event)
          const velocity = first(event + 1 / 240)
            .sub(start)
            .multiplyScalar(240)
          actor.position.copy(base)
          catchFoot = stopStep(take, support, plant, start, velocity, outro, scale)
        }
        settle = feet0.map((at, i) => {
          const goal = new Vector3(...finish.feet[i ? -1 : 1].at).multiplyScalar(scale)
          const speed = feet1[i]
            .clone()
            .sub(at)
            .multiplyScalar(240)
            .clampLength(0, 6.4 * scale)
          const swing = i === (plan.phase < 0.5 ? 0 : 1)
          const wait = catchFoot?.delay ?? 0.225
          const delay = swing ? 0 : wait * outro
          const span = swing ? (catchFoot?.land ?? 0.586 * outro) : outro - delay
          at.y -= target.y
          goal.y -= target.y
          if (!swing || at.y < 0.011 * scale) speed.set(0, 0, 0)
          const step = footJoin(
            at,
            goal,
            span,
            scale,
            undefined,
            speed,
            catchFoot && swing ? 0.18 : 1,
          )
          return (t, out) => {
            let u = clamp((t - delay) / span)
            if (catchFoot && !swing) u += 0.68 * u * u * (1 - u)
            step(u * span, out)
            out.y += target.y
          }
        })
      }
      return
    }
    velocity = v
    exit = next
    if (brake > 0 && plan.gait !== 'Walk' && next.key === 'Walk') {
      const ratio = clamp(v / (4.96 * scale * plan.tempo))
      extra = (brake * (1 - ratio)) / (1 + ratio)
      outro = brake + extra
    }
    clip.duration = span + leadIn - trim + extra
    goal = target.clone()
    goal.z += plan.advance
    const cue = departures[take]
    refresh(poseAtExit)
    if (cue) {
      // Read the incoming speed and support once, before resampling the
      // destination pose on every tick. All anchors are in world space.
      const running = next.key === 'Run'
      const at = span - (running ? pushTime : brake)
      const delta = 1 / (plan.rate * plan.tempo)
      const { z, initial } = launch(at)
      const base = actor.position.clone()
      const i = plan.phase < 0.5 ? 1 : 0
      const world = (point) =>
        point
          .multiplyScalar(scale / actor.scale)
          .add(correction)
          .applyQuaternion(axis)
          .add(origin)
      movie.sample(at / span)
      const point = world(feet[i].toe(new Vector3()))
      if (running) {
        // Build speed while the foot can still push. If the requested
        // stride would pass the checked landing zone, use a slightly
        // shorter last step, never a longer unchecked reach.
        const average = initial + (v - initial) * cue.share
        if (kind !== 'climb' && average > 0) {
          const room = (goal.z + plan.clearance - z) / average
          extra = max(-0.04 / plan.tempo, min(0, room - pushTime))
          clip.duration += extra
        }
        const window = pushTime + extra
        goal.z += min(plan.clearance, max(0, z + window * average - goal.z))
        drive = { z, window, initial, curve: flightCurve(plan, initial, v) }
        if (kind !== 'climb') drive.hold = { i, point, cue }
      } else {
        drive = { z, initial, window: outro }
        const leg = feet[1 - i]
        const [name, offset] = actor.soleMarkers[leg.i * 3 + 1]
        const first =
          saved?.plant ??
          new Vector3()
            .fromArray(offset)
            .applyQuaternion(finish.q[name])
            .add(finish.p[name])
            .sub(displacement)
            .multiplyScalar(actor.scale)
            .add(goal)
            .applyQuaternion(axis)
            .add(origin)
        const start = world(leg.ball(new Vector3()))
        movie.sample((at + delta * 0.25) / span)
        const speed = world(leg.ball(new Vector3()))
          .sub(start)
          .multiplyScalar(4 / delta)
        transfer = walkingStep(take, i, point, start, speed, first, outro, scale)
      }
      actor.position.copy(base)
    }
    exitPoint = goal.clone().applyQuaternion(axis).add(origin)
    if (drive && kind === 'climb' && !transfer) {
      // The trailing foot is still supporting body weight while the next
      // stride begins. Roll about its toe until the sole clears the deck.
      const base = actor.position.clone()
      movie.sample(1 - drive.window / span)
      let shift = 0
      drive.pins = feet.map((leg) => {
        const at = leg.toe(new Vector3()).multiplyScalar(scale / actor.scale)
        if (abs(at.y - target.y) > 0.019 * scale) return
        // The run reaches this same toe on a different clock. Share the
        // signed error between push distance and the phase of the stride.
        // Respect the landing clearance the host tested on approach.
        const [name, offset] = actor.soleMarkers[leg.i * 3 + 2]
        const toe = new Vector3()
          .fromArray(offset)
          .applyQuaternion(finish.q[name])
          .add(finish.p[name])
          .sub(displacement)
          .multiplyScalar(actor.scale)
          .add(goal)
        const error = at.z + correction.z - toe.z
        // A copied action already has a final gait clock and push distance.
        const push =
          saved?.push ??
          max(
            target.z - goal.z,
            min(
              plan.clearance + target.z - goal.z,
              Math.tanh(error / (0.082 * scale)) * 0.052 * scale,
            ),
          )
        goal.z += push
        drive.push = push
        exitPoint.copy(goal).applyQuaternion(axis).add(origin)
        shift = max(-0.012, min(0.011, (push - error) / (4.96 * scale)))
        return at.add(correction).applyQuaternion(axis).add(origin)
      })
      actor.position.copy(base)
      return shift
    }
  }
  function supportAt(x, z) {
    if (!plan.height) return actor.groundAt?.(x, z, origin.y) ?? origin.y
    const forward = (x - origin.x) * sin(yaw) + (z - origin.z) * cos(yaw)
    if (plan.section) {
      const across = ((x - origin.x) * cos(yaw) - (z - origin.z) * sin(yaw)) / scale
      return forward < lip(plan.section, across) * scale ? origin.y : plan.landing.y
    }
    if (forward < plan.distance) return origin.y
    if (kind === 'vault') return origin.y + (forward < plan.distance + plan.depth ? plan.height : 0)
    return plan.landing.y
  }
  const rollAxis = new Vector3(cos(yaw), 0, -sin(yaw))
  const prev = new Vector3()
  function gateTime(t, start, width) {
    const u = clamp((t - start) / width)
    return u * u * u * (2 - u)
  }
  function sample(dt, probe = false) {
    prev.copy(actor.position)
    elapsed = Math.min(duration, elapsed + dt)
    const u = clamp(elapsed / intro)
    const approach = skip + approachTime(elapsed, plan.enter - skip, leadIn + skip)
    const slow =
      extra < 0
        ? gate(approach, span - pushTime, span + extra)
        : extra
          ? gateTime(approach, span - brake, brake + extra)
          : 0
    const t = min(1, (approach - extra * slow) / span)
    const state = movie.sample(t)
    sampleRoot()
    const entering = 1 - smooth(elapsed / intro)
    const remaining = clip.duration - elapsed
    const leaving = 1 - smooth(remaining / outro)
    const [, , , , , dropStart, dropEnd] = join[take]
    const groundShift = plan.extraY ? gate(state.frame, dropStart, dropEnd) : 0
    current.y += plan.extraY * groundShift
    // Register the take to a measured lip. Absorb approach error before
    // takeoff. Camera and rig use one root, even across a right-hand turn.
    const reach = gate(approach, 0, reachDuration)
    current.z += correction.z * (kind === 'turn' || kind === 'sidestep' ? smooth(t) : reach)
    current.x += plan.lateral ? sweep(approach, elapsed) : correction.x * smooth(t)
    // Resolve camera elevation separately from compression at the knees.
    // Keep the same hip position in world space.
    const floorY =
      target.y *
      (plan.game
        ? kind === 'drop'
          ? gate(t, 0.27, 0.71)
          : kind === 'climb'
            ? gate(t, 0.203, 0.816)
            : kind === 'stepDown'
              ? gate(t, 0.277, 0.673)
              : gate(t, 0.236, 0.727)
        : kind === 'stepUp'
          ? gate(state.frame, 29, 51)
          : kind === 'climb'
            ? gate(t, 0.27, 0.89)
            : kind === 'drop'
              ? gate(state.frame, 37, 51)
              : kind === 'stepDown'
                ? gate(state.frame, 22, 40)
                : smooth(t))
    hip.position.y += (current.y - floorY) / actor.scale
    current.y = floorY
    const heading =
      kind === 'turn'
        ? angle *
          (plan.game
            ? gate(t, 0.12, 0.855)
            : take === 'turn'
              ? gate(state.frame, 34, 59)
              : gate(state.frame, 76, 109))
        : 0
    if (entering > 0 && easeIn) {
      easeIn(elapsed)
      if (plan.height) current.z += velocityChange * elapsed * (1 - clamp(elapsed / intro)) ** 2
    } else if (entering > 0 || leaving > 0) {
      // Work in local joint axes so the recorded middle is unmodified.
      const pose = entering > 0 ? initial : terminal
      const k = entering + leaving
      hip.position.lerp(pose.hips, k)
      for (const b of actor.bones) b.quaternion.slerp(pose.q[b.name], k)
      if (entering > 0) {
        if (momentum) {
          const duration = Math.min(0.194, intro)
          const residual = elapsed * (1 - clamp(elapsed / duration)) ** 3
          hip.position.addScaledVector(momentum.hips, residual)
          for (const b of actor.bones) {
            const twist = momentum.spin[b.name]
            if (twist)
              b.quaternion.multiply(inertia.setFromAxisAngle(twist.axis, twist.speed * residual))
          }
        }
        if (plan.height) current.z += velocityChange * elapsed * (1 - clamp(elapsed / intro)) ** 2
      }
      if (leaving > 0) {
        stable.copy(goal)
        stable.z -= remaining * velocity
        current.lerp(stable, extra > 0 ? 1 - smooth(remaining / (0.086 / plan.tempo)) : leaving)
      }
    }
    if (catchFoot && leaving > 0)
      hip.position.y -= catchFoot.lower(1 - remaining / outro) / actor.scale
    if (transfer && leaving > 0) hip.position.y -= transfer.lower(remaining / outro) / actor.scale
    if (pull && entering > 0) current.z = pull(u)
    if (drive && remaining < drive.window) {
      const { z, initial, window } = drive
      const u = 1 - remaining / window
      current.z =
        z + (goal.z - z) * smooth(u) + window * u * (1 - u) * (initial * (1 - u) - velocity * u)
      if (plan.compact) {
        const length = goal.z - z
        const slope = window * initial / max(0.001, length)
        if (slope > 3) current.z = goal.z - length * (1 - u) ** slope
      }
      if (drive.curve) drive.lift = drive.curve(u, current, hip, actor.scale)
    }
    // A blended orientation must not drive the support shoe through the
    // deck. At take height there is no extra IK on the recorded arm or leg.
    actor.position.copy(current).applyQuaternion(axis).add(origin)
    actor.root.position.copy(actor.position)
    actor.root.quaternion.copy(axis)
    actor.root.scale.setScalar(actor.scale)
    actor.root.updateMatrixWorld(true)
    if (terrain) {
      for (const leg of feet) leg.read()
      const depth = terrain.approach(elapsed, state.frame, probe)
      if (probe) return depth
    }
    const footErrors = []
    for (const leg of feet) {
      if (!terrain) leg.read()
      if (!terrain && entering > 0) {
        paths[leg.i](elapsed, aim).applyQuaternion(axis).add(origin)
        const gap = max(0, aim.y - origin.y)
        aim.y += leg.ankle.y - leg.floor()
        leg.goal.copy(aim)
        if (leg.free && elapsed < leg.delay) {
          const target = leg.goal.distanceTo(leg.root)
          const delta = leg.ankle.distanceTo(leg.root) - target
          const weight = leg.free * (1 - smooth(elapsed / leg.delay))
          const limit = delta > 0 ? min(gap * 0.84, 0.022 * scale) : 0.022 * scale
          if (limit > 1e-8 && target > 1e-5)
            leg.goal.addScaledVector(
              aim.sub(leg.root),
              (weight * limit * Math.tanh(delta / limit)) / target,
            )
        }
      }
      if (leg.i === drive?.hold?.i && remaining < drive.window)
        releaseToe(leg, drive, state.frame, remaining, plan.tempo, rollAxis, aim)
      const pin = drive?.pins?.[leg.i]
      if (pin && remaining < drive.window) {
        leg.goal.y -= (drive.lift || 0) * gate(state.frame, 80, 77)
        const w = gate(drive.window - remaining, 0, 0.025 / plan.tempo)
        leg.toe(aim).sub(pin).setY(0)
        // The toe rolls forward first. Carry its lateral support into
        // the next stride instead of jerking across to the gait's width.
        const release = 1 - gate(remaining, 0, 0.042 / plan.tempo)
        const forward = aim.x * sin(yaw) + aim.z * cos(yaw)
        aim.x -= release * forward * sin(yaw)
        aim.z -= release * forward * cos(yaw)
        aim.clampLength(0, 0.064 * scale)
        leg.goal.addScaledVector(aim, -w)
      }
      if (transfer && leaving > 0) transfer.place(leg, remaining / outro, exitPoint.y, aim)
      if (settle && leaving > 0) {
        settle[leg.i](outro - remaining, aim)
        aim.applyQuaternion(axis).add(origin)
        aim.y += leg.ankle.y - leg.floor()
        leg.goal.copy(aim)
        catchFoot?.place(leg, 1 - remaining / outro, aim)
      }
      if (plan.section) clearLip(plan, leg.i, state.frame, leg.goal, rollAxis)
      if (take === 'stepDown') {
        const trailing = plan.side === 'left' ? 1 : 0
        if (leg.i === trailing) {
          const up = gate(state.frame, 35, 39) * (1 - gate(state.frame, 42, 46))
          leg.goal.y += up * max(0, -plan.extraY * 0.83)
        }
      }
      // Between the standing and running approaches, interpolation of
      // joint angles can put an unloading toe under the floor. Correct
      // just that ankle. Raising the hips would lift the bracing palm.
      if (braced && state.frame < 32) {
        const gap = leg.goal.y - leg.ankle.y + leg.floor() - origin.y
        if (gap < 0) leg.goal.y -= gap
      }
      // Ease into extension during the landing swing. Return to the
      // contact tolerance before the first loaded frame.
      let margin = 0
      if (runningStep && entering > 0) {
        const gap = (leg.goal.y - leg.ankle.y + leg.floor() - origin.y) / scale
        margin = 0.019 * gate(gap, 0, 0.067) * gate(u, 1, 0.65)
      }
      footErrors.push(leg.solve(margin))
    }
    const adjust = entering > 0 || leaving > 0 || plan.extraY
    const below = [Infinity, Infinity],
      planes = [-Infinity, -Infinity]
    for (const [name, point] of actor.soleMarkers) {
      const leg = name[0] === 'L' ? 0 : 1
      stable.fromArray(point).applyMatrix4(actor.byName[name].matrixWorld)
      const y = supportAt(stable.x, stable.z)
      const clearance = stable.y - y
      if (clearance < below[leg]) {
        below[leg] = clearance
        planes[leg] = y
      }
    }
    const low = min(...below)
    if (adjust && low < -0.0001) {
      const rise = Math.min(-low, 0.085 * scale)
      hip.position.y += rise / actor.scale
      actor.root.updateMatrixWorld(true)
      below[0] += rise
      below[1] += rise
    }
    if (dt > 0) speed = hypot(prev.x - actor.position.x, prev.z - actor.position.z) / dt
    // The blended hips already contain the remainder of the turn.
    // Move it onto the root as well, keeping every joint's world pose
    // identical while the camera and facing follow the actual swivel.
    const swivel = plan.turnIn ? plan.turnIn * (1 - smooth(u)) : 0
    if (swivel) {
      inertia.setFromAxisAngle(yAxis, swivel)
      actor.root.quaternion.multiply(inertia)
      inertia.invert()
      hip.position.applyQuaternion(inertia)
      hip.quaternion.premultiply(inertia)
      actor.root.updateMatrixWorld(true)
    }
    const holds = state.holds.map((h) => ({
      ...h,
      position: actor.byName[h.side === 'left' ? 'LeftHand' : 'RightHand'].getWorldPosition(
        new Vector3(),
      ),
    }))
    status = {
      ...state,
      kind,
      plan,
      elapsed,
      duration: clip.duration,
      progress: elapsed / clip.duration,
      takeProgress: state.progress,
      landing: exitPoint ?? plan.landing,
      phase: approach >= span ? (exit ? 'Stride' : 'Settle') : state.phase,
      heading: yaw + heading + swivel,
      exit: exit?.key ?? 'Idle',
      catching: !!(settle || transfer) && leaving > 0,
      speed,
      holds,
      load: below.map((x) => 1 - gate(x / actor.scale, 0.004, 0.055)),
      error: { feet: footErrors, hands: [0, 0] },
    }
  }
  // Fit the pelvis once at the start of the step. The planning samples
  // only read the pose and the two unconstrained foot targets above.
  if (terrain) {
    const t0 = elapsed
    terrain.prepare((t) => {
      elapsed = t
      return sample(0, true)
    })
    elapsed = t0
    actor.position.copy(before)
  }
  return {
    plan,
    clip,
    sample,
    refresh,
    follow,
    supportAt,
    choose(dt) {
      return (
        !decided &&
        plan.phase != null &&
        elapsed + dt >= span + leadIn - trim - max(outro, pushTime) - 0.002
      )
    },
    get leave() {
      return outro
    },
    get pins() {
      return drive?.pins
    },
    get landing() {
      return exitPoint ?? plan.landing
    },
    get status() {
      return status
    },
    get left() {
      return clip.duration - elapsed
    },
    snapshot: () => ({
      plan,
      start,
      momentum,
      elapsed,
      exit,
      decided,
      velocity,
      speed,
      push: drive?.push,
      plant: transfer?.first,
      style: actor.style,
      finish,
    }),
    restoreExit() {
      if (saved?.decided) follow(saved.exit, saved.velocity, saved.finish)
    },
  }
}
