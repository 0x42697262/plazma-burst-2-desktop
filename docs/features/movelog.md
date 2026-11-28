# movelog: the movement recorder

Feature flag `movelog` (on by default; local and server modes, not remote play; needs
`dev_console`). Code: `src/features/movelog/`. The file format: [movelog format](../formats/movelog.md).

Capabilities: `movelog.record` (`movelog`, `movelog start`, `movelog stop`, `movelog mark`, the settings `movelog_auto` and
`movelog_maps`, the per-frame sampling and the `__dev/movelogappend` route) and `movelog.files` (`movelog list`,
`movelog info`, `movelog dump`, `movelog delete` and their routes). Each has its folder under
`capabilities/`.

## What it does

It records every player's movement and inputs once per game frame, into a compact binary file:

    data/movelogs/<YYYY-MM-DD>_<HH-MM-SS>_<map id>.pb2ml

`data/` is local: the files are never committed.

| Command | Does |
|---|---|
| `movelog` | recording or not, the file, bytes written of bytes made, frames, players, records per second, your role |
| `movelog start` | records this match or singleplayer level; stops by itself when you leave it or the level ends |
| `movelog start --keep` | goes on with every next match, a new file per match |
| `movelog start --only <who,…>` | records only these players |
| `movelog start --except <who,…>` | records everyone but these |
| `movelog stop` | stops now and closes the file (with an end event) |
| `movelog mark <label>` | writes a label at this frame (`good`, `fail`, `boost` …) |
| `movelog list` | the recordings, newest first: file, map, duration, size, players |
| `movelog info <file\|n>` | one file's header, players, frames, gaps, events and marks |
| `movelog dump <file\|n> [--slot N] [--limit N]` | the records as text, for checking; nothing is saved as text |
| `movelog delete <file\|n>` | deletes one recording (not one being written) |
| `movelog_auto on\|off`, `movelog_maps <id,…>` | start by itself on the listed maps, once per match or level |

`<n>` is a number from the last `movelog list`. `<who>` is `me` (your character, whatever its slot),
a slot number (whoever is in it at the time), or a login or nickname (case-insensitive; it
follows that player across slots). The filter is checked every frame: a player who joins
later and matches `--only` is recorded from then on, and one who stops matching gets a
player-left event.

`movelog_auto` starts `movelog start` (everyone, this match) when a map in `movelog_maps` starts, once per
match or level: after `movelog stop` it waits for the next one. `movelog_maps` is one word: map ids
separated by commas.

## How it records

- **Every frame** (the console's frame hook, on the stage's `ENTER_FRAME`), while the level
  runs, it reads every character the game has: `chars[i]` for `i` below `charCount`, with
  `io` set. The game applies each received state message onto its own copy of each player
  ([protocol-state](../research/protocol-state.md#on-the-receiver)), so remote players are
  recorded as well as yours, with the keys their last state carried.
- **What is read** for each character, and the record field it goes to:

  | Field | Read from |
  |---|---|
  | position | `x`, `y` |
  | velocity | `tox`, `toy` |
  | aim | `tarx − x`, `tary − y` |
  | keys | `moveIntentX`, `moveIntentY` (left, right, up, down), `charFiring` (fire), `charLimp` (X, limp) |
  | state | `dead` or HP ≤ 0, `dying` (down, can be revived), `stand` (on the ground), `sit` > 0.5 (crouching), `charVehicle` ≠ −1 |
  | HP | `hea` / `hmax` as a percent |
  | gun | the model of `guns[curwea]`, as a string index |
  | body control | `stability` |
  | crouch | `sit` |

  `charFiring` and `charLimp` were added to `find-names` for this feature
  ([find-names](../operations/find-names.md#movement-log-srcfeaturesml)). A name the
  game build does not have leaves its field out: the header's present-fields mask says so
  and the field is never written.
- **Per frame** it also writes your physics step (`playerDt`, `$I00le` in v1769098419,
  `frame2.js:5550`), the FPS setting (`fpsChoice`) and whether physics is LOW (`lowPhysics`).
- **Not recorded:** a spectator's own entry (no body), and your character while you
  spectate. Spectating, you get every player's state except in a ranked match
  (`flash.js:5426-5454`); the file records whatever characters the game has, and the header
  says you were a spectator. Logins and nicknames are never stored, only the first 8 bytes of
  the login's SHA-256; a name typed in `--only` or `--except` is stored the same way.
- **Only changes**: a record holds only the fields that changed, positions as a change from
  the last one, with a full keyframe every 60 frames per player and after a gap or a round
  restart. A move of more than 400 px is written as a teleport.

## When a recording starts and ends

| Situation | What happens |
|---|---|
| `movelog start` outside a match or level | refused; `movelog start --keep` waits for the next one |
| the frame label is `loading` (between rounds) | frames are counted, not written: a gap |
| the game is paused (`system_non_stop` false) | the same: a gap, then keyframes |
| the level starts again in the same match (a new `playersBySlot` array, `frame18.js:214`) | a round-restart event and keyframes |
| the match id, the map or singleplayer/multiplayer changes | the file ends; with `--keep` a new one starts |
| you leave to a menu or the lobby | the file ends; with `--keep` the next match starts a new one |
| the page is closed or reloaded | the file ends; what is left is sent with `navigator.sendBeacon` |

## Storage

The page builds the binary chunks and posts them about once a second
(`application/octet-stream`) to `__dev/movelogappend?recording=<id>&map=<map id>`. The wrapper
makes the file with the first post, which must start with `PB2ML`, and appends every later
post in order. Posts carry whole chunks, so a file cut short still reads up to its last whole
chunk. A failed post is sent again with the next one; past 4 MB waiting, frames are dropped
(a gap) and the next one is a keyframe.

`movelog list`, `movelog info`, `movelog dump` and `movelog delete` ask `__dev/moveloglist`, `__dev/moveloginfo`,
`__dev/movelogdump` and `__dev/movelogdelete` (POST). The reader is pure (`domain/reader.ts`: bytes in,
objects out). A file written to in the last 5 s is "being written" and cannot be deleted.

## Size

About 1.1 KB a second for the frames themselves at 60 FPS, plus 10 to 20 bytes a frame for a
moving player; a player standing still costs nothing between keyframes.
Measured with `npm run smoke` on `jeka01-selfboost` at 60 FPS: 9.0 s, 541 frames, 8
characters (yours moving with `fly sweep`, 7 bots standing), 15.3 KB: about 1.7 KB a second.

A level started from a map file (as `npm run smoke -- --level` does) has no map id: the file
is named `…_unknown.pb2ml` and its header's map id is empty.

## Turning it off

`PB2_FEATURES=-movelog`: no `movelog` command, no settings, nothing sampled, the routes answer 404.
`-movelog.record` keeps reading earlier recordings; `-movelog.files` keeps recording.
