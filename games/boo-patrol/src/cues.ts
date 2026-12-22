import { floorOf } from './floors.ts';
import type { State } from './shared.ts';

/** Something worth making a noise about. The beam's hum, its heat warning and the scanner's beeps are separate, in sounds.ts. */
export type Cue =
  | 'tick' | 'go' | 'step' | 'lock' | 'wriggle' | 'flush' | 'warn' | 'slime' | 'shrug' | 'clean' | 'blast' | 'overheat'
  | 'pickUp' | 'slide' | 'open' | 'snap' | 'raid' | 'breakout' | 'bank' | 'smash' | 'crash' | 'vote' | 'pay' | 'upgrade'
  | 'win' | 'lose' | 'retry'
  // What the second floor's ghosts get up to.
  | 'load' | 'throw' | 'splat' | 'boo' | 'possess' | 'unpossess' | 'burst';

/** Compares two updates and works out what just happened, for the player `me`. */
export function cuesFor(before: State, after: State, me: string): Cue[] {
  const cues = new Set<Cue>();
  if (after.phase !== before.phase) {
    if (after.phase === 'play') cues.add('go');
    if (after.phase === 'lost') cues.add('lose');
    if (after.phase === 'vote') cues.add('pay');
    if (after.phase === 'over') cues.add(after.won ? 'win' : 'lose');
    if (after.phase === 'ready') cues.add(before.phase === 'vote' ? 'upgrade' : 'retry');
  }
  if (after.locks > before.locks) cues.add('lock');
  if (after.wriggles > before.wriggles) cues.add('wriggle');
  if (after.flushes > before.flushes) cues.add('flush');
  if (after.catches > before.catches) cues.add('snap');
  if (after.breakouts > before.breakouts) cues.add('breakout');
  if (after.slides > before.slides) cues.add('slide');
  if (after.opens > before.opens) cues.add('open');
  if (after.blast.n > before.blast.n) cues.add('blast');
  // Not when the count drops back to none for another round.
  if (after.banked > before.banked) cues.add('bank');
  for (const i of after.broken) {
    if (!before.broken.includes(i)) cues.add(floorOf(after.round).fragiles[i]?.kind === 'chandelier' ? 'crash' : 'smash');
  }
  if (after.plates > before.plates) cues.add('smash');
  if (after.bursts > before.bursts) cues.add('burst');
  if (after.reveals > before.reveals) cues.add('boo');
  for (const f of after.food) {
    const old = before.food.find((o) => o.id === f.id);
    if (!old) cues.add('throw');
    if (f.down && !old?.down && f.kind === 'pie') cues.add('splat');
  }
  for (const p of after.players) {
    const old = before.players.find((q) => q.id === p.id);
    if (!old) continue;
    if (p.slimes > old.slimes) cues.add('slime');
    if (p.shrugs > old.shrugs) cues.add('shrug');
    if (p.cleans > old.cleans) cues.add('clean');
    if (p.possessed > 0 && old.possessed === 0) cues.add('possess');
    if (p.possessed === 0 && old.possessed > 0 && p.cleans === old.cleans) cues.add('unpossess');
    if (p.id === me && p.overheats > old.overheats) cues.add('overheat');
    if (p.carrying !== null && old.carrying === null) cues.add('pickUp');
    if (p.vote !== null && p.vote !== old.vote) cues.add('vote');
  }
  for (const g of after.ghosts) {
    if (g.mood === 'load' && before.ghosts.find((o) => o.id === g.id)?.mood !== 'load') cues.add('load');
    if (g.mood === 'warn' && before.ghosts.find((o) => o.id === g.id)?.mood !== 'warn') cues.add('warn');
  }
  for (const t of after.traps) {
    if (t.raid !== null && before.traps.find((o) => o.id === t.id)?.raid === null) cues.add('raid');
  }
  return [...cues];
}
