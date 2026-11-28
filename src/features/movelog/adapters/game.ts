import { game } from '#console/kernel/game/bindings.ts';
import { GAME_FIELDS } from '#console/kernel/game/fields.ts';
import { LEVEL_FRAME } from '#console/kernel/game/keys.ts';
import { currentMapId } from '#console/kernel/game/level.ts';
import { rankedMatch } from '#console/kernel/overrides/server-checks.ts';
import { FPS_BY_CHOICE } from '#console/kernel/game/constants.ts';
import { NO_VEHICLE, NO_WEAPON } from '../constants.ts';
import { LOADING_FRAME } from '../keys.ts';
import { presentFieldsOf, type CharacterReading } from '../domain/sample.ts';
import type { MovelogGame } from '../services/recorder.ts';

type Bag = Record<string, unknown>;

const numberOf = (value: unknown, fallback = 0): number => (typeof value === 'number' && Number.isFinite(value) ? value : fallback);
const textOf = (value: unknown): string => (typeof value === 'string' ? value : '');
const fieldOf = (character: Bag, name: string): unknown => (name ? character[name] : undefined);

function safely<Value>(read: () => Value, fallback: Value): Value {
  try {
    return read();
  } catch {
    return fallback;
  }
}

function gunModelOf(character: Bag): string | null {
  const held = numberOf(character.curwea, NO_WEAPON);
  if (held < 0) return null;
  const gun = safely<Bag | null | undefined>(() => game.guns()[held], null);
  const model = gun?.model;
  return typeof model === 'string' && model ? model : null;
}

function readingOf(character: Bag, slot: number, isLocal: boolean): CharacterReading {
  const isHuman = !!fieldOf(character, GAME_FIELDS.HUMAN);
  return {
    slot,
    isLocal,
    login: isHuman ? textOf(character[GAME_FIELDS.LOGIN]) : '',
    nickname: textOf(character.nickname),
    team: numberOf(character.team),
    x: numberOf(character.x),
    y: numberOf(character.y),
    vx: numberOf(character.tox),
    vy: numberOf(character.toy),
    aimX: numberOf(character.tarx, numberOf(character.x)),
    aimY: numberOf(character.tary, numberOf(character.y)),
    moveX: numberOf(fieldOf(character, GAME_FIELDS.MOVE_INTENT_X)),
    moveY: numberOf(fieldOf(character, GAME_FIELDS.MOVE_INTENT_Y)),
    firing: fieldOf(character, GAME_FIELDS.FIRING) === true,
    limp: fieldOf(character, GAME_FIELDS.LIMP) === true,
    dead: fieldOf(character, GAME_FIELDS.DEAD) === true,
    dying: fieldOf(character, GAME_FIELDS.DYING) === true,
    onGround: character.stand === true,
    crouch: numberOf(character.sit),
    vehicle: numberOf(fieldOf(character, GAME_FIELDS.VEHICLE), NO_VEHICLE),
    hp: numberOf(character[GAME_FIELDS.HP]),
    maxHp: numberOf(character[GAME_FIELDS.MAX_HP]),
    gunModel: gunModelOf(character),
    stability: numberOf(fieldOf(character, GAME_FIELDS.STABILITY), 1),
  };
}

function characters(): CharacterReading[] {
  const list = safely(() => game.chars(), []) ?? [];
  const count = safely(() => game.charCount(), 0);
  const me = safely(() => game.me(), -1);
  const spectating = safely(() => game.isSpectating(), false);
  const readings: CharacterReading[] = [];
  for (let slot = 0; slot < count; slot++) {
    const character = list[slot] as Bag | null | undefined;
    if (!character?.io) continue;
    if (fieldOf(character, GAME_FIELDS.SPECTATOR)) continue;
    const isMe = slot === me;
    if (isMe && spectating) continue;
    readings.push(readingOf(character, slot, isMe));
  }
  return readings;
}

export const gameView: MovelogGame = Object.freeze({
  inLevel: () => game.frameLabel() === LEVEL_FRAME,
  loading: () => game.frameLabel() === LOADING_FRAME,
  running: () => game.isRunning() !== false,
  multiplayer: () => safely(() => game.isMP() === true, false),
  spectating: () => safely(() => game.isSpectating(), false),
  ranked: () => safely(() => rankedMatch(), false),
  matchId: () => {
    const uid = game.matchDetails()?.uid;
    return typeof uid === 'string' || typeof uid === 'number' ? String(uid) : '';
  },
  mapId: () => safely(() => currentMapId(), null),
  gameBuild: () => game.namesVersion() ?? '',
  levelToken: () => safely(() => game.playersBySlot(), undefined),
  localSlot: () => safely(() => game.me(), -1),
  characters,
  step: () => safely(() => numberOf(game.playerDt()), 0),
  fps: () => safely(() => FPS_BY_CHOICE[numberOf(game.fpsChoice())] ?? 0, 0),
  lowPhysics: () => safely(() => game.lowPhysics() === true, false),
  presentFields: () => presentFieldsOf({
    moveIntent: !!GAME_FIELDS.MOVE_INTENT_X && !!GAME_FIELDS.MOVE_INTENT_Y,
    firing: !!GAME_FIELDS.FIRING,
    limp: !!GAME_FIELDS.LIMP,
    stability: !!GAME_FIELDS.STABILITY,
  }),
});
