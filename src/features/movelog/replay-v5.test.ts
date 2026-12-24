import { test } from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { createLogger } from '#kernel/log/logger.ts';
import { prepareIndex, type IndexOptions } from '#wrapper/platform/index-page.ts';
import { readLog } from './domain/reader.ts';
import { assetPathOf } from './domain/asset.ts';
import { dumpLines } from './domain/dump.ts';
import { summarize } from './domain/summary.ts';
import { readStream, freshStreamState } from './domain/stream.ts';
import { copiedValuesOf, copyInScriptOf } from './domain/copy-in.ts';
import { NOT_FRESH, sessionOfQuery, sessionQueryOf } from './domain/session.ts';
import { stockOf } from './domain/stock.ts';
import { installReplayTap, type TapScope } from './adapters/replay-tap.ts';
import { installTaskCapture } from './adapters/task-capture.ts';
import { checkStoredData, pageSnapshotOf } from './adapters/page-state.ts';
import { createFreshSession } from './adapters/fresh-session.ts';
import { movelogRoutes } from './entry/routes.ts';
import { createRecordingFiles } from './adapters/recording-files.ts';
import { createRecorder } from './services/recorder.ts';
import { movelogReplayPart } from './wrapper.ts';
import { CHUNK, OBSERVED_BIT, RESOURCE, SESSION_FLAG_BIT, STREAM_KIND } from './constants.ts';
import { fakeMlGame, fakeSink } from './game.fixture.ts';

const bit = (index: number) => 1 << index;
const EVERYONE = { mode: 'all', selectors: [] } as const;
const settle = () => new Promise((resolve) => { setImmediate(resolve); });
const RULES = { keys: ['plazma_burst2'], saveKey: 'plazma_burst2', secretKeys: ['first_login_proof'], hidden: '‹redacted›' };
const quiet = { error: () => undefined, warn: () => undefined, log: () => undefined };

function fakeTapScope() {
  const scope = { date: { now: () => 1_767_225_600_000 }, performance: { now: () => 1000.5 }, math: { random: () => 0.25 } };
  return scope as unknown as TapScope;
}

function storageOf(local: Map<string, string>) {
  return () => ({ length: local.size, key: (index: number) => [...local.keys()][index] ?? null, getItem: (name: string) => local.get(name) ?? null });
}

async function recordedLog(tap: ReturnType<typeof installReplayTap>) {
  const sink = fakeSink();
  const recorder = createRecorder({
    game: fakeMlGame(), sink, now: () => 1_767_225_600_000, onPageHide: () => undefined, settings: { auto: () => false, maps: () => [] },
    replay: { tap: () => tap, stock: () => stockOf({ hooks: false, mods: false, taskGuard: false, settings: {}, featuresOn: [], capabilitiesOn: [], settingOwners: {} }) },
  });
  recorder.start({ keep: false, filter: EVERYONE, replay: true, now: true });
  recorder.frame();
  recorder.stop();
  await settle();
  return sink.bytesOf(sink.posts[0]?.recording ?? '');
}

function chunkTypes(bytes: Uint8Array): { type: number; at: number; length: number }[] {
  const chunks: { type: number; at: number; length: number }[] = [];
  for (let offset = 6; offset < bytes.length;) {
    const length = new DataView(bytes.buffer, bytes.byteOffset + offset + 1, 4).getUint32(0, true);
    chunks.push({ type: bytes[offset] ?? 0, at: offset, length });
    offset += 5 + length;
  }
  return chunks;
}

test('a blob: URL keeps only "blob:": its id is random in every run', () => {
  assert.deepEqual(assetPathOf('blob:https://www.plazmaburst2.com/36168917-f67e-4a53-b627-c2b64d4f8b59', 'https://www.plazmaburst2.com/h5/versions/v1/'), { path: 'blob:', hadQuery: false });
  assert.deepEqual(assetPathOf('flash_export/a.png', 'https://www.plazmaburst2.com/h5/versions/v1/'), { path: 'flash_export/a.png', hadQuery: false });
});

