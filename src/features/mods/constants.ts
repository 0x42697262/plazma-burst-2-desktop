import type { ModRule } from './domain/types.ts';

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
const SHEET_FOLDER = 'flash_export/';
const sheetsNamed = (...names: string[]): RegExp => new RegExp(`^(${names.join('|')})\\.png$`);

export const MOD_RULES: readonly ModRule[] = Object.freeze([
  { category: MOD_CATEGORY.sounds, gamePrefix: 'flash_export/sounds/', fileName: ANY_FILE, extensions: EXTENSIONS.audio },
  { category: MOD_CATEGORY.sounds, gamePrefix: 'audio_overrides/', fileName: ANY_FILE, extensions: EXTENSIONS.audio },
  { category: MOD_CATEGORY.sky, gamePrefix: 'flash_export/sky/', fileName: ANY_FILE, extensions: EXTENSIONS.image },
  { category: MOD_CATEGORY.images, gamePrefix: 'flash_export/images/', fileName: ANY_FILE, extensions: EXTENSIONS.image },
  { category: MOD_CATEGORY.menu, gamePrefix: 'bitmap_overrides/', fileName: ANY_FILE, extensions: EXTENSIONS.image },
  { category: MOD_CATEGORY.menu, gamePrefix: 'loading_screen/', fileName: ANY_FILE, extensions: EXTENSIONS.image },
  { category: MOD_CATEGORY.fonts, gamePrefix: 'fonts/', fileName: ANY_FILE, extensions: EXTENSIONS.font },
  { category: MOD_CATEGORY.skins, gamePrefix: 'flash_export/flash_skins/', fileName: ANY_FILE, extensions: EXTENSIONS.image },
  { category: MOD_CATEGORY.skins, gamePrefix: SHEET_FOLDER, fileName: sheetsNamed('skins'), extensions: EXTENSIONS.image },
  { category: MOD_CATEGORY.guns, gamePrefix: SHEET_FOLDER, fileName: sheetsNamed('guns', 'fanart_guns'), extensions: EXTENSIONS.image },
  { category: MOD_CATEGORY.decorations, gamePrefix: SHEET_FOLDER, fileName: sheetsNamed('decorations', 'decorations_animations'), extensions: EXTENSIONS.image },
  { category: MOD_CATEGORY.effects, gamePrefix: SHEET_FOLDER, fileName: sheetsNamed('effects', 'projectiles'), extensions: EXTENSIONS.image },
  { category: MOD_CATEGORY.vehicles, gamePrefix: SHEET_FOLDER, fileName: sheetsNamed('vehicles', 'falkok_ship'), extensions: EXTENSIONS.image },
  { category: MOD_CATEGORY.interface, gamePrefix: SHEET_FOLDER, fileName: sheetsNamed('icons', 'cursor_and_barrels'), extensions: EXTENSIONS.image },
  { category: MOD_CATEGORY.interface, gamePrefix: 'loadicons/', fileName: sheetsNamed('guns'), extensions: EXTENSIONS.image },
]);
