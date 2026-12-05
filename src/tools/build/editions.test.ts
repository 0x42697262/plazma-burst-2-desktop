import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import * as esbuild from 'esbuild';
import { CAPABILITIES, CATALOG } from '#shared/features/catalog.ts';
import type { Edition } from '#shared/editions/types.ts';
import { pageBuildOptions, wrapperBuildOptions } from './build.ts';
import { editionNames, oneOffEdition, readEdition, readyEdition } from './edition-file.ts';
import { withRequirements } from '#kernel/editions/resolve.ts';
import { onlyEditionFeatures } from './edition-plugin.ts';

const ALWAYS_IN_THE_MAIN_PROCESS = ['login', 'cert_pinning', 'client_sadburst', 'client_sadburst_erich5'];
const CONSOLE_ONLY = /^src\/console\/(index|features)\.ts$|^src\/console\/kernel\/(ui|commands|state)\//;

async function buildInMemory(edition: Edition) {
  const outDir = fs.mkdtempSync(path.join(os.tmpdir(), 'pb2-edition-'));
  try {
    const { metafile } = await esbuild.build({ ...pageBuildOptions(outDir, edition), metafile: true, write: false });
    const outputs = Object.keys(metafile.outputs).map((file) => path.basename(file)).filter((file) => !file.endsWith('.map'));
    return { inputs: Object.keys(metafile.inputs), outputs };
  } finally {
    fs.rmSync(outDir, { recursive: true, force: true });
  }
}

async function assertMainProcessHoldsOnly(edition: Edition) {
  if (edition.features === null) return;
  const outDir = fs.mkdtempSync(path.join(os.tmpdir(), 'pb2-main-'));
  try {
    const { metafile, outputFiles } = await esbuild.build({ ...wrapperBuildOptions(path.join(outDir, 'main.cjs'), edition), metafile: true, write: false });
    const inputs = Object.keys(metafile.inputs);
    for (const { id } of CATALOG) {
      if (edition.features.includes(id) || ALWAYS_IN_THE_MAIN_PROCESS.includes(id)) continue;
      assert.deepEqual(inputs.filter((input) => input.startsWith(`src/features/${id}/`)), [], `${edition.name}: main process without ${id}`);
    }
    const main = outputFiles.find((file) => file.path.endsWith('main.cjs'))?.text ?? '';
    assert.ok(main.includes(JSON.stringify(edition.name)), `${edition.name}: the edition is compiled into the main process`);
  } finally {
    fs.rmSync(outDir, { recursive: true, force: true });
  }
}

async function assertHoldsOnly(edition: Edition) {
  await assertMainProcessHoldsOnly(edition);
  const { inputs, outputs } = await buildInMemory(edition);
  const included = edition.features ?? CATALOG.map((definition) => definition.id);
  for (const { id } of CATALOG) {
    if (included.includes(id)) continue;
    assert.deepEqual(inputs.filter((input) => input.startsWith(`src/features/${id}/`)), [], `${edition.name}: ${id} is left out, so none of its files is in the page`);
  }
  for (const capability of CAPABILITIES) {
    if (edition.capabilities === null || edition.capabilities.includes(capability.id)) continue;
    const isModuleShared = CAPABILITIES.some((other) => other.feature === capability.feature && other.module === capability.module && edition.capabilities?.includes(other.id));
    if (isModuleShared) continue;
    const folder = `src/features/${capability.feature}/capabilities/${capability.module}/`;
    assert.deepEqual(inputs.filter((input) => input.startsWith(folder)), [], `${edition.name}: ${capability.id} is left out`);
  }
  const hasConsole = included.includes('dev_console');
  assert.equal(outputs.includes('console.js'), hasConsole, `${edition.name}: console.js only with dev_console`);
  if (!hasConsole) assert.deepEqual(inputs.filter((input) => CONSOLE_ONLY.test(input)), [], `${edition.name}: no console code`);
}

test('every edition file reads without problems, and its bundles hold only its features', async () => {
  const names = editionNames();
  assert.ok(names.includes('player') && names.includes('dev'), names.join(', '));
  for (const name of names) {
    const { edition, problems } = await readyEdition(readEdition(name), async () => { throw new Error('an edition file holds its fingerprints; "fetch" is for writing one'); });
    assert.deepEqual(problems, [], name);
    await assertHoldsOnly(edition);
  }
});

