import assert from 'node:assert/strict';
import { test } from 'node:test';
import { windAt } from '../src/air.ts';
import { Bot, spreadSkills } from '../src/bot.ts';
import { BALL, FOLDS, GLIDER, STUNT } from '../src/folds.ts';
import { Match } from '../src/match.ts';
import { inside, officeFor, TANK_HIGH, TREE_HIGH } from '../src/office.ts';
import { putterAt } from '../src/putter.ts';
import { catAt, cleanerAt, gustsAt, stageOf, SURPRISE_LASTS, SURPRISES, vacuumAt } from '../src/surprise.ts';
import type { SurpriseKind } from '../src/surprise.ts';
import { CAT_EVERY, CAT_NEAR, FLOOR, PRINT_SECONDS, PUTTER_SECONDS, RACE_MOST, SOGGY_SECONDS, SURPRISE_EARLY, SURPRISE_WARNS, VACUUM_WIDE } from '../src/tuning.ts';
import { dice, DT, HOME, littleKid, ORDERS, pilot, plainMatch, put, run, spotIn } from './help.ts';

const near = (a: number, b: number, by = 0.11) => assert.ok(Math.abs(a - b) <= by, `${a} is not about ${b}`);
const many = (match: Match, what: string) => match.news.filter((h) => h.what === what).length;
/** A race with one surprise, in the first area (the cubicles), that's about to be going in a moment. */
function going(kind: SurpriseKind, ids = ['a'], fold = STUNT): Match {
  const match = plainMatch(ids);
  match.surprises = [{ kind, section: 1, at: null }];
  for (const id of ids) match.choose(id, fold);
  run(match, 60, () => match.phase === 'race');
  match.surprises[0]!.at = 0;
  // Out of the way until then.
  for (const p of match.planes) p.gone = 99;
  run(match, SURPRISE_WARNS + DT);
  assert.equal(stageOf(match.surprises[0]!, match.time).stage, 'going');
  return match;
}

test('one or two surprises a race, in different areas, and all four turn up before any comes back', () => {
  let doubles = 0;
  for (let seed = 1; seed <= 40; seed++) {
    const match = new Match(['a'], 5, dice(seed * 31));
    const seen: SurpriseKind[] = [];
    for (let race = 0; race < 5; race++) {
      run(match, 60, () => match.phase === 'race');
      const { surprises } = match;
      assert.ok(surprises.length === 1 || surprises.length === 2);
      if (surprises.length === 2) doubles++;
      assert.equal(new Set(surprises.map((s) => s.section)).size, surprises.length);
      for (const s of surprises) assert.ok(s.section >= 1 && s.section <= 5 && s.at === null);
      seen.push(...surprises.map((s) => s.kind));
      match.clock = DT;
      run(match, 60, () => match.phase === 'pick');
    }
    assert.equal(new Set(seen.slice(0, 4)).size, 4, `${seen}`);
  }
  assert.ok(doubles > 60 && doubles < 140, `${doubles} of 200`);
});

test('it waits for somebody to get close, and warns everyone before it starts', () => {
  for (const kind of SURPRISES) {
    const match = plainMatch(['a', 'b']);
    match.surprises = [{ kind, section: 3, at: null }];
    run(match, 60, () => match.phase === 'race');
    const { from } = HOME.sections[3]!;
    const at = (along: number) => { const { x, z, yaw } = HOME.routeAt(along); return put(match, 'a', x, 14, z, { yaw }); };
    at(from - SURPRISE_EARLY - 10);
    run(match, DT);
    assert.equal(match.surprises[0]!.at, null);
    at(from - SURPRISE_EARLY + 1);
    run(match, DT * 2);
    near(match.surprises[0]!.at!, match.time, 0.01);
    assert.equal(many(match, 'surprise'), 1);
    assert.equal(stageOf(match.surprises[0]!, match.time).stage, 'warning');
    assert.deepEqual(gustsAt(HOME, match.surprises, match.time), []);
    near(run(match, 10, () => stageOf(match.surprises[0]!, match.time).stage === 'going'), SURPRISE_WARNS);
    near(run(match, 60, () => stageOf(match.surprises[0]!, match.time).stage === 'done'), SURPRISE_LASTS[kind]);
    assert.equal(match.surprises.length, 1, 'only once a race');
  }
});

