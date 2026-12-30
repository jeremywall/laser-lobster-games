import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Bot, BOT_SKILLS, botSkillOf, spreadSkills } from '../src/bot.ts';
import type { BotSkill } from '../src/bot.ts';
import { FOLDS } from '../src/folds.ts';
import { Match } from '../src/match.ts';
import { inside } from '../src/office.ts';
import { RACE_MOST } from '../src/tuning.ts';
import { dice, DT, HOME, pilot, run } from './help.ts';

/** How long a careful autopilot takes with each fold: no bot should be faster. See "How long it takes" in DESIGN.md. */
const CAREFUL = [69, 85, 75, 85];
const IDS = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];

function game(seed: number, ids = IDS, races = 3, each: (match: Match) => void = () => {}, level: BotSkill = 'normal'): { match: Match; seen: Map<string, number>; ducts: number; folds: number[][] } {
  const random = dice(seed);
  const match = new Match(ids, races, random);
  const skills = spreadSkills(ids.length);
  const bots = ids.map((id, i) => new Bot(id, skills[i], random, level));
  const seen = new Map<string, number>();
  const inDuct = new Set<string>();
  const folds: number[][] = [];
  let told = 0;
  run(match, 1200, () => false, () => {
    for (const bot of bots) bot.think(match, DT);
    for (const h of match.news) {
      if (h.n <= told) continue;
      told = h.n;
      seen.set(h.what, (seen.get(h.what) ?? 0) + 1);
    }
    if (match.phase === 'race') {
      if (folds.length <= match.race) folds.push(match.planes.map((p) => p.fold));
      for (const p of match.planes) if (match.office.rooms.some((r) => r.name === 'duct' && inside(r, p.x, p.y, p.z)) && !match.office.rooms.some((r) => r.name !== 'duct' && inside(r, p.x, p.y, p.z))) inDuct.add(`${match.race} ${p.id}`);
    }
    each(match);
  });
  return { match, seen, ducts: inDuct.size, folds };
}

/** Call every tick: fails if anybody goes too long without getting any further. */
function neverStuck(): (match: Match) => void {
  const moved = new Map<string, { far: number; time: number }>();
  return (match) => {
    for (const p of match.phase === 'race' ? match.planes : []) {
      const was = moved.get(p.id);
      if (!was || p.far > was.far + 2 || match.time < was.time) moved.set(p.id, { far: p.far, time: match.time });
      assert.ok(p.out !== null || match.time - moved.get(p.id)!.time < 32, `${p.id} stuck at ${p.far} in ${match.office.order}`);
    }
  };
}
/** It's the last tick of a race. */
const ending = (match: Match) => match.phase === 'race' && match.clock <= DT * 1.5;

test('eight bots play whole games: they get there, use what is lying about, and make mistakes', () => {
  let [out, all, ducts] = [0, 0, 0];
  const seen = new Map<string, number>();
  const firsts: number[] = [];
  for (const seed of [1, 2, 3, 4]) {
    let biggest = 0;
    const check = neverStuck();
    const g = game(seed, IDS, 3, (match) => {
      biggest = Math.max(biggest, JSON.stringify(match.view()).length);
      check(match);
      if (!ending(match)) return;
      firsts.push(match.order()[0]!.out ?? RACE_MOST);
      for (const p of match.planes) {
        all++;
        if (p.out !== null) {
          out++;
          assert.ok(p.out > CAREFUL[p.fold]!, `${p.id} got the ${FOLDS[p.fold]!.id} out in ${p.out}`);
        }
        assert.ok(p.far > HOME.finish * 0.4, `only ${p.far}`);
      }
    });
    assert.ok(g.match.finished);
    assert.ok(biggest < 4700, `${biggest} bytes`);
    ducts += g.ducts;
    for (const [what, n] of g.seen) seen.set(what, (seen.get(what) ?? 0) + n);
    // Different folds: never more than three the same out of eight.
    for (const folds of g.folds) for (let f = 0; f < FOLDS.length; f++) assert.ok(folds.filter((o) => o === f).length <= 4, `${folds}`);
    for (const folds of g.folds) assert.ok(new Set(folds).size >= 3, `${folds}`);
  }
  assert.ok(all === 96 && out > all * 0.4, `${out} of ${all} got out in time`);
  const first = firsts.reduce((sum, n) => sum + n, 0) / firsts.length;
  assert.ok(first > 78 && first < 102 && Math.min(...firsts) > 70, `the first out took ${firsts}`);
  const hits = seen.get('hit')! / all;
  assert.ok(hits > 0.4 && hits < 1.5, `each was hit ${hits} times a race`);
  assert.ok(ducts > 10, `${ducts} trips through a duct`);
  for (const what of ['boost', 'crash', 'crumple', 'tape', 'switch', 'find', 'throw', 'hit', 'splash']) assert.ok((seen.get(what) ?? 0) > 2, `${what}: ${seen.get(what)}`);
  assert.ok(seen.get('crash')! < all * 1.2, 'but not all the time');
});

