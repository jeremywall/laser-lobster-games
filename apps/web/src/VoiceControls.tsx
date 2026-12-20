import { useEffect } from 'react';
import type { LobbyPlayer, LobbySnapshot } from '@lobster/protocol';
import { send } from './connection.ts';
import { toggleMic, toggleSelfMute, useVoice } from './voice.ts';

/** Voice chat's buttons and lights in the lobby (beta only; see voice.ts). */

/** True while typing in a text box, where M is just a letter. */
export function isTyping(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  if (target.isContentEditable || target instanceof HTMLTextAreaElement || target instanceof HTMLSelectElement) return true;
  if (!(target instanceof HTMLInputElement)) return false;
  return !['button', 'checkbox', 'radio', 'range', 'color', 'submit', 'reset'].includes(target.type);
}

/** M turns your mic on or off, except while typing. */
export function useMicKey(): void {
  const { active } = useVoice();
  useEffect(() => {
    if (!active) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() !== 'm' || e.repeat || e.ctrlKey || e.metaKey || e.altKey || isTyping(e.target)) return;
      e.preventDefault();
      void toggleMic();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [active]);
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

/** While a game is on, a small light that your mic is still live. */
export function MicLight() {
  const { micOn } = useVoice();
  return micOn ? <span className="voice-live is-small" role="status">🎙️ Mic on</span> : null;
}
