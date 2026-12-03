Folders
Folder	Replaces
sounds/	every sound and song
skins/	skins.png, and the numbered skins in the Sad Burst 2 client
guns/	guns.png, fanart_guns.png
decorations/	decorations.png, decorations_animations.png
effects/	effects.png, projectiles.png
vehicles/	vehicles.png, falkok_ship.png
interface/	icons, cursor, barrels, Sad Burst 2 loading-screen gun icons
sky/	the 18 sky frames
images/	the 81 ground, grass, panel and flare textures
menu/	menu picture, logo, ships, loading screen
fonts/	the three fonts

How it works
Matching: a file matches by name without caring about case, so body0.ogg can replace body0.mp3.
All three clients: the official game and both Sad Burst 2 clients share one mods/ folder.
Sprite sheets: a replacement sheet must keep the original layout, because the game cuts frames using its own .js data files.
Never served: .js files, scripts and index.html are never replaced. A mod pack could otherwise run code in a page that holds your login. Code changes still go through the existing hooks feature.
Flag: it's a feature flag, mods, on by default and local mode only. PB2_FEATURES=-mods turns it off, and then it serves nothing and creates no folders.
Code and docs: the code is in src/features/mods/, and the guide is docs/features/mods.md.