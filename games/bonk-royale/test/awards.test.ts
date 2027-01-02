import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  AWARD_LOOKS, AWARDS_FEWEST, AWARDS_MOST, MARATHON_WALK, newTally, PACIFIST_SHOTS, pickAwards, SHARP_RANGE, TANK_TAKEN,
} from '../src/awards.ts';
import type { Entrant, Tally } from '../src/awards.ts';
import { Match } from '../src/match.ts';
import { AWARD_POP, AWARDS_AFTER, awardsShown, DONE_SECONDS, doneSeconds } from '../src/shared.ts';
import { giveGuns } from './guns.ts';

function entrant(id: string, more: Partial<Omit<Entrant, 'tally'>> = {}, tally: Partial<Tally> = {}): Entrant {
  return { id, bot: false, kills: 0, alive: true, by: '', ...more, tally: { ...newTally(), lasted: 100, ...tally } };
}
const kinds = (awards: [string, string, number][]) => awards.map(([kind]) => kind);
const winnerOf = (awards: [string, string, number][], kind: string) => awards.find(([k]) => k === kind)?.[1];

test('no awards in a solo game or with one player', () => {
  assert.deepEqual(pickAwards([entrant('a', { kills: 3 })], 100), []);
  assert.deepEqual(pickAwards([entrant('a', { kills: 3 }), entrant('b')], 100, true), []);
});

test('Bonk Master goes to the most knockouts, and Speed Run to the first one out', () => {
  const awards = pickAwards([
    entrant('a', { kills: 1, alive: false }, { lasted: 80 }),
    entrant('b', { kills: 3, alive: true }, { lasted: 200 }),
    entrant('c', { alive: false }, { lasted: 12 }),
  ], 200);
  assert.deepEqual(awards.slice(0, 2), [['bonk', 'b', 3], ['speedrun', 'c', 12]]);
});

test('only awards somebody earned are given', () => {
  // Nobody knocked anyone out, walked, or was out: nothing to give.
  const awards = pickAwards([entrant('a', { alive: true }, { shots: 99 }), entrant('b', { alive: true }, { shots: 99 })], 30);
  assert.deepEqual(awards, []);
});

test('each award has its own number', () => {
  const awards = pickAwards([
    entrant('a', {}, { pads: 7 }),
    entrant('b', {}, { eggs: 4 }),
    entrant('c', { alive: false, by: 'kraken' }, { slams: 2 }),
    entrant('d', {}, { aliens: 5 }),
    entrant('e', {}, { longest: SHARP_RANGE + 12.4 }),
  ], 100);
  assert.deepEqual(awards.map((a) => JSON.stringify(a)).sort(), [
    ['flyer', 'a', 7], ['eggs', 'b', 4], ['kraken', 'c', 2], ['aliens', 'd', 5], ['sharp', 'e', SHARP_RANGE + 12],
  ].map((a) => JSON.stringify(a)).sort());
  assert.equal(winnerOf(awards, 'flyer'), 'a');
  assert.equal(winnerOf(awards, 'eggs'), 'b');
  assert.equal(winnerOf(awards, 'kraken'), 'c');
  assert.equal(winnerOf(awards, 'aliens'), 'd');
  assert.equal(winnerOf(awards, 'sharp'), 'e');
  assert.equal(AWARD_LOOKS.flyer.says(7), '7 bounce pads');
  assert.equal(AWARD_LOOKS.bonk.says(1), '1 knockout');
});

test('never more than five, the most notable first', () => {
  const awards = pickAwards([
    entrant('a', { kills: 2, alive: true }),
    entrant('b', { kills: 1, alive: false }, { lasted: 10 }),
    entrant('c', {}, { eggs: 3 }),
    entrant('d', {}, { aliens: 1 }),
    entrant('e', {}, { pads: 2 }),
    entrant('f', {}, { walked: MARATHON_WALK + 10 }),
    entrant('g', { alive: true }, { taken: TANK_TAKEN + 1 }),
  ], 100);
  assert.equal(awards.length, AWARDS_MOST);
  assert.deepEqual(kinds(awards), ['bonk', 'eggs', 'aliens', 'speedrun', 'flyer']);
});

