export type ModRule = Readonly<{
  category: string;
  gamePrefix: string;
  fileName: RegExp;
  extensions: readonly string[];
}>;

export type ModTarget = Readonly<{
  category: string;
  fileName: string;
  extensions: readonly string[];
}>;
