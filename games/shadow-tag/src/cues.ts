import type { State } from './shared.ts';
import { SHADE_WARNING } from './tuning.ts';

/** Something worth making a noise about. The countdown's ticks and your own stomp come from the client. */
export type Cue =
  | 'go' | 'tick' | 'stomp' | 'stompFar' | 'hit' | 'hitFar' | 'stumble' | 'shadeLow' | 'shadeOut' | 'shadeBack'
  | 'powerUp' | 'power' | 'powerFar' | 'stretched' | 'powerEnd'
  | 'cloudComing' | 'cloudOver' | 'cloudGone' | 'win' | 'finish';

/** Compares two updates and works out what just happened. */
export function cuesFor(before: State, after: State, me: string): Cue[] {
  const cues = new Set<Cue>();
  if (after.phase !== before.phase) {
    if (after.phase === 'play') cues.add('go');
    if (after.phase === 'scores') cues.add('finish');
    if (after.phase === 'over') cues.add(after.winners.includes(me) ? 'win' : 'finish');
  }
  const was = before.players.find((p) => p.id === me);
  const is = after.players.find((p) => p.id === me);
  const scored = !!was && !!is && is.score > was.score;
  if (scored) cues.add('hit');
  for (const p of after.players) {
    const old = before.players.find((q) => q.id === p.id);
    if (!old) continue;
    if (p.stomped > old.stomped) {
      if (p.id === me) cues.add('stumble');
      else if (!scored) cues.add('hitFar');
    }
    if (p.id !== me && p.stomps > old.stomps) cues.add('stompFar');
  }
  if (after.phase === 'play' && after.powerUp && !before.powerUp) cues.add('powerUp');
  for (const p of after.players) {
    const old = before.players.find((q) => q.id === p.id);
    if (p.power && !old?.power) cues.add(p.id === me ? 'power' : p.power.kind === 'stretch' ? 'stretched' : 'powerFar');
    if (p.id === me && after.phase === 'play' && old?.power && !p.power) cues.add('powerEnd');
  }
  if (after.phase === 'play' && before.phase === 'play') {
    const over = (s: State) => s.cloud?.wait === 0;
    if (after.cloud && !before.cloud) cues.add('cloudComing');
    if (over(after) && !over(before)) cues.add('cloudOver');
    if (over(before) && !over(after)) cues.add('cloudGone');
  }
  // A new round refills everyone's shade, which isn't worth a noise.
  if (was && is && before.phase === 'play' && after.phase === 'play') {
    if (is.usedUp && !was.usedUp) cues.add('shadeOut');
    else if (!is.usedUp && was.usedUp) cues.add('shadeBack');
    else if (is.shade <= SHADE_WARNING && was.shade > SHADE_WARNING) cues.add('shadeLow');
  }
  return [...cues];
}
