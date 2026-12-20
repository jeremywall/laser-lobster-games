import type { ReactNode } from 'react';

/**
 * Little hand-drawn doodles for the kid-made look of the site's own pages. Each is drawn twice,
 * a little off, like a loose marker going over its line. Decoration only: hidden from screen
 * readers, and they never take a tap.
 */
export type DoodleKind = 'star' | 'squiggle' | 'lobster' | 'bolt';

const LINES: Record<DoodleKind, [string, string]> = {
  star: [
    'M24 5 L29 18 L43 19 L32 28 L36 42 L24 34 L12 42 L16 28 L5 19 L19 18 Z',
    'M23 7 L30 19.5 L41.5 20 L31 28.5 L34.5 40.5 L24.5 33 L13.5 40.5 L17 27 L6.5 18.5 L19.5 17 Z',
  ],
  squiggle: [
    'M3 30 C 9 12, 16 12, 18 26 S 29 40, 32 24 S 42 10, 45 22',
    'M4 32 C 10 15, 15 15, 17.5 27 S 28.5 38, 31.5 26 S 41 13, 44.5 24',
  ],
  bolt: [
    'M29 3 L12 27 L23 27 L17 45 L37 19 L25 19 Z',
    'M28 5 L13.5 26 L24.5 26.5 L18.5 42.5 L35.5 20 L24 20 Z',
  ],
  lobster: [
    'M24 14 C 31 14, 32 30, 24 34 C 16 30, 17 14, 24 14 Z M20 33 L18 43 L30 43 L28 33 '
      + 'M18 19 C 11 17, 6 9, 10 4 C 12 8, 14 8, 15 5 C 18 8, 19 13, 19 18 '
      + 'M30 19 C 37 17, 42 9, 38 4 C 36 8, 34 8, 33 5 C 30 8, 29 13, 29 18 '
      + 'M18 24 L11 26 M18 28 L11 31 M30 24 L37 26 M30 28 L37 31',
    'M24.5 15 C 30.5 15.5, 31 29, 24 33 C 17 29.5, 17.5 15.5, 23.5 15 M21 33.5 L19.5 42 L29 42.5 L27.5 33.5',
  ],
};

const EYES: ReactNode = (
  <>
    <path d="M21.5 14 L20 9 M26.5 14 L28 9" />
    <circle cx="20" cy="8.5" r="1.2" fill="currentColor" />
    <circle cx="28" cy="8.5" r="1.2" fill="currentColor" />
  </>
);

export function Doodle({ kind, className }: { kind: DoodleKind; className?: string }) {
  const [line, sketch] = LINES[kind];
  return (
    <svg
      className={className ? `doodle doodle-${kind} ${className}` : `doodle doodle-${kind}`}
      viewBox="0 0 48 48" aria-hidden="true" focusable="false"
      fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round"
    >
      <path d={line} strokeWidth="3.2" />
      <path d={sketch} strokeWidth="1.6" opacity="0.55" />
      {kind === 'lobster' && EYES}
    </svg>
  );
}

/** Doodles scattered round the edges of a page, clear of its text and buttons. */
export function EdgeDoodles() {
  return (
    <div className="edge-doodles" aria-hidden="true">
      <Doodle kind="star" className="at-top-left" />
      <Doodle kind="bolt" className="at-top-right" />
      <Doodle kind="squiggle" className="at-bottom-left" />
      <Doodle kind="star" className="at-bottom-right" />
    </div>
  );
}
