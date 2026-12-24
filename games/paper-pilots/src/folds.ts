/** The four ways to be folded. */

export interface Fold {
  id: 'dart' | 'glider' | 'stunt' | 'ball';
  name: string;
  /** One line for the picker. */
  says: string;
  /** Stars out of 5, for the picker. */
  speed: number;
  turning: number;
  floating: number;
  /** How much the air holds it back: less is faster. */
  drag: number;
  /** Radians a second at a full turn. */
  turn: number;
  /** How fast it sinks when it's level, in units a second. */
  sink: number;
  /** How much rising air does for it. */
  lift: number;
  /** The nose sits here when it's left alone, in radians. */
  trim: number;
}

export const FOLDS: readonly Fold[] = [
  { id: 'dart', name: 'Dart', says: 'Super fast, but turns badly', speed: 5, turning: 1, floating: 3, drag: 0.006, turn: 1.15, sink: 1.45, lift: 1, trim: -0.1 },
  { id: 'glider', name: 'Glider', says: 'Floats for ages, but it’s slow', speed: 2, turning: 3, floating: 5, drag: 0.0135, turn: 1.6, sink: 0.3, lift: 1.05, trim: -0.1 },
  { id: 'stunt', name: 'Stunt', says: 'Tight turns, good all round', speed: 3, turning: 5, floating: 3, drag: 0.0085, turn: 2.5, sink: 1, lift: 1, trim: -0.1 },
  { id: 'ball', name: 'Crumpled Ball', says: 'Flies terribly, bounces, never crashes on the floor', speed: 2, turning: 4, floating: 1, drag: 0, turn: 2.2, sink: 0, lift: 1, trim: 0 },
];
export const DART = 0;
export const GLIDER = 1;
export const STUNT = 2;
export const BALL = 3;

export const isFold = (n: unknown): n is number => Number.isInteger(n) && (n as number) >= 0 && (n as number) < FOLDS.length;
