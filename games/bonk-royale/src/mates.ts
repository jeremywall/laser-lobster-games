import type { Player } from '@lobster/game-sdk';
import { markerAngle } from './incoming.ts';
import { MAX_HP, MAX_SHIELD } from './shared.ts';
import type { PlayerView, State } from './shared.ts';
import { areMates, HELP_REACH, teamLook, teamsOffText } from './teams.ts';
import type { TeamLook } from './teams.ts';

/**
 * Your team on your screen (see teams.ts): a list of your teammates and their health under the map,
 * a name over each one's head that shows through walls, where they're coming down off the giant
 * pigeon, and when one's knocked down, a sign, an arrow to them, and a ring as they're helped up.
 *
 * It's all drawn as part of the page, over the 3D view, so it's the same in Bonk Royale and Bonk
 * Royale X. The game only has to say where things are on the screen (`project`).
 */

/** The names over their heads fade to this when you're right next to them, so they aren't in the way. */
const CLOSE = 5;
const CLOSE_FADE = 0.45;
/** A tag within this share of the edge of the screen counts as off it, so a teammate who's down gets an arrow instead. */
const EDGE = 0.06;
/** How big the ring is where they're coming down: about this many units across on the ground. */
const LANDING = 5;

/** Everyone on your team but you, as the last state has them. */
export function matesOf(players: readonly PlayerView[], me: string): PlayerView[] {
  const mine = players.find((p) => p.id === me);
  return mine ? players.filter((p) => areMates(p, mine)) : [];
}

/** "Ann", "Ann and Bob", "Ann, Bob and Cat". */
export function listNames(names: readonly string[]): string {
  return names.length < 2 ? names[0] ?? '' : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
}

/** Your team, its name and color, or null without teams. */
export function myLook(state: State, me: string): TeamLook | null {
  const mine = state.players.find((p) => p.id === me);
  return state.teams && !state.teams.off && mine ? teamLook(state.teams.mode, mine.team) : null;
}

/** What to say as a round starts: who you're with, or why there are no teams after all. Null without teams. */
export function teamsText(state: State, me: string, nameOf: (id: string) => string): string | null {
  if (!state.teams) return null;
  if (state.teams.off) return teamsOffText(state.teams.mode);
  const look = myLook(state, me);
  if (!look) return null;
  const mates = matesOf(state.players, me).map((p) => nameOf(p.id));
  return `${look.icon} You're on ${look.name}${mates.length > 0 ? ` with ${listNames(mates)}` : ', all on your own'}!`;
}

/** The end screen with teams: [the winning team, everyone on it and how you did]. */
export function resultText(state: State, me: string, nameOf: (id: string) => string): [string, string] {
  const won = state.players.filter((p) => p.place === 1);
  const mine = state.players.find((p) => p.id === me);
  const kos = mine ? `${mine.kills} knockout${mine.kills === 1 ? '' : 's'}` : '';
  const teams = [...new Set(won.map((p) => p.team))].map((team) => {
    const { name, icon } = teamLook(state.teams!.mode, team);
    // You come first.
    const ids = won.filter((p) => p.team === team).map((p) => p.id).sort((a, b) => Number(b === me) - Number(a === me));
    return { name: `${icon} ${name}`, who: listNames(ids.map(nameOf)) };
  });
  if (teams.length === 0) return ['Nobody won!', kos];
  const how = !mine ? '' : mine.place === 1 ? (teams.length === 1 ? ` · You won with ${kos}!` : ` · ${kos}`) : ` · Your team came #${mine.place}. You had ${kos}.`;
  if (teams.length > 1) return [`Tie! ${teams.map((t) => t.name).join(' & ')}`, teams.map((t) => t.who).join(' · ') + how];
  return [`${teams[0]!.name} wins!${mine?.place === 1 ? ' 🏆' : ''}`, teams[0]!.who + how];
}

/** What the list says about someone: an icon for what they're up to, and the time left if they're down. */
export function mateStatus(p: PlayerView): { icon: string; text: string } {
  if (p.down > 0) return p.helper ? { icon: '🤝', text: '' } : { icon: '💫', text: `${Math.ceil(p.down)}s` };
  if (!p.alive) return { icon: '👻', text: '' };
  if (p.riding) return { icon: '🐦', text: '' };
  if (p.gliding) return { icon: '🪂', text: '' };
  if (p.caught) return { icon: '🫧', text: '' };
  return { icon: p.as ? '🥸' : p.driving >= 0 ? '🏎️' : p.passenger >= 0 ? '💺' : '', text: '' };
}

