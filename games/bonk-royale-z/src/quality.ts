/**
 * How much the game draws, so it looks its best on a strong computer and still runs smoothly on
 * a Chromebook or a phone. Bonk Royale HD's high-end graphics were merged into Bonk Royale here
 * (issue #215).
 *
 * The graphics are a ladder of steps, each one thing that can be switched off on its own. The
 * bottom rung is Low (none of them), Medium is plain Bonk Royale on a computer, and the top is
 * High (everything HD had). While playing on Auto, a device that can't keep up drops the step at
 * the top of what's still on, one at a time, so the costliest things go first: the full-screen
 * passes and the big shadow map, and the pixel count last. Below Low it can still draw fewer
 * pixels.
 *
 * Everything here works on plain values, so the tests can run it without a browser.
 */

/** Every step, from the bottom of the ladder (dropped last) to the top (dropped first). */
export const LADDER = [
  // --- Low has none of these ---
  /** Up to 1.75 pixels per screen pixel, not 1. */
  'sharp',
  /** The lighter high-poly models, and simple ones far off (see detail.ts). Low draws Bonk Royale's own simple ones. */
  'models',
  /** Grass tufts on the lawns. */
  'tufts',
  /** Clouds. */
  'clouds',
  /** The sun casts shadows: 2048×2048 over 110 units. */
  'shadows',
  /** People, weapons, hats and parachutes look like what they're made of: cloth, leather, metal (see materials.ts). Low has only their colors. */
  'materials',
  /** The big hills are rough up close, their ground pushed in and out by a picture (see bumps.ts): down to half a unit, and near you. */
  'roughHills',
  // --- Medium: plain Bonk Royale on a computer, with the lighter high-poly models, materials and rough hills ---
  /** Up to 2 pixels per screen pixel. */
  'sharpest',
  /** 30 clouds lit by the sun (16 plain ones without). */
  'litClouds',
  /** The sky drawn per pixel, with a haze round the sun. */
  'hdSky',
  /** Tree tops and grass sway in the wind. */
  'wind',
  /** The sea's second ripples and foam. */
  'sea',
  /** Grass over twice as thick, and drawn out to 95 units (70). */
  'thickGrass',
  /** Surfaces painted at twice the pixels. Only changes when the next map is built. */
  'bigTextures',
  /** 4 real lights from muzzle flashes, blasts and gifts. */
  'fireLights',
  /** The full high-poly models up close (see detail.ts). */
  'fullModels',
  /** The materials at twice the pixels, with worn edges, mud, a sheen on cloth and finer relief close up. */
  'fullMaterials',
  /** The big hills' roughness down to an eighth of a unit, and from further off. */
  'fineHills',
  /** A 4096×4096 shadow map over 160 units. */
  'bigShadows',
  /** The high-range picture with 4-sample edge smoothing, tone mapping and grading. */
  'finish',
  /** The bright parts glow. Needs the finish. */
  'bloom',
  // --- High: all of them ---
] as const;

export type Step = (typeof LADDER)[number];
export type Level = 'low' | 'medium' | 'high';
export type Choice = 'auto' | Level;

/** The rung each level stands on: how many steps from the bottom are on. */
export const LEVELS: Record<Level, number> = { low: 0, medium: LADDER.indexOf('roughHills') + 1, high: LADDER.length };
export const QUALITIES: readonly Choice[] = ['auto', 'low', 'medium', 'high'];
export const QUALITY_NAMES: Record<Choice, string> = { auto: 'Auto', low: 'Low', medium: 'Medium', high: 'High' };

/** Steps that only change when the next map is built, so dropping one gives no relief right away. */
export const MAP_ONLY: ReadonlySet<Step> = new Set<Step>(['bigTextures']);

/** Whether `step` is on at this rung. */
export const has = (rung: number, step: Step): boolean => LADDER.indexOf(step) < rung;

/** The pixels per screen pixel at most, at this rung. */
export const mostSharpness = (rung: number): number => (has(rung, 'sharpest') ? 2 : has(rung, 'sharp') ? 1.75 : 1);

/** The fewest pixels per screen pixel a slow device goes down to, below Low. */
export const LEAST_SHARPNESS = 0.6;
/** Each step down below Low draws this share of the pixels across. */
export const SHARPNESS_STEP = 0.75;

/** The nearest level at or below this rung, for showing on the Quality button. */
export function levelAt(rung: number): Level {
  if (rung >= LEVELS.high) return 'high';
  return rung >= LEVELS.medium ? 'medium' : 'low';
}

/**
 * The rung one step down from `rung`. Steps that only change on the next map are dropped
 * along with the one under them, so every step down makes a difference straight away.
 * Returns the same rung at the bottom.
 */
export function stepDown(rung: number): number {
  let next = Math.min(rung, LADDER.length);
  while (next > 0) {
    next--;
    if (!MAP_ONLY.has(LADDER[next]!) || next === 0) break;
  }
  return next;
}

