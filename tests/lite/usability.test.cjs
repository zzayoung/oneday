const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.resolve(__dirname, '../..');

function read(rel) {
  return fs.readFileSync(path.join(root, rel), 'utf8');
}

function makeSandbox() {
  const storage = new Map();
  const sandbox = {
    console, Date, Math, JSON, Map, Set, Array, Object, String, Number, Boolean, Error, Promise, RegExp,
    TextEncoder, TextDecoder, URL, URLSearchParams,
    setTimeout, clearTimeout,
    localStorage: {
      getItem: k => storage.has(k) ? storage.get(k) : null,
      setItem: (k, v) => storage.set(k, String(v)),
      removeItem: k => storage.delete(k),
      get length() { return storage.size; },
      key: i => [...storage.keys()][i] ?? null,
    },
    matchMedia: () => ({ matches: false }),
    innerWidth: 1280,
    innerHeight: 800,
    document: {
      documentElement: { style: { setProperty() {} }, dataset: {}, classList: { toggle() {} } },
      body: { classList: { toggle() {} } },
      querySelector: () => null,
      querySelectorAll: () => [],
      getElementById: () => null,
      addEventListener() {},
    },
  };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;
  vm.createContext(sandbox);
  for (const file of [
    'src/core.js',
    'src/lite/core.js',
    'src/lite/store.js',
    'src/lite/themes.js',
    'src/lite/ui.js',
    'src/lite/calendar.js',
    'src/lite/views.js',
    'src/lite/day-board.js',
    'src/lite/day-events.js',
    'src/lite/dialogs.js',
    'src/lite/panels.js',
  ]) {
    vm.runInContext(read(file), sandbox, { filename: file });
  }
  return sandbox;
}

