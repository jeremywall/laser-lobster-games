import * as THREE from 'three';
import type { ClientGame } from '@lobster/game-sdk';
import { createControls } from './controls.ts';
import { cuesFor } from './cues.ts';
import { angleTo } from './physics.ts';
import { Self } from './self.ts';
import { LAPS, TICK_MS } from './shared.ts';
import type { Action, Item, KartView, State } from './shared.ts';
import { createBanana, createBox, createKart, createLabel, createWorld, disposeAll, SKY } from './scene.ts';
import { createSounds } from './sounds.ts';
import { boxSpots, centre, LENGTH, locate } from './track.ts';
import './style.css';

/** Other karts are drawn slightly in the past, so there's always a next spot to glide to. */
const DELAY_MS = TICK_MS * 2;
/** The server ignores players who send too much, so space messages out. */
const SEND_EVERY_MS = 50;
const REPEAT_MS = 400;
const ICONS: Record<Item, string> = { boost: '🚀', banana: '🍌', shield: '🛡️' };
const NAMES: Record<Item, string> = { boost: 'speed boost', banana: 'banana', shield: 'shield' };

function el(className: string, parent: HTMLElement, tag = 'div'): HTMLElement {
  const node = document.createElement(tag);
  node.className = className;
  parent.append(node);
  return node;
}

function setText(node: HTMLElement, text: string) {
  if (node.textContent !== text) node.textContent = text;
}

const ordinal = (n: number) => `${n}${['th', 'st', 'nd', 'rd'][n % 100 > 10 && n % 100 < 14 ? 0 : n % 10] ?? 'th'}`;
const mixAngle = (a: number, b: number, t: number) => a + angleTo(a, b) * t;
const clock = (seconds: number) => `${Math.floor(seconds / 60)}:${(seconds % 60).toFixed(1).padStart(4, '0')}`;

interface Spot { x: number; z: number; yaw: number; speed: number }

