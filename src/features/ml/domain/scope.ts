import { RECORDING_ID_RADIX, SAFE_MAP_NAME_MAX } from '../constants.ts';
import { LOG_FILE_NAME, MAP_LIST_SEPARATOR, MULTIPLAYER_SCOPE, RECORDING_ID, RECORDING_ID_SEPARATOR, SAFE_REPLACEMENT, SCOPE_SEPARATOR, SINGLEPLAYER_SCOPE, UNKNOWN_MAP, UNSAFE_MAP_CHARACTER } from '../keys.ts';

export type ScopeFacts = Readonly<{ multiplayer: boolean; matchId: string; mapId: string | null }>;

export const scopeKeyOf = (facts: ScopeFacts): string => [facts.multiplayer ? MULTIPLAYER_SCOPE : SINGLEPLAYER_SCOPE, facts.matchId, facts.mapId ?? ''].join(SCOPE_SEPARATOR);

export const safeMapName = (mapId: string | null | undefined): string => (mapId ?? '').replace(UNSAFE_MAP_CHARACTER, SAFE_REPLACEMENT).slice(0, SAFE_MAP_NAME_MAX) || UNKNOWN_MAP;

export const recordingIdOf = (startMs: number, count: number): string => Math.floor(startMs).toString(RECORDING_ID_RADIX) + RECORDING_ID_SEPARATOR + count.toString(RECORDING_ID_RADIX);

export const isRecordingId = (text: string | null | undefined): text is string => RECORDING_ID.test(text ?? '');

export const isLogFileName = (text: string | null | undefined): text is string => LOG_FILE_NAME.test(text ?? '');

export const mapListOf = (text: unknown): string[] => (typeof text === 'string' ? text : '').split(MAP_LIST_SEPARATOR).map((word) => word.trim().toLowerCase()).filter(Boolean);
