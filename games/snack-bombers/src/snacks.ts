/** The snacks, in the order the state numbers them. `weight` is 0 (nothing) to 1. */
export const SNACKS = [
  { id: 'fries', name: 'fries', icon: '🍟', points: 1, weight: 0.05 },
  { id: 'hotdog', name: 'hot dog', icon: '🌭', points: 2, weight: 0.25 },
  { id: 'icecream', name: 'ice cream', icon: '🍦', points: 2, weight: 0.2 },
  { id: 'soda', name: 'soda', icon: '🥤', points: 2, weight: 0.25 },
  { id: 'watermelon', name: 'watermelon', icon: '🍉', points: 4, weight: 0.85 },
  { id: 'pizza', name: 'pizza', icon: '🍕', points: 5, weight: 0.95 },
] as const;

export type SnackId = (typeof SNACKS)[number]['id'];
/** An index into SNACKS. */
export type SnackKind = number;

export const FRIES = 0;
export const HOT_DOG = 1;
export const ICE_CREAM = 2;
export const SODA = 3;
export const WATERMELON = 4;
export const PIZZA = 5;

/** The ones worth a slow trip home. */
export const isBig = (kind: SnackKind) => kind === WATERMELON || kind === PIZZA;
