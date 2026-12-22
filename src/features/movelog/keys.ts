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
export const SEED_QUERY_JOIN = '?';
export const SEED_FLAG = '--random-seed=';
export const SEED_FLAG_PATTERN = /--random-seed=\S*/g;
export const JS_FLAGS_SWITCH = 'js-flags';
export const JS_FLAGS_JOIN = ' ';
export const NETWORK_TAP_OWNER = 'movelog.replay';
export const SETTINGS_JOIN = '; ';
export const SETTING_PAIR = (key: string, value: string): string => `${key}=${value}`;
export const SETTING = Object.freeze({ auto: 'movelog_auto', maps: 'movelog_maps' });
export const START_OPTION = Object.freeze({ keep: 'keep', only: 'only', except: 'except', replay: 'replay' });
export const DUMP_OPTION = Object.freeze({ slot: 'slot', limit: 'limit' });
export const LIST_NUMBER = /^\d+$/;
export const WORD_JOIN = ' ';
export const DATA_MOVELOG_FOLDER = 'data/movelogs/';
