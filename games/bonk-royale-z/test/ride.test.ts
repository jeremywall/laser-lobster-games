import assert from 'node:assert/strict';
import { test } from 'node:test';
import { HALF, isFree, isInside, MAP_KINDS, SHORE } from '../src/arena.ts';
import type { MapKind } from '../src/arena.ts';
import { Bot } from '../src/bot.ts';
import { Match } from '../src/match.ts';
import { GLIDE_FALL, RADIUS, WALK_SPEED } from '../src/physics.ts';
import { planRide, RIDE_BOARD, RIDE_DRIFT, RIDE_HEIGHT, RIDE_LEAVES, RIDE_REACH, RIDE_SECONDS, rideAt, rideOf, seatAt, seatOf, whumpsBy, wingsAt } from '../src/ride.ts';
import { Self } from '../src/self.ts';
import { MAX_HP } from '../src/shared.ts';

const IDS = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];

function seeded(seed: number) {
  return () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };
}
/** Everyone's on the pigeon, just setting off. */
function aboard(kind: MapKind = 'city', ids = IDS, seed = 3) {
  const match = new Match(ids, seeded(seed));
  match.useMap(kind, 99);
  return match;
}
/** Ticks with the clock running, as the server does. */
function tick(match: Match) {
  match.madeAt += 50;
  match.tick();
}
const until = (match: Match, t: number) => {
  while (match.rideTime() < t - 1e-6) tick(match);
};
const who = (match: Match, id: string) => match.players.find((p) => p.id === id)!;

test('the pigeon flies a random straight line over the middle of the map, always over land', () => {
  const random = seeded(8);
  const ways = new Set<number>();
  for (let i = 0; i < 300; i++) {
    const ride = planRide(random() * Math.PI * 2, random());
    const { yaw } = rideAt(ride, 0);
    ways.add(Math.round(yaw * 4));
    let nearest = Infinity;
    for (let t = 0; t <= RIDE_SECONDS; t += 0.1) {
      const at = rideAt(ride, t);
      assert.equal(at.yaw, yaw, 'straight');
      assert.equal(at.y, RIDE_HEIGHT, 'level');
      assert.ok(Math.hypot(at.x, at.z) <= RIDE_REACH + 0.1);
      nearest = Math.min(nearest, Math.hypot(at.x, at.z));
    }
    assert.ok(nearest <= RIDE_DRIFT + 2, `passed ${nearest} from the middle`);
  }
  assert.ok(ways.size > 15, 'it comes from every side');
  assert.ok(RIDE_REACH < SHORE - 5 && RIDE_REACH < HALF - 5);
});

test('eight people fit on its back without sitting in each other', () => {
  const seats = IDS.map((_, i) => seatOf(i));
  seats.forEach((a, i) => seats.forEach((b, j) => {
    if (i !== j) assert.ok(Math.hypot(a[0] - b[0], a[1] - b[1]) > 1.4, `${i} and ${j}`);
  }));
});

test('everyone starts on the same pigeon, and it carries them until they jump', () => {
  const match = aboard();
  assert.equal(match.phase, 'ready');
  assert.equal(match.view().clock, RIDE_SECONDS);
  until(match, 5);
  const view = match.view();
  const ride = rideOf(view.ride!);
  // Browsers work out the same place from the line and the clock.
  const since = (view.at - view.ride![4]) / 1000;
  view.players.forEach((p, i) => {
    const seat = seatAt(ride, since, i);
    assert.ok(p.riding && p.gliding && p.alive, p.id);
    assert.ok(Math.hypot(p.x - seat.x, p.y - seat.y, p.z - seat.z) < 0.05, p.id);
  });
});

test('Jump gets you off, not in the first moment, and nobody else', () => {
  const match = aboard();
  until(match, RIDE_BOARD - 0.2);
  match.jump('a');
  tick(match);
  assert.ok(who(match, 'a').riding, 'too soon');
  until(match, 4);
  match.jump('a');
  tick(match);
  assert.equal(who(match, 'a').riding, false);
  assert.ok(who(match, 'a').gliding, 'the parachute is open');
  assert.ok(match.players.every((p) => p.id === 'a' || p.riding));
  const from = { ...who(match, 'a') };
  until(match, 6);
  const a = who(match, 'a');
  assert.ok(Math.abs(a.x - from.x) < 0.01 && Math.abs(a.z - from.z) < 0.01, 'straight down if you do nothing');
  assert.ok(Math.abs((from.y - a.y) / 2 - GLIDE_FALL) < 1);
});

test('a press left over from the map vote does not throw you off', () => {
  const match = new Match(['a', 'b'], seeded(3));
  match.jump('a');
  tick(match);
  match.useMap('forest', 4);
  match.jump('b');
  until(match, 3);
  assert.ok(match.players.every((p) => p.riding));
});