export interface Device {
  /** `navigator.userAgent`. */
  userAgent: string;
  /** `navigator.hardwareConcurrency`, or 0 if unknown. */
  cores: number;
  /** The graphics chip's name, from `WEBGL_debug_renderer_info`, or '' if hidden. */
  gpu: string;
  /** A phone or tablet: a touch screen as the main pointer. */
  handheld: boolean;
}

/** Graphics chips made for phones and tablets, including the Mali in Chromebooks like the Lenovo Chromebook M. */
const PHONE_GPU = /\b(Mali|Adreno|PowerVR|Apple GPU|Immortalis|Vivante|VideoCore|Tegra)\b/i;
/** Phones and tablets that say so in their user agent. */
const PHONE_AGENT = /\b(Android|iPhone|iPad|iPod|Mobile)\b/;

/** Where Auto starts on a device it hasn't seen yet. */
export function startingLevel(device: Device): Level {
  if (/\bCrOS\b/.test(device.userAgent)) return 'low';
  if (PHONE_GPU.test(device.gpu)) return 'low';
  if (device.handheld || PHONE_AGENT.test(device.userAgent)) return 'low';
  if (device.cores > 0 && device.cores <= 2) return 'low';
  return 'high';
}

/** What Auto learned on this device, saved between rounds. */
export interface Settled {
  /** The rung it settled on. */
  rung: number;
  /** Pixels per screen pixel, when it had to go below Low; 1 otherwise. */
  sharpness: number;
  /** Maps played since it last stepped down, without needing to. */
  calm: number;
}

/** After this many maps in a row without slowing, Auto tries one step higher again. */
export const CALM_MAPS = 3;

export function readChoice(saved: string | null): Choice {
  return QUALITIES.includes(saved as Choice) ? (saved as Choice) : 'auto';
}

/** What Auto saved last time, or null if nothing usable was saved. */
export function readSettled(saved: string | null): Settled | null {
  try {
    const s = JSON.parse(saved ?? 'null') as Partial<Settled> | null;
    if (!s || typeof s.rung !== 'number' || !Number.isFinite(s.rung)) return null;
    const sharpness = typeof s.sharpness === 'number' && Number.isFinite(s.sharpness) ? s.sharpness : 1;
    return {
      rung: Math.max(0, Math.min(LADDER.length, Math.floor(s.rung))),
      sharpness: Math.max(LEAST_SHARPNESS, Math.min(1, sharpness)),
      calm: typeof s.calm === 'number' && s.calm > 0 ? Math.floor(s.calm) : 0,
    };
  } catch {
    return null;
  }
}

/**
 * Where a map starts. A level picked by hand stays put. Auto starts where it settled last time,
 * but never above where this kind of device starts, and after a few calm maps tries one step up,
 * so one slow moment can't hold a fast computer down for good.
 */
export function startAt(choice: Choice, device: Device, settled: Settled | null): { rung: number; sharpness: number } {
  if (choice !== 'auto') return { rung: LEVELS[choice], sharpness: 1 };
  const top = LEVELS[startingLevel(device)];
  if (!settled) return { rung: top, sharpness: 1 };
  if (settled.calm >= CALM_MAPS) {
    if (settled.rung === 0 && settled.sharpness < 1) return { rung: 0, sharpness: Math.min(1, settled.sharpness / SHARPNESS_STEP) };
    return { rung: Math.min(top, settled.rung + 1), sharpness: 1 };
  }
  return { rung: Math.min(top, settled.rung), sharpness: settled.sharpness };
}

/** What Auto saves when a map ends, or when it steps down. */
export function settle(before: Settled | null, rung: number, sharpness: number, steppedDown: boolean): Settled {
  const tried = before && (rung > before.rung || (rung === before.rung && sharpness > before.sharpness));
  return { rung, sharpness, calm: steppedDown || tried ? 0 : (before?.calm ?? 0) + 1 };
}

/**
 * How slow frames add up. Each frame slower than `SLOW_FRAME` adds its length, and each faster
 * one takes its length away, so a few slow frames among fast ones don't count. Once it reaches
 * `SLOW_FOR` seconds, it's time to step down.
 */
export const SLOW_FRAME = 1 / 38;
export const SLOW_FOR = 3;
/** Frames longer than this are one-off hitches, such as loading, and don't count at all. */
export const HITCH = 0.2;
/** How long after a map is built, in ms, before slow frames count: the first frames build shaders. */
export const SETTLE_MS = 6000;

/**
 * Whether a frame says anything about how well this device keeps up. Not in the first seconds of
 * a map, while the graphics card builds its shaders, nor on the ride in: there's far more to see
 * from up there, which says nothing about the fight. Both times are in page time (ms).
 */
export const canJudge = (now: number, settleAt: number, phase: string): boolean => now > settleAt && phase !== 'ready';

export function addSlowness(slowness: number, frame: number): number {
  if (frame >= HITCH) return slowness;
  return Math.max(0, Math.min(SLOW_FOR, slowness + (frame > SLOW_FRAME ? frame : -frame)));
}