test('each player gets at most one if possible', () => {
  // a did it all, but b also bounced on a pad: b gets Frequent Flyer even though a bounced more.
  const awards = pickAwards([
    entrant('a', { kills: 1, alive: true }, { pads: 5, eggs: 2 }),
    entrant('b', { alive: false }, { pads: 2, lasted: 20 }),
  ], 100);
  assert.equal(winnerOf(awards, 'bonk'), 'a');
  assert.equal(winnerOf(awards, 'speedrun'), 'b');
  // Then, to have at least three, a doubles up, and keeps the award it really earned.
  assert.equal(awards.length, AWARDS_FEWEST);
  assert.equal(winnerOf(awards, 'eggs'), 'a');
});

test('awards go to whoever really did it most, even if they have one already', () => {
  const awards = pickAwards([
    entrant('a', { kills: 2, alive: true }, { pads: 9 }),
    entrant('b', { alive: false }, { pads: 1, lasted: 30 }),
    entrant('c', { alive: false }, { lasted: 40, eggs: 1 }),
  ], 100);
  // b has Speed Run, and a bounced most, so Frequent Flyer isn't given to b.
  assert.equal(winnerOf(awards, 'flyer'), undefined);
});

test('players beat bots in a tie, and bots can still win', () => {
  const tie = pickAwards([entrant('bot', { kills: 2, bot: true }), entrant('kid', { kills: 2 }), entrant('x', { alive: false }, { lasted: 5 })], 100);
  assert.equal(winnerOf(tie, 'bonk'), 'kid');
  const botWins = pickAwards([entrant('bot', { kills: 3, bot: true }), entrant('kid', { kills: 2 })], 100);
  assert.equal(winnerOf(botWins, 'bonk'), 'bot');
});

test('Tank needs to still be standing; otherwise it goes to the most gear picked up', () => {
  const out = pickAwards([entrant('a', { alive: false }, { taken: 500, gear: 75 }), entrant('b', { alive: true, kills: 1 })], 100);
  assert.equal(winnerOf(out, 'tank'), undefined);
  assert.equal(winnerOf(out, 'armored'), 'a');
  const standing = pickAwards([
    entrant('a', { alive: true }, { taken: TANK_TAKEN + 5, gear: 0 }), entrant('b', { kills: 1 }, { gear: 100 }),
  ], 100);
  assert.equal(winnerOf(standing, 'tank'), 'a');
  assert.equal(winnerOf(standing, 'armored'), undefined);
});

test('Frequent Flyer counts air time only when nobody used a bounce pad', () => {
  const air = pickAwards([entrant('a', { kills: 1 }, { air: 9.4 }), entrant('b', { alive: false }, { lasted: 3 })], 100);
  assert.deepEqual(air.find(([k]) => k === 'glider'), ['glider', 'a', 9]);
  const pads = pickAwards([entrant('a', { kills: 1 }, { air: 30 }), entrant('b', {}, { pads: 1 })], 100);
  assert.equal(winnerOf(pads, 'glider'), undefined);
});

test('Pacifist: the fewest shots among those who lasted, the longest-lasting in a tie', () => {
  const awards = pickAwards([
    entrant('a', { kills: 2, alive: true }, { shots: 400, lasted: 200 }),
    entrant('b', { alive: false }, { shots: 3, lasted: 150 }),
    entrant('c', { alive: false }, { shots: 3, lasted: 180 }),
    entrant('d', { alive: false }, { shots: 0, lasted: 20 }),
  ], 200);
  assert.deepEqual(awards.find(([k]) => k === 'pacifist'), ['pacifist', 'c', 3]);
  const noShy = pickAwards([entrant('a', { kills: 1 }, { shots: PACIFIST_SHOTS + 1 }), entrant('b', {}, { shots: PACIFIST_SHOTS + 1 })], 100);
  assert.equal(winnerOf(noShy, 'pacifist'), undefined);
});

