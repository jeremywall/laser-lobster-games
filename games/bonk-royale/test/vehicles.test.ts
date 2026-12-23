import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { GameContext } from '@lobster/game-sdk';
import { buildArena, groundAt, HALF, isFree, isInside, MAP_KINDS, pushOut, SHORE, VEHICLES_ON } from '../src/arena.ts';
import type { Arena, Box, MapKind } from '../src/arena.ts';
import { AWARD_LOOKS, newTally, pickAwards } from '../src/awards.ts';
import { ARROW_OVER, arrowAt, paintOf, piecesOf, Rig, WHEELS, wheelPieces } from '../src/bodywork.ts';
import { Bot } from '../src/bot.ts';
import { cuesFor, ENGINE_EARSHOT, engineAt, HONK_EARSHOT, honkAt } from '../src/cues.ts';
import { Match } from '../src/match.ts';
import { HEIGHT, RADIUS } from '../src/physics.ts';
import { RUMBLE_CRASH, RUMBLE_RAM, rumbleFor } from '../src/rumble.ts';
import { DriveSelf } from '../src/self.ts';
import { game } from '../src/server.ts';
import { MAX_HP, SPECS, TICK_MS, WEAPONS } from '../src/shared.ts';
import type { State } from '../src/shared.ts';
import { TSUNAMI_LASTS } from '../src/tsunami.ts';
import { USE_KINDS, usePrompt } from '../src/use.ts';
import {
  driveFrom, ENTER_REACH, fits, forwardOf, newVehicle, RAM_DAMAGE, ramDamage, RUN_OVER, SEATED, seatIn, sideOf, SKID_SPEED, STUCK_SECONDS, stepDrive, TIP_SECONDS,
  touching, VEHICLE_KINDS, VEHICLES, vehiclesIn, vehiclesTouch,
} from '../src/vehicles.ts';
import type { Drive, Vehicle, VehicleKind } from '../src/vehicles.ts';
import { giveGuns } from './guns.ts';

const DT = TICK_MS / 1000;

function seeded(seed: number) {
  return () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };
}
const near = (a: number, b: number, slack: number, what = '') => assert.ok(Math.abs(a - b) <= slack, `${what} ${a} is not within ${slack} of ${b}`);
const box = (x0: number, x1: number, z0: number, z1: number, h: number): Box => ({ x0, x1, z0, z1, h, look: 'building', tint: 0 });

interface Options { ids?: string[]; kind?: VehicleKind; map?: MapKind; teams?: 'none' | 'pairs' }
/** A fight on an empty field with no surprises: a in a vehicle at (0, 0) facing +z, b 40 in front, and c out of the way. */
function fight({ ids = ['a', 'b', 'c'], kind = 'kart', map = 'city', teams = 'none' }: Options = {}) {
  const match = new Match(ids, seeded(1), {}, 'limited', teams);
  match.useMap(map, 7);
  for (const at of ['ufoAt', 'squatchAt', 'pigeonAt', 'pirateAt', 'gnomeAt', 'tsunamiAt', 'krakenAt', 'chickenAt', 'zooAt', 'nightAt', 'mushroomAt', 'discoAt', 'lowGravityAt'] as const) {
    match[at] = Infinity;
  }
  Object.assign(match.arena!, { boxes: [], trees: [], hills: [], pickups: [], pads: [], loot: [], vehicles: [{ kind, x: 0, y: 0, z: 0, yaw: 0 }] });
  match.vehicles = [newVehicle(0, match.arena!.vehicles[0]!)];
  match.pickupBackAt = [];
  while (match.phase !== 'play') match.tick();
  match.players.forEach((p, i) => put(match, p.id, i === 1 ? 0 : i * 60, i === 1 ? 40 : i * 60));
  put(match, 'a', 1.8, 0);
  return match;
}
const who = (match: Match, id: string) => match.players.find((p) => p.id === id)!;
function put(match: Match, id: string, x: number, z: number, y = 0) {
  Object.assign(who(match, id), { x, z, y, vy: 0, gliding: false, dropping: false, past: [], lows: [], forms: [], shove: [0, 0] });
}
/** Holds this for some time: Use, and [right, gas]. */
function hold(match: Match, id: string, seconds: number, { use = false, drive = [0, 0] as [number, number], move = [0, 0] as [number, number], fire = false, each = () => {} } = {}) {
  for (let i = 0; i < Math.round(seconds / DT); i++) {
    match.input(id, move, [0, 0], fire, 0, match.madeAt, false, 0, false, false, use, drive);
    match.tick();
    each();
  }
}
/** Gets in, and lets go of Use. */
function getIn(match: Match, id = 'a') {
  hold(match, id, 0.4, { use: true });
  hold(match, id, DT);
  assert.ok(who(match, id).driving >= 0, `${id} is driving`);
  return match.vehicles.find((v) => v.driver === id)!;
}
/** Sends it off at this speed. */
const roll = (v: Vehicle, speed: number) => Object.assign(v, { vx: Math.sin(v.yaw) * speed, vz: Math.cos(v.yaw) * speed, asleep: false });

/** Runs `stepDrive` for some time on its own. */
function drive(arena: Arena, kind: VehicleKind, d: Drive, seconds: number, steer: number, gas: number, dt = DT, each: (crash: number) => void = () => {}) {
  for (let i = 0; i < Math.round(seconds / dt); i++) each(stepDrive(arena, d, kind, steer, gas, dt).crash);
  return d;
}
const still = (x = 0, z = 0, yaw = 0, y = 0): Drive => ({ x, y, z, yaw, vx: 0, vy: 0, vz: 0 });
function field(kind: MapKind = 'city', boxes: Box[] = []): Arena {
  return { ...buildArena(kind, 7), boxes, trees: [], hills: [], pads: [], loot: [], pickups: [] };
}

