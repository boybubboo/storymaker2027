import { Vector3 } from 'three'
import { recordedAction } from './take-action.js'
import { actionRig } from './action-rig.js'
import { motionFrame } from './action-motion.js'
import { flowRunner, handoffTime } from './action-flow.js'

const up = new Vector3(0, 1, 0)
const place = (plan, position) =>
  position.multiplyScalar(plan.scale).applyAxisAngle(up, plan.yaw).add(plan.origin)
const offset = (p) =>
  new Vector3().subVectors(p.landing, p.origin).applyAxisAngle(up, -p.yaw).divideScalar(p.scale)

// A second player can take over a committed action at a different
// height. Keep its path and the fixed surfaces in the world of the
// original plan. Only the distances relative to its body change.
function matchScale(frame, plan, start, finish, scale) {
  const ratio = plan.scale / scale
  if (Math.abs(ratio - 1) < 1e-7) return
  const { root, hips, arms, feet } = frame
  const travel = offset(plan).toArray()
  const base = new Vector3(...root)
  const amount = ratio - 1
  let grip = 0
  for (const s of [1, -1]) {
    const arm = arms[s]
    if (arm.anchor) {
      arm.anchor.sub(base).multiplyScalar(ratio).add(base)
      arm.anchor.y -= amount * 0.049
      grip = Math.max(grip, arm.grip)
      if (arm.lip) {
        arm.lip[0] += amount * (arm.lip[0] - root[2])
        arm.lip[1] += amount * (arm.lip[1] - root[1])
      }
    }
    const shoe = feet[s]
    const at = (shoe.at = shoe.at.slice())
    const a = start.feet[s].at,
      b = finish.feet[s].at
    const dx = b[0] - a[0],
      dz = b[2] - a[2]
    const t = Math.min(
      1,
      Math.max(
        0,
        ((at[0] - a[0]) * dx + (at[2] - a[2]) * dz) / Math.max(0.00001, dx * dx + dz * dz),
      ),
    )
    at[1] += amount * (at[1] - root[1])
    for (const i of [0, 2]) at[i] += amount * (travel[i] * t - root[i])
  }
  hips[1] += amount * (plan.height / plan.scale - root[1]) * grip
}

// Built only for actors which actually use actions. The plan and incoming
// snapshot are immutable for the duration, so repeated samples do not drift.
export function actionLayer(actor) {
  const rig = actionRig(actor)
  function capture(plan) {
    return rig.snapshot(new Vector3(), actor.heading - plan.yaw)
  }
  function create(plan, start, elapsed = 0, saved) {
    if (plan.take) return recordedAction(actor, rig, plan, start, elapsed, saved)
    const reuse = saved && Object.keys(saved.style).every((k) => actor.style[k] === saved.style[k])
    let speed = saved?.speed ?? 0
    let still = reuse ? saved.still : rig.snapshot(offset(plan), plan.angle),
      finish = still
    const clip = { kind: 'Action', key: plan.key, duration: plan.duration }
    let status,
      flow,
      exit,
      velocity,
      decided = false
    const pose = (t) => motionFrame(plan, t, start, still, actor.resolvedStyle)
    function refresh() {
      if (exit) follow(exit, velocity)
      else finish = still = rig.snapshot(offset(plan), plan.angle)
    }
    function follow(next, v, poseAtExit) {
      decided = true
      if (!next) return
      exit = next
      velocity = v
      clip.duration = plan.duration * exit.cut
      finish = poseAtExit ?? rig.snapshot(offset(plan), plan.angle)
      flow = flowRunner(plan, exit, still, finish, pose, velocity)
    }
    function sample(dt) {
      elapsed = Math.min(clip.duration, elapsed + dt)
      const t = elapsed / plan.duration
      const frame = pose(t)
      flow?.(frame, t)
      const p = place(plan, new Vector3(...frame.root))
      if (dt > 0) speed = Math.hypot(p.x - actor.position.x, p.z - actor.position.z) / dt
      const holds = []
      for (const s of [1, -1]) {
        const a = frame.arms[s]
        if (a.anchor && a.grip > 0)
          holds.push({
            side: s > 0 ? 'left' : 'right',
            position: place(plan, a.anchor.clone()).addScaledVector(
              up,
              0.049 * (actor.scale - plan.scale),
            ),
            weight: a.grip,
          })
      }
      matchScale(frame, plan, start, finish, actor.scale)
      const error = rig.solve(frame, start, finish)
      actor.position.copy(p)
      actor.root.position.copy(p)
      actor.root.quaternion.setFromAxisAngle(up, plan.yaw + frame.heading)
      actor.root.updateMatrixWorld(true)
      status = {
        kind: plan.kind,
        plan,
        progress: elapsed / clip.duration,
        elapsed,
        duration: clip.duration,
        exit: exit?.key ?? 'Idle',
        phase: frame.phase,
        load: [frame.feet[1].load, frame.feet[-1].load],
        heading: plan.yaw + frame.heading,
        speed,
        holds,
        error,
      }
    }
    function supportAt(x, z) {
      if (plan.kind === 'turn' || plan.kind === 'backstep' || plan.kind === 'sidestep')
        return actor.groundAt?.(x, z, plan.origin.y) ?? plan.origin.y
      const forward =
        (x - plan.origin.x) * Math.sin(plan.yaw) + (z - plan.origin.z) * Math.cos(plan.yaw)
      if (forward < plan.distance) return plan.origin.y
      if (plan.kind === 'vault')
        return plan.origin.y + (forward <= plan.distance + plan.depth ? plan.height : 0)
      return plan.landing.y
    }
    return {
      plan,
      clip,
      sample,
      refresh,
      follow,
      supportAt,
      choose(dt) {
        return !decided && elapsed + dt >= plan.duration * handoffTime(plan.kind)
      },
      get status() {
        return status
      },
      get left() {
        return clip.duration - elapsed
      },
      snapshot: () => ({
        plan,
        start,
        elapsed,
        exit,
        decided,
        velocity,
        speed,
        style: actor.style,
        still,
        finish,
      }),
      restoreExit() {
        if (saved?.decided) follow(saved.exit, saved.velocity, reuse ? saved.finish : null)
      },
    }
  }
  return { create, capture }
}
