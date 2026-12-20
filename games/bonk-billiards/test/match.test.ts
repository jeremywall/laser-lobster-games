import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Bot, LEVELS, levelOf } from '../src/bot.ts';
import type { Level } from '../src/bot.ts';
import { awardsFor, Match, NORMAL, POWER_REACH, RESPAWN_CLEAR, testPicks, winnersOf } from '../src/match.ts';
import { BALL_RADIUS, pockets, SUDDEN_SCALE, TABLE_H, TABLE_W } from '../src/physics.ts';
import {
  COOLDOWN, CREDIT_SECONDS, DONE_SECONDS, GHOST_SECONDS, HOLD_SHOT_MOST, PLAY_SECONDS, READY_MARGIN, READY_SECONDS,
  READY_SPEED_MARGIN, RESPAWN_SECONDS, SHOOT_SPEED, SHORT_PLAY_SECONDS, SUDDEN_SECONDS, TICK_MS, countdownText, holdFor,
} from '../src/shared.ts';

/** The same "random" numbers every run. */
function seeded(seed: number) {
  let s = seed;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}

const DT = TICK_MS / 1000;
function ticks(match: Match, seconds: number) {
  for (let i = 0; i < Math.round(seconds / DT); i++) match.tick();
}
function toPlay(match: Match) {
  while (match.phase === 'ready') match.tick();
}
/** Puts a ball somewhere, at rest. */
function place(match: Match, id: string, x: number, z: number) {
  Object.assign(match.find(id)!.ball, { x, z, vx: 0, vz: 0 });
}
/** Parks the rest of the balls in the far corner of the head end, out of the way. */
function park(match: Match, ...ids: string[]) {
  ids.forEach((id, i) => place(match, id, -TABLE_W / 2 + 2 + i * 1.2, 0));
}

/** The right-hand side pocket, top: +z. */
const sidePocket = () => pockets().find((p) => p.side && p.z > 0)!;

test('a round: ready for 3 s, play for 2 minutes, done for 7 s', () => {
  const match = new Match(['a', 'b'], seeded(1));
  assert.equal(match.phase, 'ready');
  ticks(match, READY_SECONDS - DT);
  assert.equal(match.phase, 'ready');
  ticks(match, DT);
  assert.equal(match.phase, 'play');
  ticks(match, PLAY_SECONDS);
  assert.equal(match.phase, 'done');
  assert.ok(match.awards);
  ticks(match, DONE_SECONDS);
  assert.equal(match.finished, true);
});

test('a shot arriving just before the cooldown ends is held, and taken the moment the ball is ready', () => {
  const match = new Match(['a', 'b'], seeded(3));
  toPlay(match);
  park(match, 'b');
  place(match, 'a', 0, 0);
  const a = match.find('a')!;
  assert.equal(match.shoot('a', 0, 0.3), true);
  place(match, 'a', 0, 0);
  // Not within the margin yet: refused, and the player told.
  ticks(match, COOLDOWN - READY_MARGIN - 0.1);
  assert.equal(match.shoot('a', 0, 0.5), false);
  assert.ok(match.events.some((e) => e.kind === 'missed' && e.who === 'a'));
  // Within it: held, not taken yet.
  ticks(match, 0.1 + DT);
  assert.ok(a.readyAt - match.now <= READY_MARGIN + 1e-9 && a.readyAt - match.now > 0);
  assert.equal(match.shoot('a', Math.PI / 2, 0.5), true);
  assert.equal(a.shots, 1);
  assert.notEqual(a.waiting, null);
  // Taken on the first tick the ball is ready, along the aim it was sent with, and only once.
  while (!match.canShoot(a) && a.shots === 1) match.tick();
  assert.equal(a.shots, 2);
  assert.ok(Math.abs(match.now - a.readyAt + COOLDOWN) < 1e-9, 'taken at the moment it became ready');
  assert.ok(a.ball.vz > 0 && Math.abs(a.ball.vx) < 1e-9);
  assert.equal(a.waiting, null);
  ticks(match, 0.5);
  assert.equal(a.shots, 2);
});

