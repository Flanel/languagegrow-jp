import { test } from "node:test";
import assert from "node:assert/strict";
import {
  ALGORITHM_VERSION, createEmptyState, flattenItems, getItem, normalizeAnswer, gradeAnswer,
  buildPlan, initialCardState, nextCardState, makeStep, processStep, dueCards, summarize,
} from "../src/domain.js";

const t0 = new Date("2026-12-28T00:00:00Z");
const t1 = new Date("2026-12-29T00:00:00Z");
const item = {
  id:"ka", kind:"kana", ja:"か", reading:"か", romaji:"ka", meaning:"bunyi ka", explanation:"Aksara hiragana ka.",
  recognition:{prompt:"Bunyi aksara ini?",answer:"ka",distractors:["ga","ko","ke"],hint:"k..."},
  recall:{prompt:"Tulis hiragana untuk ka",answer:"か",accepted:["か"],hint:"Bukan が."},
};
const pack = {units:[{id:"unit-1",title:"Kana",items:[item]}]};
function active(state, steps, id="session-1") {
  return {...state,session:{id,steps,index:0,startedAt:t0.toISOString(),status:"active"}};
}
function introducedState() {
  return {
    ...createEmptyState(),
    cards: {"ka:recognition": initialCardState("ka","recognition",t0),"ka:recall":initialCardState("ka","recall",t0)},
  };
}

test("actual pinned FSRS-6 fixture: first Good yields expected interval", () => {
  assert.match(ALGORITHM_VERSION, /v5\.4\.2 using FSRS-6\.0/);
  const card = initialCardState("ka","recall",t0);
  assert.equal(card.dueAt,t1.toISOString());
  assert.equal(card.fullCardState.reps,0);
  assert.equal(card.schedulerConfig.weights.length,21);
  const reviewed = nextCardState(card,{itemId:"ka",skill:"recall",now:t1,rating:3});
  assert.equal(reviewed.dueAt,"2027-01-01T00:00:00.000Z");
  assert.equal(reviewed.fullCardState.reps,1);
  assert.equal(reviewed.rowVersion,1);
});

test("normalization preserves dakuten, kana script and long vowels", () => {
  assert.equal(normalizeAnswer(" ＫＡ "),"ka");
  assert.equal(normalizeAnswer("か\u3099"),"が");
  assert.equal(gradeAnswer(item,"recall","が").correct,false);
  assert.equal(gradeAnswer(item,"recall","カ").correct,false);
  assert.equal(gradeAnswer(item,"recall","か").correct,true);
  const word = {...item, recall:{answer:"コーヒー",accepted:[]}};
  assert.equal(gradeAnswer(word,"recall","ｺｰﾋｰ").correct,true);
  assert.equal(gradeAnswer(word,"recall","コヒー").correct,false);
  assert.equal(gradeAnswer(word,"recall","こーひー").correct,false);
});

test("starter queue uses learn + two practice steps", () => {
  const state = createEmptyState();
  assert.equal(flattenItems(pack).length,1);
  assert.equal(getItem(pack,"ka").unitId,"unit-1");
  const plan = buildPlan(pack,state,{now:t0,newCap:5});
  assert.deepEqual(plan.map(s=>s.phase),["learn","practice","practice"]);
  assert.equal(new Set(plan[1].choices).size,4);
  assert.ok(plan[1].choices.includes("ka"));
});

test("introduction, assisted and immediate practice never create FSRS review credit", () => {
  const steps = buildPlan(pack,createEmptyState(),{now:t0,newCap:5});
  let state = active(createEmptyState(),steps);
  const start = processStep(state,steps[0],{now:t0,requestId:"learn",pack});
  state = start.state;
  assert.equal(start.feedback.classification,"learn");
  assert.equal(Object.keys(state.cards).length,2);
  let result = processStep(state,steps[1],{answer:"ka",now:t0,requestId:"practice-1",pack});
  assert.equal(result.feedback.classification,"practice");
  result = processStep(result.state,steps[2],{answer:"か",usedHint:true,now:t0,requestId:"practice-2",pack});
  assert.equal(result.feedback.classification,"assisted");
  assert.equal(result.state.reviews.length,0);
  assert.equal(result.state.session.status,"complete");
  assert.equal(result.state.completedSessions,1);
  assert.equal(result.state.cards["ka:recall"].fullCardState.reps,0);
  const s = summarize(result.state,t0);
  assert.equal(s.coldTotal,0);
  assert.equal(s.practiceTotal,1);
  assert.equal(s.assistedTotal,1);
});

