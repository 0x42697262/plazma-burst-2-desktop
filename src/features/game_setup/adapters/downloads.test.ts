import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { CLIENTS } from '#kernel/config/clients.ts';
import { SWEEP_NAME_KEYS, SWEEP_NATIVE_INPUT_KEYS } from '#shared/clients/keys.ts';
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
    assert.equal(deps.namesMatchGame(), false, 'a first-generation sweep mapping also needs the new native input entries');
    save([...SWEEP_NAME_KEYS, ...SWEEP_NATIVE_INPUT_KEYS]);
    assert.equal(deps.namesMatchGame(), true);
    fs.writeFileSync(path.join(dir, 'pb2-version.json'), '{"version":"v2"}');
    assert.equal(deps.namesMatchGame(), false);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