/** A point in the world on the screen: 0 to 1 from the left and from the top, and whether it's in front of the camera. */
export interface OnScreen { x: number; y: number; front: boolean }

/** Whether it's well inside the edges of the screen. */
export const isOnScreen = (at: OnScreen) => at.front && at.x > EDGE && at.x < 1 - EDGE && at.y > EDGE && at.y < 1 - EDGE;

interface Place { x: number; y: number; z: number }

export interface Looking {
  /** Where everyone you can see is right now, by id. */
  spots: ReadonlyMap<string, Place>;
  /** Where you're looking from, and which way. */
  from: Place & { yaw: number };
  project(x: number, y: number, z: number): OnScreen;
  ground(x: number, z: number): number;
}

function make(className: string, parent: HTMLElement, tag = 'div'): HTMLElement {
  const node = document.createElement(tag);
  node.className = className;
  parent.append(node);
  return node;
}
const say = (node: HTMLElement, text: string) => {
  if (node.textContent !== text) node.textContent = text;
};
const show = (node: HTMLElement, on: boolean) => {
  if (node.hidden === on) node.hidden = !on;
};

/** `wrap` is the whole game, `status` the column of labels at the top, and `side` the one with the map in it. */
export function createMates(wrap: HTMLElement, status: HTMLElement, side: HTMLElement, me: string, players: readonly Player[]) {
  const nameOf = (id: string) => players.find((p) => p.id === id)?.name ?? 'Someone';
  // Under everything else on the screen, but over the 3D view.
  const layer = document.createElement('div');
  layer.className = 'nr-tags';
  wrap.querySelector('canvas')!.after(layer);
  const list = make('nr-mates', side);
  const title = make('nr-mates-title', list);
  const sign = make('nr-rescue', status);
  const ring = make('nr-use nr-helping', wrap);
  const ringIcon = make('nr-use-ring', ring, 'span');
  const ringText = make('', ring, 'span');
  for (const node of [list, sign, ring]) node.hidden = true;

  function createMate(id: string) {
    const row = make('nr-mate', list);
    const name = make('nr-mate-name', row, 'span');
    name.textContent = nameOf(id);
    const status = make('nr-mate-status', row, 'span');
    const bar = make('nr-mate-bar', row);
    const health = make('nr-mate-hp', bar);
    const shield = make('nr-mate-shield', bar);
    const line = make('nr-tag-line', layer);
    const landing = make('nr-tag-landing', layer);
    const tag = make('nr-tag', layer);
    const tagRing = make('nr-tag-ring', tag, 'span');
    tagRing.textContent = '💫';
    const tagName = make('nr-tag-name', tag, 'span');
    tagName.textContent = nameOf(id);
    const away = make('nr-tag-away', tag, 'span');
    const arrow = make('nr-tag-arrow', layer);
    make('nr-tag-arrow-head', arrow);
    for (const node of [tag, line, landing, arrow]) node.hidden = true;
    return { row, status, health, shield, tag, tagRing, away, line, landing, arrow };
  }
  const mates = new Map<string, ReturnType<typeof createMate>>();

  return {
    /** Draws it all for this frame. */
    draw(state: State, { spots, from, project, ground }: Looking) {
      const look = myLook(state, me);
      const mine = state.players.find((p) => p.id === me);
      const playing = state.phase === 'ready' || state.phase === 'play';
      const team = look && mine && state.phase !== 'pick' ? matesOf(state.players, me) : [];
      show(list, !!look && playing);
      show(layer, playing || state.phase === 'done');
      if (look) {
        say(title, `${look.icon} ${look.name}`);
        for (const node of [list, layer, sign]) node.style.setProperty('--team', look.color);
      }
      for (const [id, mate] of mates) {
        if (team.some((p) => p.id === id)) continue;
        for (const node of [mate.row, mate.tag, mate.line, mate.landing, mate.arrow]) node.remove();
        mates.delete(id);
      }
      const { clientWidth: wide, clientHeight: high } = wrap;
      for (const p of team) {
        let mate = mates.get(p.id);
        if (!mate) mates.set(p.id, mate = createMate(p.id));
        const down = p.down > 0;
        const { icon, text } = mateStatus(p);
        say(mate.status, text ? `${icon} ${text}` : icon);
        mate.row.classList.toggle('is-down', down);
        mate.row.classList.toggle('is-out', !p.alive && !down);
        mate.row.classList.toggle('is-low', p.alive && p.hp <= 30);
        mate.health.style.width = `${(100 * p.hp) / MAX_HP}%`;
        mate.shield.style.width = `${(100 * p.shield) / MAX_SHIELD}%`;

        const at = p.alive || down ? spots.get(p.id) : undefined;
        const far = at ? Math.hypot(at.x - from.x, at.y - from.y, at.z - from.z) : 0;
        const head = at && project(at.x, at.y + (down ? 1.75 : 2.45), at.z);
        const seen = !!head && (down ? isOnScreen(head) : head.front && head.x > -0.1 && head.x < 1.1 && head.y > -0.1 && head.y < 1.1);
        show(mate.tag, seen);
        if (seen) {
          mate.tag.style.transform = `translate(${(head.x * wide).toFixed(1)}px, ${(head.y * high).toFixed(1)}px) translate(-50%, -100%)`;
          mate.tag.style.opacity = !down && !p.riding && far < CLOSE ? String(CLOSE_FADE) : '1';
          mate.tag.classList.toggle('is-down', down);
          show(mate.tagRing, down);
          if (down) mate.tag.style.setProperty('--share', p.help.toFixed(3));
          say(mate.away, down ? `${Math.ceil(p.down)}s` : far > 12 && !p.riding ? `${Math.round(far)}m` : '');
        }
        // Floating down off the pigeon: a line to where they're over, and a ring on the ground there.
        const under = at && p.alive && p.gliding && !p.riding && head?.front ? project(at.x, ground(at.x, at.z), at.z) : null;
        const falling = !!under?.front && !!at;
        show(mate.line, falling);
        show(mate.landing, falling);
        if (falling && head && under) {
          const [x0, y0, x1, y1] = [head.x * wide, head.y * high, under.x * wide, under.y * high];
          mate.line.style.width = `${Math.hypot(x1 - x0, y1 - y0).toFixed(1)}px`;
          mate.line.style.transform = `translate(${x0.toFixed(1)}px, ${y0.toFixed(1)}px) rotate(${Math.atan2(y1 - y0, x1 - x0).toFixed(4)}rad)`;
          const across = Math.max(14, Math.min(160, (LANDING * high) / Math.max(1, Math.hypot(at.x - from.x, from.y - ground(at.x, at.z), at.z - from.z))));
          mate.landing.style.width = `${across.toFixed(1)}px`;
          mate.landing.style.transform = `translate(${x1.toFixed(1)}px, ${y1.toFixed(1)}px) translate(-50%, -50%)`;
        }
        // Down, and not on the screen: an arrow round the crosshair points the way.
        const lost = down && !!at && !seen && !mine!.down;
        show(mate.arrow, lost);
        if (lost) mate.arrow.style.transform = `rotate(${markerAngle(from.x, from.z, from.yaw, at.x, at.z).toFixed(3)}rad)`;
      }

      // Whoever's nearest of those who are down and nobody's helping.
      const farTo = (p: PlayerView) => Math.hypot(p.x - from.x, p.z - from.z);
      const down = team.filter((p) => p.down > 0 && !p.helper).sort((a, b) => farTo(a) - farTo(b))[0];
      const needed = !!down && !!mine?.alive && state.phase === 'play';
      show(sign, needed);
      if (needed) say(sign, `💫 ${nameOf(down.id)} is down! ${farTo(down) > HELP_REACH ? `Go and stand beside them · ${Math.ceil(down.down)}s` : mine.as ? 'Come out of your disguise to help' : 'Stay right there'}`);

      // The ring while you're helping someone up, or being helped.
      const helping = mine?.down ? (mine.helper ? mine : undefined) : team.find((p) => p.helper === me);
      show(ring, !!helping && state.phase === 'play');
      if (helping) {
        ring.style.setProperty('--share', helping.help.toFixed(3));
        say(ringIcon, '🤝');
        say(ringText, helping === mine ? `${nameOf(mine.helper)} is getting you up!` : `Getting ${nameOf(helping.id)} up… stay close!`);
      }
    },
  };
}
