import { test } from 'node:test';
import assert from 'node:assert/strict';
import { handSkip, NO_HAND_LIMITS, type HandRules } from './hand.ts';
import type { ArmedGun } from './plan.ts';

const gun = (slot: number, extra: Partial<ArmedGun> = {}): ArmedGun => ({
  index: slot, slot, model: `gun_${slot}`, bullet: 1, ready: true, remaining: 0, held: 0, handTicks: 0, reloadTicks: 10, power: 1, kind: 0, ...extra,
});
const rifle = gun(2, { reloadTicks: 10, power: 1.6 });
const sniper = gun(4, { reloadTicks: 58, handTicks: 38, held: 38, ready: false, power: 5 });
const rocket = gun(5, { reloadTicks: 28, handTicks: 7, held: 7, ready: false, power: 2.5 });
const rules = (extra: Partial<HandRules> = {}): HandRules => ({ ...NO_HAND_LIMITS, worth: 1, ...extra });

test('worth: a gun that needs time in hand is skipped when the others would do more damage in that time', () => {
  const skipped = handSkip(sniper, [rifle, sniper], rules());
  assert.equal(skipped?.why, 'worth');
  assert.ok(skipped && Math.abs(skipped.loss - 1.08) < 0.01, String(skipped?.loss));
  assert.equal(handSkip(rocket, [rifle, rocket], rules()), null, '2.5 against 1.12');
  assert.equal(handSkip(sniper, [rifle, sniper], rules({ worth: 0.5 })), null, 'half the break-even');
  assert.equal(handSkip(rocket, [rifle, rocket], rules({ worth: 2.5 }))?.why, 'worth', 'it must be 2.5 times the 1.12');
  assert.equal(handSkip(sniper, [sniper], rules()), null, 'nothing else to fire');
});

test('a ready gun, a gun that needs no time in hand, and worth 0 are never skipped', () => {
  assert.equal(handSkip({ ...sniper, ready: true, held: 0 }, [rifle, sniper], rules()), null);
  assert.equal(handSkip(rifle, [rifle, sniper], rules()), null);
  assert.equal(handSkip(sniper, [rifle, sniper], rules({ worth: 0 })), null);
});

test('max and share skip by time alone', () => {
  assert.equal(handSkip(sniper, [rifle, sniper], rules({ worth: 0, maxTicks: 30 }))?.why, 'max');
  assert.equal(handSkip(rocket, [rifle, rocket], rules({ worth: 0, maxTicks: 30 })), null);
  assert.equal(handSkip(sniper, [rifle, sniper], rules({ worth: 0, share: 0.5 }))?.why, 'share', '38 of 58');
  assert.equal(handSkip(rocket, [rifle, rocket], rules({ worth: 0, share: 0.5 })), null, '7 of 28');
});
