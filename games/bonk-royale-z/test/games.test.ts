import assert from 'node:assert/strict';
import { test } from 'node:test';
import { MAP_KINDS, seeded } from '../src/arena.ts';
import { Bot } from '../src/bot.ts';
import { CATCH_SECONDS } from '../src/bubble.ts';
import { GAME_SECONDS, Match } from '../src/match.ts';
import { TICK_MS } from '../src/shared.ts';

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
