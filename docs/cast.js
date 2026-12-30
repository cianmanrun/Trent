// Toly & Trent. Independent parody using the supplied Y2K portrait.
import {group,box,shape,rod,face,glow} from './mesh.js'
import {megaphone,armRig} from './props.js?v=duo4'
import {sculpt} from './face.js'

function actor(scene,x,hot,material){
  const suit=hot?'#282133':'#737eaf', edge=hot?'#352940':'#818ab8'
  const skin=hot?'#ec9b72':'#e49568'
  const torso=group(scene,x,2.06,-.314)
  shape(torso,suit,[[-.46,.89,.506],[.527,.923,.582],[1.02,1.035,.443],
    [1.208,.629,.354],[1.227,.04,.112]],10)
  rod(torso,skin,[0,.953,.089],[0,1.844,.187],hot?.326:.364,.351,9)
  if(hot){
    face(torso,'#05624f',[-.418,1.105,.466],[.383,1.109,.466],[.047,.609,.594])
    face(torso,skin,[-.288,1.195,.494],[.234,1.197,.494],[.048,.835,.576])
    for(const s of [-1,1]){
      rod(torso,'#231d30',[s*.439,1.249,.027],[s*.679,.985,.166],.213,.279)
      face(torso,'#443448',[s*.407,1.394,.245],[s*.835,1.032,.327],[0,.592,.596])
      face(torso,'#1e172e',[s*.864,1.023,.342],[s*.505,.696,.518],[0,.59,.601])
      rod(torso,'#191324',[s*.193,.656,.561],[s*.218,.226,.576],.017)
    }
  }else{
    face(torso,skin,[-.278,1.116,.455],[.32,1.116,.455],[0,.798,.564])
    for(const s of [-1,1]){
      face(torso,'#393555',[s*.325,1.212,.371],[s*.521,.716,.55],[0,.77,.577])
      face(torso,'#9091b1',[s*.318,1.342,.32],[s*.548,.723,.54],[s*.095,.836,.581])
      face(torso,'#7174a1',[s*.318,1.342,.32],[s*.484,1.212,.344],[s*.548,.723,.54])
      box(torso,glow('#f7daae'),s*.446,.82,.563,.055,.055,.032)
    }
    box(torso,suit,0,.287,.572,.151,.988,.052)
    for(let i=0;i<3;i++)box(torso,glow('#f9e2bd'),0,.684-.263*i,.606,.058,.058,.03)
  }
  const arms=[-1,1].map(s=>armRig(torso,s,suit,skin,edge,hot))
  const horn=hot?megaphone(torso):null
  const head=group(torso,0,2.164,.056)
  const expressions=sculpt(head,hot,material)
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
      (idleYaw+.114*lookX)*(1-call)+(.238+.039*sin(t*4.26))*call,
      .059*sin(p*2.73)+.079*call*sin(t*5.22)-buy*.083)
    head.position.set(.037*sin(2.06*p),2.251+.028*sin(4*p)+.066*call,.056+.035*cos(2.1*p))
    const blink=still?0:max(pulse((p+.17*sin(1.36*p))%3.53-.36,.147),pulse(p%7.21-4.19,.104))
    const jaw=talk*(.132+.853*syllable)
    const gaze=lookX*.67+.29*sin(p*2.31)+(hot?.51*call-.45*glance:.56*glance-.35)
    expressions(jaw,blink,gaze,.62*talk+up*.71-down*.74+.23*sin(t*3.7),p)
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
export function cast(scene,material){
  const bid=actor(scene,-1.247,false,material),amp=actor(scene,1.072,true,material)
  return {
    react(type,time){bid.react(type==='buy'?type:null,time);amp.react(type!=='buy'?type:null,time)},
    pose(t,still,x,y){bid.pose(t,still,x,y);amp.pose(t,still,x,y)}
  }
}
