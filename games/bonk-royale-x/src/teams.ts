/**
 * Teams: a lobby option (`teams` in manifest.ts). They're drawn at random each round. Teammates
 * can't hurt each other, and see each other through walls. At 0 health you're knocked down rather
 * than out: you sit dizzy, nothing can hit you, and a teammate standing beside you gets you back
 * up. A team with nobody left standing is out, and the last team standing wins.
 *
 * `Match` runs it on the server; everything here is worked out the same way in the browser.
 */

export type TeamMode = 'none' | 'pairs' | 'two' | 'bots';
/** In the order the lobby offers them. The first is where it starts. */
export const TEAM_MODES: { mode: TeamMode; name: string }[] = [
  { mode: 'none', name: 'Everyone for themselves' },
  { mode: 'pairs', name: 'Pairs' },
  { mode: 'two', name: 'Two big teams' },
  { mode: 'bots', name: 'Everyone vs bots' },
];

// Change these to tune teams. Times are in seconds, distances in units.
/** Knocked down, how long you wait for help before you're out. The clock stops while someone's helping. */
export const DOWN_SECONDS = 20;
/** How long a teammate has to stand beside you to get you up, and how much health you get up with. */
export const HELP_SECONDS = 3;
export const HELP_HP = 30;
/** How close "beside you" is, across the ground, and up or down. */
export const HELP_REACH = 2.5;
export const HELP_LEVEL = 2;
/** What's in a ghost's gift is worth this many times as much to one of its own team. */
export const TEAM_GIFT = 2;

/** The choice the host made, from the lobby's options. Anything it doesn't know is everyone for themselves. */
export function teamModeOf(options: Readonly<Record<string, string>>): TeamMode {
  return TEAM_MODES.find((t) => t.mode === options.teams)?.mode ?? 'none';
}

function shuffled(ids: readonly string[], random: () => number): string[] {
  const all = [...ids];
  for (let i = all.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [all[i], all[j]] = [all[j]!, all[i]!];
  }
  return all;
}

/**
 * Draws the teams at random: which team each player is on, from 0. People are put together before
 * bots: in pairs, person with person first; in two big teams, the people are split as evenly as
 * they go, and then the bots fill the smaller side. Null if it can't work with who's there, which
 * is when there'd be only one team.
 */
export function drawTeams(mode: TeamMode, ids: readonly string[], bots: ReadonlySet<string>, random: () => number): Map<string, number> | null {
  if (mode === 'none') return null;
  const people = shuffled(ids.filter((id) => !bots.has(id)), random);
  const robots = shuffled(ids.filter((id) => bots.has(id)), random);
  const all = [...people, ...robots];
  const flip = mode === 'two' && random() < 0.5 ? 1 : 0;
  const teams = new Map(all.map((id, i) => [id, mode === 'pairs' ? Math.floor(i / 2) : mode === 'two' ? (i + flip) % 2 : bots.has(id) ? 1 : 0]));
  return new Set(teams.values()).size > 1 ? teams : null;
}

/** Why the teams the host picked couldn't be drawn, for the toast and the map vote. */
export function teamsOffText(mode: TeamMode): string {
  const why = mode === 'bots' ? 'Everyone vs bots needs a bot in the lobby' : mode === 'pairs' ? 'Pairs needs 3 or more players' : 'Teams need 2 or more players';
  return `${why}, so it's everyone for themselves!`;
}

export interface TeamLook { name: string; icon: string; color: string }
const LOOKS: TeamLook[] = [
  { name: 'Team Coral', icon: '🪸', color: '#ff8a6b' },
  { name: 'Team Bubble', icon: '🫧', color: '#6bc8ff' },
  { name: 'Team Kelp', icon: '🌿', color: '#7ddf6f' },
  { name: 'Team Starfish', icon: '⭐', color: '#ffd84f' },
];
const PEOPLE: TeamLook = { name: 'Team Lobster', icon: '🦞', color: '#ff8a6b' };
const ROBOTS: TeamLook = { name: 'Team Robot', icon: '🤖', color: '#6bc8ff' };

/** A team's name, icon and color. */
export function teamLook(mode: TeamMode, team: number): TeamLook {
  return mode === 'bots' ? (team === 1 ? ROBOTS : PEOPLE) : LOOKS[Math.max(0, team) % LOOKS.length]!;
}

/** Whether two players are different people on the same team. Nobody's on a team (-1) without teams. */
export const areMates = (a: { id: string; team: number }, b: { id: string; team: number }) => a.team >= 0 && a.team === b.team && a.id !== b.id;

/** Which teams still have someone standing. */
export const teamsStanding = (players: readonly { alive: boolean; team: number }[]) => new Set(players.filter((p) => p.alive).map((p) => p.team));

/** Whether someone here is beside a knocked-down teammate, close enough to get them up. */
export const isBeside = (a: { x: number; y: number; z: number }, b: { x: number; y: number; z: number }) => (
  Math.hypot(a.x - b.x, a.z - b.z) <= HELP_REACH && Math.abs(a.y - b.y) <= HELP_LEVEL
);
