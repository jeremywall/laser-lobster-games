import * as THREE from 'three';
import type { ClientGame, Player } from '@lobster/game-sdk';
import { bikeSpots, coinSpots, hitDistance } from './city.ts';
import { createControls } from './controls.ts';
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
const MAX_DROPPED = 80;
const BITS = 60;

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
  root.add(lean, stars, bubble);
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
    const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    let sharpness = Math.min(1.75, window.devicePixelRatio || 1);
    renderer.setPixelRatio(sharpness);

    const wrap = el('bc', root);
    renderer.domElement.className = 'bc-canvas';
    wrap.append(renderer.domElement);

    // --- The scene ---

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(SKY);
    scene.fog = new THREE.Fog(SKY, 90, 330);
    const camera = new THREE.PerspectiveCamera(60, 1, 0.3, 700);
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

    const gold = new THREE.MeshLambertMaterial({ color: 0xffcf33, emissive: 0x8a5a00 });
    const coinShape = new THREE.CylinderGeometry(0.62, 0.62, 0.16, 18).rotateX(Math.PI / 2);
    const coins = new THREE.InstancedMesh(coinShape, gold, coinSpots.length + MAX_DROPPED);
    coins.frustumCulled = false;
    const bitMesh = new THREE.InstancedMesh(
      new THREE.OctahedronGeometry(0.2), new THREE.MeshBasicMaterial({ color: 0xfff0a0 }), BITS,
    );
    bitMesh.frustumCulled = false;
    scene.add(coins, bitMesh);
    const bits = Array.from({ length: BITS }, () => ({ x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, left: 0 }));
    let nextBit = 0;
    const spot = new THREE.Object3D();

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
      return [p.id, { chip, count: el('bc-chip-coins', chip, 'span') }] as const;
    }));
    const side = el('bc-side', top);
    const clockLabel = el('bc-clock', side);
    const map = createMap(el('bc-map', side, 'canvas') as HTMLCanvasElement);
    const banner = el('bc-banner', wrap);
    banner.setAttribute('role', 'status');
    const bottom = el('bc-bottom', wrap);
    const help = el('bc-help', bottom);
    const buttons = el('bc-buttons', bottom);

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
    const bikeButton = button('bike', 'E');
    const bonkButton = button('bonk', 'F or click');
    const jumpButton = button('jump', 'Space');
    setText(bonkButton.label, 'Bonk!');
    setText(jumpButton.label, 'Jump');

    // --- What we know ---

    const sounds = createSounds(audio());
    let latest: State | null = null;
    /** Recent states and when they arrived, oldest first. */
    let history: { at: number; state: State }[] = [];
    /** Null while we're tumbling or dizzy, when there's nothing to steer. */
    let self: Self | null = null;
    /** Where we were last drawn, and how far that is from where we should be. */
    let shown = { x: 0, y: 0, z: 0, yaw: 0 };
    let slack = { x: 0, y: 0, z: 0, yaw: 0 };
    let hasShown = false;
    let bonkUntil = 0;

    const view = { yaw: 0, pitch: 0.34, distance: 9, touchedAt: -9999 };
    const eye = new THREE.Vector3();

    function onPress(press: Press) {
      if (latest?.phase !== 'play' || !self) return;
      if (press === 'jump' && self.jump()) sounds.play('jump');
      if (press === 'bonk' && performance.now() > bonkUntil + 300) bonkUntil = performance.now() + 300;
      send({ press });
    }
    const controls = createControls(wrap, el('bc-stick', wrap), onPress, (dx, dy) => {
      view.yaw -= dx * 0.006;
      view.pitch = clamp(view.pitch + dy * 0.004, 0.06, 1.2);
      view.touchedAt = performance.now();
    });

    /** Which way the controls point, in the shape the physics wants. */
    function wantedMove(): [number, number] {
      const [x, y] = controls.stick;
      if (latest?.phase !== 'play') return [0, 0];
      if (self?.mode === 'ride') {
        // Full gas and full steering together, not a bit of each.
        const boost = Math.hypot(x, y) / Math.max(Math.abs(x), Math.abs(y), 0.001);
        return [clamp(x * boost, -1, 1), clamp(y * boost, -1, 1)];
      }
      const sin = Math.sin(view.yaw);
      const cos = Math.cos(view.yaw);
      return [y * sin - x * cos, y * cos + x * sin];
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

    function around(when: number) {
      let i = history.findIndex((h) => h.at >= when);
      if (i === -1) i = history.length - 1;
      const b = history[i]!;
      const a = history[i - 1] ?? b;
      const gap = b.at - a.at;
      return { a: a.state, b: b.state, t: gap > 0 ? clamp((when - a.at) / gap, 0, 1) : 1, gap };
    }

    function friendAt(id: string, moment: ReturnType<typeof around>, now: PlayerView) {
      const b = moment.b.players.find((p) => p.id === id) ?? now;
      const a = moment.a.players.find((p) => p.id === id) ?? b;
      const { t } = moment;
      return { x: mix(a.x, b.x, t), y: mix(a.y, b.y, t), z: mix(a.z, b.z, t), yaw: mixAngle(a.yaw, b.yaw, t) };
    }

    let honkAt = 0;
    function drawCars(moment: ReturnType<typeof around>, now: number) {
      // We see ourselves in the present, so cars have to be there too, or they'd hit us early.
      const ahead = moment.gap > 0 ? Math.min(300, DELAY_MS + lag) / moment.gap : 0;
      moment.b.cars.forEach((b, i) => {
        const a = moment.a.cars[i] ?? b;
        const car = cars[i] ??= createCar(i);
        if (!car.parent) scene.add(car);
        const t = moment.t + ahead;
        car.position.set(mix(a[0], b[0], t), 0, mix(a[1], b[1], t));
        car.rotation.y = mixAngle(a[2], b[2], moment.t);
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

    function drawCoins(state: State, time: number) {
      const taken = new Set(state.taken);
      let count = 0;
      const put = (x: number, y: number, z: number) => {
        spot.position.set(x, y + 1.05 + Math.sin(time * 3 + x) * 0.12, z);
        spot.rotation.set(0, time * 3 + z, 0);
        spot.scale.setScalar(1);
        spot.updateMatrix();
        coins.setMatrixAt(count++, spot.matrix);
      };
      coinSpots.forEach((c, i) => { if (!taken.has(i)) put(c.x, 0, c.z); });
      state.dropped.slice(0, MAX_DROPPED).forEach(([, x, y, z]) => put(x, y, z));
      coins.count = count;
      coins.instanceMatrix.needsUpdate = true;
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
      if (now - view.touchedAt > 1200 && self) {
        const off = angleTo(view.yaw, self.body.yaw);
        if (riding && Math.abs(self.body.speed) > 1) view.yaw += off * (1 - Math.exp(-3.5 * dt));
        // Swing round gently when walking sideways, but not when walking toward the camera.
        if (!riding && (move[0] || move[1])) view.yaw += Math.sin(off) * 1.5 * dt;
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
      const mine = latest?.players.find((p) => p.id === me);
      if (!latest || !mine) return;
      if (elapsed < 0.5) easeOff(elapsed);

      const moment = around(now - DELAY_MS);
      while (history.length > 3 && history[1]!.at < now - DELAY_MS) history.shift();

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
        if (!isMe) dots.push({ x: at.x, z: at.z, color: colorOf(id) });
      }
      parked.forEach((bike, i) => {
        const place = latest!.bikes[i];
        bike.visible = !!place;
        if (!place) return;
        bike.position.set(place[0], place[1], place[2]);
        bike.rotation.y = place[3];
      });
      drawCars(moment, now);
      drawCoins(latest, time);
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
      camera.fov = width < height ? 74 : 60;
      camera.updateProjectionMatrix();
    });
    resizer.observe(wrap);

    // --- Words ---

    const touch = window.matchMedia('(pointer: coarse)').matches;
    let rodeFor = 0;

    function updateButtons(state: State) {
      const near = self?.mode === 'walk' && state.bikes.some((b) =>
        Math.hypot(b[0] - shown.x, b[2] - shown.z) < MOUNT_REACH && Math.abs(b[1] - shown.y) < 2);
      const canBonk = !!self && state.players.some((p) =>
        p.id !== me && !p.safe && (p.mode === 'walk' || p.mode === 'ride')
        && Math.hypot(p.x - shown.x, p.z - shown.z) < BONK_REACH + 0.5);
      const riding = self?.mode === 'ride';
      const playing = state.phase === 'play' && !!self;
      setText(bikeButton.label, riding ? 'Hop off' : 'Ride');
      bikeButton.node.disabled = !playing || !(near || riding);
      bikeButton.node.classList.toggle('is-ready', playing && near);
      bonkButton.node.disabled = jumpButton.node.disabled = !playing;
      bonkButton.node.classList.toggle('is-ready', playing && canBonk);

      const text = helpText(state, near);
      setText(help, text);
      help.hidden = text === '';
    }

    function helpText(state: State, nearBike: boolean): string {
      if (state.phase === 'ready') {
        return touch
          ? 'Left thumb moves. Right thumb looks around.'
          : 'Move with the arrow keys or WASD. Drag the mouse to look around.';
      }
      if (state.phase !== 'play' || !self) return '';
      if (self.mode === 'ride') {
        if (rodeFor > 8) return '';
        return touch ? 'Push up to go, and left or right to steer.' : 'Up is go, down is brake, left and right steer.';
      }
      if (nearBike) return touch ? 'Tap Ride to hop on!' : 'Press E to hop on!';
      return state.clock > 165 ? 'Grab coins! Motorcycles are the red squares on the map.' : '';
    }

    function bannerText(state: State): string {
      if (state.phase === 'ready') return `Get ready… ${Math.ceil(state.clock)}`;
      if (state.phase === 'play') return '';
      const best = Math.max(0, ...state.players.map((p) => p.coins));
      if (solo) return `You got ${best} coin${best === 1 ? '' : 's'}!`;
      const won = state.players.filter((p) => best > 0 && p.coins === best);
      if (won.length === 0) return 'Nobody won!';
      if (won.length > 1) return `Tie! ${won.map((p) => nameOf(p.id)).join(' & ')}`;
      return won[0]!.id === me ? 'You win!' : `${nameOf(won[0]!.id)} wins!`;
    }

    return {
      update(state) {
        const now = performance.now();
        const before = latest;
        latest = state;
        history.push({ at: now, state });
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
            const target = self ? self.body : friendAt(me, around(now - DELAY_MS), mine);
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

        const best = Math.max(0, ...state.players.map((p) => p.coins));
        for (const [id, { chip, count }] of chips) {
          const p = state.players.find((player) => player.id === id);
          chip.classList.toggle('is-gone', !p);
          chip.classList.toggle('is-best', !solo && best > 0 && p?.coins === best);
          setText(count, String(p?.coins ?? '–'));
        }
        const seconds = Math.ceil(state.clock);
        const counting = state.phase === 'ready' ? seconds <= 3 : state.phase === 'play' && seconds <= 5;
        if (before && counting && seconds >= 1 && (before.phase !== state.phase || Math.ceil(before.clock) !== seconds)) {
          sounds.play('tick');
        }
        clockLabel.hidden = state.phase !== 'play';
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
        sounds.destroy();
        disposeAll(scene);
        renderer.dispose();
        renderer.forceContextLoss();
        wrap.remove();
      },
    };
  },
};
