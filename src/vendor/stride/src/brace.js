// When the hands have taken the weight, moving a collarbone in isolation
// would move the fingers as well. Distribute the correction through the
// two arms and shared spine. No scale changes or joint translations.
import { Vector3, Quaternion } from 'three'
const { min, max, sqrt, tanh } = Math
const smooth = (x) => {
  x = min(1, max(0, x))
  return x * x * (3 - 2 * x)
}
const axis = new Vector3(),
  q = new Quaternion()
export function yawAroundUp(b, yaw) {
  if (!yaw) return
  b.parent.getWorldQuaternion(q)
  axis.set(0, 1, 0).applyQuaternion(q.invert())
  b.quaternion.premultiply(q.setFromAxisAngle(axis, yaw)).normalize()
}
function ramp(t) {
  t = min(1, max(0, t))
  return t * t * t * (10 + t * (-15 + t * 6))
}
export function braceMask(action) {
  const f = action.frame
  return action.plan.take === 'speedVault'
    ? ramp((f - 2) / 15) * ramp((57 - f) / 13)
    : action.plan.take === 'mantle'
      ? ramp((f - 1) / 13) * ramp((59 - f) / 14)
      : 0
}
// Small symmetric positive definite system for Cartesian errors at both wrists.
function solve(A, v) {
  for (let i = 0; i < 6; i++) {
    for (let j = 0; j <= i; j++) {
      let x = A[i * 6 + j]
      for (let k = 0; k < j; k++) x -= A[i * 6 + k] * A[j * 6 + k]
      A[i * 6 + j] = i === j ? sqrt(x) : x / A[j * 6 + j]
    }
    for (let k = 0; k < i; k++) v[i] -= A[i * 6 + k] * v[k]
    v[i] /= A[i * 6 + i]
  }
  for (let i = 5; i >= 0; i--) {
    for (let k = i + 1; k < 6; k++) v[i] -= A[k * 6 + i] * v[k]
    v[i] /= A[i * 6 + i]
  }
}
function constraints(root, bones) {
  const joints = []
  const add = (name, weight, side = -1) =>
    joints.push({ b: bones[name], weight, side, levers: [new Vector3(), new Vector3()] })
  const hands = ['Left', 'Right'].map((name, i) => {
    add(name + 'Shoulder', 1.85, i)
    add(name + 'Arm', 0.46, i)
    add(name + 'ForeArm', 0.72, i)
    return {
      b: bones[name + 'Hand'],
      p: new Vector3(),
      q: new Quaternion(),
      w: 0,
      now: new Vector3(),
      force: new Vector3(),
    }
  })
  add('Spine', 0.083)
  add('Spine1', 0.113)
  add('Spine2', 0.135)
  const A = new Float64Array(36),
    v = new Float64Array(6)
  const dq = new Quaternion(),
    inv = new Quaternion(),
    tmp = new Vector3(),
    r = new Vector3(),
    theta = new Vector3()
  function pin() {
    A.fill(0)
    for (let i = 0; i < 2; i++) {
      const h = hands[i]
      // For a one-handed vault leave a 3 × 3 identity block on the
      // swinging side. No constraint or torque acts on that wrist.
      const offset = 3 * i
      if (h.w) {
        h.now.setFromMatrixPosition(h.b.matrixWorld)
        r.subVectors(h.p, h.now).toArray(v, offset)
      } else v.fill(0, offset, offset + 3)
      const diagonal = h.w ? 6e-7 * root.scale.x ** 2 : 1
      for (let d = 0; d < 3; d++) A[(offset + d) * 7] = diagonal
    }
    // For a small angular change a, the wrist displacement is a × r.
    // Build J W Jᵀ directly from lever pairs for the two endpoints.
    for (const { b, weight, side, levers } of joints) {
      tmp.setFromMatrixPosition(b.matrixWorld)
      for (let i = 0; i < 2; i++) {
        const a = levers[i]
        if (!hands[i].w || (side !== -1 && i !== side)) continue
        a.subVectors(hands[i].now, tmp)
        for (let j = 0; j <= i; j++) {
          if (!hands[j].w || (side !== -1 && j !== side)) continue
          const g = levers[j],
            d = a.dot(g),
            offset = 18 * i + 3 * j
          for (let k = 0; k < 3; k++)
            for (let l = 0; l < 3; l++)
              A[offset + 6 * k + l] +=
                weight * ((k === l ? d : 0) - g.getComponent(k) * a.getComponent(l))
        }
      }
    }
    solve(A, v)
    for (let i = 0; i < 2; i++) hands[i].force.fromArray(v, 3 * i)
    for (const { b, weight, side, levers } of joints) {
      theta.set(0, 0, 0)
      for (let i = 0; i < 2; i++)
        if (hands[i].w && (i === side || side === -1))
          theta.add(r.crossVectors(levers[i], hands[i].force))
      const angle = theta.length()
      if (angle < 1e-9) continue
      b.parent.matrixWorld.decompose(tmp, inv, r)
      theta.multiplyScalar(1 / angle).applyQuaternion(inv.invert())
      b.quaternion.premultiply(dq.setFromAxisAngle(theta, weight * angle)).normalize()
    }
    bones.Spine.updateWorldMatrix(true, true)
  }
  function solveWrists() {
    // Re-linearize on each pass as the shoulders and the two elbows move.
    for (let i = 0; i < 3; i++) pin()
    for (const h of hands) {
      if (!h.w) continue
      h.b.parent.matrixWorld.decompose(r, inv, tmp)
      h.b.quaternion.copy(inv.invert().multiply(h.q)).normalize()
    }
  }
  return { hands, solveWrists }
}

