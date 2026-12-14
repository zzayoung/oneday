'use strict';
const {test}=require('node:test'),A=require('node:assert/strict');
const D=require('../../src/lite/diagram-core.js');
const clone=value=>JSON.parse(JSON.stringify(value));

test('reconnecting keeps line identity and style, and only removes an isolated placeholder topic',()=>{
 const doc={...D.create(),nodes:[],edges:[]};
 const root=D.addNode(doc,{text:'根节点'}),placeholder=D.addNode(doc),named=D.addNode(doc,{text:'确认合同'}),other=D.addNode(doc,{text:'提交'});
 const edge=D.connect(doc,root.id,placeholder.id,{kind:'branch',label:'确认',fromPort:'right'});
 Object.assign(edge,{route:'curve',pattern:'dash',arrow:'both'});
 const id=edge.id;
 D.reconnect(doc,edge,'to',named.id,'top');
 A.deepEqual(edge,{id,from:root.id,to:named.id,kind:'branch',label:'确认',fromPort:'right',toPort:'top',route:'curve',pattern:'dash',arrow:'both'});
 A.equal(doc.nodes.includes(placeholder),false);
 const back=D.connect(doc,named.id,other.id,{kind:'branch'});
 A.throws(()=>D.reconnect(doc,edge,'from',other.id,'right'),/循环/);
 A.equal(edge.from,root.id);
 A.throws(()=>D.reconnect(doc,back,'from',other.id,'left'),/另一个节点/);
 D.removeNodes(doc,[other.id]);
 const replacement=D.addNode(doc,{text:'提交'});
 D.reconnect(doc,edge,'to',replacement.id,'left');
 A.equal(doc.nodes.includes(named),true);
 const connected=D.addNode(doc,{parentId:replacement.id}),next=D.addNode(doc,{text:'下一步'});
 D.connect(doc,connected.id,next.id,{kind:'flow'});
 D.reconnect(doc,doc.edges.find(e=>e.to===connected.id),'to',next.id,'left');
 A.equal(doc.nodes.includes(connected),true);
 A.deepEqual(D.decode(D.encode(doc)),doc);
});

test('mind map and cyclic flow templates round-trip with independent JSON data',()=>{
 for(const kind of ['mindmap','flowchart']){const doc=D.create(kind,'本周工作'),loaded=D.decode(D.encode(doc));A.deepEqual(loaded,doc);A.notEqual(loaded.nodes,doc.nodes);A.equal(loaded.nodes.length,4);A.equal(new Set(loaded.nodes.map(n=>n.id)).size,4);}
 const flow=D.create('flowchart');A.deepEqual(flow.edges.filter(e=>e.label).map(e=>e.label).sort(),['否','是']);A.equal(flow.nodes.filter(n=>n.shape==='diamond').length,1);
 const mind=D.create();A.equal(new Set(mind.nodes.slice(1).map(n=>n.color)).size,3);
});

test('ordinary Markdown is not a diagram and damaged or future diagram data is rejected',()=>{
 A.equal(D.decode('# 普通笔记\n正文'),null);A.equal(D.isDiagram(null),false);A.throws(()=>D.decode(D.PREFIX+'\n{bad'),/JSON/);
 const doc=D.create();doc.version=99;A.throws(()=>D.normalize(doc),/版本/);
});

test('normalization rejects invalid coordinates, duplicate IDs and disconnected edge references',()=>{
 const doc=D.create(),bad=clone(doc);bad.nodes[0].x=Infinity;A.throws(()=>D.normalize(bad),/横坐标/);
 bad.nodes[0].x=0;bad.nodes[1].id=bad.nodes[0].id;A.throws(()=>D.normalize(bad),/ID 重复/);
 const dangling=clone(doc);dangling.edges[0].to='missing';A.throws(()=>D.normalize(dangling),/存在的节点/);
 const oversized=clone(doc);oversized.nodes[0].text='字'.repeat(2001);A.throws(()=>D.normalize(oversized),/节点文字/);
 const tooMany=clone(doc);tooMany.nodes=Array.from({length:501},(_,i)=>({...doc.nodes[0],id:'n'+i}));A.throws(()=>D.normalize(tooMany),/500/);
});

