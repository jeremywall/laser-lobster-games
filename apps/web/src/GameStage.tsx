import { useEffect, useRef, useState } from 'react';
import type { MountedGame } from '@lobster/game-sdk';
import type { LobbySnapshot } from '@lobster/protocol';
import { leaveLobby, send } from './connection.ts';
import type { ConnectionState } from './connection.ts';
import { findGame } from './games.ts';

interface Props {
  lobby: LobbySnapshot;
  you: string;
  game: ConnectionState['game'];
}

/** Opens a game and feeds it state. Rendered with a new key for every round. */
export function GameStage({ lobby, you, game }: Props) {
  const { id, round } = lobby.game!;
  const entry = findGame(id);
  const rootRef = useRef<HTMLDivElement>(null);
  const [mounted, setMounted] = useState<MountedGame<unknown> | null>(null);
  const [failed, setFailed] = useState(false);
  const players = useRef(lobby.game!.players);

  useEffect(() => {
    let cancelled = false;
    let instance: MountedGame<unknown> | null = null;
    (async () => {
      if (!entry) throw new Error(`Unknown game "${id}"`);
      const module = await entry.load();
      if (cancelled) return;
      instance = module.game.mount({
        root: rootRef.current!,
        me: you,
        players: players.current,
        send: (action) => send({ type: 'action', round, action }),
      });
      setMounted(instance);
    })().catch((error) => {
      console.error(error);
      if (!cancelled) setFailed(true);
    });
    return () => {
      cancelled = true;
      instance?.destroy();
    };
  }, []);

  useEffect(() => {
    if (mounted && game?.round === round) mounted.update(game.state);
  }, [mounted, game, round]);

  return (
    <main className="stage">
      <header>
        <h1>{entry?.manifest.name}</h1>
        {lobby.hostId === you && (
          <button className="button is-small" onClick={() => send({ type: 'endGame' })}>End game</button>
        )}
        <button className="button is-small is-quiet" onClick={leaveLobby}>Leave</button>
      </header>
      {failed && <p role="alert">This game didn’t load. Refresh the page to try again.</p>}
      <div ref={rootRef} className="stage-root" />
    </main>
  );
}
