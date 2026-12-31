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
export function transactionStats({account,scanned,receipts,supply,decimals,mint}){
  const totals={Funding:0n,Claim:0n,Buyback:0n}
  let buys=0,locks=0,bought=0n,locked=0n
  for(const r of receipts){
    if(r.kind==='Buyback'){buys++;bought+=BigInt(r.amount)}
    if(r.kind==='Lock'){locks++;locked+=BigInt(r.amount)}
    if(Object.hasOwn(totals,r.kind))totals[r.kind]+=BigInt(r.lamports)
  }
  const ready=!!mint&&scanned
  const avg=buys?(totals.Buyback+BigInt(Math.floor(buys/2)))/BigInt(buys):null
  return [
    ['Reserve · SOL',account==null?missing:sol(account),'Current SOL balance of the reserve wallet.'],
    ['Deposits · SOL',scanned?sol(totals.Funding):missing,'Direct transfers to the reserve. The source of funds is not inferred.'],
    ['Fees claimed · SOL',scanned?sol(totals.Claim):missing,'Net SOL credited from Pump and PumpSwap claims by this wallet, excluding network fees.'],
    ['Buyback cost · SOL',ready?sol(totals.Buyback):missing,'Wallet debits for confirmed purchases. Excludes network fees and can include account rent.'],
    ['Buybacks',ready?buys:missing,'Number of finalized buyback transactions.'],
    ['Avg. buy · SOL',ready&&avg!==null?sol(avg):missing,'Average SOL debit per buyback, rounded to the nearest lamport.'],
    ['$TT bought',ready?tokens(bought,decimals):missing,'Tokens received in confirmed buybacks.'],
    ['$TT locked',ready?tokens(locked,decimals):missing,'Tokens in verified 100-year lock receipts.'],
    ['100-year locks',ready?locks:missing,'Number of verified 36,500-day lock transactions.'],
    ['Supply locked',ready?percent(locked,supply):missing,'Locked $TT divided by current onchain $TT supply.']
  ]
}
