import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { Logger } from '#kernel/log/logger.ts';
import { userFoldersPart } from './wrapper.ts';

const NAMES = ['hooks', 'mods', 'game', 'game.sadburst-erich5', 'game.sadburst', 'data'];

function setup() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'pb2-folders-'));
  const lines: string[] = [];
  const log = { info: (line: string) => lines.push('info ' + line), warn: (line: string) => lines.push('warn ' + line), error: (line: string) => lines.push('error ' + line) } as unknown as Logger;
  return { root, lines, log, clean: () => fs.rmSync(root, { recursive: true, force: true }) };
}

test('every listed folder is created beside the app, once, and a second start says nothing', () => {
  const run = setup();
  try {
    userFoldersPart.ensure({ root: run.root, listed: NAMES, isOn: true, log: run.log });
    for (const name of NAMES) assert.ok(fs.statSync(path.join(run.root, name)).isDirectory(), name);
    assert.deepEqual(run.lines, [`info Created folders in ${run.root}: ${NAMES.join(', ')}`]);
    userFoldersPart.ensure({ root: run.root, listed: NAMES, isOn: true, log: run.log });
    assert.equal(run.lines.length, 1);
  } finally {
    run.clean();
  }
});

test('a folder that is already there keeps its files, and only the missing ones are named', () => {
  const run = setup();
  try {
    fs.mkdirSync(path.join(run.root, 'mods'));
    fs.writeFileSync(path.join(run.root, 'mods', 'main_song.mp3'), 'mine');
    userFoldersPart.ensure({ root: run.root, listed: ['mods', 'hooks'], isOn: true, log: run.log });
    assert.equal(fs.readFileSync(path.join(run.root, 'mods', 'main_song.mp3'), 'utf8'), 'mine');
    assert.deepEqual(run.lines, [`info Created folders in ${run.root}: hooks`]);
  } finally {
    run.clean();
  }
});

test('a feature that is off, or an edition with no list, creates nothing', () => {
  const run = setup();
  try {
    userFoldersPart.ensure({ root: run.root, listed: NAMES, isOn: false, log: run.log });
    userFoldersPart.ensure({ root: run.root, listed: undefined, isOn: true, log: run.log });
    assert.deepEqual(fs.readdirSync(run.root), []);
    assert.deepEqual(run.lines, []);
  } finally {
    run.clean();
  }
});

test('a folder that cannot be made is a warning, and the others are still made', () => {
  const run = setup();
  try {
    fs.writeFileSync(path.join(run.root, 'blocked'), 'a file');
    userFoldersPart.ensure({ root: run.root, listed: [path.join('blocked', 'inside'), 'mods'], isOn: true, log: run.log });
    assert.ok(fs.statSync(path.join(run.root, 'mods')).isDirectory());
    assert.ok(run.lines.some((line) => line.startsWith('warn Could not create ') && line.includes('inside')));
    assert.ok(run.lines.some((line) => line === `info Created folders in ${run.root}: mods`));
  } finally {
    run.clean();
  }
});
