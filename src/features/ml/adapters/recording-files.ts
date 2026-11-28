import fs from 'node:fs/promises';
import path from 'node:path';
import { stampOf } from '#kernel/time/stamp.ts';
import { STATUS } from '#wrapper/http/keys.ts';
import { StatusError } from '#wrapper/http/status-error.ts';
import { ACTIVE_MS, FIRST_ATTEMPT, POST_BYTES_MAX } from '../constants.ts';
import { EXCLUSIVE_CREATE_FLAG, EXISTS_ERROR_CODE, LOG_EXTENSION, MISSING_ERROR_CODE } from '../keys.ts';
import { FILE_TEXT } from '../text.ts';
import { checkFileStart, readLog, type ParsedLog } from '../domain/reader.ts';
import { summarize } from '../domain/summary.ts';
import { isLogFileName, isRecordingId, safeMapName } from '../domain/scope.ts';

export type RecordingListEntry = Readonly<{
  file: string; size: number; mapId: string; durationMs: number; players: number; frames: number; ended: boolean; truncated: boolean; active: boolean; problem: string | null;
}>;

export type RecordingFiles = Readonly<{
  dir: string;
  append(recording: string, mapId: string, bytes: Uint8Array): Promise<string>;
  list(): Promise<RecordingListEntry[]>;
  read(file: string): Promise<ParsedLog>;
  remove(file: string): Promise<void>;
}>;

type Writer = { file: string | null; queue: Promise<unknown>; lastWrite: number };

const codeOf = (error: unknown): string | undefined => (error as NodeJS.ErrnoException | null)?.code;

export function createRecordingFiles({ dir, now = () => new Date() }: { dir: string; now?: () => Date }): RecordingFiles {
  const writers = new Map<string, Writer>();
  const active = (): Set<string> => {
    const time = now().getTime();
    return new Set([...writers.values()].flatMap((writer) => (writer.file && time - writer.lastWrite < ACTIVE_MS ? [writer.file] : [])));
  };

  async function create(mapId: string): Promise<string> {
    await fs.mkdir(dir, { recursive: true });
    const stamp = stampOf(now());
    for (let attempt = FIRST_ATTEMPT; ; attempt++) {
      const file = FILE_TEXT.fileName(stamp, safeMapName(mapId), attempt) + LOG_EXTENSION;
      try {
        await fs.writeFile(path.join(dir, file), new Uint8Array(), { flag: EXCLUSIVE_CREATE_FLAG });
        return file;
      } catch (error) {
        if (codeOf(error) !== EXISTS_ERROR_CODE) throw error;
      }
    }
  }

  function append(recording: string, mapId: string, bytes: Uint8Array): Promise<string> {
    if (!isRecordingId(recording)) return Promise.reject(new StatusError(FILE_TEXT.badRecording, STATUS.badRequest));
    if (bytes.length > POST_BYTES_MAX) return Promise.reject(new StatusError(FILE_TEXT.tooLarge(POST_BYTES_MAX), STATUS.badRequest));
    let writer = writers.get(recording);
    if (!writer) {
      try {
        checkFileStart(bytes);
      } catch (error) {
        return Promise.reject(new StatusError((error as Error).message, STATUS.badRequest));
      }
      writer = { file: null, queue: Promise.resolve(), lastWrite: now().getTime() };
      writers.set(recording, writer);
    }
    const current = writer;
    const done = current.queue.then(async () => {
      current.file ??= await create(mapId);
      if (bytes.length) await fs.appendFile(path.join(dir, current.file), bytes);
      current.lastWrite = now().getTime();
      return current.file;
    });
    current.queue = done.catch(() => undefined);
    return done;
  }

  function pathOf(file: string): string {
    if (!isLogFileName(file)) throw new StatusError(FILE_TEXT.badFile, STATUS.badRequest);
    return path.join(dir, file);
  }

  async function readBytes(file: string): Promise<Uint8Array> {
    try {
      return new Uint8Array(await fs.readFile(pathOf(file)));
    } catch (error) {
      if (codeOf(error) === MISSING_ERROR_CODE) throw new StatusError(FILE_TEXT.noSuchFile(file), STATUS.notFound);
      throw error;
    }
  }

  async function read(file: string): Promise<ParsedLog> {
    const bytes = await readBytes(file);
    try {
      return readLog(bytes);
    } catch (error) {
      throw new StatusError((error as Error).message, STATUS.badRequest);
    }
  }

  async function list(): Promise<RecordingListEntry[]> {
    let names: string[];
    try {
      names = await fs.readdir(dir);
    } catch {
      return [];
    }
    const writing = active();
    const entries: RecordingListEntry[] = [];
    for (const file of names.filter(isLogFileName).sort().reverse()) {
      const bytes = await readBytes(file).catch(() => null);
      if (!bytes) continue;
      const base = { file, size: bytes.length };
      try {
        const summary = summarize(readLog(bytes));
        entries.push({
          ...base, active: writing.has(file) && !summary.ended, mapId: summary.header?.mapId ?? '', durationMs: summary.durationMs, players: summary.slots.length, frames: summary.frames,
          ended: summary.ended, truncated: summary.truncated, problem: null,
        });
      } catch (error) {
        entries.push({ ...base, active: writing.has(file), mapId: '', durationMs: 0, players: 0, frames: 0, ended: false, truncated: false, problem: (error as Error).message });
      }
    }
    return entries;
  }

  async function remove(file: string): Promise<void> {
    const target = pathOf(file);
    if (active().has(file) && !summarize(await read(file)).ended) throw new StatusError(FILE_TEXT.stillWriting(file), STATUS.conflict);
    for (const [recording, writer] of writers) if (writer.file === file) writers.delete(recording);
    try {
      await fs.unlink(target);
    } catch (error) {
      if (codeOf(error) === MISSING_ERROR_CODE) throw new StatusError(FILE_TEXT.noSuchFile(file), STATUS.notFound);
      throw error;
    }
  }

  return Object.freeze({ dir, append, list, read, remove });
}
