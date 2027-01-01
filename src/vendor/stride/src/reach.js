// The free hand passes the waistband twice in a stride. A different
// silhouette or arm swing can close that gap. Reconstruct a sparse patch
// of the current clothing from its actual skin weights, then leave just
// enough room for the wrist, glove and forearm as they travel past it.
import { Matrix4, Vector3 } from 'three'
import { unmodifiedMesh } from './articulation.js'
import { links, channels, block } from './signals.js'

const glove = [
  [0.353, 0.846, 0.093, 0.04],
  [0.36, 0.823, 0.084, 0.025],
  [0.39, 0.834, 0.075, 0.055],
  [0.392, 0.868, 0.068, 0.056],
  [0.39, 0.91, 0.055, 0.043],
]
const forearm = [
  [0.383, 0.944, 0.037, 0.038],
  [0.364, 0.983, 0.016, 0.04],
  [0.34, 1.025, 0.001, 0.043],
  [0.318, 1.068, -0.01, 0.05],
  [0.306, 1.11, -0.015, 0.05],
]

export function armSupport(root, joints, rotate, lookup, character, tracks) {
  let mesh
  root.traverse((n) => {
    if (n.isSkinnedMesh) mesh = n
  })
  const skin = mesh.skeleton
  const bind = (unmodifiedMesh(mesh) ?? mesh.geometry).attributes
  const cells = new Map()
  const allowed = skin.bones.map((b) => /^(Hips|Spine[12]?|LeftUpLeg|RightUpLeg)$/.test(b.name))
  // Use a fixed selection even while dragging a build slider. Switching
  // surface samples during a change of shape would make the wrist twitch.
  for (let i = 0; i < bind.position.count; i++) {
    const y = bind.position.getY(i)
    if (y < 0.435 || y > 1.362) continue
    let bone = 0,
      weight = -1
    for (let k = 0; k < 4; k++) {
      const w = bind.skinWeight.getComponent(i, k)
      if (w > weight) {
        weight = w
        bone = bind.skinIndex.getComponent(i, k)
      }
    }
    if (!allowed[bone]) continue
    const x = bind.position.getX(i),
      z = bind.position.getZ(i)
    const key = Math.round(y * 30) + '/' + Math.round(z * 30) + '/' + Math.sign(x)
    const old = cells.get(key)
    if (old === undefined || Math.abs(bind.position.getX(old)) < Math.abs(x)) cells.set(key, i)
  }
  const samples = [...cells.values()]
  const matrix = skin.bones.map(() => new Matrix4())
  const toLocal = new Matrix4(),
    frame = new Matrix4()
  const point = new Vector3(),
    origin = new Vector3()
  const sides = ['Left', 'Right'].map((name, k) => ({
    name,
    sign: k ? -1 : 1,
    parent: skin.bones.indexOf(joints[name + 'Shoulder']),
    arm: joints[name + 'Arm'],
    hand: skin.bones.indexOf(joints[name + 'Hand']),
    fore: skin.bones.indexOf(joints[name + 'ForeArm']),
    points: new Float32Array(samples.length * 3),
    samples: samples.filter((i) => (k ? -1 : 1) * bind.position.getX(i) > -0.015),
  }))
  // The cached stride uses time to anticipate the closest approach.
  // During a live handoff the preceding pose is arbitrary. Spread the
  // same pressure along the swing and use a wider smooth maximum so a
  // glove begins turning before it passes the hip.
  function fit(style, result, i, relax, dynamic = false) {
    root.updateMatrixWorld(true)
    const { position } = mesh.geometry.attributes
    const { skinIndex, skinWeight } = bind
    for (const s of sides) {
      // Positions in the current shoulder's unscaled anatomical frame.
      frame.multiplyMatrices(skin.bones[s.parent].matrixWorld, skin.boneInverses[s.parent])
      toLocal.copy(frame).invert()
      origin.setFromMatrixPosition(s.arm.matrixWorld).applyMatrix4(toLocal)
      for (let j = 0; j < matrix.length; j++)
        matrix[j]
          .multiplyMatrices(toLocal, skin.bones[j].matrixWorld)
          .multiply(skin.boneInverses[j])
      const cloud = s.points
      let end = 0
      for (const i of s.samples) {
        const x = position.getX(i),
          y = position.getY(i),
          z = position.getZ(i)
        let a = 0,
          b = 0,
          c = 0
        for (let k = 0; k < 4; k++) {
          const w = skinWeight.getComponent(i, k)
          if (!w) continue
          const m = matrix[skinIndex.getComponent(i, k)].elements
          a += w * (m[0] * x + m[4] * y + m[8] * z + m[12])
          b += w * (m[1] * x + m[5] * y + m[9] * z + m[13])
          c += w * (m[2] * x + m[6] * y + m[10] * z + m[14])
        }
        cloud[end++] = s.sign * a
        cloud[end++] = b
        cloud[end++] = c
      }
      const softness = dynamic ? 0.036 : 0.022
      let yaw = 0,
        spread = 0,
        total = 0
      for (let k = 0; k < glove.length + forearm.length; k++) {
        const hand = k < glove.length
        const [x, y, z, r] = hand ? glove[k] : forearm[k - glove.length]
        point.set(x * s.sign, y, z).applyMatrix4(matrix[hand ? s.hand : s.fore])
        // Reserve room below the waistband for the outward arc of
        // a wider or longer step, which is solved after this layer.
        const thigh = Math.max(0, Math.min(1, (1.02 - point.y) / 0.24))
        const extra =
          thigh * (0.022 * Math.max(0, style.stance) + 0.018 * Math.max(0, style.stride))
        const relaxed =
          relax *
          (0.008 - 0.009 * Math.min(0, style.carriage)) *
          (1 - 0.75 * Math.max(0, style.build))
        const radius =
          r * (hand ? 1 : 1 + 0.26 * style.build) +
          (dynamic ? 0.008 : 0.011) +
          extra +
          0.0055 * Math.max(0, style.build) -
          relaxed
        const out = point.x * s.sign
        const dy = origin.y - point.y,
          dz = point.z - origin.z
        const lever = Math.max(0.24, Math.sqrt(dy * dy + dz * dz))
        // Blend the separation constraints on the glove and sleeve in
        // angle space. A soft maximum avoids switching abruptly between
        // vertices as the wrist sweeps past the hip.
        let weight = 0
        for (let j = 0; j < end; j += 3) {
          const d = cloud[j] + radius - out
          if (d < (dynamic ? -0.29 : -0.1)) continue
          const my = cloud[j + 1] - point.y,
            mz = cloud[j + 2] - point.z
          const gap = (d - (my * my + (dynamic ? 0.347 : 1) * mz * mz) / (2 * 0.112)) / lever
          if (gap > (dynamic ? -0.38 : -0.115)) weight += Math.exp(gap / softness)
        }
        spread += (dy / lever) * weight
        yaw += (dz / lever) * weight
        total += weight
      }
      if (total > 1e-8) {
        const correction = softness * Math.log1p(total / (dynamic ? 79 : 22))
        const value = ((180 / Math.PI) * Math.min(0.78, correction * 1.085)) / total
        const at = i * 4 + (s.sign > 0 ? 0 : 2)
        result[at] = yaw * value
        result[at + 1] = spread * value
      }
    }
  }

  // A hand can pass the belt in under 60 ms. Anticipate that event instead
  // of letting the wrist jerk sideways for the few frames of contact.
  // These curves are local to one actor and cached for the current shape.
  const curves = new Map()
  const delta = new Float64Array(4)
  let lastStyle
  function curve(c) {
    if (curves.has(c)) return curves.get(c)
    const n = c.travel.length - 1
    const loop = c.kind === 'Loop'
    const raw = new Float32Array((n + 1) * 4)
    const out = new Float32Array((n + 1) * 4)
    const every = /Sprint|Halt|Ease|Boost|Bound/.test(c.key) ? 1 : 2
    // A stationary jump and the first instant of a start can have zero
    // travel even while the arms are already moving past the waist.
    const relax = c.key === 'Idle' ? 1 - 0.48 * Math.max(0, lastStyle.weight) : 0
    for (let i = 0; i < n; i += every) {
      tracks(c, i, i, 0, 1, 1, null)
      character.apply(c.heading[i], 0, c.signals.subarray(channels * i, channels * i + block))
      fit(lastStyle, raw, i, relax)
    }
    if (loop) raw.set(raw.subarray(0, 4), 4 * n)
    else {
      tracks(c, n, n, 0, 1, 1, null)
      character.apply(c.heading[n], 0, c.signals.subarray(channels * n, channels * n + block))
      fit(lastStyle, raw, n, relax)
    }
    const value = (arr, i, k) => arr[4 * (loop ? (i + n) % n : Math.max(0, Math.min(n, i))) + k]
    const safe = new Float32Array((n + 1) * 4)
    for (let i = 0; i <= n; i++) {
      for (let side = 0; side < 4; side += 2) {
        let x = 0,
          y = 0,
          peak = 0
        for (let d = -5; d <= 5; d++) {
          const a = value(raw, i + d, side),
            b = value(raw, i + d, side + 1)
          const w = a * a + b * b
          peak = Math.max(w, peak)
          x += a * w
          y += b * w
        }
        if (peak) {
          const scale = Math.sqrt(peak) / Math.max(0.00001, Math.hypot(x, y))
          safe[i * 4 + side] = x * scale
          safe[i * 4 + side + 1] = y * scale
        }
      }
    }
    const den = c.key === 'Walk' || c.key === 'Idle' ? 48 : 24
    for (let i = 0; i <= n; i++) {
      let total = 0
      for (let d = -13; d <= 13; d++) {
        const w = Math.exp((-d * d) / den)
        for (let k = 0; k < 4; k++) out[4 * i + k] += w * value(safe, i + d, k)
        total += w
      }
      for (let k = 0; k < 4; k++) out[4 * i + k] /= total
    }
    if (!loop) {
      const [entry, exit] = c.kind === 'Turn' ? [c.entry, c.exit] : links[c.key]
      for (const [key, sign, half] of [
        [entry, 1, c.key === 'Halt'],
        [exit, -1, c.kind === 'Turn' || c.key === 'Launch'],
      ]) {
        const neighbour = lookup.get(key)
        const period = neighbour.travel.length - 1
        const guide = curve(neighbour)
        for (let d = 0; d < 12; d++) {
          const t = d / 12
          const mix = 1 - t * t * (3 - 2 * t)
          const src = ((half ? period / 2 : 0) + d * sign + period) % period
          const dst = sign === 1 ? d : n - d
          for (let k = 0; k < 4; k++)
            out[4 * dst + k] += mix * (guide[4 * src + k] - out[4 * dst + k])
        }
      }
    }
    curves.set(c, out)
    return out
  }
  function layer(c, i, j, t, side, mix) {
    if (character.style !== lastStyle) {
      lastStyle = character.style
      curves.clear()
    }
    const data = curve(c)
    for (let k = 0; k < 4; k++) {
      const channel = side === 1 ? k : k ^ 2
      const v = data[4 * i + channel] + t * (data[4 * j + channel] - data[4 * i + channel])
      delta[k] += (v - delta[k]) * mix
    }
  }
  function apply() {
    const w = character.armWeight
    rotate('LeftArm', 0, w * delta[0], w * delta[1])
    rotate('RightArm', 0, -w * delta[2], -w * delta[3])
  }
  const correction = new Float32Array(4)
  function clear(style, weight) {
    if (weight <= 1e-8) return
    correction.fill(0)
    fit(style, correction, 0, 0, true)
    rotate('LeftArm', 0, weight * correction[0], weight * correction[1])
    rotate('RightArm', 0, -weight * correction[2], -weight * correction[3])
  }
  return { layer, apply, clear }
}
