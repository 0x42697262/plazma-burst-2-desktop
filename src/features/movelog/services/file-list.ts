import type { RecordingEntry } from '../adapters/wrapper-client.ts';

let listed: readonly RecordingEntry[] = [];

export const rememberRecordings = (entries: readonly RecordingEntry[]): void => { listed = entries; };
export const listedRecording = (number: number): RecordingEntry | undefined => listed[number - 1];
