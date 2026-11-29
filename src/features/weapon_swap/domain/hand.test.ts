import { test } from 'node:test';
import assert from 'node:assert/strict';
import { handSkip, handTicksOf, NO_HAND_LIMITS, type HandRules } from './hand.ts';
import type { ArmedGun } from './plan.ts';

const gun = (slot: number, extra: Partial<ArmedGun> = {}): ArmedGun => ({
  index: slot, slot, model: `gun_${slot}`, bullet: 1, ready: true, remaining: 0, visit: false, checks: 0, reloadTicks: 10, power: 1, kind: 0, ...extra,
});
const rifle = gun(2, { reloadTicks: 3, power: 1.2 });
const sniper = gun(4, { reloadTicks: 58, checks: 3, visit: true, ready: false, power: 5 });
const rocket = gun(5, { reloadTicks: 28, checks: 1, visit: true, ready: false, power: 2.5 });
const rules = (extra: Partial<HandRules> = {}): HandRules => ({ ...NO_HAND_LIMITS, worth: 1, ...extra });

test('a gun with checkpoints costs a short hold at each: about 4.5 ticks of the others firing', () => {
  assert.equal(handTicksOf(sniper), 13.5);
  assert.equal(handTicksOf(rocket), 4.5);
  assert.equal(handTicksOf(rifle), 0);
});

test('worth: skipped when the others would do more damage during its holds than its shot', () => {
  const skipped = handSkip(sniper, [rifle, sniper], rules());
  assert.equal(skipped?.why, 'worth', '1.2 every 3 ticks for 13.5 ticks is 5.4, its shot 5');
  assert.ok(skipped && Math.abs(skipped.loss - 0.4) < 0.01, String(skipped?.loss));
  assert.equal(handSkip(rocket, [rifle, rocket], rules()), null, '1.8 against 2.5');
  assert.equal(handSkip(sniper, [rifle, sniper], rules({ worth: 0.9 })), null);
  assert.equal(handSkip(rocket, [rifle, rocket], rules({ worth: 1.5 }))?.why, 'worth', 'it must be 1.5 times the 1.8');
  assert.equal(handSkip(sniper, [sniper], rules()), null, 'nothing else to fire');
});

test('a ready gun, a gun with no checkpoints, and worth 0 are never skipped', () => {
  assert.equal(handSkip({ ...sniper, ready: true, visit: false }, [rifle, sniper], rules()), null);
  assert.equal(handSkip(rifle, [rifle, sniper], rules()), null);
  assert.equal(handSkip(sniper, [rifle, sniper], rules({ worth: 0 })), null);
});

test('max and share skip by the time its holds take', () => {
  assert.equal(handSkip(sniper, [rifle, sniper], rules({ worth: 0, maxTicks: 10 }))?.why, 'max');
  assert.equal(handSkip(rocket, [rifle, rocket], rules({ worth: 0, maxTicks: 10 })), null);
  assert.equal(handSkip(sniper, [rifle, sniper], rules({ worth: 0, share: 0.2 }))?.why, 'share', '13.5 of 58');
  assert.equal(handSkip(rocket, [rifle, rocket], rules({ worth: 0, share: 0.2 })), null, '4.5 of 28');
});
