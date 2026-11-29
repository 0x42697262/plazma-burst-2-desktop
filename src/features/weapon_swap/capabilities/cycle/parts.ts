import { CAPABILITY } from '#shared/features/keys.ts';
import type { CapabilityParts } from '#console/feature-types.ts';
import { SETTINGS } from './keys.ts';
import { cycleOverride } from './override.ts';
import { gunswapCommand } from './command.ts';

export const cycleParts: CapabilityParts = Object.freeze({ capability: CAPABILITY.weaponSwap.cycle, settings: SETTINGS, overrides: [cycleOverride], commands: [gunswapCommand] });
