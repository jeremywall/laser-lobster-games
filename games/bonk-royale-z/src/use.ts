/**
 * The Use button: hold it (G, □ or the button on a touch screen) next to something to use it: a
 * loot box (loot.ts), or a vehicle, to get in or out or take the wheel (vehicles.ts). Anything that can say where it
 * is, how near you must be and how long to hold can join in. The server runs it, in `useThings` in match.ts, and the browser uses
 * the same rules to know when to show the button and its prompt.
 */

/** Everything that can be used. A kind's place in here is how states name it, so add new ones at the end. */
export const USE_KINDS = ['loot', 'drive', 'leave', 'hop', 'take'] as const;
export type UseKind = (typeof USE_KINDS)[number];

export interface Usable {
  kind: UseKind;
  /** Which one: a loot box's or a vehicle's place in the map's list. */
  id: number;
  x: number;
  y: number;
  z: number;
  /** How close you must be, across the ground. */
  reach: number;
  /** How long to hold Use, in seconds. */
  seconds: number;
}

/** Nothing further above or below you than this can be used. */
const USE_LEVEL = 2;

/** The nearest thing someone standing here could use, or null. */
export function usableNear(at: { x: number; y: number; z: number }, things: readonly Usable[]): Usable | null {
  let best: Usable | null = null;
  let bestFar = Infinity;
  for (const thing of things) {
    const far = Math.hypot(thing.x - at.x, thing.z - at.z);
    if (far > thing.reach || Math.abs(thing.y - at.y) > USE_LEVEL || far >= bestFar) continue;
    best = thing;
    bestFar = far;
  }
  return best;
}

/** Whether someone has their hands free to use things: standing in the fight, and not shooting, dancing, being washed along or caught in a bubble. */
export function canUse(p: { alive: boolean; gliding: boolean; firing: boolean; dance: number; washed: number; caught?: unknown }): boolean {
  return p.alive && !p.gliding && !p.firing && !p.dance && p.washed === 0 && !p.caught;
}

/** What someone's using, as states send it: [index into USE_KINDS, which one, how far along, 0 to 1]. */
export type Using = [number, number, number];

/** Fills the ring smoothly between the server's updates. Times are in milliseconds. */
export class UseClock {
  private key = '';
  private startedAt = 0;
  private lasts = 1;

  /** What the server says you're using, and how long that takes in seconds. */
  note(using: Using | null, seconds: number, now: number): void {
    if (!using) {
      this.key = '';
      return;
    }
    const key = `${using[0]}:${using[1]}`;
    const startedAt = now - using[2] * seconds * 1000;
    // Updates arrive unevenly, so follow them gently. A big jump means it started over.
    if (key !== this.key || Math.abs(startedAt - this.startedAt) > 300) this.startedAt = startedAt;
    else this.startedAt += (startedAt - this.startedAt) * 0.1;
    this.key = key;
    this.lasts = seconds * 1000;
  }

  /** How full the ring is, 0 to 1, or null when you aren't using anything. */
  at(now: number): number | null {
    return this.key ? Math.min(1, Math.max(0, (now - this.startedAt) / this.lasts)) : null;
  }
}

/** What using each kind of thing is called: the touch button's name, and the end of "Hold G to…". */
const VERBS: Record<UseKind, { button: string; icon: string; to: string }> = {
  loot: { button: 'Open', icon: '📦', to: 'open' },
  drive: { button: 'Drive', icon: '🏎️', to: 'drive' },
  leave: { button: 'Get out', icon: '🚪', to: 'get out' },
  hop: { button: 'Hop in', icon: '🙋', to: 'hop in' },
  take: { button: 'Take over', icon: '🛞', to: 'take the wheel' },
};
/** What you're playing with. */
export type Device = 'keys' | 'pad' | 'touch';

/** The prompt next to something you can use, naming the right button, and the touch button's name. */
export function usePrompt(kind: UseKind, device: Device): { icon: string; text: string; button: string } {
  const { button, icon, to } = VERBS[kind];
  const text = device === 'touch' ? `Hold the ${button} button` : `Hold ${device === 'pad' ? '□' : 'G'} to ${to}`;
  return { icon, text, button: `${icon} ${button}` };
}
