import assert from 'node:assert/strict';
import { test } from 'node:test';
import { distance, EDGE_X, EDGE_Z, isAt, places, pushOut, ROOM_IDS, rooms, starts } from '../src/room.ts';
import type { Room, RoomId, Spot } from '../src/room.ts';
import { fits, isRight, partsOf, propsFor, signById, signs, twistOf } from '../src/signs.ts';
import type { Actor, PropSpot, Sign } from '../src/signs.ts';
import {
  BURST, DAY_LEVELS, DAY_SECONDS, GRAB_REACH, NEAR_REACH, PARTNER_KEEPS, PARTNER_REACH, PLAYER_RADIUS, PROP_RADIUS,
  propCount, RIGHT_SECONDS, SIGN_GAP, SIGN_SECONDS, TRICKLE_EVERY,
} from '../src/tuning.ts';
import { playing, put, run, seeded, withSign } from './help.ts';
import { Match } from '../src/match.ts';

const ROOMS = ROOM_IDS.map((id) => rooms[id]);

/** Somewhere people can stand. */
const open = (s: Spot, room: Room, radius = PLAYER_RADIUS) => {
  const at = { ...s };
  pushOut(at, room, radius);
  return distance(at, s) < 1e-6;
};

test('every sign has its own id and sentence, and asks for what its level says', () => {
  assert.equal(new Set(signs.map((s) => s.id)).size, signs.length);
  assert.equal(new Set(signs.map((s) => s.text)).size, signs.length);
  for (const s of signs) {
    const props = propsFor(s).length;
    assert.ok(s.text.length <= 48, `"${s.text}" is too long`);
    if (s.level === 1) assert.equal((s.pose ? 1 : 0) + props + (s.place ? 1 : 0), 1, s.id);
    if (s.level === 2) assert.ok(s.pose && props > 0 && !s.place, s.id);
    if (s.level === 3) assert.notEqual(twistOf(s), 'none', s.id);
    // Someone left without a partner has to be able to do it at the stand-in, whatever else it asks for.
    if (s.partner) assert.ok(s.level === 3 && s.pose && props === 0 && !s.place, s.id);
    if (s.hold && s.near) assert.notEqual(s.hold, s.near, s.id);
    assert.ok(ROOMS.some((room) => fits(s, room)), `${s.id} has nowhere to be done`);
    assert.doesNotMatch(s.text, /exhibit|zoo|cage|chain/i);
  }
});

test('there are enough signs of each level that none is ever repeated, even in the same room every day', () => {
  const perDay = Math.floor(DAY_SECONDS / (SIGN_GAP + SIGN_SECONDS));
  assert.equal(perDay, 4);
  for (const room of ROOMS) {
    const here = signs.filter((s) => fits(s, room));
    for (const levels of Object.values(DAY_LEVELS)) {
      for (const level of [1, 2, 3]) {
        const days = levels.filter((l) => l === level).length;
        assert.ok(here.filter((s) => s.level === level).length >= days * perDay, `level ${level} in ${room.name}`);
      }
    }
    for (const twist of ['place', 'props', 'partner']) assert.ok(here.filter((s) => twistOf(s) === twist).length >= 4, `${twist} in ${room.name}`);
  }
});

test('there are never enough props to go round, but always one', () => {
  assert.deepEqual([2, 3, 4, 5, 6, 7, 8].map(propCount), [1, 2, 2, 3, 3, 4, 4]);
  for (let n = 2; n <= 8; n++) assert.ok(propCount(n) < n);
});

test('starting spots and prop spots are clear, and everything can be reached', () => {
  for (const room of ROOMS) {
    const { propSpots } = room;
    for (const s of starts) assert.ok(open(s, room), `start ${s.x}, ${s.z} in ${room.name}`);
    for (const s of propSpots) assert.ok(open(s, room, PROP_RADIUS), `prop ${s.x}, ${s.z} in ${room.name}`);
    for (const [i, a] of propSpots.entries()) {
      for (const b of propSpots.slice(i + 1)) assert.ok(distance(a, b) > PROP_RADIUS * 2, `${a.x}, ${a.z} is on ${b.x}, ${b.z}`);
    }
    // The most props there can be: one of each, and extras of two kinds for a full lobby.
    assert.ok(propSpots.length >= room.props.length + 2 * (propCount(8) - 1));
  }
});

