import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CATALOG } from '#shared/features/catalog.ts';
import { resolveFlags } from '#kernel/flags/resolve.ts';
import { redactPacket } from '#console/kernel/net/redaction.ts';
import { prepareIndex, type IndexOptions } from '#wrapper/platform/index-page.ts';
import { StreamWriter, freshStreamState, readStream, splitAtEntries, type StreamEntry } from './domain/stream.ts';
import { ByteReader, ByteWriter, joinBytes } from './domain/bytes.ts';
import { readLog } from './domain/reader.ts';
import { summarize } from './domain/summary.ts';
import { dumpLines } from './domain/dump.ts';
import { stockOf } from './domain/stock.ts';
import { jsFlagsWithSeed } from './domain/seed-flag.ts';
import { fileStart, headerChunk, replayChunk, streamChunk } from './domain/writer.ts';
import { installReplayTap, replayTapIn, type TapScope } from './adapters/replay-tap.ts';
import { createNetworkCapture } from './services/network-capture.ts';
import { createRecorder, type ReplaySource } from './services/recorder.ts';
import { movelogReplayPart } from './wrapper.ts';
import { EVENT_TAG, PREAMBLE_FRAME, ROLE, STOCK_BIT, STREAM_KIND, STREAM_TAG } from './constants.ts';
import { fakeMlGame, fakeSink } from './game.fixture.ts';

const settle = () => new Promise((resolve) => { setImmediate(resolve); });

function fakeScope(start = 1_767_225_600_000) {
  let time = start;
  let precise = 1000.25;
  let next = 0;
  const randoms = Array.from({ length: 64 }, (_, index) => (index * 0.37) % 1);
  const scope = {
    date: { now: () => time },
    performance: { owner: 'performance', now(this: { owner: string }) { assert.equal(this.owner, 'performance'); return precise; } },
    math: { random: () => randoms[next++ % randoms.length] ?? 0 },
  };
  return {
    scope: scope as unknown as TapScope,
    raw: scope,
    tick: (ms = 16) => { time += ms; precise += ms + 0.005; },
    expectedRandoms: (count: number) => randoms.slice(0, count),
  };
}

test('the stream codec: clock reads, random runs, app random calls and messages come back in order', () => {
  const writer = new StreamWriter();
  writer.date(1_767_225_600_000);
  writer.date(1_767_225_600_016);
  writer.date(1_767_225_600_016);
  writer.date(1_767_225_600_016);
  writer.date(1_767_225_599_990);
  writer.performance(1234.567891);
  writer.random(false);
  writer.random(false);
  writer.random(true);
  writer.random(false);
  writer.message(42, 'héllo\x01\x02 world');
  writer.date(1_767_225_700_000);
  writer.performance(1234.6);
  writer.performance(1250.105);
  writer.command('fps 60 high');
  const entries = readStream(writer.take(0), freshStreamState());
  assert.deepEqual(entries, [
    { kind: STREAM_KIND.date, value: 1_767_225_600_000 },
    { kind: STREAM_KIND.date, value: 1_767_225_600_016 },
    { kind: STREAM_KIND.date, value: 1_767_225_600_016 },
    { kind: STREAM_KIND.date, value: 1_767_225_600_016 },
    { kind: STREAM_KIND.date, value: 1_767_225_599_990 },
    { kind: STREAM_KIND.performance, value: 1234.567891 },
    { kind: STREAM_KIND.random, count: 2 },
    { kind: STREAM_KIND.toolRandom, count: 1 },
    { kind: STREAM_KIND.random, count: 1 },
    { kind: STREAM_KIND.message, connection: 42, text: 'héllo\x01\x02 world' },
    { kind: STREAM_KIND.date, value: 1_767_225_700_000 },
    { kind: STREAM_KIND.performance, value: 1234.6 },
    { kind: STREAM_KIND.performance, value: 1250.105 },
    { kind: STREAM_KIND.tagged, tag: STREAM_TAG.command, text: 'fps 60 high' },
  ]);
  const micros = new StreamWriter();
  micros.performance(5000.1);
  const before = micros.length;
  micros.performance(5016.8);
  assert.ok(micros.length - before <= 4, 'a performance.now read in whole microseconds is a small change, not 8 bytes');
  const small = new StreamWriter();
  small.date(5);
  small.date(10);
  assert.equal(small.length, 2, 'a small change fits in the entry byte');
  for (let index = 0; index < 40; index++) small.date(10);
  assert.equal(small.take(0).length, 4, 'the same Date.now value read again is a run, not one byte per read');
});

