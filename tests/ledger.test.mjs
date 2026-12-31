import {test} from 'node:test'
import assert from 'node:assert/strict'
import {wallet} from '../docs/market.js'
import {receipt,readFees,vaults,inventory} from '../docs/solana.js'
const mint='So11111111111111111111111111111111111111112',sig='1'.repeat(64)
const escrow='1'.repeat(32),dest='Destination'
function encode(raw){
  let value=BigInt('0x'+raw.toString('hex')),result=''
  while(value){
    result='123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz'[Number(value%58n)]+result
    value/=58n
  }
  return result
}
function entry(ix){
  const token=(owner,amount,accountIndex)=>({mint,owner,accountIndex,uiTokenAmount:{amount,decimals:6}})
  return {slot:42,blockTime:10001,meta:{err:null,fee:5,preBalances:[200],postBalances:[110],
    preTokenBalances:[token(wallet,'120',2)],postTokenBalances:[token(escrow,'120',1)]},
    transaction:{signatures:[sig],message:{accountKeys:[{pubkey:wallet,signer:true},{pubkey:dest}],instructions:[ix]}}}
}
const program='TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA'
function burnTx(checked=true){
  const info={account:dest,mint,authority:wallet,...(checked?{tokenAmount:{amount:'115',decimals:6}}:{amount:'115'})}
  const t=entry({programId:program,parsed:{type:checked?'burnChecked':'burn',info}})
  const pre=t.meta.preTokenBalances[0]
  Object.assign(pre,{accountIndex:1,programId:program})
  t.meta.postTokenBalances=[{...pre,uiTokenAmount:{amount:'5',decimals:6}}]
  return t
}
test('reserve burns require a signed matching mint, token program and exact debit',()=>{
  for(const checked of [true,false]){
    const t=burnTx(checked)
    assert.equal(receipt(t,mint,sig).kind,'Burn')
    assert.equal(receipt(t,mint,sig).amount,'115')
  }
  for(const mutate of [
    (t,i)=>i.programId=wallet,(t,i)=>i.parsed.info.mint=wallet,
    (t,i)=>i.parsed.info.authority=mint,(t,i)=>i.parsed.info.account=wallet,
    (t,i)=>i.parsed.info.tokenAmount.decimals=8,(t,i)=>i.parsed.type='transfer',
    t=>t.meta.postTokenBalances[0].uiTokenAmount.amount='4',t=>t.meta.err={},
    t=>t.transaction.message.accountKeys[0].signer=false
  ]){
    const t=burnTx()
    mutate(t,t.transaction.message.instructions[0])
    assert.equal(receipt(t,mint,sig),undefined)
  }
})
test('Token-2022 inner burns count once per transaction',()=>{
  const t=burnTx()
  const ix=t.transaction.message.instructions.pop()
  ix.programId=t.meta.preTokenBalances[0].programId=t.meta.postTokenBalances[0].programId='TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb'
  t.meta.innerInstructions=[{instructions:[ix]}]
  assert.equal(receipt(t,mint,sig).amount,'115')
  t.meta.innerInstructions[0].instructions.push(ix)
  assert.equal(receipt(t,mint,sig),undefined)
})
test('zero-revenue claim is an actual claim with zero SOL credited',()=>{
  const t=entry({programId:'6EF8rrecthR5Dkzon8Nwu78hRvfCKubJ14M5uBEwF6P',accounts:[wallet],data:encode(Buffer.from('1416567bc61cdb84','hex'))})
  t.meta.postBalances[0]=195
  const r=receipt(t,null,sig)
  assert.equal(r.kind,'Claim')
  assert.equal(r.lamports,0)
  t.transaction.message.accountKeys[0].signer=false
  assert.equal(receipt(t,null,sig),undefined)
})

test('reserve fees exclude rent and mismatched token owners',async()=>{
  const info={owner:vaults.authority,mint,tokenAmount:{amount:'735'}}
  const accounts=[{lamports:400,space:0,owner:escrow},
    {owner:'TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA',data:{parsed:{info}}}]
  const call=async m=>m==='getMultipleAccounts'?{context:{slot:100},value:accounts}:100
  assert.deepEqual(await readFees(call),{slot:100,pumpFees:300,swapFees:735})
  info.owner=wallet
  await assert.rejects(readFees(call))
})
test('buyback reconciliation counts only burns and buys, suppresses an incomplete page',()=>{
  const book={receipts:[{kind:'Buyback',amount:'800'},{kind:'Claim'},{kind:'Funding'},{kind:'Burn',amount:'550'}]}
  assert.equal(inventory(book),250n)
  assert.equal(inventory({...book,pending:{}}),null)
})

test('PumpSwap exact quote and Pump v3 use different account positions',()=>{
  for(const [p,selector,idx] of [['pAMMBay6oceH9fJKBRHGP5D4bD4sWpmSwMn52FMfXEA','c62e1552b4d9e870',1],
    ['6EF8rrecthR5Dkzon8Nwu78hRvfCKubJ14M5uBEwF6P','07051dc4f5176550',8]]){
    const accounts=idx===1?[null,wallet,null,mint,mint]:[null,mint,mint]
    accounts[idx]=wallet
    const t=entry({programId:p,data:encode(Buffer.from(selector,'hex')),accounts})
    t.meta.postTokenBalances[0].owner=wallet
    t.meta.postTokenBalances[0].uiTokenAmount.amount='180'
    const r=receipt(t,mint,sig)
    assert.equal(r.amount,'60')
    assert.equal(r.lamports,85)
    accounts[idx]=escrow
    assert.equal(receipt(t,mint,sig),undefined)
  }
})
