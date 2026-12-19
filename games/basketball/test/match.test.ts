import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Player } from '@lobster/game-sdk';
import { Bot } from '../src/bot.ts';
import { FIRE_MAKES, FIRE_SECONDS, INBOUND_DELAY, Match, RESERVE_GIVE } from '../src/match.ts';
import type { MatchOptions } from '../src/match.ts';
import { baseOdds, makeChance, timing } from '../src/shot.ts';
import {
  ARC, beyondArc, HOOP, METER_PEAK, meterFill, OVERTIME_LINEUP_SECONDS, READY_SECONDS, SHOT_CLOCK, TOP_OF_KEY,
} from '../src/shared.ts';
import { makeTeams, teamSize } from '../src/teams.ts';

function seeded(seed: number) {
  return () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };
}

const people = (n: number, bots = 0): Player[] => [
  ...Array.from({ length: n }, (_, i) => ({ id: `p${i + 1}`, name: `P${i + 1}`, color: `#00000${i}` })),
  ...Array.from({ length: bots }, (_, i) => ({ id: `bot-${i + 1}`, name: `B${i + 1}`, color: `#11111${i}`, isBot: true })),
];

function run(match: Match, seconds: number) {
  for (let i = 0; i < Math.round(seconds * 20); i++) match.tick();
}

/** A 2v2 just after the tip-off, with p1 and p2 on Red and Blue, and nobody else moving. */
function started(options: Partial<MatchOptions> = {}, seed = 1) {
  const match = new Match(people(2), { teamSize: 2, ...options }, seeded(seed));
  run(match, READY_SECONDS + 0.05);
  assert.equal(match.phase, 'play');
  return match;
}

function put(match: Match, id: string, x: number, z: number) {
  const l = match.lobster(id)!;
  Object.assign(l, { x, z, vx: 0, vz: 0, y: 0, act: 'none', actT: 0 });
  return l;
}

/** Gives `id` the ball, standing at (x, z), with everyone else far away on the other side. */
function give(match: Match, id: string, x: number, z: number, cleared = true) {
  const l = put(match, id, x, z);
  match.lobsters.forEach((o, i) => {
    if (o !== l) put(match, o.id, -7 + i * 0.9, 13.5);
  });
  match.ball.holder = id;
  match.ball.flight = null;
  match.ball.reserved = null;
  match.dead = false;
  match.offense = l.team;
  match.cleared = cleared;
  match.shotClock = SHOT_CLOCK;
  return l;
}

/** Shoots with a perfect release and waits for the ball to land. */
function shootPerfect(match: Match, id: string) {
  match.primary(id);
  match.release(id, METER_PEAK);
  run(match, 2.5);
}

test('people are spread evenly across the teams in lobby order, and bots fill the rest', () => {
  for (const size of [2, 3, 4]) {
    for (let n = 1; n <= size * 2; n++) {
      const roster = makeTeams(people(n), size);
      assert.equal(roster.length, size * 2);
      assert.equal(roster.filter((r) => r.team === 0).length, size);
      const red = roster.filter((r) => r.team === 0 && !r.bot).length;
      const blue = roster.filter((r) => r.team === 1 && !r.bot).length;
      assert.ok(Math.abs(red - blue) <= 1, `${n} people at ${size}v${size}`);
      assert.equal(roster.find((r) => r.id === 'p1')!.team, 0);
      if (n > 1) assert.equal(roster.find((r) => r.id === 'p2')!.team, 1);
      assert.equal(new Set(roster.map((r) => r.id)).size, size * 2);
    }
  }
  // The lobby's bots go in before made-up ones.
  const roster = makeTeams(people(1, 2), 2);
  assert.deepEqual(roster.filter((r) => r.bot).map((r) => r.id).slice(0, 2), ['bot-1', 'bot-2']);
  assert.equal(teamSize('3'), 3);
  assert.equal(teamSize('9'), 2);
  assert.equal(teamSize(undefined), 2);
});

test('the meter peaks and falls, and the timing is best on the peak', () => {
  assert.equal(meterFill(0), 0);
  assert.equal(meterFill(METER_PEAK), 1);
  assert.ok(meterFill(METER_PEAK * 1.5) < 1);
  assert.equal(timing(METER_PEAK, false).perfect, true);
  assert.ok(timing(METER_PEAK + 0.2, false).quality < timing(METER_PEAK + 0.1, false).quality);
  // A dunk's sweet spot is wider.
  assert.ok(timing(METER_PEAK + 0.2, true).quality > timing(METER_PEAK + 0.2, false).quality);
  assert.equal(timing(METER_PEAK + 0.12, true).perfect, true);
});

