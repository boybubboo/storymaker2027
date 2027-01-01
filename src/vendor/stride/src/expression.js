// Secondary movement for an actively controlled character. The signals run
// in seconds across clip changes. Every actor has its own deterministic clock.
import { Quaternion, Vector3 } from 'three'

const smooth = (x) => ((x = Math.max(0, Math.min(1, x))), x * x * (3 - 2 * x))
const rad = Math.PI / 180
const axis = new Vector3()
const delta = new Quaternion()

// Apply small rotations in the anatomical frame of the parent. Ash has
// different rest axes for the left and right shoulders and wrists.
export function jointTools(joints, bind) {
  const axes = {}
  for (const [name, bone] of Object.entries(joints)) {
    const inv = (bind.get(bone.parent) || new Quaternion()).clone().invert()
    axes[name] = [new Vector3(1, 0, 0), new Vector3(0, 1, 0), new Vector3(0, 0, 1)].map((v) =>
      v.applyQuaternion(inv),
    )
  }
  return function rotate(name, x = 0, y = 0, z = 0) {
    if (!(x || y || z)) return
    const a = axes[name]
    axis.copy(a[0]).multiplyScalar(x).addScaledVector(a[1], y).addScaledVector(a[2], z)
    const r = axis.length()
    if (r > 1e-8) {
      delta.setFromAxisAngle(axis.multiplyScalar(1 / r), r * rad)
      joints[name].quaternion.premultiply(delta)
    }
  }
}

