import type { State } from './types.ts';

/** Something worth making a noise about. */
export type Cue = 'tick' | 'go' | 'pop' | 'gold' | 'friendPop' | 'friendGold' | 'win' | 'finish';

/** Compares two updates and works out what just happened. Ticks come from the clock instead. */
export function cuesFor(before: State, after: State, me: string): Cue[] {
  const cues: Cue[] = [];
  if (after.phase !== before.phase) {
    if (after.phase === 'zapping') cues.push('go');
    if (after.phase === 'done') {
      const best = Math.max(0, ...Object.values(after.scores));
      cues.push(best > 0 && after.scores[me] === best ? 'win' : 'finish');
    }
  }
  const zap = after.lastZap;
  if (zap && zap.bubbleId !== before.lastZap?.bubbleId) {
    const gold = before.bubbles.find((b) => b.id === zap.bubbleId)?.gold;
    if (zap.playerId === me) cues.push(gold ? 'gold' : 'pop');
    else cues.push(gold ? 'friendGold' : 'friendPop');
  }
  return cues;
}
