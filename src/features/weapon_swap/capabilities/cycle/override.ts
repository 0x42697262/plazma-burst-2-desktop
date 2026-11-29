import type { FrameOverride, OverrideContext } from '#console/feature-types.ts';
import { CAPABILITY } from '#shared/features/keys.ts';
import { GAME_FIELDS } from '#console/kernel/game/fields.ts';
import { DRAW_TICKS } from '../../constants.ts';
import { OVERRIDE_NAME, OWNER } from '../../keys.ts';
import { currentGun, isFireHeld } from '../../adapters/game-weapons.ts';
import { nextSlot } from '../../domain/plan.ts';
import { claim, currentSlot, holdFireFor, letFireGo, ownedByOther, release, switchTo } from '../../services/control.ts';
import { cycle } from './state.ts';
import { handRules, orderSetting, swappedGuns } from './guns.ts';

export function stopCycle(): void {
  cycle.active = false;
  release(OWNER.cycle);
}

function startFirst(): boolean {
  if (cycle.startDone || cycle.start === null) return false;
  const guns = swappedGuns([cycle.start]);
  const [first] = guns;
  if (!first) {
    cycle.startDone = true;
    return false;
  }
  if (currentGun() === first.index && !first.ready) {
    cycle.startDone = true;
    return false;
  }
  switchTo(first.slot);
  return true;
}

function apply({ character, running }: OverrideContext): void {
  const isAlive = character[GAME_FIELDS.HP] > 0;
  if (!cycle.active || !running || !isAlive) {
    letFireGo(OWNER.cycle);
    return;
  }
  if (ownedByOther(OWNER.cycle) || !claim(OWNER.cycle)) return;
  if (cycle.holdsFire) holdFireFor(OWNER.cycle);
  if (!cycle.holdsFire && !isFireHeld()) return;
  if (startFirst()) return;
  const slot = nextSlot({ guns: swappedGuns(cycle.slots), current: currentGun(), order: orderSetting(), drawTicks: DRAW_TICKS, hand: handRules() });
  if (slot !== null && slot !== currentSlot()) switchTo(slot);
}

export const cycleOverride: FrameOverride = Object.freeze({ name: OVERRIDE_NAME.cycle, capability: CAPABILITY.weaponSwap.cycle, apply, cleanup: stopCycle });
