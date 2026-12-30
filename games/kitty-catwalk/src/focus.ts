import type { Direction } from './gamepad.ts';

/**
 * Where the keyboard or controller is on the dressing screen: the row of parts, the items, or the
 * button under them. The voting screen uses it too, with cats for items.
 */
export interface Focus {
  row: 'parts' | 'items' | 'done';
  /** Which item, from 0. Kept while on another row, to come back to. */
  item: number;
  /** Which of your parts is showing. */
  part: number;
}

export interface Screen {
  /** How many parts you have. The row of parts only shows with two or more. */
  parts: number;
  items: number;
  /** How many items are in each row, which goes by the screen's shape. */
  columns: number;
  /** Whether the button under the items can be pressed. */
  canFinish: boolean;
}

export function moveFocus(from: Focus, direction: Direction, { parts, items, columns, canFinish }: Screen): Focus {
  const { row, item, part } = from;
  const side = direction === 'left' ? -1 : direction === 'right' ? 1 : 0;
  if (row === 'parts') {
    if (side) return { ...from, part: Math.max(0, Math.min(parts - 1, part + side)) };
    return direction === 'down' ? { ...from, row: 'items', item: item % columns } : from;
  }
  if (row === 'done') return direction === 'up' ? { ...from, row: 'items' } : from;
  if (side) {
    const next = item + side;
    const sameRow = next >= 0 && next < items && Math.floor(next / columns) === Math.floor(item / columns);
    return sameRow ? { ...from, item: next } : from;
  }
  const next = item + (direction === 'up' ? -columns : columns);
  if (next < 0) return parts > 1 ? { ...from, row: 'parts' } : from;
  // Down from above a gap in the last row goes to the last item.
  if (next >= items && Math.floor(item / columns) < Math.floor((items - 1) / columns)) return { ...from, item: items - 1 };
  if (next >= items) return canFinish ? { ...from, row: 'done' } : from;
  return { ...from, item: next };
}

/** L1 and R1, or Q and E: the next part along, round and round. */
export const turnPart = (from: Focus, by: -1 | 1, parts: number): Focus => ({
  ...from, row: from.row === 'done' ? 'items' : from.row, part: (from.part + by + parts) % parts,
});
