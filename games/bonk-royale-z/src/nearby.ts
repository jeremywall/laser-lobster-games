/**
 * For looking only at what's nearby. Things are sorted into the squares of a grid over the map, so finding what's near a spot
 * doesn't go through everything there is. Nothing here decides anything by itself: whoever asks still checks each thing it's given,
 * so the answer's exactly what it'd be from going through all of them.
 */

/** A thing reaches this much further than it says, so that rounding never leaves it out of a square it only just touches. */
const SPARE = 0.01;

/** Things sorted into squares. What's off the map counts as being in the squares along its edge. */
export class Nearby<T> {
  readonly #half: number;
  readonly #wide: number;
  readonly #across: number;
  readonly #squares: T[][];

  /** For a map that reaches `half` from its middle, in squares `wide` across. */
  constructor(half: number, wide: number) {
    this.#half = half;
    this.#wide = wide;
    this.#across = Math.ceil((half * 2) / wide);
    this.#squares = Array.from({ length: this.#across * this.#across }, () => []);
  }

  /** Which row or column of squares this is in. */
  #square(n: number): number {
    return Math.floor(Math.min(this.#across - 1, Math.max(0, (n + this.#half) / this.#wide)));
  }

  /** Adds something that reaches over this rectangle. In each square, things stay in the order they were added. */
  add(thing: T, x0: number, x1: number, z0: number, z1: number): void {
    const [i0, i1, k0, k1] = [this.#square(x0 - SPARE), this.#square(x1 + SPARE), this.#square(z0 - SPARE), this.#square(z1 + SPARE)];
    for (let k = k0; k <= k1; k++) for (let i = i0; i <= i1; i++) this.#squares[k * this.#across + i]!.push(thing);
  }

  /** Everything that could reach (x, z). Undefined if that isn't a place at all. */
  at(x: number, z: number): readonly T[] | undefined {
    return this.#squares[this.#square(z) * this.#across + this.#square(x)];
  }

  /** Whether there's nothing that could reach into this rectangle. */
  none(x0: number, x1: number, z0: number, z1: number): boolean {
    return !this.some(x0, x1, z0, z1, () => true);
  }

  /** Whether `is` is true of anything that could reach into this rectangle. It can be asked about the same thing more than once. */
  some(x0: number, x1: number, z0: number, z1: number, is: (thing: T) => boolean): boolean {
    const [i0, i1, k0, k1] = [this.#square(x0), this.#square(x1), this.#square(z0), this.#square(z1)];
    for (let k = k0; k <= k1; k++) for (let i = i0; i <= i1; i++) {
      for (const thing of this.#squares[k * this.#across + i]!) if (is(thing)) return true;
    }
    return false;
  }
}

/** Whether any of these is less than `gap` from (x, z). */
export function anyNear(list: readonly { x: number; z: number }[], x: number, z: number, gap: number): boolean {
  for (const o of list) {
    const [dx, dz] = [o.x - x, o.z - z];
    // Most are too far off one way or the other, which is quicker to tell.
    if (dx < gap && dx > -gap && dz < gap && dz > -gap && Math.hypot(dx, dz) < gap) return true;
  }
  return false;
}
