import type { PlayerView, State } from './shared.ts';

/** Something worth making a noise about. Your own shots play the moment you fire, so they aren't here. */
export type Cue =
  | 'tick' | 'go' | 'drop' | 'land' | 'hit' | 'hurt' | 'ko' | 'out' | 'pickup' | 'gear' | 'boom' | 'farBoom'
  | 'farShot' | 'zone' | 'win' | 'finish' | 'ufo' | 'ufoLeave' | 'laser' | 'splat' | 'roar' | 'thump' | 'shrug';

/** Things further away than this are too far to hear. */
const EARSHOT = 70;
/** Alien lasers are quieter, so they're only heard closer. */
const LASER_EARSHOT = 45;

/** Compares two updates and works out what just happened. Countdown ticks come from elsewhere. */
export function cuesFor(before: State, after: State, me: string): Cue[] {
  const cues = new Set<Cue>();
  const find = (state: State, id: string): PlayerView | undefined => state.players.find((p) => p.id === id);
  const mine = find(after, me);
  const old = find(before, me);
  if (after.phase !== before.phase) {
    if (after.phase === 'ready') cues.add('drop');
    if (after.phase === 'play') cues.add('go');
    if (after.phase === 'done') cues.add(mine?.place === 1 ? 'win' : 'finish');
  }
  // UFOs are loud enough for everyone, even anyone watching.
  const was = new Map(before.ufos.map((u) => [u[0], u[4]]));
  if (after.ufos.some(([id]) => !was.has(id))) cues.add('ufo');
  if (after.ufos.some(([id, , , , stage]) => stage === 3 && was.has(id) && was.get(id) !== 3)) cues.add('ufoLeave');
  // So is the sasquatch's roar when it comes out of the trees.
  if (after.squatch && !before.squatch) cues.add('roar');
  if (!mine || !old) return [...cues];
  const near = (x: number, z: number) => Math.hypot(x - mine.x, z - mine.z) < EARSHOT;

  if (old.gliding && !mine.gliding) cues.add('land');
  if (after.hits.some(([by, on]) => by === me && on !== me)) cues.add('hit');
  if (after.hits.some(([, on]) => on === me) || (mine.alive && mine.hp < old.hp)) cues.add('hurt');
  if (after.outs.some(([by, on]) => by === me && on !== me)) cues.add('ko');
  if (old.alive && !mine.alive) cues.add('out');
  if (mine.owned !== old.owned) cues.add('pickup');
  else if (mine.hp > old.hp || mine.shield > old.shield || mine.armor > old.armor) cues.add('gear');
  for (const [x, , z] of after.booms) cues.add(near(x, z) ? 'boom' : 'farBoom');
  if (after.shots.some(([by, , x, , z]) => by !== me && near(x, z))) cues.add('farShot');
  const fired = new Set(before.lasers.map(([id]) => id));
  if (after.lasers.some(([id, x, , z]) => !fired.has(id) && Math.hypot(x - mine.x, z - mine.z) < LASER_EARSHOT)) cues.add('laser');
  if (after.pops.some(([by, x, , z]) => by === me || near(x, z))) cues.add('splat');
  // Its swipes thump, and your shots bounce off it.
  const squatch = after.squatch;
  if (after.swipes.includes(me) || (squatch && after.swipes.length > 0 && near(squatch[0], squatch[2]))) cues.add('thump');
  if (after.shrugs.some(([by]) => by === me)) cues.add('shrug');
  if (after.zone?.shrinking && !before.zone?.shrinking) cues.add('zone');
  return [...cues];
}
