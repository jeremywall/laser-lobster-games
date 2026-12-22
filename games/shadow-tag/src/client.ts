import * as THREE from 'three';
import type { ClientGame, Player } from '@lobster/game-sdk';
import { createControls } from './controls.ts';
import { cuesFor } from './cues.ts';
import { createLabel, createPerson, createPowerUp, POWERS, sizeLabel } from './models.ts';
import { createMusic } from './music.ts';
import { angleTo, clamp, places } from './places.ts';
import type { Spot } from './places.ts';
import { speedWith } from './physics.ts';
import { Self } from './self.ts';
import { TICK_MS } from './shared.ts';
import type { Action, PlayerView, PowerKind, State } from './shared.ts';
import { createSounds } from './sounds.ts';
import { css, skyAt } from './sky.ts';
import './style.css';
import { inShade, playerShadow, shadeAt, sunAt } from './sun.ts';
import type { Shape, Sun } from './sun.ts';
import { EARLY_PRESS, HOP_SECONDS, POWER_SECONDS, SHADE_SECONDS, STOMP_WAIT, SUN_SECONDS } from './tuning.ts';
import { createView } from './view.ts';
import { createPuffs, createShadow, createWorld, disposeAll } from './world.ts';

/** Friends are drawn slightly in the past, so there's always a next spot to glide to. */
const DELAY_MS = TICK_MS * 2;
/** The server ignores players who send too much, so space messages out. */
const SEND_EVERY_MS = 50;
const REPEAT_MS = 500;
/** How long the "how to play" help stays up in the first round, in seconds. */
const HELP_SECONDS = 14;
/** How tall the controls at the bottom are, in pixels. */
const BOTTOM_ROOM = 76;
/** How long a "+1" floats for, in seconds. */
const POINTS_LAST = 1.1;
/** A power-up flickers for this long before it wears off, in seconds. */
const FLICKER = 1.5;

type Pose = Spot & { yaw: number };

/** What the help line says while you're using each power-up. */
const POWER_HELP: Record<PowerKind, string> = {
  umbrella: 'Umbrella: nobody can stomp your shadow!',
  stretch: 'Stretch: everyone else’s shadow is huge. Go and stomp!',
  shoes: 'Speedy shoes: run!',
};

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

/** One player's figure, their name over their head, and their shadow. */
function createActor(player: Player, isMe: boolean, scene: THREE.Scene) {
  const person = createPerson(player.color);
  const label = createLabel(isMe ? 'You' : player.name, player.color);
  person.group.add(label);
  const shadow = createShadow(isMe ? player.color : null);
  scene.add(person.group, shadow.group);
  let last: Spot | null = null;
  let stride = 0;
  let pace = 0;
  return {
    label,
    /** The stomps and stumbles already shown, so each is only shown once. */
    seen: null as { stomps: number; score: number; powered: boolean } | null,
    show(at: Pose, hop: number, hidden: boolean, inTheShade: boolean, grown: number, view: PlayerView, sun: Sun, dt: number, time: number) {
      const moved = last ? Math.hypot(at.x - last.x, at.z - last.z) : 0;
      last = { x: at.x, z: at.z };
      stride += moved;
      pace += ((moved / Math.max(dt, 0.001) > 1 ? 1 : 0) - pace) * (1 - Math.exp(-14 * dt));
      person.group.visible = shadow.group.visible = true;
      person.group.position.set(at.x, 0, at.z);
      person.group.rotation.y = at.yaw;
      const power = view.power && (view.power.left > FLICKER || Math.sin(time * 26) > -0.3) ? view.power.kind : null;
      label.position.y = (view.power?.kind === 'umbrella' ? 3.25 : 2.55) + hop;
      person.pose({ stride, pace, hop, stumbling: view.stumbling, safe: view.safe, power, time });
      shadow.show(playerShadow(at, sun, grown), { hidden, glowing: inTheShade && view.usedUp && !hidden, safe: view.safe }, dt, time);
    },
    hide() {
      person.group.visible = shadow.group.visible = false;
    },
  };
}

