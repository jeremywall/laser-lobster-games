import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from 'three';
import { CLIPS, LOOPS, MOVES } from '../src/clips.ts';
import { cheerMoves, danceMoves } from '../src/dances.ts';
import { downAt, habitsOf, newGait, OWN_STRIDE, RUN_CADENCE_TOP, runStride, stepGait } from '../src/gait.ts';
import type { Gait } from '../src/gait.ts';
import { createPerson } from '../src/people.ts';
import { WALK_SPEED } from '../src/physics.ts';
import { CHANNELS, clipAt, CONTACT, HEEL, JOG_AT, LEG, loopPose, LOOP_CHANNELS, lowestOf, mixPoses, recordedPose, sample, SOLE, SPRINT_AT, STANDS, TOE, unpacked } from '../src/recorded.ts';
import type { Clip, ClipName, LoopName, RecordedPose } from '../src/recorded.ts';
import { AT } from '../src/skeleton.ts';
import { SPRINT_SPEED } from '../src/sprint.ts';
import { aboutX, long, minus, plus, times, toLine, turned, undo } from '../src/turns.ts';
import type { Quat, Vec3 } from '../src/turns.ts';

const DT = 1 / 60;
const NAMES = Object.keys(CLIPS) as ClipName[];

/** Where a leg's knee and ankle are, and how its shoe is turned, going down the bones as the game does. */
function legOf(pose: RecordedPose, side: 0 | 1): { hip: Vec3; knee: Vec3; ankle: Vec3; shoe: Quat } {
  const hip = plus(pose.at, turned(pose.pelvis, [AT.hip[side][0], 0, 0]));
  const thigh = times(pose.pelvis, pose.hip[side]);
  const knee = plus(hip, turned(thigh, [0, AT.knee[side][1] - AT.hip[side][1], 0]));
  const shin = times(thigh, aboutX(pose.knee[side]));
  const ankle = plus(knee, turned(shin, [0, AT.ankle[side][1] - AT.knee[side][1], 0]));
  return { hip, knee, ankle, shoe: times(shin, pose.ankle[side]) };
}
/** Where the heel and the toe of the sole are. */
const soleOf = (pose: RecordedPose, side: 0 | 1): [Vec3, Vec3] => {
  const { ankle, shoe } = legOf(pose, side);
  return [plus(ankle, turned(shoe, [0, -SOLE, HEEL])), plus(ankle, turned(shoe, [0, -SOLE, TOE]))];
};

/** Every way someone can go, as they face +z. */
const HEADINGS = Array.from({ length: 16 }, (_, i) => (i * Math.PI) / 8);

/** Runs along on ground rising `slope` for each unit ahead, from standing, and gives each frame's pose and how far they've gone. */
function run(speed: number, seconds: number, slope: number, each: (pose: RecordedPose, z: number, g: Gait) => void, heading = 0): void {
  const g = newGait();
  let gone = 0;
  for (let t = 0; t < seconds; t += DT) {
    gone += speed * DT;
    stepGait(g, Math.sin(heading) * speed * DT, Math.cos(heading) * speed * DT, 0, DT);
    each(recordedPose({ gait: g, time: t, slope: [0, slope] }), gone, g);
  }
}

test('the clips are small, and made for the speeds people really go', () => {
  // All of them together, as downloaded: the most #525 allows is 500 KB, and there's no need to get near it.
  const all: Record<string, Clip> = { ...CLIPS, ...MOVES, ...LOOPS };
  assert.ok(Object.values(all).reduce((sum, clip) => sum + clip.data.length, 0) < 160_000);
  for (const name of NAMES) {
    const numbers = unpacked(CLIPS[name]);
    assert.equal(numbers.length, CLIPS[name].frames * CHANNELS);
    assert.ok(numbers.every((v) => Number.isFinite(v) && Math.abs(v) < 4));
  }
  assert.equal(JOG_AT, WALK_SPEED);
  assert.equal(SPRINT_AT, SPRINT_SPEED);
});

