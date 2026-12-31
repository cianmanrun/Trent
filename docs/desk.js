// The live desk is the only view. Keep the same artwork on constrained devices.
import {lettering} from './lettering.js?v=act10'
export function setupDesk(){
  const canvas=document.getElementById('arcade')
  const video=document.getElementById('loop')
  const poster=document.getElementById('desk-loading')
  const reduced=matchMedia('(prefers-reduced-motion: reduce)')
  let room,series=[],useVideo=false
  const pending=new Set()
  const fx=lettering(document.getElementById('lettering'),()=>room?.mouth(),reduced)
  const clips={up:'call-up',down:'call-down',buy:'bid'}
  let clip='',cutaway=false
  function play(type){
    const bar=series.at(-1)
    if(!type&&cutaway)return
    cutaway=!!clips[type]&&!reduced.matches
    const next=cutaway?clips[type]:bar&&bar.c<bar.o?'red-shift':'night-shift'
    if(next!==clip){
      clip=next
      video.loop=!cutaway
      video.src='./'+clip+'.mp4?v=act10'
    }else if(cutaway)video.currentTime=0
    playback()
  }
  video.addEventListener('ended',()=>{cutaway=false;play()})
  function playback(){
    if(reduced.matches||document.hidden)fx.clear()
    room?.pause(reduced.matches)
    if(!useVideo)return
    if(reduced.matches||document.hidden)video.pause()
    else video.play().catch(()=>{})
  }
  function fallback(){
    if(useVideo)return
    useVideo=true
    room?.show(false)
    room=null
    canvas.hidden=true
    video.hidden=false
    poster.hidden=true
    video.muted=true
    play()
    flush()
  }
  async function open(){
    try{
      if(!canvas.getContext('webgl2',{antialias:false,powerPreference:'low-power'}))return fallback()
      const {createRoom}=await import('./office.js?v=act10')
      if(useVideo)return
      const scene=await createRoom(canvas)
      if(useVideo){scene.show(false);return}
      room=scene
      canvas.hidden=false
      poster.hidden=true
      room.show(true)
      room.update(series,null)
      playback()
      flush()
    }catch{fallback()}
  }
  reduced.addEventListener('change',playback)
  document.addEventListener('visibilitychange',playback)
  canvas.addEventListener('webglcontextlost',fallback)
  video.addEventListener('error',()=>{
    if(useVideo){poster.hidden=false;video.hidden=true;useVideo=false}
  })
  function react(type){
    room?.update(series,type)
    if(useVideo)play(type)
    fx.fire(type)
  }
  function flush(){
    for(const type of pending)react(type)
    pending.clear()
  }
  queueMicrotask(open)
  return (data,item)=>{
    series=data
    if(!room&&!useVideo){
      if(item?.type)pending.add(item.type)
      return
    }
    react(item?.type)
  }
}