test("due queue selects one independently tested skill per item and overdue before new", () => {
  const state = introducedState();
  assert.equal(dueCards(state,t0).length,0);
  assert.equal(dueCards(state,t1).length,2);
  const steps=buildPlan(pack,state,{mode:"review",now:t1});
  assert.equal(steps.length,1);
  assert.equal(steps[0].phase,"review");
});

test("cold review atomically advances state and request UUID is idempotent", () => {
  const steps=buildPlan(pack,introducedState(),{mode:"review",now:t1});
  const state=active(introducedState(),steps);
  const result=processStep(state,steps[0],{answer:"ka",requestId:"cold1",pack,now:t1,rating:3});
  assert.equal(result.feedback.classification,"cold");
  assert.equal(result.feedback.correct,true);
  assert.equal(result.state.reviews.length,1);
  assert.equal(result.state.revision,1);
  assert.equal(result.state.cards[steps[0].cardKey].fullCardState.reps,1);
  const duplicate=processStep(result.state,steps[0],{answer:"ka",requestId:"cold1",pack,now:t1,rating:3});
  assert.equal(duplicate.state.reviews.length,1);
  assert.equal(duplicate.duplicate,true);
  assert.throws(()=>processStep(result.state,steps[0],{answer:"ga",requestId:"cold1",pack,now:t1}));
  assert.equal(state.reviews.length,0); // input was not mutated
});

test("wrong cold coerces rating to Again, assisted leaves due state unchanged", () => {
  const step=makeStep(item,"recall","review",0);
  let state=active(introducedState(),[step],"cold-wrong");
  let result=processStep(state,step,{answer:"が",rating:4,requestId:"wrong",pack,now:t1});
  assert.equal(result.feedback.correct,false);
  assert.equal(result.feedback.rating,1);
  assert.equal(result.state.reviews.length,1);
  assert.equal(summarize(result.state,t1).coldCorrect,0);
  assert.equal(summarize(result.state,t1).errors[0].coldCount,1);

  state=active(introducedState(),[step],"assisted");
  result=processStep(state,step,{answer:"か",usedHint:true,requestId:"assisted",pack,now:t1});
  assert.equal(result.feedback.classification,"assisted");
  assert.equal(result.state.reviews.length,0);
  assert.deepEqual(result.state.cards["ka:recall"],state.cards["ka:recall"]);
});

test("same-item second review in one session is only practice even if due", () => {
  const steps=[makeStep(item,"recognition","review",0),makeStep(item,"recall","review",1)];
  const state=active(introducedState(),steps);
  const first=processStep(state,steps[0],{answer:"ka",requestId:"first",pack,now:t1});
  const second=processStep(first.state,steps[1],{answer:"か",requestId:"second",pack,now:t1});
  assert.equal(second.feedback.classification,"practice");
  assert.equal(second.state.reviews.length,1);
});

test("daily plan adds one corrective retrieval for repeated non-due errors", () => {
  let state = introducedState();
  state.attempts = [
    {itemId:"ka",skill:"recall",correct:false,classification:"practice",errorTag:"kana"},
    {itemId:"ka",skill:"recall",correct:false,classification:"practice",errorTag:"kana"}
  ];
  const plan = buildPlan(pack,state,{mode:"daily",now:t0});
  assert.equal(plan.length,1);
  assert.equal(plan[0].reason,"error-bank");
  assert.equal(plan[0].phase,"practice");
  const due = buildPlan(pack,state,{mode:"daily",now:t1});
  assert.equal(due[0].phase,"review");
  assert.equal(due.some(step=>step.reason==="error-bank"),false);
});
