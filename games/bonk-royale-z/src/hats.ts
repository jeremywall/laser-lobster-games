import * as THREE from 'three';
import type { Detail } from './detail.ts';
import { Clay, clayMaterial, lightShadow, of, onBody, sculptureWithShadow, surface, tinted } from './sculpt.ts';
import type { Material } from './materials.ts';
import type { Coat, Sculpture, Slice } from './sculpt.ts';
import { along, ball, cone, cube, rod } from './shapes.ts';
import type { Vec } from './shapes.ts';

/**
 * The silly hats, one for each place in the lobby, in the player's color. They sit on a head whose middle is
 * the origin (0.15 wide, 0.17 tall and 0.155 deep each way from there), facing +z.
 */

type Piece = (name: 'still' | 'spinner' | 'strap') => Clay;
/** Where the beanie's propeller spins, above the middle of the head. */
const SPINNER: Vec = [0, 0.26, 0];

/** What each hat is mostly made of: a painted helmet, a cotton beanie, a shiny card party hat, a painted viking helmet, a felt cowboy hat and a cotton chef's hat. */
const HAT_STUFF: readonly Material[] = ['paint', 'cloth', 'plastic', 'paint', 'felt', 'cloth'];

/** Bonk Royale's own hats: the simple version. */
function simpleHat(piece: Piece, kind: number, team: Coat): void {
  const c = piece('still');
  const white = of('felt', 0xf6f3ea, 0.8);
  switch (kind % 6) {
    case 1: {
      // A propeller beanie.
      c.add(ball, team, [0, 0.05, -0.01], [0.168, 0.14, 0.172]);
      c.add(cube, team, [0, 0.02, 0.15], [0.22, 0.02, 0.1]);
      c.add(rod, of('metal', 0x888888, 0.3, 0.8), [0, 0.22, 0], [0.012, 0.08, 0.012]);
      const spinner = piece('spinner');
      spinner.add(cube, of('plastic', 0xff3b3b, 0.5), [0.1, 0, 0], [0.2, 0.012, 0.05], [0.3, 0, 0]);
      spinner.add(cube, of('plastic', 0x3b8bff, 0.5), [-0.1, 0, 0], [0.2, 0.012, 0.05], [-0.3, 0, 0]);
      spinner.add(ball, of('plastic', 0xffd23f, 0.4), [0, 0, 0], [0.025, 0.025, 0.025]);
      return;
    }
    case 2: {
      // A party hat with spots and a pompom.
      c.add(cone, team, [0, 0.33, -0.02], [0.13, 0.36, 0.13], [-0.12, 0, 0.1]);
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        const y = 0.22 + (i % 2) * 0.1;
        const r = 0.105 - (y - 0.15) * 0.3;
        c.add(ball, white, [Math.cos(a) * r + 0.01, y, Math.sin(a) * r - 0.01], [0.018, 0.018, 0.018]);
      }
      c.add(ball, white, [0.035, 0.51, -0.05], [0.045, 0.045, 0.045]);
      return;
    }
    case 3: {
      // A viking helmet with horns.
      c.add(ball, team, [0, 0.06, -0.01], [0.175, 0.15, 0.18]);
      c.add(rod, of('metal', 0xb8bcc2, 0.3, 0.8), [0, 0.01, 0], [0.178, 0.03, 0.183]);
      const horn = of('plastic', 0xf2e6c8, 0.5);
      for (const side of [-1, 1]) {
        c.add(cone, horn, [side * 0.19, 0.12, 0], [0.04, 0.12, 0.04], [0, 0, -side * 1.1]);
        c.add(cone, horn, [side * 0.245, 0.21, 0], [0.025, 0.1, 0.025], [0, 0, -side * 0.2]);
      }
      return;
    }
    case 4: {
      // A cowboy hat.
      c.add(rod, team, [0, 0.1, 0], [0.3, 0.015, 0.27]);
      c.add(rod, team, [0, 0.18, 0], [0.13, 0.15, 0.12]);
      c.add(rod, of('leather', 0x3a2a1c, 0.7), [0, 0.13, 0], [0.135, 0.03, 0.125]);
      return;
    }
    case 5: {
      // A big puffy chef's hat.
      c.add(rod, team, [0, 0.13, 0], [0.16, 0.1, 0.16]);
      for (const [x, z] of [[0.06, 0.05], [-0.07, 0.04], [0.0, -0.07], [0.0, 0.0]]) {
        c.add(ball, team, [x!, 0.27, z!], [0.12, 0.1, 0.12]);
      }
      return;
    }
    default: {
      // A helmet, with goggles pushed up.
      c.add(ball, team, [0, 0.06, -0.01], [0.175, 0.15, 0.18]);
      c.add(cube, team, [0, 0.03, 0.13], [0.3, 0.035, 0.1]);
      c.add(rod, of('glass', 0x6fd3ff, 0.1, 0.3), [-0.05, 0.13, 0.13], [0.045, 0.04, 0.045], along);
      c.add(rod, of('glass', 0x6fd3ff, 0.1, 0.3), [0.05, 0.13, 0.13], [0.045, 0.04, 0.045], along);
      c.add(rod, of('rubber', 0x222222, 0.6), [0, 0.13, 0.0], [0.17, 0.02, 0.165]);
      return;
    }
  }
}
/** A dome over the top of the head, open below, its rim at height `rim`. */
const dome = (wide: number, high: number, deep: number, rim: number, bumps: (turn: number, up: number) => number = () => 0) =>
  (u: number, v: number): Vec => {
    const [a, e] = [u * Math.PI * 2, v * Math.PI / 2];
    const out = 1 + bumps(a, v);
    return [Math.sin(a) * Math.cos(e) * wide * out, rim + Math.sin(e) * high * out, Math.cos(a) * Math.cos(e) * deep * out];
  };

