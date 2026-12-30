import { pickOne } from './random.ts';
import type { Random } from './random.ts';

/** Fur: the colors and patterns a cat can have. In a Style Contest players pick their own. */

export const COAT_COLORS = ['cream', 'ginger', 'gray', 'black', 'white', 'pink', 'blue'] as const;
export type CoatColor = (typeof COAT_COLORS)[number];

export const COAT_PATTERNS = ['patches', 'plain', 'tabby', 'spots', 'tuxedo'] as const;
export type CoatPattern = (typeof COAT_PATTERNS)[number];

export interface Coat {
  color: CoatColor;
  pattern: CoatPattern;
}

/** The cat everyone dresses together in Mystery Makeover. */
export const HOUSE_COAT: Coat = { color: 'cream', pattern: 'patches' };

/** `marks` is for stripes, spots and patches. */
export const COAT_PAINT: Record<CoatColor, { name: string; fur: string; marks: string }> = {
  cream: { name: 'Cream', fur: '#ffe3c2', marks: '#d9a06b' },
  ginger: { name: 'Ginger', fur: '#f7a955', marks: '#c4602a' },
  gray: { name: 'Gray', fur: '#aab0c0', marks: '#666c80' },
  black: { name: 'Black', fur: '#4d4659', marks: '#8d84a0' },
  white: { name: 'White', fur: '#fbf8f4', marks: '#e39a5c' },
  pink: { name: 'Pink', fur: '#ffb0d2', marks: '#e2609c' },
  blue: { name: 'Blue', fur: '#93c8f7', marks: '#4384d0' },
};

export const PATTERN_NAMES: Record<CoatPattern, string> = {
  patches: 'Patches', plain: 'Plain', tabby: 'Stripes', spots: 'Spots', tuxedo: 'Tuxedo',
};

export const isCoatColor = (value: unknown): value is CoatColor => (COAT_COLORS as readonly unknown[]).includes(value);
export const isCoatPattern = (value: unknown): value is CoatPattern => (COAT_PATTERNS as readonly unknown[]).includes(value);

export const randomCoat = (random: Random): Coat => ({ color: pickOne(COAT_COLORS, random), pattern: pickOne(COAT_PATTERNS, random) });
