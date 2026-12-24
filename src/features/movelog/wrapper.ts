import { randomInt } from 'node:crypto';
import { CAPABILITY, FEATURE } from '#shared/features/keys.ts';
import { DEV_DIR, ROUTE_NAME } from '#shared/contract/keys.ts';
import { SAVE_KEY, SAVE_STORAGE_KEY } from '#kernel/game-save/keys.ts';
import { LOG_LEVEL } from '#kernel/log/constants.ts';
import type { Logger } from '#kernel/log/logger.ts';
import { REDACTED } from '#console/kernel/net/text.ts';
import type { WrapperDeps, WrapperFeature } from '#wrapper/feature-types.ts';
import { scriptTag } from '#wrapper/platform/keys.ts';
import { I32_MAX, READ_SAVE_TIMEOUT_MS } from './constants.ts';
import { MOVELOG_EVENT } from './events.ts';
import { COPIED_STORAGE_KEYS, FRESH_PARTITION_PREFIX, JS_FLAGS_SWITCH, readStorageScript } from './keys.ts';
import { NAMES_TEXT, SIZE_TEXT, WRAPPER_TEXT } from './text.ts';
import { createRecordingFiles } from './adapters/recording-files.ts';
import { createFreshSession, type EmptiableSession, type FreshPageLoad, type ReaderWindow } from './adapters/fresh-session.ts';
import { copyInScriptOf } from './domain/copy-in.ts';
import { attributeText, jsFlagsWithSeed, seededScriptPath } from './domain/seed-flag.ts';
import { sessionQueryOf } from './domain/session.ts';
import { movelogRoutes } from './entry/routes.ts';
import { MOVELOG_DIR, REPLAY_TAP_FILE } from './paths.ts';

export function movelogWrapper(deps: WrapperDeps): WrapperFeature {
  return Object.freeze({
    id: FEATURE.movelog,
    routes: movelogRoutes({
      files: createRecordingFiles({ dir: MOVELOG_DIR }), log: deps.log, record: deps.isCapabilityOn(CAPABILITY.movelog.record), read: deps.isCapabilityOn(CAPABILITY.movelog.files),
      replay: deps.isCapabilityOn(CAPABILITY.movelog.replay),
    }),
  });
}

export type CommandLine = Readonly<{ getSwitchValue(name: string): string; appendSwitch(name: string, value?: string): void; removeSwitch(name: string): void }>;
export type SeedRequest = Readonly<{ isOn: boolean; commandLine: CommandLine; log: Logger; chooseSeed?: () => number }>;

type ReaderOptions = Readonly<{ show: boolean; webPreferences: Readonly<{ partition?: string; backgroundThrottling: boolean }> }>;
export type FreshSessionRequest<SessionType extends EmptiableSession> = Readonly<{
  client: string;
  normalPartition: string | null;
  readerUrl: string;
  log: Logger;
  fromPartition(partition: string, options: Readonly<{ cache: boolean }>): SessionType;
  BrowserWindow: new (options: ReaderOptions) => ReaderWindow;
}>;
export type FreshSession<SessionType> = Readonly<{ session: SessionType; pageLoadStarts(): void; pageScripts(): Promise<string> }>;

let runSeed: number | null = null;

const cryptographicSeed = (): number => randomInt(1, I32_MAX);
const tapPath = DEV_DIR + ROUTE_NAME.page + REPLAY_TAP_FILE;
const utf8 = new TextEncoder();
const COPY_RULES = Object.freeze({ keys: COPIED_STORAGE_KEYS, saveKey: SAVE_STORAGE_KEY, secretKeys: Object.freeze([SAVE_KEY.proof]), hidden: REDACTED });

function logPageLoad(log: Logger, load: FreshPageLoad): void {
  if (load.problem !== null) log.event(LOG_LEVEL.warn, MOVELOG_EVENT.replayCopyFailed, { message: WRAPPER_TEXT.copyFailed(load.problem) });
  const copied = load.copied.map((value) => WRAPPER_TEXT.copiedItem(value.name, SIZE_TEXT.size(utf8.encode(value.text).length), value.hidden)).join(NAMES_TEXT.listJoiner);
  log.event(LOG_LEVEL.info, MOVELOG_EVENT.replayFreshSession, { message: WRAPPER_TEXT.freshSession(load.load, copied) });
}

function freshSession<SessionType extends EmptiableSession>(request: FreshSessionRequest<SessionType>): FreshSession<SessionType> | null {
  const seed = runSeed;
  if (seed === null) return null;
  const { client, normalPartition, readerUrl, log, fromPartition, BrowserWindow } = request;
  const session = fromPartition(FRESH_PARTITION_PREFIX + client, { cache: false });
  const state = createFreshSession({
    session,
    openReader: () => new BrowserWindow({ show: false, webPreferences: { ...(normalPartition ? { partition: normalPartition } : {}), backgroundThrottling: false } }),
    readerUrl,
    readScript: readStorageScript(JSON.stringify(COPY_RULES.keys)),
    rules: COPY_RULES,
    timeoutMs: READ_SAVE_TIMEOUT_MS,
  });
  let queue: Promise<unknown> = Promise.resolve();
  let pending: Promise<string> | null = null;
  let last: Promise<string> | null = null;
  const nextLoad = async (): Promise<string> => {
    const load = await state.beforePageLoad();
    logPageLoad(log, load);
    const names = load.copied.map((value) => value.name);
    return copyInScriptOf(load.copied) + scriptTag(attributeText(seededScriptPath(tapPath, seed, sessionQueryOf(load.load, names))));
  };
  const pageLoadStarts = (): void => {
    const scripts = queue.then(nextLoad, nextLoad);
    queue = scripts;
    pending = scripts;
  };
  return Object.freeze({
    session,
    pageLoadStarts,
    pageScripts(): Promise<string> {
      if (!pending && !last) pageLoadStarts();
      last = pending ?? last;
      pending = null;
      return last ?? Promise.resolve('');
    },
  });
}

export const movelogReplayPart = Object.freeze({
  seedRenderers({ isOn, commandLine, log, chooseSeed = cryptographicSeed }: SeedRequest): number | null {
    if (!isOn) return null;
    const seed = chooseSeed();
    const flags = jsFlagsWithSeed(commandLine.getSwitchValue(JS_FLAGS_SWITCH), seed);
    commandLine.removeSwitch(JS_FLAGS_SWITCH);
    commandLine.appendSwitch(JS_FLAGS_SWITCH, flags);
    runSeed = seed;
    log.event(LOG_LEVEL.info, MOVELOG_EVENT.replaySeeded, { message: WRAPPER_TEXT.seeded(seed) });
    return seed;
  },
  pageScript: (): string | null => (runSeed === null ? null : scriptTag(seededScriptPath(tapPath, runSeed))),
  freshSession,
  tapFile: REPLAY_TAP_FILE,
});

export type MovelogReplayPart = typeof movelogReplayPart;
