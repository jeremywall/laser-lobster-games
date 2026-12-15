import type { ClientGame } from '@lobster/game-sdk';
import { createControls } from './controls.ts';
import { cuesFor } from './cues.ts';
import { BURST_SECONDS, drawScene } from './draw.ts';
import type { Burst, DrawPoop } from './draw.ts';
import { POOP_SPEED, POWERS, STORM_START, TICK_MS } from './shared.ts';
import type { Action, ApeView, State } from './shared.ts';
import { createSounds } from './sounds.ts';
import './style.css';

/** Other apes are drawn slightly in the past, so there's always a next spot to glide to. */
const DELAY_MS = TICK_MS * 2;
/** The server ignores players who send too much, so space messages out. */
const SEND_EVERY_MS = 60;
const REPEAT_MS = 500;
/** How fast your own ape and the camera catch up with the server, per second. */
const SELF_CATCH_UP = 22;
const CAMERA_CATCH_UP = 9;
const SPLAT_SECONDS = 1.1;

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

interface Spot { x: number; z: number; angle: number }

export const game: ClientGame<State, Action> = {
  mount({ root, me, players, send, audio }) {
    const play = createSounds(audio());
    const wrap = el('td', root);
    const top = el('td-top', wrap);
    const board = el('td-board', wrap);
    const canvas = el('td-canvas', board, 'canvas') as HTMLCanvasElement;
    const banner = el('td-banner', board);
    banner.setAttribute('role', 'status');
    const bottom = el('td-bottom', wrap);
    const help = el('td-help', bottom);
    const throwButton = el('td-throw', bottom, 'button') as HTMLButtonElement;
    const stick = el('td-stick', wrap);
    const g = canvas.getContext('2d')!;

    const infoOf = new Map(players.map((p) => [p.id, p]));
    const colorOf = (id: string) => infoOf.get(id)?.color ?? '#fff';
    const nameOf = (id: string) => (id === me ? 'You' : infoOf.get(id)?.name ?? '');

    const chips = new Map(players.map((p) => {
      const chip = el(`td-chip${p.id === me ? ' is-me' : ''}`, top);
      chip.style.setProperty('--player', p.color);
      el('td-chip-name', chip, 'span').textContent = nameOf(p.id);
      const score = el('td-chip-score', chip, 'span');
      return [p.id, { chip, score }] as const;
    }));
    const roundLabel = el('td-round', top);

    let latest: State | null = null;
    /** Recent states, oldest first, each at its time on the server's clock. */
    let history: { at: number; state: State }[] = [];
    /** Our clock minus the server's, worked out from the earliest arrivals. */
    let offset = 0;
    const serverNow = (now: number) => now - offset;
    let bursts: Burst[] = [];
    let splat = 0;
    /** Where our own ape and the camera are drawn, easing toward the server's answer. */
    let self: Spot | null = null;
    let camera: Spot | null = null;

    function toss() {
      const ape = latest?.apes.find((a) => a.id === me);
      if (latest?.phase === 'play' && ape?.alive && ape.reload === 0) send({ throw: true });
    }
    const controls = createControls(wrap, stick, toss);
    throwButton.addEventListener('click', toss);

    // --- Sending our steering ---

    let sent = { turn: 0, walk: 0 };
    let sentAt = 0;
    function sendSteering(now: number) {
      const { turn: t, walk: w } = controls.steer;
      const changed = Math.hypot(t - sent.turn, w - sent.walk) > 0.04;
      const moving = t !== 0 || w !== 0;
      if (now - sentAt < (changed ? SEND_EVERY_MS : moving ? REPEAT_MS : Infinity)) return;
      sent = { turn: t, walk: w };
      sentAt = now;
      send({ turn: t, walk: w });
    }

    // --- Working out where things are right now ---

    function apeAt(ape: ApeView, when: number): Spot {
      let next = history.findIndex((h) => h.at >= when);
      if (next === -1) next = history.length - 1;
      const find = (i: number) => history[i]?.state.apes.find((a) => a.id === ape.id);
      const b = find(next) ?? ape;
      const a = next > 0 ? find(next - 1) : undefined;
      // A big jump means a new round, so don't glide across the arena.
      if (!a || Math.hypot(a.x - b.x, a.z - b.z) > 15) return b;
      const from = history[next - 1]!.at;
      const gap = Math.max(1, history[next]!.at - from);
      const t = Math.min(1, Math.max(0, (when - from) / gap));
      return { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t, angle: turn(a.angle, b.angle, t) };
    }

    function easeSelf(ape: ApeView, dt: number): Spot {
      if (!self || Math.hypot(ape.x - self.x, ape.z - self.z) > 15) self = { x: ape.x, z: ape.z, angle: ape.angle };
      const pull = 1 - Math.exp(-dt * SELF_CATCH_UP);
      self.x += (ape.x - self.x) * pull;
      self.z += (ape.z - self.z) * pull;
      self.angle = turn(self.angle, ape.angle, pull);
      return self;
    }

    // --- Drawing ---

    let lastFrame = performance.now();
    let frame = requestAnimationFrame(function draw(now) {
      frame = requestAnimationFrame(draw);
      const dt = Math.min(0.1, Math.max(0, now - lastFrame) / 1000);
      lastFrame = now;
      sendSteering(now);
      if (!latest || canvas.width === 0 || history.length === 0) return;

      bursts = bursts.filter((b) => (b.age += dt) < BURST_SECONDS);
      splat = Math.max(0, splat - dt / SPLAT_SECONDS);
      const when = serverNow(now) - DELAY_MS;
      while (history.length > 2 && history[1]!.at < when) history.shift();

      const spots = new Map(latest.apes.map((a) => [a.id, a.id === me ? easeSelf(a, dt) : apeAt(a, when)]));

      // The camera follows us, or, once we're out, the first ape still in it.
      const mine = latest.apes.find((a) => a.id === me);
      const watched = mine?.alive ? mine : latest.apes.find((a) => a.alive) ?? mine;
      const goal = watched ? spots.get(watched.id) : undefined;
      if (goal) {
        if (!camera || Math.hypot(goal.x - camera.x, goal.z - camera.z) > 20) camera = { ...goal };
        const pull = 1 - Math.exp(-dt * CAMERA_CATCH_UP);
        camera.x += (goal.x - camera.x) * pull;
        camera.z += (goal.z - camera.z) * pull;
        camera.angle = turn(camera.angle, goal.angle, pull);
      }
      if (!camera) return;

      // Poops come from the older state around `when`, carried on to that moment.
      const older = [...history].reverse().find((h) => h.at <= when) ?? history[0]!;
      const carry = Math.min(0.12, Math.max(0, (when - older.at) / 1000));
      const poops: DrawPoop[] = older.state.poops.map((p) => ({
        x: p.x + Math.cos(p.angle) * POOP_SPEED * carry,
        z: p.z + Math.sin(p.angle) * POOP_SPEED * carry,
        age: p.age + carry,
      }));

      const stormy = latest.phase === 'play' ? latest.storm : 0;
      drawScene(g, canvas.width, canvas.height, {
        time: now / 1000,
        cam: camera,
        apes: latest.apes.filter((a) => a.alive).map((a) => ({
          ...spots.get(a.id)!,
          color: colorOf(a.id),
          name: nameOf(a.id),
          hearts: a.hearts,
          isMe: a.id === me,
          powers: a.powers,
          ready: a.reload === 0 && latest!.phase === 'play',
          safe: a.safe > 0,
        })),
        poops,
        pickups: latest.pickups,
        bursts,
        safeRadius: latest.safeRadius,
        storm: stormy,
        splat,
      });
    });

    const resizer = new ResizeObserver(() => {
      const sharpness = Math.min(2, window.devicePixelRatio || 1);
      canvas.width = Math.round(board.clientWidth * sharpness);
      canvas.height = Math.round(board.clientHeight * sharpness);
    });
    resizer.observe(board);

    // --- Words ---

    function bannerText(state: State): string {
      const names = (list: ApeView[]) => list.map((a) => nameOf(a.id)).join(' & ');
      switch (state.phase) {
        case 'ready':
          return `${state.round === state.rounds ? 'Final round' : `Round ${state.round}`}… ${Math.ceil(state.clock)}`;
        case 'play':
          return '';
        case 'roundOver': {
          const left = state.apes.filter((a) => a.alive);
          if (left.length === 0) return 'Everyone got splatted!';
          if (left.length === 1) return left[0]!.id === me ? 'You are the top ape!' : `${names(left)} is the top ape!`;
          return `${names(left)} survived!`;
        }
        case 'done': {
          const best = Math.max(0, ...state.apes.map((a) => a.score));
          const won = state.apes.filter((a) => best > 0 && a.score === best);
          if (won.length === 0) return 'Nobody won!';
          if (won.length > 1) return `Tie! ${names(won)}`;
          return won[0]!.id === me ? 'You win!' : `${names(won)} wins!`;
        }
      }
    }

    const touch = window.matchMedia('(pointer: coarse)').matches;
    function helpText(state: State, ape: ApeView | undefined): string {
      if (!ape) return '';
      if (state.phase === 'ready') {
        return touch
          ? 'Drag up to walk, left or right to turn. Tap Toss to throw poop!'
          : 'Walk with W and S, turn with A and D, throw with the space bar.';
      }
      if (state.phase !== 'play') return '';
      if (!ape.alive) return 'You’re out! Watch the others.';
      if (state.clock < STORM_START) {
        const powers = ape.powers.map((p) => `${POWERS[p].icon} ${POWERS[p].name}`).join('   ');
        return powers || '';
      }
      return '⛈ Stay inside the circle!';
    }

    return {
      update(state) {
        const now = performance.now();
        for (const a of state.apes) {
          const before = latest?.apes.find((old) => old.id === a.id);
          if (!before) continue;
          if (a.hearts < before.hearts || (before.powers.includes('shield') && !a.powers.includes('shield') && a.alive)) {
            // Show it when the ape we see, which is a moment in the past, gets there.
            bursts.push({ x: a.x, z: a.z, age: -DELAY_MS / 1000 });
            if (a.id === me && a.hearts < before.hearts) splat = 1;
          }
        }
        if (latest) cuesFor(latest, state, me).forEach(play);
        if (latest && latest.round !== state.round) {
          self = null;
          camera = null;
          history = [];
          bursts = [];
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
          if (history.length > 60) history.splice(0, history.length - 60);
        }

        const best = Math.max(0, ...state.apes.map((a) => a.score));
        for (const [id, { chip, score }] of chips) {
          const a = state.apes.find((ape) => ape.id === id);
          chip.classList.toggle('is-out', !a || !a.alive);
          chip.classList.toggle('is-best', best > 0 && a?.score === best);
          setText(score, a ? `${a.alive ? '♥'.repeat(Math.max(0, a.hearts)) : ''} ${a.score}`.trim() : '–');
        }
        const storm = state.phase === 'play'
          ? state.clock < STORM_START ? `  ⛈ ${Math.ceil(STORM_START - state.clock)}s` : '  ⛈'
          : '';
        setText(roundLabel, `Round ${state.round} of ${state.rounds}${storm}`);

        const ape = state.apes.find((a) => a.id === me);
        const text = bannerText(state);
        setText(banner, text);
        banner.hidden = text === '';
        setText(help, helpText(state, ape));

        const fighting = state.phase === 'play' && !!ape?.alive;
        throwButton.hidden = !fighting;
        if (fighting) {
          throwButton.disabled = ape.reload > 0;
          setText(throwButton, ape.reload > 0 ? 'Loading…' : '💩 Toss!');
          throwButton.style.setProperty('--wait', String(Math.min(1, ape.reload / 1.3)));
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
