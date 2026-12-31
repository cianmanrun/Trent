import {test} from 'node:test'
import assert from 'node:assert/strict'
import {wallet} from '../docs/market.js'
import {combine,holding,owners} from '../docs/tracking.js'
import {inventory,launchSignature,partner,startSlot,scan,receipt,decode,pump,swap,wsol} from '../docs/solana.js'
import {feeEvents,totals,rewards} from '../docs/rewards.js'

const mint='7LpRAe2eSVZeEtJkFJafofWxBL6w5Jt8ZqSLKey8pump'
const cfg={mint,curve:wallet,decimals:6,tracking:{pool:partner,creator:wallet,curveVault:wallet,swapVault:partner}}
const sig='1'.repeat(64)
const genesis='5eykt4UsFv8P8NJdTREpY1vzqKqZKvdpKuc147dw2N9d'
test('only reserve receipts count, repeated signatures are deduplicated',()=>{
  const w1={kind:'Buyback',slot:1,signature:sig,owner:wallet}
  const w2={kind:'Burn',slot:2,signature:'2',owner:partner}
  const rows=combine({receipts:[w1,w1]},{receipts:[w1,w2,w2,{kind:'Funding',signature:'3'}]})
  assert.deepEqual(rows,[w1])
  assert.deepEqual(owners,[wallet])
})
test('held includes all matching accounts including transfers and never guesses from receipts',async()=>{
  const row=(pubkey,owner,amount)=>({pubkey,account:{data:{parsed:{info:{owner,mint,tokenAmount:{amount,decimals:6}}}}}})
  const read=async()=>({context:{slot:77},value:[row('a',wallet,'55000'),row('b',wallet,'50001')]})
  assert.equal((await holding(cfg,wallet,read)).units,'105001')
  await assert.rejects(holding(cfg,partner,read),/Invalid position/)
  await assert.rejects(holding(cfg,wallet,async()=>{throw Error('timeout')}),/timeout/)
})
test('second wallet catches routed Pump buys, respects start slot and only advances on success',async()=>{
  const entry={slot:startSlot+2,signature:sig,confirmationStatus:'finalized'}
  const ix={programId:pump,accounts:[null,null,mint,null,null,null,partner],data:'J4mKiQqJzCZ'}
  const tx={transaction:{signatures:[sig],message:{accountKeys:[{pubkey:partner,signer:true}],instructions:[]}},
    slot:entry.slot,blockTime:100,meta:{err:null,fee:5,preBalances:[110],postBalances:[100],innerInstructions:[{instructions:[ix]}],
    preTokenBalances:[{owner:partner,mint:wsol,uiTokenAmount:{amount:'10'}}],
    postTokenBalances:[{owner:partner,mint,uiTokenAmount:{amount:'88',decimals:6}}]}}
  const call=async(m,params)=>{
    if(m==='getGenesisHash')return genesis
    if(m==='getSignaturesForAddress'){assert.equal(params[0],partner);return [entry,{...entry,signature:'2',slot:startSlot-1}]}
    assert.equal(m,'getTransaction');assert.equal(params[0],sig);assert.equal(params[1].maxSupportedTransactionVersion,1)
    return tx
  }
  assert.equal(receipt(tx,mint,sig),undefined)
  const r=await scan(mint,{receipts:[]},call,partner)
  assert.equal(r.receipts.length,1)
  assert.equal(r.receipts[0].lamports,15)
  assert.equal(r.cursor,sig)
  const initial={...r.receipts[0],signature:launchSignature}
  assert.equal(inventory({receipts:[initial]}),0n)
  assert.deepEqual(combine(null,{receipts:[initial,...r.receipts]}),[])
  const create={programId:pump,accounts:[mint]}
  tx.transaction.message.instructions.push(create)
  for(const id of ['181ec828051c0777','d6904cec5f8b31b4']){
    create.data=encode(Buffer.from(id,'hex'))
    assert.equal(receipt(tx,mint,sig,partner),undefined)
    const cleaned=await scan(mint,{receipts:[initial]},call,partner)
    assert.deepEqual(cleaned.receipts,[])
  }
  create.accounts=[wallet]
  assert.equal(receipt(tx,mint,sig,partner).kind,'Buyback')
})
function encode(raw){
  let n=BigInt('0x'+raw.toString('hex')),out=''
  while(n){out='123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz'[Number(n%58n)]+out;n/=58n}
  return out
}
const put=(buf,at,k)=>Buffer.from(decode(k),'hex').copy(buf,at)
test('a mint-specific AMM sweep is not a claim, and collecting from a shared vault counts only this mint',()=>{
  const buf=Buffer.alloc(193)
  buf.write('e445a52e51cb9a1d82a42461e48287a5',0,'hex')
  put(buf,24,partner);put(buf,56,mint);buf.writeBigUInt64LE(17n,184)
  const sweep={programId:swap,data:encode(Buffer.from('20f6bf3408c949ba','hex')),accounts:[null,null,partner,null,null,null,null,partner]}
  const pay={programId:swap,data:encode(Buffer.from('a039592ab58b2b42','hex')),accounts:[wsol,null,wallet,null,partner]}
  const tx={transaction:{message:{instructions:[sweep,pay]}},meta:{err:null,innerInstructions:[{index:0,instructions:[{programId:swap,data:encode(buf)}]}]}}
  const events=feeEvents(tx,cfg)
  assert.deepEqual(events,[['swap','17'],['collectSwap']])
  assert.equal(totals([{events:events.slice(0,1)}],3n).claimed,'0')
  const result=totals([{events,signature:sig,slot:1}],3n)
  assert.equal(result.earned,'20');assert.equal(result.claimed,'17');assert.equal(result.unclaimed,'3')
  assert.equal(result.proofs[0].signature,sig)
  sweep.accounts[2]=wallet
  assert.equal(totals([{events:feeEvents(tx,cfg)}],0n).earned,'0')
})
test('moving AMM rewards to Pump does not add earnings and paying them twice cannot double count',()=>{
  const s=totals([{events:[['curve','5'],['swap','6'],['move'],['collectCurve'],['collectSwap'],['swap','1']]}],2n)
  assert.equal(s.claimed,'11');assert.equal(s.unclaimed,'3');assert.equal(s.earned,'14')
})
test('live fee snapshot reads both unswept accounts and rejects authority changes',async()=>{
  const a=Buffer.alloc(206),b=Buffer.alloc(301)
  a.write('17b7f83760d8ac60',0,'hex');put(a,49,wallet);a.writeBigUInt64LE(107n,125)
  b.write('f19a6d0411b16dbc',0,'hex');put(b,43,mint);put(b,75,wsol);put(b,211,wallet);b.writeBigUInt64LE(224n,279)
  const call=async m=>m==='getGenesisHash'?genesis:m==='getSignaturesForAddress'?[]:
    {context:{slot:startSlot+1},value:[{owner:pump,data:[a.toString('base64')]},{owner:swap,data:[b.toString('base64')]}]}
  const r=await rewards(cfg,{},call)
  assert.equal(r.stats.earned,'331');assert.equal(r.stats.unclaimed,'331')
  put(a,49,partner)
  await assert.rejects(rewards(cfg,{},call),/changed/)
})

