import { offeredGames } from '@lobster/game-sdk';
import type { ServerGame } from '@lobster/game-sdk';
import { MAX_VOICE, cleanCode, cleanName, nameProblem } from '@lobster/protocol';
import type { ClientMessage, ErrorCode } from '@lobster/protocol';
import { makeCode } from './codes.ts';
import { Limiter } from './limiter.ts';
import { Lobby } from './lobby.ts';
import type { Conn } from './lobby.ts';
import type { IceSource } from './turn.ts';

const MAX_LOBBIES = 2_000;

/** The Railway variable VOICE: voice chat is on unless it's set to 0. */
export const voiceSwitchedOn = (value: string | undefined): boolean => value?.trim() !== '0';

/** One browser's link to the hub, and its place in a lobby, if any. */
export interface Session {
  conn: Conn;
  ip: string;
  seat: { lobby: Lobby; playerId: string } | null;
}

export class Hub {
  private lobbies = new Map<string, Lobby>();
  private games: ServerGame[];
  /** Wrong codes per address, so nobody can guess their way into a lobby. */
  readonly wrongCodes = new Limiter(15, 60_000);
  readonly newLobbies = new Limiter(10, 60_000);

  /** Test tools are on (TEST_TOOLS=1, only on the beta site). */
  readonly testTools: boolean;
  /** Voice chat is on (the Railway variable VOICE isn't 0). */
  readonly voice: boolean;
  /** Where voice chat's TURN logins come from, or null for STUN only. */
  private ice: IceSource | null;
  private maxVoice: number;
  /** The commit the server was built from ('dev' locally), sent in every welcome. */
  private build: string;

  constructor(
    games: ServerGame[],
    { testTools = false, voice = true, ice = null, build = 'dev', maxVoice = MAX_VOICE }: {
      testTools?: boolean; voice?: boolean; ice?: IceSource | null; build?: string;
      /** The most players in one lobby's voice call. Only tests change it. */
      maxVoice?: number;
    } = {},
  ) {
    this.build = build;
    // Test-only games can't be started unless test tools are on.
    this.games = offeredGames(games, testTools);
    this.testTools = testTools;
    this.voice = voice;
    this.maxVoice = maxVoice;
    this.ice = ice;
  }

  get lobbyCount(): number {
    return this.lobbies.size;
  }

  handle(session: Session, message: ClientMessage): void {
    const fail = (code: ErrorCode) => session.conn.send({ type: 'error', code });

    if (message.type === 'create' || message.type === 'join' || message.type === 'resume') {
      if (session.seat) return;
      const error = message.type === 'resume'
        ? this.resume(session, message.code, message.token)
        : this.enter(session, message);
      if (error) fail(error);
      return;
    }

    if (!session.seat) return;
    const { lobby, playerId } = session.seat;
    // With voice switched off (VOICE=0), the server refuses every voice message.
    if (message.type.startsWith('voice') && !this.voice) return;
    switch (message.type) {
      case 'leave':
        return lobby.leave(playerId);
      case 'lock':
        return lobby.setLocked(playerId, message.locked);
      case 'bots':
        return lobby.setBots(playerId, message.count);
      case 'kick':
        return lobby.kick(playerId, message.playerId);
      case 'start': {
        const error = lobby.start(playerId, message.gameId, message.testOptions, message.options);
        return error ? fail(error) : undefined;
      }
      case 'endGame':
        return lobby.endGame(playerId);
      case 'action':
        return lobby.action(playerId, message.round, message.action);
      case 'voiceSwitch':
        return lobby.setVoice(playerId, message.on);
      case 'voiceMe':
        return lobby.voiceMe(playerId, message.listening, message.mic);
      case 'voiceMute':
        return lobby.voiceMute(playerId, message.playerId, message.muted);
      case 'voiceSignal':
        return lobby.voiceSignal(playerId, message.to, message.signal);
    }
  }

  disconnect(session: Session): void {
    session.seat?.lobby.disconnect(session.seat.playerId, session.conn);
    session.seat = null;
  }

  private enter(
    session: Session,
    message: Extract<ClientMessage, { type: 'create' | 'join' }>,
  ): ErrorCode | null {
    // Every name a player picks comes through here. Resuming keeps the name already accepted.
    const name = cleanName(message.name);
    const problem = nameProblem(name);
    if (problem === 'empty') return 'bad-name';
    if (problem === 'rude') return 'rude-name';
    const lobby = message.type === 'create'
      ? this.openLobby(session.ip)
      : this.findLobby(session.ip, message.code);
    if (typeof lobby === 'string') return lobby;
    const joined = lobby.join(session.conn, name, message.color);
    if ('error' in joined) return joined.error;
    session.seat = { lobby, playerId: joined.id };
    return null;
  }

  private resume(session: Session, code: string, token: string): ErrorCode | null {
    const lobby = this.findLobby(session.ip, code);
    if (typeof lobby === 'string') return lobby;
    const playerId = lobby.resume(session.conn, token);
    if (!playerId) {
      this.wrongCodes.hit(session.ip);
      return 'no-lobby';
    }
    session.seat = { lobby, playerId };
    return null;
  }

  private openLobby(ip: string): Lobby | ErrorCode {
    if (this.newLobbies.isBlocked(ip)) return 'slow-down';
    if (this.lobbies.size >= MAX_LOBBIES) return 'server-full';
    this.newLobbies.hit(ip);
    const code = makeCode((c) => this.lobbies.has(c));
    const lobby = new Lobby(code, this.games, () => this.lobbies.delete(code), this.testTools, this.ice, this.build, {
      voice: this.voice, maxVoice: this.maxVoice,
    });
    this.lobbies.set(code, lobby);
    return lobby;
  }

  private findLobby(ip: string, rawCode: string): Lobby | ErrorCode {
    if (this.wrongCodes.isBlocked(ip)) return 'slow-down';
    const code = cleanCode(rawCode);
    if (!code) return 'bad-code';
    const lobby = this.lobbies.get(code);
    if (lobby) return lobby;
    this.wrongCodes.hit(ip);
    return 'no-lobby';
  }
}
