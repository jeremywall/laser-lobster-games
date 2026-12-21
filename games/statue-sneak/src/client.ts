import * as THREE from 'three';
import type { ClientGame, Player } from '@lobster/game-sdk';
import { createControls } from './controls.ts';
import type { Press } from './controls.ts';
import { cuesFor } from './cues.ts';
import { lookTurn } from './gamepad.ts';
import { angleTo, BEAM_ANGLE, BEAM_RANGE, clamp, clearRun, inBeam, rooms, STAND_HEIGHT, tension } from './hall.ts';
import type { Spot } from './hall.ts';
import { createGuard, createLabel, createStatue, createTreasure } from './models.ts';
import type { PersonModel } from './models.ts';
import { createMusic } from './music.ts';
import { Self } from './self.ts';
import { GRAB_REACH, isLook, LOOKS, SHOVE_REACH, TICK_MS } from './shared.ts';
import type { Action, Look, PlayerView, State } from './shared.ts';
import { createSounds } from './sounds.ts';
import './style.css';
import { createCone, createHall, createRing, disposeAll, NIGHT } from './world.ts';

/** Friends are drawn slightly in the past, so there's always a next spot to glide to. */
const DELAY_MS = TICK_MS * 2;
/** The server ignores players who send too much, so space messages out. */
const SEND_EVERY_MS = 50;
const REPEAT_MS = 500;
/** A footstep every this many meters walked. */
const STEP_EVERY = 1.7;
/** Statues hear the guard's footsteps this close. */
const GUARD_EARSHOT = 16;
/** How bright the flashlight is. */
const TORCH = 24;
/** The guard hears statues scraping across the floor this close, louder the closer they are. */
const SCRAPE_EARSHOT = 9;
/** The chance that a footstep you can hear finds a creaky floorboard. */
const CREAK_CHANCE = 1 / 8;
/** The arrow to the treasure (or home with it) hides once you're this close. */
const POINTER_NEAR = 4;
const LOOK_KEY = 'statue-sneak-look';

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

