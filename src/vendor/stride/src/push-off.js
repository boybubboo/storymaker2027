// The last contact in each fitted crossing is also the push into the
// following stride. Frames are on the take clock. Walk phases put weight
// on the arriving heel, with the original support toe behind the hips.
//
// share is the fraction of the difference in speeds carried, on average,
// through the final push. z and y are corrections in millimetres. They fit
// the pelvis path to the 19-segment centre of mass during the handoff.
// A quadratic times a bell with zero end slopes preserves both contacts
// and both boundary velocities. The original take remains available verbatim.
export const departures = {
  speedVault: {
    frames: 15.4,
    toe: 60,
    share: 0.718,
    walk: 0.706,
    heel: 0.237,
    z: [2, 19, 1],
    y: [18, 7, -22],
  },
  runUp: {
    frames: 16.8,
    toe: 31,
    share: 0.711,
    walk: 0.742,
    heel: 0.153,
    z: [9, 24, -7],
    y: [1, -19, -6],
  },
  runDown: {
    frames: 15.88,
    toe: 35,
    share: 0.711,
    walk: 0.719,
    heel: 0.249,
    z: [2, 22, -7],
    y: [11, -3, -22],
  },
  mantle: { frames: 12.6, toe: 77, share: 0.618, walk: 0.684, z: [-14, 4, 4], y: [6, -1, -5] },
  runningDrop: {
    frames: 18.87,
    toe: 59,
    release: 4.56,
    share: 0.732,
    walk: 0.715,
    heel: 0.173,
    z: [14, 39, 0],
    y: [-1, -29, 21],
  },
}
const clamp = (x) => Math.min(1, Math.max(0, x))
function gate(x, a, b) {
  const t = clamp((x - a) / (b - a))
  return t * t * (3 - 2 * t)
}
export function pushWindow(plan) {
  const entry = departures[plan.take]
  return entry ? entry.frames / (plan.rate * plan.tempo) : 0
}
export function flightCurve(plan, initial, velocity) {
  const cue = departures[plan.take]
  const demand = (velocity - initial) / (plan.tempo * plan.scale)
  const strength = plan.scale * 0.001 * (1 - 0.36 * gate(demand, 2.18, 3.16))
  const evaluate = (row, x) => row[0] + x * (row[1] + x * row[2])
  return (u, root, hip, scale) => {
    const x = 2 * u - 1
    const weight = strength * 16 * u * u * (1 - u) * (1 - u)
    root.z += weight * evaluate(cue.z, x)
    const lift = weight * evaluate(cue.y, x)
    hip.position.y += lift / scale
    return lift
  }
}

// Roll the heel while the toe is fixed. Once airborne, preserve the
// measured knee bend as the leg returns to the unadjusted swing. Solving
// for a longer leg after toe-off makes the knee snap into extension.
export function releaseToe(leg, drive, frame, remaining, tempo, right, aim) {
  const { point, cue } = drive.hold
  const f = frame - cue.toe
  const elapsed = (drive.window - remaining) * tempo
  const pin = gate(elapsed, 0, 0.017) * gate(f, cue.release ?? 5.95, -0.56)
  leg.goal.y -= drive.lift * gate(f, 4.24, -0.25)
  const rise = gate(f, -4.8, 0.58) * gate(f, 6, 0.58) * gate(elapsed, 0, 0.067)
  leg.roll(right, rise * cue.heel)
  leg.toe(aim).sub(point).setY(0)
  leg.goal.addScaledVector(aim, -pin)
  const free = gate(f, 0.22, 3.9)
  const length = leg.goal.distanceTo(leg.root)
  if (free && length > 1e-8) {
    const radius = leg.ankle.distanceTo(leg.root)
    aim
      .subVectors(leg.goal, leg.root)
      .multiplyScalar(radius / length)
      .add(leg.root)
    leg.goal.lerp(aim, free)
  }
}

