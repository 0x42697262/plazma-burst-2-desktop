import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CATALOG } from '#shared/features/catalog.ts';
import { resolveFlags } from '#kernel/flags/resolve.ts';
import { bootConsole } from '#console/testing/fake-game.fixture.ts';

test('with the movelog flag off, the console has no movelog command or settings and posts nothing', async () => {
  const { states, problems } = resolveFlags({
    catalog: CATALOG, fileOverrides: {}, fileUnknownIds: [], envToggles: [{ id: 'movelog', on: false }], mode: 'local', client: 'official',
  });
  assert.deepEqual(problems, []);
  Object.defineProperty(globalThis, 'PB2_FEATURES', { value: Object.freeze(states) });
  const game = await bootConsole();
  const asked: string[] = [];
  game.G.fetch = (url: string) => { asked.push(url); return Promise.reject(new Error('none')); };
  assert.match(game.run('movelog')[0] ?? '', /unknown command|not a command|Unknown/i);
  assert.match(game.run('movelog_auto on')[0] ?? '', /unknown command|not a command|Unknown/i);
  assert.ok(!game.run('help').some((line) => /^ {2}movelog\b/.test(line)));
  game.frame(5);
  for (const interval of game.intervals) interval();
  assert.ok(!asked.some((url) => url.includes('__dev/movelog')));
});
