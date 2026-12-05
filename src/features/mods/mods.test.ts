import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { FEATURE } from '#shared/features/keys.ts';
import { createInterceptor } from '#wrapper/http/router.ts';
import { MOD_CATEGORIES, MOD_CATEGORY, MOD_RULES } from './constants.ts';
import { pickModFile, targetOf } from './domain/targets.ts';
import { createModFiles } from './adapters/mod-files.ts';
import { modsInterceptor } from './entry/interceptor.ts';
import { createModServer } from './services/serve-mod.ts';

const HOST = 'www.plazmaburst2.com';
const PREFIX = '/h5/versions/v1/';
const urlOf = (gamePath: string): string => `https://${HOST}${PREFIX}${gamePath}`;

function setup() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pb2-mods-'));
  const messages: string[] = [];
  const files = createModFiles({ dir, categories: MOD_CATEGORIES });
  const interceptor = modsInterceptor({
    host: HOST, gamePrefix: PREFIX, files, serveMod: createModServer({ files, rules: MOD_RULES }), folderLabel: 'mods',
    info: (message) => messages.push(message), warn: (message) => messages.push(message),
  });
  const put = (category: string, name: string, content: string) => {
    fs.mkdirSync(path.join(dir, category), { recursive: true });
    fs.writeFileSync(path.join(dir, category, name), content);
  };
  const get = (gamePath: string, method = 'GET') => {
    const url = new URL(urlOf(gamePath));
    return interceptor(new Request(url, { method }), url, {});
  };
  return { dir, messages, files, interceptor, put, get, clean: () => fs.rmSync(dir, { recursive: true, force: true }) };
}

test('every game file kind maps to one category, and nothing else is claimed', () => {
  const category = (gamePath: string) => targetOf(gamePath, MOD_RULES)?.category ?? null;
  assert.equal(category('flash_export/sounds/main_song.mp3'), MOD_CATEGORY.sounds);
  assert.equal(category('audio_overrides/am_base.ogg'), MOD_CATEGORY.sounds);
  assert.equal(category('flash_export/sky/frame0001.jpg'), MOD_CATEGORY.sky);
  assert.equal(category('flash_export/images/grass2.png'), MOD_CATEGORY.images);
  assert.equal(category('bitmap_overrides/mmenu.jpg'), MOD_CATEGORY.menu);
  assert.equal(category('loading_screen/loading_marine_static_glow.png'), MOD_CATEGORY.menu);
  assert.equal(category('fonts/Roboto.ttf'), MOD_CATEGORY.fonts);
  assert.equal(category('flash_export/skins.png'), MOD_CATEGORY.skins);
  assert.equal(category('flash_export/flash_skins/151.png'), MOD_CATEGORY.skins);
  assert.equal(category('flash_export/guns.png'), MOD_CATEGORY.guns);
  assert.equal(category('flash_export/fanart_guns.png'), MOD_CATEGORY.guns);
  assert.equal(category('flash_export/decorations_animations.png'), MOD_CATEGORY.decorations);
  assert.equal(category('flash_export/effects.png'), MOD_CATEGORY.effects);
  assert.equal(category('flash_export/vehicles.png'), MOD_CATEGORY.vehicles);
  assert.equal(category('flash_export/icons.png'), MOD_CATEGORY.interface);
  assert.equal(category('loadicons/guns.png'), MOD_CATEGORY.interface);
  assert.equal(category('loadicons/guns.json'), null);
  assert.equal(category('flash_export/guns.js'), null);
  assert.equal(category('flash_export/skins.js'), null);
  assert.equal(category('scripts/main.js'), null);
  assert.equal(category('index.html'), null);
  assert.equal(category('flash_export/sounds/../../scripts/main.js'), null);
  assert.equal(category('flash_export/sounds/sub/x.mp3'), null);
});

test('a request for a data file under a media folder is not claimed, so manifest.json stays the game\'s', async () => {
  const category = (gamePath: string) => targetOf(gamePath, MOD_RULES)?.category ?? null;
  assert.equal(category('flash_export/flash_skins/manifest.json'), null);
  assert.equal(category('flash_export/images/index.html'), null);
  assert.equal(category('flash_export/sounds/list.txt'), null);
  assert.equal(category('flash_export/flash_skins/151.PNG'), MOD_CATEGORY.skins);
  const { put, get, clean } = setup();
  try {
    put(MOD_CATEGORY.skins, 'manifest.png', 'picture');
    assert.equal(await get('flash_export/flash_skins/manifest.json'), null);
  } finally { clean(); }
});

