import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CITY, GROUND, INK, SKY, SUN } from '../src/colors.ts';
import { jetGlow, PULSE_SECONDS } from '../src/glow.ts';

/** The lobby's colors, from packages/protocol, which games don't import. */
const PLAYERS = { red: '#ff5a3c', amber: '#ffb31a', pink: '#ff7ac6', violet: '#a98bff', blue: '#4db5ff', teal: '#35d6a4', cream: '#f4f1e6', brown: '#c98a5b' };

type Rgb = [number, number, number];
const light = (c: string): Rgb => [1, 3, 5].map((i) => {
  const v = parseInt(c.slice(i, i + 2), 16) / 255;
  return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
}) as Rgb;

const shown = (v: number): number => (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055);

/** How colors look to people with each kind of color blindness, in full (Machado, Oliveira and Fernandes, 2009). */
const EYES: Record<string, readonly Rgb[]> = {
  all: [[1, 0, 0], [0, 1, 0], [0, 0, 1]],
  'no red': [[0.152286, 1.052583, -0.204868], [0.114503, 0.786281, 0.099216], [-0.003882, -0.048116, 1.051998]],
  'no green': [[0.367322, 0.860646, -0.227968], [0.280085, 0.672501, 0.047413], [-0.01182, 0.04294, 0.968881]],
  'no blue': [[1.255528, -0.076749, -0.178779], [-0.078411, 0.930809, 0.147602], [0.004733, 0.691367, 0.3039]],
};
const bright = (c: string, eyes: readonly Rgb[]): number => {
  const rgb = light(c);
  const [r, g, b] = eyes.map((row) => Math.min(1, Math.max(0, row[0] * rgb[0] + row[1] * rgb[1] + row[2] * rgb[2]))) as Rgb;
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a: string, b: string, eyes: readonly Rgb[]): number => {
  const [x, y] = [bright(a, eyes), bright(b, eyes)];
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
};

test('every player’s color is far brighter than the sky, the ground and the city, however you see colors', (t) => {
  // The sky's brightest right beside the sun, where its glow is added.
  const beside = `#${light(SKY.low).map((v, i) => Math.round(255 * shown(v + light(SUN.glow)[i]!)).toString(16).padStart(2, '0')).join('')}`;
  const behind = { ...SKY, beside, ground: GROUND.base, far: GROUND.far, wall: CITY.wall, rock: CITY.rock, roof: CITY.roof, gate: CITY.gate };
  let least = { much: Infinity, what: '' };
  for (const [kind, eyes] of Object.entries(EYES)) {
    for (const [name, color] of Object.entries(PLAYERS)) {
      for (const [where, back] of Object.entries(behind)) {
        const much = contrast(color, back, eyes);
        if (much < least.much) least = { much, what: `${name} on ${where}, ${kind}` };
      }
    }
  }
  t.diagnostic(`at least ${least.much.toFixed(1)} to 1 (${least.what})`);
  assert.ok(least.much >= 3, `${least.what}: ${least.much.toFixed(2)}`);
});

test('the dark round jets, bolts and missiles stands out from the sun, however you see colors', () => {
  for (const [kind, eyes] of Object.entries(EYES)) {
    for (const part of ['top', 'middle', 'low'] as const) {
      const much = contrast(INK, SUN[part], eyes);
      assert.ok(much >= 4.5, `${part}, ${kind}: ${much.toFixed(2)}`);
    }
  }
});

test('a hurt jet’s glow comes and goes slowly, and it’s always easy to see', () => {
  assert.ok(PULSE_SECONDS > 2);
  for (const health of [100, 60, 30, 1]) {
    const all = Array.from({ length: 1000 }, (_, i) => jetGlow(health, i / 50, 'p1'));
    // How often it turns from getting dimmer to getting brighter, in 20 s.
    const lows = all.filter((g, i) => i > 0 && i < 999 && g < all[i - 1]! && g <= all[i + 1]!).length;
    assert.ok(lows <= 20 / 2, `${lows} in 20 s`);
    assert.ok(Math.min(...all) > 0.42 && Math.max(...all) <= 1);
    assert.equal(health === 100, Math.min(...all) === 1);
  }
});
