'use strict';
const {test}=require('node:test');
const A=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const C=require('../../src/lite/core.js');

const graph={version:1,title:'季度计划 <讨论>',kind:'mindmap',nodes:[{id:'n1',text:'筹备发布会',shape:'diamond',width:180}],edges:[],view:{x:9876,y:0,zoom:1}};
const encoded='<!--oneday-diagram:1-->\n'+JSON.stringify(graph);

function setup(notes=[{_id:'graph1','便签内容':encoded,'便签分类':'灵感','创建时间':'2026-12-09'}]){
 const calls={opened:[],previews:[],downloads:[]};
 const L={C,UI:{tab:'notes',noteFilter:'all'},$:()=>null,icon:name=>'['+name+']',tasks:()=>[],find:()=>null,tags:()=>[],body:()=>'',statusLabel:()=>'',planText:()=>'',dateText:()=>'',pill:()=>'',empty:title=>'<p>'+title+'</p>',toast(){},store:{data:{notes},get:(table,id)=>notes.find(n=>C.id(n)===id)},
  isDiagramNote:note=>!!note?.['便签内容']?.startsWith('<!--oneday-diagram:1-->'),
  diagramTitle:body=>JSON.parse(body.slice(body.indexOf('\n')+1)).title,
  diagramSearchText:body=>{const doc=JSON.parse(body.slice(body.indexOf('\n')+1));return [doc.title,...doc.nodes.map(n=>n.text)].join('\n');},
  diagramPreview:body=>{calls.previews.push(body);return '<svg data-diagram-thumbnail></svg><h3>'+C.esc(graph.title)+'</h3>';},
  openDiagram:id=>calls.opened.push(id),
  download:(...args)=>calls.downloads.push(args),
  dialog(options){calls.dialog=options;return {};}
 };
 const context={window:{OneDayLite:L},console};
 for(const file of ['views','dialogs','panels'])vm.runInNewContext(fs.readFileSync('src/lite/'+file+'.js','utf8'),context,{filename:file+'.js'});
 return {L,calls};
}

test('diagram records retain the existing category and expose a human title and preview',()=>{
 const {L,calls}=setup(),record=L.records()[0];
 A.equal(record.title,graph.title);A.equal(record.category,'灵感');A.equal(record.diagram,true);
 const html=L.renderNotes();
 A.match(html,/data-act="new-diagram" aria-label="新建画布"/);A.match(html,/画布<\/button>/);A.match(html,/data-act="open-note"/);
 A.match(html,/aria-label="打开 季度计划 &lt;讨论&gt;"/);A.match(html,/data-diagram-thumbnail/);
 A.doesNotMatch(html,/9876|"nodes"|oneday-diagram:1/);
 A.deepEqual(calls.previews,[encoded]);
 A.equal(L.recordCategories().some(([key])=>key==='图示'||key==='画布'),false);
});

test('an empty record category still offers drawing and the normal add-record action',()=>{
 const {L}=setup([]);const html=L.renderNotes();
 A.match(html,/data-act="new-diagram"/);A.match(html,/先记下来/);
});

test('opening a diagram routes directly to the canvas without mounting the Markdown editor',()=>{
 const {L,calls}=setup();L.openNote('graph1');
 A.deepEqual(calls.opened,['graph1']);A.equal(calls.dialog,undefined);
});

test('the diagram menu preserves pin, link and archive while removing JSON-to-task conversion',()=>{
 const {L,calls}=setup();L.noteMore('graph1');
 A.match(calls.dialog.body,/data-nchoice="pin"/);A.match(calls.dialog.body,/data-nchoice="link"/);A.match(calls.dialog.body,/data-nchoice="archive"/);
 A.doesNotMatch(calls.dialog.body,/data-nchoice="convert"/);
 const normal=setup([{_id:'n1','便签内容':'普通笔记','便签分类':'记录'}]);normal.L.noteMore('n1');
 A.match(normal.calls.dialog.body,/data-nchoice="convert"/);
});

