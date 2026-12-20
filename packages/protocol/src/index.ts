import type { Player } from '@lobster/game-sdk';
import { isRudeName } from './nameFilter.ts';

/** Messages between the website and the lobby server. Games never see these. */

export const COLORS = [
  '#ff5a3c', '#ffb31a', '#ff7ac6', '#a98bff',
  '#4db5ff', '#35d6a4', '#f4f1e6', '#c98a5b',
] as const;

/** One per color, so every lobster in a lobby looks different. */
export const MAX_PLAYERS = COLORS.length;
export const MAX_NAME_LENGTH = 12;

export interface LobbyPlayer extends Player {
  connected: boolean;
  wins: number;
}

export interface LobbySnapshot {
  code: string;
  hostId: string;
  locked: boolean;
  players: LobbyPlayer[];
  /** Computer players filling empty spots. They make room when friends join. */
  bots: Player[];
  game: { id: string; round: number; players: Player[] } | null;
  lastResult: { gameId: string; winnerNames: string[] } | null;
  /** The server has test tools on (only the beta site), so the host may pick games' test options. */
  testTools: boolean;
}

export type ClientMessage =
  | { type: 'create'; name: string; color: string }
  | { type: 'join'; code: string; name: string; color: string }
  | { type: 'resume'; code: string; token: string }
  | { type: 'leave' }
  | { type: 'lock'; locked: boolean }
  | { type: 'bots'; count: number }
  | { type: 'kick'; playerId: string }
  | { type: 'start'; gameId: string; testOptions?: Record<string, string>; options?: Record<string, string> }
  | { type: 'endGame' }
  | { type: 'action'; round: number; action: unknown };

export type ErrorCode =
  | 'bad-name' | 'bad-code' | 'no-lobby' | 'lobby-full' | 'lobby-locked'
  | 'rude-name' | 'slow-down' | 'server-full' | 'cant-start';

export type ServerMessage =
  | { type: 'welcome'; you: string; token: string; code: string }
  | { type: 'lobby'; lobby: LobbySnapshot }
  | { type: 'gameState'; round: number; state: unknown }
  | { type: 'left'; reason: 'left' | 'kicked' | 'replaced' }
  | { type: 'error'; code: ErrorCode };

/** Trims, drops invisible characters, and shortens. Returns '' if nothing is left. */
export function cleanName(raw: string): string {
  const tidy = raw.replace(/[\p{C}\p{Zl}\p{Zp}]/gu, '').replace(/\s+/g, ' ').trim();
  return Array.from(tidy).slice(0, MAX_NAME_LENGTH).join('').trim();
}

/** What the site says about a rude nickname. Kind, and never repeats the word. */
export const RUDE_NAME = 'Let’s pick a different nickname. Keep it friendly!';

/**
 * What's wrong with a nickname that has already been through cleanName, or null if it's fine.
 * Rude names are refused, never changed: the player picks another.
 */
export function nameProblem(name: string): 'empty' | 'rude' | null {
  if (!name) return 'empty';
  return isRudeName(name) ? 'rude' : null;
}

/** "taco 4827" -> "TACO-4827". Returns null if it can't be a lobby code. */
export function cleanCode(raw: string): string | null {
  const match = /^([A-Z]{3,6})(\d{4})$/.exec(raw.toUpperCase().replace(/[^A-Z0-9]/g, ''));
  return match ? `${match[1]}-${match[2]}` : null;
}

/** Keeps only string picks, and only a few. The server then checks them against the game's (test) options. */
function cleanTestOptions(raw: unknown): Record<string, string> {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return {};
  const entries = Object.entries(raw).filter(([, v]) => typeof v === 'string').slice(0, 20);
  return Object.fromEntries(entries) as Record<string, string>;
}

/** Checks the shape of anything a browser sends. Returns null if it's wrong. */
export function parseClientMessage(text: string): ClientMessage | null {
  let m: any;
  try {
    m = JSON.parse(text);
  } catch {
    return null;
  }
  if (typeof m !== 'object' || m === null) return null;
  const str = (...keys: string[]) => keys.every((k) => typeof m[k] === 'string');
  switch (m.type) {
    case 'create':
      return str('name', 'color') ? { type: 'create', name: m.name, color: m.color } : null;
    case 'join':
      return str('code', 'name', 'color')
        ? { type: 'join', code: m.code, name: m.name, color: m.color } : null;
    case 'resume':
      return str('code', 'token') ? { type: 'resume', code: m.code, token: m.token } : null;
    case 'lock':
      return typeof m.locked === 'boolean' ? { type: 'lock', locked: m.locked } : null;
    case 'bots':
      return Number.isInteger(m.count) ? { type: 'bots', count: m.count } : null;
    case 'kick':
      return str('playerId') ? { type: 'kick', playerId: m.playerId } : null;
    case 'start':
      if (!str('gameId')) return null;
      return {
        type: 'start', gameId: m.gameId,
        ...(m.testOptions === undefined ? {} : { testOptions: cleanTestOptions(m.testOptions) }),
        ...(m.options === undefined ? {} : { options: cleanTestOptions(m.options) }),
      };
    case 'action':
      return typeof m.round === 'number'
        ? { type: 'action', round: m.round, action: m.action } : null;
    case 'leave':
    case 'endGame':
      return { type: m.type };
    default:
      return null;
  }
}

/**
 * Which build of the site is running. The website has it baked in when it's built, and the
 * build writes it beside the website as build.json for the server to read.
 */
export interface BuildStamp {
  /** The platform's version, from the root package.json. */
  version: string;
  /** The short git commit it was built from, or 'dev' for a local build. */
  build: string;
  /** When it was built, as an ISO date, or null in development. */
  builtAt: string | null;
  /** Railway's environment name, such as 'beta' or 'prod', or null when not on Railway. */
  environment: string | null;
}

/** What the server's /version returns. */
export interface VersionInfo extends BuildStamp {
  /** Each game's version, by game id. */
  games: Record<string, string>;
  /** Test tools are on (TEST_TOOLS=1), so hosts can pick games' test options. */
  testTools: boolean;
}

/** One of the kid designer's game ideas that isn't built yet, for the About page's Coming Soon shelf. */
export interface ComingSoonIdea {
  /** The issue's title without "Game: ", such as "Dodgeball". */
  name: string;
  /** The first sentence of the issue's "The idea" section, as plain text, about 140 characters at most. */
  idea: string;
}

/** What the server's /coming-soon returns. An empty list when GitHub can't be reached. */
export interface ComingSoon {
  ideas: ComingSoonIdea[];
}
