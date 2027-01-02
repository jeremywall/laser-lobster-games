import assert from 'node:assert/strict';
import { test } from 'node:test';
import { pushOut } from '../src/arena.ts';
import { AWARD_LOOKS, newTally, pickAwards, ROADTRIP_DRIVEN } from '../src/awards.ts';
import { Bot } from '../src/bot.ts';
import { Chauffeur } from '../src/chauffeur.ts';
import { cuesFor } from '../src/cues.ts';
import { eyeOf, Match } from '../src/match.ts';
import { mateStatus } from '../src/mates.ts';
import { HEIGHT, RADIUS } from '../src/physics.ts';
import { MAX_HP, WEAPONS } from '../src/shared.ts';
import { TIP_SECONDS } from '../src/vehicles.ts';
import { TSUNAMI_LASTS } from '../src/tsunami.ts';
import { USE_KINDS, usePrompt } from '../src/use.ts';
import { forwardOf, isAboard, seatIn, sideOf, stepDrive, touching, VEHICLE_KINDS, VEHICLES, vehiclesIn } from '../src/vehicles.ts';
import type { Drive, VehicleKind } from '../src/vehicles.ts';
import { box, drive, DT, field, fight, getIn, hold, near, put, roll, seeded, still, who } from './drive.ts';
import { giveGuns } from './guns.ts';

const DOUBLES: VehicleKind[] = ['cart', 'car', 'tub', 'basket'];

/** `a` at the wheel, and `id` in the seat next to them. */
function pair(kind: VehicleKind = 'car', id = 'b', options: Parameters<typeof fight>[0] = {}) {
  const match = fight({ kind, ...options });
  const v = getIn(match);
  put(match, id, -1.9, 0);
  hold(match, id, 0.4, { use: true });
  hold(match, id, DT);
  assert.equal(who(match, id).passenger, 0, `${id} is in the ${kind}`);
  return { match, v, a: who(match, 'a'), b: who(match, id) };
}
/** What `id` is doing this tick, looking this way. */
const act = (match: Match, id: string, { aim = [0, 0] as [number, number], fire = false, use = false, view = match.madeAt } = {}) => {
  match.input(id, [0, 0], aim, fire, 0, view, false, 0, false, false, use);
};
/** Runs the fight on with `a` driving like this. */
function ride(match: Match, seconds: number, wheel: [number, number], each: () => void = () => {}) {
  for (let i = 0; i < Math.round(seconds / DT); i++) {
    match.input('a', [0, 0], [0, 0], false, 0, match.madeAt, false, 0, false, false, false, wheel);
    each();
    match.tick();
  }
}

test('the golf cart, car, bathtub and shopping cart hold two, and the go-kart and tricycle one', () => {
  for (const kind of VEHICLE_KINDS) assert.equal(VEHICLES[kind].seats.length, DOUBLES.includes(kind) ? 2 : 1, kind);
  for (const kind of VEHICLE_KINDS) {
    const match = fight({ kind });
    getIn(match);
    put(match, 'b', -1.9, 0);
    hold(match, 'b', 0.1, { use: true });
    const using = match.view('b').players[1]!.using;
    if (!DOUBLES.includes(kind)) {
      assert.equal(using, null);
      hold(match, 'b', 1, { use: true });
      assert.ok(!isAboard(who(match, 'b')));
      continue;
    }
    assert.equal(USE_KINDS[using![0]], 'hop');
    hold(match, 'b', 0.3, { use: true });
    assert.deepEqual([who(match, 'b').passenger, who(match, 'b').driving, match.vehicles[0]!.passenger], [0, -1, 'b']);
    // There's no room for a third.
    put(match, 'c', -1.9, 0.3);
    hold(match, 'c', 1, { use: true });
    assert.ok(!isAboard(who(match, 'c')));
    const seen = vehiclesIn(match.arena!, match.view('c'))[0]!;
    assert.deepEqual([seen.driver, seen.passenger], ['a', 'b']);
  }
  assert.match(usePrompt('hop', 'keys').text, /Hold G to hop in/);
  assert.match(usePrompt('take', 'pad').text, /Hold □ to take the wheel/);
  assert.equal(usePrompt('hop', 'touch').button, '🙋 Hop in');
});

