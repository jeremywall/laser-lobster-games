import assert from 'node:assert/strict';
import { test } from 'node:test';
import { dugAt, groundAt, MAP_KINDS, seeded } from '../src/arena.ts';
import type { MapKind } from '../src/arena.ts';
import type { AmmoMode } from '../src/ammo.ts';
import { Bot } from '../src/bot.ts';
import { CATCH_SECONDS } from '../src/bubble.ts';
import { GAME_SECONDS, Match } from '../src/match.ts';
import { isAboard } from '../src/vehicles.ts';
import { rocketsFor, ruin, thingCount, thingOf } from '../src/smash.ts';
import type { TeamMode } from '../src/teams.ts';
import { DT } from './drive.ts';

/**
 * Whole games with bots, on every map, checking everything that any game should have in it at once: playing one
 * takes seconds, so anything new that's true of them all goes in here too, and not in more games of its own.
 */
test('bots play whole games to the end on every map: with guns reloaded, ammo and loot boxes opened, people bubbled, hiding and driving, and nobody stuck', () => {
  let [catches, changes, trips, furthest] = [0, 0, 0, 0];
  const games: [MapKind, AmmoMode, TeamMode][] = [
    ['city', 'limited', 'none'], ['island', 'limited', 'pairs'], ['suburbs', 'limited', 'none'], ['forest', 'limited', 'none'], ['neon', 'limited', 'pairs'], ['island', 'endless', 'none'],
  ];
  assert.deepEqual(new Set(games.map(([map]) => map)), new Set(MAP_KINDS));
  for (const [n, [map, ammo, teams]] of games.entries()) {
    const name = `${map}, ${ammo} ammo, ${teams} teams`;
    const ids = ['a', 'b', 'c', 'd', 'e', 'f'];
    const random = seeded(n + 11);
    // The one with endless ammo is as it comes. The rest have a UFO, and a third of everything that can break gone from the start.
    const plain = ammo === 'endless';
    const match = new Match(ids, random, plain ? { map } : { map, ufos: 1 }, ammo, teams, ids);
    const bots = ids.map((id) => new Bot(id, random));
    const caught = new Map<string, number>();
    /** Where everyone in a vehicle last got somewhere, and when. */
    const since = new Map<string, { x: number; z: number; t: number }>();
    let [reloads, boxes, ruined] = [0, 0, plain];
    for (let i = 0; i < 20 * (GAME_SECONDS + 60) && !match.finished; i++) {
      if (!ruined && match.phase === 'play') {
        ruined = true;
        const a = match.arena!;
        const all = Array.from({ length: thingCount(a) }, (_, id) => id).filter((id) => rocketsFor(a, thingOf(a, id)) > 0);
        const { smashed } = match as unknown as { smashed: number[] };
        smashed.push(...all.filter((_, k) => k % 3 === 0));
        ruin(a, smashed, []);
      }
      for (const bot of bots) bot.think(match);
      match.tick();
      const view = match.view('a');
      catches += view.catches.length;
      changes += view.changes.length;
      reloads += view.players.filter((p) => p.reload > 0).length;
      boxes += view.gone.filter((g) => match.arena!.pickups[g]!.kind === 'ammo').length;
      assert.equal(view.props.length, match.players.filter((p) => p.hiding).length);
      const t = i * DT;
      for (const p of match.players) {
        assert.ok(Number.isFinite(p.x + p.y + p.z), name);
        for (const [loaded, spare] of p.ammo) assert.ok(loaded >= 0 && spare >= 0, name);
        caught.set(p.id, p.caught ? (caught.get(p.id) ?? 0) + 1 : 0);
        assert.ok(caught.get(p.id)! <= CATCH_SECONDS / DT + 1, `${name}: ${p.id} was left in a bubble`);
        assert.ok(!p.hiding || (p.alive && p.disguise === p.hiding.kind), name);
        if (!p.alive || !isAboard(p)) {
          since.delete(p.id);
          continue;
        }
        const at = since.get(p.id);
        if (!at && p.driving >= 0) trips++;
        if (!at || Math.hypot(p.x - at.x, p.z - at.z) > 3) since.set(p.id, { x: p.x, z: p.z, t });
        else assert.ok(t - at.t < 12, `${name}: ${p.id} has sat in one at ${p.x}, ${p.z} since ${at.t}`);
      }
    }
    assert.ok(match.finished, name);
    assert.ok(match.winnerIds().length >= 1, name);
    assert.ok(match.players.reduce((sum, p) => sum + p.kills, 0) >= 1, `${name}: bots never knocked anyone out`);
    assert.equal(match.view().props.length, 0, name);
    assert.ok(match.lootOpened.length >= 1, `${name}: nobody opened a loot box`);
    assert.equal(new Set(match.lootOpened).size, match.lootOpened.length, name);
    furthest = Math.max(furthest, ...match.players.map((p) => p.tally.driven));
    if (ammo === 'endless') continue;
    assert.ok(reloads > 0, `${name}: nobody reloaded`);
    assert.ok(boxes > 0, `${name}: nobody took an ammo box`);
  }
  assert.ok(catches > 0, 'nobody was caught in a bubble');
  assert.ok(changes > 0, 'nobody hid');
  assert.ok(trips >= 3, `${trips} trips`);
  assert.ok(furthest > 40, `${furthest} m at most`);
});

