import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from 'three';
import {
  AIR_OFF, airPose, blowsIn, DROP_HARD, extraOf, FALL_SECONDS, FLINCH_MOST, hardness, isSat, LAND_HARD, loseFooting, lyingPose, newActing, OUT_SECONDS, stepActing, takeBlow, UP_SECONDS,
} from '../src/acting.ts';
import type { Acting, Blow, Seen } from '../src/acting.ts';
import { MOVES } from '../src/clips.ts';
import { GHOST_DELAY } from '../src/ghost.ts';
import { newGait, stepGait } from '../src/gait.ts';
import { createPerson } from '../src/people.ts';
import { GRAVITY, HEIGHT, JUMP, LAUNCH, WALK_SPEED } from '../src/physics.ts';
import { lowestOf, MOVE_CHANNELS, NO_EXTRA, poseOf, sampleMove, unpacked } from '../src/recorded.ts';
import type { MoveName } from '../src/recorded.ts';
import { turned } from '../src/turns.ts';

const DT = 1 / 60;
const seen = (over: number, more: Partial<Seen> = {}): Seen => ({ y: over, over, speed: 0, busy: false, down: false, help: 0, ...more });
const stand = (a: Acting, seconds: number, more: Partial<Seen> = {}) => { for (let t = 0; t < seconds; t += DT) stepActing(a, seen(0, more), DT); };

/** Falls (or jumps, at `vy`) from `from` up, and stops on the frame they land. */
function drop(a: Acting, from: number, vy = 0, more: Partial<Seen> = {}, each?: () => void): void {
  let y = from;
  for (let i = 0; i < 2000; i++) {
    vy -= GRAVITY * DT;
    y = Math.max(0, y + vy * DT);
    stepActing(a, seen(y, more), DT);
    each?.();
    if (y === 0) break;
  }
  if (a.air) stepActing(a, seen(0, more), DT);
}
const blow = (more: Partial<Blow> = {}): Blow => ({ on: 'a', damage: 30, from: [0, 5], thrown: false, ...more });
const upright = (a: Acting) => a.lying === 'no' && !a.air && a.landing >= 1;

test('the moves are whole: every number in reach, joints bending the right way, and nothing on the ground sinking into it or floating', () => {
  for (const name of Object.keys(MOVES) as MoveName[]) {
    const numbers = unpacked(MOVES[name]);
    assert.equal(numbers.length, MOVES[name].frames * MOVE_CHANNELS);
    assert.ok(numbers.every((v) => Number.isFinite(v) && Math.abs(v) < 4), name);
    for (let i = 0; i <= 200; i++) {
      const frame = new Float64Array(MOVE_CHANNELS);
      sampleMove(name, i / 200, 1, frame);
      const pose = poseOf(frame);
      for (const bend of [...pose.knee, ...pose.arms!.elbow]) assert.ok(bend >= 0 && bend < 2.9, `${name} ${bend}`);
      const low = lowestOf(pose);
      // In the air the game says how high they are, and a mallet's swing is only added to how they stand.
      if (name !== 'hop' && name !== 'leap' && name !== 'chop') assert.ok(Math.abs(low) < 0.03, `${name} ${low} at ${i}`);
    }
  }
});

test('a jump, on the spot or running: up, over and down, then landed', () => {
  for (const speed of [0, WALK_SPEED]) {
    const a = newActing();
    stand(a, 0.2, { speed });
    let frames = 0;
    drop(a, 0, JUMP, { speed }, () => { if (a.air) frames++; });
    assert.ok(frames * DT > (2 * JUMP) / GRAVITY - 0.1, 'in the air for nearly all of it');
    assert.equal(a.leap, speed ? 1 : 0);
    assert.ok(!a.air && a.landing < 1 && a.hard === 0, 'an ordinary jump lands softly');
    stand(a, 1, { speed });
    assert.ok(upright(a));
    assert.deepEqual(extraOf(a, 0), NO_EXTRA);
  }
});

test('stairs, kerbs and bumps are no jump', () => {
  const a = newActing();
  stand(a, 0.2);
  for (const step of [0.2, 0.35, 0.5]) {
    for (let t = 0; t < 0.3; t += DT) stepActing(a, seen(0, { y: step, speed: WALK_SPEED }), DT);
    drop(a, step, 0, { speed: WALK_SPEED }, () => assert.ok(!a.air));
    assert.ok(upright(a));
  }
  // Walking up a steep hill or a roof is no jump either: the ground comes up with them.
  for (let y = 0; y < 5; y += WALK_SPEED * 0.7 * DT) {
    stepActing(a, seen(0, { y, speed: WALK_SPEED }), DT);
    assert.ok(!a.air);
  }
  assert.ok(AIR_OFF > 0.5);
});

