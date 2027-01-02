import { PADS, wallsAt, groundAt } from '../src/arena.ts';
import { wayTo } from '../src/bot.ts';
import { angleTo, clamp, speedOf } from '../src/physics.ts';
import { HELD } from '../src/shared.ts';
import type { CarView, State } from '../src/shared.ts';
import { HEALTH, TICK_MS } from '../src/tuning.ts';

const DT = TICK_MS / 1000;
/** Ticks before it takes in what the others did: 0.4 s, with no guess at where they've got to since. */
const LATE = 8;

/**
 * A stand-in for an average player, for measuring the bots: drives about, rams whoever's near,
 * picks up what's close, reacts slowly and aims poorly. It knows nothing about the bots, and it's
 * the same at every level. It isn't a real person, so its numbers only say how the levels compare.
 */
export class StandIn {
  readonly id: string;
  private random: () => number;
  private past: State[] = [];
  private t = 0;
  private rethink = 0;
  private after: { car: string } | { pad: number } | { x: number; z: number } = { x: 0, z: 0 };
  private boosts = false;
  /** How far off its steering is, wandering to a new amount as it goes. */
  private off = 0;
  private offTo = 0;
  private lined = 0;
  private had = 0;
  private stuck = 0;
  private reverse = 0;
  private side = 1;

  constructor(id: string, random: () => number) {
    this.id = id;
    this.random = random;
  }

  think(state: State): [steer: number, gas: number, held: number] {
    this.past.push(state);
    if (this.past.length > LATE) this.past.shift();
    const me = state.cars.find((c) => c.id === this.id);
    if (!me || me.wrecked > 0 || state.phase !== 'play') {
      this.rethink = this.stuck = this.reverse = 0;
      return [0, 0, 0];
    }
    this.t += DT;
    const others = this.past[0]!.cars.filter((c) => c.id !== this.id && c.wrecked === 0);
    this.rethink -= DT;
    if (this.rethink <= 0) this.decide(me, others, state);
    this.off += (this.offTo - this.off) * DT * 2;

    const to = this.place(me, others);
    const d = Math.hypot(to.x - me.x, to.z - me.z);
    let want = Math.atan2(to.x - me.x, to.z - me.z) + this.off;
    // Swerves round what's right in front of it.
    if (blocked(me, want)) want += [0.5, -0.5, 1, -1, 1.6, -1.6].find((a) => !blocked(me, want + a)) ?? 0;
    const turn = angleTo(me.yaw, want);
    const speed = speedOf(me);

    if (this.reverse > 0) {
      this.reverse -= DT;
      return [this.side, -1, 0];
    }
    this.stuck = me.air === 0 && me.roof === 0 && Math.hypot(me.vx, me.vz) < 4 ? this.stuck + DT : 0;
    if (this.stuck > 1) {
      this.stuck = 0;
      this.reverse = 1;
      this.side = this.random() < 0.5 ? -1 : 1;
    }
    const chasing = 'car' in this.after;
    const gas = !chasing && d < 20 && Math.abs(turn) > 0.7 && speed > 10 ? -0.3 : 1;
    const turbo = this.boosts && Math.abs(turn) < 0.3 && (chasing ? d < 60 : me.turbo > 90);
    return [clamp(-turn * 2, -1, 1), gas, (turbo ? HELD.turbo : 0) + (this.fires(me, others) ? HELD.fire : 0)];
  }

  private decide(me: CarView, others: CarView[], state: State): void {
    this.rethink = 1 + this.random();
    this.offTo = (this.random() - 0.5) * 0.5;
    this.boosts = this.random() < 0.5;
    const far = (o: { x: number; z: number }) => Math.hypot(o.x - me.x, o.z - me.z);
    // Only what's on the floor, as the raised roads take some finding.
    const pads = PADS.map((p, pad) => ({ pad, d: far(p), y: p.y, item: state.pads[pad] })).filter((p) => p.item && p.y < 4 && p.d < 70).sort((a, b) => a.d - b.d);
    const kit = me.health < HEALTH * 0.4 && pads.find((p) => p.item === 'repair');
    const near = others.filter((o) => far(o) < 50).sort((a, b) => far(a) - far(b))[0];
    const weapon = me.weapon === null && pads.find((p) => p.item !== 'repair' && p.item !== 'turbo');
    if (kit) this.after = { pad: kit.pad };
    else if (near && !(weapon && weapon.d < 15)) this.after = { car: near.id };
    else if (weapon) this.after = { pad: weapon.pad };
    else if (others.length > 0 && this.random() < 0.6) this.after = { car: others[Math.floor(this.random() * others.length)]!.id };
    else {
      const a = this.random() * Math.PI * 2;
      this.after = { x: Math.sin(a) * 90, z: Math.cos(a) * 90 };
    }
  }

  private place(me: CarView, others: CarView[]): { x: number; z: number } {
    const a = this.after;
    if ('pad' in a) return wayTo(me, PADS[a.pad]!);
    if (!('car' in a)) return a;
    const o = others.find((c) => c.id === a.car);
    if (o) return o;
    this.rethink = Math.min(this.rethink, 0.4);
    return { x: me.x + Math.sin(me.yaw) * 30, z: me.z + Math.cos(me.yaw) * 30 };
  }

  /** Presses the button about half a second after somebody's roughly in the right place. */
  private fires(me: CarView, others: CarView[]): boolean {
    const w = me.weapon;
    this.had = w ? this.had + DT : 0;
    if (!w) return false;
    const behind = w === 'mine' || w === 'slick';
    const [range, cone] = w === 'blast' ? [16, 4] : behind ? [30, 0.7] : w === 'laser' ? [70, 0.25] : [45, 0.4];
    const there = others.some((o) => Math.hypot(o.x - me.x, o.z - me.z) < range
      && Math.abs(angleTo(me.yaw + (behind ? Math.PI : 0), Math.atan2(o.x - me.x, o.z - me.z))) < cone);
    this.lined = there ? this.lined + DT : 0;
    if (this.lined < 0.5 && !(behind && this.had > 6)) return false;
    if (w !== 'laser') this.lined = this.had = 0;
    return true;
  }
}

/** Whether there's something solid in the next 12 units that way. */
function blocked(me: CarView, yaw: number): boolean {
  let y = me.y;
  for (let at = 2; at <= 12; at += 2) {
    const [x, z] = [me.x + Math.sin(yaw) * at, me.z + Math.cos(yaw) * at];
    y = groundAt(x, z, y).y;
    let hit = false;
    wallsAt(x, z, y, ({ by }) => { if (by > 0.25) hit = true; });
    if (hit) return true;
  }
  return false;
}
