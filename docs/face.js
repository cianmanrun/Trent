import {neckline} from './neckline.js'
import {Basic,Geometry,Attribute,Texture} from './renderer.js?v=170'
import {mesh,shape} from './mesh.js'
import {heads} from './heads.js'

// Project the supplied portrait onto two sculpted heads. Pixel-to-world
// units are shared by the dental arch, the jaw pivot and the facial surface.
const U=1/196
const sat=x=>Math.max(0,Math.min(1,x))
const smooth=x=>sat(x)**2*(3-2*sat(x))
const bump=(x,y)=>Math.exp(-x*x-y*y)

export async function portraitMaterial(){
  const img=new Image()
  img.src=new URL('./duo.webp',import.meta.url).href
  await img.decode()
  const map=new Texture(img)
  map.colorSpace='srgb';map.needsUpdate=true
  return new Basic({map,side:2})
}

function surface(parent,mat,vertices,indices,tones){
  const geo=new Geometry()
  geo.setAttribute('position',new Attribute(new Float32Array(vertices*3),3))
  if(mat.map)geo.setAttribute('uv',new Attribute(new Float32Array(vertices*2),2))
  if(tones)geo.setAttribute('color',new Attribute(tones,3))
  geo.setIndex(indices)
  const obj=mesh(parent,mat,geo)
  obj.frustumCulled=false
  return geo.attributes
}

