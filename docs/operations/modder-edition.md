# The modder edition

`editions/modder.json` is an app for people who mod the game. It keeps everything it uses in
folders **right next to the app**, so a modder can open them, look at the game's files, and
drop in their own.

```
Plazma-Burst-2-Modder-1.0.0-linux-x86_64.AppImage     (or the portable .exe)
hooks/                  your hooks: hooks/<name>.js
mods/                   your pictures, sounds and fonts, one folder per kind
game/                   the official game, downloaded at the first Play
game.sadburst-erich5/   Sad Burst 2 for the official servers, downloaded when you pick it
game.sadburst/          Sad Burst 2, downloaded when you pick it
data/                   settings, saved maps, names.js, screenshots
```

All six folders are made at every start, if they are missing. `game.sadburst-erich5/` and
`game.sadburst/` stay empty until you pick that client in the launcher's Game list and press
Play; then the app downloads it into them.

## The workflow

1. **Look at the game.** Start the app, press Play on the official server. The first start
   downloads the game into `game/`. Open it: `game/flash_export/` holds the pictures and
   sounds, `game/scripts/` the code. What each file is, and which `mods/` folder takes it,
   is in [mods](../features/mods.md#folders).
2. **Replace a file.** Put your version in `mods/<kind>/` with the same name, for example
   `mods/sounds/main_song.mp3`. Restart the app, or press Ctrl+R in the game.
3. **Change the game's code with a hook.** Copy a template to a hook of your own:
   `hooks/log-player.example.js` (the repository's copy) to `hooks/log-player.js`, edit it,
   press Ctrl+R. The dev console (Shift+\`) has
   `hooks`, which lists every hook, whether it loaded, and why not. How hooks work:
   [hooks](../features/hooks.md).
4. **Check what happened.** The edition keeps DevTools (`"devtools": true`): Ctrl+Shift+I,
   or View > Toggle Developer Tools (press Alt to show the menu). A missing picture or a
   hook that threw shows in its console.

## The high-resolution hooks

Not in the repository yet. The names they patch `scripts/spritesheets.js` by (the sprite
sheet loader and the sky loader) are found by find-names
([find-names](find-names.md#sprite-sheets-the-high-resolution-hooks)), so a hook can use
them. A local hook can read the stock size with `Script.imageSize` and find Sad Burst 2's
hash-named loader with `Script.patch({ contains: [...] })` ([hooks](../features/hooks.md)).
Until then, a replacement picture must keep the stock size.

## Where the folders are

The app finds its own location when it starts (`userFolder: "beside-exe"`, see
[editions](editions.md#where-an-installed-app-keeps-its-data)):

| How it is run | The folders are in |
|---|---|
| Windows, the portable `.exe` | the folder that holds the `.exe` (electron-builder's `PORTABLE_EXECUTABLE_DIR`) |
| Linux, the AppImage | the folder that holds the `.AppImage` file (`APPIMAGE`) |
| Any other packaged run, such as `linux-unpacked/` | the folder that holds the program |
| `npm start` from the repository | the repository itself, as always |

Put the app in a folder you own (not `C:\Program Files`): it has to write there. If it
cannot, the terminal says `Could not create <folder>`.

**Your logins are in that folder too.** With `login`, saved accounts go to
`data/credentials*.json` next to the program. They are encrypted with the system's key store
(`safeStorage`) when it has one; on a Linux without a key store they are kept plain, and the
terminal warns. Either way, zipping or sharing the folder hands them out: leave `data/` out
when you share the app or a mod.

## Building it

```
npm run release -- --edition modder --linux       # the AppImage
npm run release -- --edition modder --windows     # the portable .exe only
```

For Windows only the portable `.exe` is built, never the installer: an uninstaller removes
the program's folder, and with it the player's `mods/` and `hooks/`
(`windowsTargetsOf` in `src/tools/release/config.ts`).

The edition's features are in `editions/modder.json`: the launcher with its three clients,
`game_setup`, `hooks`, `mods`, `user_folders`, and the dev console for `hooks`. Not
obfuscated. DevTools are on.

## Not verified

Everything above is covered by tests that build the edition and read its bundles
(`npm test`). A packaged run has not been tried: check that the folders appear next to the
AppImage and the portable `.exe`, and that the first Play downloads into them
([verification checklist](../../AGENTS.md#verification-checklist), "modder edition").
