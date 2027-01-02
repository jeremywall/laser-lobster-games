import assert from 'node:assert/strict';
import { test } from 'node:test';
import { newPlane } from '../src/flight.ts';
import { angleBetween, gap } from '../src/guns.ts';
import { Match } from '../src/match.ts';
import { arrives, bend, inSight } from '../src/missiles.ts';
import { HELD } from '../src/shared.ts';
import type { News, State } from '../src/shared.ts';
import { Tracks } from '../src/tracks.ts';
import { HEALTH, LOCK, MISSILE, MISSILES, OUT_SECONDS, SAFE_SECONDS, SHAKE, TICK_MS, TURN } from '../src/tuning.ts';
import type { World } from '../src/world.ts';
import { dangerText, sideText } from '../src/words.ts';
import { BUSY, EMPTY } from './help.ts';
import { chased, game } from './players.ts';
import type { Dodge, Skill } from './players.ts';

const TICK = TICK_MS / 1000;

/** A game that's begun, with `a` right behind `b`, and anybody else far away. */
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
  const put = (id: string, x: number, y: number, z: number, yaw = 0) => Object.assign(m.plane(id)!, { x, y, z, yaw, pitch: 0, turn: 0, bank: 0 });
  const hold = (id: string, held: number, steer = 0) => m.steer(id, steer, 0, held, 1);
  const press = (id: string) => { hold(id, HELD.launch); tick(); hold(id, 0); };
  ids.slice(2).forEach((id, i) => put(id, 300 + i * 40, 90, -300));
  put('a', 0, 90, -200);
  put('b', 0, 90, -140);
  /** Locks on and launches, by `a`. */
  const launch = () => {
    for (let i = 0; i < 60 && view('a').lock?.full !== 1; i++) tick();
    press('a');
    assert.equal(m.view().missiles.at(-1)?.by, 'a');
  };
  const pops = () => news.filter((n) => n.what === 'pop');
  return { m, news, tick, run, view, put, hold, press, launch, pops, missiles: () => m.view().missiles };
}

test('keeping somebody in front of you for a moment locks on, and then one press launches one missile', () => {
  const g = fight();
  g.press('a');
  assert.equal(g.missiles().length, 0, 'not without a lock');
  g.run(LOCK.takes - 0.2);
  const { lock } = g.view('a');
  assert.ok(lock?.on === 'b' && lock.full > 0.5 && lock.full < 1, JSON.stringify(lock));
  g.run(0.2);
  assert.equal(g.view('a').lock?.full, 1);
  assert.equal(g.view('b').lock, null, 'nobody\'s in front of them');
  // Holding it down is still one press.
  g.hold('a', HELD.launch);
  g.tick();
  assert.deepEqual([g.missiles().length, g.view('a').missiles, g.view('a').lock], [1, MISSILES.most - 1, null], 'the next needs a lock of its own');
  g.run(0.5);
  assert.equal(g.view('a').missiles, MISSILES.most - 1);
});

test('a press just before the lock still counts, if it\'s still down', () => {
  const g = fight();
  g.run(LOCK.takes - 0.15);
  g.hold('a', HELD.launch);
  g.run(0.2);
  assert.equal(g.missiles().length, 1);
});

test('looking away for a blink keeps a lock, and for longer loses it', () => {
  for (const [away, kept] of [[LOCK.keeps - 0.1, true], [LOCK.keeps + 0.1, false]] as const) {
    const g = fight();
    g.run(LOCK.takes + 0.1);
    for (let t = 0; t < away - 1e-6; t += TICK) {
      const { x, z } = g.m.plane('b')!;
      g.put('a', x, 90, z - 60, 1);
      g.tick();
    }
    assert.equal(g.view('a').lock?.on === 'b' && g.view('a').lock?.full === 1, kept, `away for ${away} s`);
  }
});

