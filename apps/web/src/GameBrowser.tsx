import { useEffect, useRef, useState } from 'react';
import type { CSSProperties } from 'react';
import type { GameManifest } from '@lobster/game-sdk';
import { send } from './connection.ts';
import {
  allByName, cantStart, gameColors, isNew, loadPlayed, playerRange, searchGames, shelves, spotlightGames,
} from './games.ts';
import type { GameEntry } from './games.ts';

/** How long the spotlight shows each game before moving on. */
const SPOTLIGHT_MS = 8_000;

interface Room {
  isHost: boolean;
  hostName: string;
  /** False while a game is going, so nobody can start another. */
  canPick: boolean;
  online: number;
  bots: number;
}

const artStyle = (g: GameManifest) => {
  const [top, bottom] = gameColors(g);
  return { '--top': top, '--bottom': bottom } as CSSProperties;
};

function GameArt({ game, big }: { game: GameManifest; big?: boolean }) {
  return (
    <div className={big ? 'game-art is-big' : 'game-art'} style={artStyle(game)} aria-hidden="true">
      <span>{game.emoji}</span>
    </div>
  );
}

function Chips({ game }: { game: GameManifest }) {
  return (
    <ul className="chips" aria-label="About this game">
      {isNew(game) && <li className="is-new">New</li>}
      {game.tags?.map((tag) => <li key={tag}>{tag}</li>)}
      <li>👥 {playerRange(game)}</li>
      {game.bots && <li>🤖 Bots</li>}
    </ul>
  );
}

function PlayButton({ game, room, onStart }: { game: GameManifest; room: Room; onStart?: () => void }) {
  if (!room.isHost || !room.canPick) return null;
  const problem = cantStart(game, room.online, room.bots);
  return (
    <button
      className="button is-main" disabled={problem !== null}
      onClick={() => { onStart?.(); send({ type: 'start', gameId: game.id }); }}
    >
      {problem ?? 'Play'}
    </button>
  );
}

function GameTile({ game, onOpen }: { game: GameManifest; onOpen: (id: string) => void }) {
  return (
    <button className="tile" onClick={() => onOpen(game.id)} aria-label={`${game.name}, ${game.tagline}`}>
      <GameArt game={game} />
      {isNew(game) && <span className="tile-badge">New</span>}
      <span className="tile-name">{game.name}</span>
      <span className="tile-meta">{game.tags?.[0] ?? 'Game'} · {playerRange(game)}</span>
    </button>
  );
}

function ShelfRow({ title, entries, onOpen }: { title: string; entries: GameEntry[]; onOpen: (id: string) => void }) {
  const track = useRef<HTMLUListElement>(null);
  const [ends, setEnds] = useState({ start: true, end: true });

  function measure() {
    const el = track.current;
    if (!el) return;
    setEnds({ start: el.scrollLeft < 4, end: el.scrollLeft + el.clientWidth > el.scrollWidth - 4 });
  }
  useEffect(() => {
    measure();
    const observer = new ResizeObserver(measure);
    if (track.current) observer.observe(track.current);
    return () => observer.disconnect();
  }, [entries.length]);

  const scroll = (way: number) =>
    track.current?.scrollBy({ left: way * track.current.clientWidth * 0.85, behavior: 'smooth' });
  const id = `shelf-${title.toLowerCase().replace(/\W+/g, '-')}`;

  return (
    <section className="shelf" aria-labelledby={id}>
      <div className="shelf-head">
        <h3 id={id}>{title}</h3>
        {!(ends.start && ends.end) && (
          <div className="shelf-arrows">
            <button className="button is-icon is-small" disabled={ends.start} onClick={() => scroll(-1)} aria-label={`Scroll ${title} back`}>‹</button>
            <button className="button is-icon is-small" disabled={ends.end} onClick={() => scroll(1)} aria-label={`Scroll ${title} on`}>›</button>
          </div>
        )}
      </div>
      <ul className="shelf-track" ref={track} onScroll={measure}>
        {entries.map(({ manifest: g }) => <li key={g.id}><GameTile game={g} onOpen={onOpen} /></li>)}
      </ul>
    </section>
  );
}

