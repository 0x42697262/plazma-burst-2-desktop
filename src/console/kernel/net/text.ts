export const REDACTED = '‹redacted›';

export const TEXT = Object.freeze({
  cutPart: (shownStart: string, length: number) => `${shownStart}...(${length} chars)`,
});
