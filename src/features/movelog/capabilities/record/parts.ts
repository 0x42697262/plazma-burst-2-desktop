import { CAPABILITY } from '#shared/features/keys.ts';
import type { CapabilityParts } from '#console/feature-types.ts';
import { recordCommands, statusCommand } from './command.ts';
import { SETTINGS } from './keys.ts';

export const recordParts: CapabilityParts = Object.freeze({ capability: CAPABILITY.movelog.record, commands: [statusCommand, ...recordCommands], settings: SETTINGS });
