import { useEffect, useState } from 'react';
import type { KeyboardEvent as ReactKeyboardEvent, MouseEvent } from 'react';
import { MAX_VOICE } from '@lobster/protocol';
import type { LobbyPlayer, LobbySnapshot } from '@lobster/protocol';
import { send } from './connection.ts';
import {
  clearMicProblem, holdTalk, retryVoice, setPushToTalk, toggleMic, toggleSelfMute, useVoice,
} from './voice.ts';
import type { VoiceView } from './voice.ts';

/** Voice chat's buttons and lights in the lobby and games (see voice.ts). */

/** True while typing in a text box, where M is just a letter. */
export function isTyping(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  if (target.isContentEditable || target instanceof HTMLTextAreaElement || target instanceof HTMLSelectElement) return true;
  if (!(target instanceof HTMLInputElement)) return false;
  return !['button', 'checkbox', 'radio', 'range', 'color', 'submit', 'reset'].includes(target.type);
}

/**
 * M turns your mic on or off, and in push-to-talk mode holding T talks, except while typing. In a
 * game that uses M or T itself, pass false for that key.
 */
export function useMicKey(micKey = true, talkKey = true): void {
  const { active, pushToTalk } = useVoice();
  useEffect(() => {
    if (!active) return;
    const talk = talkKey && pushToTalk;
    const onDown = (e: KeyboardEvent) => {
      const key = e.key.toLowerCase();
      if (e.ctrlKey || e.metaKey || e.altKey || isTyping(e.target)) return;
      if (key === 'm' && micKey) {
        e.preventDefault();
        if (!e.repeat) void toggleMic();
      } else if (key === 't' && talk) {
        e.preventDefault();
        if (!e.repeat) holdTalk(true);
      }
    };
    // Letting go always counts, even in a text box, so the mic never stays live.
    const onUp = (e: KeyboardEvent) => {
      if (talk && e.key.toLowerCase() === 't') holdTalk(false);
    };
    window.addEventListener('keydown', onDown);
    window.addEventListener('keyup', onUp);
    return () => {
      window.removeEventListener('keydown', onDown);
      window.removeEventListener('keyup', onUp);
      if (talk) holdTalk(false);
    };
  }, [active, micKey, talkKey, pushToTalk]);
}

/** The mic button's words: off, ready (push-to-talk, not held) or on (live). */
function micWords(voice: VoiceView): string {
  if (voice.live) return 'Mic on';
  if (voice.micOn && voice.pushToTalk) return 'Mic ready';
  return 'Mic off';
}

/**
 * Push-to-talk's hold-to-talk button (only in push-to-talk mode): your mic is live while it's
 * held. It holds through a drag off the button, and lets go when the finger or mouse does.
 * `talkKey` is whether T does it too, which it doesn't in a game that uses T itself.
 */
export function TalkButton({ inGame = false, talkKey = true }: { inGame?: boolean; talkKey?: boolean }) {
  const voice = useVoice();
  if (!voice.pushToTalk) return null;
  const up = () => holdTalk(false);
  const onKey = (held: boolean) => (e: ReactKeyboardEvent<HTMLButtonElement>) => {
    if (e.key !== ' ' && e.key !== 'Enter') return;
    e.preventDefault();
    if (!e.repeat) holdTalk(held);
  };
  const className = [
    'button', 'talk-button', inGame ? 'is-small stage-talk' : '', voice.talkHeld ? 'is-held' : '',
  ].filter(Boolean).join(' ');
  const label = talkKey ? 'Hold to talk (T)' : 'Hold to talk';
  return (
    <button
      className={className} aria-pressed={voice.talkHeld} aria-keyshortcuts={talkKey ? 'T' : undefined}
      aria-label={label} title={label} disabled={!voice.active || voice.micAsking}
      onPointerDown={(e) => {
        if (e.button !== 0) return;
        e.preventDefault(); // Keeps the keyboard with the game.
        e.currentTarget.setPointerCapture(e.pointerId);
        holdTalk(true);
      }}
      onPointerUp={up} onPointerCancel={up} onLostPointerCapture={up}
      onKeyDown={onKey(true)} onKeyUp={onKey(false)} onBlur={up}
      onContextMenu={(e) => e.preventDefault()}
    >
      🗣️<span className={inGame ? 'stage-mic-words' : undefined}> Hold to talk</span>
    </button>
  );
}