test('mobile CSS no longer hides topbar search action', () => {
  const css = read('src/lite/styles.css');
  assert.doesNotMatch(css, /\.top-actions\s+\[data-act=search\]\s*\{\s*display\s*:\s*none/);
});

test('app.js registers fullscreen and keyboard shortcuts', () => {
  const app = read('src/lite/app.js');
  assert.match(app, /fullscreen:\(\)=>L\.toggleFullscreen\?\.\(\)/);
  assert.match(app, /'stats-mode':/);
  assert.match(app, /'board-area':/);
});

test('calendar pre-aggregated execution matches per-day summary exactly', () => {
  const sb = makeSandbox();
  const L = sb.OneDayLite;
  const C = L.C;
  const tasks = [
    { _id: 't1', '任务标题': '任务一', '任务状态': '完成', '任务归属': '工作', '状态开始时间': '2026-12-10T10:00:00Z' },
    { _id: 't2', '任务标题': '任务二', '任务状态': '完成', '任务归属': '个人', '状态开始时间': '2026-12-10T11:00:00Z' },
  ];
  const logs = [
    { _id: 'l1', '任务ID': 't1', '状态': '进行中', '开始时间': '2026-12-10T01:00:00Z', '结束时间': '2026-12-10T03:00:00Z' },
    // Overlapping interval with l1 by 1 hour to verify deduplication
    { _id: 'l2', '任务ID': 't2', '状态': '进行中', '开始时间': '2026-12-10T02:00:00Z', '结束时间': '2026-12-10T04:00:00Z' },
  ];
  const db = {
    kind: 'sites',
    taskFields: ['分配日期', '任务分配方式', '任务归属'],
    query: async ({ databaseId }) => ({
      results: databaseId === 'oneday-tasks' ? tasks : databaseId === 'oneday-logs' ? logs : [],
      hasMore: false,
    }),
  };
  L.store = sb.OneDayLiteStore.createStore(db);
  return L.store.read().then(() => {
    L.UI.date = '2026-12-10';
    const html = L.renderCalendar(L.tasks());
    // 01:00-04:00 UTC merged = 3 hours = 10,800,000 ms
    assert.match(html, /data-date="2026-12-10"[\s\S]*?data-exec-ms="10800000"/);
  });
});

test('createScheduledTask defaults priority without blocking modal and assignTaskDay defaults single mode', async () => {
  const sb = makeSandbox();
  const L = sb.OneDayLite;
  const added = [];
  const updated = [];
  const db = {
    kind: 'sites',
    taskFields: ['分配日期', '任务分配方式', '任务归属', '分配历史'],
    query: async () => ({ results: [], hasMore: false }),
    addRecord: async ({ databaseId, properties }) => {
      const row = { _id: 'task-' + (added.length + 1), _version: 1, ...Object.fromEntries(Object.entries(properties).map(([k, v]) => [k, Object.values(v)[0]])) };
      added.push({ databaseId, row });
      return row;
    },
    getRecord: async ({ recordId }) => added.find(x => x.row._id === recordId)?.row,
    updateRecord: async ({ recordId, properties }) => {
      const entry = added.find(x => x.row._id === recordId);
      Object.assign(entry.row, Object.fromEntries(Object.entries(properties).map(([k, v]) => [k, Object.values(v)[0]])));
      entry.row._version++;
      updated.push({ recordId, properties });
      return entry.row;
    },
  };
  L.store = sb.OneDayLiteStore.createStore(db);
  await L.store.read();
  L.chooseNewTaskDetails = () => { throw new Error('should not block with modal'); };
  L.chooseTaskDayMode = () => { throw new Error('should not block with dayMode modal'); };

  const created = await L.createScheduledTask({ title: '顺手记一条' });
  assert.equal(created['优先级'], '中');

  const today = L.C.localDay();
  const assigned = await L.assignTaskDay(created._id, today);
  assert.equal(assigned['任务分配方式'], 'single');
  assert.equal(assigned['分配日期'], today);
});

test('store.remove deletes cal record with version check', async () => {
  const sb = makeSandbox();
  const L = sb.OneDayLite;
  let deleted = null;
  const calRow = { _id: 'cal-1', _version: 3, '标记日期': '2026-12-20T00:00:00Z', '标记类型': '生日', '标记标题': '测试生日' };
  const db = {
    kind: 'sites',
    query: async ({ databaseId }) => ({ results: databaseId === 'oneday-cal' ? [calRow] : [], hasMore: false }),
    getRecord: async () => calRow,
    deleteRecord: async args => { deleted = args; return { ok: true }; },
  };
  L.store = sb.OneDayLiteStore.createStore(db);
  await L.store.read();
  assert.equal(L.store.data.cal.length, 1);
  await L.store.remove('cal', 'cal-1');
  assert.equal(deleted.recordId, 'cal-1');
  assert.equal(deleted.expectedVersion, 3);
  assert.equal(L.store.data.cal.length, 0);
});

test('new task uses quick capture, task detail mounts structured outline, and timeline review aggregates activities', () => {
  const dialogs = read('src/lite/dialogs.js');
  const dayBoard = read('src/lite/day-board.js');
  const diagrams = read('src/lite/diagrams.js');
  const diagramsCss = read('src/lite/diagrams.css');
  // Quick capture & structured outline detail
  assert.match(dialogs, /L\.newTaskDialog=function\(opts=\{\}\)\{return opts\.start\|\|L\.openCreationSheet!==defaultCreationSheet\?L\.openCreationSheet\(opts\):L\.openQuickTask\(opts\);\};/);
  assert.match(dialogs, /L\.openQuickTask=function/);
  assert.match(dialogs, /window\.OneDayOutline\.mount/);
  assert.match(dialogs, /id="detailTitle"/);
  assert.match(dayBoard, /extractActivities/);
  // Canvas ergonomics: 4-way quick +, marquee, snap guides, inline edge edit, outline import/export
  assert.match(diagrams, /function quickBranch\(sourceId,port\)/);
  assert.match(diagrams, /function beginEdgeEdit\(id\)/);
  assert.match(diagrams, /type:'marquee'/);
  assert.match(diagrams, /function paintSnapGuides\(guides\)/);
  assert.match(diagrams, /action==='import-outline'/);
  assert.match(diagrams, /action==='copy-outline'/);
  assert.match(diagramsCss, /\.diagram-marquee/);
  assert.match(diagramsCss, /\.diagram-snap-guide/);
  assert.match(diagramsCss, /\.diagram-edge-inline-editor/);
});
