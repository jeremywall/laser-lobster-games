import assert from 'node:assert/strict';
import { test } from 'node:test';
import { dugAt, groundAt, MAP_KINDS, seeded } from '../src/arena.ts';
import { Bot } from '../src/bot.ts';
import { CATCH_SECONDS } from '../src/bubble.ts';
import { GAME_SECONDS, Match } from '../src/match.ts';
import { TICK_MS } from '../src/shared.ts';
import { rocketsFor, ruin, thingCount, thingOf } from '../src/smash.ts';

/**
 * Whole games with bots, on every map, checking everything that any game should have in it at once: playing one
 * takes seconds, so anything new that's true of them all goes in here too, and not in more games of its own.
 */
test('bots play whole games to the end on every map: with guns reloaded, ammo and loot boxes opened, people bubbled and hiding, and nobody stuck', () => {
  let [catches, changes] = [0, 0];
  // One of them with endless ammo, and no UFO forced.
  for (const [n, [map, ammo]] of [...MAP_KINDS.map((kind) => [kind, 'limited'] as const), ['island', 'endless'] as const].entries()) {
    const name = `${map}, ${ammo} ammo`;
    const ids = ['a', 'b', 'c', 'd', 'e', 'f'];
    const random = seeded(n + 11);
    const match = new Match(ids, random, ammo === 'limited' ? { map, ufos: 1 } : { map }, ammo);
    const bots = ids.map((id) => new Bot(id, random));
    const caught = new Map<string, number>();
    let [reloads, boxes] = [0, 0];
    for (let i = 0; i < 20 * (GAME_SECONDS + 30) && !match.finished; i++) {
      for (const bot of bots) bot.think(match);
      match.tick();
      const view = match.view('a');
      catches += view.catches.length;
      changes += view.changes.length;
      reloads += view.players.filter((p) => p.reload > 0).length;
      boxes += view.gone.filter((g) => match.arena!.pickups[g]!.kind === 'ammo').length;
      assert.equal(view.props.length, match.players.filter((p) => p.hiding).length);
      for (const p of match.players) {
        assert.ok(Number.isFinite(p.x + p.y + p.z), name);
        for (const [loaded, spare] of p.ammo) assert.ok(loaded >= 0 && spare >= 0, name);
        caught.set(p.id, p.caught ? (caught.get(p.id) ?? 0) + 1 : 0);
        assert.ok(caught.get(p.id)! <= CATCH_SECONDS / (TICK_MS / 1000) + 1, `${name}: ${p.id} was left in a bubble`);
        assert.ok(!p.hiding || (p.alive && p.disguise === p.hiding.kind), name);
      }
    }
    assert.ok(match.finished, name);
    assert.ok(match.winnerIds().length >= 1, name);
    assert.ok(match.players.reduce((sum, p) => sum + p.kills, 0) >= 1, `${name}: bots never knocked anyone out`);
    assert.equal(match.view().props.length, 0, name);
    assert.ok(match.lootOpened.length >= 1, `${name}: nobody opened a loot box`);
    assert.equal(new Set(match.lootOpened).size, match.lootOpened.length, name);
    if (ammo === 'endless') continue;
    assert.ok(reloads > 0, `${name}: nobody reloaded`);
    assert.ok(boxes > 0, `${name}: nobody took an ammo box`);
  }
  assert.ok(catches > 0, 'nobody was caught in a bubble');
  assert.ok(changes > 0, 'nobody hid');
});

test('in the Forest, bots finish whole games with everything happening, and go down into valleys and come out again', () => {
  const ids = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
  let [ins, outs, inside, all] = [0, 0, 0, 0];
  for (const [n, seed] of [5, 47519, 134628].entries()) {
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

test('bots finish whole games with lots destroyed', () => {
  for (const kind of MAP_KINDS) {
    const ids = Array.from({ length: 8 }, (_, i) => `bot${i}`);
    const match = new Match(ids, seeded(31), {}, 'limited', 'none', ids);
    match.useMap(kind, 5);
    const random = seeded(9);
    const bots = ids.map((id) => new Bot(id, random, 'normal'));
    for (const id of ids) match.noGhosts.add(id);
    while (match.phase !== 'play') {
      for (const bot of bots) bot.think(match);
      match.tick();
    }
    // A third of everything there is, gone from the start.
    const a = match.arena!;
    const all = Array.from({ length: thingCount(a) }, (_, id) => id).filter((id) => rocketsFor(a, thingOf(a, id)) > 0);
    const inside = match as unknown as { smashed: number[] };
    inside.smashed.push(...all.filter((_, i) => i % 3 === 0));
    ruin(a, inside.smashed, []);
    for (let i = 0; i < 20 * 600 && match.phase === 'play'; i++) {
      for (const bot of bots) bot.think(match);
      match.tick();
      for (const p of match.players) assert.ok([p.x, p.y, p.z].every(Number.isFinite));
    }
    assert.equal(match.phase, 'done', kind);
    assert.ok(match.winnerIds().length > 0);
  }
});
