import assert from 'node:assert/strict';
import { test } from 'node:test';
import { MAP_KINDS } from '../src/arena.ts';
import { alienDrop } from '../src/invasion.ts';
import { pigeonLoot } from '../src/pigeon.ts';
import { CHEST_WEAPONS, chestWeapon } from '../src/pirates.ts';
import { WEAPONS } from '../src/shared.ts';
import { mapOf } from './maps.ts';

function seeded(seed: number) {
  return () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };
}

test('the flamethrower is archived: nothing hands it out, but it is still a weapon', () => {
  assert.ok(WEAPONS.includes('flame'));
  for (const kind of MAP_KINDS) {
    for (let seed = 1; seed <= 20; seed++) {
      for (const p of mapOf(kind, seed).pickups) assert.notEqual(p.kind, 'flame', `${kind} seed ${seed}`);
    }
  }
  const random = seeded(3);
  for (let i = 0; i < 500; i++) {
    assert.ok(!pigeonLoot(random).includes('flame'));
    assert.notEqual(alienDrop(random), 'flame');
    assert.notEqual(WEAPONS[chestWeapon(0b111111, random)], 'flame');
  }
  assert.ok(!CHEST_WEAPONS.includes('flame'));
});
