import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseBvh, place } from '../mocap/bvh.ts';
import { climbing } from '../mocap/convert.ts';
import { addressOf, LOOP_RECIPES, MOVE_RECIPES, RECIPES } from '../mocap/recipes.ts';
import { CLIPS, LOOPS, MOVES } from '../src/clips.ts';
import type { Clip } from '../src/recorded.ts';

// The converter, on a made-up two-joint skeleton: the real recordings aren't in the repo.
const TINY = `HIERARCHY
ROOT Hips
{
  OFFSET 0 0 0
  CHANNELS 6 Xposition Yposition Zposition Zrotation Yrotation Xrotation
  JOINT Arm
  {
    OFFSET 0 2 0
    CHANNELS 3 Zrotation Yrotation Xrotation
    End Site
    {
      OFFSET 0 1 0
    }
  }
}
MOTION
Frames: 2
Frame Time: .0083333
0 5 0 0 0 0 0 0 0
1 5 3 0 90 90 0 0 0
`;

test('a recording is read, and its joints placed', () => {
  const recording = parseBvh(TINY);
  assert.deepEqual(recording.joints.map((j) => [j.name, j.parent, j.offset, j.from]), [['Hips', -1, [0, 0, 0], 0], ['Arm', 0, [0, 2, 0], 6]]);
  assert.equal(recording.frames.length, 2);
  assert.deepEqual(place(recording, 0).at, [[0, 5, 0], [0, 7, 0]]);
  // Tipped forward a quarter turn, then turned a quarter to the left: up now points along +x.
  const [hips, arm] = place(recording, 1).at;
  assert.deepEqual(hips, [1, 5, 3]);
  [3, 5, 3].forEach((v, i) => assert.ok(Math.abs(arm![i]! - v) < 1e-9, `${arm}`));
  assert.throws(() => parseBvh(TINY.replace('1 5 3', '1 5')));
});

test('a stride is timed by a curve through when each foot lands and leaves that never goes back', () => {
  const [xs, ys] = [[0, 0.25, 0.5, 0.75, 1], [0, 28, 45, 71, 88]];
  const at = climbing(xs, ys);
  xs.forEach((x, i) => assert.ok(Math.abs(at(x) - ys[i]!) < 1e-9));
  for (let x = 0.01; x <= 1; x += 0.01) assert.ok(at(x) > at(x - 0.01));
});

test('every clip has a recipe that says which recording and frames it came from', () => {
  assert.deepEqual(Object.keys(CLIPS), Object.keys(RECIPES));
  assert.deepEqual(Object.keys(MOVES), Object.keys(MOVE_RECIPES));
  assert.deepEqual(Object.keys(LOOPS), Object.keys(LOOP_RECIPES));
  const clips: Record<string, Clip> = { ...CLIPS, ...MOVES, ...LOOPS };
  for (const [name, r] of Object.entries({ ...RECIPES, ...MOVE_RECIPES, ...LOOP_RECIPES })) {
    // Frame 0 is the T-pose.
    assert.ok(r.from > 0 && r.to > r.from, name);
    assert.ok(Math.abs(clips[name]!.seconds - (r.to - r.from) / 120) < 1e-3, name);
    // A dance melts into the frames before it started, so there have to be some.
    if ('melt' in r) assert.ok(r.from > r.melt && r.melt < (r.to - r.from) / 2, name);
    assert.match(addressOf(r.recording), /^https:\/\/raw\.githubusercontent\.com\/una-dinosauria\/cmu-mocap\/master\/data\/\d{3}\/\d+_\d+\.bvh$/);
  }
});
