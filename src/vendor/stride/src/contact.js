// Optional, debounced contact events from the solved foot. They follow the
// pose through a redirect or rate change without a second animation clock.
import { Vector3 } from 'three'
export function footContacts(actor, listener, skin) {
  const legs = ['Left', 'Right'].map((name, i) => ({
    side: name.toLowerCase(),
    skin: skin?.legs[i],
    armed: false,
    point: new Vector3(),
    probes: actor.soleMarkers
      .filter(([k]) => k.startsWith(name))
      .map(([k, xyz]) => ({
        node: actor.byName[k],
        local: new Vector3(...xyz),
        p: new Vector3(),
      })),
  }))
  function reset() {
    for (const l of legs) l.armed = false
  }
  function update() {
    actor.root.updateMatrixWorld(true)
    for (const leg of legs) {
      let gap = Infinity
      for (const probe of leg.probes) {
        const p = probe.p.copy(probe.local).applyMatrix4(probe.node.matrixWorld)
        const h = actor.supportAt(p.x, p.z)
        const dy = p.y - (Number.isFinite(h) ? h : actor.position.y)
        if (dy < gap) {
          gap = dy
          leg.point.copy(p)
        }
      }
      if (gap > 0.027 * actor.scale) leg.armed = true
      if (!leg.armed || gap > 0.009 * actor.scale) continue
      leg.armed = false
      // Copy only on impact so an audio or effects queue can retain it.
      listener({
        side: leg.side,
        position: (leg.skin?.contact ?? leg.point).clone(),
        clip: actor.clip.key,
        speed: actor.speed,
      })
    }
  }
  return { update, reset }
}
