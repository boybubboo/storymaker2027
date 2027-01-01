// Optional skin detail. The 22 tracking joints keep their original rest
// frames and animation channels. Every new joint is a leaf, so a change to
// the mesh cannot move a hand or shoe off a contact.
import {
  Bone,
  Matrix4,
  Quaternion,
  Skeleton,
  Vector3,
  Uint16BufferAttribute,
  Float32BufferAttribute,
} from 'three'

const privateMesh = new WeakMap()
export const unmodifiedMesh = (mesh) => privateMesh.get(mesh)
const clamp = (u) => Math.min(1, Math.max(0, u))
function fade(a, b, x) {
  const u = clamp((x - a) / (b - a))
  return u * u * (3 - 2 * u)
}
const identity = new Quaternion()
// The swing component changes the direction of the segment. The axial
// component twists the skin. Near a half-turn the decomposition is
// ambiguous; fade it out without flipping the twist for one frame.
function twist(part, axis, q, target) {
  const x = q.x * axis.x + q.y * axis.y + q.z * axis.z
  const w = q.w
  const support = fade(0.004, 0.08, x * x + w * w)
  let angle = Math.atan2(2 * x * w, w * w - x * x)
  angle *= support * fade(Math.PI, 2.32, Math.abs(angle))
  target.setFromAxisAngle(axis, part * angle)
}
function makeHelper(parent, child, name, fraction, weight, follows) {
  const source = follows ? child : parent
  const invRest = source.quaternion.clone().invert()
  const axis = child.position.clone().normalize()
  const bone = new Bone()
  bone.name = name
  bone.position.copy(child.position).multiplyScalar(fraction)
  parent.add(bone)
  const delta = new Quaternion()
  function rotate(input, out) {
    if (follows) delta.multiplyQuaternions(input, invRest)
    else delta.multiplyQuaternions(invRest, input)
    if (weight === null) out.slerpQuaternions(identity, delta, 0.5).normalize()
    else twist(weight, axis, delta, out)
    return out
  }
  return { bone, parent, source, rotate, axis }
}
function limbs(bones) {
  const parts = new Map(),
    helpers = []
  for (const side of ['Left', 'Right']) {
    for (const [a, b, c, hinge] of [
      ['Arm', 'ForeArm', 'Hand', 'Elbow'],
      ['UpLeg', 'Leg', 'Foot', 'Knee'],
    ]) {
      const upper = bones[side + a],
        lower = bones[side + b],
        end = bones[side + c]
      // An authored twist chain takes precedence on a custom rig.
      if (
        !upper ||
        !lower ||
        !end ||
        lower.parent !== upper ||
        end.parent !== lower ||
        lower.position.lengthSq() < 1e-10 ||
        end.position.lengthSq() < 1e-10
      )
        continue
      const joint = makeHelper(upper, lower, side + hinge + 'Bend', 1, null, true)
      helpers.push(joint)
      for (const [base, child, prefix, distal] of [
        [upper, lower, a, false],
        [lower, end, b, true],
      ]) {
        const near = makeHelper(
          base,
          child,
          side + prefix + 'Twist1',
          distal ? 0.397 : 0.194,
          distal ? 0.209 : -0.432,
          distal,
        )
        const far = makeHelper(
          base,
          child,
          side + prefix + 'Twist2',
          distal ? 0.794 : 0.562,
          distal ? 0.548 : -0.202,
          distal,
        )
        helpers.push(near, far)
        parts.set(base, {
          joint,
          near,
          far,
          distal,
          line: child.position.clone().divideScalar(child.position.lengthSq()),
        })
      }
    }
  }
  return { parts, helpers }
}
function extend(mesh, parts, helpers) {
  const { bones, boneInverses } = mesh.skeleton
  const { position, skinIndex, skinWeight } = mesh.geometry.attributes
  if (!skinIndex || !skinWeight || skinIndex.itemSize !== 4 || skinWeight.itemSize !== 4) return
  if (!bones.some((b) => parts.has(b))) return
  const used = helpers.filter((item) => bones.includes(item.parent))
  const extended = bones.concat(used.map((item) => item.bone))
  if (extended.length > 65535) return
  const matrices = boneInverses.slice()
  for (const { parent, bone } of used) {
    const v = bone.position
    matrices.push(
      new Matrix4().makeTranslation(-v.x, -v.y, -v.z).multiply(boneInverses[bones.indexOf(parent)]),
    )
  }
  const spec = bones.map((bone, i) => {
    const part = parts.get(bone)
    if (!part) return
    const { joint, near, far } = part
    const hinge = extended.indexOf(joint.bone)
    if (hinge < 0) return
    const partner = bones.findIndex((b) => b !== bone && parts.get(b)?.joint === part.joint)
    return {
      ...part,
      partner,
      hinge,
      proximal: extended.indexOf(near.bone),
      distalIndex: extended.indexOf(far.bone),
      inverse: boneInverses[i],
    }
  })
  const indices = new Uint16Array(4 * position.count),
    weights = new Float32Array(indices.length)
  const point = new Vector3(),
    local = new Vector3()
  const mix = new Float64Array(extended.length),
    order = []
  const compare = (a, b) => mix[b] - mix[a]
  function add(id, w) {
    if (w <= 1e-7) return
    if (mix[id] === 0) order.push(id)
    mix[id] += w
  }
  for (let i = 0; i < position.count; i++) {
    point.fromBufferAttribute(position, i).applyMatrix4(mesh.bindMatrix)
    for (let j = 0; j < 4; j++) {
      const id = skinIndex.getComponent(i, j),
        w = skinWeight.getComponent(i, j)
      if (!w) continue
      const link = spec[id]
      if (!link) {
        add(id, w)
        continue
      }
      const t = local.copy(point).applyMatrix4(link.inverse).dot(link.line)
      const { distal } = link
      // Spread the bend across a smooth band above and below the joint.
      // Boost it where both original segments carry weight on the crease.
      let other = 0
      for (let k = 0; k < 4; k++)
        if (skinIndex.getComponent(i, k) === link.partner) other += skinWeight.getComponent(i, k)
      const band = distal ? 1 - t / 0.492 : 1 - (1 - t) / 0.462
      const bend = 0.574 * fade(0.01, 0.982, band) + 0.125 * Math.min(1, other / w)
      const near = distal ? clamp((t - 0.02) / 0.4) : 1 - clamp((t - 0.123) / 0.427)
      const far = distal ? clamp((t - 0.42) / 0.46) : 1 - clamp((t - 0.55) / 0.44)
      const tip = distal ? near * far : (1 - near) * far
      const start = distal ? near * (1 - far) : near
      const rest = w * (1 - bend)
      add(id, rest * Math.max(0, 1 - start - tip))
      add(link.proximal, rest * start)
      add(link.distalIndex, rest * tip)
      add(link.hinge, w * bend)
    }
    order.sort(compare)
    const length = Math.min(4, order.length)
    let total = 0
    for (let j = 0; j < length; j++) total += mix[order[j]]
    for (let j = 0; j < length; j++) {
      const id = order[j]
      indices[4 * i + j] = id
      weights[4 * i + j] = mix[id] / total
    }
    if (!length) weights[4 * i] = 1
    for (const id of order) mix[id] = 0
    order.length = 0
  }
  const before = mesh.geometry
  const geom = before.clone()
  const plainIndex = geom.attributes.skinIndex,
    plainWeight = geom.attributes.skinWeight
  privateMesh.set(mesh, before)
  mesh.geometry = geom
  mesh.skeleton = new Skeleton(extended, matrices)
  const index = new Uint16BufferAttribute(indices, 4)
  const weight = new Float32BufferAttribute(weights, 4)
  function enable(on) {
    geom.setAttribute('skinIndex', on ? index : plainIndex)
    geom.setAttribute('skinWeight', on ? weight : plainWeight)
  }
  enable(true)
  return { mesh, geom, index, weight, used, enable }
}

export function articulate(root, bones) {
  const { parts, helpers } = limbs(bones)
  const meshes = []
  root.traverse((node) => {
    if (!node.isSkinnedMesh) return
    const detail = extend(node, parts, helpers)
    if (detail) meshes.push(detail)
  })
  const all = helpers.filter((h) => meshes.some((m) => m.used.includes(h)))
  for (const h of helpers) if (!all.includes(h)) h.bone.removeFromParent()
  if (!all.length) return null
  let enabled = true
  function update(refresh = true) {
    if (!enabled) return
    for (const { bone, source, rotate } of all) rotate(source.quaternion, bone.quaternion)
    if (refresh) root.updateMatrixWorld(true)
  }
  return {
    helpers: all,
    meshes,
    set enabled(on) {
      if (enabled === !!on) return
      enabled = !!on
      for (const part of meshes) part.enable(enabled)
      update()
    },
    get enabled() {
      return enabled
    },
    update,
    dispose() {
      for (const { geom, mesh } of meshes) {
        privateMesh.delete(mesh)
        geom.dispose()
      }
    },
  }
}