test('the further they fall, the harder they land', () => {
  const sink = (from: number) => {
    const a = newActing();
    stepActing(a, seen(from), DT);
    drop(a, from);
    let [most, lasts] = [0, 0];
    for (; a.landing < 1 && lasts < 3; lasts += DT) {
      most = Math.max(most, extraOf(a, 0).sink);
      stepActing(a, seen(0), DT);
    }
    assert.ok(upright(a));
    assert.deepEqual(extraOf(a, 0), NO_EXTRA, `back to normal after ${from}`);
    return { most, lasts };
  };
  const drops = [0.7, 1.6, 4, 7, DROP_HARD, 40].map(sink);
  for (let i = 1; i < drops.length; i++) assert.ok(drops[i]!.most >= drops[i - 1]!.most - 1e-3 && drops[i]!.lasts >= drops[i - 1]!.lasts - DT * 1.5, JSON.stringify(drops));
  assert.ok(drops[1]!.most > 0.03 && drops[1]!.most < 0.25, `a jump sinks ${drops[1]!.most}`);
  assert.ok(drops[4]!.most > 0.3 && drops[4]!.most < 0.6, `the hardest sinks ${drops[4]!.most}`);
  assert.ok(drops[5]!.lasts < LAND_HARD + 0.05);
  assert.equal(hardness(1.6), 0);
  assert.equal(hardness(DROP_HARD), 1);
});

test('a hit knocks them away from where it came from, whichever way they face, and it settles', () => {
  for (const yaw of [0, 1, -2.5]) for (const from of [0, 1.2, 3, -1.5]) {
    const a = newActing();
    stand(a, 0.1);
    takeBlow(a, blow({ from: [10 + Math.sin(from) * 5, 20 + Math.cos(from) * 5] }), 10, 20, yaw);
    let most: [number, number] = [0, 0];
    for (let t = 0; t < 0.3; t += DT) {
      stepActing(a, seen(0), DT);
      if (Math.hypot(...a.knock) > Math.hypot(...most)) most = [...a.knock];
    }
    const far = Math.hypot(...most);
    assert.ok(far > 0.1 && far <= FLINCH_MOST + 1e-9, `${far}`);
    // Their own left and ahead, back into the world: straight away from it.
    const [x, z] = [most[0] * Math.cos(yaw) + most[1] * Math.sin(yaw), -most[0] * Math.sin(yaw) + most[1] * Math.cos(yaw)];
    assert.ok((x * Math.sin(from) + z * Math.cos(from)) / far < -0.99);
    stand(a, 1.5);
    assert.deepEqual(extraOf(a, 0), NO_EXTRA);
  }
  // Under a stream of hits they never fold further than that.
  const a = newActing();
  for (let i = 0; i < 200; i++) {
    if (i % 3 === 0) takeBlow(a, blow({ damage: 100 }), 0, 0, 0);
    stepActing(a, seen(0), DT);
    assert.ok(Math.hypot(...a.knock) <= FLINCH_MOST + 1e-9);
  }
});

test('thrown by a blast, they go flying if they leave the ground, and only flinch if they don’t', () => {
  const a = newActing();
  stand(a, 0.1);
  takeBlow(a, blow({ thrown: true }), 0, 0, 0);
  drop(a, 0, 7, {}, () => { if (a.air) assert.equal(a.thrown, 1); });
  assert.ok(a.thrown === 0 && a.hard > 0.3, 'landing with a thump');
  stand(a, 1);
  assert.ok(upright(a));
  takeBlow(a, blow({ thrown: true }), 0, 0, 0);
  stand(a, 1);
  drop(a, 0, JUMP, {}, () => assert.equal(a.thrown, 0));
});

test('drawn further in the past, they still go flying when they get to it, and never stand on what a rocket has destroyed', () => {
  // The news of it comes this much sooner than usual before they're drawn leaving the ground, at the longest delay there is.
  const wait = 0.22;
  for (const [waited, thrown] of [[wait, 1], [0, 0]] as const) {
    const a = newActing();
    stand(a, 0.1);
    takeBlow(a, blow({ thrown: true }), 0, 0, 0, waited);
    stand(a, 0.15 + wait);
    drop(a, 0, 7, {}, () => { if (a.air) assert.equal(a.thrown, thrown); });
  }
  // What they stood on is gone, but they're not drawn starting to drop for a moment: in the air all the while, then landed.
  for (const high of [0.45, 1.5]) {
    const a = newActing();
    stand(a, 0.1, { y: high });
    loseFooting(a);
    for (let t = 0; t < 0.3; t += DT) {
      stepActing(a, seen(high), DT);
      assert.ok(a.air, `${high} up at ${t}`);
    }
    drop(a, high, 0, {});
    assert.ok(!a.air);
    stand(a, 1);
    assert.ok(upright(a));
  }
});

