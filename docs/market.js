// Read-only data pipeline shared by Pages and the scheduled collector.
export const wallet='56aF6HAtTMFYdccVjgjNfWMkLYGcc6kvNm7EMQkJQWBC'
export const runtime='https://raw.githubusercontent.com/cianmanrun/Trent/oracle/'
const root='https://api.geckoterminal.com/api/v2/networks/solana'
const alphabet='123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz'
export const validKey=(s,n=32)=>{
  if(typeof s!=='string'||s.length<n||s.length>Math.ceil(n*1.37))return false
  let x=0n
  for(const c of s){const i=alphabet.indexOf(c);if(i<0)return false;x=x*58n+BigInt(i)}
  return (s.match(/^1*/)[0].length+(x?Math.ceil(x.toString(16).length/2):0))===n
}
export function config(obj){
  if(!obj||obj.version!==1)throw Error('Invalid settings')
  for(const k of ['mint','pool','wallet'])if(obj[k]!==null&&!validKey(obj[k]))throw Error('Invalid '+k)
  if(obj.x!==null&&!/^[a-z0-9_]{1,15}$/i.test(obj.x))throw Error('Invalid handle')
  if(obj.wallet!==wallet)throw Error('Unexpected reserve')
  if(!obj.mint&&(obj.pool||obj.curve))throw Error('Missing mint')
  if(obj.curve&&!validKey(obj.curve))throw Error('Invalid curve')
  if(!Number.isSafeInteger(obj.revision)||obj.revision<1)throw Error('Invalid revision')
  return obj
}
export async function json(url,options={}){
  const r=await fetch(url,{cache:'no-store',signal:AbortSignal.timeout(9500),...options})
  if(!r.ok)throw Error('HTTP '+r.status)
  return r.json()
}
export const now=()=>Math.floor(Date.now()/1000)
export const minute=t=>Math.floor(t/60)*60
export const stamp=t=>new Date(t*1000).toISOString().slice(11,16)
export const usd=n=>!Number.isFinite(n)?'—':n>=1?n.toFixed(2):n<1e-9?n.toExponential(2):n.toFixed(Math.max(4,2-Math.floor(Math.log10(n))))
export const signed=n=>(n>=0?'+':'−')+Math.abs(n).toFixed(2)+'%'
const quotes={
  up:['What the fuck just launched?!','Who put a rocket under this thing? Fuck!','Fuck, we’re going vertical!'],
  down:['Where the fuck did the floor go?','Aw, fuck. There goes my coffee.','What the fuck was that red candle?!']
}
export function bar(row){
  if(!Array.isArray(row))return
  const [t,o,h,l,c,v]=row
  if(!Number.isSafeInteger(t)||t%60||t<1_600_000_000||
    ![o,h,l,c,v].every(n=>Number.isFinite(n)&&n>0)||h<Math.max(c,o)||l>Math.min(c,o))return
  const move=100*(c-o)/o
  if(!Number.isFinite(move))return
  const type=Math.abs(move)>=5-1e-10?(move>0?'up':'down'):null
  return {t,o,h,l,c,v,type,move,rage:Math.min(100,Math.round(Math.abs(move)*10)),quote:type?quotes[type][t/60%3]:''}
}
export function merge(rows,time=now()){
  const map=new Map()
  for(const row of rows){
    const b=bar(row)
    if(b&&b.t<minute(time))map.set(b.t,b)
  }
  return [...map.values()].sort((a,b)=>a.t-b.t)
}
export const compact=b=>[b.t,b.o,b.h,b.l,b.c,b.v]
export async function discover(mint){
  if(!validKey(mint))throw Error('Invalid mint')
  const pools=await json(root+'/tokens/'+mint+'/pools')
  const candidates=pools.data.filter(p=>p.relationships?.base_token?.data?.id==='solana_'+mint&&validKey(p.attributes?.address))
  const score=p=>Number(p.attributes.volume_usd?.h24||0)
  const best=candidates.sort((a,b)=>score(b)-score(a))[0]
  if(!best)throw Error('Pair not indexed')
  return best.attributes.address
}
export async function candles(mint,pool,limit=180){
  if(!validKey(pool)||!validKey(mint))throw Error('Invalid address')
  const body=await json(root+'/pools/'+pool+'/ohlcv/minute?aggregate=1&limit='+limit+'&currency=usd&token=base')
  const data=body.data?.attributes?.ohlcv_list
  if(body.meta?.base?.address!==mint||!Array.isArray(data))throw Error('Unverified market')
  return merge(data)
}
export async function fetchMarket(cfg,lastPool=null,limit=180){
  const pool=cfg.pool||lastPool||await discover(cfg.mint)
  const bars=await candles(cfg.mint,pool,limit)
  return {pool,bars}
}
export const windowStart=time=>minute(time)-3600
export function metrics(bars,time){
  const cutoff=windowStart(time)
  const recent=bars.filter(b=>b.t>=cutoff&&b.t<minute(time)), hits=recent.filter(b=>b.type)
  const high=Math.max(...recent.map(b=>b.h)),low=Math.min(...recent.map(b=>b.l))
  const rise=Math.max(0,...recent.map(b=>b.move)),fall=Math.min(0,...recent.map(b=>b.move))
  return [
    ['F-bombs',recent.length?hits.length:'—','One alert per completed one-minute candle moving at least 5%.'],
    ['Active minutes',recent.length||'—','Completed minutes with reported trading volume.'],
    ['Pump alerts',recent.length?hits.filter(b=>b.type==='up').length:'—','One-minute gains of 5% or more.'],
    ['Dump alerts',recent.length?hits.filter(b=>b.type==='down').length:'—','One-minute losses of 5% or more.'],
    ['Last alert rage',hits.length?hits.at(-1).rage+' / 100':'—','Rage score of the latest alert, independent of replay selection.'],
    ['Peak rage',hits.length?Math.max(...hits.map(b=>b.rage))+' / 100':'—','Highest score among triggered alerts.'],
    ['Biggest rise',rise>0?signed(rise):'—','Largest positive one-minute change from open to close.'],
    ['Biggest drop',fall<0?signed(fall):'—','Largest negative one-minute change from open to close.'],
    ['High · USD',usd(high),'Highest traded price reported for the window.'],
    ['Low · USD',usd(low),'Lowest traded price reported for the window.']
  ]
}
