/**
 * How much the game draws, so it looks its best on a strong computer and still runs smoothly on
 * a Chromebook or a phone. The same rules as Bonk Royale's quality levels, with Bonk Golf's own
 * steps. Gameplay never changes with quality: the physics all happen on the server.
 *
 * The graphics are a ladder of steps, each one thing that can be switched off on its own. The
 * bottom rung is Low (none of them), Medium has some, and High has all of them. While playing on
 * Auto, a device that can't keep up drops the step at the top of what's still on, one at a time,
 * so the costliest things go first. Below Low it can still draw fewer pixels.
 *
 * Everything here works on plain values, so the tests can run it without a browser.
 */

/** Every step, from the bottom of the ladder (dropped last) to the top (dropped first). */
export const LADDER = [
  // --- Low has none of these ---
  /** Up to 1.75 pixels per screen pixel, not 1. */
  'sharp',
  /** The sun casts shadows. */
  'shadows',
  /** Animated water with waves, not flat. */
  'water',
  /** Clouds drifting across the sky. */
  'clouds',
  // --- Medium ---
  /** Grass detail on the greens: fine blades painted in, and tufts along the rails. */
  'grass',
  /** Up to 2 pixels per screen pixel. */
  'sharpest',
  /** Surfaces painted at twice the pixels. Only changes when the next hole is built. */
  'bigTextures',
  /** Edge smoothing: drawn through a 4-sample picture with tone mapping and a gentle grade. */
  'smooth',
  /** Power-ups, lava and the cup's flag glow. Needs the edge smoothing. */
  'bloom',
  // --- High: all of them ---
] as const;

export type Step = (typeof LADDER)[number];
export type Level = 'low' | 'medium' | 'high';
export type Choice = 'auto' | Level;

/** The rung each level stands on: how many steps from the bottom are on. */
export const LEVELS: Record<Level, number> = { low: 0, medium: LADDER.indexOf('clouds') + 1, high: LADDER.length };
export const QUALITIES: readonly Choice[] = ['auto', 'low', 'medium', 'high'];
export const QUALITY_NAMES: Record<Choice, string> = { auto: 'Auto', low: 'Low', medium: 'Medium', high: 'High' };

/** Steps that only change when the next hole is built, so dropping one gives no relief right away. */
export const HOLE_ONLY: ReadonlySet<Step> = new Set<Step>(['bigTextures']);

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
 * The rung one step down from `rung`. Steps that only change on the next hole are dropped
 * along with the one under them, so every step down makes a difference straight away.
 * Returns the same rung at the bottom.
 */
export function stepDown(rung: number): number {
  let next = Math.min(rung, LADDER.length);
  while (next > 0) {
    next--;
    if (!HOLE_ONLY.has(LADDER[next]!) || next === 0) break;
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

/** Graphics chips made for phones and tablets, including the Mali in Chromebooks. */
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
  /** Rounds played since it last stepped down, without needing to. */
  calm: number;
}

/** After this many rounds in a row without slowing, Auto tries one step higher again. */
export const CALM_ROUNDS = 3;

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
 * Where a round starts. A level picked by hand stays put. Auto starts where it settled last time,
 * but never above where this kind of device starts, and after a few calm rounds tries one step up,
 * so one slow moment can't hold a fast computer down for good.
 */
export function startAt(choice: Choice, device: Device, settled: Settled | null): { rung: number; sharpness: number } {
  if (choice !== 'auto') return { rung: LEVELS[choice], sharpness: 1 };
  const top = LEVELS[startingLevel(device)];
  if (!settled) return { rung: top, sharpness: 1 };
  if (settled.calm >= CALM_ROUNDS) {
    if (settled.rung === 0 && settled.sharpness < 1) return { rung: 0, sharpness: Math.min(1, settled.sharpness / SHARPNESS_STEP) };
    return { rung: Math.min(top, settled.rung + 1), sharpness: 1 };
  }
  return { rung: Math.min(top, settled.rung), sharpness: settled.sharpness };
}

/** What Auto saves when a round ends, or when it steps down. */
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
/** How long after a hole is built, in ms, before slow frames count: the first frames build shaders. */
export const SETTLE_MS = 6000;

export function addSlowness(slowness: number, frame: number): number {
  if (frame >= HITCH) return slowness;
  return Math.max(0, Math.min(SLOW_FOR, slowness + (frame > SLOW_FRAME ? frame : -frame)));
}
