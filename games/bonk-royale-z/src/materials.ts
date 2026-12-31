/**
 * The materials: what people, weapons, hats, parachutes, pickups, creatures, vehicles, the events' pieces
 * and the maps' high-poly things are made of, drawn in code when the game loads. (The maps' flat surfaces, such as roads and walls, are in surfaces.ts.) Each one is a small square of surface that repeats without a seam, as a matching set of
 * pictures: its color variation, its creases, its relief, its roughness and its bare metal. The
 * relief and the creases both come from one picture of how high the surface is, so they always agree.
 *
 * To add one: give it a name and a recipe in `DRAWN`, and use the name in an `of` (sculpt.ts).
 * One that only differs in size, shine or wear can share another's pictures instead (`like`).
 * It's plain math, so the tests can run it without a browser. How it's laid on a model is in cladding.ts.
 */

/** One spot of a material, for its recipe to fill in. */
interface Spot {
  /** How high it is, 0 to 1. */
  high: number;
  /** What the color is multiplied by: 1 is no change, 2 the most. */
  red: number; green: number; blue: number;
  /** What the coat's roughness is multiplied by: 1 is no change, 2 the most. */
  rough: number;
  /** How much of it is bare metal, 0 to 1. */
  metal: number;
}

/** Repeating noise to draw with, at one spot: how many blotches there are across and along. The same numbers are the same noise. */
export interface Noise {
  /** Soft blotches, 0 to 1. */
  soft(across: number, along?: number, seed?: number): number;
  /** Round cells, like pebbles: 0 in the middle of one, up to about 1 where two meet. */
  cells(across: number, seed?: number): number;
}

export interface Recipe {
  /** How wide one square of it is on a model, in units. */
  wide: number;
  /** How deep its relief is, as a share of that width. */
  deep: number;
  /** Fills in the spot `u` across and `v` along, each 0 to 1. The grain, if it has one, runs across. */
  draw(spot: Spot, u: number, v: number, noise: Noise): void;
  /** Whether it has a grain, which runs the longest way along each bit of a model. */
  grain?: boolean;
  /** How metal its bare metal is, if it's metal all through. */
  metal?: number;
  /** Whether its bare metal is steel, showing through a coat of paint. The rest of it is as metal as its coat says. */
  painted?: boolean;
  /** A soft shine round its edges, as fuzzy cloth has, 0 to 1. Only at High. */
  sheen?: number;
  /** How much sharp edges wear, 0 to 1, and how much paler and rougher that makes them (under 1 is darker or smoother). Only at High. */
  worn?: number; wornPale?: number; wornRough?: number;
  /** How much dried mud there is on it near the ground, 0 to 1. Only at High. */
  mud?: number;
  /** How thick a coat of clear varnish it has over it, 0 to 1, as car paint does. Only at High. */
  clear?: number;
  /** How much it reflects seen straight on, if that's more than most things do (0.04). Only at High. */
  mirror?: number;
  /** How much of its relief shows, 0 to 1. All of it if it's left out. */
  bump?: number;
  /** Whose pictures it uses, if they aren't its own (see `like`). */
  like?: string;
}

const TAU = Math.PI * 2;
export const step = (from: number, to: number, n: number) => {
  const t = Math.max(0, Math.min(1, (n - from) / (to - from)));
  return t * t * (3 - 2 * t);
};
const shade = (s: Spot, by: number) => { s.red *= by; s.green *= by; s.blue *= by; };

/** Threads going over and under each other, `n` each way: how high the one on top is, 0 to 1. */
function weave(u: number, v: number, n: number): number {
  const [x, y] = [u * n, v * n];
  const over = (Math.floor(x) + Math.floor(y)) % 2 === 0;
  const across = Math.sin((x % 1) * Math.PI);
  const along = Math.sin((y % 1) * Math.PI);
  return over ? Math.sqrt(along) * (0.45 + 0.55 * across) : Math.sqrt(across) * (0.45 + 0.55 * along);
}

/** Fine scratches along the grain: 0 for most of it, up to 1 in one. */
const scratches = (n: Noise, seed: number) => step(0.8, 0.95, n.soft(5, 170, seed)) * step(0.42, 0.7, n.soft(6, 9, seed + 1));

