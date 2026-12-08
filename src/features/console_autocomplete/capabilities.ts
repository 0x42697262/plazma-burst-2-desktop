import type { CapabilityParts } from '#console/feature-types.ts';
import { historyParts } from './capabilities/history/parts.ts';

export const CONSOLE_AUTOCOMPLETE_PARTS: readonly CapabilityParts[] = Object.freeze([
  historyParts,
]);
