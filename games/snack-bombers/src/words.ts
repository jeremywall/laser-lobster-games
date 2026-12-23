import { SNACKS } from './snacks.ts';
import type { SnackId } from './snacks.ts';
import type { Controls } from './controls.ts';
import type { Award, AwardKind } from './awards.ts';
import { FLOCKS } from './flocks.ts';
import type { GullView, Happening, State } from './shared.ts';
import { RUSH_SECONDS } from './tuning.ts';
import { WARN_SECONDS } from './wave.ts';

/** What the screen says, worked out from the state, so the tests can read it without a browser. */

export const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

export const isRush = (state: State) => state.phase === 'play' && state.clock <= RUSH_SECONDS;

/** The big words in the middle. `sinceStart` is how long the round's been going. */
export function bannerText(state: State, sinceStart: number): string {
  if (state.phase === 'ready') return String(Math.max(1, Math.ceil(state.clock)));
  if (state.phase !== 'play') return '';
  if (sinceStart < 1) return 'Swoop!';
  if (state.clock <= RUSH_SECONDS && state.clock > RUSH_SECONDS - 2.2) return 'Double points!';
  // From the horn until it's in.
  if (state.wave >= 0 && state.time - state.wave < WARN_SECONDS) return '🌊 Big wave!';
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
  if (h.what === 'horn') return '🌊 The sea’s pulling back… here comes a big wave!';
  if (h.what === 'wave') return '🌊 Everything’s off out to sea! Grab the snacks';
  if (!mine && h.whom !== me && !h.mates?.includes(me)) return null;
  const flock = h.flock === undefined ? null : FLOCKS[h.flock]!;
  const whom = () => nameOf(h.whom!);
  /** The nest that's being robbed. */
  const [theirs, yours] = flock ? [`the ${flock.name}’s`, 'your flock’s'] : [h.whom ? `${whom()}’s` : '', 'your'];
  const grab = snack ? ` Grab the ${snack.name}!` : '';
  const gone = snack ? ` There ${snack.id === 'fries' ? 'go' : 'goes'} your ${snack.name}!` : '';
  switch (h.what) {
    case 'steal': case 'catch': return `${snack!.icon} You’ve got ${some(h.kind)}! Take ${themOrIt(h.kind)} home, or drop ${themOrIt(h.kind)} on somebody`;
    case 'home': return `${snack!.icon} ${plural(h.num ?? 0, 'point')}!`;
    case 'bump': return mine ? `💥 You bumped ${whom()}!${grab}` : `💥 ${nameOf(h.who)} bumped you!${gone}`;
    case 'splat': return h.num ? `🎯 Splat! ${h.num > 1 ? `${h.num} in one go! ` : ''}${plural(h.num, 'point')}!` : null;
    case 'bonk': return mine ? `${SNACKS[h.bomb!]!.icon} You got ${whom()} with ${some(h.bomb!)}!${grab}` : `${SNACKS[h.bomb!]!.icon} ${nameOf(h.who)} got you with ${some(h.bomb!)}!${gone}`;
    case 'rob': return mine ? `🪺 Robbing ${theirs} nest… sit tight!` : `🚨 ${nameOf(h.who)} is robbing ${yours} nest!`;
    case 'robbed': return mine ? `${snack!.icon} You took ${theirs} ${snack!.name}! Get ${themOrIt(h.kind)} home` : `🚨 ${nameOf(h.who)} took ${yours} ${snack!.name}! You lose ${plural(h.num ?? 0, 'point')}`;
    case 'saved': return mine ? `🪺 You got nothing from ${theirs} nest` : `😅 Phew! ${flock ? 'Your flock’s nest' : 'Your nest'} is safe`;
    case 'aim': return '✨ The water gun kid is aiming at you. Turn!';
    case 'soak': return '💦 Soaked! You can’t flap for 2 seconds';
    case 'bite': return snack ? `🐶 The dog made you drop your ${snack.name}!` : '🐶 Woof! That was close';
    case 'swat': return `☂️ Granny swatted you!${gone}`;
    case 'tangle': return '🪁 Tangled in a kite string! Look out for the stripy ones';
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
  return 'A and D turn · Space flaps up · Shift or E dives · F drops your snack';
}

/** The snacks and what they're worth, on one line. */
export const pricesText = () => SNACKS.map((s) => `${s.icon} ${s.points}`).join('   ');

type Scored = Pick<GullView, 'id' | 'total'> & { flock?: number };

/** What each flock's got: everybody's points in it added up. */
export const flockTotals = (gulls: readonly Scored[]): number[] => FLOCKS.map((_, f) => gulls.reduce((sum, g) => sum + (g.flock === f ? g.total : 0), 0));

/** Whoever has the most points, or everyone in the flock that has. More than one gull or flock is a tie, and none at all means nobody got anything. */
export function winners(gulls: readonly Scored[]): string[] {
  const flocks = flockTotals(gulls);
  const standing = (g: Scored) => ((g.flock ?? -1) >= 0 ? flocks[g.flock!]! : g.total);
  const most = Math.max(0, ...gulls.map(standing));
  return most === 0 ? [] : gulls.filter((g) => standing(g) === most).map((g) => g.id);
}

function flocksTitle(state: State): string {
  const [first, second] = flockTotals(state.gulls) as [number, number];
  const best = FLOCKS[first >= second ? 0 : 1];
  const over = state.phase === 'over';
  const round = `Round ${state.round + 1}: `;
  if (first === 0 && second === 0) return over ? 'Nobody got a crumb!' : `${round}nobody got a crumb!`;
  if (first === second) return over ? '🍟 It’s a tie! Both flocks are as greedy as each other!' : `${round}both flocks are level!`;
  return over ? `${best.icon} The ${best.name} wins! Greediest flock!` : `${round}the ${best.name} is in front!`;
}

export function boardTitle(state: State, me: string, nameOf: (id: string) => string): string {
  if (state.gulls.some((g) => g.flock >= 0)) return flocksTitle(state);
  const best = winners(state.gulls);
  const names = best.map((id) => (id === me ? 'You' : nameOf(id)));
  const list = names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names.at(-1)}` : names[0];
  if (state.phase === 'break') return best.length === 0 ? `Round ${state.round + 1}: nobody got a crumb!` : names.length > 1 ? `Round ${state.round + 1}: ${list} are level!` : `Round ${state.round + 1}: ${list} ${best[0] === me ? 'are' : 'is'} in front!`;
  if (best.length === 0) return 'Nobody got a crumb!';
  if (names.length > 1) return `🍟 ${list} tie!`;
  return best[0] === me ? '🍟 You win! Greediest gull!' : `🍟 ${list} wins! Greediest gull!`;
}

const AWARDS: Record<AwardKind, readonly [icon: string, title: string, why: (n: number) => string]> = {
  stolen: ['🍟', 'Stickiest beak', (n) => `${plural(n, 'snack')} stolen`],
  splat: ['🎯', 'Best splat', (n) => (n === 1 ? 'Got somebody right on the head' : `${n} in one go`)],
  soaked: ['💦', 'Soggiest bird', (n) => `Soaked ${times(n)}`],
  robbed: ['🦹', 'Biggest thief', (n) => `Robbed ${n === 1 ? 'a nest' : `nests ${times(n)}`}`],
  tangled: ['🪁', 'Kite magnet', (n) => `Tangled up ${times(n)}`],
  swatted: ['☂️', 'Granny’s favorite', (n) => `Swatted ${times(n)}`],
  bitten: ['🐶', 'The dog’s best friend', (n) => `Caught ${times(n)}`],
  fished: ['🎣', 'Gone fishing', (n) => `${plural(n, 'snack')} out of the sea`],
  big: ['💪', 'Heavy lifter', (n) => `${plural(n, 'giant snack')} brought home`],
  bonked: ['💥', 'Flying menace', (n) => `Knocked into gulls ${times(n)}`],
  ouch: ['🤕', 'Most ruffled feathers', (n) => `Knocked about ${times(n)}`],
  angel: ['😇', 'Suspiciously well behaved', () => 'We’re watching you'],
};
const times = (n: number) => (n === 1 ? 'once' : n === 2 ? 'twice' : `${n} times`);
/** What an award's called, and why they got it. */
export function awardText({ what, num }: Award): { icon: string; title: string; why: string } {
  const [icon, title, why] = AWARDS[what];
  return { icon, title, why: why(num) };
}

/** The time of day, for the start of each round. */
export const dayName = (day: number) => (day < 0.15 ? '🌅 Morning' : day < 0.4 ? '☀️ Late morning' : day < 0.65 ? '🌞 Afternoon' : day < 0.9 ? '⛅ Late afternoon' : '🌇 Sunset');
