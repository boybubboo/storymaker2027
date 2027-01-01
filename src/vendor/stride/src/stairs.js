// A staircase has two different support surfaces. The centre of mass tracks
// a continuous grade. The heel, ball and toe bear weight on horizontal treads.
export function stairGround({
  origin = [0, 0, 0],
  yaw = 0,
  rise = 0.15,
  tread = 0.38,
  width = 3,
  count,
  landing = Infinity,
  groundAt = () => 0,
} = {}) {
  if (
    !Array.isArray(origin) || origin.length !== 3 || !origin.every(Number.isFinite) ||
    !Number.isFinite(yaw) || ![rise, tread, width].every((n) => Number.isFinite(n) && n > 0) ||
    !Number.isSafeInteger(count) || count < 1 || typeof landing !== 'number' || !(landing >= 0) ||
    typeof groundAt !== 'function'
  ) throw new RangeError('Set a valid stair origin, heading, dimensions and positive tread count.')
  const [x0, y0, z0] = origin
  const {sin, cos, max, min, abs, floor} = Math
  const s = sin(yaw), c = cos(yaw)
  if (!Number.isFinite(count*tread + count*rise + y0)) throw new RangeError('Stair flight is too large.')
  const steep = max(0, min(1, (rise/tread-.22)/.14))
  const end = count * tread + landing
  if (Number.isFinite(landing) && !Number.isFinite(end)) throw new RangeError('Landing is too large.')
  const epsilon = 1e-8 * min(tread, width)
  const u = (x,z) => (x - x0)*s + (z - z0)*c
  function local(x,z) {
    const along = u(x,z)
    return abs((x-x0)*c-(z-z0)*s) <= width*.5+epsilon && along >= -tread-epsilon && along <= end+epsilon
  }
  const lower = groundAt.treads
  function contains(x,z) { return local(x,z) || !!lower?.contains(x,z) }
  // Terrain samples just off the lowest tread still inform slope and
  // clearance as the heel passes the start of a flight.
  function near(x,z,y) {
    const along=u(x,z)
    return local(x,z) || (along>=-tread-1 && along< -tread &&
      abs((x-x0)*c-(z-z0)*s)<=width*.5 && abs(y-y0)<.01) || !!lower?.near(x,z,y)
  }
  function height(x,z,y) {
    if (!local(x,z)) return groundAt(x,z,y)
    const q = u(x,z) / tread + .5
    // Blend the pitch into the landing over one tread.
    const level = q < .5 ? .5 * max(0, q+.5)**2 :
      q > count-.5 ? count - .5 * max(0, count-q+.5)**2 : q
    return y0 + rise * level
  }
  function surface(x,z,y) {
    if (!local(x,z)) return lower ? groundAt.surface(x,z,y) : groundAt(x,z,y)
    return y0 + rise * max(0, min(count, floor(u(x,z)/tread+1e-8)+1))
  }
  function foot(x,z,y,swing,fast) {
    if (!local(x,z)) return lower ? lower.foot(x,z,y,swing,fast) : y
    // A separate solid on the staircase can support the shoe instead.
    if (y > height(x,z,y)+rise*.84) return y
    const along = max(-tread, u(x,z))
    const i = floor(along/tread)+1
    if (i>=count) return y0 + rise*count
    const fraction = 1 - (i*tread-along)/tread
    // Lift in front of the riser. The same profile delays the heel's
    // descent until it has passed the edge on the way down.
    const load=steep+(1-steep)*fast
    const span=.21*(1-load) + (min(.12,.022/tread)+.34*swing)*load
    const t = max(0, 1+(fraction-1)/span)
    const contact = t*t*(3-2*t)
    const arc = fraction*(load+(1-load)*fraction*(3-2*fraction))
    return y0 + rise * (max(0,i)+contact + (arc-contact)*swing)
  }
  function swing(x,z,room,speed,normal,fast) {
    if (!local(x,z)) return lower?.swing?.(x,z,room,speed,normal,fast) ?? normal
    const p=min(1,max(0,(room-.001)/.121,(speed-.24)/4.6))
    const moving = min(1,max(0,(speed-.2)/1.87))
    const lifted = max(normal, moving*moving*(3-2*moving))
    const walk = normal + steep*(lifted-normal)
    return walk + fast*(p*p*(3-2*p)-walk)
  }
  function pitch(x,z,fast) {
    const edge = min(u(x,z) + tread, end - u(x,z), width*.5 - abs((x-x0)*c-(z-z0)*s))
    return max((steep+(1-steep)*fast)*max(0,min(1,1+edge/.52)), lower?.pitch(x,z,fast) ?? 0)
  }
  return Object.assign(height, {surface, treads:{contains,near,foot,swing,pitch}})
}
