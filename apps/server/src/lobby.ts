import type { ServerGame } from '@lobster/game-sdk';
import { cleanCode, cleanName } from '@lobster/protocol';
import type { ClientMessage, ErrorCode } from '@lobster/protocol';
import { makeCode } from './codes.ts';
import { Limiter } from './limiter.ts';
import { Tank } from './tank.ts';
import type { Conn } from './tank.ts';

const MAX_TANKS = 2_000;

/** One browser's link to the lobby, and its place in a tank, if any. */
export interface Session {
  conn: Conn;
  ip: string;
  seat: { tank: Tank; playerId: string } | null;
}

export class Lobby {
  private tanks = new Map<string, Tank>();
  private games: ServerGame[];
  /** Wrong codes per address, so nobody can guess their way into a tank. */
  readonly wrongCodes = new Limiter(15, 60_000);
  readonly newTanks = new Limiter(10, 60_000);

  constructor(games: ServerGame[]) {
    this.games = games;
  }

  get tankCount(): number {
    return this.tanks.size;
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
    const { tank, playerId } = session.seat;
    switch (message.type) {
      case 'leave':
        return tank.leave(playerId);
      case 'lock':
        return tank.setLocked(playerId, message.locked);
      case 'bots':
        return tank.setBots(playerId, message.count);
      case 'kick':
        return tank.kick(playerId, message.playerId);
      case 'start': {
        const error = tank.start(playerId, message.gameId);
        return error ? fail(error) : undefined;
      }
      case 'endGame':
        return tank.endGame(playerId);
      case 'action':
        return tank.action(playerId, message.round, message.action);
    }
  }

  disconnect(session: Session): void {
    session.seat?.tank.disconnect(session.seat.playerId, session.conn);
    session.seat = null;
  }

  private enter(
    session: Session,
    message: Extract<ClientMessage, { type: 'create' | 'join' }>,
  ): ErrorCode | null {
    const name = cleanName(message.name);
    if (!name) return 'bad-name';
    const tank = message.type === 'create'
      ? this.openTank(session.ip)
      : this.findTank(session.ip, message.code);
    if (typeof tank === 'string') return tank;
    const joined = tank.join(session.conn, name, message.color);
    if ('error' in joined) return joined.error;
    session.seat = { tank, playerId: joined.id };
    return null;
  }

  private resume(session: Session, code: string, token: string): ErrorCode | null {
    const tank = this.findTank(session.ip, code);
    if (typeof tank === 'string') return tank;
    const playerId = tank.resume(session.conn, token);
    if (!playerId) {
      this.wrongCodes.hit(session.ip);
      return 'no-tank';
    }
    session.seat = { tank, playerId };
    return null;
  }

  private openTank(ip: string): Tank | ErrorCode {
    if (this.newTanks.isBlocked(ip)) return 'slow-down';
    if (this.tanks.size >= MAX_TANKS) return 'server-full';
    this.newTanks.hit(ip);
    const code = makeCode((c) => this.tanks.has(c));
    const tank = new Tank(code, this.games, () => this.tanks.delete(code));
    this.tanks.set(code, tank);
    return tank;
  }

  private findTank(ip: string, rawCode: string): Tank | ErrorCode {
    if (this.wrongCodes.isBlocked(ip)) return 'slow-down';
    const code = cleanCode(rawCode);
    if (!code) return 'bad-code';
    const tank = this.tanks.get(code);
    if (tank) return tank;
    this.wrongCodes.hit(ip);
    return 'no-tank';
  }
}
