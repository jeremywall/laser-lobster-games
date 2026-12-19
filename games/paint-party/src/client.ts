import type { ClientGame } from '@lobster/game-sdk';
import { createControls } from './controls.ts';
import { cuesFor } from './cues.ts';
import { drawScene } from './draw.ts';
import {
  clamp, COLS, DASH_COOLDOWN, DASH_SPEED, DASH_TIME, HEIGHT, move, ROWS, SPEED, TICK_MS,
  tilesAlong, WIDTH,
} from './shared.ts';
import type { Action, PlayerView, State } from './shared.ts';
import { createSounds } from './sounds.ts';
import './style.css';

/** Friends are drawn slightly in the past, so there's always a next spot to glide to. */
const DELAY_MS = TICK_MS * 2;
/** The server ignores players who send too much, so space messages out. */
const SEND_EVERY_MS = 60;
const REPEAT_MS = 500;
/** Your own paint shows at once, and holds this long while the server catches up. */
const OWN_PAINT_MS = 600;

function el(className: string, parent: HTMLElement, tag = 'div'): HTMLElement {
  const node = document.createElement(tag);
  node.className = className;
  parent.append(node);
  return node;
}

function setText(node: HTMLElement, text: string) {
  if (node.textContent !== text) node.textContent = text;
}

/** Part of the way from one angle to another, going the short way round. */
function turn(from: number, to: number, amount: number) {
  return from + Math.atan2(Math.sin(to - from), Math.cos(to - from)) * amount;
}