test('the two extremes build: only the page core, and every feature', async () => {
  const smallest = oneOffEdition([]);
  assert.deepEqual(smallest.edition.features, []);
  await assertHoldsOnly(smallest.edition);
  await assertHoldsOnly(oneOffEdition(CATALOG.map((definition) => definition.id)).edition);
});

test('a feature list keeps only the edition\'s features, and says when a left-out one is still used', () => {
  const source = [
    "import { zoomConsole } from '#features/zoom/console.ts';",
    "import { traceConsole } from '#features/trace/console.ts';",
    'export const LIST = [',
    '  zoomConsole,',
    '  traceConsole,',
    '];',
  ].join('\n');
  assert.equal(onlyEditionFeatures(source, ['trace'], 'list.ts'), "import { traceConsole } from '#features/trace/console.ts';\nexport const LIST = [\n  traceConsole,\n];");
  assert.throws(() => onlyEditionFeatures(`${source}\nzoomConsole.start();`, ['trace'], 'list.ts'), /list\.ts: zoomConsole is left out of this edition but still used/);
});

test('an edition file must name itself and list known features', () => {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'pb2-editions-'));
  try {
    fs.writeFileSync(path.join(folder, 'mine.json'), JSON.stringify({ name: 'other', title: 'Mine', appId: 'a.b', features: [] }));
    assert.throws(() => readEdition('mine', folder), /"name" is "other", but must be the file's name/);
    fs.writeFileSync(path.join(folder, 'mine.json'), JSON.stringify({ name: 'mine', title: 'Mine', appId: 'a.b', features: ['teleporter'] }));
    assert.deepEqual(readEdition('mine', folder).problems, ['no feature "teleporter" (see "npm start -- --features")']);
  } finally {
    fs.rmSync(folder, { recursive: true, force: true });
  }
});

test('an edition is obfuscated only when its file says "obfuscate": true, and the flag stays out of the app', () => {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'pb2-editions-'));
  const write = (extra: Record<string, unknown>) => fs.writeFileSync(path.join(folder, 'mine.json'), JSON.stringify({ name: 'mine', title: 'Mine', appId: 'a.b', features: ['hooks'], ...extra }));
  try {
    write({});
    assert.equal(readEdition('mine', folder).obfuscate, false);
    write({ obfuscate: true });
    const built = readEdition('mine', folder);
    assert.equal(built.obfuscate, true, 'hooks and obfuscation go together');
    assert.deepEqual(built.problems, []);
    assert.equal('obfuscate' in built.edition, false);
    write({ obfuscate: 'yes' });
    assert.throws(() => readEdition('mine', folder), /obfuscate/);
  } finally {
    fs.rmSync(folder, { recursive: true, force: true });
  }
});

test('an edition keeps DevTools in its release only when its file says "devtools": true', () => {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'pb2-editions-'));
  const write = (extra: Record<string, unknown>) => fs.writeFileSync(path.join(folder, 'mine.json'), JSON.stringify({ name: 'mine', title: 'Mine', appId: 'a.b', features: [], ...extra }));
  try {
    write({});
    assert.equal(readEdition('mine', folder).edition.devtools, undefined);
    write({ devtools: true });
    assert.equal(readEdition('mine', folder).edition.devtools, true);
    write({ devtools: 'yes' });
    assert.throws(() => readEdition('mine', folder), /devtools/);
  } finally {
    fs.rmSync(folder, { recursive: true, force: true });
  }
});