test('no locking on from too far, too wide, through something solid, or to somebody who\'s out or safe', () => {
  const locks = (set: (g: ReturnType<typeof fight>) => void, world = EMPTY) => {
    const g = fight(['a', 'b'], world);
    set(g);
    g.run(0.2);
    return g.view('a').lock !== null;
  };
  assert.ok(locks(() => {}));
  assert.ok(!locks((g) => g.put('b', 0, 90, -200 + LOCK.range + 20)));
  assert.ok(!locks((g) => g.put('b', 60, 90, -100)));
  // The tall post.
  assert.ok(!locks((g) => { g.put('a', 0, 50, 90); g.put('b', 0, 50, 185); }, BUSY));
  assert.ok(!locks((g) => g.m.hurt('b', 200, null)));
  const g = fight();
  g.m.hurt('b', 200, null);
  g.run(OUT_SECONDS + 0.1);
  assert.ok(g.view('b').safe > 0);
  const { x, z } = g.view('b');
  g.put('a', x, 90, z - 50);
  g.put('b', x, 90, z);
  g.run(0.2);
  assert.equal(g.view('a').lock, null);
  g.run(SAFE_SECONDS);
  assert.ok(g.view('a').lock);
  assert.ok(inSight(BUSY, [40, 50, 90], [40, 50, 180]) && !inSight(BUSY, [0, 50, 90], [0, 50, 180]));
});

test('it sticks with who it\'s on, until somebody\'s clearly nearer the middle', () => {
  const g = fight(['a', 'b', 'c']);
  g.put('b', 8, 90, -140);
  g.put('c', -7, 90, -140);
  g.run(0.1);
  assert.equal(g.view('a').lock?.on, 'c');
  g.put('b', g.m.plane('a')!.x + 5, 90, g.m.plane('a')!.z + 60);
  g.put('c', g.m.plane('a')!.x - 7, 90, g.m.plane('a')!.z + 60);
  g.tick();
  assert.equal(g.view('a').lock?.on, 'c');
  g.put('b', g.m.plane('a')!.x, 90, g.m.plane('a')!.z + 60);
  g.run(LOCK.keeps + 0.1);
  assert.equal(g.view('a').lock?.on, 'b');
});

test('a missile hits somebody who does nothing, and two take them down for whoever launched them', () => {
  const g = fight();
  g.launch();
  g.run(4);
  assert.deepEqual(g.pops().map((p) => p.what === 'pop' && [p.by, p.on, p.hit]), [['a', 'b', true]]);
  assert.equal(g.view('b').health, HEALTH - MISSILE.damage);
  assert.equal(g.missiles().length, 0);
  g.launch();
  g.run(4);
  assert.equal(g.view('a').score, 1);
  const down = g.news.find((n) => n.what === 'down');
  assert.ok(down?.what === 'down' && down.by === 'a' && down.on === 'b');
});

test('the last to hurt them gets the takedown, guns or missile, and it still counts if the launcher is out by then', () => {
  const g = fight(['a', 'b', 'c']);
  g.m.hurt('b', 60, 'c');
  g.launch();
  g.m.hurt('a', 200, 'c');
  g.run(3);
  assert.deepEqual([g.view('a').score, g.view('c').score], [1, 1]);
  const gone = fight(['a', 'b', 'c']);
  gone.launch();
  gone.m.leave('a');
  gone.run(3);
  assert.equal(gone.view('b').health, HEALTH, 'somebody who leaves takes their missiles along');
});

test('you carry two, and get them back one at a time', () => {
  const g = fight();
  const near = () => {
    const { x, z } = g.m.plane('a')!;
    g.put('b', x, 90, z + 60);
  };
  g.launch();
  near();
  g.launch();
  assert.equal(g.view('a').missiles, 0);
  near();
  g.run(0.5);
  assert.equal(g.view('a').lock, null, 'nobody\'s warned by somebody with none left');
  g.put('a', 0, 90, 0);
  g.put('b', 0, 90, 300, Math.PI / 2);
  const wait = (n: number) => { let t = 0; for (; g.view('a').missiles < n && t < 30; t += TICK) { g.put('a', 0, 90, 0); g.tick(); } return t; };
  assert.ok(wait(1) < MISSILES.back);
  assert.ok(Math.abs(wait(2) - MISSILES.back) < 0.11);
  g.run(MISSILES.back + 1);
  assert.deepEqual([g.view('a').missiles, g.view('a').reload], [MISSILES.most, 0], 'never more');
});

