import { test } from 'node:test';
import assert from 'node:assert/strict';
import { StreamWriter, freshStreamState, readStream, type StreamEntry } from './domain/stream.ts';
import { TaskTracker } from './domain/task-tracker.ts';
import { CONTINUATION, type TaskEntry } from './domain/task.ts';
import { assetPathOf, delayOf, isAppStack, sizeOfValue, storedResultOf } from './domain/asset.ts';
import { cookieTextsOf } from './domain/page.ts';
import { readLog } from './domain/reader.ts';
import { dumpLines } from './domain/dump.ts';
import { summarize } from './domain/summary.ts';
import { installReplayTap, type TapScope } from './adapters/replay-tap.ts';
import { installTaskCapture } from './adapters/task-capture.ts';
import { pageSnapshotOf } from './adapters/page-state.ts';
import { stockOf } from './domain/stock.ts';
import { createRecorder } from './services/recorder.ts';
import { CHUNK, EVENT_TARGET_KIND, OBSERVED_BIT, RESOURCE, STORAGE_FLAG_BIT, STORED_RESULT, STREAM_KIND, STREAM_TAG, TASK_FLAG_BIT } from './constants.ts';
import { fakeMlGame, fakeSink } from './game.fixture.ts';

const bit = (index: number) => 1 << index;
const EVERYONE = { mode: 'all', selectors: [] } as const;
const settle = () => new Promise((resolve) => { setImmediate(resolve); });
const BASE = 'https://game.test/h5/index.html';

const SAMPLE_TASKS: readonly TaskEntry[] = Object.freeze([
  { tag: STREAM_TAG.script, index: 3, src: 'scripts/main.js' },
  { tag: STREAM_TAG.script, index: -1, src: '' },
  { tag: STREAM_TAG.animationFrame, id: 41, app: false },
  { tag: STREAM_TAG.animationFrame, id: 42, app: true },
  { tag: STREAM_TAG.timeout, id: 7, delay: 1000, app: false },
  { tag: STREAM_TAG.interval, id: 3, delay: 16, app: true },
  CONTINUATION,
  { tag: STREAM_TAG.resource, resource: RESOURCE.imageLoad, flags: 0, path: 'flash_export/guns.png', size: null, arrival: 1234.5678, width: 512, height: 256, detail: '' },
  { tag: STREAM_TAG.resource, resource: RESOURCE.fetchBody, flags: bit(TASK_FLAG_BIT.query), path: 'maps/m.xml', size: 0, arrival: 99.1, width: 0, height: 0, detail: 'text' },
  { tag: STREAM_TAG.resource, resource: RESOURCE.media, flags: bit(TASK_FLAG_BIT.app), path: 'sounds/a.mp3', size: 70_000, arrival: 5, width: 0, height: 0, detail: 'canplaythrough' },
  { tag: STREAM_TAG.event, target: EVENT_TARGET_KIND.webSocket, flags: 0, type: 'message', stored: 0, size: null },
  { tag: STREAM_TAG.event, target: EVENT_TARGET_KIND.storageRequest, flags: 0, type: 'success', stored: STORED_RESULT.blob, size: 4096 },
  { tag: STREAM_TAG.event, target: EVENT_TARGET_KIND.storageRequest, flags: 0, type: 'success', stored: STORED_RESULT.none, size: null },
]);

const tasksOf = (entries: readonly StreamEntry[]): TaskEntry[] => entries.flatMap((entry) => (entry.kind === STREAM_KIND.tagged && 'task' in entry ? [entry.task] : []));

