import {validKey,wallet} from './market.js?v=split27'
export const partner='6fPQCxC9Q4hy2pHJCupRbKfvqnymwftsCzvQqw4UPr2o'
// Before $TTMM launch. Exclude older, unrelated operator history.
export const startSlot=488089884
export const pump='6EF8rrecthR5Dkzon8Nwu78hRvfCKubJ14M5uBEwF6P'
export const swap='pAMMBay6oceH9fJKBRHGP5D4bD4sWpmSwMn52FMfXEA'
export const wsol='So11111111111111111111111111111111111111112'
const base58='123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz'
export function decode(s){
  if(!s||s.length>1000)return ''
  let n=0n
  for(const c of s){
    const i=base58.indexOf(c)
    if(i<0)return ''
    n=58n*n+BigInt(i)
  }
  let h=n.toString(16)
  if(h.length%2)h='0'+h
  return ('00'.repeat(s.match(/^1*/)[0].length)+h)
}
const prefix=s=>decode(s).slice(0,16)
const tokenPrograms=new Set(['TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA','TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb'])
const total=arr=>arr.reduce((s,b)=>s+BigInt(b.uiTokenAmount.amount),0n)
// Pump IDLs. Select the actual trader and base mint from the instruction,
// not from arbitrary keys in the same transaction.
const selectors=new Set(['66063d1201daebea','38fc74089edfcd5f','b817ee6167c5d33d','c2ab1c46684d5b2f','c62e1552b4d9e870','07051dc4f5176550','e1f7501ed5b38488'])
function isPurchase(ix,mint,wallet){
  if(ix.programId!==pump&&ix.programId!==swap)return false
  const code=prefix(ix.data),a=ix.accounts
  if(!selectors.has(code)||!a)return false
  const v3=code==='07051dc4f5176550'||code==='e1f7501ed5b38488'
  if(ix.programId===swap)return !v3&&code!=='38fc74089edfcd5f'&&a[1]===wallet&&a[3]===mint&&a[4]===wsol
  if(code==='66063d1201daebea'||code==='38fc74089edfcd5f')return a[2]===mint&&a[6]===wallet
  return code!=='c62e1552b4d9e870'&&a[1]===mint&&a[2]===wsol&&a[v3?8:13]===wallet
}
// Old snapshots included W2's atomic launch purchase. Keep the historical
// correction scoped to the exact verified create_v2 signature, never a time window.
export const launchSignature="5AgLKsm6P3R5Bi5U62P9KpFoB3ccaML9dDBFLLsUvi9mAbvRxp9AA6KWgRtvU5viZDKWEUPJL3sMYiWLmXGem6Um"
export function isLaunchBuy(r){
  return r.kind==='Buyback'&&r.signature===launchSignature
}
function createsMint(ix,mint){
  if(ix.programId!==pump||ix.accounts?.[0]!==mint)return false
  const id=prefix(ix.data)
  return id==='181ec828051c0777'||id==='d6904cec5f8b31b4'
}
export function receipt(tx,mint,signature,walletOverride){
  const owner=walletOverride??wallet
  const msg=tx?.transaction?.message,m=tx?.meta
  if(!msg||m?.err!==null||tx.transaction.signatures[0]!==signature||!validKey(signature,64)||!tx.blockTime)return
  const idx=msg.accountKeys.findIndex(k=>k.pubkey===owner)
  if(idx===-1)return
  const delta=m.postBalances[idx]-m.preBalances[idx]
  if(!Number.isSafeInteger(delta))return
  const fee=idx===0?(m.fee??0):0
  const base={signature,t:tx.blockTime,slot:tx.slot,fee,owner}
  if(delta>0&&!msg.accountKeys[idx].signer){
    const deposits=msg.instructions.filter(ix=>ix.programId==='11111111111111111111111111111111'&&
      ix.parsed?.type==='transfer'&&ix.parsed.info.destination===owner&&ix.parsed.info.source!==owner)
    if(deposits.length&&deposits.reduce((s,i)=>s+i.parsed.info.lamports,0)===delta)
      return {...base,kind:'Funding',lamports:delta}
  }
  if(!msg.accountKeys[idx].signer)return
  const net=delta+fee
  const claim=msg.instructions.some(i=>
    (i.programId===pump&&prefix(i.data)==='1416567bc61cdb84'&&i.accounts[0]===owner)||
    (i.programId===pump&&prefix(i.data)==='cf118af204221338'&&i.accounts[0]===owner&&i.accounts[4]===wsol)||
    (i.programId===swap&&prefix(i.data)==='a039592ab58b2b42'&&i.accounts[0]===wsol&&i.accounts[2]===owner))
  if(claim&&net>=0&&!msg.instructions.some(i=>i.programId==='11111111111111111111111111111111'))
    return {...base,kind:'Claim',lamports:net}
  if(!mint)return
  const amounts=(list,w)=> (list??[]).filter(x=>x.owner===w&&x.mint===mint)
  const pre=amounts(m.preTokenBalances,owner),post=amounts(m.postTokenBalances,owner)
  const gain=total(post)-total(pre)
  const ix=msg.instructions.concat((m.innerInstructions||[]).flatMap(g=>g.instructions))
  // Require a real token-program burn and reconcile each source account.
  // A transfer to a dead address, or a mint-wide supply change, is not a burn.
  if(gain<0n){
    const sources=new Map()
    let burned=0n
    for(const i of ix){
      if(!tokenPrograms.has(i.programId)||!['burn','burnChecked'].includes(i.parsed?.type))continue
      const info=i.parsed.info
      if(info?.mint!==mint||info.authority!==owner)continue
      const checked=i.parsed.type==='burnChecked'
      const raw=checked?info.tokenAmount?.amount:info.amount
      if(typeof raw!=='string'||!(/^[1-9][0-9]{0,19}$/).test(raw)||!info.account)return
      const index=msg.accountKeys.findIndex(k=>k.pubkey===info.account)
      const source=pre.find(b=>b.accountIndex===index)
      if(!source||source.programId!==i.programId||index<0)return
      if(checked&&info.tokenAmount.decimals!==source.uiTokenAmount.decimals)return
      const n=BigInt(raw)
      sources.set(index,(sources.get(index)||0n)+n)
      burned+=n
    }
    if(burned!==-gain)return
    for(const [index,amount] of sources){
      const a=pre.find(b=>b.accountIndex===index),b=post.find(b=>b.accountIndex===index)
      if(!b&&total([a])===amount&&ix.some(i=>i.programId===a.programId&&i.parsed?.type==='closeAccount'&&
        i.parsed.info.account===msg.accountKeys[index].pubkey&&i.parsed.info.owner===owner))continue
      if(!b||a.programId!==b.programId||a.uiTokenAmount.decimals!==b.uiTokenAmount.decimals||
        total([a])-total([b])!==amount)return
    }
    return {...base,kind:'Burn',amount:burned.toString(),decimals:pre[0].uiTokenAmount.decimals,lamports:0}
  }
  // A buy bundled with Pump create/create_v2 is initial inventory.
  if(owner===partner&&(signature===launchSignature||ix.some(i=>createsMint(i,mint))))return
  // Include net wrapped SOL spent, without counting wrapping twice.
  const wrapped=list=>total((list||[]).filter(b=>b.owner===owner&&b.mint===wsol))
  const spend=-BigInt(net)+(mint===wsol?0n:wrapped(m.preTokenBalances)-wrapped(m.postTokenBalances))
  if(gain<=0n||spend<=0n||spend>BigInt(Number.MAX_SAFE_INTEGER)||!ix.some(i=>isPurchase(i,mint,owner)))return
  return {...base,kind:'Buyback',lamports:Number(spend),amount:String(gain),decimals:post[0].uiTokenAmount.decimals}
}
export async function rpc(method,params=[]){
  const endpoint=globalThis.process?.env?.SOLANA_RPC||(method==='getTokenAccountsByOwner'
    ?'https://api.mainnet-beta.solana.com':'https://solana-rpc.publicnode.com')
  const res=await fetch(endpoint,{method:'POST',headers:{'content-type':'application/json'},
    body:JSON.stringify({id:1,jsonrpc:'2.0',method,params}),signal:AbortSignal.timeout(10000)})
  if(!res.ok)throw Error('Solana RPC '+res.status)
  const {result,error}=await res.json()
  if(error||result==null)throw Error('RPC read failed: '+method)
  return result
}
// Derived from this reserve, not the launcher's wallet. See ops/verify_vaults.py.
export const vaults={
  curve:'12aZmYKApq8cUsZXu1sGQaSaMkD8JAEx5RVema726Bhg',
  authority:'8bjuMwUze3B5QujmukfnZeW5a1axLGrUWEh1bSowWsE6',
  swap:'F5bZaZvuuUTpD8cSXn7TpvG6ZqiFKhEUUZGTAhFTnhcT'
}
export async function readFees(call=rpc){
  const {value:[curve,ata],context}=await call('getMultipleAccounts',[[vaults.curve,vaults.swap],{
    encoding:'jsonParsed',commitment:'finalized'
  }])
  let pumpFees=0,swapFees=0
  if(curve){
    if(![pump,'11111111111111111111111111111111'].includes(curve.owner)||!Number.isInteger(curve.space))throw Error('Unknown curve vault')
    const rent=await call('getMinimumBalanceForRentExemption',[curve.space,{commitment:'finalized'}])
    pumpFees=Math.max(0,curve.lamports-rent)
  }
  if(ata){
    const a=ata.data?.parsed?.info
    if(!a||a.owner!==vaults.authority||a.mint!==wsol||ata.owner!=='TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA')throw Error('Unexpected swap vault')
    swapFees=Number(a.tokenAmount.amount)
  }
  if(!Number.isSafeInteger(pumpFees+swapFees))throw Error('Unexpected balance')
  return {pumpFees,swapFees,slot:context.slot}
}
export function inventory(book){
  if(!book||book.pending)return null
  const count=k=>book.receipts.filter(r=>r.kind===k&&!isLaunchBuy(r)).reduce((s,r)=>s+BigInt(r.amount),0n)
  const pending=count('Buyback')-count('Burn')
  return pending>=0n?pending:null
}
export async function scan(mint,prior,call=rpc,owner=wallet){
  if(owner!==wallet&&owner!==partner)throw Error('Unexpected owner')
  const extra=owner===partner
  const opts={commitment:'finalized'}
  const genesis=await call('getGenesisHash')
  if(genesis!=='5eykt4UsFv8P8NJdTREpY1vzqKqZKvdpKuc147dw2N9d')throw Error('Wrong cluster')
  const [balance,token,fees]=await Promise.all([extra?null:call('getBalance',[owner,opts]),
    mint&&!extra?call('getAccountInfo',[mint,{...opts,encoding:'jsonParsed'}]):null,extra?null:readFees(call).catch(()=>null)])
  const supply=token?.value?.data?.parsed?.info?.supply??null
  const batch=[],seen=new Set()
  let before,done=false
  // Work backwards until the last successful cursor. Resume even a long
  // backlog across runs. Never advance the cursor past a failed read.
  const cursor=prior.cursor||null
  before=prior.pending?.before
  const until=cursor||undefined
  const rows=await call('getSignaturesForAddress',[owner,{...opts,before,until,limit:48}])
  const page=extra?rows.filter(s=>s.slot>=startSlot):rows
  done=page.length<48
  for(const s of page){
    if(s.err||s.confirmationStatus!=='finalized'||seen.has(s.signature))continue
    seen.add(s.signature)
    const tx=await call('getTransaction',[s.signature,{...opts,encoding:'jsonParsed',maxSupportedTransactionVersion:1}])
    const entry=receipt(tx,mint,s.signature,owner)
    if(entry&&(!extra||['Buyback','Burn'].includes(entry.kind)))batch.push(entry)
  }
  const newest=prior.pending?.newest||page[0]?.signature||cursor
  const all=new Map([...prior.receipts,...batch].filter(r=>!extra||!isLaunchBuy(r)).map(x=>[x.signature,x]))
  return {owner,fees,supply,balance:balance?.value??null,slot:extra?Math.max(prior.slot||0,rows[0]?.slot||0):balance.context.slot,receipts:[...all.values()].sort((a,b)=>b.slot-a.slot),
    cursor:done?newest:cursor,pending:done?null:{before:page.at(-1).signature,newest}}
}
