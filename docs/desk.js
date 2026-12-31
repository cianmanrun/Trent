import {usd,stamp} from './market.mjs'
// Standalone price replay. No writes to market data, counters or the oracle.
function priceMonitor(button,screen){
  const tape=button.querySelector('canvas'),g=tape.getContext('2d')
  const reduced=matchMedia('(prefers-reduced-motion: reduce)')
  const colors={up:'#6dfac5',down:'#ff916e',buy:'#82eaff'}
  let series=[],at=0,elapsed=0,clock=0,request=0,visible=true,enabled=true
  let paused=reduced.matches,held=0,lastFrame=-1
  function fit(){
    const w=screen.clientWidth,h=screen.clientHeight
    const scale=Math.max(w/1448,h/1086)
    // Size the independent chart control to the space in the 4:3 artwork.
    Object.assign(button.style,{
      left:((w-scale*1448)/2+40*scale)+'px',top:((h-scale*1086)*.44+123*scale)+'px',
      width:323*scale+'px',height:298*scale+'px'
    })
  }
  new ResizeObserver(fit).observe(screen)
  function draw(){
    button.disabled=!series.length
    if(!series.length){
      g.fillStyle='#192b50';g.fillRect(0,0,312,294)
      g.font='bold 40px monospace';g.fillStyle='#aafbe6'
      g.fillText('T & T',65,132);g.font='23px monospace';g.fillText('F-BOMB ORACLE',39,183)
      return
    }
    const b=series[at],accent=colors[b.type]??(b.c>=b.o?colors.up:colors.down)
    const position=at+elapsed/350
    const first=Math.max(0,Math.floor(position)-18)
    const candles=series.slice(first,at+1)
    const high=Math.max(...candles.map(x=>x.h)),low=Math.min(...candles.map(x=>x.l))
    const y=v=>Math.round(225-(v-low)/(high-low||1)*145)
    const rect=(color,x,y,w,h)=>{g.fillStyle=color;g.fillRect(Math.round(x),Math.round(y),w,h)}
    rect('#192b50',0,0,312,294)
    for(let i=0;i<=4;i++)rect('#2e4165',10,66+43*i,274,2)
    g.textBaseline='middle'
    g.font='bold 28px monospace'
    g.fillStyle='#d6e5fa'
    g.fillText((paused?'II ':held>0?stamp(b.t)+' ':'')+usd(b.c),16,34,208)
    if(held>0&&!paused)rect(accent,0,0,312,6)
    if(!paused)rect(accent,251,23,13,13)
    for(const [j,c] of candles.entries()){
      const x=250-13*(position-first-j)
      const col=c.o>c.c?colors.down:colors.up
      rect(col,x,y(c.h),3,Math.max(2,y(c.l)-y(c.h)))
      rect(col,x-3,Math.min(y(c.o),y(c.c)),9,Math.max(4,Math.abs(y(c.o)-y(c.c))))
    }
    g.fillStyle=accent
    g.font='bold 25px monospace'
    const name=b.type==='buy'?'BUY':b.type==='down'?'DUMP':b.type==='up'?'PUMP':'REPLAY'
    g.fillText(paused?'PAUSED':name,15,262)
    g.fillText(b.type==='buy'?'B':(b.move>0?'+':'')+b.move.toFixed(1)+'%',159,262)
    rect(accent,0,289,Math.round(275*position/series.length),5)
    for(let i=1;i<294;i+=4)rect('#00000019',0,i,312,1)
  }
  function tick(ms){
    request=requestAnimationFrame(tick)
    if(ms-lastFrame<40)return
    lastFrame=ms
    const dt=clock?Math.min(120,ms-clock):0;clock=ms
    if(held>0){held=Math.max(0,held-dt);return}
    elapsed+=dt
    if(elapsed>=350){
      elapsed-=350
      at=(at+1)%series.length
    }
    draw()
  }
  function schedule(){
    cancelAnimationFrame(request)
    clock=0
    button.title=!series.length?'The oracle is waiting for candles':paused?'Resume price replay':'Pause price replay'
    button.setAttribute('aria-label',button.title)
    if(enabled&&visible&&!document.hidden&&!paused&&series.length)request=requestAnimationFrame(tick)
  }
  button.onclick=()=>{paused=!paused;draw();schedule()}
  reduced.addEventListener('change',()=>{paused=reduced.matches;draw();schedule()})
  document.addEventListener('visibilitychange',schedule)
  if('IntersectionObserver' in window)new IntersectionObserver(([e])=>{
    visible=e.isIntersecting;schedule()
  }).observe(button)
  return {
    show(on){enabled=on;if(on)fit();schedule()},
    update(data,item){
      series=data
      at=item&&data.includes(item)?data.indexOf(item):paused?data.length-1:Math.min(19,data.length-1)
      elapsed=0;held=item?2150:0
      draw();schedule()
    }
  }
}

