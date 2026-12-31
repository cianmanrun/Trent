import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {transactionStats,sol,tokens} from '../docs/stats.js'
import {metrics,bar} from '../docs/market.js'
const rows=stats=>Object.fromEntries(stats)
const blank={account:0,scanned:true,receipts:[],supply:'1000000000000000',decimals:6,mint:'valid'}
test('initial markup and JS select Transactions without flashing the Event log',()=>{
  const html=readFileSync('docs/index.html','utf8')
  assert.match(html,/aria-pressed="true"[^>]+id="chain"/)
  assert.match(html,/aria-pressed="false"[^>]+id="events"/)
  assert.match(html,/<div id="log" hidden>/)
  assert.match(html,/<div id="ledger">/)
  assert.match(readFileSync('docs/main.js','utf8'),/renderReceipts\(\);tab\(true\)/)
})
test('distinguish missing history and absent token from confirmed zeroes',()=>{
  const before=rows(transactionStats({...blank,mint:null}))
  assert.equal(before.Buybacks,'—')
  assert.equal(before['Reserve · SOL'],'0')
  const loading=rows(transactionStats({...blank,scanned:false}))
  assert.equal(loading['Fees claimed · SOL'],'—')
  assert.equal(loading['Supply locked'],'—')
  const empty=rows(transactionStats(blank))
  assert.equal(empty.Buybacks,0)
  assert.equal(empty['Avg. buy · SOL'],'—')
  assert.equal(empty['Supply locked'],'0%')
})
test('aggregate finalized debits and token units exactly, keeping claims apart from transfers',()=>{
  const receipts=[
    {kind:'Funding',lamports:200000000},
    {kind:'Claim',lamports:1},
    {kind:'Buyback',lamports:3,amount:'100000200000000'},
    {kind:'Buyback',lamports:6,amount:'10876543210000'},
    {kind:'Lock',lamports:0,amount:'10876543210000'}]
  const stats=rows(transactionStats({...blank,receipts}))
  assert.equal(stats['Deposits · SOL'],'0.2')
  assert.equal(stats['Fees claimed · SOL'],'0.000000001')
  assert.equal(stats['Buyback cost · SOL'],'0.000000009')
  assert.equal(stats['Avg. buy · SOL'],'0.000000005')
  assert.equal(stats.Buybacks,2)
  assert.equal(stats['$TT bought'],'110,876,743.21')
  assert.equal(stats['$TT locked'],'10,876,543.21')
  assert.equal(stats['100-year locks'],1)
  assert.equal(stats['Supply locked'],'1.0877%')
  assert.equal(rows(transactionStats({...blank,receipts,supply:'0'}))['Supply locked'],'—')
  assert.equal(tokens('18446744073709551615',6),'18,446,744,073,709.551615')
  assert.equal(tokens(1n,0),'1')
  assert.equal(sol(1),'0.000000001')
})
test('last alert ignores calm minutes and the hourly window excludes older spikes',()=>{
  const t=1798692780
  const moves=[[t-3660,100,160,99,160,3],[t-3600,100,107,99,107,4],[t-120,100,101,90,94,5],[t-60,100,101,99,101,2]].map(bar)
  const stats=rows(metrics(moves,t))
  assert.equal(stats['F-bombs'],2)
  assert.equal(stats['Active minutes'],3)
  assert.equal(stats['Last alert rage'],'60 / 100')
  assert.equal(stats['Peak rage'],'70 / 100')
  assert.equal(stats['Biggest rise'],'+7.00%')
  assert.equal(stats['Biggest drop'],'−6.00%')
  assert.equal(stats['Pump alerts'],1)
  assert.equal(stats['Dump alerts'],1)
  assert.equal(rows(metrics(moves.slice(-1),t))['Last alert rage'],'—')
  assert.equal(rows(metrics([],t))['F-bombs'],'—')
})
