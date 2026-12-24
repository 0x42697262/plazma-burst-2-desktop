import { DEV_DIR } from '#shared/contract/keys.ts';
import { installReplayTap } from '../adapters/replay-tap.ts';
import { installInputCapture } from '../adapters/input-capture.ts';
import { installTaskCapture } from '../adapters/task-capture.ts';
import { checkStoredData, pageSnapshotOf } from '../adapters/page-state.ts';
import { sessionOfQuery } from '../domain/session.ts';
import { PATH_SEPARATOR, SEED_QUERY } from '../keys.ts';

const script = document.currentScript as HTMLScriptElement | null;
const query = script ? new URL(script.src, location.href).searchParams : new URLSearchParams();
const seed = Number(query.get(SEED_QUERY));
const page = pageSnapshotOf({ storage: () => globalThis.localStorage, document, location, performance, date: Date, session: sessionOfQuery(query) });

const tap = installReplayTap({ date: Date, performance, math: Math }, Number.isSafeInteger(seed) ? seed : 0);
tap.setPageState(page);
checkStoredData({
  databases: () => globalThis.indexedDB?.databases(),
  caches: () => globalThis.caches?.keys(),
  workers: () => navigator.serviceWorker?.getRegistrations(),
}, (found) => { tap.setStoredData(found); });
installInputCapture({ window, document }, tap);
installTaskCapture(window as unknown as Record<PropertyKey, unknown>, tap, { stack: { tapFile: script?.src ?? '', appFolder: PATH_SEPARATOR + DEV_DIR } });
