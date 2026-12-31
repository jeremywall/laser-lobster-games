import assert from 'node:assert/strict';
import { test } from 'node:test';
import { games } from '../src/games.ts';

const manifests = games.map((g) => g.manifest);
const byId = (id: string) => manifests.find((m) => m.id === id);

test('every game players can pick lists its controls', () => {
  for (const m of manifests) {
    if (m.testOnly) continue;
    assert.ok(m.controls && m.controls.length > 0, `${m.id} has no controls`);
  }
});

test('every control has an action and at least one input', () => {
  for (const m of manifests) {
    for (const c of m.controls ?? []) {
      assert.ok(c.action.trim(), `${m.id} has a control with no action`);
      assert.ok(c.keys?.trim() || c.pad?.trim() || c.touch?.trim(), `${m.id}: "${c.action}" has no input`);
    }
    const actions = (m.controls ?? []).map((c) => c.action);
    assert.equal(new Set(actions).size, actions.length, `${m.id} lists an action twice`);
  }
});

test('Bonk Royale and Bonk Royale X have the same controls', () => {
  assert.ok(byId('bonk-royale')?.controls);
  assert.deepEqual(byId('bonk-royale')?.controls, byId('bonk-royale-x')?.controls);
});

test('the beta-only games are test-only', () => {
  for (const id of ['bonk-city', 'bonk-hide-seek', 'bubble-zap', 'diner-rush', 'iceberg-sumo', 'turd-toss', 'input-test', 'input-test-3d', 'statue-sneak', 'shadow-tag', 'yesterdays-ghost', 'boo-patrol', 'grandmas-purse', 'reverse-zoo', 'tiny-kaiju', 'lawn-time-ago', 'haunted-burrito', 'snack-bombers', 'paper-pilots', 'kitty-catwalk', 'bonk-royale-z']) {
    assert.equal(byId(id)?.testOnly, true, `${id} should be testOnly`);
  }
});

test('the About page lists every game players can see, newest first', async () => {
  const { gamesSoFar } = await import('../src/games.ts');
  const shown = gamesSoFar().map((g) => g.manifest);
  assert.deepEqual(shown.map((m) => m.id).sort(), manifests.filter((m) => !m.testOnly).map((m) => m.id).sort());
  const days = shown.map((m) => m.added ?? '');
  assert.deepEqual(days, [...days].sort().reverse());
});