const DRAWN = {
  /** Smooth and a little soft, with faint pores, pinker in places, and a few freckles. */
  skin: {
    wide: 0.16, deep: 0.0022, sheen: 0.18,
    draw(s, _u, _v, n) {
      const pores = n.soft(120, 120, 3);
      const blotch = n.soft(7) - 0.5;
      const freckle = step(0.78, 0.92, n.soft(34, 34, 5)) * step(0.45, 0.75, n.soft(5, 5, 6));
      s.high = 0.5 + 0.35 * (n.soft(9, 9, 2) - 0.5) + 0.22 * (pores - 0.5);
      shade(s, 1 + 0.05 * blotch);
      s.red *= 1 + 0.05 * blotch;
      s.green *= 1 - 0.14 * freckle;
      s.blue *= 1 - 0.2 * freckle;
      s.rough = 0.92 + 0.35 * (n.soft(11, 11, 4) - 0.5) + 0.12 * pores;
    },
  },
  /** Woven cotton, a little crumpled: shirts, trousers and sleeves. */
  cloth: {
    wide: 0.2, deep: 0.034, sheen: 0.55, worn: 0.35, wornPale: 1.25, wornRough: 1,
    draw(s, u, v, n) {
      const thread = weave(u, v, 46);
      const crumple = 0.65 * n.soft(5, 7) + 0.35 * n.soft(13, 11, 2);
      s.high = 0.7 * crumple + 0.11 * thread + 0.05 * n.soft(46, 46, 3);
      shade(s, 0.89 + 0.1 * thread + 0.12 * (n.soft(4, 6, 4) - 0.5) + 0.14 * (n.soft(46, 6, 5) - 0.5));
      s.rough = 1.06 + 0.1 * (n.soft(10) - 0.5);
    },
  },
  /** Padded cloth, stitched down in diamonds: the vest. */
  quilt: {
    wide: 0.176, deep: 0.085, sheen: 0.5, worn: 0.3, wornPale: 1.2, wornRough: 1,
    draw(s, u, v, n) {
      // Two sets of seams, crossing.
      const [a, b] = [(u + v) * 4, (u - v) * 4 + 4];
      const seam = (t: number) => Math.abs(Math.sin(t * Math.PI));
      const puff = Math.min(seam(a), seam(b));
      const pad = Math.sqrt(1 - (1 - puff) ** 2);
      // A stitch, then a gap.
      const near = seam(a) < seam(b) ? b : a;
      const stitch = step(0.09, 0.03, puff) * step(-0.2, 0.25, Math.sin(near * 6 * TAU));
      const thread = weave(u, v, 58);
      s.high = 0.82 * pad + 0.09 * (n.soft(16) - 0.5) * pad + 0.05 * thread + 0.24 * stitch;
      shade(s, (0.86 + 0.14 * step(0, 0.35, puff)) * (0.95 + 0.09 * thread) + 0.3 * stitch);
      s.rough = 0.98 + 0.14 * (n.soft(8) - 0.5) + 0.12 * (1 - pad);
    },
  },
  /** Thick, coarse and matte: backpacks, pouches and the rolled-up mat. */
  canvas: {
    wide: 0.2, deep: 0.04, sheen: 0.2, worn: 0.7, wornPale: 1.45, wornRough: 1.05,
    draw(s, u, v, n) {
      const thread = weave(u, v, 30);
      const slub = n.soft(30, 5, 2) + n.soft(5, 30, 3) - 1;
      s.high = 0.28 * thread + 0.46 * n.soft(5) + 0.14 * slub + 0.06;
      shade(s, 0.84 + 0.17 * thread + 0.2 * slub + 0.2 * (n.soft(6, 6, 4) - 0.5));
      s.rough = 1.1 + 0.08 * slub;
    },
  },
  /** Ribbed nylon tape, its ribs along the grain: belts and straps. */
  webbing: {
    wide: 0.1, deep: 0.03, grain: true, sheen: 0.12, worn: 0.4, wornPale: 1.5, wornRough: 1.1,
    draw(s, u, v, n) {
      const rib = Math.abs(Math.sin(v * 12 * Math.PI));
      const twill = 0.5 + 0.5 * Math.sin((u * 24 + Math.floor(v * 12) * 0.5) * TAU);
      s.high = 0.6 * Math.sqrt(rib) + 0.25 * twill * rib + 0.1 * n.soft(12);
      shade(s, 0.78 + 0.26 * rib + 0.1 * twill + 0.12 * (n.soft(9, 9, 2) - 0.5));
      s.rough = 0.9 + 0.18 * (1 - rib) + 0.1 * (n.soft(20) - 0.5);
    },
  },
  /** Pebbled hide with soft creases: gloves, bands and patches. */
  leather: {
    wide: 0.13, deep: 0.034, worn: 0.8, wornPale: 1.7, wornRough: 1.12,
    draw(s, _u, _v, n) {
      const pebble = 1 - n.cells(21) ** 2;
      const crease = step(0.09, 0, Math.abs(n.soft(5, 4) - 0.5)) * step(0.35, 0.6, n.soft(4, 4, 7));
      s.high = 0.42 * pebble + 0.36 * n.soft(6, 6, 2) + 0.16 - 0.3 * crease;
      shade(s, 0.84 + 0.18 * pebble + 0.3 * (n.soft(5, 5, 3) - 0.5) - 0.16 * crease);
      s.rough = 0.72 + 0.36 * (1 - pebble) + 0.34 * n.soft(7, 7, 4) + 0.1 * crease;
    },
  },
  /** Boot leather: smoother, scuffed pale at the toes and edges, with mud near the ground. */
  boot: {
    wide: 0.17, deep: 0.02, worn: 1, wornPale: 2, wornRough: 1.5, mud: 0.75,
    draw(s, _u, _v, n) {
      const pebble = 1 - n.cells(36) ** 2;
      const crease = step(0.07, 0, Math.abs(n.soft(4, 7) - 0.5));
      const scuff = step(0.6, 0.78, n.soft(9, 26, 5)) * step(0.4, 0.65, n.soft(5, 5, 6));
      s.high = 0.24 * pebble + 0.4 * n.soft(5, 5, 2) + 0.22 - 0.24 * crease - 0.06 * scuff;
      shade(s, (0.9 + 0.12 * pebble + 0.2 * (n.soft(4, 4, 3) - 0.5) - 0.14 * crease) * (1 + 0.55 * scuff));
      s.rough = 0.56 + 0.2 * (1 - pebble) + 0.3 * n.soft(6, 6, 4) + 0.55 * scuff;
    },
  },
  /** Dull black grip, dimpled, and rubbed smooth where it's held. */
  rubber: {
    wide: 0.066, deep: 0.024, worn: 0.8, wornPale: 1.5, wornRough: 0.55,
    draw(s, u, v, n) {
      const [x, y] = [u * 18, v * 18 + (Math.floor(u * 18) % 2) * 0.5];
      const dot = step(0.44, 0.2, Math.hypot((x % 1) - 0.5, (y % 1) - 0.5));
      const rubbed = step(0.5, 0.76, n.soft(4));
      s.high = 0.2 + 0.55 * dot * (1 - 0.6 * rubbed) + 0.14 * n.soft(40);
      shade(s, 0.92 + 0.14 * dot + 0.22 * rubbed + 0.12 * (n.soft(8, 8, 2) - 0.5));
      s.rough = 1.08 - 0.42 * rubbed - 0.05 * dot;
    },
  },
  /** Bright, smooth and shiny, with hair-thin scratches: toys, tips, buttons and googly eyes. */
  plastic: {
    wide: 0.16, deep: 0.003, worn: 0.3, wornPale: 1.15, wornRough: 1.4,
    draw(s, _u, _v, n) {
      const scratch = scratches(n, 3) * 0.6;
      s.high = 0.6 + 0.5 * (n.soft(11) - 0.5) - 0.25 * scratch;
      shade(s, 1 + 0.03 * (n.soft(5, 5, 2) - 0.5) + 0.05 * scratch);
      s.rough = 0.62 + 0.24 * n.soft(6, 6, 5) + 0.7 * scratch;
    },
  },
  /** Brushed metal, scratched and a little grubby: barrels, bolts, buckles and blades. */
  metal: {
    wide: 0.17, deep: 0.005, grain: true, metal: 0.95, worn: 1, wornPale: 1.75, wornRough: 0.6,
    draw(s, _u, _v, n) {
      const brush = n.soft(4, 128) * 0.6 + n.soft(9, 200, 2) * 0.4;
      const scratch = scratches(n, 5);
      const grime = step(0.52, 0.82, n.soft(5, 6, 8) * 0.7 + n.soft(22, 22, 9) * 0.3);
      s.high = 0.5 + 0.42 * (brush - 0.5) - 0.4 * scratch + 0.08 * (n.soft(6) - 0.5);
      shade(s, (0.96 + 0.2 * (brush - 0.5) + 0.35 * scratch) * (1 - 0.28 * grime));
      s.rough = 0.82 + 0.85 * (brush - 0.5) + 0.6 * grime - 0.15 * scratch + 0.4 * (n.soft(7, 7, 4) - 0.4);
      s.metal = 1 - 0.55 * grime;
    },
  },
  /** Dark gunmetal, finely grained, with bright steel showing where its edges are rubbed: the bodies of guns. */
  gunmetal: {
    wide: 0.15, deep: 0.004, grain: true, painted: true, worn: 0.85,
    draw(s, _u, _v, n) {
      const grit = 0.6 * n.soft(70) + 0.4 * n.soft(120, 120, 2);
      const scratch = scratches(n, 5);
      const smudge = n.soft(6, 5, 3);
      s.high = 0.5 + 0.35 * (grit - 0.5) + 0.12 * (n.soft(7, 40, 6) - 0.5) - 0.25 * scratch;
      shade(s, 0.92 + 0.22 * (grit - 0.5) + 0.26 * (smudge - 0.5));
      s.rough = 0.8 + 0.4 * smudge + 0.25 * (grit - 0.5);
      s.metal = 0.22 * scratch;
    },
  },
  /** Painted metal, chipped down to steel in places, and most at its edges: tanks and tubes. */
  paint: {
    wide: 0.24, deep: 0.008, painted: true, worn: 1,
    draw(s, _u, _v, n) {
      const chip = step(0.785, 0.805, n.soft(9) * 0.62 + n.soft(30, 30, 2) * 0.38);
      const peel = n.soft(34, 34, 4);
      const scratch = scratches(n, 11);
      s.high = 0.68 + 0.12 * (peel - 0.5) - 0.5 * chip - 0.1 * scratch;
      shade(s, 1 + 0.1 * (n.soft(4, 4, 6) - 0.5) + 0.12 * scratch);
      s.rough = 0.78 + 0.34 * n.soft(6, 6, 5) + 0.3 * scratch;
      s.metal = chip;
    },
  },
  /** Varnished planks of grain with a knot here and there: stocks and handles. */
  wood: {
    wide: 0.21, deep: 0.014, grain: true, worn: 0.9, wornPale: 1.35, wornRough: 1.5,
    draw(s, _u, v, n) {
      const bend = 1.5 * (n.soft(2, 4) - 0.5) + 0.35 * (n.soft(5, 7, 2) - 0.5);
      const ring = 0.5 + 0.5 * Math.sin((v * 9 + bend) * TAU);
      const line = step(0.55, 1, ring);
      const pore = step(0.68, 0.9, n.soft(9, 140, 3));
      s.high = 0.72 - 0.26 * line - 0.36 * pore + 0.05 * (n.soft(3, 60, 4) - 0.5);
      const dark = 0.32 * line + 0.3 * pore;
      shade(s, 1.12 - dark + 0.16 * (n.soft(3, 40, 4) - 0.5));
      s.blue *= 1 - 0.18 * line;
      s.green *= 1 - 0.06 * line;
      s.rough = 0.78 + 0.35 * line + 0.4 * pore;
    },
  },
  /** Strands, lying along the grain: hair and brows. */
  hair: {
    wide: 0.12, deep: 0.05, grain: true, sheen: 0.25,
    draw(s, _u, _v, n) {
      const strand = 0.6 * n.soft(3, 38) + 0.4 * n.soft(4, 100, 2);
      s.high = 0.1 + 0.8 * strand;
      shade(s, 0.62 + 0.76 * strand);
      s.rough = 0.7 + 0.35 * (1 - strand);
    },
  },
  /** Pressed wool, soft and fuzzy: hats and pompoms. */
  felt: {
    wide: 0.18, deep: 0.022, sheen: 0.9, worn: 0.3, wornPale: 1.2, wornRough: 1,
    draw(s, _u, _v, n) {
      const fluff = 0.4 * n.soft(24) + 0.35 * n.soft(60, 60, 2) + 0.25 * n.soft(110, 110, 3);
      s.high = 0.3 + 0.5 * fluff;
      shade(s, 0.82 + 0.36 * fluff + 0.1 * (n.soft(5, 5, 4) - 0.5));
      s.rough = 1.15 + 0.1 * (fluff - 0.5);
    },
  },
  /** Thin nylon with stronger threads crossing it in squares: parachutes. */
  ripstop: {
    wide: 0.6, deep: 0.007, sheen: 0.35,
    draw(s, u, v, n) {
      const line = (t: number) => step(0.07, 0.03, Math.abs(((t * 12) % 1) - 0.5));
      const grid = Math.max(line(u), line(v));
      const rumple = 0.6 * n.soft(5) + 0.4 * n.soft(12, 12, 2);
      s.high = 0.7 * rumple + 0.24 * grid;
      shade(s, 1 + 0.12 * (rumple - 0.5) - 0.13 * grid);
      s.rough = 0.8 + 0.3 * grid + 0.2 * (n.soft(8, 8, 3) - 0.5);
    },
  },
  /** Clear and very shiny, with a few faint smears: lenses, goggles and bottles. */
  glass: {
    wide: 0.16, deep: 0.001, mirror: 0.2,
    draw(s, _u, _v, n) {
      const smear = step(0.6, 0.85, n.soft(5, 12));
      s.high = 0.5 + 0.2 * (n.soft(6) - 0.5);
      shade(s, 1 + 0.02 * smear);
      s.rough = 0.7 + 1.1 * smear;
    },
  },
  /** Sawn boards, bare or painted over: crates, doors, window frames, shutters, posts and slats. */
  timber: {
    wide: 0.9, deep: 0.006, grain: true, worn: 0.5, wornPale: 1.3, wornRough: 1.05,
    draw(s, _u, v, n) {
      const bend = 1.3 * (n.soft(2, 5) - 0.5) + 0.3 * (n.soft(6, 9, 2) - 0.5);
      const ring = 0.5 + 0.5 * Math.sin((v * 13 + bend) * TAU);
      const line = step(0.6, 1, ring);
      const fiber = 0.6 * n.soft(6, 90, 3) + 0.4 * n.soft(12, 200, 4);
      const split = step(0.8, 0.92, n.soft(4, 70, 7)) * step(0.45, 0.7, n.soft(3, 6, 8));
      s.high = 0.6 + 0.3 * (fiber - 0.5) - 0.16 * line - 0.5 * split;
      shade(s, 1.05 - 0.17 * line + 0.26 * (fiber - 0.5) + 0.16 * (n.soft(3, 7, 5) - 0.5) - 0.3 * split);
      s.blue *= 1 - 0.06 * line;
      s.rough = 1 + 0.2 * (fiber - 0.5) + 0.08 * line;
    },
  },
  /** Weathered stone, pitted and speckled, with a few hairline cracks: rocks, ledges, steps, chimneys and rims. */
  stone: {
    wide: 1.5, deep: 0.02, worn: 0.35, wornPale: 1.2, wornRough: 1,
    draw(s, _u, _v, n) {
      const lump = 0.6 * n.soft(5) + 0.4 * n.soft(13, 13, 2);
      const grit = 0.55 * n.soft(48, 48, 3) + 0.45 * n.soft(110, 110, 4);
      const pit = step(0.72, 0.86, n.soft(34, 34, 5));
      const crack = step(0.022, 0, Math.abs(n.soft(4, 4, 6) - 0.5)) * step(0.5, 0.68, n.soft(5, 5, 7));
      s.high = 0.25 + 0.5 * lump + 0.2 * (grit - 0.5) - 0.2 * pit - 0.3 * crack;
      shade(s, 1 + 0.2 * (lump - 0.5) + 0.26 * (grit - 0.5) - 0.12 * pit - 0.22 * crack);
      s.blue *= 1 - 0.05 * (n.soft(4, 4, 8) - 0.5);
      s.rough = 1 + 0.14 * (grit - 0.5);
    },
  },
  /** Tree bark: plates and deep furrows along the trunk. */
  bark: {
    wide: 0.8, deep: 0.06, grain: true,
    draw(s, _u, _v, n) {
      const ridge = 1 - Math.abs(2 * n.soft(4, 15) - 1);
      const fine = 0.6 * n.soft(9, 44, 2) + 0.4 * n.soft(26, 80, 3);
      const furrow = step(0.55, 0.95, ridge);
      s.high = 0.75 - 0.6 * furrow + 0.3 * (fine - 0.5);
      shade(s, 1.05 - 0.4 * furrow + 0.45 * (fine - 0.5));
      s.rough = 1.02 + 0.1 * furrow;
    },
  },
  /**
   * Feathers laid in rows like roof tiles, each with a shaft down its middle and barbs slanting off it
   * toward its tip, a few of them parted. Each modeled feather is one of these (`spotFor` in pelt.ts).
   */
  feather: {
    wide: 0.16, deep: 0.03, painted: true, sheen: 0.3,
    draw(s, u, v, n) {
      const column = Math.floor(v * FEATHERS.across) % FEATHERS.across;
      const x = ((v * FEATHERS.across) % 1) * 2 - 1;
      // Every other column is half a feather on.
      const far = u * FEATHERS.along + (column % 2) / 2;
      let y = far % 1;
      let which = Math.floor(far) % FEATHERS.along;
      // Its tip is round, and past that is the start of the next one, tucked under it.
      const tip = 1 - 0.16 * x * x;
      const under = y > tip;
      if (under) {
        y -= tip;
        which = (which + 1) % FEATHERS.along;
      } else y /= tip;
      const side = Math.abs(x);
      const barb = y * 30 - side * 7;
      const fine = 0.5 + 0.5 * Math.sin(barb * TAU);
      const id = Math.floor(barb / 3);
      const parted = step(0.8, 0.95, hash(id + 40, column * 2 + (x > 0 ? 1 : 0), which)) * step(0.35, 0.8, side) * step(0.3, 0, Math.abs((barb / 3) - id - 0.5));
      const shaft = step(0.075, 0.02, side) * step(1, 0.75, y);
      const soft = n.soft(8, 8, 2) - 0.5;
      s.high = 0.2 + 0.36 * y + 0.1 * (1 - side) + 0.09 * fine * step(0, 0.2, side) + 0.2 * shaft - 0.22 * parted;
      shade(s, 0.86 + 0.16 * y + 0.13 * (fine - 0.5) + 0.2 * shaft - 0.24 * parted + 0.16 * soft + (hash(column, which, 7) - 0.5) * 0.07);
      s.rough = 1 + 0.12 * (1 - fine) - 0.2 * shaft + 0.2 * soft;
    },
  },
  /** Wet, bumpy skin with darker mottles and folds, shiny where water's running off it: the kraken, and mouths. */
  slick: {
    wide: 0.4, deep: 0.02, clear: 0.4,
    draw(s, _u, _v, n) {
      const wart = (1 - n.cells(17) ** 2) * step(0.42, 0.66, n.soft(6, 6, 2));
      const pebble = 1 - n.cells(38, 1) ** 2;
      const fold = step(0.06, 0, Math.abs(n.soft(5, 3, 3) - 0.5)) * step(0.4, 0.62, n.soft(4, 4, 4));
      const mottle = step(0.52, 0.68, 0.7 * n.soft(8, 8, 5) + 0.3 * n.soft(24, 24, 6));
      s.high = 0.3 + 0.3 * n.soft(5, 5, 7) + 0.26 * wart + 0.07 * pebble - 0.2 * fold;
      shade(s, 1 - 0.2 * mottle + 0.14 * wart + 0.06 * (pebble - 0.5) - 0.16 * fold);
      s.rough = 0.72 + 0.5 * step(0.4, 0.7, n.soft(6, 6, 8)) + 0.1 * (1 - pebble);
    },
  },
} satisfies Record<string, Recipe>;

