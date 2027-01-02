import type { ClientContext } from '@lobster/game-sdk';
import type { Action, FlightEvent, Frame, State } from '@lobster/dogfight/client';
import { DONE_SECONDS } from '@lobster/dogfight/tuning';
import { cuesFor, engineOf, Hearing, isChased } from './hearing.ts';
import type { Ear } from './hearing.ts';
import { Mood } from './mood.ts';
import { Music, nextVolume, savedVolume, saveVolume, VOLUME_NAMES } from './music.ts';
import { createSounds } from './sounds.ts';
import type { Running } from './sounds.ts';
import { sinceLast, writeTune } from './tune.ts';

/** Everything you hear, and the music button. It's told what the engine draws and what the server says. */

export const MUSIC_KEY = 'KeyN';
/** R3: clicking the right stick. */
const MUSIC_PAD = 11;

export interface Speakers {
  hear(state: State & { tune: number }): void;
  draw(frame: Frame): void;
  show(event: FlightEvent): void;
  /** What's playing and how long it's taking, for the beta site's counter. */
  stats(): string;
  stop(): void;
}

/** Works out how long it is since the last 30 s began, smoothly, from states that come at uneven times. */
export class Since {
  private offset: number | null = null;

  /** `since` is what a state says, and `now` when it came, in seconds. One can only be late, so the earliest are trusted most. */
  hear(since: number, now: number): void {
    const seen = now - since;
    if (this.offset === null || Math.abs(seen - this.offset) > 1) this.offset = seen;
    else this.offset += (seen - this.offset) * (seen < this.offset ? 0.3 : 0.01);
  }

  at(now: number): number | null {
    return this.offset === null ? null : now - this.offset;
  }
}

export function createSpeakers({ root, me, audio }: Pick<ClientContext<Action>, 'root' | 'me' | 'audio'>, breedOf: (id: string) => number): Speakers {
  const sound = audio();
  const sounds = createSounds(sound);
  const hearing = new Hearing(me, breedOf);
  const mood = new Mood();
  const since = new Since();
  const seconds = () => performance.now() / 1000;
  let music: Music | null = null;
  let won: boolean | null = null;
  let ear: Ear = { at: [0, 0, 0], right: [1, 0, 0] };
  /** What this takes each frame, smoothed, in milliseconds. */
  let work = 0;

  // --- The music button, under the one that turns up and down round ---

  let volume = savedVolume();
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'df-flip';
  button.tabIndex = -1;
  button.title = 'How loud the music is (N)';
  const label = () => { button.textContent = `🎵 Music: ${VOLUME_NAMES[volume]}`; };
  const change = () => {
    volume = nextVolume(volume);
    saveVolume(volume);
    music?.setVolume(volume);
    label();
  };
  label();
  (root.querySelector('.df-left') ?? root).append(button);
  button.addEventListener('click', change);
  const onKey = (e: KeyboardEvent) => {
    if (e.code === MUSIC_KEY && !e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey) change();
  };
  window.addEventListener('keydown', onKey);
  /** It has to be let go of first, in case it's down from before. */
  let padDown = true;
  function readPads() {
    let down = false;
    // Browsers only offer controllers to secure pages. Elsewhere this is missing or throws.
    try { down = (navigator.getGamepads?.() ?? []).some((p) => p?.buttons[MUSIC_PAD]?.pressed); } catch { /* No controllers here. */ }
    if (down && !padDown) change();
    padDown = down;
  }

  /** Frames stop in the background, so nothing would keep the sounds up to date. */
  const onHide = () => {
    sounds.setHidden(document.hidden);
    music?.setHidden(document.hidden);
  };
  document.addEventListener('visibilitychange', onHide);
  onHide();

  return {
    hear(state) {
      const now = seconds();
      since.hear(sinceLast(state, DONE_SECONDS), now);
      won = state.phase === 'done' ? state.winners.includes(me) : null;
      if (!music) {
        music = new Music(sound, writeTune(state.tune), volume, () => mood.bar(seconds()));
        music.setHidden(document.hidden);
      }
      for (const cue of hearing.hear(state)) {
        if (cue.what === 'landed') mood.sting(now);
        sounds.play(cue, ear);
      }
    },
    draw({ planes, missiles, camera }) {
      const from = performance.now();
      const now = from / 1000;
      const m = camera.matrixWorld.elements;
      ear = { at: [m[12]!, m[13]!, m[14]!], right: [m[0]!, m[1]!, m[2]!] };
      readPads();
      for (const cue of hearing.step({ planes, missiles }, now)) sounds.play(cue, ear);
      const running = (d: (typeof planes)[number]): Running => ({ id: d.id, spot: [d.plane.x, d.plane.y, d.plane.z], engine: engineOf(d) });
      const flying = planes.filter((d) => d.plane.out === 0);
      const mine = flying.find((d) => d.id === me);
      sounds.update(ear, mine ? running(mine) : null, flying.filter((d) => d !== mine).map(running));
      mood.see({ near: Hearing.nearest(planes, me), chased: isChased(planes, me, hearing.coming.length) });
      const at = since.at(now);
      if (at !== null) music?.update({ at, won });
      work += (performance.now() - from - work) * 0.05;
    },
    show(event) {
      if (event.what === 'hit' && event.plane.id === me) mood.sting(seconds());
      for (const cue of cuesFor(event, me)) sounds.play(cue, ear);
    },
    stats: () => `${music?.playing ?? 0} notes · ${sounds.playing} sounds · ${work.toFixed(2)} ms`,
    stop() {
      button.removeEventListener('click', change);
      button.remove();
      window.removeEventListener('keydown', onKey);
      document.removeEventListener('visibilitychange', onHide);
      sounds.stop();
      music?.stop();
    },
  };
}
