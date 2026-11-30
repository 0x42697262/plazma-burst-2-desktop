import { test } from 'node:test';
import assert from 'node:assert/strict';
import { degreesOffUp, isFixedHeight, nominalStep, speedForRemaining, startSteering, steer } from './capabilities/selfboost/steering.ts';

const SETTINGS = { height: 500, maxCorrection: 5, giveUpFrames: 150 };
const CLOSE = 1e-9;

test('degreesOffUp is 0 straight up, 90 to the side and 180 straight down', () => {
  assert.equal(degreesOffUp(0, -100), 0);
  assert.equal(degreesOffUp(100, 0), 90);
  assert.equal(degreesOffUp(-100, 0), 90);
  assert.equal(degreesOffUp(0, 100), 180);
});

test('the height is fixed within the snap angle of straight up, and for a cursor on you', () => {
  assert.equal(isFixedHeight(10, -100, 18), true);
  assert.equal(isFixedHeight(100, -100, 18), false);
  assert.equal(isFixedHeight(0, 0, 18), true);
  assert.equal(isFixedHeight(100, -100, 45), true);
});

test('the nominal step is the tick length times the frame base, by FPS setting', () => {
  assert.ok(Math.abs((nominalStep(3, 30) ?? 0) - 0.5) < CLOSE);
  assert.ok(Math.abs((nominalStep(2, 30) ?? 0) - 1) < CLOSE);
  assert.ok(Math.abs((nominalStep(1, 30) ?? 0) - 1.5) < CLOSE);
  assert.equal(nominalStep(3, undefined), null);
});

test('the speed that gravity stops exactly at the top, none once the height is reached', () => {
  assert.ok(Math.abs(speedForRemaining(0.25, 100, 0.5) - Math.sqrt(100)) < CLOSE);
  assert.equal(speedForRemaining(0.25, 0, 0.5), 0);
  assert.equal(speedForRemaining(0.25, -5, 0.5), 0);
});

test('it waits until its start frame', () => {
  const steering = startSteering(10, 500, 0.5, 0.5);
  const outcome = steer(steering, SETTINGS, { frame: 9, up: 20, rise: 0, step: 0.5 });
  assert.equal(outcome.scale, null);
  assert.equal(outcome.finished, null);
  assert.equal(outcome.steering.launched, false);
});

test('once launched it scales your upward speed to the speed that stops at the height, at most maxCorrection', () => {
  const steering = startSteering(0, 500, 0.5, 0.5);
  const slow = steer(steering, SETTINGS, { frame: 1, up: 1, rise: 0, step: 0.5 });
  assert.equal(slow.scale, 5, 'a slow rise is boosted by no more than maxCorrection');
  assert.equal(slow.steering.launched, true);
  const fast = steer(steering, SETTINGS, { frame: 1, up: 100, rise: 0, step: 0.5 });
  assert.ok(Math.abs((fast.scale ?? 0) - Math.sqrt(500) / 100) < CLOSE, 'a fast rise is slowed to the needed speed');
  const done = steer(steering, SETTINGS, { frame: 1, up: 10, rise: 500, step: 0.5 });
  assert.equal(done.scale, 0, 'at the height the speed is cut');
});

test('it learns the deceleration from how much the game slowed you since it last set the speed', () => {
  const launched = steer(startSteering(0, 500, 0.5, 0.5), SETTINGS, { frame: 1, up: 20, rise: 0, step: 0.5 }).steering;
  const next = steer(launched, SETTINGS, { frame: 2, up: (launched.lastSet ?? 0) - 1, rise: 5, step: 0.5 });
  assert.ok(Math.abs(next.steering.deceleration - (0.25 * 0.6 + 1 * 0.4)) < CLOSE);
});

test('it finishes at the top, and gives up when you never leave the ground', () => {
  const launched = steer(startSteering(0, 500, 0.5, 0.5), SETTINGS, { frame: 1, up: 20, rise: 0, step: 0.5 }).steering;
  assert.equal(steer(launched, SETTINGS, { frame: 40, up: 0, rise: 480, step: 0.5 }).finished, 'top');
  const waiting = startSteering(0, 500, 0.5, 0.5);
  assert.equal(steer(waiting, SETTINGS, { frame: 150, up: 0, rise: 0, step: 0.5 }).finished, null);
  assert.equal(steer(waiting, SETTINGS, { frame: 151, up: 0, rise: 0, step: 0.5 }).finished, 'never');
});
