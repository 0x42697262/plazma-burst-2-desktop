import { SAVE_KEY, SAVE_STORAGE_KEY } from '#kernel/game-save/keys.ts';
import { REDACTED } from '#console/kernel/net/text.ts';
import { KEPT_STORAGE_KEYS } from '../keys.ts';
import { cookieTextsOf, pageStorageOf } from '../domain/page.ts';
import { NOT_FRESH } from '../domain/session.ts';
import type { PageSession, StoredData, StoredText } from '../domain/format.ts';
import type { PageSnapshot } from './replay-tap.ts';

type StorageView = Readonly<{ length: number; key(index: number): string | null; getItem(name: string): string | null }>;
export type PageScope = Readonly<{
  storage(): StorageView | undefined;
  document?: Readonly<{ cookie?: unknown }>;
  location?: Readonly<{ pathname?: unknown }>;
  performance: Readonly<{ timeOrigin?: unknown; now(): number }>;
  date: Readonly<{ now(): number }>;
  session?: PageSession;
}>;

type ListOf = () => PromiseLike<ArrayLike<unknown>> | undefined;
export type StoredDataScope = Readonly<{ databases: ListOf; caches: ListOf; workers: ListOf }>;

const SECRET_SAVE_KEYS: readonly string[] = Object.freeze([SAVE_KEY.proof]);

function safely<Value>(readValue: () => Value, fallback: Value): Value {
  try {
    return readValue();
  } catch {
    return fallback;
  }
}

function storageEntries(storage: StorageView | undefined): (readonly [string, string])[] {
  if (!storage) return [];
  const entries: (readonly [string, string])[] = [];
  for (let index = 0; index < storage.length; index++) {
    const name = storage.key(index);
    if (name !== null) entries.push([name, storage.getItem(name) ?? '']);
  }
  return entries;
}

export function pageSnapshotOf(scope: PageScope): PageSnapshot {
  const dateNow = scope.date.now();
  const performanceNow = scope.performance.now();
  const storage: StoredText[] = [
    ...safely(() => pageStorageOf(storageEntries(scope.storage()), { saveKey: SAVE_STORAGE_KEY, keptKeys: KEPT_STORAGE_KEYS, secretKeys: SECRET_SAVE_KEYS, hidden: REDACTED }), []),
    ...safely(() => cookieTextsOf(typeof scope.document?.cookie === 'string' ? scope.document.cookie : ''), []),
  ];
  const timeOrigin = scope.performance.timeOrigin;
  const path = scope.location?.pathname;
  return {
    timeOrigin: typeof timeOrigin === 'number' ? timeOrigin : 0, dateNow, performanceNow, path: typeof path === 'string' ? path : '', storage, session: scope.session ?? NOT_FRESH,
  };
}

function countInto(list: ListOf, done: (count: number) => void): void {
  const pending = safely(list, undefined);
  if (!pending) return;
  safely(() => pending.then((found) => { done(found.length); }, () => undefined), undefined);
}

export function checkStoredData(scope: StoredDataScope, done: (found: Partial<StoredData>) => void): void {
  countInto(scope.databases, (databases) => { done({ databases }); });
  countInto(scope.caches, (caches) => { done({ caches }); });
  countInto(scope.workers, (workers) => { done({ workers }); });
}
