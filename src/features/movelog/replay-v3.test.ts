import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ByteReader, ByteWriter, joinBytes } from './domain/bytes.ts';
import { StreamWriter, coarseFormOf, freshStreamState, readStream, type StreamEntry } from './domain/stream.ts';
import { freshInputState, readInput, writeInput, type InputEntry } from './domain/input.ts';
import { readLog } from './domain/reader.ts';
import { summarize } from './domain/summary.ts';
import { dumpLines } from './domain/dump.ts';
import { difficultyOf, notKeptText, savedText, scaleOf, settingsText } from './domain/start.ts';
import { inertSettingsOf, stockOf } from './domain/stock.ts';
import { fileStart, headerChunk, startChunk } from './domain/writer.ts';
import { installReplayTap, type TapScope } from './adapters/replay-tap.ts';
import { installInputCapture, type CaptureScope } from './adapters/input-capture.ts';
import { createRecorder, type ReplaySource } from './services/recorder.ts';
import { CHUNK, DIFFICULTY, INPUT_FLAG_BIT, PREAMBLE_FRAME, ROLE, START_KIND, STORAGE_FLAG_BIT, STREAM_KIND, STREAM_TAG, TARGET, VISIBILITY } from './constants.ts';
import { fakeMlGame, fakeSink } from './game.fixture.ts';

const settle = () => new Promise((resolve) => { setImmediate(resolve); });
const bit = (index: number) => 1 << index;
const EVERYONE = { mode: 'all', selectors: [] } as const;

function fakeScope() {
  let time = 1_767_225_600_000;
  const scope = { date: { now: () => time }, performance: { now: () => 1000.5 }, math: { random: () => 0.25 } };
  return { scope: scope as unknown as TapScope, raw: scope, tick: () => { time += 16; } };
}

test('exact numbers: whole changes are varints, float32 values take 4 bytes, anything else 8, and every value comes back bit for bit', () => {
  const values = [0, 1, -1, 640, 639, 1e6, -0, 0.5, 412.79998779296875, 407.64337158203125, -0, -3.5, 0.1, 1 / 3, 2 ** 52 + 2, Number.NaN, Number.POSITIVE_INFINITY];
  const writer = new ByteWriter();
  let base = 0;
  for (const value of values) {
    writer.exact(value, base);
    base = Number.isFinite(value) ? value : 0;
  }
  const reader = new ByteReader(writer.done());
  base = 0;
  for (const value of values) {
    const read = reader.exact(base);
    assert.ok(Object.is(read, value), `${value} came back as ${read}`);
    base = Number.isFinite(value) ? value : 0;
  }
  const small = new ByteWriter().exact(641, 640);
  assert.equal(small.length, 1);
  assert.ok(new ByteWriter().exact(407.64337158203125, 407.70001220703125).length <= 3, 'a float32 near the last one is a small change of its bits');
});

test('performance.now: a value read again is a run, a 100 µs value with float noise is about 5 bytes, and all of them come back exactly', () => {
  const values = [21094.30000001192, 21094.40000000596, 21135.20000001788, 21135.5, 21135.5, 21135.5, 21135.59999999404, 21135.59999999404, 21169, 21169.09999999404, 1234.567891, 0.3, 5e-324, -0];
  const writer = new StreamWriter();
  for (const value of values) writer.performance(value);
  const back = readStream(writer.take(0), freshStreamState()).map((entry) => (entry.kind === STREAM_KIND.performance ? entry.value : Number.NaN));
  assert.equal(back.length, values.length);
  values.forEach((value, index) => assert.ok(Object.is(back[index], value), `${value} came back as ${back[index]}`));
  assert.ok(coarseFormOf(21094.30000001192));
  const repeats = new StreamWriter();
  repeats.performance(21135.5);
  const first = repeats.take(0).length;
  for (let index = 0; index < 20; index++) repeats.performance(21135.5);
  assert.equal(repeats.take(0).length, first + 1, 'twenty repeats are one byte');
  const coarse = new StreamWriter();
  coarse.performance(21094.30000001192);
  const before = coarse.take(0).length;
  coarse.performance(21094.40000000596);
  assert.ok(coarse.take(0).length - before <= 5);
});