const METAL = of('metal', 0xb8bcc2, 0.3, 0.8);
const WHITE = of('felt', 0xf6f3ea, 0.8);

function detailedHat(piece: Piece, kind: number, team: Coat): void {
  const c = piece('still');
  const trim: Coat = { ...team, color: 'trim' };
  const around = c.fine ? 40 : 22;
  const rows = c.fine ? 14 : 7;
  const shell = (paint: Coat, at: (u: number, v: number) => Vec) => c.add(surface(around, rows, at), paint, [0, 0, -0.01]);
  const TAU = Math.PI * 2;
  switch (kind % 6) {
    case 1: {
      // A propeller beanie: six stitched panels, a stiff peak and a propeller that spins.
      shell(team, dome(0.168, 0.165, 0.172, 0.02, (a) => -0.022 * Math.abs(Math.cos(a * 3)) ** 8));
      for (let i = 0; i < 6; i++) {
        const a = ((i + 0.5) / 6) * TAU;
        const at = (e: number): Vec => [Math.sin(a) * Math.cos(e) * 0.1655, 0.02 + Math.sin(e) * 0.163, Math.cos(a) * Math.cos(e) * 0.1695 - 0.01];
        c.sweep(trim, [at(0), at(0.5), at(1), at(1.5)], 0.0032, { steps: 5, sides: 5 });
      }
      c.body(trim, [[0.005, 0.168, 0.172, -0.01], [0.012, 0.1735, 0.1775, -0.01], [0.03, 0.1735, 0.1775, -0.01], [0.037, 0.167, 0.171, -0.01]]);
      // The peak: a curved half-moon.
      c.add(surface(c.fine ? 24 : 12, c.fine ? 10 : 6, (u, v) => {
        const a = v * TAU;
        const x = (u - 0.5) * 0.236;
        const reach = 0.085 * Math.sqrt(Math.max(0, 1 - (x / 0.119) ** 2));
        const back = 0.166 * Math.sqrt(Math.max(0, 1 - (x / 0.18) ** 2)) - 0.022;
        const s = (Math.cos(a) + 1) / 2;
        return [x, 0.02 - s * 0.018 - (x * x) * 1.1 + Math.sin(a) * 0.0075, back + 0.01 + s * (reach + 0.012)];
      }, false), team);
      c.turn(of('plastic', 0xffd23f, 0.4), [[0.035, 0.18], [0.03, 0.19, 0.005], [0.012, 0.196, 0.004], [0, 0.196]]);
      c.rod(METAL, [0, 0.222, 0], 0.0085, 0.065);
      const s = piece('spinner');
      for (const side of [-1, 1]) {
        // Each blade twists from its root to its tip.
        const paint = of('plastic', side > 0 ? 0xff3b3b : 0x3b8bff, 0.4);
        s.add(surface(s.fine ? 14 : 8, s.fine ? 10 : 6, (u, v) => {
          const t = u;
          const a = v * TAU;
          const wide = (0.014 + 0.022 * Math.sin(Math.min(1, t * 1.15) * Math.PI * 0.62)) * Math.sqrt(Math.max(0, 1 - Math.max(0, (t - 0.8) / 0.2) ** 2));
          const twist = side * (0.65 - 0.45 * t);
          const [z, y] = [Math.cos(a) * wide, Math.sin(a) * 0.0045];
          return [side * (0.012 + t * 0.19), y * Math.cos(twist) - z * Math.sin(twist), (z * Math.cos(twist) + y * Math.sin(twist)) * side];
        }, false), paint);
      }
      s.turn(of('plastic', 0xffd23f, 0.35), [[0, -0.018], [0.02, -0.016, 0.006], [0.024, 0.004, 0.012], [0.01, 0.024, 0.008], [0, 0.026]]);
      return;
    }
    case 2: {
      // A party hat: rolled card with a spiral ribbon, spots, a frilly pompom and elastic under the chin.
      const tilt: Vec = [-0.12, 0, 0.1];
      const at: Vec = [0, 0.128, 0];
      const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(...tilt));
      const on = (a: number, y: number, lift = 0): Vec => {
        const r = 0.131 * (1 - y / 0.365) + 0.004 + lift;
        const v = new THREE.Vector3(Math.sin(a) * r, y, Math.cos(a) * r).applyQuaternion(q);
        return [v.x + at[0], v.y + at[1], v.z + at[2]];
      };
      c.turn(team, [[0.128, 0], [0.135, -0.002, 0.003], [0.004, 0.365, 0.004], [0, 0.366]], at, tilt, around);
      c.ring(trim, at, 0.132, 0.0065, tilt);
      const spiral = c.fine ? 34 : 18;
      c.sweep(trim, Array.from({ length: spiral }, (_, i) => on((i / (spiral - 1)) * TAU * 2.6, 0.02 + (i / (spiral - 1)) * 0.31)), (t) => 0.007 - 0.004 * t, { steps: 2, sides: 5 });
      for (let i = 0; i < 9; i++) {
        const [a, y] = [i * 2.4, 0.05 + i * 0.026];
        const spot = on(a, y, 0.001);
        c.ball(WHITE, spot, [0.017 - i * 0.0007, 0.017 - i * 0.0007, 0.0045], [-0.3, a, 0]);
      }
      const top = on(0, 0.362);
      const tufts = c.fine ? 46 : 16;
      c.ball(WHITE, top, [0.03, 0.03, 0.03]);
      for (let i = 0; i < tufts; i++) {
        const y = 1 - (2 * (i + 0.5)) / tufts;
        const r = Math.sqrt(1 - y * y);
        const a = i * 2.39996;
        const d = new THREE.Vector3(Math.sin(a) * r, y, Math.cos(a) * r);
        const e = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d));
        c.add(TUFT, WHITE, [top[0] + d.x * 0.033, top[1] + d.y * 0.033, top[2] + d.z * 0.033], [c.fine ? 0.009 : 0.015, 0.02, c.fine ? 0.009 : 0.015], [e.x, e.y, e.z]);
      }
      c.sweep(WHITE, [[-0.134, 0.12, 0], [-0.152, 0.02, 0.012], [-0.12, -0.11, 0.045], [0, -0.178, 0.06], [0.12, -0.11, 0.045], [0.152, 0.02, 0.012], [0.134, 0.12, 0]], 0.003, { steps: 5, sides: 5 });
      return;
    }
    case 3: {
      // A viking helmet: a banded dome with rivets, and curved horns set in iron cups.
      shell(team, dome(0.175, 0.165, 0.18, 0.04));
      c.body(METAL, [[-0.012, 0.172, 0.177, -0.006], [-0.006, 0.1825, 0.1875, -0.006], [0.034, 0.1825, 0.1875, -0.006], [0.042, 0.174, 0.179, -0.006]]);
      for (const turn of [0, Math.PI / 2]) {
        const at = (e: number): Vec => [Math.sin(turn) * Math.cos(e) * 0.177, 0.04 + Math.sin(e) * 0.167, Math.cos(turn) * Math.cos(e) * 0.182 - 0.01];
        const up = (e: number): Vec => [Math.sin(turn) * Math.cos(e), Math.sin(e), Math.cos(turn) * Math.cos(e)];
        const bends = [0, 0.4, 0.8, 1.2, 1.57, 1.94, 2.34, 2.74, Math.PI];
        c.sweep(METAL, bends.map(at), 0.018, { flat: 0.3, up: bends.map(up), steps: 3 });
      }
      c.turn(METAL, [[0.028, 0.2], [0.026, 0.212, 0.006], [0.01, 0.222, 0.006], [0, 0.236]], [0, 0, -0.01]);
      const rivets = c.fine ? 18 : 8;
      for (let i = 0; i < rivets; i++) {
        const a = ((i + 0.5) / rivets) * TAU;
        c.ball(of('metal', 0xd9b23a, 0.3, 0.8), [Math.sin(a) * 0.182, 0.014, Math.cos(a) * 0.187 - 0.006], [0.0075, 0.0075, 0.0075]);
      }
      // A nose guard between the eyes.
      c.sweep(METAL, [[0, 0.02, 0.184], [0, 0.0, 0.187], [0, -0.008, 0.189]], 0.014, { flat: 0.35, up: [0, 0, 1], steps: 3 });
      const horn = of('plastic', 0xf2e6c8, 0.45);
      const ridge = of('plastic', 0xd9c69c, 0.55);
      for (const side of [-1, 1]) {
        c.turn(METAL, [[0.05, -0.012], [0.049, 0.012, 0.006], [0.041, 0.024, 0.006], [0.036, 0.024]], [side * 0.168, 0.095, -0.005], [0, 0, -side * 1.15]);
        const path: Vec[] = [[side * 0.165, 0.094, -0.005], [side * 0.222, 0.122, -0.002], [side * 0.256, 0.175, 0.004], [side * 0.256, 0.226, 0.012], [side * 0.238, 0.268, 0.02]];
        c.sweep(horn, path, (t) => 0.04 * (1 - t) ** 0.75 + 0.004, { steps: 6 });
        if (c.fine) for (let i = 0; i < 4; i++) {
          const curve = new THREE.CatmullRomCurve3(path.map((p) => new THREE.Vector3(...p)));
          const t = 0.2 + i * 0.13;
          const [p, d] = [curve.getPoint(t), curve.getTangent(t)];
          const e = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d));
          c.ring(ridge, p.toArray() as Vec, 0.04 * (1 - t) ** 0.75 + 0.003, 0.0028, [e.x, e.y, e.z]);
        }
      }
      return;
    }
    case 4: {
      // A cowboy hat: a brim curled up at the sides, a pinched crown, and a leather band with a buckle.
      c.add(surface(c.fine ? 48 : 26, c.fine ? 18 : 10, (u, v) => {
        const a = u * TAU;
        // Over the top from the crown out to the edge, and back underneath.
        const out = v < 0.5 ? v * 2 : 2 - v * 2;
        const under = v < 0.5 ? 1 : -1;
        const r = 0.11 + out * 0.19;
        const curl = 0.085 * Math.sin(a) ** 2 * out ** 2.2 - 0.03 * Math.cos(a) ** 2 * out ** 2;
        const thick = 0.0075 * Math.sqrt(Math.max(0, 1 - out ** 6));
        return [Math.sin(a) * r * (1 - 0.08 * out * Math.sin(a) ** 2), 0.098 + curl + under * thick, Math.cos(a) * r * 0.92];
      }).scale(1, 1, 1), team);
      c.add(surface(around, c.fine ? 20 : 10, (u, v) => {
        const a = u * TAU;
        const [x, z] = [Math.sin(a), Math.cos(a)];
        // Up the sides, then in across the top, which has a dent down the middle and a pinch each side at the front.
        const up = Math.min(1, v / 0.7);
        const inward = Math.max(0, Math.min(1, (v - 0.7) / 0.3));
        const r = (0.139 - 0.017 * up) * (1 - inward) ** 0.8;
        const pinch = 1 - 0.2 * up * Math.max(0, z) ** 2 * Math.abs(x) * 1.6;
        const y = 0.1 + 0.155 * up ** 0.9 + 0.018 * Math.sin(Math.min(1, inward * 2) * Math.PI / 2) - 0.055 * Math.exp(-((x * r) ** 2) / 0.0014) * Math.max(0, v - 0.55) / 0.45;
        return [x * r * pinch, y - 0.012 * z * up, z * r * 0.94];
      }), team);
      c.body(of('leather', 0x3a2a1c, 0.7), [[0.112, 0.137, 0.129], [0.117, 0.142, 0.134], [0.139, 0.1405, 0.1325], [0.144, 0.134, 0.1265]]);
      c.box(of('metal', 0xd9b23a, 0.3, 0.8), [0.139, 0.128, 0.01], [0.009, 0.036, 0.044], [0, 0, 0.05], 0.004);
      c.box(of('leather', 0x3a2a1c, 0.7), [0.142, 0.128, 0.01], [0.007, 0.02, 0.026], [0, 0, 0.05], 0.002);
      if (c.fine) for (let i = 0; i < 44; i++) {
        const a = (i / 44) * TAU;
        const curl = 0.085 * Math.sin(a) ** 2 * 0.85 - 0.03 * Math.cos(a) ** 2 * 0.86;
        c.box(trim, [Math.sin(a) * 0.287 * (1 - 0.075 * Math.sin(a) ** 2), 0.106 + curl, Math.cos(a) * 0.264], [0.0035, 0.004, 0.019], [0, a + Math.PI / 2, 0], 0.0014);
      }
      return;
    }
    case 5: {
      // A chef's hat: a pleated band under a big puffy top.
      c.add(surface(c.fine ? 72 : 28, 6, (u, v) => {
        const a = u * TAU;
        const r = 0.16 + (c.fine ? 0.0045 * Math.cos(a * 18) : 0.002 * Math.cos(a * 7));
        return [Math.sin(a) * r, 0.07 + v * 0.125, Math.cos(a) * r];
      }), team);
      c.ring(trim, [0, 0.076, 0], 0.161, 0.0075);
      c.add(surface(c.fine ? 56 : 28, c.fine ? 22 : 11, (u, v) => {
        const [a, e] = [u * TAU, v * Math.PI];
        // Seven soft lobes that gather in where they meet the band and at the top.
        const lobe = 1 + 0.085 * Math.cos(a * 7) * Math.sin(e) ** 0.7 + 0.03 * Math.sin(a * 3 + 1) * Math.sin(e);
        const r = 0.04 + Math.sin(e) * 0.158 * lobe;
        const y = 0.27 - Math.cos(e) * 0.088 - (v > 0.8 ? (v - 0.8) * 0.14 : 0);
        return [Math.sin(a) * (v > 0.98 ? 0 : r) * (v < 0.1 ? 0.8 + v * 2 : 1), y, Math.cos(a) * (v > 0.98 ? 0 : r) * (v < 0.1 ? 0.8 + v * 2 : 1)];
      }), team);
      c.turn(trim, [[0, 0.333], [0.018, 0.333], [0.017, 0.345, 0.005], [0, 0.348]]);
      return;
    }
    default: {
      // A helmet with a rolled rim and a chin strap, and goggles pushed up on it.
      shell(team, dome(0.176, 0.17, 0.181, 0.035));
      const rim: Slice[] = [[0.0, 0.172, 0.177, -0.01], [0.006, 0.1845, 0.19, -0.008], [0.03, 0.185, 0.19, -0.008], [0.042, 0.176, 0.181, -0.01]];
      c.body(trim, rim);
      c.add(surface(c.fine ? 26 : 12, c.fine ? 10 : 6, (u, v) => {
        const [x, a] = [(u - 0.5) * 0.29, v * TAU];
        const edge = Math.sqrt(Math.max(0, 1 - (x / 0.146) ** 2));
        const s = (Math.cos(a) + 1) / 2;
        return [x, 0.03 - s * 0.022 + Math.sin(a) * 0.0075, 0.185 * Math.sqrt(1 - (x / 0.2) ** 2) - 0.03 + s * (0.052 * edge + 0.02)];
      }, false), team);
      const strap = of('rubber', 0x222222, 0.6);
      c.body(strap, [[0.108, 0.158, 0.163, -0.01], [0.112, 0.1625, 0.1675, -0.01], [0.138, 0.151, 0.1555, -0.01], [0.142, 0.146, 0.1505, -0.01]]);
      for (const side of [-1, 1]) {
        const spot: Vec = [side * 0.052, 0.13, 0.135];
        const face: Vec = [1.2, side * 0.32, 0];
        c.turn(strap, [[0.04, -0.012], [0.047, -0.01, 0.004], [0.0475, 0.013, 0.004], [0.041, 0.02, 0.003], [0.037, 0.02, 0.002], [0.036, 0.01]], spot, face);
        c.turn(METAL, [[0.036, 0.016], [0.0415, 0.0205, 0.002], [0.0375, 0.023, 0.002], [0.036, 0.016]], spot, face);
        c.add(ball, of('glass', 0x6fd3ff, 0.06, 0.3, 0.12), [spot[0], spot[1] + 0.004, spot[2] + 0.013], [0.037, 0.037, 0.011], [1.2 - Math.PI / 2, side * 0.32, 0]);
        if (c.fine) c.ball(of('glass', 0xffffff, 0.05, 0, 0.5), [spot[0] - 0.012, spot[1] + 0.02, spot[2] + 0.0185], [0.009, 0.005, 0.003], [-0.35, side * 0.3, 0.5]);
        // The chin strap and its buckle, which stay put when the helmet's tipped back.
        piece('strap').sweep(of('leather', 0x4a3828, 0.75), [[side * 0.176, 0.06, 0.005], [side * 0.172, 0.01, 0.012], [side * 0.156, -0.07, 0.03], [side * 0.112, -0.135, 0.055], [0, -0.178, 0.066]], 0.0085, { flat: 0.35, up: [[side, 0, 0], [side, 0, 0], [side, -0.2, 0.1], [side, -1, 0.2], [0, -1, 0.3]], steps: 5 });
        c.ball(METAL, [side * 0.179, 0.018, 0.01], [0.006, 0.011, 0.011]);
      }
      c.box(strap, [0, 0.134, 0.155], [0.026, 0.012, 0.012], [-0.3, 0, 0], 0.004);
      piece('strap').box(METAL, [0.075, -0.158, 0.064], [0.022, 0.005, 0.024], [0.2, 0, 0.55], 0.002);
      if (c.fine) for (let i = 0; i < 10; i++) {
        const a = ((i + 0.5) / 10) * TAU;
        c.ball(METAL, onBody(rim, a, 0.018, 0.0005), [0.0055, 0.0055, 0.0055]);
      }
    }
  }
}
/** The detailed hats, but for the party hat, are pushed back off the face, so their eyes and brows show: how far they're tipped, and raised. */
const TIPPED: Record<number, [tip: number, up: number]> = { 0: [-0.3, 0.062], 1: [-0.3, 0.062], 3: [-0.3, 0.062], 4: [-0.07, 0.03], 5: [-0.07, 0.028] };
const TUFT = new THREE.SphereGeometry(1, 6, 5);

