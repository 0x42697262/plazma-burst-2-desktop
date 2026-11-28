import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import { bootConsole } from '#console/testing/fake-game.fixture.ts';
import { readLog } from './domain/reader.ts';
import { joinBytes } from './domain/bytes.ts';
import { EVENT_TAG, ROLE } from './constants.ts';

type Game = Awaited<ReturnType<typeof bootConsole>>;
let game: Game;

before(async () => {
  game = await bootConsole();
});

const settle = () => new Promise((resolve) => { setImmediate(resolve); });
const printed = () => game.log.printed.filter((line) => !line.startsWith('> '));

test('movelog: start, status, mark, stop; the frames reach the wrapper as one readable file', async () => {
  const { G } = game;
  const realFetch = G.fetch;
  const bodies: Uint8Array[] = [];
  const asked: string[] = [];
  G.fetch = async (url: string, init: RequestInit = {}) => {
    asked.push(url);
    if (url.startsWith('__dev/movelogappend')) {
      bodies.push(new Uint8Array(init.body as ArrayBuffer));
      return { ok: true, json: async () => ({ file: '2026-11-01_05-30-12_test.pb2ml' }) };
    }
    if (url.startsWith('__dev/moveloglist')) {
      return { ok: true, json: async () => [{ file: '2026-11-01_05-30-12_test.pb2ml', size: 2048, mapId: 'test', durationMs: 1500, players: 2, frames: 90, ended: true, truncated: false, active: false, problem: null }] };
    }
    if (url.startsWith('__dev/movelogdump')) return { ok: true, text: async () => 'line one\nline two' };
    if (url.startsWith('__dev/movelogdelete')) return { ok: true, json: async () => ({}) };
    return { ok: false, text: async () => 'no' };
  };
  try {
    assert.match(game.run('movelog')[0] ?? '', /^Movement log: off\.$/);
    assert.match(game.run('movelog start --only me --except 2')[0] ?? '', /--only and --except/);
    assert.match(game.run('movelog start --only me')[0] ?? '', /^Recording this match \(only me\)/);
    assert.match(game.run('movelog start')[0] ?? '', /already recording/);
    game.frame(3);
    game.player.x += 12;
    game.frame(2);
    assert.match(game.run('movelog mark good run')[0] ?? '', /^Marked "good run" at frame 4\.$/);
    for (const tick of game.intervals) tick();
    await settle();
    const status = game.run('movelog');
    assert.match(status[0] ?? '', /^Movement log: recording this match\.$/);
    assert.ok(status.some((line) => /File: data\/movelogs\/2026-11-01_05-30-12_test\.pb2ml/.test(line)), status.join('\n'));
    assert.ok(status.some((line) => /1 player, \d+ records\/s, you are a player/.test(line)), status.join('\n'));
    assert.ok(status.some((line) => /Who: only me/.test(line)));
    assert.match(game.run('movelog stop')[0] ?? '', /^Stopped\. data\/movelogs\/2026-11-01_05-30-12_test\.pb2ml: [\d.]+ (B|KB)\.$/);
    await settle();
    assert.match(asked[0] ?? '', /^__dev\/movelogappend\?recording=[a-z0-9]+-1&map=/);
    const log = readLog(joinBytes(bodies));
    assert.equal(log.header?.role, ROLE.player);
    assert.equal(log.header?.filter, 'only me');
    assert.deepEqual(log.players.map((player) => [player.slot, player.isLocal]), [[0, true]]);
    assert.equal(log.frames.length, 5);
    assert.deepEqual(log.events.map((event) => event.tag), [EVENT_TAG.mark, EVENT_TAG.end]);
    assert.match(game.run('movelog mark late')[0] ?? '', /not recording/);
    assert.match(game.run('movelog stop')[0] ?? '', /^Not recording\.$/);

    game.run('movelog list');
    await settle();
    const list = printed();
    assert.match(list[0] ?? '', /^Recordings in data\/movelogs\/, newest first \(1\)\.$/);
    assert.match(list[1] ?? '', /^ {2}1 {2}2026-11-01_05-30-12_test\.pb2ml {2}test {2}1\.500 s {2}2\.0 KB {2}2 players$/);
    game.run('movelog dump 1 --slot 0 --limit 5');
    await settle();
    assert.deepEqual(printed(), ['line one', 'line two']);
    assert.match(asked.at(-1) ?? '', /movelogdump\?file=2026-11-01_05-30-12_test\.pb2ml&slot=0&limit=5$/);
    assert.match(game.run('movelog info 7')[0] ?? '', /no recording 7/);
    game.run('movelog delete 1');
    await settle();
    assert.deepEqual(printed(), ['Deleted data/movelogs/2026-11-01_05-30-12_test.pb2ml.']);
    assert.match(game.run('movelog_maps jeka01-selfboost,c31a')[0] ?? '', /movelog_maps = jeka01-selfboost,c31a/);
    assert.ok(game.run('movelog').some((line) => /Auto: off \(movelog_auto\)/.test(line)));
    game.run('movelog_auto on');
    assert.ok(game.run('movelog').some((line) => /Auto: on, maps jeka01-selfboost, c31a \(movelog_auto\)/.test(line)));
  } finally {
    game.run('unset movelog_auto');
    game.run('unset movelog_maps');
    G.fetch = realFetch;
  }
});
