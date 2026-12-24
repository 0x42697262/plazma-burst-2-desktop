export const FORMAT_VERSION = 5;
export const INPUT_VERSION = 3;
export const TASK_VERSION = 4;
export const MAGIC_BYTES = 5;
export const FILE_START_BYTES = MAGIC_BYTES + 1;
export const CHUNK_HEAD_BYTES = 5;

export const CHUNK = Object.freeze({ header: 1, string: 2, player: 3, frame: 4, event: 5, replay: 6, stream: 7, start: 8, page: 9 });

export const FIELD_BIT = Object.freeze({ position: 0, delta: 1, velocity: 2, aim: 3, keys: 4, state: 5, hp: 6, gun: 7, control: 8, crouch: 9 });
export const FIELD_BITS: readonly number[] = Object.freeze(Object.values(FIELD_BIT));
export const PRESENT_BIT = Object.freeze({ fireKey: 10, limpKey: 11, onGround: 12 });

export const KEY_BIT = Object.freeze({ left: 0, right: 1, up: 2, down: 3, fire: 4, limp: 5 });
export const STATE_BIT = Object.freeze({ dead: 0, down: 1, onGround: 2, crouching: 3, vehicle: 4 });
export const FRAME_FLAG_BIT = Object.freeze({ lowPhysics: 0 });

export const EVENT_TAG = Object.freeze({ roundRestart: 1, death: 2, respawn: 3, playerLeft: 4, mark: 5, teleport: 6, end: 7, command: 8 });
export const LABEL_EVENT_TAGS: ReadonlySet<number> = new Set([EVENT_TAG.mark, EVENT_TAG.command]);
export const SLOT_EVENT_TAGS: ReadonlySet<number> = new Set([EVENT_TAG.death, EVENT_TAG.respawn, EVENT_TAG.playerLeft, EVENT_TAG.teleport]);

export const ROLE = Object.freeze({ player: 0, spectator: 1, singleplayer: 2 });
export type Role = typeof ROLE[keyof typeof ROLE];

export const POSITION_SCALE = 8;
export const VELOCITY_SCALE = 100;
export const CONTROL_SCALE = 100;
export const CROUCH_SCALE = 100;
export const STEP_SCALE = 1000;
export const HP_PERCENT = 100;
export const CROUCHING_FROM = 0.5;
export const KEYFRAME_FRAMES = 60;
export const POINTER_CHECK_FRAMES = 60;
export const TELEPORT_PX = 400;
export const TELEPORT_UNITS = TELEPORT_PX * POSITION_SCALE;
export const NO_GUN = 0xffff;
export const NO_SLOT = -1;
export const NO_VEHICLE = -1;
export const NO_WEAPON = -1;
export const LOGIN_HASH_BYTES = 8;
export const RECORDS_PER_FRAME_CHUNK = 255;

export const U8_MAX = 0xff;
export const U16_MAX = 0xffff;
export const U32_MAX = 0xffffffff;
export const I8_MIN = -0x80;
export const I8_MAX = 0x7f;
export const I16_MIN = -0x8000;
export const I16_MAX = 0x7fff;
export const STRING_BYTES_MAX = U16_MAX;
export const BYTE_BITS = 8;
export const HEX_RADIX = 16;
export const HEX_BYTE_WIDTH = 2;

export const WRITER_START_BYTES = 256;

