import type { State } from './shared.ts';

/** Something worth making a noise about. The countdown's ticks, your own shove, peanuts landing and muttering come from the client. */
export type Cue =
  | 'go' | 'tick' | 'sign' | 'signGone' | 'right' | 'first' | 'cheer' | 'pick' | 'land'
  | 'grab' | 'drop' | 'shove' | 'shoveFar' | 'hit' | 'ouch' | 'mutter' | 'win' | 'finish';

/** Compares two updates and works out what just happened. */
export function cuesFor(before: State, after: State, me: string): Cue[] {
  const cues = new Set<Cue>();
  if (after.phase !== before.phase) {
    if (after.phase === 'play') cues.add('go');
    if (after.phase === 'scores') cues.add('finish');
    if (after.phase === 'over') cues.add(after.winners.includes(me) ? 'win' : 'finish');
  }
  if (after.phase !== 'play') return [...cues];
  if (after.sign && after.sign.id !== before.sign?.id) cues.add('sign');
  if (!after.sign && before.sign) cues.add('signGone');
  for (const p of after.players) {
    const old = before.players.find((q) => q.id === p.id);
    if (!old) continue;
    const isMe = p.id === me;
    if (p.firsts > old.firsts) {
      cues.add('cheer');
      if (isMe) cues.add('first');
    } else if (isMe && p.doing && !old.doing) {
      cues.add('right');
    }
    if (p.shoved > old.shoved) cues.add(isMe ? 'ouch' : 'hit');
    else if (isMe && p.score > old.score) cues.add('pick');
    if (!isMe && p.shoves > old.shoves) cues.add('shoveFar');
  }
  const held = (s: State) => s.props.find((p) => p.by === me)?.id;
  const had = held(before);
  const has = held(after);
  if (has !== undefined && has !== had) cues.add('grab');
  else if (has === undefined && had !== undefined) cues.add('drop');
  return [...cues];
}