test('varints hold numbers up to 2^53, and a stream split at entries reads the same', () => {
  const writer = new ByteWriter();
  for (const value of [0, 127, 128, 300, 2 ** 40 + 5, Number.MAX_SAFE_INTEGER]) writer.varint(value);
  const reader = new ByteReader(writer.done());
  assert.deepEqual([0, 1, 2, 3, 4, 5].map(() => reader.varint()), [0, 127, 128, 300, 2 ** 40 + 5, Number.MAX_SAFE_INTEGER]);
  const stream = new StreamWriter();
  for (let index = 0; index < 500; index++) {
    stream.date(1_000_000 + index * 17);
    stream.message(index % 3, 'x'.repeat(index % 50));
    stream.random(index % 7 === 0);
  }
  const bytes = stream.take(0);
  const parts = splitAtEntries(bytes, 300);
  assert.ok(parts.length > 10);
  assert.ok(parts.every((part) => part.length <= 300));
  const state = freshStreamState();
  const joined: StreamEntry[] = parts.flatMap((part) => readStream(part, state));
  assert.deepEqual(joined, readStream(bytes, freshStreamState()));
});

test('the tap passes clocks and random values through unchanged, keeps the first 20 randoms, and leaves the app\'s own reads out', () => {
  const fake = fakeScope();
  const tap = installReplayTap(fake.scope, 987654);
  assert.equal(replayTapIn(fake.raw.math), tap);
  assert.equal(Object.keys(fake.raw.math).includes(String(Symbol.for('pb2.movelog.replay'))), false);
  const seen = [fake.raw.date.now(), fake.raw.performance.now()];
  const randoms = Array.from({ length: 25 }, () => fake.raw.math.random());
  assert.deepEqual(randoms, fake.expectedRandoms(25));
  assert.deepEqual(tap.firstRandoms(), fake.expectedRandoms(20));
  let tool = true;
  tap.setToolCheck(() => tool);
  fake.tick();
  fake.raw.date.now();
  fake.raw.math.random();
  tool = false;
  fake.raw.date.now();
  assert.equal(tap.randomCalls(), 26);
  const entries = readStream(tap.take(0), freshStreamState());
  assert.deepEqual(entries, [
    { kind: STREAM_KIND.date, value: seen[0] },
    { kind: STREAM_KIND.performance, value: seen[1] },
    { kind: STREAM_KIND.random, count: 25 },
    { kind: STREAM_KIND.toolRandom, count: 1 },
    { kind: STREAM_KIND.date, value: (seen[0] ?? 0) + 16 },
  ]);
  assert.equal(tap.seed, 987654);
});

test('past its size limit the tap starts its stream again and says so', () => {
  const fake = fakeScope();
  const tap = installReplayTap(fake.scope, 1, 64);
  fake.raw.math.random();
  for (let index = 0; index < 40; index++) {
    fake.tick();
    fake.raw.date.now();
  }
  assert.ok(tap.epoch() > 0);
  assert.equal(tap.randomCallsAtEpoch(), 1);
  assert.ok(tap.length() <= 64);
});

