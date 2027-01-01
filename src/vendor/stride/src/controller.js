// Stride: one independent instance per GLTFLoader result. +Y up, +Z forward.
// Root travel and timed contacts live in animation extras; clips are in-place.
import { Quaternion, Vector3 } from 'three'
import { pathControl } from './path-control.js'
import { runningBend } from './running-bend.js'
import { hemisphere, periodicFrame, orientation, point } from './sampling.js'
import { articulate } from './articulation.js'
import { crouchLayer, crouchRate, crouchTarget, lowStrideScale } from './crouch.js'
import { sampleFlight, clearLip, cushionLanding } from './edge-flight.js'
import { actionLayer } from './actions.js'
import { exitGait } from './action-flow.js'
import { planAction, probeTraversal } from './action-plan.js'
import { traversalAssist, brakeCurve } from './assist.js'
import { rememberFrame, clearFrame } from './momentum.js'
import { handTracks, shapeHands } from './hands.js'
import { inertia } from './inertia.js'
import { attention } from './attention.js'
import { strideVariation } from './stride-variation.js'
import { expression, jointTools } from './expression.js'
import { prepareSignals, signalLayer } from './signals.js'
import { sizeRatios } from './measure.js'
import { characterStyle, gaitClock } from './character.js'
import { defaultStyle, normalizeStyle } from './style.js'
import { armSupport } from './reach.js'
import { createSolidWorld } from './solids.js'
import { groundSupport } from './ground.js'
import { exitDrive, shortDrive } from './action-pace.js'
import { legSupport } from './legs.js'
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(v, b))
const smooth = (x) => x * x * (3 - 2 * x)
const weightAt = (elapsed, span) => {
  if (span <= 0 || elapsed >= span) return 1
  const x = clamp(elapsed / span)
  return x * x * x * (10 + x * (6 * x - 15))
}
export const wrap = (x) => Math.atan2(Math.sin(x), Math.cos(x))
const flip = (s) =>
  s.startsWith('Left') ? 'Right' + s.slice(4) : s.startsWith('Right') ? 'Left' + s.slice(5) : s
