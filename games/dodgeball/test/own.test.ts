import assert from 'node:assert/strict';
import { test } from 'node:test';
import { aimThrow, chargeOf } from '../src/aim.ts';
import { seg } from '../src/ball.ts';
import { Match } from '../src/match.ts';
import { OwnThrow, pathOf } from '../src/own.ts';
import { READY_SECONDS, TICK_S } from '../src/shared.ts';
import type { State, Vec3 } from '../src/shared.ts';

/**
 * A real match and a pretend network: states reach the browser `lag` seconds after the server
 * makes them (and the release reaches the server `lag` after it's let go), and everyone else is
 * drawn 0.1 s behind the newest state. Your ball must leave your hand at once and only ever move
 * on toward the target: never back toward the hand.
 */
function throwOver(lag: number, burst = 0, hold = 0) {
  const match = new Match([{ id: 'p1', name: 'A', color: '#000' }, { id: 'p2', name: 'B', color: '#111' }], { teamSize: 2 });
  const sent: { at: number; state: State }[] = [];
  const tick = () => {
    match.tick();
    sent.push({ at: match.time, state: JSON.parse(JSON.stringify(match.view('p1'))) as State });
  };
  for (let i = 0; i < Math.round((READY_SECONDS + 0.2) / TICK_S); i++) tick();
  // Everyone stands still, p1 with a ball, facing p2 across the line; the balls are out of the way.
  match.balls.forEach((b, i) => { b.seg = seg([6, 0.17, -9 + i * 0.4], [0, 0, 0], match.time, 'rest'); });
  const place = (id: string, x: number, z: number) => Object.assign(match.body(id)!, { x, z, vx: 0, vz: 0, move: [0, 0] });
  place('p1', 0, -4);
  place('p2', 0.5, 4);
  place('fill-1', -4, -8);
  place('fill-2', -4, 8);
  const ball = match.balls[0]!;
  ball.holder = 'p1';
  match.body('p1')!.ball = ball.id;
  tick();
  tick();

  const frame = 1 / 60;
  let local = match.time;
  let serverAt = match.time;
  const releaseAt = local;
  let released = false;
  let own: OwnThrow | null = null;
  const drawn: Vec3[] = [];
  const hand = (() => {
    const known = sent.filter((s) => s.at <= local - lag).at(-1)!.state;
    const me = known.players.find((p) => p.id === 'p1')!;
    const shot = aimThrow({ id: 'p1', team: 0, x: me.x, z: me.z, yaw: me.yaw }, null, chargeOf(hold), known.players);
    own = new OwnThrow(ball.id, seg(shot.from, shot.v, 0, 'air'));
    return shot.from;
  })();
  match.throwStart('p1');
  for (let f = 0; f < 90; f++) {
    local += frame;
    // The server runs its ticks up to now; the release reaches it after the lag.
    while (serverAt + TICK_S <= local) {
      if (!released && serverAt >= releaseAt + lag) {
        match.throwRelease('p1', hold, null);
        released = true;
      }
      tick();
      serverAt = match.time;
    }
    // What the browser has heard: states made `lag` ago, or `lag + burst` ago for those after the throw.
    const heard = sent.filter((s) => s.at <= local - lag - (s.at > releaseAt + lag ? burst : 0)).map((s) => s.state);
    if (heard.length === 0) continue;
    const newest = heard.at(-1)!;
    const T = newest.time - 0.1;
    const path = (t: number) => pathOf(heard, ball.id, t);
    let pos: Vec3 | null = null;
    if (own) {
      const b = newest.balls.find((x) => x.id === ball.id)!;
      if (b.thrower === 'p1' && b.holder === null) own.confirm(b.thrownAt, path);
      pos = own.step(frame, T, path);
      if (own.done) own = null;
    }
    pos ??= path(T);
    if (pos) drawn.push(pos);
  }
  return { drawn, hand };
}

test('your own throw leaves your hand at once and never jumps back, on a good connection and a laggy one', () => {
  for (const [lag, burst, hold] of [[0.01, 0, 0], [0.15, 0, 0], [0.15, 0, 0.7], [0.15, 0.3, 0], [0.3, 0, 0.3]] as const) {
    const { drawn, hand } = throwOver(lag, burst, hold);
    const label = `lag ${lag}, burst ${burst}, hold ${hold}`;
    assert.ok(drawn.length > 30, label);
    // Moving away from the hand from the first frame.
    assert.ok(drawn[0]![2] > hand[2] + 0.1, `${label}: left the hand at once (${drawn[0]![2]} vs ${hand[2]})`);
    // On toward the target until it reaches them: z only ever grows (a hair of slack allowed).
    for (let i = 1; i < drawn.length; i++) {
      const [x, , z] = drawn[i]!;
      if (z > 3.2 || drawn[i - 1]![2] > 3.2) break;
      assert.ok(z >= drawn[i - 1]![2] - 0.02, `${label}: frame ${i} went back from ${drawn[i - 1]![2]} to ${z}`);
      assert.ok(Math.abs(x) < 2, label);
    }
    assert.ok(drawn.some((p) => p[2] > 3), `${label}: reached the target`);
  }
});
