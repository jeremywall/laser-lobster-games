import type { PlayerView, State } from './shared.ts';

/** Something worth making a noise about. */
export type Cue =
  | 'tick' | 'go' | 'coin' | 'jump' | 'swing' | 'fly' | 'friendFly' | 'land' | 'hopOn' | 'hopOff'
  | 'honk' | 'win' | 'finish';

/** Friends further away than this are too far to hear. */
const EARSHOT = 40;

/** Compares two updates and works out what just happened. Jumps, ticks, and honks come from elsewhere. */
export function cuesFor(before: State, after: State, me: string): Cue[] {
  const cues = new Set<Cue>();
  const find = (state: State, id: string): PlayerView | undefined => state.players.find((p) => p.id === id);
  const mine = find(after, me);
  if (after.phase !== before.phase) {
    if (after.phase === 'play') cues.add('go');
    if (after.phase === 'done') {
      const best = Math.max(0, ...after.players.map((p) => p.coins));
      cues.add(best > 0 && mine?.coins === best ? 'win' : 'finish');
    }
  }
  for (const p of after.players) {
    const old = find(before, p.id);
    if (!old) continue;
    const isMe = p.id === me;
    if (p.mode === 'fly' && old.mode !== 'fly') {
      if (isMe) cues.add('fly');
      else if (mine && Math.hypot(p.x - mine.x, p.z - mine.z) < EARSHOT) cues.add('friendFly');
    }
    if (!isMe) continue;
    if (p.coins > old.coins) cues.add('coin');
    if (p.bonking && !old.bonking) cues.add('swing');
    if (p.mode === 'dizzy' && old.mode === 'fly') cues.add('land');
    if (p.mode === 'ride' && old.mode === 'walk') cues.add('hopOn');
    if (p.mode === 'walk' && old.mode === 'ride') cues.add('hopOff');
  }
  return [...cues];
}
