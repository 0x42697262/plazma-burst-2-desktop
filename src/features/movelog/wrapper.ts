import { randomInt } from 'node:crypto';
import { CAPABILITY, FEATURE } from '#shared/features/keys.ts';
import { DEV_DIR, ROUTE_NAME } from '#shared/contract/keys.ts';
import { LOG_LEVEL } from '#kernel/log/constants.ts';
import type { Logger } from '#kernel/log/logger.ts';
import type { WrapperDeps, WrapperFeature } from '#wrapper/feature-types.ts';
import { scriptTag } from '#wrapper/platform/keys.ts';
import { I32_MAX } from './constants.ts';
import { MOVELOG_EVENT } from './events.ts';
import { JS_FLAGS_SWITCH } from './keys.ts';
import { WRAPPER_TEXT } from './text.ts';
import { createRecordingFiles } from './adapters/recording-files.ts';
import { jsFlagsWithSeed, seededScriptPath } from './domain/seed-flag.ts';
import { movelogRoutes } from './entry/routes.ts';
import { MOVELOG_DIR, REPLAY_TAP_FILE } from './paths.ts';

export function movelogWrapper(deps: WrapperDeps): WrapperFeature {
  return Object.freeze({
    id: FEATURE.movelog,
    routes: movelogRoutes({ files: createRecordingFiles({ dir: MOVELOG_DIR }), log: deps.log, record: deps.isCapabilityOn(CAPABILITY.movelog.record), read: deps.isCapabilityOn(CAPABILITY.movelog.files) }),
  });
}

export type CommandLine = Readonly<{ getSwitchValue(name: string): string; appendSwitch(name: string, value?: string): void; removeSwitch(name: string): void }>;
export type SeedRequest = Readonly<{ isOn: boolean; commandLine: CommandLine; log: Logger; chooseSeed?: () => number }>;

let runSeed: number | null = null;

const cryptographicSeed = (): number => randomInt(1, I32_MAX);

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
  pageScript: (): string | null => (runSeed === null ? null : scriptTag(seededScriptPath(DEV_DIR + ROUTE_NAME.page + REPLAY_TAP_FILE, runSeed))),
  tapFile: REPLAY_TAP_FILE,
});

export type MovelogReplayPart = typeof movelogReplayPart;
