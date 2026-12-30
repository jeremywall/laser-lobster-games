import * as THREE from 'three';
import type { ClientContext } from '@lobster/game-sdk';
import { createCat } from './cat.ts';
import type { Mood } from './cat.ts';
import { COAT_COLORS, COAT_PAINT, COAT_PATTERNS, HOUSE_COAT, PATTERN_NAMES } from './coats.ts';
import type { Coat } from './coats.ts';
import { createControls } from './controls.ts';
import { moveFocus, turnPart } from './focus.ts';
import type { Focus } from './focus.ts';
import { partIcon } from './icons.ts';
import { closet } from './items.ts';
import type { Band } from './music.ts';
import { FEET, isFoot, kindOf, PART_NAMES, PARTS } from './parts.ts';
import type { PartId, PerPart } from './parts.ts';
import { createPicker } from './picker.ts';
import type { Action, ContestState } from './shared.ts';
import { BACK_Z, FRONT_Z } from './stage.ts';
import { clamp, ease, el, list, setText } from './studio.ts';
import type { Shot, Studio } from './studio.ts';
import { starTitleWords } from './titles.ts';
import { CAT_WALK_MS, OVER_MS, RESULTS_MS } from './tuning.ts';

/** A Style Contest's screens: dressing your own cat, the runway, voting and the results. */

/** Each cat's walk down the runway, out of CAT_WALK_MS. Then it twirls and poses. */
const STRUT_MS = 3000;
/** The spotlights go down this long before and after the next cat comes on. */
const BLACKOUT_MS = 280;
/** At the end, confetti falls again this often. */
const CONFETTI_EACH_MS = 5000;

/** What you can change: your cat's fur, then the eight parts. */
const TABS = ['fur', ...PARTS] as const;

