import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { listManifestScripts, listModuleScripts, listScripts, scriptPath } from './domain/scripts.ts';
import { buildPlan } from './services/plan.ts';
import { createHooksWrapper } from './wrapper.ts';
import type { WrapperDeps } from '#wrapper/feature-types.ts';

test('HTML scripts support versioned URLs, quotes and duplicates', () => {
  const html = `<script src="./scripts/gameEntry.js?v=123"></script>
    <script SRC='scripts/gameEntry.js#old'></script>
    <script type=module src=assets/index.js></script>
    <script src="https://example.invalid/external.js"></script>
    <script src="//example.invalid/external.js"></script>
    <script src="../outside.js"></script><script data-src="ignored.js"></script>`;
  assert.deepEqual(listScripts(html), ['scripts/gameEntry.js', 'assets/index.js']);
});

test('manifest script paths are independent of their version and loading order', () => {
  const manifest = JSON.stringify({
    strings: { en: 'gamelogic/en.js', zh: './gamelogic/zh.js?v=1' },
    order: ['gamelogic/ab123.js', 'gamelogic/en.js', '../outside.js', 'https://example.invalid/external.js'],
    flash: 'gamelogic/ab123.js',
  });
  assert.deepEqual(listManifestScripts(manifest), ['gamelogic/en.js', 'gamelogic/zh.js', 'gamelogic/ab123.js']);
  assert.deepEqual(listManifestScripts('null'), []);
  assert.deepEqual(listManifestScripts('broken json'), []);
  assert.deepEqual(listManifestScripts('{"order":"invalid","flash":"gamelogic/flash.js"}'), ['gamelogic/flash.js']);
});

test('module references resolve relative to their owning script', () => {
  assert.deepEqual(listModuleScripts('import "./chunk.js"; import("../common.js?v=2");', 'assets/index.js'),
    ['assets/chunk.js', 'common.js']);
  assert.equal(scriptPath('./gamelogic/ab123.js?v=1#hash'), 'gamelogic/ab123.js');
  for (const unsafe of ['/external.js', '../outside.js', 'dir/../../outside.js', '%2e%2e/outside.js', 'C:/outside.js', 'dir\\outside.js']) {
    assert.equal(scriptPath(unsafe), null);
  }
});

test('a bare script path in a bundle, as Vite lists its chunks, resolves from the game folder, not the owning script', () => {
  assert.deepEqual(listModuleScripts('__vite__mapDeps(["assets/chunk-a1.js","assets/style.css","https://example.invalid/x.js"]);', 'assets/index.js'),
    ['assets/chunk-a1.js']);
  assert.deepEqual(listModuleScripts('const name = "game.js"; const other = "dir/../../outside.js";', 'assets/index.js'), []);
});

test('plans and serves patches to current manifest and module scripts without changing originals', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pb2-hook-scripts-'));
  const gameDir = path.join(dir, 'game');
  const hooksDir = path.join(dir, 'hooks');
  const html = '<script src="scripts/gameEntry.js?v=2"></script><script type="module" src="./assets/index.js"></script>';
  const label = 'var label = "original";';
  const manifestScript = 'gamelogic/current.js';
  const originals: Record<string, string> = {
    'index.html': html,
    'scripts/gameEntry.js': 'var entry = "original";',
    'gamelogic/scripts-manifest.json': JSON.stringify({ order: [manifestScript, 'gamelogic/missing.js'] }),
    [manifestScript]: label,
    'assets/index.js': 'import "./chunk.js";',
    'assets/chunk.js': 'import "./index.js"; import "../common.js";',
    'common.js': 'var common = "original";',
    'gamelogic/unlisted.js': label,
  };
  try {
    for (const [relative, source] of Object.entries(originals)) {
      const file = path.join(gameDir, relative);
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.writeFileSync(file, source);
    }
    fs.mkdirSync(hooksDir);
    fs.writeFileSync(path.join(hooksDir, 'current.js'), `
      const file = Script.files().find(name => name === "gamelogic/current.js");
      Script.patch(file, "original", "manifest");
      Script.patch("./scripts/gameEntry.js?v=2", "original", "entry");
      Script.patch("common.js", "original", "module");
    `);
    fs.writeFileSync(path.join(hooksDir, 'stale.js'), 'Script.patch("gamelogic/old.js", "original", "stale");');
    const plan = buildPlan({ gameDir, hooksDir });
    assert.deepEqual(plan.scripts, ['scripts/gameEntry.js', 'assets/index.js', manifestScript, 'assets/chunk.js', 'common.js']);
    assert.deepEqual(plan.hooks.map(hook => hook.status), ['loaded', 'error']);
    assert.match(plan.hooks[1]?.error ?? '', /scripts-manifest\.json/);
    assert.equal(plan.files.get(manifestScript), label.replace('original', 'manifest'));
    assert.equal(plan.files.get('scripts/gameEntry.js'), 'var entry = "entry";');
    assert.equal(plan.files.get('common.js'), 'var common = "module";');
    assert.equal(fs.readFileSync(path.join(gameDir, manifestScript), 'utf8'), label);
    const deps = { gameDir, log: { info() {}, error() {} } } as unknown as WrapperDeps;
    const wrapper = createHooksWrapper(deps, { gamePrefix: '/gameplay/', hooksDir, namesFile: path.join(dir, 'names.js') });
    assert.match(wrapper.injectIndex(html), /__hooks\/runtime\.js/);
    const manifestRequest = new URL('https://example.invalid/gameplay/gamelogic/current.js?v=2');
    const relative = decodeURIComponent(manifestRequest.pathname.slice('/gameplay/'.length));
    assert.equal(wrapper.changedScript(relative), label.replace('original', 'manifest'));
    assert.equal(wrapper.changedScript('gamelogic/unlisted.js'), null);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('source selectors resolve a unique current script and refuse ambiguous or missing markers', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pb2-hook-selector-'));
  const gameDir = path.join(dir, 'game');
  const hooksDir = path.join(dir, 'hooks');
  try {
    fs.mkdirSync(gameDir);
    fs.mkdirSync(hooksDir);
    fs.writeFileSync(path.join(gameDir, 'index.html'), '<script src="alpha.js"></script><script src="beta.js"></script>');
    fs.writeFileSync(path.join(gameDir, 'alpha.js'), 'const shared = "anchor"; const unique = "old";');
    fs.writeFileSync(path.join(gameDir, 'beta.js'), 'const shared = "anchor";');
    fs.writeFileSync(path.join(hooksDir, 'exact.js'), 'Script.patch({contains:["shared","unique"]}, "old", "new");');
    fs.writeFileSync(path.join(hooksDir, 'ambiguous.js'), 'Script.patch({contains:["shared"]}, "anchor", "new");');
    fs.writeFileSync(path.join(hooksDir, 'absent.js'), 'Script.patch({contains:["missing"]}, "anchor", "new");');
    const plan = buildPlan({ gameDir, hooksDir });
    assert.deepEqual(plan.hooks.map(hook => [hook.name, hook.status]), [['absent', 'error'], ['ambiguous', 'error'], ['exact', 'loaded']]);
    assert.match(plan.hooks[0]?.error ?? '', /matched 0 scripts/);
    assert.match(plan.hooks[1]?.error ?? '', /matched 2 scripts/);
    assert.equal(plan.files.get('alpha.js'), 'const shared = "anchor"; const unique = "new";');
    assert.ok(!plan.files.has('beta.js'));
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
