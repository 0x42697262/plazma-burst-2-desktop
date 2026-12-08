# Documentation

## Architecture
- [principles.md](architecture/principles.md): the rules this codebase follows (hard rules, layers, testing, docs)
- [layers.md](architecture/layers.md): source tree, layers inside a feature, wiring, build
- [feature-flags.md](architecture/feature-flags.md): the feature catalog, override order, adding a feature

## Decisions
- [0001 TypeScript with esbuild](adr/0001-typescript-esbuild.md)
- [0002 Layered feature flags, read-only at runtime](adr/0002-feature-flags-layered.md)
- [0003 One folder per feature](adr/0003-feature-modules.md)
- [0004 Versioned local files](adr/0004-versioned-local-files.md)
- [0005 Editions, and a page core apart from the dev console](adr/0005-editions-and-page-core.md)
- [0006 Capabilities: one flag per command, inside feature folders](adr/0006-capabilities.md)
- [0007 Server editions: a lobby server and its web client, released as one bundle](adr/0007-server-editions.md)
- [0008 Features do not know which game client runs them](adr/0008-client-agnostic-features.md)

## Features
- [hooks.md](features/hooks.md): changing the game's scripts as they are served
- [hooks-reference.md](features/hooks-reference.md): the hooks API
- [binds.md](features/binds.md): `binds`, key binds and keyname
- [cert-pinning.md](features/cert-pinning.md): `cert_pinning`
- [client-sadburst.md](features/client-sadburst.md): `client_sadburst`, `client_sadburst_erich5`, the Sad Burst 2 clients and how the clients are kept apart
- [dev-console.md](features/dev-console.md): `dev_console` and `console_core`, the console itself
- [console-autocomplete.md](features/console-autocomplete.md): `console_autocomplete`, the console's suggestions and Tab
- [fingerprint.md](features/fingerprint.md): `fingerprint`, keeping and running the main server's fingerprinter
- [game-setup.md](features/game-setup.md): `game_setup`, downloading and updating the game
- [map-bot.md](features/map-bot.md): `map_bot`, the lobby server's maps from the official lobby
- [map-update.md](features/map-update.md): `map_update`, an admin downloads a saved map again
- [web-client.md](features/web-client.md): `web_client`, the game in a browser for this server only
- [fps.md](features/fps.md): `fps`, the game's FPS, physics quality and logic
- [free-camera.md](features/free-camera.md): `freecam`, move the view without moving your character
- [game-chat.md](features/game-chat.md): `game_chat`, the game's own chat commands
- [guns.md](features/guns.md): `guns`, the gun list, give and drop
- [weapon-swap.md](features/weapon-swap.md): `weapon_swap`, `gunswap` and `autodefib`
- [js-eval.md](features/js-eval.md): `js_eval`, running JavaScript in the page
- [lobby-task-guard.md](features/lobby-task-guard.md): `lobby_task_guard`, no code from a private server's lobby
- [login.md](features/login.md): `login`
- [diagnostics.md](features/diagnostics.md): `diagnostics`, crash and error reports
- [map-cache.md](features/map-cache.md): `map_cache`, local maps and the map cache
- [user-folders.md](features/user-folders.md): `user_folders`, the folders an edition makes at start
- [mods.md](features/mods.md): `mods`, the `mods/` folder: your skins, guns, decorations, sounds, sky, images, menu pictures and fonts
- [map-editor.md](features/map-editor.md): `map_editor`, the in-game map editor
- [netlog.md](features/netlog.md): `netlog`, the network recorder
- [movelog.md](features/movelog.md): `movelog`, the movement recorder
- [p2p-host.md](features/p2p-host.md): `p2p_host`, the player-hosted dedicated host
- [settings-guard.md](features/settings-guard.md): `settings_guard`, asking before a risky bind is saved
- [teleport.md](features/teleport.md): `teleport`, `tp`
- [player-info.md](features/player-info.md): `player_info`, `pos`, `chars`, `players`, `bots`, `uid` and `accounts`
- [reputation.md](features/reputation.md): `reputation`, `rep`, `rep relations`, `rep players`, `rep device` and `rep entry`
- [network-save.md](features/network-save.md): `network_save`, `netsave` and its preview, diff, download, upload, restore, backups and field editor
- [wire.md](features/wire.md): `wire`, send a protocol message by name
- [health.md](features/health.md): `health`, `heal`, `hp`, `revive` and the HP keys
- [movement.md](features/movement.md): `movement`, the movement keys
- [profiles.md](features/profiles.md): `profiles`, settings for some maps
- [scan-bypass.md](features/scan-bypass.md): `scan_bypass`, the anti-cheat scan report and turning the protection off
- [remote-play.md](features/remote-play.md): `remote_play`, streaming a game to a tester's browser
- [screenshot.md](features/screenshot.md): `screenshot`
- [server-list.md](features/server-list.md): `server_list`, the server list and private servers
- [trace.md](features/trace.md): `trace`, lines to other characters
- [triggers.md](features/triggers.md): `triggers`, map triggers, regions, variables and the logic view
- [zoom.md](features/zoom.md): `zoom`

## Data formats
- [formats/movelog.md](formats/movelog.md): the movement log (`data/movelogs/*.pb2ml`), byte by byte

## Operations
- [running.md](operations/running.md): start modes, settings, checks
- [editions.md](operations/editions.md): building apps with different features (`npm run build -- --edition <name>`)
- [modder-edition.md](operations/modder-edition.md): the `modder` edition: `hooks/`, `mods/`, `game/` and `data/` next to the program
- [releases.md](operations/releases.md): packaging an edition for Linux and Windows (`npm run release -- --edition <name>`)
- [server-release.md](operations/server-release.md): a server edition on a cloud machine, with Docker, Caddy and Cloudflare
- [find-names.md](operations/find-names.md): how the obfuscated game names are found (`npm run find-names`)
- [private-server.md](operations/private-server.md): running your own server (`npm run server`)
- [p2p-host.md](operations/p2p-host.md): the player-hosted dedicated host (`npm run p2p-host`)
- [remote-play.md](operations/remote-play.md): streaming a game window to a tester (`npm run host`)

## Research
- [anticheat.md](research/anticheat.md): the game's anti-cheat, client and server side
- [anticheat-sadburst.md](research/anticheat-sadburst.md): the same for Sad Burst 2, the community fork, and how it differs
- [scan-gating.md](research/scan-gating.md): the condition that decides whether the anti-tamper scan is installed at all, and the one login it exempts
- [fingerprinting.md](research/fingerprinting.md): the main server's browser fingerprinter and the RELIABLE_TASK code path
- [reputation.md](research/reputation.md): reputation points: what the lobby sends and receives, the relations behind them, and what the game cannot tell
- [reputation-probe.md](research/reputation-probe.md): the console lines that ask the live lobby, one per block, for copying
- [protocol.md](research/protocol.md): the lobby socket in one place: framing, opcodes, what each message carries, and how to craft or watch one
- [protocol-messages.md](research/protocol-messages.md): generated table of every message: opcode, dispatch line and every send site (`npm run protocol`)
- [protocol-state.md](research/protocol-state.md): the unreliable state message, part by part, and how the cursor reaches the other players
- [protocol-crafting.md](research/protocol-crafting.md): copy-paste console lines that send each message, with the variations

