import * as THREE from 'three';
import type { ClientGame, Player } from '@lobster/game-sdk';
import { bikeSpots, hitDistance } from './city.ts';
import { createControls } from './controls.ts';
import { lookTurn } from './gamepad.ts';
import type { Press } from './controls.ts';
import { cuesFor } from './cues.ts';
import { createMap } from './map.ts';
import { createBike, createCar, createLabel, createPerson, createStars } from './models.ts';
import { angleTo, clamp, floorAt } from './physics.ts';
import { Self } from './self.ts';
import { BONK_REACH, MOUNT_REACH, TICK_MS } from './shared.ts';
import type { Action, PlayerView, State } from './shared.ts';
import { createSounds } from './sounds.ts';
import './style.css';
import { createWorld, disposeAll, SKY } from './world.ts';

/** Friends are drawn slightly in the past, so there's always a next spot to glide to. */
const DELAY_MS = TICK_MS * 2;
/** The server ignores players who send too much, so space messages out. */
const SEND_EVERY_MS = 50;
const REPEAT_MS = 500;
const BITS = 60;
const EASY_KEY = 'bonk-city-easy-controls';
const EYES_KEY = 'bonk-city-first-person';
/** How fast easy controls turn you, in radians a second. */
const EASY_TURN = 2.2;

function el(className: string, parent: HTMLElement, tag = 'div'): HTMLElement {
  const node = document.createElement(tag);
  node.className = className;
  parent.append(node);
  return node;
}

function setText(node: HTMLElement, text: string) {
  if (node.textContent !== text) node.textContent = text;
}

const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const mixAngle = (a: number, b: number, t: number) => a + angleTo(a, b) * t;

/** One player's character, along with everything that follows them around. */
function createActor(player: Player, look: number, isMe: boolean, scene: THREE.Scene) {
  const root = new THREE.Group();
  const lean = new THREE.Group();
  const spin = new THREE.Group();
  spin.position.y = 1;
  const person = createPerson(player.color, look);
  person.group.position.y = -1;
  const bike = createBike();
  const stars = createStars();
  stars.position.y = 2.3;
  const bubble = new THREE.Mesh(
    new THREE.SphereGeometry(1.35, 20, 14),
    new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.25, depthWrite: false }),
  );
  bubble.position.y = 1.1;
  const shadow = new THREE.Mesh(
    new THREE.CircleGeometry(0.75, 20).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.3, depthWrite: false }),
  );
  spin.add(person.group);
  lean.add(spin, bike.group);
  // A red arrow over every seeker's head, so you can tell who to run from.
  const arrow = new THREE.Mesh(
    new THREE.ConeGeometry(0.4, 0.8, 4).rotateX(Math.PI),
    new THREE.MeshBasicMaterial({ color: 0xff3b30 }),
  );
  arrow.position.y = 3.7;
  root.add(lean, stars, bubble, arrow);
  if (!isMe) {
    const label = createLabel(player.name, player.color);
    label.position.y = 2.9;
    root.add(label);
  }
  scene.add(root, shadow);

  let last: { x: number; z: number; yaw: number } | null = null;
  let stride = 0;
  let pace = 0;
  let tumble = 0;

  return {
    root,
    shadow,
    show(at: { x: number; y: number; z: number; yaw: number }, view: PlayerView, bonking: boolean, dt: number, time: number) {
      const moved = last ? Math.hypot(at.x - last.x, at.z - last.z) : 0;
      const turned = last ? angleTo(last.yaw, at.yaw) : 0;
      last = { x: at.x, z: at.z, yaw: at.yaw };
      const { mode } = view;
      const riding = mode === 'ride';
      const ease = 1 - Math.exp(-10 * dt);
      stride += moved;
      pace += ((moved / Math.max(dt, 0.001) > 1.5 ? 1 : 0) - pace) * ease;
      tumble = mode === 'fly' ? tumble + dt * 11 : 0;

      root.visible = shadow.visible = true;
      root.position.set(at.x, at.y, at.z);
      root.rotation.y = at.yaw;
      const wanted = riding ? clamp((-turned / Math.max(dt, 0.001)) * 0.2, -0.45, 0.45) : 0;
      lean.rotation.z += (wanted - lean.rotation.z) * ease;
      spin.rotation.x = mode === 'dizzy' ? -0.5 : riding ? 0.2 : -tumble;
      spin.position.y = riding ? 1.2 : mode === 'dizzy' ? 0.7 : 1 + Math.abs(Math.sin(stride * 1.9)) * 0.08 * pace;
      spin.position.z = riding ? -0.28 : 0;
      bike.group.visible = riding;
      if (riding) bike.roll(moved * Math.sign(view.speed || 1));
      stars.visible = mode === 'dizzy';
      stars.rotation.y = time * 5;
      bubble.visible = view.safe;
      arrow.visible = view.seeker;
      arrow.rotation.y = time * 3;
      person.pose({ stride, pace, riding, bonking, flying: mode === 'fly' });

      const floor = floorAt(at.x, at.z, at.y);
      shadow.position.set(at.x, floor + 0.12, at.z);
      shadow.scale.setScalar(Math.max(0.35, (riding ? 1.4 : 1) - (at.y - floor) * 0.06));
    },
    hide() {
      root.visible = shadow.visible = false;
    },
  };
}

