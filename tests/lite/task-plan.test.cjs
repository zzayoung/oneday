const test=require('node:test');
const assert=require('node:assert/strict');
const D=require('../../src/lite/diagram-core.js');
const P=require('../../src/lite/task-plan.js');

test('task text and canvas round-trip using the same node identities, positions and line styles',()=>{
 const input='# 合同复核\n\n等待原件。\n\n1. 准备草稿\n2. 复核盖章\n   - 相关方：小林、老王\n   - 时间点：周四';
 const {graph,prose}=P.read(input,P.fromTask('合同复核',''));
 assert.equal(graph.nodes[0].text,'合同复核');
 assert.deepEqual(graph.nodes[2].people,['小林','老王']);
 assert.equal(graph.nodes[2].whenText,'周四');
 assert.equal(prose,'等待原件。');
 const relation=graph.edges[0];
 Object.assign(relation,{route:'curve',pattern:'dash',arrow:'both',fromPort:'right',toPort:'left'});
 const group=D.addSummary(graph,graph.nodes.slice(1).map(node=>node.id));
 const converted=P.read(P.write(graph,prose).replace('# 合同复核','# 合同定稿'),graph);
 assert.equal(converted.graph.nodes[0].id,graph.nodes[0].id);
 assert.equal(converted.graph.nodes[0].text,'合同定稿');
 assert.deepEqual(converted.graph.edges,graph.edges);
 assert.deepEqual(converted.graph.summaries[group.id],graph.summaries[group.id]);
 assert.deepEqual(converted.graph.nodes.map(n=>[n.x,n.y]),graph.nodes.map(n=>[n.x,n.y]));
});

test('dragged edge ends at the new shape port and renders a short route',()=>{
 const doc=P.fromTask('核对',''),source=doc.nodes[0],drop={x:source.x+source.width+24,y:source.y+source.height/2};
 const node=D.connectAtDrop(doc,{...source,port:'right',edgeKind:'flow'},drop,{nodeKind:'decision'});
 const edge=doc.edges[0],route=D.geometry(doc,edge);
 assert.equal(edge.to,node.id);
 assert.deepEqual(route.end,drop);
 assert.ok(route.points.every(point=>point.y===drop.y));
 assert.deepEqual(D.lineStyle(edge),D.lineStyle({kind:'branch'}));
});

test('automatic layout puts mixed branches before their join, then redocks old ports',()=>{
 const doc=P.fromTask('合同',''),root=doc.nodes[0];
 const [a,b,c,d,e]=Array.from({length:5},()=>D.addNode(doc));
 const edges=[[root,a],[a,b],[a,d],[b,c],[c,d],[d,e]].map(([from,to],i)=>D.connect(doc,from.id,to.id,{kind:i===0?'branch':'flow',fromPort:'right',toPort:'left'}));
 const flow={...doc,kind:'flowchart'};
 D.layout(flow,{reroute:true});
 assert.ok(d.y>c.y);
 assert.ok(e.y>d.y);
 assert.ok(edges.every(wire=>wire.fromPort==='bottom'&&wire.toPort==='top'));
 assert.ok(D.geometry(doc,edges[2]).points.some(point=>point.x<b.x||point.x>b.x+b.width));
 D.layout(doc,{reroute:true});
 assert.ok(d.x>c.x);
 assert.ok(edges.every(wire=>wire.fromPort==='right'&&wire.toPort==='left'));
});

test('the summary brace is recalculated on move and layout, then removed with a missing member',()=>{
 const doc=P.fromTask('整理',''),root=doc.nodes[0],child=D.addNode(doc,{parentId:root.id});
 const summary=D.addSummary(doc,[root.id,child.id]);
 const before=D.summaryBraces(doc)[0].d;
 child.y+=300;
 assert.notEqual(D.summaryBraces(doc)[0].d,before);
 D.layout(doc,{reroute:true});
 assert.ok(summary.x>Math.max(root.x+root.width,child.x+child.width));
 assert.match(D.svg(doc),/stroke="#9780bc"/);
 D.removeNodes(doc,[child.id]);
 assert.deepEqual(D.summaryBraces(doc),[]);
});
