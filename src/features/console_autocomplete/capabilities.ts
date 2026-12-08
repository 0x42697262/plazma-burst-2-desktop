import type { CapabilityParts } from '#console/feature-types.ts';
import { historyParts } from './capabilities/history/parts.ts';
import { descriptionsParts } from './capabilities/descriptions/parts.ts';
import { highlightParts } from './capabilities/highlight/parts.ts';
import { searchParts } from './capabilities/search/parts.ts';

export const CONSOLE_AUTOCOMPLETE_PARTS: readonly CapabilityParts[] = Object.freeze([
  historyParts,
  descriptionsParts,
  highlightParts,
  searchParts,
]);
