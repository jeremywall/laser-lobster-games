import {
  DataSet, RegExpMatcher, englishDataset, englishRecommendedTransformers, pattern,
} from 'obscenity';

/**
 * Keeps rude words out of nicknames. Kids play here.
 *
 * The `obscenity` library does the real work: its English word list, plus its transformers that
 * see through look-alike letters (0→o, $→s, @→a), accents, Unicode look-alikes and repeated
 * letters. This file holds only what this site changes about it, so it's easy to tune.
 */

/**
 * Words in the library's list that are fine here. "Turd" is in a game's name (Turd Toss), so a
 * player naming themselves after it isn't being rude.
 */
const ALLOWED_WORDS = ['turd'];

/**
 * Innocent names and words the library would refuse because they contain a rude-looking piece.
 * Matched without case. The library already allows many (Cassie, Scunthorpe, Hancock, Essex...).
 */
const ALLOWED_TERMS = [
  'pussycat', // A cat. Kitty Dungeon is a game here.
  'shiitake',
  'cumin',
  'cockpit',
  'dickie',
  'dickson',
  'harshit', // A common Indian first name.
  'pissarro',
  'retardant',
];

/** Rude spellings the library misses. Written in obscenity's pattern syntax. */
const BLOCKED_PATTERNS = [
  pattern`phuck`,
  pattern`phuk`,
];

// A copy, so the library's own list isn't changed for anyone else using it.
const dataset = new DataSet<{ originalWord?: string }>().addAll(englishDataset)
  .removePhrasesIf((phrase) => ALLOWED_WORDS.includes(phrase.metadata?.originalWord ?? ''));
for (const blocked of BLOCKED_PATTERNS) dataset.addPhrase((p) => p.addPattern(blocked));

const built = dataset.build();
const matcher = new RegExpMatcher({
  ...built,
  whitelistedTerms: [...(built.whitelistedTerms ?? []), ...ALLOWED_TERMS],
  ...englishRecommendedTransformers,
});

/** What can sit between spelled-out letters, as in "b.a.d" or "b a d". */
const SEPARATORS = /[\s.,\-_*~'"`:;/\\|+=·•]+/u;

/**
 * Joins runs of one- and two-letter pieces, so "f u c k", "f.u.c.k" and "fu ck" are read as one
 * word. Longer pieces stay apart, so "Ana Lopez" isn't read as "analopez".
 */
function spelledOut(name: string): string[] {
  const runs: string[] = [];
  let run: string[] = [];
  const finish = () => {
    if (run.length >= 2) runs.push(run.join(''));
    run = [];
  };
  for (const piece of name.split(SEPARATORS)) {
    if (piece && Array.from(piece).length <= 2) run.push(piece);
    else finish();
  }
  finish();
  return runs;
}

/** True if the name has a rude word in it, even a disguised one. */
export function isRudeName(name: string): boolean {
  return matcher.hasMatch(name) || spelledOut(name).some((run) => matcher.hasMatch(run));
}