test('a mod file matches by name without caring about case, and prefers the same extension', () => {
  const target = targetOf('flash_export/sounds/main_song.mp3', MOD_RULES)!;
  assert.equal(pickModFile(['Main_Song.MP3'], target), 'Main_Song.MP3');
  assert.equal(pickModFile(['main_song.ogg', 'main_song.mp3'], target), 'main_song.mp3');
  assert.equal(pickModFile(['main_song.wav', 'main_song.ogg'], target), 'main_song.ogg');
  assert.equal(pickModFile(['main_song.txt', 'main_song2.mp3', '.gitkeep'], target), null);
});

test('the example mod: mods/sounds/main_song.mp3 is served in place of the game\'s main_song.mp3', async () => {
  const mods = setup();
  try {
    mods.put(MOD_CATEGORY.sounds, 'main_song.mp3', 'modded song');
    const response = await mods.get('flash_export/sounds/main_song.mp3');
    assert.equal(response?.status, 200);
    assert.equal(await response?.text(), 'modded song');
    assert.equal(response?.headers.get('Content-Type'), 'audio/mpeg');
    assert.equal(response?.headers.get('Cache-Control'), 'no-store');
    assert.ok(mods.messages.some((message) => message.includes('main_song.mp3 replaces flash_export/sounds/main_song.mp3')));
    assert.equal(await mods.get('flash_export/sounds/body0.mp3'), null);
  } finally {
    mods.clean();
  }
});

test('an ogg mod replaces a request for an mp3, and a png replaces a sprite sheet and a sky frame', async () => {
  const mods = setup();
  try {
    mods.put(MOD_CATEGORY.sounds, 'body0.ogg', 'ogg');
    mods.put(MOD_CATEGORY.guns, 'guns.png', 'sheet');
    mods.put(MOD_CATEGORY.sky, 'frame0001.jpg', 'sky');
    assert.equal((await mods.get('flash_export/sounds/body0.mp3'))?.headers.get('Content-Type'), 'audio/ogg');
    assert.equal(await (await mods.get('flash_export/guns.png'))?.text(), 'sheet');
    assert.equal(await (await mods.get('flash_export/sky/frame0001.jpg'))?.text(), 'sky');
    assert.equal(await mods.get('flash_export/effects.png'), null);
  } finally {
    mods.clean();
  }
});

