import type { Using } from './controls.ts';
import { angleTo } from './flight.ts';
import type { State } from './shared.ts';
import { PLAY_SECONDS, SHAKE } from './tuning.ts';
import type { Spot } from './world.ts';

/** What the screen says. */

/** How to fly shows for this long after the start. */
const HELP_SECONDS = 14;

export const clockText = (seconds: number): string => {
  const s = Math.max(0, Math.ceil(seconds - 1e-6));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};

/** "Ann", "Ann and Bob", "Ann, Bob and Cat". */
export const namesText = (names: readonly string[]): string => (names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`);

/** Who won, to one of the players. */
export function resultText(winners: readonly string[], me: string, nameOf: (id: string) => string): string {
  if (winners.length === 0) return 'Time’s up!';
  if (winners.length === 1) return winners[0] === me ? 'You win!' : `${nameOf(winners[0]!)} wins!`;
  if (winners.length > 3) return winners.includes(me) ? `You tie with ${winners.length - 1} others!` : `${winners.length} tie for first!`;
  // You come last, as in "Ann and you".
  const others = winners.filter((id) => id !== me).map(nameOf);
  return `It’s a tie: ${namesText(winners.includes(me) ? [...others, 'you'] : others)}!`;
}

/** What's going on with you: seconds until you're back, who took you down, and who you've just taken down. */
export interface Lately { out: number; by: string | null; got: string | null }

/** The big words in the middle, and the smaller ones under them. */
export function bannerText({ phase, clock }: Pick<State, 'phase' | 'clock'>, { out, by, got }: Lately = { out: 0, by: null, got: null }): { big: string; small: string } {
  if (phase === 'ready') return { big: clock > 3 ? 'Get ready!' : String(Math.max(1, Math.ceil(clock))), small: 'Most takedowns wins' };
  if (phase === 'done') return { big: '', small: '' };
  if (out > 0) return { big: by ? `${by} got you!` : 'Down you go!', small: `Back in ${Math.ceil(out)}` };
  if (got) return { big: `You got ${got}!`, small: '' };
  return { big: clock > PLAY_SECONDS - 1 ? 'GO!' : '', small: '' };
}

/** Everyone's place, best first. People with the same score share one. */
export function places<P extends { score: number }>(planes: readonly P[]): { plane: P; place: number }[] {
  return [...planes].sort((a, b) => b.score - a.score).map((plane) => ({ plane, place: 1 + planes.filter((o) => o.score > plane.score).length }));
}

const HELP: Record<Using, (missile: string) => string> = {
  keys: (missile) => `WASD or arrows fly. Hold Space to shoot: aim at the ring in front of a plane. Keep one ahead of you to lock on, then F launches a ${missile}. Shift boosts, C brakes, Q and E roll, R loops.`,
  pad: (missile) => `Left stick flies. Hold R2 (RT) to shoot: aim at the ring in front of a plane. Keep one ahead of you to lock on, then R1 (RB) launches a ${missile}. ✕ (A) boosts, L2 (LT) brakes, □ (X) and ○ (B) roll, △ (Y) loops.`,
  touch: (missile) => `Drag on the left to fly. Hold Shoot, and aim at the ring in front of a plane. Keep one ahead of you to lock on, then tap ${missile}.`,
};

export function helpText({ phase, clock }: Pick<State, 'phase' | 'clock'>, using: Using, missile: string): string {
  if (phase !== 'ready' && !(phase === 'play' && clock > PLAY_SECONDS - HELP_SECONDS)) return '';
  return HELP[using](using === 'touch' ? missile : missile.toLowerCase());
}

/** Which side of somebody at `me`, heading `yaw`, something is. */
export function sideText(me: { x: number; z: number }, yaw: number, [x, , z]: Spot): string {
  const off = angleTo(Math.atan2(x - me.x, z - me.z), yaw);
  return Math.abs(off) < Math.PI / 4 ? 'ahead of you' : Math.abs(off) > (Math.PI * 3) / 4 ? 'behind you' : off > 0 ? 'on your right' : 'on your left';
}

const ROLL_WITH: Record<Using, string> = { keys: 'Q or E', pad: '□ (X) or ○ (B)', touch: '' };

/** What you're warned about, the most pressing first. */
export interface Danger {
  /** The nearest missile after you: which side it's on, and the seconds until it arrives. */
  coming: { side: string; near: number } | null;
  /** You're in the middle of a roll. */
  rolling: boolean;
  /** You've just shaken one off. */
  away: boolean;
  /** Who's locking on to you, and whether they've done it. */
  locking: { name: string; locked: boolean } | null;
  /** You've just asked to launch and couldn't, and how many you have. */
  refused: { missiles: number } | null;
}

/** The warning under your plane. `kind` gives it its shape and color. */
export function dangerText({ coming, rolling, away, locking, refused }: Danger, using: Using, words: { missile: string; missiles: string }): { kind: '' | 'roll' | 'coming' | 'away' | 'locking' | 'note'; big: string; small: string } {
  if (coming) {
    if (coming.near <= SHAKE.roll && !rolling) return { kind: 'roll', big: 'Roll!', small: ROLL_WITH[using] };
    return { kind: 'coming', big: `${words.missile} ${coming.side}!`, small: coming.near < 10 ? `${coming.near.toFixed(1)} s` : 'Far off' };
  }
  if (away) return { kind: 'away', big: 'You shook it off!', small: '' };
  if (locking) return { kind: 'locking', big: locking.locked ? `${locking.name} has locked on to you!` : `${locking.name} is locking on to you`, small: '' };
  if (refused) return { kind: 'note', big: refused.missiles > 0 ? 'Not locked on yet' : `No ${words.missiles.toLowerCase()} left`, small: refused.missiles > 0 ? 'Keep a plane ahead of you' : 'You get them back' };
  return { kind: '', big: '', small: '' };
}