export function expression(rotate) {
  let seconds, phase, effort, settled, quiet, accel, banking, lastSpeed, driving
  let returnTime, lag, gaze, neck, impact
  function reset() {
    returnTime = lag = gaze = neck = impact = 0
    seconds = phase = effort = settled = quiet = accel = banking = lastSpeed = driving = 0
  }
  function advance(dt, pace, turn, isQuiet, watch, exertion = 0) {
    if (!dt) return
    seconds += dt
    returnTime += dt
    const drive = smooth((pace - 0.28) / 5.1)
    const demand = Math.max(exertion, drive * 0.76 + 0.24 * smooth((pace - 0.14) / 1.4))
    effort += (demand - effort) * (1 - Math.exp(-dt * (demand > effort ? 1.24 : 0.43)))
    driving += (drive - driving) * (1 - Math.exp(-dt * 4))
    settled += ((isQuiet ? 1 : 0) - settled) * (1 - Math.exp(-dt * (isQuiet ? 1.55 : 7)))
    quiet += (settled - quiet) * (1 - Math.exp(-dt * 5))
    const acceleration = Math.max(-1, Math.min(1, (pace - lastSpeed) / Math.max(0.0001, dt * 9.6)))
    accel += (acceleration - accel) * (1 - Math.exp(-dt * 6))
    lastSpeed = pace
    banking += (turn - banking) * (1 - Math.exp(-dt * 8))
    phase += dt * (1.62 + effort * 1.83)
    lag += (accel - lag) * (1 - Math.exp(-dt * 6.6))
    // The eye line finds the lip first. The neck follows, then the
    // chest. During a turn away, unwind instead of snapping level.
    gaze += (watch - gaze) * (1 - Math.exp(-dt * 16.5))
    neck += (gaze - neck) * (1 - Math.exp(-dt * 10.8))
    impact *= Math.exp(-dt * 6.7)
  }
  function inhale() {
    return (0.44 - 0.55 * Math.cos(phase) + 0.11 * Math.cos(phase * 2)) * (0.37 + 0.63 * effort)
  }
  function carry(dt, pace, plan) {
    // The fitted action owns the actual joints. Keep the clock going
    // through the movement without changing its hand and foot contacts.
    const climb = plan.kind === 'climb',
      vault = plan.kind === 'vault'
    advance(dt, pace, 0, false, 0, climb ? 0.78 : vault ? 0.69 : plan.height ? 0.34 : 0)
    returnTime = 0
    impact = plan.kind === 'drop' ? 0.74 : climb ? 0.57 : vault ? 0.42 : plan.height ? 0.19 : 0
  }
  function act(dt, pace, turn, isQuiet, amplitude = 1, watch = 0, responsive = false) {
    advance(dt, pace, turn, isQuiet, watch)
    const enter = smooth(returnTime / 0.22)
    amplitude *= enter
    const breath = inhale() * amplitude
    const shift = Math.sin(seconds * 1.16 + 0.15) * quiet * amplitude
    const rock = Math.sin(seconds * 2.08) * 0.72 + Math.sin(seconds * 3.22 - 0.21) * 0.28
    const fatigue = (effort - driving) * amplitude
    // Hold a glance briefly, then let the upper spine follow it home.
    const time = seconds % 18.6
    const look = (a, b) => smooth((time - a) / 0.6) * smooth((b - time) / 0.94)
    const glance =
      (12 * look(2.36, 4.65) - 8.3 * look(8.04, 10.59) - 5.3 * look(14.04, 15.6)) *
      quiet *
      amplitude
    const focus = amplitude * (0.67 * Math.sin(1.56 * seconds) + 0.94 * Math.sin(0.82 * seconds))
    const rolling = responsive ? (accel - lag) * amplitude : 0
    const brace = responsive ? (1.16 * accel + impact * 4.3) * amplitude + 2.28 * rolling : 0
    const response = 1.22 * accel * enter + 3.46 * fatigue + brace
    const follow = neck * amplitude
    const attention = (0.59 * gaze + 0.41 * neck) * amplitude
    rotate('Spine', response * 0.41 - 0.13 * breath, -0.6 * shift, 0.25 * shift)
    rotate(
      'Spine1',
      0.37 * response - 0.54 * breath,
      glance * 0.061 + 0.48 * rock * amplitude,
      -0.58 * shift,
    )
    rotate(
      'Spine2',
      0.22 * response - 1.23 * breath + 0.88 * follow,
      glance * 0.118 + focus * 0.33,
      -0.36 * shift,
    )
    rotate(
      'Neck',
      -0.31 * response + 0.77 * breath + 3.16 * follow,
      glance * 0.36 + focus * 0.48,
      0.27 * shift,
    )
    rotate(
      'Head',
      -0.43 * response + 0.86 * breath + 0.65 * rock * amplitude + 5.42 * attention,
      glance * 0.46 + focus * 0.57,
      -0.076 * glance + 0.6 * shift,
    )
    for (const s of ['Left', 'Right']) {
      const sign = s === 'Left' ? 1 : -1
      const flow =
        amplitude *
        (Math.sin(1.31 * seconds + sign * 1.2) + 0.56 * Math.sin(2.71 * seconds + sign * 0.8))
      const arm = sign * banking * enter
      // Allow for a relaxed hand moving on the breath and for the
      // corresponding arm swinging past the thigh after a mirrored step.
      const quick = smooth((pace - 1.25) / 2.42)
      const loose = 0.28 + 0.33 * amplitude
      const room = enter * (loose + quick * (0.62 + 0.33 * amplitude))
      const roll = 0.65 * flow
      const release = 0.5 * (roll + Math.sqrt(roll * roll + 0.12))

      rotate(
        s + 'Shoulder',
        0.1 * flow,
        -sign * (0.72 * breath + 0.38 * flow),
        sign * (1.17 * breath + 0.6 * release - 0.74 * rolling) + 0.05 * arm,
      )
      rotate(
        s + 'Arm',
        -0.97 * flow - 0.27 * arm + 4.9 * rolling,
        0,
        sign * (0.57 * quiet * breath + 0.4 * release + 0.53 * Math.max(0, arm) + room),
      )
      rotate(s + 'ForeArm', -0.86 * flow - 1.9 * fatigue, sign * (1.8 * flow), sign * 0.24 * shift)
      rotate(
        s + 'Hand',
        1.9 * Math.sin(2.42 * seconds + sign * 0.46) * amplitude - 4.15 * rolling,
        sign * (1.3 * flow),
        0.67 * flow,
      )
    }
  }
  reset()
  return {
    reset,
    carry,
    act,
    // Never restart a short sway loop at the cut into Idle. Hold the
    // weight before changing legs, then settle a little off centre.
    get breath() {
      return inhale()
    },
    get balance() {
      const t = seconds % 24.7
      const settle = (a, b, width) => smooth((t - a) / width) * smooth((b - t) / width)
      return (
        quiet *
        (0.31 * settle(0.8, 4.8, 1.38) -
          0.94 * settle(4.6, 9.9, 1.65) +
          0.23 * settle(10.6, 15.45, 1.28) -
          0.7 * settle(16.1, 22.85, 1.87))
      )
    },
    snapshot: () => [
      seconds,
      phase,
      effort,
      settled,
      quiet,
      accel,
      banking,
      lastSpeed,
      driving,
      returnTime,
      lag,
      gaze,
      neck,
      impact,
    ],
    restore(values) {
      ;[
        seconds,
        phase,
        effort,
        settled,
        quiet,
        accel,
        banking,
        lastSpeed,
        driving,
        returnTime,
        lag,
        gaze,
        neck,
        impact,
      ] = values
    },
  }
}
