import { test, before, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { bootConsole, type FakeGame } from '#console/testing/fake-game.fixture.ts';
import { errorsOf } from '#console/testing/console-output.fixture.ts';

let game: FakeGame;
before(async () => { game = await bootConsole({ namesVersion: 'erich5-test' }); });

type AimSample = { x: number; y: number; ragdoll: boolean; mouse: boolean };
let samples: AimSample[];
let original: () => number;

beforeEach(() => {
  game.run('fly off; fly_sweep_range 300; fly_sweep_throttle near; fly_sweep_aim plain; fly_sweep_shoot off');
  const { globals, names, player } = game;
  globals[names.fpsChoice] = 3;
  globals[names.lowPhysics] = false;
  globals[names.ragdollKey] = false;
  globals[names.mouseHeld] = false;
  globals[names.zoom] = 2;
  globals.game.x = 10;
  globals.game.y = 20;
  globals[names.aimPointerX] = 410;
  globals[names.aimPointerY] = 220;
  player.x = 100;
  player.y = 50;
  samples = [];
  original = () => {
    const aimX = (globals[names.aimPointerX] - globals.game.x) / globals[names.zoom];
    const aimY = (globals[names.aimPointerY] - globals.game.y) / globals[names.zoom];
    player[names.charAimX] = aimX;
    player[names.charAimY] = aimY;
    samples.push({ x: aimX, y: aimY, ragdoll: globals[names.ragdollKey], mouse: globals[names.mouseHeld] });
    return 17;
  };
  globals[names.updateCharacters] = original;
});

const step = (): number => game.globals[game.names.updateCharacters]();
const checkRealPointer = (): void => {
  const { globals, names } = game;
  assert.deepEqual([globals[names.aimPointerX], globals[names.aimPointerY]], [410, 220], 'render and camera see the real pointer');
  assert.deepEqual([globals.game.x, globals.game.y], [10, 20]);
};

test('Erich5 plain sweep alternates native aim values at each character step, without an accessor on either aim field', () => {
  const { globals, names, player } = game;
  game.run('fly sweep --on');
  game.frame();
  assert.notEqual(globals[names.updateCharacters], original, 'the next native character update is intercepted');
  assert.equal(step(), 17, 'native step return value kept');
  checkRealPointer();
  assert.equal(step(), 17, 'second logic step without a render event');
  checkRealPointer();
  assert.deepEqual(samples, [{ x: 400, y: 100, ragdoll: true, mouse: false }, { x: -200, y: 100, ragdoll: true, mouse: false }]);
  for (const field of [names.charAimX, names.charAimY]) {
    const descriptor = Object.getOwnPropertyDescriptor(player, field);
    assert.ok(descriptor && 'value' in descriptor && descriptor.writable);
  }
  game.run('fly sweep --off');
  assert.equal(globals[names.updateCharacters], original);
  assert.deepEqual([player[names.charAimX], player[names.charAimY]], [200, 100]);
  assert.equal(globals[names.ragdollKey], false);
  step();
  assert.deepEqual(samples.at(-1), { x: 200, y: 100, ragdoll: false, mouse: false });
});

test('Erich5 sword presses X and fire only through the ordinary native input; stopping and low physics release both', () => {
  const { globals, names } = game;
  game.run('fly sword --on');
  game.frame();
  step();
  assert.deepEqual(samples[0], { x: 400, y: 100, ragdoll: true, mouse: true });
  checkRealPointer();
  globals[names.lowPhysics] = true;
  step();
  assert.equal(globals[names.updateCharacters], original, 'low physics restores the native function');
  assert.deepEqual(samples.at(-1), { x: 200, y: 100, ragdoll: false, mouse: false });
  game.run('fly sword --off');
});

test('a bad native coordinate stops sweep instead of forwarding NaN or keeping synthetic keys held', () => {
  const { globals, names, player } = game;
  game.run('fly sword --on');
  game.frame();
  step();
  player.x = NaN;
  step();
  assert.equal(globals[names.updateCharacters], original);
  assert.deepEqual([globals[names.ragdollKey], globals[names.mouseHeld]], [false, false]);
  assert.deepEqual(samples.at(-1), { x: 200, y: 100, ragdoll: false, mouse: false });
  checkRealPointer();
  player.x = 100;
  game.frame();
  assert.equal(globals[names.updateCharacters], original, 'an invalid sweep cannot re-arm itself');
});

test('missing native mapping refuses Erich5 flight with a clear error', () => {
  const { globals, names } = game;
  const mapped = names.aimPointerX;
  delete names.aimPointerX;
  try {
    assert.match(errorsOf(game.run('fly sword --on')).join('\n'), /aimPointerX/);
    game.frame();
    assert.equal(globals[names.updateCharacters], original);
  } finally {
    names.aimPointerX = mapped;
  }
});

test('a native exception still restores both input globals', () => {
  const { globals, names } = game;
  globals[names.updateCharacters] = () => { throw new Error('native error'); };
  game.run('fly sweep --on');
  game.frame();
  assert.throws(step, /native error/);
  checkRealPointer();
  assert.deepEqual([globals[names.ragdollKey], globals[names.mouseHeld]], [false, false]);
  game.run('fly off');
});

test('directional sword mode keeps finite native input over many updates, then leaves the normal character fields intact', () => {
  const { globals, names, player } = game;
  globals[names.aimPointerY] = -120;
  game.run('fly_sweep_throttle edge; fly sword --directional --on');
  game.frame();
  for (let tick = 0; tick < 500; tick++) {
    step();
    assert.deepEqual([globals[names.aimPointerX], globals[names.aimPointerY]], [410, -120]);
  }
  assert.ok(samples.every((sample) => Number.isFinite(sample.x) && Number.isFinite(sample.y) && sample.mouse));
  game.run('fly sword --off');
  for (const field of [names.charAimX, names.charAimY]) {
    const descriptor = Object.getOwnPropertyDescriptor(player, field);
    assert.ok(descriptor && 'value' in descriptor);
  }
  assert.equal(globals[names.updateCharacters], original);
});
