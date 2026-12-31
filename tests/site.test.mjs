import {test} from 'node:test'
import assert from 'node:assert/strict'
import {existsSync,readFileSync,readdirSync} from 'node:fs'
import {join} from 'node:path'
test('all local ES module dependencies and HTML assets exist in Pages',()=>{
  for(const name of readdirSync('docs').filter(x=>/\.(js|html)$/.test(x))){
    const content=readFileSync(join('docs',name),'utf8')
    for(const m of content.matchAll(/(?:from\s*|import\s*\(\s*|src=|href=|poster=)['"](\.\/[^'"?#]+)/g)){
      assert.ok(existsSync(join('docs',m[1])),name+' requires '+m[1])
    }
  }
})

test('the live desk is the only view and does not require a manual refresh',()=>{
  const html=readFileSync('docs/index.html','utf8')
  assert.doesNotMatch(html,/id="(?:refresh|portrait|terminal|mode|motion)"/)
  assert.match(html,/id="arcade"/)
  assert.match(html,/id="loop"/)
  assert.doesNotMatch(readFileSync('docs/desk.js','utf8'),/tt-desk-view/)
})

test('Transactions precedes Event log and one market UI persists before and after activation',()=>{
  const html=readFileSync('docs/index.html','utf8')
  assert.ok(html.indexOf('id="chain"')>0&&html.indexOf('id="chain"')<html.indexOf('id="events"'))
  assert.doesNotMatch(html,/id="standby"|id="chart" hidden|class="(?:key|legend)" hidden/)
  assert.match(html,/id="chart" role="img"/)
  assert.match(html,/id="copy" disabled/)
  assert.match(html,/id="pair" aria-disabled="true"/)
  assert.match(html,/\$TTMM · USD/)
  assert.doesNotMatch(readFileSync('docs/style.css','utf8'),/candles\.svg/)
})
