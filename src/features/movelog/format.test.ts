import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { createRecordEncoder, keyframeMaskOf } from './domain/encoder.ts';
import { EMPTY_SAMPLE, maskOf, type Header, type Sample } from './domain/format.ts';
import { joinBytes } from './domain/bytes.ts';
import { readLog } from './domain/reader.ts';
import { summarize } from './domain/summary.ts';
import { sha256 } from './domain/sha256.ts';
import { hexOf, loginHash } from './domain/login-hash.ts';
import { eventChunk, fileStart, frameChunks, headerChunk, playerChunk, stringChunk } from './domain/writer.ts';
import { EVENT_TAG, FIELD_BIT, FORMAT_VERSION, FIELD_BITS, KEYFRAME_FRAMES, PRESENT_BIT, ROLE } from './constants.ts';

const ALL_FIELDS = maskOf([...FIELD_BITS, PRESENT_BIT.fireKey, PRESENT_BIT.limpKey, PRESENT_BIT.onGround]);
const HEADER: Header = {
  gameBuild: 'v1769098419', mapId: 'jeka01-selfboost', matchId: '', role: ROLE.singleplayer, ranked: false,
  startTime: 1767225600123.5, localSlot: 0, filter: 'all', presentFields: ALL_FIELDS,
};
const bit = (field: number) => 1 << field;
const at = (positionX: number, positionY: number, more: Partial<Sample> = {}): Sample => ({ ...EMPTY_SAMPLE, hp: 100, gun: 0xffff, control: 100, x: positionX, y: positionY, ...more });

test('sha256 matches node:crypto, and a login hash is 8 bytes of the lowercased login, zero for none', () => {
  for (const text of ['', 'abc', 'a'.repeat(55), 'b'.repeat(56), 'c'.repeat(64), 'Ünïcode ☃'.repeat(20)]) {
    assert.equal(hexOf(sha256(new TextEncoder().encode(text))), createHash('sha256').update(text).digest('hex'), JSON.stringify(text));
  }
  assert.equal(hexOf(loginHash('Bob')), createHash('sha256').update('bob').digest('hex').slice(0, 16));
  assert.equal(hexOf(loginHash('')), '0000000000000000');
});

test('the encoder writes a keyframe first, then only the fields that changed, nothing when nothing did', () => {
  const encoder = createRecordEncoder(ALL_FIELDS);
  const first = encoder.encode(3, at(800, -160));
  assert.equal(first.keyframe, true);
  assert.equal(first.record?.mask, keyframeMaskOf(ALL_FIELDS));
  assert.equal(first.record.mask & bit(FIELD_BIT.delta), 0, 'a keyframe has no position change');
  assert.equal(encoder.encode(3, at(800, -160)).record, null, 'nothing changed');
  const moved = encoder.encode(3, at(816, -160, { vx: 250 }));
  assert.equal(moved.record?.mask, bit(FIELD_BIT.delta) | bit(FIELD_BIT.velocity));
  assert.deepEqual([moved.record.dx, moved.record.dy], [16, 0]);
  const keys = encoder.encode(3, at(816, -160, { vx: 250, keys: 0b10 }));
  assert.equal(keys.record?.mask, bit(FIELD_BIT.keys));
});

test('a jump of more than 400 px is a teleport with an absolute position; every 60 frames a keyframe', () => {
  const encoder = createRecordEncoder(ALL_FIELDS);
  encoder.encode(1, at(0, 0));
  const jumped = encoder.encode(1, at(401 * 8, 0));
  assert.equal(jumped.teleported, true);
  assert.equal(jumped.record?.mask, bit(FIELD_BIT.position));
  let keyframes = 0;
  for (let frame = 0; frame < KEYFRAME_FRAMES * 2; frame++) if (encoder.encode(1, at(401 * 8, 0)).keyframe) keyframes++;
  assert.equal(keyframes, 2);
  assert.equal(encoder.encode(1, at(401 * 8, 0), true).keyframe, true, 'a forced keyframe');
});

test('fields the game build cannot read are never written', () => {
  const noAim = ALL_FIELDS & ~bit(FIELD_BIT.aim) & ~bit(FIELD_BIT.control);
  const encoder = createRecordEncoder(noAim);
  const first = encoder.encode(0, at(0, 0, { aimX: 50 }));
  assert.equal(first.record?.mask, keyframeMaskOf(noAim));
  assert.equal(first.record.mask & bit(FIELD_BIT.aim), 0);
  assert.equal(encoder.encode(0, at(0, 0, { aimX: 70, control: 20 })).record, null);
});

function sampleLog(): { bytes: Uint8Array; samples: Sample[] } {
  const encoder = createRecordEncoder(ALL_FIELDS);
  const samples = [at(1264 * 8, -520 * 8, { gun: 0 }), at(1270 * 8, -521 * 8, { gun: 0, vx: 300, keys: 0b10 }), at(1270 * 8, -521 * 8, { gun: 0, vx: 300, keys: 0b10 }), at(9000 * 8, 40 * 8, { gun: 0 })];
  const parts = [fileStart(), headerChunk(HEADER), stringChunk(0, 'gun_rifle'), playerChunk({ slot: 0, loginHash: loginHash('bob'), team: 13, isLocal: true })];
  samples.forEach((sample, frame) => {
    const encoded = encoder.encode(0, sample);
    parts.push(...frameChunks({ frame: frame === 3 ? 7 : frame, time: frame * 16, step: 500, fps: 60, flags: 1, records: encoded.record ? [encoded.record] : [] }));
    if (encoded.teleported) parts.push(eventChunk({ frame: 7, tag: EVENT_TAG.teleport, slot: 0 }));
  });
  parts.push(eventChunk({ frame: 7, tag: EVENT_TAG.mark, label: 'boost ✓' }), eventChunk({ frame: 7, tag: EVENT_TAG.roundRestart }), eventChunk({ frame: 7, tag: EVENT_TAG.end }));
  return { bytes: joinBytes(parts), samples };
}

