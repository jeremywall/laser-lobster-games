import type { Award, AwardKind } from './awards.ts';
import type { Controls } from './controls.ts';
import { AREAS, AREA_LOOKS } from './office.ts';
import type { Office } from './office.ts';
import type { PlaneView, Result, State } from './shared.ts';
import { stageOf } from './surprise.ts';
import type { Surprise, SurpriseKind } from './surprise.ts';
import { CRUMPLES } from './tuning.ts';

/** What the screen says, worked out from the state, so the tests can read it without a browser. */

export const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;
export const placeText = (place: number) => ['1st', '2nd', '3rd'][place] ?? `${place + 1}th`;

export const timeText = (seconds: number) => `${Math.floor(seconds / 60)}:${(Math.floor(seconds * 10) / 10 % 60).toFixed(1).padStart(4, '0')}`;

/** The big words in the middle. */
export function bannerText(state: State, mine: PlaneView | undefined): string {
  if (state.phase === 'ready') return String(Math.max(1, Math.ceil(state.clock)));
  if (state.phase !== 'race') return '';
  if (state.time < 1.1) return 'Fly!';
  // For a moment, and then it's out of the way of whoever you're watching.
  if (mine?.out != null && state.time - mine.out < 3) return `Out in ${placeText(mine.place)}!`;
  return state.last && state.clock <= 5 && state.clock > 0 ? String(Math.ceil(state.clock)) : '';
}

/** The clock in the corner: how long you've been flying, and how long's left once somebody's out. */
export const clockText = (state: State) => (state.phase !== 'race' ? '0:00' : state.last ? `0:${String(Math.ceil(state.clock)).padStart(2, '0')}` : timeText(state.time).slice(0, -2));

/** A hint about how you're flying, or nothing. */
export const warningText = (plane: { stalled: boolean }, backward = false) => (plane.stalled ? 'Stalling! Nose down' : backward ? 'Wrong way! Turn around' : '');

/** How to play, for whatever you're playing with. */
export function helpText(using: Controls['using'], flipped: boolean): string {
  const [up, down] = flipped ? ['S', 'W'] : ['W', 'S'];
  const [stickUp, stickDown] = flipped ? ['down', 'up'] : ['up', 'down'];
  if (using === 'pad') return `Left stick steers · ${stickUp} for nose up · ${stickDown} for nose down`;
  if (using === 'touch') return `Drag your thumb to steer · ${stickUp} for nose up · ${stickDown} for nose down`;
  return `A and D steer · ${up} for nose up · ${down} for nose down`;
}

/** How to throw what you're holding. */
export const throwText = (using: Controls['using']) => `Drawers have things to throw: ${using === 'pad' ? '✕ (A)' : using === 'touch' ? 'the Throw button' : 'Space'} throws`;

/** What's wrong with your plane right now, a few words each. */
export function troubles(p: Pick<PlaneView, 'crumple' | 'soggy' | 'heavy'>): string[] {
  return [
    ...(p.crumple > 0 ? [`📄 Crumpled ${'●'.repeat(p.crumple)}${'○'.repeat(CRUMPLES - p.crumple)}`] : []),
    ...(p.soggy > 0 ? [`💧 Soggy ${Math.ceil(p.soggy)}`] : []),
    ...(p.heavy > 0 ? [`📎 Nose-heavy ${Math.ceil(p.heavy)}`] : []),
  ];
}

/** Whoever has the most points. More than one is a tie. */
export function winners(results: readonly Pick<Result, 'id' | 'total'>[]): string[] {
  const most = Math.max(0, ...results.map((r) => r.total));
  return most === 0 ? [] : results.filter((r) => r.total === most).map((r) => r.id);
}

export function boardTitle(state: State, me: string, nameOf: (id: string) => string): string {
  const results = state.results ?? [];
  const called = (id: string) => (id === me ? 'You' : nameOf(id));
  if (state.phase === 'break') {
    const first = results.find((r) => r.place === 0);
    if (!first) return `Race ${state.race + 1} is over!`;
    return first.out === null ? `Race ${state.race + 1}: ${called(first.id)} got the furthest!` : `Race ${state.race + 1}: ${called(first.id)} got out first!`;
  }
  const best = winners(results).map(called);
  if (best.length === 0) return 'That’s all the races!';
  if (best.length > 1) return `✈️ ${best.slice(0, -1).join(', ')} and ${best.at(-1)} tie!`;
  return best[0] === 'You' ? '✈️ You win! Top of the paper pile!' : `✈️ ${best[0]} wins! Top of the paper pile!`;
}

