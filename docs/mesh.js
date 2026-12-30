// Flat-shaded modelling tools. All dimensions are in scene units.
import {Mesh,Group,Box,Cylinder,Plane,Geometry,Attribute,Basic,Lambert,Vec3,Texture,Nearest,SRGB} from './renderer.js?v=170'
const materials = new Map()
export function paint(color,unlit=false){
  if(typeof color==='object')return color
  const key=color+unlit
  if(!materials.has(key))materials.set(key,new (unlit?Basic:Lambert)({color,side:2}))
  return materials.get(key)
}
export const glow=color=>paint(color,true)
export function add(g,o,x=0,y=0,z=0){
  g.add(o);o.position.set(x,y,z);return o
}
export const group=(g,...xyz)=>add(g,new Group(),...xyz)
export const mesh=(g,material,geometry,...xyz)=>add(g,new Mesh(geometry,paint(material)),...xyz)
export const box=(g,m,x,y,z,w,h,d)=>mesh(g,m,new Box(w,h,d),x,y,z)
export function panel(g,x,y,z,w,h,pixels,draw){
  const c=document.createElement('canvas')
  c.width=pixels;c.height=Math.round(pixels*h/w)
  const map=new Texture(c)
  map.minFilter=map.magFilter=Nearest
  map.generateMipmaps=false;map.colorSpace=SRGB
  const plane=mesh(g,new Basic({map}),new Plane(w,h),x,y,z)
  const update=fn=>{fn(c.getContext('2d'),c.width,c.height);map.needsUpdate=true}
  update(draw)
  return {plane,update}
}
export function bar(o,a,b){
  const axis=new Vec3(...b).sub(new Vec3(...a))
  o.position.set(...a).addScaledVector(axis,.5)
  o.scale.y=axis.length()
  o.quaternion.setFromUnitVectors(new Vec3(0,1,0),axis.normalize())
  return o
}
export function rod(g,m,a,b,r,s=r,n=7){
  const geo=new Cylinder(s,r,1,n).toNonIndexed()
  geo.computeVertexNormals()
  return bar(mesh(g,m,geo),a,b)
}
export function poly(g,color,pts){
  const geometry=new Geometry()
  geometry.setAttribute('position',new Attribute(pts.flat(),3))
  geometry.computeVertexNormals()
  return mesh(g,color,geometry)
}
export function face(g,m,...p){
  const pts=[]
  for(let i=2;i<p.length;i++)pts.push(p[0],p[i-1],p[i])
  return poly(g,m,pts)
}
// Rows are height, half width, half depth and offsets along z and x.
export function shape(g,m,rows,n=10){
  const pts=[]
  let prev
  for(const [y,w,d,z=0,x=0] of rows){
    const row=Array.from({length:n},(_,i)=>{
      const a=(i+.5)*Math.PI*2/n
      return [x+w*Math.sin(a),y,z+d*Math.cos(a)]
    })
    if(prev)for(let i=0;i<n;i++){
      const j=(i+1)%n
      pts.push(prev[i],prev[j],row[i],row[i],prev[j],row[j])
    }
    prev=row
  }
  return poly(g,m,pts)
}