test('a shot arriving while the ball is still rolling a little is held until it stops; a held shot gives up in time', () => {
  const match = new Match(['a', 'b'], seeded(4));
  toPlay(match);
  park(match, 'b');
  place(match, 'a', 0, 0);
  const a = match.find('a')!;
  ticks(match, 0.1);
  a.ball.vx = SHOOT_SPEED * (READY_SPEED_MARGIN - 0.1);
  assert.equal(match.canShoot(a), false);
  assert.equal(match.shoot('a', 1, 0.4), true, 'held');
  assert.equal(a.shots, 0);
  ticks(match, 0.5);
  assert.equal(a.shots, 1, 'taken once it slowed');
  // Too fast to be near ready: refused.
  place(match, 'a', 0, 0);
  ticks(match, COOLDOWN);
  a.ball.vx = SHOOT_SPEED * (READY_SPEED_MARGIN + 0.5);
  assert.equal(match.shoot('a', 1, 0.4), false);
  // Held, but kept from being ready: dropped after HOLD_SHOT_MOST, and the player told.
  a.ball.vx = SHOOT_SPEED * 1.2;
  assert.equal(match.shoot('a', 1, 0.4), true);
  const before = match.events.filter((e) => e.kind === 'missed').length;
  for (let t = 0; t < HOLD_SHOT_MOST + 0.2; t += DT) {
    a.ball.vx = SHOOT_SPEED * 1.2;
    a.ball.x = 0;
    match.tick();
  }
  assert.equal(a.shots, 1);
  assert.equal(a.waiting, null);
  assert.ok(match.events.filter((e) => e.kind === 'missed').length > before);
});

test('the balls start in a loose ring in the middle, nobody touching', () => {
  const match = new Match(['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'], seeded(2));
  const balls = match.shooters.map((s) => s.ball);
  for (const a of balls) {
    assert.ok(Math.hypot(a.x, a.z) < 3);
    for (const b of balls) if (a !== b) assert.ok(Math.hypot(a.x - b.x, a.z - b.z) > BALL_RADIUS * 2.2);
  }
});

test('nobody can shoot during ready; then once each cooldown, and only nearly stopped', () => {
  const match = new Match(['a', 'b'], seeded(3));
  assert.equal(match.shoot('a', 0, 0.5), false);
  toPlay(match);
  park(match, 'b');
  place(match, 'a', 0, 0);
  assert.equal(match.shoot('a', Math.PI / 2, 0.3), true);
  // The cooldown: not again straight away, even after the ball stops.
  assert.equal(match.shoot('a', 0, 0.2), false);
  const a = match.find('a')!;
  Object.assign(a.ball, { vx: 0, vz: 0 });
  ticks(match, COOLDOWN - 0.1);
  assert.equal(match.canShoot(a), false);
  ticks(match, 0.1);
  assert.equal(match.canShoot(a), true);
  // Nearly stopped: rolling faster than SHOOT_SPEED, it can't.
  a.ball.vx = SHOOT_SPEED * 3;
  assert.equal(match.canShoot(a), false);
  a.ball.vx = SHOOT_SPEED * 0.5;
  assert.equal(match.canShoot(a), true);
});

test('the countdown: each ball’s ready time is its last shot plus the cooldown', () => {
  const match = new Match(['a', 'b'], seeded(4));
  toPlay(match);
  place(match, 'a', -3, 0);
  place(match, 'b', 3, 2);
  match.shoot('a', Math.PI / 2, 0.2);
  ticks(match, 0.5);
  match.shoot('b', -Math.PI / 2, 0.2);
  const view = match.view();
  const a = view.balls.find((b) => b.id === 'a')!;
  const b = view.balls.find((b) => b.id === 'b')!;
  assert.ok(Math.abs(b.readyAt - view.t - COOLDOWN) < 1e-6);
  assert.ok(Math.abs(a.readyAt - (view.t - 0.5) - COOLDOWN) < 1e-6);
  assert.equal(a.ready, false);
  assert.equal(b.ready, false);
  // What every browser draws on top: 1.5, 1.0, 0.5, counting down.
  assert.equal(countdownText(b.readyAt - view.t), '1.5');
  assert.equal(countdownText(1.2), '1.5');
  assert.equal(countdownText(0.9), '1.0');
  assert.equal(countdownText(0.3), '0.5');
  assert.equal(countdownText(0), '0.0');
});

