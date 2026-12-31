import {scan,inventory,vaults} from './solana.js?v=3'
import {readout} from './display.js?v=vfd1'
import {setupDesk} from './desk.js?v=prod2'
import {json,config,runtime,wallet,validKey,metrics,merge,compact,fetchMarket,now,minute,stamp,usd,signed} from './market.js'
const $=id=>document.getElementById(id)
const desk=setupDesk()
const chart=$('chart'),ctx=chart.getContext('2d')
const short=s=>s.slice(0,5)+'…'+s.slice(-5)
const fmt=n=>n.toLocaleString('en-US',{maximumFractionDigits:9})
const fullTime=t=>new Date(t*1000).toISOString().replace('T',' ').slice(0,16)+' UTC'
let data=[],events=[],receipts=[],current,focus,ledger=false,settings=null,pool=null,all=[]
let book=null,readingWallet=false,supply=null
let source='',failed=false,busy=false,lastCheck=0,unavailable=false,account=null,accountAt=0,scanned=false,liveStart=minute(now())
function node(name,text,cls){
  const el=document.createElement(name)
  if(cls)el.className=cls
  if(text!==undefined)el.textContent=text
  return el
}
function link(el,url){
  el.href=url;el.target='_blank';el.rel='noopener noreferrer'
  return el
}
function status(title,reason){
  $('status').textContent=title
  $('reason').textContent=reason
}
const stale=()=>!data.length||now()-data.at(-1).t>210||failed
function balances(){
  const buys=receipts.filter(r=>r.kind==='Buyback'),fund=receipts.filter(r=>r.kind==='Funding')
  const sum=arr=>fmt(arr.reduce((a,r)=>a+r.lamports,0)/1e9)
  const locked=receipts.filter(r=>r.kind==='Lock')
  const rawLocked=locked.reduce((s,r)=>s+BigInt(r.amount),0n)
  const share=supply&&Number(supply)>0?fmt(Number(rawLocked)*100/Number(supply))+'%':'—'
  const deposits=scanned?sum(fund):'—'
  const paid=scanned&&settings.mint?sum(buys):'—'
  return [['Reserve · SOL',account==null?'—':fmt(account/1e9)],['Direct funding · SOL',deposits],
    ['Buyback debits · SOL',paid],['Buybacks',paid==='—'?'—':buys.length],
    ['Tokens received',paid==='—'?'—':fmt(buys.reduce((a,r)=>a+Number(r.amount)/10**r.decimals,0))],
    ['Average debit · SOL',buys.length?fmt(buys.reduce((a,r)=>a+r.lamports,0)/1e9/buys.length):'—'],
    ['Claim net · SOL',scanned?sum(receipts.filter(r=>r.kind==='Claim')):'—'],
    ['Locks',paid==='—'?'—':locked.length],['Tokens locked',paid==='—'?'—':fmt(Number(rawLocked)/10**(locked[0]?.decimals??0))],
    ['Supply locked',scanned?share:'—']]
}
function renderStats(){
  const stats=ledger?balances():metrics(stale()?[]:all,now())
  $('stats').replaceChildren(...stats.map(([label,value])=>{
    const box=node('div'),dd=node('dd')
    if(String(value).length>9)dd.className='amount'
    readout(dd,value)
    box.append(node('dt',label),dd)
    return box
  }))
}
function tab(chain){
  ledger=chain
  $('chain').setAttribute('aria-pressed',chain)
  $('events').setAttribute('aria-pressed',!chain)
  $('ledger').hidden=!chain;$('log').hidden=chain
  $('basis').textContent=chain?'Solana · Mainnet':'1m candles'
  $('statsTitle').textContent=chain?'Buyback desk':'F-Bomb Oracle'
  $('note').textContent=chain?'Finalized · UTC':'Select a row to replay'
  renderStats()
  if(chain){balance();readReserve()}
}
function renderReceipts(){
  const lines=receipts.map(r=>{
    const dt=node('time',stamp(r.t))
    dt.title=fullTime(r.t)
    const el=node('div',undefined,'receipt')
    if(r.kind==='Lock')el.title='Unlocks '+fullTime(r.unlockAt)+' · '+r.escrow
    const a=link(node('a','Solscan ↗'),'https://solscan.io/tx/'+r.signature)
    el.append(node('b',r.kind),node('span',fmt(r.lamports/1e9)),node('span',r.amount?fmt(Number(r.amount)/10**r.decimals):'—'),dt,a)
    return el
  })
  if(!lines.length)lines.push(node('strong',scanned?'No matching receipts':'Awaiting reserve records'),
    node('p','Deposits, fee claims, buybacks and 100-year locks appear here after finalization. Open Reserve to check the wallet.'))
  $('receipts').replaceChildren(...lines)
}
function renderRows(){
  const list=$('rows')
  const entries=events.slice().reverse().map(e=>{
    const row=node('button',undefined,'row');row.dataset.t=e.t;row.title=fullTime(e.t)
    const name=e.type==='up'?'Pump':'Dump'
    ;[stamp(e.t),name,signed(e.move),e.quote,e.rage].forEach((value,i)=>{
      row.append(node(i===1?'b':'span',value,i===1||i===2?e.type:''))
    })
    row.onclick=()=>select(e)
    return row
  })
  if(!entries.length)entries.push(node('p',!settings?.mint?'Alerts begin after launch. A 5% move in one minute triggers a reaction.':!data.length?'Waiting for closed candles.':'No qualifying move in the displayed candles.','empty'))
  list.replaceChildren(...entries)
}
function select(item,trigger=true){
  current=item;focus=null
  if(trigger)desk(data,item)
  $('latest').hidden=!item
  $('speech').firstElementChild.textContent='Oracle'
  $('speech').lastElementChild.textContent=item?.quote??'I’m listening for a 5% move.'
  for(const row of $('rows').querySelectorAll('button'))row.setAttribute('aria-current',Number(row.dataset.t)===item?.t)
  plot()
}
function render(){
  const last=data.at(-1)
  $('standby').hidden=!!last
  $('chart').hidden=!last
  $('detail').hidden=!last
  $('pair').hidden=!pool
  if(pool)link($('pair'),'https://www.geckoterminal.com/solana/pools/'+pool)
  readout($('index'),last?usd(last.c):'—')
  $('index').classList.toggle('long',!!last&&usd(last.c).length>8)
  $('health').textContent=!navigator.onLine?'Offline · reconnecting':!settings?'Reading configuration':!settings.mint?'Awaiting launch':!last?'Awaiting price feed':(stale()?'Last candle · ':source+' · ')+stamp(last.t)+' UTC'
  if(!last){
    if(!navigator.onLine)status('Offline','Reconnecting automatically.')
    else if(!settings)status(unavailable?'Feed unavailable':'Checking market','The oracle watches one-minute price moves.')
    else if(!settings.mint)status('Waiting for launch','One minute. Five percent in either direction. Trent reacts.')
    else status(failed?'Waiting for market data':'Waiting for a close', 'The first completed candle will appear automatically.')
  }
  renderStats()
  plot()
}
function apply(rows,nextPool,src){
  if(!nextPool||!validKey(nextPool)||settings?.pool&&settings.pool!==nextPool)return
  if(pool&&pool!==nextPool&&src==='Archive')return
  const changed=pool!==nextPool
  const prev=changed?[]:all.map(compact)
  const bars=merge(src==='Archive'?[...rows,...prev]:[...prev,...rows]).slice(-1440)
  if(!bars.length)return
  const previous=data.at(-1)?.t
  pool=nextPool
  if(src!=='Archive'||!data.length||previous<bars.at(-1).t)source=src
  const old=current?.t
  all=bars
  const next=bars.slice(-60)
  if(!changed&&JSON.stringify(data.map(compact))===JSON.stringify(next.map(compact)))return
  data=next;events=data.filter(b=>b.type)
  const hit=events.at(-1)
  const alert=hit&&hit.t>=liveStart&&hit.t>(previous||0)&&now()-hit.t<160
  renderRows()
  select(alert?hit:events.find(b=>b.t===old))
}
function showBudget(){
  const fees=book?.fees
  $('pumpFees').textContent=fees?fmt(fees.pumpFees/1e9)+' SOL':'—'
  $('swapFees').textContent=fees?fmt(fees.swapFees/1e9)+' WSOL':'—'
  const outstanding=inventory(book)
  $('outstanding').textContent=outstanding===null||!settings?.mint?'—':fmt(Number(outstanding)/10**settings.decimals)
  $('reserveRead').textContent=book?.scannedAt?'Finalized · '+fullTime(book.scannedAt):'Waiting for a finalized read'
}
link($('pumpFees'),'https://solscan.io/account/'+vaults.curve)
link($('swapFees'),'https://solscan.io/account/'+vaults.swap)
async function balance(){
  try{
    const r=await json('https://solana-rpc.publicnode.com',{method:'POST',headers:{'content-type':'application/json'},
      body:JSON.stringify({id:1,jsonrpc:'2.0',method:'getBalance',params:[wallet,{commitment:'finalized'}]})})
    if(!Number.isSafeInteger(r.result?.value))throw Error()
    account=r.result.value;accountAt=now()
  }catch{}
  $('amount').textContent=account==null?'Balance unavailable':fmt(account/1e9)+' SOL'
  $('checked').textContent=accountAt?'Last read · '+fullTime(accountAt):'Check Solscan for the latest balance.'
  if(ledger)renderStats()
}
const phase=()=>Math.floor(now()/60)
async function archive(cfg){
  const a=await json(runtime+'feed.json?m='+phase())
  if(cfg!==settings||a.mint!==cfg.mint||a.wallet!==wallet||a.version!==1)return
  if(a.pool&&cfg.mint)apply(a.bars,a.pool,'Archive')
  if(!a.scannedAt)return
  if(book&&book.slot>=a.slot)return
  setBook(a)
}
function setBook(a){
  book=a
  showBudget()
  const before=receipts[0]?.signature
  receipts=a.receipts.filter(r=>validKey(r.signature,64)&&['Funding','Buyback','Lock','Claim'].includes(r.kind)&&Number.isSafeInteger(r.lamports)&&Number.isSafeInteger(r.t))
  if(accountAt<a.scannedAt){
    account=a.balance;accountAt=a.scannedAt
    $('amount').textContent=fmt(account/1e9)+' SOL'
    $('checked').textContent='Last read · '+fullTime(accountAt)
  }
  supply=a.supply
  scanned=!a.pending
  renderReceipts();plot()
  const b=receipts.find(r=>r.kind==='Buyback')
  if(b&&receipts[0]===b&&b.signature!==before&&b.t>=liveStart) {
    desk(data,{type:'buy'})
    $('speech').firstElementChild.textContent='Buyer'
    $('speech').lastElementChild.textContent='Buyback finalized. Check the receipt.'
  }
}
async function readReserve(){
  if(readingWallet||!settings||document.hidden||!navigator.onLine)return
  readingWallet=true
  const cfg=settings
  try{
    const a=await scan(cfg.mint,book||{receipts:[]})
    if(cfg!==settings||book&&book.slot>a.slot)return
    setBook({...a,scannedAt:now()})
    if(ledger)renderStats()
  }catch{/* Keep the last finalized snapshot on RPC outages. */}
  finally{readingWallet=false}
}
async function update(cfg,force=false){
  if(!cfg||busy===cfg)return
  busy=cfg
  const tasks=[]
  if(force||now()-lastCheck>=60){lastCheck=now();tasks.push(archive(cfg))}
  if(cfg.mint){
    tasks.push(fetchMarket(cfg,force||!pool||stale()?null:pool).then(r=>{
      if(settings!==cfg)return
      failed=false;apply(r.bars.map(compact),r.pool,'GeckoTerminal')
    }).catch(()=>{if(settings===cfg)failed=true}))
  }
  await Promise.allSettled(tasks)
  if(settings===cfg){busy=false;render()}
}
function install(cfg){
  if(settings&&cfg.revision<=settings.revision)return
  const changed=cfg.mint!==settings?.mint||cfg.pool!==settings?.pool
  settings=cfg
  if(changed){
    data=[];events=[];all=[];receipts=[];pool=null;book=null;supply=null;scanned=false;failed=false;lastCheck=0;liveStart=minute(now())
    select(null);renderRows();renderReceipts()
  }
  if(cfg.mint){
    const ca=$('ca')
    ca.querySelector('b').textContent=short(cfg.mint);ca.title=cfg.mint
    link(ca,'https://pump.fun/coin/'+cfg.mint)
    $('copy').hidden=false
  }else{
    $('ca').querySelector('b').textContent='TBA';$('ca').removeAttribute('href');$('ca').title='';$('copy').hidden=true
  }
  if(cfg.x){
    link($('social'),'https://x.com/'+cfg.x)
    $('social').querySelector('b').textContent='@'+cfg.x
  }else{$('social').removeAttribute('href');$('social').querySelector('b').textContent='TBA'}
  render();update(cfg,true);if(cfg.mint)readReserve()
}

