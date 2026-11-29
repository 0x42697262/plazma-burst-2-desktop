import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import { bootConsole, type FakeGame } from '#console/testing/fake-game.fixture.ts';
import { errorsOf } from '#console/testing/console-output.fixture.ts';

type Gun = Record<string, unknown>;

let booted: FakeGame;
before(async () => { booted = await bootConsole(); });

function armed() {
  const game = booted;
  game.run('gunswap --off');
  const { globals, names, player } = game;
  const mine = globals[names.me];
  const gun = (slot: number, totalFrames: number, model: string, extra: Gun = {}): Gun => ({
    io: true, picken_by: mine, model, ready: true, totalFrames, stat_power: 1,
    [names.gunSlot]: slot, [names.gunReload]: 2, [names.gunRate]: 1, [names.gunPellets]: 1, [names.gunKind]: 0, [names.gunFixed]: false, ...extra,
  });
  const rifle = gun(2, 5, 'gun_arifle');
  const heavy = gun(9, 32, 'gun_bfg', { stat_power: 5 });
  const defib = gun(6, 20, 'gun_defibrillator', { [names.gunKind]: 7 });
  rifle[names.gunBullet] = 1;
  heavy[names.gunBullet] = 1;
  defib[names.gunBullet] = 1;
  const guns = [rifle, heavy, defib];
  globals[names.guns] = guns;
  globals[names.gunName] = (model: string) => `name of ${model}`;
  globals[names.mouseHeld] = false;
  player.curwea = 0;
  const pressed: number[] = [];
  globals.stage.runEvents = (type: string, event: { keyCode: number }) => {
    if (type !== globals.KeyboardEvent.KEY_DOWN) return;
    const slot = event.keyCode - 48;
    pressed.push(slot);
    const index = guns.findIndex((entry) => entry[names.gunSlot] === slot);
    if (index >= 0) player.curwea = index;
  };
  return { game, globals, names, player, rifle, heavy, defib, pressed };
}

test('gunswap fires the slow gun whenever it is ready and fills the gaps with the fast one', () => {
  const { game, globals, names, player, rifle, heavy, pressed } = armed();
  assert.ok(game.run('gunswap --on --fire').some((line) => line.startsWith('Gun swap on: 2 guns, the longest reload first.')));
  game.frame();
  assert.equal(globals[names.mouseHeld], true, 'it holds fire');
  assert.equal(player.curwea, 0, 'the rifle in hand is ready: it fires first');
  Object.assign(rifle, { ready: false, [names.gunReload]: 3 });
  game.frame();
  assert.equal(player.curwea, 1, 'it fired, the slow gun is ready: switch');
  game.frame();
  game.frame();
  assert.equal(player.curwea, 1, 'drawing the slow gun: it stays until it fires, though the rifle is ready by now');
  Object.assign(heavy, { ready: false, [names.gunReload]: 2 });
  game.frame();
  assert.equal(player.curwea, 0, 'it fired: back to the rifle');
  Object.assign(heavy, { [names.gunReload]: 31 });
  rifle.ready = true;
  game.frame();
  assert.equal(player.curwea, 0, 'the rifle fires before the slow gun, which is almost ready');
  Object.assign(rifle, { ready: false, [names.gunReload]: 3 });
  game.frame();
  assert.equal(player.curwea, 1, 'the slow gun is ready by the time the switch ends');
  assert.deepEqual(pressed, [9, 2, 9], 'switches are slot key presses through the game, one shot each');
  assert.ok(game.run('gunswap --off').includes('Gun swap off.'));
  assert.equal(globals[names.mouseHeld], false, 'fire let go');
});

test('without --fire it switches only while you fire; slot 6 is left out; gunswap_slots and --start choose', () => {
  const { game, globals, names, player, pressed } = armed();
  game.run('gunswap --on');
  game.frame();
  assert.deepEqual(pressed, [], 'not firing: nothing');
  globals[names.mouseHeld] = true;
  game.frame();
  assert.deepEqual(pressed, [], 'the rifle in hand fires first');
  ((globals[names.guns] as Gun[])[0] as Gun).ready = false;
  game.frame();
  assert.deepEqual(pressed, [9]);
  ((globals[names.guns] as Gun[])[0] as Gun).ready = true;
  game.run('gunswap --off');
  assert.equal(globals[names.mouseHeld], true, 'your own fire is not touched');
  pressed.length = 0;
  player.curwea = 1;
  game.run('set gunswap_slots 2');
  assert.ok(game.run('gunswap --on').some((line) => /Only 1 gun to swap between/.test(line)));
  game.frame();
  assert.deepEqual(pressed, [2]);
  game.run('gunswap --off');
  game.run('unset gunswap_slots');
  pressed.length = 0;
  player.curwea = 1;
  assert.ok(game.run('gunswap --on --start 2').includes('Slot 2 fires first.'));
  game.frame();
  assert.deepEqual(pressed, [2], 'the start slot first, though the slow gun is ready');
  game.run('gunswap --off');
});