function describe(entries: readonly StreamEntry[]): string[] {
  return entries.map((entry) => {
    if (entry.kind === STREAM_KIND.date) return 'date';
    if (entry.kind === STREAM_KIND.performance) return 'perf';
    if (entry.kind === STREAM_KIND.random) return `random×${entry.count}`;
    if (entry.kind === STREAM_KIND.toolRandom) return `app random×${entry.count}`;
    if (entry.kind === STREAM_KIND.message) return 'message';
    if ('task' in entry) {
      const task = entry.task;
      if (task.tag === STREAM_TAG.script) return `script ${task.index} ${task.src}`;
      if (task.tag === STREAM_TAG.animationFrame) return `frame ${task.id}${task.app ? ' app' : ''}`;
      if (task.tag === STREAM_TAG.timeout || task.tag === STREAM_TAG.interval) return `${task.tag === STREAM_TAG.timeout ? 'timeout' : 'interval'} ${task.id} ${task.delay}${task.app ? ' app' : ''}`;
      if (task.tag === STREAM_TAG.resource) return `resource ${task.resource} ${task.path} ${task.size}${task.flags & bit(TASK_FLAG_BIT.query) ? ' ?' : ''}${task.width ? ` ${task.width}x${task.height}` : ''}`;
      if (task.tag === STREAM_TAG.event) return `event ${task.target} ${task.type}${task.flags & bit(TASK_FLAG_BIT.app) ? ' app' : ''}`;
      return 'continuation';
    }
    return 'input';
  });
}

test('task entries: every kind reads back exactly, and an animation frame marker is two bytes', () => {
  const writer = new StreamWriter();
  for (const task of SAMPLE_TASKS) writer.task(task);
  writer.date(5);
  assert.deepEqual(tasksOf(readStream(writer.take(0), freshStreamState())), SAMPLE_TASKS);
  const frames = new StreamWriter();
  frames.task({ tag: STREAM_TAG.animationFrame, id: 1, app: false });
  const first = frames.length;
  frames.task({ tag: STREAM_TAG.animationFrame, id: 2, app: false });
  assert.equal(frames.length - first, 2);
  const timers = new StreamWriter();
  timers.task({ tag: STREAM_TAG.timeout, id: 900, delay: 16, app: false });
  const before = timers.length;
  timers.task({ tag: STREAM_TAG.interval, id: 901, delay: 16, app: false });
  assert.equal(timers.length - before, 3, 'a timer marker is the head, the id change and the delay');
});

function trackerSetup() {
  const written: TaskEntry[] = [];
  let script: unknown = null;
  const tracker = new TaskTracker({
    write: (entry) => { written.push(entry); },
    scriptNow: () => script,
    scriptEntry: (found) => ({ tag: STREAM_TAG.script, index: 0, src: String(found) }),
  });
  return { tracker, written, setScript: (value: unknown) => { script = value; } };
}

test('the tracker: one marker per task before its reads; scripts, callbacks, continuations, one dispatch, inputs and lazy app tasks', () => {
  const { tracker, written, setScript } = trackerSetup();
  const frame = (id: number): TaskEntry => ({ tag: STREAM_TAG.animationFrame, id, app: false });
  setScript('a.js');
  tracker.entry();
  tracker.entry();
  setScript('b.js');
  tracker.entry();
  setScript(null);
  assert.deepEqual(written.map((entry) => entry.tag === STREAM_TAG.script && entry.src), ['a.js', 'b.js']);

  written.length = 0;
  tracker.begin(null, false, () => frame(1));
  tracker.entry();
  tracker.begin(null, false, () => frame(99));
  tracker.end();
  tracker.end();
  tracker.entry();
  tracker.entry();
  assert.deepEqual(written, [frame(1), CONTINUATION], 'a nested callback is part of its task; reads after it returns are a continuation');

  written.length = 0;
  const event = {};
  const eventTask: TaskEntry = { tag: STREAM_TAG.event, target: 0, flags: 0, type: 'message', stored: 0, size: null };
  tracker.begin(event, false, () => eventTask);
  tracker.end();
  tracker.begin(event, false, () => eventTask);
  tracker.entry();
  tracker.end();
  assert.deepEqual(written, [eventTask], 'two listeners of one event are one task');
  tracker.entry();
  tracker.begin(event, false, () => eventTask);
  tracker.end();
  assert.deepEqual(written, [eventTask, CONTINUATION, eventTask], 'after a continuation the next listener is marked again');

  written.length = 0;
  const keyDown = {};
  tracker.input(keyDown);
  tracker.begin(keyDown, false, () => eventTask);
  tracker.entry();
  tracker.end();
  assert.deepEqual(written, [], 'the input entry starts its task; the game\'s listener adds no marker');

  written.length = 0;
  const appTimer: TaskEntry = { tag: STREAM_TAG.timeout, id: 5, delay: 100, app: true };
  tracker.begin(null, true, () => appTimer);
  tracker.end();
  assert.deepEqual(written, [], 'an app task with nothing in the stream writes nothing');
  tracker.begin(null, true, () => appTimer);
  tracker.entry();
  tracker.entry();
  tracker.end();
  assert.deepEqual(written, [appTimer]);

  written.length = 0;
  const arrived: TaskEntry = { tag: STREAM_TAG.resource, resource: RESOURCE.fetchResponse, flags: 0, path: 'a', size: 1, arrival: 1, width: 0, height: 0, detail: '' };
  tracker.marker(arrived, false);
  tracker.entry();
  tracker.entry();
  assert.deepEqual(written, [arrived], 'reads after an arrival belong to it');
});

