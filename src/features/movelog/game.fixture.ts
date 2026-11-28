import type { CharacterReading } from './domain/sample.ts';
import type { ChunkSink, MovelogGame } from './services/recorder.ts';
import { joinBytes } from './domain/bytes.ts';

export type FakeMlGame = MovelogGame & {
  label: string; isRunning: boolean; mp: boolean; spectator: boolean; match: string; map: string | null; token: object; me: number; list: CharacterReading[];
};

export function reading(slot: number, more: Partial<CharacterReading> = {}): CharacterReading {
  return {
    slot, isLocal: slot === 0, login: slot === 0 ? 'Me' : `player${slot}`, nickname: `Nick${slot}`, team: 1,
    x: 100 * slot, y: -50, vx: 0, vy: 0, aimX: 100 * slot + 30, aimY: -60, moveX: 0, moveY: 0, firing: false, limp: false,
    dead: false, dying: false, onGround: true, crouch: 0, vehicle: -1, hp: 130, maxHp: 130, gunModel: 'gun_rifle', stability: 1,
    ...more,
  };
}

export function fakeMlGame(): FakeMlGame {
  const state = {
    label: 'gaming', isRunning: true, mp: false, spectator: false, match: '', map: 'jeka01-selfboost' as string | null, token: {}, me: 0,
    list: [reading(0)],
  };
  return Object.assign(state, {
    inLevel: () => state.label === 'gaming',
    loading: () => state.label === 'loading',
    running: () => state.isRunning,
    multiplayer: () => state.mp,
    spectating: () => state.spectator,
    ranked: () => false,
    matchId: () => state.match,
    mapId: () => state.map,
    gameBuild: () => 'vTEST',
    levelToken: () => state.token,
    localSlot: () => state.me,
    characters: () => state.list,
    step: () => 0.5,
    fps: () => 60,
    lowPhysics: () => false,
    presentFields: () => 0x1fff,
  });
}

export type FakeSink = ChunkSink & { posts: { recording: string; mapId: string; body: Uint8Array }[]; beacons: { recording: string; body: Uint8Array }[]; failing: boolean; bytesOf(recording: string): Uint8Array };

export function fakeSink(): FakeSink {
  const sink: FakeSink = {
    posts: [], beacons: [], failing: false,
    send(recording, mapId, body) {
      if (sink.failing) return Promise.reject(new Error('wrapper down'));
      sink.posts.push({ recording, mapId, body });
      return Promise.resolve({ file: `2026-01-01_00-00-00_${mapId}.pb2ml` });
    },
    beacon(recording, _mapId, body) {
      sink.beacons.push({ recording, body });
      return true;
    },
    bytesOf(recording) {
      return joinBytes([...sink.posts.filter((post) => post.recording === recording).map((post) => post.body), ...sink.beacons.filter((post) => post.recording === recording).map((post) => post.body)]);
    },
  };
  return sink;
}
