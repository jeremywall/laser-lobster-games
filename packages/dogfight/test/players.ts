import { noseOf } from '../src/flight.ts';
import { aimFrom, angleBetween, gap, muzzleOf, spotOf, unit } from '../src/guns.ts';
import { Match } from '../src/match.ts';
import { arrives } from '../src/missiles.ts';
import type { MissileView, News, PlaneView, State } from '../src/shared.ts';
import { HELD } from '../src/shared.ts';
import { AIM_HELP, SHOT, TICK_MS } from '../src/tuning.ts';
import type { World } from '../src/world.ts';
import { dice, EMPTY } from './help.ts';

/** Pretend players for the missile tests. */

const TICK = TICK_MS / 1000;
type Hands = [steer: number, climb: number, held: number];

/** What somebody does about a missile, from when it's launched. `t` is seconds since then, and `near` about how long until it arrives. */
export type Dodge = (at: { t: number; near: number; roll: () => number }) => Hands;

/** One missile launched at somebody flying along, from behind, the side or ahead. Returns whether it hit. */
export function chased(seed: number, dodge: Dodge, late = 0, world: World = EMPTY): boolean {
  const roll = dice(seed * 97 + 11);
  for (let i = 0; i < 3; i++) roll();
  const m = new Match(['a', 'b'], world);
  const tick = () => { m.madeAt += TICK_MS; m.tick(); };
  while (m.phase === 'ready') tick();
  const far = 60 + roll() * 90;
  const off = (roll() - 0.5) * 0.3;
  // Mostly from behind, as that's where people chase from.
  const yaw = (roll() + roll() - 1) * 2;
  Object.assign(m.plane('a')!, { x: 0, y: 90, z: 0, yaw: 0 });
  Object.assign(m.plane('b')!, { x: Math.sin(off) * far, y: 90 + (roll() - 0.5) * 20, z: Math.cos(off) * far, yaw });
  let n = 0;
  const old: Hands[] = [];
  let began = -1;
  for (let t = 0; t < 12; t += TICK) {
    const view = m.view();
    const [a, b] = view.planes as [PlaneView, PlaneView];
    // The chaser keeps them in front.
    const to = unit([b.x - a.x, b.y - a.y, b.z - a.z])!;
    const nose = noseOf(a);
    const turn = Math.atan2(to[0], to[2]) - Math.atan2(nose[0], nose[2]);
    m.steer('a', -Math.atan2(Math.sin(turn), Math.cos(turn)) * 4, Math.asin(to[1]) / 1.05, began < 0 && a.lock?.full === 1 ? HELD.launch : 0, ++n);
    const duck = view.missiles[0];
    if (duck && began < 0) began = t;
    if (began >= 0 && !duck) return b.health < 100;
    old.push(duck ? dodge({ t: t - began, near: duck.lost ? Infinity : arrives(duck, b), roll }) : [0, 0, 0]);
    m.steer('b', ...old[Math.max(0, old.length - 1 - Math.round(late / TICK))]!, n);
    tick();
  }
  return false;
}

const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

/** How well somebody plays: how far off they aim, how late their hands are, and how often they notice a missile. */
export interface Skill { off: number; late: number; dodges: number; launches: number }

/** Somebody pretending to play: they chase, shoot, launch and sometimes roll. */
export class Pretend {
  private mind;
  private skill: Skill;
  private roll: () => number;
  private world: World;

  constructor(skill: Skill, world: World, roll: () => number) {
    [this.skill, this.world, this.roll] = [skill, world, roll];
    this.mind = { old: [] as { hands: Hands; fire: boolean }[], wobble: [0, 0], next: 0, debt: 0, firing: 0, will: new Map<number, boolean>(), turn: roll() * 6 };
  }