const SAMPLE_INPUTS: readonly InputEntry[] = Object.freeze([
  { tag: STREAM_TAG.view, flags: 0, target: TARGET.none, innerWidth: 1280, innerHeight: 720, pixelRatio: 1.25, clientWidth: 1280, clientHeight: 720, scrollX: 0, scrollY: 0 },
  { tag: STREAM_TAG.keyDown, flags: bit(INPUT_FLAG_BIT.shift), target: TARGET.body, code: 'KeyD', key: 'D', keyCode: 68, which: 68, location: 0, repeat: false, composing: false },
  { tag: STREAM_TAG.keyUp, flags: 0, target: TARGET.body, code: 'KeyD', key: 'd', keyCode: 68, which: 68, location: 0, repeat: true, composing: false },
  { tag: STREAM_TAG.pointerMove, flags: 0, target: TARGET.canvas, button: -1, buttons: 1, clientX: 640.5, clientY: 359.79998779296875, pageX: 640.5, pageY: 359.79998779296875, movementX: 3, movementY: -2 },
  { tag: STREAM_TAG.mouseDown, flags: 0, target: TARGET.canvas, button: 2, buttons: 2, clientX: 641, clientY: 360, pageX: 641, pageY: 380, movementX: 0, movementY: 0 },
  { tag: STREAM_TAG.wheel, flags: bit(INPUT_FLAG_BIT.ctrl), target: TARGET.canvas, button: 0, buttons: 0, clientX: 641, clientY: 360, pageX: 641, pageY: 360, movementX: 0, movementY: 0, deltaMode: 0, deltaX: 0, deltaY: -53.000003814697266, deltaZ: 0 },
  { tag: STREAM_TAG.contextMenu, flags: 0, target: TARGET.canvas, button: 2, buttons: 0, clientX: 641, clientY: 360, pageX: 641, pageY: 360, movementX: 0, movementY: 0 },
  { tag: STREAM_TAG.focus, flags: 0, target: TARGET.window },
  { tag: STREAM_TAG.blur, flags: 0, target: TARGET.textField },
  { tag: STREAM_TAG.visibility, flags: 0, target: TARGET.document, state: VISIBILITY.hidden },
  { tag: STREAM_TAG.pointerLock, flags: 0, target: TARGET.document, lockTarget: TARGET.body },
  { tag: STREAM_TAG.input, flags: 0, target: TARGET.textField, value: 'gg wp' },
  { tag: STREAM_TAG.gamePointer, x: 400.25, y: 200 },
  { tag: STREAM_TAG.mouseOver, flags: 0, target: TARGET.element, button: 0, buttons: 0, clientX: 10, clientY: 10, pageX: 10, pageY: 10, movementX: 0, movementY: 0 },
]);

test('every input entry comes back as it went in, in order with the clock reads around it', () => {
  const writer = new StreamWriter();
  writer.date(1000);
  for (const entry of SAMPLE_INPUTS) writer.input(entry);
  writer.command('fps 60 high');
  writer.date(1016);
  const entries = readStream(writer.take(0), freshStreamState());
  assert.deepEqual(entries[0], { kind: STREAM_KIND.date, value: 1000 });
  assert.deepEqual(entries.slice(1, -2).map((entry) => (entry.kind === STREAM_KIND.tagged && 'input' in entry ? entry.input : null)), SAMPLE_INPUTS);
  assert.deepEqual(entries.at(-2), { kind: STREAM_KIND.tagged, tag: STREAM_TAG.command, text: 'fps 60 high' });
  const state = freshInputState();
  const move = new ByteWriter();
  writeInput(move, state, SAMPLE_INPUTS[3] as InputEntry);
  const first = move.length;
  writeInput(move, state, { ...(SAMPLE_INPUTS[3] as InputEntry & { clientX: number }), clientX: 641.5, pageX: 641.5, movementX: 1, movementY: 0 } as InputEntry);
  assert.ok(move.length - first <= 9, `a pointer move by a whole pixel took ${move.length - first} bytes`);
  assert.equal(readInput(new ByteReader(move.done()), freshInputState(), STREAM_TAG.pointerMove).tag, STREAM_TAG.pointerMove);
});

type Listener = (event: object) => void;
function fakeTarget() {
  const capture: Record<string, Listener[]> = {};
  return {
    capture,
    addEventListener(type: string, listener: Listener, options?: { capture?: boolean }) {
      if (options?.capture) (capture[type] ??= []).push(listener);
    },
  };
}

