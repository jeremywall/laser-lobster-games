import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Match, MAX_REWIND } from '../src/match.ts';
import { newGait, RUN_CADENCE_TOP, stepGait } from '../src/gait.ts';
import { around } from '../src/moment.ts';
import type { Update } from '../src/moment.ts';
import { WALK_SPEED } from '../src/physics.ts';
import { DELAY_MS, GROW, Playback, SHRINK_FAST, SPARE_MS } from '../src/playback.ts';
import { HEEL, recordedPose, SOLE, TOE } from '../src/recorded.ts';
import type { RecordedPose } from '../src/recorded.ts';
import { TICK_MS } from '../src/shared.ts';
import { AT } from '../src/skeleton.ts';
import { SPRINT_SPEED } from '../src/sprint.ts';
import { aboutX, plus, times, turned } from '../src/turns.ts';
import { fillGuns, giveGuns } from './guns.ts';

const FRAME_MS = 1000 / 60;
/** An update's usual trip to the browser in these tests, and how far apart the two clocks are. */
const DOWN_MS = 20;
const CLOCKS = 5000;

function seeded(seed: number) {
  return () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };
}

/** When each update gets here, given how late each one is. They come in order, so one held up holds up the rest. */
function arrivals(seconds: number, late: (at: number) => number): { at: number; on: number }[] {
  let last = 0;
  return Array.from({ length: seconds * 1000 / TICK_MS }, (_, i) => {
    const at = i * TICK_MS;
    last = Math.max(last, at + CLOCKS + DOWN_MS + late(at));
    return { at, on: last };
  });
}

interface Frame {
  /** Server time as this frame is drawn, were updates to arrive as usual. */
  time: number;
  delay: number;
  most: number;
  shown: number;
  /** Nothing to draw: the last update, and the tick guessed after it, are used up. */
  frozen: boolean;
  /** Whether it would have been with the fixed delay and the timing there used to be. */
  frozenBefore: boolean;
}

/** Plays updates at 60 frames a second, with our own inputs taking `up` to get there. */
function play(updates: { at: number; on: number }[], up = 20): Frame[] {
  const timing = new Playback();
  const frames: Frame[] = [];
  let next = 0;
  let answered = -1;
  let oldOffset = updates[0]!.on - updates[0]!.at;
  const end = updates.at(-1)!.on;
  for (let now = updates[0]!.on; now < end; now += FRAME_MS) {
    while (updates[next]!.on <= now) {
      const { at, on } = updates[next++]!;
      timing.arrive(at, on);
      oldOffset += (on - at - oldOffset) * (on - at < oldOffset ? 0.3 : 0.01);
      // The last thing we sent that got there in time for this tick, sending every four frames.
      const sent = Math.floor((at + CLOCKS - up) / (FRAME_MS * 4)) * FRAME_MS * 4;
      if (sent > answered) timing.answer(answered = sent, at);
    }
    timing.step(now);
    const newest = updates[next - 1]!.at;
    const shown = timing.at(now);
    frames.push({
      time: now - CLOCKS - DOWN_MS, delay: timing.delay(now), most: timing.most, shown,
      frozen: shown > newest + TICK_MS, frozenBefore: now - oldOffset - DELAY_MS > newest + TICK_MS,
    });
  }
  return frames;
}

/** Steady, then jittery from 5 s, a 0.3 s stall at 15 s, and steady again from 16 s. */
function bumpy(seconds = 30) {
  const random = seeded(5);
  return arrivals(seconds, (at) => {
    if (at < 5000 || at >= 16000) return 0;
    if (at >= 15000) return Math.max(0, 15300 - at);
    return random() < 0.3 ? 40 + random() * 140 : random() * 15;
  });
}

const near = (got: number, want: number, slack: number, what: string) => assert.ok(Math.abs(got - want) <= slack, `${what}: ${got}, not ${want}`);

test('on a steady connection everyone is drawn exactly as far in the past as before', () => {
  for (const f of play(arrivals(20, () => 0))) near(f.delay, DELAY_MS, 1e-6, `delay at ${f.time}`);
  // Nor do the few milliseconds the server's own timer wanders by make it any longer.
  const random = seeded(3);
  for (const f of play(arrivals(20, () => random() * 15))) near(f.delay, DELAY_MS, 6, `delay at ${f.time}`);
});

test('the delay grows on a bumpy connection, and comes back once it settles', () => {
  const frames = play(bumpy());
  const between = (from: number, to: number) => frames.filter((f) => f.time >= from && f.time < to).map((f) => f.delay);
  assert.ok(Math.max(...between(0, 5000)) < DELAY_MS + 1);
  assert.ok(Math.min(...between(7000, 15000)) > DELAY_MS + 40, `only ${Math.min(...between(7000, 15000))} while jittery`);
  assert.ok(Math.max(...between(15000, 17000)) > DELAY_MS + 100, `only ${Math.max(...between(15000, 17000))} after the stall`);
  for (const delay of between(28000, 30000)) near(delay, DELAY_MS, 3, 'settled');
});