test('launching ends being safe, and a new plane has all its missiles', () => {
  const g = fight();
  g.launch();
  g.m.hurt('a', 200, null);
  g.run(OUT_SECONDS);
  assert.deepEqual([g.view('a').missiles, g.view('a').safe], [MISSILES.most, SAFE_SECONDS]);
  const { x, z } = g.m.plane('a')!;
  g.put('a', x, 90, z);
  g.put('b', x, 90, z + 60);
  g.launch();
  assert.equal(g.view('a').safe, 0);
});

/** How much of the time a missile hits, launched from all sides and distances at somebody who does this. */
const hits = (dodge: Dodge, late = 0, world = EMPTY, games = 150) => Array.from({ length: games }, (_, i) => chased(i, dodge, late, world)).filter(Boolean).length / games;
const percent = (n: number) => `${Math.round(n * 100)}%`;
const NOTHING: Dodge = () => [0, 0, 0];
const ROLL: Dodge = ({ near }) => [0, 0, near <= SHAKE.roll ? HELD.left : 0];
/** A tight turn from when it's 2 s away. */
const TURN_HARD: Dodge = ({ near }) => (near <= SHAKE.turn ? [1, 0, HELD.brake] : [0, 0, 0]);

test('doing nothing usually gets you hit, and a roll at the right moment or a hard turn usually doesn\'t', (t) => {
  const weaving = hits(({ t }) => [Math.sin(t * 0.9) * 0.7, Math.cos(t * 0.7) * 0.4, 0]);
  const [nothing, quick, slow] = [hits(NOTHING), hits(ROLL, 0.25), hits(ROLL, 0.5)];
  const [early, always] = [hits(({ t }) => [0, 0, t < 0.2 ? HELD.left : 0]), hits(() => [0, 0, HELD.left])];
  const [turn, late, round] = [hits(TURN_HARD, 0.25), hits(({ near }) => (near < 0.7 ? [1, 0, HELD.brake] : [0, 0, 0]), 0.25), hits(() => [1, 0, HELD.brake])];
  t.diagnostic(`hit: doing nothing ${percent(nothing)}, weaving gently ${percent(weaving)}`);
  t.diagnostic(`hit: rolling 0.25 s after the sign ${percent(quick)}, 0.5 s after ${percent(slow)}, as it's launched ${percent(early)}, over and over ${percent(always)}`);
  t.diagnostic(`hit: turning hard in time ${percent(turn)}, too late ${percent(late)}, going round and round ${percent(round)}`);
  assert.ok(nothing > 0.9 && weaving > 0.8);
  assert.ok(quick < 0.1 && slow < 0.15);
  assert.ok(early > 0.8, 'much too early is no good');
  assert.ok(always > 0.15, 'and rolling all the time isn\'t a sure thing');
  assert.ok(turn < 0.25);
  assert.ok(late > 0.8);
});

test('something solid in between stops it, and so does a hill', () => {
  // They get behind it once it's on its way. With nothing there, it hits them.
  for (const [from, to, behind, yaw] of [[[-30, 50, 60], [-16, 50, 120], [6, 50, 168], 0.2], [[40, 30, 90], [80, 30, 72], [180, 20, 0], 1.9]] as const) {
    for (const world of [BUSY, EMPTY]) {
      const g = fight(['a', 'b'], world);
      for (let i = 0; i < 60 && g.view('a').lock?.full !== 1; i++) { g.put('a', from[0], from[1], from[2], yaw); g.put('b', to[0], to[1], to[2], yaw); g.tick(); }
      g.press('a');
      g.put('b', behind[0], behind[1], behind[2], yaw);
      g.tick();
      assert.equal(g.missiles()[0]!.lost, world === BUSY);
      g.run(5);
      const [pop] = g.pops();
      assert.equal(pop?.what === 'pop' && pop.hit, world === EMPTY);
      assert.equal(g.view('b').health, world === EMPTY ? HEALTH - MISSILE.damage : HEALTH);
    }
  }
});