test('the shot odds fall with bad timing, distance and a defender, and rise on fire', () => {
  const shot = { hold: METER_PEAK + 0.15, distance: 4, defender: 10, dunk: false, onFire: false };
  const base = makeChance(shot);
  assert.ok(makeChance({ ...shot, hold: METER_PEAK }) > base, 'a perfect release');
  assert.ok(makeChance({ ...shot, hold: METER_PEAK + 0.3 }) < base, 'late');
  assert.ok(makeChance({ ...shot, distance: ARC + 1 }) < base, 'further out');
  assert.ok(makeChance({ ...shot, defender: 0.8 }) < base, 'a defender close');
  assert.ok(makeChance({ ...shot, defender: 1.8 }) > makeChance({ ...shot, defender: 0.8 }), 'closer is worse');
  assert.ok(makeChance({ ...shot, onFire: true }) > base, 'on fire');
  assert.ok(baseOdds(1, true) > baseOdds(1, false), 'dunks are easiest');

  // Rolled by the server with its random: a perfect release from close in goes in far more often.
  const tally = (hold: number) => {
    let made = 0;
    for (let seed = 1; seed <= 60; seed++) {
      const match = started({}, seed);
      give(match, 'p1', 0, HOOP.z + 4);
      shootPerfectWith(match, 'p1', hold);
      if (match.score[0] > 0) made++;
    }
    return made;
  };
  assert.ok(tally(METER_PEAK) > tally(METER_PEAK + 0.35) + 15);
});

function shootPerfectWith(match: Match, id: string, hold: number) {
  match.primary(id);
  match.release(id, hold);
  run(match, 2.5);
}

test('scoring: 2 inside the arc, 3 outside, and 2 for a dunk', () => {
  let match = started({ shots: 'make' });
  give(match, 'p1', 0, HOOP.z + 4);
  shootPerfect(match, 'p1');
  assert.deepEqual(match.score, [2, 0]);

  match = started({ shots: 'make' });
  give(match, 'p1', 0, HOOP.z + ARC + 1);
  assert.ok(beyondArc(0, HOOP.z + ARC + 1));
  shootPerfect(match, 'p1');
  assert.deepEqual(match.score, [3, 0]);

  match = started({ shots: 'make' });
  const l = give(match, 'p1', 0, HOOP.z + 2);
  l.vz = -4; // Running at the hoop.
  match.primary('p1');
  assert.equal(l.act, 'windup');
  assert.equal(l.dunk, true);
  match.release('p1', METER_PEAK);
  assert.equal(l.act, 'dunk');
  run(match, 1);
  assert.deepEqual(match.score, [2, 0]);
  assert.ok(match.events.some((e) => e.kind === 'dunk'));
});

test('after a score the other team takes the ball at the top of the key', () => {
  const match = started({ shots: 'make' });
  give(match, 'p1', 0, HOOP.z + 4);
  shootPerfect(match, 'p1');
  run(match, INBOUND_DELAY);
  assert.equal(match.offense, 1);
  assert.equal(match.ball.reserved, 1);
  assert.deepEqual([match.ball.x, match.ball.z], [TOP_OF_KEY.x, TOP_OF_KEY.z]);
  // Red can't pick it up there.
  const red = put(match, 'p1', TOP_OF_KEY.x, TOP_OF_KEY.z);
  run(match, 0.2);
  assert.equal(match.ball.holder, null);
  put(match, red.id, 5, 5);
  // Nobody comes for it: it's handed to the nearest Blue lobster.
  run(match, RESERVE_GIVE);
  assert.equal(match.holder?.team, 1);
});

test('a missed shot comes off the rim, and a defensive rebound must be cleared', () => {
  const match = started({ shots: 'miss' });
  give(match, 'p1', 0, HOOP.z + 4);
  match.primary('p1');
  match.release('p1', METER_PEAK);
  run(match, 1.0);
  assert.ok(match.events.some((e) => e.kind === 'clank'));
  // Blue stands where it lands and takes it.
  const f = match.ball.flight!;
  assert.equal(f.kind, 'loose');
  assert.ok(Math.hypot(f.to[0] - HOOP.x, f.to[2] - HOOP.z) < 6, 'the rebound lands near the rim');
  put(match, 'p2', f.to[0], f.to[2]);
  run(match, 1);
  assert.equal(match.ball.holder, 'p2');
  assert.equal(match.offense, 1);
  assert.equal(match.cleared, false);
  assert.equal(match.shotClock > SHOT_CLOCK - 1.1, true);

  // Inside the arc they can't shoot yet.
  put(match, 'p2', 0, HOOP.z + 3);
  match.primary('p2');
  assert.equal(match.lobster('p2')!.act, 'none');
  assert.ok(match.events.some((e) => e.kind === 'clear'));
  // Out past the arc, it's cleared, and then they can.
  put(match, 'p2', 0, HOOP.z + ARC + 0.5);
  run(match, 0.05);
  assert.equal(match.cleared, true);
  put(match, 'p2', 0, HOOP.z + 3);
  match.primary('p2');
  assert.equal(match.lobster('p2')!.act, 'windup');
});