test('loops join up without a jump', () => {
  for (const name of NAMES) {
    const { frames } = CLIPS[name];
    const numbers = unpacked(CLIPS[name]);
    const jump = (i: number, n: number) => Math.abs(numbers[((i + 1) % frames) * CHANNELS + n]! - numbers[i * CHANNELS + n]!);
    for (let n = 0; n < CHANNELS; n++) {
      let most = 0;
      for (let i = 0; i < frames - 1; i++) most = Math.max(most, jump(i, n));
      assert.ok(jump(frames - 1, n) <= most * 1.1 + 0.01, `${name} ${n}: ${jump(frames - 1, n)} against ${most}`);
    }
    // And as played, between its frames.
    const [a, b] = [new Float64Array(CHANNELS), new Float64Array(CHANNELS)];
    sample(name, 0.9999, 1, a);
    sample(name, 1.0001, 1, b);
    a.forEach((v, n) => assert.ok(Math.abs(v - b[n]!) < 0.01, `${name} ${n}`));
  }
});

test('the clip is timed to when feet are really on the ground', () => {
  for (const down of [0.2, 0.25, 0.4]) {
    assert.ok(Math.abs(clipAt(0, down)) < 1e-9 && Math.abs(clipAt(down, down) - CONTACT) < 1e-9 && Math.abs(clipAt(0.5 + down, down) - 0.5 - CONTACT) < 1e-9);
    for (let p = 0.005; p < 1; p += 0.005) assert.ok(clipAt(p, down) > clipAt(p - 0.005, down));
  }
});

test('a foot on the ground hardly moves over it, whichever way they go, on the flat, uphill and downhill', () => {
  for (const [speed, heading] of [[SPRINT_SPEED, 0], ...[WALK_SPEED / 2, WALK_SPEED].flatMap((v) => HEADINGS.map((h) => [v, h] as const))] as const) for (const slope of [0, 0.25, -0.25, 0.6, -0.6]) {
    let was: { ends: [Vec3, Vec3][]; down: readonly boolean[] } | null = null;
    const slid = [0, 0];
    let steps = 0;
    const what = `at ${speed} toward ${heading.toFixed(2)} on ${slope}`;
    run(speed, 2.5, slope, (pose, gone, g) => {
      // Once they're up to speed.
      if (g.speed < speed * 0.98) return;
      const [x, z] = [Math.sin(heading) * gone, Math.cos(heading) * gone];
      // In the world: along with them, and up or down the hill.
      const ends = ([0, 1] as const).map((side) => soleOf(pose, side).map((p) => plus(p, [x, z * slope, z])) as [Vec3, Vec3]);
      for (const side of [0, 1] as const) {
        const over = ends[side]!.map((p) => p[1] - p[2] * slope);
        const low = Math.min(...over);
        assert.ok(low > -0.035, `${low} under the ground ${what}`);
        if (!pose.down[side]) continue;
        assert.ok(low < 0.03, `${low} over the ground ${what}`);
        if (!was?.down[side]) { steps++; slid[side] = 0; continue; }
        // It rolls from the heel to the toe, so it's whichever end is on the ground that stays put.
        slid[side]! += Math.min(...[0, 1].map((e) => long(minus(ends[side]![e]!, was!.ends[side]![e]!))));
        // In all the time it's down, while they go about one unit.
        assert.ok(slid[side]! < (heading ? 0.07 : 0.03), `slid ${slid[side]} ${what}`);
      }
      was = { ends, down: [...pose.down] };
    }, heading);
    assert.ok(steps >= 7, `${steps} steps ${what}`);
  }
});

test('changing direction is smooth: no joint jumps from one frame to the next, going round and round or straight back the other way', () => {
  const turn = (a: Quat, b: Quat) => long(toLine(times(undo(a), b)));
  const paths: ((t: number) => number)[] = [(t) => t * 2.5, (t) => (Math.floor(t / 0.8) % 2 ? Math.PI / 2 : -Math.PI / 2), (t) => (Math.floor(t / 0.8) % 2 ? Math.PI : 0), (t) => Math.PI / 2 + (Math.floor(t / 0.1) % 2 ? 0.25 : -0.25)];
  for (const [n, path] of paths.entries()) for (const stand of [0, 1, 2, 3]) {
    const own = { stand, swagger: stand - 1.5 > 0 ? 1 : -1 };
    const g = newGait(habitsOf(stand));
    let was: RecordedPose | null = null;
    for (let t = 0; t < 5; t += DT) {
      const heading = path(t);
      stepGait(g, Math.sin(heading) * WALK_SPEED * DT, Math.cos(heading) * WALK_SPEED * DT, 0, DT);
      const pose = recordedPose({ gait: g, time: t, own });
      if (was) {
        assert.ok(turn(was.pelvis, pose.pelvis) < 0.175 && turn(was.chest, pose.chest) < 0.17, `path ${n} standing ${stand} at ${t}: ${turn(was.pelvis, pose.pelvis)} ${turn(was.chest, pose.chest)}`);
        assert.ok(long(minus(was.at, pose.at)) < 0.105, `path ${n} hips ${long(minus(was.at, pose.at))}`);
        for (const side of [0, 1] as const) assert.ok(long(minus(legOf(was, side).ankle, legOf(pose, side).ankle)) < 0.4, `path ${n} foot ${long(minus(legOf(was, side).ankle, legOf(pose, side).ankle))}`);
      }
      was = pose;
    }
  }
});