test('every map has 16 vehicles in the open, spread out, facing somewhere they can drive, and the same ones from the same seed', () => {
  for (const map of MAP_KINDS) {
    for (const seed of [1, 5, 99]) {
      const arena = buildArena(map, seed);
      const { vehicles } = arena;
      assert.equal(vehicles.length, 16, `${map} ${seed}`);
      assert.deepEqual(buildArena(map, seed).vehicles, vehicles);
      for (const kind of VEHICLE_KINDS) assert.equal(vehicles.filter((v) => v.kind === kind).length, VEHICLES_ON[map][kind], `${map} ${kind}`);
      for (const v of vehicles) {
        assert.ok(isInside(arena, v.x, v.z, 5) && isFree(arena, v.x, v.z, 2), map);
        near(v.y, groundAt(arena, v.x, v.z), 1e-9);
        for (const o of [...vehicles.filter((l) => l !== v), ...arena.pickups, ...arena.pads, ...arena.loot]) assert.ok(Math.hypot(o.x - v.x, o.z - v.z) > 3.4, `${map}: too close to something`);
        // Straight ahead with the gas down, it gets away without a scratch.
        const d = still(v.x, v.z, v.yaw, v.y);
        drive({ ...arena, pads: [] }, v.kind, d, 1.2, 0, 1, DT, (crash) => assert.ok(crash < 9, `${map} ${seed}: crashed at ${crash}`));
        assert.ok(Math.hypot(d.x - v.x, d.z - v.z) > 4, `${map} ${seed} ${v.kind} got nowhere`);
        // Cars are out on the road.
        if (v.kind === 'car') assert.ok(arena.strips.some((s) => s.look === 'road' && v.x > s.x0 && v.x < s.x1 && v.z > s.z0 && v.z < s.z1));
      }
    }
    assert.notDeepEqual(buildArena(map, 1).vehicles, buildArena(map, 2).vehicles);
  }
  assert.equal(VEHICLES_ON.forest.car + VEHICLES_ON.island.car, 0, 'regular cars are only in the City and the Suburbs');
});

test('the go-kart is the quickest, the golf cart the slowest and bounciest, and the car the sturdiest', () => {
  const { kart, cart, car } = VEHICLES;
  assert.ok(kart.top > car.top && car.top > cart.top && kart.gas > car.gas && kart.gas > cart.gas);
  assert.ok(cart.bounce > kart.bounce && cart.bounce > car.bounce && cart.hop > kart.hop && cart.hop > car.hop);
  assert.ok(car.hp > cart.hp && cart.hp > kart.hp);
  assert.deepEqual([kart.seats.length, cart.seats.length, car.seats.length], [1, 2, 2]);
  // Every one outruns someone sprinting (13.5).
  assert.ok(cart.top > 13.5);
});

test('gas goes, brake stops and then reverses, and left and right steer', () => {
  const arena = field();
  for (const kind of VEHICLE_KINDS) {
    const spec = VEHICLES[kind];
    const d = drive(arena, kind, still(), 5, 0, 1);
    near(forwardOf(d), spec.top, 0.01, kind);
    assert.ok(d.z > spec.top * 2 && Math.abs(d.x) < 1e-6);
    const at = d.z;
    drive(arena, kind, d, 1, 0, -1);
    assert.ok(forwardOf(d) <= 0.5 && d.z - at < 12, 'stops short');
    drive(arena, kind, d, 2, 0, -1);
    near(forwardOf(d), -spec.reverse, 0.01, kind);
    // Right is -x when facing +z, and backing up steers the other way.
    const right = drive(arena, kind, still(), 1, 1, 1);
    assert.ok(right.x < -0.5 && right.yaw < 0, `${kind} turned right`);
    const left = drive(arena, kind, still(), 1, -1, 1);
    near(left.x, -right.x, 1e-6);
    assert.ok(drive(arena, kind, still(), 1, 1, -1).yaw > 0);
    // Standing still, the wheel turns nothing.
    assert.equal(drive(arena, kind, still(), 1, 1, 0).yaw, 0);
    // Letting go, it rolls to a stop.
    near(Math.hypot(...(({ vx, vz }) => [vx, vz] as const)(drive(arena, kind, drive(arena, kind, still(), 2, 0, 1), 5, 0, 0))), 0, 0.01);
  }
  // A sharp turn at speed skids.
  const d = drive(arena, 'kart', still(), 4, 0, 1);
  drive(arena, 'kart', d, 0.6, 1, 1);
  assert.ok(Math.abs(sideOf(d)) > SKID_SPEED);
});

test('steps of any length drive about the same, so a browser agrees with the server', () => {
  const arena = field();
  for (const kind of VEHICLE_KINDS) {
    const [a, b] = [still(), still()];
    for (const [steer, gas, seconds] of [[0, 1, 1], [0.7, 1, 1], [-1, 0.5, 1], [0, -1, 1]] as const) {
      drive(arena, kind, a, seconds, steer, gas);
      drive(arena, kind, b, seconds, steer, gas, DT / 3);
    }
    near(a.x, b.x, 1.2, kind);
    near(a.z, b.z, 1.2, kind);
  }
});

test('the stick, the keys, the triggers and a thumb all drive', () => {
  assert.deepEqual(driveFrom([0, 1]), [0, 1]);
  assert.deepEqual(driveFrom([0, -1]), [0, -1]);
  // Two keys at once.
  const corner = driveFrom([Math.SQRT1_2, Math.SQRT1_2]);
  near(corner[0], 1, 0.01);
  assert.equal(corner[1], 1);
  // A thumb held out to one side, not quite level, coasts round rather than braking.
  assert.deepEqual(driveFrom([0.98, -0.15]), [1, 0]);
  // R2 and L2 win over the stick.
  assert.deepEqual(driveFrom([0, 0], true, false), [0, 1]);
  assert.deepEqual(driveFrom([0, 1], false, true), [0, -1]);
  assert.deepEqual(driveFrom([0.4, 0], true, true)[1], 0);
});

