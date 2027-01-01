// Match current input to the obstacle actually in front of this actor.
// The host still owns collision. A heightfield query or a game-specific
// sweep supplies the same {take, ahead, heading, ok, plan, request} result.
import { shortDrive, extraReach, gatherHeight, leavingTurn, climbDot, canFaceClimb, standingReach } from './action-pace.js'
const { min, max, abs, hypot, sin, cos } = Math
const steps = { walkUp: 'stepUp', walkDown: 'stepDown', walkOff: 'drop' }
const walkingPhase = { stepUp: 0.55, stepDown: 0.622, drop: 0.568 }
export const marks = {
  barrier: 1.7,
  drop: 0.51,
  stepUp: 0.598,
  stepDown: 0.378,
  speedVault: 1.78,
  runUp: 1.258,
  mantle: 1.216,
  runDown: 0.983,
  runningDrop: 0.902,
}
// Half-cycle offsets of a right-foot stride at the first fitted pose.
// The other leg is always a valid candidate half a period later.
const launchPhase = {
  speedVault: 0.336,
  runUp: 0.382,
  runDown: 0.324,
  mantle: 0.326,
  runningDrop: 0.352,
}
const waitingAt = {
  barrier: 0.59,
  drop: 0.393,
  stepUp: 0.54,
  stepDown: 0.34,
  speedVault: 0.694,
  mantle: 0.607,
  runUp: 1.019,
  runDown: 0.754,
  runningDrop: 0.505,
}
const valid = (p, a) =>
  abs(p.origin.x - a.position.x) < 0.0001 &&
  abs(p.origin.y - a.position.y) < 0.0001 &&
  abs(p.origin.z - a.position.z) < 0.0001

// Remaining distance for a C1 stop. At u=0, d(distance)/du = -2.68.
export function brakeCurve(u) {
  return (1 - min(1, u)) ** 3.15 * (1 + 0.47 * min(1, u))
}

