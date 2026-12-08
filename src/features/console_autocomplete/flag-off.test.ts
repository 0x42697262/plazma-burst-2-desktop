import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CATALOG } from '#shared/features/catalog.ts';
import { resolveFlags } from '#kernel/flags/resolve.ts';
import { bootConsole } from '#console/testing/fake-game.fixture.ts';
import { PANEL } from '#console/kernel/ui/keys.ts';
import { ELEMENT_ID } from './keys.ts';

test('with console_autocomplete off, the panel has no suggestion, Tab changes nothing and Arrow Up walks the history', async () => {
  const { states, capabilities, problems } = resolveFlags({
    catalog: CATALOG, fileOverrides: {}, fileUnknownIds: [], envToggles: [{ id: 'console_autocomplete', on: false }], mode: 'local', client: 'official',
  });
  assert.deepEqual(problems, []);
  Object.defineProperty(globalThis, 'PB2_FEATURES', { value: Object.freeze(states) });
  Object.defineProperty(globalThis, 'PB2_CAPABILITIES', { value: Object.freeze(capabilities) });
  const game = await bootConsole();
  const { openPanel } = await import('#console/kernel/ui/panel.ts');
  openPanel();
  const panel = game.globals[game.names.uiOverlay].overlay.childNodes.find((node: any) => node.id === PANEL.id);
  assert.ok(panel);
  assert.equal(panel.childNodes.some((node: any) => node.id === ELEMENT_ID.ghost || node.id === ELEMENT_ID.list), false);
  const input = panel.childNodes.find((node: any) => node.className === PANEL.inputClass);
  const key = (name: string) => game.dispatch(input, 'keydown', { key: name, code: name });
  input.value = 'fly sword -';
  game.dispatch(input, 'input');
  assert.equal(key('Tab').defaultPrevented, true);
  assert.equal(input.value, 'fly sword -');
  input.value = 'pos';
  key('Enter');
  key('ArrowUp');
  assert.equal(input.value, 'pos');
});
