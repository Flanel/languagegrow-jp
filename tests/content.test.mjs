import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gradeAnswer,normalizeAnswer,flattenItems} from '../src/domain.js'
const pack=JSON.parse(readFileSync(new URL('../public/packs/starter-v1.json',import.meta.url),'utf8'))
test('starter pack has >=7 units and unique keys with correct choices',()=>{
 assert.ok(pack.units.length>=7)
 const items=flattenItems(pack)
 assert.equal(new Set(items.map(i=>i.id)).size,items.length)
 for(const item of items){
  assert.ok(item.ja&&item.explanation&&item.exampleJa&&item.exampleId,item.id)
  const opt=[item.recognition.answer,...item.recognition.distractors].map(normalizeAnswer)
  assert.equal(new Set(opt).size,4,item.id)
  assert.equal(gradeAnswer(item,'recognition',item.recognition.answer).correct,true)
  assert.equal(gradeAnswer(item,'recall',item.recall.answer).correct,true)
  for(const wrong of item.recognition.distractors)assert.equal(gradeAnswer(item,'recognition',wrong).correct,false,item.id)
 }
})