test('the passenger goes where it goes, looks where they like, and shoots, reloads and swings; the driver does none of it', () => {
  for (const kind of DOUBLES) {
    const { match, v, a, b } = pair(kind);
    giveGuns([a, b], 'smg');
    const smg = WEAPONS.indexOf('smg');
    b.ammo[smg] = [5, 40];
    let fired = 0;
    ride(match, 1.2, [0, 1], () => {
      act(match, 'b', { aim: [1.2, 0.1], fire: true });
      fired += match.view().shots.length;
      assert.ok(match.view().shots.every(([by]) => by === 'b'));
    });
    assert.ok(v.z > 4 && fired >= 4, `${kind} at ${v.z}, ${fired} shots`);
    const seat = seatIn(v, kind, 1);
    for (const axis of ['x', 'y', 'z'] as const) near(b[axis], seat[axis], 1e-9, kind);
    near(b.yaw, 1.2, 1e-9);
    assert.equal(a.yaw, v.yaw);
    assert.equal(match.view('c').players[1]!.firing, b.ammo[smg]![0] > 0 || b.firing);
    // Empty by now, so it reloads as they roll along.
    ride(match, 3, [0, 0.5], () => act(match, 'b'));
    assert.equal(b.ammo[smg]![0], 30);
    // And bonks someone standing beside the road.
    b.weapon = 0;
    roll(v, 0);
    ride(match, 0.5, [0, -0.01]);
    put(match, 'c', b.x - 2, b.z);
    let bonked = false;
    ride(match, 0.5, [0, 0], () => {
      act(match, 'b', { aim: [-Math.PI / 2, 0], fire: true });
      bonked ||= match.view().bonks.some(([by, on]) => by === 'b' && on === 'c');
    });
    assert.ok(bonked && who(match, 'c').hp < MAX_HP, kind);
    // Nothing else, though.
    match.dance('b', 1);
    b.disguise = 'crate';
    match.hide('b');
    assert.deepEqual([b.dance, b.hiding], [0, null]);
  }
});

test('a passenger shoots from where their own screen had them, however fast they are going', () => {
  const { match, v, b } = pair('car');
  giveGuns([b], 'sniper');
  roll(v, 19);
  for (let i = 0; i < 10; i++) {
    match.madeAt += DT * 1000;
    ride(match, DT, [0, 1], () => act(match, 'b'));
  }
  const was = b.past.at(-1 - 3)!;
  // Someone level with them, back then, off to the left: straight at them on their screen, and long gone by now.
  put(match, 'c', was[0] + 20, was[2], 0);
  for (let i = 0; i < 6; i++) who(match, 'c').past.push([was[0] + 20, 0, was[2]]);
  match.madeAt += DT * 1000;
  match.input('a', [0, 0], [0, 0], false, 0, match.madeAt, false, 0, false, false, false, [0, 1]);
  // One more tick goes by before it's fired, so it's three back from then.
  act(match, 'b', { aim: [Math.PI / 2, Math.atan2(1 - (was[1] + eyeOf(b)), 20)], fire: true, view: match.madeAt - 3 * DT * 1000 });
  const back = b.past.at(-3)!;
  put(match, 'c', back[0] + 20, back[2], 0);
  match.tick();
  assert.ok(who(match, 'c').hp < MAX_HP, 'hit them');
  near(match.view().shots[0]![4], back[2], 0.02);
  assert.ok(b.z - back[2] > 2, 'they have moved on since');
});

test('anyone can ride along, but with teams only teammates', () => {
  const match = fight({ kind: 'car', ids: ['a', 'b', 'c', 'd'], teams: 'pairs' });
  const mate = match.players.find((p) => p.id !== 'a' && p.team === who(match, 'a').team)!;
  const foe = match.players.find((p) => p.team !== who(match, 'a').team)!;
  match.players.filter((p) => p.id !== 'a').forEach((p, i) => put(match, p.id, 80 + i * 20, 80));
  const v = getIn(match);
  put(match, foe.id, -1.9, 0);
  hold(match, foe.id, 1, { use: true });
  assert.ok(!isAboard(foe));
  put(match, foe.id, 80, -80);
  put(match, mate.id, -1.9, 0);
  hold(match, mate.id, 0.4, { use: true });
  assert.equal(mate.passenger, 0);
  assert.deepEqual([mateStatus(match.view().players.find((p) => p.id === mate.id)!).icon, mateStatus(match.view().players[0]!).icon], ['💺', '🏎️']);
  // With only the passenger left in it, the wheel isn't up for grabs for the other side either.
  hold(match, 'a', 0.4, { use: true });
  assert.equal(v.driver, '');
  put(match, foe.id, 1.9, 0);
  hold(match, foe.id, 1, { use: true });
  assert.ok(!isAboard(foe));
  // The team's own shots do nothing to it, passenger and all.
  giveGuns([who(match, 'a')], 'sniper');
  put(match, 'a', 0, -10);
  act(match, 'a', { aim: [0, -0.1], fire: true });
  match.tick();
  assert.deepEqual([v.hp, mate.hp], [VEHICLES.car.hp, MAX_HP]);
});

