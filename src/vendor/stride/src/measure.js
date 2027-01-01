import { Matrix4, Vector3 } from 'three'
import { resolveBones } from './bones.js'

// Read a rig in its own file units. Never include an editor parent, prop,
// hair, held weapon or a distant vertex in the stride length.
export function nativeSize(model, bones, modelUnit) {
  if (modelUnit == null) return
  if (!model || !(Number.isFinite(modelUnit) && modelUnit > 0))
    throw new TypeError('modelUnit needs a model and a positive number of metres per unit.')
  const { scene, report, resolveCopy } = resolveBones(model, { bones })
  if (!report.valid) throw new Error(report.errors.join(' '))
  const nodes = resolveCopy(scene)
  const world = new Map()
  function matrix(node) {
    if (world.has(node)) return world.get(node)
    const m = node.matrixAutoUpdate
      ? new Matrix4().compose(node.position, node.quaternion, node.scale)
      : node.matrix.clone()
    if (node !== scene) m.premultiply(matrix(node.parent))
    world.set(node, m)
    return m
  }
  const at = (key) =>
    new Vector3().setFromMatrixPosition(matrix(nodes[key])).multiplyScalar(modelUnit)
  const length = (side) => {
    const knee = at(side + 'Leg')
    return knee.distanceTo(at(side + 'UpLeg')) + knee.distanceTo(at(side + 'Foot'))
  }
  const leg = (length('Left') + length('Right')) / 2
  const crown = at('Head').y - (at('LeftFoot').y + at('RightFoot').y) / 2
  return { leg, crown }
}

// Measured leg length controls distance. The taller of the head and hips
// controls camera room for stocky, short-legged or long-necked avatars.
export function sizeRatios(size, rest) {
  if (!size) return { stride: 1, frame: 1 }
  const pos = (key) => rest[key].position
  const length = (side) => {
    const knee = pos(side + 'Leg')
    return knee.distanceTo(pos(side + 'UpLeg')) + knee.distanceTo(pos(side + 'Foot'))
  }
  const stride = (2 * size.leg) / (length('Left') + length('Right'))
  const crown = pos('Head').y - (pos('LeftFoot').y + pos('RightFoot').y) / 2
  if (!(stride >= 0.25 && stride <= 3 && size.crown > 0 && Number.isFinite(size.crown)))
    throw new RangeError('Check modelUnit and rest pose. Use 1 for metres or 0.01 for centimetres.')
  return { stride, frame: Math.max(0.86, size.crown / (stride * crown)) }
}
