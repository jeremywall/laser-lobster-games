import type { Using } from './controls.ts';
import type { State, Wreck } from './shared.ts';
import { DOUBLE_SECONDS, PLAY_SECONDS } from './tuning.ts';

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

export function helpText(s: State, me: string, using: Using): string {
  const mine = s.cars.find((c) => c.id === me);
  if (!mine) return '';
  if (s.phase === 'play' && mine.wrecked > 0) return `Back in ${Math.ceil(mine.wrecked)}`;
  const fire = { keys: 'F', pad: 'L1 (LB)', touch: 'the big button' }[using];
  if (s.phase === 'play' && mine.weapon && s.clock > PLAY_SECONDS - 60) return `Hold ${fire} to fire`;
  if (s.phase === 'done' || s.clock < PLAY_SECONDS - 10 && s.phase === 'play') return '';
  return {
    keys: 'Ram the others, and grab weapons from the glowing pads. WASD or the arrow keys drive, Shift is turbo, Space drifts, and F uses your weapon.',
    pad: 'Ram the others, and grab weapons from the glowing pads. R2 (RT) is gas, L2 (LT) brakes, R1 (RB) is turbo, □ (X) drifts, and L1 (LB) uses your weapon.',
    touch: 'Ram the others, and grab weapons from the glowing pads. Your car drives by itself: steer with ◀ and ▶, and use turbo to hit harder.',
  }[using];
}
