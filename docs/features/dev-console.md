# dev_console and console_core

- `dev_console` (on by default; all modes; `PB2_DEV=0` is an alias for `-dev_console`):
  the in-game dev console (Shift+`) and the wrapper's `__dev/` routes. Every console
  feature requires it.
- `console_core` (locked on): the console itself, `src/console/kernel/`: help, settings
  (`list`, `set`, `get`, `unset`, `reset`), `;` chains, `more`/`page`, `clear`, `close`,
  `features`, the panel, the settings store and the game adapter.

## Autocomplete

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

## How it works
- The console is `dist/page/console.js`, which the wrapper serves as
  `__dev/page/console.js` and adds to the game's index.html after the game's own scripts,
  after the page core (`page.js`, [ADR 0005](../adr/0005-editions-and-page-core.md)),
  `names.js`, `opcodes.js` and the page's flags (`PB2_FEATURES`). The page core comes
  without the console when only its features are on; the console shows the page core's
  reports in its panel.
- No game function is patched: the game's anti-tamper check compares function source.
  Values are forced from an ENTER_FRAME listener on the game stage
  (`kernel/overrides/frame.ts`) and put back when a setting is removed or the level ends.
- The game's globals are obfuscated and change with every game version. They come from
  `data/names.js` (`npm run find-names`); only `kernel/game/` uses them. It reads
  them through cached indirect `eval`, because the game's top-level `let` variables are
  not properties of `globalThis`.
- The console adds no global besides `pb2dev` (the game's anti-tamper scan compares
  globals); its flags global and the page globals the wrapper sets are not enumerable.
- Settings, binds, typed commands and profiles are saved to
  `data/dev-overrides.json` through the wrapper (`__dev/kv`), with localStorage as
  the fallback. Editing the file while the game runs reloads it; a broken file is
  reported once and never written over until fixed. The file is not versioned: it is
  edited by hand, and its loader reports any unknown top-level key.
- Every settings key belongs to a feature (`feature` in `kernel/state/constants.ts`:
  `god`, `max_hp` … to `health`, `speed`, `fly` … to `movement`, `bullet_damage`, `fire_rate` … to `guns`, `net_log` to
  `netlog` …). A key whose feature is off is not listed, completed, set or applied, as if
  it did not exist; a value saved for it stays in the file for when the feature is on.
- A line run from DevTools or `eval` (`pb2dev.run` in DevTools, `js pb2dev.run(...)`)
  runs again from a clean timer: the game reloads the page if the first call of its stack
  check sees an anonymous frame.
- `help` lists the commands alphabetically by the word you type (a command's own line before
  its subcommands), and `list` its groups and keys alphabetically. A row's description starts
  in a fixed column, and a line that wraps continues in that column (a hanging indent:
  `padding-left` and a negative `text-indent` in `ch`, the console's font being monospace).
  A usage or key wider than its column goes on its own line, with the description on the next
  line in the column. `help <command>` pages wrap their arguments and examples the same way.
- `a ; b` runs both in one go: nothing from the game or the network lands between them.
  A `;` in double quotes, in a key-name position (`bind ; heal`), or in a command that
  takes the rest of the line (`js`, `triggers exec`) is not a separator. Such a command
  takes the rest of the line also after a `;`: `heal; triggers exec X(); pos` runs `heal`,
  then `triggers exec` with `X(); pos`.

## Tests: the fake game
- `src/console/testing/fake-game.fixture.ts` is a fake Plazma Burst 2 runtime: it
  installs the game's globals on `globalThis`, then loads and starts the real console
  (`src/console/index.ts`). `bootConsole()` returns helpers that drive it: `run` (a line,
  returning what it printed without the echoed command), `press` (a key with the console
  closed), `frame`, `dispatch` (a DOM event on a fake node) and `intervals` (every
  `setInterval` callback in the order made; the first is the boot poll, which the fixture
  runs to start the console).
- Every game name is `__pb2_<key>`. The keys come from find-names' rules
  (`src/tools/find-names/constants.ts`, the same table that generates `names.js`), so a
  fresh clone needs neither `names.js` nor the game.
- Triggers, regions, timers, players and decorations come from a map file
  (`test/fixtures/map.xml`). Targets are fixed up the way the game's map loader does
  (`#uid` becomes an index, whole numbers become numbers), and the region modes 8, 11, 12
  and 15 (hidden use keys) become the plain ones, as the loader rewrites them
  (`frame2.js`). `sayTrigger` names the map's "player says" trigger, which the game sets
  when the map runs.
- The trigger runner is named like the game's and reads "enabled" the way the game does,
  so the run log sees it.
- Events are delivered as a browser does: the document's capture listeners, then the
  target and its parents until one stops it, then the document's bubble listeners, then
  the window's `on<type>` handler. `window.addEventListener` does nothing, as in the game
  (`scripts/flash.js` sends it to the graphics stage, which sends no DOM events).
- The game canvas is 1600×800 at resolution 2 (two pixels per game unit); its 2D context
  records what is drawn (`log.drawn`) instead of drawing it.
- `src/console/testing/net-protocol.fixture.ts` encodes the game's network numbers and
  messages and makes a fake connection whose receive method is on its prototype, as the
  game's is. `src/server/testing/game-client.fixture.ts` is a headless game client: the
  game's own client scripts in a `vm` context, talking to the private server. A message it
  cannot act on (it has no page) is only noted, because reliable messages are handled in
  order and one failure would stop every later one.