test('walls and trees stop it, it slides along one it meets at an angle, and never ends up inside', () => {
  const arena = field('city', [box(-30, 30, 20, 24, 8)]);
  for (const kind of VEHICLE_KINDS) {
    let hardest = 0;
    const d = still();
    drive(arena, kind, d, 3, 0, 1, DT, (crash) => {
      hardest = Math.max(hardest, crash);
      assert.ok(d.z + VEHICLES[kind].along[0]! + VEHICLES[kind].radius < 20.05, `${kind} is in the wall`);
    });
    assert.ok(hardest > 12, `${kind} hit it at ${hardest}`);
    // At a glancing angle it's turned along the wall, and keeps going.
    const slant = drive(arena, kind, still(-25, 14, 0.9), 2.5, 0, 1);
    assert.ok(slant.x > -14 && Math.abs(slant.yaw) > 1.1, `${kind} got to ${slant.x}, facing ${slant.yaw}`);
  }
  const wood = { ...field('forest'), trees: [{ x: 0, z: 15, y: 0, size: 1, kind: 'round' as const }] };
  const d = still();
  drive(wood, 'car', d, 3, 0, 1, DT, () => assert.ok(Math.hypot(d.x, d.z + 1.25 - 15) > 1.4 || d.z > 15, 'in the tree'));
});

test('it stops at the water\'s edge and the edge of the map, without a crash', () => {
  for (const [map, edge] of [['island', SHORE], ['city', HALF]] as const) {
    let worst = 0;
    const d = drive(field(map), 'car', still(0, 160), 6, 0, 1, DT, (crash) => { worst = Math.max(worst, crash); });
    assert.ok(d.z < edge && d.z > edge - 5, `${map}: ${d.z}`);
    assert.equal(worst, 0);
    assert.ok(Math.hypot(d.vx, d.vz) < 1);
  }
});

test('it climbs hills and stays on the ground over them', () => {
  const hills = [{ x: 0, z: 50, r: 40, h: 7 }];
  const arena = { ...field('island'), hills, peak: 7.5 };
  for (const kind of VEHICLE_KINDS) {
    const d = still();
    let top = 0;
    for (let i = 0; i < 9 / DT; i++) {
      stepDrive(arena, d, kind, 0, 1, DT);
      top = Math.max(top, d.y);
      assert.ok(d.y >= groundAt(arena, d.x, d.z) - 0.01, 'under the ground');
      assert.ok(d.y < groundAt(arena, d.x, d.z) + 1.5, 'way up in the air');
    }
    assert.ok(top > 6.5 && d.z > 85, `${kind} got to ${d.z}, ${top} up`);
  }
});

test('a bounce pad throws one up and on, and it lands on its wheels without a scratch', () => {
  const match = fight();
  match.arena!.pads = [{ x: 0, z: 15 }];
  const v = getIn(match);
  let top = 0;
  hold(match, 'a', 4, { drive: [0, 1], each: () => { top = Math.max(top, v.y); } });
  assert.ok(top > 6 && top < 14, `${top} up`);
  assert.equal(v.y, 0);
  assert.equal(v.hp, VEHICLES.kart.hp);
  assert.equal(who(match, 'a').hp, MAX_HP);
  assert.ok(who(match, 'a').tally.pads >= 1);
  // Even one hardly moving comes down clear of it.
  const slow = still(0, 15);
  const step = stepDrive({ ...field(), pads: [{ x: 0, z: 15 }] }, slow, 'cart', 0, 0, DT);
  assert.equal(step.pad, 0);
  drive({ ...field(), pads: [{ x: 0, z: 15 }] }, 'cart', slow, 5, 0, 0);
  assert.equal(slow.y, 0);
  assert.ok(Math.hypot(slow.x, slow.z - 15) > 3);
});

test('holding Use beside one gets you in, and again gets you out beside it', () => {
  const match = fight();
  const a = who(match, 'a');
  hold(match, 'a', 0.1, { use: true });
  const [kind, id] = match.view('a').players[0]!.using!;
  assert.deepEqual([USE_KINDS[kind], id], ['drive', 0]);
  hold(match, 'a', 0.3, { use: true });
  assert.equal(a.driving, 0);
  assert.equal(match.vehicles[0]!.driver, 'a');
  // Still holding it doesn't get you straight back out.
  hold(match, 'a', 2, { use: true });
  assert.equal(a.driving, 0);
  hold(match, 'a', DT);
  hold(match, 'a', 0.4, { use: true });
  assert.equal(a.driving, -1);
  assert.equal(match.vehicles[0]!.driver, '');
  assert.ok(!touching(a, RADIUS, HEIGHT, match.vehicles[0]!, 'kart'), 'beside it, not in it');
  // Too far away does nothing, and neither does one someone else is in.
  put(match, 'b', ENTER_REACH + 0.5, 0);
  hold(match, 'b', 1, { use: true });
  assert.equal(who(match, 'b').driving, -1);
  hold(match, 'a', 0.1);
  getIn(match);
  put(match, 'b', -1.9, 0);
  hold(match, 'b', 1, { use: true });
  assert.equal(who(match, 'b').driving, -1);
  assert.match(usePrompt('drive', 'keys').text, /Hold G/);
  assert.match(usePrompt('leave', 'pad').text, /Hold □/);
  assert.match(usePrompt('drive', 'touch').text, /button/);
});

