/* Canvas nodes reference the original task repository; graph history never owns task state. */
(function(root,factory){
 if(typeof module==='object'&&module.exports)module.exports=factory(require('./core.js'));
 else root.OneDayDiagramTasks=factory(root.OneDayLiteCore);
})(typeof window!=='undefined'?window:this,function(C){
'use strict';

function summary(row){
 return{id:C.id(row),title:row['任务标题']||'未命名任务',body:row['任务详情']||'',status:row['任务状态']||C.STATUS[0],missing:!!row['回收站'],trashed:!!row['回收站']};
}

function resolve(node,row){
 if(node.kind!=='task')return null;
 return row?summary(row):{id:node.taskId,title:node.text||'未命名任务',body:'',status:'',missing:true,trashed:false};
}

function project(doc,tasks){
 const byId=new Map(tasks.map(row=>[C.id(row),row]));
 return{...doc,view:{...doc.view},edges:doc.edges.map(edge=>({...edge})),nodes:doc.nodes.map(node=>{
  const task=resolve(node,byId.get(node.taskId));
  return task?{...node,text:task.title,taskStatus:task.status,taskMissing:task.missing,taskTrashed:task.trashed}:{...node};
 })};
}

function createBridge({store,changeStatus,chooseDetails}){
 const creations=new Map();
 const current=node=>resolve(node,store.get('tasks',node.taskId));
 function available(task){if(task.missing)throw Error(task.trashed?'任务已在回收站，请先恢复。':'任务已不存在，请选择其他任务。');return task;}
 function link(node,taskId){
  const task=available(current({kind:'task',taskId,text:node.text}));
  node.kind='task';node.taskId=task.id;node.text=task.title;return task;
 }
 function unlink(node){
  const task=current(node);if(!task)return;
  node.text=task.title;node.kind='note';delete node.taskId;
 }
 function createFromNode(node,parent){
  if(node.kind==='task')return Promise.resolve().then(()=>available(current(node)));
  let attempt=creations.get(node.id);
  if(attempt?.complete)return Promise.resolve().then(()=>available(current({kind:'task',taskId:attempt.taskId,text:node.text})));
  if(attempt?.flight)return attempt.flight;
  if(!attempt){
   if(!node.text.trim())return Promise.reject(Error('先写下任务内容。'));
   attempt={intent:{title:C.taskTitle(node.text),body:node.text,...(parent?{parent}:{})},flight:null,taskId:'',base:null,update:null,complete:false};creations.set(node.id,attempt);
  }
  // The original intent survives a network retry, matching the cloud bridge's pending request.
  // A second click shares this flight instead of adding the same node as another task.
  attempt.flight=(async()=>{
   let row=attempt.base;
   if(!attempt.taskId){
    if(chooseDetails&&!attempt.intent.priority){const details=await chooseDetails(attempt.intent.title);if(!details){creations.delete(node.id);return null;}Object.assign(attempt.intent,details);}
    const resumed=await store.resumeTaskCreation(attempt.intent);
    row=resumed||await store.createTask(attempt.intent,{intent:attempt.intent});
    attempt.taskId=C.id(row);attempt.base=row;
   }else available(current({kind:'task',taskId:attempt.taskId,text:node.text}));
   // Recover the original creation first, then save text edited before retrying.
   // Keep the confirmed ID and base if this update fails, so retry cannot create another task.
   for(;;){
    if(!attempt.update){
     const body=node.text,title=C.taskTitle(body);if(!body.trim())throw Error('先写下任务内容。');
     if(row['任务标题']===title&&row['任务详情']===body)break;
     attempt.update={title,body};
    }
    const {title,body}=attempt.update;
    row=await store.patch('tasks',attempt.taskId,{'任务标题':{text:title},'任务详情':{text:body}},attempt.base);attempt.base=row;attempt.update=null;
   }
   attempt.complete=true;return summary(row);
  })().finally(()=>{attempt.flight=null;});
  return attempt.flight;
 }
 return{
  list(query=''){
   const text=query.trim().toLocaleLowerCase();
   return store.data.tasks.filter(row=>!row['回收站']).map(summary).filter(task=>!text||(task.title+'\n'+task.body).toLocaleLowerCase().includes(text));
  },
  resolve:current,
  project:doc=>project(doc,store.data.tasks),
  link,unlink,createFromNode,
  setStatus(taskId,next){available(current({kind:'task',taskId,text:''}));return changeStatus(taskId,next);}
 };
}

return{createBridge,project};
});