test('without a driver it rolls to a stop, and the passenger takes over with Use, and gets out with it after that', () => {
  for (const gone of ['leaves', 'out', 'quits']) {
    const { match, v, a, b } = pair('tub');
    roll(v, 12);
    if (gone === 'leaves') {
      hold(match, 'a', 0.3, { use: true, drive: [0, 1] });
      assert.ok(!touching(a, RADIUS * 0.9, HEIGHT, v, 'tub'));
    } else if (gone === 'out') {
      a.hp = 1;
      match['hurt'](a, 5, 'c', 1);
    } else match.leave('a');
    assert.deepEqual([v.driver, b.passenger], ['', 0], gone);
    const at = v.z;
    hold(match, 'b', 2);
    assert.ok(v.z > at + 1 && Math.hypot(v.vx, v.vz) < 0.1, `${gone}: rolled from ${at} to ${v.z}`);
    assert.equal(b.passenger, 0, 'still sitting there');
    hold(match, 'b', 0.1, { use: true });
    assert.equal(USE_KINDS[match.view('b').players.find((p) => p.id === 'b')!.using![0]], 'take');
    const before = match.view('b');
    hold(match, 'b', 0.25, { use: true });
    assert.deepEqual([b.driving, b.passenger, v.driver, v.passenger], [0, -1, 'b', '']);
    assert.ok(cuesFor(before, match.view('b'), 'b').includes('getIn'));
    hold(match, 'b', 1, { use: true, drive: [0, 1] });
    assert.equal(b.driving, 0, 'still holding it does nothing more');
    hold(match, 'b', 1, { drive: [0, 1] });
    assert.ok(forwardOf(v) > 5, 'and off they go');
    hold(match, 'b', 0.4, { use: true });
    assert.ok(!isAboard(b));
  }
});

test('the two in it can\'t hurt each other, and everyone else can hurt them both', () => {
  const { match, v, a, b } = pair('cart');
  const c = who(match, 'c');
  put(match, 'c', 0, -30);
  for (const weapon of ['mallet', 'shotgun', 'flame', 'rpg'] as const) {
    if (weapon === 'mallet') b.weapon = 0;
    else giveGuns([b], weapon);
    // Straight at the driver, who's on their left.
    ride(match, 1.2, [0, 0], () => act(match, 'b', { aim: [Math.PI / 2, -0.1], fire: true }));
    assert.deepEqual([a.hp, b.hp, v.hp], [MAX_HP, MAX_HP, VEHICLES.cart.hp], weapon);
  }
  giveGuns([c], 'sniper');
  put(match, 'c', b.x - 0.01, -12);
  c.nextShot = 0;
  act(match, 'c', { aim: [0, Math.atan2(b.y + 1 - 1.55, 12)], fire: true });
  match.tick();
  assert.ok(b.hp < MAX_HP, 'shot from behind, over the bench');
  // Beside it again, there's no truce any more. A passenger holds Use a bit longer, as a tap reloads on a controller.
  hold(match, 'b', 0.4, { use: true });
  assert.ok(isAboard(b));
  hold(match, 'b', 0.2, { use: true });
  b.weapon = 0;
  put(match, 'b', a.x - 2, a.z);
  hold(match, 'b', DT);
  match.input('b', [0, 0], [Math.PI / 2, 0], true, 0, match.madeAt);
  match.tick();
  assert.ok(a.hp < MAX_HP || v.hp < VEHICLES.cart.hp);
});

