import type { ClientGame } from '@lobster/game-sdk';
import { isWet, squirts } from './burrito.ts';
import type { Tube } from './burrito.ts';
import { createControls } from './controls.ts';
import { cuesFor, winners } from './cues.ts';
import { drawScene, RING_SECONDS, SHOUT_SECONDS } from './draw.ts';
import type { Actor, Crumb, Ring, Shout } from './draw.ts';
import { drawFood, foodColor } from './food.ts';
import type { Ball } from './physics.ts';
import { isFree, Self } from './self.ts';
import { clamp, FOOD_NAMES, FOODS, mix, TRICK_NAMES, TRICK_WORDS } from './shared.ts';
import type { Action, Food, PlayerView, State, Trick } from './shared.ts';
import { createSounds } from './sounds.ts';
import { EARLY_PRESS, FILLING_WEIGHT, MIN_GRIP, NUDGE_REACH, RADIUS, READY_SECONDS, SCORES_SECONDS, TICK_MS } from './tuning.ts';
import { aim, follow, middle } from './view.ts';
import type { Camera, Insets } from './view.ts';
import './style.css';

/** Friends are drawn slightly in the past, so there's always a next spot to glide to. */
const DELAY_MS = TICK_MS * 2;
/** The server ignores players who send too much, so space messages out. */
const SEND_EVERY_MS = 60;
const REPEAT_MS = 500;
const SHOUT_COLORS: Record<Trick, string> = {
  bean: '#ffb08a', cheese: '#ffe14d', avocado: '#d9f57a', jalapeno: '#ff8a4a', tomato: '#ff8a7a', rice: '#ffffff', lettuce: '#b8f57a',
};
/** The scores wait a moment, so everybody sees the last bite. */
const SCORES_WAIT = 1.6;
/** How long the controls are explained at the start of each round. */
const EXPLAIN_SECONDS = 6;

function el(className: string, parent: HTMLElement, tag = 'div'): HTMLElement {
  const node = document.createElement(tag);
  node.className = className;
  parent.append(node);
  return node;
}

function setText(node: HTMLElement, text: string) {
  if (node.textContent !== text) node.textContent = text;
}