test('search finds diagram node text and never treats coordinates or shape metadata as content',()=>{
 const {L,calls}=setup(),nodes={searchInput:{value:''},searchResults:{innerHTML:''},searchCount:{textContent:''}},handlers={};
 L.dialog=options=>{options.onMount({q:selector=>nodes[selector.slice(1)],qa:()=>[],on:(selector,type,handler)=>{handlers[selector+':'+type]=handler;},element:{addEventListener(){}},close:async()=>{}});return {};};
 L.openSearch();
 nodes.searchInput.value='发布会';handlers['#searchInput:input']();
 A.match(nodes.searchResults.innerHTML,/季度计划 &lt;讨论&gt;/);A.match(nodes.searchCount.textContent,/^1 项/);
 for(const query of ['9876','diamond','oneday-diagram','width']){nodes.searchInput.value=query;handlers['#searchInput:input']();A.match(nodes.searchCount.textContent,/^0 项/);}
 nodes.searchInput.value='季度计划';handlers['#searchInput:input']();
 handlers['#searchInput:keydown']({key:'Enter',preventDefault(){}});
 return new Promise(resolve=>setImmediate(resolve)).then(()=>A.deepEqual(calls.opened,['graph1']));
});

test('task Markdown export includes readable linked diagram content instead of internal JSON',()=>{
 const {L,calls}=setup();L.find=()=>({'任务标题':'工作计划','任务状态':'完成'});L.time=()=>({doing:0});L.notes=()=>L.store.data.notes;
 L.exportTask('task1');
 const exported=calls.downloads[0][1];A.match(exported,/季度计划 <讨论>/);A.match(exported,/筹备发布会/);A.doesNotMatch(exported,/"nodes"|9876|oneday-diagram:1/);
});

test('a Day Sheet linked diagram offers its escaped title as a direct canvas action',()=>{
 const notes=[{_id:'graph1','便签内容':encoded,'关联任务ID':'task1'},{_id:'plain','便签内容':'普通进展 <继续>','关联任务ID':'task1'}];
 const {L}=setup(notes),task={_id:'task1','任务标题':'任务','任务状态':'收集（未开始）','计划开始时间':'2026-12-09T09:00:00Z','计划截止时间':'2026-12-09T10:00:00Z'},handlers=new Map(),errors=[];
 L.tasks=()=>[task];L.find=id=>id==='task1'?task:null;L.notes=()=>notes;L.sort=rows=>rows;L.statusClass=()=>'';L.store.data.logs=[];L.store.data.links=[];L.store.subscribe=()=>()=>{};L.toast=message=>errors.push(message);
 const root={innerHTML:'',querySelector:()=>null,querySelectorAll:()=>[]},classes={add(){},remove(){}},header={append(){}},context={window:null,OneDayLite:L,OneDayLiteGestures:{bind:()=>({active:false})},console,setTimeout,clearTimeout,requestAnimationFrame:()=>1,cancelAnimationFrame(){},document:{createElement:()=>({setAttribute(){}})}};context.window=context;
 vm.runInNewContext(fs.readFileSync('src/lite/timeline.js','utf8'),context);
 const session={values:{'任务标题':'任务','任务详情':''},sync(){}};
 L.createDayDrafts=()=>({session:()=>session,releaseEditor(){},unbindWorklog(){},sync(){}});
 L.dialog=options=>{const api={root:{classList:classes},element:{classList:classes,addEventListener:(type,handler)=>handlers.set(type,handler)},q:selector=>selector==='.dialog-header'?header:root,qa:()=>[]};options.onMount(api);return api;};
 L.openDayTimeline('2026-12-09','task1');
 const button={dataset:{dayAction:'tab',tab:'logs'},closest:selector=>selector==='[data-day-action]'?button:null};handlers.get('click')({target:button});
 A.deepEqual(errors,[]);A.match(root.innerHTML,/aria-label="打开图示 季度计划 &lt;讨论&gt;"/);A.match(root.innerHTML,/data-act="open-note" data-id="graph1"/);
 A.match(root.innerHTML,/<p>普通进展 &lt;继续&gt;<\/p>/);A.doesNotMatch(root.innerHTML,/9876|oneday-diagram:1|"nodes"/);
});

