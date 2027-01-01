// Shape the *change* in elbow bend over one stride. The angle is
// measured on the current pose, so a mirrored step, a seek or a reversal
// has the same response. Nothing here advances a second oscillator.
import { Quaternion, Vector3 } from 'three'

const deg = Math.PI / 180
export function armStyle(joints) {
  const upper = new Vector3(), lower = new Vector3(), hinge = new Vector3()
  const turn = new Quaternion()
  return function release(side, sign, amount, gait, effort, lead, follow, exchange) {
    if (!amount || gait < 1e-6) return
    const arm = joints[side + 'Arm'], fore = joints[side + 'ForeArm']
    const hand = joints[side + 'Hand']
    // Both directions are expressed in the upper arm's frame. The
    // hinge follows the elbow plane even as the shoulder turns.
    upper.copy(fore.position).normalize()
    lower.copy(hand.position).normalize().applyQuaternion(fore.quaternion)
    hinge.crossVectors(upper, lower)
    const sin = hinge.length()
    if (sin < 1e-5) return
    hinge.multiplyScalar(1 / sin)
    const angle = Math.atan2(sin, upper.dot(lower)) / deg
    const run = effort * effort * (3 - 2 * effort)
    const retreat = sign * (0.80 * follow + 0.26 * exchange - 0.13 * lead)
    const swing = sign * (0.84 * lead + 0.24 * exchange)
    const loose = Math.max(0, amount), held = Math.max(0, -amount)
    // Let the forearm fall through the backward pass and refold
    // as the hand comes up. A compact style quiets the changing fold
    // around its own running or walking centre, never locking it.
    const drop = -(2.4 - 4.8 * swing + 5.9 * retreat) * (1 - run)
      - (7.1 + 12.8 * retreat + 1.5 * swing) * run
    const gather = 0.59 * (25 + 65 * run - angle)
    const flex = gait * (loose * drop + held * gather)
    // Diminishing travel close to extension or a very tight custom pose.
    const room = Math.max(0, flex < 0 ? angle - 6 : 124 - angle)
    const change = room * Math.tanh(flex / Math.max(room, 0.001)) * deg
    const carry = gait * amount * (1.6 + 1.8 * run) * swing * deg
    arm.quaternion.multiply(turn.setFromAxisAngle(hinge, carry - 0.32 * change))
    fore.quaternion.premultiply(turn.setFromAxisAngle(hinge, change))
    // Transform the hinge into forearm space for the small delayed
    // extension of the wrist. The hand's authored twist is retained.
    hinge.applyQuaternion(turn.copy(fore.quaternion).invert())
    const trail = -(3.1 + 4.7 * run) * swing + (1.6 + 1.4 * run) * retreat
    hand.quaternion.premultiply(turn.setFromAxisAngle(hinge,
      gait * (loose * trail - 0.24 * held * trail) * deg - 0.12 * change))
  }
}


// Keep the hand alongside the hip at rest. A walking arm shortens
// its arc at the shoulder. The forearm and wrist continue through the
// change of direction as the opposite foot takes the load.
export function settleArms(rotate, drive, walking) {
  const rest = drive[9]
  const walk = walking * (1 - rest) * Math.max(0, (drive[7] - 0.32) / 0.68)
  if (!rest && !walk) return
  for (let i = 0; i < 2; i++) {
    const side = i ? 'Right' : 'Left'
    const sign = i ? -1 : 1
    // A relaxed step swings about 22 cm to either side of the hip.
    // Read each captured hand independently, also on mirrored starts.
    const reach = Math.max(-1, Math.min(1, drive[10 + i] / 0.22))
    const swing = walk * reach
    const lag = walk * Math.tanh(drive[12 + i] * 1.15)
    // Let the trailing elbow open a little longer than the leading one
    // folds. This separates their reversals without changing foot phase.
    const carry = lag * (1 - 0.42 * reach)
    rotate(side + 'Arm', 7.65 * rest + 4.35 * swing + 0.39 * lag,
      0, sign * (-4.1 * rest + 0.32 * swing - 0.54 * lag))
    rotate(side + 'ForeArm', -1.75 * rest - 8.7 * carry + 1.15 * swing,
      0, sign * 0.87 * rest)
    rotate(side + 'Hand', -2.71 * rest + 3.4 * swing - 2.7 * carry,
      sign * 1.96 * rest, sign * 0.63 * rest)
  }
}