test('a knock-in through a chain is credited to whoever started it', () => {
  const match = new Match(['a', 'b', 'c'], seeded(5));
  toPlay(match);
  const p = sidePocket();
  // a → b → c → the pocket, all in a line up the table.
  place(match, 'c', p.x, p.z - 2);
  place(match, 'b', p.x, p.z - 4);
  place(match, 'a', p.x, p.z - 6);
  match.shoot('a', Math.PI / 2, 0.8);
  ticks(match, 3);
  const [a, b, c] = ['a', 'b', 'c'].map((id) => match.find(id)!);
  assert.equal(c!.pocketed, 1);
  assert.equal(c!.points, -1);
  assert.equal(a!.knockIns, 1);
  assert.equal(a!.points, 1);
  assert.equal(b!.knockIns, 0);
  assert.equal(c!.ownGoals, 0);
});

test('credit lasts 4 s: a ball last hit longer ago drops as an own goal, and nobody scores', () => {
  const match = new Match(['a', 'b'], seeded(6));
  toPlay(match);
  const p = sidePocket();
  const b = match.find('b')!;
  park(match, 'a');
  place(match, 'b', p.x, p.z - 3);
  b.ball.vz = 6;
  b.by = { id: 'a', at: match.now - CREDIT_SECONDS - 0.1 };
  ticks(match, 2);
  assert.equal(b.pocketed, 1);
  assert.equal(b.ownGoals, 1);
  assert.equal(match.find('a')!.points, 0);

  // Within the window, it's a's.
  const again = new Match(['a', 'b'], seeded(6));
  toPlay(again);
  park(again, 'a');
  place(again, 'b', p.x, p.z - 3);
  const b2 = again.find('b')!;
  b2.ball.vz = 6;
  b2.by = { id: 'a', at: again.now - CREDIT_SECONDS + 1 };
  ticks(again, 2);
  assert.equal(again.find('a')!.points, 1);
  assert.equal(b2.ownGoals, 0);
});

test('pocketing yourself is an own goal: −1, and nobody scores', () => {
  const match = new Match(['a', 'b'], seeded(7));
  toPlay(match);
  const p = sidePocket();
  park(match, 'b');
  place(match, 'a', p.x, p.z - 3);
  match.shoot('a', Math.PI / 2, 0.4);
  ticks(match, 1);
  const a = match.find('a')!;
  assert.equal(a.points, -1);
  assert.equal(a.ownGoals, 1);
  assert.equal(a.pocketed, 1);
  assert.equal(match.find('b')!.points, 0);
  assert.ok(match.events.some((e) => e.kind === 'own' && e.who === 'a'));
});

test('a knock-in off two cushions is a trick shot', () => {
  const match = new Match(['a', 'b'], seeded(8));
  toPlay(match);
  park(match);
  const b = match.find('b')!;
  place(match, 'b', 2, 0);
  place(match, 'a', 0, 0);
  b.by = { id: 'a', at: match.now };
  b.cushions = 2;
  // Straight into the side pocket.
  place(match, 'b', sidePocket().x, sidePocket().z - 2);
  b.ball.vz = 4;
  ticks(match, 2);
  const a = match.find('a')!;
  assert.equal(a.knockIns, 1);
  assert.equal(a.trickShots, 1);
});

