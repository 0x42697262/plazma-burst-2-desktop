# movelog: the movement recorder

Feature flag `movelog` (on by default; local and server modes, not remote play; needs
`dev_console`). Code: `src/features/movelog/`. The file format: [movelog format](../formats/movelog.md).

Capabilities: `movelog.record` (`movelog`, `movelog start`, `movelog stop`, `movelog mark`, the settings `movelog_auto` and
`movelog_maps`, the per-frame sampling and the `__dev/movelogappend` route) and `movelog.files` (`movelog list`,
`movelog info`, `movelog dump`, `movelog delete` and their routes) and `movelog.replay` (`movelog replay`,
`movelog start --replay`, the random seed and the clock, random and network capture; **off by default**,
see [Replay recordings](#replay-recordings)). Each has its folder under `capabilities/`.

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
| `movelog start --replay` | a replay recording of the next level: also the seed, every clock read, random call count, received message, input event and console command, and the state at the level start ([below](#replay-recordings)) |
| `movelog start --replay --now` | a replay recording from now, in the running level; the file says it cannot be replayed from its start |
| `movelog replay` | the replay capture in this page: seed, first random values, stream size, whether it starts at page load, which scheduling points get task markers |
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

## Replay recordings

A replay recording is complete enough to replay a level or match exactly from page load: run the unmodified
game again from page load with the same seed and storage, run its tasks (animation frames, timers, asset
arrivals, events) in the order the file's task markers give, and feed each task the same clock values,
network messages, input events and commands; or begin at the level start from the state the file holds. The format: [movelog format](../formats/movelog.md#replay-recordings).

To make one:

1. Start the app with the capability on: `PB2_FEATURES=+movelog.replay npm start` (or
   `"movelog.replay": true` in `data/features.json`). It is off by default because it changes how the
   page starts (below): the game runs logged out, in a [fresh session](#a-fresh-session), and progress made
   while it is on is not kept. From then on the page notes everything from page load by itself: there is
   nothing to arm before the level except choosing to record. The terminal says
   `movelog.replay_fresh_session … (page load 1); copied in from the normal session: plazma_burst2 (…)`.
2. In a menu, before the level: `movelog start --replay` (add `--keep` for every next level). It says the
   recording starts at the next level start. Typing it in the menu loses nothing: the file still holds
   everything since page load.
3. Start the level and play. `movelog stop` ends it; leaving the level ends it too.
4. `movelog info 1` shows "Start: at a level start", the difficulty, the save's size, the features on,
   the input counts, the task marker counts, the storage at page load and "Session: fresh, in memory, page
   load 1, copied in: plazma_burst2; at page load 0 cookies, IndexedDB databases 0, Cache Storage caches 0,
   service workers 0". `movelog replay` shows what the page noted so far, which scheduling points it marks
   and the same session line.

Typed while a level runs, `movelog start --replay` says the level is already running and starts at the
next level start (the next level, or the same one started again). `movelog start --replay --now` starts in
the running level, as version 2 did; its START chunk says "mid-level", because the state at its first
frame is not a known starting point.

Reload the page or start soon after it loads if you want a short file: the file holds everything since
page load (the stream a replay from page load needs) as well as the start state.

What the capability does, from app start:

- **Random seed.** Before the first window opens, the main process picks a seed with `crypto.randomInt`
  (a new one each run, never a fixed value) and adds `--random-seed=<seed>` to the renderer's
  `js-flags`, keeping any flags already there (`src/wrapper/start.ts`, `movelogReplayPart`). V8 seeds
  every page's `Math.random` from it, so a fresh page with the same seed returns the same values in the
  same order. The log line `movelog.replay_seeded` names the seed. The header stores it, with the first
  20 values the game got, so a replay can show the seed took. Checked on a real recording: all 20
  values are the first 64-value block of V8's sequence for that seed (Electron's V8 hands the block out
  from its end, Node 26's from its start).
- **Clocks and random calls.** A small script, `dist/page/replay-tap.js`
  (`src/features/movelog/entry/replay-tap.ts`), is the first script of `index.html`, before the game's
  `_strings.js`. It replaces `Date.now`, `performance.now` and `Math.random` with functions that call
  the originals, note the value (or, for `Math.random`, count the call) and return it unchanged. The game
  reads time only through these: `getTimer` is `Date.now()` (`flash.js:3625`), the main loop reads
  `Date.now()` each tick (`main.js:82`) and paces frames by it (`main.js:96`, `:130-140`), and
  `performance.now` feeds the state messages (`libs/flash.js:593`) and the lobby. Its randomness is
  `Math.random()` alone (about 290 call sites, mostly `frame2.js`); no `crypto.getRandomValues` outside
  `libs/simplepeer.min.js`.
- **Network messages.** At console start the capability taps the game connection class's receive
  method (`connRecv`, `connection.js:763`), the one place every lobby, match and peer packet passes
  (`connection.js:375-377`, `:361-368`), the way netlog and the lobby task guard do. Each packet is noted
  before the game handles it, with netlog's redaction.
- **Commands.** Every console line run is noted in the stream and, while recording, as a command event.
- **Input events.** The same script adds listeners on the window, in the capture phase, before any game
  script runs, for `keydown`, `keyup`, `pointermove`, `mousedown`, `mouseup`, `click`, `contextmenu`,
  `wheel`, `mouseover`, `mouseout`, `focus`, `blur`, `input`, `visibilitychange`, `pointerlockchange`,
  `resize` and `load` (`src/features/movelog/adapters/input-capture.ts`). They are passive and only read
  the event: the game gets every event as before. Each event is noted the moment it arrives, so its place
  among the clock reads and the frame it arrives before are in the stream. The values are stored exactly:
  `code`, `key`, `keyCode` (what the game reads, `frame2.js:26131-27778`), `which`, `repeat`, the
  modifiers; `clientX`/`clientY`, `pageX`/`pageY`, `movementX`/`movementY` as doubles, the buttons; the
  wheel's deltas; the window size and pixel ratio on start and every resize. The game's own pointer
  (`mouseX`, `mouseY`) is written every 60 frames as a check, and the start state holds the stage scale and
  offset it maps the pointer with. Keys typed into a password field or the console's own input keep no text.
  An event a console bind, hotkey or free camera kept from the game is marked (format: "The app kept it from
  the game").
- **Tasks (version 4).** The same script also replaces, before any game script runs, the page's scheduling
  points: `requestAnimationFrame`, `setTimeout`, `setInterval`, `fetch` and the `Response` body readers,
  `decodeAudioData`, `addEventListener` and `removeEventListener`, and the `on…` handler properties of the
  window, documents, elements, `XMLHttpRequest`, sockets, data channels, IndexedDB, `FileReader` and audio
  (`src/features/movelog/adapters/task-capture.ts`). Each calls the original and returns its value; a
  callback is called through a wrapper that first writes a task marker: an animation frame with its id, a
  timeout or interval tick with its id and delay, an asset arrival (fetch answer, body read, image, sound,
  decoded audio) with its path, size and arrival time, another event with its type and target, a script
  being evaluated. Every clock read, random call, message and input after a marker belongs to that task;
  reads after a callback returned (its promise continuations) get a continuation marker. The app's own
  callbacks (the console's ticks, its saves, the recorder's posts) are told apart by the caller's script and
  are marked only when they put something in the stream ([format](../formats/movelog.md#task-markers)).
  Version 5 also marks the answers of `crypto.subtle.digest` (the game hashes each sprite sheet's text,
  `spritesheets.js:2350`), the clipboard (`navigator.clipboard` `readText`, `writeText`: the game's text
  field and match settings, `frame2.js:27146-27170`, `screens/MPCreateMatch.js:456-470`), `Blob` body reads
  (`text`, `arrayBuffer`, `bytes`: `flash.js:4188`, `libs/socket.io.min.js`) and the `RTCPeerConnection`
  steps (`createOffer`, `createAnswer`, `setLocalDescription`, `setRemoteDescription`, `addIceCandidate`,
  `getStats`: `libs/simplepeer.min.js`, peer-to-peer matches), each right before the game's continuation.
- **Page load (version 4).** When the script starts, before any game script, it keeps the page's storage:
  the save (`localStorage` `plazma_burst2`, the login proof hidden) and `debug` in full, other keys and the
  cookies by name and size only (the `login` and `password` cookies are secrets), the time origin and the
  path. The PAGE chunk holds them, so a replay from page load starts from the save the game read. Version 5
  adds whether the page ran in a fresh session, its page load number, what was copied in, and what the
  script found at its start: the cookies, and (asked at once, answered a moment later) the IndexedDB
  databases, Cache Storage caches and service workers.
- **Start state.** At the frame the recording starts, the START chunk holds the game save
  (`localStorage` `plazma_burst2`, with `first_login_proof` hidden; other `localStorage` keys by name and
  size only), the difficulty, the game's settings globals, the map text's SHA-256, the view and stage
  scale, the pointer lock, the game pointer, the console's frame count and the stream's counters (random
  calls, clock reads, bytes) at that point.
- **Features.** The REPLAY chunk lists the features and capabilities that were on, which feature each
  changed console setting belongs to, and the key binds, so `movelog info` can list the settings that were
  inert because their feature was off.

### A fresh session

Version 5. With `movelog.replay` on, the game window does not use the app's normal browser session. The
app makes, for the client being played, an in-memory session (an Electron partition named
`movelog-replay-<client>` without the `persist:` prefix, its HTTP cache off) that is never written to disk
(`src/features/movelog/adapters/fresh-session.ts`, wired in `src/wrapper/client-runtime.ts`). Before every
page load of the game window (every main-frame navigation that is not a change of the `#` part: the first
load, a reload, Play again from the server list), the app:

1. empties that session: every kind of storage (cookies, `localStorage`, IndexedDB, Cache Storage, service
   workers, file systems, shader cache) and its cache;
2. reads the save from the normal session: a hidden window in the normal session (the default session, or
   the Sad Burst clients' own partition) loads an empty page of the game's origin, `__dev/movelogblank`
   (served only with the capability on; no script runs in it), and reads `localStorage` there; it is closed
   again at once, and gives up after 10 s;
3. serves the page with an inline script before the tap script and every game script:
   `localStorage.clear()`, then the copied keys.

**What is copied in:** `plazma_burst2` alone, the game's save and the only key the game reads
(`SharedObject.getLocal`, `flash.js:4047-4060`, opened at `frame1.js:457`; Sad Burst 2 uses the same key),
with the value of `first_login_proof` replaced by `‹redacted›`. The game only writes that value
(`libs/flash.js:7520-7531`) and sends it only with a save upload, which needs a login; hidden before the
page gets it, the save in the PAGE chunk is byte for byte the save the page read. **Not copied:** cookies (the
`login` and `password` cookies above all), every other `localStorage` key (the console's `pb2dev_kv`, Sad
Burst 2's `auth_token` and remembered login), the sprite-sheet cache in IndexedDB and the HTTP cache. The
console's settings and binds come from `data/dev-overrides.json` as before.

**Why.** With a login cookie in the session (even with the `login` feature off) the page asks
`https://www.plazmaburst2.com/pb2/server.php` for the account's network save at start (`flash.js:12-13`,
`frame1.js:205-233`) and copies the answer into its save (`frame1.js:294-345`); a filled sprite-sheet cache
(`spritesheets.js:2320-2420`) sends the page another way. Neither answer is in the file, and recording them
would put account data into it. With no cookie, `frame1.js:207` takes the logged-out branch and asks
nothing, and the save upload (`frame1.js:394-417`, checked at `:404`) is skipped; with an empty cache, every sprite sheet misses,
is hashed (`crypto.subtle.digest`), drawn and stored again, the same way every time.

**What changes while it is on:**

- **Logged out.** The game window gets no cookie and no account script: on the official server you play
  as a guest, and the Sad Burst clients start logged out. The `login` feature's accounts and the server
  list's cookie handling still work on the normal session, which the game window no longer uses. In
  multiplayer the game sends the save's `first_uid` at the lobby login, as a logged-out game does.
- **Progress is not kept.** What the game saves while it is on stays in the in-memory session: the next
  page load empties it, and quitting the app drops it. Nothing goes back to the normal session: its save,
  cookies, IndexedDB and caches stay as they were. The app's own files (console settings, maps, netlogs,
  movelogs) are written as before. To keep progress, play with the capability off.
- **Requests.** Everything the page loads from the game's folder and `__dev/` is served by the app from
  disk, in the fresh session as in the normal one. Measured on 2026-12-24 (v1769098419, singleplayer,
  `jeka01-selfboost` from its map file, a page load and a reload, about 12 s in the level each): two requests
  left the app, both the game's own and both sent with no cookie (the in-memory session's cookie jar was
  empty after the level): at page load `GET https://www.plazmaburst2.com/cdn-cgi/challenge-platform/scripts/jsd/main.js?ray=…`
  (a Cloudflare script inlined into the downloaded `index.html`), and about 7 s into a level
  `POST https://www.plazmaburst2.com/h5/index.php?action=report_error`, the game's performance report
  (average frame times and the canvas size, `main.js:120-135` → `libs/errors.js:75-127`). No `server.php`
  request and no network message. Before each page load the hidden window asks `__dev/movelogblank` in the
  normal session; the app answers it. Multiplayer adds the lobby's socket.io connection.
- **The same path every time.** In that run both page loads started with 0 cookies, 0 IndexedDB databases,
  0 caches and 0 service workers; both recordings hold the same 964 asset markers (fetch answers, body
  reads, image loads, digests) with the same paths, 11 sprite-sheet cache reads that found nothing, 11
  SHA-256 digests and 380 decoded sounds; only the order of parallel arrivals differs, which the markers
  hold.
- **Not fresh:** the dedicated host (`npm run p2p-host`) keeps its normal, logged-in session; its PAGE chunk
  says the session was not fresh. A page whose old document wrote to storage after the emptying and before
  the new one started would show it in the PAGE chunk's counts.

The terminal logs `movelog.replay_fresh_session` at each page load (its number and the copied keys' sizes),
and `movelog.replay_copy_failed` when the save could not be read: the page then starts with no save.

Why the script comes first: the game keeps its own copy of `Date.now` in an `ENTER_FRAME` check that
reloads the page when `Date.now` is no longer that function (`frame2.js:27725-27752`; on in
multiplayer on the `/h5/` page). Installed before any game script, the copy the game keeps is the
noting one, and it never changes. The integrity scan only covers functions that are enumerable
properties of `globalThis` and `$ММ` (`main.js:1062-1082`), not `Date`, `performance` or `Math`. The
replaced `requestAnimationFrame`, `setTimeout`, `setInterval` and `fetch` are such properties: the scan,
which starts at `window.onload` (`main.js:1140`), stores their source as it finds it and later compares it
with their source again (`main.js:985`); the tap never replaces them a second time, so the two match.
The `on…` properties read back as the function the game set, so the scan sees the game's own `onload` and
`onerror`. Checked: a 43 s singleplayer run on the `/h5/` page, where the scan runs, did not reload. The tap
adds no global: the page finds it through a `Symbol.for` key on `Math`, which `for … in` never lists.

What it holds and does not:

- **It holds other players' data.** Received messages carry other players' nicknames, chat, positions
  and match details. Only the parts netlog hides are hidden: passwords in `AUTHENTICATE`, `JOIN_MATCH`
  and `CREATE_MATCH`. It also holds your game save (its `first_login` included, the login proof hidden)
  and what you typed into the game's chat, and the text the game pasted from the clipboard (its Ctrl+V; a
  paste by the app's own code keeps only its size). Share a replay recording as you would a netlog.
- **The app's own clock reads are left out** while it runs its frame hooks, ticks, input handlers and
  commands (`src/console/kernel/core/tool-time.ts`); its random calls are counted apart (kind 4), because
  they move the sequence on. Reads by the app's code outside those (a `fetch` answer, the page core's
  start) are noted as the game's.
- **Not noted:** `new Date()` with no argument reads the clock without `Date.now` (`frame2.js:13377`,
  the month for the seasonal look, at load; `actions.js:4658`); the first `Date.now` value of the stream
  is milliseconds from it. `requestAnimationFrame` timestamps are not read by the game (its loops,
  `main.js:176-186`, `:1276-1292`, take none), so the markers do not hold them. Asset bodies and server
  answers are not stored, only their path, size and arrival: the game's own files are the same for the same
  build. Promise continuations of promises the tap did not hand out, `queueMicrotask` and handlers written as
  HTML attributes have no marker of their own.
- **Promise rejections:** the tap's reaction to a `fetch`, body read or `decodeAudioData` promise handles a
  rejection, so a failure the game leaves unhandled no longer raises `unhandledrejection`.
- **Stock or not:** the REPLAY chunk says whether hooks, mods and the lobby task guard were on, which
  console settings differ from their defaults and whether key binds are set, and lists every feature and
  capability that was on; commands are in the stream.
- **Not noted:** which game element a hover or a click on the game's own HTML (menus, chat) hit: only its
  kind (body, canvas, text field, other element). Typed text in a game text field is in the `input` events;
  composition (IME) events are not.
- **Memory:** the page keeps the stream since page load, up to 32 MB (about an hour and a half of
  singleplayer). Past that it starts again: `movelog replay` says the stream was cut, a recording made
  after that says it does not start at page load, and one being made gets a restart flag.

Size: about 200 KB a minute in singleplayer with the mouse moving (measured; version 3 took 168 KB in the
same run, the task markers add about 30 KB, [format](../formats/movelog.md#size)), plus the stream from page
load (about 120 KB in that run, 45 KB in version 3) and 16 KB for the page and start state; an estimated
0.5 to 1 MB a minute in a full match.

## Turning it off

`PB2_FEATURES=-movelog`: no `movelog` command, no settings, nothing sampled, the routes answer 404.
`-movelog.record` keeps reading earlier recordings; `-movelog.files` keeps recording.
`movelog.replay` is off unless turned on; off, the app adds no seed, `index.html` gets no tap script,
nothing is tapped, there is no `movelog replay` command (`movelog` prints its usage) and
`movelog start --replay` is refused; the game window
uses the normal session, logged in as before, and `__dev/movelogblank` answers 404.
