// Both keyboard adapters use the same gait. A second press after a short
// tap starts a sprint. Switching Shift keys mid-run is still a single hold.
export function keyboardPace() {
  const keys = new Set()
  const held = () => keys.has('ShiftLeft') || keys.has('ShiftRight')
  const shift = (code) => code === 'ShiftLeft' || code === 'ShiftRight'
  let first = -Infinity
  let sprint = false
  function cancelTap() {
    first = -Infinity
  }
  return {
    has: (code) => keys.has(code),
    press(e) {
      if (e.repeat || keys.has(e.code)) return
      if (shift(e.code)) {
        if (held()) cancelTap()
        else {
          const elapsed = e.timeStamp - first
          sprint = elapsed >= 0 && elapsed < 343
          first = sprint ? -Infinity : e.timeStamp
        }
      }
      keys.add(e.code)
    },
    release(e) {
      keys.delete(e.code)
      if (shift(e.code) && !held()) sprint = false
    },
    cancelTap,
    reset() {
      keys.clear()
      cancelTap()
      sprint = false
    },
    get run() { return held() },
    get sprint() { return sprint },
  }
}
