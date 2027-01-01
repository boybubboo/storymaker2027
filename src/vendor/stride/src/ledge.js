// Seven distances to the lip in the travel frame, sampled across a 56 cm
// strip on the reference body. The centre of a shoe rarely follows the
// centre of this strip, particularly at the outside of a diagonal step.
const { min, max, abs, sin, cos } = Math
export const lane = 0.28 / 3
export const offsets = Object.freeze([-3, -2, -1, 0, 1, 2, 3].map((x) => x * lane))
const gate = (x, lo, hi) => {
  const u = min(1, max(0, (x - lo) / (hi - lo)))
  return u * u * (3 - 2 * u)
}

export function sectionFor(input, take, scale) {
  const values = input.edgeDistances
  if (!Array.isArray(values) || values.length !== offsets.length) return
  const walk = take === 'walkDown' || take === 'walkOff'
  const limit = walk ? 1.06 : take === 'runningDrop' ? 1.08 : take === 'runDown' ? 1.52 : 0
  if (!limit) return
  const q = []
  for (let i = 0; i < values.length; i++) {
    if (!Number.isFinite(values[i]) || values[i] <= 0) return
    const d = values[i] / scale
    if (i && abs(d - q[i - 1]) > lane * (limit + 1e-6)) return
    if (i > 1 && d - 2 * q[i - 1] + q[i - 2] > 0.03501 * lane) return
    q.push(d)
  }
  const delta = input.distance / scale - q[3]
  if (!Number.isFinite(delta) || abs(delta) > (take === 'runningDrop' ? 0.056 : 0.00001)) return
  return Object.freeze(q)
}

export function lip(q, x) {
  const k = min(6, max(0, 3 + x / lane))
  const i = min(5, Math.floor(k))
  return q[i] + (q[i + 1] - q[i]) * (k - i)
}

// Carry the swinging boot around the upper corner. Only the airborne
// foot changes. Let the supporting sole and the landing reach use the
// fitted track. Frame cues use the same 60 Hz time as the contact data.
export function clearLip(plan, i, frame, goal, across) {
  const { section: q, take, scale, yaw } = plan
  const side = plan.side === 'left' ? 1 : -1
  const lead = i === (side === 1 ? 0 : 1)
  const h = plan.height / scale
  if (take === 'runDown' && lead) {
    const angle = ((q[4] - q[2]) / (2 * lane)) * side
    const lift =
      0.005 * gate(angle, 0.001, 0.4) +
      0.029 * gate(angle, 0.36, 1.14) +
      0.026 * gate(h, 0.27, 0.46) * gate(angle, 0.095, 1.23)
    goal.y += scale * lift * gate(frame, 7, 14) * gate(frame, 23.5, 15)
    return
  }
  const shift = (q[3 + 2 * (lead ? side : -side)] - q[3]) / (2 * lane)
  if (shift <= 0.005) return
  if (take === 'runningDrop' && !lead) {
    // The last bit of the boot clears later on a high, oblique drop.
    const arc = gate(frame, 15.5, 21.25) * gate(frame, 29, 22.85)
    goal.y += scale * 0.025 * gate(shift, 0.32, 0.97) * gate(h, 0.98, 1.15) * arc
    return
  }
  if (take !== 'walkDown' && take !== 'walkOff') return
  let lift, reach
  if (take === 'walkOff') {
    if (lead) return
    // The heel clears last on the high drop. Bring it inward under
    // the pelvis after the toes leave, before the leg unfolds.
    const tuck = scale * gate(shift, 0.005, 1.08) * gate(frame, 19.25, 30.5) * gate(frame, 43, 31.5)
    goal.addScaledVector(across, side * 0.036 * tuck)
    lift = 0.153 * tuck
    reach = 0.11 * tuck
  } else if (!lead) {
    const swing = gate(frame, 35, 45) * gate(frame, 61.5, 53)
    const arc = swing * gate(shift, 0.235, 1.045) * (0.42 + 0.58 * gate(h, 0.21, 0.46)) * scale
    lift = 0.048 * arc
    reach = 0.092 * arc
  } else {
    const swing = gate(frame, 8, 17.75) * gate(frame, 32, 21)
    const arc = swing * gate(shift, 0.005, 1.08) * scale
    lift = 0.045 * arc
    reach = 0.029 * arc
  }
  goal.y += lift
  goal.x += reach * sin(yaw)
  goal.z += reach * cos(yaw)
}
