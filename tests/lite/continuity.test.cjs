const test=require('node:test'),assert=require('node:assert/strict');
const P=require('../../src/lite/continuity.js'),C=require('../../src/lite/core.js'),D=require('../../src/lite/diagram-core.js'),R=require('../../src/lite/reports.js');
const now='2026-12-10',task=()=>({_id:'t',任务标题:'合作',任务状态:C.STATUS[0]});
function save(t,fields){
 const props=P.change(t,fields,now);
 for(const [k,v] of Object.entries(props))t[k]=C.value(v);
 return P.history(t).at(-1);
}
const graph=P.dependencies([],[]);
test('agent receipts require the target task and cannot grant acceptance',()=>{
 const t=task(),payload={taskId:'t',artifact:'build B',summary:'new',next:'test',阶段:'已验收'};
 assert.throws(()=>P.delivery(t,JSON.stringify({...payload,taskId:'other'})));
 const e=save(t,P.delivery(t,JSON.stringify(payload)));
 assert.equal(e.阶段,'待验收');assert.equal(e.验收版本,'');
});
test('waiting resurfaces on the review date and stops after a reply',()=>{
 const t=task(),last=save(t,{阶段:'等回复',相关方:'甲',再看日期:'2026-12-12'});
 assert.equal(P.group(t,last,now,graph),'等待中');
 assert.equal(P.group(t,last,'2026-12-12',graph),'今天跟进');
 assert.equal(P.group(t,save(t,{阶段:'我来做',下一步:'核实'}),'2026-12-12',graph),'可继续');
});
test('a new delivery never overwrites the accepted version',()=>{
 const t=task();save(t,{阶段:'已验收',最新交付:'a'});
 const b=save(t,{阶段:'待验收',最新交付:'b'});
 assert.equal(b.验收版本,'a');assert.equal(P.group(t,b,now,graph),'待验收');
 assert.match(P.handoff(t,P.history(t),[]),/验收版本 · a/);
 assert.throws(()=>save(t,{阶段:'已验收'}));
});
test('progress and outcome are counted once per day and no time is invented',()=>{
 const t=task();save(t,{阶段:'我来做',成果:'取得案例'});save(t,{阶段:'暂放',决定:'暂缓',重看条件:'人手就位'});
 const data={tasks:[t],notes:[],logs:[],links:[]},r=R.buildReport(data,R.periodRange('week',now),Date.parse(now+'T12:00:00Z'));
 assert.deepEqual(r.progress[0].days,[now]);assert.equal(r.uniqueMs,0);assert.equal(r.activeDays,1);
 assert.match(R.reportMarkdown(r),/取得案例/);assert.equal(r.outcomes.length,2);
 assert.equal(R.buildReport(data,R.periodRange('week','2026-11-10')).outcomes.length,0);
});
test('next week day assignment shows up in upcoming',()=>{
 const t={...task(),分配日期:'2026-12-14'};
 const r=R.buildReport({tasks:[t],notes:[],logs:[],links:[]},R.periodRange('week',now));
 assert.equal(r.upcoming.length,1);assert.match(R.reportMarkdown(r),/2026-12-14 · 合作/);
});
test('only marked task edges block and templates lose task and person references',()=>{
 const t=task(),b={...task(),_id:'b'},doc=D.create();
 const left=D.addNode(doc,{nodeKind:'task',taskId:'t'}),right=D.addNode(doc,{nodeKind:'task',taskId:'b'});
 left.people=['甲'];left.when=now;
 const edge=D.connect(doc,left.id,right.id);
 const check=()=>P.dependencies([t,b],[{便签内容:D.encode(doc)}]);
 assert.equal(check().blocked.size,0);edge.requires=true;
 assert.ok(check().blocked.has('b'));t.任务状态='完成';assert.ok(check().ready.has('b'));
 const clean=P.template(doc);assert.ok(clean.nodes.every(n=>!n.taskId&&!n.people&&!n.when));
 assert.ok(clean.edges.at(-1).requires);assert.equal(left.taskId,'t');
});
test('missed plans are distinct from deadlines and never rolled automatically',()=>{
 const t={...task(),计划截止时间:'2026-12-09T15:00:00Z'};
 assert.equal(C.deadlineDay(t),'');assert.equal(P.group(t,null,now,graph),'待重排');assert.equal(C.assignedDay(t,now),'');
});
test('worklogs and indexed effort share the daily projection',()=>{
 const t=task(),logs=[{任务ID:'t',状态:'进行中',开始时间:now+'T01:00Z',结束时间:now+'T02:00Z'}];
 const at=Date.parse(now+'T04:00Z');
 assert.deepEqual(C.summary([t],logs,at),C.summary([t],C.indexLogs(logs),at));
 assert.ok(C.workDays([{关联任务ID:'t',来源:'OneDay.Lite/worklog',创建时间:now+'T12:00:00'}]).get(now).has('t'));
});
