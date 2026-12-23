import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  ceilingIn, dealTroubles, downIn, driftAt, floorAt, floorIn, inSauce, isWet, planBites, squeezeWidth, squirts, tiltAt, troubleAt, troubleGaps, tumblesOut, turnOf, wholeTube,
} from '../src/burrito.ts';
import type { PlannedTrouble, Tube } from '../src/burrito.ts';
import type { Match, Person } from '../src/match.ts';
import { MEALS, TROUBLES } from '../src/shared.ts';
import type { Meal, TroubleKind } from '../src/shared.ts';
import { FLIP_GRIP, FLIP_SECONDS, GRIP_SECONDS, RADIUS, SAUCE_TIRES, SHAPES, TROUBLE_SECONDS, TROUBLE_WARNING } from '../src/tuning.ts';
import { calm, keepHolding, place, run, seeded, started, startedWith, until } from './help.ts';

/** Every gap that can have trouble, with each kind, from either end, in every food: [the trouble, the tube then]. */
function everyTrouble(): { t: PlannedTrouble; tube: Tube; meal: Meal }[] {
  const found: { t: PlannedTrouble; tube: Tube; meal: Meal }[] = [];
  for (const meal of MEALS) {
    const gaps = troubleGaps(meal);
    for (const first of [-1, 1] as const) {
      for (const kind of TROUBLES) {
        const plan = planBites(first, { drop: null, troubles: new Map(gaps.map((n) => [n, kind])) }, meal);
        const tube = wholeTube(meal);
        plan.bites.forEach((b, i) => {
          const t = plan.troubles[gaps.indexOf(i)];
          if (t) found.push({ t, meal, tube: { ...tube, trouble: troubleAt(plan, t.at + TROUBLE_SECONDS / 2) } });
          if (b.side === -1) Object.assign(tube, { left: b.to, leftOpen: true });
          else Object.assign(tube, { right: b.from, rightOpen: true });
        });
      }
    }
  }
  return found;
}

test('each round has every kind of trouble, in different gaps between bites, and sometimes a drop in another', () => {
  for (const meal of MEALS) {
    const seen = new Set<number>();
    let drops = 0;
    for (let seed = 0; seed < 80; seed++) {
      const { troubles, drop } = dealTroubles(seeded(seed), meal);
      assert.equal(troubles.size, SHAPES[meal].troubles, meal);
      for (const kind of TROUBLES) assert.ok([...troubles.values()].includes(kind));
      for (const n of troubles.keys()) seen.add(n);
      if (drop === null) continue;
      drops += 1;
      assert.ok(!troubles.has(drop) && drop > 1 && troubleGaps(meal).includes(drop));
    }
    assert.ok(drops > 35 && drops < 75, `${drops} drops`);
    assert.deepEqual([...seen].sort((a, b) => a - b), troubleGaps(meal));
    assert.ok(!seen.has(0) && !SHAPES[meal].turns.some((n) => seen.has(n)) && !SHAPES[meal].quick.some((n) => seen.has(n)));
  }
});

test('at most one kind between two bites, with a warning, once the food’s level and before the next tooth marks', () => {
  for (const meal of MEALS) {
    for (let seed = 0; seed < 50; seed++) {
      const plan = planBites(seed % 2 ? 1 : -1, dealTroubles(seeded(seed), meal), meal);
      const all = [...plan.troubles, ...(plan.drop ? [{ warnAt: plan.drop.warnAt, at: plan.drop.falls, ends: plan.drop.ends }] : [])];
      for (const t of all) {
        const next = plan.bites.findIndex((b) => b.at > t.warnAt);
        const [before, after] = [plan.bites[next - 1]!, plan.bites[next]!];
        assert.ok(t.warnAt > before.at && t.ends < after.warnAt);
        for (let time = t.at; time < t.ends; time += 0.1) assert.equal(tiltAt(plan, time), 0);
        assert.equal(all.filter((o) => o.warnAt > before.at && o.warnAt < after.at).length, 1);
        for (const turn of plan.turns) assert.ok(t.ends < turn.at || t.warnAt > turn.ends);
      }
      for (const t of plan.troubles) {
        assert.ok(t.at - t.warnAt >= TROUBLE_WARNING - 1e-9);
        assert.equal(troubleAt(plan, t.warnAt - 0.01), null);
        assert.equal(troubleAt(plan, t.warnAt + 0.1)!.force, 0);
        assert.equal(troubleAt(plan, t.at + 1)!.force, 1);
        assert.equal(troubleAt(plan, t.ends + 0.01), null);
      }
    }
  }
});

