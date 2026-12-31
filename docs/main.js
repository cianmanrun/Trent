import {watchLaunch} from './launch.js'
import {scan,inventory,partner,rpc} from './solana.js?v=launch17'
import {rewards} from './rewards.js?v=w1v15'
import {combine,owners,subscribe,holding} from './tracking.js?v=launch17'
import {readout} from './display.js?v=vfd1'
import {watchBuys} from './reactions.js?v=act10'
import {setupDesk} from './desk.js?v=act10'
import {json,config,runtime,wallet,validKey,metrics,windowStart,merge,compact,fetchMarket,now,minute,stamp,usd,signed} from './market.js?v=9'
import {transactionStats,sol,tokens} from './stats.js?v=ttmm20'
const $=id=>document.getElementById(id)
const desk=setupDesk()
let bought=watchBuys(now())
const chart=$('chart'),ctx=chart.getContext('2d')
const short=s=>s.slice(0,5)+'…'+s.slice(-5)
const fmt=n=>n.toLocaleString('en-US',{maximumFractionDigits:9})
const fullTime=t=>new Date(t*1000).toISOString().replace('T',' ').slice(0,16)+' UTC'
let data=[],events=[],receipts=[],current,focus,ledger=true,settings=null,pool=null,all=[]
let book=null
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
const stale=()=>!data.length||now()-data.at(-1).t>210||failed
let lastStats=''
function renderStats(){
  const stats=ledger?transactionStats({account,scanned:!!book&&!book.pending,complete:scanned,receipts,claimed:rewardBook?.stats?.claimed,mint:settings?.mint,decimals:settings?.decimals}):metrics(data,now())
  $('basis').textContent=ledger?(failures.size?'Retrying':book?.pending||settings?.mint&&!scanned?'Syncing':book?.scannedAt&&now()-book.scannedAt>120?'As of '+stamp(book.scannedAt)+' UTC':'All time'):'Last 60 min'
  const key=JSON.stringify(stats)
  if(key===lastStats)return
  lastStats=key
  $('stats').replaceChildren(...stats.map(([label,value,hint])=>{
    const box=node('div'),dd=node('dd')
    box.title=hint
    const str=String(value)
    if(str.length>9||str.includes(',')||str.endsWith('%')){
      dd.className='amount'
      dd.textContent=str
      if(str.length>13)dd.classList.add('precise')
    }else readout(dd,value)
    box.append(node('dt',label),dd)
    return box
  }))
}
function tab(chain){
  ledger=chain
  $('chain').setAttribute('aria-pressed',chain)
  $('events').setAttribute('aria-pressed',!chain)
  $('ledger').hidden=!chain;$('log').hidden=chain
  $('statsTitle').textContent=chain?'Buybacks & burns':'F-Bomb Oracle'
  updateNote()
  if(events.some(e=>(e.t<logStart)!==(e.t<windowStart(now()))))renderRows()
  renderStats()
  if(chain&&settings&&(!book||now()-book.scannedAt>10))readReserve()
}
function renderReceipts(){
  const claims=rewardBook?.creator===partner?(rewardBook.stats?.proofs||[])
    .filter(row=>validKey(row.signature,64)&&Number.isSafeInteger(row.t)&&/^[0-9]{1,20}$/.test(row.amount))
    .map(row=>({signature:row.signature,slot:row.slot,t:row.t,kind:'Claim',owner:partner,lamports:row.amount})):[]
  const lines=[...receipts.filter(r=>r.kind!=='Claim'),...claims].sort((a,b)=>b.slot-a.slot).filter(r=>!chosen||r.owner===owners[chosen-1]).map(r=>{
    const dt=node('time',stamp(r.t))
    dt.title=fullTime(r.t)
    const el=node('div',undefined,'receipt')
    if(r.kind==='Burn')el.title='Finalized $TTMM burn · '+fullTime(r.t)
    const a=link(node('a','Solscan ↗'),'https://solscan.io/tx/'+r.signature)
    const direction=r.kind==='Buyback'?'−':'+'
    const cash=r.kind==='Burn'?'—':(r.lamports?direction:'')+sol(r.lamports)
    const coin=r.amount?tokens(r.amount,r.decimals):'—'
    const name=node('b',r.kind==='Funding'?'Deposit':r.kind)
    name.append(node('small',r.owner===partner?'W2':'W1'))
    el.append(name,node('span',cash,cash==='—'?'absent':''),
      node('span',coin,coin==='—'?'absent':''),dt,a)
    return el
  })
  if(!lines.length)lines.push(node('strong',scanned?'No transactions yet':book?.pending?'Reading older transactions':'Syncing wallets…'),
    node('p','Deposits, fee claims, buybacks and burns appear here once Solana confirms them. Each entry links to Solscan.'))
  $('receipts').replaceChildren(...lines)
}
function updateNote(){
  $('note').textContent=ledger?'Finalized · UTC':events.length?'Select a row to replay':'UTC'
}
let logStart=0
function renderRows(){
  logStart=windowStart(now())
  updateNote()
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
  const older=entries.findIndex(row=>Number(row.dataset.t)<logStart)
  if(older!==-1){
    entries.splice(older,0,node('div','Earlier · outside the last 60 min','older'))
    if(older===0)entries.unshift(node('p',data.at(-1)?.t>=logStart?'No alerts in the last 60 minutes.':'No reported trades in the last 60 minutes.','empty'))
  }
  if(!entries.length)entries.push(node('p',!settings?.mint?'Alerts begin after launch. A 5% move in one minute triggers a reaction.':!data.length?'Waiting for closed candles.':'No qualifying move in the displayed candles.','empty'))
  for(const row of entries)if(row.dataset.t)row.setAttribute('aria-current',Number(row.dataset.t)===current?.t)
  list.replaceChildren(...entries)
}
let replaying=false
function select(item,trigger=true,replay=true){
  replaying=!!item&&replay
  current=item;focus=null
  desk(data,trigger?item:null)
  $('latest').hidden=!item
  $('speech').firstElementChild.textContent=item?'Trent':'Oracle'
  $('speech').lastElementChild.textContent=item?.quote??'I’m listening for a 5% move.'
  for(const row of $('rows').querySelectorAll('button'))row.setAttribute('aria-current',Number(row.dataset.t)===item?.t)
  plot()
}
function render(){
  if(events.some(e=>(e.t<logStart)!==(e.t<windowStart(now()))))renderRows()
  const last=data.at(-1)
  chart.setAttribute('aria-label',last?'$TTMM one-minute candles in USD. Select an event to inspect its candle.':'$TTMM candlestick layout. No price data yet.')
  const pair=$('pair')
  if(pool){
    link(pair,'https://www.geckoterminal.com/solana/pools/'+pool)
    pair.removeAttribute('aria-disabled')
  }else{
    pair.removeAttribute('href')
    pair.setAttribute('aria-disabled','true')
  }
  readout($('index'),last?usd(last.c):'—')
  $('index').classList.toggle('long',!!last&&usd(last.c).length>8)
  $('health').textContent=!navigator.onLine?'Offline · reconnecting':
    !settings&&unavailable?'Feed unavailable':!settings?.mint?'CA · TBA':
    !last?(failed?'$TTMM · Market data unavailable':'$TTMM · Awaiting first close'):
    (stale()?'Last candle · ':source+' · ')+stamp(last.t)+' UTC'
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
  // A new quiet candle can refresh the desk but must not fire the last alert again.
  const keep=!changed&&(replaying||previous===data.at(-1).t)?events.find(b=>b.t===old):null
  select(alert?hit:keep,!!alert,!alert&&replaying)
}
let secondary=null,rewardBook=null,stopFeed=null,chosen=0
let holdings=[null,null],known=[[],[]]
const failures=new Set(),inflight=new Map()
const label=i=>i?'W2':'W1'
const formatQty=n=>n==null||!settings?.mint?'—':tokens(n,settings.decimals)
const timeOf=t=>new Date(1000*t).toISOString().slice(11,19)
function rowsFor(i){return receipts.filter(r=>r.owner===owners[i])}
function refreshPanel(){
  const hasMint=!!settings?.mint
  const complete=hasMint&&book&&!book.pending&&secondary&&!secondary.pending
  const books=[book,secondary]
  const message=!hasMint?'Awaiting CA':failures.size?'Retrying · '+[...failures].join(', '):
    !complete||holdings.includes(null)?'Syncing wallets':rewardBook?.syncing?'Syncing fees':
    !rewardBook?'Checking fees':'Finalized · '+timeOf(Math.min(...books.map(x=>x.scannedAt),...holdings.map(x=>x.scannedAt),rewardBook.scannedAt))+' UTC'
  $('syncState').textContent=failures.size&&hasMint?'Retrying · last verified values':message
  $('syncState').title=message
  const stats=rewardBook?.stats
  for(const key of ['earned','claimed','unclaimed']){
    const text=stats?sol(stats[key]):'—'
    $(key).textContent=text
    $(key+'Detail').textContent=text
  }
  $('rewardState').textContent=!hasMint?'Waiting for $TTMM':failures.has('fees')?'Reconnecting · last verified values':rewardBook?.syncing?'Reading earlier fee receipts':
    stats?'Finalized · '+timeOf(rewardBook.scannedAt)+' UTC':'Reading creator fees…'
  const creator=settings?.tracking?.creator
  $('creator').hidden=!creator
  if(creator)link($('creator'),'https://solscan.io/account/'+creator).textContent=creator
  const proof=stats?.proofs?.[0]
  $('claimProof').hidden=!proof
  if(proof)link($('claimProof'),'https://solscan.io/tx/'+proof.signature)
  const summary=$('positions')
  summary.replaceChildren(...owners.map((owner,i)=>{
    const section=node('div',undefined,'position')
    const addr=link(node('a',label(i)+' · '+owner),'https://solscan.io/account/'+owner)
    const r=books[i]
    const nums=rowsFor(i)
    const qty=k=>r&&!r.pending?formatQty(nums.filter(n=>n.kind===k).reduce((sum,n)=>sum+BigInt(n.amount),0n)):'—'
    const h=holdings[i]
    const trades=nums.filter(n=>n.kind==='Buyback')
    const cost=trades.reduce((s,n)=>s+BigInt(n.lamports),0n)
    section.append(addr,node('p',r&&!r.pending&&hasMint?sol(cost)+' SOL spent · '+trades.length+' buys · '+nums.filter(n=>n.kind==='Burn').length+' burns':''),
      node('p','Bought '+qty('Buyback')+' · Burned '+qty('Burn')),
      node('p','Held '+formatQty(h?.units)+' · Pending '+formatQty(inventory(r))),
      node('small',!hasMint?'Awaiting CA':(failures.has(label(i))||failures.has(label(i)+' balance')?'Retrying · ':'')+
        (r&&h?'History '+timeOf(r.scannedAt)+' · Balance '+timeOf(h.scannedAt)+' UTC':'Syncing')))
    return section
  }))
  $('held1').textContent=formatQty(holdings[0]?.units)
  $('held2').textContent=formatQty(holdings[1]?.units)
  $('heldTotal').textContent=holdings.every(Boolean)?formatQty(BigInt(holdings[0].units)+BigInt(holdings[1].units)):'—'
  const pending=books.map(inventory)
  $('outstanding').textContent=pending.every(v=>v!=null)?formatQty(pending[0]+pending[1]):'—'
  $('reserveRead').textContent=message
}
function showBudget(){
  refreshPanel()
}
async function balance(){
  try{
    const r=await rpc('getBalance',[wallet,{commitment:'finalized'}])
    if(Number.isSafeInteger(r.value)){account=r.value;accountAt=now()}
  }catch{}
  $('amount').textContent=account==null?'Balance unavailable':fmt(account/1e9)+' SOL'
  $('checked').textContent=accountAt?'W1 · '+fullTime(accountAt):'Check Solscan for the latest balance.'
  if(ledger)renderStats()
}
const phase=()=>Math.floor(now()/60)
function clean(a,index){
  const seen=new Set()
  if(!a||!Array.isArray(a.receipts)||a.owner&&a.owner!==owners[index])throw Error('Wrong source')
  const filtered=a.receipts.filter(r=>{
    if(!r||r.owner&&r.owner!==owners[index]||!validKey(r.signature,64)||seen.has(r.signature))return false
    if(!Number.isSafeInteger(r.lamports)||r.lamports<0||!Number.isSafeInteger(r.t))return false
    if(['Buyback','Burn'].includes(r.kind)){
      if(!settings?.mint||r.decimals!==settings.decimals||!/^[0-9]{1,20}$/.test(r.amount))return false
      if(BigInt(r.amount)===0n||(r.kind==='Burn'?r.lamports!==0:r.lamports===0))return false
    }else if(index||!['Funding','Claim'].includes(r.kind)||r.amount!=null)return false
    seen.add(r.signature)
    return true
  })
  return {...a,receipts:filtered}
}
function setBook(a,index){
  const prev=index?secondary:book
  if(prev&&prev.scannedAt>a.scannedAt)return
  if(index)secondary=clean(a,1)
  else{
    book=clean(a,0)
    if(accountAt<=a.scannedAt){
      account=a.balance;accountAt=a.scannedAt
      $('amount').textContent=fmt(account/1e9)+' SOL'
      $('checked').textContent='W1 · '+fullTime(accountAt)
    }
  }
  receipts=combine(book,secondary)
  scanned=!!book&&!book.pending&&(!settings?.mint||!!secondary&&!secondary.pending)
  renderReceipts();plot()
  if(ledger)renderStats()
  if(bought(receipts)){
    desk(data,{type:'buy'})
    $('speech').firstElementChild.textContent='Buyer'
    $('speech').lastElementChild.textContent='Buyback finalized. Check the receipt.'
  }
}
async function archive(cfg){
  const a=await json(runtime+'feed.json?m='+phase())
  if(cfg!==settings||a.mint!==cfg.mint||a.wallet!==wallet||a.version!==1)return
  if(a.pool&&cfg.mint)apply(a.bars,a.pool,'Archive')
  if(a.scannedAt&&(!book||book.scannedAt<a.scannedAt))setBook(a,0)
  if(cfg.mint&&a.secondary?.owner===partner&&(!secondary||secondary.scannedAt<a.secondary.scannedAt))setBook(a.secondary,1)
  if(cfg.mint&&a.rewards?.mint===cfg.mint&&a.rewards.creator===cfg.tracking?.creator&&(!rewardBook||a.rewards.scannedAt>rewardBook.scannedAt)){
    rewardBook=a.rewards
    renderReceipts()
  }
  for(const [i,h] of (a.holdings||[]).entries()){
    if(h&&h.owner===owners[i]&&Array.isArray(h.accounts))known[i]=h.accounts
    if(h&&h.owner===owners[i]&&(!holdings[i]||holdings[i].slot<h.slot))holdings[i]=h
  }
  refreshPanel()
}
async function readReserve(topics=[0,1,2]){
  const cfg=settings
  if(!cfg||document.hidden||!navigator.onLine)return
  async function read(name,load,accept){
    if(inflight.has(name))return
    inflight.set(name,cfg)
    try{
      const result=await load()
      if(cfg!==settings)return
      accept({...result,scannedAt:now()})
      failures.delete(name)
    }catch{if(cfg===settings)failures.add(name)}
    finally{
      if(inflight.get(name)===cfg)inflight.delete(name)
      if(cfg===settings){refreshPanel();if(ledger)renderStats()}
    }
  }
  const jobs=[]
  for(const i of [0,1]){
    if(!topics.includes(i)||i&&!cfg.mint)continue
    const prev=i?secondary:book
    jobs.push(read(label(i),()=>scan(cfg.mint,prev||{receipts:[]},rpc,owners[i]),r=>{
      if((i?secondary:book)!==prev)return
      setBook(r,i)
    }))
    if(cfg.mint)jobs.push(read(label(i)+' balance',()=>holding(cfg,owners[i],rpc,known[i]),r=>{
      if(!holdings[i]||r.slot>=holdings[i].slot)holdings[i]=r
    }))
  }
  if(cfg.mint&&cfg.tracking&&topics.some(i=>i>=2)){
    const prev=rewardBook
    jobs.push(read('fees',()=>rewards(cfg,prev||{}),r=>{
      if(!rewardBook||rewardBook===prev||rewardBook.slot<r.slot&&!r.syncing){
        const old=rewardBook?.stats?.claimed
        rewardBook=r
        if(old!==r.stats?.claimed)renderReceipts()
      }
    }))
  }
  await Promise.all(jobs)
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
  if(cfg.mint)releaseChanged()
  if(changed){
    stopFeed?.()
    holdings=[null,null];known=[[],[]];secondary=null;rewardBook=null;failures.clear();inflight.clear()
    stopFeed=cfg.mint?subscribe(cfg,readReserve):null
    bought=watchBuys(now())
    data=[];events=[];all=[];receipts=[];pool=null;book=null;scanned=false;failed=false;lastCheck=0;liveStart=minute(now())
    select(null);renderRows();renderReceipts();refreshPanel()
  }
  if(cfg.mint){
    const ca=$('ca')
    ca.querySelector('b').textContent=short(cfg.mint)
    ca.dataset.compact=cfg.mint.slice(0,3)+'…'+cfg.mint.slice(-3)
    ca.title=cfg.mint
    ca.setAttribute('aria-label','Open $TTMM on Pump, '+cfg.mint)
    link(ca,'https://pump.fun/coin/'+cfg.mint)
    $('copy').disabled=false
  }else{
    $('ca').removeAttribute('aria-label')
    delete $('ca').dataset.compact
    $('ca').querySelector('b').textContent='TBA';$('ca').removeAttribute('href');$('ca').title='';$('copy').disabled=true
  }
  if(cfg.x){
    link($('social'),'https://x.com/'+cfg.x)
    $('social').querySelector('b').textContent='@'+cfg.x
    $('social').setAttribute('aria-label','X @'+cfg.x)
  }else{$('social').removeAttribute('aria-label');$('social').removeAttribute('href');$('social').querySelector('b').textContent='TBA'}
  render()
  update(cfg,true)
  if(ledger||cfg.mint)readReserve()
  // Retry discovery while a new trading pair is being indexed.
  if(cfg.mint&&changed){
    for(const delay of [3500,8500]){
      setTimeout(()=>{if(settings===cfg&&!data.length&&!document.hidden&&navigator.onLine)update(cfg)},delay)
    }
  }
}