test('knocked down: they fall over, sit up and wait, are helped, and get back to a normal stance', () => {
  const a = newActing();
  stand(a, 0.1);
  stand(a, FALL_SECONDS * 0.9, { down: true });
  assert.ok(a.lying === 'fallen' && !isSat(a));
  assert.ok(lyingPose(a, [0, 0], 0).at[1] < 0.5, 'on the ground');
  stand(a, 1.5, { down: true });
  assert.ok(isSat(a));
  const waiting = a.up;
  stand(a, 1, { down: true, help: 1 });
  assert.ok(a.up > waiting, 'being helped');
  stand(a, 0.1);
  assert.equal(a.lying, 'rising');
  stand(a, UP_SECONDS);
  assert.ok(upright(a));
  // Someone who runs off straight away doesn't slide along sitting down.
  stand(a, 3, { down: true });
  stand(a, 0.05, { speed: WALK_SPEED });
  assert.equal(a.lying, 'no');
  // Out for good, they're gone before they're back as a ghost.
  assert.ok(FALL_SECONDS < OUT_SECONDS && OUT_SECONDS < GHOST_DELAY);
});

test('lying on any ground, nothing sinks into it or hangs over it', () => {
  for (const slope of [[0, 0], [0.5, 0], [-0.7, 0.3], [0, 0.7], [0, -0.7]] as const) {
    const a = newActing();
    for (let t = 0; t < 4; t += DT) {
      stepActing(a, seen(0, { down: t < 3 }), DT);
      if (a.lying === 'no') break;
      const low = lowestOf(lyingPose(a, slope, t), slope);
      assert.ok(Math.abs(low) < 0.1, `${low} on ${slope} at ${t}`);
    }
  }
});

test('in the air, however they got there, their body stays where shots can hit it', () => {
  const ways: Blow[] = [[0, 5], [0, -5], [5, 0], [-5, 0], [3, 3]].map((from) => blow({ from: from as [number, number], thrown: true }));
  for (const hit of [null, ...ways]) for (const vy of [JUMP, LAUNCH]) for (const speed of [0, WALK_SPEED]) {
    const a = newActing();
    stand(a, 0.1, { speed });
    if (hit) takeBlow(a, hit, 0, 0, 0);
    drop(a, 0, vy, { speed }, () => {
      if (!a.air) return;
      const pose = airPose(a, 0.4, 0);
      // The middle of the hips and the top of the chest, inside what the server hits: 0.75 round, and as tall as they are.
      for (const at of [pose.at, pose.shoulders]) {
        assert.ok(Math.hypot(at[0], at[2]) < 0.6 && at[1] > 0 && at[1] < HEIGHT, `${at}`);
      }
      assert.ok(turned(pose.chest, [0, 1, 0])[1] > 0.45, `the right way up: ${turned(pose.chest, [0, 1, 0])} ${JSON.stringify(a)}`);
      assert.ok(lowestOf(pose) > -0.12, `${lowestOf(pose)} under their feet`);
    });
  }
});

test('something else having them (a parachute, a seat) puts a stop to all of it', () => {
  const a = newActing();
  stand(a, 0.1);
  for (let i = 0; i < 2; i++) stepActing(a, seen(3), DT);
  assert.ok(a.air);
  stepActing(a, seen(3, { busy: true }), DT);
  assert.ok(upright(a));
  // Nor does being put somewhere else look like a fall.
  stepActing(a, seen(0), DT);
  stepActing(a, seen(0, { y: 40 }), DT);
  stepActing(a, seen(0, { y: 0 }), DT);
  assert.ok(upright(a));
});

test('who was hit from where', () => {
  const nothing = { bonks: [], booms: [], rams: [], swipes: [], gusts: [], slams: [], confetti: [], cracks: [], aliens: [], animals: [], bumps: [], squatch: null, pigeon: null };
  const players = [{ id: 'a', x: 0, z: 0 }, { id: 'b', x: 10, z: 0 }] as unknown as Parameters<typeof blowsIn>[0]['players'];
  const blows = (more: object) => blowsIn({ ...nothing, players, hits: [], ...more });
  assert.deepEqual(blows({ hits: [['b', 'a', 8], ['b', 'a', 8]] }), [{ on: 'a', damage: 16, from: [10, 0], thrown: false }]);
  // A rocket throws them from where it went off, not from who fired it, themselves included.
  assert.deepEqual(blows({ hits: [['b', 'a', 50]], booms: [[1, 0, 2, 'b'], [2, 0, 9, 'a']] }), [{ on: 'a', damage: 50, from: [1, 2], thrown: true }]);
  assert.deepEqual(blows({ hits: [['a', 'a', 50]], booms: [[1, 0, 2, 'a']] })[0]!.from, [1, 2]);
  assert.deepEqual(blows({ hits: [['b', 'a', 25]], bonks: [['b', 'a', 0, 1, 0]] }), [{ on: 'a', damage: 25, from: [10, 0], thrown: true }]);
  assert.deepEqual(blows({ swipes: ['a'], squatch: [0, 0, -3, 0, 1] }), [{ on: 'a', damage: 0, from: [0, -3], thrown: true }]);
  // The zone, and things that aren't people.
  assert.deepEqual(blows({ hits: [['zone', 'a', 2], ['a', 'alien:3', 20]] }), []);
});