  /** Decides what to hold until the next state. */
  think(id: string, { planes, missiles }: State, m: Match, t: number): void {
    const { mind, skill, roll, world } = this;
    const a = planes.find((p) => p.id === id)!;
    const others = planes.filter((o) => o !== a && o.out === 0 && o.safe === 0);
    if (a.out > 0 || others.length === 0) return m.steer(a.id, 0, 0, 0, 0);
    const nose = noseOf(a);
    const spot = spotOf(a);
    // Whoever's easiest to get to.
    const cost = (o: PlaneView) => gap(spot, spotOf(o)) * (1 + angleBetween(nose, unit([o.x - a.x, o.y - a.y, o.z - a.z]) ?? nose));
    const b = others.reduce((p, q) => (cost(q) < cost(p) ? q : p));
    if (t >= mind.next) {
      mind.next = t + 0.35;
      mind.wobble = [(roll() + roll() + roll() - 1.5) * 2 * skill.off, (roll() + roll() + roll() - 1.5) * 2 * skill.off];
    }
    const { from, way, mark } = aimFrom(a, others, AIM_HELP.other);
    const at = mark?.id === b.id ? mark.spot : spotOf(b);
    const want = unit([at[0] - from[0], at[1] - from[1], at[2] - from[2]])!;
    let steer = -wrap(Math.atan2(want[0], want[2]) + mind.wobble[0]! - Math.atan2(nose[0], nose[2])) * 4;
    let climb = (Math.asin(want[1]) + mind.wobble[1]!) / 1.05;
    const far = gap(spot, spotOf(b));
    let held: number = far > 90 ? HELD.boost : far < 45 ? HELD.brake : 0;
    // Too close to pass: turn off for a bit.
    if (far < 18) steer = Math.sin(mind.turn + t) > 0 ? 1 : -1;
    const ground = Math.max(...[0, 15, 30, 45].map((d) => world.groundAt(a.x + nose[0] * d, a.z + nose[2] * d)));
    if (a.y < ground + 12) climb = 1;
    if (a.lock?.full === 1 && roll() < skill.launches * TICK) held |= HELD.launch;
    const coming = missiles.filter((d: MissileView) => d.on === a.id && !d.lost).map((d) => ({ d, near: arrives(d, a) })).sort((p, q) => p.near - q.near)[0];
    if (coming && coming.near < 0.7) {
      if (!mind.will.has(coming.d.n)) mind.will.set(coming.d.n, roll() < skill.dodges);
      if (mind.will.get(coming.d.n)) held |= steer < 0 ? HELD.left : HELD.right;
    }
    const near = angleBetween(nose, want) < skill.off * 1.5 + 0.06 && far < SHOT.range * 0.8;
    mind.old.push({ hands: [steer, climb, held], fire: near });
    const { hands, fire } = mind.old[Math.max(0, mind.old.length - 1 - Math.round(skill.late / TICK))]!;
    m.steer(a.id, ...hands, 0);
    // Bursts, so they don't get too hot.
    if (fire && mind.firing < 3) {
      mind.firing += TICK;
      mind.debt += TICK;
      if (mind.debt >= SHOT.each - 1e-9) {
        mind.debt -= SHOT.each;
        m.shoot(a.id, [...(from ?? muzzleOf(a)), ...way, m.madeAt]);
      }
    } else mind.firing = Math.max(0, mind.firing - TICK * 1.2);
  }
}

/** A whole game between pretend players. Returns how many were taken down by each. */
export function game(seed: number, skills: readonly Skill[], world: World): { guns: number; missiles: number; launched: number; hit: number; nobody: number } {
  const roll = dice(seed * 131 + 7);
  const ids = skills.map((_, i) => `p${i}`);
  const m = new Match(ids, world);
  const minds = skills.map((s) => new Pretend(s, world, roll));
  const out = { guns: 0, missiles: 0, launched: 0, hit: 0, nobody: 0 };
  for (let t = 0; m.phase !== 'done'; t += TICK) {
    const now = m.view();
    minds.forEach((mind, i) => mind.think(ids[i]!, now, m, t));
    m.madeAt += TICK_MS;
    m.tick();
    const news: News[] = m.view().news;
    news.forEach((x, k) => {
      if (x.what === 'launch') out.launched++;
      if (x.what === 'pop' && x.hit) out.hit++;
      if (x.what !== 'down') return;
      if (x.by === null) return out.nobody++;
      const last = news[k - 1];
      if (last?.what === 'pop' && last.hit && last.on === x.on) out.missiles++;
      else out.guns++;
    });
    m.sent();
  }
  return out;
}