/** The little sun at the top of the screen, crossing the sky as the day goes by. */
function createDayDial(parent: HTMLElement) {
  const dial = el('st-day', parent);
  dial.innerHTML = '<svg viewBox="0 0 100 52" aria-hidden="true"><path class="st-sky" d="M8 46a42 42 0 0 1 84 0z"/>'
    + '<path class="st-arc" d="M12 46a38 38 0 0 1 76 0"/><path class="st-land" d="M4 46h92"/><circle class="st-sun" r="8"/>'
    + '<path class="st-cloud" d="M-10 7a6 6 0 0 1-1-12a9 9 0 0 1 16-3a7 7 0 0 1 8 7a4 4 0 0 1 0 8z"/></svg>';
  const sky = dial.querySelector<SVGElement>('.st-sky')!;
  const sun = dial.querySelector('.st-sun')!;
  const cloudShape = dial.querySelector<SVGElement>('.st-cloud')!;
  return (day: number, cloud: State['cloud']) => {
    const turn = Math.PI * (1 - day);
    const x = 50 + Math.cos(turn) * 38;
    const y = 46 - Math.sin(turn) * 38;
    sun.setAttribute('cx', x.toFixed(1));
    sun.setAttribute('cy', y.toFixed(1));
    sky.style.fill = css(skyAt(day).dial);
    cloudShape.style.display = cloud ? '' : 'none';
    // It slides over the sun in the warning.
    if (cloud) cloudShape.setAttribute('transform', `translate(${(x - cloud.wait * 9).toFixed(1)} ${y.toFixed(1)})`);
  };
}