test('breaking down, both hop out unhurt, one each side, and never inside anything', () => {
  for (const kind of DOUBLES) {
    for (const walls of [[], [box(-8, -1.4, -20, 20, 6)]]) {
      const { match, v, a, b } = pair(kind);
      match.arena!.boxes = walls;
      ride(match, 0.2, [0, 0]);
      const before = match.view('b');
      match['hurtVehicle'](v, 9999, 'c');
      assert.deepEqual([isAboard(a), isAboard(b), a.hp, b.hp], [false, false, MAX_HP, MAX_HP]);
      for (const p of [a, b]) assert.equal(pushOut(match.arena!, { x: p.x, y: p.y, z: p.z }, RADIUS * 0.98), false, kind);
      if (walls.length === 0) assert.ok(a.x > 1 && b.x < -1, `${kind}: ${a.x} and ${b.x}`);
      assert.ok(cuesFor(before, match.view('b'), 'b').includes('breakdown'));
    }
  }
});

test('a ram counts for the driver, never hits the passenger, and the tsunami and pads take them both', () => {
  const { match, v, a, b } = pair('basket');
  put(match, 'c', 0, 7);
  roll(v, 14);
  let rams = 0;
  ride(match, 1, [0, 1], () => { rams += match.view().rams.filter(([by, on]) => by === 'a' && on === 'c').length; });
  assert.ok(rams >= 1);
  assert.deepEqual([a.tally.rammed, b.tally.rammed, a.hp, b.hp], [rams, 0, MAX_HP, MAX_HP]);

  const beach = pair('tub', 'b', { map: 'island' });
  beach.match.tsunami = { side: 0, since: beach.match.playTime };
  ride(beach.match, TSUNAMI_LASTS + TIP_SECONDS + 0.5, [0, 0]);
  assert.deepEqual([beach.a.tally.washes, beach.b.tally.washes, beach.b.passenger, beach.b.hp], [1, 1, 0, MAX_HP]);
  assert.ok(beach.v.z < -100);
});

test('a bubble lifts one of them out: the driver first', () => {
  const { match, v, a, b } = pair('car');
  const blow = () => match.bubbles.push({ id: 5, owner: 'c', x: v.x, y: 0.5, z: v.z + 3.2, from: [v.x, 0.5, v.z + 3.2], dir: [0, 0, -1], firedAt: match.now });
  blow();
  hold(match, 'b', 0.3);
  assert.ok(a.caught && !b.caught && b.passenger === 0);
  blow();
  hold(match, 'b', 0.3);
  assert.ok(b.caught && !isAboard(b));
  assert.deepEqual([v.driver, v.passenger], ['', '']);
});

test('passengers don\'t pick things up, help anyone up or honk by accident, but they can honk', () => {
  const { match, b } = pair('car');
  match.drops.push({ id: 99, kind: 'armor', x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, until: Infinity });
  hold(match, 'b', 0.3, { move: [1, 0] });
  assert.equal(match.drops.length, 1);
  assert.equal(match.view().honks.length, 0);
  match.jump('b');
  match.tick();
  assert.deepEqual(match.view().honks, [0]);
  assert.equal(b.passenger, 0);
});

test('each one drives differently: the shopping cart flies down hills, the bathtub slides, and the tricycle is slow and weaves', () => {
  const { kart, cart, car, trike, tub, basket } = VEHICLES;
  for (const o of [kart, cart, car, tub, basket]) assert.ok(trike.top < o.top);
  assert.ok(trike.top > 9, 'still quicker than walking');
  const hill = { ...field('island'), hills: [{ x: 0, z: 60, r: 50, h: 8 }], peak: 8.5 };
  const down = (kind: VehicleKind) => {
    const d = still(0, 60, 0, 8);
    let best = 0;
    for (let i = 0; i < 5 / DT; i++) {
      stepDrive(hill, d, kind, 0, 1, DT);
      best = Math.max(best, forwardOf(d));
    }
    return best / VEHICLES[kind].top;
  };
  assert.ok(down('basket') > 1.7, `${down('basket')}`);
  for (const kind of VEHICLE_KINDS) if (kind !== 'basket') assert.ok(down(kind) < 1.3, kind);
  const slide = (kind: VehicleKind) => {
    const d = drive(field(), kind, still(), 4, 0, 1);
    drive(field(), kind, d, 0.7, 1, 1);
    return Math.abs(sideOf(d));
  };
  for (const kind of VEHICLE_KINDS) if (kind !== 'tub') assert.ok(slide('tub') > slide(kind) * 1.6, `${kind} ${slide(kind)}, bathtub ${slide('tub')}`);
  const weave = (kind: VehicleKind) => {
    const d: Drive = still();
    let turns = 0;
    let was = 0;
    for (let i = 0; i < 8 / DT; i++) {
      const yaw = d.yaw;
      stepDrive(field(), d, kind, 0, 1, DT);
      const way = Math.sign(d.yaw - yaw);
      if (way && was && way !== was) turns++;
      was = way || was;
    }
    return turns;
  };
  assert.ok(weave('trike') > 8, `${weave('trike')}`);
  assert.equal(weave('kart'), 0);
});

