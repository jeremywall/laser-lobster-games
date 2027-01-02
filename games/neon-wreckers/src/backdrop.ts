import * as THREE from 'three';
import { NEON } from './looks.ts';
import type { Build, V } from './shapes.ts';

/** What stands outside the rim, where nobody can drive: palms, and signs for places that don't exist. */

/** Everything is this many degrees round from +x toward +z. The sun's at 45. */
const at = (deg: number, r: number, y: number): V => [Math.cos((deg * Math.PI) / 180) * r, y, Math.sin((deg * Math.PI) / 180) * r];

/** Clumps of palms, with none in front of a sign. They're far enough out that nobody can fly into their leaves. */
const PALMS: readonly (readonly [deg: number, r: number, height: number])[] = [
  [14, 213, 41], [18, 221, 49], [23, 214, 37], [66, 214, 39], [71, 222, 50], [76, 213, 43],
  [112, 214, 42], [117, 221, 49], [160, 215, 47], [164, 211, 38], [204, 214, 41], [208, 221, 50], [212, 213, 37],
  [248, 215, 47], [253, 212, 39], [292, 214, 42], [297, 221, 50], [301, 213, 38], [336, 215, 46], [340, 211, 38],
];
const FRONDS = 7;
/** The rim hides everything below about here. */
const FOOT = 9;

export function addPalms(b: Build): void {
  PALMS.forEach(([deg, r, height], n) => {
    const foot = at(deg, r, FOOT);
    // Each leans its own way.
    const [leanX, leanZ] = [Math.cos(n * 2.4) * 4, Math.sin(n * 2.4) * 4];
    const spine = [0, 0.35, 0.7, 1].map((t): V => [foot[0] + leanX * t * t, FOOT + (height - FOOT) * t, foot[2] + leanZ * t * t]);
    const ring = (i: number, k: number): V => {
      const [x, y, z] = spine[i]!;
      const a = (k / 3) * Math.PI * 2 + n;
      const wide = 1.05 - i * 0.17;
      return [x + Math.cos(a) * wide, y, z + Math.sin(a) * wide];
    };
    for (let i = 0; i < 3; i++) for (let k = 0; k < 3; k++) b.face([ring(i, k), ring(i + 1, k), ring(i + 1, k + 1), ring(i, k + 1)], ['#4a1f5e', '#6b2a6e', '#8a3a78'][i]!);
    const top = spine[3]!;
    for (let f = 0; f < FRONDS; f++) {
      const a = (f / FRONDS) * Math.PI * 2 + n;
      const [ox, oz] = [Math.cos(a), Math.sin(a)];
      const long = 9 + ((f * 5 + n * 3) % 4);
      /** So far out, so far to the side, and so much lower than the top. */
      const p = (out: number, aside: number, down: number): V => [top[0] + ox * out - oz * aside, top[1] - down, top[2] + oz * out + ox * aside];
      const color = f % 2 ? '#0f8a86' : '#0b6a78';
      const inner = [p(0, 0, 0), p(long * 0.5, 1.5, -1.2), p(long * 0.5, -1.5, -1.2)];
      const outer = [p(long * 0.5, 1.5, -1.2), p(long, 0, 3.4), p(long * 0.5, -1.5, -1.2)];
      // Both sides, as people fly over the rim and look down on them.
      b.face(inner, color).face([...inner].reverse(), '#0a4a62').face(outer, color).face([...outer].reverse(), '#0a4a62');
    }
  });
}

