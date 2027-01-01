// Supply the solid collision objects once. The controller uses their
// tops for support and their sides for blocking. Nothing needs climb tags.
import { Box3, Matrix3, Raycaster, Vector3 } from 'three'

const { abs, min, max, cos, sin, PI } = Math
const ring = Array.from({length: 12}, (_, i) => [cos(i * PI / 6), sin(i * PI / 6)])
const span = 4
const cell = v => Math.floor(v / span)
const key = (x,z) => x + ',' + z
const flat = () => 0
const roundoff = .00001

// Supported shapes are world-space boxes, simple measured footprints
// and real Three meshes. A mesh's bounds are only the broad phase.
// An overhang does not magically turn empty space beside it into a box.
export function createSolidWorld(solids, options = {}) {
  const floor = options.heightAt ?? flat
  if (typeof floor !== 'function') throw new TypeError('heightAt must be a function.')
  if (options.maxDrop != null && !(Number.isFinite(options.maxDrop) && options.maxDrop >= 0))
    throw new RangeError('maxDrop is a nonnegative distance in metres.')
  const ray = new Raycaster(new Vector3(), new Vector3(0, -1, 0))
  const normal = new Vector3()
  const normalMatrix = new Matrix3()
  const hits = []
  const grid = new Map()
  const large = []
  let list = solids
  function register(entry) {
    const {x0,x1,z0,z1,top} = entry
    if (![x0,x1,z0,z1,top].every(Number.isFinite) || x1 <= x0 || z1 <= z0)
      throw new RangeError('Each solid needs finite, nonempty horizontal bounds and a top height.')
    const left = cell(x0), right = cell(x1), near = cell(z0), far = cell(z1)
    if ((1+right-left)*(1+far-near)>4096) {
      large.push(entry)
      return
    }
    for (let i=left; i<=right; i++) for (let j=near; j<=far; j++) {
      const id = key(i,j)
      if (!grid.has(id)) grid.set(id,[])
      grid.get(id).push(entry)
    }
  }
  function add(o, enabled = true) {
    if (o?.solid === false || o?.userData?.solid === false) return
    const climb = enabled && o?.climbable !== false && o?.userData?.climbable !== false
    if (o?.isObject3D) {
      if (o.isMesh) {
        const g = o.geometry
        if (!g.boundingBox) g.computeBoundingBox()
        const bounds = o.isInstancedMesh || o.isSkinnedMesh
          ? new Box3().setFromObject(o) : g.boundingBox.clone().applyMatrix4(o.matrixWorld)
        const {min:lo,max:hi} = bounds
        const m = o.matrixWorld.elements
        const box = g.type === 'BoxGeometry' && !o.isInstancedMesh && !o.isSkinnedMesh &&
          abs(m[1])+abs(m[4])+abs(m[6])+abs(m[9]) < 1e-7 && (abs(m[2])+abs(m[8]) < 1e-7 ||
          abs(m[0])+abs(m[10]) < 1e-7)
        if (!bounds.isEmpty() && hi.x>lo.x && hi.z>lo.z)
          register({x0:lo.x,x1:hi.x,z0:lo.z,z1:hi.z,top:hi.y,low:lo.y,climb,mesh:box?null:o})
      }
      for (const child of o.children) add(child,climb)
    } else if (o?.isBox3) {
      register({x0:o.min.x,x1:o.max.x,z0:o.min.z,z1:o.max.z,top:o.max.y,low:o.min.y,climb})
    } else if (o && typeof o === 'object') {
      register({x0:o.minX,x1:o.maxX,z0:o.minZ,z1:o.maxZ,top:o.top,low:o.base??-Infinity,climb})
    } else throw new TypeError('Pass solid meshes, groups, Box3s or measured bounds.')
  }
  function refresh(next = list) {
    list = next
    grid.clear()
    large.length = 0
    for (const o of Array.isArray(list) ? list : [list]) {
      o?.updateWorldMatrix?.(true,true)
      add(o)
    }
  }
  refresh()
  let allowed = true
  function heightAt(x,z,y=0,size=1) {
    let height = floor(x,z,y)
    allowed = true
    const entries = grid.get(key(cell(x),cell(z)))
    const count = entries?.length ?? 0
    for (let i=0; i<count+large.length; i++) {
      const b = i<count ? entries[i] : large[i-count]
      if (x<b.x0 || x>b.x1 || z<b.z0 || z>b.z1 || b.low > y + 1.79*size ||
          (Number.isFinite(height) && b.top<height-roundoff)) continue
      let value = b.top, ok = b.climb
      if (b.mesh) {
        hits.length = 0
        ray.ray.origin.set(x,b.top+.01,z)
        ray.far = b.top-b.low+.02
        ray.intersectObject(b.mesh,false,hits)
        if (!hits.length) continue
        const h = hits[0]
        value = h.point.y
        if (h.face) {
          normalMatrix.getNormalMatrix(b.mesh.matrixWorld)
          normal.copy(h.face.normal).applyNormalMatrix(normalMatrix)
          if (normal.y < .8) ok = false
        }
      }
      if (!Number.isFinite(height) || value>height+roundoff) {
        height = value
        allowed = ok
      } else if (abs(value-height)<=roundoff && !ok) allowed = false
    }
    return Number.isFinite(height) ? height : null
  }
  heightAt.canClimb = (x,z,y,size) => {
    const h = heightAt(x,z,y,size)
    return h !== null && allowed && (options.canClimb?.(x,z,y,h) ?? true)
  }
  // A shelf can be clear of the ground while leaving insufficient
  // headroom on the crate underneath. Recheck at the new elevation.
  function clear(plan) {
    if (plan.landing && plan.height && plan.kind !== 'vault') {
      const { x,y,z } = plan.landing
      for (const [i,j] of [[0,0],[1,0],[-1,0],[0,1],[0,-1]]) {
        const h = heightAt(x+i*.211*plan.scale,z+j*.211*plan.scale,y,plan.scale)
        if (h === null || abs(h-y)>.114*plan.scale) return false
      }
    }
    return options.clear?.(plan) ?? true
  }
  // When terrain fitting is enabled, the support can be a prop rather
  // than the terrain beneath it. Never snap up the wall from the side.
  // A tread can be more than 11.5 cm above the foot circle at its
  // opposite side. Only extend support for the registered grade. A
  // separate box, the side of the stair, or a missing floor still blocks.
  function onGrade(x,z,h,y,size) {
    if (h===null || !floor.treads?.near?.(x,z,h) || abs(h-y)>.48*size) return false
    return abs(h-floor(x,z,y))<roundoff
  }
  function support(x,z,y,size) {
    const h = heightAt(x,z,y,size)
    if (h === null) return null
    return abs(h-y) <= .115*size || onGrade(x,z,h,y,size) ? h : y
  }
  // The selected traversal owns its path. During free movement retain
  // room for the push foot on either side of a step, sliding at walls.
  function collide(a, before) {
    if (a.action || a.inFlight) return
    const p = a.position
    if (p.x===before.x && p.z===before.z) return
    // A continuous grade may change height by more than two centimetres
    // per tick. Walls on the flight must still constrain a running stride.
    const onStairs = floor.treads && onGrade(p.x,p.z,p.y,before.y,a.scale) &&
      onGrade(before.x,before.z,before.y,p.y,a.scale)
    if (abs(p.y-before.y)>.02 && !onStairs) return
    const pad = a.scale * .562, foot = a.scale * .301
    if (options.propsOnly) {
      const spans = b => p.x+pad>=b.x0 && p.x-pad<=b.x1 && p.z+pad>=b.z0 && p.z-pad<=b.z1
      if (!large.some(spans) && !ring.some(([x,z]) =>
        grid.get(key(cell(p.x+x*pad),cell(p.z+z*pad)))?.some(spans))) return
    }
    let margin = 1
    const canStand = (x,z) => {
      const h = heightAt(x,z,p.y,a.scale)
      if (h === null || abs(h-p.y)>.115*a.scale) return false
      for (const [dx,dz] of ring) {
        const above = heightAt(x+dx*pad*margin,z+dz*pad*margin,p.y,a.scale)
        if (above !== null && above-p.y>.5*a.scale) return false
        const sx=x+dx*foot*margin,sz=z+dz*foot*margin
        const edge = heightAt(sx,sz,p.y,a.scale)
        if (edge === null) return false
        if (abs(edge-p.y)>.115*a.scale && !(onGrade(x,z,h,p.y,a.scale) &&
             onGrade(sx,sz,edge,p.y,a.scale))) return false
      }
      return true
    }
    if (canStand(p.x,p.z)) return
    // An external spawn or a growing avatar can be closer than the pad.
    // Do not trap them inside the margin if they are moving out.
    if (!canStand(before.x,before.z)) {
      // Respect an existing tight gap. Cap the allowed intrusion at
      // that gap until the actor can take a full step away from it.
      // Quantize the safe margin so the same wall cannot creep closer.
      let lo=0, hi=1
      for (let i=0;i<13;i++) {
        margin=(lo+hi)*.5
        if (canStand(before.x,before.z)) lo=margin
        else hi=margin
      }
      margin=lo
      if (canStand(p.x,p.z)) return
    }
    const move = (x,z,dx,dz) => {
      let lo=0, hi=1
      for (let j=0;j<10;j++) {
        const u=(lo+hi)/2
        if (canStand(x+u*dx,z+u*dz))lo=u
        else hi=u
      }
      return lo
    }
    const dx=p.x-before.x, dz=p.z-before.z
    const u=move(before.x,before.z,dx,dz)
    p.x=before.x+dx*u
    p.z=before.z+dz*u
    if (canStand(before.x+dx,p.z)) p.x=before.x+dx
    else if (canStand(p.x,before.z+dz)) p.z=before.z+dz
    if (onStairs) p.y=floor(p.x,p.z,p.y)
    a.root.position.copy(p)
    a.root.updateMatrixWorld(true)
  }
  return {
    heightAt, refresh, support, maxDrop:options.maxDrop, clear, policy:options.policy,
    collide:options.collision===false ? undefined : collide,
  }
}