/** How somebody did in the race just gone: their time, or how far they got. */
export const resultText = (r: Result) => (r.out !== null ? timeText(r.out) : `${Math.round(r.share * 100)}% there`);

/** Tonight's way through, an area at a time. */
export const routeText = (order: readonly number[]) => [...order.map((n) => { const { emoji, name } = AREA_LOOKS[AREAS[n]!]; return `${emoji} ${name}`; }), '🪟 Window'].join(' → ');

const SURPRISE_WORDS: Record<SurpriseKind, { emoji: string; coming: (where: string) => string; now: string }> = {
  cat: { emoji: '🐈', coming: (where) => `The office cat’s waking up in ${where}! Keep away from its tower`, now: 'The cat’s about' },
  vacuum: { emoji: '🤖', coming: (where) => `The robot vacuum’s starting up in ${where}! Fly high`, now: 'Vacuum running' },
  sprinklers: { emoji: '💦', coming: (where) => `The sprinklers are about to go off in ${where}!`, now: 'Sprinklers on' },
  cleaner: { emoji: '🍃', coming: (where) => `The night cleaner’s got the leaf blower out in ${where}!`, now: 'Leaf blower' },
};
export const surpriseEmoji = (kind: SurpriseKind) => SURPRISE_WORDS[kind].emoji;
/** Where a surprise is, for the middle of a sentence. */
const whereIs = (s: Surprise, office: Office) => { const name = office.sections[s.section]!.plan.name; return `the ${name === 'mail' ? 'mail room' : AREA_LOOKS[name].name.toLowerCase()}`; };
/** The warning just before one. */
export const surpriseText = (s: Surprise, office: Office) => `${SURPRISE_WORDS[s.kind].emoji} ${SURPRISE_WORDS[s.kind].coming(whereIs(s, office))}`;
/** What stays on the screen while one's coming or going on, or nothing. */
export function alertText(surprises: readonly Surprise[], time: number, office: Office): string {
  return surprises.filter((s) => ['warning', 'going'].includes(stageOf(s, time).stage)).map((s) => {
    const { emoji, now } = SURPRISE_WORDS[s.kind];
    return `${emoji} ${stageOf(s, time).stage === 'warning' ? 'Watch out' : now}: ${whereIs(s, office)}`;
  }).join(' · ');
}

const AWARD_WORDS: Record<AwardKind, { title: string; says: (n: number) => string }> = {
  crumpled: { title: '🗞️ Most crumpled', says: (n) => `bumped ${plural(n, 'time')}, hard` },
  soggy: { title: '💧 Soggiest', says: (n) => `soaked ${plural(n, 'time')}` },
  shredded: { title: '🎊 Most shredded', says: (n) => `${plural(n, 'trip')} through the shredder` },
  threw: { title: '📎 Office menace', says: (n) => `hit rivals ${plural(n, 'time')}` },
  hit: { title: '🎯 Notice board', says: (n) => `got hit ${plural(n, 'time')}` },
  crashed: { title: '🧹 Floor inspector', says: (n) => `landed on it ${plural(n, 'time')}` },
  ducts: { title: '🕳️ Duct tourist', says: (n) => `${plural(n, 'trip')} through the ducts` },
  switches: { title: '💡 Meddler', says: (n) => `pulled ${plural(n, 'cord')}` },
  taped: { title: '🩹 Mostly tape', says: (n) => `taped up ${plural(n, 'time')}` },
  batted: { title: '🐈 Cat toy', says: (n) => `batted ${plural(n, 'time')}` },
  vacuumed: { title: '🤖 Dust bunny', says: (n) => `vacuumed up ${plural(n, 'time')}` },
  putted: { title: '⛳ Hole in one', says: (n) => `putted ${plural(n, 'time')}` },
  slapped: { title: '📄 Paper cut', says: (n) => `hit by ${plural(n, 'flying sheet')}` },
  spotless: { title: '✨ Fresh off the printer', says: () => 'not a crease to report' },
};
export const awardText = (a: Award) => ({ title: AWARD_WORDS[a.what].title, says: AWARD_WORDS[a.what].says(a.num) });
