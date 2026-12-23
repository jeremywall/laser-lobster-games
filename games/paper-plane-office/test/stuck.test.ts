import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BALL, FOLDS } from '../src/folds.ts';
import { Match } from '../src/match.ts';
import { CHECKPOINTS, FINISH, inside, progressAt, ROOMS, SHREDDERS, SOLIDS } from '../src/office.ts';
import { newBody } from '../src/physics.ts';
import { PRINT_SPEED, RACE_MOST, THROW_PITCH } from '../src/tuning.ts';
import { dice, flyTo, littleKid, pilot, run } from './help.ts';

/** Never stuck: every part of the way has enough moving air for any fold to get through it. */

test('any fold gets from every printer to the next checkpoint without touching the floor', () => {
  for (const easy of [false, true]) {
    FOLDS.forEach((fold, f) => {
      CHECKPOINTS.forEach((c, i) => {
        const b = newBody(f, c, PRINT_SPEED, f === BALL ? 0 : THROW_PITCH);
        const next = CHECKPOINTS[i + 1]?.along ?? FINISH - 1;
        const went = flyTo(b, next, 25, (now) => pilot(now, easy));
        assert.ok(went.there, `${fold.id} from printer ${i}${easy ? ' with easy on' : ''}: ${went.crashed ? 'crashed' : 'ran out of time'} at ${progressAt(b.x, b.y, b.z).toFixed(0)}`);
      });
    });
  }
});

test('any fold can go the whole way in one flight', () => {
  FOLDS.forEach((fold, f) => {
    const b = newBody(f, { x: 0, y: 8.2, z: 11, yaw: 0 }, PRINT_SPEED, f === BALL ? 0 : THROW_PITCH);
    const went = flyTo(b, FINISH - 1, 100);
    assert.ok(went.there, `${fold.id} got to ${progressAt(b.x, b.y, b.z).toFixed(0)} of ${FINISH.toFixed(0)}`);
    assert.ok(went.seconds > 50 && went.seconds < 90, `${fold.id} took ${went.seconds.toFixed(0)} s`);
  });
});

test('the ball gets out of anywhere on the floor, every cubicle included', () => {
  let tried = 0;
  for (const room of ROOMS) {
    if (room.name === 'duct' || room.name === 'outside') continue;
    for (let x = room.x0 + 3; x < room.x1 - 2; x += 7) {
      for (let z = room.z0 + 3; z < room.z1 - 2; z += 7) {
        if (SOLIDS.some((s) => inside(s, x, 0.5, z, -0.8)) || z < 50) continue;
        const b = newBody(BALL, { x, y: 0.5, z, yaw: x + z });
        const from = progressAt(x, 0.5, z);
        if (from > FINISH - 25) continue;
        const went = flyTo(b, from + 20, 20);
        assert.ok(went.there, `stuck at ${b.x.toFixed(0)}, ${b.z.toFixed(0)}, from ${x}, ${z}`);
        tried++;
      }
    }
  }
  assert.ok(tried > 500, `${tried}`);
});

test('a little kid with the easy setting on gets there too, in the time there is', () => {
  FOLDS.forEach((fold, f) => {
    let finished = 0;
    const times: number[] = [];
    for (let seed = 1; seed <= 12; seed++) {
      const match = new Match(['a']);
      match.choose('a', f);
      run(match, 60, () => match.phase === 'race');
      const fly = littleKid(dice(seed * 7919), true);
      const p = match.plane('a')!;
      run(match, RACE_MOST, () => p.out !== null, () => match.steer('a', fly(p), 1));
      if (p.out !== null) finished++;
      times.push(match.time);
    }
    assert.ok(finished >= 9, `${fold.id} got there ${finished} times in 12: ${times.map((t) => t.toFixed(0))}`);
  });
});

test('letting go of everything with the easy setting on gets any fold from every printer to the next checkpoint', () => {
  FOLDS.forEach((fold, f) => {
    CHECKPOINTS.forEach((c, i) => {
      const b = newBody(f, c, PRINT_SPEED, f === BALL ? 0 : THROW_PITCH);
      const went = flyTo(b, CHECKPOINTS[i + 1]?.along ?? FINISH - 1, 25, () => ({ steer: 0, nose: 0, easy: true }));
      assert.ok(went.there, `${fold.id} from printer ${i}: ${went.crashed ? 'crashed' : 'ran out of time'} at ${progressAt(b.x, b.y, b.z).toFixed(0)}`);
    });
  });
});

test('shredders are somewhere you can keep away from: nobody sensible ever ends up in one', () => {
  FOLDS.forEach((fold, f) => {
    const b = newBody(f, { x: 0, y: 8.2, z: 11, yaw: 0 }, PRINT_SPEED);
    flyTo(b, FINISH - 1, 100, (now) => {
      for (const s of SHREDDERS) assert.ok(Math.hypot(now.x - s.x, now.z - s.z) > 9, `${fold.id} went too near`);
      return pilot(now);
    });
  });
});