test('normalization keeps only declared data and rejects unsupported styles and oversized documents',()=>{
 const doc=D.create();doc.extra={script:'never'};doc.nodes[0].onclick='alert(1)';A.equal('extra' in D.normalize(doc),false);A.equal('onclick' in D.normalize(doc).nodes[0],false);
 doc.nodes[0].color='url(https://example.com)';A.throws(()=>D.normalize(doc),/颜色/);
 const large=D.create();large.extra='x'.repeat(4*1024*1024+1);A.throws(()=>D.normalize(large),/4 MiB/);
});

test('a valid 450–480 KiB stored graph decodes without a smaller parser-only capacity limit',()=>{
 const doc=D.create(),template=doc.nodes[0];doc.nodes=Array.from({length:270},(_,i)=>({...template,id:'n'+i,text:'a'.repeat(1600),x:(i%20)*230,y:Math.floor(i/20)*100}));doc.edges=[];
 const bytes=new TextEncoder().encode(JSON.stringify(doc)).length;A.ok(bytes>450*1024&&bytes<480*1024,'fixture is inside the existing storage range');
 const decoded=D.decode(D.encode(doc));A.deepEqual(decoded,doc);A.equal(decoded.nodes.length,270);
});

test('branch parents are unique and acyclic while flow loops remain valid',()=>{
 const doc=D.create(),[root,a,b]=doc.nodes;const previous=doc.edges.length;
 A.throws(()=>D.connect(doc,b.id,a.id,{kind:'branch'}),/父分支/);A.equal(doc.edges.length,previous);
 A.throws(()=>D.connect(doc,a.id,root.id,{kind:'branch'}),/循环/);A.equal(doc.edges.length,previous);
 D.connect(doc,a.id,root.id,{kind:'flow',label:'反馈'});A.doesNotThrow(()=>D.normalize(doc));
 A.throws(()=>D.connect(doc,a.id,root.id,{kind:'flow'}),/已经连接/);
 A.throws(()=>D.connect(doc,root.id,root.id),/另一个节点/);
 const invalid=clone(doc);invalid.edges.push({...invalid.edges[0],id:'bad',from:a.id,to:root.id});A.throws(()=>D.normalize(invalid),/循环/);
});

test('import rejects a second branch parent, duplicate edge and nonfinite view',()=>{
 const doc=D.create(),bad=clone(doc);bad.edges.push({...bad.edges[0],id:'second-parent',from:bad.nodes[2].id});A.throws(()=>D.normalize(bad),/一个父节点/);
 const duplicate=clone(doc);duplicate.edges.push({...duplicate.edges[0],id:'duplicate'});A.throws(()=>D.normalize(duplicate),/重复连线/);
 const zoom=clone(doc);zoom.view.zoom=0;A.throws(()=>D.normalize(zoom),/缩放/);
});

test('adding a child or sibling never repositions existing content and expands its parent',()=>{
 const doc=D.create(),root=doc.nodes[0],before=doc.nodes.map(n=>[n.id,n.x,n.y]);root.collapsed=true;
 const child=D.addNode(doc,{parentId:root.id,text:'第四个主题'});A.equal(root.collapsed,false);A.equal(doc.edges.find(e=>e.to===child.id).from,root.id);
 const sibling=D.addNode(doc,{siblingId:child.id,text:'同级'});A.equal(doc.edges.find(e=>e.to===sibling.id).from,root.id);
 A.deepEqual(doc.nodes.slice(0,4).map(n=>[n.id,n.x,n.y]),before);
 const nested=D.addNode(doc,{parentId:child.id,text:'子级'});A.equal(doc.edges.find(e=>e.to===nested.id).from,child.id);
 A.throws(()=>D.addNode(doc,{parentId:'missing'}),/不存在/);A.equal(doc.nodes.length,7);
});

test('one delete removes only chosen nodes and their edges; a snapshot restores the complete graph',()=>{
 const doc=D.create(),root=doc.nodes[0],child=doc.nodes[1],grandchild=D.addNode(doc,{parentId:child.id,text:'保留的子级'});D.connect(doc,grandchild.id,doc.nodes[2].id,{kind:'flow',label:'相关'});
 const before=D.encode(doc);D.removeNodes(doc,[child.id]);A.equal(doc.nodes.some(n=>n.id===grandchild.id),true);A.equal(doc.edges.some(e=>e.from===child.id||e.to===child.id),false);A.equal(D.visible(doc).nodes.length,doc.nodes.length);
 const restored=D.decode(before);A.equal(restored.nodes.length,5);A.equal(restored.edges.length,5);A.equal(restored.nodes[0].id,root.id);
});

