import assert from 'node:assert/strict';
import { test } from 'node:test';
import { noseOf } from '../src/flight.ts';
import { aimFrom, angleBetween, gap, muzzleOf, spotOf, unit } from '../src/guns.ts';
import { backSpot, Match, startSpot } from '../src/match.ts';
import { between, Playback } from '../src/playback.ts';
import { Self } from '../src/self.ts';
import type { News, SentShot, State } from '../src/shared.ts';
import { Tracers } from '../src/tracers.ts';
import { AIM_HELP, BACK, CREDIT_SECONDS, HEAL, HEALTH, HIT_SIZE, OUT_SECONDS, PLAY_SECONDS, SAFE_SECONDS, SHOT, TICK_MS } from '../src/tuning.ts';
import type { Spot, World } from '../src/world.ts';
import { BUSY, dice, EMPTY, stick } from './help.ts';

const TICK = TICK_MS / 1000;

/** A game that's begun, with the clock moving as the server moves it. */
function fight(ids = ['a', 'b'], world: World = EMPTY) {
  const m = new Match(ids, world);
  const news: News[] = [];
  const tick = () => {
    m.madeAt += TICK_MS;
    m.tick();
    news.push(...m.view().news);
    m.sent();
  };
  while (m.phase === 'ready') tick();
  const run = (seconds: number) => { for (let i = 0; i < Math.round(seconds / TICK); i++) tick(); };
  const view = (id: string) => m.view().planes.find((p) => p.id === id)!;
  /** Puts a plane somewhere, and straight again. */
  const put = (id: string, x: number, y: number, z: number, yaw = 0) => Object.assign(m.plane(id)!, { x, y, z, yaw, pitch: 0, turn: 0, bank: 0 });
  const shot = (from: Spot, way: Spot, saw = m.madeAt): SentShot => [...from, ...way, saw];
  /** One shot straight ahead. */
  const shoot = (id: string) => m.shoot(id, shot(muzzleOf(m.plane(id)!), noseOf(m.plane(id)!)));
  return { m, news, tick, run, view, put, shot, shoot, hits: () => news.filter((n) => n.what === 'hit').length, downs: () => news.filter((n) => n.what === 'down') };
}

test('a shot takes time to arrive: lead them and it hits, aim at them and it misses', () => {
  for (const [far, speed] of [[60, 42], [100, 42], [140, 72]] as const) {
    for (const lead of [true, false]) {
      const g = fight();
      g.put('a', 0, 90, 0);
      // Straight across, from left to right.
      g.put('b', 0, 90, far, -Math.PI / 2);
      g.m.plane('b')!.speed = speed;
      g.m.steer('b', 0, 0, speed > 42 ? 1 : 0, 1);
      g.tick();
      const [a, b] = [g.m.plane('a')!, g.m.plane('b')!];
      const { from, mark } = aimFrom(a, [{ ...b, id: 'b' }], 0);
      const to = lead ? mark!.spot : spotOf(b);
      assert.ok(g.m.shoot('a', g.shot(from, unit([to[0] - from[0], to[1] - from[1], to[2] - from[2]])!)));
      g.run(1);
      assert.equal(g.hits(), lead ? 1 : 0, `${far} away at ${speed}, ${lead ? 'led' : 'not led'}`);
      assert.equal(g.view('b').health, lead ? HEALTH - SHOT.damage : HEALTH);
    }
  }
});

test('a shot can\'t jump over anybody, and only just misses when it should', () => {
  for (let i = 0; i < 24; i++) {
    for (const off of [HIT_SIZE - 0.3, HIT_SIZE + 0.3]) {
      const g = fight();
      g.put('a', 0, 90, 0);
      g.put('b', off, 90, 40 + i, 0);
      g.m.plane('b')!.speed = 42;
      g.tick();
      const b = g.m.plane('b')!;
      assert.ok(g.m.shoot('a', g.shot([b.x - off, 90, 0], [0, 0, 1])));
      g.run(1);
      assert.equal(g.hits(), off < HIT_SIZE ? 1 : 0, `${off} to the side, ${40 + i} ahead`);
    }
  }
});

