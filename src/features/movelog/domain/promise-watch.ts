import { OBSERVED_BIT, RESOURCE } from '../constants.ts';
import { BLOB_METHODS, CLIPBOARD_METHOD, DIGEST_METHOD, PEER_METHODS, PROMISE_CLASS } from '../keys.ts';
import { sizeOfValue } from './asset.ts';

export type SettledFacts = Readonly<{ method: string; args: readonly unknown[]; value: unknown; isApp: boolean }>;
export type PromiseWatch = Readonly<{
  className: string;
  method: string;
  bit: number;
  done: number;
  failed: number;
  size(facts: SettledFacts): number | null;
  detail(facts: SettledFacts): string;
}>;

const textOf = (value: unknown): string => (typeof value === 'string' ? value : '');
const algorithmOf = (algorithm: unknown): string => (typeof algorithm === 'object' && algorithm !== null ? textOf((algorithm as { name?: unknown }).name) : textOf(algorithm));
const methodName = ({ method }: SettledFacts): string => method;
const noDetail = (): string => '';

const DIGEST: PromiseWatch = Object.freeze({
  className: PROMISE_CLASS.crypto, method: DIGEST_METHOD, bit: OBSERVED_BIT.digests, done: RESOURCE.digestDone, failed: RESOURCE.digestFailed,
  size: ({ args }: SettledFacts) => sizeOfValue(args[1]),
  detail: ({ args }: SettledFacts) => algorithmOf(args[0]),
});

const CLIPBOARD_READ: PromiseWatch = Object.freeze({
  className: PROMISE_CLASS.clipboard, method: CLIPBOARD_METHOD.read, bit: OBSERVED_BIT.clipboard, done: RESOURCE.clipboardRead, failed: RESOURCE.clipboardFailed,
  size: ({ value }: SettledFacts) => sizeOfValue(value),
  detail: ({ value, isApp }: SettledFacts) => (isApp ? '' : textOf(value)),
});

const CLIPBOARD_WRITE: PromiseWatch = Object.freeze({
  className: PROMISE_CLASS.clipboard, method: CLIPBOARD_METHOD.write, bit: OBSERVED_BIT.clipboard, done: RESOURCE.clipboardWritten, failed: RESOURCE.clipboardFailed,
  size: ({ args }: SettledFacts) => sizeOfValue(args[0]),
  detail: noDetail,
});

const blobWatch = (method: string): PromiseWatch => Object.freeze({
  className: PROMISE_CLASS.blob, method, bit: OBSERVED_BIT.blobs, done: RESOURCE.blobRead, failed: RESOURCE.blobFailed,
  size: ({ value }: SettledFacts) => sizeOfValue(value),
  detail: methodName,
});

const peerWatch = (method: string): PromiseWatch => Object.freeze({
  className: PROMISE_CLASS.peerConnection, method, bit: OBSERVED_BIT.peerConnection, done: RESOURCE.peerStep, failed: RESOURCE.peerFailed,
  size: () => null,
  detail: methodName,
});

export const PROMISE_WATCHES: readonly PromiseWatch[] = Object.freeze([
  DIGEST, CLIPBOARD_READ, CLIPBOARD_WRITE, ...BLOB_METHODS.map(blobWatch), ...PEER_METHODS.map(peerWatch),
]);
