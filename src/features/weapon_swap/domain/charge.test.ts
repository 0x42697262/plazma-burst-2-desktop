import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chargesOf, nextCharge } from './charge.ts';

const HELD_CHECK = (back: number) => `if(MovieClip(root)!=null)
if(MovieClip(root).currentLabel=="gaming")
if(this.picken_by==-1||MovieClip(root).$0x[this.picken_by]["curwea"]!=this.$id)
{
this.gotoAndPlay(${back});
this.$p=${back};
}`;

test('every frame that sends the reload back when the gun is not held is a checkpoint, in frame order', () => {
  assert.deepEqual(chargesOf({ 1: 'function setup(){}', 54: HELD_CHECK(10), 15: HELD_CHECK(10), 34: HELD_CHECK(10) }), [
    { check: 15, start: 10 }, { check: 34, start: 10 }, { check: 54, start: 10 },
  ]);
  const asLoaded = 'if(this.picken_by==-1||MovieClip(root).$0x[this.picken_by][$wordVar]!=this.$id)\n{\nthis.gotoAndPlay(23);\nthis.$p=23;\n}';
  assert.deepEqual(chargesOf({ 25: asLoaded }), [{ check: 25, start: 23 }], 'as the game holds it, with its words in variables');
  assert.deepEqual(chargesOf({ 1: 'function setup(){}', 6: 'this.x=0.8' }), []);
  assert.deepEqual(chargesOf(null), []);
});

test('the next checkpoint is the first one past the frame the reload is on', () => {
  const checks = chargesOf({ 15: HELD_CHECK(10), 34: HELD_CHECK(10), 54: HELD_CHECK(10) });
  assert.equal(nextCharge(checks, 12.4)?.check, 15);
  assert.equal(nextCharge(checks, 15.2)?.check, 34, 'passed held: on to the next');
  assert.equal(nextCharge(checks, 55), null, 'all passed: only the rest of the reload');
});
