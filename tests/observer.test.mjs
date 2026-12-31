import {test} from 'node:test'
import assert from 'node:assert/strict'
import {config,validKey,wallet,merge,metrics,bar,compact} from '../docs/market.js'
import {receipt,scan} from '../ops/solana.mjs'
const mint='So11111111111111111111111111111111111111112'
const t=1798692780
const row=[t,100,105,99,105,632]
test('no invalid or substituted wallet settings',()=>{
  const options={version:1,revision:2,mint:null,wallet,pool:null,x:null}
  assert.equal(config(options).mint,null)
  assert.ok(validKey(wallet))
  assert.throws(()=>config({...options,mint:'wrong'}))
  assert.throws(()=>config({...options,wallet:mint}))
  assert.throws(()=>config({...options,x:'X?'}))
})
test('drop open, malformed and zero-volume bars; deduplicate by minute',()=>{
  assert.equal(merge([row,row],t+59).length,0)
  assert.deepEqual(merge([row,row,[t,100,104,99,105,10],[t,1,1,1,1,0]],t+60).map(compact),[row])
})
test('both threshold boundaries, score cap, trailing hour and calm bars',()=>{
  const down=bar([t-60,100,100,95,95,1])
  assert.equal(down.type,'down')
  assert.equal(bar(row).type,'up')
  assert.equal(bar(row).rage,50)
  assert.equal(bar([t,1,2,1,2,1]).rage,100)
  assert.equal(bar([t,100,106,94,104.9999,10]).type,null)
  assert.equal(metrics([down,bar(row)],t+60)[0][1],2)
  assert.equal(metrics([down,bar(row)],t+3600)[0][1],1)
  assert.equal(metrics([down,bar(row)],t+3660)[0][1],'—')
})
const sig='1'.repeat(64)
const tx={slot:1,blockTime:t,meta:{err:null,preBalances:[0],postBalances:[75]},transaction:{signatures:[sig],message:{accountKeys:[{pubkey:wallet,signer:false}],instructions:[{programId:'11111111111111111111111111111111',parsed:{type:'transfer',info:{source:mint,destination:wallet,lamports:75}}}]}}}
test('failed and mismatched payments excluded, direct deposit is only funding',()=>{
  assert.equal(receipt(tx,null,sig).kind,'Funding')
  assert.equal(receipt(tx,null,'2'.repeat(64)),undefined)
  assert.equal(receipt({...tx,meta:{...tx.meta,err:{}}},mint,sig),undefined)
  assert.equal(receipt({...tx,meta:{...tx.meta,postBalances:[73]}},mint,sig),undefined)
})
test('buyback requires Pump instruction, trader signature, native debit, same-mint token gain',()=>{
  const buy=structuredClone(tx)
  buy.transaction.message.accountKeys[0].signer=true
  const ix={programId:'6EF8rrecthR5Dkzon8Nwu78hRvfCKubJ14M5uBEwF6P',accounts:[null,null,mint,null,null,null,wallet],data:'J4mKiQqJzCZ'}
  buy.transaction.message.instructions=[ix]
  buy.meta={err:null,preBalances:[200],postBalances:[80],preTokenBalances:[],postTokenBalances:[{owner:wallet,mint,uiTokenAmount:{amount:'50',decimals:6}}]}
  assert.equal(receipt(buy,mint,sig)?.kind,'Buyback')
  ix.accounts[2]=wallet
  assert.equal(receipt(buy,mint,sig),undefined)
})
test('cursor cannot advance past RPC failure or wrong cluster',async()=>{
  const prior={receipts:[],cursor:'prior'}
  const answer={getGenesisHash:'5eykt4UsFv8P8NJdTREpY1vzqKqZKvdpKuc147dw2N9d',getBalance:{context:{slot:1},value:75},getSignaturesForAddress:[{signature:sig,confirmationStatus:'finalized'}]}
  await assert.rejects(scan(null,prior,async method=>{if(method==='getTransaction')throw Error('unavailable');return answer[method]}))
  assert.equal(prior.cursor,'prior')
  await assert.rejects(scan(null,prior,async()=>''),/Wrong cluster/)
  const result=await scan(null,prior,async method=>method==='getTransaction'?tx:answer[method])
  assert.equal(result.receipts.length,1)
  assert.equal(result.cursor,sig)
})
