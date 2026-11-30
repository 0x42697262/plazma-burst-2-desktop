import { CAPABILITY } from '#shared/features/keys.ts';
import { print } from '#console/kernel/ui/log.ts';
import { COLOR } from '#console/kernel/core/keys.ts';
import { isDown, player, requireLevel } from '#console/kernel/game/level.ts';
import type { MovingCharacter } from '#console/kernel/game/types.ts';
import { settings } from '#console/kernel/state/store.ts';
import { protectionHint } from '#console/kernel/ports/protection.ts';
import { SELFBOOST_COMMAND, SETTING } from '../../keys.ts';
import { isAimHeldByAnother } from './aim.ts';
import { DECIMALS, DEFAULT_HEIGHT, MAX_HEIGHT, MIN_HEIGHT } from './constants.ts';
import { startBoost, stopBoost } from './boost.ts';
import { TEXT } from './text.ts';

function heightOf(word: string | undefined): number {
  if (word === undefined) return DEFAULT_HEIGHT;
  const height = Number(word);
  if (word.trim() === '' || !Number.isFinite(height) || height < MIN_HEIGHT || height > MAX_HEIGHT) throw new Error(TEXT.heightError(MIN_HEIGHT, MAX_HEIGHT));
  return height;
}

function run(args: readonly string[]): void {
  const [first, ...extra] = args;
  if (extra.length) throw new Error(TEXT.usageError);
  if (first?.toLowerCase() === SELFBOOST_COMMAND.stop) {
    stopBoost();
    print(TEXT.stopped, COLOR.ok);
    return;
  }
  const height = heightOf(first);
  requireLevel();
  const character = player() as MovingCharacter;
  if (isDown(character)) throw new Error(TEXT.down);
  if (isAimHeldByAnother(character)) throw new Error(TEXT.aimHeld);
  const started = startBoost(character, height);
  if (started.kind === 'busy') {
    print(TEXT.busy, COLOR.warn);
    return;
  }
  const degrees = started.degrees.toFixed(DECIMALS);
  if (started.isFixedHeight) print(TEXT.fixed(height, degrees), COLOR.ok);
  else print(TEXT.normal(degrees, settings.effective(SETTING.selfboostSnapUpDegrees) as number), COLOR.ok);
  if (started.isFixedHeight && started.isRangeHeldBack) print(TEXT.heldBack(started.range, protectionHint()), COLOR.warn);
}

export const selfboostCommand = Object.freeze({
  name: SELFBOOST_COMMAND.name,
  capability: CAPABILITY.movement.selfboost,
  usage: TEXT.usage,
  desc: TEXT.description,
  clientOnly: TEXT.clientOnly,
  help: { about: TEXT.about, args: TEXT.args, examples: TEXT.examples, see: TEXT.see },
  run,
});
