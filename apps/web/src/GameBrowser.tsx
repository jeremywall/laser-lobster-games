import { useEffect, useRef, useState } from 'react';
import type { CSSProperties } from 'react';
import { choiceLabel, pickOptions, shownTestOptions } from '@lobster/game-sdk';
import type { GameControl, GameManifest, GameOption, TestOption } from '@lobster/game-sdk';
import { CONTROLS_TABS, controlsFor, deviceTab } from './controlsTab.ts';
import type { ControlsTab } from './controlsTab.ts';
import { send } from './connection.ts';
import { onPadStart, padFocusDefault, padInUse } from './padPages.ts';
import {
  allByName, cantStart, gameColors, isNew, loadPlayed, playerRange, searchGames, shelves,
} from './games.ts';
import type { GameEntry } from './games.ts';

interface Room {
  isHost: boolean;
  hostName: string;
  /** False while a game is going, so nobody can start another. */
  canPick: boolean;
  online: number;
  bots: number;
  /** The server has test tools on (the beta site), so the host sees games' test options. */
  testTools: boolean;
}

const artStyle = (g: GameManifest) => {
  const [top, bottom] = gameColors(g);
  return { '--top': top, '--bottom': bottom } as CSSProperties;
};

export function GameArt({ game, big }: { game: GameManifest; big?: boolean }) {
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
      {game.testOnly && <li>🧪 Beta only</li>}
    </ul>
  );
}

function PlayButton({ game, room, testOptions, options, onStart }: {
  game: GameManifest; room: Room; testOptions: Record<string, string>; options: Record<string, string>; onStart?: () => void;
}) {
  if (!room.isHost || !room.canPick) return null;
  const problem = cantStart(game, room.online, room.bots, options);
  const start = {
    type: 'start', gameId: game.id,
    ...(Object.keys(testOptions).length > 0 ? { testOptions } : {}),
    ...(Object.keys(options).length > 0 ? { options } : {}),
  } as const;
  return (
    <button
      className="button is-main" disabled={problem !== null} data-pad-default="" data-pad-play=""
      onClick={() => { onStart?.(); send(start); }}
    >
      {problem ?? 'Play'}
    </button>
  );
}