/** Made-up places, and nothing like a real one. Each is a big line, a small one, and a color for each. */
export const SIGNS = [
  { deg: 94, big: 'UNCLE FLICK’S TIRES', small: 'You lose ’em, we sell ’em', color: NEON.magenta, trim: NEON.cyan },
  { deg: 138, big: 'CASSETTE RANCH', small: 'Free-range mixtapes', color: NEON.cyan, trim: NEON.orange },
  { deg: 184, big: 'MUSEUM OF BEEPS', small: 'Now with boops', color: NEON.lime, trim: NEON.magenta },
  { deg: 230, big: 'BUMPER CROP', small: 'Fresh bumpers picked daily', color: NEON.orange, trim: NEON.cyan },
  { deg: 272, big: 'THE SOFT LANDING', small: 'Parachutes & pancakes', color: NEON.cyan, trim: NEON.magenta },
  { deg: 318, big: 'HAIR TODAY', small: 'Hairspray by the barrel', color: NEON.magenta, trim: NEON.lime },
] as const;
const SIGN = { r: 203, y: 31, wide: 48, high: 16 } as const;

/** A sign's corner: `s` is -1 (left, seen from the middle) to 1, `u` is -1 (bottom) to 1, and it's `out` behind its face. */
function corner(deg: number, s: number, u: number, out = 0): V {
  const a = (deg * Math.PI) / 180;
  const r = SIGN.r + out;
  // Leaning in a little, to face the cars. Looking out from the middle, left is the way angles go down.
  const x = Math.cos(a) * (r - u * 1.2);
  const z = Math.sin(a) * (r - u * 1.2);
  return [x - Math.sin(a) * s * (SIGN.wide / 2), SIGN.y + (u * SIGN.high) / 2, z + Math.cos(a) * s * (SIGN.wide / 2)];
}

/** The signs' legs and backs. */
export function addSignPosts(b: Build): void {
  for (const { deg } of SIGNS) {
    for (const s of [-0.7, 0.7]) b.strip([...at(deg, SIGN.r + 1.5, FOOT)].map((v, i) => v + (corner(deg, s, 0)[i]! - corner(deg, 0, 0)[i]!) * (i === 1 ? 0 : 1)) as [number, number, number], corner(deg, s, 0, 1.2), 0.9, '#6b2a6e', 'matte');
    b.face([corner(deg, -1, -1, 0.3), corner(deg, -1, 1, 0.3), corner(deg, 1, 1, 0.3), corner(deg, 1, -1, 0.3)], '#2b1452');
  }
}

const CELL = { w: 768, h: 256 } as const;

/** All the signs' faces, in one draw with one picture. */
export function createSigns(): THREE.Mesh {
  const canvas = document.createElement('canvas');
  canvas.width = CELL.w * 2;
  canvas.height = CELL.h * 3;
  const c = canvas.getContext('2d')!;
  const at: number[] = [];
  const uv: number[] = [];
  SIGNS.forEach(({ deg, big, small, color, trim }, i) => {
    const [x, y] = [(i % 2) * CELL.w, Math.floor(i / 2) * CELL.h];
    c.fillStyle = '#14072e';
    c.fillRect(x, y, CELL.w, CELL.h);
    const tube = (draw: () => void, shade: string) => {
      c.shadowColor = shade;
      c.shadowBlur = 26;
      c.strokeStyle = c.fillStyle = shade;
      draw();
      draw();
      c.shadowBlur = 0;
    };
    c.lineWidth = 9;
    c.lineJoin = 'round';
    tube(() => c.strokeRect(x + 20, y + 20, CELL.w - 40, CELL.h - 40), trim);
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.font = "400 92px 'Lilita One', sans-serif";
    tube(() => c.fillText(big, x + CELL.w / 2, y + 106, CELL.w - 90), color);
    c.font = "800 50px 'Nunito Variable', Nunito, sans-serif";
    tube(() => c.fillText(small, x + CELL.w / 2, y + 188, CELL.w - 110), '#fff3ff');
    const [u0, u1, v0, v1] = [x / canvas.width, (x + CELL.w) / canvas.width, 1 - (y + CELL.h) / canvas.height, 1 - y / canvas.height];
    const put = (s: number, t: number) => {
      at.push(...corner(deg, s, t));
      uv.push(s < 0 ? u0 : u1, t < 0 ? v0 : v1);
    };
    for (const [s, t] of [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]] as const) put(s, t);
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  const mesh = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ map }));
  mesh.matrixAutoUpdate = false;
  return mesh;
}