test('strides look like running: about four to five steps a second, longer the faster they go, with both feet off the ground between', () => {
  for (const speed of [WALK_SPEED, SPRINT_SPEED]) {
    const steps = (2 * speed) / runStride(speed);
    assert.ok(steps > 4 && steps < 5, `${steps}`);
    assert.ok(downAt(speed) < 0.3);
  }
  assert.ok(runStride(SPRINT_SPEED) > runStride(WALK_SPEED) * 1.3);
  // Setting off, or shrunk by a mushroom, their legs don't turn into a blur.
  const g = newGait();
  for (let i = 0; i < 120; i++) {
    const { phase } = g;
    stepGait(g, 0, SPRINT_SPEED * DT, 0, DT, 0.5);
    assert.ok((g.phase - phase + 1) % 1 <= RUN_CADENCE_TOP * DT + 1e-9);
  }
});

test('knees, elbows and ankles never bend the wrong way, at any speed, on any hill, whichever way they go', () => {
  for (const speed of [0, 1, 2.5, WALK_SPEED / 2, WALK_SPEED, 11, SPRINT_SPEED, 25]) for (const slope of [0, 0.7, -0.7]) for (const heading of speed > 11 ? [0] : HEADINGS) {
    run(speed, 2, slope, (pose) => {
      for (const side of [0, 1] as const) {
        const { hip, knee, ankle, shoe } = legOf(pose, side);
        assert.ok(pose.knee[side] >= 0 && pose.knee[side] < 2.75, `knee ${pose.knee[side]} at ${speed} on ${slope}`);
        assert.ok(Math.abs(long(minus(ankle, hip))) <= LEG + 1e-6);
        // The knee points the way the shoe does, never behind.
        const middle = plus(hip, minus(ankle, hip).map((v) => v * 0.55) as Vec3);
        const front = turned(times(times(pose.pelvis, pose.hip[side]), aboutX(pose.knee[side] / 2)), [0, 0, 1]);
        const out = minus(knee, middle);
        assert.ok(out[0] * front[0] + out[1] * front[1] + out[2] * front[2] > -0.03);
        const tip = toLine(pose.ankle[side])[0];
        assert.ok(tip > -1.4 && tip < 1.4, `ankle ${tip} at ${speed} on ${slope}`);
        assert.ok(shoe.every(Number.isFinite));
      }
    }, heading);
  }
  for (const name of NAMES) {
    const numbers = unpacked(CLIPS[name]);
    for (let i = 0; i < CLIPS[name].frames; i++) for (const elbow of [12, 16]) {
      assert.ok(numbers[i * CHANNELS + elbow]! >= 0 && numbers[i * CHANNELS + elbow]! < 2.6, `${name} elbow`);
    }
  }
});

test('starting and stopping is smooth: no joint jumps from one frame to the next', () => {
  const g = newGait();
  let was: RecordedPose | null = null;
  let t = 0;
  const speeds = [...Array(30).fill(0), ...Array(60).fill(WALK_SPEED), ...Array(60).fill(SPRINT_SPEED), ...Array(90).fill(0)] as number[];
  for (const speed of speeds) {
    stepGait(g, 0, speed * DT, 0, DT);
    const pose = recordedPose({ gait: g, time: t += DT });
    if (was) {
      const before: RecordedPose = was;
      const turn = (a: Quat, b: Quat) => long(toLine(times(undo(a), b)));
      assert.ok(turn(before.pelvis, pose.pelvis) < 0.12 && turn(before.chest, pose.chest) < 0.12);
      assert.ok(long(minus(before.at, pose.at)) < 0.05, `hips ${long(minus(before.at, pose.at))}`);
      for (const side of [0, 1] as const) assert.ok(turn(before.hip[side], pose.hip[side]) < 0.65 && Math.abs(before.knee[side] - pose.knee[side]) < 0.9, `at ${speed}`);
    }
    was = pose;
  }
  // Stood still again, with both feet on the ground.
  assert.deepEqual(was!.down, [true, true]);
  for (const side of [0, 1] as const) for (const end of soleOf(was!, side)) assert.ok(Math.abs(end[1]) < 0.01);
});

