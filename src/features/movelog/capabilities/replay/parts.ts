import { CAPABILITY } from '#shared/features/keys.ts';
import type { CapabilityParts } from '#console/feature-types.ts';
import { replayCommands, startReplayCapture } from './command.ts';

export const replayParts: CapabilityParts = Object.freeze({ capability: CAPABILITY.movelog.replay, commands: replayCommands, start: startReplayCapture });
