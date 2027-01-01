// Opt-in support for open hands with three phalanges per finger. A named
// Stride curl already moves the skin and takes priority on its own side.
import { Quaternion, Vector3 } from 'three'
import { handTracks } from './hands.js'

const labels = ['index', 'middle', 'ring', 'pinky']
const phalanx = /(index|middle|ring|little|pinky)(?:finger)?(?:0?1|proximal)(?:l|r|left|right)?$/
const position = (bone) => new Vector3().setFromMatrixPosition(bone.matrixWorld)
function chain(node) {
  const bones = [node]
  while (bones.length < 3) {
    const children = bones.at(-1).children.filter((child) => child.isBone)
    if (children.length !== 1 || children[0].position.lengthSq() < 1e-16) return
    bones.push(children[0])
  }
  return bones
}
function fit(wrist, side) {
  const roots = new Map()
  wrist.traverse((node) => {
    if (!node.isBone) return
    const name = node.name.toLowerCase().replace(/[^a-z0-9]/g, '')
    const match = phalanx.exec(name)
    if (!match) return
    const label = match[1] === 'little' ? 'pinky' : match[1]
    // Ambiguous accessory bones are left under the host's control.
    roots.set(label, roots.has(label) ? null : chain(node))
  })
  const first = roots.get('index'),
    last = roots.get('pinky')
  if (!first || !last) return
  // Infer the direction across the knuckles in this bind pose. Each joint
  // can have a different local axis, even within the same digit.
  const hinge = position(last[0]).sub(position(first[0]))
  if (hinge.lengthSq() < 1e-14) return
  hinge.normalize().multiplyScalar(side === 'Left' ? 1 : -1)
  const origin = position(wrist)
  const joints = []
  for (const [i, label] of labels.entries()) {
    const nodes = roots.get(label)
    if (!nodes) continue
    const [a, b, c] = nodes.map(position)
    const direction = b.clone().sub(a).normalize()
    // A fist, a broken hierarchy or an already posed grip isn't an open bind.
    if (
      direction.dot(a.clone().sub(origin).normalize()) < 0.61 ||
      direction.dot(c.sub(b).normalize()) < 0.84 ||
      Math.abs(direction.dot(hinge)) > 0.62
    )
      continue
    const axis = hinge.clone().addScaledVector(direction, -hinge.dot(direction)).normalize()
    for (const [k, node] of nodes.entries()) {
      const local = axis.clone().applyQuaternion(node.getWorldQuaternion(new Quaternion()).invert())
      const angle = [1.01, 1.42, 0.86][k] * [0.87, 0.96, 1, 1.06][i]
      joints.push({ node, axis: local, angle, rest: node.quaternion.clone() })
    }
  }
  if (!joints.length) return
  const q = new Quaternion()
  return {
    side,
    id: side.toLowerCase(),
    bones: joints.map((j) => j.node),
    apply(flex) {
      for (const { node, rest, angle, axis } of joints) {
        node.quaternion.copy(rest).multiply(q.setFromAxisAngle(axis, angle * flex))
        if (!node.matrixAutoUpdate) node.updateMatrix()
      }
    },
  }
}
export function bindFingers(root, bones) {
  const hands = []
  for (const side of ['Left', 'Right']) {
    if (
      handTracks(root).some((track) => track.parts.some((p) => p.side === side && p.curl != null))
    )
      continue
    const hand = fit(bones[side + 'Hand'], side)
    if (hand) hands.push(hand)
  }
  return hands
}