test('you never get out inside something solid', () => {
  // Squeezed into an alley with walls right up against both sides, and then with a wall behind too.
  for (const walls of [[box(-6, -1.1, -20, 20, 9), box(1.1, 6, -20, 20, 9)], [box(-6, -1.1, -20, 20, 9), box(1.1, 6, -20, 20, 9), box(-6, 6, -6, -2.3, 9)]]) {
    for (const kind of VEHICLE_KINDS) {
      const match = fight({ kind });
      getIn(match);
      match.arena!.boxes = walls;
      hold(match, 'a', 0.4, { use: true });
      const a = who(match, 'a');
      assert.equal(a.driving, -1);
      const at = { x: a.x, y: a.y, z: a.z };
      assert.equal(pushOut(match.arena!, at, RADIUS * 0.98), false, `${kind} at ${a.x}, ${a.z}`);
      assert.ok(Math.abs(a.x) < 1.1, 'still in the alley');
    }
  }
});

test('a driver goes where it goes, sits in its seat, and can\'t shoot, dance, hide or pick things up', () => {
  const match = fight();
  const a = who(match, 'a');
  giveGuns([a]);
  a.disguise = 'crate';
  const v = getIn(match);
  match.drops.push({ id: 99, kind: 'armor', x: 0, y: 0, z: 10, vx: 0, vy: 0, vz: 0, until: Infinity });
  match.dance('a', 1);
  match.hide('a');
  hold(match, 'a', 1.5, { drive: [0, 1], fire: true });
  assert.ok(v.z > 8, `at ${v.z}`);
  const seat = seatIn(v, 'kart');
  assert.deepEqual([a.x, a.y, a.z, a.yaw], [seat.x, seat.y, seat.z, v.yaw]);
  assert.equal(a.tally.shots, 0);
  assert.equal(match.view('a').players[0]!.firing, false);
  assert.equal(a.dance, 0);
  assert.equal(a.hiding, null);
  assert.equal(a.armor, 0);
  assert.equal(match.drops.length, 1);
  // Letting go of the whole browser lets go of the gas.
  for (let i = 0; i < 6 / DT; i++) match.tick();
  assert.ok(Math.hypot(v.vx, v.vz) < 0.01);
});

test('Jump honks, not too often', () => {
  const match = fight();
  match.jump('a');
  match.tick();
  assert.equal(match.view().honks.length, 0, 'nobody in it');
  put(match, 'a', 1.8, 0);
  const v = getIn(match);
  let honks = 0;
  for (let i = 0; i < 20; i++) {
    match.jump('a');
    match.tick();
    honks += match.view().honks.length;
  }
  assert.ok(honks >= 2 && honks <= 4, `${honks} honks in a second`);
  assert.equal(v.y, 0);
  assert.ok(honkAt(0) > honkAt(40) && honkAt(HONK_EARSHOT) === 0);
});

test('driving into someone launches them, for 10 to 30 health by speed, and a gentle bump only pushes', () => {
  assert.deepEqual([ramDamage(6), ramDamage(19), ramDamage(50)], [RAM_DAMAGE[0], RAM_DAMAGE[1], RAM_DAMAGE[1]]);
  const lost: number[] = [];
  for (const speed of [3, 8, 14, 21]) {
    const match = fight();
    const v = getIn(match);
    put(match, 'b', 0, v.z + 2.4);
    const b = who(match, 'b');
    roll(v, speed);
    let rams = 0;
    let top = 0;
    let boinged = false;
    let before = match.view('a');
    hold(match, 'a', 1.5, { drive: [0, speed / VEHICLES.kart.top], each: () => {
      rams += match.view().rams.length;
      top = Math.max(top, b.y);
      const after = match.view('a');
      if (after.rams.length > 0) {
        boinged = cuesFor(before, after, 'a').includes('rammed') && cuesFor(before, after, 'b').includes('rammed');
        assert.deepEqual(rumbleFor(after, 'a'), RUMBLE_RAM);
      }
      before = after;
    } });
    lost.push(MAX_HP - b.hp);
    assert.ok(!touching(b, RADIUS * 0.8, HEIGHT, v, 'kart'));
    if (speed === 3) {
      assert.deepEqual([rams, b.hp], [0, MAX_HP]);
      assert.ok(b.z > 3, 'pushed along');
    } else {
      assert.ok(rams >= 1 && top > 1 && boinged, `${speed}: ${rams} rams, ${top} up`);
      assert.equal(match.players[0]!.tally.rammed, rams);
    }
  }
  assert.ok(lost[1]! >= 10 && lost[1]! < lost[2]! && lost[2]! < lost[3]! && lost[3]! <= 30.5, lost.join(', '));
});

test('a knockout counts for the driver, even one who has just hopped out, but it never hits whoever that is', () => {
  const match = fight();
  const v = getIn(match);
  put(match, 'b', 0, 6);
  who(match, 'b').hp = 5;
  roll(v, 18);
  const outs: unknown[] = [];
  hold(match, 'a', 0.6, { drive: [0, 1], each: () => outs.push(...match.view().outs) });
  assert.deepEqual(outs, [['a', 'b', RUN_OVER]]);
  assert.equal(who(match, 'a').kills, 1);

  const again = fight();
  const kart = getIn(again);
  put(again, 'b', 0, 9);
  who(again, 'b').hp = 5;
  roll(kart, 20);
  hold(again, 'a', 0.3, { use: true, drive: [0, 1] });
  assert.equal(who(again, 'a').driving, -1);
  hold(again, 'a', 0.6);
  assert.equal(who(again, 'a').kills, 1, 'it rolled on into b');
  assert.equal(who(again, 'a').hp, MAX_HP);
});

