/* Structured outline notes & auto-laid-out flow viewer for OneDay.
   Persists as clean, human-readable Markdown so backups, search, and legacy tasks stay 100% compatible. */
(function(root,factory){
 const api=factory(root.OneDayLiteCore||(typeof require==='function'?require('./core.js'):null));
 if(typeof module==='object'&&module.exports)module.exports=api;
 else root.OneDayOutline=api;
})(typeof window!=='undefined'?window:globalThis,function(C){
'use strict';

const STATUS_FROM_CHAR={' ':'todo','~':'doing','x':'done','X':'done','?':'wait'};
const CHAR_FROM_STATUS={todo:' ',doing:'~',done:'x',wait:'?'};
const STATUS_LABEL={todo:'待做',doing:'推进中',done:'已完成',wait:'等回复'};
const STATUS_CYCLE={todo:'done',done:'wait',wait:'doing',doing:'todo'};
const esc=v=>String(v==null?'':v).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let seq=0;
const uid=()=>'ol-'+(++seq)+'-'+Math.random().toString(36).slice(2,6);
const todayStr=()=>C?C.localDay():new Date().toISOString().slice(0,10);

function parseNodeMeta(raw){
 let text=String(raw||'').trim();
 let spawned=null;
 text=text.replace(/\s*↗\s*\[([^\]\n]+)\]\(oneday-task:\/\/([^)\s]+)\)\s*/g,(_,title,id)=>{spawned={id,title};return ' ';});
 let date='';
 text=text.replace(/\s*\((\d{4}-\d{2}-\d{2})\)\s*/g,(_,d)=>{if(!date)date=d;return ' ';});
 const people=[];
 text=text.replace(/(?:^|\s)@([^\s@#()\[\]<>]{1,24})/g,(m,name)=>{
  if(!people.includes(name))people.push(name);
  return ' ';
 });
 return {text:text.replace(/\s+/g,' ').trim(),people,date,spawned};
}

function parse(markdown,fallbackTitle=''){
 const raw=String(markdown||'').replace(/\r\n?/g,'\n');
 const lines=raw.split('\n');
 let title=String(fallbackTitle||'').trim();
 let startIdx=0;
 if(lines.length&&lines[0].trim()&&!/^\s*([-*+]|\d+\.)\s+/.test(lines[0])){
  const first=lines[0].replace(/^#{1,6}\s+/,'').trim();
  if(!title||first===title){title=first;startIdx=1;while(startIdx<lines.length&&!lines[startIdx].trim())startIdx++;}
 }
 const nodes=[];
 const freeLines=[];
 let inFree=false;
 for(let i=startIdx;i<lines.length;i++){
  const line=lines[i];
  if(!line.trim()){if(inFree)freeLines.push('');continue;}
  if(!inFree){
   const itemMatch=line.match(/^(\s*)(?:[-*+]|\d+\.)\s+(?:\[([ xX~?])\]\s*)?(.*)$/);
   if(itemMatch){
    const indent=Math.floor(itemMatch[1].replace(/\t/g,'  ').length/2);
    const prevDepth=nodes.length?nodes[nodes.length-1].depth:-1;
    const depth=Math.max(0,Math.min(indent,prevDepth+1));
    const status=itemMatch[2]!==undefined?(STATUS_FROM_CHAR[itemMatch[2]]||'todo'):'todo';
    const meta=parseNodeMeta(itemMatch[3]);
    nodes.push({id:uid(),depth,status,text:meta.text,people:meta.people,date:meta.date,result:'',spawned:meta.spawned,collapsed:false});
    continue;
   }
   const resultMatch=line.match(/^\s*>\s?(?:结果[：:]\s*)?(.*)$/);
   if(resultMatch&&nodes.length){
    const last=nodes[nodes.length-1];
    last.result=last.result?last.result+'\n'+resultMatch[1].trim():resultMatch[1].trim();
    continue;
   }
  }
  inFree=true;
  freeLines.push(line);
 }
 return {title,nodes,freeform:freeLines.join('\n').trim()};
}

function serializeNode(n){
 const pad='  '.repeat(Math.max(0,n.depth||0));
 const mark=CHAR_FROM_STATUS[n.status]||' ';
 const parts=[String(n.text||'').replace(/\r?\n/g,' ').trim()];
 if(n.people?.length)parts.push(n.people.map(p=>'@'+p.trim()).filter(p=>p.length>1).join(' '));
 if(n.date)parts.push('('+n.date+')');
 if(n.spawned?.id)parts.push('↗ ['+(n.spawned.title||'关联任务').replace(/[\[\]]/g,'')+'](oneday-task://'+n.spawned.id+')');
 const lines=[pad+'- ['+mark+'] '+parts.filter(Boolean).join(' ')];
 const res=String(n.result||'').trim();
 if(res){
  for(const rline of res.split('\n'))if(rline.trim())lines.push(pad+'  > 结果：'+rline.trim());
 }
 return lines.join('\n');
}

function serialize({title='',nodes=[],freeform=''}){
 const cleanTitle=String(title||'').trim();
 const validNodes=nodes.filter(n=>String(n.text||'').trim()||String(n.result||'').trim()||n.spawned);
 const bodyParts=[];
 if(validNodes.length)bodyParts.push(validNodes.map(serializeNode).join('\n'));
 if(String(freeform||'').trim())bodyParts.push(String(freeform).trim());
 const body=bodyParts.join('\n\n');
 if(!cleanTitle)return body;
 return body?cleanTitle+'\n\n'+body:cleanTitle;
}

function fromDiagramDoc(doc){
 if(!doc||!Array.isArray(doc.nodes))return {title:'',nodes:[],freeform:''};
 const byId=new Map(doc.nodes.map(n=>[n.id,n]));
 const children=new Map(),hasParent=new Set();
 for(const e of doc.edges||[]){
  if(e.from===e.to)continue;
  if(!children.has(e.from))children.set(e.from,[]);
  children.get(e.from).push({to:e.to,label:e.label||''});
  hasParent.add(e.to);
 }
 const nodes=[],visited=new Set();
 const rootId=doc.nodes[0]?.id;
 function walk(id,depth,edgeLabel){
  if(visited.has(id))return;visited.add(id);
  const n=byId.get(id);if(!n)return;
  if(id!==rootId){
   const text=(edgeLabel?'['+edgeLabel+'] ':'')+String(n.text||'').replace(/\n/g,' / ').trim();
   nodes.push({id:uid(),depth:Math.max(0,depth),status:'todo',text,people:[...(n.people||[])],date:(n.when||'').slice(0,10),result:'',spawned:n.kind==='task'&&n.taskId?{id:n.taskId,title:n.text||'关联任务'}:null,collapsed:false});
  }
  for(const ch of children.get(id)||[])walk(ch.to,id===rootId?0:depth+1,ch.label);
 }
 if(rootId)walk(rootId,0,'');
 for(const n of doc.nodes)if(!visited.has(n.id))walk(n.id,0,'');
 return {title:doc.title||doc.nodes[0]?.text||'',nodes,freeform:''};
}

function summaryStats(nodes){
 const list=nodes||[];
 const total=list.length,done=list.filter(n=>n.status==='done').length,wait=list.filter(n=>n.status==='wait').length;
 const people=[...new Set(list.flatMap(n=>n.people||[]))];
 const latest=[...list].filter(n=>n.date||n.result).sort((a,b)=>(b.date||'').localeCompare(a.date||''))[0]||null;
 return {total,done,wait,people,latest};
}

function subtreeEnd(nodes,idx){
 const d=nodes[idx].depth;let end=idx+1;
 while(end<nodes.length&&nodes[end].depth>d)end++;
 return end;
}

function moveStep(nodes,idx,dir){
 if(!Array.isArray(nodes)||idx<0||idx>=nodes.length||!dir)return false;
 const end=subtreeEnd(nodes,idx),block=nodes.slice(idx,end);
 if(dir<0){
  if(idx===0)return false;
  let target=idx-1;
  while(target>0&&nodes[target].depth>block[0].depth)target--;
  nodes.splice(idx,block.length);
  const maxDepth=target>0?nodes[target-1].depth+1:0;
  const shift=block[0].depth>maxDepth?maxDepth-block[0].depth:0;
  if(shift)for(const x of block)x.depth=Math.max(0,x.depth+shift);
  nodes.splice(target,0,...block);
  return true;
 }
 if(end>=nodes.length)return false;
 const nextEnd=subtreeEnd(nodes,end);
 nodes.splice(idx,block.length);
 const insertAt=nextEnd-block.length;
 const maxDepth=insertAt>0?nodes[insertAt-1].depth+1:0;
 const shift=block[0].depth>maxDepth?maxDepth-block[0].depth:0;
 if(shift)for(const x of block)x.depth=Math.max(0,x.depth+shift);
 nodes.splice(insertAt,0,...block);
 return true;
}

function snippet(body,title=''){
 const raw=String(body||'');
 if(!raw||/^<!--oneday-diagram:\d+-->/.test(raw))return '';
 const parsed=parse(raw,title),st=summaryStats(parsed.nodes);
 if(!st.total)return '';
 const parts=[st.done+'/'+st.total+'步'];
 if(st.wait)parts.push('⏳'+st.wait);
 if(st.people.length)parts.push('@'+st.people.slice(0,2).join(' @'));
 if(st.latest?.result)parts.push('结果：'+st.latest.result.slice(0,32));
 else if(st.latest?.text)parts.push(st.latest.text.slice(0,32));
 return parts.join(' · ');
}

function daysBetween(fromDay,toDay){
 if(!fromDay||!toDay)return 0;
 const a=Date.parse(fromDay+'T00:00:00Z'),b=Date.parse(toDay+'T00:00:00Z');
 return Number.isFinite(a)&&Number.isFinite(b)?Math.max(0,Math.round((b-a)/86400000)):0;
}

function extractWaiting(tasks,today=todayStr()){
 const out=[];
 for(const task of tasks||[]){
  if(task['回收站']||(C?C.terminal(task['任务状态']):task['任务状态']==='完成'))continue;
  const tid=C?C.id(task):(task._id||task.id),title=task['任务标题']||'未命名任务',area=task['任务归属']||'';
  const body=task['任务详情']??task['任务描述']??'';
  if(body&&!/^<!--oneday-diagram:\d+-->/.test(body)){
   const parsed=parse(body,title);
   for(const n of parsed.nodes){
    if(n.status!=='wait')continue;
    out.push({taskId:tid,taskTitle:title,area,source:'outline',text:n.text||'等待中',people:n.people||[],date:n.date||'',daysWaiting:n.date?daysBetween(n.date,today):0,result:n.result||'',due:true});
   }
  }
  const rev=C?.reviewOf?.(task);
  if(rev?.waiting){
   out.push({taskId:tid,taskTitle:title,area,source:'review',text:rev.note||'等待回复',people:rev.person?[rev.person]:[],date:rev.date||'',daysWaiting:rev.date&&rev.date<=today?daysBetween(rev.date,today):0,result:'',due:!!rev.due});
  }
 }
 return out.sort((a,b)=>(b.daysWaiting-a.daysWaiting)||(Number(b.due)-Number(a.due))||String(a.date||'9999').localeCompare(String(b.date||'9999')));
}

function allPeopleAcrossTasks(tasks){
 const map=new Map();
 for(const task of tasks||[]){
  if(task['回收站'])continue;
  const done=C?C.terminal(task['任务状态']):task['任务状态']==='完成';
  const body=task['任务详情']??task['任务描述']??'';
  if(!body||/^<!--oneday-diagram:\d+-->/.test(body))continue;
  const parsed=parse(body,task['任务标题']);
  const seenInTask=new Set();
  for(const n of parsed.nodes){
   for(const p of n.people||[]){
    if(!map.has(p))map.set(p,{name:p,count:0,waiting:0});
    const stat=map.get(p);
    if(!seenInTask.has(p)){stat.count++;seenInTask.add(p);}
    if(!done&&n.status==='wait')stat.waiting++;
   }
  }
 }
 return [...map.values()].sort((a,b)=>(b.waiting-a.waiting)||(b.count-a.count)||a.name.localeCompare(b.name));
}

function searchTask(task,rawQuery,tags=[]){
 const q=String(rawQuery||'').trim().toLocaleLowerCase();
 const title=String(task['任务标题']||''),body=String(task['任务详情']??task['任务描述']??'');
 if(!q)return {matched:true,snippet:snippet(body,title)};
 const tagStr=(tags||[]).join(' ');
 const isDiagram=/^<!--oneday-diagram:\d+-->/.test(body);
 if(!isDiagram&&body){
  const parsed=parse(body,title);
  const qNoAt=q.startsWith('@')?q.slice(1):q;
  for(const n of parsed.nodes){
   const hitPerson=qNoAt&&(n.people||[]).some(p=>p.toLocaleLowerCase().includes(qNoAt));
   const hitText=n.text.toLocaleLowerCase().includes(q);
   const hitRes=n.result.toLocaleLowerCase().includes(q);
   if(hitPerson||hitText||hitRes){
    const sym=n.status==='done'?'✓ ':n.status==='wait'?'⏳ ':n.status==='doing'?'◐ ':'○ ';
    const line=sym+n.text+(n.people?.length?' @'+n.people.join(' @'):'')+(n.result?' · 结果：'+n.result:'');
    return {matched:true,snippet:line};
   }
  }
  if(parsed.freeform.toLocaleLowerCase().includes(q))return {matched:true,snippet:parsed.freeform.slice(0,90)};
 }
 if((title+' '+body+' '+tagStr).toLocaleLowerCase().includes(q))return {matched:true,snippet:snippet(body,title)};
 return {matched:false,snippet:''};
}

/* Extract chronological "what I did and when" activity feed across all tasks. */
function extractActivities(tasks,fromDate,toDate,notesByTask=new Map()){
 const byDay=new Map();
 const ensure=(day,task)=>{
  if(!day||day<fromDate||day>toDate)return null;
  if(!byDay.has(day))byDay.set(day,new Map());
  const map=byDay.get(day);
  const tid=C?C.id(task):(task._id||task.id);
  if(!map.has(tid))map.set(tid,{task,id:tid,title:task['任务标题']||'未命名任务',completed:false,steps:[],notes:[],people:new Set()});
  return map.get(tid);
 };
 for(const task of tasks||[]){
  if(task['回收站'])continue;
  const tid=C?C.id(task):(task._id||task.id);
  const doneDay=C?C.completedDay(task):'';
  if(doneDay){const entry=ensure(doneDay,task);if(entry)entry.completed=true;}
  const pNotes=C?C.progressNotes(task):{};
  for(const d of (C?C.progressDays(task):[])){
   const entry=ensure(d,task);
   if(entry&&pNotes[d])entry.notes.push(pNotes[d]);
  }
  const body=task['任务详情']??task['任务描述']??'';
  if(body&&!/^<!--oneday-diagram:\d+-->/.test(body)){
   const parsed=parse(body,task['任务标题']);
   for(const n of parsed.nodes){
    if(!n.date)continue;
    const entry=ensure(n.date,task);
    if(!entry)continue;
    entry.steps.push({status:n.status,text:n.text,result:n.result,people:n.people,spawned:n.spawned});
    for(const p of n.people)entry.people.add(p);
   }
  }
  for(const note of (notesByTask.get(tid)||[])){
   const d=String(note['创建时间']||'').slice(0,10);
   const entry=ensure(d,task);
   if(entry){const txt=String(note['便签内容']||'').trim();if(txt&&!/^<!--oneday-diagram:\d+-->/.test(txt))entry.notes.push(txt.slice(0,200));}
  }
 }
 return [...byDay.entries()].sort((a,b)=>b[0].localeCompare(a[0])).map(([date,taskMap])=>({
  date,
  items:[...taskMap.values()].map(item=>({...item,people:[...item.people]}))
 }));
}

function formatTimelineMarkdown(days,heading='工作与行动回顾',{groupBy='day'}={}){
 const lines=['# '+heading,''];
 if(!days.length){lines.push('这段时间还没有记录到行动节点。');return lines.join('\n');}
 if(groupBy==='task'){
  const byTask=new Map();
  for(const day of days){
   for(const item of day.items){
    if(!byTask.has(item.id))byTask.set(item.id,{id:item.id,title:item.title,completed:false,people:new Set(),entries:[]});
    const rec=byTask.get(item.id);
    if(item.completed)rec.completed=true;
    for(const p of item.people||[])rec.people.add(p);
    for(const s of item.steps)rec.entries.push({date:day.date,kind:'step',s});
    for(const n of item.notes)rec.entries.push({date:day.date,kind:'note',text:n});
    if(!item.steps.length&&!item.notes.length)rec.entries.push({date:day.date,kind:'mark',completed:item.completed});
   }
  }
  for(const rec of byTask.values()){
   const badge=rec.completed?'（已完成）':'';
   const who=rec.people.size?' · 相关：'+[...rec.people].join('、'):'';
   lines.push('## '+rec.title+badge+who);
   for(const e of rec.entries){
    if(e.kind==='step'){
     const sym=e.s.status==='done'?'✓':e.s.status==='wait'?'⏳':e.s.status==='doing'?'◐':'○';
     lines.push('- ['+e.date.slice(5)+'] '+sym+' '+e.s.text+(e.s.people?.length?' @'+e.s.people.join(' @'):'')+(e.s.result?' → 结果：'+e.s.result:''));
    }else if(e.kind==='note')lines.push('- ['+e.date.slice(5)+'] 推进：'+e.text);
    else lines.push('- ['+e.date.slice(5)+'] '+(e.completed?'当天完成此事项':'当天推进了此事项'));
   }
   lines.push('');
  }
  return lines.join('\n').trim();
 }
 for(const day of days){
  lines.push('## '+day.date,'');
  for(const item of day.items){
   const badge=item.completed?'（已完成）':'';
   const who=item.people.length?' · 相关：'+item.people.join('、'):'';
   lines.push('### '+item.title+badge+who);
   for(const s of item.steps){
    const sym=s.status==='done'?'✓':s.status==='wait'?'⏳':s.status==='doing'?'◐':'○';
    lines.push('- '+sym+' '+s.text+(s.people?.length?' @'+s.people.join(' @'):'')+(s.result?' → 结果：'+s.result:''));
   }
   for(const n of item.notes)lines.push('- 推进：'+n);
   if(!item.steps.length&&!item.notes.length)lines.push(item.completed?'- 当天完成此事项':'- 当天推进了此事项');
   lines.push('');
  }
 }
 return lines.join('\n').trim();
}

/* Auto-laid-out tree/flow SVG: zero overlapping, zero manual coordinate fiddling. */
function renderFlowSVG(title,nodes){
 const list=(nodes||[]).filter(n=>n.text||n.result||n.spawned);
 const rootNode={id:'__root__',title:true,text:title||'未命名事项',status:'doing',people:[],date:'',result:'',children:[]};
 const stack=[{depth:-1,node:rootNode}];
 for(const n of list){
  const item={...n,children:[]};
  while(stack.length>1&&stack[stack.length-1].depth>=n.depth)stack.pop();
  stack[stack.length-1].node.children.push(item);
  stack.push({depth:n.depth,node:item});
 }
 const colW=240,gapX=52,gapY=16;
 const charW=ch=>ch.charCodeAt(0)>0x2e80?2:1.08;
 const wrapText=(str,maxUnits,maxLines=2)=>{
  const s=String(str||''),lines=[];let cur='',w=0;
  for(const ch of s){
   const cw=charW(ch);
   if(w+cw>maxUnits){
    if(lines.length===maxLines-1){lines.push(cur.slice(0,-1)+'…');return lines;}
    lines.push(cur);cur=ch;w=cw;
   }else{cur+=ch;w+=cw;}
  }
  if(cur||!lines.length)lines.push(cur);
  return lines;
 };
 const trimUnits=(str,maxUnits)=>wrapText(str,maxUnits,1)[0];
 function measure(node){
  const sym=node.title?'':node.status==='done'?'✓ ':node.status==='wait'?'⏳ ':node.status==='doing'?'◐ ':'○ ';
  node.w=node.title?210:colW;
  node.lines=wrapText(sym+node.text,node.title?26:30,2);
  const hasMeta=!!(node.people?.length||node.date||node.spawned);
  const hasRes=!!node.result;
  node.h=Math.min(140,22+node.lines.length*19+(hasMeta?19:0)+(hasRes?19:0));
  if(!node.children.length){node.span=node.h;return node.span;}
  const sum=node.children.reduce((s,c)=>s+measure(c),0)+(node.children.length-1)*gapY;
  node.span=Math.max(node.h,sum);
  return node.span;
 }
 measure(rootNode);
 const placed=[],edges=[];
 function place(node,x,top){
  node.x=x;node.y=top+(node.span-node.h)/2;
  placed.push(node);
  if(!node.children.length)return;
  const total=node.children.reduce((s,c)=>s+c.span,0)+(node.children.length-1)*gapY;
  let y=top+(node.span-total)/2;
  for(const c of node.children){
   place(c,x+node.w+gapX,y);
   edges.push({from:node,to:c});
   y+=c.span+gapY;
  }
 }
 place(rootNode,24,24);
 const maxX=Math.max(...placed.map(n=>n.x+n.w))+28;
 const maxY=Math.max(...placed.map(n=>n.y+n.h))+28;
 const colors={
  todo:{fill:'var(--surface)',stroke:'var(--line2)',dot:'#8b98a5'},
  doing:{fill:'var(--green-soft)',stroke:'var(--green)',dot:'var(--green)'},
  done:{fill:'color-mix(in srgb,var(--green-soft) 55%,var(--surface))',stroke:'var(--green)',dot:'var(--green)'},
  wait:{fill:'var(--warm-soft)',stroke:'var(--warm)',dot:'var(--warm)'}
 };
 const paths=edges.map(({from,to})=>{
  const x1=from.x+from.w,y1=from.y+from.h/2,x2=to.x,y2=to.y+to.h/2,mx=(x1+x2)/2;
  return '<path class="ol-flow-edge" d="M '+x1+' '+y1+' C '+mx+' '+y1+' '+mx+' '+y2+' '+x2+' '+y2+'"/>';
 }).join('');
 const boxes=placed.map(n=>{
  const c=n.title?{fill:'var(--ink)',stroke:'var(--ink)',dot:'var(--surface)'}:(colors[n.status]||colors.todo);
  const fg=n.title?'var(--surface)':'var(--ink)';
  const meta=[...(n.people||[]).map(p=>'@'+p),n.date?n.date.slice(5):'',n.spawned?'↗衍生':''].filter(Boolean).join(' · ');
  let y=n.y+22,inner='';
  for(const line of n.lines){
   inner+='<text x="'+(n.x+12)+'" y="'+y+'" fill="'+fg+'" font-size="13" font-weight="'+(n.title?'650':'550')+'">'+esc(line)+'</text>';
   y+=19;
  }
  if(meta){inner+='<text x="'+(n.x+12)+'" y="'+y+'" fill="'+(n.title?'var(--surface)':'var(--green)')+'" font-size="11" opacity="0.88">'+esc(trimUnits(meta,34))+'</text>';y+=19;}
  if(n.result){inner+='<text x="'+(n.x+12)+'" y="'+y+'" fill="'+(n.title?'var(--surface)':'var(--muted)')+'" font-size="11">'+esc(trimUnits('结果：'+n.result,34))+'</text>';}
  return '<g class="ol-flow-node'+(n.title?' is-root':'')+'" data-ol-flow-id="'+esc(n.id)+'"><rect x="'+n.x+'" y="'+n.y+'" width="'+n.w+'" height="'+n.h+'" rx="10" fill="'+c.fill+'" stroke="'+c.stroke+'" stroke-width="'+(n.title?0:1.4)+'"/>'+inner+'</g>';
 }).join('');
 return '<svg class="ol-flow-svg" viewBox="0 0 '+maxX+' '+maxY+'" width="'+maxX+'" height="'+maxY+'" role="img" aria-label="'+esc(title)+' 脉络流程图">'+paths+boxes+'</svg>';
}

function mount(host,{title='',value='',readOnly=false,onChange=()=>{},onActivity=()=>{},onSpawnTask=null,onOpenTask=null,onOpenCanvas=null,hasLegacyCanvas=false}={}){
 let model=parse(value,title);
 let mode='outline',filter='all',personFilter='',editingResultId='',editingPeopleId='',editingDateId='',freeOpen=!!model.freeform;
 if(!model.nodes.length&&!readOnly)model.nodes.push({id:uid(),depth:0,status:'todo',text:'',people:[],date:'',result:'',spawned:null,collapsed:false});
 const autosize=el=>{if(!el)return;el.style.height='auto';el.style.height=Math.max(28,el.scrollHeight)+'px';};
 const autosizeAll=()=>host.querySelectorAll('[data-ol-input]').forEach(autosize);

 function emit(){
  if(readOnly)return;
  onChange(serialize(model),model);
 }
 function visibleNodes(){
  const out=[],hiddenDepths=[];
  for(let i=0;i<model.nodes.length;i++){
   const n=model.nodes[i];
   while(hiddenDepths.length&&n.depth<=hiddenDepths[hiddenDepths.length-1])hiddenDepths.pop();
   const collapsedHidden=hiddenDepths.length>0;
   const hasKids=i+1<model.nodes.length&&model.nodes[i+1].depth>n.depth;
   if(n.collapsed&&hasKids)hiddenDepths.push(n.depth);
   if(collapsedHidden)continue;
   if(filter==='open'&&n.status==='done')continue;
   if(filter==='result'&&!n.result)continue;
   if(personFilter&&!(n.people||[]).includes(personFilter))continue;
   out.push({node:n,index:i,hasKids});
  }
  return out;
 }
 function focusRow(id,atEnd=true){
  requestAnimationFrame(()=>{
   const el=host.querySelector('[data-ol-input="'+id+'"]');
   if(!el)return;
   el.focus({preventScroll:true});
   if(atEnd&&typeof el.setSelectionRange==='function'){const len=el.value.length;el.setSelectionRange(len,len);}
  });
 }
 function allPeople(){return [...new Set(model.nodes.flatMap(n=>n.people||[]))];}

 function render(){
  const stats=summaryStats(model.nodes);
  const people=allPeople();
  const rows=visibleNodes();
  const topBar='<div class="ol-head">'+
   '<div class="segmented ol-mode" role="group" aria-label="视图切换">'+
    '<button type="button" class="'+(mode==='outline'?'on':'')+'" data-ol-mode="outline">脉络大纲</button>'+
    '<button type="button" class="'+(mode==='flow'?'on':'')+'" data-ol-mode="flow">流程图</button>'+
   '</div>'+
   '<span class="ol-stats">'+(stats.total?stats.done+'/'+stats.total+' 步':'记下步骤、分支、相关人与结果')+'</span>'+
   (onOpenCanvas?'<button type="button" class="text-button ol-canvas-btn" data-ol-canvas>'+(hasLegacyCanvas?'打开原画布':'自由画布')+'</button>':'')+
  '</div>';
  const filterBar=(mode==='outline'&&(stats.total>2||people.length))?'<div class="ol-filters">'+
   [['all','全部'],['open','未完成'],['result','有结果']].map(([k,l])=>'<button type="button" class="ol-chip'+(filter===k&&!personFilter?' on':'')+'" data-ol-filter="'+k+'">'+l+'</button>').join('')+
   people.slice(0,6).map(p=>'<button type="button" class="ol-chip ol-person-chip'+(personFilter===p?' on':'')+'" data-ol-person="'+esc(p)+'">@'+esc(p)+'</button>').join('')+
  '</div>':'';

  let body='';
  if(mode==='flow'){
   body='<div class="ol-flow-wrap">'+(stats.total?renderFlowSVG(model.title||title,model.nodes):'<p class="empty-small">在大纲里写几步，这里会自动生成整齐的流程图。</p>')+'</div>';
  }else{
   body='<div class="ol-list">'+rows.map(({node:n,hasKids})=>{
    const stIcon=n.status==='done'?'✓':n.status==='wait'?'⏳':n.status==='doing'?'◐':'';
    const metaTags=(n.people||[]).map(p=>'<button type="button" class="ol-tag ol-tag-person" data-ol-rm-person="'+esc(p)+'" data-id="'+n.id+'" title="点击移除 @'+esc(p)+'">@'+esc(p)+'</button>').join('')+
     (n.date?(readOnly?'<span class="ol-tag ol-tag-date" title="记录日期">'+esc(n.date.slice(5))+'</span>':'<button type="button" class="ol-tag ol-tag-date" data-ol-act="date" data-id="'+n.id+'" title="点击修改日期（'+esc(n.date)+'）">'+esc(n.date.slice(5))+'</button>'):'')+
     (n.spawned?'<button type="button" class="ol-tag ol-tag-spawn" data-ol-open-task="'+esc(n.spawned.id)+'">↗ '+esc(n.spawned.title)+'</button>':'');
    const showRes=!!n.result||editingResultId===n.id;
    const showPeople=editingPeopleId===n.id;
    const showDate=editingDateId===n.id;
    return '<div class="ol-row is-'+n.status+'" data-ol-id="'+n.id+'" style="--depth:'+n.depth+'">'+
     '<div class="ol-row-main">'+
      (hasKids?'<button type="button" class="ol-fold" data-ol-act="fold" data-id="'+n.id+'" aria-label="'+(n.collapsed?'展开':'折叠')+'分支">'+(n.collapsed?'▸':'▾')+'</button>':'<span class="ol-fold-spacer"></span>')+
      '<button type="button" class="ol-dot is-'+n.status+'" data-ol-act="status" data-id="'+n.id+'" title="'+STATUS_LABEL[n.status]+'（点击切换）" aria-label="切换状态">'+stIcon+'</button>'+
      '<textarea class="ol-input" rows="1" data-ol-input="'+n.id+'" placeholder="'+(n.depth?'细小分支或细节…':'记一步进展，输入 @人名 自动标记…')+'"'+(readOnly?' readonly':'')+'>'+esc(n.text)+'</textarea>'+
      (metaTags?'<span class="ol-meta">'+metaTags+'</span>':'')+
      (readOnly?'':'<span class="ol-tools">'+
       '<button type="button" data-ol-act="child" data-id="'+n.id+'" title="加细小分支（Tab）">↳</button>'+
       '<button type="button" data-ol-act="result" data-id="'+n.id+'" title="记结果 / 结论">结</button>'+
       '<button type="button" data-ol-act="people" data-id="'+n.id+'" title="标记相关人">@</button>'+
       (!n.date?'<button type="button" data-ol-act="date" data-id="'+n.id+'" title="补记或设置日期">日</button>':'')+
       (onSpawnTask&&!n.spawned?'<button type="button" data-ol-act="spawn" data-id="'+n.id+'" title="衍生为新任务">↗</button>':'')+
       '<button type="button" class="danger-text" data-ol-act="del" data-id="'+n.id+'" title="删除">×</button>'+
      '</span>')+
     '</div>'+
     (showDate?'<div class="ol-inline-pop ol-date-pop"><input class="input" type="date" data-ol-date-input="'+n.id+'" value="'+esc(n.date||todayStr())+'"><div class="ol-pop-picks"><button type="button" data-ol-pick-date="'+todayStr()+'" data-id="'+n.id+'">今天</button><button type="button" data-ol-pick-date="'+(C?C.plusDays(todayStr(),-1):'')+'" data-id="'+n.id+'">昨天</button>'+(n.date?'<button type="button" data-ol-pick-date="" data-id="'+n.id+'">清除日期</button>':'')+'</div></div>':'')+
     (showPeople?'<div class="ol-inline-pop"><input class="input" type="text" data-ol-people-input="'+n.id+'" placeholder="输入相关人姓名后回车，多人空格分隔" value="">'+
      (people.length?'<div class="ol-pop-picks">'+people.map(p=>'<button type="button" data-ol-pick-person="'+esc(p)+'" data-id="'+n.id+'">@'+esc(p)+'</button>').join('')+'</div>':'')+'</div>':'')+
     (showRes?'<div class="ol-result-row"><span class="ol-result-label">结果</span><input type="text" class="ol-result-input" data-ol-result-input="'+n.id+'" value="'+esc(n.result)+'" placeholder="结果如何？停在哪了？"'+(readOnly?' readonly':'')+'></div>':'')+
    '</div>';
   }).join('')+'</div>'+
   (readOnly?'':'<div class="ol-foot"><button type="button" class="text-button" data-ol-add>+ 添加一步</button><span class="ol-kbd-hint">Enter 下一步 · Tab 分支 · Alt+↑↓ 调序 · @人名</span><button type="button" class="text-button push" data-ol-toggle-free>'+(freeOpen?'收起补充备注':'+ 补充长备注')+'</button></div>')+
   (freeOpen?'<div class="ol-free-wrap"><textarea class="input ol-free" data-ol-free rows="3" placeholder="不适合按步骤拆的参考资料、背景原文…"'+(readOnly?' readonly':'')+'>'+esc(model.freeform)+'</textarea></div>':'');
  }
  host.innerHTML='<div class="ol-root">'+topBar+filterBar+body+'</div>';
  autosizeAll();
 }

 function extractInlinePeople(n){
  const m=parseNodeMeta(n.text);
  if(!m.people.length)return false;
  for(const p of m.people)if(!n.people.includes(p))n.people.push(p);
  n.text=m.text;return true;
 }
 function addStep(afterIdx,depth,focus=true){
  const node={id:uid(),depth:Math.max(0,depth),status:'todo',text:'',people:[],date:'',result:'',spawned:null,collapsed:false};
  model.nodes.splice(afterIdx+1,0,node);
  emit();render();
  if(focus)focusRow(node.id,false);
  return node;
 }

 host.addEventListener('click',async e=>{
  const modeBtn=e.target.closest('[data-ol-mode]');
  if(modeBtn){mode=modeBtn.dataset.olMode;render();return;}
  if(e.target.closest('[data-ol-canvas]')){onOpenCanvas?.();return;}
  const fBtn=e.target.closest('[data-ol-filter]');
  if(fBtn){filter=fBtn.dataset.olFilter;personFilter='';render();return;}
  const pBtn=e.target.closest('[data-ol-person]');
  if(pBtn){personFilter=personFilter===pBtn.dataset.olPerson?'':pBtn.dataset.olPerson;filter='all';render();return;}
  const flowNode=e.target.closest('[data-ol-flow-id]');
  if(flowNode&&flowNode.dataset.olFlowId!=='__root__'){mode='outline';filter='all';personFilter='';render();focusRow(flowNode.dataset.olFlowId);return;}
  const openT=e.target.closest('[data-ol-open-task]');
  if(openT){onOpenTask?.(openT.dataset.olOpenTask);return;}
  if(e.target.closest('[data-ol-add]')){addStep(model.nodes.length-1,0,true);return;}
  if(e.target.closest('[data-ol-toggle-free]')){freeOpen=!freeOpen;render();if(freeOpen)host.querySelector('[data-ol-free]')?.focus();return;}
  const rmP=e.target.closest('[data-ol-rm-person]');
  if(rmP&&!readOnly){
   const n=model.nodes.find(x=>x.id===rmP.dataset.id);
   if(n){n.people=(n.people||[]).filter(p=>p!==rmP.dataset.olRmPerson);emit();render();}
   return;
  }
  const pickP=e.target.closest('[data-ol-pick-person]');
  if(pickP&&!readOnly){
   const n=model.nodes.find(x=>x.id===pickP.dataset.id),name=pickP.dataset.olPickPerson;
   if(n&&name){if(!n.people.includes(name))n.people.push(name);editingPeopleId='';emit();render();}
   return;
  }
  const pickD=e.target.closest('[data-ol-pick-date]');
  if(pickD&&!readOnly){
   const n=model.nodes.find(x=>x.id===pickD.dataset.id),val=pickD.dataset.olPickDate||'';
   if(n){n.date=val;if(val)onActivity(val,n);editingDateId='';emit();render();}
   return;
  }
  const actBtn=e.target.closest('[data-ol-act]');
  if(!actBtn)return;
  const act=actBtn.dataset.olAct,id=actBtn.dataset.id,idx=model.nodes.findIndex(x=>x.id===id),n=model.nodes[idx];
  if(!n)return;
  if(act==='fold'){n.collapsed=!n.collapsed;render();return;}
  if(readOnly)return;
  if(act==='status'){
   n.status=STATUS_CYCLE[n.status]||'done';
   if(n.status==='done'||n.status==='doing'||n.status==='wait'){if(!n.date)n.date=todayStr();onActivity(n.date,n);}
   emit();render();return;
  }
  if(act==='child'){n.collapsed=false;addStep(idx,n.depth+1,true);return;}
  if(act==='result'){
   editingResultId=editingResultId===id?'':id;editingPeopleId='';editingDateId='';render();
   if(editingResultId===id)host.querySelector('[data-ol-result-input="'+id+'"]')?.focus();
   return;
  }
  if(act==='people'){
   editingPeopleId=editingPeopleId===id?'':id;editingResultId='';editingDateId='';render();
   if(editingPeopleId===id)host.querySelector('[data-ol-people-input="'+id+'"]')?.focus();
   return;
  }
  if(act==='date'){
   editingDateId=editingDateId===id?'':id;editingPeopleId='';editingResultId='';render();
   if(editingDateId===id)host.querySelector('[data-ol-date-input="'+id+'"]')?.focus();
   return;
  }
  if(act==='spawn'&&onSpawnTask){
   if(!n.text.trim())return;
   const created=await onSpawnTask(n);
   if(created?.id){n.spawned={id:created.id,title:created.title||n.text};emit();render();}
   return;
  }
  if(act==='del'){
   model.nodes.splice(idx,1);
   if(!model.nodes.length)model.nodes.push({id:uid(),depth:0,status:'todo',text:'',people:[],date:'',result:'',spawned:null,collapsed:false});
   emit();render();return;
  }
 });

 host.addEventListener('change',e=>{
  if(readOnly)return;
  const dInp=e.target.closest('[data-ol-date-input]');
  if(dInp){
   const n=model.nodes.find(x=>x.id===dInp.dataset.olDateInput);
   if(n){n.date=dInp.value||'';if(n.date)onActivity(n.date,n);editingDateId='';emit();render();}
  }
 });

 host.addEventListener('input',e=>{
  if(readOnly)return;
  const inp=e.target.closest('[data-ol-input]');
  if(inp){
   const id=inp.dataset.olInput,n=model.nodes.find(x=>x.id===id);if(!n)return;
   if(/[\r\n]/.test(inp.value))inp.value=inp.value.replace(/[\r\n]+/g,' ');
   autosize(inp);
   // Detect "@人名 " inline mention as soon as user types space
   const mention=inp.value.match(/(?:^|\s)@([^\s@#()\[\]<>]{1,24})\s$/);
   if(mention&&!e.isComposing){
    const name=mention[1];
    if(!n.people.includes(name))n.people.push(name);
    n.text=inp.value.slice(0,inp.value.length-mention[0].length).trim();
    emit();render();focusRow(id,true);return;
   }
   n.text=inp.value;
   if(n.text.trim()&&!n.date&&n.status==='doing')n.date=todayStr();
   emit();return;
  }
  const res=e.target.closest('[data-ol-result-input]');
  if(res){
   const n=model.nodes.find(x=>x.id===res.dataset.olResultInput);if(!n)return;
   n.result=res.value;
   if(n.result.trim()&&!n.date){n.date=todayStr();onActivity(todayStr(),n);}
   emit();return;
  }
  const free=e.target.closest('[data-ol-free]');
  if(free){model.freeform=free.value;emit();}
 });

 host.addEventListener('keydown',e=>{
  if(readOnly||e.isComposing)return;
  const pInp=e.target.closest('[data-ol-people-input]');
  if(pInp){
   if(e.key==='Enter'){
    e.preventDefault();e.stopPropagation();
    const n=model.nodes.find(x=>x.id===pInp.dataset.olPeopleInput);
    if(n){
     for(const name of pInp.value.split(/[\s,，、@]+/).map(s=>s.trim()).filter(Boolean))if(!n.people.includes(name))n.people.push(name);
     editingPeopleId='';emit();render();focusRow(n.id,true);
    }
   }else if(e.key==='Escape'){e.preventDefault();e.stopPropagation();editingPeopleId='';render();}
   return;
  }
  const rInp=e.target.closest('[data-ol-result-input]');
  if(rInp){
   if(e.key==='Enter'||e.key==='Escape'){e.preventDefault();e.stopPropagation();editingResultId='';render();focusRow(rInp.dataset.olResultInput,true);}
   return;
  }
  const inp=e.target.closest('[data-ol-input]');
  if(!inp)return;
  const id=inp.dataset.olInput,idx=model.nodes.findIndex(x=>x.id===id),n=model.nodes[idx];
  if(!n)return;
  if(e.key==='Enter'&&(e.ctrlKey||e.metaKey)){
   e.preventDefault();e.stopPropagation();
   n.status=n.status==='done'?'todo':'done';
   if(n.status==='done'){n.date=todayStr();onActivity(todayStr(),n);}
   emit();render();focusRow(id,true);return;
  }
  if(e.key==='Enter'&&!e.shiftKey){
   e.preventDefault();e.stopPropagation();
   extractInlinePeople(n);
   addStep(idx,n.depth,true);return;
  }
  if(e.key==='Tab'){
   e.preventDefault();e.stopPropagation();
   if(e.shiftKey){
    if(n.depth>0){n.depth--;emit();render();focusRow(id,true);}
   }else{
    const prev=model.nodes[idx-1];
    if(prev&&n.depth<=prev.depth){n.depth++;emit();render();focusRow(id,true);}
   }
   return;
  }
  if(e.key==='Backspace'&&!inp.value&&model.nodes.length>1){
   e.preventDefault();e.stopPropagation();
   const prevId=model.nodes[Math.max(0,idx-1)]?.id;
   model.nodes.splice(idx,1);emit();render();
   if(prevId)focusRow(prevId,true);return;
  }
  if(e.key==='ArrowUp'&&e.altKey){
   e.preventDefault();e.stopPropagation();
   if(moveStep(model.nodes,idx,-1)){emit();render();focusRow(id,true);}
   return;
  }
  if(e.key==='ArrowDown'&&e.altKey){
   e.preventDefault();e.stopPropagation();
   if(moveStep(model.nodes,idx,1)){emit();render();focusRow(id,true);}
   return;
  }
  if(e.key==='ArrowUp'&&idx>0&&inp.selectionStart===0){e.preventDefault();focusRow(model.nodes[idx-1].id,true);}
  if(e.key==='ArrowDown'&&idx<model.nodes.length-1&&inp.selectionEnd===inp.value.length){e.preventDefault();focusRow(model.nodes[idx+1].id,true);}
 });
 host.addEventListener('focusout',e=>{
  if(readOnly)return;
  const inp=e.target.closest('[data-ol-input]');if(!inp)return;
  const n=model.nodes.find(x=>x.id===inp.dataset.olInput);
  if(n&&extractInlinePeople(n)){emit();render();}
 });

 render();
 return {
  getValue:()=>serialize(model),
  setTitle(t){model.title=String(t||'').trim();},
  setValue(nextVal,nextTitle){
   const parsed=parse(nextVal,nextTitle??model.title);
   if(serialize(parsed)===serialize(model))return;
   model=parsed;if(!model.nodes.length&&!readOnly)model.nodes.push({id:uid(),depth:0,status:'todo',text:'',people:[],date:'',result:'',spawned:null,collapsed:false});
   render();
  },
  setReadOnly(v){
   // 保存状态通知也会同步只读标志，避免重建正在输入的文本框。
   if(readOnly===!!v)return;
   readOnly=!!v;
   render();
  },
  flush(){return serialize(model);},
  whenReady:()=>Promise.resolve(serialize(model)),
  focus(){const first=model.nodes[0];if(first)focusRow(first.id,true);},
  destroy(){host.innerHTML='';}
 };
}

return {parse,serialize,fromDiagramDoc,summaryStats,moveStep,snippet,extractWaiting,allPeople:allPeopleAcrossTasks,searchTask,extractActivities,formatTimelineMarkdown,renderFlowSVG,mount};
});
