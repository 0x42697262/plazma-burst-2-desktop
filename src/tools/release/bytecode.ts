import { Module } from 'node:module';
import vm from 'node:vm';
import v8 from 'node:v8';
import { EAGER_COMPILE_FLAG, ELECTRON_MODULE_NAME, LINE_JOIN } from './keys.ts';
import { TEXT } from './text.ts';

export type SpawnOutcome = Readonly<{ stdout?: string | null; stderr?: string | null; error?: Error | undefined }>;

export const outputOf = ({ stdout, stderr, error }: SpawnOutcome): string => [error?.message, stdout, stderr].filter(Boolean).join(LINE_JOIN);

export function electronBinaryOf(load: (name: string) => unknown): string {
  const binary = load(ELECTRON_MODULE_NAME);
  if (typeof binary !== 'string') throw new Error(TEXT.noElectronBinary);
  return binary;
}

export function compileToBytecode(source: string, filename: string): Buffer {
  v8.setFlagsFromString(EAGER_COMPILE_FLAG);
  return new vm.Script(Module.wrap(source), { filename }).createCachedData();
}
