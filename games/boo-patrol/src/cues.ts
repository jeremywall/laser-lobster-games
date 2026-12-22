import type { State } from './shared.ts';

/** Something worth making a noise about. The beam's hum and the scanner's beeps are separate, in sounds.ts. */
export type Cue =
  | 'tick' | 'go' | 'step' | 'lock' | 'wriggle' | 'flush' | 'warn' | 'slime' | 'clean' | 'blast'
  | 'pickUp' | 'slide' | 'open' | 'snap' | 'raid' | 'breakout' | 'bank' | 'win' | 'lose' | 'retry';

/** Compares two updates and works out what just happened. */
export function cuesFor(before: State, after: State): Cue[] {
  const cues = new Set<Cue>();
  if (after.phase !== before.phase) {
    if (after.phase === 'play') cues.add('go');
    if (after.phase === 'lost') cues.add('lose');
    if (after.phase === 'over') cues.add(after.won ? 'win' : 'lose');
    if (after.phase === 'ready') cues.add('retry');
  }
  if (after.locks > before.locks) cues.add('lock');
  if (after.wriggles > before.wriggles) cues.add('wriggle');
  if (after.flushes > before.flushes) cues.add('flush');
  if (after.catches > before.catches) cues.add('snap');
  if (after.breakouts > before.breakouts) cues.add('breakout');
  if (after.slides > before.slides) cues.add('slide');
  if (after.opens > before.opens) cues.add('open');
  if (after.blast.n > before.blast.n) cues.add('blast');
  // Not when the count drops back to none for another try.
  if (after.banked > before.banked) cues.add('bank');
  for (const p of after.players) {
    const old = before.players.find((q) => q.id === p.id);
    if (!old) continue;
    if (p.slimes > old.slimes) cues.add('slime');
    if (p.cleans > old.cleans) cues.add('clean');
    if (p.carrying !== null && old.carrying === null) cues.add('pickUp');
  }
  for (const g of after.ghosts) {
    if (g.mood === 'warn' && before.ghosts.find((o) => o.id === g.id)?.mood !== 'warn') cues.add('warn');
  }
  for (const t of after.traps) {
    if (t.raid !== null && before.traps.find((o) => o.id === t.id)?.raid === null) cues.add('raid');
  }
  return [...cues];
}
