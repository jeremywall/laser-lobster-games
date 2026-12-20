import { useEffect } from 'react';
import { GameStage } from './GameStage.tsx';
import { rememberPlayed } from './games.ts';
import { About } from './About.tsx';
import { Home } from './Home.tsx';
import { LobbyRoom } from './LobbyRoom.tsx';
import { clearNotice, useConnection } from './connection.ts';
import { ABOUT_PATH, usePath } from './route.tsx';
// Voice chat belongs to the lobby, not the game: it runs for as long as you're in a lobby.
import './voice.ts';

export function App() {
  const connection = useConnection();
  const path = usePath();
  const { lobby, you } = connection;
  const playing = lobby?.game && you && lobby.game.players.some((p) => p.id === you);
  const playingId = playing ? lobby.game!.id : null;
  useEffect(() => {
    if (playingId) rememberPlayed(playingId);
  }, [playingId]);

  return (
    <>
      {/* The About page shows over the home page or the lobby (which stays open), but not over a game. */}
      {path === ABOUT_PATH && !playing ? (
        <About />
      ) : !lobby || !you ? (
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
