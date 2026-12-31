import test from 'node:test'
import assert from 'node:assert/strict'
import {watchBuys} from '../docs/reactions.js'

const buy={kind:'Buyback',t:100,lamports:23,amount:'2',signature:'A'}
test('a lock never hides a buy, and overlapping snapshots never replay one',()=>{
  const check=watchBuys(98)
  const lock={...buy,kind:'Lock',signature:'L'}
  const other={...buy,signature:'B'}
  assert.equal(check([lock,buy,other]),true)
  assert.equal(check([]),false)
  assert.equal(check([other,buy]),false)
  assert.equal(check([lock,{...buy,signature:'C'}]),true)
})
test('a reaction needs a nonzero new buy for the current session',()=>{
  const check=watchBuys(100)
  for(const change of [{t:99},{kind:'Funding'},{kind:'Claim'},{amount:'0'},{lamports:0}]){
    assert.equal(check([{...buy,...change}]),false)
  }
  assert.equal(check([buy]),true)
})
