// Input is the validated, finalized receipt list. A response can contain
// multiple receipts from the same slot and overlap the previous page.
export function watchBuys(start){
  const seen=new Set()
  return receipts=>{
    let fresh=false
    for(const r of receipts){
      if(r.kind!=='Buyback'||r.t<start||r.lamports<=0||BigInt(r.amount)<=0n||seen.has(r.signature))continue
      seen.add(r.signature)
      fresh=true
    }
    return fresh
  }
}
