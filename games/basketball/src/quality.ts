/**
 * How much the game draws, so it looks good on a strong computer and still runs smoothly on a
 * Chromebook or a phone, like Bonk Royale's quality levels but simpler: three levels, and Auto,
 * which starts from what the device looks like and steps down if frames come too slowly.
 *
 * Everything here works on plain values, so the tests can run it without a browser.
 */

export type Level = 'low' | 'medium' | 'high';
export type Choice = 'auto' | Level;
export const CHOICES: readonly Choice[] = ['auto', 'low', 'medium', 'high'];
export const CHOICE_NAMES: Record<Choice, string> = { auto: 'Auto', low: 'Low', medium: 'Medium', high: 'High' };
export const LEVELS: readonly Level[] = ['low', 'medium', 'high'];

export interface Settings {
  /** The most pixels per screen pixel. */
  sharpness: number;
  /** The sun's shadow map size, or 0 for none (a soft dark spot under each lobster instead). */
  shadows: number;
  /** Palm trees round the court. */
  palms: number;
  /** Strings round the nets. */
  netDetail: number;
  /** Sparks trailing a ball on fire. */
  sparks: number;
}

export const SETTINGS: Record<Level, Settings> = {
  low: { sharpness: 1, shadows: 0, palms: 4, netDetail: 8, sparks: 8 },
  medium: { sharpness: 1.5, shadows: 1024, palms: 8, netDetail: 12, sparks: 16 },
  high: { sharpness: 2, shadows: 2048, palms: 12, netDetail: 16, sparks: 28 },
};

export interface Device {
  userAgent: string;
  /** `navigator.hardwareConcurrency`, or 0 if unknown. */
  cores: number;
  /** A touch screen as the main pointer. */
  handheld: boolean;
}

/** Where Auto starts: Low on Chromebooks and weak machines, Medium on phones and tablets, else High. */
export function startingLevel(device: Device): Level {
  if (/\bCrOS\b/.test(device.userAgent)) return 'low';
  if (device.cores > 0 && device.cores <= 2) return 'low';
  if (device.handheld || /\b(Android|iPhone|iPad|iPod|Mobile)\b/.test(device.userAgent)) return 'medium';
  return 'high';
}

/** The next choice on the Quality button. */
export const nextChoice = (c: Choice): Choice => CHOICES[(CHOICES.indexOf(c) + 1) % CHOICES.length]!;

export function readChoice(saved: string | null): Choice {
  return CHOICES.includes(saved as Choice) ? (saved as Choice) : 'auto';
}

/** Auto checks the frames over this long, and steps down if they average slower than SLOW_FRAME_MS. */
export const CHECK_SECONDS = 2.5;
export const SLOW_FRAME_MS = 26;

/** Watches frame times and says when Auto should step down. */
export class FrameWatch {
  private total = 0;
  private count = 0;

  /** Adds one frame. Returns true when the last CHECK_SECONDS were too slow. */
  add(ms: number): boolean {
    // A hidden tab or a stall isn't the graphics' fault.
    if (ms > 250) return false;
    this.total += ms;
    this.count++;
    if (this.total < CHECK_SECONDS * 1000) return false;
    const slow = this.total / this.count > SLOW_FRAME_MS;
    this.total = 0;
    this.count = 0;
    return slow;
  }

  reset() {
    this.total = 0;
    this.count = 0;
  }
}

/** One level down, or the same at the bottom. */
export const stepDown = (l: Level): Level => LEVELS[Math.max(0, LEVELS.indexOf(l) - 1)]!;
