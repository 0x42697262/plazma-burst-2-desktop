import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { SWEEP_NAME_KEYS } from '#shared/names/keys.ts';
import { FILES, findNames as findOfficialNames } from './find-names.ts';
import { findNames as findSadburstNames } from './sadburst.ts';

const officialSource = `
  if($command=="god") { $players[$local].hmax*=100000; }
  $dt=($elapsed/(1000/$rate)+$dt*3)/4;
  $otherDt=($elapsed/(1000/30)+$otherDt*3)/4;
  $settings("framerate",3,\`$frameChanged\`);
  $settings("lite_phys",false,\`$physicsChanged\`);
  if(b["#mark"]==="gamescale") { $zoomChanged=parseFloat(b["#forteam"])/100; }
  if(event.keyCode===88) $ragChanged=true;
  if(event.keyCode===65||event.keyCode===37) $leftChanged=true;
  if(event.keyCode===68||event.keyCode===39) $rightChanged=true;
  mc["targetXChanged"]=($pointerX-game["x"])/$zoomChanged;
  mc["targetYChanged"]=($pointerY-game["y"])/$zoomChanged;
  if($fireChanged&&$state===$net.$playing) { if(mc.$firing==false) {} }
`;
const sadburstSource = `
  ($command=="god")&&($actors[$local].hmax*=1e5,$actors[$local].hea=1);
  $dtNew=($elapsed/(1e3/$rate)+$dtNew*3)/4,$other=($elapsed/(1e3/30)+$other*3)/4;
  $cfg("framerate",3,"$фпс"),$cfg("lite_phys",!1,"$физика");
  if(p["#mark"]==="gamescale"&&($зум=parseFloat(p["#forteam"])/100,$зум<.01));
  $.keyCode===88&&($икс=!0),($.keyCode===65||$.keyCode===37)&&($лево=!0),($.keyCode===68||$.keyCode===39)&&($право=!0);
  mc.$прицелX=($cursorX-game["x"])/$зум,mc.$прицелY=($cursorY-game["y"])/$зум,$мышь&&$state===$net.$playing?(mc.$firing==!1&&(mc.$firing=!0)):mc.$firing=!1;
`;
const officialExpected = {
  charAimX: 'targetXChanged', charAimY: 'targetYChanged', fpsChoice: '$frameChanged', lowPhysics: '$physicsChanged',
  zoom: '$zoomChanged', ragdollKey: '$ragChanged', mouseHeld: '$fireChanged', keyLeft: '$leftChanged', keyRight: '$rightChanged',
};
const sadburstExpected = {
  charAimX: '$прицелX', charAimY: '$прицелY', fpsChoice: '$фпс', lowPhysics: '$физика',
  zoom: '$зум', ragdollKey: '$икс', mouseHeld: '$мышь', keyLeft: '$лево', keyRight: '$право',
};
const keys = [...SWEEP_NAME_KEYS];

function withGame(files: Record<string, string>, check: (dir: string) => void): void {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pb2-sweep-'));
  try {
    for (const [relative, text] of Object.entries(files)) {
      const target = path.join(dir, relative);
      fs.mkdirSync(path.dirname(target), { recursive: true });
      fs.writeFileSync(target, text);
    }
    check(dir);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

function sadburstFiles(source: string): Record<string, string> {
  return {
    'gamelogic/scripts-manifest.json': JSON.stringify({ strings: { en: 'gamelogic/strings.js' }, order: ['gamelogic/logic.js'] }),
    'gamelogic/strings.js': '',
    'gamelogic/logic.js': source,
  };
}

test('sweep discovers renamed keys and ordinary aim properties in an official-style script', () => {
  const files = Object.fromEntries(Object.values(FILES).map((file) => [file, '']));
  withGame({ ...files, '_strings.js': '', [FILES.frame2]: officialSource }, (dir) => {
    const result = findOfficialNames(dir);
    for (const key of keys) assert.equal(result.found[key], officialExpected[key], key);
  });
});

test('sweep discovers different names in minified Sad Burst without trusting old mappings', () => {
  const decoys = Object.values(officialExpected).join(';') + ';';
  withGame(sadburstFiles(sadburstSource + decoys), (dir) => {
    const result = findSadburstNames(dir, [{ label: 'old client', names: officialExpected }]);
    for (const key of keys) {
      assert.equal(result.found[key], sadburstExpected[key], key);
      assert.equal(result.info[key]?.file, 'pattern', key);
    }
    assert.equal(result.problems.length, 0);
  });
});

test('sweep does not accept a stale name merely because it appears in a new client', () => {
  withGame(sadburstFiles(Object.values(officialExpected).join(';')), (dir) => {
    const result = findSadburstNames(dir, [{ label: 'old client', names: officialExpected }]);
    for (const key of keys) assert.ok(result.missing.includes(key), key);
  });
});

test('sweep finds the X, left and right keys where Sad Burst sets them by PB2Action, not by key code', () => {
  const byAction = sadburstSource.replace(
    '$.keyCode===88&&($икс=!0),($.keyCode===65||$.keyCode===37)&&($лево=!0),($.keyCode===68||$.keyCode===39)&&($право=!0);',
    '$нажато($,PB2Action.FALL)&&($икс=!0),$нажато($,PB2Action.MOVE_LEFT)&&($лево=!0),$нажато($,PB2Action.MOVE_RIGHT)&&($право=!0);',
  );
  assert.notEqual(byAction, sadburstSource);
  withGame(sadburstFiles(byAction), (dir) => {
    const result = findSadburstNames(dir, []);
    for (const key of ['ragdollKey', 'keyLeft', 'keyRight'] as const) assert.equal(result.found[key], sadburstExpected[key], key);
  });
});
