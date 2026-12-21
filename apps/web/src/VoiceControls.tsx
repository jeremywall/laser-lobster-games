import { useEffect } from 'react';
import type { MouseEvent } from 'react';
import type { LobbyPlayer, LobbySnapshot } from '@lobster/protocol';
import { send } from './connection.ts';
import { clearMicProblem, toggleMic, toggleSelfMute, useVoice } from './voice.ts';

/** Voice chat's buttons and lights in the lobby (beta only; see voice.ts). */

/** True while typing in a text box, where M is just a letter. */
export function isTyping(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  if (target.isContentEditable || target instanceof HTMLTextAreaElement || target instanceof HTMLSelectElement) return true;
  if (!(target instanceof HTMLInputElement)) return false;
  return !['button', 'checkbox', 'radio', 'range', 'color', 'submit', 'reset'].includes(target.type);
}

/** M turns your mic on or off, except while typing. In a game that uses M itself, pass false. */
export function useMicKey(enabled = true): void {
  const { active } = useVoice();
  useEffect(() => {
    if (!active || !enabled) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() !== 'm' || e.repeat || e.ctrlKey || e.metaKey || e.altKey || isTyping(e.target)) return;
      e.preventDefault();
      void toggleMic();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [active, enabled]);
}

/** The host's voice switch and everyone's mic button, beside the lobby's other buttons. */
export function VoiceButtons({ lobby, isHost }: { lobby: LobbySnapshot; isHost: boolean }) {
  const voice = useVoice();
  if (!lobby.voice) return null;
  const on = lobby.voice.on;
  return (
    <>
      {isHost && (
        <button className="button" aria-pressed={on} onClick={() => send({ type: 'voiceSwitch', on: !on })}>
          🎙️ Voice chat: {on ? 'on' : 'off'}
        </button>
      )}
      {on && voice.supported && (
        <button
          className={voice.micOn ? 'button is-mic is-live' : 'button is-mic'} aria-pressed={voice.micOn}
          aria-keyshortcuts="M" title="Your mic (M)" disabled={!voice.active || voice.micAsking}
          onClick={() => void toggleMic()}
        >
          {voice.micOn ? '🎙️ Mic on' : '🎙️ Mic off'}
        </button>
      )}
    </>
  );
}

/** Your mic's light, and anything that went wrong, under the lobby code. */
export function VoiceStatus({ lobby }: { lobby: LobbySnapshot }) {
  const voice = useVoice();
  if (!lobby.voice?.on) return null;
  const name = (id: string) => lobby.players.find((p) => p.id === id)?.name ?? 'a player';
  return (
    <div className="voice-status">
      {!voice.supported ? (
        <p className="hint is-problem">This browser can’t do voice chat.</p>
      ) : voice.micOn ? (
        <p className="voice-live" role="status">🎙️ Your mic is on</p>
      ) : (
        <p className="hint" role="status">🎧 Voice chat is on, so you can hear everyone. Press M or the mic button to talk.</p>
      )}
      {voice.micProblem && <p className="hint is-problem" role="alert">{voice.micProblem}</p>}
      {[...voice.unreachable].map((id) => (
        <p key={id} className="hint is-problem">Voice couldn’t reach {name(id)}.</p>
      ))}
      {voice.needsTap && (
        // Any tap lets the browser play sound; this button gives one something to tap.
        <button className="button is-small">🔈 Tap to hear voice</button>
      )}
    </div>
  );
}

/** By a player's name: who can hear, whose mic is on, who's talking, and the mute buttons. */
export function VoiceTags({ lobby, player, you, isHost }: { lobby: LobbySnapshot; player: LobbyPlayer; you: string; isHost: boolean }) {
  const voice = useVoice();
  if (!lobby.voice?.on) return null;
  const them = lobby.voice.players[player.id];
  const hostMuted = lobby.voice.muted.includes(player.id);
  const talking = voice.speaking.has(player.id) && !hostMuted;
  const selfMuted = voice.selfMuted.has(player.id);
  const label = !them ? '' : talking ? 'Talking' : them.mic ? 'Mic on' : 'Can hear';
  return (
    <>
      <span className="player-voice">
        {them && (
          <span className={talking ? 'voice-icon is-talking' : 'voice-icon'} role="img" aria-label={label} title={label}>
            {talking ? '🗣️' : them.mic ? '🎙️' : '🎧'}
          </span>
        )}
        {hostMuted && ' Muted by host'}
      </span>
      {player.id !== you && (
        <button
          className="voice-mute" aria-pressed={selfMuted}
          aria-label={`${selfMuted ? 'Unmute' : 'Mute'} ${player.name} for you`} title={selfMuted ? 'Muted for you' : 'Mute for you'}
          onClick={() => toggleSelfMute(player.id)}
        >
          🔇
        </button>
      )}
      {isHost && player.id !== you && (
        <button
          className="button is-small is-quiet voice-host-mute"
          onClick={() => send({ type: 'voiceMute', playerId: player.id, muted: !hostMuted })}
        >
          {hostMuted ? 'Allow mic' : 'Mute for all'}
        </button>
      )}
    </>
  );
}

/** Gives the keyboard back to the game after a click, or the space bar would press the button again. */
function blurAfterClick(e: MouseEvent<HTMLButtonElement>) {
  if (e.detail > 0) e.currentTarget.blur();
}

/**
 * In a game's top bar: your mic button, which is also the "🎙️ Mic on" light while your mic is
 * live, and anything that went wrong with the mic (tap it to dismiss).
 */
export function GameMicButton() {
  const voice = useVoice();
  const label = voice.micOn ? 'Turn your mic off (M)' : 'Turn your mic on (M)';
  return (
    <>
      {voice.micProblem && (
        <button className="button is-small is-quiet stage-voice-problem" role="alert" title={voice.micProblem} onClick={clearMicProblem}>
          ⚠️ {voice.micProblem}
        </button>
      )}
      <button
        className={voice.micOn ? 'button is-small is-mic is-live stage-mic' : 'button is-small is-quiet is-icon is-mic stage-mic'}
        aria-pressed={voice.micOn} aria-keyshortcuts="M" aria-label={label} title={label}
        disabled={!voice.active || voice.micAsking}
        onClick={(e) => {
          void toggleMic();
          blurAfterClick(e);
        }}
      >
        🎙️{voice.micOn && <span className="stage-mic-words"> Mic on</span>}
      </button>
    </>
  );
}

/**
 * In a game's top bar, for games that don't show who's talking by their names: the names of
 * whoever's talking. Tapping a name mutes them just for you (🔇), and tapping it again unmutes.
 */
export function TalkingList({ lobby, you }: { lobby: LobbySnapshot; you: string }) {
  const voice = useVoice();
  const hostMuted = lobby.voice?.muted ?? [];
  const ids = [...voice.speaking].filter((id) => id !== you && !hostMuted.includes(id));
  const players = lobby.players.filter((p) => ids.includes(p.id));
  return (
    <div className="stage-talking" aria-label="Talking now">
      {players.map((p) => {
        const muted = voice.selfMuted.has(p.id);
        return (
          <button
            key={p.id} className={muted ? 'stage-talker is-muted' : 'stage-talker'} aria-pressed={muted}
            aria-label={`${p.name} is talking. ${muted ? 'Unmute' : 'Mute'} them for you`}
            title={muted ? 'Muted for you: tap to unmute' : 'Tap to mute for you'}
            onClick={(e) => {
              toggleSelfMute(p.id);
              blurAfterClick(e);
            }}
          >
            {muted ? '🔇' : '🗣️'} {p.name}
          </button>
        );
      })}
    </div>
  );
}
