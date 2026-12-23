(function(){'use strict';const L=window.OneDayLite,{C,UI,$,icon}=L,E=C.esc;
const types={'任务标题':'text','任务详情':'text','便签内容':'text','便签分类':'select'};
/** Autosave a narrow field diff. Local drafts are deliberately separate from the cloud data. */
function draftSession(table,id,initial,onPaint,{unifiedContent=false}={}){
 let base=JSON.parse(JSON.stringify(L.store.get(table,id))),values={...initial},dirty={},flight=null,flightSent=null,timer=null,err='',draft=L.read('draft.'+table+'.'+id),disposed=false,unregister=null;
 const key='draft.'+table+'.'+id,contentFields=['任务标题','任务详情'];
 function persist(){const fields={};new Set([...Object.keys(dirty),...Object.keys(flightSent||{})]).forEach(k=>fields[k]=values[k]);if(Object.keys(fields).length)return L.save(key,{base,fields,updatedAt:new Date().toISOString()});if(!draft)L.remove(key);return true;}
 const paint=()=>onPaint?.({dirty:Object.keys(dirty).length>0,saving:!!flight,error:err,draft,values});
 const api={get values(){return values;},get base(){return base;},get dirty(){return Object.keys(dirty).length>0;},get error(){return err;},get draft(){return draft;},
  change(k,v){if(disposed||draft)return;const changed=unifiedContent&&k==='任务详情'?{'任务详情':v,'任务标题':C.taskTitle(v)}:{[k]:v};for(const[field,value]of Object.entries(changed)){values[field]=value;if(C.same(base[field],value))delete dirty[field];else dirty[field]=true;}err='';persist();paint();clearTimeout(timer);if(!L.capturingDrafts)timer=setTimeout(()=>api.flush().catch(()=>{}),650);},
  flushLocal(){clearTimeout(timer);return persist();},
  async flush(){clearTimeout(timer);if(draft||disposed)return;if(flight){await flight;if(api.dirty)return api.flush();return;}if(!api.dirty)return;
   const props={},sent={},fields=new Set(Object.keys(dirty));if(unifiedContent&&contentFields.some(k=>fields.has(k)))contentFields.forEach(k=>fields.add(k));fields.forEach(k=>{sent[k]=values[k];props[k]={[types[k]||'text']:values[k]};});
   if(props['任务标题']){const title=String(props['任务标题'].text).trim();if(!title||title.length>300){err='标题需为 1–300 个字；草稿仍在本机';paint();throw Error(err);}props['任务标题'].text=title;sent['任务标题']=values['任务标题'];}
   if(props['便签内容']&&!props['便签内容'].text.trim()){err='笔记内容不能为空；草稿仍在本机';paint();throw Error(err);}if(table==='notes')props['更新时间']={date:new Date().toISOString()};
   flightSent=sent;flight=L.store.patch(table,id,props,base);paint();try{const result=await flight;base={...base,...result};for(const k of Object.keys(sent)){if(values[k]===sent[k])values[k]=C.value(props[k]);if(C.same(values[k],base[k]))delete dirty[k];else dirty[k]=true;}flightSent=null;err='';persist();}catch(e){for(const k of Object.keys(sent))dirty[k]=true;err=e.message;persist();throw e;}finally{flight=null;flightSent=null;paint();}if(api.dirty)return api.flush();
  },
  restore(){if(!draft)return;const old=draft;draft=null;base={...base,...old.base};let fields={...old.fields};if(unifiedContent){const content=C.taskContent({...base,...fields});fields={...fields,'任务详情':content,'任务标题':C.taskTitle(content)};}for(const[k,v]of Object.entries(fields)){values[k]=v;dirty[k]=true;}persist();paint();if(!L.capturingDrafts)timer=setTimeout(()=>api.flush().catch(()=>{}),700);},
  discard(){draft=null;L.remove(key);paint();},
  sync(row){if(!row)return;const pending=k=>dirty[k]||draft||Object.prototype.hasOwnProperty.call(flightSent||{},k),contentPending=unifiedContent&&contentFields.some(pending),protectedField=k=>pending(k)||(contentPending&&contentFields.includes(k));for(const k of Object.keys(values)){const changed=unifiedContent&&k==='任务详情'?(!C.same(base['任务标题'],row['任务标题'])||!C.same(base['任务详情'],row['任务详情'])):!C.same(base[k],row[k]);if(!protectedField(k)&&changed)values[k]=unifiedContent&&k==='任务详情'?C.taskContent(row):row[k]??'';}for(const k of Object.keys(row)){if(!protectedField(k))base[k]=row[k];}paint();},
  dispose(){api.flushLocal();disposed=true;unregister?.();},export(){L.download('OneDay-Lite-未保存草稿.json',JSON.stringify(draft||{base,fields:values},null,2),'application/json');}
 };unregister=L.registerDraftSource?.({flushLocal:()=>api.flushLocal(),isDirty:()=>api.dirty||!!flight||!!draft});return api;
}
L.draftSession=draftSession;
function draftHTML(s){return s.draft?'<div class="callout warning draft-banner" id="draftBanner">发现此设备上的未保存草稿。先选择恢复或舍弃，再继续编辑。<div class="row"><button class="text-button" data-local="restore">恢复草稿</button><button class="text-button" data-local="export">导出草稿</button><button class="text-button" data-local="discard">舍弃草稿</button></div></div>':'';}
L.draftHTML=draftHTML;
L.creationDraft=function(key,initial={}){
 const saved=L.read(key);let values={...initial,...(saved&&typeof saved==='object'?saved:{})},acknowledged=null,disposed=false,unregister=null;
 const meaningful=()=>!!(String(values.title||'').trim()||String(values.body||'').trim());
 const api={get values(){return values;},get dirty(){return meaningful()&&!C.same(values,acknowledged);},
  set(next){if(disposed)return true;values={...next};return api.flushLocal();},
  flushLocal(){if(api.dirty)return L.save(key,values);L.remove(key);return true;},
  acknowledge(submitted){acknowledged=JSON.parse(JSON.stringify(submitted));const current=L.read(key);if(C.same(values,submitted)&&(!current||C.same(current,submitted))){L.remove(key);return true;}if(C.same(values,submitted)&&current)values={...current};api.flushLocal();return false;},
  dispose(){if(disposed)return;api.flushLocal();disposed=true;unregister?.();}
 };unregister=L.registerDraftSource?.({flushLocal:()=>api.flushLocal(),isDirty:()=>api.dirty});return api;
};
const scheduleCopy=value=>JSON.parse(JSON.stringify(value)),scheduleFields=['计划开始时间','计划截止时间','允许并行','父任务ID','任务类型'];
const scheduleTime=minute=>{const total=Math.round(Number(minute)*60000),h=Math.floor(total/3600000),m=Math.floor(total%3600000/60000),s=Math.floor(total%60000/1000),ms=total%1000;return String(h).padStart(2,'0')+':'+String(m).padStart(2,'0')+(s||ms?':'+String(s).padStart(2,'0')+(ms?'.'+String(ms).padStart(3,'0'):''):'');};
const scheduleLabel=plan=>plan.date+' '+scheduleTime(plan.start)+'–'+scheduleTime(plan.end);
L.scheduleConflictHTML=function(plan){
 const overlaps=plan.conflicts.slice(0,3).map(bar=>'<li><span>'+E(bar.task['任务标题']||'未命名任务')+'</span><time>'+E(scheduleTime(bar.start)+'–'+scheduleTime(bar.end))+'</time></li>').join(''),remaining=plan.conflicts.length-3;
 return '<section class="schedule-conflict" data-schedule-conflict role="status" aria-live="polite"><div class="schedule-conflict-copy"><strong>这个时间已有任务</strong><span>'+E(plan.candidate['任务标题']||'当前任务')+' · '+E(scheduleLabel(plan))+'</span></div><ul class="schedule-conflict-titles">'+overlaps+(remaining>0?'<li>还有 '+remaining+' 项安排</li>':'')+'</ul>'+(plan.message?'<p class="schedule-conflict-note">'+E(plan.message)+'</p>':'')+(!plan.next?'<p class="schedule-conflict-note">当天没有足够的连续空档，可以取消后修改时间。</p>':'')+'<div class="schedule-conflict-actions"><button type="button" class="button" data-conflict-action="cancel">取消</button>'+(plan.next?'<button type="button" class="button primary" data-conflict-action="next">安排到空档 '+E(scheduleLabel(plan.next))+'</button>':'')+(plan.canParallel?'<button type="button" class="button" data-conflict-action="parallel">设为并行</button>':'')+'</div></section>';
};
// Creation and properties render the same choices inside their current sheet.
L.createSchedulePrompt=function(dialog,selector){
 let waiting=null;const host=()=>dialog.q(selector);
 const clear=()=>{const node=host();if(node){node.innerHTML='';node.hidden=true;}};
 const choose=action=>{if(!waiting)return;const resolve=waiting;waiting=null;host()?.querySelectorAll('button').forEach(button=>button.disabled=true);resolve(action);};
 dialog.element.addEventListener('click',event=>{const button=event.target.closest('[data-conflict-action]');if(button&&host()?.contains(button))choose(button.dataset.conflictAction);});
 return {present(plan){choose('cancel');const node=host();if(!node)return Promise.resolve('cancel');node.hidden=false;node.innerHTML=L.scheduleConflictHTML(plan);return new Promise(resolve=>{waiting=resolve;node.querySelector?.('[data-conflict-action="cancel"]')?.focus?.({preventScroll:true});});},cancel(){choose('cancel');clear();},clear,get pending(){return !!waiting;}};
};
L.showScheduleConflict=function(plan){return new Promise(resolve=>{let decided=false;L.dialog({title:'安排时间',body:L.scheduleConflictHTML(plan),onClose:()=>{if(!decided)resolve('cancel');},onMount:dialog=>dialog.element.addEventListener('click',event=>{const button=event.target.closest('[data-conflict-action]');if(!button||decided)return;decided=true;resolve(button.dataset.conflictAction);dialog.close(true);})});});};
async function reviewSchedule(candidate,props,base,options={}){
 let row=scheduleCopy(candidate),patch=scheduleCopy(props),message='',reread=false;const captured=base?scheduleCopy(base):null,active=options.isActive||(()=>true),present=options.present||L.showScheduleConflict;
 const initial=C.schedulePlan([],row);if(!active())return null;if(initial.kind!=='timed')return {candidate:row,props:patch};
 while(active()){
  if(reread)await L.store.read();reread=true;if(!active())return null;
  if(captured){const latest=L.store.get('tasks',C.id(captured));if(!latest||latest['回收站'])throw Error('任务已不存在或已移入回收站，请重新读取');if(scheduleFields.some(key=>!C.same(latest[key],captured[key])))throw Error('其他设备已修改这个任务的安排。未覆盖，请重新读取后再安排。');}
  const plan=C.schedulePlan(L.store.data.tasks,row);plan.canParallel=!!L.store.schemaHasTaskField?.('允许并行');plan.message=message;
  if(!plan.conflicts.length)return {candidate:row,props:patch};
  const action=await present(plan);if(!active()||!action||action==='cancel')return null;
  if(action==='parallel'){if(!plan.canParallel)throw Error('当前任务表尚未支持「允许并行」，请修改时间');patch={...patch,'允许并行':{checkbox:true}};row={...row,'允许并行':true};}
  else if(action==='next'&&plan.next){patch={...patch,...plan.next.props};row={...row,...Object.fromEntries(Object.entries(plan.next.props).map(([key,value])=>[key,C.value(value)]))};message='刚才选择的空档有新安排，请重新选择。';}
  else return null;
  // Every accepted choice returns through a fresh read; a changed gap is
  // previewed again, and the original edit base remains the conflict guard.
 }
 return null;
}
// Plan suffixes (Z or numeric offsets) preserve written local wall-clock values.
L.scheduleStatus=function(task,now=new Date()){
 const current=task['任务状态']||C.STATUS[0],start=task['计划开始时间'],end=task['计划截止时间'];
 if(!start&&!end)return C.STATUS[0];
 const ending=end&&new Date(String(end).includes('T')?String(end).replace(/(?:Z|[+-]\d{2}:\d{2})$/,''):String(end)+'T23:59:59.999').getTime();
 if(Number.isFinite(ending)&&ending<=now.getTime())return '完成';
 return C.terminal(current)?C.STATUS[0]:current;
};
L.saveTaskSchedule=async function(id,props,base,options={}){
 const captured=scheduleCopy(base||L.find(id)||{}),patch=C.diffProps(props,captured);if(!Object.keys(patch).length)return captured;
 const candidate={...captured,...Object.fromEntries(Object.entries(patch).map(([key,value])=>[key,C.value(value)]))},resolved=await reviewSchedule(candidate,patch,captured,options);
 if(!resolved||options.isActive&&!options.isActive())return null;
 const timingChanged=['计划开始时间','计划截止时间'].some(key=>key in resolved.props),next=timingChanged&&!options.keepStatus?L.scheduleStatus(resolved.candidate):captured['任务状态'];
 const statusAfter=next!==(captured['任务状态']||C.STATUS[0])?{next,at:new Date().toISOString()}:null;
 return L.store.patch('tasks',id,resolved.props,captured,{guardFields:options.keepStatus?[...scheduleFields,'任务状态']:scheduleFields,optimistic:true,statusAfter});
};
L.taskPriorities=['高','中','低'];
L.taskAreas=['个人','工作'];
L.taskAreaField=function(value='',compact=false){
 if(!L.store.schemaHasTaskField('任务归属'))return '';
 return '<label class="'+(compact?'task-plan-priority':'form-label')+'">归属<select class="'+(compact?'':'input')+'" data-task-area aria-label="任务归属"><option value="">未分类</option>'+L.taskAreas.map(area=>'<option'+(area===value?' selected':'')+'>'+area+'</option>').join('')+'</select></label>';
};
L.taskAreaBadge=function(task){
 const area=task['任务归属'];
 return L.taskAreas.includes(area)?'<span class="task-area-badge" data-area="'+area+'">'+area+'</span>':'';
};
L.chooseNewTaskDetails=function(title,{priority='',area=''}={}){
 return new Promise(resolve=>{
  L.dialog({title:'选择任务归属与优先级',body:'<div class="form-stack"><p class="day-mode-title"><strong>'+E(title)+'</strong></p>'+L.taskAreaField(area)+'<div role="group" aria-label="优先级" class="choice-grid task-priority-choices">'+L.taskPriorities.map(value=>'<button type="button" data-new-task-priority="'+value+'"'+(value===priority?' class="on"':'')+'>'+value+'</button>').join('')+'</div></div>',
   footer:'<button class="button" data-priority-cancel>取消</button>',onClose:()=>resolve(null),onMount:d=>{
    d.qa('[data-new-task-priority]').forEach(button=>button.addEventListener('click',async()=>{const details={priority:button.dataset.newTaskPriority,area:d.q('[data-task-area]')?.value||''};await d.close(true);resolve(details);}));
    d.on('[data-priority-cancel]','click',()=>d.close());
   }});
 });
};
L.createScheduledTask=async function(values,options={}){
 const input=scheduleCopy(values),candidate={'任务标题':input.title,'任务类型':input.parent?'子任务':'主任务','父任务ID':input.parent||'','允许并行':!!input.parallel};
 if(!String(input.title||'').trim()||String(input.title||'').trim().length>300)throw Error('任务标题需为 1–300 个字');
 if(options.isActive&&!options.isActive())return null;
 if(input.priority==='紧急')input.priority='高';
 if(!L.taskPriorities.includes(input.priority))input.priority='中';
 if(input.area===undefined&&L.store.schemaHasTaskField?.('任务归属')){
  const savedArea=L.read?.('lastTaskArea','');
  if(L.taskAreas.includes(savedArea))input.area=savedArea;
 }
 if(input.area&&L.taskAreas.includes(input.area))L.save?.('lastTaskArea',input.area);
 const intent=scheduleCopy(input),resumed=await L.store.resumeTaskCreation?.(intent);if(resumed)return resumed;
 if(input.date){candidate['计划开始时间']=input.date+'T'+(input.start||'00:00')+':00Z';candidate['计划截止时间']=(input.endDate||input.date)+'T'+(input.end||'23:59')+':00Z';}
 const resolved=await reviewSchedule(candidate,{},null,options);if(!resolved||options.isActive&&!options.isActive())return null;
 if(resolved.candidate['计划开始时间'])Object.assign(input,{date:C.day(resolved.candidate['计划开始时间']),start:resolved.candidate['计划开始时间'].slice(11,16),endDate:C.day(resolved.candidate['计划截止时间']),end:resolved.candidate['计划截止时间'].slice(11,16)});
 if(resolved.candidate['允许并行'])input.parallel=true;return L.store.createTask(input,{intent});
};
L.closeDetail=async function({restoreDay=true}={}){const d=L.detail;if(!d)return true;try{d.editor?.flush();await d.editor?.whenReady?.();await d.session.flush();}catch(e){if(d.session.flushLocal()===false){L.toast('任务尚未保存，浏览器也无法保留草稿。请先复制或导出内容。',null,true);return false;}if(!await L.confirm('内容尚未保存',e.message+'。要保留本机草稿并关闭吗？清理浏览器数据会丢失未提交草稿。','保留草稿并关闭'))return false;}d.editor?.destroy();d.session.dispose();d.element.remove();L.detail=null;UI.detailId=null;L.updateInert();if(restoreDay&&d.dayContext)d.dayContext.returnToDay();else if(d.previous?.isConnected)d.previous.focus({preventScroll:true});return true;};
L.deleteTask=async function(id,{confirm=true,onUndo,beforeDelete}={}){
 const task=L.find(id);if(!task||task['回收站'])return false;
 const ids=[id,...C.descendants(id,L.tasks())],running=L.tasks().filter(row=>ids.includes(C.id(row))&&row['任务状态']==='进行中'),count=ids.length-1;
 const message='「'+task['任务标题']+'」'+(count?'及其 '+count+' 个子任务':'')+'将移入回收站，时间日志和记录保留，可随时恢复。'+(running.length?'其中 '+running.length+' 个任务正在计时，将先暂停并保存本次用时。':'');
 if(confirm&&!await L.confirm('删除任务',message,running.length?'暂停并删除':'删除任务',true))return false;
 const detail=L.detail&&ids.includes(UI.detailId)?L.detail:null;
 let cancelled=false,deletion=null,restoration=null;
 L.toast('已移入回收站'+(count?'（含 '+count+' 个子任务）':''),{label:'撤销',run:()=>{cancelled=true;onUndo?.();if(deletion)restoration=L.store.restoreTask(id);L.toast('已撤销删除');return restoration?L.run(()=>restoration):Promise.resolve();}});
 await beforeDelete?.();
 if(detail){detail.editor?.flush();await detail.editor?.whenReady?.();await detail.session.flush();}
 if(cancelled)return false;
 deletion=L.store.trashTask(id,false,{pauseRunning:true});await deletion;if(restoration)await restoration;if(cancelled)return false;
 if(detail&&L.detail===detail)await L.closeDetail();
 return true;
};
L.cycleTaskArea=function(id){
 const task=L.find(id);if(!task||!L.store.schemaHasTaskField?.('任务归属'))return;
 const order=['',...L.taskAreas],next=order[(order.indexOf(task['任务归属']||'')+1)%order.length];
 if(L.taskAreas.includes(next))L.save?.('lastTaskArea',next);
 return L.run(async()=>{await L.store.patch('tasks',id,{'任务归属':{text:next}},task);L.toast(next?'归属已设为「'+next+'」':'已取消归属分类');});
};
L.toggleTaskMode=function(id){
 const task=L.find(id);if(!task||!L.store.schemaHasTaskField?.('任务分配方式'))return;
 const next=C.taskDayMode(task)==='ongoing'?'single':'ongoing';
 return L.run(async()=>{await L.setTaskDayMode(id,next);L.toast(next==='ongoing'?'已改为「持续多天」':'已改为「一次性」');});
};
L.openTaskDeadline=function(id){
 const task=L.find(id);if(!task||!L.store.schemaHasTaskField?.('最后期限'))return;
 const dl=C.day(task['最后期限']);
 L.dialog({title:'设置截止日',body:'<label class="form-label">最后期限<input class="input" type="date" value="'+E(dl)+'" data-task-deadline></label>',footer:(dl?'<button class="button" data-clear-deadline>清除</button>':'')+'<button class="button primary" data-save-deadline>保存</button>',onMount:d=>{
  const apply=async value=>{if(value&&!C.validDate(value))return d.error('请选择有效日期');await L.store.patch('tasks',id,{'最后期限':{date:value||null}},task);await d.close();L.toast(value?'截止日已设为 '+value:'已清除截止日');};
  d.on('[data-save-deadline]','click',e=>L.run(()=>apply(d.q('[data-task-deadline]').value),e.currentTarget));
  d.on('[data-clear-deadline]','click',e=>L.run(()=>apply(''),e.currentTarget));
 }});
};
L.openTask=async function(id,{details=false,legacy=false,dayContext=L.detail?.dayContext}={}){if(L.detail&&UI.detailId===id&&(dayContext||details||!window.OneDayDiagramCore?.isDiagram(L.find(id)?.['任务详情'])))return;if(!await L.closeDetail({restoreDay:false}))return;const t=L.find(id);if(!t){dayContext?.returnToDay?.();L.toast('任务不存在，请重新读取。',null,true);return;}if(t['回收站']){dayContext?.returnToDay?.();L.toast('任务在回收站中，恢复后再查看。',{label:'回收站',run:L.openRecycle});return;}
 const canvas=window.OneDayDiagramCore?.isDiagram(t['任务详情']),useOutline=!!window.OneDayOutline&&!canvas;
 const baseDepth=L.modalStack.length;
 const previous=document.activeElement,el=document.createElement('div');el.className='sheet-backdrop';el.style.zIndex=100+baseDepth*2+1;el.innerHTML='<section class="detail-sheet" role="dialog" aria-modal="true" aria-label="任务详情"><header class="detail-top"><button class="'+(dayContext?'text-button detail-back-day':'icon-button')+'" id="detailClose" aria-label="'+(dayContext?'返回当天':'返回任务列表')+'">'+icon('chevronLeft')+(dayContext?'返回当天':'')+'</button><div class="detail-breadcrumb" id="detailBreadcrumb"></div><button class="icon-button" id="detailMore" aria-label="属性与更多操作" title="属性与更多">'+icon('more')+'</button></header><div class="detail-scroll"><div id="detailDraft"></div><input type="text" id="detailTitle" class="detail-title-inline" aria-label="事项标题" maxlength="300" value="'+E(t['任务标题']||'')+'"><div id="detailMeta" class="detail-meta"></div><div id="detailLongRun"></div><section class="detail-section"><div id="taskContentEditor" class="'+(useOutline?'':'live-md-editor task-content-editor')+'"></div></section><details class="detail-more-sections" id="detailExtra"><summary id="detailExtraSummary">补充记录、子任务与计时</summary><section class="detail-section" id="detailSubtasks"></section><section class="detail-section"><div class="section-title">执行用时</div><div class="time-strip"><div><div class="time-strip-label">累计执行</div><div class="time-strip-number" data-time="'+E(id)+'" data-format="clock">00:00:00</div></div><button class="text-button" data-act="time-detail" data-id="'+E(id)+'">时间明细 '+icon('chevronRight',13)+'</button></div></section><section class="detail-section"><div class="section-title">随手日志<span class="hint push" id="recordCount"></span></div><form id="worklogForm" class="record-compose"><textarea id="worklogInput" rows="2" aria-label="执行记录" placeholder="记一句进展或备忘…" maxlength="20000"></textarea><div class="record-actions"><span class="hint">Ctrl / ⌘ Enter</span><button class="button primary" type="submit" id="worklogSubmit">记一笔 '+icon('arrowUp',12)+'</button></div></form><div id="taskWorklogs"></div></section></details></div><footer class="detail-footer"><div class="save-state" id="detailSaveState">已保存</div><div id="detailActions" class="row"></div></footer></section>';
 $('sheetRoot').append(el);L.paintFullscreen?.(el);UI.detailId=id;const q=s=>el.querySelector(s),attachments=window.OneDayLiteAttachments?.create(L.store);let editor;
 const session=draftSession('tasks',id,{'任务标题':t['任务标题']||'','任务详情':C.taskContent(t)},state=>{
  const status=q('#detailSaveState');if(!status)return;status.className='save-state'+(state.error?' error':'');status.textContent=state.error?'未保存 · 草稿留在本机':state.draft?'有待恢复草稿':state.saving?'保存中…':state.dirty?'待保存…':(window.__ONEDAY_LOCAL__?'已保存':'云端已保存');status.title=state.error||'';
  const titleEl=q('#detailTitle');if(titleEl&&document.activeElement!==titleEl)titleEl.value=state.values['任务标题']||'';
  if(titleEl)titleEl.readOnly=!!state.draft;
  q('#detailDraft').innerHTML=canvas?'':draftHTML(session);editor?.setReadOnly?.(!!state.draft);
  if(editor&&!useOutline&&editor.getValue()!==state.values['任务详情'])editor.setValue(state.values['任务详情']);
 },{unifiedContent:!canvas&&!useOutline});
 const detail={element:el,session,previous,dayContext,baseDepth,refresh(){const t=L.find(id);if(!t)return;session.sync(t);const state=t['任务状态']||C.STATUS[0],time=L.time(id),parent=t['父任务ID']&&L.find(t['父任务ID']),today=C.localDay(),byDay=L.dayPlanningEnabled?.(),dl=C.day(t['最后期限']),overdue=dl&&dl<today&&!C.terminal(state),review=C.reviewOf(t),when=dayContext?.date||today;
 q('#detailBreadcrumb').innerHTML=icon('folder',13)+(parent?'<button data-act="open-task" data-id="'+E(C.id(parent))+'">'+E(parent['任务标题'])+'</button>'+icon('chevronRight',12):'事项详情');
 q('#detailMeta').innerHTML='<button class="pill '+L.statusClass(state)+'" data-act="status-menu" data-id="'+E(id)+'"><i class="status-dot '+L.statusClass(state)+'"></i>'+L.statusLabel(state)+'</button>'+
  '<button class="meta-button" data-act="plan" data-id="'+E(id)+'">'+icon('calendar',12)+E(L.planText(t))+'</button>'+
  (L.store.schemaHasTaskField?.('最后期限')&&dl?'<button class="meta-button'+(overdue?' danger-text':'')+'" data-act="task-deadline" data-id="'+E(id)+'">'+icon('clock',11)+'截止 '+E(dl.slice(5))+(overdue?' 逾期':'')+'</button>':'')+
  (!C.terminal(state)&&byDay?'<button class="meta-button" data-act="follow" data-id="'+E(id)+'">'+icon('timer',12)+(review?E(L.reviewLabel(review)):'提醒 / 等回复')+'</button>':'')+
  (state==='完成'&&byDay?'<button class="meta-button" data-act="completion-day" data-id="'+E(id)+'">完成于 '+E(C.completedDay(t)||today)+'</button>':'')+
  (L.tags(id).length?'<button class="meta-button" data-act="tags" data-id="'+E(id)+'">'+icon('tag',11)+E(L.tags(id).join(' · '))+'</button>':'');
 if(canvas){const host=q('#taskContentEditor');if(host){const doc=window.OneDayDiagramCore?.decode(t['任务详情']);const preview=L.diagramPreview?.(t['任务详情'])||'';const ol=doc&&window.OneDayOutline?window.OneDayOutline.fromDiagramDoc(doc):null;host.innerHTML='<div class="detail-canvas-card" data-open-task-canvas>'+preview+'<div class="detail-canvas-actions"><button type="button" class="button primary" data-open-task-canvas>'+icon('layers',14)+'打开全屏画布</button></div>'+(ol?.nodes.length?'<details class="detail-canvas-outline"><summary>节点提纲（'+ol.nodes.length+'）</summary><pre>'+E(ol.nodes.map(n=>'  '.repeat(n.depth)+'· '+n.text+(n.people.length?' @'+n.people.join(' @'):'')).join('\n'))+'</pre></details>':'')+'</div>';}}
 q('#detailLongRun').innerHTML=time.running&&Date.now()-time.runningSince>4*3600000?'<div class="long-run">已连续计时 '+C.duration(Date.now()-time.runningSince)+'。<button class="text-button" data-act="correct-current" data-id="'+E(id)+'">修正时间</button></div>':'';
 const kids=L.sort(L.tasks().filter(k=>k['父任务ID']===id)),notes=L.notes(id);
 const extraSummary=[kids.length?'子任务 '+kids.filter(k=>k['任务状态']==='完成').length+'/'+kids.length:'',notes.length?'日志 '+notes.length:'',time.doing?'用时 '+C.duration(time.doing):''].filter(Boolean).join(' · ');
 q('#detailExtraSummary').textContent=extraSummary||'子任务、计时与随手日志';
 if(time.running)q('#detailExtra').open=true;
 q('#detailSubtasks').innerHTML='<div class="section-title">衍生 / 子任务 '+(kids.length?'<span class="count">'+kids.filter(k=>k['任务状态']==='完成').length+'/'+kids.length+'</span>':'')+'<button class="text-button" data-act="new-subtask" data-id="'+E(id)+'">'+icon('plus',12)+'添加</button></div>'+kids.map(k=>'<div class="subtask-row"><button class="subtask-check '+(k['任务状态']==='完成'?'done':'')+'" data-act="status" data-id="'+E(C.id(k))+'" data-next="'+(k['任务状态']==='完成'?C.STATUS[0]:'完成')+'" aria-label="'+(k['任务状态']==='完成'?'重开':'完成')+'子任务">'+(k['任务状态']==='完成'?'✓':'')+'</button><button class="sub-title '+(k['任务状态']==='完成'?'done':'')+'" data-act="open-task" data-id="'+E(C.id(k))+'">'+E(k['任务标题'])+'</button></div>').join('');
 q('#recordCount').textContent=notes.length?notes.length+' 条':'';q('#taskWorklogs').innerHTML=notes.map(n=>'<article class="work-record"><div class="work-record-head"><span>'+E(L.dateText(n['创建时间'],true))+'</span><button data-act="open-note" data-id="'+E(C.id(n))+'">编辑</button></div><div class="work-record-body">'+(L.isDiagramNote?.(n)?L.diagramPreview(n['便签内容']):E(n['便签内容']))+'</div></article>').join('')||'';
 const workedToday=byDay&&when<=today&&C.progressDays(t).includes(when);
 q('#detailActions').innerHTML=C.terminal(state)?'<button class="button outline" data-act="status" data-id="'+E(id)+'" data-next="收集（未开始）">'+icon('undo',14)+'重新打开</button>':(byDay&&when<=today?(workedToday?'<button class="button outline" data-detail-edit-progress="'+E(when)+'">编辑今日推进</button>':'<button class="button outline" data-act="progress-day" data-id="'+E(id)+'" data-date="'+E(when)+'">今天推进了</button>'):'<button class="button outline" id="detailStart" data-act="status" data-id="'+E(id)+'" data-next="'+(state==='进行中'?'暂停':'进行中')+'">'+icon(state==='进行中'?'pause':'play',14)+(state==='进行中'?'暂停':'计时')+'</button>')+'<button class="button primary" id="detailDone" data-act="status" data-id="'+E(id)+'" data-next="完成">'+icon('check',15)+'完成</button>';
 L.paintTimes();
 }};L.detail=detail;L.updateInert();
 const openCanvas=()=>L.run(async()=>{editor?.flush();await editor?.whenReady?.();await session.flush();const cur=L.find(id);if(!cur)return;const doc=window.OneDayTaskPlan?.fromTask(cur['任务标题'],cur['任务详情'])||window.OneDayDiagramCore?.create('mindmap',cur['任务标题']);await L.closeDetail({restoreDay:false});L.openDiagram(null,{taskId:id,document:doc,dayContext});});
 if(useOutline){
  editor=window.OneDayOutline.mount(q('#taskContentEditor'),{
   title:session.values['任务标题'],value:session.values['任务详情'],readOnly:!!session.draft,
   onChange:md=>session.change('任务详情',md),
   onActivity:day=>{if(L.dayPlanningEnabled?.()&&day<=C.localDay())L.markDayProgress?.(id,day).catch(()=>{});},
   onOpenTask:tid=>L.openTask(tid,{dayContext}),
   onOpenCanvas:openCanvas,
   onSpawnTask:async node=>{
    const cur=L.find(id);
    const created=await L.createScheduledTask({title:node.text.slice(0,280),parent:id,area:cur?.['任务归属']||'',priority:'中',body:node.result?'来源结果：'+node.result:''});
    if(!created)return null;
    L.toast('已衍生为独立任务',{label:'打开',run:()=>L.openTask(C.id(created),{dayContext})});
    return {id:C.id(created),title:created['任务标题']};
   }
  });
  q('#detailTitle').addEventListener('input',e=>{const val=e.target.value;editor?.setTitle?.(val);session.change('任务标题',val);if(editor)session.change('任务详情',editor.getValue());});
 }else if(!canvas){
  editor=window.OneDayLiteEditor.mount(q('#taskContentEditor'),{value:session.values['任务详情'],attachments,owner:{type:'task',id},placeholder:'写下要做的事，再补充目标、步骤或完成标准…',onError:e=>L.toast(e.message,null,true),onChange:value=>session.change('任务详情',value)});
  q('#detailTitle').addEventListener('input',e=>session.change('任务标题',e.target.value));
 }else{
  q('#detailTitle').addEventListener('input',e=>session.change('任务标题',e.target.value));
 }
 detail.editor=editor;
 q('#worklogInput').value=L.read('worklog.'+id,'');detail.refresh();
 q('#detailClose').onclick=L.closeDetail;el.addEventListener('click',e=>{if(e.target===el){L.closeDetail();return;}if(e.target.closest('[data-open-task-canvas]')&&!e.target.closest('details')){L.closeDetail({restoreDay:false}).then(ok=>{if(ok)L.openDiagram(null,{taskId:id,dayContext});});return;}const ep=e.target.closest('[data-detail-edit-progress]');if(ep){L.openProgress?.(id,ep.dataset.detailEditProgress);return;}const button=e.target.closest('[data-local]');if(button){if(button.dataset.local==='restore')session.restore();if(button.dataset.local==='discard')session.discard();if(button.dataset.local==='export')session.export();}});
 q('#detailMore').onclick=()=>L.taskMore(id);
 q('#worklogInput').addEventListener('input',e=>{L.save('worklog.'+id,e.target.value);L.autosize(e.target,150);});q('#worklogInput').addEventListener('keydown',e=>{if(e.key==='Enter'&&(e.ctrlKey||e.metaKey)&&!e.isComposing){e.preventDefault();q('#worklogForm').requestSubmit();}});
 q('#worklogForm').onsubmit=e=>{e.preventDefault();L.run(async()=>{const text=q('#worklogInput').value;await L.store.addWorklog(id,text);if(q('#worklogInput').value===text){q('#worklogInput').value='';L.remove('worklog.'+id);L.autosize(q('#worklogInput'));}L.toast('已记录');detail.refresh();},q('#worklogSubmit'));};
 setTimeout(()=>q('#detailClose').focus({preventScroll:true}),60);
};
L.openNote=function(id){const n=L.store.get('notes',id);if(!n){L.toast('笔记不存在',null,true);return;}if(L.isDiagramNote?.(n))return L.openDiagram(id);let session,editor;const attachments=window.OneDayLiteAttachments?.create(L.store);
 const d=L.dialog({title:'笔记',wide:true,body:'<div id="noteDraft"></div><div class="note-sheet-meta"><select class="select-clean" id="noteCategory" aria-label="笔记分类">'+['灵感','记录','待办','引用'].map(c=>'<option '+(c===n['便签分类']?'selected':'')+'>'+c+'</option>').join('')+'</select><span class="hint">'+E(L.dateText(n['创建时间'],true))+'</span><span id="noteSaveState" class="hint push">自动保存</span></div><div class="note-editor-host live-md-editor" id="noteEditorHost"></div><div class="note-sheet-secondary"><button class="text-button" id="noteConvert">'+icon(n['关联任务ID']?'link':'arrowRight',13)+(n['关联任务ID']?'查看关联任务':'转为任务')+'</button></div>',footer:'<button class="button" id="notePin">'+icon('pin',14)+(n['置顶']?'取消置顶':'置顶')+'</button><button class="button primary" id="noteDone">完成</button>',
  onClose:async()=>{try{editor?.flush();await editor?.whenReady?.();await session?.flush();editor?.destroy();session?.dispose();return true;}catch(e){if(session?.flushLocal()===false){L.toast('笔记尚未保存，浏览器也无法保留草稿。请先复制或导出内容。',null,true);return false;}const ok=await L.confirm('笔记尚未保存',e.message+'。保留本机草稿并关闭？','保留草稿并关闭');if(ok){editor?.destroy();session?.dispose();}return ok;}},onMount:d=>{
   session=draftSession('notes',id,{'便签内容':n['便签内容']||'','便签分类':n['便签分类']||'记录'},state=>{const save=d.q('#noteSaveState');if(save){save.textContent=state.error?'未保存 · 草稿留在本机':state.draft?'有待恢复草稿':state.saving?'保存中…':state.dirty?'待保存…':(window.__ONEDAY_LOCAL__?'已保存到本机':window.__ONEDAY_SITES__?'云端已保存':'已保存到资料库');save.className='hint '+(state.error?'danger-text':'');save.title=state.error||'';}const draft=d.q('#noteDraft');if(draft)draft.innerHTML=draftHTML(session);const cat=d.q('#noteCategory');if(cat){cat.disabled=!!state.draft;cat.value=state.values['便签分类'];}editor?.setReadOnly?.(!!state.draft);const convert=d.q('#noteConvert');if(convert)convert.disabled=!!state.draft;});
   session.sync(n);editor=window.OneDayLiteEditor?.mount(d.q('#noteEditorHost'),{value:session.values['便签内容'],attachments,owner:{type:'note',id},placeholder:'长期想法、资料、摘录或记录都可以放在这里…',onError:e=>L.toast(e.message,null,true),onChange:md=>session.change('便签内容',md)});editor?.setReadOnly?.(!!session.draft);
   d.on('#noteCategory','change',e=>session.change('便签分类',e.target.value));d.on('#noteDone','click',()=>d.close());d.on('#notePin','click',e=>L.run(async()=>{const cur=L.store.get('notes',id);await L.store.patch('notes',id,{'置顶':{checkbox:!cur['置顶']}},cur);e.target.closest('button').innerHTML=icon('pin',14)+(cur['置顶']?'置顶':'取消置顶');},e.currentTarget));
   d.on('#noteConvert','click',e=>L.run(async()=>{editor?.flush();await editor?.whenReady?.();await session.flush();const t=await L.store.convertNote(id,L.chooseNewTaskDetails);if(!t)return;await d.close();L.openTask(C.id(t));},e.currentTarget));d.element.addEventListener('click',e=>{const b=e.target.closest('[data-local]');if(!b)return;if(b.dataset.local==='restore'){session.restore();editor?.setValue(session.values['便签内容']);}if(b.dataset.local==='discard'){session.discard();editor?.setValue(session.values['便签内容']);}if(b.dataset.local==='export')session.export();});
  }});d.element.classList.add('note-sheet-backdrop');d.root.classList.add('note-sheet');return d;
};
L.openPlan=function(id,{date='',time=''}={}){
 const found=L.find(id);if(!found)return;const t=scheduleCopy(found),estimate=C.taskEstimateMinutes(t);
 const defaultEnd=scheduleTime(540+estimate),startMinutes=time?Number(time.slice(0,2))*60+Number(time.slice(3)):540;
 const endMinutes=startMinutes+estimate,plannedEnd=C.validDate(date)?C.plusDays(date,Math.floor(endMinutes/1440))+'T'+scheduleTime(endMinutes%1440)+':00Z':'';
 const pending=!t['计划开始时间']&&!t['计划截止时间']&&C.validDate(date),a=String(t['计划开始时间']||(pending?date+'T'+(time||'09:00')+':00Z':'')),b=String(t['计划截止时间']||(pending?plannedEnd:'')),precise=!!((a&&a.slice(11,16)!=='00:00')||(b&&b.slice(11,16)!=='23:59'));let prompt,closing=false,epoch=0;
 const d=L.dialog({title:'安排时间',body:'<div class="form-stack"><div class="row"><button class="text-button" data-preset="today">今天</button><button class="text-button" data-preset="tomorrow">明天</button><button class="text-button" data-preset="nextweek">下周一</button><label class="hint push"><input type="checkbox" id="preciseTime" '+(precise?'checked':'')+'> 精确时间</label></div><div class="form-two"><label class="form-label">计划开始<input class="input" type="'+(precise?'datetime-local':'date')+'" id="planStart" value="'+E(a.slice(0,precise?16:10))+'"></label><label class="form-label">计划截止<input class="input" type="'+(precise?'datetime-local':'date')+'" id="planEnd" value="'+E(b.slice(0,precise?16:10))+'"></label></div><p class="hint">这是计划时间，不会计入执行用时。没有日期也可以开始执行。</p><div id="planScheduleConflict" hidden></div></div>',footer:'<button class="button" id="clearPlan">不安排日期</button><button class="button primary" id="savePlan">保存安排</button>',onClose:()=>{closing=true;epoch++;prompt?.cancel();return true;},onMount:d=>{
  prompt=L.createSchedulePrompt(d,'#planScheduleConflict');const invalidate=()=>{epoch++;prompt.cancel();};
  const restore=()=>{d.q('#preciseTime').checked=precise;for(const[selector,value]of [['#planStart',a],['#planEnd',b]]){const input=d.q(selector);input.type=precise?'datetime-local':'date';input.value=value.slice(0,precise?16:10);}};restore();
  for(const selector of ['#planStart','#planEnd'])d.on(selector,'input',invalidate);
  d.on('#preciseTime','change',e=>{invalidate();for(const sel of ['#planStart','#planEnd']){const input=d.q(sel),val=input.value;input.type=e.target.checked?'datetime-local':'date';input.value=val?(e.target.checked?val.slice(0,10)+(sel==='#planStart'?'T09:00':'T'+defaultEnd):val.slice(0,10)):'';}});
  d.element.addEventListener('click',e=>{const btn=e.target.closest('[data-preset]');if(!btn)return;invalidate();const date=btn.dataset.preset==='today'?C.localDay():btn.dataset.preset==='tomorrow'?C.plusDays(C.localDay(),1):C.plusDays(C.weekDays(C.localDay())[0],7);for(const sel of ['#planStart','#planEnd'])d.q(sel).value=date+(d.q('#preciseTime').checked?(sel==='#planStart'?'T09:00':'T'+defaultEnd):'');});
  async function save(clear){
   const useTime=d.q('#preciseTime').checked,ps=d.q('#planStart').value,pd=d.q('#planEnd').value,start=clear?null:ps?(useTime?C.planDate(ps,a,false):ps+'T00:00:00Z'):null,end=clear?null:pd?(useTime?C.planDate(pd,b,true):pd+'T23:59:00Z'):null;
   const current=++epoch,active=()=>!closing&&current===epoch;prompt.cancel();
   try{const saved=await L.saveTaskSchedule(id,{'计划开始时间':{date:start},'计划截止时间':{date:end}},t,{present:plan=>prompt.present(plan),isActive:active});if(!saved){if(active())restore();return;}await d.close();L.toast(clear?'已移到未安排':'安排已保存');}finally{if(current===epoch)prompt.clear();}
  }
  d.on('#savePlan','click',e=>L.run(()=>save(false).catch(err=>{d.error(err);throw err;}),e.currentTarget));d.on('#clearPlan','click',e=>L.run(()=>save(true),e.currentTarget));
 }});return d;
};
L.choosePriority=function(id){const t=L.find(id);const d=L.dialog({title:'优先级',body:'<div class="choice-grid">'+L.taskPriorities.map(p=>'<button data-priority="'+p+'" class="'+((t['优先级']||'')===p?'on':'')+'">'+(p||'不设优先级')+'</button>').join('')+'</div>',onMount:d=>d.element.addEventListener('click',e=>{const b=e.target.closest('[data-priority]');if(b)L.run(async()=>{await L.store.patch('tasks',id,{'优先级':{select:b.dataset.priority||null}},t);d.close();},b);})});};
L.openTags=function(id){const d=L.dialog({title:'任务标签',body:'<div id="tagChoices" class="choice-grid"></div><form id="addTagForm" class="inline-new"><input class="input" id="newTagName" aria-label="新标签名称" placeholder="添加一个标签" maxlength="40"><button class="button" type="submit">添加</button></form>',onMount:d=>{function paint(){d.q('#tagChoices').innerHTML=L.store.data.tags.map(t=>{const name=t['标签名称'];return '<button data-tag-name="'+E(name)+'" class="'+(L.tags(id).includes(name)?'on':'')+'">'+E(name)+(L.tags(id).includes(name)?' ✓':'')+'</button>';}).join('')||'<p class="hint">用一两个标签就好。</p>';}paint();d.element.addEventListener('click',e=>{const b=e.target.closest('[data-tag-name]');if(b)L.run(async()=>{const link=L.store.data.links.find(l=>l['任务ID']===id&&l['标签名称']===b.dataset.tagName);if(link)await L.store.removeLink(C.id(link));else await L.store.addTag(id,b.dataset.tagName);paint();},b);});d.on('#addTagForm','submit',e=>{e.preventDefault();L.run(async()=>{const value=d.q('#newTagName').value.trim();if(!value)return;await L.store.addTag(id,value);d.q('#newTagName').value='';paint();},d.q('#addTagForm button'));});}});};
L.statusMenu=function(id){const t=L.find(id);L.dialog({title:'切换任务状态',body:'<div class="menu-list">'+C.STATUS.map((s,i)=>'<button class="menu-item" data-status="'+s+'"><i class="status-dot '+L.statusClass(s)+'"></i>'+C.LABEL[i]+(s===t['任务状态']?'<small>当前状态</small>':'')+'</button>').join('')+'</div><p class="hint" style="margin-top:12px">开始时计入执行用时；暂停、完成或结束时停止。未完成的结束会单独标明。</p>',onMount:d=>d.element.addEventListener('click',e=>{const b=e.target.closest('[data-status]');if(b){d.close();L.changeStatus(id,b.dataset.status);}})});};
L.taskMore=function(id){const t=L.find(id);if(!t)return;L.dialog({title:'事项属性与操作',body:'<div class="menu-list">'+(L.store.schemaHasTaskField?.('任务归属')?'<button class="menu-item" data-choice="area">'+icon('folder',16)+'归属分类<small>'+E(t['任务归属']||'未分类')+'</small></button>':'')+(L.store.schemaHasTaskField?.('任务分配方式')?'<button class="menu-item" data-choice="mode">'+icon('layers',16)+'推进方式<small>'+(C.taskDayMode(t)==='ongoing'?'持续多天':'一次性')+'</small></button>':'')+'<button class="menu-item" data-choice="priority">'+icon('arrowUp',16)+'优先级<small>'+E(t['优先级']||'中')+'</small></button>'+(L.store.schemaHasTaskField?.('最后期限')?'<button class="menu-item" data-choice="deadline">'+icon('clock',16)+'设置截止日<small>'+E(C.day(t['最后期限'])||'未设')+'</small></button>':'')+'<button class="menu-item" data-choice="tags">'+icon('tag',16)+'管理标签<small>'+E(L.tags(id).join(' · ')||'无')+'</small></button><button class="menu-item" data-choice="step">'+icon('target',16)+'设置下一步</button><button class="menu-item" data-choice="sub">'+icon('subtask',16)+'添加子任务</button><button class="menu-item" data-choice="time">'+icon('clock',16)+'查看 / 补记时间明细</button><button class="menu-item" data-choice="parent">'+icon('folder',16)+'调整所属主任务</button><button class="menu-item" data-choice="copy">'+icon('copy',16)+'导出 Markdown</button><button class="menu-item danger-text" data-choice="trash">'+icon('trash',16)+'移入回收站<small>可恢复</small></button></div>',onMount:d=>d.element.addEventListener('click',async e=>{const b=e.target.closest('[data-choice]');if(!b)return;await d.close();const c=b.dataset.choice;if(c==='area')L.cycleTaskArea(id);if(c==='mode')L.toggleTaskMode(id);if(c==='priority')L.choosePriority(id);if(c==='deadline')L.openTaskDeadline(id);if(c==='tags')L.openTags(id);if(c==='step')L.openNextStep?.(id);if(c==='sub')L.newTaskDialog({parent:id});if(c==='time')L.openTimeDetail(id);if(c==='parent')L.pickParent(id);if(c==='copy')L.exportTask(id);if(c==='trash')L.run(()=>L.deleteTask(id));})});};
L.pickParent=function(id){
 const t=scheduleCopy(L.find(id)),excluded=[id,...C.descendants(id,L.store.data.tasks)],candidates=L.tasks().filter(x=>!excluded.includes(C.id(x)));let prompt,closing=false,epoch=0;
 return L.dialog({title:'所属任务',body:'<div class="form-stack"><input class="input" type="search" id="parentFilter" placeholder="搜索主任务…" aria-label="筛选主任务"><label class="form-label">选择主任务<select class="input" id="parentChoice"><option value="">不归属于其他任务</option>'+candidates.map(x=>'<option value="'+E(C.id(x))+'" '+(t['父任务ID']===C.id(x)?'selected':'')+'>'+E(x['任务标题'])+'</option>').join('')+'</select></label><div id="parentScheduleConflict" hidden></div><p class="hint">不会自动改变子任务的时间和状态。</p></div>',footer:'<button class="button primary" id="parentSave">保存</button>',onMount:d=>{
  prompt=L.createSchedulePrompt(d,'#parentScheduleConflict');d.on('#parentChoice','change',()=>{epoch++;prompt.cancel();});
  d.on('#parentFilter','input',e=>{const q=e.target.value.trim().toLocaleLowerCase(),sel=d.q('#parentChoice'),cur=sel.value;sel.innerHTML='<option value="">不归属于其他任务</option>'+candidates.filter(x=>!q||(x['任务标题']||'').toLocaleLowerCase().includes(q)||C.id(x)===cur).map(x=>'<option value="'+E(C.id(x))+'" '+(cur===C.id(x)?'selected':'')+'>'+E(x['任务标题'])+'</option>').join('');});
  d.on('#parentSave','click',e=>L.run(async()=>{
   const parent=d.q('#parentChoice').value,current=++epoch;prompt.cancel();const latest=await L.store.read();if(parent&&[id,...C.descendants(id,latest.tasks)].includes(parent))throw Error('不能把任务移动到自己的后代中');
   try{const saved=await L.saveTaskSchedule(id,{'父任务ID':{text:parent},'任务类型':{select:parent?'子任务':'主任务'}},t,{present:plan=>prompt.present(plan),isActive:()=>!closing&&current===epoch});if(saved)await d.close();else if(!closing&&current===epoch)d.q('#parentChoice').value=t['父任务ID']||'';}finally{if(current===epoch)prompt.clear();}
  },e.currentTarget));
 },onClose:()=>{closing=true;epoch++;prompt?.cancel();}});
};
L.openCreationSheet=function({date='',parent='',start='',end='',dayTask=false,area:initialArea,category:initialCategory=''}={}){
 const taskKey='newtask.'+(parent||'root'),noteKey='newnote.root',key='newrecord.'+(dayTask?'day.'+date:parent||'root'),oldTask=dayTask?{}:L.read(taskKey,{}),oldNote=parent||dayTask?{}:L.read(noteKey,{}),legacyKey=L.read(key)?null:oldTask.body||oldTask.title?taskKey:oldNote.body?noteKey:null,legacy=legacyKey===taskKey?oldTask:oldNote;
 const byDay=!!L.dayPlanningEnabled?.()&&!start,today=C.localDay(),tomorrow=C.plusDays(today,1);
 const seed={body:legacy===oldTask?C.taskContent({'任务标题':oldTask.title,'任务详情':oldTask.body}):oldNote.body||'',category:initialCategory||(legacy===oldTask?'待办':oldNote.category||'待办'),estimate:C.taskEstimateMinutes({'预计时长':legacy.estimate}),parent,priority:'中',area:initialArea??L.read?.('lastTaskArea','')??'',dayMode:'single',assignDate:date,deadline:''},draft=L.creationDraft(key,seed),categories=['待办','灵感','记录','引用'];
 const saved=draft.values,planned=!!(date&&start),toMin=value=>{const[h,m]=value.split(':').map(Number);return h*60+m;},selectedDuration=planned&&end?toMin(end)-toMin(start):0,estimate=C.taskEstimateMinutes({'预计时长':selectedDuration>0?selectedDuration:saved.estimate}),content=saved.body||'';
 let category=parent||dayTask||!(initialCategory||saved.category)?'待办':categories.includes(initialCategory||saved.category)?(initialCategory||saved.category):'记录';
 let priority=L.taskPriorities.includes(saved.priority)?saved.priority:'中',area=initialArea??saved.area??'',dayMode=saved.dayMode==='ongoing'?'ongoing':'single',assignDate=date||saved.assignDate||'',deadline=saved.deadline||'';
 let editor,submission=null,prompt,closing=false,epoch=0,capture=()=>true,cleanup=()=>{};
 const hasArea=!!L.store.schemaHasTaskField?.('任务归属'),hasMode=!!L.store.schemaHasTaskField?.('任务分配方式'),hasDeadline=!!L.store.schemaHasTaskField?.('最后期限');
 const quickBar=byDay?'<div class="creation-quick-props" id="creationQuickProps"><div class="creation-prop-group"><span class="creation-prop-label">安排</span><div class="segmented" role="group" aria-label="安排日期"><button type="button" data-quick-date="">待分配</button><button type="button" data-quick-date="'+today+'">今天</button><button type="button" data-quick-date="'+tomorrow+'">明天</button></div><input type="date" class="input creation-date-input" id="creationAssignDate" aria-label="自选日期" min="'+today+'" value="'+E(assignDate)+'"></div><div class="creation-prop-group"><span class="creation-prop-label">优先</span><div class="segmented" role="group" aria-label="优先级">'+L.taskPriorities.map(p=>'<button type="button" data-quick-priority="'+p+'">'+p+'</button>').join('')+'</div></div>'+(hasArea?'<div class="creation-prop-group"><span class="creation-prop-label">归属</span><div class="segmented" role="group" aria-label="任务归属">'+[['','未分'],['个人','个人'],['工作','工作']].map(([v,n])=>'<button type="button" data-quick-area="'+v+'">'+n+'</button>').join('')+'</div></div>':'')+(hasMode?'<div class="creation-prop-group"><span class="creation-prop-label">属性</span><div class="segmented" role="group" aria-label="任务属性"><button type="button" data-quick-mode="single">一次性</button><button type="button" data-quick-mode="ongoing">持续多天</button></div></div>':'')+(hasDeadline?'<div class="creation-prop-group"><span class="creation-prop-label">截止</span><input type="date" class="input creation-date-input" id="creationDeadline" aria-label="截止日" value="'+E(deadline)+'"></div>':'')+'</div>':'';
 const d=L.dialog({title:dayTask?'新建到 '+date:parent?'添加子任务':'记一条',wide:true,body:'<div class="creation-controls-row"><div class="record-category-control"'+(dayTask||parent?' hidden':'')+'><div class="record-category-label"><strong>'+icon('layers',14)+'记录分类</strong></div><div class="record-category-options" role="group" aria-label="记录分类">'+categories.map((name,i)=>'<button type="button" data-record-category="'+i+'" '+(parent&&i?'disabled':'')+'>'+icon(['inbox','spark','note','quote'][i],13)+E(name)+'</button>').join('')+'</div></div><div class="task-duration-control" id="newRecordDuration"'+(byDay?' hidden':'')+'><label for="newTaskDuration"><span>'+icon('timer',14)+'计划干多久</span><output id="newTaskDurationLabel" for="newTaskDuration"></output></label><input type="range" id="newTaskDuration" min="10" max="480" step="10" value="'+estimate+'" aria-describedby="newTaskTiming"><div class="duration-scale"><span>10 分钟</span><span>8 小时</span></div></div></div>'+quickBar+'<div class="form-stack"><div class="creation-content-label"><strong>'+icon('edit',14)+'写下内容</strong><span>首行为标题 · Ctrl / ⌘ Enter 直接保存</span></div><div id="newTaskEditorHost" class="live-md-editor creation-editor"></div><p class="hint task-timing-hint" id="newTaskTiming"></p><div id="newTaskScheduleConflict" hidden></div></div>',footer:'<button type="button" class="button outline push-left" id="newTaskCanvas">'+icon('layers',15)+'画布拆解</button><button class="button primary" id="newTaskSave">'+(dayTask?'加入这天':'添加')+'</button>',onMount:d=>{
  const q=s=>d.q(s),attachments=window.OneDayLiteAttachments?.create(L.store);prompt=L.createSchedulePrompt(d,'#newTaskScheduleConflict');
  q('#newTaskDuration').value=String(estimate);
  const timing=minutes=>{if(!planned)return byDay?(assignDate?{assignDate}:{}):date&&L.dayPlanningEnabled?.()?{assignDate:date}:{};const total=toMin(start)+minutes;return{date,start,endDate:C.plusDays(date,Math.floor(total/1440)),end:scheduleTime(total%1440)};};
  function persist(){const saved=draft.set({body:editor?.getValue()??content,category,estimate:Number(q('#newTaskDuration').value),parent,priority,area,dayMode,assignDate,deadline});if(saved!==false&&legacyKey&&C.same(L.read(legacyKey,{}),legacy))L.remove(legacyKey);return saved;}
  function paint(){const minutes=Number(q('#newTaskDuration').value),plan=timing(minutes),actionable=category==='待办';q('#newRecordDuration').hidden=!actionable||byDay;const qp=q('#creationQuickProps');if(qp)qp.hidden=!actionable;q('#newTaskCanvas').hidden=!actionable;d.root.dataset.category=category;d.qa('[data-record-category]').forEach(button=>{const on=Number(button.dataset.recordCategory)===categories.indexOf(category);button.classList.toggle('on',on);button.setAttribute('aria-pressed',String(on));});d.qa('[data-quick-date]').forEach(b=>{const on=b.dataset.quickDate===assignDate;b.classList.toggle('on',on);b.setAttribute('aria-pressed',String(on));});d.qa('[data-quick-priority]').forEach(b=>{const on=b.dataset.quickPriority===priority;b.classList.toggle('on',on);b.setAttribute('aria-pressed',String(on));});d.qa('[data-quick-area]').forEach(b=>{const on=b.dataset.quickArea===area;b.classList.toggle('on',on);b.setAttribute('aria-pressed',String(on));});d.qa('[data-quick-mode]').forEach(b=>{const on=b.dataset.quickMode===dayMode;b.classList.toggle('on',on);b.setAttribute('aria-pressed',String(on));});const dateInput=q('#creationAssignDate');if(dateInput&&dateInput.value!==assignDate)dateInput.value=assignDate;q('#newTaskDurationLabel').textContent=C.duration(minutes*60000);q('#newTaskDuration').setAttribute('aria-valuetext',C.duration(minutes*60000));q('#newTaskSave').textContent=!actionable?'保存记录':byDay&&assignDate?(assignDate===today?'加入今天':assignDate===tomorrow?'加入明天':'加入 '+assignDate.slice(5)):(dayTask?'加入这天':'添加');q('#newTaskTiming').textContent=!actionable?'添加到记录库 · 需要行动时可转为待办':planned?'安排在 '+date+' '+start+' → '+(plan.endDate!==date?plan.endDate+' ':'')+plan.end:assignDate?'安排在 '+assignDate+(deadline?' · 截止 '+deadline:''):'添加到待办，随时可以安排。';}
  editor=window.OneDayLiteEditor?.mount(q('#newTaskEditorHost'),{value:content,attachments,owner:{type:'task-draft',id:parent||'root'},placeholder:'第一行写任务标题，下面自由补充步骤、清单或图片…',onError:e=>L.toast(e.message,null,true),onChange:persist});const surface=q('#newTaskEditorHost [data-live-md]');if(surface)surface.id='newTaskBody';
  d.on('#newTaskDuration','input',()=>{epoch++;prompt.cancel();paint();persist();});
  d.on('#creationAssignDate','change',e=>{assignDate=e.target.value||'';paint();persist();});
  d.on('#creationDeadline','change',e=>{deadline=e.target.value||'';paint();persist();});
  d.element.addEventListener('click',event=>{
   const button=event.target.closest('[data-record-category]');if(button&&!button.disabled){category=categories[Number(button.dataset.recordCategory)];epoch++;prompt.cancel();paint();persist();return;}
   const qd=event.target.closest('[data-quick-date]');if(qd){assignDate=qd.dataset.quickDate;paint();persist();return;}
   const qp=event.target.closest('[data-quick-priority]');if(qp){priority=qp.dataset.quickPriority;paint();persist();return;}
   const qa=event.target.closest('[data-quick-area]');if(qa){area=qa.dataset.quickArea;if(L.taskAreas.includes(area))L.save?.('lastTaskArea',area);paint();persist();return;}
   const qm=event.target.closest('[data-quick-mode]');if(qm){dayMode=qm.dataset.quickMode;paint();persist();return;}
  });
  capture=()=>{editor?.flush();return persist();};const unregister=L.registerDraftSource?.({flushLocal:capture,isDirty:()=>draft.dirty||!!submission});let disposed=false;
  cleanup=()=>{if(disposed)return;closing=true;epoch++;prompt.cancel();capture();editor?.destroy();draft.dispose();unregister?.();disposed=true;};
  function acknowledge(submitted){capture();const clean=draft.acknowledge(submitted);if(clean&&legacyKey&&C.same(L.read(legacyKey,{}),legacy))L.remove(legacyKey);return clean;}
  const submit=()=>{if(submission)return submission;const operation=L.run(async()=>{
   await editor?.whenReady?.();capture();const submitted=scheduleCopy(draft.values);if(!submitted.body.trim())throw Error('先写下内容');const current=++epoch;prompt.cancel();let result;
   const taskPayload={title:C.taskTitle(submitted.body),body:submitted.body,estimate:submitted.estimate,parent,priority:submitted.priority||'中',...(hasArea?{area:submitted.area||''}:{}),...(hasMode?{dayMode:submitted.dayMode||'single'}:{}),...(hasDeadline&&submitted.deadline?{deadline:submitted.deadline}:{}),...timing(submitted.estimate)};
   try{result=submitted.category==='待办'?await L.createScheduledTask(taskPayload,{present:plan=>prompt.present(plan),isActive:()=>!closing&&current===epoch}):await L.store.createNote(submitted.body,submitted.category);if(!result)return;}
   catch(error){if(error.createdTask&&acknowledge(submitted)){cleanup();await d.close(true);}throw error;}
   finally{if(current===epoch)prompt.clear();}
   await editor?.whenReady?.();const clean=acknowledge(submitted);if(clean){cleanup();await d.close(true);}L.toast(clean?(assignDate&&submitted.category==='待办'?'已加入 '+assignDate:'已添加到记录库'):'已添加，后续输入保留为新草稿',dayTask?null:{label:'打开',run:()=>submitted.category==='待办'?L.openTask(C.id(result)):L.openNote(C.id(result))});
  },q('#newTaskSave')).finally(()=>{if(submission===operation)submission=null;});submission=operation;return submission;};
  d.on('#newTaskCanvas','click',async()=>{
   if(category!=='待办'||submission)return;
   const minutes=Number(q('#newTaskDuration').value),title=C.taskTitle(editor?.getValue()??content);
   await d.close();if(!d.element.isConnected)L.newCanvasTask({title,parent,estimate:minutes,priority,area,dayMode,...(deadline?{deadline}:{}),...timing(minutes)},{dayTask});
  });
  d.on('#newTaskSave','click',submit);d.on('#newTaskEditorHost','keydown',event=>{if(event.key==='Enter'&&(event.ctrlKey||event.metaKey)&&!event.isComposing){event.preventDefault();submit();}});paint();
  // Stay in the opening activation event so touch browsers can present a keyboard.
  editor?.focus();
 },onClose:async()=>{closing=true;epoch++;prompt?.cancel();capture();await editor?.whenReady?.();if(submission)await submission;if(capture()===false&&draft.dirty){closing=false;L.toast('浏览器无法保留未提交草稿。请先添加或复制内容，再关闭。',null,true);return false;}cleanup();return true;}});
 d.element.classList.add('creation-sheet-backdrop');d.root.classList.add('creation-sheet');return d;
};
L.openQuickTask=function({date='',parent='',area:initialArea,dayTask=false,allowCategory=false,category:initialCat=''}={}){
 const today=C.localDay(),tomorrow=C.plusDays(today,1),hasArea=!!L.store.schemaHasTaskField?.('任务归属'),hasMode=!!L.store.schemaHasTaskField?.('任务分配方式'),hasDeadline=!!L.store.schemaHasTaskField?.('最后期限');
 let kind=allowCategory&&initialCat&&initialCat!=='待办'?'note':'task',assignDate=date||(dayTask?today:''),area=initialArea??(L.read?.('lastTaskArea','')||''),priority='中',dayMode='ongoing',deadline='';
 const d=L.dialog({title:dayTask?'新建到 '+(date===today?'今天':date):parent?'添加衍生 / 子任务':'记一件事',body:'<div class="quick-create-card">'+
  (allowCategory&&!dayTask&&!parent?'<div class="segmented" role="group" aria-label="记录类型"><button type="button" class="'+(kind==='task'?'on':'')+'" data-qc-kind="task">事项</button><button type="button" class="'+(kind==='note'?'on':'')+'" data-qc-kind="note">随手记</button><button type="button" data-qc-kind="diagram">画布</button></div>':'')+
  '<input type="text" class="quick-create-title" data-qc-title placeholder="'+(kind==='note'?'写下一句想法或资料…':'这件事是什么？回车直接记下')+'" maxlength="300" autofocus>'+
  '<section class="qc-matches" data-qc-matches aria-label="相似任务" hidden></section>'+
  '<div class="quick-create-pills" data-qc-task-only>'+
   '<div class="segmented" role="group" aria-label="安排"><button type="button" data-qc-date="'+today+'">今天</button><button type="button" data-qc-date="'+tomorrow+'">明天</button><button type="button" data-qc-date="">暂不排期</button></div>'+
   (hasArea?'<div class="segmented" role="group" aria-label="归属"><button type="button" data-qc-area="工作">工作</button><button type="button" data-qc-area="个人">个人</button><button type="button" data-qc-area="">未分</button></div>':'')+
  '</div>'+
  '<details class="quick-create-more" data-qc-task-only><summary>补充脉络步骤、截止日或更多属性（选填）</summary><div class="form-stack">'+
   '<textarea class="input" rows="3" data-qc-steps placeholder="每行一步，如：&#10;联系 @小林 确认接口&#10;整理测试清单"></textarea>'+
   '<div class="quick-create-pills">'+
    '<div class="segmented" role="group" aria-label="优先级">'+L.taskPriorities.map(p=>'<button type="button" data-qc-priority="'+p+'">'+p+'优先</button>').join('')+'</div>'+
    (hasMode?'<div class="segmented" role="group" aria-label="周期"><button type="button" data-qc-mode="ongoing">持续推进</button><button type="button" data-qc-mode="single">当日完成</button></div>':'')+
    (hasDeadline?'<input type="date" class="input creation-date-input" data-qc-deadline aria-label="截止日" title="截止日">':'')+
   '</div></div></details>'+
  '<textarea class="input" rows="4" data-qc-note-body placeholder="详细内容…" hidden></textarea>'+
 '</div>',footer:'<button type="button" class="button outline push-left" data-qc-save-open>记下并写脉络</button><button type="button" class="button primary" data-qc-save>记下</button>',onMount:d=>{
  const titleInput=d.q('[data-qc-title]'),stepsInput=d.q('[data-qc-steps]'),noteBody=d.q('[data-qc-note-body]');
  const matches=d.q('[data-qc-matches]');
  let matchTimer;
  function showMatches(){
   clearTimeout(matchTimer);
   const rows=kind==='task'?C.similarTasks(L.tasks(),titleInput.value,area):[];
   matches.hidden=!rows.length;
   if(!rows.length)return;
   const target=assignDate||today;
   matches.innerHTML='<div class="qc-caption" role="status">相似任务 · '+rows.length+'　仍可直接新建</div>'+rows.map(t=>{
    const status=t['任务状态'],closed=C.terminal(status),ongoing=C.taskDayMode(t)==='ongoing';
    const scheduled=C.assignedDay(t,today)||C.day(t['计划开始时间']);
    const already=C.activeAssignedDays(t).includes(target)||C.onDay(t,target);
    const when=closed?C.completedDay(t):scheduled||'未安排';
    const info=[t['任务归属'],L.statusLabel(status),!closed&&ongoing?'持续':'',when].filter(Boolean).join(' · ');
    const label=(scheduled&&!ongoing?'移到':'加入')+(target===today?'今天':target.slice(5));
    return '<div class="qc-match" data-match-id="'+E(C.id(t))+'">'+
     '<button type="button" class="qc-open" data-match="open"><strong>'+E(t['任务标题'])+'</strong><small>'+E(info)+'</small></button>'+
     (!closed&&L.dayPlanningEnabled?.()?'<button type="button" class="button" data-match="'+(already?'progress':'assign')+'">'+(already?'记推进':label)+'</button>':'')+
     '</div>';
   }).join('');
  }
  function queueMatches(){
   clearTimeout(matchTimer);
   matchTimer=setTimeout(()=>{if(d.element.isConnected)showMatches();},180);
  }
  titleInput.addEventListener('compositionstart',()=>clearTimeout(matchTimer));
  titleInput.addEventListener('compositionend',queueMatches);
  titleInput.addEventListener('input',e=>{if(!e.isComposing)queueMatches();});
  matches.addEventListener('click',e=>{
   const btn=e.target.closest('[data-match]');
   if(!btn)return;
   const id=btn.closest('[data-match-id]').dataset.matchId;
   L.run(async()=>{
    const task=L.find(id);
    if(!task||task['回收站'])return showMatches();
    if(btn.dataset.match==='open')return L.openTask(id);
    if(btn.dataset.match==='progress')return L.openProgress(id,today);
    const target=assignDate||today;
    const old=C.assignedDay(task,today)||C.day(task['计划开始时间']);
    if(old&&old!==target&&C.taskDayMode(task)!=='ongoing'&&
     !await L.confirm('移动已有任务','将「'+task['任务标题']+'」从 '+old+' 移到 '+target+'？','确认移动'))return;
    if(stepsInput.value.trim()&&!await L.confirm('使用已有任务','本次填写的新步骤不会合并到旧任务，继续安排吗？','继续安排'))return;
    if(await L.assignTaskDay(id,target,{moveTimed:true})){
     await d.close(true);
     L.toast('已安排到 '+target,{label:'记推进',run:()=>L.openProgress(id,today)});
    }
   },btn);
  });
  const paint=()=>{
   showMatches();
   const isNote=kind==='note';
   d.qa('[data-qc-kind]').forEach(b=>b.classList.toggle('on',b.dataset.qcKind===kind));
   d.qa('[data-qc-task-only]').forEach(el=>el.hidden=isNote);
   noteBody.hidden=!isNote;
   d.q('[data-qc-save-open]').hidden=isNote;
   titleInput.placeholder=isNote?'随手记标题或第一句…':'这件事是什么？回车直接记下';
   d.qa('[data-qc-date]').forEach(b=>b.classList.toggle('on',b.dataset.qcDate===assignDate));
   d.qa('[data-qc-area]').forEach(b=>b.classList.toggle('on',b.dataset.qcArea===area));
   d.qa('[data-qc-priority]').forEach(b=>b.classList.toggle('on',b.dataset.qcPriority===priority));
   d.qa('[data-qc-mode]').forEach(b=>b.classList.toggle('on',b.dataset.qcMode===dayMode));
  };
  const submit=async(openAfter=false)=>{
   const title=titleInput.value.trim();
   if(!title){titleInput.focus();return d.error(kind==='note'?'先写下内容':'先写下这件事的名称');}
   if(kind==='note'){
    const full=noteBody.value.trim()?title+'\n\n'+noteBody.value.trim():title;
    const n=await L.store.createNote(full,initialCat&&initialCat!=='待办'?initialCat:'灵感');
    await d.close(true);L.toast('已记下',{label:'打开',run:()=>L.openNote(C.id(n))});return;
   }
   const rawSteps=(stepsInput?.value||'').split('\n').map(s=>s.trim()).filter(Boolean);
   const body=rawSteps.length?title+'\n\n'+rawSteps.map(s=>/^\s*[-*+]/.test(s)?s:'- [ ] '+s).join('\n'):title;
   if(area&&L.taskAreas.includes(area))L.save?.('lastTaskArea',area);
   const created=await L.createScheduledTask({title,body,parent,priority,...(hasArea?{area}:{}),...(hasMode?{dayMode}:{}),...(assignDate?{assignDate}:{}),...(hasDeadline&&deadline?{deadline}:{})});
   if(!created)return;
   await d.close(true);
   if(openAfter)L.openTask(C.id(created));
   else L.toast(assignDate?'已记入 '+(assignDate===today?'今天':assignDate):'已记下',{label:'写脉络',run:()=>L.openTask(C.id(created))});
  };
  d.element.addEventListener('click',e=>{
   const k=e.target.closest('[data-qc-kind]');if(k){if(k.dataset.qcKind==='diagram'){d.close(true);L.newDiagram();return;}kind=k.dataset.qcKind;paint();titleInput.focus();return;}
   const qd=e.target.closest('[data-qc-date]');if(qd){assignDate=qd.dataset.qcDate;paint();return;}
   const qa=e.target.closest('[data-qc-area]');if(qa){area=qa.dataset.qcArea;paint();return;}
   const qp=e.target.closest('[data-qc-priority]');if(qp){priority=qp.dataset.qcPriority;paint();return;}
   const qm=e.target.closest('[data-qc-mode]');if(qm){dayMode=qm.dataset.qcMode;paint();return;}
  });
  d.on('[data-qc-deadline]','change',e=>{deadline=e.target.value||'';});
  d.on('[data-qc-save]','click',e=>L.run(()=>submit(false),e.currentTarget));
  d.on('[data-qc-save-open]','click',e=>L.run(()=>submit(true),e.currentTarget));
  titleInput.addEventListener('keydown',e=>{if(e.key==='Enter'&&!e.isComposing){e.preventDefault();L.run(()=>submit(e.ctrlKey||e.metaKey),d.q('[data-qc-save]'));}});
  stepsInput?.addEventListener('keydown',e=>{if(e.key==='Enter'&&(e.ctrlKey||e.metaKey)&&!e.isComposing){e.preventDefault();L.run(()=>submit(false),d.q('[data-qc-save]'));}});
  paint();titleInput.focus({preventScroll:true});
 }});
 return d;
};
 const defaultCreationSheet=L.openCreationSheet;
 L.newTaskDialog=function(opts={}){return opts.start||L.openCreationSheet!==defaultCreationSheet?L.openCreationSheet(opts):L.openQuickTask(opts);};
L.openTimeDetail=function(id){const t=L.find(id),time=L.time(id),logs=L.store.data.logs.filter(l=>l['任务ID']===id).sort((a,b)=>String(b['开始时间']).localeCompare(String(a['开始时间'])));const partial=L.read('repair.'+id);
 const d=L.dialog({title:'时间明细',wide:true,body:'<div class="time-strip"><div><div class="time-strip-label">累计执行 · 进行中区间已去重</div><div class="time-strip-number" data-time="'+E(id)+'" data-format="clock">'+C.clock(time.doing)+'</div></div><div class="push hint">暂停 '+C.duration(time.paused)+'<br>任务历时 '+C.duration(time.elapsed)+'</div></div><p class="hint">只按状态记录统计。离开页面不会自动暂停；等待与暂停不计入执行用时。日志显示为当前设备时区，历史用时字段的小时值不作为计算依据。</p>'+(time.issues.length?'<div class="callout warning" style="margin-top:12px">'+time.issues.map(E).join('<br>')+'</div>':'')+(partial?'<div class="callout error" style="margin-top:12px">上次状态已保存，但有一段时间未写入。<button class="text-button" id="repairSegment">补记这段</button></div>':'')+'<div id="timeLogList" style="margin-top:14px">'+(!C.terminal(t['任务状态'])?'<div class="log-item"><span class="log-dot status-dot '+L.statusClass(t['任务状态'])+'"></span><div class="log-item-main"><div class="log-title">'+L.statusLabel(t['任务状态'])+' <span class="badge-outline">当前</span></div><div class="log-dates">'+E(L.dateText(t['状态开始时间'],true))+' → 现在</div></div>'+(t['任务状态']==='进行中'?'<button class="text-button" id="correctCurrent">修正本次</button>':'')+'</div>':'')+logs.map(l=>{const start=C.stamp(l['开始时间']),end=C.stamp(l['结束时间']),valid=Number.isFinite(start)&&Number.isFinite(end)&&end>start;return '<div class="log-item"><span class="log-dot status-dot '+L.statusClass(l['状态'])+'"></span><div class="log-item-main"><div class="log-title">'+L.statusLabel(l['状态'])+'<span class="log-duration">'+(valid?C.duration(end-start):'未闭合 / 待核对')+'</span></div><div class="log-dates">'+E(L.dateText(l['开始时间'],true))+' → '+(l['结束时间']?E(L.dateText(l['结束时间'],true)):'未关闭')+'</div></div><button class="text-button" data-edit-log="'+E(C.id(l))+'">修改</button></div>';}).join('')+(!logs.length&&C.terminal(t['任务状态'])?'<div class="empty-small">还没有可统计的状态日志。以前做过的工作可以补记。</div>':'')+'</div>',footer:'<button class="button" id="exportTime">'+icon('download',14)+'导出明细</button><button class="button primary" id="addTime">'+icon('plus',14)+'补记一段</button>',onMount:d=>{
 d.on('#addTime','click',()=>L.openLogForm(id,{},()=>{d.close();L.openTimeDetail(id);}));d.on('#exportTime','click',()=>L.exportTime(id));d.on('#correctCurrent','click',()=>L.correctCurrent(id,()=>{d.close();L.openTimeDetail(id);}));d.on('#repairSegment','click',()=>L.openLogForm(id,partial,()=>{d.close();L.openTimeDetail(id);}));d.element.addEventListener('click',e=>{const b=e.target.closest('[data-edit-log]');if(b){const log=logs.find(l=>C.id(l)===b.dataset.editLog);if(!log['结束时间']&&log['状态']===t['任务状态']&&C.stamp(log['开始时间'])===C.stamp(t['状态开始时间'])){if(t['任务状态']==='进行中')L.correctCurrent(id,()=>{d.close();L.openTimeDetail(id);});else L.toast('这是当前状态的起点，请先切换状态使其闭合。');return;}L.openLogForm(id,{id:C.id(log),status:log['状态'],start:log['开始时间'],end:log['结束时间'],base:log},()=>{d.close();L.openTimeDetail(id);});}});
 }});};
L.openLogForm=function(id,preset={},after){const end=preset.end||new Date().toISOString(),start=preset.start||new Date(Date.now()-30*60000).toISOString();const d=L.dialog({title:preset.id?'修正时间记录':'补记执行时间',body:'<div class="form-stack"><label class="form-label">这段时间的状态<select class="input" id="logStatus">'+C.STATUS.map(s=>'<option value="'+s+'" '+(s===(preset.status||'进行中')?'selected':'')+'>'+L.statusLabel(s)+'</option>').join('')+'</select></label><div class="form-two"><label class="form-label">实际开始<input class="input" type="datetime-local" id="logStart" value="'+C.toLocal(start)+'"></label><label class="form-label">实际结束<input class="input" type="datetime-local" id="logEnd" value="'+C.toLocal(end)+'"></label></div><div class="hint">按当前设备时区填写。补记仅影响时间明细，不会改变任务当前状态；与已有执行记录重叠的部分不会重复计入。</div></div>',footer:'<button class="button primary" id="saveLog">保存时间记录</button>',onMount:d=>d.on('#saveLog','click',e=>L.run(async()=>{try{await L.store.saveLog(id,{id:preset.id,status:d.q('#logStatus').value,start:d.q('#logStart').value===C.toLocal(start)?start:C.fromLocal(d.q('#logStart').value),end:d.q('#logEnd').value===C.toLocal(end)?end:C.fromLocal(d.q('#logEnd').value)},preset.base);L.remove('repair.'+id);await d.close();L.toast('时间记录已保存');if(after)after();}catch(err){d.error(err);throw err;}},e.currentTarget))});};
L.correctCurrent=function(id,after){const originalNow=new Date().toISOString(),t=L.find(id);if(t['任务状态']!=='进行中'){L.toast('任务现在不处于进行中，请重新查看状态');return;}const d=L.dialog({title:'这一次，实际做到几点？',body:'<div class="form-stack"><p class="hint">本次从 '+E(L.dateText(t['状态开始时间'],true))+' 开始。修正实际结束时间，并将当前任务暂停或完成。</p><label class="form-label">实际结束时间<input class="input" type="datetime-local" id="correctEnd" value="'+C.toLocal(originalNow)+'"></label><label class="form-label">修正后状态<select class="input" id="correctStatus"><option value="暂停">暂停，稍后继续</option><option value="完成">已经完成</option></select></label></div>',footer:'<button class="button primary" id="correctSave">修正并停止本次计时</button>',onMount:d=>d.on('#correctSave','click',e=>L.run(async()=>{try{const end=d.q('#correctEnd').value===C.toLocal(originalNow)?originalNow:C.fromLocal(d.q('#correctEnd').value);C.validateInterval(t['状态开始时间'],end);await L.store.setStatus(id,d.q('#correctStatus').value,end,t,{corrected:true});await d.close();L.toast('本次执行时间已修正');if(after)after();}catch(err){d.error(err);throw err;}},e.currentTarget))});};
L.insertImage=async function(input,onChange,given){
 const sites=!!window.__ONEDAY_SITES__,taskId=UI.detailId,originalTask=sites&&taskId?(L.store.get('tasks',taskId)||L.detail?.session.base):null;
 const append=(body,markdown)=>String(body??'')+(body?'\n':'')+markdown+'\n';
 function keepUploadedImage(markdown){
  let target=input,change=onChange;const current=UI.detailId===taskId?L.detail:null;
  if(!target.isConnected&&current&&!current.session.draft){const reopened=current.element?.querySelector('#taskBodyEditor');if(reopened?.isConnected){target=reopened;change=value=>current.session.change('任务详情',value);}}
  if(target.isConnected&&!target.readOnly){const start=target.selectionStart,end=target.selectionEnd,direction=target.selectionDirection;target.value=append(target.value,markdown);change(target.value);target.setSelectionRange?.(start,end,direction);L.toast('图片已插入');return;}
  const key='draft.tasks.'+taskId,stored=L.read(key),task=L.store.get('tasks',taskId)||originalTask,fields={...(stored?.fields||{})};
  const body=Object.prototype.hasOwnProperty.call(fields,'任务详情')?fields['任务详情']:task?L.body(task):input.value||'';
  fields['任务详情']=append(body,markdown);const draft={base:stored?.base||JSON.parse(JSON.stringify(task||{})),fields,updatedAt:new Date().toISOString()};
  const saved=L.save(key,draft);
  if(current?.session.draft){Object.assign(current.session.draft,draft);current.session.sync(task);}
  if(saved)L.toast('图片已上传，原任务的正文草稿已保留。',{label:'恢复草稿',run:()=>{const active=UI.detailId===taskId?L.detail:null;return active?.session.draft?active.session.restore():L.openTask(taskId);}});
  else L.toast('图片已上传，但浏览器无法保留草稿。请导出内容后恢复。',{label:'导出草稿',run:()=>L.download('OneDay-Lite-图片草稿.json',JSON.stringify(draft,null,2),'application/json')},true);
 }
 const upload=async file=>{
  if(!/^image\/(png|jpeg|gif|webp)$/.test(file.type))throw Error('请选择 PNG、JPEG、GIF 或 WebP 图片');if(file.size>8*1024*1024)throw Error('图片请控制在 8 MB 以内');if(input.readOnly)throw Error('请先恢复或舍弃当前草稿，再上传图片');
  if(sites&&!taskId)throw Error('任务已关闭，请重新打开后上传图片');
  const unregister=sites?L.registerDraftSource?.({flushLocal:()=>true,isDirty:()=>true}):null;
  L.toast('正在上传图片，完成后会插入正文');
  try{
   let result;
   if(sites){const gateway=window.OneDayLiteAttachments?.create(L.store);if(!gateway)throw Error('附件服务尚未准备好，请重新读取后再试');result=await gateway.uploadImage(file,{type:'task',id:taskId});}
   else{const content=await new Promise((res,rej)=>{const r=new FileReader();r.onload=()=>res(String(r.result).split(',')[1]);r.onerror=()=>rej(Error('图片读取失败'));r.readAsDataURL(file);});result=await L.store.uploadImage({data:content,contentType:file.type,fileName:file.name});}
   const url=C.safeURL(result.url||result.imageUrl||'',true);if(!url)throw Error('上传结果没有可用的图片地址');const markdown='!['+file.name.replace(/[\[\]\r\n]/g,'')+']('+url.replace(/\)/g,'%29')+')';
   if(sites){keepUploadedImage(markdown);return;}
   if(!input.isConnected)throw Error('图片已上传，但原编辑器已关闭。请从资料库复制图片地址插入。');const a=input.selectionStart,b=input.selectionEnd;input.setRangeText('\n'+markdown+'\n',a,b,'end');onChange(input.value);L.toast('图片已插入');
  }finally{unregister?.();}
 };
 if(given)return L.run(()=>upload(given));const f=document.createElement('input');f.type='file';f.accept='image/png,image/jpeg,image/gif,image/webp';f.onchange=()=>f.files[0]&&L.run(()=>upload(f.files[0]));f.click();
};
})();