test('the dances go round and round without a jump, on their spot, with their feet on the ground, and no joint bent the wrong way', () => {
  const turn = (a: Quat, b: Quat) => long(toLine(times(undo(a), b)));
  for (const name of Object.keys(LOOPS) as LoopName[]) {
    const { frames, seconds } = LOOPS[name];
    const numbers = unpacked(LOOPS[name]);
    assert.equal(numbers.length, frames * LOOP_CHANNELS);
    assert.ok(numbers.every((v) => Number.isFinite(v) && Math.abs(v) < 4), name);
    let was = loopPose(name, -0.5 / frames);
    let highest = 0;
    // A bit over once round, in half frames.
    for (let i = 0; i < frames * 2 + 4; i++) {
      const pose = loopPose(name, i / 2 / frames);
      const what = `${name} at ${i / 2}`;
      assert.ok(Math.hypot(pose.at[0], pose.at[2]) < 0.3, `${what} is off their spot`);
      const low = lowestOf({ ...pose, arms: undefined });
      highest = Math.max(highest, low);
      assert.ok(low > -0.03 && low < 0.15, `${what}: ${low} off the ground`);
      for (const side of [0, 1] as const) {
        assert.ok(pose.knee[side] >= 0 && pose.knee[side] < 2.6 && pose.arms!.elbow[side] >= 0 && pose.arms!.elbow[side] < 2.6, what);
        // Where the elbow gets to, not how the arm's twisted, as a straight one has no telling.
        assert.ok(long(minus(pose.arm[side], was.arm[side])) < 0.3, `${what}: arm ${long(minus(pose.arm[side], was.arm[side]))}`);
        assert.ok(turn(was.hip[side], pose.hip[side]) < 0.35 && Math.abs(was.knee[side] - pose.knee[side]) < 0.35, `${what}: leg`);
      }
      assert.ok(long(minus(pose.at, was.at)) < 0.06 && turn(was.pelvis, pose.pelvis) < 0.4 && turn(was.chest, pose.chest) < 0.4 && turn(was.head!, pose.head!) < 0.3, what);
      was = pose;
    }
    // Only the bounce is all hops. The twist and the spin come up off the ground a little.
    if (name === 'bounce') assert.ok(highest > 0.05);
    if (name === 'groove' || name === 'cheer') assert.ok(highest < 0.03, name);
    assert.ok(seconds > 1 && seconds < 5);
  }
});

test('mixing two poses goes from one to the other', () => {
  const [a, b] = [loopPose('twist', 0.1), loopPose('cheer', 0.4)];
  for (const [t, goal] of [[0, a], [1, b]] as const) {
    const mixed = mixPoses(a, b, t);
    assert.ok(long(minus(mixed.at, goal.at)) < 1e-9 && long(toLine(times(undo(mixed.chest), goal.chest))) < 1e-6 && Math.abs(mixed.knee[0] - goal.knee[0]) < 1e-9);
  }
});

test('people differ: how they stand, their stride, their swagger and when they step, but feet still stay put', () => {
  const crowd = Array.from({ length: 8 }, (_, look) => habitsOf(look));
  assert.equal(new Set(crowd.map((h) => h.phase.toFixed(2))).size, 8);
  assert.equal(new Set(crowd.map((h) => h.stride.toFixed(3))).size, 8);
  assert.equal(new Set(crowd.map((h) => STANDS[h.stand % STANDS.length])).size, STANDS.length);
  for (const h of crowd) assert.ok(Math.abs(h.stride) <= OWN_STRIDE && Math.abs(h.swagger) <= 1);
  // The first is just as recorded.
  assert.deepEqual([crowd[0]!.stride, crowd[0]!.swagger, crowd[0]!.phase].map((v) => Math.abs(v)), [0, 0, 0]);
  const gaits = crowd.map((h) => newGait(h));
  const spots: number[] = [];
  for (const [look, g] of gaits.entries()) {
    let was: { ends: [Vec3, Vec3]; down: boolean } | null = null;
    let slid = 0;
    for (let i = 0; i < 180; i++) {
      stepGait(g, 0, WALK_SPEED * DT, 0, DT);
      const pose = recordedPose({ gait: g, time: i * DT, own: crowd[look]! });
      const ends = soleOf(pose, 0).map((p) => plus(p, [0, 0, i * WALK_SPEED * DT])) as [Vec3, Vec3];
      if (i > 90 && pose.down[0] && was?.down) {
        slid += Math.min(...[0, 1].map((e) => long(minus(ends[e]!, was!.ends[e]!))));
        assert.ok(slid < 0.035, `${look} slid ${slid}`);
      } else slid = 0;
      was = { ends, down: pose.down[0] };
    }
    spots.push(g.phase);
  }
  // Setting off together, they're soon spread out through a stride.
  spots.sort((a, b) => a - b);
  assert.ok(spots.at(-1)! - spots[0]! > 0.5);
});