test('there’s always somewhere that trouble doesn’t reach, with room for somebody, in every food', () => {
  for (const { t, tube, meal } of everyTrouble()) {
    let [safe, widest] = [0, 0];
    for (let x = tube.left + RADIUS; x <= tube.right - RADIUS; x += 0.1) {
      const y = floorIn(tube, x) - RADIUS;
      const fine = t.kind === 'flip' ? tumblesOut(tube, x) === 0 : driftAt(tube, { x, y, size: RADIUS }) === 0;
      safe = fine ? safe + 0.1 : 0;
      widest = Math.max(widest, safe);
    }
    // The spots where the middle of somebody can be.
    assert.ok(widest > 2, `${t.kind} at ${t.x} in a ${meal}: only ${widest}`);
    for (let x = tube.left; x <= tube.right; x += 0.5) assert.ok(floorIn(tube, x) - ceilingIn(tube, x) > RADIUS * 2 + 1 || Math.abs(x) > SHAPES[meal].half - 5, 'nobody’s squashed');
  }
});

/** A round with this trouble about to start, with the left end open at -10. */
function trouble(kind: TroubleKind): { match: Match; a: Person; b: Person } {
  const match = calm(started(2));
  Object.assign(match.tube, { left: -10, leftOpen: true });
  const { warnAt } = { warnAt: match.clock };
  const x = kind === 'squeeze' ? 8 : 10;
  match.plan = { ...match.plan, drop: null, troubles: [{ kind, side: -1, x, warnAt, at: warnAt + TROUBLE_WARNING, ends: warnAt + TROUBLE_WARNING + TROUBLE_SECONDS }] };
  return { match, a: match.find('a')!, b: match.find('b')! };
}

test('hot sauce washes people toward the mouth, after a warning, but not past where it pours in', () => {
  const { match, a, b } = trouble('sauce');
  place(a, 4);
  place(b, 16);
  run(match, TROUBLE_WARNING - 0.05);
  const shown = match.view().trouble!;
  assert.deepEqual([shown.kind, shown.side, shown.x, shown.force], ['sauce', -1, 10, 0]);
  assert.ok(Math.abs(a.x - 4) < 3, `nothing yet, at ${a.x}`);
  run(match, 1.2);
  assert.ok(a.x < -2, `washed to ${a.x}`);
  assert.ok(b.x > 11, `dry over here, at ${b.x}`);
  run(match, 1.2);
  assert.equal(match.view().trouble, null);
});

test('holding on in hot sauce works, but tires your grip', () => {
  const { match, a, b } = trouble('sauce');
  place(a, 4);
  place(b, 16);
  run(match, TROUBLE_WARNING + 0.4);
  const { x, grip } = a;
  keepHolding(match, 'a', 1);
  assert.ok(a.stuck && Math.abs(a.x - x) < 0.6);
  assert.ok(Math.abs(grip - a.grip - SAUCE_TIRES / GRIP_SECONDS) < 0.03, `used ${grip - a.grip}`);
});

test('in the air, the sauce runs underneath', () => {
  const { match, a } = trouble('sauce');
  run(match, TROUBLE_WARNING + 1);
  const floor = floorAt(0);
  assert.ok(isWet(match.tube.trouble, 0));
  assert.ok(inSauce(match.tube, { x: 0, y: floor - RADIUS, size: RADIUS }));
  assert.ok(!inSauce(match.tube, { x: 0, y: floor - RADIUS - 4, size: RADIUS }));
  assert.ok(a);
});

test('a squeeze squirts people out of an open end, unless they hold on, and leaves the middle and the closed end alone', () => {
  const { match, a, b } = trouble('squeeze');
  assert.equal(match.tube.rightOpen, false);
  place(a, -3);
  place(b, 20);
  let out = false;
  until(match, () => {
    out ||= a.mode === 'hang';
    return match.clock > match.plan.troubles[0]!.ends;
  });
  assert.ok(out, 'squirted out');
  assert.ok(b.mode === 'in' && Math.abs(b.x - 20) < 1.5, `at ${b.x}`);

  const holding = trouble('squeeze');
  place(holding.a, -3);
  place(holding.b, 8);
  run(holding.match, TROUBLE_WARNING - 0.2);
  const { x } = holding.a;
  keepHolding(holding.match, 'a', TROUBLE_SECONDS);
  assert.ok(holding.a.stuck && Math.abs(holding.a.x - x) < 0.3);
  assert.ok(Math.abs(holding.b.x - 8) < 2, `the middle’s fine, at ${holding.b.x}`);
});

