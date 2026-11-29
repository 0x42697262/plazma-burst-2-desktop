import { test } from 'node:test';
import assert from 'node:assert/strict';
import { healGunOf, isLow } from './defib.ts';
import type { ArmedGun } from './plan.ts';

const gun = (slot: number, kind: number, extra: Partial<ArmedGun> = {}): ArmedGun => ({
  index: slot, slot, model: `gun_${slot}_${kind}`, ready: true, remaining: 0, reloadTicks: 10, power: 1, kind, ...extra,
});

test('the area defibrillator heals; the medic pistol only when pellets are allowed; grenade launchers in slot 6 never', () => {
  const area = gun(6, 7);
  const pellet = gun(6, 0);
  const launcher = gun(6, 4);
  assert.equal(healGunOf([gun(2, 0), area], false), area);
  assert.equal(healGunOf([gun(2, 0), pellet], false), null);
  assert.equal(healGunOf([gun(2, 0), pellet], true), pellet);
  assert.equal(healGunOf([launcher], true), null);
  assert.equal(healGunOf([pellet, area], true), area, 'the area one first');
});

test('low is under the threshold share of the maximum, while alive', () => {
  assert.equal(isLow(30, 100, 40), true);
  assert.equal(isLow(40, 100, 40), false);
  assert.equal(isLow(60, 200, 40), true);
  assert.equal(isLow(0, 100, 40), false, 'dead');
  assert.equal(isLow(30, 0, 40), false, 'no maximum');
});
