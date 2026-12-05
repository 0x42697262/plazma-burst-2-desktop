import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { CLIENTS } from '#kernel/config/clients.ts';
import { CLIENT } from '#shared/features/keys.ts';
import { SWEEP_NAME_KEYS } from '#shared/names/keys.ts';
import { downloadsFor } from './downloads.ts';

test('a same-version name file lacking the sweep mappings is regenerated', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pb2-sweep-names-'));
  try {
    const names = path.join(dir, 'names.js');
    fs.writeFileSync(path.join(dir, 'pb2-version.json'), '{"version":"v1"}');
    const client = { ...CLIENTS.official, names };
    const deps = downloadsFor(client, dir, false, { say: () => undefined, note: () => undefined });
    const save = (keys: readonly string[]) => fs.writeFileSync(names, [
      'globalThis.PB2_NAMES = {', '  version: "v1",', ...keys.map((key) => `  ${key}: '$test',`), '};',
    ].join('\n'));
    save(SWEEP_NAME_KEYS.filter((key) => key !== 'charAimX'));
    assert.equal(deps.namesMatchGame(), false);
    save(SWEEP_NAME_KEYS);
    assert.equal(deps.namesMatchGame(), true);
    fs.writeFileSync(path.join(dir, 'pb2-version.json'), '{"version":"v2"}');
    assert.equal(deps.namesMatchGame(), false);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

for (const client of [CLIENTS[CLIENT.sadburst], CLIENTS[CLIENT.sadburstErich5]]) {
  test(`${client.title}: its names file is reused only when it is for the downloaded build and has every sweep name`, () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pb2-sweep-names-'));
    try {
      const names = path.join(dir, client.namesFileName);
      const version = `${client.versionPrefix}20261030020533`;
      fs.writeFileSync(path.join(dir, 'pb2-version.json'), JSON.stringify({ client: client.id, version }));
      const deps = downloadsFor({ ...client, names }, dir, false, { say: () => undefined, note: () => undefined });
      const save = (written: string, keys: readonly string[]) => fs.writeFileSync(names, [
        'globalThis.PB2_NAMES = {', `  version: "${written}",`, ...keys.map((key) => `  ${key}: '$test',`), '};',
      ].join('\n'));
      save(version, SWEEP_NAME_KEYS.filter((key) => key !== 'ragdollKey'));
      assert.equal(deps.namesMatchGame(), false, 'a sweep name is missing');
      save(version, SWEEP_NAME_KEYS);
      assert.equal(deps.namesMatchGame(), true);
      save(`${client.versionPrefix}20250101000000`, SWEEP_NAME_KEYS);
      assert.equal(deps.namesMatchGame(), false, 'names for another build');
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });
}
