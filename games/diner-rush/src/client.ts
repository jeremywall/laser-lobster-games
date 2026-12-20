import type { ClientGame } from '@lobster/game-sdk';
import { createControls } from './controls.ts';
import { cuesFor, loopsFor } from './cues.ts';
import { DISH_LOOK, drawScene, FOOD_LOOK, stepsOf } from './draw.ts';
import type { CookSprite } from './draw.ts';
import {
  clamp, dishOf, facingOf, facingTile, FOODS, isReady, kitchen, moveBody, plateTakes, RECIPES, servedParts, SPEED,
  starsFor, TICK_MS,
} from './shared.ts';
import type { Action, CookView, Kitchen, State, TicketView, TileView } from './shared.ts';
import { createSounds } from './sounds.ts';
import './style.css';

/** Friends are drawn slightly in the past, so there's always a next spot to glide to. */
const DELAY_MS = TICK_MS * 2;
/** The server ignores players who send too much, so space messages out. */
const SEND_EVERY_MS = 60;
const REPEAT_MS = 500;

function el(className: string, parent: HTMLElement, tag = 'div'): HTMLElement {
  const node = document.createElement(tag);
  node.className = className;
  parent.append(node);
  return node;
}

function setText(node: HTMLElement, text: string) {
  if (node.textContent !== text) node.textContent = text;
}

const starText = (stars: number) => '★'.repeat(stars) + '☆'.repeat(3 - stars);

