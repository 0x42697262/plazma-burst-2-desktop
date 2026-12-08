import { CAPABILITY } from '#shared/features/keys.ts';
import type { CapabilityParts } from '#console/feature-types.ts';
import { history } from '#console/kernel/state/store.ts';
import { provideKeyAction } from '../../services/extensions.ts';
import { createHistorySearch } from './search.ts';

export const searchParts: CapabilityParts = Object.freeze({
  capability: CAPABILITY.consoleAutocomplete.search,
  start: () => { provideKeyAction(createHistorySearch(() => history.lines)); },
});
