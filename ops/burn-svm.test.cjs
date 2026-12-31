const {test}=require('node:test')
const assert=require('node:assert/strict')
const {Keypair,VersionedTransaction}=require('@solana/web3.js')
const spl=require('@solana/spl-token')
const {plan,settle}=require('./burn.cjs')
const {execFileSync}=require('node:child_process')
const {join}=require('node:path')
for(const program of [spl.TOKEN_PROGRAM_ID,spl.TOKEN_2022_PROGRAM_ID]){
  test('destroy the full buyback position in LiteSVM: '+program,async()=>{
    const payer=Keypair.generate()
    const user=payer.publicKey,mint=Keypair.generate().publicKey
    const ata=spl.getAssociatedTokenAddressSync(mint,user,false,program)
    const units=12000007n
    const mintData=Buffer.alloc(spl.MINT_SIZE)
    mintData.writeBigUInt64LE(units,36)
    mintData[44]=6
    mintData[45]=1
    const data=Buffer.alloc(spl.ACCOUNT_SIZE)
    mint.toBuffer().copy(data,0)
    user.toBuffer().copy(data,32)
    data.writeBigUInt64LE(units,64)
    data[108]=1
    const read=key=>({owner:program,data:key.equals(ata)?data:mintData})
    const account=spl.unpackAccount(ata,read(ata),program)
    assert.throws(()=>plan(mint,user,units-1n,program,6,account))
    let submissions=0
    const connection={
      getAccountInfo:async key=>read(key),
      getLatestBlockhash:async()=>({blockhash:Keypair.generate().publicKey.toString(),lastValidBlockHeight:20}),
      simulateTransaction:async()=>({value:{err:null}}),
      sendRawTransaction:async bytes=>{
        const tx=VersionedTransaction.deserialize(bytes)
        assert.equal(tx.message.compiledInstructions.length,1)
        const args=[program,user,mint,ata].map(k=>k.toString())
        const result=execFileSync('python',[join(__dirname,'burn_bank.py'),...args,Buffer.from(bytes).toString('base64')],{encoding:'utf8'})
        assert.deepEqual(JSON.parse(result),{balance:0,supply:0})
        submissions++
        return 'local-test'
      },
      confirmTransaction:async()=>({value:{err:null}})
    }
    const sign=async tx=>{tx.sign([payer]);return tx}
    const go=(pending,auth)=>settle(connection,mint,user,6,pending,auth)
    await assert.rejects(go(async()=>null,sign),/Incomplete/)
    await assert.rejects(go(async()=>units,async()=>null),/signed burn/)
    await assert.rejects(go(async()=>units,async tx=>{
      tx.message.compiledInstructions[0].data[1]^=1
      return sign(tx)
    }),/signed burn/)
    let count=0
    await assert.rejects(go(async()=>count++?0n:units,sign),/changed/)
    assert.equal(submissions,0)
    assert.equal((await go(async()=>units,sign)).amount,String(units))
    assert.equal(await go(async()=>0n,sign),null)
    assert.equal(submissions,1)
  })
}