// A build change moves the arm socket along the rotating clavicle. Aim for
// the recorded wrist minus that offset. The existing support solve keeps
// the styled bone lengths and the original palm orientation.
export function fitGrip(actor, plan) {
  const rail = plan.take === 'speedVault'
  if (!rail && plan.take !== 'mantle') return
  const { byName, restPose } = actor
  const sockets = ['Left', 'Right'].map((prefix) => {
    const arm = byName[prefix + 'Arm']
    const collar = restPose[arm.parent.name]
    const bind = restPose[arm.name].position.clone().sub(collar.position)
    bind.applyQuaternion(collar.rotation.clone().invert())
    return { arm, bind }
  })
  const delta = new Vector3(), tmp = new Vector3()
  let solver
  return (frame) => {
    const w = braceMask({ plan, frame })
    if (!w || sockets.every(({ arm, bind }) => arm.position.distanceToSquared(bind) < 1e-12)) return
    solver ??= constraints(actor.root, byName)
    byName.Spine.updateWorldMatrix(true, true)
    for (const [i, h] of solver.hands.entries()) {
      h.w = !rail || (i === 0 ? plan.side === 'right' : plan.side === 'left')
      if (!h.w) continue
      const { arm, bind } = sockets[i]
      h.b.matrixWorld.decompose(h.p, h.q, tmp)
      delta.copy(bind).applyMatrix4(arm.parent.matrixWorld)
      delta.sub(tmp.setFromMatrixPosition(arm.matrixWorld))
      h.p.addScaledVector(delta, w)
    }
    solver.solveWrists()
  }
}

export function brace(root, bones, rotate) {
  const { hands, solveWrists } = constraints(root, bones)
  const tmp = new Vector3()
  function press(action, amount, body, handsLag, turn, breath, style) {
    const p = action.plan
    const rail = p.take === 'speedVault'
    if (!amount || (!rail && p.take !== 'mantle')) return
    const sum = braceMask(action)
    if (sum < 1e-6) return
    const [left, right] = hands
    left.w = +(p.side === 'right' || !rail)
    right.w = +(p.side === 'left' || !rail)
    const w = amount * sum
    const sign = p.side === 'left' ? 1 : -1
    const side = tanh(3.08 * body.x),
      slowSide = tanh(3.2 * handsLag.x)
    const brake = -tanh(1.4 * body.z),
      slowBrake = -tanh(1.29 * handsLag.z)
    const lift = tanh(1.43 * body.y),
      pressure = tanh(1.69 * handsLag.y)
    const attack = smooth((p.speed - 1.33) / 5.69) - 0.5
    const weight = w * (1 + 0.24 * style.weight)
    const steer = turn * 12
    const pitch = w * (1.48 * brake + 0.8 * pressure - 1.94 * lift + 1.31 * attack - 0.7 * breath)
    const twist =
      w * (sign * (2.78 * slowBrake - 1.64 * pressure + 0.66 * style.twist) - 2.14 * side)
    const roll =
      w *
      (3.7 * side -
        1.26 * slowSide +
        sign * (rail ? 1.8 * pressure - 0.72 : 1.64 * lift - 2.29 * pressure))
    bones.Spine.updateWorldMatrix(true, true)
    for (const h of hands) if (h.w) h.b.matrixWorld.decompose(h.p, h.q, tmp)
    rotate('Spine', 0.28 * pitch, 0.18 * twist, 0.41 * roll)
    rotate('Spine1', 0.43 * pitch, 0.41 * twist, 0.34 * roll)
    rotate('Spine2', 0.29 * pitch, 0.41 * twist, 0.25 * roll)
    yawAroundUp(bones.Spine1, (steer * sum * Math.PI) / 180)
    for (const k of [1, -1]) {
      const load = (k === 1 ? left : right).w
      const push = (1.18 * pressure - 2.62 * lift - 1.4 * brake) * weight * load
      const reach =
        (1.75 * brake + 1.23 * slowBrake - 0.23 * k * steer - 0.73 * pressure) * weight * load
      rotate((k === 1 ? 'Left' : 'Right') + 'Shoulder', 0, -k * reach, -k * push)
    }
    bones.Spine.updateWorldMatrix(true, true)
    solveWrists()
    rotate('Neck', -0.23 * pitch, -0.21 * twist, -0.21 * roll)
    rotate('Head', -0.28 * pitch, -0.19 * twist, -0.31 * roll)
  }
  return press
}
