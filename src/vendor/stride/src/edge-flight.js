// A step off a high edge and a deliberate jump use separate launch
// velocities. Both land against the same geometry that owns the obstacle.
// Distances here are in world space. The pose comes from the actor's
// live hop / running leap / sprint bound, including its recovery stride.
const { abs, cos, sin, min, max, sqrt } = Math
const gravity = 9.81
const clamp = n => min(1,max(0,n))
const smooth = t => t*t*(3-2*t)

export function edgeFlight(actor, heightAt, options, jumping, advance = 0, pushOff = false) {
  // A drop can be upgraded until the push foot leaves the floor.
  // Keep the same origin and gather. Re-test the longer path first.
  const from = actor.inFlight
  if (from && (!jumping || from.kind !== 'drop' || actor.time >= from.takeoff)) return
  if (!actor.clips || actor.action || (!from && actor.clip.kind === 'Air') || actor.crouch > .18) return
  const moving = Number.isFinite(options.direction)
  const yaw = from?.yaw ?? (moving ? options.direction : actor.facing)
  if (cos(actor.facing-yaw) < .38 || (!moving && !jumping)) return
  const s=sin(yaw), c=cos(yaw), size=actor.scale
  const origin = from?.origin ?? actor.position
  const x = origin.x + s*advance, y = origin.y, z = origin.z + c*advance
  const ground = (u,v=0,baseline=y) => heightAt(x+s*u+c*v,z+c*u-s*v,baseline,size)
  const same = (a,b) => Number.isFinite(a) && abs(a-b)<.04*size
  if (!same(ground(0), y)) return
  const speed = actor.speed / size
  const name = from?.key ?? (speed > 5.55 ? 'Bound' : speed > 2.5 || pushOff ? 'Leap' : 'Hop')
  const clip = actor.clips.find(k=>k.key===name)
  if (!clip?.flight) return
  const [a,b] = clip.flight
  const flat = (b-a)/clip.rate
  const authored = (clip.travel[b][1]-clip.travel[a][1])*actor.distanceScale/flat
  const drive = min(1.16*authored,max((pushOff ? .925 : .82)*authored,actor.speed))
  const push = clip.travel[a][1]*actor.distanceScale
  const limit = from ? from.distance+.005*size : jumping ? moving ? push + 1.12*drive*flat : .86*size
    : (.85+.098*speed+.035*speed*speed)*size
  let edge = 0
  const step = min(.076*size,limit/5)
  for (let f=step; f<=limit+step; f+=step) {
    const h=ground(f)
    if (!Number.isFinite(h) || h-y>.104*size) return
    if (y-h<.135*size) continue
    let lo=f-step, hi=f
    for (let k=0;k<9;k++) {
      const p=(lo+hi)/2
      if (same(ground(p),y)) lo=p
      else hi=p
    }
    edge=(lo+hi)/2
    break
  }
  if (!edge || edge>limit) return
  const ready = jumping || edge <= min(push + .058*size, (.41 + .103*speed)*size)
  const clearance = from ? from.push : jumping ? min(push,max(0,edge-.084*size)) : max(0,edge-.026*size)
  // Keep the takeoff pose and a short transfer from the live support
  // foot even when the button is pressed at the very last moment.
  const takeoff = a/clip.rate
  const lead = from ? from.lead : jumping ? min(takeoff,max(.093,clearance/max(1.6,actor.speed),name==='Hop'?.208:.11))
    : min(takeoff,max(.098,clearance/max(1.75,actor.speed)))
  const start = takeoff-lead
  // A flat-ground clip already has its own arc. Recover its equivalent
  // launch speed and solve the descending intersection with each top.
  const lift = jumping ? .5*gravity*flat : min(.66,.31+.083*speed)
  const maxDrop = options.maxDrop ?? 3.2 * size
  if (!Number.isFinite(maxDrop) || maxDrop<=0) return
  const maxTime=(lift+sqrt(lift*lift+2*gravity*maxDrop))/gravity
  // The root can be beyond the lip while the trailing shoe is still
  // above the old support. Clear the length of that leg by the time
  // the jumping arc crosses the original floor on the way down.
  const heel = name === 'Hop' ? .43 : name === 'Leap' ? .66 : .63
  const minimum = (edge - clearance + heel * size) / flat
  const velocity = jumping ? max(drive,minimum)
    : max(1.44*size,min(actor.speed,1.14*authored))
  const width=.208*size
  let current
  for (const factor of [1,.94,1.07,.84,.74,.62]) {
    const v=velocity*factor
    if (jumping && v<minimum-.002*size) continue
    // Trace the whole arc first. A second raised pad or a missing
    // floor cannot be ignored just because the intended end is clear.
    const n=Math.ceil(maxTime*v/(.065*size))
    let floor, duration
    for (let i=1;i<=n;i++) {
      const time=i*maxTime/n
      const foot=y+time*(lift-.5*gravity*time)
      const at=clearance+time*v
      const h=ground(at,0,foot)
      if (!Number.isFinite(h) || h>y+.04*size) break
      if (foot>h || time<lift/gravity) continue
      floor=h
      duration=(lift+sqrt(lift*lift+2*gravity*(y-floor)))/gravity
      break
    }
    // Crossing a gap can end at the same elevation. A passive walk-off
    // still requires a lower surface and cannot jump across on its own.
    if (!Number.isFinite(floor) || y-floor<(jumping ? 0 : .13*size) || y-floor>maxDrop) continue
    const range=clearance+duration*v
    if (range<edge+.27*size) continue
    let fits=true
    for (const side of [-width,0,width]) {
      for (const forward of [-.222,0,.24,.43]) {
        if (!same(ground(range+forward*size,side),floor)) fits=false
      }
      for (let i=1;i<12;i++) {
        const t=duration*i/12
        const h=ground(clearance+t*v,side)
        if (!Number.isFinite(h) || h>y+t*(lift-.5*gravity*t)+.057*size) fits=false
      }
    }
    if (!fits) continue
    const plan = {
      kind: jumping?'jump':'drop', key:name, yaw, scale:size, start, takeoff, flat, lead,
      distance:edge, height:y-floor, duration:lead+duration, flight:duration,
      origin:{x,y,z}, landing:{x:x+s*range,y:floor,z:z+c*range},
      push:clearance, speed:v, lift, incoming:from?.incoming ?? min(actor.speed,2*clearance/lead),
      gatherSpeed:from?.speed ?? v,
    }
    if (!options.clear || options.clear(plan)) {
      current = ready ? plan : { prepare:true, edge, yaw }
      break
    }
  }
  // A tap just before the last running step can otherwise choose the
  // alley floor on one phase and the opposite roof on the next. Only
  // hold a request if a complete, reachable arc is available ahead.
  if (jumping && !advance && !from && !pushOff && moving && speed > 2.5 &&
      (!current || current.height > .72*size)) {
    for (const seconds of [.065,.13,.195,.235]) {
      const forward = actor.speed * seconds
      if (forward > edge - .28*size) break
      const later = edgeFlight(actor,heightAt,options,true,forward)
      if (later && later.height <= .68*size &&
          Math.abs(later.distance + forward - edge) < .035*size)
        return { prepare:true, jump:true, edge, yaw, landing:later.landing }
    }
  }
  // If braking at the lip just took the runner below takeoff speed,
  // test a final planted push. Use it only to reach another deck. A
  // walk, standing hop or ordinary descent retains its original range.
  if (jumping && moving && options.walk === false && !advance && !from && !pushOff &&
      speed >= 2 && speed < 4.25 && edge <= 1.36*size && (!current || current.height > .72*size)) {
    const reach = edgeFlight(actor,heightAt,options,true,0,true)
    if (reach && reach.height <= .68*size) return reach
  }
  return current
}

