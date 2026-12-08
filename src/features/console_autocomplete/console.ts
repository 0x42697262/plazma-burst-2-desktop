import { FEATURE } from '#shared/features/keys.ts';
import type { ConsoleFeature } from '#console/feature-types.ts';
import { provideInputCompleter } from '#console/kernel/ports/completer.ts';
import { createCompletionView } from './adapters/completion-view.ts';

export const consoleAutocompleteConsole: ConsoleFeature = Object.freeze({
  id: FEATURE.consoleAutocomplete,
  start: () => { provideInputCompleter(createCompletionView); },
});
