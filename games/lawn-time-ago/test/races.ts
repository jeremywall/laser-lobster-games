import assert from 'node:assert/strict';
import { Bot, spreadSkills } from '../src/bot.ts';
import type { BotSkill } from '../src/bot.ts';
import { COURSES } from '../src/courses.ts';
import { autoDrive } from '../src/driver.ts';
import { LAST_AGE } from '../src/history.ts';
import { Match } from '../src/match.ts';
import { dice, DT } from './help.ts';

/** Whole races against bots, and the made-up people who drive in them. */

export type Driver = (match: Match) => void;

export interface Seen { drifts: number; /** Which of the bots ever slid. */ drifters: Set<string>; used: Set<string>; sprays: number; hits: Set<string>; mowed: number[]; places: string[] }

/** A whole race of `count` bots, with `drive` driving 'me' as well if there is one. */
export function race(count: number, seed: number, { drive, picks = [seed % COURSES.length], level = 'normal' }: { drive?: Driver; picks?: number[]; level?: BotSkill } = {}): { match: Match; seen: Seen } {
  const random = dice(seed * 7919 + 13);
  for (let i = 0; i < 5; i++) random();
  const ids = [...(drive ? ['me'] : []), ...Array.from({ length: count }, (_, i) => `bot-${i}`)];
  const match = new Match(ids, picks, dice(seed * 6007 + 5));
  const bots = spreadSkills(count, random).map((rank, i) => new Bot(`bot-${i}`, rank, count, random, level));
  const seen: Seen = { drifts: 0, drifters: new Set(), used: new Set(), sprays: 0, hits: new Set(), mowed: [], places: [] };
  const sliding = new Map<string, number>();
  while (!match.finished) {
    for (const bot of bots) bot.think(match, DT);
    drive?.(match);
    const before = match.phase;
    match.tick();
    for (const m of match.mowers) {
      if (m.drift && !sliding.get(m.id)) seen.drifts++;
      if (m.drift && m.id !== 'me') seen.drifters.add(m.id);
      sliding.set(m.id, m.drift);
      if (m.spraying) seen.sprays++;
      if (m.joust) seen.used.add('lance');
      if (m.hose) seen.used.add('hose');
      if (m.hover) seen.used.add('hover');
      if (m.rope) seen.used.add('lasso');
      if (m.what) seen.hits.add(m.what);
    }
    if (match.things.some((t) => t.kind === 'egg')) seen.used.add('egg');
    if (before === 'play' && match.phase === 'done') {
      seen.places = match.order().map((m) => m.id);
      seen.mowed = match.history.map((by) => (by ? 1 : 0));
      const home = match.mowers.filter((m) => m.finishedAt >= 0).length;
      assert.ok(home >= match.mowers.length - 2, `only ${home} finished`);
      assert.equal(match.age, LAST_AGE);
    }
  }
  return { match, seen };
}

/** Somebody new: slow to react, wobbly, never drifts, never takes the shortcut, and doesn't look out for anything. */
export function beginner(seed: number): Driver {
  const random = dice(seed + 400);
  const late: number[] = [];
  let off = 0;
  return (match) => {
    const m = match.mower('me')!;
    if (random() < 0.03) off = (random() - 0.5) * 1.3;
    late.push(autoDrive(m, m.s, match.ground, match.history).steer + off);
    match.steer('me', late.length > 5 ? late.shift()! : 0, 1, false, 1);
    if (random() < 0.01) match.use('me');
  };
}

/** Somebody good, who knows the tricks: flat out on a tidy line, with everything the best Easy bot knows. */
export function cleanDriver(seed: number): Driver {
  const driver = new Bot('me', 1.1, 7, dice(seed + 900), 'easy');
  return (match) => driver.think(match, DT);
}
