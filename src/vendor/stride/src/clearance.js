// A different outfit can close the margin between a swinging glove
// and the leg on a step. Calibrate once, using the actual skinned points.
// The same probes can see a shin under a long sleeve in a low step.
import { Quaternion, Vector3 } from 'three'
const { min, max, sqrt } = Math
const v = () => new Vector3()
const clamp = (x) => min(1, max(0, x))
const smooth = (x) => ((x = clamp(x)), x * x * (3 - 2 * x))
export function guardSleeves(model, root, legs, hands, rotate, rotation) {
  const identity = new Quaternion()
  const point = v(),
    offset = v(),
    axis = v(),
    lateral = v(),
    lift = v(),
    upper = v(),
    wrist = v()
  const q = new Quaternion(),
    spin = new Quaternion()
  const sectors = []
  for (const x of [-1, 0, 1])
    for (const y of [-1, 0, 1])
      for (const z of [-1, 0, 1]) if (x || y || z) sectors.push(new Vector3(x, y, z).normalize())
  const bounds = hands.map(({ hand }, i) => {
    const mask = new Set()
    hand.traverse((n) => {
      if (n.isBone) mask.add(n)
    })
    const leg = legs[i]
    const probes = sectors.map(() => v())
    const maxDist = sectors.map(() => 0)
    const radii = [],
      calf = []
    const lower = v().setFromMatrixPosition(leg.shin.matrixWorld)
    const down = v().setFromMatrixPosition(leg.foot.matrixWorld).sub(lower).normalize()
    wrist.setFromMatrixPosition(hand.matrixWorld)
    upper.setFromMatrixPosition(leg.thigh.matrixWorld)
    axis.setFromMatrixPosition(leg.shin.matrixWorld).sub(upper).normalize()
    rotation(hand, q).invert()
    model.traverse((mesh) => {
      if (!mesh.isSkinnedMesh || !mesh.visible) return
      const { skinIndex: id, skinWeight: w, position } = mesh.geometry.attributes
      const parts = mesh.skeleton.bones.map((b) =>
        mask.has(b) ? 1 : b === leg.thigh ? 2 : b === leg.shin ? 3 : 0,
      )
      if (!parts.some(Boolean)) return
      for (let j = 0; j < position.count; j++) {
        let glove = 0,
          thigh = 0,
          shank = 0
        for (let k = 0; k < 4; k++) {
          const type = parts[id.getComponent(j, k)]
          if (type === 1) glove += w.getComponent(j, k)
          if (type === 2) thigh += w.getComponent(j, k)
          if (type === 3) shank += w.getComponent(j, k)
        }
        if (glove < 0.55 && thigh < 0.43 && shank < 0.42) continue
        mesh.getVertexPosition(j, point).applyMatrix4(mesh.matrixWorld)
        if (glove >= 0.55) {
          point.sub(wrist).applyQuaternion(q)
          if (point.lengthSq() > 0.213 * 0.213) continue
          for (let k = 0; k < sectors.length; k++) {
            const d = point.dot(sectors[k])
            if (d > maxDist[k]) {
              maxDist[k] = d
              probes[k].copy(point)
            }
          }
        } else if (shank > thigh) {
          point.sub(lower)
          const h = point.dot(down)
          if (h >= 0 && h < 0.67 * leg.b) calf.push(point.addScaledVector(down, -h).length())
        } else {
          point.sub(upper)
          const h = point.dot(axis)
          if (h >= 0 && h < 0.17) radii.push(point.addScaledVector(axis, -h).length())
        }
      }
    })
    radii.sort((a, b) => a - b)
    // A high percentile keeps the width of the trousers without treating
    // an isolated buckle or a prop as part of the leg.
    const r = radii[Math.floor(radii.length * 0.85)] || 0
    const hull = probes.filter((p, k) => maxDist[k] && !probes.slice(0, k).some((a) => a.equals(p)))
    calf.sort((a, b) => a - b)
    const knuckles = v()
    for (const p of hull) knuckles.addScaledVector(p, p.lengthSq())
    knuckles.normalize()
    return {
      knuckles,
      r: min(r, 0.132),
      calf: min(0.115, calf[Math.floor(calf.length * 0.86)] || 0),
      hull,
    }
  })
  // Keep fingertips beside the trousers on bulky and long-armed models.
  // Respond to the garment's measured width, so a thin hero can keep
  // their original silhouette. Avoid a rigid elbow pose on the way in.
  function costume(scale, low, facing, rest, pivot = 0) {
    const width = smooth(low / 0.46)
    if (!width && !rest) return
    const x = Math.cos(facing),
      z = -Math.sin(facing)
    for (const [i, { hull, r, calf }] of bounds.entries()) {
      if (!r || !hull.length) continue
      const limb = hands[i],
        leg = legs[i],
        side = i ? -1 : 1
      lateral.set(side * x, 0, side * z)
      wrist.setFromMatrixPosition(limb.hand.matrixWorld)
      rotation(limb.hand, q)
      let need = -1
      for (let j = 0; j < (width && calf ? 2 : 1); j++) {
        upper.setFromMatrixPosition((j ? leg.shin : leg.thigh).matrixWorld)
        axis
          .setFromMatrixPosition((j ? leg.foot : leg.shin).matrixWorld)
          .sub(upper)
          .multiplyScalar(1 / scale)
        const len = axis.length()
        offset.subVectors(wrist, upper).multiplyScalar(1 / scale)
        if (offset.lengthSq() > (len + 0.39) ** 2) continue
        axis.normalize()
        for (const probe of hull) {
          point.copy(probe).applyQuaternion(q).add(offset)
          const u = clamp(point.dot(axis) / len)
          point.addScaledVector(axis, -u * len)
          const across = point.dot(lateral)
          if (across < -0.025) continue
          const radius = j ? calf * (1 - 0.108 * u) : r * (1 - 0.218 * u)
          const d = sqrt(0.49 * across * across + 0.51 * point.lengthSq())
          const gate = 0.18 * (1 - smooth((across + 0.022) / 0.081))
          need = max(need, radius - d - gate + (j ? 0.008 : 0.002))
        }
      }
      need += 0.021 * pivot + 0.008 * rest * (1 - pivot)
      if (need <= -0.035) continue
      const soft = need > 0.035 ? need : (need + 0.035) ** 2 / 0.14
      lift.setFromMatrixPosition(limb.upper.matrixWorld).sub(wrist).divideScalar(scale)
      const cap = 0.058 + 0.04 * pivot
      const amount = cap * Math.tanh((soft * 1.09) / cap) * max(rest, width)
      axis.crossVectors(lateral, lift).normalize()
      spin.setFromAxisAngle(axis, amount / max(0.3, lift.length()))
      rotation(limb.upper, q).premultiply(spin)
      rotate(limb.upper, q)
      limb.upper.updateMatrixWorld(true)
    }
  }
  return function adjust(motion, scale, low = 0, facing = 0, speed = 1, quiet = 0) {
    const resting = smooth((0.72 - speed / scale) / 0.65) * (1 - quiet)
    if (motion?.kind === 'turn' && !motion.holds?.length) {
      // On a pivot the chest can turn well ahead of the feet. A relaxed
      // hand follows the forearm instead of turning into the costume.
      const turn =
        smooth(motion.elapsed / 0.13) * smooth((motion.duration - motion.elapsed) / 0.145)
      for (let i = 0; i < hands.length; i++) {
        const { hand, mid } = hands[i]
        if (!bounds[i].knuckles.lengthSq()) continue
        rotation(hand, q)
        point.copy(bounds[i].knuckles).applyQuaternion(q)
        axis
          .setFromMatrixPosition(hand.matrixWorld)
          .sub(upper.setFromMatrixPosition(mid.matrixWorld))
          .normalize()
        lateral
          .set(i ? -0.08 : 0.08, -1, 0.21)
          .normalize()
          .applyQuaternion(root.quaternion)
        axis.lerp(lateral, 0.68).normalize()
        const bend = smooth((1 - point.dot(axis)) / 0.046)
        spin.setFromUnitVectors(point, axis)
        rotate(hand, q.premultiply(spin.slerp(identity, 1 - 0.991 * turn * bend)))
        hand.updateMatrixWorld(true)
      }
      // Match the resting clearance on both sides of a stationary pivot.
      costume(scale, low, facing, resting + (1 - resting) * turn, turn)
      return
    }
    if (!motion) {
      costume(scale, low, facing, resting)
      return
    }
    if (
      !['runUp', 'runDown', 'runningDrop', 'walkUp', 'walkDown', 'walkOff'].includes(
        motion.plan?.take,
      )
    )
      return
    const u = smooth(motion.frame / 9) * smooth((1 - (motion.takeProgress ?? motion.progress)) * 5)
    if (!u) return
    for (const [i, { hull, r }] of bounds.entries()) {
      if (!r || !hull.length) continue
      const h = hands[i],
        leg = legs[i]
      lateral.set(i ? -1 : 1, 0, 0).applyQuaternion(root.quaternion)
      wrist.setFromMatrixPosition(h.hand.matrixWorld)
      upper.setFromMatrixPosition(leg.thigh.matrixWorld)
      axis
        .setFromMatrixPosition(leg.shin.matrixWorld)
        .sub(upper)
        .multiplyScalar(1 / scale)
      const len = axis.length()
      axis.normalize()
      rotation(h.hand, q)
      const arm = offset.subVectors(wrist, upper).multiplyScalar(1 / scale)
      let pressure = -1
      for (const p of hull) {
        point.copy(p).applyQuaternion(q).add(arm)
        const t = clamp(point.dot(axis) / len)
        point.addScaledVector(axis, -t * len)
        const side = point.dot(lateral)
        // Anticipate the pass before the fingers are right next to the thigh.
        // Along the swing, a close approach is more useful than a single hit.
        const cross = 0.556 ** 2
        const d = sqrt((1 - cross) * side * side + cross * point.lengthSq())
        pressure = max(pressure, r * (1 - 0.24 * t) - d - 0.25 * (1 - smooth(side / 0.05)))
      }
      // Smooth the onset spatially and cap the deflection at the wrist.
      // No per-frame history is needed when seeking or changing characters.
      const k = 0.067,
        cap = 0.031
      const gap = pressure - 0.006
      const amt = gap > k ? gap : gap <= -k ? 0 : (gap + k) ** 2 / (4 * k)
      const n = cap * Math.tanh(amt / cap) * u
      if (n < 0.00001) continue
      lift.setFromMatrixPosition(h.upper.matrixWorld).sub(wrist).divideScalar(scale)
      const distance = lift.y
      const weight = smooth((distance - 0.065) / 0.179)
      axis.set(0, 0, 1).applyQuaternion(root.quaternion)
      spin.setFromAxisAngle(axis, ((i ? -1 : 1) * weight * n) / max(0.335, distance))
      rotation(h.upper, q).premultiply(spin)
      rotate(h.upper, q)
      h.upper.updateMatrixWorld(true)
    }
  }
}