export const game: ClientGame<State, Action> = {
  mount({ root, me, players, send, audio }) {
    // First, because it throws if this device can't do 3D.
    // Chromebooks and other modest laptops start with fewer pixels and no edge smoothing,
    // rather than stuttering for a few seconds while easeOff works that out.
    // Not every 4-core device: phones and tablets often report that, and need their sharp screens.
    const modest = /\bCrOS\b/.test(navigator.userAgent) || (navigator.hardwareConcurrency || 8) <= 2;
    const renderer = new THREE.WebGLRenderer({ antialias: !modest, powerPreference: 'high-performance' });
    let sharpness = Math.min(modest ? 1 : 1.75, window.devicePixelRatio || 1);
    renderer.setPixelRatio(sharpness);

    const wrap = el('bc', root);
    renderer.domElement.className = 'bc-canvas';
    wrap.append(renderer.domElement);

    // --- The scene ---

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(SKY);
    scene.fog = new THREE.Fog(SKY, 90, 330);
    const camera = new THREE.PerspectiveCamera(60, 1, 0.3, 700);
    /** Wider on a tall screen, and wider again through your own eyes. */
    let baseFov = 60;
    const world = createWorld();
    scene.add(world.group);

    const statue = createPerson(0xffc933, 0, 0xffc933);
    statue.group.position.y = 1.2;
    statue.group.scale.setScalar(1.7);
    statue.pose({ stride: 0, pace: 0, riding: false, bonking: false, flying: true });
    scene.add(statue.group);

    const actors = new Map(players.map((p, i) => [p.id, createActor(p, i, p.id === me, scene)]));
    const parked = bikeSpots.map(() => {
      const bike = createBike();
      bike.group.rotation.order = 'YXZ';
      bike.group.rotation.z = 0.14;
      scene.add(bike.group);
      return bike.group;
    });
    const cars: THREE.Group[] = [];

    const bitMesh = new THREE.InstancedMesh(
      new THREE.OctahedronGeometry(0.2), new THREE.MeshBasicMaterial({ color: 0xfff0a0 }), BITS,
    );
    bitMesh.frustumCulled = false;
    scene.add(bitMesh);
    const spot = new THREE.Object3D();
    const bits = Array.from({ length: BITS }, () => ({ x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, left: 0 }));
    let nextBit = 0;

    function burst(x: number, y: number, z: number) {
      for (let i = 0; i < 12; i++) {
        const angle = Math.random() * Math.PI * 2;
        const out = 3 + Math.random() * 6;
        bits[nextBit++ % BITS] = {
          x, y: y + 1, z, vx: Math.sin(angle) * out, vy: 3 + Math.random() * 7, vz: Math.cos(angle) * out, left: 0.7,
        };
      }
    }

    // --- Words and buttons on top ---

    const solo = players.length === 1;
    const infoOf = new Map(players.map((p) => [p.id, p]));
    const nameOf = (id: string) => (id === me ? 'You' : infoOf.get(id)?.name ?? '');
    const colorOf = (id: string) => infoOf.get(id)?.color ?? '#fff';

    const top = el('bc-top', wrap);
    const chipList = el('bc-chips', top);
    const chips = new Map(players.map((p) => {
      const chip = el(`bc-chip${p.id === me ? ' is-me' : ''}`, chipList);
      chip.style.setProperty('--player', p.color);
      el('bc-chip-name', chip, 'span').textContent = nameOf(p.id);
      return [p.id, { chip, count: el('bc-chip-role', chip, 'span') }] as const;
    }));
    const side = el('bc-side', top);
    const clockLabel = el('bc-clock', side);
    const freeLabel = el('bc-free', side);
    const map = createMap(el('bc-map', side, 'canvas') as HTMLCanvasElement);
    const banner = el('bc-banner', wrap);
    banner.setAttribute('role', 'status');
    const bottom = el('bc-bottom', wrap);
    const corner = el('bc-corner', bottom);
    const pills = el('bc-pills', corner);
    const help = el('bc-help', corner);
    const buttons = el('bc-buttons', bottom);

    /** An on/off switch that this device remembers. */
    function toggle(key: string, label: (on: boolean) => string, changed: (on: boolean) => void) {
      const node = el('bc-pill', pills, 'button') as HTMLButtonElement;
      let on = false;
      try { on = localStorage.getItem(key) === '1'; } catch { /* Private browsing. */ }
      const set = (value: boolean) => {
        on = value;
        try { localStorage.setItem(key, on ? '1' : '0'); } catch { /* Private browsing. */ }
        node.setAttribute('aria-pressed', String(on));
        setText(node, label(on));
        changed(on);
      };
      set(on);
      // Clicking shouldn't leave the keyboard on the button, or Enter and Space would press it.
      node.addEventListener('mousedown', (e) => e.preventDefault());
      node.addEventListener('click', () => {
        set(!on);
        // Reached with Tab, it would otherwise keep Space and Enter from jumping and bonking.
        node.blur();
      });
      return { flip: () => set(!on) };
    }

    /**
     * Easy controls, for younger players on a laptop: left and right turn you and the
     * camera together, so there's no need for the touchpad, and one key rides or bonks.
     */
    let easy = false;
    toggle(EASY_KEY, (on) => `Easy controls: ${on ? 'on' : 'off'}`, (on) => {
      easy = on;
      wrap.classList.toggle('is-easy', on);
    });

    /** Seeing through your own eyes instead of from behind. Tumbling and dizzy spells stay behind, though. */
    let eyes = false;
    const eyesToggle = toggle(EYES_KEY, (on) => `${on ? '1st' : '3rd'} person (V)`, (on) => { eyes = on; });
    const firstPerson = () => eyes && !!self;
    function onViewKey(e: KeyboardEvent) {
      if (e.code !== 'KeyV' || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
      e.preventDefault();
      eyesToggle.flip();
    }
    window.addEventListener('keydown', onViewKey);

    function button(press: Press, key: string) {
      const node = el('bc-button', buttons, 'button') as HTMLButtonElement;
      const label = el('bc-label', node, 'span');
      el('bc-key', node, 'span').textContent = key;
      // Act on touch, not on release, and leave the keyboard with the game.
      node.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        onPress(press);
      });
      node.addEventListener('mousedown', (e) => e.preventDefault());
      node.addEventListener('click', (e) => { if (e.detail === 0) onPress(press); });
      return { node, label };
    }
    const actButton = button('act', 'Enter');
    actButton.node.classList.add('bc-act');
    const bikeButton = button('bike', 'E');
    bikeButton.node.classList.add('bc-bike');
    const bonkButton = button('bonk', 'F or click');
    bonkButton.node.classList.add('bc-bonk');
    const jumpButton = button('jump', 'Space');
    setText(bonkButton.label, 'Tag!');
    setText(jumpButton.label, 'Jump');

    // --- What we know ---

    const sounds = createSounds(audio());
    let latest: State | null = null;
    /**
     * Recent states, oldest first, each at its time on the server's clock. Arrival times
     * wobble, a lot on a slow laptop, and gliding between those made the cars judder.
     */
    let history: { at: number; state: State }[] = [];
    /** Our clock minus the server's, worked out from the earliest arrivals. */
    let offset = 0;
    /** The server time to draw other players at: a little in the past, so there's a next spot to glide to. */
    const playback = (now: number) => now - offset - DELAY_MS;
    /** The server time to draw cars at, where we see ourselves: the present. */
    const present = (now: number) => now - offset + Math.min(250, lag);
    /** Null while we're tumbling or dizzy, when there's nothing to steer. */
    let self: Self | null = null;
    /** Where we were last drawn, and how far that is from where we should be. */
    let shown = { x: 0, y: 0, z: 0, yaw: 0 };
    let slack = { x: 0, y: 0, z: 0, yaw: 0 };
    let hasShown = false;
    let bonkUntil = 0;

    /** `pitch` tips the camera behind you; `tilt` is looking up (-) or down (+) through your own eyes. */
    const view = { yaw: 0, pitch: 0.34, tilt: 0.05, distance: 9, touchedAt: -9999 };
    const eye = new THREE.Vector3();

    const isSeeker = () => latest?.players.find((p) => p.id === me)?.seeker === true;
    /** Seekers wait out the countdown, but hiders can already run. */
    const mayAct = (state: State | null): state is State =>
      !!state && (state.phase === 'play' || (state.phase === 'ready' && !isSeeker()));

    function onPress(pressed: Press) {
      // Like V, switching view works in every phase.
      if (pressed === 'view') {
        eyesToggle.flip();
        return;
      }
      if (!mayAct(latest) || !self) return;
      const press = pressed === 'act' ? actionFor(latest) : pressed;
      if (press === 'jump' && self.jump()) sounds.play('jump');
      if (press === 'bonk' && performance.now() > bonkUntil + 300) bonkUntil = performance.now() + 300;
      send({ press });
    }
    const controls = createControls(wrap, el('bc-stick', wrap), onPress, (dx, dy) => {
      view.yaw -= dx * 0.006;
      view.pitch = clamp(view.pitch + dy * 0.004, 0.06, 1.2);
      view.tilt = clamp(view.tilt + dy * 0.004, -0.9, 0.9);
      view.touchedAt = performance.now();
    }, () => !easy);

    /** A controller's right stick looks around, like dragging: up looks up. */
    function lookWithPad(dt: number, now: number) {
      const [x, y] = controls.look;
      if (x === 0 && y === 0) return;
      const [yaw, pitch] = lookTurn(controls.look, dt);
      view.yaw += yaw;
      view.pitch = clamp(view.pitch + pitch, 0.06, 1.2);
      view.tilt = clamp(view.tilt + pitch, -0.9, 0.9);
      view.touchedAt = now;
    }

    /** Which way the controls point, in the shape the physics wants. */
    function wantedMove(): [number, number] {
      const [x, y] = controls.stick;
      if (!mayAct(latest)) return [0, 0];
      if (self?.mode === 'ride') {
        // Full gas and full steering together, not a bit of each.
        const boost = Math.hypot(x, y) / Math.max(Math.abs(x), Math.abs(y), 0.001);
        return [clamp(x * boost, -1, 1), clamp(y * boost, -1, 1)];
      }
      const sin = Math.sin(view.yaw);
      const cos = Math.cos(view.yaw);
      // With easy controls, left and right turn the camera instead (see turnEasy), so
      // up always walks straight ahead.
      if (easy) return [y * sin, y * cos];
      return [y * sin - x * cos, y * cos + x * sin];
    }

    /** With easy controls, left and right turn you while you walk, and the camera turns with you. */
    function turnEasy(dt: number) {
      if (!easy || self?.mode !== 'walk') return;
      const [x, y] = controls.stick;
      // Turning on the spot is faster than turning on the move, to line up quickly.
      view.yaw -= x * (y === 0 ? EASY_TURN * 1.3 : EASY_TURN) * dt;
    }

    /** What the easy-controls button does right now. */
    function actionFor(state: State): 'bike' | 'bonk' {
      const { nearBike, canBonk, closeBy } = whatsAround(state);
      // Hopping on wins: a friend wandering close by mustn't stop you getting on.
      if (nearBike) return 'bike';
      // Riding, only hop off when nobody is anywhere near. We see ourselves a moment ahead of
      // the server, so near enough to bonk on screen and on the server can disagree, and
      // landing in the street by mistake is much worse than a swing that misses.
      if (self?.mode === 'ride') return canBonk || closeBy ? 'bonk' : 'bike';
      return isSeeker() ? 'bonk' : 'bike';
    }

    /** Matches the server's Match.canBonk, so the button only says Bonk! when a swing would land. */
    function whatsAround(state: State) {
      const nearBike = self?.mode === 'walk' && state.bikes.some((b) =>
        Math.hypot(b[0] - shown.x, b[2] - shown.z) < MOUNT_REACH && Math.abs(b[1] - shown.y) < 2);
      const reach = BONK_REACH + (self?.mode === 'ride' ? 0.8 : 0);
      const seeker = isSeeker();
      let canBonk = false;
      /** Anyone bonkable within a generous distance, whichever way we face. */
      let closeBy = false;
      for (const p of self ? state.players : []) {
        if (!seeker || p.id === me || p.seeker || p.safe || (p.mode !== 'walk' && p.mode !== 'ride') || Math.abs(p.y - shown.y) > 2) continue;
        const dx = p.x - shown.x;
        const dz = p.z - shown.z;
        const far = Math.hypot(dx, dz);
        if (far < reach + 3) closeBy = true;
        if (far < reach && (far < 1 || dx * Math.sin(shown.yaw) + dz * Math.cos(shown.yaw) > 0)) canBonk = true;
      }
      return { nearBike, canBonk, closeBy };
    }

    // --- Telling the server, and timing its answers ---

    let sent: [number, number] = [0, 0];
    let sentRide = false;
    let sentAt = 0;
    let n = 0;
    const sentTimes = new Map<number, number>();
    /** How old the server's answers are, in milliseconds. */
    let lag = 80;

    function sendMove(move: [number, number], now: number) {
      if (!self) return;
      const ride = self.mode === 'ride';
      const changed = ride !== sentRide || Math.hypot(move[0] - sent[0], move[1] - sent[1]) > 0.04;
      const moving = move[0] !== 0 || move[1] !== 0;
      if (now - sentAt < (changed ? SEND_EVERY_MS : moving ? REPEAT_MS : Infinity)) return;
      sent = move;
      sentRide = ride;
      sentAt = now;
      sentTimes.set(++n, now);
      send({ move, ride, n });
    }

    function timeAnswer(seen: number, now: number) {
      const at = sentTimes.get(seen);
      if (at === undefined) return;
      lag += (Math.min(600, now - at) - lag) * 0.15;
      for (const key of sentTimes.keys()) if (key <= seen) sentTimes.delete(key);
    }

    // --- Working out where things are right now ---

    /** The two states either side of `when`. Past the newest, carry on in a straight line for up to `reach` ms. */
    function around(when: number, reach = TICK_MS) {
      let i = history.findIndex((h) => h.at >= when);
      if (i === -1) i = history.length - 1;
      const b = history[i]!;
      const a = history[i - 1] ?? b;
      const gap = b.at - a.at;
      return { a: a.state, b: b.state, t: gap > 0 ? clamp((when - a.at) / gap, 0, 1 + reach / gap) : 1, gap };
    }

    function friendAt(id: string, moment: ReturnType<typeof around>, now: PlayerView) {
      const b = moment.b.players.find((p) => p.id === id) ?? now;
      const a = moment.a.players.find((p) => p.id === id) ?? b;
      // A state that comes a little late shouldn't freeze them, so keep them going in a
      // straight line, but only when that's how they were moving. Hopping on or off, or
      // getting launched, is a sudden jump that a straight line would overshoot.
      const smooth = a.mode === b.mode && Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z) < 2;
      const t = smooth ? moment.t : Math.min(1, moment.t);
      return {
        x: mix(a.x, b.x, t), y: Math.max(0, mix(a.y, b.y, t)), z: mix(a.z, b.z, t), yaw: mixAngle(a.yaw, b.yaw, t),
      };
    }

    let honkAt = 0;
    function drawCars(now: number) {
      // We see ourselves in the present, so cars have to be there too, or they'd hit us early.
      const moment = around(present(now), 300);
      const { t } = moment;
      moment.b.cars.forEach((b, i) => {
        const a = moment.a.cars[i] ?? b;
        const car = cars[i] ??= createCar(i);
        if (!car.parent) scene.add(car);
        car.position.set(mix(a[0], b[0], t), 0, mix(a[1], b[1], t));
        // Turning carries on a little past the newest state, but not far, or cars finishing a
        // turn would swing past straight and snap back.
        car.rotation.y = mixAngle(a[2], b[2], Math.min(t, 1.5));
        const speed = Math.hypot(b[0] - a[0], b[1] - a[1]) / Math.max(1, moment.gap);
        const dx = shown.x - car.position.x;
        const dz = shown.z - car.position.z;
        const forward = dx * Math.sin(car.rotation.y) + dz * Math.cos(car.rotation.y);
        const across = dx * Math.cos(car.rotation.y) - dz * Math.sin(car.rotation.y);
        const inTheWay = self && speed > 0.004 && forward > 3 && forward < 17 && Math.abs(across) < 2.2;
        if (inTheWay && now > honkAt && latest?.phase === 'play') {
          honkAt = now + 3000;
          sounds.play('honk');
        }
      });
    }

    function drawBits(dt: number) {
      bits.forEach((b, i) => {
        b.left -= dt;
        b.vy -= 22 * dt;
        b.x += b.vx * dt;
        b.y += b.vy * dt;
        b.z += b.vz * dt;
        spot.position.set(b.x, b.y, b.z);
        spot.rotation.set(b.left * 9, b.left * 7, 0);
        spot.scale.setScalar(Math.max(0, b.left) * 1.4);
        spot.updateMatrix();
        bitMesh.setMatrixAt(i, spot.matrix);
      });
      bitMesh.instanceMatrix.needsUpdate = true;
    }

    function moveCamera(mine: PlayerView, move: [number, number], dt: number, now: number) {
      const riding = self?.mode === 'ride';
      const ownEyes = firstPerson();
      // Through your own eyes on a motorcycle, you look where it's going.
      if (ownEyes && riding) view.yaw = shown.yaw;
      else if (now - view.touchedAt > 1200 && self) {
        const off = angleTo(view.yaw, self.body.yaw);
        if (riding && Math.abs(self.body.speed) > 1) view.yaw += off * (1 - Math.exp(-3.5 * dt));
        // Swing round gently when walking sideways, but not when walking toward the camera.
        // Easy controls and first person turn the camera themselves.
        if (!riding && !easy && !ownEyes && (move[0] || move[1])) view.yaw += Math.sin(off) * 1.5 * dt;
      }
      const fov = baseFov + (ownEyes ? 12 : 0);
      // Close up to walls in first person, the near edge of the view must stay inside your body.
      const near = ownEyes ? 0.1 : 0.3;
      if (camera.fov !== fov || camera.near !== near) {
        camera.fov = fov;
        camera.near = near;
        camera.updateProjectionMatrix();
      }
      if (ownEyes) {
        // Dragging down looks down, the same way it tips the camera up when it is behind you.
        const { tilt } = view;
        const sin = Math.sin(view.yaw);
        const cos = Math.cos(view.yaw);
        eye.set(shown.x + sin * 0.1, shown.y + (riding ? 1.95 : 1.75), shown.z + cos * 0.1);
        camera.position.copy(eye);
        camera.lookAt(eye.x + sin * Math.cos(tilt), eye.y - Math.sin(tilt), eye.z + cos * Math.cos(tilt));
        world.clearView(eye, shown, dt);
        statue.group.visible = true;
        return;
      }
      const wanted = riding ? 9 + Math.abs(self!.body.speed) * 0.12 : mine.mode === 'fly' ? 12 : 8;
      view.distance += (wanted - view.distance) * (1 - Math.exp(-4 * dt));
      const headY = shown.y + 1.9;
      const out = Math.cos(view.pitch) * view.distance;
      const x = shown.x - Math.sin(view.yaw) * out;
      const z = shown.z - Math.cos(view.yaw) * out;
      const y = headY + Math.sin(view.pitch) * view.distance;
      // Come closer instead of going through a building.
      const t = Math.max(0.12, hitDistance(shown.x, shown.z, x, z, mix(headY, y, 0.5), 0.35) - 0.03);
      eye.set(mix(shown.x, x, t), mix(headY, y, t), mix(shown.z, z, t));
      camera.position.copy(eye);
      camera.lookAt(shown.x, headY, shown.z);
      world.clearView(eye, shown, dt);
      // The statue is right behind everyone at the start.
      statue.group.visible = Math.hypot(eye.x, eye.z) > 6;
    }

    // --- Every frame ---

    let lastFrame = performance.now();
    let slowness = 0;
    /** Draws fewer pixels if this device can't keep up. */
    function easeOff(dt: number) {
      slowness = clamp(slowness + (dt > 1 / 38 ? dt : -dt), 0, 3);
      if (slowness < 3 || sharpness <= 0.6) return;
      slowness = 0;
      sharpness = Math.max(0.6, sharpness * 0.75);
      renderer.setPixelRatio(sharpness);
    }

    let frame = requestAnimationFrame(function draw(now) {
      frame = requestAnimationFrame(draw);
      const elapsed = Math.max(0, now - lastFrame) / 1000;
      const dt = Math.min(0.05, elapsed);
      lastFrame = now;
      controls.poll(isSeeker());
      const mine = latest?.players.find((p) => p.id === me);
      if (!latest || !mine) return;
      if (elapsed < 0.5) easeOff(elapsed);

      const moment = around(playback(now));
      while (history.length > 3 && history[1]!.at < playback(now)) history.shift();

      turnEasy(dt);
      lookWithPad(dt, now);
      const move = wantedMove();
      sendMove(move, now);
      // Catch up in small steps, so a slow device still hits the same walls.
      if (self) for (let left = Math.min(0.25, elapsed); left > 1e-4; left -= 0.05) self.step(move, Math.min(0.05, left), now);
      const target = self ? self.body : friendAt(me, moment, mine);
      const fade = Math.exp(-9 * dt);
      slack = { x: slack.x * fade, y: slack.y * fade, z: slack.z * fade, yaw: slack.yaw * fade };
      shown = {
        x: target.x + slack.x, y: Math.max(0, target.y + slack.y), z: target.z + slack.z, yaw: target.yaw + slack.yaw,
      };
      if (!hasShown) view.yaw = shown.yaw;
      hasShown = true;

      const time = now / 1000;
      const dots = [];
      for (const [id, actor] of actors) {
        const p = latest.players.find((player) => player.id === id);
        if (!p) {
          actor.hide();
          continue;
        }
        const isMe = id === me;
        const at = isMe ? shown : friendAt(id, moment, p);
        actor.show(at, p, isMe ? now < bonkUntil : p.bonking, dt, time);
        // Your own head would fill the screen.
        if (isMe && firstPerson()) actor.hide();
        // Seekers have to look for hiders with their own eyes, not the map.
        if (!isMe && (p.seeker || !isSeeker())) dots.push({ x: at.x, z: at.z, color: colorOf(id) });
      }
      parked.forEach((bike, i) => {
        const place = latest!.bikes[i];
        bike.visible = !!place;
        if (!place) return;
        bike.position.set(place[0], place[1], place[2]);
        bike.rotation.y = place[3];
      });
      drawCars(now);
      drawBits(dt);
      moveCamera(mine, move, dt, now);
      map.draw(latest.bikes.map(([x, , z]) => ({ x, z })), dots, { ...shown, color: colorOf(me) });
      sounds.engine(self?.mode === 'ride' && latest.phase === 'play' ? Math.abs(self.body.speed) / 25 : null);
      updateButtons(latest);
      renderer.render(scene, camera);
    });

    const resizer = new ResizeObserver(() => {
      const { clientWidth: width, clientHeight: height } = wrap;
      if (!width || !height) return;
      renderer.setSize(width, height, false);
      camera.aspect = width / height;
      baseFov = width < height ? 74 : 60;
      camera.fov = baseFov + (firstPerson() ? 12 : 0);
      camera.updateProjectionMatrix();
    });
    resizer.observe(wrap);

    // --- Words ---

    const touch = window.matchMedia('(pointer: coarse)').matches;
    let rodeFor = 0;

    function updateButtons(state: State) {
      const { nearBike: near, canBonk } = whatsAround(state);
      const riding = self?.mode === 'ride';
      const playing = mayAct(state) && !!self;
      const seeker = isSeeker();
      setText(bikeButton.label, riding ? 'Hop off' : 'Ride');
      bikeButton.node.disabled = !playing || !(near || riding);
      bikeButton.node.classList.toggle('is-ready', playing && near);
      bonkButton.node.disabled = !playing || !seeker || state.phase !== 'play';
      jumpButton.node.disabled = !playing;
      actButton.node.disabled = !playing || (!seeker && !near && !riding);
      bonkButton.node.hidden = !seeker;
      bonkButton.node.classList.toggle('is-ready', playing && canBonk);
      const act = actionFor(state);
      setText(actButton.label, act === 'bonk' ? 'Tag!' : riding ? 'Hop off' : 'Ride');
      actButton.node.classList.toggle('is-ready', playing && (canBonk || (act === 'bike' && !riding)));

      const text = helpText(state, near);
      setText(help, text);
      help.hidden = text === '';
    }

    function helpText(state: State, nearBike: boolean): string {
      const seeker = isSeeker();
      // Once a controller is used, until a key is pressed, its buttons are the ones named.
      const pad = controls.pad;
      if (state.phase === 'ready') {
        if (seeker) return 'You seek! Look around while the hiders run. You can’t see them yet.';
        if (pad) return 'Hide! Left stick moves, right stick looks, ✕ jumps, □ rides.';
        if (easy) {
          return touch
            ? 'Hide! Push up to run, and left or right to turn.'
            : 'Hide! Up arrow runs, left and right turn. Space jumps, and Enter rides!';
        }
        return touch
          ? 'Hide! Left thumb moves. Right thumb looks around.'
          : 'Hide! Move with the arrow keys or WASD. Drag the mouse to look around.';
      }
      if (state.phase !== 'play' || !self) return '';
      if (self.mode === 'ride') {
        if (rodeFor > 8) return '';
        if (pad) return 'Left stick: up is go, down is brake, left and right steer. □ hops off.';
        return touch ? 'Push up to go, and left or right to steer.' : 'Up is go, down is brake, left and right steer.';
      }
      if (nearBike && pad) return 'Press □ to hop on!';
      if (nearBike) return touch ? 'Tap Ride to hop on!' : `Press ${easy ? 'Enter' : 'E'} to hop on!`;
      if (state.clock > 135) {
        if (seeker && pad) return 'Catch the hiders! Press R2 when you’re close. Left stick moves, right stick looks, ✕ jumps, □ rides.';
        if (seeker) {
          return touch ? 'Catch the hiders! Tap Tag! when you’re close.' : `Catch the hiders! Press ${easy ? 'Enter' : 'F'} when you’re close.`;
        }
        return 'Stay out of sight, and run when a seeker comes! Motorcycles are the red squares on the map.';
      }
      return '';
    }

    function bannerText(state: State): string {
      const seeker = isSeeker();
      if (state.phase === 'ready') {
        const n = Math.ceil(state.clock);
        return seeker ? `Seeker! Counting… ${n}` : `Hide! ${n}`;
      }
      if (state.phase === 'play') return '';
      if (solo) return 'Time’s up!';
      const hidersWon = state.free > 0;
      if (state.winners.includes(me)) return hidersWon ? 'You hid! You win!' : 'You found everyone! You win!';
      return hidersWon ? 'The hiders win!' : 'The seekers win!';
    }

    return {
      update(state) {
        const now = performance.now();
        const before = latest;
        latest = state;
        // A state can only arrive late, never early, so trust the earliest ones and
        // drift slowly toward later ones in case the two clocks run at different speeds.
        const { at } = state;
        const seen = now - at;
        const newest = history[history.length - 1];
        if (newest?.at === at) {
          newest.state = state;
        } else {
          if (!newest || at < newest.at || Math.abs(seen - offset) > 1000) {
            history = [];
            offset = seen;
          } else {
            offset += (seen - offset) * (seen < offset ? 0.3 : 0.01);
          }
          history.push({ at, state });
          // Frames do the trimming, and a hidden tab draws none, so cap it here too.
          if (history.length > 60) history.splice(0, history.length - 60);
        }
        if (before) {
          for (const cue of cuesFor(before, state, me)) sounds.play(cue);
          for (const p of state.players) {
            const old = before.players.find((q) => q.id === p.id);
            if (p.mode === 'fly' && old && old.mode !== 'fly') burst(p.x, p.y, p.z);
          }
        }

        const mine = state.players.find((p) => p.id === me);
        if (mine) {
          timeAnswer(mine.seen, now);
          const mode = mine.mode === 'walk' || mine.mode === 'ride' ? mine.mode : null;
          if (mode !== (self?.mode ?? null)) {
            self = mode && new Self(mine, mode);
            rodeFor = 0;
            // Glide from where we were drawn to wherever we really are.
            const target = self ? self.body : friendAt(me, around(playback(now)), mine);
            const jump = Math.hypot(shown.x - target.x, shown.z - target.z);
            slack = hasShown && jump < 15
              ? { x: shown.x - target.x, y: shown.y - target.y, z: shown.z - target.z, yaw: angleTo(target.yaw, shown.yaw) }
              : { x: 0, y: 0, z: 0, yaw: 0 };
          } else if (self) {
            const { x, y, z, yaw } = self.body;
            self.correct(mine, now - lag);
            slack.x += x - self.body.x;
            slack.y += y - self.body.y;
            slack.z += z - self.body.z;
            slack.yaw += yaw - self.body.yaw;
            if (mode === 'ride' && Math.abs(mine.speed) > 3) rodeFor += TICK_MS / 1000;
          }
        }

        for (const [id, { chip, count }] of chips) {
          const p = state.players.find((player) => player.id === id);
          // The seeker isn't told about the hiders during the countdown, so don't show them as gone.
          const unknown = !p && state.phase === 'ready';
          chip.classList.toggle('is-gone', !p && !unknown);
          chip.classList.toggle('is-seeker', !!p?.seeker);
          setText(count, unknown ? '🙈' : !p ? '–' : p.seeker ? '🔍' : '🙂');
        }
        const seconds = Math.ceil(state.clock);
        const counting = state.phase === 'ready' ? seconds <= 3 : state.phase === 'play' && seconds <= 5;
        if (before && counting && seconds >= 1 && (before.phase !== state.phase || Math.ceil(before.clock) !== seconds)) {
          sounds.play('tick');
        }
        clockLabel.hidden = state.phase !== 'play';
        setText(freeLabel, state.phase === 'ready' || solo ? '' : `${state.free} hiding`);
        freeLabel.hidden = state.phase === 'done' || solo;
        clockLabel.classList.toggle('is-low', seconds <= 10);
        setText(clockLabel, `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`);
        const text = bannerText(state);
        setText(banner, text);
        banner.hidden = text === '';
      },
      destroy() {
        cancelAnimationFrame(frame);
        resizer.disconnect();
        controls.destroy();
        window.removeEventListener('keydown', onViewKey);
        sounds.destroy();
        disposeAll(scene);
        renderer.dispose();
        renderer.forceContextLoss();
        wrap.remove();
      },
    };
  },
};
