import { DEV_DIR } from '#shared/contract/keys.ts';
import { installReplayTap } from '../adapters/replay-tap.ts';
import { installInputCapture } from '../adapters/input-capture.ts';
import { installTaskCapture } from '../adapters/task-capture.ts';
import { pageSnapshotOf } from '../adapters/page-state.ts';
import { PATH_SEPARATOR, SEED_QUERY } from '../keys.ts';

const script = document.currentScript as HTMLScriptElement | null;
const seedText = script ? new URL(script.src, location.href).searchParams.get(SEED_QUERY) : null;
const seed = Number(seedText);
const page = pageSnapshotOf({ storage: () => globalThis.localStorage, document, location, performance, date: Date });

const tap = installReplayTap({ date: Date, performance, math: Math }, Number.isSafeInteger(seed) ? seed : 0);
tap.setPageState(page);
installInputCapture({ window, document }, tap);
installTaskCapture(window as unknown as Record<PropertyKey, unknown>, tap, { stack: { tapFile: script?.src ?? '', appFolder: PATH_SEPARATOR + DEV_DIR } });
