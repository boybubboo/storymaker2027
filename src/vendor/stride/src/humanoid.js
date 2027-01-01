// A non-destructive adapter from the calibrated Stride skeleton to an upright
// humanoid. The source keeps ownership of phase, travel and terrain response.
import { Group, Matrix4, Quaternion, Vector3 } from 'three'
import { clone } from 'three/addons/utils/SkeletonUtils.js'
import { runClearance, relaxedReach } from './run-clearance.js'
import { guardSleeves } from './clearance.js'
import { articulate } from './articulation.js'
import { resolveBones } from './bones.js'
import { measureSoles } from './soles.js'
import { bindFingers } from './finger-rig.js'
import { withHandShape, shapeHands } from './hands.js'
import { palmDown } from './action-rig.js'
export { inspectHumanoid } from './bones.js'

const V = () => new Vector3()
const Q = () => new Quaternion()
const sides = ['Left', 'Right']
const up = new Vector3(0, 1, 0)
const bonePos = (bone, out) => out.setFromMatrixPosition(bone.matrixWorld)
function readRest(bones) {
  return Object.fromEntries(
    Object.entries(bones).map(([k, b]) => [
      k,
      { position: bonePos(b, V()), rotation: b.getWorldQuaternion(Q()) },
    ]),
  )
}
function span(rest, a, b) {
  const n = rest[a].position.distanceTo(rest[b].position)
  if (!(n > 1e-7 && Number.isFinite(n)))
    throw new Error('Check the rest length between ' + a + ' and ' + b + '.')
  return n
}
function legLength(rest, side) {
  return span(rest, side + 'UpLeg', side + 'Leg') + span(rest, side + 'Leg', side + 'Foot')
}
function calibrate(mount, bones, source, report) {
  const raw = readRest(bones)
  const across = V()
    .subVectors(raw.LeftUpLeg.position, raw.RightUpLeg.position)
    .add(V().subVectors(raw.LeftArm.position, raw.RightArm.position))
  across.y = 0
  if (
    across.lengthSq() < 1e-10 ||
    raw.Head.position.y <= raw.Hips.position.y ||
    sides.some((s) => raw[s + 'UpLeg'].position.y <= raw[s + 'Foot'].position.y)
  )
    throw new Error('Use an upright, Y-up humanoid in a standing A or T pose.')
  const [left, right] = sides.map((s) => legLength(raw, s))
  if (Math.abs(left - right) > 0.08 * (left + right))
    throw new Error('Leg lengths differ too much. Check the hip, knee and ankle assignments.')
  // Normalize in leg lengths. A large hat or an outstretched hand must
  // never change the distance travelled during a planted step.
  const scale = (legLength(source, 'Left') + legLength(source, 'Right')) / (left + right)
  mount.scale.setScalar(scale)
  mount.quaternion.setFromAxisAngle(up, Math.atan2(across.z, across.x))
  const center = raw.Hips.position.clone().applyQuaternion(mount.quaternion).multiplyScalar(scale)
  mount.position.set(-center.x, 0, -center.z)
  mount.updateMatrixWorld(true)
  const rest = readRest(bones)
  for (const s of sides) {
    span(rest, s + 'Arm', s + 'ForeArm')
    span(rest, s + 'ForeArm', s + 'Hand')
  }
  report.unitScale = scale
  report.legLength = (left + right) * 0.5
  return rest
}
function align(rest, source, from, to, flat = false) {
  function direction(pose) {
    const d = V().subVectors(pose[to].position, pose[from].position)
    if (flat) d.y = 0
    return d.normalize()
  }
  return Q().setFromUnitVectors(direction(rest), direction(source))
}
function linksFor(bones, rest, actor) {
  const source = actor.restPose
  const alignments = {},
    driver = {}
  if (!bones.Spine2) driver[bones.Spine1 ? 'Spine1' : 'Spine'] = 'Spine2'
  for (const side of sides) {
    for (const [a, b] of [
      ['Arm', 'ForeArm'],
      ['ForeArm', 'Hand'],
      ['UpLeg', 'Leg'],
      ['Leg', 'Foot'],
    ])
      alignments[side + a] = align(rest, source, side + a, side + b)
    // Rotate the wrist by the same rest-space adjustment as the lower arm.
    // Without this, T-pose fingers still point out sideways during a walk.
    alignments[side + 'Hand'] = alignments[side + 'ForeArm']
    if (bones[side + 'ToeBase']) {
      const yaw = align(rest, source, side + 'Foot', side + 'ToeBase', true)
      alignments[side + 'Foot'] = alignments[side + 'ToeBase'] = yaw
    }
  }
  const links = new Map()
  for (const [key, node] of Object.entries(bones)) {
    const from = driver[key] || key
    const offset = source[from].rotation.clone().invert()
    if (alignments[key]) offset.multiply(alignments[key])
    offset.multiply(rest[key].rotation)
    links.set(node, { node, source: actor.byName[from], offset, desired: Q() })
    node.matrixAutoUpdate = true
  }
  return links
}
// A glove, a closed fist and an open hand have different wrist heights.
// Measure only the hand and its descendants, excluding tools held in it.
function handHeight(scene, bone, orientation) {
  const inverse = new Matrix4().copy(bone.matrixWorld).invert()
  // A centimetre rig and a metre rig must yield the same glove depth.
  const localScale = bone.getWorldScale(V())
  const parts = new Set()
  bone.traverse((n) => {
    if (n.isBone) parts.add(n)
  })
  let depth = 0
  const point = V()
  scene.traverse((mesh) => {
    if (!mesh.isSkinnedMesh || !mesh.visible) return
    const mask = mesh.skeleton.bones.map((n) => parts.has(n))
    if (!mask.some(Boolean)) return
    const { position, skinIndex, skinWeight } = mesh.geometry.attributes
    for (let i = 0; i < position.count; i++) {
      let w = 0
      for (let j = 0; j < 4; j++)
        if (mask[skinIndex.getComponent(i, j)]) w += skinWeight.getComponent(i, j)
      if (w < 0.55) continue
      mesh
        .getVertexPosition(i, point)
        .applyMatrix4(mesh.matrixWorld)
        .applyMatrix4(inverse)
        .multiply(localScale)
        .applyQuaternion(orientation)
      if (point.lengthSq() < 0.25 * 0.25) depth = Math.max(depth, -point.y)
    }
  })
  return depth > 0.012 ? Math.min(depth, 0.107) : 0.049
}
export function bindHumanoid(actor, model, options = {}) {
  if (!actor?.restPose || !actor?.soleMarkers) throw new TypeError('Expected a Stride actor.')
  const { scene, report, resolveCopy } = resolveBones(model, options)
  if (!report.valid) throw new Error(report.errors.join(' '))
  const root = new Group(),
    mount = new Group()
  root.name = 'Stride'
  const copy = clone(scene)
  const bones = resolveCopy(copy)
  mount.add(copy)
  root.add(mount)
  root.updateMatrixWorld(true)
  let disposed = false,
    detail = null
  function dispose() {
    if (disposed) return
    disposed = true
    root.removeFromParent()
    detail?.dispose()
    const skels = new Set()
    copy.traverse((n) => {
      if (n.isSkinnedMesh) skels.add(n.skeleton)
    })
    for (const skeleton of skels) skeleton.dispose()
  }
  try {
    const source = actor.restPose
    const rest = calibrate(mount, bones, source, report)
    const fingers = options.fingers === true ? bindFingers(copy, bones) : null
    const fingerBones = fingers?.flatMap(hand => hand.bones) ?? []
    const soles = measureSoles(copy, bones, rest, options.soleHeight)
    if (soles.some((s) => !s.measured) && options.soleHeight == null)
      report.warnings.push(
        'Could not measure both soles. Set soleHeight to calibrate the ankle height.',
      )
    report.soleHeights = soles.map((s) => s.height)
    const links = linksFor(bones, rest, actor)
    // Update the actual hierarchy, including unmapped twist and spacer
    // nodes, in parent-first order. Work in the host scene's local space.
    const order = [],
      needed = new Set()
    for (const bone of links.keys()) for (let n = bone; n && n !== root; n = n.parent) needed.add(n)
    mount.traverse((node) => {
      if (needed.has(node)) order.push({ node, link: links.get(node) })
      if (node.isSkinnedMesh) node.frustumCulled = false
    })
    const legs = sides.map((side, i) => {
      const name = side + 'Foot',
        toe = bones[side + 'ToeBase']
      return {
        ...soles[i],
        index: i,
        side,
        foot: bones[name],
        toe,
        thigh: bones[side + 'UpLeg'],
        shin: bones[side + 'Leg'],
        a: span(rest, side + 'UpLeg', side + 'Leg'),
        b: span(rest, side + 'Leg', name),
        // Long boots have a larger lever arm. Carry the target's rest
        // axes so the foot can roll without lifting an entire short leg.
        restFoot: rest[name].rotation.clone().invert(),
        heelOffset: Math.max(-0.105, Math.min(0.105, soles[i].height - source[name].position.y)),
        srcSpan: legLength(source, side),
        srcFoot: actor.byName[name],
        srcHip: actor.byName[side + 'UpLeg'],
        forward: V()
          .set(0, 0, 1)
          .applyQuaternion(source[side + 'UpLeg'].rotation.clone().invert()),
        srcKnee: actor.byName[side + 'Leg'],
        probes: actor.soleMarkers
          .filter(([key]) => key.startsWith(side))
          .map(([key, xyz]) => ({
            node: actor.byName[key],
            local: new Vector3(...xyz),
          })),
        gap: 0,
        goal: V(),
        heel: V(),
        knee: V(),
        contact: V(),
        error: 0,
      }
    })
    const hands = sides.map((side, i) => {
      const upper = side + 'Arm',
        fore = side + 'ForeArm',
        end = side + 'Hand'
      const palm = palmDown(source[end].rotation, i ? -1 : 1).multiply(links.get(bones[end]).offset)
      const armAxis = source[end].position.clone().sub(source[upper].position).normalize()
      const bend = source[fore].position.clone().sub(source[upper].position)
      bend.addScaledVector(armAxis, -bend.dot(armAxis)).normalize()
      bend.applyQuaternion(source[upper].rotation.clone().invert())
      return {
        upper: bones[upper],
        srcUpper: actor.byName[upper],
        bend,
        collar: bones[side + 'Shoulder'],
        mid: bones[fore],
        hand: bones[end],
        src: actor.byName[end],
        thumbAxis: V().set(0, 0, 1).applyQuaternion(links.get(bones[end]).offset.clone().invert()),
        a: span(rest, upper, fore),
        b: span(rest, fore, end),
        goal: V(),
        depth: withHandShape(copy, () => handHeight(copy, bones[end], palm)),
      }
    })
    report.palmHeights = hands.map((h) => h.depth)
    function socketHeight(pose) {
      return pose.Hips.position.y - (pose.LeftUpLeg.position.y + pose.RightUpLeg.position.y) * 0.5
    }
    const offset =
      socketHeight(rest) -
      socketHeight(source) +
      (soles[0].height +
        soles[1].height -
        source.LeftFoot.position.y -
        source.RightFoot.position.y) *
        0.5
    const point = V(),
      tmp = V(),
      hip = V(),
      world = V(),
      delta = V(),
      axis = V(),
      knee = V(),
      pole = V(),
      anatomical = V(),
      toward = V()
    const mat = new Matrix4(),
      inverse = Q(),
      q = Q(),
      turn = Q()
    const rotation = (bone, out) => out.setFromRotationMatrix(mat.extractRotation(bone.matrixWorld))
    function orient(node, desired) {
      rotation(node.parent, inverse).invert()
      node.quaternion.multiplyQuaternions(inverse, desired).normalize()
    }
    function seat() {
      mat.copy(bones.Hips.parent.matrixWorld).invert()
      bones.Hips.position.copy(hip).applyMatrix4(mat)
    }
    function ground(p) {
      const y = actor.position.y
      const h = actor.groundAt?.(p.x, p.z, y)
      return Number.isFinite(h) && Math.abs(h - y) < 0.7 * actor.scale ? h : y
    }
    const bootAxis = V()
    function bootRoll(leg) {
      if (leg.reach <= 0.31) return
      const foot = links.get(leg.foot)
      q.copy(foot.desired).multiply(leg.restFoot)
      const down = -point.set(0, 0, 1).applyQuaternion(q).y
      const vertical = tmp.set(0, 1, 0).applyQuaternion(q).y
      const pitch = Math.atan2(down, vertical)
      const strength = gate((leg.reach - 0.31) / 0.25)
      const limit = Math.atan2(pitch > 0 ? 0.245 : 0.52, leg.reach)
      const change = strength * (limit * Math.tanh(pitch / limit) - pitch)
      bootAxis.set(1, 0, 0).applyQuaternion(q)
      turn.setFromAxisAngle(bootAxis, change)
      foot.desired.premultiply(turn)
      if (leg.toe) links.get(leg.toe).desired.premultiply(turn)
      orient(leg.foot, foot.desired)
      leg.foot.updateMatrixWorld(true)
    }
    function target(leg, motion) {
      // Transfer clearance over the terrain, not the raw ankle height.
      // This keeps a thick heel and a thin shoe on the same walkway.
      const { goal, foot, srcFoot } = leg
      bootRoll(leg)
      bonePos(srcFoot, goal)
      bonePos(foot, leg.heel)
      const stairs = actor.groundAt?.treads?.contains(goal.x, goal.z)
      const flat = !!motion || stairs
      let free = Infinity
      // A shoe can straddle a vertical edge during a climb. Re-sampling
      // terrain under two differently sized shoes would move the ankle by
      // the whole wall height in one frame. Transfer the solved sole plane.
      let gap = Infinity
      for (const probe of leg.probes) {
        point.copy(probe.local).applyMatrix4(probe.node.matrixWorld)
        gap = Math.min(gap, flat ? point.y : point.y - ground(point))
        if (stairs) free = Math.min(free, point.y-actor.groundAt.surface(point.x,point.z,point.y))
      }
      leg.gap = motion ? (1 - motion.load[leg.index]) * 0.19 * actor.scale : Math.max(0, stairs ? free : gap)
      // A taller ankle follows a larger arc over a planted toe. Rotate
      // the extra height with the shoe instead of sliding the sole.
      if (leg.heelOffset) {
        q.copy(links.get(foot).desired).multiply(leg.restFoot)
        tmp.set(0, leg.heelOffset * actor.scale, 0).applyQuaternion(q)
        goal.x += tmp.x
        goal.z += tmp.z
      }
      const shift = delta.subVectors(goal, leg.heel)
      let lift = -Infinity
      for (const sample of leg.samples) {
        point.copy(sample.local).applyMatrix4(sample.node.matrixWorld).add(shift)
        lift = Math.max(lift, (flat ? 0 : ground(point)) - point.y)
      }
      goal.y += lift + (flat ? gap : leg.gap)
    }
    function rotateTo(node, child, desired) {
      const from = bonePos(child, tmp).sub(bonePos(node, world)).normalize()
      toward.subVectors(desired, world).normalize()
      turn.setFromUnitVectors(from, toward)
      rotation(node, q).premultiply(turn)
      orient(node, q)
      node.updateMatrixWorld(true)
    }
    function solve(leg, scale) {
      const { thigh, shin, foot, toe, goal } = leg
      const a = leg.a * scale,
        b = leg.b * scale
      const start = bonePos(thigh, point)
      axis.subVectors(goal, start)
      const d = Math.max(Math.abs(a - b) + 0.0001, Math.min(a + b - 0.00001, axis.length()))
      axis.normalize()
      const x = (d * d + a * a - b * b) / (2 * d)
      const y = Math.sqrt(Math.max(0, a * a - x * x))
      // Use the driver's curved knee plane. Project it again against the
      // resized leg axis, with a forward fallback near a straight knee.
      bonePos(leg.srcHip, tmp)
      bonePos(leg.srcKnee, pole).sub(tmp)
      bonePos(leg.srcFoot, world).sub(tmp).normalize()
      pole.addScaledVector(world, -pole.dot(world))
      // A few millimetres of bend in the source can give a much longer
      // moment arm on a differently proportioned shin. Carry the local
      // knee plane through extension instead of normalising a sign flip.
      anatomical.copy(leg.forward).applyQuaternion(rotation(leg.srcHip, q))
      anatomical.addScaledVector(world, -anatomical.dot(world)).normalize()
      const trust = Math.min(1, Math.max(0, (pole.dot(anatomical) / scale - 0.016) / 0.079))
      const measured = trust * trust * (3 - 2 * trust)
      pole.multiplyScalar(measured).addScaledVector(anatomical, (1 - measured) * 0.066 * scale)
      pole.normalize().applyQuaternion(turn.setFromUnitVectors(world, axis))
      knee.copy(start).addScaledVector(axis, x).addScaledVector(pole, y)
      rotateTo(thigh, shin, knee)
      rotateTo(shin, foot, goal)
      orient(foot, links.get(foot).desired)
      foot.updateMatrixWorld(true)
      if (toe) {
        orient(toe, links.get(toe).desired)
        toe.updateMatrixWorld(true)
      }
      leg.error = bonePos(foot, tmp).distanceTo(goal)
      leg.contact.y = Infinity
      for (const sample of leg.samples) {
        const tip = sample.current.copy(sample.local).applyMatrix4(sample.node.matrixWorld)
        if (tip.y < leg.contact.y) leg.contact.copy(tip)
      }
    }
    // When a retargeted arm is just short, protract the clavicle
    // before extending the elbow. Use the real shoulder span so a
    // short or missing collar never translates or stretches a bone.
    function protract(limb, hold, scale, start, span, press) {
      const { collar, upper, goal } = limb
      if (!collar || hold.weight <= 0) return
      const distance = goal.distanceTo(start)
      const threshold = span - (0.023 - press * 0.015) * scale
      if (distance <= threshold) return
      bonePos(collar, knee)
      tmp.subVectors(start, knee)
      toward.subVectors(goal, knee)
      const radius = tmp.length(),
        reach = toward.length()
      if (radius < 0.02 * scale || reach < 0.02 * scale) return
      const width = (0.013 - press * 0.006) * scale
      const target = threshold + width * (1 - Math.exp(-(distance - threshold) / width))
      const gap = tmp.angleTo(toward)
      const to = Math.acos(
        Math.max(
          -1,
          Math.min(1, (radius * radius + reach * reach - target * target) / (2 * radius * reach)),
        ),
      )
      if (to >= gap || gap < 1e-4) return
      const amount = hold.weight * 0.2 * Math.tanh((gap - to) / 0.2)
      axis.crossVectors(tmp, toward)
      if (axis.lengthSq() < 1e-12) return
      turn.setFromAxisAngle(axis.normalize(), amount)
      rotation(collar, q).premultiply(turn)
      orient(collar, q)
      collar.updateMatrixWorld(true)
      // Keep the original flexion plane for the two-link correction.
      orient(upper, links.get(upper).desired)
      upper.updateMatrixWorld(true)
      bonePos(upper, start)
      bonePos(limb.hand, world)
    }
    const outward = V()
    const gate = (u) => ((u = Math.max(0, Math.min(1, u))), u * u * (3 - 2 * u))
    function grip(hold, scale, motion) {
      const limb = hands[hold.side === 'left' ? 0 : 1]
      const { upper, mid, hand, goal } = limb
      // Blend the driver's solved target, never lerp a second time toward
      // the obstacle during the approach or the pull-away.
      bonePos(limb.src, goal)
      goal.y += (limb.depth - 0.049) * scale
      bonePos(hand, world)
      goal.lerp(world, 1 - hold.weight)
      // A deep glove needs clearance while the fingers are still angled
      // down. Fade this lift out as the palm takes the load.
      const clearance = (hold.reach ?? 0) * (1 - hold.weight)
      goal.y += Math.max(0, limb.depth - 0.049) * 1.42 * scale * clearance
      const a = limb.a * scale,
        b = limb.b * scale
      const start = bonePos(upper, point)
      // The lead knee passes the bracing elbow between frames 23 and 28.
      // A longer cuff or a different collar span can close this space.
      // Let the arm straighten a little further during that transfer.
      const near = motion.plan?.take === 'mantle' && hold.side === motion.plan.side
      const press = near
        ? gate((motion.plan.height / scale - 0.58) / 0.3) *
          gate((motion.frame - 14) / 9) *
          gate((36 - motion.frame) / 9)
        : 0
      protract(limb, hold, scale, start, a + b, press)
      axis.subVectors(goal, start)
      // The elbow must roll into extension, even when a glove asks
      // the fingertips to reach a few mm past the arm's natural span.
      const reach = a + b - 0.0003 * scale
      const band = (0.0135 - 0.0085 * hold.weight) * scale
      const length = axis.length()
      const d = Math.max(
        Math.abs(a - b) + 0.0001,
        length < reach - band ? length : reach - band * Math.exp((reach - band - length) / band),
      )
      axis.normalize()
      goal.copy(start).addScaledVector(axis, d)
      const x = (d * d + a * a - b * b) / (2 * d),
        y = Math.sqrt(Math.max(0, a * a - x * x))
      bonePos(mid, pole).sub(start)
      world.sub(start).normalize()
      pole.addScaledVector(world, -pole.dot(world))
      // The fit can pass through a straight elbow during a press. Reuse
      // the bind-space flexion plane until the measured bend is stable.
      anatomical.copy(limb.bend).applyQuaternion(rotation(limb.srcUpper, q))
      anatomical.addScaledVector(world, -anatomical.dot(world)).normalize()
      const trust = Math.min(1, Math.max(0, (pole.dot(anatomical) / scale - 0.007) / 0.048))
      const measured = trust * trust * (3 - 2 * trust)
      pole.multiplyScalar(measured).addScaledVector(anatomical, (1 - measured) * 0.044 * scale)
      pole.normalize().applyQuaternion(turn.setFromUnitVectors(world, axis))
      if (press && hold.weight > 0) {
        // Move only the elbow bend plane. Keep the hand target and wrist.
        outward.set(hold.side === 'right' ? -1 : 1, 0, 0).applyQuaternion(root.quaternion)
        outward.addScaledVector(axis, -outward.dot(axis))
        if (outward.lengthSq() > 0.01) {
          outward.normalize()
          const agreement = gate((pole.dot(outward) + 1) * 3)
          pole.lerp(outward, 0.74 * press * hold.weight * agreement).normalize()
        }
      }
      knee.copy(start).addScaledVector(axis, x).addScaledVector(pole, y)
      // A reach can be present with arbitrarily little weight. Blend
      // in the extension limit and the anatomical elbow guide as well
      // as the wrist goal. At zero load this must reproduce the free arm.
      const influence = Math.min(1, (hold.weight + clearance) / 0.39)
      if (influence < 1) {
        const free = 1 - influence * influence * (3 - 2 * influence)
        knee.lerp(bonePos(mid, tmp), free)
        goal.lerp(bonePos(hand, tmp), free)
      }
      rotateTo(upper, mid, knee)
      rotateTo(mid, hand, goal)
      orient(hand, links.get(hand).desired)
      hand.updateMatrixWorld(true)
    }
    const avoid = runClearance(copy, bones, hands, orient, rotation)
    const clear = guardSleeves(copy, root, legs, hands, orient, rotation)
    // Close to extension, millimetres of shoe or socket offset can become
    // a large change in knee angle. Ease into the end of the available
    // span using the bend in the driver, independently for each leg.
    function extension(leg, scale) {
      const src = bonePos(leg.srcHip, point).distanceTo(bonePos(leg.srcFoot, world))
      const slack = Math.max(0, leg.srcSpan - src / scale)
      const span = (leg.a + leg.b) * scale
      const limit = span - scale * (0.0013 + 0.0045 * gate(slack / 0.021))
      const band = scale * 0.008
      const distance = bonePos(leg.thigh, tmp).sub(leg.goal).length()
      const extra = distance - (limit - band)
      if (extra <= 0) return 0
      const shorten = extra + band * Math.expm1(-extra / band)
      // Lower the pelvis for a supporting shoe. In flight, shorten the
      // swing along the limb instead of tugging on the other foot.
      const support = 1 - gate((leg.gap / scale - 0.014) / 0.1)
      const vertical = tmp.y / distance
      const planted = support * gate((vertical - 0.22) / 0.34)
      if (planted < 1) leg.goal.addScaledVector(tmp, (shorten * (1 - planted)) / distance)
      const reach = distance - shorten
      const maxDrop = Math.sqrt(Math.max(0, reach ** 2 - tmp.x ** 2 - tmp.z ** 2))
      return (tmp.y - maxDrop) * planted
    }
    function sync(motion = actor.action) {
      if (disposed) return
      actor.root.updateMatrixWorld(true)
      const scale = actor.scale
      root.position.copy(actor.position)
      root.quaternion.copy(actor.root.quaternion)
      root.scale.setScalar(scale)
      root.updateMatrix()
      root.matrixWorld.copy(root.matrix)
      bonePos(actor.byName.Hips, hip)
      hip.y += offset * scale
      for (const { node, link } of order) {
        if (link) {
          if (node === bones.Hips) seat()
          rotation(link.source, link.desired).multiply(link.offset).normalize()
          orient(node, link.desired)
        }
        node.updateWorldMatrix(false, false)
      }
      let lower = 0
      for (const leg of legs) {
        target(leg, motion)
        lower = Math.max(lower, extension(leg, scale))
      }
      if (lower > 0) {
        hip.y -= Math.min(lower, 0.115 * scale)
        seat()
        bones.Hips.updateMatrixWorld(true)
      }
      for (const leg of legs) solve(leg, scale)
      if (motion)
        for (const hold of motion.holds) if (hold.weight || hold.reach) grip(hold, scale, motion)
      // A paused sample has no travel speed. Retain its gait and the
      // corresponding hand shape when testing the outfit.
      const drive = actor.armDrive ?? 0
      const running = gate((drive - 0.13) / 0.73) * (1 - gate(actor.crouch / 0.58))
      // Use the calibrated hanging fingers instead of applying the
      // straight-hand thigh guard a second time in the same pose.
      const quiet = relaxedReach(running, actor.crouch, motion)
      clear(motion, scale, actor.crouch, actor.facing, Math.max(actor.speed, running * scale), quiet)
      avoid(scale, actor.facing, running, motion, actor.style?.relax, quiet)
      detail?.update(false)
      shapeHands(copy, bones, motion, actor.crouch, drive, actor.style?.relax, fingers)
      root.updateMatrixWorld(true)
    }
    if (options.articulation) detail = articulate(copy, bones)
    sync()
    return { root, model: copy, bones, fingerBones, report, legs, sync, dispose, articulation: detail }
  } catch (e) {
    dispose()
    throw e
  }
}