test('received packets keep every byte except the password and auth parts netlog hides', () => {
  const digits = '0123456789';
  const typeName = (type: number) => ({ 7: 'RELIABLE_AUTHENTICATE', 8: 'RELIABLE_CHAT' } as Record<number, string>)[type] ?? null;
  const chat = ['8', 'hello', 'world'].join('\x02');
  const login = ['7', 'bob', 'hunter2', 'x'].join('\x02');
  const plain = ['12', 'state', '1', chat].join('\x01');
  assert.equal(redactPacket(plain, digits, typeName), plain);
  const withLogin = ['12', 'state', '1', chat, '2', login].join('\x01');
  const redacted = redactPacket(withLogin, digits, typeName);
  assert.equal(redacted.includes('hunter2'), false);
  assert.equal(redacted, ['12', 'state', '1', chat, '2', ['7', 'bob', '‹redacted›', 'x'].join('\x02')].join('\x01'));
});

test('the network capture numbers each connection and notes what it receives, redacted, before the game handles it', () => {
  const fake = fakeScope();
  const tap = installReplayTap(fake.scope, 5);
  const handled: string[] = [];
  class Connection { receive(text: string) { handled.push(text); } }
  const network = {
    connectionPrototype: () => Connection.prototype,
    receiveMethodName: () => 'receive',
    digits: () => '0123456789',
    typeName: (type: number) => (type === 7 ? 'RELIABLE_AUTHENTICATE' : null),
  };
  const capture = createNetworkCapture(network, tap);
  assert.equal(capture.start(), true);
  const lobby = new Connection();
  const match = new Connection();
  lobby.receive('1\x01\x012\x017\x02bob\x02secret');
  match.receive('a');
  lobby.receive('b');
  assert.deepEqual(handled, ['1\x01\x012\x017\x02bob\x02secret', 'a', 'b'], 'the game still gets the message as it came');
  assert.deepEqual(readStream(tap.take(0), freshStreamState()), [
    { kind: STREAM_KIND.message, connection: 1, text: '1\x01\x012\x017\x02bob\x02‹redacted›' },
    { kind: STREAM_KIND.message, connection: 2, text: 'a' },
    { kind: STREAM_KIND.message, connection: 1, text: 'b' },
  ]);
  capture.stop();
  lobby.receive('c');
  assert.equal(readStream(tap.take(0), freshStreamState()).length, 3);
});

const NO_FLAGS = Object.freeze({ features: '', capabilities: '', settingOwners: '', binds: '' });
const plainStock = (stock = 0, settings = '') => ({ stock, settings, ...NO_FLAGS });

function replaySetup(replay: ReplaySource | null) {
  const game = fakeMlGame();
  const sink = fakeSink();
  let time = 1_767_225_600_000;
  const recorder = createRecorder({ game, sink, now: () => time, onPageHide: () => undefined, settings: { auto: () => false, maps: () => [] }, replay });
  const step = () => { time += 16; recorder.frame(); };
  return { game, sink, recorder, step };
}