test('teammates are pushed aside, never launched or hurt', () => {
  const match = fight({ ids: ['a', 'b', 'c', 'd'], teams: 'pairs' });
  const a = who(match, 'a');
  const mate = match.players.find((p) => p.id !== 'a' && p.team === a.team)!;
  match.players.filter((p) => p !== a && p !== mate).forEach((p, i) => put(match, p.id, 80 + i * 20, 80));
  const v = getIn(match);
  put(match, mate.id, 0, 6);
  roll(v, 18);
  hold(match, 'a', 1, { drive: [0, 1], each: () => assert.equal(match.view().rams.length, 0) });
  assert.equal(mate.hp, MAX_HP);
  // And a teammate's shots go past the one they're in.
  giveGuns([mate], 'sniper');
  Object.assign(v, { x: 0, z: 0, yaw: 0, vx: 0, vz: 0 });
  put(match, mate.id, 0, -10);
  match.input(mate.id, [0, 0], [0, -0.13], true, 0, match.madeAt);
  match.tick();
  assert.equal(v.hp, VEHICLES.kart.hp);
});

test('shots wear it down, and whoever is in it can still be shot over the top of it', () => {
  for (const kind of VEHICLE_KINDS) {
    const match = fight({ kind });
    const v = getIn(match);
    const b = who(match, 'b');
    giveGuns([b], 'sniper');
    put(match, 'b', 0, 15);
    const shoot = (y: number) => {
      const a = who(match, 'a');
      b.nextShot = 0;
      match.input('b', [0, 0], [Math.atan2(a.x - b.x, a.z - b.z), Math.atan2(y - 1.55, Math.hypot(a.x - b.x, a.z - b.z))], true, 0, match.madeAt);
      match.tick();
    };
    hold(match, 'a', 0.5);
    shoot(0.3);
    assert.equal(who(match, 'a').hp, MAX_HP, `${kind}: the bodywork stops it`);
    near(v.hp, Math.max(0, VEHICLES[kind].hp - SPECS.sniper.damage), 0.01, kind);
    assert.ok(match.view().hits.some(([by, on]) => by === 'b' && on === 'vehicle:0'));
    if (kind === 'kart') continue;
    shoot(who(match, 'a').y + 1);
    assert.ok(who(match, 'a').hp < MAX_HP, `${kind}: the driver's hit`);
  }
});

test('rockets and hard crashes wear it down, and gentle ones do not', () => {
  const match = fight({ kind: 'car' });
  const v = getIn(match);
  giveGuns([who(match, 'b')], 'rpg');
  put(match, 'b', 0, 18);
  match.input('b', [0, 0], [Math.PI, -0.06], true, 0, match.madeAt);
  match.tick();
  hold(match, 'a', 0.6);
  assert.ok(v.hp < VEHICLES.car.hp - 50, `${v.hp} left`);

  for (const [speed, hurts] of [[7, false], [18, true]] as const) {
    const wall = fight({ kind: 'car' });
    wall.arena!.boxes = [box(-20, 20, 12, 14, 8)];
    const car = getIn(wall);
    roll(car, speed);
    let crashes = 0;
    let before = wall.view('a');
    hold(wall, 'a', 1.2, { drive: [0, speed / VEHICLES.car.top], each: () => {
      const after = wall.view('a');
      crashes += after.crashes.length;
      if (after.crashes.length > 0) {
        assert.ok(cuesFor(before, after, 'a').includes('crash'));
        assert.deepEqual(rumbleFor(after, 'a'), RUMBLE_CRASH);
      }
      before = after;
    } });
    assert.equal(crashes > 0, hurts, `at ${speed}`);
    assert.equal(car.hp < VEHICLES.car.hp, hurts);
    assert.equal(who(wall, 'a').hp, MAX_HP, 'a crash never hurts the driver');
  }
});

test('at 0 it breaks down in a puff of smoke, and the driver hops out unhurt', () => {
  const match = fight();
  const v = getIn(match);
  roll(v, 15);
  giveGuns([who(match, 'b')], 'smg');
  v.hp = 4;
  put(match, 'b', 0, 12);
  const before = match.view('a');
  match.input('b', [0, 0], [Math.PI, -0.12], true, 0, match.madeAt);
  match.tick();
  const after = match.view('a');
  assert.deepEqual(after.breakdowns.map(([id]) => id), [0]);
  assert.deepEqual(after.broken, [0]);
  assert.equal(vehiclesIn(match.arena!, after).length, 0);
  const a = who(match, 'a');
  assert.deepEqual([a.driving, a.hp, a.alive], [-1, MAX_HP, true]);
  assert.ok(a.vy > 3, 'with a hop');
  assert.ok(cuesFor(before, after, 'a').includes('breakdown'));
  hold(match, 'a', 1);
  assert.equal(a.hp, MAX_HP);
  assert.equal(match.vehicles.length, 0);
});

test('stuck against something with the gas held, it hops somewhere clear', () => {
  const match = fight({ kind: 'car' });
  // Boxed in on every side but too tight to turn.
  match.arena!.boxes = [box(-8, 8, 2.6, 5, 6), box(-8, -1.3, -4, 2.6, 6), box(1.3, 8, -4, 2.6, 6), box(-8, 8, -5, -2.6, 6)];
  const v = match.vehicles[0]!;
  Object.assign(who(match, 'a'), { driving: 0 });
  Object.assign(v, { driver: 'a', asleep: false, touched: true, stuckAt: match.now });
  hold(match, 'a', STUCK_SECONDS - 0.3, { drive: [0.3, 1] });
  assert.ok(Math.hypot(v.x, v.z) < 1.2, 'not yet');
  hold(match, 'a', 0.6, { drive: [0.3, 0] });
  hold(match, 'a', STUCK_SECONDS + 0.4, { drive: [0.3, 1] });
  assert.ok(Math.abs(v.x) > 8 || Math.abs(v.z) > 5, `still at ${v.x}, ${v.z}`);
  assert.ok(fits(match.arena!, v.x, v.y + 0.3, v.z, v.yaw, 'car'));
  assert.equal(who(match, 'a').driving, 0, 'with the driver still in it');
});

