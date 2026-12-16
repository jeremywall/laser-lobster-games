import type { ClientGame } from '@lobster/game-sdk';
import { createControls } from './controls.ts';
import { cuesFor } from './cues.ts';
import { drawScene } from './draw.ts';
import type { Splash } from './draw.ts';
import { clamp, SIZE, TICK_MS } from './shared.ts';
import type { Action, PlayerView, State } from './shared.ts';
import { createSounds } from './sounds.ts';
import './style.css';

/** Everyone is drawn slightly in the past, so there's always a next spot to glide to. */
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

/** Part of the way from one angle to another, going the short way round. */
function turn(from: number, to: number, amount: number) {
  return from + Math.atan2(Math.sin(to - from), Math.cos(to - from)) * amount;
}

export const game: ClientGame<State, Action> = {
  mount({ root, me, players, send, audio }) {
    const play = createSounds(audio());
    const wrap = el('is', root);
    const top = el('is-top', wrap);
    const board = el('is-board', wrap);
    const canvas = el('is-canvas', board, 'canvas') as HTMLCanvasElement;
    const banner = el('is-banner', board);
    banner.setAttribute('role', 'status');
    const bottom = el('is-bottom', wrap);
    const help = el('is-help', bottom);
    const shoveButton = el('is-shove', bottom, 'button') as HTMLButtonElement;
    shoveButton.textContent = 'Shove!';
    shoveButton.setAttribute('aria-label', 'Hold to charge a shove, let go to shove');
    const stick = el('is-stick', wrap);
    const g = canvas.getContext('2d')!;

    const solo = players.length === 1;
    const infoOf = new Map(players.map((p) => [p.id, p]));
    const colorOf = (id: string) => infoOf.get(id)?.color ?? '#fff';
    const nameOf = (id: string) => (id === me ? 'You' : infoOf.get(id)?.name ?? '');

    const chips = new Map(players.map((p) => {
      const chip = el(`is-chip${p.id === me ? ' is-me' : ''}`, top);
      chip.style.setProperty('--player', p.color);
      el('is-chip-name', chip, 'span').textContent = nameOf(p.id);
      const score = el('is-chip-score', chip, 'span');
      return [p.id, { chip, score }] as const;
    }));
    const roundLabel = el('is-round', top);

    let latest: State | null = null;
    /**
     * Recent states, oldest first, each at its time on the server's clock. Arrival times
     * wobble, a lot on a slow laptop, and gliding between those made everyone judder.
     */
    let history: { at: number; state: State }[] = [];
    /** Our clock minus the server's, worked out from the earliest arrivals. */
    let offset = 0;
    let splashes: Splash[] = [];

    const controls = createControls(
      wrap, stick, shoveButton,
      () => send({ charge: true }),
      () => send({ shove: true }),
    );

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

    function spotAt(player: PlayerView, when: number): { x: number; y: number; angle: number } {
      let next = history.findIndex((h) => h.at >= when);
      // Past the newest state: carry on from the last two.
      if (next === -1) next = history.length - 1;
      const find = (i: number) => history[i]?.state.players.find((p) => p.id === player.id);
      const b = find(next) ?? player;
      const a = next > 0 ? find(next - 1) : undefined;
      // A big jump means a new round, so don't glide across the sea.
      if (!a || Math.hypot(a.x - b.x, a.y - b.y) > 15) return b;
      const from = history[next - 1]!.at;
      const gap = Math.max(1, history[next]!.at - from);
      // If a state comes a little late, keep sliding in a straight line for up to one tick.
      const t = clamp((when - from) / gap, 0, 1 + TICK_MS / gap);
      return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, angle: turn(a.angle, b.angle, t) };
    }

    // --- Drawing ---

    let lastFrame = performance.now();
    let frame = requestAnimationFrame(function draw(now) {
      frame = requestAnimationFrame(draw);
      const dt = Math.min(0.1, Math.max(0, now - lastFrame) / 1000);
      lastFrame = now;
      sendDirection(now);
      if (!latest || canvas.width === 0) return;

      for (const s of splashes) s.age += dt;
      const when = now - offset - DELAY_MS;
      while (history.length > 2 && history[1]!.at < when) history.shift();
      // The iceberg shrinks smoothly too.
      const [a, b] = history;
      const berg = a && b
        ? a.state.berg + (b.state.berg - a.state.berg) * clamp((when - a.at) / Math.max(1, b.at - a.at), 0, 1)
        : latest.berg;

      drawScene(g, canvas.width / SIZE, {
        time: now / 1000,
        berg,
        splashes,
        lobsters: latest.players.filter((p) => p.alive).map((p) => {
          const isMe = p.id === me;
          const spot = spotAt(p, when);
          // Turn ourselves straight away, so aiming feels quick.
          const [dx, dy] = controls.dir;
          if (isMe && (dx || dy)) spot.angle = Math.atan2(dy, dx);
          return {
            ...spot,
            isMe,
            color: colorOf(p.id),
            name: nameOf(p.id),
            charge: p.charge,
            shoving: p.shoving,
          };
        }),
      });
    });

    const resizer = new ResizeObserver(() => {
      const fit = Math.min(board.clientWidth, board.clientHeight) / SIZE;
      const sharpness = Math.min(2, window.devicePixelRatio || 1);
      canvas.style.width = `${fit * SIZE}px`;
      canvas.style.height = `${fit * SIZE}px`;
      canvas.width = Math.round(fit * SIZE * sharpness);
      canvas.height = Math.round(fit * SIZE * sharpness);
    });
    resizer.observe(board);

    // --- Words ---

    function bannerText(state: State): string {
      const names = (list: PlayerView[]) => list.map((p) => nameOf(p.id)).join(' & ');
      switch (state.phase) {
        case 'ready': {
          const title = solo ? 'Practice' : state.players.some((p) => p.score === state.toWin - 1) && state.round > 1
            ? 'Match point'
            : `Round ${state.round}`;
          return `${title}… ${Math.ceil(state.clock)}`;
        }
        case 'sumo':
          return '';
        case 'roundOver':
          if (solo) return state.roundWinner ? 'You stayed dry!' : 'Splash!';
          if (!state.roundWinner) return 'Nobody won that round!';
          return state.roundWinner === me ? 'You win the round!' : `${nameOf(state.roundWinner)} wins the round!`;
        case 'done': {
          if (solo) return state.roundWinner ? 'You stayed dry!' : 'Splash! Try again?';
          const best = Math.max(0, ...state.players.map((p) => p.score));
          const won = state.players.filter((p) => best > 0 && p.score === best);
          if (won.length === 0) return 'Nobody won!';
          if (won.length > 1) return `Tie! ${names(won)}`;
          return won[0]!.id === me ? 'You win!' : `${names(won)} wins!`;
        }
      }
    }

    const touch = window.matchMedia('(pointer: coarse)').matches;
    function helpText(state: State, player: PlayerView | undefined): string {
      if (!player) return '';
      if (state.phase === 'ready') {
        return touch
          ? 'Drag anywhere to slide. Hold Shove to charge, let go to lunge.'
          : 'Slide with the arrow keys. Hold Space or Enter to charge, let go to shove.';
      }
      if (state.phase === 'sumo' && !player.alive) return 'Splash! Watch until the next round.';
      return '';
    }

    return {
      update(state) {
        const now = performance.now();
        if (latest && latest.round !== state.round) {
          history = [];
          splashes = [];
        }
        if (latest && latest.round === state.round) {
          for (const p of state.players) {
            const before = latest.players.find((old) => old.id === p.id);
            if (before?.alive && !p.alive) {
              splashes.push({ x: before.x, y: before.y, color: colorOf(p.id), name: nameOf(p.id), age: 0 });
            }
          }
        }
        if (latest) cuesFor(latest, state, me).forEach(play);
        latest = state;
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

        const best = Math.max(0, ...state.players.map((p) => p.score));
        for (const [id, { chip, score }] of chips) {
          const p = state.players.find((player) => player.id === id);
          chip.classList.toggle('is-out', !p || !p.alive);
          chip.classList.toggle('is-best', !solo && best > 0 && p?.score === best);
          setText(score, solo ? '' : String(p?.score ?? '–'));
        }
        setText(roundLabel, solo
          ? state.phase === 'sumo' ? `${Math.floor(state.clock)}s` : ''
          : `Round ${state.round} · first to ${state.toWin}`);

        const player = state.players.find((p) => p.id === me);
        const text = bannerText(state);
        setText(banner, text);
        banner.hidden = text === '';
        setText(help, helpText(state, player));
        // Not disabled: a disabled button never hears the finger lift, and the shove would stick.
        const canShove = !!player?.alive && state.phase === 'sumo';
        shoveButton.classList.toggle('is-off', !canShove);
        shoveButton.setAttribute('aria-disabled', String(!canShove));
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
