/**
 * The maps' surfaces: roads, paving, lawns, sand, gravel, dirt, brick walls with windows, shop fronts,
 * siding, shingles, crates, bark, leaves and boards, drawn in code when a map loads. Each is a square
 * picture that repeats without a seam, as a matching set: its color, its creases, its relief, its
 * roughness, and which parts are glass. The relief and the creases both come from one picture of how high
 * the surface is, so they always agree.
 *
 * To add one: give it a recipe in `SURFACES`. It's plain math, so the tests can run it without a
 * browser. How it's laid on the map is in facing.ts. At Low the maps have the older ones in textures.ts.
 */
import { blurred, byte, Fields, hash, step } from './materials.ts';
import type { Cladding, Noise } from './materials.ts';

type Color = readonly [red: number, green: number, blue: number];

/** One spot of a surface, for its recipe to fill in. */
export interface Spot {
  /** How high it is, 0 to 1. */
  high: number;
  /** Its color, 0 to 1, as on a screen. Most are pale, and take their color from the wall or road they're on. */
  red: number; green: number; blue: number;
  /** 0 is a mirror and 1 is chalk. */
  rough: number;
  /** 1 where it's window glass. */
  glass: number;
}

export interface SurfaceRecipe {
  /** How many pixels across its pictures are at High. Half that at Medium. */
  pixels: number;
  /** How many times it repeats for each time the old one did (see `Faces` in world.ts for how often that is). */
  times: number;
  /** How deep its relief is, as a share of its width. */
  deep: number;
  /** How bright it is on average, the same as the old one, so no map is lighter or darker for having it. Left out for walls with windows, which are drawn as they should be. */
  mean?: number;
  /** Loose ground has no pattern to keep, so it's laid in patches that melt into each other, and never looks tiled. */
  loose?: boolean;
  /**
   * What has a pattern is cut into cells, `across` and `up` its picture, which are all different, and one is
   * picked for each place on the map. `shade` is how much brighter or darker some are.
   */
  cells?: { across: number; up: number; shade: number };
  /** How much its color drifts from place to place, over tens of units: red, green and blue. */
  drift: Color;
  /** How much finer grit shows close up, 0 to 1. Only at High. */
  grit?: number;
  paint(sheet: Sheet): void;
}

const TAU = Math.PI * 2;
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const paint = (s: Spot, [red, green, blue]: Color, t = 1) => {
  s.red = mix(s.red, red, t);
  s.green = mix(s.green, green, t);
  s.blue = mix(s.blue, blue, t);
};
const gray = (s: Spot, v: number) => { s.red = s.green = s.blue = v; };
const shade = (s: Spot, by: number) => { s.red *= by; s.green *= by; s.blue *= by; };

/** What a surface is drawn on. Places on it go from 0 to 1, `u` to the right and `v` up, and wrap round its edges. */
export class Sheet {
  readonly size: number;
  readonly noise: Fields;
  readonly high: Float32Array;
  readonly color: Float32Array;
  readonly rough: Float32Array;
  readonly glass: Float32Array;
  private seed = 1;
  private spot: Spot = { high: 0, red: 0, green: 0, blue: 0, rough: 1, glass: 0 };

  constructor(size: number) {
    this.size = size;
    this.noise = new Fields(size);
    [this.high, this.rough, this.glass] = [new Float32Array(size * size), new Float32Array(size * size), new Float32Array(size * size)];
    this.color = new Float32Array(size * size * 3);
  }

  /** Quick random numbers from 0 to 1, the same every time. */
  random(): number {
    return hash(this.seed++, 7, 99);
  }

  private at(i: number, u: number, v: number, draw: (spot: Spot, u: number, v: number, noise: Noise) => void): void {
    const { spot, color } = this;
    spot.high = this.high[i]!;
    spot.red = color[i * 3]!;
    spot.green = color[i * 3 + 1]!;
    spot.blue = color[i * 3 + 2]!;
    spot.rough = this.rough[i]!;
    spot.glass = this.glass[i]!;
    draw(spot, u, v, this.noise);
    this.high[i] = spot.high;
    color[i * 3] = spot.red;
    color[i * 3 + 1] = spot.green;
    color[i * 3 + 2] = spot.blue;
    this.rough[i] = spot.rough;
    this.glass[i] = spot.glass;
  }

  /** Every spot of it. Only this has noise to draw with. */
  fill(draw: (spot: Spot, u: number, v: number, noise: Noise) => void): void {
    const { size, noise } = this;
    for (let i = 0; i < size * size; i++) {
      noise.next(i);
      this.at(i, ((i % size) + 0.5) / size, (Math.floor(i / size) + 0.5) / size, draw);
    }
  }

  /** The rectangle from (u0, v0) to (u1, v1), which mustn't cross an edge. It's told how far across and up it each spot is, 0 to 1. */
  box(u0: number, v0: number, u1: number, v1: number, draw: (spot: Spot, across: number, up: number) => void): void {
    const { size } = this;
    for (let y = Math.max(0, Math.round(v0 * size)); y < Math.min(size, Math.round(v1 * size)); y++) {
      for (let x = Math.max(0, Math.round(u0 * size)); x < Math.min(size, Math.round(u1 * size)); x++) {
        this.at(y * size + x, x, y, (spot) => draw(spot, ((x + 0.5) / size - u0) / (u1 - u0), ((y + 0.5) / size - v0) / (v1 - v0)));
      }
    }
  }

