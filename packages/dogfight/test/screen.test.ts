import assert from 'node:assert/strict';
import { test } from 'node:test';
import { blip, edgeSpot, outOfView, RADAR_RANGE } from '../src/finder.ts';
import { PLAY_SECONDS } from '../src/tuning.ts';
import { bannerText, clockText, helpText, places, resultText } from '../src/words.ts';

test('planes out of view get an arrow that points the way to turn', () => {
  assert.equal(outOfView(0, 0, -50, 1, 0.6), null);
  const right = outOfView(80, 0, -50, 1, 0.6)!;
  assert.ok(Math.abs(right - Math.PI / 2) < 0.01);
  assert.ok(Math.abs(outOfView(0, 60, -50, 1, 0.6)!) < 0.01, 'up');
  assert.ok(outOfView(-5, 0, 50, 1, 0.6)! < -Math.PI / 2, 'behind and a bit left is down and left');
  assert.ok(outOfView(5, 0, 50, 1, 0.6)! > Math.PI / 2);
});

test('the arrows stay on the screen, clear of the clock', () => {
  for (const [w, h] of [[1280, 640], [780, 290], [390, 680]] as const) {
    for (let a = -Math.PI; a < Math.PI; a += 0.1) {
      const { x, y } = edgeSpot(a, w, h);
      assert.ok(x >= 40 && x <= w - 40 && y >= 40 && y <= h - 40, `${x}, ${y} on ${w} by ${h}`);
    }
  }
});

test('the radar has ahead at the top and your right on the right', () => {
  const me = { x: 10, y: 50, z: 20 };
  assert.deepEqual(blip(me, 0, { x: 10, y: 50, z: 20 + RADAR_RANGE / 2 }), { x: 0, y: 0.5, far: false, level: 0 });
  // Right is -x when facing +z.
  assert.ok(blip(me, 0, { x: -90, y: 50, z: 20 }).x > 0.25);
  const turned = blip(me, Math.PI / 2, { x: 110, y: 90, z: 20 });
  assert.ok(turned.y > 0.25 && Math.abs(turned.x) < 1e-9 && turned.level === 1);
  const far = blip(me, 0, { x: 10, y: 0, z: -2000 });
  assert.deepEqual([far.y, far.far, far.level], [-1, true, -1]);
});

test('the words', () => {
  assert.equal(clockText(240), '4:00');
  assert.equal(clockText(59.2), '1:00');
  assert.equal(clockText(0), '0:00');
  assert.deepEqual([3.8, 2.9, 0.4].map((clock) => bannerText({ phase: 'ready', clock }).big), ['Get ready!', '3', '1']);
  assert.equal(bannerText({ phase: 'play', clock: PLAY_SECONDS - 0.5 }).big, 'GO!');
  const play = { phase: 'play', clock: 100 } as const;
  assert.deepEqual(bannerText(play), { big: '', small: '' });
  assert.deepEqual(bannerText(play, { out: 2.2, by: 'Ann', got: 'Bob' }), { big: 'Ann got you!', small: 'Back in 3' });
  assert.deepEqual(bannerText(play, { out: 0, by: 'Ann', got: 'Bob' }), { big: 'You got Bob!', small: '' });
  assert.match(helpText({ phase: 'ready', clock: 3 }, 'touch', 'Duck'), /Drag.*tap Duck/);
  assert.equal(helpText({ phase: 'play', clock: 100 }, 'keys', 'Duck'), '');
});

test('who won, and everyone\'s place', () => {
  const text = (...winners: string[]) => resultText(winners, 'me', (id) => id.toUpperCase());
  assert.equal(text('me'), 'You win!');
  assert.equal(text('ann'), 'ANN wins!');
  assert.equal(text('me', 'ann'), 'It’s a tie: ANN and you!');
  assert.equal(text('ann', 'bob', 'cat'), 'It’s a tie: ANN, BOB and CAT!');
  assert.equal(text('ann', 'bob', 'cat', 'me'), 'You tie with 3 others!');
  assert.equal(text('a', 'b', 'c', 'd'), '4 tie for first!');
  const planes = [{ id: 'a', score: 1 }, { id: 'b', score: 4 }, { id: 'c', score: 4 }, { id: 'd', score: 0 }];
  assert.deepEqual(places(planes).map(({ plane, place }) => `${plane.id}${place}`), ['b1', 'c1', 'a3', 'd4']);
});
