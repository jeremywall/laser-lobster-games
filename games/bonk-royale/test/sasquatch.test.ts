import assert from 'node:assert/strict';
import { test } from 'node:test';
import { MAP_KINDS } from '../src/arena.ts';
import { Bot } from '../src/bot.ts';
import { cuesFor, GROWL_CLOSE, GROWL_EARSHOT, GROWL_FAR, GROWL_GAP, GROWL_VOLUME, growlAt } from '../src/cues.ts';
import { Match } from '../src/match.ts';
import {
  SQUATCH_BORED_AFTER, SQUATCH_DAMAGE, SQUATCH_HEIGHT, SQUATCH_SPEED, SQUATCH_SWIPE_EVERY, SQUATCH_WINDOW,
  squatchMoment,
} from '../src/sasquatch.ts';
import { WALK_SPEED } from '../src/physics.ts';
import { MAX_HP, WEAPONS } from '../src/shared.ts';
import { fillGuns, giveGuns } from './guns.ts';

function seeded(seed: number) {
  return () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };
}

function run(match: Match, seconds: number) {
  for (let i = 0; i < Math.round(seconds * 20); i++) match.tick();
}

/** A match on an empty field, with no surprises unless a test asks for one. */
function fight(...ids: string[]) {
  const match = new Match(ids, seeded(1));
  match.useMap('forest', 7);
  match.ufoAt = match.chickenAt = Infinity;
  match.ufoCount = 1;
  match.squatchAt = Infinity;
  match.arena!.boxes = [];
  match.arena!.trees = [];
  match.arena!.hills = [];
  match.arena!.valleys = [];
  match.arena!.pickups = [];
  match.arena!.loot = [];
  match.pickupBackAt = [];
  while (match.phase !== 'play') match.tick();
  giveGuns(match.players);
  return match;
}
function put(match: Match, i: number, x: number, z: number) {
  Object.assign(match.players[i]!, { x, z, y: 0, vy: 0, gliding: false, past: [] });
}
function hold(match: Match, id: string, aim: [number, number], seconds: number, fire = true) {
  for (let i = 0; i < Math.round(seconds * 20); i++) {
    match.input(id, [0, 0], aim, fire, 0, 0);
    match.tick();
  }
}
/** Brings the sasquatch out right away, at (x, z). `still` keeps it roaring on the spot. */
function bring(match: Match, x: number, z: number, still = false) {
  match.squatchAt = match.playTime;
  match.tick();
  const s = match.squatch!;
  assert.ok(s, 'the sasquatch never came');
  Object.assign(s, { x, z, y: 0, vy: 0, past: [], mode: still ? 0 : 1, since: still ? Infinity : s.since, nextSwipe: 0 });
  return s;
}

test('only Forest games have a sasquatch, about one in two, never in the first 30 seconds', () => {
  const random = seeded(11);
  for (const kind of MAP_KINDS.filter((k) => k !== 'forest')) {
    for (let i = 0; i < 200; i++) assert.equal(squatchMoment(kind, random), Infinity, kind);
  }
  let some = 0;
  for (let i = 0; i < 1000; i++) {
    const at = squatchMoment('forest', random);
    if (at === Infinity) continue;
    some++;
    assert.ok(at >= SQUATCH_WINDOW[0] && at <= SQUATCH_WINDOW[1], `at ${at}`);
  }
  assert.ok(some > 400 && some < 600, `${some} in 1000`);

  // And a whole match on another map never has one.
  for (const kind of MAP_KINDS.filter((k) => k !== 'forest')) {
    for (let seed = 0; seed < 20; seed++) {
      const match = new Match(['a', 'b'], seeded(seed));
      match.useMap(kind, seed);
      assert.equal(match.squatchAt, Infinity, kind);
    }
  }
});

test('it comes out away from everyone, and roars before it hunts', () => {
  const match = fight('a', 'b');
  put(match, 0, 0, 0);
  put(match, 1, 20, 0);
  match.squatchAt = match.playTime;
  match.tick();
  const s = match.squatch!;
  assert.ok(Math.hypot(s.x, s.z) > 30, `came out ${Math.hypot(s.x, s.z)} away`);
  assert.equal(match.view().squatch?.[4], 0);
  const before = match.view();
  run(match, 2);
  assert.equal(match.squatch!.mode, 1);
  assert.ok(cuesFor({ ...before, squatch: null }, before, 'a').includes('roar'));
});

test('it chases the nearest person, a little slower than walking', () => {
  const match = fight('a', 'b');
  put(match, 0, 0, 0);
  put(match, 1, 150, 150);
  const s = bring(match, 0, 40);
  run(match, 2);
  const gone = 40 - Math.hypot(s.x, s.z);
  assert.ok(gone > 2 * WALK_SPEED * SQUATCH_SPEED * 0.8 && gone < 2 * WALK_SPEED, `went ${gone}`);
  assert.equal(s.target, 'a');
  assert.ok(SQUATCH_SPEED < 1);
});

