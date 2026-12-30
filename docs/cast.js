// Original Y2K arcade cast. The rigs are driven by the local sandbox.
import {group,box,shape,rod,face,glow} from './mesh.js'
import {megaphone,armRig} from './props.js?v=3'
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
  const lids=[],brows=[],pupils=[]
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
    const iris=group(lid,0,0,.044)
    pupils.push(iris)
    face(lid,glow(hot?'#fff3d7':'#edfcff'),[-.172*s,0,.016],[-.103*s,.097,.018],[.185*s,.096,.007],[.118*s,-.088,.013],[-.083*s,-.077,.018])
    box(iris,ink,0,0,0,.112,.164,.024)
    box(iris,glow('#fff'),-.026,.037,.022,.041,.045,.01)
    box(lid,ink,0,.097,.025,.384,.033,.043)
    face(eye,mid,[.029*s,-.183,.013],[.204*s,-.13,.002],[.137*s,-.171,.013])
    if(!hot){
      const glass=group(eye,0,0,.078)
      box(glass,glow('#54efec'),0,.128,0,.515,.036,.02)
      box(glass,navy,.22*s,0,0,.045,.265,.024).rotation.z=-s*.21
      box(glass,navy,0,-.124,0,.412,.035,.024)
      box(glass,navy,-.203*s,0,0,.033,.265,.024).rotation.z=s*.093
      rod(h,navy,[.503*s,.142,.545],[.65*s,.137,.007],.041)
      if(s===1)box(h,navy,0,.049,.734,.16,.051,.054)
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
  {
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
  }
  return {lids,brows,mouth,pupils}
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
    arms.push(armRig(torso,s,suit,skin,edge,hot))
  }
  const horn=hot?megaphone(torso):null
  const head=group(torso,0,2.069,.056)
  const {lids,brows,mouth,pupils}=sculpt(head,hot)
  let at=-10,action=''
  function react(type,time){action=type;at=type?time:-10}
  function pose(t,still,lookX,lookY){
    const {sin,cos,max}=Math
    const age=t-at,p=t+(hot?1.87:.44)
    const hit=age>=0&&age<2.5&&!still
    const beat=hit?smooth(age/.26)*smooth((2.25-age)/.76):0
    const up=action==='up'?beat:0,down=action==='down'?beat:0,buy=action==='buy'?beat:0
    // A continuous call, glance, hand-off and typing cycle. Only explicit
    // sandbox inputs create events. The two actors keep independent rhythms.
    const cycle=(t+.14*sin(.85*t)+.3)%6.6
    const call=hot&&!still?max(beat,smooth(cycle/.73)*smooth((3.66-cycle)/.72)):0
    const glance=still?0:smooth((cycle-3.5)/.67)*smooth((5.74-cycle)/.62)
    const syllable=.52+.29*sin(t*18.7)+.14*sin(t*29.6)+.05*cos(t*42)
    const talk=hot?call:Math.max(buy,glance)*.84
    const nod=.055*sin(3.7*p)+talk*.088*sin(8.63*p)
    const lean=hot?call*.058*sin(t*4.65)+up*.16-down*.078:buy*.076
    torso.position.y=2.06+.035*sin(p*2.71)+lean
    torso.rotation.x=.028+.022*sin(p*2.16)+down*.059-up*.052
    torso.rotation.y=(still?0:lookX*.086)*(1-call)
    const idleYaw=hot?-.135-.52*glance+.135*sin(p*2.08):-.269+.18*sin(p*1.96)+.718*glance
    head.rotation.set(.129+nod-.164*call-.14*glance+down*.144-up*.137+.18*lookY*(1-call),
      (idleYaw+.32*lookX)*(1-call)+(.61+.069*sin(t*4.26))*call,
      .059*sin(p*2.73)+.079*call*sin(t*5.22)-buy*.083)
    head.position.set(.037*sin(2.06*p),2.069+.028*sin(4*p)+.066*call,.056+.035*cos(2.1*p))
    mouth.scale.y=.318+talk*(.417+syllable*1.93)+.076*sin(t*4.2)
    mouth.scale.x=.94+talk*(.31*cos(t*16.3)-.09)
    mouth.position.y=-.385-talk*.026
    const blink=still?1:1-.97*max(pulse((p+.17*sin(1.36*p))%3.53-.36,.123),pulse(p%7.21-4.19,.086))
    for(let i=0;i<2;i++){
      const side=i*2-1
      lids[i].scale.y=blink*(1+.16*up+.087*talk*sin(t*6.74))
      pupils[i].position.x=.063*(lookX*.81+sin(p*2.31)*.55+(hot?call-glance:glance-.35))
      pupils[i].position.y=.029*(lookY*-.8+glance-.55)
      brows[i].position.y=.169+.035*sin(3.1*p+i)+talk*(.034+.035*sin(t*8.77))+up*.046-down*.042
      brows[i].rotation.z=side*(.092*cos(p*2+i)+down*.228-up*.128)
    }
    const grip=hot?horn.pose(t,call,up,down,syllable,head):null
    for(const a of arms){
      const s=a.side
      if(hot&&s===1){
        a.move(grip,1,t,0,true)
      }else if(hot){
        const gesture=.27+.152*sin(t*3.88)+call*(.395+.211*sin(6.12*t))+.23*up
        const lift=max(.05,gesture*(1-down*.68))
        a.move([-.723-.124*sin(t*3.26),.267+lift*1.21,1.117-lift*.493],lift,t,.1+.7*lift,false)
      }else{
        const keyPhase=(sin(t*14.98+s*1.47)+1)*.5
        const raise=s===1?buy:0
        const height=.314+.067*keyPhase+.027*cos(9.66*t+s)
        a.move([.21+s*.397+.08*sin(5.132*t+s)+raise*.076,height-lean+raise*1.167,1.035+.057*sin(3.73*t+s)-raise*.44],raise,t+s*.087,.12+raise*.8,false)
      }
    }
  }
  return {pose,react}
}
function smooth(a){const x=Math.min(1,Math.max(0,a));return x*x*(3-2*x)}
function pulse(a,width){return smooth(1-Math.abs(a)/width)}
export function cast(scene){
  const bid=actor(scene,-1.247,false),amp=actor(scene,1.015,true)
  return {
    react(type,time){bid.react(type==='buy'?type:null,time);amp.react(type!=='buy'?type:null,time)},
    pose(t,still,x,y){bid.pose(t,still,x,y);amp.pose(t,still,x,y)}
  }
}
