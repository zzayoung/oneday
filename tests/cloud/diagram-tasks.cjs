'use strict';
const {test}=require('node:test');
const A=require('node:assert/strict');
const C=require('../../src/lite/core.js');
const Store=require('../../src/lite/store.js');
const Cloud=require('../../src/lite/cloud.js');
const D=require('../../src/lite/diagram-core.js');
const T=require('../../src/lite/diagram-tasks.js');
const clone=value=>JSON.parse(JSON.stringify(value));

async function setup(initial=[]){
 const rows=Object.fromEntries(Object.keys(Store.IDS).map(key=>[key,[]]));rows.tasks=clone(initial);
 const table=id=>Object.keys(Store.IDS).find(key=>Store.IDS[key]===id),writes=[];let seq=0;
 const db={kind:'sites',taskFields:['预计时长','允许并行','最后期限'],
  async query(p){return{results:clone(rows[table(p.databaseId)]),hasMore:false};},
  async getRecord(p){return clone(rows[table(p.databaseId)].find(row=>row._id===p.recordId)||null);},
  async addRecord(p){const row={_id:'created-'+(++seq),_version:1,...Object.fromEntries(Object.entries(p.properties).map(([key,value])=>[key,C.value(value)]))};rows[table(p.databaseId)].push(row);writes.push(p);return clone(row);},
  async updateRecord(p){const row=rows[table(p.databaseId)].find(row=>row._id===p.recordId);A.equal(p.expectedVersion,row._version);Object.assign(row,Object.fromEntries(Object.entries(p.properties).map(([key,value])=>[key,C.value(value)])));row._version++;writes.push(p);return clone(row);}
 };
 const store=Store.createStore(db);await store.read();
 const calls=[];const bridge=T.createBridge({store,changeStatus:(id,next)=>{calls.push([id,next]);return store.setStatus(id,next,new Date().toISOString(),store.get('tasks',id));}});
 return{rows,writes,db,store,bridge,calls};
}

const task={_id:'t1',_version:1,'任务标题':'发布检查','任务详情':'发布检查\n核对清单','任务状态':'进行中','状态开始时间':new Date(Date.now()-3600000).toISOString(),'回收站':false};
function graph(){return{version:2,title:'工作流',kind:'mindmap',view:{x:0,y:0,zoom:1},nodes:[{id:'a',kind:'task',taskId:'t1',text:'旧标题',x:0,y:0,width:220,height:96,shape:'rounded',color:'gray',collapsed:false},{id:'b',kind:'task',taskId:'t1',text:'旧标题',x:300,y:0,width:220,height:96,shape:'rounded',color:'gray',collapsed:false},{id:'c',kind:'note',text:'其他想法',x:0,y:200,width:180,height:64,shape:'rounded',color:'gray',collapsed:false}],edges:[]};}

test('canvas creation adds an original unscheduled task, retaining full Markdown body',async()=>{
 const {bridge,rows,store}=await setup(),node={id:'new-node',kind:'note',text:'## 发布检查\n- [ ] 核对数据'};
 const created=await bridge.createFromNode(node);
 A.equal(created.title,'发布检查');A.equal(created.id,rows.tasks[0]._id);
 A.equal(rows.tasks[0]['任务详情'],node.text);A.equal(rows.tasks[0]['任务状态'],C.STATUS[0]);
 A.equal(rows.tasks[0]['任务类型'],'主任务');A.equal(rows.tasks[0]['计划开始时间'],undefined);A.equal(rows.tasks[0]['父任务ID'],undefined);
 A.equal(store.get('tasks',created.id)['任务标题'],'发布检查');A.equal(node.kind,'note');A.equal(node.taskId,undefined);
 bridge.link(node,created.id);A.equal(node.kind,'task');A.equal(node.taskId,created.id);A.equal(node.text,'发布检查');
});

test('double creation shares a request and retained node intent never adds a second task',async()=>{
 const {bridge,rows,db}=await setup(),node={id:'same-node',kind:'topic',text:'检查发布'},add=db.addRecord;
 let release;const pending=new Promise(resolve=>release=resolve);db.addRecord=async p=>{await pending;return add(p);};
 const first=bridge.createFromNode(node),second=bridge.createFromNode(node);A.equal(first,second);release();
 const [a,b]=await Promise.all([first,second]);A.equal(a.id,b.id);A.equal(rows.tasks.length,1);
 node.text='编辑后保留的节点';A.equal((await bridge.createFromNode(node)).id,a.id);A.equal(rows.tasks.length,1);
});