test('scores can go below 0, and being pocketed always costs 1', () => {
  const match = new Match(['a'], seeded(9));
  toPlay(match);
  const p = sidePocket();
  for (let i = 0; i < 2; i++) {
    const a = match.find('a')!;
    while (!match.canShoot(a)) match.tick();
    place(match, 'a', p.x, p.z - 2);
    match.shoot('a', Math.PI / 2, 0.4);
    ticks(match, 1.5);
  }
  assert.equal(match.find('a')!.points, -2);
});

test('respawns: 2 s later, at a free spot at the head end, ghostly for 1.5 s', () => {
  const match = new Match(['a', 'b', 'c', 'd'], seeded(10));
  toPlay(match);
  // Crowd the head end.
  place(match, 'b', -7, 0);
  place(match, 'c', -6, 2.5);
  place(match, 'd', -6, -2.5);
  const p = sidePocket();
  place(match, 'a', p.x, p.z - 2);
  match.shoot('a', Math.PI / 2, 0.4);
  const a = match.find('a')!;
  while (a.ball.live) match.tick();
  const downAt = match.now;
  ticks(match, RESPAWN_SECONDS - 0.1);
  assert.equal(a.ball.live, false);
  ticks(match, 0.15);
  assert.equal(a.ball.live, true);
  assert.ok(match.now - downAt >= RESPAWN_SECONDS - 1e-6);
  // At the head end, clear of everyone.
  assert.ok(a.ball.x <= -TABLE_W / 4 + 1e-9);
  assert.ok(Math.abs(a.ball.z) < TABLE_H / 2);
  for (const id of ['b', 'c', 'd']) {
    const o = match.find(id)!.ball;
    assert.ok(Math.hypot(o.x - a.ball.x, o.z - a.ball.z) >= RESPAWN_CLEAR, `${id} is too near`);
  }
  // Ghostly: another ball rolls straight through it.
  const view = match.view().balls.find((b) => b.id === 'a')!;
  assert.equal(view.ghost, true);
  assert.equal(view.ready, false);
  place(match, 'b', a.ball.x - 2, a.ball.z);
  match.find('b')!.ball.vx = 6;
  match.find('b')!.readyAt = 0;
  ticks(match, 0.5);
  assert.equal(a.ball.vx, 0, 'a was not moved');
  assert.ok(match.find('b')!.ball.x > a.ball.x, 'b went through');
  // Solid, and ready, once the ghost time is up.
  ticks(match, GHOST_SECONDS);
  assert.equal(match.view().balls.find((b) => b.id === 'a')!.ghost, false);
  assert.equal(match.canShoot(a), true);
});

test('the winner: most points; a tie goes to whoever was pocketed least; still tied, they share', () => {
  const s = (id: string, points: number, pocketed: number) => ({ id, points, pocketed, knockIns: 0, trickShots: 0, ownGoals: 0 });
  assert.deepEqual(winnersOf([s('a', 3, 2), s('b', 2, 0)]), ['a']);
  assert.deepEqual(winnersOf([s('a', 3, 2), s('b', 3, 1)]), ['b']);
  assert.deepEqual(winnersOf([s('a', 3, 1), s('b', 3, 1), s('c', 1, 0)]), ['a', 'b']);
  assert.deepEqual(winnersOf([s('a', -1, 1), s('b', -2, 2)]), ['a']);
  assert.deepEqual(winnersOf([]), []);
});

test('awards: sharpshooter, survivor, trick shot and own goal, left out if nobody earned one', () => {
  const awards = awardsFor([
    { id: 'a', points: 2, pocketed: 1, knockIns: 3, trickShots: 1, ownGoals: 0 },
    { id: 'b', points: 0, pocketed: 0, knockIns: 0, trickShots: 0, ownGoals: 2 },
    { id: 'c', points: 0, pocketed: 0, knockIns: 1, trickShots: 0, ownGoals: 0 },
  ]);
  assert.deepEqual(awards, { sharpshooter: ['a'], survivor: ['b', 'c'], trickShot: ['a'], ownGoal: ['b'] });
  assert.deepEqual(awardsFor([{ id: 'a', points: 0, pocketed: 0, knockIns: 0, trickShots: 0, ownGoals: 0 }]).ownGoal, []);
});

