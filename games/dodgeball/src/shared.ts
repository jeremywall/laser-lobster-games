/** Everything the server and the browser must agree on: the gym, the timings and the state. */

export const TICK_MS = 50;
export const TICK_S = TICK_MS / 1000;

// --- Phases, in seconds ---
export const READY_SECONDS = 4;
export const PLAY_SECONDS = 90;
/** The longer round timer the host can pick: 3 minutes. */
export const LONG_PLAY_SECONDS = 180;
export const ROUND_END_SECONDS = 3;
export const DONE_SECONDS = 8;
/** Best of 5: the first team to win this many rounds wins the match. */
export const ROUNDS_TO_WIN = 3;

/** The host's Rounds option: '5' best of 5 (first to 3), '3' best of 3 (first to 2), '1' one round. Anything else is the default. */
export function roundsToWinFor(pick: unknown): number {
  return pick === '3' ? 2 : pick === '1' ? 1 : ROUNDS_TO_WIN;
}
/** The host's Round timer option: '90' or '180' seconds. Anything else is the default. */
export function playSecondsFor(pick: unknown): number {
  return pick === '180' ? LONG_PLAY_SECONDS : PLAY_SECONDS;
}
/** The match length in words, e.g. "first to 2", or "1 round". */
export function matchLength(roundsToWin: number): string {
  return roundsToWin <= 1 ? '1 round' : `first to ${roundsToWin}`;
}
/** Sudden death: the back walls close in over this long... */
export const SUDDEN_SECONDS = 10;
/** ...to this far from the centre line, and stay there until someone is out. */
export const SUDDEN_DEPTH = 3;
/** If nobody is out after this long in sudden death, the round is settled anyway (see DESIGN.md). */
export const SUDDEN_MAX = 30;
/** Stalling: a team holding balls this long without throwing hears a whistle... */
export const STALL_WARN = 8;
/** ...and drops them this much later if it still hasn't thrown. */
export const STALL_GRACE = 2;

// --- The gym. Units are about a metre. Red's half is z < 0, Blue's z > 0; the centre line is z = 0. ---
/** The side walls (nets over low padding) are at x = ±HALF_WIDTH. */
export const HALF_WIDTH = 6.5;
/** The back walls are at z = ±BACK. */
export const BACK = 10;
/** Touching the center line puts you out: your middle this close to it, or past it. */
export const LINE_MARGIN = 0.15;
/**
 * The host's "Center line" option: `wall` (the default) makes the line a wall for the whole match,
 * so nobody can cross it or be out for it; `out` is the classic rule, with the opening rush.
 */
export type LineRule = 'wall' | 'out';
/** Reads the option: anything but `out` (missing, unknown) is `wall`. */
export const lineRule = (v: unknown): LineRule => (v === 'out' ? 'out' : 'wall');
/**
 * The opening rush: from the start of each round's play until every ball that began on the centre
 * line is taken (or has rolled off it), or this long, the line is a wall rather than an out.
 */
export const RUSH_SECONDS = 8;
/** During the rush, players are stopped with their middle this far from the line. */
export const RUSH_WALL = LINE_MARGIN + 0.05;
/** A ball this far from the line has rolled off it, as far as the rush is concerned. */
export const RUSH_OFF = 0.3;
/** When the rush ends, anyone nearer the line than this is pushed gently back to it... */
export const RUSH_CLEAR = 0.5;
/** ...over this long, and only then does the line put people out again. */
export const RUSH_PUSH_SECONDS = 0.5;
/** How far round a player is, for bumping into each other and the walls. */
export const BODY_RADIUS = 0.35;
/** How far round a player is for being hit: a capsule up their middle. */
export const HIT_RADIUS = 0.3;
/** How tall a player stands, ducks and dives (the top of their head). */
export const STAND_HEIGHT = 1.8;
export const DUCK_HEIGHT = 1.15;
export const DIVE_HEIGHT = 0.75;
/** The shoulders are this share of the way up: a hit above them doesn't count. */
export const SHOULDER = 0.78;
/** Where out players sit: a bench along the +x side, outside the net. */
export const BENCH_X = HALF_WIDTH + 1.3;
/** How many balls sit on the centre line at the start of a round. */
export const BALL_COUNT = 6;

