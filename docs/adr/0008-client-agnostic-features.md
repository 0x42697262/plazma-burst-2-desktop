# 0008. Features do not know which game client runs them

Date: 2026-12-05. Status: accepted.

## Context
The app plays three game clients: the official game, Sad Burst 2 and Sad Burst 2 (official
servers, erich5). Until now a client difference was data: a name in the client's names file
(`data/names*.js`, written by find-names) or a row of the client table (`CLIENT_DETAILS` in
`src/shared/clients/keys.ts`). Features reached the game through `src/console/kernel/game/`
and never asked which client was running.

Pull request #8 made `fly sweep` choose its aim method by client id
(`PAGE_CLIENT.id === CLIENT.sadburstErich5`). On erich5 it replaced the game's character
update function for as long as you swept. That function swap is what the erich5 anti-tamper
scan reports: it saves `toString()` of every global function and compares it every tick. The
pull request also kept the sweep's list of needed names in the shared client file, and added a
test file for one client inside the movement feature.

## Decision
- **R1.** Code in `src/features/` never compares the client id (`PAGE_CLIENT.id`, `CLIENT.*`)
  to choose behavior.
- **R2.** A client difference is data: a name in the names file, or a field of
  `CLIENT_DETAILS`.
- **R3.** When a client works differently, the difference is bridged below the features, in
  this order:
  1. A client adapter: one typed operation the features call, with one implementation per
     client, chosen by the client table. It writes game data only (variables, properties,
     getters on game objects).
  2. A load-time patch, typed and tested against the downloaded game, applied by the hooks
     patch engine before the game runs. Only when an adapter cannot reach the difference.
  3. None: the feature is not available on that client and says so.
- **R4.** Built-in code never replaces a game function or adds a global at runtime.
- **R5.** A list of names a feature needs is not client data: it lives in the feature's own
  folder, or in `src/shared/names/` when the wrapper or the tools read it too. Feature tests
  use the fake game's names and stay client-free; what differs per client is tested where it lives:
  find-names (each client's code) and client adapters.

## Rejected
- **Branches on the client id inside features.** Every client difference spreads into
  every feature that meets it, and features stop being testable on their own.
- **Bundled hooks as client shims.** They work, but have no types, weaker tests, and split
  one feature between `src/` and `hooks/`. Hooks stay the players' tool for their own mods.
- **A registry of the names each feature needs, read by find-names and game_setup.** It is
  the clean form of R5, but new plumbing; it waits until a second feature needs it. For now
  the sweep's list is in `src/shared/names/keys.ts`, read by movement, find-names and
  game_setup.

## Consequences
- `native-input.ts` is removed; `fly sweep` uses the aim getter on every client.
- The sweep's names list moves from `src/shared/clients/` to `src/shared/names/`.
- `fly-sadburst.test.ts` is removed: with no client branch, `fly.test.ts` covers every
  client, and `src/tools/find-names/sweep.test.ts` covers each client's names.
- Client adapters (`src/clients/<client>/`) are added only when a client difference needs
  one.
