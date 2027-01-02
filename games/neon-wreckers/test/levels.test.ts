import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Bot, Pack } from '../src/bot.ts';
import type { Level } from '../src/bot.ts';
import { Match } from '../src/match.ts';
import type { Car } from '../src/match.ts';
import type { How } from '../src/shared.ts';
import { TICK_MS } from '../src/tuning.ts';
import { WEAPON_IDS } from '../src/weapons.ts';
import { StandIn } from './standin.ts';

/**
 * Whole games at each level, with stand-ins for average players among the bots. They aren't real
 * people, so this shows how the levels compare and not how hard anybody will find them.
 * For steadier numbers, raise the games: `GAMES=200 node --test test/levels.test.ts`.
 */
const GAMES = Number(process.env.GAMES ?? 40);
const DT = TICK_MS / 1000;
const IDS = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];

function dice(seed: number): () => number {
  let s = seed;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}

/** Keeps count of who the bots go for. */
class Watched extends Pack {
  now = new Map<string, string>();
  on = { people: 0, bots: 0 };
  most = 0;
  picked: (id: string) => void = () => {};

  override goFor(bot: string, id: string | null): void {
    super.goFor(bot, id);
    if (id === null) {
      this.now.delete(bot);
      return;
    }
    if (this.now.get(bot) === id) return;
    this.now.set(bot, id);
    this.on[this.isBot(id) ? 'bots' : 'people']++;
    if (this.isBot(id)) return;
    this.most = Math.max(this.most, [...this.now.values()].filter((o) => o === id).length);
    this.picked(id);
  }
}

/** Plays games with this many stand-ins, and bots in the other places. Everything's for each stand-in, but `all`, `rams` and `by` are for each game. */
function play(level: Level, games: number, people = 1) {
  const sum = { top: 0, wrecked: 0, score: 0, all: 0, rams: 0 };
  const by: Record<string, number> = {};
  const on = { people: 0, bots: 0 };
  const lasers = { shots: 0, hits: 0 };
  let most = 0;
  let soonest = Infinity;
  let longest = 0;
  for (let g = 0; g < games; g++) {
    const random = dice(g * 7919 + 3);
    const m = new Match(IDS, random, g);
    // Counts the lasers the bots hit somebody with.
    const inside = m as unknown as { zap(c: Car, amount: number, by: Car | null, how: How): void };
    const zap = inside.zap.bind(m);
    inside.zap = (c, amount, by, how) => {
      if (how === 'laser' && by && pack.isBot(by.id)) lasers.hits++;
      zap(c, amount, by, how);
    };
    const pack = new Watched(IDS.slice(people));
    const drivers = IDS.map((id, i) => (i < people ? new StandIn(id, random) : new Bot(id, random, level, pack)));
    const slow = new Map<string, number>();
    /** Seconds since each car came back. */
    const back = new Map<string, number>();
    pack.picked = (id) => { soonest = Math.min(soonest, back.get(id) ?? Infinity); };
    let seen = 0;
    while (!m.finished) {
      const view = m.view();
      const flying = new Set(m.bolts.map((b) => b.id));
      for (const d of drivers) m.drive(d.id, ...d.think(view), 0);
      m.tick();
      lasers.shots += m.bolts.filter((b) => !flying.has(b.id) && pack.isBot(b.by)).length;
      for (const w of m.wrecks) {
        if (w.n <= seen) continue;
        seen = w.n;
        sum.all++;
        if (w.by) by[w.how] = (by[w.how] ?? 0) + 1;
      }
      if (m.phase !== 'play') continue;
      for (const c of m.cars) {
        if (c.wrecked > 0) back.set(c.id, 0);
        else if (back.has(c.id)) back.set(c.id, back.get(c.id)! + DT);
        if (!pack.isBot(c.id)) continue;
        const still = c.wrecked === 0 && Math.hypot(c.vx, c.vy, c.vz) < 4 ? (slow.get(c.id) ?? 0) + DT : 0;
        slow.set(c.id, still);
        longest = Math.max(longest, still);
      }
    }
    for (const c of m.cars.slice(0, people)) {
      if (m.cars.filter((o) => o.score > c.score).length < 3) sum.top++;
      sum.wrecked += c.tally.wrecked;
      sum.score += c.score;
    }
    on.people += pack.on.people;
    on.bots += pack.on.bots;
    most = Math.max(most, pack.most);
  }
  const each = games * people;
  return { top: sum.top / each, wrecked: sum.wrecked / each, score: sum.score / each, all: sum.all / games, by, on, aim: lasers.hits / lasers.shots, most, soonest, longest };
}

