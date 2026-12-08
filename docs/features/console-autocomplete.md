# console_autocomplete

Feature flag `console_autocomplete` (on by default; all modes; needs `dev_console`). Code:
`src/features/console_autocomplete/`.

As you type, the input shows the current completion as a grey suffix, with up to
two more candidates above the input. Arrow Up selects the next candidate (past
the last, it returns to the first); Arrow Down selects the previous one. Tab
inserts the selected completion without running it. Click the input to reset the
selection, or click a candidate to select it. With no suggestions, Up and Down
still navigate command history. Completion uses the enabled command registry,
subcommands, settings, and command options (e.g. `fly sword -`).
Setting values and command arguments are completed in context: `god o` offers
`on` and `off`, and `fps 3` offers `30`. After an FPS, physics or logic choice
is entered, only the remaining categories are offered.
For `wire`, message names and named arguments come from the wire message
definitions. For example, `wire hit_player vic` inserts `victim=` without a
space, then offers target selectors. Already assigned fields are not offered
again. Arbitrary numbers and text can still be typed directly. The same
completion works for commands inside quoted and unquoted binds (including
profile binds and profile onload commands).

## History suggestions (`console_autocomplete.history`)
Like fish: once you type, the newest line in the history that starts with what you typed
comes first, as the grey suggestion. Right arrow or End (with the caret at the end)
accepts it all; Ctrl+Right or Alt+Right accepts its next word. Tab and Arrow Up/Down work
on it like on any other choice. The history is stored already masked (a `servers` password
is never in it), so a suggestion never shows a hidden password. Matching is case-sensitive.

## Descriptions (`console_autocomplete.descriptions`)
Each choice shows what it is, in lighter grey: a command its one-line description, a
subcommand its own, an option or argument the line of its `help` that names it, a setting key
its description and default. `fly sword -` shows `--inverse` with "cursor above you lifts
you…". A history suggestion has none.

## Colors while typing (`console_autocomplete.highlight`)
The command of each step (the first word, and the first after each `;`) is green when it is
a command or a setting key, red when it is not, and plain while the last word could still
become one. Options (`--on`) are blue, quoted text yellow, `;` grey. The input's own text
is made transparent and the colored copy is drawn over it, in the layer that holds the grey
suggestion; the caret stays white.

## History search (`console_autocomplete.search`)
Ctrl+R searches the history for what is in the input, anywhere in the line and in any case:
the newest matching line replaces the input, and a note above it says what is searched.
Ctrl+R again goes to an older match; past the oldest the note says there is none. Typing
ends the search, and the next Ctrl+R searches for the new text. An empty input searches
every line.

The page takes Ctrl+R before the app's View menu does, so it does not reload the game.
Checked in Electron: a page that calls `preventDefault` on the Ctrl+R keydown gets no
reload; one that does not is reloaded. Outside the console input, or with the capability
off, Ctrl+R reloads as before.

## Turned off
`PB2_FEATURES=-console_autocomplete`: no grey suggestion and no choices above the input.
Tab does nothing (it still keeps the focus in the input), and Arrow Up/Down only walk the
history. With only `-console_autocomplete.history`, the suggestions come from
the commands alone and Right/End move the caret as usual.

## How it works
- The panel offers its input through a port, `src/console/kernel/ports/completer.ts`
  (`offerCompleterInput`). The feature provides the completer when it starts
  (`provideInputCompleter`), so the console core never imports it and an edition build
  can leave it out.
- `services/complete.ts` builds the choices from the enabled command registry: command
  names, subcommands, setting keys, options found in a command's usage and help, and a
  command's own `complete(argument, preceding, token)`. A command with `commandArg`
  (`bind`, `profile bind`, `profile onload`) completes the command it holds.
- `adapters/completion-view.ts` draws the grey suffix and the list, and answers the
  panel's `move`, `accept`, `refresh` and `clear`.
- A capability adds to the view through `services/extensions.ts`: choices before the
  commands' (`provideChoiceSource`), keys (`provideKeyAction`), descriptions and colors.
- Each command keeps its own `complete` and `commandArg` in its feature; they are data and
  need no flag.