test('the server won\'t shoot any faster, or any longer, than the guns can', () => {
  const g = fight();
  let gone = 0;
  const greedy = (seconds: number) => { for (let i = 0; i < seconds / TICK; i++) { for (let k = 0; k < 5; k++) if (g.shoot('a')) gone++; g.tick(); } };
  greedy(1);
  assert.ok(gone <= 1 / SHOT.each + 8, `${gone} in a second`);
  greedy(6);
  assert.ok(gone < 46, `${gone} in 7 s, without letting them cool`);
  g.run(5);
  assert.ok(g.shoot('a'));
});

test('a shot from nowhere near the plane goes from the plane', () => {
  const g = fight();
  g.put('a', 0, 90, 0);
  g.put('b', 200, 90, 200);
  g.tick();
  g.m.shoot('a', g.shot([200, 90, 150], [0, 0, 1]));
  g.m.shoot('a', g.shot(muzzleOf(g.m.plane('a')!), [0, 0, -1]));
  g.run(1);
  assert.equal(g.hits(), 0);
  for (const n of g.news) {
    if (n.what !== 'shot') continue;
    assert.ok(Math.hypot(n.from[0], n.from[2]) < 20);
    assert.ok(n.way[2] > 0.99);
  }
});

test('health comes back slowly, once nobody\'s hit you for 6 s', () => {
  const g = fight();
  g.m.hurt('b', 50, 'a');
  g.run(HEAL.after - 0.1);
  assert.equal(g.view('b').health, 50);
  g.run(3.1);
  assert.ok(Math.abs(g.view('b').health - 68) <= 1, `${g.view('b').health}`);
  g.m.hurt('b', 1, 'a');
  const now = g.view('b').health;
  g.run(5);
  assert.equal(g.view('b').health, now);
  g.run(20);
  assert.equal(g.view('b').health, HEALTH);
});

test('running into something hard hurts a bit, and never takes your last health', () => {
  const g = fight(['a', 'b'], BUSY);
  // At the post, head on.
  g.put('a', 1, 50, 110);
  g.run(1);
  const { health, bumps } = g.view('a');
  assert.ok(bumps > 0 && health < HEALTH && health >= HEALTH - 10 * bumps, `${health} after ${bumps} bumps`);
  g.m.hurt('a', health - 2, 'b');
  for (let i = 0; i < 4; i++) {
    g.put('a', 1, 50, 110);
    g.m.plane('a')!.speed = 72;
    g.run(1);
  }
  assert.ok(g.view('a').bumps > bumps + 2);
  assert.equal(g.view('a').health, 1);
  assert.equal(g.downs().length, 0);
});

test('whoever hurt them last gets the takedown, if it was in the last 8 s', () => {
  const g = fight(['a', 'b', 'c']);
  g.m.hurt('c', 90, 'a');
  g.m.hurt('c', 10, 'b');
  assert.deepEqual([g.view('a').score, g.view('b').score], [0, 1]);
  g.run(OUT_SECONDS + SAFE_SECONDS + 1);
  // Not by anybody, but soon after.
  g.m.hurt('c', 50, 'a');
  g.run(CREDIT_SECONDS - 1);
  g.m.hurt('c', 80, null);
  assert.equal(g.view('a').score, 1);
  g.run(OUT_SECONDS + SAFE_SECONDS + 1);
  g.m.hurt('c', 50, 'a');
  g.run(CREDIT_SECONDS + 1);
  g.m.hurt('c', 100, null);
  assert.equal(g.view('a').score, 1);
  g.tick();
  assert.deepEqual(g.downs().map((d) => d.what === 'down' && d.by), ['b', 'a', null]);
});