/** One square of `feather`'s picture is this many feathers across, and this many from root to tip. */
export const FEATHERS = { across: 4, along: 2 } as const;

/** A material that's laid on, worn and lit its own way, but uses another's pictures, so it takes no more memory. */
const like = (name: keyof typeof DRAWN, look: Partial<Omit<Recipe, 'draw' | 'deep' | 'like'>>): Recipe => ({ ...(DRAWN[name] as Recipe), worn: 0, mud: 0, sheen: 0, ...look, like: name });

const SHARED = {
  /** Smooth sprayed paint under a clear coat: cars, and glazed china such as the bathtub. */
  gloss: like('glass', { wide: 0.7, clear: 1, mirror: 0.04, painted: true, bump: 0.5 }),
  /** Bright, polished metal that mirrors what's round it: bumpers, rims, pipes and the disco ball. `painted` keeps it as metal as its coat says. */
  chrome: like('glass', { wide: 0.5, mirror: 0.04, painted: true, bump: 0.3 }),
  /** Dull black rubber that's rolled a long way: tires. */
  tire: like('felt', { wide: 0.12, bump: 0.7 }),
  /** Padded seats: a softer, shinier leather, with bigger grain. */
  vinyl: like('leather', { wide: 0.26, bump: 0.45, worn: 0.2, wornPale: 1.2, wornRough: 1 }),
  /** Coarse strands lying root to tip along each lock: the sasquatch, the kangaroo and the gorilla. */
  fur: like('hair', { wide: 0.24, sheen: 0.5 }),
  /** Bare, creased animal skin: faces, palms and tummies. */
  hide: like('leather', { wide: 0.17, bump: 0.4, sheen: 0.12 }),
  /** The same but small, for things with small feet: birds' legs, toes and combs. */
  scales: like('leather', { wide: 0.075 }),
  /** Smooth, damp skin with freckles, like a frog's: aliens. */
  damp: like('skin', { wide: 0.3, clear: 0.5 }),
  /** Eggs, bread and melons: nearly smooth, with faint pores and a freckle here and there. */
  shell: like('skin', { wide: 0.12 }),
  /** The same at the size of the giant pigeon everyone rides in on, under the feathers that are modeled. */
  plume: like('feather', { wide: 2.6, sheen: 0.3 }),
  /** Clear and shiny under a reflection of the sky: bath water, the tsunami and the flood behind it, whose ripples are in cladding.ts. */
  water: like('glass', { wide: 4, clear: 0.35, bump: 0 }),
  /** Heaps of tiny bubbles: suds, and the foam on a wave. */
  foam: like('felt', { wide: 0.3, sheen: 0.3 }),
  /** Heavy sailcloth, crumpled on the scale of a ship. */
  sail: like('cloth', { wide: 1.1, sheen: 0.2, bump: 0.7 }),
  /** Rough cast iron, pitted and rubbed bright at its edges: cannons, anchors and hoops. */
  iron: like('stone', { wide: 0.7, painted: true, worn: 0.4, bump: 0.7 }),
  /** Big, smooth metal panels, with a hair-thin scratch here and there and bare steel along their edges: the UFOs. */
  plating: like('plastic', { wide: 2.4, painted: true, worn: 0.6 }),
} satisfies Record<string, Recipe>;