test('collapse hides branch descendants and connecting lines without hiding unrelated flow nodes',()=>{
 const doc=D.create(),child=doc.nodes[1],grandchild=D.addNode(doc,{parentId:child.id,text:'下级'}),external=D.addNode(doc,{text:'独立流程',x:700,y:500,kind:'flow'});
 D.connect(doc,grandchild.id,external.id,{kind:'flow'});child.collapsed=true;
 A.deepEqual([...D.descendants(doc,child.id)],[grandchild.id]);const shown=D.visible(doc);A.equal(shown.nodes.some(n=>n.id===grandchild.id),false);A.equal(shown.nodes.some(n=>n.id===external.id),true);A.equal(shown.edges.some(e=>e.from===grandchild.id),false);
 child.collapsed=false;A.equal(D.visible(doc).nodes.length,doc.nodes.length);
});

test('explicit layouts retain mixed edge semantics, labels and text and avoid node overlap',()=>{
 for(const kind of ['mindmap','flowchart']){
  const doc=D.create(kind);const parent=doc.nodes[1];D.addNode(doc,{parentId:parent.id,text:'说明分支',kind:'branch'});
  const edges=clone(doc.edges),text=doc.nodes.map(n=>n.text);D.layout(doc);A.deepEqual(doc.edges,edges);A.deepEqual(doc.nodes.map(n=>n.text),text);
  for(let i=0;i<doc.nodes.length;i++)for(let j=i+1;j<doc.nodes.length;j++){const a=doc.nodes[i],b=doc.nodes[j];A.ok(a.x+a.width<=b.x||b.x+b.width<=a.x||a.y+a.height<=b.y||b.y+b.height<=a.y);}
 }
});

test('a closed flow cycle and disconnected nodes produce finite bounded layout',()=>{
 const doc={version:1,title:'回路',kind:'flowchart',nodes:[],edges:[],view:{x:0,y:0,zoom:1}};
 const a=D.addNode(doc,{text:'甲'}),b=D.addNode(doc,{text:'乙'}),c=D.addNode(doc,{text:'丙'});D.addNode(doc,{text:'独立'});
 D.connect(doc,a.id,b.id);D.connect(doc,b.id,c.id);D.connect(doc,c.id,a.id);D.layout(doc);
 A.ok(doc.nodes.every(n=>Number.isFinite(n.x)&&Number.isFinite(n.y)));A.equal(doc.edges.length,3);A.doesNotThrow(()=>D.normalize(doc));
});

test('all explicit port combinations produce finite geometry at shape boundaries',()=>{
 const doc=D.create('flowchart'),from=doc.nodes[1],to=doc.nodes[2];
 for(const kind of ['branch','flow'])for(const fromPort of ['auto','left','right','top','bottom'])for(const toPort of ['auto','left','right','top','bottom']){
  const g=D.geometry(doc,{from:from.id,to:to.id,kind,fromPort,toPort});A.ok(Number.isFinite(g.labelX)&&Number.isFinite(g.labelY));A.doesNotMatch(g.d,/NaN|Infinity|undefined/);A.ok(g.start.x===from.x||g.start.x===from.x+from.width||g.start.y===from.y||g.start.y===from.y+from.height);A.ok(g.end.x===to.x||g.end.x===to.x+to.width||g.end.y===to.y||g.end.y===to.y+to.height);
 }
});

test('full graph bounds include offscreen nodes, loop detours and long edge labels',()=>{
 const doc=D.create('flowchart');doc.view={x:999,y:-500,zoom:0.2};const last=doc.nodes.at(-1);last.x=2500;last.y=-700;
 doc.edges[0].label='完整的流程连线文字'.repeat(4);const area=D.bounds(doc);A.ok(area.x+area.width>=last.x+last.width);A.ok(area.y<=last.y);
 for(const e of doc.edges)for(const p of D.geometry(doc,e).points)A.ok(p.x>=area.x&&p.x<=area.x+area.width&&p.y>=area.y&&p.y<=area.y+area.height);
});

