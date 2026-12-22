import { useEffect, useRef, useState } from 'react';
import { MAX_PLAYERS } from '@lobster/protocol';
import type { LobbySnapshot } from '@lobster/protocol';
import { Doodle } from './Doodle.tsx';
import { DESIGNER } from './designer.ts';
import { Lobster } from './Lobster.tsx';
import { leaveLobby, send } from './connection.ts';
import { GameBrowser, GameSearch } from './GameBrowser.tsx';
import { findGame } from './games.ts';
import { ABOUT_PATH, Link } from './route.tsx';
import { BuildFooter, EnvironmentBadge } from './version.tsx';
import { VoiceButtons, VoiceStatus, VoiceTags, useMicKey } from './VoiceControls.tsx';

function resultText({ gameId, winnerNames }: NonNullable<LobbySnapshot['lastResult']>): string {
  const manifest = findGame(gameId)?.manifest;
  const name = manifest?.name ?? 'the game';
  if (winnerNames.length === 0) return `Nobody won ${name} this time.`;
  if (winnerNames.length === 1) return `${winnerNames[0]} won ${name}!`;
  if (manifest?.coop) return `${winnerNames.slice(0, -1).join(', ')} and ${winnerNames.at(-1)} won ${name} together!`;
  return `${winnerNames.join(' and ')} tied at ${name}!`;
}

function InviteButton({ code }: { code: string }) {
  const [label, setLabel] = useState('Copy invite link');
  async function copy() {
    const link = `${location.origin}/#${code}`;
    try {
      await navigator.clipboard.writeText(link);
      setLabel('Copied!');
      setTimeout(() => setLabel('Copy invite link'), 2_000);
    } catch {
      // Copying needs a secure page, so offer the link to copy by hand.
      window.prompt('Copy this link:', link);
    }
  }
  return <button className="button" onClick={copy}>{label}</button>;
}

/**
 * Asks before removing a player, in the page rather than with window.confirm, which freezes the
 * page so a controller can't answer it. Focus starts on Cancel; Escape, ○ and a tap outside cancel.
 */
function ConfirmRemove({ name, onRemove, onClose }: { name: string; onRemove: () => void; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const cancel = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    dialog.current?.showModal();
    cancel.current?.focus();
  }, []);
  return (
    <dialog
      ref={dialog} className="confirm" aria-labelledby="confirm-title" aria-describedby="confirm-text" onClose={onClose}
      onClick={(e) => { if (e.target === e.currentTarget) dialog.current?.close(); }}
    >
      <h2 id="confirm-title">Remove {name}?</h2>
      <p id="confirm-text">This also locks the lobby so they can’t come back.</p>
      <div className="confirm-actions">
        <button className="button is-main" onClick={() => { onRemove(); dialog.current?.close(); }}>Remove</button>
        <button
          ref={cancel} className="button is-quiet" data-pad-default="" data-pad-back=""
          onClick={() => dialog.current?.close()}
        >
          Cancel
        </button>
      </div>
    </dialog>
  );
}

