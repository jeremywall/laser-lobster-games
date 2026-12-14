import { GameStage } from './GameStage.tsx';
import { Home } from './Home.tsx';
import { TankRoom } from './TankRoom.tsx';
import { clearNotice, useLobby } from './connection.ts';

export function App() {
  const lobby = useLobby();
  const { tank, you } = lobby;
  const playing = tank?.game && you && tank.game.players.some((p) => p.id === you);

  return (
    <>
      {!tank || !you ? (
        lobby.link === 'reconnecting'
          ? <p className="full-message" role="status">Swimming back to your tank…</p>
          : <Home busy={lobby.link === 'connecting'} />
      ) : playing ? (
        <GameStage key={tank.game!.round} tank={tank} you={you} game={lobby.game} />
      ) : (
        <TankRoom tank={tank} you={you} />
      )}

      <div className="toasts" aria-live="polite">
        {tank && lobby.link === 'reconnecting' && <p className="toast">Lost the signal. Reconnecting…</p>}
        {lobby.notice && (
          <p className="toast">
            {lobby.notice}
            <button className="toast-close" onClick={clearNotice} aria-label="Dismiss">✕</button>
          </p>
        )}
      </div>
    </>
  );
}
