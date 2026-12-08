export const TOKEN = /(\s+)|("[^"]*"?)|(;)|([^\s;"]+)/g;
export const WORD_KIND = Object.freeze({ known: 'known', partial: 'partial', unknown: 'unknown' });
export type WordKind = typeof WORD_KIND[keyof typeof WORD_KIND];