function GameTile({ game, onOpen }: { game: GameManifest; onOpen: (id: string) => void }) {
  return (
    <button className="tile" data-game-id={game.id} onClick={() => onOpen(game.id)} aria-label={`${game.name}, ${game.tagline}`}>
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

/** Picks from the test options on show, left out while on their defaults. */
const chosen = (options: TestOption[], picks: Record<string, string>) =>
  Object.fromEntries(shownTestOptions(options, picks).flatMap((o) =>
    (picks[o.key] && picks[o.key] !== o.choices[0]?.value ? [[o.key, picks[o.key]!]] : [])));

/**
 * The host's test options, only on a server with test tools on (the beta site). Options that
 * need another pick first, such as an event only on one map, stay hidden until it's made.
 */
function TestPanel({ options, picks, onPick }: {
  options: TestOption[]; picks: Record<string, string>; onPick: (key: string, value: string) => void;
}) {
  const valueOf = (o: TestOption) => picks[o.key] ?? o.choices[0]?.value ?? '';
  return (
    <fieldset className="test-panel">
      <legend><span className="env-badge">🧪 Test options</span></legend>
      <p className="test-panel-hint">Beta only. Leave them on the first choice to play normally.</p>
      {shownTestOptions(options, picks).map((o) => (
        <label key={o.key} className="test-option">
          <span>{o.label}</span>
          <select value={valueOf(o)} onChange={(e) => onPick(o.key, e.target.value)}>
            {o.choices.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
          </select>
        </label>
      ))}
    </fieldset>
  );
}

/**
 * The game's own options, such as the team size. The host picks them; everyone else sees what
 * there is to pick from, read-only, since the host's picks stay in the host's browser until Play.
 */
function OptionsPanel({ options, picks, onPick, hostName }: {
  options: GameOption[]; picks: Record<string, string>; onPick?: (key: string, value: string) => void; hostName: string;
}) {
  return (
    <fieldset className="options-panel">
      <legend>Options</legend>
      {shownTestOptions(options, picks).map((o) => (
        <label key={o.key} className="test-option">
          <span>{o.label}</span>
          {onPick ? (
            <select value={picks[o.key] ?? ''} onChange={(e) => onPick(o.key, e.target.value)}>
              {o.choices.map((c) => <option key={c.value} value={c.value}>{choiceLabel(c)}</option>)}
            </select>
          ) : (
            <span className="option-choices">{o.choices.map(choiceLabel).join(' · ')}</span>
          )}
        </label>
      ))}
      {!onPick && <p className="test-panel-hint">{hostName === '' ? 'You pick these.' : `${hostName} picks these.`}</p>}
    </fieldset>
  );
}

/** Small screens, where the controls start folded away so Play stays in sight. */
const COMPACT = '(max-width: 820px), (max-height: 700px)';

/**
 * The game's controls, one input at a time: it starts on the input this device most likely uses,
 * and switches to the controller when one turns up, until the person picks a tab themselves.
 * On small screens it starts folded behind "Controls ▸".
 */
function ControlsPanel({ controls }: { controls: GameControl[] }) {
  const [tab, setTab] = useState<ControlsTab>(() => deviceTab(padInUse()));
  const picked = useRef(false);
  const [compact] = useState(() => typeof matchMedia === 'function' && matchMedia(COMPACT).matches);
  const [open, setOpen] = useState(!compact);
  useEffect(() => {
    const padOn = () => { if (!picked.current) setTab('pad'); };
    window.addEventListener('gamepadconnected', padOn);
    return () => window.removeEventListener('gamepadconnected', padOn);
  }, []);
  const rows = controlsFor(controls, tab);
  const none = CONTROLS_TABS.find((t) => t.tab === tab)!.none;

  return (
    <section className="controls-panel" aria-labelledby="controls-title">
      <h3 id="controls-title">
        {compact ? (
          <button className="controls-toggle" aria-expanded={open} onClick={() => setOpen(!open)}>
            Controls {open ? '▾' : '▸'}
          </button>
        ) : 'Controls'}
      </h3>
      {open && (
        <>
          <div className="controls-tabs" role="group" aria-label="Show the controls for">
            {CONTROLS_TABS.map((t) => (
              <button
                key={t.tab} className="controls-tab" aria-pressed={tab === t.tab}
                onClick={() => { picked.current = true; setTab(t.tab); }}
              >
                {t.label}
              </button>
            ))}
          </div>
          {rows.length > 0 ? (
            <dl className="controls-list">
              {rows.map(([action, input]) => (
                <div key={action}><dt>{action}</dt><dd>{input}</dd></div>
              ))}
            </dl>
          ) : <p className="controls-none">{none}</p>}
        </>
      )}
    </section>
  );
}

function GameDetails({ game, room, onClose }: { game: GameManifest; room: Room; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [picks, setPicks] = useState<Record<string, string>>({});
  const testOptions = room.testTools && room.isHost && room.canPick ? (game.testOptions ?? []) : [];
  const gameOptions = game.options ?? [];
  // The host's own picks, and each option's default for how many are here for the rest.
  const [optionPicks, setOptionPicks] = useState<Record<string, string>>({});
  const options = pickOptions(gameOptions, optionPicks, room.online);
  const picksOptions = room.isHost && room.canPick;
  useEffect(() => {
    const el = dialog.current;
    if (!el) return;
    el.showModal();
    // With a controller, start on Play (or Back, if you can't play).
    if (padInUse()) padFocusDefault(el);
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
        {game.controls && game.controls.length > 0 && <ControlsPanel controls={game.controls} />}
        {gameOptions.length > 0 && (
          <OptionsPanel
            options={gameOptions} picks={options} hostName={room.isHost ? '' : room.hostName}
            onPick={picksOptions ? (key, value) => setOptionPicks({ ...optionPicks, [key]: value }) : undefined}
          />
        )}
        {testOptions.length > 0 && (
          <TestPanel options={testOptions} picks={picks} onPick={(key, value) => setPicks({ ...picks, [key]: value })} />
        )}
        <div className="details-actions">
          <PlayButton
            game={game} room={room} testOptions={chosen(testOptions, picks)} options={picksOptions ? options : {}} onStart={() => dialog.current?.close()}
          />
          <button className="button is-quiet" data-pad-default="" data-pad-back="" onClick={() => dialog.current?.close()}>Back</button>
        </div>
        {!room.isHost && room.canPick && <p className="hint">Want to play it? Ask {room.hostName} to pick it.</p>}
      </div>
    </dialog>
  );
}

/** The "Find a game" box. It sits along the bottom of the lobby-code panel, and the browser below filters by it. */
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
  const [rows] = useState(() => shelves(loadPlayed(), room.testTools));
  const openGame = allByName(room.testTools).find((g) => g.manifest.id === open)?.manifest;
  const results = query.trim() ? searchGames(query, room.testTools) : null;
  // On big screens the list scrolls by itself, so start new search results at the top.
  const list = useRef<HTMLDivElement>(null);
  useEffect(() => {
    list.current?.scrollTo({ top: 0 });
  }, [query]);

  // Start / Options on a controller: the host plays the game whose details are open, or the
  // focused tile's game, if they're allowed to start it.
  useEffect(() => onPadStart((focused) => {
    if (openGame) {
      const play = document.querySelector('dialog.details[open] [data-pad-play]');
      if (play instanceof HTMLButtonElement && !play.disabled) play.click();
      return;
    }
    if (document.querySelector('dialog[open]')) return;
    const id = focused?.closest<HTMLElement>('.tile')?.dataset.gameId;
    const game = allByName(room.testTools).find((g) => g.manifest.id === id)?.manifest;
    if (!game || !room.isHost || !room.canPick || cantStart(game, room.online, room.bots) !== null) return;
    send({ type: 'start', gameId: game.id });
  }));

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
            {rows.map((shelf) => <ShelfRow key={shelf.title} {...shelf} onOpen={setOpen} />)}
            <section className="shelf" aria-labelledby="all-title">
              <h3 id="all-title">All games</h3>
              <ul className="tile-grid">
                {allByName(room.testTools).map(({ manifest: g }) => <li key={g.id}><GameTile game={g} onOpen={setOpen} /></li>)}
              </ul>
            </section>
          </>
        )}
      </div>

      {openGame && <GameDetails key={openGame.id} game={openGame} room={room} onClose={() => setOpen(null)} />}
    </div>
  );
}