test('an edition keeps its files beside the exe only when its file says so, and lists the folders it creates there', () => {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'pb2-editions-'));
  const write = (extra: Record<string, unknown>) => fs.writeFileSync(path.join(folder, 'mine.json'), JSON.stringify({ name: 'mine', title: 'Mine', appId: 'a.b', features: ['user_folders'], ...extra }));
  try {
    write({});
    assert.equal(readEdition('mine', folder).edition.userFolder, undefined);
    assert.equal(readEdition('mine', folder).edition.createFolders, undefined);
    write({ userFolder: 'beside-exe', createFolders: ['hooks', 'game.sadburst'] });
    const built = readEdition('mine', folder);
    assert.deepEqual(built.problems, []);
    assert.equal(built.edition.userFolder, 'beside-exe');
    assert.deepEqual(built.edition.createFolders, ['hooks', 'game.sadburst']);
    write({ createFolders: ['console', 'conf', 'com10', 'nuls'] });
    assert.deepEqual(readEdition('mine', folder).edition.createFolders, ['console', 'conf', 'com10', 'nuls'], 'only the exact reserved names are refused');
    write({ userFolder: 'next-door' });
    assert.throws(() => readEdition('mine', folder), /userFolder/);
    for (const unsafe of ['../outside', 'a/b', '..', '.', '', 'CON', 'nul', 'Aux.txt', 'com1', 'LPT9', 'data.', 'data ']) {
      write({ createFolders: [unsafe] });
      assert.throws(() => readEdition('mine', folder), /createFolders/, JSON.stringify(unsafe));
    }
  } finally {
    fs.rmSync(folder, { recursive: true, force: true });
  }
});

test('a list of folders to create needs the user_folders feature', () => {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'pb2-editions-'));
  try {
    fs.writeFileSync(path.join(folder, 'mine.json'), JSON.stringify({ name: 'mine', title: 'Mine', appId: 'a.b', features: [], createFolders: ['mods'] }));
    const built = readEdition('mine', folder);
    assert.deepEqual(built.missing, ['user_folders']);
    assert.deepEqual(built.problems, ['the "createFolders" list needs the feature: add "user_folders" to the edition']);
  } finally {
    fs.rmSync(folder, { recursive: true, force: true });
  }
});

test('the modder edition has hooks, mods and its six folders beside the exe, and only its main process roots there', async () => {
  const modder = readEdition('modder');
  assert.deepEqual(modder.problems, []);
  assert.deepEqual(modder.missing, []);
  for (const id of ['hooks', 'mods', 'user_folders', 'game_setup', 'server_list', 'client_sadburst', 'client_sadburst_erich5']) assert.ok(modder.edition.features?.includes(id as never), id);
  assert.equal(modder.edition.userFolder, 'beside-exe');
  assert.deepEqual(modder.edition.createFolders, ['hooks', 'mods', 'game', 'game.sadburst-erich5', 'game.sadburst', 'data']);
  const mainOf = async (edition: Edition) => {
    const outDir = fs.mkdtempSync(path.join(os.tmpdir(), 'pb2-main-'));
    try {
      const { outputFiles } = await esbuild.build({ ...wrapperBuildOptions(path.join(outDir, 'main.cjs'), edition), write: false });
      return outputFiles.find((file) => file.path.endsWith('main.cjs'))?.text ?? '';
    } finally {
      fs.rmSync(outDir, { recursive: true, force: true });
    }
  };
  const beside = await mainOf(modder.edition);
  assert.ok(beside.includes('PORTABLE_EXECUTABLE_DIR') && beside.includes('APPIMAGE'));
  assert.ok(beside.includes('APPDIR'), 'an APPIMAGE inherited from another AppImage is not trusted');
  assert.equal(beside.includes('userData'), false);
  const perUser = await mainOf(readEdition('player').edition);
  assert.ok(perUser.includes('userData'));
  assert.equal(perUser.includes('PORTABLE_EXECUTABLE_DIR'), false);
});

test('every capability builds alone, without the code of its siblings', async () => {
  for (const capability of CAPABILITIES) {
    const { edition, problems } = oneOffEdition(withRequirements(CATALOG, [capability.id]));
    assert.deepEqual(problems, [], capability.id);
    assert.ok(edition.capabilities?.includes(capability.id), capability.id);
    await assertHoldsOnly({ ...edition, name: capability.id });
  }
});

test('an edition that saves binds or profiles also has settings_guard, so a page cannot save a risky one unasked', async () => {
  for (const name of editionNames()) {
    const { edition } = await readyEdition(readEdition(name), async () => { throw new Error('no fetch in this test'); });
    const features: readonly string[] | null = edition.features;
    if (features === null) continue;
    const savesCommands = features.includes('binds') || features.includes('profiles');
    if (savesCommands) assert.ok(features.includes('settings_guard'), `${name} has binds or profiles but no settings_guard`);
  }
});
