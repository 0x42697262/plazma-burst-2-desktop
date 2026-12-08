import { INPUT_STYLE, THEME } from '#console/kernel/ui/keys.ts';

export const LAST_WORD = /\S*$/;
export const WORD = /\S+/g;
export const ASSIGNMENT = '=';
export const OPTION = /--[a-z][a-z0-9_-]*/gi;
export const ELEMENT_ID = Object.freeze({ ghost: 'pb2-autocomplete-ghost', list: 'pb2-autocomplete-list' });
export const EVENT = Object.freeze({ input: 'input', click: 'click', focus: 'focus', select: 'select', keyup: 'keyup', keyDown: 'keydown', scroll: 'scroll', mouseDown: 'mousedown' });
export const DIRECTION = Object.freeze({ up: 'up', down: 'down' });
export const SHOWN_DISPLAY = 'flex';
export const TRANSPARENT = 'transparent';
export const DESCRIPTION_SEPARATOR = '  ';
export const ARIA_HIDDEN = Object.freeze({ key: 'aria-hidden', value: 'true' });
export const scrollOffset = (scroll: number): string => `translateX(-${scroll}px)`;
export const GHOST_STYLE = Object.freeze({
  ...INPUT_STYLE, border: '1px solid transparent', fontFamily: THEME.font, color: 'transparent',
  display: 'none', alignItems: 'center', whiteSpace: 'pre', overflow: 'hidden', pointerEvents: 'none',
});
export const LIST_STYLE = Object.freeze({
  position: 'absolute', left: INPUT_STYLE.left, bottom: '50px', maxWidth: INPUT_STYLE.width,
  display: 'none', flexDirection: 'column-reverse', background: '#0E2236', border: THEME.inputBorder,
  boxShadow: '0 2px 8px #0008', fontSize: '8px', overflow: 'hidden',
});
export const ITEM_STYLE = Object.freeze({ padding: '3px 6px', whiteSpace: 'nowrap', cursor: 'pointer' });
export const NOTE_STYLE = Object.freeze({ fontStyle: 'italic' });
