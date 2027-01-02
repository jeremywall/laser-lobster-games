import type { Using } from './controls.ts';
import { angleTo, speedOf } from './physics.ts';
import type { State, Wreck } from './shared.ts';
import { DOUBLE_SECONDS, PLAY_SECONDS } from './tuning.ts';
import { BLAST, MINE, SLICK, WEAPONS } from './weapons.ts';
import type { WeaponId } from './weapons.ts';

/** What the screen says. */

export const clockText = (seconds: number) => {
  const s = Math.ceil(seconds - 1e-6);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};

const list = (names: string[]) => (names.length < 3 ? names.join(' and ') : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`);

/** The big words in the middle, or ''. `last` is the newest wreck with you in it, while it's news. */
export function bannerText(s: State, me: string, nameOf: (id: string) => string, last: Wreck | null): string {
  if (s.phase === 'ready') return s.clock > 1 ? String(Math.ceil(s.clock - 1)) : 'GO!';
  if (s.phase === 'done') {
    if (s.leaders.length === 1) return s.leaders[0] === me ? 'You win!' : `${nameOf(s.leaders[0]!)} wins!`;
    const names = s.leaders.filter((id) => id !== me).map(nameOf);
    return `${list(s.leaders.includes(me) ? ['You', ...names] : names)} share the win!`;
  }
  if (last) {
    const extra = last.worth > 1 ? ' ×2' : '';
    if (last.who !== me) return `You wrecked ${nameOf(last.who)}!${extra}`;
    return last.by ? `${nameOf(last.by)} wrecked you!` : 'You wrecked yourself!';
  }
  if (s.clock > PLAY_SECONDS - 1) return 'GO!';
  if (s.clock <= DOUBLE_SECONDS && s.clock > DOUBLE_SECONDS - 3) return 'Wrecks count double!';
  return '';
}

/** How each weapon is used, given the button for it. */
const HOW: Record<WeaponId, (fire: string) => string> = {
  laser: (fire) => `Hold ${fire} to fire the laser straight ahead.`,
  missile: (fire) => `${fire} fires a mixtape at the car in the diamond.`,
  mine: (fire) => `${fire} drops a disco mine behind you. Keep off it yourself!`,
  blast: (fire) => `${fire} sets off the boombox and shoves everyone near you away.`,
  slick: (fire) => `${fire} sprays a slippery puddle behind you.`,
  magnet: (fire) => `${fire} pulls the car in the diamond toward you. Ram it!`,
};

/** What's about to happen to you, or ''. The most urgent comes first. */
export function warningText(s: State, me: string, nameOf: (id: string) => string): string {
  const mine = s.cars.find((c) => c.id === me);
  if (s.phase !== 'play' || !mine || mine.wrecked > 0) return '';
  if (mine.slip > 0) return `${WEAPONS.slick.icon} You're slipping!`;
  const puller = s.cars.find((c) => c.pulls === me);
  if (puller) return `${WEAPONS.magnet.icon} ${nameOf(puller.id)} is pulling you in!`;
  if (s.missiles.some((m) => m[7] === me)) return `${WEAPONS.missile.icon} Missile coming!`;
  if (mine.safe > 0) return '';
  const loud = s.cars.find((c) => c.id !== me && c.charge > 0 && Math.hypot(c.x - mine.x, c.y - mine.y, c.z - mine.z) < BLAST.radius + 4);
  if (loud) return `${WEAPONS.blast.icon} Boombox! Get clear of ${nameOf(loud.id)}!`;
  const speed = speedOf(mine);
  /** Whether it's in the way within a second or so. */
  const ahead = (d: State['mines'][number], reach: number) => {
    const [x, y, z] = [d[2] - mine.x, d[3] - mine.y, d[4] - mine.z];
    const far = Math.hypot(x, z);
    return speed > 5 && Math.abs(y) < 5 && far < speed * 1.1 + reach && Math.abs(angleTo(mine.yaw, Math.atan2(x, z))) < Math.atan2(reach + 1.5, far);
  };
  if (s.mines.some((d) => ahead(d, MINE.trigger))) return `${WEAPONS.mine.icon} Mine ahead!`;
  if (s.puddles.some((d) => ahead(d, SLICK.radius))) return `${WEAPONS.slick.icon} Slippery ahead!`;
  return '';
}

/** `teach` is whether to say how the weapon you're holding works. */
export function helpText(s: State, me: string, using: Using, teach = false): string {
  const mine = s.cars.find((c) => c.id === me);
  if (!mine) return '';
  if (s.phase === 'play' && mine.wrecked > 0) return `Back in ${Math.ceil(mine.wrecked)}`;
  const fire = { keys: 'F', pad: 'L1 (LB)', touch: 'The big button' }[using];
  if (s.phase === 'play' && mine.weapon && teach) return HOW[mine.weapon](mine.weapon === 'laser' ? fire.replace('The', 'the') : fire);
  if (s.phase === 'done' || s.clock < PLAY_SECONDS - 6 && s.phase === 'play') return '';
  return {
    keys: 'Ram the others, and grab weapons from the glowing pads. WASD or the arrow keys drive, Shift is turbo, Space drifts, and F uses your weapon.',
    pad: 'Ram the others, and grab weapons from the glowing pads. R2 (RT) is gas, L2 (LT) brakes, R1 (RB) is turbo, □ (X) drifts, and L1 (LB) uses your weapon.',
    touch: 'Ram the others, and grab weapons from the glowing pads. Your car drives by itself: steer with ◀ and ▶, and use turbo to hit harder.',
  }[using];
}
