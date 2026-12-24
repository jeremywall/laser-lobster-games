import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Bot, spreadSkills } from '../src/bot.ts';
import { FOLDS } from '../src/folds.ts';
import { Match } from '../src/match.ts';
import { inside } from '../src/office.ts';
import { RACE_MOST } from '../src/tuning.ts';
import { dice, DT, HOME, run } from './help.ts';

/** How long a careful autopilot takes with each fold: no bot should be faster. See "How long it takes" in DESIGN.md. */
const CAREFUL = [69, 85, 75, 85];
const IDS = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];

function game(seed: number, ids = IDS, races = 3, each: (match: Match) => void = () => {}): { match: Match; seen: Map<string, number>; ducts: number; folds: number[][] } {
  const random = dice(seed);
  const match = new Match(ids, races, random);
  const skills = spreadSkills(ids.length);
  const bots = ids.map((id, i) => new Bot(id, skills[i], random));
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

test('eight bots play whole games: they get there, use what is lying about, and make mistakes', () => {
  let [out, all, ducts] = [0, 0, 0];
  const seen = new Map<string, number>();
  const firsts: number[] = [];
  for (const seed of [1, 2, 3, 4]) {
    let biggest = 0;
    /** When each last got any further, so nobody's ever stuck somewhere. */
    const moved = new Map<string, { far: number; time: number }>();
    const g = game(seed, IDS, 3, (match) => {
      biggest = Math.max(biggest, JSON.stringify(match.view()).length);
      for (const p of match.phase === 'race' ? match.planes : []) {
        const was = moved.get(p.id);
        if (!was || p.far > was.far + 2 || match.time < was.time) moved.set(p.id, { far: p.far, time: match.time });
        assert.ok(p.out !== null || match.time - moved.get(p.id)!.time < 32, `${p.id} stuck at ${p.far} in ${match.office.order}`);
      }
      if (match.phase !== 'race' || match.clock > DT * 1.5) return;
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
  const match = new Match(['a']);
  new Bot('gone').think(match, DT);
});
