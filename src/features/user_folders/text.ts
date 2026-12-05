export const TEXT = Object.freeze({
  created: (root: string, names: readonly string[]): string => `Created folders in ${root}: ${names.join(', ')}`,
  notCreated: (folder: string, reason: string): string => `Could not create ${folder}: ${reason}`,
});
