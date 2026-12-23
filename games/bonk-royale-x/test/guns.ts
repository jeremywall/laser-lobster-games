import { freshRounds } from '../src/ammo.ts';
import type { Fighter } from '../src/match.ts';
import { hasWeapon, WEAPONS } from '../src/shared.ts';
import type { WeaponId } from '../src/shared.ts';

/** Everyone starts with only a mallet, so tests that shoot hand out a gun first, loaded and ready to fire. */
export function giveGuns(players: Fighter[], weapon: WeaponId = 'smg'): void {
  for (const p of players) {
    p.weapon = WEAPONS.indexOf(weapon);
    p.owned |= 1 << p.weapon;
    p.ammo[p.weapon] = freshRounds(p.weapon);
  }
}

/** Fills up every gun they've been given, so a test can fire as much as it likes. */
export function fillGuns(players: Fighter[]): void {
  for (const p of players) p.ammo = WEAPONS.map((_, i) => (hasWeapon(p.owned, i) ? [999, 999] : [0, 0]));
}
