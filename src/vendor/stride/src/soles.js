// Select a small, fixed set of rest-space support points. Using the lowest
// ankle alone puts a tilted boot below the floor. Re-evaluate the heel,
// ball and toe on their own bones, including on characters without toes.
import { Vector3 } from 'three'

const slopes = [
  [0, 0],
  [-0.7, 0],
  [0.7, 0],
  [0, -2.5],
  [0, -0.65],
  [0, -0.1],
  [0, 0.1],
  [0, 0.65],
  [0, 2.5],
]
// Use a wider hull on oversize footwear. The end of the boot can be
// further from the ankle than the whole shin on a stylized avatar.
const extreme = [
  [0, -20],
  [0, 20],
  [1.6, -2.8],
  [-1.6, -2.8],
  [1.6, 2.8],
  [-1.6, 2.8],
  [1.8, 0],
  [-1.8, 0],
]
const directions = slopes.concat(extreme)
export function measureSoles(scene, bones, rest, soleHeight) {
  if (soleHeight != null && !(Number.isFinite(soleHeight) && soleHeight > 0 && soleHeight < 0.4))
    throw new RangeError(
      'soleHeight is a distance in metres from the ankle to the floor at 175 cm.',
    )
  const world = new Vector3()
  return ['Left', 'Right'].map((side) => {
    const ankle = bones[side + 'Foot'],
      toe = bones[side + 'ToeBase']
    const origin = rest[side + 'Foot'].position
    const hull = () => directions.map(() => ({ score: Infinity, p: new Vector3() }))
    const selected = hull()
    const heelHull = hull(),
      toeHull = hull()
    const toeNodes = new Set()
    toe?.traverse((n) => toeNodes.add(n))
    let reach = 0
    const descendants = new Set()
    ankle.traverse((n) => descendants.add(n))
    scene.traverse((n) => {
      if (!n.isMesh || !n.visible || !n.geometry?.attributes?.position) return
      const { position, skinIndex, skinWeight } = n.geometry.attributes
      const rigid = descendants.has(n)
      if (!rigid && (!n.isSkinnedMesh || !skinIndex || !skinWeight)) return
      const foot = rigid ? null : n.skeleton.bones.map((b) => descendants.has(b))
      if (foot && !foot.includes(true)) return
      const toes = toe && foot ? n.skeleton.bones.map((b) => toeNodes.has(b)) : null
      for (let i = 0; i < position.count; i++) {
        let onToe = toeNodes.has(n)
        if (!rigid) {
          let w = 0
          for (let j = 0; j < 4; j++)
            if (foot[skinIndex.getComponent(i, j)]) w += skinWeight.getComponent(i, j)
          if (w < 0.45) continue
          if (toes) {
            let t = 0
            for (let j = 0; j < 4; j++)
              if (toes[skinIndex.getComponent(i, j)]) t += skinWeight.getComponent(i, j)
            onToe = t > w * 0.5
          }
        }
        n.getVertexPosition(i, world).applyMatrix4(n.matrixWorld)
        const x = world.x - origin.x,
          y = world.y - origin.y,
          z = world.z - origin.z
        if (y > 0.02 || y < -0.7 || Math.abs(x) > 0.55 || z > 1.33 || z < -0.55) continue
        reach = Math.max(reach, z)
        for (let j = 0; j < directions.length; j++) {
          const score = y + directions[j][0] * x + directions[j][1] * z
          const row = selected[j]
          // A mirrored pair can tie on a flat heel. Keep tie breaking
          // independent of millimetre/metre float32 quantization.
          if (score < row.score - 1e-7) {
            row.score = score
            row.p.copy(world)
          }
          if (toe) {
            const part = (onToe ? toeHull : heelHull)[j]
            if (score < part.score - 1e-7) {
              part.score = score
              part.onToe = onToe
              part.p.copy(world)
            }
          }
        }
      }
    })
    const measured = selected[0].score < -0.01
    const samples = [],
      height = soleHeight ?? (measured ? -selected[0].score : 0.108)
    const front = rest[side + 'ToeBase']?.position
    const large = reach > 0.315 || height > 0.18
    function keep(p, toeWeight) {
      if (samples.some((s) => s.bind.distanceToSquared(p) < 0.000025)) return
      const node = toe && (toeWeight ?? p.z > front.z - 0.01) ? toe : ankle
      samples.push({ node, local: node.worldToLocal(p.clone()), bind: p, current: new Vector3() })
    }
    if (measured) {
      // When a long toe rolls back, the middle of the shoe can become
      // the lowest point. An outer hull of the whole foot misses it.
      const points = !large
        ? selected.slice(0, slopes.length)
        : toe
          ? heelHull.concat(toeHull)
          : selected
      for (const { p, onToe, score } of points) {
        if (!Number.isFinite(score)) continue
        p.y -= height + selected[0].score
        keep(p, onToe)
      }
    } else {
      keep(origin.clone().add(new Vector3(0, -height, -0.047)))
      const tip = front?.clone() ?? origin.clone().add(new Vector3(0, 0, 0.116))
      tip.y = origin.y - height
      keep(tip)
      keep(tip.clone().add(new Vector3(0, 0.004, 0.06)))
    }
    return { measured, height, samples, reach, floor: origin.y - height }
  })
}
