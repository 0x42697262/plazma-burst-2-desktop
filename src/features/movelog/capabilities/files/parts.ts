import { CAPABILITY } from '#shared/features/keys.ts';
import type { CapabilityParts } from '#console/feature-types.ts';
import { filesCommands } from './command.ts';

export const filesParts: CapabilityParts = Object.freeze({ capability: CAPABILITY.movelog.files, commands: filesCommands });