test('the middle gets tight, and takes whoever’s holding on there along', () => {
  const { match, a, b } = trouble('squeeze');
  place(a, 8);
  place(b, 20);
  run(match, TROUBLE_WARNING - 0.1);
  const before = a.y;
  keepHolding(match, 'a', 1);
  const { tube } = match;
  assert.ok(floorIn(tube, 8) - ceilingIn(tube, 8) < 9.5);
  assert.ok(floorIn(tube, 8) < floorAt(8) - 3);
  assert.equal(squirts(tube, 8), 0);
  assert.ok(squeezeWidth(tube).flat > RADIUS / 2);
  assert.ok(a.stuck && a.y < before - 2.5, `lifted to ${a.y}`);
  keepHolding(match, 'a', TROUBLE_SECONDS);
  assert.ok(Math.abs(a.y - before) < 0.1, 'and put back');
});

test('it washes and squirts the loose filling too', () => {
  const { match } = trouble('sauce');
  match.filling = [{ n: 0, kind: 'corn', x: 4, y: 5, vx: 0, vy: 0, size: 1.5, give: 3, air: 0 }];
  place(match.find('a')!, 16);
  place(match.find('b')!, 22);
  run(match, TROUBLE_WARNING + 1.5);
  assert.ok((match.filling[0]?.x ?? -99) < -2);
});

// --- Turned over ---

/** A round of this food that's about to be turned over, bitten down to here at each end. */
function flip(meal: Meal, left = -10, right = 10): { match: Match; a: Person; b: Person } {
  const match = calm(startedWith(meal, 2));
  Object.assign(match.tube, { left, right, leftOpen: true, rightOpen: true });
  const at = match.clock + TROUBLE_WARNING;
  match.plan = { ...match.plan, troubles: [{ kind: 'flip', side: -1, x: 0, warnAt: match.clock, at, ends: at + TROUBLE_SECONDS }] };
  return { match, a: match.find('a')!, b: match.find('b')! };
}

test('turned over, up is down: everyone tumbles onto the ceiling, can hop off it, and then tumbles back', () => {
  for (const meal of MEALS) {
    const { match, a, b } = flip(meal);
    place(a, -2.6, meal);
    place(b, 2.6, meal);
    run(match, TROUBLE_WARNING - 0.05);
    assert.equal(match.view().trouble!.kind, 'flip');
    assert.equal(downIn(match.tube), 1);
    assert.ok(a.y > 0);
    run(match, FLIP_SECONDS + 0.65);
    assert.equal(downIn(match.tube), -1);
    assert.equal(turnOf(match.tube.trouble), -1);
    for (const p of [a, b]) assert.ok(Math.abs(p.y - ceilingIn(match.tube, p.x) - RADIUS) < 0.4, `${meal}: on the ceiling, at ${p.y}`);
    const from = a.y;
    match.hop('a');
    run(match, 0.15);
    assert.ok(a.y > from + 2, `${meal}: hopped down from it, to ${a.y}`);
    run(match, 2);
    assert.equal(match.view().trouble, null);
    for (const p of [a, b]) {
      assert.equal(p.mode, 'in', meal);
      assert.ok(Math.abs(floorAt(p.x, meal) - p.y - RADIUS) < 0.4, `${meal}: back on the floor, at ${p.y}`);
    }
  }
});

test('standing still in the middle is safe while it’s turned over, but close to an open end you’re shaken out', () => {
  for (const meal of MEALS) {
    for (const x of [0, -9]) {
      const { match, a, b } = flip(meal);
      b.mode = 'ghost';
      run(match, TROUBLE_WARNING - 0.05);
      place(a, x, meal);
      let out = false;
      until(match, () => {
        out ||= a.mode === 'hang';
        return out || match.clock > match.plan.troubles[0]!.ends + 0.3;
      });
      assert.equal(out, x !== 0, `${meal} from ${x}`);
    }
  }
});

test('a good grip holds while it’s turned over, and a tired one slips', () => {
  for (const meal of MEALS) {
    const { match, a, b } = flip(meal);
    place(a, -6, meal);
    place(b, 5, meal);
    run(match, TROUBLE_WARNING - 0.2);
    for (const p of [a, b]) match.steer(p.id, 0, 0, true, 0);
    match.tick();
    const { x, y } = a;
    b.grip = FLIP_GRIP - 0.02;
    keepHolding(match, 'a', TROUBLE_SECONDS + 0.2);
    assert.ok(a.stuck && Math.hypot(a.x - x, a.y - y) < 0.1, `${meal}: held on`);
    assert.equal(b.slips, 1);
  }
});

test('a taco has no ceiling to hold on to, so a hop up there only grabs air', () => {
  for (const meal of MEALS) {
    const match = calm(startedWith(meal, 2));
    const a = match.find('a')!;
    place(a, 0, meal);
    place(match.find('b')!, 15, meal);
    match.hop('a');
    run(match, 0.45);
    keepHolding(match, 'a', 0.05);
    assert.equal(a.stuck, meal !== 'taco', meal);
  }
});
