import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
const config = JSON.parse(readFileSync(new URL('revision.json', import.meta.url)))
function decide(c) {
  const failures = []
  if (c.port !== 10000) failures.push('port')
  if (c.autoMigrate !== false) failures.push('startup migration')
  if (!c.schema || c.schema !== c.expectedSchema) failures.push('schema')
  if (c.privateDns !== true || c.tlsVerified !== true) failures.push('database path')
  if (c.readiness !== 200) failures.push('readiness')
  return failures
}
assert.deepEqual(decide(config), [])
for (const [key,value] of Object.entries({port:8000,autoMigrate:true,schema:'old',privateDns:false,tlsVerified:false,readiness:503})) {
  assert.equal(decide({...config,[key]:value}).length,1,key)
}
console.log('PASS: one synthetic candidate accepted and six regressions blocked')