  /** An oval, `long` and `wide` from its middle to its edge and turned by `turn`, wrapping round the edges. It's told where each spot is, -1 to 1 each way. */
  oval(u: number, v: number, long: number, wide: number, turn: number, draw: (spot: Spot, along: number, across: number) => void): void {
    const { size } = this;
    const [sin, cos] = [Math.sin(turn), Math.cos(turn)];
    const [rx, ry] = [Math.hypot(long * cos, wide * sin) * size, Math.hypot(long * sin, wide * cos) * size];
    const [cx, cy] = [u * size - 0.5, v * size - 0.5];
    for (let y = Math.ceil(cy - ry); y <= cy + ry; y++) {
      for (let x = Math.ceil(cx - rx); x <= cx + rx; x++) {
        const [dx, dy] = [(x - cx) / size, (y - cy) / size];
        const along = (dx * cos + dy * sin) / long;
        const across = (dy * cos - dx * sin) / wide;
        if (along * along + across * across > 1) continue;
        this.at((((y % size) + size) % size) * size + (((x % size) + size) % size), 0, 0, (spot) => draw(spot, along, across));
      }
    }
  }
}

// --- Windows ---

const CURTAINS: Color[] = [[0.91, 0.76, 0.35], [0.85, 0.42, 0.35], [0.5, 0.69, 0.85], [0.6, 0.82, 0.54], [0.91, 0.88, 0.82], [0.79, 0.54, 0.85]];
const TOYS: Color[] = [[0.93, 0.35, 0.3], [1, 0.78, 0.25], [0.3, 0.65, 0.9], [0.45, 0.8, 0.45], [0.95, 0.6, 0.8], [0.95, 0.92, 0.85]];
type Room = 'curtains' | 'cat' | 'plant' | 'lamp' | 'blind' | 'shelves' | 'bare';

/** A pane of glass and what's behind it, because somebody lives there. The sky in it is a real reflection (see facing.ts), so only the room is drawn. */
function pane(sheet: Sheet, u0: number, v0: number, u1: number, v1: number, room: Room, seed: number): void {
  const tall = (v1 - v0) / (u1 - u0);
  const cloth = CURTAINS[seed % CURTAINS.length]!;
  sheet.box(u0, v0, u1, v1, (s, x, y) => {
    s.glass = 1;
    s.rough = 0.045;
    s.high = 0.3;
    // A dim room, lighter near its ceiling.
    paint(s, [mix(0.13, 0.33, y ** 1.5), mix(0.2, 0.46, y ** 1.5), mix(0.27, 0.55, y ** 1.5)]);
    if (y < 0.2) shade(s, 0.85);
    if (room === 'curtains') {
      // They hang in folds, drawn back a little further at the bottom.
      const edge = 0.3 - 0.09 * Math.sin(Math.PI * Math.min(1, (1 - y) * 1.1)) ** 2;
      const in0 = Math.min(x, 1 - x);
      if (in0 < edge) {
        paint(s, cloth);
        shade(s, 0.74 + 0.2 * Math.sin((in0 / edge) * TAU * 3.5) + 0.1 * y);
      }
    } else if (room === 'blind') {
      if (y > 0.42) {
        paint(s, [0.88, 0.85, 0.77]);
        shade(s, 0.72 + 0.26 * ((y * 15) % 1));
      }
    } else if (room === 'plant') {
      const [px, py] = [(x - 0.5) / 0.13, y / 0.2];
      for (let i = 0; i < 7; i++) {
        const [lx, ly] = [0.5 + 0.2 * Math.sin(i * 2.4 + seed), 0.3 + 0.13 * hash(i, seed, 3)];
        const d = Math.hypot((x - lx) / 0.12, ((y - ly) * tall) / 0.13);
        if (d < 1) paint(s, [0.2 + 0.12 * (1 - d), 0.42 + 0.3 * (1 - d), 0.2]);
      }
      if (Math.abs(px) < 0.75 + 0.25 * py && py < 1) paint(s, py > 0.8 ? [0.8, 0.46, 0.28] : [0.68, 0.37, 0.21]);
    } else if (room === 'cat') {
      // Sitting on the sill.
      const [cx, cy] = [(x - 0.42) / 0.14, (y * tall) / 0.14];
      const head = Math.hypot((x - 0.47) / 0.09, (y * tall - 0.36) / 0.09);
      const ear = (e: number) => Math.abs(x - e) < 0.03 * (1 - (y * tall - 0.42) / 0.09) && y * tall > 0.4 && y * tall < 0.51;
      if (Math.hypot(cx, cy - 1) < 1.05 || head < 1 || ear(0.41) || ear(0.53)) paint(s, [0.12, 0.12, 0.14]);
      if (Math.hypot((Math.abs(x - 0.47) - 0.035) / 0.014, (y * tall - 0.37) / 0.018) < 1) paint(s, [0.75, 0.85, 0.3]);
    } else if (room === 'lamp') {
      // The light's on.
      const glow = 1 / (1 + 9 * ((x - 0.62) ** 2 + ((y - 0.6) * tall) ** 2));
      paint(s, [1, 0.86, 0.56], 0.25 + 0.6 * glow);
      if (Math.abs(x - 0.62) < 0.17 - 0.3 * (y - 0.55) && y > 0.55 && y < 0.75) paint(s, [1, 0.95, 0.78]);
      if (Math.abs(x - 0.62) < 0.012 && y < 0.55) paint(s, [0.4, 0.3, 0.2]);
    } else if (room === 'shelves') {
      // Things for sale, on three shelves.
      const row = y * 3.3;
      const n = Math.floor(row);
      const inRow = row - n;
      if (inRow < 0.07 && n < 3) paint(s, [0.62, 0.45, 0.3]);
      else if (n < 3) {
        const col = x * 7;
        const k = Math.floor(col);
        const [high, wide] = [0.3 + 0.45 * hash(k, n, seed), 0.3 + 0.14 * hash(k, n, seed + 1)];
        if (Math.abs((col % 1) - 0.5) < wide && inRow < high) {
          paint(s, TOYS[Math.floor(hash(k, n, seed + 2) * TOYS.length)]!);
          // Dim, so nothing in a window looks like somebody's vest.
          paint(s, [0.35, 0.36, 0.4], 0.35);
          shade(s, 0.5 + 0.2 * (inRow / high));
        }
      }
    }
  });
}