test('a mod file larger than the limit is not served: the game keeps its own file and the terminal says why, once', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pb2-mods-'));
  const messages: string[] = [];
  try {
    const files = createModFiles({ dir, categories: MOD_CATEGORIES });
    const interceptor = modsInterceptor({
      host: HOST, gamePrefix: PREFIX, files, serveMod: createModServer({ files, rules: MOD_RULES, maxBytes: 4 }), folderLabel: 'mods',
      info: (message) => messages.push(message), warn: (message) => messages.push(message),
    });
    fs.mkdirSync(path.join(dir, MOD_CATEGORY.sounds), { recursive: true });
    fs.writeFileSync(path.join(dir, MOD_CATEGORY.sounds, 'main_song.mp3'), 'too big');
    fs.writeFileSync(path.join(dir, MOD_CATEGORY.sounds, 'body0.mp3'), 'tiny');
    const get = (gamePath: string) => {
      const url = new URL(urlOf(gamePath));
      return interceptor(new Request(url), url, {});
    };
    assert.equal(await get('flash_export/sounds/main_song.mp3'), null);
    assert.equal(await get('flash_export/sounds/main_song.mp3'), null);
    assert.equal(await (await get('flash_export/sounds/body0.mp3'))?.text(), 'tiny');
    assert.equal(messages.filter((message) => /main_song\.mp3 is larger than/.test(message)).length, 1);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('scripts are never replaced, whatever is in the mods folder', async () => {
  const mods = setup();
  try {
    for (const category of MOD_CATEGORIES) {
      mods.put(category, 'guns.js', 'alert(1)');
      mods.put(category, 'skins.js', 'alert(1)');
      mods.put(category, 'main.js', 'alert(1)');
      mods.put(category, 'index.html', 'x');
    }
    for (const gamePath of ['flash_export/guns.js', 'flash_export/skins.js', 'scripts/main.js', 'index.html', 'flash_export/images/index.html']) {
      assert.equal(await mods.get(gamePath), null, gamePath);
    }
  } finally {
    mods.clean();
  }
});

test('other hosts, other prefixes, other methods and escapes out of the folder are not touched', async () => {
  const mods = setup();
  try {
    mods.put(MOD_CATEGORY.sounds, 'main_song.mp3', 'modded');
    mods.put(MOD_CATEGORY.sounds, 'secret.mp3', 'secret');
    fs.writeFileSync(path.join(mods.dir, 'outside.mp3'), 'outside');
    const elsewhere = new URL(`https://example.test${PREFIX}flash_export/sounds/main_song.mp3`);
    assert.equal(await mods.interceptor(new Request(elsewhere), elsewhere, {}), null);
    const otherPrefix = new URL(`https://${HOST}/other/flash_export/sounds/main_song.mp3`);
    assert.equal(await mods.interceptor(new Request(otherPrefix), otherPrefix, {}), null);
    assert.equal(await mods.get('flash_export/sounds/main_song.mp3', 'POST'), null);
    assert.equal(await mods.get('flash_export/sounds/..%2F..%2Foutside.mp3'), null);
    assert.equal(await mods.get('flash_export/sounds/%2e%2e/outside.mp3'), null);
    assert.equal(await mods.get('flash_export/sounds/%E0%A4%A.mp3'), null);
  } finally {
    mods.clean();
  }
});

test('a symbolic link in the mods folder is not served', async () => {
  const mods = setup();
  try {
    const target = path.join(mods.dir, 'target.mp3');
    fs.writeFileSync(target, 'linked');
    fs.mkdirSync(path.join(mods.dir, MOD_CATEGORY.sounds), { recursive: true });
    fs.symlinkSync(target, path.join(mods.dir, MOD_CATEGORY.sounds, 'main_song.mp3'));
    assert.equal(await mods.get('flash_export/sounds/main_song.mp3'), null);
  } finally {
    mods.clean();
  }
});

test('the first game request fills an existing mods folder with the category folders and says what it found, once', async () => {
  const mods = setup();
  try {
    fs.mkdirSync(path.join(mods.dir, MOD_CATEGORY.sounds), { recursive: true });
    fs.writeFileSync(path.join(mods.dir, MOD_CATEGORY.sounds, 'a.mp3'), 'a');
    fs.writeFileSync(path.join(mods.dir, MOD_CATEGORY.sounds, 'b.mp3'), 'b');
    await mods.get('index.html');
    await mods.get('index.html');
    for (const category of MOD_CATEGORIES) assert.ok(fs.statSync(path.join(mods.dir, category)).isDirectory(), category);
    assert.deepEqual(mods.messages, ['Mods: 2 files in mods (sounds 2)']);
  } finally {
    mods.clean();
  }
});

test('with no mods folder, as in an installed app that did not make one, nothing is created and nothing is served', async () => {
  const parent = fs.mkdtempSync(path.join(os.tmpdir(), 'pb2-mods-'));
  const dir = path.join(parent, 'mods');
  const messages: string[] = [];
  try {
    const files = createModFiles({ dir, categories: MOD_CATEGORIES });
    const interceptor = modsInterceptor({
      host: HOST, gamePrefix: PREFIX, files, serveMod: createModServer({ files, rules: MOD_RULES }), folderLabel: 'mods',
      info: (message) => messages.push(message), warn: (message) => messages.push(message),
    });
    const url = new URL(urlOf('flash_export/sounds/main_song.mp3'));
    assert.equal(await interceptor(new Request(url), url, {}), null);
    assert.equal(fs.existsSync(dir), false);
    assert.deepEqual(messages, []);
  } finally {
    fs.rmSync(parent, { recursive: true, force: true });
  }
});

test('a feature that is off serves nothing and writes nothing', async () => {
  const mods = setup();
  try {
    fs.rmSync(mods.dir, { recursive: true, force: true });
    const feature = { id: FEATURE.mods, interceptors: [mods.interceptor] };
    const url = new URL(urlOf('flash_export/sounds/main_song.mp3'));
    const off = createInterceptor([feature], () => false);
    assert.equal(await off(new Request(url), url, {}), null);
    assert.equal(fs.existsSync(mods.dir), false);
  } finally {
    mods.clean();
  }
});
