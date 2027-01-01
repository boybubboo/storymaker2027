// Least-change two-link adjustment. Keep the original foot orientation,
// pole direction and axial twist when a support target moves.
import { Vector3, Quaternion } from 'three'
const V = () => new Vector3(),
  Q = () => new Quaternion()
const { min, max, sqrt, abs, hypot } = Math
const smooth = (u) => ((u = min(1, max(0, u))), u * u * (3 - 2 * u))
const up = new Vector3(0, 1, 0)
export function supportLegs(actor) {
  const B = actor.byName
  const axis = V(),
    pole = V(),
    knee = V(),
    p = V(),
    tmp = V(),
    rq = Q(),
    dq = Q(),
    before = Q(),
    aim = V()
  function point(b, o) {
    return o.setFromMatrixPosition(b.matrixWorld)
  }
  function aimChild(link, tip, to) {
    const a = point(link, p)
    const direction = point(tip, tmp).sub(a).normalize()
    dq.setFromUnitVectors(direction, aim.copy(to).sub(a).normalize())
    link.getWorldQuaternion(rq)
    link.quaternion
      .copy(link.parent.getWorldQuaternion(before))
      .invert()
      .multiply(dq)
      .multiply(rq)
      .normalize()
    link.updateMatrixWorld(true)
  }
  return ['Left', 'Right'].map((side, i) => {
    const upper = B[side + 'UpLeg'],
      lower = B[side + 'Leg'],
      foot = B[side + 'Foot']
    const sensors = actor.soleMarkers
      .filter(([id]) => id.startsWith(side))
      .map(([id, local]) => [B[id], V().fromArray(local)])
    const forward = V()
      .set(0, 0, 1)
      .applyQuaternion(actor.restPose[upper.name].rotation.clone().invert())
    const anatomical = V(),
      endpoint = V()
    const root = V(),
      mid = V(),
      ankle = V(),
      goal = V(),
      orientation = Q()
    // Allow a small sole radius while a walking shoe rolls. Switching
    // markers sharply at heel strike would jerk the extended knee.
    function floor(band = 0) {
      let low = Infinity
      for (const [b, local] of sensors) {
        const p = tmp.copy(local).applyMatrix4(b.matrixWorld).y
        const overlap = band - abs(low - p)
        low = min(low, p) - (overlap > 0 ? (0.25 * overlap * overlap) / band : 0)
      }
      return low
    }
    function read() {
      point(upper, root)
      point(lower, mid)
      point(foot, ankle)
      foot.getWorldQuaternion(orientation)
      goal.copy(ankle)
    }
    function solve(margin = 0, guide = null, outward = 0, guideWeight = 0) {
      if (goal.distanceToSquared(ankle) < 1e-12) return 0
      const A = root.distanceTo(mid),
        Blen = mid.distanceTo(ankle)
      axis.subVectors(goal, root)
      const d = axis.length()
      if (d < 1e-6) return 0
      axis.multiplyScalar(1 / d)
      const span = A + Blen
      const scale = actor.scale
      // A hard reach limit changes knee velocity sharply near extension.
      // Introduce a narrow compliance band only when displacing a boot.
      const softness =
        (0.014 + margin) * scale * Math.tanh(goal.distanceTo(ankle) / (0.025 * scale))
      const maxLength = span - 0.04 * softness
      const height =
        d > maxLength - softness
          ? maxLength - softness * Math.exp((maxLength - softness - d) / softness)
          : d
      const length = max(abs(A - Blen) + 0.0001, height)
      endpoint.copy(root).addScaledVector(axis, length)
      const axial = (length * length + A * A - Blen * Blen) / (2 * length)
      const width = sqrt(max(0, A * A - axial * axial))
      // Transport the original bend plane to the adjusted direction.
      aim.subVectors(ankle, root).normalize()
      pole.subVectors(mid, root)
      pole.addScaledVector(aim, -pole.dot(aim))
      // The measured pole becomes undefined as a leg extends. Transport
      // anatomical forward with the thigh. Keep a forward-facing hemisphere
      // even if a high angular velocity overshoots the straight knee.
      anatomical.copy(forward).applyQuaternion(upper.getWorldQuaternion(rq))
      anatomical.addScaledVector(aim, -anatomical.dot(aim)).normalize()
      const along = pole.dot(anatomical)
      const radius = pole.length() / scale
      const trust = smooth((along / scale - 0.019) / 0.096)
      pole
        .multiplyScalar(trust)
        .addScaledVector(anatomical, (1 - trust) * max(0.035, radius) * scale)
      pole.normalize().applyQuaternion(dq.setFromUnitVectors(aim, axis))
      if (guide && guideWeight > 0) {
        anatomical.set(guide.x + guide.z * outward, 0, guide.z - guide.x * outward)
        anatomical.addScaledVector(axis, -anatomical.dot(axis))
        if (anatomical.lengthSq() > 0.03) pole.lerp(anatomical.normalize(), guideWeight).normalize()
      }
      knee.copy(root).addScaledVector(axis, axial).addScaledVector(pole, width)
      aimChild(upper, lower, knee)
      aimChild(lower, foot, endpoint)
      foot.quaternion
        .copy(lower.getWorldQuaternion(before))
        .invert()
        .multiply(orientation)
        .normalize()
      foot.updateMatrixWorld(true)
      return max(0, d - span)
    }
    const tip = sensors.at(-1)
    const toe = (out) => out.copy(tip[1]).applyMatrix4(tip[0].matrixWorld)
    const ball = (out) => out.copy(sensors[1][1]).applyMatrix4(sensors[1][0].matrixWorld)
    function roll(right, radians) {
      goal.sub(toe(tmp))
      dq.setFromAxisAngle(right, radians)
      orientation.premultiply(dq)
      goal.applyQuaternion(dq).add(tmp)
    }
    return { roll, ball, side, i, goal, ankle, root, mid, read, solve, floor, foot, toe }
  })
}

// A support can be planted before or after a crossfade. Interpolating
// rotations alone stretches it into the floor on the way between them.
export function footJoin(start, end, dt, scale, velocity, initial, lift = 1) {
  const change = hypot(start.x - end.x, start.z - end.z)
  const h = max(0, min(0.136, (change - 0.043) * 0.21)) * scale
  const startH = max(start.y, 0),
    endH = max(end.y, 0)
  const arc = h * lift * max(0.4, 1 - (1.5 * max(startH, endH)) / scale)
  function curve(time, out) {
    const u = max(0, min(1, time / dt)),
      s = smooth(u)
    out.lerpVectors(start, end, s)
    out.y = startH + (endH - startH) * s + 16 * u * u * (1 - u) * (1 - u) * arc
    if (initial) out.addScaledVector(initial, dt * u * (1 - u) * (1 - u))
    if (velocity) out.addScaledVector(velocity, -dt * u * u * (1 - u))
    out.y = max(out.y, 0)
    return out
  }
  return curve
}
