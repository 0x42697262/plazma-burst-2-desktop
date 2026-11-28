import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRecorder } from './services/recorder.ts';
import { readLog } from './domain/reader.ts';
import { summarize } from './domain/summary.ts';
import { EVERYONE, parseSelectors } from './domain/filter.ts';
import { hexOf, loginHash } from './domain/login-hash.ts';
import { EVENT_TAG, FIELD_BIT, KEY_BIT, ROLE, STATE_BIT } from './constants.ts';
import { fakeMlGame, fakeSink, reading } from './game.fixture.ts';

const settle = () => new Promise((resolve) => { setImmediate(resolve); });

function setup({ auto = false, maps = [] as string[] } = {}) {
  const game = fakeMlGame();
  const sink = fakeSink();
  let time = 1_767_225_600_000;
  let hide: () => void = () => undefined;
  const settings = { autoOn: auto, mapList: maps };
  const recorder = createRecorder({
    game, sink, now: () => time, onPageHide: (handler) => { hide = handler; },
    settings: { auto: () => settings.autoOn, maps: () => settings.mapList },
  });
  const step = (count = 1, by = 16) => { for (let frame = 0; frame < count; frame++) { time += by; recorder.frame(); } };
  return { game, sink, recorder, step, settings, hide: () => hide(), recordings: () => [...new Set(sink.posts.map((post) => post.recording).concat(sink.beacons.map((post) => post.recording)))] };
}

const tags = (bytes: Uint8Array) => readLog(bytes).events.map((event) => event.tag);

test('records this level: header, players, movement as changes, marks, deaths and an end', async () => {
  const { game, sink, recorder, step, recordings } = setup();
  assert.equal(recorder.start({ keep: false, filter: EVERYONE }), 'recording');
  assert.throws(() => recorder.start({ keep: false, filter: EVERYONE }), /already recording/);
  step();
  game.list = [reading(0, { x: 10, vx: 2.5, moveX: 1, firing: true }), reading(3, { login: '', nickname: 'Bot' })];
  step();
  step();
  game.list = [reading(0, { x: 500, vx: 2.5, moveX: 1, firing: true }), reading(3, { login: '', nickname: 'Bot', hp: 0, dead: true })];
  step();
  assert.equal(recorder.mark('boost'), 3);
  game.list = [reading(0, { x: 500, vx: 2.5, moveX: 1, firing: true }), reading(3, { login: '', nickname: 'Bot', hp: 130 })];
  step();
  const status = recorder.status();
  assert.equal(status.state, 'recording');
  assert.equal(status.players, 2);
  assert.equal(status.role, ROLE.singleplayer);
  const stopped = recorder.stop();
  assert.ok(stopped && stopped.made > 0);
  assert.equal(recorder.status().state, 'off');
  await settle();
  const [recording] = recordings();
  assert.ok(recording);
  const log = readLog(sink.bytesOf(recording));
  assert.equal(log.header?.mapId, 'jeka01-selfboost');
  assert.equal(log.header?.role, ROLE.singleplayer);
  assert.equal(log.header?.filter, 'all');
  assert.equal(log.header?.localSlot, 0);
  assert.deepEqual(log.strings, ['gun_rifle']);
  assert.deepEqual(log.players.map((player) => [player.slot, hexOf(player.loginHash), player.isLocal]), [
    [0, hexOf(loginHash('me')), true], [3, '0000000000000000', false],
  ]);
  assert.deepEqual(log.frames.map((frame) => frame.frame), [0, 1, 2, 3, 4]);
  assert.deepEqual(log.frames.map((frame) => frame.records.length), [1, 2, 0, 2, 1]);
  const moved = log.frames[1]?.records[0];
  assert.equal(moved?.sample.x, 80);
  assert.equal(moved?.sample.vx, 250);
  assert.equal(moved?.sample.keys, (1 << KEY_BIT.right) | (1 << KEY_BIT.fire));
  assert.equal(moved?.mask, (1 << FIELD_BIT.delta) | (1 << FIELD_BIT.velocity) | (1 << FIELD_BIT.aim) | (1 << FIELD_BIT.keys));
  assert.equal(log.frames[1]?.records[1]?.sample.aimX, 30, 'aim is relative to the body');
  assert.equal((log.frames[3]?.records[1]?.sample.state ?? 0) & (1 << STATE_BIT.dead), 1 << STATE_BIT.dead);
  assert.deepEqual(log.events.map((event) => [event.frame, event.tag, event.slot ?? event.label ?? null]), [
    [3, EVENT_TAG.teleport, 0], [3, EVENT_TAG.death, 3], [3, EVENT_TAG.mark, 'boost'], [4, EVENT_TAG.respawn, 3], [4, EVENT_TAG.end, null],
  ]);
  assert.equal(log.frames[0]?.step, 500);
  assert.equal(log.frames[0]?.fps, 60);
});

