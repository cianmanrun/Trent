import test from 'node:test'
import assert from 'node:assert/strict'
import {resolveHead} from '../docs/launch.js'
import {wallet} from '../docs/market.js'
import {startSlot} from '../docs/solana.js'
import {launchSlot} from '../docs/rewards.js'
const row={revision:7,git_commit:'a'.repeat(40)}
const config={version:1,wallet,mint:null,curve:null,pool:null,x:null,revision:7}
test('only a pinned GitHub snapshot matching the announced revision is installed',async()=>{
  assert.deepEqual(await resolveHead(row,async url=>{
    assert.equal(url,'https://raw.githubusercontent.com/cianmanrun/Trent/'+row.git_commit+'/config.json')
    return config
  }),config)
  await assert.rejects(resolveHead({...row,git_commit:'https://example.org'},()=>config),/Invalid/)
  await assert.rejects(resolveHead({...row,revision:8},()=>config),/Stale/)
  await assert.rejects(resolveHead(row,()=>({...config,wallet:null})),/reserve/)
})
test('a verified token initialization skips years of unrelated creator activity but retains the launch slot',async()=>{
  const slot=startSlot+100
  const entry={signature:'tx',slot,confirmationStatus:'finalized',err:null}
  const ix={programId:'TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb',parsed:{type:'initializeMint2',info:{mint:wallet}}}
  const tx={slot,meta:{err:null,innerInstructions:[{instructions:[ix]}]},transaction:{signatures:['tx'],message:{instructions:[]}}}
  const call=async m=>m==='getTransaction'?tx:[entry]
  assert.equal(await launchSlot(wallet,slot,call),slot)
  assert.equal(await launchSlot(wallet,slot-1,call),startSlot)
  ix.parsed.info.mint='different'
  assert.equal(await launchSlot(wallet,slot,call),startSlot)
  assert.equal(await launchSlot(wallet,slot,async()=>{throw Error('offline')}),startSlot)
})
