import {config,json} from './market.js?v=split27'
const head='https://pogzvrauvophhmeqxhsj.supabase.co/functions/v1/trent-head'
export async function resolveHead(row,read=json){
  if(!row||typeof row.git_commit!=='string'||!/^[0-9a-f]{40}$/.test(row.git_commit)||
     !Number.isSafeInteger(row.revision)||row.revision<1)throw Error('Invalid journal reference')
  const cfg=config(await read('https://raw.githubusercontent.com/cianmanrun/Trent/'+row.git_commit+'/config.json'))
  if(cfg.revision!==row.revision)throw Error('Stale journal reference')
  return cfg
}
// Keep one long poll open while a foreground tab waits for the first mint.
// A timeout renews the poll. The ordinary GitHub paths stay independent.
export function watchLaunch(current,install){
  let controller,timer,errors=0
  const active=()=>!document.hidden&&navigator.onLine&&!current()?.mint
  async function poll(){
    if(controller||!active())return
    const request=controller=new AbortController()
    const stop=setTimeout(()=>request.abort(),53000)
    try{
      const response=await fetch(head+'?after='+(current()?.revision||0),{cache:'no-store',signal:request.signal})
      if(!response.ok)throw Error('Release feed unavailable')
      if(response.status!==204){
        const row=await response.json()
        if(row.revision>(current()?.revision||0)){
          const next=await resolveHead(row)
          if(controller===request&&active())install(next)
        }
      }
      errors=0
    }catch{if(controller===request)errors++}
    finally{
      clearTimeout(stop)
      if(controller===request){
        controller=null
        if(active())timer=setTimeout(poll,errors?Math.min(30000,1000*2**Math.min(errors,5)):200)
      }
    }
  }
  function reset(){
    clearTimeout(timer)
    controller?.abort()
    controller=null
    if(active())poll()
  }
  document.addEventListener('visibilitychange',reset)
  window.addEventListener('online',reset)
  window.addEventListener('offline',reset)
  reset()
  return reset
}