export function traversalAssist({ policy } = {}) {
  let gather = null
  function pending(input) {
    if (!gather || input.action || input.crouch) return false
    const { x=0, z=0 } = input
    const magnitude = hypot(x,z)
    return magnitude > .19 && x * sin(gather.yaw) + z * cos(gather.yaw) > .958 * magnitude
  }
  let down = false,
    waiting = null,
    queued = 0,
    target = null,
    heading = 0,
    inactive = 0,
    aligning = false,
    braking = null
  function reset() {
    down = false
    gather = null
    aligning = false
    braking = null
    waiting = target = null
    queued = inactive = 0
  }
  function update(a, input, hit, dt) {
    const command = { ...input }
    const pressed = !!(input.jump || input.traverse)
    const tap = pressed && !down
    down = pressed
    queued = max(0, queued - dt)
    const { x = 0, z = 0, crouch, action } = input
    const mag = hypot(x, z)
    const moving = mag > 0.19
    const running = input.run || input.sprint
    const buffered = pending(input) && !a.inFlight && !a.action && gather.left > 0
    const wanted = !!(tap && input.jump) || buffered
    if (hit?.pending && wanted && moving && !crouch && !action && !a.action && !a.inFlight) {
      if (!buffered) gather = {yaw:hit.pending.yaw,left:.27,top:hit.pending.landing.y}
      gather.left -= dt
      command.jump = false
      waiting = braking = null
      return {command, take:'jump', asked:true}
    }
    const sameTop = !buffered || (hit?.flight && abs(hit.flight.landing.y-gather.top)<.1*a.scale)
    gather = null
    if (a.inFlight) {
      if (tap && input.jump && !crouch && !action && hit?.flight?.kind === 'jump')
        command.edgeFlight = hit.flight
      command.jump = false
      return { command }
    }
    const busy = a.action
    if (busy) {
      waiting = braking = null
      if (aligning && (crouch || action || (moving &&
          (x * sin(heading) + z * cos(heading)) < climbDot * mag))) {
        aligning = false
        queued = 0
        target = null
      }
      // A hold can carry across the platform. Consume a discrete press
      // only once, with a small grace period during the previous landing.
      if (tap && busy.duration - busy.elapsed < 0.38) {
        target = null
        queued = 0.68
      }
      command.jump = false
      if (busy.plan.height && input.sprint) {
        command.sprint = false
        command.run = true
        command.effort = shortDrive
      }
      return { command }
    }
    const flight = hit?.flight
    if (flight && (flight.kind === 'jump' ? wanted && sameTop : moving) &&
        !crouch && !action && valid(flight, a)) {
      queued = 0
      aligning = false
      target = waiting = braking = null
      command.jump = false
      command.edgeFlight = flight
      return { command, take: flight.kind, assisted: flight.kind === 'drop', asked: true }
    }
    const p = hit?.ok ? hit.plan : null
    const barrier = !!hit?.blocked && Number.isFinite(hit.ahead) && hit.ahead >= 0
    const offer = p?.take ?? hit?.take
    const take = barrier ? 'barrier' : (steps[offer] ?? offer)
    if (barrier) {
      queued = 0
      target = null
    }
    const yaw = p?.yaw ?? hit?.heading ?? a.facing
    const distance = (p?.distance ?? hit?.ahead ?? Infinity) / a.scale
    const speed = a.speed / a.scale
    const along = moving ? (x * sin(yaw) + z * cos(yaw)) / mag : 0
    const stepOrDrop = ['stepUp', 'stepDown', 'drop', 'runUp', 'runDown', 'runningDrop'].includes(
      take,
    )
    const climb = take === 'mantle'
    const rise = climb || hit?.alignStep
    const alignment = rise ? climbDot : stepOrDrop ? 0.616 : 0.862
    const opposite = moving && along < alignment
    const full = hit?.ok && marks[take] && valid(p, a)
    const eligible =
      take &&
      marks[take] &&
      (barrier || distance > 0) &&
      (rise ? canFaceClimb(cos(a.facing - yaw), along) : cos(a.facing - yaw) > alignment - 0.018) &&
      !opposite
    if (
      !eligible ||
      crouch ||
      a.crouch > 0.18 ||
      action ||
      a.clip.kind === 'Air' ||
      (a.clip.kind === 'Turn' && !rise && !leavingTurn(a, take, hit?.heading))
    ) {
      aligning = false
      if (opposite || crouch || action || (target && !take)) {
        queued = 0
        target = null
      }
      waiting = braking = null
      command.jump = !!(tap && input.jump && !crouch)
      return { command }
    }
    const close = distance <= max(running ? 5.45 : 2.62, 1.85 + 0.92 * speed)
    if (queued > 0 && target && (target !== take || cos(yaw - heading) < 0.92)) queued = 0
    if ((tap || (climb && pressed && !queued)) && close && !barrier) {
      target = take
      heading = yaw
      // Around the end of the ledge, the walk along the intended path can
      // be substantially longer than the distance to the wall plane.
      const path = climb && hit.lane ? hypot(distance, hit.lane / a.scale) : distance
      queued = max(0.85, min(2.75, (path - marks[take]) / max(1.03, speed) + 1.1))
    }
    inactive = moving || pressed ? 0 : inactive + dt
    if (inactive > 0.2 && distance > marks[take] + 0.035 && !aligning) queued = 0
    const settledClimb = rise && !moving && queued > 0 && target === take && distance <= 1.47
    const asked = !barrier && (pressed || (queued > 0 && moving) || input.guide || settledClimb)
    const turn = Math.atan2(sin(yaw - a.facing), cos(yaw - a.facing))
    // Pushing forward is enough for a reachable step or a checked drop.
    // Clearing a barrier or pulling up onto one takes a deliberate input.
    const free =
      !barrier &&
      (policy ? !!policy({ actor: a, take, hit, input, distance: distance * a.scale }) : stepOrDrop)
    const approaching = along >= alignment
    // At an angle, running past the face is still free movement. Only a
    // deliberate climb (or an explicit host policy) takes over steering.
    if (climb && !asked && !free && moving && along < 0.862) {
      waiting = braking = null
      return { command, take, offered: close }
    }
    if (
      rise && asked && close && !hit.lane && !aligning &&
      distance >= 0.32 && distance <= 1.47 && speed < 0.42 &&
      abs(turn) > (full ? standingReach : 0.199) &&
      (!moving || distance < 0.82 || abs(turn) > 1.13) &&
      a.clip.kind !== 'Turn'
    ) {
      // A planted pivot handles the last metre from rest. Keep the same
      // press through its finish, then remeasure both hands and the top.
      command.jump = false
      command.x = command.z = 0
      target = take
      heading = yaw
      queued = max(queued, 1.25)
      aligning = true
      const angle = Math.sign(turn) * max(Math.PI / 12, abs(turn))
      return { command, request: { kind: 'turn', angle, tempo: 1.28 }, aligning, asked: true, take }
    }
    aligning = false
    if (!barrier && (approaching || (!moving && distance < 2.5))) {
      const near = min(1, max(0, (5.08 - distance) / 3.62))
      const look =
        take === 'mantle'
          ? 0.64
          : take === 'speedVault'
            ? 0.77
            : take === 'stepDown' || take === 'runDown' || take === 'runningDrop' || take === 'drop'
              ? 1
              : 0.8
      command.lookDown = look * near * near * (3 - 2 * near) * (approaching ? 1 : 0.58)
    }
    if (close) command.jump = false
    else command.jump = !!(tap && input.jump)
    const isFast = a.clip.key === 'Sprint' || a.clip.key === 'Boost'
    const crossingFast = take === 'speedVault' && isFast
    if (
      !barrier &&
      approaching &&
      distance < 5.45 &&
      input.sprint &&
      !crossingFast &&
      (!isFast || free || asked || input.guide)
    ) {
      command.run = true
      command.sprint = false
      if (a.clip.key === 'Run' || a.clip.key === 'Ease') command.effort = shortDrive
    }
    if (
      !barrier &&
      !hit?.diagonal &&
      !hit?.lane &&
      approaching &&
      (free || asked || along > 0.93) &&
      distance < (climb && (asked || free) ? max(2.83, 1.6 + 0.4 * speed) : 2.83)
    ) {
      command.x = sin(yaw) * mag
      command.z = cos(yaw) * mag
    }
    const run = max(0, min(1, (speed - 1.1) / 3.5))
    const margin =
      take === 'stepUp' || take === 'stepDown' || take === 'drop'
        ? 0
        : take === 'speedVault'
          ? 0.066
          : take === 'runDown'
            ? 0.102
            : 0.11
    let edge =
      marks[take] - (1 - run) * margin + min(dt, 0.07) * speed * 0.5 + extraReach(take, speed)
    if (approaching && p?.section && (take === 'stepDown' || take === 'drop')) {
      const q = p.section
      edge += 0.58 * max(0, q[3] - min(q[1], q[5]))
    }
    // When a long walking stride is already near the edge, start the
    // transfer from that foot before the shoe hangs over the drop.
    if (approaching && take === 'stepDown' && distance < 0.615 && speed < 2.13 && a.byName) {
      a.root.updateMatrixWorld(true)
      let step = 0
      const c = cos(yaw),
        s = sin(yaw)
      for (const side of ['Left', 'Right']) {
        const v = a.byName[side + 'ToeBase'].matrixWorld.elements
        step = max(step, ((v[12] - a.position.x) * s + (v[14] - a.position.z) * c) / a.scale)
      }
      edge = max(edge, min(0.601, step + 0.079))
    }
    // Give the runner room to set up the supporting foot. A slight
    // cadence adjustment over the preceding strides keeps the horizontal
    // speed of the player. Never wait for a particular foot at the lip.
    const walking = a.clip.key === 'Walk'
    // The sprint fit reaches the hurdle earlier in the swing. A runner
    // headed squarely at the rail can prepare the next step even before
    // choosing between braking there and vaulting it.
    const rail = take === 'speedVault'
    const plant = walking
      ? walkingPhase[take]
      : rail && a.clip.key === 'Sprint'
        ? 0.272
        : launchPhase[take]
    if (
      approaching &&
      (free || asked || (rail && along > 0.968)) &&
      plant !== undefined &&
      (walking || a.clip.key === 'Run' || a.clip.key === 'Sprint') &&
      speed > (walking ? 0.5 : 1.75)
    ) {
      const stride = (a.clip.travel.at(-1)[1] * a.distanceScale) / a.scale
      const ahead = max(0, distance - edge) / stride
      const phase = a.time / a.clip.duration + ahead
      const off = plant - phase
      const nearest = off - Math.round(2 * off) * 0.5
      const duration = max(0.32, ahead)
      command.stepRate =
        1 + max(-0.087, min(0.095, (1.32 * nearest) / duration)) * min(1, ahead / 0.113)
    }
    if (approaching && (free || asked) && launchPhase[take] !== undefined) {
      const step = take === 'runUp' || take === 'runDown'
      const u = max(0, min(1, 1 - (distance - edge) / max(0.42, speed * (step ? 0.24 : 0.36))))
      command.gatherHeight = gatherHeight(take, speed, (distance - edge) / Math.max(1, speed))
      command.gatherHands = (take === 'mantle' ? 1 : rail ? 0.56 : 0) * u * u * (3 - 2 * u)
      command.prepare = u * u * (3 - 2 * u) * (step ? 0.29 : take === 'runningDrop' ? 0.47 : 1)
    }
    const fromRest = !moving && (tap || settledClimb)
    const ready = !barrier && full && (distance <= edge || fromRest)
    const commit = ready && ((approaching && (free || asked)) || fromRest)
    if (commit) {
      braking = waiting = target = null
      queued = 0
      return { command, request: hit.request, assisted: free, asked: true, take }
    }
    const remain =
      barrier && Number.isFinite(hit.standoff)
        ? max(0.001, hit.standoff / a.scale)
        : waitingAt[take]
    if ((moving && !approaching) || free || asked || waiting !== take) waiting = braking = null
    if (!moving && remain && distance <= marks[take] + 1.77 && cos(a.facing - yaw) > 0.88)
      command.stopDistance = max(0, distance - remain + 0.026) * a.scale
    if (!asked && !free && remain && (approaching || waiting)) {
      // Begin braking before the face. Do not walk back into it while
      // the user holds the same input, even once the stop reaches idle.
      const brake = 0.084 * speed + 0.033 * speed * speed + 0.107 * (1 - run)
      if (waiting || distance <= remain + brake + 0.5 * dt * speed) waiting = take
      if (waiting) {
        command.x = command.z = 0
        command.run = command.sprint = false
        // Heel strike may still be half a step away. Shorten that last
        // step so the character always stops within reach of the action.
        command.stopDistance = max(0, distance - remain + 0.026) * a.scale
        // One braking stride, with velocity and support at both ends.
        // Carry the captured deceleration over the space actually left.
        if (!braking) {
          const room = max(0, distance - remain)
          const duration = min(1.06, (2.68 * room) / max(0.09, speed))
          braking = { duration, room, elapsed: 0 }
        }
        braking.elapsed += dt
        const u = braking.duration > 0 ? min(1, braking.elapsed / braking.duration) : 1
        const left = braking.room * brakeCurve(u)
        command.brakeTravel = max(0, distance - remain - left) * a.scale
        command.brakeLeft = left * a.scale
      }
    }
    return {
      command,
      waiting: !!waiting,
      blocked: barrier && close,
      offered: close && !free && !barrier,
      aligning: climb && close && !!(free || asked),
      assisted: close && free,
      asked: !!asked,
      take,
    }
  }
  return { update, reset, pending, get seeking() { return aligning || (queued > 0 && ['mantle','stepUp','runUp'].includes(target)) } }
}
