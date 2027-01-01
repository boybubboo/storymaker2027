import { nativeSize } from './measure.js'
import { readStyle, normalizeStyle } from './style.js'
import { bindHumanoid } from './humanoid.js'
import { footContacts } from './contact.js'
import { recording } from './recording.js'

// A host can opt into the included camera, supply commands directly, or mix
// the two. One attachment owns one skeleton and no shared renderer or clock.
export async function attach(options, load, defaults) {
  let {
    scene,
    camera,
    renderer,
    canvas = renderer?.domElement,
    rig,
    modelURL,
    manager,
    model,
    bones,
    soleHeight,
    modelUnit,
    articulation = false,
    fingers = false,
    responsive = true,
    handling,
    minStride,
    solids,
    autoTraverse = solids ? { solids } : false,
    onFootstep,
    style,
    styleURL,
    position,
    heading = 0,
    groundAt,
    distance,
    follow,
    shoulderBias,
    sprintPullback,
    gamepad = false,
    keymap,
  } = options
  if (groundAt != null && typeof groundAt !== 'function')
    throw new TypeError('groundAt must be a height function.')
  if (typeof scene?.add !== 'function') throw new TypeError('Pass your Three.js scene.')
  if (camera && !canvas) throw new TypeError('Camera control needs renderer or canvas.')
  if (onFootstep != null && typeof onFootstep !== 'function')
    throw new TypeError('onFootstep must be a function.')
  if (styleURL != null && style != null) throw new TypeError('Pass either style or styleURL.')
  if (styleURL != null) {
    const response = await fetch(styleURL)
    if (!response.ok) throw new Error('Could not load Stride style (' + response.status + ').')
    style = readStyle(await response.text())
  }
  if (typeof style === 'string') style = readStyle(style)
  if (style?.format === 'stride-style') style = readStyle(JSON.stringify(style))
  if (autoTraverse?.solids && groundAt && !autoTraverse.heightAt)
    autoTraverse = { ...autoTraverse, heightAt: groundAt }
  const settings = normalizeStyle(style ?? {}, defaults)
  const size = nativeSize(model, bones, modelUnit)
  const lib = rig ?? (await load({ modelURL, manager }))
  let owner,
    skin,
    contacts,
    alive = true
  function dispose() {
    if (!alive) return
    alive = false
    skin?.dispose()
    if (owner) lib.remove(owner)
    if (!rig) lib.dispose?.()
  }
  try {
    if (lib.motionOnly && !model)
      throw new TypeError(
        'Pass model with your loaded humanoid, or use the full Stride.js for the demo character.',
      )
    const player = camera
      ? lib.player(camera, canvas, {
          style: settings,
          size,
          distance,
          follow,
          shoulderBias,
          sprintPullback,
          gamepad,
          keymap,
          onReset: () => setPosition(position, heading, true),
          responsive,
          handling,
          minStride,
          autoTraverse,
          articulation: articulation && !model,
        })
      : null
    const actor =
      player?.actor ??
      lib.actor({
        style: settings,
        size,
        responsive,
        handling,
        minStride,
        autoTraverse,
        articulation: articulation && !model,
      })
    owner = player ?? actor
    function setPosition(p, yaw, reset) {
      const [x, y, z] = p?.isVector3 ? [p.x, p.y, p.z] : (p ?? [0, 0, 0])
      if (![x, y, z, yaw].every(Number.isFinite))
        throw new TypeError('Use a finite position [x,y,z] or Vector3, and a heading in radians.')
      if (reset) owner.reset(yaw)
      actor.position.set(x, y, z)
      actor.root.position.copy(actor.position)
      if (groundAt) actor.setGround(groundAt)
      player?.update(0)
      contacts?.reset()
      skin?.sync()
    }
    setPosition(position, heading, !!heading)
    if (model) {
      skin = bindHumanoid(actor, model, { bones, soleHeight, articulation, fingers })
      Object.defineProperty(skin.report, 'appliedScale', {
        enumerable: true,
        get: () => actor.scale * skin.report.unitScale,
      })
    }
    if (onFootstep) contacts = footContacts(actor, onFootstep, skin)
    const root = skin?.root ?? actor.root
    root.traverse((node) => {
      if (node.isSkinnedMesh) node.castShadow = node.receiveShadow = true
    })
    scene.add(root)
    return {
      actor,
      player,
      world: actor.world,
      articulation: skin?.articulation ?? actor.articulation,
      rig: lib,
      root,
      skin,
      // A scrubber for an entire take. A game can use this for a scripted
      // sequence without calling the locomotion controller on the same frame.
      recording(input) {
        if (!alive) throw new Error('Cannot sample a disposed character.')
        const params = typeof input === 'string' ? { take: input } : input
        const take = recording(actor, { origin: actor.position, heading: actor.facing, ...params })
        return {
          ...take,
          sample(t) {
            if (!alive) throw new Error('Cannot sample a disposed character.')
            const status = take.sample(t)
            skin?.sync(status)
            return status
          },
        }
      },
      perform(request) {
        if (!alive || !actor.perform(request)) return false
        skin?.sync()
        return true
      },
      get traversal() {
        return actor.traversal
      },
      get action() {
        return actor.action
      },
      update(dt, input) {
        if (!alive) return
        if (!(Number.isFinite(dt) && dt >= 0)) throw new RangeError('Pass elapsed seconds.')
        const result = player ? player.update(dt, input) : actor.step(dt, input)
        skin?.sync()
        if (dt > 0) contacts?.update()
        return result
      },
      teleport(p, yaw = actor.facing) {
        if (alive) setPosition(p, yaw, true)
      },
      setGround(fn) {
        if (!alive) return
        actor.setGround(fn)
        groundAt = fn
        player?.update(0)
        contacts?.reset()
        skin?.sync()
      },
      fadeTo(values, seconds) {
        if (!alive) return
        const target = actor.fadeTo(values, seconds)
        if (seconds === 0) {
          player?.update(0)
          skin?.sync()
        }
        return target
      },
      tune(values) {
        if (!alive) return
        const style = owner.tune(values)
        skin?.sync()
        return style
      },
      dispose,
    }
  } catch (error) {
    dispose()
    throw error
  }
}