test('SVG exports all content independent of viewport and collapse without script injection',()=>{
 const doc=D.create('mindmap','中文 & <图>');doc.nodes[0].collapsed=true;doc.nodes[1].x=4000;doc.nodes[1].text='<script>alert("x")</script>\n第二行';doc.edges[0].label='<img onerror="x">';
 const svg=D.svg(doc),before=svg;doc.view={x:100,y:300,zoom:0.1};A.equal(D.svg(doc),before);
 A.match(svg,/xmlns="http:\/\/www.w3.org\/2000\/svg"/);A.match(svg,/&lt;script&gt;/);A.doesNotMatch(svg,/<script|<img|foreignObject|https:\/\//);A.match(svg,/第二行/);A.match(svg,/&lt;img onerror=&quot;x&quot;&gt;/);A.equal((svg.match(/<g>/g)||[]).length,doc.nodes.length);
 const [x,y,w,h]=svg.match(/viewBox="([^"]+)"/)[1].split(' ').map(Number);A.ok(x+w>=4180&&h>0);A.ok(Number.isFinite(y));
});

test('SVG uses shape paths, multiline text and arrowheads; search outline includes all labels',()=>{
 const doc=D.create('flowchart');doc.nodes[1].text='整理方案\n核对数据';doc.nodes[1].height=96;const svg=D.svg(doc);
 A.match(svg,/<ellipse/);A.match(svg,/<rect/);A.match(svg,/<tspan[^>]*>整理方案<\/tspan>/);A.match(svg,/<tspan[^>]*>核对数据<\/tspan>/);A.match(svg,/<tspan[^>]*>需要调整？<\/tspan>/);A.match(svg,/marker-end="url\(#edge-arrow\)"/);A.match(D.outline(doc),/整理方案\n核对数据/);A.match(D.outline(doc),/需要调整？/);A.match(D.outline(doc),/否\n是/);
});

test('the released v1 mixed canvas migrates losslessly to v2 without rewriting layout or connections',()=>{
 const node=(id,text,x,y,shape,color)=>({id,text,x,y,width:211,height:123,shape,color,collapsed:false});
 const old={version:1,title:'下午发布的图示',kind:'mindmap',view:{x:237.5,y:-83,zoom:.64},nodes:[
  {...node('root','季度计划\n"复盘" & <方案>',-83,56,'rounded','purple'),collapsed:true},
  node('note','项目推进',226,56,'rect','gray'),node('choice','是否完成？',535,180,'diamond','orange'),node('end','完成',720,480,'ellipse','blue')
 ],edges:[
  {id:'branch',from:'root',to:'note',kind:'branch',label:'主线',fromPort:'right',toPort:'left'},
  {id:'feedback',from:'note',to:'root',kind:'flow',label:'保留反馈',fromPort:'top',toPort:'top'},
  {id:'nested',from:'note',to:'choice',kind:'branch',label:'判断',fromPort:'bottom',toPort:'top'},
  {id:'finish',from:'choice',to:'end',kind:'flow',label:'是',fromPort:'right',toPort:'left'}
 ]},before=clone(old);
 const migrated=D.decode(D.LEGACY_PREFIX+'\n'+JSON.stringify(old));
 A.equal(migrated.version,2);A.equal(migrated.kind,'mindmap');A.deepEqual(migrated.view,old.view);A.deepEqual(migrated.edges,old.edges);
 A.deepEqual(migrated.nodes.map(({kind,...n})=>n),old.nodes);A.deepEqual(migrated.nodes.map(n=>n.kind),['topic','topic','decision','end']);
 A.deepEqual(old,before);A.deepEqual(D.normalize(migrated),migrated);A.deepEqual(D.decode(D.encode(migrated)),migrated);A.ok(D.encode(migrated).startsWith(D.PREFIX));
 old.kind='flowchart';const flow=D.normalize(old);A.deepEqual(flow.nodes.map(n=>n.kind),['note','note','decision','end']);A.deepEqual(flow.edges,old.edges);
});

