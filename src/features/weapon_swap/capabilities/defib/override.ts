import type { FrameOverride, OverrideContext } from '#console/feature-types.ts';
import { CAPABILITY } from '#shared/features/keys.ts';
import { settings } from '#console/kernel/state/store.ts';
import { AREA_HEAL_KIND, HEAL_GIVE_UP_TICKS, HOLSTER_SLOT, NO_GUN } from '../../constants.ts';
import { HEAL_BLOCK, HEAL_WHEN, OVERRIDE_NAME, OWNER, type HealBlock, type HealWhen } from '../../keys.ts';
import { bodyOf, carriedGuns, currentGun, meAndMates } from '../../adapters/game-weapons.ts';
import { canFire, isTriggered, teammatesToHeal } from '../../domain/team.ts';
import { healBlocker, healGunOf, isHealGun, wantsHeal, type HealRules } from '../../domain/defib.ts';
import { print } from '#console/kernel/ui/log.ts';
import { COLOR } from '#console/kernel/core/keys.ts';
import { TEXT } from './text.ts';
import type { ArmedGun } from '../../domain/plan.ts';
import { claim, currentSlot, holdFireFor, letFireGo, release, switchTo } from '../../services/control.ts';
import { PHASE, SETTING } from './keys.ts';
import { defib } from './state.ts';

const WHENS: readonly string[] = Object.values(HEAL_WHEN);

export const healRules = (): HealRules => {
  const when = String(settings.effective(SETTING.when));
  return {
    when: WHENS.includes(when) ? when as HealWhen : HEAL_WHEN.both,
    atPercent: settings.effective(SETTING.at) as number,
    broken: settings.effective(SETTING.broken) !== false,
  };
};

export const allowsPellet = (): boolean => settings.effective(SETTING.pellet) === true;

function finish(switchBack: boolean): void {
  if (defib.phase === PHASE.heal) {
    release(OWNER.defib);
    if (switchBack) switchTo(defib.backSlot === NO_GUN ? HOLSTER_SLOT : defib.backSlot);
  }
  defib.phase = PHASE.watch;
  defib.gunIndex = NO_GUN;
  defib.ticks = 0;
  defib.fired = false;
}

export function stopDefib(): void {
  finish(true);
  defib.active = false;
}

function leaveLevel(): void {
  finish(false);
  defib.wasDown = false;
  defib.wasTriggered = false;
  defib.pending = false;
  defib.shotFor.clear();
}

const needsHeal = (gun: ArmedGun): boolean => wantsHeal(bodyOf(), healRules(), gun.kind === AREA_HEAL_KIND);

function rememberSlot(): void {
  const held = carriedGuns().find((gun) => gun.index === currentGun());
  if (held && !isHealGun(held)) defib.lastSlot = held.slot;
}

function startHeal(gun: ArmedGun, single: boolean): boolean {
  if (!gun.ready || !claim(OWNER.defib)) return false;
  defib.single = single;
  const back = currentSlot();
  defib.backSlot = back === NO_GUN || back === gun.slot ? defib.lastSlot : back;
  defib.gunIndex = gun.index;
  defib.phase = PHASE.heal;
  defib.ticks = 0;
  switchTo(gun.slot);
  holdFireFor(OWNER.defib);
  return true;
}

function keepHealing(tick: number): void {
  defib.ticks += tick;
  const gun = carriedGuns().find((entry) => entry.index === defib.gunIndex);
  if (!gun) {
    finish(true);
    return;
  }
  if (!gun.ready) {
    if (!defib.fired) defib.heals++;
    defib.fired = true;
    defib.ticks = 0;
    letFireGo(OWNER.defib);
    if (defib.single || gun.kind !== AREA_HEAL_KIND || !needsHeal(gun)) finish(true);
    return;
  }
  defib.fired = false;
  if ((!defib.single && !needsHeal(gun)) || defib.ticks > HEAL_GIVE_UP_TICKS) {
    finish(true);
    return;
  }
  switchTo(gun.slot);
  holdFireFor(OWNER.defib);
}

export const blocker = (): HealBlock | null => healBlocker(bodyOf(), healRules(), healGunOf(carriedGuns(), allowsPellet()));

function sayWhyWhenDown(): void {
  const isDown = bodyOf().down;
  if (isDown && !defib.wasDown) {
    const why = blocker();
    if (why !== null && why !== HEAL_BLOCK.reloading) print(TEXT.downNotHealing(TEXT.why[why]), COLOR.warn);
  }
  defib.wasDown = isDown;
}

function apply({ running, tick }: OverrideContext): void {
  if (!defib.active || !running) {
    finish(false);
    return;
  }
  sayWhyWhenDown();
  trackTrigger();
  if (bodyOf().hp <= 0) {
    finish(false);
    return;
  }
  if (defib.phase === PHASE.heal) {
    keepHealing(tick);
    return;
  }
  rememberSlot();
  watch();
}

function teammateDue(): number | null {
  if (settings.effective(SETTING.team) === false) return null;
  const seen = meAndMates();
  const due = seen ? teammatesToHeal(seen.me, seen.mates) : [];
  for (const index of [...defib.shotFor]) if (!due.includes(index)) defib.shotFor.delete(index);
  return due.find((index) => !defib.shotFor.has(index)) ?? null;
}

function watch(): void {
  const gun = healGunOf(carriedGuns(), allowsPellet());
  if (!gun?.ready || !canFire(bodyOf())) return;
  if (needsHeal(gun)) {
    if (startHeal(gun, false)) defib.pending = false;
    return;
  }
  if (defib.pending) {
    if (startHeal(gun, true)) defib.pending = false;
    return;
  }
  const mate = teammateDue();
  if (mate !== null && startHeal(gun, true)) {
    defib.shotFor.add(mate);
    defib.teamHeals++;
  }
}

function trackTrigger(): void {
  const triggered = isTriggered(bodyOf(), healRules());
  if (triggered && !defib.wasTriggered && settings.effective(SETTING.once) !== false) defib.pending = true;
  if (!triggered) defib.pending = false;
  defib.wasTriggered = triggered;
}

export const defibOverride: FrameOverride = Object.freeze({ name: OVERRIDE_NAME.defib, capability: CAPABILITY.weaponSwap.defib, apply, cleanup: leaveLevel });
