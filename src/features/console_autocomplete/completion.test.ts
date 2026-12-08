import { before, test } from 'node:test';
import assert from 'node:assert/strict';
import { bootConsole, type FakeGame } from '#console/testing/fake-game.fixture.ts';
import { complete } from './services/complete.ts';
import { moveSelection } from './domain/selection.ts';
import { ELEMENT_ID } from './keys.ts';
import { PANEL } from '#console/kernel/ui/keys.ts';

let game: FakeGame;
before(async () => { game = await bootConsole(); });

test('offers command names, setting keys, registered subcommands and ordered fly options', () => {
  assert.ok(complete('fl').some(choice => choice.value === 'fly '));
  assert.ok(complete('set fly_sweep_a').some(choice => choice.value === 'set fly_sweep_aim '));
  assert.ok(complete('vars g').some(choice => choice.value === 'vars get '));
  assert.deepEqual(complete('fly sword -').slice(0, 4).map(({ value, suffix }) => ({ value, suffix })), [
    { value: 'fly sword --inverse ', suffix: '-inverse' },
    { value: 'fly sword --plain ', suffix: '-plain' },
    { value: 'fly sword --directional ', suffix: '-directional' },
    { value: 'fly sword --default ', suffix: '-default' },
  ]);
  assert.deepEqual(complete('fly sword --inverse -').map(choice => choice.value.trimEnd()), [
    'fly sword --inverse --on', 'fly sword --inverse --off', 'fly sword --inverse --toggle',
  ]);
  assert.deepEqual(complete(''), []);
  assert.deepEqual(complete('fly  swo').map(choice => choice.value), ['fly  sword ']);
});

test('the selection resets to the first choice after the last and down stops at the first', () => {
  assert.equal(moveSelection(0, 4, 'up'), 1);
  assert.equal(moveSelection(3, 4, 'up'), 0);
  assert.equal(moveSelection(1, 4, 'down'), 0);
  assert.equal(moveSelection(0, 4, 'down'), 0);
});

test('ordinary settings and FPS complete only valid arguments, not unrelated setting names', () => {
  const values = (line: string) => complete(line).map(choice => choice.value.trimEnd());
  assert.ok(values('go').includes('god'));
  assert.deepEqual(values('god ').slice(0, 3), ['god on', 'god off', 'god default']);
  assert.deepEqual(values('god o'), ['god on', 'god off']);
  assert.deepEqual(values('god on '), []);
  assert.deepEqual(values('fps ').slice(0, 3), ['fps 20', 'fps 30', 'fps 60']);
  assert.deepEqual(values('fps 3'), ['fps 30']);
  assert.deepEqual(values('fps 30 '), ['fps 30 low', 'fps 30 high', 'fps 30 match', 'fps 30 unlimited']);
  assert.deepEqual(values('fps 30 l'), ['fps 30 low']);
  assert.deepEqual(values('fps 30 low m'), ['fps 30 low match']);
  assert.deepEqual(values('fps 30 low match '), []);
  assert.deepEqual(values('fps 45 '), []);
  assert.deepEqual(values('fps low 3'), ['fps low 30']);
  assert.deepEqual(values('set god o'), ['set god on', 'set god off']);
  assert.deepEqual(values('get god '), []);
  assert.deepEqual(values('pos '), []);
  assert.deepEqual(values('not_a_command '), []);
  assert.ok(values('help go').includes('help god'));
});

test('all enabled command names, aliases and subcommands are offered by their registry', async () => {
  const { runWords, findRunnable } = await import('#console/kernel/commands/registry.ts');
  const { keysOn } = await import('#console/kernel/state/schema.ts');
  for (const word of [...runWords(), ...keysOn()]) {
    assert.ok(complete(word.slice(0, 1)).some(choice => choice.value.trimEnd() === word), word);
  }
  for (const word of runWords()) {
    const command = findRunnable(word);
    for (const subcommand of command?.subcommands ?? []) {
      for (const name of [subcommand.name, ...subcommand.aliases]) {
        assert.ok(complete(word + ' ').some(choice => choice.value.trimEnd() === word + ' ' + name), word + ' ' + name);
      }
    }
  }
});

