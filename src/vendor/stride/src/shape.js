// Rest-space changes for the included Ash mesh. The original mesh and skin
// are kept immutable. A new instance can use the same GLB in another style.
import { Vector3 } from 'three'
import { unmodifiedMesh } from './articulation.js'

const smooth = (lo, hi, x) => {
  const t = Math.max(0, Math.min(1, (x - lo) / (hi - lo)))
  return t * t * (3 - 2 * t)
}
const clamp = (x) => Math.max(0, Math.min(1, x))

function basis(node) {
  const unchanged = unmodifiedMesh(node)
  const g = unchanged ? node.geometry : node.geometry.clone()
  const weights = (unchanged ?? g).attributes
  const a = g.attributes
  const base = new Float32Array(a.position.array)
  const normal = new Float32Array(a.normal.array)
  const arms = node.skeleton.bones.map((b) => /^(Right|Left)(Arm|ForeArm|Hand)$/.test(b.name))
  const legs = node.skeleton.bones.map((b) => /^(Right|Left)(UpLeg|Leg)$/.test(b.name))
  const b = new Float32Array(a.position.count * 9)
  // A vertex can be influenced by both trunk and limb. Interpolate the
  // local radial change using the skin weights at the armpit and groin.
  for (let i = 0; i < a.position.count; i++) {
    const x = base[3 * i],
      y = base[3 * i + 1],
      z = base[3 * i + 2]
    const s = Math.sign(x)
    let arm = 0,
      leg = 0
    for (let j = 0; j < 4; j++) {
      const index = weights.skinIndex.getComponent(i, j)
      const weight = weights.skinWeight.getComponent(i, j)
      if (arms[index]) arm += weight
      else if (legs[index]) leg += weight
    }
    const hand = smooth(0.89, 1.015, y)
    const heel = smooth(0.135, 0.36, y)
    const up = smooth(0.57, 0.99, y)
    const lower = leg * (1 - smooth(0.82, 0.995, y))
    const torso = clamp(1 - arm - lower) * (1 - smooth(1.37, 1.465, y)) * smooth(0.57, 0.96, y)
    const waist = smooth(0.89, 1.083, y) * (1 - smooth(1.08, 1.29, y))
    const hip = smooth(0.665, 0.924, y) * (1 - smooth(0.95, 1.109, y))
    const chest = smooth(1.08, 1.36, y) * (1 - smooth(1.37, 1.458, y))
    const armAxis = 0.177 + 0.106 * clamp((1.373 - y) / 0.242) + 0.095 * clamp((1.131 - y) / 0.199)
    const armZ = -0.025 + 0.061 * clamp((1.131 - y) / 0.199)
    const thigh = 0.1 + 0.049 * clamp((0.934 - y) / 0.402) + 0.032 * clamp((0.532 - y) / 0.424)
    const shinZ = -0.004 - 0.037 * clamp((0.532 - y) / 0.424)
    const ax = (x - s * armAxis) * arm * hand,
      az = (z - armZ) * arm * hand
    const tx = (x - s * thigh) * lower * heel * (1 - up * (1 - smooth(0.014, 0.115, Math.abs(x)))),
      tz = (z - shinZ) * lower * heel
    const dx = x * torso
    const dz = (z + 0.013) * torso
    const o = i * 9
    b[o] = dx * (0.21 + 0.19 * waist) + ax * 0.33 + tx * (0.24 + 0.135 * up)
    b[o + 1] = dz * (0.27 + 0.28 * waist) + az * 0.34 + tz * (0.24 + 0.11 * up)
    b[o + 2] = x * chest * (1 - arm) * 0.205
    b[o + 3] = (z + 0.02) * chest * (1 - arm) * 0.096
    b[o + 4] = (dx * 0.208 + tx * 0.155) * hip
    b[o + 5] = (dz * 0.166 + tz * 0.12) * hip
    b[o + 6] = dx * 0.24 * waist
    b[o + 7] = dz * 0.26 * waist
    const upper = smooth(1, 1.226, y) * (1 - smooth(1.315, 1.425, y))
    b[o + 8] = (z + 0.022) * torso * upper * (0.21 + 0.085 * smooth(0.025, 0.132, z))
  }
  node.geometry = g
  // Keep the original smooth normals, including across UV edges. Correct
  // them by the change of the surface normal at each vertex.
  const originalSmooth = new Float32Array(base.length)
  g.computeVertexNormals()
  originalSmooth.set(a.normal.array)
  a.normal.array.set(normal)
  return (build, shoulders, hips, waist, torso) => {
    const p = a.position.array
    for (let i = 0, o = 0; i < p.length; i += 3, o += 9) {
      p[i] = base[i] + build * b[o] + shoulders * b[o + 2] + hips * b[o + 4] + waist * b[o + 6]
      p[i + 2] =
        base[i + 2] +
        build * b[o + 1] +
        shoulders * b[o + 3] +
        hips * b[o + 5] +
        waist * b[o + 7] +
        torso * b[o + 8]
    }
    a.position.needsUpdate = true
    if (build || shoulders || hips || waist || torso) {
      g.computeVertexNormals()
      const n = a.normal.array
      for (let i = 0; i < n.length; i++) n[i] += normal[i] - originalSmooth[i]
      g.normalizeNormals()
    } else a.normal.array.set(normal)
    a.normal.needsUpdate = true
    g.boundingBox = g.boundingSphere = null
    node.boundingBox = node.boundingSphere = null
  }
}

export function shape(root, joints, bind) {
  const pieces = []
  root.traverse((n) => {
    if (n.isSkinnedMesh) pieces.push(n)
  })
  const spans = []
  for (const side of ['Left', 'Right'])
    for (const bone of ['Arm', 'UpLeg']) {
      const joint = joints[side + bone]
      const across = new Vector3(side === 'Left' ? 1 : -1, 0, 0).applyQuaternion(
        bind.get(joint.parent).clone().invert(),
      )
      spans.push({ joint, across, p: joint.position.clone(), arm: bone === 'Arm' })
    }
  let previous = [0, 0, 0, 0, 0],
    set
  return function apply({ build, shoulders, hips, waist, torso }) {
    const next = [build, shoulders, hips, waist, torso]
    if (next.every((x, i) => x === previous[i])) return
    previous = next
    if (!set) set = pieces.map(basis)
    const volume = build < 0 ? 0.58 * build : build
    const middle =
      (waist < 0 ? 0.8 : 1) *
      waist *
      (1 - Math.max(0, Math.sign(build) * waist) * Math.abs(build) * 0.42)
    for (const update of set)
      update(
        volume,
        shoulders,
        hips,
        middle,
        torso * (1 - 0.37 * Math.max(0, build * Math.sign(torso))),
      )
    for (const { joint, across, p, arm } of spans) {
      const distance = arm ? 0.034 * shoulders + 0.015 * volume : 0.014 * hips + 0.004 * volume
      joint.position.copy(p).addScaledVector(across, distance)
    }
  }
}