test('Sudden Pockets: the pockets grow for the last 30 s, or from the start', () => {
  const match = new Match(['a'], seeded(11), { ...NORMAL, noPowers: true });
  toPlay(match);
  assert.equal(match.scale, 1);
  ticks(match, PLAY_SECONDS - SUDDEN_SECONDS - 0.2);
  assert.equal(match.view().sudden, false);
  ticks(match, 0.25);
  assert.equal(match.view().sudden, true);
  assert.equal(match.scale, SUDDEN_SCALE);
  assert.ok(match.events.some((e) => e.kind === 'sudden'));
  assert.equal(new Match(['a'], seeded(1), { ...NORMAL, sudden: true }).scale, SUDDEN_SCALE);
});

test('power-ups appear, are picked up by rolling over them, and work on the next shot', () => {
  const match = new Match(['a'], seeded(12), { ...NORMAL, power: 'heavy' });
  toPlay(match);
  while (match.powers.length === 0) match.tick();
  const power = match.powers[0]!;
  assert.equal(power.kind, 'heavy');
  const a = match.find('a')!;
  place(match, 'a', power.x - POWER_REACH * 0.5, power.z);
  match.tick();
  assert.equal(a.held, 'heavy');
  assert.equal(match.powers.length, 0);
  ticks(match, COOLDOWN);
  match.shoot('a', 0, 0.3);
  assert.equal(a.active, 'heavy');
  assert.equal(a.ball.heavy, true);
  assert.equal(a.held, null);
  ticks(match, 6);
  assert.equal(a.active, null, 'it lasts the one shot');
  assert.equal(a.ball.heavy, false);

  const off = new Match(['a'], seeded(12), { ...NORMAL, noPowers: true });
  ticks(off, 40);
  assert.equal(off.powers.length, 0);
});

test('test options', () => {
  assert.deepEqual(testPicks({}), NORMAL);
  assert.equal(testPicks({ length: 'short' }).length, SHORT_PLAY_SECONDS);
  assert.equal(testPicks({ power: 'off' }).noPowers, true);
  assert.equal(testPicks({ power: 'magnet' }).power, 'magnet');
  assert.equal(testPicks({ power: 'nonsense' }).power, null);
  assert.equal(testPicks({ sudden: 'on' }).sudden, true);
});

test('bots finish a whole match without getting stuck, and knock each other in', () => {
  const random = seeded(13);
  const ids = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
  const match = new Match(ids, random);
  const bots = ids.map((id) => new Bot(id, random));
  const started = performance.now();
  let lastShots = new Map(ids.map((id) => [id, 0]));
  let stuckFor = new Map(ids.map((id) => [id, 0]));
  while (!match.finished) {
    for (const bot of bots) bot.think(match);
    match.tick();
    if (match.phase !== 'play') continue;
    for (const s of match.shooters) {
      // Nobody sits ready for long without shooting.
      if (match.canShoot(s) && s.shots === lastShots.get(s.id)) stuckFor.set(s.id, stuckFor.get(s.id)! + DT);
      else stuckFor.set(s.id, 0);
      assert.ok(stuckFor.get(s.id)! < 5, `${s.id} is stuck`);
      lastShots.set(s.id, s.shots);
    }
  }
  const knockIns = match.shooters.reduce((sum, s) => sum + s.knockIns, 0);
  const shots = match.shooters.reduce((sum, s) => sum + s.shots, 0);
  assert.ok(shots > 100, `${shots} shots`);
  assert.ok(knockIns > 3, `${knockIns} knock-ins`);
  assert.ok(match.winnerIds().length >= 1);
  assert.ok(performance.now() - started < 20000, 'and thinking is quick enough');
  lastShots = stuckFor = new Map();
});

