/* Canvas editor for standalone notes and visual tasks. */
(function(){
'use strict';
const L=window.OneDayLite,D=window.OneDayDiagramCore,T=window.OneDayDiagramTasks,P=window.OneDayTaskPlan,E=L.C.esc;
const copy=value=>JSON.parse(JSON.stringify(value));
const symbols={
 rounded:'M7 5h10a4 4 0 0 1 4 4v6a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4V9a4 4 0 0 1 4-4Z',
 dots:'M5 12h.3M12 12h.3M19 12h.3',
 mind:'M3 9h6v6H3zM15 2h6v5h-6zM15 17h6v5h-6zM9 12h3V4h3M12 12v8h3',
 flow:'M8 2h8v4H8zM12 6v4M12 10l5 5-5 5-5-5zM17 15h5v-9h-6M12 20v3',
 pointer:'m5 3 14 9-7 1-3 7Z',hand:'M18 11V6a2 2 0 0 0-4 0v4M14 10V4a2 2 0 0 0-4 0v6M10 10V5a2 2 0 0 0-4 0v9c0 4 3 7 7 7h1a6 6 0 0 0 6-6v-4a2 2 0 0 0-2-2Z',connect:'M5 5h5v5H5zM14 14h5v5h-5zM10 7h6v7',
 redo:'m15 5 5 5-5 5M20 10H10a6 6 0 0 0 0 12',fit:'M3 8V3h5M16 3h5v5M21 16v5h-5M8 21H3v-5M8 8h8v8H8z',
 arrange:'M2 9h6v6H2zM16 2h6v6h-6zM16 16h6v6h-6zM8 12h4V5h4M12 12v7h4',
 minus:'M5 12h14',rectangle:'M3 5h18v14H3z',diamond:'m12 2 10 10-10 10L2 12Z',ellipse:'M22 12a10 7 0 1 1-20 0 10 7 0 0 1 20 0',
 help:'M9 8a3 3 0 1 1 5 2c-2 1-2 2-2 3M12 17h.01M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0',
 unlink:'m9 15 6-6M6 3l3 3M3 6l3 3m9 9 3 3m0-6 3 3M8 9l-3 3a4 4 0 0 0 6 6l3-3m-4-6 3-3a4 4 0 0 1 6 6l-3 3',
 grip:'M8 5h.01M16 5h.01M8 12h.01M16 12h.01M8 19h.01M16 19h.01',
 circle:'M20 12a8 8 0 1 1-16 0 8 8 0 0 1 16 0',external:'M14 3h7v7m0-7-11 11M10 3H3v18h18v-7',
 alignLeft:'M4 4v16M8 7h10v4H8zM8 13h6v4H8z',alignCenter:'M12 3v18M6 7h12v4H6zM8 13h8v4H8z',alignTop:'M4 4h16M7 8h4v10H7zM13 8h4v6h-4z'
};
const nodeIcons={topic:'rounded',note:'rectangle',task:'check',decision:'diamond',start:'ellipse',end:'ellipse',group:'folder'};
function icon(name,size=18){return symbols[name]?'<svg width="'+size+'" height="'+size+'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="'+symbols[name]+'"/></svg>':L.icon(name,size);}
function button(action,label,name,extra=''){return '<button type="button" class="diagram-button" data-diagram-action="'+action+'" aria-label="'+E(label)+'" title="'+E(label)+'" '+extra+'>'+icon(name)+'<span>'+E(label)+'</span></button>';}
const cached=new Map();
function fromBody(body){if(cached.has(body))return cached.get(body);let doc=null;try{doc=D.decode(body);}catch(_){}if(cached.size>100)cached.clear();cached.set(body,doc);return doc;}
L.isDiagramNote=note=>D.isDiagram(note?.['便签内容']||'');
L.taskNode=(task,id)=>fromBody(L.body(task))?.nodes.find(node=>node.id===id);
L.taskPeople=task=>fromBody(L.body(task))?.nodes.flatMap(node=>node.people||[])||[];
L.diagramTitle=body=>fromBody(body)?.title||'未能读取的图示';
L.diagramSearchText=body=>{const doc=fromBody(body);return doc?[doc.description,D.outline(T.project(doc,L.store.data.tasks))].filter(Boolean).join('\n'):'未能读取的图示';};
L.diagramPreview=body=>{const doc=fromBody(body);if(!doc)return '<div class="diagram-preview-unavailable">图示数据无法读取，打开后可导出原文。</div>';return '<div class="diagram-card-preview" aria-hidden="true">'+D.svg(T.project(doc,L.store.data.tasks))+'</div><h3 class="diagram-card-title">'+E(doc.title)+'</h3><span class="diagram-card-count">'+doc.nodes.length+' 个节点</span>';};

L.newDiagram=function(){
 if(!L.store.state.loaded){L.toast('记录尚未读取完成，请稍后再试。',null,true);return;}
 const drafts=Object.entries(L.listDrafts()).filter(([key,value])=>key.startsWith('newrecord.diagram.')&&D.isDiagram(value.body));
 const picker=L.dialog({title:'新建画布',body:'<button class="diagram-blank-template" data-diagram-template="blank">'+icon('plus',24)+'<strong>空白画布</strong></button><div class="diagram-templates">'+['mindmap','flowchart'].map(kind=>'<button class="diagram-template" data-diagram-template="'+kind+'"><div class="diagram-template-preview" aria-hidden="true">'+D.svg(D.create(kind))+'</div><strong>'+icon(kind==='mindmap'?'mind':'flow')+(kind==='mindmap'?'思路展开':'流程推进')+'</strong></button>').join('')+'</div><div class="diagram-picker-actions"><button class="text-button" data-diagram-import>'+icon('upload',16)+'导入 JSON</button></div>'+(drafts.length?'<div class="diagram-resume"><strong>继续未保存的画布</strong>'+drafts.map(([key,value])=>'<button class="menu-item" data-diagram-resume="'+E(key)+'">'+icon('edit',16)+E(L.diagramTitle(value.body))+'</button>').join('')+'</div>':''),onMount:p=>{
  p.element.addEventListener('click',async e=>{
   const template=e.target.closest('[data-diagram-template]'),resume=e.target.closest('[data-diagram-resume]');
   if(template){const kind=template.dataset.diagramTemplate,doc=D.create(kind==='blank'?'mindmap':kind);if(kind==='blank'){doc.title='新画布';doc.nodes=[];doc.edges=[];}await p.close(true);L.openDiagram(null,{document:doc});}
   else if(resume){const value=L.read(resume.dataset.diagramResume);try{const doc=D.decode(value.body);await p.close(true);L.openDiagram(null,{document:doc,category:value.category,draftKey:resume.dataset.diagramResume,submission:value.submission});}catch(error){p.error(error);}}
   else if(e.target.closest('[data-diagram-import]'))L.importDiagram(p);
  });
 }});return picker;
};
L.importDiagram=function(picker){
 const input=document.createElement('input');input.type='file';input.accept='.json,application/json';
 input.onchange=async()=>{try{const file=input.files[0];if(!file)return;if(file.size>600*1024)throw Error('图示文件超过 600 KiB，请减少节点或文字后再导入。');const text=await file.text(),doc=D.isDiagram(text)?D.decode(text):D.normalize(JSON.parse(text));if(new TextEncoder().encode(JSON.stringify(D.encode(doc))).length>480*1024)throw Error('图示文字过多，超出记录容量。');if(picker)await picker.close(true);L.openDiagram(null,{document:doc});}catch(error){L.toast(error.message||'无法读取此图示文件。',null,true);}finally{input.remove();}};
 input.hidden=true;document.body.append(input);input.click();
};

L.newCanvasTask=function(input,{dayTask=false}={}){
 const key='newtask.canvas.'+(dayTask?'day.'+input.assignDate:input.parent||'root'),saved=L.read(key,{});
 const taskInput=saved.taskInput||input;
 let doc;
 if(D.isDiagram(saved.body))doc=D.decode(saved.body);
 else{
  doc={version:2,kind:'mindmap',title:input.title?.slice(0,150)||'新建规划',nodes:[],edges:[],view:{x:0,y:0,zoom:1}};
  D.addNode(doc,{text:input.title?.slice(0,150)||'规划目标'});
 }
 return L.openDiagram(null,{document:doc,draftKey:key,taskInput,resuming:!!saved.body,submission:saved.submission});
};
L.openTaskEditor=function({id,date='',parent='',area='',dayContext,selectionId,allowCategory=false,category='待办'}={}){
 const task=id?L.find(id):null;
 if(id&&(!task||task['回收站']))return;
 if(task)return L.openDiagram(null,{taskId:id,dayContext,selectionId});
 return L.openCreationSheet({date,parent,area,dayTask:!!date&&!allowCategory,category:allowCategory?category:'待办'});
};

L.openDiagram=function(id,options={}){
 const task=options.taskId?L.store.get('tasks',options.taskId):null;
 const note=id?L.store.get('notes',id):null;
 const taskCanvas=!!(options.taskId||options.taskInput),taskEditor=!!options.taskEditor,row=task||note;
 const bodyField=taskCanvas?'任务详情':'便签内容',table=taskCanvas?'tasks':'notes';
 if((id||options.taskId)&&!row){L.toast('图示不存在，请重新读取记录。',null,true);return;}
 let doc;try{doc=copy(options.document||(task?P.fromTask(task['任务标题'],task[bodyField]):D.decode(row[bodyField])));}catch(error){return L.dialog({title:'图示无法读取',body:'<p class="hint">'+E(error.message)+'</p>',footer:'<button class="button" data-diagram-raw>导出原文</button>',onMount:d=>d.on('[data-diagram-raw]','click',()=>L.download('OneDay-图示原文.txt',row?.[bodyField]||''))});}
 if(!doc)return;
 if(L.diagramTasksStore!==L.store){L.diagramTasks=T.createBridge({store:L.store,chooseDetails:L.chooseNewTaskDetails,changeStatus:(taskId,next)=>L.changeStatus(taskId,next)});L.diagramTasksStore=L.store;}
 const tasks=L.diagramTasks;
 let recordId=options.taskId||id||'',category=note?.['便签分类']||options.category||'灵感';
 const isNoteCreation=()=>options.allowCategory&&category!=='待办';
 let dialog,stage,world,wires,nodeLayer,editorLayer,session=null,creation=null,creationFlight=null,timer,frame,resizeObserver,unregister,unsubscribe,disposed=false;
 let selection=new Set(doc.nodes.length?[doc.nodes[0].id]:[]),selectedEdge='',tool='select',linkStart=null,gesture=null,editing=null,space=false,locked=false,errorText='',saveState=null,titleBefore=null,labelBefore=null;
 let taskPanelOpen=false,taskSearch='',linkTarget='',taskDrag=null,suppressTaskClick=false;
 const creatingTasks=new Set();
 let pendingDrop=null,miniBounds=null,schedulePrompt,multiSelect=false;
 let attachmentBuffer,descriptionInput,descriptionError='',prose='',descriptionEditing=false,descriptionBase=null,canvasShown=false;
 let assignDate=options.taskInput?.assignDate||'',priority=options.taskInput?.priority||(taskEditor&&!recordId?'中':''),area=options.taskInput?.area??(taskEditor&&!recordId?L.read?.('lastTaskArea','')||'':''),dayMode=options.taskInput?.dayMode||(taskEditor&&!recordId?'single':''),canonical=taskEditor?P.write(doc):'',openedDocument=D.encode(doc);
 if(taskEditor&&doc.description!=='# '){try{prose=P.read(doc.description,doc).prose;}catch(error){descriptionError=error.message;}}
 const jumpNode=options.selectionId&&doc.nodes.find(n=>n.id===options.selectionId);
 if(jumpNode){
  selection=new Set([jumpNode.id]);
  for(const n of doc.nodes)if(n.collapsed&&D.descendants(doc,n.id).has(jumpNode.id))n.collapsed=false;
 }
 const initialContent=copy(doc),undo=[],redo=[],pointers=new Map(),nodeElements=new Map(),edgeElements=new Map();
 const draftKey=options.draftKey||'newrecord.diagram.'+D.uid('draft');
 let creationSubmitted=options.submission||null;
 const marker='diagram-arrow-'+D.uid('m'),previousController=L.diagramController;
 const sameContent=(a,b)=>JSON.stringify({...a,view:null})===JSON.stringify({...b,view:null});
 const currentNode=()=>doc.nodes.find(n=>n.id===[...selection][0]);
 const currentEdge=()=>doc.edges.find(edge=>edge.id===selectedEdge);
 function paintSave(state=saveState){
  if(state)saveState=state;
  const status=dialog?.q('[data-diagram-save-state]');if(!status)return;
  status.disabled=!!attachmentBuffer?.pending;
  const issue=errorText||state?.error;
  status.textContent=issue?'未保存 · 重试':taskEditor&&!recordId&&!creationFlight?(isNoteCreation()?'保存记录':'保存任务'):locked?'发现未保存草稿':state?.saving||creationFlight?'保存中…':state?.dirty||(!recordId&&creation)?'待保存…':window.__ONEDAY_LOCAL__?'已保存到本机':'已保存';
  status.classList.toggle('has-error',!!issue);status.title=issue||'立即保存';
 }
 function syncContent(schedule=true){
  if(disposed||locked)return;
  if(taskEditor){
   const text=P.write(doc);
   if(!descriptionError&&!descriptionEditing&&canonical!==text){
    doc.description=P.write(doc,prose);
    const cursor=descriptionInput.selectionStart;
    descriptionInput.value=doc.description;
    descriptionInput.setSelectionRange(Math.min(cursor,descriptionInput.value.length),Math.min(cursor,descriptionInput.value.length));
   }
   canonical=text;
  }
  const body=D.encode(doc);
  if(session){
   if(session.values[bodyField]!==body)session.change(bodyField,body);
   if(taskCanvas){if(session.values['任务标题']!==doc.title)session.change('任务标题',doc.title);}
   else if(session.values['便签分类']!==category)session.change('便签分类',category);
  }
  else if(creation){creation.set({...creation.values,body,category,submission:creationSubmitted,...(taskEditor?{taskInput:{...options.taskInput,assignDate,priority,area,dayMode}}:{})});clearTimeout(timer);if(!taskEditor&&schedule&&!L.capturingDrafts&&(!taskCanvas||(!options.taskInput?.date&&(doc.title!=='新建规划'||doc.nodes.length>1))))timer=setTimeout(()=>saveNow().catch(()=>{}),650);}
  paintSave();
 }
 function attachSession(row){
  recordId=L.C.id(row);
  const fields=taskCanvas?{'任务详情':row['任务详情'],'任务标题':row['任务标题']}:{'便签内容':row['便签内容'],'便签分类':row['便签分类']};
  session=L.draftSession(table,recordId,fields,state=>{locked=!!state.draft;paintSave(state);});
  session.sync(row);locked=!!session.draft;
  if(locked){dialog.q('[data-diagram-draft]').innerHTML=L.draftHTML(session);stage.setAttribute('aria-disabled','true');dialog.q('[data-diagram-title]').readOnly=true;if(descriptionInput)descriptionInput.readOnly=true;}
 }
 async function saveNow(){
  clearTimeout(timer);if(disposed||locked)return;
  await attachmentBuffer?.whenReady();
  if(taskEditor&&recordId&&openedDocument===D.encode(doc)&&!session.dirty)return;
  if(taskEditor&&!recordId&&!P.titleOf(doc.description,''))throw Error(isNoteCreation()?'先给记录起个名字':'先给任务起个名字');
  syncContent(false);
  try{
   const body=D.encode(doc);
   if(new TextEncoder().encode(JSON.stringify(body)).length>480*1024)throw Error('图示超过记录容量。草稿仍在本机，可导出 JSON 后减少节点文字。');
   if(session){await session.flush();errorText='';paintSave();return;}
   if(creationFlight){const row=await creationFlight;if(!row)throw Error('待办尚未添加');if(session)await session.flush();return;}
   if(!creationSubmitted){
    if(taskEditor&&!isNoteCreation()){
     if(!L.taskPriorities.includes(priority))priority='中';
     if(assignDate&&!dayMode)dayMode='single';
     if(area&&L.taskAreas.includes(area))L.save?.('lastTaskArea',area);
    }
    const record=isNoteCreation();
    const rootChanged=JSON.stringify({...doc.nodes[0],text:''})!==JSON.stringify({...initialContent.nodes[0],text:''});
    creationSubmitted={body:record&&doc.nodes.length===1&&!doc.edges.length&&!rootChanged?doc.description:body,category,
     ...(taskCanvas&&!record?{task:{...options.taskInput,...(taskEditor?{assignDate,dayMode,priority,area}:{}),title:doc.title,body}}:{})};
   }
   creation.set({...creation.values,body,category,submission:creationSubmitted});
   creationFlight=creationSubmitted.task?L.createScheduledTask(creationSubmitted.task,{present:plan=>schedulePrompt.present(plan)}):L.store.createNote(creationSubmitted.body,creationSubmitted.category);paintSave();
   const row=await creationFlight;creationFlight=null;
   schedulePrompt?.clear();
   if(!row){creationSubmitted=null;creation.set({...creation.values,body,category,submission:null});throw Error('待办尚未添加');}
   creation.acknowledge(creation.values);creation.dispose();creation=null;
   if(options.legacyDraft&&L.C.same(L.read('newrecord.root',{}),options.legacyDraft))L.remove('newrecord.root');
   if(options.allowCategory&&!creationSubmitted.task){
    cleanup();await dialog.close(true);
    L.toast('已添加到记录库',{label:'打开',run:()=>L.openNote(L.C.id(row))});
    return;
   }
   attachSession(row);openedDocument=D.encode(doc);errorText='';syncContent(false);await session.flush();paintSave();if(taskEditor)paintTaskPlanActions();
  }catch(error){creationFlight=null;errorText=error.message;paintSave();throw error;}
 }
 function remember(before){if(sameContent(before,doc))return;undo.push(before);if(undo.length>60)undo.shift();redo.length=0;}
 function perform(work){
  if(locked)return;finishEdit();const before=copy(doc);
  try{work();remember(before);renderScene();syncContent();}catch(error){doc=before;renderScene();L.toast(error.message,null,true);}
 }
 function history(back){
  if(locked)return;finishEdit();const source=back?undo:redo,target=back?redo:undo;if(!source.length)return;
  target.push(copy(doc));const view=doc.view;doc=source.pop();doc.view=view;
  if(taskEditor){
   descriptionError='';try{prose=P.read(doc.description,doc).prose;}catch(error){descriptionError=error.message;}
   canonical=P.write(doc);descriptionInput.value=doc.description;paintTaskPlanActions();
  }selection=new Set([...selection].filter(id=>doc.nodes.some(n=>n.id===id)));if(!doc.edges.some(e=>e.id===selectedEdge))selectedEdge='';renderScene();syncContent();
 }
 function point(clientX,clientY){const rect=stage.getBoundingClientRect();return{x:(clientX-rect.left-doc.view.x)/doc.view.zoom,y:(clientY-rect.top-doc.view.y)/doc.view.zoom};}
 function paintView(){stage.style.setProperty('--stage-height',stage.clientHeight+'px');stage.style.setProperty('--diagram-inverse-zoom',1/doc.view.zoom);world.style.transform='translate('+doc.view.x+'px,'+doc.view.y+'px) scale('+doc.view.zoom+')';stage.style.backgroundSize=(24*doc.view.zoom)+'px '+(24*doc.view.zoom)+'px';stage.style.backgroundPosition=doc.view.x+'px '+doc.view.y+'px';dialog.q('[data-diagram-zoom]').textContent=Math.round(doc.view.zoom*100)+'%';paintMap();}
 function zoomAt(next,clientX,clientY){const anchor=point(clientX,clientY),rect=stage.getBoundingClientRect();doc.view.zoom=Math.max(.2,Math.min(3,next));doc.view.x=clientX-rect.left-anchor.x*doc.view.zoom;doc.view.y=clientY-rect.top-anchor.y*doc.view.zoom;paintView();}
 function fit(){const bounds=D.bounds(doc,true),rect=stage.getBoundingClientRect();if(!rect.width||!rect.height)return;const padding=rect.width<640?26:64,availableHeight=rect.height-120;doc.view.zoom=Math.max(.2,Math.min(1.15,(rect.width-padding*2)/Math.max(1,bounds.width),(availableHeight-padding*2)/Math.max(1,bounds.height)));doc.view.x=rect.width/2-(bounds.x+bounds.width/2)*doc.view.zoom;doc.view.y=availableHeight/2-(bounds.y+bounds.height/2)*doc.view.zoom;paintView();}
 function paintMap(redraw=false){
  const map=dialog.q('[data-canvas-map]');if(map.hidden)return;
  const svg=map.querySelector('svg');
  if(redraw||!miniBounds){
   const bounds=D.bounds(doc,true),graph=D.visible(doc),ratio=svg.clientWidth/Math.max(1,svg.clientHeight);
   const width=Math.max(bounds.width,bounds.height*ratio),height=width/ratio;
   miniBounds={x:bounds.x-(width-bounds.width)/2,y:bounds.y-(height-bounds.height)/2,width,height};
   svg.setAttribute('viewBox',Object.values(miniBounds).join(' '));
   const routes=D.routingContext(graph);
   svg.innerHTML=graph.edges.map(edge=>'<path d="'+D.geometry(graph,edge,routes).d+'"/>').join('')+
     '<g>'+graph.nodes.map(node=>D.nodeShape(node,' fill="'+D.palette[node.color].stroke+'"')).join('')+'</g>'+
     '<rect class="diagram-map-viewport"/>';
  }
  const view=svg.querySelector('.diagram-map-viewport'),zoom=doc.view.zoom;
  view.setAttribute('x',-doc.view.x/zoom);view.setAttribute('y',-doc.view.y/zoom);
  view.setAttribute('width',stage.clientWidth/zoom);view.setAttribute('height',stage.clientHeight/zoom);
 }
 function paintEdges(){
  const visible=D.visible(doc),routes=D.routingContext(visible);
  wires.querySelector('.diagram-summary-wires').innerHTML=D.summaryBraces(doc,visible).map(brace=>'<path class="diagram-summary-wire" d="'+brace.d+'"/>').join('');
  for(const edge of visible.edges){const el=edgeElements.get(edge.id);if(!el)continue;const g=D.geometry(visible,edge,routes);el.querySelectorAll('path').forEach(p=>p.setAttribute('d',g.d));const label=el.querySelector('text');label.setAttribute('x',g.labelX);label.setAttribute('y',g.labelY);label.textContent=edge.label;}
 }
 function paintPositions(){for(const node of doc.nodes){const el=nodeElements.get(node.id);if(!el)continue;el.style.left=node.x+'px';el.style.top=node.y+'px';if(el.style.width!==node.width+'px'||el.style.height!==node.height+'px'){
   el.style.width=node.width+'px';el.style.height=node.height+'px';
   el.querySelector('.diagram-node-shape').innerHTML=D.nodeShape({...node,x:0,y:0});
  }}paintEdges();paintMap(true);}
 function renderScene(){
  const titleInput=dialog.q('[data-diagram-title]');if(document.activeElement!==titleInput)titleInput.value=doc.title;
  const visible=D.visible(doc),routes=D.routingContext(visible);nodeElements.clear();edgeElements.clear();
  wires.innerHTML='<defs><marker id="'+marker+'" markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto-start-reverse" markerUnits="strokeWidth"><path d="M1 1L7 4L1 7" fill="none" stroke="context-stroke" stroke-width="1.5"/></marker></defs>'+visible.edges.map(edge=>{const g=D.geometry(visible,edge,routes),style=D.lineStyle(edge);return '<g class="diagram-edge" data-edge-id="'+E(edge.id)+'"><path class="diagram-edge-hit" d="'+g.d+'"/><path class="diagram-edge-line" d="'+g.d+'"'+(style.pattern==='dash'?' stroke-dasharray="7 5"':'')+(style.arrow!=='none'?' marker-end="url(#'+marker+')"':'')+(style.arrow==='both'?' marker-start="url(#'+marker+')"':'')+'/><text class="diagram-edge-label" x="'+g.labelX+'" y="'+g.labelY+'" text-anchor="middle">'+E(edge.label)+'</text></g>';}).join('')+'<g class="diagram-summary-wires">'+D.summaryBraces(doc,visible).map(brace=>'<path class="diagram-summary-wire" d="'+brace.d+'"/>').join('')+'</g><g class="diagram-snap-guides"></g><path class="diagram-connection-preview" hidden/>';
  nodeLayer.innerHTML=visible.nodes.map(node=>{
   const color=D.palette[node.color],shape=D.nodeShape({...node,x:0,y:0});
   const children=doc.edges.filter(e=>e.kind==='branch'&&e.from===node.id).length,task=tasks.resolve(node);
   return '<div class="diagram-node shape-'+node.shape+' kind-'+node.kind+(doc.summaries?.[node.id]?' is-summary':'')+'" role="group" aria-label="'+E(task?.title||node.text||'空白节点')+'" data-node-id="'+E(node.id)+'" style="left:'+node.x+'px;top:'+node.y+'px;width:'+node.width+'px;height:'+node.height+'px;--node-fill:'+color.fill+';--node-stroke:'+color.stroke+';--node-text:'+color.text+'"><svg class="diagram-node-shape" aria-hidden="true">'+shape+'</svg>'+'<span class="diagram-node-label">'+E(task?.title||node.text||'双击编辑')+'</span>'+((node.people?.length||node.when||node.whenText)?'<span class="diagram-node-marks">'+(node.people?.length?'<span>'+E(node.people.join('、'))+'</span>':'')+(node.when||node.whenText?'<time>'+E(node.when?.replace('T',' ')||node.whenText)+'</time>':'')+'</span>':'')+(task?'<button type="button" class="diagram-task-status" data-task-toggle="'+E(node.id)+'" data-diagram-ui></button>':'')+['left','right','top','bottom'].map(port=>'<button class="diagram-port port-'+port+'" data-port="'+port+'" tabindex="-1" aria-label="从此节点连接"><i></i></button>').join('')+(children?'<button class="diagram-collapse" data-collapse="'+E(node.id)+'" tabindex="-1" aria-label="'+(node.collapsed?'展开':'折叠')+'分支">'+(node.collapsed?'+'+D.descendants(doc,node.id).size:'−')+'</button>':'')+'<button class="diagram-resize" tabindex="-1" aria-label="调整节点大小"></button></div>';
  }).join('');
  nodeLayer.querySelectorAll('[data-node-id]').forEach(el=>nodeElements.set(el.dataset.nodeId,el));wires.querySelectorAll('[data-edge-id]').forEach(el=>edgeElements.set(el.dataset.edgeId,el));
  dialog.q('[data-diagram-empty]').hidden=doc.nodes.length>0;dialog.q('[data-diagram-count]').textContent=doc.nodes.length+' 个节点';paintMap(true);paintView();paintSelection();refreshTasks();
 }
 function paintSelection(){
  nodeElements.forEach((el,id)=>{el.classList.toggle('selected',selection.has(id));el.classList.toggle('connection-source',linkStart?.id===id);el.setAttribute('aria-pressed',String(selection.has(id)));});edgeElements.forEach((el,id)=>el.classList.toggle('selected',id===selectedEdge));
  dialog.q('[data-diagram-action="undo"]').disabled=!undo.length;dialog.q('[data-diagram-action="redo"]').disabled=!redo.length;
  dialog.qa('[data-diagram-action="child"]').forEach(b=>b.disabled=locked||selection.size!==1);
  dialog.qa('[data-diagram-action="sibling"]').forEach(b=>b.disabled=locked||selection.size!==1);
  dialog.q('[data-diagram-action="multi-select"]')?.setAttribute('aria-pressed',String(multiSelect));
  const node=currentNode(),edge=currentEdge(),props=dialog.q('[data-diagram-properties]'),handles=world.querySelector('.diagram-edge-handles');
  handles.hidden=locked||!edge||!edgeElements.has(edge.id);
  if(!handles.hidden){
   const {start,end}=D.geometry(D.visible(doc),edge);
   for(const [handle,position] of [[handles.children[0],start],[handles.children[1],end]]){
    handle.style.left=position.x+'px';handle.style.top=position.y+'px';
   }
  }
  const rootNode=(taskEditor||taskCanvas)&&doc.nodes[0]===node;
  const colorPalette='<div class="diagram-colors" aria-label="节点颜色">'+[['gray','墨灰'],['blue','蓝色'],['purple','紫色'],['orange','橙色'],['green','绿色']].map(([color,label])=>'<button data-diagram-color="'+color+'" aria-label="'+label+'" title="'+label+'" aria-pressed="'+(node?.color===color)+'" style="--swatch:'+D.palette[color].stroke+'"></button>').join('')+'</div>';
  if(selection.size>1){props.innerHTML='<span class="diagram-selection-count">已选 '+selection.size+'</span>'+colorPalette+button('align-left','左对齐','alignLeft')+button('align-center','水平居中','alignCenter')+button('align-top','顶对齐','alignTop')+button('summarize','归纳','arrange')+button('delete','删除','trash');}
  else if(node){
   const task=tasks.resolve(node);
   const showFocus=taskCanvas&&recordId&&!isNoteCreation()&&!L.C.terminal(L.find(recordId)?.['任务状态']);
   const shapes=[['rounded','圆角','rounded'],['rect','矩形','rectangle'],['diamond','菱形','diamond'],['ellipse','椭圆','ellipse']];
   const shapeButtons='<div class="diagram-inline-shapes" role="group" aria-label="节点形状">'+shapes.map(([key,label,symbol])=>'<button type="button" class="diagram-button" data-diagram-shape="'+key+'" aria-pressed="'+(node.shape===key)+'" aria-label="'+label+'" title="'+label+'">'+icon(symbol,16)+'</button>').join('')+'</div>';
   const controls=rootNode?'':'<select data-diagram-node-kind aria-label="节点类型">'+D.NODE_KINDS.map(kind=>'<option value="'+kind+'" '+(node.kind===kind?'selected':'')+'>'+D.NODE_LABELS[kind]+'</option>').join('')+'</select>'+(task?'<select data-diagram-task-status aria-label="任务状态" '+(task.missing?'disabled':'')+'>'+L.C.STATUS.map(status=>'<option value="'+E(status)+'" '+(task.status===status?'selected':'')+'>'+E(L.statusLabel(status))+'</option>').join('')+'</select>'+button('task-detail','打开任务','external',task.missing?'disabled':'')+button('unlink-task','解除引用','unlink'):button('make-task',taskCanvas?'创建子待办':'转为任务','check',creatingTasks.has(node.id)?'disabled':''))+button('link-task',task?'重选任务':'关联任务','link');
   const collapse=doc.edges.some(e=>e.from===node.id&&e.kind==='branch')?button('collapse',node.collapsed?'展开':'折叠',node.collapsed?'plus':'minus'):'';
   props.innerHTML=button('edit',rootNode?'改标题':'编辑','edit')+button('child','+分支','mind')+shapeButtons+colorPalette+
    (rootNode?'':button('delete','删除','trash'))+
    '<details class="diagram-more"><summary class="diagram-button" aria-label="更多操作" title="更多操作">'+icon('dots')+'<span>更多</span></summary>'+
    '<div class="diagram-more-panel">'+button('sibling','+同级','subtask')+button('connect-next','连线到…','connect')+
    button('people','相关方','tag')+button('when','时间点','calendar')+
    (showFocus?button('set-step','设为下一步','target')+button('wait-reply','等回复','timer'):'')+
    controls+collapse+'</div></details>';
  }
  else if(edge){
   const styles=D.lineStyle(edge),aria={route:'走线',pattern:'线型',arrow:'箭头'};
   props.innerHTML=Object.entries(D.LINE_OPTIONS).map(([key,options])=>'<select data-diagram-edge-style="'+key+'" aria-label="'+aria[key]+'">'+Object.entries(options).map(([value,label])=>'<option value="'+value+'" '+(styles[key]===value?'selected':'')+'>'+label+'</option>').join('')+'</select>').join('')+'<label class="diagram-edge-input">文字<input data-diagram-edge-label aria-label="连线文字" maxlength="200" placeholder="如：是 / 否" value="'+E(edge.label)+'"></label>'+button('insert-on-edge','插入节点','plus')+button('delete','删除','trash');
  }
  else props.innerHTML='';
  props.hidden=!selection.size&&!selectedEdge;stage.classList.toggle('connecting',tool==='connect');stage.classList.toggle('panning',space||tool==='pan');
  dialog.qa('[data-diagram-tool]').forEach(el=>el.setAttribute('aria-pressed',String(el.dataset.diagramTool===tool)));
 }
 function refreshTasks(){
  if(disposed)return;
  for(const node of doc.nodes){
   if(node.kind!=='task')continue;const task=tasks.resolve(node),el=nodeElements.get(node.id);if(!el)continue;
   el.querySelector('.diagram-node-label').textContent=task.title;el.setAttribute('aria-label',task.title);el.classList.toggle('task-missing',task.missing);el.classList.toggle('task-completed',task.status==='完成'&&!task.missing);
   const control=el.querySelector('[data-task-toggle]'),label=task.missing?(task.trashed?'已在回收站':'任务已不存在'):L.statusLabel(task.status);
   control.innerHTML=icon(task.missing?'unlink':task.status==='完成'?'check':task.status==='进行中'?'play':task.status==='暂停'?'pause':'circle',14)+'<span>'+E(label)+'</span>';control.disabled=task.missing;control.setAttribute('aria-label',task.missing?label:(task.status==='完成'?'重新打开任务：':'完成任务：')+task.title);
  }
  const selected=currentNode(),status=dialog.q('[data-diagram-task-status]');
  if(status&&selected?.kind==='task'){const task=tasks.resolve(selected);status.disabled=task.missing;if(document.activeElement!==status)status.value=task.status;dialog.q('[data-diagram-action="task-detail"]').disabled=task.missing;}
  if(taskPanelOpen&&!taskDrag)paintTaskLibrary();
 }
 function paintTaskLibrary(){
  const list=dialog.q('[data-diagram-task-list]'),rows=tasks.list(taskSearch).sort((a,b)=>Number(L.C.terminal(a.status))-Number(L.C.terminal(b.status))),visible=rows.slice(0,100);
  list.innerHTML=visible.length?visible.map(task=>'<div class="diagram-task-library-row" data-library-row="'+E(task.id)+'"><button type="button" class="diagram-task-card" data-library-task="'+E(task.id)+'" title="'+E(linkTarget?'关联到所选节点':'点击加入画布，或拖入画布')+'"><strong>'+E(task.title)+'</strong><span>'+E(L.statusLabel(task.status))+'</span></button><button type="button" class="diagram-task-drag" data-library-drag="'+E(task.id)+'" aria-label="拖入任务：'+E(task.title)+'" title="拖入画布">'+icon('grip',18)+'</button></div>').join(''):'<p class="diagram-task-empty">'+(taskSearch?'没有匹配的任务':'还没有任务')+'</p>';
  dialog.q('[data-diagram-library-count]').textContent=rows.length>100?'显示前 100 项，请搜索筛选':rows.length+' 个任务';
  dialog.q('[data-diagram-library-title]').textContent=linkTarget?'选择要关联的任务':'任务';
 }
 function toggleTaskPanel(open=!taskPanelOpen,target=''){
  finishEdit();taskPanelOpen=open;linkTarget=open?target:'';dialog.q('.diagram-task-library').hidden=!open;dialog.q('[data-diagram-action="tasks"]').setAttribute('aria-pressed',String(open));
  if(open){paintTaskLibrary();if(target)dialog.q('[data-diagram-task-search]').focus({preventScroll:true});}
 }
 function putTask(taskId,position){
  if(pendingDrop){chooseDrop('task',taskId);toggleTaskPanel(false);return;}
  const target=linkTarget&&doc.nodes.find(n=>n.id===linkTarget),rect=stage.getBoundingClientRect();
  perform(()=>{let node=target;if(node){tasks.link(node,taskId);node.width=Math.max(224,node.width);node.height=Math.max(96,node.height);node.shape='rounded';}
   else{const task=tasks.list().find(t=>t.id===taskId);if(!task)throw Error('任务已不存在，请重新选择。');node=D.addNode(doc,{nodeKind:'task',taskId,text:task.title,color:'gray',...(position||point(rect.left+rect.width/2,rect.top+(rect.height-120)/2))});}
   selection=new Set([node.id]);selectedEdge='';
  });
  linkTarget='';if(window.innerWidth<=700)toggleTaskPanel(false);else if(taskPanelOpen)paintTaskLibrary();stage.focus({preventScroll:true});
 }
 function editMarks(node,kind){
  if(!node)return;
  finishEdit();
  const C=L.C,people=kind==='people',known=[...new Set(doc.nodes.flatMap(n=>n.people||[]))].slice(0,24);
  const chosen=new Set(node.people||[]);
  L.dialog({title:people?'相关方':'时间点',body:people?
   '<div class="choice-grid">'+known.map(name=>'<button type="button" data-mark-person="'+E(name)+'" aria-pressed="'+chosen.has(name)+'" class="'+(chosen.has(name)?'on':'')+'">'+E(name)+'</button>').join('')+'</div><label class="form-label">添加相关方<input class="input" data-mark-names maxlength="600" placeholder="多人用逗号隔开"></label>':
   '<div class="row"><button class="button" data-mark-day="0">今天</button><button class="button" data-mark-day="1">明天</button><button class="button" data-mark-clear>清除</button></div><div class="form-two"><label class="form-label">日期<input type="date" class="input" data-mark-date value="'+E(node.when?.slice(0,10)||'')+'"></label><label class="form-label">时间（选填）<input type="time" class="input" data-mark-time value="'+E(node.when?.slice(11)||'')+'"></label></div>',
   footer:(people?'':'<button class="button" data-mark-schedule>'+(node.kind==='task'||taskEditor?'安排到日历':taskCanvas?'创建子待办并安排':'创建待办并安排')+'</button>')+'<button class="button primary" data-mark-save>保存</button>',onMount:sheet=>{
   sheet.element.addEventListener('click',e=>{
    const person=e.target.closest('[data-mark-person]'),day=e.target.closest('[data-mark-day]');
    if(person){
     const name=person.dataset.markPerson;
     if(chosen.has(name))chosen.delete(name);else chosen.add(name);
     person.classList.toggle('on',chosen.has(name));person.setAttribute('aria-pressed',String(chosen.has(name)));
    }else if(day)sheet.q('[data-mark-date]').value=C.plusDays(C.localDay(),Number(day.dataset.markDay));
    else if(e.target.closest('[data-mark-clear]')){sheet.q('[data-mark-date]').value='';sheet.q('[data-mark-time]').value='';}
   });
   const submit=async(schedule=false)=>{
    const names=people?[...new Set([...chosen,...sheet.q('[data-mark-names]').value.split(/[,，、]/).map(v=>v.trim()).filter(Boolean)])]:[];
    if(names.length>12||names.some(name=>name.length>50)){sheet.error('最多 12 位相关方，每个名称最多 50 字');return;}
    const date=people?'':sheet.q('[data-mark-date]').value,time=people?'':sheet.q('[data-mark-time]').value;
    if((date&&!C.validDate(date))||(time&&!date)){sheet.error('请选择有效日期');return;}
    if(schedule&&taskEditor&&(!date||date<C.localDay())){sheet.error('请选择今天或之后的分配日期');return;}
    if(schedule&&node.kind!=='task'&&!node.text.trim()){sheet.error('请先给节点起个名字');return;}
    perform(()=>{
     if(people){if(names.length)node.people=names;else delete node.people;}
     else{delete node.whenText;if(date)node.when=date+(time?'T'+time:'');else delete node.when;}
     if(node.people?.length||node.when)node.height=Math.max(node.height,node.kind==='task'?134:node.shape==='diamond'?128:100);
    });
    await sheet.close();
    if(schedule){
     if(taskCanvas&&!recordId){await saveNow();if(!recordId)return;}
     const id=node.taskId||(taskEditor&&node===doc.nodes[0]?recordId:await makeTask(node));
     if(id){if(taskEditor){if(await L.assignTaskDay(id,date,{replaceLegacy:true}))L.toast('已安排到 '+date);}else L.openPlan(id,{date,time});}
    }
   };
   sheet.on('[data-mark-save]','click',e=>L.run(()=>submit(),e.currentTarget));
   if(!people)sheet.on('[data-mark-schedule]','click',e=>L.run(()=>submit(true),e.currentTarget));
  }});
 }
 async function makeTask(node=currentNode()){
  if(!node||creatingTasks.has(node.id)||locked)return;if(taskCanvas&&!recordId){await saveNow();if(!recordId)return;}finishEdit();creatingTasks.add(node.id);paintSelection();
  try{const task=await tasks.createFromNode(node,taskCanvas&&!taskEditor?recordId:undefined);if(!task||disposed)return;const target=doc.nodes.find(n=>n.id===node.id);if(target)perform(()=>{tasks.link(target,task.id);target.shape='rounded';target.width=Math.max(224,target.width);target.height=Math.max(96,target.height);});L.toast('已添加到任务库');return L.C.id(task);}
  catch(error){L.handleError(error);}finally{creatingTasks.delete(node.id);if(!disposed)paintSelection();}
 }
 function newTask(position){
  finishEdit();const pending={id:D.uid('task-draft'),kind:'note',text:''};let saving=false;
  L.dialog({title:'新建任务',body:'<label class="form-label">任务内容<textarea class="input diagram-new-task-input" data-new-diagram-task rows="5" maxlength="2000" placeholder="写下要做的事…" autofocus></textarea></label>',footer:'<button type="button" class="button primary" data-new-diagram-task-save>添加到画布</button>',onClose:()=>!saving,onMount:p=>{
   p.q('[data-new-diagram-task]').focus({preventScroll:true});
   p.on('[data-new-diagram-task-save]','click',async e=>{if(saving)return;pending.text=p.q('[data-new-diagram-task]').value;if(!pending.text.trim()){p.q('[data-new-diagram-task]').focus();return;}saving=true;e.currentTarget.disabled=true;p.q('[data-new-diagram-task]').readOnly=true;
    try{const task=await tasks.createFromNode(pending);if(!task)return;await p.close(true);if(!disposed)putTask(task.id,position);}
    catch(error){p.error(error);}finally{saving=false;if(p.element.isConnected){p.q('[data-new-diagram-task-save]').disabled=false;p.q('[data-new-diagram-task]').readOnly=false;}}
   });
   p.q('[data-new-diagram-task]').addEventListener('keydown',e=>{if(e.key==='Enter'&&(e.ctrlKey||e.metaKey)&&!e.isComposing){e.preventDefault();p.q('[data-new-diagram-task-save]').click();}});
  }});
 }
 async function openTaskDetail(){
  const node=currentNode(),task=node&&tasks.resolve(node);if(!task||task.missing)return;
  try{finishEdit();
   if(L.dayPlanningEnabled?.()){
    if(recordId===task.id)return;
    if(recordId)await saveNow();
    return L.openTaskEditor({id:task.id});
   }
   await saveNow();await dialog.close();if(dialog.element.isConnected)return;await L.openTask(task.id,{details:true});
   const detail=L.detail;if(!detail||L.UI.detailId!==task.id)return;detail.element.querySelector('.diagram-return')?.remove();const back=document.createElement('button');back.type='button';back.className='text-button diagram-return';back.innerHTML=icon('layers',16)+'返回画布';
   back.onclick=async()=>{if(await L.closeDetail())L.openDiagram(taskCanvas?null:recordId,{selectionId:node.id,...(taskCanvas?{taskId:recordId}:{})});};detail.element.querySelector('.detail-top').append(back);
  }catch(error){L.handleError(error);}
 }
 function finishEdit(cancel=false){
  if(!editing)return;const edit=editing;editing=null;editorLayer.innerHTML='';
  if(cancel){doc=edit.before;renderScene();}else{
   remember(edit.before);
   if(edit.edge){paintEdges();}
   else{const node=doc.nodes.find(n=>n.id===edit.id);if(node){const el=nodeElements.get(edit.id);if(el)el.querySelector('.diagram-node-label').textContent=node.text||'双击编辑';}paintPositions();}
   dialog.q('[data-diagram-action="undo"]').disabled=!undo.length;dialog.q('[data-diagram-action="redo"]').disabled=!redo.length;
  }syncContent();
 }
 function beginEdgeEdit(id){
  if(locked)return;finishEdit();const edge=doc.edges.find(e=>e.id===id);if(!edge)return;
  selectedEdge=id;selection.clear();paintSelection();
  const g=D.geometry(D.visible(doc),edge);
  editing={id,edge:true,before:copy(doc)};
  editorLayer.innerHTML='<input class="diagram-edge-inline-editor" type="text" maxlength="200" placeholder="连线文字（如：是 / 否）" aria-label="连线文字">';
  const input=editorLayer.firstElementChild;
  input.value=edge.label||'';
  Object.assign(input.style,{left:g.labelX+'px',top:g.labelY+'px'});
  input.focus({preventScroll:true});input.select();
  input.addEventListener('input',()=>{if(!editing)return;edge.label=input.value;paintEdges();});
  input.addEventListener('keydown',e=>{if(e.isComposing)return;if(e.key==='Enter'){e.preventDefault();e.stopPropagation();finishEdit();stage.focus({preventScroll:true});}else if(e.key==='Escape'){e.preventDefault();e.stopPropagation();finishEdit(true);stage.focus({preventScroll:true});}});
  input.addEventListener('blur',()=>finishEdit());
 }
 function beginEdit(id){
  if(locked)return;finishEdit();const node=doc.nodes.find(n=>n.id===id);if(!node)return;selection=new Set([id]);selectedEdge='';paintSelection();if(node.kind==='task'){openTaskDetail();return;}editing={id,before:copy(doc),baseWidth:node.width};
  editorLayer.innerHTML='<textarea class="diagram-text-editor" maxlength="2000" aria-label="节点文字" spellcheck="false"></textarea>';const input=editorLayer.firstElementChild;
  Object.assign(input.style,{left:node.x+'px',top:node.y+'px',width:node.width+'px',height:node.height+'px'});input.value=node.text;input.focus({preventScroll:true});input.select();
  input.addEventListener('input',()=>{if(!editing)return;node.text=(taskEditor||taskCanvas)&&node===doc.nodes[0]?P.titleOf(input.value,'未命名任务'):input.value;
   if((taskEditor||taskCanvas)&&node===doc.nodes[0]){doc.title=node.text;dialog.q('[data-diagram-title]').value=doc.title;}
   const maxLinePx=Math.max(...input.value.split('\n').map(line=>[...line].reduce((n,c)=>n+(/[^\x00-\xff]/.test(c)?16.5:9.5),0)));
   if(node.kind!=='group'&&node.shape!=='diamond'){
    const wantedWidth=Math.max(editing.baseWidth,Math.min(360,Math.ceil(maxLinePx+44)));
    if(wantedWidth!==node.width){node.width=wantedWidth;input.style.width=node.width+'px';}
   }
   const lineCount=input.value.split('\n').reduce((count,line)=>count+Math.max(1,Math.ceil([...line].reduce((n,c)=>n+(/[^\x00-\xff]/.test(c)?1:.55),0)/Math.max(4,(node.width-36)/16))),0);node.height=Math.max(node.kind==='group'?160:node.shape==='diamond'?100:64,Math.min(1200,lineCount*23+28));input.style.height=node.height+'px';nodeElements.get(id).querySelector('.diagram-node-label').textContent=node.text;paintPositions();syncContent();});
  input.addEventListener('blur',()=>finishEdit());
 }
 function ensureVisible(node){
  if(!node)return;
  const {zoom}=doc.view,w=stage.clientWidth,h=stage.clientHeight-132;
  const left=node.x*zoom+doc.view.x,top=node.y*zoom+doc.view.y;
  if(left<28||left+node.width*zoom>w-36){const inset=(w-node.width*zoom)/2;doc.view.x=Math.min(inset,Math.max(28,inset-26))-node.x*zoom;}
  if(top<24||top+node.height*zoom>h-24)doc.view.y=h/2-(node.y+node.height/2)*zoom;
  paintView();
 }
 function add(kind,position,nodeKind){
  let added;perform(()=>{
   const chosen=currentNode();
   const edgeKind=kind==='child'?(doc.kind==='flowchart'?'flow':'branch'):kind==='sibling'?(doc.edges.some(e=>e.kind==='branch'&&e.to===chosen?.id)?'branch':'flow'):(doc.kind==='mindmap'?'branch':'flow');
   const finalNodeKind=nodeKind||(edgeKind==='branch'?'topic':'note');
   added=D.addNode(doc,{...(position||{}),...(kind==='child'&&chosen?{parentId:chosen.id,kind:edgeKind}:{}),...(kind==='sibling'&&chosen?{siblingId:chosen.id,kind:edgeKind}:{}),nodeKind:finalNodeKind,color:chosen?.color||'gray'});
   if(edgeKind==='branch'&&doc.kind==='mindmap'){const e=doc.edges.find(x=>x.to===added.id&&x.kind==='branch');if(e){e.route='curve';e.arrow='none';}}
   selection=new Set([added.id]);selectedEdge='';
  });
  if(added){ensureVisible(added);beginEdit(added.id);}
 }
 function quickBranch(sourceId,port){
  const source=doc.nodes.find(n=>n.id===sourceId);if(!source)return;
  const vertical=port==='top'||port==='bottom';
  const asFlow=doc.kind==='flowchart'||vertical;
  const edgeKind=asFlow?'flow':'branch',nodeKind=asFlow?'note':'topic';
  const dx=port==='right'?source.width+88:port==='left'?-88:source.width/2;
  const dy=port==='bottom'?source.height+76:port==='top'?-76:source.height/2;
  const pos={x:source.x+dx,y:source.y+dy};
  let added=null;
  perform(()=>{
   added=D.connectAtDrop(doc,{...source,port,edgeKind},pos,{nodeKind,text:asFlow?'新步骤':'新分支',color:source.color});
   if(edgeKind==='branch'&&!asFlow){const e=doc.edges.find(x=>x.from===source.id&&x.to===added.id);if(e){e.route='curve';e.arrow='none';}}
   source.collapsed=false;selection=new Set([added.id]);selectedEdge='';
  });
  if(added){ensureVisible(added);beginEdit(added.id);}
 }
 function setTool(next){finishEdit();tool=next;linkStart=next==='connect'&&selection.size===1?{id:currentNode().id,port:'auto'}:null;paintSelection();stage.focus({preventScroll:true});}
 function connectTo(id,port='auto'){
  if(!linkStart){linkStart={id,port};selection=new Set([id]);paintSelection();return;}
  const source=linkStart;
  perform(()=>{
   const edge=D.edgeBetween(doc,source.id,id)||D.connect(doc,source.id,id,{
    kind:source.id===id?'loop':source.remark?'relation':'flow',fromPort:source.port,toPort:port,pattern:source.remark?'dash':undefined
   });
   selectedEdge=edge.id;selection.clear();
  });
  linkStart=null;tool='select';paintSelection();
 }
 function insertOnEdge(id){
  const path=edgeElements.get(id)?.querySelector('.diagram-edge-hit');
  if(!path)return;
  const position=path.getPointAtLength(path.getTotalLength()/2);
  let node;
  perform(()=>{
   node=D.insertOnEdge(doc,doc.edges.find(edge=>edge.id===id),position);
   selection=new Set([node.id]);selectedEdge='';linkStart=null;tool='select';multiSelect=false;
  });
  if(node)beginEdit(node.id);
 }
 function exportFile(kind){
  finishEdit();const name=(doc.title||'OneDay-图示').replace(/[\\/:*?"<>|]/g,'_').slice(0,100);
  if(kind==='json'){L.download(name+'.json',JSON.stringify(doc,null,2),'application/json;charset=utf-8');return;}
  const svg=D.svg(tasks.project(doc));if(kind==='svg'){L.download(name+'.svg',svg,'image/svg+xml;charset=utf-8');return;}
  const bounds=D.bounds(doc),width=Math.ceil(bounds.width+64),height=Math.ceil(bounds.height+64),scale=Math.min(2,4096/Math.max(width,height)),canvas=document.createElement('canvas');canvas.width=Math.max(1,Math.ceil(width*scale));canvas.height=Math.max(1,Math.ceil(height*scale));
  const image=new Image(),url=URL.createObjectURL(new Blob([svg],{type:'image/svg+xml'}));
  image.onload=()=>{const context=canvas.getContext('2d');context.fillStyle='#ffffff';context.fillRect(0,0,canvas.width,canvas.height);context.drawImage(image,0,0,canvas.width,canvas.height);URL.revokeObjectURL(url);canvas.toBlob(blob=>{if(blob)L.download(name+'.png',blob,'image/png');else L.toast('图片导出失败，可先导出 SVG。',null,true);},'image/png');};
  image.onerror=()=>{URL.revokeObjectURL(url);L.toast('图片导出失败，可先导出 SVG。',null,true);};image.src=url;
 }
 function act(action){
  if(locked&&!['save','svg','png','json','fit','zoom-in','zoom-out','help'].includes(action))return;
  if(pendingDrop&&action!=='close-tasks')dismissDrop();
  if(action==='set-step'||action==='wait-reply'){
   const node=currentNode();
   if(!node)return;
   return L.run(async()=>{
    finishEdit();await saveNow();
    if(!recordId)return;
    if(action==='set-step')L.openNextStep(recordId,node);
    else L.openFollowUp(recordId,true,doc.nodes.flatMap(n=>n.people||[]),node);
   });
  }
  if(action==='add'){const r=stage.getBoundingClientRect();add('node',point(r.left+r.width/2,r.top+r.height/2));}
  else if(action.startsWith('node-')){const kind=action.slice(5),r=stage.getBoundingClientRect(),position=point(r.left+r.width/2-90,r.top+(r.height-120)/2-32);if(kind==='task')newTask(position);else add('node',position,kind);}
  else if(action==='tasks')toggleTaskPanel();
  else if(action==='multi-select'){setTool('select');multiSelect=!multiSelect;paintSelection();}
  else if(action==='summarize'){perform(()=>{const node=D.addSummary(doc,[...selection]);selection=new Set([node.id]);multiSelect=false;});}
  else if(action==='insert-on-edge')insertOnEdge(selectedEdge);
  else if(action==='connect-next'){
   const node=currentNode(),r=stage.getBoundingClientRect(),{zoom,x,y}=doc.view;
   const previous=doc.edges.find(edge=>edge.to===node.id);
   const port=({left:'right',right:'left',top:'bottom',bottom:'top'})[previous?.toPort]||(doc.kind==='flowchart'?'bottom':'right');
   const dx=port==='right'?node.width+80:port==='left'?-80:node.width/2;
   const dy=port==='bottom'?node.height+76:port==='top'?-76:node.height/2;
   showDrop({id:node.id,port},r.left+x+(node.x+dx)*zoom,r.top+y+(node.y+dy)*zoom);
  }
  else if(action==='close-tasks'){if(pendingDrop)dismissDrop();toggleTaskPanel(false);}
  else if(action==='link-task')toggleTaskPanel(true,currentNode()?.id||'');
  else if(action==='unlink-task')perform(()=>tasks.unlink(currentNode()));
  else if(action==='make-task')makeTask().catch(L.handleError);
  else if(action==='task-detail')openTaskDetail();
  else if(action==='child'||action==='sibling')add(action);
  else if(action==='edit')beginEdit(currentNode()?.id);
  else if(action==='undo'||action==='redo')history(action==='undo');
  else if(action==='delete')perform(()=>{if(selectedEdge){doc.edges=doc.edges.filter(e=>e.id!==selectedEdge);selectedEdge='';}else{D.removeNodes(doc,[...selection].filter(id=>!taskEditor||id!==doc.nodes[0].id));selection=new Set([...selection].filter(id=>taskEditor&&id===doc.nodes[0].id));}});
  else if(action==='collapse')perform(()=>{const node=currentNode();if(node)node.collapsed=!node.collapsed;});
  else if(action==='layout'||action==='layout-mindmap'||action==='layout-flowchart'){
   perform(()=>{
    if(action!=='layout')doc.kind=action.slice(7);
    const kind=action==='layout'&&doc.edges.some(edge=>['flow','condition'].includes(edge.kind))?'flowchart':doc.kind;
    D.layout(kind===doc.kind?doc:{...doc,kind},{reroute:true});
    fit();
   });
  }
  else if(action==='fit'){finishEdit();fit();syncContent();}
  else if(action==='zoom-in'||action==='zoom-out'){const r=stage.getBoundingClientRect();zoomAt(doc.view.zoom*(action==='zoom-in'?1.2:1/1.2),r.left+r.width/2,r.top+r.height/2);syncContent();}
  else if(action==='save'){
   L.run(async()=>{
    finishEdit();const creating=taskEditor&&!recordId;
    await saveNow();if(creating&&recordId){L.toast(assignDate?'已加入 '+assignDate:'已存入待分配');await dialog.close();}
   },dialog.q('[data-diagram-save-state]'));
  }
  else if(['svg','png','json'].includes(action))exportFile(action);
  else if(action==='map'){
   const map=dialog.q('[data-canvas-map]');map.hidden=!map.hidden;
   dialog.q('[data-diagram-action="map"]').setAttribute('aria-expanded',String(!map.hidden));paintMap(true);
  }
  else if(action==='align-left'||action==='align-center'||action==='align-top'){
   perform(()=>{
    const picked=doc.nodes.filter(n=>selection.has(n.id));if(picked.length<2)return;
    if(action==='align-left'){const x=Math.min(...picked.map(n=>n.x));picked.forEach(n=>n.x=x);}
    else if(action==='align-center'){const cx=picked.reduce((s,n)=>s+n.x+n.width/2,0)/picked.length;picked.forEach(n=>n.x=Math.round(cx-n.width/2));}
    else{const y=Math.min(...picked.map(n=>n.y));picked.forEach(n=>n.y=y);}
   });
  }
  else if(action==='copy-outline'){
   const text=P.write(doc);
   Promise.resolve(navigator.clipboard?.writeText?.(text)).then(()=>L.toast('已复制文字大纲')).catch(()=>L.download((doc.title||'OneDay-大纲')+'.md',text,'text/markdown;charset=utf-8'));
  }
  else if(action==='import-outline'){
   L.dialog({title:'从文字大纲更新画布',wide:true,body:'<div class="form-stack"><p class="hint">首行写标题；用「1. 步骤」「- 判断：条件」「  - 如果通过：下一步」快速建图，点击应用后同步到画布。</p><textarea class="input" rows="10" data-outline-input>'+E(P.write(doc))+'</textarea></div>',footer:'<button class="button primary" data-outline-apply>应用到画布</button>',onMount:od=>{
    od.on('[data-outline-apply]','click',async()=>{
     try{
      const res=P.read(od.q('[data-outline-input]').value,doc,{findTask:name=>{const m=L.tasks().filter(t=>t['任务标题']===name);return m.length===1?L.C.id(m[0]):null;}});
      perform(()=>{doc=res.graph;D.layout(doc,{reroute:true});selection=new Set(doc.nodes.length?[doc.nodes[0].id]:[]);selectedEdge='';});
      fit();await od.close();L.toast('已按大纲更新画布');
     }catch(err){od.error(err.message||err);}
    });
   }});
  }
  else if(action==='owner-task')L.run(async()=>{finishEdit();await saveNow();if(recordId){await dialog.close();if(!dialog.element.isConnected)await L.openTask(recordId,{details:true,dayContext:options.dayContext});}});
  else if(action==='people'||action==='when')editMarks(currentNode(),action);
  else if(action==='help')L.dialog({title:'画布操作',body:'<dl class="diagram-help"><dt>快速加节点</dt><dd>选中节点后单击四周「+」直接生成分支并输入文字；Tab 加子分支，Enter 加同级。</dd><dt>拖线连接</dt><dd>从节点边缘「+」拖到目标节点直接连线，拖到空白松手可选步骤/判断/里程碑。</dd><dt>编辑连线文字</dt><dd>直接双击连线即可填写文字（如「是 / 否」）。</dd><dt>框选与对齐</dt><dd>鼠标在空白处左键拖动可框选多个节点，支持一键左对齐/居中/顶对齐；拖动节点自动磁吸对齐（按住 Alt 自由微调）。</dd><dt>平移与缩放</dt><dd>鼠标滚轮、空格+拖动或中键拖动可平移画布；Ctrl / ⌘ + 滚轮缩放；手机单指拖空白平移、双指缩放。</dd><dt>任务联动</dt><dd>从「任务面板」拖入已有任务，或选中节点转成任务。移除节点不会删除原任务。</dd><dt>撤销 / 重做</dt><dd>Ctrl / ⌘ Z 撤销，Ctrl / ⌘ Shift Z 重做。</dd></dl>'});
 }
 function showDrop(source,x,y){
  const rect=stage.getBoundingClientRect(),menu=dialog.q('[data-diagram-drop]');
  pendingDrop={...source,pos:point(x,y)};
  tool='select';linkStart=null;paintSelection();
  menu.hidden=false;
  menu.style.left=Math.max(8,Math.min(rect.width-menu.offsetWidth-8,x-rect.left))+'px';
  menu.style.top=Math.max(8,Math.min(rect.height-menu.offsetHeight-8,y-rect.top+10))+'px';
  drawConnection(source,pendingDrop.pos);
  menu.querySelector('button').focus({preventScroll:true});
 }
 function dismissDrop(){
  pendingDrop=null;
  dialog.q('[data-diagram-drop]').hidden=true;
  wires.querySelector('.diagram-connection-preview').setAttribute('hidden','');
 }
 function chooseDrop(kind,taskId){
  if(kind==='task'&&!taskId){dialog.q('[data-diagram-drop]').hidden=true;toggleTaskPanel(true);return;}
  const drop=pendingDrop,labels={topic:'新主题',note:'新步骤',decision:'新判断',end:'里程碑'};
  dismissDrop();
  let createdNode=null;
  perform(()=>{
   const source=doc.nodes.find(node=>node.id===drop.id);
   const node=D.connectAtDrop(doc,{...source,port:drop.port,edgeKind:drop.remark?'relation':'flow',pattern:drop.remark?'dash':undefined},drop.pos,{nodeKind:kind,taskId,text:taskId?tasks.resolve({kind:'task',taskId}).title:labels[kind],color:source.color});
   createdNode=node;
   source.collapsed=false;
   selection=new Set([node.id]);selectedEdge='';
   const {zoom}=doc.view,w=stage.clientWidth,h=stage.clientHeight-132;
   const left=node.x*zoom+doc.view.x,top=node.y*zoom+doc.view.y;
   if(left<28||left+node.width*zoom>w-36){
    const inset=(w-node.width*zoom)/2;
    doc.view.x=Math.min(inset,Math.max(28,inset-26))-node.x*zoom;
   }
   if(top<24||top+node.height*zoom>h-24)doc.view.y=h/2-(node.y+node.height/2)*zoom;
  });
  if(createdNode&&!taskId)beginEdit(createdNode.id);
  else stage.focus({preventScroll:true});
 }
 function clearGuides(){const g=wires?.querySelector('.diagram-snap-guides');if(g)g.innerHTML='';}
 function paintSnapGuides(guides){const g=wires?.querySelector('.diagram-snap-guides');if(!g)return;g.innerHTML=guides.map(line=>'<line class="diagram-snap-guide" x1="'+line.x1+'" y1="'+line.y1+'" x2="'+line.x2+'" y2="'+line.y2+'"/>').join('');}
 function endGesture(event,cancel=false){
  const g=gesture;if(!g)return;gesture=null;cancelAnimationFrame(frame);frame=null;clearGuides();
  if(g.type==='marquee'){
   const box=stage.querySelector('.diagram-marquee');if(box)box.hidden=true;
   if(!cancel&&g.moved){
    const x1=Math.min(g.start.x,g.end.x),x2=Math.max(g.start.x,g.end.x),y1=Math.min(g.start.y,g.end.y),y2=Math.max(g.start.y,g.end.y);
    const next=g.additive?new Set(selection):new Set();
    for(const n of D.visible(doc).nodes){if(n.x+n.width>=x1&&n.x<=x2&&n.y+n.height>=y1&&n.y<=y2)next.add(n.id);}
    selection=next;selectedEdge='';paintSelection();
   }
   return;
  }
  if(g.type==='move'||g.type==='resize'){if(!g.moved)return;if(cancel){doc=g.before;renderScene();}else{remember(g.before);paintPositions();syncContent();paintSelection();}}
  else if(g.type==='reconnect'){
   const hit=cancel?null:document.elementFromPoint(event.clientX,event.clientY),target=hit?.closest('[data-node-id]');
   stage.classList.remove('reconnecting');g.target?.classList.remove('reconnect-target');
   wires.querySelector('.diagram-connection-preview').setAttribute('hidden','');
   if(g.moved&&target&&stage.contains(target)&&!hit.closest('[data-diagram-ui]')){
    const edge=currentEdge(),id=target.dataset.nodeId,port=hit.closest('[data-port]')?.dataset.port;
    if(edge&&(id!==edge[g.endpoint]||port))perform(()=>D.reconnect(doc,edge,g.endpoint,id,port||'auto',(taskEditor||taskCanvas)?doc.nodes[0]?.id:undefined));
   }
  }
  else if(g.type==='connect'){
   const hit=cancel?null:document.elementFromPoint(event.clientX,event.clientY);
   stage.classList.remove('drawing-link');g.target?.classList.remove('reconnect-target');
   wires.querySelector('.diagram-connection-preview').setAttribute('hidden','');
   if(!cancel){
    const target=hit?.closest('[data-node-id]');
    const moved=Math.hypot(event.clientX-g.x,event.clientY-g.y)>8;
    const source={id:g.id,port:g.port,remark:moved&&(g.remark||event.ctrlKey)};
    if(target&&stage.contains(target)&&target.dataset.nodeId!==g.id){
     linkStart=source;connectTo(target.dataset.nodeId,hit.closest('[data-port]')?.dataset.port||'auto');
    }else if(!target&&moved&&hit&&stage.contains(hit)&&!hit.closest('[data-diagram-ui]')){
     showDrop(source,event.clientX,event.clientY);
    }else if(!moved){
     quickBranch(g.id,g.port);
    }
   }
  }
  else if(g.type==='drop-tap'&&!cancel&&Math.hypot(event.clientX-g.x,event.clientY-g.y)<=8)showDrop({type:'connect',...g.source},event.clientX,event.clientY);
  else if(g.type==='pan'||g.type==='pinch'){if(cancel){doc.view=g.view;paintView();}else syncContent();}
 }
 function clearTaskDrag(){
  if(!taskDrag)return;taskDrag.ghost?.remove();taskDrag=null;stage.classList.remove('task-drop-ready');dialog.q('.diagram-task-library').classList.remove('is-dragging');
 }
 function onTaskDrag(event){
  if(event.type==='pointerdown'){
   const handle=event.target.closest('[data-library-drag]'),card=event.target.closest('[data-library-task]');
   if(locked||event.button!==0||!handle&&!card||event.pointerType==='touch'&&!handle)return;
   const el=handle||card;taskDrag={id:el.dataset.libraryDrag||el.dataset.libraryTask,el,pointerId:event.pointerId,x:event.clientX,y:event.clientY,active:false,ghost:null};if(handle)event.preventDefault();return;
  }
  const drag=taskDrag;if(!drag||drag.pointerId!==event.pointerId)return;
  if(event.type==='pointermove'){
   if(!drag.active&&Math.hypot(event.clientX-drag.x,event.clientY-drag.y)<6)return;
   event.preventDefault();
   if(!drag.active){drag.active=true;drag.el.setPointerCapture(event.pointerId);drag.ghost=document.createElement('div');drag.ghost.className='diagram-task-ghost';drag.ghost.textContent=tasks.list().find(t=>t.id===drag.id)?.title||'任务';dialog.element.append(drag.ghost);dialog.q('.diagram-task-library').classList.add('is-dragging');}
   drag.ghost.style.transform='translate('+(event.clientX+14)+'px,'+(event.clientY-48)+'px)';const hit=document.elementFromPoint(event.clientX,event.clientY);stage.classList.toggle('task-drop-ready',!!hit&&stage.contains(hit)&&!hit.closest('[data-diagram-ui]'));return;
  }
  if(event.type==='pointerup'||event.type==='pointercancel'){
   const hit=document.elementFromPoint(event.clientX,event.clientY),drop=event.type==='pointerup'&&drag.active&&hit&&stage.contains(hit)&&!hit.closest('[data-diagram-ui]');
   if(drag.active){suppressTaskClick=true;setTimeout(()=>{suppressTaskClick=false;},0);}clearTaskDrag();if(drop)putTask(drag.id,point(event.clientX,event.clientY));
  }
 }
 function onPointerDown(event){
  if(event.button!==0&&event.button!==1||locked||event.target.closest('textarea,input,select,[data-diagram-ui]'))return;
  if(event.target.closest('[data-collapse]'))return;
  if(pendingDrop){dismissDrop();if(taskPanelOpen)toggleTaskPanel(false);}
  pointers.set(event.pointerId,{x:event.clientX,y:event.clientY});
  if(pointers.size===2){finishEdit();endGesture(event,true);const p=[...pointers.values()],cx=(p[0].x+p[1].x)/2,cy=(p[0].y+p[1].y)/2;gesture={type:'pinch',view:{...doc.view},distance:Math.hypot(p[1].x-p[0].x,p[1].y-p[0].y),anchor:point(cx,cy)};stage.setPointerCapture(event.pointerId);event.preventDefault();return;}
  if(pointers.size>2)return;
  finishEdit();const nodeEl=event.target.closest('[data-node-id]'),edgeEl=event.target.closest('[data-edge-id]'),port=event.target.closest('[data-port]'),p=point(event.clientX,event.clientY);
  stage.focus({preventScroll:true});
  if(space||event.button===1||tool==='pan'){gesture={type:'pan',view:{...doc.view},client:{x:event.clientX,y:event.clientY}};}
  else if(event.target.closest('[data-edge-endpoint]')){
   const endpoint=event.target.closest('[data-edge-endpoint]').dataset.edgeEndpoint;
   const {start,end}=D.geometry(D.visible(doc),currentEdge());
   gesture={type:'reconnect',endpoint,anchor:endpoint==='from'?end:start,x:event.clientX,y:event.clientY,moved:false,target:null};
  }
  else if(nodeEl){
   const id=nodeEl.dataset.nodeId,node=doc.nodes.find(n=>n.id===id);
   if(port&&tool==='connect'&&linkStart&&linkStart.id!==id){pointers.delete(event.pointerId);connectTo(id,port.dataset.port);event.preventDefault();return;}
   if(port){gesture={type:'connect',id,port:port.dataset.port,x:event.clientX,y:event.clientY,remark:event.ctrlKey};linkStart=null;}
   else if(event.target.closest('.diagram-resize')){gesture={type:'resize',id,start:p,before:copy(doc),width:node.width,height:node.height};}
   else if(tool==='connect'){pointers.delete(event.pointerId);connectTo(id);event.preventDefault();return;}
   else{if(event.shiftKey||multiSelect){pointers.delete(event.pointerId);selection.has(id)?selection.delete(id):selection.add(id);selectedEdge='';paintSelection();event.preventDefault();return;}if(!selection.has(id))selection=new Set([id]);selectedEdge='';const ids=new Set(selection);if(!event.altKey)for(const selected of selection)for(const child of D.descendants(doc,selected))ids.add(child);gesture={type:'move',primaryId:id,movedIds:ids,start:p,before:copy(doc),positions:doc.nodes.filter(n=>ids.has(n.id)).map(n=>({id:n.id,x:n.x,y:n.y}))};paintSelection();}
  }else if(tool==='connect'&&linkStart&&!edgeEl){gesture={type:'drop-tap',source:linkStart,x:event.clientX,y:event.clientY};}
  else if(edgeEl){pointers.delete(event.pointerId);selectedEdge=edgeEl.dataset.edgeId;selection.clear();linkStart=null;paintSelection();event.preventDefault();return;}
  else if(event.pointerType==='mouse'){
   if(!event.shiftKey){selection.clear();selectedEdge='';linkStart=null;paintSelection();}
   gesture={type:'marquee',start:p,end:p,clientStart:{x:event.clientX,y:event.clientY},moved:false,additive:event.shiftKey};
  }
  else{selection.clear();selectedEdge='';linkStart=null;paintSelection();gesture={type:'pan',view:{...doc.view},client:{x:event.clientX,y:event.clientY}};}
  stage.setPointerCapture(event.pointerId);event.preventDefault();
 }
 function drawConnection(source,end){
  const node=doc.nodes.find(n=>n.id===source.id);
  const cx=node.x+node.width/2,cy=node.y+node.height/2,dx=end.x-cx,dy=end.y-cy;
  const port=source.port==='auto'?(Math.abs(dx)>=Math.abs(dy)?(dx>=0?'right':'left'):(dy>=0?'bottom':'top')):source.port;
  const x=port==='left'?node.x:port==='right'?node.x+node.width:cx;
  const y=port==='top'?node.y:port==='bottom'?node.y+node.height:cy;
  const ghost=wires.querySelector('.diagram-connection-preview');
  ghost.removeAttribute('hidden');ghost.setAttribute('d','M'+x+' '+y+'L'+end.x+' '+end.y);
 }
 function onPointerMove(event){
  if(pointers.has(event.pointerId))pointers.set(event.pointerId,{x:event.clientX,y:event.clientY});
  const g=gesture;if(!g)return;event.preventDefault();
  if(g.type==='pinch'){if(pointers.size<2)return;const p=[...pointers.values()],rect=stage.getBoundingClientRect();doc.view.zoom=Math.max(.2,Math.min(3,g.view.zoom*Math.hypot(p[1].x-p[0].x,p[1].y-p[0].y)/Math.max(1,g.distance)));doc.view.x=(p[0].x+p[1].x)/2-rect.left-g.anchor.x*doc.view.zoom;doc.view.y=(p[0].y+p[1].y)/2-rect.top-g.anchor.y*doc.view.zoom;paintView();return;}
  if(g.type==='pan'){doc.view.x=g.view.x+event.clientX-g.client.x;doc.view.y=g.view.y+event.clientY-g.client.y;paintView();return;}
  const p=point(event.clientX,event.clientY);
  if(g.type==='marquee'){
   g.end=p;
   if(!g.moved&&Math.hypot(event.clientX-g.clientStart.x,event.clientY-g.clientStart.y)<5)return;
   g.moved=true;
   const rect=stage.getBoundingClientRect(),box=stage.querySelector('.diagram-marquee');
   if(box){
    const l=Math.min(g.clientStart.x,event.clientX)-rect.left,t=Math.min(g.clientStart.y,event.clientY)-rect.top;
    box.hidden=false;Object.assign(box.style,{left:l+'px',top:t+'px',width:Math.abs(event.clientX-g.clientStart.x)+'px',height:Math.abs(event.clientY-g.clientStart.y)+'px'});
   }
   return;
  }
  if(g.type==='move'||g.type==='resize'){
   if(!g.moved&&Math.hypot(p.x-g.start.x,p.y-g.start.y)*doc.view.zoom<4)return;
   g.moved=true;
  }
  if(g.type==='move'){
   let dx=p.x-g.start.x,dy=p.y-g.start.y;
   const guides=[];
   const primaryInit=g.positions.find(pos=>pos.id===g.primaryId)||g.positions[0],primaryNode=doc.nodes.find(n=>n.id===primaryInit.id);
   if(primaryNode&&!event.altKey){
    const threshold=6/doc.view.zoom,px=primaryInit.x+dx,py=primaryInit.y+dy,pw=primaryNode.width,ph=primaryNode.height;
    const xChecks=[[px,0],[px+pw/2,pw/2],[px+pw,pw]],yChecks=[[py,0],[py+ph/2,ph/2],[py+ph,ph]];
    let bestDx=Infinity,snapXLine=null,bestDy=Infinity,snapYLine=null;
    for(const other of D.visible(doc).nodes){
     if(g.movedIds.has(other.id)||other.kind==='group')continue;
     const ox=[other.x,other.x+other.width/2,other.x+other.width],oy=[other.y,other.y+other.height/2,other.y+other.height];
     for(const [val,off] of xChecks)for(const t of ox){const diff=t-val;if(Math.abs(diff)<=threshold&&Math.abs(diff)<Math.abs(bestDx)){bestDx=diff;snapXLine={x1:t,x2:t,y1:Math.min(py,other.y)-24,y2:Math.max(py+ph,other.y+other.height)+24};}}
     for(const [val,off] of yChecks)for(const t of oy){const diff=t-val;if(Math.abs(diff)<=threshold&&Math.abs(diff)<Math.abs(bestDy)){bestDy=diff;snapYLine={y1:t,y2:t,x1:Math.min(px,other.x)-24,x2:Math.max(px+pw,other.x+other.width)+24};}}
    }
    if(Number.isFinite(bestDx)){dx+=bestDx;guides.push(snapXLine);}
    if(Number.isFinite(bestDy)){dy+=bestDy;guides.push(snapYLine);}
   }
   for(const initial of g.positions){const node=doc.nodes.find(n=>n.id===initial.id);node.x=initial.x+dx;node.y=initial.y+dy;}
   paintSnapGuides(guides);
  }
  else if(g.type==='resize'){const node=doc.nodes.find(n=>n.id===g.id);node.width=Math.max(node.kind==='task'?180:100,Math.min(1000,g.width+p.x-g.start.x));node.height=Math.max(node.kind==='group'?160:node.kind==='task'?96:node.shape==='diamond'?80:44,Math.min(1200,g.height+p.y-g.start.y));}
  else if(g.type==='connect'||g.type==='reconnect'){
   if(!g.moved&&Math.hypot(event.clientX-g.x,event.clientY-g.y)<6)return;
   g.moved=true;stage.classList.add(g.type==='connect'?'drawing-link':'reconnecting');
   const hit=document.elementFromPoint(event.clientX,event.clientY),candidate=hit?.closest('[data-node-id]');
   const target=candidate&&candidate.dataset.nodeId!==g.id&&stage.contains(candidate)?candidate:null;
   if(g.target!==target){g.target?.classList.remove('reconnect-target');target?.classList.add('reconnect-target');g.target=target;}
   if(g.type==='connect'){drawConnection(g,p);return;}
   const ghost=wires.querySelector('.diagram-connection-preview');
   ghost.removeAttribute('hidden');ghost.setAttribute('d','M'+g.anchor.x+' '+g.anchor.y+'L'+p.x+' '+p.y);
   return;
  }
  if(!frame)frame=requestAnimationFrame(()=>{frame=null;paintPositions();});
 }
 function onKey(event){
  if(event.isComposing||event.defaultPrevented)return;
  if(event.key==='Escape'){
   const menu=dialog.q('.diagram-export[open],.diagram-more[open]');
   if(menu){event.preventDefault();event.stopPropagation();menu.open=false;menu.querySelector('summary').focus({preventScroll:true});return;}
  }
  if(event.key==='Escape'&&pendingDrop){event.preventDefault();event.stopPropagation();dismissDrop();if(taskPanelOpen)toggleTaskPanel(false);return;}
  if(event.key==='Escape'&&taskDrag){event.preventDefault();event.stopPropagation();clearTaskDrag();return;}
  const input=event.target.matches('input,textarea,select')||event.target.isContentEditable;
  const mod=event.ctrlKey||event.metaKey;
  if(mod&&event.key.toLowerCase()==='s'){event.preventDefault();event.stopPropagation();const wasEditing=!!editing;act('save');if(wasEditing)stage.focus({preventScroll:true});return;}
  if(taskEditor&&!recordId&&mod&&event.key==='Enter'){event.preventDefault();event.stopPropagation();act('save');return;}
  if(editing&&event.target.matches('.diagram-text-editor')){
   if(event.key==='Escape'){event.preventDefault();event.stopPropagation();finishEdit(true);stage.focus({preventScroll:true});}
   else if(event.key==='Enter'&&!event.shiftKey||event.key==='Tab'){event.preventDefault();event.stopPropagation();const id=editing.id;finishEdit();selection=new Set([id]);if(event.key==='Tab')add('child');else stage.focus({preventScroll:true});}return;
  }
  if(input)return;
  if(mod&&['z','y'].includes(event.key.toLowerCase())){event.preventDefault();event.stopPropagation();history(event.key.toLowerCase()==='z'&&!event.shiftKey);return;}
  if(event.target.closest('button,summary,[data-diagram-ui]'))return;
  if(!stage.contains(event.target)&&event.target!==stage)return;
  if(event.key==='Escape'){
   if(gesture){endGesture(event,true);pointers.clear();}else if(linkStart||tool==='connect'){setTool('select');}else if(selection.size||selectedEdge){selection.clear();selectedEdge='';paintSelection();}else return;
   event.preventDefault();event.stopPropagation();return;
  }
  if(locked)return;
  if(event.key==='Home'&&doc.nodes.length){event.preventDefault();event.stopPropagation();selection=new Set([doc.nodes[0].id]);selectedEdge='';fit();paintSelection();}
  else if(event.key===' '){space=true;stage.classList.add('panning');event.preventDefault();event.stopPropagation();}
  else if(event.key==='Tab'&&selection.size===1&&!event.shiftKey){event.preventDefault();event.stopPropagation();add('child');}
  else if(event.key==='Enter'&&selection.size===1){event.preventDefault();event.stopPropagation();add('sibling');}
  else if(event.key==='F2'&&selection.size===1){event.preventDefault();event.stopPropagation();beginEdit(currentNode().id);}
  else if(['Delete','Backspace'].includes(event.key)&&(selection.size||selectedEdge)){event.preventDefault();event.stopPropagation();act('delete');}
  else if(['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(event.key)&&selection.size){event.preventDefault();event.stopPropagation();perform(()=>{const step=event.shiftKey?40:10;for(const n of doc.nodes.filter(n=>selection.has(n.id))){if(event.key==='ArrowLeft')n.x-=step;if(event.key==='ArrowRight')n.x+=step;if(event.key==='ArrowUp')n.y-=step;if(event.key==='ArrowDown')n.y+=step;}});}
  else if(event.key==='+'||event.key==='='){event.preventDefault();event.stopPropagation();act('zoom-in');}
  else if(event.key==='-'){event.preventDefault();event.stopPropagation();act('zoom-out');}
 }
 function cleanup(){disposed=true;if(options.dayContext)setTimeout(()=>{if(!dialog.element.isConnected)options.dayContext.returnToDay?.();},0);clearTimeout(timer);cancelAnimationFrame(frame);clearTaskDrag();resizeObserver?.disconnect();unregister?.();unsubscribe?.();session?.dispose();creation?.dispose();window.removeEventListener('blur',onWindowBlur);if(L.diagramController?.element===dialog.element)L.diagramController=previousController?.element.isConnected?previousController:null;}
 function onWindowBlur(){if(gesture)endGesture({},true);clearTaskDrag();pointers.clear();space=false;stage.classList.remove('panning');}
 function readDescription(){
  if(locked)return;
  const value=descriptionInput.value,source=value.trim()?value:'# ';
  descriptionEditing=true;
  try{
   const result=P.read(source,doc,{findTask:name=>{
    const matches=L.tasks().filter(task=>task['任务标题']===name);
    return matches.length===1?L.C.id(matches[0]):null;
   }});
   doc=result.graph;prose=result.prose;descriptionError='';
   selection=new Set([...selection].filter(id=>doc.nodes.some(node=>node.id===id)));
   if(!doc.edges.some(edge=>edge.id===selectedEdge))selectedEdge='';
   renderScene();
   if(source==='# ')dialog.q('[data-diagram-title]').value='';
  }catch(error){
   doc.description=source;descriptionError=error.message;
   const title=P.titleOf(source,'');
   if(title){doc.title=title;doc.nodes[0].text=title;renderScene();}
  }
  syncContent();descriptionEditing=false;paintTaskPlanActions();
 }
 function paintTaskPlanActions(){
  const status=dialog.q('[data-task-plan-status]'),error=dialog.q('[data-task-description-error]');
  const task=L.find(recordId),today=L.C.localDay(),closed=task&&L.C.terminal(task['任务状态']),completed=closed?L.C.completedDay(task):'';
  dialog.root.toggleAttribute('data-plan-new',!task);
  const record=isNoteCreation(),label=record?'记录':'任务';
  dialog.q('.task-plan-actions').hidden=record;
  const title=dialog.q('[data-diagram-title]');
  title.placeholder=label+'标题';title.setAttribute('aria-label',label+'标题');
  descriptionInput.placeholder='第一行写'+label+'标题，其余可以自由写。';
  dialog.q('.task-plan-paper-heading label').textContent=record?'记录内容':'任务描述';
  const values={category,priority:task?(task['优先级']==='紧急'?'高':task['优先级']):priority,area:task?task['任务归属']:area,mode:task?L.C.taskDayMode(task):dayMode};
  dialog.qa('[data-plan-choice]').forEach(button=>button.setAttribute('aria-pressed',String(values[button.dataset.planChoice]===button.dataset.choiceValue)));
  const date=task?(L.taskAssignedDate?.(task)||L.C.assignedDay(task,today)):assignDate;
  const review=task&&L.C.reviewOf(task);
  const dateLabel=closed?(completed?'已完成 · '+completed:'已结束（未完成）'):date?'已分配 · '+date:'待分配';
  status.textContent=dateLabel+(review?' · '+L.reviewLabel(review):'')+(task&&!closed&&L.C.deadlineDay(task)?' · 截止 '+L.C.deadlineDay(task):'');
  const actions=dialog.q('[data-task-plan-controls]');
  const control=(key,label)=>'<button class="button" data-task-plan-action="'+key+'">'+label+'</button>';
  const when=options.dayContext?.date||today;
  let markup='';
  if(closed)markup=(completed?control('completion-date','改完成日期'):'')+control('reopen','重新打开');
  else{
   markup=control('unassigned','待分配')+control('today','今天')+control('date','选日期');
   if(task&&L.store.schemaHasTaskField?.('最后期限')){const dl=L.C.day(task['最后期限']);markup+=control('deadline',dl?'截止 · '+dl.slice(5):'设截止日');}
   if(task){const tags=L.tags(recordId),kids=L.tasks().filter(k=>k['父任务ID']===recordId);markup+=control('tags',tags.length?'标签('+tags.length+')':'标签');markup+=control('time',L.C.duration(L.time(recordId).doing));if(kids.length)markup+=control('subtasks','子任务 '+kids.filter(k=>k['任务状态']==='完成').length+'/'+kids.length);else markup+=control('add-subtask','+子任务');}
   if(task&&when<=today)markup+=L.C.progressDays(task).includes(when)?control('edit-progress','编辑推进'):control('worked','推进了');
   const next=task&&L.stepFor(task);
   markup+=control('step',next?'下一步 · '+E(next.text.slice(0,18)):'写下一步');
   markup+=control('follow',review?'调整提醒':'等回复 / 提醒我');
   if(task)markup+=control('done','完成')+control('end','结束未完成');
  }
  if(actions.dataset.markup!==markup){actions.innerHTML=markup;actions.dataset.markup=markup;}
  const errorText=descriptionError?descriptionError+'。画布保留上次有效内容。':'';
  if(error.textContent!==errorText)error.textContent=errorText;
  error.hidden=!errorText;
 }
 async function taskPlanAction(action){
  const C=L.C,today=C.localDay(),task=L.find(recordId);
  const setDate=async date=>{
   if(task){
    const saved=await L.assignTaskDay(recordId,date,{replaceLegacy:true});
    if(saved)paintTaskPlanActions();
    return saved;
   }
   assignDate=date;syncContent(false);paintTaskPlanActions();return true;
  };
  if(action==='unassigned')return setDate('');
  if(action==='today')return setDate(today);
  if(action==='date'){
   const date=(task?(L.taskAssignedDate?.(task)||L.C.assignedDay(task,today)):assignDate)||today;
   L.dialog({title:'分配到具体日期',body:'<label class="form-label">分配日期<input class="input" type="date" min="'+today+'" value="'+E(date)+'" data-task-date></label>',footer:'<button class="button primary" data-save-task-date>分配</button>',onMount:d=>{
    d.on('[data-save-task-date]','click',e=>L.run(async()=>{
     const value=d.q('[data-task-date]').value;
     if(!C.validDate(value)||value<C.localDay())return d.error('请选择今天或之后的日期');
     if(await setDate(value))await d.close();
    },e.currentTarget));
   }});return;
  }
  if(action==='deadline'){
   const dl=C.day(task?.['最后期限']);
   L.dialog({title:'设置截止日',body:'<label class="form-label">最后期限<input class="input" type="date" value="'+E(dl)+'" data-task-deadline></label>',footer:(dl?'<button class="button" data-clear-deadline>清除</button>':'')+'<button class="button primary" data-save-deadline>保存</button>',onMount:d=>{
    const apply=async value=>{if(value&&!C.validDate(value))return d.error('请选择有效日期');await L.store.patch('tasks',recordId,{'最后期限':{date:value||null}},task);await d.close();paintTaskPlanActions();L.toast(value?'截止日已设为 '+value:'已清除截止日');};
    d.on('[data-save-deadline]','click',e=>L.run(()=>apply(d.q('[data-task-deadline]').value),e.currentTarget));
    d.on('[data-clear-deadline]','click',e=>L.run(()=>apply(''),e.currentTarget));
   }});return;
  }
  if(action==='tags')return L.openTags(recordId);
  if(action==='time')return L.openTimeDetail(recordId);
  if(action==='add-subtask')return L.newTaskDialog({parent:recordId});
  if(action==='subtasks'){
   const kids=L.sort(L.tasks().filter(k=>k['父任务ID']===recordId));
   L.dialog({title:'子任务 ('+kids.filter(k=>k['任务状态']==='完成').length+'/'+kids.length+')',body:'<div class="form-stack">'+(kids.map(k=>'<div class="subtask-row"><button class="subtask-check '+(k['任务状态']==='完成'?'done':'')+'" data-sub-toggle="'+E(C.id(k))+'" aria-label="切换子任务状态">'+(k['任务状态']==='完成'?'✓':'')+'</button><button class="sub-title '+(k['任务状态']==='完成'?'done':'')+'" data-sub-open="'+E(C.id(k))+'">'+E(k['任务标题'])+'</button></div>').join('')||'<p class="hint">暂无子任务</p>')+'</div>',footer:'<button class="button primary" data-sub-add>'+icon('plus',14)+'添加子任务</button>',onMount:d=>{
    d.on('[data-sub-add]','click',async()=>{await d.close();L.newTaskDialog({parent:recordId});});
    d.element.addEventListener('click',e=>{
     const tog=e.target.closest('[data-sub-toggle]'),op=e.target.closest('[data-sub-open]');
     if(tog){const k=L.find(tog.dataset.subToggle);if(k)L.run(async()=>{await L.changeStatus(C.id(k),k['任务状态']==='完成'?C.STATUS[0]:'完成');await d.close();taskPlanAction('subtasks');},tog);}
     else if(op){d.close();L.openTask(op.dataset.subOpen);}
    });
   }});return;
  }
  if(action==='step'||action==='follow'){
   finishEdit();await saveNow();if(!recordId)return;
   if(action==='step')return L.openNextStep(recordId);
   return L.openFollowUp(recordId,true,doc.nodes.flatMap(node=>node.people||[]));
  }
  if(action==='edit-progress')return L.openProgress(recordId,options.dayContext?.date||today);
  if(action==='end'){
   if(await L.confirm('结束未完成','将保留已有推进记录和安排历史，不计入完成。','确认结束'))await L.changeStatus(recordId,C.STATUS[4]);
   return;
  }
  if(action==='completion-date')return L.openCompletionDay(recordId);
  if(action==='reopen')return L.changeStatus(recordId,C.STATUS[0]);
  if(action==='worked'){
   const when=options.dayContext?.date||today;
   await L.recordProgress(recordId,when);return;
  }
  if(action==='done')await L.changeStatus(recordId,'完成',{completedDate:options.dayContext?.date<=today?options.dayContext.date:today});
 }
 const categoryTabs=['待办','灵感','记录','引用'];
 const choiceTabs=(field,label,choices)=>'<div class="task-plan-choice"><span>'+label+'</span><div class="segmented" role="group" aria-label="'+label+'">'+choices.map(([value,text])=>'<button type="button" data-plan-choice="'+field+'" data-choice-value="'+value+'" aria-pressed="false">'+text+'</button>').join('')+'</div></div>';
 const planStart=taskEditor?(options.allowCategory?'<div class="task-plan-category">'+choiceTabs('category','分类',categoryTabs.map(value=>[value,value]))+'</div>':'')+'<div class="task-plan-actions"><strong data-task-plan-status></strong><div data-task-plan-controls></div><div class="task-plan-fields">'+choiceTabs('priority','优先级',L.taskPriorities.map(value=>[value,value]))+(L.store.schemaHasTaskField('任务归属')?choiceTabs('area','归属',L.taskAreas.map(value=>[value,value])):'')+(L.store.schemaHasTaskField('任务分配方式')?choiceTabs('mode','任务属性',[['single','一次性'],['ongoing','持续多天']]):'')+'</div></div><nav class="task-plan-nav" aria-label="编辑方式"><button type="button" data-task-pane="description" aria-pressed="true">描述</button><button type="button" data-task-pane="canvas" aria-pressed="false">画布</button></nav><div class="task-plan-workbench"><section class="task-plan-paper" aria-label="任务描述"><div class="task-plan-paper-heading"><label for="taskPlanDescription">任务描述</label><details><summary>格式</summary><p>首行写标题。用「1. 步骤」或「- 判断：是否通过？」建图。缩进后可写「- 如果通过：提交」「- 相关方：小林」或「- 时间点：周四」。</p></details></div><textarea id="taskPlanDescription" data-task-description maxlength="240000" aria-describedby="taskPlanDescriptionError" placeholder="第一行写任务标题，其余可以自由写。"></textarea><p id="taskPlanDescriptionError" data-task-description-error role="status" hidden></p></section><section class="task-plan-canvas" aria-label="任务画布">':'';
 const addMenu='<details class="diagram-export diagram-node-menu"><summary aria-label="添加节点" title="添加节点">'+icon('plus')+'<span>添加</span></summary><div class="diagram-export-menu">'+
  button('child','分支','mind')+button('sibling','同级','subtask')+
  D.NODE_KINDS.map(kind=>button('node-'+kind,D.NODE_LABELS[kind],nodeIcons[kind])).join('')+'</div></details>';
 const moreMenu='<details class="diagram-export"><summary aria-label="更多画布工具" title="更多画布工具">'+icon('dots')+'<span>更多</span></summary><div class="diagram-export-menu">'+
  button('layout-mindmap','横向导图','mind')+button('layout-flowchart','纵向流程','flow')+
  button('import-outline','从文字大纲生成','edit')+button('copy-outline','复制文字大纲','copy')+
  button('svg','SVG 矢量图','image')+button('png','PNG 图片','image')+button('json','可编辑 JSON','download')+button('help','操作帮助','help')+'</div></details>';
 const toolbar='<div class="diagram-toolbar"><div class="diagram-tool-group">'+
  '<button class="diagram-button" data-diagram-tool="select" aria-label="选择和框选" title="选择 / 拖空白框选" aria-pressed="true">'+icon('pointer')+'<span>选择</span></button>'+
  '<button class="diagram-button" data-diagram-tool="pan" aria-label="平移画布" title="拖动画布视角" aria-pressed="false">'+icon('hand')+'<span>平移</span></button>'+
  '<button class="diagram-button" data-diagram-tool="connect" aria-label="连接两个节点" title="连接两个节点" aria-pressed="false">'+icon('connect')+'<span>连线</span></button></div>'+
  '<div class="diagram-tool-group">'+button('child','+分支','mind')+addMenu+button('layout','自动布局','arrange')+'</div>'+
  '<div class="diagram-tool-group diagram-toolbar-end">'+button('undo','撤销','undo')+button('redo','重做','redo')+button('tasks','任务','check','aria-pressed="false"')+moreMenu+'</div></div>';
 const dropMenu='<div class="diagram-drop" data-diagram-drop data-diagram-ui hidden><strong>连接到</strong><div>'+[['note','步骤'],['topic','主题'],['decision','判断'],['end','里程碑'],['task','引用待办'],['cancel','取消']].map(([kind,label])=>'<button type="button" class="button" data-drop-kind="'+kind+'">'+icon(nodeIcons[kind]||'x',18)+label+'</button>').join('')+'</div></div>';
 const library='<aside class="diagram-task-library" aria-label="任务面板" hidden><header><strong data-diagram-library-title>任务</strong>'+button('close-tasks','收起任务面板','x')+'</header><input type="search" class="input" data-diagram-task-search aria-label="搜索任务" placeholder="搜索任务"><div class="diagram-task-list" data-diagram-task-list></div><footer><span data-diagram-library-count></span>'+button('node-task','新建任务','plus')+'</footer></aside>';
 dialog=L.dialog({title:taskEditor?(recordId?'编辑任务':'新建任务'):'画布',wide:true,body:'<div class="diagram-draft" data-diagram-draft></div><div data-canvas-schedule-conflict hidden></div>'+planStart+toolbar+'<div class="diagram-workspace">'+library+'<div class="diagram-stage" tabindex="0" role="application" aria-label="画布，双击节点或连线编辑，拖空白框选"><div class="diagram-world"><svg class="diagram-wires" width="1" height="1" aria-hidden="true"></svg><div class="diagram-nodes"></div><div class="diagram-edge-handles" hidden><button type="button" data-edge-endpoint="from" tabindex="-1" aria-label="拖动连线起点" title="拖动连线起点"></button><button type="button" data-edge-endpoint="to" tabindex="-1" aria-label="拖动连线终点" title="拖动连线终点"></button></div><div class="diagram-editors"></div></div><div class="diagram-marquee" hidden></div><div class="diagram-empty" data-diagram-empty data-diagram-ui hidden>'+button('add','添加第一个节点','plus')+'</div><div class="diagram-properties" data-diagram-properties data-diagram-ui hidden></div>'+dropMenu+'<div class="diagram-map" data-canvas-map data-diagram-ui hidden><svg preserveAspectRatio="none" aria-label="画布缩略图"></svg></div><div class="diagram-zoom-controls" data-diagram-ui>'+button('zoom-out','缩小','minus')+'<button class="diagram-zoom-value" data-diagram-action="fit" data-diagram-zoom title="适合画布">100%</button>'+button('zoom-in','放大','plus')+button('fit','适合画布','fit')+button('map','缩略图','mind','aria-expanded="false"')+'</div><div class="diagram-stage-footer" data-diagram-ui><span data-diagram-count></span></div></div></div>'+(taskEditor?'</section></div>':''),
  onClose:async()=>{if(taskEditor&&!recordId&&!creationFlight&&!creationSubmitted){
   await attachmentBuffer?.whenReady();
   finishEdit();const nonempty=!!P.titleOf(doc.description,'')||doc.nodes.length>1;
   if(nonempty||doc.description.trim()!=='#'){
    syncContent(false);
    if(creation?.flushLocal()===false){L.toast('无法保留本机草稿，请先保存任务',null,true);return false;}
   }else creation?.acknowledge(creation.values);
   cleanup();return true;
  }if(creationFlight&&dialog.q('[data-canvas-schedule-conflict]:not([hidden])')){schedulePrompt.cancel();return false;}if(creatingTasks.size){L.toast('任务正在添加，完成后即可关闭。');return false;}finishEdit();if(gesture)endGesture({},true);if(taskCanvas&&!recordId&&!creationFlight&&!creationSubmitted&&!options.taskInput?.title&&!options.submission&&sameContent(initialContent,doc)&&!options.resuming){creation.acknowledge(creation.values);cleanup();return true;}try{await saveNow();cleanup();return true;}catch(error){syncContent(false);if((session?.flushLocal()??creation?.flushLocal())===false){L.toast('尚未保存，浏览器也无法保留草稿，请先导出 JSON。',null,true);return false;}const close=await L.confirm('图示尚未保存',error.message+'。保留本机草稿并关闭？','保留草稿并关闭');if(close)cleanup();return close;}},
  onMount:d=>{
   dialog=d;d.element.classList.add('diagram-backdrop');d.root.classList.add('diagram-dialog');d.root.setAttribute('aria-label','思维导图与流程图编辑器');
   const heading=d.q('.dialog-header h2');heading.innerHTML=icon('layers',20)+'<input data-diagram-title aria-label="'+(taskEditor?'任务标题':'图示标题')+'" maxlength="'+(taskEditor?300:150)+'" value="'+E(doc.title)+'">';
   const meta=document.createElement('div');meta.className='diagram-header-meta';meta.innerHTML='<select data-diagram-category aria-label="记录分类">'+['待办','灵感','记录','引用'].map(value=>'<option '+(value===category?'selected':'')+'>'+value+'</option>').join('')+'</select><button data-diagram-save-state data-diagram-action="save" class="diagram-save-state" aria-live="polite">自动保存</button>';heading.after(meta);
   if(taskCanvas){meta.querySelector('[data-diagram-category]').hidden=true;if(!taskEditor)meta.insertAdjacentHTML('afterbegin',button('owner-task','待办详情','external'));}
   if(taskEditor){
    if(recordId)meta.insertAdjacentHTML('beforeend','<button class="icon-button task-plan-delete" data-task-plan-delete aria-label="删除任务" title="删除任务">'+icon('trash',16)+'</button>');
    if(recordId)d.on('[data-task-plan-delete]','click',e=>L.run(async()=>{
     if(locked)return;
     finishEdit();await saveNow();
     if(await L.deleteTask(recordId))await d.close();
    },e.currentTarget));
    d.element.classList.add('task-plan-backdrop');d.root.classList.add('task-plan-dialog');
    d.root.setAttribute('aria-label','任务编辑器');heading.querySelector('input').setAttribute('aria-label','任务标题');
    heading.querySelector('input').placeholder='任务标题';
    if(!recordId&&doc.description==='# ')heading.querySelector('input').value='';
    if(options.dayContext){d.q('.modal-close').setAttribute('aria-label','返回当天');d.q('.modal-close').title='返回当天';}
    descriptionInput=d.q('[data-task-description]');
    descriptionInput.value=doc.description==='# '?'':doc.description;
    attachmentBuffer=L.bindTextAttachments(d,d.q('.task-plan-paper-heading'),descriptionInput,
     ()=>({type:'task-draft',id:recordId||options.taskInput?.parent||'root'}),readDescription,()=>paintSave());
    const initialPane=jumpNode?'canvas':'description';
    d.q('.task-plan-workbench').dataset.planPane=initialPane;
    d.qa('[data-task-pane]').forEach(button=>button.setAttribute('aria-pressed',String(button.dataset.taskPane===initialPane)));
    paintTaskPlanActions();
    descriptionInput.addEventListener('focus',()=>{descriptionBase=copy(doc);});
    descriptionInput.addEventListener('input',e=>{if(!e.isComposing)readDescription();});
    descriptionInput.addEventListener('compositionend',readDescription);
    descriptionInput.addEventListener('blur',()=>{if(descriptionBase)remember(descriptionBase);descriptionBase=null;});
    d.q('.task-plan-nav').addEventListener('click',e=>{
     const pane=e.target.closest('[data-task-pane]')?.dataset.taskPane;
     if(!pane)return;
     finishEdit();d.q('.task-plan-workbench').dataset.planPane=pane;
     d.qa('[data-task-pane]').forEach(button=>button.setAttribute('aria-pressed',String(button.dataset.taskPane===pane)));
     if(pane==='canvas')requestAnimationFrame(()=>{if(!canvasShown&&stage.clientWidth){fit();canvasShown=true;}});
    });
    d.q('.task-plan-actions').addEventListener('click',e=>{const button=e.target.closest('[data-task-plan-action]');if(button)L.run(()=>taskPlanAction(button.dataset.taskPlanAction),button);});
    d.element.addEventListener('click',e=>{
     const button=e.target.closest('[data-plan-choice]');
     if(!button||locked||creationFlight||creationSubmitted&&!recordId||button.getAttribute('aria-pressed')==='true')return;
     const {planChoice:field,choiceValue:value}=button.dataset,task=L.find(recordId);
     if(!task){
      if(field==='category')category=value;
      if(field==='priority')priority=value;
      if(field==='area')area=value;
      if(field==='mode')dayMode=value;
      syncContent(false);paintTaskPlanActions();return;
     }
     if(field==='category')return;
     L.run(async()=>{
      if(field==='mode')await L.setTaskDayMode(recordId,value);
      if(field==='priority')await L.store.patch('tasks',recordId,{'优先级':{select:value}},task);
      if(field==='area'){if(L.taskAreas.includes(value))L.save?.('lastTaskArea',value);await L.store.patch('tasks',recordId,{'任务归属':{text:value}},task);}
      paintTaskPlanActions();
     },button);
    });
   }
   stage=d.q('.diagram-stage');world=d.q('.diagram-world');wires=d.q('.diagram-wires');nodeLayer=d.q('.diagram-nodes');editorLayer=d.q('.diagram-editors');
   if(row)attachSession(row);else creation=L.creationDraft(draftKey,{body:D.encode(doc),category,submission:creationSubmitted,taskInput:options.taskInput});
   if(taskCanvas)schedulePrompt=L.createSchedulePrompt(d,'[data-canvas-schedule-conflict]');
   unregister=L.registerDraftSource({flushLocal(){syncContent(false);return session?session.flushLocal():creation?.flushLocal()!==false;},isDirty:()=>!!creationFlight||!!creation?.dirty||!!session?.dirty});
   renderScene();unsubscribe=L.store.subscribe(()=>{refreshTasks();if(taskEditor)paintTaskPlanActions();});requestAnimationFrame(()=>{
    if(stage.clientWidth){
      if(jumpNode){
       stage.focus({preventScroll:true});
       const {x,y,width,height}=jumpNode,view=doc.view;
       const w=stage.clientWidth,h=Math.max(90,stage.clientHeight-106);
       const visible=view.zoom>=.8&&x*view.zoom+view.x>=10&&(x+width)*view.zoom+view.x<=w-10&&y*view.zoom+view.y>=10&&(y+height)*view.zoom+view.y<=h-10;
       if(!visible){
        view.zoom=Math.min(1.15,(w-24)/width,h/height);
        view.x=w/2-(x+width/2)*view.zoom;view.y=h/2-(y+height/2)*view.zoom;paintView();
       }
      }else if(!row||doc.view.x===0&&doc.view.y===0&&doc.view.zoom===1)fit();
      if(!taskEditor){stage.focus({preventScroll:true});if(!note&&!row)syncContent();}
      canvasShown=true;
     }
   });
   resizeObserver=new ResizeObserver(()=>{miniBounds=null;if(editing){const node=doc.nodes.find(n=>n.id===editing.id),r=stage.getBoundingClientRect();doc.view.x=r.width/2-(node.x+node.width/2)*doc.view.zoom;doc.view.y=Math.max(55,(r.height-100)/2)-(node.y+node.height/2)*doc.view.zoom;}paintView();});resizeObserver.observe(stage);
   const map=d.q('[data-canvas-map] svg');let mapPointer=null,mapOffset={x:0,y:0};
   function moveMap(e){
    const rect=map.getBoundingClientRect(),zoom=doc.view.zoom;
    const x=miniBounds.x+(e.clientX-rect.left)*miniBounds.width/rect.width;
    const y=miniBounds.y+(e.clientY-rect.top)*miniBounds.height/rect.height;
    doc.view.x=stage.clientWidth/2-x*zoom+mapOffset.x;doc.view.y=stage.clientHeight/2-y*zoom+mapOffset.y;paintView();
   }
   map.addEventListener('pointerdown',e=>{
    if(e.button!==0||mapPointer!==null)return;
    mapOffset={x:0,y:0};
    if(e.target.classList.contains('diagram-map-viewport')){
     const rect=map.getBoundingClientRect(),zoom=doc.view.zoom;
     mapOffset.x=doc.view.x-stage.clientWidth/2+(miniBounds.x+(e.clientX-rect.left)*miniBounds.width/rect.width)*zoom;
     mapOffset.y=doc.view.y-stage.clientHeight/2+(miniBounds.y+(e.clientY-rect.top)*miniBounds.height/rect.height)*zoom;
    }
    mapPointer=e.pointerId;map.setPointerCapture(e.pointerId);moveMap(e);e.preventDefault();
   });
   map.addEventListener('pointermove',e=>{if(e.pointerId===mapPointer)moveMap(e);});
   map.addEventListener('lostpointercapture',e=>{if(e.pointerId===mapPointer){mapPointer=null;syncContent();}});
   stage.addEventListener('pointerdown',onPointerDown);stage.addEventListener('pointermove',onPointerMove);stage.addEventListener('pointerup',e=>{pointers.delete(e.pointerId);endGesture(e);});stage.addEventListener('pointercancel',e=>{pointers.delete(e.pointerId);endGesture(e,true);});
   stage.addEventListener('lostpointercapture',e=>{if(pointers.has(e.pointerId)){pointers.delete(e.pointerId);endGesture(e,true);}});
   stage.addEventListener('wheel',e=>{if(e.target.closest('[data-diagram-ui],textarea'))return;e.preventDefault();finishEdit();if(e.ctrlKey||e.metaKey){zoomAt(doc.view.zoom*Math.exp(-e.deltaY*.002),e.clientX,e.clientY);}else{doc.view.x-=e.deltaX;doc.view.y-=e.deltaY;paintView();}clearTimeout(timer);timer=setTimeout(()=>syncContent(),250);},{passive:false});
   stage.addEventListener('dblclick',e=>{
    const target=document.elementFromPoint(e.clientX,e.clientY);
    if(locked||!target||target.closest('[data-diagram-ui],textarea,input,[data-port],[data-edge-endpoint]'))return;
    const node=target.closest('[data-node-id]'),edge=target.closest('[data-edge-id]');
    if(node)beginEdit(node.dataset.nodeId);
    else if(edge)beginEdgeEdit(edge.dataset.edgeId);
    else add('node',point(e.clientX,e.clientY));
   });
   stage.addEventListener('contextmenu',e=>{if(!e.target.matches('input,textarea')&&!e.target.isContentEditable)e.preventDefault();});
   d.q('.diagram-task-library').addEventListener('pointerdown',onTaskDrag);d.element.addEventListener('pointermove',onTaskDrag);d.element.addEventListener('pointerup',onTaskDrag);d.element.addEventListener('pointercancel',onTaskDrag);
   d.on('[data-diagram-task-search]','input',e=>{taskSearch=e.target.value;paintTaskLibrary();});
   d.element.addEventListener('keydown',onKey);d.element.addEventListener('keyup',e=>{if(e.key===' '){space=false;stage.classList.toggle('panning',tool==='pan');}});window.addEventListener('blur',onWindowBlur);
   d.element.addEventListener('pointerdown',e=>{
    for(const menu of d.qa('.diagram-export[open],.diagram-more[open]'))if(!menu.contains(e.target))menu.open=false;
   },true);
   const dropPicker=d.q('[data-diagram-drop]');
   function handleDropChoice(e){
    const drop=e.target.closest('[data-drop-kind]');
    if(!drop||!pendingDrop||dropPicker.hidden)return;
    if(drop.dataset.dropKind==='cancel'){dismissDrop();stage.focus({preventScroll:true});}
    else chooseDrop(drop.dataset.dropKind);
   }
   // Consume the compatibility click before removing a tapped button. Otherwise
   // mobile browsers can dispatch it to the action bar underneath the picker.
   dropPicker.addEventListener('touchend',e=>{
    if(!e.cancelable||e.touches.length||!e.target.closest('[data-drop-kind]'))return;
    e.preventDefault();
    const finger=e.changedTouches[0],hit=document.elementFromPoint(finger.clientX,finger.clientY);
    if(hit?.closest('[data-drop-kind]')===e.target.closest('[data-drop-kind]'))handleDropChoice(e);
   },{passive:false});
   dropPicker.addEventListener('click',handleDropChoice);
   d.element.addEventListener('click',e=>{
    const action=e.target.closest('[data-diagram-action]'),toolButton=e.target.closest('[data-diagram-tool]'),color=e.target.closest('[data-diagram-color]'),collapse=e.target.closest('[data-collapse]'),draft=e.target.closest('[data-local]'),libraryTask=e.target.closest('[data-library-task]'),taskToggle=e.target.closest('[data-task-toggle]');
    if(action){act(action.dataset.diagramAction);const menu=action.closest('details');if(menu)menu.open=false;}
    else if(libraryTask&&!locked){if(!suppressTaskClick)putTask(libraryTask.dataset.libraryTask);}
    else if(taskToggle&&!locked){const node=doc.nodes.find(n=>n.id===taskToggle.dataset.taskToggle),task=tasks.resolve(node);if(!task.missing)Promise.resolve().then(()=>tasks.setStatus(task.id,task.status==='完成'?L.C.STATUS[0]:'完成')).catch(L.handleError).finally(refreshTasks);}
    else if(toolButton)setTool(toolButton.dataset.diagramTool);
    else if(e.target.closest('[data-diagram-shape]')){const shape=e.target.closest('[data-diagram-shape]').dataset.diagramShape;perform(()=>{const node=currentNode();node.shape=shape;if(shape==='diamond')node.height=Math.max(100,node.height);});}
    else if(color)perform(()=>{for(const node of doc.nodes.filter(n=>selection.has(n.id)))node.color=color.dataset.diagramColor;});
    else if(collapse)perform(()=>{const node=doc.nodes.find(n=>n.id===collapse.dataset.collapse);node.collapsed=!node.collapsed;});
    else if(draft&&session){try{if(draft.dataset.local==='restore'){const restored={...session.values,...session.draft.fields},next=D.decode(restored[bodyField]);if(!next)throw Error('草稿不是有效的图示，已保留原草稿，可先导出核对。');session.restore();doc=next;if(!taskCanvas)category=session.values['便签分类'];}else if(draft.dataset.local==='discard'){session.discard();doc=D.decode(session.values[bodyField]);}else{session.export();return;}selection=new Set([...selection].filter(id=>D.visible(doc).nodes.some(n=>n.id===id)));selectedEdge='';linkStart=null;tool='select';locked=false;stage.removeAttribute('aria-disabled');d.q('[data-diagram-title]').readOnly=false;d.q('[data-diagram-title]').value=doc.title;d.q('[data-diagram-category]').value=category;d.q('[data-diagram-draft]').innerHTML='';renderScene();if(taskEditor){descriptionInput.readOnly=false;descriptionInput.value=doc.description??P.write(doc);readDescription();}}catch(error){L.toast(error.message,null,true);}}
   });
   d.element.addEventListener('change',e=>{
    if(locked)return;const value=e.target.value;
    if(e.target.matches('[data-diagram-node-kind]')){if(value==='task')makeTask();else perform(()=>{const node=currentNode();if(node.kind==='task')tasks.unlink(node);node.kind=value;node.shape=value==='decision'?'diamond':['start','end'].includes(value)?'ellipse':value==='note'?'rect':'rounded';if(value==='decision')node.height=Math.max(100,node.height);if(value==='group'){node.width=Math.max(320,node.width);node.height=Math.max(160,node.height);}});}
    else if(e.target.matches('[data-diagram-task-status]')){const taskId=currentNode().taskId;Promise.resolve().then(()=>tasks.setStatus(taskId,value)).catch(L.handleError).finally(()=>{refreshTasks();const selected=currentNode(),control=d.q('[data-diagram-task-status]');if(control&&selected?.kind==='task')control.value=tasks.resolve(selected).status;});}
    else if(e.target.matches('[data-diagram-edge-style]'))perform(()=>{currentEdge()[e.target.dataset.diagramEdgeStyle]=value;});
    else if(e.target.matches('[data-diagram-category]')){category=value;syncContent();}
   });
   d.on('[data-diagram-title]','focus',()=>{titleBefore=copy(doc);});
   d.on('[data-diagram-title]','input',e=>{if(locked)return;doc.title=e.target.value.trim()||(taskCanvas?'未命名任务':'未命名图示');
    if(taskCanvas&&doc.nodes[0]){const node=doc.nodes[0];node.text=doc.title;const lbl=nodeElements.get(node.id)?.querySelector('.diagram-node-label');if(lbl)lbl.textContent=doc.title;
     if(taskEditor&&descriptionError){descriptionInput.value=descriptionInput.value.replace(/^[^\n]*/,'# '+doc.title);doc.description=descriptionInput.value;}}
    syncContent();
   });
   d.on('[data-diagram-title]','blur',e=>{if(titleBefore)remember(titleBefore);titleBefore=null;e.target.value=doc.title;});
   d.element.addEventListener('focusin',e=>{if(e.target.matches('[data-diagram-edge-label]'))labelBefore=copy(doc);});
   d.element.addEventListener('input',e=>{if(e.target.matches('[data-diagram-edge-label]')&&!locked){const edge=currentEdge();edge.label=e.target.value;paintEdges();syncContent();}});
   d.element.addEventListener('focusout',e=>{if(e.target.matches('[data-diagram-edge-label]')&&labelBefore){remember(labelBefore);labelBefore=null;dialog.q('[data-diagram-action="undo"]').disabled=!undo.length;}});
  }
 });
 L.diagramController={element:dialog.element,get document(){return copy(doc);},get recordId(){return recordId;},save:saveNow,close:()=>dialog.close()};return dialog;
};
})();