test('gunswap plan lists the guns in swap order with their reload times; arguments are checked', () => {
  const { game, heavy, names } = armed();
  Object.assign(heavy, { ready: false, [names.gunReload]: 17 });
  const lines = game.run('gunswap plan');
  assert.deepEqual(lines.slice(1), [
    'Your guns in swap order (2):',
    '  9  name of gun_bfg  reload 1000 ms  ready in 500 ms  power 5.0',
    '  2  name of gun_arifle  reload 100 ms  ready  power 1.0',
    'Left out: 6',
  ]);
  assert.match(game.run('gunswap').join('\n'), /Gun swap is off\. Slots: every carried gun but the heal guns\. Order: the longest reload first\./);
  assert.match(errorsOf(game.run('gunswap --on --off'))[0] ?? '', /usage: gunswap/);
  assert.match(errorsOf(game.run('gunswap --on --start 0'))[0] ?? '', /"0" is not a weapon slot/);
  game.run('set gunswap_order damage');
  assert.match(game.run('gunswap').join('\n'), /the most power first/);
  game.run('unset gunswap_order');
});

test('autodefib heals while you are knocked down: every reload until it is no longer needed, then back to your last gun', () => {
  const { game, globals, names, player, defib, pressed } = armed();
  game.run('set autodefib_once off');
  game.run('autodefib --off');
  player.hea = 30;
  player.hmax = 100;
  player[names.dying] = false;
  assert.ok(game.run('autodefib --on').includes('Auto defib on: when knocked down or below 40% health.'));
  game.frame();
  assert.deepEqual(pressed, [], 'standing at 30%: the area defibrillator would not heal you');
  player[names.dying] = true;
  player.curwea = -1;
  game.frame();
  assert.equal(player.curwea, 2, 'knocked down: the defibrillator, though the game put your gun away');
  assert.equal(globals[names.mouseHeld], true, 'and fire held');
  Object.assign(defib, { ready: false });
  game.frame();
  assert.equal(player.curwea, 2, 'still needed: it stays for the next shot');
  assert.equal(globals[names.mouseHeld], false, 'fire let go while it reloads');
  Object.assign(defib, { ready: true });
  game.frame();
  assert.equal(globals[names.mouseHeld], true, 'ready again: fires again');
  Object.assign(defib, { ready: false });
  player.hea = 55;
  game.frame();
  assert.equal(player.curwea, 0, 'half the maximum: back to the rifle you last held');
  assert.equal(globals[names.mouseHeld], false);
  assert.ok(game.run('autodefib --off').includes('Auto defib off (2 shots, 0 of them for teammates).'));
  player[names.dying] = false;
  player.hea = 130;
  game.run('unset autodefib_once');
});

test('autodefib_broken off leaves crawling with broken legs alone; broken arms never heal; --when critical ignores low', () => {
  const { game, names, player, pressed } = armed();
  game.run('set autodefib_once off');
  game.run('autodefib --off');
  player.hea = 20;
  player.hmax = 100;
  player[names.dying] = true;
  player[names.legsBroken] = true;
  game.run('set autodefib_broken off');
  game.run('autodefib --on');
  game.frame();
  assert.deepEqual(pressed, [], 'crawling: left alone');
  game.run('unset autodefib_broken');
  player[names.legsBroken] = false;
  player[names.armsBroken] = true;
  game.frame();
  assert.deepEqual(pressed, [], 'broken arms cannot fire');
  player[names.armsBroken] = false;
  player[names.dying] = false;
  assert.match(game.run('autodefib --when critical').join('\n'), /Auto defib is on: when knocked down, crawling included/);
  game.run('autodefib --off');
  game.run('unset autodefib_when');
  player.hea = 130;
  game.run('unset autodefib_once');
});

