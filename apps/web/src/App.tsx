import { useEffect } from 'react';
import { GameStage } from './GameStage.tsx';
import { rememberPlayed } from './games.ts';
import { Home } from './Home.tsx';
import { LobbyRoom } from './LobbyRoom.tsx';
import { clearNotice, useConnection } from './connection.ts';

export function App() {
  const connection = useConnection();
  const { lobby, you } = connection;
  const playing = lobby?.game && you && lobby.game.players.some((p) => p.id === you);
  const playingId = playing ? lobby.game!.id : null;
  useEffect(() => {
    if (playingId) rememberPlayed(playingId);
  }, [playingId]);

  return (
    <>
      {!lobby || !you ? (
        connection.link === 'reconnecting'
          ? <p className="full-message" role="status">Swimming back to your lobby…</p>
          : <Home busy={connection.link === 'connecting'} />
      ) : playing ? (
        <GameStage key={lobby.game!.round} lobby={lobby} you={you} game={connection.game} />
      ) : (
        <LobbyRoom lobby={lobby} you={you} />
      )}

      <div className="toasts" aria-live="polite">
        {lobby && connection.link === 'reconnecting' && <p className="toast">Lost the signal. Reconnecting…</p>}
        {connection.notice && (
          <p className="toast">
            {connection.notice}
            <button className="toast-close" onClick={clearNotice} aria-label="Dismiss">✕</button>
          </p>
        )}
      </div>
    </>
  );
}