const ECHO_TIP_KEY = 'laser-lobster-echo-tip';

/** The echo tip shows once on this device, the first time voice comes on, until dismissed. */
function useEchoTip(active: boolean): [boolean, () => void] {
  const [shown, setShown] = useState(false);
  useEffect(() => {
    if (!active) return;
    try {
      if (localStorage.getItem(ECHO_TIP_KEY) === 'seen') return;
      localStorage.setItem(ECHO_TIP_KEY, 'seen');
    } catch { /* Storage is blocked: it shows each time instead. */ }
    setShown(true);
  }, [active]);
  return [shown, () => setShown(false)];
}

const PRIVACY_NOTE_KEY = 'laser-lobster-voice-privacy';

/** The privacy note shows once on this device, the first time the player's mic comes on, until dismissed. */
function usePrivacyNote(micOn: boolean): [boolean, () => void] {
  const [shown, setShown] = useState(false);
  useEffect(() => {
    if (!micOn) return;
    try {
      if (localStorage.getItem(PRIVACY_NOTE_KEY) === 'seen') return;
      localStorage.setItem(PRIVACY_NOTE_KEY, 'seen');
    } catch { /* Storage is blocked: it shows each time instead. */ }
    setShown(true);
  }, [micOn]);
  return [shown, () => setShown(false)];
}

/** What a player sees while the call is full and they're waiting for a spot. */
export const VOICE_FULL = `Voice is full (${MAX_VOICE} players). You’ll join when a spot opens.`;

/** You turned voice on while the call was full, so you're waiting for a spot. */
export const waitingForVoice = (lobby: LobbySnapshot, you: string) => Boolean(lobby.voice?.waiting.includes(you));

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
          className={voice.live ? 'button is-mic is-live' : 'button is-mic'} aria-pressed={voice.micOn}
          aria-keyshortcuts="M" title="Your mic (M)" disabled={!voice.active || voice.micAsking}
          onClick={() => void toggleMic()}
        >
          🎙️ {micWords(voice)}
        </button>
      )}
      {on && voice.supported && <TalkButton />}
    </>
  );
}