test('a steal knocks the ball loose, and picking it up changes possession', () => {
  for (let seed = 1; seed < 50; seed++) {
    const match = started({}, seed);
    give(match, 'p1', 0, 9);
    const thief = put(match, 'p2', 0.8, 9);
    match.secondary('p2');
    if (!match.ball.flight) continue; // The swipe missed: try another seed.
    assert.equal(match.ball.flight.kind, 'loose');
    assert.ok(match.events.some((e) => e.kind === 'steal'));
    const to = match.ball.flight.to;
    put(match, 'p1', -7, 13);
    put(match, thief.id, to[0], to[2]);
    run(match, 1);
    assert.equal(match.ball.holder, 'p2');
    assert.equal(match.offense, 1);
    assert.equal(match.cleared, beyondArc(thief.x, thief.z));
    assert.equal(match.stats.get('p2')!.steals, 1);
    return;
  }
  assert.fail('no swipe ever worked');
});

test('the shot clock running out gives the other team the ball', () => {
  const match = started();
  give(match, 'p1', 0, 9);
  run(match, SHOT_CLOCK + 0.1);
  assert.ok(match.events.some((e) => e.kind === 'shotClock'));
  assert.equal(match.offense, 1);
  assert.equal(match.ball.reserved, 1);
  assert.equal(match.ball.holder, null);
});

test('a ball knocked out of bounds goes to the team that did not touch it', () => {
  const match = started();
  give(match, 'p1', 6.8, 9);
  // Blue knocks it over the sideline.
  match.lastTouch = 1;
  match.ball.holder = null;
  match.ball.flight = { kind: 'loose', from: [6.8, 1, 9], to: [8.5, 0.13, 9], start: match.time, lasts: 0.3, peak: 0.3 };
  put(match, 'p1', -7, 13);
  run(match, 0.5);
  assert.ok(match.events.some((e) => e.kind === 'out'));
  assert.equal(match.ball.reserved, 0);
  assert.ok(Math.abs(match.ball.x) < 7.5);
});

test('three makes in a row sets you on fire, until the other team scores', () => {
  const match = started({ shots: 'make' });
  for (let i = 0; i < FIRE_MAKES; i++) {
    give(match, 'p1', 0, HOOP.z + 4);
    shootPerfect(match, 'p1');
  }
  assert.ok(match.lobster('p1')!.fire > FIRE_SECONDS - 3);
  assert.ok(match.events.some((e) => e.kind === 'fire'));
  give(match, 'p2', 0, HOOP.z + 4);
  shootPerfect(match, 'p2');
  assert.equal(match.lobster('p1')!.fire, 0);

  // A miss breaks the run.
  const again = started({ shots: 'make' });
  give(again, 'p1', 0, HOOP.z + 4);
  shootPerfect(again, 'p1');
  give(again, 'p1', 0, HOOP.z + 4);
  shootPerfect(again, 'p1');
  again.lobster('p1')!.streak = 0;
  give(again, 'p1', 0, HOOP.z + 4);
  shootPerfect(again, 'p1');
  assert.equal(again.lobster('p1')!.fire, 0);
});

test('a well-timed jump close to the shooter blocks the shot', () => {
  const match = started({ shots: 'make' });
  give(match, 'p1', 0, HOOP.z + 4);
  const d = put(match, 'p2', 0, HOOP.z + 3.2);
  match.primary('p1');
  run(match, 0.3);
  match.primary('p2'); // Jump.
  run(match, 0.2);
  assert.ok(d.y > 0.45);
  match.release('p1', METER_PEAK);
  run(match, 0.1);
  assert.ok(match.events.some((e) => e.kind === 'block'));
  run(match, 2);
  assert.deepEqual(match.score, [0, 0]);

  // Standing still, the same defender doesn't block it.
  const calm = started({ shots: 'make' });
  give(calm, 'p1', 0, HOOP.z + 4);
  put(calm, 'p2', 0, HOOP.z + 3.2);
  shootPerfect(calm, 'p1');
  assert.deepEqual(calm.score, [2, 0]);
});

