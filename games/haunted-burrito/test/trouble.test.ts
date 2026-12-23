import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ceilingIn, dealTroubles, driftAt, floorAt, floorIn, inSauce, isWet, planBites, squeezeWidth, squirts, tiltAt, TROUBLE_GAPS, troubleAt, wholeTube } from '../src/burrito.ts';
import type { PlannedTrouble, Tube } from '../src/burrito.ts';
import type { Match, Person } from '../src/match.ts';
import { TROUBLES } from '../src/shared.ts';
import type { TroubleKind } from '../src/shared.ts';
import { GRIP_SECONDS, HALF_LENGTH, RADIUS, SAUCE_TIRES, TROUBLE_COUNT, TROUBLE_SECONDS, TROUBLE_WARNING, TURN_AFTER } from '../src/tuning.ts';
import { calm, keepHolding, place, run, seeded, started, until } from './help.ts';

/** Every gap that can have trouble, with each kind, from either end: [the trouble, the tube then]. */
function everyTrouble(): { t: PlannedTrouble; tube: Tube; gap: number }[] {
  const found: { t: PlannedTrouble; tube: Tube; gap: number }[] = [];
  for (const first of [-1, 1] as const) {
    for (const kind of TROUBLES) {
      const plan = planBites(first, new Map(TROUBLE_GAPS.map((n) => [n, kind])));
      const tube = wholeTube();
      plan.bites.forEach((b, i) => {
        const t = plan.troubles[TROUBLE_GAPS.indexOf(i)];
        if (t) found.push({ t, gap: i, tube: { ...tube, trouble: troubleAt(plan, t.at + TROUBLE_SECONDS / 2) } });
        if (b.side === -1) Object.assign(tube, { left: b.to, leftOpen: true });
        else Object.assign(tube, { right: b.from, rightOpen: true });
      });
    }
  }
  return found;
}

test('each round has both kinds of trouble, in different gaps between bites', () => {
  const seen = new Set<number>();
  for (let seed = 0; seed < 50; seed++) {
    const dealt = dealTroubles(seeded(seed));
    assert.equal(dealt.size, TROUBLE_COUNT);
    for (const kind of TROUBLES) assert.ok([...dealt.values()].includes(kind));
    for (const n of dealt.keys()) seen.add(n);
  }
  assert.deepEqual([...seen].sort((a, b) => a - b), TROUBLE_GAPS);
  assert.ok(!TROUBLE_GAPS.includes(0) && !TROUBLE_GAPS.includes(TURN_AFTER));
});

test('at most one kind between two bites, with a warning, once the burrito’s level and before the next tooth marks', () => {
  for (let seed = 0; seed < 50; seed++) {
    const plan = planBites(seed % 2 ? 1 : -1, dealTroubles(seeded(seed)));
    for (const t of plan.troubles) {
      const next = plan.bites.findIndex((b) => b.at > t.warnAt);
      const [before, after] = [plan.bites[next - 1]!, plan.bites[next]!];
      assert.ok(t.warnAt > before.at && t.ends < after.warnAt);
      assert.ok(t.at - t.warnAt >= TROUBLE_WARNING - 1e-9);
      for (let time = t.at; time < t.ends; time += 0.1) assert.equal(tiltAt(plan, time), 0);
      assert.equal(plan.troubles.filter((o) => o.warnAt > before.at && o.warnAt < after.at).length, 1);
      assert.ok(t.ends < plan.turnAt || t.warnAt > plan.turnEnds);
      assert.equal(troubleAt(plan, t.warnAt - 0.01), null);
      assert.equal(troubleAt(plan, t.warnAt + 0.1)!.force, 0);
      assert.equal(troubleAt(plan, t.at + 1)!.force, 1);
      assert.equal(troubleAt(plan, t.ends + 0.01), null);
    }
    assert.ok(plan.bites.at(-1)!.at < 80, 'the round still ends');
  }
});

test('there’s always somewhere that trouble doesn’t reach, with room for somebody', () => {
  for (const { t, tube } of everyTrouble()) {
    let [safe, widest] = [0, 0];
    for (let x = tube.left + RADIUS; x <= tube.right - RADIUS; x += 0.1) {
      const y = floorIn(tube, x) - RADIUS;
      safe = driftAt(tube, { x, y, size: RADIUS }) === 0 ? safe + 0.1 : 0;
      widest = Math.max(widest, safe);
    }
    // The spots where the middle of somebody can be.
    assert.ok(widest > 2, `${t.kind} at ${t.x}: only ${widest}`);
    for (let x = tube.left; x <= tube.right; x += 0.5) assert.ok(floorIn(tube, x) - ceilingIn(tube, x) > RADIUS * 2 + 1 || Math.abs(x) > HALF_LENGTH - 5, 'nobody’s squashed');
  }
});

/** A round with this trouble about to start, with the left end open at -10. */
function trouble(kind: TroubleKind): { match: Match; a: Person; b: Person } {
  const match = calm(started(2));
  Object.assign(match.tube, { left: -10, leftOpen: true });
  const { warnAt } = { warnAt: match.clock };
  const x = kind === 'squeeze' ? 8 : 10;
  match.plan = { ...match.plan, troubles: [{ kind, side: -1, x, warnAt, at: warnAt + TROUBLE_WARNING, ends: warnAt + TROUBLE_WARNING + TROUBLE_SECONDS }] };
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
  assert.ok(Math.abs(b.x - 16) < 2, `dry over here, at ${b.x}`);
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
