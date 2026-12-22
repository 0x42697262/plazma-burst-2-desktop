import type { CapabilityParts } from '#console/feature-types.ts';
import { recordParts } from './capabilities/record/parts.ts';
import { filesParts } from './capabilities/files/parts.ts';
import { replayParts } from './capabilities/replay/parts.ts';

export const MOVELOG_PARTS: readonly CapabilityParts[] = Object.freeze([
  recordParts,
  filesParts,
  replayParts,
]);