export const game: ClientGame<State, Action> = {
  mount({ root, me, players, send, audio }) {
    const play = createSounds(audio());
    const wrap = el('pp', root);
    const top = el('pp-top', wrap);
    const scoreList = el('pp-scores', top);
    const clock = el('pp-clock', top);
    const board = el('pp-board', wrap);
    const canvas = el('pp-canvas', board, 'canvas') as HTMLCanvasElement;
    const banner = el('pp-banner', board);
    banner.setAttribute('role', 'status');
    const bottom = el('pp-bottom', wrap);
    const help = el('pp-help', bottom);
    const dashButton = el('pp-dash', bottom, 'button') as HTMLButtonElement;
    dashButton.textContent = 'Dash!';
    const stick = el('pp-stick', wrap);
    const g = canvas.getContext('2d')!;

    const infoOf = new Map(players.map((p) => [p.id, p]));
    const colorOf = (id: string) => infoOf.get(id)?.color ?? '#fff';
    const nameOf = (id: string) => (id === me ? 'You' : infoOf.get(id)?.name ?? '');
    const total = COLS * ROWS;
    const percent = (tiles: number) => `${Math.round((tiles / total) * 100)}%`;

    const chips = new Map(players.map((p) => {
      const chip = el(`pp-chip${p.id === me ? ' is-me' : ''}`, scoreList);
      chip.style.setProperty('--player', p.color);
      el('pp-chip-name', chip, 'span').textContent = nameOf(p.id);
      const score = el('pp-chip-score', chip, 'span');
      return [p.id, { chip, score }] as const;
    }));

    let latest: State | null = null;
    let slotColors: string[] = [];
    let mySlot: string | null = null;
    /** Recent states, oldest first, each at its time on the server's clock. */
    let history: { at: number; state: State }[] = [];
    /** Our clock minus the server's, worked out from the earliest arrivals. */
    let offset = 0;
    const serverNow = (now: number) => now - offset;
    /** Where we think we are. Moving ourselves straight away hides the network delay. */
    let self: { x: number; y: number; dashUntil: number; dashDir: [number, number]; dashFrom: number } | null = null;
    /** Tiles we just painted, and when to stop trusting ourselves over the server. */
    const ownPaint = new Map<number, number>();

    function dash() {
      const player = latest?.players.find((p) => p.id === me);
      const now = performance.now();
      if (latest?.phase !== 'paint' || !player || player.dashIn > 0 || !self || now < self.dashFrom) return;
      send({ dash: true });
      const [dx, dy] = controls.dir;
      // A dash is always full speed, even from a part-pushed stick, as on the server.
      const length = Math.hypot(dx, dy) || 1;
      self.dashDir = dx || dy ? [dx / length, dy / length] : [Math.cos(player.angle), Math.sin(player.angle)];
      self.dashUntil = now + DASH_TIME * 1000;
      self.dashFrom = now + DASH_COOLDOWN * 1000;
    }
    const controls = createControls(wrap, stick, dash);
    dashButton.addEventListener('click', dash);

    // --- Sending our direction ---

    let sentDir: [number, number] = [0, 0];
    let sentAt = 0;
    function sendDirection(now: number) {
      const dir = controls.dir;
      const changed = Math.hypot(dir[0] - sentDir[0], dir[1] - sentDir[1]) > 0.04;
      const moving = dir[0] !== 0 || dir[1] !== 0;
      if (now - sentAt < (changed ? SEND_EVERY_MS : moving ? REPEAT_MS : Infinity)) return;
      sentDir = [dir[0], dir[1]];
      sentAt = now;
      send({ dir: sentDir });
    }

    // --- Working out where everyone is right now ---

    function friendAt(player: PlayerView, when: number): { x: number; y: number; angle: number } {
      let next = history.findIndex((h) => h.at >= when);
      if (next === -1) next = history.length - 1;
      const find = (i: number) => history[i]?.state.players.find((p) => p.id === player.id);
      const b = find(next) ?? player;
      const a = next > 0 ? find(next - 1) : undefined;
      if (!a) return b;
      const from = history[next - 1]!.at;
      const gap = Math.max(1, history[next]!.at - from);
      // If a state comes a little late, keep them going in a straight line for up to one tick.
      const t = clamp((when - from) / gap, 0, 1 + TICK_MS / gap);
      const x = clamp(a.x + (b.x - a.x) * t, 0, WIDTH);
      const y = clamp(a.y + (b.y - a.y) * t, 0, HEIGHT);
      return { x, y, angle: turn(a.angle, b.angle, Math.min(1, t)) };
    }

    function myPosition(player: PlayerView, now: number, dt: number) {
      const gap = self ? Math.hypot(player.x - self.x, player.y - self.y) : Infinity;
      if (!self || gap > 25) {
        self = { x: player.x, y: player.y, dashUntil: 0, dashDir: [0, 0], dashFrom: 0 };
        return self;
      }
      if (latest!.phase === 'paint') {
        const dashing = now < self.dashUntil;
        const [dx, dy] = dashing ? self.dashDir : controls.dir;
        const speed = dashing ? DASH_SPEED : SPEED;
        const fromX = self.x;
        const fromY = self.y;
        move(self, dx * speed, dy * speed, dt);
        for (const tile of tilesAlong(fromX, fromY, self.x, self.y)) ownPaint.set(tile, now + OWN_PAINT_MS);
      }
      // Drift back to the server's answer.
      const pull = 1 - Math.exp(-dt * (gap > 10 ? 12 : 4));
      self.x += (player.x - self.x) * pull;
      self.y += (player.y - self.y) * pull;
      return self;
    }

    // --- Drawing ---

    let lastFrame = performance.now();
    let frame = requestAnimationFrame(function draw(now) {
      frame = requestAnimationFrame(draw);
      controls.poll();
      const dt = Math.min(0.1, Math.max(0, now - lastFrame) / 1000);
      lastFrame = now;
      sendDirection(now);
      if (!latest || canvas.width === 0) return;

      const when = serverNow(now) - DELAY_MS;
      while (history.length > 2 && history[1]!.at < when) history.shift();

      const painters = latest.players.map((p) => {
        const isMe = p.id === me;
        const spot = isMe ? { ...myPosition(p, now, dt), angle: p.angle } : friendAt(p, when);
        const [dx, dy] = controls.dir;
        if (isMe && (dx || dy) && latest!.phase === 'paint') spot.angle = Math.atan2(dy, dx);
        return {
          x: spot.x, y: spot.y, angle: spot.angle, isMe,
          color: colorOf(p.id),
          name: nameOf(p.id),
          dashing: isMe && self ? now < self.dashUntil : p.dashing,
        };
      });

      let floor = latest.floor;
      if (mySlot !== null && ownPaint.size > 0) {
        const tiles = floor.split('');
        for (const [tile, until] of ownPaint) {
          if (until < now || latest.phase !== 'paint') ownPaint.delete(tile);
          else tiles[tile] = mySlot;
        }
        floor = tiles.join('');
      }
      drawScene(g, canvas.width / WIDTH, { floor, slotColors, painters });
    });

    const resizer = new ResizeObserver(() => {
      const fit = Math.min(board.clientWidth / WIDTH, board.clientHeight / HEIGHT);
      const sharpness = Math.min(2, window.devicePixelRatio || 1);
      canvas.style.width = `${fit * WIDTH}px`;
      canvas.style.height = `${fit * HEIGHT}px`;
      canvas.width = Math.round(fit * WIDTH * sharpness);
      canvas.height = Math.round(fit * HEIGHT * sharpness);
    });
    resizer.observe(board);

    // --- Words ---

    function bannerText(state: State): string {
      if (state.phase === 'ready') return `Brushes ready… ${Math.max(1, Math.ceil(state.clock))}`;
      if (state.phase === 'paint') return '';
      const best = Math.max(0, ...state.players.map((p) => p.tiles));
      const won = state.players.filter((p) => best > 0 && p.tiles === best);
      if (won.length === 0) return 'No paint down!';
      if (players.length === 1) return `You painted ${percent(best)}!`;
      if (won.length > 1) return `Tie! ${won.map((p) => nameOf(p.id)).join(' & ')}`;
      return won[0]!.id === me ? 'You win!' : `${nameOf(won[0]!.id)} wins!`;
    }

    const touch = window.matchMedia('(pointer: coarse)').matches;
    function helpText(state: State): string {
      if (state.phase === 'done') return '';
      if (controls.usingPad) return 'Left stick or d-pad runs. ✕, A, R1 or R2 to dash.';
      return touch
        ? 'Drag anywhere to run. Tap Dash! for a burst of speed.'
        : 'Run with the arrow keys or WASD. Space or Enter to dash.';
    }

    return {
      update(state) {
        const now = performance.now();
        if (latest) cuesFor(latest, state, me).forEach(play);
        latest = state;
        slotColors = state.slots.map(colorOf);
        const slot = state.slots.indexOf(me);
        mySlot = slot === -1 ? null : String(slot);

        // A state can only arrive late, never early, so trust the earliest ones and
        // drift slowly toward later ones in case the two clocks run at different speeds.
        const seen = now - state.at;
        const newest = history.at(-1);
        if (newest?.at === state.at) {
          newest.state = state;
        } else {
          if (!newest || state.at < newest.at || Math.abs(seen - offset) > 1000) {
            history = [];
            offset = seen;
          } else {
            offset += (seen - offset) * (seen < offset ? 0.3 : 0.01);
          }
          history.push({ at: state.at, state });
          // Frames do the trimming, and a hidden tab draws none, so cap it here too.
          if (history.length > 60) history.splice(0, history.length - 60);
        }

        const best = Math.max(0, ...state.players.map((p) => p.tiles));
        for (const [id, { chip, score }] of chips) {
          const p = state.players.find((player) => player.id === id);
          chip.classList.toggle('is-gone', !p);
          chip.classList.toggle('is-best', players.length > 1 && best > 0 && p?.tiles === best);
          setText(score, p ? percent(p.tiles) : '–');
        }
        const seconds = Math.ceil(state.clock);
        setText(clock, state.phase === 'paint' ? `${seconds}s` : '');
        clock.classList.toggle('is-low', state.phase === 'paint' && seconds <= 10);

        const text = bannerText(state);
        setText(banner, text);
        banner.hidden = text === '';
        setText(help, helpText(state));

        const player = state.players.find((p) => p.id === me);
        dashButton.hidden = state.phase === 'done' || !player;
        dashButton.disabled = state.phase !== 'paint' || !player || player.dashIn > 0;
      },
      destroy() {
        cancelAnimationFrame(frame);
        resizer.disconnect();
        controls.destroy();
        wrap.remove();
      },
    };
  },
};
