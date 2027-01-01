// Two separate full-body tracks. Match the low walk to the controller's
// supporting foot and the lowering track to the current depth. The foot
// solver retains the game world's support on slopes and through turns.
import { Quaternion, Vector3 } from 'three'
import { bones } from './captures.js'
import { descent, lowStride } from './low-data.js'
import { decodeFrames } from './recording.js'
import { supportLegs } from './plant.js'

const V = () => new Vector3(),
  Q = () => new Quaternion()
const up = new Vector3(0, 1, 0)
const right = new Vector3(1, 0, 0),
  forward = new Vector3(0, 0, 1)
const clamp = (x) => Math.min(1, Math.max(0, x))
const ease = (x) => clamp(x) ** 2 * (3 - 2 * clamp(x))

// Shorter steps use the same support phase as the walking take. Solve
// cadence from the desired speed, so changing depth does not add glide.
export const lowStrideScale = (level) => 1 - (1 - 1.358 / 1.45333) * ease(level)
export const crouchRate = (level) => 1 - level / 9
export function crouchTarget(value) {
  return value === true ? 1 : Number.isFinite(value) ? clamp(value) : 0
}

export function crouchLayer(actor) {
  const lower = decodeFrames(descent),
    stride = decodeFrames(lowStride)
  const size = bones.length * 4 + 3
  const down = new Float32Array(size),
    step = new Float32Array(size),
    opposite = new Float32Array(size)
  const pivot = actor.byName.Hips,
    center = V(),
    target = V()
  const tracks = bones.map((key, i) => {
    const bone = actor.byName[key]
    const from = actor.restPose[bone.parent.name]?.rotation.clone().invert() ?? Q()
    const offset = 3 + i * 4
    let arm = null
    if (/Shoulder$|Arm$|Hand$/.test(key)) {
      // Derive each arm's relaxed centre from this take. Rotations in
      // the file are continuous in bind space even across the seam.
      const mean = Q(),
        sample = Q()
      const mate = (key.startsWith('Left') ? 'Right' : 'Left') + key.replace(/^(Right|Left)/, '')
      for (let j = 0; j < stride.frames - 1; ++j) {
        sample.fromArray(stride.values, j * size + offset).normalize()
        mean.slerp(sample, 1 / (1 + j))
      }
      arm = { mean, opposite: 3 + 4 * bones.indexOf(mate) }
    }
    return {
      key,
      arm,
      bone,
      from,
      to: actor.restPose[key].rotation,
      offset,
      old: Q(),
      side: key.startsWith('Left') ? 1 : -1,
    }
  })
  const feet = supportLegs(actor).map((leg, i) => ({
    ...leg,
    toe: actor.byName[leg.side + 'ToeBase'],
    sign: i === 0 ? 1 : -1,
    ground: 0,
    was: V(),
    low: V(),
    shoe: Q(),
    tip: Q(),
    air: 0,
    drift: V(),
    marks: actor.soleMarkers
      .filter(([name]) => name.startsWith(leg.side))
      .map(([name, local]) => ({
        node: actor.byName[name],
        local: V().fromArray(local),
        was: V(),
        height: Infinity,
      })),
    orient: Q(),
    toes: Q(),
  }))
  const f = V(),
    w = V(),
    tmp = V(),
    aim = V(),
    q = Q(),
    z = Q(),
    yaw = Q()
  const arms = feet.map((leg) => {
    const B = actor.byName,
      k = leg.side
    return {
      sign: leg.sign,
      shoulder: B[k + 'Arm'],
      side: B[k + 'UpLeg'],
      knee: B[k + 'Leg'],
      foot: B[k + 'Foot'],
      elbow: B[k + 'ForeArm'],
      wrist: B[k + 'Hand'],
    }
  })
  const thigh = V(),
    knee = V(),
    sole = V(),
    shoulder = V(),
    joint = V(),
    hand = V(),
    line = V(),
    axis = V(),
    closest = V()
  // A gloved hand can follow the side silhouette exactly and still hit
  // an unseen knee. Find the smallest correction at the shoulder.
  function avoidKnee(arm, scale, weight, moving) {
    hand.setFromMatrixPosition(arm.wrist.matrixWorld)
    joint.setFromMatrixPosition(arm.elbow.matrixWorld)
    shoulder.setFromMatrixPosition(arm.shoulder.matrixWorld)
    knee.setFromMatrixPosition(arm.knee.matrixWorld)
    sole.setFromMatrixPosition(arm.foot.matrixWorld)
    thigh.setFromMatrixPosition(arm.side.matrixWorld)
    // The profile shot never sees how far the trailing arm travels
    // sideways. Let it drop back under its shoulder until it needs
    // room for the leg. The guide below still has the final say.
    const style = actor.resolvedStyle
    const lowKey = moving * Math.min(1, (1 - style.swing) * 1.35)
    if (lowKey > 0) {
      aim.subVectors(hand, shoulder).multiplyScalar(1 / scale)
      const reach = aim.dot(f)
      const gap = aim.dot(w) * arm.sign - 0.034 - 0.021 * style.build - 0.035 * style.carriage
      const amount = 0.5 * (gap + Math.sqrt(gap * gap + 0.00015))
      const tuck = 0.115 * Math.tanh(amount / 0.086) * ease((0.22 - reach) / 0.4) * lowKey
      axis.lerpVectors(hand, joint, 0.24).sub(shoulder).cross(w).normalize()
      arm.shoulder.parent.getWorldQuaternion(q)
      axis.applyQuaternion(q.invert())
      z.setFromAxisAngle(axis, -arm.sign * tuck)
      arm.shoulder.quaternion.premultiply(z)
      arm.shoulder.updateMatrixWorld(true)
      hand.setFromMatrixPosition(arm.wrist.matrixWorld)
      joint.setFromMatrixPosition(arm.elbow.matrixWorld)
    }
    // The wrist moves quickly past the knee. Start clearing it before
    // the two are abreast. This keeps the elbow from popping sideways
    // on the one frame when a nearest-point test switches contacts.
    const build = actor.resolvedStyle.build
    let correction = 0
    for (let i = -2; i <= 3; i++) {
      tmp.lerpVectors(hand, joint, i / 4)
      const radius = Math.max(tmp.distanceTo(shoulder) / scale, 0.18)
      for (let j = 0; j < 2; j++) {
        line.subVectors(j ? thigh : sole, knee)
        const v = clamp(aim.subVectors(tmp, knee).dot(line) / line.lengthSq())
        closest.copy(knee).addScaledVector(line, v)
        aim.subVectors(tmp, closest).multiplyScalar(1 / scale)
        const gap = aim.dot(w) * arm.sign
        const fore = aim.dot(f) / (0.215 + 0.03 * j)
        const h = aim.y / 0.142
        const pad = 0.165 + 0.017 * j + 0.011 * build - 0.008 * Math.max(0, i)
        const expected = pad * Math.exp(-0.5 * (fore * fore + h * h))
        const need = expected - gap
        const room = 0.5 * (need + Math.sqrt(need * need + 0.00135))
        const amount = (room * ease(expected / 0.089) * ease((gap + 0.098) / 0.095)) / radius
        correction = Math.max(correction, amount)
      }
    }
    if (correction < 1e-5) return
    axis.lerpVectors(hand, joint, 0.22).sub(shoulder).cross(w).normalize()
    arm.shoulder.parent.getWorldQuaternion(q)
    axis.applyQuaternion(q.invert())
    z.setFromAxisAngle(axis, arm.sign * weight * 0.33 * Math.tanh(correction / 0.288))
    arm.shoulder.quaternion.premultiply(z)
    arm.shoulder.updateMatrixWorld(true)
  }
  // Match whichever part of this sole is still supporting the body.
  // Track one physical marker on both frames even as the lowest point
  // passes from heel to ball. The vertical path remains the film's.
  let elapsed = 0
  const shift = V(),
    travel = V()
  function plant(leg, scale, ground, amount) {
    if (elapsed > 0) {
      shift.subVectors(leg.goal, leg.ankle)
      let cost = Infinity,
        above = 1
      for (const mark of leg.marks) {
        tmp.copy(mark.local).applyMatrix4(mark.node.matrixWorld).add(shift)
        const y = (tmp.y - ground) / scale
        const h = Math.max(y, mark.height)
        const score = h + Math.min(0.005, (tmp.distanceTo(mark.was) * 0.21) / scale)
        if (score < cost) {
          cost = score
          above = h
          travel.subVectors(mark.was, tmp).setY(0)
        }
        mark.was.copy(tmp)
        mark.height = y
      }
      const speed = travel.length() / Math.max(1e-7, scale * elapsed)
      const pressure = ease((0.021 - above) / 0.018) * ease((1.65 - speed) / 0.94)
      leg.drift.addScaledVector(travel, pressure)
      const decay = (1 - pressure) * (9 + 23 * ease(above / 0.042))
      leg.drift.multiplyScalar(Math.exp(-decay * elapsed))
      leg.drift.clampLength(0, 0.092 * scale)
    }
    const groundControl = ease(amount / 0.113)
    const d = leg.drift.length() / scale
    if (d > 1e-7)
      leg.goal.addScaledVector(leg.drift, (groundControl * 0.082 * Math.tanh(d / 0.082)) / d)
  }
  function snapshot() {
    return [
      level,
      velocity,
      feet.map((leg) => ({
        drift: leg.drift.clone(),
        marks: leg.marks.map((m) => [m.was.clone(), m.height]),
      })),
    ]
  }
  let level = 0,
    velocity = 0,
    modified = false
  function restore() {
    if (!modified) return
    for (const track of tracks) track.bone.quaternion.copy(track.old)
    pivot.position.copy(center)
    modified = false
  }
  function set(value = 0, rate = 0, supports) {
    restore()
    level = crouchTarget(value)
    velocity = rate
    elapsed = 0
    for (const leg of feet) {
      const prev = supports?.[leg.i]
      leg.drift.set(0, 0, 0)
      if (prev) leg.drift.copy(prev.drift)
      for (const [i, m] of leg.marks.entries()) {
        m.height = prev?.marks[i][1] ?? Infinity
        if (prev) m.was.copy(prev.marks[i][0])
      }
    }
  }
  function advance(seconds, value) {
    elapsed = seconds
    const style = actor.resolvedStyle
    // Critically damped and reversible. Bound the rate near the middle
    // of the motion where the head travels furthest.
    const w =
      ((value >= level ? 12.65 : 12.24) * (1 + 0.084 * style.energy - 0.095 * style.weight)) /
      Math.sqrt(actor.scale)
    const error = level - value,
      b = velocity + w * error,
      decay = Math.exp(-w * seconds)
    const out = clamp(value + (error + b * seconds) * decay)
    const rate = 1.76 / Math.sqrt(actor.scale)
    level += Math.max(-rate * seconds, Math.min(rate * seconds, out - level))
    velocity = Math.max(-rate, Math.min(rate, (velocity - w * b * seconds) * decay))
    if (Math.abs(level - value) < 0.00075 && Math.abs(velocity) < 0.009) {
      level = value
      velocity = 0
      if (!level) set()
    }
  }

  function apply(walk = 0, phase = 0) {
    if (!level || modified) return
    actor.root.updateMatrixWorld(true)
    center.copy(pivot.position)
    for (const tr of tracks) tr.old.copy(tr.bone.quaternion)
    for (const leg of feet) {
      leg.read()
      leg.was.copy(leg.ankle)
      leg.ground = leg.floor()
      leg.foot.getWorldQuaternion(leg.orient)
      leg.toes.copy(leg.toe.quaternion)
    }
    modified = true
    const style = actor.resolvedStyle
    const face = actor.facing
    yaw.setFromAxisAngle(up, face - actor.heading)
    f.set(Math.sin(face), 0, Math.cos(face))
    w.set(f.z, 0, -f.x)
    // The camera and the input share a stride clock. First evaluate the
    // full low pose, including the ankles and toes. The following solve
    // only moves a support when the surface or the requested gait changes.
    const scale = actor.scale
    const depth = ease(level)
    const move = walk * depth
    const sit = ease(level / 0.35) * (1 - walk)
    lower.read(level, down)
    stride.read(phase, step)
    // Let the other half-step help estimate the far arm, which is
    // partly hidden by the torso in the original side camera.
    const reserve = style.swing < 0 ? 1 - 0.315 * style.swing : 1 - style.swing
    if (reserve > 0) stride.read((phase + 0.5) % 1, opposite)
    const spine = style.posture * 0.046 - style.confidence * 0.024
    for (const tr of tracks) {
      const { key, bone, from, to, offset, side } = tr
      q.fromArray(step, offset).normalize()
      if (tr.arm) {
        if (reserve > 0) {
          z.fromArray(opposite, tr.arm.opposite).normalize()
          z.y = -z.y
          z.z = -z.z
          q.slerp(z, Math.min(0.37, reserve * 0.292))
          q.slerp(
            tr.arm.mean,
            reserve * (key.endsWith('Shoulder') ? 0.42 : key.endsWith('ForeArm') ? 0.654 : 0.662),
          )
        }
        if (key.endsWith('ForeArm'))
          q.premultiply(z.setFromAxisAngle(right, 0.047 * reserve - 0.214 * style.elbow))
      }
      if (key === 'Hips') q.premultiply(yaw)
      else if (key.startsWith('Spine')) q.multiply(z.setFromAxisAngle(right, spine / 3))
      else if (key.endsWith('Arm') && !key.endsWith('ForeArm')) {
        q.premultiply(
          z.setFromAxisAngle(forward, side * (style.build * 0.069 + style.carriage * 0.06)),
        )
      }
      q.premultiply(from).multiply(to).normalize()
      bone.quaternion.copy(q)
    }
    target.fromArray(step)
    target.x *= 1 + 0.25 * style.sway
    target.y += -0.012 * style.weight + 0.2 * style.bounce * (target.y - 0.608)
    target.applyQuaternion(yaw)
    pivot.position.copy(target)
    actor.root.updateMatrixWorld(true)
    for (const leg of feet) {
      leg.read()
      leg.low.copy(leg.ankle)
      leg.air = Math.max(0, leg.floor() - actor.root.position.y)
      leg.foot.getWorldQuaternion(leg.shoe)
      leg.tip.copy(leg.toe.quaternion)
    }
    const still = sit / Math.max(1e-9, 1 - move)
    for (const tr of tracks) {
      const { bone, from, to, key, offset, old } = tr
      q.fromArray(down, offset).normalize()
      if (key === 'Hips') q.premultiply(yaw)
      q.premultiply(from).multiply(to).normalize()
      const breath = key === 'Head' || key === 'Neck' ? 0.043 : key.startsWith('Spine') ? 0.012 : 0
      q.slerp(old, 1 - still * (1 - breath))
      q.slerp(bone.quaternion, move)
      bone.quaternion.copy(q)
    }
    pivot.position
      .copy(center)
      .lerp(tmp.fromArray(down).applyQuaternion(yaw), still)
      .lerp(target, move)
    pivot.position.y += sit * (center.y - 1.014) * 0.34
    actor.root.updateMatrixWorld(true)
    for (const leg of feet) {
      q.copy(leg.orient).slerp(leg.shoe, move)
      leg.foot.parent.getWorldQuaternion(z).invert()
      leg.foot.quaternion.copy(z.multiply(q))
      leg.toe.quaternion.copy(leg.toes).slerp(leg.tip, move)
      leg.foot.updateMatrixWorld(true)
      leg.read()
      leg.goal.copy(leg.was).lerp(leg.low, move)
      const floor = actor.groundAt?.(leg.goal.x, leg.goal.z, actor.position.y) ?? actor.position.y
      leg.goal.y = leg.ground + move * (floor + leg.air - leg.ground) + leg.ankle.y - leg.floor()
      plant(leg, scale, floor, depth)
      leg.solve(0, f, leg.sign * (0.149 + style.stance * 0.067), 0.86 * depth * (1 - move))
    }
    elapsed = 0
    for (const arm of arms) avoidKnee(arm, scale, ease(level / 0.24), move)
    actor.root.updateMatrixWorld(true)
  }
  return {
    restore,
    snapshot,
    advance,
    set,
    apply,
    get level() {
      return level
    },
    get velocity() {
      return velocity
    },
  }
}
