import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Match, NORMAL } from '../src/match.ts';
import { around, ballAt, DELAY_MS, OwnBall } from '../src/own.ts';
import type { Stamped } from '../src/own.ts';
import { step, STEP } from '../src/physics.ts';
import type { Ball } from '../src/physics.ts';
import { MAX_SPEED, TICK_MS } from '../src/shared.ts';
import type { Action, State } from '../src/shared.ts';

/**
 * A server and a browser joined by a pretend network: states take `latency` ms to arrive, and so
 * do shots. The browser draws every `frameMs` the way client.ts does. Returns where it drew our
 * ball each frame from the shot on, and the true path of the shot, every millisecond.
 */
function playShot(o: {
  latency: number;
  power: number;
  start: number;
  others?: number[];
  /** States from the shot on are held back this long, then all arrive at once. */
  late?: number;
  frameMs?: number;
}) {
  const frameMs = o.frameMs ?? 16;
  const ids = ['me', ...(o.others ?? []).map((_, i) => `o${i}`)];
  const match = new Match(ids, () => 0.5, { ...NORMAL, noPowers: true });
  const toClient: { arrive: number; at: number; state: State }[] = [];
  const toServer: { arrive: number; action: Action }[] = [];
  const own = new OwnBall('me');
  let history: Stamped[] = [];
  let offset = 0;
  let latest: State | null = null;
  let shotAt: number | null = null;
  let shotTick: number | null = null;
  let truth: { x: number }[] = [];
  const drawn: { x: number; z: number }[] = [];
  let placed = false;
  for (let now = 0; now < 14000; now++) {
    // The server.
    if (now % TICK_MS === 0) {
      for (const m of toServer.filter((m) => m.arrive <= now)) {
        const a = m.action as { shoot: number; power: number; n: number };
        assert.ok(match.shoot('me', a.shoot, a.power, a.n), 'the server takes the shot');
        shotTick = now;
        // The truth: the table from here, run in the server's steps, and glided between them
        // for every millisecond.
        const balls: Ball[] = match.shooters.map((s) => ({ ...s.ball }));
        const steps: number[] = [];
        for (let t = 0; t <= 7; t += STEP) {
          steps.push(balls[0]!.x);
          step(balls, STEP, 1);
        }
        const per = STEP * 1000;
        truth = [];
        for (let t = 0; t < 7000; t++) {
          const k = Math.floor(t / per);
          const f = t / per - k;
          truth.push({ x: steps[k]! + (steps[k + 1]! - steps[k]!) * f });
        }
      }
      toServer.splice(0, toServer.length, ...toServer.filter((m) => m.arrive > now));
      if (match.phase === 'play' && !placed) {
        placed = true;
        Object.assign(match.find('me')!.ball, { x: o.start, z: 0, vx: 0, vz: 0 });
        (o.others ?? []).forEach((x, i) => Object.assign(match.find(`o${i}`)!.ball, { x, z: 0, vx: 0, vz: 0 }));
      }
      match.madeAt = now;
      match.tick();
      const held = o.late && shotTick !== null && now - shotTick < o.late ? shotTick + o.late - now : 0;
      toClient.push({ arrive: now + o.latency + held, at: now, state: structuredClone(match.view()) });
    }
    // The browser.
    if (now % frameMs !== 0) continue;
    for (const m of toClient.filter((m) => m.arrive <= now).sort((a, b) => a.at - b.at)) {
      latest = m.state;
      const seen = now - m.at;
      const newest = history[history.length - 1];
      if (!newest || m.at < newest.at || Math.abs(seen - offset) > 1000) {
        history = [];
        offset = seen;
      } else {
        offset += (seen - offset) * (seen < offset ? 0.3 : 0.01);
      }
      history.push({ at: m.at, state: m.state });
    }
    toClient.splice(0, toClient.length, ...toClient.filter((m) => m.arrive > now));
    if (!latest || history.length === 0) continue;
    const playback = now - offset - DELAY_MS;
    const moment = around(history, playback);
    while (history.length > 3 && history[1]!.at < playback) history.shift();
    const ours = own.frame(now, frameMs / 1000, playback, history, 1, moment.b.phase === 'play');
    const b = ballAt('me', moment)!;
    const here = ours ?? { x: b.sx + own.slack.x, z: b.sz + own.slack.z };
    const me = latest.balls.find((v) => v.id === 'me')!;
    if (shotAt === null && placed && me.ready && now > 4000) {
      shotAt = now;
      toServer.push({ arrive: now + o.latency, action: { shoot: 0, power: o.power, n: 1 } });
      own.shoot(here, o.power * MAX_SPEED, 0, latest, now);
    }
    if (shotAt !== null) drawn.push(here);
    if (shotAt !== null && now - shotAt > 6500) break;
  }
  return { drawn, truth };
}

/**
 * Each drawn spot must be on the shot's true path (within `near`), at or after where the last one
 * was: never back along it.
 */
function assertForwards(drawn: { x: number; z: number }[], truth: { x: number }[], label: string, near = 0.05) {
  assert.ok(truth.length > 0 && drawn.length > 100, `${label}: it ran`);
  let along = 0;
  drawn.forEach((p, i) => {
    assert.ok(Math.abs(p.z) < 1e-6, `${label}: stays on the line`);
    // The first point on the path, from where we were onwards, that it's on.
    let at = -1;
    for (let t = along; t < truth.length && at === -1; t++) if (Math.abs(truth[t]!.x - p.x) < near) at = t;
    assert.ok(at !== -1, `${label}: frame ${i} at x ${p.x.toFixed(3)} isn't on the path ahead (from ${along} ms along it, at x ${truth[along]!.x.toFixed(3)})`);
    along = at;
  });
  // And it got there in the end.
  const last = drawn[drawn.length - 1]!;
  assert.ok(Math.abs(last.x - truth[truth.length - 1]!.x) < 0.05, `${label}: ends where the server has it: ${last.x} vs ${truth[truth.length - 1]!.x} (${drawn.length} frames)`);
}

for (const [label, latency, late] of [['a good connection', 10, 0], ['a laggy connection', 150, 0], ['a laggy connection, the shot arriving late', 150, 300]] as const) {
  test(`after a shot your ball never goes back along its path: ${label}`, () => {
    const fast = playShot({ latency, late, power: 1, start: 2 });
    assertForwards(fast.drawn, fast.truth, 'a fast shot into the cushion');
    const slow = playShot({ latency, late, power: 0.25, start: -6 });
    assertForwards(slow.drawn, slow.truth, 'a slow shot');
    const hit = playShot({ latency, late, power: 0.8, start: -6, others: [-3] });
    assertForwards(hit.drawn, hit.truth, 'a shot straight into another ball');
  });
}

test('a shot the server never takes glides back to where it has the ball', () => {
  const match = new Match(['me'], () => 0.5, { ...NORMAL, noPowers: true });
  while (match.phase !== 'play') match.tick();
  match.tick();
  match.madeAt = 1000;
  const state = structuredClone(match.view());
  const history: Stamped[] = [{ at: 1000, state }];
  const own = new OwnBall('me');
  const start = state.balls[0]!;
  own.shoot({ x: start.x, z: start.z }, 5, 0, state, 0);
  let last = { x: 0, z: 0 };
  for (let now = 16; now < 4000; now += 16) {
    const at = own.frame(now, 0.016, 1000, history, 1, true);
    last = at ?? { x: start.x + own.slack.x, z: start.z + own.slack.z };
  }
  assert.equal(own.predicting, false);
  assert.ok(Math.abs(last.x - start.x) < 0.01);
});
