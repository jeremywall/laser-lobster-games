import assert from 'node:assert/strict';
import { test } from 'node:test';
import { blocks, doors, doorsFor, doorways, isClear, rooms, slide, treasureSpots, walkFrom, walls } from '../src/house.ts';
import { DASH_REACH, DASH_SPEED, GHOST_REACH, PIECE_FROM_DOOR, PLAYER_RADIUS } from '../src/tuning.ts';
import { DT } from '../src/shared.ts';
import { placeTreasure, unfairness, walkToNearest } from '../src/treasure.ts';

test('every front door, doorway and treasure spot is clear, and can be walked to from every door', () => {
  const spots = treasureSpots(PIECE_FROM_DOOR);
  assert.ok(spots.length > 100);
  for (const spot of [...doors, ...doorways, ...spots]) assert.ok(isClear(spot, 0.6), `${JSON.stringify(spot)} isn't clear`);
  for (let d = 0; d < doors.length; d++) {
    for (const spot of [...doors, ...doorways, ...spots]) assert.ok(Number.isFinite(walkFrom(d, spot)));
  }
});

test('there’s a door for each of up to 8 players, and every room has a way round', () => {
  for (let n = 2; n <= 8; n++) assert.equal(new Set(doorsFor(n)).size, n);
  for (const room of rooms) {
    const ways = doorways.filter((d) => d.x >= room.x0 && d.x <= room.x1 && d.z >= room.z0 && d.z <= room.z1);
    assert.ok(ways.length >= 2, `${room.id} is a dead end`);
  }
});

test('walls stop you even at a dash, and nobody can be hit through one', () => {
  let checked = 0;
  for (const wall of walls) {
    const upright = wall.z1 - wall.z0 > wall.x1 - wall.x0;
    for (const side of [-1, 1]) {
      for (const part of [0.1, 0.3, 0.5, 0.7, 0.9]) {
        const at = upright
          ? { x: (side < 0 ? wall.x0 : wall.x1) + side * PLAYER_RADIUS, z: wall.z0 + (wall.z1 - wall.z0) * part }
          : { x: wall.x0 + (wall.x1 - wall.x0) * part, z: (side < 0 ? wall.z0 : wall.z1) + side * PLAYER_RADIUS };
        // Not where another wall or some furniture is in the way.
        if (!isClear(at, PLAYER_RADIUS - 0.01)) continue;
        const before = upright ? at.x : at.z;
        slide(at, upright ? -side * DASH_SPEED * DT : 0, upright ? 0 : -side * DASH_SPEED * DT);
        assert.ok(Math.abs((upright ? at.x : at.z) - before) < 0.01);
        checked++;
      }
    }
  }
  assert.ok(checked > 50);
  const apart = 0.3 + PLAYER_RADIUS * 2;
  assert.ok(DASH_REACH < apart && GHOST_REACH < apart);
  assert.ok(blocks.length > walls.length);
});

test('each round has new treasure, further from the doors as the rounds go on, and fair to every door', () => {
  for (let players = 2; players <= 8; players++) {
    const doorsUsed = doorsFor(players);
    const walks = [1, 3, 5].map((round) => {
      let total = 0;
      for (let i = 0; i < 10; i++) {
        const pieces = placeTreasure(players, round, 5, Math.random);
        assert.equal(pieces.length, 6 + 4 * players);
        assert.equal(pieces.filter((p) => p.worth === 3).length, 1 + players);
        assert.equal(new Set(pieces.map((p) => `${p.x} ${p.z}`)).size, pieces.length);
        assert.ok(unfairness(pieces, doorsUsed) < 0.35, `${players} players, round ${round}`);
        total += pieces.reduce((sum, p) => sum + walkToNearest(p, doorsUsed), 0) / pieces.length;
      }
      return total / 10;
    });
    assert.ok(walks[0]! < walks[1]! && walks[1]! < walks[2]!, `${players} players: ${walks}`);
  }
});