function plot(){
  const width=chart.clientWidth,height=chart.clientHeight
  if(!width||!height||!data.length)return
  const scale=Math.min(window.devicePixelRatio||1,2)
  if(chart.width!==Math.round(width*scale)||chart.height!==Math.round(height*scale)){
    chart.width=Math.round(width*scale);chart.height=Math.round(height*scale)
  }
  ctx.setTransform(scale,0,0,scale,0,0)
  ctx.clearRect(0,0,width,height)
  const top=height<300?61:68, bottom=height-45, right=width-(width<520?55:72)
  const spacing=(right-12)/Math.max(16,data.length)
  let low=Math.min(...data.map(b=>b.l)),high=Math.max(...data.map(b=>b.h))
  if(low===high){low*=.995;high*=1.005}
  const y=v=>Math.round(bottom-(v-low)/(high-low||1)*(bottom-top))
  const cursor=focus??current
  $('detail').textContent=cursor?stamp(cursor.t)+'   O '+usd(cursor.o)+'   C '+usd(cursor.c)+'   '+signed(cursor.move):'1m  /  USD  /  ±5% trigger'
  const line=(x1,y1,x2,y2,color)=>{
    ctx.strokeStyle=color;ctx.beginPath();ctx.moveTo(x1,y1);ctx.lineTo(x2,y2);ctx.stroke()
  }
  ctx.font=width<520?'bold 12px Doto,monospace':'bold 13px Doto,monospace';ctx.textAlign='center';ctx.textBaseline='middle'
  const last=data.at(-1),py=y(last.c),labelX=right+(width-right)/2
  ctx.setLineDash([1,6])
  for(let i=0;i<=4;i++){
    const v=low+(high-low)*i/4,ty=y(v)
    line(10,ty+.5,right,ty+.5,'#1b5452')
    ctx.fillStyle='#26f0f1'
    if(Math.abs(ty-py)>18)ctx.fillText(usd(v),labelX,ty,width-right-8)
  }
  ctx.setLineDash([4,4]);line(10,py+.5,right,py+.5,'#926522');ctx.setLineDash([])
  ctx.fillStyle='#fca311';ctx.fillRect(right,py-10,width-right-6,20)
  ctx.fillStyle='#060400';ctx.font='bold 12px monospace';ctx.fillText(usd(last.c),labelX-3,py,width-right-10)
  ctx.font=width<520?'bold 12px Doto,monospace':'bold 13px Doto,monospace'
  const bar=Math.max(2,Math.floor(spacing*.6))
  data.forEach((b,i)=>{
    const x=b.x=Math.round(12+(Math.max(0,16-data.length)+i+.5)*spacing)
    if(i% (width<490?15:10)===3){
      ctx.fillStyle='#d99526';ctx.fillText(stamp(b.t),x,height-16)
    }
    if(cursor===b) {
      ctx.fillStyle='#26f0f123';ctx.fillRect(x-spacing*.5,top-24,spacing,height-top-3)
    }
    line(x+.5,y(b.h),x+.5,y(b.l),'#ffc971')
    const yy=Math.min(y(b.c),y(b.o)),bh=Math.max(1,Math.abs(y(b.c)-y(b.o)))
    ctx.shadowColor='#fca31199';ctx.shadowBlur=4
    ctx.fillStyle='#fca311';ctx.fillRect(x-Math.floor(bar/2),yy,bar,bh)
    ctx.shadowBlur=0
    if(b.c>=b.o&&bar>2&&bh>2){
      ctx.fillStyle='#201401';ctx.fillRect(x-Math.floor(bar/2)+1,yy+1,bar-2,bh-2)
    }
  })
  for(const r of receipts){
    if(r.kind!=='Buyback')continue
    const b=data.find(c=>c.t===minute(r.t))
    if(!b)continue
    const yy=b.type==='down'?y(b.h)-14:y(b.l)+14
    ctx.fillStyle='#26f0f1';ctx.fillRect(b.x-7,yy-7,14,14)
    ctx.fillStyle='#060400';ctx.font='bold 11px monospace';ctx.fillText('B',b.x,yy)
    b.buyY=yy
  }
  const drawOrder=events.filter(e=>e!==cursor)
  if(cursor?.type)drawOrder.push(cursor)

  for(const b of drawOrder){
    const buy=b.type==='buy',x=b.x,r=b===cursor?10:8
    const sy=b.type==='down'?1:-1
    const anchor=sy>0?y(b.l):y(b.h)
    const cy=anchor+sy*(r+5)
    const color=buy?'#26f0f1':'#ff636a'
    b.my=cy
    ctx.fillStyle=color
    const crowded=drawOrder.some(other=>other!==b && Math.abs(other.x-x)<r*2+1 &&
      Math.abs((other.type==='down'?y(other.l)+13:y(other.h)-13)-cy)<r*2+1)
    if(crowded && cursor!==b && b!==events.at(-1)){
      ctx.fillRect(x-2,cy-2,5,5)
      continue
    }
    if(cursor!==b && cursor?.type && Math.abs(cursor.x-x)<20 &&
       Math.abs((cursor.type==='down'?y(cursor.l)+15:y(cursor.h)-15)-cy)<20)continue
    ctx.fillRect(x-r,cy-r,2*r,2*r)
    ctx.beginPath();ctx.moveTo(x-4,cy-sy*r);ctx.lineTo(x,anchor+sy);ctx.lineTo(x+4,cy-sy*r);ctx.fill()
    ctx.fillStyle='#060400';ctx.font='bold 11px monospace';ctx.fillText(buy?'B':'F!',x,cy+.5)
  }
}
function point(ev){
  if(!data.length)return null
  const rect=chart.getBoundingClientRect(),x=ev.clientX-rect.left,y=ev.clientY-rect.top
  const marker=events.filter(b=>Math.abs(b.x-x)<10&&Math.abs(b.my-y)<11)
    .sort((a,b)=>Math.hypot(a.x-x,a.my-y)-Math.hypot(b.x-x,b.my-y))[0]
  return marker??data.reduce((a,b)=>Math.abs(a.x-x)<Math.abs(b.x-x)?a:b)
}
chart.onpointermove=e=>{
  if(e.pointerType==='touch')return
  const b=point(e);if(!b)return;chart.style.cursor=b.type?'pointer':'crosshair'
  if(focus!==b){focus=b;plot()}
}
chart.onpointerleave=()=>{focus=null;plot()}
chart.onclick=e=>{
  const b=point(e)
  if(!b)return
  if(b.buyY&&Math.abs(e.clientY-chart.getBoundingClientRect().top-b.buyY)<9){tab(true);return}
  if(!b.type){focus=b;plot();return}
  tab(false);select(b)
  const row=$('rows').querySelector('[aria-current=true]')
  if(row)$('rows').scrollTop=row.getBoundingClientRect().top-$('rows').getBoundingClientRect().top+$('rows').scrollTop
}
let reading=false,lastDirect=0
let apiBusy=false,pausedUntil=0
async function directRead(){
  if(apiBusy||now()<pausedUntil)return
  apiBusy=true
  try{
    const url='https://api.github.com/repos/cianmanrun/Trent/contents/config.json?ref=oracle&t='+Math.floor(Date.now()/2000)
    const r=await fetch(url,{headers:{Accept:'application/vnd.github.raw+json'},cache:'no-store',signal:AbortSignal.timeout(6000)})
    if([403,429].includes(r.status)||Number(r.headers.get('x-ratelimit-remaining')??60)<10)
      pausedUntil=Number(r.headers.get('x-ratelimit-reset'))||now()+3600
    if(!r.ok)throw Error('Configuration read unavailable')
    install(config(await r.json()))
  }finally{apiBusy=false}
}
// Limit the fast path on the public API. The regular observer keeps
// working when the visitor shares a network with a depleted GitHub quota.
const entry=now()
const fast=setInterval(()=>{
  if(settings?.mint||now()-entry>50){clearInterval(fast);return}
  if(!document.hidden&&navigator.onLine)directRead().catch(()=>{})
},2500)
async function sync(direct=false){
  if(reading)return
  reading=true
  const jobs=[json(runtime+'config.json?m='+phase()).then(config).then(install)]
  if(direct||now()-lastDirect>90){
    lastDirect=now()
    jobs.push(directRead())
  }
  const results=await Promise.allSettled(jobs)
  reading=false;unavailable=results.every(r=>r.status==='rejected');render()
}
$('rules').onclick=()=>$('about').showModal()
$('reserve').onclick=()=>{$('fund').showModal();showBudget();balance();readReserve()}
$('events').onclick=()=>tab(false)
$('chain').onclick=()=>tab(true)
$('latest').onclick=()=>select(null)
$('copy').onclick=async()=>{
  if(!settings?.mint)return
  try{await navigator.clipboard.writeText(settings.mint);$('copy').textContent='Copied'}
  catch{window.prompt('Contract address',settings.mint)}
  setTimeout(()=>{$('copy').textContent='Copy CA'},1600)
}
async function refresh(){
  $('refresh').disabled=true
  try{await sync(true);await Promise.all([update(settings,true),readReserve()])}
  finally{$('refresh').disabled=false}
}
$('refresh').onclick=refresh
readout($('five'),5)
renderRows();renderReceipts();tab(false);render();sync(true)
setInterval(()=>{if(!document.hidden&&navigator.onLine){sync();update(settings)}},15000)
document.addEventListener('visibilitychange',()=>{if(!document.hidden){sync(true);update(settings,true)}})
window.addEventListener('online',refresh)
window.addEventListener('offline',render)
new ResizeObserver(plot).observe(chart)
document.fonts.ready.then(plot)

setInterval(()=>{if(ledger||settings?.mint||$('fund').open)readReserve()},12000)
