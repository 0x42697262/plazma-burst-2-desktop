import { CAPABILITY } from '#shared/features/keys.ts';
import type { CapabilityParts } from '#console/feature-types.ts';
import { SETTINGS } from './keys.ts';
import { defibOverride } from './override.ts';
import { autodefibCommand } from './command.ts';

export const defibParts: CapabilityParts = Object.freeze({ capability: CAPABILITY.weaponSwap.defib, settings: SETTINGS, overrides: [defibOverride], commands: [autodefibCommand] });
