import assert from 'node:assert/strict';
import { test } from 'node:test';
import { distance, EDGE_X, EDGE_Z, isAt, PLACE_IDS, places, propSpots, pushOut, starts } from '../src/room.ts';
import type { Spot } from '../src/room.ts';
import { isRight, partsOf, propsFor, signById, signs } from '../src/signs.ts';
import type { Actor, PropSpot, Sign } from '../src/signs.ts';
import { DAY_LEVELS, DAY_SECONDS, GRAB_REACH, NEAR_REACH, PLAYER_RADIUS, PROP_RADIUS, propCount, SIGN_GAP, SIGN_SECONDS } from '../src/tuning.ts';
import { playing, seeded } from './help.ts';
import { Match } from '../src/match.ts';

/** Somewhere people can stand. */
const open = (s: Spot, radius = PLAYER_RADIUS) => {
  const at = { ...s };
  pushOut(at, radius);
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
    if (s.level === 3) assert.ok(s.place && (s.pose || props > 0), s.id);
    assert.doesNotMatch(s.text, /exhibit|zoo|cage|chain/i);
  }
});

test('there are enough signs of each level that none is ever repeated', () => {
  const perDay = Math.floor(DAY_SECONDS / (SIGN_GAP + SIGN_SECONDS));
  assert.equal(perDay, 4);
  for (const levels of Object.values(DAY_LEVELS)) {
    for (const level of [1, 2, 3]) {
      const days = levels.filter((l) => l === level).length;
      assert.ok(signs.filter((s) => s.level === level).length >= days * perDay, `level ${level}`);
    }
  }
});

test('there are never enough props to go round, but always one', () => {
  assert.deepEqual([2, 3, 4, 5, 6, 7, 8].map(propCount), [1, 2, 2, 3, 3, 4, 4]);
  for (let n = 2; n <= 8; n++) assert.ok(propCount(n) < n);
});

test('starting spots and prop spots are clear, and everything can be reached', () => {
  for (const s of starts) assert.ok(open(s), `start ${s.x}, ${s.z}`);
  for (const s of propSpots) assert.ok(open(s, PROP_RADIUS), `prop ${s.x}, ${s.z}`);
  for (const [i, a] of propSpots.entries()) {
    for (const b of propSpots.slice(i + 1)) assert.ok(distance(a, b) > PROP_RADIUS * 2, `${a.x}, ${a.z} is on ${b.x}, ${b.z}`);
  }
  // The most props there can be: one of each, and extras for a full lobby.
  assert.ok(propSpots.length >= 8 + propCount(8) - 1);
});

test('all eight players fit at every place at once', () => {
  for (const id of PLACE_IDS) {
    const found: Spot[] = [];
    for (let z = -EDGE_Z; z <= EDGE_Z; z += 0.1) {
      for (let x = -EDGE_X; x <= EDGE_X; x += 0.1) {
        const s = { x, z };
        if (isAt(s, id) && open(s) && found.every((f) => distance(f, s) >= PLAYER_RADIUS * 2)) found.push(s);
      }
    }
    assert.ok(found.length >= 8, `only ${found.length} fit at ${places[id].name}`);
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

/** Does a sign from start to finish, as a player would, and says whether it counted. */
function perform(match: Match, id: string, sign: Sign): boolean {
  const p = match.find(id)!;
  const kind = sign.hold ?? sign.near;
  if (kind) {
    const free = match.props.filter((prop) => prop.kind === kind && prop.by === null);
    const prop = free.reduce((a, b) => (distance(b, p) < distance(a, p) ? b : a));
    walkTo(match, id, prop, sign.hold ? GRAB_REACH * 0.7 : NEAR_REACH * 0.7);
    if (sign.hold) {
      match.grab(id);
      // Two kinds of prop can be in reach, but the one the sign needs is picked first.
      assert.equal(match.heldBy(p)?.kind, sign.hold, `${sign.id}: grabbed the wrong thing`);
    }
  }
  if (sign.place) {
    const { x0, x1, z0, z1 } = places[sign.place].box;
    const to = sign.place === 'tv' ? { x: (x0 + x1) / 2, z: z1 + 0.8 } : { x: (x0 + x1) / 2, z: (z0 + z1) / 2 };
    walkTo(match, id, to, sign.place === 'mailbox' ? 1.2 : 0.4);
  }
  if (sign.pose) match.pose(id, sign.pose);
  for (let i = 0; i < 12; i++) match.tick();
  return p.doing;
}

test('every sign can be done in the room with the props there are, for 2 to 8 players', () => {
  for (const sign of signs) {
    for (let n = 2; n <= 8; n++) {
      const match = playing(n, 3, n * 31 + signs.indexOf(sign));
      // Wherever everyone happens to be standing, with the last sign's props left about.
      match.startSign(sign);
      for (const kind of propsFor(sign)) {
        assert.equal(match.props.filter((p) => p.kind === kind).length, propCount(n), `${sign.id} with ${n}`);
      }
      // One player on their own, against the clock.
      assert.ok(perform(match, 'p1', sign), `${sign.id} with ${n} players`);
      assert.equal(match.sign, sign, `${sign.id} took too long`);
      assert.equal(match.find('p1')!.firsts, 1);
    }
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

const me = (over: Partial<Actor> = {}): Actor => ({ id: 'me', x: 3.8, z: 1, pose: null, ...over });
const prop = (kind: PropSpot['kind'], x: number, z: number, by: string | null = null): PropSpot => ({ kind, x, z, by });
const right = (id: string, who: Actor, props: PropSpot[] = []) => isRight(signById(id)!, who, props);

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
  assert.deepEqual(partsOf(signById('lamp-dance')!, me({ pose: 'dance' }), []).map((p) => [p.need, p.ok]), [['hold', false], ['pose', true]]);
});

test('close to a prop: on the floor, in your hands or in someone else’s, but not across the room', () => {
  const wave = me({ pose: 'wave' });
  assert.equal(right('toast', wave, [prop('toaster', 3.8, 1 + NEAR_REACH - 0.01)]), true);
  assert.equal(right('toast', wave, [prop('toaster', 3.8, 1 + NEAR_REACH + 0.01)]), false);
  assert.equal(right('toast', wave, [prop('toaster', 3.8, 1, 'me')]), true);
  assert.equal(right('toast', wave, [prop('toaster', 3, 1, 'them')]), true);
  assert.equal(right('toast', me(), [prop('toaster', 3.8, 1)]), false);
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
      const seen: [number, Sign][] = [];
      let feeds = 0;
      let wasFeeding = false;
      while (!match.finished) {
        match.tick();
        if (match.feeding && !wasFeeding) feeds++;
        wasFeeding = !!match.feeding;
        if (match.sign && seen.at(-1)?.[1] !== match.sign) seen.push([match.day, match.sign]);
      }
      assert.equal(match.day, days);
      // From day 2, feeding time has one sign's place, and a monkey might swap one for another.
      assert.equal(feeds, days - 1);
      assert.equal(seen.length, days * 4 - feeds + match.swaps);
      assert.ok(match.swaps <= days - 1);
      assert.equal(new Set(seen.map(([, s]) => s.id)).size, seen.length);
      for (const [day, s] of seen) assert.equal(s.level, DAY_LEVELS[days]![day - 1]);
      assert.equal(seen[0]![1].level, 1);
    }
  }
});
