import type { Fighter } from '../src/match.ts';
import { WEAPONS } from '../src/shared.ts';
import type { WeaponId } from '../src/shared.ts';

/** Everyone starts with only a mallet, so tests that shoot hand out a gun first, ready to fire. */
export function giveGuns(players: Fighter[], weapon: WeaponId = 'smg'): void {
  for (const p of players) {
    p.weapon = WEAPONS.indexOf(weapon);
    p.owned |= 1 << p.weapon;
  }
}
