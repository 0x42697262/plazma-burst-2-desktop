import type { FrameOverride, OverrideContext } from '#console/feature-types.ts';
import { CAPABILITY } from '#shared/features/keys.ts';
import { OVERRIDE_NAME } from '../../keys.ts';
import { boostFrame, isBoosting, stopBoost } from './boost.ts';

function apply({ character, running }: OverrideContext): void {
  if (!running) {
    if (isBoosting()) stopBoost();
    return;
  }
  boostFrame(character);
}

export const selfboostOverride: FrameOverride = Object.freeze({ name: OVERRIDE_NAME.selfboost, capability: CAPABILITY.movement.selfboost, apply, cleanup: stopBoost });
