// A two-link solver in a metre-scale frame fixed at the start of the action.
// Only the final root is in game space. The same curves can drive a preview,
// a moving player, a humanoid adapter or a baked animation.
import { Vector3, Quaternion, Matrix4, Euler } from 'three'

const V = (...args) => new Vector3(...args)
const Q = () => new Quaternion()
const Y = V(0, 1, 0)
const rad = Math.PI / 180
const yaw = (a) => Q().setFromAxisAngle(Y, a)
const rot = (x, y, z) => Q().setFromEuler(new Euler(x * rad, y * rad, z * rad, 'YXZ'))
const clamp = (v, lo = 0, hi = 1) => Math.max(lo, Math.min(v, hi))
const lerp = (a, b, t) => a + (b - a) * t
function smooth(a, b, t) {
  const u = clamp((t - a) / (b - a))
  return u * u * (3 - 2 * u)
}
const dir = (a, b) => b.clone().sub(a).normalize()
const sideName = (s) => (s === 1 ? 'Left' : 'Right')

function basis(axis, normal) {
  const a = axis.clone().normalize()
  const c = V().crossVectors(a, normal).normalize()
  return Q().setFromRotationMatrix(new Matrix4().makeBasis(a, V().crossVectors(c, a), c))
}
// Carry twist around a bending limb with the plane of flexion. A simple
// lookAt on each link can suddenly flip the knee or wind up the forearm.
function limb(rest, s, names, arm) {
  const keys = names.map((k) => sideName(s) + k)
  const [a, b, c] = keys.map((k) => rest[k])
  const hinge = V().crossVectors(
    dir(a.position, c.position),
    arm ? V(s * 0.15, -0.1, -1) : V(0, 0, 1),
  )
  const align = (u, v) => basis(dir(u.position, v.position), hinge).invert().multiply(u.rotation)
  return {
    keys,
    A: a.position.distanceTo(b.position),
    B: b.position.distanceTo(c.position),
    upper: align(a, b),
    lower: align(b, c),
    end: b.rotation.clone().invert().multiply(c.rotation),
  }
}
function projectedPole(start, mid, end) {
  const d = dir(start, end)
  const p = mid.clone().sub(start)
  return p.addScaledVector(d, -p.dot(d)).normalize()
}
function mixVec(a, b, c, k, l) {
  return a.clone().lerp(b, k).lerp(c, l)
}
function mixQuat(a, b, c, k, l) {
  return a.clone().slerp(b, k).slerp(c, l).normalize()
}