test('far fewer frames are frozen than with a fixed delay', () => {
  const frames = play(bumpy());
  const before = frames.filter((f) => f.frozenBefore).length;
  const after = frames.filter((f) => f.frozen).length;
  console.log(`Frozen frames of ${frames.length}: ${before} with a fixed delay, ${after} now`);
  assert.ok(before > 50, `a bumpy connection freezes things: ${before}`);
  assert.ok(after < before / 4, `${after} frozen, and it was ${before}`);
});

test('the delay and the round trip stay inside what the server looks back, however long the trip', () => {
  // The way up, with an update's usual 20 ms back.
  for (const up of [5, 30, 80, 130, 180, 300]) {
    for (const f of play(bumpy(), up)) {
      assert.ok(f.delay >= DELAY_MS - 1, `delay ${f.delay} at ${f.time} with ${up} ms up`);
      if (f.time < 5000) continue;
      const room = MAX_REWIND * 1000 - (up + DOWN_MS) - SPARE_MS;
      assert.ok(f.delay <= Math.max(DELAY_MS, room) + 6, `delay ${f.delay} at ${f.time} with ${up} ms up`);
    }
  }
  const longest = (up: number) => Math.max(...play(bumpy(), up).map((f) => f.delay));
  assert.ok(longest(5) > 230, `a short trip leaves plenty of room: ${longest(5)}`);
  assert.ok(longest(130) > DELAY_MS + 15 && longest(130) < longest(30), `a longer one leaves less: ${longest(130)}`);
  near(longest(300), DELAY_MS, 6, 'a very long one leaves none');
});

test('when the round trip gets longer, a delay that is now too long comes back quickly', () => {
  const timing = new Playback();
  let at = 0;
  const run = (seconds: number, late: () => number, trip: number) => {
    for (const end = at + seconds * 1000; at < end; at += TICK_MS) {
      timing.arrive(at, at + late());
      timing.answer(at - trip, at);
      for (let i = 0; i < 3; i++) timing.step(at + 100 + i * TICK_MS / 3);
    }
  };
  let n = 0;
  run(6, () => (n++ % 5 ? 0 : 200), 30);
  assert.ok(timing.delay(at) > 200, `${timing.delay(at)}`);
  run(1.5, () => (n++ % 5 ? 0 : 200), 250);
  assert.ok(timing.delay(at) < 130, `${timing.delay(at)}`);
});

test('time on screen never jumps or goes backward, and only ever runs a little slow or fast', () => {
  for (const up of [5, 130, 300]) {
    const frames = play(bumpy(), up);
    for (let i = 1; i < frames.length; i++) {
      const pace = (frames[i]!.shown - frames[i - 1]!.shown) / FRAME_MS;
      assert.ok(pace >= 1 - GROW / 1000 - 1e-6 && pace <= 1 + SHRINK_FAST / 1000 + 1e-6, `${pace} times the usual speed at ${frames[i]!.time}`);
    }
  }
});

test('after a long stall the screen catches straight up', () => {
  const frames = play(arrivals(20, (at) => (at >= 8000 && at < 11000 ? 11000 - at : 0)));
  for (const f of frames.filter((f) => f.time > 12000)) assert.ok(f.delay < DELAY_MS + 60 && !f.frozen, `${f.delay} at ${f.time}`);
});

test('a stall with no room to grow leaves the delay as it was', () => {
  for (const f of play(arrivals(20, (at) => (at % 8000 >= 7200 ? 8000 - at % 8000 : 0)), 300)) near(f.delay, DELAY_MS, 10, `delay at ${f.time}`);
});

/**
 * A shooter with these trips, whose updates are so bumpy the delay is at its longest, aiming
 * dead on someone running across in front of them. Returns how many of their shots hit.
 */
