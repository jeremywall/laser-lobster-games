import * as THREE from 'three';
import type { ClientGame } from '@lobster/game-sdk';
import { createCat } from './cat.ts';
import type { Mood } from './cat.ts';
import { createControls } from './controls.ts';
import { moveFocus, turnPart } from './focus.ts';
import type { Focus } from './focus.ts';
import { partIcon } from './icons.ts';
import { getItem, ITEMS, THEME_NAMES } from './items.ts';
import { Paints } from './paint.ts';
import { PART_NAMES, PARTS } from './parts.ts';
import type { PartId } from './parts.ts';
import { createPictures } from './pictures.ts';
import { MOST_POINTS } from './shared.ts';
import type { Action, MyPart, State } from './shared.ts';
import { BACK_Z, createStage, FRONT_Z } from './stage.ts';
import { EXACT_POINTS, REVEAL_MS, ROUNDS, WALK_MS } from './tuning.ts';
import './style.css';

/** After your first pick for a part, how long to see it on before the next part comes up. */
const NEXT_PART_MS = 500;
/** The cat's walk down the runway, out of WALK_MS. Then it poses. */
const STRUT_MS = 4200;
/** In the reveal: the secret outfit walks up, then the parts are counted one by one. */
const JOIN_MS = 1800;
const COUNT_FROM_MS = 2400;
const COUNT_EACH_MS = 750;
const COUNTED_MS = COUNT_FROM_MS + COUNT_EACH_MS * PARTS.length;
/** How far each cat stands from the middle in the reveal. */
const APART = 1.35;
/** This many points in a round gets confetti: half of what there is. */
const GOOD_ROUND = (PARTS.length * EXACT_POINTS) / 2;

const LENS = 32;

function el<K extends keyof HTMLElementTagNameMap = 'div'>(className: string, parent: HTMLElement, tag?: K): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag ?? 'div') as HTMLElementTagNameMap[K];
  node.className = className;
  parent.append(node);
  return node;
}
function setText(node: HTMLElement, text: string) {
  if (node.textContent !== text) node.textContent = text;
}
const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n));
const ease = (t: number) => t * t * (3 - 2 * t);