test('two references show live title and status without changing the stored graph or its history',async()=>{
 const {bridge,store,rows}=await setup([task]),doc=graph(),before=JSON.stringify(doc),undo=clone(doc);
 await store.patch('tasks','t1',{'任务标题':{text:'新版发布检查'}},store.get('tasks','t1'));
 const projected=bridge.project(doc);A.deepEqual(projected.nodes.slice(0,2).map(node=>node.text),['新版发布检查','新版发布检查']);
 await bridge.setStatus('t1','完成');
 A.deepEqual(bridge.project(undo).nodes.slice(0,2).map(node=>node.taskStatus),['完成','完成']);
 A.equal(rows.logs.length,1);A.equal(rows.logs[0]['状态'],'进行中');A.equal(rows.logs[0]['任务ID'],'t1');
 A.equal(JSON.stringify(doc),before);A.equal(doc.nodes[0].taskStatus,undefined);A.equal(doc.nodes[0].text,'旧标题');
 A.equal(rows.tasks[0]['任务进度'],100);
});

test('canvas status goes through the supplied original UI action and paints optimistic state immediately',async()=>{
 const {bridge,store,db,calls}=await setup([task]),read=db.getRecord;let release;
 const wait=new Promise(resolve=>release=resolve);db.getRecord=async p=>{await wait;return read(p);};
 const pending=bridge.setStatus('t1','暂停');
 A.deepEqual(calls,[['t1','暂停']]);A.equal(bridge.resolve(graph().nodes[0]).status,'暂停');
 release();await pending;A.equal(store.get('tasks','t1')['任务状态'],'暂停');
});

test('a failed status change rolls back every reference through Store rather than graph history',async()=>{
 const {bridge,db}=await setup([task]);db.getRecord=async()=>{throw Error('读取失败');};
 const pending=bridge.setStatus('t1','完成');A.equal(bridge.project(graph()).nodes[1].taskStatus,'完成');
 await A.rejects(pending,/读取失败/);A.deepEqual(bridge.project(graph()).nodes.slice(0,2).map(node=>node.taskStatus),['进行中','进行中']);
});

test('unlink and delete affect only canvas nodes and preserve real tasks and logs',async()=>{
 const {bridge,rows,store}=await setup([{...task,'任务状态':'暂停'}]),doc=graph();
 await store.patch('tasks','t1',{'任务标题':{text:'已更新的任务'}},store.get('tasks','t1'));
 bridge.unlink(doc.nodes[0]);A.equal(doc.nodes[0].kind,'note');A.equal(doc.nodes[0].text,'已更新的任务');A.equal(doc.nodes[0].taskId,undefined);
 D.removeNodes(doc,['b']);A.equal(rows.tasks.length,1);A.equal(rows.tasks[0]['回收站'],false);A.equal(rows.logs.length,0);
});

test('trashed and missing tasks retain distinct unavailable references and can recover after restore',async()=>{
 const {bridge,rows,store}=await setup([{...task,'任务状态':'暂停'}]),doc=graph();
 await store.trashTask('t1');A.equal(bridge.list().length,0);
 const trashed=bridge.project(doc).nodes[0];A.equal(trashed.text,'发布检查');A.equal(trashed.taskMissing,true);A.equal(trashed.taskTrashed,true);
 A.throws(()=>bridge.setStatus('t1','完成'),/回收站/);A.throws(()=>bridge.link(doc.nodes[2],'t1'),/回收站/);
 await store.restoreTask('t1');A.equal(bridge.resolve(doc.nodes[0]).missing,false);
 rows.tasks=[];await store.read();const missing=bridge.project(doc).nodes[0];A.equal(missing.text,'旧标题');A.equal(missing.taskMissing,true);A.equal(missing.taskTrashed,false);A.equal(doc.nodes.length,3);
 A.throws(()=>bridge.link(doc.nodes[2],'t1'),/不存在/);
});

test('task search uses actual titles and body while excluding the recycle bin',async()=>{
 const {bridge}=await setup([task,{...task,_id:'t2','任务标题':'归档任务','回收站':true}]);
 A.deepEqual(bridge.list('核对').map(row=>row.id),['t1']);A.equal(bridge.list('不存在').length,0);A.equal(bridge.list().length,1);
});