const hats = new Map<string, { name: string; made: Sculpture }[]>();

export interface HatModel {
  group: THREE.Group;
  /** Spins anything that spins. Call it every frame. */
  tick(dt: number): void;
}

/** One kind of hat's bits, made once: only the color is each person's own. */
function hatShapes(kind: number, version: Detail): { name: string; made: Sculpture }[] {
  const key = `${kind}/${version}`;
  let made = hats.get(key);
  if (!made) {
    const clays = new Map<string, Clay>();
    const piece: Piece = (name) => {
      if (!clays.has(name)) clays.set(name, new Clay(version, 0.75));
      return clays.get(name)!;
    };
    (version === 'simple' ? simpleHat : detailedHat)(piece, kind, of(HAT_STUFF[kind]!, 'team', 0.55));
    made = [...clays].map(([name, clay]) => ({ name, made: clay.build() }));
    if (version === 'full') {
      const lighter = hatShapes(kind, 'lighter');
      for (const bit of made) {
        const same = lighter.find((o) => o.name === bit.name);
        if (same) bit.made = sculptureWithShadow(bit.made, same.made);
      }
    }
    hats.set(key, made);
  }
  return made;
}

/** A silly hat in the player's color, different for each player, to hang from the middle of their head. */
export function createHat(look: number, color: string, version: Detail): HatModel {
  const kind = look % 6;
  const made = hatShapes(kind, version);
  const group = new THREE.Group();
  const seat = new THREE.Group();
  const tipped = version === 'simple' ? undefined : TIPPED[kind];
  if (tipped) {
    seat.rotation.x = tipped[0];
    seat.position.y = tipped[1];
  }
  group.add(seat);
  const team = new THREE.Color(color);
  let spinner: THREE.Mesh | null = null;
  for (const { name, made: shape } of made) {
    const mesh = lightShadow(new THREE.Mesh(tinted(shape, { team, trim: team.clone().multiplyScalar(0.62) }), clayMaterial()));
    mesh.castShadow = true;
    if (name === 'spinner') {
      mesh.position.set(...SPINNER);
      spinner = mesh;
    }
    (name === 'strap' ? group : seat).add(mesh);
  }
  return { group, tick(dt) { if (spinner) spinner.rotation.y += dt * 14; } };
}
