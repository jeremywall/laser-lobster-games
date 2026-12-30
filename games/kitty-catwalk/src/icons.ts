import type { PartId } from './parts.ts';

/** A little cat with some of its parts lit up, so nobody has to read which ones are theirs. */

const SHAPES: Record<PartId, string> = {
  tail: '<path d="M33 40 Q46 42 45 27" fill="none" stroke="COLOR" stroke-width="5" stroke-linecap="round"/>',
  backLeft: '<ellipse cx="18" cy="55" rx="6.5" ry="4"/>',
  backRight: '<ellipse cx="32" cy="55" rx="6.5" ry="4"/>',
  pants: '<path d="M15 38h20l-1 13h-7l-2-6-2 6h-7z"/>',
  top: '<path d="M18 25h14l3.5 12h-21z"/>',
  frontLeft: '<ellipse cx="8.5" cy="35" rx="5" ry="4" transform="rotate(-35 8.5 35)"/>',
  frontRight: '<ellipse cx="41.5" cy="35" rx="5" ry="4" transform="rotate(35 41.5 35)"/>',
  head: '<path d="M11 14 L12 2 L20 6 Q25 5 30 6 L38 2 L39 14 Q39 24 25 24 Q11 24 11 14z"/>',
};
const ORDER: readonly PartId[] = ['tail', 'backLeft', 'backRight', 'pants', 'top', 'frontLeft', 'frontRight', 'head'];

export function partIcon(lit: readonly PartId[]): string {
  const shapes = ORDER.map((part) => {
    const color = lit.includes(part) ? 'var(--lit, #ffc933)' : 'var(--dim, #ffffff40)';
    return `<g fill="${color}">${SHAPES[part].replace('COLOR', color)}</g>`;
  });
  return `<svg viewBox="0 0 50 60" aria-hidden="true">${shapes.join('')}</svg>`;
}
