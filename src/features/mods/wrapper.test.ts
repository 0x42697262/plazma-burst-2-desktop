import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { CLIENTS } from '#kernel/config/clients.ts';
import type { WrapperDeps } from '#wrapper/feature-types.ts';
import { MOD_CATEGORY } from './constants.ts';
import { modsWrapper } from './wrapper.ts';

const VERSION = 'v1';
const quiet = { info: () => undefined, warn: () => undefined, error: () => undefined, debug: () => undefined };

function depsFor(client: (typeof CLIENTS)[keyof typeof CLIENTS], root: string): WrapperDeps {
  return {
    log: quiet as unknown as WrapperDeps['log'], isCapabilityOn: () => true, gameVersion: VERSION, client: client.id, repoRoot: root, gameDir: '', devKvFile: '',
    host: client.host, gamePrefix: client.gamePrefix(VERSION), devPrefix: '',
  };
}

async function fetchThrough(feature: ReturnType<typeof modsWrapper>, address: string): Promise<Response | null> {
  const [interceptor] = feature.interceptors ?? [];
  assert.ok(interceptor, 'mods adds one interceptor');
  const url = new URL(address);
  return interceptor(new Request(url), url, {});
}

test('each client serves the same mods folder under its own host and game folder, and no other', async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'pb2-mods-wrapper-'));
  const dir = path.join(root, 'mods');
  try {
    fs.mkdirSync(path.join(dir, MOD_CATEGORY.sounds), { recursive: true });
    fs.writeFileSync(path.join(dir, MOD_CATEGORY.sounds, 'main_song.mp3'), 'mine');
    for (const client of Object.values(CLIENTS)) {
      const feature = modsWrapper(depsFor(client, root), dir);
      const prefix = client.gamePrefix(VERSION);
      const served = await fetchThrough(feature, `https://${client.host}${prefix}flash_export/sounds/main_song.mp3`);
      assert.equal(await served?.text(), 'mine', client.id);
      const others = Object.values(CLIENTS).filter((other) => other.host !== client.host || other.gamePrefix(VERSION) !== prefix);
      for (const other of others) {
        assert.equal(await fetchThrough(feature, `https://${other.host}${other.gamePrefix(VERSION)}flash_export/sounds/main_song.mp3`), null, `${client.id} ignores ${other.id}`);
      }
    }
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('Sad Burst 2 skins and loading-screen gun icons are replaced from mods/skins and mods/interface', async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'pb2-mods-wrapper-'));
  const dir = path.join(root, 'mods');
  try {
    fs.mkdirSync(path.join(dir, MOD_CATEGORY.skins), { recursive: true });
    fs.mkdirSync(path.join(dir, MOD_CATEGORY.interface), { recursive: true });
    fs.writeFileSync(path.join(dir, MOD_CATEGORY.skins, '151.png'), 'skin');
    fs.writeFileSync(path.join(dir, MOD_CATEGORY.interface, 'guns.png'), 'icons');
    const client = CLIENTS.sadburst;
    const feature = modsWrapper(depsFor(client, root), dir);
    const base = `https://${client.host}${client.gamePrefix(VERSION)}`;
    assert.equal(await (await fetchThrough(feature, `${base}flash_export/flash_skins/151.png`))?.text(), 'skin');
    assert.equal(await (await fetchThrough(feature, `${base}loadicons/guns.png`))?.text(), 'icons');
    assert.equal(await fetchThrough(feature, `${base}flash_export/flash_skins/manifest.json`), null);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});
