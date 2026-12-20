import { useEffect, useState } from 'react';
import type { ComingSoon, ComingSoonIdea } from '@lobster/protocol';
import { Doodle, EdgeDoodles } from './Doodle.tsx';
import { DESIGNER, DESIGNER_TITLE, REPO_URL } from './designer.ts';
import { GameArt } from './GameBrowser.tsx';
import { gamesSoFar } from './games.ts';
import { goBack } from './route.tsx';
import { BuildFooter } from './version.tsx';

const STEPS = [
  ['💡', 'An idea, maybe a drawing.'],
  ['📝', 'It’s written up as a game plan (a GitHub issue).'],
  ['🤖', 'Claude builds it.'],
  ['🎮', 'We play it together.'],
  ['🔧', `${DESIGNER_TITLE} says what to change, and round it goes.`],
] as const;

/** Like "12 Dec 2026", in the player's own way of writing dates. */
function addedOn(day: string): string {
  const date = new Date(`${day}T12:00:00`);
  return Number.isNaN(date.getTime()) ? day : date.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
}

/** The ideas not built yet, from the server. Empty (so the shelf is left out) if it can't get them. */
function useComingSoon(): ComingSoonIdea[] {
  const [ideas, setIdeas] = useState<ComingSoonIdea[]>([]);
  useEffect(() => {
    let live = true;
    fetch('/coming-soon')
      .then((res) => (res.ok ? (res.json() as Promise<ComingSoon>) : null))
      .then((shelf) => {
        if (!live || !shelf || !Array.isArray(shelf.ideas)) return;
        setIdeas(shelf.ideas.filter((i) => typeof i?.name === 'string' && typeof i.idea === 'string'));
      })
      .catch(() => { /* No shelf, then. */ });
    return () => { live = false; };
  }, []);
  return ideas;
}

export function About() {
  const ideas = useComingSoon();
  const built = gamesSoFar();
  useEffect(() => {
    const before = document.title;
    document.title = 'About · Laser Lobster Games';
    return () => { document.title = before; };
  }, []);

  return (
    <main className="about">
      <EdgeDoodles />
      <nav className="about-nav">
        <a
          href="/" className="button is-small is-quiet" data-pad-default="" data-pad-back=""
          onClick={(e) => { e.preventDefault(); goBack(); }}
        >
          ← Back
        </a>
      </nav>

      <header className="about-hero">
        <h1>Every game here was dreamed up by a kid <Doodle kind="star" className="is-accent" /></h1>
        <p className="about-lead">{DESIGNER_TITLE} invents the games: what they are, the rules, the silly bits. Claude builds them.</p>
      </header>

      <section aria-labelledby="how-title">
        <h2 id="how-title">How a game gets made <Doodle kind="squiggle" className="is-accent" /></h2>
        <ol className="about-steps">
          {STEPS.map(([emoji, text]) => (
            <li key={emoji}><span aria-hidden="true">{emoji}</span> {text}</li>
          ))}
        </ol>
      </section>

      <section aria-labelledby="so-far-title">
        <h2 id="so-far-title">The games so far <Doodle kind="lobster" className="is-accent" /></h2>
        <ul className="about-grid">
          {built.map(({ manifest: g }) => (
            <li key={g.id} className="about-card">
              <GameArt game={g} />
              <strong className="tile-name">{g.name}</strong>
              <span>{g.tagline}</span>
              {g.added && <span className="about-date">Added {addedOn(g.added)}</span>}
            </li>
          ))}
        </ul>
      </section>

      {ideas.length > 0 && (
        <section aria-labelledby="soon-title">
          <h2 id="soon-title">Coming soon <Doodle kind="bolt" className="is-accent" /></h2>
          <p className="about-note">Ideas {DESIGNER} has dreamed up that aren’t built yet.</p>
          <ul className="about-grid is-ideas">
            {ideas.map((idea) => (
              <li key={idea.name} className="about-card is-idea">
                <strong className="tile-name">{idea.name}</strong>
                {idea.idea && <span>{idea.idea}</span>}
              </li>
            ))}
          </ul>
        </section>
      )}

      <footer className="about-footer">
        <p><a href={REPO_URL} target="_blank" rel="noreferrer">Built with Claude · Made for friends and family</a></p>
        <BuildFooter />
      </footer>
    </main>
  );
}
