import { settings } from '#console/kernel/state/store.ts';
import { SETTING } from '../keys.ts';
import { mapListOf } from '../domain/scope.ts';
import { gameView } from '../adapters/game.ts';
import { onPageHide, wrapperChunkSink } from '../adapters/wrapper-client.ts';
import { createRecorder } from './recorder.ts';

type SettingsStore = { effective(key: string): unknown };

const store = settings as unknown as SettingsStore;

export const recorder = createRecorder({
  game: gameView,
  sink: wrapperChunkSink,
  settings: { auto: () => store.effective(SETTING.auto) === true, maps: () => mapListOf(store.effective(SETTING.maps)) },
  now: () => Date.now(),
  onPageHide,
});
