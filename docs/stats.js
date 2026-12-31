// Aggregate only finalized receipts. Keep token base units and lamports as integers.
const missing='—'
const units=(value,decimals)=>{
  const n=BigInt(value),base=10n**BigInt(decimals)
  const part=(n%base).toString().padStart(decimals,'0').replace(/0+$/,'')
  return (n/base).toLocaleString('en-US')+(part?'.'+part:'')
}
export const tokens=(amount,decimals)=>units(amount,decimals)
export const sol=amount=>units(amount,9)
function percent(part,total){
  if(!total||BigInt(total)<=0n||part>BigInt(total))return missing
  if(part===0n)return '0%'
  const scale=BigInt(total)
  const rounded=(part*1000000n+scale/2n)/scale
  if(!rounded)return '<0.0001%'
  if(rounded===1000000n&&part<scale)return '>99.9999%'
  return units(rounded,4)+'%'
}
export function transactionStats({account,scanned,complete=scanned,receipts,decimals,mint,claimed}){
  const totals={Funding:0n,Buyback:0n}
  let buys=0,burns=0,bought=0n,burned=0n
  for(const r of receipts){
    if(r.kind==='Buyback'){buys++;bought+=BigInt(r.amount)}
    if(r.kind==='Burn'){burns++;burned+=BigInt(r.amount)}
    if(Object.hasOwn(totals,r.kind))totals[r.kind]+=BigInt(r.lamports)
  }
  const ready=!!mint&&complete
  const avg=buys?(totals.Buyback+BigInt(Math.floor(buys/2)))/BigInt(buys):null
  return [
    ['Reserve · SOL',account==null?missing:sol(account),'W1 reserve SOL balance. W2 is monitored separately.'],
    ['Deposits · SOL',scanned?sol(totals.Funding):missing,'Direct transfers to the reserve. The source of funds is not inferred.'],
    ['$TTMM claimed · SOL',mint&&claimed!=null?sol(claimed):missing,'Finalized creator payouts attributed to this mint. W1 deposits never count as a second claim.'],
    ['Buyback cost · SOL',ready?sol(totals.Buyback):missing,'Both wallets’ net SOL and WSOL debits for confirmed purchases. Excludes network fees and can include account rent.'],
    ['Buybacks',ready?buys:missing,'Number of finalized buyback transactions.'],
    ['Avg. buy · SOL',ready&&avg!==null?sol(avg):missing,'Average SOL debit per buyback, rounded to the nearest lamport.'],
    ['$TTMM bought',ready?tokens(bought,decimals):missing,'Tokens received in confirmed buybacks.'],
    ['$TTMM burned',ready?tokens(burned,decimals):missing,'Tokens destroyed by W1 and W2.'],
    ['Burns',ready?burns:missing,'Number of finalized W1 and W2 burn transactions.'],
    ['Burn coverage',ready?percent(burned,bought):missing,'Both wallets’ burns divided by confirmed buybacks in token units. Unavailable without buys or if burns exceed buys.']
  ]
}