test('the cat bats whoever is nearest its tower, and crumples them', () => {
  const match = going('cat', ['a', 'b', 'c']);
  const cat = catAt(HOME, match.surprises[0]!);
  assert.equal(cat.y, TREE_HIGH);
  const hold = () => {
    if (many(match, 'bat') > 0) return;
    put(match, 'a', cat.x + 5, 12, cat.z);
    put(match, 'b', cat.x - 7, 12, cat.z);
    put(match, 'c', cat.x + CAT_NEAR + 1, 12, cat.z);
  };
  hold();
  assert.ok(run(match, 5, () => many(match, 'bat') > 0, hold) <= CAT_EVERY + DT);
  const hit = match.news.find((h) => h.what === 'bat')!;
  assert.equal(hit.who, 'a');
  const a = match.plane('a')!;
  assert.ok(a.wx > 15 && a.crumple === 1, `${a.wx}`);
  assert.equal(match.plane('b')!.crumple, 0);
  assert.equal(a.tally.batted, 1);
});

test('the cat can not reach over it, or anyone once it has gone back to sleep', () => {
  const match = going('cat');
  const cat = catAt(HOME, match.surprises[0]!);
  run(match, 4, () => false, () => put(match, 'a', cat.x + 5, 27, cat.z));
  assert.equal(many(match, 'bat'), 0);
  match.plane('a')!.gone = 99;
  run(match, 60, () => stageOf(match.surprises[0]!, match.time).stage === 'done');
  run(match, 4, () => false, () => put(match, 'a', cat.x + 5, 12, cat.z));
  assert.equal(many(match, 'bat'), 0);
});

test('the vacuum pulls in whatever is low down, leaves high flyers alone, and prints whoever it gets', () => {
  const match = going('vacuum', ['a'], BALL);
  const [s] = match.surprises;
  run(match, 1);
  const v = vacuumAt(HOME, s!, match.time);
  const gusts = gustsAt(HOME, match.surprises, match.time);
  const low = windAt(HOME, v.x + 5, 2, v.z, undefined, 0, gusts);
  const calm = windAt(HOME, v.x + 5, 2, v.z);
  assert.ok(low.x < calm.x - 4 && low.y < calm.y);
  for (const y of [10, 14]) assert.deepEqual(windAt(HOME, v.x + 5, y, v.z, undefined, 0, gusts), windAt(HOME, v.x + 5, y, v.z));
  assert.deepEqual(windAt(HOME, v.x + VACUUM_WIDE + 1, 2, v.z, undefined, 0, gusts), windAt(HOME, v.x + VACUUM_WIDE + 1, 2, v.z));
  const p = put(match, 'a', v.x + 1, FLOOR, v.z, { speed: 0 });
  run(match, 1, () => p.gone > 0);
  assert.equal(many(match, 'vacuum'), 1);
  assert.equal(p.tally.vacuumed, 1);
  near(run(match, 10, () => p.gone <= 0), PRINT_SECONDS);
});

test('the vacuum only drives where there is room for it, in every area', () => {
  for (const order of ORDERS.filter((_, i) => i % 24 === 0)) {
    const office = officeFor(order);
    for (let section = 1; section <= 5; section++) {
      const s = { kind: 'vacuum' as const, section, at: 0 };
      for (let time = 0; time < SURPRISE_WARNS + SURPRISE_LASTS.vacuum + 5; time += 0.2) {
        const { x, z } = vacuumAt(office, s, time);
        assert.equal(office.sectionAt(x, z), section);
        assert.ok(!office.solidsNear(x, z).some((o) => inside(o, x, 1, z, -2.2)), `into something in the ${office.sections[section]!.plan.name} at ${time}`);
      }
    }
  }
});

test('the sprinklers soak everyone in the room for as long as they are on, hot air or not, and nobody outside it', () => {
  const match = going('sprinklers', ['a', 'b']);
  const spot = spotIn('cubicles', 10, 354);
  const next = spotIn('break', 100, 385);
  const each = () => { put(match, 'a', spot.x, 16, spot.z); put(match, 'b', next.x, 20, next.z); };
  run(match, 5, () => false, each);
  assert.equal(match.plane('a')!.soggy, SOGGY_SECONDS);
  assert.equal(match.plane('b')!.soggy, 0);
  assert.equal(match.plane('a')!.tally.soggy, 1, 'once, not every tick');
  run(match, 60, () => stageOf(match.surprises[0]!, match.time).stage === 'done', each);
  run(match, 1, () => false, each);
  assert.equal(match.plane('a')!.soggy, 0, 'and then the copier dries you');
});

