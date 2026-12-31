import * as THREE from 'three';
import type { ClientContext } from '@lobster/game-sdk';
import { createCat } from './cat.ts';
import type { Mood } from './cat.ts';
import { createControls } from './controls.ts';
import { moveFocus, turnPart } from './focus.ts';
import type { Focus } from './focus.ts';
import { partIcon } from './icons.ts';
import { getItem } from './items.ts';
import type { Band } from './music.ts';
import { PART_NAMES, PARTS } from './parts.ts';
import type { PartId } from './parts.ts';
import { createPicker } from './picker.ts';
import { earnsWin, MOST_POINTS } from './shared.ts';
import type { Action, MyPart, MysteryState } from './shared.ts';
import { BACK_Z, FRONT_Z } from './stage.ts';
import { clamp, ease, el, list, setText } from './studio.ts';
import type { Shot, Studio } from './studio.ts';
import { TEAM_TITLES } from './titles.ts';
import { EXACT_POINTS, REVEAL_MS, WALK_MS, WIN_STARS } from './tuning.ts';

/** Mystery Makeover's screens: picking your parts, the walk, the counting and the stars. */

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
/** At the end the stars light up one by one from here, and confetti falls again this often. */
const STARS_FROM_MS = 300;
const STAR_EACH_MS = 350;
const CONFETTI_EACH_MS = 5000;