test('it gives up after a few seconds, and can\'t hurt anybody once it\'s lost them', () => {
  const g = fight();
  g.launch();
  const t0 = g.m.madeAt;
  // Always just out of reach.
  while (g.missiles().length > 0) {
    const [d] = g.missiles();
    g.put('b', d!.spot[0], 90, d!.spot[2] + 60);
    g.tick();
  }
  assert.ok(Math.abs((g.m.madeAt - t0) / 1000 - MISSILE.lasts) < 0.2);
  assert.equal(g.view('b').health, HEALTH);

  const lost = fight();
  lost.launch();
  lost.run(0.3);
  lost.put('b', lost.missiles()[0]!.spot[0] + 50, 90, lost.missiles()[0]!.spot[2] - 20);
  lost.tick();
  const [d] = lost.missiles();
  assert.equal(d!.lost, true);
  // Right in its way now.
  lost.put('b', d!.spot[0], 90, d!.spot[2] + 15);
  lost.run(1);
  assert.equal(lost.missiles().length, 0);
  assert.equal(lost.view('b').health, HEALTH);
});

test('a missile loses somebody who\'s taken down or has left, and everybody when time\'s up', () => {
  for (const go of [(g: ReturnType<typeof fight>) => g.m.hurt('b', 200, null), (g: ReturnType<typeof fight>) => g.m.leave('b')]) {
    const g = fight(['a', 'b', 'c']);
    g.launch();
    go(g);
    g.tick();
    assert.equal(g.missiles()[0]?.lost, true);
    g.run(1);
    assert.equal(g.missiles().length, 0);
  }
  const g = fight();
  g.launch();
  g.m.clock = TICK;
  g.tick();
  assert.equal(g.m.phase, 'done');
  g.run(2);
  assert.equal(g.view('b').health, HEALTH);
  assert.equal(g.view('a').lock, null);
});

test('it turns less sharply than any plane, and there\'s always time to see it', () => {
  assert.ok(MISSILE.turn < TURN.rate * TURN.boost);
  const turned = bend([0, 0, 1], [1, 0, 0], 0.3);
  assert.ok(Math.abs(angleBetween(turned, [0, 0, 1]) - 0.3) < 1e-6 && turned[0] > 0);
  assert.deepEqual(bend([0, 0, 1], [1, 0, 0], 2), [1, 0, 0]);
  assert.ok(Math.abs(angleBetween(bend([0, 0, 1], [0, 0, -1], 0.3), [0, 0, 1]) - 0.3) < 1e-6);
  // Launched head on from very close, it goes right by.
  const g = fight();
  for (let i = 0; i < 60 && g.view('a').lock?.full !== 1; i++) { g.put('a', 0, 90, 0); g.put('b', 0, 90, 40, Math.PI); g.tick(); }
  g.put('b', 0, 90, 25, Math.PI);
  g.press('a');
  g.run(2);
  assert.equal(g.view('b').health, HEALTH);
});

const SKILLS: Record<'good' | 'fair' | 'poor', Skill> = {
  good: { off: 0.04, late: 0.1, dodges: 0.75, launches: 3 }, fair: { off: 0.08, late: 0.15, dodges: 0.5, launches: 2 }, poor: { off: 0.16, late: 0.25, dodges: 0.25, launches: 1 },
};

test('in simulated games guns still get most of the takedowns, and missiles a fair few', (t) => {
  const { good, fair, poor } = SKILLS;
  let [guns, missiles] = [0, 0];
  for (const [name, skills] of Object.entries({ 'six good': Array<Skill>(6).fill(good), 'six fair': Array<Skill>(6).fill(fair), 'eight mixed': [good, good, fair, fair, fair, fair, poor, poor] })) {
    const sum = { guns: 0, missiles: 0, launched: 0, hit: 0 };
    for (let i = 0; i < 4; i++) {
      const one = game(i, skills, BUSY);
      for (const k of ['guns', 'missiles', 'launched', 'hit'] as const) sum[k] += one[k];
    }
    guns += sum.guns;
    missiles += sum.missiles;
    t.diagnostic(`${name}: ${sum.guns} by guns and ${sum.missiles} by missile in 4 games. ${sum.hit} of ${sum.launched} missiles hit`);
  }
  const part = guns / (guns + missiles);
  assert.ok(part > 0.5 && part < 0.95, `${percent(part)} by guns`);
});