const RECIPES = { ...DRAWN, ...SHARED };

/** `plain` has no pictures at all: only the coat's own color, roughness and metal, as at Low. */
export type Material = 'plain' | keyof typeof RECIPES;
export const MATERIALS: Record<Exclude<Material, 'plain'>, Recipe> = RECIPES;
/** Every material. */
export const MATERIAL_NAMES: readonly Material[] = ['plain', ...(Object.keys(RECIPES) as (keyof typeof RECIPES)[])];
export const materialIndex = (name: Material): number => MATERIAL_NAMES.indexOf(name);
/** Every material with pictures of its own, in the order they're kept in. The first, `plain`, has none, so its place holds the picture of how things wear. */
export const LAYERS: readonly Material[] = ['plain', ...(Object.keys(DRAWN) as (keyof typeof DRAWN)[])];
/** Which of those a material uses. */
export const layerOf = (name: Material): number => LAYERS.indexOf((recipeOf(name)?.like as Material | undefined) ?? name);
export const recipeOf = (name: Material): Recipe | null => (name === 'plain' ? null : MATERIALS[name]);

// --- Making the pictures ---

/** One material's pictures, `size` pixels across: four numbers from 0 to 255 for every pixel of each. */
export interface Pictures {
  /** The color variation (red, green, blue: 128 is no change) and the creases (255 is none). */
  tint: Uint8Array;
  /** The relief, as which way the surface leans (across, along: 128 is flat), the roughness (128 is no change) and the bare metal. */
  relief: Uint8Array;
  /** How high it is. Only used for making the others. */
  height: Float32Array;
}

