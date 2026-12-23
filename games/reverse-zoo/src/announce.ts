import type { State } from './shared.ts';
import { rooms } from './room.ts';
import { DAY_SECONDS } from './tuning.ts';

/**
 * The zoo's own announcements, over the loudspeaker: made-up animal words, with what they mean underneath in a speech
 * bubble. The noises they make are in sounds.ts.
 */

/** Every noise in the language. */
export const NOISES = ['honk', 'hoot', 'ook', 'oink', 'quack', 'moo', 'eek', 'grr'] as const;
export type Noise = (typeof NOISES)[number];

export interface Announcement {
  noises: Noise[];
  means: string;
}

/** Always the same noises for the same words, so regulars can learn the language. */
export function noisesFor(means: string): Noise[] {
  let sum = 7;
  for (const letter of means) sum = (sum * 31 + letter.charCodeAt(0)) % 65_521;
  return Array.from({ length: Math.min(6, 3 + Math.floor(means.length / 18)) }, () => {
    sum = (sum * 75 + 74) % 65_537;
    return NOISES[Math.floor(sum / 16) % NOISES.length]!;
  });
}

/** How the noises are written: "Ook honk! Moo hoot quack!" */
export function spell(noises: readonly Noise[]): string {
  const capital = (word: string) => word[0]!.toUpperCase() + word.slice(1);
  const middle = Math.ceil(noises.length / 2);
  return [noises.slice(0, middle), noises.slice(middle)].filter((half) => half.length > 0).map((half) => `${capital(half.join(' '))}!`).join(' ');
}

const say = (means: string): Announcement => ({ noises: noisesFor(means), means });

/** What the loudspeaker says about what's just happened, if anything. `before` is null when you've only just got here. */
export function announcementFor(before: State | null, after: State): Announcement | null {
  if (after.phase === 'ready') {
    if (before?.phase === 'ready' && before.day === after.day) return null;
    return say(`Good morning, visitors! Today’s humans are in ${rooms[after.room].name}.`);
  }
  if (after.phase !== before?.phase) {
    if (after.phase === 'scores') return say('The zoo is closed. Please take your eggs home with you.');
    if (after.phase === 'over') return say('Exit through the gift shop!');
    return null;
  }
  if (after.phase !== 'play') return null;
  if (after.feeding && !before.feeding) return say('It’s feeding time! Please don’t join in.');
  // Halfway through the first day there's nothing else going on.
  const half = DAY_SECONDS / 2;
  if (after.day === 1 && before.clock > half && after.clock <= half) return say('Would the owner of a small egg please come back for it?');
  return null;
}