test('a blast right beside it tips it over, and it rights itself', () => {
  const match = fight({ kind: 'car' });
  const v = getIn(match);
  giveGuns([who(match, 'b')], 'rpg');
  put(match, 'b', 0, 10);
  match.input('b', [0, 0], [Math.PI, -0.1], true, 0, match.madeAt);
  hold(match, 'a', 0.5, { drive: [0, 1] });
  assert.equal(v.mode, 2);
  assert.equal(match.view().vehicles[0]![9], 2);
  hold(match, 'a', TIP_SECONDS + 0.2);
  assert.equal(v.mode, 0);
  hold(match, 'a', 1, { drive: [0, 1] });
  assert.ok(forwardOf(v) > 5, 'and drives on');
});

test('the tsunami washes them along, driver and all, tips them out at the end, and hurts nobody', () => {
  const match = fight({ map: 'island' });
  const v = getIn(match);
  match.tsunami = { side: 0, since: match.playTime };
  let washed = 0;
  let caught = false;
  hold(match, 'a', TSUNAMI_LASTS + TIP_SECONDS + 0.5, { each: () => {
    if (v.mode === 1) washed++;
    if (match.view().washes.includes('a')) caught = true;
  } });
  assert.ok(caught && washed > 20, `washed for ${washed} ticks`);
  assert.ok(v.z < -100, `carried to ${v.z}`);
  assert.equal(v.mode, 0, 'back on its wheels');
  const a = who(match, 'a');
  assert.deepEqual([a.driving, a.hp, v.hp], [0, MAX_HP, VEHICLES.kart.hp]);
});

test('a bubble lifts the driver right out of the seat, and it rolls on without them', () => {
  const match = fight({ kind: 'cart' });
  const v = getIn(match);
  match.bubbles.push({ id: 5, owner: 'b', x: v.x, y: 0.8, z: v.z + 2.5, from: [v.x, 0.8, v.z + 2.5], dir: [0, 0, -1], firedAt: match.now });
  roll(v, 8);
  hold(match, 'a', 0.3, { drive: [0, 1] });
  const a = who(match, 'a');
  assert.ok(a.caught);
  assert.equal(a.driving, -1);
  assert.equal(v.driver, '');
  assert.equal(v.hp, VEHICLES.cart.hp);
  hold(match, 'a', 1);
  assert.ok(v.z - a.z > 1 && a.y > 2);
  // An empty one just pops it.
  match.bubbles.push({ id: 6, owner: 'b', x: v.x, y: 0.5, z: v.z + 2, from: [v.x, 0.5, v.z + 2], dir: [0, 0, -1], firedAt: match.now });
  hold(match, 'a', 0.3);
  assert.equal(match.bubbles.length, 0);
});

test('the zone hurts the driver as usual, and not what they are driving', () => {
  const match = fight();
  const v = getIn(match);
  match.playTime = 200;
  Object.assign(v, { x: 190, z: 190 });
  hold(match, 'a', 2);
  assert.ok(who(match, 'a').hp < MAX_HP);
  assert.equal(v.hp, VEHICLES.kart.hp);
});

test('a sasquatch, a gust or a mallet knocks back what the driver is in', () => {
  const match = fight();
  const v = getIn(match);
  who(match, 'a').shove = [20, 0];
  hold(match, 'a', 0.5);
  assert.ok(v.x > 1, `shoved to ${v.x}`);
  assert.equal(who(match, 'a').driving, 0);
  const b = who(match, 'b');
  put(match, 'b', v.x, v.z - 2.2);
  match.input('b', [0, 0], [0, -0.4], true, 0, match.madeAt);
  match.tick();
  assert.ok(match.view().bonks.some(([by, on]) => by === 'b' && on === 'vehicle:0'));
  near(v.hp, VEHICLES.kart.hp - SPECS.mallet.damage, 0.01);
  assert.equal(b.kills, 0);
});

test('two that run into each other bump apart, and an empty one is shoved along', () => {
  const match = fight();
  match.arena!.vehicles.push({ kind: 'cart', x: 0, y: 0, z: 8, yaw: Math.PI / 2 });
  match.vehicles.push(newVehicle(1, match.arena!.vehicles[1]!));
  const v = getIn(match);
  const o = match.vehicles[1]!;
  assert.equal(match.view().vehicles.length, 1, 'only ones that have been touched are sent');
  hold(match, 'a', 1.5, { drive: [0, 1], each: () => {
    const over = vehiclesTouch(v, v.kind, o, o.kind);
    assert.ok(!over || over.depth < 0.6, `${over?.depth} deep`);
  } });
  assert.ok(o.z > 9, `shoved to ${o.z}`);
  assert.equal(match.view().vehicles.length, 2);
  const seen = vehiclesIn(match.arena!, match.view());
  assert.deepEqual(seen.map((s) => [s.id, s.kind, s.driver]), [[0, 'kart', 'a'], [1, 'cart', '']]);
});

test('knocked out or leaving, the driver comes out of it, and it can be used again', () => {
  const match = fight();
  const v = getIn(match);
  who(match, 'a').hp = 0.5;
  match['hurt'](who(match, 'a'), 5, 'b', 1);
  assert.deepEqual([who(match, 'a').driving, v.driver], [-1, '']);
  put(match, 'b', 1.8, v.z);
  getIn(match, 'b');
  match.leave('b');
  assert.equal(v.driver, '');
  match.tick();
});