test('a replay recording holds the seed, the first randoms, the stream from page load, each frame\'s reads and the commands', async () => {
  const fake = fakeScope();
  const tap = installReplayTap(fake.scope, 424242);
  for (let index = 0; index < 22; index++) fake.raw.math.random();
  fake.raw.date.now();
  tap.message(1, 'lobby hello');
  const stock = plainStock(1 << STOCK_BIT.settings, 'fps=60');
  const { sink, recorder, step } = replaySetup({ tap: () => tap, stock: () => stock });
  assert.equal(recorder.start({ keep: false, filter: { mode: 'all', selectors: [] }, replay: true, now: true }), 'recording');
  assert.equal(recorder.status().replay, true);
  fake.tick();
  fake.raw.date.now();
  fake.raw.math.random();
  step();
  recorder.command('fps 60 high');
  fake.tick();
  fake.raw.performance.now();
  tap.message(2, 'state');
  step();
  step();
  recorder.stop();
  await settle();
  const [post] = sink.posts;
  assert.ok(post);
  const log = readLog(sink.bytesOf(post.recording));
  assert.equal(log.version, 3);
  assert.deepEqual(log.replay, { seed: 424242, firstRandoms: fake.expectedRandoms(20), randomCallsBefore: 0, complete: true, stock: stock.stock, settings: 'fps=60', ...NO_FLAGS });
  assert.deepEqual(log.streams.map((stream) => [stream.frame, stream.entries.map((entry) => entry.kind)]), [
    [PREAMBLE_FRAME, [STREAM_KIND.random, STREAM_KIND.date, STREAM_KIND.message]],
    [0, [STREAM_KIND.date, STREAM_KIND.random]],
    [1, [STREAM_KIND.performance, STREAM_KIND.message]],
  ]);
  assert.deepEqual(log.events.filter((event) => event.tag === EVENT_TAG.command), [{ frame: 0, tag: EVENT_TAG.command, label: 'fps 60 high' }]);
  const summary = summarize(log);
  assert.equal(summary.replay?.stream.gameRandomCalls, 23);
  assert.equal(summary.replay?.stream.messages, 2);
  assert.deepEqual(summary.replay?.commands, [{ frame: 0, label: 'fps 60 high' }]);
  assert.match(dumpLines('f.pb2ml', log, { slot: null, limit: 10 }).join('\n'), /replay: seed 424242, 20 first random values, stream from page load, console settings changed, settings fps=60[\s\S]*event: command "fps 60 high"/);
});

test('a replay recording is refused without the tap, a plain recording has no stream, and a cut stream is marked', async () => {
  assert.throws(() => replaySetup(null).recorder.start({ keep: false, filter: { mode: 'all', selectors: [] }, replay: true }), /PB2_FEATURES=\+movelog\.replay/);
  const fake = fakeScope();
  const tap = installReplayTap(fake.scope, 3, 200);
  const plain = replaySetup({ tap: () => tap, stock: () => plainStock() });
  plain.recorder.start({ keep: false, filter: { mode: 'all', selectors: [] } });
  plain.step();
  plain.recorder.stop();
  await settle();
  const plainLog = readLog(plain.sink.bytesOf(plain.sink.posts[0]?.recording ?? ''));
  assert.equal(plainLog.replay, null);
  assert.equal(plainLog.streams.length, 0);
  plainLog.events.forEach((event) => assert.notEqual(event.tag, EVENT_TAG.command));
  const cut = replaySetup({ tap: () => tap, stock: () => plainStock() });
  cut.recorder.start({ keep: false, filter: { mode: 'all', selectors: [] }, replay: true, now: true });
  for (let index = 0; index < 300; index++) {
    fake.tick();
    fake.raw.date.now();
  }
  cut.step();
  cut.recorder.stop();
  await settle();
  const cutLog = readLog(cut.sink.bytesOf(cut.sink.posts[0]?.recording ?? ''));
  assert.equal(summarize(cutLog).replay?.stream.restarts, 1);
  assert.equal(cutLog.truncated, false);
});

test('a version 1 file still reads, and the reader takes REPLAY and STREAM chunks', () => {
  const header = { gameBuild: 'v1', mapId: 'm', matchId: '', role: ROLE.singleplayer, ranked: false, startTime: 0, localSlot: 0, filter: 'all', presentFields: 0 };
  const versionOne = joinBytes([fileStart(), headerChunk(header)]);
  versionOne[5] = 1;
  assert.equal(readLog(versionOne).version, 1);
  const writer = new StreamWriter();
  writer.date(5);
  const log = readLog(joinBytes([fileStart(), headerChunk(header), replayChunk({ seed: 9, firstRandoms: [0.5], randomCallsBefore: 3, complete: false, stock: 0, settings: '', ...NO_FLAGS }), streamChunk({ frame: 4, flags: 1, bytes: writer.take(0) })]));
  assert.equal(log.replay?.randomCallsBefore, 3);
  assert.deepEqual(log.streams, [{ frame: 4, flags: 1, entries: [{ kind: STREAM_KIND.date, value: 5 }] }]);
});

