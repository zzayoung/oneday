(function(){'use strict';
const L=window.OneDayLite,{C,icon}=L,E=C.esc;
const enabled=()=>L.store.schemaHasTaskField('分配日期');
L.dayPlanningEnabled=enabled;

L.assignTaskDay=async function(id,date){
 const task=L.find(id);
 if(!task||C.terminal(task['任务状态']))throw Error('只能分配未完成的任务');
 if(date&&(!C.validDate(date)||date<C.localDay()))throw Error('分配日期不能早于今天');
 const end=C.day(task['计划截止时间']||task['计划开始时间']);
 if(date&&end>=C.localDay()&&!C.onDay(task,date))return L.saveTaskSchedule(id,{...C.movePlan(task,date),'分配日期':{date}},task,{keepStatus:true});
 return L.store.patch('tasks',id,{'分配日期':{date:date||null}},task,{guardFields:['任务状态']});
};
L.markDayProgress=async function(id,date=C.localDay()){
 const task=L.find(id);
 if(!task||C.terminal(task['任务状态']))throw Error('只能为未完成的任务记录推进');
 if(!C.validDate(date)||date>C.localDay())throw Error('推进日期不能在未来');
 const dates=C.progressDays(task);
 if(dates.includes(date))return task;
 const props={'推进日期':{text:[...dates,date].sort().join(',')}};
 if(task['任务状态']===C.STATUS[0])props['轻量进行中']={checkbox:true};
 return L.store.patch('tasks',id,props,task,{guardFields:['任务状态']});
};
L.openCompletionDay=function(id){
 const task=L.find(id);
 if(task?.['任务状态']!=='完成')return;
 const today=C.localDay(),date=C.completedDay(task)||today;
 L.dialog({title:'修改完成日期',body:'<label class="form-label">实际做完的那一天<input class="input" type="date" data-completion-day value="'+E(date)+'" max="'+today+'" required></label>',footer:'<button class="button primary" data-save-completion>保存</button>',onMount:d=>{
  d.on('[data-save-completion]','click',e=>L.run(async()=>{
   const value=d.q('[data-completion-day]').value;
   if(!C.validDate(value)||value>C.localDay())throw Error('请选择今天或更早的日期');
   await L.store.patch('tasks',id,{'实际完成日期':{date:value}},task,{guardFields:['任务状态','状态开始时间']});
   d.close();L.toast('已记到 '+value);
  },e.currentTarget));
 }});
};
L.openDayAssignment=function(id){
 if(!enabled())return L.openPlan(id);
 const task=L.find(id);
 if(!task||C.terminal(task['任务状态']))return;
 const today=C.localDay(),tomorrow=C.plusDays(today,1),assigned=C.assignedDay(task,today),field=(name,label,value,min='')=>'<label class="form-label">'+label+'<input class="input" type="date" data-field="'+name+'" value="'+E(C.day(value))+'"'+(min?' min="'+min+'"':'')+'></label>';
 L.dialog({title:'安排任务',body:'<div class="form-stack"><div class="day-quick-options"><button class="button" data-day-shortcut="'+today+'">今天</button><button class="button" data-day-shortcut="'+tomorrow+'">明天</button><button class="button" data-day-shortcut="">清除单日分配</button></div>'+field('day','选日期',assigned,today)+'<details><summary>截止日与推进区间</summary><div class="form-stack day-assignment-extra">'+field('deadline','截止日',task['最后期限'])+'<div class="form-two">'+field('from','推进开始日',task['推进开始日'])+field('to','推进结束日',task['推进结束日'])+'</div></div></details></div>',footer:'<button class="button" data-timed-assignment>安排具体时刻</button><button class="button primary" data-save-assignment>保存</button>',onMount:d=>{
  d.element.addEventListener('click',e=>{const short=e.target.closest('[data-day-shortcut]');if(short)L.run(async()=>{if(await L.assignTaskDay(id,short.dataset.dayShortcut))d.close();},short);});
  d.on('[data-save-assignment]','click',e=>L.run(async()=>{
   const read=name=>d.q('[data-field="'+name+'"]').value;
   const date=read('day'),deadline=read('deadline'),from=read('from'),to=read('to');
   if([date,deadline,from,to].some(v=>v&&!C.validDate(v))||date&&date<C.localDay())throw Error('请选择有效的日期，单日分配不能早于今天');
   if((from||to)&&(!from||!to||from>to))throw Error('请选择完整的推进区间，结束日不能早于开始日');
   const props={'分配日期':{date:date||null},'最后期限':{date:deadline||null},'推进开始日':{date:from||null},'推进结束日':{date:to||null}};
   const changes=C.diffProps(props,task);
   if(changes['分配日期']&&date&&C.day(task['计划截止时间']||task['计划开始时间'])>=today&&!C.onDay(task,date)){
    if(!await L.saveTaskSchedule(id,{...changes,...C.movePlan(task,date)},task,{keepStatus:true}))return;
   }else if(Object.keys(changes).length)await L.store.patch('tasks',id,changes,task,{guardFields:['任务状态']});
   d.close();
  },e.currentTarget));
  d.on('[data-timed-assignment]','click',async()=>{await d.close();L.openPlan(id,{date:assigned||today});});
 }});
};

L.openDayBoard=function(date,{scrollTop=0,focusId=''}={}){
 if(!enabled())return L.openDayTimeline(date);
 let unsubscribe,picking=false;
 const today=C.localDay();
 const d=L.dialog({title:date===today?'今天 · '+date:date,wide:true,
  body:'<div class="day-board-content" data-day-board><div class="day-board-toolbar"><button class="button primary" data-day-add autofocus aria-expanded="false">'+icon('search',15)+'<span>选已有待办</span></button><button class="button" data-day-new>'+icon('plus',15)+'新建到这天</button></div><section class="day-board-lane day-board-picker" data-day-picker hidden><input class="input" type="search" aria-label="搜索未完成任务" placeholder="搜索未完成任务" data-day-search><div class="day-board-results" data-day-results></div></section><div class="day-board-content" data-day-lanes></div></div>',
  footer:'<button class="button" data-day-events>'+icon('calendar',14)+'事件与天气</button><button class="button" data-day-clock>'+icon('clock',14)+'时间轴</button>',onMount:d=>{
   const body=d.q('.dialog-body'),picker=d.q('[data-day-picker]'),search=d.q('[data-day-search]'),add=d.q('[data-day-add]'),create=d.q('[data-day-new]'),results=d.q('[data-day-results]'),lanes=d.q('[data-day-lanes]');
   const button=(action,label,id)=>'<button class="button" data-day-action="'+action+'" data-id="'+E(id)+'">'+label+'</button>';
   const focusTask=id=>d.qa('[data-day-action="open"]').find(row=>row.dataset.id===id)?.focus();
   const filter=()=>{
    const query=search.value.trim().toLocaleLowerCase();let count=0;
    for(const row of results.querySelectorAll('[data-pick-title]')){row.hidden=!row.dataset.pickTitle.includes(query);if(!row.hidden)count++;}
    const empty=results.querySelector('[data-day-empty]');if(empty){empty.hidden=!!count;empty.textContent=query?'没有匹配的待办':'没有可选的待办';}
   };
   const paint=()=>{
    if(!body.isConnected)return;
    const now=C.localDay(),past=date<now,rows=L.sort(L.tasks()),planned=[],actual=[],available=[];
    create.hidden=past;add.querySelector('span').textContent=past?'补记推进':'选已有待办';
    const start=new Date(date+'T00:00:00').getTime(),end=new Date(C.plusDays(date,1)+'T00:00:00').getTime();
    const worked=C.workDays(L.store.data.notes).get(date),timed=new Set(C.summary(rows,L.store.data.logs,Date.now(),[start,end]).rows.map(row=>C.id(row.task)));
    for(const task of rows){
     const id=C.id(task),done=C.completedDay(task)===date,advanced=worked?.has(id)||timed.has(id)||C.progressDays(task).includes(date);
     if(done||advanced)actual.push({task,done});
     else if(C.dayLane(task,date,now))planned.push({task,done:false});
     else if(!C.terminal(task['任务状态'])&&picking){
      const first=C.day(task['计划开始时间']),last=C.day(task['计划截止时间']);
      const scheduled=(last||first)>=now?(first&&last&&first!==last?first+' ~ '+last:first||last):'';
      const assigned=C.assignedDay(task,now),previous=C.day(task['分配日期'])||last||first;
      const original=assigned&&scheduled&&assigned!==scheduled?assigned+' · 时段 '+scheduled:assigned||scheduled;
      const deadline=C.deadlineDay(task),from=C.day(task['推进开始日']),to=C.day(task['推进结束日']);
      const inWindow=from&&to&&from<=date&&to>=date,overdue=deadline&&deadline<now;
      available.push({task,original,rank:original?3:inWindow?0:overdue?1:2,hint:inWindow?'在推进区间内':overdue?'逾期 '+deadline:previous?'上次安排 '+previous:'未安排日期'});
     }
    }
    const card=({task,done},didWork)=>{
     const id=C.id(task),deadline=C.deadlineDay(task),open=!C.terminal(task['任务状态']);
     const status=done?'已完成':didWork?'已推进':'';
     const actions=done?button('completion','改日期',id):open?
      (date===now&&!didWork?button('progress','记录推进',id):'')+(date===now?button('done','完成',id):'')+(date===now?button('resume','接续',id):'')+(!past?button('reschedule','调整安排',id):''):'';
     return '<div class="day-board-card"><div class="day-board-card-title"><button class="day-board-name" data-day-action="open" data-id="'+E(id)+'">'+E(task['任务标题'])+'</button>'+(status?'<span class="day-board-state">'+status+'</span>':'')+
      (open&&deadline?'<small class="'+(deadline<now?'danger-text':'muted')+'">'+(deadline<now?'逾期 ':'截止 ')+E(deadline)+'</small>':'')+'</div>'+
      (actions?'<div class="day-board-card-actions">'+actions+'</div>':'')+'</div>';
    };
    const section=(label,group,empty,didWork)=>'<section class="day-board-lane" data-day-lane="'+(didWork?'actual':'planned')+'"><h3>'+label+' <span class="count">'+group.length+'</span></h3>'+
     (group.length?group.map(item=>card(item,didWork)).join(''):'<p class="hint">'+empty+'</p>')+'</section>';
    lanes.innerHTML=(past?'':section('安排在这天',planned,'还没有安排任务',false))+
     (date<=now||actual.length?section('这天做过',actual,'还没有推进或完成记录',true):'');
    picker.hidden=!picking;add.setAttribute('aria-expanded',String(picking));
    if(picking){
     results.innerHTML=available.sort((a,b)=>a.rank-b.rank).map(({task,original,hint})=>'<div class="day-board-card" data-pick-title="'+E(String(task['任务标题']||'').toLocaleLowerCase())+'"><div class="day-board-card-title"><strong>'+E(task['任务标题'])+'</strong><small class="muted">'+E(original?'原安排 '+original:hint)+'</small></div>'+
      '<div class="day-board-card-actions">'+button(past?'backfill':'assign',past?'补记推进':original?'移到这天':'加入这天',C.id(task))+'</div></div>').join('')+'<p class="hint" data-day-empty role="status"></p>';
     filter();
    }
   };
   search.addEventListener('input',filter);
   d.element.addEventListener('click',async e=>{
    const b=e.target.closest('[data-day-action]');if(!b)return;
    const {dayAction:action,id}=b.dataset;
    if(action==='open'){
     const position=body.scrollTop;
     await d.close();
     await L.openTask(id,{dayContext:{date,returnToDay:()=>L.openDayBoard(date,{scrollTop:position,focusId:id})}});
    }
    if(action==='resume')L.openResume(id);
    if(action==='completion')L.openCompletionDay(id);
    if(action==='reschedule')L.openDayAssignment(id);
    if(['assign','progress','backfill','done'].includes(action))L.run(async()=>{
     if(action==='assign'){
      const task=L.find(id),now=C.localDay(),timedEnd=C.day(task?.['计划截止时间']||task?.['计划开始时间']);
      if(!task||C.terminal(task['任务状态'])||date<now)throw Error('任务或日期已变化，请重新选择');
      const saved=timedEnd>=now&&!C.onDay(task,date)?
       await L.saveTaskSchedule(id,{...C.movePlan(task,date),'分配日期':{date}},task,{keepStatus:true,isActive:()=>d.element.isConnected}):
       await L.assignTaskDay(id,date);
      if(!saved)return;
      L.toast(b.textContent==='移到这天'?'已移到 '+date:'已加入 '+date);
     }
     if(action==='progress'||action==='backfill'){await L.markDayProgress(id,date);L.toast('已记录推进',{label:'补一句',run:()=>L.openResume(id)});}
     if(action==='done')await L.changeStatus(id,'完成');
     if(action==='assign'||action==='backfill'){picking=false;search.value='';}
     paint();focusTask(id);
    },b);
   });
   add.onclick=()=>{picking=!picking;paint();if(picking)search.focus({preventScroll:true});};
   create.onclick=()=>L.newTaskDialog({date,dayTask:true});
   d.on('[data-day-clock]','click',()=>L.openDayTimeline(date));
   d.on('[data-day-events]','click',()=>L.openDayEvents(date));
   L.refreshDayBoard=paint;unsubscribe=L.store.subscribe(paint);paint();
   if(focusId){focusTask(focusId);body.scrollTop=scrollTop;}
  },onClose:()=>{L.refreshDayBoard=null;unsubscribe?.();}});
 return d;
};
})();