test('the award cards all pop in within a second of the result, and stay to the end', () => {
  assert.equal(doneSeconds(0), DONE_SECONDS);
  assert.equal(doneSeconds(AWARDS_FEWEST), doneSeconds(AWARDS_MOST));
  assert.ok(doneSeconds(AWARDS_MOST) - DONE_SECONDS <= 5);
  const total = doneSeconds(AWARDS_MOST);
  assert.equal(awardsShown(total, AWARDS_MOST), 0);
  assert.equal(awardsShown(total - AWARDS_AFTER, AWARDS_MOST), 1);
  assert.equal(awardsShown(total - AWARDS_AFTER - AWARD_POP * 1.5, AWARDS_MOST), 2);
  assert.equal(awardsShown(total - 1, AWARDS_MOST), AWARDS_MOST);
  assert.equal(awardsShown(0, AWARDS_MOST), AWARDS_MOST);
  assert.equal(awardsShown(1, 0), 0);
});

// --- Counting, in a real match ---

function seeded(seed: number) {
  return () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };
}
function fight(...ids: string[]) {
  const match = new Match(ids, seeded(1));
  match.useMap('city', 7);
  match.ufoAt = match.chickenAt = match.discoAt = match.lowGravityAt = match.pigeonAt = Infinity;
  match.arena!.boxes = [];
  match.arena!.trees = [];
  match.arena!.hills = [];
  match.arena!.valleys = [];
  match.arena!.pickups = [];
  match.arena!.loot = [];
  match.arena!.pads = [];
  match.pickupBackAt = [];
  while (match.phase !== 'play') match.tick();
  giveGuns(match.players);
  return match;
}
const who = (match: Match, id: string) => match.players.find((p) => p.id === id)!;
function put(match: Match, id: string, x: number, z: number) {
  Object.assign(who(match, id), { x, z, y: 0, vy: 0, gliding: false, past: [] });
}

test('the match counts knockouts, long hits, damage taken and how long each lasted', () => {
  const match = fight('a', 'b', 'c');
  put(match, 'a', 0, 0);
  put(match, 'b', 0, 50);
  put(match, 'c', 40, 0);
  for (let i = 0; i < 20; i++) match.tick();
  const b = who(match, 'b');
  b.hp = 10;
  match['hurt'](b, 50, 'a', 2);
  assert.equal(who(match, 'a').tally.longest, 50);
  assert.equal(b.tally.taken, 50);
  assert.ok(Math.abs(b.tally.lasted - match.playTime) < 1e-9);
  assert.equal(b.place, 3);
});

test('when the fight ends the awards are picked and sent, and the end lasts longer for them', () => {
  const match = fight('a', 'b', 'c');
  match.bots.add('c');
  put(match, 'a', 0, 0);
  put(match, 'b', 0, 50);
  put(match, 'c', 40, 0);
  for (let i = 0; i < 40; i++) match.tick();
  const b = who(match, 'b');
  b.hp = 1;
  match['hurt'](b, 50, 'a', 2);
  for (let i = 0; i < 20; i++) match.tick();
  const c = who(match, 'c');
  c.hp = 1;
  match['hurt'](c, 50, 'a', 2);
  assert.deepEqual(match.view().awards, []);
  match.tick();
  assert.equal(match.phase, 'done');
  const awards = match.view().awards;
  assert.ok(awards.length >= 2, JSON.stringify(awards));
  assert.deepEqual(awards[0], ['bonk', 'a', 2]);
  assert.ok(awards.some((w) => JSON.stringify(w) === JSON.stringify(['speedrun', 'b', 2])), JSON.stringify(awards));
  assert.ok(Math.abs(match.view().clock - doneSeconds(awards.length)) < 0.06);
});

test('a solo game has no awards and the usual end', () => {
  const match = fight('a');
  const a = who(match, 'a');
  a.hp = 1;
  match['hurt'](a, 50, 'zone', -1);
  match.tick();
  assert.equal(match.phase, 'done');
  assert.deepEqual(match.view().awards, []);
  assert.ok(Math.abs(match.view().clock - DONE_SECONDS) < 0.06);
});

test('walking and shots are counted', () => {
  const match = fight('a', 'b');
  put(match, 'a', 0, 0);
  put(match, 'b', 60, 60);
  for (let i = 0; i < 40; i++) {
    match.input('a', [0, 1], [0, 0], true, i, 0);
    match.tick();
  }
  const a = who(match, 'a').tally;
  assert.ok(a.walked > 5, `walked ${a.walked}`);
  assert.ok(a.shots >= 15, `shots ${a.shots}`);
  assert.equal(who(match, 'b').tally.walked, 0);
});
