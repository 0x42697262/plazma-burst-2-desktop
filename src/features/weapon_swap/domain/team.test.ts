import { test } from 'node:test';
import assert from 'node:assert/strict';
import { canFire, isTriggered, teammatesToHeal, type Mate } from './team.ts';

const mate = (extra: Partial<Mate> = {}): Mate => ({ index: 1, team: 1, x: 10, y: 0, hp: 20, down: true, dead: false, headless: false, ...extra });
const me = { index: 0, team: 1, x: 0, y: 0 };

test('a teammate in reach who is knocked down or dead is to heal; others are not', () => {
  assert.deepEqual(teammatesToHeal(me, [mate()]), [1]);
  assert.deepEqual(teammatesToHeal(me, [mate({ down: false, dead: true, hp: -5 })]), [1], 'dead: the defibrillator revives');
  assert.deepEqual(teammatesToHeal(me, [mate({ down: false })]), [], 'standing');
  assert.deepEqual(teammatesToHeal(me, [mate({ team: 2 })]), [], 'an enemy');
  assert.deepEqual(teammatesToHeal(me, [mate({ index: 0 })]), [], 'you');
  assert.deepEqual(teammatesToHeal(me, [mate({ x: 80 })]), [], 'too far to the side');
  assert.deepEqual(teammatesToHeal(me, [mate({ y: -60 }), mate({ index: 2, y: 40 })]), [1], 'above you reaches farther than below');
  assert.deepEqual(teammatesToHeal(me, [mate({ dead: true, headless: true, hp: -1000 })]), [], 'without a head nothing revives');
});

test('the trigger follows autodefib_when without asking whether the heal can work', () => {
  const body = { hp: 100, maxHp: 300, down: false, legsBroken: false, armsBroken: false };
  assert.equal(isTriggered(body, { when: 'both', atPercent: 40, broken: true }), true, '33%, standing');
  assert.equal(isTriggered(body, { when: 'critical', atPercent: 40, broken: true }), false);
  assert.equal(isTriggered({ ...body, down: true, hp: 290 }, { when: 'critical', atPercent: 40, broken: true }), true);
  assert.equal(isTriggered({ ...body, hp: 200 }, { when: 'low', atPercent: 40, broken: true }), false);
  assert.equal(isTriggered({ ...body, down: true, legsBroken: true }, { when: 'both', atPercent: 40, broken: false }), false, 'crawling left alone');
});

test('you can fire with health left and arms whole', () => {
  const body = { hp: 10, maxHp: 300, down: true, legsBroken: true, armsBroken: false };
  assert.equal(canFire(body), true);
  assert.equal(canFire({ ...body, armsBroken: true }), false);
  assert.equal(canFire({ ...body, hp: 0 }), false);
});
