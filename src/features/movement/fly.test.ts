import { test, before, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { bootConsole, type FakeGame } from '#console/testing/fake-game.fixture.ts';
import { errorsOf } from '#console/testing/console-output.fixture.ts';

const CLOSE = 1e-9;
const GRAVITY = 0.5;
const KNOCKED = 0.3;

let game: FakeGame;
before(async () => { game = await bootConsole(); });
beforeEach(() => {
  game.run('unset fly; unset fly_accel_x; unset fly_accel_y; unset fly_drag; unset fly_lift; unset fly_upright; unset fly_speed');
  Object.assign(game.player, { tox: 0, toy: 0, stand: false, [game.names.moveIntentX]: 0, [game.names.moveIntentY]: 0, [game.names.stability]: 1 });
  game.globals[game.names.keyUp] = false;
  game.globals[game.names.keyDown] = false;
});

const near = (actual: number, expected: number, message: string): void => { assert.ok(Math.abs(actual - expected) < CLOSE, `${message}: ${actual} != ${expected}`); };

test('"fly free" pushes you along the movement keys, cancels most of gravity and slows you down each frame', () => {
  assert.ok(game.run('fly free').includes('fly = free'));
  game.player[game.names.moveIntentX] = 1;
  game.player[game.names.moveIntentY] = -1;
  game.frame();
  near(game.player.tox, 1 * 0.98 ** 2, 'right: push 1, then 98% kept twice (one tick is two frames at 60 fps)');
  near(game.player.toy, (-GRAVITY * 0.98 - 0.8) * 0.98 ** 2, 'up: gravity canceled by 98% and push 0.8, then 98% kept twice');
});

test('the free-flight settings change the push, the drag and the lift', () => {
  game.run('fly free; fly_accel_x 2; fly_drag 1; fly_lift 1');
  game.player[game.names.moveIntentX] = -1;
  game.frame();
  near(game.player.tox, -2, 'left at 2, nothing lost to drag');
  near(game.player.toy, -GRAVITY, 'gravity fully canceled');
});

test('"fly free" keeps you upright unless fly_upright is off', () => {
  game.run('fly free');
  game.player[game.names.stability] = KNOCKED;
  game.frame();
  assert.equal(game.player[game.names.stability], 1);
  game.run('fly_upright off');
  game.player[game.names.stability] = KNOCKED;
  game.frame();
  assert.equal(game.player[game.names.stability], KNOCKED);
});

test('"fly on" still moves you straight up and down with the jump and crouch keys', () => {
  game.run('fly on');
  game.player[game.names.moveIntentX] = 1;
  game.globals[game.names.keyUp] = true;
  game.frame();
  assert.equal(game.player.toy, -6, 'up at fly_speed');
  assert.equal(game.player.tox, 0, 'no sideways push');
});

test('fly takes on, off or free; typing "fly" alone turns free flight off', () => {
  assert.match(errorsOf(game.run('fly sideways'))[0] ?? '', /fly expects on\/off\/free/);
  game.run('fly free');
  game.run('fly');
  assert.ok(game.run('get fly').includes('fly = off'));
});

test('"help fly" names every mode, the sweep options and the settings', () => {
  const help = game.run('help fly').join('\n');
  assert.match(help, /on \| off \| free \| sweep/);
  assert.match(help, /--on \| --off \| --toggle/);
  assert.match(help, /fly_sweep_range/);
  assert.match(help, /fly_speed/);
  assert.match(help, /fly_accel_x, fly_accel_y, fly_drag, fly_lift, fly_upright/);
});

test('"fly" is still the key: on, free, off and plain "fly" behave as before', () => {
  assert.ok(game.run('fly free').includes('fly = free'));
  assert.ok(game.run('fly off').includes('fly = off'));
  assert.ok(game.run('fly').includes('fly = on'));
  assert.ok(game.run('fly sweep').includes('fly = sweep'));
});

test('"fly sweep --on" overrides your aim x left and right of you every tick; the mouse, cursor and camera are left alone', () => {
  game.run('fly_sweep_throttle near');
  const { globals, names, player } = game;
  globals[names.fpsChoice] = 3;
  globals[names.lowPhysics] = false;
  globals.game.x = 25;
  globals.mouseX = 300;
  globals.mouseY = 150;
  player.x = 100;
  player[names.charAimX] = 333;
  game.run('fly_sweep_range 500');
  assert.ok(game.run('fly sweep --on').some((line) => line.startsWith('Sweeping 500')));
  const aims: number[] = [];
  for (let frame = 0; frame < 2; frame++) {
    game.frame();
    player[names.charAimX] = 333;
    aims.push(player[names.charAimX]);
  }
  assert.deepEqual(aims.sort((left, right) => left - right), [-400, 600], 'one tick each side of x=100, whatever the game wrote');
  assert.deepEqual([player.tarx, player.tary], [400, -300], 'the old property names are decoys, not swept');
  player.x = 200;
  assert.ok([-300, 700].includes(player[names.charAimX]), 'it follows you as you move within the tick');
  assert.deepEqual([globals.mouseX, globals.mouseY, globals.game.x], [300, 150, 25], 'mouse and camera untouched');
  globals[names.lowPhysics] = true;
  game.frame();
  assert.equal(player[names.charAimX], 333, 'low physics: the game\'s own aim is back');
  globals[names.lowPhysics] = false;
  game.frame();
  assert.ok(game.run('fly sweep --off').includes('Sweep stopped'));
  assert.equal(player[names.charAimX], 333, 'stopped: the game\'s own aim is back');
  player[names.charAimX] = 12;
  assert.equal(player[names.charAimX], 12, 'and it is a plain value again');
  assert.ok(game.run('fly sweep --toggle').some((line) => line.startsWith('Sweeping')));
  game.frame();
  game.run('fly off');
  game.frame();
  player[names.charAimX] = 13;
  assert.equal(player[names.charAimX], 13, 'another fly mode stops it');
  assert.match(errorsOf(game.run('fly free --on')).join('\n'), /usage: fly/);
  game.run('unset fly_sweep_range');
});

test('"fly sweep" holds ragdoll (X) while sweeping; "fly sword" also holds the mouse button; both let go when stopped', () => {
  const { globals, names, player } = game;
  globals[names.fpsChoice] = 3;
  globals[names.lowPhysics] = false;
  globals[names.ragdollKey] = false;
  globals[names.mouseHeld] = false;
  player.x = 100;
  game.run('fly sweep --on');
  game.frame();
  assert.deepEqual([globals[names.ragdollKey], globals[names.mouseHeld]], [true, false], 'sweep: X held, no click');
  game.run('fly sweep --off');
  assert.deepEqual([globals[names.ragdollKey], globals[names.mouseHeld]], [false, false], 'stopped: X let go');
  assert.ok(game.run('fly sword --on').some((line) => line.startsWith('Sweeping')));
  assert.ok(game.run('get fly').includes('fly = sword'));
  game.frame();
  assert.deepEqual([globals[names.ragdollKey], globals[names.mouseHeld]], [true, true], 'sword: X and click held');
  player[names.charAimX] = 0;
  assert.notEqual(player[names.charAimX], 0, 'sword sweeps too');
  globals[names.mouseHeld] = false;
  game.frame();
  assert.equal(globals[names.mouseHeld], true, 'held again every tick, after the game lets go on a mouse up');
  game.run('fly sword --toggle');
  assert.deepEqual([globals[names.ragdollKey], globals[names.mouseHeld]], [false, false], 'toggled off: both let go');
  game.run('fly sword --on');
  game.frame();
  game.run('fly off');
  game.frame();
  assert.deepEqual([globals[names.ragdollKey], globals[names.mouseHeld]], [false, false], 'another fly mode lets go');
  assert.deepEqual(game.run('help fly').filter((line) => /sword/.test(line)).length > 0, true);
  assert.ok(game.run('help fly').some((line) => /only fly modes safe in approved and ranked matches/.test(line)), 'help says which modes are safe');
});

test('--inverse mirrors your aim height through you, so the cursor above you lifts you; --plain puts it back; both modes share it', () => {
  game.run('fly_sweep_throttle near');
  const { globals, names, player } = game;
  globals[names.fpsChoice] = 3;
  globals[names.lowPhysics] = false;
  player.x = 100;
  player.y = 50;
  player[names.charAimY] = -30;
  assert.ok(game.run('fly sweep --inverse').some((line) => /inverse/.test(line)));
  assert.ok(game.run('get fly_sweep_aim').includes('fly_sweep_aim = inverse'));
  game.run('fly sweep --on');
  game.frame();
  player[names.charAimY] = -30;
  assert.equal(player[names.charAimY], 130, '80 above you reads 80 below');
  player.y = 60;
  assert.equal(player[names.charAimY], 150, 'mirrored through where you are now');
  game.run('fly sweep --plain');
  assert.ok(game.run('get fly_sweep_aim').includes('fly_sweep_aim = plain'));
  player[names.charAimY] = -30;
  assert.equal(player[names.charAimY], -30, 'plain: the cursor height as the game set it');
  game.run('fly sweep --off');
  game.run('fly sword --inverse --on');
  game.frame();
  player[names.charAimY] = 0;
  assert.equal(player[names.charAimY], 120, 'sword uses it too, set and started in one line');
  game.run('fly sword --off');
  player[names.charAimY] = 5;
  assert.equal(player[names.charAimY], 5, 'stopped: a plain value again');
  assert.match(errorsOf(game.run('fly sweep --inverse --plain')).join('\n'), /usage: fly/);
  assert.match(errorsOf(game.run('fly sweep --on --off')).join('\n'), /usage: fly/);
  game.run('unset fly_sweep_aim');
});

test('--directional flies toward the cursor: the cursor above lifts you, and it holds left or right toward the cursor\'s side', () => {
  game.run('fly_sweep_throttle near');
  const { globals, names, player } = game;
  globals[names.fpsChoice] = 3;
  globals[names.lowPhysics] = false;
  globals[names.keyLeft] = false;
  globals[names.keyRight] = false;
  player.x = 100;
  player.y = 50;
  player[names.charAimX] = 400;
  player[names.charAimY] = -30;
  game.run('unset fly_sweep_aim');
  assert.ok(game.run('help fly_sweep_aim').some((line) => /"directional" \(the default\)/.test(line)), 'directional is the default');
  assert.ok(game.run('fly sweep --directional --on').some((line) => /directional/.test(line)));
  game.frame();
  player[names.charAimX] = 400;
  player[names.charAimY] = -30;
  assert.equal(player[names.charAimY], 130, 'the cursor above you lifts you');
  game.frame();
  assert.deepEqual([globals[names.keyLeft], globals[names.keyRight]], [false, true], 'cursor on your right: right held');
  player[names.charAimX] = -300;
  game.frame();
  assert.deepEqual([globals[names.keyLeft], globals[names.keyRight]], [true, false], 'cursor on your left: left held');
  player[names.charAimX] = 110;
  game.frame();
  assert.deepEqual([globals[names.keyLeft], globals[names.keyRight]], [false, false], 'cursor about straight above or below: neither');
  player[names.charAimX] = 400;
  game.frame();
  game.run('fly sweep --off');
  assert.deepEqual([globals[names.keyLeft], globals[names.keyRight]], [false, false], 'stopped: let go');
  game.run('fly sweep --plain');
  game.run('fly sweep --on');
  player[names.charAimX] = 400;
  game.frame();
  game.frame();
  assert.deepEqual([globals[names.keyLeft], globals[names.keyRight]], [false, false], 'plain: no keys held');
  game.run('fly sweep --off');
  assert.ok(game.run('fly sweep --default').some((line) => /back to the default, directional/.test(line)));
  assert.ok(game.run('get fly_sweep_aim').some((line) => /fly_sweep_aim = default/.test(line)), '--default unsets it');
  game.run('fly sweep --off');
  game.run('unset fly_sweep_aim');
});

test('the sweep starts toward your cursor\'s side, so you face your cursor: while limp the game keeps the facing of that first tick', () => {
  const { globals, names, player } = game;
  globals[names.fpsChoice] = 3;
  globals[names.lowPhysics] = false;
  player.x = 100;
  for (const [cursorX, side] of [[400, 1], [-300, -1], [400, 1]] as const) {
    player[names.charAimX] = cursorX;
    game.run('fly sword --on');
    game.frame();
    assert.equal(Math.sign(player[names.charAimX] - player.x), side, `cursor at ${cursorX}: first aim on that side`);
    game.run('fly sword --off');
  }
});

test('edge throttle: the farther your cursor toward the screen edge, the bigger the swing; at your level, none; zoom does not matter', () => {
  const { globals, names, player } = game;
  globals[names.fpsChoice] = 3;
  globals[names.lowPhysics] = false;
  globals[names.zoom] = 1;
  game.run('unset fly_sweep_throttle; fly_sweep_curve 1; fly_sweep_range 500');
  assert.ok(game.run('help fly_sweep_curve').some((line) => /0\.25/.test(line)), 'the default is 0.25');
  assert.ok(game.run('fly_sweep_curve 0.1').every((line) => !/error|must|between/i.test(line)), '0.1 is allowed');
  game.run('fly_sweep_curve 1');
  assert.ok(game.run('help fly_sweep_throttle').some((line) => /"edge" \(the default\)/.test(line)));
  player.x = 100;
  player.y = 50;
  const aimAfterFrames = (cursorX: number, cursorY: number): Array<[number, number]> => {
    const aims: Array<[number, number]> = [];
    for (let frame = 0; frame < 3; frame++) {
      game.frame();
      player[names.charAimX] = cursorX;
      player[names.charAimY] = cursorY;
      aims.push([Math.round(player[names.charAimX] - player.x), Math.round(player[names.charAimY] - player.y)]);
    }
    return aims.slice(1);
  };
  player[names.charAimX] = 100;
  player[names.charAimY] = 50;
  game.run('fly sweep --on');
  for (const [offsetX, offsetY] of aimAfterFrames(100, 50)) {
    assert.equal(offsetX, 0, 'cursor on you: no swing, both aims the same way');
    assert.equal(Math.abs(offsetY), 500, 'at the swing radius');
  }
  const full = aimAfterFrames(100, 50 - 400);
  assert.deepEqual(full.map(([offsetX]) => Math.abs(offsetX)), [500, 500], 'cursor at the top edge: level, the full swing');
  assert.ok(full[0] && full[1] && Math.sign(full[0][0]) !== Math.sign(full[1][0]), 'left then right');
  assert.ok(full.every(([, offsetY]) => Math.abs(offsetY) <= 1));
  const half = aimAfterFrames(100, 50 - 200);
  const angle = ((0.5 - 0.05) / 0.95) * Math.PI;
  for (const [offsetX, offsetY] of half) {
    assert.equal(Math.abs(offsetX), Math.round(500 * Math.sin(angle / 2)), 'half way: a part swing');
    assert.equal(offsetY, Math.round(500 * Math.cos(angle / 2)), 'aimed below you, so the cursor above lifts you');
  }
  globals[names.zoom] = 0.5;
  assert.deepEqual(aimAfterFrames(100, 50 - 400).map(([offsetX]) => Math.abs(offsetX)), half.map(([offsetX]) => Math.abs(offsetX)), 'zoomed out: twice as far for the same share of the screen');
  globals[names.zoom] = 1;
  game.run('fly_sweep_curve 2');
  const curved = aimAfterFrames(100, 50 - 200);
  assert.ok(Math.abs(curved[0]?.[0] ?? 0) < Math.abs(half[0]?.[0] ?? 0), 'a curve above 1 is gentler near you');
  game.run('fly_sweep_curve 1');
  let rightHeld = 0;
  for (let frame = 0; frame < 95; frame++) {
    game.frame();
    player[names.charAimX] = 100 + 400;
    player[names.charAimY] = 50 - 400;
    if (globals[names.keyRight] === true) rightHeld++;
  }
  assert.ok(Math.abs(rightHeld - 45) <= 2, `cursor half way to the right edge: right held about half the ticks (${rightHeld} of 95)`);
  game.run('fly sweep --off; unset fly_sweep_range; unset fly_sweep_curve');
});

test('fly_sweep_ragdoll 0: the sweep leaves X alone (you press it yourself); sword still holds the mouse button', () => {
  const { globals, names, player } = game;
  globals[names.fpsChoice] = 3;
  globals[names.lowPhysics] = false;
  player.x = 100;
  assert.ok(game.run('help fly_sweep_ragdoll').some((line) => /1 \(the default\)/.test(line)));
  game.run('fly_sweep_ragdoll 0');
  globals[names.ragdollKey] = false;
  game.run('fly sword --on');
  game.frame();
  assert.deepEqual([globals[names.ragdollKey], globals[names.mouseHeld]], [false, true], 'no X, the click still held');
  globals[names.ragdollKey] = true;
  game.frame();
  game.run('fly sword --off');
  assert.equal(globals[names.ragdollKey], true, 'your own X is not let go when it stops');
  globals[names.ragdollKey] = false;
  game.run('unset fly_sweep_ragdoll');
  game.run('fly sweep --on');
  game.frame();
  assert.equal(globals[names.ragdollKey], true, 'on again by default');
  game.run('fly sweep --off');
});

test('fly_sweep_ragdoll between 0 and 1 holds X for that share of the ticks, spread evenly', () => {
  const { globals, names, player } = game;
  globals[names.fpsChoice] = 3;
  globals[names.lowPhysics] = false;
  player.x = 100;
  for (const [share, expected] of [[0.5, 50], [0.25, 25], [1, 100]] as const) {
    game.run(`fly_sweep_ragdoll ${share}`);
    game.run('fly sweep --on');
    const held: boolean[] = [];
    for (let frame = 0; frame < 100; frame++) {
      game.frame();
      held.push(globals[names.ragdollKey] === true);
    }
    assert.equal(held.filter(Boolean).length, expected, `${share}: X on ${expected} of 100 ticks`);
    if (share === 0.5) assert.ok(held.slice(0, 10).some(Boolean) && held.slice(0, 10).some((isHeld) => !isHeld), 'spread, not in one block');
    game.run('fly sweep --off');
    assert.equal(globals[names.ragdollKey], false, 'let go when it stops');
  }
  game.run('unset fly_sweep_ragdoll');
});

test('directional tilts the swing toward the cursor: it circles the point opposite the cursor, always at the radius', () => {
  const { globals, names, player } = game;
  globals[names.fpsChoice] = 3;
  globals[names.lowPhysics] = false;
  globals[names.zoom] = 1;
  game.run('unset fly_sweep_aim; unset fly_sweep_throttle; fly_sweep_curve 1; fly_sweep_range 500');
  player.x = 100;
  player.y = 50;
  const aims = (cursorX: number, cursorY: number): Array<[number, number]> => {
    const seen: Array<[number, number]> = [];
    for (let frame = 0; frame < 3; frame++) {
      game.frame();
      player[names.charAimX] = cursorX;
      player[names.charAimY] = cursorY;
      seen.push([player[names.charAimX] - player.x, player[names.charAimY] - player.y]);
    }
    return seen.slice(1);
  };
  player[names.charAimX] = 500;
  player[names.charAimY] = 50;
  game.run('fly sweep --on');
  const halfAngle = (((0.5 - 0.05) / 0.95) * Math.PI) / 2;
  const right = aims(100 + 400, 50);
  for (const [offsetX, offsetY] of right) {
    assert.equal(Math.round(offsetX), -Math.round(500 * Math.cos(halfAngle)), 'cursor half way to the right: the swing circles a point to your left');
    assert.equal(Math.round(Math.abs(offsetY)), Math.round(500 * Math.sin(halfAngle)), 'and swings below and above it');
    assert.equal(Math.round(Math.hypot(offsetX, offsetY)), 500, 'always at the radius');
  }
  assert.notEqual(Math.sign(right[0]?.[1] ?? 0), Math.sign(right[1]?.[1] ?? 0), 'one tick each side');
  const diagonal = aims(100 + 400, 50 - 200);
  for (const [offsetX, offsetY] of diagonal) assert.equal(Math.round(Math.hypot(offsetX, offsetY)), 500);
  const middleX = diagonal.reduce((sum, [offsetX]) => sum + offsetX, 0);
  const middleY = diagonal.reduce((sum, [, offsetY]) => sum + offsetY, 0);
  assert.ok(middleX < 0 && middleY > 0, 'cursor up and right: the swing circles a point down and left');
  game.run('fly sweep --inverse');
  for (const [offsetX] of aims(100 + 400, 50 - 400)) assert.equal(Math.round(Math.abs(offsetX)), 500, 'inverse does not tilt: the cursor at the top is the full level swing');
  game.run('fly sweep --off; unset fly_sweep_aim; unset fly_sweep_curve; unset fly_sweep_range');
});

test('fly_sweep_shoot (off by default): while you hold the mouse button in fly sweep, every other tick aims at your cursor', () => {
  const { globals, names, player } = game;
  globals[names.fpsChoice] = 3;
  globals[names.lowPhysics] = false;
  game.run('fly_sweep_throttle near; fly_sweep_range 500');
  player.x = 100;
  player.y = 50;
  assert.ok(game.run('help fly_sweep_shoot').some((line) => /off/.test(line)));
  const aims = (count: number): number[] => {
    const seen: number[] = [];
    for (let frame = 0; frame < count; frame++) {
      game.frame();
      player[names.charAimX] = 333;
      seen.push(player[names.charAimX]);
    }
    return seen;
  };
  player[names.charAimX] = 333;
  game.run('fly sweep --on');
  globals[names.mouseHeld] = true;
  assert.ok(!aims(4).includes(333), 'off by default: the sweep keeps the aim while you click');
  game.run('fly_sweep_shoot on');
  const firing = aims(4);
  assert.equal(firing.filter((aimX) => aimX === 333).length, 2, 'every other tick at your cursor');
  const swept = firing.filter((aimX) => aimX !== 333);
  assert.deepEqual(swept.map((aimX) => Math.sign(aimX - 100)).sort(), [-1, 1], 'the swept ticks still take both sides');
  globals[names.mouseHeld] = false;
  assert.ok(!aims(4).includes(333), 'let go of the button: back to sweeping every tick');
  game.run('fly sweep --off');
  game.run('fly sword --on');
  assert.ok(!aims(4).includes(333), 'sword holds the button itself, so it never aims at the cursor');
  game.run('fly sword --off; unset fly_sweep_shoot; unset fly_sweep_throttle; unset fly_sweep_range');
  globals[names.mouseHeld] = false;
});

test('fly_sweep_measure distance: the speed comes from how far the cursor is from you in game units, against fly_sweep_reach, at any zoom', () => {
  const { globals, names, player } = game;
  globals[names.fpsChoice] = 3;
  globals[names.lowPhysics] = false;
  game.run('fly_sweep_aim inverse; fly_sweep_curve 1; fly_sweep_range 500; fly_sweep_measure distance; fly_sweep_reach 400');
  assert.ok(game.run('help fly_sweep_measure').some((line) => /"screen" \(the default\)/.test(line)));
  player.x = 100;
  player.y = 50;
  const sideAfter = (cursorY: number): number => {
    let offset = 0;
    for (let frame = 0; frame < 2; frame++) {
      game.frame();
      player[names.charAimX] = 100;
      player[names.charAimY] = cursorY;
      offset = Math.abs(Math.round(player[names.charAimX] - player.x));
    }
    return offset;
  };
  player[names.charAimX] = 100;
  player[names.charAimY] = 50;
  game.run('fly sweep --on');
  const halfAngle = (((0.5 - 0.05) / 0.95) * Math.PI) / 2;
  for (const zoom of [1, 0.25]) {
    globals[names.zoom] = zoom;
    assert.equal(sideAfter(50 - 200), Math.round(500 * Math.sin(halfAngle)), `200 of 400 above you at zoom ${zoom}: half`);
    assert.equal(sideAfter(50 - 400), 500, `400 above you at zoom ${zoom}: full`);
  }
  game.run('unset fly_sweep_measure');
  globals[names.zoom] = 0.25;
  assert.ok(sideAfter(50 - 400) < 500, 'screen measure at zoom 0.25: 400 above is only part of the way to the edge');
  globals[names.zoom] = 1;
  game.run('fly sweep --off; unset fly_sweep_aim; unset fly_sweep_curve; unset fly_sweep_range; unset fly_sweep_reach');
});

test('--up only goes up: the swing always circles the point below you, wherever the cursor is; its distance still sets the speed; no A or D', () => {
  const { globals, names, player } = game;
  globals[names.fpsChoice] = 3;
  globals[names.lowPhysics] = false;
  globals[names.zoom] = 1;
  globals[names.keyLeft] = false;
  globals[names.keyRight] = false;
  game.run('fly_sweep_curve 1; fly_sweep_range 500');
  assert.ok(game.run('fly sweep --up').some((line) => /up/.test(line)));
  assert.ok(game.run('get fly_sweep_aim').includes('fly_sweep_aim = up'));
  player.x = 100;
  player.y = 50;
  const aims = (cursorX: number, cursorY: number): Array<[number, number]> => {
    const seen: Array<[number, number]> = [];
    for (let frame = 0; frame < 3; frame++) {
      game.frame();
      player[names.charAimX] = cursorX;
      player[names.charAimY] = cursorY;
      seen.push([player[names.charAimX] - player.x, player[names.charAimY] - player.y]);
    }
    return seen.slice(1);
  };
  player[names.charAimX] = 100;
  player[names.charAimY] = 50;
  game.run('fly sweep --on');
  for (const [cursorX, cursorY] of [[100, 50 + 400], [100 + 800, 50], [100 - 800, 50 + 400], [100, 50 - 400]]) {
    const seen = aims(cursorX as number, cursorY as number);
    const middleX = seen.reduce((sum, [offsetX]) => sum + offsetX, 0);
    const middleY = seen.reduce((sum, [, offsetY]) => sum + offsetY, 0);
    assert.ok(Math.abs(middleX) < 1 && middleY >= 0, `cursor at ${cursorX}, ${cursorY}: the swing is centered below you`);
    assert.deepEqual([globals[names.keyLeft], globals[names.keyRight]], [false, false], 'no A or D');
  }
  assert.ok(aims(100, 50).every(([offsetX]) => Math.abs(offsetX) < 1), 'cursor on you: no swing');
  assert.ok(aims(100 + 800, 50).every(([offsetX]) => Math.round(Math.abs(offsetX)) === 500), 'cursor at the edge, any side: full swing');
  game.run('fly_sweep_throttle near');
  for (const cursorY of [50 - 120, 50 + 120]) {
    aims(100, cursorY);
    player[names.charAimY] = cursorY;
    assert.equal(player[names.charAimY] - player.y, 120, `near: the aim height is below you whether the cursor is above or below (${cursorY})`);
  }
  game.run('fly sweep --off; unset fly_sweep_aim; unset fly_sweep_throttle; unset fly_sweep_curve; unset fly_sweep_range');
});

test('"fly sweep --on" arms the sweep mode when another one was set', () => {
  game.run('fly free');
  game.run('fly sweep --on');
  assert.ok(game.run('get fly').includes('fly = sweep'));
  game.run('fly sweep --off');
});

test('a missing aim mapping refuses to start instead of holding input or inventing a field', () => {
  const { globals, names } = game;
  globals[names.ragdollKey] = false;
  globals[names.mouseHeld] = false;
  const oldAim = names.charAimX;
  delete names.charAimX;
  try {
    assert.match(errorsOf(game.run('fly sword --on')).join('\n'), /charAimX/);
    game.frame();
    assert.deepEqual([globals[names.ragdollKey], globals[names.mouseHeld]], [false, false]);
  } finally {
    names.charAimX = oldAim;
  }
});