test('there is an award for the furthest driven, and riding along or being pushed about doesn\'t count', () => {
  const { match, v, a, b } = pair('car');
  ride(match, 5, [0, 1]);
  near(a.tally.driven, v.z, 3);
  assert.equal(b.tally.driven, 0);
  const entrant = (id: string, driven: number) => ({ id, bot: false, kills: 0, alive: false, by: '', tally: { ...newTally(), driven, shots: 99 } });
  const award = pickAwards([entrant('a', ROADTRIP_DRIVEN + 50.4), entrant('b', ROADTRIP_DRIVEN)], 100).find(([kind]) => kind === 'roadtrip');
  assert.deepEqual(award, ['roadtrip', 'a', ROADTRIP_DRIVEN + 50]);
  assert.equal(pickAwards([entrant('a', ROADTRIP_DRIVEN - 1), entrant('b', 0)], 100).some(([kind]) => kind === 'roadtrip'), false);
  assert.match(AWARD_LOOKS.roadtrip.says(250), /250 m/);
});

// --- Bots ---

test('a bot drives round what is in its way, and knows when it is getting nowhere', () => {
  for (const kind of VEHICLE_KINDS) {
    const arena = field('city', [box(-14, 14, 30, 34, 6), box(-30, -8, 60, 90, 6)]);
    const d = still(0, 0, kind === 'car' ? 0 : 2.5);
    const wheel = new Chauffeur();
    let t = 0;
    for (; t < 25 && Math.hypot(d.x, d.z - 120) > 8; t += DT) {
      const [steer, gas] = wheel.drive(arena, d, kind, { x: 0, z: 120 }, t);
      stepDrive(arena, d, kind, steer, gas, DT);
      assert.ok(!wheel.stuck, `${kind} stuck at ${d.x}, ${d.z}`);
    }
    assert.ok(t < 25, `${kind} got to ${d.x}, ${d.z}`);
  }
  const boxed = field('city', [box(-8, 8, 2.6, 5, 6), box(-8, -1.3, -4, 2.6, 6), box(1.3, 8, -4, 2.6, 6), box(-8, 8, -5, -2.6, 6)]);
  const wheel = new Chauffeur();
  const d = still();
  let t = 0;
  for (; t < 8 && !wheel.stuck; t += DT) stepDrive(boxed, d, 'car', ...wheel.drive(boxed, d, 'car', { x: 0, z: 100 }, t), DT);
  assert.ok(wheel.stuck && t < 5, `after ${t}`);
});

test('a bot a long way out of the zone drives back into it, and gets out there', () => {
  let drove = 0;
  const TRIES = 12;
  for (let i = 0; i < TRIES; i++) {
    const match = fight({ kind: VEHICLE_KINDS[i % VEHICLE_KINDS.length]!, map: 'suburbs' });
    match.zoneEnd = { x: 0, z: 0 };
    match.playTime = 150;
    put(match, 'a', 0, 0);
    put(match, 'c', 10, 20);
    const v = match.vehicles[0]!;
    Object.assign(v, { x: 0, z: 170, yaw: 1 });
    put(match, 'b', 6, 178);
    who(match, 'b').hp = 100;
    const bot = new Bot('b', seeded(i * 7 + 3));
    let was = false;
    let t = 0;
    for (; t < 30; t += DT) {
      // Everyone else stays well out of sight.
      for (const id of ['a', 'c']) who(match, id).hp = MAX_HP;
      bot.think(match);
      match.tick();
      if (who(match, 'b').driving === 0) was = true;
      else if (was) break;
    }
    if (!was) continue;
    drove++;
    const b = who(match, 'b');
    assert.ok(b.alive && b.driving === -1, `${i}: still in it`);
    assert.ok(Math.hypot(b.x, b.z) < match.zone().nr + 2, `${i}: got out at ${b.x}, ${b.z}`);
  }
  assert.ok(drove >= TRIES * 0.4 && drove < TRIES, `${drove} of ${TRIES} drove`);
});

