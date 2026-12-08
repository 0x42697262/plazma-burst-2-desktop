import { CAPABILITY } from '#shared/features/keys.ts';
import type { CapabilityParts } from '#console/feature-types.ts';
import { history } from '#console/kernel/state/store.ts';
import { provideChoiceSource, provideKeyAction } from '../../services/extensions.ts';
import { HISTORY_CHOICES } from './constants.ts';
import { acceptSuggestion, historyChoices } from './suggest.ts';

export const historyParts: CapabilityParts = Object.freeze({
  capability: CAPABILITY.consoleAutocomplete.history,
  start: () => {
    provideChoiceSource((value) => historyChoices(history.lines, value, HISTORY_CHOICES));
    provideKeyAction(acceptSuggestion);
  },
});
