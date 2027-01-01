// Keep one previous frame in actor space for transitions into recordings.
// Reuse the same storage on every frame, including when idle.
import { Quaternion, Vector3 } from 'three'
const memory = new WeakMap()
function make(actor) {
  return {
    q: actor.bones.map(() => new Quaternion()),
    feet: ['Left', 'Right'].map((side) => ({
      node: actor.byName[side + 'Foot'],
      toe: actor.byName[side + 'ToeBase'],
      p: new Vector3(),
      sole: 0,
      probes: actor.soleMarkers
        .filter(([name]) => name.startsWith(side))
        .map(([name, offset]) => [actor.byName[name], offset]),
    })),
    position: new Vector3(),
    hip: new Vector3(),
    root: new Quaternion(),
  }
}
export function rememberFrame(actor, dt) {
  let frame = memory.get(actor)
  if (!frame) memory.set(actor, (frame = make(actor)))
  frame.dt = dt
  frame.position.copy(actor.position)
  frame.root.copy(actor.root.quaternion)
  frame.hip.copy(actor.byName.Hips.position)
  actor.bones.forEach((b, i) => frame.q[i].copy(b.quaternion))
  // Foot joins steer the ankle in XZ and the lowest sole point in Y.
  // Capture those same coordinates so toe roll carries across the join.
  for (const foot of frame.feet) {
    foot.toe.updateWorldMatrix(true, false)
    foot.p.setFromMatrixPosition(foot.node.matrixWorld)
    foot.sole = Infinity
    for (const [node, [x, y, z]] of foot.probes) {
      const a = node.matrixWorld.elements
      foot.sole = Math.min(foot.sole, x * a[1] + y * a[5] + z * a[9] + a[13])
    }
  }
}
export function clearFrame(actor) {
  memory.delete(actor)
}
export function incoming(actor, plan, from, start) {
  const record = memory.get(actor)
  if (
    !record ||
    record.dt > 0.1 ||
    record.dt < 0.001 ||
    record.position.distanceTo(actor.position) > record.dt * 10.5 * actor.scale
  )
    return
  const dt = record.dt,
    inv = new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), -plan.yaw)
  const orient = inv.clone().multiply(record.root)
  const localHip = record.hip.clone().applyQuaternion(orient)
  const hips = from.hips.clone().sub(localHip).divideScalar(dt).clampLength(0, 1.1)
  const feet = record.feet.map((f, i) => {
    const prior = f.p.clone().sub(actor.position).applyQuaternion(inv)
    const goal = start.p[f.node.name].clone()
    if (plan.game && plan.height) {
      goal.y = start.feet[i ? -1 : 1].at[1]
      prior.y = f.sole - actor.position.y
    }
    return goal
      .multiplyScalar(actor.scale)
      .sub(prior)
      .divideScalar(dt)
      .clampLength(0, (plan.game && plan.height ? 16.5 : 6.4) * actor.scale)
  })
  const spin = {}
  const braced = plan.game && (plan.kind === 'vault' || plan.kind === 'climb')
  for (const [i, b] of actor.bones.entries()) {
    const q = record.q[i].clone()
    if (b.name === 'Hips') q.premultiply(orient)
    q.invert().multiply(from.q[b.name]).normalize()
    if (q.w < 0) q.set(-q.x, -q.y, -q.z, -q.w)
    const d = Math.acos(Math.min(1, q.w))
    const axis = new Vector3(q.x, q.y, q.z)
    if (d > 0.00002)
      spin[b.name] = {
        axis: axis.normalize(),
        speed: Math.min((d * 2) / dt, braced && /(Leg|Foot)$/.test(b.name) ? 22 : 9),
      }
  }
  const velocity = actor.position.clone().sub(record.position).divideScalar(dt).applyQuaternion(inv)
  return { hips, spin, feet, velocity }
}
