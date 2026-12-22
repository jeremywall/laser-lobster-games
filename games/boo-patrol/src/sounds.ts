import type { GameAudio } from '@lobster/game-sdk';
import { createSynth } from '@lobster/game-sdk/synth';
import type { Cue } from './cues.ts';
import { HEAT_WARNING } from './tuning.ts';

/** Every sound, made from simple waves. */

export interface Sounds {
  play(cue: Cue): void;
  /**
   * Call it every frame. `hum` is how many beams are on (yours counts most), `strain` how hard your
   * ghost is held, `sparks` how close crossed beams are to a blast, `near` how close yours is to crossing another, `scan` the scanner's strength, and
   * `heat` how hot your beam is while it's on, each from 0 to 1.
   */
  update(on: boolean, levels: { hum: number; strain: number; sparks: number; near: number; scan: number; heat: number }): void;
  stop(): void;
}

/** Seconds between the scanner's beeps, at its slowest and its fastest. */
const BEEP_SLOW = 1.3;
const BEEP_FAST = 0.11;
/** And between the warning beeps as your beam nears overheating. */
const HOT_SLOW = 0.36;
const HOT_FAST = 0.1;

export function createSounds(audio: GameAudio): Sounds {
  const { context, output } = audio;
  const { tone, noise, tune, isReady } = createSynth(audio);

  const sounds: Record<Cue, () => void> = {
    tick: () => tone({ wave: 'triangle', from: 440, lasts: 0.14, volume: 0.28 }),
    go: () => tone({ wave: 'triangle', from: 660, lasts: 0.4, volume: 0.28 }),
    step: () => noise(600, 260, 0.06, 0.08),
    // A zip as the beam takes hold.
    lock: () => tone({ wave: 'square', from: 300, to: 900, lasts: 0.12, volume: 0.08 }),
    // A rubbery boing.
    wriggle() {
      tone({ from: 300, to: 760, lasts: 0.14, volume: 0.24 });
      tone({ from: 760, to: 340, at: 0.13, lasts: 0.22, volume: 0.2 });
    },
    // Out of the furniture: a startled "woo!".
    flush() {
      noise(500, 1600, 0.2, 0.16);
      tone({ from: 340, to: 920, lasts: 0.28, volume: 0.22 });
    },
    // About to swoop: a rising "ooooOOO".
    warn() {
      tone({ from: 220, to: 700, lasts: 1, volume: 0.22 });
      tone({ wave: 'triangle', from: 226, to: 720, lasts: 1, volume: 0.14 });
    },
    slime() {
      noise(900, 180, 0.35, 0.42);
      tone({ from: 260, to: 70, lasts: 0.3, volume: 0.3 });
      noise(400, 140, 0.5, 0.2);
    },
    // Slime sliding off a raincoat.
    shrug() {
      noise(900, 300, 0.2, 0.22);
      tone({ from: 240, to: 520, at: 0.05, lasts: 0.2, volume: 0.24 });
    },
    // Your beam cutting out: a fizzle and a long hiss of steam.
    overheat() {
      tone({ wave: 'sawtooth', from: 620, to: 70, lasts: 0.45, volume: 0.16 });
      noise(5200, 2400, 1.3, 0.2);
    },
    // The hair dryer.
    clean() {
      noise(1500, 2400, 0.6, 0.26);
      tone({ wave: 'sawtooth', from: 170, to: 210, lasts: 0.55, volume: 0.06 });
    },
    blast() {
      noise(2600, 120, 0.7, 0.6);
      tone({ from: 160, to: 38, lasts: 0.6, volume: 0.5 });
      tone({ wave: 'sawtooth', from: 900, to: 90, lasts: 0.35, volume: 0.12 });
    },
    pickUp: () => tone({ wave: 'triangle', from: 380, to: 560, lasts: 0.12, volume: 0.22 }),
    slide: () => noise(1400, 380, 0.55, 0.22),
    open() {
      tone({ wave: 'square', from: 900, lasts: 0.03, volume: 0.12 });
      tone({ wave: 'triangle', from: 420, to: 700, at: 0.04, lasts: 0.2, volume: 0.2 });
    },
    // The lid snapping shut on a ghost.
    snap() {
      noise(2400, 700, 0.07, 0.5);
      tone({ wave: 'square', from: 240, to: 110, lasts: 0.14, volume: 0.2 });
      tune([523, 784], 0.1, 0.24);
    },
    // Something is rattling the lunchbox.
    raid() {
      for (let i = 0; i < 5; i++) tone({ wave: 'square', from: i % 2 ? 330 : 415, at: i * 0.12, lasts: 0.1, volume: 0.13 });
    },
    breakout() {
      noise(700, 2600, 0.3, 0.3);
      tone({ from: 240, to: 1100, lasts: 0.45, volume: 0.24 });
    },
    bank: () => tune([392, 523, 659, 784], 0.09, 0.3),
    // Something breaking: a crack, then bits tinkling on the floor.
    smash() {
      noise(4200, 1400, 0.16, 0.42);
      for (let i = 0; i < 5; i++) tone({ wave: 'triangle', from: 1500 + Math.random() * 1900, at: 0.05 + i * 0.05, lasts: 0.09, volume: 0.13 });
    },
    // The chandelier: a very big smash that goes on and on.
    crash() {
      tone({ wave: 'sawtooth', from: 420, to: 180, lasts: 0.3, volume: 0.09 });
      noise(3800, 260, 1.1, 0.6);
      for (let i = 0; i < 14; i++) tone({ wave: 'triangle', from: 1200 + Math.random() * 2600, at: 0.15 + i * 0.07, lasts: 0.12, volume: 0.13 });
    },
    vote: () => tone({ wave: 'triangle', from: 560, to: 840, lasts: 0.12, volume: 0.24 }),
    // A till: ka-ching.
    pay() {
      noise(3000, 1800, 0.06, 0.24);
      tune([1319, 1760], 0.09, 0.22);
      tune([523, 659, 784, 1047], 0.13, 0.26);
    },
    upgrade: () => tune([392, 494, 587, 784, 988], 0.09, 0.28),
    win: () => tune([523, 523, 659, 784, 659, 784, 1047], 0.14, 0.32),
    lose: () => tune([392, 370, 349, 294], 0.24, 0.26),
    retry: () => tune([330, 440], 0.14, 0.24),
    // Rummaging in the kitchen: pots and pans.
    load() {
      for (let i = 0; i < 7; i++) tone({ wave: 'square', from: 500 + ((i * 7) % 4) * 210, to: 420 + ((i * 7) % 4) * 190, at: i * 0.16 + (i % 3) * 0.03, lasts: 0.09, volume: 0.07 });
      noise(1800, 900, 0.5, 0.08);
    },
    throw: () => noise(500, 2200, 0.22, 0.2),
    // A pie, wherever it lands.
    splat() {
      noise(1100, 240, 0.22, 0.34);
      tone({ from: 190, to: 80, lasts: 0.16, volume: 0.24 });
    },
    // A pretender found out.
    boo() {
      tone({ wave: 'triangle', from: 880, to: 300, lasts: 0.18, volume: 0.24 });
      tone({ wave: 'triangle', from: 300, to: 980, at: 0.16, lasts: 0.26, volume: 0.24 });
    },
    // Slurped into someone: a wobbly slide down, and a nasty chord.
    possess() {
      tone({ from: 900, to: 130, lasts: 0.6, volume: 0.3 });
      for (const from of [233, 330, 466]) tone({ wave: 'sawtooth', from, to: from * 0.94, at: 0.35, lasts: 0.8, volume: 0.06 });
    },
    // And out again.
    unpossess: () => tone({ from: 150, to: 900, lasts: 0.4, volume: 0.26 }),
    // A big wet pop, and three little squeals.
    burst() {
      noise(1800, 160, 0.35, 0.5);
      tone({ from: 220, to: 50, lasts: 0.3, volume: 0.4 });
      for (let i = 0; i < 3; i++) tone({ from: 700 + i * 180, to: 1300 + i * 200, at: 0.12 + i * 0.09, lasts: 0.2, volume: 0.16 });
    },
    // The whole roof shaking as he gets up.
    rumble() {
      noise(180, 60, 2.4, 0.7);
      for (let i = 0; i < 4; i++) tone({ from: 70 - i * 6, to: 34, at: i * 0.55, lasts: 0.5, volume: 0.5 });
    },
    // Ptoo! Ptoo! Ptoo!
    spit() {
      for (let i = 0; i < 3; i++) tone({ from: 520 - i * 70, to: 130, at: i * 0.05, lasts: 0.14, volume: 0.2 });
      noise(1400, 500, 0.18, 0.26);
    },
    // Two big hands on the roof, and a whistle as something starts to fall.
    stomp() {
      tone({ from: 130, to: 32, lasts: 0.5, volume: 0.7 });
      noise(420, 90, 0.4, 0.55);
      tone({ from: 1700, to: 420, at: 0.35, lasts: 1, volume: 0.09 });
    },
    // Furniture hitting the roof, in pieces.
    thud() {
      noise(1500, 120, 0.3, 0.5);
      tone({ from: 170, to: 45, lasts: 0.26, volume: 0.45 });
      for (let i = 0; i < 4; i++) tone({ wave: 'square', from: 240 + Math.random() * 360, to: 160, at: 0.06 + i * 0.07, lasts: 0.05, volume: 0.07 });
    },
    // On somebody's colander.
    bonk() {
      for (const from of [880, 1320, 2130]) tone({ wave: 'triangle', from, to: from * 0.97, lasts: 0.6, volume: 0.13 });
      tone({ from: 300, to: 120, lasts: 0.16, volume: 0.3 });
    },
    // Down he sits: a long slide, a bump and some birdies.
    daze() {
      tone({ from: 620, to: 85, lasts: 0.9, volume: 0.28 });
      tone({ from: 95, to: 38, at: 0.85, lasts: 0.4, volume: 0.6 });
      for (let i = 0; i < 6; i++) tone({ from: 2000 + (i % 3) * 260, to: 2500, at: 1.1 + i * 0.13, lasts: 0.09, volume: 0.09 });
    },
    recover() {
      tone({ wave: 'sawtooth', from: 90, to: 260, lasts: 0.6, volume: 0.13 });
      noise(300, 1100, 0.5, 0.26);
    },
    // Slurped into two lunchboxes at once.
    gulped() {
      noise(300, 3600, 0.9, 0.36);
      tone({ from: 90, to: 1400, lasts: 0.85, volume: 0.3 });
      for (const at of [0.88, 1.02]) tone({ wave: 'square', from: 240, to: 90, at, lasts: 0.16, volume: 0.24 });
      [523, 659, 784, 1047, 1319].forEach((from, i) => tone({ wave: 'triangle', from, at: 1.2 + i * 0.1, lasts: i === 4 ? 0.5 : 0.17, volume: 0.26 }));
    },
    award: () => tune([784, 1175], 0.07, 0.24),
  };

  // The beam's hum: two notes a hair apart, so they throb. It never stops, only fades to nothing.
  const hum = new GainNode(context, { gain: 0 });
  const tint = new BiquadFilterNode(context, { type: 'lowpass', frequency: 700 });
  const notes = [98, 99.4, 196.5].map((frequency) => new OscillatorNode(context, { type: 'sawtooth', frequency }));
  for (const note of notes) {
    note.connect(tint);
    note.start();
  }
  tint.connect(hum).connect(output);

  let beepAt = 0;
  let crackleAt = 0;
  let hotAt = 0;
  return {
    play(cue) {
      if (isReady()) sounds[cue]();
    },
    update(on, { hum: beams, strain, sparks, near, scan, heat }) {
      const now = context.currentTime;
      hum.gain.setTargetAtTime(on ? Math.min(1, beams) * 0.07 : 0, now, 0.05);
      notes.forEach((note, i) => note.detune.setTargetAtTime(strain * 500 + i * 3, now, 0.1));
      if (!on || !isReady()) return;
      if (scan > 0 && now >= beepAt) {
        // Beeps speed up faster the closer you get.
        beepAt = now + BEEP_SLOW * (BEEP_FAST / BEEP_SLOW) ** scan;
        tone({ wave: 'square', from: 700 + scan * 700, lasts: 0.05, volume: 0.05 + scan * 0.03 });
      }
      if (heat >= HEAT_WARNING && now >= hotAt) {
        const near = (heat - HEAT_WARNING) / (1 - HEAT_WARNING);
        hotAt = now + HOT_SLOW + (HOT_FAST - HOT_SLOW) * near;
        tone({ wave: 'square', from: 1050 + near * 500, lasts: 0.05, volume: 0.09 + near * 0.05 });
      }
      if (sparks > 0 && now >= crackleAt) {
        crackleAt = now + 0.03 + Math.random() * 0.09 * (1.3 - sparks);
        noise(2200 + Math.random() * 2600, 900, 0.05, 0.14 + sparks * 0.26);
      } else if (near > 0 && now >= crackleAt) {
        // A crackle now and then, before they've even touched.
        crackleAt = now + 0.08 + Math.random() * 0.3 * (1.4 - near);
        noise(3200 + Math.random() * 1800, 1600, 0.03, 0.03 + near * 0.07);
      }
    },
    stop() {
      for (const note of notes) note.stop();
      hum.disconnect();
    },
  };
}