// A downward step unloads the rear shoe later than the hip. Retain
// support at the lip until each sole sample has swept past it, then let
// the bent knee extend. No lift is added to the body or recovery stride.
export function clearLip({plan,elapsed},legs) {
  const {origin,yaw,lead,distance,scale,speed} = plan
  if (elapsed < lead - .07 || elapsed > lead + 1.22*scale/speed) return
  const x = sin(yaw), z = cos(yaw)
  for (const leg of legs.pair) {
    let lift = 0
    const point = leg.target
    for (const {node,offset} of leg.probes) {
      point.copy(offset).applyMatrix4(node.matrixWorld)
      const past = (point.x-origin.x)*x + (point.z-origin.z)*z - distance
      if (past>.285*scale || point.y>=origin.y) continue
      const release = 1-smooth(clamp(past/(.285*scale)))
      lift = max(lift, (origin.y-point.y)*release)
    }
    if (lift<=.0001) continue
    point.setFromMatrixPosition(leg.foot.matrixWorld)
    point.y+=min(.19*scale,lift)
    legs.solve(leg,true)
  }
}


// The authored clip already absorbs a level landing. Add only the load from
// falling farther. Each pulse is in seconds relative to the actual impact,
// so the response can finish through a stop, turn or change of gait.
export function cushionLanding(rotate, impact) {
  const t=impact.time
  const force=impact.weight
  const ease=(a,b)=>smooth(clamp((t-a)/(b-a)))
  const legs=force*ease(-.016,.097)*(1-ease(.097,.297))
  const brace=force*ease(-.218,-.022)*(1-ease(-.022,.178))
  const pitch=force*ease(-.043,.128)*(1-ease(.128,.339))
  const settle=force*ease(.026,.15)*(1-ease(.15,.346))
  const catchAngle=18.4*pitch+3.7*brace
  rotate('Spine',.53*catchAngle)
  rotate('Spine1',.31*catchAngle)
  rotate('Spine2',.16*catchAngle)
  rotate('Neck',-7.4*settle-1.9*brace)
  rotate('Head',-3.9*settle)
  // Open both shoulders slightly for balance, letting the forearms lag the
  // chest on compression and swing back into step on recovery.
  for (const side of [1,-1]) {
    const arm=side>0?'Left':'Right'
    rotate(arm+'Arm',-4.3*brace+6.7*pitch,0,side*(6.5*brace+3.3*settle))
    rotate(arm+'ForeArm',5.6*brace-8.3*settle)
  }
  return .133*legs
}

// Drive the clip on the real flight interval. Keep camera support smooth
// and put the ballistic difference on the pelvis, without shifting the
// feet after contact or slowing the ground recovery.
export function sampleFlight(plan,t) {
  const {origin,yaw,lead,flat,flight,height,push,speed,lift} = plan
  const u = clamp(t/lead)
  const v = clamp((t-lead)/flight)
  const clock = plan.start + lead*u + flat*v + max(0,t-plan.duration)
  const ratio = min(plan.gatherSpeed ?? speed,2*push/lead)
  const gather = push*smooth(u) + lead*u*(1-u)*((1-u)*plan.incoming-u*ratio)
  const at = gather+speed*max(0,t-lead)
  const base = -height*smooth(v)
  const ballistic = flight*v*(lift-.5*gravity*flight*v)
  const authored = .5*gravity*flat*flat*v*(1-v)
  return {
    clock, x:origin.x+sin(yaw)*at, z:origin.z+cos(yaw)*at, y:origin.y+base,
    hip:ballistic-authored-base, lift:ballistic-base,
  }
}