export const game: ClientGame<State, Action> = {
  mount({ root, me, players, send, voice }) {
    // First, because it throws if this device can't do 3D.
    // Chromebooks and 2-core laptops start with fewer pixels, no edge smoothing and a smaller crowd.
    const modest = /\bCrOS\b/.test(navigator.userAgent) || (navigator.hardwareConcurrency || 8) <= 2;
    const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const renderer = new THREE.WebGLRenderer({ antialias: !modest, powerPreference: 'high-performance' });
    let sharpness = Math.min(modest ? 1 : 2, window.devicePixelRatio || 1);
    renderer.setPixelRatio(sharpness);

    const wrap = el('kc', root);
    renderer.domElement.className = 'kc-canvas';
    wrap.append(renderer.domElement);

    // --- The scene ---

    const paints = new Paints();
    const pictures = createPictures(paints);
    const stage = createStage(modest);
    const cat = createCat(paints);
    const twin = createCat(paints);
    twin.group.visible = false;
    stage.scene.add(cat.group, twin.group);
    const camera = new THREE.PerspectiveCamera(LENS, 1, 0.1, 60);

    // A question mark in their color on each part a teammate is dressing.
    const infoOf = new Map(players.map((p) => [p.id, p]));
    const nameOf = (id: string) => (id === me ? 'You' : infoOf.get(id)?.name ?? 'Someone');
    const colorOf = (id: string) => infoOf.get(id)?.color ?? '#ffffff';
    const badgeMaps: THREE.Texture[] = [];
    function badge(color: string, text: string): THREE.SpriteMaterial {
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = 192;
      const g = canvas.getContext('2d')!;
      g.scale(2, 2);
      g.beginPath();
      g.arc(48, 48, 42, 0, Math.PI * 2);
      g.fillStyle = '#3a1458';
      if (text) g.fill();
      g.lineWidth = 8;
      g.strokeStyle = color;
      g.stroke();
      g.fillStyle = '#fff';
      g.font = '800 58px "Lilita One", sans-serif';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText(text, 48, 52);
      const map = new THREE.CanvasTexture(canvas);
      map.colorSpace = THREE.SRGBColorSpace;
      badgeMaps.push(map);
      return new THREE.SpriteMaterial({ map, depthTest: false, transparent: true });
    }
    /** Glows round the part you're dressing. */
    const here = new THREE.Sprite(badge('#ffc933', ''));
    here.renderOrder = 4;
    stage.scene.add(here);
    const badges = new Map(players.map((p) => [p.id, badge(p.color, '?')]));
    const mysteries = new Map(PARTS.map((part) => {
      const sprite = new THREE.Sprite();
      sprite.visible = false;
      sprite.renderOrder = 5;
      sprite.scale.setScalar(0.36);
      stage.scene.add(sprite);
      return [part, sprite] as const;
    }));

    // --- Words and buttons on top ---

    /** The top left: everything in a column, so a long clue pushes the rest down. */
    const info = el('kc-info', wrap);
    const top = el('kc-top', info);
    const themeChip = el('kc-theme', top);
    const roundChip = el('kc-round', top);
    const totalChip = el('kc-total', top);
    const clock = el('kc-clock', top);
    const clue = el('kc-clue', info);
    clue.setAttribute('role', 'status');

    const team = el('kc-team', info);
    const chips = new Map(players.map((p) => {
      const chip = el(`kc-chip${p.id === me ? ' is-me' : ''}`, team);
      chip.style.setProperty('--player', p.color);
      const icon = el('kc-icon', chip, 'span');
      el('kc-name', chip, 'span').textContent = nameOf(p.id);
      const done = el('kc-check', chip, 'span');
      done.textContent = '✔';
      done.setAttribute('aria-label', 'Done');
      const talk = el('kc-talk', chip, 'span');
      talk.textContent = '🗣️';
      talk.setAttribute('role', 'img');
      talk.setAttribute('aria-label', 'Talking');
      talk.hidden = true;
      return [p.id, { chip, icon, done, talk }] as const;
    }));
    const stopTalking = voice.onSpeaking((speaking) => {
      for (const [id, { talk }] of chips) talk.hidden = !speaking.has(id);
    });

    const card = el('kc-card', wrap);
    const cardRound = el('kc-card-round', card);
    const cardEmoji = el('kc-card-emoji', card);
    const cardTheme = el('kc-card-theme', card);
    const cardClue = el('kc-card-clue', card);
    const cardParts = el('kc-card-parts', card);

    const panel = el('kc-panel', wrap);
    const partRow = el('kc-parts', panel);
    const partTitle = el('kc-part-title', panel);
    const grid = el('kc-items', panel);
    const itemButtons = Array.from({ length: 6 }, (_, i) => {
      const button = el('kc-item', grid, 'button');
      button.type = 'button';
      const picture = el('', button, 'img');
      picture.alt = '';
      picture.draggable = false;
      button.addEventListener('click', () => tryOn(i));
      return { button, picture };
    });
    const doneButton = el('kc-done', panel, 'button');
    doneButton.type = 'button';
    doneButton.textContent = 'Done!';
    doneButton.addEventListener('click', finish);
    const waiting = el('kc-waiting', wrap);

    const labels = ['Our cat', 'Secret outfit'].map((text, i) => {
      const label = el(`kc-label${i ? ' is-secret' : ''}`, wrap);
      label.textContent = text;
      return label;
    });
    const tally = el('kc-tally', wrap);
    const cells = new Map(PARTS.map((part) => {
      const cell = el('kc-cell', tally);
      const head = el('kc-cell-head', cell);
      el('kc-icon', head, 'span').innerHTML = partIcon([part]);
      const by = el('kc-cell-by', head, 'span');
      const pair = el('kc-pair', cell);
      const ours = el('', pair, 'img');
      const theirs = el('is-secret', pair, 'img');
      const points = el('kc-cell-points', cell);
      return [part, { cell, by, ours, theirs, points }] as const;
    }));
    const sum = el('kc-sum', info);
    sum.setAttribute('role', 'status');

    const over = el('kc-over', wrap);
    el('kc-over-title', over).textContent = 'What a show!';
    const starRow = el('kc-stars', over);
    const overTotal = el('kc-over-total', over);
    const overRounds = el('kc-over-rounds', over);
    const overNote = el('kc-over-note', over);

    // Clicks shouldn't take the keyboard away from the game.
    wrap.addEventListener('mousedown', (e) => e.preventDefault());

    // --- What we know ---

    let latest: State | null = null;
    /** When the phase, or your time to dress, ends on this device's clock. */
    let endsAt = 0;
    let phaseAt = performance.now();
    /** What you've tried on this round, shown before the server hears of it. */
    const tried = new Map<PartId, string>();
    let focus: Focus = { row: 'items', item: 0, part: 0 };
    let saidDone = false;
    let nextPart = 0;
    let counted = 0;
    let partied = false;

    const mine = (): MyPart[] => latest?.mine ?? [];
    const amDone = () => saidDone || !!latest?.team.find((t) => t.id === me)?.done;
    const dressing = () => latest?.phase === 'dress' && mine().length > 0 && !amDone() && performance.now() < endsAt;
    const canFinish = () => mine().every((m) => tried.has(m.part));

    /** Forgets about moving on to the next part. */
    function stay() {
      clearTimeout(nextPart);
      nextPart = 0;
    }

    function tryOn(i: number) {
      const current = mine()[focus.part];
      const item = current?.choices[i];
      if (!dressing() || !latest || !current || !item) return;
      focus = { ...focus, row: 'items', item: i };
      // Tapping the same one twice shouldn't stop the next part coming up.
      if (tried.get(current.part) === item) return showPanel();
      const moveOn = nextPart !== 0 || !tried.has(current.part);
      tried.set(current.part, item);
      send({ pick: { round: latest.round, part: current.part, item } });
      stay();
      if (moveOn) nextPart = window.setTimeout(goToNextPart, NEXT_PART_MS);
      showPanel();
    }

    /** Your next part with nothing on it, or Done! once they all have something. */
    function goToNextPart() {
      nextPart = 0;
      if (!dressing()) return;
      const all = mine();
      const order = all.map((_, i) => (focus.part + 1 + i) % all.length);
      const next = order.find((i) => !tried.has(all[i]!.part));
      focus = next === undefined ? { ...focus, row: 'done' } : { row: 'items', item: 0, part: next };
      showPanel();
    }

    function goToPart(i: number) {
      stay();
      if (!dressing()) return;
      focus = { row: 'items', item: 0, part: i };
      showPanel();
    }

    function finish() {
      if (!dressing() || !canFinish() || !latest) return;
      saidDone = true;
      stay();
      send({ done: latest.round });
      show(latest);
    }

    const keysUsed = () => wrap.classList.add('is-keys');
    wrap.addEventListener('pointerdown', () => wrap.classList.remove('is-keys'));
    const controls = createControls({
      step(direction) {
        keysUsed();
        if (!dressing()) return;
        stay();
        const tops = itemButtons.map(({ button }) => button.offsetTop);
        focus = moveFocus(focus, direction, {
          parts: mine().length, items: itemButtons.length, columns: tops.filter((y) => y === tops[0]).length, canFinish: canFinish(),
        });
        showPanel();
      },
      press() {
        keysUsed();
        if (focus.row === 'items') tryOn(focus.item);
        else if (focus.row === 'done') finish();
        else if (dressing()) {
          focus = { ...focus, row: 'items' };
          showPanel();
        }
      },
      turn(by) {
        keysUsed();
        if (!dressing()) return;
        stay();
        focus = turnPart(focus, by, mine().length);
        showPanel();
      },
    });

    // --- Showing it ---

    let tabsFor = '';
    function showPanel() {
      const all = mine();
      const current = all[focus.part];
      panel.hidden = !dressing();
      info.classList.toggle('is-beside', !panel.hidden);
      if (panel.hidden || !current) return;
      const key = all.map((m) => m.part).join();
      if (tabsFor !== key) {
        tabsFor = key;
        partRow.replaceChildren(...all.map(({ part }, i) => {
          const tab = el('kc-part', partRow, 'button');
          tab.type = 'button';
          tab.title = PART_NAMES[part];
          tab.setAttribute('aria-label', PART_NAMES[part]);
          tab.innerHTML = partIcon([part]);
          tab.addEventListener('click', () => goToPart(i));
          return tab;
        }));
      }
      partRow.hidden = all.length < 2;
      [...partRow.children].forEach((tab, i) => {
        tab.classList.toggle('is-on', i === focus.part);
        tab.classList.toggle('is-dressed', tried.has(all[i]!.part));
        tab.classList.toggle('is-focus', focus.row === 'parts' && i === focus.part);
      });
      setText(partTitle, PART_NAMES[current.part]);
      itemButtons.forEach(({ button, picture }, i) => {
        const id = current.choices[i]!;
        const url = pictures.of(id);
        if (picture.src !== url) picture.src = url;
        const { name } = getItem(id);
        button.title = name;
        button.setAttribute('aria-label', name);
        const on = tried.get(current.part) === id;
        button.classList.toggle('is-on', on);
        button.setAttribute('aria-pressed', String(on));
        button.classList.toggle('is-focus', focus.row === 'items' && i === focus.item);
      });
      doneButton.disabled = !canFinish();
      doneButton.classList.toggle('is-focus', focus.row === 'done');
      setText(doneButton, canFinish() ? 'Done!' : all.length > 1 ? `${all.filter((m) => tried.has(m.part)).length} of ${all.length}` : 'Pick one');
      // Your own picks, on the cat.
      for (const part of PARTS) cat.wear(part, tried.get(part) ?? null);
    }

    /** Upright, the theme's card sits above the team's names, however many rows they take. */
    function placeCard() {
      if (!card.hidden) card.style.marginBottom = wrap.classList.contains('is-wide') ? '' : `${info.offsetHeight + 20}px`;
    }

    const list = (names: string[]) => (names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`);

    function show(state: State) {
      const { phase } = state;
      const theme = THEME_NAMES[state.theme];
      wrap.dataset.phase = phase;
      setText(themeChip, `${theme.emoji} ${theme.name}`);
      setText(roundChip, `Round ${state.round + 1}/${ROUNDS}`);
      setText(clue, `🤫 ${state.clue}`);
      clue.hidden = phase === 'over' || phase === 'theme';

      for (const [id, { chip, icon, done }] of chips) {
        const mate = state.team.find((t) => t.id === id);
        chip.classList.toggle('is-gone', !mate);
        done.hidden = !(phase === 'dress' && mate && (mate.done || (id === me && saidDone)));
        const parts = mate?.parts.join() ?? '';
        if (icon.dataset.parts !== parts) {
          icon.dataset.parts = parts;
          icon.innerHTML = partIcon(mate?.parts ?? []);
        }
      }
      team.hidden = players.length < 2 || phase === 'reveal' || phase === 'over' || phase === 'walk';

      card.hidden = phase !== 'theme';
      if (phase === 'theme') {
        setText(cardRound, `Round ${state.round + 1} of ${ROUNDS}`);
        setText(cardEmoji, theme.emoji);
        setText(cardTheme, `${theme.name}!`);
        setText(cardClue, `🤫 ${state.clue}`);
        const parts = state.team.find((t) => t.id === me)?.parts ?? [];
        cardParts.innerHTML = `${partIcon(parts)}<span></span>`;
        cardParts.lastElementChild!.textContent = parts.length === PARTS.length
          ? 'You dress the whole cat!'
          : `You dress: ${list(parts.map((p) => PART_NAMES[p].toLowerCase()))}`;
        placeCard();
      }

      showPanel();
      waiting.hidden = !(phase === 'dress' && panel.hidden);
      if (!waiting.hidden) {
        const slow = state.team.filter((t) => !t.done && t.id !== me).map((t) => nameOf(t.id));
        setText(waiting, slow.length ? `All set! Waiting for ${list(slow)}…` : 'All set! Here she comes…');
      }

      for (const [part, sprite] of mysteries) {
        const mate = state.team.find((t) => t.id !== me && t.parts.includes(part));
        sprite.visible = (phase === 'dress' || phase === 'theme') && !!mate;
        if (mate) sprite.material = badges.get(mate.id)!;
      }

      if (state.outfit) for (const part of PARTS) cat.wear(part, state.outfit[part].item);
      if (state.secret) for (const part of PARTS) twin.wear(part, state.secret[part]);
      tally.hidden = phase !== 'reveal';
      if (phase === 'reveal' && state.outfit && state.secret && state.points) {
        for (const [part, { cell, by, ours, theirs, points }] of cells) {
          const worn = state.outfit[part];
          ours.src = pictures.of(worn.item);
          ours.alt = getItem(worn.item).name;
          theirs.src = pictures.of(state.secret[part]);
          theirs.alt = `Secret: ${getItem(state.secret[part]).name}`;
          setText(by, worn.random ? '🎲 Random' : players.length > 1 ? nameOf(worn.by) : '');
          by.style.color = worn.random ? '#ffffff' : colorOf(worn.by);
          setText(points, `+${state.points[part]}`);
          cell.dataset.points = String(state.points[part]);
        }
      }

      over.hidden = phase !== 'over';
      if (phase === 'over') {
        const total = state.scores.reduce((a, b) => a + b, 0);
        const stars = state.stars ?? 1;
        starRow.setAttribute('role', 'img');
        starRow.setAttribute('aria-label', `${stars} of 5 stars`);
        starRow.innerHTML = Array.from({ length: 5 }, (_, i) => `<span class="${i < stars ? 'is-lit' : ''}" style="--i:${i}">★</span>`).join('');
        setText(overTotal, `${total} of ${MOST_POINTS} points`);
        overRounds.replaceChildren(...state.scores.map((score, i) => {
          const chip = el('', overRounds, 'span');
          chip.textContent = `Round ${i + 1}: ${score}`;
          return chip;
        }));
        setText(overNote, stars === 5 ? 'Purrfect! You know this cat inside out.' : 'Can you beat it next time?');
      }
    }

    /** Points added up so far, as the parts are counted. */
    function showCount(state: State, at: number) {
      const upTo = clamp(Math.floor((at - COUNT_FROM_MS) / COUNT_EACH_MS) + 1, 0, PARTS.length);
      let points = 0;
      PARTS.forEach((part, i) => {
        cells.get(part)!.cell.classList.toggle('is-counted', i < upTo);
        if (i < upTo) points += state.points![part];
      });
      counted = upTo;
      sum.hidden = upTo === 0;
      setText(sum, upTo < PARTS.length ? `+${points}` : `+${points} of ${PARTS.length * EXACT_POINTS}!`);
      sum.classList.toggle('is-final', upTo === PARTS.length);
    }

    // --- Every frame ---

    /** Where the camera is, gliding to where it should be: how much it must fit in, round what, and where on screen. */
    const shot = { x: 0, y: 1.35, z: 0, far: 12, left: 0, up: 0 };
    let settled = false;
    const spot = new THREE.Vector3();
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

    /** The part of the screen that no panel covers, in pixels. */
    function freeSpace() {
      const all = wrap.getBoundingClientRect();
      const free = { left: 0, right: all.width, top: 0, bottom: all.height };
      const phase = latest?.phase;
      const wide = wrap.classList.contains('is-wide');
      // On a wide screen the words are in the corner, clear of the cat.
      if (wide) free.top = wrap.classList.contains('is-short') || phase === 'over' ? 0 : 50;
      else if (phase !== 'theme' && phase !== 'over') free.top = info.getBoundingClientRect().bottom - all.top;
      if (wide && phase === 'theme' && !team.hidden) free.bottom = team.getBoundingClientRect().top - all.top;
      for (const node of [card, panel, tally, waiting, over]) {
        if (node.hidden) continue;
        const r = node.getBoundingClientRect();
        // On a wide screen the panel is down the right. Otherwise it's along the bottom.
        if (wide && (node === card || node === panel || node === over)) free.right = Math.min(free.right, r.left - all.left);
        else free.bottom = Math.min(free.bottom, r.top - all.top);
      }
      if (free.bottom - free.top < 80) free.top = Math.max(0, free.bottom - 80);
      return free;
    }

    let warm = 0;
    let frame = requestAnimationFrame(function draw(now) {
      frame = requestAnimationFrame(draw);
      controls.poll(now);
      const elapsed = Math.max(0, now - lastFrame) / 1000;
      const dt = Math.min(0.1, elapsed);
      lastFrame = now;
      const width = wrap.clientWidth;
      const height = wrap.clientHeight;
      if (!latest || !width || !height) return;
      // Take the items' photos one a frame while nothing much is happening, so the first part opens at once.
      if (warm < ITEMS.length) pictures.of(ITEMS[warm++]!.id);
      else if (elapsed < 0.5) easeOff(elapsed);
      const time = now / 1000;
      const { phase } = latest;
      const at = now - phaseAt;

      // The clock, and time running out.
      const left = Math.max(0, endsAt - now);
      clock.hidden = phase !== 'dress' || amDone();
      if (!clock.hidden) {
        const seconds = Math.ceil(left / 1000);
        setText(clock, String(seconds));
        clock.classList.toggle('is-low', seconds <= 5);
        if (left === 0 && !panel.hidden) show(latest);
      }

      // Where the cats are and what they're doing.
      let mood: Mood = 'idle';
      let cheer = 0;
      cat.group.position.set(0, 0, FRONT_Z);
      cat.group.rotation.y = 0;
      twin.group.visible = phase === 'reveal';
      const total = latest.scores.at(-1) ?? 0;
      if (phase === 'walk') {
        const t = clamp(at / STRUT_MS, 0, 1);
        mood = t < 1 ? 'walk' : 'pose';
        cat.group.position.z = BACK_Z + (FRONT_Z - BACK_Z) * t;
        // A twirl at the end, to show off the tail.
        if (t === 1) cat.group.rotation.y = ease(clamp((at - STRUT_MS - 200) / 1100, 0, 1)) * Math.PI * 2;
        cheer = 0.35 + t * 0.3;
      } else if (phase === 'reveal') {
        const t = ease(clamp(at / JOIN_MS, 0, 1));
        cat.group.position.x = -APART * t;
        twin.group.position.set(APART, 0, -5 + 5 * t);
        const finished = at > COUNTED_MS;
        mood = finished && total >= GOOD_ROUND ? 'cheer' : 'pose';
        twin.pose(time + 1.3, t < 1 ? 'walk' : 'pose');
        cheer = finished ? clamp(total / 24, 0.2, 1) : 0.15;
        if (Math.floor((at - COUNT_FROM_MS) / COUNT_EACH_MS) + 1 !== counted || at < COUNT_FROM_MS) showCount(latest, at);
        if (finished && !partied) {
          partied = true;
          if (total >= GOOD_ROUND && !calm) stage.celebrate();
        }
      } else if (phase === 'over') {
        mood = 'cheer';
        cheer = 1;
        if (!partied) {
          partied = true;
          if (!calm) stage.celebrate();
        }
      }
      if (phase !== 'reveal') sum.hidden = true;
      cat.pose(time, mood);
      for (const [part, sprite] of mysteries) {
        if (!sprite.visible) continue;
        cat.where(part, sprite.position);
        sprite.position.z += 0.4;
        if (part === 'head') sprite.position.y += 0.6;
        sprite.position.y += Math.sin(time * 2.4 + sprite.position.x * 4) * 0.02;
      }
      stage.spotlight([cat, twin]);
      stage.update(time, dt, cheer);

      // The camera: fit the cats into the space that's free.
      const free = freeSpace();
      const w = Math.max(60, free.right - free.left);
      const h = Math.max(60, free.bottom - free.top);
      let needW = 2.9, needH = 3.2, y = 1.4, x = 0;
      const current = phase === 'dress' && !panel.hidden ? mine()[focus.part] : undefined;
      if (current) {
        // Lean in toward the part you're dressing.
        cat.where(current.part, spot);
        x = spot.x * 0.25;
        y += (spot.y - y) * 0.2;
        needW = 2.75;
        needH = 3.15;
      } else if (phase === 'reveal') {
        needW = 5.4;
        needH = 3.7;
        y = 1.3;
        x = 0.1;
      }
      here.visible = !!current;
      if (current) {
        here.position.copy(spot);
        here.position.z += 0.4;
        here.scale.setScalar((current.part === 'head' ? 1.5 : current.part === 'top' || current.part === 'pants' ? 0.95 : 0.62) * (1 + Math.sin(time * 5) * 0.05));
      }
      const tan = Math.tan((LENS * Math.PI) / 360);
      const far = Math.max((needH * height) / h, (needW * height) / w) / (2 * tan);
      const want = { x, y, z: FRONT_Z, far, left: width / 2 - (free.left + free.right) / 2, up: height / 2 - (free.top + free.bottom) / 2 };
      const k = settled ? 1 - Math.exp(-5 * dt) : 1;
      settled = true;
      for (const key of ['x', 'y', 'z', 'far', 'left', 'up'] as const) shot[key] += (want[key] - shot[key]) * k;
      camera.aspect = width / height;
      camera.position.set(shot.x, shot.y + shot.far * 0.09, shot.z + shot.far);
      camera.lookAt(shot.x, shot.y, shot.z);
      stage.fogFrom(shot.far);
      camera.setViewOffset(width, height, shot.left, shot.up, width, height);

      [cat, twin].forEach((c, i) => {
        const label = labels[i]!;
        label.hidden = phase !== 'reveal' || at < JOIN_MS;
        if (label.hidden) return;
        spot.set(c.group.position.x, 0, 0.5).project(camera);
        label.style.left = `${((spot.x + 1) / 2) * width}px`;
        label.style.top = `${Math.min(((1 - spot.y) / 2) * height, free.bottom - 34)}px`;
      });
      renderer.render(stage.scene, camera);
    });

    const resizer = new ResizeObserver(() => {
      const { clientWidth: width, clientHeight: height } = wrap;
      if (!width || !height) return;
      const wide = width > height * 1.05;
      wrap.classList.toggle('is-wide', wide);
      wrap.classList.toggle('is-short', height < 460);
      wrap.classList.toggle('is-low', !wide && height < 620);
      wrap.classList.toggle('is-tight', (wide ? width - Math.min(width / 2, 520) : width) < 430);
      renderer.setSize(width, height, false);
      settled = false;
      placeCard();
    });
    resizer.observe(wrap);

    return {
      update(state) {
        const now = performance.now();
        const before = latest;
        latest = state;
        endsAt = now + state.left;
        if (!before || before.round !== state.round || before.phase !== state.phase) {
          // If we joined partway through, start partway through.
          const lasts = state.phase === 'walk' ? WALK_MS : state.phase === 'reveal' ? REVEAL_MS : state.left;
          phaseAt = now - Math.max(0, lasts - state.left);
          partied = false;
          counted = -1;
          if (state.phase === 'theme') {
            for (const part of PARTS) cat.wear(part, null);
          }
          if (state.phase === 'dress') {
            tried.clear();
            stay();
            saidDone = false;
            for (const m of state.mine ?? []) if (m.pick) tried.set(m.part, m.pick);
            focus = { row: 'items', item: 0, part: Math.max(0, (state.mine ?? []).findIndex((m) => !m.pick)) };
          }
        }
        const total = state.scores.reduce((a, b) => a + b, 0) - (state.phase === 'reveal' ? state.scores.at(-1) ?? 0 : 0);
        setText(totalChip, `⭐ ${total}`);
        show(state);
      },
      destroy() {
        cancelAnimationFrame(frame);
        stay();
        resizer.disconnect();
        controls.destroy();
        stopTalking();
        cat.dispose();
        twin.dispose();
        stage.dispose();
        pictures.dispose();
        paints.dispose();
        for (const material of badges.values()) material.dispose();
        here.material.dispose();
        for (const map of badgeMaps) map.dispose();
        renderer.dispose();
        renderer.forceContextLoss();
        wrap.remove();
      },
    };
  },
};