test('down for 3 s, then back away from everyone, and safe for 2 s or until you shoot', () => {
  const g = fight(['a', 'b', 'c']);
  g.put('b', 50, 90, 0);
  g.m.hurt('b', 200, 'a');
  const { y } = g.view('b');
  g.run(OUT_SECONDS - 0.1);
  assert.ok(g.view('b').out > 0);
  assert.ok(g.view('b').y < y - 10, 'it floats down');
  assert.equal(g.shoot('b'), false);
  g.m.hurt('b', 200, 'a');
  assert.equal(g.view('a').score, 1, 'not twice');
  g.run(0.1);
  const b = g.view('b');
  assert.deepEqual([b.out, b.health, b.safe], [0, HEALTH, SAFE_SECONDS]);
  for (const id of ['a', 'c']) assert.ok(gap(spotOf(g.view(id)), spotOf(b)) >= BACK.clear);
  // A shot goes right through.
  const near = () => {
    const { x, z } = g.m.plane('b')!;
    g.put('b', x, 90, z);
    g.put('a', x, 90, z - 40);
    g.shoot('a');
    g.run(0.5);
  };
  near();
  assert.equal(g.hits(), 0);
  assert.ok(g.view('b').safe > 0);
  g.shoot('b');
  assert.equal(g.view('b').safe, 0);
  near();
  assert.equal(g.hits(), 1);
  g.m.hurt('b', 200, 'a');
  g.run(OUT_SECONDS + SAFE_SECONDS);
  near();
  assert.equal(g.hits(), 2, 'safe only lasts 2 s');
});

test('coming back is always away from the others, and never over anybody', () => {
  const roll = dice(5);
  for (let i = 0; i < 200; i++) {
    const others = Array.from({ length: 7 }, () => startSpot({ ...EMPTY, start: { out: roll() * 500, high: 70 } }, roll() * 8, 8));
    const at = spotOf(backSpot(EMPTY, others));
    assert.ok(Math.min(...others.map((o) => gap(spotOf(o), at))) > 100);
  }
  assert.ok(backSpot(EMPTY, []));
});

const finish = (g: ReturnType<typeof fight>) => {
  while (g.m.phase === 'play') g.tick();
  return [...g.m.winners].sort();
};

test('most takedowns in 4 minutes wins, and ties share it', () => {
  const g = fight(['a', 'b', 'c']);
  g.m.hurt('c', 100, 'a');
  g.run(6);
  g.m.hurt('c', 100, 'a');
  g.m.hurt('a', 100, 'b');
  g.run(PLAY_SECONDS - 6.1);
  assert.equal(g.m.phase, 'play');
  assert.deepEqual(finish(g), ['a']);
  assert.deepEqual(g.m.view().winners, ['a']);
  // Nothing counts any more.
  g.m.hurt('a', 100, 'c');
  assert.equal(g.shoot('c'), false);
  assert.equal(g.view('c').score, 0);

  const tie = fight(['a', 'b', 'c']);
  tie.m.hurt('c', 100, 'a');
  tie.m.hurt('a', 100, 'b');
  assert.deepEqual(finish(tie), ['a', 'b']);
  assert.deepEqual(finish(fight()), ['a', 'b'], 'with no takedowns at all, everyone shares it');
});

test('somebody leaving takes their shots and score along, and the game goes on', () => {
  const g = fight(['a', 'b', 'c']);
  g.m.hurt('c', 100, 'b');
  g.run(6);
  g.m.hurt('c', 50, 'b');
  g.put('b', 0, 90, 0);
  g.put('a', 0, 90, 60);
  g.tick();
  g.shoot('b');
  g.m.leave('b');
  g.run(1);
  assert.equal(g.hits(), 0);
  g.m.hurt('c', 100, null);
  g.tick();
  const last = g.downs().at(-1)!;
  assert.ok(last.what === 'down' && last.by === null, 'somebody who\'s gone doesn\'t get it');
  // Leaving while you're out, too.
  g.m.leave('c');
  g.m.hurt('c', 1, 'a');
  assert.equal(g.m.shoot('c', g.shot([0, 90, 0], [0, 0, 1])), false);
  assert.deepEqual(finish(g), ['a']);
  g.m.leave('a');
  g.run(1);
});

/**
 * Two people on connections this slow. `a` chases `b`, who weaves, and both browsers do what the
 * real ones do. Returns how many shots `a` saw hit, and how many the server says did.
 */
