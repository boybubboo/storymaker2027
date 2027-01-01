// Standard Gamepad layout, positive right and forward. Nothing is held
// across an unplug. These functions also work with a virtual controller.
const { hypot, max, min, sign, abs } = Math
const clamp = (x) => min(1, max(0, x))
const finite = (v) => (Number.isFinite(v) ? v : 0)
function curve(value, dead = 0.132) {
  const u = clamp((abs(value) - dead) / (1 - dead))
  return sign(value) * u * (0.34 + 0.66 * u)
}

// Preserve the heel-to-toe travel of each stride. Blend cadence within
// a gait, with separate thresholds for entering and leaving a run.
export function stickMotion(right, forward, wasRunning = false) {
  const x = finite(right),
    z = finite(forward)
  const d = hypot(x, z)
  if (d < 0.185) return { right: 0, forward: 0, run: false, effort: 1 }
  const strength = min(1, d)
  const run = strength > (wasRunning ? 0.59 : 0.704)
  const effort = run
    ? 0.788 + 0.212 * clamp((strength - 0.59) / 0.41)
    : 0.738 + 0.445 * clamp((strength - 0.185) / 0.52)
  return { right: x / d, forward: z / d, run, effort }
}

export function createGamepadInput({ index } = {}) {
  let active,
    run = false,
    sprinting = false,
    wasSprint = false,
    wasCenter = false,
    wasAction = false
  function reset() {
    active = undefined
    run = sprinting = wasSprint = wasCenter = wasAction = false
  }
  function sample(pad) {
    if (!pad || pad.connected === false || pad.mapping !== 'standard') {
      reset()
      return null
    }
    if (active !== pad.index) reset()
    active = pad.index
    const held = (k) => !!pad.buttons?.[k]?.pressed
    const axes = pad.axes ?? []
    const stick = stickMotion(axes[0], -axes[1], run)
    run = stick.run
    if (!run) sprinting = false
    if (run && held(10) && !wasSprint) sprinting = !sprinting
    const jump = held(0) && !wasAction
    const center = held(11) && !wasCenter
    wasAction = held(0)
    wasCenter = held(11)
    wasSprint = held(10)
    const x = curve(finite(axes[2]))
    const y = curve(finite(axes[3]))
    return {
      ...stick,
      lookX: x,
      lookY: y,
      center,
      jump,
      traverse: held(0),
      crouch: held(1),
      sprint: sprinting || held(5),
      active: !!(stick.right || stick.forward || x || y || center || held(0) || held(1) || held(5)),
    }
  }
  function read() {
    // Embedding sites may disallow gamepad access.
    if (typeof document !== 'undefined' && (document.hidden || !document.hasFocus()))
      return sample(null)
    let pads
    try {
      pads = globalThis.navigator?.getGamepads?.()
    } catch {
      return sample(null)
    }
    if (!pads) return sample(null)
    if (index != null) return sample(pads[index])
    return sample(pads[active] ?? Array.from(pads).find((p) => p?.mapping === 'standard'))
  }
  return { read, sample, reset }
}

// Opt in from a click or keydown. Drag and touch still work if the host
// disallows pointer lock, or after the player releases with Escape.
export function mouseLook(canvas, move, change = () => {}) {
  const owner = canvas.ownerDocument
  const available = !!(
    owner?.addEventListener &&
    owner.exitPointerLock &&
    canvas.requestPointerLock
  )
  const locked = () => available && owner.pointerLockElement === canvas
  let previous = false,
    disposed = false
  const refresh = () => {
    const state = locked()
    if (state !== previous) change((previous = state))
  }
  const motion = (e) => {
    if (locked()) move(e.movementX, e.movementY, (e.buttons & 2) !== 0)
  }
  if (available) {
    owner.addEventListener('pointerlockchange', refresh)
    owner.addEventListener('mousemove', motion)
  }
  function release() {
    if (locked()) owner.exitPointerLock()
  }
  return {
    available,
    locked,
    release,
    async toggle() {
      if (disposed || !available) return false
      if (locked()) {
        release()
        return false
      }
      try {
        await canvas.requestPointerLock()
        if (disposed) release()
        return !disposed && locked()
      } catch {
        return false
      }
    },
    dispose() {
      disposed = true
      release()
      owner?.removeEventListener?.('mousemove', motion)
      owner?.removeEventListener?.('pointerlockchange', refresh)
    },
  }
}
