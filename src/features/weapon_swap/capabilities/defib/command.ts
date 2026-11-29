import { CAPABILITY } from '#shared/features/keys.ts';
import { print } from '#console/kernel/ui/log.ts';
import { COLOR } from '#console/kernel/core/keys.ts';
import { takeValueOptions } from '#console/kernel/core/args.ts';
import { setKey } from '#console/kernel/commands/settings.ts';
import { carriedGuns, gunName, me } from '../../adapters/game-weapons.ts';
import { healGunOf } from '../../domain/defib.ts';
import { AREA_HEAL_KIND } from '../../constants.ts';
import { COMMAND, RUN_OPTION, SETTING } from './keys.ts';
import { defib } from './state.ts';
import { allowsPellet, blocker, healRules, stopDefib } from './override.ts';
import { settings } from '#console/kernel/state/store.ts';
import { HEAL_WHEN } from '../../keys.ts';
import { TEXT } from './text.ts';

function whenText(): string {
  const { when, atPercent } = healRules();
  if (when === HEAL_WHEN.critical) return TEXT.whenCritical;
  return when === HEAL_WHEN.low ? TEXT.whenLow(atPercent) : TEXT.whenBoth(atPercent);
}

function start(): void {
  defib.active = true;
  defib.heals = 0;
  defib.teamHeals = 0;
  defib.wasDown = false;
  defib.wasTriggered = false;
  defib.pending = false;
  defib.shotFor.clear();
  print(TEXT.started(whenText()), COLOR.ok);
  const gun = healGunOf(carriedGuns(), true);
  if (!gun) print(TEXT.noDefib, COLOR.hint);
  else if (gun.kind !== AREA_HEAL_KIND && !allowsPellet()) print(TEXT.pelletOnly, COLOR.warn);
  else if (gun.kind === AREA_HEAL_KIND && healRules().when === HEAL_WHEN.low) print(TEXT.lowStanding, COLOR.hint);
}

function stop(): void {
  const { heals, teamHeals } = defib;
  stopDefib();
  print(TEXT.stopped(heals, teamHeals), COLOR.ok);
}

function status(): void {
  const gun = healGunOf(carriedGuns(), allowsPellet());
  const broken = healRules().broken ? TEXT.included : TEXT.leftOut;
  print(TEXT.status(defib.active ? TEXT.on : TEXT.off, whenText(), broken, allowsPellet() ? TEXT.allowed : TEXT.notAllowed, gun ? gunName(gun.model) : TEXT.noGun), COLOR.title);
  print(TEXT.extras(settings.effective(SETTING.once) !== false ? TEXT.on : TEXT.off, settings.effective(SETTING.team) !== false ? TEXT.on : TEXT.off));
  if (!me()) return;
  const why = blocker();
  print(why === null ? TEXT.nowHealing : TEXT.now(TEXT.why[why]), why === null ? COLOR.ok : COLOR.hint);
}

function run(args: readonly string[]): void {
  const { options, values, rest } = takeValueOptions(args, [RUN_OPTION.on, RUN_OPTION.off, RUN_OPTION.toggle], { [RUN_OPTION.at]: 1, [RUN_OPTION.when]: 1 });
  const runs = [RUN_OPTION.on, RUN_OPTION.off, RUN_OPTION.toggle].filter((option) => options.has(option));
  if (rest.length || runs.length > 1) throw new Error(TEXT.usageError);
  const at = values.get(RUN_OPTION.at)?.[0];
  if (at !== undefined) setKey(SETTING.at, at);
  const when = values.get(RUN_OPTION.when)?.[0];
  if (when !== undefined) setKey(SETTING.when, when);
  const [runOption] = runs;
  if (!runOption) {
    status();
    return;
  }
  const shouldRun = runOption === RUN_OPTION.toggle ? !defib.active : runOption === RUN_OPTION.on;
  if (shouldRun) start();
  else stop();
}

export const autodefibCommand = Object.freeze({
  name: COMMAND.name,
  aliases: COMMAND.aliases,
  capability: CAPABILITY.weaponSwap.defib,
  usage: TEXT.usage,
  desc: TEXT.desc,
  clientOnly: TEXT.clientOnly,
  holds: true,
  help: { about: TEXT.about, args: TEXT.args, examples: TEXT.examples },
  run,
});