test('you leave the pigeon where it was on your own screen', () => {
  const match = aboard();
  until(match, 6);
  match.jump('a', match.madeAt - 150);
  tick(match);
  const seat = seatAt(match.ride!, 6 - 0.15, 0);
  const a = who(match, 'a');
  assert.ok(Math.hypot(a.x - seat.x, a.z - seat.z) < 0.1, `off by ${Math.hypot(a.x - seat.x, a.z - seat.z)}`);
  // But never further back than any other late message.
  match.jump('b', -1e9);
  tick(match);
  const b = who(match, 'b');
  const was = seatAt(match.ride!, match.rideTime() - 0.4, 1);
  assert.ok(Math.hypot(b.x - was.x, b.z - was.z) < 0.1);
});

test('jumping off feels instant: your own browser floats you down the same way the server does', () => {
  const match = aboard('city', ['a', 'b']);
  const [LATE, BEHIND] = [2, 2];
  // Your screen shows things BEHIND ticks late, and each message takes LATE ticks.
  until(match, 6);
  const shown = match.madeAt - (LATE + BEHIND) * 50;
  const seat = seatAt(match.ride!, 6 - (LATE + BEHIND) * 0.05, 0);
  const self = new Self(match.arena!, { ...match.view().players[0]!, x: seat.x, y: seat.y, z: seat.z, vy: 0, gliding: true });
  const answers: { at: number; view: ReturnType<Match['view']>['players'][number] }[] = [];
  let worst = 0;
  for (let i = 0; i < 40; i++) {
    if (i === LATE) match.jump('a', shown);
    if (i >= LATE) match.input('a', [1, 0], [0, 0], false, 0, 0);
    tick(match);
    self.step([1, 0], 0.05, i * 50, false);
    answers.push({ at: i, view: match.view().players[0]! });
    const answer = answers.find((a) => a.at === i - LATE);
    if (!answer || answer.view.riding) continue;
    const { x, y, z } = self.body;
    self.correct(answer.view, (i - 2 * LATE) * 50);
    worst = Math.max(worst, Math.hypot(x - self.body.x, y - self.body.y, z - self.body.z));
  }
  assert.ok(worst < 0.5, `put right by ${worst} in one go`);
});

test('steering the whole way down reaches a good way out from its path', () => {
  const match = aboard('city', ['a', 'b']);
  until(match, 7.5);
  match.jump('a');
  tick(match);
  const from = { ...who(match, 'a') };
  const side = match.ride!;
  const yaw = Math.atan2(side.x1 - side.x0, side.z1 - side.z0) + Math.PI / 2;
  match.arena!.boxes = [];
  match.arena!.hills = [];
  while (who(match, 'a').gliding) {
    match.input('a', [Math.sin(yaw), Math.cos(yaw)], [yaw, 0], false, 0, 0);
    tick(match);
  }
  const out = Math.hypot(who(match, 'a').x - from.x, who(match, 'a').z - from.z);
  assert.ok(out > 80 && out < (RIDE_HEIGHT / GLIDE_FALL) * WALK_SPEED + 5, `${out} units`);
});

test('anyone still on at the far side is dropped off over land, and the fight and the zone start', () => {
  for (const kind of MAP_KINDS) {
    const match = aboard(kind);
    until(match, RIDE_SECONDS - 0.1);
    assert.equal(match.phase, 'ready');
    assert.equal(match.playTime, 0);
    assert.equal(match.zone().wait, 60, "the zone's clock hasn't started");
    while (match.phase === 'ready') tick(match);
    assert.ok(Math.abs(match.rideTime() - RIDE_SECONDS) < 0.06);
    for (const p of match.players) {
      assert.ok(!p.riding && p.gliding, `${kind}: ${p.id} is off`);
      assert.ok(isInside(match.arena!, p.x, p.z, 5), `${kind}: ${p.id} over land`);
    }
    for (let i = 0; i < 20 * 12; i++) tick(match);
    for (const p of match.players) {
      assert.equal(p.gliding, false, `${kind}: ${p.id} still up there`);
      assert.ok(isFree(match.arena!, p.x, p.z, RADIUS - 0.05) || p.y > 0, `${kind}: ${p.id} inside something`);
      assert.equal(p.hp, MAX_HP, 'landing never hurts');
    }
  }
});

test('on the Island nobody can land in the sea, however hard they steer for it', () => {
  for (let seed = 1; seed <= 6; seed++) {
    const match = aboard('island', IDS, seed);
    while (match.players.some((p) => p.riding || p.gliding)) {
      match.players.forEach((p, i) => {
        if (match.rideTime() > RIDE_BOARD + i * 2) match.jump(p.id);
        const out = Math.atan2(p.x, p.z);
        match.input(p.id, [Math.sin(out), Math.cos(out)], [out, 0], false, 0, 0);
      });
      tick(match);
    }
    for (const p of match.players) assert.ok(Math.hypot(p.x, p.z) <= SHORE + 1e-6, `${p.id} landed ${Math.hypot(p.x, p.z)} out`);
  }
});

