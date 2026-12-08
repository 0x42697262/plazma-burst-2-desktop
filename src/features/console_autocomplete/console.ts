import { FEATURE } from '#shared/features/keys.ts';
import { consoleFeatureOf } from '#console/feature-types.ts';
import { provideInputCompleter } from '#console/kernel/ports/completer.ts';
import { createCompletionView } from './adapters/completion-view.ts';
import { CONSOLE_AUTOCOMPLETE_PARTS } from './capabilities.ts';

export const consoleAutocompleteConsole = consoleFeatureOf(FEATURE.consoleAutocomplete, CONSOLE_AUTOCOMPLETE_PARTS, {
  start: () => { provideInputCompleter(createCompletionView); },
});