test('all eight players fit at every place at once', () => {
  for (const room of ROOMS) {
    for (const id of room.places) {
      const found: Spot[] = [];
      for (let z = -EDGE_Z; z <= EDGE_Z; z += 0.1) {
        for (let x = -EDGE_X; x <= EDGE_X; x += 0.1) {
          const s = { x, z };
          if (isAt(s, id) && open(s, room) && found.every((f) => distance(f, s) >= PLAYER_RADIUS * 2)) found.push(s);
        }
      }
      assert.ok(found.length >= 8, `only ${found.length} fit at ${places[id].name}`);
    }
  }
});

/** Walks someone somewhere, as their controls would, and says how close they got. */
function walkTo(match: Match, id: string, to: Spot, close: number): number {
  const p = match.find(id)!;
  for (let i = 0; i < 200 && distance(p, to) > close; i++) {
    const far = distance(p, to);
    // Go round furniture by sidling along it when stuck.
    const was = { x: p.x, z: p.z };
    match.steer(id, (to.x - p.x) / far, (to.z - p.z) / far, 0);
    match.tick();
    if (distance(p, was) < 0.05) {
      match.steer(id, (to.z - p.z) / far, -(to.x - p.x) / far, 0);
      for (let n = 0; n < 8; n++) match.tick();
    }
  }
  match.steer(id, 0, 0, 0);
  return distance(p, to);
}

/** Goes to one of the room's places. Anything solid is walked up to from the front. */
function goTo(match: Match, id: string, place: keyof typeof places): void {
  const { x0, x1, z0, z1 } = places[place].box;
  const x = (x0 + x1) / 2;
  const isSolid = match.room.solids.includes(places[place].box);
  walkTo(match, id, isSolid ? { x, z: z1 + 0.8 } : { x, z: (z0 + z1) / 2 }, 0.4);
}

/** Does a sign from start to finish, as a player would without any help, and says whether it counted. */
function perform(match: Match, id: string, sign: Sign): boolean {
  const p = match.find(id)!;
  const nearest = (kind: string) => match.props.filter((prop) => prop.kind === kind && prop.by === null)
    .reduce((a, b) => (distance(b, p) < distance(a, p) ? b : a));
  if (sign.hold) {
    walkTo(match, id, nearest(sign.hold), GRAB_REACH * 0.7);
    match.grab(id);
    // Two kinds of prop can be in reach, but the one the sign says to hold is picked first.
    assert.equal(match.heldBy(p)?.kind, sign.hold, `${sign.id}: grabbed the wrong thing`);
  }
  if (sign.near) walkTo(match, id, nearest(sign.near), NEAR_REACH * 0.7);
  if (sign.place) goTo(match, id, sign.place);
  // Nobody wants to be their partner.
  if (sign.partner) goTo(match, id, match.room.standIn);
  if (sign.pose) match.pose(id, sign.pose);
  for (let i = 0; i < 12; i++) match.tick();
  return p.doing;
}

test('every sign can be done in every room it’s used in with the props there are, for 2 to 8 players', () => {
  const done: Record<RoomId, number> = { living: 0, office: 0 };
  for (const room of ROOMS) {
    for (const sign of signs.filter((s) => fits(s, room))) {
      done[room.id]++;
      for (let n = 2; n <= 8; n++) {
        const where = `${sign.id} with ${n} in ${room.name}`;
        const match = playing(n, 3, n * 31 + signs.indexOf(sign), room.id);
        // Wherever everyone happens to be standing, with the last sign's props left about.
        match.startSign(sign);
        for (const kind of propsFor(sign)) {
          assert.equal(match.props.filter((p) => p.kind === kind).length, propCount(n), where);
        }
        // One player on their own, against the clock.
        assert.ok(perform(match, 'p1', sign), where);
        assert.equal(match.sign, sign, `${where} took too long`);
        assert.equal(match.find('p1')!.firsts, sign.partner ? 0 : 1, where);
      }
    }
  }
  assert.ok(done.living >= 30 && done.office >= 30, JSON.stringify(done));
});

