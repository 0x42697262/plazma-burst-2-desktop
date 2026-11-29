import type { FrameOverride, OverrideContext } from '#console/feature-types.ts';
import { CAPABILITY } from '#shared/features/keys.ts';
import { settings } from '#console/kernel/state/store.ts';
import { GAME_FIELDS } from '#console/kernel/game/fields.ts';
import { HEAL_GIVE_UP_TICKS, NO_GUN, HOLSTER_SLOT } from '../../constants.ts';
import { OVERRIDE_NAME, OWNER } from '../../keys.ts';
import { carriedGuns, hpOf } from '../../adapters/game-weapons.ts';
import { healGunOf, isLow } from '../../domain/defib.ts';
import { claim, currentSlot, holdFireFor, release, switchTo } from '../../services/control.ts';
import { PHASE, SETTING } from './keys.ts';
import { defib } from './state.ts';

function finish(switchBack: boolean): void {
  if (defib.phase === PHASE.heal) {
    release(OWNER.defib);
    if (switchBack) switchTo(defib.backSlot === NO_GUN ? HOLSTER_SLOT : defib.backSlot);
  }
  defib.phase = PHASE.watch;
  defib.gunIndex = NO_GUN;
  defib.ticks = 0;
}

export function stopDefib(): void {
  finish(true);
  defib.active = false;
}

function startHeal(): void {
  const { hp, maxHp } = hpOf();
  if (!isLow(hp, maxHp, settings.effective(SETTING.at) as number)) return;
  const gun = healGunOf(carriedGuns(), settings.effective(SETTING.pellet) === true);
  if (!gun?.ready || !claim(OWNER.defib)) return;
  const back = currentSlot();
  defib.backSlot = back === gun.slot ? NO_GUN : back;
  defib.gunIndex = gun.index;
  defib.phase = PHASE.heal;
  defib.ticks = 0;
  switchTo(gun.slot);
  holdFireFor(OWNER.defib);
}

function keepHealing(tick: number): void {
  defib.ticks += tick;
  const gun = carriedGuns().find((entry) => entry.index === defib.gunIndex);
  if (!gun || defib.ticks > HEAL_GIVE_UP_TICKS) {
    finish(true);
    return;
  }
  if (!gun.ready) {
    defib.heals++;
    finish(true);
    return;
  }
  switchTo(gun.slot);
  holdFireFor(OWNER.defib);
}

function apply({ character, running, tick }: OverrideContext): void {
  const isAlive = character[GAME_FIELDS.HP] > 0;
  if (!defib.active || !running || !isAlive) {
    finish(false);
    return;
  }
  if (defib.phase === PHASE.heal) keepHealing(tick);
  else startHeal();
}

export const defibOverride: FrameOverride = Object.freeze({ name: OVERRIDE_NAME.defib, capability: CAPABILITY.weaponSwap.defib, apply, cleanup: stopDefib });