/** Quick random numbers that are the same every time, one for each spot on a grid. */
export function hash(x: number, y: number, seed: number): number {
  let h = Math.imul(x + 1, 374761393) ^ Math.imul(y + 1, 668265263) ^ Math.imul(seed + 1, 2147483647 - 961748927);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h = Math.imul(h ^ (h >>> 16), 1597334677);
  return ((h ^ (h >>> 15)) >>> 0) / 4294967296;
}

/** Noise for every pixel of a picture `size` across, worked out once for each kind and kept while the library's being made. */
export class Fields implements Noise {
  private made = new Map<number, Float32Array>();
  private keys: number[] = [];
  private order: Float32Array[] = [];
  /** Which pixel is being drawn, and how many times it's asked for noise. */
  private at = 0;
  private turn = 0;
  private size: number;
  constructor(size: number) {
    this.size = size;
  }

  /** Starts the next pixel. */
  next(at: number): void {
    this.at = at;
    this.turn = 0;
  }

  soft(across: number, along = across, seed = 0): number {
    const key = (across * 512 + along) * 64 + seed;
    const turn = this.turn++;
    return (this.keys[turn] === key ? this.order[turn]! : this.find(turn, key, () => this.blotches(across, along, seed)))[this.at]!;
  }

  cells(across: number, seed = 0): number {
    const key = -(across * 64 + seed + 1);
    const turn = this.turn++;
    return (this.keys[turn] === key ? this.order[turn]! : this.find(turn, key, () => this.pebbles(across, seed)))[this.at]!;
  }