function fakePage() {
  const windowTarget = Object.assign(fakeTarget(), { innerWidth: 1280, innerHeight: 720, devicePixelRatio: 1, scrollX: 0, scrollY: 0 });
  const body = { tagName: 'BODY', clientWidth: 1280, clientHeight: 720 };
  const documentTarget = Object.assign(fakeTarget(), { body, visibilityState: 'visible', pointerLockElement: null });
  const gameSaw: string[] = [];
  function dispatch(type: string, target: unknown, fields: Record<string, unknown> = {}) {
    let stopped = false;
    const event = { type, target, isTrusted: true, shiftKey: false, ctrlKey: false, altKey: false, metaKey: false, stopImmediatePropagation: () => { stopped = true; }, ...fields };
    for (const listener of windowTarget.capture[type] ?? []) listener(event);
    if (target === windowTarget) return gameSaw.push(type);
    for (const listener of documentTarget.capture[type] ?? []) {
      listener(event);
      if (stopped) return gameSaw.length;
    }
    return gameSaw.push(type);
  }
  return { scope: { window: windowTarget, document: documentTarget } as unknown as CaptureScope, windowTarget, documentTarget, body, dispatch, gameSaw };
}

const inputsOf = (entries: readonly StreamEntry[]): InputEntry[] => entries.flatMap((entry) => (entry.kind === STREAM_KIND.tagged && 'input' in entry ? [entry.input] : []));

test('the input capture notes every event before the game, leaves the event alone, hides passwords and the app\'s own fields, and marks what the app kept from the game', () => {
  const fake = fakeScope();
  const tap = installReplayTap(fake.scope, 1);
  const page = fakePage();
  const control = installInputCapture(page.scope, tap);
  assert.equal(tap.inputs(), control);
  const appField = { tagName: 'INPUT', type: 'text', value: 'netsave' };
  control.setAppTargetCheck((target) => target === appField);
  const console = (event: object) => {
    const key = event as { code?: string; stopImmediatePropagation(): void };
    if (key.code === 'F4') key.stopImmediatePropagation();
  };
  page.documentTarget.addEventListener('keydown', console, { capture: true });
  control.watchDelivery(page.documentTarget as unknown as EventTarget);
  page.dispatch('keydown', page.body, { code: 'KeyW', key: 'w', keyCode: 87, which: 87, location: 0, repeat: false, isComposing: false });
  page.dispatch('keydown', page.body, { code: 'F4', key: 'F4', keyCode: 115, which: 115, location: 0, repeat: false, isComposing: false });
  page.dispatch('keydown', { tagName: 'INPUT', type: 'password', value: 'hunter2' }, { code: 'KeyH', key: 'h', keyCode: 72, which: 72, location: 0, repeat: false, isComposing: false });
  page.dispatch('input', appField);
  page.dispatch('pointermove', { tagName: 'CANVAS' }, { button: 0, buttons: 0, clientX: 100.5, clientY: 50, pageX: 100.5, pageY: 50, movementX: 0, movementY: 0 });
  page.windowTarget.innerWidth = 1920;
  page.dispatch('resize', page.windowTarget);
  page.documentTarget.visibilityState = 'hidden';
  page.dispatch('visibilitychange', page.documentTarget);
  page.dispatch('wheel', { tagName: 'CANVAS' }, { button: 0, buttons: 0, clientX: 100.5, clientY: 50, pageX: 100.5, pageY: 50, movementX: 0, movementY: 0, deltaMode: 0, deltaX: 0, deltaY: 100, deltaZ: 0 });
  assert.deepEqual(page.gameSaw, ['keydown', 'keydown', 'input', 'pointermove', 'resize', 'visibilitychange', 'wheel'], 'the game gets every event the app does not keep');
  const inputs = inputsOf(readStream(tap.take(0), freshStreamState()));
  const appTook = bit(INPUT_FLAG_BIT.appTook);
  const redacted = bit(INPUT_FLAG_BIT.redacted);
  assert.equal(inputs[0]?.tag, STREAM_TAG.view, 'the view size is the first entry');
  const [, walk, hotkey, password, typed, move, resize, hidden, wheel] = inputs as unknown as Record<string, unknown>[];
  assert.deepEqual([walk?.code, walk?.keyCode, walk?.target, Number(walk?.flags) & appTook], ['KeyW', 87, TARGET.body, 0]);
  assert.deepEqual([hotkey?.code, Number(hotkey?.flags) & appTook], ['F4', appTook], 'a key the app swallowed is marked');
  assert.deepEqual([password?.code, password?.key, password?.keyCode, Number(password?.flags) & redacted], ['', '', 0, redacted]);
  assert.deepEqual([typed?.value, typed?.target, Number(typed?.flags) & redacted], ['', TARGET.app, redacted]);
  assert.deepEqual([move?.clientX, move?.target], [100.5, TARGET.canvas]);
  assert.deepEqual([resize?.tag, resize?.innerWidth, Number(resize?.flags) & appTook], [STREAM_TAG.view, 1920, 0]);
  assert.equal(hidden?.state, VISIBILITY.hidden);
  assert.equal(wheel?.deltaY, 100);
  assert.equal(JSON.stringify(inputs).includes('hunter2'), false);
});

