import type { Player } from '@lobster/game-sdk';
import type { RosterEntry, Team } from './shared.ts';

/** Names for the bots the game makes to fill the teams. */
export const FILL_NAMES = ['Pinchy', 'Snapper', 'Coral', 'Bisque', 'Barnacle', 'Krill', 'Shelly', 'Tidepool'];
/** Trims for the bots the game makes, after the ones people have. */
const FILL_COLORS = ['#ffd23f', '#7cf2c8', '#ff8fd8', '#c7f464', '#b28dff', '#ffffff', '#ff9a3c', '#6fd3ff'];

/**
 * Splits the round's players into two teams of `size`: people first, alternating teams in lobby
 * order (so they're as even as can be), then the lobby's bots, then made-up bots for the empty
 * spots. People beyond the room are left out (the lobby doesn't start a game with too many).
 */
export function makeTeams(players: readonly Player[], size: number): RosterEntry[] {
  const people = players.filter((p) => !p.isBot);
  const bots = players.filter((p) => p.isBot);
  const roster: RosterEntry[] = [];
  const count = [0, 0];
  const add = (p: { id: string; name: string; color: string }, bot: boolean) => {
    // The smaller team gets the next one; Red first on a tie.
    const team: Team = count[0]! <= count[1]! ? 0 : 1;
    if (count[team]! >= size) return;
    count[team]!++;
    roster.push({ id: p.id, name: p.name, color: p.color, team, bot });
  };
  for (const p of people) add(p, false);
  for (const b of bots) add(b, true);
  const taken = new Set(roster.map((r) => r.color));
  const colors = FILL_COLORS.filter((c) => !taken.has(c));
  for (let i = 0; roster.length < size * 2; i++) {
    add({ id: `fill-${i + 1}`, name: FILL_NAMES[i % FILL_NAMES.length]!, color: colors[i % colors.length] ?? '#ffffff' }, true);
  }
  return roster;
}

/** The team size the host picked, as a number. */
export function teamSize(pick: string | undefined): number {
  const n = Number(pick);
  return n === 3 || n === 4 ? n : 2;
}