/** One player's figure: a statue, or the guard when it's their turn, with a name over their head. */
function createActor(player: Player, isMe: boolean, scene: THREE.Scene) {
  const root = new THREE.Group();
  /** Statues are carved the first time each look is picked. */
  const statues = new Map<Look, PersonModel>();
  const guard = createGuard(player.color);
  const label = createLabel(isMe ? 'You' : player.name, player.color);
  label.position.y = 2.6;
  label.visible = !isMe;
  root.add(guard.group, label);
  const ring = createRing(player.color);
  scene.add(root, ring);

  let last: Spot | null = null;
  let stride = 0;
  let pace = 0;

  function statueOf(look: Look): PersonModel {
    let statue = statues.get(look);
    if (!statue) {
      statue = createStatue(player.color, look);
      statues.set(look, statue);
      root.add(statue.group);
    }
    return statue;
  }

  return {
    label,
    /** Returns how far they moved since the last frame. */
    show(at: Spot, view: PlayerView, home: Spot, dt: number, time: number): number {
      const moved = last ? Math.hypot(at.x - last.x, at.z - last.z) : 0;
      last = at;
      stride += moved;
      pace += ((moved / Math.max(dt, 0.001) > 1 ? 1 : 0) - pace) * (1 - Math.exp(-12 * dt));
      root.visible = true;
      root.position.set(at.x, 0, at.z);
      root.rotation.y = at.yaw;
      const model = view.guard ? guard : statueOf(view.look);
      guard.group.visible = view.guard;
      for (const statue of statues.values()) statue.group.visible = statue === model;
      model.pose({ stride, pace });
      // Just stopped: a quick wobble, while the beam can still catch them.
      root.rotation.z = !view.guard && view.moving && pace < 0.5 ? Math.sin(time * 45) * 0.07 : 0;
      // Just caught: a flicker while the beam can't catch them again.
      if (view.safe) root.visible = Math.sin(time * 30) > -0.3;
      ring.position.set(home.x, 0.16, home.z);
      ring.visible = !view.guard;
      return moved;
    },
    hide() {
      root.visible = false;
      ring.visible = false;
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
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;

    const wrap = el('ss', root);
    renderer.domElement.className = 'ss-canvas';
    wrap.append(renderer.domElement);

    // --- The scene ---

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(NIGHT);
    const camera = new THREE.PerspectiveCamera(60, 1, 0.3, 300);
    let baseFov = 60;
    const hall = createHall();
    scene.add(hall.group);
    let darkFor: boolean | null = null;

    const actors = new Map(players.map((p) => [p.id, createActor(p, p.id === me, scene)]));
    const treasure = createTreasure();
    scene.add(treasure);

    // The flashlight: a spotlight that casts shadows behind pillars, and a faint cone you can see.
    const torch = new THREE.SpotLight(0xfff2c8, TORCH, BEAM_RANGE + 2, BEAM_ANGLE, 0.3, 1);
    torch.castShadow = true;
    torch.shadow.mapSize.set(modest ? 512 : 1024, modest ? 512 : 1024);
    torch.shadow.camera.near = 0.3;
    torch.shadow.camera.far = BEAM_RANGE + 2;
    torch.shadow.bias = -0.002;
    scene.add(torch, torch.target);
    const cone = createCone();
    scene.add(cone.mesh);

    // --- Words and buttons on top ---

    const infoOf = new Map(players.map((p) => [p.id, p]));
    const nameOf = (id: string) => (id === me ? 'You' : infoOf.get(id)?.name ?? 'Someone');

    const top = el('ss-top', wrap);
    const chipList = el('ss-chips', top);
    const chips = new Map(players.map((p) => {
      const chip = el(`ss-chip${p.id === me ? ' is-me' : ''}`, chipList);
      chip.style.setProperty('--player', p.color);
      const role = el('ss-chip-role', chip, 'span');
      el('ss-chip-name', chip, 'span').textContent = nameOf(p.id);
      const score = el('ss-chip-score', chip, 'span');
      // Voice chat (beta): a 🗣️ on the chip while they talk.
      const talk = el('ss-chip-talk', chip, 'span');
      talk.textContent = '🗣️';
      talk.setAttribute('role', 'img');
      talk.setAttribute('aria-label', 'Talking');
      talk.hidden = true;
      return [p.id, { chip, role, score, talk }] as const;
    }));
    const stopTalking = voice.onSpeaking((speaking) => {
      for (const [id, { talk }] of chips) talk.hidden = !speaking.has(id);
    });
    const side = el('ss-side', top);
    const roundLabel = el('ss-round', side);
    const clockLabel = el('ss-clock', side);
    const glow = el('ss-glow', wrap);
    // Shows which way the treasure is (or home, once you have it), round the edge if it's off screen.
    const pointer = el('ss-pointer', wrap);
    pointer.setAttribute('aria-hidden', 'true');
    const banner = el('ss-banner', wrap);
    banner.setAttribute('role', 'status');
    const board = el('ss-board', wrap);
    const boardTitle = el('ss-board-title', board);
    const boardNote = el('ss-board-note', board);
    const boardList = el('ss-board-list', board, 'ol');
    const bottom = el('ss-bottom', wrap);
    const help = el('ss-help', bottom);
    const buttons = el('ss-buttons', bottom);

    function button(press: Press, key: string, text: string) {
      const node = el('ss-button', buttons, 'button') as HTMLButtonElement;
      const label = el('ss-label', node, 'span');
      label.textContent = text;
      el('ss-key', node, 'span').textContent = key;
      // Act on touch, not on release, and leave the keyboard with the game.
      node.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        onPress(press);
      });
      node.addEventListener('mousedown', (e) => e.preventDefault());
      node.addEventListener('click', (e) => { if (e.detail === 0) onPress(press); });
      return { node, label };
    }
    const grabButton = button('grab', 'E', 'Grab');
    const actButton = button('act', 'F', 'Shove');

    // Which statue to be, picked between rounds and remembered on this device for next time.
    const looks = el('ss-looks', bottom);
    looks.setAttribute('role', 'group');
    looks.setAttribute('aria-label', 'Pick your statue');
    const looksTitle = el('ss-looks-title', looks);
    const lookButtons = LOOKS.map((look) => {
      const node = el('ss-look', looks, 'button') as HTMLButtonElement;
      el('ss-look-emoji', node, 'span').textContent = look.emoji;
      el('ss-look-name', node, 'span').textContent = look.name;
      node.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        pickLook(look.id);
      });
      node.addEventListener('mousedown', (e) => e.preventDefault());
      node.addEventListener('click', (e) => { if (e.detail === 0) pickLook(look.id); });
      return { id: look.id, node };
    });
    let saved: string | null = null;
    try { saved = localStorage.getItem(LOOK_KEY); } catch { /* Private browsing. */ }

    // --- What we know ---

    const sound = audio();
    const sounds = createSounds(sound);
    const music = createMusic(sound);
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
    let guardWalked = 0;
    /** How far each other statue has scraped along since the guard last heard it. */
    const scraped = new Map<string, number>();

    /** `pitch` tips the camera behind you. */
    const view = { yaw: 0, pitch: 0.42, touchedAt: -9999 };
    const eye = new THREE.Vector3();

    const mine = () => latest?.players.find((p) => p.id === me);
    const amGuard = () => latest?.guard === me;
    const canMove = () => latest?.phase === 'play' && !!self;

    /** The look we've asked for, until the server has it. */
    let picked: Look | null = null;
    const canPick = () => latest?.phase === 'ready' || (latest?.phase === 'scores' && latest.round < latest.rounds);
    function pickLook(look: Look) {
      if (!canPick() || look === (picked ?? mine()?.look)) return;
      picked = look;
      send({ look });
      sounds.play('pick');
      showLooks();
      try { localStorage.setItem(LOOK_KEY, look); } catch { /* Private browsing. */ }
    }
    function showLooks() {
      const picking = canPick();
      looks.hidden = !picking;
      buttons.hidden = picking || latest?.phase === 'over';
      if (!picking) return;
      looks.classList.toggle('is-beside', latest?.phase === 'scores');
      setText(looksTitle, controls.pad ? 'Pick your statue (△: next)' : touch ? 'Pick your statue' : 'Pick your statue (Q: next)');
      const mineNow = picked ?? mine()?.look;
      for (const { id, node } of lookButtons) node.setAttribute('aria-pressed', String(id === mineNow));
    }

    function onPress(press: Press) {
      if (press === 'look') {
        const now = LOOKS.findIndex((l) => l.id === (picked ?? mine()?.look));
        pickLook(LOOKS[(now + 1) % LOOKS.length]!.id);
        return;
      }
      if (!canMove()) return;
      if (press === 'grab' && !amGuard()) send({ press });
      if (press === 'act') {
        if (amGuard()) send({ press: 'light' });
        else if ((mine()?.cooldown ?? 0) === 0) send({ press: 'shove' });
      }
    }
    const controls = createControls(wrap, el('ss-stick', wrap), onPress, (dx, dy) => {
      view.yaw -= dx * 0.006;
      view.pitch = clamp(view.pitch + dy * 0.004, 0.06, 1.2);
      view.touchedAt = performance.now();
    });

    /** A controller's right stick looks around, like dragging: up looks up. */
    function lookWithPad(dt: number, now: number) {
      const [x, y] = controls.look;
      if (x === 0 && y === 0) return;
      const [yaw, pitch] = lookTurn(controls.look, dt);
      view.yaw += yaw;
      view.pitch = clamp(view.pitch + pitch, 0.06, 1.2);
      view.touchedAt = now;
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
    let sentAt = 0;
    let n = 0;
    const sentTimes = new Map<number, number>();
    /** How old the server's answers are, in milliseconds. */
    let lag = 80;

    function sendMove(move: [number, number], now: number) {
      if (!latest || latest.phase !== 'play') return;
      const aim = Math.atan2(Math.sin(view.yaw), Math.cos(view.yaw));
      const turned = amGuard() && Math.abs(angleTo(sentAim, aim)) > 0.02;
      const changed = turned || Math.hypot(move[0] - sent[0], move[1] - sent[1]) > 0.04;
      const moving = move[0] !== 0 || move[1] !== 0;
      if (now - sentAt < (changed ? SEND_EVERY_MS : moving ? REPEAT_MS : Infinity)) return;
      sent = move;
      sentAim = aim;
      sentAt = now;
      sentTimes.set(++n, now);
      send({ move, aim, n });
    }

    function timeAnswer(seen: number, now: number) {
      const at = sentTimes.get(seen);
      if (at === undefined) return;
      lag += (Math.min(600, now - at) - lag) * 0.15;
      for (const key of sentTimes.keys()) if (key <= seen) sentTimes.delete(key);
    }

    /** A creaky floorboard, now and then. */
    function creak(loud: number) {
      if (Math.random() < CREAK_CHANCE) sounds.play('creak', loud);
    }

    // --- Working out where things are right now ---

    const roomOf = (state: State) => rooms.find((r) => r.id === state.room) ?? rooms[0]!;
    const homeOf = (state: State, p: PlayerView) => roomOf(state).pedestals[p.pedestal]!;

    /** The two states either side of `when`. Past the newest, carry on in a straight line for up to a tick. */
    function around(when: number) {
      let i = history.findIndex((h) => h.at >= when);
      if (i === -1) i = history.length - 1;
      const b = history[i]!;
      const a = history[i - 1] ?? b;
      const gap = b.at - a.at;
      return { a: a.state, b: b.state, t: gap > 0 ? clamp((when - a.at) / gap, 0, 1 + TICK_MS / gap) : 1 };
    }

    function friendAt(id: string, moment: ReturnType<typeof around>, now: PlayerView): Spot {
      const b = moment.b.players.find((p) => p.id === id) ?? now;
      const a = moment.a.players.find((p) => p.id === id) ?? b;
      // Being sent home is a sudden jump that a straight line would overshoot.
      const smooth = Math.hypot(b.x - a.x, b.z - a.z) < 2;
      const t = smooth ? moment.t : 1;
      return { x: mix(a.x, b.x, t), z: mix(a.z, b.z, t), yaw: mixAngle(a.yaw, b.yaw, t) };
    }

    function moveCamera(dt: number, now: number, moving: boolean) {
      if (now - view.touchedAt > 1200 && self && !amGuard() && moving) {
        // Swing round gently behind a walking statue, but not when walking toward the camera.
        view.yaw += Math.sin(angleTo(view.yaw, self.body.yaw)) * 1.5 * dt;
      }
      const distance = 7.5;
      const headY = 1.9;
      const out = Math.cos(view.pitch) * distance;
      const x = shown.x - Math.sin(view.yaw) * out;
      const z = shown.z - Math.cos(view.yaw) * out;
      const y = headY + Math.sin(view.pitch) * distance;
      // Come closer instead of going through a wall or a pillar.
      const t = Math.max(0.12, clearRun(shown.x, shown.z, x, z, mix(headY, y, 0.5)) - 0.03);
      eye.set(mix(shown.x, x, t), mix(headY, y, t), mix(shown.z, z, t));
      camera.position.copy(eye);
      camera.lookAt(shown.x, headY, shown.z);
    }

    const spotOnScreen = new THREE.Vector3();
    /** Points to the treasure, or to your pedestal while you carry it. The guard isn't shown who has it. */
    function pointTheWay(state: State) {
      const carrier = state.treasure.carrier;
      const guarding = state.guard === me;
      const home = carrier === me ? homeOf(state, mine()!) : null;
      const to = home ?? (guarding ? state.treasure : carrier ? state.players.find((p) => p.id === carrier) : state.treasure);
      const far = to ? Math.hypot(to.x - shown.x, to.z - shown.z) : 0;
      pointer.hidden = !to || state.phase !== 'play' || (guarding && carrier !== null) || far < POINTER_NEAR;
      if (pointer.hidden || !to) return;
      setText(pointer, home ? '🏠' : '💎');
      const { clientWidth: width, clientHeight: height } = wrap;
      spotOnScreen.set(to.x, 2.4, to.z).applyMatrix4(camera.matrixWorldInverse);
      const behind = spotOnScreen.z > -0.1;
      spotOnScreen.applyMatrix4(camera.projectionMatrix);
      // Behind the camera everything comes out back to front, so flip it and send it to the edge.
      const x = behind ? -Math.sign(spotOnScreen.x || 1) * 9 : spotOnScreen.x;
      const y = behind ? -0.3 : spotOnScreen.y;
      pointer.style.translate = `${clamp((x + 1) / 2 * width, 34, width - 34)}px ${clamp((1 - y) / 2 * height, 90, Math.max(90, height - 130))}px`;
    }

    // --- Every frame ---

    let shownRoom: State['room'] | null = null;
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
      controls.poll();
      const me_ = mine();
      if (!latest || !me_) return;
      if (elapsed < 0.5) easeOff(elapsed);
      const state = latest;
      const guarding = state.guard === me;
      if (darkFor !== guarding) {
        darkFor = guarding;
        hall.setDark(guarding, scene);
      }

      if (shownRoom !== state.room) {
        shownRoom = state.room;
        hall.setRoom(roomOf(state));
      }

      const moment = around(playback(now));
      while (history.length > 3 && history[1]!.at < playback(now)) history.shift();

      lookWithPad(dt, now);
      const move = wantedMove();
      sendMove(move, now);
      const carrying = state.treasure.carrier === me;
      const aim = guarding ? view.yaw : null;
      // Catch up in small steps, so a slow device still hits the same walls.
      if (self && canMove()) {
        for (let left = Math.min(0.25, elapsed); left > 1e-4; left -= 0.05) self.step(move, Math.min(0.05, left), now, carrying, aim);
      } else if (self && guarding) {
        self.body.yaw = view.yaw;
      }
      const target = self ? self.body : friendAt(me, moment, me_);
      const fade = Math.exp(-9 * dt);
      slack = { x: slack.x * fade, z: slack.z * fade, yaw: slack.yaw * fade };
      shown = { x: target.x + slack.x, z: target.z + slack.z, yaw: target.yaw + slack.yaw };
      if (!hasShown) view.yaw = shown.yaw;
      hasShown = true;

      // Where everyone is, and the flashlight.
      const time = now / 1000;
      const spots = new Map<string, Spot>();
      for (const p of state.players) spots.set(p.id, p.id === me ? shown : friendAt(p.id, moment, p));
      const guardSpot = spots.get(state.guard);
      const light = guardSpot && { x: guardSpot.x, z: guardSpot.z, aim: state.guard === me ? view.yaw : guardSpot.yaw };

      for (const [id, actor] of actors) {
        const p = state.players.find((player) => player.id === id);
        const at = spots.get(id);
        if (!p || !at) {
          actor.hide();
          continue;
        }
        const moved = actor.show(at, p, homeOf(state, p), dt, time);
        // In the dark the guard can't read name tags: only those the beam is on.
        actor.label.visible = id !== me && (!guarding || p.guard || (!!light && state.light && inBeam(light, at.x, at.z)));
        if (state.phase !== 'play') continue;
        if (id === me) {
          walked += moved;
          if (walked > STEP_EVERY) {
            walked = 0;
            sounds.play(guarding ? 'guardStep' : 'step');
            creak(1);
          }
        } else if (guarding && !p.guard) {
          // A statue moving near the guard scrapes on the floor, quietly.
          const close = Math.hypot(at.x - shown.x, at.z - shown.z);
          const total = (scraped.get(id) ?? 0) + moved;
          scraped.set(id, total > STEP_EVERY ? 0 : total);
          if (total > STEP_EVERY && close < SCRAPE_EARSHOT) {
            sounds.play('scrape', 1 - close / SCRAPE_EARSHOT);
            creak(1 - close / SCRAPE_EARSHOT);
          }
        } else if (p.guard && !guarding) {
          guardWalked += moved;
          if (guardWalked > STEP_EVERY * 1.1) {
            guardWalked = 0;
            const close = Math.hypot(at.x - shown.x, at.z - shown.z);
            if (close < GUARD_EARSHOT) {
              sounds.play('guardStep');
              creak(1 - close / GUARD_EARSHOT);
            }
          }
        }
      }

      const lit = !!light && state.light && state.phase === 'play';
      torch.visible = cone.mesh.visible = lit;
      if (light) {
        const sin = Math.sin(light.aim);
        const cos = Math.cos(light.aim);
        torch.position.set(light.x + sin * 0.5, 1.3, light.z + cos * 0.5);
        torch.target.position.set(light.x + sin * BEAM_RANGE, 0, light.z + cos * BEAM_RANGE);
        if (lit) cone.point(light.x, 1.3, light.z, light.aim);
      }
      // A statue standing in the light gets a warning: freeze!
      const inLight = lit && !guarding && !me_.safe && inBeam(light!, shown.x, shown.z);
      glow.classList.toggle('is-lit', inLight);
      // The guard's music stays calm, and so does everyone's while the light is off: it gives nothing away.
      music.update(state.phase !== 'over', lit && !guarding ? tension(light!, shown.x, shown.z) : 0, elapsed);

      // The treasure: on its stand, on the floor, held up by whoever carries it, or on the thief's pedestal.
      const carrier = state.treasure.carrier && spots.get(state.treasure.carrier);
      if (carrier) treasure.position.set(carrier.x, 2.25, carrier.z);
      else treasure.position.set(state.treasure.x, state.treasure.home ? STAND_HEIGHT : state.ending === 'stolen' ? 0.15 : 0, state.treasure.z);
      treasure.rotation.y = time * 1.5;

      moveCamera(dt, now, move[0] !== 0 || move[1] !== 0);
      pointTheWay(state);
      updateButtons(state, inLight, spots);
      if (canPick()) showLooks();
      renderer.render(scene, camera);
    });

    const resizer = new ResizeObserver(() => {
      const { clientWidth: width, clientHeight: height } = wrap;
      if (!width || !height) return;
      renderer.setSize(width, height, false);
      camera.aspect = width / height;
      baseFov = width < height ? 74 : 60;
      camera.fov = baseFov;
      camera.updateProjectionMatrix();
    });
    resizer.observe(wrap);

    // --- Words ---

    const touch = window.matchMedia('(pointer: coarse)').matches;

    function nearTreasure(state: State): boolean {
      return state.treasure.carrier === null && Math.hypot(state.treasure.x - shown.x, state.treasure.z - shown.z) < GRAB_REACH;
    }

    /** Whether another statue is close enough to shove. */
    function shoveable(state: State, spots: Map<string, Spot>): boolean {
      return state.players.some((p) => {
        const at = spots.get(p.id);
        return p.id !== me && !p.guard && !!at && Math.hypot(at.x - shown.x, at.z - shown.z) <= SHOVE_REACH;
      });
    }

    function updateButtons(state: State, inLight: boolean, spots: Map<string, Spot>) {
      const guarding = state.guard === me;
      const carrying = state.treasure.carrier === me;
      const near = nearTreasure(state);
      grabButton.node.hidden = guarding;
      grabButton.node.disabled = !canMove() || !(carrying || near);
      grabButton.node.classList.toggle('is-ready', canMove() && near);
      setText(grabButton.label, carrying ? 'Drop' : 'Grab');
      // The same button shoves for a statue and switches the flashlight for the guard.
      const cooldown = Math.ceil(mine()?.cooldown ?? 0);
      const canShove = !guarding && canMove() && cooldown === 0 && shoveable(state, spots);
      actButton.node.disabled = !canMove() || (!guarding && cooldown > 0);
      actButton.node.classList.toggle('is-ready', canShove);
      actButton.node.classList.toggle('is-off', guarding && !state.light);
      setText(actButton.label, guarding ? (state.light ? 'Light off' : 'Light on') : cooldown > 0 ? `Shove ${cooldown}` : 'Shove');
      const text = helpText(state, near, carrying, inLight, canShove);
      setText(help, text);
      help.hidden = text === '';
    }

    function helpText(state: State, near: boolean, carrying: boolean, inLight: boolean, canShove: boolean): string {
      if (state.phase !== 'play') return '';
      const pad = controls.pad;
      if (state.guard === me) {
        if (!state.light) return pad ? 'Your flashlight is off. Press R2 to switch it on.' : touch ? 'Your flashlight is off. Tap Light on to switch it on.' : 'Your flashlight is off. Press F or click to switch it on.';
        if (state.clock < 105 && state.clock >= 100) return pad ? 'Press R2 to switch your flashlight off and fool the statues.' : touch ? 'Tap Light off to switch your flashlight off and fool the statues.' : 'Press F or click to switch your flashlight off and fool the statues.';
        if (state.clock < 110) return '';
        if (pad) return 'Point your flashlight with the right stick. Catch any statue that moves in the light!';
        return touch
          ? 'Drag to point your flashlight. Catch any statue that moves in the light!'
          : 'Drag the mouse to point your flashlight. Catch any statue that moves in the light!';
      }
      if (inLight) return 'You’re in the light! Freeze!';
      if (near) return pad ? 'Press □ to grab the treasure!' : touch ? 'Tap Grab to take the treasure!' : 'Press E to grab the treasure!';
      if (carrying) return 'Follow the 🏠 back to your pedestal (the ring in your color)!';
      if (canShove) return pad ? 'Press R2 to shove them into the light!' : touch ? 'Tap Shove to push them into the light!' : 'Press F or click to shove them into the light!';
      if (state.clock < 110) return '';
      if (pad) return 'Follow the 💎 to the treasure. Left stick moves, right stick looks. Freeze in the light!';
      return touch
        ? 'Follow the 💎 to the treasure. Left thumb moves. Freeze in the light!'
        : 'Follow the 💎 to the treasure with WASD or the arrows. Freeze in the light!';
    }

    function bannerText(state: State): string {
      if (state.phase === 'ready') {
        const who = state.guard === me ? 'You’re the guard!' : `${nameOf(state.guard)} is the guard!`;
        return `Round ${state.round} of ${state.rounds}\n${who}\nThe treasure is in the ${roomOf(state).name}.`;
      }
      return '';
    }

    function showBoard(state: State) {
      board.hidden = state.phase !== 'scores' && state.phase !== 'over';
      if (board.hidden) return;
      if (state.phase === 'over') {
        const names = state.winners.map(nameOf);
        setText(boardTitle, state.winners.includes(me)
          ? (names.length > 1 ? 'You tied for the win!' : 'You win!')
          : names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names.at(-1)} tie!` : `${names[0] ?? 'Nobody'} wins!`);
        setText(boardNote, 'Final scores');
      } else {
        const guard = nameOf(state.guard);
        setText(boardTitle, state.ending === 'stolen'
          ? `${state.thief === me ? 'You' : nameOf(state.thief ?? '')} stole the treasure!`
          : state.ending === 'safe' ? 'The treasure is safe!' : 'The guard left.');
        const caught = state.catches === 1 ? '1 statue' : `${state.catches} statues`;
        setText(boardNote, `${guard === 'You' ? 'You' : guard} caught ${caught}. Round ${state.round} of ${state.rounds}.`);
      }
      const rows = state.players
        .map((p) => ({ id: p.id, score: state.scores[p.id] ?? 0, gained: state.gained[p.id] ?? 0 }))
        .sort((a, b) => b.score - a.score);
      const html = rows.map((r) => `${r.id}:${r.score}:${r.gained}`).join('|');
      if (boardList.dataset.rows === html) return;
      boardList.dataset.rows = html;
      boardList.replaceChildren(...rows.map((r) => {
        const li = document.createElement('li');
        li.style.setProperty('--player', infoOf.get(r.id)?.color ?? '#fff');
        if (r.id === me) li.className = 'is-me';
        el('ss-row-name', li, 'span').textContent = nameOf(r.id);
        el('ss-row-gained', li, 'span').textContent = r.gained > 0 && state.phase === 'scores' ? `+${r.gained}` : '';
        el('ss-row-score', li, 'span').textContent = String(r.score);
        return li;
      }));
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
        if (before) for (const cue of cuesFor(before, state, me)) sounds.play(cue);

        const me_ = state.players.find((p) => p.id === me);
        if (me_) {
          timeAnswer(me_.seen, now);
          // Start as the statue you were last time.
          if (!before && isLook(saved) && saved !== me_.look) {
            picked = saved;
            send({ look: saved });
          }
          if (me_.look === picked || state.phase === 'play') picked = null;
          const old = before?.players.find((p) => p.id === me);
          const jumped = !self || state.phase !== 'play' || before?.phase !== 'play' || (old && me_.caught > old.caught);
          if (jumped) {
            // Placed by the server: at the start of a round, or sent home after being caught.
            if (self) self.reset(me_);
            else self = new Self(me_);
            slack = { x: 0, z: 0, yaw: 0 };
            if (state.phase === 'ready' && before?.phase !== 'ready') view.yaw = me_.yaw;
          } else if (self) {
            const { x, z, yaw } = self.body;
            if (self.correct(me_, now - lag)) {
              slack.x += x - self.body.x;
              slack.z += z - self.body.z;
              slack.yaw += angleTo(self.body.yaw, yaw);
            } else {
              self.reset(me_);
              slack = { x: 0, z: 0, yaw: 0 };
            }
          }
        } else {
          self = null;
        }

        for (const [id, { chip, role, score }] of chips) {
          const p = state.players.find((player) => player.id === id);
          chip.classList.toggle('is-gone', !p);
          chip.classList.toggle('is-guard', id === state.guard);
          setText(role, !p ? '–' : id === state.guard ? '🔦' : state.treasure.carrier === id ? '💎' : LOOKS.find((l) => l.id === p.look)?.emoji ?? '🗿');
          setText(score, String(state.scores[id] ?? 0));
        }
        const seconds = Math.ceil(state.clock);
        const counting = state.phase === 'ready' ? seconds <= 3 : state.phase === 'play' && seconds <= 5;
        if (before && counting && seconds >= 1 && (before.phase !== state.phase || Math.ceil(before.clock) !== seconds)) {
          sounds.play('tick');
        }
        clockLabel.hidden = state.phase !== 'play';
        clockLabel.classList.toggle('is-low', seconds <= 10);
        setText(clockLabel, `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`);
        setText(roundLabel, `Round ${state.round} of ${state.rounds}`);
        roundLabel.hidden = state.phase === 'over';
        const text = bannerText(state);
        setText(banner, text);
        banner.hidden = text === '';
        showBoard(state);
        showLooks();
      },
      destroy() {
        cancelAnimationFrame(frame);
        resizer.disconnect();
        controls.destroy();
        stopTalking();
        music.stop();
        disposeAll(scene);
        renderer.dispose();
        renderer.forceContextLoss();
        wrap.remove();
      },
    };
  },
};
