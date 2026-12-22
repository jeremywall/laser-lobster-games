import assert from 'node:assert/strict';
import { test } from 'node:test';
import { announcementFor, noisesFor, spell } from '../src/announce.ts';
import type { Announcement } from '../src/announce.ts';
import { Match } from '../src/match.ts';
import { stepAt, STEPS, strangeness } from '../src/music.ts';
import type { State } from '../src/shared.ts';
import { lineFor, speakerFor, VISITORS } from '../src/visitors.ts';
import type { Animal, Mood } from '../src/visitors.ts';
import { ids, seeded } from './help.ts';

/** The zoo round the game: its loudspeaker, its visitors and its music. */

test('the loudspeaker opens each day, says which room it is, and closes the zoo', () => {
  const match = new Match(ids(3), { random: seeded(7919) });
  const said: [phase: string, announcement: Announcement][] = [];
  let before: State | null = null;
  while (!match.finished) {
    const after = match.view();
    const announcement = announcementFor(before, after);
    if (announcement) said.push([after.phase, announcement]);
    if (announcement && after.phase === 'ready') assert.match(announcement.means, after.room === 'office' ? /office/ : /living room/);
    before = after;
    match.tick();
  }
  const count = (phase: string) => said.filter(([p]) => p === phase).length;
  assert.deepEqual([count('ready'), count('scores'), count('over')], [3, 2, 1]);
  // Feeding time on days 2 and 3, and the lost egg on day 1.
  assert.equal(count('play'), 3);
});

test('the same words always sound the same, and different ones don’t', () => {
  const [a, b] = ['Good morning! It’s the office.', 'Good morning! It’s the living room.'];
  assert.deepEqual(noisesFor(a), noisesFor(a));
  assert.notDeepEqual(noisesFor(a), noisesFor(b));
  assert.equal(spell(['ook', 'honk', 'moo']), 'Ook honk! Moo!');
});

test('the narrowest crowd still has a penguin, the cat and the ducklings, and everyone has their own place', () => {
  assert.deepEqual(new Set(VISITORS.slice(0, 3).map((v) => v.animal)), new Set(['penguin', 'cat', 'ducklings']));
  assert.ok(VISITORS.slice(0, 4).some((v) => v.animal === 'giraffe'));
  assert.equal(new Set(VISITORS.map((v) => v.at)).size, VISITORS.length);
});

test('it’s the penguins who want their money back, and names go in the right place', () => {
  const here: Animal[] = ['elephant', 'penguin', 'cat', 'penguin'];
  const random = seeded(35_000_011);
  for (let i = 0; i < 40; i++) {
    assert.equal(here[speakerFor(here, 'refund', random)], 'penguin');
    assert.ok(speakerFor(here, 'happy', random) < here.length);
    for (const { animal } of VISITORS) {
      for (const mood of ['bored', 'happy', 'refund'] as Mood[]) {
        const line = lineFor(animal, mood, 'Sam $&', random);
        assert.ok(line.length > 0 && !line.includes('@'), line);
        assert.ok(line.length <= 48, line);
      }
    }
  }
  assert.equal(speakerFor(['cat'], 'refund', random), 0);
});

test('the music starts out cheerful and gets stranger every day', () => {
  assert.deepEqual([1, 2, 3].map((day) => strangeness(day, 3)), [0, 0.5, 1]);
  const oddness = (strange: number) => Array.from({ length: STEPS }, (_, i) => {
    const [plain, odd] = [stepAt(i, 0), stepAt(i, strange)];
    return Number(odd.note !== plain.note) + Math.abs(odd.bend) + odd.late + Number(odd.animal);
  }).reduce((a, b) => a + b, 0);
  assert.equal(oddness(0), 0);
  for (const days of [3, 5]) {
    for (let day = 2; day <= days; day++) assert.ok(oddness(strangeness(day, days)) > oddness(strangeness(day - 1, days)), `day ${day} of ${days}`);
  }
  assert.deepEqual(stepAt(3, 1), stepAt(3 + STEPS, 1));
});
