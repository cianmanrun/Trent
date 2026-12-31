import {Renderer,Scene,Camera,Sun,Sky,Light} from './renderer.js?v=170'
import {group,box,rod,panel,glow,add} from './mesh.js'
import {cast} from './cast.js?v=act10'
import {portraitMaterial} from './face.js?v=act10'

const dark='#171830',chrome='#a7b0cb',teal=glow('#69f9dd'),orange=glow('#ff814c')
function panorama(g,w,h){
  let state=937
  const rand=()=>((state=state*16807%2147483647)/2147483647)
  const sky=g.createLinearGradient(0,h*.2,0,h*.7)
  sky.addColorStop(0,'#141952');sky.addColorStop(.5,'#574c9d');sky.addColorStop(1,'#ff9182')
  g.fillStyle=sky;g.fillRect(0,0,w,h)
  g.fillStyle='#ffe9cf'
  for(let i=0;i<220;i++)g.fillRect(rand()*w,rand()*h*.55,1,1)
  g.beginPath();g.arc(w*.707,h*.351,12,0,Math.PI*2);g.fill()
  for(let i=0;i<3;i++){
    const color=['#4e4278','#292b60','#121637'][i]
    for(let x=0;x<w;){
      const d=12+Math.floor(rand()*21),y=Math.round(h*(.369+.29*rand()+.089*i))
      g.fillStyle=color;g.fillRect(x,y,d,h-y);g.fillRect(x+3,y-4,6,6)
      if(rand()>.7){g.fillRect(x+5,y-19,1,18);g.fillStyle='#ff5c56';g.fillRect(x+5,y-20,1,2)}
      for(let j=y+3;j<h;j+=5)for(let k=x+2;k<x+d-3;k+=4){
        if(rand()>.59){g.fillStyle=rand()>.68?'#ffc583':'#88aad7';g.fillRect(k,j,2,2)}
      }
      x+=d+1
    }
  }
}
function set(scene){
  panel(scene,0,4,-4,18,10,490,panorama)
  for(let i=-2;i<=2;i++)box(scene,dark,1.42+i*3.32,4,-3.91,.122,10,.166)
  for(const y of [2.88,6.59])box(scene,dark,0,y,-3.86,18,.162,.26)
  for(let i=0;i<5;i++)box(scene,dark,0,6.87+i*.256,-3.69,18,.158,.26)
  box(scene,dark,-3.158,5.27,-3.38,3.65,2.63,.328)
  const ticker=panel(scene,-3.158,5.27,-3.208,3.43,2.337,148,()=>{})
  box(scene,'#81869c',0,1.97,1.068,10,.26,2.403)
  box(scene,dark,0,1.457,1,10,.825,2.49)
  for(let k=0;k<3;k++)box(scene,'#555973',0,1.37+k*.141,2.265,10,.036,.063)
  // Offset the CRT to keep the buyer's hands in sight.
  const crt=group(scene,-2.238,2.1,1.431)
  crt.rotation.y=-.737
  crt.scale.set(.842,.924,.821)
  box(crt,'#464867',-.064,.004,-.12,1.72,.012,1.398)
  box(crt,dark,0,.099,0,1.499,.197,.957)
  box(crt,'#40405b',0,.633,-.267,1.668,1.026,.457)
  box(crt,'#242945',0,.633,.013,1.428,.897,.428)
  box(crt,'#373957',0,.628,.301,1.242,.759,.275)
  for(let i=0;i<8;i++)box(crt,dark,(i-3.5)*.131,.856,.449,.062,.189,.039)
  box(crt,dark,0,.498,.448,.534,.264,.042)
  for(let i=-1;i<2;i++)box(crt,teal,.019*i,.499+.065*i,.476,.266,.034,.023)
  box(crt,teal,.539,.314,.449,.042,.034,.023)
  const keys=group(scene,-1.092,2.104,.913)
  box(keys,dark,0,.041,0,1.51,.082,.591)
  const caps=[]
  const light=add(scene,new Light('#59ffd4',0,2.6),-1.11,2.78,1.12)
  for(let i=-1;i<=1;i++)for(let j=0;j<11;j++){
    const cap=box(keys,j===10&&i===0?teal:chrome,(j-5)*.13,.105,i*.155,.11,.064,.125)
    caps.push({cap,base:cap.material,delay:(10-j)*.038+.04*Math.abs(i)})
  }
  // A small radio console at the oracle's station.
  const radio=group(scene,1.265,2.109,1.656)
  box(radio,dark,0,.109,0,1.515,.218,.714)
  box(radio,'#384065',0,.241,0,1.53,.063,.689)
  for(let i=-2;i<3;i++){
    box(radio,dark,i*.212-.136,.281,0,.068,.017,.491)
    box(radio,chrome,i*.212-.136,.323,.16*Math.cos(5*i),.148,.085,.083)
  }
  rod(radio,'#e72719',[.539,.265,0],[.539,.375,0],.127)
  const leds=Array.from({length:12},(_,i)=>box(radio,i<8?teal:orange,-.591+.102*i,.118,.363,.074,.073,.018))
  const meter=(t,age)=>{
    for(let i=0;i<leds.length;i++)leds[i].visible=i<6+2.8*Math.sin(12*t)+2*Math.cos(8*t)
    if(age>2.4&&!light.intensity)return
    light.intensity=age>0&&age<2.4?1.86*Math.sin(Math.PI*Math.sqrt(age/2.4)):0
    for(const {cap,base,delay} of caps){
      const p=age-delay
      cap.material=p>0&&p<1.75?teal:base
      cap.position.y=.105-(p>0&&p<.24?.032*Math.sin(p/.24*Math.PI):0)
    }
  }
  // Task lamp and coffee cup.
  rod(scene,dark,[-3.47,2.1,.28],[-3.47,2.207,.28],.326)
  rod(scene,dark,[-3.47,2.2,.28],[-3.63,3.46,.28],.048)
  rod(scene,dark,[-3.63,3.46,.28],[-3.112,3.91,.339],.054)
  rod(scene,'#ff9648',[-2.92,3.632,.339],[-3.16,3.987,.339],.37,.129)
  rod(scene,glow('#fff6ab'),[-2.916,3.62,.34],[-2.921,3.632,.34],.328)
  rod(scene,'#565572',[-2.829,2.101,1.288],[-2.829,2.11,1.288],.253)
  rod(scene,'#fff0d5',[-2.814,2.1,1.289],[-2.814,2.717,1.289],.182,.241)
  rod(scene,'#292339',[-2.814,2.717,1.289],[-2.814,2.811,1.289],.264)
  rod(scene,'#c54333',[-2.814,2.273,1.289],[-2.814,2.557,1.289],.21,.238)
  for(let i=0;i<3;i++){
    const x=3.252-i*.079,z=.356+i*.562
    rod(scene,'#565572',[x+.022,2.101,z],[x+.022,2.112,z],.216)
    rod(scene,i===2?'#456de4':'#e25141',[x,2.1,z],[x,2.657,z],.165)
    rod(scene,chrome,[x,2.649,z],[x,2.7,z],.163)
    rod(scene,chrome,[x,2.25,z],[x,2.347,z],.168)
  }
  const paint=data=>ticker.update((g,w,h)=>{
    g.fillStyle='#090d22';g.fillRect(0,0,w,h)
    g.fillStyle='#aafbe6';g.font='bold 11px monospace';if(!data.length){
      g.fillStyle='#aafbe6';g.font='bold 24px monospace';g.fillText('T & T',31,46)
      g.font='bold 11px monospace';g.fillText('ORACLE',43,68)
      return
    }
    g.fillText('USD '+data.at(-1).c.toPrecision(4),7,15)
    const arr=data.slice(-33),min=Math.min(...arr.map(e=>e.l))
    const range=Math.max(...arr.map(e=>e.h))-min||1
    const y=v=>Math.round(h-7-(v-min)*(h-30)/range)
    arr.forEach(({o,c,h,l},i)=>{
      g.fillStyle=c>o?'#53f6b2':'#fa6847'
      g.fillRect(9+i*4,y(h),1,y(l)-y(h)+1)
      g.fillRect(8+i*4,Math.min(y(o),y(c)),3,Math.abs(y(o)-y(c))+1)
    })
  })
  return {paint,meter}
}
export async function createRoom(canvas){
  const material=await portraitMaterial()
  const renderer=new Renderer({canvas,antialias:false,powerPreference:'low-power'})
  const scene=new Scene(),camera=new Camera(37,1,.1,60)
  scene.add(new Sky('#dae5ff','#ae6a91',1.26))
  add(scene,new Sun('#ffe2c8',2.06),3,6,5)
  add(scene,new Sun('#80adff',3.68),-2,3,-4)
  add(scene,new Light('#ff9944',5.2,4),-2.89,3.46,.36)
  add(scene,new Light('#77d7ff',2.48,4),-.87,3.351,1.551)
  add(scene,new Light('#ffad8e',1.57,4),1.44,3.27,1.351)
  const {paint,meter}=set(scene),people=cast(scene,material)
  let paused=matchMedia('(prefers-reduced-motion: reduce)').matches
  const clock=()=>performance.now()/1000
  const start=clock()
  let stop=paused?start:0,delta=0
  const elapsed=()=> (stop||clock())-start-delta
  let enabled=true,running=false,visible=true,frame=0,prev=-1
  let purchase=-10
  let tx=0,ty=0,x=0,y=0
  function center(){tx=ty=0}
  canvas.addEventListener('pointermove',e=>{
    const rect=canvas.getBoundingClientRect()
    tx=2*(e.clientX-rect.left)/rect.width-1
    ty=2*(e.clientY-rect.top)/rect.height-1
  })
  canvas.addEventListener('pointerleave',center)
  canvas.addEventListener('pointercancel',center)
  function render(){
    x+=(tx-x)*.2;y+=(ty-y)*.2
    const t=elapsed()
    people.pose(t,paused,x,y);meter(t,paused?10:t-purchase)
    renderer.render(scene,camera)
  }
  function resize(){
    const ratio=canvas.clientWidth/canvas.clientHeight
    if(!ratio||!isFinite(ratio))return
    const height=Math.min(810,Math.max(440,Math.round(canvas.clientHeight*1.68)))
    renderer.setSize(Math.round(height*ratio),height,false)
    camera.aspect=ratio;camera.updateProjectionMatrix()
    camera.position.set(0,4.31,Math.max(8.436,11.48/ratio))
    camera.lookAt(0,3.724,0)
    render()
  }
  function tick(ms){
    if(!running)return
    if(ms-prev>=32){render();prev=ms}
    frame=requestAnimationFrame(tick)
  }
  function schedule(){
    cancelAnimationFrame(frame)
    running=enabled&&visible&&!document.hidden&&!paused
    if(running)frame=requestAnimationFrame(tick)
    else if(enabled&&visible&&!document.hidden)render()
  }
  new ResizeObserver(resize).observe(canvas)
  if('IntersectionObserver' in window)new IntersectionObserver(([e])=>{visible=e.isIntersecting;schedule()}).observe(canvas)
  document.addEventListener('visibilitychange',schedule)
  resize();schedule()
  return {
    pause(value){
      if(paused===value)return
      if(value)stop=clock()
      else {delta+=clock()-stop;stop=0}
      paused=value
      schedule()
    },
    show(on){enabled=on;if(on)resize();else center();schedule()},
    mouth:()=>people.mouth(camera),
    update(data,action){
      paint(data)
      if(action==='buy'&&!paused)purchase=elapsed()
      people.react(paused?null:action,elapsed(),data.at(-1))
      if(enabled)render()
    }
  }
}