function shootOut(up: number, delayOf: (timing: Playback, now: number) => number) {
  const match = new Match(['a', 'b'], seeded(1));
  match.useMap('city', 7);
  match.ufoAt = match.chickenAt = Infinity;
  for (const list of ['boxes', 'trees', 'hills', 'pickups', 'loot', 'pads'] as const) match.arena![list].length = 0;
  match.pickupBackAt = [];
  match.vehicles = [];
  match.madeAt = 0;
  while (match.phase !== 'play') match.tick();
  giveGuns(match.players, 'sniper');
  for (const [i, x, z] of [[0, 0, 0], [1, -20, 12]] as const) Object.assign(match.players[i]!, { x, z, y: 0, vy: 0, gliding: false, past: [] });
  match.players[1]!.hp = 1e9;

  const timing = new Playback();
  const random = seeded(9);
  const states: { at: number; x: number; z: number; seen: number }[] = [];
  /** What's on its way, each way, and when it gets there. */
  const down: { on: number; state: (typeof states)[number] }[] = [];
  const sent: { on: number; go: () => void }[] = [];
  const sentTimes = new Map<number, number>();
  /** The longest delay that was also the most it could be at the time. */
  let longest = 0;
  let [shots, hits, n, side, lastDown] = [0, 0, 0, 1, 0];
  for (let now = 0; now < 40_000; now += 2) {
    while (sent[0] && sent[0].on <= now) sent.shift()!.go();
    if (now % TICK_MS === 0) {
      const target = match.players[1]!;
      if (Math.abs(target.x) > 18) side = -Math.sign(target.x);
      match.input('b', [side, 0], [0, 0], false, 0, 0);
      fillGuns(match.players);
      match.madeAt = now;
      match.tick();
      const view = match.view('a');
      if (now > 15_000) {
        shots += view.shots.filter(([by]) => by === 'a').length;
        hits += view.hits.filter(([by, on]) => by === 'a' && on === 'b').length;
      }
      lastDown = Math.max(lastDown, now + DOWN_MS + (random() < 0.3 ? 150 + random() * 150 : 0));
      down.push({ on: lastDown, state: { at: now, x: target.x, z: target.z, seen: view.players[0]!.seen } });
    }
    while (down[0] && down[0].on <= now) {
      const { state } = down.shift()!;
      timing.arrive(state.at, now);
      states.push(state);
      const then = sentTimes.get(state.seen);
      if (then !== undefined) {
        timing.answer(then, state.at);
        sentTimes.delete(state.seen);
      }
    }
    if (now % 16 !== 0 || states.length < 2) continue;
    timing.step(now);
    if (now % 48 !== 0) continue;
    const delay = delayOf(timing, now);
    if (now > 15_000 && delay > timing.most - 5) longest = Math.max(longest, delay);
    const when = now - timing.offset - delay;
    const i = Math.min(Math.max(1, states.findIndex((s) => s.at >= when)), states.length - 1);
    const [a, b] = [states[i - 1]!, states[i]!];
    // While it's frozen there's no telling where they are, so hold fire.
    const fire = when <= b.at && when >= a.at;
    const x = a.x + (b.x - a.x) * Math.min(1, (when - a.at) / (b.at - a.at));
    const yaw = Math.atan2(x, b.z);
    const pitch = Math.atan2(-0.6, Math.hypot(x, b.z));
    const id = ++n;
    sentTimes.set(id, now);
    sent.push({ on: now + up, go: () => match.input('a', [0, 0], [yaw, pitch], fire, id, Math.round(when)) });
  }
  return { shots, hits, longest };
}

test('a shot dead on what the screen shows still hits at the longest delay', () => {
  for (const up of [5, 50, 110]) {
    const { shots, hits, longest } = shootOut(up, (timing, now) => timing.delay(now));
    assert.ok(longest > DELAY_MS + 20, `${up} ms up: the delay gets as long as it's allowed, ${longest}`);
    assert.ok(shots >= 10, `${up} ms up: ${shots} shots`);
    assert.equal(hits, shots, `${up} ms up: every one hits`);
  }
  // Without the limit they'd miss: the server doesn't look back that far.
  const { shots, hits } = shootOut(110, () => 380);
  assert.ok(hits < shots / 2, `${hits} of ${shots} hit with a delay of 380 ms`);
});

/** Where a walker is at each update: standing, off at a walk, sprinting, and walking on, all in a straight line. */
function walkTo(seconds: number): number[] {
  let z = 0;
  return Array.from({ length: seconds * 1000 / TICK_MS }, (_, i) => {
    const t = i * TICK_MS / 1000;
    return z += (t < 3 ? 0 : t < 8 || t > 11 ? WALK_SPEED : SPRINT_SPEED) * TICK_MS / 1000;
  });
}

interface Step { shown: number; z: number; /** How many strides they've taken. */ strides: number; /** How far the foot on the ground has slid along it since it landed, at most. */ slid: number }

