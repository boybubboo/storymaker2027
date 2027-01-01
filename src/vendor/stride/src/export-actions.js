// Portable glTF clips are sampled from the very same pose and contact
// evaluator as gameplay, including reflected turns and travel in Y.
import { Quaternion, Vector3 } from 'three'
import { handTracks } from './hands.js'
import { packDetail } from './export-detail.js'
import { gaitClip } from './gaits.js'
import { actionNames } from './action-plan.js'
import { bindHumanoid } from './humanoid.js'
import { postureTakes, postureClip } from './posture-clips.js'
import { writeStyle } from './style.js'
import { recording } from './recording.js'

export function standardActions() {
  const out = []
  for (const kind of actionNames) {
    for (const side of ['left', 'right']) {
      if (kind === 'turn') {
        for (const deg of [45, 90, 180])
          out.push({ kind, side, angle: ((deg * Math.PI) / 180) * (side === 'left' ? 1 : -1) })
      } else out.push({ kind, side })
    }
  }
  return out
}

export function standardClips() {
  return [...standardActions(), ...postureTakes()]
}

// The source GLB stays intact. Append the new channels to private copies of
// the original binary and JSON so materials, skin weights, inverse bind
// matrices, socket nodes and texture encodings survive a round trip.
export async function bakeHumanoidActions(actor, options, pack) {
  const { model, bones, soleHeight } = options
  const parser = model?.parser
  const info = parser?.json
  if (
    !parser?.getDependency ||
    !parser.associations ||
    !model.scene ||
    info?.buffers?.length !== 1 ||
    info.buffers[0].uri ||
    info.images?.some((image) => image.uri && !/^data:/i.test(image.uri))
  )
    throw new TypeError('Pass the complete GLTFLoader result for a self-contained character GLB.')
  const json = structuredClone(info)
  const bin = new Uint8Array(await parser.getDependency('buffer', 0))
  if (bin.length % 4) throw new TypeError('The character buffer needs four-byte alignment.')
  const skin = bindHumanoid(actor, model, {
    bones,
    soleHeight,
    articulation: options.articulation,
    fingers: options.fingers,
  })
  try {
    const slot = json.scenes[json.scene ?? 0]
    const mount = skin.model.parent
    const transform = {
      name: 'StrideCalibration',
      children: slot.nodes,
      translation: mount.position.clone().multiplyScalar(actor.scale).toArray(),
      rotation: mount.quaternion.toArray(),
      scale: mount.scale.clone().multiplyScalar(actor.scale).toArray(),
    }
    slot.nodes = [json.nodes.push(transform) - 1]
    const original = [],
      targets = []
    model.scene.traverse((n) => original.push(n))
    const detail = skin.articulation
    const appended = new Set(detail?.helpers.map((h) => h.bone))
    skin.model.traverse((n) => {
      if (!appended.has(n)) targets.push(n)
    })
    // GLTFLoader can sanitize duplicate names or punctuation. Its node
    // association table, paired by clone order, remains unambiguous.
    const tracks = Object.entries(skin.bones)
    for (const bone of skin.fingerBones) tracks.push([bone.name, bone])
    const joints = tracks.map(([key, b]) => {
      const source = original[targets.indexOf(b)]
      const node = parser.associations.get(source)?.nodes
      if (!Number.isInteger(node) || !json.nodes[node])
        throw new Error('Missing GLB node for ' + key)
      const data = json.nodes[node]
      if (data.matrix) {
        delete data.matrix
        data.translation = source.position.toArray()
        data.rotation = source.quaternion.toArray()
        data.scale = source.scale.toArray()
      }
      return { key, b, node }
    })
    // Collapse the travelling wrapper into the hips, in the model's own
    // parent space. A rotated rest frame or centimetre units are valid.
    const hip = skin.bones.Hips
    const inverse = hip.parent.matrixWorld.clone().invert()
    const undo = hip.parent.getWorldQuaternion(new Quaternion()).invert()
    const hands = handTracks(skin.model)
      .map(({ mesh, weights }) => {
        const originalMesh = original[targets.indexOf(mesh)]
        const node = parser.associations.get(originalMesh)?.nodes
        return { node, weights }
      })
      .filter((t) => Number.isInteger(t.node))
    const fitted = {
      joints,
      hands,
      sync: (status) => skin.sync(status),
      translation: (out) => out.setFromMatrixPosition(hip.matrixWorld).applyMatrix4(inverse),
      rotation: (out) => hip.getWorldQuaternion(out).premultiply(undo).normalize(),
    }
    json.asset = {
      ...json.asset,
      generator: 'Stride 10',
      extras: {
        ...json.asset.extras,
        rootMotion: 'baked',
        style: JSON.parse(writeStyle(actor.style)),
      },
    }
    const nodes = new Map(joints.map(({ b, node }) => [b, node]))
    const meshes = new Map()
    for (const { mesh } of detail?.meshes ?? []) {
      let obj = original[targets.indexOf(mesh)]
      const { meshes: key, primitives: primitive = 0 } = parser.associations.get(obj) ?? {}
      let index = parser.associations.get(obj)?.nodes
      while (index == null && obj.parent) {
        obj = obj.parent
        index = parser.associations.get(obj)?.nodes
      }
      const skin = json.nodes[index]?.skin
      if (skin == null || key == null) throw new Error('No GLB skin for ' + mesh.name)
      meshes.set(mesh, { mesh: key, primitive, skin })
    }
    const finish = (json, bytes) => packDetail(pack, json, bytes, detail, 1, nodes, meshes)
    return await writeActions(actor, json, bin, finish, options, fitted)
  } finally {
    skin.dispose()
  }
}

