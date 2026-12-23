import { AGES } from './history.ts';
import { pointAt } from './track.ts';

/** What can be picked up. Each age has its own, in order. */
export const ITEMS = ['egg', 'lance', 'lasso', 'hose', 'hover'] as const;
export type ItemKind = (typeof ITEMS)[number];
export const itemFor = (age: number): ItemKind => ITEMS[Math.min(age, AGES.length - 1)]!;

export const ITEM_INFO: Record<ItemKind, { icon: string; name: string; does: string }> = {
  egg: { icon: '🐣', name: 'Dinosaur egg', does: 'drop it behind you' },
  lance: { icon: '🏇', name: 'Jousting lance', does: 'charge!' },
  lasso: { icon: '➰', name: 'Lasso', does: 'catch whoever’s ahead' },
  hose: { icon: '💦', name: 'Garden hose', does: 'soak whoever’s ahead' },
  hover: { icon: '🛸', name: 'Hover boost', does: 'float over anything' },
};

/** Rows of pick-ups across the track, clear of every spot and what it becomes: how far round, and how far to the right each is. */
const ROWS = [45, 285, 595, 930, 1105];
const SIDES = [-8, 0, 8];
export const PICKUPS = ROWS.flatMap((s) => SIDES.map((side) => ({ s, side, ...pointAt(s, side) })));

/** Everything that can hit you, for saying what did. */
export type Harm = 'egg' | 'lance' | 'lasso' | 'hose' | 'clippings' | 'herd' | 'dragon' | 'chickens' | 'vines';

/** Something on the track that somebody left there. */
export type ThingKind = 'egg' | 'baby' | 'puddle' | 'puff';
export const THINGS: readonly ThingKind[] = ['egg', 'baby', 'puddle', 'puff'];
export interface Thing {
  id: number;
  kind: ThingKind;
  x: number;
  z: number;
  /** Who left it. It never gets them. */
  by: string;
  /** Seconds it's been there, and seconds until it's gone. */
  old: number;
  left: number;
}
