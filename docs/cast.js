// Original Y2K arcade cast. The rigs are driven by the local sandbox.
import {group,box,shape,rod,bar,face,glow} from './mesh.js'
const sides=[-1,1], navy='#19203b', sole='#101127', trim='#ced8ef'
const ink=glow('#190f23')
function sculpt(h,hot){
  const skin=hot?'#ffbe92':'#cf845a'
  const mid=hot?'#cd6e50':'#994838'
  const hair=hot?'#9f2618':'#171836'
  const shine=hot?'#ff5820':'#484978'
  const rim=hot?'#f96321':'#54ffea'
  // A tapered jaw, high cheekbones and a flattened forehead.
  shape(h,skin,[[-.76,.05,.04,.31],[-.69,.30,.27,.22],[-.48,.49,.47,.065],
    [-.11,.64,.614,0],[.38,.655,.63,-.012],[.73,.48,.49,-.06],[.86,.04,.05,-.06]],10)
  const lids=[],brows=[]
  for(const s of sides){
    const ear=group(h,s*.629,-.09,0)
    shape(ear,skin,[[-.19,.06,.08],[.08,.122,.125],[.19,.08,.06]],6)
    const eye=group(h,s*.267,.017,.576)
    eye.rotation.y=.38*s
    eye.rotation.z=(hot?.19:.055)*s
    const lid=group(eye)
    lids.push(lid)
    const brow=group(eye,0,.167,.012);brows.push(brow)
    face(brow,ink,[-.2*s,-.066,.004],[-.185*s,.015,.007],[.108*s,.1,.012],[.227*s,.04,.008],[.108*s,.044,.006])
    if(hot){
      face(lid,glow('#fff3d7'),[-.167*s,0,.016],[-.088*s,.079,.018],[.17*s,.092,.007],[.103*s,-.089,.013],[-.075*s,-.074,.018])
      box(lid,ink,-.02*s,.004,.036,.098,.16,.023)
      box(lid,glow('#fff'),-.045*s,.035,.051,.034,.043,.01)
      box(lid,ink,0,.092,.021,.37,.031,.042)
      face(eye,mid,[.029*s,-.183,.013],[.204*s,-.13,.002],[.137*s,-.171,.013])
    }else{
      // Indigo wraparound glasses and a streak of reflected screen light.
      const lens=group(eye,0,.018,.068)
      face(lens,glow('#111333'),[-.22*s,.122,0],[.27*s,.131,0],[.198*s,-.081,0],[-.133*s,-.117,0])
      face(lens,glow('#35539b'),[-.08*s,.095,.008],[.219*s,.104,.008],[.172*s,-.049,.008],[-.019*s,-.066,.008])
      face(lens,glow('#9cfbfd'),[.035*s,.085,.012],[.122*s,.088,.012],[-.01*s,-.055,.012],[-.049*s,-.053,.012])
      box(lens,glow('#64e9f1'),0,.128,0,.543,.031,.024)
      rod(h,navy,[.503*s,.101,.545],[.65*s,.137,.007],.048)
      box(h,navy,0,.095,.714,.178,.069,.054)
      rod(h,glow('#ffdb87'),[s*.67,-.24,.05],[s*.67,-.36,.05],.037)
    }
  }
  const tip=[0,-.21,.765], nose=[0,.107,.587]
  for(const s of sides)face(h,skin,[s*.121,-.211,.558],tip,nose)
  face(h,mid,[-.12,-.21,.569],[0,-.26,.548],[.12,-.21,.569],tip)
  const mouth=group(h,0,-.395,.566)
  mouth.rotation.x=-.2
  mouth.rotation.z=hot?.06:-.07
  face(mouth,ink,[-.225,0,0],[-.13,.058,.013],[.165,.055,.01],[.218,.004,0],[.144,-.062,.011],[-.125,-.052,.014])
  if(hot){
    box(mouth,glow('#fff3d7'),0,.028,.023,.285,.038,.012)
    box(mouth,glow('#e46160'),0,-.034,.021,.166,.024,.01)
  }
  // Angular overlapping locks from a crown to different tapered tips.
  shape(h,hair,[[.312,.689,.675,-.035],[.648,.707,.644,-.071],[.923,.407,.446,-.115],[1,.04,.036,-.096]])
  for(const s of sides){
    face(h,hair,[s*.651,.53,.28],[s*.62,-.19,.228],[s*.51,.397,.5])
    rod(h,hair,[s*.49,.62,-.255],[s*.63,-.42,-.346],.31,.008)
  }
  for(let i=0;i<11;i++){
    const a=(i-5)*.46
    const base=[Math.sin(a)*.418,.63,Math.cos(a)*.4-.04]
    const end=hot?[Math.sin(a)*(.85+.12*Math.sin(i*7)),.94+.35*Math.sin(i*10)*Math.cos(a)-Math.abs(a)*.118,Math.cos(a)*.8-.25]:
      [Math.sin(a)*.74-.232,1.058+.13*Math.cos(i*9)-Math.abs(a)*.216,Math.cos(a)*.45-.28]
    rod(h,i%3===1?shine:hair,base,end,.333,.012,5)
  }
  for(let i=0;i<5;i++){
    const x=(i-2)*.236
    const tip=[x+(hot?.092:-.228),.25+.14*Math.cos(i*5)+x*.117,.708-Math.abs(x)*.39]
    rod(h,i%3?hair:shine,[x,.731,.423-Math.abs(x)*.18],tip,.235,.009,5)
  }
  if(hot){
    for(const s of sides){
      rod(h,navy,[s*.715,0,-.02],[s*.69,.77,-.045],.069)
      rod(h,navy,[s*.695,.76,-.045],[s*.33,1.042,-.045],.069)
      rod(h,sole,[s*.58,-.06,.04],[s*.79,-.06,.04],.295)
      rod(h,glow(rim),[s*.789,-.06,.04],[s*.83,-.06,.04],.23)
      rod(h,navy,[s*.83,-.06,.04],[s*.892,-.06,.04],.195)
    }
    rod(h,sole,[.74,-.16,.125],[.642,-.373,.51],.032)
    rod(h,sole,[.642,-.373,.51],[.382,-.42,.65],.032)
    box(h,sole,.363,-.423,.65,.16,.102,.116)
    box(h,glow('#fe6039'),.339,-.423,.713,.049,.043,.011)
  }
  return {lids,brows,mouth}
}
function actor(scene,x,hot){
  const suit=hot?'#ff5224':'#4e7cce', stripe=hot?'#ffe7a0':'#73fff6'
  const skin=hot?'#ffae7d':'#c97e57'
  const seat=group(scene,x,2.12,-.99)
  box(seat,sole,0,.846,0,1.89,2.18,.319)
  for(const s of sides)rod(seat,navy,[s*1,.31,0],[s*.764,1.96,0],.17,.102)
  const torso=group(scene,x,2.06,-.314)
  shape(torso,suit,[[-.55,.756,.482],[.64,.882,.563],[1,1.018,.427],[1.217,.451,.292],[1.235,0,0]],8)
  rod(torso,skin,[0,.983,.043],[0,1.705,.085],.283,.248)
  // Racing jacket, inner shirt and zip.
  face(torso,sole,[-.398,1.143,.346],[.398,1.143,.346],[.174,.14,.567],[-.172,.14,.567])
  box(torso,trim,0,.23,.575,.033,.58,.033)
  const arms=[]
  for(const s of sides){
    const edge=hot?navy:trim
    face(torso,edge,[s*.39,1.38,.315],[s*.663,1.094,.447],[s*.138,.49,.597])
    face(torso,glow(stripe),[s*.18,.624,.59],[s*.75,.868,.383],[s*.745,.764,.395],[s*.163,.527,.594])
    const arm=group(torso,.867*s,.884,0)
    const sleeve=rod(arm,suit,[0,0,0],[.198*s,-.5,.33],.257,.214)
    const fore=rod(arm,edge,[0,0,0],[0,0,1],.208,.158)
    const cuff=rod(arm,navy,[0,0,0],[0,0,1],.167)
    const fist=group(arm)
    box(fist,skin,0,0,0,.326,.233,.328)
    box(fist,skin,-s*.177,.008,.055,.114,.163,.211)
    for(let k=-1;k<=1;k++)box(fist,skin,k*.105,-.025,.168,.098,.163,.133)
    arms.push({s,sleeve,fore,cuff,fist})
  }
  const head=group(torso,0,2.069,.056)
  const {lids,brows,mouth}=sculpt(head,hot)
  let at=-10,action=''
  function react(type,time){action=type;at=type?time:-10}
  function pose(t,still,lookX,lookY){
    const age=t-at,p=t+(hot?1.87:.44),wave=Math.sin
    const hit=age>=0&&age<1.76&&!still
    const up=action==='up',down=action==='down'
    const beat=hit?Math.sin(Math.min(1,age/.25)*Math.PI/2)*Math.exp(-Math.max(0,age-.52)*3.7):0
    const slam=down&&hit?Math.exp(-Math.pow((age-.385)/.11,2)):0
    const lift=up?beat*.324:0
    torso.position.y=2.06+.023*wave(p*2.3)+lift-slam*.141
    torso.rotation.x=.04+.027*wave(p*1.74)+slam*.23-lift*.31
    head.rotation.set(.091+.048*wave(p*1.94)+slam*.315-lift*.81+(beat&&!hot?.12*wave(age*12):0),
      (hot?-1:1)*(.135+.124*wave(p*1.31)+.285*Math.pow(Math.max(0,wave(p*.76)),10)),
      .032*wave(p*2.08)+beat*(hot?.122:-.058))
    if(!still){
      head.rotation.y+=lookX*.32*(1-beat)
      head.rotation.x+=lookY*.22*(1-beat)
      torso.rotation.y=lookX*.076
    }else torso.rotation.y=0
    mouth.scale.y=(hot?.51:.237)+(hot?beat*(1.9+wave(age*31)):.136*beat)
    for(const eye of lids)eye.scale.y=!still&&p%3.8<.125?.05:1
    for(const brow of brows)brow.position.y=.168+lift*.348-slam*.092
    for(const {s,sleeve,fore,cuff,fist} of arms){
      const raised=up?beat:down?beat*(1-slam)*.56:beat*(s===-1?.79:.06)
      const elbow=[s*(.206+.171*raised),-.536+.78*raised,.402]
      const end=[s*(-.304+(hot?.326:.643)*raised),-.685+raised*(hot?1.968:2.016)+.044*wave(t*11+s*2.14+p)+slam*.211,1.097-.6*raised]
      const wrist=end.map((v,i)=>v*.826+elbow[i]*.174)
      bar(sleeve,[0,0,0],elbow);bar(fore,elbow,wrist);bar(cuff,wrist,end)
      fist.position.set(...end)
      fist.rotation.x=-raised*1.3
    }
  }
  return {pose,react}
}
export function cast(scene){
  const bid=actor(scene,-1.346,false),amp=actor(scene,1.346,true)
  return {
    react(type,time){bid.react(type==='buy'?type:null,time);amp.react(type!=='buy'?type:null,time)},
    pose(t,still,x,y){bid.pose(t,still,x,y);amp.pose(t,still,x,y)}
  }
}