test('all semantic nodes and task references round-trip; source-of-truth task state is never normalized into the document',()=>{
 const doc=D.create('mindmap');doc.nodes=[];doc.edges=[];
 for(const kind of D.NODE_KINDS)D.addNode(doc,{nodeKind:kind,...(kind==='task'?{taskId:'task-existing',text:'已有任务'}:{})});
 const task=doc.nodes.find(n=>n.kind==='task');A.equal(task.taskId,'task-existing');A.equal(task.shape,'rounded');A.ok(task.height>=88);
 const second=D.addNode(doc,{nodeKind:'task',taskId:'task-existing',text:'同一任务另一处引用'});A.notEqual(second.id,task.id);
 A.deepEqual(D.decode(D.encode(doc)),doc);
 task.taskStatus='完成';task.taskMissing=false;task.taskTrashed=false;
 const clean=D.normalize(doc);A.equal('taskStatus' in clean.nodes.find(n=>n.id===task.id),false);A.equal('taskMissing' in clean.nodes.find(n=>n.id===task.id),false);A.equal('taskTrashed' in clean.nodes.find(n=>n.id===task.id),false);
 const count=doc.nodes.length;A.throws(()=>D.addNode(doc,{nodeKind:'task'}),/选择.*任务/);A.equal(doc.nodes.length,count);
 const missing=clone(clean);delete missing.nodes.find(n=>n.kind==='task').taskId;A.throws(()=>D.normalize(missing),/ID/);
 const invalid=clone(clean);invalid.nodes[0].kind='unsupported';A.throws(()=>D.normalize(invalid),/节点类型/);
 const stray=clone(clean);stray.nodes[0].taskId='task-existing';A.throws(()=>D.normalize(stray),/只有任务节点/);
});

test('condition, relation and self-loop coexist with branches without introducing task hierarchy',()=>{
 const doc=D.create(),[root,a,b]=doc.nodes;
 D.connect(doc,a.id,b.id,{kind:'condition',label:'已批准'});
 D.connect(doc,b.id,a.id,{kind:'relation',label:'参考'});
 const loop=D.connect(doc,a.id,a.id,{kind:'loop',label:'重试'});
 A.deepEqual(D.decode(D.encode(doc)),doc);A.equal(D.descendants(doc,a.id).size,0);
 for(const kind of ['branch','flow','condition','relation'])A.throws(()=>D.connect(doc,b.id,b.id,{kind}),/另一个节点/);
 A.throws(()=>D.connect(doc,a.id,a.id,{kind:'loop'}),/已经连接/);
 for(const kind of ['branch','flow','condition','relation']){const bad=clone(doc);bad.edges.find(e=>e.id===loop.id).kind=kind;A.throws(()=>D.normalize(bad),/只有回路/);}
 const badKind=clone(doc);badKind.edges[0].kind='unsupported';A.throws(()=>D.normalize(badKind),/连线类型/);
 const branchCycle=clone(doc);branchCycle.edges.push({id:'cycle',from:b.id,to:root.id,kind:'branch',label:'',fromPort:'auto',toPort:'auto'});A.throws(()=>D.normalize(branchCycle),/循环/);
 const view=clone(doc.view);D.layout(doc);A.deepEqual(doc.view,view);A.ok(doc.nodes.every(n=>Number.isFinite(n.x)&&Number.isFinite(n.y)));
 D.removeNodes(doc,[a.id]);A.equal(doc.edges.some(e=>e.from===a.id||e.to===a.id),false);A.doesNotThrow(()=>D.normalize(doc));
});

test('self-loops route outside their node at every port pair and stay inside exported graph bounds',()=>{
 const doc=D.create(),n=doc.nodes[1];
 for(const fromPort of ['auto','left','right','top','bottom'])for(const toPort of ['auto','left','right','top','bottom']){
  const edge={id:'self',from:n.id,to:n.id,kind:'loop',label:'反复尝试',fromPort,toPort},g=D.geometry(doc,edge);
  A.doesNotMatch(g.d,/NaN|Infinity|undefined/);A.ok(g.points.length>=5);A.ok(g.points.some(p=>p.x<n.x||p.x>n.x+n.width||p.y<n.y||p.y>n.y+n.height));
  A.ok(Number.isFinite(g.labelX)&&Number.isFinite(g.labelY));
  const area=D.bounds({...doc,edges:[edge]});for(const p of g.points)A.ok(p.x>=area.x&&p.x<=area.x+area.width&&p.y>=area.y&&p.y<=area.y+area.height);
 }
});

