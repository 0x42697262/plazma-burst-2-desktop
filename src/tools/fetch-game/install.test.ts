import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { installFolder } from './install.ts';

function setup() {
  const parent = fs.mkdtempSync(path.join(os.tmpdir(), 'pb2-install-'));
  const staging = path.join(parent, 'game.download');
  const out = path.join(parent, 'game');
  fs.mkdirSync(staging);
  fs.writeFileSync(path.join(staging, 'index.html'), 'new');
  const said: string[] = [];
  return { parent, staging, out, said, say: (line: string) => said.push(line), clean: () => fs.rmSync(parent, { recursive: true, force: true }) };
}

test('with no game folder yet, the download becomes the game folder', () => {
  const run = setup();
  try {
    installFolder({ staging: run.staging, out: run.out, say: run.say });
    assert.equal(fs.readFileSync(path.join(run.out, 'index.html'), 'utf8'), 'new');
    assert.equal(fs.existsSync(run.staging), false);
    assert.deepEqual(fs.readdirSync(run.parent), ['game']);
    assert.deepEqual(run.said, []);
  } finally {
    run.clean();
  }
});

test('an old game folder with files is kept as game.previous', () => {
  const run = setup();
  try {
    fs.mkdirSync(run.out);
    fs.writeFileSync(path.join(run.out, 'index.html'), 'old');
    installFolder({ staging: run.staging, out: run.out, say: run.say });
    assert.equal(fs.readFileSync(path.join(run.out, 'index.html'), 'utf8'), 'new');
    assert.equal(fs.readFileSync(path.join(run.parent, 'game.previous', 'index.html'), 'utf8'), 'old');
    assert.deepEqual(run.said, ['Old copy moved to game.previous/']);
  } finally {
    run.clean();
  }
});

test('an empty game folder, such as one an app made for you, is replaced and leaves no game.previous', () => {
  const run = setup();
  try {
    fs.mkdirSync(run.out);
    installFolder({ staging: run.staging, out: run.out, say: run.say });
    assert.equal(fs.readFileSync(path.join(run.out, 'index.html'), 'utf8'), 'new');
    assert.deepEqual(fs.readdirSync(run.parent), ['game']);
    assert.deepEqual(run.said, []);
  } finally {
    run.clean();
  }
});

test('a game folder that is a link to an empty folder is moved aside like a full one, never removed through the link', () => {
  const run = setup();
  try {
    const target = path.join(run.parent, 'elsewhere');
    fs.mkdirSync(target);
    fs.symlinkSync(target, run.out);
    installFolder({ staging: run.staging, out: run.out, say: run.say });
    assert.equal(fs.readFileSync(path.join(run.out, 'index.html'), 'utf8'), 'new');
    assert.ok(fs.lstatSync(path.join(run.parent, 'game.previous')).isSymbolicLink());
    assert.ok(fs.existsSync(target));
  } finally {
    run.clean();
  }
});
