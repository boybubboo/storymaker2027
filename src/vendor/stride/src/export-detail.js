// Append ordinary glTF joint nodes, inverse binds and rotation tracks.
// There is no dependency on the Stride runtime in the resulting file.
import { Quaternion } from 'three'

export function packDetail(pack, json, bin, detail, scale = 1, nodes = null, meshes = null) {
  if (!detail?.enabled) return pack(json, bin)
  const chunks = [bin]
  let size = bin.byteLength
  function data(buffer, type, width, target) {
    const view =
      json.bufferViews.push({
        buffer: 0,
        byteOffset: size,
        byteLength: buffer.byteLength,
        target,
      }) - 1
    chunks.push(new Uint8Array(buffer.buffer, buffer.byteOffset, buffer.byteLength))
    size += buffer.byteLength
    return (
      json.accessors.push({
        bufferView: view,
        componentType: buffer instanceof Uint16Array ? 5123 : 5126,
        count: buffer.length / width,
        type,
      }) - 1
    )
  }
  const lookup = (bone) => {
    const i = nodes ? nodes.get(bone) : json.nodes.findIndex((n) => n.name === bone.name)
    if (i == null || i < 0) throw new Error('Missing joint ' + bone.name)
    return i
  }
  const indices = new Map()
  for (const { bone, parent } of detail.helpers) {
    const id =
      json.nodes.push({
        name: bone.name,
        translation: bone.position.toArray().map((x) => x * scale),
      }) - 1
    indices.set(bone, id)
    const object = json.nodes[lookup(parent)]
    ;(object.children ??= []).push(id)
  }
  const completed = new Set()
  for (const { mesh, used, index, weight } of detail.meshes) {
    const spec = meshes?.get(mesh) ?? { mesh: 0, primitive: 0, skin: 0 }
    const skin = json.skins[spec.skin]
    const part = json.meshes[spec.mesh].primitives[spec.primitive]
    if (
      !skin ||
      !part ||
      part.extensions?.KHR_draco_mesh_compression ||
      part.attributes.JOINTS_1 != null
    )
      throw new Error('For added joints, use an uncompressed GLB with four weights per vertex.')
    if (index.count !== json.accessors[part.attributes.POSITION].count)
      throw new Error('The skinned primitive changed size after loading.')
    if (!completed.has(skin)) {
      completed.add(skin)
      for (const h of used) skin.joints.push(indices.get(h.bone))
      if (mesh.skeleton.boneInverses.length !== skin.joints.length)
        throw new Error('Joint and inverse-bind counts differ.')
      const inv = new Float32Array(16 * skin.joints.length)
      mesh.skeleton.boneInverses.forEach((mat, i) => {
        mat.toArray(inv, i * 16)
        for (let j = 12; j <= 14; j++) inv[i * 16 + j] *= scale
      })
      skin.inverseBindMatrices = data(inv, 'MAT4', 16)
    }
    part.attributes.JOINTS_0 = data(index.array, 'VEC4', 4, 34962)
    part.attributes.WEIGHTS_0 = data(weight.array, 'VEC4', 4, 34962)
  }
  const prior = new Quaternion(),
    source = new Quaternion(),
    result = new Quaternion()
  for (const motion of json.animations) {
    const tracks = new Map()
    for (const ch of motion.channels)
      if (ch.target.path === 'rotation') tracks.set(ch.target.node, motion.samplers[ch.sampler])
    for (const { source: driver, bone, rotate } of detail.helpers) {
      const sampler = tracks.get(lookup(driver))
      if (!sampler) continue
      const input = json.accessors[sampler.output],
        view = json.bufferViews[input.bufferView]
      const from = new Float32Array(
        bin.buffer,
        bin.byteOffset + (view.byteOffset || 0) + (input.byteOffset || 0),
        input.count * 4,
      )
      const out = new Float32Array(from.length)
      for (let i = 0; i < from.length; i += 4) {
        rotate(source.fromArray(from, i), result)
        if (i && result.dot(prior) < 0) result.set(-result.x, -result.y, -result.z, -result.w)
        prior.copy(result)
        result.toArray(out, i)
      }
      const output = data(out, 'VEC4', 4)
      motion.channels.push({
        sampler:
          motion.samplers.push({ input: sampler.input, output, interpolation: 'LINEAR' }) - 1,
        target: { node: indices.get(bone), path: 'rotation' },
      })
    }
  }
  json.asset.extras.deformationJoints = detail.helpers.length
  json.buffers[0].byteLength = size
  const resultBytes = new Uint8Array(size)
  let cursor = 0
  for (const chunk of chunks) {
    resultBytes.set(chunk, cursor)
    cursor += chunk.byteLength
  }
  return pack(json, resultBytes)
}
