import {readout} from './display.js?v=vfd1'
import {setupDesk} from './desk.js?v=duo6'
const desk=setupDesk()
const $=id=>document.getElementById(id)
const chart=$('chart'), ctx=chart.getContext('2d')
const quotes={
  up:['What the fuck just launched?!','Who put a rocket under this thing? Fuck!','Fuck, we’re going vertical!'],
  down:['Where the fuck did the floor go?','Aw, fuck. There goes my coffee.','What the fuck was that red candle?!'],
  buy:['Buy button tested. No funds moved.','One practice buy. Still no real trades.']
}
const deskStats=['Fees claimed','Spent buying','Buys','Average buy','Coins locked','Share of supply','Coins bought','Coins sold']
const opening=[100,101,100,102,101,99,97,98,96,95,97,99,101,100,107,109,111,110,108,107,106,105,107,105,97,94,96,95,97,100,99,100,101,104,103,104,102,103,112,114,113,116,115,118,116,115,117,115,113,112,105,104,101,103,104,106,105,108,107,109]
let data=[],events=[],minute=0,current,focus,ledger=false
const upDown=d=>(d>=0?'+':'−')+Math.abs(d).toFixed(1)+'%'
const stamp=t=>'T+'+String(t).padStart(2,'0')
const round=v=>Number(v.toPrecision(9))
function append(close,buy=false) {
  minute++
  const o=data.at(-1)?.c??100, c=round(close), move=round((c-o)*100/o)
  const h=Math.max(o,c)+o*(.004+(minute*7%11)*.0017)
  const l=Math.min(o,c)-o*(.003+(minute*3%7)*.002)
  const type=buy?'buy':Math.abs(move)>=5?(move>0?'up':'down'):null
  const item={t:minute,o,c,h,l,type,move,rage:Math.min(100,Math.round(Math.abs(move)*10))}
  if(type){
    item.quote=quotes[type][events.filter(e=>e.type===type).length%quotes[type].length]
    events.push(item)
  }
  data.push(item)
  if(data.length>60)data.shift()
  events=events.filter(e=>e.t>minute-60)
  return item
}

