/* The task owns its handoffs. No separate project database or background agent. */
(function(root,factory){
 if(typeof module==='object'&&module.exports)module.exports=factory(require('./core.js'),require('./diagram-core.js'));
 else {root.OneDayContinuity=factory(root.OneDayLiteCore,root.OneDayDiagramCore);root.OneDayContinuity.mount(root.OneDayLite);}
})(typeof window!=='undefined'?window:null,function(C,D){
'use strict';
const E=C.esc,field='接续历史';
const modes=['我来做','等回复','交给 AI','待验收','暂放','已验收'];
const fields=['项目','阶段','相关方','再看日期','下一步','最新交付','验收版本','决定','重看条件','成果','日期'];
function history(task){
 if(!task[field])return [];
 const entries=JSON.parse(task[field]);
 if(!Array.isArray(entries)||entries.some(e=>!e||!C.validDate(e.日期)||!modes.includes(e.阶段)||fields.some(k=>typeof e[k]!=='string')))throw Error('接续记录格式异常，请先核对备份');
 return entries;
}
function change(task,values,today){
 const entries=history(task),last=entries.at(-1);
 const entry=Object.fromEntries(fields.map(k=>[k,(values[k]||'').trim()]));
 entry.日期=today;
 if(!modes.includes(entry.阶段))throw Error('请选择跟进状态');
 if(entry.再看日期&&!C.validDate(entry.再看日期))throw Error('请选择有效的再看日期');
 if(entry.阶段==='等回复'&&!entry.相关方)throw Error('请填写正在等谁的回复');
 if(['待验收','已验收'].includes(entry.阶段)&&!entry.最新交付)throw Error('请注明交付版本或成果位置');
 entry.验收版本=entry.阶段==='已验收'?entry.最新交付:last?.验收版本||'';
 if(entry.阶段==='已验收')entry.再看日期='';
 if(!entry.成果&&!entry.决定&&fields.filter(k=>k!=='日期').every(k=>entry[k]===(last?.[k]|| (k==='阶段'?modes[0]:''))))throw Error('请补充本次进展或调整下一步');
 const props={[field]:{text:JSON.stringify([...entries,entry])}};
 if((entry.成果||entry.决定)&&!C.terminal(task['任务状态'])){
  props['推进日期']={text:[...new Set([...C.progressDays(task),today])].sort().join(',')};
  if(task['任务状态']===C.STATUS[0])props['轻量进行中']={checkbox:true};
 }
 return props;
}
function dependencies(tasks,notes){
 const byId=new Map(tasks.filter(t=>!t['回收站']).map(t=>[C.id(t),t])),blocked=new Map(),ready=new Set();
 const docs=[...Array.from(byId.values(),t=>t['任务详情']),...notes.filter(n=>n['便签状态']!=='已归档').map(n=>n['便签内容'])];
 for(const body of docs){
  if(!D.isDiagram(body))continue;
  let doc;try{doc=D.decode(body);}catch{continue;}
  const nodes=new Map(doc.nodes.map(n=>[n.id,n]));
  for(const edge of doc.edges){
   if(!edge.requires||edge.kind!=='flow')continue;
   const a=nodes.get(edge.from)?.taskId,b=nodes.get(edge.to)?.taskId;
   if(!a||!b||a===b||!byId.has(b))continue;
   const source=byId.get(a);
   if(source?.['任务状态']==='完成'){ready.add(b);continue;}
   if(!blocked.has(b))blocked.set(b,new Set());
   blocked.get(b).add(source?.['任务标题']||'前置任务不可用');
  }
 }
 for(const key of blocked.keys())ready.delete(key);
 return {blocked,ready};
}
function template(doc){
 const copy=D.decode(D.encode(doc));
 copy.title=(copy.title+' · 副本').slice(0,150);
 for(const n of copy.nodes){
  delete n.people;delete n.when;
  if(n.kind==='task'){delete n.taskId;n.kind='note';}
 }
 return copy;
}
function group(t,last,today,graph){
 const id=C.id(t);
 if(C.terminal(t['任务状态']))return '已结束';
 if(last?.阶段==='待验收')return '待验收';
 if(last?.再看日期&&last.再看日期<=today)return '今天跟进';
 if(C.deadlineDay(t)&&C.deadlineDay(t)<=today)return '今天跟进';
 if(graph.blocked.has(id))return '有前置';
 if(['等回复','交给 AI','暂放'].includes(last?.阶段))return '等待中';
 if(C.assignedDay(t,today)===today||C.onDay(t,today)||t['任务状态']==='进行中')return '今天做';
 if(graph.ready.has(id))return '可继续';
 const date=C.day(t['分配日期']||t['计划截止时间']||t['计划开始时间']);
 if(date&&date<today&&!C.progressDays(t).includes(today))return '待重排';
 return last?'可继续':'其他任务';
}
function delivery(t,raw){
 const receipt=JSON.parse(raw);
 if(receipt?.taskId!==C.id(t))throw Error('交付单与当前任务不匹配');
 for(const [key,max] of [['artifact',500],['summary',2000],['next',500]]){
  if(typeof receipt[key]!=='string'||receipt[key].length>max)throw Error('请核对交付单字段 '+key);
 }
 if(!receipt.artifact.trim())throw Error('交付单缺少版本或产物');
 return {阶段:'待验收',最新交付:receipt.artifact,成果:receipt.summary,下一步:receipt.next,再看日期:''};
}
function handoff(t,entries,notes){
 const last=entries.at(-1)||{};
 const rows=['# '+t['任务标题'],...(!D.isDiagram(t['任务详情'])&&t['任务详情']?[t['任务详情']]:[]),...['项目','阶段','相关方','再看日期','下一步','最新交付','验收版本'].filter(k=>last[k]).map(k=>k+' · '+last[k])];
 for(const e of entries.filter(e=>e.成果||e.决定).slice(-5))rows.push([e.日期,e.成果,e.决定,e.重看条件&&'重看条件 '+e.重看条件].filter(Boolean).join(' · '));
 if(notes.length)rows.push('最近日志',...notes.slice(0,3).map(n=>n['便签内容']));
 rows.push('','交付时请另附 JSON 文件，填写产物版本或链接、进展摘要、下一项验收操作。',JSON.stringify({taskId:C.id(t),artifact:'',summary:'',next:''}));
 return rows.join('\n');
}
function mount(L){
 L.openDesk=function(){
  let stop;
  L.dialog({title:'接续',wide:true,body:'<div class="od-tools"><input class="input" type="search" placeholder="搜索项目、相关方、交付或决定" aria-label="搜索接续记录"><select class="input" aria-label="查看范围"><option>现在</option><option>所有任务</option><option>项目回顾</option><option>决策记录</option><option>待验收</option><option>等待中</option></select></div><div class="od-list"></div>',onClose:()=>stop?.(),onMount:d=>{
   const input=d.q('input'),filter=d.q('select'),list=d.q('.od-list');
   function paint(){
    const tasks=L.tasks(),today=C.localDay(),graph=dependencies(tasks,L.store.data.notes),query=input.value.trim().toLowerCase();
    const groups=new Map(),projects=new Map(),allLogs=C.indexLogs(L.store.data.logs);
    for(const task of L.sort(tasks)){
     const id=C.id(task),title=task['任务标题'];
     let entries;try{entries=history(task);}catch{entries=[];}
     const last=entries.at(-1),lane=group(task,last,today,graph),project=last?.项目||'未分项目';
     if(query&&![title,task[field],...L.tags(id)].join(' ').toLowerCase().includes(query))continue;
     if(filter.value==='项目回顾'){
      if(!projects.has(project))projects.set(project,{tasks:[],outcomes:[],accepted:0});
      const bucket=projects.get(project);bucket.tasks.push(task);
      bucket.outcomes.push(...entries.filter(e=>e.成果).map(e=>e.日期+' · '+e.成果));
      if(last?.验收版本)bucket.accepted++;
     }
     if(filter.value==='现在'&&!query&&['其他任务','等待中','已结束'].includes(lane))continue;
     if(filter.value==='待验收'&&lane!=='待验收')continue;
     if(filter.value==='等待中'&&(!['等回复','交给 AI','暂放'].includes(last?.阶段)||C.terminal(task['任务状态'])))continue;
     const decisions=filter.value==='决策记录';
     if(decisions&&!entries.some(e=>e.决定))continue;
     const key=decisions||filter.value==='项目回顾'?project:lane;
     if(!groups.has(key))groups.set(key,[]);
     const pending=graph.blocked.get(id);
     const meta=[lane==='待重排'?'原安排 '+C.day(task['分配日期']||task['计划截止时间']||task['计划开始时间']):'',project===key?'':last?.项目,last?.阶段,last?.相关方,last?.再看日期&&'再看 '+last.再看日期,pending&&'等待 '+[...pending].join('、')].filter(Boolean).join(' · ');
     const text=decisions?entries.filter(e=>e.决定).reverse().map(e=>[e.日期,e.决定,e.重看条件&&'重看条件 '+e.重看条件].filter(Boolean).join(' · ')).join('\n'):last?.下一步||last?.成果||L.notes(id).find(n=>n['来源']==='OneDay.Lite/worklog')?.['便签内容']||L.planText(task);
     groups.get(key).push('<div class="od-row"><button data-pick="'+E(id)+'"><small>'+E(meta)+'</small><strong>'+E(title)+'</strong><span>'+E(text)+'</span></button>'+(lane==='待重排'?'<button class="button" data-today="'+E(id)+'">今天</button>':'')+'</div>');
    }
    let html='';
    const order=['今天跟进','待验收','今天做','待重排','可继续','有前置','等待中','其他任务','已结束'];
    for(const [name,rows] of [...groups].sort(([a],[b])=>order.indexOf(a)-order.indexOf(b))){
     const bucket=projects.get(name);
     html+='<h3>'+E(name)+' <small>'+rows.length+'</small></h3>';
     if(bucket){
      const duration=C.summary(bucket.tasks,allLogs).unique;
      if(duration>=14400000&&!bucket.outcomes.length&&!bucket.accepted)html+='<p class="hint">已投入至少 4 小时，还没有记下成果或验收版本。检查是否有遗漏，或考虑调整范围。</p>';
      html+='<p class="od-summary">累计 '+C.duration(duration)+' · 完成 '+bucket.tasks.filter(t=>t['任务状态']==='完成').length+' 项 · 已有验收版本 '+bucket.accepted+' 项 · 成果 '+bucket.outcomes.length+' 条</p>';
      if(bucket.outcomes.length)html+='<details><summary>查看成果</summary>'+E(bucket.outcomes.sort().reverse().join('\n'))+'</details>';
     }
     html+=rows.join('');
    }
    list.innerHTML=html||'<p class="hint">此处暂无事项。选择「所有任务」或搜索，给一件事留下一步。</p>';
   }
   list.onclick=e=>{
    const b=e.target.closest('button');if(!b)return;
    if(b.dataset.pick)L.openResume(b.dataset.pick);
    if(b.dataset.today)L.run(()=>L.assignTaskDay(b.dataset.today,C.localDay()),b);
   };
   input.oninput=filter.onchange=paint;stop=L.store.subscribe(paint);paint();
  }});
 };

 L.openResume=function(id){
  const task=L.find(id);if(!task||task['回收站'])return L.toast('任务不可用');
  let entries;
  try{entries=history(task);}catch(error){L.toast(error.message,null,true);return;}
  const last=entries.at(-1)||{},key='draft.resume.'+id;
  const notes=L.notes(id).filter(n=>n['来源']==='OneDay.Lite/worklog');
  const draft=L.read(key,null);
  const value=k=>E(draft?.[k]??(['成果','决定','重看条件'].includes(k)?'':last[k]||''));
  const line=(k,label=k,type='text')=>'<label>'+label+'<input class="input" name="'+k+'" type="'+type+'" maxlength="500" value="'+value(k)+'"></label>';
  const phase=draft?.阶段||last.阶段||modes[0];
  const decision=entries.findLast(e=>e.决定);
  const review=decision?'<div class="od-summary">上次决定 · '+E(decision.决定)+(decision.重看条件?'<br>重看条件 · '+E(decision.重看条件):'')+'</div>':'';
  const previous=entries.slice().reverse().map(e=>'<article><small>'+E([e.日期,e.阶段,e.相关方].filter(Boolean).join(' · '))+'</small>'+['成果','决定','重看条件','下一步','最新交付','验收版本'].filter(k=>e[k]).map(k=>'<p>'+k+' · '+E(e[k])+'</p>').join('')+'</article>').join('');
  const recent=entries.findLast(e=>e.成果)?.成果||notes[0]?.['便签内容'];
  const body='<div class="od-form"><strong>'+E(task['任务标题'])+'</strong>'+
   (recent?'<div class="od-summary">上次进展 · '+E(recent)+'</div>':'')+
   review+(draft?'<small>已恢复本机输入</small>':'')+
   '<label>本次进展或成果<textarea class="input" rows="2" maxlength="2000" name="成果" placeholder="留一句给下次打开的自己">'+value('成果')+'</textarea></label>'+
   line('下一步')+'<div class="od-grid"><label>下一步轮到<select class="input" name="阶段">'+modes.map(m=>'<option '+(m===phase?'selected':'')+'>'+m+'</option>').join('')+'</select></label>'+line('再看日期','再看日期','date')+line('项目')+line('相关方','相关方或 Agent')+'</div>'+
   '<details data-delivery><summary>交付与验收</summary><label>导入 AI 交付单<input type="file" data-receipt accept=".json,application/json"></label>'+line('最新交付','最新交付 · 版本或链接')+'<p>上次验收 · '+E(last.验收版本||'尚无')+'</p><small>选择「已验收」保存当前版本，任务仍可继续推进。</small></details>'+
   '<details '+(draft?.决定?'open':'')+'><summary>记录决定</summary>'+line('决定','决定与理由')+line('重看条件','什么变化后值得再看')+'</details>'+
   '<details><summary>历史 · '+entries.length+' 次接续 / '+notes.length+' 条日志</summary>'+previous+notes.map(n=>'<article>'+E(C.day(n['创建时间'])+' · '+n['便签内容'])+'</article>').join('')+'</details></div>';
  L.dialog({title:'接着做',body,footer:'<button class="button" data-out>交接预览</button><button class="button" data-task>任务详情</button><button class="button primary" data-save>保存</button>',onMount:d=>{
   const form=d.q('.od-form'),status=d.q('select'),delivery=d.q('[data-delivery]');
   const read=()=>Object.fromEntries(d.qa('.od-form [name]').map(n=>[n.name,n.value]));
   const reveal=()=>{if(['交给 AI','待验收','已验收'].includes(status.value))delivery.open=true;};
   status.onchange=()=>{
    if(['我来做','已验收'].includes(status.value))d.q('[name="再看日期"]').value='';
    reveal();L.save(key,read());
   };reveal();
   d.on('[data-receipt]','change',async e=>{
    const file=e.target.files[0];if(!file)return;
    try{
     const receipt=delivery(task,await file.text());
     if(!await L.confirm('载入交付单','用交付单替换表单中的最新交付、本次进展、阶段和下一步，清除再看日期。核对后再保存。','载入'))return;
     for(const [name,value] of Object.entries(receipt))d.q('[name="'+name+'"]').value=value;
     L.save(key,read());
    }catch(error){d.error(error);}
   });
   form.oninput=()=>L.save(key,read());
   d.on('[data-task]','click',async()=>{
    await d.close();
    if(L.modalStack.at(-1)?.q('.od-list'))await L.modalStack.at(-1).close();
    const day=L.modalStack.at(-1)?.q('[data-day-board]');
    if(day){day.querySelectorAll('[data-day-action="open"]').forEach(b=>{if(b.dataset.id===id)b.click();});return;}
    await L.openTask(id,{details:true});
   });
   d.on('[data-out]','click',()=>{
    const text=handoff(task,entries,notes);
    L.dialog({title:'交接已保存内容',body:'<textarea class="input od-export" rows="12" aria-label="可编辑的交接内容">'+E(text)+'</textarea>',footer:'<button class="button" data-file>导出 Markdown</button><button class="button primary" data-copy>复制</button>',onMount:p=>{
     const area=p.q('textarea');
     p.on('[data-file]','click',()=>L.download('OneDay-handoff.md',area.value,'text/markdown;charset=utf-8'));
     p.on('[data-copy]','click',async()=>{try{await navigator.clipboard.writeText(area.value);L.toast('已复制');}catch{area.select();L.toast('已选中，请手动复制');}});
    }});
   });
   d.on('[data-save]','click',e=>L.run(async()=>{
    try{
     const props=change(task,read(),C.localDay());
     if(task['任务状态']==='进行中'&&['等回复','交给 AI','暂放'].includes(status.value)){
      if(!await L.confirm('计时还在继续','接续记录不会改变计时。保留计时并保存，或取消后先暂停任务。','保留计时'))return;
     }
     form.inert=true;
     await L.store.patch('tasks',id,props,task,{guardFields:['任务状态']});
     L.remove(key);await d.close();L.toast('接续记录已保存');
    }catch(error){form.inert=false;d.error(error);}
   },e.currentTarget));
  }});
 };
}
return {mount,history,change,dependencies,template,group,handoff,delivery};
});