const yAxis = new Vector3(0, 1, 0)
// SkeletonUtils clones retain the same source animation array. Keep only
// numerical tables and bone names in the cache, never a live skeleton.
const compiled = new WeakMap()
// Allow a second actor to pick up a motion without sharing any of the
// first actor's bones, style, contact history or mutable blend layers.
const motionState = new WeakMap()
export function createController(
  gltf,
  {
    style = defaultStyle,
    groundAt,
    articulation = false,
    responsive = false,
    handling = 1,
    minStride,
    size,
    solids,
    autoTraverse = solids ? { solids } : false,
  } = {},
) {
  const root = gltf.scene
  const path = pathControl(responsive ? handling : 0)
  const curve = runningBend()
  const clips = gltf.parser.json.animations.map((a, i) => ({
    ...a.extras,
    animation: gltf.animations[i],
    duration: gltf.animations[i].duration,
  }))
  if (clips.some((c) => !c.travel || !c.rate))
    throw new Error(
      'Use assets/stride.glb with createController. The exports are for standard animation players.',
    )
  const lookup = new Map(clips.map((c) => [c.key, c]))
  // The last loop sample duplicates the first. Exclude it from entry searches.
  const fullCycle = (key) => lookup.get(key).duration - 1 / lookup.get(key).rate
  const bones = [],
    byName = {}
  root.traverse((b) => {
    if (b.isBone) {
      bones.push(b)
      byName[b.name] = b
    }
    if (b.isSkinnedMesh) b.frustumCulled = false
  })
  root.updateMatrixWorld(true)
  const bind = new Map(bones.map((b) => [b, b.getWorldQuaternion(new Quaternion())]))
  // Capture the unscaled bind frame once. An adapter can be attached
  // after an actor has already moved or been tuned.
  const restPose = Object.fromEntries(
    bones.map((bone) => [
      bone.name,
      {
        position: bone.getWorldPosition(new Vector3()),
        rotation: bind.get(bone).clone(),
      },
    ]),
  )
  const rotate = jointTools(byName, bind)
  const life = expression(rotate)
  const intent = attention(rotate, byName, bind)
  // Pre-bake reflected tracks in bind space, so both turning directions have
  // the same planted-foot data without relying on negative mesh scaling.
  function makeTracks(clip, mirrored) {
    return clip.animation.tracks.map((track) => {
      const [name, prop] = track.name.split('.')
      const src = byName[name],
        b = byName[mirrored ? flip(name) : name]
      const vals = track.values.slice(),
        rotation = prop === 'quaternion'
      if (mirrored) {
        if (rotation) {
          const from = bind.get(src.parent) || new Quaternion(),
            to = (bind.get(b.parent) || new Quaternion()).clone().invert()
          const inv = bind.get(src).clone().invert(),
            q = new Quaternion()
          for (let k = 0; k < vals.length; k += 4) {
            q.fromArray(vals, k).premultiply(from).multiply(inv)
            q.set(q.x, -q.y, -q.z, q.w)
              .premultiply(to)
              .multiply(bind.get(b))
              .normalize()
              .toArray(vals, k)
          }
        } else for (let k = 0; k < vals.length; k += 3) vals[k] *= -1
      }
      const rest =
        clip.key === 'Idle' && rotation && /^(Spine|Neck|Head)|Shoulder$|Arm$|Hand$/.test(b.name)
      const loop = clip.kind === 'Loop' && (!rotation || hemisphere(vals))
      return { b, rotation, vals, rest, loop }
    })
  }
  const tables = compiled.get(gltf.animations)
  if (tables) {
    for (const [i, c] of clips.entries()) {
      const { tracks, ...data } = tables[i]
      Object.assign(c, data)
      c.samples = tracks.map((list) =>
        list.map(({ name, ...item }) => ({ ...item, b: byName[name] })),
      )
    }
  } else for (const c of clips) c.samples = [makeTracks(c, false), makeTracks(c, true)]
  const pos = new Vector3(),
    scratch = new Quaternion(),
    q2 = new Quaternion(),
    vec = new Vector3(),
    vec2 = new Vector3()
  const prior = new Map(bones.map((b) => [b, b.quaternion.clone()]))
  const oldRoot = new Vector3()
  let active = null,
    flight = null,
    impact = null,
    entryArmDrive = 0,
    actions,
    actionHeld = false,
    low
  let playing = false
  let current = lookup.get('Idle'),
    clock = 0,
    yaw = 0,
    side = 1,
    fade = 0,
    blend = 0.1,
    pace = 0,
    driveRate = 1,
    walkStop = 0,
    walkSpan = 0.58,
    longPlant = false,
    requestedJump = false,
    jumpHeld = false,
    outgoing = null,
    turnRate = 0,
    redirect = 0,
    leanRate = 0,
    leanSpeed = 0,
    runIntent = false
  const past = new Vector3(),
    future = new Vector3(),
    delta = new Vector3()
  function frame(c, t) {
    return clamp(t * (c.rate || 24), 0, c.travel.length - 1)
  }
  const pivotFrame = new Quaternion()
  function sample(c, t, mirror = 1, mix = 1, angle = 0, plant = longPlant) {
    const offset = angle ? pivotFrame.setFromAxisAngle(yAxis, angle) : null
    const f = frame(c, t),
      i = Math.floor(f),
      j = Math.min(i + 1, c.travel.length - 1),
      a = f - i
    if (c.signals) signals.sample(c, i, j, a, mirror, mix, angle)
    const curve = periodicFrame(c, i, j, a)
    if (c.pose) legs.layer(c, i, j, a, mirror, mix, offset, plant, curve)
    if (c.signals && character.arms) protectArms.layer(c, i, j, a, mirror, mix)
    tracks(c, i, j, a, mirror, mix, offset, curve)
  }
  function tracks(c, i, j, a, mirror, mix, offset, curve) {
    for (const { b, rotation, vals, rest, loop } of c.samples[mirror === 1 ? 0 : 1]) {
      if (rotation) {
        if (curve && loop) orientation(scratch, vals, curve)
        else scratch.fromArray(vals, i * 4).slerp(q2.fromArray(vals, j * 4), a)
        // Scale the breath and glance of the loop against its shared
        // boundary pose. This also works in the independent GLB export.
        if (rest && character.style.expression)
          scratch.slerp(q2.fromArray(vals, 0), -0.62 * character.style.expression)
        if (offset && b === byName.Hips) scratch.premultiply(offset)
        if (mix < 1) b.quaternion.copy(prior.get(b)).slerp(scratch, mix)
        else b.quaternion.copy(scratch)
      } else {
        if (curve && loop) point(vec, vals, 0, 3, curve)
        else vec.fromArray(vals, i * 3).lerp(vec2.fromArray(vals, j * 3), a)
        if (offset) vec.applyQuaternion(offset)
        if (mix < 1) b.position.copy(oldRoot).lerp(vec, mix)
        else b.position.copy(vec)
      }
    }
  }
  function at(c, t, target, sign = 1) {
    const f = frame(c, t),
      i = Math.floor(f),
      j = Math.min(i + 1, c.travel.length - 1),
      a = f - i,
      p = c.travel[i],
      q = c.travel[j]
    return target.set(sign * (p[0] + (q[0] - p[0]) * a), 0, p[1] + (q[1] - p[1]) * a)
  }
  function setRoot() {
    root.position.copy(pos)
    root.quaternion.setFromAxisAngle(yAxis, yaw + path.turn)
  }
  function remember() {
    for (const b of bones) prior.get(b).copy(b.quaternion)
    oldRoot.copy(byName.Hips.position)
  }

  function change(key, start = 0, mirror = 1, duration = 0.14, pivot = 0) {
    // Preserve the entire outgoing blend as a moving source. Old layers
    // continue to sample the gait and travel until their own weight reaches
    // zero, even after a second interruption.
    outgoing =
      duration > 0
        ? {
            clip: current,
            longPlant,
            fromRest: current.key === 'Idle',
            clock,
            side,
            outgoing,
            fade,
            blend,
            delta: new Vector3(),
            angle: 0,
            release: path.release(current, yaw, side, headingAt(current, clock, side)),
            age: 0,
            run: runIntent,
          }
        : null
    if (pivot) {
      // Transfer the turn into the world heading. Keep every retiring layer
      // in its old coordinate frame until its remaining weight goes to zero.
      yaw += pivot
      for (let o = outgoing; o; o = o.outgoing) o.angle -= pivot
    }
    // A heel already reaching forward can stay there through idle.
    // Keep this choice on the outgoing layer too, so a restart cannot
    // bring back the little adjusting step on a single frame.
    longPlant =
      responsive &&
      key === 'Settle' &&
      start <= 0.14 &&
      (current.key === 'Walk' || current.key === 'Start')
    current = lookup.get(key)
    clock = start
    side = mirror
    fade = 0
    blend = duration
  }
  if (autoTraverse?.solids)
    autoTraverse = createSolidWorld(autoTraverse.solids, { heightAt: groundAt, ...autoTraverse })
  const assistance = autoTraverse ? traversalAssist(autoTraverse) : null
  const previousSupport = new Vector3()
  let offer = null
  function reset(angle = 0) {
    assistance?.reset()
    offer = null
    if (initialized) clearFrame(api)
    low?.set()
    active = flight = impact = null
    actionHeld = false
    playing = false
    yaw = angle
    ground?.reset()
    legs.reset()
    life.reset()
    redirect = 0
    response.reset()
    variation.clear()
    intent.reset()
    path.reset()
    curve.reset()
    look = bank = lookGoal = bankGoal = braking = 0
    pos.set(0, 0, 0)
    pace = turnRate = leanRate = leanSpeed = 0
    requestedJump = jumpHeld = false
    driveRate = 1
    walkStop = 0
    change('Idle', 0, 1, 0)
    sample(current, 0)
    setRoot()
    finishPose(0, false, false)
    onGround(0)
    // A style can solve the idle feet above, while we are still at zero.
    // The caller sets its spawn after reset. The first live sample must
    // establish contact there, never drag that original patch of floor.
    legs.reset()
  }
  function seek(key, t, cycle = 0, { crouch = false, sequence = false } = {}) {
    clearFrame(api)
    assistance?.reset()
    offer = null
    low?.set()
    active = flight = impact = null
    actionHeld = false
    playing = false
    ground?.reset()
    legs.reset()
    life.reset()
    redirect = 0
    response.reset()
    variation.clear()
    intent.reset()
    path.reset()
    curve.reset()
    look = bank = lookGoal = bankGoal = braking = 0
    change(key, clamp(t, 0, lookup.get(key).duration), 1, 0)
    yaw = pace = turnRate = leanRate = leanSpeed = 0
    requestedJump = jumpHeld = false
    driveRate = 1
    walkStop = 0
    sample(current, clock)
    at(current, clock, pos)
    if (cycle) pos.addScaledVector(at(current, current.duration, future), cycle)
    if (crouchTarget(crouch)) {
      low ??= crouchLayer(api)
      low.set(crouchTarget(crouch))
    }
    pos.multiplyScalar(character.distance * lowStrideScale(low?.level ?? 0))
    setRoot()
    finishPose(0, false, false)
    if (sequence)
      variation.review(
        current.key,
        clock / current.duration,
        cycle,
        1 + 0.51 * character.style.expression,
      )
    onGround(0)
    applyLow()
  }

  function headingAt(c, t, sign) {
    if (c.kind !== 'Turn') return 0
    const f = frame(c, t),
      i = Math.floor(f),
      h = c.heading
    return sign * (h[i] + ((h[i + 1] ?? h[i]) - h[i]) * (f - i))
  }
  function facing() {
    let direction = headingAt(current, clock, side),
      angle = direction
    let amount = 1 - weightAt(fade, blend)
    for (let o = outgoing; o && amount > 0; o = o.outgoing) {
      const next = o.angle + headingAt(o.clip, o.clock, o.side)
      angle += amount * wrap(next - direction)
      direction = next
      amount *= 1 - weightAt(o.fade, o.blend)
    }
    return yaw + angle + path.turn
  }
  // Match where the hands and feet are in space and where they are going.
  // A bent knee during push-off looks very similar to a bent knee at impact
  // in angle space. Motion and heel height distinguish the two.
  const parts = [
    'Hips',
    'Head',
    'LeftFoot',
    'RightFoot',
    'LeftToeBase',
    'RightToeBase',
    'LeftLeg',
    'RightLeg',
    'LeftHand',
    'RightHand',
    'LeftForeArm',
    'RightForeArm',
  ]
  const weights = [3, 1.25, 3, 3, 2, 2, 1.25, 1.25, 0.45, 0.45, 0.35, 0.35]
  const stride = parts.length * 3
  const legs = legSupport(root, byName, gltf.parser.json.asset.extras.soleMarkers, parts)
  const variation = strideVariation(rotate, legs, byName.Hips)
  function makeSupport(fn) {
    if (fn == null) return null
    if (typeof fn !== 'function') throw new TypeError('groundAt must be a height function.')
    const terrain = autoTraverse?.support
      ? (x, z, y) => autoTraverse.support(x, z, y, character.scale)
      : fn
    return groundSupport(root, byName, legs, terrain, fn.treads)
  }
  let ground = makeSupport(groundAt)
  function onGround(dt) {
    if (flight) {
      byName.Hips.position.y += flight.pose.hip / root.scale.x
      root.updateMatrixWorld(true)
      clearLip(flight, legs)
    } else ground?.apply(dt, pos, current, clock, facing(), pace, character.distance)
  }
  // Keep the phase and weight of each contributing walk. A cut, turn
  // or stop may still have one foot in the previous cycle.
  function applyLow() {
    if (!low?.level) return
    if (active) {
      low.apply(0, 0)
      return
    }
    let best = 0,
      phase = 0,
      remaining = 1
    const include = (c, t, sign, w) => {
      const u = t / c.duration
      let alpha = 0,
        at = 0
      if (c.key === 'Walk') {
        alpha = 1
        at = u
      } else if (c.key === 'Start') {
        alpha = smooth(clamp((u - 0.432) / 0.492))
        at = (t - c.duration) / 1.33333
      } else if (c.key === 'Accelerate') {
        // The first two heel strikes stay in opposition until the
        // accelerating step takes the full load. Keep the moving arms.
        alpha = 1 - smooth(clamp((t - 0.341) / 0.471))
        at = t / 1.25
      } else if (c.key === 'Settle') {
        alpha = 1 - smooth(clamp((t - 0.15) / 0.467))
        at = t / 1.33333
      } else if (c.exit === 'Walk' || c.key === 'Decelerate') {
        const tail = 1 - smooth(clamp((c.duration - t) / 0.506))
        const head = c.kind === 'Turn' ? 1 - smooth(clamp(t / 0.453)) : 0
        alpha = tail + head
        at = tail > head ? (c.kind === 'Turn' ? 0.5 : 0) + (t - c.duration) / 1.33333 : t / 1.33333
      }
      if (!alpha) return
      const weight = w * alpha
      const x = at + (sign < 0 ? 0.5 : 0)
      if (!best) phase = x
      else if (weight > 0) phase += ((x - phase - Math.round(x - phase)) * weight) / (best + weight)
      best += weight
    }
    const w = outgoing ? weightAt(fade, blend) : 1
    include(current, clock, side, w)
    remaining -= w
    for (let o = outgoing; o && remaining > 1e-6; o = o.outgoing) {
      const f = o.outgoing ? weightAt(o.fade, o.blend) : 1
      include(o.clip, o.clock, o.side, remaining * f)
      remaining *= 1 - f
    }
    low.apply(clamp(best), phase - Math.floor(phase))
  }
  function setGround(fn) {
    const next = makeSupport(fn)
    low?.restore()
    ground?.reset()
    ground = next
    groundAt = fn
    if (active || flight) {
      applyLow()
      return
    }
    root.position.copy(pos)
    onGround(0)
    applyLow()
    root.updateMatrixWorld(true)
  }
  const signals = signalLayer(legs.pair)
  const detail = articulation ? articulate(root, byName) : null
  const ratios = sizeRatios(size, restPose)
  const character = characterStyle(
    root,
    byName,
    bind,
    rotate,
    legs.pair,
    signals.values,
    ratios.stride,
    minStride,
  )
  const protectArms = armSupport(root, byName, rotate, lookup, character, tracks)
  const response = inertia(root, byName, rotate, protectArms)
  const inverse = new Quaternion()
  // Keep pose matching in the original metric space, independent of height.
  function readFeatures(dest, at) {
    root.updateMatrixWorld(true)
    inverse.copy(root.quaternion).invert()
    for (const name of parts) {
      vec
        .setFromMatrixPosition(byName[name].matrixWorld)
        .sub(root.position)
        .multiplyScalar(1 / root.scale.x)
        .applyQuaternion(inverse)
        .toArray(dest, at)
      at += 3
    }
  }
  if (!tables)
    for (const c of clips) {
      const n = c.travel.length
      const normal = new Float32Array(n * stride),
        reflected = new Float32Array(n * stride)
      for (let i = 0; i < n; i++) {
        sample(c, i / c.rate)
        readFeatures(normal, i * stride)
        legs.record(c, i)
        for (let j = 0; j < parts.length; j++) {
          const a = i * stride + 3 * j,
            b = i * stride + 3 * (j < 2 ? j : j ^ 1)
          reflected[a] = -normal[b]
          reflected[a + 1] = normal[b + 1]
          reflected[a + 2] = normal[b + 2]
        }
      }
      c.pose = [normal, reflected]
    }
  if (!tables) {
    prepareSignals(clips, parts)
    compiled.set(
      gltf.animations,
      clips.map(({ samples, pose, clearance, pressure, signals }) => ({
        pose,
        clearance,
        pressure,
        signals,
        tracks: samples.map((list) => list.map(({ b, ...item }) => ({ ...item, name: b.name }))),
      })),
    )
  }
  const here = new Float32Array(stride),
    soon = new Float32Array(stride)
  function nextIndex(c, i) {
    const n = c.travel.length - 1
    return c.kind === 'Loop' ? i % n : Math.min(i, n)
  }
  function predictedHeading(lead) {
    const forecast = path.projection(current, yaw, side, lead, headingAt(current, clock, side))
    return (
      headingAt(current, clock + forecast * rate(current, clock, runIntent), side) *
      weightAt(fade + forecast, blend)
    )
  }
  function match(key, last, duration, first = 0, mirror = 0, reflected = key) {
    const front = lookup.get(key)
    const lead = Math.min(0.105, duration * 0.46)
    // Project a short way through the planted turn, then search the new
    // clip in that local basis. This lets a release stop on the current
    // foot without rotating the player back to their pre-turn heading.
    const predicted = predictedHeading(lead)
    const pivot = path.plant(current, front, yaw, predicted)
    function rotatedAdd(dest, src, index, angle, amount) {
      const cs = Math.cos(angle),
        sn = Math.sin(angle)
      for (let k = 0; k < stride; k += 3) {
        const x = src[index + k],
          z = src[index + k + 2]
        dest[k] += amount * (cs * x + sn * z)
        dest[k + 1] += amount * src[index + k + 1]
        dest[k + 2] += amount * (cs * z - sn * x)
      }
    }
    // Use the same neutral skeleton for both sides of the search. Posing
    // a longer arm or clearing a wider belt must not move the entry point
    // of a turn by a tick. Preserve fractional phase and interrupted fades.
    here.fill(0)
    soon.fill(0)
    let layer = { clip: current, clock, side, fade, blend, outgoing, run: runIntent }
    let total = 1,
      futureTotal = 1
    while (layer && (total > 0.0001 || futureTotal > 0.0001)) {
      const src = layer.clip
      const pose = src.pose[layer.side < 0 ? 1 : 0]
      const angle = (layer.angle || 0) - pivot
      const f = frame(src, layer.clock)
      const i = Math.floor(f)
      const mix = f - i
      const now = layer.outgoing ? weightAt(layer.fade, layer.blend) : 1
      rotatedAdd(here, pose, i * stride, angle, total * now * (1 - mix))
      if (mix) rotatedAdd(here, pose, (i + 1) * stride, angle, total * now * mix)
      const w = layer.outgoing ? weightAt(layer.fade + lead, layer.blend) : 1
      const index = nextIndex(
        src,
        Math.round(src.rate * (layer.clock + lead * rate(src, layer.clock, layer.run))),
      )
      rotatedAdd(soon, pose, index * stride, angle, futureTotal * w)
      total *= 1 - now
      futureTotal *= 1 - w
      layer = layer.outgoing
    }
    let best = Infinity,
      entry = 0,
      sign = 1
    for (const s of mirror ? [mirror] : [1, -1]) {
      // Mirroring an inside plant also mirrors its turn. For paired
      // entries, search the other plant with the same desired heading.
      const c = s < 0 ? lookup.get(reflected) : front
      const limit = Math.min(c.travel.length - 1, Math.round(last * c.rate))
      const table = c.pose[s < 0 ? 1 : 0]
      for (let i = Math.round(first * c.rate); i <= limit; i++) {
        const next = nextIndex(c, i + Math.round(lead * c.rate * rate(c, i / c.rate, runIntent)))
        let score = 0
        for (let j = 0; j < parts.length; j++) {
          let dist = 0
          for (let d = 0; d < 3; d++) {
            const k = j * 3 + d
            const now = table[i * stride + k] - here[k]
            const later = table[next * stride + k] - soon[k]
            dist +=
              (d === 1 && j >= 2 && j <= 5 ? 1.8 : 1) *
              (now * now + 0.76 * later * later + 0.34 * (now - later) ** 2)
          }
          score += dist * weights[j]
          if (score > best) break
        }
        if (score > best) continue
        const speed =
          ((c.travel[Math.min(i + 2, c.travel.length - 1)][1] - c.travel[Math.max(i - 2, 0)][1]) *
            c.rate) /
          (Math.min(i + 2, c.travel.length - 1) - Math.max(i - 2, 0))
        score += 0.052 * (speed - pace) ** 2
        if (c.kind !== 'Loop') score += 0.028 * (i / c.rate) ** 2
        if (key === 'Run' && (current.key === 'Brake' || current.key === 'Decelerate')) {
          const phase = (i / c.rate) % (c.duration * 0.5)
          if (clock > 0.27 && clock < 0.47) score += 0.84 * Math.min(1, 9 * phase)
        }
        // As the feet come together in a stop, both reflected starts
        // can be equally good. Keep the planted side on a near tie.
        if ((key === 'Launch' || key === 'Start') && s !== side) score *= 1.01
        if (score < best) {
          best = score
          entry = i / c.rate
          sign = s
        }
      }
    }
    // If an input reverses before its first crossfade is visible, carry the
    // original clock straight through the aborted action.
    if (outgoing?.clip === front && fade < 0.14 && !mirror && front.kind === 'Loop') {
      entry = outgoing.clock
      sign = outgoing.side
      duration = 0.18
    }
    if (
      responsive &&
      current.kind === 'Turn' &&
      current.entry !== 'Idle' &&
      key === 'Walk' &&
      current.exit !== 'Walk'
    ) {
      // A pivot and a walking heel can occupy the same local position
      // while moving at very different speeds. Aim the next strike just
      // beyond the fade, when the hips have cleared the pivot. Preserve
      // the side, as well as choices already in the first half of swing.
      duration = Math.min(duration, 0.267)
      const step = front.duration * 0.5
      const phase = entry % step
      if (phase > step * 0.5) entry += step - duration * 1.22 - phase
    }
    change(sign < 0 ? reflected : key, entry, sign, duration, pivot)
  }
  // Some clips start on the right heel and end on the opposite heel.
  // Keep the reflection through the exit instead of switching stance legs.
  const exits = {
    Start: 'Walk',
    Launch: 'Run',
    Boost: 'Sprint',
    Ease: 'Run',
    Bound: 'Sprint',
    Halt: 'Idle',
    Accelerate: 'Run',
    Decelerate: 'Walk',
    Brake: 'Idle',
    Settle: 'Idle',
    Cut: 'Run',
    Reverse: 'Run',
    Hop: 'Walk',
    Leap: 'Run',
    Jump: 'Idle',
  }
  for (const c of clips) if (c.kind === 'Turn' && c.exit) exits[c.key] = c.exit
  function finish() {
    const turning = current.kind === 'Turn'
    const next = exits[current.key]
    if (turning) yaw += side * current.heading.at(-1)
    // Both clips share this exact boundary pose. An interruption may have
    // entered late enough that an older layer is still fading. Preserve it.
    clock = turning || current.key === 'Launch' ? lookup.get(next).duration * 0.5 : 0
    current = lookup.get(next)
    if (turning) {
      sample(current, clock, side)
      setRoot()
    }
  }

  const sprintMoves = new Set(['Sprint', 'Boost', 'Halt', 'Ease'])
  // A landing is already a braking step. Continue bending on the
  // first free stride rather than taking a second preparation step.
  const directionThreshold = 1.11
  // During terminal swing the next heel is committed. Use its contact
  // for both the braking distance and the choice of reflected clip.
  const catchHeel = 0.455
  const cornerThreshold = () => directionThreshold + 1.05 * smooth(clamp(redirect / 0.18))
  const sharpTurn = Math.PI * 0.625
  const turnLimit = Math.PI * 0.903
  function plantedSide() {
    // A stop can leave a different boot forward than the nominal
    // idle pose. Step through with the trailing foot in that case.
    root.updateMatrixWorld(true)
    const a = byName.LeftFoot.matrixWorld.elements,
      b = byName.RightFoot.matrixWorld.elements
    const difference = (a[14] - b[14]) * Math.cos(yaw) + (a[12] - b[12]) * Math.sin(yaw)
    return side * difference < -0.065 * character.scale ? -side : side
  }

  function startCorner(run, turn) {
    const reverse = Math.abs(turn) >= 2.28
    const key = run ? (reverse ? 'PushBack' : 'PushOff') : reverse ? 'StepBack' : 'StepOut'
    const sign = turn < 0 ? 1 : -1
    if (current.key === 'Idle') change(key, 0, sign, sign === side ? 0.111 : 0.186)
    else match(key, 0.05, 0.25, 0, sign)
  }

  const changeRate = (style) => 1 + 0.245 * style.response - 0.09 * style.weight
  function corner(turn) {
    const fast = current.key === 'Sprint'
    const walk = current.key === 'Walk'
    const prefix = walk ? 'Walk' : fast ? 'Sprint' : ''
    const half = current.duration * 0.5
    const phase = clock % half
    const sign = clock < half ? side : -side
    const reverse = Math.abs(turn) >= turnLimit
    const inside = turn * sign < 0
    const sharp = Math.abs(turn) > sharpTurn
    // Starting deep in a sharp walk turn can put the peak heading
    // change inside the crossfade. Allow a little more of the planted
    // entry even at normal pace, then increase that lead with cadence.
    const drive = character.tempo(current, clock) * changeRate(character.style)
    const early = walk && sharp ? smooth(clamp((drive - 1.015) / 0.16)) : 0
    const walkEntry = reverse ? 0.19 : sharp ? 0.249 - 0.064 * early : 0.284
    const name =
      prefix + (reverse ? 'Reverse' : sharp ? (inside ? 'Hook' : 'Sweep') : inside ? 'Cut' : 'Arc')
    // Both quarter turns are available from either support leg. Wait
    // through the last part of flight so the new action has ground to push on.
    if (
      half - phase <
      (responsive ? (walk ? 0.076 : fast ? 0.067 : 0.072) : walk ? 0.208 : fast ? 0.157 : 0.161)
    )
      return
    if (phase < (walk ? 0.179 : fast ? 0.069 : 0.087))
      change(name, phase, sign, walk ? 0.173 : fast ? 0.122 : 0.135)
    else
      match(
        name,
        walk ? walkEntry : fast ? 0.087 : reverse ? 0.101 : 0.126,
        walk ? 0.288 : fast ? 0.162 : 0.198,
        0,
        sign,
      )
  }

  // On a gait change, commit the incoming foot before decelerating.
  // A sprint has enough momentum to cross a lane while easing to a run.
  function brakeTurn(k, angle) {
    return responsive && (k === 'Sprint' || (angle > turnLimit - 0.13 && k === 'Run'))
  }

  // A new direction may arrive just after the sprint key is released.
  // Search the inside and outside plants against the moving pose.
  function catchTurn(turn) {
    const sharp = Math.abs(turn) > sharpTurn,
      reverse = Math.abs(turn) >= turnLimit
    const loaded = current.kind === 'Turn'
    const walk = loaded ? current.exit === 'Walk' : pace < 2.66
    const fast = loaded ? current.exit === 'Sprint' : pace > 5.8
    const prefix = walk ? 'Walk' : fast ? 'Sprint' : ''
    const inside = prefix + (sharp ? 'Hook' : 'Cut')
    const outside = prefix + (sharp ? 'Sweep' : 'Arc')
    const key = reverse ? prefix + 'Reverse' : turn < 0 ? inside : outside
    const other = reverse ? key : turn < 0 ? outside : inside
    const duration = walk ? 0.289 : fast ? 0.198 : 0.226
    const entry = walk ? 0.166 : fast ? 0.102 : 0.117
    const seconds = loaded
      ? walk
        ? 0.321
        : fast
          ? 0.248
          : 0.263
      : current.kind === 'Air'
        ? 0.264
        : duration
    const mirrored =
      loaded && reverse && (clock < 0.49 * current.duration || current.exit === 'Run')
        ? -Math.sign(turn)
        : 0
    match(key, entry, seconds, 0, mirrored, other)
  }

  function decide(moving, run, turn, sprint) {
    const key = current.key
    if (current.kind === 'Air') {
      // The flight belongs to the jump. After impact a release can settle
      // on the landing foot instead of driving another full running step.
      const landingTurn =
        responsive &&
        moving &&
        (key === 'Bound' || key === 'Leap') &&
        Math.abs(turn) > 1.23 &&
        !requestedJump
      if (
        clock > current.flight[1] / current.rate + (landingTurn ? 0.052 : 0.102) &&
        clock < current.duration - 0.035
      ) {
        if (landingTurn) catchTurn(turn)
        else if (key === 'Bound' && !moving) match('Halt', 0.34, 0.239)
        else if (key === 'Bound' && (!sprint || Math.abs(turn) > 1.23)) match('Ease', 0.31, 0.2)
        else if (key === 'Leap' && !moving) match('Brake', 0.395, 0.263)
        else if (key === 'Leap' && !run) match('Decelerate', 0.335, 0.239)
        else if (key === 'Hop' && !moving) match('Settle', 0.44, 0.224)
        else if (responsive && key === 'Hop' && (run || requestedJump || Math.abs(turn) > 0.42)) {
          if (run && !requestedJump) match('Accelerate', 0.46, 0.303)
          else match('Walk', fullCycle('Walk'), 0.247)
        } else if (responsive && key === 'Leap' && (requestedJump || Math.abs(turn) > 0.62))
          match('Run', fullCycle('Run'), 0.217)
        else if (responsive && key === 'Jump' && requestedJump && !moving)
          match('Idle', 0.26, 0.185)
        else if (key === 'Jump' && moving && run) change('Launch', 0.027, side, 0.282)
        else if (key === 'Jump' && moving) change('Start', 0.243, side, 0.245)
      }
      return
    }
    if (current.kind === 'Turn') {
      const remaining = current.duration - clock
      const difference = Math.abs(wrap(turn - current.heading.at(-1) * side))
      if (remaining < 0.055) return
      if (requestedJump) {
        // Let a newly planted turn face the requested jump before push-off.
        if (
          responsive &&
          moving &&
          remaining > 0.175 &&
          Math.abs(wrap(turn + yaw - facing())) > 0.57 &&
          difference < 0.8
        )
          return
        if (pace > 5.35) match('Bound', 0.074, 0.19)
        else if (pace > 2.45) match('Leap', 0.075, 0.229)
        else if (pace > 0.74 || moving) match('Hop', 0.195, 0.26)
        else match('Jump', 0.102, 0.274)
        requestedJump = false
        return
      }
      const fast = current.exit === 'Sprint'
      const walk = current.exit === 'Walk'
      if (moving && difference < 0.935) {
        // Keep the loaded foot through the apex. Honour a changed gait
        // on the way out, as soon as an appropriate transfer is available.
        if (walk === !run && (!fast || sprint)) return
        if (clock < current.duration * 0.51 && current.entry !== 'Idle') return
        if (walk && run && pace < 0.65) return
      }
      // A second decisive turn can take over at the loaded foot.
      // Keep a single outgoing arc, even during rapid alternation.
      if (
        moving &&
        path.amount > 0.5 &&
        difference > 0.935 &&
        current.entry !== 'Idle' &&
        walk === !run &&
        (!fast || sprint) &&
        outgoing?.clip.kind !== 'Turn'
      ) {
        const error = wrap(turn - predictedHeading(0.105))
        if (Math.abs(error) > (walk ? 0.916 : 1.025)) {
          catchTurn(error)
          return
        }
      }
      const duration = Math.abs(current.heading.at(-1)) > 2 ? 0.297 : 0.241
      if (!moving && current.entry === 'Idle' && clock < 0.27) {
        match('Idle', 0.19, 0.26)
      } else if (!moving) {
        if (fast && pace > 5.45) match('Halt', 0.412, 0.212)
        else if (pace > 1.85) match('Brake', 0.6, duration)
        else match('Settle', 0.61, walk ? 0.306 : duration)
      } else if (fast && pace > 5.05) match('Ease', 0.345, 0.217)
      else if (!run) {
        if (pace > 2.28) match('Decelerate', 0.42, duration)
        else match('Walk', fullCycle('Walk'), duration)
      } else if (pace > 2.89) match('Run', fullCycle('Run'), Math.max(0.281, duration))
      else if (pace > 1.4) match('Accelerate', 0.81, duration, 0.17)
      else match('Launch', 0.41, duration, 0.08)
      return
    }
    if (requestedJump) {
      if (
        responsive &&
        moving &&
        (key === 'Idle' || key === 'Start' || (key === 'Launch' && pace < 1.28))
      ) {
        if (Math.abs(turn) > directionThreshold) {
          startCorner(run, turn)
          return
        }
        // A direction pressed together with jump means a short forward
        // jump. No run-up means there is no momentum for a full leap.
        match('Hop', 0.159, 0.234, 0.05)
      } else if (key === 'Sprint') {
        // Push from the actual support leg. Wait during flight so a
        // jump cannot start with the take-off foot above the ground.
        const half = current.duration * 0.5
        const phase = clock % half
        if (phase > 0.045) return
        change('Bound', phase * 0.67, clock < half ? side : -side, 0.099)
      } else if (key === 'Boost' || key === 'Ease') {
        // While changing gears, the next support foot is already known.
        // Jump from that foot rather than pulling a swinging leg down.
        const support = key === 'Boost' ? 30 / 96 : 28 / 96
        const step = clock >= support ? clock - support : clock
        if (step > 0.075) return
        if (pace > 5.05) match('Bound', 0.061, 0.139)
        else match('Leap', 0.089, 0.158)
      } else if (key === 'Halt' && pace > 5.05) {
        if (clock > 0.079 && clock < 0.289) return
        match('Bound', 0.061, 0.132)
      } else if (key === 'Launch' && moving) {
        if (clock < 0.353) return
        if (clock > 0.505 && clock < 0.793) return
        match('Leap', Math.min(0.099, Math.max(0.0, clock - 0.365)), 0.206)
      } else if (key === 'Run') {
        // Queue at most part of a step for the push-off leg.
        const half = current.duration * 0.5
        if (clock % half > 0.1) return
        match('Leap', responsive ? 0.048 : 0.093, responsive ? 0.172 : 0.179)
      } else if (key === 'Walk' || pace > 0.76 || (moving && pace > 0.45)) {
        if (key === 'Walk' && clock % (current.duration * 0.5) > 0.34) return
        if (pace > 2.4) match('Leap', 0.1, 0.202)
        else match('Hop', 0.27, 0.205)
      } else if (key === 'Idle' && !outgoing) change('Jump', 0, side, 0.078)
      else match('Jump', 0.12, 0.261)
      requestedJump = false
      return
    }
    // Fast entries alternate stance legs every 27 samples. Use the matched
    // step while it can still brake. A late request lands on the next leg.
    const angle = Math.abs(turn)
    if (moving && angle > cornerThreshold() && outgoing?.clip.kind !== 'Turn') {
      if (
        key === 'Idle' ||
        (responsive && run && key === 'Walk' && angle > 2.29) ||
        ((key === 'Settle' || key === 'Brake' || key === 'Halt') && pace < 0.51) ||
        ((key === 'Start' || key === 'Launch') && clock < 0.175 && !outgoing?.outgoing)
      ) {
        startCorner(run, turn)
        return
      }
      if (
        (key === 'Run' && run) ||
        (key === 'Walk' && !run) ||
        (key === 'Sprint' && sprint) ||
        brakeTurn(key, angle)
      ) {
        corner(turn)
        return
      }
      if (
        responsive &&
        (((key === 'Ease' || key === 'Boost' || key === 'Halt') && pace > 3.85) ||
          ((key === 'Launch' ||
            key === 'Accelerate' ||
            key === 'Decelerate' ||
            key === 'Brake' ||
            key === 'Halt') &&
            (angle > sharpTurn || key === 'Brake') &&
            pace > 0.63))
      ) {
        if (run && pace < 1.96 && angle > 2.29) startCorner(run, turn)
        else catchTurn(turn)
        return
      }
    }
    if (key === 'Sprint') {
      if (moving && sprint && angle <= directionThreshold) return
      const half = current.duration / 2
      const phase = clock % half
      // The stop can still load the current foot through sample 12.
      // After that, its heel is unloading and the next step must catch
      // the body. Changing pace uses a shorter entry into Ease.
      if (phase > (responsive ? (moving ? 0.178 : 0.205) : moving ? 0.107 : 0.125)) return
      if (!moving) match('Halt', 0.184, 0.168)
      else match('Ease', 0.185, 0.153)
      return
    }
    if (
      path.amount > 0.5 &&
      sprint &&
      moving &&
      outgoing?.clip.kind === 'Turn' &&
      (key === 'Ease' || key === 'Run') &&
      fade < blend * 0.72
    )
      return
    if (key === 'Boost' || key === 'Ease') {
      if (!moving) {
        if (pace > 4.8) match('Halt', 0.424, 0.222)
        else match('Brake', 0.24, 0.228)
      } else if (key === 'Boost' && (!sprint || angle > 1.23)) {
        if (pace < 4.43) match('Run', fullCycle('Run'), 0.185)
        else match('Ease', 0.5, 0.19)
      } else if (key === 'Ease') {
        if (sprint && angle < 1.04) {
          if (pace > 6.32) match('Sprint', fullCycle('Sprint'), 0.172)
          else match('Boost', 0.524, 0.205, 0.035)
        } else if (angle > 1.23 && run && pace < 5.16) {
          match('Run', fullCycle('Run'), 0.202)
        } else if (!run && pace < 4.36) match('Decelerate', 0.23, 0.192)
      }
      return
    }
    if (key === 'Halt' && moving && pace > 4.35) {
      if (!sprint || angle > 1.23) match('Ease', 0.54, 0.211)
      else if (pace > 6.2) match('Sprint', fullCycle('Sprint'), 0.183)
      else match('Boost', 0.56, 0.226)
      return
    }
    if (key === 'Run' && moving && sprint && angle < 1.04) {
      const half = current.duration * 0.5
      const phase = clock % half
      if (half - phase > 0.129) match('Boost', 0.292, 0.144)
      return
    }
    if ((key === 'Walk' || key === 'Run') && (!moving || (key === 'Run') !== !!run)) {
      const half = current.duration * 0.5
      const phase = clock % half
      // If the next heel is less than a tenth of a second away, land it
      // before transferring weight to a braking or acceleration stride.
      if (half - phase < (responsive ? 0.062 : key === 'Run' ? 0.164 : 0.112)) return
    }
    if (!moving && responsive && (key === 'Start' || key === 'Launch')) {
      // After the toe comes through, land the lifted shoe. Before
      // that, catch a tap in the matching tail of the settling step.
      if (key === 'Start' && clock >= 0.658) {
        if (clock < 0.689) match('Settle', 0.397, 0.201, 0.238, -side)
        else change('Settle', 0, side, 0.27)
        return
      }
      if ((key === 'Start' && clock < 0.573) || (key === 'Launch' && clock < 0.173))
        change('Idle', 0, side, key === 'Launch' ? 0.246 : 0.211)
      else if (key === 'Start' || clock < 0.448)
        match(
          'Settle',
          0.644,
          key === 'Launch' ? 0.288 : 0.239,
          clamp(0.481 - pace * 0.183, 0.087, 0.39),
        )
      else match('Brake', 0.574, 0.248, clamp(0.778 - pace * 0.167, 0.015, 0.413))
      return
    }
    if (!moving) {
      if (key === 'Run') match('Brake', 0.205, 0.204)
      else if (key === 'Walk') {
        if (responsive) {
          const half = current.duration * 0.5,
            phase = clock % half
          const foot = clock < half ? side : -side
          if (phase < catchHeel) match('Settle', 0.416, 0.225, 0, foot)
          else change('Settle', 0, -foot, 0.242)
        } else match('Settle', 0.49, 0.225)
      } else if (key === 'Start' && clock < 0.59) change('Idle', 0, side, 0.19)
      else if (key === 'Launch') {
        if (clock < 0.129) change('Idle', 0, side, 0.218)
        else if (clock < 0.44) match('Settle', 0.465, 0.26)
        else match('Brake', 0.48, 0.25)
      } else if (key === 'Start' || key === 'Accelerate' || key === 'Decelerate') {
        if (pace > 1.7) match('Brake', 0.6, 0.225)
        else match('Settle', 0.56, 0.24)
      }
      return
    }
    if (key === 'Idle') {
      if (run)
        change(
          'Launch',
          responsive ? 0.064 : 0,
          side,
          responsive ? 0.238 : clock < 0.016 ? 0 : 0.092,
        )
      else change('Start', responsive ? 0.324 : 0.24, plantedSide(), responsive ? 0.201 : 0.31)
    } else if (key === 'Launch' && !run) {
      if (clock < 0.215) match('Start', 0.52, 0.21, 0.16)
      else if (clock < 0.52) match('Walk', fullCycle('Walk'), 0.255)
      else match('Decelerate', 0.33, 0.217)
    } else if (key === 'Start' && run && clock < 0.61 && fade > 0.05) {
      match('Launch', 0.246, 0.205, 0.03)
    } else if (key === 'Brake' || key === 'Settle' || key === 'Halt') {
      if (run && pace < 0.47) change('Launch', 0.036, side, 0.225)
      else if (run && key === 'Settle' && pace > 0.77) match('Accelerate', 0.63, 0.269)
      else if (run && pace < 2.27) match('Launch', 0.516, 0.256, 0.136)
      // If the stopping foot is still in transit we can resume the
      // matching stride. Replaying the wind-up here can reverse the
      // same wrist twice before the next foot lands.
      else if (key === 'Settle' && pace > 0.59) match('Walk', fullCycle('Walk'), 0.265)
      else if (pace < 0.38) change('Start', 0.295, side, 0.208)
      else if (pace < 1.55) match('Start', 0.73, 0.283, 0.395)
      else if (run && pace > 2.72) match('Run', fullCycle('Run'), 0.255)
      else if (run) match('Accelerate', 0.62, 0.24)
      else match('Walk', fullCycle('Walk'), 0.23)
    } else if (key === 'Walk' && run) match('Accelerate', 0.58, 0.21)
    else if (key === 'Run' && !run) match('Decelerate', 0.19, 0.19)
    else if (key === 'Decelerate' && run) {
      if (pace > 2.65) match('Run', fullCycle('Run'), 0.23)
      else match('Accelerate', pace < 1.5 ? 0.45 : 0.73, 0.24)
    } else if (key === 'Accelerate' && !run) {
      if (pace > 2) match('Decelerate', 0.49, 0.155)
      else match('Walk', fullCycle('Walk'), 0.278)
    }
  }
  // A planted departure takes a little longer to roll through the
  // spine than it takes the belt to start moving along the path.
  function travelWeight(c, previous, elapsed, duration) {
    if (
      responsive &&
      (previous.clip.entry === 'Idle' || ['Launch', 'Start'].includes(previous.clip.key))
    ) {
      if (c.key === 'Idle')
        return weightAt(elapsed, Math.min(duration, previous.clip.key === 'Launch' ? 0.144 : 0.096))
      if (c.key === 'Settle')
        return weightAt(elapsed, Math.min(duration, previous.clip.key === 'Launch' ? 0.158 : 0.104))
      if (c.key === 'Brake') return weightAt(elapsed, Math.min(duration, 0.173))
    }
    return weightAt(
      elapsed,
      responsive && c.key === 'Launch' && previous.fromRest
        ? Math.min(0.108, duration)
        : c.key === 'Start' && previous.fromRest
          ? Math.min(0.142, duration)
          : duration,
    )
  }
  function advance(c, start, amount, sign, offset) {
    const end = Math.min(start + amount, c.duration)
    at(c, start, past, sign)
    at(c, end, future, sign)
    offset.subVectors(future, past)
    // The filmed approach includes a step to the side before takeoff.
    // The pelvis track already shifts onto the planted boot. Carry some
    // of the push forward here so straight input stays on its heading.
    // The same rule applies to a retiring layer during interruptions.
    if (c.key === 'Start') {
      offset.z += sign * offset.x * 0.59
      offset.x = 0
    }
    if (c.kind !== 'Loop' || start + amount < c.duration) return end
    const t = start + amount - c.duration
    offset.add(at(c, t, future, sign))
    return t
  }
  // Ease each transition back to the neighboring speed before the join.
  // Clock multipliers in the middle keep control response short.
  function rate(c, t, running, tune = character.style) {
    const k = c.key
    if (c.kind === 'Loop' || c.kind === 'Air') return 1
    const exit = smooth(clamp((c.duration - t) / 0.38))
    const response = changeRate(tune)
    if (k === 'Start') {
      // Keep the prompt first push. Give the arms time to follow
      // the loaded leg through their first change of direction.
      const passing = smooth(clamp((t - 0.405) / 0.21))
      const drive = running ? 1.85 - 0.45 * passing : 1.45 - 0.325 * passing
      return 1 + (drive * response - 1) * exit
    }
    // These two tracks already have a monotone velocity curve. Extra
    // cadence during Ease briefly sped the actor up after releasing sprint.
    if (responsive && (k === 'Ease' || k === 'Boost')) return 1
    if (responsive && k === 'Launch') return 1 + 0.19 * smooth(clamp((0.62 - t) / 0.46))
    const enter = smooth(clamp(t / (responsive && c.kind !== 'Turn' ? 0.21 : 0.29)))
    const amount =
      c.kind === 'Turn'
        ? c.exit === 'Walk'
          ? 0.32
          : c.exit === 'Sprint'
            ? 0.035
            : 0.085
        : k === 'Halt'
          ? 0.078
          : k === 'Brake'
            ? 0.23
            : k === 'Accelerate'
              ? 0.19
              : k === 'Settle'
                ? 0.14
                : 0
    let mid = (1 + amount) * response
    if (c.kind === 'Turn') {
      // Cadence and quick reactions both speed up a corner. Ease their
      // combined effect at high values so a fast 180 still has a readable
      // plant. Interpolate the correction away on either side of the turn.
      const speed = gaitClock(tune)
      const boosted = speed * response
      // Honour the clock that the author set by hand. Limit only the extra
      // acceleration from the style layers. Manual or v1 controls alone
      // therefore retain exactly the same turn timings.
      const manual = character.inputs
      const limit = Math.max(1.07, gaitClock(manual) * changeRate(manual))
      if (boosted > limit)
        mid = ((1 + amount) * (limit + 0.1 * Math.tanh((boosted - limit) / 0.1))) / speed
    }
    if (responsive) {
      if (c.kind === 'Turn')
        mid += c.entry === 'Idle' ? 0.138 : Math.abs(c.heading.at(-1)) > 1.82 ? 0 : 0.094
      else if (k === 'Brake' || k === 'Settle' || k === 'Halt') mid += 0.21
      else if (k === 'Accelerate' || k === 'Decelerate') mid += 0.14
    }
    return 1 + (mid - 1) * enter * exit
  }
  function advanceSource(o, t) {
    // The depth is bounded by the duration of the longest overlap.
    // Visit the oldest still-visible layer first, reusing its scratch pose.
    const value = weightAt(o.fade + t, o.blend)
    if (o.outgoing && value < 1) {
      advanceSource(o.outgoing, t)
      remember()
    } else o.outgoing = null
    const c = o.clip
    const factor = rate(c, o.clock, o.run)
    const remaining = (c.duration - o.clock) / factor
    const before = o.clock
    o.clock = advance(c, o.clock, t * factor, o.side, o.delta)
    if (o.release && c.kind === 'Turn') {
      const spin = headingAt(c, o.clock, o.side) - headingAt(c, before, o.side)
      o.angle -= spin * o.release * smooth(clamp((o.age + t * 0.5) / 0.074))
      o.age += t
    }
    if (o.angle) o.delta.applyAxisAngle(yAxis, o.angle)
    if (c.kind !== 'Loop' && t >= remaining - 1e-8) {
      // A retiring transition can end mid-frame. Continue in its exit
      // loop and keep the fraction of root travel on the other side.
      o.clip = lookup.get(exits[c.key])
      o.clock = Math.max(0, t - remaining)
      o.angle += headingAt(c, c.duration, o.side)
      o.delta.add(at(o.clip, o.clock, future, o.side).applyAxisAngle(yAxis, o.angle))
      if (c.key === 'Launch' || c.kind === 'Turn') o.clock += o.clip.duration * 0.5
    }
    if (o.outgoing)
      o.delta.lerp(o.outgoing.delta, 1 - travelWeight(c, o.outgoing, o.fade + t * 0.5, o.blend))
    o.fade += t
    sample(o.clip, o.clock, o.side, o.outgoing ? value : 1, o.angle, o.longPlant)
  }
  const support = () => Math.max(legs.pair[0].pressure, legs.pair[1].pressure)
  function steer(turn, moving, dt, pivot, tempo) {
    if (current.kind === 'Turn' || current.kind === 'Air') {
      // A captured quarter turn often needs a few more degrees to track
      // an analogue stick. Distribute the difference over the loaded steps.
      let wanted = 0
      if (moving && current.kind === 'Turn') {
        // Spend the remaining correction in proportion to the captured
        // turn still to come. Do not rotate away from the requested
        // direction while the supporting leg is still loading.
        const goal = side * current.heading.at(-1)
        const error = wrap(turn - goal)
        const speed = rate(current, clock, runIntent)
        const now = headingAt(current, clock, side)
        const next = headingAt(current, clock + 0.045 * speed, side)
        const spin = Math.abs(next - now) / 0.045
        const left = Math.max(0.01, Math.abs(goal - now))
        const assist = smooth(clamp((current.duration - clock) / 0.132)) * weightAt(fade, blend)
        const warp = clamp(error / left, -0.62, 0.55) * spin
        wanted = clamp(warp, -2.2, 1.65) * assist
      }
      if (responsive && moving && current.kind === 'Air') {
        // Steering has most authority on the ground. Conserve the travel
        // and flight clock, allowing a small correction between contacts.
        const launch = current.flight[0] / current.rate
        const touch = current.flight[1] / current.rate
        const push = smooth(clamp((launch - clock) / 0.118))
        const settle = smooth(clamp((clock - touch + 0.027) / 0.16))
        const steerable = current.key === 'Jump' ? 2.36 : 0.396 + 1.48 * push + 1.37 * settle
        wanted = clamp(turn * 6.1, -steerable, steerable)
      }
      curve.update(
        dt / tempo,
        0,
        0,
        0,
        0,
        character.style,
        0,
        0.33 * curve.plant(current, clock, side, path.amount),
      )
      const previous = turnRate
      turnRate += (wanted - turnRate) * (1 - Math.exp(-dt * 22))
      yaw += (previous + turnRate) * dt * 0.5
      return
    }
    const max = sprintMoves.has(current.key)
      ? 4.1 - 1.6 * smooth(clamp((pace - 4.96) / 2.04))
      : current.key === 'Run'
        ? 4.1
        : 4.7
    const available = outgoing && outgoing.clip.kind === 'Turn' ? weightAt(fade, blend) : 1
    // Critically damp small changes of bearing. Predict the mid-tick angle
    // so a diagonal input settles without a corrective twitch.
    const response = (responsive ? 1.22 : 1) * (1 + 0.22 * character.style.response)
    const target =
      moving && (!pivot || responsive)
        ? available *
          clamp((turn - turnRate * dt * 0.5) * (responsive ? 10.7 : 8.3), -max, max) *
          response *
          (pivot ? 0.29 : 1)
        : 0
    const bend =
      !pivot && !redirect && available === 1 && moving && current.kind === 'Loop' ? path.amount : 0
    let goal = bend
      ? path.bend(
          (turn - turnRate * dt * 0.5) * 10.7 * response,
          max * response,
          pace,
          support(),
          character.style,
        )
      : target
    const arc =
      moving &&
      !pivot &&
      !redirect &&
      available === 1 &&
      (current.key === 'Run' ||
        current.key === 'Sprint' ||
        current.key === 'Ease' ||
        current.key === 'Boost' ||
        current.key === 'Launch')
    const request = curve.update(
      dt / tempo,
      goal * tempo,
      turnRate * tempo,
      pace * character.distance * tempo,
      support(),
      character.style,
      arc ? path.amount : 0,
    )
    if (arc && path.amount) goal = request / tempo
    const was = turnRate
    // A quick gait and a quick response multiply in real time. Give
    // the torso room to start a new bearing without snapping the head
    // across the outside shoulder. Keep the target and braking intact.
    const urgency = tempo * (1 + 0.22 * character.style.response)
    const winding = smooth(clamp((Math.abs(goal) - Math.sign(goal) * turnRate) / 3.2))
    const ease = 1 - 0.51 * smooth(clamp((urgency - 1.18) / 0.25)) * winding
    turnRate += (goal - turnRate) * (1 - Math.exp(-dt * (33.2 - 5.9 * bend) * response * ease))
    yaw += (was + turnRate) * 0.5 * dt
  }
  // The gaze leads a bend while a supporting foot finishes its step. The
  // spine banks into the bend, then unwinds as the turn clip takes over.
  const zAxis = new Vector3(0, 0, 1)
  let look = 0,
    bank = 0,
    lookGoal = 0,
    bankGoal = 0,
    braking = 0
  function anticipate(turn, moving, dt) {
    let aim = 0,
      roll = 0
    if (moving && current.kind !== 'Turn' && current.kind !== 'Air') {
      const strength = clamp(pace / 3.6)
      if (['Run', 'Sprint', 'Walk'].includes(current.key) && Math.abs(turn) >= turnLimit) {
        const half = current.duration / 2
        turn =
          (clock < half ? side : -side) *
          (half - (clock % half) < (current.key === 'Walk' ? 0.208 : 0.16) ? 1 : -1) *
          Math.PI
      }
      aim = clamp(turn * 0.68, -0.53, 0.53)
      roll = -strength * clamp(0.018 * turnRate + 0.056 * turn, -0.124, 0.124)
    }
    const alpha = 1 - Math.exp(-dt * 17)
    lookGoal += (aim - lookGoal) * alpha
    bankGoal += (roll - bankGoal) * alpha
    look += (lookGoal - look) * alpha
    bank += (bankGoal - bank) * alpha
    poseBend(look + curve.gaze, bank + curve.roll)
  }
  function poseBend(look, bank) {
    if (Math.abs(look) + Math.abs(bank) < 1e-6) return
    byName.Spine.rotateOnAxis(zAxis, bank * 0.54).rotateOnAxis(yAxis, look * 0.13)
    byName.Spine1.rotateOnAxis(zAxis, bank * 0.32).rotateOnAxis(yAxis, look * 0.1)
    byName.Spine2.rotateOnAxis(zAxis, bank * 0.14).rotateOnAxis(yAxis, look * 0.09)
    byName.Neck.rotateOnAxis(yAxis, look * 0.46).rotateOnAxis(zAxis, -bank * 0.41)
    byName.Head.rotateOnAxis(yAxis, look * 0.22).rotateOnAxis(zAxis, -bank * 0.32)
    // As the eyes pick the exit, open the inside arm slightly. This
    // balances the lean before the loaded foot can change direction.
    const inside = clamp(-bank * 31 + look * 1.92, -5.5, 5.5)
    const width = Math.sqrt(inside * inside + 0.04) - 0.2
    rotate('LeftArm', 0, 0, 0.7 * width + 0.3 * inside)
    rotate('RightArm', 0, 0, -0.7 * width + 0.3 * inside)
  }
  function finishPose(dt, blending, play, toRest, mix = 1, matching = false, gatherHeight = 0) {
    const f = frame(current, clock)
    const last = current.travel.length - 1
    const i = Math.max(0, Math.round(f) - 1),
      j = Math.min(last, Math.round(f) + 1)
    const speed = play
      ? pace
      : (Math.hypot(
          current.travel[j][0] - current.travel[i][0],
          current.travel[j][1] - current.travel[i][1],
        ) *
          current.rate) /
        (j - i)
    // A redirect while easing down from a run can change steering rate
    // immediately. Let the added torso lean build and recover over several
    // frames. This filter leaves the input and the planted foot responsive.
    if (play && dt > 0) {
      const omega = 34
      const decay = Math.exp(-omega * dt)
      const diff = leanRate - turnRate
      const speed = leanSpeed + omega * diff
      leanRate = turnRate + (diff + speed * dt) * decay
      leanSpeed = (leanSpeed - omega * speed * dt) * decay
    }
    // A lookup of a future exit pose has no previous ground contact.
    // Integrating a lock between the idle, end and back-sampled poses
    // would put a step of accumulated correction into the free ankle.
    if (!play) legs.reset()
    character.apply(
      facing() - yaw - path.turn,
      play ? leanRate : 0,
      undefined,
      play && character.inputs.restWeight
        ? life.balance * (1 + 0.65 * character.style.expression)
        : 0,
    )
    if (play && responsive) curve.load(byName.Hips, facing() - yaw - path.turn)
    // Match the distance travelled at each contact. Keep full stance
    // width when shortening a step to crouch or load a bend.
    const crouching = low?.level && current.key !== 'Idle' ? lowStrideScale(low.level) : 1
    const length = play && current.kind !== 'Air' ? 1 - curve.shorten : 1
    const short = (length * crouching - 1) * character.stride
    if (short) {
      for (const leg of legs.pair) {
        const [acrossX, acrossZ, x, z] = leg.bias
        const along = acrossX * z - acrossZ * x
        leg.target.x -= acrossZ * along * short
        leg.target.z += acrossX * along * short
      }
    }
    const stopping =
      play &&
      responsive &&
      (current.key === 'Settle' || current.key === 'Halt' || current.key === 'Brake')
    const walkingOut = !play && responsive && active && current.key === 'Walk'
    if ((play || walkingOut) && responsive)
      legs.gather(dt, stopping ? current : null, clock, side, toRest, mix)
    if (play || walkingOut || character.legs || short)
      legs.update(
        dt,
        blending,
        matching ||
          stopping ||
          // Track the pivot shoe before a late brake can assume the
          // load. Otherwise its first correction is a one-frame catch.
          (responsive && current.kind === 'Turn') ||
          current.key === 'Start' ||
          braking > 0.0005 ||
          Math.abs(turnRate) > 0.025,
        speed,
        character.legs || !!short || (play && !!curve.roll),
        // Blend the stopping stance using the same clock as the legs.
        stopping ? mix : signals.values[9],
        play && responsive ? intent.lower(dt, gatherHeight) + (impact ? cushionLanding(rotate, impact) : 0) : 0,
        play && responsive && current.key === 'Walk' ? turnRate * path.amount : 0,
        play && responsive ? curve.curvature * character.scale : 0,
      )
    if (play && responsive)
      variation.play(
        dt,
        current.key,
        clock / current.duration,
        side,
        1 + 0.51 * character.style.expression,
      )
    if (!play && character.arms) protectArms.apply()
  }
  // A live style change uses the current contact history. Starting another
  // fade keeps both the intermediate pose and its slope, even halfway
  // through a step. The clock is real time, independent of gait and scale.
  let transition = null
  function fadeTo(values, seconds = 0.38) {
    if (!Number.isFinite(seconds) || seconds < 0)
      throw new RangeError('Style transition time must be in seconds, zero or greater.')
    const from = character.inputs
    const target = normalizeStyle(values, transition?.target ?? from)
    if (!seconds) return tune(target)
    const speed = transition?.velocity ?? {}
    const keys = Object.keys(target).filter((key) => from[key] !== target[key] || speed[key])
    transition = keys.length
      ? { from, target, keys, speed, velocity: {}, seconds, elapsed: 0 }
      : null
    return target
  }
  function advanceStyle(dt) {
    const b = transition
    b.elapsed = Math.min(b.seconds, b.elapsed + dt)
    const t = b.elapsed / b.seconds
    if (t >= 1 - 1e-9) {
      character.tune(b.target)
      transition = null
      return
    }
    const values = {}
    for (const key of b.keys) {
      const diff = b.target[key] - b.from[key]
      const v = b.speed[key] ?? 0
      const start = Math.sign(v) * Math.min(Math.abs(v) * b.seconds, key === 'height' ? 62 : 2)
      values[key] = b.from[key] + diff * smooth(t) + start * t * (1 - t) ** 2
      b.velocity[key] = ((6 * t * diff + start * (1 - 3 * t)) * (1 - t)) / b.seconds
    }
    character.tune(values)
  }
  function tune(values) {
    // Changing scale while a hand is fixed in world space changes the
    // obstacle underneath it. Apply edits after the locked interval.
    if (active) return fadeTo(values, 0.22)
    const next = character.tune(values)
    transition = null
    resample()
    return next
  }
  function sampleActive(t) {
    low?.restore()
    if (
      active.plan.take &&
      (current.key === 'Walk' || current.key === 'Run') &&
      active.left - t < (active.leave ?? active.plan.leave)
    ) {
      // Advance the destination pose through the last fraction of a
      // stride. Fading to a frozen walk frame makes the planted foot slide.
      const finalTime = clock
      const rate = character.tempo(current, clock) * driveRate
      clock = (clock - (active.left - t) * rate + current.duration) % current.duration
      sample(current, clock, side)
      finishPose(0, false, false)
      active.refresh()
      clock = finalTime
    }
    active.sample(t)
    if (responsive && t > 0) life.carry(t, (active.status.speed || 0) / root.scale.x, active.plan)
    if (responsive) {
      intent.cross(api, active.status, character.style, poseBend)
      response.apply(
        t,
        character.style,
        active.status.heading,
        active.status,
        intent.banking,
        life.breath,
      )
    }
    applyLow()
  }
  function resample(last = 0) {
    low?.restore()
    if (active) {
      sample(current, clock, side)
      finishPose(0, false, false)
      active.refresh()
      sampleActive(0)
      return
    }
    ground?.reset()
    legs.reset()
    if (outgoing) {
      advanceSource(outgoing, 0)
      remember()
    }
    sample(current, clock, side, outgoing ? weightAt(fade, blend) : 1)
    setRoot()
    finishPose(0, !!outgoing, playing)
    if (playing) {
      anticipate(0, false, 0)
      if (responsive) intent.approach(0, 0, character.style)
      life.act(
        0,
        pace,
        turnRate,
        current.key === 'Idle',
        1 + character.style.expression,
        0,
        responsive,
      )
      if (responsive) response.apply(last, character.style, facing())
    }
    if (playing && character.arms) protectArms.apply()
    if (playing && responsive) response.free(character.style)
    onGround(0)
    applyLow()
  }
  function copyMotion(source) {
    if (source === api) return api
    const state = motionState.get(source)?.()
    if (!state || !lookup.has(state.clip))
      throw new TypeError('Expected a compatible Stride actor.')
    function cloneLayer(o) {
      if (!o) return null
      const clip = lookup.get(o.clip.key)
      if (!clip) throw new TypeError('The two rigs use different clips.')
      return { ...o, clip, delta: o.delta.clone(), outgoing: cloneLayer(o.outgoing) }
    }
    if (state.low?.[0]) low ??= crouchLayer(api)
    low?.set(...(state.low ?? []))
    offer = null
    assistance?.reset()
    outgoing = cloneLayer(state.outgoing)
    current = lookup.get(state.clip)
    ;({
      playing,
      clock,
      yaw,
      side,
      fade,
      blend,
      pace,
      driveRate,
      walkStop,
      walkSpan,
      longPlant,
      requestedJump,
      jumpHeld,
      turnRate,
      redirect,
      leanRate,
      leanSpeed,
      runIntent,
      look,
      bank,
      lookGoal,
      bankGoal,
      braking,
    } = state)
    pos.copy(state.pos)
    flight = state.flight && { ...state.flight }
    impact = state.impact && { ...state.impact }
    life.restore(state.life)
    response.restore(state.response)
    variation.restore(state.variation)
    intent.restore(state.intent)
    path.restore(state.path)
    curve.restore(state.curve)
    active = null
    actionHeld = state.actionHeld
    entryArmDrive = state.entryArmDrive ?? 0
    if (state.active) {
      const { plan, start, elapsed, exit } = state.active
      actions ??= actionLayer(api)
      ground?.reset()
      legs.reset()
      // Reconstruct both sides of a handoff using their own style
      // signals. Sampling the idle under a run clock shifts the hips.
      const destination = current,
        at = clock,
        foot = side
      current = lookup.get('Idle')
      clock = 0
      side = 1
      sample(current, clock, side)
      finishPose(0, false, false)
      active = actions.create(plan, start, elapsed, state.active)
      current = destination
      clock = at
      side = foot
      if (exit) {
        sample(current, clock, side)
        finishPose(0, false, false)
      }
      active.restoreExit()
      sampleActive(0)
    } else resample()
    return api
  }
  // Actions replace root travel for a measured interval. Capture the visible
  // pose, including any outgoing blend and terrain adjustments, before releasing
  // gait contacts. The exit comes from the same styled skeleton.
  function perform(request) {
    if (flight) return false
    const plan = planAction(api, request)
    if (!plan.ok) return false
    actions ??= actionLayer(api)
    // Small steps and planted turns can happen without standing up.
    if (!plan.height) low?.restore()
    entryArmDrive = signals.values[1]
    const start = actions.capture(plan)
    if (plan.height) low?.set()
    ground?.reset()
    legs.reset()
    if (responsive && plan.game && plan.height) variation.cross(plan)
    else variation.clear()
    intent.reset()
    path.reset()
    curve.reset()
    if (!responsive) life.reset()
    requestedJump = false
    driveRate = 1
    walkStop = 0
    redirect = 0
    look = bank = lookGoal = bankGoal = braking = turnRate = leanRate = leanSpeed = pace = 0
    playing = true
    yaw = plan.yaw + plan.angle
    change('Idle', 0, 1, 0)
    sample(current, clock, side)
    finishPose(0, false, false)
    active = actions.create(plan, start)
    sampleActive(0)
    return true
  }
  function supportAt(x, z) {
    if (active) return active.supportAt(x, z)
    return (autoTraverse?.heightAt ?? groundAt)?.(x, z, pos.y, character.scale) ?? pos.y
  }
  // Direction is a world-space vector. NPCs use the same interface.
  function step(dt, input = {}) {
    if (!assistance) return move(dt, input)
    if (!(dt > 0 && Number.isFinite(dt))) return
    // An input event can arrive on a long render frame. Probe in short
    // slices so a sprint cannot step across a whole approach window.
    let left = Math.min(0.15, dt)
    while (left > 1e-8) {
      const span = Math.min(left, 1 / 60)
      const hit =
        active || (flight && !input.jump)
          ? null
          : autoTraverse.probe
            ? autoTraverse.probe(api, input)
            : probeTraversal(api, autoTraverse.heightAt ?? groundAt, {
                game: true,
                clear: autoTraverse.clear,
                canClimb: autoTraverse.canClimb,
                jump: !!input.jump || assistance.pending(input),
                maxDrop: autoTraverse.maxDrop,
                seekClimb: !!(input.jump || input.traverse || assistance.seeking),
                walk: !input.run && !input.sprint,
                direction:
                  Math.hypot(input.x || 0, input.z || 0) > 0.15
                    ? Math.atan2(input.x || 0, input.z || 0)
                    : undefined,
              })
      previousSupport.copy(pos)
      offer = assistance.update(api, input, hit, span)
      if (offer.request) perform(offer.request)
      move(span, offer.command)
      autoTraverse.collide?.(api, previousSupport)
      left -= span
    }
  }
  function move(
    dt,
    {
      x = 0,
      z = 0,
      run = false,
      jump = false,
      edgeFlight,
      sprint = false,
      action,
      crouch,
      stopDistance = Infinity,
      effort = 1,
      brakeTravel,
      brakeLeft,
      lookDown = 0,
      stepRate,
      prepare = 0,
      gatherHands = 0,
      gatherHeight = 0,
    } = {},
  ) {
    if (!Number.isFinite(dt) || dt <= 0) return
    const frameTime = Math.min(0.15, dt)
    if (action && !actionHeld) perform(action)
    // A planted pivot may end exactly where it started. Save its final
    // stride before another take can mistake the old pre-turn stance
    // for the previous frame and fling the ankles apart.
    if (!active || active.left <= frameTime + 1e-7) rememberFrame(api, dt)
    actionHeld = !!action
    if (active) {
      const elapsed = Math.min(0.15, dt)
      if (!active.plan.height && low?.level) low.advance(elapsed, crouchTarget(crouch))
      if (active.choose(elapsed)) {
        const p = active.plan
        const push = x * Math.sin(p.yaw) + z * Math.cos(p.yaw)
        const mag = Math.hypot(x, z)
        // A sideways request can use the outgoing step. Keep the
        // two-foot catch for a release or a reversal into the obstacle.
        const loose = responsive && p.game && p.height
        if (loose ? mag > 0.15 && push > -0.53 * mag : push > 0.15 && push > 0.55 * mag) {
          const exit = exitGait(p, run || sprint)
          const c = lookup.get(exit.key)
          change(exit.key, exit.phase * c.duration, 1, 0)
          sample(current, clock)
          finishPose(0, false, false)
          pace = c.travel.at(-1)[1] / c.duration
          runIntent = exit.key === 'Run'
          if (loose && runIntent && Number.isFinite(effort)) {
            const ahead = smooth(clamp((push / mag - 0.45) / 0.49))
            driveRate = exitDrive(p, sprint ? shortDrive : effort, ahead)
          }
          const phaseOffset = active.follow(
            exit,
            pace * character.distance * character.tempo(current, clock) * driveRate,
          )
          if (phaseOffset) clock += phaseOffset
        } else active.follow(null)
      }
      const t = Math.min(elapsed, active.left)
      if (responsive && active.plan.game && active.plan.height) {
        const steer = Math.hypot(x, z) > 0.15 ? wrap(Math.atan2(x, z) - active.plan.yaw) : 0
        intent.drive(t, clamp(steer, -0.95, 0.95))
      }
      jumpHeld = jump
      if (active.left > t + 1e-8) {
        sampleActive(t)
        return
      }
      if (responsive) life.carry(t, pace, active.plan)
      if (responsive && active.plan.game && active.plan.height) {
        // The eyes may already be looking into a turn. Start steering
        // from that orientation on the first free step.
        look = lookGoal = intent.turning
        bank = bankGoal = intent.leaning
        if (current.key === 'Run' || current.key === 'Walk') redirect = 0.34
      }
      const pins = active.pins
      pos.copy(active.landing ?? active.plan.landing)
      active = null
      legs.reset()
      resample(t >= elapsed - 1e-8 ? t : 0)
      if (pins) legs.pushOff(pins, character.legs)
      dt = elapsed - t
      if (dt <= 1e-8) return
    }
    low?.restore()
    ground?.restore()
    if (transition) advanceStyle(Math.min(dt, 0.15))
    const height = crouchTarget(crouch)
    if (height || low?.level) {
      low ??= crouchLayer(api)
      // Start sinking on the brake, but leave room for the fast
      // returning foot before committing to the low stance.
      const room = 1 - 0.79 * smooth(clamp((pace - 1.13) / 2.81))
      low.advance(Math.min(dt, 0.15), current.kind === 'Air' ? 0 : height * room)
      if (height) run = sprint = jump = false
    }
    if (
      edgeFlight?.kind === 'jump' &&
      flight?.plan.kind === 'drop' &&
      flight.elapsed < flight.plan.lead &&
      edgeFlight.origin.x === flight.plan.origin.x &&
      edgeFlight.origin.z === flight.plan.origin.z
    )
      flight.plan = edgeFlight
    if (edgeFlight && !flight && current.kind !== 'Air' && !height) {
      const plan = edgeFlight
      flight = { plan, elapsed: 0, pose: sampleFlight(plan, 0) }
      requestedJump = jump = false
      ground?.reset()
      legs.reset()
      change(plan.key, plan.start, side, Math.min(0.2, plan.lead + 0.026), wrap(plan.yaw - yaw))
    }
    playing = true
    run = run || sprint
    sprint = sprint && lookup.has('Sprint')
    const moving = Math.hypot(x, z) > 0.15,
      target = Math.atan2(x, z)
    if (
      jump &&
      !jumpHeld &&
      (current.kind !== 'Air' || (responsive && clock >= current.flight[1] / current.rate - 0.155))
    )
      requestedJump = true
    jumpHeld = jump
    path.begin(target, moving, dt)
    let wanted = moving && !sprint && Number.isFinite(effort) ? clamp(effort, 0.73, 1.19) : 1
    if (moving && redirect > 0 && current.key === 'Run') {
      const bend = smooth(clamp((Math.abs(wrap(target - yaw)) - 0.32) / 1.3))
      wanted = Math.max(0.71, wanted * (1 - 0.29 * bend * smooth(clamp(redirect / 0.16))))
    }
    let remaining = clamp(dt, 0, 0.15)
    while (remaining > 1e-8) {
      const turn = wrap(target - yaw)
      if (
        !responsive ||
        moving ||
        Number.isFinite(brakeTravel) ||
        (current.key !== 'Walk' && current.key !== 'Settle')
      )
        walkStop = 0
      else if (!walkStop && current.key === 'Walk' && !requestedJump) {
        const phase = clock % (current.duration * 0.5)
        // Signed time from the heel that will take the weight.
        const arrival = phase >= catchHeel ? phase - current.duration * 0.5 : phase
        const carry = 1 - smooth(clamp((arrival + 0.092) / 0.23))
        walkStop = walkSpan = 0.58 + 0.297 * carry
      }
      decide(moving, run, turn, sprint)
      const key = current.key
      const pivot =
        ((key === 'Walk' && !run) ||
          ((key === 'Run' || sprintMoves.has(key)) && run) ||
          brakeTurn(key, Math.abs(turn))) &&
        Math.abs(turn) > cornerThreshold()
      runIntent = run
      const tempoBase = character.tempo(current, clock)
      const assist = curve.settle(rate(current, clock, run), current, clock, tempoBase, path.amount)
      // Consume the precise time remaining on an outgoing clip. No dropped
      // time when a render frame straddles a landing or a transition.
      if (current.kind === 'Air' || current.kind === 'Turn') driveRate = 1
      else if (
        sprint &&
        driveRate > 1 &&
        (key === 'Run' || key === 'Boost') &&
        Math.abs(turn) < 1.04
      ) {
        // Carry the push off a landing until the accelerating gait catches
        // its speed. Releasing the extra cadence immediately puts a
        // deceleration between two accelerating steps.
        if (key === 'Boost') {
          const at = clock / current.duration
          const next = (clock + Math.min(remaining * driveRate, 1 / 96)) / current.duration
          const remain = (u) => 1 - smooth(clamp((u - 0.09) / 0.86))
          driveRate = 1 + ((driveRate - 1) * remain(next)) / Math.max(1e-6, remain(at))
        }
      } else {
        const aim =
          key === 'Ease' && wanted > 1
            ? 1 + (wanted - 1) * smooth(clamp((clock / current.duration - 0.095) / 0.7))
            : wanted
        driveRate += (aim - driveRate) * (1 - Math.exp(-Math.min(remaining, 1 / 96) * 9.8))
      }
      const tempo = tempoBase * crouchRate(low?.level ?? 0) * driveRate
      const t = Math.min(
        remaining * tempo,
        1 / 96,
        current.kind === 'Loop' ? Infinity : Math.max(0, (current.duration - clock) / assist),
      )
      remaining -= t / tempo
      steer(turn, moving, t, pivot, tempo)
      redirect = moving ? Math.max(0, redirect - t) : 0
      const blending = !!outgoing
      // Carry the same timing into the pose and the travelled path.
      // Explicit step rates (e.g. an obstacle approach) instead move the
      // footfall relative to a fixed distance. Only those need a lock.
      const steady = moving && (key === 'Sprint' || key === 'Run' || key === 'Walk')
      const directed = Number.isFinite(stepRate)
      const requested = steady && directed ? clamp(stepRate, 0.9, 1.1) : 1
      const cadence =
        steady && responsive && !directed
          ? 1 +
            (variation.rhythm(key, (clock + t * 0.5) / current.duration) - 1) *
              (1 - (low?.level ?? 0))
          : requested
      if (flight) {
        flight.elapsed += t / tempo
        flight.pose = sampleFlight(flight.plan, flight.elapsed)
        const weight = smooth(clamp((flight.plan.height / flight.plan.scale - .42) / 1.88))
        impact = responsive && weight ? { time: flight.elapsed - flight.plan.duration, weight } : null
      } else if (impact) {
        impact.time += t / tempo
        if (impact.time >= .35) impact = null
      }
      const travelTime = flight ? Math.max(0, flight.pose.clock - clock) : t * assist * cadence
      clock = advance(current, clock, travelTime, side, delta)
      if (requested !== 1) delta.multiplyScalar(1 / requested)
      const mix = weightAt(fade + t, blend)
      if (outgoing && mix < 1) {
        // A brief tap leaves part of the launch step in the outgoing
        // layer. Remove the remaining drive progressively as that step
        // unloads, including any unfinished blend from rest.
        const abort =
          responsive && outgoing.clip.key === 'Launch' && (key === 'Idle' || key === 'Settle')
        const unwind = abort
          ? (key === 'Idle' ? 0.9 : 0.714) * smooth(clamp((fade + 0.5 * t) / 0.133))
          : 0
        advanceSource(outgoing, t * (1 - unwind))
        delta.lerp(outgoing.delta, 1 - travelWeight(current, outgoing, fade + 0.5 * t, blend))
        remember()
      } else outgoing = null
      fade += t
      // Start shortening the stride immediately on release, including a
      // pending heel strike. Leave airborne motion untouched.
      const fast = sprintMoves.has(key)
      const brake =
        !moving &&
        ((responsive && (key === 'Walk' || key === 'Settle' || key === 'Decelerate')) ||
          fast ||
          key === 'Run' ||
          key === 'Brake' ||
          key === 'Launch' ||
          key === 'Accelerate')
      const demand = !brake
        ? 0
        : responsive
          ? (fast ? 0.363 : 0.212 + 0.138 * smooth(clamp((pace - 1.17) / 1.24))) *
            smooth(clamp((pace - 0.11) / 0.85))
          : (fast ? 0.164 : 0.244) * smooth(clamp((pace - 0.48) / 1.48))
      const before = braking
      braking += (demand - braking) * (1 - Math.exp(-t * (brake ? (responsive ? 14.6 : 11) : 16)))
      if (curve.shorten && current.kind !== 'Air') delta.multiplyScalar(1 - curve.shorten)
      delta.multiplyScalar(1 - (before + braking) * 0.5)
      const correction = path.update(
        t / tempo,
        yaw,
        current,
        clock,
        side,
        outgoing,
        delta,
        pace,
        support(),
        character.style,
      )
      delta.applyAxisAngle(yAxis, yaw + correction)
      if (!moving && Number.isFinite(brakeTravel) && key !== 'Idle' && current.kind !== 'Air') {
        const travel = clamp(brakeTravel, 0, Math.min(dt, 0.15) * 10)
        delta
          .set(0, 0, (travel * (t / tempo)) / Math.min(0.15, dt) / character.distance)
          .applyAxisAngle(yAxis, yaw)
      }
      // The walking heel may still be airborne when released. Decelerate
      // now and finish the transfer on that foot when it reaches the floor.
      let walkingLeft
      if (walkStop) {
        // Scaling time and distance equally preserves the incoming
        // walk speed at every release phase (2.68 D / T).
        const distance = (1.09 / 2.68) * walkSpan
        const before = distance * brakeCurve(1 - Math.max(0, walkStop) / walkSpan)
        walkStop = walkStop > t ? walkStop - t : -1
        walkingLeft = distance * brakeCurve(1 - Math.max(0, walkStop) / walkSpan)
        delta.set(0, 0, before - walkingLeft).applyAxisAngle(yAxis, yaw)
        walkingLeft *= character.distance / root.scale.x
      }
      if (low?.level && !Number.isFinite(brakeTravel))
        delta.multiplyScalar(lowStrideScale(low.level))
      if (!moving && Number.isFinite(stopDistance) && current.kind !== 'Air') {
        const length = delta.length() * character.distance
        // A late stop can span multiple simulation ticks on a long frame.
        if (length > 0)
          delta.multiplyScalar(
            Math.min(1, Math.max(0, stopDistance) / Math.max(length, 0.088 * root.scale.x)),
          )
        stopDistance = Math.max(0, stopDistance - delta.length() * character.distance)
      }
      if (flight) {
        const pose = flight.pose
        delta.set(pose.x - pos.x, 0, pose.z - pos.z).divideScalar(character.distance)
        pos.y = pose.y
      }
      pos.addScaledVector(delta, character.distance)
      const v = delta.length() / Math.max(t, 1e-8)
      pace += (v - pace) * (1 - Math.exp(-t * 13))
      sample(current, clock, side, mix)
      setRoot()
      if (current.kind !== 'Loop' && clock >= current.duration - 1e-7) finish()
      const travelLeft =
        Number.isFinite(brakeLeft) && Number.isFinite(brakeTravel)
          ? (brakeLeft + (brakeTravel * remaining) / Math.min(dt, 0.15)) / root.scale.x
          : walkingLeft
      finishPose(
        t,
        blending,
        true,
        travelLeft,
        mix,
        requested !== 1,
        Number.isFinite(gatherHeight) ? clamp(gatherHeight, 0, 0.1) : 0,
      )
      anticipate(turn, moving, t)
      if (responsive)
        intent.approach(
          t,
          Number.isFinite(prepare) ? clamp(prepare) : 0,
          character.style,
          Number.isFinite(gatherHands) ? clamp(gatherHands) : 0,
        )
      life.act(
        t,
        pace,
        turnRate,
        current.key === 'Idle',
        1 + character.style.expression,
        Number.isFinite(lookDown) ? clamp(lookDown) : 0,
        responsive,
      )
      if (responsive && remaining <= 1e-8) response.apply(frameTime, character.style, facing())
      if (character.arms) protectArms.apply()
      if (responsive && remaining <= 1e-8) response.free(character.style)
      if (flight && flight.elapsed >= flight.plan.duration) flight = null
    }
    onGround(dt)
    applyLow()
  }
  let initialized = false
  character.tune(style)
  reset()
  initialized = true
  const api = {
    articulation: detail,
    root,
    copyMotion,
    setGround,
    clips,
    bones,
    byName,
    restPose,
    soleMarkers: gltf.parser.json.asset.extras.soleMarkers,
    get groundAt() {
      return groundAt
    },
    supportAt,
    plan(request) {
      return planAction(api, request)
    },
    perform,
    get traversal() {
      return offer
    },
    clearInput() {
      assistance?.reset()
      requestedJump = jumpHeld = actionHeld = false
      offer = null
    },
    get world() {
      return autoTraverse || null
    },
    get flightLift() {
      return flight?.pose.lift ?? 0
    },
    get inFlight() {
      return flight?.plan ?? null
    },
    get action() {
      return active?.status ?? null
    },
    // Contact-clocked effort is also available during seek and replay,
    // where the speed of a live player may be zero.
    get armDrive() {
      const m = active?.status
      if (!m) return signals.values[1]
      // During a crossing the controller preloads Idle, then samples the
      // outgoing gait. Neither change should snap the fingers or elbow.
      const span = (t) => Math.min(m.duration * 0.48, Math.max(0.16, t ?? 0))
      const enter = span((m.plan.enter ?? 0) + (m.plan.leadIn ?? 0))
      const leave = span(active.leave ?? m.plan.leave)
      return (
        entryArmDrive * (1 - smooth(clamp(m.elapsed / enter))) +
        signals.values[1] * (1 - smooth(clamp(active.left / leave)))
      )
    },
    get crouch() {
      return low?.level ?? 0
    },
    seek,
    step,
    reset,
    tune,
    fadeTo,
    get targetStyle() {
      return transition?.target ?? character.inputs
    },
    // Continuous across mirrored starts, stops and interrupted blends.
    get restAmount() {
      return active ? 0 : signals.values[9]
    },
    get resolvedStyle() {
      return character.style
    },
    get style() {
      return character.inputs
    },
    get frameScale() {
      return character.scale * ratios.frame
    },
    get scale() {
      return character.scale
    },
    get distanceScale() {
      return character.distance
    },
    clipRate(c, t) {
      // Authored clips have their own time axis. Preserve it for a neutral
      // style and apply the relative difference in transition response.
      // Real-time steering still uses the full control response above.
      return (character.tempo(c, t) * rate(c, t, false)) / rate(c, t, false, defaultStyle)
    },
    get clip() {
      return active?.clip ?? current
    },
    get time() {
      return active?.status.elapsed ?? clock
    },
    get speed() {
      return (
        active?.status.speed ??
        pace *
          character.distance *
          character.tempo(current, clock) *
          crouchRate(low?.level ?? 0) *
          driveRate
      )
    },
    get facing() {
      return active?.status.heading ?? facing()
    },
    get heading() {
      return active?.status.heading ?? yaw + path.turn
    },
    get handling() {
      return path.value
    },
    set handling(value) {
      if (responsive) path.value = value
    },
    get position() {
      return pos
    },
  }
  if (detail || handTracks(root).length) {
    detail?.update()
    shapeHands(root, byName, null)
    for (const name of [
      'copyMotion',
      'perform',
      'tune',
      'fadeTo',
      'setGround',
      'reset',
      'step',
      'seek',
    ]) {
      const method = api[name]
      api[name] = (...args) => {
        const result = method(...args)
        detail?.update()
        shapeHands(root, byName, active?.status, low?.level, api.armDrive, api.style.relax)
        return result
      }
    }
  }
  motionState.set(api, () => ({
    clip: current.key,
    active: active?.snapshot(),
    flight: flight && { ...flight },
    impact: impact && { ...impact },
    entryArmDrive,
    low: low?.snapshot() ?? null,
    actionHeld,
    pos,
    outgoing,
    life: life.snapshot(),
    response: response.snapshot(),
    variation: variation.snapshot(),
    intent: intent.snapshot(),
    path: path.snapshot(),
    curve: curve.snapshot(),
    playing,
    clock,
    yaw,
    side,
    fade,
    blend,
    pace,
    driveRate,
    walkStop,
    walkSpan,
    longPlant,
    requestedJump,
    jumpHeld,
    turnRate,
    redirect,
    leanRate,
    leanSpeed,
    runIntent,
    look,
    bank,
    lookGoal,
    bankGoal,
    braking,
  }))
  return api
}
