import { useEffect, useState } from 'react';
import { GameStage } from './GameStage.tsx';
import { rememberPlayed } from './games.ts';
import { About } from './About.tsx';
import { Home } from './Home.tsx';
import { LobbyRoom } from './LobbyRoom.tsx';
import { clearNotice, useConnection } from './connection.ts';
import { ABOUT_PATH, usePath } from './route.tsx';
import { reloadNow, reloadQuietly, useOutOfDate } from './update.ts';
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

  // A deploy since this page loaded. Out of a lobby (home or About) there's nothing to lose, so
  // reload quietly, unless a toast is saying something. In a lobby the banner asks instead, and
  // waits for the game to end; the saved seat brings the player back to the same lobby.
  const outOfDate = useOutOfDate();
  const quiet = outOfDate && connection.link === 'off' && !connection.notice;
  const [reloading, setReloading] = useState(false);
  useEffect(() => {
    if (quiet && reloadQuietly()) setReloading(true);
  }, [quiet]);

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

      {outOfDate && !playing && !reloading && (
        <div className="update-banner" role="status">
          <p>✨ A new version is ready.</p>
          <button className="button is-main is-small" onClick={reloadNow}>Reload</button>
        </div>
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
