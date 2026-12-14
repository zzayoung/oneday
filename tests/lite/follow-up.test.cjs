const test = require('node:test');
const assert = require('node:assert/strict');
const C = require('../../src/lite/core.js');

const mon='2026-12-14', thu='2026-12-10', fri='2026-12-11';
const change=(task,props)=>({...task,...Object.fromEntries(Object.entries(props).map(([key,prop])=>[key,Object.values(prop)[0]]))});

test('Monday recovers the two previous workdays without assigning anything',()=>{
 const start=C.recentStart(mon);
 assert.equal(start,thu);
 assert.equal(C.recentStart(mon,[{标记日期:fri,标记类型:'请假'}]),'2026-12-09');
 assert.equal(C.recentStart(mon,[],day=>day==='2026-12-12'?{kind:'workday'}:null),fri);
 const tasks=Array.from({length:15},(_,i)=>({
  分配历史:i<11?fri:'',
  推进日期:i<6?thu:i===11?'2026-12-07,2026-12-08,2026-12-09':''
 }));
 const rows=tasks.map(t=>C.recovery(t,mon,start));
 assert.deepEqual([0,1,2].map(i=>rows.filter(r=>r.group===i).length),[6,5,4]);
 assert.equal(rows[11].last,'2026-12-09');
 assert.ok(tasks.every(t=>!C.dayLane(t,mon,mon)));
 assert.equal(C.recovery({推进日期:'2026-12-13'},mon,start).group,0);
 assert.equal(C.recovery({分配历史:'2026-12-05~2026-12-16'},mon,start).group,1);
 assert.equal(C.recovery({},mon,start,fri).group,0);
});

test('daily counts include direct completion, deduplicate work and retain historical plans',()=>{
 for(const [date,total,acted,done] of [[thu,11,9,3],[fri,10,3,2]]){
  const rows=Array.from({length:total},(_,i)=>C.dayOutcome({
   分配历史:date,分配日期:mon,推进日期:i&&i<acted?date:'',
   任务状态:i<done?'完成':C.STATUS[0],实际完成日期:i<done?date:null
  },date,i===1));
  assert.deepEqual(['assigned','acted','done'].map(k=>rows.filter(row=>row[k]).length),[total,acted,done]);
  assert.equal(rows[0].worked,false);
  assert.ok(rows[0].acted);
 }
 const extra=C.dayOutcome({推进日期:fri},fri);
 assert.ok(extra.acted&&!extra.assigned);
 assert.deepEqual(C.dayOutcome({任务状态:C.STATUS[4],分配历史:fri},fri),{assigned:true,acted:false,worked:false,done:false});
});

test('edits move just the requested day and protect existing notes',()=>{
 const original={任务状态:C.STATUS[0],分配历史:thu};
 const task=change(original,C.editProgress(original,'',thu,' saved ',mon));
 const next=change(task,C.editProgress(task,'',mon,'new',mon));
 assert.throws(()=>C.editProgress(next,mon,thu,'',mon),/已有/);
 assert.throws(()=>C.editProgress(next,mon,'2026-12-15','',mon),/晚于/);
 const moved=change(next,C.editProgress(next,mon,fri,'revised',mon));
 assert.deepEqual(C.progressNotes(moved),{[thu]:'saved',[fri]:'revised'});
 assert.deepEqual(C.progressDays(moved),[thu,fri]);
 const undone=change(moved,C.editProgress(moved,fri,'','',mon));
 assert.deepEqual(C.progressDays(undone),[thu]);
 assert.deepEqual(C.progressNotes(undone),{[thu]:'saved'});
 assert.equal(undone.分配历史,thu);
 assert.equal(change(undone,C.editProgress(undone,thu,'','',mon)).轻量进行中,false);
 assert.throws(()=>C.editProgress({任务状态:'完成',实际完成日期:thu},'',fri,'',mon),/完成日/);
});

test('waiting never creates work or changes the deadline, completion and trash suppress reminders',()=>{
 const at='2026-12-15T09:00:00+08:00',time=Date.parse(at);
 const task={任务状态:C.STATUS[0],任务分配方式:'ongoing',持续分配日期:mon,最后期限:mon,
  回看安排:JSON.stringify({waiting:true,at,person:'小林',note:'附件'})};
 assert.equal(C.reviewOf(task,time-1).due,false);
 assert.equal(C.reviewOf(task,time).due,true);
 assert.equal(C.reviewOf(task,time+86400000).person,'小林');
 assert.equal(C.isTaskBacklog(task,mon),false);
 assert.equal(C.dayLane(task,mon,mon),'');
 assert.equal(C.dayLane({...task,推进日期:mon},mon,mon),'doing');
 assert.equal(C.deadlineDay(task),mon);
 assert.equal(C.wasAssigned(task,mon),true);
 assert.equal(C.dayOutcome(task,mon).acted,false);
 for(const extra of [{任务状态:'完成'},{任务状态:C.STATUS[4]},{回收站:true},{回看安排:'broken'}])
  assert.equal(C.reviewOf({...task,...extra}),null);
});