export function createContestScreen(studio: Studio, { me, players, send }: ClientContext<Action>) {
  const { wrap, paints, pictures, stage, sounds, calm, nameOf, colorOf, info, totalChip, clock, clue, team, chips, card, cardFoot } = studio;
  wrap.dataset.mode = 'style';
  clue.hidden = true;
  const cat = createCat(paints);
  stage.scene.add(cat.group);

  // --- Words and buttons on top ---

  const curtain = el('kc-blackout', wrap);
  const picker = createPicker(wrap, { tab: goToTab, item: press, button: next });
  const { panel } = picker;
  /** Which cat is on, or who we're waiting for. */
  const banner = el('kc-waiting', wrap);
  banner.setAttribute('role', 'status');
  const label = el('kc-label is-secret', wrap);

  const board = el('kc-board', wrap);
  const boardTitle = el('kc-board-title', board);
  boardTitle.setAttribute('role', 'status');
  const boardCats = el('kc-board-cats', board);

  const over = el('kc-over', wrap);
  const overTitle = el('kc-over-title', over);
  overTitle.setAttribute('role', 'status');
  const standings = el('kc-standings', over);
  const overNote = el('kc-over-note', over);

  // --- What we know ---

  let latest: ContestState | null = null;
  /** When the phase ends on this device's clock. */
  let endsAt = 0;
  let phaseAt = performance.now();
  /** Your own cat, shown before the server hears of a change. */
  let items: Partial<PerPart<string>> = {};
  let coat: Coat = HOUSE_COAT;
  let voted: number | null = null;
  let focus: Focus = { row: 'items', item: 0, part: 0 };
  let saidDone = false;

  const amDone = () => saidDone || !!latest?.players.find((p) => p.id === me)?.done;
  const dressing = () => latest?.phase === 'dress' && !!latest.mine && !amDone() && performance.now() < endsAt;
  const voting = () => latest?.phase === 'vote' && !!latest.cats && latest.players.some((p) => p.id === me) && performance.now() < endsAt;
  const allOn = () => PARTS.every((part) => items[part]);

  /** What there is to choose from on this tab. */
  function choices() {
    const tab = TABS[focus.part]!;
    if (tab !== 'fur') {
      return closet(kindOf(tab)).map(({ id, name }) => ({ picture: pictures.of(id), name, on: items[tab] === id, choose: () => wear(tab, id) }));
    }
    return [
      ...COAT_COLORS.map((color) => ({
        picture: pictures.coat({ color, pattern: 'plain' }), name: `${COAT_PAINT[color].name} fur`, on: coat.color === color,
        choose: () => dye({ ...coat, color }),
      })),
      ...COAT_PATTERNS.map((pattern) => ({
        picture: pictures.coat({ color: coat.color, pattern }), name: PATTERN_NAMES[pattern], on: coat.pattern === pattern,
        choose: () => dye({ ...coat, pattern }),
      })),
    ];
  }

  function wear(part: PartId, item: string) {
    if (items[part] === item) return;
    items = { ...items, [part]: item };
    sounds.pick();
    send({ pick: { round: latest!.round, part, item } });
  }
  function dye(to: Coat) {
    if (coat.color === to.color && coat.pattern === to.pattern) return;
    coat = to;
    sounds.pick();
    send({ coat: { round: latest!.round, ...to } });
  }

  function press(i: number) {
    if (dressing()) {
      focus = { ...focus, row: 'items', item: i };
      choices()[i]?.choose();
      showPanel();
    } else if (voting() && latest && i < latest.cats!.length) {
      focus = { row: 'items', item: i, part: 0 };
      if (i !== latest.yours && i !== voted) {
        voted = i;
        sounds.vote();
        send({ vote: { round: latest.round, cat: i } });
      }
      showPanel();
    }
  }

  /** Where the ring starts on a tab: on what you're wearing, or on the last shoe you chose, to make a set. */
  function open(part: number) {
    const tab = TABS[part]!;
    const on = tab === 'fur' ? undefined
      : items[tab] ?? (isFoot(tab) ? [...FEET].reverse().map((foot) => items[foot]).find(Boolean) : undefined);
    const at = tab === 'fur' ? COAT_COLORS.indexOf(coat.color) : closet(kindOf(tab)).findIndex((i) => i.id === on);
    focus = { row: 'items', item: Math.max(0, at), part };
    showPanel();
  }
  function goToTab(i: number) {
    if (!dressing()) return;
    sounds.turn();
    open(i);
  }

  /** The next part with nothing on it, if there's another besides this one. */
  function nextEmpty(): number | undefined {
    return TABS.map((_, i) => (focus.part + 1 + i) % TABS.length).slice(0, -1).find((i) => {
      const tab = TABS[i]!;
      return tab !== 'fur' && !items[tab];
    });
  }
  /** The button under the items: on to the next empty part, or Done! once there aren't any. */
  function next() {
    if (!dressing() || !latest) return;
    if (allOn()) {
      saidDone = true;
      sounds.done();
      send({ done: latest.round });
      show(latest);
      return;
    }
    const to = nextEmpty();
    if (to === undefined) return;
    sounds.turn();
    open(to);
  }

  const keysUsed = () => wrap.classList.add('is-keys');
  const controls = createControls({
    step(direction) {
      keysUsed();
      if (dressing()) {
        const before = focus.part;
        focus = moveFocus(focus, direction, {
          parts: TABS.length, items: choices().length, columns: picker.columns(), canFinish: allOn() || nextEmpty() !== undefined,
        });
        if (focus.part !== before) {
          open(focus.part);
          focus = { ...focus, row: 'parts' };
        }
        showPanel();
      } else if (voting()) {
        focus = moveFocus(focus, direction, { parts: 0, items: latest!.cats!.length, columns: picker.columns(), canFinish: false });
        showPanel();
      }
    },
    press() {
      keysUsed();
      if (focus.row === 'items') press(focus.item);
      else if (focus.row === 'done') next();
      else if (dressing()) {
        focus = { ...focus, row: 'items' };
        showPanel();
      }
    },
    turn(by) {
      keysUsed();
      if (dressing()) goToTab(turnPart(focus, by, TABS.length).part);
    },
  });

  // --- Showing it ---

  /** What the cat on the stage has on, so it's only changed when it needs to be. */
  let onStage = '';
  /** Returns whether it had to change. */
  function dressUp(look: { items: Partial<PerPart<string>>; coat: Coat }): boolean {
    const key = JSON.stringify(look);
    if (key === onStage) return false;
    onStage = key;
    cat.groom(look.coat);
    for (const part of PARTS) cat.wear(part, look.items[part] ?? null);
    return true;
  }

  /** How many cats go in a row, so none is left on its own. */
  const columnsFor = (count: number) => (count === 4 && wrap.classList.contains('is-wide') ? 2 : count <= 3 || count === 5 || count === 6 ? 3 : 4);

  function showPanel() {
    panel.hidden = !dressing() && !voting();
    info.classList.toggle('is-beside', !panel.hidden);
    if (panel.hidden || !latest) return;
    if (latest.phase === 'dress') {
      const tab = TABS[focus.part]!;
      panel.style.removeProperty('--columns');
      picker.show({
        tabs: TABS.map((t) => (t === 'fur'
          ? { name: 'Fur', icon: '<span class="kc-fur">🎨</span>', dressed: true }
          : { name: PART_NAMES[t], icon: partIcon([t]), dressed: !!items[t] })),
        tab: focus.part,
        title: tab === 'fur' ? 'Fur' : PART_NAMES[tab],
        items: choices(),
        button: allOn() ? { text: 'Done!', ready: true } : nextEmpty() === undefined ? { text: 'Pick one', ready: false } : { text: 'Next ▸', ready: true },
        focus,
      });
      dressUp({ items, coat });
      return;
    }
    const cats = latest.cats!;
    const slow = waitingFor(latest);
    panel.style.setProperty('--columns', String(columnsFor(cats.length)));
    picker.show({
      tabs: [],
      tab: 0,
      title: voted === null ? 'Vote for your favorite!' : slow ? `Voted! Waiting for ${slow}…` : 'The votes are in!',
      items: cats.map((entry, i) => ({
        picture: pictures.entry(entry), name: i === latest!.yours ? `Cat ${i + 1}, yours` : `Cat ${i + 1}`,
        on: i === voted, off: i === latest!.yours, tag: i === latest!.yours ? 'Yours' : i === voted ? `${i + 1} ❤️` : String(i + 1),
      })),
      button: null,
      focus,
    });
    dressUp(cats[focus.item] ?? cats[0]!);
  }

  /** Who everyone's waiting for, or how many if that's a lot of names. */
  function waitingFor(state: ContestState): string | null {
    const slow = state.players.filter((p) => !p.done && p.id !== me).map((p) => nameOf(p.id));
    return slow.length > 3 ? `${slow.length} more` : slow.length ? list(slow) : null;
  }

  const possessive = (id: string) => (id === me ? 'Your cat' : `${nameOf(id)}’s cat`);

  /** The cats to show off, with whose they are: the round's winners, or the whole game's. */
  function stars(state: ContestState) {
    const all = (state.results ?? []).map((result, i) => ({ ...result, entry: state.cats![i]! }));
    if (state.phase === 'over') return all.filter((c) => state.winners?.includes(c.by));
    const most = Math.max(0, ...all.map((c) => c.votes));
    return all.filter((c) => c.votes === most);
  }

  function show(state: ContestState) {
    const { phase } = state;
    wrap.dataset.phase = phase;
    studio.showTop(state.theme, state.round);
    const mine = state.players.find((p) => p.id === me);
    setText(totalChip, `⭐ ${mine?.points ?? 0}`);

    for (const [id, { chip, icon, done }] of chips) {
      const player = state.players.find((p) => p.id === id);
      icon.hidden = true;
      chip.classList.toggle('is-gone', !player);
      done.hidden = !(player && (player.done || (id === me && phase === 'dress' && saidDone)));
    }
    team.hidden = phase !== 'dress' && phase !== 'vote';

    card.hidden = phase !== 'theme';
    if (phase === 'theme') {
      setText(cardFoot, 'The most votes wins. You can’t vote for your own!');
      studio.showCard(state.theme, state.round, 'Dress your own cat for the show!');
      dressUp(state.mine ?? { items: {}, coat: HOUSE_COAT });
    }

    showPanel();
    if (phase === 'dress' && panel.hidden) {
      const slow = waitingFor(state);
      setText(banner, slow ? `Looking good! Waiting for ${slow}…` : 'On with the show…');
    }
    banner.hidden = !(phase === 'runway' || (phase === 'dress' && panel.hidden));

    board.hidden = phase !== 'results';
    if (phase === 'results' && state.results && state.cats) {
      const best = stars(state);
      setText(boardTitle, best[0]?.votes === 0 ? 'Nobody voted this time!'
        : best.length > 1 ? 'It’s a tie!' : `${possessive(best[0]!.by)} wins the round!`);
      board.style.setProperty('--columns', String(columnsFor(state.cats.length)));
      const order = state.results.map((result, i) => ({ ...result, i })).sort((a, b) => b.votes - a.votes);
      boardCats.replaceChildren(...order.map(({ by, votes, i }) => {
        const cell = el(`kc-rank${best[0]!.votes > 0 && votes === best[0]!.votes ? ' is-best' : ''}`, boardCats);
        const picture = el('', cell, 'img');
        picture.src = pictures.entry(state.cats![i]!);
        picture.alt = `Cat ${i + 1}`;
        const name = el('kc-cell-by', cell, 'span');
        name.textContent = nameOf(by);
        name.style.color = colorOf(by);
        el('kc-votes', cell, 'span').textContent = `❤️ ${votes}`;
        return cell;
      }));
    }

    over.hidden = phase !== 'over';
    if (phase === 'over') {
      const winners = state.winners ?? [];
      const everyone = winners.length > 1 && winners.length === state.players.length;
      const names = [...winners].sort((a, b) => Number(b === me) - Number(a === me)).map(nameOf);
      setText(overTitle, everyone ? 'Everyone shares the win!'
        : winners.length > 1 ? `${list(names)} share the win!` : winners[0] === me ? 'You win!' : `${names[0]} wins!`);
      standings.classList.toggle('is-long', state.players.length > 4);
      standings.replaceChildren(...[...state.players].sort((a, b) => b.points - a.points).map(({ id, points }) => {
        const row = el(`kc-standing${winners.includes(id) ? ' is-best' : ''}`, standings);
        el('', row, 'span').textContent = winners.includes(id) ? '👑' : '😺';
        const about = el('kc-standing-who', row, 'span');
        const name = el('kc-name', about, 'span');
        name.textContent = nameOf(id);
        name.style.color = colorOf(id);
        const title = state.titles?.find((t) => t.by === id)?.title;
        if (title) {
          const { emoji, name: words, why } = starTitleWords(title);
          const line = el('kc-standing-title', about, 'span');
          line.textContent = `${emoji} ${words}`;
          line.title = why;
        }
        el('kc-standing-points', row, 'span').textContent = String(points);
        return row;
      }));
      setText(overNote, state.players.length === 1 ? 'Everyone else has left the show.' : 'What a show!');
    }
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
    clock.hidden = !(phase === 'dress' && !amDone()) && !(phase === 'vote' && latest.players.some((p) => !p.done));
    if (!clock.hidden) studio.showClock(left);
    if (left === 0 && !panel.hidden) show(latest);

    let mood: Mood = 'idle';
    let cheer = 0;
    let dark = 0;
    let dim = 0;
    let who: string | null = null;
    let band: Band = 'dress';
    let photos = 0;
    if (phase === 'theme' && studio.once('card', at, 150)) sounds.card();
    cat.group.position.set(0, 0, FRONT_Z);
    cat.group.rotation.y = 0;
    if (phase === 'runway' && latest.cats) {
      const { cats, yours } = latest;
      const i = clamp(Math.floor(at / CAT_WALK_MS), 0, cats.length - 1);
      const mine = at - i * CAT_WALK_MS;
      const changed = dressUp(cats[i]!);
      // Its photo is for the voting. It's taken now so they aren't all at once, and a frame after the cat changes, as both take a while.
      if (!changed && mine < BLACKOUT_MS * 2) pictures.entry(cats[i]!);
      setText(banner, `Cat ${i + 1} of ${cats.length}${i === yours ? ': that’s yours! 💖' : ''}`);
      const t = clamp(mine / STRUT_MS, 0, 1);
      mood = t < 1 ? 'walk' : 'pose';
      cat.group.position.z = BACK_Z + (FRONT_Z - BACK_Z) * t;
      if (t === 1) cat.group.rotation.y = ease(clamp((mine - STRUT_MS - 150) / 1100, 0, 1)) * Math.PI * 2;
      cheer = 0.3 + t * 0.4;
      dim = 1;
      band = 'strut';
      photos = t < 1 ? 1 : 2.6;
      if (studio.once(`lights ${i}`, mine)) sounds.lights();
      // Each cat on the runway has its own voice, by its place in the show.
      if (studio.once(`meow ${i}`, mine, 600)) sounds.meow(i);
      if (studio.once(`ooh ${i}`, mine, STRUT_MS)) sounds.ooh();
      dark = 1 - clamp(Math.min(mine, CAT_WALK_MS - mine) / BLACKOUT_MS, 0, 1);
    } else if (phase === 'vote') {
      mood = 'pose';
      cheer = 0.15;
    } else if (phase === 'results' || phase === 'over') {
      const best = stars(latest);
      const lasts = phase === 'over' ? OVER_MS : RESULTS_MS;
      // Tied cats take turns, all for as long.
      const star = best[clamp(Math.floor((at / lasts) * best.length), 0, best.length - 1)];
      if (star) {
        dressUp(star.entry);
        who = star.by;
      }
      const party = phase === 'over' || (star?.votes ?? 0) > 0;
      mood = party ? 'cheer' : 'pose';
      cheer = party ? 1 : 0.2;
      if (party) {
        [band, photos] = ['party', 1.4];
        if (studio.once('cheer', at)) sounds.cheer();
        const again = phase === 'over' ? Math.floor(at / CONFETTI_EACH_MS) : 0;
        if (!calm && studio.once(`confetti ${again}`, at - again * CONFETTI_EACH_MS)) stage.celebrate();
      }
    }
    curtain.style.opacity = String(dark);
    studio.mood(band, photos);
    cat.pose(time, mood);
    stage.dim(dim);
    stage.spotlight([cat]);
    stage.update(time, dt, cheer);

    // The camera: fit the cat into the space that's free.
    const shot: Shot = { needW: 2.9, needH: 3.4, y: 1.5, x: 0 };
    const tab = phase === 'dress' && !panel.hidden ? TABS[focus.part]! : 'fur';
    if (tab !== 'fur') {
      // Lean in toward the part you're dressing.
      cat.where(tab, spot);
      shot.x = spot.x * 0.25;
      shot.y += (spot.y - shot.y) * 0.2;
      shot.needW = 2.75;
      shot.needH = 3.35;
    }
    studio.circle(tab === 'fur' ? null : tab, spot, time);
    const free = studio.aim(shot, {
      beside: [card, panel, board, over],
      below: [banner],
      words: phase !== 'theme' && phase !== 'over',
      bar: phase !== 'over',
    }, dt);
    label.hidden = !who;
    if (who) {
      setText(label, possessive(who));
      studio.stick(label, 0, free.bottom);
    }
  });
  studio.onResize(() => { if (latest) show(latest); });

  return {
    update(state: ContestState) {
      const now = performance.now();
      const before = latest;
      latest = state;
      endsAt = now + state.left;
      if (!before || before.round !== state.round || before.phase !== state.phase) {
        // If we joined partway through, start partway through.
        const lasts = state.phase === 'runway' ? CAT_WALK_MS * (state.cats?.length ?? 0)
          : state.phase === 'results' ? RESULTS_MS : state.phase === 'over' ? OVER_MS : state.left;
        studio.newPhase();
        phaseAt = now - Math.max(0, lasts - state.left);
        if (state.phase === 'dress') {
          saidDone = false;
          items = { ...state.mine?.items };
          coat = state.mine?.coat ?? HOUSE_COAT;
          focus = { row: 'items', item: COAT_COLORS.indexOf(coat.color), part: 0 };
        }
        if (state.phase === 'vote') {
          voted = state.vote;
          focus = { row: 'items', item: voted ?? (state.yours === 0 ? 1 : 0), part: 0 };
        }
      }
      show(state);
    },
    destroy() {
      controls.destroy();
      cat.dispose();
    },
  };
}
