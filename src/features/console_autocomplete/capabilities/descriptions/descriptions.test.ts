import { before, test } from 'node:test';
import assert from 'node:assert/strict';
import { bootConsole, type FakeGame } from '#console/testing/fake-game.fixture.ts';
import { PANEL } from '#console/kernel/ui/keys.ts';
import { ELEMENT_ID } from '../../keys.ts';
import { complete } from '../../services/complete.ts';
import { describeChoice } from './describe.ts';

let game: FakeGame;
before(async () => { game = await bootConsole(); });

const describedAs = (line: string, value: string): string | null => {
  const choice = complete(line).find((candidate) => candidate.value.trimEnd() === value);
  assert.ok(choice, value);
  return describeChoice(choice);
};

test('a command, a subcommand, an option and a setting key are described from their help', async () => {
  const { findRunnable, findSubcommand } = await import('#console/kernel/commands/registry.ts');
  const { describeKey } = await import('#console/kernel/state/schema.ts');
  const fly = findRunnable('fly');
  assert.ok(fly?.desc);
  assert.equal(describedAs('fl', 'fly'), fly.desc);
  assert.equal(describedAs('vars g', 'vars get'), findSubcommand(findRunnable('vars')!, 'get')?.desc);
  assert.match(describedAs('fly sword -', 'fly sword --inverse') ?? '', /mirrored/);
  assert.equal(describedAs('set go', 'set god'), describeKey('god'));
  assert.equal(describedAs('go', 'god'), describeKey('god'));
  assert.equal(describeChoice({ value: 'x', suffix: '' }), null);
});

test('the grey suggestion and the choices above it carry their description', async () => {
  const { openPanel } = await import('#console/kernel/ui/panel.ts');
  openPanel();
  const panel = game.globals[game.names.uiOverlay].overlay.childNodes.find((node: any) => node.id === PANEL.id);
  const input = panel.childNodes.find((node: any) => node.className === PANEL.inputClass);
  const ghost = panel.childNodes.find((node: any) => node.id === ELEMENT_ID.ghost);
  const list = panel.childNodes.find((node: any) => node.id === ELEMENT_ID.list);
  input.value = 'fly sword -';
  input.selectionStart = input.selectionEnd = input.value.length;
  game.dispatch(input, 'input');
  assert.match(ghost.childNodes[0].childNodes[2].text, /mirrored/);
  assert.ok(list.childNodes.every((item: any) => item.childNodes.length === 1 && item.childNodes[0].text.trim()));
});
