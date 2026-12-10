const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const context = {module:{exports:{}}, Intl, Date};
vm.runInNewContext(fs.readFileSync('src/lite/calendar.js','utf8'),context);
const cal = context.module.exports;
test('2026 Spring Festival and national day arrangements',()=>{
 assert.equal(cal.holiday('2026-02-17').text,'春节');
 for(let d=1;d<=7;d++) assert.equal(cal.holiday(`2026-10-0${d}`).kind,'holiday');
 assert.equal(cal.holiday('2026-10-10').kind,'workday');
 assert.equal(cal.holiday('2027-10-01'),null);
});
test('2025 holiday, Qingming and HKO solar term dates',()=>{
 assert.equal(cal.holiday('2025-01-26').kind,'workday');
 assert.equal(cal.holiday('2025-04-04').text,'清明节');
 assert.equal(cal.solarTerm('2025-04-04'),'清明');
 assert.equal(cal.solarTerm('2026-04-05'),'清明');
 assert.equal(cal.solarTerm('2027-03-06'),'惊蛰');
 assert.equal(cal.solarTerm('2028-04-04'),'');
});
test('lunar conversion uses Chinese calendar and omits unavailable formatter',()=>{
 assert.equal(cal.lunar('2026-02-17'),'正月');
 assert.equal(cal.lunar('2026-02-18'),'初二');
 assert.equal(cal.lunar('2026-02-17',null),'');
 assert.equal(cal.lunar('2026-02-17',{resolvedOptions:()=>({calendar:'gregory'}),formatToParts:()=>[{type:'month',value:'2'},{type:'day',value:'17'}]}),'');
});
test('current week is the only enlarged row and absent outside displayed grid',()=>{
 const days=Array.from({length:35},(_,i)=>new Date(Date.UTC(2026,9,26+i)).toISOString().slice(0,10));
 const regular='minmax(68px,1fr)';
 assert.equal(cal.weekWeights(days,'2026-11-05'),[regular,'minmax(76px,1.14fr)',regular,regular,regular].join(' '));
 assert.equal(cal.weekWeights(days,'2027-01-01'),Array(5).fill(regular).join(' '));
});
test('calendar renders actual execution water and opens the selected day',()=>{
 const C=require('../../src/lite/core.js');
 const task={_id:'t','任务标题':'真实安排','任务状态':'完成','计划开始时间':'2025-10-28T09:00:00','计划截止时间':'2025-10-28T10:00:00'};
 const log={_id:'l','任务ID':'t','状态':'进行中','开始时间':'2025-10-28T09:00:00','结束时间':'2025-10-28T09:30:00'};
 const core={...C,localDay:()=> '2025-10-28'};
 const L={C:core,UI:{date:'2025-10-28'},store:{data:{logs:[log],cal:[]}},tasks:()=>[task],statusClass:()=> 'done',icon:()=>'<svg></svg>'};
 cal.install(L);const html=L.renderCalendar([task]);
 const day=html.match(/<div class="day[^\"]*current-week[^\"]*"[^>]*data-date="2025-10-28"[\s\S]*?(?=<div class="day marker-|<\/div><\/section>)/)[0];
 assert.match(day,/data-exec-ms="1800000"/);
 assert.match(day,/data-act="day"/);
 assert.match(day,/--water:6\.3%/);
 assert.match(day,/class="calendar-task-count"[^>]*>1 项<\/span>/);
 assert.match(day,/calendar-today-icon/);
});
test('compact official badges preserve readable holiday and makeup-workday meaning and full accessible names',()=>{
 const C=require('../../src/lite/core.js');
 const L={C:{...C,localDay:()=> '2026-10-10'},UI:{date:'2026-10-10'},store:{data:{logs:[],cal:[]}},tasks:()=>[],statusClass:()=>'',icon:()=>'<svg></svg>'};
 cal.install(L);const html=L.renderCalendar([]);
 const day=date=>html.match(new RegExp('<div class="day[^\\"]*"[^>]*data-date="'+date+'"[\\s\\S]*?(?=<div class="day marker-|</div></section>)'))[0];
 assert.match(day('2026-10-01'),/aria-label="2026-10-01，国庆节/);
 assert.match(day('2026-10-01'),/class="calendar-marker-compact">休<\/span>/);
 assert.match(day('2026-10-10'),/aria-label="2026-10-10，(?:本周 · )?调休上班/);
 assert.match(day('2026-10-10'),/class="calendar-marker-compact">班<\/span>/);
 assert.match(day('2026-10-10'),/calendar-today-icon/);
});

test('date board counts expire unattended allocations and keep actual task activity',()=>{
 const C=require('../../src/lite/core.js'),today='2026-12-10';
 const task={'任务状态':C.STATUS[0],'分配日期':'2026-12-09','最后期限':'2026-12-12','推进开始日':'2026-12-08','推进结束日':'2026-12-12'};
 assert.equal(C.dayLane(task,'2026-12-09',today),'');
 assert.equal(C.dayLane(task,'2026-12-09',today,true),'doing');
 assert.equal(C.dayLane(task,today,today),'');
 assert.equal(C.deadlineDay(task),'2026-12-12');
 const progress={...task,'推进日期':'2026-12-08,2026-12-10','轻量进行中':true};
 assert.equal(C.dayLane(progress,'2026-12-08',today),'doing');
 assert.equal(C.dayLane(progress,'2026-12-09',today),'');
 assert.equal(C.dayLane(progress,today,today),'doing');
 assert.equal(C.taskState(progress),'进行中');
 const done={'任务状态':'完成','实际完成日期':'2026-12-07','状态结束时间':'2026-12-10T12:00:00'};
 assert.equal(C.dayLane(done,'2026-12-07',today),'done');
 assert.equal(C.dayLane(done,today,today),'');
 assert.equal(C.dayLane({...done,'实际完成日期':null},today,today),'done');
});

test('every calendar day displays its task count including zero',()=>{
 const C=require('../../src/lite/core.js');
 const tasks=['完成项目规划','整理客户反馈','准备团队会议','第四个任务'].map((title,i)=>({_id:String(i),'任务标题':title,'任务状态':'完成','计划开始时间':'2025-10-28T09:00:00','计划截止时间':'2025-10-28T10:00:00'}));
 const L={C:{...C,localDay:()=> '2025-10-28'},UI:{date:'2025-10-28'},store:{data:{logs:[],cal:[]}},tasks:()=>tasks,statusClass:()=> 'done',icon:()=>'<svg></svg>'};
 cal.install(L);const html=L.renderCalendar(tasks);
 const day=html.match(/<div class="day[^\"]*current-week[^\"]*"[^>]*data-date="2025-10-28"[\s\S]*?(?=<div class="day marker-|<\/div><\/section>)/)[0];
 assert.match(day,/class="calendar-task-count"[^>]*>4 项<\/span>/);
 assert.doesNotMatch(day,/任务规划|第四个任务|cal-more/);
 assert.match(html,/class="calendar-task-count empty"[^>]*>0 项<\/span>/);
 assert.equal([...html.matchAll(/class="calendar-task-count/g)].length,C.monthDays(L.UI.date).length);
});

test('month cells expose event names and overflow counts with decorative mixed precipitation',()=>{
 const C=require('../../src/lite/core.js'),date='2026-12-10';
 const events=['小林生日','纪念日 <3','家庭聚餐'].map(title=>({'标记标题':title}));
 const L={C:{...C,localDay:()=>date},UI:{date},store:{data:{logs:[],cal:[]}},tasks:()=>[],icon:()=>'<svg></svg>',
  userDayEvents:day=>day===date?events:[],dayWeather:day=>day===date?{label:'雨雪'}:undefined};
 cal.install(L);
 const html=L.renderCalendar([]);
 assert.match(html,/aria-label="2026-12-10，[^"]*雨雪 · 小林生日、纪念日 &lt;3、家庭聚餐/);
 assert.match(html,/<span class="calendar-event-mark" title="小林生日">小林生日<\/span>/);
 assert.match(html,/<span class="calendar-event-mark" title="纪念日 &lt;3">纪念日 &lt;3<\/span>/);
 assert.doesNotMatch(html,/class="calendar-event-mark" title="家庭聚餐"/);
 assert.match(html,/<span class="calendar-more-desktop">\+1<\/span><span class="calendar-more-mobile">\+2<\/span>/);
 assert.match(html,/<div class="calendar-weather" aria-hidden="true">/);
 assert.equal([...html.matchAll(/class="calendar-particle rain"/g)].length,4);
 assert.equal([...html.matchAll(/class="calendar-particle snow"/g)].length,4);
 assert.doesNotMatch(html,/calendar-weather-mark/);
});