function stripController(json) {
  const first = Math.min(
    ...json.animations.flatMap((a) => a.samplers.flatMap((s) => [s.input, s.output])),
  )
  const view = json.accessors[first].bufferView
  const size = json.bufferViews[view].byteOffset
  if (
    json.accessors.slice(0, first).some((v) => v.bufferView >= view) ||
    json.images.some((i) => i.bufferView >= view) ||
    json.skins.some((s) => s.inverseBindMatrices >= first)
  )
    throw new Error('Use the original Stride GLB with bakeActions().')
  json.accessors.length = first
  json.bufferViews.length = view
  return size
}

export async function writeActions(
  actor,
  json,
  bin,
  pack,
  { requests = standardClips(), fps = 60, onProgress } = {},
  fitted,
) {
  if (!Number.isInteger(fps) || fps < 24 || fps > 120)
    throw new RangeError('Use a whole sample rate between 24 and 120.')
  if (!Array.isArray(requests) || !requests.length)
    throw new TypeError('Pass at least one action request.')
  // The controller asset places all motion views after the skin. Keep the
  // mesh, encoded image and inverse bind matrices without re-encoding them.
  let size = fitted ? bin.byteLength : stripController(json)
  const blocks = [bin.subarray(0, size)]
  json.animations = []
  const joints =
    fitted?.joints ??
    actor.bones.map((b) => ({
      key: b.name,
      b,
      node: json.nodes.findIndex((n) => n.name === b.name),
    }))
  const hands =
    fitted?.hands ??
    handTracks(actor.root).map(({ weights }) => ({
      weights,
      node: json.nodes.findIndex((n) => n.mesh === 0),
    }))
  const names = new Set()
  const hips = new Vector3(),
    rotation = new Quaternion(),
    prev = new Quaternion()
  function append(values, type) {
    const index =
      json.bufferViews.push({ buffer: 0, byteOffset: size, byteLength: values.byteLength }) - 1
    const width = type === 'VEC4' ? 4 : type === 'VEC3' ? 3 : 1
    const acc = { bufferView: index, componentType: 5126, count: values.length / width, type }
    if (width !== 4) {
      acc.min = Array(width).fill(Infinity)
      acc.max = Array(width).fill(-Infinity)
      for (let i = 0; i < values.length; i++) {
        const k = i % width
        acc.min[k] = Math.min(acc.min[k], values[i])
        acc.max[k] = Math.max(acc.max[k], values[i])
      }
    }
    blocks.push(new Uint8Array(values.buffer, values.byteOffset, values.byteLength))
    size += values.byteLength
    return json.accessors.push(acc) - 1
  }
  for (const [i, req] of requests.entries()) {
    actor.reset()
    const native = req?.take ? recording(actor, req) : null
    const posture = native ?? gaitClip(actor, req) ?? postureClip(actor, req)
    if (!posture && !actor.perform(req))
      throw new RangeError('Cannot bake action ' + (i + 1) + ' (' + actor.plan(req).reason + ').')
    const plan = posture?.plan ?? actor.action.plan
    const side = plan.side === 'left' ? 'Left' : 'Right'
    const degrees = plan.angle ? Math.round((Math.abs(plan.angle) * 180) / Math.PI) : ''
    const sprint = plan.take === 'speedVault' && plan.incoming > 4.96
    const name =
      req.name ??
      (native
        ? (plan.game ? 'Game' : 'Take') +
          (sprint ? 'SprintVault' : plan.key[0].toUpperCase() + plan.key.slice(1)) +
          side
        : posture
          ? plan.key
          : plan.key + degrees + side)
    if (typeof name !== 'string' || !name.trim() || names.has(name))
      throw new Error('Give each exported action a unique name.')
    names.add(name)
    const count = Math.ceil(fps * plan.duration) + 1,
      dt = plan.duration / (count - 1)
    const times = new Float32Array(count),
      positions = new Float32Array(3 * count)
    const morph = hands.map((h) => ({ ...h, values: new Float32Array(count * h.weights.length) }))
    const channels = joints.map((j) => ({ ...j, q: new Float32Array(count * 4) }))
    if (channels.some((c) => c.node < 0)) throw new Error('Missing bone in controller GLB.')
    const contacts = [],
      open = new Map(),
      phases = []
    function mark(key, on, time) {
      if (on && !open.has(key)) open.set(key, time)
      if (!on && open.has(key)) {
        contacts.push([key, open.get(key), time])
        open.delete(key)
      }
    }
    for (let f = 0; f < count; f++) {
      if (!posture && f) actor.step(dt)
      const time = (times[f] = f * dt)
      const status = posture ? posture.sample(f / (count - 1)) : actor.action
      if (status?.phase && phases.at(-1)?.[0] !== status.phase) phases.push([status.phase, time])
      for (const [j, side] of ['Left', 'Right'].entries()) {
        mark(side + 'Foot', !!status && status.load[j] > 0.96, time)
        mark(
          side + 'Hand',
          status?.holds.some((h) => h.side === side.toLowerCase() && h.weight > 0.996),
          time,
        )
      }
      if (fitted) {
        fitted.sync(native ? status : undefined)
        fitted.translation(hips)
      } else
        hips
          .copy(actor.byName.Hips.position)
          .multiplyScalar(actor.scale)
          .applyQuaternion(actor.root.quaternion)
          .add(actor.position)
      hips.toArray(positions, f * 3)
      for (const { values, weights } of morph) values.set(weights, f * weights.length)
      for (const { b, q, key } of channels) {
        rotation.copy(b.quaternion)
        if (key === 'Hips') {
          if (fitted) fitted.rotation(rotation)
          else rotation.premultiply(actor.root.quaternion)
        }
        if (f && rotation.dot(prev.fromArray(q, (f - 1) * 4)) < 0)
          rotation.set(-rotation.x, -rotation.y, -rotation.z, -rotation.w)
        rotation.toArray(q, f * 4)
      }
    }
    for (const [key] of open) mark(key, false, times[count - 1])
    const motion = {
      name,
      channels: [],
      samplers: [],
      extras: {
        kind: native
          ? plan.game
            ? 'Course'
            : 'Recording'
          : plan.kind === 'gait'
            ? 'Loop'
            : posture
              ? 'Posture'
              : 'Action',
        take: plan.take,
        incoming: plan.incoming,
        tempo: req.tempo,
        source: plan.source,
        sourceFrames: native ? [plan.first, plan.last] : undefined,
        sourceFps: native ? plan.rate : undefined,
        mirrored: plan.mirrored,
        rootMotion: 'baked',
        action: plan.kind,
        crouch: plan.crouch,
        loop: plan.loop,
        side: plan.side,
        height: plan.height,
        depth: plan.depth,
        distance: plan.distance,
        angle: plan.angle,
        landing: plan.landing,
        phases,
        contactTimes: contacts,
      },
    }
    const input = append(times, 'SCALAR')
    function track(node, path, output) {
      const sampler = motion.samplers.push({ input, output, interpolation: 'LINEAR' }) - 1
      motion.channels.push({ sampler, target: { node, path } })
    }
    track(channels.find((c) => c.key === 'Hips').node, 'translation', append(positions, 'VEC3'))
    for (const { node, q } of channels) track(node, 'rotation', append(q, 'VEC4'))
    for (const { node, values } of morph) track(node, 'weights', append(values, 'SCALAR'))
    json.animations.push(motion)
    if (onProgress) await onProgress((i + 1) / requests.length)
  }
  json.buffers[0].byteLength = size
  const bytes = new Uint8Array(size)
  let cursor = 0
  for (const part of blocks) {
    bytes.set(part, cursor)
    cursor += part.length
  }
  return pack(json, bytes)
}
