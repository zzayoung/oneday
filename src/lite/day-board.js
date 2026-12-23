(function(){'use strict';
const L=window.OneDayLite,{C,icon}=L,E=C.esc;
const enabled=()=>L.store.schemaHasTaskField('分配日期');
L.dayPlanningEnabled=enabled;

L.taskAssignedDate=function(task,today=C.localDay()){
 const assigned=C.assignedDay(task,today),start=C.day(task['计划开始时间']),end=C.day(task['计划截止时间']);
 return assigned||((end||start)>=today?(start||end):'');
};
function assignmentProps(task,date,replaceLegacy,mode=C.taskDayMode(task)){
 const props={'分配日期':{date:date||null}};
 if(mode==='ongoing'){
  const dates=date?[...new Set([...C.activeAssignedDays(task),date])].sort():[];
  props['持续分配日期']={text:dates.join(',')};
  props['分配日期']={date:dates.find(day=>day>=C.localDay())||null};
 }
 if(mode)props['任务分配方式']={text:mode};
 const start=C.day(task['计划开始时间']),end=C.day(task['计划截止时间']),previous=C.day(task['分配日期']);
 if(L.store.schemaHasTaskField('分配历史')){
  const history=new Set(String(task['分配历史']||'').split(',').filter(Boolean));
  for(const value of [previous,date])if(value)history.add(value);
  if(start&&end&&start!==end)history.add(start+'~'+end);else if(start||end)history.add(start||end);
  props['分配历史']={text:[...history].sort().join(',')};
 }
 if(replaceLegacy&&(end||start)>=C.localDay()){
  if(start)props['计划开始时间']={date:null};
  if(end)props['计划截止时间']={date:null};
 }
 return props;
}
const hasDayMode=()=>L.store.schemaHasTaskField('任务分配方式');
L.chooseTaskDayMode=function(date,title,area){
 if(!date||!hasDayMode())return Promise.resolve({dayMode:'single',area});
 return new Promise(resolve=>{
  L.dialog({title:'这项任务怎么安排？',body:'<div class="form-stack"><p class="day-mode-title"><strong>'+E(title)+'</strong><span>'+E(date)+'</span></p>'+L.taskAreaField(area)+'<div class="day-mode-choices"><button type="button" class="button" data-day-mode="single"><strong>当日完成</strong><span>安排到这一天，期望当天做完。</span></button><button type="button" class="button" data-day-mode="ongoing"><strong>持续多天</strong><span>保留在待办里，之后还能加入其他日期。</span></button></div></div>',
   footer:'<button class="button" data-day-mode-cancel>取消</button>',onClose:()=>resolve(null),onMount:d=>{
    d.qa('[data-day-mode]').forEach(button=>button.addEventListener('click',async()=>{const choice={dayMode:button.dataset.dayMode,area:d.q('[data-task-area]')?.value};await d.close(true);resolve(choice);}));
    d.on('[data-day-mode-cancel]','click',()=>d.close());
   }});
 });
};
L.assignTaskDay=async function(id,date,{replaceLegacy=false,moveTimed=false,area,extra={}}={}){
 const task=L.find(id);
 if(!task||C.terminal(task['任务状态']))throw Error('只能分配未完成的任务');
 if(date&&(!C.validDate(date)||date<C.localDay()))throw Error('分配日期不能早于今天');
 if(!enabled())return date?L.saveTaskSchedule(id,C.movePlan(task,date),task,{keepStatus:true}):null;
 let mode=C.taskDayMode(task);
 if(!mode&&date&&hasDayMode()){
  mode='single';
 }
 const props={...assignmentProps(task,date,replaceLegacy,mode),...extra};
 if(date===C.localDay()&&task['回看安排'])props['回看安排']={text:''};
 if(area!==undefined&&L.store.schemaHasTaskField('任务归属')&&area!==(task['任务归属']||'')){
  props['任务归属']={text:L.taskAreas.includes(area)?area:''};
  if(L.taskAreas.includes(area))L.save?.('lastTaskArea',area);
 }
 const timedEnd=C.day(task['计划截止时间']||task['计划开始时间']);
 if(moveTimed&&mode!=='ongoing'&&timedEnd>=C.localDay()&&!C.onDay(task,date))
  return L.saveTaskSchedule(id,{...C.movePlan(task,date),...props},task,{keepStatus:true});
 const changes=C.diffProps(props,task);
 return Object.keys(changes).length?L.store.patch('tasks',id,changes,task,{guardFields:['任务状态']}):task;
};
L.setTaskDayMode=async function(id,mode){
 const task=L.find(id),today=C.localDay();
 if(!task||C.taskDayMode(task)===mode)return task;
 const dates=C.activeAssignedDays(task),date=dates.find(day=>day>=today)||'';
 const props=assignmentProps(task,date,false,mode);
 if(mode==='single'&&task['持续分配日期'])props['持续分配日期']={text:''};
 if(props['分配历史']){
  const history=new Set([...props['分配历史'].text.split(',').filter(Boolean),...dates]);
  props['分配历史'].text=[...history].sort().join(',');
 }
 return L.store.patch('tasks',id,C.diffProps(props,task),task,{guardFields:['任务状态']});
};
L.taskDayModeBadge=function(task){
 const mode=C.taskDayMode(task);
 return mode?'<span class="day-mode-badge '+mode+'">'+icon(mode==='ongoing'?'layers':'calendar',13)+(mode==='ongoing'?'持续多天':'当日完成')+'</span>':'';
};
L.markDayProgress=async function(id,date=C.localDay()){
 const task=L.find(id);
 if(!task)throw Error('任务不存在');
 if(C.progressDays(task).includes(date))return task;
 const props=C.editProgress(task,'',date);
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
 L.dialog({title:'安排任务',body:'<div class="form-stack"><div class="day-quick-options"><button class="button" data-day-shortcut="'+today+'">今天</button><button class="button" data-day-shortcut="'+tomorrow+'">明天</button><button class="button" data-day-shortcut="">清除单日分配</button></div>'+field('day','选日期',assigned,today)+L.taskAreaField(task['任务归属'])+'<details><summary>截止日与推进区间</summary><div class="form-stack day-assignment-extra">'+field('deadline','截止日',task['最后期限'])+'<div class="form-two">'+field('from','推进开始日',task['推进开始日'])+field('to','推进结束日',task['推进结束日'])+'</div></div></details></div>',footer:'<button class="button primary" data-save-assignment>保存</button>',onMount:d=>{
  d.element.addEventListener('click',e=>{const short=e.target.closest('[data-day-shortcut]');if(short)L.run(async()=>{if(await L.assignTaskDay(id,short.dataset.dayShortcut,{area:d.q('[data-task-area]')?.value}))d.close();},short);});
  d.on('[data-save-assignment]','click',e=>L.run(async()=>{
   const read=name=>d.q('[data-field="'+name+'"]').value;
   const date=read('day'),deadline=read('deadline'),from=read('from'),to=read('to');
   if([date,deadline,from,to].some(v=>v&&!C.validDate(v))||date&&date<C.localDay())throw Error('请选择有效的日期，单日分配不能早于今天');
   if((from||to)&&(!from||!to||from>to))throw Error('请选择完整的推进区间，结束日不能早于开始日');
   if(await L.assignTaskDay(id,date,{area:d.q('[data-task-area]')?.value,extra:{'最后期限':{date:deadline||null},'推进开始日':{date:from||null},'推进结束日':{date:to||null}}}))d.close();
  },e.currentTarget));
 }});
};

L.openDayBoard=function(date,{scrollTop=0,resultsTop=0,focusId='',priority='',query='',area='',pane=date<=C.localDay()?1:0}={}){
 const dayPlanning=enabled();
 let unsubscribe,cancelDrag,swipe;
 const today=C.localDay();
 const d=L.dialog({title:date===today?'今天 · '+date:date,wide:true,
  body:'<div class="day-board-content" data-day-board>'+(L.store.schemaHasTaskField('任务归属')?'<div class="day-priority-tabs task-area-tabs" data-day-area-tabs role="group" aria-label="任务归属筛选">'+['',...L.taskAreas].map(value=>'<button type="button" data-day-area="'+value+'" aria-pressed="'+(area===value)+'">'+(value||'全部任务')+'</button>').join('')+'</div>':'')+'<div class="day-board-toolbar" data-day-drop><span data-day-drop-label>'+icon('calendar',17)+'拖到这里，安排到这天</span><button class="text-button" data-act="reviews" data-day-review-count hidden></button><button class="text-button request-entry" data-act="request">记需求</button><button class="button" data-day-new>'+icon('plus',15)+'新建到这天</button></div><div class="day-board-columns" data-day-pane="'+pane+'"><section class="day-board-lane day-board-picker" data-day-picker><h3><span data-pick-heading>待办任务</span> <span class="count" data-day-backlog-count></span><button class="text-button day-order-toggle" data-act="reviews">回看与等待</button></h3><div class="day-priority-tabs" role="group" aria-label="待办优先级筛选">'+['',...L.taskPriorities].map(value=>'<button type="button" data-day-priority="'+value+'" aria-pressed="'+(priority===value)+'">'+(value||'全部')+' <span class="day-filter-count"></span></button>').join('')+'</div><input class="input" type="search" aria-label="搜索未完成任务" placeholder="搜索任务" data-day-search><div class="day-board-results" data-day-results tabindex="0" aria-label="待办任务列表"></div></section><div class="day-board-content" data-day-lanes></div></div></div>',
  footer:'<div class="day-pane-switch" role="group" aria-label="每日视图"><button type="button" data-day-view="0">待办 <span data-day-pane-backlog></span></button><button type="button" data-day-view="1">当天 <span data-day-pane-count></span></button></div>',onMount:d=>{
   d.root.classList.add('day-board-dialog');
   d.q('.dialog-header h2').insertAdjacentHTML('beforebegin','<div class="day-board-date-nav"><button type="button" class="icon-button small" data-day-shift="-1" aria-label="前一天" title="前一天">'+icon('chevronLeft',15)+'</button><button type="button" class="icon-button small" data-day-shift="1" aria-label="后一天" title="后一天">'+icon('chevronRight',15)+'</button><button type="button" class="text-button" data-day-jump-today hidden>今天</button></div>');
   d.q('.modal-close').insertAdjacentHTML('beforebegin','<button type="button" class="text-button day-events-button" data-day-events>'+icon('calendar',16)+'特殊事件</button>');
   const body=d.q('.dialog-body'),board=d.q('[data-day-board]'),search=d.q('[data-day-search]'),drop=d.q('[data-day-drop]'),dropLabel=d.q('[data-day-drop-label]'),create=d.q('[data-day-new]'),results=d.q('[data-day-results]'),lanes=d.q('[data-day-lanes]');
   let orderKey='day-order.'+date;
   let effort='',expanded=false,detailId='';
   let drag=null,skipClick=false,reordering=false,plannedIds=[],visiblePlannedIds=[];
   search.value=query;
   cancelDrag=()=>{
    if(!drag)return;
    drag.ghost?.remove();drag.target?.classList.remove('day-sort-target');drag=null;board.classList.remove('day-dragging','day-drop-active');
   };
   const deleteButton=id=>'<button type="button" class="icon-button day-delete" data-day-action="delete" data-id="'+E(id)+'" aria-label="删除任务" title="删除任务">'+icon('trash',16)+'</button>';
   const button=(action,label,id)=>'<button class="button" data-day-action="'+action+'" data-id="'+E(id)+'">'+label+'</button>';
   const priorityBadge=task=>{
    const priority=task['优先级']==='紧急'?'高':task['优先级'];
    return L.taskPriorities.includes(priority)?'<span class="day-priority-badge" data-priority-level="'+priority+'">'+priority+'优先</span>':'';
   };
   const focusTask=id=>d.qa('[data-day-action="open"]').find(row=>row.dataset.id===id)?.focus();
   const priorityTabs=d.qa('[data-day-priority]');
   const picker=d.q('[data-day-picker]');
   const columns=d.q('[data-day-pane]'),views=d.qa('[data-day-view]'),mobile=window.matchMedia('(max-width:640px)');
   const scrollPositions=[resultsTop,0],scrollers=[results,lanes];
   let swipePrepared=false;
   const switchPane=index=>{
    pane=index;columns.dataset.dayPane=index;
    scrollers[index].scrollTop=scrollPositions[index];
    views.forEach(view=>view.setAttribute('aria-pressed',String(Number(view.dataset.dayView)===index)));
   };
   switchPane(pane);
   swipe=L.createSwipeTabs(columns,{
    getIndex:()=>pane,getCount:()=>2,swipeFromButtons:true,commit:switchPane,
    canStart:event=>{
     if(!mobile.matches||event.pointerType==='mouse'||event.target.closest('[data-day-handle],[data-day-sort-handle]'))return false;
     scrollPositions[pane]=scrollers[pane].scrollTop;
    },
    preview:index=>{
     swipePrepared=true;scrollers[pane].scrollTop=scrollPositions[pane];
     const panel=(index===0?picker:lanes).cloneNode(true);
     requestAnimationFrame(()=>{(index===0?panel.querySelector('[data-day-results]'):panel).scrollTop=scrollPositions[index];});
     return panel;
    },
    onEnd:changed=>{if(swipePrepared&&!changed)scrollers[pane].scrollTop=scrollPositions[pane];swipePrepared=false;}
   });
   views.forEach(view=>view.addEventListener('click',()=>{
    const index=Number(view.dataset.dayView);if(index===pane||swipe.active)return;
    scrollPositions[pane]=scrollers[pane].scrollTop;swipe.go(index);
   }));
   const filter=()=>{
    const query=search.value.trim().toLocaleLowerCase(),counts={'':0,'高':0,'中':0,'低':0};
    let count=0;
    for(const row of results.querySelectorAll('[data-pick-title]')){
     const level=row.dataset.pickPriority,match=row.dataset.pickTitle.includes(query);
     if(match){counts['']++;if(level in counts&&level)counts[level]++;}
     row.hidden=!match||!!priority&&level!==priority;
     if(!row.hidden)count++;
    }
    for(const group of results.querySelectorAll('[data-pick-group]')){
     const total=group.querySelectorAll('[data-pick-title]:not([hidden])').length;
     group.hidden=!total;group.querySelector('.count').textContent=total;
    }
    for(const tab of priorityTabs)tab.firstElementChild.textContent=counts[tab.dataset.dayPriority];
    d.q('[data-day-backlog-count]').textContent=count;d.q('[data-day-pane-backlog]').textContent=count;
    const empty=results.querySelector('[data-day-empty]');if(empty){empty.hidden=!!count;empty.textContent=query?'没有匹配的待办':'没有可选的待办';}
   };
   const paint=()=>{
    if(!body.isConnected)return;
    const listPosition=results.scrollTop;
    const now=C.localDay(),past=date<now,isToday=date===now,rows=L.sort(L.tasks()),planned=[],actual=[],available=[];
    orderKey='day-order.'+date;
    d.q('.dialog-header h2').textContent=isToday?'今天 · '+date:date;
    const jumpToday=d.q('[data-day-jump-today]');if(jumpToday)jumpToday.hidden=isToday;
    d.createRecord=date>=now?()=>L.newTaskDialog({date,dayTask:true,area}):null;
    d.q('[data-pick-heading]').textContent=past?'补记行动':'待办任务';
    create.hidden=past;dropLabel.hidden=past;drop.hidden=past;
    const start=new Date(date+'T00:00:00').getTime(),end=new Date(C.plusDays(date,1)+'T00:00:00').getTime();
    const timed=new Set(C.summary(rows,L.store.data.logs,Date.now(),[start,end]).rows.map(row=>C.id(row.task)));
    const recent=C.recentStart(now,L.store.data.cal,L.calendarMeta.holiday),lastTimed=C.latestTimedDays(L.store.data.logs,now);
    for(const task of rows){
     const id=C.id(task),{done,worked}=C.dayOutcome(task,date,timed.has(id)),open=!C.terminal(task['任务状态']);
     const review=C.reviewOf(task),matches=!area||task['任务归属']===area,info=C.recovery(task,now,recent,lastTimed.get(id));
     const scheduled=C.activeAssignedDays(task).includes(date)||C.onDay(task,date);
     const inPlan=!past&&open&&scheduled&&!(isToday&&review);
     if(inPlan)planned.push({task,worked,info});
     if(matches&&(done||worked)&&!inPlan)actual.push({task,done,worked,info});
     if(!matches)continue;
     if(past){
      if(done||worked||C.completedDay(task)&&C.completedDay(task)<date)continue;
      available.push({task,hint:C.wasAssigned(task,date)?'这天曾安排':'未安排在这天',group:C.wasAssigned(task,date)?0:1});
      continue;
     }
     if(!C.isTaskBacklog(task,now))continue;
     const ongoing=C.taskDayMode(task)==='ongoing';
     if(inPlan&&!ongoing)continue;
     const otherDays=C.activeAssignedDays(task).filter(day=>day>=now&&day!==date);
     const first=C.day(task['计划开始时间']),last=C.day(task['计划截止时间']);
     const original=otherDays.join('、')||((last||first)>=now?(first&&last&&first!==last?first+' ~ '+last:first||last):'');
     const hint=inPlan?'已在这天':original?(ongoing?'已安排 ':'原安排 ')+original:info.assigned&&info.assigned>info.last?'上次安排 '+info.assigned:'';
     available.push({task,original,hint,ongoing,already:inPlan,group:info.group,last:info.last});
    }
    available.sort((a,b)=>a.group-b.group||(b.last||'').localeCompare(a.last||''));
    const groups=past?['这天曾安排','其他任务']:['最近推进','曾安排，近期未见行动','其余待办'];
    const orderRow=L.store.data.sets.find(row=>row['设置项']===orderKey);
    let savedOrder=[];
    try{const ids=JSON.parse(orderRow?.['设置值']||'[]');if(Array.isArray(ids))savedOrder=ids.filter(id=>typeof id==='string');}catch{}
    const ranks=new Map(savedOrder.map((id,index)=>[id,index]));
    planned.sort((a,b)=>(ranks.get(C.id(a.task))??Infinity)-(ranks.get(C.id(b.task))??Infinity));
    plannedIds=planned.map(({task})=>C.id(task));
    const visiblePlanned=area?planned.filter(({task})=>task['任务归属']===area):planned;
    visiblePlannedIds=visiblePlanned.map(({task})=>C.id(task));
    const outlineSnippet=task=>{
     const s=window.OneDayOutline?.snippet?.(task['任务详情'],task['任务标题']);
     return s?'<small class="last-step">'+E(s)+'</small>':'';
    };
    const card=({task,done,worked,info},didWork,index)=>{
     const id=C.id(task),deadline=C.deadlineDay(task),open=!C.terminal(task['任务状态']),review=C.reviewOf(task);
     const recorded=C.progressDays(task).includes(date),focus=isToday&&!didWork&&index===0;
     const status=done?'已完成':worked?'已推进':'';
     const sorting=reordering&&!didWork&&visiblePlannedIds.length>1;
     const rankButtons=sorting?'<button class="button" type="button" data-day-rank="up" aria-label="上移 '+E(task['任务标题'])+'"'+(index===0?' disabled':'')+'>↑</button><button class="button" type="button" data-day-rank="down" aria-label="下移 '+E(task['任务标题'])+'"'+(index===visiblePlannedIds.length-1?' disabled':'')+'>↓</button>':'';
     let actions='';
     if(done)actions+=button('completion','改完成日',id);
     else if(open){
      if(isToday)actions+=recorded?button('edit-progress','补一句',id):button('progress','推进了',id);
      if(date<=now)actions+=button('done',past?'当天完成':'完成',id);
     }
     actions=sorting?rankButtons:actions+deleteButton(id);
     const last=didWork?(recorded?date:''):info.last;
     const snippet=outlineSnippet(task);
     return '<div class="day-board-card'+(focus?' focus-now':'')+'"'+(!didWork?' data-day-planned="'+E(id)+'"':'')+'>'+
      (sorting?'<span class="day-drag-handle icon-button" data-day-sort-handle aria-hidden="true">'+icon('grip',18)+'</span>':'')+
      '<div class="day-board-card-title">'+
       '<button class="day-board-name" data-day-action="open" data-id="'+E(id)+'">'+E(task['任务标题'])+'</button>'+
      (status?'<span class="day-board-state">'+status+'</span>':'')+
      (open&&deadline?'<small class="'+(deadline<=now?'danger-text':'muted')+'">截止 '+E(deadline.slice(5))+'</small>':'')+
      (review?'<small>'+E(L.reviewLabel(review))+'</small>':'')+
      (snippet||(last&&(last!==date||C.progressNotes(task)[last])?L.lastStep(task,last):''))+
      '</div>'+
      (actions?'<div class="day-board-card-actions">'+actions+'</div>':'')+'</div>';
    };
    const section=(label,group,empty,didWork)=>'<section class="day-board-lane" data-day-lane="'+(didWork?'actual':'planned')+'"><h3>'+label+' <span class="count">'+group.length+'</span>'+(!didWork&&(group.length>1||reordering)?'<button type="button" class="text-button day-order-toggle" data-day-order-toggle aria-pressed="'+reordering+'">'+(reordering?'完成排序':'排序')+'</button>':'')+'</h3>'+
     (group.length?group.map((item,index)=>card(item,didWork,index)).join(''):empty)+'</section>';
    d.q('[data-day-pane-count]').textContent=visiblePlanned.length+actual.length;
    const lanePosition=lanes.scrollTop;
    const groupButtons=groups.map((label,i)=>{
     const count=available.filter(x=>x.group===i).length;
     return count?'<button class="button" data-jump="'+i+'">'+label+' <b>'+count+'</b></button>':'';
    }).join('');
    const empty='<p class="hint">'+(!groupButtons?'还没有可选的任务。':isToday?'今天还没安排，选一件接着做。':'从待办里选任务，或拖到这里。')+'</p><div class="pick-groups">'+groupButtons+'</div>';
    const scoped=area?rows.filter(t=>t['任务归属']===area):rows;
    const badge=d.q('[data-day-review-count]'),counts=L.reviewCounts(scoped,!area);
    badge.hidden=!counts.total||!isToday;
    badge.textContent=counts.due?'该回看了 '+counts.due:'稍后回看 '+counts.total;
    badge.classList.toggle('danger-text',!!counts.due);
    lanes.innerHTML=(past?'':section(isToday?'今天的安排':'安排在这天',visiblePlanned,empty,false))+
     L.dayReviews(scoped,date,!area)+
     (date<=now||actual.length?section(past?'这天做过':'已完成与其他行动',actual,'<p class="hint">还没有记录</p>',true):'')+
     (past?'<button class="button" data-jump="0">补记这天做过的事</button>':'');
    lanes.scrollTop=lanePosition;
    results.innerHTML=groups.map((label,index)=>{
     const group=available.filter(x=>x.group===index);
     if(!group.length)return '';
     return '<section data-pick-group="'+index+'"><h4>'+label+' <span class="count">'+group.length+'</span></h4>'+group.map(({task,original,hint,ongoing,already,last})=>{
      const id=C.id(task),draggable=!past&&!already;
      const action=past?button('backfill','补记推进',id)+(C.terminal(task['任务状态'])?'':button('done','当天完成',id)):
       already?'':button('assign',original&&!ongoing?'移到这天':'加入这天',id);
      return '<div class="day-board-card day-backlog-card" data-pick-priority="'+E(task['优先级']==='紧急'?'高':task['优先级']||'')+'" data-pick-title="'+E(String(task['任务标题']||'').toLocaleLowerCase())+'"'+(draggable?' data-day-draggable="'+E(id)+'"':'')+'>'+
       (draggable?'<button type="button" class="day-drag-handle icon-button" data-day-handle data-day-action="assign" data-id="'+E(id)+'" aria-label="拖动或点击安排 '+E(task['任务标题'])+'">'+icon('grip',17)+'</button>':'')+
       '<div class="day-board-card-title"><button class="day-board-name" data-day-action="open" data-id="'+E(id)+'">'+E(task['任务标题'])+'</button>'+(hint?'<small class="day-backlog-hint muted" title="'+E(hint)+'">'+E(hint)+'</small>':'')+(outlineSnippet(task)||L.lastStep(task,last))+'</div>'+
       '<div class="day-board-card-actions">'+action+deleteButton(id)+'</div></div>';
     }).join('')+'</section>';
    }).join('')+'<p class="hint" data-day-empty role="status"></p>';
    filter();results.scrollTop=listPosition;
   };
   async function assign(id,trigger){
    const task=L.find(id);
    if(!task||C.terminal(task['任务状态'])||date<C.localDay())throw Error('任务或日期已变化，请重新选择');
    if(C.activeAssignedDays(task).includes(date)||C.onDay(task,date))return;
    const moved=C.taskDayMode(task)!=='ongoing'&&L.taskAssignedDate(task);
    const selectable='.day-backlog-card[data-day-draggable]:not([hidden])';
    const index=trigger?[...results.querySelectorAll(selectable)].findIndex(row=>row.dataset.dayDraggable===id):-1;
    const saved=await L.assignTaskDay(id,date,{moveTimed:true});
    if(saved){
     L.toast(moved&&C.taskDayMode(saved)!=='ongoing'?'已移到 '+date:'已加入 '+date);
     paint();
     if(index>=0){
      const choices=results.querySelectorAll(selectable);
      const next=choices[index]?.querySelector('.day-board-card-actions button')||search;
      next.focus({preventScroll:true});
     }
     return true;
    }
   }
   function inDrop(event){
    const target=document.elementFromPoint(event.clientX,event.clientY);
    return !!board.contains(target)&&!!target.closest('[data-day-drop],[data-day-lane="planned"]');
   }
   async function reorder(id,to,button){
    const from=visiblePlannedIds.indexOf(id);
    if(from===-1||to<0||to>=visiblePlannedIds.length||to===from||lanes.hasAttribute('aria-busy'))return;
    const changed=C.reorder(visiblePlannedIds,id,visiblePlannedIds,to).target,visible=new Set(visiblePlannedIds);
    let index=0;
    const value=JSON.stringify(plannedIds.map(id=>visible.has(id)?changed[index++]:id));
    const before=L.store.data.sets.find(row=>row['设置项']===orderKey);
    const props={'设置值':{text:value},'更新时间':{date:new Date().toISOString()}};
    lanes.setAttribute('aria-busy','true');
    try{
     if(before)await L.store.patch('sets',C.id(before),props,before);
     else await L.store.add('sets',{'设置项':{text:orderKey},...props});
     if(button){
      const row=lanes.querySelector('[data-day-planned="'+CSS.escape(id)+'"]');
      (row?.querySelector('[data-day-rank="'+button.dataset.dayRank+'"]:not(:disabled)')||row?.querySelector('[data-day-rank]:not(:disabled)'))?.focus({preventScroll:true});
     }
    }finally{lanes.removeAttribute('aria-busy');}
   }
   board.addEventListener('pointerdown',event=>{
    const sorter=event.target.closest('[data-day-sort-handle]');
    if(sorter&&!drag&&event.button===0){
     const row=sorter.closest('[data-day-planned]');
     drag={id:row.dataset.dayPlanned,pointer:event.pointerId,x:event.clientX,y:event.clientY,row,carrier:sorter,sorting:true};
     return;
    }
    const row=event.target.closest('[data-day-draggable]'),handle=event.target.closest('[data-day-handle]');
    if(!row||drag||event.button!==0||!handle&&(event.pointerType!=='mouse'||event.target.closest('button')))return;
    drag={id:row.dataset.dayDraggable,pointer:event.pointerId,x:event.clientX,y:event.clientY,row,carrier:handle||row};
   });
   board.addEventListener('pointermove',event=>{
    if(drag?.pointer!==event.pointerId)return;
    if(!drag.ghost&&Math.hypot(event.clientX-drag.x,event.clientY-drag.y)<7)return;
    if(!drag.ghost){
     drag.carrier.setPointerCapture(event.pointerId);
     const ghost=document.createElement('div');ghost.className='day-drag-ghost';ghost.textContent=drag.row.querySelector('.day-board-name').textContent;
     d.element.append(ghost);drag.ghost=ghost;if(!drag.sorting)board.classList.add('day-dragging');
    }
    if(event.cancelable)event.preventDefault();
    drag.ghost.style.transform='translate('+event.clientX+'px,'+(event.clientY-18)+'px)';
    if(drag.sorting){
     const target=document.elementFromPoint(event.clientX,event.clientY)?.closest('[data-day-planned]');
     if(drag.target!==target){drag.target?.classList.remove('day-sort-target');target?.classList.add('day-sort-target');drag.target=target;}
    }else board.classList.toggle('day-drop-active',inDrop(event));
   },{passive:false});
   board.addEventListener('pointerup',event=>{
    if(drag?.pointer!==event.pointerId)return;
    const {id,ghost,sorting,target}=drag,hits=ghost&&!sorting&&inDrop(event);
    if(ghost){skipClick=true;setTimeout(()=>{skipClick=false;},0);}
    cancelDrag();
    if(sorting&&target)L.run(()=>reorder(id,visiblePlannedIds.indexOf(target.dataset.dayPlanned)));
    else if(hits)L.run(()=>assign(id));
   });
   board.addEventListener('pointerleave',()=>{if(drag&&!drag.ghost)cancelDrag();});
   board.addEventListener('pointercancel',cancelDrag);
   board.addEventListener('lostpointercapture',event=>{if(event.target===drag?.carrier)cancelDrag();});
   search.addEventListener('input',()=>{filter();results.scrollTop=0;});
   board.addEventListener('click',event=>{
    if(event.target.closest('[data-day-order-toggle]')){
     reordering=!reordering;paint();lanes.querySelector('[data-day-order-toggle]')?.focus({preventScroll:true});
    }
    const rank=event.target.closest('[data-day-rank]');
    if(rank){const id=rank.closest('[data-day-planned]').dataset.dayPlanned;L.run(()=>reorder(id,visiblePlannedIds.indexOf(id)+(rank.dataset.dayRank==='up'?-1:1),rank),rank);}
   });
   d.q('[data-day-area-tabs]')?.addEventListener('click',event=>{
    const pressed=event.target.closest('[data-day-area]');if(!pressed)return;
    area=pressed.dataset.dayArea;
    d.qa('[data-day-area]').forEach(button=>button.setAttribute('aria-pressed',String(button===pressed)));
    results.scrollTop=0;paint();
   });
   d.q('[data-day-picker] .day-priority-tabs').addEventListener('click',event=>{
    const pressed=event.target.closest('[data-day-priority]');
    if(!pressed)return;
    priority=pressed.dataset.dayPriority;
    priorityTabs.forEach(button=>button.setAttribute('aria-pressed',String(button===pressed)));
    filter();results.scrollTop=0;
   });
   d.element.addEventListener('click',async e=>{
    const choice=e.target.closest('[data-focus-choice]');
    if(choice){effort=choice.dataset.focusChoice;paint();return;}
    if(e.target.closest('[data-more-plans]')){
     expanded=!expanded;paint();if(!expanded)lanes.scrollTop=0;return;
    }
    const jump=e.target.closest('[data-jump]');
    if(jump){
     priority='';search.value='';priorityTabs.forEach(tab=>tab.setAttribute('aria-pressed',String(!tab.dataset.dayPriority)));filter();
     if(mobile.matches)switchPane(0);
     const group=results.querySelector('[data-pick-group="'+jump.dataset.jump+'"]')||results.querySelector('[data-pick-group]');
     if(group)results.scrollTop+=group.getBoundingClientRect().top-results.getBoundingClientRect().top;
     return;
    }
    const request=e.target.closest('[data-request-action]');
    if(request)return L.handleRequest(request);
    const review=e.target.closest('[data-ref]');
    if(review&&review.dataset.ref!=='open')return L.handleReviewClick(review);
    const b=review||e.target.closest('[data-day-action]');if(!b||skipClick)return;
    const action=b.dataset.dayAction||b.dataset.ref,id=b.dataset.id;
    if(action==='delete')return L.run(()=>L.deleteTask(id),b);
    if(action==='detail'){detailId=detailId===id?'':id;paint();return;}
    if(action==='step')return L.openNextStep(id);
    if(action==='jump-step'){
     const step=L.stepFor(L.find(id));
     if(!step?.node)return L.openNextStep(id);
     return L.openTaskEditor({id,selectionId:step.nodeId,dayContext:{date}});
    }
    if(action==='first')return L.run(async()=>{
     if(!plannedIds.includes(id)&&!await assign(id))return;
     await reorder(id,0);effort='';detailId='';paint();lanes.scrollTop=0;
    },b);
    if(action==='open'||action==='reschedule')return L.openTask(id,{dayContext:{date,returnToDay:()=>paint()}});
    if(action==='wait'||action==='remind')return L.openFollowUp(id,action==='wait');
    if(action==='edit-progress')return L.openProgress(id,date);
    if(action==='completion')L.openCompletionDay(id);
    if(['assign','progress','backfill','done'].includes(action))L.run(async()=>{
     if(action==='assign')return assign(id,b);
     if(action==='progress'||action==='backfill')await L.recordProgress(id,date);
     if(action==='done')await L.changeStatus(id,'完成',{completedDate:date});
     paint();
    },b);
   });
   const switchDate=next=>{
    if(!C.validDate(next)||next===date)return;
    cancelDrag?.();date=next;L.UI.date=next;reordering=false;detailId='';expanded=false;effort='';
    lanes.scrollTop=0;paint();L.render();
   };
   d.qa('[data-day-shift]').forEach(btn=>btn.addEventListener('click',()=>switchDate(C.plusDays(date,Number(btn.dataset.dayShift)))));
   d.on('[data-day-jump-today]','click',()=>switchDate(C.localDay()));
   if(date>=C.localDay())d.createRecord=()=>L.newTaskDialog({date,dayTask:true,area});
   create.onclick=()=>d.createRecord?.();
   d.on('[data-day-events]','click',()=>L.openDayEvents(date));
   L.refreshDayBoard=paint;unsubscribe=L.store.subscribe(paint);paint();
   if(focusId){focusTask(focusId);body.scrollTop=scrollTop;results.scrollTop=resultsTop;}
  },onClose:()=>{cancelDrag?.();swipe?.destroy();L.refreshDayBoard=null;unsubscribe?.();}});
 return d;
};

L.renderDayStats=function(){
 const today=C.localDay(),anchor=L.UI.statsDate||today,span=L.UI.timelineSpan||'week';
 const areaFilter=L.UI.timelineArea||'',personFilter=L.UI.timelinePerson||'',query=(L.UI.timelineQuery||'').trim().toLocaleLowerCase(),groupBy=L.UI.timelineGroup==='task'?'task':'day';
 const from=span==='day'?anchor:span==='month'?anchor.slice(0,7)+'-01':C.plusDays(anchor,-6);
 const to=span==='day'?anchor:span==='month'?C.plusDays(C.shiftMonth(anchor.slice(0,7)+'-01',1),-1):anchor;
 const notesByTask=new Map();
 for(const n of L.store.data.notes){const tid=n['关联任务ID'];if(!tid)continue;if(!notesByTask.has(tid))notesByTask.set(tid,[]);notesByTask.get(tid).push(n);}
 const allTasks=L.tasks();
 const waiting=window.OneDayOutline?.extractWaiting?window.OneDayOutline.extractWaiting(allTasks,today).filter(w=>!areaFilter||w.area===areaFilter):[];
 const rawDays=window.OneDayOutline?window.OneDayOutline.extractActivities(allTasks,from,to,notesByTask):[];
 const peopleSet=new Set();
 for(const day of rawDays)for(const it of day.items)for(const p of it.people||[])peopleSet.add(p);
 const people=[...peopleSet].slice(0,8);
 const days=[];
 for(const day of rawDays){
  const items=[];
  for(const item of day.items){
   if(areaFilter&&item.task['任务归属']!==areaFilter)continue;
   if(personFilter&&!(item.people||[]).includes(personFilter))continue;
   let steps=item.steps,notes=item.notes;
   if(query){
    const titleHit=item.title.toLocaleLowerCase().includes(query);
    if(!titleHit){
     steps=steps.filter(s=>(s.text+' '+s.result+' '+(s.people||[]).join(' ')).toLocaleLowerCase().includes(query));
     notes=notes.filter(n=>n.toLocaleLowerCase().includes(query));
     if(!steps.length&&!notes.length)continue;
    }
   }
   items.push({...item,steps,notes});
  }
  if(items.length)days.push({date:day.date,items});
 }
 const label=(span==='day'?anchor+' 行动记录':from+' 至 '+to+' 行动回顾')+(personFilter?' · @'+personFilter:'')+(areaFilter?' · '+areaFilter:'');
 L.lastTimeline={days,label,groupBy};
 const waitingHTML=waiting.length?'<section class="waiting-banner" aria-label="等待回复与卡点"><div class="waiting-banner-head"><span>⏳ 正在等待回复 / 卡点（'+waiting.length+'）</span><small>点击直达对应事项</small></div><div class="waiting-list">'+
  waiting.slice(0,6).map(w=>'<button type="button" class="waiting-row" data-act="open-task" data-id="'+E(w.taskId)+'"><div class="waiting-row-main"><strong>'+E(w.taskTitle)+'</strong><span>'+E(w.text)+(w.people.length?' · @'+E(w.people.join(' @')):'')+(w.result?' · '+E(w.result):'')+'</span></div><span class="waiting-days">'+(w.daysWaiting>0?'已等 '+w.daysWaiting+' 天':'等待中')+'</span></button>').join('')+
  (waiting.length>6?'<button type="button" class="text-button" data-act="open-waiting">查看全部 '+waiting.length+' 项等待</button>':'')+
 '</div></section>':'';
 const hasArea=!!L.store.schemaHasTaskField?.('任务归属');
 const filterBar='<div class="timeline-filters">'+
  (hasArea?'<div class="segmented" role="group" aria-label="归属筛选">'+[['','全部'],['工作','工作'],['个人','个人']].map(([v,l])=>'<button type="button" class="'+(areaFilter===v?'on':'')+'" data-act="timeline-area" data-area="'+v+'">'+l+'</button>').join('')+'</div>':'')+
  people.map(p=>'<button type="button" class="ol-chip ol-person-chip'+(personFilter===p?' on':'')+'" data-act="timeline-person" data-person="'+E(p)+'">@'+E(p)+'</button>').join('')+
  '<input type="search" class="input timeline-filter-input push" id="timelineQuery" value="'+E(L.UI.timelineQuery||'')+'" placeholder="筛选人名、步骤或结果…" aria-label="筛选行动时间线">'+
 '</div>';
 let body='';
 if(!days.length){
  body='<div class="empty-state"><h3>'+(areaFilter||personFilter||query?'没有符合筛选条件的行动记录':'这段时间还没有行动记录')+'</h3><p>'+(areaFilter||personFilter||query?'试试清除筛选条件或切换时间范围。':'在任意事项的「脉络大纲」里勾选完成一步或写一句结果，这里会自动按日期串联起来。')+'</p></div>';
 }else if(groupBy==='task'){
  const byTask=new Map();
  for(const day of days)for(const item of day.items){
   if(!byTask.has(item.id))byTask.set(item.id,{id:item.id,title:item.title,completed:false,people:new Set(),entries:[]});
   const rec=byTask.get(item.id);if(item.completed)rec.completed=true;for(const p of item.people||[])rec.people.add(p);
   for(const s of item.steps)rec.entries.push({date:day.date,kind:'step',s});
   for(const n of item.notes)rec.entries.push({date:day.date,kind:'note',text:n});
   if(!item.steps.length&&!item.notes.length)rec.entries.push({date:day.date,kind:'mark',completed:item.completed});
  }
  body=[...byTask.values()].map(rec=>'<article class="timeline-day-card"><header class="timeline-day-title"><button type="button" data-act="open-task" data-id="'+E(rec.id)+'">'+E(rec.title)+'</button>'+(rec.completed?'<span class="day-board-state">已完成</span>':'')+(rec.people.size?'<small>@'+E([...rec.people].join(' @'))+'</small>':'')+'</header><ul class="timeline-step-list">'+
   rec.entries.map(e=>e.kind==='step'?'<li><small class="muted">'+E(e.date.slice(5))+'</small> '+(e.s.status==='done'?'✓ ':e.s.status==='wait'?'⏳ ':e.s.status==='doing'?'◐ ':'○ ')+E(e.s.text)+(e.s.people?.length?'<span class="timeline-step-person">@'+E(e.s.people.join(' @'))+'</span>':'')+(e.s.result?'<span class="timeline-step-result">→ '+E(e.s.result)+'</span>':'')+'</li>':e.kind==='note'?'<li><small class="muted">'+E(e.date.slice(5))+'</small> '+E(e.text)+'</li>':'<li><small class="muted">'+E(e.date.slice(5))+'</small> '+(e.completed?'当天完成':'当天推进')+'</li>').join('')+
  '</ul></article>').join('');
 }else{
  body=days.map(day=>'<article class="timeline-day-card"><header class="timeline-day-title"><span>'+(day.date===today?'今天 · ':'')+E(day.date)+'</span><small>'+day.items.length+' 件事</small><button type="button" class="text-button" data-act="day" data-date="'+day.date+'">打开这天</button></header>'+
   day.items.map(item=>'<div class="timeline-task-block"><div class="timeline-task-head"><button type="button" data-act="open-task" data-id="'+E(item.id)+'">'+E(item.title)+'</button>'+(item.completed?'<span class="day-board-state">已完成</span>':'')+(item.people.length?'<span class="timeline-step-person">@'+E(item.people.join(' @'))+'</span>':'')+'</div>'+
    '<ul class="timeline-step-list">'+
     item.steps.map(s=>'<li>'+(s.status==='done'?'✓ ':s.status==='wait'?'⏳ ':s.status==='doing'?'◐ ':'○ ')+E(s.text)+(s.people?.length?'<span class="timeline-step-person">@'+E(s.people.join(' @'))+'</span>':'')+(s.result?'<span class="timeline-step-result">→ '+E(s.result)+'</span>':'')+'</li>').join('')+
     item.notes.map(n=>'<li>'+E(n)+'</li>').join('')+
     (!item.steps.length&&!item.notes.length?'<li>'+(item.completed?'当天完成':'当天推进')+'</li>':'')+
    '</ul></div>').join('')+'</article>').join('');
 }
 return '<section class="timeline-review" aria-label="行动时间线回顾"><header class="timeline-review-head"><div><h2>什么时间干了什么</h2><p class="hint">'+E(from===to?from:from+' — '+to)+' · 自动汇总脉络步骤、结果与推进</p></div><div class="row" style="flex-wrap:wrap"><div class="segmented" role="group" aria-label="时间范围">'+[['day','单日'],['week','近7天'],['month','本月']].map(([k,l])=>'<button type="button" class="'+(span===k?'on':'')+'" data-act="timeline-span" data-span="'+k+'">'+l+'</button>').join('')+'</div><div class="segmented" role="group" aria-label="汇总方式">'+[['day','按日期'],['task','按事项']].map(([k,l])=>'<button type="button" class="'+(groupBy===k?'on':'')+'" data-act="timeline-group" data-group="'+k+'">'+l+'</button>').join('')+'</div><input class="input creation-date-input" type="date" id="dayStatsDate" aria-label="基准日期" value="'+anchor+'"><button type="button" class="button outline" data-act="timeline-copy">'+icon('copy',13)+'复制汇总</button></div></header>'+waitingHTML+filterBar+body+'</section>';
};
L.openWaiting=function(){
 const today=C.localDay(),items=window.OneDayOutline?.extractWaiting?window.OneDayOutline.extractWaiting(L.tasks(),today):[];
 L.dialog({title:'等待回复与卡点',wide:true,body:items.length?'<div class="waiting-list">'+items.map(w=>'<button type="button" class="waiting-row" data-wait-task="'+E(w.taskId)+'"><div class="waiting-row-main"><strong>'+E(w.taskTitle)+(w.area?' · '+E(w.area):'')+'</strong><span>'+E(w.text)+(w.people.length?' · @'+E(w.people.join(' @')):'')+(w.result?' · '+E(w.result):'')+'</span></div><span class="waiting-days">'+(w.daysWaiting>0?'已等 '+w.daysWaiting+' 天':'等待中')+'</span></button>').join('')+'</div>':'<div class="empty-small">目前没有等待回复的卡点。在任意事项脉络里把步骤点成「⏳ 等回复」就会汇总到这里。</div>',onMount:d=>{
  d.element.addEventListener('click',async e=>{const b=e.target.closest('[data-wait-task]');if(!b)return;await d.close();L.openTask(b.dataset.waitTask);});
 }});
};
})();
