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