test('after a run they stand another way, and a moment to turn round is no rest', () => {
  const g = newGait(habitsOf(0));
  const go = (speed: number, seconds: number) => { for (let t = 0; t < seconds; t += DT) stepGait(g, 0, speed * DT, 0, DT); };
  go(0, 1);
  assert.equal(g.runs, 0);
  go(WALK_SPEED, 1);
  assert.equal(g.runs, 1);
  go(-WALK_SPEED, 1);
  assert.equal(g.runs, 1);
  go(0, 2);
  assert.equal(g.runs, 1, 'it never changes while they stand');
  go(WALK_SPEED, 1);
  assert.equal(g.runs, 2);
});

/**
 * Where the weapon and the head pointed, and where the barrel ended, before there were any recordings (1.9.0), holding the SMG: speed, pitch, how far
 * into a stride, then the three.
 */
const BEFORE: [number, number, number, Vec3, Vec3, Vec3][] = [
  [0, -0.6, 0.1, [0, -0.478, 0.879], [0, -0.228, 0.974], [0.04, 0.924, 0.779]],
  [0, -0.6, 0.45, [0, -0.478, 0.879], [0, -0.228, 0.974], [0.04, 0.924, 0.779]],
  [0, 0, 0.1, [0, 0.012, 1], [0, 0.01, 1], [0.04, 1.362, 0.9]],
  [0, 0, 0.45, [0, 0.012, 1], [0, 0.01, 1], [0.04, 1.362, 0.9]],
  [0, 0.5, 0.1, [0, 0.423, 0.906], [0, 0.208, 0.978], [0.04, 1.734, 0.826]],
  [0, 0.5, 0.45, [0, 0.423, 0.906], [0, 0.208, 0.978], [0.04, 1.734, 0.826]],
  [4.5, -0.6, 0.1, [-0.025, -0.515, 0.857], [0.003, -0.262, 0.965], [0, 0.882, 0.794]],
  [4.5, -0.6, 0.45, [0.04, -0.521, 0.852], [0.002, -0.262, 0.965], [0.067, 0.872, 0.787]],
  [4.5, 0, 0.1, [-0.031, -0.031, 0.999], [0, -0.025, 1], [-0.006, 1.314, 0.934]],
  [4.5, 0, 0.45, [0.037, -0.039, 0.999], [0, -0.025, 1], [0.064, 1.302, 0.931]],
  [4.5, 0.5, 0.1, [-0.037, 0.384, 0.923], [-0.003, 0.174, 0.985], [-0.011, 1.69, 0.876]],
  [4.5, 0.5, 0.45, [0.034, 0.376, 0.926], [-0.001, 0.174, 0.985], [0.061, 1.677, 0.876]],
  [9, -0.6, 0.1, [-0.049, -0.541, 0.84], [0.006, -0.286, 0.958], [-0.04, 0.841, 0.814]],
  [9, -0.6, 0.45, [0.08, -0.552, 0.83], [0.003, -0.286, 0.958], [0.093, 0.822, 0.8]],
  [9, 0, 0.1, [-0.062, -0.062, 0.996], [0, -0.05, 0.999], [-0.051, 1.269, 0.967]],
  [9, 0, 0.45, [0.074, -0.077, 0.994], [0, -0.05, 0.999], [0.087, 1.244, 0.959]],
  [9, 0.5, 0.1, [-0.073, 0.354, 0.933], [-0.005, 0.149, 0.989], [-0.061, 1.646, 0.919]],
  [9, 0.5, 0.45, [0.068, 0.34, 0.938], [-0.003, 0.149, 0.989], [0.082, 1.619, 0.919]],
  [13.5, -0.6, 0.1, [-0.068, -0.806, 0.588], [0.009, -0.457, 0.889], [-0.072, 0.554, 0.839]],
  [13.5, -0.6, 0.45, [0.122, -0.764, 0.634], [0.005, -0.457, 0.889], [0.117, 0.569, 0.865]],
  [13.5, 0, 0.1, [-0.086, -0.416, 0.905], [0, -0.233, 0.973], [-0.088, 0.9, 1.132]],
  [13.5, 0, 0.45, [0.112, -0.357, 0.927], [0, -0.233, 0.973], [0.108, 0.925, 1.141]],
  [13.5, 0.5, 0.1, [-0.102, -0.006, 0.995], [-0.008, -0.035, 0.999], [-0.103, 1.269, 1.221]],
  [13.5, 0.5, 0.45, [0.104, 0.057, 0.993], [-0.004, -0.035, 0.999], [0.101, 1.293, 1.213]],
];

