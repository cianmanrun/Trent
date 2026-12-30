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
    if(!series.length)return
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
    g.fillText((paused?'II ':held>0?'T+'+b.t+' ':'')+b.c.toFixed(2),16,34,208)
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
    const name=b.type==='buy'?'TEST BUY':b.type==='down'?'DUMP':b.type==='up'?'PUMP':'REPLAY'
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
    button.title=paused?'Resume sandbox price replay':'Pause sandbox price replay'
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
      at=item?data.indexOf(item):paused?data.length-1:Math.min(19,data.length-1)
      elapsed=0;held=item?2150:0
      draw();schedule()
    }
  }
}

export function setupDesk(){
  const $=id=>document.getElementById(id)
  const canvas=$('arcade'),mode=$('mode'),portrait=$('portrait')
  const monitor=priceMonitor($('terminal'),portrait)
  const key='tt-desk-view-v1'
  let room,arcade=false,series=[],event
  function show(on){
    arcade=on
    portrait.hidden=on;canvas.hidden=!on
    mode.textContent=on?'Portrait':'3D arcade'
    mode.title=on?'Show the portrait and price replay':'Play with two original 3D traders'
    mode.setAttribute('aria-pressed',on)
    monitor.show(!on)
    if(room)room.show(on)
    if(on)room.update(series,event?.type)
    try{localStorage.setItem(key,on?'arcade':'portrait')}catch{}
  }
  async function toggle(){
    if(room)return show(!arcade)
    mode.disabled=true;mode.textContent='Loading…'
    try{
      const {createRoom}=await import('./office.js?v=desk2')
      if(!canvas.getContext('webgl2',{antialias:false,powerPreference:'low-power'}))throw Error('WebGL 2 unavailable')
      room=createRoom(canvas)
      show(true)
    }catch{
      room=null;show(false)
      mode.textContent='Retry 3D'
      mode.title='3D requires WebGL 2. Enable graphics acceleration and retry.'
      $('speech').lastElementChild.textContent='3D unavailable. Enable WebGL 2 to retry.'
    }finally{mode.disabled=false}
  }
  mode.onclick=toggle
  canvas.addEventListener('webglcontextlost',()=>{show(false)})
  try{if(localStorage.getItem(key)==='arcade')queueMicrotask(toggle)}catch{}
  return (data,item)=>{
    series=data;event=item
    monitor.update(data,item)
    if(arcade)room.update(data,item?.type)
  }
}