test('nothing hurts it: bullets, rockets and flames stop on it and do nothing', () => {
  const match = fight('a', 'b');
  put(match, 0, 0, 0);
  put(match, 1, 0, 25);
  const s = bring(match, 0, 10, true);
  const a = match.players[0]!;
  a.owned = 0b111111;
  fillGuns([a]);
  let shrugs = 0;
  for (const weapon of ['smg', 'shotgun', 'sniper', 'rpg', 'flame'] as const) {
    a.weapon = WEAPONS.indexOf(weapon);
    for (let i = 0; i < 30; i++) {
      Object.assign(s, { x: 0, z: weapon === 'flame' ? 8 : 10 });
      match.input('a', [0, 0], [0, 0], true, 0, 0);
      match.tick();
      const view = match.view();
      shrugs += view.shrugs.length;
      assert.ok(view.hits.every(([, on]) => on !== 'sasquatch'));
    }
    hold(match, 'a', [0, 0], 1, false);
  }
  assert.ok(match.squatch, 'the sasquatch went away');
  assert.ok(shrugs > 5, `${shrugs} shrugs`);
  // It stood in the way of every shot, so the one behind it never got hurt.
  assert.equal(match.players[1]!.hp, MAX_HP);
  // The zone doesn't bother it either.
  Object.assign(s, { x: 500, z: 500 });
  match.playTime = 330;
  run(match, 1);
  assert.ok(match.squatch);
});

test('a swipe does the set damage, with a pause between swipes, and knocks you back', () => {
  const match = fight('a', 'b');
  put(match, 0, 0, 0);
  put(match, 1, 150, 150);
  const a = match.players[0]!;
  bring(match, 0, 2);
  match.tick();
  assert.equal(a.hp, MAX_HP - SQUATCH_DAMAGE);
  assert.ok(match.view().swipes.includes('a'));
  assert.deepEqual(match.view().hits.find(([by]) => by === 'sasquatch'), ['sasquatch', 'a', SQUATCH_DAMAGE]);
  // Knocked back, away from it.
  run(match, 0.5);
  assert.ok(a.z < -2 && Math.abs(a.x) < 0.5, `knocked to ${a.x}, ${a.z}`);
  assert.equal(a.hp, MAX_HP - SQUATCH_DAMAGE);

  // Shields and armor take it as usual.
  const match2 = fight('a', 'b');
  put(match2, 0, 0, 0);
  put(match2, 1, 150, 150);
  const a2 = match2.players[0]!;
  Object.assign(a2, { shield: 20, armor: 50 });
  bring(match2, 0, 2);
  match2.tick();
  // 45: 20 on the shield, then 25 split between armor and health.
  assert.equal(a2.shield, 0);
  assert.equal(a2.armor, 37.5);
  assert.equal(a2.hp, MAX_HP - 12.5);

  // Standing still next to it, it swipes again only after the pause.
  const match3 = fight('a', 'b');
  put(match3, 0, 0, 0);
  put(match3, 1, 150, 150);
  const a3 = match3.players[0]!;
  a3.hp = 1e6;
  const s3 = bring(match3, 0, 2);
  let swipes = 0;
  for (let i = 0; i < 20 * 3.2; i++) {
    put(match3, 0, s3.x, s3.z + 1.5);
    match3.tick();
    swipes += match3.view().swipes.length;
  }
  // One straight away, then one every SQUATCH_SWIPE_EVERY: at 0, 1.5 and 3 seconds.
  assert.equal(swipes, Math.floor(3.2 / SQUATCH_SWIPE_EVERY) + 1);
});

test('a knockout by the sasquatch shows in the feed, and it never counts toward winning', () => {
  const match = fight('a', 'b');
  put(match, 0, 0, 0);
  put(match, 1, 150, 150);
  match.players[0]!.hp = 10;
  bring(match, 0, 2);
  match.tick();
  const view = match.view();
  assert.deepEqual(view.outs, [['sasquatch', 'a', -1]]);
  assert.equal(match.players[0]!.by, 'sasquatch');
  assert.equal(match.phase, 'done');
  assert.deepEqual(match.winnerIds(), ['b']);
  assert.equal(match.players[1]!.place, 1);
  assert.equal(match.players[1]!.kills, 0);

  // On your own, being knocked out by it ends the game with no winner.
  const solo = fight('a');
  put(solo, 0, 0, 0);
  solo.players[0]!.hp = 10;
  bring(solo, 0, 2);
  solo.tick();
  assert.equal(solo.phase, 'done');
  assert.deepEqual(solo.winnerIds(), []);
});