test('people on foot walk round one, and can jump over a go-kart but not a golf cart', () => {
  for (const [kind, over] of [['kart', true], ['cart', false]] as const) {
    const match = fight({ kind });
    put(match, 'b', -3, 0.1);
    let through = false;
    for (let i = 0; i < 40; i++) {
      match.input('b', [1, 0], [Math.PI / 2, 0], false, 0, match.madeAt);
      match.tick();
      const b = who(match, 'b');
      if (touching(b, RADIUS * 0.6, HEIGHT, match.vehicles[0]!, kind)) through = true;
    }
    assert.ok(!through, 'walked through it');
    put(match, 'b', -3, 0);
    match.jump('b');
    let highest = 0;
    for (let i = 0; i < 14; i++) {
      match.input('b', [1, 0], [Math.PI / 2, 0], false, 0, match.madeAt);
      match.tick();
      if (Math.abs(who(match, 'b').x) < 0.4 && Math.abs(who(match, 'b').z) < 0.4) highest = who(match, 'b').y;
    }
    assert.equal(highest > 0.7, over, kind);
  }
});

test('your own browser drives the same way as the server, and is put right when it is off', () => {
  const match = fight();
  const v = getIn(match);
  const mine = () => vehiclesIn(match.arena!, match.view('a'))[0]!;
  const self = new DriveSelf(match.arena!, mine());
  let at = 0;
  const go = (seconds: number, steer: number, gas: number) => {
    for (let i = 0; i < Math.round(seconds / DT); i++) {
      at += TICK_MS;
      hold(match, 'a', DT, { drive: [steer, gas] });
      self.step(steer, gas, DT, at, true);
      self.correct(mine(), at);
    }
  };
  go(2, 0, 1);
  go(1, 0.8, 1);
  near(self.body.x, v.x, 0.3);
  near(self.body.z, v.z, 0.3);
  near(self.body.yaw, v.yaw, 0.05);
  // Thrown somewhere else altogether, it snaps there.
  Object.assign(v, { x: 60, z: -60, yaw: 2 });
  go(0.3, 0, 0);
  near(self.body.x, v.x, 0.3);
  near(self.body.z, v.z, 0.3);
  near(self.body.yaw, v.yaw, 0.05);
});

test('washed along or tipped over, your browser follows the server instead of fighting it, and then drives on', () => {
  const match = fight();
  getIn(match);
  const mine = () => vehiclesIn(match.arena!, match.view('a'))[0]!;
  const self = new DriveSelf(match.arena!, mine());
  let at = 0;
  for (; at < 1000; at += TICK_MS) self.step(0, 1, DT, at, true);
  // The first time says how far it jumped, so it can glide there. After that it only follows.
  const { x, z } = self.body;
  const jump = self.hold({ x: x + 1, y: 2, z: z - 3, yaw: 1 }, at);
  assert.ok(jump);
  near(jump.x, 1, 1e-9);
  near(jump.z, -3, 1e-9);
  assert.deepEqual([self.body.y, self.body.vx, self.body.vz], [2, 0, 0]);
  assert.equal(self.hold({ x: x + 2, y: 2, z: z - 3, yaw: 1 }, at + TICK_MS), null);
  // The server's news doesn't move it meanwhile, nor just before we've seen it tip on our own screen.
  const held = { ...self.body };
  self.correct({ ...mine(), x: 50 }, at);
  assert.deepEqual(self.body, held);
  self.step(0, 0, DT, at + TICK_MS * 2, true);
  const rolling = { ...self.body };
  self.correct({ ...mine(), x: 50, mode: 2 }, at + TICK_MS);
  assert.deepEqual(self.body, rolling);
  // Back on its wheels, it's put right as usual, and the next tip glides again.
  self.correct({ ...mine(), x: 50 }, at + TICK_MS);
  assert.ok(self.body.x > x + 10);
  assert.ok(self.hold({ x: 0, y: 0, z: 0, yaw: 0 }, at + TICK_MS * 3));
});

test('bots jump out of the way of one heading for them, and never drive', () => {
  let dodged = 0;
  const TRIES = 12;
  for (let i = 0; i < TRIES; i++) {
    const match = fight({ kind: 'car' });
    const v = getIn(match);
    const bot = new Bot('b', seeded(i + 3));
    who(match, 'b').yaw = Math.PI;
    who(match, 'b').owned = 1;
    Object.assign(v, { x: 0, z: 0, vx: 0, vz: 0 });
    put(match, 'b', 0, 34);
    let hit = false;
    for (let t = 0; t < 2.2 / DT; t++) {
      bot.think(match);
      match.input('a', [0, 0], [0, 0], false, 0, match.madeAt, false, 0, false, false, false, [0, 1]);
      match.tick();
      hit ||= match.view().rams.length > 0;
      assert.equal(who(match, 'b').driving, -1);
    }
    if (!hit) dodged++;
  }
  assert.ok(dodged >= TRIES * 0.75, `${dodged} of ${TRIES}`);
});

test('a bot that ends up in one gets straight out', () => {
  const match = fight();
  put(match, 'a', 100, 100);
  put(match, 'b', 1.8, 0);
  getIn(match, 'b');
  const bot = new Bot('b', seeded(4));
  for (let i = 0; i < 1 / DT; i++) {
    bot.think(match);
    match.tick();
  }
  assert.equal(who(match, 'b').driving, -1);
});