export const STREAM_KIND = Object.freeze({ sameDate: 0, date: 1, performance: 2, random: 3, toolRandom: 4, message: 5, performanceMicros: 6, tagged: 7 });
export const PERFORMANCE_FORM = Object.freeze({ raw: 0, coarse: 1, repeatOffset: 1 });
export const COARSE_STEPS_PER_MS = 10;
export const DOUBLE_MANTISSA_BITS = 52;
export const BINARY_BASE = 2;
export const DOUBLE_EXPONENT_SHIFT = 4;
export const DOUBLE_EXPONENT_MASK = 0x7ff;
export const DOUBLE_EXPONENT_BIAS = 1023;
export const STREAM_TAG = Object.freeze({
  command: 0, keyDown: 1, keyUp: 2, pointerMove: 3, mouseDown: 4, mouseUp: 5, click: 6, contextMenu: 7, wheel: 8, focus: 9, blur: 10,
  visibility: 11, pointerLock: 12, view: 13, gamePointer: 14, mouseOver: 15, mouseOut: 16, input: 17,
  animationFrame: 18, timeout: 19, interval: 20, continuation: 21, script: 22, resource: 23, event: 24,
});
export const APP_FLAG_FACTOR = 2;
export const SIZE_OFFSET = 1;
export const RESOURCE = Object.freeze({
  fetchResponse: 1, fetchBody: 2, fetchFailed: 3, imageLoad: 4, imageError: 5, media: 6, xhrLoad: 7, xhrFailed: 8, audioDecoded: 9, audioFailed: 10,
  digestDone: 11, digestFailed: 12, clipboardRead: 13, clipboardWritten: 14, clipboardFailed: 15, blobRead: 16, blobFailed: 17, peerStep: 18, peerFailed: 19,
});
export const TASK_FLAG_BIT = Object.freeze({ app: 0, query: 1 });
export const EVENT_TARGET_KIND = Object.freeze({
  window: 0, document: 1, element: 2, image: 3, media: 4, xhr: 5, webSocket: 6, dataChannel: 7, peerConnection: 8, storageRequest: 9, storageTransaction: 10,
  storageDatabase: 11, fileReader: 12, messagePort: 13, worker: 14, audio: 15, other: 16,
});
export const STORED_RESULT = Object.freeze({ none: 0, blob: 1, bytes: 2, text: 3, other: 4 });
export const OBSERVED_BIT = Object.freeze({
  animationFrames: 0, timeouts: 1, intervals: 2, listeners: 3, handlers: 4, fetch: 5, bodies: 6, audioDecoding: 7, scripts: 8, appCallers: 9, storage: 10,
  digests: 11, clipboard: 12, blobs: 13, peerConnection: 14,
});
export const APP_STACK_FRAMES = 12;
export const XHR_DONE = 4;
export type StreamTag = typeof STREAM_TAG[keyof typeof STREAM_TAG];
export const INPUT_FLAG_BIT = Object.freeze({ shift: 0, ctrl: 1, alt: 2, meta: 3, synthetic: 4, appTook: 5, redacted: 6 });
export const TARGET = Object.freeze({ window: 0, document: 1, body: 2, canvas: 3, textField: 4, element: 5, app: 6, none: 7 });
export const KEY_LOCATION_MASK = 0b11;
export const KEY_EVENT_BIT = Object.freeze({ repeat: 2, composing: 3 });
export const MOUSE_BIT = Object.freeze({ page: 0, movement: 1 });
export const VISIBILITY = Object.freeze({ visible: 0, hidden: 1, other: 2 });
export const NUMBER_FORM = Object.freeze({ whole: 0, single: 1, double: 3 });
export const NUMBER_FORM_STEP = 2;
export const NUMBER_FORM_SINGLE_STEP = 4;
export const EXACT_WHOLE_MAX = 2 ** 50;
export const START_KIND = Object.freeze({ levelStart: 0, midLevel: 1 });
export const DIFFICULTY = Object.freeze({ unknown: 0, easy: 1, normal: 2, hard: 3, impossible: 4 });
export const STORAGE_FLAG_BIT = Object.freeze({ redacted: 0, notStored: 1, cookie: 2 });
export const SESSION_FLAG_BIT = Object.freeze({ fresh: 0 });
export const COUNT_OFFSET = 1;
export const READ_SAVE_TIMEOUT_MS = 10_000;
export const SHA256_BYTES = 32;
export const VIEW_NUMBERS = 7;
export const HASH_SHOWN_CHARACTERS = 16;
export const MICROSECONDS_PER_MS = 1000;
export type StreamKind = typeof STREAM_KIND[keyof typeof STREAM_KIND];
export const STREAM_KIND_BITS = 3;
export const STREAM_KIND_MASK = 0b111;
export const STREAM_SMALL_MAX = 30;
export const STREAM_VALUE_FOLLOWS = 31;
export const VARINT_BASE = 128;
export const ZIGZAG_FACTOR = 2;
export const PREAMBLE_FRAME = 0xffffffff;
export const STREAM_FLAG_BIT = Object.freeze({ restart: 0 });
export const STOCK_BIT = Object.freeze({ hooks: 0, mods: 1, settings: 2, taskGuard: 3, binds: 4 });
export const FIRST_RANDOMS = 20;
export const STREAM_BYTES_MAX = 32 * 1024 * 1024;
export const STREAM_CHUNK_BYTES_MAX = 1024 * 1024;
export const SEND_BYTES_MAX = 8 * 1024 * 1024;
export const GROWTH_FACTOR = 2;

export const SHA256_BLOCK_BYTES = 64;
export const SHA256_LENGTH_BYTES = 8;
export const SHA256_WORDS = 64;
export const SHA256_WORD_BYTES = 4;
export const SHA256_STATE_WORDS = 8;
export const SHA256_PAD_MARK = 0x80;
export const SHA256_BITS_HIGH_SHIFT = 0x100000000;
export const SHA256_INITIAL: readonly number[] = Object.freeze([
  0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19,
]);
export const SHA256_ROUND: readonly number[] = Object.freeze([
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
  0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
  0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
  0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
]);
export const SHA256_SIGMA = Object.freeze({
  smallZero: Object.freeze([7, 18, 3]),
  smallOne: Object.freeze([17, 19, 10]),
  bigZero: Object.freeze([2, 13, 22]),
  bigOne: Object.freeze([6, 11, 25]),
});
export const SHA256_SCHEDULE_OFFSETS = Object.freeze({ far: 16, sigmaZero: 15, near: 7, sigmaOne: 2 });
export const WORD_BITS = 32;

export const I32_MIN = -0x80000000;
export const I32_MAX = 0x7fffffff;
export const FLUSH_MS = 1000;
export const TICK_ERRORS_SHOWN = 3;
export const PENDING_BYTES_MAX = 4 * 1024 * 1024;
export const POST_BYTES_MAX = 16 * 1024 * 1024;
export const MILLISECONDS_PER_SECOND = 1000;
export const SAFE_MAP_NAME_MAX = 60;
export const RECORDING_ID_RADIX = 36;
export const DUMP_LIMIT_DEFAULT = 200;
export const DUMP_LIMIT_MAX = 5000;
export const POSITION_DECIMALS = 3;
export const VELOCITY_DECIMALS = 2;
export const STEP_DECIMALS = 3;
export const SECONDS_DECIMALS = 3;
export const CONTROL_DECIMALS = 2;
export const KILOBYTE = 1024;
export const SIZE_DECIMALS = 1;
export const FIRST_ATTEMPT = 1;
export const ACTIVE_MS = 5000;
