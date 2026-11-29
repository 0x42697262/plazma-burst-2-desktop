import { PERCENT, TEAM_REACH } from '../constants.ts';
import { HEAL_WHEN } from '../keys.ts';
import type { Body, HealRules } from './defib.ts';

export type Mate = Readonly<{ index: number; team: number; x: number; y: number; hp: number; down: boolean; dead: boolean; headless: boolean }>;
export type Me = Readonly<{ index: number; team: number; x: number; y: number }>;

const inReach = (me: Me, mate: Mate): boolean =>
  Math.abs(mate.x - me.x) < TEAM_REACH.side && mate.y > me.y - TEAM_REACH.above && mate.y < me.y + TEAM_REACH.below;

const needsHeal = (mate: Mate): boolean => !mate.headless && ((mate.down && mate.hp > 0) || mate.dead || mate.hp <= 0);

export const teammatesToHeal = (me: Me, mates: readonly Mate[]): number[] =>
  mates.filter((mate) => mate.index !== me.index && mate.team === me.team && needsHeal(mate) && inReach(me, mate)).map((mate) => mate.index);

export function isTriggered(body: Body, rules: HealRules): boolean {
  if (body.hp <= 0 || body.maxHp <= 0) return false;
  if (body.down && body.legsBroken && !rules.broken) return false;
  const isLow = (body.hp / body.maxHp) * PERCENT < rules.atPercent;
  if (rules.when === HEAL_WHEN.critical) return body.down;
  if (rules.when === HEAL_WHEN.low) return isLow;
  return body.down || isLow;
}

export const canFire = (body: Body): boolean => body.hp > 0 && !body.armsBroken;