export const game: ClientGame<State, Action> = {
  mount({ root, me, players, send, audio }) {
    // First, because it throws if this device can't do 3D.
    const modest = /\bCrOS\b/.test(navigator.userAgent) || (navigator.hardwareConcurrency || 8) <= 2;
    const renderer = new THREE.WebGLRenderer({ antialias: !modest, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(modest ? 1 : 1.75, window.devicePixelRatio || 1));
    const play = createSounds(audio());

    const wrap = el('sr', root);
    renderer.domElement.className = 'sr-canvas';
    wrap.append(renderer.domElement);
    const hud = el('sr-hud', wrap);
    const placeLabel = el('sr-place', hud);
    const lapLabel = el('sr-lap', hud);
    const board = el('sr-board', hud);
    const map = el('sr-map', hud, 'canvas') as HTMLCanvasElement;
    const banner = el('sr-banner', hud);
    banner.setAttribute('role', 'status');
    const help = el('sr-help', hud);
    const pad = el('sr-pad', hud);
    const left = el('sr-btn sr-left', pad, 'button');
    const right = el('sr-btn sr-right', pad, 'button');
    const brake = el('sr-btn sr-brake', pad, 'button');
    left.textContent = '◀';
    right.textContent = '▶';
    brake.textContent = '🛑';
    for (const b of [left, right, brake]) b.setAttribute('aria-hidden', 'true');
    const slot = el('sr-slot', hud, 'button') as HTMLButtonElement;
    const byId = new Map(players.map((p) => [p.id, p]));
    const nameOf = (id: string) => byId.get(id)?.name ?? '?';
    const colorOf = (id: string) => byId.get(id)?.color ?? '#fff';

    // --- Touch or keyboard? Whichever you used last. ---
    let touching = window.matchMedia('(pointer: coarse)').matches;
    const setTouch = (on: boolean) => {
      touching = on;
      if (on) wrap.dataset.touch = '';
      else delete wrap.dataset.touch;
    };
    setTouch(touching);
    const onKey = () => setTouch(false);
    const onTouch = (e: PointerEvent) => {
      if (e.pointerType === 'touch') setTouch(true);
    };
    window.addEventListener('keydown', onKey);
    wrap.addEventListener('pointerdown', onTouch);

    // --- The scene ---

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(SKY);
    scene.fog = new THREE.Fog(SKY, 120, 420);
    const camera = new THREE.PerspectiveCamera(65, 1, 0.5, 900);
    scene.add(createWorld());

    const karts = new Map(players.map((p) => {
      const kart = createKart(p.color);
      if (p.id !== me) {
        const label = createLabel(p.name, p.color);
        label.position.y = 4.4;
        kart.root.add(label);
      }
      scene.add(kart.root);
      return [p.id, kart] as const;
    }));
    const boxes = boxSpots.map((spot) => {
      const box = createBox();
      box.position.set(spot.x, 2, spot.z);
      scene.add(box);
      return box;
    });
    const bananaMeshes: THREE.Mesh[] = [];
    const bananaModel = createBanana();

    // --- The minimap ---

    const mapCtx = map.getContext('2d')!;
    const outline = Array.from({ length: 80 }, (_, i) => centre((i / 80) * LENGTH));
    const xs = outline.map((p) => p.x);
    const zs = outline.map((p) => p.z);
    const bounds = [Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)] as [number, number, number, number];
    function drawMap(state: State) {
      const w = map.width;
      const h = map.height;
      const size = Math.max(bounds[1] - bounds[0], bounds[3] - bounds[2]) * 1.1;
      const cx = (bounds[0] + bounds[1]) / 2;
      const cz = (bounds[2] + bounds[3]) / 2;
      // Up on the map is up the screen when the track is viewed from above with +z at the top.
      const at = (x: number, z: number): [number, number] => [w / 2 + ((x - cx) / size) * w, h / 2 - ((z - cz) / size) * h];
      mapCtx.clearRect(0, 0, w, h);
      mapCtx.lineWidth = 6 * (w / 130);
      mapCtx.strokeStyle = '#ffffffaa';
      mapCtx.lineJoin = 'round';
      mapCtx.beginPath();
      outline.forEach((p, i) => {
        const [x, y] = at(p.x, p.z);
        if (i === 0) mapCtx.moveTo(x, y);
        else mapCtx.lineTo(x, y);
      });
      mapCtx.closePath();
      mapCtx.stroke();
      for (const k of [...state.karts].sort((a) => (a.id === me ? 1 : -1))) {
        const [x, y] = at(k.x, k.z);
        mapCtx.fillStyle = colorOf(k.id);
        mapCtx.strokeStyle = '#04182a';
        mapCtx.lineWidth = 2 * (w / 130);
        mapCtx.beginPath();
        mapCtx.arc(x, y, (k.id === me ? 6 : 4) * (w / 130), 0, Math.PI * 2);
        mapCtx.fill();
        mapCtx.stroke();
      }
    }
    map.width = map.height = 260;

    // --- State ---

    let latest: State | null = null;
    /** Recent states, oldest first, each at its time on the server's clock. */
    let history: { at: number; state: State }[] = [];
    /** Our clock minus the server's, worked out from the earliest arrivals. */
    let offset = 0;
    const serverNow = (now: number) => now - offset;

    let self: Self | null = null;
    /** How far our drawn kart is from where it really is, shrinking as it catches up. */
    let slack = { x: 0, z: 0, yaw: 0 };
    let shown: Spot | null = null;
    let camYaw = 0;
    let camPos: THREE.Vector3 | null = null;

    // --- Telling the server, and timing its answers ---

    let sent: [number, number] = [0, 0];
    let sentAt = 0;
    let n = 0;
    const sentTimes = new Map<number, number>();
    /** How old the server's answers are, in milliseconds. */
    let lag = 80;

    function useItem() {
      if (latest?.phase === 'play' && latest.held) send({ press: 'item' });
    }
    const controls = createControls({ left, right, brake }, useItem, () => touching);
    slot.addEventListener('click', useItem);

    function sendDrive(drive: [number, number], now: number) {
      const changed = Math.hypot(drive[0] - sent[0], drive[1] - sent[1]) > 0.04;
      if (now - sentAt < (changed ? SEND_EVERY_MS : drive[0] !== 0 || drive[1] !== 0 ? REPEAT_MS : Infinity)) return;
      sent = drive;
      sentAt = now;
      sentTimes.set(++n, now);
      send({ drive, n });
    }

    function timeAnswer(seen: number, now: number) {
      const at = sentTimes.get(seen);
      if (at === undefined) return;
      lag += (Math.min(600, now - at) - lag) * 0.15;
      for (const key of sentTimes.keys()) if (key <= seen) sentTimes.delete(key);
    }

    // --- Working out where karts are right now ---

    function spotAt(id: string, when: number): Spot | null {
      let next = history.findIndex((h) => h.at >= when);
      if (next === -1) next = history.length - 1;
      const find = (i: number) => history[i]?.state.karts.find((k) => k.id === id);
      const b = find(next);
      if (!b) return null;
      const a = next > 0 ? find(next - 1) : undefined;
      // A big jump means something odd, so don't glide across the track.
      if (!a || Math.hypot(a.x - b.x, a.z - b.z) > 40) return b;
      const from = history[next - 1]!.at;
      const gap = Math.max(1, history[next]!.at - from);
      const t = Math.min(1.3, Math.max(0, (when - from) / gap));
      return {
        x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t, yaw: mixAngle(a.yaw, b.yaw, t), speed: a.speed + (b.speed - a.speed) * t,
      };
    }

    const driving = (s: State, k: KartView | undefined) => s.phase === 'play' && !!k && k.finished < 0;

    // --- Drawing ---

    let lastFrame = performance.now();
    let frame = requestAnimationFrame(function draw(now) {
      frame = requestAnimationFrame(draw);
      const dt = Math.min(0.1, Math.max(0, now - lastFrame) / 1000);
      lastFrame = now;
      if (!latest || history.length === 0 || wrap.clientWidth === 0) return;
      const state = latest;
      const mine = state.karts.find((k) => k.id === me);
      const drive = controls.drive;
      if (driving(state, mine)) sendDrive(drive, now);
      else if (state.phase !== 'play') sendDrive([0, 0], now);

      const when = serverNow(now) - DELAY_MS;
      while (history.length > 2 && history[1]!.at < when) history.shift();

      for (const k of state.karts) {
        const kart = karts.get(k.id);
        if (!kart) continue;
        let at: Spot | null;
        if (k.id === me && mine) {
          if (driving(state, mine)) {
            if (!self) self = new Self(mine);
            self.step(drive, dt, now);
            at = self.body;
          } else {
            self = null;
            at = spotAt(k.id, when);
          }
          if (at) {
            // Carry on from where we were drawn, closing the gap over a moment.
            const pull = Math.exp(-dt * 10);
            slack.x *= pull;
            slack.z *= pull;
            slack.yaw *= pull;
            at = { x: at.x + slack.x, z: at.z + slack.z, yaw: at.yaw + slack.yaw, speed: at.speed };
            shown = at;
          }
        } else {
          at = spotAt(k.id, when);
        }
        if (!at) continue;
        const spinning = k.slip > 0;
        kart.root.position.set(at.x, 0, at.z);
        kart.root.rotation.y = at.yaw;
        kart.body.rotation.y = spinning ? now / 60 : 0;
        kart.body.position.y = spinning ? 0.3 + Math.abs(Math.sin(now / 90)) * 0.5 : 0;
        kart.bubble.visible = k.shield;
        kart.flame.visible = k.boost > 0;
        kart.flame.scale.z = 0.8 + Math.sin(now / 40) * 0.25;
        kart.roll(at.speed * dt);
      }

      // The camera follows from behind, and keeps looking ahead while we spin.
      if (shown) {
        const slipping = (mine?.slip ?? 0) > 0;
        if (!camPos) camYaw = shown.yaw;
        if (!slipping) camYaw = mixAngle(camYaw, shown.yaw, 1 - Math.exp(-dt * 5));
        const back = 11 + Math.min(1, Math.abs(shown.speed) / 34) * 2.5;
        const want = new THREE.Vector3(shown.x - Math.sin(camYaw) * back, 5.6, shown.z - Math.cos(camYaw) * back);
        if (!camPos || camPos.distanceTo(want) > 60) camPos = want.clone();
        camPos.lerp(want, 1 - Math.exp(-dt * 12));
        camera.position.copy(camPos);
        camera.lookAt(shown.x + Math.sin(camYaw) * 9, 1.5, shown.z + Math.cos(camYaw) * 9);
        const boosting = (mine?.boost ?? 0) > 0;
        const fov = (wrap.clientWidth / wrap.clientHeight < 1 ? 80 : 65) + (boosting ? 10 : 0);
        camera.fov += (fov - camera.fov) * (1 - Math.exp(-dt * 6));
        camera.updateProjectionMatrix();
      }

      boxes.forEach((box, i) => {
        box.visible = !state.taken.includes(i);
        box.rotation.y = now / 600;
        box.position.y = 2 + Math.sin(now / 400 + i) * 0.3;
      });
      while (bananaMeshes.length < state.bananas.length) {
        const peel = bananaModel.clone();
        scene.add(peel);
        bananaMeshes.push(peel);
      }
      bananaMeshes.forEach((peel, i) => {
        const b = state.bananas[i];
        peel.visible = !!b;
        if (b) peel.position.set(b[0], 0.3, b[1]);
      });

      renderer.render(scene, camera);
      drawMap(state);
    });

    const resizer = new ResizeObserver(() => {
      const w = wrap.clientWidth;
      const h = wrap.clientHeight;
      if (w === 0 || h === 0) return;
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    });
    resizer.observe(wrap);

    // --- Words ---

    function bannerText(state: State, mine: KartView | undefined): string {
      if (state.phase === 'ready') return state.clock > 0.9 ? String(Math.ceil(state.clock - 1)) : 'GO!';
      if (state.phase === 'play') {
        if (state.clock < 1.2) return 'GO!';
        if (mine && mine.finished >= 0) return `${ordinal(mine.place)} place!`;
        if (state.lastChance >= 0 && mine) return `Hurry! ${Math.ceil(state.lastChance)}`;
        if (shown && mine && mine.speed > 3) {
          const track = locate(shown.x, shown.z).yaw;
          if (Math.abs(angleTo(shown.yaw, track)) > 2.2) return 'Wrong way!';
        }
        return '';
      }
      const winner = state.karts.find((k) => k.finished >= 0 && k.place === 1);
      if (!winner) return 'Nobody finished!';
      return winner.id === me ? 'You win!' : `${nameOf(winner.id)} wins!`;
    }

    function helpText(state: State, mine: KartView | undefined): string {
      if (!mine) return '';
      if (state.phase === 'ready') {
        return touching
          ? 'Steer with ◀ ▶. Tap the box to use your item.'
          : 'Arrow keys drive (↑ gas, ↓ brake). Space or Enter uses your item.';
      }
      if (state.phase === 'play' && state.clock < 8 && state.held) return `You have a ${NAMES[state.held]}!`;
      return '';
    }

    const rows = new Map<string, { row: HTMLElement; time: HTMLElement }>();
    for (const p of players) {
      const row = el('sr-row', board);
      row.style.setProperty('--player', p.color);
      row.classList.toggle('is-me', p.id === me);
      el('sr-dot', row, 'span');
      const name = el('sr-name', row, 'span');
      name.textContent = p.name;
      rows.set(p.id, { row, time: el('sr-time', row, 'span') });
    }

    return {
      update(state) {
        const now = performance.now();
        const before = latest;
        if (before) for (const cue of cuesFor(before, state, me)) play(cue);
        latest = state;
        if (before && before.phase === 'ready' && state.phase === 'play') self = null;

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

        const mine = state.karts.find((k) => k.id === me);
        if (mine) {
          timeAnswer(mine.seen, now);
          if (self && driving(state, mine)) {
            const { x, z, yaw } = self.body;
            self.correct(mine, now - lag);
            slack.x += x - self.body.x;
            slack.z += z - self.body.z;
            slack.yaw += yaw - self.body.yaw;
            // A sudden big move (a bump, or back to the track) is shown as it is.
            if (Math.hypot(slack.x, slack.z) > 8) slack = { x: 0, z: 0, yaw: 0 };
          }
        }

        for (const p of players) {
          const r = rows.get(p.id)!;
          const k = state.karts.find((q) => q.id === p.id);
          r.row.hidden = !k;
          if (!k) continue;
          r.row.style.order = String(k.place);
          setText(r.time, k.finished >= 0 ? clock(k.finished) : '');
        }

        if (mine) {
          placeLabel.innerHTML = '';
          placeLabel.append(ordinal(mine.place), Object.assign(document.createElement('small'), { textContent: ` / ${state.karts.length}` }));
          setText(lapLabel, mine.finished >= 0 ? 'Finished!' : `Lap ${mine.lap} of ${LAPS}`);
        }
        const text = bannerText(state, mine);
        setText(banner, text);
        banner.hidden = text === '';
        banner.classList.toggle('is-wrong', text === 'Wrong way!');
        setText(help, helpText(state, mine));
        const held = state.held ? ICONS[state.held] : '';
        setText(slot, held);
        slot.setAttribute('aria-label', state.held ? `Use ${NAMES[state.held]}` : 'No item');
        slot.disabled = !state.held;
      },
      destroy() {
        cancelAnimationFrame(frame);
        resizer.disconnect();
        controls.destroy();
        window.removeEventListener('keydown', onKey);
        disposeAll(scene);
        renderer.dispose();
        wrap.remove();
      },
    };
  },
};