test('aliens and the sasquatch ignore each other, with any number of UFOs', () => {
  for (const ufos of [1, 3]) {
    const match = fight('a', 'b');
    put(match, 0, 0, 0);
    put(match, 1, 60, 0);
    for (const p of match.players) p.hp = 1e6;
    match.ufoCount = ufos;
    match.ufoAt = match.playTime;
    for (let i = 0; i < 20 * 20 && !(match.ufos.length > 0 && match.aliens.length > 0 && match.aliens.every((a) => a.mode === 1)); i++) match.tick();
    assert.ok(match.aliens.length > 0);
    const s = bring(match, 30, 30);
    // Crowd the aliens right round it.
    match.aliens.forEach((alien, i) => Object.assign(alien, { x: 30 + Math.sin(i) * 1.5, z: 30 + Math.cos(i) * 1.5, past: [] }));
    const hp = match.aliens.map((alien) => alien.hp);
    for (let i = 0; i < 20 * 4; i++) {
      match.tick();
      assert.ok(s.target === null || s.target === 'a' || s.target === 'b');
      for (const alien of match.aliens) assert.ok(alien.target === null || alien.target === 'a' || alien.target === 'b');
      assert.ok(match.view().hits.every(([by, on]) => !(by === 'sasquatch' && on.startsWith('alien:'))));
    }
    for (const alien of match.aliens) assert.equal(alien.hp, hp[match.aliens.indexOf(alien)], `${ufos} UFOs`);
    assert.ok(match.squatch, `${ufos} UFOs`);
  }

  // A laser bolt flies straight through it to the person behind.
  const match = fight('a', 'b');
  put(match, 0, 0, 20);
  put(match, 1, 150, 150);
  bring(match, 0, 10, true);
  match.lasers.push({ id: 999, x: 0, y: 1, z: 0, vx: 0, vy: 0, vz: 26, until: match.now + 2 });
  run(match, 1);
  assert.ok(match.players[0]!.hp < MAX_HP, 'the laser stopped at the sasquatch');
});

test('it gives up on someone it can\'t catch, and stays near the zone', () => {
  const match = fight('a', 'b');
  put(match, 0, 0, 0);
  put(match, 1, 0, -100);
  const s = bring(match, 0, 30);
  // 'a' always stays just out of reach.
  for (let i = 0; i < 20 * (SQUATCH_BORED_AFTER + 1); i++) {
    const away = Math.atan2(-s.x, -s.z);
    put(match, 0, s.x + Math.sin(away) * 20, s.z + Math.cos(away) * 20);
    match.tick();
  }
  assert.equal(s.target, 'b');

  // Out past the safe circle, it heads back in.
  const match2 = fight('a', 'b');
  put(match2, 0, 300, 300);
  put(match2, 1, 300, 290);
  match2.playTime = 280;
  const s2 = bring(match2, 120, 120);
  const zone = match2.zone();
  const out = Math.hypot(s2.x - zone.x, s2.z - zone.z);
  run(match2, 3);
  assert.ok(Math.hypot(s2.x - zone.x, s2.z - zone.z) < out - 10, 'it didn\'t head back');
  assert.ok(s2.y < SQUATCH_HEIGHT);
});

test('bots run from it, and a whole Forest game with one plays to the end', () => {
  const ids = ['a', 'b', 'c', 'd'];
  const random = seeded(5);
  const match = new Match(ids, random);
  const bots = ids.map((id) => new Bot(id, random));
  let seen = false;
  for (let i = 0; i < 20 * 400 && !match.finished; i++) {
    for (const bot of bots) bot.think(match);
    if (match.phase === 'pick' && i === 0) {
      match.useMap('forest', 5);
      match.squatchAt = 35;
    }
    match.tick();
    seen ||= !!match.squatch;
  }
  assert.ok(seen);
  assert.ok(match.finished);
  assert.ok(match.winnerIds().length >= 1);
});

test('the growl gets louder and more frequent as the sasquatch closes in, and is silent far away', () => {
  assert.equal(growlAt(GROWL_EARSHOT), null);
  assert.equal(growlAt(200), null);
  let last = growlAt(GROWL_EARSHOT - 1)!;
  assert.equal(last.volume, GROWL_VOLUME.faint);
  for (const d of [GROWL_FAR, 30, 20, GROWL_CLOSE]) {
    const now = growlAt(d)!;
    assert.ok(now.volume > last.volume, `louder at ${d}`);
    assert.ok(now.gap < last.gap, `more often at ${d}`);
    last = now;
  }
  const close = growlAt(2)!;
  assert.ok(Math.abs(close.volume - GROWL_VOLUME.close) < 1e-9 && Math.abs(close.gap - GROWL_GAP.close) < 1e-9);
});