export const game: ClientGame<State, Action> = {
  mount({ root, me, players, send, audio, voice }) {
    const sounds = createSounds(audio());
    const wrap = el('hb', root);
    const canvas = el('hb-canvas', wrap, 'canvas') as HTMLCanvasElement;
    const g = canvas.getContext('2d')!;
    const infoOf = new Map(players.map((p) => [p.id, p]));
    const colorOf = (id: string) => infoOf.get(id)?.color ?? '#ffffff';
    const nameOf = (id: string) => (id === me ? 'You' : infoOf.get(id)?.name ?? '');

    // --- Words and buttons over the picture ---

    const top = el('hb-top', wrap);
    const chipList = el('hb-chips', top);
    const chips = new Map(players.map((p) => {
      const chip = el(`hb-chip${p.id === me ? ' is-me' : ''}`, chipList);
      chip.style.setProperty('--player', p.color);
      el('hb-chip-name', chip, 'span').textContent = nameOf(p.id);
      const score = el('hb-chip-score', chip, 'span');
      // Voice chat: a 🗣️ on the chip while they talk.
      const talk = el('hb-chip-talk', chip, 'span');
      talk.textContent = '🗣️';
      talk.setAttribute('role', 'img');
      talk.setAttribute('aria-label', 'Talking');
      talk.hidden = true;
      return [p.id, { chip, score, talk }] as const;
    }));
    const stopTalking = voice.onSpeaking((speaking) => {
      for (const [id, { talk }] of chips) talk.hidden = !speaking.has(id);
    });
    const roundLabel = el('hb-round', top);

    const banner = el('hb-banner', wrap);
    banner.setAttribute('role', 'status');

    // Before each round: which ingredient to be.
    const picker = el('hb-picker', wrap);
    const pickTitle = el('hb-picker-title', picker);
    const pickNote = el('hb-picker-note', picker);
    const pickCards = el('hb-cards', picker);
    const pickTrick = el('hb-picker-trick', picker);
    const cards = new Map(FOODS.map((food) => {
      const card = el('hb-card', pickCards, 'button') as HTMLButtonElement;
      card.type = 'button';
      const picture = el('hb-card-picture', card, 'canvas') as HTMLCanvasElement;
      el('hb-card-name', card, 'span').textContent = FOOD_NAMES[food];
      const who = el('hb-card-who', card, 'span');
      paintCard(picture, food, colorOf(me));
      card.addEventListener('click', () => choose(food));
      card.addEventListener('mousedown', (e) => e.preventDefault());
      return [food, { card, who }] as const;
    }));

    const board = el('hb-board', wrap);
    const boardTitle = el('hb-board-title', board);
    const boardList = el('hb-board-list', board, 'ol');

    const help = el('hb-help', wrap);
    const buttons = el('hb-buttons', wrap);
    const makeButton = (name: string) => {
      const button = el(`hb-button is-${name}`, buttons, 'button') as HTMLButtonElement;
      button.type = 'button';
      const label = el('hb-label', button, 'span');
      const key = el('hb-key', button, 'span');
      return { button, label, key };
    };
    const trickButton = makeButton('trick');
    const hopButton = makeButton('hop');
    const grabButton = makeButton('grab');
    hopButton.key.textContent = 'Space';
    grabButton.key.textContent = 'F';
    trickButton.key.textContent = 'E';

    // --- What we know ---

    const touch = window.matchMedia('(pointer: coarse)').matches;
    let latest: State | null = null;
    /** Recent states, oldest first, each at its time on the server's clock. */
    let history: { at: number; state: State }[] = [];
    /** Our clock minus the server's, worked out from the earliest arrivals. */
    let offset = 0;
    let self: Self | null = null;
    /** How far we're drawn from where we are, so corrections glide instead of jumping. */
    let slack = { x: 0, y: 0 };
    let lastShown: { x: number; y: number } | null = null;
    let camera: Camera | null = null;
    let insets: Insets = { top: 40, right: 8, bottom: 90, left: 8 };
    let crumbs: Crumb[] = [];
    let rings: Ring[] = [];
    let shouts: Shout[] = [];
    let sinceBite = 99;
    let eatenAt = -Infinity;
    /** Everyone's walking feet and landings. */
    const steps = new Map(players.map((p) => [p.id, { stride: 0, x: 0, squash: 0, air: 0 }]));

    const mine = () => latest?.players.find((p) => p.id === me);
    /** Someone's got hold of them, or is pulling them in. */
    const heldBy = (state: State, id: string) => state.players.some((p) => p.holds === id || p.reels === id);

    // --- What we do ---

    let hopAsked = -Infinity;
    let grabbedAt = -Infinity;
    /** Our pick, until the server's heard it. */
    let picked: { food: Food; at: number } | null = null;
    let pickedAt = -Infinity;

    function choose(food: Food) {
      if (latest?.phase !== 'pick' || !mine()) return;
      if (food !== (picked?.food ?? mine()!.food)) sounds.play('pick');
      picked = { food, at: performance.now() };
      send({ food });
      showPicker(latest);
    }

    function onHop() {
      const p = mine();
      if (!latest || !p) return;
      if (latest.phase === 'pick') {
        if (!p.ready) {
          send({ ready: true });
          sounds.play('grab');
        }
      } else if (p.mode === 'hang') send({ hop: true });
      else hopAsked = performance.now();
    }

    function onGrab() {
      const p = mine();
      // Our latest turn goes first, so it reaches the way we face now.
      grabbedAt = performance.now();
      if (p?.mode === 'ghost') send({ nudge: true });
      else if (latest && latest.phase !== 'pick') sendMove(performance.now(), true);
    }

    function onTrick() {
      if (latest?.phase !== 'play' || !mine()) return;
      // The way we're facing first, since most tricks go that way.
      sendMove(performance.now(), true);
      send({ trick: true });
    }

    const controls = createControls(wrap, el('hb-stick', wrap), { hop: hopButton.button, grab: grabButton.button, trick: trickButton.button }, { onHop, onGrab, onTrick });

    let sent: [number, number] = [0, 0];
    let sentGrab = false;
    let sentAt = 0;
    let n = 0;
    const sentTimes = new Map<number, number>();
    /** How old the server's answers are, in milliseconds. */
    let lag = 80;

    function sendMove(now: number, force = false) {
      if (!latest || latest.phase === 'pick' || latest.phase === 'done') return;
      const stick = controls.stick;
      const grab = controls.grab;
      const changed = Math.hypot(stick[0] - sent[0], stick[1] - sent[1]) > 0.04 || grab !== sentGrab;
      const busy = stick[0] !== 0 || stick[1] !== 0 || grab;
      if (force ? !changed : now - sentAt < (changed ? SEND_EVERY_MS : busy ? REPEAT_MS : Infinity)) return;
      sent = stick;
      sentGrab = grab;
      sentAt = now;
      sentTimes.set(++n, now);
      send({ steer: stick, grab, n });
    }

    function timeAnswer(seen: number, now: number) {
      const at = sentTimes.get(seen);
      if (at === undefined) return;
      lag += (Math.min(600, now - at) - lag) * 0.15;
      for (const key of sentTimes.keys()) if (key <= seen) sentTimes.delete(key);
    }

    /** With keys or a controller, left and right step through the ingredients. */
    function stepPick(now: number) {
      const [x] = controls.stick;
      if (Math.abs(x) < 0.5) {
        pickedAt = -Infinity;
        return;
      }
      if (now - pickedAt < 320) return;
      pickedAt = now;
      const food = picked?.food ?? mine()?.food ?? 'bean';
      choose(FOODS[(FOODS.indexOf(food) + (x > 0 ? 1 : FOODS.length - 1)) % FOODS.length]!);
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

    function friendAt(id: string, moment: Moment, now: PlayerView): { x: number; y: number } {
      const b = moment.b.players.find((p) => p.id === id) ?? now;
      const a = moment.a.players.find((p) => p.id === id) ?? b;
      // A new round, falling out or climbing in is a sudden jump that a straight line would overshoot.
      const t = Math.hypot(b.x - a.x, b.y - a.y) < 4 && a.mode === b.mode ? moment.t : Math.min(1, moment.t);
      return { x: mix(a.x, b.x, t), y: mix(a.y, b.y, t) };
    }

    // --- Drawing ---

    let lastFrame = performance.now();
    let frame = requestAnimationFrame(function draw(now) {
      frame = requestAnimationFrame(draw);
      controls.poll();
      const dt = Math.min(0.1, Math.max(0, now - lastFrame) / 1000);
      lastFrame = now;
      if (latest?.phase === 'pick') stepPick(now);
      else sendMove(now);
      grabButton.button.classList.toggle('is-down', controls.grab);
      if (!latest || canvas.width === 0) return;
      const state = latest;
      const time = now / 1000;

      const when = now - offset - DELAY_MS;
      while (history.length > 2 && history[1]!.at < when) history.shift();
      const moment = around(when);
      const tube: Tube = state;
      const held = heldBy(state, me);

      const filling = state.filling.map(([number, kind, x, y, size]) => {
        const b = moment.b.filling.find((f) => f[0] === number);
        const a = moment.a.filling.find((f) => f[0] === number) ?? b;
        return a && b ? { kind, size, x: mix(a[2], b[2], moment.t), y: mix(a[3], b[3], moment.t) } : { kind, size, x, y };
      });
      const decoys = state.decoys.map(([number, owner, x, y, face]) => {
        const b = moment.b.decoys.find((d) => d[0] === number);
        const a = moment.a.decoys.find((d) => d[0] === number) ?? b;
        return { key: `decoy ${number}`, owner, face, ...(a && b ? { x: mix(a[2], b[2], moment.t), y: mix(a[3], b[3], moment.t) } : { x, y }) };
      });
      const friends = new Map(state.players.filter((p) => p.id !== me).map((p) => [p.id, friendAt(p.id, moment, p)]));

      const my = mine();
      const meNow = my && myPosition(state, my, held, tube, moment, friends, [...filling, ...decoys.map((d) => ({ ...d, size: RADIUS, give: 1 }))], dt, now);
      const spotOf = (id: string) => (id === me ? meNow : friends.get(id));

      const worriedAt = (p: PlayerView, x: number) => p.mode === 'hang' || (state.bite !== null && x > state.bite.from - 1 && x < state.bite.to + 1);
      const target = my && meNow && my.mode === 'ghost' && my.nudgeIn === 0 && state.phase === 'play' ? nudgeTarget(state, meNow, friends, decoys) : null;
      const feetOf = (id: string, x: number) => {
        let feet = steps.get(id);
        if (!feet) steps.set(id, feet = { stride: 0, x, squash: 0, air: 0 });
        return feet;
      };
      const actors: Actor[] = state.players.map((p) => {
        const { x, y } = spotOf(p.id) ?? p;
        const feet = feetOf(p.id, x);
        const moved = x - feet.x;
        feet.x = x;
        const walking = p.mode === 'in' && !p.stuck && dt > 0 ? clamp(Math.abs(moved) / dt / 9, 0, 1) : 0;
        if (Math.abs(moved) < 4) feet.stride += moved * 1.3;
        // Landing squashes them for a moment.
        const air = p.id === me && self ? self.body.air : p.air;
        if (feet.air > 0.25 && air < 0.1) feet.squash = 0.28;
        feet.air = air;
        feet.squash *= Math.exp(-11 * dt);
        const push = p.id === me ? controls.stick[0] : 0;
        const arm = p.holds ? spotOf(p.holds) ?? null : null;
        return {
          id: p.id, name: nameOf(p.id), me: p.id === me, x, y, food: p.food, color: colorOf(p.id), face: Math.abs(push) > 0.35 ? (push > 0 ? 1 : -1) : p.face,
          mode: p.mode, grip: p.grip, stuck: p.stuck, arm, reel: p.reels ? spotOf(p.reels) ?? null : p.reel && { x: p.reel[0], y: p.reel[1] }, mine: false,
          doing: p.doing, chilled: p.chill > 0, held: p.id === me && held && !p.stuck, hang: state.phase === 'play' ? p.hang : 0, nudgeIn: p.nudgeIn,
          aiming: p.id === target, squash: feet.squash, worried: state.phase === 'play' && worriedAt(p, x), time, stride: feet.stride, walking,
        };
      });
      // Decoys look just like whoever they came from, except to them.
      for (const d of decoys) {
        const owner = state.players.find((p) => p.id === d.owner);
        if (!owner) continue;
        const feet = feetOf(d.key, d.x);
        const moved = d.x - feet.x;
        feet.x = d.x;
        feet.stride += moved * 1.3;
        actors.push({
          id: d.key, name: nameOf(d.owner), me: false, mine: d.owner === me, x: d.x, y: d.y, food: owner.food, color: colorOf(d.owner), face: d.face, mode: 'in',
          grip: 1, stuck: false, arm: null, reel: null, held: false, hang: 0, nudgeIn: 0, aiming: d.key === target, squash: 0, worried: worriedAt(owner, d.x), time,
          stride: feet.stride, walking: dt > 0 ? clamp(Math.abs(moved) / dt / 9, 0, 1) : 0, chilled: owner.chill > 0,
        });
      }
      // You're on top of the others, so you can always find yourself.
      actors.sort((a, b) => Number(a.me) - Number(b.me));

      sinceBite += dt;
      for (const c of crumbs) {
        c.age += dt;
        c.vy += 40 * dt;
        c.x += c.vx * dt;
        c.y += c.vy * dt;
      }
      crumbs = crumbs.filter((c) => c.age < c.lasts);
      rings = rings.filter((r) => (r.age += dt) < RING_SECONDS);
      shouts = shouts.filter((w) => (w.age += dt) < SHOUT_SECONDS);

      const [width, height] = [wrap.clientWidth, wrap.clientHeight];
      camera = follow(camera, aim(state, width, height, insets), dt);
      const tilt = mix(moment.a.tilt, moment.b.tilt, Math.min(1, moment.t));
      // Smoothly between one state and the next, like everything else.
      const [t0, t1] = [moment.a.trouble, moment.b.trouble];
      const between = Math.min(1, moment.t);
      const trouble = t1 && { ...t1, force: mix(t0?.force ?? 0, t1.force, between), left: t0 ? mix(t0.left, t1.left, between) : t1.left };
      drawScene(g, {
        time, width, height, sharp: canvas.width / Math.max(1, width), camera, middle: middle(width, height, insets), tilt,
        left: state.left, right: state.right, leftOpen: state.leftOpen, rightOpen: state.rightOpen, mouth: state.mouth, turning: state.turning,
        bite: state.bite && { ...state.bite, left: Math.max(0, state.bite.left - clamp((now - offset - state.at) / 1000, 0, 0.2)) }, sinceBite,
        trouble, slime: state.slime.map(([, , x, left]) => ({ x, left })),
        gone: state.right - state.left < 0.5, actors, filling, crumbs, rings, shouts,
      });
      setText(help, helpFor(state, my, held));
    });

    /** Where to draw us: where we've moved ourselves, or where the server says when it's in charge. */
    function myPosition(
      state: State, p: PlayerView, held: boolean, tube: Tube, moment: Moment, friends: Map<string, { x: number; y: number }>,
      loose: { x: number; y: number; size: number; give?: number }[], dt: number, now: number,
    ): { x: number; y: number } {
      const moving = state.phase !== 'pick' && state.phase !== 'done';
      const free = isFree(p, held);
      let goal: { x: number; y: number };
      if (self && moving && free) {
        // Don't walk off while the server's hearing that we've grabbed on. If it hasn't caught by then, there was nothing to hold.
        const stuck = p.mode === 'in' && controls.grab && p.grip >= MIN_GRIP && now - grabbedAt < lag + 200;
        const push: [number, number] = stuck ? [0, 0] : controls.stick;
        if (now - hopAsked <= EARLY_PRESS * 1000 && self.canHop && p.mode === 'in' && !stuck) {
          hopAsked = -Infinity;
          send({ hop: true });
          self.hop();
          sounds.myHop();
        }
        const others: Ball[] = [
          ...state.players.filter((o) => o.id !== me && o.mode === 'in').map((o) => ({ ...(friends.get(o.id) ?? o), vx: o.vx, vy: o.vy, size: RADIUS, give: o.stuck ? 0 : 1, air: 0 })),
          ...loose.map((f) => ({ x: f.x, y: f.y, vx: 0, vy: 0, size: f.size, give: f.give ?? 1 / FILLING_WEIGHT, air: 0 })),
        ];
        self.step(push, tube, p.mode === 'in' ? others : [], dt, now, state.slime.map(([, owner, x]) => ({ owner, x })));
        goal = self.body;
      } else {
        goal = moving ? { x: mix(p.x, friendAt(me, moment, p).x, 0.5), y: mix(p.y, friendAt(me, moment, p).y, 0.5) } : p;
      }
      // Changing over from one to the other glides too.
      const fade = Math.exp(-dt * 14);
      if (lastShown) {
        const jump = { x: lastShown.x - goal.x, y: lastShown.y - goal.y };
        if (!free || wasFree !== free) slack = Math.hypot(jump.x, jump.y) < 14 ? jump : { x: 0, y: 0 };
      }
      wasFree = free;
      slack = { x: slack.x * fade, y: slack.y * fade };
      lastShown = { x: goal.x + slack.x, y: goal.y + slack.y };
      return lastShown;
    }
    let wasFree = false;

    /** Whoever our nudge would reach, decoys and all. */
    function nudgeTarget(state: State, from: { x: number; y: number }, friends: Map<string, { x: number; y: number }>, decoys: { key: string; x: number; y: number }[]): string | null {
      let best: string | null = null;
      let closest = NUDGE_REACH;
      for (const p of state.players) {
        const at = friends.get(p.id);
        if (!at || p.mode === 'ghost') continue;
        const far = Math.hypot(at.x - from.x, at.y - from.y);
        if (far <= closest) [best, closest] = [p.id, far];
      }
      for (const d of decoys) {
        const far = Math.hypot(d.x - from.x, d.y - from.y);
        if (far <= closest) [best, closest] = [d.key, far];
      }
      return best;
    }

    function splash(x: number, y: number, count: number, colors: string[], spread = 4) {
      for (let i = 0; i < count; i++) {
        crumbs.push({
          x: x + (Math.random() - 0.5) * spread, y: y + (Math.random() - 0.5) * spread, vx: (Math.random() - 0.5) * 34, vy: -8 - Math.random() * 18,
          age: 0, lasts: 0.5 + Math.random() * 0.6, size: 0.25 + Math.random() * 0.5, color: colors[i % colors.length]!,
        });
      }
    }

    /** Everything a trick throws about, and its name, so everyone knows what just happened. */
    function showTrick(p: PlayerView, trick: Trick) {
      const at = p.id === me && lastShown ? lastShown : p;
      shouts.push({ x: at.x, y: at.y, age: 0, text: `${TRICK_NAMES[trick]}!`, color: SHOUT_COLORS[trick] });
      const { face } = p;
      if (trick === 'jalapeno') {
        rings.push({ x: at.x, y: at.y, age: 0, color: '#ff7a2c', size: 1.5 });
        splash(at.x, at.y, 26, ['#ff5a2c', '#ffb02e', '#ffe14d'], 5);
      } else if (trick === 'tomato') {
        for (let i = 0; i < 34; i++) {
          crumbs.push({
            x: at.x + face * RADIUS * 0.8, y: at.y + (Math.random() - 0.5) * 1.5, vx: face * (18 + Math.random() * 42), vy: (Math.random() - 0.65) * 13,
            age: 0, lasts: 0.25 + Math.random() * 0.25, size: 0.35 + Math.random() * 0.55, color: ['#ea4630', '#ff7a5a', '#ffd0a0'][i % 3]!,
          });
        }
      } else if (trick === 'avocado') splash(at.x, at.y + RADIUS, 8, ['#b5e04a', '#e6f5a5'], 3);
      else if (trick === 'rice') {
        rings.push({ x: at.x, y: at.y, age: 0, color: '#ffffff', size: 1 });
        splash(at.x, at.y, 14, ['#ffffff', '#fbf4e2'], 4);
      } else if (trick === 'lettuce') splash(at.x, at.y + RADIUS, 8, ['#8fd64a', '#d3f598'], 4);
    }

    function paintCard(picture: HTMLCanvasElement, food: Food, color: string) {
      const size = 160;
      picture.width = size;
      picture.height = size;
      const p = picture.getContext('2d')!;
      p.translate(size / 2, size / 2 + 6);
      p.scale(size / 7.2, size / 7.2);
      drawFood(p, { food, color, face: 1, worried: false, time: 1.5, stride: 0, walking: 0 });
    }

    // --- Fitting the screen ---

    function resize() {
      const [width, height] = [wrap.clientWidth, wrap.clientHeight];
      if (width === 0 || height === 0) return;
      const sharp = Math.min(2, window.devicePixelRatio || 1);
      canvas.width = Math.round(width * sharp);
      canvas.height = Math.round(height * sharp);
      const wide = width > height * 1.25;
      const chipRoom = top.offsetTop + top.offsetHeight + 4;
      // On a wide screen the buttons stand at the side, and on a tall one the burrito sits above them.
      insets = wide
        ? { top: chipRoom, right: buttons.offsetWidth + 14, bottom: 34, left: 12 }
        : { top: chipRoom, right: 2, bottom: buttons.offsetHeight + 58, left: 2 };
      camera = null;
    }
    const resizer = new ResizeObserver(resize);
    resizer.observe(wrap);
    resizer.observe(top);

    // --- Words ---

    const hopKey = () => (controls.pad ? '✕ (A)' : touch ? 'Hop' : 'Space');
    const grabKey = () => (controls.pad ? 'R2' : touch ? 'Grab' : 'F');
    const trickKey = () => (controls.pad ? '□ (X)' : touch ? 'the top button' : 'E');

    function helpFor(state: State, p: PlayerView | undefined, held: boolean): string {
      if (!p) return '';
      if (state.phase === 'pick') return '';
      if (state.phase === 'ready' || (state.phase === 'play' && p.mode === 'in' && state.clock < EXPLAIN_SECONDS - READY_SECONDS)) {
        if (controls.pad) return 'Left stick moves, ✕ (A) hops. Hold R2 to grab on! □ (X) does your trick.';
        return touch ? 'Drag to move. Hold Grab to grab on! The other button’s your trick.' : 'A and D move, Space hops. Hold F to grab on! E does your trick.';
      }
      if (state.phase !== 'play') return '';
      if (p.mode === 'hang') return `${hopKey()}: climb back in, quick!`;
      if (p.mode === 'ghost') {
        const [nudge, chill] = controls.pad ? [' (R2)', ' (□)'] : touch ? ['', ''] : [' (F)', ' (E)'];
        return `You’re a ghost! Get close, then nudge${nudge}, or chill${chill} to tire their grip. If they’re holding on, it takes two nudges.`;
      }
      if (held && !p.stuck) return 'Someone’s got you! Wiggle left and right to shake them off.';
      if (state.players.some((o) => o.mode === 'hang' && Math.hypot(o.x - p.x, o.y - p.y) < 14)) return `${grabKey()}: pull them back in!`;
      if (state.trouble) {
        const { kind } = state.trouble;
        const danger = kind === 'sauce' ? isWet(state.trouble, p.x) : squirts(state, p.x) !== 0;
        if (danger && !p.stuck) return kind === 'sauce' ? `Hot sauce! Get behind the bottle, or hold ${grabKey()}!` : `They’re squeezing! Get to the middle, or hold ${grabKey()}!`;
      }
      if (p.chill > 0 && (p.stuck || p.holds)) return 'Brrr! You’re chilled, so your grip won’t last.';
      if (p.grip < 0.25 && (p.stuck || p.holds)) return 'Your grip’s nearly gone!';
      if (state.bite && !p.stuck) {
        const inside = p.x > state.bite.from && p.x < state.bite.to;
        return inside ? 'Get out of the glowing part!' : `Hold ${grabKey()} so you don’t slide!`;
      }
      if (p.trickIn === 0 && p.tricks === 0 && !state.trouble) return p.trick ? `Try your trick: ${trickKey()}!` : `What does a raisin do? Press ${trickKey()} and see!`;
      return '';
    }

    function bannerFor(state: State, now: number): string {
      if (state.phase === 'ready') return `${state.round === state.rounds ? 'Last round' : `Round ${state.round}`}… ${Math.max(1, Math.ceil(state.clock))}`;
      if (state.phase === 'play') {
        if (state.turning !== null) return 'They’re turning it around!\nThe other end’s next';
        if (state.bite?.last) return 'Last bite!';
        if (state.trouble && state.trouble.left > 0) return state.trouble.kind === 'sauce' ? 'Hot sauce!' : 'Squeeze!';
        if (now - eatenAt < 1600) return 'Eaten! Now haunt them…';
        return '';
      }
      if (state.phase === 'scores' && state.clock > SCORES_SECONDS - SCORES_WAIT) {
        const last = state.players.filter((p) => p.last > 0).map((p) => nameOf(p.id));
        return last.length === 0 ? '' : `Last in the burrito:\n${last.join(' & ')}!`;
      }
      return '';
    }

    function showPicker(state: State) {
      const on = state.phase === 'pick';
      picker.hidden = !on;
      if (!on) return;
      const my = mine();
      const food = picked?.food ?? my?.food;
      setText(pickTrick, food ? TRICK_WORDS[food] : '');
      setText(pickTitle, 'Pick your ingredient');
      const waiting = state.players.filter((p) => !p.ready).length;
      setText(pickNote, `${state.round === state.rounds ? 'Last round' : `Round ${state.round} of ${state.rounds}`} starts in ${Math.max(1, Math.ceil(state.clock))}${my?.ready && waiting > 0 ? ` · waiting for ${waiting}` : ''}`);
      for (const [kind, { card, who }] of cards) {
        const mineToo = kind === food;
        card.classList.toggle('is-picked', mineToo);
        card.setAttribute('aria-pressed', String(mineToo));
        const others = state.players.filter((p) => (p.id === me ? food : p.food) === kind);
        const key = others.map((p) => `${p.id}${p.ready}`).join();
        if (who.dataset.key === key) continue;
        who.dataset.key = key;
        who.replaceChildren(...others.map((p) => {
          const tag = document.createElement('span');
          tag.className = 'hb-who';
          tag.style.setProperty('--player', colorOf(p.id));
          tag.textContent = `${nameOf(p.id)}${p.ready ? ' ✓' : ''}`;
          return tag;
        }));
      }
    }

    function showBoard(state: State) {
      const on = state.phase === 'done' || (state.phase === 'scores' && state.clock <= SCORES_SECONDS - SCORES_WAIT);
      if (!on) {
        board.hidden = true;
        return;
      }
      const won = winners(state);
      const names = won.map(nameOf).join(' & ');
      setText(boardTitle, state.phase === 'scores' ? `After round ${state.round} of ${state.rounds}`
        : won.length === 0 ? 'Nobody won!' : won.length > 1 ? `Tie! ${names} win!` : won[0] === me ? 'You win!' : `${names} wins!`);
      const key = `${state.phase}${state.round}${state.players.map((p) => p.id + p.score).join()}`;
      if (board.dataset.key !== key) {
        board.dataset.key = key;
        boardList.replaceChildren(...[...state.players].sort((a, b) => b.score - a.score).map((p) => {
          const row = document.createElement('li');
          row.className = `${p.id === me ? 'is-me' : ''}${state.phase === 'done' && won.includes(p.id) ? ' is-best' : ''}`;
          row.style.setProperty('--player', colorOf(p.id));
          el('hb-row-name', row, 'span').textContent = nameOf(p.id);
          const why = [p.outlasted > 0 ? `outlasted +${p.outlasted}` : '', p.last > 0 ? `last +${p.last}` : '', p.haunted > 0 ? `👻 +${p.haunted}` : ''].filter(Boolean).join(' · ');
          el('hb-row-why', row, 'span').textContent = why || '–';
          el('hb-row-score', row, 'span').textContent = String(p.score);
          return row;
        }));
      }
      board.hidden = false;
    }

    return {
      update(state) {
        const now = performance.now();
        const before = latest;
        if (before) {
          for (const cue of cuesFor(before, state, me)) sounds.play(cue);
          if (state.round === before.round) {
            if (state.bites > before.bites) {
              sinceBite = 0;
              const { x, y } = { x: state.mouth === -1 ? before.left + 2.6 : before.right - 2.6, y: 0 };
              splash(x, y, 34, ['#f2c784', '#ffeec9', '#ffd23f', '#8fcf5a', '#e8503a'], 12);
            }
            // A decoy that comes apart early leaves a puff.
            for (const [number, owner, x, y] of before.decoys) {
              if (!state.decoys.some((d) => d[0] === number)) splash(x, y, 6, ['#ffffff', foodColor(before.players.find((p) => p.id === owner)?.food ?? 'rice')], 3);
            }
            for (const p of state.players) {
              const was = before.players.find((o) => o.id === p.id);
              if (was && p.tricks > was.tricks && p.doing) showTrick(p, p.doing);
              if (!was || was.mode === 'ghost' || p.mode !== 'ghost') continue;
              rings.push({ x: p.x, y: p.y, age: 0, color: colorOf(p.id), size: 1 });
              splash(p.x, p.y, 10, [foodColor(p.food), colorOf(p.id)], 2);
              if (p.id === me) eatenAt = now;
            }
          }
          if (state.phase !== before.phase || state.round !== before.round) {
            sinceBite = 99;
            picked = null;
          }
          // The camera cuts straight to a new burrito.
          if (state.round !== before.round) camera = null;
          for (const key of steps.keys()) if (key.startsWith('decoy') && !state.decoys.some(([n]) => key === `decoy ${n}`)) steps.delete(key);
        }
        latest = state;
        const my = mine();
        if (picked && (my?.food === picked.food || now - picked.at > 1500)) picked = null;

        // A state can only arrive late, never early, so trust the earliest ones and
        // drift slowly toward later ones in case the two clocks run at different speeds.
        const seen = now - state.at;
        const newest = history.at(-1);
        if (newest?.at === state.at) newest.state = state;
        else {
          if (!newest || state.at < newest.at || Math.abs(seen - offset) > 1000 || state.round !== before?.round) {
            history = [];
            offset = seen;
          } else offset += (seen - offset) * (seen < offset ? 0.3 : 0.01);
          history.push({ at: state.at, state });
          // Frames do the trimming, and a hidden tab draws none, so cap it here too.
          if (history.length > 60) history.splice(0, history.length - 60);
        }

        if (my) {
          timeAnswer(my.seen, now);
          const free = isFree(my, heldBy(state, me));
          if (!self) self = new Self(my);
          else if (!free || state.phase === 'pick' || state.round !== before?.round || !before || !isFree(before.players.find((p) => p.id === me) ?? my, heldBy(before, me))) self.reset(my);
          else {
            const { x, y } = self.body;
            self.correct(my, now - lag, state);
            slack = { x: slack.x + x - self.body.x, y: slack.y + y - self.body.y };
          }
          if (state.round !== before?.round) [slack, lastShown] = [{ x: 0, y: 0 }, null];
        } else self = null;

        const best = Math.max(0, ...state.players.map((p) => p.score));
        for (const [id, { chip, score }] of chips) {
          const p = state.players.find((o) => o.id === id);
          chip.classList.toggle('is-gone', !p);
          chip.classList.toggle('is-ghost', p?.mode === 'ghost');
          chip.classList.toggle('is-best', best > 0 && p?.score === best);
          setText(score, p ? String(p.score) : '–');
        }
        setText(roundLabel, `Round ${state.round} of ${state.rounds}`);
        const words = bannerFor(state, now).trim();
        setText(banner, words);
        banner.hidden = words === '';
        showPicker(state);
        showBoard(state);

        const active = !!my && (state.phase === 'pick' || state.phase === 'ready' || state.phase === 'play');
        buttons.classList.toggle('is-off', !active);
        setText(hopButton.label, state.phase === 'pick' ? (my?.ready ? 'Ready ✓' : 'Ready!') : my?.mode === 'hang' ? 'Climb!' : 'Hop');
        const ghost = my?.mode === 'ghost';
        hopButton.button.disabled = !active || ghost || (state.phase === 'pick' && my.ready);
        const wait = ghost ? my.nudgeIn : 0;
        setText(grabButton.label, ghost ? (wait > 0 ? `${Math.ceil(wait)}…` : 'Nudge') : 'Grab');
        grabButton.button.classList.toggle('is-ghost', ghost);
        grabButton.button.disabled = !active || state.phase === 'pick' || wait > 0;
        // Your trick, or a ghost's chill, with the wait filling back up.
        const trickWait = my?.trickIn ?? 0;
        const trickName = ghost ? 'Chill' : my?.trick ? TRICK_NAMES[my.trick] : '???';
        setText(trickButton.label, trickWait > 0 ? `${Math.ceil(trickWait)}…` : trickName);
        trickButton.button.classList.toggle('is-ghost', ghost);
        trickButton.button.hidden = state.phase === 'pick';
        trickButton.button.disabled = !active || state.phase !== 'play' || trickWait > 0 || my?.mode === 'hang';
        grabButton.button.style.setProperty('--used', String(my && !ghost ? 1 - my.grip : 0));
      },
      destroy() {
        cancelAnimationFrame(frame);
        resizer.disconnect();
        stopTalking();
        controls.destroy();
        wrap.remove();
      },
    };
  },
};
