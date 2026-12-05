# mods

Feature flag `mods` (on by default; local mode only). Code: `src/features/mods/`.

The `mods/` folder next to `game/` holds your own versions of the game's pictures, sounds
and fonts. When the game asks for a file, the wrapper looks in `mods/` first and serves
your file if it finds one with the same name. The game's own files are never changed, so
deleting a file from `mods/` brings the original back.

## Using it

1. Find the file you want to replace in `game/` (for example `game/flash_export/sounds/main_song.mp3`).
2. Put your file in the folder for its kind, with the same name: `mods/sounds/main_song.mp3`.
3. Restart the app, or reload the game page. The terminal says `Mod sounds: main_song.mp3 replaces flash_export/sounds/main_song.mp3` once per file.

With the bundled high-resolution hooks enabled, larger replacements for sprite
sheets, sky frames and library pictures are drawn at their stock logical size
on all three clients. Use a replacement scaled from that client's original
image; Sad Burst 2 can have trimmed sheets whose stock dimensions differ from
official PB2. The hooks measure the installed stock files and select the current
loader scripts by their source structure, not their hashed names. Numbered
custom skins use a different image/metadata format and are not resized by these
hooks.

At the first game request, the app creates any missing kind folder inside `mods/` and says how
many files it found (`Mods: 3 files in mods (sounds 2, sky 1)`). It never creates `mods/`
itself: the repository has it, and the modder edition makes it (`user_folders`). In another
installed app, make `mods/` in the app's user folder to use the feature; until then it does
nothing.

## Folders

| Folder | Replaces | Game files |
|---|---|---|
| `mods/sounds/` | Every sound and song | `flash_export/sounds/*.mp3` (380 in the official game, more in Sad Burst 2; the name is the sound's id), `audio_overrides/*.ogg` |
| `mods/skins/` | Character skins | `flash_export/skins.png`; in Sad Burst 2 for the official servers also `flash_export/flash_skins/<number>.png` |
| `mods/guns/` | Gun pictures | `flash_export/guns.png`, `flash_export/fanart_guns.png` |
| `mods/decorations/` | Map decorations | `flash_export/decorations.png`, `flash_export/decorations_animations.png` |
| `mods/effects/` | Explosions, blood, sparks, bullets and rockets | `flash_export/effects.png`, `flash_export/projectiles.png` |
| `mods/vehicles/` | Vehicles and the Falkok ship | `flash_export/vehicles.png`, `flash_export/falkok_ship.png` |
| `mods/interface/` | Icons, the cursor and gun barrels | `flash_export/icons.png`, `flash_export/cursor_and_barrels.png`; in Sad Burst 2 for the official servers also the loading screen's gun icons `loadicons/guns.png` |
| `mods/sky/` | The sky backgrounds | `flash_export/sky/frame0001.jpg` to `frame0018.jpg` |
| `mods/images/` | Ground, grass, panel and flare textures, and the logo | `flash_export/images/*` (81 files) |
| `mods/menu/` | The main menu picture, logo and ships, and the loading screen | `bitmap_overrides/*`, `loading_screen/*` |
| `mods/fonts/` | The game's fonts | `fonts/EuropeExtNonBold.otf`, `DejaVuSansMono.ttf`, `Roboto.ttf` |

The table is `MOD_RULES` in `src/features/mods/constants.ts`: a new kind of file is one
more line there.

## How a file is matched

- **By name, not by extension.** `mods/sounds/body0.ogg` replaces `body0.mp3`. If several files share a name, the one with the extension the game asked for wins. Names are compared without regard to case.
- **Allowed types.** Sounds: mp3, ogg, wav, flac, m4a. Pictures: png, jpg, jpeg, webp. Fonts: ttf, otf, woff, woff2. Any other file in `mods/` is ignored. Only a request for one of these types is replaced: the game's data files next to them, such as Sad Burst 2's `flash_export/flash_skins/manifest.json`, always come from the game.
- **Sprite sheets keep their layout.** `skins.png`, `guns.png` and the other sheets are cut into frames by a data file the game keeps (`flash_export/skins.js`, …). A replacement sheet must have the same size and put every frame where the original does, or the game cuts the wrong pieces. Edit the original sheet in place; do not repack it.
- **Folders inside a kind are not searched.** Put files straight into `mods/<kind>/`.
- **Symbolic links are skipped.**
- **At most 64 MB a file.** A larger one is not served: the game keeps its own file, and the
  terminal says so once. A file is read whole on each request, like the game's own files
  (`src/wrapper/platform/game-files.ts`), so a reload picks up a change.
- Responses carry `Cache-Control: no-store`, so a changed file shows after a reload.

## Why no scripts

The game page holds your login. A `.js` file in `mods/` would run there, so a mod pack
could take an account. The feature serves pictures, sounds and fonts only: `guns.js`,
`skins.js`, `scripts/` and `index.html` are never replaced, whatever is in `mods/`. Code
changes go through [hooks](hooks.md), which you write yourself.

## Limits

- The game decodes a whole sound into memory (`decodeAudioData`). The game's `main_song.mp3` is 2.5 MB. A 25-minute 320 kbps song decodes to about 580 MB, and the game loads it at start.
- The mods are on your machine only. Other players see the game's own files, and the server does not know about them. A mod that changes how you see other players or the map (a bright sky, see-through skins) is your own choice; check a server's rules before you play on it.
- All three clients share `mods/`: the file layout of the official game and both Sad Burst 2 clients is the same, so a mod for one works in the others.
- The editions `player`, `player-tp`, `diagnostics` and `modder` include the feature, and so does `dev`. Add `"mods"` to another edition's `features` to ship it there. In an installed app the `mods/` folder is in the app's user folder, where you make it yourself, or next to the program in the [modder edition](../operations/modder-edition.md), which makes it.

## Turning it off

`PB2_FEATURES=-mods npm start` serves nothing from `mods/` and creates no folder.
