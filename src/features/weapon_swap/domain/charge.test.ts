import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chargeOf } from './charge.ts';

const HELD_CHECK = (back: number) => `if(MovieClip(root)!=null)
if(MovieClip(root).currentLabel=="gaming")
if(this.picken_by==-1||MovieClip(root).$0x[this.picken_by]["curwea"]!=this.$id)
{
this.gotoAndPlay(${back});
this.$p=${back};
}`;

test('a gun whose reload stops while holstered is told by the frame that sends it back, the first one counting', () => {
  assert.deepEqual(chargeOf({ 1: 'function setup(){}', 15: HELD_CHECK(10), 34: HELD_CHECK(10), 54: HELD_CHECK(10) }), { check: 15, start: 10 });
  assert.deepEqual(chargeOf({ 27: HELD_CHECK(25), 17: HELD_CHECK(15), 23: HELD_CHECK(21) }), { check: 17, start: 15 });
  const asLoaded = 'if(this.picken_by==-1||MovieClip(root).$0x[this.picken_by][$wordVar]!=this.$id)\n{\nthis.gotoAndPlay(23);\nthis.$p=23;\n}';
  assert.deepEqual(chargeOf({ 25: asLoaded }), { check: 25, start: 23 }, 'as the game holds it, with its words in variables');
  assert.equal(chargeOf({ 1: 'function setup(){}', 6: 'this.x=0.8' }), null);
  assert.equal(chargeOf(null), null);
});
