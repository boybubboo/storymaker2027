// Match the *current* support leg. The mantle starts on the opposite
// leg from the rail even though both have a left lead in the library.
import { Quaternion, Vector3 } from 'three'

export function entrySide(actor, clip) {
  if (!clip.height || actor.speed < 0.21 * actor.scale || !clip.rate) return
  actor.root.updateMatrixWorld(true)
  const c = Math.cos(actor.facing),
    s = Math.sin(actor.facing)
  const B = actor.byName
  function distance(part) {
    const a = B['Left' + part].matrixWorld.elements
    const b = B['Right' + part].matrixWorld.elements
    return (a[12] - b[12]) * s + (a[14] - b[14]) * c
  }
  const l = B.LeftFoot.matrixWorld.elements,
    r = B.RightFoot.matrixWorld.elements
  const score =
    distance('Foot') + 0.44 * distance('Leg') + 0.48 * (r[13] - l[13]) - 0.16 * distance('Hand')
  const original = clip.gait === 'Walk' ? score >= 0 : clip.entry < 0.5 === score >= 0
  return (original ? clip.lead : -clip.lead) > 0 ? 'left' : 'right'
}

function logarithm(q) {
  const s = q.w < 0 ? -1 : 1
  const v = new Vector3(q.x * s, q.y * s, q.z * s)
  const d = v.length()
  return d < 1e-8 ? v.multiplyScalar(2) : v.multiplyScalar((2 * Math.atan2(d, q.w * s)) / d)
}

// Offset the incoming pose from the destination as it moves. Match both
// orientation and first derivative. The correction and its velocity go to
// zero before support. Each action owns this history, so scrubbing, replay
// and handoffs between avatars have no temporal feedback.
export function arrival(actor, movie, start, momentum, dt, rate, skip = 0) {
  const delta = 1 / 240
  const travel = movie.plan.duration
  const nodes = actor.bones
  const root = actor.byName.Hips
  const initial = actor.position.clone()
  const ref = () => {
    const height = root.position.clone()
    height.y += actor.position.y / actor.scale
    return { height, q: nodes.map((n) => n.quaternion.clone()) }
  }
  movie.sample(skip / travel)
  const a = ref()
  movie.sample((skip + delta * rate) / travel)
  const b = ref()
  actor.position.copy(initial)
  const q = new Quaternion()
  // The heel tucks quickly as the other leg drives us up to the hand.
  // Keep its incoming angular speed through the first frame of the fit.
  const braced = movie.plan.kind === 'vault' || movie.plan.kind === 'climb'
  const support = (node) =>
    braced &&
    /(Arm|Shoulder|Hand)$/.test(node.name) &&
    (movie.plan.kind === 'climb' || !node.name.toLowerCase().startsWith(movie.plan.side))
  const entries = nodes
    .map((node, i) => {
      if (support(node)) return null
      const from = start.q[node.name]
      const omega = momentum?.spin[node.name]
      const position = logarithm(a.q[i].invert().multiply(from))
      const next = b.q[i].invert().multiply(from)
      if (omega) next.multiply(q.setFromAxisAngle(omega.axis, omega.speed * delta))
      const velocity = logarithm(next)
        .sub(position)
        .multiplyScalar(1 / delta)
      velocity.clampLength(0, braced && /(Leg|Foot)$/.test(node.name) ? 28 : 15)
      return { node, position, velocity }
    })
    .filter(Boolean)
  const height = start.hips.clone().sub(a.height)
  const vertical = b.height.sub(a.height).multiplyScalar(-1 / delta)
  if (momentum) vertical.add(momentum.hips)
  vertical.clampLength(0, 2.4)
  // If a hand is about to support us, don't fade into a backswing
  // and have to undo it again. Aim at the moving joint at the end of
  // the gather. The integral of the entry clock is plan.enter.
  const armPaths = []
  if (braced) {
    const at = dt * (1 + rate) * 0.5
    movie.sample(at / travel)
    const hit = ref()
    movie.sample((at - delta) / travel)
    const prev = ref()
    actor.position.copy(initial)
    for (const [i, node] of nodes.entries()) {
      if (!support(node)) continue
      const from = start.q[node.name]
      const inverse = from.clone().invert()
      const omega = momentum?.spin[node.name]
      const departure = omega ? omega.axis.clone().multiplyScalar(omega.speed) : new Vector3()
      const angle = logarithm(hit.q[i].premultiply(inverse))
      const approach = logarithm(prev.q[i].premultiply(inverse))
        .sub(angle)
        .multiplyScalar(-1 / delta)
      armPaths.push({ node, from, departure, angle, approach })
    }
  }
  const tmp = new Vector3()
  return (elapsed) => {
    const u = Math.min(elapsed / dt, 1)
    // Cubic Hermite decay. Preserve as much of the new clip as possible
    // when the character already matches it at the moment of commitment.
    const w = (1 - u) ** 2 * (1 + 2 * u)
    const v = elapsed * (1 - u) ** 2
    root.position.addScaledVector(height, w).addScaledVector(vertical, v)
    for (const entry of entries) {
      tmp.copy(entry.position).multiplyScalar(w).addScaledVector(entry.velocity, v)
      const angle = tmp.length()
      if (angle < 1e-8) continue
      entry.node.quaternion.multiply(q.setFromAxisAngle(tmp.divideScalar(angle), angle))
    }
    for (const { node, from, departure, angle, approach } of armPaths) {
      tmp
        .copy(angle)
        .multiplyScalar(1 - w)
        .addScaledVector(departure, v)
        .addScaledVector(approach, -dt * u * u * (1 - u))
      const radians = tmp.length()
      if (radians < 1e-8) node.quaternion.copy(from)
      else node.quaternion.setFromAxisAngle(tmp.divideScalar(radians), radians).premultiply(from)
    }
  }
}