function startSetup(source: Partial<ReplaySource> = {}) {
  const fake = fakeScope();
  const tap = installReplayTap(fake.scope, 77);
  const game = fakeMlGame();
  game.label = 'menu';
  const sink = fakeSink();
  const starts: number[] = [];
  const replay: ReplaySource = {
    tap: () => tap,
    stock: () => stockOf({ hooks: false, mods: false, taskGuard: false, settings: { fly_speed: 3 }, featuresOn: ['movelog'], capabilitiesOn: ['movelog.replay'], settingOwners: { fly_speed: 'movement' } }),
    startState: (counters) => {
      starts.push(counters.kind);
      return {
        ...counters, difficulty: DIFFICULTY.hard, multiplayer: false, mapHash: new Uint8Array(32).fill(7), mapBytes: 1234, gameSettings: '{"LOCK_CURSOR":0}',
        view: { innerWidth: 1280, innerHeight: 720, pixelRatio: 1, canvasWidth: 1280, canvasHeight: 640, canvasLeft: 0, canvasTop: 40, canvasScale: 1 },
        pointerLock: TARGET.none, gamePointerX: 400, gamePointerY: 200,
        storage: [savedText('plazma_burst2', '{"first_uid":"1","first_login_proof":"abc"}', ['first_login_proof'], '‹redacted›')],
      };
    },
    gamePointer: () => ({ x: 400, y: 200 }),
    ...source,
  };
  const recorder = createRecorder({ game, sink, now: () => 1_767_225_600_000, onPageHide: () => undefined, settings: { auto: () => false, maps: () => [] }, replay });
  return { fake, tap, game, sink, recorder, starts };
}

test('a replay recording armed in a menu starts at the next level start and holds the start state; typed in a level it waits for the next one; --now starts mid-level and says so', async () => {
  const menu = startSetup();
  assert.equal(menu.recorder.start({ keep: false, filter: EVERYONE, replay: true }), 'waiting');
  menu.recorder.frame();
  assert.equal(menu.recorder.isRecording(), false);
  menu.game.label = 'gaming';
  menu.recorder.frame();
  assert.equal(menu.recorder.isRecording(), true);
  assert.equal(menu.recorder.status().replayStart, START_KIND.levelStart);
  menu.recorder.frame();
  menu.recorder.stop();
  await settle();
  const log = readLog(menu.sink.bytesOf(menu.sink.posts[0]?.recording ?? ''));
  assert.equal(log.version, 4);
  assert.equal(log.start?.kind, START_KIND.levelStart);
  assert.equal(log.start?.pageFrame, 2);
  assert.equal(log.start?.difficulty, DIFFICULTY.hard);
  assert.equal(log.start?.storage[0]?.text, '{"first_uid":"1","first_login_proof":"‹redacted›"}');
  assert.equal(log.replay?.features, 'movelog');
  assert.deepEqual(summarize(log).replay?.inert, [{ key: 'fly_speed', owner: 'movement' }]);
  assert.ok(log.streams.some((stream) => stream.frame === PREAMBLE_FRAME));
  assert.ok(log.streams.some((stream) => stream.entries.some((entry) => entry.kind === STREAM_KIND.tagged && entry.tag === STREAM_TAG.gamePointer)));
  const dump = dumpLines('f.pb2ml', log, { slot: null, limit: 5 }).join('\n');
  assert.match(dump, /start: at a level start, page frame 2, difficulty hard, map 1234 bytes sha256 0707.*plazma_burst2 \d+ bytes \(secrets hidden\)/);
  assert.match(dump, /settings of features that were off \(inert\): fly_speed \(movement\)/);
  assert.match(dump, /inputs: game pointer 1/, 'the game pointer is written when it changes, not every frame');

  const level = startSetup();
  level.game.label = 'gaming';
  level.recorder.frame();
  assert.equal(level.recorder.start({ keep: false, filter: EVERYONE, replay: true }), 'waiting');
  level.recorder.frame();
  assert.equal(level.recorder.isRecording(), false, 'not in the level already running');
  level.game.token = {};
  level.recorder.frame();
  assert.equal(level.recorder.isRecording(), true, 'the level started again: recording');

  const now = startSetup();
  now.game.label = 'gaming';
  assert.equal(now.recorder.start({ keep: false, filter: EVERYONE, replay: true, now: true }), 'recording');
  assert.deepEqual(now.starts, [START_KIND.midLevel]);
  assert.throws(() => startSetup().recorder.start({ keep: false, filter: EVERYONE, replay: true, now: true }), /not in a match or level/);
});