// --- Signs for two ---

const forTwo = signs.filter((s) => s.partner);

test('partners: every pair does it, for 2 to 8 players, and an odd one out does it with the stand-in', () => {
  for (const room of ROOMS) {
    for (const sign of forTwo.filter((s) => fits(s, room))) {
      for (let n = 2; n <= 8; n++) {
        const where = `${sign.id} with ${n} in ${room.name}`;
        const match = playing(n, 3, n, room.id);
        match.startSign(sign);
        // Along the front in twos, further from each other than from their partner.
        match.players.forEach((p, i) => put(p, -4.4 + Math.floor(i / 2) * 2.6 + (i % 2), 3.4));
        const odd = n % 2 ? match.players.at(-1)! : null;
        if (odd) goTo(match, odd.id, room.standIn);
        for (const p of match.players) match.pose(p.id, sign.pose!);
        /** On the floor, in the air, or already picked up. */
        const thrown = () => match.peanuts.length + match.players.reduce((sum, p) => sum + p.score, 0);
        run(match, RIGHT_SECONDS + 0.05);
        for (const [i, p] of match.players.entries()) {
          assert.equal(p.doing, true, where);
          assert.equal(p.partner, p === odd ? null : `p${(i ^ 1) + 1}`, where);
          assert.equal(p.firsts, p === odd ? 0 : 1, where);
        }
        // They were all on the same tick, so every pair was first. The odd one out gets the steady peanuts.
        assert.equal(thrown(), BURST * (n - (odd ? 1 : 0)), where);
        run(match, TRICKLE_EVERY);
        assert.equal(thrown(), BURST * (n - (odd ? 1 : 0)) + n, where);
      }
    }
  }
});

test('a third person doing it right beside a pair doesn’t count, until one of the pair stops', () => {
  const match = withSign('feet', 3);
  const [a, b, c] = match.players;
  put(a!, 0, 3);
  put(b!, 1, 3);
  put(c!, 2, 3);
  for (const p of match.players) match.pose(p.id, 'sit');
  run(match, 1);
  // The middle one's pair is whoever was nearest, and the first of two just as near.
  assert.deepEqual(match.players.map((p) => p.partner), ['p2', 'p1', null]);
  assert.deepEqual(match.players.map((p) => p.doing), [true, true, false]);
  match.pose('p1', 'wave');
  run(match, RIGHT_SECONDS + 0.05);
  assert.deepEqual(match.players.map((p) => p.partner), [null, 'p3', 'p2']);
  assert.deepEqual(match.players.map((p) => p.doing), [false, true, true]);
  assert.equal(c!.firsts, 0, 'there’s only one burst');
});

test('partners have to be near each other, and both be doing it', () => {
  const match = withSign('feet', 2);
  const [a, b] = match.players;
  const together = (far: number) => {
    put(a!, 0, 3);
    put(b!, far, 3);
    match.pose('p1', 'sit');
    run(match, 1);
    return a!.partner;
  };
  match.pose('p2', 'sit');
  assert.equal(together(PARTNER_REACH + 0.05), null);
  assert.equal(together(PARTNER_REACH - 0.05), 'p2');
  assert.equal(together(PARTNER_KEEPS - 0.05), 'p2', 'a pair can drift apart a little');
  assert.equal(together(PARTNER_KEEPS + 0.05), null);
  put(b!, 1, 3);
  match.pose('p2', 'wave');
  run(match, 1);
  assert.deepEqual([a!.partner, a!.doing], [null, false]);
});

