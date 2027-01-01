// Continuous character controls shared by the controller and clip viewer.
// Directional offsets are in the moving frame, before the leg support pass.
import { Quaternion, Vector3 } from 'three'
import { channels } from './signals.js'
import { shape } from './shape.js'
import { armStyle, settleArms } from './arm-style.js'
import { defaultStyle, normalizeStyle, resolveStyle } from './style.js'

function smooth(x) {
  x = Math.max(0, Math.min(1, x))
  return x * x * (3 - 2 * x)
}
const clamp = (x) => Math.min(1, Math.max(-1, x))

// Derive timing from the two feet in the active pose, including reflected
// steps and blended starts. Run, sprint and a settled idle are unchanged.
function walking(v) {
  return (v[0] * v[7] * smooth((0.83 - v[1]) / 0.76)) / (1 + 0.082 * v[6] ** 2)
}
export function gaitClock(style) {
  return (
    (1 + 0.165 * style.cadence - 0.066 * style.weight + 0.027 * style.footfall) /
    Math.sqrt(style.height / 175)
  )
}
export function characterStyle(root, joints, bind, rotate, pair, signals, baseScale = 1, minStride) {
  // Optional calibration for a rig in tight spaces. Use the same ratio
  // for the foot targets and root travel, including during a style fade.
  if (minStride != null && !(Number.isFinite(minStride) && minStride >= .8 && minStride <= 1))
    throw new RangeError('minStride must be between 0.8 and 1.')
  const shorter = minStride == null ? .087 : 1 - minStride
  const reshape = shape(root, joints, bind)
  const release = armStyle(joints)
  // Rotate the pelvis relative to its own rest axes while retaining the
  // world orientation of both feet. The subsequent leg solve restores the
  // original heel and toe positions with the new hip socket locations.
  const undoHip = bind.get(joints.Hips).clone().invert()
  const yawAxis = new Vector3(0, 1, 0).applyQuaternion(undoHip)
  const rollAxis = new Vector3(0, 0, 1).applyQuaternion(undoHip)
  const axis = new Vector3(),
    spin = new Quaternion()
  function pelvis(yaw, roll) {
    axis.copy(yawAxis).multiplyScalar(yaw).addScaledVector(rollAxis, roll)
    const degrees = axis.length()
    if (degrees < 1e-7) return
    spin.setFromAxisAngle(axis.multiplyScalar(1 / degrees), (degrees * Math.PI) / 180)
    joints.Hips.quaternion.multiply(spin)
    spin.invert()
    joints.LeftUpLeg.quaternion.premultiply(spin)
    joints.RightUpLeg.quaternion.premultiply(spin)
    joints.Spine.quaternion.premultiply(spin)
  }
  let inputs = defaultStyle
  let style = defaultStyle
  let scale = 1,
    step = 1,
    clock = 1,
    active = false,
    legs = false,
    arms = false,
    walkArms = 0,
    restingArms = 0
  function tune(changes) {
    const values = normalizeStyle(changes, inputs)
    const next = resolveStyle(values)
    inputs = values
    reshape(next)
    style = next
    active = Object.keys(style).some((k) => style[k] !== defaultStyle[k])
    scale = baseScale * (style.height / 175)
    root.scale.setScalar(scale)
    step = 1 + (style.stride < 0 ? shorter : .087) * style.stride
    clock = gaitClock(style) / Math.sqrt(baseScale)
    // Fade in the small, adaptive clearance offsets continuously, including
    // when a slider crosses zero or the user holds Compare.
    const amplitude = Math.hypot(
      style.build,
      style.shoulders,
      style.torso,
      style.waist,
      style.hips,
      style.sway,
      style.bank,
      style.posture,
      style.swing,
      style.carriage,
      style.twist,
      style.weight,
      style.elbow,
      style.footfall,
      style.expression,
      style.presentation,
      style.footwork,
      style.confidence,
      style.energy,
      style.fluidity,
      style.swagger,
    )
    arms = smooth(amplitude / 0.32)
    walkArms = smooth(Math.hypot(style.walkRoll, style.carrySide) / 0.5)
    restingArms = smooth(Math.abs(style.restWeight) / 0.46)
    legs = !!(
      style.hips ||
      style.build ||
      style.stance ||
      style.stride ||
      style.sway ||
      style.weight ||
      style.bounce ||
      style.footfall ||
      style.presentation ||
      style.footwork ||
      style.swagger ||
      style.fluidity
    )
    return inputs
  }
  function tempo(clip, t) {
    if (!active) return clock
    let rate = clock
    if ((style.walkDrive || style.pace) && clip.signals) {
      // Keep time continuous across heel strikes. Let the belt travel
      // more briskly through single support and settle into the loading
      // step. The boot and the path use this same clock.
      const at = Math.min(clip.travel.length - 1, Math.max(0, t * clip.rate))
      const a = Math.floor(at),
        b = Math.min(clip.travel.length - 1, a + 1)
      const v = clip.signals
      const sample = (k) => v[channels * a + k] * (1 - at + a) + v[channels * b + k] * (at - a)
      const drive = sample(1)
      const weight = clip.flight ? 0 : sample(0) * smooth((0.82 - drive) / 0.74)
      // Sample the same signed pace on the two sides of each join.
      // Feet, root motion, collision queries and playback share this clock.
      rate *= 1 + weight * style.walkDrive * (0.083 - 0.073 * sample(5))
        + 0.175 * style.pace * smooth((drive - 0.08) / 0.88)
    }
    if (clip.flight) {
      const [start, last] = clip.flight
      const tick = t * clip.rate
      const exchange = smooth(
        Math.min(tick / start, (clip.travel.length - tick - 1) / (clip.travel.length - last - 1)),
      )
      // Keep the parabolic section at the same gravity when changing height.
      return rate + (1 / Math.sqrt(scale) - rate) * exchange
    }
    return rate
  }
  function apply(heading, turnRate, drive = signals, rest = 0) {
    settleArms(rotate, drive, walking(drive))
    if (!active) return
    const s = style
    const [moving, jog, legLead, exchange, onFloor, load, arc, free, follow] = drive
    const angular = turnRate + arc
    const sin = Math.sin(heading),
      cos = Math.cos(heading)
    const hip = joints.Hips
    // Modify the actual loaded-hip excursion. The phase of maximum
    // transfer relative to the feet differs between a walk and a sprint.
    // Avoid amplifying the displacement needed to bank around a corner.
    const across = cos * hip.position.x - sin * hip.position.z
    const lateral =
      (Math.tanh(across / (0.023 - 0.009 * jog)) * moving * free) / (1 + 0.16 * arc * arc)
    const compression = moving * onFloor * (0.49 + 0.51 * load)
    // Coordinate weight transfer with the support foot. The follow signal
    // measures the change of lead leg across a short window in this clip.
    const { presentation: p, footwork: f, confidence: c, energy: e, fluidity: l, swagger: w } = s
    const gait = moving * free
    const beat = gait * (1 - 0.38 * jog)
    const lag = follow * beat
    const lead = legLead * beat
    const shift = lateral * (1 - 0.23 * jog)
    // There is much less pelvic turn to remove at a walk than a run.
    // An equal positive and negative offset would eventually reverse the
    // counter-rotation of the shoulder line on a straight walking step.
    const accent = w < 0 ? w * 0.44 : w
    const flow = l < 0 ? l * 0.62 : l
    const yawChange = -5.6 * p + 1.7 * accent
    const turnRoom = 1.1 + 4.9 * jog
    const leadChange = yawChange < 0 ? turnRoom * Math.tanh(yawChange / turnRoom) : yawChange
    const hipYaw = leadChange * lead + (1.13 + 1.02 * jog) * flow * lag
    // On a loaded step the belt rises a little later than the toe clears.
    // The torso settles toward the support, and the eyes stay near level.
    const lean = drive[9] * s.restWeight
    const settled = Math.abs(lean)
    // At rest the belt eases over the loaded boot. Subtle shifts travel
    // up the spine, with less displacement at the eyes. Both heels stay put.
    const balance = lean * rest
    const walk = walking(drive)
    const intent = s.walkDrive * walk
    const bias = walk * s.carrySide
    const roll = walk * s.walkRoll * (s.walkRoll < 0 ? 0.64 : 1)
    const transfer = 0.78 * follow + 0.56 * exchange + 0.13 * legLead
    const rock = roll * transfer
    // At the rolling end, sink into the loaded boot. Let the lower
    // back take the shift first, followed by the collar on the other
    // side. The recorded heel exchange supplies the phase, including
    // reflected, interrupted and shortened steps.
    const broad = smooth((s.walkRoll - 0.45) / 0.55) * walk
    const pitch = broad * (0.81 * transfer + 0.32 * legLead)
    const hipRoll = (-3.1 * p + 0.9 * l) * shift + 1.35 * w * lag - 1.55 * rock
    pelvis(hipYaw + 4.3 * lean + 1.15 * balance, hipRoll - 3.42 * lean - 1.35 * balance)
    const sway = lateral * s.sway * (s.sway < 0 ? 0.016 - 0.006 * jog : 0.037 - 0.009 * jog)
    // Favour one boot without displacing the other. Retain a little
    // of the captured shift rather than oscillating about the midline.
    const stepSway =
      sway - 0.009 * pitch - 0.013 * rock - 0.032 * lean - 0.019 * balance - across * 0.55 * settled
    hip.position.x += cos * stepSway
    hip.position.z -= sin * stepSway
    // The heaviest compression happens after touchdown. Light footwork
    // rises sooner; the shoes still follow the original heel and toe locks.
    const spring = s.footfall * (0.017 * (1 - onFloor) + 0.005 * compression)
    const delta = hip.position.y - (0.965 + 0.006 * jog)
    const lift = 0.5 * (delta + Math.sqrt(delta * delta + 0.00005))
    const rise =
      s.bounce *
      (s.bounce < 0
        ? 0.047 * Math.tanh(lift / 0.062) * free
        : 0.02 * (1 - onFloor) - 0.018 * compression)
    const loadShift =
      -s.weight * (0.016 * compression + 0.006 * moving) - 0.01 * Math.max(0, s.weight)
    const reach =
      (0.003 + 0.018 * moving + 0.036 * jog) * Math.max(0, s.stride) + 0.01 * Math.max(0, s.stance)
    const extreme =
      0.0025 * Math.abs(s.hips) + 0.002 * Math.max(0, s.build) + 0.003 * Math.abs(s.sway)
    const y = free * (loadShift + moving * (spring + rise))
    const up = (1 - onFloor) * 0.011 + 0.00035
    // Leave room for extension at toe-off. A springier high stride
    // can otherwise spend all the knee bend before the boot lifts.
    const relief =
      gait *
      jog *
      (0.0118 * Math.max(0, -s.weight) +
        0.008 * Math.max(0, s.bounce) +
        0.015 * Math.max(0, s.stride))
    hip.position.y += (y > 0 ? Math.tanh(y / up) * up : y) - reach - extreme - relief
    // Give the stance leg enough reach during a hip roll and let a heavy
    // step settle into the ground without driving the shoe beneath it.
    hip.position.y -=
      0.00164 * (Math.hypot(hipRoll, 0.55) - 0.55) + 0.009 * Math.max(0, -f) * compression * free
    // The authored sprint already leans further than the run. Add
    // pitch for the difference in ground speed caused by style. The
    // independent trim can cancel or exaggerate that tendency.
    const running = smooth((jog - 0.08) / 0.88) * gait
    const pace = clock * step * scale / Math.sqrt(baseScale) * (1 + 0.175 * s.pace)
    const pitchBias = 6.6 * Math.tanh((pace - 1) * 5.4) + 7.4 * s.lean
    const leanIn = running * 11.8 * Math.tanh(pitchBias / 11.8)
    const posture = (8.2 * s.posture + s.weight * (1.61 + 1.4 * compression)) * free + leanIn
    // Simultaneously reducing flow and attitude can already remove much
    // of the shoulder excursion. Retain opposition on the loaded step.
    const quietMix = Math.max(0, -w) * Math.max(0, -l) * (1 - jog)
    const yaw =
      (7.7 + 3.1 * jog) * (s.twist - 0.43 * quietMix * Math.min(0, s.twist)) * legLead * moving
    const bend = -s.bank * clamp(angular / 3.7) * (6.9 + 3.6 * jog)
    const tilt = s.sway * lateral * (2.9 - 1.1 * jog)
    rotate('Spine', 0.47 * posture, -0.36 * yaw, 0.39 * bend + 0.67 * tilt)
    rotate('Spine1', 0.32 * posture, -0.33 * yaw, 0.34 * bend + 0.28 * tilt)
    rotate('Spine2', 0.21 * posture, -0.31 * yaw, 0.27 * bend + 0.05 * tilt)
    rotate('Neck', -0.42 * posture, 0.39 * yaw, -0.4 * (bend + tilt))
    rotate('Head', -0.41 * posture, 0.42 * yaw, -0.35 * (bend + tilt))
    // A lifted chest and a closed, guarded shoulder line are independent
    // of presentation. Swagger comes from alternating shoulder height
    // and a delayed return of the opposite hand, never a separate clip.
    const chest = c * (1 - 0.47 * jog) * free
    const drop = w * (4.8 * shift + 2.4 * lag)
    const ripple = flow * (1.95 * lag - 1.1 * lead)
    const brisk = e * (0.95 * compression - 0.32 * beat)
    const upper = drop + ripple
    rotate('Spine', -0.85 * chest + 0.72 * brisk, 0.5 * ripple, 0.32 * upper)
    rotate('Spine1', -1.28 * chest, 1.7 * accent * lag, 0.45 * upper)
    rotate(
      'Spine2',
      -1.56 * chest + 0.76 * brisk,
      0.82 * ripple + 0.85 * accent * lag,
      0.23 * upper,
    )
    rotate('Neck', 0.56 * chest - 0.72 * brisk, -0.88 * ripple, -0.37 * upper)
    rotate(
      'Head',
      -1.45 * chest - 0.47 * brisk,
      -0.41 * ripple - 1.7 * accent * lag,
      -0.44 * upper + 0.5 * w * lead,
    )
    if (settled) {
      hip.position.y -= 0.0015 * settled - 0.001 * Math.sign(lean) * balance
      hip.position.x += 0.002 * sin * settled
      hip.position.z += 0.002 * cos * settled
      rotate('Spine', -0.8 * settled, -2.15 * lean, 0.14 * lean + 1.54 * balance)
      rotate('Spine1', 1.48 * settled, -1.35 * lean, 1.38 * lean + 1.17 * balance)
      rotate('Spine2', 1.89 * settled, -0.83 * lean, 2.03 * lean - 0.77 * balance)
      rotate('Neck', 2.4 * settled, 1.21 * lean, -1.74 * lean - 0.9 * balance)
      rotate('Head', 0.41 * settled, 1.14 * lean, -2.26 * lean - 1.17 * balance)
    }
    if (intent) {
      hip.position.y -= intent * (0.006 - 0.008 * load)
      rotate('Spine', 1.63 * intent, 0, -0.33 * intent * transfer)
      rotate('Spine2', 0.44 * intent, 0, 0)
      rotate('Neck', -0.66 * intent, 0, 0)
      rotate('Head', -0.92 * intent, 0, 0)
    }
    // Lead with the unencumbered shoulder. The accent follows the foot
    // exchange rather than a free-running sine, even when interrupted.
    const cant = 2.66 * rock + 0.83 * bias
    const open = -roll * (2.82 * legLead - 0.96 * follow) - 2.12 * bias
    if (roll || bias) {
      hip.position.y -= 0.006 * Math.abs(roll) * (0.36 + 0.64 * compression)
      rotate('Spine', -0.78 * roll, 0.29 * open, 0.5 * cant)
      rotate('Spine1', -0.63 * roll, 0.38 * open, 0.33 * cant)
      rotate('Spine2', -0.72 * roll, 0.33 * open, 0.17 * cant)
      rotate('Neck', 0.79 * roll, -0.37 * open, -0.49 * cant)
      rotate('Head', 0.61 * roll, -0.52 * open, -0.48 * cant)
    }
    if (broad) {
      const shoulder = 1.23 * pitch + 0.68 * bias * broad
      const support = broad * (0.56 + 0.44 * load) * (1 + 0.26 * s.carrySide * legLead)
      hip.position.y -= 0.013 * support
      rotate('Spine', -0.45 * broad + 1.05 * support, -0.52 * pitch, 0.28 * shoulder)
      rotate('Spine1', -0.76 * broad, 0.74 * pitch, 0.39 * shoulder)
      rotate('Spine2', -0.67 * broad, 0.91 * pitch, 0.33 * shoulder)
      rotate('Neck', 0.79 * broad, -0.43 * pitch, -0.55 * shoulder)
      rotate('Head', 0.74 * broad, -0.58 * pitch, -0.46 * shoulder)
    }
    const armLead = legLead - 0.29 * exchange
    const room =
      3.1 * Math.max(0, s.hips) +
      4.0 * Math.max(0, s.build) +
      2.6 * Math.max(0, s.waist) -
      3.7 * Math.min(s.shoulders, 0) +
      0.9 * Math.max(0, s.torso)
    for (let i = 0; i < 2; i++) {
      const leg = pair[i]
      const side = i === 0 ? 'Left' : 'Right'
      const sign = i === 0 ? 1 : -1
      const behind = sign * armLead
      if (drive === signals) {
        // Retain room for the flexed knee and the returning boot even
        // on a close stance. A walk can use the full width adjustment.
        const width =
          s.stance * (s.stance > 0 ? 0.061 : 0.028 - 0.014 * leg.bias[6]) +
          0.009 * s.hips +
          0.008 * Math.max(0, s.build)
        const [acrossX, acrossZ, alongX, alongZ, clearance] = leg.bias
        const recovery =
          clearance *
          free *
          ((0.122 - 0.06 * jog) * s.footfall - 0.021 * s.weight + 0.027 * s.bounce)
        leg.target.x += acrossX * width + alongX * (step - 1)
        leg.target.z += acrossZ * width + alongZ * (step - 1)
        if (i === 1 && s.restWeight) {
          // Start pivots on the left ball all the way into Walk. Move only
          // the free foot and unwind that offset during its first swing.
          const anchor = s.restWeight * leg.bias[5]
          const open = 0.027 * Math.abs(anchor)
          const offset = 0.093 * anchor
          leg.target.x += acrossX * open + acrossZ * offset
          leg.target.z += acrossZ * open - acrossX * offset
        }
        const height = Math.max(0, leg.low)
        const clearanceScale = 1 - Math.exp((-height * height) / (0.05 + 0.153 * jog) ** 2)
        leg.lift =
          clearanceScale *
          (recovery < 0 ? Math.max(-0.53 * Math.max(0, leg.low - 0.008), recovery) : recovery)
        leg.target.y += leg.lift
      }
      const swing = (15 + 17 * jog) * gait * behind * s.swing
      const spread = (s.carriage > 0 ? 11.6 : Math.max(1.3, 4 - 0.34 * room)) * s.carriage + room
      const cross = Math.max(0, s.elbow) * Math.max(0, s.swing) * Math.max(0, s.torso) * gait
      const elbow =
        s.elbow * (s.elbow < 0 ? 5 + 22 * jog : 24) -
        3.6 * s.weight * free +
        gait * s.swing * (5.2 + 3.7 * behind)
      rotate(
        side + 'Shoulder',
        0,
        -0.24 * sign * swing,
        sign * (0.1 * spread - 2.8 * s.weight + 1.45 * s.footfall * moving),
      )
      rotate(
        side + 'Arm',
        -swing + 0.3 * elbow + 0.67 * posture - 1.42 * leanIn,
        sign * (-1.29 * s.swing + 4.8 * cross),
        sign * (spread + 0.15 * Math.abs(swing)),
      )
      // Fold in the elbows independently of the hands. At rest a
      // close arm should still leave the fingers alongside the hip.
      const tuck = -Math.min(0, s.carriage) * (5.9 - 3.7 * gait)
      rotate(side + 'ForeArm', -elbow, sign * 1.9 * s.elbow, sign * tuck)
      rotate(side + 'Hand', s.swing * behind * 5.4, sign * s.carriage * 6.4, 0)
      if (settled) {
        const soft = Math.max(0, sign * lean)
        const heavy = settled - soft
        rotate(
          side + 'Shoulder',
          0,
          -sign * (5.8 * settled + heavy),
          -sign * (5.7 * settled + 1.5 * heavy - 0.92 * balance * sign),
        )
        rotate(
          side + 'Arm',
          6.75 * soft + 6.35 * heavy,
          1.46 * lean,
          -1.32 * lean + sign * 1.36 * settled,
        )
        rotate(
          side + 'ForeArm',
          -6.68 * soft - 4.61 * heavy,
          sign * 4.3 * settled,
          -sign * 0.74 * settled,
        )
        rotate(side + 'Hand', 1.8 * soft + 1.2 * heavy, -sign * 3.22 * settled, 1.65 * lean)
      }
      if (bias || roll) {
        const held = Math.max(0, -sign * bias)
        const loose = Math.max(0, sign * bias)
        const returnSwing = (5.4 * held - 1.92 * loose) * behind
        if (broad) {
          const trail = broad * (0.75 + 0.25 * loose) * sign * follow
          rotate(side + 'Shoulder', 0, -sign * 1.4 * held * broad, 0.5 * pitch)
          rotate(side + 'Arm', 2.55 * trail, 0, -1.09 * pitch)
          rotate(side + 'ForeArm', -4.1 * trail, 0, -0.36 * pitch)
          rotate(side + 'Hand', 4.7 * trail, sign * 1.87 * held * broad, 0)
        }
        rotate(
          side + 'Shoulder',
          0,
          -sign * (1.6 * held + 0.8 * roll),
          0.92 * rock - sign * 1.18 * held,
        )
        rotate(side + 'Arm', returnSwing + 1.25 * held, 0, -0.86 * cant + sign * 0.42 * held)
        rotate(
          side + 'ForeArm',
          -5.7 * held + 1.65 * loose * sign * follow,
          sign * 1.19 * held,
          -0.22 * cant,
        )
        rotate(side + 'Hand', 3.4 * held + 2.7 * loose * sign * follow, sign * 1.86 * held, 0)
      }
      const trailing = sign * lag
      const sweep = sign * lead
      const ease = (1 - 0.4 * jog) * free
      const carry = sign * (3.7 * chest + 0.86 * e * gait + 2.3 * p * ease)
      const settle = sign * (1.45 * chest + 1.22 * f * compression - 1.07 * Math.max(0, -c) * free)
      rotate(side + 'Shoulder', -0.9 * l * trailing, carry, settle + 1.55 * w * lag)
      rotate(
        side + 'Arm',
        2.2 * l * trailing + 2.1 * w * sweep,
        sign * (-2.2 * p * ease + 2.6 * l * trailing),
        sign * (0.64 * f * beat + 0.43 * chest),
      )
      rotate(
        side + 'ForeArm',
        -5.25 * l * trailing - 3.6 * w * sweep + 1.75 * f * compression,
        sign * (3.15 * chest + 3.8 * p * ease),
        sign * (2.6 * l * sweep + 0.95 * trailing * w),
      )
      rotate(
        side + 'Hand',
        l * (8.5 * trailing - 4 * sweep) - 3.5 * chest,
        sign * (-7.4 * p * ease + 4.1 * w * sweep),
        sign * (-5 * p * ease + 4 * l * trailing),
      )
      release(side, sign, s.relax, gait, jog, legLead, follow, exchange)
    }
  }
  return {
    tune,
    apply,
    tempo,
    get inputs() {
      return inputs
    },
    get style() {
      return style
    },
    get scale() {
      return scale
    },
    get stride() {
      return step
    },
    get distance() {
      return scale * step
    },
    get arms() {
      return Math.max(arms, walkArms, restingArms)
    },
    get armWeight() {
      // The running hand is folded. Most clearance now comes from
      // the actual outfit instead of the straight-finger proxy.
      return Math.max(arms * (1 - 0.78 * signals[1]), walkArms * walking(signals), restingArms * signals[9])
    },
    get legs() {
      return (
        legs ||
        !!((style.walkRoll || style.walkDrive) && (signals[9] || walking(signals))) ||
        !!(style.restWeight && (signals[9] || pair[1].bias[5]))
      )
    },
  }
}