export const game: ClientGame<State, Action> = {
  mount({ root, me, players, send, audio }) {
    const sounds = createSounds(audio());
    const wrap = el('dr', root);
    const top = el('dr-top', wrap);
    const ticketRow = el('dr-tickets', top);
    const score = el('dr-score', top);
    const clock = el('dr-clock', score);
    const money = el('dr-money', score);
    const stars = el('dr-stars', score);
    const board = el('dr-board', wrap);
    const canvas = el('dr-canvas', board, 'canvas') as HTMLCanvasElement;
    const banner = el('dr-banner', board);
    banner.setAttribute('role', 'status');
    const bottom = el('dr-bottom', wrap);
    const grabButton = el('dr-button dr-grab', bottom, 'button') as HTMLButtonElement;
    grabButton.textContent = 'Grab';
    const help = el('dr-help', bottom);
    const useButton = el('dr-button dr-use', bottom, 'button') as HTMLButtonElement;
    useButton.textContent = 'Use';
    const stick = el('dr-stick', wrap);
    const g = canvas.getContext('2d')!;

    const infoOf = new Map(players.map((p) => [p.id, p]));
    const colorOf = (id: string) => infoOf.get(id)?.color ?? '#fff';
    const nameOf = (id: string) => (id === me ? 'You' : infoOf.get(id)?.name ?? '');

    let latest: State | null = null;
    let k: Kitchen | null = null;
    let tiles = new Map<number, TileView>();
    /** Recent states, oldest first, each at its time on the server's clock. */
    let history: { at: number; state: State }[] = [];
    /** Our clock minus the server's, worked out from the earliest arrivals. */
    let offset = 0;
    const serverNow = (now: number) => now - offset;
    /** Where we think we are. Moving ourselves straight away hides the network delay. */
    let self: { x: number; y: number; facing: number } | null = null;

    // --- Sending what we do ---

    let sentDir: [number, number] = [0, 0];
    let sentUse = false;
    let sentAt = 0;
    function sendInput(now: number, force = false) {
      const dir = controls.dir;
      const use = controls.use;
      const changed = Math.hypot(dir[0] - sentDir[0], dir[1] - sentDir[1]) > 0.04 || use !== sentUse;
      const busy = dir[0] !== 0 || dir[1] !== 0 || use;
      if (!force && now - sentAt < (changed ? SEND_EVERY_MS : busy ? REPEAT_MS : Infinity)) return;
      if (force && !changed) return;
      sentDir = [dir[0], dir[1]];
      sentUse = use;
      sentAt = now;
      send({ dir: sentDir, use });
    }
    function grab() {
      if (latest?.phase !== 'shift') return;
      // Our latest turn goes first, so the grab reaches the way we face now.
      sendInput(performance.now(), true);
      send({ grab: true });
    }
    const controls = createControls(wrap, stick, grabButton, useButton, grab);

    // --- Working out where everyone is right now ---

    function friendAt(cook: CookView, when: number): { x: number; y: number; facing: number } {
      let next = history.findIndex((h) => h.at >= when);
      if (next === -1) next = history.length - 1;
      const find = (i: number) => history[i]?.state.cooks.find((c) => c.id === cook.id);
      const b = find(next) ?? cook;
      const a = next > 0 ? find(next - 1) : undefined;
      if (!a) return b;
      const from = history[next - 1]!.at;
      const gap = Math.max(1, history[next]!.at - from);
      const t = clamp((when - from) / gap, 0, 1 + TICK_MS / gap);
      return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, facing: t < 0.5 ? a.facing : b.facing };
    }

    function myPosition(cook: CookView, dt: number) {
      const gap = self ? Math.hypot(cook.x - self.x, cook.y - self.y) : Infinity;
      if (!self || gap > 2 || latest!.phase !== 'shift') {
        self = { x: cook.x, y: cook.y, facing: cook.facing };
        return self;
      }
      const [dx, dy] = controls.dir;
      self.facing = facingOf(dx, dy) ?? self.facing;
      moveBody(k!, self, dx * SPEED * dt, dy * SPEED * dt);
      // Drift back to the server's answer.
      const pull = 1 - Math.exp(-dt * (gap > 0.6 ? 12 : 4));
      self.x += (cook.x - self.x) * pull;
      self.y += (cook.y - self.y) * pull;
      return self;
    }

    // --- Drawing ---

    let lastFrame = performance.now();
    let frame = requestAnimationFrame(function draw(now) {
      frame = requestAnimationFrame(draw);
      controls.poll();
      const dt = Math.min(0.1, Math.max(0, now - lastFrame) / 1000);
      lastFrame = now;
      if (latest?.phase === 'shift') sendInput(now);
      useButton.classList.toggle('is-down', controls.use);
      if (!latest || !k || canvas.width === 0) return;

      const when = serverNow(now) - DELAY_MS;
      while (history.length > 2 && history[1]!.at < when) history.shift();

      const cooks: CookSprite[] = latest.cooks.map((c) => {
        const isMe = c.id === me;
        const spot = isMe ? myPosition(c, dt) : friendAt(c, when);
        return { x: spot.x, y: spot.y, facing: spot.facing, color: colorOf(c.id), name: nameOf(c.id), isMe, held: c.held };
      });
      const mine = cooks.find((c) => c.isMe);
      const facing = mine && latest.phase === 'shift' ? facingTile(k, mine.x, mine.y, mine.facing) : null;
      // Only things you can work with get outlined, not bare floor.
      const target = facing !== null && k.kinds[facing] !== 'floor' ? facing : null;
      const hint = mine && target !== null ? hintFor(mine.held, target) : null;
      setText(help, latest.phase === 'shift' ? hint?.text ?? helpText() : latest.phase === 'ready' ? helpText() : '');
      drawScene(g, canvas.width / k.cols, {
        kitchen: k, tiles, cooks, target, targetBad: hint?.bad ?? false, myColor: colorOf(me), time: now / 1000,
      });
      sounds.keep(loopsFor(latest), now);
    });

    const resizer = new ResizeObserver(fit);
    function fit() {
      if (!k) return;
      const cols = k.cols;
      const rows = k.rows.length;
      const size = Math.min(board.clientWidth / cols, board.clientHeight / rows);
      const sharpness = Math.min(2, window.devicePixelRatio || 1);
      canvas.style.width = `${size * cols}px`;
      canvas.style.height = `${size * rows}px`;
      canvas.width = Math.round(size * cols * sharpness);
      canvas.height = Math.round(size * rows * sharpness);
    }
    resizer.observe(board);

    // --- Words ---

    const touch = window.matchMedia('(pointer: coarse)').matches;
    function helpText(): string {
      if (controls.usingPad) return 'Stick moves. ✕ or R1 picks up and puts down. Hold □ or R2 to chop, wash or spray.';
      return touch
        ? 'Drag to move. Grab picks up and puts down. Hold Use to chop, wash or spray.'
        : 'Arrows move. Space picks up and puts down. Hold Enter to chop, wash or spray.';
    }
    const grabWord = () => (controls.usingPad ? '✕' : touch ? 'Grab' : 'Space');
    const useWord = () => (controls.usingPad ? '□' : touch ? 'Use' : 'Enter');

    /** What's in front of me, in a few words, and whether it'll refuse what I'm holding. */
    function hintFor(held: CookView['held'], t: number): { text: string; bad?: boolean } | null {
      const kk = k!;
      const kind = kk.kinds[t];
      const tile = tiles.get(t);
      const item = tile?.item;
      if (tile?.fire) {
        return held?.k === 'ext' ? { text: `Fire! Hold ${useWord()} to spray it out` } : { text: 'Fire! Get the extinguisher 🧯', bad: true };
      }
      if (!held) {
        if (kind === 'crate') return { text: `${grabWord()}: grab ${FOODS[kk.crates[t]!].name.toLowerCase()}` };
        if (kind === 'rack') return tile?.n ? { text: `${grabWord()}: grab a clean plate` } : { text: 'No clean plates: wash some!', bad: true };
        if (kind === 'dirty' && tile?.n) return { text: `${grabWord()}: grab a dirty plate for the sink` };
        if (kind === 'sink' && tile?.n) return { text: `Hold ${useWord()} to wash` };
        if (kind === 'board' && item?.k === 'food' && FOODS[item.f].chop && item.s === 'raw') return { text: `Hold ${useWord()} to chop` };
        return null;
      }
      if (kind === 'window') {
        const parts = servedParts(held);
        const dish = parts && dishOf(parts, kk.menu);
        if (dish && latest!.tickets.some((tk) => tk.recipe === dish)) return { text: `${grabWord()}: serve the ${RECIPES[dish].name.toLowerCase()}!` };
        return { text: 'No ticket wants that', bad: true };
      }
      if (kind === 'trash') return held.k === 'ext' ? null : { text: `${grabWord()}: throw it away` };
      if (held.k === 'food') {
        const info = FOODS[held.f];
        if (held.s === 'burnt') return { text: 'Burnt! Put it in the trash 🗑️' };
        if (kind === info.cook && !item && !(info.chop && held.s === 'raw')) return { text: `${grabWord()}: cook it` };
        if (info.cook && (kind === 'grill' || kind === 'fryer' || kind === 'griddle' || kind === 'blender') && kind !== info.cook) {
          return { text: info.chop && held.s === 'raw' ? 'Chop it first 🔪' : `That goes on the ${info.cook}`, bad: true };
        }
        if (info.chop && held.s === 'raw' && kind === 'board' && !item) return { text: `${grabWord()}: put it on the board` };
        if (item?.k === 'plate' && !item.dirty) {
          return plateTakes(item.parts, held, kk.menu) ? { text: `${grabWord()}: put it on the plate` }
            : { text: isReady(held) ? "That doesn't go on this plate" : 'Not ready for a plate yet', bad: true };
        }
      }
      if (held.k === 'plate' && !held.dirty && item?.k === 'food') {
        return plateTakes(held.parts, item, kk.menu) ? { text: `${grabWord()}: put it on your plate` }
          : { text: isReady(item) ? "That doesn't go on this plate" : 'Not ready for a plate yet', bad: true };
      }
      if (held.k === 'plate' && held.dirty && kind === 'sink') return { text: `${grabWord()}: put it in the sink` };
      return null;
    }

    function bannerText(state: State): string {
      if (state.phase === 'ready') return `${kitchen(state.kitchen).name}\nOpening in ${Math.max(1, Math.ceil(state.clock))}…`;
      if (state.phase === 'shift') return '';
      const got = starsFor(state.money, state.goals);
      const words = got === 3 ? 'Best diner in town!' : got === 2 ? 'Great shift!' : got === 1 ? 'Not bad!' : 'Rough shift…';
      return `${starText(got)}\n${words}\n$${state.money} · ${state.served} served · ${state.missed} missed`;
    }

    // --- Tickets ---

    const cards = new Map<number, { card: HTMLElement; fill: HTMLElement }>();
    function showTickets(list: TicketView[]) {
      const ids = new Set(list.map((t) => t.id));
      for (const [id, { card }] of cards) {
        if (!ids.has(id)) {
          card.remove();
          cards.delete(id);
        }
      }
      for (const t of list) {
        let entry = cards.get(t.id);
        if (!entry) {
          const card = el('dr-ticket', ticketRow);
          const recipe = RECIPES[t.recipe];
          const look = DISH_LOOK[t.recipe];
          el('dr-ticket-dish', card).textContent = look.emoji;
          el('dr-ticket-name', card).textContent = recipe.name;
          const parts = el('dr-ticket-parts', card);
          for (const f of recipe.parts) {
            const part = el('dr-part', parts, 'span');
            part.title = FOODS[f].name;
            el('dr-part-food', part, 'span').textContent = FOOD_LOOK[f].raw;
            const steps = stepsOf(f);
            if (steps) el('dr-part-steps', part, 'span').textContent = steps;
          }
          const meter = el('dr-ticket-meter', card);
          const fill = el('dr-ticket-fill', meter);
          entry = { card, fill };
          cards.set(t.id, entry);
        }
        const share = clamp(t.left / t.patience, 0, 1);
        entry.fill.style.width = `${share * 100}%`;
        entry.card.dataset.mood = share > 0.5 ? 'ok' : share > 0.25 ? 'meh' : 'cross';
      }
    }

    return {
      update(state) {
        const now = performance.now();
        if (latest) cuesFor(latest, state, me).forEach((cue) => sounds.play(cue));
        if (state.kitchen !== k?.id) {
          k = kitchen(state.kitchen);
          fit();
        }
        latest = state;
        tiles = new Map(state.tiles.map((t) => [t.i, t]));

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

        showTickets(state.phase === 'shift' ? state.tickets : []);
        const seconds = Math.ceil(state.clock);
        const left = `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
        setText(clock, state.phase === 'shift' ? left : '');
        clock.classList.toggle('is-low', state.phase === 'shift' && seconds <= 20);
        setText(money, `$${state.money}`);
        const got = starsFor(state.money, state.goals);
        const next = state.goals[got];
        setText(stars, next === undefined ? starText(got) : `${starText(got)} next at $${next}`);

        const text = bannerText(state);
        setText(banner, text);
        banner.hidden = text === '';
        const playing = state.phase === 'shift' && state.cooks.some((c) => c.id === me);
        grabButton.disabled = !playing;
        useButton.disabled = !playing;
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
