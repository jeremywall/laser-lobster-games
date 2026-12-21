import { existsSync } from 'node:fs';
import { createServer } from 'node:http';
import { fileURLToPath } from 'node:url';
import type { IncomingMessage } from 'node:http';
import { WebSocket, WebSocketServer } from 'ws';
import { offeredGames } from '@lobster/game-sdk';
import { parseClientMessage } from '@lobster/protocol';
import type { ServerMessage } from '@lobster/protocol';
import { ComingSoonShelf, DEFAULT_REPO, githubIssues } from './comingSoon.ts';
import { games } from './games.ts';
import { Hub, voiceSwitchedOn } from './hub.ts';
import { staticHandler } from './static.ts';
import { cloudflareIce } from './turn.ts';
import type { Session } from './hub.ts';
import { readBuildStamp, versionInfo } from './version.ts';

const PORT = Number(process.env.PORT ?? 8787);
/** In development only the website's dev server needs to reach this. */
const HOST = process.env.HOST ?? '127.0.0.1';
/** Comma-separated, e.g. "https://laserlobster.com". Defaults to same-site only. */
const ALLOWED_ORIGINS = process.env.ALLOWED_ORIGINS?.split(',').map((o) => o.trim());
/** Set to 1 only behind a proxy that sets X-Forwarded-For itself. */
const TRUST_PROXY = process.env.TRUST_PROXY === '1';
/** Set to 1 only on the beta site: lets hosts pick games' test options, such as forcing events. */
const TEST_TOOLS = process.env.TEST_TOOLS === '1';
/** The GitHub repo whose open new-game issues fill the About page's Coming Soon shelf. */
const COMING_SOON_REPO = process.env.COMING_SOON_REPO?.trim() || DEFAULT_REPO;
const MAX_MESSAGES_PER_SECOND = 40;
const MAX_WAITING_BYTES = 1_000_000;

/** Voice chat is on unless this is 0: the off switch, on beta and prod alike. */
const VOICE = voiceSwitchedOn(process.env.VOICE);
/**
 * Voice chat's TURN relay (Cloudflare), from the Railway variables TURN_KEY_ID and
 * TURN_KEY_API_TOKEN. Without them voice uses STUN only. The token stays on this server.
 */
const ice = cloudflareIce({ keyId: process.env.TURN_KEY_ID, token: process.env.TURN_KEY_API_TOKEN });

/** The built website. In development Vite serves it instead, and this folder is absent. */
const WEB_DIST = process.env.WEB_DIST ?? fileURLToPath(new URL('../../web/dist', import.meta.url));
const serveWeb = existsSync(WEB_DIST) ? staticHandler(WEB_DIST) : null;
const STAMP = readBuildStamp(WEB_DIST);

// Every welcome carries the build, so a page left open from before a deploy notices it's out of date.
const hub = new Hub(games, { testTools: TEST_TOOLS, voice: VOICE, ice, build: STAMP.build });

/** The platform version, build, environment and every game's version. */
const VERSION = JSON.stringify(versionInfo(STAMP, offeredGames(games, TEST_TOOLS), TEST_TOOLS, ice !== null, VOICE));

/** The kid designer's ideas not built yet, from GitHub, kept for an hour. Built games are left out. */
const comingSoon = new ComingSoonShelf(githubIssues(COMING_SOON_REPO), games.flatMap((g) => [g.manifest.name, g.manifest.id]));

const http = createServer((req, res) => {
  if (req.url === '/health') {
    res.writeHead(200, { 'content-type': 'text/plain' }).end('ok');
  } else if (req.url === '/version') {
    res.writeHead(200, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' }).end(VERSION);
  } else if (req.url === '/coming-soon') {
    void comingSoon.get().then((shelf) => {
      res.writeHead(200, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'public, max-age=300' }).end(JSON.stringify(shelf));
    });
  } else if (serveWeb) {
    serveWeb(req, res).catch(() => res.headersSent ? res.destroy() : res.writeHead(500).end());
  } else {
    res.writeHead(404, { 'content-type': 'text/plain' }).end('not found');
  }
});
// Room for a voice chat offer (its SDP is a few kilobytes) as well as everything else.
const wss = new WebSocketServer({ noServer: true, maxPayload: 16_384 });

/** Stops other websites from opening connections with our players' browsers. */
function isAllowedOrigin(req: IncomingMessage): boolean {
  const { origin, host } = req.headers;
  if (!origin) return true; // Not a browser.
  if (ALLOWED_ORIGINS) return ALLOWED_ORIGINS.includes(origin);
  return URL.canParse(origin) && new URL(origin).host === host;
}

function addressOf(req: IncomingMessage): string {
  const forwarded = TRUST_PROXY ? String(req.headers['x-forwarded-for'] ?? '') : '';
  return forwarded.split(',').at(-1)?.trim() || (req.socket.remoteAddress ?? 'unknown');
}

http.on('upgrade', (req, socket, head) => {
  if (req.url !== '/ws' || !isAllowedOrigin(req)) {
    socket.end('HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n');
    return;
  }
  wss.handleUpgrade(req, socket, head, (ws) => onConnection(ws, addressOf(req)));
});

const alive = new WeakSet<WebSocket>();

function onConnection(ws: WebSocket, ip: string): void {
  const session: Session = {
    ip,
    seat: null,
    conn: {
      send(message: ServerMessage) {
        if (message.type === 'left') session.seat = null;
        if (ws.readyState !== WebSocket.OPEN) return;
        if (ws.bufferedAmount > MAX_WAITING_BYTES) return ws.terminate();
        ws.send(JSON.stringify(message));
      },
    },
  };
  let second = 0;
  let count = 0;

  alive.add(ws);
  ws.on('pong', () => alive.add(ws));
  ws.on('error', () => ws.terminate());
  ws.on('close', () => hub.disconnect(session));
  ws.on('message', (data) => {
    const now = Math.floor(Date.now() / 1000);
    count = now === second ? count + 1 : 1;
    second = now;
    if (count > MAX_MESSAGES_PER_SECOND) return;
    const message = parseClientMessage(data.toString());
    if (message) hub.handle(session, message);
  });
}

// Phones often vanish without closing the connection, so check on everyone.
setInterval(() => {
  for (const ws of wss.clients) {
    if (!alive.has(ws)) {
      ws.terminate();
      continue;
    }
    alive.delete(ws);
    ws.ping();
  }
  hub.wrongCodes.sweep();
  hub.newLobbies.sweep();
}, 20_000);

http.listen(PORT, HOST, () => console.log(`Lobby server on http://${HOST}:${PORT}`, VERSION));
