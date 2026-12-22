import type { Trait } from './items.ts';

/** The traits' little pictures: the same ones on your card and in Grandma's clues, so nobody has to read. */
const DRAWINGS: Record<Trait, string> = {
  round: '<circle cx="16" cy="16" r="11" fill="#5fb7ff"/><path d="M9 13a8 8 0 0 1 6-5" class="gp-shine"/>',
  shiny: '<path d="M16 2l3.4 10.6L30 16l-10.6 3.4L16 30l-3.4-10.6L2 16l10.6-3.4z" fill="#ffd23d"/><path d="M26 3l1.2 3.3L30.500 7.500l-3.300 1.200L26 12l-1.200-3.300-3.300-1.200 3.300-1.200z" fill="#fff3b0"/>',
  jingles: '<path d="M16 4a8 8 0 0 1 8 8c0 7 2 8 3 10H5c1-2 3-3 3-10a8 8 0 0 1 8-8z" fill="#ffb03a"/><circle cx="16" cy="25.500" r="3.500" fill="#c9741a"/><path d="M3 9q-2 4 0 8M29 9q2 4 0 8" class="gp-line"/>',
  sweet: '<path d="M10 16L2 9v14zM22 16l8-7v14z" fill="#ff9ecb"/><circle cx="16" cy="16" r="8.500" fill="#ff5c8a"/><path d="M12 10q5 6 1 13M19 9q5 6 1 13" class="gp-shine"/>',
  smells: '<g fill="#c79bff"><circle cx="16" cy="9" r="5.500"/><circle cx="23" cy="14.500" r="5.500"/><circle cx="20.500" cy="22.500" r="5.500"/><circle cx="11.500" cy="22.500" r="5.500"/><circle cx="9" cy="14.500" r="5.500"/></g><circle cx="16" cy="16.500" r="4.500" fill="#ffe14d"/>',
  pink: '<path d="M16 3c6 8 10 12 10 17a10 9.500 0 0 1-20 0c0-5 4-9 10-17z" fill="#ff5fae"/><path d="M11 20a5 5 0 0 0 4 5" class="gp-shine"/>',
  holes: '<path fill-rule="evenodd" d="M16 3a13 13 0 1 1 0 26a13 13 0 0 1 0-26zM11 9.500a3 3 0 1 0 0 6a3 3 0 0 0 0-6zM21 9.500a3 3 0 1 0 0 6a3 3 0 0 0 0-6zM11 18a3 3 0 1 0 0 6a3 3 0 0 0 0-6zM21 18a3 3 0 1 0 0 6a3 3 0 0 0 0-6z" fill="#4fd19c"/>',
};

export const iconFor = (trait: Trait) => `<svg class="gp-icon" viewBox="0 0 32 32" aria-hidden="true">${DRAWINGS[trait]}</svg>`;