/** Something flat with a raised edge: a frame, a sill or a sign. */
const slab = (sheet: Sheet, u0: number, v0: number, u1: number, v1: number, color: Color, high: number, rough = 0.75) => sheet.box(u0, v0, u1, v1, (s) => {
  paint(s, color);
  s.high = high;
  s.rough = rough;
  s.glass = 0;
});

// --- The surfaces ---

const RECIPES = {
  /** Small stones in tar, worn smoother here and there, with a tarred crack. */
  asphalt: {
    pixels: 512, times: 2, deep: 0.0055, mean: 0.611, loose: true, drift: [0.17, 0.16, 0.14], grit: 0.35,
    paint(sheet) {
      sheet.fill((s, _u, _v, n) => {
        // Two sizes of stone, so they don't line up.
        const [big, small] = [1 - n.cells(61) ** 2, 1 - n.cells(103, 1) ** 2];
        const stone = Math.max(big * n.soft(29, 29, 3) * 1.5, small * 0.8);
        s.high = 0.15 + 0.4 * stone + 0.4 * n.soft(6);
        gray(s, 0.7 + 0.13 * stone + 0.1 * (n.soft(200, 200, 2) - 0.5) + 0.13 * (n.soft(5, 5, 4) - 0.5));
        s.red *= 1 + 0.03 * (n.soft(70, 70, 5) - 0.5);
        s.rough = 0.95 - 0.2 * stone * step(0.45, 0.8, n.soft(4, 4, 6));
      });
      let [u, v] = [0.2, 0.3];
      for (let k = 0; k < 60; k++) {
        u += 0.007 + 0.006 * sheet.random();
        v += 0.011 * (sheet.random() - 0.4);
        sheet.oval(u, v, 0.009, 0.0045, 0.4, (s, a, b) => {
          const t = 1 - (a * a + b * b);
          gray(s, mix(s.red, 0.34, Math.min(1, t * 2)));
          s.rough = mix(s.rough, 0.55, t);
          s.high = mix(s.high, 0.3, t);
        });
      }
    },
  },
  /** Blades lying every way over dark earth, a few of them clover or straw. */
  grass: {
    pixels: 512, times: 2, deep: 0.02, mean: 0.585, loose: true, drift: [0.2, 0.08, -0.1], grit: 0,
    paint(sheet) {
      sheet.fill((s, _u, _v, n) => {
        gray(s, 0.5 + 0.2 * n.soft(9));
        s.high = 0.08 + 0.25 * n.soft(9);
        s.rough = 0.98;
      });
      const count = 8200;
      for (let i = 0; i < count; i++) {
        const up = i / count;
        const [long, turn] = [0.012 + 0.014 * sheet.random(), Math.PI / 2 + (sheet.random() - 0.5) * 2.2];
        const tone = 0.5 + 0.28 * up + 0.24 * (sheet.random() - 0.5);
        const kind = sheet.random();
        const color: Color = kind < 0.25 ? [tone * 1.1, tone * 1.04, tone * 0.85] : kind < 0.33 ? [tone * 0.86, tone, tone * 1.02] : [tone, tone, tone * 0.96];
        sheet.oval(sheet.random(), sheet.random(), long, 0.0021 + 0.0011 * sheet.random(), turn, (s, along, across) => {
          paint(s, color);
          // Rounded across, a little darker at its foot, and shinier than the earth.
          shade(s, 0.9 + 0.12 * along);
          s.high = 0.2 + 0.55 * up + 0.2 * (1 - across * across) + 0.08 * along;
          s.rough = 0.72 + 0.12 * (1 - up);
        });
      }
    },
  },
  /** Four square slabs, each a bit different, with sand in the joints. */
  paving: {
    pixels: 512, times: 1, deep: 0.007, mean: 0.706, cells: { across: 2, up: 2, shade: 0.13 }, drift: [0.07, 0.06, 0.05], grit: 0.5,
    paint(sheet) {
      sheet.fill((s, u, v, n) => {
        const [x, y] = [(u * 2) % 1, (v * 2) % 1];
        const edge = Math.min(x, 1 - x, y, 1 - y);
        // Its edges are worn in and out a little.
        const joint = step(0.013, 0.007, edge + 0.004 * (n.soft(40, 40, 6) - 0.5));
        const grit = 0.5 * n.soft(60, 60, 2) + 0.5 * n.soft(150, 150, 3);
        const pit = step(0.75, 0.88, n.soft(70, 70, 4));
        s.high = (0.55 + 0.22 * step(0.007, 0.03, edge) + 0.12 * (n.soft(7) - 0.5) + 0.14 * (grit - 0.5) - 0.2 * pit) * (1 - joint) + 0.2 * joint;
        gray(s, (0.87 + 0.13 * (grit - 0.5) + 0.08 * (n.soft(6, 6, 5) - 0.5) - 0.09 * pit) * (1 - joint) + 0.56 * joint);
        s.rough = 0.86 + 0.1 * (grit - 0.5) + 0.12 * joint - 0.12 * step(0.5, 0.8, n.soft(5, 5, 7));
      });
    },
  },
  /** Fine grains in ripples left by the wind. */
  sand: {
    pixels: 512, times: 2, deep: 0.011, mean: 0.782, loose: true, drift: [0.07, 0.06, 0.03], grit: 0.7,
    paint(sheet) {
      sheet.fill((s, u, v, n) => {
        const bend = 0.12 * Math.sin(u * TAU * 2) + 1.1 * (n.soft(3, 4) - 0.5);
        const t = (((v * 9 + bend) % 1) + 1) % 1;
        // Gentle on one side and steep on the other.
        const ripple = t < 0.7 ? t / 0.7 : (1 - t) / 0.3;
        const soft = ripple * ripple * (3 - 2 * ripple);
        const strength = 0.35 + 0.65 * n.soft(4, 4, 2);
        const grain = 0.5 * n.soft(128, 128, 3) + 0.5 * n.soft(250, 250, 4);
        s.high = 0.2 + 0.5 * soft * strength + 0.18 * (grain - 0.5) + 0.2 * n.soft(5, 5, 5);
        gray(s, 0.88 + 0.045 * (soft - 0.5) * strength + 0.12 * (grain - 0.5) + 0.05 * (n.soft(7, 7, 6) - 0.5));
        s.rough = 0.95 + 0.05 * (grain - 0.5);
      });
    },
  },
  /** Loose pebbles, big over small. */
  gravel: {
    pixels: 512, times: 1, deep: 0.02, mean: 0.54, loose: true, drift: [0.1, 0.08, 0.05], grit: 0.4,
    paint(sheet) {
      sheet.fill((s, _u, _v, n) => {
        const small = 1 - n.cells(70) ** 2;
        s.high = 0.3 * small;
        gray(s, 0.5 + 0.16 * small + 0.16 * (n.soft(70, 70, 2) - 0.5));
        s.rough = 0.95;
      });
      for (let i = 0; i < 2600; i++) {
        const long = 0.006 + 0.008 * sheet.random() ** 2;
        const tone = 0.58 + 0.36 * sheet.random();
        const warm = 0.05 * (sheet.random() - 0.5);
        const up = 0.25 + 0.3 * sheet.random();
        const smooth = 0.6 + 0.3 * sheet.random();
        sheet.oval(sheet.random(), sheet.random(), long, long * (0.6 + 0.35 * sheet.random()), sheet.random() * Math.PI, (s, a, b) => {
          const dome = Math.sqrt(Math.max(0, 1 - a * a - b * b));
          const high = up + 0.45 * dome * (long / 0.014);
          if (high < s.high) return;
          s.high = high;
          paint(s, [tone * (1 + warm), tone, tone * (1 - warm)]);
          shade(s, 0.78 + 0.24 * dome);
          s.rough = smooth;
        });
      }
    },
  },
  /** Bare earth: clods, a few pebbles and dry patches. */
  dirt: {
    pixels: 512, times: 1, deep: 0.017, mean: 0.604, loose: true, drift: [0.13, 0.1, 0.06], grit: 0.6,
    paint(sheet) {
      sheet.fill((s, _u, _v, n) => {
        const clod = 0.4 * n.soft(8) + 0.35 * n.soft(22, 22, 2) + 0.25 * n.soft(60, 60, 3);
        s.high = 0.1 + 0.6 * clod;
        gray(s, 0.6 + 0.34 * (clod - 0.5) + 0.14 * n.soft(5, 5, 4) + 0.1 * (n.soft(120, 120, 5) - 0.5));
        s.rough = 0.97;
      });
      for (let i = 0; i < 260; i++) {
        const long = 0.004 + 0.009 * sheet.random() ** 2;
        const tone = 0.68 + 0.25 * sheet.random();
        sheet.oval(sheet.random(), sheet.random(), long, long * 0.75, sheet.random() * Math.PI, (s, a, b) => {
          const dome = Math.sqrt(Math.max(0, 1 - a * a - b * b));
          s.high = Math.max(s.high, 0.35 + 0.5 * dome);
          gray(s, tone * (0.8 + 0.22 * dome));
          s.rough = 0.78;
        });
      }
    },
  },
  /** A brick wall, with four different windows in stone surrounds. Seven units square. */
  office: {
    pixels: 1024, times: 1, deep: 0.0032, cells: { across: 2, up: 2, shade: 0.05 }, drift: [0.09, 0.08, 0.07], grit: 0.4,
    paint(sheet) {
      sheet.fill((s, u, v, n) => {
        bricks(s, u, v, 18, 52, n);
      });
      const rooms: Room[] = ['curtains', 'cat', 'blind', 'plant'];
      rooms.forEach((room, i) => {
        const [cx, cy] = [(i % 2) / 2, Math.floor(i / 2) / 2];
        const at = (x: number) => cx + x / 512;
        const up = (y: number) => cy + (256 - y) / 512;
        const [x, y, w, h] = [58, 46, 140, 168];
        // Stone sill and lintel, then a frame, then glass.
        slab(sheet, at(x - 14), up(y + h + 16), at(x + w + 14), up(y + h + 2), [0.94, 0.93, 0.91], 1, 0.85);
        slab(sheet, at(x - 8), up(y - 2), at(x + w + 8), up(y - 14), [0.94, 0.93, 0.91], 0.95, 0.85);
        slab(sheet, at(x - 6), up(y + h + 4), at(x + w + 6), up(y - 4), [0.27, 0.27, 0.28], 0.85, 0.5);
        pane(sheet, at(x), up(y + h), at(x + w), up(y), room, i * 3 + 1);
        slab(sheet, at(x + w / 2 - 3), up(y + h), at(x + w / 2 + 3), up(y), [0.27, 0.27, 0.28], 0.8, 0.5);
        slab(sheet, at(x), up(y + h * 0.38 + 6), at(x + w), up(y + h * 0.38), [0.27, 0.27, 0.28], 0.8, 0.5);
      });
    },
  },
  /** Shop windows either side of a glass door, in smooth plaster: four shops, each seven units wide and three and a half high. */
  shop: {
    pixels: 1024, times: 0.5, deep: 0.0026, cells: { across: 2, up: 2, shade: 0.05 }, drift: [0.06, 0.05, 0.04], grit: 0.2,
    paint(sheet) {
      sheet.fill((s, _u, v, n) => {
        const grit = 0.5 * n.soft(90) + 0.5 * n.soft(200, 200, 2);
        gray(s, 0.84 + 0.06 * (n.soft(10, 10, 3) - 0.5) + 0.08 * (grit - 0.5));
        s.high = 0.6 + 0.12 * (n.soft(16, 16, 4) - 0.5) + 0.1 * (grit - 0.5);
        s.rough = 0.88 + 0.08 * (grit - 0.5);
        // The step along its foot.
        if ((v * 2) % 1 < 26 / 512) { gray(s, 0.63); s.high += 0.2; }
      });
      const rooms: [Room, Room, Room][] = [['shelves', 'bare', 'shelves'], ['plant', 'bare', 'lamp'], ['curtains', 'blind', 'shelves'], ['shelves', 'bare', 'cat']];
      rooms.forEach(([left, door, right], i) => {
        const [cx, cy] = [(i % 2) / 2, Math.floor(i / 2) / 2];
        const at = (x: number) => cx + x / 1024;
        const up = (y: number) => cy + (512 - y) / 1024;
        const dark: Color = [0.22, 0.22, 0.23];
        for (const [x, room] of [[24, left], [298, right]] as const) {
          slab(sheet, at(x - 8), up(484), at(x + 198), up(62), dark, 0.85, 0.5);
          pane(sheet, at(x), up(466), at(x + 190), up(70), room, i * 2 + (x > 200 ? 5 : 0));
        }
        slab(sheet, at(222), up(512), at(290), up(100), dark, 0.9, 0.5);
        pane(sheet, at(230), up(462), at(282), up(110), door, i);
        slab(sheet, at(272), up(352), at(278), up(330), [0.85, 0.7, 0.23], 1, 0.3);
      });
    },
  },
  /** Painted boards, each lapping over the one below, with a window and shutters: four of them, each 3.4 units square. */
  siding: {
    pixels: 1024, times: 0.5, deep: 0.0055, cells: { across: 2, up: 2, shade: 0.03 }, drift: [0.045, 0.04, 0.035], grit: 0.15,
    paint(sheet) {
      sheet.fill((s, _u, v, n) => {
        const t = (v * 32) % 1;
        const row = Math.floor(v * 32) % 16;
        const lip = step(0.13, 0.03, t);
        const fiber = 0.6 * n.soft(12, 256, 2) + 0.4 * n.soft(30, 400, 3);
        s.high = 0.45 + 0.4 * (1 - t) - 0.5 * lip + 0.06 * (fiber - 0.5);
        // No board's shade may change part way along it, where one window's cell meets another's.
        gray(s, (0.935 + 0.035 * hash(row, 3, 5) + 0.045 * (fiber - 0.5)) * (1 - 0.24 * lip));
        s.rough = 0.68 + 0.12 * (n.soft(8, 60, 4) - 0.5) + 0.2 * lip;
      });
      const rooms: Room[] = ['curtains', 'lamp', 'cat', 'plant'];
      rooms.forEach((room, i) => {
        const [cx, cy] = [(i % 2) / 2, Math.floor(i / 2) / 2];
        const at = (x: number) => cx + x / 512;
        const up = (y: number) => cy + (256 - y) / 512;
        const [x, y, w, h] = [78, 52, 100, 120];
        for (const sx of [x - 34, x + w + 8]) {
          slab(sheet, at(sx), up(y + h + 4), at(sx + 26), up(y - 4), [0.27, 0.27, 0.28], 0.95, 0.7);
          for (let k = 0; k < 8; k++) sheet.box(at(sx + 4), up(y + 10 + k * 14), at(sx + 22), up(y + 4 + k * 14), (s, _x, b) => { gray(s, 0.17 + 0.1 * b); s.high = 0.6 + 0.3 * (1 - b); });
        }
        const white: Color = [0.97, 0.97, 0.96];
        slab(sheet, at(x - 8), up(y + h + 8), at(x + w + 8), up(y - 8), white, 1, 0.6);
        pane(sheet, at(x), up(y + h), at(x + w), up(y), room, i * 2 + 1);
        slab(sheet, at(x + w / 2 - 3), up(y + h), at(x + w / 2 + 3), up(y), white, 0.9, 0.6);
        slab(sheet, at(x), up(y + h / 2 + 3), at(x + w), up(y + h / 2 - 3), white, 0.9, 0.6);
        slab(sheet, at(x - 12), up(y + h + 14), at(x + w + 12), up(y + h + 6), white, 1, 0.6);
      });
    },
  },
  /** Rows of shingles, each lapping over the row below, with a sandy face. */
  shingles: {
    pixels: 512, times: 0.5, deep: 0.013, mean: 0.534, drift: [0.12, 0.1, 0.09], grit: 0.6,
    paint(sheet) {
      sheet.fill((s, u, v, n) => {
        const [rows, columns] = [20, 16];
        const row = Math.floor(v * rows);
        const t = (v * rows) % 1;
        const x = u * columns + (row % 2) * 0.5;
        const column = Math.floor(x) % columns;
        const side = Math.min(x % 1, 1 - (x % 1));
        const gap = step(0.045, 0.015, side);
        const own = hash(column, row, 12);
        const lip = step(0.14, 0.05, t + 0.1 * (hash(column, row, 13) - 0.5));
        const grit = 0.5 * n.soft(128, 128, 2) + 0.5 * n.soft(256, 256, 3);
        s.high = (0.42 + 0.42 * (1 - t) + 0.1 * (own - 0.5) + 0.12 * (grit - 0.5)) * (1 - 0.8 * Math.max(gap, lip));
        gray(s, (0.68 + 0.27 * own + 0.18 * (grit - 0.5)) * (1 - 0.42 * Math.max(gap, lip * 0.9)));
        s.rough = 0.93 + 0.08 * (grit - 0.5);
      });
    },
  },
  /** One side of a crate: boards in a frame, a brace across, and nails. */
  crate: {
    pixels: 256, times: 1, deep: 0.03, drift: [0.05, 0.04, 0.03], grit: 0,
    paint(sheet) {
      sheet.fill((s, u, v, n) => {
        const w = 1 / 12.8;
        const frame = Math.min(u, 1 - u, v, 1 - v) < w;
        const brace = !frame && Math.abs(u + v - 1) < 0.044;
        const upright = frame && Math.min(u, 1 - u) < Math.min(v, 1 - v);
        const fiber = upright ? 0.6 * n.soft(48, 4, 2) + 0.4 * n.soft(110, 9, 3) : 0.6 * n.soft(4, 48, 2) + 0.4 * n.soft(9, 110, 3);
        const board = Math.floor(v * 4);
        const gap = !frame && !brace ? step(0.035, 0.012, Math.min((v * 4) % 1, 1 - ((v * 4) % 1))) : 0;
        const inner = Math.min(Math.abs(Math.min(u, 1 - u, v, 1 - v) - w), brace || frame ? 1 : Math.abs(Math.abs(u + v - 1) - 0.044));
        if (frame || brace) paint(s, [0.56, 0.4, 0.23]);
        else paint(s, [0.84 + 0.1 * hash(board, 1, 2), 0.66 + 0.09 * hash(board, 1, 2), 0.44 + 0.07 * hash(board, 1, 2)]);
        shade(s, (1 + 0.26 * (fiber - 0.5)) * (1 - 0.55 * gap) * (1 - 0.3 * step(0.02, 0, inner)));
        s.high = (frame ? 0.9 : brace ? 0.8 : 0.45 * (1 - gap)) + 0.08 * (fiber - 0.5);
        s.rough = 0.84 + 0.12 * (fiber - 0.5);
      });
      for (const u of [0.04, 0.96]) for (const v of [0.04, 0.96]) sheet.oval(u, v, 0.02, 0.02, 0, (s, a, b) => {
        gray(s, 0.42 + 0.1 * (1 - a * a - b * b));
        s.high = 0.94 + 0.06 * (1 - a * a - b * b);
        s.rough = 0.4;
      });
    },
  },
  /** Ridges and furrows, up the trunk. */
  bark: {
    pixels: 256, times: 1, deep: 0.075, mean: 0.473, drift: [0.08, 0.07, 0.05], grit: 0,
    paint(sheet) {
      sheet.fill((s, _u, _v, n) => {
        const ridge = 1 - Math.abs(2 * n.soft(11, 3) - 1);
        const furrow = step(0.5, 0.95, ridge);
        const fine = 0.6 * n.soft(34, 8, 2) + 0.4 * n.soft(64, 24, 3);
        s.high = 0.75 - 0.6 * furrow + 0.3 * (fine - 0.5);
        gray(s, 0.8 - 0.3 * furrow + 0.3 * (fine - 0.5));
        s.rough = 0.86 + 0.12 * furrow + 0.1 * (fine - 0.5);
      });
    },
  },
  /** Lots of small leaves, one over another, with a waxy shine. */
  leaves: {
    pixels: 256, times: 1, deep: 0.05, mean: 0.522, loose: true, drift: [0.12, 0.06, -0.04], grit: 0,
    paint(sheet) {
      sheet.fill((s) => { gray(s, 0.42); s.high = 0.05; s.rough = 0.95; });
      const count = 1500;
      for (let i = 0; i < count; i++) {
        const up = i / count;
        const tone = 0.52 + 0.3 * up + 0.2 * (sheet.random() - 0.5);
        const long = 0.018 + 0.014 * sheet.random();
        sheet.oval(sheet.random(), sheet.random(), long, long * 0.5, sheet.random() * TAU, (s, along, across) => {
          paint(s, [tone * (1 + 0.05 * along), tone, tone * 0.95]);
          // Folded down the middle.
          shade(s, 0.86 + 0.18 * Math.min(1, Math.abs(across) * 1.6));
          s.high = 0.15 + 0.6 * up + 0.16 * Math.abs(across) + 0.06 * along;
          s.rough = 0.62;
        });
      }
    },
  },
  /** Eight upright boards, nailed top and bottom. Two units square. */
  boards: {
    pixels: 512, times: 1, deep: 0.016, mean: 0.679, cells: { across: 8, up: 1, shade: 0.14 }, drift: [0.07, 0.06, 0.05], grit: 0.2,
    paint(sheet) {
      sheet.fill((s, u, _v, n) => {
        const board = Math.floor(u * 8);
        const x = (u * 8) % 1;
        const edge = Math.min(x, 1 - x);
        const gap = step(0.045, 0.02, edge);
        const bend = 0.9 * (n.soft(8, 3, 2) - 0.5);
        const ring = step(0.55, 1, 0.5 + 0.5 * Math.sin((x * 2.6 + bend + board * 0.37) * TAU));
        const fiber = 0.6 * n.soft(128, 6, 3) + 0.4 * n.soft(250, 14, 4);
        s.high = (0.66 + 0.12 * step(0.02, 0.09, edge) - 0.1 * ring + 0.2 * (fiber - 0.5)) * (1 - 0.8 * gap);
        gray(s, (0.84 + 0.12 * (hash(board, 5, 17) - 0.5) - 0.11 * ring + 0.2 * (fiber - 0.5)) * (1 - 0.5 * gap));
        s.rough = 0.88 + 0.12 * (fiber - 0.5);
      });
      for (let i = 0; i < 8; i++) for (const v of [0.08, 0.92]) sheet.oval((i + 0.5) / 8, v, 0.009, 0.009, 0, (s, a, b) => {
        gray(s, 0.32 + 0.12 * (1 - a * a - b * b));
        s.high = 0.72 + 0.2 * (1 - a * a - b * b);
        s.rough = 0.45;
      });
    },
  },
} satisfies Record<string, SurfaceRecipe>;

