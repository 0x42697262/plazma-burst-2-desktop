import { CAPABILITY } from '#shared/features/keys.ts';
import type { CapabilityParts } from '#console/feature-types.ts';
import { provideDescriber } from '../../services/extensions.ts';
import { describeChoice } from './describe.ts';

export const descriptionsParts: CapabilityParts = Object.freeze({
  capability: CAPABILITY.consoleAutocomplete.descriptions,
  start: () => { provideDescriber(describeChoice); },
});
