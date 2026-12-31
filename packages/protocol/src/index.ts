import type { GameResult, Player } from '@lobster/game-sdk';
import { isRudeName } from './nameFilter.ts';

/** Messages between the website and the lobby server. Games never see these. */

export const COLORS = [
  '#ff5a3c', '#ffb31a', '#ff7ac6', '#a98bff',
  '#4db5ff', '#35d6a4', '#f4f1e6', '#c98a5b',
] as const;

/** One per color, so every lobster in a lobby looks different. */
export const MAX_PLAYERS = COLORS.length;
export const MAX_NAME_LENGTH = 12;
/**
 * At most this many players in a lobby's voice call: every one connects to every other, which
 * gets heavy past 8. Later ones wait for a spot.
 */
export const MAX_VOICE = 8;

export interface LobbyPlayer extends Player {
  connected: boolean;
  wins: number;
}

/** How the last game went, with `team` and `stars` only if the game gave them. */
export interface LastResult extends Omit<GameResult, 'winnerIds' | 'stars'> {
  gameId: string;
  winnerNames: string[];
  /** `names` is who got the stars, who may not have won. */
  stars?: { got: number; outOf: number; names: string[] };
}

export interface LobbySnapshot {
  code: string;
  hostId: string;
  locked: boolean;
  players: LobbyPlayer[];
  /** Computer players filling empty spots. They make room when friends join. */
  bots: Player[];
  game: { id: string; round: number; players: Player[] } | null;
  lastResult: LastResult | null;
  /** The server has test tools on (only the beta site), so the host may pick games' test options. */
  testTools: boolean;
  /** Voice chat. Null when the server has voice switched off (the Railway variable VOICE=0). */
  voice: LobbyVoice | null;
}

/** The lobby's voice chat, as everyone sees it. */
export interface LobbyVoice {
  /** The host's switch. Off for a new lobby; nobody can use voice until the host turns it on. */
  on: boolean;
  /**
   * Who has voice on (can hear), by player id. `session` changes each time they join voice, so
   * everyone knows to make a fresh connection; `mic` says their mic is live.
   */
  players: Record<string, { session: number; mic: boolean }>;
  /** Players the host muted for everyone. Their mic stays off until the host allows it again. */
  muted: string[];
  /**
   * Players who turned voice on while the call was full (MAX_VOICE), first come first. They join
   * by themselves, in this order, as spots open.
   */
  waiting: string[];
}

/**
 * The STUN server browsers use to find their way to each other. It's all they get when the server
 * has no TURN relay (Cloudflare's) to hand out, or Cloudflare doesn't answer.
 */
export const VOICE_STUN = 'stun:stun.cloudflare.com:3478';

/** One STUN or TURN server, ready for RTCPeerConnection's `iceServers`. */
export interface VoiceIceServer {
  urls: string[];
  username?: string;
  credential?: string;
}

/** STUN only: what browsers use without TURN. */
export const VOICE_STUN_ONLY: readonly VoiceIceServer[] = [{ urls: [VOICE_STUN] }];

/** Longest ICE server URL, username or credential kept, and the most servers and URLs. */
const MAX_ICE_TEXT = 512;
const MAX_ICE_SERVERS = 8;
const MAX_ICE_URLS = 8;

/**
 * Keeps only well-formed ICE servers: `urls` (a string or a list) starting `stun:`, `turn:` or
 * `turns:`, and `username` and `credential` as short strings. A TURN server without both is
 * dropped. Returns [] if nothing is left.
 */
export function cleanIceServers(raw: unknown): VoiceIceServer[] {
  if (!Array.isArray(raw)) return [];
  const short = (v: unknown): v is string => typeof v === 'string' && v.length > 0 && v.length <= MAX_ICE_TEXT;
  const servers: VoiceIceServer[] = [];
  for (const entry of raw.slice(0, MAX_ICE_SERVERS * 2)) {
    if (!entry || typeof entry !== 'object') continue;
    const e = entry as Record<string, unknown>;
    const list: unknown[] = Array.isArray(e.urls) ? e.urls : [e.urls];
    const urls = list.filter((u): u is string => short(u) && /^(stun|turns?):[^\s]+$/.test(u)).slice(0, MAX_ICE_URLS);
    if (!urls.length) continue;
    const server: VoiceIceServer = { urls };
    if (e.username !== undefined || e.credential !== undefined) {
      if (!short(e.username) || !short(e.credential)) continue;
      server.username = e.username;
      server.credential = e.credential;
    }
    // TURN needs a login.
    if (!server.username && urls.some((u) => !u.startsWith('stun:'))) continue;
    servers.push(server);
    if (servers.length >= MAX_ICE_SERVERS) break;
  }
  return servers;
}

/** One ICE candidate, as RTCIceCandidate.toJSON() gives it. */
export interface VoiceCandidate {
  candidate: string;
  sdpMid: string | null;
  sdpMLineIndex: number | null;
}

