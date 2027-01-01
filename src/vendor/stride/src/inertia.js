// Follow-through from the actual motion of the pelvis. Two response
// times measure the change in velocity. At constant speed the difference
// is zero. A third stage carries the arm and wrist after the trunk settles.
import { Vector3, Quaternion } from 'three'
import { brace } from './brace.js'
import { recoil } from './recoil.js'
const { min, max, tanh, expm1 } = Math
const smooth = (v) => {
  v = max(0, min(1, v))
  return v * v * (3 - 2 * v)
}
const gain = (x) => -expm1(-x)
export function inertia(root, bones, rotate, arm) {
  const last = new Vector3(),
    fast = new Vector3(),
    slow = new Vector3(),
    tail = new Vector3()
  const point = new Vector3(),
    v = new Vector3(),
    body = new Vector3(),
    hands = new Vector3()
  const basis = new Quaternion(),
    up = new Vector3(0, 1, 0)
  const press = brace(root, bones, rotate)
  const releaseMotion = recoil(bones)
  let samples = 0
  function reset() {
    releaseMotion.reset()
    samples = 0
    fast.set(0, 0, 0)
    slow.set(0, 0, 0)
    tail.set(0, 0, 0)
  }
  function measure(dt, style) {
    if (dt <= 1e-6) return
    point
      .copy(bones.Hips.position)
      .multiplyScalar(root.scale.x)
      .applyQuaternion(root.quaternion)
      .add(root.position)
    v.subVectors(point, last).multiplyScalar(1 / (root.scale.x * dt))
    last.copy(point)
    if (dt > 0.16 || v.lengthSq() > 16 * 16) reset()
    if (samples++ === 0) return
    if (samples === 2) {
      fast.copy(v)
      slow.copy(v)
      return
    }
    // A heavier body settles more slowly. Smooth the impulse before
    // rotating it to local space so a change of facing cannot invent a hit.
    const h = dt * (1 - 0.14 * style.weight + 0.09 * style.energy)
    fast.lerp(v, gain(h * 31))
    slow.lerp(v, gain(h * 9.25))
    body.subVectors(fast, slow)
    tail.lerp(body, gain(h * 13))
  }
  function apply(dt, style, facing, action, turn = 0, breath = 0) {
    measure(dt, style)
    if (samples < 3) return
    // A turn clip carries its yaw inside the hips until the last frame.
    basis.setFromAxisAngle(up, -facing)
    body.subVectors(fast, slow).applyQuaternion(basis)
    hands.copy(tail).applyQuaternion(basis)
    const intensity = 1 + 0.3 * style.expression + 0.27 * style.fluidity + 0.18 * style.weight
    // The captured first pose already contains the incoming offset.
    // Blend free motion out under load. The constrained pass below
    // handles the weight transfer through a planted palm.
    let amount = intensity
    if (action) {
      if (!action.plan.game || !action.plan.height) {
        releaseMotion.reset()
        return
      }
      amount *= smooth(action.elapsed / action.plan.enter)
    }
    let left = 1,
      right = 1
    if (action)
      for (const h of action.holds) {
        const load = 1 - smooth(h.weight / 0.55)
        if (h.side === 'left') left = load
        else right = load
      }
    const free = amount * min(left, right)
    const rise = tanh(body.y * 1.54)
    const side = tanh(body.x * 1.04)
    const surge = tanh(body.z * 1.21)
    const brake = releaseMotion.weight(dt, action) * Math.max(0, -tanh(hands.z * 1.76))
    const pitch = (1.32 * rise - 1.61 * surge + 5 * brake) * free
    const roll = 1.64 * side * free
    rotate('Spine', 0.36 * pitch, 0, 0.44 * roll)
    rotate('Spine1', 0.41 * pitch, 0, 0.35 * roll)
    rotate('Spine2', 0.23 * pitch, 0, 0.21 * roll)
    const release = tanh(1.97 * hands.y)
    const bank = tanh(1.19 * hands.x)
    const drag = tanh(1.85 * hands.z)
    // Let the eye line recover a fraction later than the rib cage.
    rotate('Neck', amount * (0.62 * rise - 0.55 * surge) - 0.3 * pitch, 0, -0.28 * roll)
    rotate(
      'Head',
      amount * (-1.16 * release + 0.94 * drag) - 0.35 * pitch,
      0,
      -1.04 * amount * bank,
    )
    function swing(s, k, factor) {
      const w = amount * factor
      if (w < 0.0001) return
      rotate(s + 'Shoulder', 0, k * 0.88 * surge * w, -k * 1.65 * rise * w)
      rotate(s + 'Arm', w * (2.47 * surge - 1.13 * drag), 0, w * (k * 0.91 * release - 1.66 * side))
      rotate(s + 'ForeArm', w * (2.07 * release + 1.82 * drag), k * w * 1.35 * bank)
      rotate(
        s + 'Hand',
        w * (3.16 * release - 2.84 * drag),
        k * w * 2.08 * bank,
        -k * w * 1.23 * release,
      )
    }
    swing('Left', 1, left)
    swing('Right', -1, right)
    releaseMotion.step(dt, style, action)
    if (action) {
      // A reaching arm can start beside the hip when entering from a walk.
      // Fade out this live envelope as the fitted hand path takes over.
      const ratio = action.elapsed / (action.plan.enter + action.plan.leadIn)
      const slow = action.plan.gait === 'Walk' ? 1 : 1 - smooth((action.plan.speed - 2.56) / 1.86)
      const entry = slow * smooth(ratio / 0.298) * smooth((1.165 - ratio) / 0.49)
      arm.clear(style, Math.max(entry, releaseMotion.clearance()) * min(left, right))
      press(action, amount, body, hands, turn, breath, style)
      root.updateMatrixWorld(true)
      for (const h of action.holds)
        h.position.setFromMatrixPosition(
          bones[h.side === 'left' ? 'LeftHand' : 'RightHand'].matrixWorld,
        )
    }
  }
  const memory = [last, fast, slow, tail]
  return {
    reset,
    apply,
    free(style) {
      arm.clear(style, releaseMotion.clearance())
    },
    snapshot: () => ({
      samples,
      releaseMotion: releaseMotion.snapshot(),
      data: memory.map((v) => v.clone()),
    }),
    restore(s) {
      samples = s.samples
      releaseMotion.restore(s.releaseMotion)
      memory.forEach((v, i) => v.copy(s.data[i]))
    },
  }
}