test('round trip: header, strings, players, frames with change masks, events, gaps', () => {
  const { bytes, samples } = sampleLog();
  assert.equal(new TextDecoder().decode(bytes.subarray(0, 5)), 'PB2ML');
  assert.equal(bytes[5], FORMAT_VERSION);
  const log = readLog(bytes);
  assert.deepEqual(log.header, HEADER);
  assert.deepEqual(log.strings, ['gun_rifle']);
  assert.deepEqual(log.players.map((player) => [player.slot, hexOf(player.loginHash), player.team, player.isLocal, player.afterFrame]), [[0, hexOf(loginHash('bob')), 13, true, -1]]);
  assert.deepEqual(log.frames.map((frame) => [frame.frame, frame.time, frame.step, frame.fps, frame.flags, frame.records.length]), [[0, 0, 500, 60, 1, 1], [1, 16, 500, 60, 1, 1], [2, 32, 500, 60, 1, 0], [7, 48, 500, 60, 1, 1]]);
  const decoded = log.frames.flatMap((frame) => frame.records.map((record) => record.sample));
  assert.deepEqual(decoded, [samples[0], samples[1], samples[3]]);
  assert.equal(log.frames[1]?.records[0]?.mask, bit(FIELD_BIT.delta) | bit(FIELD_BIT.velocity) | bit(FIELD_BIT.keys));
  assert.deepEqual(log.events.map((event) => [event.frame, event.tag, event.slot ?? event.label ?? null]), [[7, EVENT_TAG.teleport, 0], [7, EVENT_TAG.mark, 'boost ✓'], [7, EVENT_TAG.roundRestart, null], [7, EVENT_TAG.end, null]]);
  const summary = summarize(log);
  assert.deepEqual(summary.gaps, [{ after: 2, missing: 4, ms: 16 }]);
  assert.equal(summary.frames, 4);
  assert.equal(summary.durationMs, 48);
  assert.equal(summary.records, 3);
  assert.deepEqual(summary.marks, [{ frame: 7, label: 'boost ✓' }]);
  assert.equal(summary.ended, true);
  assert.equal(summary.truncated, false);
});

test('a file cut anywhere reads up to its last whole chunk', () => {
  const { bytes } = sampleLog();
  const whole = readLog(bytes);
  for (let length = 6; length < bytes.length; length++) {
    const cut = readLog(bytes.subarray(0, length));
    assert.ok(cut.frames.length <= whole.frames.length);
    assert.ok(cut.events.length <= whole.events.length);
  }
  const lastEventCut = readLog(bytes.subarray(0, bytes.length - 1));
  assert.equal(lastEventCut.truncated, true);
  assert.equal(summarize(lastEventCut).ended, false);
  assert.equal(lastEventCut.frames.length, whole.frames.length);
  assert.throws(() => readLog(new TextEncoder().encode('hello there')), /not a movement log/);
  assert.throws(() => readLog(Uint8Array.of(...new TextEncoder().encode('PB2ML'), 9)), /newer/);
});

test('unknown chunks are skipped; a frame with more than 255 records is split and joined again', () => {
  const encoder = createRecordEncoder(ALL_FIELDS);
  const records = Array.from({ length: 300 }, (_, slot) => encoder.encode(slot, at(slot * 8, 0)).record).filter((record) => record !== null);
  const chunks = frameChunks({ frame: 0, time: 0, step: 1000, fps: 30, flags: 0, records });
  assert.equal(chunks.length, 2);
  const unknown = Uint8Array.of(99, 3, 0, 0, 0, 1, 2, 3);
  const log = readLog(joinBytes([fileStart(), headerChunk(HEADER), unknown, ...chunks]));
  assert.equal(log.frames.length, 1);
  assert.equal(log.frames[0]?.records.length, 300);
  assert.equal(log.frames[0]?.records[299]?.sample.x, 299 * 8);
  assert.equal(log.truncated, false);
});

test('values that do not fit are clamped', () => {
  const encoder = createRecordEncoder(ALL_FIELDS);
  const record = encoder.encode(0, at(0, 0, { vx: 99999, aimY: -99999, hp: 400, crouch: -3 })).record;
  assert.ok(record);
  const log = readLog(joinBytes([fileStart(), headerChunk(HEADER), ...frameChunks({ frame: 0, time: 0, step: 70000, fps: 60, flags: 0, records: [record] })]));
  const sample = log.frames[0]?.records[0]?.sample;
  assert.deepEqual([sample?.vx, sample?.aimY, sample?.hp, sample?.crouch, log.frames[0]?.step], [32767, -32768, 255, 0, 65535]);
});