function fakeTapScope() {
  let time = 1_767_225_600_000;
  const scope = { date: { now: () => time }, performance: { now: () => 1000.5 }, math: { random: () => 0.25 } };
  return { scope: scope as unknown as TapScope, tick: () => { time += 16; } };
}

function fakeWindow() {
  const timers = new Map<number, () => void>();
  const frames = new Map<number, () => void>();
  let nextId = 1;
  let currentScript: unknown = null;
  class FakeTarget extends EventTarget {}
  const handlers = new WeakMap<object, unknown>();
  class HTMLElement extends FakeTarget {
    get onload(): unknown { return handlers.get(this) ?? null; }
    set onload(value: unknown) { handlers.set(this, value); }
    fireLoad(): void {
      const handler = handlers.get(this);
      if (typeof handler === 'function') handler.call(this, new Event('load'));
    }
  }
  class HTMLImageElement extends HTMLElement {
    src = `${BASE.replace('index.html', '')}flash_export/guns.png`;
    naturalWidth = 512;
    naturalHeight = 256;
  }
  class FakeResponse extends Response {}
  class Document {
    get currentScript(): unknown { return currentScript; }
  }
  const scripts = [{ getAttribute: () => 'scripts/a.js' }, { getAttribute: () => null }];
  const documentObject = Object.assign(new Document(), { baseURI: BASE, scripts });
  const window: Record<PropertyKey, unknown> = {
    document: documentObject,
    Document,
    EventTarget: FakeTarget,
    HTMLElement,
    HTMLImageElement,
    Response: FakeResponse,
    Error,
    setTimeout: (handler: () => void) => {
      const id = nextId++;
      timers.set(id, handler);
      return id;
    },
    setInterval: (handler: () => void) => {
      const id = nextId++;
      timers.set(id, handler);
      return id;
    },
    requestAnimationFrame: (callback: () => void) => {
      const id = nextId++;
      frames.set(id, callback);
      return id;
    },
    fetch: (url: string) => Promise.resolve(new FakeResponse('hello map', { headers: { 'content-length': url.endsWith('missing') ? 'x' : '9' } })),
  };
  return {
    window, FakeTarget, HTMLImageElement, scripts,
    setScript: (value: unknown) => { currentScript = value; },
    runTimer: (id: number) => { timers.get(id)?.(); },
    runFrames: () => {
      const due = [...frames.values()];
      frames.clear();
      for (const callback of due) callback();
    },
  };
}

