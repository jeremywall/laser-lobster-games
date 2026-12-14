import type { ServerGame } from '@lobster/game-sdk';
import { manifest } from './manifest.ts';
import type { Bubble, State } from './types.ts';

const READY_MS = 3_000;
const ZAPPING_MS = 30_000;
const DONE_MS = 5_000;
/** Bots zap once in this range, at random. */
const BOT_MS = [900, 2_000] as const;

export const game: ServerGame = {
  manifest,
  create(ctx) {
    let phase: State['phase'] = 'ready';
    let phaseEndsAt = 0;
    let nextId = 1;
    let bubbles: Bubble[] = [];
    let lastZap: State['lastZap'] = null;
    const scores: Record<string, number> = Object.fromEntries(ctx.players.map((p) => [p.id, 0]));

    /** Tries a few spots and keeps the one furthest from other bubbles. */
    function addBubble() {
      let best = { x: 50, y: 50, gap: -1 };
      for (let i = 0; i < 8; i++) {
        const x = 8 + Math.random() * 84;
        const y = 12 + Math.random() * 76;
        const gap = Math.min(999, ...bubbles.map((b) => Math.hypot(b.x - x, b.y - y)));
        if (gap > best.gap) best = { x, y, gap };
      }
      bubbles.push({ id: nextId++, x: best.x, y: best.y, gold: Math.random() < 0.12 });
    }

    function enter(next: State['phase'], ms: number, then: () => void) {
      phase = next;
      phaseEndsAt = Date.now() + ms;
      ctx.after(ms, then);
      ctx.sync();
    }

    function winnerIds(): string[] {
      const best = Math.max(0, ...ctx.players.map((p) => scores[p.id] ?? 0));
      return best === 0 ? [] : ctx.players.filter((p) => scores[p.id] === best).map((p) => p.id);
    }

    function startZapping() {
      for (let i = 0; i < ctx.players.length + 3; i++) addBubble();
      enter('zapping', ZAPPING_MS, showScores);
      for (const p of ctx.players) if (p.isBot) botZaps(p.id);
    }

    function zap(playerId: string, bubble: Bubble) {
      bubbles = bubbles.filter((b) => b !== bubble);
      scores[playerId] = (scores[playerId] ?? 0) + (bubble.gold ? 3 : 1);
      lastZap = { bubbleId: bubble.id, playerId };
      addBubble();
      ctx.sync();
    }

    function botZaps(botId: string) {
      ctx.after(BOT_MS[0] + Math.random() * (BOT_MS[1] - BOT_MS[0]), () => {
        const bubble = bubbles[Math.floor(Math.random() * bubbles.length)];
        if (phase !== 'zapping' || !bubble) return;
        zap(botId, bubble);
        botZaps(botId);
      });
    }

    function showScores() {
      bubbles = [];
      lastZap = null;
      enter('done', DONE_MS, () => ctx.finish({ winnerIds: winnerIds() }));
    }

    enter('ready', READY_MS, startZapping);

    return {
      view: (): State => ({
        phase,
        msLeft: Math.max(0, phaseEndsAt - Date.now()),
        bubbles,
        scores,
        lastZap,
      }),
      onAction(playerId, action) {
        if (phase !== 'zapping') return;
        const id = (action as { zap?: unknown } | null)?.zap;
        const bubble = bubbles.find((b) => b.id === id);
        if (bubble) zap(playerId, bubble); // If not, someone else got there first.
      },
      onPlayerLeave(playerId) {
        delete scores[playerId];
        ctx.sync();
      },
    };
  },
};