/** Bricks in rows, every other row half a brick along, `across` and `rows` of them in the picture. */
function bricks(s: Spot, u: number, v: number, across: number, rows: number, n: Noise): void {
  const row = Math.floor(v * rows);
  const half = row % 2;
  const x = u * across + half * 0.5;
  const y = (v * rows) % 1;
  const column = Math.floor(x) % (across / 2);
  // A brick that crosses from one cell to the next is the same in all of them, so it matches whichever is picked.
  const own = half && column === 0 ? hash(row % (rows / 2), 1, 8) : hash(Math.floor(x), row, 9);
  const edge = Math.min(Math.min(x % 1, 1 - (x % 1)) * 2.7, y, 1 - y);
  const mortar = step(0.14, 0.05, edge + 0.05 * (n.soft(120, 120, 5) - 0.5));
  const grit = 0.5 * n.soft(150, 150, 2) + 0.5 * n.soft(320, 320, 3);
  s.high = (0.55 + 0.12 * step(0.06, 0.3, edge) + 0.12 * (own - 0.5) + 0.14 * (grit - 0.5)) * (1 - mortar) + 0.22 * mortar;
  const tone = (0.86 + 0.15 * (own - 0.5) + 0.14 * (grit - 0.5)) * (1 - mortar) + 0.86 * mortar;
  paint(s, [tone, tone * (1 - 0.03 * own), tone * (1 - 0.05 * own)]);
  s.rough = 0.9 + 0.08 * (grit - 0.5);
}