test('work reports use readable diagram outlines and preserve ordinary note text',()=>{
 const D=require('../../src/lite/diagram-core.js'),R=require('../../src/lite/reports.js'),doc=D.create('mindmap','季度计划');doc.nodes[0].text='筹备发布会';
 const source=D.encode(doc),plain='普通进展\n第二行',data={tasks:[],logs:[],links:[],notes:[{_id:'diagram','便签内容':source,'便签分类':'灵感','创建时间':'2026-12-09T01:00:00Z'},{_id:'plain','便签内容':plain,'创建时间':'2026-12-09T00:00:00Z'}]};
 const report=R.buildReport(data,R.periodRange('week','2026-12-09'),Date.parse('2026-12-09T06:00:00Z'));
 A.equal(report.notes[0].body,D.outline(doc));A.equal(report.notes[1].body,plain);
 const markdown=R.reportMarkdown(report);A.match(markdown,/季度计划/);A.match(markdown,/筹备发布会/);A.doesNotMatch(markdown,/oneday-diagram:1|"nodes"|"shape"/);
 data.notes[0]['便签内容']='<!--oneday-diagram:1-->\n{invalid';
 A.doesNotThrow(()=>R.buildReport(data,report.range));A.match(R.buildReport(data,report.range).notes[0].body,/打开原记录核对/);
});

test('work reports resolve live task references without multiplying real task statistics',()=>{
 const D=require('../../src/lite/diagram-core.js'),R=require('../../src/lite/reports.js'),doc=D.create('mindmap','统一工作流');
 D.addNode(doc,{nodeKind:'task',taskId:'live-task',text:'旧任务名称'});
 D.addNode(doc,{nodeKind:'task',taskId:'live-task',text:'另一个旧名称'});
 const task={_id:'live-task','任务标题':'已核对的交付结果','任务状态':'完成','创建时间':'2026-12-09T01:00:00Z','状态开始时间':'2026-12-09T02:00:00Z','状态结束时间':'2026-12-09T02:00:00Z'};
 const body=D.encode(doc),data={tasks:[task],logs:[],links:[],notes:[{_id:'workflow','便签内容':body,'便签分类':'记录','创建时间':'2026-12-09T03:00:00Z'}]};
 const report=R.buildReport(data,R.periodRange('week','2026-12-09'),Date.parse('2026-12-09T06:00:00Z'));
 A.match(report.notes[0].body,/已核对的交付结果/);A.match(report.notes[0].body,/完成/);
 A.doesNotMatch(report.notes[0].body,/旧任务名称|另一个旧名称/);
 A.equal(report.completedCount,1);A.equal(report.taskCount,1);A.equal(data.notes[0]['便签内容'],body);
 task['任务标题']='后来修正的交付结果';task['任务状态']='暂停';
 const latest=R.buildReport(data,report.range,report.now);
 A.match(latest.notes[0].body,/后来修正的交付结果/);A.match(latest.notes[0].body,/暂停/);
 A.doesNotMatch(latest.notes[0].body,/已核对的交付结果/);A.equal(latest.completedCount,0);
});

test('work reports retain missing task nodes as readable references',()=>{
 const D=require('../../src/lite/diagram-core.js'),R=require('../../src/lite/reports.js'),doc=D.create('mindmap','失效引用');
 D.addNode(doc,{nodeKind:'task',taskId:'removed-task',text:'原交付事项'});
 D.addNode(doc,{nodeKind:'task',taskId:'trashed-task',text:'旧名称'});
 const body=D.encode(doc),data={tasks:[{_id:'trashed-task','任务标题':'回收站中的事项','任务状态':'完成','回收站':true}],logs:[],links:[],notes:[{_id:'workflow','便签内容':body,'便签分类':'记录','创建时间':'2026-12-09T03:00:00Z'}]};
 const report=R.buildReport(data,R.periodRange('week','2026-12-09'),Date.parse('2026-12-09T06:00:00Z'));
 A.match(report.notes[0].body,/原交付事项 · 任务已移除/);
 A.match(report.notes[0].body,/回收站中的事项 · 任务已在回收站/);
 A.equal(data.notes[0]['便签内容'],body);A.equal(data.tasks.length,1);A.equal(report.completedCount,0);
});