/** Draws that walker at 60 frames a second from updates that arrive like this, the way the client does, or a `fixed` delay behind. */
function stroll(updates: { at: number; on: number }[], fixed?: number): Step[] {
  const path = walkTo(updates.length * TICK_MS / 1000);
  const timing = new Playback();
  const history: Update<number>[] = [];
  const gait = newGait();
  const steps: Step[] = [];
  let [next, answered, strides, slidNow, was, before] = [0, -1, 0, 0, NaN, null as { down: readonly boolean[]; ends: number[][] } | null];
  for (let now = updates[0]!.on; now < updates.at(-1)!.on; now += FRAME_MS) {
    while (updates[next]!.on <= now) {
      const { at, on } = updates[next]!;
      timing.arrive(at, on);
      const sent = Math.floor((at + CLOCKS - 20) / (FRAME_MS * 4)) * FRAME_MS * 4;
      if (sent > answered) timing.answer(answered = sent, at);
      history.push({ at, state: path[next++]! });
    }
    timing.step(now);
    const shown = fixed ? now - timing.offset - fixed : timing.at(now);
    const { a, b, t } = around(history, shown);
    const z = a + (b - a) * t;
    const phase = gait.phase;
    stepGait(gait, 0, Number.isNaN(was) ? 0 : z - was, 0, FRAME_MS / 1000);
    was = z;
    strides += (gait.phase - phase + 1.5) % 1 - 0.5;
    const pose = recordedPose({ gait, time: now / 1000 });
    const ends = ([0, 1] as const).map((side) => solesAlong(pose, side).map((end) => end + z));
    for (const side of [0, 1]) {
      if (!pose.down[side]) continue;
      if (!before?.down[side]) slidNow = 0;
      else slidNow += Math.min(...[0, 1].map((e) => Math.abs(ends[side]![e]! - before!.ends[side]![e]!)));
    }
    before = { down: [...pose.down], ends };
    steps.push({ shown, z, strides, slid: slidNow });
  }
  return steps;
}

/** How far ahead the heel and the toe of a shoe are. */
function solesAlong(pose: RecordedPose, side: 0 | 1): number[] {
  const thigh = times(pose.pelvis, pose.hip[side]);
  const knee = plus(plus(pose.at, turned(pose.pelvis, [AT.hip[side][0], 0, 0])), turned(thigh, [0, AT.knee[side][1] - AT.hip[side][1], 0]));
  const shin = times(thigh, aboutX(pose.knee[side]));
  const ankle = plus(knee, turned(shin, [0, AT.ankle[side][1] - AT.knee[side][1], 0]));
  return [HEEL, TOE].map((end) => plus(ankle, turned(times(shin, pose.ankle[side]), [0, -SOLE, end]))[2]);
}

test('a walk on a jittery connection looks like the same walk on a steady one: no backward steps, no jumps, and feet stay put', () => {
  const random = seeded(5);
  const late = arrivals(20, (at) => (at < 5000 ? 0 : random() < 0.3 ? 40 + random() * 140 : random() * 15));
  const steady = stroll(arrivals(20, () => 0));
  /** How many strides the steady one had taken by this moment. */
  const stridesAt = (shown: number) => {
    const i = Math.min(steady.length - 1, Math.max(1, steady.findIndex((s) => s.shown >= shown)));
    const [p, q] = [steady[i - 1]!, steady[i]!];
    return p.strides + (q.strides - p.strides) * (shown - p.shown) / (q.shown - p.shown);
  };
  const worst = (walk: Step[]) => {
    const most = { slid: 0, out: 0, still: 0 };
    walk.forEach((s, i) => {
      const last = walk[i - 1];
      // The delay takes about a second to get long enough.
      if (!last || s.shown < 6000) return;
      const [stride, went] = [s.strides - last.strides, s.z - last.z];
      assert.ok(stride >= 0 && went >= 0, `backward at ${s.shown}`);
      if (stride === 0) most.still++;
      most.slid = Math.max(most.slid, s.slid);
      most.out = Math.max(most.out, Math.abs(s.strides - stridesAt(s.shown)));
      if (walk === jittery) {
        assert.ok(stride <= RUN_CADENCE_TOP * FRAME_MS / 1000 + 1e-9, `${stride} strides in a frame at ${s.shown}`);
        assert.ok(went <= SPRINT_SPEED * (1 + SHRINK_FAST / 1000) * FRAME_MS / 1000 + 1e-9, `jumped ${went} at ${s.shown}`);
      }
    });
    return most;
  };
  const jittery = stroll(late);
  const [fixed, usual, now] = [worst(stroll(late, DELAY_MS)), worst(steady), worst(jittery)];
  assert.equal(now.still, 0, 'their legs never stop');
  // A foot on the ground slides no more than speeding up and slowing down makes it anyway.
  assert.ok(now.slid < usual.slid + 0.02, `a foot slid ${now.slid}, and ${usual.slid} when steady`);
  assert.ok(now.out < 0.2, `${now.out} strides out`);
  // All of it went wrong with the fixed delay there used to be.
  assert.ok(fixed.still > 20 && fixed.slid > 0.3 && fixed.out > 1, JSON.stringify(fixed));
});
