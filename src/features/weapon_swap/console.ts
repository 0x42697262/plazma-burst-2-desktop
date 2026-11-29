import { FEATURE } from '#shared/features/keys.ts';
import { consoleFeatureOf } from '#console/feature-types.ts';
import { WEAPON_SWAP_PARTS } from './capabilities.ts';

export const weaponSwapConsole = consoleFeatureOf(FEATURE.weaponSwap, WEAPON_SWAP_PARTS);
