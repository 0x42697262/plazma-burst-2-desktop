import { HEX_BYTE_WIDTH, HEX_RADIX, LOGIN_HASH_BYTES } from '../constants.ts';
import { HEX_PAD } from '../keys.ts';
import { sha256 } from './sha256.ts';

const encoder = new TextEncoder();

export const loginHash = (login: string): Uint8Array => (login
  ? sha256(encoder.encode(login.toLowerCase())).slice(0, LOGIN_HASH_BYTES)
  : new Uint8Array(LOGIN_HASH_BYTES));

export const hexOf = (bytes: Uint8Array): string => [...bytes].map((byte) => byte.toString(HEX_RADIX).padStart(HEX_BYTE_WIDTH, HEX_PAD)).join('');