test('network replay recovers one task and then preserves text edited before each retry',async()=>{
 const rows=Object.fromEntries(Object.keys(Store.IDS).map(key=>[key,[]])),replays=new Map(),requests=[],updates=[];let lost=2,lostUpdates=2,sequence=0;
 const db=Cloud.createDatabase({uuid:()=>`request-${++sequence}`,fetch:async(url,options={})=>{
  const path=new URL(url,'https://oneday.example').pathname.replace('/api/oneday','');
  if(path==='/revision')return Response.json({revision:'1'});
  const match=path.match(/^\/records\/(\w+)(?:\/([^/]+))?$/);A.ok(match,path);const key=match[1];
  if(options.method==='GET')return Response.json(match[2]?{record:clone(rows[key].find(row=>row._id===match[2]))}:{results:clone(rows[key]),hasMore:false});
  if(options.method==='PATCH'){
   const body=JSON.parse(options.body);updates.push(body);
   if(!replays.has(body.requestId)){const row=rows[key].find(row=>row._id===match[2]);A.equal(row._version,body.expectedVersion);Object.assign(row,Object.fromEntries(Object.entries(body.properties).map(([name,value])=>[name,C.value(value)])));row._version++;replays.set(body.requestId,clone(row));}
   if(lostUpdates-->0)throw Error('update response lost');
   return Response.json({record:clone(replays.get(body.requestId))});
  }
  const body=JSON.parse(options.body);requests.push(body);
  if(!replays.has(body.requestId)){const row={_id:body.recordId,_version:1,...Object.fromEntries(Object.entries(body.properties).map(([name,value])=>[name,C.value(value)]))};rows[key].push(row);replays.set(body.requestId,row);}
  if(lost-->0)throw Error('response lost');
  return Response.json({record:clone(replays.get(body.requestId))});
 }});
 const store=Store.createStore(db);await store.read();const bridge=T.createBridge({store,changeStatus:()=>{}}),node={id:'replayed-node',kind:'note',text:'提交版本\n原始步骤'};
 await A.rejects(bridge.createFromNode(node),/尚未确认/);A.equal(rows.tasks.length,1);A.equal(store.data.tasks.length,0);
 node.text='## 第二版\n保留重试前的新内容';await A.rejects(bridge.createFromNode(node),/暂时无法连接/);
 A.equal(rows.tasks.length,1);A.equal(rows.tasks[0]['任务详情'],node.text);A.equal(store.data.tasks.length,1);
 node.text='## 第三版\n再次编辑的内容';const result=await bridge.createFromNode(node);
 A.equal(rows.tasks.length,1);A.equal(result.title,'第三版');A.equal(result.body,'## 第三版\n再次编辑的内容');A.equal(new Set(requests.map(request=>request.requestId)).size,1);
 A.ok(updates.length>=3);A.equal(rows.tasks[0]['任务详情'],node.text);
 A.equal(store.data.tasks.length,1);bridge.link(node,result.id);A.equal(node.taskId,rows.tasks[0]._id);
 A.equal(node.text,'第三版');
});

test('creation retry preserves edited text without overwriting an external task edit',async()=>{
 const {bridge,rows,db}=await setup(),node={id:'conflicted-create',kind:'note',text:'原创建内容'},add=db.addRecord,update=db.updateRecord;
 db.addRecord=async p=>{const row=await add(p);node.text='本机最新内容';return row;};
 db.updateRecord=async()=>{throw Error('更新暂未保存');};
 await A.rejects(bridge.createFromNode(node),/更新暂未保存/);A.equal(rows.tasks.length,1);
 rows.tasks[0]['任务详情']='其他设备的内容';rows.tasks[0]._version++;db.updateRecord=update;
 await A.rejects(bridge.createFromNode(node),/其他设备已修改/);
 A.equal(rows.tasks.length,1);A.equal(rows.tasks[0]['任务详情'],'其他设备的内容');A.equal(node.text,'本机最新内容');A.equal(node.kind,'note');
});

test('blank task creation leaves both task and graph data untouched',async()=>{
 const {bridge,rows}=await setup(),node={id:'blank',kind:'note',text:'   '};
 await A.rejects(bridge.createFromNode(node),/先写下/);A.equal(rows.tasks.length,0);A.equal(node.kind,'note');
});

test('saved canvas reload preserves task references while exported titles and statuses remain current',async()=>{
 const {bridge,store}=await setup([task]),doc=graph(),note=await store.createNote(D.encode(doc),'记录');
 await store.patch('tasks','t1',{'任务标题':{text:'实际发布名称'}},store.get('tasks','t1'));
 await bridge.setStatus('t1','完成');await store.read();
 const stored=store.get('notes',C.id(note))['便签内容'],reopened=D.decode(stored),projected=bridge.project(reopened);
 A.equal(reopened.nodes[0].taskId,'t1');A.equal(reopened.nodes[1].taskId,'t1');A.equal(reopened.nodes[0].text,'旧标题');
 A.doesNotMatch(stored,/taskStatus|taskMissing|实际发布名称/);A.equal(D.normalize(projected).nodes[0].taskStatus,undefined);
 A.match(D.outline(projected),/实际发布名称 · 完成/);A.match(D.svg(projected),/实际发布名称/);A.match(D.svg(projected),/完成/);
 A.equal(reopened.nodes[1].x,300);A.equal(reopened.nodes.length,3);
});
