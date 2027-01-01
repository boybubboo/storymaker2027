// Opt in by naming hand shapes. Existing finger animations and unrelated
// morph targets stay under the host game's control.
import { Vector3 } from 'three'
const poses = new WeakMap()
const smooth = (v) => {
  v = Math.min(1, Math.max(0, v))
  return v * v * (3 - 2 * v)
}
const names = ['Left', 'Right']
export function handTracks(root) {
  if (!poses.has(root)) {
    const found = []
    root.traverse((mesh) => {
      const dict = mesh.morphTargetDictionary
      if (
        !dict ||
        !mesh.isSkinnedMesh ||
        !names.some((s) =>
          ['Palm', 'Curl'].some((pose) => Number.isInteger(dict['Stride' + s + pose])),
        )
      )
        return
      found.push({
        mesh,
        weights: mesh.morphTargetInfluences,
        parts: names.map((side) => {
          const key = 'Stride' + side
          return {
            side,
            id: side.toLowerCase(),
            palm: dict[key + 'Palm'],
            curl: dict[key + 'Curl'],
            half: dict[key + 'HalfCurl'],
            hook: dict[key + 'Hook'],
          }
        }),
      })
    })
    poses.set(root, found)
  }
  return poses.get(root)
}
const elbow = new Vector3(),
  arm = new Vector3(),
  wrist = new Vector3()
function curlFingers(weights, curl, half, close, free = 1) {
  if (curl == null) return
  if (half == null) weights[curl] = free * close
  else {
    weights[half] = free * (1 - Math.abs(close * 2 - 1))
    weights[curl] = free * Math.max(0, close * 2 - 1)
  }
}

function flexion(bones, side, motion, low, drive, flow, staged) {
  const end = bones[side + 'Hand']
  end.updateWorldMatrix(true, false)
  elbow.setFromMatrixPosition(bones[side + 'ForeArm'].matrixWorld)
  arm
    .setFromMatrixPosition(bones[side + 'Arm'].matrixWorld)
    .sub(elbow)
    .normalize()
  wrist.setFromMatrixPosition(end.matrixWorld).sub(elbow).normalize()
  // Read the actual elbow fold, including mixed clips and styles.
  // Flexion follows the forearm without a second animation clock.
  const bend = Math.min(1, Math.max(0, (arm.dot(wrist) + 0.934) / 1.305))
  const fold = smooth(bend)
  // Keep some flexion at the back of a run. Using elbow fold alone
  // makes a hand open on every step. A support hand always wins.
  const run = (motion ? drive : smooth((drive - 0.15) / 0.77)) * (1 - low)
  // Start closing as the forearm bends. A gradual grip keeps the
  // fingers moving smoothly through the quick first half-step.
  const base = (0.79 - 0.51 * low) * (0.42 * fold + 0.58 * bend)
  // Read lift from the final forearm, including the live turn.
  // Soften the grip as the leading thumb comes up.
  const loose = 0.746 + 0.054 * fold - 0.064 * wrist.y
  // The fingers hang in a loose curve even at full arm extension.
  // A two-stage morph has more travel before the tips touch the palm.
  const fall = 0.18 + 0.17 * (1 + wrist.y) + (staged ? 0.028 : 0)
  const hang = (1 - low) * (1 - bend) * fall * (1 - 0.48 * Math.max(0, flow))
  const grip = base + run * (loose - base) + (1 - run) * hang
  // Keep some air between the palm and fingers in the loose
  // style. A planted or hooked hand always overrides this layer.
  const change =
    flow >= 0
      ? -flow * (0.15 + 0.11 * (1 - fold) + 0.075 * wrist.y) * grip
      : -flow * (0.09 * fold + 0.31 * run) * (1 - grip)
  const relaxedFingers = (1 - run) * Math.abs(flow) * (flow > 0 ? 0.072 + 0.064 * bend : 0.125)
  return Math.min(1, Math.max(0, grip + (1 - low) * (change + relaxedFingers)))
}

function support(hold) {
  return Math.max(hold?.aperture ?? 0, hold?.weight ?? 0)
}

export function shapeHands(root, bones, motion, low = 0, drive = 0, flow = 0, fingers) {
  for (const { weights, parts } of handTracks(root)) {
    for (const { side, id, palm, curl, half, hook } of parts) {
      const h = motion?.holds?.find((h) => h.side === id)
      const open = support(h)
      const edge = hook == null ? 0 : (h?.hook ?? 0) * open
      if (palm != null) weights[palm] = open - edge
      if (hook != null) weights[hook] = edge
      if (curl != null) {
        const close = flexion(bones, side, motion, low, drive, flow, half != null)
        // Scale both morphs after interpolation. Blending out the input
        // instead could double the midpoint weight during a palm plant.
        curlFingers(weights, curl, half, close, 1 - open)
      }
    }
  }
  if (fingers)
    for (const hand of fingers) {
      const open = support(motion?.holds?.find((h) => h.side === hand.id))
      hand.apply((1 - open) * flexion(bones, hand.side, motion, low, drive, flow, false))
    }
}

export function withHandShape(root, measure, grip = 0) {
  const meshes = handTracks(root)
  const original = meshes.map(({ weights }) => weights.slice())
  for (const { weights, parts } of meshes) {
    for (const { palm, curl, half, hook } of parts) {
      if (palm != null) weights[palm] = grip ? 0 : 1
      curlFingers(weights, curl, half, grip)
      if (hook != null) weights[hook] = 0
    }
  }
  try {
    return measure()
  } finally {
    meshes.forEach(({ weights }, i) => {
      for (let j = 0; j < weights.length; j++) weights[j] = original[i][j]
    })
  }
}