export const game: ClientGame<State, Action> = {
  mount({ root, me, players, send, audio, voice }) {
    // First, because it throws if this device can't do 3D.
    const modest = /\bCrOS\b/.test(navigator.userAgent) || (navigator.hardwareConcurrency || 8) <= 2;
    const renderer = new THREE.WebGLRenderer({ antialias: !modest, stencil: true, powerPreference: 'high-performance' });
    let sharpness = Math.min(modest ? 1.25 : 2, window.devicePixelRatio || 1);
    renderer.setPixelRatio(sharpness);

    const wrap = el('st', root);
    renderer.domElement.className = 'st-canvas';
    wrap.append(renderer.domElement);

    // --- The scene ---

    const scene = new THREE.Scene();
    const view = createView();
    const { camera } = view;
    const world = createWorld(scene);
    const puffs = createPuffs(scene);
    const powerUp = createPowerUp();
    scene.add(powerUp.group);
    const actors = new Map(players.map((p) => [p.id, createActor(p, p.id === me, scene)]));
    /** The "+1"s and power-up names floating up from people who just scored or took one. */
    let points: { label: THREE.Sprite; age: number }[] = [];

    // --- Words and buttons on top ---

    const infoOf = new Map(players.map((p) => [p.id, p]));
    const nameOf = (id: string) => (id === me ? 'You' : infoOf.get(id)?.name ?? 'Someone');

    const top = el('st-top', wrap);
    const chipList = el('st-chips', top);
    const chips = new Map(players.map((p) => {
      const chip = el(`st-chip${p.id === me ? ' is-me' : ''}`, chipList);
      chip.style.setProperty('--player', p.color);
      el('st-chip-name', chip, 'span').textContent = nameOf(p.id);
      const score = el('st-chip-score', chip, 'span');
      // Voice chat: a 🗣️ on the chip while they talk.
      const talk = el('st-chip-talk', chip, 'span');
      talk.textContent = '🗣️';
      talk.setAttribute('role', 'img');
      talk.setAttribute('aria-label', 'Talking');
      talk.hidden = true;
      // The power-up they're using.
      const power = el('st-chip-power', chip, 'span');
      power.hidden = true;
      return [p.id, { chip, score, talk, power }] as const;
    }));
    const stopTalking = voice.onSpeaking((speaking) => {
      for (const [id, { talk }] of chips) talk.hidden = !speaking.has(id);
    });
    const side = el('st-side', top);
    const setDial = createDayDial(side);
    const clockLabel = el('st-clock', side);
    const roundLabel = el('st-round', side);

    /** Your power-up and your shade time, by your own player while you're using them. */
    const tag = el('st-tag', wrap);
    tag.setAttribute('aria-hidden', 'true');
    const powerTag = el('st-tag-power', tag);
    const powerText = el('st-tag-text', powerTag);
    const powerFill = el('st-fill', el('st-bar', powerTag));
    const shadeTag = el('st-tag-shade', tag);
    const tagText = el('st-tag-text', shadeTag);
    const tagFill = el('st-fill', el('st-bar', shadeTag));

    const banner = el('st-banner', wrap);
    banner.setAttribute('role', 'status');
    const board = el('st-board', wrap);
    const boardTitle = el('st-board-title', board);
    const boardNote = el('st-board-note', board);
    const boardList = el('st-board-list', board, 'ol');

    const bottom = el('st-bottom', wrap);
    const shadeBox = el('st-shade', bottom);
    const shadeText = el('st-shade-text', shadeBox);
    const shadeFill = el('st-fill', el('st-bar', shadeBox));
    const help = el('st-help', bottom);
    const stompButton = el('st-button', bottom, 'button') as HTMLButtonElement;
    el('st-label', stompButton, 'span').textContent = 'Stomp';
    el('st-key', stompButton, 'span').textContent = 'Space';
    // Act on touch, not on release, and leave the keyboard with the game.
    stompButton.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      askStomp();
    });
    stompButton.addEventListener('mousedown', (e) => e.preventDefault());
    stompButton.addEventListener('click', (e) => { if (e.detail === 0) askStomp(); });

    // --- What we know ---

    const sound = audio();
    const sounds = createSounds(sound);
    const music = createMusic(sound);
    const touch = window.matchMedia('(pointer: coarse)').matches;
    let latest: State | null = null;
    /** Recent states, oldest first, each at its time on the server's clock. */
    let history: { at: number; state: State }[] = [];
    /** Our clock minus the server's, worked out from the earliest arrivals. */
    let offset = 0;
    const playback = (now: number) => now - offset - DELAY_MS;
    let self: Self | null = null;
    /** Where we were last drawn, and how far that is from where we should be. */
    let shown: Pose = { x: 0, z: 0, yaw: 0 };
    let slack: Pose = { x: 0, z: 0, yaw: 0 };

    const mine = () => latest?.players.find((p) => p.id === me);
    const canMove = () => latest?.phase === 'play' && !!self && !mine()?.stumbling;

    // --- Your own stomp, shown straight away ---

    let askedAt = -Infinity;
    /** When the stomp we're in the middle of started, or null. */
    let hopAt: number | null = null;
    let readyAt = 0;

    function askStomp() {
      askedAt = performance.now();
    }
    function updateStomp(now: number) {
      if (!canMove()) {
        hopAt = null;
        return;
      }
      if (hopAt !== null && now - hopAt >= HOP_SECONDS * 1000) {
        hopAt = null;
        sounds.play('stomp');
        puffs.add(shown, false);
      }
      // A press a moment too early waits its turn.
      if (hopAt === null && now >= readyAt && now - askedAt <= EARLY_PRESS * 1000) {
        askedAt = -Infinity;
        hopAt = now;
        readyAt = now + STOMP_WAIT * 1000;
        send({ stomp: playback(now) });
      }
    }

    const controls = createControls(wrap, el('st-stick', wrap), askStomp);

    /** Which way the controls point across the ground. */
    const wantedMove = (): [number, number] => (latest?.phase === 'play' ? view.ground(controls.stick) : [0, 0]);

    // --- Telling the server, and timing its answers ---

    let sent: [number, number] = [0, 0];
    let sentAt = 0;
    let n = 0;
    const sentTimes = new Map<number, number>();
    /** How old the server's answers are, in milliseconds. */
    let lag = 80;

    function sendMove(move: [number, number], now: number) {
      if (latest?.phase !== 'play') return;
      const changed = Math.hypot(move[0] - sent[0], move[1] - sent[1]) > 0.04;
      const moving = move[0] !== 0 || move[1] !== 0;
      if (now - sentAt < (changed ? SEND_EVERY_MS : moving ? REPEAT_MS : Infinity)) return;
      sent = move;
      sentAt = now;
      sentTimes.set(++n, now);
      send({ move, n });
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

    /** Someone else, as they were at that moment. */
    function friendAt(id: string, moment: ReturnType<typeof around>, now: PlayerView) {
      const b = moment.b.players.find((p) => p.id === id) ?? now;
      const a = moment.a.players.find((p) => p.id === id) ?? b;
      // A new round is a sudden jump that a straight line would overshoot.
      const smooth = Math.hypot(b.x - a.x, b.z - a.z) < 2;
      const t = smooth ? moment.t : 1;
      return {
        at: { x: mix(a.x, b.x, t), z: mix(a.z, b.z, t), yaw: mixAngle(a.yaw, b.yaw, t) },
        hop: clamp(mix(a.hop, b.hop, t), 0, 1),
        grown: clamp(mix(a.grown, b.grown, t), 0, 1),
        /** The last state they'd got to. */
        view: moment.t >= 1 ? b : a,
      };
    }

    function dayAt({ a, b, t }: ReturnType<typeof around>): number {
      return b.day > a.day && b.day - a.day < 0.1 ? clamp(mix(a.day, b.day, t), 0, 1) : b.day;
    }

    function cloudAt({ a, b, t }: ReturnType<typeof around>): State['cloud'] {
      const now = t >= 1 ? b.cloud : a.cloud;
      if (!now || !a.cloud || !b.cloud) return now;
      return { wait: now.wait, left: Math.max(0, mix(a.cloud.left, b.cloud.left, t)) };
    }

    /** A "+1" or a power-up's name over someone's head. */
    function floatUp(text: string, color: string, at: Spot) {
      const label = createLabel(text, color);
      label.position.set(at.x, 3, at.z);
      scene.add(label);
      points.push({ label, age: 0 });
    }
    function movePoints(dt: number) {
      const size = view.label(touch ? 24 : 32, wrap.clientHeight);
      points = points.filter((p) => {
        p.age += dt;
        p.label.position.y += dt * 1.6;
        sizeLabel(p.label, size * (1 + Math.max(0, 0.2 - p.age) * 3));
        p.label.material.opacity = clamp((POINTS_LAST - p.age) * 3, 0, 1);
        if (p.age < POINTS_LAST) return true;
        scene.remove(p.label);
        disposeLabel(p.label);
        return false;
      });
    }
    function disposeLabel(label: THREE.Sprite) {
      label.material.map?.dispose();
      label.material.dispose();
    }

    const tagSpot = new THREE.Vector3();
    /**
     * Over your own head: the power-up you're using, and shade time while you're in the shade or waiting for
     * it to come back.
     */
    function showTag(state: State, p: PlayerView, shaded: boolean, cloudy: boolean) {
      const full = p.shade / SHADE_SECONDS;
      for (const fill of [shadeFill, tagFill]) fill.style.width = `${full * 100}%`;
      shadeBox.classList.toggle('is-used', p.usedUp);
      shadeBox.classList.toggle('is-low', !p.usedUp && full < 0.34);
      shadeBox.hidden = state.phase !== 'play';
      setText(shadeText, p.usedUp ? '☀️ Get some sun!' : `🌳 Shade ${p.shade.toFixed(1)} s`);
      shadeTag.hidden = cloudy || p.power?.kind === 'umbrella' || (!shaded && !p.usedUp);
      powerTag.hidden = !p.power;
      tag.hidden = state.phase !== 'play' || (shadeTag.hidden && powerTag.hidden);
      if (tag.hidden) return;
      if (p.power) {
        const { name, color } = POWERS[p.power.kind];
        setText(powerText, name);
        powerTag.style.setProperty('--power', color);
        powerFill.style.width = `${(p.power.left / POWER_SECONDS[p.power.kind]) * 100}%`;
      }
      shadeTag.classList.toggle('is-used', p.usedUp);
      setText(tagText, !p.usedUp ? 'Hidden' : shaded ? 'Glowing!' : 'No shade');
      tagSpot.set(shown.x, p.power?.kind === 'umbrella' ? 3.1 : 2.4, shown.z).project(camera);
      const x = clamp(((tagSpot.x + 1) / 2) * wrap.clientWidth, 40, wrap.clientWidth - 40);
      const y = Math.max(40, ((1 - tagSpot.y) / 2) * wrap.clientHeight - (touch ? 14 : 20));
      tag.style.translate = `calc(${x}px - 50%) calc(${y}px - 100%)`;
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
      controls.poll();
      const me_ = mine();
      if (!latest || !me_) return;
      if (elapsed < 0.5) easeOff(elapsed);
      const state = latest;
      const time = now / 1000;

      const moment = around(playback(now));
      while (history.length > 3 && history[1]!.at < playback(now)) history.shift();
      const day = dayAt(moment);
      const sun = sunAt(day);
      const cloud = cloudAt(moment);
      /** Nobody has a shadow. */
      const cloudy = cloud?.wait === 0;
      const place = (moment.t >= 1 ? moment.b : moment.a).place;
      const shade: Shape[] = shadeAt(sun, places[place]);
      world.show({ place, day, sun, shade, cloud }, dt, time);
      setDial(day, cloud);
      music.update(state.phase === 'ready' || state.phase === 'play', day);

      updateStomp(now);
      const move = wantedMove();
      sendMove(move, now);
      if (self && state.phase === 'play') {
        // You stand still in a hop and a stumble, just as on the server. Catch up in small steps, so a
        // slow device still hits the same trees.
        const step: [number, number] = canMove() && hopAt === null ? move : [0, 0];
        const speed = speedWith(me_.power?.kind);
        for (let left = Math.min(0.25, elapsed); left > 1e-4; left -= 0.05) self.step(step, Math.min(0.05, left), now, speed, places[state.place]);
      }
      const target = self ? self.body : me_;
      const fade = Math.exp(-9 * dt);
      slack = { x: slack.x * fade, z: slack.z * fade, yaw: slack.yaw * fade };
      shown = { x: target.x + slack.x, z: target.z + slack.z, yaw: target.yaw + slack.yaw };
      const shaded = inShade(shade, shown);

      const people: Spot[] = [];
      for (const [id, actor] of actors) {
        const p = state.players.find((player) => player.id === id);
        if (!p) {
          actor.hide();
          continue;
        }
        const isMe = id === me;
        const friend = isMe ? null : friendAt(id, moment, p);
        const at = friend?.at ?? shown;
        const as = friend?.view ?? p;
        const hop = friend ? friend.hop : hopAt === null ? 0 : Math.sin(Math.PI * clamp((now - hopAt) / (HOP_SECONDS * 1000), 0, 1));
        // Your own shadow hides the moment you step into the shade on your screen. It's the server's shade time.
        const inTheShade = isMe ? shaded : inShade(shade, at);
        const hidden = isMe ? cloudy || p.power?.kind === 'umbrella' || (shaded && !p.usedUp) : as.hidden;
        actor.show(at, hop, hidden, inTheShade, friend?.grown ?? p.grown, as, sun, dt, time);
        people.push(at);
        if (actor.seen) {
          const scored = as.score - actor.seen.score;
          if (scored > 0) {
            puffs.add(at, true);
            floatUp(`+${scored}`, infoOf.get(id)?.color ?? '#fff', at);
          } else if (!isMe && as.stomps > actor.seen.stomps) {
            puffs.add(at, false);
          }
          // Yours is named over your own head the whole time.
          if (!isMe && as.power && !actor.seen.powered) floatUp(`${POWERS[as.power.kind].name}!`, POWERS[as.power.kind].color, at);
        }
        actor.seen = { stomps: as.stomps, score: as.score, powered: as.power !== null };
      }

      const waiting = moment.t >= 1 ? moment.b.powerUp : moment.a.powerUp;
      powerUp.show(waiting, dt, time);
      if (waiting) people.push(waiting);
      world.seeThrough(place, people, camera.position, dt);
      puffs.update(dt);
      movePoints(dt);
      showTag(state, me_, shaded, cloudy);
      updateBottom(state, me_, now);
      renderer.render(scene, camera);
    });

    /** Fits the place between the words at the top and the controls at the bottom. */
    function resize() {
      const { clientWidth: width, clientHeight: height } = wrap;
      if (!width || !height) return;
      renderer.setSize(width, height, false);
      // On a wide screen there's room beside it for the controls, so it can reach further down, and on
      // a phone held sideways the scores go beside it too.
      const squat = height < 480 && width > height * 1.4;
      const wide = width > height * 1.5;
      view.fit(width, height, {
        top: squat ? 8 : Math.max(top.offsetHeight - 24, 26) + 14, right: 6, left: 6,
        bottom: squat ? 4 : wide ? 44 : BOTTOM_ROOM + 18,
      });
      const size = view.label(clamp(Math.min(width, height) / 34, 14, 26), height);
      for (const label of [...powerUp.labels, ...[...actors.values()].map((a) => a.label)]) sizeLabel(label, size);
    }
    // Only when the game's own size changes, so the camera never moves because a score got longer.
    const resizer = new ResizeObserver(resize);
    resizer.observe(wrap);

    // --- Words ---

    function updateBottom(state: State, p: PlayerView, now: number) {
      const wait = hopAt !== null || now < readyAt ? clamp((readyAt - now) / (STOMP_WAIT * 1000), 0, 1) : 0;
      stompButton.hidden = state.phase === 'over' || state.phase === 'scores';
      stompButton.disabled = state.phase !== 'play';
      stompButton.classList.toggle('is-waiting', wait > 0 || p.stumbling);
      stompButton.style.setProperty('--wait', String(p.stumbling ? 1 : wait));
      const text = helpText(state, p);
      setText(help, text);
      help.hidden = text === '';
    }

    function helpText(state: State, p: PlayerView): string {
      if (state.phase !== 'play') return '';
      if (state.cloud) {
        return state.cloud.wait > 0
          ? `☁️ A cloud’s coming! No shadows in ${Math.ceil(state.cloud.wait)}…`
          : '☁️ No shadows until the sun comes back!';
      }
      if (p.power) return POWER_HELP[p.power.kind];
      const stretcher = state.players.find((rival) => rival.id !== me && rival.power?.kind === 'stretch');
      if (stretcher) return `${nameOf(stretcher.id)} stretched your shadow! Keep it out of reach!`;
      if (p.usedUp) return `Shade won’t hide you until you’ve had ${SUN_SECONDS} seconds of sun!`;
      if (state.round > 1 || clockAtStart - state.clock > HELP_SECONDS) return '';
      if (controls.pad) return 'Left stick moves. On a rival’s shadow? Press ✕ to stomp!';
      return touch
        ? 'Drag to move. On a rival’s shadow, tap Stomp!'
        : 'WASD or arrows move. On a rival’s shadow? Press Space or click to stomp!';
    }
    /** What the clock said when we first saw this round being played. */
    let clockAtStart = 0;

    function bannerText(state: State): string {
      if (state.phase !== 'ready') return '';
      const count = `Round ${state.round} of ${state.rounds}\n${places[state.place].name}`;
      return state.round === 1 ? `${count}\nStomp on their shadows!` : count;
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
        setText(boardTitle, 'The sun has set!');
        setText(boardNote, `Scores after round ${state.round} of ${state.rounds}`);
      }
      const rows = [...state.players].sort((a, b) => b.score - a.score);
      const key = rows.map((r) => `${r.id}:${r.score}:${r.gained}`).join('|');
      if (boardList.dataset.rows === key) return;
      boardList.dataset.rows = key;
      boardList.replaceChildren(...rows.map((r) => {
        const li = document.createElement('li');
        li.style.setProperty('--player', infoOf.get(r.id)?.color ?? '#fff');
        if (r.id === me) li.className = 'is-me';
        el('st-row-name', li, 'span').textContent = nameOf(r.id);
        el('st-row-gained', li, 'span').textContent = r.gained > 0 ? `+${r.gained}` : '';
        el('st-row-score', li, 'span').textContent = String(r.score);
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
        if (state.phase === 'play' && before?.phase !== 'play') clockAtStart = state.clock;

        const me_ = state.players.find((p) => p.id === me);
        if (me_) {
          timeAnswer(me_.seen, now);
          if (!self || state.phase !== 'play' || before?.phase !== 'play') {
            // Placed by the server, at the start of a round.
            if (self) self.reset(me_);
            else self = new Self(me_);
            slack = { x: 0, z: 0, yaw: 0 };
            readyAt = 0;
          } else {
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

        const best = Math.max(1, ...state.players.map((p) => p.score));
        for (const [id, { chip, score, power }] of chips) {
          const p = state.players.find((player) => player.id === id);
          chip.classList.toggle('is-gone', !p);
          chip.classList.toggle('is-best', p?.score === best);
          setText(score, p ? String(p.score) : '–');
          power.hidden = !p?.power;
          if (p?.power) setText(power, POWERS[p.power.kind].icon);
        }
        const seconds = Math.ceil(state.clock);
        const counting = state.phase === 'ready' ? seconds <= 3 : state.phase === 'play' && seconds <= 5;
        if (before && counting && seconds >= 1 && (before.phase !== state.phase || Math.ceil(before.clock) !== seconds)) {
          sounds.play('tick');
        }
        const left = state.phase === 'play' ? seconds : state.phase === 'ready' ? null : 0;
        clockLabel.classList.toggle('is-low', state.phase === 'play' && seconds <= 10);
        setText(clockLabel, left === null ? 'Ready…' : `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`);
        setText(roundLabel, `Round ${state.round} of ${state.rounds}`);
        const text = bannerText(state);
        setText(banner, text);
        banner.hidden = text === '';
        showBoard(state);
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