test('on the body: a whole tour of moves without a joint jumping, ending just as someone who never did any', (t) => {
  let now = 5000;
  t.mock.method(performance, 'now', () => now);
  const [p, still] = [createPerson('#ff0000', 0, 'simple'), createPerson('#ff0000', 0, 'simple')];
  const names = ['pelvis', 'chest', 'head', 'knee0', 'knee1', 'ankle0', 'ankle1', 'elbow0', 'elbow1', 'wrist0', 'wrist1'];
  const places = (body: typeof p) => {
    body.group.updateMatrixWorld(true);
    return names.map((n) => body.group.getObjectByName(n)!.getWorldPosition(new THREE.Vector3()));
  };
  const a = newActing();
  const gait = newGait();
  let [y, vy, was] = [0, 0, null as THREE.Vector3[] | null];
  const go = (seconds: number, { speed = 0, down = false, what = '' } = {}) => {
    for (let s = 0; s < seconds; s += DT) {
      now += DT * 1000;
      if (y > 0 || vy > 0) {
        vy -= GRAVITY * DT;
        y = Math.max(0, y + vy * DT);
        if (y === 0) vy = 0;
      }
      stepGait(gait, 0, speed * DT, 0, DT);
      stepActing(a, { y, over: y, speed: gait.speed, busy: false, down, help: 0 }, DT);
      p.pose({ gait, acting: a, pitch: 0, weapon: 'smg', airborne: false, hurt: 0 });
      const at = places(p);
      at.forEach((v, i) => { if (was) assert.ok(v.distanceTo(was[i]!) < 0.4, `${names[i]} went ${v.distanceTo(was[i]!)} in a frame, ${what}`); });
      was = at;
    }
  };
  go(1);
  vy = JUMP;
  go(1.2, { what: 'hopping' });
  go(1, { speed: 9 });
  vy = JUMP;
  go(1.2, { speed: 9, what: 'leaping' });
  y = 0.01; vy = 18;
  go(3, { what: 'coming down hard' });
  takeBlow(a, blow(), 0, 0, 0);
  go(0.6, { what: 'flinching' });
  takeBlow(a, blow({ thrown: true }), 0, 0, 0);
  vy = 7;
  go(1.4, { what: 'thrown' });
  go(3, { down: true, what: 'going down' });
  go(3, { what: 'getting up' });
  // Stood the way they do after as many runs.
  still.pose({ gait: { ...newGait(), runs: gait.runs, rested: 9 }, pitch: 0, weapon: 'smg', airborne: false, hurt: 0 });
  places(still).forEach((v, i) => assert.ok(v.distanceTo(was![i]!) < 0.02, `${names[i]} is ${v.distanceTo(was![i]!)} from a normal stance`));
});

test('sliding, on the flat and on hills, getting down and getting up again never goes into the ground', (t) => {
  let now = 5000;
  t.mock.method(performance, 'now', () => now);
  for (const slope of [[0, 0], [0, 0.5], [0, -0.5], [0.4, 0]] as const) {
    const p = createPerson('#ff0000', 0, 'simple');
    const gait = newGait();
    let slide = 0;
    for (let i = 0; i < 120; i++) {
      now += DT * 1000;
      stepGait(gait, 0, 13.5 * DT, 0, DT);
      slide += ((i < 60 ? 1 : 0) - slide) * (1 - Math.exp(-14 * DT));
      p.pose({ gait, pitch: 0, weapon: 'smg', airborne: false, hurt: 0, sprint: 1, slide, slope, acting: newActing() });
      p.group.updateMatrixWorld(true);
      if (i < 5) continue;
      for (const side of [0, 1]) {
        const ankle = p.group.getObjectByName(`ankle${side}`)!;
        for (const end of [-0.085, 0.15]) {
          const at = ankle.localToWorld(new THREE.Vector3(0, -0.06, end));
          const over = at.y - at.x * slope[0] - at.z * slope[1];
          assert.ok(over > -0.05, `${over} on ${slope} at ${i}`);
        }
      }
    }
  }
});