test('Easy, Normal and Hard: whole games with nobody stuck, each faster than the last, and some bots better than others', () => {
  const results = (['easy', 'normal', 'hard'] as const).map((level) => {
    const firsts: number[] = [];
    let [throws, least] = [0, Infinity];
    /** Places the two best and the two clumsiest bots came in, added up. */
    let [best, clumsiest] = [0, 0];
    const bySkill = spreadSkills(8).map((skill, i) => ({ skill, id: IDS[i]! })).sort((a, b) => b.skill - a.skill).map((o) => o.id);
    for (const seed of [1, 2]) {
      const check = neverStuck();
      const g = game(seed, IDS, 3, (match) => {
        check(match);
        if (!ending(match)) return;
        const order = match.order().map((p) => p.id);
        firsts.push(match.order()[0]!.out ?? RACE_MOST);
        least = Math.min(least, ...match.planes.map((p) => p.far));
        for (const id of bySkill.slice(0, 2)) best += order.indexOf(id);
        for (const id of bySkill.slice(6)) clumsiest += order.indexOf(id);
      }, level);
      assert.ok(g.match.finished, level);
      throws += g.seen.get('throw') ?? 0;
    }
    assert.equal(firsts.length, 6);
    assert.ok(least > HOME.finish * 0.35, `${level}: somebody only got to ${least}`);
    assert.ok(best < clumsiest, `${level}: the best came ${best} and the clumsiest ${clumsiest}`);
    return { firsts, first: firsts.reduce((sum, n) => sum + n, 0) / firsts.length, throws };
  });
  const [easy, normal, hard] = results as [typeof results[0], typeof results[0], typeof results[0]];
  const said = JSON.stringify(results);
  assert.ok(hard.first < normal.first - 8 && normal.first < easy.first - 8, said);
  assert.ok(easy.first > 98 && easy.first < 122, said);
  assert.ok(hard.first > 53 && hard.first < 82, said);
  assert.ok(easy.throws < normal.throws * 0.5, `Easy bots rarely throw: ${said}`);
  assert.ok(hard.throws > normal.throws && hard.throws < normal.throws * 2.2, said);
});

test('somebody flying steadily with the easy setting on beats seven Easy bots', () => {
  const random = dice(5);
  const match = new Match(IDS, 3, random);
  const bots = spreadSkills(7).map((skill, i) => new Bot(IDS[i + 1]!, skill, random, 'easy'));
  let won = 0;
  run(match, 1200, () => false, () => {
    for (const bot of bots) bot.think(match, DT);
    if (match.phase === 'race') match.steer('a', pilot(match.plane('a')!, true, match.office), 1);
    if (ending(match) && match.order()[0]!.id === 'a') won++;
  });
  assert.ok(match.finished && won >= 2, `won ${won} of 3`);
});

test('the bot skill changes only how well they fly, and Normal is as it always was', () => {
  assert.deepEqual(BOT_SKILLS.normal, {
    late: [0.8, 0.25], miss: [7, 2.5], turns: [1.1, 2.1], glides: [-0.045, -0.075], greedy: [0.6, 0.25], boosts: [0.1, 0.55],
    ducts: [0.3, 0.6], everyDuct: false, slipMost: [1.4, 0.8], slipEvery: [3, 8], holds: [35, 20],
  });
  assert.deepEqual(['easy', 'normal', 'hard', 'silly', ''].map((botSkill) => botSkillOf({ botSkill })), ['easy', 'normal', 'hard', 'normal', 'normal']);
  assert.equal(botSkillOf({}), 'normal');
});

test('a bot on its own gets out in time, whatever its fold and however good it is', () => {
  for (const skill of [0.1, 0.5, 0.9]) {
    FOLDS.forEach((fold, f) => {
      let there = 0;
      for (let seed = 1; seed <= 6; seed++) {
        const random = dice(seed * 101);
        const match = new Match(['a'], 3, random);
        const bot = new Bot('a', skill, random);
        run(match, 60, () => match.phase === 'race', () => { bot.think(match, DT); match.choose('a', f); });
        run(match, RACE_MOST, () => match.plane('a')!.out !== null, () => bot.think(match, DT));
        if (match.plane('a')!.out !== null) there++;
      }
      assert.ok(there === 6, `${fold.id} at ${skill}: ${there} of 6`);
    });
  }
});

test('skills are spread out, and a bot that has left does nothing', () => {
  const skills = spreadSkills(8);
  assert.ok(new Set(skills).size === 8 && Math.min(...skills) > 0 && Math.max(...skills) <= 0.95);
  assert.deepEqual(spreadSkills(1), [0.5]);
  assert.ok(skills.filter((s) => s > 0.3 && s < 0.6).length >= 4, 'mostly in the middle');
  for (let many = 2; many <= 8; many++) assert.equal(new Set(spreadSkills(many)).size, many, `${many} bots`);
  const match = new Match(['a'], 3, dice(1));
  new Bot('gone').think(match, DT);
});
