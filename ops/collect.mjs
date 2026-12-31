import {config,now,wallet,merge,compact,fetchMarket} from '../docs/market.js'
import {scan} from './solana.mjs'
import {readFile,writeFile} from 'node:fs/promises'
import {join} from 'node:path'
const root=process.argv[2]
if(!root)throw Error('Pass an oracle checkout')
const read=async f=>JSON.parse(await readFile(join(root,f),'utf8'))
const cfg=config(await read('config.json'))
const prior=await read('feed.json')
const fresh=prior.mint!==cfg.mint||prior.wallet!==wallet
const next=fresh?{version:1,mint:cfg.mint,wallet,receipts:[],bars:[]}:prior
let error=false
async function account(){
  try{
    const r=await scan(cfg.mint,next)
    if(!next.scannedAt||next.fees?.pumpFees!==r.fees?.pumpFees||next.fees?.swapFees!==r.fees?.swapFees||next.cursor!==r.cursor||next.balance!==r.balance||next.supply!==r.supply||next.pending||r.pending||now()-next.scannedAt>=3600)
      Object.assign(next,r,{scannedAt:now()})
    console.log('Reserve finalized at slot',r.slot,'receipts',r.receipts.length)
  }catch(e){console.error('Reserve read unavailable',e.message);error=true}
}
async function market(){
  if(!cfg.mint){console.log('Mint unassigned. Price collection idle.');return}
  try{
    const {pool,bars}=await fetchMarket(cfg,null,1000)
    const previous=next.pool===pool?next.bars:[]
    const merged=merge(previous.concat(bars.map(compact)))
    if(!merged.length)throw Error('No closed candles')
    next.bars=merged.slice(-1440).map(compact)
    next.pool=pool
    next.priceThrough=merged.at(-1).t
    console.log('Market',pool,'closed candles',next.bars.length)
  }catch(e){console.error('Market unavailable',e.message);error=true}
}
await Promise.all([account(),market()])
await writeFile(join(root,'feed.json'),JSON.stringify(next)+'\n')
if(error)process.exitCode=1
