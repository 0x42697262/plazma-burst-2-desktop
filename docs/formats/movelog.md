# The movement log, format v2

The file the `movelog` feature writes ([movelog](../features/movelog.md)): every recorded player's movement
and inputs, once per game frame. A replay recording (`movelog start --replay`) also holds what a replay
needs to run the unmodified game again with the same inputs: the random seed, every clock read, every
received network message and every console command, in order. This page is the source of truth for the
format; the writer and the reader in `src/features/movelog/domain/` follow it.

Binary, not compressed, little-endian throughout. File name:

    data/movelogs/<YYYY-MM-DD>_<HH-MM-SS>_<map id>.pb2ml

The map id keeps `A-Z a-z 0-9 _ -`; every other character becomes `_`. Two recordings that
start in the same second on the same map get `-2`, `-3` … before the extension.

## Types

| Name | Bytes | Meaning |
|---|---|---|
| u8, i8 | 1 | unsigned, signed |
| u16, i16 | 2 | unsigned, signed |
| u32, i32 | 4 | unsigned, signed |
| f64 | 8 | IEEE 754 double |
| string | 2 + n | u16 byte length n, then n bytes of UTF-8. Longer text is cut at 65535 bytes |
| varint | 1 to 8 | unsigned LEB128: 7 bits a byte, low bits first, the top bit set on every byte but the last; up to 2^53 |
| zigzag | | a signed whole number as an unsigned one: 0, −1, 1, −2 … become 0, 1, 2, 3 … |

## File

| Bytes | Value |
|---|---|
| 5 | magic, ASCII `PB2ML` (Plazma Burst 2 movement log) |
| 1 | format version, u8 = 2 |
| … | chunks, to the end of the file |

## Chunks

| Bytes | Value |
|---|---|
| 1 | type, u8 |
| 4 | payload length, u32 |
| length | payload |

| Type | Name | How often |
|---|---|---|
| 1 | HEADER | once, first |
| 2 | STRING | once per string, before the first chunk that uses it |
| 3 | PLAYER | when a slot gets a player, before that slot's first record |
| 4 | FRAME | once per recorded game frame |
| 5 | EVENT | when something happens |
| 6 | REPLAY | replay recordings only: once, right after HEADER |
| 7 | STREAM | replay recordings only: the stream from page load (frame 0xFFFFFFFF), then one per frame that has entries |

A reader:
- skips a chunk whose type it does not know, by its length;
- ignores a last chunk that is cut short (the app stopped while writing), and every byte after
  the last whole chunk;
- reads chunks in file order: a STRING or PLAYER chunk comes before the FRAME that needs it.

Chunks are appended as they are made. The app writes whole chunks only, so a file that stops
early is still readable up to its last whole chunk.

### HEADER (type 1)