test('the stand-in earns the steady peanuts and leaves the burst for the first pair, who can include whoever was there', () => {
  const match = withSign('meeting', 2);
  const { x1, z0 } = places.plant.box;
  const a = put(match.players[0]!, x1 + 1, z0);
  const b = put(match.players[1]!, 5, 3.4);
  match.pose('p1', 'dance');
  run(match, 1);
  assert.deepEqual([a.doing, a.firsts, match.firstDone, match.peanuts.length], [true, 0, false, 0]);
  put(b, x1 + 2, z0);
  match.pose('p2', 'dance');
  run(match, RIGHT_SECONDS + 0.05);
  assert.deepEqual([a.firsts, b.firsts, a.doing, b.doing], [1, 1, true, true]);
});

test('partners split up when one’s shoved, caught or leaves', () => {
  for (const how of ['shove', 'caught', 'leave']) {
    const match = withSign('feet', 3);
    const [a, b, c] = match.players;
    put(a!, 0, 3);
    put(b!, 1, 3);
    put(c!, 2, 3, -Math.PI / 2);
    match.pose('p1', 'sit');
    match.pose('p2', 'sit');
    run(match, 1);
    assert.equal(a!.partner, 'p2');
    if (how === 'shove') match.shove('p3');
    else if (how === 'caught') match.stopThem(b!);
    else match.leave('p2');
    run(match, 0.1);
    assert.deepEqual([a!.partner, a!.doing], [null, false], how);
  }
});

test('as many can hold a prop at once as there are props', () => {
  const match = playing(8, 3, 5);
  match.startSign(signById('lamp-dance')!);
  const lamps = match.props.filter((p) => p.kind === 'lamp');
  lamps.forEach((lamp, i) => { lamp.by = `p${i + 1}`; });
  for (const p of match.players) match.pose(p.id, 'dance');
  for (let i = 0; i < 10; i++) match.tick();
  assert.deepEqual(match.players.map((p) => p.doing), [true, true, true, true, false, false, false, false]);
});

const me = (over: Partial<Actor> = {}): Actor => ({ id: 'me', x: 3.8, z: 1, pose: null, partner: null, ...over });
const prop = (kind: PropSpot['kind'], x: number, z: number, by: string | null = null): PropSpot => ({ kind, x, z, by });
const right = (id: string, who: Actor, props: PropSpot[] = []) => {
  const sign = signById(id)!;
  return isRight(sign, who, props, fits(sign, rooms.living) ? rooms.living : rooms.office);
};

test('a pose sign: right, nearly right and wrong', () => {
  assert.equal(right('wave', me({ pose: 'wave' })), true);
  assert.equal(right('wave', me({ pose: 'dance' })), false);
  assert.equal(right('wave', me()), false);
});

test('a sign to hold something: it has to be the right thing, and yours', () => {
  assert.equal(right('one-shoe', me(), [prop('shoe', 3.8, 1, 'me')]), true);
  assert.equal(right('one-shoe', me(), [prop('banana', 3.8, 1, 'me')]), false);
  assert.equal(right('one-shoe', me(), [prop('shoe', 3.8, 1.1)]), false, 'at their feet');
  assert.equal(right('one-shoe', me(), [prop('shoe', 3.8, 1.1, 'them')]), false, 'someone else has it');
});

test('a pose with something held needs both', () => {
  const lamp = prop('lamp', 3.8, 1, 'me');
  assert.equal(right('lamp-dance', me({ pose: 'dance' }), [lamp]), true);
  assert.equal(right('lamp-dance', me({ pose: 'wave' }), [lamp]), false);
  assert.equal(right('lamp-dance', me({ pose: 'dance' }), []), false);
  assert.deepEqual(partsOf(signById('lamp-dance')!, me({ pose: 'dance' }), [], rooms.living).map((p) => [p.need, p.ok]), [['hold', false], ['pose', true]]);
});

test('close to a prop: on the floor, in your hands or in someone else’s, but not across the room', () => {
  const wave = me({ pose: 'wave' });
  assert.equal(right('toast', wave, [prop('toaster', 3.8, 1 + NEAR_REACH - 0.01)]), true);
  assert.equal(right('toast', wave, [prop('toaster', 3.8, 1 + NEAR_REACH + 0.01)]), false);
  assert.equal(right('toast', wave, [prop('toaster', 3.8, 1, 'me')]), true);
  assert.equal(right('toast', wave, [prop('toaster', 3, 1, 'them')]), true);
  assert.equal(right('toast', me(), [prop('toaster', 3.8, 1)]), false);
});

