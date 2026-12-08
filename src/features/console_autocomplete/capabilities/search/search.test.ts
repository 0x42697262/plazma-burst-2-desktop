import { before, test } from 'node:test';
import assert from 'node:assert/strict';
import { bootConsole, type FakeGame } from '#console/testing/fake-game.fixture.ts';
import { PANEL } from '#console/kernel/ui/keys.ts';
import { ELEMENT_ID } from '../../keys.ts';
import { olderMatch } from './search.ts';

let game: FakeGame;
before(async () => { game = await bootConsole(); });

test('the older match is the newest line before the last one that holds the query, any case, not the line shown', () => {
  const lines = ['fps 30 low', 'pos', 'FPS 60 high', 'fps 60 high'];
  assert.equal(olderMatch(lines, 'fps', lines.length, ''), 3);
  assert.equal(olderMatch(lines, 'fps', 3, 'fps 60 high'), 2);
  assert.equal(olderMatch(lines, '60', 2, 'FPS 60 high'), -1);
  assert.equal(olderMatch(lines, '', lines.length, ''), 3);
});

test('Ctrl+R in the panel puts older matching lines in the input, says when there is none, and typing ends the search', async () => {
  const { openPanel } = await import('#console/kernel/ui/panel.ts');
  openPanel();
  const panel = game.globals[game.names.uiOverlay].overlay.childNodes.find((node: any) => node.id === PANEL.id);
  const input = panel.childNodes.find((node: any) => node.className === PANEL.inputClass);
  const list = panel.childNodes.find((node: any) => node.id === ELEMENT_ID.list);
  const write = (value: string) => {
    input.value = value;
    input.selectionStart = input.selectionEnd = value.length;
    game.dispatch(input, 'input');
  };
  const key = (name: string, extra: Record<string, unknown> = {}) => game.dispatch(input, 'keydown', { key: name, code: name, ...extra });
  for (const line of ['fps 30 low', 'pos', 'fps 60 high']) {
    write(line);
    key('Enter');
  }
  write('fps');
  assert.equal(key('r', { ctrlKey: true }).defaultPrevented, true);
  assert.equal(input.value, 'fps 60 high');
  assert.match(list.childNodes[0].text, /history search: "fps"/);
  key('r', { ctrlKey: true });
  assert.equal(input.value, 'fps 30 low');
  key('r', { ctrlKey: true });
  assert.equal(input.value, 'fps 30 low');
  assert.match(list.childNodes[0].text, /no older line with "fps"/);
  write('po');
  key('r', { ctrlKey: true });
  assert.equal(input.value, 'pos');
  assert.equal(key('r').defaultPrevented, false);
});
