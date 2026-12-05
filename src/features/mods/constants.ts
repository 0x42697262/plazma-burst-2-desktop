import type { ModRule } from './domain/types.ts';
import { GAME_FOLDER } from './paths.ts';

export const MOD_CATEGORY = Object.freeze({
  skins: 'skins',
  guns: 'guns',
  decorations: 'decorations',
  effects: 'effects',
  vehicles: 'vehicles',
  interface: 'interface',
  sounds: 'sounds',
  sky: 'sky',
  images: 'images',
  menu: 'menu',
  fonts: 'fonts',
});

export const MOD_CATEGORIES = Object.freeze(Object.values(MOD_CATEGORY));

export const EXTENSIONS = Object.freeze({
  audio: Object.freeze(['.mp3', '.ogg', '.wav', '.flac', '.m4a']),
  image: Object.freeze(['.png', '.jpg', '.jpeg', '.webp']),
  font: Object.freeze(['.ttf', '.otf', '.woff', '.woff2']),
});

export const CONTENT_TYPE_BY_EXTENSION: Readonly<Record<string, string>> = Object.freeze({
  '.mp3': 'audio/mpeg',
  '.ogg': 'audio/ogg',
  '.wav': 'audio/wav',
  '.flac': 'audio/flac',
  '.m4a': 'audio/mp4',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ttf': 'font/ttf',
  '.otf': 'font/otf',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
});

const ANY_FILE = /^.+$/;
const sheetsNamed = (...names: string[]): RegExp => new RegExp(`^(${names.join('|')})\\.png$`);

export const MOD_RULES: readonly ModRule[] = Object.freeze([
  Object.freeze({ category: MOD_CATEGORY.sounds, gamePrefix: GAME_FOLDER.sounds, fileName: ANY_FILE, extensions: EXTENSIONS.audio }),
  Object.freeze({ category: MOD_CATEGORY.sounds, gamePrefix: GAME_FOLDER.audioOverrides, fileName: ANY_FILE, extensions: EXTENSIONS.audio }),
  Object.freeze({ category: MOD_CATEGORY.sky, gamePrefix: GAME_FOLDER.sky, fileName: ANY_FILE, extensions: EXTENSIONS.image }),
  Object.freeze({ category: MOD_CATEGORY.images, gamePrefix: GAME_FOLDER.images, fileName: ANY_FILE, extensions: EXTENSIONS.image }),
  Object.freeze({ category: MOD_CATEGORY.menu, gamePrefix: GAME_FOLDER.bitmapOverrides, fileName: ANY_FILE, extensions: EXTENSIONS.image }),
  Object.freeze({ category: MOD_CATEGORY.menu, gamePrefix: GAME_FOLDER.loadingScreen, fileName: ANY_FILE, extensions: EXTENSIONS.image }),
  Object.freeze({ category: MOD_CATEGORY.fonts, gamePrefix: GAME_FOLDER.fonts, fileName: ANY_FILE, extensions: EXTENSIONS.font }),
  Object.freeze({ category: MOD_CATEGORY.skins, gamePrefix: GAME_FOLDER.flashSkins, fileName: ANY_FILE, extensions: EXTENSIONS.image }),
  Object.freeze({ category: MOD_CATEGORY.skins, gamePrefix: GAME_FOLDER.sheets, fileName: sheetsNamed('skins'), extensions: EXTENSIONS.image }),
  Object.freeze({ category: MOD_CATEGORY.guns, gamePrefix: GAME_FOLDER.sheets, fileName: sheetsNamed('guns', 'fanart_guns'), extensions: EXTENSIONS.image }),
  Object.freeze({ category: MOD_CATEGORY.decorations, gamePrefix: GAME_FOLDER.sheets, fileName: sheetsNamed('decorations', 'decorations_animations'), extensions: EXTENSIONS.image }),
  Object.freeze({ category: MOD_CATEGORY.effects, gamePrefix: GAME_FOLDER.sheets, fileName: sheetsNamed('effects', 'projectiles'), extensions: EXTENSIONS.image }),
  Object.freeze({ category: MOD_CATEGORY.vehicles, gamePrefix: GAME_FOLDER.sheets, fileName: sheetsNamed('vehicles', 'falkok_ship'), extensions: EXTENSIONS.image }),
  Object.freeze({ category: MOD_CATEGORY.interface, gamePrefix: GAME_FOLDER.sheets, fileName: sheetsNamed('icons', 'cursor_and_barrels'), extensions: EXTENSIONS.image }),
  Object.freeze({ category: MOD_CATEGORY.interface, gamePrefix: GAME_FOLDER.loadIcons, fileName: sheetsNamed('guns'), extensions: EXTENSIONS.image }),
]);
export const BYTES_PER_MEGABYTE = 1024 * 1024;
export const MAX_MOD_MEGABYTES = 64;
export const MAX_MOD_BYTES = MAX_MOD_MEGABYTES * BYTES_PER_MEGABYTE;
