export const TEXT = Object.freeze({
  found: (folder: string, total: number, perCategory: string): string => `Mods: ${total} files in ${folder} (${perCategory})`,
  served: (category: string, gameFile: string, modFile: string): string => `Mod ${category}: ${modFile} replaces ${gameFile}`,
  notCreated: (folder: string, reason: string): string => `Mods: could not create ${folder}: ${reason}`,
  tooLarge: (category: string, modFile: string, megabytes: number): string => `Mod ${category}: ${modFile} is larger than ${megabytes} MB, so the game keeps its own file`,
  notRead: (file: string, reason: string): string => `Mods: could not read ${file}: ${reason}`,
});
