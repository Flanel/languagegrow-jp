import test from 'node:test'
import assert from 'node:assert/strict'
import {validateConfig} from '../src/sync.js'
import {createEmptyState,hasLocalProgress} from '../src/domain.js'
const url='https://project.supabase.co'
const jwt=role=>'eyJhbGciOiJIUzI1NiJ9.'+Buffer.from(JSON.stringify({role})).toString('base64url')+'.example'
test('only publishable and legacy anon keys are accepted; trim before validation',()=>{
 assert.deepEqual(validateConfig(' '+url+' ',' sb_publishable_example '),{url,key:'sb_publishable_example'})
 assert.deepEqual(validateConfig(url,jwt('anon')),{url,key:jwt('anon')})
 for(const key of [' sb_secret_example ',jwt('service_role'),jwt('authenticated'),'random',''])assert.throws(()=>validateConfig(url,key))
 for(const u of ['http://project.supabase.co','https://project.supabase.co/path','https://example.com','https://x:pass@project.supabase.co'])assert.throws(()=>validateConfig(u,'sb_publishable_example'))
})
test('new account imports checkpoint-only progress and saved preferences',()=>{
 assert.equal(hasLocalProgress(createEmptyState()),false)
 assert.equal(hasLocalProgress({...createEmptyState(),session:{id:'checkpoint'}}),true)
 assert.equal(hasLocalProgress({...createEmptyState(),revision:1}),true)
})
