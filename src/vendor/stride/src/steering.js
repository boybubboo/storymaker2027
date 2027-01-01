// Convert a controller's local W/A/S/D axes to world-space movement.
// There is no actor-position or root-rotation correction here. Stride keeps
// ownership of matching, foot contacts, landing and reversing direction.
const {atan2,abs,sin,cos,hypot,min,max,exp}=Math
const wrap=v=>atan2(sin(v),cos(v))
const bounded=(v,m)=>max(-m,min(m,v))
const clamp=v=>max(0,min(1,v))

export function createSteering(){
 let bearing=0,last=0,velocity=0,empty=.25,active=false
 function reset(){
   active=false;velocity=0;empty=.25
 }
 // Critically damp changes between discrete directions in the player's
 // frame. Mouse turns belong to the camera, not this filter.
 function move(cmd,basis,actor,dt){
   const f=cmd.forward||0,r=cmd.right||0
   const length=min(1,hypot(f,r))
   if(length<1e-6){
     empty+=dt
     if(empty>.064)reset()
     return {...cmd,x:0,z:0}
   }
   const target=atan2(-r,f)
   const mismatch=abs(wrap(target-last))
   const digital=!cmd.analog&&(abs(f)<.00001||abs(r)<.00001||abs(abs(f)-abs(r))<.00001)
   const fraction=clamp(actor?.handling??1)
   // Quarter-turn clips, instant reversals and first steps need the real
   // target immediately. Never hold the last key through a release.
   if(!active||!digital||mismatch>1.08||dt>.18||!fraction||
      abs(wrap(target-bearing))>1.53||actor?.action){
     bearing=target
     velocity=0
   }else{
     const style=actor?.resolvedStyle
     const speed=clamp((actor?.speed||0)/7.1)
     const frequency=(11.8-2.9*speed)*(1+.16*(style?.response||0)-.09*(style?.weight||0))
     const gap=wrap(bearing-target)
     const k=velocity+frequency*gap
     const decay=exp(-frequency*dt)
     bearing=target+(gap+k*dt)*decay
     velocity=(velocity-frequency*k*dt)*decay
     if(abs(bearing-target)+abs(velocity)<.00002){bearing=target;velocity=0}
   }
   last=target;empty=0;active=true
   const angle=basis+target+fraction*wrap(bearing-target)
   return {...cmd,x:sin(angle)*length,z:cos(angle)*length}
 }
 return {move,reset}
}

// A heavier actor takes a fraction longer to move the trailing foot.
// This only changes the duration of an explicit, planted quarter-turn.
export function pivotTempo(actor){
 const style=actor?.resolvedStyle
 return min(1,max(.765,.86-.083*(style?.weight||0)+.036*(style?.response||0)))
}

// Forward input uses the exit angle as soon as a turn is accepted. The
// camera catches up to the actual body. A fresh drag cancels follow at once.
export function pivotView(){
 let exit=null,velocity=0
 function clear(){exit=null;velocity=0}
 function accept(plan){
   if(plan?.take!=='pivot')return
   exit=wrap(plan.yaw+plan.angle)
   velocity=0
 }
 function follow(heading,actor,dt){
    if(exit===null||dt<=0)return heading
    const planted=actor?.action?.plan?.take==='pivot'
    const target=planted?actor.facing:exit
    let remaining=dt
    while(remaining>1e-8){
      const step=min(remaining,1/120)
      // When the camera already leads the shoulders after an oblique
      // climb, let the body catch up. A quarter turn must never start
      // with a correction in the opposite direction.
      const travel=wrap(exit-heading), lag=wrap(heading-target)
      const gap=travel>0?max(-travel,min(0,lag)):min(-travel,max(0,lag))
      const spring=11.85,decay=exp(-spring*step)
      const k=velocity+spring*gap
      const next=bounded((velocity-spring*k*step)*decay,2.76)
      const proposed=(next+velocity)*.5*step
      const delta=bounded(proposed,abs(travel))
      velocity=delta===proposed?next:0
      heading=wrap(heading+delta)
      remaining-=step
    }
    if(!planted&&abs(wrap(heading-exit))<.0025&&abs(velocity)<.034){
      const exact=exit
      clear()
      return exact
    }
    return heading
 }
 return {accept,clear,follow,get active(){return exit!==null},direction:heading=>exit??heading}
}
