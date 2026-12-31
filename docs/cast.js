// Toly & Trent. Independent parody using the supplied Y2K portrait.
import {Vec3} from './renderer.js?v=170'
import {group,shape} from './mesh.js'
import {megaphone,armRig} from './props.js?v=duo6'
import {sculpt} from './face.js?v=act10'

function actor(scene,x,hot,material){
  const suit=hot?'#282133':'#737eaf', edge=hot?'#352940':'#818ab8'
  const skin=hot?'#ec9b72':'#e49568'
  const torso=group(scene,x,2.06,-.314)
  // The front panels are part of the continuous neck mesh.
  shape(torso,suit,[[-.46,.91,.327,-.093],[.517,.942,.379,-.078],
    [.881,1.014,.289,-.08],[1.123,.613,.205,-.055],[1.172,.082,.102,0]],12)
  shape(torso,hot?'#9f4b39':'#864633',[
    [1.016,.32,.221,.033],[1.419,hot?.301:.351,.219,.032],[1.916,.244,.214,.012]],10)
  const arms=[-1,1].map(s=>armRig(torso,s,suit,skin,edge,hot))
  const horn=hot?megaphone(torso):null
  const head=group(torso,0,2.164,.056)
  const expressions=sculpt(head,hot,material)
  const anchor=new Vec3()
  let at=-10,action=''
  function react(type,time){action=type;at=type?time:-10}
  function pose(t,still,lookX,lookY,red){
    const {sin,cos,max}=Math
    const age=t-at,p=t+(hot?1.87:.44)
    const hit=age>=0&&age<2.5&&!still
    const beat=hit?smooth(age/.26)*smooth((2.25-age)/.76):0
    const up=action==='up'?beat:0,down=action==='down'?beat:0,buy=action==='buy'?beat:0
    // A continuous call, glance, hand-off and typing cycle. The desk responds to
    // chart events independently of both actors’ idle rhythms.
    const cycle=(t+.14*sin(.85*t)+.3)%6.6
    const call=hot&&!still?max(beat,smooth((cycle-.86)/.74)*smooth((3.91-cycle)/.62)):0
    const glance=still?0:smooth((cycle-3.5)/.67)*smooth((5.74-cycle)/.62)
    const syllable=.52+.29*sin(t*18.7)+.14*sin(t*29.6)+.05*cos(t*42)
    const talk=hot?call:Math.max(buy,glance)*.67
    const nod=.038*sin(3.7*p)+talk*.057*sin(8.63*p)
    const lean=hot?call*.042*sin(t*4.65)+up*.16-down*.078:buy*.076
    torso.position.y=2.06+.035*sin(p*2.71)+lean
    torso.rotation.x=.028+.022*sin(p*2.16)+down*.059-up*.052
    torso.rotation.y=(still?0:lookX*.086)*(1-call)
    const idleYaw=hot?-.018-.154*glance+.061*sin(p*2.08):-.102+.083*sin(p*1.96)+.375*glance
    head.rotation.set(.052+nod-.091*call-.067*glance+down*.077-up*.094+.088*lookY*(1-call),
      (idleYaw+.114*lookX)*(1-call)+(.119+.026*sin(t*4.26))*call,
      .059*sin(p*2.73)+.079*call*sin(t*5.22)-buy*.083)
    head.position.set(.037*sin(2.06*p),2.335+.021*sin(4*p)+.042*call,.056+.035*cos(2.1*p))
    const blink=still?0:max(pulse((p+.17*sin(1.36*p))%3.53-.36,.147),pulse(p%7.21-4.19,.104))
    const anger=hot?down+(1-beat)*red*.82:red*(1-buy)*.54
    const focus=(hot?1-up:1-buy)*(.75+.27*anger+.11*cos(p*2.3))
    const jaw=talk*(.132+.853*syllable)*(1+.36*down)
    const gaze=lookX*.67+.29*sin(p*2.31)+(hot?.51*call-.45*glance:.56*glance-.35)
    expressions(jaw,blink,gaze,
      .35*talk+up*.95+buy*.7-1.26*anger+.22*sin(t*3.7),p,focus,anger)
    const grip=hot?horn.pose(t,call,up,down,syllable,head):null
    for(const a of arms){
      const s=a.side
      if(hot&&s===1){
        a.move(grip,1,t,0,true)
      }else if(hot){
        const gesture=.27+.152*sin(t*3.88)+call*(.395+.211*sin(6.12*t))+.23*up
        const lift=max(.05,gesture*(1-down*.68))
        a.move([-.574-.084*sin(t*3.26),.267+lift*1.21,1.117-lift*.493],lift,t,.1+.7*lift,false)
      }else{
        const keyPhase=(sin(t*14.98+s*1.47)+1)*.5
        const raise=s===1?buy:0
        const height=.314+.067*keyPhase+.027*cos(9.66*t+s)
        a.move([.21+s*.397+.08*sin(5.132*t+s)+raise*.042,height-lean+raise*.85,1.035+.057*sin(3.73*t+s)-raise*.44],raise,t+s*.087,.12+raise*.8,false)
      }
    }
  }
  function mouth(camera){
    anchor.set(.24,-.65,.88).applyMatrix4(head.matrixWorld).project(camera)
    return [(1+anchor.x)/2,(1-anchor.y)/2]
  }
  return {pose,react,mouth}
}
function smooth(a){const x=Math.min(1,Math.max(0,a));return x*x*(3-2*x)}
function pulse(a,width){return smooth(1-Math.abs(a)/width)}
export function cast(scene,material){
  const bid=actor(scene,-1.247,false,material),amp=actor(scene,1.072,true,material)
  let red=0,from=0,since=-1
  const mood=t=>from+(red-from)*smooth((t-since)/.45)
  return {
    mouth:amp.mouth,
    react(type,time,bar){
      const target=bar&&bar.c<bar.o?1:0
      if(target!==red){from=mood(time);red=target;since=time}
      if(type==='buy')bid.react(type,time)
      if(type==='up'||type==='down')amp.react(type,time)
    },
    pose(t,still,x,y){
      const level=still?red:mood(t)
      bid.pose(t,still,x,y,level);amp.pose(t,still,x,y,level)
    }
  }
}
