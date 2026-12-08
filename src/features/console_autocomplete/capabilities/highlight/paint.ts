import { COLOR, OPTION_PREFIX } from '#console/kernel/core/keys.ts';
import type { Painted } from '../../services/extensions.ts';
import { TOKEN, WORD_KIND, type WordKind } from './keys.ts';

export type KindOf = (word: string, isTyping: boolean) => WordKind;

const KIND_COLOR: Readonly<Record<WordKind, string>> = Object.freeze({
  [WORD_KIND.known]: COLOR.ok, [WORD_KIND.partial]: COLOR.plain, [WORD_KIND.unknown]: COLOR.error,
});

export function paintLine(value: string, kindOf: KindOf): Painted[] {
  const painted: Painted[] = [];
  let expectsCommand = true;
  for (const match of value.matchAll(TOKEN)) {
    const [text, space, quoted, separator] = match;
    const isLast = (match.index ?? 0) + text.length === value.length;
    if (space) painted.push({ text, color: COLOR.plain });
    else if (separator) {
      painted.push({ text, color: COLOR.muted });
      expectsCommand = true;
    } else if (quoted) {
      painted.push({ text, color: COLOR.notice });
      expectsCommand = false;
    } else if (expectsCommand) {
      painted.push({ text, color: KIND_COLOR[kindOf(text, isLast)] });
      expectsCommand = false;
    } else painted.push({ text, color: text.startsWith(OPTION_PREFIX) ? COLOR.title : COLOR.plain });
  }
  return painted;
}
