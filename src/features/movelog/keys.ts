import { SAVE_STORAGE_KEY } from '#kernel/game-save/keys.ts';
import { EVENT_TARGET_KIND, STREAM_TAG } from './constants.ts';

export const MAGIC = 'PB2ML';
export const HEX_PAD = '0';

export const NUMBER_KIND = Object.freeze({ u8: 'u8', u16: 'u16', i16: 'i16', i32: 'i32' } as const);
export type NumberKind = typeof NUMBER_KIND[keyof typeof NUMBER_KIND];

export const FILTER_MODE = Object.freeze({ all: 'all', only: 'only', except: 'except' } as const);
export type FilterMode = typeof FILTER_MODE[keyof typeof FILTER_MODE];
export const SELECTOR_KIND = Object.freeze({ me: 'me', slot: 'slot', name: 'name' } as const);
export const ME_WORD = 'me';
export const SLOT_WORD = /^\d+$/;
export const LIST_SEPARATOR = ',';
export const MAP_LIST_SEPARATOR = /[\s,]+/;
export const DESCRIPTION_SEPARATOR = ' ';
export const NAME_HASH_MARK = '#';

export const LOADING_FRAME = 'loading';
export const SCOPE_SEPARATOR = '|';
export const MULTIPLAYER_SCOPE = 'mp';
export const SINGLEPLAYER_SCOPE = 'sp';
export const RECORDING_ID_SEPARATOR = '-';

export const RECORDING_STATE = Object.freeze({ off: 'off', recording: 'recording', waiting: 'waiting' } as const);
export type RecordingState = typeof RECORDING_STATE[keyof typeof RECORDING_STATE];

export const LOG_EXTENSION = '.pb2ml';
export const RECORDING_ID = /^[A-Za-z0-9-]{1,40}$/;
export const LOG_FILE_NAME = /^[A-Za-z0-9_-]{1,160}\.pb2ml$/;
export const UNSAFE_MAP_CHARACTER = /[^A-Za-z0-9_-]/g;
export const SAFE_REPLACEMENT = '_';
export const UNKNOWN_MAP = 'unknown';
export const EXCLUSIVE_CREATE_FLAG = 'wx';
export const EXISTS_ERROR_CODE = 'EEXIST';
export const MISSING_ERROR_CODE = 'ENOENT';
export const OCTET_STREAM = 'application/octet-stream';
export const CONTENT_TYPE_HEADER = 'Content-Type';
export const PAGE_HIDE_EVENT = 'pagehide';

export const QUERY = Object.freeze({ recording: 'recording', map: 'map', file: 'file', slot: 'slot', limit: 'limit' });
export const LINE_BREAK = '\n';

