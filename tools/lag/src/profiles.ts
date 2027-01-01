/** How bad the connection is. Every number is in milliseconds. */
export interface Settings {
  /** How long every message takes, each way. */
  delay: number;
  /** Up to this much more, picked at random for each message. */
  vary: number;
  /** How long a stall lasts. During one nothing arrives, either way. 0 for no stalls. */
  stall: number;
  /** About how long from the start of one stall to the start of the next. */
  every: number;
}

/** The table to change. The README has the same numbers; keys 1, 2, 3… pick them in this order. */
export const PROFILES: Record<string, Settings> = {
  good:  { delay: 10,  vary: 5,   stall: 0,   every: 0 },
  lag:   { delay: 75,  vary: 5,   stall: 0,   every: 0 },
  bumpy: { delay: 40,  vary: 60,  stall: 300, every: 5_000 },
  bad:   { delay: 100, vary: 100, stall: 800, every: 8_000 },
};

export const DEFAULT_PROFILE = 'lag';

/** A profile with the numbers set by hand put over it. Throws, in plain words, if they make no sense. */
export function withNumbers(base: Settings, numbers: Partial<Settings>): Settings {
  for (const [name, value] of Object.entries(numbers)) {
    if (!Number.isFinite(value) || value < 0) throw new Error(`--${name} takes a number of milliseconds, such as --${name} 50.`);
  }
  const settings = { ...base, ...numbers };
  if (!settings.stall) {
    if (numbers.every) throw new Error('--every says how often to stall, so it needs --stall too.');
    settings.every = 0;
  } else if (settings.every < settings.stall * 2) {
    throw new Error(`Stalls of ${settings.stall} ms need --every to be at least twice that, ${settings.stall * 2}.`);
  }
  return settings;
}

/** Such as "40 to 100 ms each way, stuck for 0.3 s about every 5 s". */
export function describe({ delay, vary, stall, every }: Settings): string {
  const late = vary ? `${delay} to ${delay + vary} ms each way` : `${delay} ms each way`;
  return stall ? `${late}, stuck for ${stall / 1000} s about every ${every / 1000} s` : late;
}
