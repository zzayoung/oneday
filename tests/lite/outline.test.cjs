'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const Outline = require('../../src/lite/outline.js');
const D = require('../../src/lite/diagram-core.js');

test('outline parses and serializes nested branches, status, people, dates, results, spawned tasks, and freeform text losslessly', () => {
  const input = [
    '合同联调跟进',
    '',
    '- [x] 对齐接口文档 @小林 @王总 (2026-12-18)',
    '  > 结果：改用方案B，下周二上线',
    '  - [?] 确认测试账号权限 @运维 (2026-12-19)',
    '    > 结果：已提单等待审批',
    '  - [ ] 整理压测脚本 ↗ [补齐压测报告](oneday-task://t-sub-1)',
    '- [~] 联调鉴权模块 (2026-12-19)',
    '',
    '补充背景：老版本接口月底下线。',
  ].join('\n');

  const parsed = Outline.parse(input, '合同联调跟进');
  assert.equal(parsed.title, '合同联调跟进');
  assert.equal(parsed.nodes.length, 4);
  assert.deepEqual(parsed.nodes.map(n => n.depth), [0, 1, 1, 0]);
  assert.deepEqual(parsed.nodes.map(n => n.status), ['done', 'wait', 'todo', 'doing']);
  assert.deepEqual(parsed.nodes[0].people, ['小林', '王总']);
  assert.equal(parsed.nodes[0].date, '2026-12-18');
  assert.equal(parsed.nodes[0].result, '改用方案B，下周二上线');
  assert.deepEqual(parsed.nodes[2].spawned, { id: 't-sub-1', title: '补齐压测报告' });
  assert.equal(parsed.freeform, '补充背景：老版本接口月底下线。');

  const roundTrip = Outline.parse(Outline.serialize(parsed), '合同联调跟进');
  assert.equal(roundTrip.nodes.length, 4);
  assert.equal(roundTrip.nodes[0].result, '改用方案B，下周二上线');
  assert.deepEqual(roundTrip.nodes[0].people, ['小林', '王总']);
  assert.deepEqual(roundTrip.nodes[2].spawned, { id: 't-sub-1', title: '补齐压测报告' });
  assert.equal(roundTrip.freeform, '补充背景：老版本接口月底下线。');
});

test('extractActivities builds chronological summary across outline dates, progress notes, and completions', () => {
  const tasks = [
    {
      _id: 't1',
      '任务标题': '项目A长期跟进',
      '任务状态': '收集（未开始）',
      '推进日期': '2026-12-17',
      '推进备注': JSON.stringify({ '2026-12-17': '和客户过了一版原型' }),
      '任务详情': '项目A长期跟进\n\n- [x] 核对需求边界 @张三 (2026-12-19)\n  > 结果：砍掉两个低优模块\n- [?] 等法务审核 @李四 (2026-12-18)',
    },
    {
      _id: 't2',
      '任务标题': '年度报销',
      '任务状态': '完成',
      '实际完成日期': '2026-12-19',
      '任务详情': '年度报销',
    },
  ];
  const days = Outline.extractActivities(tasks, '2026-12-15', '2026-12-19');
  assert.deepEqual(days.map(d => d.date), ['2026-12-19', '2026-12-18', '2026-12-17']);
  assert.equal(days[0].items.length, 2);
  const itemA = days[0].items.find(x => x.id === 't1');
  assert.equal(itemA.steps[0].result, '砍掉两个低优模块');
  assert.deepEqual(itemA.people, ['张三']);
  const md = Outline.formatTimelineMarkdown(days, '本周回顾');
  assert.match(md, /## 2026-12-19/);
  assert.match(md, /砍掉两个低优模块/);
  assert.match(md, /年度报销（已完成）/);
});

test('renderFlowSVG and fromDiagramDoc generate valid structured flow output', () => {
  const doc = D.create('mindmap', '旧画布任务');
  const converted = Outline.fromDiagramDoc(doc);
  assert.equal(converted.title, '旧画布任务');
  assert.equal(converted.nodes.length, 3);
  const svg = Outline.renderFlowSVG(converted.title, converted.nodes);
  assert.match(svg, /^<svg class="ol-flow-svg"/);
  assert.match(svg, /旧画布任务/);
  assert.match(svg, /想法/);
});

test('moveStep reorders whole subtrees and preserves valid tree indentation', () => {
  const nodes = [
    { id: 'a', depth: 0, text: 'A' },
    { id: 'a1', depth: 1, text: 'A1' },
    { id: 'b', depth: 0, text: 'B' },
    { id: 'b1', depth: 1, text: 'B1' },
  ];
  assert.equal(Outline.moveStep(nodes, 2, -1), true);
  assert.deepEqual(nodes.map(n => n.id), ['b', 'b1', 'a', 'a1']);
  assert.equal(Outline.moveStep(nodes, 0, 1), true);
  assert.deepEqual(nodes.map(n => n.id), ['a', 'a1', 'b', 'b1']);
  // Moving child above its root clamps depth safely to 0
  assert.equal(Outline.moveStep(nodes, 1, -1), true);
  assert.equal(nodes[0].id, 'a1');
  assert.equal(nodes[0].depth, 0);
});

test('extractWaiting, allPeople, searchTask, snippet, and task-grouped timeline Markdown work across tasks', () => {
  const tasks = [
    {
      _id: 't1',
      '任务标题': '渠道合同审批',
      '任务状态': '收集（未开始）',
      '任务归属': '工作',
      '任务详情': '渠道合同审批\n\n- [x] 发初版合同 @小林 (2026-12-17)\n  > 结果：对方接受报价\n- [?] 等法务批注条款 @王律师 (2026-12-18)\n  > 结果：已催一次',
    },
    {
      _id: 't2',
      '任务标题': '已完结项目',
      '任务状态': '完成',
      '任务详情': '已完结项目\n\n- [?] 历史等待项 @王律师 (2026-12-10)',
    },
  ];
  const waiting = Outline.extractWaiting(tasks, '2026-12-20');
  assert.equal(waiting.length, 1);
  assert.equal(waiting[0].taskId, 't1');
  assert.equal(waiting[0].daysWaiting, 2);
  assert.deepEqual(waiting[0].people, ['王律师']);

  const people = Outline.allPeople(tasks);
  assert.equal(people[0].name, '王律师');
  assert.equal(people[0].waiting, 1);

  const hit = Outline.searchTask(tasks[0], '@小林');
  assert.equal(hit.matched, true);
  assert.match(hit.snippet, /发初版合同.*@小林.*对方接受报价/);

  const sn = Outline.snippet(tasks[0]['任务详情'], tasks[0]['任务标题']);
  assert.match(sn, /1\/2步/);
  assert.match(sn, /⏳1/);
  assert.match(sn, /@小林/);

  const days = Outline.extractActivities(tasks, '2026-12-15', '2026-12-20');
  const mdByTask = Outline.formatTimelineMarkdown(days, '按项目汇总', { groupBy: 'task' });
  assert.match(mdByTask, /## 渠道合同审批/);
  assert.match(mdByTask, /\[12-17\].*对方接受报价/);
});
