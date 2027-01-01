// Make a travelling GLB for a standard animation player. Work on a fresh
// loader result so baking can run while the interactive character keeps moving.
import { handTracks } from './hands.js'
import { packDetail } from './export-detail.js'
import { createController } from './controller.js'
import { Vector3 } from 'three'
import { writeStyle } from './style.js'
import { writeActions, bakeHumanoidActions } from './export-actions.js'

function pack(gltf, bin) {
  const json = new TextEncoder().encode(JSON.stringify(gltf))
  const length = (json.length + 3) & ~3
  const size = 28 + length + bin.byteLength
  const bytes = new Uint8Array(size)
  const words = new DataView(bytes.buffer)
  const word = (i, n) => words.setUint32(i, n, true)
  word(0, 0x46546c67)
  word(4, 2)
  word(8, size)
  word(12, length)
  word(16, 0x4e4f534a)
  bytes.fill(32, 20, 20 + length)
  bytes.set(json, 20)
  word(20 + length, bin.byteLength)
  word(24 + length, 0x004e4942)
  bytes.set(bin, 28 + length)
  return bytes
}

export async function bakeCharacter(fresh, style, onProgress, actions, options) {
  if (actions?.model) return bakeHumanoidActions(createController(fresh, { style }), actions, pack)
  const json = structuredClone(fresh.parser.json)
  if (json.asset.extras?.rootMotion !== 'separate' || json.buffers.length !== 1)
    throw new Error('Load the original Stride controller GLB to bake a character.')
  const src = await fresh.parser.getDependency('buffer', 0)
  const bin = new Uint8Array(src.slice(0))
  const out = (id) => {
    const acc = json.accessors[id]
    const view = json.bufferViews[acc.bufferView]
    if (acc.componentType !== 5126 || view.byteStride) throw new Error('Unexpected Stride track.')
    return new Float32Array(
      bin.buffer,
      (acc.byteOffset || 0) + (view.byteOffset || 0),
      acc.count * { VEC3: 3, VEC4: 4, MAT4: 16, SCALAR: 1 }[acc.type],
    )
  }
  const updateBounds = (id) => {
    const a = json.accessors[id]
    const d = out(id)
    const k = d.length / a.count
    const lo = Array(k).fill(Infinity),
      hi = Array(k).fill(-Infinity)
    for (let i = 0; i < d.length; i++) {
      const j = i % k
      lo[j] = Math.min(lo[j], d[i])
      hi[j] = Math.max(hi[j], d[i])
    }
    a.min = lo
    a.max = hi
  }
  const actor = createController(fresh, { style, articulation: (actions ?? options)?.articulation })
  const scale = actor.scale
  let geom
  actor.root.traverse((b) => {
    if (b.isSkinnedMesh) geom = b.geometry
  })
  const attr = json.meshes[0].primitives[0].attributes
  const position = out(attr.POSITION)
  for (let i = 0; i < position.length; i++) position[i] = geom.attributes.position.array[i] * scale
  updateBounds(attr.POSITION)
  out(attr.NORMAL).set(geom.attributes.normal.array)
  // Sparse position deltas are measured in the same units as vertices.
  for (const target of json.meshes[0].primitives[0].targets ?? []) {
    if (target.POSITION == null) continue
    const data = json.accessors[target.POSITION],
      sparse = data.sparse
    const block = sparse?.values ?? data
    const view = json.bufferViews[block.bufferView]
    const values = new Float32Array(
      bin.buffer,
      (view.byteOffset ?? 0) + (block.byteOffset ?? 0),
      3 * (sparse?.count ?? data.count),
    )
    for (let i = 0; i < values.length; i++) values[i] *= scale
    for (const k of ['min', 'max']) if (data[k]) data[k] = data[k].map((x) => x * scale)
  }
  // The inverse bind matrices refer to the original Ash skin. Retain the
  // shoulder and pelvis offsets in the joints and scale all lengths equally.
  const inv = out(json.skins[0].inverseBindMatrices)
  for (let i = 0; i < inv.length; i += 16) for (let k = 12; k < 15; k++) inv[i + k] *= scale
  for (const n of json.nodes) {
    if (!n.translation) continue
    const b = actor.byName[n.name]
    const t = b && n.name !== 'Hips' ? b.position.toArray() : n.translation
    n.translation = t.map((v) => v * scale)
  }
  json.asset.generator = 'Stride 10 · Motion Lab'
  json.asset.extras.rootMotion = 'baked'
  json.asset.extras.style = JSON.parse(writeStyle(actor.style))
  json.asset.extras.soleMarkers = json.asset.extras.soleMarkers.map(([name, p]) => [
    name,
    p.map((v) => v * scale),
  ])
  const finish = (json, bytes) => packDetail(pack, json, bytes, actor.articulation, scale)
  if (actions) return writeActions(actor, json, bin, finish, actions)
  const hands = handTracks(actor.root)[0]
  const node = json.nodes.findIndex((n) => n.mesh === 0)
  const extras = []
  let size = bin.byteLength
  const hips = new Vector3()
  for (let index = 0; index < actor.clips.length; index++) {
    const c = actor.clips[index],
      motion = json.animations[index]
    const channels = motion.channels.map((row) => {
      const id = motion.samplers[row.sampler].output
      return {
        bone: actor.byName[json.nodes[row.target.node].name],
        translate: row.target.path === 'translation',
        output: out(id),
        id,
      }
    })
    const n = c.travel.length
    const finger = hands ? new Float32Array(n * hands.weights.length) : null
    const clockId = motion.samplers[0].input
    const times = out(clockId)
    let clock = 0
    for (let i = 0; i < n; i++) {
      if (i > 0) clock += 1 / (c.rate * actor.clipRate(c, (i - 0.5) / c.rate))
      times[i] = clock
      actor.seek(c.key, i / c.rate)
      if (finger) finger.set(hands.weights, i * hands.weights.length)
      for (const { bone, translate, output } of channels) {
        if (translate)
          hips
            .copy(bone.position)
            .multiplyScalar(scale)
            .add(actor.position)
            .toArray(output, 3 * i)
        else bone.quaternion.toArray(output, 4 * i)
      }
    }
    for (const ch of channels) if (ch.translate) updateBounds(ch.id)
    updateBounds(clockId)
    for (const id of new Set(motion.samplers.map((s) => s.input)))
      if (id !== clockId) {
        out(id).set(times)
        updateBounds(id)
      }
    if (finger) {
      const bufferView =
        json.bufferViews.push({ buffer: 0, byteOffset: size, byteLength: finger.byteLength }) - 1
      extras.push(new Uint8Array(finger.buffer))
      size += finger.byteLength
      const output =
        json.accessors.push({
          bufferView,
          type: 'SCALAR',
          count: finger.length,
          componentType: 5126,
        }) - 1
      const sampler = motion.samplers.push({ input: clockId, output, interpolation: 'LINEAR' }) - 1
      motion.channels.push({ sampler, target: { node, path: 'weights' } })
    }
    const meta = motion.extras
    delete meta.travel
    delete meta.rate
    meta.rootMotion = 'baked'
    meta.contactTimes = meta.contacts.map(([side, a, b, mode]) => [side, times[a], times[b], mode])
    if (meta.flight) meta.flightTimes = meta.flight.map((i) => times[i])
    if (onProgress) await onProgress((index + 1) / actor.clips.length)
  }
  if (!extras.length) return finish(json, bin)
  const result = new Uint8Array(size)
  result.set(bin)
  let cursor = bin.byteLength
  for (const view of extras) {
    result.set(view, cursor)
    cursor += view.byteLength
  }
  json.buffers[0].byteLength = size
  return finish(json, result)
}
