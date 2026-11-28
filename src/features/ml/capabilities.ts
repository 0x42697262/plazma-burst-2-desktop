import type { CapabilityParts } from '#console/feature-types.ts';
import { recordParts } from './capabilities/record/parts.ts';
import { filesParts } from './capabilities/files/parts.ts';

export const ML_PARTS: readonly CapabilityParts[] = Object.freeze([
  recordParts,
  filesParts,
]);
