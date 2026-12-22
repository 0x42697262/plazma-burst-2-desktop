import { FIELD, decodeNumber, escField, joinParts, splitParts, unescField } from './codec.ts';
import { FIRST_RELIABLE_FIELD, RELIABLE_FIELD_STRIDE } from './constants.ts';
import { PASSWORD_FIELD, RELIABLE_TYPE_PREFIX, SECRET_MESSAGE } from './keys.ts';
import { REDACTED } from './text.ts';

type PartRedactor = (part: string) => string;
export type TypeNameOf = (type: number) => string | null;

const hideWhole: PartRedactor = (part) => (part === '' ? part : REDACTED);

const hideJsonField = (field: string): PartRedactor => (part) => {
  let parsed: unknown;
  try {
    parsed = JSON.parse(part);
  } catch {
    return part;
  }
  const isObjectWithSecret = typeof parsed === 'object' && parsed !== null && !Array.isArray(parsed)
    && typeof (parsed as Record<string, unknown>)[field] === 'string' && (parsed as Record<string, string>)[field] !== '';
  return isObjectWithSecret ? JSON.stringify({ ...(parsed as Record<string, unknown>), [field]: REDACTED }) : part;
};

export const SECRET_PARTS: Readonly<Record<string, Readonly<Record<number, PartRedactor>>>> = Object.freeze({
  [SECRET_MESSAGE.authenticate]: { 2: hideWhole },
  [SECRET_MESSAGE.joinMatch]: { 5: hideWhole },
  [SECRET_MESSAGE.createMatch]: { 1: hideJsonField(PASSWORD_FIELD) },
});

export function redactParts(typeName: string, parts: readonly string[]): string[] {
  const rules = SECRET_PARTS[typeName];
  if (!rules) return [...parts];
  return parts.map((part, index) => {
    const redactor = rules[index];
    return redactor ? redactor(part) : part;
  });
}

const samePartsAs = (first: readonly string[], second: readonly string[]): boolean => first.length === second.length && first.every((part, index) => part === second[index]);

function shortTypeName(firstPart: string | undefined, digits: string, typeName: TypeNameOf): string {
  const type = decodeNumber(firstPart, digits);
  return (type === null ? null : typeName(type))?.replace(RELIABLE_TYPE_PREFIX, '') ?? '';
}

export function redactPacket(text: string, digits: string, typeName: TypeNameOf): string {
  const fields = text.split(FIELD);
  let changed = false;
  for (let index = FIRST_RELIABLE_FIELD + 1; index < fields.length; index += RELIABLE_FIELD_STRIDE) {
    const parts = splitParts(unescField(fields[index] ?? ''));
    const redacted = redactParts(shortTypeName(parts[0], digits, typeName), parts);
    if (samePartsAs(parts, redacted)) continue;
    fields[index] = escField(joinParts(redacted));
    changed = true;
  }
  return changed ? fields.join(FIELD) : text;
}
