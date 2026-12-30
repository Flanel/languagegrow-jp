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

const practice=JSON.parse(readFileSync(new URL('../public/packs/practice-v1.json',import.meta.url),'utf8'))
test('complete 46 basic hiragana and 46 basic katakana, stable legacy keys, and per-skill explanations',()=>{
 const items=flattenItems(pack)
 assert.equal(items.filter(i=>i.id.startsWith('h-')).length,46)
 assert.equal(items.filter(i=>i.id.startsWith('k-')).length,46)
 assert.equal(items.find(i=>i.id==='h-a').recall.answer,'あ')
 assert.equal(items.find(i=>i.id==='greeting-morning').recall.answer,'おはよう')
 assert.equal(items.find(i=>i.id==='phrase-water-request').recognition.answer,'Tolong air putih')
 assert.equal(pack.units.length,20)
 assert.equal(items.length,142)
 for(const i of items)for(const skill of ['recognition','recall'])assert.ok(i[skill].rationale?.length>15,i.id)
})
test('practice modules have unique stable IDs, four distinct options and valid explained answer keys',()=>{
 assert.equal(practice.sets.length,13)
 assert.equal(practice.sets.reduce((n,s)=>n+s.questions.length,0),40)
 assert.equal(new Set(practice.sets.map(s=>s.id)).size,13)
 for(const s of practice.sets){
  assert.ok(['dialog','reading','grammar'].includes(s.type))
  assert.ok(s.context&&s.goal&&s.note&&s.questions.length)
  if(s.type!=='grammar')assert.ok(s.lines.length)
  for(const line of s.lines)assert.ok(line.speaker&&line.ja&&line.reading&&line.id)
  for(const q of s.questions){
   assert.ok(q.prompt&&q.explanation.length>20)
   assert.equal(new Set(q.options.map(normalizeAnswer)).size,4,q.prompt)
   assert.ok(Number.isInteger(q.correct)&&q.correct>=0&&q.correct<q.options.length)
  }
 }
})