test('nobody can be hurt until the ride ends, but you can pick things up once you have landed', () => {
  const match = aboard('city', ['a', 'b', 'c']);
  match.arena!.boxes = [];
  match.arena!.hills = [];
  const [gun] = match.arena!.pickups.filter((p) => p.kind === 'smg');
  for (const [i, id] of ['a', 'b'].entries()) {
    Object.assign(who(match, id), { riding: false, gliding: true, x: gun!.x, z: gun!.z + i * 2, y: 1, vy: -1, yaw: Math.PI });
  }
  // Under a parachute you can't pick anything up...
  match['grabPickups']();
  assert.equal(who(match, 'a').owned, 1);
  // ...but down on the ground you can, straight away.
  for (let i = 0; i < 20; i++) tick(match);
  assert.equal(match.phase, 'ready');
  assert.ok(who(match, 'a').owned > 1, 'found the gun');
  for (let i = 0; i < 40; i++) {
    match.input('a', [0, 0], [0, 0], true, 0, 0);
    tick(match);
    assert.equal(match.view().shots.length + match.view().swings.length, 0);
  }
  assert.ok(match.players.every((p) => p.hp === MAX_HP));
  // It's the ride that keeps them safe: once it's over, the same shots land.
  while (match.phase === 'ready') tick(match);
  for (let i = 0; i < 40; i++) {
    match.input('a', [0, 0], [0, 0], true, 0, 0);
    tick(match);
  }
  assert.ok(who(match, 'b').hp < MAX_HP);
});

test('having landed, you can jump about and open a loot box before the fight starts', () => {
  const match = aboard('city', ['a', 'b']);
  const box = match.arena!.loot[0]!;
  const a = who(match, 'a');
  Object.assign(a, { riding: false, gliding: false, x: box.x + 1, z: box.z, y: box.y, vy: 0 });
  match.jump('a');
  tick(match);
  assert.ok(a.vy > 0);
  for (let i = 0; i < 20 * 2.5; i++) {
    match.input('a', [0, 0], [0, 0], false, 0, 0, false, 0, false, false, true);
    tick(match);
  }
  assert.equal(match.phase, 'ready');
  assert.deepEqual(match.lootOpened, [0]);
});

test('floating down off the pigeon never wins an award for being up in the air', () => {
  const match = aboard('city', ['a', 'b']);
  while (match.phase === 'ready') tick(match);
  while (match.players.some((p) => p.gliding)) tick(match);
  tick(match);
  assert.ok(match.playTime > 5);
  assert.ok(match.players.every((p) => p.tally.air < 0.2));
});

test('after the ride the pigeon climbs away and is gone', () => {
  const match = aboard();
  while (match.phase === 'ready') tick(match);
  assert.ok(match.view().ride, 'still in sight');
  assert.ok(rideAt(match.ride!, RIDE_SECONDS + 5).y > RIDE_HEIGHT + 10);
  until(match, RIDE_SECONDS + RIDE_LEAVES + 0.1);
  assert.equal(match.view().ride, null);
});

test('its wings beat without a jolt, and each beat down is one whump', () => {
  let was = wingsAt(0);
  let whumps = 0;
  for (let t = 0.01; t < RIDE_SECONDS + RIDE_LEAVES; t += 0.01) {
    const now = wingsAt(t);
    assert.ok(Math.abs(now) <= 1 && Math.abs(now - was) < 0.15, `jumped at ${t}`);
    if (whumpsBy(t) > whumps) {
      assert.equal(whumpsBy(t), whumps + 1);
      assert.ok(now > 0.7, `a whump with the wings at ${now}`);
      whumps++;
    }
    was = now;
  }
  assert.ok(whumps > 10);
});

test('bots jump one by one, all along the ride, and head for different places', () => {
  for (const kind of MAP_KINDS) {
    const match = aboard(kind);
    const bots = IDS.map((id, i) => new Bot(id, seeded(50 + i * 7919)));
    const left = new Map<string, number>();
    const landed = new Map<string, { x: number; z: number }>();
    for (let i = 0; i < 20 * 30 && landed.size < 8; i++) {
      for (const bot of bots) bot.think(match);
      tick(match);
      for (const p of match.players) {
        if (!p.riding && !left.has(p.id)) left.set(p.id, match.rideTime());
        if (!p.riding && !p.gliding && !landed.has(p.id)) landed.set(p.id, { x: p.x, z: p.z });
      }
    }
    const times = [...left.values()].sort((a, b) => a - b);
    assert.ok(times[0]! < 5 && times.at(-1)! > 10 && times.at(-1)! < RIDE_SECONDS, `${kind}: jumped at ${times}`);
    assert.ok(new Set(times).size >= 7, `${kind}: jumped at ${times}`);
    assert.equal(landed.size, 8, kind);
    const spots = [...landed.values()];
    const ride = match.ride!;
    const length = Math.hypot(ride.x1 - ride.x0, ride.z1 - ride.z0);
    const off = spots.map((s) => ((s.x - ride.x0) * (ride.z1 - ride.z0) - (s.z - ride.z0) * (ride.x1 - ride.x0)) / length);
    assert.ok(Math.max(...off) - Math.min(...off) > 40, `${kind}: they spread out either side of its path`);
    let close = 0;
    spots.forEach((a, i) => spots.forEach((b, j) => { if (j > i && Math.hypot(a.x - b.x, a.z - b.z) < 15) close++; }));
    assert.ok(close <= 1, `${kind}: ${close} pairs landed together`);
  }
});