/**
 * A whole match of bots at `level`, checking every shot: how long after its ball became ready, and
 * that it showed the meter charging for as long as a person would need to reach that power.
 */
function botMatch(level: Level, seed: number) {
  const random = seeded(seed);
  const ids = ['a', 'b', 'c', 'd', 'e', 'f'];
  const match = new Match(ids, random, { ...NORMAL, length: SHORT_PLAY_SECONDS });
  const bots = ids.map((id) => new Bot(id, random, undefined, level));
  const readySince = new Map<string, number>();
  const chargingSince = new Map<string, number>();
  const waits: number[] = [];
  const shoot = match.shoot.bind(match);
  match.shoot = (id, yaw, power, n) => {
    const s = match.find(id)!;
    const ok = shoot(id, yaw, power, n);
    if (!ok) return ok;
    const bot = bots.find((b) => b.id === id)!;
    const waited = match.now - readySince.get(id)!;
    const needs = bot.skill.think + holdFor(power);
    assert.ok(waited >= needs - 1e-9, `${level}: ${id} shot ${waited.toFixed(2)} s after being ready, sooner than ${needs.toFixed(2)} s`);
    const charged = match.now - (chargingSince.get(id) ?? match.now);
    assert.ok(charged >= holdFor(power) - 1e-9, `${level}: ${id} charged ${charged.toFixed(2)} s for power ${power.toFixed(2)}`);
    assert.equal(s.charging, false);
    waits.push(waited);
    return ok;
  };
  while (!match.finished) {
    for (const s of match.shooters) {
      if (!match.canShoot(s)) readySince.delete(s.id);
      else if (!readySince.has(s.id)) readySince.set(s.id, match.now);
      if (!s.charging) chargingSince.delete(s.id);
      else if (!chargingSince.has(s.id)) chargingSince.set(s.id, match.now);
    }
    for (const bot of bots) bot.think(match);
    for (const s of match.shooters) if (s.charging && !chargingSince.has(s.id)) chargingSince.set(s.id, match.now);
    match.tick();
  }
  assert.ok(waits.length > 10, `${level}: ${waits.length} shots`);
  return waits.reduce((a, b) => a + b, 0) / waits.length;
}

test('bots never shoot sooner than their think time plus the time to charge the meter, at every level', () => {
  const easy = botMatch('easy', 21);
  const normal = botMatch('normal', 22);
  const hard = botMatch('hard', 23);
  // Easy bots take about as long as a person aiming and charging.
  assert.ok(easy >= 1.6, `easy bots wait ${easy.toFixed(2)} s on average`);
  assert.ok(easy > normal && normal > hard, `slower the easier: ${easy.toFixed(2)}, ${normal.toFixed(2)}, ${hard.toFixed(2)}`);
});

test('the Bots option: Easy by default, and each level is quicker and more accurate than the one before', () => {
  assert.equal(levelOf(undefined), 'easy');
  assert.equal(levelOf('nonsense'), 'easy');
  assert.equal(levelOf('normal'), 'normal');
  assert.equal(levelOf('hard'), 'hard');
  const { easy, normal, hard } = LEVELS;
  assert.ok(easy.think[0] > normal.think[0] && normal.think[0] > hard.think[0]);
  assert.ok(easy.quick[0] > normal.quick[0] && normal.quick[0] > hard.quick[0]);
  assert.ok(easy.aim[0] > normal.aim[0] && normal.aim[0] > hard.aim[0]);
  for (const l of [easy, normal, hard]) assert.ok(l.quick[0] >= 0.5 && l.think[0] >= 0.5, 'nobody reacts instantly');
  // Every bot is picked from its level.
  const random = seeded(30);
  for (let i = 0; i < 20; i++) {
    const s = new Bot('x', random, undefined, 'easy').skill;
    assert.ok(s.think >= easy.quick[0] && s.think <= easy.think[1]);
    assert.ok(s.aim >= easy.aim[0] && s.aim <= easy.aim[1]);
  }
});
