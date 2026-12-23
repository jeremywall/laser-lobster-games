import { SNACKS } from './snacks.ts';
import type { SnackId } from './snacks.ts';
import type { Controls } from './controls.ts';
import type { GullView, Happening, State } from './shared.ts';
import { RUSH_SECONDS } from './tuning.ts';

/** What the screen says, worked out from the state, so the tests can read it without a browser. */

export const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

export const isRush = (state: State) => state.phase === 'play' && state.clock <= RUSH_SECONDS;

/** The big words in the middle. `sinceStart` is how long the round's been going. */
export function bannerText(state: State, sinceStart: number): string {
  if (state.phase === 'ready') return String(Math.max(1, Math.ceil(state.clock)));
  if (state.phase !== 'play') return '';
  if (sinceStart < 1) return 'Swoop!';
  if (state.clock <= RUSH_SECONDS && state.clock > RUSH_SECONDS - 2.2) return 'Double points!';
  return state.clock <= 3 && state.clock > 0 ? String(Math.ceil(state.clock)) : '';
}

export const clockText = (state: State) => {
  const left = Math.ceil(state.phase === 'play' ? state.clock : 0);
  return `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`;
};

/** A snack with "a" in front, if it needs one. */
const some = (kind: number) => {
  const { id, name } = SNACKS[kind]!;
  return id === 'fries' ? name : id === 'icecream' ? `an ${name}` : `a ${name}`;
};
const themOrIt = (kind: number) => (SNACKS[kind]!.id === 'fries' ? 'them' : 'it');

/** A note about something that happened to you, or that you did, or null if it was nothing to do with you. */
export function noteFor(h: Happening, me: string, nameOf: (id: string) => string): string | null {
  const snack = h.kind >= 0 ? SNACKS[h.kind]! : null;
  const mine = h.who === me;
  if (!mine && h.whom !== me) return null;
  const whom = () => nameOf(h.whom!);
  const grab = snack ? ` Grab the ${snack.name}!` : '';
  const gone = snack ? ` There ${snack.id === 'fries' ? 'go' : 'goes'} your ${snack.name}!` : '';
  switch (h.what) {
    case 'steal': case 'catch': return `${snack!.icon} You’ve got ${some(h.kind)}! Take ${themOrIt(h.kind)} home, or drop ${themOrIt(h.kind)} on somebody`;
    case 'home': return `${snack!.icon} ${plural(h.num ?? 0, 'point')}!`;
    case 'bump': return mine ? `💥 You bumped ${whom()}!${grab}` : `💥 ${nameOf(h.who)} bumped you!${gone}`;
    case 'splat': return h.num ? `🎯 Splat! ${h.num > 1 ? `${h.num} in one go! ` : ''}${plural(h.num, 'point')}!` : null;
    case 'bonk': return mine ? `${SNACKS[h.bomb!]!.icon} You got ${whom()} with ${some(h.bomb!)}!${grab}` : `${SNACKS[h.bomb!]!.icon} ${nameOf(h.who)} got you with ${some(h.bomb!)}!${gone}`;
    case 'rob': return mine ? `🪺 Robbing ${whom()}’s nest… sit tight!` : `🚨 ${nameOf(h.who)} is robbing your nest!`;
    case 'robbed': return mine ? `${snack!.icon} You took ${whom()}’s ${snack!.name}! Get ${themOrIt(h.kind)} home` : `🚨 ${nameOf(h.who)} took your ${snack!.name}! You lose ${plural(h.num ?? 0, 'point')}`;
    case 'saved': return mine ? `🪺 You got nothing from ${whom()}’s nest` : '😅 Phew! Your nest is safe';
    case 'aim': return '✨ The water gun kid is aiming at you. Turn!';
    case 'soak': return '💦 Soaked! You can’t flap for 2 seconds';
    case 'bite': return snack ? `🐶 The dog made you drop your ${snack.name}!` : '🐶 Woof! That was close';
    case 'swat': return `☂️ Granny swatted you!${gone}`;
    default: return null;
  }
}

const SPLAT_SHOUTS: Record<SnackId, readonly string[]> = {
  fries: ['It’s raining fries!', 'Fries in my hair!', 'Needs salt!'],
  hotdog: ['Is that mustard?!', 'Boing!', 'Hot dog attack!'],
  icecream: ['Brrr!', 'Down my neck!', 'It’s so cold!'],
  soda: ['I’m all fizzy!', 'So dizzy!', 'Wheee!'],
  watermelon: ['BONK!', 'My poor head!', 'Pips everywhere!'],
  pizza: ['A flying pizza?!', 'Extra cheese!', 'I ordered olives!'],
};
/** What somebody shouts when a snack lands on them. `who` is which of PEOPLE. */
export const splatShout = (h: Happening, who: number) => {
  const shouts = SPLAT_SHOUTS[SNACKS[h.kind]!.id];
  return shouts[(h.n + who) % shouts.length]!;
};

/** What somebody shouts when they've been robbed. */
export function shoutFor(h: Happening): string {
  const name = h.kind >= 0 ? SNACKS[h.kind]!.name : 'lunch';
  return [`My ${name}!`, 'Hey!', 'Come back!', 'Bad bird!', `That’s my ${name}!`, 'Not again!'][h.n % 6]!;
}

/** How to play, for whatever you're playing with. */
export function helpText(using: Controls['using']): string {
  if (using === 'pad') return 'Left stick turns · ✕ (A) flaps up · R2 (RT) dives · □ (X) drops your snack';
  if (using === 'touch') return 'Drag on the left to turn · Hold Flap to go up · Hold Dive to swoop · Tap your snack to drop it';
  return 'A and D turn · Space flaps up · Shift dives · F drops your snack';
}

/** The snacks and what they're worth, on one line. */
export const pricesText = () => SNACKS.map((s) => `${s.icon} ${s.points}`).join('   ');

/** Whoever has the most points. More than one is a tie, and none at all means nobody got anything. */
export function winners(gulls: readonly Pick<GullView, 'id' | 'total'>[]): string[] {
  const most = Math.max(0, ...gulls.map((g) => g.total));
  return most === 0 ? [] : gulls.filter((g) => g.total === most).map((g) => g.id);
}

export function boardTitle(state: State, me: string, nameOf: (id: string) => string): string {
  const best = winners(state.gulls);
  const names = best.map((id) => (id === me ? 'You' : nameOf(id)));
  const list = names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names.at(-1)}` : names[0];
  if (state.phase === 'break') return best.length === 0 ? `Round ${state.round + 1}: nobody got a crumb!` : names.length > 1 ? `Round ${state.round + 1}: ${list} are level!` : `Round ${state.round + 1}: ${list} ${best[0] === me ? 'are' : 'is'} in front!`;
  if (best.length === 0) return 'Nobody got a crumb!';
  if (names.length > 1) return `🍟 ${list} tie!`;
  return best[0] === me ? '🍟 You win! Greediest gull!' : `🍟 ${list} wins! Greediest gull!`;
}
