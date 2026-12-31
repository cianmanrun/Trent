const {test}=require('node:test')
const assert=require('node:assert/strict')
const {LiteSVM}=require('litesvm')
const {Keypair,Transaction,SystemProgram}=require('@solana/web3.js')
const spl=require('@solana/spl-token')
const {plan,settle}=require('./burn.cjs')
for(const program of [spl.TOKEN_PROGRAM_ID,spl.TOKEN_2022_PROGRAM_ID]){
  test('destroy the full buyback position in LiteSVM: '+program,async()=>{
    const svm=new LiteSVM()
    const payer=Keypair.generate(),token=Keypair.generate()
    const user=payer.publicKey,mint=token.publicKey
    const ata=spl.getAssociatedTokenAddressSync(mint,user,false,program)
    svm.airdrop(user,2000000000n)
    const setup=new Transaction({recentBlockhash:svm.latestBlockhash(),feePayer:user}).add(
      SystemProgram.createAccount({fromPubkey:user,newAccountPubkey:mint,lamports:3000000,space:spl.MINT_SIZE,programId:program}),
      spl.createInitializeMintInstruction(mint,6,user,null,program),
      spl.createAssociatedTokenAccountInstruction(user,ata,user,mint,program),
      spl.createMintToInstruction(mint,ata,user,12000007n,[],program))
    setup.sign(payer,token)
    svm.sendTransaction(setup)
    function read(key){
      const acc=svm.getAccount(key)
      return {...acc,data:Buffer.from(acc.data)}
    }
    const account=()=>spl.unpackAccount(ata,read(ata),program)
    const supply=()=>spl.unpackMint(mint,read(mint),program).supply
    const units=12000007n
    assert.equal(supply(),units)
    assert.equal(account().amount,units)
    assert.throws(()=>plan(mint,user,units-1n,program,6,account()))
    let submissions=0
    const connection={
      getAccountInfo:async key=>read(key),
      getLatestBlockhash:async()=>({blockhash:svm.latestBlockhash(),lastValidBlockHeight:20}),
      simulateTransaction:async tx=>{
        tx.sign([payer])
        const result=svm.simulateTransaction(tx)
        return {value:{err:typeof result.err==='function'?result.err():null}}
      },
      sendRawTransaction:async bytes=>{
        const result=svm.sendTransaction(require('@solana/web3.js').VersionedTransaction.deserialize(bytes))
        assert.equal(typeof result.err,'undefined')
        submissions++
        return 'local-test'
      },
      confirmTransaction:async()=>({value:{err:null}})
    }
    const sign=async tx=>{tx.sign([payer]);return tx}
    const go=(pending,auth)=>settle(connection,mint,user,6,pending,auth)
    await assert.rejects(go(async()=>null,sign),/Incomplete/)
    await assert.rejects(go(async()=>units,async()=>null),/signed burn/)
    let count=0
    await assert.rejects(go(async()=>count++?0n:units,sign),/changed/)
    assert.equal(submissions,0)
    assert.equal((await go(async()=>units,sign)).amount,String(units))
    assert.equal(await go(async()=>0n,sign),null)
    assert.equal(submissions,1)
    assert.equal(account().amount,0n)
    assert.equal(supply(),0n)
    assert.throws(()=>plan(mint,user,units,program,6,account()))
  })
}
