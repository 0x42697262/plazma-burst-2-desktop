import { test } from 'node:test';
import assert from 'node:assert/strict';
import { nextSlot, ordered, parseSlots, type ArmedGun } from './plan.ts';

const gun = (slot: number, reloadTicks: number, extra: Partial<ArmedGun> = {}): ArmedGun => ({
  index: slot * 10, slot, model: `gun_${slot}`, bullet: 1, ready: true, remaining: 0, held: 0, handTicks: 0, reloadTicks, power: 1, kind: 0, ...extra,
});
const rifle = gun(2, 3);
const heavy = gun(9, 30, { power: 5 });

test('the order is the longest reload first, or the most power per shot', () => {
  assert.deepEqual(ordered([rifle, heavy, gun(3, 10)], 'reload').map((entry) => entry.slot), [9, 3, 2]);
  assert.deepEqual(ordered([gun(3, 10, { power: 9 }), heavy, rifle], 'damage').map((entry) => entry.slot), [3, 9, 2]);
});

test('the slow gun fires whenever it is ready; the fast one fills the gaps', () => {
  const plan = (guns: ArmedGun[], current: number) => nextSlot({ guns, current, order: 'reload', drawTicks: 2.5 });
  assert.equal(plan([rifle, heavy], rifle.index), 9, 'both ready: the slow one first');
  const heavyReloading = { ...heavy, ready: false, remaining: 20 };
  assert.equal(plan([rifle, heavyReloading], heavy.index), 2, 'it fired: back to the rifle');
  assert.equal(plan([{ ...rifle, ready: false, remaining: 2 }, heavyReloading], rifle.index), 2, 'the rifle reloads sooner: stay');
  assert.equal(plan([{ ...rifle, ready: false, remaining: 2 }, { ...heavy, ready: false, remaining: 2 }], rifle.index), 9, 'the slow one is ready by the time the switch ends');
  assert.equal(plan([{ ...rifle, ready: false, remaining: 1 }, { ...heavy, ready: false, remaining: 9 }], rifle.index), 2);
  assert.equal(plan([{ ...rifle, ready: false, remaining: 9 }, { ...heavy, ready: false, remaining: 4 }], rifle.index), 9, 'none soon: the one that fires first counting the switch');
  assert.equal(plan([], -1), null);
});

test('a gun that reloads only in hand is switched to once its holstered part is done, and kept until it fires', () => {
  const plan = (guns: ArmedGun[], current: number) => nextSlot({ guns, current, order: 'reload', drawTicks: 2.5 });
  const sniper = gun(9, 60, { handTicks: 40 });
  const charging = { ...sniper, ready: false, remaining: 5, held: 40 };
  assert.equal(plan([rifle, charging], rifle.index), 2, 'its holstered part is still running: the rifle');
  const primed = { ...sniper, ready: false, remaining: 0, held: 40 };
  assert.equal(plan([rifle, primed], rifle.index), 9, 'primed: switch to it, though it needs 40 ticks in hand');
  assert.equal(plan([rifle, { ...primed, held: 20 }], sniper.index), 9, 'charging in hand: stay, leaving would send it back');
  assert.equal(plan([rifle, { ...sniper, ready: false, remaining: 30, held: 40 }], sniper.index), 2, 'it fired: back to the rifle while it reloads holstered');
  assert.equal(plan([{ ...rifle, ready: false, remaining: 9 }, { ...sniper, ready: false, remaining: 30, held: 40 }], rifle.index), 2, 'none soon: the rifle fires first');
});

test('a slot list is digits from 1 to 9, without repeats', () => {
  assert.deepEqual(parseSlots('2,9 3'), [2, 9, 3]);
  assert.deepEqual(parseSlots(''), []);
  assert.throws(() => parseSlots('2,0'), /0/);
  assert.throws(() => parseSlots('2,2'), /2/);
  assert.throws(() => parseSlots('x'), /x/);
});

test('a gun that needs time in hand is left out while it would lose damage', () => {
  const fast = gun(2, 10, { power: 1.6 });
  const sniper = gun(4, 58, { power: 5, handTicks: 38, held: 38, ready: false, remaining: 0 });
  const plan = (worth: number) => nextSlot({ guns: [fast, sniper], current: fast.index, order: 'reload', drawTicks: 2.5, hand: { worth, maxTicks: 0, share: 1 } });
  assert.equal(plan(1), 2, 'loses about 1.1 a shot: the rifle');
  assert.equal(plan(0), 4, 'worth 0: always');
});