  /** Every pixel asks for the same noise in the same order, so after the first one it's always the one it was last time. */
  private find(turn: number, key: number, make: () => Float32Array): Float32Array {
    let field = this.made.get(key);
    if (!field) this.made.set(key, field = make());
    this.keys[turn] = key;
    this.order[turn] = field;
    return field;
  }

  private blotches(across: number, along: number, seed: number): Float32Array {
    const { size } = this;
    const out = new Float32Array(size * size);
    const grid = Float32Array.from({ length: across * along }, (_, i) => hash(i % across, Math.floor(i / across), seed));
    // Where each column is between two spots of the grid.
    const left = new Int32Array(size), right = new Int32Array(size), mix = new Float32Array(size);
    for (let x = 0; x < size; x++) {
      const s = (x / size) * across;
      left[x] = Math.floor(s);
      right[x] = (left[x]! + 1) % across;
      const t = s - left[x]!;
      mix[x] = t * t * (3 - 2 * t);
    }
    for (let y = 0; y < size; y++) {
      const s = (y / size) * along;
      const [a, b] = [Math.floor(s) * across, ((Math.floor(s) + 1) % along) * across];
      const t = s - Math.floor(s);
      const k = t * t * (3 - 2 * t);
      for (let x = 0; x < size; x++) {
        const l = left[x]!, r = right[x]!, m = mix[x]!;
        const top = grid[a + l]! + (grid[a + r]! - grid[a + l]!) * m;
        const low = grid[b + l]! + (grid[b + r]! - grid[b + l]!) * m;
        out[y * size + x] = top + (low - top) * k;
      }
    }
    return out;
  }

