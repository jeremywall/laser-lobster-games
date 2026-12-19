import type { ClientGame } from '@lobster/game-sdk';
import { createControls } from './controls.ts';
import { cuesFor } from './cues.ts';
import { BURST_SECONDS, drawScene } from './draw.ts';
import type { Burst } from './draw.ts';
import { clamp, HEIGHT, move, POWERS, radiusOf, speedOf, SWEEP_SPEED, TICK_MS, WIDTH } from './shared.ts';
import type { Action, Laser, PlayerView, State } from './shared.ts';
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

/** Part of the way from one angle to another, going the short way round. */
function turn(from: number, to: number, amount: number) {
  return from + Math.atan2(Math.sin(to - from), Math.cos(to - from)) * amount;
}

export const game: ClientGame<State, Action> = {
  mount({ root, me, players, send, audio }) {
    const play = createSounds(audio());
    const wrap = el('ld', root);
    const top = el('ld-top', wrap);
    const board = el('ld-board', wrap);
    const canvas = el('ld-canvas', board, 'canvas') as HTMLCanvasElement;
    const banner = el('ld-banner', board);
    banner.setAttribute('role', 'status');
    const bottom = el('ld-bottom', wrap);
    const help = el('ld-help', bottom);
    const fireButton = el('ld-fire', bottom, 'button') as HTMLButtonElement;
    const stick = el('ld-stick', wrap);
    const g = canvas.getContext('2d')!;

    const solo = players.length === 1;
    const infoOf = new Map(players.map((p) => [p.id, p]));
    const colorOf = (id: string) => infoOf.get(id)?.color ?? '#fff';
    const nameOf = (id: string) => (id === me ? 'You' : infoOf.get(id)?.name ?? '');

    const chips = new Map(players.map((p) => {
      const chip = el(`ld-chip${p.id === me ? ' is-me' : ''}`, top);
      chip.style.setProperty('--player', p.color);
      el('ld-chip-name', chip, 'span').textContent = nameOf(p.id);
      const score = el('ld-chip-score', chip, 'span');
      return [p.id, { chip, score }] as const;
    }));
    const roundLabel = el('ld-round', top);

    let latest: State | null = null;
    /**
     * Recent states, oldest first, each at its time on the server's clock. Arrival times
     * wobble, a lot on a slow laptop, and gliding between those made everyone judder.
     */
    let history: { at: number; state: State }[] = [];
    /** Our clock minus the server's, worked out from the earliest arrivals. */
    let offset = 0;
    /** The server's time right now, as far as the newest state can tell us. */
    const serverNow = (now: number) => now - offset;
    let bursts: Burst[] = [];
    /** Where we think we are. Moving ourselves straight away hides the network delay. */
    let self: { x: number; y: number } | null = null;

    function fire() {
      const player = latest?.players.find((p) => p.id === me);
      if (latest?.phase === 'dodge' && player && !player.alive && player.fireIn === 0) send({ fire: true });
    }
    const controls = createControls(wrap, stick, fire);
    fireButton.addEventListener('click', fire);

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

    // --- Working out where things are right now ---

    function friendAt(player: PlayerView, when: number): { x: number; y: number; angle: number } {
      let next = history.findIndex((h) => h.at >= when);
      // Past the newest state: carry on from the last two.
      if (next === -1) next = history.length - 1;
      const find = (i: number) => history[i]?.state.players.find((p) => p.id === player.id);
      const b = find(next) ?? player;
      const a = next > 0 ? find(next - 1) : undefined;
      // A big jump means a new round, so don't glide across the arena.
      const step = a ? Math.hypot(a.x - b.x, a.y - b.y) : Infinity;
      if (!a || step > 15) return b;
      const from = history[next - 1]!.at;
      const gap = Math.max(1, history[next]!.at - from);
      // If a state comes a little late, keep them swimming in a straight line for up to one
      // tick, rather than freezing. Not after a knock, which a straight line would overshoot.
      const t = clamp((when - from) / gap, 0, 1 + (step < 6 ? TICK_MS / gap : 0));
      return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, angle: turn(a.angle, b.angle, t) };
    }

    function myPosition(player: PlayerView, dt: number) {
      const gap = self ? Math.hypot(player.x - self.x, player.y - self.y) : Infinity;
      if (!self || gap > 25) {
        self = { x: player.x, y: player.y };
        return self;
      }
      const [dx, dy] = controls.dir;
      if (latest!.phase === 'ready' || latest!.phase === 'dodge') {
        const speed = speedOf(player.powers);
        move(self, dx * speed, dy * speed, dt, radiusOf(player.powers));
      }
      // Drift back to the server's answer, and hurry if we got knocked.
      const pull = 1 - Math.exp(-dt * (gap > 8 ? 14 : 4));
      self.x += (player.x - self.x) * pull;
      self.y += (player.y - self.y) * pull;
      return self;
    }

    /** Keeps sweeping lasers gliding between updates. */
    function laserNow(laser: Laser, age: number): Laser {
      if (laser.kind !== 'sweep' || laser.warning) return laser;
      return { ...laser, at: laser.at + laser.dir * SWEEP_SPEED * Math.min(age, 0.15) };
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

      bursts = bursts.filter((b) => (b.age += dt) < BURST_SECONDS);
      // How long since the newest state was made, on the server's clock.
      const age = Math.max(0, serverNow(now) - history.at(-1)!.at) / 1000;
      const when = serverNow(now) - DELAY_MS;
      while (history.length > 2 && history[1]!.at < when) history.shift();

      drawScene(g, canvas.width / WIDTH, {
        time: now / 1000,
        bursts,
        colorOf,
        pickups: latest.pickups,
        lasers: latest.lasers.map((l) => laserNow(l, age)),
        lobsters: latest.players.map((p) => {
          const isMe = p.id === me;
          const spot = isMe ? { ...myPosition(p, dt), angle: p.angle } : friendAt(p, when);
          const [dx, dy] = controls.dir;
          if (isMe && (dx || dy)) spot.angle = Math.atan2(dy, dx);
          return {
            ...spot,
            isMe,
            color: colorOf(p.id),
            name: nameOf(p.id),
            alive: p.alive,
            powers: p.powers,
            aiming: isMe && !p.alive && latest!.phase === 'dodge' && p.fireIn === 0,
          };
        }),
      });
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
      const names = (list: PlayerView[]) => list.map((p) => nameOf(p.id)).join(' & ');
      switch (state.phase) {
        case 'ready':
          return `${solo ? 'Get ready' : state.round === state.rounds ? 'Final round' : `Round ${state.round}`}… ${Math.ceil(state.clock)}`;
        case 'dodge':
          return '';
        case 'roundOver': {
          if (solo) return 'Zapped!';
          const left = state.players.filter((p) => p.alive);
          if (left.length === 0) return 'Everyone got zapped!';
          if (left.length === 1) return left[0]!.id === me ? 'You survived!' : `${names(left)} survived!`;
          return `${names(left)} survived!`;
        }
        case 'done': {
          if (solo) return `You lasted ${state.players[0]?.score ?? 0} seconds!`;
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
        if (controls.usingPad) return 'Left stick or d-pad swims.';
        return touch ? 'Drag anywhere to swim.' : 'Swim with the arrow keys or WASD, or drag the mouse.';
      }
      if (state.phase !== 'dodge') return '';
      if (!player.alive) {
        if (solo) return '';
        if (controls.usingPad) return 'You’re a ghost! Point yourself with the left stick, then zap with ✕, A, R1 or R2.';
        return `You’re a ghost! Point yourself, then zap${touch ? '.' : ' with the space bar.'}`;
      }
      return player.powers.map((p) => `${POWERS[p].icon} ${POWERS[p].name}: ${POWERS[p].does}`).join('   ');
    }

    return {
      update(state) {
        const now = performance.now();
        for (const p of state.players) {
          const before = latest?.players.find((old) => old.id === p.id);
          if (before?.alive && !p.alive) bursts.push({ x: p.x, y: p.y, color: colorOf(p.id), age: 0 });
        }
        if (latest) cuesFor(latest, state, me).forEach(play);
        if (latest && latest.round !== state.round) {
          self = null;
          history = [];
        }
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
          ? state.phase === 'dodge' ? `${Math.floor(state.clock)}s` : ''
          : `Round ${state.round} of ${state.rounds}`);

        const player = state.players.find((p) => p.id === me);
        const text = bannerText(state);
        setText(banner, text);
        banner.hidden = text === '';
        setText(help, helpText(state, player));

        const haunting = !solo && state.phase === 'dodge' && !!player && !player.alive;
        fireButton.hidden = !haunting;
        if (haunting) {
          fireButton.disabled = player.fireIn > 0;
          setText(fireButton, player.fireIn > 0 ? `${Math.ceil(player.fireIn)}…` : 'Zap!');
        }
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
