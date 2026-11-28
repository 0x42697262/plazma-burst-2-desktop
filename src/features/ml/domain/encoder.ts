import { FIELD_BIT, FIELD_BITS, KEYFRAME_FRAMES, TELEPORT_UNITS } from '../constants.ts';
import { CHANGE_LAYOUT, bitOf, maskOf, type EncodedRecord, type Sample } from './format.ts';

type SlotMemory = { last: Sample; sinceKeyframe: number };

export type Encoded = Readonly<{ record: EncodedRecord | null; teleported: boolean; keyframe: boolean }>;

export type RecordEncoder = Readonly<{
  encode(slot: number, sample: Sample, forceKeyframe?: boolean): Encoded;
  forget(slot: number): void;
  forgetAll(): void;
  knows(slot: number): boolean;
}>;

const NO_RECORD: Encoded = Object.freeze({ record: null, teleported: false, keyframe: false });

export function keyframeMaskOf(presentFields: number): number {
  const fieldBits = presentFields & maskOf(FIELD_BITS);
  return (fieldBits | bitOf(FIELD_BIT.position)) & ~bitOf(FIELD_BIT.delta);
}

export function createRecordEncoder(presentFields: number): RecordEncoder {
  const keyframeMask = keyframeMaskOf(presentFields);
  const memory = new Map<number, SlotMemory>();

  function changedFields(last: Sample, sample: Sample): number {
    let mask = 0;
    for (const field of CHANGE_LAYOUT) {
      const isPresent = (keyframeMask & bitOf(field.bit)) !== 0;
      if (isPresent && field.keys.some((key) => sample[key] !== last[key])) mask |= bitOf(field.bit);
    }
    return mask;
  }

  function encode(slot: number, sample: Sample, forceKeyframe = false): Encoded {
    const known = memory.get(slot);
    const isKeyframe = !known || forceKeyframe || known.sinceKeyframe + 1 >= KEYFRAME_FRAMES;
    if (isKeyframe) {
      memory.set(slot, { last: sample, sinceKeyframe: 0 });
      return { record: { slot, mask: keyframeMask, sample, dx: 0, dy: 0 }, teleported: false, keyframe: true };
    }
    known.sinceKeyframe++;
    const dx = sample.x - known.last.x;
    const dy = sample.y - known.last.y;
    const teleported = Math.abs(dx) > TELEPORT_UNITS || Math.abs(dy) > TELEPORT_UNITS;
    const moved = dx !== 0 || dy !== 0;
    let mask = changedFields(known.last, sample);
    if (teleported) mask |= bitOf(FIELD_BIT.position);
    else if (moved) mask |= bitOf(FIELD_BIT.delta);
    if (!mask) return NO_RECORD;
    known.last = sample;
    return { record: { slot, mask, sample, dx, dy }, teleported, keyframe: false };
  }

  return Object.freeze({
    encode,
    forget: (slot: number) => { memory.delete(slot); },
    forgetAll: () => { memory.clear(); },
    knows: (slot: number) => memory.has(slot),
  });
}