test('export applies explicit line styles and resolves task status without losing missing references',()=>{
 const doc=D.create(),task=D.addNode(doc,{nodeKind:'task',taskId:'task-a',text:'完成发布'}),other=doc.nodes[1];
 task.taskStatus='完成';const relation=D.connect(doc,task.id,other.id,{kind:'relation',label:'资料'});relation.pattern='dash';relation.arrow='both';D.connect(doc,other.id,task.id,{kind:'condition',label:'通过'});D.connect(doc,task.id,task.id,{kind:'loop',label:'再检查'});
 let svg=D.svg(doc);A.match(svg,/stroke-dasharray="6 5"/);A.match(svg,/marker-start="url\(#edge-arrow\)"/);A.match(svg,/>通过<\/text>/);A.match(svg,/>再检查<\/text>/);A.match(svg,/>完成<\/text>/);A.match(D.outline(doc),/完成发布 · 完成/);
 task.taskMissing=true;task.taskTrashed=true;svg=D.svg(doc);A.match(svg,/任务已在回收站/);A.match(D.outline(doc),/完成发布 · 任务已在回收站/);
 task.taskTrashed=false;A.match(D.outline(doc),/完成发布 · 任务已移除/);A.equal(task.taskId,'task-a');
});

test('future marked diagrams and malformed legacy nodes fail clearly rather than becoming Markdown',()=>{
 A.equal(D.isDiagram('<!--oneday-diagram:99-->\n{}'),true);A.throws(()=>D.decode('<!--oneday-diagram:99-->\n{}'),/版本/);
 const legacy=D.create('flowchart');legacy.version=1;legacy.nodes[0].text=null;A.throws(()=>D.normalize(legacy),/节点文字/);
});

test('node annotations survive reopening and reject invalid dates',()=>{
 const doc=D.create('mindmap');
 const node=doc.nodes[0];
 node.people=['林','周'];
 node.when='2026-12-11T15:00';
 const reopened=D.decode(D.encode(doc));
 A.deepEqual(reopened.nodes[0].people,['林','周']);
 A.equal(reopened.nodes[0].when,'2026-12-11T15:00');
 node.when='2026-02-30';
 A.throws(()=>D.decode(D.encode(doc)),/时间点无效/);
});


test('summarizing the same or expanded selection reuses its summary and preserves its content and edges',()=>{
 const doc={...D.create(),nodes:[],edges:[]};
 const ids=['1','2','3','4','5','6'].map((label,index)=>D.addNode(doc,{text:label,x:index*200,y:index*80}).id);
 const summary=D.addSummary(doc,ids.slice(0,3));
 summary.text='合同准备';
 const edge=D.connect(doc,summary.id,ids[4]);
 const unrelated=D.addSummary(doc,ids.slice(4));
 A.equal(D.addSummary(doc,ids.slice(0,3).reverse()),summary);
 A.equal(D.addSummary(doc,ids.slice(0,4)),summary);
 A.deepEqual(doc.summaries,{[summary.id]:ids.slice(0,4),[unrelated.id]:ids.slice(4)});
 A.equal(doc.nodes.length,8);
 A.equal(summary.text,'合同准备');
 A.equal(doc.edges[0],edge);
 A.equal(D.summaryBraces(doc).length,2);
 A.deepEqual(D.decode(D.encode(doc)),doc);
});

test('a physical connection is found in either direction and reattaching an endpoint cannot duplicate it',()=>{
 const doc={...D.create(),nodes:[],edges:[]};
 const [a,b,c]=[0,320,640].map(x=>D.addNode(doc,{x,y:0}));
 const existing=D.connect(doc,a.id,b.id,{kind:'branch'});
 const moving=D.connect(doc,b.id,c.id,{kind:'flow'});
 A.equal(D.edgeBetween(doc,a.id,b.id),existing);
 A.equal(D.edgeBetween(doc,b.id,a.id),existing);
 A.equal(D.edgeBetween(doc,a.id,c.id),undefined);
 A.throws(()=>D.reconnect(doc,moving,'to',a.id,'right'),/已经连接/);
 A.deepEqual(doc.edges,[existing,moving]);
 A.equal(moving.to,c.id);
});

