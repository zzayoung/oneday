(function(){'use strict';
const L=window.OneDayLite,{C,icon}=L,E=C.esc;
const patch=(task,props)=>L.store.patch('tasks',C.id(task),props,task,{guardFields:['任务状态']});
L.openProgress=function(id,date){
 const task=L.find(id);
 if(!task)return;
 const existing=C.progressDays(task).includes(date),max=C.completedDay(task)||C.localDay();
 L.dialog({title:existing?'编辑推进':'补记推进',body:'<div class="form-stack follow-form"><strong>'+E(task['任务标题'])+'</strong>'+
  '<label class="form-label">实际推进日<input class="input" type="date" data-work-day value="'+date+'" max="'+max+'"></label>'+
  '<label class="form-label">停在哪了？下次做什么？（选填）<textarea class="input" rows="3" maxlength="360" data-work-note placeholder="例如，已核对清单，下次补两张附件">'+E(C.progressNotes(task)[date])+'</textarea></label></div>',
  footer:(existing?'<button class="button danger-text" data-work-remove>撤销这次推进</button>':'')+'<button class="button primary" data-work-save>保存</button>',
  onMount:d=>{
   const save=(remove,b)=>L.run(async()=>{
    const target=remove?'':d.q('[data-work-day]').value;
    if(!remove&&!target)return d.error('请选择推进日');
    const props=C.editProgress(task,existing?date:'',target,remove?'':d.q('[data-work-note]').value);
    await patch(task,props);await d.close();L.toast(remove?'已撤销这次推进':'已记录到 '+target);
   },b);
   d.on('[data-work-save]','click',e=>save(false,e.currentTarget));
   d.on('[data-work-remove]','click',e=>save(true,e.currentTarget));
  }});
};
L.recordProgress=async(id,date)=>{
 await L.markDayProgress(id,date);
 L.toast('已记下 '+date+' 的推进',{label:'补一句 / 修改',run:()=>L.openProgress(id,date)});
};
L.lastStep=(task,last)=>{
 const text=C.progressNotes(task)[last];
 return last?'<small class="last-step">'+E((last===C.localDay()?'今天已推进':'上次推进 '+last)+(text?' · '+text:''))+'</small>':'';
};
L.reviewLabel=r=>(r.waiting?'等'+(r.person?' '+r.person+' ':'')+'回复':'提醒我')+' · '+r.date+' '+r.clock;
function reminderFile(id,title,at){
 const utc=value=>new Date(value).toISOString().replace(/[-:]/g,'').replace(/\.\d+Z$/,'Z');
 const escape=value=>value.replace(/([\\,;])/g,'\\$1').replace(/\r?\n|\r/g,'\\n');
 const summary=escape('OneDay · '+title);
 const lines=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//OneDay//Reminder//ZH','BEGIN:VEVENT',
  'UID:'+encodeURIComponent(id)+'@oneday','DTSTAMP:'+utc(Date.now()),'DTSTART:'+utc(at),'DTEND:'+utc(at+600000),
  'SUMMARY:'+summary,'BEGIN:VALARM','TRIGGER:PT0S','ACTION:DISPLAY','DESCRIPTION:'+summary,
  'END:VALARM','END:VEVENT','END:VCALENDAR',''];
 // Fold long UTF-8 lines without splitting Chinese characters.
 const encoder=new TextEncoder();
 return lines.map(line=>{
  let out='',size=0;
  for(const ch of line){
   const n=encoder.encode(ch).length;
   if(size+n>75){out+='\r\n ';size=1;}
   out+=ch;size+=n;
  }
  return out;
 }).join('\r\n');
}
L.resumeToday=id=>L.assignTaskDay(id,C.localDay(),{moveTimed:true});
L.openFollowUp=function(id,waiting=false,people,sourceNode){
 const task=L.find(id);
 if(!task||C.terminal(task['任务状态']))return;
 const review=C.reviewOf(task),today=C.localDay(),deadline=C.day(task['最后期限']);
 waiting=sourceNode?true:review?.waiting??waiting;
 const node=sourceNode||(!review&&waiting&&L.stepFor(task)?.node);
 const when=node?.when?.length===10?node.when+'T09:00':node?.when;
 const future=Date.parse(when)>Date.now();
 const at=future?when:review&&!review.due?review.date+'T'+review.clock:C.plusDays(today,1)+'T09:00';
 const contacts=node?.people||[],names=[...new Set([...contacts,...(people??L.taskPeople(task)),task['需求来源']].filter(Boolean))].slice(0,8);
 const person=contacts.length===1?contacts[0]:review?.person||(!contacts.length&&task['需求来源']);
 const note=node?.text?.slice(0,240)||review?.note;
 const shortcuts=[['1 小时后',C.toLocal(Date.now()+3600000)],['明早',C.plusDays(today,1)+'T09:00'],['两天后',C.plusDays(today,2)+'T09:00'],['一周后',C.plusDays(today,7)+'T09:00']];
 const button=(key,label)=>'<button type="button" class="button" data-'+key+'>'+label+'</button>';
 L.dialog({title:review?.due?(waiting?'收到回复了吗？':'到时间了，看看这件事'):'下次回看',
  body:'<div class="form-stack follow-form"><strong>'+E(task['任务标题'])+'</strong>'+
   (node?'<small class="muted">来自画布 · '+E(node.text)+(future?' · 已带入时间点':'')+'</small>':'')+
   (review?'<div class="follow-current">'+E(L.reviewLabel(review))+'<div class="follow-row">'+button('resume','继续今天')+button('finish','完成')+button('clear','取消提醒')+'</div></div>':'')+
   '<div class="day-priority-tabs follow-modes"><button data-wait>等回复</button><button data-later>提醒我</button></div>'+
   '<div data-person-field><label class="form-label">在等谁？（选填）<input data-person class="input" maxlength="80" placeholder="人名或团队" value="'+E(person||'')+'"></label>'+
   (names.length?'<div class="follow-row">'+names.map(name=>'<button class="button" data-name="'+E(name)+'">'+E(name)+'</button>').join('')+'</div>':'')+'</div>'+
   '<label class="form-label"><span data-note-label></span><input class="input" data-note maxlength="240" value="'+E(note)+'"></label>'+
   '<div class="follow-row follow-quick">'+shortcuts.map(([label,value])=>'<button class="button" data-shortcut="'+value+'">'+label+'</button>').join('')+'</div>'+
   '<div class="follow-date"><label class="form-label">回看日期<input class="input" data-date type="date" min="'+today+'" value="'+at.slice(0,10)+'"></label><label class="form-label">提醒时间<input class="input" data-clock type="time" value="'+at.slice(11)+'"></label></div>'+
   '<label class="form-label">截止日（可选，独立保留）<input class="input" data-deadline type="date" value="'+E(deadline)+'"></label><small class="danger-text" data-risk></small>'+
   '<p class="hint">先从待办和“现在做”收起，保留原安排。到时在 OneDay 内提醒，关闭后下次打开可见。</p>'+
   '<label class="follow-export"><input type="checkbox" data-export> 同时下载日历提醒文件（需自行导入）</label></div>',
  footer:'<button class="button primary" data-review-save>'+(review?'更新提醒':'设置提醒')+'</button>',
  onMount:d=>{
   d.root.classList.add('follow-dialog');
   const q=d.q,date=q('[data-date]'),clock=q('[data-clock]'),due=q('[data-deadline]');
   function paint(){
    q('[data-wait]').setAttribute('aria-pressed',String(waiting));
    q('[data-later]').setAttribute('aria-pressed',String(!waiting));
    q('[data-person-field]').hidden=!waiting;
    q('[data-note-label]').textContent=waiting?'要确认什么？（选填）':'提醒内容（选填）';
    q('[data-risk]').textContent=due.value&&date.value>due.value?'回看晚于截止日，截止提醒仍会单独显示。':'';
    d.qa('[data-shortcut]').forEach(b=>b.setAttribute('aria-pressed',String(date.value+'T'+clock.value===b.dataset.shortcut)));
   }
   d.on('[data-wait]','click',()=>{waiting=true;paint();});
   d.on('[data-later]','click',()=>{waiting=false;paint();});
   d.qa('[data-name]').forEach(b=>b.onclick=()=>{q('[data-person]').value=b.dataset.name;});
   d.qa('[data-shortcut]').forEach(b=>b.onclick=()=>{[date.value,clock.value]=b.dataset.shortcut.split('T');paint();});
   d.root.addEventListener('input',paint);
   d.on('[data-clear]','click',e=>L.run(async()=>{await patch(task,{'回看安排':{text:''}});await d.close();L.toast('已取消回看，原安排不变');},e.currentTarget));
   d.on('[data-resume]','click',e=>L.run(async()=>{if(await L.resumeToday(id)){await d.close();L.toast('已回到今天');}},e.currentTarget));
   d.on('[data-finish]','click',e=>L.run(async()=>{await L.changeStatus(id,'完成');if(C.terminal(L.find(id)?.['任务状态']))await d.close();},e.currentTarget));
   d.on('[data-review-save]','click',e=>L.run(async()=>{
    const time=Date.parse(date.value+'T'+clock.value);
    if(!Number.isFinite(time)||time<=Date.now())return d.error('请选择未来的提醒时间');
    const entry={at:new Date(time).toISOString(),waiting,person:waiting?q('[data-person]').value.trim():'',note:q('[data-note]').value.trim()};
    const props={'回看安排':{text:JSON.stringify(entry)}};
    if(due.value!==deadline)props['最后期限']={date:due.value||null};
    await patch(task,props);
    if(q('[data-export]').checked)L.download('OneDay-'+date.value+'.ics',reminderFile(id,[task['任务标题'],waiting?'等'+entry.person+'回复':'',entry.note].filter(Boolean).join(' · '),time),'text/calendar;charset=utf-8');
    await d.close();L.toast('将在 '+date.value+' '+clock.value+' 回看');
   },e.currentTarget));
   paint();q(waiting?'[data-wait]':'[data-later]').focus({preventScroll:true});d.q('.dialog-body').scrollTop=0;
  }});
};
function reminders(tasks=L.tasks()){
 const rows=[],today=C.localDay();
 for(const task of tasks){
  if(C.terminal(task['任务状态']))continue;
  const r=C.reviewOf(task),deadline=C.day(task['最后期限']);
  if(!r&&!deadline)continue;
  const urgent=deadline&&deadline<=today;
  rows.push({task,r,deadline,urgent,due:r?.due||urgent,sort:Math.min(r?.time??Infinity,deadline?Date.parse(deadline+'T00:00:00'):Infinity)});
 }
 return rows.sort((a,b)=>a.sort-b.sort);
}
L.reviewCounts=(tasks,includeRequests)=>{
 const entries=reminders(tasks),requests=includeRequests?L.dueRequests().length:0;
 return {total:entries.length+requests,due:entries.filter(row=>row.due).length+requests};
};
function reviewCard({task,r,deadline,urgent}){
 const id=E(C.id(task)),button=(key,label)=>'<button class="button" data-ref="'+key+'" data-id="'+id+'">'+label+'</button>';
 return '<article class="review-card"><button class="day-board-name" data-ref="open" data-id="'+id+'">'+E(task['任务标题'])+'</button>'+
  (r?'<small>'+E(L.reviewLabel(r))+'</small>'+(r.note?'<p>'+E(r.note)+'</p>':''):'')+
  (deadline?'<small class="'+(urgent?'danger-text':'muted')+'">截止 '+E(deadline)+'</small>':'')+
  '<div class="follow-row">'+button('resume',r?.waiting?'收到，继续今天':'继续今天')+button('change',r?.due?(r.waiting?'再等等':'稍后提醒'):r?'调整提醒':'提醒我')+button('done','完成')+(r?.waiting&&r.due?button('end','结束未完成'):'')+'</div></article>';
}
L.handleReviewClick=(b,open)=>{
 const {ref,id}=b.dataset;
 if(ref==='open')return open(id);
 if(ref==='change')return L.openFollowUp(id);
 if(ref==='resume')return L.run(async()=>{if(await L.resumeToday(id))L.toast('已回到今天');},b);
 if(ref==='end')return L.run(async()=>{
  if(await L.confirm('结束未完成','保留已有推进和安排历史，不计入完成。','确认结束'))await L.changeStatus(id,C.STATUS[4]);
 },b);
 if(ref==='done')return L.run(()=>L.changeStatus(id,'完成'),b);
};
L.dayReviews=(tasks,date,includeRequests)=>{
 const today=C.localDay();
 if(date<today)return '';
 const rows=reminders(tasks).filter(row=>date===today?row.due:row.r?.date===date||row.deadline===date);
 const requests=includeRequests&&date===today?L.dueRequests():[],count=rows.length+requests.length;
 if(!count)return '';
 return '<section class="day-board-lane review-lane"><h3>'+(date===today?'该回看了':'回看与截止')+' <span class="count">'+count+'</span></h3>'+
  rows.slice(0,2).map(reviewCard).join('')+requests.slice(0,Math.max(0,2-rows.length)).map(L.requestCard).join('')+(count>2?'<button class="button" data-act="reviews">查看全部回看</button>':'')+'</section>';
};
L.openReviews=function(tab='due'){
 let unsub;
 L.dialog({title:'回看',body:'<div class="day-priority-tabs review-tabs" data-review-tabs></div><div data-reviews></div>',footer:'<button class="button" data-act="request">＋ 记需求</button><button class="button primary" data-close>知道了</button>',
  onMount:d=>{
   const paint=()=>{
    const rows=reminders(),groups=[rows.filter(x=>x.due),rows.filter(x=>!x.due&&x.r?.waiting),rows.filter(x=>!x.due&&!x.r?.waiting)];
    const requests=L.pendingRequests(),due=L.dueRequests(),weekly=L.weeklyItems(requests);
    const tabs=[['due','回看',groups[0].length+due.length],['requests','需求',requests.length],['weekly','周回顾',weekly.count]];
    d.q('[data-review-tabs]').innerHTML=tabs.map(([key,label,count])=>'<button data-review-tab="'+key+'" aria-pressed="'+(tab===key)+'">'+label+(count?' '+count:'')+'</button>').join('');
    const panel=d.q('[data-reviews]');
    if(tab==='weekly'){panel.innerHTML=L.weeklyPanel(weekly);return;}
    if(tab==='requests'){panel.innerHTML=requests.map(L.requestCard).join('')||'<p class="hint">没有待决定的需求。先记下原话，确认接下后再转成任务。</p>';return;}
    const dueSection=due.length?'<section><h3>待确认的需求</h3>'+due.map(L.requestCard).join('')+'</section>':'';
    panel.innerHTML=dueSection+(rows.length?groups.map((list,i)=>list.length?'<section><h3>'+['该回看了','等回复','稍后提醒与截止'][i]+' <span class="count">'+list.length+'</span></h3>'+list.map(reviewCard).join('')+'</section>':'').join(''):due.length?'':'<p class="hint">没有待回看的事。在当天或任务里点“等回复”或“提醒我”，到时这里会提醒你。</p>');
   };
   d.on('[data-close]','click',()=>d.close());
   d.on('[data-review-tabs]','click',e=>{
    const choice=e.target.closest('[data-review-tab]');
    if(choice){tab=choice.dataset.reviewTab;paint();d.q('.dialog-body').scrollTop=0;}
   });
   d.on('[data-reviews]','click',e=>{
    const request=e.target.closest('[data-request-action]');
    if(request)return L.handleRequest(request);
    const b=e.target.closest('[data-ref]');
    if(b)L.handleReviewClick(b,id=>L.openTask(id));
   });
   unsub=L.store.subscribe(paint);L.refreshReviews=paint;paint();
  },onClose:()=>{unsub?.();L.refreshReviews=null;}});
};
let nextCheck=Infinity;
L.paintReviews=function(){
 const nav=document.getElementById('mobileNav');
 if(!nav||!L.store?.state.loaded||!L.dayPlanningEnabled())return;
 if(!nav.querySelector('[data-act="reviews"]')){
  const plus=nav.querySelector('.mobile-create');
  plus.insertAdjacentHTML('beforebegin','<button data-act="today">'+icon('target')+'<span>今天</span></button>');
  plus.insertAdjacentHTML('afterend','<button data-act="reviews">'+icon('timer')+'<span>回看</span><b hidden></b></button>');
 }
 const rows=reminders(),due=rows.filter(row=>row.due),badge=nav.querySelector('[data-act="reviews"] b');
 const requests=L.dueRequests(),total=due.length+requests.length,weekend=[0,6].includes(new Date().getDay());
 const weekly=weekend?L.weeklyItems().count:0;
 badge.parentElement.dataset.tab=!total&&weekly?'weekly':'due';
 badge.hidden=!total&&!weekly;badge.textContent=total||(weekly?'周':'');
 nextCheck=Infinity;
 for(const {r} of rows)if(r&&!r.due)nextCheck=Math.min(nextCheck,r.time);
 if(document.visibilityState!=='visible'||(!total&&!weekly)||L.store.state.pending)return;
 // Per-device acknowledgement silences repeated prompts, never the visible queue.
 const seen=L.read('review-seen',[]),keys=due.flatMap(({task,r,urgent,deadline})=>{
  const id=C.id(task);
  return [...(r?.due?[id+'@'+r.time]:[]),...(urgent?[id+'#'+deadline]:[])];
 });
 keys.push(...requests.map(n=>C.id(n)+'@'+C.day(n['需求回看日'])));
 if(weekly)keys.push('week@'+C.weekDays(C.localDay())[0]);
 if(keys.every(k=>seen.includes(k)))return;
 L.save('review-seen',keys);
 const text=!total?'周回顾 · '+weekly+' 件事待决定':total===1&&due[0]?.r?.due&&due[0].r.waiting?'收到回复了吗？':total+' 件事该回看了';
 L.toast(text,{label:'查看',run:()=>{if(!L.refreshReviews)L.openReviews(total?'due':'weekly');}});
};
L.checkReviewTime=function(force=false){
 if(!force&&Date.now()<nextCheck)return;
 L.paintReviews();L.refreshDayBoard?.();L.refreshReviews?.();
};
})();