test('stock state: flags for hooks, mods, settings and the task guard, and the settings as key=value', () => {
  assert.deepEqual(stockOf({ hooks: false, mods: false, taskGuard: false, settings: {} }), plainStock());
  assert.deepEqual(stockOf({ hooks: true, mods: true, taskGuard: true, settings: { fps: 60, fly: 'on' } }), plainStock(0b1111, 'fly=on; fps=60'));
});

test('the seed goes into js-flags next to the flags already there, chosen per run, and the tap script carries it', () => {
  assert.equal(jsFlagsWithSeed('', 7), '--random-seed=7');
  assert.equal(jsFlagsWithSeed('--expose-gc --random-seed=3', 7), '--expose-gc --random-seed=7');
  const switches = new Map<string, string>([['js-flags', '--max-old-space-size=4096']]);
  const commandLine = {
    getSwitchValue: (name: string) => switches.get(name) ?? '',
    appendSwitch: (name: string, value = '') => { switches.set(name, value); },
    removeSwitch: (name: string) => { switches.delete(name); },
  };
  const log = { event: () => undefined } as unknown as Parameters<typeof movelogReplayPart.seedRenderers>[0]['log'];
  assert.equal(movelogReplayPart.seedRenderers({ isOn: false, commandLine, log }), null);
  assert.equal(switches.get('js-flags'), '--max-old-space-size=4096');
  const seed = movelogReplayPart.seedRenderers({ isOn: true, commandLine, log });
  assert.ok(seed !== null && Number.isInteger(seed) && seed > 0 && seed < 2 ** 31);
  assert.equal(switches.get('js-flags'), `--max-old-space-size=4096 --random-seed=${seed}`);
  assert.equal(movelogReplayPart.pageScript(), `<script src="__dev/page/replay-tap.js?seed=${seed}"></script>`);
  const seeds = new Set(Array.from({ length: 5 }, () => movelogReplayPart.seedRenderers({ isOn: true, commandLine, log })));
  assert.ok(seeds.size > 1, 'a new seed each run');
});

test('the tap script goes before every other script; movelog.replay is off unless asked for', () => {
  const none: IndexOptions = { hooks: null, pageScripts: '<DEV>', join: null, serverPage: null, remoteScript: null, remoteNotMarked: '', verbose: false, isServer: false, accountScript: '<script>ACCOUNT</script>' };
  const html = prepareIndex('<body><script src="_strings.js"></script><script src="scripts/main.js"></script><script>//# sourceURL=scripts/main.js</script></body>', { ...none, firstScript: '<script>TAP</script>' }).html ?? '';
  assert.ok(html.indexOf('TAP') < html.indexOf('ACCOUNT') && html.indexOf('ACCOUNT') < html.indexOf('_strings.js'), html);
  const resolve = (envToggles: { id: string; on: boolean }[]) => resolveFlags({ catalog: CATALOG, fileOverrides: {}, fileUnknownIds: [], envToggles, mode: 'local', client: 'official' });
  assert.equal(resolve([]).capabilities['movelog.replay']?.on, false);
  assert.equal(resolve([]).capabilities['movelog.record']?.on, true);
  assert.equal(resolve([{ id: 'movelog.replay', on: true }]).capabilities['movelog.replay']?.on, true);
  assert.equal(resolve([{ id: 'movelog.replay', on: true }, { id: 'movelog.record', on: false }]).capabilities['movelog.replay']?.on, false);
});

test('tool time covers the app\'s own code while it runs, and ends even when that code throws', async () => {
  const { asTool, asToolHandler, isToolTime } = await import('#console/kernel/core/tool-time.ts');
  assert.equal(isToolTime(), false);
  assert.equal(asTool(() => isToolTime()), true);
  assert.throws(() => asTool(() => { throw new Error('boom'); }));
  assert.equal(isToolTime(), false);
  let inside = false;
  asToolHandler(() => { inside = isToolTime(); })();
  assert.equal(inside, true);
});