export function setupDesk(){
  const $=id=>document.getElementById(id)
  const canvas=$('arcade'),mode=$('mode'),portrait=$('portrait')
  const monitor=priceMonitor($('terminal'),portrait)
  const key='tt-desk-view-v3'
  const video=$('loop'),motion=$('motion')
  const reduced=matchMedia('(prefers-reduced-motion: reduce)')
  let room,arcade=false,series=[],event,paused=reduced.matches,videoMode=false
  function playback(){
    const label=paused?'Play characters':'Pause characters'
    motion.dataset.paused=String(paused)
    motion.setAttribute('aria-label',label)
    motion.title=label
    room?.pause(paused)
    if(!videoMode)return
    if(paused||!arcade||document.hidden)video.pause()
    else video.play().catch(error=>{
      if(error.name==='NotAllowedError'){paused=true;playback()}
    })
  }
  function show(on,remember=false){
    arcade=on
    $('desk-loading').hidden=true
    portrait.hidden=on;canvas.hidden=!on||videoMode;video.hidden=!on||!videoMode
    mode.textContent=on?'Portrait':videoMode?'Arcade':'3D arcade'
    mode.title=on?'Show the portrait and price replay':'Show the animated desk'
    mode.setAttribute('aria-pressed',on)
    motion.hidden=!on
    monitor.show(!on)
    if(room)room.show(on)
    if(on)room?.update(series,event?.type)
    playback()
    if(remember)try{localStorage.setItem(key,on?'arcade':'portrait')}catch{}
  }
  function fallback(){
    room?.show(false)
    room=null
    videoMode=true
    video.muted=true
    video.src='./night-shift.mp4?v=prod1'
  }
  async function openArcade(remember){
    if(!room&&!videoMode){
      mode.disabled=true;mode.textContent='Loading…'
      try{
        if(!canvas.getContext('webgl2',{antialias:false,powerPreference:'low-power'}))fallback()
        else{
          const {createRoom}=await import('./office.js?v=prod1')
          room=await createRoom(canvas)
        }
      }catch(error){
        console.warn('Using the arcade recording.',error)
        fallback()
      }finally{mode.disabled=false}
    }
    show(true,remember)
  }
  mode.onclick=()=>arcade?show(false,true):openArcade(true)
  motion.onclick=()=>{paused=!paused;playback()}
  reduced.addEventListener('change',()=>{paused=reduced.matches;playback()})
  document.addEventListener('visibilitychange',playback)
  canvas.addEventListener('webglcontextlost',()=>{fallback();show(arcade)})
  video.addEventListener('error',()=>{if(arcade){show(false);mode.hidden=true}})
  let auto=true
  try{auto=localStorage.getItem(key)!=='portrait'}catch{}
  queueMicrotask(()=>auto?openArcade(false):show(false))
  return (data,item)=>{
    series=data;event=item
    monitor.update(data,item)
    if(arcade)room?.update(data,item?.type)
  }
}