test('a whole game of bots with vehicles about plays out on every map', () => {
  for (const map of MAP_KINDS) {
    const ids = ['a', 'b', 'c', 'd', 'e', 'f'];
    const match = new Match(ids, seeded(9), { map });
    const bots = ids.map((id, i) => new Bot(id, seeded(i + 20)));
    for (let i = 0; i < 90 / DT && match.phase !== 'done'; i++) {
      for (const bot of bots) bot.think(match);
      match.tick();
      for (const p of match.players) assert.ok(Number.isFinite(p.x + p.y + p.z));
    }
  }
});

test('the server takes the wheel from a browser, and nothing silly', () => {
  let act: (id: string, action: unknown) => void = () => {};
  let view: () => State = () => { throw new Error('not yet'); };
  const ticks: (() => void)[] = [];
  const ctx = {
    players: [{ id: 'a', name: 'a', isBot: false }, { id: 'b', name: 'b', isBot: false }], options: {}, testOptions: { map: 'city' },
    every: (_: number, tick: () => void) => { ticks.push(tick); }, sync() {}, finish() {},
  } as unknown as GameContext;
  const made = game.create(ctx);
  act = made.onAction as typeof act;
  view = () => made.view('a') as State;
  for (const drive of [[0, 1], [NaN, 1], 'fast', [1], [99, -99], undefined]) act('a', { move: [0, 0], aim: [0, 0], fire: false, n: 1, view: 0, drive });
  assert.equal(view().players[0]!.driving, -1);
  assert.deepEqual(view().vehicles, []);
});

test('engines hum higher the faster they go and fade with distance, and there is an award for the worst driver', () => {
  for (const kind of VEHICLE_KINDS) {
    assert.ok(engineAt(kind, 1, 0).pitch > engineAt(kind, 0, 0).pitch * 2);
    assert.ok(engineAt(kind, 0.5, 5).volume > engineAt(kind, 0.5, 30).volume);
    assert.equal(engineAt(kind, 1, ENGINE_EARSHOT).volume, 0);
    assert.ok(engineAt(kind, 1, 0, true).volume > 0);
  }
  const entrant = (id: string, rammed: number) => ({ id, bot: false, kills: 0, alive: false, by: '', tally: { ...newTally(), rammed, shots: 99 } });
  const award = pickAwards([entrant('a', 3), entrant('b', 1)], 100).find(([kind]) => kind === 'driver')!;
  assert.deepEqual(award, ['driver', 'a', 3]);
  assert.match(AWARD_LOOKS.driver.says(3), /3 players/);
  assert.equal(WEAPONS[RUN_OVER], undefined);
});

test('each one looks about as big as it is to walk into, with its wheels on the ground and its seats inside', () => {
  for (const kind of VEHICLE_KINDS) {
    const spec = VEHICLES[kind];
    const pieces = piecesOf(kind);
    const long = Math.max(...spec.along) + spec.radius;
    for (const p of pieces) {
      assert.ok(Math.abs(p.at[2]) < long + 0.25 && Math.abs(p.at[0]) < spec.radius + 0.1, `${kind}: a bit at ${p.at}`);
      assert.ok(p.at[1] > 0.1 && p.at[1] < ARROW_OVER[kind], `${kind}: a bit at ${p.at}`);
    }
    assert.equal(WHEELS[kind].length, 4);
    assert.equal(WHEELS[kind].filter((w) => w.front).length, 2);
    for (const w of WHEELS[kind]) assert.ok(Math.abs(w.x) <= spec.radius && w.radius > 0.2 && wheelPieces(w.radius, w.wide).length > 2);
    for (const [x, , z] of spec.seats) assert.ok(Math.abs(x) < spec.radius && Math.abs(z) < long);
    // The body that stops shots is lower than whoever's in it.
    assert.ok(spec.body < spec.seats[0]![1] + SEATED);
    assert.equal(new Set([0, 1, 2, 3].map((id) => paintOf(kind, id))).size, 4);
  }
  assert.ok(arrowAt(3, 1.2).up > 0.5);
});

test('it leans, bounces, tilts with the hill it is on, and lies on its side when it is tipped', () => {
  const arena = field();
  const seen = { id: 0, kind: 'cart' as const, x: 0, y: 0, z: 0, yaw: 0, vx: 0, vz: 0, steer: 0, hp: 120, mode: 0 as 0 | 1 | 2, driver: 'a' };
  const run = (rig: Rig, seconds: number, change: Partial<typeof seen>, on: Arena = arena) => {
    const at = { ...seen, ...change };
    for (let t = 0; t < seconds; t += 1 / 60) {
      at.x += at.vx / 60;
      at.z += at.vz / 60;
      if (on !== arena) at.y = groundAt(on, at.x, at.z);
      rig.step(on, at, 1 / 60, t);
    }
    return rig.stance;
  };
  const still = run(new Rig('cart'), 1, {});
  for (const n of [still.lift, still.pitch, still.roll, still.spin]) near(n, 0, 0.001);
  // Turning right it leans out to the left, and its wheels have rolled.
  const turning = run(new Rig('cart'), 1, { vz: 12, steer: 1 });
  assert.ok(turning.roll < -0.03 && turning.spin > 10 && turning.steer > 0.9);
  // Nose up on the way up a hill.
  const hill = { ...field('island'), hills: [{ x: 0, z: 60, r: 50, h: 8 }], peak: 8.5 };
  assert.ok(run(new Rig('car'), 1.5, { z: 15, vz: 10 }, hill).pitch < -0.08);
  const over = new Rig('car');
  assert.ok(Math.abs(run(over, 1, { mode: 2 }).roll) > 1.2);
  assert.ok(Math.abs(run(over, 1.5, { mode: 0 }).roll) < 0.1);
  // Sliding sideways squeals.
  const skidding = new Rig('kart');
  run(skidding, 0.5, { vx: 10, vz: 5 });
  assert.ok(skidding.skid > 0.5);
});
