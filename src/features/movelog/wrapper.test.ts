import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createLogger } from '#kernel/log/logger.ts';
import { createDevRouter } from '#wrapper/http/router.ts';
import { StatusError } from '#wrapper/http/status-error.ts';
import { createRecordingFiles } from './adapters/recording-files.ts';
import { movelogRoutes } from './entry/routes.ts';
import { createRecorder } from './services/recorder.ts';
import { EVERYONE } from './domain/filter.ts';
import { fakeMlGame, reading } from './game.fixture.ts';

const T0 = new Date(2026, 10, 1, 5, 30, 12);
const quiet = { error: () => undefined, warn: () => undefined, log: () => undefined };

function setup() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pb2-movelog-'));
  return { dir, cleanup: () => fs.rmSync(dir, { recursive: true, force: true }) };
}

const settle = () => new Promise((resolve) => { setImmediate(resolve); });

async function recordedBytes(frames: number): Promise<Uint8Array[]> {
  const game = fakeMlGame();
  const bodies: Uint8Array[] = [];
  let time = 1_767_225_600_000;
  const recorder = createRecorder({
    game, now: () => time, onPageHide: () => undefined, settings: { auto: () => false, maps: () => [] },
    sink: { send: (_recording, _map, body) => { bodies.push(body); return Promise.resolve({ file: 'x' }); }, beacon: () => false },
  });
  recorder.start({ keep: false, filter: EVERYONE });
  for (let frame = 0; frame < frames; frame++) {
    game.list = [reading(0, { x: frame * 4, vx: 4 }), reading(2, { x: 50 })];
    time += 16;
    recorder.frame();
    if (frame === 1) {
      recorder.flush();
      await settle();
    }
  }
  recorder.mark('good');
  recorder.stop();
  await settle();
  return bodies;
}

test('a recording is one file, made with its first chunks, named by date, time and map; appends keep their order', async () => {
  const context = setup();
  try {
    const files = createRecordingFiles({ dir: context.dir, now: () => T0 });
    const [first, second] = await recordedBytes(4);
    assert.ok(first && second);
    assert.equal(await files.append('abc-1', 'jeka01 selfboost/x', first), '2026-11-01_05-30-12_jeka01_selfboost_x.pb2ml');
    assert.equal(await files.append('abc-1', 'jeka01 selfboost/x', second), '2026-11-01_05-30-12_jeka01_selfboost_x.pb2ml');
    assert.equal(await files.append('abc-2', 'jeka01 selfboost/x', first), '2026-11-01_05-30-12_jeka01_selfboost_x-2.pb2ml', 'same second, same map');
    const log = await files.read('2026-11-01_05-30-12_jeka01_selfboost_x.pb2ml');
    assert.equal(log.frames.length, 4);
    assert.equal(log.truncated, false);
    await assert.rejects(files.append('abc-3', 'm', second), (error: Error) => error instanceof StatusError && error.status === 400, 'a new recording must start with the file start');
    await assert.rejects(files.append('../x', 'm', first), /bad recording id/);
    await assert.rejects(files.read('../secret.pb2ml'), (error: Error) => error instanceof StatusError && error.status === 400);
    await assert.rejects(files.read('nope.pb2ml'), (error: Error) => error instanceof StatusError && error.status === 404);
    const listed = await files.list();
    assert.deepEqual(listed.map((entry) => [entry.file, entry.mapId, entry.frames, entry.players, entry.ended, entry.active]), [
      ['2026-11-01_05-30-12_jeka01_selfboost_x.pb2ml', 'jeka01-selfboost', 4, 2, true, false],
      ['2026-11-01_05-30-12_jeka01_selfboost_x-2.pb2ml', 'jeka01-selfboost', 2, 2, false, true],
    ]);
    await assert.rejects(files.remove('2026-11-01_05-30-12_jeka01_selfboost_x-2.pb2ml'), (error: Error) => error instanceof StatusError && error.status === 409, 'written to just now and not ended');
    await files.remove('2026-11-01_05-30-12_jeka01_selfboost_x.pb2ml');
    assert.deepEqual(fs.readdirSync(context.dir), ['2026-11-01_05-30-12_jeka01_selfboost_x-2.pb2ml'], 'an ended recording can be deleted at once');
  } finally { context.cleanup(); }
});

