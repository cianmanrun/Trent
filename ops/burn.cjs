// One deterministic burn for the entire reconciled position. No private keys.
const {getAssociatedTokenAddressSync,getAccount,getMint,createBurnCheckedInstruction,
  TOKEN_PROGRAM_ID,TOKEN_2022_PROGRAM_ID,NATIVE_MINT}=require('@solana/spl-token')
const {TransactionMessage,VersionedTransaction}=require('@solana/web3.js')
function plan(mint,user,amount,program,decimals,account){
  if(typeof amount!=='bigint'||amount<=0n||amount>0xffffffffffffffffn)throw Error('Invalid burn quantity')
  if(![TOKEN_PROGRAM_ID,TOKEN_2022_PROGRAM_ID].some(k=>k.equals(program))||mint.equals(NATIVE_MINT))
    throw Error('Unsupported burn program or mint')
  const ata=getAssociatedTokenAddressSync(mint,user,false,program)
  if(!account.address.equals(ata)||!account.owner.equals(user)||!account.mint.equals(mint)||
    account.isNative||account.isFrozen||!account.isInitialized||account.delegate||account.amount!==amount)
    throw Error('Reconcile reserve account with purchases before burning')
  return {route:'Burn',amount:String(amount),ixs:[createBurnCheckedInstruction(ata,mint,user,amount,decimals,[],program)]}
}
async function burn(connection,mint,user,amount,expectedDecimals){
  const program=(await connection.getAccountInfo(mint,'finalized'))?.owner
  if(!program)throw Error('Mint unavailable')
  const address=getAssociatedTokenAddressSync(mint,user,false,program)
  const [info,account]=await Promise.all([getMint(connection,mint,'finalized',program),getAccount(connection,address,'finalized',program)])
  if(info.decimals!==expectedDecimals||!info.isInitialized||info.supply<amount)throw Error('Mint state changed')
  return plan(mint,user,amount,program,info.decimals,account)
}
function messageFor(action,user,blockhash){
  return new VersionedTransaction(new TransactionMessage({
    payerKey:user,recentBlockhash:blockhash,instructions:action.ixs
  }).compileToV0Message())
}
// The caller supplies a separately authorized signer. Never submit extra
// instructions, an altered amount, another payer or a replacement blockhash.
async function settle(connection,mint,user,decimals,readPending,authorize){
  const amount=await readPending()
  if(amount===0n)return null
  if(!amount||amount<0n)throw Error('Incomplete history')
  const action=await burn(connection,mint,user,amount,decimals)
  const validity=await connection.getLatestBlockhash('finalized')
  const tx=messageFor(action,user,validity.blockhash)
  const result=await connection.simulateTransaction(tx,{commitment:'finalized',sigVerify:false})
  if(result.value.err)throw Error('Burn preflight failed')
  const expected=Buffer.from(tx.message.serialize())
  const signed=await authorize(tx,{mint:mint.toString(),amount:amount.toString(),decimals})
  if(!signed||!expected.equals(Buffer.from(signed.message.serialize()))||
    signed.signatures.length!==1||!signed.signatures[0].some(Boolean))throw Error('No matching signed burn')
  const bytes=signed.serialize()
  if(await readPending()!==amount)throw Error('Pending burn changed')
  await burn(connection,mint,user,amount,decimals)
  const signature=await connection.sendRawTransaction(bytes,{skipPreflight:false,preflightCommitment:'finalized',maxRetries:2})
  const status=await connection.confirmTransaction({...validity,signature},'finalized')
  if(status.value.err)throw Error('Burn failed: '+signature)
  return {signature,amount:amount.toString()}
}
// Integrate in a single-writer operator service only. The amount comes
// from finalized RPC receipts, never from a web request or a cached feed.
async function settleReserve(settings,authorize){
  const {config,wallet}=await import('../docs/market.js')
  const {inventory,scan}=await import('../docs/solana.js')
  const {Connection,PublicKey}=require('@solana/web3.js')
  const cfg=config(settings)
  if(!cfg.mint||!Number.isInteger(cfg.decimals)||typeof authorize!=='function')throw Error('Missing mint or signer')
  const connection=new Connection(process.env.SOLANA_RPC||'https://solana-rpc.publicnode.com','finalized')
  let book={receipts:[]}
  async function readPending(){
    do{book=await scan(cfg.mint,book)}while(book.pending)
    return inventory(book)
  }
  return settle(connection,new PublicKey(cfg.mint),new PublicKey(wallet),cfg.decimals,readPending,authorize)
}
module.exports={plan,burn,messageFor,settle,settleReserve}