test('a tie at the buzzer goes to overtime, and in sudden death the next basket wins', () => {
  const match = started({ playSeconds: 2 });
  give(match, 'p1', 0, 9);
  run(match, 2.1);
  assert.equal(match.phase, 'overtime');
  assert.ok(match.events.some((e) => e.kind === 'overtime'));
  run(match, OVERTIME_LINEUP_SECONDS + 0.05);
  assert.ok(match.events.some((e) => e.kind === 'tipoff' && e.time > 2));
  // Still tied at the end of overtime: sudden death, with no clock.
  run(match, 61);
  assert.equal(match.phase, 'overtime');
  assert.equal(match.view('p1').clock, -1);
  match['shots'] = 'make';
  give(match, 'p2', 0, HOOP.z + ARC + 1);
  shootPerfect(match, 'p2');
  assert.equal(match.phase, 'done');
  assert.equal(match.winner, 1);
  assert.deepEqual(match.winnerIds(), ['p2']);
});

test('a shot in the air at the buzzer still counts', () => {
  const match = started({ playSeconds: 1, shots: 'make' });
  give(match, 'p1', 0, HOOP.z + 4);
  run(match, 0.9);
  match.primary('p1');
  match.release('p1', METER_PEAK);
  run(match, 2);
  assert.equal(match.score[0], 2);
  assert.equal(match.phase, 'done');
  assert.equal(match.winner, 0);
});

test('on defence, a person can switch to the bot teammate nearest the ball', () => {
  const match = new Match(people(2), { teamSize: 2 }, seeded(3));
  run(match, READY_SECONDS + 0.05);
  const mate = match.lobsters.find((l) => l.team === 0 && l.id !== 'p1')!;
  give(match, 'p2', 0, 9);
  put(match, mate.id, 0.5, 9.5);
  match.switchTo('p1');
  assert.equal(match.controlled('p1')?.id, mate.id);
  assert.equal(match.lobster('p1')!.owner, null);
  assert.equal(match.view('p1').you, mate.id);
});

test('a pass goes to the teammate you face, and can be picked off', () => {
  const match = new Match(people(1), { teamSize: 2 }, seeded(4));
  run(match, READY_SECONDS + 0.05);
  const mate = match.lobsters.find((l) => l.team === 0 && l.id !== 'p1')!;
  const me = give(match, 'p1', 0, 9);
  put(match, mate.id, 3, 9);
  me.yaw = Math.PI / 2; // Facing +x, toward the teammate.
  match.secondary('p1');
  assert.equal(match.ball.flight?.kind, 'pass');
  run(match, 1);
  assert.equal(match.ball.holder, mate.id);

  // A defender standing in the lane takes it.
  const opp = match.lobsters.find((l) => l.team === 1)!;
  give(match, 'p1', 0, 9);
  put(match, mate.id, 4, 9);
  put(match, opp.id, 2, 9);
  match.lobster('p1')!.yaw = Math.PI / 2;
  match.secondary('p1');
  run(match, 1);
  assert.equal(match.holder?.team, 1);
});

test('bots play whole games against each other without getting stuck', () => {
  for (const size of [2, 3, 4]) {
    const match = new Match(people(0, 0), { teamSize: size, playSeconds: 60 }, seeded(size * 7));
    const bots = match.lobsters.map((l) => new Bot(l.id, seeded(size * 100 + l.id.length * 13 + l.id.charCodeAt(5))));
    let longest = 0;
    let since = 0;
    let last = '';
    for (let i = 0; i < 20 * 400 && !match.finished; i++) {
      for (const bot of bots) bot.think(match);
      match.tick();
      const key = `${match.score}|${match.offense}`;
      since = key === last ? since + 1 : 0;
      last = key;
      if (match.phase === 'play') longest = Math.max(longest, since);
    }
    assert.equal(match.finished, true, `${size}v${size} finished`);
    assert.ok(match.score[0] + match.score[1] >= 4, `${size}v${size} scored ${match.score}`);
    // The ball changes hands or someone scores at least every 30 seconds.
    assert.ok(longest < 20 * 30, `${size}v${size} went ${longest / 20} s with nothing happening`);
    assert.ok(match.awards.some((a) => a.title === 'Top scorer'));
  }
});
