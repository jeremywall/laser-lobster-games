import { useEffect, useRef, useState } from 'react';
import type { MountedGame } from '@lobster/game-sdk';
import type { TankSnapshot } from '@lobster/protocol';
import { leaveTank, send } from './connection.ts';
import type { LobbyState } from './connection.ts';
import { findGame } from './games.ts';

interface Props {
  tank: TankSnapshot;
  you: string;
  game: LobbyState['game'];
}

/** Opens a game and feeds it state. Rendered with a new key for every round. */
export function GameStage({ tank, you, game }: Props) {
  const { id, round, playerIds } = tank.game!;
  const entry = findGame(id);
  const rootRef = useRef<HTMLDivElement>(null);
  const [mounted, setMounted] = useState<MountedGame<unknown> | null>(null);
  const [failed, setFailed] = useState(false);
  const players = useRef(tank.players.filter((p) => playerIds.includes(p.id)));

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
        players: players.current.map(({ id, name, color }) => ({ id, name, color })),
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
        {tank.hostId === you && (
          <button className="button is-small" onClick={() => send({ type: 'endGame' })}>End game</button>
        )}
        <button className="button is-small is-quiet" onClick={leaveTank}>Leave</button>
      </header>
      {failed && <p role="alert">This game didn’t load. Refresh the page to try again.</p>}
      <div ref={rootRef} className="stage-root" />
    </main>
  );
}
