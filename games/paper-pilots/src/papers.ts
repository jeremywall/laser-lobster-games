/** What your plane's folded out of. It's only for looks. */

export interface Paper { id: 'lined' | 'graph' | 'pizza' | 'tax' | 'map' | 'crayon'; name: string }
export const PAPERS: readonly Paper[] = [
  { id: 'lined', name: 'Lined' },
  { id: 'graph', name: 'Graph' },
  { id: 'pizza', name: 'Pizza menu' },
  { id: 'tax', name: 'Tax form' },
  { id: 'map', name: 'Treasure map' },
  { id: 'crayon', name: 'Crayon drawing' },
];
export const isPaper = (n: unknown): n is number => Number.isInteger(n) && (n as number) >= 0 && (n as number) < PAPERS.length;
