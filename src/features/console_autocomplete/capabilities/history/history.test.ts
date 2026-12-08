import { before, test } from 'node:test';
import assert from 'node:assert/strict';
import { bootConsole, type FakeGame } from '#console/testing/fake-game.fixture.ts';
import { PANEL } from '#console/kernel/ui/keys.ts';
import { ELEMENT_ID } from '../../keys.ts';
import { historyChoices } from './suggest.ts';

let game: FakeGame;
before(async () => { game = await bootConsole(); });

test('the newest history line that starts with the input is the suggestion; a line equal to the input is not', () => {
  const lines = ['fps 30 low', 'fps 60 high', 'pos', 'fps 60 high'];
  assert.deepEqual(historyChoices(lines, 'fps', 1).map((choice) => choice.value), ['fps 60 high']);
  assert.deepEqual(historyChoices(lines, 'fps', 2).map((choice) => choice.value), ['fps 60 high', 'fps 30 low']);
  assert.deepEqual(historyChoices(lines, 'pos', 1), []);
  assert.deepEqual(historyChoices(lines, '', 1), []);
  assert.deepEqual(historyChoices(lines, 'Fps', 1), []);
});

test('in the panel, history comes first in grey; Right or End accepts it, Ctrl+Right one word, and an empty input still walks the history', async () => {
  const { openPanel } = await import('#console/kernel/ui/panel.ts');
  openPanel();
  const panel = game.globals[game.names.uiOverlay].overlay.childNodes.find((node: any) => node.id === PANEL.id);
  const input = panel.childNodes.find((node: any) => node.className === PANEL.inputClass);
  const ghost = panel.childNodes.find((node: any) => node.id === ELEMENT_ID.ghost);
  const suffix = () => ghost.childNodes[0].childNodes[1].text;
  const write = (value: string) => {
    input.value = value;
    input.selectionStart = input.selectionEnd = value.length;
    game.dispatch(input, 'input');
  };
  const key = (name: string, extra: Record<string, unknown> = {}) => game.dispatch(input, 'keydown', { key: name, code: name, ...extra });
  write('fps 60 high');
  key('Enter');
  write('fp');
  assert.equal(suffix(), 's 60 high');
  assert.equal(key('ArrowRight').defaultPrevented, true);
  assert.equal(input.value, 'fps 60 high');
  write('fp');
  key('End');
  assert.equal(input.value, 'fps 60 high');
  write('fp');
  key('ArrowRight', { ctrlKey: true });
  assert.equal(input.value, 'fps');
  assert.equal(suffix(), ' 60 high');
  key('ArrowRight', { altKey: true });
  assert.equal(input.value, 'fps 60');
  write('fps 60 high');
  assert.equal(key('ArrowRight').defaultPrevented, false);
  write('');
  key('ArrowUp');
  assert.equal(input.value, 'fps 60 high');
});
