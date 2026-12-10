(function(){'use strict';
const L=window.OneDayLite,{C,icon}=L,E=C.esc;
const enabled=()=>L.store.schemaHasTaskField('分配日期');
L.dayPlanningEnabled=enabled;

L.assignTaskDay=async function(id,date){
 const task=L.find(id);
 if(!task||C.terminal(task['任务状态']))throw Error('只能分配未完成的任务');
 if(date&&(!C.validDate(date)||date<C.localDay()))throw Error('分配日期不能早于今天');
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
  d.element.addEventListener('click',e=>{const short=e.target.closest('[data-day-shortcut]');if(short)L.run(async()=>{await L.assignTaskDay(id,short.dataset.dayShortcut);d.close();},short);});
  d.on('[data-save-assignment]','click',e=>L.run(async()=>{
   const read=name=>d.q('[data-field="'+name+'"]').value;
   const date=read('day'),deadline=read('deadline'),from=read('from'),to=read('to');
   if([date,deadline,from,to].some(v=>v&&!C.validDate(v))||date&&date<C.localDay())throw Error('请选择有效的日期，单日分配不能早于今天');
   if((from||to)&&(!from||!to||from>to))throw Error('请选择完整的推进区间，结束日不能早于开始日');
   const props={'分配日期':{date:date||null},'最后期限':{date:deadline||null},'推进开始日':{date:from||null},'推进结束日':{date:to||null}};
   const changes=C.diffProps(props,task);
   if(Object.keys(changes).length)await L.store.patch('tasks',id,changes,task,{guardFields:['任务状态']});
   d.close();
  },e.currentTarget));
  d.on('[data-timed-assignment]','click',async()=>{await d.close();L.openPlan(id,{date:assigned||today});});
 }});
};

L.openDayBoard=function(date){
 if(!enabled())return L.openDayTimeline(date);
 let unsubscribe,query='',picking=false;
 const today=C.localDay();
 const d=L.dialog({title:date===today?'今天 · '+date:date,wide:true,body:'<div class="day-board-content" data-day-board></div>',footer:'<button class="button" data-day-events>'+icon('calendar',14)+'事件与天气</button><button class="button" data-day-clock>'+icon('clock',14)+'时间轴</button>'+(date>=today?'<button class="button primary" data-day-add>'+icon('plus',14)+'加入任务</button>':''),onMount:d=>{
  const button=(action,label,id)=>'<button class="button" data-day-action="'+action+'" data-id="'+E(id)+'">'+label+'</button>';
  const paint=()=>{
   const root=d.q('[data-day-board]');if(!root?.isConnected)return;
   const now=C.localDay(),rows=L.sort(L.tasks()),groups={todo:[],doing:[],done:[]},available=[],visible=new Set(L.filtered().map(C.id));
   const start=new Date(date+'T00:00:00').getTime(),end=new Date(C.plusDays(date,1)+'T00:00:00').getTime(),timed=new Set(C.summary(rows,L.store.data.logs,Date.now(),[start,end]).rows.map(row=>C.id(row.task)));
   for(const task of rows){const lane=C.dayLane(task,date,now,timed.has(C.id(task)));if(lane){if(visible.has(C.id(task)))groups[lane].push(task);}else if(!C.terminal(task['任务状态']))available.push(task);}
   const card=(task,lane)=>{
    const id=C.id(task),deadline=C.deadlineDay(task),advanced=timed.has(id)||C.progressDays(task).includes(date),open=!C.terminal(task['任务状态']);
    return '<div class="day-board-card"><button class="day-board-name" data-day-action="open" data-id="'+E(id)+'">'+E(task['任务标题'])+'</button>'
     +(open&&deadline?'<small class="'+(deadline<now?'danger-text':'muted')+'">'+(deadline<now?'逾期 ':'截止 ')+E(deadline)+'</small>':'')
     +(advanced&&lane==='doing'?'<small>已推进</small>':'')+'<div class="day-board-card-actions">'
     +(lane==='done'?button('completion','改日期',id):lane==='pick'?button('assign','加入这天',id):open?
       (date===now&&!advanced?button('progress','今天推进了',id):'')+(date===now?button('done','完成',id):'')+(date>=now?button('reschedule','调整安排',id):''):'')+'</div></div>';
   };
   const sections=[['todo','待办'],['doing',date<now?'已推进':'进行中'],['done','已完成']];
   const inWindow=available.filter(t=>t['推进开始日']&&t['推进结束日']&&C.day(t['推进开始日'])<=date&&C.day(t['推进结束日'])>=date);
   root.innerHTML=sections.filter(([lane])=>date>=now||lane!=='todo').map(([lane,label])=>'<section class="day-board-lane"><h3>'+label+' <span class="count">'+groups[lane].length+'</span></h3>'+(groups[lane].map(t=>card(t,lane)).join('')||'<p class="hint">暂无</p>')+'</section>').join('')
    +(date>=now&&inWindow.length?'<section class="day-board-lane"><h3>可推进 <span class="count">'+inWindow.length+'</span></h3>'+inWindow.map(t=>card(t,'pick')).join('')+'</section>':'')
    +(date>=now&&picking?'<section class="day-board-lane day-board-picker"><div class="day-board-picker-heading"><h3>从未完成中选择</h3><button class="button" data-day-action="new">新建待办</button></div><input class="input" type="search" aria-label="搜索未完成任务" placeholder="搜索任务" data-day-search value="'+E(query)+'"><div data-day-results></div></section>':'');
   const results=root.querySelector('[data-day-results]');
   if(results)results.innerHTML=available.map(t=>{const title=String(t['任务标题']||'').toLocaleLowerCase();return '<div data-pick-title="'+E(title)+'"'+(title.includes(query)?'':' hidden')+'>'+card(t,'pick')+'</div>';}).join('')||'<p class="hint">没有可加入的任务</p>';
  };
  d.element.addEventListener('input',e=>{if(e.target.matches('[data-day-search]')){query=e.target.value.trim().toLocaleLowerCase();d.qa('[data-pick-title]').forEach(row=>row.hidden=!row.dataset.pickTitle.includes(query));}});
  d.element.addEventListener('click',async e=>{
   const b=e.target.closest('[data-day-action]');if(!b)return;
   const {dayAction:action,id}=b.dataset;
   if(action==='open'){await d.close();L.openTask(id);}
   if(action==='new')L.newTaskDialog({date});
   if(action==='completion')L.openCompletionDay(id);
   if(action==='reschedule')L.openDayAssignment(id);
   if(action==='assign'||action==='progress'||action==='done')L.run(async()=>{
    if(action==='assign')await L.assignTaskDay(id,date);
    if(action==='progress')await L.markDayProgress(id,date);
    if(action==='done')await L.changeStatus(id,'完成');
    paint();
   },b);
  });
  d.on('[data-day-add]','click',()=>{picking=!picking;paint();const search=d.q('[data-day-search]');if(search){search.scrollIntoView({block:'nearest'});search.focus({preventScroll:true});}});
  d.on('[data-day-clock]','click',async()=>{await d.close();L.openDayTimeline(date);});
  d.on('[data-day-events]','click',()=>L.openDayEvents(date));
  L.refreshDayBoard=paint;unsubscribe=L.store.subscribe(paint);paint();
 },onClose:()=>{L.refreshDayBoard=null;unsubscribe?.();}});
 return d;
};
})();
