import { NAME_SEPARATOR } from './keys.ts';

export const TEXT = Object.freeze({
  created: (root: string, names: readonly string[]): string => `Created folders in ${root}: ${names.join(NAME_SEPARATOR)}`,
  notCreated: (folder: string, reason: string): string => `Could not create ${folder}: ${reason}`,
});
