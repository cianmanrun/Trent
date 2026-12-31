// Pump SDK 4.3.2 / PumpSwap: read unswept protocol counters, then follow
// mint-specific credits in each creator vault. A vault may serve other coins.
import {pump,swap,wsol,startSlot,decode,rpc} from './solana.js?v=split27'
import {validKey} from './market.js?v=split27'
const hex=b=>Array.from(b,n=>n.toString(16).padStart(2,'0')).join('')
const bytes=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0))
const uint=(b,o)=>new DataView(b.buffer,b.byteOffset,b.byteLength).getBigUint64(o,true)
const key=(b,o,k)=>hex(b.slice(o,o+32))===decode(k).slice(0,64)
const zero=b=>b.every(n=>n===0)
function counter(acc,amm,cfg){
  if(!acc&&amm)return 0n
  if(acc?.owner!==(amm?swap:pump))throw Error('Unverified fee account')
  const b=bytes(acc.data[0]),off=amm?279:125
  if(hex(b.slice(0,8))!==(amm?'f19a6d0411b16dbc':'17b7f83760d8ac60')||
    !key(b,amm?211:49,cfg.tracking.creator)||amm&&!key(b,43,cfg.mint)||b[amm?270:124])
    throw Error('Creator or fee mode changed')
  const q=amm?75:83
  if(!key(b,q,wsol)&&!(!amm&&zero(b.slice(q,q+32))))throw Error('Unsupported quote mint')
  return uint(b,off)
}
const direct=new Set(['66063d1201daebea','38fc74089edfcd5f','33e685a4017f83ad','c62e1552b4d9e870','b817ee6167c5d33d','c2ab1c46684d5b2f','5df6823ce7e940b2'])
export function feeEvents(tx,cfg){
  if(tx.meta?.err!==null)throw Error('Failed fee transaction')
  const {pool,creator,curveVault,swapVault}=cfg.tracking
  const events=[]
  const inner=new Map((tx.meta.innerInstructions||[]).map(g=>[g.index,g.instructions]))
  const ordered=tx.transaction.message.instructions.flatMap((i,k)=>[i,...(inner.get(k)||[])])
  for(let j=0;j<ordered.length;j++){
    const ix=ordered[j],amm=ix.programId===swap
    if((!amm&&ix.programId!==pump)||!ix.data)continue
    const a=ix.accounts||[],code=decode(ix.data).slice(0,16)
    const vault=amm?swapVault:curveVault
    if(!a.includes(vault))continue
    const sweep=code==='20f6bf3408c949ba'&&a[2]===(amm?pool:cfg.mint)
    const legacy=direct.has(code)&&a[amm?3:['66063d1201daebea','38fc74089edfcd5f','33e685a4017f83ad'].includes(code)?2:1]===cfg.mint
    if(sweep||legacy){
      const amount=ordered.slice(j+1).find(i=>i.programId===ix.programId&&i.data&&
        decode(i.data).startsWith('e445a52e51cb9a1d'+(sweep?(amm?'82a42461e48287a5':'742b4dbd117a482b'):
          amm?(code==='33e685a4017f83ad'?'3e2f370aa503dc2a':'67f4521f2cf57777'):'bddb7fd34ee661ee')))
      if(!amount)throw Error('Missing fee credit event')
      const raw=decode(amount.data).slice(16)
      const b=Uint8Array.from(raw.match(/../g),x=>parseInt(x,16))
      if(sweep?(!key(b,amm?48:16,cfg.mint)||amm&&!key(b,16,pool)):
        (!key(b,amm?120:8,amm?pool:cfg.mint)||!key(b,amm?312:177,creator)))
        throw Error('Irreconcilable fee credit')
      const n=uint(b,sweep?(amm?176:144):(amm?352:217))
      if(n)events.push([amm?'swap':'curve',String(n)])
    }
    if(amm&&['8b348655e4e56cf1','01214eb921432c5c'].includes(code)&&a.includes(curveVault))events.push(['move'])
    if(amm&&code==='a039592ab58b2b42'&&a[2]===creator&&a[0]===wsol)events.push(['collectSwap'])
    if(!amm&&cfg.tracking.recipient&&(code==='a572670079cef751'||code==='ffcb134ff444089f')){
      if(a[code==='a572670079cef751'?0:1]!==cfg.mint||!a.includes(creator))continue
      const transfer=ordered.slice(j+1).find(i=>i.programId===pump&&i.data&&
        decode(i.data).startsWith('e445a52e51cb9a1da537817004b3ca28'))
      if(!transfer)throw Error('Missing payout event')
      const b=Uint8Array.from(decode(transfer.data).match(/../g),v=>parseInt(v,16))
      if(!key(b,24,cfg.mint)||!key(b,56,cfg.curve)||!key(b,88,creator)||
        hex(b.slice(152,156))!=='01000000'||
        hex(b.slice(188,190))!=='1027'||(b.length>198&&!key(b,198,wsol)&&!zero(b.slice(198,230))))
        throw Error('Unexpected payout scope')
      const paid=uint(b,190)
      // Pump flushes the previous shareholder during split setup.
      // This zero-value issuer event is not a reserve receipt.
      const issuer=cfg.tracking.issuer
      if(paid===0n&&validKey(issuer)&&a.includes(issuer)&&key(b,156,issuer))continue
      if(!key(b,156,cfg.tracking.recipient))throw Error('Unexpected payout scope')
      if(paid)events.push(['distributed',String(paid)])
      continue
    }
    if(!amm&&((code==='1416567bc61cdb84'&&a[0]===creator)||(code==='cf118af204221338'&&a[0]===creator&&a[4]===wsol)||
      (code==='a572670079cef751'&&a[0]===cfg.mint)||(code==='ffcb134ff444089f'&&a[1]===cfg.mint)))events.push(['collectCurve'])
  }
  return events
}
export function totals(entries,unswept){
  let curve=0n,swap=0n,claimed=0n
  const proofs=[]
  for(const row of entries){
    let paid=0n
    for(const [kind,value] of row.events){
      if(kind==='curve')curve+=BigInt(value)
      if(kind==='swap')swap+=BigInt(value)
      if(kind==='move'){curve+=swap;swap=0n}
      if(kind==='distributed'){const n=BigInt(value);paid+=n;curve=curve>=n?curve-n:0n}
      if(kind==='collectCurve'){paid+=curve;curve=0n}
      if(kind==='collectSwap'){paid+=swap;swap=0n}
    }
    if(paid){claimed+=paid;proofs.push({signature:row.signature,amount:String(paid),slot:row.slot,t:row.t})}
  }
  const unclaimed=curve+swap+unswept
  return {earned:String(unclaimed+claimed),claimed:String(claimed),unclaimed:String(unclaimed),proofs:proofs.reverse()}
}
// A creator can have older, unrelated launches. Only shorten the scan when
// the finalized SPL mint initialization itself proves the lower bound.
export async function launchSlot(mint,slot,call){
  try{
    const limit=96
    const rows=await call('getSignaturesForAddress',[mint,{commitment:'finalized',limit,minContextSlot:slot}])
    if(!rows.length||rows.length>=limit)return startSlot
    const first=rows.findLast(row=>row.err===null&&row.confirmationStatus==='finalized')
    if(!Number.isSafeInteger(first?.slot)||first.slot<=startSlot||first.slot>slot)return startSlot
    const tx=await call('getTransaction',[first.signature,{commitment:'finalized',encoding:'jsonParsed',maxSupportedTransactionVersion:1}])
    if(tx?.meta?.err!==null||tx.slot!==first.slot||tx.transaction.signatures[0]!==first.signature)return startSlot
    const all=[...tx.transaction.message.instructions,...(tx.meta.innerInstructions||[]).flatMap(g=>g.instructions)]
    if(all.some(ix=>['TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA','TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb'].includes(ix.programId)&&
       ['initializeMint','initializeMint2'].includes(ix.parsed?.type)&&ix.parsed.info?.mint===mint))return first.slot
  }catch{}
  return startSlot
}
async function page(address,prior,slot,call,floor){
  const query={commitment:'finalized',until:prior.cursor||undefined,before:prior.before,limit:24,minContextSlot:slot}
  const raw=await call('getSignaturesForAddress',[address,query])
  const batch=raw.filter(s=>s.slot>=floor&&s.slot<=slot)
  const done=raw.length<query.limit||raw.some(r=>r.slot<floor)
  const newest=prior.newest||batch[0]?.signature||prior.cursor
  if(!done&&!batch.length)throw Error('Retry with next snapshot')
  return {state:done?{cursor:newest}:{cursor:prior.cursor,before:raw.at(-1).signature,newest},
    rows:batch.filter(s=>!s.err&&s.confirmationStatus==='finalized')}
}
// A finalized read can hit a load-balanced node behind the snapshot slot.
// Retry the same immutable query without ever lowering minContextSlot.
async function readFinalized(method,params){
  for(let attempt=0;;attempt++){
    try{return await rpc(method,params)}
    catch(err){
      if(attempt>=3||!['getSignaturesForAddress','getTransaction'].includes(method))throw err
      await new Promise(resolve=>setTimeout(resolve,350*2**attempt+Math.random()*200))
    }
  }
}
export async function rewards(cfg,prior={},call=readFinalized){
  const track=cfg.tracking
  if(!cfg.mint||!track||!['creator','pool','curveVault','swapVault'].every(k=>validKey(track[k])))throw Error('Awaiting verified creator')
  if(await call('getGenesisHash')!=='5eykt4UsFv8P8NJdTREpY1vzqKqZKvdpKuc147dw2N9d')throw Error('Wrong network')
  const {context:{slot},value}=await call('getMultipleAccounts',[[cfg.curve,track.pool],{commitment:'finalized',encoding:'base64'}])
  const pending=counter(value[0],false,cfg)+counter(value[1],true,cfg)
  const floor=prior.mint===cfg.mint&&Number.isSafeInteger(prior.floor)&&prior.floor>=startSlot&&prior.floor<=slot
    ?prior.floor:await launchSlot(cfg.mint,slot,call)
  const [curve,amm]=await Promise.all([page(track.curveVault,prior.curve||{},slot,call,floor),page(track.swapVault,prior.amm||{},slot,call,floor)])
  const map=new Map((prior.entries||[]).map(r=>[r.signature,r]))
  const batch=[...new Map([...curve.rows,...amm.rows].map(s=>[s.signature,s])).values()].filter(s=>!map.has(s.signature))
  for(let i=0;i<batch.length;i+=4){
    const results=await Promise.all(batch.slice(i,i+4).map(async({signature,slot})=>{
      const tx=await call('getTransaction',[signature,{commitment:'finalized',encoding:'jsonParsed',maxSupportedTransactionVersion:1}])
      if(tx.transaction.signatures[0]!==signature||tx.slot!==slot)throw Error('Missing fee receipt')
      return {signature,slot,t:tx.blockTime,events:feeEvents(tx,cfg)}
    }))
    for(const row of results)if(row.events.length)map.set(row.signature,row)
  }
  // Signatures are newest-first within a slot. Preserve that ordering
  // when a fee sweep and a claim share a slot, including page boundaries.
  const previous=prior.entries||[]
  const newlyRead=batch.map(s=>map.get(s.signature)).filter(Boolean).reverse()
  const entries=(prior.syncing?[...newlyRead,...previous]:[...previous,...newlyRead]).sort((a,b)=>a.slot-b.slot)
  const catchUp=!!(prior.curve?.before||prior.amm?.before)
  const syncing=!!(curve.state.before||amm.state.before||catchUp)
  return {mint:cfg.mint,creator:track.creator,slot,floor,curve:curve.state,amm:amm.state,entries,
    syncing,stats:syncing?null:totals(entries,pending)}
}