test('autodefib leaves the Medic Pistol alone unless pellets are allowed, and gunswap waits while it heals', () => {
  const { game, globals, names, player, defib, pressed } = armed();
  game.run('autodefib --off');
  Object.assign(defib, { model: 'lazyrain_heal_pistol', [names.gunKind]: 0, [names.gunBullet]: 41 });
  player.hea = 10;
  player.hmax = 100;
  assert.ok(game.run('autodefib --on').some((line) => /only the Medic Pistol/.test(line)));
  game.frame();
  assert.deepEqual(pressed, []);
  game.run('set autodefib_pellet on');
  game.run('gunswap --on --fire');
  game.frame();
  assert.equal(player.curwea, 2, 'the pistol, and gunswap did not switch away');
  assert.deepEqual(pressed, [6]);
  Object.assign(defib, { ready: false });
  game.frame();
  assert.equal(player.curwea, 0, 'healed: back to the rifle');
  ((globals[names.guns] as Gun[])[0] as Gun).ready = false;
  game.frame();
  assert.match(pressed.join(), /9/, 'gunswap goes on after the heal');
  game.run('gunswap --off');
  game.run('autodefib --off');
  game.run('unset autodefib_pellet');
  assert.equal(globals[names.mouseHeld], false);
  player.hea = 130;
});

test('gunswap holds a gun with checkpoints only around each one, then goes back to the others', () => {
  const { game, globals, names, player, rifle, pressed } = armed();
  const check = `if(this.picken_by==-1||MovieClip(root).$c[this.picken_by]["curwea"]!=this.$i)\n{\nthis.gotoAndPlay(10);\nthis.$p=10;\n}`;
  globals.Guns = { ...globals.Guns, gun_class_scripts: { ...globals.Guns?.gun_class_scripts, gun_sniper_test: { frames: { 1: 'function setup(){}', 15: check, 34: check } } } };
  const guns = globals[names.guns] as Gun[];
  const sniper: Gun = { ...guns[0], model: 'gun_sniper_test', totalFrames: 60, stat_power: 20, [names.gunSlot]: 8, ready: false, [names.gunReload]: 5 };
  guns.push(sniper);
  game.run('set gunswap_slots 2,8');
  assert.match(game.run('gunswap plan').join('\n'), /8 {2}name of gun_sniper_test {2}reload 1933 ms {2}hold in 333 ms {2}power 20\.0 {2}2 short holds a reload \(about 300 ms\)/);
  game.run('gunswap --on --fire');
  rifle.ready = false;
  game.frame();
  assert.equal(player.curwea, 0, 'its checkpoint is far: the rifle');
  sniper[names.gunReload] = 13.5;
  game.frame();
  assert.equal(player.curwea, 3, 'checkpoint 15 is due: hold it');
  sniper[names.gunReload] = 15.5;
  game.frame();
  assert.equal(player.curwea, 0, 'passed: back to the rifle, not waiting for the full charge');
  sniper[names.gunReload] = 33;
  game.frame();
  assert.equal(player.curwea, 3, 'checkpoint 34');
  sniper[names.gunReload] = 34.2;
  game.frame();
  assert.equal(player.curwea, 0);
  Object.assign(sniper, { ready: true, [names.gunReload]: 60 });
  game.frame();
  assert.equal(player.curwea, 3, 'charged while holstered: fire it');
  assert.deepEqual(pressed, [8, 2, 8, 2, 8]);
  game.run('gunswap --off');
  game.run('unset gunswap_slots');
  guns.pop();
});

test('gunswap and autodefib go by what a gun is, not by its slot: a rifle in slot 6 swaps, a defibrillator in slot 2 heals', () => {
  const { game, names, player, rifle, defib, pressed } = armed();
  rifle[names.gunSlot] = 6;
  defib[names.gunSlot] = 2;
  const plan = game.run('gunswap plan').join('\n');
  assert.match(plan, /\n {2}6 {2}name of gun_arifle/, 'the rifle, now in slot 6, is swapped');
  assert.match(plan, /Left out: 2$/, 'the defibrillator, now in slot 2, is not');
  player.hea = 20;
  player.hmax = 100;
  player[names.dying] = true;
  game.run('autodefib --on');
  game.frame();
  assert.deepEqual(pressed, [2], 'autodefib presses the slot it is in now');
  game.run('autodefib --off');
  player[names.dying] = false;
  player.hea = 130;
});

