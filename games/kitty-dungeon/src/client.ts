import * as THREE from 'three';
import type { ClientGame } from '@lobster/game-sdk';
import { createControls } from './controls.ts';
import { cuesFor } from './cues.ts';
import { drawPounce } from './kitten.ts';
import { angleTo, BLOCK, blocked, buildMaze, isWall, walk } from './maze.ts';
import type { Body, Maze } from './maze.ts';
import {
  createExplorer, createKitten, createMaze, createPawPrints, DARK, disposeAll, glowTexture,
} from './scene.ts';
import type { Explorer } from './scene.ts';
import { GLOW_LASTS, MAZE_SIZE, TICK_MS, TURN_SPEED } from './shared.ts';
import type { Action, KittenLook, PlayerView, State } from './shared.ts';
import { createSounds } from './sounds.ts';
import './style.css';

/** Friends are drawn slightly in the past, so there's always a next spot to glide to. */
const DELAY_MS = TICK_MS * 2;
/** The server ignores players who send too much, so space messages out. */
const SEND_EVERY_MS = 50;
const REPEAT_MS = 500;
/** Eye height, in units. Walls are 3 tall. */
const EYE = 1.3;
/** How thick the dark is: normally, and with your lantern blazing. */
const FOG = 0.17;
const GLOW_FOG = 0.075;
/** The jump scare, in ms: a roar, then a happy kitten, then it's gone. */
const ROAR_MS = 900;
const SCARE_MS = 1550;
/** A footstep, and a paw print, every this many units. */
const STRIDE = 1.05;
const PAW_PRINTS = 700;
/** Further out than this from the server's answer, and something happened that we couldn't know about. */
const BIG_MISS = 2;

function el(className: string, parent: HTMLElement, tag = 'div'): HTMLElement {
  const node = document.createElement(tag);
  node.className = className;
  parent.append(node);
  return node;
}

function setText(node: HTMLElement, text: string) {
  if (node.textContent !== text) node.textContent = text;
}

const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n));