export function sculpt(parent,hot,mat){
  const {origin:[cx,cy],split,upper,lower,eyes}=heads[hot?1:0]
  const centerY=hot?534:528
  const centerX=hot?998:501
  // A volumetric occiput and a smaller nape under the forward-facing hair.
  shape(parent,hot?'#572f29':'#26192a',[
    [-.496,.21,.18,-.155],[-.17,.616,.536,-.072],[.285,.743,.672,-.02],
    [.691,.671,.612,0],[.926,.426,.472,.055],[1.03,.022,.04,.132]],12)
  const parts=[]
  function vertex([u,v,d],mandible){
    // Carry the far cheek around the smile. Evaluate the same field on
    // both sides of the lip seam and keep the portrait UVs unchanged.
    const volume=hot?smooth((u-1046)/48)*bump((v-518)/76,0):0
    const px=(u-cx+volume*11)*U,py=(cy-v)*U,pz=(d+volume*31)*U
    const side=Math.abs(u-centerX)
    const hinge=smooth((v-477)/56)*smooth((170-side)/103)
    const cheek=smooth((v-452)/48)*smooth((155-side)/96)*.2
    const parted=hot?smooth((57-side)/44):smooth((56-side)/27)
    const weight=cheek+(mandible?hinge*parted*.81:0)
    const eye=eyes[u>cx?1:0]
    const [x,y,rx,ry,bx,by]=eye
    const brow=bump((u-bx)/47,(v-by)/21)
    const tilt=brow*Math.sign(bx-cx)*(u-bx)/26
    // Flatten the photographed smile along the dental arch. Both lip
    // borders and the inside of the mouth use exactly the same field.
    const rxLip=(u-(hot?991:501))/(hot?65:63)
    const radius=Math.abs(rxLip)
    const line=(hot?538:528)-radius*radius*(hot?24:16)
    const lip=bump(0,(v-line)/50)*smooth((1.72-radius)/.73)
    const corner=lip*smooth((radius-.18)/.9)
    const press=lip*(v-line)*bump((v-line)/29,radius*.94)
    const dx=(u-x)/rx,dy=(v-y)/ry
    return {u,v,px,py,pz,weight,brow,tilt,corner,press,rxLip,eye,dx,dy,
      socket:Math.abs(dx)<1.45&&Math.abs(dy)<1.96,
      smile:bump((Math.abs(u-cx)-63)/19,(v-centerY+11)/24)}
  }
  function piece(raw,lowerJaw){
    const attr=surface(parent,mat,raw.points.length,raw.faces)
    const verts=raw.points.map(p=>vertex(p,lowerJaw))
    verts.forEach(({u,v},i)=>{
      // Inset the outer jaw UVs by a few texels to keep the original
      // window and skyline out of the edge when using mip filtering.
      const inset=lowerJaw&&hot&&[908,936,966,1082,1095].includes(u)
      const dx=inset?(u<cx?6:-4):0
      const dy=inset?5:0
      attr.uv.setXY(i,(u+dx)/1448,1-(v-dy)/1086)
    })
    parts.push({attr,verts})
  }
  piece(upper,false)
  piece(lower,true)
  const fitNeck=neckline(parent.parent,parent,hot,mat,lower,parts[1].attr.position)
  const throat=[]
  const tris=[]
  // Wedge between the upper teeth and the lower lip. Wrap the entire seam
  // to avoid holes at the corners when the jaw rotates about the ear line.
  split.forEach((p,i)=>{
    throat.push(vertex(p,false),vertex(p,true))
    const j=i*2
    if(i)tris.push(j-2,j-1,j,j-1,j,j+1)
  })
  const tones=new Float32Array(throat.length*3)
  throat.forEach(({u},i)=>{
    const warm=i%2*bump((u-centerX)/37,0)
    tones.set([.031+.087*warm,.004+.009*warm,.01+.015*warm],3*i)
  })
  const shade=hot?{vertexColors:true}:{color:'#411321'}
  const lining=surface(parent,new Basic({...shade,side:2}),throat.length,tris,hot?tones:null)
  parts.push({attr:lining,verts:throat})
  // Eyelids close on a curved lash line. The surface follows the socket,
  // rather than scaling the flat iris or translating the entire portrait.
  const lids=eyes.map(([x,y,rx,ry],i)=>{
    const pts=[]
    for(let k=0;k<8;k++)pts.push(k*2,k*2+1,k*2+2,k*2+1,k*2+3,k*2+2)
    const skin=surface(parent,new Basic({side:2,color:hot?'#c76c4b':'#e08c68'}),18,pts)
    const edge=surface(parent,new Basic({side:2,color:'#54252b'}),18,pts)
    return {skin,edge,x,y,rx,ry,i}
  })
  return function pose(open,closed,gaze,expression,clock,focus=0,anger=0){
    const angle=(hot?.173:.216)*open, sn=Math.sin(angle),cs=Math.cos(angle)
    const raise=expression*.049+.014*Math.sin(clock*3.2)
    const frown=(hot?25:21)*focus+anger*10
    for(const {attr,verts} of parts){
      for(let i=0;i<verts.length;i++){
        const q=verts[i],w=q.weight
        const y=q.py+.106,z=q.pz-.165
        const height=q.py+w*((cs-1)*y-sn*z)+raise*q.brow-.027*open*q.smile
          +U*(anger*19*q.tilt-q.corner*frown+q.press*.87*focus)
        const pinch=U*(q.corner*q.rxLip*6*focus+q.brow*Math.sign(q.px)*anger*6)
        attr.position.setXYZ(i,q.px*(1-open*.059*q.smile)-pinch,height,q.pz+w*(sn*y+(cs-1)*z))
        if(attr.uv&&q.socket){
          const weight=bump(q.dx*1.32,q.dy*.725)
          attr.uv.setXY(i,(q.u-4.6*weight*gaze)/1448,1-q.v/1086)
        }
      }
      attr.position.needsUpdate=true
      if(attr.uv)attr.uv.needsUpdate=true
    }
    fitNeck()
    for(const {skin,edge,x,y,rx,ry,i} of lids){
      for(let k=0;k<=8;k++){
        const a=k*.25-1, round=1-a*a
        const px=(x-cx+a*rx)*U
        const top=(cy-y+ry*round*1.14+a*(hot?3:1))*U
        const bottom=top-closed*ry*2.06*round*U
        const z=(148.5-(i?1:-1)*a*10-5*a*a)*U
        skin.position.setXYZ(k*2,px,top,z)
        skin.position.setXYZ(k*2+1,px,bottom,z)
        edge.position.setXYZ(k*2,px,bottom,z+.0015)
        edge.position.setXYZ(k*2+1,px,bottom-.015*round*closed,z+.0015)
      }
      skin.position.needsUpdate=edge.position.needsUpdate=true
    }
  }
}
