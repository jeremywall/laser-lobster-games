import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ALL_SHUT, awayFrom, doorsFor, inside } from '../src/house.ts';
import type { Block, Spot } from '../src/house.ts';
import { BIG, MANSION_IDS, mansions, pickMansion, SMALL } from '../src/mansions.ts';
import { Match } from '../src/match.ts';
import { canReach, crownSpots } from '../src/things.ts';
import type { ThingKind } from '../src/things.ts';
import {
  CHANDELIER_REACH, CROWD, DASH_REACH, DASH_SPEED, GHOST_REACH, PICK_REACH, PLATE_REACH, PLAYER_RADIUS, ROUND_SECONDS, TRAP_EDGE, WALK_SPEED,
} from '../src/tuning.ts';
import { DT } from '../src/shared.ts';
import { placeTreasure, treasureSpots, unfairness, walkToNearest } from '../src/treasure.ts';

/** Every mansion: that it's fair, that everywhere can be reached, and that what's shut stays shut. */

const middle = (b: Block): Spot => ({ x: (b.x0 + b.x1) / 2, z: (b.z0 + b.z1) / 2 });
const near = (a: Spot, b: Spot) => Math.hypot(a.x - b.x, a.z - b.z) < 1e-6;
const flipped = ({ x, z }: Spot): Spot => ({ x: -x, z: -z });

test('small games get a small mansion and big ones a big one, picked at random and kept all game', () => {
  assert.ok(SMALL.length >= 2 && BIG.length >= 2);
  for (let players = 2; players <= 8; players++) {
    const seen = new Set(Array.from({ length: 20 }, (_, i) => pickMansion(players, () => i / 20).id));
    assert.deepEqual([...seen].sort(), [...(players > CROWD ? BIG : SMALL)].sort());
  }
  for (const id of BIG) for (const small of SMALL) assert.ok(mansions[id].half.x > mansions[small].half.x && mansions[id].half.z > mansions[small].half.z);
  const match = new Match(['a', 'b', 'c', 'd', 'e'], { rounds: 3 });
  const { id } = match.mansion;
  assert.ok(BIG.includes(id));
  const rounds = new Set<number>();
  while (!match.finished) {
    match.tick();
    rounds.add(match.round);
    assert.equal(match.view().mansion, id);
  }
  assert.equal(rounds.size, 3);
});