const results = new Map<Level, ReturnType<typeof play>>();
for (const level of ['easy', 'normal', 'hard'] as const) {
  test(`${GAMES} whole games against 7 ${level} bots: none's stuck for long, and every weapon wrecks somebody`, (t) => {
    const r = play(level, GAMES);
    results.set(level, r);
    t.diagnostic(`${level}: the stand-in is in the top three in ${Math.round(r.top * 100)}% of games, is wrecked ${r.wrecked.toFixed(1)} times and scores ${r.score.toFixed(1)}. `
      + `${r.all.toFixed(1)} wrecks a game, by ${JSON.stringify(r.by)}. ${Math.round(r.aim * 100)}% of the bots' lasers hit. Longest stop: ${r.longest.toFixed(1)} s.`);
    assert.ok(r.longest < 4, `a bot was stuck for ${r.longest} s`);
    assert.ok(WEAPON_IDS.every((id) => r.by[id]! > 0), JSON.stringify(r.by));
    assert.ok(r.all > 17, `only ${r.all} wrecks a game`);
  });
}

test('Easy is a good bit easier than Hard, and Normal\'s between them', () => {
  const [easy, normal, hard] = (['easy', 'normal', 'hard'] as const).map((l) => results.get(l)!);
  const say = JSON.stringify({ easy, normal, hard });
  assert.ok(easy!.top > 0.5, say);
  assert.ok(easy!.top > normal!.top && normal!.top > hard!.top, say);
  assert.ok(easy!.wrecked < hard!.wrecked * 0.62, say);
  assert.ok(easy!.wrecked < normal!.wrecked && normal!.wrecked < hard!.wrecked, say);
  assert.ok(easy!.aim < hard!.aim * 0.8, say);
});

test('with several people, no more than 2 bots go for one at once, nor for one who\'s just back, and they pick on bots at least as often', () => {
  for (const level of ['easy', 'normal'] as const) {
    for (const people of [2, 5]) {
      const { most, soonest, on } = play(level, 4, people);
      assert.ok(most > 0 && most <= 2, `${level}: ${most} at once`);
      assert.ok(soonest > 3, `${level}: one went for somebody ${soonest} s after they came back`);
      assert.ok(on.people > 20 && on.people <= on.bots * 1.05, `${level}, ${people} people: ${JSON.stringify(on)}`);
    }
  }
});

test('only 1 bot goes for somebody who\'s badly hurt, except on Hard', () => {
  const most = (level: Level, health: number): number => {
    let top = 0;
    for (let seed = 1; seed <= 2; seed++) {
      const random = dice(seed * 1_000_003);
      const m = new Match(IDS, random, seed);
      const pack = new Watched(IDS.slice(1));
      const bots = IDS.slice(1).map((id) => new Bot(id, random, level, pack));
      while (m.phase !== 'done') {
        // Parked in the open, and never any better or worse.
        Object.assign(m.car('a')!, { health, safe: 0 });
        for (const b of bots) m.drive(b.id, ...b.think(m.view()), 0);
        m.tick();
      }
      top = Math.max(top, pack.most);
    }
    return top;
  };
  assert.deepEqual([most('easy', 20), most('normal', 20), most('easy', 100), most('normal', 100)], [1, 1, 2, 2]);
  assert.ok(most('hard', 20) > 2);
});
