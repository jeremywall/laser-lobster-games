import type { Settings } from './profiles.ts';

/** The gap between two stalls is the profile's, give or take this share of it. */
const GAP_VARIES = 0.25;

interface Options {
  /** The time in milliseconds. Tests pass their own. */
  now?: () => number;
  random?: () => number;
}

/**
 * One pretend bad connection. Each direction is a `way`: things go in, and come out later in the
 * same order with none missing. A stall stops both ways at once, then lets everything that was
 * due go together.
 */
export class Link {
  #settings: Settings;
  #now: () => number;
  #random: () => number;
  #stallStart = Infinity;
  #wakes: (() => void)[] = [];

  constructor(settings: Settings, { now = () => performance.now(), random = Math.random }: Options = {}) {
    this.#settings = settings;
    this.#now = now;
    this.#random = random;
    this.#stallStart = now() + this.#gap();
  }

  /** Switches to other numbers. What's already on its way keeps its place, and a stall ends. */
  use(settings: Settings): void {
    this.#settings = settings;
    this.#stallStart = this.#now() + this.#gap();
    for (const wake of this.#wakes) wake();
  }

  /** One direction. Returns what puts things in; `deliver` gets each one when it arrives. */
  way<T>(deliver: (item: T) => void): (item: T) => void {
    const held: { item: T; due: number }[] = [];
    let last = 0;
    let timer: NodeJS.Timeout | undefined;

    const wake = () => {
      clearTimeout(timer);
      const now = this.#now();
      const stuckUntil = this.#stuckUntil(now);
      if (!stuckUntil) while (held[0] && held[0].due <= now) deliver(held.shift()!.item);
      const next = held[0];
      if (next) timer = setTimeout(wake, Math.ceil(Math.max(next.due, stuckUntil) - now));
    };
    this.#wakes.push(wake);

    return (item) => {
      const { delay, vary } = this.#settings;
      // Never before the one in front: a real connection waits for the late one too.
      last = Math.max(last, this.#now() + delay + this.#random() * vary);
      held.push({ item, due: last });
      if (held.length === 1) wake();
    };
  }

  #gap(): number {
    const { stall, every } = this.#settings;
    return stall ? every * (1 - GAP_VARIES + this.#random() * 2 * GAP_VARIES) : Infinity;
  }

  /** When the stall going on now ends, or 0 if there isn't one. */
  #stuckUntil(now: number): number {
    const { stall } = this.#settings;
    while (now >= this.#stallStart + stall) this.#stallStart += this.#gap();
    return now >= this.#stallStart ? this.#stallStart + stall : 0;
  }
}