export const game: ClientGame<State, Action> = {
  mount({ root, me, players, send, audio }) {
    // First, because it throws if this device can't do 3D.
    // Chromebooks and 2-core laptops start with fewer pixels and no edge smoothing.
    const modest = /\bCrOS\b/.test(navigator.userAgent) || (navigator.hardwareConcurrency || 8) <= 2;
    const renderer = new THREE.WebGLRenderer({ antialias: !modest, powerPreference: 'high-performance' });
    let sharpness = Math.min(modest ? 1 : 1.75, window.devicePixelRatio || 1);
    renderer.setPixelRatio(sharpness);

    const wrap = el('kd', root);
    renderer.domElement.className = 'kd-canvas';
    wrap.append(renderer.domElement);

    // --- The scene ---

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(DARK);
    const fog = new THREE.FogExp2(DARK, FOG);
    scene.fog = fog;
    scene.add(new THREE.AmbientLight(0x7a68a0, 0.32));
    const camera = new THREE.PerspectiveCamera(72, 1, 0.05, 80);
    scene.add(camera);
    const glow = glowTexture();

    // Your own lantern, held out in front of you, and its light.
    const myLantern = new THREE.Group();
    myLantern.position.set(0.32, -0.32, -0.62);
    const myFlame = new THREE.Mesh(new THREE.SphereGeometry(0.045, 10, 8), new THREE.MeshBasicMaterial({ color: 0xffe0a0, fog: false }));
    const myFrame = new THREE.Mesh(
      new THREE.CylinderGeometry(0.07, 0.085, 0.16, 6, 1, true),
      new THREE.MeshBasicMaterial({ color: 0x3a2a1a, wireframe: true, fog: false }),
    );
    const myHalo = new THREE.Sprite(new THREE.SpriteMaterial({
      map: glow, color: 0xffb347, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, opacity: 0.6,
    }));
    myHalo.scale.setScalar(0.35);
    const lanternLight = new THREE.PointLight(0xffc27a, 4.5, 0, 1.3);
    myLantern.add(myFlame, myFrame, myHalo, lanternLight);
    camera.add(myLantern);

    const others = players.filter((p) => p.id !== me);
    const actors = new Map<string, Explorer & { walked: number; last: { x: number; z: number } | null }>();
    players.forEach((p, i) => {
      if (p.id === me) return;
      const explorer = createExplorer(p.color, i, p.name, glow);
      scene.add(explorer.group);
      actors.set(p.id, { ...explorer, walked: 0, last: null });
    });
    // One light per friend's lantern, made up front so the shaders only compile once.
    const friendLights = others.slice(0, 7).map(() => {
      const light = new THREE.PointLight(0xffb05a, 0, 0, 1.6);
      scene.add(light);
      return light;
    });
    const prints = createPawPrints(PAW_PRINTS);
    scene.add(prints.mesh);
    const kittens = new Map<number, THREE.Sprite>();

    // --- Words and buttons on top ---

    const infoOf = new Map(players.map((p) => [p.id, p]));
    const nameOf = (id: string) => (id === me ? 'You' : infoOf.get(id)?.name ?? '');
    const colorOf = (id: string) => infoOf.get(id)?.color ?? '#fff';

    const top = el('kd-top', wrap);
    const chipList = el('kd-chips', top);
    const chips = new Map(players.map((p) => {
      const chip = el(`kd-chip${p.id === me ? ' is-me' : ''}`, chipList);
      chip.style.setProperty('--player', p.color);
      el('kd-chip-name', chip, 'span').textContent = nameOf(p.id);
      return [p.id, chip] as const;
    }));
    const clockLabel = el('kd-clock', top);
    const compass = el('kd-compass', wrap);
    compass.setAttribute('aria-label', 'Which way the exit is');
    el('kd-compass-arrow', compass);
    const banner = el('kd-banner', wrap);
    banner.setAttribute('role', 'status');
    const endMap = el('kd-map', wrap, 'canvas') as HTMLCanvasElement;
    endMap.hidden = compass.hidden = true;
    const bottom = el('kd-bottom', wrap);
    const help = el('kd-help', bottom);
    const glowButton = el('kd-glow', bottom, 'button') as HTMLButtonElement;
    const glowLabel = el('kd-glow-label', glowButton, 'span');
    el('kd-key', glowButton, 'span').textContent = 'Space';
    const knob = el('kd-stick', wrap);

    const scare = el('kd-scare', wrap);
    const scareCanvas = el('kd-scare-kitten', scare, 'canvas') as HTMLCanvasElement;
    scareCanvas.width = scareCanvas.height = 512;
    const scareWord = el('kd-scare-word', scare);
    scare.hidden = true;

    // --- What we know ---

    const sounds = createSounds(audio());
    let latest: State | null = null;
    let maze: Maze | null = null;
    let mazeGroup: THREE.Group | null = null;
    /**
     * Recent states, oldest first, each at its time on the server's clock. Arrival times
     * wobble, a lot on a slow laptop, so gliding between those would judder.
     */
    let history: { at: number; state: State }[] = [];
    /** Our clock minus the server's, worked out from the earliest arrivals. */
    let offset = 0;
    /** Where we think we are. Moving ourselves straight away hides the network delay. */
    let self: Body | null = null;
    /** Where we were lately, to compare with the server's answers, which are always a little old. */
    let past: { at: number; x: number; z: number }[] = [];
    /** How old the server's answers are, in ms. */
    let lag = 80;
    let glowUntil = 0;
    let scareAt = -Infinity;
    let scareLook: KittenLook = 'ginger';
    let scareId = 0;
    let walked = 0;
    let nextDrip = performance.now() + 4000;

    function onGlow() {
      if (latest?.phase !== 'explore' || latest.glowIn > 0 || performance.now() < glowUntil) return;
      glowUntil = performance.now() + GLOW_LASTS * 1000;
      send({ glow: true });
    }
    const controls = createControls(wrap, knob, onGlow);
    glowButton.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      onGlow();
    });
    glowButton.addEventListener('mousedown', (e) => e.preventDefault());
    glowButton.addEventListener('click', (e) => { if (e.detail === 0) onGlow(); });

    // --- Telling the server, and timing its answers ---

    let sent = { move: 0, yaw: 0 };
    let sentAt = 0;
    let n = 0;
    const sentTimes = new Map<number, number>();

    function sendMove(move: number, yaw: number, now: number) {
      const changed = move !== sent.move || Math.abs(angleTo(sent.yaw, yaw)) > 0.02;
      if (now - sentAt < (changed ? SEND_EVERY_MS : move !== 0 ? REPEAT_MS : Infinity)) return;
      sent = { move, yaw };
      sentAt = now;
      sentTimes.set(++n, now);
      send({ move, yaw, n });
    }

    function timeAnswer(seen: number, now: number) {
      const at = sentTimes.get(seen);
      if (at === undefined) return;
      lag += (Math.min(600, now - at) - lag) * 0.15;
      for (const key of sentTimes.keys()) if (key <= seen) sentTimes.delete(key);
    }

    /** Nudges where we think we are toward the server's answer about where we were back then. */
    function correct(mine: PlayerView, now: number) {
      if (!self || !maze) return;
      const i = past.findIndex((p) => p.at >= now - lag);
      const was = past[i];
      if (!was || i === 0) return;
      const dx = mine.x - was.x;
      const dz = mine.z - was.z;
      const miss = Math.hypot(dx, dz);
      if (miss > BIG_MISS || blocked(maze, self.x + dx * 0.2, self.z + dz * 0.2)) {
        self.x = mine.x;
        self.z = mine.z;
        past = [];
        return;
      }
      for (const spot of [self, ...past.slice(i)]) {
        spot.x += dx * 0.2;
        spot.z += dz * 0.2;
      }
    }

    // --- Working out where friends are right now ---

    function friendAt(id: string, when: number, now: PlayerView): { x: number; z: number; yaw: number } {
      let next = history.findIndex((h) => h.at >= when);
      if (next === -1) next = history.length - 1;
      const find = (i: number) => history[i]?.state.players.find((p) => p.id === id);
      const b = find(next) ?? now;
      const a = next > 0 ? find(next - 1) : undefined;
      if (!a) return b;
      const from = history[next - 1]!.at;
      const gap = Math.max(1, history[next]!.at - from);
      // If a state comes a little late, keep them walking in a straight line for up to one tick.
      const t = clamp((when - from) / gap, 0, 1 + TICK_MS / gap);
      return { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t, yaw: a.yaw + angleTo(a.yaw, b.yaw) * Math.min(1, t) };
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
      controls.poll();
      const elapsed = Math.max(0, now - lastFrame) / 1000;
      const dt = Math.min(0.1, elapsed);
      lastFrame = now;
      const mine = latest?.players.find((p) => p.id === me);
      if (!latest || !maze || !self || !mine) return;
      if (elapsed < 0.5) easeOff(elapsed);
      const time = now / 1000;

      // Turn and walk at once, then tell the server.
      const scared = now - scareAt < SCARE_MS;
      const playing = latest.phase !== 'done';
      if (playing) self.yaw = angleTo(0, self.yaw + controls.turn * TURN_SPEED * dt);
      const move = latest.phase === 'explore' && !mine.startled && !scared ? controls.forward : 0;
      const from = { x: self.x, z: self.z };
      for (let left = Math.min(0.25, elapsed); left > 1e-4; left -= 0.05) walk(maze, self, move, Math.min(0.05, left));
      past.push({ at: now, x: self.x, z: self.z });
      while (past.length > 0 && now - past[0]!.at > 1500) past.shift();
      if (playing) sendMove(move, self.yaw, now);

      const moved = Math.hypot(self.x - from.x, self.z - from.z);
      if (Math.floor((walked + moved) / STRIDE) > Math.floor(walked / STRIDE)) {
        sounds.step();
        prints.add(self.x, self.z, self.yaw);
      }
      walked += moved;
      if (now > nextDrip) {
        nextDrip = now + 3000 + Math.random() * 6000;
        if (latest.phase === 'explore') sounds.drip();
      }

      // Your view, bobbing as you walk, and your lantern swinging.
      const bob = Math.sin(walked * (Math.PI / STRIDE)) * 0.045;
      camera.position.set(self.x, EYE + bob, self.z);
      camera.lookAt(self.x + Math.sin(self.yaw), EYE + bob - 0.04, self.z + Math.cos(self.yaw));
      myLantern.rotation.z = Math.sin(walked * (Math.PI / STRIDE) * 0.5) * 0.08;
      const blazing = mine.glow || now < glowUntil;
      const flicker = 1 + Math.sin(time * 13) * 0.04 + Math.sin(time * 31) * 0.03;
      lanternLight.intensity = (blazing ? 16 : 4.5) * flicker;
      fog.density += ((blazing ? GLOW_FOG : FOG) - fog.density) * (1 - Math.exp(-4 * dt));
      myHalo.scale.setScalar((blazing ? 0.6 : 0.35) * flicker);

      // Friends, drawn a moment in the past so they glide.
      const when = now - offset - DELAY_MS;
      while (history.length > 2 && history[1]!.at < when) history.shift();
      let lightIndex = 0;
      for (const [id, actor] of actors) {
        const p = latest.players.find((player) => player.id === id);
        actor.group.visible = !!p;
        if (!p) continue;
        const at = friendAt(id, when, p);
        if (actor.last) actor.walked += Math.hypot(at.x - actor.last.x, at.z - actor.last.z);
        actor.last = { x: at.x, z: at.z };
        actor.group.position.set(at.x, 0, at.z);
        actor.group.rotation.y = at.yaw;
        actor.pose(actor.walked, p.glow, p.startled, time);
        const light = friendLights[lightIndex++];
        if (light) {
          actor.lantern.getWorldPosition(light.position);
          light.intensity = (p.glow ? 10 : 3) * flicker;
        }
      }

      for (const [id, sprite] of kittens) sprite.position.y = 0.56 + Math.abs(Math.sin(time * 2.2 + id)) * 0.04;

      showScare(now);
      showCompass(latest, mine);
      renderer.render(scene, camera);
    });

    function showScare(now: number) {
      const t = now - scareAt;
      const on = t < SCARE_MS;
      if (scare.hidden === on) scare.hidden = !on;
      if (!on) return;
      const happy = t >= ROAR_MS;
      if (scare.classList.contains('is-happy') !== happy) {
        scare.classList.toggle('is-happy', happy);
        drawPounce(scareCanvas, scareLook, happy ? 'happy' : 'roar');
        setText(scareWord, happy ? 'mew! ♥' : 'RAWR!');
      }
    }

    function showCompass(state: State, mine: PlayerView) {
      compass.hidden = !state.hint || !maze;
      if (compass.hidden || !maze || !self) return;
      const bearing = Math.atan2((maze.exit[0] + 0.5) * BLOCK - self.x, (maze.exit[1] + 0.5) * BLOCK - self.z);
      // Turning left adds to yaw, so an exit off to the left is a positive angle: point left.
      compass.style.setProperty('--turn', `${-angleTo(self.yaw, bearing)}rad`);
      compass.classList.toggle('is-startled', mine.startled);
    }

    function drawEndMap(state: State) {
      if (!maze) return;
      const cell = Math.floor(Math.min(320, wrap.clientWidth * 0.6, wrap.clientHeight * 0.45) / maze.grid);
      if (cell < 2) return;
      endMap.width = endMap.height = cell * maze.grid;
      const g = endMap.getContext('2d')!;
      g.fillStyle = '#2a2233';
      g.fillRect(0, 0, endMap.width, endMap.height);
      for (let bz = 0; bz < maze.grid; bz++) {
        for (let bx = 0; bx < maze.grid; bx++) {
          if (isWall(maze, bx, bz)) continue;
          g.fillStyle = bx === maze.exit[0] && bz === maze.exit[1] ? '#fff1a8' : '#6b5a85';
          g.fillRect(bx * cell, bz * cell, cell, cell);
        }
      }
      for (const p of state.players) {
        const spot = p.id === me && self ? self : p;
        g.beginPath();
        g.arc((spot.x / BLOCK) * cell, (spot.z / BLOCK) * cell, cell * 0.55, 0, Math.PI * 2);
        g.fillStyle = colorOf(p.id);
        g.fill();
        g.lineWidth = Math.max(1, cell * 0.15);
        g.strokeStyle = p.id === me ? '#fff' : '#05030a';
        g.stroke();
      }
    }

    const resizer = new ResizeObserver(() => {
      const { clientWidth: width, clientHeight: height } = wrap;
      if (!width || !height) return;
      renderer.setSize(width, height, false);
      camera.aspect = width / height;
      camera.fov = width < height ? 84 : 72;
      camera.updateProjectionMatrix();
    });
    resizer.observe(wrap);

    // --- Words ---

    const touch = window.matchMedia('(pointer: coarse)').matches;
    let hintShownAt = -1;

    function helpText(state: State): string {
      if (state.phase === 'ready') {
        if (controls.usingPad) return 'Left stick walks and turns, ✕ or A makes your lantern glow!';
        return touch
          ? 'Drag up to walk, and left or right to turn. Tap Glow! to light up your lantern.'
          : 'Up arrow walks, left and right turn. Space or Enter makes your lantern glow!';
      }
      if (state.phase !== 'explore') return '';
      if (state.clock < 12) return 'Find the way out! Look for daylight.';
      if (state.hint && state.clock - hintShownAt < 10) return 'The arrow points toward the way out.';
      return '';
    }

    function bannerText(state: State): string {
      if (state.phase === 'ready') return `Find the way out… ${Math.ceil(state.clock)}`;
      if (state.phase === 'explore') return '';
      const names = (ids: string[]) => ids.map(nameOf).join(' & ');
      if (state.escaped.length > 0) {
        if (state.escaped.includes(me)) return state.escaped.length > 1 ? `You escaped with ${names(state.escaped.filter((id) => id !== me))}!` : 'You escaped!';
        return `${names(state.escaped)} escaped!`;
      }
      if (state.winners.length === 0) return 'Time’s up!';
      if (state.winners.includes(me)) return state.winners.length > 1 ? `Time’s up! You tied for nearest` : 'Time’s up! You were nearest the way out';
      return `Time’s up! ${names(state.winners)} ${state.winners.length > 1 ? 'were' : 'was'} nearest`;
    }

    return {
      update(state) {
        const now = performance.now();
        const before = latest;
        latest = state;

        if (!maze) {
          maze = buildMaze(state.seed, MAZE_SIZE);
          mazeGroup = createMaze(maze);
          scene.add(mazeGroup);
        }
        const mine = state.players.find((p) => p.id === me);
        if (mine && !self) self = { x: mine.x, z: mine.z, yaw: mine.yaw };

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

        if (mine) {
          timeAnswer(state.seen, now);
          correct(mine, now);
        }
        if (before) for (const cue of cuesFor(before, state, me)) sounds.play(cue);
        if (state.scare && state.scare.id !== scareId) {
          scareId = state.scare.id;
          scareLook = state.scare.look;
          scareAt = now;
          scare.classList.remove('is-happy', 'is-on');
          drawPounce(scareCanvas, scareLook, 'roar');
          setText(scareWord, 'RAWR!');
          // Restart the pounce animation.
          void scare.offsetWidth;
          scare.classList.add('is-on');
        }
        for (const k of state.kittens) {
          if (kittens.has(k.id)) continue;
          const sprite = createKitten(k.look);
          sprite.position.set(k.x, 0.56, k.z);
          scene.add(sprite);
          kittens.set(k.id, sprite);
        }
        if (state.hint && hintShownAt < 0) hintShownAt = state.clock;

        for (const [id, chip] of chips) {
          const here = state.players.some((p) => p.id === id);
          chip.classList.toggle('is-gone', !here);
          chip.classList.toggle('is-best', state.winners.includes(id));
        }
        const seconds = Math.ceil(state.timeLeft);
        clockLabel.hidden = state.phase !== 'explore';
        clockLabel.classList.toggle('is-low', seconds <= 30);
        setText(clockLabel, `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`);
        const text = bannerText(state);
        setText(banner, text);
        banner.hidden = text === '';
        const helping = helpText(state);
        setText(help, helping);
        help.hidden = helping === '';

        glowButton.hidden = state.phase === 'done';
        glowButton.disabled = state.phase !== 'explore' || state.glowIn > 0 || now < glowUntil;
        setText(glowLabel, state.glowIn > 0 ? `${Math.ceil(state.glowIn)}…` : 'Glow!');

        // Nobody moves once it's over, so the map only needs drawing once.
        if (state.phase === 'done' && before?.phase !== 'done') drawEndMap(state);
        endMap.hidden = state.phase !== 'done';
      },
      destroy() {
        cancelAnimationFrame(frame);
        resizer.disconnect();
        controls.destroy();
        disposeAll(scene);
        glow.dispose();
        renderer.dispose();
        renderer.forceContextLoss();
        wrap.remove();
      },
    };
  },
};
