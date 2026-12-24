import { AGES } from './history.ts';

/** What can be picked up. Each age has its own, in order. */
export const ITEMS = ['egg', 'lance', 'lasso', 'hose', 'hover'] as const;
export type ItemKind = (typeof ITEMS)[number];
export const itemFor = (age: number): ItemKind => ITEMS[Math.min(age, AGES.length - 1)]!;

export const ITEM_INFO: Record<ItemKind, { icon: string; name: string; does: string }> = {
  egg: { icon: '🐣', name: 'Dinosaur egg', does: 'drop it behind you' },
  lance: { icon: '🏇', name: 'Jousting lance', does: 'charge!' },
  lasso: { icon: '🤠', name: 'Lasso', does: 'catch whoever’s ahead' },
  hose: { icon: '💦', name: 'Garden hose', does: 'soak whoever’s ahead' },
  hover: { icon: '🛸', name: 'Hover boost', does: 'float over anything' },
};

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
