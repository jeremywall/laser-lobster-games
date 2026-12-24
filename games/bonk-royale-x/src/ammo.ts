import { hasWeapon, MALLET, WEAPONS } from './shared.ts';
import type { WeaponId } from './shared.ts';

/**
 * Limited ammo: how much each gun holds, comes with and gets from an ammo box, and how long it
 * takes to reload. The host picks Limited or Endless in the lobby (`ammo` in manifest.ts). With
 * Endless none of this happens: guns never run out or reload, and there are no ammo boxes.
 * `Match` runs the rules on the server; the browser uses the rest to draw them.
 */

export type AmmoMode = 'limited' | 'endless';
/** What the host picked, from the lobby's options. Anything it doesn't know is Limited, as new lobbies start. */
export function ammoModeOf(options: Readonly<Record<string, string>>): AmmoMode {
  return options.ammo === 'endless' ? 'endless' : 'limited';
}

export interface AmmoSpec {
  /** Shots it holds before it must be reloaded. A gun you find comes with this many loaded... */
  clip: number;
  /** ...and this many spare. */
  spare: number;
  /** Seconds to reload. */
  reload: number;
  /** Spare shots an ammo box gives it. */
  box: number;
}

// Change these to tune ammo.
/** The guns that use ammo. The mallet doesn't, nor does the archived flamethrower. */
export const AMMO: Partial<Record<WeaponId, AmmoSpec>> = {
  smg: { clip: 30, spare: 60, reload: 1.5, box: 30 },
  shotgun: { clip: 6, spare: 12, reload: 2.2, box: 6 },
  sniper: { clip: 4, spare: 8, reload: 2, box: 4 },
  rpg: { clip: 1, spare: 3, reload: 2.5, box: 1 },
  bubble: { clip: 3, spare: 6, reload: 2, box: 3 },
};
/** Once a gun has nothing left at all, it's this long after its last shot before you switch to something else. */
export const SWITCH_AFTER = 0.3;
/** Under this share of a full load, it's worth reloading... */
const TIME_TO_RELOAD = 1 / 3;
/** ...and with nothing spare, under this share it's nearly out. */
const NEARLY_OUT = 1 / 2;

/** [loaded, spare] */
export type Rounds = [number, number];

/** Ammo for a weapon by its index into WEAPONS, or undefined if it never runs out. */
export const ammoSpec = (weapon: number): AmmoSpec | undefined => AMMO[WEAPONS[weapon]!];
/** What a gun you find has with it. */
export function freshRounds(weapon: number): Rounds {
  const spec = ammoSpec(weapon);
  return spec ? [spec.clip, spec.spare] : [0, 0];
}
/** No ammo for anything: how everyone starts. */
export const noRounds = (): Rounds[] => WEAPONS.map((): Rounds => [0, 0]);
export const total = (rounds: Rounds) => rounds[0] + rounds[1];

/** Whether this weapon could be used: always true of one that needs no ammo. */
export function isUsable(owned: number, ammo: readonly Rounds[], weapon: number): boolean {
  return hasWeapon(owned, weapon) && (!ammoSpec(weapon) || total(ammo[weapon]!) > 0);
}
/** The guns they're carrying that use ammo. An ammo box gives some for each. */
export const gunsCarried = (owned: number) => WEAPONS.flatMap((_, i) => (hasWeapon(owned, i) && ammoSpec(i) ? [i] : []));

/**
 * Every gun, worst first. The later one is in WEAPONS the better, except the bubble gun: it can
 * hardly knock anyone out on its own, so any other gun beats it.
 */
export const GUNS_RANKED: readonly number[] = [
  WEAPONS.indexOf('bubble'), ...WEAPONS.flatMap((w, i) => (i === MALLET || w === 'bubble' ? [] : [i])),
];

/**
 * What to switch to when a gun runs out: the best gun that's ready to fire, else the best that
 * only needs reloading, else the mallet.
 */
export function nextWeapon(owned: number, ammo: readonly Rounds[]): number {
  const guns = GUNS_RANKED.filter((i) => isUsable(owned, ammo, i));
  return guns.findLast((i) => !ammoSpec(i) || ammo[i]![0] > 0) ?? guns.at(-1) ?? MALLET;
}

/**
 * How a gun's ammo is doing: 'full', 'fine', 'reload' (getting low, with more spare), 'low'
 * (nearly out for good) or 'empty'.
 */
export type Level = 'full' | 'fine' | 'reload' | 'low' | 'empty';
export function levelOf(weapon: number, [loaded, spare]: Rounds): Level {
  const spec = ammoSpec(weapon);
  if (!spec) return 'full';
  if (loaded + spare <= 0) return 'empty';
  if (spare <= 0 && loaded <= Math.max(1, spec.clip * NEARLY_OUT)) return 'low';
  if (spare > 0 && loaded <= spec.clip * TIME_TO_RELOAD) return 'reload';
  return loaded >= spec.clip ? 'full' : 'fine';
}

/** How many full loads they have left, over all their guns. Bots go looking for more when it's low. */
export function loadsLeft(owned: number, ammo: readonly Rounds[]): number {
  return gunsCarried(owned).reduce((sum, i) => sum + total(ammo[i]!) / ammoSpec(i)!.clip, 0);
}

// --- In your browser ---

/**
 * How many shots are loaded right now, as far as your own browser can tell. The server counts,
 * but its answers are a little old, so this takes off the shots you've fired since.
 */
export class LoadedGuess {
  private shots: number[] = [];

  /** You fired, at `now` in milliseconds. */
  shot(now: number): void {
    this.shots.push(now);
  }

  /** What's left of the server's count, when its answers are `lag` milliseconds old. */
  left(loaded: number, now: number, lag: number): number {
    this.shots = this.shots.filter((at) => at > now - lag);
    return Math.max(0, loaded - this.shots.length);
  }

  /** You changed weapon, or reloaded. */
  clear(): void {
    this.shots = [];
  }
}

/** Follows a reload the server says is happening, so it's drawn smoothly between its updates. */
export class ReloadClock {
  private weapon = -1;
  private endsAt = 0;
  /** How far it had got the last time anyone asked, for `steps`. */
  private was = 0;

  /** The server says this weapon has `left` seconds of reloading to go, or 0 for none. `now` is in milliseconds. */
  note(weapon: number, left: number, now: number): void {
    if (left <= 0) {
      this.weapon = -1;
      return;
    }
    const endsAt = now + left * 1000;
    if (this.weapon !== weapon || endsAt - this.endsAt > 400) {
      this.weapon = weapon;
      this.endsAt = endsAt;
      this.was = 0;
    } else {
      // Updates arrive unevenly, so follow them gently.
      this.endsAt += (endsAt - this.endsAt) * 0.1;
    }
  }

  /** How far into its reload this weapon is, 0 to 1, or null if it isn't reloading. */
  at(weapon: number, now: number): number | null {
    const spec = ammoSpec(weapon);
    if (!spec || weapon !== this.weapon) return null;
    return Math.min(1, Math.max(0, 1 - (this.endsAt - now) / (spec.reload * 1000)));
  }

  /** The sounds (see RELOAD_SOUNDS in reload.ts) it has reached since you last asked. */
  steps<T>(weapon: number, now: number, marks: readonly (readonly [number, T])[]): T[] {
    const at = this.at(weapon, now);
    if (at === null) return [];
    const reached = marks.filter(([mark]) => mark > this.was && mark <= at).map(([, sound]) => sound);
    this.was = Math.max(this.was, at);
    return reached;
  }
}
