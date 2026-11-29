import type { CapabilityParts } from '#console/feature-types.ts';
import { cycleParts } from './capabilities/cycle/parts.ts';
import { defibParts } from './capabilities/defib/parts.ts';

export const WEAPON_SWAP_PARTS: readonly CapabilityParts[] = Object.freeze([
  defibParts,
  cycleParts,
]);