export const COMMAND = Object.freeze({ name: 'movelog' });
export const REPLAY_TAP_SYMBOL = 'pb2.movelog.replay';
export const SEED_QUERY = 'seed';
export const SESSION_QUERY = Object.freeze({ load: 'load', copied: 'copied' });
export const FRESH_PARTITION_PREFIX = 'movelog-replay-';
export const COPIED_STORAGE_KEYS: readonly string[] = Object.freeze([SAVE_STORAGE_KEY]);
export const BLANK_PAGE = '<!doctype html><title></title>';
export const readStorageScript = (namesJson: string): string => `Object.fromEntries(${namesJson}.map((name) => [name, localStorage.getItem(name)]))`;
export const setItemCall = (nameJson: string, valueJson: string): string => `localStorage.setItem(${nameJson},${valueJson});`;
export const copyInScript = (setItemCalls: string): string => `<script>try{localStorage.clear();${setItemCalls}}catch{}</script>`;
export const SEED_QUERY_JOIN = '?';
export const ATTRIBUTE_AMPERSAND = /&/g;
export const ESCAPED_AMPERSAND = '&amp;';
export const SEED_FLAG = '--random-seed=';
export const SEED_FLAG_PATTERN = /--random-seed=\S*/g;
export const JS_FLAGS_SWITCH = 'js-flags';
export const JS_FLAGS_JOIN = ' ';
export const NETWORK_TAP_OWNER = 'movelog.replay';
export const SETTINGS_JOIN = '; ';
export const SETTING_PAIR_JOIN = '=';
export const SETTING_PAIR = (key: string, value: string): string => `${key}${SETTING_PAIR_JOIN}${value}`;
export const ID_LIST_JOIN = ',';
export const SETTING = Object.freeze({ auto: 'movelog_auto', maps: 'movelog_maps' });
export const START_OPTION = Object.freeze({ keep: 'keep', only: 'only', except: 'except', replay: 'replay', now: 'now' });
export const DUMP_OPTION = Object.freeze({ slot: 'slot', limit: 'limit' });
export const LIST_NUMBER = /^\d+$/;
export const WORD_JOIN = ' ';
export const DATA_MOVELOG_FOLDER = 'data/movelogs/';
export const CANVAS_TAG = 'CANVAS';
export const TEXT_FIELD_TAGS: readonly string[] = Object.freeze(['INPUT', 'TEXTAREA']);
export const INPUT_EVENT = Object.freeze({
  keyDown: 'keydown', keyUp: 'keyup', pointerMove: 'pointermove', mouseDown: 'mousedown', mouseUp: 'mouseup', click: 'click', contextMenu: 'contextmenu',
  wheel: 'wheel', focus: 'focus', blur: 'blur', visibility: 'visibilitychange', pointerLock: 'pointerlockchange', resize: 'resize', load: 'load',
  mouseOver: 'mouseover', mouseOut: 'mouseout', input: 'input',
} as const);
export const INPUT_EVENT_TAG: Readonly<Record<string, number>> = Object.freeze({
  [INPUT_EVENT.keyDown]: STREAM_TAG.keyDown, [INPUT_EVENT.keyUp]: STREAM_TAG.keyUp, [INPUT_EVENT.pointerMove]: STREAM_TAG.pointerMove,
  [INPUT_EVENT.mouseDown]: STREAM_TAG.mouseDown, [INPUT_EVENT.mouseUp]: STREAM_TAG.mouseUp, [INPUT_EVENT.click]: STREAM_TAG.click,
  [INPUT_EVENT.contextMenu]: STREAM_TAG.contextMenu, [INPUT_EVENT.wheel]: STREAM_TAG.wheel, [INPUT_EVENT.focus]: STREAM_TAG.focus, [INPUT_EVENT.blur]: STREAM_TAG.blur,
  [INPUT_EVENT.visibility]: STREAM_TAG.visibility, [INPUT_EVENT.pointerLock]: STREAM_TAG.pointerLock, [INPUT_EVENT.resize]: STREAM_TAG.view, [INPUT_EVENT.load]: STREAM_TAG.view,
  [INPUT_EVENT.mouseOver]: STREAM_TAG.mouseOver, [INPUT_EVENT.mouseOut]: STREAM_TAG.mouseOut, [INPUT_EVENT.input]: STREAM_TAG.input,
});
export const VIEW_EVENTS: readonly string[] = Object.freeze([INPUT_EVENT.resize, INPUT_EVENT.load]);
export const PASSWORD_INPUT_TYPE = 'password';
export const VISIBLE_STATE = 'visible';
export const HIDDEN_STATE = 'hidden';
export const SCALE_PATTERN = /scale\(\s*([-+0-9.eE]+)/;
export const IMPOSSIBLE_GLOBAL = 'LOW_HPS';
export const GAME_SETTING_GLOBALS: readonly string[] = Object.freeze([
  'UNLIMITED_SCREEN_REFRESH_RATE', 'FRAME_INTERPOLATION', 'CUSTOM_FPS_LIMIT', 'RENDER_RESOLUTION', 'SPRITE_DETAILS', 'LOCK_CURSOR', 'CURSOR_SENSITIVITY', 'MOUSE_WHEEL',
  'OVERSCROLL', 'VIOLENCE', 'QUICK_SAVE_ENABLED', 'CAMPAIGN_ABILITY', 'LOW_HPS', 'LEVEL_POINTER', 'SCREEN_FADE_EFFECTS', 'gravity', 'system_non_stop',
]);
export const GAME_SETTING_NAMES = Object.freeze(['fpsChoice', 'lowPhysics', 'zoom', 'mp', 'customMap', 'mapId', 'difficultyEasy', 'difficultyHard'] as const);
export const BIND_MODE = Object.freeze({ hold: 'hold', pass: 'pass', toggle: 'toggle' });
export const BIND_MODE_JOIN = ':';
export const bindKeyOf = (key: string, mode: string): string => (mode ? key + BIND_MODE_JOIN + mode : key);
export const COOKIE_SEPARATOR = '; ';
export const COOKIE_PAIR = '=';
export const PATH_SEPARATOR = '/';
export const DEVTOOLS_FRAME = '<anonymous>:';
export const STACK_LOCATION = /:\d+:\d+\)?\s*$/;
export const KEPT_STORAGE_KEYS: readonly string[] = Object.freeze(['debug']);
export const SCHEDULER = Object.freeze({ animationFrame: 'requestAnimationFrame', timeout: 'setTimeout', interval: 'setInterval', fetch: 'fetch' } as const);
export const EVENT_TARGET_CLASS = 'EventTarget';
export const LISTENER_METHOD = Object.freeze({ add: 'addEventListener', remove: 'removeEventListener' } as const);
export const HANDLER_PREFIX = 'on';
export const HANDLER_OWNER_CLASSES: readonly string[] = Object.freeze([
  'Document', 'HTMLElement', 'HTMLBodyElement', 'HTMLMediaElement', 'XMLHttpRequestEventTarget', 'XMLHttpRequest', 'WebSocket', 'RTCDataChannel', 'RTCPeerConnection',
  'IDBRequest', 'IDBOpenDBRequest', 'IDBTransaction', 'IDBDatabase', 'FileReader', 'MessagePort', 'Worker', 'BaseAudioContext', 'AudioScheduledSourceNode',
]);
export const RESPONSE_CLASS = 'Response';
export const BODY_METHODS: readonly string[] = Object.freeze(['arrayBuffer', 'text', 'json', 'blob', 'bytes', 'formData']);
export const ARRAY_BUFFER_METHOD = 'arrayBuffer';
export const AUDIO_CONTEXT_CLASSES: readonly string[] = Object.freeze(['BaseAudioContext', 'AudioContext']);
export const DECODE_AUDIO_METHOD = 'decodeAudioData';
export const CONTENT_LENGTH_HEADER = 'content-length';
export const DOCUMENT_CLASS = 'Document';
export const CURRENT_SCRIPT_PROPERTY = 'currentScript';
export const SRC_ATTRIBUTE = 'src';
export const FUNCTION_SHAPE: readonly string[] = Object.freeze(['name', 'length']);
export const EVENT_TYPE = Object.freeze({ load: 'load', error: 'error', success: 'success' } as const);
export const XHR_FAILURE_EVENTS: readonly string[] = Object.freeze(['error', 'timeout', 'abort']);
export const MEDIA_LOAD_EVENTS: readonly string[] = Object.freeze(['loadedmetadata', 'loadeddata', 'canplay', 'canplaythrough', 'error']);
export const EVENT_TARGET_CLASSES: readonly (readonly [string, number])[] = Object.freeze([
  ['HTMLImageElement', EVENT_TARGET_KIND.image], ['HTMLMediaElement', EVENT_TARGET_KIND.media], ['XMLHttpRequest', EVENT_TARGET_KIND.xhr],
  ['WebSocket', EVENT_TARGET_KIND.webSocket], ['RTCDataChannel', EVENT_TARGET_KIND.dataChannel], ['RTCPeerConnection', EVENT_TARGET_KIND.peerConnection],
  ['IDBRequest', EVENT_TARGET_KIND.storageRequest], ['IDBTransaction', EVENT_TARGET_KIND.storageTransaction], ['IDBDatabase', EVENT_TARGET_KIND.storageDatabase],
  ['FileReader', EVENT_TARGET_KIND.fileReader], ['MessagePort', EVENT_TARGET_KIND.messagePort], ['Worker', EVENT_TARGET_KIND.worker],
  ['BaseAudioContext', EVENT_TARGET_KIND.audio], ['AudioNode', EVENT_TARGET_KIND.audio], ['Element', EVENT_TARGET_KIND.element],
] as const);
export const PROMISE_THEN = 'then';
export const PROMISE_CLASS = Object.freeze({ crypto: 'SubtleCrypto', clipboard: 'Clipboard', blob: 'Blob', peerConnection: 'RTCPeerConnection' } as const);
export const DIGEST_METHOD = 'digest';
export const CLIPBOARD_METHOD = Object.freeze({ read: 'readText', write: 'writeText' } as const);
export const BLOB_METHODS: readonly string[] = Object.freeze(['text', 'arrayBuffer', 'bytes']);
export const PEER_METHODS: readonly string[] = Object.freeze(['createOffer', 'createAnswer', 'setLocalDescription', 'setRemoteDescription', 'addIceCandidate', 'getStats']);
export const DATA_URL_PROTOCOL = 'data:';
export const BLOB_URL_PROTOCOL = 'blob:';
export const DATA_URL_TYPE_END = /^([^;,]*)/;
