import {rod,bar,box,glow,group,mesh} from './mesh.js'
import {Cylinder,Vec3} from './renderer.js?v=170'

const navy='#15172e',charcoal='#272a4a',cream='#fff3cd',red='#e92918'
const origin=[0,0,0]
export function megaphone(torso){
  // The handle, speaker, rim and acoustic vanes share the same local basis.
  const horn=group(torso),handle=new Vec3(.367,-.36,0)
  const tube=(color,a,b,r1,r2=r1)=>rod(horn,color,[a,0,0],[b,0,0],r1,r2,16)
  tube(navy,0,.099,.105)
  tube(red,.075,.473,.177,.214)
  tube(cream,.243,.282,.194,.197)
  tube(navy,.44,.501,.235)
  rod(horn,navy,[.344,-.14,0],[.395,-.611,0],.087,.104)
  box(horn,red,.366,-.268,.071,.117,.121,.072)
  for(let i=0;i<3;i++)box(horn,navy,.13+.032*i,.013,.177,.016,.118,.024)
  function bell(material,x0,x1,r0,r1){
    const cone=new Cylinder(r1,r0,x1-x0,16,1,true).toNonIndexed()
    cone.computeVertexNormals()
    mesh(horn,material,cone,(x0+x1)/2,0,0).rotation.z=-Math.PI/2
  }
  bell(cream,.47,1.15,.205,.531)
  bell('#ca7659',.501,1.159,.17,.481)
  tube(navy,.51,.543,.179)
  tube(red,.54,.967,.07,.149)
  tube('#611f23',.965,.998,.145)
  tube(cream,.998,1,.078)
  bell(red,1.08,1.213,.553,.571)
  bell('#991311',1.08,1.213,.45,.476)
  bell('#ff5730',1.213,1.216,.571,.476)
  const rays=[-1,0,1].map(a=>{
    const r=group(horn,1.21,0,0)
    r.rotation.z=a*.642
    box(r,glow(a===0?'#fff7a3':'#ffad3e'),.376,0,0,.275,.071,.062)
    return r
  })
  const target=new Vec3(),delivery=new Vec3()
  return {
    pose(t,call,up,down,syllable,head){
      const swing=Math.sin(t*3.14),rest=1-call
      // The far corner of the smile sits at x=.33. Keep the mouthpiece
      // outside it, including the projected thickness of both barrel rings.
      delivery.set(.515,-.646,.906).applyQuaternion(head.quaternion).add(head.position)
      horn.position.set(.532+.035*swing,1.071+.082*swing,.787+.058*Math.cos(t*2.73)).lerp(delivery,call)
      // Lift beside the cheek, then swing in. The wrist follows this arc.
      horn.position.x+=.119*4*call*rest
      horn.rotation.order='YXZ'
      horn.rotation.set(0,-.676-.13*rest*Math.sin(t*2.13)-.138*call,
        -.147*rest+.137*call+.104*Math.sin(t*4.61)+.184*up-.225*down)
      rays.forEach((r,i)=>{
        r.visible=call>.78&&syllable>.39
        r.scale.x=.73+.39*syllable+.098*Math.sin(14*t+i)
      })
      // Solve the wrist from the prop, so the grip cannot slide in a shout.
      return target.copy(handle).applyQuaternion(horn.quaternion).add(horn.position).toArray()
    }
  }
}

export function armRig(torso,s,suit,skin,edge,hot){
  const shoulder=[.834*s,.928,.038]
  const sleeve=rod(torso,suit,origin,[0,0,1],.26,.203)
  const fore=rod(torso,edge,origin,[0,0,1],.207,.143)
  const cuff=rod(torso,navy,origin,[0,0,1],.149)
  const hand=group(torso)
  const palm=box(hand,skin,0,0,0,.324,.18,.243)
  const knuckles=[]
  for(let i=0;i<4;i++){
    const joint=group(hand,(i-1.5)*.081,0,.101)
    const length=[.135,.178,.164,.126][i]
    box(joint,skin,0,0,length/2,.074,.087,length)
    const tip=group(joint,0,0,length)
    box(tip,skin,0,0,.054,.072,.082,.113)
    knuckles.push({joint,tip})
  }
  rod(hand,skin,[-s*.131,-.03,-.04],[-s*.201,-.072,.134],.065,.046)
  // Shoulder and wrist define the bend plane, the pole keeps elbows outside the body.
  const dst=new Vec3(),v=new Vec3(),elbow=new Vec3(),pole=new Vec3(),base=new Vec3(...shoulder)
  return {side:s,
    move(end,raised,t,curl,hold){
      v.set(...end).sub(base)
      const d=v.length()
      v.normalize()
      pole.set(.81*s,-1,-.72)
      pole.addScaledVector(v,-pole.dot(v)).normalize()
      const bend=Math.sqrt(Math.max(.013,.786**2-(d*.5)**2))
      elbow.copy(base).addScaledVector(v,.5*d).addScaledVector(pole,bend)
      const mid=elbow.toArray(),wrist=elbow.lerp(dst.set(...end),.819).toArray()
      bar(sleeve,shoulder,mid);bar(fore,mid,wrist);bar(cuff,wrist,end)
      hand.position.set(...end)
      hand.rotation.set(hold?-.81:-1.14*raised,-s*(hold?.33:.171),hold?-.911:s*.146*raised)
      palm.scale.y=hold?1.36:1
      for(let i=0;i<4;i++){
        const press=hot?0:.54*Math.max(0,Math.sin(t*19.71+i*1.68))
        const {joint,tip}=knuckles[i]
        joint.rotation.x=hold?.689:curl*.989+press+.083
        tip.rotation.x=hold?1.41:.26+.891*curl+.34*press
      }
    }
  }
}