test('task capture: scripts, timers, animation frames, listeners, on… handlers and fetch each mark their task before its reads; the game sees its own functions', async () => {
  const { scope } = fakeTapScope();
  const tap = installReplayTap(scope, 1);
  const page = fakeWindow();
  let appNow = false;
  const observed = installTaskCapture(page.window, tap, { stack: { tapFile: 'replay-tap.js', appFolder: '/__dev/' }, isAppCaller: () => appNow });
  for (const name of ['animationFrames', 'timeouts', 'intervals', 'listeners', 'handlers', 'fetch', 'bodies', 'scripts'] as const) assert.ok(observed & bit(OBSERVED_BIT[name]), name);
  const read = (): number => scope.date.now();

  page.setScript(page.scripts[0]);
  read();
  read();
  page.setScript(null);

  const timeoutId = (page.window.setTimeout as (handler: () => void, delay: number) => number)(() => { read(); read(); }, 75);
  page.runTimer(timeoutId);
  read();
  (page.window.requestAnimationFrame as (callback: () => void) => number)(() => { read(); });
  page.runFrames();

  const target = new page.FakeTarget();
  const seen: string[] = [];
  const first = (): void => { seen.push('first'); read(); };
  target.addEventListener('ping', first);
  target.addEventListener('ping', () => { seen.push('second'); });
  target.dispatchEvent(new Event('ping'));
  target.removeEventListener('ping', first);
  target.dispatchEvent(new Event('ping'));
  assert.deepEqual(seen, ['first', 'second', 'second'], 'removeEventListener finds the listener the game gave');

  const image = new page.HTMLImageElement();
  const onLoad = (): void => { read(); };
  image.onload = onLoad;
  assert.equal(image.onload, onLoad, 'the handler reads back as the game set it');
  image.fireLoad();

  appNow = true;
  const appTimer = (page.window.setTimeout as (handler: () => void, delay: number) => number)(() => undefined, 1000);
  appNow = false;
  page.runTimer(appTimer);

  const response = await (page.window.fetch as (url: string) => Promise<Response>)('maps/m.xml?v=2');
  read();
  const text = await response.text();
  read();
  assert.equal(text, 'hello map');

  const entries = readStream(tap.take(0), freshStreamState());
  assert.deepEqual(describe(entries), [
    'script 0 scripts/a.js', 'date', 'date',
    `timeout ${timeoutId} 75`, 'date', 'date',
    'continuation', 'date',
    'frame 2', 'date',
    'event 16 ping', 'date',
    'event 16 ping',
    `resource ${RESOURCE.imageLoad} flash_export/guns.png null 512x256`, 'date',
    `resource ${RESOURCE.fetchResponse} maps/m.xml 9 ?`, 'date',
    `resource ${RESOURCE.fetchBody} maps/m.xml 9 ?`, 'date',
  ]);
});

test('helpers: asset paths drop the query, app callers come from the stack, sizes and stored results, cookies keep names only', () => {
  assert.deepEqual(assetPathOf('flash_export/a.png?login=me&password=pw', BASE), { path: 'flash_export/a.png', hadQuery: true });
  assert.deepEqual(assetPathOf('https://other.test/x/y.js', BASE), { path: 'https://other.test/x/y.js', hadQuery: false });
  assert.deepEqual(assetPathOf('data:image/png;base64,iVBORw0KGgo', BASE), { path: 'data:image/png', hadQuery: false }, 'an inline picture keeps its type only');
  assert.equal(delayOf(16.9), 16);
  assert.equal(delayOf(-5), 0);
  assert.equal(delayOf(undefined), 0);
  const rules = { tapFile: 'replay-tap.js?seed=1', appFolder: '/__dev/' };
  const stack = (caller: string) => ['Error', '    at stackIsApp (https://g.test/__dev/page/replay-tap.js?seed=1:1:10)', '    at Array.forEach (<anonymous>)', `    at caller (${caller}:5:6)`].join('\n');
  assert.equal(isAppStack(stack('https://g.test/__dev/page/console.js'), rules), true);
  assert.equal(isAppStack(stack('https://g.test/h5/scripts/main.js'), rules), false);
  assert.equal(isAppStack('Error\n    at <anonymous>:1:1', rules), true);
  assert.equal(sizeOfValue('é'), 2);
  assert.equal(sizeOfValue(new ArrayBuffer(10)), 10);
  assert.equal(sizeOfValue({ size: 7 }), 7);
  assert.equal(sizeOfValue({}), null);
  assert.equal(storedResultOf(undefined), STORED_RESULT.none);
  assert.equal(storedResultOf(new Uint8Array(1)), STORED_RESULT.bytes);
  const cookies = cookieTextsOf('login=Someone; password=secret');
  assert.deepEqual(cookies.map((cookie) => [cookie.name, cookie.bytes, cookie.text]), [['login', 7, ''], ['password', 6, '']]);
  assert.ok(cookies.every((cookie) => cookie.flags === (bit(STORAGE_FLAG_BIT.notStored) | bit(STORAGE_FLAG_BIT.cookie))));
});