test('two props: one in your hands, and the other close by', () => {
  const duck = prop('duck', 3.8, 1, 'me');
  assert.equal(right('duck-toaster', me(), [duck, prop('toaster', 3, 1)]), true);
  assert.equal(right('duck-toaster', me(), [duck, prop('toaster', 0, 1)]), false);
  assert.equal(right('duck-toaster', me(), [prop('duck', 3.8, 1), prop('toaster', 3, 1, 'me')]), false, 'the wrong way round');
});

test('a sign for two: with a partner, or at the stand-in', () => {
  const { box, reach } = places.mailbox;
  assert.equal(right('feet', me({ pose: 'sit', partner: 'them' })), true);
  assert.equal(right('feet', me({ pose: 'wave', partner: 'them' })), false);
  assert.equal(right('feet', me({ pose: 'sit' })), false);
  assert.equal(right('feet', me({ x: box.x1 + reach - 0.01, z: 0.6, pose: 'sit' })), true);
});

test('a sign for somewhere in the room needs you there, doing it', () => {
  const { box, reach } = places.mailbox;
  assert.equal(right('mailbox-sleep', me({ x: box.x1 + reach - 0.01, z: 0.6, pose: 'lie' })), true);
  assert.equal(right('mailbox-sleep', me({ x: box.x1 + reach + 0.01, z: 0.6, pose: 'lie' })), false);
  assert.equal(right('mailbox-sleep', me({ x: box.x1 + 1, z: 0.6, pose: 'sit' })), false);
  assert.equal(right('rug-lamp', me({ x: 0, z: 0, pose: 'sit' }), [prop('lamp', 0, 0, 'me')]), true);
  assert.equal(right('rug-lamp', me({ x: -4, z: -2, pose: 'sit' }), [prop('lamp', -4, -2, 'me')]), false);
});

test('no sign is ever repeated, for 3 days or 5, and the first day is simple', () => {
  for (const days of [3, 5]) {
    for (let seed = 1; seed <= 20; seed++) {
      const match = new Match(['a', 'b', 'c'], { days, random: seeded(seed * 77) });
      const seen: [number, Sign, RoomId][] = [];
      let feeds = 0;
      let wasFeeding = false;
      while (!match.finished) {
        match.tick();
        if (match.feeding && !wasFeeding) feeds++;
        wasFeeding = !!match.feeding;
        if (match.sign && seen.at(-1)?.[1] !== match.sign) seen.push([match.day, match.sign, match.room.id]);
      }
      assert.equal(match.day, days);
      // From day 2, feeding time has one sign's place, and a monkey might swap one for another.
      assert.equal(feeds, days - 1);
      assert.equal(seen.length, days * 4 - feeds + match.swaps);
      assert.ok(match.swaps <= days - 1);
      assert.equal(new Set(seen.map(([, s]) => s.id)).size, seen.length);
      for (const [day, s, room] of seen) {
        assert.equal(s.level, DAY_LEVELS[days]![day - 1]);
        assert.ok(fits(s, rooms[room]), `${s.id} in ${room}`);
      }
      // The last day has some of everything.
      assert.equal(new Set(seen.filter(([day]) => day === days).map(([, s]) => twistOf(s))).size, 3);
      assert.equal(seen[0]![1].level, 1);
    }
  }
});

test('the room is picked at random each day, and stays the same all day', () => {
  const orders = new Set<string>();
  for (let seed = 1; seed <= 60; seed++) {
    const match = new Match(['a', 'b'], { random: seeded(seed * 35_000_011) });
    const days: string[] = [];
    while (!match.finished) {
      days[match.day - 1] ??= match.room.id;
      assert.equal(match.view().room, days[match.day - 1]);
      assert.ok(match.props.every((p) => match.room.props.includes(p.kind)));
      match.tick();
    }
    orders.add(days.join());
  }
  assert.equal(orders.size, 8, 'every way it can go');
});
