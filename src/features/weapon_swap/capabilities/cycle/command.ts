import { CAPABILITY } from '#shared/features/keys.ts';
import { print } from '#console/kernel/ui/log.ts';
import { COLOR } from '#console/kernel/core/keys.ts';
import { takeValueOptions } from '#console/kernel/core/args.ts';
import { MIN_SWAP_GUNS, MS_PER_TICK, NO_GUN, POWER_DECIMALS } from '../../constants.ts';
import { HAND_SKIP, ORDER, SLOT_JOIN, SLOT_LIST_SEPARATOR } from '../../keys.ts';
import { carriedGuns, gunName, me } from '../../adapters/game-weapons.ts';
import { ordered, parseSlots, type ArmedGun } from '../../domain/plan.ts';
import { COMMAND, RUN_OPTION } from './keys.ts';
import { cycle } from './state.ts';
import { handRules, orderSetting, slotsSetting, swappedGuns } from './guns.ts';
import { handSkip, handTicksOf, type HandSkip } from '../../domain/hand.ts';
import { stopCycle } from './override.ts';
import { TEXT } from './text.ts';


const msOf = (ticks: number): string => TEXT.milliseconds(Math.round(ticks * MS_PER_TICK));
const orderText = (): string => (orderSetting() === ORDER.damage ? TEXT.orderDamage : TEXT.orderReload);

function skipText(skipped: HandSkip): string {
  if (skipped.why === HAND_SKIP.max) return TEXT.skippedMax;
  if (skipped.why === HAND_SKIP.share) return TEXT.skippedShare;
  return TEXT.skippedWorth(skipped.loss.toFixed(POWER_DECIMALS));
}

function stateOf(gun: ArmedGun): string {
  if (gun.ready) return TEXT.ready;
  return gun.visit ? TEXT.holdIn(msOf(gun.remaining)) : TEXT.reloading(msOf(gun.remaining));
}

function plan(): void {
  if (!me()) throw new Error(TEXT.noLevel);
  const guns = ordered(swappedGuns(slotsSetting()), orderSetting());
  if (!guns.length) {
    print(TEXT.planNone, COLOR.notice);
    return;
  }
  print(TEXT.planTitle(guns.length), COLOR.title);
  const rules = handRules();
  for (const gun of guns) {
    const skipped = handSkip(gun, guns, rules);
    const holds = gun.checks > 0 ? TEXT.holds(gun.checks, msOf(handTicksOf(gun))) : '';
    print(TEXT.planRow(gun.slot, gunName(gun.model), msOf(gun.reloadTicks), stateOf(gun), gun.power.toFixed(POWER_DECIMALS)) + holds + (skipped ? skipText(skipped) : ''), skipped ? COLOR.muted : undefined);
  }
  if (guns.some((gun) => gun.checks > 0)) print(TEXT.handNote, COLOR.hint);
  const used = new Set(guns.map((gun) => gun.index));
  const leftOut = carriedGuns().filter((gun) => !used.has(gun.index)).map((gun) => String(gun.slot));
  if (leftOut.length) print(TEXT.planLeftOut(leftOut.join(SLOT_JOIN)), COLOR.muted);
}

function start(holdsFire: boolean, startSlot: number | null): void {
  if (!me()) throw new Error(TEXT.noLevel);
  const slots = slotsSetting();
  const guns = swappedGuns(slots);
  cycle.slots = slots;
  cycle.holdsFire = holdsFire;
  cycle.start = startSlot;
  cycle.startDone = startSlot === null;
  cycle.lastGun = NO_GUN;
  cycle.fired = false;
  cycle.active = true;
  print(TEXT.started(guns.length, orderText()), COLOR.ok);
  if (guns.length < MIN_SWAP_GUNS) print(TEXT.tooFew(guns.length), COLOR.warn);
  if (holdsFire) print(TEXT.startedFiring, COLOR.hint);
  if (startSlot !== null) print(guns.some((gun) => gun.slot === startSlot) ? TEXT.startsWith(startSlot) : TEXT.noStartGun(startSlot), COLOR.hint);
}

function stop(): void {
  stopCycle();
  print(TEXT.stopped, COLOR.ok);
}

function status(): void {
  const slots = slotsSetting();
  print(TEXT.status(cycle.active ? TEXT.on : TEXT.off, slots.length ? slots.join(SLOT_JOIN) : TEXT.allSlots, orderText()), COLOR.title);
}

function run(args: readonly string[]): void {
  const { options, values, rest } = takeValueOptions(args, [RUN_OPTION.on, RUN_OPTION.off, RUN_OPTION.toggle, RUN_OPTION.fire], { [RUN_OPTION.start]: 1 });
  const runs = [RUN_OPTION.on, RUN_OPTION.off, RUN_OPTION.toggle].filter((option) => options.has(option));
  if (rest.length === 1 && rest[0]?.toLowerCase() === COMMAND.plan && !options.size) {
    plan();
    return;
  }
  if (rest.length || runs.length > 1) throw new Error(TEXT.usageError);
  const [runOption] = runs;
  if (!runOption) {
    if (options.size) throw new Error(TEXT.usageError);
    status();
    return;
  }
  const shouldRun = runOption === RUN_OPTION.toggle ? !cycle.active : runOption === RUN_OPTION.on;
  if (!shouldRun) {
    stop();
    return;
  }
  const startWord = values.get(RUN_OPTION.start)?.[0];
  const [startSlot] = startWord === undefined ? [] : parseSlots(startWord.split(SLOT_LIST_SEPARATOR)[0] ?? startWord);
  start(options.has(RUN_OPTION.fire), startSlot ?? null);
}

export const gunswapCommand = Object.freeze({
  name: COMMAND.name,
  aliases: COMMAND.aliases,
  capability: CAPABILITY.weaponSwap.cycle,
  usage: TEXT.usage,
  desc: TEXT.desc,
  clientOnly: TEXT.clientOnly,
  holds: true,
  help: { about: TEXT.about, args: TEXT.args, examples: TEXT.examples },
  run,
});
