import { useEffect, useRef, useState } from 'react';
import type { MountedGame } from '@lobster/game-sdk';
import type { LobbySnapshot } from '@lobster/protocol';
import { getAudio, isMuted, setMuted } from './audio.ts';
import { getConnection, leaveLobby, send, subscribeConnection } from './connection.ts';
import type { ConnectionState } from './connection.ts';
import { findGame } from './games.ts';
import { counterShown, isToggleKey } from './fps.ts';
import { FrameCounter, loadHidden, saveHidden } from './FrameCounter.tsx';
import { pausePad } from './padPages.ts';
import { EnvironmentBadge } from './version.tsx';
import { GameMicButton, GameVoiceTrouble, TalkingList, useMicKey, waitingForVoice } from './VoiceControls.tsx';
import { controlsUseM, controlsUseT, createGameVoice, talking } from './gameVoice.ts';
import { getVoice, subscribeVoice, useVoice } from './voice.ts';

interface Props {
  lobby: LobbySnapshot;
  you: string;
  game: ConnectionState['game'];
}

function MuteButton() {
  const [muted, set] = useState(isMuted);
  return (
    <button
      className="button is-small is-quiet is-icon"
      aria-label={muted ? 'Turn sound on' : 'Mute'}
      title={muted ? 'Turn sound on' : 'Mute'}
      onClick={(e) => {
        setMuted(!muted);
        set(!muted);
        // Give the keyboard back to the game, or the space bar would press this again.
        if (e.detail > 0) e.currentTarget.blur();
      }}
    >
      {muted ? '🔇' : '🔊'}
    </button>
  );
}

/** Hides and shows the frames-per-second counter on the beta site. F3 does the same. */
function FrameCounterButton({ shown, onToggle }: { shown: boolean; onToggle: () => void }) {
  const label = shown ? 'Hide the frame counter (F3)' : 'Show the frame counter (F3)';
  return (
    <button
      className={`button is-small is-quiet is-icon frame-counter-button${shown ? ' is-on' : ''}`}
      aria-label={label}
      aria-pressed={shown}
      title={label}
      onClick={(e) => {
        onToggle();
        // Give the keyboard back to the game.
        if (e.detail > 0) e.currentTarget.blur();
      }}
    >
      📊
    </button>
  );
}

/** Opens a game and feeds it state. Rendered with a new key for every round. */
export function GameStage({ lobby, you, game }: Props) {
  const { id, round } = lobby.game!;
  const entry = findGame(id);
  const rootRef = useRef<HTMLDivElement>(null);
  const [mounted, setMounted] = useState<MountedGame<unknown> | null>(null);
  const [failed, setFailed] = useState(false);
  const players = useRef(lobby.game!.players);
  /** The line the game adds to the frame counter with `ctx.stats()`. */
  const gameLine = useRef('');
  const testTools = lobby.testTools;
  const [counter, setCounter] = useState(() => counterShown(testTools, loadHidden()));
  const toggleCounter = () => setCounter((shown) => {
    saveHidden(shown);
    return !shown;
  });

  // The game owns the controller while it's on; the pages pick it up again when it ends.
  useEffect(() => pausePad(), []);

  // Voice chat: M is the mic and T is push-to-talk here too, unless the game uses them.
  const voice = useVoice();
  const voiceOn = Boolean(lobby.voice?.on && voice.supported);
  const talkKey = !controlsUseT(entry?.manifest.controls);
  useMicKey(!controlsUseM(entry?.manifest.controls), talkKey);
  /** The game shows who's talking by their names itself (ctx.voice), so the top bar doesn't. */
  const [gameShowsTalking, setGameShowsTalking] = useState(false);

  useEffect(() => {
    if (!testTools) return;
    const onKey = (e: KeyboardEvent) => {
      if (!isToggleKey(e)) return;
      e.preventDefault(); // F3 is the browser's "find next".
      toggleCounter();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [testTools]);

  useEffect(() => {
    let canceled = false;
    let instance: MountedGame<unknown> | null = null;
    const gameVoice = createGameVoice({
      get: () => talking(getVoice().speaking, getConnection().lobby?.voice?.muted ?? []),
      subscribe: (fn) => {
        // The host's mutes are in the lobby, so a change there counts too.
        const stops = [subscribeVoice(fn), subscribeConnection(fn)];
        return () => stops.forEach((stop) => stop());
      },
    }, () => setGameShowsTalking(true));
    (async () => {
      if (!entry) throw new Error(`Unknown game "${id}"`);
      const module = await entry.load();
      if (canceled) return;
      instance = module.game.mount({
        root: rootRef.current!,
        me: you,
        players: players.current,
        audio: getAudio,
        send: (action) => send({ type: 'action', round, action }),
        stats: (text) => { gameLine.current = text; },
        voice: gameVoice.voice,
      });
      setMounted(instance);
    })().catch((error) => {
      console.error(error);
      if (!canceled) setFailed(true);
    });
    return () => {
      canceled = true;
      gameVoice.destroy();
      instance?.destroy();
    };
  }, []);

  useEffect(() => {
    if (mounted && game?.round === round) mounted.update(game.state);
  }, [mounted, game, round]);

  return (
    <main className="stage">
      <header className={voiceOn ? 'has-voice' : undefined}>
        <h1>
          {entry?.manifest.name}
          {entry && <small className="stage-version"> v{entry.manifest.version}</small>}
          {' '}<EnvironmentBadge />
        </h1>
        {testTools && counter && <FrameCounter gameLine={gameLine} />}
        {testTools && <FrameCounterButton shown={counter} onToggle={toggleCounter} />}
        {voiceOn && !gameShowsTalking && <TalkingList lobby={lobby} you={you} />}
        {voiceOn && <GameVoiceTrouble lobby={lobby} />}
        {voiceOn && <GameMicButton full={waitingForVoice(lobby, you)} talkKey={talkKey} />}
        {entry?.manifest.sound && <MuteButton />}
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