test('autodefib says why it is not healing: in its status, and once when you are knocked down', () => {
  const { game, names, player, defib } = armed();
  game.run('set autodefib_once off');
  game.run('autodefib --off');
  player.hea = 20;
  player.hmax = 100;
  player[names.dying] = false;
  assert.match(game.run('autodefib').join('\n'), /Now: not healing: you are standing, and the area defibrillator heals you only while you are knocked down\./);
  game.run('autodefib --on');
  player[names.dying] = true;
  player[names.armsBroken] = true;
  game.log.printed.length = 0;
  game.frame();
  game.frame();
  const said = game.log.printed.map(String).filter((line) => line.startsWith('Knocked down'));
  assert.deepEqual(said, ['Knocked down, but autodefib is not healing: your arms are broken, so you cannot fire.'], 'once, not every tick');
  player[names.armsBroken] = false;
  defib.ready = false;
  assert.match(game.run('autodefib').join('\n'), /Now: not healing: the defibrillator is reloading\./);
  defib.ready = true;
  assert.match(game.run('autodefib').join('\n'), /Now: it would heal\./);
  game.run('autodefib --off');
  player[names.dying] = false;
  player.hea = 130;
  game.run('unset autodefib_once');
});

test('autodefib_once fires one shot when you cross the threshold, even standing, where it cannot heal you', () => {
  const { game, names, player, defib, pressed } = armed();
  game.run('autodefib --off');
  game.run('set autodefib_team off');
  player.hea = 100;
  player.hmax = 100;
  player[names.dying] = false;
  game.run('autodefib --on');
  game.frame();
  assert.deepEqual(pressed, [], 'above the threshold');
  player.hea = 30;
  game.frame();
  assert.equal(player.curwea, 2, 'crossed: the defibrillator');
  defib.ready = false;
  game.frame();
  assert.equal(player.curwea, 0, 'one shot, then back');
  defib.ready = true;
  game.frame();
  game.frame();
  assert.deepEqual(pressed, [6, 2], 'still below, still standing: no second shot');
  player.hea = 100;
  game.frame();
  player.hea = 30;
  game.frame();
  assert.deepEqual(pressed, [6, 2, 6], 'crossed again: another shot');
  defib.ready = false;
  game.frame();
  assert.ok(game.run('autodefib --off').includes('Auto defib off (2 shots, 0 of them for teammates).'));
  game.run('unset autodefib_team');
  player.hea = 130;
});

test('autodefib_team fires one shot for a teammate in reach who is down or dead, once each time', () => {
  const { game, names, player, defib, pressed, globals } = armed();
  game.run('autodefib --off');
  player.hea = 130;
  player.hmax = 130;
  player[names.dying] = false;
  const chars = globals[names.chars] as Record<string, unknown>[];
  const friend = chars.find((entry, index) => index !== globals[names.me]) as Record<string, unknown>;
  const was = { team: friend.team, x: friend.x, y: friend.y, hea: friend.hea };
  Object.assign(friend, { team: player.team, x: player.x + 20, y: player.y, hea: 15, [names.dying]: true });
  game.run('autodefib --on');
  game.frame();
  assert.equal(player.curwea, 2, 'a teammate down in reach: the defibrillator');
  defib.ready = false;
  game.frame();
  assert.equal(player.curwea, 0, 'one shot, then back');
  defib.ready = true;
  game.frame();
  assert.deepEqual(pressed, [6, 2], 'the same teammate still down: no second shot');
  friend[names.dying] = false;
  game.frame();
  Object.assign(friend, { [names.dying]: true, x: player.x + 500 });
  game.frame();
  assert.deepEqual(pressed, [6, 2], 'down again, but out of reach');
  friend.x = player.x + 20;
  game.frame();
  assert.deepEqual(pressed, [6, 2, 6], 'in reach: another shot');
  defib.ready = false;
  game.frame();
  assert.ok(game.run('autodefib --off').includes('Auto defib off (2 shots, 2 of them for teammates).'));
  Object.assign(friend, was, { [names.dying]: false });
  defib.ready = true;
});

test('autodefib stays on when you leave the level, and heals in the next one', () => {
  const { game, globals, names, player, pressed } = armed();
  game.run('set autodefib_once off');
  game.run('autodefib --off');
  player.hea = 100;
  player.hmax = 100;
  player[names.dying] = false;
  game.run('autodefib --on');
  game.frame();
  globals.stage.currentFrameLabel = 'menu';
  game.frame();
  globals.stage.currentFrameLabel = 'gaming';
  game.frame();
  assert.match(game.run('autodefib').join('\n'), /Auto defib is on/, 'still on after the level ended');
  player.hea = 20;
  player[names.dying] = true;
  game.frame();
  assert.deepEqual(pressed, [6], 'knocked down in the next level: the defibrillator');
  game.run('autodefib --off');
  player[names.dying] = false;
  player.hea = 130;
  game.run('unset autodefib_once');
});
