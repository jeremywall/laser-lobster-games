import * as THREE from 'three';
import type { ClientGame, Player } from '@lobster/game-sdk';
import { createControls } from './controls.ts';
import type { Press } from './controls.ts';
import { cuesFor } from './cues.ts';
import type { Cue } from './cues.ts';
import { lookTurn } from './gamepad.ts';
import { angleTo, clamp, clearRun, middle, shine, van } from './hotel.ts';
import { createBeam, createBlast, createGhost, createKid, createLabel, createSparks, createTrap } from './models.ts';
import { Self } from './self.ts';
import type { Action, GhostView, PlayerView, State, TrapView } from './shared.ts';
import { createSounds } from './sounds.ts';
import './style.css';
import { TICK_MS } from './tuning.ts';
import { whatUse } from './use.ts';
import type { Use } from './use.ts';
import { createWorld, disposeAll, NIGHT } from './world.ts';

/** Everything but you is drawn slightly in the past, so there's always a next spot to glide to. */
const DELAY_MS = TICK_MS * 2;
/** The server ignores players who send too much, so space messages out. */
const SEND_EVERY_MS = 50;
const REPEAT_MS = 500;
/** A footstep every this many meters walked. */
const STEP_EVERY = 1.6;
/** The arrows to the traps and the van hide once you're this close. */
const POINTER_NEAR = 3.5;
/** While your beam holds a ghost and you're not looking around, the camera turns to keep it in front, this fast. */
const FOLLOW_TURN = 2.2;
const SCAN_BARS = 8;
/** The scanner says "right here" from this strength. */
const SCAN_HOT = 0.72;
const TOAST_MS = 2200;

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
const minutes = (seconds: number) => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds) % 60).padStart(2, '0')}`;

interface Spot { x: number; z: number; yaw: number }

/** One of the crew, with a name over their head and a beam of their color. */
function createActor(player: Player, seat: number, isMe: boolean, scene: THREE.Scene) {
  const kid = createKid(player.color, seat);
  const label = createLabel(player.name, player.color);
  label.position.y = 2.45;
  label.visible = !isMe;
  kid.group.add(label);
  const beam = createBeam(player.color);
  scene.add(kid.group, beam.mesh);
  let last: Spot | null = null;
  let stride = 0;
  let pace = 0;
  return {
    beam,
    /** Returns how far they moved since the last frame. */
    show(at: Spot, view: PlayerView, beaming: boolean, dt: number, time: number): number {
      const moved = last ? Math.hypot(at.x - last.x, at.z - last.z) : 0;
      last = at;
      stride += moved;
      pace += ((moved / Math.max(dt, 0.001) > 0.8 ? 1 : 0) - pace) * (1 - Math.exp(-12 * dt));
      kid.group.visible = true;
      kid.group.position.set(at.x, 0, at.z);
      kid.group.rotation.y = at.yaw;
      kid.pose({ stride, pace, beaming, carrying: view.carrying !== null, slimed: view.slimed > 0, shut: view.shut > 0, time });
      return moved;
    },
    hide() {
      kid.group.visible = beam.mesh.visible = false;
    },
  };
}

export const game: ClientGame<State, Action> = {
  mount({ root, me, players, send, audio, voice }) {
    // First, because it throws if this device can't do 3D.
    const modest = /\bCrOS\b/.test(navigator.userAgent) || (navigator.hardwareConcurrency || 8) <= 2;
    const renderer = new THREE.WebGLRenderer({ antialias: !modest, powerPreference: 'high-performance' });
    let sharpness = Math.min(modest ? 1 : 1.75, window.devicePixelRatio || 1);
    renderer.setPixelRatio(sharpness);

    const wrap = el('bp', root);
    renderer.domElement.className = 'bp-canvas';
    wrap.append(renderer.domElement);

    // --- The scene ---

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(NIGHT);
    scene.fog = new THREE.Fog(NIGHT, 26, 75);
    const camera = new THREE.PerspectiveCamera(62, 1, 0.2, 260);
    const world = createWorld();
    scene.add(world.group);
    const actors = new Map(players.map((p, i) => [p.id, createActor(p, i, p.id === me, scene)]));
    const ghosts = new Map<number, ReturnType<typeof createGhost>>();
    const traps = [0, 1].map((id) => {
      const trap = createTrap(id);
      scene.add(trap.group);
      return trap;
    });
    const sparks: ReturnType<typeof createSparks>[] = [];
    const blast = createBlast();
    blast.group.visible = false;
    scene.add(blast.group);
    let blastAt = -Infinity;

    // --- Words and buttons on top ---

    const infoOf = new Map(players.map((p) => [p.id, p]));
    const nameOf = (id: string) => (id === me ? 'You' : infoOf.get(id)?.name ?? 'Someone');

    const goo = el('bp-goo', wrap);
    const dread = el('bp-dread', wrap);
    const top = el('bp-top', wrap);
    const chipList = el('bp-chips', top);
    const chips = new Map(players.map((p) => {
      const chip = el(`bp-chip${p.id === me ? ' is-me' : ''}`, chipList);
      chip.style.setProperty('--player', p.color);
      el('bp-chip-name', chip, 'span').textContent = nameOf(p.id);
      const doing = el('bp-chip-doing', chip, 'span');
      // Voice chat: a 🗣️ on the chip while they talk.
      const talk = el('bp-chip-talk', chip, 'span');
      talk.textContent = '🗣️';
      talk.setAttribute('role', 'img');
      talk.setAttribute('aria-label', 'Talking');
      talk.hidden = true;
      return [p.id, { chip, doing, talk }] as const;
    }));
    const stopTalking = voice.onSpeaking((speaking) => {
      for (const [id, { talk }] of chips) talk.hidden = !speaking.has(id);
    });
    const fright = el('bp-fright', top);
    const frightFace = el('bp-fright-face', fright, 'span');
    const frightBar = el('bp-fright-bar', fright);
    frightBar.setAttribute('role', 'meter');
    frightBar.setAttribute('aria-label', 'Fright meter');
    const frightFill = el('bp-fright-fill', frightBar);
    el('bp-fright-name', frightBar, 'span').textContent = 'Fright';
    const count = el('bp-count', top);

    const pointers = [0, 1, 2].map(() => {
      const node = el('bp-pointer', wrap);
      node.setAttribute('aria-hidden', 'true');
      node.hidden = true;
      return node;
    });
    const toast = el('bp-toast', wrap);
    toast.setAttribute('role', 'status');
    toast.hidden = true;
    const banner = el('bp-banner', wrap);
    banner.setAttribute('role', 'status');
    const board = el('bp-board', wrap);
    board.setAttribute('role', 'status');
    const boardTitle = el('bp-board-title', board);
    const boardNote = el('bp-board-note', board);
    const boardCrew = el('bp-board-crew', board);

    const bottom = el('bp-bottom', wrap);
    const scanner = el('bp-scan', bottom);
    scanner.setAttribute('aria-hidden', 'true');
    const scanName = el('bp-scan-name', scanner);
    const scanBars = el('bp-scan-bars', scanner);
    const bars = Array.from({ length: SCAN_BARS }, () => el('bp-scan-bar', scanBars, 'span'));
    const help = el('bp-help', bottom);
    const buttons = el('bp-buttons', bottom);
    const makeButton = (key: string, text: string) => {
      const node = el('bp-button', buttons, 'button') as HTMLButtonElement;
      const label = el('bp-label', node, 'span');
      label.textContent = text;
      const keys = el('bp-key', node, 'span');
      keys.textContent = key;
      // Leave the keyboard with the game.
      node.addEventListener('mousedown', (e) => e.preventDefault());
      return { node, label, keys };
    };
    const useButton = makeButton('E', 'Use');
    useButton.node.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      onPress('use');
    });
    useButton.node.addEventListener('click', (e) => { if (e.detail === 0) onPress('use'); });
    const beamButton = makeButton('F or click', 'Beam');
    beamButton.node.classList.add('bp-beam');

    // --- What we know ---

    const sounds = createSounds(audio());
    let latest: State | null = null;
    /** Recent states, oldest first, each at its time on the server's clock. */
    let history: { at: number; state: State }[] = [];
    /** Our clock minus the server's, worked out from the earliest arrivals. */
    let offset = 0;
    const playback = (now: number) => now - offset - DELAY_MS;
    let self: Self | null = null;
    /** Where we were last drawn, and how far that is from where we should be. */
    let shown: Spot = { x: 0, z: 0, yaw: 0 };
    let slack: Spot = { x: 0, z: 0, yaw: 0 };
    let hasShown = false;
    let walked = 0;
    /** What Use would do right now. */
    let use: Use | null = null;

    /** `pitch` tips the camera behind you. */
    const view = { yaw: 0, pitch: 0.36, touchedAt: -9999 };
    const eye = new THREE.Vector3();
    const touch = window.matchMedia('(pointer: coarse)').matches;

    const mine = () => latest?.players.find((p) => p.id === me);
    const canMove = () => latest?.phase === 'play' && !!self;

    function onPress(press: Press) {
      if (press === 'use' && canMove() && use) send({ press, aim: aimNow() });
    }
    const aimNow = () => Math.atan2(Math.sin(view.yaw), Math.cos(view.yaw));
    const lookBy = (yaw: number, pitch: number) => {
      view.yaw += yaw;
      view.pitch = clamp(view.pitch + pitch, 0.02, 1.15);
      view.touchedAt = performance.now();
    };
    const controls = createControls(wrap, el('bp-stick', wrap), beamButton.node, onPress, (dx, dy) => lookBy(-dx * 0.005, dy * 0.0035));

    /** Whether our own beam is on, worked out here so it answers at once. */
    function amBeaming(): boolean {
      const m = mine();
      return !!m && canMove() && controls.beam && m.slimed === 0 && m.shut === 0 && m.carrying === null;
    }

    /** Which way the controls point, across the floor, relative to the camera. */
    function wantedMove(): [number, number] {
      if (!canMove()) return [0, 0];
      const [x, y] = controls.stick;
      const sin = Math.sin(view.yaw);
      const cos = Math.cos(view.yaw);
      return [y * sin - x * cos, y * cos + x * sin];
    }

    // --- Telling the server, and timing its answers ---

    let sent: [number, number] = [0, 0];
    let sentAim = 0;
    let sentBeam = false;
    let sentAt = 0;
    let n = 0;
    const sentTimes = new Map<number, number>();
    /** How old the server's answers are, in milliseconds. */
    let lag = 80;

    function sendMove(move: [number, number], now: number) {
      if (!canMove()) return;
      const aim = aimNow();
      const { beam } = controls;
      const turned = beam && Math.abs(angleTo(sentAim, aim)) > 0.02;
      const changed = turned || beam !== sentBeam || Math.hypot(move[0] - sent[0], move[1] - sent[1]) > 0.04;
      const busy = beam || move[0] !== 0 || move[1] !== 0;
      if (now - sentAt < (changed ? SEND_EVERY_MS : busy ? REPEAT_MS : Infinity)) return;
      sent = move;
      sentAim = aim;
      sentBeam = beam;
      sentAt = now;
      sentTimes.set(++n, now);
      send({ move, aim, beam, n });
    }

    function timeAnswer(seen: number, now: number) {
      const at = sentTimes.get(seen);
      if (at === undefined) return;
      lag += (Math.min(600, now - at) - lag) * 0.15;
      for (const key of sentTimes.keys()) if (key <= seen) sentTimes.delete(key);
    }

    // --- Working out where things are right now ---

    /** The two states either side of `when`. Past the newest, carry on in a straight line for up to a tick. */
    function around(when: number) {
      let i = history.findIndex((h) => h.at >= when);
      if (i === -1) i = history.length - 1;
      const b = history[i]!;
      const a = history[i - 1] ?? b;
      const gap = b.at - a.at;
      return { a: a.state, b: b.state, t: gap > 0 ? clamp((when - a.at) / gap, 0, 1 + TICK_MS / gap) : 1 };
    }
    type Moment = ReturnType<typeof around>;

    /** Glides something between two states. A sudden jump, such as a trap going home, isn't smoothed. */
    function glide<T extends { x: number; z: number }>(a: T, b: T, t: number): { x: number; z: number } {
      return Math.hypot(b.x - a.x, b.z - a.z) < 2 ? { x: mix(a.x, b.x, t), z: mix(a.z, b.z, t) } : b;
    }
    function friendAt(id: string, moment: Moment, now: PlayerView): Spot {
      const b = moment.b.players.find((p) => p.id === id) ?? now;
      const a = moment.a.players.find((p) => p.id === id) ?? b;
      return { ...glide(a, b, moment.t), yaw: mixAngle(a.yaw, b.yaw, moment.t) };
    }

    function moveCamera(dt: number, now: number, moving: boolean, beaming: boolean, held: { x: number; z: number } | null) {
      if (now - view.touchedAt > 250 && held) {
        const off = angleTo(view.yaw, Math.atan2(held.x - shown.x, held.z - shown.z));
        view.yaw += clamp(off * 3, -FOLLOW_TURN, FOLLOW_TURN) * dt;
      } else if (now - view.touchedAt > 1200 && self && moving && !beaming) {
        // Swing round gently behind someone walking, but not when they walk toward the camera.
        view.yaw += Math.sin(angleTo(view.yaw, self.body.yaw)) * 1.5 * dt;
      }
      const distance = 6.4;
      const headY = 1.75;
      const out = Math.cos(view.pitch) * distance;
      const x = shown.x - Math.sin(view.yaw) * out;
      const z = shown.z - Math.cos(view.yaw) * out;
      const y = headY + Math.sin(view.pitch) * distance;
      // Come closer instead of going through a wall.
      const t = Math.max(0.14, clearRun(shown.x, headY, shown.z, x, y, z) - 0.03);
      eye.set(mix(shown.x, x, t), mix(headY, y, t), mix(shown.z, z, t));
      camera.position.copy(eye);
      camera.lookAt(shown.x, headY, shown.z);
      camera.updateMatrixWorld();
      world.clearView(eye, shown);
    }

    const onScreen = new THREE.Vector3();
    /** Puts a badge over a spot, or at the edge of the screen on the side it's on. */
    function point(node: HTMLElement, to: { x: number; z: number } | null, text: string, urgent = false) {
      node.hidden = !to || Math.hypot(to.x - shown.x, to.z - shown.z) < POINTER_NEAR;
      if (node.hidden || !to) return;
      setText(node, text);
      node.classList.toggle('is-urgent', urgent);
      const { clientWidth: width, clientHeight: height } = wrap;
      onScreen.set(to.x, 1.6, to.z).applyMatrix4(camera.matrixWorldInverse);
      const behind = onScreen.z > -0.1;
      onScreen.applyMatrix4(camera.projectionMatrix);
      // Behind the camera everything comes out back to front, so flip it and send it to the edge.
      const x = behind ? -Math.sign(onScreen.x || 1) * 9 : onScreen.x;
      const y = behind ? -0.2 : onScreen.y;
      node.style.translate = `${clamp((x + 1) / 2 * width, 30, width - 30)}px ${clamp((1 - y) / 2 * height, 96, Math.max(96, height - 140))}px`;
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

    const from = new THREE.Vector3();
    const to = new THREE.Vector3();
    let frame = requestAnimationFrame(function draw(now) {
      frame = requestAnimationFrame(draw);
      const elapsed = Math.max(0, now - lastFrame) / 1000;
      const dt = Math.min(0.05, elapsed);
      lastFrame = now;
      controls.poll();
      const me_ = mine();
      if (!latest || !me_) return;
      if (elapsed < 0.5) easeOff(elapsed);
      const state = latest;
      const time = now / 1000;

      const moment = around(playback(now));
      while (history.length > 3 && history[1]!.at < playback(now)) history.shift();

      const [padX, padY] = controls.look;
      if (padX !== 0 || padY !== 0) lookBy(...lookTurn(controls.look, dt));
      const move = wantedMove();
      sendMove(move, now);
      const beaming = amBeaming();
      const aim = beaming ? view.yaw : null;
      // Catch up in small steps, so a slow device still hits the same walls.
      if (self && canMove()) {
        for (let left = Math.min(0.25, elapsed); left > 1e-4; left -= 0.05) {
          self.step(move, Math.min(0.05, left), now, me_.carrying !== null, aim);
        }
      }
      const target = self ? self.body : friendAt(me, moment, me_);
      const fade = Math.exp(-9 * dt);
      slack = { x: slack.x * fade, z: slack.z * fade, yaw: slack.yaw * fade };
      shown = { x: target.x + slack.x, z: target.z + slack.z, yaw: target.yaw + slack.yaw };
      if (!hasShown) view.yaw = shown.yaw;
      hasShown = true;

      const spots = new Map<string, Spot>();
      for (const p of state.players) spots.set(p.id, p.id === me ? shown : friendAt(p.id, moment, p));

      // The ghosts that are out. Drawn a moment in the past, like friends.
      const ghostSpots = new Map<number, { x: number; z: number }>();
      for (const g of moment.b.ghosts) {
        const old = moment.a.ghosts.find((o) => o.id === g.id) ?? g;
        ghostSpots.set(g.id, glide(old, g, moment.t));
        let model = ghosts.get(g.id);
        if (!model) {
          model = createGhost(g.id);
          ghosts.set(g.id, model);
          scene.add(model.group);
        }
        const at = ghostSpots.get(g.id)!;
        model.group.position.set(at.x, 0, at.z);
        model.group.rotation.y = mixAngle(old.yaw, g.yaw, moment.t);
      }
      const heldId = me_.beam?.ghost ?? null;
      const heldGhost = heldId === null ? undefined : state.ghosts.find((g) => g.id === heldId);
      const dragging = !!heldGhost && (heldGhost.beams >= 2 || heldGhost.sleepy);
      moveCamera(dt, now, move[0] !== 0 || move[1] !== 0, beaming, dragging || heldId === null ? null : ghostSpots.get(heldId) ?? null);
      for (const [id, model] of ghosts) {
        const g = moment.b.ghosts.find((o) => o.id === id);
        model.group.visible = !!g;
        if (g) model.pose({ mood: g.mood, beams: g.beams, tired: g.tired, sleepy: g.sleepy, time }, camera);
      }

      for (const [id, actor] of actors) {
        const p = state.players.find((player) => player.id === id);
        const at = spots.get(id);
        if (!p || !at) {
          actor.hide();
          continue;
        }
        const beam = id === me ? (beaming ? p.beam ?? { ghost: null, x: 0, z: 0 } : null) : p.beam;
        const moved = actor.show(at, p, !!beam, dt, time);
        if (id === me && state.phase === 'play' && (walked += moved) > STEP_EVERY) {
          walked = 0;
          sounds.play('step');
        }
        // With your back to a wall, the camera comes right up close. Don't fill the view with your own head.
        if (id === me && camera.position.distanceTo(from.set(at.x, 1.5, at.z)) < 1.5) actor.hide();
        actor.beam.mesh.visible = !!beam;
        if (!beam) continue;
        const ghost = beam.ghost === null ? undefined : ghostSpots.get(beam.ghost);
        const sin = Math.sin(at.yaw);
        const cos = Math.cos(at.yaw);
        from.set(at.x + sin * 0.8 - cos * 0.27, 1.14, at.z + cos * 0.8 + sin * 0.27);
        // Our own beam goes where we point right now; a friend's where the server says.
        const end = ghost ?? (id === me ? shine(at.x, at.z, view.yaw) : beam);
        to.set(end.x, ghost ? 1.2 : 0.8, end.z);
        actor.beam.show(from, to, camera, time, !!ghost);
      }

      for (const [i, model] of traps.entries()) {
        const b = moment.b.traps[i]!;
        const a = moment.a.traps[i] ?? b;
        // Your own trap answers at once, in your hands.
        const t = state.traps[i]!;
        const carrier = t.carrier === null ? undefined : spots.get(t.carrier);
        if (carrier) {
          model.group.position.set(carrier.x + Math.sin(carrier.yaw) * 0.62, 0.72, carrier.z + Math.cos(carrier.yaw) * 0.62);
          model.group.rotation.y = carrier.yaw;
        } else {
          const at = glide(a, b, moment.t);
          model.group.position.set(at.x, 0, at.z);
        }
        model.pose({ state: t.state, raided: t.raid !== null, carried: !!carrier, time });
      }

      world.shake(state.shaking, time);
      state.sparks.forEach((s, i) => {
        if (!sparks[i]) {
          sparks[i] = createSparks();
          scene.add(sparks[i]!.group);
        }
        sparks[i]!.show(s.x, 1.15, s.z, s.heat);
      });
      sparks.forEach((s, i) => { s.group.visible = i < state.sparks.length; });
      blast.show((now - blastAt) / 1000);

      const heat = Math.max(0, ...state.sparks.map((s) => s.heat));
      const others = state.players.filter((p) => p.id !== me && p.beam).length;
      sounds.update(state.phase === 'play', {
        hum: (beaming ? 0.75 : 0) + others * 0.2, strain: beaming && heldGhost ? 0.35 + heldGhost.tired * 0.65 : 0, sparks: heat, scan: state.scan,
      });

      // What the Use button does here.
      use = state.phase !== 'play' ? null : whatUse(
        { id: me, x: shown.x, z: shown.z, slimed: me_.slimed > 0, locked: heldId !== null },
        state.players.map((p) => ({ id: p.id, ...spots.get(p.id)!, slimed: p.slimed > 0 })),
        state.traps,
      );
      showPointers(state, me_);
      showButtons(state, me_, heldGhost, heat);
      if (now > toastEnds) toast.hidden = true;
      renderer.render(scene, camera);
    });

    const resizer = new ResizeObserver(() => {
      const { clientWidth: width, clientHeight: height } = wrap;
      if (!width || !height) return;
      renderer.setSize(width, height, false);
      camera.aspect = width / height;
      camera.fov = width < height ? 76 : 62;
      camera.updateProjectionMatrix();
    });
    resizer.observe(wrap);

    // --- Words ---

    let toastEnds = 0;
    function showToast(text: string, bad = false) {
      setText(toast, text);
      toast.classList.toggle('is-bad', bad);
      toast.hidden = false;
      toastEnds = performance.now() + TOAST_MS;
    }

    function showPointers(state: State, me_: PlayerView) {
      const playing = state.phase === 'play';
      state.traps.forEach((t, i) => {
        const wanted = playing && t.carrier === null && me_.carrying === null;
        point(pointers[i]!, wanted ? t : null, t.raid !== null ? '⚠️' : t.state === 'full' ? '👻' : '🧰', t.raid !== null);
      });
      const full = me_.carrying !== null && state.traps[me_.carrying]?.state === 'full';
      point(pointers[2]!, playing && full ? middle(van) : null, '🚐');
    }

    function showButtons(state: State, me_: PlayerView, held: GhostView | undefined, heat: number) {
      const playing = state.phase === 'play';
      buttons.hidden = !playing;
      scanner.hidden = !playing;
      const pad = controls.pad;
      setText(useButton.keys, pad ? '□' : 'E');
      setText(beamButton.keys, pad ? 'R2' : 'F or click');
      useButton.node.disabled = !use;
      useButton.node.classList.toggle('is-ready', !!use);
      setText(useButton.label, use ? useName(use) : 'Use');
      const wait = Math.ceil(Math.max(me_.slimed, me_.shut));
      beamButton.node.classList.toggle('is-off', wait > 0 || me_.carrying !== null);
      beamButton.node.classList.toggle('is-on', !!held);
      setText(beamButton.label, wait > 0 ? `${me_.slimed > 0 ? 'Slimed' : 'Zapped'} ${wait}` : 'Beam');

      const lit = Math.ceil(state.scan * SCAN_BARS);
      bars.forEach((bar, i) => bar.classList.toggle('is-lit', i < lit));
      scanner.classList.toggle('is-hot', state.scan >= SCAN_HOT);
      setText(scanName, state.scan >= SCAN_HOT ? 'So close!' : lit > 0 ? 'Getting warmer' : 'Scanner');

      const text = playing ? helpText(state, me_, held, heat) : '';
      setText(help, text);
      help.hidden = text === '';
    }

    function useName(u: Use): string {
      switch (u.does) {
        case 'clean': return `Clean ${nameOf(u.who)}`;
        case 'pickUp': return 'Pick up';
        case 'open': return 'Open';
        case 'slide': return 'Slide';
        case 'bank': return 'Bank it!';
      }
    }

    /** One line saying what to do next, for whatever's in front of you. */
    function helpText(state: State, me_: PlayerView, held: GhostView | undefined, heat: number): string {
      const pad = controls.pad;
      const useKey = pad ? 'Press □' : touch ? `Tap ${use ? useName(use).replace('!', '') : 'Use'}` : 'Press E';
      const beamKey = pad ? 'Hold R2' : touch ? 'Hold Beam' : 'Hold click or F';
      const alone = state.players.length === 1;
      const carried = me_.carrying === null ? undefined : state.traps[me_.carrying];
      if (heat > 0) return 'Your crew’s beams are crossing! Point them apart!';
      if (use?.does === 'clean') return `${useKey} to blow the slime off ${nameOf(use.who)}!`;
      if (me_.slimed > 0 && !carried) return alone ? 'Slimed! No beam until it drips off.' : 'Slimed! No beam until a teammate blows it off, or it drips off.';
      if (me_.shut > 0) return 'Crossed beams! Yours needs a moment to come back on.';
      if (carried?.state === 'full') return use?.does === 'bank' ? `${useKey} to put the ghost in the van!` : 'Got one! Carry it out to the 🚐 van.';
      if (carried) return `Take the trap near a ghost, then ${useKey[0]!.toLowerCase()}${useKey.slice(1)} to slide it. No beam while you carry it!`;
      if (held) {
        const open = state.traps.some((t) => t.state === 'open');
        if (held.beams >= 2 || held.sleepy) {
          if (use?.does === 'open') return `${useKey} to open the trap!`;
          return open ? 'You can drag it! Point it over the open trap.' : 'You can drag it! Slide a trap underneath and open it.';
        }
        return alone ? 'Hold on! It gets tired, and then you can drag it.' : 'Hold on until it’s tired, or get a teammate to beam it too!';
      }
      if (state.traps.some((t) => t.raid !== null)) return 'A ghost is after your full trap! Pick the trap up!';
      if (use?.does === 'open') return `${useKey} to open the trap.`;
      if (use?.does === 'pickUp') {
        const t = state.traps[use.trap]!;
        return t.state === 'full' ? `${useKey} to pick up the full trap before another ghost opens it!` : t.home || state.seconds < 40 ? `${useKey} to pick up the trap.` : '';
      }
      if (state.scan >= SCAN_HOT) return `One’s hiding right here! ${beamKey} and shine at the furniture.`;
      if (state.ghosts.length > 0 && state.banked === 0 && state.catches === 0) return `There’s one! ${beamKey} and point at the ghost.`;
      if (state.seconds > 45) return '';
      if (state.traps.every((t) => t.home)) return pad ? 'Grab a 🧰 trap by the van. Left stick moves, right stick looks.' : touch ? 'Grab a 🧰 trap by the van. Left thumb moves, drag to look.' : 'Grab a 🧰 trap by the van. WASD or the arrows move, the mouse looks (click first).';
      return 'Follow your scanner’s beeps to a hiding ghost.';
    }

    function bannerText(state: State): string {
      if (state.phase !== 'ready') return '';
      const many = `${state.ghostsTotal} ghosts are hiding in the hotel.`;
      return state.attempt === 1 ? `Boo Patrol!\n${many}\nCatch them all!` : `One more try!\n${many}`;
    }

    function showBoard(state: State) {
      board.hidden = state.phase !== 'lost' && state.phase !== 'over';
      if (board.hidden) return;
      board.classList.toggle('is-win', state.won);
      const got = `You put ${state.banked} of ${state.ghostsTotal} ghosts in the van.`;
      if (state.phase === 'lost') {
        setText(boardTitle, 'Too scary! 🙀');
        setText(boardNote, `${got} Your crew gets one more try, in ${Math.ceil(state.clock)}…`);
      } else if (state.won) {
        setText(boardTitle, 'You saved the hotel! 🎉');
        setText(boardNote, `All ${state.ghostsTotal} ghosts are in the van, in ${minutes(state.seconds)}.`);
      } else {
        setText(boardTitle, 'The ghosts keep the hotel! 👻');
        setText(boardNote, `${got} Better luck next time!`);
      }
      const crew = state.players.map((p) => p.id).join();
      if (boardCrew.dataset.crew === crew) return;
      boardCrew.dataset.crew = crew;
      boardCrew.replaceChildren(...state.players.map((p) => {
        const chip = document.createElement('span');
        chip.className = 'bp-chip';
        chip.style.setProperty('--player', infoOf.get(p.id)?.color ?? '#fff');
        chip.textContent = nameOf(p.id);
        return chip;
      }));
    }

    /** What someone's chip shows they're up to. */
    function doing(p: PlayerView | undefined, list: readonly TrapView[]): string {
      if (!p) return '👋';
      if (p.slimed > 0) return '🤢';
      if (p.shut > 0) return '💥';
      if (p.carrying !== null) return list[p.carrying]?.state === 'full' ? '👻' : '🧰';
      return p.beam ? '🔦' : '';
    }

    function announce(cues: Cue[], state: State) {
      if (cues.includes('blast')) showToast('Crossed beams!', true);
      else if (cues.includes('breakout')) showToast('A ghost got out of the trap!', true);
      else if (cues.includes('raid')) showToast('A ghost is after your full trap!', true);
      else if (cues.includes('bank') && state.phase === 'play') showToast(`In the van! ${state.ghostsTotal - state.banked} to go`);
      else if (cues.includes('snap')) showToast('Got it! Take it to the van');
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
          if (history.length > 60) history.splice(0, history.length - 60);
        }
        if (before) {
          const cues = cuesFor(before, state);
          for (const cue of cues) sounds.play(cue);
          announce(cues, state);
          if (cues.includes('blast')) {
            blastAt = now;
            blast.group.position.set(state.blast.x, 0, state.blast.z);
          }
          if (state.phase !== before.phase) {
            // Say what's held again at the start of a floor.
            sentAt = -Infinity;
            if (state.phase === 'over') controls.unlock();
          }
        }

        const me_ = state.players.find((p) => p.id === me);
        if (me_) {
          timeAnswer(me_.seen, now);
          if (!self || state.phase !== 'play' || before?.phase !== 'play') {
            // Placed by the server, at the start of a floor.
            if (self) self.reset(me_);
            else self = new Self(me_);
            slack = { x: 0, z: 0, yaw: 0 };
            if (state.phase === 'ready' && before?.phase !== 'ready') view.yaw = me_.yaw;
          } else {
            const { x, z, yaw } = self.body;
            if (!self.correct(me_, now - lag)) self.reset(me_);
            slack.x += x - self.body.x;
            slack.z += z - self.body.z;
            slack.yaw += angleTo(self.body.yaw, yaw);
          }
        } else {
          self = null;
        }

        for (const [id, { chip, doing: node }] of chips) {
          const p = state.players.find((player) => player.id === id);
          chip.classList.toggle('is-gone', !p);
          const text = doing(p, state.traps);
          setText(node, text);
          node.hidden = text === '';
        }
        const scared = state.fright;
        frightFill.style.width = `${scared}%`;
        frightBar.setAttribute('aria-valuenow', String(Math.round(scared)));
        fright.classList.toggle('is-high', scared >= 70);
        setText(frightFace, scared >= 85 ? '😱' : scared >= 60 ? '😨' : scared >= 30 ? '😟' : '🙂');
        dread.style.opacity = String(state.phase === 'play' ? clamp((scared - 55) / 45, 0, 1) : 0);
        setText(count, `👻 ${state.banked}/${state.ghostsTotal}`);
        count.setAttribute('aria-label', `${state.banked} of ${state.ghostsTotal} ghosts in the van`);
        goo.classList.toggle('is-on', (me_?.slimed ?? 0) > 0);

        const seconds = Math.ceil(state.clock);
        if (before && state.phase === 'ready' && seconds >= 1 && seconds <= 3 && Math.ceil(before.clock) !== seconds) sounds.play('tick');
        const text = bannerText(state);
        setText(banner, text);
        banner.hidden = text === '';
        if (state.phase !== 'play') toast.hidden = true;
        showBoard(state);
      },
      destroy() {
        cancelAnimationFrame(frame);
        resizer.disconnect();
        controls.destroy();
        stopTalking();
        sounds.stop();
        disposeAll(scene);
        renderer.dispose();
        renderer.forceContextLoss();
        wrap.remove();
      },
    };
  },
};
