(function(){'use strict';
const L=window.OneDayLite,{C,icon}=L,E=C.esc;
const efforts=[['','暂不指定'],['short','一会儿'],['deep','整段时间']];
L.stepFor=task=>{
 const step=C.nextStep(task);
 if(!step)return null;
 const node=step.nodeId?L.taskNode(task,step.nodeId):null;
 if(node?.text&&!step.custom)step.text=node.text;
 return {...step,node};
};
L.stepLine=task=>{
 const step=L.stepFor(task),id=E(C.id(task));
 const action=(key,label,content)=>'<button type="button" class="text-button" data-day-action="'+key+'" data-id="'+id+'" aria-label="'+E(label)+'">'+content+'</button>';
 if(!step)return '<div class="step-line empty-step">'+action('step','写下一步','＋ 写下一步')+'</div>';
 const duration=efforts.find(([value])=>value===step.effort)[1];
 const text='<span>'+E(step.text)+'</span>'+(step.effort?'<small>'+duration+'</small>':'');
 return '<div class="step-line">'+action(step.node?'jump-step':'step',(step.node?'回到节点 ':'编辑下一步 ')+step.text,
  (step.node?icon('target',16):'下一步')+text)+(step.node?action('step','编辑下一步',icon('edit',16)):'')+'</div>';
};
L.openNextStep=(id,node)=>{
 const task=L.find(id);
 if(!task||C.terminal(task['任务状态']))return;
 const prev=L.stepFor(task),same=!node||node.id===prev?.nodeId;
 let linked=node||prev?.node,effort=same&&prev?prev.effort:'';
 const text=same&&prev?prev.text:linked?.text||'';
 L.dialog({title:'下一步',body:'<div class="form-stack follow-form"><strong>'+E(task['任务标题'])+'</strong>'+
  (linked?'<div class="step-source" data-step-source><span>画布 · '+E(linked.text)+'</span><button class="text-button" data-unlink>取消关联</button></div>':
   '<small class="muted">'+(prev?.nodeId?'原节点已移除，保留了上次保存的文字。':'也可以选中画布节点，点「下一步」。')+'</small>')+
  '<label class="form-label">接下来具体做什么？<textarea class="input" data-step-text rows="3" placeholder="例如，给小林发合同修订清单">'+E(text)+'</textarea></label>'+
  '<div class="form-label">适合什么时候做？<div class="day-priority-tabs step-effort">'+efforts.map(([value,label])=>'<button data-effort="'+value+'">'+label+'</button>').join('')+'</div></div></div>',
  footer:(prev?'<button class="button" data-step-clear>清除下一步</button>':'')+'<button class="button primary" data-step-save>设为下一步</button>',
  onMount:d=>{
   const paint=()=>d.qa('[data-effort]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.effort===effort)));
   d.qa('[data-effort]').forEach(b=>b.onclick=()=>{effort=b.dataset.effort;paint();});paint();
   d.on('[data-unlink]','click',()=>{linked=null;d.q('[data-step-source]').hidden=true;});
   const save=(clear,b)=>L.run(async()=>{
    const text=d.q('[data-step-text]').value.trim();
    if(!clear&&!text)return d.error('先写一句接下来要做的事');
    const step={text,nodeId:linked?.id||'',custom:!!linked&&text!==linked.text,effort};
    await L.store.patch('tasks',id,{'下一步':{text:clear?'':JSON.stringify(step)}},task,{guardFields:['任务状态']});
    await d.close();L.toast(clear?'已清除下一步':'已记下下一步');
   },b);
   d.on('[data-step-save]','click',e=>save(false,e.currentTarget));
   d.on('[data-step-clear]','click',e=>save(true,e.currentTarget));
   if(!text)d.q('[data-step-text]').focus();
  }});
};
L.focusChoices=(planned,available,effort,today)=>{
 const choices=[['','按顺序'],['short','只剩一会儿'],['deep','有整段时间']];
 const tabs='<div class="day-priority-tabs focus-choices" role="group" aria-label="可用时间">'+choices.map(([value,label])=>
  '<button data-focus-choice="'+value+'" aria-pressed="'+(effort===value)+'">'+label+'</button>').join('')+'</div>';
 if(!effort)return tabs;
 const task=C.suggestStep(planned,available,effort,today);
 if(!task)return tabs+'<p class="hint focus-empty">暂无匹配的下一步。点「写下一步」选适合的时间。</p>';
 const id=E(C.id(task)),inPlan=planned.includes(task),first=planned[0]===task;
 return tabs+'<div class="focus-suggestion"><div><small>建议'+(inPlan?'':' · 来自待办')+' · '+E(task['任务标题'])+'</small><strong>'+E(L.stepFor(task).text)+'</strong></div>'+
  (first?'已是主事':'<button class="button" data-day-action="first" data-id="'+id+'">'+(inPlan?'先做这件':'加入并先做')+'</button>')+'</div>';
};

const requestDate=n=>C.day(n['需求回看日']);
L.pendingRequests=()=>L.store.data.notes.filter(n=>C.isRequest(n)&&!n['关联任务ID']&&n['便签状态']!=='已归档')
 .sort((a,b)=>(requestDate(a)||'9999').localeCompare(requestDate(b)||'9999')||String(b['创建时间']).localeCompare(String(a['创建时间'])));
L.dueRequests=()=>L.pendingRequests().filter(n=>requestDate(n)&&requestDate(n)<=C.localDay());
L.openRequest=function(id){
 const note=id&&L.store.get('notes',id),today=C.localDay(),key='request-draft';
 let attachments;
 const draft=note?{text:note['便签内容'],source:note['需求来源'],date:requestDate(note)}:L.read(key,{});
 L.dialog({title:note?'修改需求':'记需求',body:'<div class="form-stack follow-form">'+
  '<div class="request-attach"><label class="form-label" for="requestText">对方怎么说的？</label></div><textarea id="requestText" class="input" rows="4" data-request-text placeholder="先记下原话，稍后再决定要不要接">'+E(draft.text)+'</textarea>'+
  '<label class="form-label">来源（选填）<input class="input" maxlength="80" data-request-source placeholder="人名、团队或渠道" value="'+E(draft.source)+'"></label>'+
  '<label class="form-label">回看日（选填）<input class="input" data-request-date type="date" min="'+today+'" value="'+E(draft.date)+'"></label>'+
  '<div class="follow-row">'+[['明天',C.plusDays(today,1)],['一周后',C.plusDays(today,7)],['暂不安排','']].map(([label,date])=>'<button class="button" data-request-at="'+date+'">'+label+'</button>').join('')+'</div>'+
  '<p class="hint">保存在记录库。到「回看 → 需求」接下后才会转成待办。</p></div>',
  footer:'<button class="button primary" data-request-save>'+(note?'保存':'先记下')+'</button>',
  onMount:d=>{
   const date=d.q('[data-request-date]'),text=d.q('[data-request-text]'),source=d.q('[data-request-source]');
   const stash=()=>{if(!note)L.save(key,{date:date.value,text:text.value,source:source.value});};
   attachments=L.bindTextAttachments(d,d.q('.request-attach'),text,()=>({type:'note',id:id||'root'}),stash,
    size=>{d.q('[data-request-save]').disabled=!!size;});
   d.root.addEventListener('input',stash);
   d.qa('[data-request-at]').forEach(b=>b.onclick=()=>{date.value=b.dataset.requestAt;stash();});
   d.on('[data-request-save]','click',e=>L.run(async()=>{
    if(!text.value.trim())return d.error('先写下需求内容');
    if(date.value&&date.value<today&&date.value!==draft.date)return d.error('请选择今天或之后的日期');
    const now=new Date().toISOString(),props={'便签内容':{text:text.value.trim()},'需求来源':{text:source.value.trim()},'需求回看日':{date:date.value||null},'更新时间':{date:now}};
    if(note)await L.store.patch('notes',id,props,note,{guardFields:['关联任务ID','便签状态']});
    else{
     await L.store.add('notes',{...props,'便签分类':{select:'记录'},'便签状态':{select:'未处理'},'来源':{text:C.requestSource},'置顶':{checkbox:false},'创建时间':{date:now}});
     L.remove(key);
    }
    await d.close();L.toast(note?'已更新需求':'已记下，尚未加入待办',L.refreshReviews?null:{label:'查看',run:()=>L.openReviews('requests')});
   },e.currentTarget));
   if(!note)text.focus();
  },onClose:async()=>{await attachments?.whenReady();}});
};
L.requestCard=note=>{
 const date=requestDate(note),id=E(C.id(note));
 const button=(key,label)=>'<button class="button" data-request-action="'+key+'" data-id="'+id+'">'+label+'</button>';
 return '<article class="review-card request-card"><small>'+E(note['需求来源']||'需求')+' · '+E(C.day(note['创建时间']))+' 收到</small>'+
  '<p>'+E(C.plain(note['便签内容']))+'</p>'+(date?'<small class="'+(date<=C.localDay()?'danger-text':'muted')+'">'+E(date)+' 回看</small>':'')+
  '<div class="follow-row">'+button('accept','接下转任务')+button('edit','修改 / 改期')+button('archive','归档')+'</div></article>';
};
L.handleRequest=b=>{
 const {id,requestAction}=b.dataset;
 if(requestAction==='edit')return L.openRequest(id);
 L.run(async()=>{
  if(requestAction==='accept'){
   const task=await L.store.convertNote(id,L.chooseNewTaskDetails);
   if(task)L.openTaskEditor({id:C.id(task)});
  }else{
   const note=L.store.get('notes',id);
   if(await L.confirm('归档这条需求？','原文将保存在记录库的「已归档」中。','归档')){
    await L.store.patch('notes',id,{'便签状态':{select:'已归档'}},note,{guardFields:['关联任务ID']});
   }
  }
 },b);
};
L.weeklyItems=(requests=L.pendingRequests())=>{
 const today=C.localDay(),stale=C.plusDays(today,-7),lastTimed=C.latestTimedDays(L.store.data.logs,today);
 const tasks=L.sort(L.tasks()).map(task=>({task,reason:C.weeklyDecision(task,today,lastTimed.get(C.id(task)))})).filter(x=>x.reason);
 const pending=requests.filter(n=>!requestDate(n)&&C.day(n['创建时间'])<=stale);
 return {tasks,pending,count:tasks.length+pending.length};
};
L.weeklyPanel=({tasks,pending,count})=>{
 if(!count)return '<p class="hint">本周没有需要重新决定的事。</p>';
 return '<p class="hint">只看安排后没动的任务，以及搁置一周的任务和需求。已安排、有回看日或已结束的会自动收起。</p>'+
  tasks.map(({task,reason})=>{
   const button=(ref,label)=>'<button class="button" data-ref="'+ref+'" data-id="'+E(C.id(task))+'">'+label+'</button>';
   return '<article class="review-card"><button class="day-board-name" data-ref="open" data-id="'+E(C.id(task))+'">'+E(task['任务标题'])+'</button>'+
    '<small>'+E(reason)+(task['最后期限']?' · 截止 '+E(C.day(task['最后期限'])):'')+'</small><div class="follow-row">'+button('resume','今天做')+button('change','约个回看')+button('end','结束未完成')+'</div></article>';
  }).join('')+pending.map(L.requestCard).join('');
};
})();
