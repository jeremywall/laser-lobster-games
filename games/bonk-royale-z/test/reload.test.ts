import assert from 'node:assert/strict';
import { test } from 'node:test';
import { AMMO } from '../src/ammo.ts';
import { ammoChange } from '../src/cues.ts';
import { posed, reachArm, reloadPose, RELOAD_SOUNDS } from '../src/reload.ts';
import type { ReloadPose } from '../src/reload.ts';
import { WEAPONS } from '../src/shared.ts';
import type { WeaponId } from '../src/shared.ts';

const GUNS = Object.keys(AMMO) as WeaponId[];
const far = (a: readonly number[], b: readonly number[]) => Math.hypot(...a.map((v, i) => v - b[i]!));

test('each gun that uses ammo has its own reload, with its own sounds, and nothing else does', () => {
  const acts = new Set<string>();
  for (const id of WEAPONS) {
    const pose = reloadPose(id, 0.5);
    assert.equal(pose !== null, GUNS.includes(id), id);
    assert.equal(!!RELOAD_SOUNDS[id], GUNS.includes(id), id);
    if (!pose) continue;
    acts.add(JSON.stringify(pose));
    const marks = RELOAD_SOUNDS[id]!.map(([at]) => at);
    assert.ok(marks.every((at) => at > 0 && at < 1));
    assert.deepEqual(marks, [...marks].sort((a, b) => a - b), `${id}: in order`);
  }
  assert.equal(acts.size, GUNS.length);
});

test('a reload moves smoothly, and starts and ends with the gun at the ready', () => {
  for (const id of GUNS) {
    const still = ({ turn, tip, roll, move, slide, lift }: ReloadPose) => [turn, tip, roll, ...move, slide, lift];
    for (const t of [0, 1]) assert.ok(still(reloadPose(id, t)!).every((v) => Math.abs(v) < 1e-9), `${id} at ${t}`);
    let was = reloadPose(id, 0)!;
    for (let t = 0.002; t <= 1; t += 0.002) {
      const now = reloadPose(id, t)!;
      assert.ok(far(still(now), still(was)) < 0.08, `${id}: the gun jumps at ${t}`);
      // The hand goes back for each shell and round in one quick move.
      if (id === 'smg' || id === 'rpg') assert.ok(far(now.hand, was.hand) < 0.05, `${id}: the hand jumps at ${t}`);
      was = now;
    }
    // Whatever goes in ends up in its place.
    const loads = Array.from({ length: 500 }, (_, i) => reloadPose(id, i / 500)!.load).filter((v) => v !== null);
    assert.ok(loads.length > 50 && loads.some((v) => Math.hypot(...v) > 0.2) && Math.min(...loads.slice(-20).map((v) => Math.hypot(...v))) < 0.01, id);
  }
});

test('a spot on the gun moves with it, and an arm reaches from the shoulder to the hand', () => {
  const none: ReloadPose = { turn: 0, tip: 0, roll: 0, move: [0, 0, 0], load: null, slide: 0, lift: 0, hand: [0, 0, 0] };
  assert.ok(far(posed({ ...none, move: [1, 2, 3] }, [0.1, 0.2, 0.3]), [1.1, 2.2, 3.3]) < 1e-9);
  assert.ok(far(posed({ ...none, tip: Math.PI / 2 }, [0, 0, 1]), [0, 1, 0]) < 1e-9, 'the muzzle tips up');
  assert.ok(far(posed({ ...none, turn: Math.PI / 2 }, [0, 0, 1]), [1, 0, 0]) < 1e-9, 'and turns to the left');
  assert.ok(far(posed({ ...none, roll: Math.PI / 2 }, [0, -1, 0]), [1, 0, 0]) < 1e-9, 'and its belly rolls round to the left');
  const { middle, tip, turn, length } = reachArm([0, 1, 0], [0.3, 0.6, 1.2]);
  assert.deepEqual(middle, [0.15, 0.8, 0.6]);
  // Turned by them, up the arm points from the hand to the shoulder.
  const up = [Math.sin(tip) * Math.sin(turn), Math.cos(tip), Math.sin(tip) * Math.cos(turn)];
  assert.ok(far(up.map((v) => v * length), [-0.3, 0.4, -1.2]) < 1e-9);
});

test('more ammo jingles and a gun running dry clicks, but reloading and firing do neither', () => {
  const change = (old: [number, number, number][], now: [number, number, number][], alive = true) => ammoChange({ ammo: old }, { ammo: now, alive });
  assert.equal(change([[1, 5, 60]], [[1, 5, 90]]), 'more');
  assert.equal(change([[1, 0, 60]], [[1, 30, 30]]), null, 'reloaded');
  assert.equal(change([[1, 5, 60]], [[1, 3, 60]]), null, 'fired');
  assert.equal(change([[1, 1, 0]], [[1, 0, 0]]), 'dry');
  assert.equal(change([[1, 1, 0]], [[1, 1, 0], [2, 6, 12]]), null, 'a new gun has its own sound');
  assert.equal(change([[1, 1, 0]], [[1, 0, 0]], false), null);
  assert.equal(change([], []), null, 'endless');
});