function online(oneWay: number, vary = 0) {
  const roll = dice(oneWay + vary + 3);
  const g = fight();
  const { m } = g;
  const began = m.madeAt;
  g.put('a', 0, 90, 0);
  g.put('b', 15, 95, 60);
  const self = new Self(g.view('a'), EMPTY);
  const play = new Playback();
  const tracers = new Tracers();
  const up: { at: number; fly: [number, number, number]; shots: SentShot[] }[] = [];
  const down: { at: number; s: State }[] = [];
  const sent = new Map<number, number>();
  let unsent: SentShot[] = [];
  let [lag, n, sentAt, seen, nextShot] = [oneWay * 2 + vary, 0, 0, 0, 1500];
  let was: Spot | null = null;
  for (let now = 0; now < 20_000; now += 1000 / 60) {
    while (down.length > 0 && down[0]!.at <= now) {
      const { s } = down.shift()!;
      play.push(s, now);
      const mine = s.planes[0]!;
      const at = sent.get(mine.seen);
      if (at !== undefined) lag += (now - at - lag) * 0.15;
      sent.delete(mine.seen);
      self.correct(mine, play.arrival(s) - lag);
    }
    const shown = play.at(now, 1 / 60);
    let [steer, climb] = [0, 0];
    if (shown) {
      const b = between(shown.a.planes[1], shown.b.planes[1]!, shown.t);
      const { from, way, mark } = aimFrom(self.body, [b], AIM_HELP.other);
      const to = mark ? mark.spot : spotOf(b);
      const nose = noseOf(self.body);
      const want = unit([to[0] - from[0], to[1] - from[1], to[2] - from[2]])!;
      steer = Math.max(-1, Math.min(1, -Math.atan2(Math.sin(Math.atan2(want[0], want[2]) - Math.atan2(nose[0], nose[2])), Math.cos(Math.atan2(want[0], want[2]) - Math.atan2(nose[0], nose[2]))) * 3));
      climb = Math.max(-1, Math.min(1, Math.asin(want[1]) / 1.05));
      const spot = spotOf(b);
      if (now > nextShot && now < 18_500 && mark?.on) {
        nextShot = now + 400;
        tracers.add('a', from, way, 1);
        unsent.push([...from, ...way, shown.when]);
      }
      seen += tracers.step(1 / 60, [{ id: 'b', was: was ?? spot, now: spot }]).length;
      was = spot;
    }
    self.step(stick({ steer, climb }), 1 / 60, now);
    if (now - sentAt >= 49) {
      sentAt = now;
      sent.set(++n, now);
      up.push({ at: Math.max(up.at(-1)?.at ?? 0, now + oneWay + roll() * vary), fly: [steer, climb, 0], shots: unsent });
      unsent = [];
    }
    while (m.madeAt - began + TICK_MS <= now) {
      const at = m.madeAt - began + TICK_MS;
      while (up.length > 0 && up[0]!.at <= at) {
        const { fly, shots } = up.shift()!;
        m.steer('a', ...fly, n - up.length);
        for (const s of shots) assert.ok(m.shoot('a', s));
      }
      m.steer('b', Math.sin(at / 900), Math.cos(at / 1300) * 0.5, 0, 1);
      // So it's the same plane all along.
      if (g.view('b').health < 50) m.hurt('b', -50, null);
      g.tick();
      down.push({ at: Math.max(down.at(-1)?.at ?? 0, at + oneWay + roll() * vary), s: m.view() });
    }
  }
  return { seen, judged: g.hits(), shots: g.news.filter((x) => x.what === 'shot').length };
}

test('what you see hit is what hits, on fast and slow connections', () => {
  for (const [oneWay, vary] of [[10, 0], [60, 0], [120, 0], [200, 0], [40, 60], [100, 80]] as const) {
    const { seen, judged, shots } = online(oneWay, vary);
    assert.ok(shots > 15 && seen > shots * 0.4, `only ${seen} of ${shots} hit, ${oneWay} to ${oneWay + vary} ms each way`);
    assert.ok(Math.abs(seen - judged) <= Math.max(1, shots * 0.08), `${oneWay} to ${oneWay + vary} ms each way: saw ${seen} of ${shots} hit, and the server says ${judged}`);
  }
});