test('a version 4 recording holds the page-load state right after REPLAY: the save with its proof hidden, other keys and cookies by size only', async () => {
  const { scope } = fakeTapScope();
  const tap = installReplayTap(scope, 5);
  const local = new Map([['plazma_burst2', '{"first_uid":"1","first_login_proof":"abc"}'], ['debug', 'simple-peer'], ['pb2dev_settings', '{"x":1}']]);
  tap.setPageState(pageSnapshotOf({
    storage: () => ({ length: local.size, key: (index) => [...local.keys()][index] ?? null, getItem: (name) => local.get(name) ?? null }),
    document: { cookie: 'login=Someone' }, location: { pathname: '/h5/index.html' }, performance: { timeOrigin: 1_767_225_000_000, now: () => 12.5 }, date: { now: () => 1_767_225_000_012 },
  }));
  tap.observe(bit(OBSERVED_BIT.timeouts));
  const game = fakeMlGame();
  const sink = fakeSink();
  const recorder = createRecorder({
    game, sink, now: () => 1_767_225_600_000, onPageHide: () => undefined, settings: { auto: () => false, maps: () => [] },
    replay: { tap: () => tap, stock: () => stockOf({ hooks: false, mods: false, taskGuard: false, settings: {}, featuresOn: [], capabilitiesOn: [], settingOwners: {} }) },
  });
  recorder.start({ keep: false, filter: EVERYONE, replay: true, now: true });
  recorder.frame();
  recorder.stop();
  await settle();
  const bytes = sink.bytesOf(sink.posts[0]?.recording ?? '');
  const log = readLog(bytes);
  assert.equal(log.version, 5);
  assert.deepEqual(log.page && { ...log.page, storage: log.page.storage.map((stored) => [stored.name, stored.flags, stored.text]) }, {
    timeOrigin: 1_767_225_000_000, dateNow: 1_767_225_000_012, performanceNow: 12.5, path: '/h5/index.html', observed: bit(OBSERVED_BIT.timeouts),
    session: { flags: 0, load: 0, copied: [], databases: null, caches: null, workers: null },
    storage: [
      ['plazma_burst2', bit(STORAGE_FLAG_BIT.redacted), '{"first_uid":"1","first_login_proof":"‹redacted›"}'],
      ['debug', 0, 'simple-peer'],
      ['pb2dev_settings', bit(STORAGE_FLAG_BIT.notStored), ''],
      ['login', bit(STORAGE_FLAG_BIT.notStored) | bit(STORAGE_FLAG_BIT.cookie), ''],
    ],
  });
  const types: number[] = [];
  for (let offset = 6; offset < bytes.length;) {
    types.push(bytes[offset] ?? 0);
    offset += 5 + new DataView(bytes.buffer, bytes.byteOffset + offset + 1, 4).getUint32(0, true);
  }
  assert.deepEqual(types.slice(0, 3), [CHUNK.header, CHUNK.replay, CHUNK.page]);
  assert.equal(JSON.stringify(summarize(log)).includes('abc'), false);
  assert.match(dumpLines('f.pb2ml', log, { slot: null, limit: 1 }).join('\n'), /page load: \/h5\/index\.html, .*observed timeouts, storage plazma_burst2 \d+ bytes \(secrets hidden\)/);
});

test('a version 3 file still reads: no PAGE chunk and no task entries', () => {
  const { scope } = fakeTapScope();
  const tap = installReplayTap(scope, 5);
  scope.date.now();
  const game = fakeMlGame();
  const sink = fakeSink();
  const recorder = createRecorder({
    game, sink, now: () => 0, onPageHide: () => undefined, settings: { auto: () => false, maps: () => [] },
    replay: { tap: () => tap, stock: () => stockOf({ hooks: false, mods: false, taskGuard: false, settings: {}, featuresOn: [], capabilitiesOn: [], settingOwners: {} }) },
  });
  recorder.start({ keep: false, filter: EVERYONE, replay: true, now: true });
  recorder.stop();
  return settle().then(() => {
    const bytes = sink.bytesOf(sink.posts[0]?.recording ?? '');
    bytes[5] = 3;
    const log = readLog(bytes);
    assert.equal(log.version, 3);
    assert.equal(log.page, null);
    assert.equal(log.truncated, false);
    assert.doesNotMatch(dumpLines('f.pb2ml', log, { slot: null, limit: 1 }).join('\n'), /tasks:/);
  });
});