export const TEAM_NAMES = ['Red', 'Blue'] as const;
export const TEAM_COLORS = ['#e8443a', '#3b7ddd'] as const;
export const TEAM_SIZES = [2, 3, 4] as const;

export type Team = 0 | 1;
/** Which way a team's half runs from the centre line: Red's is -z, Blue's +z. */
export const sideOf = (team: Team): -1 | 1 => (team === 0 ? -1 : 1);
export const otherTeam = (team: Team): Team => (team === 0 ? 1 : 0);

/** One player, people's and bots'. */
export interface RosterEntry {
  id: string;
  name: string;
  /** Their own lobby colour, shown as a trim. */
  color: string;
  team: Team;
  /** A bot from the start (from the lobby, or made to fill the team). */
  bot: boolean;
}

export type Act =
  | 'none'
  /** Holding throw, winding up a fastball. */
  | 'charge'
  | 'throw'
  /** Hands out for a catch: the window is open. */
  | 'catch'
  /** A catch that missed its window: open for a moment. */
  | 'fumble'
  | 'dodge'
  /** Just caught a ball. */
  | 'caught';

export type Vec3 = [number, number, number];

/**
 * How a ball moves from match time `t0`: flying (`air`, under gravity), rolling along the floor
 * (`roll`, slowing down) or at rest. Browsers work out where it is from this, the same way as the
 * server, so everyone sees the same flight (see ball.ts).
 */
export interface Seg {
  p: Vec3;
  v: Vec3;
  t0: number;
  mode: 'air' | 'roll' | 'rest';
}

export interface BallView {
  id: number;
  /** The player holding it, or null. */
  holder: string | null;
  seg: Seg;
  /** Thrown and not yet touched the floor, a wall or anyone: it can put someone out. */
  live: boolean;
  /** Who threw it last, and their team. */
  thrower: string | null;
  team: Team | null;
  /** Thrown with a full charge. */
  fast: boolean;
  /** The match time it was last thrown, so your browser can tell how far along its flight the server is. */
  thrownAt: number;
  /** Stuck on someone it hit, for a moment, in case their catch press is on its way. */
  stuck: string | null;
}

export interface PlayerView {
  id: string;
  team: Team;
  x: number;
  z: number;
  vx: number;
  vz: number;
  /** Which way they face: 0 is +z, turning toward +x. */
  yaw: number;
  act: Act;
  /** Seconds into the act. */
  actT: number;
  ducking: boolean;
  /** -1 or 1: which way along x a dodge goes. */
  dodgeDir: number;
  /** Seconds until they can dodge again. */
  dodgeCd: number;
  /** Seconds until they can try another catch. */
  catchCd: number;
  out: boolean;
  /** The ball they hold, or null. */
  ball: number | null;
  /** The person steering this player, or null for a bot. */
  owner: string | null;
}

export type EventKind =
  | 'start' | 'throw' | 'hit' | 'high' | 'catch' | 'back' | 'deflect' | 'line' | 'near' | 'stallWarn' | 'stall'
  | 'timeUp' | 'sudden' | 'round' | 'comeback' | 'teammate'
  /** The opening rush is over: the centre line puts people out again. */
  | 'lineLive';

/** Something that just happened, for sounds and words. `n` counts up, so browsers play each once. */
export interface GameEvent {
  n: number;
  kind: EventKind;
  /** The match time it happened. */
  time: number;
  /** The player it's about, if any: who was hit, who caught, who came back. */
  who?: string;
  /** Who did it to them: the thrower. */
  by?: string;
  team?: Team;
  /** Where, for the "POW" star. */
  at?: Vec3;
  fast?: boolean;
}

export interface Award {
  title: string;
  /** Player id. */
  who: string;
  /** Like "5 knock-outs". */
  detail: string;
}

