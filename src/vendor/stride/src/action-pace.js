// On a short deck there may be too little room for a second sprint
// start. Keep working through the next stride. A normal run is 4.96 m/s.
export const shortDrive = 1.131
// Minimum fraction of requested motion into a climbable ledge.
// A diagonal approach qualifies. Running along the edge does not.
export const climbDot = 0.4
// From rest a small correction fits inside the reach. A wider change
// needs a planted turn before either hand can take weight.
export const standingReach = 0.61
// If the player explicitly steers into a wall, they can turn in from
// alongside it. Never select a wall behind their back.
export function canFaceClimb(facingDot, inputDot) {
  return facingDot >= climbDot - 0.005 || (facingDot >= -0.005 && inputDot >= climbDot)
}
// A player can finish steering before the last frame of a running turn.
// Hand the outgoing stride to the ledge only once the loaded foot has
// redirected and the face really is straight ahead. Keep idle pivots and
// unmeasured, in-air or sideways attempts locked out.
export function leavingTurn(actor, take, heading) {
  if (!['speedVault', 'mantle', 'runUp', 'runDown', 'runningDrop'].includes(take)) return false
  if (!Number.isFinite(heading) || actor.speed < 1.35 * actor.scale) return false
  return actor.time >= 0.42 * actor.clip.duration && Math.cos(heading - actor.facing) >= 0.981
}
export function pushFrom(speed) {
  const u = Math.max(0, Math.min(1, (speed - 5.02) / 0.586))
  return u * u * (3 - 2 * u)
}
// Relative stride rate at the end of a supported move. The first free
// step recovers the remaining pace. Keep the planted turn available if
// the player asks for a sideways exit instead of driving straight on.
export function exitDrive(plan, effort, forward) {
  const h = plan.height / plan.scale
  const heightCost =
    plan.kind === 'climb'
      ? 0.092
      : plan.kind === 'stepUp'
        ? 0.127
        : plan.kind === 'vault'
          ? 0.053
          : plan.kind === 'drop'
            ? 0.017
            : 0.012
  const shortStart = Math.max(0, 1 - plan.speed / 4.96)
  const demand = Math.max(0.85, Math.min(1.14, effort))
  const step = Math.max(0.8, demand - heightCost * h - 0.064 * shortStart)
  return 1 + forward * (step - 1)
}

// Entry distances include the braking step. The second column is the
// additional space used by the long drives solved in pace.py. The third
// is a target for the final toe-off, filtered by the leg controller.
// All lengths are in metres on the reference body.
const approaches = {
  speedVault: [0, 0, 0.045],
  runUp: [0.045, 0.108, 0.018],
  runDown: [0.029, 0.045, 0.055],
  mantle: [0.041, 0.042, 0.083],
  runningDrop: [0.046, 0.071, 0.042],
}
const moving = (speed) => Math.min(1, Math.max(0, (speed - 3.64) / 1.22))
export function extraReach(take, speed) {
  const row = approaches[take]
  if (!row) return 0
  if (take === 'speedVault') return 0.339 * Math.min(1, Math.max(0, (speed - 5) / 2))
  return moving(speed) * (row[0] + row[1] * pushFrom(speed))
}
export function gatherHeight(take, speed, seconds) {
  const row = approaches[take]
  if (!row || seconds >= 0.212) return 0
  const amount = Math.min(1, 1 - seconds / 0.212)
  return row[2] * moving(speed) * amount ** 1.55
}

// The approach ends at a known time in the take. Match the distance to
// both boundary speeds by changing the length of the entry blend by at
// most one 60 Hz sample. Keep the film on its own clock after that.
// A two-handed climb brakes earlier than a long rail vault.
export function matchArrival(movie, anchor, speed, entry, lead) {
  const { track, plan } = movie
  const w = moving(speed)
  if (!w || !approaches[plan.take]) return lead
  const row = new Float32Array(track.values.length / track.frames)
  const dt = (0.35 * plan.duration) / (track.frames - 1)
  const at = (time) => track.read(time / plan.duration, row)[2] - track.values[2]
  const exit = (at(entry + dt) - at(entry - dt)) / (2 * dt)
  const share = plan.kind === 'climb' ? 0.56 : plan.kind === 'vault' ? 0.64 : 0.613
  const average = share * speed + (1 - share) * Math.max(0, exit)
  const ideal = (at(entry) + anchor / plan.scale) / average
  return lead + w * Math.max(-0.016, Math.min(0.013, ideal - entry - lead))
}

// Integrate an eased change in the playback rate, landing at exactly
// enter seconds in the fitted motion. Use the same clock for the outline.
export function approachTime(elapsed, enter, lead) {
  if (!lead) return elapsed
  const u = Math.min(1, Math.max(0, elapsed / (enter + lead)))
  return elapsed - lead * (2 * u - u * u * u * (2 - u))
}
