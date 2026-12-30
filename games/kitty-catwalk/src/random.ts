/** Random helpers that take their dice, so tests can use the same ones every time. */

/** A number from 0 up to (not including) 1, like Math.random. */
export type Random = () => number;

export const pickOne = <T>(from: readonly T[], random: Random): T => from[Math.floor(random() * from.length)]!;

export function shuffled<T>(from: readonly T[], random: Random): T[] {
  const list = [...from];
  for (let i = list.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [list[i], list[j]] = [list[j]!, list[i]!];
  }
  return list;
}