test('the routes: append, list, info, dump and delete; remote testers are refused', async () => {
  const context = setup();
  try {
    const files = createRecordingFiles({ dir: context.dir, now: () => T0 });
    const routes = Object.fromEntries(movelogRoutes({ files, log: createLogger('error', quiet) }).map((route) => [route.name, route]));
    const call = async (name: string, query: string, init: RequestInit = {}, requestContext = {}) => {
      const request = new Request(`https://example.test/__dev/${name}?${query}`, init);
      return routes[name]?.handle(request, new URL(request.url), requestContext) as Promise<Response>;
    };
    for (const body of await recordedBytes(70)) {
      const response = await call('movelogappend', 'recording=r1&map=jeka01-selfboost', { method: 'POST', body: body.slice().buffer });
      assert.equal(response.status, 200, await response.clone().text());
    }
    const file = '2026-11-01_05-30-12_jeka01-selfboost.pb2ml';
    assert.equal((await call('movelogappend', 'recording=r1&map=x', {}))?.status, 404, 'only POST appends');
    assert.equal((await call('movelogappend', 'recording=r9&map=x', { method: 'POST', body: 'hello' }))?.status, 400);
    assert.equal((await call('moveloglist', '', {}, { remote: true }))?.status, 403);

    const list = await (await call('moveloglist', '')).json() as { file: string; frames: number }[];
    assert.deepEqual(list.map((entry) => [entry.file, entry.frames]), [[file, 70]]);

    const info = await (await call('moveloginfo', `file=${file}`)).json() as Record<string, any>;
    assert.equal(info.header.mapId, 'jeka01-selfboost');
    assert.equal(info.frames, 70);
    assert.deepEqual(info.players.map((player: any) => player.slot), [0, 2]);
    assert.match(info.players[0].loginHash, /^[0-9a-f]{16}$/);
    assert.deepEqual(info.marks, [{ frame: 69, label: 'good' }]);
    assert.equal(info.ended, true);

    const dump = (await (await call('movelogdump', `file=${file}&slot=0&limit=3`)).text()).split('\n');
    assert.match(dump[0] ?? '', /^2026-11-01_05-30-12_jeka01-selfboost\.pb2ml: format 1, game vTEST, map jeka01-selfboost, singleplayer, started 2026-01-01T00:00:00\.000Z, filter all$/);
    assert.match(dump[2] ?? '', /^ {2}fields: position, /);
    assert.match(dump[3] ?? '', /^player: slot 0, login #[0-9a-f]{16}, team 1 \(you\)$/);
    assert.match(dump[4] ?? '', /^frame 0 {2}\+0\.016 s {2}step 0\.500 {2}60 fps {2}HIGH {2}1 record$/);
    assert.match(dump[5] ?? '', /^ {2}slot 0 abs pos 0\.000,-50\.000 vel 4\.00,0\.00 aim \+30,-10 keys none state ground hp 100% gun gun_rifle control 1\.00 crouch 0\.00$/);
    assert.match(dump[7] ?? '', /^ {2}slot 0 pos 4\.000,-50\.000 aim \+26,-10$/);
    assert.match(dump.at(-1) ?? '', /stopped after 3 records/);
    assert.ok(!dump.some((line) => /slot 2 /.test(line)), '--slot 0 shows slot 0 only');

    assert.equal((await call('movelogdelete', `file=${file}`))?.status, 404, 'only POST deletes');
    assert.equal((await call('movelogdelete', `file=${file}`, { method: 'POST' }))?.status, 200);
    assert.deepEqual(fs.readdirSync(context.dir), []);
    assert.equal((await call('moveloginfo', `file=${file}`))?.status, 404);
  } finally { context.cleanup(); }
});

test('with the movelog flag off, its routes are not served and nothing is written', async () => {
  const context = setup();
  try {
    const files = createRecordingFiles({ dir: context.dir, now: () => T0 });
    const router = createDevRouter([{ id: 'movelog', routes: movelogRoutes({ files, log: createLogger('error', quiet) }) }], (id) => id !== 'movelog');
    const [body] = await recordedBytes(2);
    const request = new Request('https://example.test/__dev/movelogappend?recording=r1&map=m', { method: 'POST', body: body?.slice().buffer });
    assert.equal(await router('movelogappend', request, new URL(request.url), {}), null);
    assert.deepEqual(fs.readdirSync(context.dir), []);
    const without = Object.fromEntries(movelogRoutes({ files, log: createLogger('error', quiet), record: false }).map((route) => [route.name, route]));
    assert.equal(without.movelogappend, undefined, 'without movelog.record there is no append route');
    assert.ok(without.moveloglist, 'movelog.files still lists');
  } finally { context.cleanup(); }
});