  private pebbles(across: number, seed: number): Float32Array {
    const { size } = this;
    const out = new Float32Array(size * size);
    // Each cell's middle, somewhere in its own square of the grid.
    const middle = Float32Array.from({ length: across * across * 2 }, (_, i) => 0.15 + 0.7 * hash(i, across, seed + 40));
    for (let y = 0; y < size; y++) {
      const gy = (y / size) * across;
      const cy = Math.floor(gy);
      for (let x = 0; x < size; x++) {
        const gx = (x / size) * across;
        const cx = Math.floor(gx);
        let [first, second] = [9, 9];
        for (let j = cy - 1; j <= cy + 1; j++) {
          const row = ((j + across) % across) * across;
          for (let i = cx - 1; i <= cx + 1; i++) {
            const c = (row + ((i + across) % across)) * 2;
            const dx = i + middle[c]! - gx, dy = j + middle[c + 1]! - gy;
            const d = dx * dx + dy * dy;
            if (d < first) { second = first; first = d; } else if (d < second) second = d;
          }
        }
        // How near it is to being as close to the next cell as to its own.
        out[y * size + x] = Math.sqrt(first / Math.max(second, 1e-6));
      }
    }
    return out;
  }
}

/** Every pixel's average with those within `reach` of it, wrapping round the edges. */
export function blurred(from: Float32Array, size: number, reach: number): Float32Array {
  const across = new Float32Array(size * size);
  const out = new Float32Array(size * size);
  const share = 1 / (reach * 2 + 1);
  for (let y = 0; y < size; y++) {
    const row = y * size;
    let sum = 0;
    for (let i = -reach; i <= reach; i++) sum += from[row + ((i + size) % size)]!;
    for (let x = 0; x < size; x++) {
      across[row + x] = sum * share;
      sum += from[row + ((x + reach + 1) % size)]! - from[row + ((x - reach + size) % size)]!;
    }
  }
  // Then down, a whole row at a time.
  const sums = new Float64Array(size);
  for (let i = -reach; i <= reach; i++) for (let x = 0; x < size; x++) sums[x]! += across[((i + size) % size) * size + x]!;
  for (let y = 0; y < size; y++) {
    const [row, next, last] = [y * size, ((y + reach + 1) % size) * size, ((y - reach + size) % size) * size];
    for (let x = 0; x < size; x++) {
      out[row + x] = sums[x]! * share;
      sums[x]! += across[next + x]! - across[last + x]!;
    }
  }
  return out;
}

export const byte = (n: number) => (n <= 0 ? 0 : n >= 255 ? 255 : (n + 0.5) | 0);

