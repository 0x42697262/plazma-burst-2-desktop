export const MAGIC = 'PB2ML';
export const HEX_PAD = '0';

export const NUMBER_KIND = Object.freeze({ u8: 'u8', u16: 'u16', i16: 'i16', i32: 'i32' } as const);
export type NumberKind = typeof NUMBER_KIND[keyof typeof NUMBER_KIND];