/** Your mic's light, and anything that went wrong, under the lobby code. */
export function VoiceStatus({ lobby, you }: { lobby: LobbySnapshot; you: string }) {
  const voice = useVoice();
  const [echoTip, hideEchoTip] = useEchoTip(Boolean(lobby.voice?.on && voice.active));
  const [privacyNote, hidePrivacyNote] = usePrivacyNote(Boolean(lobby.voice?.on && voice.micOn));
  if (!lobby.voice?.on) return null;
  const name = (id: string) => lobby.players.find((p) => p.id === id)?.name ?? 'a player';
  return (
    <div className="voice-status">
      {!voice.supported ? (
        <p className="hint is-problem">This browser can’t do voice chat.</p>
      ) : waitingForVoice(lobby, you) ? (
        <p className="hint is-problem" role="status">🎧 {VOICE_FULL}</p>
      ) : voice.live ? (
        <p className="voice-live" role="status">🎙️ Your mic is on</p>
      ) : voice.pushToTalk ? (
        <p className="hint" role="status">🎧 Voice chat is on, so you can hear everyone. Hold T or “Hold to talk” to talk.</p>
      ) : (
        <p className="hint" role="status">🎧 Voice chat is on, so you can hear everyone. Press M or the mic button to talk.</p>
      )}
      {voice.supported && (
        <label className="voice-setting">
          <input type="checkbox" checked={voice.pushToTalk} onChange={(e) => setPushToTalk(e.currentTarget.checked)} />
          {' '}Push-to-talk: your mic is only on while you hold T or “Hold to talk”
        </label>
      )}
      {privacyNote && (
        <p className="hint voice-tip" role="note">
          🔒 Voice isn’t recorded. It goes straight between players’ browsers, or through Cloudflare’s
          relay, and others in the call can see your network address.{' '}
          <button className="button is-small is-quiet" onClick={hidePrivacyNote}>Got it</button>
        </p>
      )}
      {echoTip && (
        <p className="hint voice-tip" role="note">
          💡 Playing in the same room? Use headphones, or only one person turns on voice.{' '}
          <button className="button is-small is-quiet" onClick={hideEchoTip}>Got it</button>
        </p>
      )}
      {voice.micProblem && <p className="hint is-problem" role="alert">{voice.micProblem}</p>}
      {[...voice.unreachable].map((id) => (
        <p key={id} className="hint is-problem voice-unreachable" role="alert">
          ⚠️ Voice can’t connect to {name(id)}. Some networks (like school, work or public Wi-Fi) block
          the direct connections voice needs. Everything else still works.{' '}
          <button className="button is-small" onClick={() => retryVoice(id)}>Try again</button>
        </p>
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
  const cut = voice.unreachable.has(player.id);
  const label = !them ? '' : cut ? 'Voice can’t connect' : talking ? 'Talking' : them.mic ? 'Mic on' : 'Can hear';
  return (
    <>
      <span className="player-voice">
        {them && (
          <span className={talking ? 'voice-icon is-talking' : 'voice-icon'} role="img" aria-label={label} title={label}>
            {cut ? '⚠️' : talking ? '🗣️' : them.mic ? '🎙️' : '🎧'}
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
 * live, and anything that went wrong with the mic (tap it to dismiss). `talkKey` is as for TalkButton.
 */
export function GameMicButton({ full = false, talkKey = true }: { full?: boolean; talkKey?: boolean }) {
  const voice = useVoice();
  const label = full ? VOICE_FULL : voice.live
    ? 'Your mic is on. Tap to turn it off (M)'
    : voice.micOn ? `Your mic is ready: hold ${talkKey ? 'T or ' : ''}🗣️ to talk. Tap to turn it off (M)` : 'Turn your mic on (M)';
  return (
    <>
      {voice.micProblem && (
        <button className="button is-small is-quiet stage-voice-problem" role="alert" title={voice.micProblem} onClick={clearMicProblem}>
          ⚠️ {voice.micProblem}
        </button>
      )}
      <button
        className={voice.live ? 'button is-small is-mic is-live stage-mic' : 'button is-small is-quiet is-icon is-mic stage-mic'}
        aria-pressed={voice.micOn} aria-keyshortcuts="M" aria-label={label} title={label}
        disabled={!voice.active || voice.micAsking}
        onClick={(e) => {
          void toggleMic();
          blurAfterClick(e);
        }}
      >
        🎙️{voice.live && <span className="stage-mic-words"> Mic on</span>}
      </button>
      <TalkButton inGame talkKey={talkKey} />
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

/**
 * In a game's top bar: a ⚠️ for each player voice can't connect to. Tapping it tries again; the
 * lobby explains more.
 */
export function GameVoiceTrouble({ lobby }: { lobby: LobbySnapshot }) {
  const voice = useVoice();
  const players = lobby.players.filter((p) => voice.unreachable.has(p.id));
  return (
    <>
      {players.map((p) => {
        const label = `Voice can’t connect to ${p.name}. Their network or yours may block it. Tap to try again`;
        return (
          <button
            key={p.id} className="button is-small is-quiet stage-voice-problem" aria-label={label} title={label}
            onClick={(e) => {
              retryVoice(p.id);
              blurAfterClick(e);
            }}
          >
            ⚠️ {p.name}
          </button>
        );
      })}
    </>
  );
}