// Static Y positions in the empty plot. These are drawing coordinates only:
// never produce a price, timestamp, event, trade marker, or interactive target.
const outlineY=[
  69,65,70,63,61,46,49,42,44,38,36,41,52,47,51,42,39,25,20,28,23,
  30,33,49,53,45,50,57,54,62,74,70,81,86,79,83,72,62,64,60,48,
  53,40,37,44,49,45,48,60,56,57,52,46,49,31,34,27,39,42,51,47
]
function plot(){
  const width=chart.clientWidth,height=chart.clientHeight
  if(!width||!height)return
  const scale=Math.min(window.devicePixelRatio||1,2)
  if(chart.width!==Math.round(width*scale)||chart.height!==Math.round(height*scale)){
    chart.width=Math.round(width*scale);chart.height=Math.round(height*scale)
  }
  ctx.setTransform(scale,0,0,scale,0,0)
  ctx.clearRect(0,0,width,height)
  const top=height<300?61:68, bottom=height-45, right=width-(width<520?55:72)
  const live=data.length>0
  const count=live?data.length:outlineY.length-1
  const spacing=(right-12)/Math.max(16,count)
  let low=live?Math.min(...data.map(b=>b.l)):0,high=live?Math.max(...data.map(b=>b.h)):1
  if(low===high){low*=.995;high*=1.005}
  const y=v=>Math.round(bottom-(v-low)/(high-low||1)*(bottom-top))
  const cursor=live?(focus??current):null
  $('detail').textContent=cursor?stamp(cursor.t)+'   O '+usd(cursor.o)+'   C '+usd(cursor.c)+'   '+signed(cursor.move):'1m  /  USD  /  ±5% trigger'
  const line=(x1,y1,x2,y2,color)=>{
    ctx.strokeStyle=color;ctx.beginPath();ctx.moveTo(x1,y1);ctx.lineTo(x2,y2);ctx.stroke()
  }
  ctx.font=width<520?'bold 12px Doto,monospace':'bold 13px Doto,monospace';ctx.textAlign='center';ctx.textBaseline='middle'
  const outline=v=>Math.round(top+v*(bottom-top)/100)
  const last=data.at(-1),py=live?y(last.c):outline(outlineY.at(-1)),labelX=right+(width-right)/2
  ctx.setLineDash([1,6])
  for(let i=0;i<=4;i++){
    const v=low+(high-low)*i/4,ty=y(v)
    line(10,ty+.5,right,ty+.5,'#1b5452')
    ctx.fillStyle='#26f0f1'
    if(Math.abs(ty-py)>18)ctx.fillText(live?usd(v):'—',labelX,ty,width-right-8)
  }
  ctx.setLineDash([4,4]);line(10,py+.5,right,py+.5,'#926522');ctx.setLineDash([])
  ctx.fillStyle='#fca311';ctx.fillRect(right,py-10,width-right-6,20)
  ctx.fillStyle='#060400';ctx.font='bold 12px monospace';ctx.fillText(live?usd(last.c):'—',labelX-3,py,width-right-10)
  ctx.font=width<520?'bold 12px Doto,monospace':'bold 13px Doto,monospace'
  const bar=Math.max(2,Math.floor(spacing*.6))
  function drawCandle(x,open,close,wickTop,wickBottom,rising){
    line(x+.5,wickTop,x+.5,wickBottom,'#ffc971')
    const yy=Math.min(close,open),bh=Math.max(1,Math.abs(close-open))
    ctx.shadowColor='#fca31199';ctx.shadowBlur=4
    ctx.fillStyle='#fca311';ctx.fillRect(x-Math.floor(bar/2),yy,bar,bh)
    ctx.shadowBlur=0
    if(rising&&bar>2&&bh>2){
      ctx.fillStyle='#201401';ctx.fillRect(x-Math.floor(bar/2)+1,yy+1,bar-2,bh-2)
    }
  }
  for(let i=0;i<count;i++){
    const x=Math.round(12+(Math.max(0,16-count)+i+.5)*spacing)
    const b=data[i]
    if(i%(width<490?15:10)===3){
      ctx.fillStyle='#d99526';ctx.fillText(live?stamp(b.t):'—:—',x,height-16)
    }
    if(!live){
      const open=outline(outlineY[i]),close=outline(outlineY[i+1])
      const wickTop=outline(Math.min(outlineY[i],outlineY[i+1])-2-(7*i)%11)
      const wickBottom=outline(Math.max(outlineY[i],outlineY[i+1])+2+(5*i)%9)
      ctx.globalAlpha=.72
      drawCandle(x,open,close,wickTop,wickBottom,close<open)
      ctx.globalAlpha=1
      continue
    }
    b.x=x
    delete b.buyY
    if(cursor===b) {
      ctx.fillStyle='#26f0f123';ctx.fillRect(x-spacing*.5,top-24,spacing,height-top-3)
    }
    drawCandle(x,y(b.o),y(b.c),y(b.h),y(b.l),b.c>=b.o)
  }
  if(!live)return
  const markers=new Map()
  for(const r of receipts){
    if(!['Buyback','Burn'].includes(r.kind))continue
    const t=minute(r.t)
    markers.set(t,(markers.get(t)||0)|(r.kind==='Burn'?2:1))
  }
  for(const [t,kinds] of markers){
    const b=data.find(c=>c.t===t)
    if(!b)continue
    const dir=b.type==='down'?-1:1,base=dir<0?y(b.h):y(b.l)
    const marks=[...(kinds&1?['B']:[]),...(kinds&2?['X']:[])]
    b.buyY=marks.map((mark,i)=>{
      const yy=Math.max(22,Math.min(height-29,base+dir*(14+i*15)))
      ctx.fillStyle=mark==='B'?'#26f0f1':'#ffad33';ctx.fillRect(b.x-7,yy-7,14,14)
      ctx.fillStyle='#060400';ctx.font='bold 11px monospace';ctx.fillText(mark,b.x,yy)
      return yy
    })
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
  if(b.buyY?.some(y=>Math.abs(e.clientY-chart.getBoundingClientRect().top-y)<9)){tab(true);$('walletPick').firstElementChild.click();return}
  if(!b.type){focus=b;plot();return}
  tab(false);select(b)
  const row=$('rows').querySelector('[aria-current=true]')
  if(row)$('rows').scrollTop=row.getBoundingClientRect().top-$('rows').getBoundingClientRect().top+$('rows').scrollTop
}
let reading=false,lastDirect=0
let apiBusy=false,pausedUntil=0
const backoffKey='tt-github-retry-at'
async function directRead(){
  try{
    const until=Number(localStorage.getItem(backoffKey))
    if(until>now()&&until<=now()+3600)pausedUntil=until
  }catch{}
  if(apiBusy||now()<pausedUntil)return
  apiBusy=true
  try{
    const url='https://api.github.com/repos/cianmanrun/Trent/contents/config.json?ref=oracle&t='+Math.floor(Date.now()/2000)
    const r=await fetch(url,{headers:{Accept:'application/vnd.github.raw+json'},cache:'no-store',signal:AbortSignal.timeout(6000)})
    if([403,429].includes(r.status)||Number(r.headers.get('x-ratelimit-remaining')??60)<10){
      const reset=Number(r.headers.get('x-ratelimit-reset'))
      pausedUntil=reset>now()?Math.min(reset,now()+3600):now()+90
      try{localStorage.setItem(backoffKey,String(pausedUntil))}catch{}
    }
    if(!r.ok)throw Error('Configuration read unavailable')
    install(config(await r.json()))
  }finally{apiBusy=false}
}
const releaseChanged=watchLaunch(()=>settings,install)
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
for(const [index,button] of Array.from($('walletPick').querySelectorAll('button')).entries()){
  button.onclick=()=>{
    chosen=index
    for(const b of $('walletPick').querySelectorAll('button'))b.setAttribute('aria-pressed',String(b===button))
    renderReceipts()
    $('receipts').scrollTop=0
  }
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
async function reconnect(){
  await sync(true)
  await Promise.allSettled([update(settings,true),readReserve()])
}
renderRows();renderReceipts();tab(true);render();sync(true)
setInterval(()=>{if(!document.hidden&&navigator.onLine){sync();update(settings)}},15000)
document.addEventListener('visibilitychange',()=>{if(!document.hidden){sync(true);update(settings,true);readReserve()}})
window.addEventListener('online',reconnect)
window.addEventListener('offline',()=>{render();$('syncState').textContent='Offline · last verified values'})
new ResizeObserver(plot).observe(chart)
document.fonts.ready.then(plot)

setInterval(()=>{if(settings?.mint||$('fund').open||ledger)readReserve()},12000)
setInterval(()=>{
  if(!settings?.mint||document.hidden)return
  const topics=[]
  if(book?.pending)topics.push(0)
  if(secondary?.pending)topics.push(1)
  if(rewardBook?.syncing)topics.push(2)
  if(topics.length)readReserve(topics)
},2200)