export interface Stats {
  /** Players they put out with a throw. */
  hits: number;
  catches: number;
  /** Live balls that passed within NEAR_MISS of them without hitting them. */
  dodges: number;
  /** Rounds their team won with them the last player standing. */
  lastStanding: number;
}

export interface State {
  phase: 'ready' | 'play' | 'roundEnd' | 'done';
  /**
   * When this state was due, in milliseconds since the match began. Ticks run TICK_MS apart on
   * the clock (see pace.ts), but after a long stall the server skips ahead, so browsers space
   * states by this rather than by counting them or by when they arrived.
   */
  at: number;
  /** Match time in seconds, which ball flights are timed by. */
  time: number;
  /** Seconds left in this phase; in sudden death, seconds into it. */
  clock: number;
  /** Time ran out tied: the court is closing in and the next team to lose a player loses. */
  sudden: boolean;
  /** How far from the centre line players may go: BACK, or less in sudden death. */
  backLimit: number;
  /** The host's center line rule (see LineRule). */
  line: LineRule;
  /** The opening rush is on: the center line is a wall (see RUSH_SECONDS). Never on the Wall rule. */
  rush: boolean;
  /**
   * How close to the center line players may go, or 0 when nothing stops them there: RUSH_WALL
   * all match on the Wall rule; on Out, RUSH_WALL during the rush, then growing to RUSH_CLEAR as
   * it pushes people back.
   */
  wall: number;
  /** Which round this is, from 1. */
  round: number;
  wins: [number, number];
  roundsToWin: number;
  roster: RosterEntry[];
  players: PlayerView[];
  balls: BallView[];
  /** Seconds each team has held balls without throwing. */
  stall: [number, number];
  /** The last few things that happened, oldest first. */
  events: GameEvent[];
  /** The player you steer, or null if you only watch. */
  you: string | null;
  /** Per player, by id. Only filled in `done`. */
  stats: Record<string, Stats> | null;
  awards: Award[];
  /** The team that won the last round, during `roundEnd` (and after). */
  roundWinner: Team | null;
  /** The team that won the match, once `done`. */
  winner: Team | null;
}

export type Action =
  /** The stick or keys: where to go, -1 to 1 each way along x and z, and where you aim (a yaw), or null to auto-aim. */
  | { move: [number, number]; aim: number | null }
  /** Throw went down: start winding up. */
  | { press: 'throw' }
  /** Throw was let go after `hold` seconds (timed in the browser, so lag doesn't spoil the charge). */
  | { release: number; aim: number | null }
  | { press: 'catch' }
  /** A dodge along x: -1 or 1. */
  | { press: 'dodge'; dir: number }
  | { duck: boolean };

/** Moves `from` toward `to` by at most `step`. */
export function approach(from: number, to: number, step: number): number {
  return Math.abs(to - from) <= step ? to : from + Math.sign(to - from) * step;
}

export const angleTo = (a: number, b: number) => {
  let d = (b - a) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return d;
};

/** How tall a player is right now: diving, ducking or standing. */
export function heightOf(p: { act: Act; ducking: boolean; out?: boolean }): number {
  if (p.act === 'dodge') return DIVE_HEIGHT;
  if (p.ducking) return DUCK_HEIGHT;
  return STAND_HEIGHT;
}

/**
 * Where a held ball is: in the right hand, low at the side (the right is -x facing +z), or cocked
 * back behind the head while charging a throw.
 */
export function heldBall(p: { x: number; z: number; yaw: number; act: Act; ducking: boolean }): Vec3 {
  const h = heightOf(p);
  const s = Math.sin(p.yaw);
  const c = Math.cos(p.yaw);
  if (p.act === 'charge') return [p.x - s * 0.3 - c * 0.2, h * 0.95, p.z - c * 0.3 + s * 0.2];
  return [p.x + s * 0.12 - c * 0.42, h * 0.48, p.z + c * 0.12 + s * 0.42];
}

export const round2 = (n: number) => Math.round(n * 100) / 100;
export const round3 = (n: number) => Math.round(n * 1000) / 1000;