test('the leaf blower pushes the air about, and it is waved from side to side', () => {
  const match = going('cleaner');
  const [s] = match.surprises;
  const ways: number[] = [];
  for (let t = 1; t < 6; t += 0.5) {
    const c = cleanerAt(HOME, s!, s!.at! + SURPRISE_WARNS + t);
    ways.push(c.yaw);
    const [air] = gustsAt(HOME, match.surprises, s!.at! + SURPRISE_WARNS + t);
    const [x, z] = [c.x + Math.sin(c.yaw) * 12, c.z + Math.cos(c.yaw) * 12];
    const blown = windAt(HOME, x, 8, z, undefined, 0, [air!]);
    const calm = windAt(HOME, x, 8, z);
    assert.ok(Math.hypot(blown.x - calm.x, blown.z - calm.z) > 10);
  }
  assert.ok(Math.max(...ways) - Math.min(...ways) > 0.8);
});

test('the boss’s putter swings across the way, and whacks whoever is in it', () => {
  const heads = Array.from({ length: 40 }, (_, i) => putterAt(HOME, (i / 40) * PUTTER_SECONDS)!.head);
  const place = HOME.sectionOf('boss');
  for (const h of heads) assert.ok(place.rooms.some((r) => inside(r, h.x, h.y, h.z, 2)) && !HOME.solids.some((o) => inside(o, h.x, h.y, h.z, -1)), `${h.x}, ${h.y}, ${h.z}`);
  assert.deepEqual(putterAt(HOME, 1), putterAt(HOME, 1));
  const match = plainMatch(['a']);
  match.choose('a', STUNT);
  run(match, 60, () => match.phase === 'race');
  run(match, PUTTER_SECONDS - DT);
  const { head, way } = putterAt(HOME, match.time + DT)!;
  const p = put(match, 'a', head.x, head.y, head.z);
  run(match, DT);
  assert.equal(many(match, 'putt'), 1);
  assert.ok(p.wx * way.x + p.wz * way.z > 15 && p.crumple === 1);
  // You can time it: there's a while each swing when the middle's clear.
  let clear = 0;
  for (let t = 0; t < PUTTER_SECONDS; t += DT) { const { head: h, pivot } = putterAt(HOME, t)!; if (Math.hypot(h.x - pivot.x, h.z - pivot.z) > 9) clear += DT; }
  assert.ok(clear > PUTTER_SECONDS * 0.5, `${clear}`);
});

test('skimming the fish tank soaks you, and flying well over it does not', () => {
  const match = plainMatch(['a']);
  match.choose('a', GLIDER);
  run(match, 60, () => match.phase === 'race');
  const { x, z } = spotIn('boss', 23, 42);
  const p = put(match, 'a', x, TANK_HIGH + 4, z);
  run(match, DT);
  assert.equal(p.soggy, 0);
  put(match, 'a', x, TANK_HIGH + 1.2, z);
  run(match, DT);
  assert.equal(p.soggy, SOGGY_SECONDS);
  assert.equal(match.news.find((h) => h.what === 'splash')!.num, 1);
});

test('a surprise never stops anybody getting there: any fold, with a kid flying, in any area', () => {
  for (const kind of SURPRISES) for (let section = 1; section <= 5; section++) FOLDS.forEach((fold, f) => {
    const order = ORDERS[(section * 23 + f * 7) % 120]!;
    const match = plainMatch(['a', 'b'], 3, dice(section * 77 + f), order);
    match.surprises = [{ kind, section, at: null }];
    match.choose('a', f);
    match.choose('b', f);
    run(match, 60, () => match.phase === 'race');
    const { office } = match;
    const [a, b] = [match.plane('a')!, match.plane('b')!];
    const kid = littleKid(dice(section * 991 + f), true, office);
    run(match, RACE_MOST, () => a.out !== null && b.out !== null, () => { match.clock = 99; match.steer('a', pilot(a, false, office), 1); match.steer('b', kid(b), 1); });
    assert.ok(a.out !== null && a.out < 130, `${fold.id} with the ${kind} in ${office.sections[section]!.plan.name}: ${a.out}, at ${a.far}`);
    assert.ok(b.out !== null || b.far > office.sections[section]!.to, `the kid's ${fold.id} with the ${kind} in ${office.sections[section]!.plan.name} got to ${b.far}`);
  });
});

test('bots mostly keep out of the vacuum’s way', () => {
  const random = dice(12);
  const ids = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
  let got = 0;
  for (let n = 0; n < 3; n++) {
    const match = plainMatch(ids, 1, random, ORDERS[n * 37]!);
    match.surprises = [{ kind: 'vacuum', section: 1 + n, at: null }];
    const skills = spreadSkills(8);
    const bots = ids.map((id, i) => new Bot(id, skills[i], random));
    run(match, 200, () => match.phase === 'over', () => { for (const bot of bots) bot.think(match, DT); });
    got += match.planes.reduce((all, p) => all + p.tally.vacuumed, 0);
  }
  assert.ok(got <= 10, `${got} of 24 were gobbled up`);
});