/**
 * A WebRTC setup message between two players, relayed by the lobby. `session` is the sender's
 * voice session and `toSession` the one it meant to reach, so stale ones are dropped.
 */
export interface VoiceSignal {
  session: number;
  toSession: number;
  description?: { type: 'offer' | 'answer'; sdp: string };
  candidates?: VoiceCandidate[];
}

export const MAX_SDP_LENGTH = 12_000;
const MAX_CANDIDATES = 20;
const MAX_CANDIDATE_LENGTH = 600;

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
  | { type: 'action'; round: number; action: unknown }
  // Voice chat. The server refuses these when voice is switched off (VOICE=0).
  /** The host turns voice chat on or off for the whole lobby. */
  | { type: 'voiceSwitch'; on: boolean }
  /** Whether I have voice on (can hear) and my mic is live. */
  | { type: 'voiceMe'; listening: boolean; mic: boolean }
  /** The host mutes a player for everyone, or allows their mic again. */
  | { type: 'voiceMute'; playerId: string; muted: boolean }
  /** A WebRTC setup message for another player in the lobby. */
  | { type: 'voiceSignal'; to: string; signal: VoiceSignal };

export type ErrorCode =
  | 'bad-name' | 'bad-code' | 'no-lobby' | 'lobby-full' | 'lobby-locked'
  | 'rude-name' | 'slow-down' | 'server-full' | 'cant-start';

export type ServerMessage =
  /** `build` is the commit the server was built from ('dev' locally), so an out-of-date page can tell. */
  | { type: 'welcome'; you: string; token: string; code: string; build: string }
  | { type: 'lobby'; lobby: LobbySnapshot }
  | { type: 'gameState'; round: number; state: unknown }
  | { type: 'left'; reason: 'left' | 'kicked' | 'replaced' }
  | { type: 'voiceSignal'; from: string; signal: VoiceSignal }
  /**
   * Your STUN and TURN servers for voice chat, with short-lived TURN logins. Sent when you turn
   * voice on, before any setup message, and again before the logins run out.
   */
  | { type: 'voiceIce'; iceServers: VoiceIceServer[] }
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

const isIndex = (n: unknown) => Number.isInteger(n) && (n as number) >= 0 && (n as number) < 1e9;

/** Keeps a voice setup message only if it's the right shape and size. */
export function cleanVoiceSignal(raw: unknown): VoiceSignal | null {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return null;
  const m = raw as Record<string, unknown>;
  if (!isIndex(m.session) || !isIndex(m.toSession)) return null;
  const signal: VoiceSignal = { session: m.session as number, toSession: m.toSession as number };
  if (m.description !== undefined) {
    const d = m.description as Record<string, unknown> | null;
    if (typeof d !== 'object' || d === null) return null;
    if ((d.type !== 'offer' && d.type !== 'answer') || typeof d.sdp !== 'string') return null;
    if (d.sdp.length > MAX_SDP_LENGTH) return null;
    signal.description = { type: d.type, sdp: d.sdp };
  }
  if (m.candidates !== undefined) {
    if (!Array.isArray(m.candidates) || m.candidates.length > MAX_CANDIDATES) return null;
    const candidates: VoiceCandidate[] = [];
    for (const c of m.candidates as unknown[]) {
      if (typeof c !== 'object' || c === null) return null;
      const { candidate, sdpMid, sdpMLineIndex } = c as Record<string, unknown>;
      if (typeof candidate !== 'string' || candidate.length > MAX_CANDIDATE_LENGTH) return null;
      const mid = sdpMid ?? null;
      const line = sdpMLineIndex ?? null;
      if ((mid !== null && (typeof mid !== 'string' || mid.length > 64)) || (line !== null && !isIndex(line))) return null;
      candidates.push({ candidate, sdpMid: mid as string | null, sdpMLineIndex: line as number | null });
    }
    signal.candidates = candidates;
  }
  if (!signal.description && !signal.candidates) return null;
  return signal;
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
    case 'voiceSwitch':
      return typeof m.on === 'boolean' ? { type: 'voiceSwitch', on: m.on } : null;
    case 'voiceMe':
      return typeof m.listening === 'boolean' && typeof m.mic === 'boolean'
        ? { type: 'voiceMe', listening: m.listening, mic: m.mic } : null;
    case 'voiceMute':
      return str('playerId') && typeof m.muted === 'boolean'
        ? { type: 'voiceMute', playerId: m.playerId, muted: m.muted } : null;
    case 'voiceSignal': {
      const signal = cleanVoiceSignal(m.signal);
      return str('to') && signal ? { type: 'voiceSignal', to: m.to, signal } : null;
    }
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
  /** The server has a TURN relay for voice chat (TURN_KEY_ID and TURN_KEY_API_TOKEN are set). */
  turn: boolean;
  /** Voice chat is on: the Railway variable VOICE isn't set to 0. */
  voice: boolean;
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
