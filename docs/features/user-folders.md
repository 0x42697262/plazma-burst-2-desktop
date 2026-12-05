# user_folders

Feature flag `user_folders` (on by default; local mode only). Code: `src/features/user_folders/`.

When the app starts, it makes the folders its edition lists in `createFolders`
(`editions/<name>.json`, [editions](../operations/editions.md#edition-files)) inside the
user's folder (`USER_ROOT`, `src/kernel/config/root.ts`). A folder that is already there is
not touched. When some were made, the terminal says `Created folders in <root>: hooks, mods`;
when one cannot be made, `Could not create <folder>: <reason>`, and the others are still made.

- The list is the edition's, not a setting: no edition, no list, or the flag off, and nothing
  is made. The `createFolders` list needs `user_folders` in the same edition's `features`, or
  the build says so.
- Names are plain folder names (`mods`, `game.sadburst`): no `/`, no `..`.
- It runs at the start, before the game is prepared, so the folders are there while the game
  downloads. They are made empty. The game downloaders treat an empty folder as not installed
  (`installFolder`, `src/tools/fetch-game/install.ts`): the download replaces it, and no
  `game.previous` is left behind.
- Used by the [modder edition](../operations/modder-edition.md).

`PB2_FEATURES=-user_folders` makes nothing.