for (const id of MANSION_IDS) {
  const mansion = mansions[id];
  const { blocks, bookcases, doors, doorways, gates, plates, rooms, things, vault, vaultWalls, walls } = mansion;
  const name = (what: string) => `${mansion.name}: ${what}`;
  /** What a door's owner needs: up to CROWD players in a small one, and up to 8 in a big one. */
  const crowds = BIG.includes(id) ? [5, 6, 7, 8] : [2, 3, 4];

  test(name('every front door can reach every doorway, treasure spot, plate and the vault'), () => {
    const spots = treasureSpots(mansion);
    assert.ok(spots.length > 100, `${spots.length}`);
    for (const spot of [...doors, ...doorways, ...spots]) assert.ok(mansion.isClear(spot, 0.6), `${JSON.stringify(spot)} isn't clear`);
    for (const plate of plates) assert.ok(mansion.isClear(plate, PLATE_REACH));
    const most = (WALK_SPEED * ROUND_SECONDS) / 3;
    doors.forEach((door, d) => {
      for (const spot of [...doors, ...doorways, ...spots, ...plates]) assert.ok(mansion.walkFrom(d, spot) < most, `door ${d} to ${JSON.stringify(spot)}`);
      // The vault: shut out until it's open, and then every crown can be got to.
      const open = mansion.walksFrom(door, { ...ALL_SHUT, vault: true });
      for (const crown of crownSpots(mansion, 5)) {
        assert.equal(mansion.walkFrom(d, crown), Infinity);
        assert.ok(open.to(crown) < most);
      }
    });
  });

  test(name('there’s a door for each of up to 8 players, and every room has a way round'), () => {
    assert.equal(doors.length, 8);
    for (let n = 2; n <= 8; n++) assert.equal(new Set(doorsFor(n)).size, n);
    for (const room of rooms) {
      const ways = doorways.filter((d) => inside(d, room));
      assert.ok(ways.length >= 2, `${room.id} is a dead end`);
    }
    // The rooms fill the house, without overlapping.
    const area = rooms.reduce((sum, r) => sum + (r.x1 - r.x0) * (r.z1 - r.z0), 0);
    assert.ok(Math.abs(area - mansion.half.x * mansion.half.z * 4) < 1e-6, `${area}`);
    assert.equal(new Set(rooms.map((r) => r.id)).size, rooms.length);
  });

  test(name('turned halfway round, it’s the same, so opposite doors are equally good'), () => {
    doors.forEach((d, i) => assert.ok(near(doors[(i + 4) % 8]!, flipped(d))));
    for (const list of [walls, vaultWalls, gates, bookcases]) {
      for (const b of list) assert.ok(list.some((o) => near({ x: o.x0, z: o.z0 }, { x: -b.x1, z: -b.z1 }) && near({ x: o.x1, z: o.z1 }, { x: -b.x0, z: -b.z0 })));
    }
    assert.ok(near(plates[0]!, flipped(plates[1]!)));
    const count: Partial<Record<ThingKind, number>> = {};
    for (const thing of things) {
      count[thing.kind] = (count[thing.kind] ?? 0) + 1;
      assert.ok(things.some((t) => t !== thing && t.kind === thing.kind && near(t, flipped(thing))), thing.kind);
    }
    assert.deepEqual(Object.keys(count).sort(), ['chandelier', 'lights', 'passage', 'trapdoor']);
    for (let d = 0; d < 4; d++) {
      const nearest = (door: number) => Math.min(...plates.map((p) => mansion.walkFrom(door, p)));
      assert.ok(Math.abs(nearest(d) - nearest(d + 4)) < 1.5);
    }
  });

  test(name('walls stop you even at a dash, and nobody can be hit through one'), () => {
    let checked = 0;
    for (const wall of walls) {
      const upright = wall.z1 - wall.z0 > wall.x1 - wall.x0;
      for (const side of [-1, 1]) {
        for (const part of [0.1, 0.3, 0.5, 0.7, 0.9]) {
          const at = upright
            ? { x: (side < 0 ? wall.x0 : wall.x1) + side * PLAYER_RADIUS, z: wall.z0 + (wall.z1 - wall.z0) * part }
            : { x: wall.x0 + (wall.x1 - wall.x0) * part, z: (side < 0 ? wall.z0 : wall.z1) + side * PLAYER_RADIUS };
          // Not where another wall or some furniture is in the way.
          if (!mansion.isClear(at, PLAYER_RADIUS - 0.01)) continue;
          const before = upright ? at.x : at.z;
          mansion.slide(at, upright ? -side * DASH_SPEED * DT : 0, upright ? 0 : -side * DASH_SPEED * DT, ALL_SHUT);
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

  test(name('each round has new treasure, further from the doors as the rounds go on, and fair to every door'), () => {
    for (const players of crowds) {
      const doorsUsed = doorsFor(players);
      const walks = [1, 3, 5].map((round) => {
        let total = 0;
        for (let i = 0; i < 10; i++) {
          const pieces = placeTreasure(mansion, players, round, 5, Math.random);
          assert.equal(pieces.length, 5 + 5 * players);
          assert.equal(pieces.filter((p) => p.worth === 3).length, 1 + players);
          assert.equal(new Set(pieces.map((p) => `${p.x} ${p.z}`)).size, pieces.length);
          assert.ok(unfairness(mansion, pieces, doorsUsed) < 0.4, `${players} players, round ${round}`);
          total += pieces.reduce((sum, p) => sum + walkToNearest(mansion, p, doorsUsed), 0) / pieces.length;
        }
        return total / 10;
      });
      assert.ok(walks[0]! < walks[1]! && walks[1]! < walks[2]!, `${players} players: ${walks}`);
    }
  });

  test(name('every handle and trapdoor can be got to, and everyone who pops out of a trapdoor can walk home'), () => {
    for (const thing of things) {
      // Each side of a bookcase is a way to use it.
      const spots = [-1.2, -0.9, -0.6, 0, 0.6, 0.9, 1.2].flatMap((dx) => [-1.2, -0.9, -0.6, 0, 0.6, 0.9, 1.2].map((dz) => ({ x: thing.x + dx, z: thing.z + dz })))
        .filter((s) => mansion.isClear(s, PLAYER_RADIUS) && canReach(mansion, s, thing));
      for (let d = 0; d < doors.length; d++) {
        for (const room of thing.rooms) {
          assert.ok(spots.some((s) => inside(s, mansion.room(room)) && Number.isFinite(mansion.walkFrom(d, s))), `${thing.kind} from the ${room}`);
        }
        if (thing.kind === 'trapdoor') assert.ok(Number.isFinite(mansion.walkFrom(d, thing.out)));
      }
      if (thing.kind === 'trapdoor') {
        assert.ok(mansion.isClear(thing.out, 0.6));
        // It takes you somewhere else, and you can pull the lever without falling in.
        assert.ok(mansion.roomAt(thing.out) !== mansion.roomAt(middle(thing.hole)));
        assert.ok(awayFrom(thing, thing.hole) > 1);
        assert.ok(blocks.every((b) => awayFrom(middle(thing.hole), b) >= 0.75), 'the hole is all floor');
        assert.ok(TRAP_EDGE < 1.3);
      } else if (thing.kind === 'chandelier') {
        assert.ok(Math.hypot(thing.x - thing.at.x, thing.z - thing.at.z) > CHANDELIER_REACH, 'whoever pulls the rope is out from under it');
        assert.equal(mansion.roomAt(thing), mansion.roomAt(thing.at));
        for (const door of doors) assert.ok(Math.hypot(door.x - thing.at.x, door.z - thing.at.z) > CHANDELIER_REACH, 'and so is everyone at their door');
      } else if (thing.kind === 'passage') {
        assert.ok(near(thing, middle(bookcases[thing.passage]!)));
      }
    }
  });

  test(name('the plates are too far apart to run from one to the other'), () => {
    const walk = mansion.walksFrom(plates[0]!).to(plates[1]!);
    assert.ok(walk > PLATE_REACH * 2 + WALK_SPEED * 1.5, `${walk} m`);
    assert.ok(walk < WALK_SPEED * ROUND_SECONDS);
    // The line on the floor runs from each plate to the vault, and never under a wall or furniture.
    for (const { x, z, line } of plates) {
      assert.ok(near(line[0]!, { x, z }));
      assert.ok(awayFrom(line.at(-1)!, vault) < 0.05);
      for (let i = 1; i < line.length; i++) {
        const [a, b] = [line[i - 1]!, line[i]!];
        assert.ok(a.x === b.x || a.z === b.z);
        for (let t = 0; t < 1; t += 0.02) {
          const at = { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t };
          assert.ok([...walls, ...mansion.furniture].every((w) => awayFrom(at, w) > 0), JSON.stringify(at));
        }
      }
    }
  });

  test(name('nobody can get into the vault or a secret passage while it’s shut, even at a dash, or reach treasure through its walls'), () => {
    const far = DASH_SPEED * DT;
    /** Dashes at the middle of a box four times, from one side of it. */
    const dashAt = (b: Block, way: Spot, openings = ALL_SHUT, along = 0) => {
      const { x, z } = middle(b);
      const at = {
        x: way.x ? (way.x > 0 ? b.x0 - PLAYER_RADIUS : b.x1 + PLAYER_RADIUS) : x + along,
        z: way.z ? (way.z > 0 ? b.z0 - PLAYER_RADIUS : b.z1 + PLAYER_RADIUS) : z + along,
      };
      for (let i = 0; i < 4; i++) mansion.slide(at, way.x * far, way.z * far, openings);
      return at;
    };
    for (const along of [-1.4, -0.7, 0, 0.7, 1.4]) {
      for (const side of [-1, 1]) {
        const way = mansion.vaultTurned ? { x: side, z: 0 } : { x: 0, z: side };
        assert.ok(awayFrom(dashAt(vault, way, ALL_SHUT, along), vault) > PLAYER_RADIUS - 0.01);
      }
    }
    bookcases.forEach((b, i) => {
      const { upright } = mansion.passages[i]!;
      const way = upright ? { x: 1, z: 0 } : { x: 0, z: 1 };
      assert.ok(awayFrom(dashAt(b, way), b) > PLAYER_RADIUS - 0.01);
      const through = dashAt(b, way, { vault: false, passages: bookcases.map(() => true) });
      assert.ok(upright ? through.x > b.x1 : through.z > b.z1, 'and it’s a way through when open');
      const [p, q] = [-1, 1].map((side) => mansion.roomAt({ x: middle(b).x + way.x * side, z: middle(b).z + way.z * side }));
      const thing = things.find((t) => t.kind === 'passage' && t.passage === i)!;
      assert.deepEqual([p, q].sort(), [...thing.rooms].sort());
    });
    for (let count = 1; count <= 5; count++) {
      const crowns = crownSpots(mansion, count);
      assert.equal(crowns.length, count);
      for (const crown of crowns) {
        assert.ok(inside(crown, vault) && [...vaultWalls, ...gates].every((b) => awayFrom(crown, b) > 0.2));
        const nearest = Math.min(crown.x - vault.x0, vault.x1 - crown.x, crown.z - vault.z0, vault.z1 - crown.z) + PLAYER_RADIUS;
        assert.ok(nearest > PICK_REACH, `${count} crowns: ${nearest}`);
      }
    }
  });
}
