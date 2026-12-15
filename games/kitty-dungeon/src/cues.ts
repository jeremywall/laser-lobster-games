import type { State } from './shared.ts';

/** Something worth making a noise about. Footsteps come from elsewhere. */
export type Cue = 'tick' | 'go' | 'scare' | 'friendScare' | 'glow' | 'hint' | 'win' | 'finish';

/** Friends further away than this, in units, are too far to hear. A block is 3. */
const EARSHOT = 12;

/** Compares two updates and works out what just happened. */
export function cuesFor(before: State, after: State, me: string): Cue[] {
  const cues = new Set<Cue>();
  if (after.phase === 'ready') {
    const second = Math.ceil(after.clock);
    if (second >= 1 && second <= 3 && (before.phase !== 'ready' || Math.ceil(before.clock) !== second)) cues.add('tick');
  }
  if (after.phase !== before.phase) {
    if (after.phase === 'explore') cues.add('go');
    if (after.phase === 'done') cues.add(after.winners.includes(me) ? 'win' : 'finish');
  }
  if (after.hint && !before.hint) cues.add('hint');

  const mine = after.players.find((p) => p.id === me);
  const wasMine = before.players.find((p) => p.id === me);
  if (after.scare && after.scare.id !== before.scare?.id) cues.add('scare');
  if (mine?.glow && !wasMine?.glow) cues.add('glow');
  // Your own kitten is loud enough to drown out anyone else's.
  if (!cues.has('scare') && mine) {
    for (const p of after.players) {
      const old = before.players.find((q) => q.id === p.id);
      if (p.id === me || !old || old.startled || !p.startled) continue;
      if (Math.hypot(p.x - mine.x, p.z - mine.z) < EARSHOT) cues.add('friendScare');
    }
  }
  return [...cues];
}
