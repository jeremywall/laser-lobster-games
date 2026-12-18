import { useEffect, useRef } from 'react';
import type { RefObject } from 'react';
import { describe, FrameStats, HIDDEN_KEY, SHOW_EVERY } from './fps.ts';

/** Whether the counter was hidden on this device. */
export function loadHidden(): string | null {
  try {
    return localStorage.getItem(HIDDEN_KEY);
  } catch {
    return null; // Private browsing.
  }
}

export function saveHidden(hidden: boolean): void {
  try {
    if (hidden) localStorage.setItem(HIDDEN_KEY, '1');
    else localStorage.removeItem(HIDDEN_KEY);
  } catch { /* Private browsing. */ }
}

/**
 * The frames-per-second counter in the top bar while playing, on the beta site (see fps.ts). It
 * counts every `requestAnimationFrame` and rewrites its text twice a second, without React, so it
 * costs the game next to nothing. `gameLine` is a line the game adds with `ctx.stats()`.
 */
export function FrameCounter({ gameLine }: { gameLine: RefObject<string> }) {
  const rateRef = useRef<HTMLSpanElement>(null);
  const lineRef = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const stats = new FrameStats();
    let next = 0;
    let raf = requestAnimationFrame(function tick(now) {
      stats.frame(now);
      if (now >= next) {
        next = now + SHOW_EVERY;
        if (rateRef.current) rateRef.current.textContent = describe(stats.read(now));
        const line = gameLine.current ?? '';
        if (lineRef.current && lineRef.current.textContent !== line) {
          lineRef.current.textContent = line;
          lineRef.current.hidden = !line;
        }
      }
      raf = requestAnimationFrame(tick);
    });
    // A hidden tab draws no frames, so the gap would look like one very slow frame.
    const onVisibility = () => stats.reset();
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      cancelAnimationFrame(raf);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [gameLine]);

  return (
    <div className="frame-counter" aria-hidden="true">
      <span ref={rateRef}>– fps · slowest –</span>
      <span ref={lineRef} hidden />
    </div>
  );
}