export function palmDown(wrist, s) {
  return basis(V(0, 0, 1), V(0, -1, 0))
    .multiply(basis(V(0.16 * s, -0.9, 0.42), V(-s, 0.02, 0.02)).invert())
    .multiply(wrist)
}
export function actionRig(actor) {
  const B = actor.byName,
    R = actor.restPose
  const all = actor.bones
  const sides = [1, -1]
  const limbs = sides.map((s) => {
    const prefix = sideName(s)
    const foot = prefix + 'Foot',
      toe = prefix + 'ToeBase',
      hand = prefix + 'Hand'
    const toToe = dir(R[foot].position, R[toe].position)
    const flat = yaw(-Math.atan2(toToe.x, toToe.z)).multiply(R[foot].rotation)
    const toeLocal = R[foot].rotation.clone().invert().multiply(R[toe].rotation)
    const markers = actor.soleMarkers
      .filter(([k]) => k.startsWith(prefix))
      .map(([k, v]) => [k, V(...v)])
    const wrist = R[hand].rotation
    const grip = palmDown(wrist, s)
    return {
      s,
      prefix,
      foot,
      toe,
      hand,
      flat,
      toeLocal,
      markers,
      grip,
      leg: limb(R, s, ['UpLeg', 'Leg', 'Foot'], false),
      arm: limb(R, s, ['Arm', 'ForeArm', 'Hand'], true),
    }
  })
  const P = {},
    W = {}
  for (const b of all) {
    P[b.name] = V()
    W[b.name] = Q()
  }
  function child(name) {
    const n = B[name],
      parent = n.parent.name
    P[name].copy(n.position).applyQuaternion(W[parent]).add(P[parent])
  }
  function place(name, q) {
    if (name !== 'Hips') child(name)
    W[name].copy(q)
  }
  function soleOffset(l, footQ, toeQ) {
    const delta = B[l.toe].position.clone().applyQuaternion(footQ)
    const tq = footQ.clone().multiply(toeQ)
    let low = Infinity
    for (const [key, v] of l.markers) {
      const h =
        key === l.foot
          ? v.clone().applyQuaternion(footQ).y
          : v.clone().applyQuaternion(tq).y + delta.y
      low = Math.min(low, h)
    }
    return low
  }
  function snapshot(offset = V(), swivel = 0) {
    // Record orientations in one coordinate system. This also works when
    // an in-place turn is requested at a nonzero world heading.
    const p = {},
      q = {},
      endpoints = {}
    const spin = yaw(swivel)
    p.Hips = B.Hips.position.clone().applyQuaternion(spin).add(offset)
    q.Hips = spin.multiply(B.Hips.quaternion)
    for (const b of all) {
      if (b.name === 'Hips') continue
      const k = b.parent.name
      p[b.name] = b.position.clone().applyQuaternion(q[k]).add(p[k])
      q[b.name] = q[k].clone().multiply(b.quaternion)
    }
    for (const l of limbs) {
      const pole = ({ keys }) => projectedPole(...keys.map((k) => p[k]))
      const toes = B[l.toe].quaternion.clone()
      endpoints[l.s] = {
        at: [p[l.foot].x, p[l.foot].y + soleOffset(l, q[l.foot], toes), p[l.foot].z],
        knee: pole(l.leg),
        elbow: pole(l.arm),
        toes,
      }
    }
    return { p, q, feet: endpoints }
  }
  function chain(l, target, hint, from, to, k, f, rigid) {
    const [a, b, c] = l.keys,
      start = P[a]
    const axis = target.clone().sub(start)
    const reach = axis.length()
    if (reach < 1e-6) axis.set(0, -1, 0)
    else axis.multiplyScalar(1 / reach)
    const max = l.A + l.B
    const join = clamp(4 * k * (1 - f))
    const softness = 1e-8 + lerp(0.03304, 0.00094, rigid) * join * join * (3 - 2 * join)
    const d = Math.max(
      Math.abs(l.A - l.B) + 0.001,
      reach <= max - softness
        ? reach
        : max - softness * Math.exp((max - softness - reach) / softness),
    )
    const along = (d * d + l.A * l.A - l.B * l.B) / (2 * d)
    const width = Math.sqrt(Math.max(1e-10, l.A * l.A - along * along))
    const pole = hint.addScaledVector(axis, -hint.dot(axis))
    if (pole.lengthSq() < 1e-9) {
      pole.set(0.05, 0, 1)
      pole.addScaledVector(axis, -pole.dot(axis))
    }
    pole.normalize()
    const joint = axis.clone().multiplyScalar(along).addScaledVector(pole, width).add(start)
    const tip = axis.clone().multiplyScalar(d).add(start)
    const hinge = V().crossVectors(axis, pole).normalize()
    function link(name, u, v, rest) {
      const toward = dir(u, v)
      const orient = basis(toward, hinge).multiply(rest)
      if (k < 1 || f > 0) {
        // Interpolate only axial twist against the incoming and outgoing
        // gaits. Endpoints must stay planted throughout the blend.
        const ref = R[name].position
        const next = R[name === a ? b : c].position
        const local = dir(ref, next).applyQuaternion(R[name].rotation.clone().invert())
        function guided(frame) {
          const q = frame.q[name]
          return Q().setFromUnitVectors(local.clone().applyQuaternion(q), toward).multiply(q)
        }
        if (k < 1) orient.slerp(guided(from), 1 - k)
        if (f > 0) orient.slerp(guided(to), f)
      }
      W[name].copy(orient).normalize()
    }
    link(a, start, joint, l.upper)
    link(b, joint, tip, l.lower)
    P[b].copy(joint)
    P[c].copy(tip)
    return Math.max(0, reach - max)
  }
  function boot(l, m, from, to) {
    const { foot, toe, s } = l,
      { at, enter: k, exit: f, load } = m
    const [x, gap, z, pitch = 0, twist = 0, bank = 0] = at
    const a = from.feet[s],
      b = to.feet[s]
    const q = m.rotation ?? rot(pitch, twist, bank).multiply(l.flat)
    const orientation = mixQuat(from.q[foot], q, to.q[foot], k, f)
    const tq = m.toes ?? mixQuat(a.toes, l.toeLocal, b.toes, k, f)
    W[foot].copy(orientation)
    W[toe].multiplyQuaternions(orientation, tq)
    const point = V(x, gap - soleOffset(l, orientation, tq), z)
    // Rotate about the front of the shoe on toe-off.
    const shift = m.roll ?? 0
    if (shift) {
      point.x += Math.sin(twist * rad) * shift
      point.z += Math.cos(twist * rad) * shift
    }
    const ordinary = V(s * 0.115, 0.12, 1).applyAxisAngle(Y, twist * rad)
    const pole = mixVec(a.knee, m.pole ?? ordinary, b.knee, k, f)
    return { l, point, pole, k, f, load }
  }
  function solve(frame, from, to) {
    const { enter, exit, heading, root, hips, pose, feet, arms } = frame
    const [pitch, roll, hipYaw, chestYaw, look, headYaw] = pose
    const capture = frame.capture
    const recorded = (key) => capture.q[key].clone().multiply(R[key].rotation)
    const headingDeg = heading / rad
    const aim = headingDeg + headYaw
    const chest = chestYaw + headingDeg
    const twist = chestYaw - hipYaw
    function body(name, x, y, z) {
      const q = rot(x, y, z).multiply(R[name].rotation)
      if (capture) {
        const measured = recorded(name)
        const style = capture.style
        const torso = name !== 'Head' && name !== 'Neck'
        const expression = 1 - capture.support
        const pitch = torso
          ? 2.86 * style.posture - 1.13 * style.confidence
          : -2.85 * style.confidence
        measured.premultiply(rot(pitch * expression, 0, 0))
        q.slerp(measured, name === 'Hips' ? (capture.pelvis ?? capture.weight) : capture.weight)
      }
      place(name, mixQuat(from.q[name], q, to.q[name], enter, exit))
    }
    P.Hips.fromArray(hips)
    body('Hips', pitch * 0.53, hipYaw + headingDeg, roll * 0.87)
    // Lower the loaded hip only as far as required for a straight leg.
    const shoes = limbs.map((l) => boot(l, feet[l.s], from, to))
    let correction = 0
    for (const { l, point, load } of shoes) {
      const a = l.leg.keys[0]
      child(a)
      const delta = P[a].clone().sub(point)
      const reach = l.leg.A + l.leg.B - 0.0007
      const drop = delta.y - Math.sqrt(Math.max(0, reach * reach - delta.x ** 2 - delta.z ** 2))
      correction = Math.max(correction, Math.min(0.09, drop) * load)
    }
    // Do not add clearance a second time to a solved gait snapshot.
    P.Hips.y -= correction * clamp(8 * enter * (1 - exit))
    body('Spine', pitch * 0.87, chest - 0.62 * twist, roll * 0.99)
    body('Spine1', pitch * 1.12 + 3, chest - 0.28 * twist, roll * 1.04)
    body('Spine2', pitch * 1.14 + 5, chest, roll)
    body('Neck', lerp(pitch, look, 0.67), lerp(chest, aim, 0.62), roll * 0.64)
    body('Head', look, aim, roll * 0.4)
    // Bring the chest and clavicles over fixed contacts. A fitted shoulder
    // may be a few centimetres outside the reach of this character. Rotate
    // the upper body about the lumbar spine until both reach spheres contain
    // their palms. This preserves the foot and hip tracks through the push.
    const loaded = []
    for (const { s, prefix, arm } of limbs) {
      const m = arms[s],
        clav = prefix + 'Shoulder'
      const rest = R.Spine2.rotation.clone().invert().multiply(R[clav].rotation)
      const shrug = rot(0, -s * (m.reach ?? 0), s * (m.lift ?? 0))
      const shoulder = W.Spine2.clone().multiply(shrug).multiply(rest)
      if (capture) shoulder.slerp(recorded(clav), capture.weight * (1 - 0.63 * (m.grip ?? 0)))
      place(clav, mixQuat(from.q[clav], shoulder, to.q[clav], enter, exit))
      child(arm.keys[0])
      if (m.anchor && m.grip > 0) loaded.push({ m, arm, clav })
    }
    if (loaded.length) {
      const torso = ['Spine', 'Spine1', 'Spine2', 'Neck', 'Head', 'LeftShoulder', 'RightShoulder']
      const start = torso.map((name) => W[name].clone())
      const load = Math.max(...loaded.map(({ m }) => m.grip))
      const influence = smooth(0.003, 0.966, load)
      const axisAngle = (v) => {
        const a = v.length()
        return a > 1e-8 ? Q().setFromAxisAngle(v.multiplyScalar(1 / a), a) : Q()
      }
      for (let i = 0; i < 5; i++) {
        for (const { m, arm, clav } of loaded) {
          const end = P[arm.keys[0]]
          const along = m.anchor.clone().sub(end)
          const distance = along.length()
          const x = distance - (arm.A + arm.B - 0.01)
          // Smoothly yield just before the elbow would straighten.
          const gap = 0.5 * (x + Math.sqrt(x * x + 0.000022)) * smooth(0, 0.945, m.grip / load)
          if (gap < 0.00004) continue
          along.normalize()
          const spine = end.clone().sub(P.Spine).cross(along)
          const collar = end.clone().sub(P[clav]).cross(along)
          const gain = gap / (spine.lengthSq() + 1.42 * collar.lengthSq() + 0.0075)
          const a = axisAngle(spine.multiplyScalar(gain))
          const b = axisAngle(collar.multiplyScalar(1.42 * gain))
          const neck = Q().slerp(a, 0.61),
            head = Q().slerp(a, 0.22)
          for (const name of torso) {
            W[name].premultiply(name === 'Head' ? head : name === 'Neck' ? neck : a)
            if (name === clav) W[name].premultiply(b)
            child(name)
          }
          for (const l of limbs) child(l.arm.keys[0])
        }
      }
      if (influence < 1) {
        torso.forEach((name, i) => {
          W[name].slerp(start[i], 1 - influence)
          child(name)
        })
        for (const l of limbs) child(l.arm.keys[0])
      }
    }
    const error = { feet: [], hands: [] }
    for (const { l, point, pole, k, f, load } of shoes) {
      const { s, leg, arm, prefix, hand } = l
      child(leg.keys[0])
      if (capture) {
        const upper = capture.p[prefix + 'UpLeg'],
          middle = capture.p[prefix + 'Leg'],
          lower = capture.p[prefix + 'Foot']
        const forward = middle.clone().sub(upper)
        const normal = lower.clone().sub(upper).normalize()
        forward.addScaledVector(normal, -forward.dot(normal))
        const strength = smooth(0.025, 0.17, forward.length())
        if (strength > 0) {
          forward.normalize()
          const safe = smooth(-0.19, 0.63, forward.dot(pole))
          pole.lerp(
            forward,
            safe * strength * k * (1 - f) * (s === capture.trail ? capture.rear : capture.legs),
          )
        }
      }
      error.feet.push(chain(leg, point, pole, from, to, k, f, load))
      child(l.toe)
      const m = arms[s],
        a = arm.keys[0]
      const grasp = m.grip ?? 0
      const goal = V(...m.offset)
        .applyAxisAngle(Y, heading)
        .add(P[a])
      if (capture) {
        const measured = capture.p[hand].clone().sub(capture.p[a])
        const v = capture.style
        const width = s * (0.018 * v.build + 0.022 * v.carriage + 0.017 * v.elbow)
        measured.x += width
        measured.z *= 1 + 0.135 * v.swing
        const guarded = capture.crouch
        if (guarded) measured.x = s * Math.max(0.064, s * measured.x)
        const blend = capture.arms * (1 - 0.8 * grasp) * (m.transfer ?? 1)
        goal.lerp(measured.add(P[a]), blend)
      }
      // In a profile take the far wrist can project exactly onto the hip
      // or thigh. Retain the measured swing and move the hand around the
      // outside of the leg, in the moving pelvis frame.
      if (capture?.guard) {
        const hip = P[leg.keys[0]]
        const out = V(s, 0, 0)
          .applyQuaternion(R.Hips.rotation.clone().invert())
          .applyQuaternion(W.Hips)
        out.y = 0
        out.normalize()
        const softPlus = (x) => 0.5 * (x + Math.sqrt(x * x + 0.0006))
        const torso = goal.clone().sub(P.Hips).dot(out)
        const thickness = 0.229 + 0.008 * capture.style.build + 0.012 * capture.style.carriage
        const influence = 1 - smooth(0.265, 0.481, Math.abs(goal.z - P.Hips.z)) * 0.55
        const open = softPlus(thickness - torso) * influence
        goal.addScaledVector(out, open)
        const line = P[leg.keys[1]].clone().sub(hip)
        const dist = goal.clone().sub(hip)
        const k = clamp(line.dot(dist) / line.lengthSq())
        dist.addScaledVector(line, -k)
        const along = dist.dot(out)
        const cross = Math.sqrt(Math.max(0, dist.lengthSq() - along * along))
        const room = 0.154 + 0.008 * capture.style.build
        goal.addScaledVector(out, softPlus(room - along) * (1 - smooth(0.05, 0.19, cross)))
      }
      if (m.guard) {
        // A crouched knee can pass below a lowering wrist during a turn.
        // Lift the hand gently over that thigh without widening both arms.
        const thigh = P[leg.keys[0]]
        const line = P[leg.keys[1]].clone().sub(thigh)
        const u = clamp(goal.clone().sub(thigh).dot(line) / line.lengthSq())
        const close = line.multiplyScalar(u).add(thigh)
        const clearance = Math.hypot(goal.x - close.x, goal.z - close.z)
        const lift = close.y + m.guard - 0.46 * clearance - goal.y
        goal.y += 0.5 * (lift + Math.sqrt(lift * lift + 0.0009))
      }
      if (m.anchor) goal.lerp(m.anchor, grasp)
      if (m.drop) goal.y -= m.drop * (1 - grasp)
      if (m.arc) goal.y += m.arc
      if (m.lip) {
        const [far, height, release] = m.lip
        const skim =
          Math.sqrt(release) * (1 - smooth(far + 0.064, far + 0.214, goal.z)) * (1 - grasp)
        const delta = height + 0.172 - goal.y
        goal.y += 0.5 * (delta + Math.sqrt(delta * delta + 0.0004)) * skim
      }
      const weight = m.enter ?? enter,
        leaving = m.exit ?? exit
      const target = mixVec(from.p[hand], goal, to.p[hand], weight, leaving)
      const bend = V(...(m.pole ?? [s * 0.32, -0.22, -1])).applyAxisAngle(Y, heading)
      if (capture) {
        const root = capture.p[a],
          mid = capture.p[prefix + 'ForeArm'],
          tip = capture.p[hand]
        const newPole = mid.clone().sub(root),
          axis = tip.clone().sub(root).normalize()
        newPole.addScaledVector(axis, -newPole.dot(axis))
        const shape = smooth(0.014, 0.089, newPole.length())
        if (shape) {
          newPole.normalize()
          const mix = shape * (1 - grasp) * smooth(-0.72, 0.25, newPole.dot(bend))
          bend.normalize().lerp(newPole, mix * 0.91)
        }
      }
      if (m.peel) {
        const out = m.peel
        target.x += s * out * weight * (1 - leaving)
        bend.x += s * out * 6
      }
      const hint = mixVec(from.feet[s].elbow, bend, to.feet[s].elbow, weight, leaving)
      error.hands.push(chain(arm, target, hint, from, to, weight, leaving, grasp ** 6))
      const wrist = W[arm.keys[1]].clone().multiply(arm.end)
      if (capture) wrist.slerp(recorded(hand), 0.56 * (1 - grasp))
      if (m.twist) wrist.premultiply(rot(...m.twist))
      if (m.anchor) wrist.slerp(yaw((m.palmYaw ?? 0) * rad).multiply(l.grip), m.flat ?? grasp)
      W[hand].copy(mixQuat(from.q[hand], wrist, to.q[hand], weight, leaving))
    }
    const back = yaw(-heading)
    B.Hips.position
      .copy(P.Hips)
      .sub(V(...root))
      .applyQuaternion(back)
    B.Hips.quaternion.multiplyQuaternions(back, W.Hips).normalize()
    for (const b of all)
      if (b.name !== 'Hips')
        b.quaternion.copy(W[b.parent.name]).invert().multiply(W[b.name]).normalize()
    return error
  }
  return { snapshot, solve }
}
