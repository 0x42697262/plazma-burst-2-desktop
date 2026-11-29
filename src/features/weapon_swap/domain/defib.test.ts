import { test } from 'node:test';
import assert from 'node:assert/strict';
import { healBlocker, healGunOf, isHealGun, wantsHeal, type Body, type HealRules } from './defib.ts';
import type { ArmedGun } from './plan.ts';

const gun = (slot: number, kind: number, extra: Partial<ArmedGun> = {}): ArmedGun => ({
  index: slot, slot, model: `gun_${slot}_${kind}`, bullet: 1, ready: true, remaining: 0, visit: false, checks: 0, reloadTicks: 10, power: 1, kind, ...extra,
});
const body = (extra: Partial<Body> = {}): Body => ({ hp: 100, maxHp: 300, down: false, legsBroken: false, armsBroken: false, ...extra });
const rules = (extra: Partial<HealRules> = {}): HealRules => ({ when: 'both', atPercent: 40, broken: true, ...extra });

test('the heal guns are told by what they fire, in any slot: the area defibrillator, and the medic pistol only when pellets are allowed', () => {
  const area = gun(6, 7);
  const pellet = gun(6, 0, { bullet: 41 });
  assert.equal(healGunOf([gun(2, 0), area], false), area);
  assert.equal(healGunOf([gun(2, 0), pellet], false), null);
  assert.equal(healGunOf([gun(2, 0), pellet], true), pellet);
  assert.equal(healGunOf([gun(6, 4)], true), null);
  assert.equal(healGunOf([pellet, area], true), area, 'the area one first');
  const moved = gun(2, 7);
  assert.equal(healGunOf([gun(6, 0), moved], false), moved, 'a defibrillator in slot 2');
  assert.equal(healGunOf([gun(3, 0, { bullet: 41 })], true)?.slot, 3, 'a medic pistol in slot 3');
  assert.deepEqual([area, pellet, moved, gun(6, 0), gun(6, 4)].map(isHealGun), [true, true, true, false, false], 'a rifle or a grenade launcher in slot 6 is no heal gun');
});

test('critical: knocked down with health left heals, until half the maximum, where the defibrillator stops adding', () => {
  assert.equal(wantsHeal(body({ hp: 20, down: true }), rules({ when: 'critical' }), true), true);
  assert.equal(wantsHeal(body({ hp: 150, down: true }), rules({ when: 'critical' }), true), false, 'at half: one more shot adds nothing');
  assert.equal(wantsHeal(body({ hp: 20 }), rules({ when: 'critical' }), true), false, 'standing');
  assert.equal(wantsHeal(body({ hp: 0, down: true }), rules(), true), false, 'no health: the game blocks switching');
});

test('crawling with broken legs counts only with autodefib_broken; broken arms never, they cannot fire', () => {
  assert.equal(wantsHeal(body({ hp: 20, down: true, legsBroken: true }), rules(), true), true);
  assert.equal(wantsHeal(body({ hp: 20, down: true, legsBroken: true }), rules({ broken: false }), true), false);
  assert.equal(wantsHeal(body({ hp: 20, down: true, armsBroken: true }), rules(), true), false);
});

test('low: below the share, but standing only a heal that works standing (the pellet) counts', () => {
  assert.equal(wantsHeal(body({ hp: 100 }), rules({ when: 'low' }), false), true, '33% with the pellet');
  assert.equal(wantsHeal(body({ hp: 100 }), rules({ when: 'low' }), true), false, 'the area defibrillator does nothing standing');
  assert.equal(wantsHeal(body({ hp: 200 }), rules({ when: 'low' }), false), false, '67%');
  assert.equal(wantsHeal(body({ hp: 20, down: true }), rules({ when: 'low' }), true), true, 'down and low');
  assert.equal(wantsHeal(body({ hp: 100 }), rules({ when: 'critical' }), false), false);
  assert.equal(wantsHeal(body({ hp: 100 }), rules({ when: 'both' }), false), true);
  assert.equal(wantsHeal(body({ hp: 20, down: true }), rules({ when: 'both', atPercent: 1 }), true), true, 'both: critical alone is enough');
  assert.equal(wantsHeal(body({ hp: 160, down: true }), rules({ when: 'low', atPercent: 60 }), true), false, 'down above half: the area heal adds nothing');
});

test('healBlocker names what stops a heal, in the order it is checked', () => {
  const area = gun(6, 7);
  const down = body({ hp: 20, down: true });
  assert.equal(healBlocker(down, rules(), area), null);
  assert.equal(healBlocker(body({ hp: 0, down: true }), rules(), area), 'noHealth');
  assert.equal(healBlocker({ ...down, armsBroken: true }, rules(), area), 'armsBroken');
  assert.equal(healBlocker({ ...down, legsBroken: true }, rules({ broken: false }), area), 'crawlingOff');
  assert.equal(healBlocker(down, rules(), null), 'noGun');
  assert.equal(healBlocker(body({ hp: 20 }), rules(), area), 'standing');
  assert.equal(healBlocker(body({ hp: 200, down: true }), rules(), area), 'aboveHalf');
  assert.equal(healBlocker(down, rules(), { ...area, ready: false }), 'reloading');
  assert.equal(healBlocker(body({ hp: 200 }), rules({ when: 'low' }), gun(6, 0, { bullet: 41 })), 'notLow');
  assert.equal(healBlocker(body({ hp: 20 }), rules({ when: 'critical' }), gun(6, 0, { bullet: 41 })), 'notDown');
});