test('wire uses message definitions, flags, assignments, and target choices, including inside binds', () => {
  const values = (line: string) => complete(line).map(choice => choice.value.trimEnd());
  assert.ok(values('wire ').includes('wire hit_player'));
  assert.ok(values('wire ').includes('wire help'));
  assert.ok(values('wire ').includes('wire list'));
  assert.ok(values('wire heal').includes('wire heal_player'));
  assert.deepEqual(values('wire hit_player vic'), ['wire hit_player victim=']);
  assert.ok(values('wire hit_player victim=').includes('wire hit_player victim=aim'));
  assert.ok(values('wire heal_player target=').includes('wire heal_player target=ally'));
  assert.ok(values('wire heal_player target=').includes('wire heal_player target=#0'));
  assert.ok(!values('wire hit_player power=500 ').includes('wire hit_player power=500 power='));
  assert.ok(values('wire hit_player power=500 knock').includes('wire hit_player power=500 knockback='));
  assert.ok(values('wire hit_player power=500 knockback=10000 dam').includes('wire hit_player power=500 knockback=10000 damage='));
  assert.equal(complete('wire heal_player pow')[0]?.value, 'wire heal_player power=');
  assert.ok(values('wire help hit_player vic').includes('wire help hit_player victim'));
  assert.ok(values('bind h "wi').includes('bind h "wire'));
  assert.ok(values('bind h "wire heal_player pow').includes('bind h "wire heal_player power='));
  assert.ok(values('bind n wire hit_player power=500 knock').includes('bind n wire hit_player power=500 knockback='));
  assert.ok(values('bind n wire hit_player power=500 knockback=10000 dam').includes('bind n wire hit_player power=500 knockback=10000 damage='));
  assert.ok(values('bind --hold h "fly sword -').includes('bind --hold h "fly sword --inverse'));
  assert.ok(values('bind h ').includes('bind h wire'));
  assert.ok(values('bind h "').includes('bind h "wire'));
  assert.deepEqual(values('bind h "wire heal_player power=500"'), []);
  assert.ok(values('profile bind test h wire heal_player tar').includes('profile bind test h wire heal_player target='));
});

test('the console shows an inline completion and two choices above; arrows, click and Tab edit only on acceptance', async () => {
  const { openPanel } = await import('#console/kernel/ui/panel.ts');
  openPanel();
  const overlay = game.globals[game.names.uiOverlay].overlay;
  const panel = overlay.childNodes.find((node: any) => node.id === PANEL.id);
  assert.ok(panel);
  const input = panel.childNodes.find((node: any) => node.className === PANEL.inputClass);
  const ghost = panel.childNodes.find((node: any) => node.id === ELEMENT_ID.ghost);
  const list = panel.childNodes.find((node: any) => node.id === ELEMENT_ID.list);
  const suffix = () => ghost.childNodes[0].childNodes[1].text;
  const alternatives = () => list.childNodes.map((node: any) => node.text);
  const write = (value: string) => {
    input.value = value;
    input.selectionStart = input.selectionEnd = value.length;
    game.dispatch(input, 'input');
  };
  const key = (name: string) => game.dispatch(input, 'keydown', { key: name, code: name });
  write('fly sword -');
  assert.equal(suffix(), '-inverse');
  assert.deepEqual(alternatives(), ['fly sword --plain', 'fly sword --directional']);
  assert.equal(key('ArrowUp').defaultPrevented, true);
  assert.equal(input.value, 'fly sword -');
  assert.equal(suffix(), '-plain');
  assert.deepEqual(alternatives(), ['fly sword --directional', 'fly sword --default']);
  key('ArrowDown');
  assert.equal(suffix(), '-inverse');
  game.dispatch(list.childNodes[1], 'mousedown');
  assert.equal(suffix(), '-directional');
  game.dispatch(input, 'click');
  assert.equal(suffix(), '-inverse');
  for (let step = 0; step < complete(input.value).length; step++) key('ArrowUp');
  assert.equal(suffix(), '-inverse');
  key('ArrowUp');
  assert.equal(key('Tab').defaultPrevented, true);
  assert.equal(input.value, 'fly sword --plain ');
  assert.ok(!game.log.printed.some(line => line.includes('fly sword --plain')), 'Tab does not run the command');
  write('go');
  key('Tab');
  assert.equal(input.value, 'god ');
  assert.equal(suffix(), 'on');
  write('god o');
  key('Tab');
  assert.equal(input.value, 'god on ');
  write('fps 3');
  assert.equal(suffix(), '0');
  key('Tab');
  assert.equal(input.value, 'fps 30 ');
  assert.equal(suffix(), 'low');
  key('Tab');
  assert.equal(input.value, 'fps 30 low ');
  assert.equal(suffix(), 'match');
  key('Tab');
  assert.equal(input.value, 'fps 30 low match ');
  write('wire hit_player vic');
  assert.equal(suffix(), 'tim=');
  key('Tab');
  assert.equal(input.value, 'wire hit_player victim=');
  assert.equal(suffix(), 'aim');
  write('bind h "wire heal_player pow');
  key('Tab');
  assert.equal(input.value, 'bind h "wire heal_player power=');
  write('');
  assert.equal(ghost.style.display, 'none');
  assert.equal(list.style.display, 'none');
  write('pos');
  key('Enter');
  key('ArrowUp');
  assert.equal(input.value, 'pos');
});
