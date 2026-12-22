import { settings } from '#console/kernel/state/store.ts';
import { isCapabilityOn, isFeatureOn } from '#console/flags.ts';
import { CAPABILITY, FEATURE } from '#shared/features/keys.ts';
import { SETTING } from '../keys.ts';
import { mapListOf } from '../domain/scope.ts';
import { stockOf } from '../domain/stock.ts';
import { gameView } from '../adapters/game.ts';
import { onPageHide, wrapperChunkSink } from '../adapters/wrapper-client.ts';
import { replayTapIn } from '../adapters/replay-tap.ts';
import { createRecorder } from './recorder.ts';

type SettingsStore = { effective(key: string): unknown; snapshot(): Record<string, unknown> };

const store = settings as unknown as SettingsStore;

export const pageReplayTap = () => (isCapabilityOn(CAPABILITY.movelog.replay) ? replayTapIn(Math) : null);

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
    }),
  },
});
