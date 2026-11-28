import {
  BYTE_BITS, SHA256_BITS_HIGH_SHIFT, SHA256_BLOCK_BYTES, SHA256_INITIAL, SHA256_LENGTH_BYTES, SHA256_PAD_MARK, SHA256_ROUND, SHA256_SCHEDULE_OFFSETS,
  SHA256_SIGMA, SHA256_STATE_WORDS, SHA256_WORDS, SHA256_WORD_BYTES, WORD_BITS,
} from '../constants.ts';

const rotate = (value: number, bits: number): number => (value >>> bits) | (value << (WORD_BITS - bits));
const sigma = (value: number, [first, second, shift]: readonly number[]): number => rotate(value, first ?? 0) ^ rotate(value, second ?? 0) ^ (value >>> (shift ?? 0));
const bigSigma = (value: number, [first, second, third]: readonly number[]): number => rotate(value, first ?? 0) ^ rotate(value, second ?? 0) ^ rotate(value, third ?? 0);

function padded(message: Uint8Array): Uint8Array {
  const blocks = Math.ceil((message.length + 1 + SHA256_LENGTH_BYTES) / SHA256_BLOCK_BYTES);
  const bytes = new Uint8Array(blocks * SHA256_BLOCK_BYTES);
  bytes.set(message);
  bytes[message.length] = SHA256_PAD_MARK;
  const view = new DataView(bytes.buffer);
  const bitLength = message.length * BYTE_BITS;
  view.setUint32(bytes.length - SHA256_LENGTH_BYTES, Math.floor(bitLength / SHA256_BITS_HIGH_SHIFT));
  view.setUint32(bytes.length - SHA256_WORD_BYTES, bitLength >>> 0);
  return bytes;
}

function compress(state: number[], view: DataView, start: number): void {
  const schedule = new Array<number>(SHA256_WORDS);
  for (let index = 0; index < SHA256_WORDS; index++) {
    if (index < SHA256_SCHEDULE_OFFSETS.far) {
      schedule[index] = view.getUint32(start + index * SHA256_WORD_BYTES);
      continue;
    }
    const far = schedule[index - SHA256_SCHEDULE_OFFSETS.far] ?? 0;
    const sigmaZero = sigma(schedule[index - SHA256_SCHEDULE_OFFSETS.sigmaZero] ?? 0, SHA256_SIGMA.smallZero);
    const near = schedule[index - SHA256_SCHEDULE_OFFSETS.near] ?? 0;
    const sigmaOne = sigma(schedule[index - SHA256_SCHEDULE_OFFSETS.sigmaOne] ?? 0, SHA256_SIGMA.smallOne);
    schedule[index] = (far + sigmaZero + near + sigmaOne) >>> 0;
  }
  let [first = 0, second = 0, third = 0, fourth = 0, fifth = 0, sixth = 0, seventh = 0, eighth = 0] = state;
  for (let index = 0; index < SHA256_WORDS; index++) {
    const choice = (fifth & sixth) ^ (~fifth & seventh);
    const temporaryOne = (eighth + bigSigma(fifth, SHA256_SIGMA.bigOne) + choice + (SHA256_ROUND[index] ?? 0) + (schedule[index] ?? 0)) >>> 0;
    const majority = (first & second) ^ (first & third) ^ (second & third);
    const temporaryTwo = (bigSigma(first, SHA256_SIGMA.bigZero) + majority) >>> 0;
    eighth = seventh;
    seventh = sixth;
    sixth = fifth;
    fifth = (fourth + temporaryOne) >>> 0;
    fourth = third;
    third = second;
    second = first;
    first = (temporaryOne + temporaryTwo) >>> 0;
  }
  [first, second, third, fourth, fifth, sixth, seventh, eighth].forEach((value, index) => { state[index] = ((state[index] ?? 0) + value) >>> 0; });
}

export function sha256(message: Uint8Array): Uint8Array {
  const bytes = padded(message);
  const view = new DataView(bytes.buffer);
  const state = [...SHA256_INITIAL];
  for (let start = 0; start < bytes.length; start += SHA256_BLOCK_BYTES) compress(state, view, start);
  const digest = new Uint8Array(SHA256_STATE_WORDS * SHA256_WORD_BYTES);
  const digestView = new DataView(digest.buffer);
  state.forEach((word, index) => { digestView.setUint32(index * SHA256_WORD_BYTES, word); });
  return digest;
}