test('a missile after you is drawn where it really is by now, and yours leave from your plane', () => {
  for (const ahead of [0, 120, 300]) {
    const g = fight();
    const tracks = new Tracks(EMPTY);
    const states: State[] = [];
    const real = new Map<number, [number, number, number]>();
    g.launch();
    for (let i = 0; i < 24 && g.missiles().length > 0; i++) {
      const s = structuredClone(g.m.view());
      states.push(s);
      real.set(s.at, [...s.missiles[0]!.spot] as [number, number, number]);
      // Their browser has only heard up to `ahead` ago.
      const heard = states.find((o) => o.at === s.at - ahead);
      if (heard) {
        tracks.hear(heard);
        const [seen] = tracks.all('b', g.m.plane('b')!, s.at, s.at - ahead * 2 - 100);
        assert.ok(gap(seen!.spot, real.get(s.at)!) < 3, `${gap(seen!.spot, real.get(s.at)!)} off with ${ahead} ms`);
      }
      g.tick();
    }
  }
  const g = fight();
  g.launch();
  const tracks = new Tracks(EMPTY);
  tracks.hear(g.m.view());
  const { at, missiles: [m] } = g.m.view();
  const mine = g.m.plane('a')!;
  assert.ok(gap(tracks.all('a', mine, at, at - 200)[0]!.spot, m!.spot) < 1);
  assert.equal(tracks.all('c', mine, at, at - 200).length, 0, 'everyone else sees it leave with its plane, a little later');
  // Gone as soon as it's gone, if it was after you.
  tracks.hear({ at: at + TICK_MS, missiles: [] });
  assert.equal(tracks.all('b', g.m.plane('b')!, at + TICK_MS, at).length, 0);
});

test('the warnings say who, which side and how long, and when to roll', () => {
  const me = { x: 0, z: 0 };
  // Right is -x when facing +z.
  assert.deepEqual([[0, 0, 50], [0, 0, -50], [-50, 0, 0], [50, 0, 0]].map((s) => sideText(me, 0, s as [number, number, number])), ['ahead of you', 'behind you', 'on your right', 'on your left']);
  assert.equal(sideText(me, Math.PI / 2, [0, 0, 50]), 'on your right');
  const words = { missile: 'Duck', missiles: 'Ducks' };
  const calm = { coming: null, rolling: false, away: false, locking: null, refused: null };
  const text = (d: Partial<Parameters<typeof dangerText>[0]>) => { const { big, small } = dangerText({ ...calm, ...d }, 'keys', words); return `${big} ${small}`.trim(); };
  const ann = { name: 'Ann', locked: false };
  assert.equal(text({}), '');
  assert.equal(text({ locking: ann }), 'Ann is locking on to you');
  assert.equal(text({ locking: { ...ann, locked: true } }), 'Ann has locked on to you!');
  assert.equal(text({ locking: ann, coming: { side: 'behind you', near: 2.34 } }), 'Duck behind you! 2.3 s');
  assert.equal(text({ coming: { side: 'behind you', near: 0.6 } }), 'Roll! Q or E');
  assert.equal(text({ coming: { side: 'behind you', near: 0.6 }, rolling: true }), 'Duck behind you! 0.6 s');
  assert.equal(text({ away: true }), 'You got away!');
  assert.equal(text({ refused: { missiles: 0 } }), 'No ducks left You get them back');
  const m = { spot: [0, 90, -50] as const, way: [0, 0, 1] as const, speed: 95 };
  assert.ok(Math.abs(arrives(m, newPlane(0, 90, 0, 0)) - (50 - MISSILE.size) / (95 - 42)) < 0.01);
  assert.equal(arrives({ ...m, way: [0, 0, -1] }, newPlane(0, 90, 0, 0)), Infinity);
});