test('aiming is as it was: the weapon and the head point the same way, and the barrel ends about where it did', (t) => {
  t.mock.method(performance, 'now', () => 5000);
  const q = new THREE.Quaternion();
  const way = (o: THREE.Object3D) => new THREE.Vector3(0, 0, 1).applyQuaternion(o.getWorldQuaternion(q));
  for (const [speed, pitch, phase, weapon, head, muzzle] of BEFORE) {
    const p = createPerson('#ff0000', 0, 'lighter');
    p.pose({ gait: { ...newGait(), phase, speed, vz: speed, was: speed }, pitch, weapon: 'smg', airborne: false, hurt: 0, sprint: speed > WALK_SPEED ? 1 : 0 });
    p.group.updateMatrixWorld(true);
    const held = p.group.children.find((c) => c.type === 'Group')!;
    assert.ok(way(held).distanceTo(new THREE.Vector3(...weapon)) < 0.003, `weapon at ${speed}, ${pitch}`);
    assert.ok(way(p.group.getObjectByName('head')!).distanceTo(new THREE.Vector3(...head)) < 0.003, `head at ${speed}, ${pitch}`);
    assert.ok(p.muzzle(new THREE.Vector3()).distanceTo(new THREE.Vector3(...muzzle)) < 0.32, `barrel at ${speed}, ${pitch}`);
    // The hands are on it: the wrist is where the arm reaches.
    assert.ok(p.group.getObjectByName('wrist0')!.getWorldPosition(new THREE.Vector3()).distanceTo(p.muzzle(new THREE.Vector3())) < 0.75);
  }
});

test('jumping, sitting and dancing blend in and out of the recordings instead of snapping', (t) => {
  let now = 5000;
  t.mock.method(performance, 'now', () => now);
  const gait = { ...newGait(), phase: 0.3, speed: 9, vz: 9, was: 9 };
  const base = { gait, pitch: 0, weapon: 'smg' as const, airborne: false, hurt: 0 };
  const others = { jumping: { airborne: true }, sitting: { sit: true }, dancing: { emote: danceMoves(2, 0.6) }, twisting: { emote: danceMoves(4, 0.6) }, spinning: { emote: danceMoves(3, 0.6) }, cheering: { emote: cheerMoves(0.1) } };
  for (const [name, other] of Object.entries(others)) {
    const p = createPerson('#ff0000', 0, 'simple');
    const alone = createPerson('#ff0000', 0, 'simple');
    const places = (body: typeof p) => {
      body.group.updateMatrixWorld(true);
      return ['pelvis', 'knee0', 'knee1', 'ankle0', 'ankle1'].map((n) => body.group.getObjectByName(n)!.getWorldPosition(new THREE.Vector3()));
    };
    const apart = (a: THREE.Vector3[], b: THREE.Vector3[]) => Math.max(...a.map((v, i) => v.distanceTo(b[i]!)));
    for (const [from, to] of [[{}, other], [other, {}]]) {
      p.pose({ ...base, ...from });
      now += 1000;
      p.pose({ ...base, ...from });
      const start = places(p);
      now += 16;
      p.pose({ ...base, ...to });
      const first = places(p);
      alone.pose({ ...base, ...to });
      const goal = places(alone);
      assert.ok(apart(start, first) < apart(start, goal) * 0.3, `${name}: ${apart(start, first)} of ${apart(start, goal)} in a frame`);
      for (let i = 0; i < 20; i++) {
        now += 16;
        p.pose({ ...base, ...to });
      }
      assert.ok(apart(places(p), goal) < 0.01, `${name} is there in a third of a second`);
      now += 1000;
    }
  }
});