export function createMysteryScreen(studio: Studio, { me, players, send }: ClientContext<Action>) {
  const { wrap, paints, pictures, stage, sounds, calm, badge, nameOf, colorOf, info, totalChip, clock, clue, team, chips, card, cardFoot } = studio;
  const cat = createCat(paints);
  const twin = createCat(paints);
  twin.group.visible = false;
  stage.scene.add(cat.group, twin.group);

  // A question mark in their color on each part a teammate is dressing.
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

  const picker = createPicker(wrap, { tab: goToPart, item: tryOn, button: finish });
  const { panel } = picker;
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
  const overWin = el('kc-over-win', over);
  const overTotal = el('kc-over-total', over);
  const overRounds = el('kc-over-rounds', over);
  const titles = el('kc-titles', over);
  const overNote = el('kc-over-note', over);

  // --- What we know ---

  let latest: MysteryState | null = null;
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
    sounds.pick();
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
    sounds.turn();
    focus = { row: 'items', item: 0, part: i };
    showPanel();
  }

  function finish() {
    if (!dressing() || !canFinish() || !latest) return;
    saidDone = true;
    sounds.done();
    stay();
    send({ done: latest.round });
    show(latest);
  }

  const keysUsed = () => wrap.classList.add('is-keys');
  const controls = createControls({
    step(direction) {
      keysUsed();
      if (!dressing()) return;
      stay();
      focus = moveFocus(focus, direction, {
        parts: mine().length, items: mine()[focus.part]!.choices.length, columns: picker.columns(), canFinish: canFinish(),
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
      sounds.turn();
      focus = turnPart(focus, by, mine().length);
      showPanel();
    },
  });

  // --- Showing it ---

  function showPanel() {
    const all = mine();
    const current = all[focus.part];
    panel.hidden = !dressing();
    info.classList.toggle('is-beside', !panel.hidden);
    if (panel.hidden || !current) return;
    picker.show({
      tabs: all.map(({ part }) => ({ name: PART_NAMES[part], icon: partIcon([part]), dressed: tried.has(part) })),
      tab: focus.part,
      title: PART_NAMES[current.part],
      items: current.choices.map((id) => ({ picture: pictures.of(id), name: getItem(id).name, on: tried.get(current.part) === id })),
      button: {
        text: canFinish() ? 'Done!' : all.length > 1 ? `${all.filter((m) => tried.has(m.part)).length} of ${all.length}` : 'Pick one',
        ready: canFinish(),
      },
      focus,
    });
    // Your own picks, on the cat.
    for (const part of PARTS) cat.wear(part, tried.get(part) ?? null);
  }

  function show(state: MysteryState) {
    const { phase } = state;
    wrap.dataset.phase = phase;
    studio.showTop(state.theme, state.round);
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
      const parts = state.team.find((t) => t.id === me)?.parts ?? [];
      cardFoot.innerHTML = `${partIcon(parts)}<span></span>`;
      cardFoot.lastElementChild!.textContent = parts.length === PARTS.length
        ? 'You dress the whole cat!'
        : `You dress: ${list(parts.map((p) => PART_NAMES[p].toLowerCase()))}`;
      studio.showCard(state.theme, state.round, `🤫 ${state.clue}`);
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
      over.style.setProperty('--from', `${(STARS_FROM_MS + stars * STAR_EACH_MS) / 1000}s`);
      const win = earnsWin(stars);
      setText(overWin, win ? '👑 That earns a win!' : `Nice try! ${WIN_STARS} stars earns a 👑 win.`);
      overWin.classList.toggle('is-won', win);
      setText(overTotal, `${total} of ${MOST_POINTS} points`);
      overRounds.replaceChildren(...state.scores.map((score, i) => {
        const chip = el('', overRounds, 'span');
        chip.textContent = `Round ${i + 1}: ${score}`;
        return chip;
      }));
      const won = state.titles ?? [];
      titles.hidden = won.length === 0;
      const key = JSON.stringify(won);
      if (titles.dataset.for !== key) {
        titles.dataset.for = key;
        titles.replaceChildren(...won.map(({ title, by }, i) => {
          const { emoji, name, why } = TEAM_TITLES[title];
          const node = el(`kc-title${by.includes(me) ? ' is-mine' : ''}`, titles);
          node.style.setProperty('--i', String(i));
          el('kc-title-emoji', node).textContent = emoji;
          el('kc-title-name', node).textContent = name;
          el('kc-title-why', node).textContent = why;
          const who = el('kc-title-by', node);
          who.textContent = by.length === state.team.length ? 'Everyone!' : list([...by].sort((a, b) => Number(b === me) - Number(a === me)).map(nameOf));
          who.style.color = by.length === 1 ? colorOf(by[0]!) : '';
          return node;
        }));
      }
      setText(overNote, stars === 5 ? 'Purrfect! You know this cat inside out.' : 'Can you beat it next time?');
    }
  }

  /** Points added up so far, as the parts are counted. */
  function showCount(state: MysteryState, at: number) {
    const upTo = clamp(Math.floor((at - COUNT_FROM_MS) / COUNT_EACH_MS) + 1, 0, PARTS.length);
    let points = 0;
    PARTS.forEach((part, i) => {
      cells.get(part)!.cell.classList.toggle('is-counted', i < upTo);
      if (i < upTo) points += state.points![part];
    });
    if (upTo === counted + 1 && upTo > 0) sounds.points(state.points![PARTS[upTo - 1]!]);
    counted = upTo;
    sum.hidden = upTo === 0;
    setText(sum, upTo < PARTS.length ? `+${points}` : `+${points} of ${PARTS.length * EXACT_POINTS}!`);
    sum.classList.toggle('is-final', upTo === PARTS.length);
  }

  // --- Every frame ---

  const spot = new THREE.Vector3();
  studio.start((now, dt) => {
    controls.poll(now);
    if (!latest) return;
    const time = now / 1000;
    const { phase } = latest;
    const at = now - phaseAt;

    // The clock, and time running out.
    const left = Math.max(0, endsAt - now);
    clock.hidden = phase !== 'dress' || amDone();
    if (!clock.hidden) {
      studio.showClock(left);
      if (left === 0 && !panel.hidden) show(latest);
    }

    // Where the cats are and what they're doing.
    let mood: Mood = 'idle';
    let cheer = 0;
    let band: Band = 'dress';
    let photos = 0;
    if (phase === 'theme' && studio.once('card', at, 150)) sounds.card();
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
      band = 'strut';
      photos = t < 1 ? 1.2 : 2.6;
      if (studio.once('meow', at, 700)) sounds.meow(0);
      if (studio.once('ooh', at, STRUT_MS)) sounds.ooh();
    } else if (phase === 'reveal') {
      const t = ease(clamp(at / JOIN_MS, 0, 1));
      cat.group.position.x = -APART * t;
      twin.group.position.set(APART, 0, -5 + 5 * t);
      const finished = at > COUNTED_MS;
      mood = finished && total >= GOOD_ROUND ? 'cheer' : 'pose';
      twin.pose(time + 1.3, t < 1 ? 'walk' : 'pose');
      cheer = finished ? clamp(total / 24, 0.2, 1) : 0.15;
      if (Math.floor((at - COUNT_FROM_MS) / COUNT_EACH_MS) + 1 !== counted || at < COUNT_FROM_MS) showCount(latest, at);
      if (finished && total >= GOOD_ROUND) [band, photos] = ['party', 1.6];
      if (studio.once('twin', at, JOIN_MS / 2)) sounds.meow(4);
      if (studio.once('counted', at, COUNTED_MS)) (total >= GOOD_ROUND ? sounds.cheer : sounds.never)();
      if (finished && !partied) {
        partied = true;
        if (total >= GOOD_ROUND && !calm) stage.celebrate();
      }
    } else if (phase === 'over') {
      mood = 'cheer';
      cheer = 1;
      [band, photos] = ['party', 1.2];
      if (studio.once('cheer', at)) sounds.cheer();
      for (let i = 0; i < (latest.stars ?? 1); i++) if (studio.once(`star ${i}`, at, STARS_FROM_MS + i * STAR_EACH_MS)) sounds.star(i);
      if (!calm && studio.once(`confetti ${Math.floor(at / CONFETTI_EACH_MS)}`, at % CONFETTI_EACH_MS)) stage.celebrate();
    }
    if (phase !== 'reveal') sum.hidden = true;
    studio.mood(band, photos);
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
    const shot: Shot = { needW: 2.9, needH: 3.4, y: 1.5, x: 0 };
    const current = phase === 'dress' && !panel.hidden ? mine()[focus.part] : undefined;
    if (current) {
      // Lean in toward the part you're dressing.
      cat.where(current.part, spot);
      shot.x = spot.x * 0.25;
      shot.y += (spot.y - shot.y) * 0.2;
      shot.needW = 2.75;
      shot.needH = 3.35;
    } else if (phase === 'reveal') {
      Object.assign(shot, { needW: 5.4, needH: 3.8, y: 1.38, x: 0.1 });
    }
    studio.circle(current ? current.part : null, spot, time);
    const free = studio.aim(shot, {
      beside: [card, panel, over],
      below: phase === 'theme' && wrap.classList.contains('is-wide') ? [tally, waiting, team] : [tally, waiting],
      words: phase !== 'theme' && phase !== 'over',
      bar: phase !== 'over',
    }, dt);
    [cat, twin].forEach((c, i) => {
      const label = labels[i]!;
      label.hidden = phase !== 'reveal' || at < JOIN_MS;
      if (!label.hidden) studio.stick(label, c.group.position.x, free.bottom);
    });
  });

  return {
    update(state: MysteryState) {
      const now = performance.now();
      const before = latest;
      latest = state;
      endsAt = now + state.left;
      if (!before || before.round !== state.round || before.phase !== state.phase) {
        // If we joined partway through, start partway through.
        const lasts = state.phase === 'walk' ? WALK_MS : state.phase === 'reveal' ? REVEAL_MS : state.left;
        studio.newPhase();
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
      stay();
      controls.destroy();
      cat.dispose();
      twin.dispose();
      for (const material of badges.values()) material.dispose();
    },
  };
}
