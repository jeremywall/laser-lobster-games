import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildArena } from '../src/arena.ts';
import type { Hill } from '../src/arena.ts';
import { Bot } from '../src/bot.ts';
import { Match } from '../src/match.ts';
import { JUMP, WALK_SPEED } from '../src/physics.ts';
import { Self } from '../src/self.ts';
import {
  newSlide, SLIDE_COOLDOWN, SLIDE_COST, SLIDE_FRICTION, SLIDE_HEIGHT, SLIDE_LONGEST, SLIDE_SPEED, slideAfter, stepSlide,
} from '../src/slide.ts';
import { newSprint, SPRINT_PACE, SPRINT_SPEED } from '../src/sprint.ts';
import { fillGuns, giveGuns } from './guns.ts';

function seeded(seed: number) {
  return () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };
}

/** A match on the city map with nothing in the way, and no surprises. */
function fight(...ids: string[]) {
  const match = new Match(ids, seeded(1));
  match.useMap('city', 7);
  match.ufoAt = match.chickenAt = match.discoAt = match.lowGravityAt = Infinity;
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
function put(match: Match, id: string, x: number, z: number, y = 0) {
  Object.assign(match.players.find((p) => p.id === id)!, { x, z, y, vy: 0, gliding: false, past: [] });
}
const who = (match: Match, id: string) => match.players.find((p) => p.id === id)!;
type Hold = { sprint?: boolean; crouch?: boolean; fire?: boolean; aiming?: boolean; move?: [number, number]; yaw?: number; pitch?: number };
/** One tick of holding the controls: walking forward (+z, facing +z) unless told otherwise. */
function tick(match: Match, id: string, o: Hold = {}) {
  match.input(id, o.move ?? [0, 1], [o.yaw ?? 0, o.pitch ?? 0], o.fire ?? false, 0, match.madeAt, o.aiming ?? false, 0, o.sprint ?? false, o.crouch ?? false);
  match.tick();
}
function hold(match: Match, id: string, seconds: number, o: Hold = {}) {
  for (let i = 0; i < Math.round(seconds * 20); i++) tick(match, id, o);
}
/** Sprints for a moment, then presses crouch: on the ground, with a full bar. Crouch is still down after. */
function startSlide(match: Match, id: string, o: Hold = {}) {
  hold(match, id, 0.3, { ...o, sprint: true });
  tick(match, id, { ...o, sprint: true, crouch: true });
}
const near = (a: number, b: number, within = 0.06) => Math.abs(a - b) < within;

test('a slide starts with a burst a bit faster than sprinting, and only from a sprint', () => {
  assert.equal(SLIDE_SPEED, 16);
  assert.ok(SLIDE_SPEED > SPRINT_SPEED);
  const match = fight('a', 'b');
  const a = who(match, 'a');
  put(match, 'a', 0, 0);
  // Walking and pressing crouch does nothing new.
  hold(match, 'a', 0.3);
  hold(match, 'a', 0.5, { crouch: true });
  assert.equal(a.slide.on, false);
  assert.equal(match.view().players.find((p) => p.id === 'a')!.sliding, false);
  // Holding crouch and then sprinting isn't a press while sprinting.
  hold(match, 'a', 0.5, { crouch: true, sprint: true });
  assert.equal(a.sprint.on, true);
  assert.equal(a.slide.on, false);
  // Sprinting and then pressing crouch slides.
  tick(match, 'a', { sprint: true });
  const from = a.z;
  tick(match, 'a', { sprint: true, crouch: true });
  assert.equal(a.slide.on, true);
  assert.equal(a.sprint.on, false, 'not sprinting while sliding');
  assert.ok(near((a.z - from) / 0.05, SLIDE_SPEED, 0.5), `${(a.z - from) / 0.05}`);
  assert.equal(match.view().players.find((p) => p.id === 'a')!.sliding, true);
  // Sprinting backwards isn't a sprint, so it can't slide either.
  const match2 = fight('a', 'b');
  put(match2, 'a', 0, 0);
  startSlide(match2, 'a', { move: [0, -1] });
  assert.equal(who(match2, 'a').slide.on, false);
});

test('on flat ground it eases down to walking speed in about 1.5 s, then you sprint on if you hold sprint', () => {
  const match = fight('a', 'b');
  const a = who(match, 'a');
  put(match, 'a', 0, 0);
  startSlide(match, 'a');
  const speeds: number[] = [];
  let ticks = 0;
  while (a.slide.on && ticks < 100) {
    const from = a.z;
    tick(match, 'a', { sprint: true, crouch: true });
    speeds.push((a.z - from) / 0.05);
    ticks++;
  }
  const lasted = (ticks + 1) * 0.05;
  assert.ok(lasted > 1.3 && lasted < 1.7, `lasted ${lasted}`);
  for (let i = 1; i < speeds.length; i++) assert.ok(speeds[i]! <= speeds[i - 1]! + 1e-6, 'slows all the way');
  assert.ok(speeds.at(-1)! > WALK_SPEED - 0.5, `${speeds.at(-1)}`);
  // Still holding sprint (and crouch), it's back to sprinting, not sliding again.
  hold(match, 'a', 0.3, { sprint: true, crouch: true });
  assert.equal(a.slide.on, false);
  assert.equal(a.sprint.on, true);
});

test('letting go of crouch doesn\'t end a slide; a wall does', () => {
  const match = fight('a', 'b');
  const a = who(match, 'a');
  put(match, 'a', 0, 0);
  startSlide(match, 'a');
  assert.equal(a.slide.on, true);
  // Let go of crouch (and the stick, and sprint): it carries on, slowing, until walking speed.
  const from = a.z;
  hold(match, 'a', 0.5, { move: [0, 0] });
  assert.equal(a.slide.on, true, 'carries on after crouch is let go');
  assert.ok(a.z - from > 5, `${a.z - from}`);
  hold(match, 'a', 1.5, { move: [0, 0] });
  assert.equal(a.slide.on, false, 'ran out of speed');
  // A wall just ahead.
  const wall = fight('a', 'b');
  wall.arena!.boxes = [{ x0: -5, x1: 5, z0: 8, z1: 10, h: 4 } as never];
  put(wall, 'a', 0, 0);
  startSlide(wall, 'a');
  assert.equal(who(wall, 'a').slide.on, true);
  hold(wall, 'a', 0.6, { sprint: true, crouch: true });
  assert.equal(who(wall, 'a').slide.on, false, 'stopped by the wall');
});

test('a second press of crouch cancels a slide and you sprint on, without pressing sprint again', () => {
  const match = fight('a', 'b');
  const a = who(match, 'a');
  put(match, 'a', 0, 0);
  startSlide(match, 'a');
  assert.equal(a.slide.on, true);
  // Let go of crouch, still holding sprint: the slide carries on.
  hold(match, 'a', 0.2, { sprint: true });
  assert.equal(a.slide.on, true);
  assert.equal(a.sprint.on, false);
  // Press again: up and sprinting straight away.
  tick(match, 'a', { sprint: true, crouch: true });
  assert.equal(a.slide.on, false, 'canceled');
  tick(match, 'a', { sprint: true, crouch: true });
  assert.equal(a.sprint.on, true, 'back to sprinting');
  const from = a.z;
  hold(match, 'a', 0.5, { sprint: true, crouch: true });
  assert.ok(near((a.z - from) / 0.5, SPRINT_SPEED, 0.5), 'at sprint speed');
  assert.equal(a.slide.on, false, 'holding crouch doesn\'t slide again');
  // A slide that ends on its own does the same.
  const own = fight('a', 'b');
  put(own, 'a', 0, 0);
  startSlide(own, 'a');
  hold(own, 'a', 2, { sprint: true });
  assert.equal(who(own, 'a').slide.on, false);
  assert.equal(who(own, 'a').sprint.on, true, 'came out sprinting');
});

/** A slide that starts at `z` on one big hill in the middle, going +z: how long it lasts, and its speed after 0.6 s. */
function slideOnHill(z: number) {
  const match = fight('a', 'b');
  const hill: Hill = { x: 0, z: 0, r: 50, h: 9 };
  Object.assign(match.arena!, { hills: [hill], valleys: [], peak: 9.5 });
  const a = who(match, 'a');
  // Start on the ground there, and run up to speed.
  put(match, 'a', 0, z - 4, 20);
  hold(match, 'a', 1, { move: [0, 0] });
  startSlide(match, 'a');
  assert.equal(a.slide.on, true);
  let lasted = 0.05;
  let at06 = 0;
  while (a.slide.on && lasted < 10) {
    tick(match, 'a', { sprint: true, crouch: true });
    lasted += 0.05;
    if (near(lasted, 0.6, 0.01)) at06 = a.slide.speed;
  }
  return { lasted, at06 };
}

test('downhill a slide keeps going (or speeds up) for for as long as the hill lasts; uphill it stops sooner', () => {
  const flat = fight('a', 'b');
  put(flat, 'a', 0, 0);
  startSlide(flat, 'a');
  let flatLasted = 0.05;
  while (who(flat, 'a').slide.on) {
    tick(flat, 'a', { sprint: true, crouch: true });
    flatLasted += 0.05;
  }
  const down = slideOnHill(12);
  const up = slideOnHill(-40);
  assert.ok(down.lasted > flatLasted + 1, `downhill ${down.lasted} vs flat ${flatLasted}`);
  assert.ok(down.at06 >= SLIDE_SPEED - 1, `still fast downhill: ${down.at06}`);
  assert.ok(up.lasted < flatLasted - 0.2, `uphill ${up.lasted} vs flat ${flatLasted}`);
  assert.ok(down.lasted <= SLIDE_LONGEST + 0.1);
});

test('the speed curve: flat slows steadily, downhill pulls it along, and it never goes past the top speed', () => {
  const run = (rise: number) => {
    const s = newSlide();
    const sprint = { ...newSprint(), on: true };
    stepSlide(s, sprint, { crouch: true, blocked: false, grounded: true, move: [0, 1] }, 0.05);
    for (let i = 0; i < 10; i++) {
      stepSlide(s, sprint, { crouch: true, blocked: false, grounded: true, move: [0, 1] }, 0.05);
      slideAfter(s, s.speed * 0.05, rise * s.speed * 0.05, true, 0.05);
    }
    return s;
  };
  const flat = run(0);
  assert.ok(near(flat.speed, SLIDE_SPEED - SLIDE_FRICTION * 0.5, 0.01), `${flat.speed}`);
  const gentle = run(-0.12);
  assert.ok(gentle.speed > SLIDE_SPEED, `${gentle.speed}`);
  const steep = run(-0.6);
  assert.ok(steep.speed <= 22 + 1e-9);
  const uphill = run(0.2);
  assert.equal(uphill.on, false, 'stopped going uphill');
});

test('jumping out of a slide keeps its speed into the jump, until you land', () => {
  const match = fight('a', 'b');
  const a = who(match, 'a');
  put(match, 'a', 0, 0);
  startSlide(match, 'a');
  const speed = a.slide.speed;
  match.jump('a');
  tick(match, 'a', { sprint: true, crouch: true });
  assert.equal(a.slide.on, false);
  assert.ok(a.y > 0.2, 'in the air');
  const from = a.z;
  // Let go of everything: the jump still carries the slide's speed.
  hold(match, 'a', 0.3, { move: [0, 0] });
  assert.ok(near(a.z - from, speed * 0.3, 0.3), `${a.z - from} vs ${speed * 0.3}`);
  assert.ok(a.z - from > SPRINT_SPEED * 0.3, 'faster than a sprint-jump');
  // Once down, it's walking again.
  hold(match, 'a', (2 * JUMP) / 24, { move: [0, 0] });
  assert.equal(a.y, 0);
  const landed = a.z;
  hold(match, 'a', 0.2, { move: [0, 0] });
  assert.ok(near(a.z, landed, 0.01), 'stopped once landed');
});

test('a slide takes a chunk of the sprint bar, needs it to start, and has a cooldown', () => {
  const match = fight('a', 'b');
  const a = who(match, 'a');
  put(match, 'a', 0, 0);
  hold(match, 'a', 0.3, { sprint: true });
  const bar = a.sprint.bar;
  tick(match, 'a', { sprint: true, crouch: true });
  assert.equal(a.slide.on, true);
  assert.ok(near(a.sprint.bar, bar - SLIDE_COST, 0.001), `${a.sprint.bar} vs ${bar - SLIDE_COST}`);
  // The bar neither drains nor refills while sliding.
  hold(match, 'a', 0.3, { sprint: true, crouch: true });
  assert.ok(near(a.sprint.bar, bar - SLIDE_COST, 0.001));
  // Let go, then press again to cancel it, and straight away press again: not until the cooldown's over.
  tick(match, 'a', { sprint: true });
  assert.equal(a.slide.on, true, 'letting go doesn\'t end it');
  tick(match, 'a', { sprint: true, crouch: true });
  assert.equal(a.slide.on, false, 'canceled');
  tick(match, 'a', { sprint: true });
  hold(match, 'a', 0.2, { sprint: true });
  tick(match, 'a', { sprint: true, crouch: true });
  assert.equal(a.slide.on, false, 'still cooling down');
  hold(match, 'a', SLIDE_COOLDOWN, { sprint: true });
  tick(match, 'a', { sprint: true, crouch: true });
  assert.equal(a.slide.on, true, 'slides again after the cooldown');
  // With too little bar left, it can't.
  const low = fight('a', 'b');
  put(low, 'a', 0, 0);
  hold(low, 'a', 0.2, { sprint: true });
  who(low, 'a').sprint.bar = SLIDE_COST * 0.5;
  tick(low, 'a', { sprint: true, crouch: true });
  assert.equal(who(low, 'a').slide.on, false);
});

test('sliding is low: shots at standing height go over you, and shots aimed down at you hit', () => {
  const shootAt = (slide: boolean, pitch: number) => {
    const match = fight('a', 'b');
    const [a, b] = [who(match, 'a'), who(match, 'b')];
    a.owned |= 1 << 3;
    fillGuns([a]);
    a.weapon = 3;
    put(match, 'a', 0, 0);
    put(match, 'b', 0, 6);
    // b runs away from a, along a's aim, and slides (or not).
    hold(match, 'b', 0.3, { sprint: true });
    tick(match, 'b', { sprint: true, crouch: slide });
    assert.equal(b.slide.on, slide);
    const hp = b.hp;
    match.input('b', [0, 1], [0, 0], false, 0, match.madeAt, false, 0, true, slide);
    a.nextShot = 0;
    tick(match, 'a', { move: [0, 0], fire: true, pitch: pitch === 0 ? 0 : Math.atan2(-pitch, b.z) });
    return b.hp < hp;
  };
  assert.equal(shootAt(false, 0), true, 'standing: hit');
  assert.equal(shootAt(true, 0), false, 'sliding: over their head');
  assert.equal(shootAt(true, 1.2), true, 'sliding, aimed down at them: hit');
  assert.ok(SLIDE_HEIGHT < 1.8 * 0.6);
});

test('can\'t slide while aiming, floating down, dancing, washed along, as a ghost, or in the air', () => {
  const tryWith = (setUp: (match: Match) => void, o: Hold = {}) => {
    const match = fight('a', 'b');
    put(match, 'a', 0, 0);
    hold(match, 'a', 0.3, { sprint: true });
    setUp(match);
    tick(match, 'a', { sprint: true, crouch: true, ...o });
    return who(match, 'a').slide.on;
  };
  assert.equal(tryWith(() => {}), true, 'can, normally');
  assert.equal(tryWith(() => {}, { aiming: true }), false, 'aiming');
  assert.equal(tryWith((m) => Object.assign(who(m, 'a'), { y: 20, gliding: true })), false, 'floating down');
  assert.equal(tryWith((m) => { who(m, 'a').dance = 1; }, { move: [0, 0] }), false, 'dancing');
  assert.equal(tryWith((m) => { who(m, 'a').washed = 1; }), false, 'washed along');
  assert.equal(tryWith((m) => Object.assign(who(m, 'a'), { alive: false, ghost: true })), false, 'a ghost');
  assert.equal(tryWith((m) => m.jump('a')), false, 'jumping');
  // Aiming stops one that's going; firing doesn't.
  const match = fight('a', 'b');
  put(match, 'a', 0, 0);
  startSlide(match, 'a');
  tick(match, 'a', { sprint: true, crouch: true, fire: true });
  assert.equal(who(match, 'a').slide.on, true, 'shooting while sliding');
  tick(match, 'a', { sprint: true, crouch: true, aiming: true });
  assert.equal(who(match, 'a').slide.on, false, 'aiming stopped it');
  // And you can't start a dance mid-slide.
  const dance = fight('a', 'b');
  put(dance, 'a', 0, 0);
  startSlide(dance, 'a');
  dance.dance('a', 1);
  assert.equal(who(dance, 'a').dance, 0);
});

test('steering a slide only turns it a little', () => {
  const match = fight('a', 'b');
  const a = who(match, 'a');
  put(match, 'a', 0, 0);
  startSlide(match, 'a');
  // Pushing hard right for half a second.
  hold(match, 'a', 0.5, { sprint: true, crouch: true, move: [1, 0] });
  assert.ok(a.slide.on);
  assert.ok(a.slide.dir > 0.3 && a.slide.dir < 0.6, `${a.slide.dir}`);
});

test('your own browser slides the same as the server, and agrees with it', () => {
  const match = fight('a', 'b');
  put(match, 'a', 0, 0);
  const arena = buildArena('city', 7);
  arena.boxes = [];
  arena.trees = [];
  arena.hills = [];
  arena.valleys = [];
  arena.pads = [];
  const self = new Self(arena, match.view().players.find((p) => p.id === 'a')!);
  for (let i = 0; i < 40; i++) {
    const crouch = i >= 6 && i < 30;
    const glide = self.slideStep(crouch, true, false, [0, 1], 0.05);
    let walk: [number, number] = glide ?? [0, 1];
    if (!glide) walk = [0, self.sprintStep(true, false, [0, 1], 0, 0.05) ? SPRINT_PACE : 1];
    if (i === 14) {
      self.jump();
      match.jump('a');
    }
    self.step(walk, 0.05, i * 50, true);
    match.input('a', [0, 1], [0, 0], false, 0, match.madeAt, false, 0, true, crouch);
    match.tick();
    const a = who(match, 'a');
    assert.equal(self.slide.on, a.slide.on, `tick ${i}`);
    assert.ok(Math.abs(self.body.z - a.z) < 0.05, `tick ${i}: ${self.body.z} vs ${a.z}`);
  }
  assert.ok(Math.abs(self.sprint.bar - who(match, 'a').sprint.bar) < 0.01);
});

test('bots slide now and then, sprinting back into the zone', () => {
  const match = fight('bot', 'b');
  const bot = new Bot('bot', seeded(3));
  match.playTime = 250;
  const zone = match.zone();
  put(match, 'bot', zone.x + 120, zone.z);
  put(match, 'b', zone.x - 200, zone.z - 200);
  const me = who(match, 'bot');
  let slides = 0;
  let was = false;
  for (let i = 0; i < 20 * 14; i++) {
    bot.think(match);
    match.tick();
    if (me.slide.on && !was) slides++;
    was = me.slide.on;
  }
  assert.ok(slides >= 1, `slid ${slides} times`);
});