test('filters are read every frame: --only follows a login, --except leaves you out; a player who leaves is an event', async () => {
  const { game, sink, recorder, step, recordings } = setup();
  game.list = [reading(0), reading(1)];
  recorder.start({ keep: false, filter: { mode: 'only', selectors: parseSelectors('me,Player5') } });
  step();
  game.list = [reading(0), reading(1), reading(2, { login: 'PLAYER5' })];
  step();
  game.list = [reading(0), reading(1)];
  step();
  recorder.stop();
  await settle();
  const log = readLog(sink.bytesOf(recordings()[0] ?? ''));
  assert.match(log.header?.filter ?? '', /^only me,#[0-9a-f]{16}$/);
  assert.deepEqual(log.players.map((player) => player.slot), [0, 2]);
  assert.deepEqual(log.events.map((event) => [event.tag, event.slot ?? null]), [[EVENT_TAG.playerLeft, 2], [EVENT_TAG.end, null]]);

  const second = setup();
  second.game.list = [reading(0), reading(1)];
  second.recorder.start({ keep: false, filter: { mode: 'except', selectors: parseSelectors('me') } });
  second.step();
  second.recorder.stop();
  await settle();
  assert.deepEqual(readLog(second.sink.bytesOf(second.recordings()[0] ?? '')).players.map((player) => player.slot), [1]);
});

test('a match: loading between rounds keeps the file with a round restart; leaving ends it; --keep starts a file per match', async () => {
  const { game, sink, recorder, step, recordings } = setup();
  Object.assign(game, { mp: true, match: 'm1', map: 'map-a' });
  const outside = setup();
  outside.game.label = 'menu';
  assert.throws(() => outside.recorder.start({ keep: false, filter: EVERYONE }), /not in a match/);
  assert.equal(outside.recorder.start({ keep: true, filter: EVERYONE }), 'waiting');
  recorder.start({ keep: true, filter: EVERYONE });
  step(2);
  game.label = 'loading';
  step();
  game.label = 'gaming';
  game.token = {};
  step();
  game.match = 'm2';
  step(2);
  game.label = 'MPLobby';
  step();
  assert.equal(recorder.status().state, 'waiting');
  game.label = 'gaming';
  game.match = 'm3';
  step();
  recorder.stop();
  await settle();
  const files = recordings();
  assert.equal(files.length, 3);
  const first = readLog(sink.bytesOf(files[0] ?? ''));
  assert.equal(first.header?.matchId, 'm1');
  assert.equal(first.header?.role, ROLE.player);
  assert.deepEqual(first.frames.map((frame) => frame.frame), [0, 1, 3]);
  assert.deepEqual(summarize(first).gaps, [{ after: 1, missing: 1, ms: 32 }]);
  assert.deepEqual(tags(sink.bytesOf(files[0] ?? '')), [EVENT_TAG.roundRestart, EVENT_TAG.end]);
  assert.equal((first.frames[2]?.records[0]?.mask ?? 0) & (1 << FIELD_BIT.position), 1 << FIELD_BIT.position, 'a keyframe after the gap');
  assert.equal(readLog(sink.bytesOf(files[1] ?? '')).header?.matchId, 'm2');
  assert.equal(readLog(sink.bytesOf(files[2] ?? '')).header?.matchId, 'm3');
});

test('without --keep the recording stops with the match; a paused game leaves a gap', async () => {
  const { game, recorder, step } = setup();
  Object.assign(game, { mp: true, match: 'm1' });
  recorder.start({ keep: false, filter: EVERYONE });
  step();
  game.isRunning = false;
  step(3);
  game.isRunning = true;
  step();
  assert.equal(recorder.status().frames, 5);
  game.match = 'm2';
  step();
  assert.equal(recorder.status().state, 'off');
});

test('movelog_auto starts on the listed maps once per match; movelog stop is not undone in the same match', () => {
  const { game, recorder, step, settings } = setup({ auto: true, maps: ['other', 'jeka01-selfboost'] });
  step();
  assert.equal(recorder.status().state, 'recording');
  recorder.stop();
  step();
  assert.equal(recorder.status().state, 'off');
  game.map = 'map-b';
  step();
  assert.equal(recorder.status().state, 'off');
  game.map = 'other';
  step();
  assert.equal(recorder.status().state, 'recording');
  recorder.stop();
  settings.autoOn = false;
  game.map = 'jeka01-selfboost';
  step();
  assert.equal(recorder.status().state, 'off');
});

test('spectating: role spectator, no local slot, your character absent', async () => {
  const { game, sink, recorder, step, recordings } = setup();
  Object.assign(game, { mp: true, match: 'm1', spectator: true });
  game.list = [reading(1), reading(2)];
  recorder.start({ keep: false, filter: EVERYONE });
  step();
  recorder.stop();
  await settle();
  const log = readLog(sink.bytesOf(recordings()[0] ?? ''));
  assert.equal(log.header?.role, ROLE.spectator);
  assert.equal(log.header?.localSlot, -1);
});

test('a failed post is sent again; hiding the page ends the recording and sends what is left by beacon', async () => {
  const { sink, recorder, step, hide, recordings } = setup();
  sink.failing = true;
  recorder.start({ keep: false, filter: EVERYONE });
  step(3);
  recorder.flush();
  await settle();
  assert.equal(recorder.status().error, 'wrapper down');
  sink.failing = false;
  recorder.flush();
  await settle();
  assert.equal(recorder.status().error, null);
  assert.equal(recorder.status().file, '2026-01-01_00-00-00_jeka01-selfboost.pb2ml');
  step(2);
  hide();
  assert.equal(recorder.status().state, 'off');
  assert.equal(sink.beacons.length, 1);
  const log = readLog(sink.bytesOf(recordings()[0] ?? ''));
  assert.equal(log.frames.length, 5);
  assert.equal(log.events.at(-1)?.tag, EVENT_TAG.end);
  assert.equal(log.truncated, false);
});
