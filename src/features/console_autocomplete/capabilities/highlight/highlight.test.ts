import { before, test } from 'node:test';
import assert from 'node:assert/strict';
import { bootConsole, type FakeGame } from '#console/testing/fake-game.fixture.ts';
import { PANEL } from '#console/kernel/ui/keys.ts';
import { COLOR } from '#console/kernel/core/keys.ts';
import { ELEMENT_ID } from '../../keys.ts';
import { paintLine } from './paint.ts';
import { WORD_KIND } from './keys.ts';

let game: FakeGame;
before(async () => { game = await bootConsole(); });

const known = (word: string, isTyping: boolean) => word === 'fly' || word === 'god' ? WORD_KIND.known : isTyping ? WORD_KIND.partial : WORD_KIND.unknown;

test('the command of each chained step is green when known, red when not, and plain while it could still become one', () => {
  const painted = paintLine('fly sweep --on; flu "a; b" ; go', known);
  assert.equal(painted.map((part) => part.text).join(''), 'fly sweep --on; flu "a; b" ; go');
  const colorOf = (text: string) => painted.find((part) => part.text === text)?.color;
  assert.equal(colorOf('fly'), COLOR.ok);
  assert.equal(colorOf('sweep'), COLOR.plain);
  assert.equal(colorOf('--on'), COLOR.title);
  assert.equal(colorOf('flu'), COLOR.error);
  assert.equal(colorOf('"a; b"'), COLOR.notice);
  assert.equal(colorOf('go'), COLOR.plain);
  assert.equal(paintLine('', known).length, 0);
});

test('in the panel the input text is drawn colored over a transparent input', async () => {
  const { openPanel } = await import('#console/kernel/ui/panel.ts');
  openPanel();
  const panel = game.globals[game.names.uiOverlay].overlay.childNodes.find((node: any) => node.id === PANEL.id);
  const input = panel.childNodes.find((node: any) => node.className === PANEL.inputClass);
  const ghost = panel.childNodes.find((node: any) => node.id === ELEMENT_ID.ghost);
  input.value = 'fly; nosuchcommand x';
  input.selectionStart = input.selectionEnd = input.value.length;
  game.dispatch(input, 'input');
  const typed = ghost.childNodes[0].childNodes[0].childNodes;
  assert.deepEqual(typed.map((part: any) => part.text).join(''), 'fly; nosuchcommand x');
  assert.equal(typed[0].style.color, COLOR.ok);
  assert.equal(typed.find((part: any) => part.text === 'nosuchcommand').style.color, COLOR.error);
  assert.equal(input.style.color, 'transparent');
  assert.notEqual(ghost.style.display, 'none');
});
