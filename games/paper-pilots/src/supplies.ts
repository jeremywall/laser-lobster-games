/** What's in the drawers. You hold one at a time, and it flies at a rival by itself once it's thrown. */

export interface Supply { id: 'sticky' | 'band' | 'clip'; name: string; emoji: string; /** What it does, in a few words. */ says: string }

export const SUPPLIES: readonly Supply[] = [
  { id: 'sticky', name: 'Sticky note', emoji: '🗒️', says: 'covers their view' },
  { id: 'band', name: 'Rubber band', emoji: '➰', says: 'pings them sideways' },
  { id: 'clip', name: 'Paper clip', emoji: '📎', says: 'makes them nose-heavy' },
];
export const STICKY = 0;
export const BAND = 1;
export const CLIP = 2;