test('in the Forest, bots finish whole games with everything happening, and go down into valleys and come out again', () => {
  const ids = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
  let [ins, outs, inside, all] = [0, 0, 0, 0];
  for (const [n, seed] of [5, 47519].entries()) {
    const random = seeded(n + 21);
    const match = new Match(ids, random);
    match.useMap('forest', seed);
    for (const [i, at] of (['mushroomAt', 'ufoAt', 'squatchAt', 'chickenAt', 'lowGravityAt', 'nightAt', 'pigeonAt'] as const).entries()) match[at] = 25 + i * 12;
    const bots = ids.map((id) => new Bot(id, random));
    const was = new Map<string, boolean>();
    for (let i = 0; i < 20 * (GAME_SECONDS + 30) && !match.finished; i++) {
      for (const bot of bots) bot.think(match);
      match.tick();
      if (match.phase !== 'play') continue;
      for (const p of match.players) {
        if (!p.alive) continue;
        assert.ok(Number.isFinite(p.y) && p.y >= groundAt(match.arena!, p.x, p.z) - 0.1, `${p.id} is ${groundAt(match.arena!, p.x, p.z) - p.y} under the ground`);
        if (p.gliding || p.riding) continue;
        const down = dugAt(match.arena!, p.x, p.z) > 4;
        all++;
        if (down) inside++;
        if (was.has(p.id) && was.get(p.id) !== down) down ? ins++ : outs++;
        was.set(p.id, down);
      }
    }
    assert.ok(match.finished, `forest ${seed}`);
  }
  assert.ok(ins >= 5 && outs >= 3, `${ins} in, ${outs} out`);
  // Valleys are about a seventh of the map.
  assert.ok(inside / all < 0.45, `${((100 * inside) / all).toFixed(0)}% of the time down there`);
});

test('in the City and the Suburbs, bots finish whole games with everything that can happen there happening', () => {
  for (const kind of ['city', 'suburbs'] as const) {
    const match = new Match(['a', 'b', 'c', 'd', 'e', 'f'], seeded(31), { map: kind, zoo: true, chickens: true, ufos: 1, pigeon: true, gnomes: true });
    const bots = match.players.map((p, i) => new Bot(p.id, seeded(200 + i)));
    let ticks = 0;
    while (match.phase !== 'done' && ticks++ < 20 * 60 * 9) {
      for (const b of bots) b.think(match);
      match.tick();
      if (!match.arena) continue;
      for (const p of match.players) assert.ok(p.y > groundAt(match.arena, p.x, p.z) - 0.05, `${kind}: under the ground`);
      for (const d of match.drops) assert.ok(d.y > groundAt(match.arena, d.x, d.z) - 0.05, `${kind}: a ${d.kind} is under the ground`);
    }
    assert.equal(match.phase, 'done', `${kind}: still ${match.phase} after ${ticks} ticks`);
    assert.ok(match.players.filter((p) => p.alive).length <= 1);
  }
});