test('inserting and deleting a node restores the original line after the canvas is saved',()=>{
 for(const kind of ['branch','condition','loop']){
  const doc={...D.create(),nodes:[],edges:[]};
  const a=D.addNode(doc,{x:0,y:0}),b=kind==='loop'?a:D.addNode(doc,{x:380,y:0});
  const edge=D.connect(doc,a.id,b.id,{kind,label:'确认',fromPort:'right',toPort:kind==='loop'?'top':'left'});
  Object.assign(edge,{route:'curve',pattern:'dash',arrow:'both'});
  const original=clone(doc),inserted=D.insertOnEdge(doc,edge,{x:280,y:32});
  A.deepEqual(doc.edges.map(line=>[line.from,line.to,line.kind,line.route,line.pattern,line.arrow,line.label]),[
   [a.id,inserted.id,kind,'curve','dash','both','确认'],
   [inserted.id,b.id,kind,'curve','dash','both','']
  ]);
  const saved=D.decode(D.encode(doc));
  A.deepEqual(saved.nodes.at(-1).insertedOnEdge,doc.edges.map(line=>line.id));
  const extra=D.addNode(saved,{x:380,y:180});
  D.connect(saved,inserted.id,extra.id);
  D.removeNodes(saved,[inserted.id]);
  A.deepEqual(saved.edges,original.edges);
  A.equal(saved.nodes.at(-1),extra);
  D.removeNodes(saved,[extra.id]);
  A.deepEqual(saved,original);
 }
});

test('removing several inserted nodes joins the chain without adding a duplicate existing connection',()=>{
 const doc={...D.create(),nodes:[],edges:[]};
 const a=D.addNode(doc,{x:0,y:0}),b=D.addNode(doc,{x:720,y:0});
 const edge=D.connect(doc,a.id,b.id);
 const first=D.insertOnEdge(doc,edge,{x:355,y:32});
 const second=D.insertOnEdge(doc,edge,{x:270,y:32});
 D.removeNodes(doc,[first.id,second.id]);
 A.deepEqual(doc.edges,[edge]);
 A.equal(edge.to,b.id);
 const third=D.insertOnEdge(doc,edge,{x:355,y:32});
 const reverse=D.connect(doc,b.id,a.id);
 D.removeNodes(doc,[third.id]);
 A.deepEqual(doc.edges,[reverse]);
});

test('rounded nodes keep circular corners across aspect ratios and SVG exports',()=>{
 const doc=D.create(),node=doc.nodes[0];
 for(const [width,height] of [[176,62],[560,60],[100,360]]){
  Object.assign(node,{shape:'rounded',width,height});
  const expected='width="'+width+'" height="'+height+'" rx="16" ry="16"';
  A.ok(D.nodeShape(node).includes(expected));
  A.ok(D.svg(doc).includes(expected));
 }
 A.match(D.nodeShape({...node,shape:'rect'}),/rx="0" ry="0"/);
});

function assertClearPath(points,nodes){
 for(const [i,p] of points.slice(1).entries()){
  const q=points[i];
  A.ok(p.x===q.x||p.y===q.y,'all segments are orthogonal');
  for(const n of nodes){
   const crosses=Math.max(p.x,q.x)>n.x&&Math.min(p.x,q.x)<n.x+n.width&&
    Math.max(p.y,q.y)>n.y&&Math.min(p.y,q.y)<n.y+n.height;
   A.ok(!crosses,'path '+JSON.stringify(points)+' enters '+n.text);
  }
 }
}

test('automatic ports use the open gap even when wide nodes are offset',()=>{
 const doc={nodes:[],edges:[]},a=D.addNode(doc,{x:0,y:0}),b=D.addNode(doc,{x:154,y:100});
 const edge=D.connect(doc,a.id,b.id);
 const g=D.geometry(doc,edge);
 A.equal(g.start.y,a.height);A.equal(g.end.y,b.y);
 A.equal(g.points.length,4);assertClearPath(g.points,doc.nodes);
 b.x=0;
 A.equal(D.geometry(doc,edge).points.length,2);
});