function Spotlight({ room, paused, onOpen }: { room: Room; paused: boolean; onOpen: (id: string) => void }) {
  const picks = spotlightGames();
  const [index, setIndex] = useState(0);
  const [held, setHeld] = useState(false);
  const still = paused || held || picks.length < 2;

  useEffect(() => {
    if (still || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const timer = setTimeout(() => setIndex((i) => (i + 1) % picks.length), SPOTLIGHT_MS);
    return () => clearTimeout(timer);
  }, [still, index, picks.length]);

  const shown = index % picks.length;
  const game = picks[shown]?.manifest;
  if (!game) return null;
  // Every slide is drawn in the same spot, so the banner is as tall as the tallest one
  // and nothing below jumps when it moves on.
  return (
    <section
      className="spotlight" style={artStyle(game)} aria-roledescription="carousel" aria-label="Spotlight"
      onPointerEnter={() => setHeld(true)} onPointerLeave={() => setHeld(false)}
      onFocus={() => setHeld(true)} onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) setHeld(false); }}
    >
      {picks.map(({ manifest: g }, i) => (
        <div
          key={g.id} className={i === shown ? 'spotlight-body is-shown' : 'spotlight-body'}
          aria-roledescription="slide" aria-label={`${i + 1} of ${picks.length}`} inert={i !== shown}
        >
          <div className="spotlight-text">
            <p className="spotlight-kicker">{isNew(g) ? 'New in the arcade' : 'Spotlight'}</p>
            <h3>{g.name}</h3>
            <p>{g.tagline}</p>
            <Chips game={g} />
            <div className="spotlight-actions">
              <PlayButton game={g} room={room} />
              <button className="button" onClick={() => onOpen(g.id)}>More info</button>
            </div>
          </div>
          <span className="spotlight-emoji" aria-hidden="true">{g.emoji}</span>
        </div>
      ))}
      {picks.length > 1 && (
        <div className="spotlight-dots">
          {picks.map(({ manifest: g }, i) => (
            <button
              key={g.id} aria-label={`Show ${g.name}`} aria-current={i === shown}
              onClick={() => setIndex(i)}
            />
          ))}
        </div>
      )}
    </section>
  );
}

function GameDetails({ game, room, onClose }: { game: GameManifest; room: Room; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    dialog.current?.showModal();
  }, []);

  return (
    <dialog
      ref={dialog} className="details" aria-labelledby="details-title" onClose={onClose}
      onClick={(e) => { if (e.target === e.currentTarget) dialog.current?.close(); }}
    >
      <GameArt game={game} big />
      <div className="details-body">
        <h2 id="details-title">{game.name}</h2>
        <Chips game={game} />
        <p>{game.about ?? game.tagline}</p>
        {!game.bots && room.bots > 0 && <p className="hint">Bots can’t play this one.</p>}
        <p className="details-version">Version {game.version}</p>
        <div className="details-actions">
          <PlayButton game={game} room={room} onStart={() => dialog.current?.close()} />
          <button className="button is-quiet" onClick={() => dialog.current?.close()}>Back</button>
        </div>
        {!room.isHost && room.canPick && <p className="hint">Want to play it? Ask {room.hostName} to pick it.</p>}
      </div>
    </dialog>
  );
}

/** The "Find a game" box. It sits at the top of the lobby page, and the browser below filters by it. */
export function GameSearch({ query, onChange }: { query: string; onChange: (query: string) => void }) {
  return (
    <search className="browser-search">
      <label htmlFor="game-search" className="visually-hidden">Find a game</label>
      <input
        id="game-search" type="search" placeholder="🔎 Find a game" value={query} autoComplete="off"
        onChange={(e) => onChange(e.target.value)}
      />
    </search>
  );
}

export function GameBrowser({ room, query }: { room: Room; query: string }) {
  const [open, setOpen] = useState<string | null>(null);
  // Read once: it only changes after a game, and the lobby page reopens then.
  const [rows] = useState(() => shelves(loadPlayed()));
  const openGame = allByName().find((g) => g.manifest.id === open)?.manifest;
  const results = query.trim() ? searchGames(query) : null;
  // On big screens the list scrolls by itself, so start new search results at the top.
  const list = useRef<HTMLDivElement>(null);
  useEffect(() => {
    list.current?.scrollTo({ top: 0 });
  }, [query]);

  return (
    <div className="browser">
      <div className="browser-list" ref={list}>
        {results ? (
          <section className="shelf" aria-labelledby="results-title">
            <h3 id="results-title" role="status">
              {results.length === 0 ? `No games match “${query.trim()}”` : `${results.length} found`}
            </h3>
            <ul className="tile-grid">
              {results.map(({ manifest: g }) => <li key={g.id}><GameTile game={g} onOpen={setOpen} /></li>)}
            </ul>
          </section>
        ) : (
          <>
            <Spotlight room={room} paused={open !== null} onOpen={setOpen} />
            {rows.map((shelf) => <ShelfRow key={shelf.title} {...shelf} onOpen={setOpen} />)}
            <section className="shelf" aria-labelledby="all-title">
              <h3 id="all-title">All games</h3>
              <ul className="tile-grid">
                {allByName().map(({ manifest: g }) => <li key={g.id}><GameTile game={g} onOpen={setOpen} /></li>)}
              </ul>
            </section>
          </>
        )}
      </div>

      {openGame && <GameDetails key={openGame.id} game={openGame} room={room} onClose={() => setOpen(null)} />}
    </div>
  );
}
