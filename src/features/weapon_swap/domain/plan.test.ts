import { test } from 'node:test';
import assert from 'node:assert/strict';
import { nextSlot, ordered, parseSlots, type ArmedGun } from './plan.ts';

const gun = (slot: number, reloadTicks: number, extra: Partial<ArmedGun> = {}): ArmedGun => ({
  index: slot * 10, slot, model: `gun_${slot}`, bullet: 1, ready: true, remaining: 0, visit: false, checks: 0, reloadTicks, power: 1, kind: 0, ...extra,
});
const rifle = gun(2, 3);
const heavy = gun(9, 30, { power: 5 });

test('the order is the longest reload first, or the most power per shot', () => {
  assert.deepEqual(ordered([rifle, heavy, gun(3, 10)], 'reload').map((entry) => entry.slot), [9, 3, 2]);
  assert.deepEqual(ordered([gun(3, 10, { power: 9 }), heavy, rifle], 'damage').map((entry) => entry.slot), [3, 9, 2]);
});

test('the slow gun fires whenever it is ready; the fast one fills the gaps', () => {
  const plan = (guns: ArmedGun[], current: number, sinceSwitch = 9) => nextSlot({ guns, current, order: 'reload', drawTicks: 2.5, sinceSwitch });
  const rifleFired = { ...rifle, ready: false, remaining: 2 };
  assert.equal(plan([rifleFired, heavy], rifle.index), 9, 'the rifle fired, the slow one is ready');
  const heavyReloading = { ...heavy, ready: false, remaining: 20 };
  assert.equal(plan([rifle, heavyReloading], heavy.index), 2, 'it fired: back to the rifle');
  assert.equal(plan([rifleFired, heavyReloading], rifle.index), 2, 'the rifle reloads sooner: stay');
  assert.equal(plan([rifleFired, { ...heavy, ready: false, remaining: 2 }], rifle.index), 9, 'the slow one is ready by the time the switch ends');
  assert.equal(plan([{ ...rifle, ready: false, remaining: 9 }, { ...heavy, ready: false, remaining: 4 }], rifle.index), 9, 'none soon: the one that fires first counting the switch');
  assert.equal(plan([], -1), null);
});

test('a ready gun just switched to is kept until it fires, however soon another is ready', () => {
  const plan = (guns: ArmedGun[], current: number, sinceSwitch: number) => nextSlot({ guns, current, order: 'reload', drawTicks: 2.5, sinceSwitch, firedSinceSwitch: false });
  assert.equal(plan([rifle, heavy], rifle.index, 1), 2, 'drawing the rifle: it fires first, though the slow gun is ready');
  assert.equal(plan([rifle, heavy], heavy.index, 1), 9);
  assert.equal(plan([rifle, heavy], rifle.index, 20), 9, 'ready but not firing for long: given up');
  const almost = { ...rifle, ready: false, remaining: 1 };
  assert.equal(nextSlot({ guns: [almost, heavy], current: rifle.index, order: 'reload', drawTicks: 2.5, sinceSwitch: 1, firedSinceSwitch: false }), 2, 'switched to for its next shot: kept until it fires');
  assert.equal(nextSlot({ guns: [almost, heavy], current: rifle.index, order: 'reload', drawTicks: 2.5, sinceSwitch: 1, firedSinceSwitch: true }), 9, 'it has fired: free to switch');
});

test('a checkpoint due before a switched-to gun could fire is held first, so the switch is not wasted', () => {
  const rifleFired = { ...rifle, ready: false, remaining: 1 };
  const sniper = gun(4, 58, { ready: false, visit: true, checks: 3, remaining: 4 });
  assert.equal(nextSlot({ guns: [rifleFired, heavy, sniper], current: rifle.index, order: 'reload', drawTicks: 2.5, sinceSwitch: 9 }), 4, 'heavy is ready, but the checkpoint comes first');
  assert.equal(nextSlot({ guns: [rifleFired, heavy, { ...sniper, remaining: 9 }], current: rifle.index, order: 'reload', drawTicks: 2.5, sinceSwitch: 9 }), 9, 'the checkpoint is far: heavy');
});

test('a gun with checkpoints is held only around each checkpoint', () => {
  const plan = (guns: ArmedGun[], current: number, sinceSwitch = 9) => nextSlot({ guns, current, order: 'reload', drawTicks: 2.5, sinceSwitch });
  const rifleFired = { ...rifle, ready: false, remaining: 1 };
  const sniper = gun(4, 58, { ready: false, visit: true, checks: 3, remaining: 8 });
  assert.equal(plan([rifleFired, sniper], rifle.index), 2, 'its checkpoint is still far: the rifle');
  assert.equal(plan([rifle, { ...sniper, remaining: 1.5 }], rifle.index, 1), 4, 'a checkpoint is due: hold it, even before the rifle fires');
  assert.equal(plan([rifle, { ...sniper, remaining: 0.5 }], sniper.index), 4, 'still before the checkpoint: keep holding');
  assert.equal(plan([rifle, { ...sniper, remaining: 19 }], sniper.index), 2, 'passed: back to the rifle');
  assert.equal(plan([rifleFired, { ...sniper, visit: false, remaining: 1 }], rifle.index), 4, 'all passed: it is ready by the end of the switch');
});

test('a slot list is digits from 1 to 9, without repeats', () => {
  assert.deepEqual(parseSlots('2,9 3'), [2, 9, 3]);
  assert.deepEqual(parseSlots(''), []);
  assert.throws(() => parseSlots('2,0'), /0/);
  assert.throws(() => parseSlots('2,2'), /2/);
  assert.throws(() => parseSlots('x'), /x/);
});

test('a gun with checkpoints is left out while its holds would lose damage', () => {
  const fast = gun(2, 3, { power: 0.9, ready: false, remaining: 1 });
  const sniper = gun(4, 58, { power: 5, checks: 3, visit: true, ready: false, remaining: 1 });
  const plan = (worth: number) => nextSlot({ guns: [fast, sniper], current: fast.index, order: 'reload', drawTicks: 2.5, hand: { worth, maxTicks: 0, share: 1 } });
  assert.equal(plan(1), 4, 'its holds (3 of about 4.5 ticks) cost 4.05 of rifle fire, its shot is 5: worth it');
  assert.equal(plan(1.5), 2, 'needs 6.1: skipped');
  assert.equal(plan(0), 4, 'worth 0: always');
});
