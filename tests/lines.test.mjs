import {test} from 'node:test'
import assert from 'node:assert/strict'
import {bar,merge,compact,metrics} from '../docs/market.js'
const t=60*30000000
const row=(pct,i=0)=>[t+i*60,100,150,50,100+pct,1]
test('only a traded, closed minute at ±5% from open triggers, not an intraminute spike',()=>{
  for(const sign of [1,-1]){
    assert.equal(bar(row(sign*4.9999)).quote,'')
    assert.equal(bar(row(sign*5)).type,sign>0?'up':'down')
    assert.equal(merge([row(sign*5)],t+59).length,0)
    assert.equal(merge([row(sign*5)],t+60).length,1)
  }
  assert.equal(bar(row(0)).type,null)
  assert.equal(bar([...row(20).slice(0,5),0]),undefined)
})
test('96 distinct lines, 16 each per direction and intensity, stable at boundaries',()=>{
  const all=new Set()
  for(const sign of [1,-1]){
    for(const [threshold,upper] of [[5,7.9999],[8,9.9999],[10,49]]){
      const deck=new Set()
      for(let i=0;i<16;i++){
        const line=bar(row(sign*threshold,i)).quote
        assert.equal(line,bar(row(sign*upper,i)).quote)
        assert.ok(line.length<=55)
        deck.add(line)
        all.add(line)
      }
      assert.equal(deck.size,16)
    }
  }
  assert.equal(all.size,96)
})
test('nearby reactions do not repeat, and replay does not depend on which rows were loaded',()=>{
  const input=Array.from({length:130},(_,i)=>row(i%3===0?6:-9,i))
  const bars=merge([...input,...input].reverse(),t+130*60)
  assert.equal(bars.length,130)
  for(const [i,b] of bars.entries()){
    assert.equal(bar(compact(b)).quote,b.quote)
    assert.ok(!bars.slice(Math.max(0,i-11),i).some(c=>c.quote===b.quote))
  }
  assert.equal(metrics(bars,t+130*60)[0][1],60)
})