export function LobbyRoom({ lobby, you }: { lobby: LobbySnapshot; you: string }) {
  const isHost = lobby.hostId === you;
  const hostName = lobby.players.find((p) => p.id === lobby.hostId)?.name ?? 'the host';
  const online = lobby.players.filter((p) => p.connected).length;
  const total = lobby.players.length + lobby.bots.length;
  const setBots = (count: number) => send({ type: 'bots', count });
  const [query, setQuery] = useState('');
  const [removing, setRemoving] = useState<{ id: string; name: string } | null>(null);
  useMicKey();

  return (
    <main className="lobby">
      <div className="lobby-top">
        <section className="sign" aria-labelledby="code-title">
          <h1 id="code-title">Lobby code <EnvironmentBadge /></h1>
          <p className="sign-code">{lobby.code}</p>
          <div className="sign-actions">
            <InviteButton code={lobby.code} />
            {isHost && (
              <button
                className="button" aria-pressed={lobby.locked}
                onClick={() => send({ type: 'lock', locked: !lobby.locked })}
              >
                {lobby.locked ? 'Unlock lobby' : 'Lock lobby'}
              </button>
            )}
            <VoiceButtons lobby={lobby} isHost={isHost} />
            <button className="button is-quiet" onClick={leaveLobby}>Leave</button>
          </div>
          <p className="hint" role="status">
            {lobby.locked ? '🔒 Locked. Nobody new can join.' : 'Only share this with friends you know.'}
          </p>
          <VoiceStatus lobby={lobby} you={you} />
          <GameSearch query={query} onChange={setQuery} />
        </section>

        <section className="games" aria-labelledby="games-title">
          <div className="games-head">
            <h2 id="games-title">
              {lobby.game ? 'A game is going' : isHost ? 'Pick a game' : `${hostName} is picking a game`}
            </h2>
            <p className="games-by">
              <Doodle kind="star" className="is-accent" /> Games by {DESIGNER} · <Link to={ABOUT_PATH}>About</Link>
            </p>
          </div>
          {lobby.game && (
            <p>
              Your friends are playing {findGame(lobby.game.id)?.manifest.name}. You’ll be in the next one!
              {isHost && (
                <> <button className="button is-small" onClick={() => send({ type: 'endGame' })}>End game</button></>
              )}
            </p>
          )}
          {lobby.lastResult && <p className="result" role="status">🏆 {resultText(lobby.lastResult)}</p>}
          <GameBrowser
            room={{ isHost, hostName, canPick: !lobby.game, online, bots: lobby.bots.length, testTools: lobby.testTools }} query={query}
          />
        </section>
      </div>

      <section className="sand" aria-labelledby="players-title">
        <h2 id="players-title">In the lobby <span>{total}/{MAX_PLAYERS}</span> <Doodle kind="squiggle" className="is-accent" /></h2>
        {isHost && (
          <div className="bot-controls">
            <button className="button is-small" disabled={total >= MAX_PLAYERS} onClick={() => setBots(lobby.bots.length + 1)}>Add bot</button>
            <button className="button is-small" disabled={total >= MAX_PLAYERS} onClick={() => setBots(MAX_PLAYERS - 1)}>Fill with bots</button>
            {lobby.bots.length > 0 && (
              <button className="button is-small is-quiet" onClick={() => setBots(lobby.bots.length - 1)}>Remove bot</button>
            )}
          </div>
        )}
        {lobby.bots.length > 0 && <p className="bot-hint">Bots make room when friends join.</p>}
        <ul>
          {lobby.players.map((p, i) => (
            <li key={p.id} className={p.connected ? 'player' : 'player is-away'} style={{ '--i': i } as React.CSSProperties}>
              <Lobster color={p.color} />
              <strong>{p.name}</strong>
              <span className="player-tags">
                {[
                  p.id === you && 'You',
                  p.id === lobby.hostId && 'Host',
                  p.wins > 0 && `👑 ${p.wins}`,
                  !p.connected && 'Away',
                ].filter(Boolean).join(' · ')}
              </span>
              <VoiceTags lobby={lobby} player={p} you={you} isHost={isHost} />
              {isHost && p.id !== you && (
                <button className="kick" onClick={() => setRemoving({ id: p.id, name: p.name })} aria-label={`Remove ${p.name}`}>✕</button>
              )}
            </li>
          ))}
          {lobby.bots.map((bot, i) => (
            <li key={bot.id} className="player" style={{ '--i': lobby.players.length + i } as React.CSSProperties}>
              <Lobster color={bot.color} />
              <strong>{bot.name}</strong>
              <span className="player-tags">🤖 Bot</span>
            </li>
          ))}
        </ul>
        <BuildFooter />
      </section>
      {removing && (
        <ConfirmRemove
          key={removing.id} name={removing.name}
          onRemove={() => send({ type: 'kick', playerId: removing.id })} onClose={() => setRemoving(null)}
        />
      )}
    </main>
  );
}