function draw(recipe: Recipe, size: number, noise: Fields): Pictures {
  const count = size * size;
  const [tint, relief, height] = [new Uint8Array(count * 4), new Uint8Array(count * 4), new Float32Array(count)];
  const colors = new Float32Array(count * 3);
  let bright = 0;
  const spot: Spot = { high: 0, red: 1, green: 1, blue: 1, rough: 1, metal: 0 };
  for (let i = 0; i < count; i++) {
    noise.next(i);
    spot.high = 0;
    spot.red = spot.green = spot.blue = spot.rough = 1;
    spot.metal = 0;
    recipe.draw(spot, (i % size) / size, Math.floor(i / size) / size, noise);
    height[i] = spot.high;
    colors[i * 3] = spot.red;
    colors[i * 3 + 1] = spot.green;
    colors[i * 3 + 2] = spot.blue;
    bright += (spot.red + spot.green + spot.blue) / 3;
    relief[i * 4 + 2] = byte(spot.rough * 128);
    relief[i * 4 + 3] = byte(spot.metal * 255);
  }
  // On the whole it's as bright as its coat, so nobody's color changes.
  const even = (count / bright) * 128;
  for (let i = 0; i < count; i++) for (let k = 0; k < 3; k++) tint[i * 4 + k] = byte(colors[i * 3 + k]! * even);
  // Creases: how far each spot is below what's round it.
  const round = blurred(height, size, Math.max(1, Math.round(size / 40)));
  const strength = Math.min(2.6, 60 * recipe.deep);
  const slope = 0.5 * size * recipe.deep;
  for (let y = 0; y < size; y++) {
    const [row, up, down] = [y * size, ((y + size - 1) % size) * size, ((y + 1) % size) * size];
    for (let x = 0; x < size; x++) {
      const i = row + x;
      const sunk = strength * Math.max(0, round[i]! - height[i]!);
      tint[i * 4 + 3] = byte(255 * (1 - Math.min(0.75, sunk)));
      // The relief: which way it leans, from its height on either side.
      const across = (height[row + (x === 0 ? size - 1 : x - 1)]! - height[row + (x === size - 1 ? 0 : x + 1)]!) * slope;
      const along = (height[up + x]! - height[down + x]!) * slope;
      const long = Math.sqrt(across * across + along * along + 1);
      relief[i * 4] = byte(128 + (across / long) * 127);
      relief[i * 4 + 1] = byte(128 + (along / long) * 127);
    }
  }
  return { tint, relief, height };
}

/** One material's pictures, at this many pixels across. */
export function picturesOf(name: Exclude<Material, 'plain'>, size: number): Pictures {
  return draw(MATERIALS[name], size, new Fields(size));
}

/** Where things wear first, in big and small blotches (red and green), and where mud sticks (blue). It takes the place `plain`'s pictures would. */
const WEAR: Recipe = {
  wide: 0.2, deep: 0.01,
  draw(s, _u, _v, n) {
    s.red = 2 * (0.5 * n.soft(12) + 0.5 * n.soft(40, 40, 2));
    s.green = 2 * n.soft(90, 90, 3);
    s.blue = 2 * (0.55 * n.soft(6, 6, 4) + 0.45 * n.soft(26, 26, 5));
  },
};

/** All of the materials' pictures, one after the other in the order of `LAYERS`, ready for the graphics card. */
export function makeLibrary(size: number): { tint: Uint8Array; relief: Uint8Array } {
  const each = size * size * 4;
  const [tint, relief] = [new Uint8Array(each * LAYERS.length), new Uint8Array(each * LAYERS.length)];
  LAYERS.forEach((name, i) => {
    // Its noise is let go as soon as it's drawn: all of them at once would be hundreds of megabytes.
    const made = draw(recipeOf(name) ?? WEAR, size, new Fields(size));
    tint.set(made.tint, i * each);
    relief.set(made.relief, i * each);
  });
  return { tint, relief };
}

/** The same pictures at half the size, each pixel the average of four: quicker than drawing them again when Auto turns quality down in the middle of a round. */
export function halved(from: Uint8Array, size: number): Uint8Array {
  const half = size / 2;
  const layers = from.length / (size * size * 4);
  const out = new Uint8Array(from.length / 4);
  for (let layer = 0; layer < layers; layer++) {
    const [a, b] = [layer * size * size * 4, layer * half * half * 4];
    for (let y = 0; y < half; y++) {
      for (let x = 0; x < half; x++) {
        const i = a + (y * 2 * size + x * 2) * 4;
        const o = b + (y * half + x) * 4;
        for (let k = 0; k < 4; k++) out[o + k] = (from[i + k]! + from[i + 4 + k]! + from[i + size * 4 + k]! + from[i + size * 4 + 4 + k]! + 2) >> 2;
      }
    }
  }
  return out;
}

// --- How much of it each quality level gets ---

/** `none` is only each coat's own color and shine, as Bonk Royale has. `light` is smaller pictures, and `full` big ones with the wear and special finishes. */
export type Cladding = 'none' | 'light' | 'full';
/** How many pixels across each material's pictures are. */
export const PICTURE_SIZE: Record<Exclude<Cladding, 'none'>, number> = { light: 256, full: 512 };

/** How much graphics memory the pictures take, in bytes, with the smaller copies the card makes of them for further off. */
export function libraryBytes(cladding: Cladding): number {
  if (cladding === 'none') return 0;
  return Math.round(PICTURE_SIZE[cladding] ** 2 * 4 * 2 * LAYERS.length * (4 / 3));
}
