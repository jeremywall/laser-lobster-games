import type { State } from './shared.ts';

/**
 * Something worth making a noise about. The countdown's ticks, your own shove, munching, peanuts landing, and the
 * animals muttering and wanting their money back come from the client.
 */
export type Cue =
  | 'go' | 'tick' | 'sign' | 'signGone' | 'right' | 'first' | 'cheer' | 'pick' | 'land'
  | 'grab' | 'drop' | 'shove' | 'shoveFar' | 'hit' | 'ouch' | 'mutter' | 'win' | 'finish'
  | 'knock' | 'bin' | 'caught' | 'chair' | 'monkey' | 'feed' | 'slop' | 'munch' | 'gasp' | 'yuck' | 'keys' | 'keysBack' | 'escape'
  | 'pair' | 'refund' | 'shop';

/** Compares two updates and works out what just happened. */
export function cuesFor(before: State, after: State, me: string): Cue[] {
  const cues = new Set<Cue>();
  if (after.phase !== before.phase) {
    if (after.phase === 'play') cues.add('go');
    if (after.phase === 'scores') cues.add('finish');
    if (after.phase === 'over') {
      cues.add(after.winners.includes(me) ? 'win' : 'finish');
      cues.add('shop');
    }
  }
  if (after.phase !== 'play') return [...cues];
  if (after.sign && after.sign.id !== before.sign?.id) cues.add('sign');
  if (!after.sign && before.sign) cues.add('signGone');
  if (after.peek && !before.peek) cues.add('monkey');
  if (after.gorilla?.does === 'knock' && !before.gorilla) cues.add('knock');
  if (after.feeding && !before.feeding) cues.add('feed');
  if (after.feeding?.ready && !before.feeding?.ready) cues.add('slop');
  if (after.props.some((p) => p.binned && before.props.some((q) => q.id === p.id && !q.binned))) cues.add('bin');
  if (after.keys && after.keys.by !== before.keys?.by) cues.add('keys');
  const escaped = after.players.some((p) => p.escapes > (before.players.find((q) => q.id === p.id)?.escapes ?? 0));
  if (escaped) cues.add('escape');
  else if (before.keys && !after.keys) cues.add('keysBack');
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
    if (isMe && p.partner !== null && p.partner !== old.partner) cues.add('pair');
    if (p.faces > old.faces) cues.add(isMe ? 'yuck' : 'gasp');
    if (p.timeouts > old.timeouts) cues.add('caught');
    if (p.out === 'chair' && old.out !== 'chair') cues.add('chair');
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