function renderStats(){
  const bombs=events.filter(e=>e.type!=='buy')
  const max=Math.max(0,...bombs.map(e=>e.rage))
  const metrics=ledger?deskStats.map(label=>[label,'—']):[
    ['F-bombs · last 60 min',bombs.length],['Test buys',events.length-bombs.length],
    ['On pumps',bombs.filter(e=>e.move>0).length],['On dumps',bombs.filter(e=>e.move<0).length],
    ['Latest rage',data.at(-1).rage+' / 100'],['Peak rage',max+' / 100'],
    ['Today · UTC','—'],['All-time F-bombs','—']
  ]
  $('stats').replaceChildren(...metrics.map(([label,value],i)=>{
    const wrap=document.createElement('div'),dt=document.createElement('dt'),dd=document.createElement('dd')
    dt.textContent=label;readout(dd,value)
    if(!ledger&&i>=6)dt.textContent+=' · TBA'
    wrap.append(dt,dd)
    return wrap
  }))
}
function tab(chain){
  ledger=chain
  $('chain').setAttribute('aria-pressed',chain)
  $('events').setAttribute('aria-pressed',!chain)
  $('ledger').hidden=!chain;$('log').hidden=chain
  $('basis').textContent=chain?'Pre-launch':'Sandbox · 1m candles'
  $('statsTitle').textContent=chain?'Buyback desk':'F-Bomb Oracle'
  $('note').textContent=chain?'Solana · Pre-launch':'Select a row to replay'
  renderStats()
}
function renderRows(){
  const list=$('rows')
  list.replaceChildren(...events.slice().reverse().map(e=>{
    const row=document.createElement('button')
    row.className='row';row.dataset.t=e.t
    const name=e.type==='buy'?'Test buy':e.type==='up'?'Pump':'Dump'
    const text=[stamp(e.t),name,upDown(e.move),e.quote,e.type==='buy'?'—':e.rage]
    text.forEach((value,i)=>{
      const child=document.createElement(i===1?'b':'span')
      child.textContent=value
      if(i===1||i===2)child.className=e.type==='buy'?'cyan':e.type==='down'?'down':'up'
      row.append(child)
    })
    row.onclick=()=>select(e)
    list.append(row)
    return row
  }))
  list.scrollTop=0
}
function select(item) {
  current=item;focus=null
  desk(data,item)
  const buy=item?.type==='buy'
  const speaker=$('speech').firstElementChild
  speaker.className=buy?'calm':''
  speaker.textContent=buy?'Buyer':'Oracle'
  $('speech').lastElementChild.textContent=item?.quote??'I swear this was a quiet job.'
  for(const row of $('rows').children)row.setAttribute('aria-current',Number(row.dataset.t)===item?.t)
  plot()
}
function render(item){
  tab(false);renderRows()
  readout($('index'),data.at(-1).c.toFixed(2))
  select(item)
}
function start(){
  data=[];events=[];minute=0
  opening.forEach(v=>append(v))
  render()
}
function act(action){
  const k=action==='buy'?1:action==='up'?1.08:.92
  render(append(data.at(-1).c*k,action==='buy'))
}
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
  const spacing=(right-12)/data.length
  const low=Math.min(...data.map(b=>b.l)),high=Math.max(...data.map(b=>b.h))
  const y=v=>Math.round(bottom-(v-low)/(high-low||1)*(bottom-top))
  const cursor=focus??current
  $('detail').textContent=cursor?stamp(cursor.t)+'   O '+cursor.o.toFixed(2)+'   C '+cursor.c.toFixed(2)+'   '+upDown(cursor.move):'1m  /  Index starts at 100  /  ±5% trigger'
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
    if(Math.abs(ty-py)>18)ctx.fillText(v.toFixed(1),labelX,ty,width-right-8)
  }
  ctx.setLineDash([4,4]);line(10,py+.5,right,py+.5,'#926522');ctx.setLineDash([])
  ctx.fillStyle='#fca311';ctx.fillRect(right,py-10,width-right-6,20)
  ctx.fillStyle='#060400';ctx.font='bold 12px monospace';ctx.fillText(last.c.toFixed(2),labelX-3,py,width-right-10)
  ctx.font=width<520?'bold 12px Doto,monospace':'bold 13px Doto,monospace'
  const bar=Math.max(2,Math.floor(spacing*.6))
  data.forEach((b,i)=>{
    const x=b.x=Math.round(12+(i+.5)*spacing)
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
  const rect=chart.getBoundingClientRect(),x=ev.clientX-rect.left,y=ev.clientY-rect.top
  const marker=events.filter(b=>Math.abs(b.x-x)<10&&Math.abs(b.my-y)<11)
    .sort((a,b)=>Math.hypot(a.x-x,a.my-y)-Math.hypot(b.x-x,b.my-y))[0]
  return marker??data.reduce((a,b)=>Math.abs(a.x-x)<Math.abs(b.x-x)?a:b)
}
chart.onpointermove=e=>{
  if(e.pointerType==='touch')return
  const b=point(e);chart.style.cursor=b.type?'pointer':'crosshair'
  if(focus!==b){focus=b;plot()}
}
chart.onpointerleave=()=>{focus=null;plot()}
chart.onclick=e=>{
  const b=point(e)
  if(!b.type){focus=b;plot();return}
  tab(false);select(b)
  const row=$('rows').querySelector('[aria-current=true]')
  if(row)$('rows').scrollTop=row.getBoundingClientRect().top-$('rows').getBoundingClientRect().top+$('rows').scrollTop
}
$('rules').onclick=()=>$('about').showModal()
$('events').onclick=()=>tab(false)
$('chain').onclick=()=>tab(true)
$('pump').onclick=()=>act('up')
$('dump').onclick=()=>act('down')
$('buy').onclick=()=>act('buy')
$('reset').onclick=start
start()
new ResizeObserver(plot).observe(chart)
document.fonts.ready.then(plot)