test('a START chunk reads back; a version 2 REPLAY chunk without the version 3 fields still reads', () => {
  const header = { gameBuild: 'v1', mapId: 'm', matchId: '', role: ROLE.singleplayer, ranked: false, startTime: 0, localSlot: 0, filter: 'all', presentFields: 0 };
  const start = {
    kind: START_KIND.midLevel, pageFrame: 9, randomCalls: 120, dateReads: 30, performanceReads: 4, streamBytes: 500, difficulty: DIFFICULTY.easy, multiplayer: true,
    mapHash: new Uint8Array(32).fill(1), mapBytes: 10, gameSettings: '{}',
    view: { innerWidth: 1, innerHeight: 2, pixelRatio: 3, canvasWidth: 4, canvasHeight: 5, canvasLeft: 6, canvasTop: 7, canvasScale: 0.8 },
    pointerLock: TARGET.body, gamePointerX: 1.5, gamePointerY: 2.5, storage: [notKeptText('other', 'secret value')],
  };
  const log = readLog(joinBytes([fileStart(), headerChunk(header), startChunk(start)]));
  assert.deepEqual(log.start, { ...start, storage: [{ name: 'other', flags: bit(STORAGE_FLAG_BIT.notStored), bytes: 12, text: '' }] });
  const versionTwo = new ByteWriter();
  versionTwo.u8(CHUNK.replay).u32(0).u32(5).u8(0).f64(0).u8(1).u8(0).string('');
  versionTwo.setU32At(1, versionTwo.length - 5);
  const bytes = joinBytes([fileStart(), headerChunk(header), versionTwo.done()]);
  bytes[5] = 2;
  assert.deepEqual(readLog(bytes).replay, { seed: 5, firstRandoms: [], randomCallsBefore: 0, complete: true, stock: 0, settings: '', features: '', capabilities: '', settingOwners: '', binds: '' });
});

test('start state helpers: difficulty from the game\'s three flags, the save with its login proof hidden, the canvas scale, settings as sorted JSON; inert settings', () => {
  assert.equal(difficultyOf({ impossible: false, easy: false, hard: false }), DIFFICULTY.normal);
  assert.equal(difficultyOf({ impossible: true, easy: true, hard: false }), DIFFICULTY.impossible);
  assert.equal(difficultyOf({ impossible: false, easy: true, hard: false }), DIFFICULTY.easy);
  assert.equal(difficultyOf({ impossible: false, easy: false, hard: true }), DIFFICULTY.hard);
  assert.equal(difficultyOf({ impossible: false, easy: undefined, hard: true }), DIFFICULTY.unknown);
  const plain = '{"a":1,"first_login_proof":""}';
  assert.deepEqual(savedText('s', plain, ['first_login_proof'], 'X'), { name: 's', flags: 0, bytes: plain.length, text: plain });
  assert.equal(savedText('s', '{"a":1,"first_login_proof":"p"}', ['first_login_proof'], 'X').text, '{"a":1,"first_login_proof":"X"}');
  assert.equal(savedText('s', 'not json', ['first_login_proof'], 'X').text, 'not json');
  assert.equal(scaleOf('scale(1.600000023841858,1.600000023841858)'), 1.600000023841858);
  assert.equal(scaleOf(undefined), 0);
  assert.equal(settingsText({ b: 1, a: true, c: undefined }), '{"a":true,"b":1}');
  const stock = stockOf({ hooks: false, mods: false, taskGuard: false, settings: { fps: 60, sweep: 'on' }, featuresOn: ['fps', 'movelog'], capabilitiesOn: [], settingOwners: { fps: 'fps', sweep: 'movement' }, binds: { 'f:hold': 'heal' } });
  assert.equal(stock.binds, 'f:hold=heal');
  assert.ok(stock.stock & bit(4));
  assert.deepEqual(inertSettingsOf(stock), [{ key: 'sweep', owner: 'movement' }]);
});
