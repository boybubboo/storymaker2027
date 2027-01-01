// Load the source GLB only once. Keep the template in its bind pose, even
// when the first character is already in flight or has a different build.
import { clone } from 'three/addons/utils/SkeletonUtils.js'
import { createController } from './controller.js'
import { createPlayer } from './player.js'
import { bakeCharacter } from './export.js'

export function createRig(gltf, { ownSource = false, motionOnly = false } = {}) {
  if (gltf.parser?.json?.asset?.extras?.rootMotion !== 'separate')
    throw new TypeError('Load assets/stride.glb once with GLTFLoader to create a rig.')
  const owners = new WeakMap()
  const geometry = new Set()
  gltf.scene.traverse((n) => {
    if (n.isMesh) geometry.add(n.geometry)
  })
  // A loaded library owns its textures. A library wrapping an existing
  // GLTFLoader result borrows them. In either case, active actors and
  // target bakes get to finish before the shared assets are released.
  let closing = false,
    instances = 0,
    released = false
  function releaseSource() {
    if (!ownSource || !closing || instances !== 0 || released) return
    released = true
    const materials = new Set(),
      textures = new Set()
    gltf.scene.traverse((node) => {
      if (node.isSkinnedMesh) node.skeleton.dispose()
      if (node.isMesh)
        for (const m of Array.isArray(node.material) ? node.material : [node.material])
          materials.add(m)
    })
    for (const m of materials) {
      for (const value of Object.values(m)) if (value?.isTexture) textures.add(value)
      m.dispose()
    }
    for (const texture of textures) {
      texture.dispose()
      texture.image?.close?.()
    }
    for (const geo of geometry) geo.dispose()
  }
  function instance() {
    if (closing) throw new Error('This Stride rig has been disposed.')
    const scene = clone(gltf.scene)
    const materials = new Map()
    const copy = (m) => {
      if (!materials.has(m)) materials.set(m, m.clone())
      return materials.get(m)
    }
    scene.traverse((n) => {
      if (n.isMesh) n.material = Array.isArray(n.material) ? n.material.map(copy) : copy(n.material)
    })
    instances++
    return { scene, parser: gltf.parser, animations: gltf.animations, materials }
  }
  function release(file) {
    file.scene.removeFromParent()
    file.scene.traverse((n) => {
      if (n.isMesh && !geometry.has(n.geometry)) n.geometry.dispose()
      if (n.isSkinnedMesh) n.skeleton.dispose()
    })
    for (const m of file.materials.values()) m.dispose()
    instances--
    releaseSource()
  }
  function create(build) {
    const file = instance()
    try {
      const actor = build(file)
      owners.set(actor, file)
      return actor
    } catch (error) {
      release(file)
      throw error
    }
  }
  return {
    motionOnly,
    actor(options = {}) {
      return create((file) => createController(file, options))
    },
    player(camera, canvas, options = {}) {
      return create((file) => createPlayer(file, camera, canvas, options))
    },
    async bakeActions(options = {}) {
      if (motionOnly && !options.model)
        throw new Error('Baking a character requires the full Stride rig or a model GLB.')
      const file = instance()
      try {
        return await bakeCharacter(file, options.style, undefined, options)
      } finally {
        release(file)
      }
    },
    async bake(style, onProgress, options) {
      if (motionOnly) throw new Error('Baking a character requires the full Stride rig.')
      const file = instance()
      try {
        return await bakeCharacter(file, style, onProgress, undefined, options)
      } finally {
        release(file)
      }
    },
    dispose() {
      closing = true
      releaseSource()
    },
    remove(character) {
      const file = owners.get(character)
      if (!file) return false
      character.dispose?.()
      release(file)
      owners.delete(character)
      return true
    },
  }
}