test('orthogonal routing clears obstacles, both hosts and tight turns for every fixed side pair',()=>{
 const doc={nodes:[],edges:[]};
 const [a,b]=[[0,0],[580,0],[270,0],[235,-108],[295,108],[-34,126],[585,-123]].map(([x,y],i)=>D.addNode(doc,{text:String(i),x,y}));
 const edge=D.connect(doc,a.id,b.id,{pattern:'dash',label:'检查'});
 const ports=['top','right','bottom','left'];
 for(const fromPort of ports)for(const toPort of ports){
  Object.assign(edge,{fromPort,toPort});
  const original=clone(edge),g=D.geometry(doc,edge);
  assertClearPath(g.points,doc.nodes);
  A.deepEqual(edge,original);
  A.deepEqual(g,D.geometry(doc,edge));
  A.ok(D.svg(doc).includes(g.d));
 }
});

test('split and merge ports are ordered by position and obstacle routes update after moving a node',()=>{
 const doc={nodes:[],edges:[]};
 const [start,end,...branches]=[[0,0],[700,0],[325,135],[325,0],[325,-135]].map(([x,y],i)=>D.addNode(doc,{x,y,text:String(i)}));
 const inputs=[],outputs=[];
 for(const node of branches){
  inputs.push(D.connect(doc,start.id,node.id));outputs.push(D.connect(doc,node.id,end.id));
 }
 const routes=D.routingContext(doc);
 for(const edges of [inputs,outputs]){
  const points=edges.map(e=>D.geometry(doc,e,routes)[edges===inputs?'start':'end'].y);
  A.ok(points[2]<points[1]&&points[1]<points[0]);
 }
 for(const edge of doc.edges)assertClearPath(D.geometry(doc,edge,routes).points,doc.nodes);
 doc.edges=[];
 const bypass=D.connect(doc,start.id,end.id);
 const path=D.geometry(doc,bypass).points;
 A.ok(path.length>2);assertClearPath(path,doc.nodes);
 branches[1].y=250;
 A.equal(D.geometry(doc,bypass).points.length,2);
});

test('dropping in a narrow empty gap clears the entire node footprint without moving its neighbours',()=>{
 const doc={nodes:[],edges:[]},source=D.addNode(doc,{x:0,y:0}),block=D.addNode(doc,{x:298,y:0});
 const before=clone(doc.nodes);
 const node=D.connectAtDrop(doc,{...source,port:'right',edgeKind:'flow'},{x:260,y:32},{nodeKind:'topic'});
 A.deepEqual(doc.nodes.slice(0,2),before);
 A.ok(node.x>block.x+block.width);
 assertClearPath(D.geometry(doc,doc.edges[0]).points,doc.nodes);
});

test('a long dashed link bypasses a fork on the outside instead of crossing the join',()=>{
 const doc={nodes:[],edges:[]};
 const [a,b,c,d,e]=[[0,0],[-124,140],[124,140],[0,280],[0,420]].map(([x,y])=>D.addNode(doc,{x,y}));
 for(const [from,to] of [[a,b],[a,c],[b,d],[c,d],[d,e]])D.connect(doc,from.id,to.id,{fromPort:'bottom',toPort:'top'});
 const note=D.connect(doc,a.id,e.id,{fromPort:'bottom',toPort:'top',pattern:'dash',label:'同步准备'});
 const {points}=D.geometry(doc,note);
 assertClearPath(points,doc.nodes);
 A.ok(points.some(p=>p.x<b.x||p.x>c.x+c.width));
 A.ok(points[0].x<D.geometry(doc,doc.edges[0]).start.x);
 A.equal(note.pattern,'dash');
});

test('SVG keeps a two-line title and escapes the visible contact and date',()=>{
 const doc=D.create(),[root,child]=doc.nodes;
 root.text='核实合同附件与签字页';
 Object.assign(child,{height:112,people:['甲&乙'],when:'2026-12-16T10:30'});
 const svg=D.svg(doc);
 A.doesNotMatch(svg,/…/);
 A.match(svg,/甲&amp;乙/);
 A.match(svg,/2026-12-16 10:30/);
});
