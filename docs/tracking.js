import {wallet,validKey} from './market.js'
import {partner,rpc,isLaunchBuy} from './solana.js?v=launch16'

export const owners=[wallet,partner]
export function combine(primary,secondary){
  const seen=new Set(),rows=[]
  for(const [index,source] of [primary,secondary].entries()){
    for(const r of source?.receipts||[]){
      if(index&&isLaunchBuy(r))continue
      if(r.owner&&r.owner!==owners[index])continue
      if(index&&r.kind!=='Buyback'&&r.kind!=='Burn')continue
      const key=owners[index]+':'+r.signature
      if(seen.has(key))continue
      seen.add(key)
      rows.push({...r,owner:owners[index]})
    }
  }
  return rows.sort((a,b)=>b.slot-a.slot||b.t-a.t)
}
export async function holding(cfg,owner,call=rpc,known=null){
  if(!owners.includes(owner)||!validKey(cfg.mint))throw Error('Invalid position')
  const options={encoding:'jsonParsed',commitment:'finalized'}
  const address=cfg.tracking?.accounts?.[owners.indexOf(owner)]
  let context,value
  if(known!==null&&validKey(address)){
    const keys=[...new Set([address,...known.filter(k=>validKey(k))])]
    const response=await call('getMultipleAccounts',[keys,options])
    if(response.value.length!==keys.length)throw Error('Incomplete balances')
    context=response.context
    value=response.value.map((account,i)=>({pubkey:keys[i],account})).filter(r=>r.account)
  }else{
    const response=await call('getTokenAccountsByOwner',[owner,{mint:cfg.mint},options])
    context=response.context;value=response.value
  }
  let units=0n
  const seen=new Set()
  for(const row of value){
    const info=row.account.data.parsed.info
    if(info.owner!==owner||info.mint!==cfg.mint||info.tokenAmount.decimals!==cfg.decimals||
      !/^[0-9]{1,20}$/.test(info.tokenAmount.amount)||seen.has(row.pubkey))throw Error('Position mismatch')
    seen.add(row.pubkey)
    units+=BigInt(info.tokenAmount.amount)
  }
  return {owner,slot:context.slot,units:String(units),accounts:[...seen]}
}
// Notifications only wake up the pinned, finalized RPC readers. A socket
// message cannot add a receipt, mark a buy or change an amount directly.
export function subscribe(cfg,refresh){
  let socket,retry,timer,stopped=false,delay=1000
  const topics=[...owners,cfg.curve,cfg.tracking?.pool,cfg.tracking?.curveVault,cfg.tracking?.swapVault,...(cfg.tracking?.accounts||[])]
  const dirty=new Set()
  function signal(index){
    dirty.add(index)
    if(!timer)timer=setTimeout(()=>{
      timer=0
      if(!stopped)refresh([...dirty])
      dirty.clear()
    },1250)
  }
  function connect(){
    if(stopped||document.hidden||!navigator.onLine)return
    const ids=new Map()
    try{socket=new WebSocket('wss://solana-rpc.publicnode.com')}catch{return}
    const ws=socket
    ws.onopen=()=>topics.forEach((key,i)=>validKey(key)&&ws.send(JSON.stringify({
      jsonrpc:'2.0',id:i+1,method:'logsSubscribe',params:[{mentions:[key]},{commitment:'finalized'}]
    })))
    ws.onmessage=e=>{
      if(stopped||ws!==socket)return
      let r
      try{r=JSON.parse(e.data)}catch{return}
      if(r.id&&Number.isInteger(r.result)){ids.set(r.result,r.id-1);delay=1000}
      if(r.method==='logsNotification'&&ids.has(r.params?.subscription)&&r.params.result?.value?.err===null)
        signal([0,1,2,2,2,2,0,1][ids.get(r.params.subscription)])
    }
    ws.onclose=()=>{
      if(stopped||ws!==socket)return
      retry=setTimeout(connect,delay);delay=Math.min(delay*2,30000)
    }
  }
  function reset(){
    const old=socket;socket=null
    old?.close();clearTimeout(retry)
    connect()
  }
  document.addEventListener('visibilitychange',reset)
  window.addEventListener('online',reset)
  connect()
  return ()=>{
    stopped=true;clearTimeout(timer);clearTimeout(retry);socket?.close()
    document.removeEventListener('visibilitychange',reset)
    window.removeEventListener('online',reset)
  }
}
