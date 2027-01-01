// The actor uses a generic body. Measure the near side of the actual
// trousers, belt and jacket against the hanging glove and running fist.
// Sample the mesh once at bind. During play, evaluate bone-local
// points without consulting the previous pose, so seeking works too.
// Distances are in metres after normalising the rig's leg length.
import { Quaternion, Vector3 } from 'three'
import { withHandShape } from './hands.js'

const V = () => new Vector3()
const smooth = (v) => {
  v = Math.min(1, Math.max(0, v))
  return v * v * (3 - 2 * v)
}
// Use the same allowance on both sides of an action boundary. In the
// middle of the take the captured arm path and its contact solver own it.
export function relaxedReach(drive, crouch = 0, motion) {
  const edge = motion
    ? 1 - smooth(Math.min(motion.elapsed, motion.duration - motion.elapsed) / 0.16)
    : 1
  return edge * (1 - smooth(crouch / 0.46)) * (1 - drive)
}

export function runClearance(copy, bones, arms, orient, rotation) {
  const hip = V().setFromMatrixPosition(bones.Hips.matrixWorld)
  const origin = V(),
    point = V(),
    world = V()
  const q = new Quaternion(),
    delta = new Quaternion(),
    identity = new Quaternion()
  const dirs = []
  for (let x = -1; x <= 1; x++)
    for (let y = -1; y <= 1; y++)
      for (let z = -1; z <= 1; z++) if (x || y || z) dirs.push(new Vector3(x, y, z))
  const torso = new Set(
    [bones.Hips, bones.Spine, bones.Spine1, bones.Spine2, bones.LeftUpLeg, bones.RightUpLeg].filter(
      Boolean,
    ),
  )
  function collect(edge, far) {
    for (let k = 0; k < dirs.length; k++) {
      const d = point.dot(dirs[k])
      if (d > far[k]) {
        far[k] = d
        edge[k].copy(world)
      }
    }
  }
  function localHull(hand, edge, far) {
    const hull = edge.filter(
      (p, j) => Number.isFinite(far[j]) && !edge.slice(0, j).some((v) => v.equals(p)),
    )
    for (const p of hull) hand.worldToLocal(p)
    return hull
  }
  const parts = arms.map(({ hand, mid, b }, i) => {
    const fingers = new Set()
    hand.traverse((b) => {
      if (b.isBone) fingers.add(b)
    })
    const elbow = V().setFromMatrixPosition(mid.matrixWorld)
    const direction = V().setFromMatrixPosition(hand.matrixWorld).sub(elbow).normalize()
    return {
      fingers,
      vertices: [],
      centre: V(),
      palm: [],
      elbow,
      direction,
      bins: [[], [], []],
      length: b,
      sign: i ? -1 : 1,
      far: dirs.map(() => -Infinity),
      edge: dirs.map(V),
      shell: new Map(),
    }
  })
  withHandShape(
    copy,
    () =>
      copy.traverse((mesh) => {
        if (!mesh.isSkinnedMesh || !mesh.visible) return
        const { position, skinWeight, skinIndex } = mesh.geometry.attributes
        const rig = mesh.skeleton.bones
        for (let j = 0; j < position.count; j++) {
          let bone,
            weight = 0
          for (let k = 0; k < 4; k++) {
            const w = skinWeight.getComponent(j, k)
            if (w > weight) {
              weight = w
              bone = rig[skinIndex.getComponent(j, k)]
            }
          }
          const body = torso.has(bone)
          const i = parts[0].fingers.has(bone) ? 0 : parts[1].fingers.has(bone) ? 1 : -1
          const sleeve = bone === arms[0].mid ? 0 : bone === arms[1].mid ? 1 : -1
          if (!body && i < 0 && sleeve < 0) continue
          mesh.getVertexPosition(j, world).applyMatrix4(mesh.matrixWorld)
          if (body) {
            // Retain the outermost vertex in each height/depth cell per side.
            point.copy(world).sub(hip)
            const x = Math.abs(point.x)
            if (
              x < 0.035 ||
              x > 0.267 ||
              point.y < -0.26 ||
              point.y > 0.36 ||
              Math.abs(point.z) > 0.216
            )
              continue
            const shell = parts[point.x > 0 ? 0 : 1].shell
            const key = Math.round(point.y / 0.05) * 32 + Math.round(point.z / 0.045)
            if ((shell.get(key)?.x ?? 0) < x) shell.set(key, { x, bone, p: world.clone() })
          } else if (sleeve >= 0) {
            const { elbow, direction, bins, length } = parts[sleeve]
            point.copy(world).sub(elbow)
            const along = point.dot(direction)
            const slot = Math.floor((3 * along) / length)
            if (slot >= 0 && slot < 3)
              bins[slot].push(point.addScaledVector(direction, -along).length())
          } else {
            const { edge, far } = parts[i]
            parts[i].vertices.push(mesh, j)
            point.copy(world).sub(origin.setFromMatrixPosition(arms[i].hand.matrixWorld))
            const depth = point.lengthSq()
            if (depth > 0.235 ** 2) continue
            if (depth > 0.04 ** 2 && depth < 0.2 ** 2) parts[i].centre.addScaledVector(point, depth)
            if (depth > 0.031 ** 2 && depth < 0.143 ** 2)
              parts[i].palm.push(point.x, point.y, point.z)
            collect(edge, far)
          }
        }
      }),
    0.823,
  )
  // A resting glove is longer than a running fist. Sample the same
  // vertices in the relaxed pose, including their finger morphs.
  const hanging = withHandShape(
    copy,
    () => parts.map(({ vertices }, i) => {
      const hand = arms[i].hand
      origin.setFromMatrixPosition(hand.matrixWorld)
      const far = dirs.map(() => -Infinity)
      const edge = dirs.map(V)
      for (let j = 0; j < vertices.length; j += 2) {
        const mesh = vertices[j]
        mesh.getVertexPosition(vertices[j + 1], world).applyMatrix4(mesh.matrixWorld)
        point.copy(world).sub(origin)
        if (point.lengthSq() <= 0.235 ** 2) collect(edge, far)
      }
      vertices.length = 0
      return localHull(hand, edge, far)
    }),
    0.215,
  )
  // Asymmetric costume pieces such as a satchel need extra room on
  // just one side. Measure in the calibrated frame, before articulation.
  const widths = parts.map((side) => Math.max(0, ...[...side.shell.values()].map((b) => b.x)))
  const samples = parts.map(({ sign, edge, far, shell, bins, direction }, i) => {
    const radii = bins.map((bin) => {
      bin.sort((a, b) => a - b)
      return Math.min(0.075, bin[Math.floor(bin.length * 0.88)] ?? 0)
    })
    const { upper, mid, hand } = arms[i]
    const hull = localHull(hand, edge, far)
    // Measure the curled glove itself. A bounding-box corner may
    // land on the tip of the thumb or the side of a wrist strap.
    const centre = parts[i].centre
    centre.normalize().applyQuaternion(rotation(hand, q).invert())
    // Correct the offset introduced by the target glove only once,
    // in its own bind space. A world-space aim back at the forearm
    // each frame would erase the wrist's follow-through.
    const neutral = direction.applyQuaternion(q)
    const fit = new Quaternion()
    if (centre.lengthSq()) {
      fit.setFromUnitVectors(centre, neutral)
      const angle = identity.angleTo(fit)
      if (angle > 0.58) fit.slerp(identity, 1 - 0.58 / angle)
    }
    // A forearm aim alone cannot align a palm. Fit the widest
    // direction through the closed hand in the wrist's cross section.
    // Ignore near-circular mittens, for which the fit is ambiguous.
    const widthAxis = arms[i].thumbAxis
    if (centre.lengthSq() && widthAxis) {
      const normal = V().crossVectors(neutral, widthAxis).normalize()
      const across = V().crossVectors(normal, neutral)
      const cloud = parts[i].palm
      const axis = fit.clone().multiply(q)
      let n = 0,
        x = 0,
        z = 0,
        xx = 0,
        xz = 0,
        zz = 0
      for (let j = 0; j < cloud.length; j += 3) {
        point.fromArray(cloud, j).applyQuaternion(axis)
        const d = point.dot(neutral)
        if (d < 0.035 || d > 0.132) continue
        const a = point.dot(normal),
          b = point.dot(across)
        n++
        x += a
        z += b
        xx += a * a
        xz += a * b
        zz += b * b
      }
      if (n >= 12) {
        xx -= (x * x) / n
        xz -= (x * z) / n
        zz -= (z * z) / n
        const angle = 0.5 * Math.atan2(2 * xz, zz - xx)
        const shape = Math.hypot(2 * xz, zz - xx) / (xx + zz + 1e-8)
        const trust = smooth((shape - 0.06) / 0.125) * (1 - smooth((Math.abs(angle) - 0.71) / 0.55))
        fit.premultiply(delta.setFromAxisAngle(neutral, -0.91 * trust * angle))
      }
    }
    const belt = [...shell.values()]
    for (const b of belt) b.bone.worldToLocal(b.p)
    const overhang = Math.max(0, sign * (widths[0] - widths[1]) - 0.021)
    const gear = Math.min(0.022, overhang * 0.66)
    // Keep a little clearance for a wider glove or a narrow wrist band.
    const margin =
      Math.min(0.012, Math.max(0, widths[i] - 0.247)) +
      0.01 * smooth((radii[2] - 0.039) / 0.019) +
      0.008 * smooth((0.045 - radii[2]) / 0.011)
    return {
      sign,
      fit,
      radii,
      hull,
      belt,
      upper,
      mid,
      hand,
      margin,
      gear,
      outer: belt.findIndex((b) => b.x === widths[i]),
      xyz: new Float32Array(belt.length * 3),
    }
  })
  const side = V(),
    axis = V(),
    radius = V(),
    startPoint = V(),
    endPoint = V(),
    hinge = V(),
    arc = V(),
    swivel = new Quaternion()
  // Smooth positive part with zero slope at first approach.
  function contact(x, softness) {
    if (x <= -softness) return 0
    return x > softness ? x : (x + softness) ** 2 / (4 * softness)
  }
  function pressure(hull, hand, xyz, scale, s, c, slow) {
    // A slow-moving hand needs less lead distance past a pocket. The
    // narrower window keeps fingers close along the length of the thigh.
    const height = slow ? 0.13 : 0.322
    const depth = slow ? 0.21 : 0.775
    const radius = slow ? 0.012 : 0.03
    const cutoff = slow ? -0.11 : -0.17
    let weight = 0
    for (let k = 0; k < hull.length; k++) {
      point.copy(hull[k]).applyMatrix4(hand.matrixWorld).sub(hip).divideScalar(scale)
      const x = point.dot(side),
        z = s * point.x + c * point.z
      for (let u = 0; u < xyz.length; u += 3) {
        const dy = xyz[u + 1] - point.y,
          dz = xyz[u + 2] - z
        const gap = xyz[u] - x - (dy * dy) / height - (dz * dz) / depth
        if (gap > cutoff) weight += Math.exp(gap / radius)
      }
    }
    return weight
  }
  return function avoid(scale, heading, amount, motion, flow = 0, quiet = 0) {
    if (amount <= 0 && quiet <= 0) return
    hip.setFromMatrixPosition(bones.Hips.matrixWorld)
    const c = Math.cos(heading),
      s = Math.sin(heading)
    for (let j = 0; j < samples.length; j++) {
      const { upper, mid, hand, sign, hull, belt, xyz, radii, fit } = samples[j]
      if (!hull.length || !belt.length) continue
      let hold
      if (motion?.holds)
        for (const h of motion.holds) if (h.side === (j ? 'right' : 'left')) hold = h
      const free = 1 - Math.max(hold?.weight ?? 0, hold?.reach ?? 0, hold?.aperture ?? 0)
      if (free <= 0) continue
      side.set(sign * c, 0, -sign * s)
      for (let k = 0; k < belt.length; k++) {
        const { bone, p } = belt[k]
        point.copy(p).applyMatrix4(bone.matrixWorld).sub(hip).divideScalar(scale)
        xyz[k * 3] = point.dot(side)
        xyz[k * 3 + 1] = point.y
        xyz[k * 3 + 2] = s * point.x + c * point.z
      }
      startPoint.setFromMatrixPosition(mid.matrixWorld).sub(hip).divideScalar(scale)
      endPoint.setFromMatrixPosition(hand.matrixWorld).sub(hip).divideScalar(scale)
      if (amount > 0) {
        delta.copy(identity).slerp(fit, amount * free)
        orient(hand, rotation(hand, q).multiply(delta))
        hand.updateMatrixWorld(true)
      }
      // A forearm may graze clothing with the hand well in front.
      // The log-sum-exp below approximates the largest overlap, with
      // a smooth changeover between neighbouring points on the garment.
      let sleeve = 0
      for (let k = 0; k < 3; k++) {
        if (!radii[k]) continue
        point.lerpVectors(startPoint, endPoint, (k + 0.5) / 3)
        const x = point.dot(side) - radii[k],
          z = s * point.x + c * point.z
        for (let u = 0; u < xyz.length; u += 3) {
          const dy = xyz[u + 1] - point.y,
            dz = xyz[u + 2] - z
          const gap = xyz[u] - x - (dy * dy) / 0.2 - (dz * dz) / 0.254
          if (gap > -0.125) sleeve += Math.exp(gap / 0.021)
        }
      }
      // Do not carry a pouch's horizontal clearance up to chest level.
      const above = endPoint.y - xyz[3 * samples[j].outer + 1]
      const gear = samples[j].gear * (1 - 0.78 * smooth((above - 0.051) / 0.208))
      const cuff = contact(0.021 * Math.log(sleeve / 10) - 0.008 + gear * 1.99, 0.048)
      if (quiet) {
        const near = pressure(hanging[j], hand, xyz, scale, s, c, true)
        const need = contact(0.012 * Math.log(near / 6) + 0.012, 0.032)
        const sleeveRoom = cuff * (1 + 7 * gear)
        const room = Math.sqrt(Math.hypot(need * need, sleeveRoom * sleeveRoom))
        const safe = 0.13 * Math.tanh(room / 0.13)
        if (safe > 0.00001) {
          radius
            .setFromMatrixPosition(upper.matrixWorld)
            .sub(origin.setFromMatrixPosition(hand.matrixWorld))
            .divideScalar(scale)
          axis.crossVectors(side, radius).normalize()
          delta.setFromAxisAngle(axis, quiet * free * safe / Math.max(0.3, radius.length() + 0.038))
          orient(upper, rotation(upper, q).premultiply(delta))
          upper.updateMatrixWorld(true)
          if (amount <= 0) continue
          startPoint.setFromMatrixPosition(mid.matrixWorld).sub(hip).divideScalar(scale)
          endPoint.setFromMatrixPosition(hand.matrixWorld).sub(hip).divideScalar(scale)
        }
      }
      if (amount <= 0) continue
      // Look along the pass so the arm opens before the closest point.
      // Keep the fingers from snapping sideways at a single belt buckle.
      const pass = 1 - smooth((s * endPoint.x + c * endPoint.z + 0.036) / 0.456)
      if (!pass && !cuff) continue
      const near = pressure(hull, hand, xyz, scale, s, c, false)
      const start = 0.03 * Math.log(near / 58) - 0.003 + 1.14 * samples[j].margin
      // A loosely curled hand is longer than the running grip used
      // at bind. Allow for the fingertips as they pass the thigh.
      const reach = 0.019 * Math.max(0, flow) * smooth((0.142 - endPoint.y) / 0.171)
      const need = contact(start + reach, 0.039)
      radius
        .setFromMatrixPosition(upper.matrixWorld)
        .sub(origin.setFromMatrixPosition(hand.matrixWorld))
        .divideScalar(scale)
      axis.crossVectors(side, radius).normalize()
      const glove =
        ((0.849 * need) / (1 + (need / 0.193) ** 5) ** 0.2 + gear * 0.82 * smooth(need / 0.036)) *
        pass
      const room = 0.088 + 6.24 * samples[j].gear
      const elbow = room * Math.tanh((cuff * 1.23) / room)
      // Smoothly favour the larger correction. Move the whole swing
      // about the shoulder, preserving the recorded elbow angle.
      const move = Math.sqrt(Math.hypot(glove * glove, elbow * elbow))
      if (move < 0.00001) continue
      delta.setFromAxisAngle(
        axis,
        ((1 - (1 - amount) ** 2.6) * free * move) / Math.max(0.31, radius.length() + 0.048),
      )
      // A short upper arm can leave the cuff farther out than the elbow
      // after this correction. Swivel about the new shoulder-to-wrist
      // axis. Preserve both the wrist position and the glove orientation.
      hinge.setFromMatrixPosition(upper.matrixWorld).sub(hip).divideScalar(scale)
      arc.subVectors(startPoint, hinge).applyQuaternion(delta)
      radius.applyQuaternion(delta).negate()
      const wide = radius.dot(side) - arc.dot(side)
      const space = 1 - smooth((arc.dot(side) / Math.max(1e-6, arc.length()) - 0.28) / 0.117)
      // The swivel releases with the clearance lift. Otherwise the
      // last clear frame can drop a full elbow correction in one tick.
      const limit = 0.021 * space * free * amount * smooth(move / 0.035)
      const ease = limit * Math.tanh(contact(wide - 0.002, 0.018) / 0.031)
      if (ease > 0.00001) {
        radius.normalize()
        const lever = axis.crossVectors(radius, arc).dot(side)
        const angle = (ease * lever) / (lever * lever + 0.034 ** 2)
        delta.premultiply(swivel.setFromAxisAngle(radius, angle))
      }
      orient(upper, rotation(upper, q).premultiply(delta))
      upper.updateMatrixWorld(true)
      if (ease > 0.00001) {
        orient(hand, rotation(hand, q).premultiply(swivel.invert()))
        hand.updateMatrixWorld(true)
      }
    }
  }
}
