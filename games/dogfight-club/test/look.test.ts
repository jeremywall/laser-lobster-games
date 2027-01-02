import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { GameContext } from '@lobster/game-sdk';
import * as THREE from 'three';
import { BREEDS, dealPups } from '../src/breeds.ts';
import type { Pups } from '../src/breeds.ts';
import { boneShape, duckShape, parachuteShape, planeShape, puppyShape } from '../src/models.ts';
import { INK, LAND, SEA, SKY } from '../src/paint.ts';
import { cloudShape, islandShape, thingsShape } from '../src/scenery.ts';
import { game } from '../src/server.ts';
import { ONLY, rounded } from '../src/shapes.ts';

const IDS = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];

test('everyone gets a random puppy, and all six are out before there are two of any', () => {
  const first = new Set<number>();
  for (let i = 0; i < 200; i++) {
    const pups = dealPups(IDS);
    assert.deepEqual(Object.keys(pups), IDS);
    assert.equal(new Set(IDS.slice(0, 6).map((id) => pups[id])).size, 6);
    assert.ok(pups.g !== pups.h);
    first.add(pups.a!);
  }
  assert.equal(first.size, BREEDS.length);
});

test('everyone sees the same puppies, all game', () => {
  const ctx: GameContext = {
    players: IDS.map((id) => ({ id, name: id, color: '#f00', isBot: false })), hostId: 'a', testOptions: {}, options: {},
    sync() {}, after: () => () => {}, every: () => () => {}, finish() {},
  };
  const round = game.create(ctx);
  const seen = (id: string) => (round.view(id) as { pups: Pups }).pups;
  assert.deepEqual(Object.keys(seen('a')), IDS);
  for (const id of IDS) assert.deepEqual(seen(id), seen('a'));
  round.onPlayerLeave!('b');
  assert.deepEqual(seen('c'), seen('a'));
});

test('the breeds are in the same order everywhere', () => {
  assert.deepEqual(Object.keys(ONLY).slice(0, BREEDS.length), BREEDS.map((b) => b.name.toLowerCase()));
});

const triangles = (shape: THREE.BufferGeometry) => shape.getAttribute('position').count / 3;
const withEdges = (shape: THREE.BufferGeometry) => triangles(shape) + triangles(rounded(shape));

test('everything at once, with 8 near you, stays small enough for a Chromebook at low detail', (t) => {
  const all = (low: boolean) => islandShape(low).getAttribute('position').count / 3 + triangles(thingsShape(low)) + 20 * triangles(cloudShape(low))
    + 8 * (withEdges(planeShape(low)) + withEdges(puppyShape(low))) + 2 * withEdges(duckShape(low)) + 15 * withEdges(boneShape(low)) + 2 * withEdges(parachuteShape(low));
  const [full, low] = [all(false), all(true)];
  t.diagnostic(`${full} triangles, or ${low} at low detail`);
  assert.ok(full < 135_000);
  assert.ok(low < 80_000);
});

// --- Colors ---

/** Every player's color. Games can't import them from the site. */
const COLORS = ['#ff5a3c', '#ffb31a', '#ff7ac6', '#a98bff', '#4db5ff', '#35d6a4', '#f4f1e6', '#c98a5b'];

/** How colors look to people with each kind of color blindness at its strongest (Machado and others, 2009). */
const EYES: Record<string, readonly number[]> = {
  'most people': [1, 0, 0, 0, 1, 0, 0, 0, 1],
  'protanopia (no red)': [0.152286, 1.052583, -0.204868, 0.114503, 0.786281, 0.099216, -0.003882, -0.048116, 1.051998],
  'deuteranopia (no green)': [0.367322, 0.860646, -0.227968, 0.280085, 0.672501, 0.047413, -0.01182, 0.04294, 0.968881],
  'tritanopia (no blue)': [1.255528, -0.076749, -0.178779, -0.078411, 0.930809, 0.147602, 0.004733, 0.691367, 0.3039],
};
/** How light a color looks to them, 0 to 1. */
function light(color: string, eyes: readonly number[], shade = 1): number {
  const c = new THREE.Color(color).multiplyScalar(shade);
  const [r, g, b] = [0, 3, 6].map((i) => Math.min(1, Math.max(0, eyes[i]! * c.r + eyes[i + 1]! * c.g + eyes[i + 2]! * c.b)));
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
}
const contrast = (a: number, b: number) => (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);

test('the dark edges of planes, bones and ducks stand out from everything behind them, whatever colors you can see', (t) => {
  const behind: Record<string, string> = { ...SKY, ...SEA, ...LAND, foam: '#bdf3f5', cloud: '#ffffff', rock: '#e6a56e', leaves: '#2f9e4a' };
  /** What's inside the edges of bones and wings, and of ducks. */
  const ours = ['#fff6e0', '#ffd21f'];
  for (const [who, eyes] of Object.entries(EYES)) {
    const ink = light(INK, eyes);
    const least = (colors: readonly string[], shade = 1) => Math.min(...colors.map((c) => contrast(light(c, eyes, shade), ink)));
    const [out, bones, planes] = [least(Object.values(behind)), least(ours, 0.62), least(COLORS)];
    t.diagnostic(`${who}: edges at least ${out.toFixed(1)} to 1 from what's behind, ${bones.toFixed(1)} from a bone or a duck in the shade, and ${planes.toFixed(1)} from a plane`);
    assert.ok(out >= 3, `${who}: ${out} from what's behind`);
    assert.ok(bones >= 3, `${who}: ${bones} from bones and ducks`);
    // Their wings are cream too.
    assert.ok(planes >= 2.5, `${who}: ${planes} from planes`);
  }
});
