import type { Trait } from './items.ts';

/** The traits' little pictures: the same ones on your card and in Grandma's clues, so nobody has to read. */
const DRAWINGS: Record<Trait, string> = {
  round: '<circle cx="16" cy="16" r="11" fill="#5fb7ff"/><path d="M9 13a8 8 0 0 1 6-5" class="gp-shine"/>',
  shiny: '<path d="M16 2l3.4 10.6L30 16l-10.6 3.4L16 30l-3.4-10.6L2 16l10.6-3.4z" fill="#ffd23d"/><path d="M26 3l1.2 3.3L30.500 7.500l-3.300 1.200L26 12l-1.200-3.300-3.300-1.200 3.300-1.200z" fill="#fff3b0"/>',
  jingles: '<path d="M16 4a8 8 0 0 1 8 8c0 7 2 8 3 10H5c1-2 3-3 3-10a8 8 0 0 1 8-8z" fill="#ffb03a"/><circle cx="16" cy="25.500" r="3.500" fill="#c9741a"/><path d="M3 9q-2 4 0 8M29 9q2 4 0 8" class="gp-line"/>',
  sweet: '<path d="M10 16L2 9v14zM22 16l8-7v14z" fill="#ff9ecb"/><circle cx="16" cy="16" r="8.500" fill="#ff5c8a"/><path d="M12 10q5 6 1 13M19 9q5 6 1 13" class="gp-shine"/>',
  smells: '<g fill="#c79bff"><circle cx="16" cy="9" r="5.500"/><circle cx="23" cy="14.500" r="5.500"/><circle cx="20.500" cy="22.500" r="5.500"/><circle cx="11.5" cy="22.500" r="5.500"/><circle cx="9" cy="14.500" r="5.500"/></g><circle cx="16" cy="16.500" r="4.500" fill="#ffe14d"/>',
  pink: '<path d="M16 3c6 8 10 12 10 17a10 9.500 0 0 1-20 0c0-5 4-9 10-17z" fill="#ff5fae"/><path d="M11 20a5 5 0 0 0 4 5" class="gp-shine"/>',
  holes: '<path fill-rule="evenodd" d="M16 3a13 13 0 1 1 0 26a13 13 0 0 1 0-26zM11 9.500a3 3 0 1 0 0 6a3 3 0 0 0 0-6zM21 9.500a3 3 0 1 0 0 6a3 3 0 0 0 0-6zM11 18a3 3 0 1 0 0 6a3 3 0 0 0 0-6zM21 18a3 3 0 1 0 0 6a3 3 0 0 0 0-6z" fill="#4fd19c"/>',
  paper: '<path d="M7 3h13l6 6v20H7z" fill="#fffdf4" stroke="#a58a68" stroke-width="1.5"/><path d="M20 3v6h6" fill="#e3d3b8" stroke="#a58a68" stroke-width="1.5"/><path d="M11 14h11M11 18.500h11M11 23h7" class="gp-line"/>',
  thin: '<path d="M4 28L25 7" stroke="#8b6be0" stroke-width="5.500" stroke-linecap="round"/><path d="M6.500 23.500L22 8" class="gp-shine"/><path d="M22 3l7 0 0 7z" fill="#5d3fb8"/>',
  clear: '<rect x="4" y="4" width="24" height="24" rx="6" fill="#bfeaff" fill-opacity="0.75" stroke="#3a9fd0" stroke-width="2.500"/><path d="M9 20L20 9M14 23l9-9" stroke="#fff" stroke-width="3" stroke-linecap="round"/>',
  bends: '<path d="M7 28V15a9 9 0 0 1 18 0v4" fill="none" stroke="#ff8a3d" stroke-width="5.500" stroke-linecap="round"/><path d="M18.500 18h13L25 27z" fill="#ff8a3d"/>',
  alive: '<path d="M16 28C6 21 2 16 2 10.500A7 7 0 0 1 16 8a7 7 0 0 1 14 2.500C30 16 26 21 16 28z" fill="#ff4d5e"/><path d="M3 16h7l3-6 5 11 3-5h8" fill="none" stroke="#fff" stroke-width="2.500" stroke-linecap="round" stroke-linejoin="round"/>',
  stinks: '<path d="M8 28c-5-6 5-9 0-15s2-7 1-10M17 28c-5-6 5-9 0-15s2-7 1-10M26 28c-5-6 5-9 0-15s2-7 1-10" fill="none" stroke="#7fae1e" stroke-width="4" stroke-linecap="round"/>',
  married: '<circle cx="16" cy="20" r="9" fill="none" stroke="#f0b429" stroke-width="4"/><path d="M10 3h12l4 5-10 8L6 8z" fill="#7fe6ff"/><path d="M6 8h20M12.500 8L16 16l3.500-8L16 3z" fill="none" stroke="#2f9cc0" stroke-width="1.300"/>',
  old: '<path d="M8 3h16M8 29h16" stroke="#8a5a2b" stroke-width="4" stroke-linecap="round"/><path d="M9 5h14c0 6-5 8-5 11s5 5 5 11H9c0-6 5-8 5-11S9 11 9 5z" fill="#e9f6ff" stroke="#8a5a2b" stroke-width="1.500"/><path d="M11 26c1-4 4-4 5-6 1 2 4 2 5 6zM12 9h8c-1 3-3 4-4 6-1-2-3-3-4-6z" fill="#e8b04a"/>',
  bites: '<path d="M3 5h26v6c0 3-2 4-4 4H7c-2 0-4-1-4-4zM3 27h26v-6c0-3-2-4-4-4H7c-2 0-4 1-4 4z" fill="#ff7d96"/><path d="M5 9h5.500v5a2.700 2.700 0 0 1-5.500 0zM10.700 9h5v5a2.500 2.500 0 0 1-5 0zM16.200 9h5v5a2.500 2.500 0 0 1-5 0zM21.500 9H27v5a2.700 2.700 0 0 1-5.500 0zM5 23.500h5.500v-4.500a2.700 2.700 0 0 0-5.500 0zM10.700 23.500h5v-4.500a2.500 2.500 0 0 0-5 0zM16.200 23.500h5v-4.500a2.500 2.500 0 0 0-5 0zM21.500 23.500H27v-4.500a2.700 2.700 0 0 0-5.500 0z" fill="#fffdf4" stroke="#c9b8b0" stroke-width="0.700"/>',
};

export const iconFor = (trait: Trait) => `<svg class="gp-icon" viewBox="0 0 32 32" aria-hidden="true">${DRAWINGS[trait]}</svg>`;