// Braking from a crossing to walking takes a full step. Interpolating
// ankles to the run's exit phase leaves the old shoe sliding forward for
// most of the crossfade. Use the captured toe and the actual first step
// of the styled walk as the two fixed points in world space.
export function walkingStep(take, support, toe, start, speed, first, duration, scale) {
  const strike = 0.352
  const swing = duration * (1 - strike)
  const release = take === 'mantle' ? 0.391 : take === 'runUp' ? 0.87 : 0.727
  let drop = 0
  return {
    first,
    lower(r) {
      drop = 0.038 * scale * gate(r, 0.821, 0.347) * gate(r, 0, 0.347)
      return drop
    },
    place(leg, r, floor, aim) {
      const gap = leg.floor() - floor + drop
      leg.goal.y += drop
      if (leg.i === support) {
        const w = gate(r, 1, 0.94) * gate(r, release - 0.32, release)
        leg.toe(aim).sub(toe).setY(0)
        leg.goal.addScaledVector(aim, -w)
        leg.goal.y -= w * Math.min(0, gap)
        return
      }
      const u = clamp((1 - r) / (1 - strike))
      const alpha = u * u * (3 - 2 * u)
      // Hermite through the swing with zero horizontal speed at contact.
      leg
        .ball(aim)
        .addScaledVector(start, alpha - 1)
        .addScaledVector(first, -alpha)
        .addScaledVector(speed, -swing * u * (1 - u) ** 2)
      const weight = gate(r, 0.586, strike)
      aim.y = gap * weight
      // Clear the trailing toe as the raised knee comes down on the shelf.
      if (take === 'mantle') aim.y -= 0.039 * scale * gate(r, 0.77, 0.53) * (1 - weight)
      leg.goal.sub(aim)
    },
  }
}

// If the player releases the stick, the lead shoe catches the body and
// the unloaded foot comes in underneath it. Fractions are relative to the
// full stopping step. Sink is the additional hip compression in metres.
const catches = {
  runUp: { delay: 0.043, free: 0.003, contact: 0.51, sink: 0.071 },
  runDown: { delay: 0.154, free: 0.104, contact: 0.495, sink: 0.056 },
  mantle: { delay: 0.291, free: 0.295, contact: 0.517, sink: 0.04 },
  speedVault: { delay: 0.19, free: 0.12, contact: 0.495, sink: 0.058 },
  runningDrop: { delay: 0.156, free: 0.094, contact: 0.495, sink: 0.06 },
}
export function stopStep(take, support, plant, start, velocity, duration, scale) {
  const { delay, free, contact, sink } = catches[take]
  const land = duration * contact
  return {
    delay,
    land,
    lower(u) {
      return 16 * u * u * (1 - u) * (1 - u) * (0.935 + 0.13 * u) * sink * scale
    },
    place(leg, progress, aim) {
      if (leg.i !== support) {
        // Register the ball instead of the ankle while the boot rolls.
        const u = clamp(progress / contact)
        const t = u * u * (3 - 2 * u)
        leg
          .ball(aim)
          .addScaledVector(start, t - 1)
          .addScaledVector(plant, -t)
          .addScaledVector(velocity, -land * u * (1 - u) ** 2)
        leg.goal.x = leg.ankle.x - aim.x
        leg.goal.z = leg.ankle.z - aim.z
        return
      }
      // Preserve the original flexion while this boot is unloaded.
      // A world-space arc alone can put it well beyond full extension
      // if the hips are still travelling at the speed of the run.
      const slack = gate(progress, free, free + 0.153) * gate(progress, 0.857, 0.633)
      const d = leg.goal.distanceTo(leg.root)
      if (d > 0 && slack) {
        const band = 0.035 * scale
        const gap = d - leg.ankle.distanceTo(leg.root)
        const stretch = Math.max(0, gap) + band * Math.log1p(Math.exp(-Math.abs(gap) / band))
        leg.goal.addScaledVector(aim.subVectors(leg.root, leg.goal), (slack * stretch) / d)
      }
    },
  }
}
