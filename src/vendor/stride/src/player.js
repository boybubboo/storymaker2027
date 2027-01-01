// Drop-in input and chase camera for the Stride controller. The game owns
// the renderer and clock. Call player.update(seconds) before drawing.
import { Vector3 } from 'three'
import { chaseHeight, chaseTarget, shoulderFrame } from './chase.js'
import { createGamepadInput, mouseLook } from './input.js'
import { keyboardPace } from './keyboard-pace.js'
import { createSteering, pivotTempo, pivotView } from './steering.js'
import { createController, wrap } from './controller.js'

export function createPlayer(gltf, camera, canvas, options = {}) {
  const steering = createSteering()
  const pivot = pivotView()
  const shoulder = shoulderFrame(options.shoulderBias)
  const actor = createController(gltf, {
    style: options.style,
    size: options.size,
    groundAt: options.groundAt,
    articulation: options.articulation,
    responsive: options.responsive ?? true,
    handling: options.handling,
    minStride: options.minStride,
    autoTraverse: options.autoTraverse,
    solids: options.solids,
  })
  const input = { moving: false, run: false, sprint: false, air: false }
  const courseKeys = options.keymap === 'course'
  const pads = options.gamepad ? createGamepadInput(options.gamepad) : null
  const keys = keyboardPace(),
    focus = new Vector3()
  const listeners = new AbortController()
  const listen = (node, name, callback, extras) =>
    node.addEventListener(name, callback, { ...extras, signal: listeners.signal })
  const radius = options.distance ?? 3.65
  const follow = options.follow ?? 6.8
  let view = 0,
    pitch = 0.174,
    distance = radius
  let basis,
    drag,
    jump = false,
    coast = 0
  let stickX = 0,
    stickY = 0,
    runButton = false,
    sprintButton = false,
    widening = 0
  let inspect = false,
    comparison = 0,
    cameraOffset = 0,
    finishTurn = false,
    previousTurn,
    manualYaw = false
  const chase = chaseTarget()
  const reduced = canvas.ownerDocument?.defaultView?.matchMedia?.(
    '(prefers-reduced-motion: reduce)',
  )
  let floorY = actor.position.y
  function look(dt = 0, command) {
    // Ease the chase view out as the stride opens, without following footfalls.
    // In portrait, a profile sprint is wider than the normal view.
    // The inspection camera frames the selected angle through turns.
    const profile = Math.sin(inspect ? cameraOffset : view - actor.facing) ** 2
    const padding = Math.max(1, (0.395 + 0.36 * profile) / Math.max(0.18, camera.aspect || 1))
    const frameScale = comparison ? Math.max(actor.frameScale, comparison) : actor.frameScale
    const frame = inspect
      ? 1.09 + Math.max(0, frameScale - 1) * 0.88
      : 1 + (actor.frameScale - 1) * 0.74
    const boom = (distance + widening) * frame * padding
    const range = boom * Math.cos(pitch)
    focus.copy(actor.position)
    // Keep a stable horizon through each stride. Only lift the view for air.
    const rise = actor.byName.Hips.position.y - 1.07
    floorY += (actor.position.y - floorY) * (dt > 0 ? 1 - Math.exp(-dt * 14) : 1)
    focus.y =
      floorY -
      actor.crouch * 0.23 * actor.scale +
      (inspect ? 0.897 + 0.69 * (frameScale - 1) : 0.935 * actor.frameScale) +
      (actor.clip.kind === 'Air' || actor.action ? Math.max(0, rise) * 0.45 * actor.scale : 0)
    if (!inspect && options.responsive !== false) {
      const height = chaseHeight(actor)
      const orbit = drag || coast > 0 || finishTurn || reduced?.matches
      const width = 2 * boom * Math.tan(((camera.fov || 37) * Math.PI) / 360) * (camera.aspect || 1)
      chase(
        focus,
        dt,
        actor.position,
        height,
        drag ? 0 : 0.019,
        orbit ? null : { actor, command, yaw: view, width },
      )
    }
    if (!inspect && !comparison)
      shoulder.apply(focus, camera, actor, view, pitch, boom, reduced?.matches ? 0 : dt)
    camera.position
      .set(-Math.sin(view) * range, Math.sin(pitch) * boom, -Math.cos(view) * range)
      .add(focus)
    camera.lookAt(focus)
  }
  function clear() {
    keys.reset()
    steering.reset()
    pivot.clear()
    finishTurn = false
    actor.clearInput()
    pads?.reset()
    stickX = stickY = 0
    jump = runButton = sprintButton = false
    input.moving = input.run = input.sprint = input.air = false
    basis = drag = undefined
  }
  function reset(yaw = 0) {
    clear()
    actor.reset(yaw)
    cameraOffset = 0
    view = yaw
    pitch = 0.174
    distance = radius
    widening = 0
    coast = 0
    finishTurn = false
    manualYaw = false
    previousTurn = undefined
    look()
  }
  const controls = new Set([
    'KeyW',
    'KeyF',
    'KeyB',
    'KeyE',
    'KeyA',
    'KeyS',
    'KeyD',
    'ArrowUp',
    'ArrowLeft',
    'ArrowDown',
    'ArrowRight',
    'ShiftLeft',
    'ShiftRight',
    'Space',
    'KeyR',
  ])
  const lock = mouseLook(
    canvas,
    (dx, dy, free) => {
      pivot.clear()
      view -= dx * 0.00264
      if (dx) manualYaw = true
      pitch = Math.max(-0.035, Math.min(0.84, pitch + dy * 0.00214))
      if (inspect) cameraOffset = wrap(view - actor.facing)
      if (!free) basis = undefined
      coast = 0.68
      finishTurn = false
    },
    () => {
      drag = undefined
    },
  )
  if (courseKeys) {
    for (const code of ['KeyV', 'KeyQ', 'KeyC', 'KeyZ', 'KeyX', 'KeyL']) controls.add(code)
  }
  function smallMove(code) {
    if (!courseKeys || actor.action) return
    const turn = code === 'KeyQ' || code === 'KeyE'
    const left = code === 'KeyQ' || code === 'KeyZ' || code === 'KeyC'
    const req = {
      take: turn ? 'pivot' : code === 'KeyC' ? 'retreat' : 'shuffle',
      side: left ? 'left' : 'right',
    }
    if (turn) {
      req.angle = ((left ? 1 : -1) * Math.PI) / 2
      req.tempo = pivotTempo(actor)
    }
    const plan = actor.plan(req)
    if (!plan.ok) return
    const sample = actor.world?.heightAt ?? actor.groundAt
    if (sample && !turn) {
      const { x, y, z } = plan.landing
      const h = sample(x, z, y)
      if (!Number.isFinite(h) || Math.abs(h - y) > 0.025) return
    }
    if (options.autoTraverse?.clear && !options.autoTraverse.clear(plan)) return
    if (actor.perform(req) && turn) {
      pivot.accept(plan)
      previousTurn = actor.action.plan
      basis = pivot.direction(view)
      finishTurn = true
      coast = 0
    }
  }
  listen(window, 'keydown', (e) => {
    if (
      !controls.has(e.code) ||
      e.altKey ||
      e.ctrlKey ||
      e.metaKey ||
      e.target.closest?.('input:not([type=range]),textarea,select,[contenteditable=true]') ||
      (e.target.matches?.('input[type=range]') && !/^Key[WASDER]$/.test(e.code)) ||
      (e.code === 'Space' && e.target.closest?.('button'))
    )
      return
    e.preventDefault()
    if (e.repeat) return
    if (e.code === 'KeyR') return options.onReset ? options.onReset() : reset()
    if (e.code === 'KeyB') {
      if (!inspect && !comparison) shoulder.swap()
      return
    }
    if (courseKeys) {
      if (e.code === 'KeyL') return lock.toggle()
      if (['KeyQ', 'KeyE', 'KeyZ', 'KeyX', 'KeyC'].includes(e.code)) {
        keys.cancelTap()
        return smallMove(e.code)
      }
    }
    if (e.code === 'Space') jump = true
    keys.press(e)
  })
  listen(window, 'keyup', keys.release)
  listen(window, 'blur', clear)
  listen(document, 'visibilitychange', clear)
  listen(canvas, 'contextmenu', (e) => e.preventDefault())
  listen(canvas, 'pointerdown', (e) => {
    if (drag || lock.locked()) return
    pivot.clear()
    canvas.setPointerCapture(e.pointerId)
    finishTurn = false
    drag = { id: e.pointerId, x: e.clientX, y: e.clientY, free: e.button === 2 }
  })
  listen(canvas, 'pointermove', (e) => {
    if (drag?.id !== e.pointerId) return
    if (e.clientX !== drag.x) manualYaw = true
    view -= (e.clientX - drag.x) * 0.006
    if (inspect) cameraOffset = wrap(view - actor.facing)
    pitch = Math.max(-0.035, Math.min(0.84, pitch + (e.clientY - drag.y) * 0.004))
    drag.x = e.clientX
    drag.y = e.clientY
    if (!drag.free) basis = undefined
    coast = 0.72
  })
  listen(canvas, 'lostpointercapture', (e) => {
    if (drag?.id === e.pointerId) drag = undefined
  })
  listen(
    canvas,
    'wheel',
    (e) => {
      e.preventDefault()
      distance = Math.max(2.75, Math.min(8, distance * Math.exp(e.deltaY * 0.00085)))
    },
    { passive: false },
  )

  function update(seconds, command) {
    const dt = Math.min(Math.max(0, seconds), 0.15)
    const on = (a, b) => Number(keys.has(a) || keys.has(b))
    const pad = command ? null : pads?.read()
    if (pad?.center) {
      pivot.clear()
      finishTurn = true
      manualYaw = false
      coast = 0
      basis = undefined
    }
    if (pad?.lookX || pad?.lookY) {
      pivot.clear()
      if (pad.lookX) manualYaw = true
      view -= pad.lookX * dt * 3.38
      pitch = Math.max(-0.035, Math.min(0.84, pitch + pad.lookY * dt * 1.95))
      if (inspect) cameraOffset = wrap(view - actor.facing)
      basis = undefined
      finishTurn = false
      coast = 0.68
    }
    const dx = stickX + on('KeyD', 'ArrowRight') - on('KeyA', 'ArrowLeft') + (pad?.right || 0)
    const dz = stickY + on('KeyW', 'ArrowUp') - on('KeyS', 'ArrowDown') + (pad?.forward || 0)
    const moving = Math.hypot(dx, dz) > 0.15
    // Latch the direction of the view until release so the chase camera
    // cannot feed its rotation back into a held turn or reversal.
    if (!moving) basis = undefined
    else if (basis === undefined) basis = pivot.direction(view)
    // Only keyboard compass changes need easing. A host command already
    // contains world-space movement, so pass its exact vector through.
    if (command) steering.reset()
    const vector = command ?? steering.move(
      { right: dx, forward: dz, analog: !!(stickX || stickY || pad?.right || pad?.forward) },
      basis ?? view, actor, dt,
    )
    input.moving = command ? Math.hypot(command.x || 0, command.z || 0) > 0.15 : moving
    input.sprint = command
      ? !!command.sprint
      : sprintButton || !!pad?.sprint || keys.sprint || (courseKeys && keys.has('KeyV'))
    input.run =
      input.sprint ||
      (command ? !!command.run : runButton || !!pad?.run || keys.run || (!courseKeys && keys.has('KeyE')))
    const drive = {
      x: vector.x || 0,
      z: vector.z || 0,
      run: input.run,
      sprint: input.sprint,
      effort: command?.effort ?? pad?.effort ?? 1,
      brakeTravel: command?.brakeTravel,
      brakeLeft: command?.brakeLeft,
      lookDown: command?.lookDown,
      jump: jump || !!command?.jump || !!pad?.jump,
      traverse: command ? !!command.traverse : keys.has('Space') || !!pad?.traverse,
      ...((command ? command.crouch : keys.has('KeyF') || !!pad?.crouch)
        ? { crouch: command?.crouch ?? true }
        : {}),
      ...(command?.action ? { action: command.action } : {}),
      ...(command?.stopDistance != null ? { stopDistance: command.stopDistance } : {}),
    }
    actor.step(dt, drive)
    input.air = actor.clip.kind === 'Air'
    const fast = Math.max(0, Math.min(1, (actor.speed - 4.96) / 2.04))
    widening +=
      (fast * fast * (3 - 2 * fast) * (options.sprintPullback ?? 0.2) - widening) *
      (1 - Math.exp(-dt * 4.6))
    jump = false
    coast = Math.max(0, coast - dt)
    // A deliberate pivot is allowed to swing the camera, but a drag
    // during that same pivot must keep the new view after release.
    const turn = actor.action?.kind === 'turn' ? actor.action.plan : undefined
    if (!drag && turn && turn !== previousTurn) {
      finishTurn = true
      if (!inspect) pivot.accept(turn)
    }
    previousTurn = turn
    const chase = command || options.responsive === false || (dz > 0.24 && Math.abs(dx) < 0.18 * dz)
    if (pivot.active && !drag && !inspect) {
      view = pivot.follow(view, actor, dt)
      finishTurn = pivot.active
    } else if (!drag && (inspect || (((!manualYaw && input.moving && chase) || finishTurn) && coast === 0))) {
      const change =
        wrap(
          (!command && !finishTurn && !inspect && options.responsive !== false
            ? (basis ?? actor.facing)
            : actor.facing) +
            (inspect ? cameraOffset : 0) -
            view,
        ) *
        (1 - Math.exp(-(inspect ? 9.2 : follow) * dt))
      view += Math.min(4 * dt, Math.max(-4 * dt, change))
      if (finishTurn && !actor.action && Math.abs(wrap(actor.facing - view)) < 0.001)
        finishTurn = false
    }
    look(dt, drive)
    return drive
  }
  reset()
  return {
    actor,
    get shoulderBias() {
      return shoulder.bias
    },
    set shoulderBias(value) {
      shoulder.bias = value
    },
    swapShoulder: shoulder.swap,
    tune(values) {
      const value = actor.tune(values)
      look()
      return value
    },
    frameWith(second) {
      comparison = second?.scale || 0
      look()
    },
    inspect(on) {
      pivot.clear()
      finishTurn = false
      inspect = !!on
      manualYaw = false
      cameraOffset = 0
      view = actor.facing
      pitch = on ? 0.125 : 0.174
      if (!on) coast = 0
      look()
    },
    viewAt(angle) {
      pivot.clear()
      finishTurn = false
      cameraOffset = angle
      manualYaw = true
      view = actor.facing + angle
      pitch = 0.12
      look()
    },
    clearInput: clear,
    toggleMouseLook: lock.toggle,
    releaseMouseLook: lock.release,
    update,
    reset,
    input,
    steer(right, forward) {
      stickX = right
      stickY = forward
    },
    run(held) {
      runButton = !!held
    },
    sprint(held) {
      sprintButton = !!held
    },
    jump() {
      jump = true
    },
    dispose() {
      lock.dispose()
      listeners.abort()
      clear()
    },
  }
}
