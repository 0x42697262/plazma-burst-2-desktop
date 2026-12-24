# The movement log, format v5

The file the `movelog` feature writes ([movelog](../features/movelog.md)): every recorded player's movement
and inputs, once per game frame. A replay recording (`movelog start --replay`) also holds what a replay
needs to run the unmodified game again with the same inputs: the random seed, every clock read, every
received network message, every input event the page got and every console command, in order, with a marker
for the task each of them belongs to (version 4), the page's storage at page load (version 4), whether the page
ran in a fresh session and what was copied into it (version 5) and the state at its start (the game save,
difficulty, settings, which features were on). This page is the source
of truth for the format; the writer and the reader in `src/features/movelog/domain/` follow it.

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
| text | 1 + n | varint byte length n, then n bytes of UTF-8 (version 3) |
| long string | 4 + n | u32 byte length n, then n bytes of UTF-8 (version 3) |
| exact | 1 to 9 | a double, stored so it reads back bit for bit, as a change from a base value the field names (0 when none); see [Exact numbers](#exact-numbers) |

### Exact numbers

A varint `h`, then:

| `h` | Value |
|---|---|
| even | base + unzigzag(h / 2): the value minus the base is a whole number of at most 2^50, and adding it back gives the value exactly (not −0) |
| h mod 4 = 1 | both the value and the base are float32 values: the value's float32 bit pattern is the base's plus unzigzag((h − 1) / 4) |
| 3 | an f64 follows: the value |

Mouse coordinates are whole pixels at a pixel ratio of 1 and float32 values otherwise, so a move costs
one or two bytes a coordinate.

## File

| Bytes | Value |
|---|---|
| 5 | magic, ASCII `PB2ML` (Plazma Burst 2 movement log) |
| 1 | format version, u8 = 5 |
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
| 8 | START | replay recordings only (version 3): once, after the stream from page load and before the first FRAME |
| 9 | PAGE | replay recordings only (version 4): once, right after REPLAY: the state at page load |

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

Version 2 adds the chunks below; version 3 adds input entries to the stream, the START chunk and four
fields at the end of REPLAY, and stores repeated `performance.now` values more compactly; version 4 adds task
markers to the stream (tags 18 to 24) and the PAGE chunk; version 5 adds the session fields at the end of PAGE,
resource markers 11 to 19, observed bits 11 to 14, and stores a `blob:` URL as `blob:` alone. A version 5
reader reads versions 1 to 4: a version 4 PAGE chunk ends after its storage, a version 2 REPLAY chunk ends
after `settings`, and a version 3 file has no PAGE chunk and no task markers. A recording made without `--replay` has neither, and is a version 1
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
| features | long string | version 3: the features that were on, ids sorted, joined by `,` |
| capabilities | long string | version 3: the capabilities that were on (their feature on too), ids sorted, joined by `,` |
| setting owners | long string | version 3: for each key in `settings`, `key=owner`, where the owner is the capability (or, without one, the feature) the setting belongs to; joined by `; ` |
| binds | long string | version 3: the console key binds, `key=command` joined by `; `, keys sorted; a held, pass or toggle bind's key ends in `:hold`, `:pass` or `:toggle` |

A setting whose owner is in neither list was inert: its feature or capability was off, so nothing read it.
`movelog info` and `movelog dump` list those as inert settings.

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

Read the entries of every STREAM chunk in file order as one stream. The last `Date.now` value, the last
`performance.now` values (whole microseconds, tenths, any), the last mouse position and the last game
pointer start at 0 (or none) at the start of the file and at a chunk with the restart flag.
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
| 2 | `performance.now()` in 100 µs steps with float noise (version 3) | 1 | varint zigzag of the change in tenths of a millisecond from the last such value, then varint zigzag of the noise in units of the last place of the tenths value: value = t / 10 + n × ulp(t / 10), where ulp is 2^(exponent − 52) |
| 2 | `performance.now()` returned the same value as the last `performance.now` read, value − 1 times (version 3) | 2 or more | none |
| 3 | `Math.random()` called by the game, value times in a row | the count | none |
| 4 | `Math.random()` called by the app's own code, value times in a row | the count | none |
| 5 | a network message received | the connection number: 1 for the first connection that received anything in this page, 2 for the next … | varint byte length, then the packet as UTF-8 |
| 6 | `performance.now()` in whole microseconds | zigzag of the change, in µs, from the last `performance.now` value | none |
| 7 | a tagged entry: the value is the tag, see [Tagged entries](#tagged-entries) | the tag | per tag |

A message is the packet string exactly as the game's connection received it (`connRecv`, `$AoH1e`
in v1769098419, `connection.js:763`), before the game handles it, with the parts netlog hides
replaced by `‹redacted›` ([netlog](../features/netlog.md#secrets-are-never-written)). A packet with no
such part is stored byte for byte.

#### Tagged entries

Kind 7. Tag 0 is a console command, as in version 2: a text, the line masked as the console echoes it.
Tags 1 to 17 are input events (version 3), noted the moment the page got it, before the game's own
listeners. Tags 18 to 24 are task markers (version 4), see [Task markers](#task-markers). Except the game
pointer, each input event starts with two bytes:

| Field | Type | Meaning |
|---|---|---|
| flags | u8 | bit 0 Shift, 1 Ctrl, 2 Alt, 3 Meta (held, for key, mouse and wheel events); bit 4 synthetic (`isTrusted` false); bit 5 the app kept it from the game (see below); bit 6 redacted (the text parts are empty) |
| target | u8 | 0 window, 1 document, 2 body, 3 a canvas, 4 a text field (`INPUT`, `TEXTAREA`, content-editable), 5 another element, 6 an element of the app's own UI, 7 none |

| Tag | Event (DOM type) | Then |
|---|---|---|
| 1, 2 | key down, key up (`keydown`, `keyup`) | u8: bits 0-1 `location`, bit 2 `repeat`, bit 3 `isComposing`; varint `keyCode`; varint `which`; text `code`; text `key` |
| 3 | pointer move (`pointermove`) | mouse fields |
| 4, 5, 6, 7 | mouse down, mouse up, click, context menu (`mousedown`, `mouseup`, `click`, `contextmenu`) | mouse fields |
| 8 | wheel (`wheel`) | mouse fields, then u8 `deltaMode`, exact `deltaX`, `deltaY`, `deltaZ` |
| 9, 10 | focus, blur (`focus`, `blur`, any element or the window) | none |
| 11 | visibility (`visibilitychange`) | u8: 0 visible, 1 hidden, 2 other |
| 12 | pointer lock (`pointerlockchange`) | u8: the target kind of `document.pointerLockElement`, 7 when none |
| 13 | view: once when the tap starts, then on `load` and every `resize`, before the game's `onresize` | exact `innerWidth`, `innerHeight`, `devicePixelRatio`, `document.body.clientWidth`, `clientHeight`, `scrollX`, `scrollY` |
| 14 | game pointer: the game's `mouseX`, `mouseY` (stage pixels, 0…800 and 0…400) at this frame, a check of the mapping from page to stage; written at a recording's first frame and every 60 frames after, when it changed. No flags or target | exact x, exact y, each from the last game pointer |
| 15, 16 | mouse over, mouse out (`mouseover`, `mouseout`) | mouse fields |
| 17 | text input (`input`) | text: the field's value |

Mouse fields:

| Field | Type | Meaning |
|---|---|---|
| bits | u8 | bit 0 `pageX`/`pageY` follow (they differ from `clientX`/`clientY`); bit 1 `movementX`/`movementY` follow (not both 0) |
| button | varint | zigzag of `button` (−1 for a move) |
| buttons | u8 | `buttons` |
| clientX, clientY | exact | from the last mouse event's `clientX`, `clientY` |
| pageX, pageY | exact | when bit 0: from this event's `clientX`, `clientY` |
| movementX, movementY | exact | when bit 1 |

The game reads `pageX`/`pageY` while the pointer is free and `movementX`/`movementY` while it is locked
(`main.js:1340-1369` in v1769098419), and maps them to the stage with the scale and offset its
`onresize` computes from `innerWidth` and `innerHeight` (`main.js:859-897`); the view entries and the
START chunk hold those.

**Redacted.** A key or text input event whose target is a password field or the app's own UI (the
console's input) keeps no text: `code`, `key` and the value are empty and `keyCode` and `which` are 0.
Console commands are in the stream as commands.

**The app kept it from the game.** The tap's listeners are the first ones on the window, in the capture
phase. Once the console has started, a second listener on the document, added after the console's and
the features' own, clears bit 5 when an event reaches it; an event the app stopped before (a bound key,
the console's hotkey, a held mouse bind, free camera's drag) keeps bit 5. Events whose target is the
window (window focus and blur, `resize`) never have it. Events before the console started never have it.

Reads the app's own code makes while it runs its frame hooks, ticks, input handlers and console
commands are left out, because the game never sees them; its random calls are kept as kind 4,
because they move the random sequence on.

#### Task markers

Version 4. A marker says which task the page runs; every entry after it, up to the next marker, belongs to
that task. The tap script notes them at the page's scheduling points, before any game script runs: it
replaces `requestAnimationFrame`, `setTimeout`, `setInterval`, `fetch`, the `Response` body readers
(`arrayBuffer`, `text`, `json`, `blob`, `bytes`, `formData`), `decodeAudioData`,
`EventTarget.prototype.addEventListener` and `removeEventListener`, and (version 5) `SubtleCrypto.digest`,
`Clipboard.readText` and `writeText`, the `Blob` readers (`text`, `arrayBuffer`, `bytes`) and the
`RTCPeerConnection` steps (`createOffer`, `createAnswer`, `setLocalDescription`, `setRemoteDescription`,
`addIceCandidate`, `getStats`), and the `on…` handler properties of the
window, `Document`, `HTMLElement`, `HTMLBodyElement`, `HTMLMediaElement`, `XMLHttpRequest`, `WebSocket`,
`RTCDataChannel`, `RTCPeerConnection`, the IndexedDB requests, transactions and databases, `FileReader`,
`MessagePort`, `Worker` and the audio context and sources. Each replacement calls the original with the same
arguments and returns its value: the game gets the same ids, the same promises and the same `this`. A
callback the game hands over is called through a wrapper that writes the marker, calls it and returns what
it returns; an `on…` property and `removeEventListener` give the game back the function it set.

When a marker is written:

- **A callback starts** (an animation frame, a timer, an event listener or `on…` handler) while no other
  observed callback runs. A callback called from inside another one (an event the game dispatches itself, a
  `focus()` that fires `focus`) is part of the running task and gets no marker.
- **The listeners of one event** are one task: the marker is written for the first listener of that event
  object; the next listeners add none, unless a continuation came in between.
- **An input event** (tags 1 to 17) noted while no observed callback runs starts its own task: it is the
  marker, and the game's listeners for that event add none. Noted while a callback runs, it is part of that
  task (it fired from inside it).
- **An asset arrives** (`fetch` answered, a body read, a sound decoded) **or another promise the game waits for
  settles** (version 5: a digest, a clipboard read or write, a blob read, a peer connection step): a resource
  marker is written as the promise settles, before the game's own `await` or `then` continues. The tap adds its reaction to the
  promise the browser returned before handing that promise to the game, so its reaction runs right before
  the game's and the game's continuation is not delayed.
- **An entry comes when no observed callback runs:** a script marker when the page is evaluating a script
  element (`document.currentScript`) other than the last one marked; a continuation marker when an observed
  callback ended since the last marker.
- **The app's own callbacks** (registered by the app's code: the first frame of the caller's stack that is
  not the tap script is under `/__dev/`, or is code typed in DevTools) get their marker only when an entry
  follows in their task, with the app bit set. A console tick that only reads in tool time writes nothing.

| Tag | Marker | Then |
|---|---|---|
| 18 | animation frame callback | varint: zigzag(id − the last animation frame id) × 2 + app, where id is the handle `requestAnimationFrame` returned |
| 19 | `setTimeout` callback | varint: zigzag(id − the last timer id) × 2 + app, where id is the handle `setTimeout` returned; varint delay: the timeout as the browser takes it (whole ms, at least 0) |
| 20 | `setInterval` tick | as 19, for the handle `setInterval` returned |
| 21 | continuation: entries after an observed callback returned, with no new marker: its promise continuations and microtasks, or a task the tap does not observe | none |
| 22 | script: the page evaluates a script element | varint: its index in `document.scripts` + 1 (0 not found); text: its `src` as a path (see below), empty for an inline script |
| 23 | resource: an asset arrived | see below |
| 24 | event: another event delivered to a listener or `on…` handler | u8 target kind (below), u8 flags (bit 0 app), text: the event's `type` (an `on…` handler called with no event object, as `window.onerror`, gives the property's name without `on`); for an IndexedDB request's `success`: u8 result kind (0 none, 1 blob, 2 bytes, 3 text, 4 other), varint size + 1 (0 unknown) |

The last animation frame id and the last timer id start at 0 at the start of the file and at a chunk with the
restart flag.

Resource marker:

| Field | Type | Meaning |
|---|---|---|
| what | u8 | 1 `fetch` answered (headers), 2 a body read finished, 3 a fetch or body read failed, 4 an image loaded, 5 an image failed, 6 a sound or video element event, 7 an `XMLHttpRequest` `load`, 8 an `XMLHttpRequest` `error`, `timeout` or `abort`, 9 `decodeAudioData` finished, 10 it failed; version 5: 11 `crypto.subtle.digest` finished, 12 it failed, 13 `navigator.clipboard.readText` answered, 14 `writeText` finished, 15 either failed, 16 a `Blob` read finished, 17 it failed, 18 an `RTCPeerConnection` step finished, 19 it failed |
| flags | u8 | bit 0 app: the app's code asked for it; bit 1 the URL had a query string, which is not stored |
| path | text | the URL without its query and fragment: relative to the page's folder when under it (`flash_export/guns.png`), else origin and path; a `data:` URL keeps only `data:` and its media type; a `blob:` URL keeps only `blob:` (version 5; its id is random in every run); empty for 11 to 19 |
| size | varint | bytes + 1, 0 unknown: for 1 the `Content-Length` header; for 2 the body's bytes (UTF-8 bytes for text); for 7 the response's; for 9 and 10 the encoded sound's; for 11 the hashed data's; for 13 the text read (UTF-8); for 14 the text written; for 16 the result's |
| arrival | f64 | `performance.now()` when it arrived, read with the original function: not a game read, not in the counts |
| detail | text | for 2 and 3 the body reader's name (`text`, `arrayBuffer` …); for 6 the event type (`loadeddata`, `canplaythrough`, `error` …); for 8 the event type; for 11 the algorithm (`SHA-256`); for 13 the text the game read, empty when the app's code read it; for 15, 16, 17, 18 and 19 the method's name |
| width, height | 2 × varint | for 4 only: `naturalWidth`, `naturalHeight` |

Event target kinds: 0 window, 1 document, 2 element, 3 image, 4 sound or video element, 5 `XMLHttpRequest`,
6 `WebSocket`, 7 `RTCDataChannel`, 8 `RTCPeerConnection`, 9 IndexedDB request, 10 IndexedDB transaction,
11 IndexedDB database, 12 `FileReader`, 13 `MessagePort`, 14 `Worker`, 15 audio context or node, 16 other.

Not observed, so their entries fall under a continuation or the last marker: promises the tap did not hand
out, `queueMicrotask`, a string passed to `setTimeout`, handlers written as HTML attributes, and the app's
module scripts (`document.currentScript` is null for them). A promise continuation whose promise the tap did
not hand out follows a continuation marker or the last resource marker.

### Stock

| Bit | Meaning |
|---|---|
| 0 | the `hooks` feature was on (a hook may change the game's scripts) |
| 1 | the `mods` feature was on (a mod may replace the game's files) |
| 2 | console settings differ from their defaults (listed in `settings`) |
| 3 | the `lobby_task_guard` feature was on: on a private server it changes `RELIABLE_TASK` messages before the game runs them; the file holds them as received |
| 4 | console key binds are set (version 3; listed in `binds`): a bound key may be kept from the game |
| 5-7 | reserved, 0 |

A value of 0 is the stock game. Commands are in the stream and as events.

### START (type 8)

The state at the recording's first frame, so a replay can begin there. Version 3; written right after
the stream from page load, before frame 0.

| Field | Type | Meaning |
|---|---|---|
| kind | u8 | 0: the recording started at a level start (the first frame of a level, or of a round restart); 1: it started mid-level (`--now`), so it cannot be replayed from its start |
| page frame | u32 | the console's frame count since it started (its `ENTER_FRAME` hook), at this frame |
| random calls | f64 | `Math.random()` calls in this page so far, the game's and the app's |
| Date.now reads | f64 | `Date.now` reads noted in the stream so far (since page load, or since its last restart) |
| performance.now reads | f64 | the same for `performance.now` |
| stream bytes | f64 | the stream's length so far: the stream before this point is the STREAM chunks of frame 0xFFFFFFFF |
| difficulty | u8 | 0 unknown, 1 easy, 2 normal, 3 hard, 4 impossible: from `LOW_HPS` and the names `difficultyEasy`, `difficultyHard` ([find-names](../operations/find-names.md)) |
| multiplayer | u8 | 1 in a multiplayer match (the game's `mp`) |
| map hash | 32 bytes | SHA-256 of the level's map text as the game holds it (`mapText`) |
| map bytes | u32 | its length in UTF-8 bytes |
| game settings | long string | JSON, keys sorted: the game's globals the simulation and input read (`UNLIMITED_SCREEN_REFRESH_RATE`, `FRAME_INTERPOLATION`, `CUSTOM_FPS_LIMIT`, `RENDER_RESOLUTION`, `SPRITE_DETAILS`, `LOCK_CURSOR`, `CURSOR_SENSITIVITY`, `MOUSE_WHEEL`, `OVERSCROLL`, `VIOLENCE`, `QUICK_SAVE_ENABLED`, `CAMPAIGN_ABILITY`, `LOW_HPS`, `LEVEL_POINTER`, `SCREEN_FADE_EFFECTS`, `gravity`, `system_non_stop`) and, by their find-names key, `fpsChoice`, `lowPhysics`, `zoom`, `mp`, `customMap`, `mapId`, `difficultyEasy`, `difficultyHard`. A global the build lacks is left out |
| view | 8 × f64 | `innerWidth`, `innerHeight`, `devicePixelRatio`, the game canvas's `width`, `height`, its `style.left`, `style.top` in pixels and the scale of its `style.transform`: the stage scale and offset the game maps the pointer with |
| pointer lock | u8 | the target kind of `document.pointerLockElement`, 7 when none |
| game pointer | 2 × f64 | the game's `mouseX`, `mouseY` |
| storage count | u16 | |
| storage | … | per item: name string, flags u8 (bit 0 secrets hidden, bit 1 not kept, bit 2 a cookie: version 4, PAGE only), byte length u32 of the stored text, long string text |

Storage: the game reads its save from `localStorage` `plazma_burst2` (`SharedObject.getLocal`,
`frame1.js:457`, `flash.js:4047-4060`). It is kept in full, with the value of `first_login_proof` replaced
by `‹redacted›` (bit 0) when it has one. Every other `localStorage` key is listed by name and length with
bit 1 and no text: the app's own settings, and in the Sad Burst clients keys that may hold a saved login.
Not stored: the sprite sheet cache in IndexedDB (`localforage`, `spritesheets.js:2320`), which only holds
pictures, and the `login` and `password` cookies (`flash.js:12-13`). In a fresh session (version 5, see PAGE)
both are empty at page load.

### PAGE (type 9)

The state at page load, so a replay from page load starts from the same storage. Version 4; written right after
REPLAY. The tap script takes it when it starts, before any game script.

| Field | Type | Meaning |
|---|---|---|
| time origin | f64 | `performance.timeOrigin` |
| Date.now | f64 | `Date.now()` when the tap started, read with the original: not in the stream |
| performance.now | f64 | `performance.now()` at the same time |
| path | string | `location.pathname` of the page (no query): the anti-tamper scan and the client's behavior depend on it |
| observed | u32 | which scheduling points the tap wraps: bit 0 animation frames, 1 timeouts, 2 intervals, 3 event listeners, 4 `on…` handlers, 5 `fetch`, 6 response bodies, 7 audio decoding, 8 scripts, 9 app callers told apart by the stack, 10 reserved; version 5: 11 `crypto.subtle.digest`, 12 the clipboard, 13 `Blob` reads, 14 `RTCPeerConnection` steps |
| storage count | u16 | |
| storage | … | as in START: `localStorage` `plazma_burst2` (the save the game reads at `frame1.js:457`) in full with `first_login_proof` hidden; `debug` (read by `libs/simplepeer.min.js`) in full; every other `localStorage` key by name and size (bit 1); every cookie the page can read by name and size (bits 1 and 2), as the game's `login` and `password` cookies (`flash.js:12-13`) are secrets |

| session flags | u8 | version 5: bit 0 fresh: the page ran in the app's in-memory replay session, emptied of every kind of storage and its cache before this page load, with only the keys below copied in from the normal session ([fresh session](../features/movelog.md#a-fresh-session)); 0 the app's normal session (the dedicated host). Bits 1-7 reserved, 0 |
| page load | varint | version 5: which page load of the fresh session this is, 1 the first; 0 when not fresh |
| copied count | u16 | version 5 |
| copied | count × string | version 5: the `localStorage` keys copied in from the normal session before any script ran: `plazma_burst2` (with `first_login_proof` already `‹redacted›`, so its text in storage above is exactly what the page had), or none when the normal session has no save. Nothing else is copied: no cookie, no other key, no IndexedDB, no cache |
| IndexedDB databases | varint | version 5: how many `indexedDB.databases()` listed, asked when the tap started (before any game script), + 1; 0 unknown (no answer when the chunk was written) |
| Cache Storage caches | varint | version 5: the same for `caches.keys()` |
| service workers | varint | version 5: the same for `navigator.serviceWorker.getRegistrations()` |

The cookies at page load are the storage items with bit 2. A fresh page load has none.

Not stored: the sprite sheet cache in IndexedDB (pictures, `spritesheets.js:2320`); whether each read found
something is in the event markers of its requests (result kind and size). In a fresh session it is empty at
page load (IndexedDB databases 0), so every read finds nothing.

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

Replay recordings, version 3 against version 2, measured on the same scripted run: the app started with
`PB2_FEATURES=+movelog.replay` and driven over the DevTools protocol as `npm run smoke` drives it,
`jeka01-selfboost` from its map file, singleplayer, about 43 s in the level (until the character died),
the mouse moving in whole pixels about 38 times a second, a click every 2 s, a key every 1.5 s:

| | Version 2 | Version 3 |
|---|---|---|
| a minute in the level, without the stream from page load | 211 KB | 182 KB |
| of it, the stream | 148 KB | 108 KB (of which inputs 24 KB) |
| of it, the frames | 62 KB | 61 KB |
| once per file: REPLAY and START | 0.2 KB | 2.3 KB and 7.3 KB (6.7 KB of it the save) |

Version 3 is smaller although it holds every input: in this run 9000 `performance.now` reads took 65 KB as
raw f64 in version 2; read again with the same value about half the time, and otherwise 100 µs steps with
float noise, they take about 2.7 bytes each in version 3 (`Date.now` reads, about 3600 a second here,
are already a byte or less each). A pointer move costs 10 bytes. The stream from page load was about
46 KB.

Version 4 against version 3, measured the same way on one scripted run each (the same driver, 43.2 s in the
level, about 30 frames a second, the mouse moving about 31 times a second, a click every 2 s, a key every
1.5 s, the recording armed in the menu before the level):

| | Version 3 | Version 4 |
|---|---|---|
| a minute in the level, without the stream from page load | 168 KB | 201 KB |
| of it, the stream | 108 KB | 141 KB (of which task markers 28.5 KB) |
| of it, the frames | 60 KB | 60 KB |
| the stream from page load | 45 KB | 120 KB (of which task markers 74 KB) |
| once per file: REPLAY, PAGE and START | 2.3 KB and 7.1 KB | 2.3 KB, 6.7 KB and 7.1 KB |

In the level the markers are almost all animation frames: the game's two `requestAnimationFrame` loops
(`main.js:176-186`, `:1276-1292`) each run once per display frame, about 230 markers a second on this machine,
2 bytes each; the rest were 97 audio `ended` events, 4 timeouts and one fetch. Markers also split runs of equal clock reads, which costs about 5 KB a
minute more. Before the level, most of the markers' 74 KB are the about 1300 asset arrivals (each path, its
size and an 8-byte arrival time); the rest are about 1100 animation frames and 410 timeouts.

At 60 FPS a frame costs 18 bytes (chunk head and FRAME fields), about 1.1 KB a second. A moving
player adds about 10 to 20 bytes a frame (position change, velocity, often aim); a keyframe is
28 bytes with every field. Multiplayer adds the received messages and the other players' records, an
estimated 0.5 to 1 MB a minute in all.
