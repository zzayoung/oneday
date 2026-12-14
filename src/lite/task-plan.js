(function(root,factory){
 if(typeof module==='object'&&module.exports)module.exports=factory(require('./diagram-core.js'));
 else root.OneDayTaskPlan=factory(root.OneDayDiagramCore);
})(typeof window!=='undefined'?window:this,function(D){
'use strict';
const labels={topic:'想法',note:'步骤',task:'任务引用',decision:'判断',start:'起点',end:'里程碑',group:'分组'};
const kinds=Object.fromEntries(Object.entries(labels).map(([kind,label])=>[label,kind]));
const edgeKinds=Object.fromEntries(Object.entries(D.EDGE_LABELS).map(([kind,label])=>[label,kind]));
const outlineHeading='# ';
const first=value=>value.split('\n')[0];
const titleOf=(value,fallback='未命名任务')=>(first(value).replace(/^#\s+/,'').trim()||fallback).slice(0,300);
const copy=value=>JSON.parse(JSON.stringify(value));
const nameOf=node=>first(node.text).trim()||'空白节点';

function write(doc,prose=''){
 const [root,...nodes]=doc.nodes,head='# '+doc.title;
 const names=new Map([[root.id,'任务标题']]),used=new Set(['任务标题']);
 for(const node of nodes){
  const name=nameOf(node);let ref=name,suffix=2;
  while(used.has(ref))ref=name+'〔'+suffix+++'〕';
  used.add(ref);names.set(node.id,ref);
 }
 const lines=[head];
 if(prose.trim())lines.push('',prose.trim());
 for(const node of doc.nodes){
  if(node!==root){
   const summary=Object.hasOwn(doc.summaries||{},node.id);
   lines.push('','- '+(summary?'归纳':labels[node.kind])+'：'+names.get(node.id));
   for(const line of node.text.split('\n').slice(1))lines.push('  > '+line);
  }
  if(node.people?.length)lines.push('  - 相关方：'+node.people.join('、'));
  if(node.when||node.whenText)lines.push('  - 时间点：'+(node.when?.replace('T',' ')||node.whenText));
  for(const edge of doc.edges.filter(edge=>edge.from===node.id)){
   lines.push('  - 接到'+(edge.kind==='flow'?'':'【'+D.EDGE_LABELS[edge.kind]+'】')+'：'+names.get(edge.to)+(edge.label?' ｜ '+edge.label.replace(/\n/g,' '):''));
  }
  for(const member of doc.summaries?.[node.id]||[])lines.push('  - 汇总：'+names.get(member));
 }
 return lines.join('\n');
}

function read(source,base,{findTask}={}){
 const lines=source.replace(/\r\n/g,'\n').split('\n'),root={name:'任务标题',text:titleOf(lines.shift()||''),kind:'topic',indent:-1,line:1},items=[root],prose=[],relations=[],stack=[root];
 let current=root,previousStep=null;
 for(let i=0;i<lines.length;i++){
  const line=lines[i],lineNo=i+2;
  const fail=message=>{throw Error('第 '+lineNo+' 行：'+message);};
  if(!line.trim()){prose.push('');continue;}
  const detail=line.match(/^\s+>\s?(.*)$/);
  if(detail&&current!==root){current.text+='\n'+detail[1];continue;}
  const attr=line.match(/^\s*-\s*(相关方|时间点|汇总|接到(?:【[^】]+】)?)\s*[：:]\s*(.*)$/);
  if(attr){
   const [,label,value]=attr;
   if(!value.trim())fail('请补上'+label+'内容');
   if(label==='相关方')current.people=[...new Set(value.split(/[、，,]/).map(name=>name.trim()).filter(Boolean))];
   else if(label==='时间点'){
    const clock=value.trim().replace(' ','T');
    if(/^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2})?$/.test(clock))current.when=clock;
    else current.whenText=value.trim();
   }else if(label==='汇总')(current.members??=[]).push({value,lineNo});
   else{
    const kind=label==='接到'?'flow':edgeKinds[label.slice(3,-1)];
    if(!kind)fail('请选择分支、流程、条件、关联或回路');
    relations.push({from:current,value,kind,lineNo});
   }
   continue;
  }
  const numbered=line.match(/^(\s*)\d+\.\s+(.+)$/);
  const tagged=line.match(/^(\s*)-\s*(想法|步骤|任务引用|判断|起点|里程碑|分组|归纳|如果[^：:]+|否则)\s*[：:]\s*(.*)$/);
  if(!numbered&&!tagged){prose.push(line);continue;}
  const indent=(numbered||tagged)[1].replace(/\t/g,'  ').length;
  const kindLabel=tagged?.[2],body=(tagged?.[3]??numbered[2]).trim();
  if(!body)fail('请补上节点名称');
  const condition=kindLabel==='否则'||kindLabel?.startsWith('如果');
  const kind=kinds[kindLabel]||(condition||kindLabel==='归纳'?'note':undefined)||(/^(判断|里程碑|想法)[：:]/.test(body)?kinds[body.split(/[：:]/)[0]]:'note');
  const name=numbered&&/^(判断|里程碑|想法)[：:]/.test(body)?body.replace(/^[^：:]+[：:]\s*/,''):body;
  while(stack.length>1&&stack.at(-1).indent>=indent)stack.pop();
  const item={name,text:name,kind,indent,line:lineNo,summary:kindLabel==='归纳'};
  items.push(item);
  if(items.length>500)fail('每张画布最多 500 个节点');
  if(condition)relations.push({from:stack.at(-1),to:item,kind:'condition',label:kindLabel,lineNo});
  else if(numbered){
   const from=indent>0?stack.at(-1):previousStep||root;
   relations.push({from,to:item,kind:indent>0?'branch':'flow',lineNo});
   if(!indent)previousStep=item;
  }else if(indent>0)relations.push({from:stack.at(-1),to:item,kind:'branch',lineNo});
  current=item;stack.push(item);
 }
 const refs=new Map();
 for(const item of items){
  const named=refs.get(item.name)||[];named.push(item);refs.set(item.name,named);
 }
 function ref(name,lineNo){
  const named=refs.get(name.trim());
  if(named?.length===1)return named[0];
  throw Error('第 '+lineNo+' 行：'+(named?'有多个同名节点，请给目标加上区别':'画布里找不到「'+name+'」'));
 }
 const next={...copy(base),title:root.text,nodes:[],edges:[],summaries:{},description:source};
 const available=new Set(base.nodes.slice(1)),matches=new Map([[root,base.nodes[0]]]);
 for(const item of items.slice(1)){
  const match=[...available].find(node=>nameOf(node)===item.name)||[...available].find(node=>nameOf(node)===item.name.replace(/〔\d+〕$/,''));
  if(match){matches.set(item,match);available.delete(match);if(item.text===item.name&&item.name!==nameOf(match))item.text=nameOf(match);}
 }
 if(items.length===base.nodes.length){
  for(const [index,item] of items.entries()){
   const node=base.nodes[index];
   if(!matches.has(item)&&available.has(node)&&node.kind===item.kind){matches.set(item,node);available.delete(node);}
  }
 }
 for(const item of items){
  const previous=matches.get(item),taskId=item.kind==='task'?(previous?.taskId||findTask?.(item.name)):null;
  if(item.kind==='task'&&!taskId)throw Error('第 '+item.line+' 行：任务引用需要匹配一个已有任务');
  if(item.text.length>2000)throw Error('第 '+item.line+' 行：每个节点最多 2000 个字');
  if(previous){
   const node={...previous,text:item.text};
   if(item!==root&&node.kind!==item.kind){
    node.kind=item.kind;node.shape=item.kind==='decision'?'diamond':['start','end'].includes(item.kind)?'ellipse':item.kind==='note'?'rect':'rounded';
   }
   if(taskId)node.taskId=taskId;else delete node.taskId;
   next.nodes.push(node);item.node=node;
  }else{
   const parent=relations.find(relation=>relation.to===item)?.from?.node;
   const position=parent?{x:parent.x+parent.width+96,y:parent.y}:next.nodes.length?{x:Math.max(...next.nodes.map(node=>node.x+node.width))+104,y:0}:{};
   while(position.x!==undefined&&next.nodes.some(node=>position.x<node.x+node.width+20&&position.x+240>node.x&&position.y<node.y+node.height+20&&position.y+110>node.y))position.y+=130;
   item.node=D.addNode(next,{...position,nodeKind:item.kind,taskId,text:item.text,color:parent?.color||'gray'});
  }
  for(const key of ['people','when','whenText']){
   if(item[key]!==undefined)item.node[key]=item[key];else delete item.node[key];
  }
 }
 for(const {from,to,value,kind,label,lineNo} of relations){
  const [targetName,...rest]=value?.split(/\s+｜\s+/)||[];
  const target=to||(refs.has(value)?ref(value,lineNo):ref(targetName,lineNo));
  const previous=base.edges.find(edge=>edge.from===from.node.id&&edge.to===target.node.id&&edge.kind===kind);
  try{
   const edge=D.connect(next,from.node.id,target.node.id,{kind,label:label||(target.name===value?'':rest.join(' ｜ ')),fromPort:previous?.fromPort,toPort:previous?.toPort});
   if(previous){
    edge.id=previous.id;
    for(const key of Object.keys(D.LINE_OPTIONS))if(previous[key]!==undefined)edge[key]=previous[key];
   }
  }catch(error){throw Error('第 '+lineNo+' 行：'+error.message);}
 }
 for(const item of items){
  if(item.members?.length)next.summaries[item.node.id]=item.members.map(member=>ref(member.value,member.lineNo).node.id);
 }
 const graph=D.normalize(next);
 return {graph,prose:prose.join('\n').trim()};
}

function fromTask(title,body){
 if(D.isDiagram(body)){
  const doc=D.decode(body);
  if(!doc.nodes.length)D.addNode(doc,{text:title||doc.title});
  if(doc.nodes[0].kind==='task')doc.nodes.unshift({...D.addNode({nodes:[],edges:[]},{text:title||doc.title})});
  doc.title=(title||doc.title).slice(0,300);doc.nodes[0].text=doc.title;
  if(doc.description===undefined)doc.description=write(doc);
  return doc;
 }
 const titleText=titleOf(title||body||'', '新建任务'),doc={version:2,title:titleText,kind:'mindmap',nodes:[],edges:[],view:{x:0,y:0,zoom:1}};
 D.addNode(doc,{text:titleText});
 const raw=String(body||''),bodyLines=raw.split('\n');
 if(titleOf(bodyLines[0],'')===titleText)bodyLines.shift();
 const description=outlineHeading+titleText+(bodyLines.join('\n').trim()?'\n\n'+bodyLines.join('\n').trim():'');
 try{return read(description,doc).graph;}catch(_){doc.description=description;return doc;}
}

return {write,read,fromTask,titleOf};
});
