import type { Office } from './office.ts';
import { SHEET_EVERY } from './tuning.ts';

/**
 * The paper the copy room's back row of copiers keeps throwing across the way through. Where every sheet is depends only on how long
 * the race has been going, so the server and every browser agree without being told.
 */

export interface Sheet { x: number; y: number; z: number; /** How long it's been flying. */ age: number }

/** How long one's in the air, and how many can be at once. */
export const SHEET_LASTS = 3.2;
export const MOST_SHEETS = 6;
const FAST = 16;

/** The way they fly. */
export const sheetWay = (office: Office) => office.sectionOf('copy').place.way(0, -1);

export function sheetsAt(office: Office, time: number): Sheet[] {
  const { plan, place } = office.sectionOf('copy');
  const sheets: Sheet[] = [];
  plan.throwers.forEach((t, i) => {
    const late = i * 0.9;
    for (let age = (time - late) % SHEET_EVERY; age <= SHEET_LASTS && age <= time - late; age += SHEET_EVERY) {
      if (age < 0) continue;
      sheets.push({ ...place.spot({ x: t.x + Math.sin(age * 2.6) * 2.2, z: t.z - FAST * age }), y: 6.4 + 8.6 * age - 3.2 * age * age, age });
    }
  });
  return sheets;
}
