/* OneDay diagrams: a shared graph document for mind maps and flowcharts. */
(function(root,factory){if(typeof module==='object'&&module.exports)module.exports=factory();else root.OneDayDiagramCore=factory();})(typeof window!=='undefined'?window:this,function(){
'use strict';
const PREFIX='<!--oneday-diagram:2-->',LEGACY_PREFIX='<!--oneday-diagram:1-->';
const NODE_KINDS=['topic','note','task','decision','start','end','group'];
const EDGE_KINDS=['branch','flow','condition','relation','loop'];
const NODE_LABELS={topic:'主题',note:'笔记',task:'任务',decision:'判断',start:'开始',end:'结束',group:'分组'};
const EDGE_LABELS={branch:'分支',flow:'流程',condition:'条件',relation:'关联',loop:'回路'};
const palette={
 gray:{fill:'#f2f4f7',stroke:'#768291',text:'#27313d'},
 blue:{fill:'#eaf1ff',stroke:'#6583b8',text:'#24436f'},
 purple:{fill:'#f1ecfb',stroke:'#9780bc',text:'#503c73'},
 orange:{fill:'#fff0de',stroke:'#b9854b',text:'#70441e'},
 green:{fill:'#eaf3ed',stroke:'#74977e',text:'#355741'}
};
const LINE_OPTIONS={route:{elbow:'圆角折线',curve:'曲线',straight:'直线'},pattern:{solid:'实线',dash:'虚线'},arrow:{end:'单向箭头',none:'无箭头',both:'双向箭头'}};
const lineStyle=edge=>({route:edge.route||'elbow',pattern:edge.pattern||'solid',arrow:edge.arrow||'end'});
const shapes=['rounded','rect','diamond','ellipse'],ports=['auto','left','right','top','bottom'];
let sequence=0;
const uid=(prefix='n')=>prefix+'-'+Date.now().toString(36)+'-'+(++sequence).toString(36)+'-'+Math.random().toString(36).slice(2,8);
const isDiagram=body=>typeof body==='string'&&/^<!--oneday-diagram:\d+-->/.test(body);
const encode=doc=>PREFIX+'\n'+JSON.stringify(doc);

function normalize(raw){
 if(!raw||typeof raw!=='object'||Array.isArray(raw)||![1,2].includes(raw.version))throw Error('不是支持的 OneDay 画布文件（版本 1 / 2）');
 let bytes;try{bytes=new TextEncoder().encode(JSON.stringify(raw)).length;}catch(_){throw Error('画布数据无法序列化');}
 if(bytes>4*1024*1024)throw Error('画布数据超过 4 MiB，无法读取');
 if(!['mindmap','flowchart'].includes(raw.kind))throw Error('画布类型无效');
 if(!Array.isArray(raw.nodes)||raw.nodes.length>500||!Array.isArray(raw.edges)||raw.edges.length>1500)throw Error('每张画布最多 500 个节点、1500 条连线');
 function text(value,max,label){if(typeof value!=='string'||value.length>max||/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(value))throw Error(label+'无效或过长');return value;}
 function number(value,min,max,label){if(typeof value!=='number'||!Number.isFinite(value)||value<min||value>max)throw Error(label+'超出范围');return value;}
 function identifier(value){if(typeof value!=='string'||!value.length||value.length>120||/[\s\u0000-\u001f]/.test(value))throw Error('节点或连线 ID 无效');return value;}
 const title=text(raw.title,300,'画布标题').trim()||'未命名画布',ids=new Set(),edgeIds=new Set(),pairs=new Set(),parents=new Map();
 const nodes=raw.nodes.map(n=>{
  if(!n||typeof n!=='object'||Array.isArray(n))throw Error('存在无效节点');
  const id=identifier(n.id);if(ids.has(id))throw Error('节点 ID 重复');ids.add(id);
  if(!shapes.includes(n.shape)||!Object.hasOwn(palette,n.color))throw Error('节点形状或颜色无效');
  if(n.collapsed!==undefined&&typeof n.collapsed!=='boolean')throw Error('节点折叠状态无效');
  const content=text(n.text,2000,'节点文字');
  const kind=raw.version===1?(n.shape==='diamond'?'decision':n.shape==='ellipse'?(/^(结束|完成|end|stop)$/i.test(content.trim())?'end':'start'):raw.kind==='mindmap'?'topic':'note'):n.kind;
  if(!NODE_KINDS.includes(kind))throw Error('节点类型无效');
  if(raw.version===2&&kind!=='task'&&n.taskId!=null)throw Error('只有任务节点可以引用任务');
  const node={id,kind,text:content,x:number(n.x,-1000000,1000000,'节点横坐标'),y:number(n.y,-1000000,1000000,'节点纵坐标'),width:number(n.width,40,1600,'节点宽度'),height:number(n.height,32,1600,'节点高度'),shape:n.shape,color:n.color,collapsed:n.collapsed??false};
  if(n.insertedOnEdge!==undefined){
   if(!Array.isArray(n.insertedOnEdge)||n.insertedOnEdge.length!==2)throw Error('节点插入状态无效');
   node.insertedOnEdge=n.insertedOnEdge.map(identifier);
  }
  if(kind==='task')node.taskId=identifier(n.taskId);
  if(n.people!==undefined){
   if(!Array.isArray(n.people)||n.people.length>12)throw Error('每个节点最多标注 12 位相关方');
   const people=[...new Set(n.people.map(value=>text(value,50,'相关方').trim()).filter(Boolean))];
   if(people.length)node.people=people;
  }
  if(n.whenText!==undefined)node.whenText=text(n.whenText,100,'时间点说明');
  if(n.when!==undefined){
   const when=text(n.when,16,'时间点');
   if(!/^\d{4}-\d{2}-\d{2}(T([01]\d|2[0-3]):[0-5]\d)?$/.test(when)||
      !Number.isFinite(Date.parse(when.slice(0,10)))||
      new Date(when.slice(0,10)).toISOString().slice(0,10)!==when.slice(0,10))throw Error('时间点无效');
   node.when=when;
  }
  return node;
 });
 const edges=raw.edges.map(e=>{
  if(!e||typeof e!=='object'||Array.isArray(e))throw Error('存在无效连线');
  const id=identifier(e.id);if(edgeIds.has(id))throw Error('连线 ID 重复');edgeIds.add(id);
  const from=identifier(e.from),to=identifier(e.to),kind=e.kind,fromPort=e.fromPort??'auto',toPort=e.toPort??'auto';
  if(!ids.has(from)||!ids.has(to))throw Error('连线需要存在的节点');
  if(!(raw.version===1?['branch','flow']:EDGE_KINDS).includes(kind)||!ports.includes(fromPort)||!ports.includes(toPort))throw Error('连线类型或连接点无效');
  if(from===to&&kind!=='loop')throw Error('只有回路可以连接节点自身');
  const pair=JSON.stringify([from,to,kind]);if(pairs.has(pair))throw Error('存在重复连线');pairs.add(pair);
  if(kind==='branch'){if(parents.has(to))throw Error('每个分支只能有一个父节点');parents.set(to,from);}
  const style={};
  for(const [key,options] of Object.entries(LINE_OPTIONS)){
   if(e[key]===undefined)continue;
   if(!Object.hasOwn(options,e[key]))throw Error('无效的连线样式');
   style[key]=e[key];
  }
  return{id,from,to,kind,label:text(e.label??'',200,'连线文字'),fromPort,toPort,...style};
 });
 for(const id of parents.keys()){const seen=new Set([id]);let p=parents.get(id);while(p){if(seen.has(p))throw Error('思维分支不能形成循环');seen.add(p);p=parents.get(p);}}
 const view=raw.view??{x:0,y:0,zoom:1};
 if(!view||typeof view!=='object'||Array.isArray(view))throw Error('画布视角无效');
 const summaries={};
 if(raw.summaries!==undefined){
  if(!raw.summaries||typeof raw.summaries!=='object'||Array.isArray(raw.summaries))throw Error('归纳关系无效');
  for(const [id,members] of Object.entries(raw.summaries)){
   if(!ids.has(id)||!Array.isArray(members)||members.length<2||members.length>500||new Set(members).size!==members.length||members.some(member=>!ids.has(member)||member===id||Object.hasOwn(raw.summaries,member)))throw Error('归纳块需要至少两个有效节点');
   summaries[id]=members.slice();
  }
 }
 const description=raw.description===undefined?undefined:text(raw.description,240000,'任务描述');
 return{version:2,title,kind:raw.kind,nodes,edges,...(Object.keys(summaries).length?{summaries}:{}),...(description!==undefined?{description}:{}),view:{x:number(view.x,-1000000,1000000,'视角横坐标'),y:number(view.y,-1000000,1000000,'视角纵坐标'),zoom:number(view.zoom,0.1,4,'缩放')}};
}

function decode(body){
 if(!isDiagram(body))return null;
 const prefix=body.match(/^<!--oneday-diagram:\d+-->/)[0];
 if(prefix!==PREFIX&&prefix!==LEGACY_PREFIX)throw Error('不是支持的 OneDay 画布文件（版本 1 / 2）');
 let raw;try{raw=JSON.parse(body.slice(prefix.length));}catch(_){throw Error('画布内容损坏，无法读取 JSON');}
 return normalize(raw);
}

function descendants(doc,id){
 const children=new Map();for(const e of doc.edges)if(e.kind==='branch'){if(!children.has(e.from))children.set(e.from,[]);children.get(e.from).push(e.to);}
 const out=new Set(),pending=[...(children.get(id)||[])];
 while(pending.length){const next=pending.pop();if(out.has(next)||next===id)continue;out.add(next);pending.push(...(children.get(next)||[]));}
 return out;
}

function connect(doc,from,to,{kind='flow',fromPort='auto',toPort='auto',label='',pattern}={},replacing){
 if((from===to&&kind!=='loop')||!doc.nodes.some(n=>n.id===from)||!doc.nodes.some(n=>n.id===to))throw Error('请选择另一个节点来连接；回路可以连接自身');
 if(!replacing&&doc.edges.length>=1500)throw Error('每张画布最多 1500 条连线');
 const edges=replacing?doc.edges.filter(e=>e!==replacing):doc.edges;
 if(edges.some(e=>e.from===from&&e.to===to&&e.kind===kind))throw Error('这两个节点已经连接');
 if(kind==='branch'){
  if(edges.some(e=>e.kind==='branch'&&e.to===to))throw Error('该节点已有父分支，请使用流程连线');
  if(descendants({edges},to).has(from))throw Error('思维分支不能形成循环，请使用流程连线');
 }
 if(replacing){
  if((from!==replacing.from||to!==replacing.to)&&edgeBetween(doc,from,to,replacing))throw Error('这两个节点已经连接');
  return Object.assign(replacing,{from,to,fromPort,toPort});
 }
 const edge={id:uid('e'),from,to,kind,label,fromPort,toPort};
 if(pattern)edge.pattern=pattern;
 doc.edges.push(edge);return edge;
}

function edgeBetween(doc,from,to,excluded){
 return doc.edges.find(edge=>edge!==excluded&&((edge.from===from&&edge.to===to)||(edge.from===to&&edge.to===from)));
}

function reconnect(doc,edge,endpoint,nodeId,port,protectedNodeId){
 const oldId=edge[endpoint],from=endpoint==='from',old=doc.nodes.find(n=>n.id===oldId);
 if(oldId===nodeId&&edge[endpoint+'Port']===port)return;
 connect(doc,from?nodeId:edge.from,from?edge.to:nodeId,{
  kind:edge.kind,fromPort:from?port:edge.fromPort,toPort:from?edge.toPort:port
 },edge);
 if(oldId===nodeId||oldId===protectedNodeId||old.kind!=='topic'||old.text.trim()!=='新主题'||old.people?.length||old.when||old.whenText)return;
 if(doc.edges.some(e=>e.from===oldId||e.to===oldId)||Object.entries(doc.summaries||{}).some(([id,members])=>id===oldId||members.includes(oldId)))return;
 removeNodes(doc,[oldId]);
}

function addNode(doc,options={}){
 if(doc.nodes.length>=500)throw Error('每张画布最多 500 个节点');
 const kind=options.kind||(doc.kind==='mindmap'?'branch':'flow');
 let parentId=options.parentId;
 if(options.siblingId){const incoming=doc.edges.find(e=>e.kind==='branch'&&e.to===options.siblingId);parentId=incoming?.from||options.siblingId;}
 const parent=parentId?doc.nodes.find(n=>n.id===parentId):null;
 if(parentId&&!parent)throw Error('所选节点已不存在');
 if(parent&&doc.edges.length>=1500)throw Error('每张画布最多 1500 条连线');
 const nodeKind=options.nodeKind||(options.shape==='diamond'?'decision':options.shape==='ellipse'?'start':kind==='branch'?'topic':'note');
 if(nodeKind==='task'&&!options.taskId)throw Error('请先选择要引用的任务');
 const shape=options.shape||(nodeKind==='decision'?'diamond':['start','end'].includes(nodeKind)?'ellipse':nodeKind==='note'?'rect':'rounded');
 const width=nodeKind==='group'?320:nodeKind==='task'?224:shape==='diamond'?164:180,height=nodeKind==='group'?160:nodeKind==='task'?96:shape==='diamond'?100:64;
 let x=options.x??(parent?(kind==='branch'?parent.x+parent.width+96:parent.x+(parent.width-width)/2):0);
 let y=options.y??(parent?(kind==='branch'?parent.y:parent.y+parent.height+88):0);
 if(options.x===undefined&&options.y===undefined){
  while(doc.nodes.some(n=>x<n.x+n.width+20&&x+width+20>n.x&&y<n.y+n.height+20&&y+height+20>n.y))y+=height+36;
 }
 const node={id:uid(),kind:nodeKind,text:options.text??(nodeKind==='start'?'开始':nodeKind==='end'?'结束':'新'+NODE_LABELS[nodeKind]),x,y,width,height,shape,color:options.color||parent?.color||'gray',collapsed:false};
 if(nodeKind==='task')node.taskId=options.taskId;
 doc.nodes.push(node);
 if(parent){parent.collapsed=false;connect(doc,parent.id,node.id,{kind});}
 return node;
}

function insertOnEdge(doc,edge,position){
 if(doc.edges.length>=1500)throw Error('每张画布最多 1500 条连线');
 const width=88,height=48,x=position.x-width/2;
 let y=position.y-height/2;
 while(doc.nodes.some(node=>x<node.x+node.width+8&&x+width+8>node.x&&y<node.y+node.height+8&&y+height+8>node.y))y+=height+12;
 const node=addNode(doc,{nodeKind:'topic',x,y});
 const tail={...edge,id:uid('e'),from:node.id,fromPort:'auto',label:''};
 Object.assign(node,{width,height,insertedOnEdge:[edge.id,tail.id]});
 const next=doc.nodes.find(node=>node.id===tail.to);
 if(next.insertedOnEdge?.[0]===edge.id)next.insertedOnEdge[0]=tail.id;
 Object.assign(edge,{to:node.id,toPort:'auto'});
 doc.edges.splice(doc.edges.indexOf(edge)+1,0,tail);
 return node;
}

function removeNodes(doc,ids){
 const removed=new Set(ids);
 for(const node of doc.nodes){
  if(!node.insertedOnEdge||!removed.has(node.id))continue;
  const [incomingId,outgoingId]=node.insertedOnEdge;
  const incoming=doc.edges.find(edge=>edge.id===incomingId&&edge.from!==node.id&&edge.to===node.id);
  const outgoing=doc.edges.find(edge=>edge.id===outgoingId&&edge.from===node.id&&edge.to!==node.id);
  if(!incoming||!outgoing||incoming.kind!==outgoing.kind)continue;
  if(incoming.from===outgoing.to&&incoming.kind!=='loop')continue;
  if(edgeBetween(doc,incoming.from,outgoing.to))continue;
  const next=doc.nodes.find(next=>next.id===outgoing.to);
  if(next.insertedOnEdge?.[0]===outgoing.id)next.insertedOnEdge[0]=incoming.id;
  Object.assign(incoming,{to:outgoing.to,toPort:outgoing.toPort,label:incoming.label||outgoing.label});
  doc.edges.splice(doc.edges.indexOf(outgoing),1);
 }
 doc.nodes=doc.nodes.filter(n=>!removed.has(n.id));doc.edges=doc.edges.filter(e=>!removed.has(e.from)&&!removed.has(e.to));
 for(const [id,members] of Object.entries(doc.summaries||{})){
  const remaining=members.filter(member=>!removed.has(member));
  if(removed.has(id)||remaining.length<2)delete doc.summaries[id];else doc.summaries[id]=remaining;
 }
 return doc;
}

function summaryPosition(members,height){
 const right=Math.max(...members.map(node=>node.x+node.width));
 const top=Math.min(...members.map(node=>node.y)),bottom=Math.max(...members.map(node=>node.y+node.height));
 return {x:right+104,y:(top+bottom-height)/2};
}

function addSummary(doc,ids){
 const summaries=doc.summaries||{};
 const members=doc.nodes.filter(node=>ids.includes(node.id)&&!Object.hasOwn(summaries,node.id));
 if(members.length<2)throw Error('请选择至少两个普通节点');
 const memberIds=members.map(node=>node.id),selected=new Set(memberIds);
 let match;
 for(const [id,existing] of Object.entries(summaries)){
  if(existing.length>(match?.[1].length||0)&&existing.every(member=>selected.has(member)))match=[id,existing];
 }
 if(match){
  const [id,existing]=match,summary=doc.nodes.find(node=>node.id===id);
  if(existing.length!==memberIds.length){
   summaries[id]=memberIds;
   Object.assign(summary,summaryPosition(members,summary.height));
  }
  return summary;
 }
 const summary=addNode(doc,{nodeKind:'note',text:'归纳',color:'purple',...summaryPosition(members,64)});
 (doc.summaries??={})[summary.id]=memberIds;
 return summary;
}

function summaryBraces(doc,graph=doc){
 const byId=new Map(graph.nodes.map(node=>[node.id,node]));
 const braces=[];
 for(const [id,ids] of Object.entries(doc.summaries||{})){
  const summary=byId.get(id),members=ids.map(member=>byId.get(member)).filter(Boolean);
  if(!summary||members.length<2)continue;
  const left=Math.min(...members.map(node=>node.x)),right=Math.max(...members.map(node=>node.x+node.width));
  const top=Math.min(...members.map(node=>node.y))-8,bottom=Math.max(...members.map(node=>node.y+node.height))+8;
  const middle=(top+bottom)/2,side=summary.x+summary.width/2>=(left+right)/2?1:-1;
  const x=(side===1?right:left)+side*15,inner=x+side*14,tip=x+side*32;
  const end=side===1?summary.x:summary.x+summary.width,endY=summary.y+summary.height/2;
  braces.push({id,d:'M '+x+' '+top+' Q '+inner+' '+top+' '+inner+' '+(top+12)+' V '+(middle-12)+' Q '+inner+' '+middle+' '+tip+' '+middle+' Q '+inner+' '+middle+' '+inner+' '+(middle+12)+' V '+(bottom-12)+' Q '+inner+' '+bottom+' '+x+' '+bottom+' M '+tip+' '+middle+' H '+((tip+end)/2)+' V '+endY+' H '+end,
   left:Math.min(x,tip,end),right:Math.max(x,tip,end),top:Math.min(top,endY),bottom:Math.max(bottom,endY)});
 }
 return braces;
}

function connectAtDrop(doc,source,position,options){
 const node=addNode(doc,{...options,x:position.x,y:position.y});
 const dx=position.x-source.x-source.width/2,dy=position.y-source.y-source.height/2;
 const port=source.port;
 const horizontal=port==='left'&&dx<0||port==='right'&&dx>0||((port==='auto'||!port)&&Math.abs(dx)>=Math.abs(dy));
 const vertical=port==='top'&&dy<0||port==='bottom'&&dy>0;
 const toPort=horizontal||!vertical&&Math.abs(dx)>=Math.abs(dy)?(dx>=0?'left':'right'):(dy>=0?'top':'bottom');
 node.x-=toPort==='left'?0:toPort==='right'?node.width:node.width/2;
 node.y-=toPort==='top'?0:toPort==='bottom'?node.height:node.height/2;
 if(toPort==='left')node.x=Math.max(node.x,source.x+source.width+24);
 if(toPort==='right')node.x=Math.min(node.x,source.x-node.width-24);
 if(toPort==='top')node.y=Math.max(node.y,source.y+source.height+24);
 if(toPort==='bottom')node.y=Math.min(node.y,source.y-node.height-24);
 // A free drop point does not mean the entire new block fits there.
 const verticalEntry=toPort==='top'||toPort==='bottom',axis=verticalEntry?'y':'x';
 const span=verticalEntry?'height':'width',direction=toPort==='top'||toPort==='left'?1:-1;
 const blocks=doc.nodes.filter(n=>n!==node&&n.kind!=='group');
 for(;;){
  const hit=blocks.find(n=>node.x<n.x+n.width+16&&node.x+node.width+16>n.x&&node.y<n.y+n.height+16&&node.y+node.height+16>n.y);
  if(!hit)break;
  node[axis]=direction>0?hit[axis]+hit[span]+36:hit[axis]-node[span]-36;
 }
 connect(doc,source.id,node.id,{kind:source.edgeKind,fromPort:port,toPort,pattern:source.pattern});
 return node;
}

function visible(doc){
 const hidden=new Set();for(const n of doc.nodes)if(n.collapsed)for(const id of descendants(doc,n.id))hidden.add(id);
 return{nodes:doc.nodes.filter(n=>!hidden.has(n.id)),edges:doc.edges.filter(e=>!hidden.has(e.from)&&!hidden.has(e.to))};
}

function layout(doc,{reroute=false}={}){
 if(!doc.nodes.length)return doc;
 const byId=new Map(doc.nodes.map(n=>[n.id,n]));
 const horizontal=doc.kind==='mindmap';
 if(horizontal&&!doc.edges.some(edge=>['flow','condition'].includes(edge.kind))){
  const children=new Map(),parent=new Set(),spans=new Map();
  for(const e of doc.edges)if(e.kind==='branch'){if(!children.has(e.from))children.set(e.from,[]);children.get(e.from).push(e.to);parent.add(e.to);}
  function measure(id){const n=byId.get(id),list=children.get(id)||[],height=Math.max(n.height,list.reduce((h,child)=>h+measure(child),0)+Math.max(0,list.length-1)*36);spans.set(id,height);return height;}
  function place(id,x,top){const n=byId.get(id);n.x=x;n.y=top+(spans.get(id)-n.height)/2;const list=children.get(id)||[];let childTop=top+(spans.get(id)-(list.reduce((h,child)=>h+spans.get(child),0)+Math.max(0,list.length-1)*36))/2;for(const child of list){place(child,x+n.width+96,childTop);childTop+=spans.get(child)+36;}}
  let top=0;for(const n of doc.nodes)if(!parent.has(n.id)){const height=measure(n.id);place(n.id,0,top);top+=height+84;}
 }else{
  const next=new Map(),parents=new Map(),remaining=new Map(),rank=new Map(),rows=[];
  const nodes=doc.nodes.filter(node=>!Object.hasOwn(doc.summaries||{},node.id));
  for(const node of nodes){next.set(node.id,[]);parents.set(node.id,[]);remaining.set(node.id,0);}
  for(const edge of doc.edges){
   if(edge.from===edge.to||['relation','loop'].includes(edge.kind)||!next.has(edge.from)||!next.has(edge.to))continue;
   next.get(edge.from).push(edge.to);parents.get(edge.to).push(edge.from);
   remaining.set(edge.to,remaining.get(edge.to)+1);
  }
  const queue=nodes.filter(node=>remaining.get(node.id)===0).map(node=>node.id),placed=new Set();
  let head=0;
  while(placed.size<nodes.length){
   const id=head<queue.length?queue[head++]:nodes.find(node=>!placed.has(node.id)).id;
   if(placed.has(id))continue;
   placed.add(id);
   const level=rank.get(id)||0;
   (rows[level]??=[]).push(byId.get(id));
   for(const target of next.get(id)){
    if(placed.has(target))continue;
    rank.set(target,Math.max(rank.get(target)||0,level+1));
    remaining.set(target,remaining.get(target)-1);
    if(remaining.get(target)===0)queue.push(target);
   }
  }
  const breadth=horizontal?'height':'width',depth=horizontal?'width':'height',across=horizontal?'y':'x',along=horizontal?'x':'y';
  let offset=0;
  for(const row of rows){
   const desired=new Map(row.map(node=>{
    const prior=parents.get(node.id).filter(id=>rank.get(id)<rank.get(node.id)).map(id=>byId.get(id));
    return [node.id,prior.length?prior.reduce((sum,parent)=>sum+parent[across]+parent[breadth]/2,0)/prior.length:0];
   }));
   row.sort((a,b)=>desired.get(a.id)-desired.get(b.id));
   const width=row.reduce((sum,node)=>sum+node[breadth],0)+(row.length-1)*68;
   let start=[...desired.values()].reduce((sum,center)=>sum+center,0)/row.length-width/2;
   const depthSize=Math.max(...row.map(node=>node[depth]));
   for(const node of row){node[across]=start;node[along]=offset+(depthSize-node[depth])/2;start+=node[breadth]+68;}
   offset+=depthSize+76;
  }
 }
 for(const [id,members] of Object.entries(doc.summaries||{}))Object.assign(byId.get(id),summaryPosition(members.map(member=>byId.get(member)),byId.get(id).height));
 if(reroute)for(const edge of doc.edges){
  if(edge.from===edge.to)continue;
  const from=byId.get(edge.from),to=byId.get(edge.to);
  if(!horizontal&&to.y>=from.y+from.height){edge.fromPort='bottom';edge.toPort='top';}
  else if(horizontal&&to.x>=from.x+from.width){edge.fromPort='right';edge.toPort='left';}
  else if(!horizontal&&to.y+to.height<=from.y){edge.fromPort='right';edge.toPort='right';}
  else if(horizontal&&to.x+to.width<=from.x){edge.fromPort='bottom';edge.toPort='bottom';}
  else{edge.fromPort='auto';edge.toPort='auto';}
 }
 return doc;
}

function create(kind='mindmap',title){
 const doc={version:2,title:title||(kind==='mindmap'?'新的思维导图':'新的流程图'),kind,nodes:[],edges:[],view:{x:0,y:0,zoom:1}};
 if(kind==='mindmap'){
  const root=addNode(doc,{text:doc.title,color:'gray',shape:'rounded'});
  for(const [text,color]of [['想法','blue'],['计划','purple'],['行动','orange']])addNode(doc,{parentId:root.id,text,color,kind:'branch'});
 }else{
  const start=addNode(doc,{text:'开始',nodeKind:'start',shape:'ellipse',color:'gray'}),step=addNode(doc,{parentId:start.id,text:'处理步骤',nodeKind:'note',shape:'rect',color:'blue'}),decision=addNode(doc,{parentId:step.id,text:'需要调整？',nodeKind:'decision',shape:'diamond',color:'orange'}),end=addNode(doc,{parentId:decision.id,text:'完成',nodeKind:'end',shape:'ellipse',color:'gray'});
  doc.edges.find(e=>e.to===end.id).label='否';connect(doc,decision.id,step.id,{kind:'flow',fromPort:'right',toPort:'right',label:'是'});
 }
 return layout(doc);
}

const vectors={left:{x:-1,y:0},right:{x:1,y:0},top:{x:0,y:-1},bottom:{x:0,y:1}};
const shift=(p,v,d)=>({x:p.x+v.x*d,y:p.y+v.y*d});
const distance=(a,b)=>Math.abs(a.x-b.x)+Math.abs(a.y-b.y);
function portsFor(a,b,edge){
 const dx=b.x+b.width/2-a.x-a.width/2,dy=b.y+b.height/2-a.y-a.height/2;
 const gapX=Math.abs(dx)-(a.width+b.width)/2,gapY=Math.abs(dy)-(a.height+b.height)/2;
 const horizontal=gapX<0&&gapY>=0?false:gapY<0&&gapX>=0?true:Math.abs(dx)>Math.abs(dy);
 const from=a===b?'right':horizontal?(dx>=0?'right':'left'):(dy>=0?'bottom':'top');
 const to=a===b?'top':horizontal?(dx>=0?'left':'right'):(dy>=0?'top':'bottom');
 return {from:edge.fromPort==='auto'?from:edge.fromPort,to:edge.toPort==='auto'?to:edge.toPort};
}

// Keep long links out of the middle of a fork. Reserve a side lane only
// when intervening blocks cover the central path between aligned nodes.
function bypassLane(graph,a,b,sides,edge){
 const v=vectors[sides.from],w=vectors[sides.to];
 if(v.x!==-w.x||v.y!==-w.y||lineStyle(edge).route!=='elbow')return;
 const along=v.x?'x':'y',depth=v.x?'width':'height',across=v.x?'y':'x',size=v.x?'height':'width';
 const center=a[across]+a[size]/2;
 if(Math.abs(center-b[across]-b[size]/2)>16)return;
 const [first,last]=v[along]>0?[a,b]:[b,a];
 const low=first[along]+first[depth],high=last[along];
 if(high-low<96)return;
 const between=graph.nodes.filter(n=>n.kind!=='group'&&n[along]>=low+32&&n[along]+n[depth]<=high-32);
 if(!between.some(n=>n[across]<=center&&n[across]+n[size]>=center))return;
 const neighbors=between.filter(n=>n[across]<center+a[size]+48&&n[across]+n[size]>center-a[size]-48);
 const offset=across==='x'?Math.max(32,Math.min(90,(edge.label||'').length*7+14)):30;
 const left=Math.min(...neighbors.map(n=>n[across]))-offset,right=Math.max(...neighbors.map(n=>n[across]+n[size]))+offset;
 return center-left<=right-center?left:right;
}

// Space neighbouring connections on the flat part of a side, in diagram order.
function routingContext(graph){
 const nodes=new Map(graph.nodes.map(n=>[n.id,n])),ends=new Map(),groups=new Map();
 for(const edge of graph.edges){
  const a=nodes.get(edge.from),b=nodes.get(edge.to),sides=portsFor(a,b,edge);
  const pair={lane:bypassLane(graph,a,b,sides,edge)};
  for(const key of ['from','to']){
   const n=nodes.get(edge[key]),other=n===a?b:a,side=sides[key],v=vectors[side];
   const point={x:n.x+(1+v.x)*n.width/2,y:n.y+(1+v.y)*n.height/2};
   pair[key]={point,side};
   if(a===b||n.shape==='diamond'||n.shape==='ellipse')continue;
   const id=n.id+':'+side,axis=v.x?'y':'x',size=v.x?'height':'width';
   if(!groups.has(id))groups.set(id,{axis,span:Math.max(0,n[size]-36),items:[]});
   groups.get(id).items.push({point,center:pair.lane??other[axis]+other[size]/2});
  }
  ends.set(edge,pair);
 }
 for(const {axis,span,items} of groups.values()){
  if(items.length<2)continue;
  items.sort((a,b)=>a.center-b.center);
  const aligned=items.findIndex(item=>Math.abs(item.center-item.point[axis])<1);
  const middle=aligned<0?(items.length-1)/2:aligned;
  const step=Math.min(axis==='x'?24:16,span/2/Math.max(middle,items.length-1-middle));
  items.forEach(({point},i)=>point[axis]+=(i-middle)*step);
 }
 return {nodes,ends};
}
function crosses(p,q,box){
 return Math.max(p.x,q.x)>box.left&&Math.min(p.x,q.x)<box.right&&
        Math.max(p.y,q.y)>box.top&&Math.min(p.y,q.y)<box.bottom;
}
function compact(points){
 const path=[];
 for(const p of points){
  const last=path.at(-1),prev=path.at(-2);
  if(last&&distance(p,last)<.001)continue;
  if(prev&&((prev.x===last.x&&last.x===p.x)||(prev.y===last.y&&last.y===p.y)))path.pop();
  path.push(p);
 }
 return path;
}

// Only blocked connectors pay for a search. Grid lanes follow obstacle margins.
// Include the incoming axis in each state so a shorter zigzag does not win.
function findLane(start,end,u,v,boxes){
 const sorted=values=>[...new Set(values)].sort((a,b)=>a-b);
 const xs=sorted([start.x,end.x,...boxes.flatMap(b=>[b.left,b.right])]);
 const ys=sorted([start.y,end.y,...boxes.flatMap(b=>[b.top,b.bottom])]);
 const open=[],costs=new Map(),bend=32;
 function visit(x,y,horizontal,previous){
  const point={x:xs[x],y:ys[y]},key=(y*xs.length+x)*2+Number(horizontal);
  let cost=0;
  if(previous){
   cost=previous.cost+distance(previous.point,point)+(horizontal===previous.horizontal?0:bend);
   if(cost>=costs.get(key)||boxes.some(b=>crosses(previous.point,point,b)))return;
  }
  const left=distance(point,end);
  costs.set(key,cost);
  open.push({x,y,horizontal,point,previous,key,cost,score:cost+left+(!left&&horizontal!==!!v.x?bend:0)});
 }
 visit(xs.indexOf(start.x),ys.indexOf(start.y),!!u.x,null);
 while(open.length){
  open.sort((a,b)=>b.score-a.score||a.cost-b.cost);
  const current=open.pop(),{x,y,point}=current;
  if(costs.get(current.key)!==current.cost)continue;
  if(!distance(point,end)){
   const path=[];
   for(let s=current;s;s=s.previous)path.push(s.point);
   return path.reverse();
  }
  if(x>0)visit(x-1,y,true,current);
  if(x+1<xs.length)visit(x+1,y,true,current);
  if(y>0)visit(x,y-1,false,current);
  if(y+1<ys.length)visit(x,y+1,false,current);
 }
}
function orthogonal(graph,a,b,start,end,u,v,bypass){
 const along=u.x?'x':'y',across=u.x?'y':'x';
 const gap=(end[along]-start[along])*u[along];
 let candidate;
 if(bypass!==undefined){
  const p=shift(start,u,20),q=shift(end,v,20);
  candidate=[start,p,{...p,[across]:bypass},{...q,[across]:bypass},q,end];
 }else if(u[along]===-v[along]&&gap>0){
  const mid=(start[along]+end[along])/2;
  candidate=[start,{...start,[along]:mid},{...end,[along]:mid},end];
 }else if(u[along]===v[along]&&start[across]!==end[across]){
  const lane=start[along]+(Math.max(0,gap)+32)*u[along];
  candidate=[start,{...start,[along]:lane},{...end,[along]:lane},end];
 }else if(v[across]&&gap>0&&(start[across]-end[across])*v[across]>0){
  candidate=[start,{...start,[along]:end[along]},end];
 }
 const boxes=[];
 for(const n of graph.nodes){
  const endpoint=n===a||n===b;
  if(!endpoint&&n.kind==='group')continue;
  const pad=endpoint?0:14;
  boxes.push({left:n.x-pad,right:n.x+n.width+pad,top:n.y-pad,bottom:n.y+n.height+pad,endpoint});
 }
 const blocked=(path,box)=>path.some((q,i)=>i&&crosses(path[i-1],q,box));
 if(candidate&&!boxes.some(box=>!box.endpoint&&blocked(candidate,box)))return compact(candidate);
 // Grow the search only when the chosen detour encounters another obstacle.
 for(const padding of [14,2]){
  const obstacles=boxes.map(box=>{
   const d=box.endpoint?padding:padding-14;
   return {left:box.left-d,right:box.right+d,top:box.top-d,bottom:box.bottom+d,endpoint:box.endpoint};
  });
  const p=shift(start,u,padding+2),q=shift(end,v,padding+2);
  const active=obstacles.filter(box=>box.endpoint||blocked(candidate||[p,{x:p.x,y:q.y},q],box));
  while(true){
   const path=findLane(p,q,u,v,active);
   if(!path)break;
   const full=[start,...path,end];
   const more=obstacles.filter(box=>!box.endpoint&&blocked(full,box));
   if(!more.length)return compact(full);
   if(more.some(box=>active.includes(box)))break;
   active.push(...more);
  }
 }
 // Overlapping nodes may leave no clearance at the chosen ports.
 return compact(candidate||[start,{...start,[along]:end[along]},end]);
}
function geometry(doc,edge,context){
 const {nodes,ends}=context||routingContext(doc.edges?.includes(edge)?doc:{...doc,edges:[edge]});
 const a=nodes.get(edge.from),b=nodes.get(edge.to),self=a===b;
 const {from:{point:start,side:from},to:{point:end,side:to},lane}=ends.get(edge);
 const u=vectors[from],v=vectors[to];
 const {route}=lineStyle(edge);
 if(!self&&route==='straight'){
  return {d:`M ${start.x} ${start.y} L ${end.x} ${end.y}`,labelX:(start.x+end.x)/2,labelY:(start.y+end.y)/2,start,end,points:[start,end]};
 }
 if(!self&&route==='curve'){
  const distance=Math.max(8,Math.hypot(end.x-start.x,end.y-start.y)*0.32),p={x:start.x+u.x*distance,y:start.y+u.y*distance},q={x:end.x+v.x*distance,y:end.y+v.y*distance};
  return{d:`M ${start.x} ${start.y} C ${p.x} ${p.y} ${q.x} ${q.y} ${end.x} ${end.y}`,labelX:(start.x+3*p.x+3*q.x+end.x)/8,labelY:(start.y+3*p.y+3*q.y+end.y)/8,start,end,points:[start,p,q,end]};
 }
 let points;
 if(self){
  const padding=52,sides=['top','right','bottom','left'],aSide=sides.indexOf(from),bSide=sides.indexOf(to),clockwise=(bSide-aSide+4)%4;
  const corners=[{x:a.x+a.width+padding,y:a.y-padding},{x:a.x+a.width+padding,y:a.y+a.height+padding},{x:a.x-padding,y:a.y+a.height+padding},{x:a.x-padding,y:a.y-padding}];
  points=[start,{x:start.x+u.x*padding,y:start.y+u.y*padding}];
  const direction=clockwise===0||clockwise<=2?1:-1,steps=clockwise===0?4:Math.min(clockwise,4-clockwise);
  for(let i=0;i<steps;i++)points.push(corners[(aSide+(direction===1?i:-i-1)+8)%4]);
  points.push({x:end.x+v.x*padding,y:end.y+v.y*padding},end);
 }else points=orthogonal(doc,a,b,start,end,u,v,lane);
 let remaining=points.slice(1).reduce((sum,p,i)=>sum+Math.hypot(p.x-points[i].x,p.y-points[i].y),0)/2,labelX=start.x,labelY=start.y;
 for(let i=1;i<points.length;i++){const p=points[i-1],q=points[i],length=Math.hypot(q.x-p.x,q.y-p.y);if(remaining<=length){const t=length?remaining/length:0;labelX=p.x+(q.x-p.x)*t;labelY=p.y+(q.y-p.y)*t;break;}remaining-=length;}
 let d='M '+start.x+' '+start.y;
 for(let i=1;i<points.length-1;i++){
  const previous=points[i-1],point=points[i],next=points[i+1];
  if((point.x-previous.x)*(next.y-point.y)===(point.y-previous.y)*(next.x-point.x)){d+=' L '+point.x+' '+point.y;continue;}
  const before=Math.hypot(point.x-previous.x,point.y-previous.y),after=Math.hypot(next.x-point.x,next.y-point.y);
  const radius=Math.min(12,before/2,after/2);
  d+=` L ${point.x+(previous.x-point.x)*radius/before} ${point.y+(previous.y-point.y)*radius/before} Q ${point.x} ${point.y} ${point.x+(next.x-point.x)*radius/after} ${point.y+(next.y-point.y)*radius/after}`;
 }
 d+=' L '+end.x+' '+end.y;
 return{d,labelX,labelY,start,end,points};
}

function bounds(doc,visibleOnly=false){
 const graph=visibleOnly?visible(doc):doc;if(!graph.nodes.length)return{x:0,y:0,width:360,height:240};
 let left=Infinity,top=Infinity,right=-Infinity,bottom=-Infinity;
 for(const n of graph.nodes){left=Math.min(left,n.x);top=Math.min(top,n.y);right=Math.max(right,n.x+n.width);bottom=Math.max(bottom,n.y+n.height);}
 const context=routingContext(graph);
 for(const e of graph.edges){const g=geometry(graph,e,context);for(const p of g.points){left=Math.min(left,p.x);top=Math.min(top,p.y);right=Math.max(right,p.x);bottom=Math.max(bottom,p.y);}if(e.label){const half=Array.from(e.label).reduce((width,c)=>width+(c.codePointAt(0)>255?14:8),0)/2+10;left=Math.min(left,g.labelX-half);right=Math.max(right,g.labelX+half);top=Math.min(top,g.labelY-14);bottom=Math.max(bottom,g.labelY+14);}}
 for(const brace of summaryBraces(doc,graph)){left=Math.min(left,brace.left);right=Math.max(right,brace.right);top=Math.min(top,brace.top);bottom=Math.max(bottom,brace.bottom);}
 return{x:left,y:top,width:Math.max(1,right-left),height:Math.max(1,bottom-top)};
}

const xml=text=>String(text).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[c]));
function textLines(text,width,fontSize){
 const out=[];for(const paragraph of text.split('\n')){let line='',used=0;for(const c of paragraph){const size=fontSize*(c.codePointAt(0)>255?1:0.57);if(used+size>width&&line){out.push(line);line='';used=0;}line+=c;used+=size;}out.push(line);}return out;
}