test('stuck, a bot gets out and leaves that one alone', () => {
  const match = fight({ kind: 'car', map: 'suburbs' });
  match.playTime = 150;
  match.zoneEnd = { x: 0, z: 0 };
  put(match, 'a', 0, 0);
  put(match, 'b', 0, 170);
  const v = match.vehicles[0]!;
  Object.assign(v, { x: 0, z: 170, driver: 'b', asleep: false, touched: true });
  who(match, 'b').driving = 0;
  // Something heavy keeps holding it where it is.
  const bot = new Bot('b', seeded(5));
  let t = 0;
  for (; t < 10 && who(match, 'b').driving === 0; t += DT) {
    Object.assign(v, { x: 0, z: 170, vx: 0, vz: 0 });
    bot.think(match);
    match.tick();
  }
  assert.ok(t > 1 && t < 7, `got out after ${t}`);
  for (let i = 0; i < 8 / DT; i++) {
    bot.think(match);
    match.tick();
    assert.equal(who(match, 'b').driving, -1);
  }
});

test('a bot hops in with a teammate who is driving, shoots from there, and gets out when they do', () => {
  const match = fight({ kind: 'tub', ids: ['a', 'b', 'c', 'd'], teams: 'pairs' });
  const a = who(match, 'a');
  const mate = match.players.find((p) => p.id !== 'a' && p.team === a.team)!;
  const foes = match.players.filter((p) => p.team !== a.team);
  foes.forEach((p, i) => put(match, p.id, 200 - i * 4, 200));
  const v = getIn(match);
  put(match, mate.id, -8, 4);
  giveGuns([mate], 'smg');
  const bot = new Bot(mate.id, seeded(4));
  let t = 0;
  for (; t < 6 && mate.passenger < 0; t += DT) {
    bot.think(match);
    match.tick();
  }
  assert.equal(mate.passenger, 0, 'hopped in');
  // Along comes somebody to shoot at.
  match.playTime = 40;
  put(match, foes[0]!.id, 0, 45);
  for (let i = 0; i < 40 / DT; i++) bot['play'] += DT;
  let shots = 0;
  for (let i = 0; i < 4 / DT; i++) {
    bot.think(match);
    match.input('a', [0, 0], [0, 0], false, 0, match.madeAt, false, 0, false, false, false, [0.6, 0.6]);
    match.tick();
    shots += match.view().shots.filter(([by]) => by === mate.id).length;
  }
  assert.ok(shots > 0, 'fired from the bathtub');
  assert.equal(mate.passenger, 0);
  match['getOut'](a);
  for (let i = 0; i < 6 / DT && isAboard(mate); i++) {
    bot.think(match);
    match.tick();
  }
  assert.ok(!isAboard(mate) && v.driver === '' && v.passenger === '');
});

test('over whole games bots do drive now and then, on every map, and are never left sitting in one going nowhere', () => {
  let trips = 0;
  let furthest = 0;
  for (const [n, map] of (['city', 'suburbs', 'forest', 'island', 'neon'] as const).entries()) {
    const ids = ['a', 'b', 'c', 'd', 'e', 'f'];
    const match = new Match(ids, seeded(n * 13 + 2), { map }, 'limited', n % 2 ? 'pairs' : 'none', ids);
    const bots = ids.map((id, i) => new Bot(id, seeded(n * 40 + i + 20)));
    const since = new Map<string, { x: number; z: number; t: number }>();
    for (let t = 0; t < 230 && match.phase !== 'done'; t += DT) {
      for (const bot of bots) bot.think(match);
      match.tick();
      for (const p of match.players) {
        if (!p.alive || !isAboard(p)) {
          since.delete(p.id);
          continue;
        }
        const at = since.get(p.id);
        if (!at && p.driving >= 0) trips++;
        if (!at || Math.hypot(p.x - at.x, p.z - at.z) > 3) since.set(p.id, { x: p.x, z: p.z, t });
        else assert.ok(t - at.t < 12, `${map}: ${p.id} has sat in one at ${p.x}, ${p.z} since ${at.t}`);
      }
    }
    furthest = Math.max(furthest, ...match.players.map((p) => p.tally.driven));
  }
  assert.ok(trips >= 3, `${trips} trips`);
  assert.ok(furthest > 40, `${furthest} m at most`);
});