test('TTMM distribution requires the one recipient and counts the Pump payout only once',()=>{
  const split={...cfg,tracking:{...cfg.tracking,recipient:wallet}}
  const buf=Buffer.alloc(230)
  buf.write('e445a52e51cb9a1da537817004b3ca28',0,'hex')
  put(buf,24,mint);put(buf,56,cfg.curve);put(buf,88,cfg.tracking.creator)
  buf.writeUInt32LE(1,152);put(buf,156,wallet);buf.writeUInt16LE(10000,188)
  buf.writeBigUInt64LE(31000000n,190);put(buf,198,wsol)
  const dist={programId:pump,data:encode(Buffer.from('a572670079cef751','hex')),
    accounts:[mint,cfg.curve,cfg.tracking.creator,cfg.tracking.curveVault]}
  const ev={programId:pump,data:encode(buf)}
  const tx={transaction:{message:{instructions:[dist]}},meta:{err:null,innerInstructions:[{index:0,instructions:[ev]}]}}
  const payout=feeEvents(tx,split)
  assert.deepEqual(payout,[['distributed','31000000']])
  const result=totals([{events:[['curve','31000000'],...payout],signature:sig,slot:3}],22n)
  assert.equal(result.proofs.length,1)
  assert.equal(result.claimed,'31000000')
  assert.equal(result.unclaimed,'22')
  split.tracking.issuer=partner
  dist.accounts.push(partner)
  put(buf,156,partner)
  ev.data=encode(buf)
  assert.throws(()=>feeEvents(tx,split),/payout scope/)
  buf.writeBigUInt64LE(0n,190)
  ev.data=encode(buf)
  assert.deepEqual(feeEvents(tx,split),[])
  dist.accounts.pop()
  assert.throws(()=>feeEvents(tx,split),/payout scope/)
  put(buf,156,wallet)
  buf.writeUInt16LE(5000,188)
  ev.data=encode(buf)
  assert.throws(()=>feeEvents(tx,split),/payout scope/)
})
