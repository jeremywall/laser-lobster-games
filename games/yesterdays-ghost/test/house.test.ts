import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  ALL_SHUT, awayFrom, blocks, bookcases, doors, doorsFor, doorways, gates, inside, isClear, rooms, slide, treasureSpots, VAULT, vaultWalls, walkFrom, walksFrom, walls,
} from '../src/house.ts';
import { canReach, crownSpots, plates, things } from '../src/things.ts';
import { DASH_REACH, DASH_SPEED, GHOST_REACH, PICK_REACH, PIECE_FROM_DOOR, PLATE_REACH, PLAYER_RADIUS, ROUND_SECONDS, TRAP_EDGE, WALK_SPEED } from '../src/tuning.ts';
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
        slide(at, upright ? -side * DASH_SPEED * DT : 0, upright ? 0 : -side * DASH_SPEED * DT, ALL_SHUT);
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
        assert.equal(pieces.length, 5 + 5 * players);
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

// --- The vault, traps and passages ---

const flipped = ({ x, z }: { x: number; z: number }) => ({ x: -x, z: -z });

test('there are two of everything, on opposite sides of the house', () => {
  assert.ok(Math.hypot(plates[0]!.x + plates[1]!.x, plates[0]!.z + plates[1]!.z) < 1e-9);
  for (const thing of things) {
    const other = things.find((t) => t.kind === thing.kind && t !== thing)!;
    const { x, z } = flipped(thing);
    assert.ok(Math.hypot(other.x - x, other.z - z) < 1e-9, thing.kind);
  }
});

test('every plate, handle and trapdoor can be got to, and everyone who pops out of a trapdoor can walk home', () => {
  for (let d = 0; d < doors.length; d++) {
    for (const plate of plates) assert.ok(Number.isFinite(walkFrom(d, plate)));
    for (const thing of things) {
      // Each side of a bookcase is a way to use it.
      const spots = [-1.2, -0.9, -0.6, 0, 0.6, 0.9, 1.2].flatMap((dx) => [-1.2, -0.9, -0.6, 0, 0.6, 0.9, 1.2].map((dz) => ({ x: thing.x + dx, z: thing.z + dz })))
        .filter((s) => isClear(s, PLAYER_RADIUS) && canReach(s, thing));
      for (const room of thing.rooms) {
        const { x0, x1, z0, z1 } = rooms.find((r) => r.id === room)!;
        assert.ok(spots.some((s) => inside(s, { x0, x1, z0, z1 }) && Number.isFinite(walkFrom(d, s))), `${thing.kind} from the ${room}`);
      }
      if (thing.kind !== 'trapdoor') continue;
      assert.ok(isClear(thing.out, 0.6) && Number.isFinite(walkFrom(d, thing.out)));
      // You can pull the lever without falling in.
      assert.ok(awayFrom(thing, thing.hole) > 1);
    }
  }
  assert.ok(TRAP_EDGE < 1.3);
});

test('the plates are too far apart to run from one to the other', () => {
  const walk = walksFrom(plates[0]!).to(plates[1]!);
  assert.ok(walk > PLATE_REACH * 2 + WALK_SPEED * 1.5, `${walk} m`);
  assert.ok(walk < WALK_SPEED * ROUND_SECONDS);
});

test('nobody can get into the vault or a secret passage while it’s shut, even at a dash, or reach treasure through its walls', () => {
  const far = DASH_SPEED * DT;
  for (const x of [-1.4, -0.7, 0, 0.7, 1.4]) {
    for (const side of [-1, 1]) {
      const at = { x, z: side * (VAULT.z1 + PLAYER_RADIUS) };
      for (let i = 0; i < 4; i++) slide(at, 0, -side * far, ALL_SHUT);
      assert.ok(Math.abs(at.z) > VAULT.z1 + PLAYER_RADIUS - 0.01);
    }
  }
  for (const b of bookcases) {
    const at = { x: (b.x0 + b.x1) / 2, z: b.z1 + PLAYER_RADIUS };
    for (let i = 0; i < 4; i++) slide(at, 0, -far, ALL_SHUT);
    assert.ok(at.z > b.z1 + PLAYER_RADIUS - 0.01);
    for (let i = 0; i < 4; i++) slide(at, 0, -far, { vault: false, passages: [true, true] });
    assert.ok(at.z < b.z0, 'and it’s a way through when open');
  }
  for (let count = 1; count <= 5; count++) {
    const crowns = crownSpots(count);
    assert.equal(crowns.length, count);
    for (const crown of crowns) {
      assert.ok(inside(crown, VAULT) && [...vaultWalls, ...gates].every((b) => awayFrom(crown, b) > 0.2));
      const nearest = Math.min(crown.x - VAULT.x0, VAULT.x1 - crown.x, crown.z - VAULT.z0, VAULT.z1 - crown.z) + PLAYER_RADIUS;
      assert.ok(nearest > PICK_REACH, `${count} crowns: ${nearest}`);
    }
  }
  assert.equal(walkFrom(0, { x: 0, z: 0 }), Infinity);
  assert.ok(Number.isFinite(walksFrom(doors[0]!, { vault: true, passages: [false, false] }).to({ x: 0, z: 0 })));
});