test('everyone else\'s shots are drawn in the past with them, and go once they\'ve hit', () => {
  const t = new Tracers();
  const shot = (n: number) => ({ n, what: 'shot', by: 'b', from: [0, 50, 0], way: [0, 0, 1] }) as const;
  t.hear(shot(1), 1000, 0.9);
  assert.equal(t.all(900).length, 0, 'not yet');
  assert.ok(Math.abs(t.all(1050)[0]!.age - 0.1) < 1e-9);
  t.drop(1);
  assert.equal(t.all(1100).length, 0);
  // You're told at once that one hit you, which can be before it's drawn.
  t.drop(2);
  t.hear(shot(2), 1100, 0.9);
  t.hear(shot(3), 1100, 0.9);
  assert.equal(t.all(1100).length, 1);
  assert.equal(t.all(2100).length, 0);
});

/** Seconds of shooting at somebody weaving in front of you to take them down, by how well you aim (`off` in radians, and how late). */
function timeToWin(off: number, late: number, seed: number, help: number = AIM_HELP.other): number {
  const roll = dice(seed);
  const g = fight();
  g.put('a', 0, 90, 0);
  const [side, far] = [(roll() - 0.5) * 30, 50 + roll() * 50];
  g.put('b', side, 90 + (roll() - 0.5) * 20, far, (roll() - 0.5) * 1.5);
  const phase = roll() * 6;
  const old: { steer: number; climb: number }[] = [];
  let [firing, spent, next, held] = [0, 0, 0, 0];
  let wobble = [0, 0];
  for (let t = 0; t < 120; t += TICK) {
    const a = g.m.plane('a')!;
    const b = g.view('b');
    if (b.out > 0) return spent;
    g.m.steer('b', Math.sin(t * 0.9 + phase) * 0.7, Math.cos(t * 0.7 + phase) * 0.4, 0, 0);
    // Your hand wanders, a few times a second.
    if (t >= next) {
      next = t + 0.35;
      wobble = [(roll() + roll() + roll() - 1.5) * 2 * off, (roll() + roll() + roll() - 1.5) * 2 * off];
    }
    const { from, way, mark } = aimFrom(a, [b], help);
    const to = mark?.spot ?? spotOf(b);
    const want = unit([to[0] - from[0], to[1] - from[1], to[2] - from[2]])!;
    const nose = noseOf(a);
    const turn = Math.atan2(want[0], want[2]) + wobble[0]! - Math.atan2(nose[0], nose[2]);
    old.push({ steer: Math.max(-1, Math.min(1, -Math.atan2(Math.sin(turn), Math.cos(turn)) * 4)), climb: Math.max(-1, Math.min(1, (Math.asin(want[1]) + wobble[1]!) / 1.05)) });
    const hands = old[Math.max(0, old.length - 1 - Math.round(late / TICK))]!;
    // Keeping about the same way behind.
    const gone = gap(spotOf(a), spotOf(b));
    g.m.steer('a', hands.steer, hands.climb, gone > 90 ? 1 : gone < 45 ? 2 : 0, 0);
    // They shoot once they think they're about on, with pauses so it doesn't get too hot.
    const near = angleBetween(nose, want) < off * 1.5 + 0.06;
    if (near && held < 3) {
      spent += TICK;
      held += TICK;
      firing += TICK;
      if (firing >= SHOT.each - 1e-9) {
        firing -= SHOT.each;
        g.m.shoot('a', g.shot(from, way));
      }
    } else held = near ? (held > 5 ? 0 : held + TICK) : 0;
    g.tick();
  }
  return 120;
}

test('good aim takes somebody down in about 2 s of shooting, and poor aim much longer', (t) => {
  const middle = (off: number, late: number, help?: number) => Array.from({ length: 60 }, (_, i) => timeToWin(off, late, i * 97 + 11, help)).sort((a, b) => a - b)[30]!;
  const perfect = Math.ceil(HEALTH / SHOT.damage - 1) * SHOT.each;
  const [good, fair, poor, touch] = [middle(0.03, 0.1), middle(0.08, 0.15), middle(0.16, 0.25), middle(0.08, 0.15, AIM_HELP.touch)];
  t.diagnostic(`every shot hitting ${perfect.toFixed(2)} s, good ${good.toFixed(2)} s, fair ${fair.toFixed(2)} s (touch ${touch.toFixed(2)} s), poor ${poor.toFixed(2)} s`);
  assert.ok(good > 1.5 && good < 2.6, `good aim took ${good} s`);
  assert.ok(poor > good * 2.5, `poor aim took ${poor} s`);
  assert.ok(touch <= fair);
});
