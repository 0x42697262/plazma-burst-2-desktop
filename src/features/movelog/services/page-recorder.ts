import { binds, settings } from '#console/kernel/state/store.ts';
import { SCHEMA } from '#console/kernel/state/schema.ts';
import { isCapabilityOn, isFeatureOn } from '#console/flags.ts';
import { CAPABILITIES, CATALOG } from '#shared/features/catalog.ts';
import { CAPABILITY, FEATURE } from '#shared/features/keys.ts';
import { BIND_MODE, SETTING, bindKeyOf } from '../keys.ts';
import { mapListOf } from '../domain/scope.ts';
import { stockOf } from '../domain/stock.ts';
import { gameView } from '../adapters/game.ts';
import { onPageHide, wrapperChunkSink } from '../adapters/wrapper-client.ts';
import { replayTapIn } from '../adapters/replay-tap.ts';
import { gamePointer, startStateOf } from '../adapters/start-state.ts';
import { createRecorder } from './recorder.ts';

type SettingsStore = { effective(key: string): unknown; snapshot(): Record<string, unknown> };

const store = settings as unknown as SettingsStore;

export const pageReplayTap = () => (isCapabilityOn(CAPABILITY.movelog.replay) ? replayTapIn(Math) : null);

const settingOwners = (): Record<string, string> => Object.fromEntries(Object.entries(SCHEMA).map(([key, spec]) => [key, spec.capability ?? spec.feature]));

function bindModeOf(key: string): string {
  if (binds.isHeld(key)) return BIND_MODE.hold;
  if (binds.isPass(key)) return BIND_MODE.pass;
  return binds.isToggle(key) ? BIND_MODE.toggle : '';
}

const bindList = (): Record<string, string> => Object.fromEntries(binds.keys().map((key) => [bindKeyOf(key, bindModeOf(key)), binds.get(key) ?? '']));

export const recorder = createRecorder({
  game: gameView,
  sink: wrapperChunkSink,
  settings: { auto: () => store.effective(SETTING.auto) === true, maps: () => mapListOf(store.effective(SETTING.maps)) },
  now: () => Date.now(),
  onPageHide,
  replay: {
    tap: pageReplayTap,
    stock: () => stockOf({
      hooks: isFeatureOn(FEATURE.hooks), mods: isFeatureOn(FEATURE.mods), taskGuard: isFeatureOn(FEATURE.lobbyTaskGuard), settings: store.snapshot(),
      featuresOn: CATALOG.filter((definition) => isFeatureOn(definition.id)).map((definition) => definition.id),
      capabilitiesOn: CAPABILITIES.filter((capability) => isCapabilityOn(capability.id)).map((capability) => capability.id),
      settingOwners: settingOwners(),
      binds: bindList(),
    }),
    startState: startStateOf,
    gamePointer,
  },
});
