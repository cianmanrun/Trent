// Separate, keyless process. The operator treats every returned instruction as untrusted.
const {buy,PublicKey}=require('./preview.cjs')
const user=new PublicKey('56aF6HAtTMFYdccVjgjNfWMkLYGcc6kvNm7EMQkJQWBC')
async function main(){
  const mint=new PublicKey(process.argv[2])
  const limit=BigInt(process.argv[3])
  if(limit<5000000n||limit>500000000n)throw Error('Invalid budget')
  const {ixs}=await buy(mint,user,limit)
  process.stdout.write(JSON.stringify(ixs.map(ix=>({
    programId:String(ix.programId),data:ix.data.toString('hex'),
    keys:ix.keys.map(k=>[String(k.pubkey),k.isSigner,k.isWritable])
  }))))
}
main().catch(()=>{process.exitCode=1})