test('the tap script\'s query says whether the page runs in a fresh session, its page load and what was copied in; anything else is not fresh', () => {
  const fresh = sessionOfQuery(new URLSearchParams({ seed: '5', ...sessionQueryOf(2, ['plazma_burst2']) }));
  assert.deepEqual(fresh, { flags: bit(SESSION_FLAG_BIT.fresh), load: 2, copied: ['plazma_burst2'], databases: null, caches: null, workers: null });
  assert.deepEqual(sessionOfQuery(new URLSearchParams({ seed: '5', ...sessionQueryOf(1, []) })).copied, []);
  for (const query of ['seed=5', 'seed=5&load=0', 'seed=5&load=x', 'seed=5&load=-1&copied=plazma_burst2']) assert.deepEqual(sessionOfQuery(new URLSearchParams(query)), NOT_FRESH, query);
});

test('version 5: the PAGE chunk says the session was fresh, lists what was copied in and what IndexedDB, Cache Storage and service workers held at page load', async () => {
  const tap = installReplayTap(fakeTapScope(), 5);
  const local = new Map([['plazma_burst2', '{"first_uid":"1","first_login_proof":"‹redacted›"}']]);
  tap.setPageState(pageSnapshotOf({
    storage: storageOf(local), document: { cookie: '' }, location: { pathname: '/h5/index.html' }, performance: { timeOrigin: 1, now: () => 2 }, date: { now: () => 3 },
    session: sessionOfQuery(new URLSearchParams('seed=5&load=1&copied=plazma_burst2')),
  }));
  tap.setStoredData({ databases: 0 });
  tap.setStoredData({ caches: 0, workers: 0 });
  const bytes = await recordedLog(tap);
  const log = readLog(bytes);
  assert.equal(log.version, 5);
  assert.deepEqual(log.page?.session, { flags: bit(SESSION_FLAG_BIT.fresh), load: 1, copied: ['plazma_burst2'], databases: 0, caches: 0, workers: 0 });
  assert.deepEqual(log.page?.storage.map((stored) => [stored.name, stored.text]), [['plazma_burst2', '{"first_uid":"1","first_login_proof":"‹redacted›"}']]);
  assert.match(dumpLines('f.pb2ml', log, { slot: null, limit: 1 }).join('\n'), /session: fresh, in memory, page load 1, copied in: plazma_burst2; at page load 0 cookies, IndexedDB databases 0, Cache Storage caches 0, service workers 0/);
  assert.equal(summarize(log).replay?.page?.session?.load, 1);
});