export type SurfaceName = keyof typeof RECIPES;
export const SURFACES: Record<SurfaceName, SurfaceRecipe> = RECIPES;
export const SURFACE_NAMES = Object.keys(RECIPES) as SurfaceName[];

// --- Making the pictures ---

/** One surface's pictures, `size` pixels across, with four numbers from 0 to 255 for every pixel. The first row is the bottom. */
export interface SurfacePictures {
  size: number;
  /** Its color, and its creases (255 is none). */
  tint: Uint8Array;
  /** Which way it leans (across, up: 128 is flat), its roughness, and what's glass. */
  relief: Uint8Array;
  /** How high it is. Only used for making the others. */
  height: Float32Array;
}

export const toLinear = (v: number) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
export const toScreen = (v: number) => (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055);

export const surfacePictures = (name: SurfaceName, size = SURFACES[name].pixels): SurfacePictures => picturesOf(SURFACES[name], size);

/** Any recipe's pictures. The big hills have their own (bumps.ts). */
export function picturesOf(recipe: Pick<SurfaceRecipe, 'paint' | 'deep' | 'mean'>, size: number): SurfacePictures {
  const sheet = new Sheet(size);
  recipe.paint(sheet);
  const { high, color, rough, glass } = sheet;
  const count = size * size;
  const [tint, relief] = [new Uint8Array(count * 4), new Uint8Array(count * 4)];
  let share = 1;
  const round = blurred(high, size, Math.max(1, Math.round(size / 64)));
  const strength = Math.min(1.6, 110 * recipe.deep);
  const creaseAt = (i: number) => 1 - Math.min(0.7, strength * Math.max(0, round[i]! - high[i]!));
  if (recipe.mean !== undefined) {
    let sum = 0;
    for (let i = 0; i < count * 3; i += 5) sum += toLinear(Math.min(1, Math.max(0, color[i]!)));
    // The creases take some of its light, so its color makes up for that.
    let light = 0;
    for (let i = 0; i < count; i += 5) light += 0.5 + 0.5 * creaseAt(i);
    share = recipe.mean / (sum / Math.ceil((count * 3) / 5)) / (light / Math.ceil(count / 5));
  }
  // Brightening it is the same sum for every shade, so it's looked up.
  const shades = Uint8Array.from({ length: 1025 }, (_, i) => byte(255 * toScreen(Math.min(1, toLinear(i / 1024) * share))));
  const slope = 0.5 * size * recipe.deep;
  for (let y = 0; y < size; y++) {
    const [row, below, above] = [y * size, ((y + size - 1) % size) * size, ((y + 1) % size) * size];
    for (let x = 0; x < size; x++) {
      const i = row + x;
      for (let k = 0; k < 3; k++) tint[i * 4 + k] = shades[Math.max(0, Math.min(1024, Math.round(color[i * 3 + k]! * 1024)))]!;
      tint[i * 4 + 3] = byte(255 * creaseAt(i));
      const across = (high[row + (x === 0 ? size - 1 : x - 1)]! - high[row + (x === size - 1 ? 0 : x + 1)]!) * slope;
      const up = (high[below + x]! - high[above + x]!) * slope;
      const long = Math.sqrt(across * across + up * up + 1);
      relief[i * 4] = byte(128 + (across / long) * 127);
      relief[i * 4 + 1] = byte(128 + (up / long) * 127);
      relief[i * 4 + 2] = byte(rough[i]! * 255);
      relief[i * 4 + 3] = byte(glass[i]! * 255);
    }
  }
  return { size, tint, relief, height: high };
}

