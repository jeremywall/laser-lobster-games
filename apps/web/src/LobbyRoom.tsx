import { useState } from 'react';
import { MAX_PLAYERS } from '@lobster/protocol';
import type { LobbySnapshot } from '@lobster/protocol';
import { Lobster } from './Lobster.tsx';
import { leaveLobby, send } from './connection.ts';
import { findGame, games } from './games.ts';

function resultText({ gameId, winnerNames }: NonNullable<LobbySnapshot['lastResult']>): string {
  const name = findGame(gameId)?.manifest.name ?? 'the game';
  if (winnerNames.length === 0) return `Nobody won ${name} this time.`;
  if (winnerNames.length === 1) return `${winnerNames[0]} won ${name}!`;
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

export function LobbyRoom({ lobby, you }: { lobby: LobbySnapshot; you: string }) {
  const isHost = lobby.hostId === you;
  const hostName = lobby.players.find((p) => p.id === lobby.hostId)?.name ?? 'the host';
  const online = lobby.players.filter((p) => p.connected).length;
  const total = lobby.players.length + lobby.bots.length;
  const setBots = (count: number) => send({ type: 'bots', count });

  function kick(id: string, name: string) {
    if (window.confirm(`Remove ${name}? This also locks the lobby so they can’t come back.`)) {
      send({ type: 'kick', playerId: id });
    }
  }

  return (
    <main className="lobby">
      <div className="lobby-top">
        <section className="sign" aria-labelledby="code-title">
          <h1 id="code-title">Lobby code</h1>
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
            <button className="button is-quiet" onClick={leaveLobby}>Leave</button>
          </div>
          <p className="hint" role="status">
            {lobby.locked ? '🔒 Locked. Nobody new can join.' : 'Only share this with friends you know.'}
          </p>
        </section>

        <section className="games" aria-labelledby="games-title">
          <h2 id="games-title">
            {lobby.game ? 'A game is going' : isHost ? 'Pick a game' : `${hostName} is picking a game`}
          </h2>
          {lobby.game && (
            <p>
              Your friends are playing {findGame(lobby.game.id)?.manifest.name}. You’ll be in the next one!
              {isHost && (
                <> <button className="button is-small" onClick={() => send({ type: 'endGame' })}>End game</button></>
              )}
            </p>
          )}
          {lobby.lastResult && <p className="result" role="status">🏆 {resultText(lobby.lastResult)}</p>}
          <ul>
            {games.map(({ manifest: g }) => {
              const ready = online + (g.bots ? lobby.bots.length : 0);
              const needs = ready < g.minPlayers ? `Needs ${g.minPlayers} players`
                : online > g.maxPlayers ? `Only ${g.maxPlayers} can play` : null;
              return (
                <li key={g.id} className="game-card">
                  <span className="game-emoji" aria-hidden="true">{g.emoji}</span>
                  <div>
                    <h3>{g.name}</h3>
                    <p>{g.tagline}</p>
                    {!g.bots && lobby.bots.length > 0 && <p>Bots can’t play this one.</p>}
                  </div>
                  {isHost && !lobby.game && (
                    <button
                      className="button is-main" disabled={needs !== null}
                      onClick={() => send({ type: 'start', gameId: g.id })}
                    >
                      {needs ?? 'Play'}
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
        </section>
      </div>

      <section className="sand" aria-labelledby="players-title">
        <h2 id="players-title">In the lobby <span>{total}/{MAX_PLAYERS}</span></h2>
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
              {isHost && p.id !== you && (
                <button className="kick" onClick={() => kick(p.id, p.name)} aria-label={`Remove ${p.name}`}>✕</button>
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
      </section>
    </main>
  );
}
