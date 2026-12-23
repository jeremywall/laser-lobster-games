import { SHEET_EVERY } from './tuning.ts';

/**
 * The paper the copy room's back row of copiers keeps throwing across the way through. Where every sheet is depends only on how long
 * the race has been going, so the server and every browser agree without being told.
 */

export interface Sheet { x: number; y: number; z: number; /** How long it's been flying. */ age: number }

/** The copiers that do it. */
export const THROWERS = [238, 260, 282].map((x, i) => ({ x, y: 6.4, z: 433, late: i * 0.9 }));
/** How long one's in the air. */
export const SHEET_LASTS = 3.2;
const FAST = 16;

export function sheetsAt(time: number): Sheet[] {
  const sheets: Sheet[] = [];
  for (const t of THROWERS) {
    for (let age = (time - t.late) % SHEET_EVERY; age <= SHEET_LASTS && age <= time - t.late; age += SHEET_EVERY) {
      if (age < 0) continue;
      sheets.push({ x: t.x + Math.sin(age * 2.6) * 2.2, y: t.y + 8.6 * age - 3.2 * age * age, z: t.z - FAST * age, age });
    }
  }
  return sheets;
}