/** Soft blotches that repeat, four different kinds at once: how the color and shine of everything drifts from place to place. */
export function driftPicture(size = 128): Uint8Array {
  const noise = new Fields(size);
  const out = new Uint8Array(size * size * 4);
  for (let i = 0; i < size * size; i++) {
    noise.next(i);
    out[i * 4] = byte(255 * (0.75 * noise.soft(9) + 0.25 * noise.soft(20, 20, 2)));
    out[i * 4 + 1] = byte(255 * step(0.15, 0.85, 0.5 * noise.soft(4, 4, 3) + 0.32 * noise.soft(9, 9, 4) + 0.18 * noise.soft(24, 24, 5)));
    out[i * 4 + 2] = byte(255 * (0.6 * noise.soft(7, 7, 6) + 0.4 * noise.soft(18, 18, 7)));
    out[i * 4 + 3] = 255;
  }
  return out;
}

// --- How much of it each quality level gets ---

/** How many pixels across a surface's pictures are. */
export const surfaceSize = (name: SurfaceName, cladding: Exclude<Cladding, 'none'>): number => SURFACES[name].pixels / (cladding === 'full' ? 1 : 2);

/** How much graphics memory these take, in bytes, with the smaller copies the card makes of them for further off. */
export function surfaceBytes(names: Iterable<SurfaceName>, cladding: Cladding): number {
  let pixels = 0;
  if (cladding !== 'none') for (const name of names) pixels += surfaceSize(name, cladding) ** 2;
  return Math.round(pixels * 4 * 2 * (4 / 3));
}
