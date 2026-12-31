// The live desk is the only view. Keep the same artwork on constrained devices.
export function setupDesk(){
  const canvas=document.getElementById('arcade')
  const video=document.getElementById('loop')
  const poster=document.getElementById('desk-loading')
  const reduced=matchMedia('(prefers-reduced-motion: reduce)')
  let room,series=[],event,useVideo=false
  function playback(){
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
    video.src='./night-shift.mp4?v=prod2'
    playback()
  }
  async function open(){
    try{
      if(!canvas.getContext('webgl2',{antialias:false,powerPreference:'low-power'}))return fallback()
      const {createRoom}=await import('./office.js?v=prod2')
      if(useVideo)return
      const scene=await createRoom(canvas)
      if(useVideo){scene.show(false);return}
      room=scene
      canvas.hidden=false
      poster.hidden=true
      room.show(true)
      room.update(series,event?.type)
      playback()
    }catch{fallback()}
  }
  reduced.addEventListener('change',playback)
  document.addEventListener('visibilitychange',playback)
  canvas.addEventListener('webglcontextlost',fallback)
  video.addEventListener('error',()=>{
    if(useVideo){poster.hidden=false;video.hidden=true;useVideo=false}
  })
  queueMicrotask(open)
  return (data,item)=>{
    series=data;event=item
    room?.update(data,item?.type)
  }
}
