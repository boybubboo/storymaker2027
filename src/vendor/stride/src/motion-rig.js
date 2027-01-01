import {Group, Bone, Matrix4, SkinnedMesh, Skeleton, BufferGeometry, BufferAttribute} from 'three'
import {createRig} from './rig.js'
import data from '../assets/driver.json' with {type:'json'}

// Shared immutable inputs let Stride cache motion matching features. Every
// player has a separate skeleton, style, outgoing blend and support history.
let animations
function decodeArray(value) {
 const raw=atob(value)
 const bytes=new Uint8Array(raw.length)
 for(let i=0;i<raw.length;i++)bytes[i]=raw.charCodeAt(i)
 return bytes.buffer
}
function decode() {
 const array=new Float32Array(decodeArray(data.floats))
 return data.clips.map(({duration,tracks})=>({
  duration,tracks:tracks.map(([name,a,b])=>({name,values:array.subarray(a,b)}))
 }))
}
const parser={json:{asset:{extras:data.extras},animations:data.clips.map(({extras})=>({extras}))}}
export function createMotionRig() {
 animations??=decode()
 const scene=new Group(),byName={}
 for(const {name,rotation,translation} of data.bones) {
  const b=byName[name]=new Bone()
  b.name=name
  if(rotation)b.quaternion.fromArray(rotation)
  if(translation)b.position.fromArray(translation)
 }
 for(const {name,children} of data.bones)for(const child of children)byName[name].add(byName[child])
 scene.add(byName.Hips)
 scene.updateMatrixWorld(true)
 const geo=new BufferGeometry()
 for(const name of ['position','normal','skinIndex','skinWeight']){
  const arrayType=name==='skinIndex'?Uint8Array:Float32Array
  geo.setAttribute(name,new BufferAttribute(new arrayType(decodeArray(data.skin[name])),name.startsWith('skin')?4:3))
 }
 const proxy=new SkinnedMesh(geo)
 const inverse=new Float32Array(decodeArray(data.skin.inverse))
 proxy.bind(new Skeleton(data.bones.map(b=>byName[b.name]),data.bones.map((_,i)=>new Matrix4().fromArray(inverse,i*16))),new Matrix4())
 proxy.normalizeSkinWeights()
 proxy.visible=false
 scene.add(proxy)
 return createRig({scene,animations,parser}, {ownSource:true, motionOnly:true})
}