// Work in canvas units so a resize never stretches circular corners into ellipses.
function nodeShape({shape,x,y,width,height},style=''){
 const cx=x+width/2,cy=y+height/2;
 if(shape==='diamond')return '<path d="M '+cx+' '+y+' L '+(x+width)+' '+cy+' L '+cx+' '+(y+height)+' L '+x+' '+cy+' Z"'+style+'/>';
 if(shape==='ellipse')return '<ellipse cx="'+cx+'" cy="'+cy+'" rx="'+width/2+'" ry="'+height/2+'"'+style+'/>';
 const radius=shape==='rounded'?Math.min(16,width/2,height/2):0;
 return '<rect x="'+x+'" y="'+y+'" width="'+width+'" height="'+height+'" rx="'+radius+'" ry="'+radius+'"'+style+'/>';
}
function svg(doc){
 const area=bounds(doc),padding=32,x=area.x-padding,y=area.y-padding,width=area.width+padding*2,height=area.height+padding*2;
 let output=`<svg xmlns="http://www.w3.org/2000/svg" viewBox="${x} ${y} ${width} ${height}" width="${width}" height="${height}" role="img" aria-label="${xml(doc.title)}"><title>${xml(doc.title)}</title><rect x="${x}" y="${y}" width="${width}" height="${height}" fill="#ffffff"/>`;
 output+='<defs><marker id="edge-arrow" markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto-start-reverse"><path d="M1 1L7 4L1 7" fill="none" stroke="#738092" stroke-width="1.5"/></marker></defs>';
 const context=routingContext(doc);
 for(const e of doc.edges){const g=geometry(doc,e,context),style=lineStyle(e);
  output+=`<path d="${g.d}" fill="none" stroke="#738092" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"${style.pattern==='dash'?' stroke-dasharray="6 5"':''}${style.arrow!=='none'?' marker-end="url(#edge-arrow)"':''}${style.arrow==='both'?' marker-start="url(#edge-arrow)"':''}/>`;
  if(e.label)output+=`<text x="${g.labelX}" y="${g.labelY}" text-anchor="middle" dominant-baseline="central" font-family="system-ui,sans-serif" font-size="14" fill="#354153" stroke="#ffffff" stroke-width="6" paint-order="stroke">${xml(e.label)}</text>`;
 }
 for(const brace of summaryBraces(doc))output+='<path d="'+brace.d+'" fill="none" stroke="#9780bc" stroke-width="2.5" stroke-linecap="round"/>';
 for(const n of doc.nodes){const color=palette[n.color],cx=n.x+n.width/2,cy=n.y+n.height/2;const taskLabel=n.kind==='task'?(n.taskMissing?(n.taskTrashed?'任务已在回收站':'任务已移除'):n.taskStatus==='收集（未开始）'?'待办':n.taskStatus||''):'';output+=`<g><title>${xml(n.text)}${taskLabel?' · '+xml(taskLabel):''}</title>`;
  output+=nodeShape(n,' fill="'+color.fill+'" stroke="'+color.stroke+'" stroke-width="1.6"'+(n.kind==='group'?' stroke-dasharray="7 5"':''));
  const availableWidth=Math.max(16,n.shape==='diamond'?n.width*0.65:n.width-24);
  const availableHeight=n.shape==='diamond'?n.height*.55:n.height-16;
  const annotations=[n.people?.join('、'),n.when?.replace('T',' ')||n.whenText].filter(Boolean).slice(0,Math.max(0,Math.floor((availableHeight-22-(taskLabel?22:0))/18)));
  const extra=(taskLabel?22:0)+annotations.length*18;
  const lines=textLines(n.text,availableWidth,16),limit=Math.max(1,Math.floor((availableHeight-extra)/22)),shown=lines.slice(0,limit);
  if(lines.length>limit)shown[limit-1]=shown[limit-1].slice(0,-1)+'…';
  else if(lines.length===2&&/^[\u3400-\u9fff]+$/.test(n.text)){
   const half=Math.ceil(n.text.length/2);
   shown[0]=n.text.slice(0,half);shown[1]=n.text.slice(half);
  }
  output+=`<text x="${cx}" text-anchor="middle" font-family="system-ui,sans-serif" font-size="16" font-weight="500" fill="${color.text}">`;
  shown.forEach((line,i)=>{output+=`<tspan x="${cx}" y="${cy-extra/2-(shown.length-1)*11+i*22+5}">${xml(line||' ')}</tspan>`;});output+='</text>';
  annotations.forEach((text,i)=>{
   const parts=textLines(text,availableWidth,13),label=parts.length>1?parts[0].slice(0,-1)+'…':parts[0];
   const y=cy-extra/2+shown.length*11+i*18+14;
   output+='<text x="'+cx+'" y="'+y+'" text-anchor="middle" font-family="system-ui,sans-serif" font-size="13" fill="'+color.text+'">'+xml(label)+'</text>';
  });
  if(taskLabel)output+=`<text x="${cx}" y="${n.y+n.height-12}" text-anchor="middle" font-family="system-ui,sans-serif" font-size="14" fill="${n.taskMissing?'#9b4b49':color.text}">${xml(taskLabel)}</text>`;
  output+='</g>';
 }
 return output+'</svg>';
}

const outline=doc=>[doc.title,...doc.nodes.map(n=>n.text+(n.kind==='task'?(n.taskMissing?' · '+(n.taskTrashed?'任务已在回收站':'任务已移除'):n.taskStatus?' · '+(n.taskStatus==='收集（未开始）'?'待办':n.taskStatus):''):'')),...doc.edges.filter(e=>e.label).map(e=>e.label)].join('\n');
return{PREFIX,LEGACY_PREFIX,NODE_KINDS,EDGE_KINDS,NODE_LABELS,EDGE_LABELS,LINE_OPTIONS,lineStyle,palette,isDiagram,normalize,decode,encode,uid,create,addNode,connect,edgeBetween,reconnect,insertOnEdge,removeNodes,descendants,visible,layout,bounds,geometry,routingContext,nodeShape,svg,outline,addSummary,summaryBraces,connectAtDrop};
});
