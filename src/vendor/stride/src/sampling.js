// Interpolate the periodic channels of a gait on a common clock. Each
// loop repeats its first pose at the end. Both copies use the same tangent.
export function periodicFrame(clip, i, j, t) {
  if (!t || i === j || clip.kind !== 'Loop') return null
  const last = clip.travel.length - 1
  const g = 1 - t
  const p = -0.5 * g * g * t,
    q = -0.5 * g * t * t
  return {
    prev: i ? i - 1 : last - 1,
    i,
    j,
    next: j === last ? 1 : j + 1,
    p,
    u: g - 2 * p + q,
    v: t - 2 * q + p,
    q,
  }
}
export function component(a, k, n, w) {
  return (
    a[w.prev * n + k] * w.p + a[w.i * n + k] * w.u + a[w.j * n + k] * w.v + a[w.next * n + k] * w.q
  )
}
export function point(out, a, k, n, w) {
  return out.set(component(a, k, n, w), component(a, k + 1, n, w), component(a, k + 2, n, w))
}
// Keep one sign convention across the quaternion curve. A full spin
// with opposite end signs falls back to shortest-arc interpolation.
export function hemisphere(q) {
  function dot(i, j) {
    return q[i] * q[j] + q[i + 1] * q[j + 1] + q[i + 2] * q[j + 2] + q[i + 3] * q[j + 3]
  }
  for (let i = 4; i < q.length; i += 4) {
    if (dot(i - 4, i) < 0) for (let k = 0; k < 4; k++) q[i + k] = -q[i + k]
  }
  return dot(0, q.length - 4) > 0
}
export function orientation(out, a, w) {
  return out
    .set(component(a, 0, 4, w), component(a, 1, 4, w), component(a, 2, 4, w), component(a, 3, 4, w))
    .normalize()
}
