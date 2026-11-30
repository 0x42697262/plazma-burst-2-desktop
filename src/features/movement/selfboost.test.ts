import { test, before, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { bootConsole, type FakeGame } from '#console/testing/fake-game.fixture.ts';
import { errorsOf } from '#console/testing/console-output.fixture.ts';

const GROUND_Y = 500;
const STEP = 0.5;
const GRAVITY = 0.5;
const LAUNCH_SPEED = 30;
const LAUNCH_FRAME = 4;
const FRAMES_TO_SETTLE = 400;
const HEIGHT_TOLERANCE = 6;
const CLOSE = 1e-9;

let game: FakeGame;
let taps: string[];

const velocityY = (): number[] => game.globals[game.names.ptVelY];
const velocityX = (): number[] => game.globals[game.names.ptVelX];
const positionY = (): number[] => game.globals[game.names.ptY];
const flags = () => ({ up: game.globals[game.names.keyUp], ragdoll: game.globals[game.names.ragdollKey], mouse: game.globals[game.names.mouseHeld] });
const said = (lines: readonly string[], pattern: RegExp): boolean => lines.some((line) => pattern.test(line));
const isPinned = (field: string): boolean => typeof Object.getOwnPropertyDescriptor(game.player, field)?.get === 'function';

before(async () => { game = await bootConsole(); });

beforeEach(() => {
  game.run('selfboost stop');
  game.run('unset selfboost_snap_up_degrees; unset selfboost_range; unset selfboost_max_correction; unset selfboost_calm_start; unset selfboost_give_up_frames');
  game.frame(200);
  taps = [];
  game.G.stage.currentFrameLabel = 'gaming';
  game.G.stage.runEvents = (_type: string, event: { key: string }): void => { taps.push(event.key); };
  game.G.gravity = GRAVITY;
  game.globals[game.names.fpsChoice] = 3;
  game.globals[game.names.frameBase] = 30;
  game.globals[game.names.stepDt] = 1;
  game.globals[game.names.playerDt] = 1;
  game.globals[game.names.keyUp] = false;
  game.globals[game.names.ragdollKey] = false;
  game.globals[game.names.mouseHeld] = false;
  game.globals[game.names.ptVelX] = game.chars.map(() => 0);
  game.globals[game.names.ptVelY] = game.chars.map(() => 0);
  positionY()[0] = GROUND_Y;
  Object.assign(game.player, { x: 100, y: GROUND_Y, tarx: 100, tary: GROUND_Y - 300, [game.names.dead]: false, hea: 100 });
});

function simulateRise(frames: number): number {
  let peak = 0;
  for (let frame = 0; frame < frames; frame++) {
    const speed = velocityY()[0] ?? 0;
    const isAirborne = speed !== 0 || (positionY()[0] ?? GROUND_Y) < GROUND_Y;
    if (isAirborne) {
      positionY()[0] = (positionY()[0] ?? GROUND_Y) + speed * STEP;
      velocityY()[0] = speed + GRAVITY * STEP;
      if ((positionY()[0] ?? GROUND_Y) >= GROUND_Y && speed > 0) { positionY()[0] = GROUND_Y; velocityY()[0] = 0; }
    }
    peak = Math.max(peak, GROUND_Y - (positionY()[0] ?? GROUND_Y));
    if (frame === LAUNCH_FRAME) velocityY()[0] = -LAUNCH_SPEED;
    game.frame();
  }
  return peak;
}

test('"selfboost 500" with the cursor straight up pins the aim, and the rise stops at the height', () => {
  const printed = game.run('selfboost 500');
  assert.ok(said(printed, /Selfboost to 500: pinned, cursor 0\.0 degrees off up/), printed.join(' | '));
  assert.equal(isPinned('tarx'), true);
  assert.equal(isPinned('tary'), true);
  const peak = simulateRise(FRAMES_TO_SETTLE);
  assert.ok(Math.abs(peak - 500) <= HEIGHT_TOLERANCE, `rose ${peak}`);
  assert.equal(isPinned('tarx'), false, 'the game\'s own aim is back');
  assert.equal(isPinned('tary'), false);
});

test('the pinned aim is held selfboost_range from you, in the direction your cursor had', () => {
  game.run('selfboost_range 300');
  Object.assign(game.player, { tarx: 100 + 50, tary: GROUND_Y - 300 });
  game.run('selfboost 500');
  const offsetX = game.player.tarx - game.player.x;
  const offsetY = game.player.tary - game.player.y;
  assert.ok(Math.abs(Math.hypot(offsetX, offsetY) - 300) < 1e-6);
  assert.ok(offsetX > 0 && offsetY < 0, 'toward the cursor\'s side and up');
  game.run('selfboost stop');
  assert.equal(game.player.tarx, 150, 'stopping puts the game\'s aim back');
});

test('the keys follow the timing: swords and jump at once, X at 5, click at 3, then let go at 40, 40 and 50', () => {
  game.run('selfboost 500');
  assert.deepEqual(taps, ['0', '0'], 'key 0 pressed and released');
  assert.deepEqual(flags(), { up: true, ragdoll: false, mouse: false });
  game.frame(3);
  assert.deepEqual(flags(), { up: true, ragdoll: false, mouse: true });
  game.frame(2);
  assert.deepEqual(flags(), { up: true, ragdoll: true, mouse: true });
  game.frame(35);
  assert.deepEqual(flags(), { up: false, ragdoll: false, mouse: true });
  game.frame(10);
  assert.deepEqual(flags(), { up: false, ragdoll: false, mouse: false });
});

test('a cursor farther than selfboost_snap_up_degrees from up is the normal selfboost: no pin, no steering, no calm start', () => {
  Object.assign(game.player, { tarx: 100 + 300, tary: GROUND_Y - 100 });
  velocityY()[0] = -7;
  velocityX()[0] = 4;
  const printed = game.run('selfboost 500');
  assert.ok(said(printed, /Normal selfboost: cursor 71\.6 degrees off up, pinned only within 18/), printed.join(' | '));
  assert.equal(isPinned('tarx'), false);
  assert.equal(velocityY()[0], -7, 'speed untouched');
  assert.equal(velocityX()[0], 4);
  const peak = simulateRise(LAUNCH_FRAME + 60);
  assert.ok(peak > 0, 'it climbs as the game moves you, with no steering');
  assert.equal(game.player.tarx, 400, 'the game\'s aim is never touched');
});

test('selfboost_snap_up_degrees moves the line between the two', () => {
  Object.assign(game.player, { tarx: 100 + 300, tary: GROUND_Y - 100 });
  game.run('selfboost_snap_up_degrees 80');
  assert.ok(said(game.run('selfboost 500'), /pinned/));
  assert.equal(isPinned('tarx'), true);
});

test('selfboost_calm_start zeroes your speed at the trigger, and off leaves it', () => {
  velocityY()[0] = -9;
  velocityX()[0] = 6;
  game.run('selfboost 500');
  assert.equal(velocityY()[0], 0);
  assert.equal(velocityX()[0], 0);
  game.run('selfboost stop');
  game.run('selfboost_calm_start off');
  velocityY()[0] = -9;
  velocityX()[0] = 6;
  game.run('selfboost 500');
  assert.equal(velocityY()[0], -9);
  assert.equal(velocityX()[0], 6);
});

test('selfboost_max_correction limits how much one frame can multiply your upward speed', () => {
  game.run('selfboost_max_correction 2');
  game.run('selfboost 500');
  game.frame(LAUNCH_FRAME);
  velocityY()[0] = -1;
  game.frame(4);
  assert.ok(Math.abs((velocityY()[0] ?? 0)) <= 1 * 2 ** 3 + 1e-9, 'at most doubled per frame');
});

test('selfboost_give_up_frames stops the steering and gives the aim back when you never leave the ground', () => {
  game.run('selfboost_give_up_frames 20');
  game.run('selfboost 500');
  game.frame(60);
  assert.equal(isPinned('tarx'), false);
  assert.equal(isPinned('tary'), false);
});

test('while a boost runs, and 90 frames after, the time step is held at the exact value for the FPS setting', () => {
  game.run('selfboost 500');
  game.globals[game.names.stepDt] = 0.77;
  game.globals[game.names.playerDt] = 0.77;
  game.frame();
  assert.ok(Math.abs(game.globals[game.names.stepDt] - STEP) < CLOSE);
  assert.ok(Math.abs(game.globals[game.names.playerDt] - STEP) < CLOSE);
  game.frame(60);
  game.globals[game.names.stepDt] = 0.77;
  game.frame();
  assert.ok(Math.abs(game.globals[game.names.stepDt] - STEP) < CLOSE, 'still held after the keys were let go');
  game.frame(120);
  game.globals[game.names.stepDt] = 0.77;
  game.frame();
  assert.equal(game.globals[game.names.stepDt], 0.77, 'the game\'s own step is back later');
});

test('"selfboost stop" lets go of every key and the aim', () => {
  game.run('selfboost 500');
  game.frame(6);
  assert.deepEqual(flags(), { up: true, ragdoll: true, mouse: true });
  assert.ok(said(game.run('selfboost stop'), /selfboost stopped/));
  assert.deepEqual(flags(), { up: false, ragdoll: false, mouse: false });
  assert.equal(isPinned('tarx'), false);
});

test('a key you were already holding when the boost started stays held when it lets go', () => {
  game.globals[game.names.keyUp] = true;
  game.globals[game.names.mouseHeld] = true;
  game.run('selfboost 500');
  game.frame(60);
  assert.equal(game.globals[game.names.keyUp], true);
  assert.equal(game.globals[game.names.mouseHeld], true);
  assert.equal(game.globals[game.names.ragdollKey], false);
});

test('dying lets go of everything', () => {
  game.run('selfboost 500');
  game.frame(6);
  game.player[game.names.dead] = true;
  game.frame();
  assert.deepEqual(flags(), { up: false, ragdoll: false, mouse: false });
  assert.equal(isPinned('tarx'), false);
});

test('a second selfboost while one runs says so, and does not stack', () => {
  game.run('selfboost 500');
  assert.ok(said(game.run('selfboost 500'), /already running/));
});

test('without a height it uses 550; a bad height, an extra word and a missing level are errors', () => {
  assert.ok(said(game.run('selfboost'), /Selfboost to 550/));
  game.run('selfboost stop');
  assert.match(errorsOf(game.run('selfboost tall'))[0] ?? '', /the height is a number from 1 to 5000/);
  assert.match(errorsOf(game.run('selfboost 0'))[0] ?? '', /the height is a number from 1 to 5000/);
  assert.match(errorsOf(game.run('selfboost 500 600'))[0] ?? '', /usage: selfboost/);
  game.G.stage.currentFrameLabel = 'menu';
  assert.ok(errorsOf(game.run('selfboost 500')).length > 0);
});

test('in an approved match the held aim stays within 1000 of you', () => {
  game.run('selfboost_range 2000');
  game.setMP(true);
  game.globals[game.names.net].match_details = { approved: 1, ranked: false };
  const printed = game.run('selfboost 500');
  assert.ok(printed.some((line) => /Approved match: the aim stays within 1000/.test(line)), printed.join(' | '));
  const offset = Math.hypot(game.player.tarx - game.player.x, game.player.tary - game.player.y);
  assert.ok(Math.abs(offset - 1000) < 1e-6);
  game.run('selfboost stop');
  game.globals[game.names.net].match_details = null;
});

test('"selfboost" will not start while another command, such as "fly sweep", holds your aim', () => {
  game.run('fps 60 high');
  game.run('fly sweep --on');
  game.frame(3);
  assert.match(errorsOf(game.run('selfboost 500'))[0] ?? '', /something else already holds your aim/);
  game.run('fly sweep --off');
});

test('"help selfboost" names the height, stop and every setting', () => {
  const help = game.run('help selfboost').join('\n');
  assert.match(help, /selfboost \[height \| stop\]/);
  assert.match(help, /selfboost_snap_up_degrees/);
  assert.match(help, /selfboost_range/);
  assert.match(help, /selfboost_max_correction/);
  assert.match(help, /selfboost_calm_start/);
  assert.match(help, /selfboost_give_up_frames/);
});

test('the settings exist and default to the hook\'s values: 18 degrees, range 400, correction 5, calm start on, give up after 150 frames', () => {
  const keys = ['selfboost_snap_up_degrees', 'selfboost_range', 'selfboost_max_correction', 'selfboost_calm_start', 'selfboost_give_up_frames'];
  for (const key of keys) assert.ok(said(game.run(`get ${key}`), new RegExp(`${key} = default`)), key);
  game.run('selfboost 500');
  const offset = Math.hypot(game.player.tarx - game.player.x, game.player.tary - game.player.y);
  assert.ok(Math.abs(offset - 400) < 1e-6, 'range 400');
  assert.equal(velocityY()[0], 0, 'calm start');
  game.frame(4);
  velocityY()[0] = -1;
  game.frame(1);
  assert.ok(Math.abs(velocityY()[0] ?? 0) <= 5 + 1e-9, 'correction up to 5');
  assert.ok(said(game.run('selfboost_snap_up_degrees 5'), /selfboost_snap_up_degrees = 5/));
  assert.ok(said(game.run('selfboost_snap_up_degrees 500'), /(max|180|between|at most)/i));
});
