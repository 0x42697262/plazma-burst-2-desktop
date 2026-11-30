import { CAPABILITY } from '#shared/features/keys.ts';
import type { CapabilityParts } from '#console/feature-types.ts';
import { SETTINGS } from './keys.ts';
import { selfboostOverride } from './override.ts';
import { selfboostCommand } from './command.ts';

export const selfboostParts: CapabilityParts = Object.freeze({ capability: CAPABILITY.movement.selfboost, settings: SETTINGS, overrides: [selfboostOverride], commands: [selfboostCommand] });
