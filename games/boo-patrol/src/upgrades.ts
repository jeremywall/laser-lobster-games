import { RAINCOATS } from './tuning.ts';

/** The upgrades the crew votes on between rounds. What each one does, in numbers, is in tuning.ts. */

export type Upgrade = 'beams' | 'pull' | 'trap' | 'shoes' | 'coats';
/** 0 is without it, 1 is with it and 2 is the super kind, for good pay. */
export type Level = 0 | 1 | 2;
export type Upgrades = Record<Upgrade, Level>;
export interface Offer { id: Upgrade; level: 1 | 2 }

export const noUpgrades = (): Upgrades => ({ beams: 0, pull: 0, trap: 0, shoes: 0, coats: 0 });

interface About { emoji: string; name: [string, string]; what: [string, string] }
export const UPGRADES: Record<Upgrade, About> = {
  beams: {
    emoji: '🧊',
    name: ['Cooler beams', 'Super-cool beams'],
    what: ['Beams last half as long again before they overheat', 'Beams last more than twice as long before they overheat'],
  },
  pull: {
    emoji: '💪',
    name: ['Stronger pull', 'Super-strong pull'],
    what: ['Drag ghosts a third faster', 'Drag ghosts 70% faster'],
  },
  trap: {
    emoji: '🧰',
    name: ['Double trap', 'Two double traps'],
    what: ['The red trap holds 2 ghosts', 'Both traps hold 2 ghosts'],
  },
  shoes: {
    emoji: '👟',
    name: ['Faster shoes', 'Super-fast shoes'],
    what: ['Everyone walks 15% faster', 'Everyone walks 30% faster'],
  },
  coats: {
    emoji: '🧥',
    name: ['Raincoats', 'Super raincoats'],
    what: [`Slime slides off, ${RAINCOATS[1]} times each a round`, 'Slime always slides right off'],
  },
};

export const nameOfUpgrade = ({ id, level }: Offer) => UPGRADES[id].name[level - 1]!;
export const whatItDoes = ({ id, level }: Offer) => UPGRADES[id].what[level - 1]!;
