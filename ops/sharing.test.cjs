// Compare all permissionless SOL account metas and bytes to Pump's SDK offline.
const {OnlinePumpSdk,feeSharingConfigPda}=require('@pump-fun/pump-sdk')
const {PublicKey,Connection}=require('@solana/web3.js')
const {execFileSync}=require('node:child_process')
const {deepStrictEqual}=require('node:assert')
const {test}=require('node:test')
const BN=require('bn.js')
const py=String.raw`
import w1_engine as w, json
mint=w.W2
def bundle(c,p,a):
 ixs=w.claim_instructions(mint,c,p,a)
 msg=w.MessageV0.try_compile(w.W1,ixs,[],w.Hash.default())
 tx=w.VersionedTransaction.populate(msg,[w.Signature.default()])
 assert len(bytes(tx))<=1232 and msg.header.num_required_signatures==1
 return [[str(i.program_id),i.data.hex(),[[str(k.pubkey),k.is_signer,k.is_writable] for k in i.accounts]] for i in ixs]
print(json.dumps([str(mint),str(w.W1),[bundle(c,p,a) for c in (0,1) for p in (0,1) for a in (0,1)]]))
`
test('all eight SOL distribution paths match the official Pump SDK byte for byte',async()=>{
 const [m,u,expected]=JSON.parse(execFileSync(process.env.PYTHON||'python',['-c',py],{cwd:__dirname}))
 const mint=new PublicKey(m),payer=new PublicKey(u),config=feeSharingConfigPda(mint)
 const sdk=new OnlinePumpSdk(new Connection('http://127.0.0.1:8899'))
 const quoteMint=new PublicKey('So11111111111111111111111111111111111111112')
 const quoteTokenProgram=new PublicKey('TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA')
 for(const c of [0,1])for(const p of [0,1])for(const a of [0,1]){
   const data=Buffer.alloc(300)
   config.toBuffer().copy(data,211)
   data[279]=p
   sdk.fetchDistributionState=async()=>({
     quoteMint,quoteTokenProgram,isNativeQuote:true,sharingConfigPubkey:config,
     sharingConfig:{shareholders:[{address:payer,shareBps:10000}]},
     bondingCurve:{creatorFee:new BN(c),creator:config},
     poolAccountInfo:p||a?{data}:null,ammVaultAtaInfo:a?{owner:quoteTokenProgram,data:Buffer.alloc(165)}:null
   })
   const {instructions}=await sdk.buildDistributeCreatorFeesInstructions(mint,{payer})
   deepStrictEqual(instructions.map(i=>[String(i.programId),i.data.toString('hex'),i.keys.map(k=>[String(k.pubkey),k.isSigner,k.isWritable])]),expected.shift())
 }
})
