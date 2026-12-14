const test = require('node:test');
const assert = require('node:assert/strict');
const C = require('../../src/lite/core.js');
const today='2026-12-14',waiting=JSON.stringify({at:'2026-12-19T09:00:00+08:00',waiting:true});
const step=(effort,more={})=>({下一步:JSON.stringify({text:'核对清单',nodeId:'n',effort}),...more});

test('next steps keep a real node reference, but require a written instruction',()=>{
 assert.deepEqual(C.nextStep(step('short')),{text:'核对清单',nodeId:'n',custom:false,effort:'short'});
 assert.equal(C.nextStep(step('unknown')).effort,'');
 for(const raw of ['{','null','{}','{"text":" "}'])assert.equal(C.nextStep({下一步:raw}),null);
});
test('suggestions respect visible plan order and never infer time from priority',()=>{
 const first=step('short'),second=step('short'),third=step('deep');
 const plan=[step('',{优先级:'高'}),first,second,third];
 assert.equal(C.suggestStep(plan,[step('short')],'short',today),first);
 assert.equal(C.suggestStep(plan,[],'deep',today),third);
 assert.equal(C.suggestStep(plan,[],'',today),null);
 assert.deepEqual(plan.slice(1),[first,second,third]);
});
test('suggestions cannot pull in a scheduled, waiting or finished task',()=>{
 const candidates=[{分配日期:'2026-12-15'},{计划开始时间:'2026-12-17T00:00:00Z'},
  {任务分配方式:'ongoing',持续分配日期:'2026-12-10,2026-12-15'},{回看安排:waiting},
  {任务状态:'完成'},{任务状态:'结束（未完成）'},{回收站:true}].map(fields=>step('short',fields));
 assert.equal(C.suggestStep([],candidates,'short',today),null);
 const available=step('short',{分配日期:'2026-12-10'});
 assert.equal(C.suggestStep([],candidates.concat(available),'short',today),available);
});
test('weekly review distinguishes missed plans, dormant and recently active work',()=>{
 const old={创建时间:'2026-12-01'},missed={...old,分配历史:'2026-12-09~2026-12-11'};
 assert.match(C.weeklyDecision(old,today),/一直未安排/);
 assert.match(C.weeklyDecision(missed,today),/12-11/);
 assert.match(C.weeklyDecision({...old,推进日期:'2026-12-07'},today),/未再推进/);
 for(const fields of [{推进日期:'2026-12-11'},{分配日期:today},{分配日期:'2026-12-15'},
  {计划开始时间:'2026-12-11',计划截止时间:'2026-12-16'},{任务状态:'完成'},{任务状态:'结束（未完成）'},
  {回看安排:waiting},{最后期限:today},{回收站:true}])assert.equal(C.weeklyDecision({...missed,...fields},today),'');
 assert.equal(C.weeklyDecision({创建时间:'2026-12-08'},today),'');
 const log={任务ID:'t',状态:'进行中',开始时间:'2026-12-11T22:00:00',结束时间:'2026-12-12T00:00:00'};
 const days=C.latestTimedDays([log,{...log,任务ID:'x',状态:'暂停'}],today);
 assert.equal(days.get('t'),'2026-12-11');
 assert.equal(days.has('x'),false);
 assert.equal(C.weeklyDecision(missed,today,days.get('t')),'');
});