test('a page in the normal session is not fresh; counts not answered yet are unknown; a version 4 PAGE chunk reads with no session', async () => {
  const tap = installReplayTap(fakeTapScope(), 5);
  tap.setPageState(pageSnapshotOf({
    storage: storageOf(new Map()), document: { cookie: 'login=Someone' }, location: { pathname: '/h5/index.html' }, performance: { timeOrigin: 1, now: () => 2 }, date: { now: () => 3 },
  }));
  tap.setStoredData({ databases: 2 });
  const bytes = await recordedLog(tap);
  const log = readLog(bytes);
  assert.deepEqual(log.page?.session, { flags: 0, load: 0, copied: [], databases: 2, caches: null, workers: null });
  assert.match(dumpLines('f.pb2ml', log, { slot: null, limit: 1 }).join('\n'), /session: the app's normal session, not fresh; at page load 1 cookie, IndexedDB databases 2, Cache Storage caches \?, service workers \?/);

  const page = chunkTypes(bytes).find((chunk) => chunk.type === CHUNK.page);
  assert.ok(page);
  const sessionBytes = 1 + 1 + 2 + 1 + 1 + 1;
  const end = page.at + 5 + page.length;
  const older = new Uint8Array([...bytes.subarray(0, end - sessionBytes), ...bytes.subarray(end)]);
  new DataView(older.buffer).setUint32(page.at + 1, page.length - sessionBytes, true);
  older[5] = 4;
  const oldLog = readLog(older);
  assert.equal(oldLog.version, 4);
  assert.equal(oldLog.truncated, false);
  assert.equal(oldLog.page?.session, null);
  assert.equal(oldLog.page?.path, '/h5/index.html');
  assert.doesNotMatch(dumpLines('f.pb2ml', oldLog, { slot: null, limit: 1 }).join('\n'), /session:/);
});

test('stored data at page load: each count arrives when its query answers; a query that throws or fails leaves it unknown', async () => {
  const found: Record<string, unknown>[] = [];
  checkStoredData({
    databases: () => Promise.resolve([{ name: 'localforage' }]),
    caches: () => { throw new Error('no caches here'); },
    workers: () => Promise.reject(new Error('refused')),
  }, (part) => { found.push(part); });
  await settle();
  assert.deepEqual([...found], [{ databases: 1 }]);
  checkStoredData({ databases: () => undefined, caches: () => Promise.resolve([]), workers: () => Promise.resolve([]) }, (part) => { found.push(part); });
  await settle();
  assert.deepEqual(found.slice(1), [{ caches: 0 }, { workers: 0 }]);
});

test('copied in: only the save, with its login proof hidden, so the PAGE chunk holds exactly what the page got; the script empties localStorage first', () => {
  const read = { plazma_burst2: '{"first_uid":"1","first_login_proof":"abc","x":"</script>"}', auth_token: 'secret' };
  const copied = copiedValuesOf(read, RULES);
  assert.deepEqual(copied, [{ name: 'plazma_burst2', text: '{"first_uid":"1","first_login_proof":"‹redacted›","x":"</script>"}', hidden: true }]);
  assert.deepEqual(copiedValuesOf({ plazma_burst2: '{"first_uid":"1"}' }, RULES), [{ name: 'plazma_burst2', text: '{"first_uid":"1"}', hidden: false }]);
  assert.deepEqual(copiedValuesOf({ plazma_burst2: 'not json' }, RULES), [{ name: 'plazma_burst2', text: 'not json', hidden: false }]);
  for (const nothing of [null, 'x', [], { plazma_burst2: null }, { plazma_burst2: 5 }, Object.create({ plazma_burst2: '{}' })]) assert.deepEqual(copiedValuesOf(nothing, RULES), []);
  const script = copyInScriptOf(copied);
  assert.ok(script.startsWith('<script>try{localStorage.clear();localStorage.setItem("plazma_burst2",'), script);
  assert.equal(script.indexOf('</script>'), script.length - '</script>'.length, 'the save cannot end the script early');
  assert.equal(copyInScriptOf([]), '<script>try{localStorage.clear();}catch{}</script>');
  const storage = new Map<string, string>([['old', '1']]);
  const localStorage = { clear: () => { storage.clear(); }, setItem: (name: string, value: string) => { storage.set(name, value); } };
  vm.runInNewContext(script.replace('<script>', '').replace('</script>', ''), { localStorage });
  assert.deepEqual([...storage], [['plazma_burst2', copied[0]?.text]]);
});

function fakeElectron(read: () => Promise<unknown>) {
  const calls: string[] = [];
  const session = {
    clearStorageData: () => { calls.push('clear storage'); return Promise.resolve(); },
    clearCache: () => { calls.push('clear cache'); return Promise.resolve(); },
  };
  const readers: { options: unknown; destroyed: boolean }[] = [];
  class BrowserWindow {
    destroyed = false;
    webContents = { executeJavaScript: (code: string) => { calls.push(`read ${code.includes('"plazma_burst2"') ? 'plazma_burst2' : code}`); return read(); } };
    constructor(options: unknown) { readers.push(this as unknown as { options: unknown; destroyed: boolean }); (this as unknown as { options: unknown }).options = options; }
    loadURL(url: string) { calls.push(`load ${url}`); return Promise.resolve(); }
    isDestroyed() { return this.destroyed; }
    destroy() { this.destroyed = true; calls.push('destroy reader'); }
  }
  return { calls, session, readers, BrowserWindow };
}

test('before every page load the fresh session is emptied, then the save is read from the normal session through a hidden window that is closed again', async () => {
  const fake = fakeElectron(() => Promise.resolve({ plazma_burst2: '{"first_login_proof":"abc"}' }));
  const state = createFreshSession({
    session: fake.session, openReader: () => new fake.BrowserWindow({}), readerUrl: 'https://game.test/h5/__dev/movelogblank', readScript: 'read(["plazma_burst2"])', rules: RULES, timeoutMs: 1000,
  });
  const first = await state.beforePageLoad();
  assert.deepEqual(fake.calls, ['clear storage', 'clear cache', 'load https://game.test/h5/__dev/movelogblank', 'read plazma_burst2', 'destroy reader']);
  assert.deepEqual(first, { load: 1, copied: [{ name: 'plazma_burst2', text: '{"first_login_proof":"‹redacted›"}', hidden: true }], problem: null });
  assert.equal((await state.beforePageLoad()).load, 2);

  const failing = fakeElectron(() => Promise.reject(new Error('reader crashed')));
  const failed = await createFreshSession({ session: failing.session, openReader: () => new failing.BrowserWindow({}), readerUrl: 'u', readScript: 's', rules: RULES, timeoutMs: 1000 }).beforePageLoad();
  assert.deepEqual(failed, { load: 1, copied: [], problem: 'reader crashed' });
  assert.ok(failing.readers.every((reader) => reader.destroyed));

  const hanging = fakeElectron(() => new Promise(() => undefined));
  const timedOut = await createFreshSession({ session: hanging.session, openReader: () => new hanging.BrowserWindow({}), readerUrl: 'u', readScript: 's', rules: RULES, timeoutMs: 5 }).beforePageLoad();
  assert.deepEqual(timedOut, { load: 1, copied: [], problem: 'no answer in 5 ms' });
  assert.ok(hanging.readers.every((reader) => reader.destroyed));
});

test('movelogReplayPart.freshSession: none with replay off; on, an in-memory partition with no cache; each main-frame navigation empties it and the page gets the copy-in script and the tap with its page load', async () => {
  const log = createLogger('error', quiet);
  const partitions: [string, unknown][] = [];
  const fake = fakeElectron(() => Promise.resolve({ plazma_burst2: '{"a":1}' }));
  const request = {
    client: 'official', normalPartition: null, readerUrl: 'https://game.test/h5/__dev/movelogblank', log,
    fromPartition: (partition: string, options: unknown) => { partitions.push([partition, options]); return fake.session; },
    BrowserWindow: fake.BrowserWindow,
  };
  assert.equal(movelogReplayPart.freshSession(request), null, 'no seed: movelog.replay is off');
  const commandLine = { getSwitchValue: () => '', appendSwitch: () => undefined, removeSwitch: () => undefined };
  const seed = movelogReplayPart.seedRenderers({ isOn: true, commandLine, log, chooseSeed: () => 77 });
  assert.equal(seed, 77);
  const fresh = movelogReplayPart.freshSession({ ...request, normalPartition: 'persist:sadburst', client: 'sadburst' });
  assert.ok(fresh);
  assert.deepEqual(partitions, [['movelog-replay-sadburst', { cache: false }]]);
  fresh.pageLoadStarts();
  const scripts = await fresh.pageScripts();
  assert.equal(scripts, '<script>try{localStorage.clear();localStorage.setItem("plazma_burst2","{\\"a\\":1}");}catch{}</script><script src="__dev/page/replay-tap.js?seed=77&amp;load=1&amp;copied=plazma_burst2"></script>');
  assert.deepEqual(fake.readers[0]?.options, { show: false, webPreferences: { partition: 'persist:sadburst', backgroundThrottling: false } });
  assert.equal(await fresh.pageScripts(), scripts, 'a fetch of index.html with no navigation started empties nothing');
  assert.equal(fake.calls.filter((call) => call === 'clear storage').length, 1);
  fresh.pageLoadStarts();
  fresh.pageLoadStarts();
  assert.match(await fresh.pageScripts(), /load=3/, 'navigations that start before the page asks are emptied in turn; the page gets the last');
  assert.equal(fake.calls.filter((call) => call === 'clear storage').length, 3);

  const none: IndexOptions = { hooks: null, pageScripts: '<DEV>', join: null, serverPage: null, remoteScript: null, remoteNotMarked: '', verbose: false, isServer: false, accountScript: null, firstScript: scripts };
  const html = prepareIndex('<html><head><script src="_strings.js"></script></head><body></body></html>', none).html ?? '';
  assert.ok(html.indexOf('localStorage.clear()') < html.indexOf('replay-tap.js') && html.indexOf('replay-tap.js') < html.indexOf('_strings.js'), html);
});

test('the blank page the save is read from is served only with movelog.replay on, and not to remote testers', async () => {
  const files = createRecordingFiles({ dir: '/nonexistent' });
  const log = createLogger('error', quiet);
  const call = async (replay: boolean, context = {}) => {
    const route = movelogRoutes({ files, log, replay }).find((found) => found.name === 'movelogblank');
    const request = new Request('https://game.test/h5/__dev/movelogblank');
    return route ? route.handle(request, new URL(request.url), context) : null;
  };
  assert.equal(await call(false), null);
  const response = await call(true);
  assert.equal(response?.status, 200);
  assert.match(response?.headers.get('Content-Type') ?? '', /text\/html/);
  assert.doesNotMatch(await response?.text() ?? '', /<script/i);
  assert.equal((await call(true, { remote: true }))?.status, 403);
});

function promiseScope() {
  class SubtleCrypto { digest(_algorithm: unknown, data: Uint8Array) { return Promise.resolve(new ArrayBuffer(32 + data.length * 0)); } }
  class Clipboard {
    text = 'pasted words';
    readText() { return Promise.resolve(this.text); }
    writeText(_text: string) { return Promise.resolve(); }
  }
  class Blob { text() { return Promise.resolve('blob text'); } arrayBuffer() { return Promise.reject(new Error('gone')); } bytes() { return Promise.resolve(new Uint8Array(3)); } }
  class RTCPeerConnection {
    createOffer() { return Promise.resolve({}); }
    createAnswer() { return Promise.resolve({}); }
    setLocalDescription() { return Promise.resolve(); }
    setRemoteDescription() { return Promise.resolve(); }
    addIceCandidate() { return Promise.resolve(); }
    getStats(this: unknown) { return Promise.resolve(new Map()); }
  }
  return { Error, SubtleCrypto, Clipboard, Blob, RTCPeerConnection } as Record<PropertyKey, unknown>;
}

test('crypto.subtle.digest, the clipboard, blob reads and peer connection steps mark the continuation the game waits for, right before it runs', async () => {
  const scope = fakeTapScope();
  const tap = installReplayTap(scope, 1);
  const window = promiseScope();
  let appNow = false;
  const observed = installTaskCapture(window, tap, { stack: { tapFile: 'replay-tap.js', appFolder: '/__dev/' }, isAppCaller: () => appNow });
  for (const name of ['digests', 'clipboard', 'blobs', 'peerConnection'] as const) assert.ok(observed & bit(OBSERVED_BIT[name]), name);
  const read = (): number => scope.date.now();
  const crypto = new (window.SubtleCrypto as new () => { digest(algorithm: unknown, data: Uint8Array): Promise<ArrayBuffer> })();
  const clipboard = new (window.Clipboard as new () => { readText(): Promise<string>; writeText(text: string): Promise<void> })();
  const blob = new (window.Blob as new () => { text(): Promise<string>; arrayBuffer(): Promise<ArrayBuffer> })();
  const peer = new (window.RTCPeerConnection as new () => { getStats(): Promise<unknown> })();
  assert.equal((window.RTCPeerConnection as { prototype: { getStats: { length: number; name: string } } }).prototype.getStats.name, 'getStats', 'the game sees the same name and length');

  await crypto.digest('SHA-256', new Uint8Array(5)).then(() => { read(); });
  await clipboard.readText().then(() => { read(); });
  appNow = true;
  const appRead = clipboard.readText();
  appNow = false;
  await appRead.then(() => { read(); });
  await clipboard.writeText('héllo').then(() => { read(); });
  await blob.text().then(() => { read(); });
  await blob.arrayBuffer().catch(() => { read(); });
  await peer.getStats().then(() => { read(); });

  const entries = readStream(tap.take(0), freshStreamState());
  const described = entries.map((entry) => {
    if (entry.kind === STREAM_KIND.date) return 'date';
    if ('task' in entry && entry.task.tag === 23) return `resource ${entry.task.resource} ${entry.task.size} ${entry.task.detail}${entry.task.flags & 1 ? ' app' : ''}`;
    return 'other';
  });
  assert.deepEqual(described, [
    `resource ${RESOURCE.digestDone} 5 SHA-256`, 'date',
    `resource ${RESOURCE.clipboardRead} 12 pasted words`, 'date',
    `resource ${RESOURCE.clipboardRead} 12  app`, 'date',
    `resource ${RESOURCE.clipboardWritten} 6 `, 'date',
    `resource ${RESOURCE.blobRead} 9 text`, 'date',
    `resource ${RESOURCE.blobFailed} null arrayBuffer`, 'date',
    `resource ${RESOURCE.peerStep} null getStats`, 'date',
  ]);
});