| Field | Type | Meaning |
|---|---|---|
| game build | string | the build the names were found in, e.g. `v1769098419` |
| map id | string | the map's id (a custom map id, or a campaign id such as `c31a`) |
| match id | string | the match's uid; empty in singleplayer |
| role | u8 | 0 player, 1 spectator, 2 singleplayer |
| ranked | u8 | 1 in a ranked match, else 0 |
| start time | f64 | ms since 1970-01-01 UTC, when recording started |
| local slot | i8 | your character's slot; −1 when there is none (spectating) |
| filter | string | who is recorded, see [Filter](#filter) |
| present fields | u16 | which fields this game build could read, see [Present fields](#present-fields) |

### STRING (type 2)

| Field | Type | Meaning |
|---|---|---|
| index | u16 | 0, 1, 2 … in the order they are written |
| text | string | |

Strings hold gun model names (`gun_rifle` …). A record's gun field holds the index.

### PLAYER (type 3)

| Field | Type | Meaning |
|---|---|---|
| slot | u8 | the character's slot |
| login hash | 8 bytes | the first 8 bytes of SHA-256 of the lowercased login, as UTF-8; all zero for a bot or a player without a login |
| team | i16 | the game's team number |
| is local | u8 | 1 for your own character |

Written when a slot is recorded for the first time, when another player takes it (a different
login, nickname or team), and when a slot comes back after a player-left event. The file
never holds a login or a nickname.

The slot is the character's index in the game's character list. In a match that is the
player's match slot.

### FRAME (type 4)

| Field | Type | Meaning |
|---|---|---|
| frame | u32 | the game frame, counted from 0 at the start of the recording |
| time | u32 | ms since the start time |
| local step | u16 | your bodies' physics step this frame × 1000 (the game's `playerDt`, `$I00le` in v1769098419, `frame2.js:5550`) |
| fps | u8 | the game's FPS setting: 20, 30 or 60; 0 when unknown |
| flags | u8 | bit 0: LOW physics (the game doubles the step, `frame2.js:25183-25186`) |
| record count | u8 | how many records follow |
| records | … | `record count` records |

A frame with more than 255 records is written as several FRAME chunks with the same frame
number; a reader joins them. A frame with no changes still has its FRAME chunk, with 0 records.

Frames are counted on every game frame while recording, and written only while the level runs.
A frame number that jumps by more than 1 is a **gap**: the game was paused, between rounds, or
the app could not keep up and dropped frames.

### Records

| Field | Type | Meaning |
|---|---|---|
| slot | u8 | whose record |
| change mask | u16 | which fields follow |
| fields | … | only the fields whose bit is set, in bit order |

| Bit | Field | Type | Unit |
|---|---|---|---|
| 0 | absolute position | i32 x, i32 y | 1/8 px (world units × 8, rounded) |
| 1 | position change | i16 dx, i16 dy | 1/8 px, added to the slot's last position |
| 2 | velocity | i16 vx, i16 vy | px per physics step × 100 (`tox`, `toy`) |
| 3 | aim | i16 x, i16 y | px, the aim point minus the position (`tarx − x`, `tary − y`) |
| 4 | keys | u16 | see [Keys](#keys) |
| 5 | state | u8 | see [State](#state) |
| 6 | HP | u8 | 100 × HP / max HP, rounded, 0…255; 0 when max HP is 0 |
| 7 | gun | u16 | the STRING index of the gun in hand's model; 0xFFFF for none |
| 8 | body control | i16 | the game's stability × 100: 100 standing, lower lets the ragdoll take over |
| 9 | crouch | u8 | the crouch amount × 100 (0 standing, 100 fully crouched) |
| 10-15 | | | reserved, 0 |

Signed values that do not fit are clamped to −32768…32767; u8 values to 0…255.

A field is written only when its value differs from the slot's last written one. A record is
written only when at least one field changed. Two kinds of record carry every present field:

- a **keyframe**: a slot's first record, a slot's first record after a PLAYER chunk, after a
  gap, after a round restart, and then every 60 recorded frames of that slot. Bit 0 and every
  present field bit are set; bit 1 is not.
- a **teleport**: when either part of the position changes by more than 400 px between two
  records, bit 0 is set instead of bit 1, and a teleport event is written.

Bits 0 and 1 are never both set. Every position change fits an i16, because a change of more
than 400 px (3200 units) is written as an absolute position.

To rebuild a slot's state, start at its keyframe and apply each record's fields in order. A
field not in a record keeps its last value.

#### Keys

The movement and action keys the character holds. For your character these are your keys; for
the others, the keys their last state message carried (the game copies them onto its copy of
each player, [protocol-state](../research/protocol-state.md#on-the-receiver)).

| Bit | Key | From |
|---|---|---|
| 0 | left (A, ←) | `moveIntentX` −1 |
| 1 | right (D, →) | `moveIntentX` 1 |
| 2 | up / jump (W, ↑, Space) | `moveIntentY` −1 |
| 3 | down / crouch (S, ↓) | `moveIntentY` 1 |
| 4 | fire (left mouse button) | the character's fire flag (`charFiring`) |
| 5 | limp (X) | the character's limp flag (`charLimp`) |
| 6-15 | reserved, 0 | |

#### State

| Bit | State | From |
|---|---|---|
| 0 | dead | the character's dead flag, or HP 0 or less |
| 1 | down: knocked down, can be revived | `dying` |
| 2 | on the ground | `stand` |
| 3 | crouching | crouch amount above 0.5 |
| 4 | in a vehicle | `charVehicle` is not −1 |
| 5-7 | reserved, 0 | |

### EVENT (type 5)

| Field | Type | Meaning |
|---|---|---|
| frame | u32 | the frame it happened in |
| tag | u8 | what happened |
| payload | … | per tag |

| Tag | Event | Payload |
|---|---|---|
| 1 | round restart: the level started again in the same match (or singleplayer level) | none |
| 2 | death: a slot's dead state turned on | slot u8 |
| 3 | respawn: a slot's dead state turned off | slot u8 |
| 4 | player left: a slot is no longer recorded (the player left, or no longer matches the filter) | slot u8 |
| 5 | mark: a label typed with `movelog mark` | label string |
| 6 | teleport: a slot's record carries an absolute position because it moved more than 400 px | slot u8 |
| 7 | end of recording | none |
| 8 | command: a console command line run while recording (replay recordings only), masked as the console echoes it | line string |

An event comes after the FRAME chunk of its frame. A file without an end event was cut short.

## Replay recordings

Version 2 adds the chunks below. A recording made without `--replay` has neither, and is a version 1
file in all but its version byte. A version 2 reader reads version 1 files.

### REPLAY (type 6)

| Field | Type | Meaning |
|---|---|---|
| seed | u32 | the V8 `--random-seed` the app gave the game's renderer at start, chosen from `crypto.randomInt` each run |
| first random count | u8 | n, at most 20 |
| first random values | n × f64 | the first n values `Math.random()` returned in this page, as the game got them |
| random calls before | f64 | how many `Math.random()` calls came before the stream's first entry: 0 when the stream starts at page load |
| complete | u8 | 1 when the stream starts at page load; 0 when the app dropped its start (over 32 MB, see below) |
| stock | u8 | what was not the stock game when the recording started, see [Stock](#stock) |
| settings | string | the console settings that differ from their defaults, `key=value` joined by `; `, keys sorted |

With the seed, a fresh page's `Math.random()` gives the same values in the same order, so the
random calls are counted, not stored. The first values let a replay check that the seed took.

### STREAM (type 7)

| Field | Type | Meaning |
|---|---|---|
| frame | u32 | the recording's frame this chunk belongs to; 0xFFFFFFFF for the stream before the first frame |
| flags | u8 | bit 0: restart, see below |
| entries | … | to the end of the chunk |

The STREAM chunk of frame N holds, in order, everything since the previous frame's chunk: the
game's clock reads, its random calls, the network messages it received and the console commands
run. It comes before frame N's FRAME chunk. The first STREAM chunks (frame 0xFFFFFFFF) hold
everything from page load to the start of the recording; a long one is split into chunks of up to
1 MB, each ending at an entry. A frame with no entries has no STREAM chunk.

Read the entries of every STREAM chunk in file order as one stream. The last `Date.now` value and the
last `performance.now` value start at 0 at the start of the file and at a chunk with the restart flag.
A restart means entries were lost just before this chunk: the app dropped the stream it kept because it
went over 32 MB.

#### Entries

Each entry starts with one byte: bits 0-2 are the kind, bits 3-7 a small value 0…30; 31 means the
value follows as a varint.

| Kind | Entry | Value | Then |
|---|---|---|---|
| 0 | `Date.now()` returned the same value as the last one, value times | the count | none |
| 1 | `Date.now()` | zigzag of the change from the last `Date.now` value | none |
| 2 | `performance.now()`, not in whole microseconds | 0 | f64, the value |
| 3 | `Math.random()` called by the game, value times in a row | the count | none |
| 4 | `Math.random()` called by the app's own code, value times in a row | the count | none |
| 5 | a network message received | the connection number: 1 for the first connection that received anything in this page, 2 for the next … | varint byte length, then the packet as UTF-8 |
| 6 | `performance.now()` in whole microseconds | zigzag of the change, in µs, from the last `performance.now` value | none |
| 7 | a console command run | 0 | varint byte length, then the line as UTF-8, masked as the console echoes it |

A message is the packet string exactly as the game's connection received it (`connRecv`, `$AoH1e`
in v1769098419, `connection.js:763`), before the game handles it, with the parts netlog hides
replaced by `‹redacted›` ([netlog](../features/netlog.md#secrets-are-never-written)). A packet with no
such part is stored byte for byte.

Reads the app's own code makes while it runs its frame hooks, ticks, input handlers and console
commands are left out, because the game never sees them; its random calls are kept as kind 4,
because they move the random sequence on.

### Stock

| Bit | Meaning |
|---|---|
| 0 | the `hooks` feature was on (a hook may change the game's scripts) |
| 1 | the `mods` feature was on (a mod may replace the game's files) |
| 2 | console settings differ from their defaults (listed in `settings`) |
| 3 | the `lobby_task_guard` feature was on: on a private server it changes `RELIABLE_TASK` messages before the game runs them; the file holds them as received |
| 4-7 | reserved, 0 |

A value of 0 is the stock game. Commands are in the stream and as events.

## Filter

The header's filter says who was recorded:

- `all`;
- `only <who>,<who>…` or `except <who>,<who>…`, where each `<who>` is `me`, a slot number, or
  `#` and 16 hex digits: the login hash (as in PLAYER) of the lowercased login or nickname that
  was typed. So the filter matches a PLAYER chunk's login hash when a login was typed, and
  never stores the name.

## Present fields

Bits 0-9 are the record fields of the same bit. Bits 10-12 tell which parts of a field could
be read:

| Bit | Meaning |
|---|---|
| 0-9 | the record field of the same bit can be read |
| 10 | keys: the fire bit can be read |
| 11 | keys: the limp bit can be read |
| 12 | state: the on-the-ground bit can be read |
| 13-15 | reserved, 0 |

A field whose game name `npm run find-names` did not find is not present: its bit is 0, it is
never written, and its value is unknown, not 0.

## Not in the file

What can be computed later from the map and the file is left out: walls, distances, positions
relative to other players or to the map, speeds, accelerations. The map itself is the map id's
file (`data/maps/<map id>.xml`).

## Size

Replay recordings: measured with `npm run smoke` on `jeka01-selfboost` at 60 FPS, singleplayer, 34.6 s,
2080 frames: 279 KB, of which 55 KB is the stream from page load. Without it, about 380 KB a
minute: 270 KB a minute of stream (about 2000 `Date.now` and 500 `performance.now` reads a second)
and the frames. Multiplayer adds the received messages and the other players' records, an estimated
0.5 to 1 MB a minute in all.

At 60 FPS a frame costs 18 bytes (chunk head and FRAME fields), about 1.1 KB a second. A moving
player adds about 10 to 20 bytes a frame (position change, velocity, often aim); a keyframe is
28 bytes with every field.
