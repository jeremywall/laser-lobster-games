import assert from 'node:assert/strict';
import { test } from 'node:test';
import { eventAt, Match } from '../src/match.ts';
import { handsOf } from '../src/shared.ts';
import type { EventKind } from '../src/shared.ts';
import { Bot } from '../src/bot.ts';
import { EVENT_REACHES, EVENT_WARNING, EVENTS, FIRST_POINTS, HAND_APART, HAND_WANDER, JOLT_EVERY, ROUND_CHOICES, SHADOW_SECONDS } from '../src/tuning.ts';
import { lifted, place, run, seeded, spread, started, until } from './help.ts';

const near = (a: number, b: number, by = 0.06) => assert.ok(Math.abs(a - b) <= by, `${a} is not ${b}`);
const KINDS = Object.keys(EVENTS) as EventKind[];

/** A game where 'a' fits, with this event at this reach. */
function odd(kind: EventKind, reach = 1, ids = ['a', 'b', 'c', 'd'], right = ['a']): Match {
  const match = started(ids, right);
  match.event = eventAt(kind, reach);
  match.junk = [];
  match.otherSpots = match.otherSpots.map(() => ({ x: 5, z: 1.5 }));
  return match;
}

test('each event gives a short warning, starts, and ends, before the hand closes or with it', () => {
  for (const kind of KINDS) {
    for (let reach = 1; reach <= EVENT_REACHES; reach++) {
      const match = odd(kind, reach);
      const times: Record<string, number> = {};
      while (match.phase === 'play') {
        const { event } = match.view();
        times[event ? event.stage : times.on ? 'over' : 'before'] ??= match.now;
        if (event) assert.equal(event.kind, kind);
        match.tick();
      }
      near(times.on! - times.warn!, EVENT_WARNING);
      near(times.over! - times.on!, EVENTS[kind].lasts);
      assert.equal(match.view().event, null);
    }
  }
});

test('events are over once the round is', () => {
  const match = odd('dark');
  until(match, () => match.isDark());
  match.leave('a');
  match.tick();
  assert.equal(match.phase, 'scores');
  assert.equal(match.view().event, null);
  assert.ok(!match.isDark());
});

test('there’s at most one a round, only in the second half of the game, always in the last, and never the same twice running', () => {
  for (const rounds of ROUND_CHOICES) {
    const seen = new Set<EventKind>();
    let quiet = 0;
    for (let seed = 1; seed <= 40; seed++) {
      const match = new Match(['a', 'b'], { rounds, random: seeded(seed) });
      let last: EventKind | null = null;
      for (let round = 1; round <= rounds; round++) {
        until(match, () => match.round === round && match.phase === 'ready');
        const { event } = match;
        if (round <= rounds / 2) assert.equal(event, null, `round ${round} of ${rounds}`);
        else if (!event) quiet++;
        if (round === rounds) assert.ok(event);
        if (!event) continue;
        assert.notEqual(event.kind, last);
        last = event.kind;
        seen.add(event.kind);
        until(match, () => match.phase !== 'ready');
      }
    }
    assert.equal(seen.size, KINDS.length);
    assert.ok(quiet > 0, 'some rounds have none');
  }
});

test('nobody is told about an event before its warning', () => {
  const match = odd('hands');
  assert.equal(match.view().event, null);
  assert.ok(!JSON.stringify(match.view()).includes('otherSpots'));
});

test('shake: throws everyone about a few times, and then they can carry on', () => {
  const match = odd('shake');
  until(match, () => match.eventNow() !== null);
  const before = match.players.map((p) => p.x);
  run(match, 0.3);
  match.players.forEach((p, i) => assert.ok(Math.abs(p.x - before[i]!) > 0.5, `${p.id} only moved ${p.x - before[i]!}`));
  until(match, () => match.eventNow() === null);
  const jolts = Math.ceil(EVENTS.shake.lasts / JOLT_EVERY);
  for (const p of match.players) assert.deepEqual([p.jolted, p.shoved, p.shovedBy], [jolts, 0, null]);
  run(match, 1);
  for (const p of match.players) assert.equal(p.jolted, jolts);
});

test('hands: a second one comes down at the same time, somewhere else, for two reaches', () => {
  const match = odd('hands', 2);
  const both = new Map<number, boolean>();
  while (match.phase === 'play') {
    match.tick();
    const { hand, other } = match.view();
    if (!hand) continue;
    both.set(hand.n, other !== null);
    if (other) assert.deepEqual([other.n, other.stage, other.left], [hand.n, hand.stage, hand.left]);
  }
  assert.deepEqual([...both.values()], [false, true, true, false, false]);
  for (let seed = 1; seed <= 100; seed++) {
    const { spots, otherSpots } = new Match(['a', 'b'], { random: seeded(seed) });
    spots.forEach((s, i) => assert.ok(Math.hypot(s.x - otherSpots[i]!.x, s.z - otherSpots[i]!.z) >= HAND_APART - 2 * HAND_WANDER));
  }
});

test('hands: each grabs somebody, and two right items picked together are both first', () => {
  const match = odd('hands', 1, ['a', 'b', 'c', 'd', 'e'], ['a', 'b']);
  until(match, () => match.hand?.stage === 'drop');
  assert.equal(handsOf(match).length, 2);
  spread(match);
  place(match.find('a')!, 0, 0);
  place(match.find('b')!, 5, 1.5);
  until(match, () => match.hand?.stage === 'lift');
  assert.deepEqual([match.hand!.caught, match.other!.caught], ['a', 'b']);
  assert.deepEqual([match.find('a')!.score, match.find('b')!.score], [FIRST_POINTS, FIRST_POINTS]);
  lifted(match);
  assert.equal(match.phase, 'scores');

  const mixed = odd('hands');
  until(mixed, () => mixed.hand?.stage === 'drop');
  spread(mixed);
  place(mixed.find('b')!, 0, 0);
  place(mixed.find('a')!, 5, 1.5);
  until(mixed, () => mixed.hand?.stage === 'lift');
  assert.deepEqual([mixed.hand!.right, mixed.other!.right], [false, true]);
  // Leaving while in the other hand empties that one.
  mixed.leave('a');
  assert.deepEqual([mixed.view().hand!.caught, mixed.view().other!.caught], ['b', null]);
  lifted(mixed);
  assert.equal(mixed.find('b')!.status, 'tossed');
});

test('dark: the shadow has begun when the lights come back, with time left to get out from under it', () => {
  const match = odd('dark');
  until(match, () => match.isDark());
  assert.equal(match.hand, null);
  until(match, () => !match.isDark());
  assert.equal(match.hand!.stage, 'shadow');
  const left = match.hand!.ends - match.now;
  assert.ok(left > 0.9 && left < SHADOW_SECONDS - 0.5, `${left} s left`);
});

test('dark: bots can’t see the shadow or anyone else', () => {
  // Two games the same in every way but where the hand comes down.
  const paths = [{ x: 0, z: 0 }, { x: -5, z: 1 }].map((spot) => {
    const match = odd('dark');
    match.spots = match.spots.map(() => spot);
    const bot = new Bot('a', seeded(5));
    until(match, () => {
      bot.think(match);
      return match.hand !== null && !match.isDark();
    });
    return [match.find('a')!.x, match.find('a')!.z];
  });
  assert.deepEqual(paths[0], paths[1]);
});
