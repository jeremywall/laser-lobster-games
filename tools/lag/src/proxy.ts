import { createServer, request as httpRequest } from 'node:http';
import type { ClientRequest, IncomingHttpHeaders, IncomingMessage, RequestOptions } from 'node:http';
import { request as httpsRequest } from 'node:https';
import type { AddressInfo, Socket } from 'node:net';
import { pipeline } from 'node:stream';
import { Link } from './link.ts';
import type { Settings } from './profiles.ts';

/** Only the games' own connection is held up, so pages still load fast. */
const HELD_PATH = '/ws';
const NO_LAG: Settings = { delay: 0, vary: 0, stall: 0, every: 0 };
/** About one connection rather than the page, so they aren't passed on. */
const HOP_HEADERS = ['connection', 'keep-alive', 'proxy-connection', 'transfer-encoding'];

export interface Proxy {
  port: number;
  /** Switches everyone to other numbers, without dropping anyone. */
  use(settings: Settings): void;
  close(): Promise<void>;
}

/** Starts a server that passes everything to `target`, with messages on `/ws` held up both ways. */
export async function startProxy(target: URL, first: Settings, port: number, host?: string): Promise<Proxy> {
  let settings = first;
  const links = new Set<Link>();
  const sockets = new Set<Socket>();

  const ask = (req: IncomingMessage, headers: IncomingHttpHeaders, more: RequestOptions = {}): ClientRequest =>
    (target.protocol === 'https:' ? httpsRequest : httpRequest)(target, {
      method: req.method, path: req.url, headers: { ...headers, ...addressedTo(target, req) }, ...more,
    });
  const unreachable = `Nothing answers at ${target.origin}. Is it still running?`;

  const server = createServer((req, res) => {
    const up = ask(req, without(req.headers, HOP_HEADERS));
    up.on('response', (answer) => {
      const headers = without(answer.headers, HOP_HEADERS);
      // A redirect to the server's own address would take the browser past us.
      if (headers.location?.startsWith(`${target.origin}/`)) headers.location = headers.location.slice(target.origin.length);
      res.writeHead(answer.statusCode ?? 502, headers);
      pipeline(answer, res, () => {});
    });
    up.on('error', () => {
      if (res.headersSent) res.destroy();
      else res.writeHead(502, { 'content-type': 'text/plain' }).end(unreachable);
    });
    res.on('close', () => up.destroy());
    req.pipe(up);
  });

  server.on('upgrade', (req, duplex, head) => {
    const browser = duplex as Socket;
    track(browser);
    // Its own connection, which becomes the WebSocket.
    const up = ask(req, req.headers, { agent: false });
    const giveUp = () => up.destroy();
    browser.on('close', giveUp);
    up.on('error', () => browser.end(`HTTP/1.1 502 Bad Gateway\r\nConnection: close\r\n\r\n${unreachable}`));
    // The server said no, such as 403 for the wrong Origin.
    up.on('response', (answer) => {
      browser.write(headText(answer));
      pipeline(answer, browser, () => {});
    });
    up.on('upgrade', (answer, game: Socket, gameHead) => {
      browser.off('close', giveUp);
      track(game);
      browser.write(headText(answer));

      const held = req.url?.split('?')[0] === HELD_PATH;
      const link = new Link(held ? settings : NO_LAG);
      if (held) {
        links.add(link);
        game.on('close', () => links.delete(link));
      }
      carry(link, browser, game, head);
      carry(link, game, browser, gameHead);
    });
    up.end();
  });

  function track(socket: Socket): void {
    sockets.add(socket);
    socket.setNoDelay(true);
    socket.on('error', () => {}); // 'close' always follows, and that's what matters.
    socket.on('close', () => sockets.delete(socket));
  }

  await new Promise<void>((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, host, () => resolve());
  });

  return {
    port: (server.address() as AddressInfo).port,
    use(next) {
      settings = next;
      for (const link of links) link.use(next);
    },
    close() {
      for (const socket of sockets) socket.destroy();
      server.closeAllConnections();
      return new Promise((resolve) => server.close(() => resolve()));
    },
  };
}

/**
 * Passes what one end sends to the other, as it came: pings, compression and closing all work
 * without us knowing about them. When one end hangs up, so does the other, after everything
 * sent before that.
 */
function carry(link: Link, from: Socket, to: Socket, first: Buffer): void {
  const HANG_UP = null;
  const put = link.way<Buffer | typeof HANG_UP>((data) => {
    if (data === HANG_UP) to.destroySoon();
    else if (!to.destroyed) to.write(data);
  });
  let over = false;
  const hangUp = () => {
    if (!over) put(HANG_UP);
    over = true;
  };
  if (first.length) put(first);
  from.on('data', put);
  from.on('end', hangUp);
  from.on('close', hangUp);
  if (from.destroyed) hangUp();
}

/**
 * The server only takes a WebSocket whose Origin matches its Host, so both become the server's.
 * The Origin does only if it's a page opened through us: another website's stays as it is, and
 * the server refuses it as it would without us.
 */
function addressedTo(target: URL, { headers: { origin, host } }: IncomingMessage): IncomingHttpHeaders {
  const ours = origin && URL.canParse(origin) && new URL(origin).host === host;
  return ours ? { host: target.host, origin: target.origin } : { host: target.host };
}

function without(headers: IncomingHttpHeaders, names: string[]): IncomingHttpHeaders {
  return Object.fromEntries(Object.entries(headers).filter(([name]) => !names.includes(name)));
}

/** A response's first lines, as they came. */
function headText({ statusCode, statusMessage, rawHeaders }: IncomingMessage): string {
  let text = `HTTP/1.1 ${statusCode} ${statusMessage}\r\n`;
  for (let i = 0; i < rawHeaders.length; i += 2) text += `${rawHeaders[i]}: ${rawHeaders[i + 1]}\r\n`;
  return `${text}\r\n`;
}
