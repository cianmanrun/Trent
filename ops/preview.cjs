// Optional operator tool. Never accepts secrets, signs a message, or sends a transaction.
// Build unsigned in-memory instructions only. Keep the reserve signer isolated.
const {Connection,PublicKey,TransactionMessage,VersionedTransaction}=require('@solana/web3.js')
const {getMint,NATIVE_MINT,TOKEN_PROGRAM_ID,TOKEN_2022_PROGRAM_ID}=require('@solana/spl-token')
const {OnlinePumpSdk,PUMP_SDK,canonicalPumpPoolPda,getBuyTokenAmountFromSolAmount}=require('@pump-fun/pump-sdk')
const {OnlinePumpAmmSdk,PUMP_AMM_SDK}=require('@pump-fun/pump-swap-sdk')
const {burn}=require('./burn.cjs')
const BN=require('bn.js')
const endpoint=process.env.SOLANA_RPC||'https://solana-rpc.publicnode.com'
const connection=new Connection(endpoint,{commitment:'finalized',disableRetryOnRateLimit:true})
const online=new OnlinePumpSdk(connection)
async function buy(mint,user,limit){
  if(limit<2n||limit>BigInt(Number.MAX_SAFE_INTEGER))throw Error('Invalid quote limit')
  const budget=new BN((limit*100n/101n).toString())
  const account=await connection.getAccountInfo(mint)
  if(!account||![TOKEN_PROGRAM_ID,TOKEN_2022_PROGRAM_ID].some(k=>account.owner.equals(k)))throw Error('Wrong mint program')
  const tokenProgram=account.owner
  const [bondingCurve,mintInfo]=await Promise.all([online.fetchBondingCurve(mint),getMint(connection,mint,'finalized',tokenProgram)])
  if(![NATIVE_MINT,PublicKey.default].some(k=>k.equals(bondingCurve.quoteMint)))throw Error('Only SOL pairs supported')
  if(bondingCurve.complete){
    const state=await new OnlinePumpAmmSdk(connection).swapSolanaState(canonicalPumpPoolPda(mint),user)
    if(!state.pool.baseMint.equals(mint)||!state.pool.quoteMint.equals(NATIVE_MINT))throw Error('Unexpected pool')
    const ixs=await PUMP_AMM_SDK.buyQuoteInput(state,budget,1)
    return {route:'PumpSwap',ixs}
  }
  const [state,global,feeConfig]=await Promise.all([online.fetchBuyState(mint,user,tokenProgram),online.fetchGlobal(),online.fetchFeeConfig()])
  if(state.bondingCurve.complete)throw Error('Route changed')
  const amount=getBuyTokenAmountFromSolAmount({...state,global,feeConfig,mintSupply:new BN(mintInfo.supply.toString()),amount:budget,quoteMint:NATIVE_MINT})
  if(amount.lten(0))throw Error('No output')
  const ixs=await PUMP_SDK.buyInstructions({...state,global,mint,user,amount,tokenProgram,solAmount:budget,slippage:1})
  return {route:'Pump',ixs}
}
async function claim(user,mint){
  const {instructions}=await online.buildDistributeCreatorFeesInstructions(mint,{payer:user})
  return {route:'Pump fee distribution',ixs:instructions}
}
async function preview(action,user){
  const {route,ixs}=action
  if(!ixs.length)return {route,reason:'No claimable revenue'}
  const {blockhash}=await connection.getLatestBlockhash()
  const message=new TransactionMessage({payerKey:user,recentBlockhash:blockhash,instructions:ixs}).compileToV0Message()
  const tx=new VersionedTransaction(message)
  const size=tx.serialize().length
  if(size>1232)throw Error('Packet exceeds Solana limit')
  const {value}=await connection.simulateTransaction(tx,{sigVerify:false,commitment:'finalized'})
  return {route,instructions:ixs.length,size,computeUnits:value.unitsConsumed,error:value.err,submitted:false}
}
async function run(){
  const {wallet,config}=await import('../docs/market.js')
  const {inventory,scan}=await import('../docs/solana.js')
  const {readFileSync}=require('node:fs')
  const repeat=process.argv.includes('--watch')
  const max=process.argv.slice(3).find(x=>x!=='--watch')||'0'
  if(!/^\d{1,16}$/.test(max))throw Error('Expected integer quote ceiling in lamports')
  const limit=BigInt(max)
  const user=new PublicKey(wallet)
  let book={receipts:[]},pinned=null,last=null,lastRead=0
  async function processState(){
    const cfg=config(JSON.parse(readFileSync(process.argv[2],'utf8')))
    if(!cfg.mint){if(last!=='idle')console.log('Awaiting CA');last='idle';return}
    if(pinned&&cfg.mint!==pinned)throw Error('Mint changed. Restart and review.')
    pinned=cfg.mint
    const mint=new PublicKey(cfg.mint)
    do{book=await scan(cfg.mint,book)}while(book.pending)
    const {rewards}=await import('../docs/rewards.js')
    let history={}
    do{history=await rewards(cfg,history)}while(history.syncing)
    const pending=inventory(book)
    const key=[book.cursor,book.balance,history.stats.unclaimed,pending].join('/')
    if(last===key&&Date.now()-lastRead<60000)return
    const queue=[]
    if(BigInt(history.stats.unclaimed)>0n)queue.push(await claim(user,mint))
    if(limit>0n&&limit<=BigInt(book.balance))queue.push(await buy(mint,user,limit))
    if(pending>0n)queue.unshift(await burn(connection,mint,user,pending,cfg.decimals))
    console.log(JSON.stringify({slot:book.slot,address:wallet,mint:cfg.mint,availableLamports:book.balance,
      pendingUnits:pending?.toString(),quoteCeiling:max,mode:'read-only',previews:queue.length}))
    for(const request of queue){
      const result=await preview(request,user)
      console.log(JSON.stringify(result))
      if(result.error&&!repeat)process.exitCode=1
    }
    last=key;lastRead=Date.now()
  }
  do{
    try{await processState()}
    catch(error){
      if(!repeat)throw error
      console.error('Preflight unavailable. No action sent.')
    }
    if(repeat)await new Promise(resolve=>setTimeout(resolve,5000))
  }while(repeat)
}
if(require.main===module)run().catch(e=>{console.error('Failed to prepare request',e.name);process.exitCode=1})
module.exports={buy,burn,preview,claim,PublicKey}
