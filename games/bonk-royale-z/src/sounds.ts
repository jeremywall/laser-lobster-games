import type { GameAudio } from '@lobster/game-sdk';
import { createSynth } from '@lobster/game-sdk/synth';
import { COO_GAP, COO_JITTER, cooAt, ENGINE_PITCH, GROWL_JITTER, growlAt, humAt, SNARL_GAP, SNARL_REACH } from './cues.ts';
import type { Cue } from './cues.ts';
import { DISCO_BPM } from './disco.ts';
import { CANNON_FLIGHT } from './pirates.ts';
import type { ReloadSound } from './reload.ts';
import { RIDE_COOS, whumpsBy } from './ride.ts';
import type { WeaponId } from './shared.ts';
import type { VehicleKind } from './vehicles.ts';

export interface Sounds {
  play(cue: Cue): void;
  /** Your own shot (or the whoosh of your mallet), played the moment you fire. */
  fire(weapon: WeaponId): void;
  /** One step of a reload (see RELOAD_SOUNDS in reload.ts), at this share of full volume: 1 for yours. */
  reload(step: ReloadSound, level: number): void;
  /** How loud the flamethrower roar is, from 0 (silent) to 1 (yours). Call it every frame. */
  flame(level: number): void;
  /**
   * How far the sasquatch is from you, or null when it's gone or you're out. Call it every frame:
   * it growls louder and more often the closer it is, and snarls when it's about to swipe.
   */
  growl(distance: number | null): void;
  /**
   * How far the giant pigeon is from you while it's perched, or null when it's gone, flying, or
   * you're out. Call it every frame: it coos now and then, louder the closer it is.
   */
  coo(distance: number | null): void;
  /**
   * How loud the disco storm's dance music is, from 0 (off) to 1 (out dancing in it). Call it
   * every frame: it keeps a beat going while it's above 0.
   */
  music(level: number): void;
  /**
   * How far the nearest unopened loot box is from you, or null when there isn't one or you're out,
   * and how far along you are opening it (0 to 1). Call it every frame: it hums softly, and the
   * hum climbs as you open one.
   */
  hum(distance: number | null, opening: number): void;
  /**
   * The ride in on the giant pigeon: how far it is from you and how many seconds it has been flying
   * (see ride.ts), or null when it's gone. Call it every frame: its wings whump, and it coos.
   */
  ride(distance: number | null, since: number): void;
  /** How strong the wind in your ears is, from 0 to 1: on the pigeon, and falling from up high. Call it every frame. */
  wind(level: number): void;
  /**
   * The loudest engine you can hear (see engineAt in cues.ts), or null for none, and how hard its
   * tires are squealing, 0 to 1. Call it every frame.
   */
  engine(engine: { kind: VehicleKind; pitch: number; volume: number; skid: number } | null): void;
  /** A vehicle's horn, at this share of full volume. */
  honk(kind: VehicleKind, level: number): void;
  /** A beep for a vote or a weapon swap. */
  click(): void;
  destroy(): void;
}

/** The giant pigeon everyone rides in on is heard this far away, quieter the further it gets. */
const RIDE_EARSHOT = 110;

export function createSounds(audio: GameAudio): Sounds {
  const { context, output } = audio;
  const { tone, noise, tune, isReady } = createSynth(audio);

  // The flamethrower never stops, it just goes silent, so it can roar smoothly.
  const hiss = context.createBuffer(1, context.sampleRate, context.sampleRate);
  const samples = hiss.getChannelData(0);
  for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
  const roar = new AudioBufferSourceNode(context, { buffer: hiss, loop: true });
  const roarFilter = new BiquadFilterNode(context, { type: 'lowpass', frequency: 700, Q: 0.8 });
  const roarVolume = new GainNode(context, { gain: 0 });
  roar.connect(roarFilter).connect(roarVolume).connect(output);
  roar.start();

  // And the wind up high, which rises and falls a little as it blows.
  const windNoise = new AudioBufferSourceNode(context, { buffer: hiss, loop: true, playbackRate: 0.6 });
  const windFilter = new BiquadFilterNode(context, { type: 'bandpass', frequency: 420, Q: 0.7 });
  const windVolume = new GainNode(context, { gain: 0 });
  windNoise.connect(windFilter).connect(windVolume).connect(output);
  windNoise.start();

  // Loot boxes hum the same way: two soft notes, a fifth apart, that swell and sink.
  const HUM = [146.8, 220] as const;
  const humVolume = new GainNode(context, { gain: 0 });
  const humSwell = new GainNode(context, { gain: 1 });
  const swell = new OscillatorNode(context, { type: 'sine', frequency: 0.9 });
  const swellDepth = new GainNode(context, { gain: 0.35 });
  swell.connect(swellDepth).connect(humSwell.gain);
  const humNotes = HUM.map((frequency) => new OscillatorNode(context, { type: 'triangle', frequency }));
  for (const n of humNotes) n.connect(humSwell);
  humSwell.connect(humVolume).connect(output);
  for (const n of [swell, ...humNotes]) n.start();

  // And so does an engine: a buzzy note chugging away, with a squeal of tires over it.
  const motor = new OscillatorNode(context, { type: 'sawtooth', frequency: 60 });
  const motorSub = new OscillatorNode(context, { type: 'triangle', frequency: 30 });
  const chug = new OscillatorNode(context, { type: 'sine', frequency: 9 });
  const chugDepth = new GainNode(context, { gain: 0.35 });
  const motorTone = new BiquadFilterNode(context, { type: 'lowpass', frequency: 500, Q: 1.5 });
  const motorBeat = new GainNode(context, { gain: 0.65 });
  const motorVolume = new GainNode(context, { gain: 0 });
  chug.connect(chugDepth).connect(motorBeat.gain);
  motor.connect(motorTone);
  motorSub.connect(motorTone);
  motorTone.connect(motorBeat).connect(motorVolume).connect(output);
  const squealNoise = new AudioBufferSourceNode(context, { buffer: hiss, loop: true });
  const squealTone = new BiquadFilterNode(context, { type: 'bandpass', frequency: 1500, Q: 9 });
  const squealVolume = new GainNode(context, { gain: 0 });
  squealNoise.connect(squealTone).connect(squealVolume).connect(output);
  for (const n of [motor, motorSub, chug, squealNoise]) n.start();
  let motorKind: VehicleKind | null = null;
  /** When the next squeak, gurgle or rattle is due, from the ones without an engine. */
  let rollAt = 0;

  // The disco storm's dance music has its own volume knob, so it can swell and fade smoothly.
  const musicVolume = new GainNode(context, { gain: 0 });
  musicVolume.connect(output);
  /** One synth note in the music, at a set time on the audio clock. */
  function note(wave: OscillatorType, from: number, to: number, at: number, lasts: number, volume: number) {
    const source = new OscillatorNode(context, { type: wave, frequency: from });
    if (to !== from) source.frequency.exponentialRampToValueAtTime(to, at + lasts);
    const gain = new GainNode(context, { gain: 0 });
    gain.gain.setValueAtTime(0, at);
    gain.gain.linearRampToValueAtTime(volume, at + 0.005);
    gain.gain.exponentialRampToValueAtTime(0.0005, at + lasts);
    source.connect(gain).connect(musicVolume);
    source.start(at);
    source.stop(at + lasts);
  }
  /** A hiss in the music: a hi-hat or a clap. */
  function hit(at: number, lasts: number, type: BiquadFilterType, frequency: number, volume: number) {
    const source = new AudioBufferSourceNode(context, { buffer: hiss });
    const filter = new BiquadFilterNode(context, { type, frequency, Q: 0.8 });
    const gain = new GainNode(context, { gain: 0 });
    gain.gain.setValueAtTime(volume, at);
    gain.gain.exponentialRampToValueAtTime(0.0005, at + lasts);
    source.connect(filter).connect(gain).connect(musicVolume);
    source.start(at, Math.random() * 0.5);
    source.stop(at + lasts);
  }
  // Our own little four-bar disco loop, in eighth notes: [bass root, chord] for each bar.
  const BARS: [number, number[]][] = [
    [110, [440, 523, 659]],
    [87.3, [349, 440, 523]],
    [130.8, [392, 523, 659]],
    [98, [392, 494, 587]],
  ];
  /** One eighth note of the loop: four on the floor, open hats on the offbeat, an octave-jumping bass, and chord stabs. */
  function groove(step: number, at: number) {
    const eighth = 30 / DISCO_BPM;
    const [root, chord] = BARS[Math.floor(step / 8) % BARS.length]!;
    const i = step % 8;
    if (i % 2 === 0) note('sine', 150, 45, at, 0.22, 0.9);
    else hit(at, 0.12, 'highpass', 7000, 0.35);
    if (i === 2 || i === 6) hit(at, 0.15, 'bandpass', 1500, 0.5);
    note('square', i % 2 ? root * 2 : root, i % 2 ? root * 2 : root, at, eighth * 0.8, 0.18);
    if (i === 3 || i === 7) for (const n of chord) note('sawtooth', n, n, at, eighth * 0.9, 0.05);
  }
  let musicStep = -1;
  let musicAt = 0;

  /** A bubble swelling and letting go, at this share of full volume and pitch. */
  function bloop(level: number, pitch: number) {
    const from = (190 + Math.random() * 30) * pitch;
    tone({ from, to: from * 1.5, lasts: 0.12, volume: 0.42 * level });
    tone({ from: from * 1.4, to: from * 3.4, at: 0.1, lasts: 0.11, volume: 0.36 * level });
    noise(700, 1500, 0.14, 0.09 * level);
  }

  /** A wobbly, spooky whistle, like an old film's flying saucer. */
  function spooky(from: number, to: number, lasts: number, volume: number) {
    const start = context.currentTime;
    const source = new OscillatorNode(context, { type: 'sine', frequency: from });
    source.frequency.setValueAtTime(from, start);
    source.frequency.exponentialRampToValueAtTime(to, start + lasts);
    const wobble = new OscillatorNode(context, { type: 'sine', frequency: 6 });
    const depth = new GainNode(context, { gain: from * 0.06 });
    wobble.connect(depth).connect(source.frequency);
    const gain = new GainNode(context, { gain: 0 });
    gain.gain.setValueAtTime(0, start);
    gain.gain.linearRampToValueAtTime(volume, start + lasts * 0.25);
    gain.gain.setValueAtTime(volume, start + lasts * 0.7);
    gain.gain.exponentialRampToValueAtTime(0.0005, start + lasts);
    source.connect(gain).connect(output);
    for (const node of [source, wobble]) {
      node.start(start);
      node.stop(start + lasts);
    }
  }

  /** A cartoon spring: a pitch that swoops up while it wobbles fast, like a ruler twanged on a desk. */
  function boing(volume: number) {
    const start = context.currentTime;
    const lasts = 0.55;
    const source = new OscillatorNode(context, { type: 'triangle', frequency: 160 });
    source.frequency.setValueAtTime(160, start);
    source.frequency.exponentialRampToValueAtTime(520, start + lasts * 0.6);
    source.frequency.exponentialRampToValueAtTime(420, start + lasts);
    const wobble = new OscillatorNode(context, { type: 'sine', frequency: 18 });
    const depth = new GainNode(context, { gain: 60 });
    depth.gain.setValueAtTime(60, start);
    depth.gain.exponentialRampToValueAtTime(4, start + lasts);
    wobble.connect(depth).connect(source.frequency);
    const gain = new GainNode(context, { gain: 0 });
    gain.gain.setValueAtTime(0, start);
    gain.gain.linearRampToValueAtTime(volume, start + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0005, start + lasts);
    source.connect(gain).connect(output);
    for (const node of [source, wobble]) {
      node.start(start);
      node.stop(start + lasts);
    }
  }

  /** Something big and light swung through the air. */
  function whoosh(volume: number) {
    noise(350, 1500, 0.22, volume);
  }

  /** A deep, rumbly growl: a low buzz, muffled, with a rattle in its throat. */
  function rumble(at: number, lasts: number, from: number, to: number, rattle: number, volume: number) {
    const start = context.currentTime + at;
    const source = new OscillatorNode(context, { type: 'sawtooth', frequency: from });
    source.frequency.setValueAtTime(from, start);
    source.frequency.exponentialRampToValueAtTime(to, start + lasts);
    const muffle = new BiquadFilterNode(context, { type: 'lowpass', frequency: 420, Q: 3 });
    // The rattle: its volume flutters quickly.
    const flutter = new OscillatorNode(context, { type: 'triangle', frequency: rattle });
    const depth = new GainNode(context, { gain: 0.5 });
    const throat = new GainNode(context, { gain: 0.5 });
    flutter.connect(depth).connect(throat.gain);
    const gain = new GainNode(context, { gain: 0 });
    gain.gain.setValueAtTime(0, start);
    gain.gain.linearRampToValueAtTime(volume, start + Math.min(0.15, lasts * 0.25));
    gain.gain.setValueAtTime(volume, start + lasts * 0.6);
    gain.gain.exponentialRampToValueAtTime(0.0005, start + lasts);
    source.connect(muffle).connect(throat).connect(gain).connect(output);
    for (const node of [source, flutter]) {
      node.start(start);
      node.stop(start + lasts);
    }
  }

  /** Breath through a big throat: soft hiss that swells and fades. */
  function breath(at: number, lasts: number, from: number, to: number, volume: number) {
    const start = context.currentTime + at;
    const source = new AudioBufferSourceNode(context, { buffer: hiss, loop: true });
    const filter = new BiquadFilterNode(context, { type: 'bandpass', frequency: from, Q: 0.9 });
    filter.frequency.setValueAtTime(from, start);
    filter.frequency.exponentialRampToValueAtTime(to, start + lasts);
    const gain = new GainNode(context, { gain: 0 });
    gain.gain.setValueAtTime(0, start);
    gain.gain.linearRampToValueAtTime(volume, start + lasts * 0.4);
    gain.gain.exponentialRampToValueAtTime(0.0005, start + lasts);
    source.connect(filter).connect(gain).connect(output);
    source.start(start, Math.random());
    source.stop(start + lasts);
  }

  /** A deep, throaty pigeon hoot: a soft round note with a quick warble in it. */
  function hoot(at: number, from: number, to: number, lasts: number, volume: number) {
    const start = context.currentTime + at;
    const source = new OscillatorNode(context, { type: 'sine', frequency: from });
    source.frequency.setValueAtTime(from, start);
    source.frequency.exponentialRampToValueAtTime(to, start + lasts);
    const warble = new OscillatorNode(context, { type: 'sine', frequency: 11 });
    const depth = new GainNode(context, { gain: from * 0.05 });
    warble.connect(depth).connect(source.frequency);
    const throat = new BiquadFilterNode(context, { type: 'lowpass', frequency: 900, Q: 2 });
    const gain = new GainNode(context, { gain: 0 });
    gain.gain.setValueAtTime(0, start);
    gain.gain.linearRampToValueAtTime(volume, start + lasts * 0.3);
    gain.gain.exponentialRampToValueAtTime(0.0005, start + lasts);
    source.connect(throat).connect(gain).connect(output);
    for (const node of [source, warble]) {
      node.start(start);
      node.stop(start + lasts);
    }
  }

  /** "Hroo-roo-roooo": a pigeon's coo, pitched down because this one is enormous. */
  function coo(volume: number, pitch: number) {
    hoot(0, 210 * pitch, 260 * pitch, 0.22, volume * 0.8);
    hoot(0.24, 260 * pitch, 200 * pitch, 0.2, volume * 0.7);
    hoot(0.48, 240 * pitch, 160 * pitch, 0.6, volume);
  }

  /** Big wings beating: a few soft whumps of air, quicker for a panicked flutter. */
  function wings(beats: number, gap: number, volume: number) {
    for (let i = 0; i < beats; i++) {
      tone({ from: 90, to: 50, at: i * gap, lasts: gap * 0.9, volume: volume * 0.8 });
      breath(i * gap, gap * 0.9, 700, 250, volume);
    }
  }

  /** A cartoon cluck: a few quick, reedy bok-boks, a little higher or lower each time. */
  function cluck(at: number, volume: number, pitch = 1) {
    for (let i = 0; i < 3; i++) {
      const p = pitch * (1 + (i === 2 ? 0.25 : 0));
      tone({ wave: 'square', from: 620 * p, to: 380 * p, at: at + i * 0.1, lasts: 0.07, volume: volume * 0.6 });
      tone({ wave: 'triangle', from: 900 * p, to: 500 * p, at: at + i * 0.1, lasts: 0.06, volume });
    }
  }

  /** A ship's bell: a bright ding that rings on. */
  function ding(at: number, volume: number) {
    tone({ from: 1046, at, lasts: 1.4, volume });
    tone({ from: 2637, at, lasts: 0.6, volume: volume * 0.35 });
  }

  /**
   * A jaunty sea-shanty sting: a squeezebox tune in 6/8 over an oom-pah bass, with a splash of
   * waves under it. Our own little tune.
   */
  function shanty() {
    const beat = 0.15;
    // [note in hertz, how many beats]
    const tune: [number, number][] = [
      [294, 1], [370, 1], [440, 1], [587, 2], [440, 1], [494, 1], [440, 1], [370, 1], [440, 3],
      [392, 1], [370, 1], [330, 1], [294, 3],
    ];
    let at = 0;
    for (const [note, beats] of tune) {
      const lasts = beat * beats * 0.95;
      tone({ wave: 'square', from: note, at, lasts, volume: 0.07 });
      tone({ wave: 'triangle', from: note * 1.005, at, lasts, volume: 0.12 });
      at += beat * beats;
    }
    for (let i = 0; i * beat * 3 < at; i++) {
      tone({ wave: 'triangle', from: i % 2 === 0 ? 147 : 110, at: i * beat * 3, lasts: beat * 1.6, volume: 0.2 });
    }
    noise(300, 900, at, 0.08);
  }

  /** A few different growls, so it never sounds like one clip on repeat. Each is pitched a little differently every time. */
  const growls: ((volume: number, pitch: number) => void)[] = [
    // A long, low growl.
    (v, p) => {
      rumble(0, 1.2, 68 * p, 50 * p, 21, v);
      breath(0, 1.1, 260, 160, v * 0.35);
    },
    // Rising, then falling away.
    (v, p) => {
      rumble(0, 0.5, 58 * p, 82 * p, 27, v * 0.8);
      rumble(0.42, 0.9, 82 * p, 48 * p, 18, v);
      breath(0.1, 1.1, 320, 150, v * 0.3);
    },
    // A short huff, then a growl.
    (v, p) => {
      breath(0, 0.3, 500, 250, v * 0.5);
      rumble(0.22, 0.8, 92 * p, 60 * p, 32, v);
    },
    // A deep grumble with a growl on top.
    (v, p) => {
      rumble(0, 1.4, 46 * p, 42 * p, 14, v);
      rumble(0.1, 1.1, 95 * p, 78 * p, 16, v * 0.45);
    },
  ];
  /** Right before a swipe: heavy breathing, or a snarl. */
  const snarls: ((volume: number) => void)[] = [
    (v) => {
      breath(0, 0.45, 600, 280, v * 0.7);
      breath(0.45, 0.35, 300, 520, v * 0.5);
    },
    (v) => {
      rumble(0, 0.45, 120, 95, 38, v * 0.9);
      breath(0, 0.4, 900, 400, v * 0.4);
    },
  ];
  let lastGrowl = -1;
  let growlAfter = 0;
  let snarlAfter = 0;
  let lastGrowlKind = -1;
  const jitter = () => 1 + (Math.random() * 2 - 1) * GROWL_JITTER;

  let shrugUntil = 0;
  let lastCoo = -1;
  /** How far into the ride we were last frame, or -1. */
  let rideWas = -1;
  let cooAfter = 1;
  const sounds: Record<Cue, () => void> = {
    /** The disco storm starts: a funky rising sweep and a bright chord, heard by everyone. */
    disco() {
      tone({ wave: 'sawtooth', from: 110, to: 880, lasts: 0.7, volume: 0.12 });
      noise(400, 6000, 0.7, 0.2);
      for (const n of [523, 659, 784, 1047]) tone({ wave: 'square', from: n, at: 0.7, lasts: 0.5, volume: 0.05 });
    },
    /** It's nearly over: three falling beeps, so people get back in. */
    discoSoon() {
      tune([988, 784, 587], 0.16, 0.18, 'square');
    },
    /** It's over: a record scratch, and the zone hurts again. */
    discoOver() {
      tone({ wave: 'sawtooth', from: 900, to: 180, lasts: 0.18, volume: 0.14 });
      tone({ wave: 'sawtooth', from: 220, to: 700, at: 0.18, lasts: 0.14, volume: 0.12 });
      noise(3000, 800, 0.3, 0.25);
    },
    tick: () => tone({ wave: 'triangle', from: 440, lasts: 0.14, volume: 0.3 }),
    /** An award card pops in: a little pop and a ding. */
    award() {
      tone({ wave: 'triangle', from: 220, to: 660, lasts: 0.06, volume: 0.18 });
      ding(0.03, 0.09);
    },
    /** Someone starts a dance: a bouncy little four-note tune with a cymbal tap. */
    dance() {
      tune([523, 659, 784, 1047], 0.09, 0.14, 'square');
      noise(5000, 9000, 0.12, 0.08);
    },
    /** Back as a ghost: a wobbly, rising "woooo". */
    ghost: () => spooky(260, 520, 1.1, 0.16),
    /** A ghost drops a gift: a sparkly little chime. */
    gift: () => tune([1047, 1319, 1568, 2093], 0.06, 0.12, 'triangle'),
    /** A gift pops open: a sparkly "ta-da", a quick pickup note then a bright held chord, and a shimmer. */
    tada() {
      tone({ wave: 'square', from: 784, at: 0, lasts: 0.09, volume: 0.07 });
      for (const note of [1047, 1319, 1568]) tone({ wave: 'triangle', from: note, at: 0.12, lasts: 0.55, volume: 0.09 });
      tune([2093, 2637, 3136, 2637, 3136], 0.04, 0.1, 'sine');
      noise(6000, 12000, 0.35, 0.04);
    },
    /** Your ghost slimes someone: a happy little whoosh that swoops up. */
    slime() {
      noise(600, 2600, 0.28, 0.16);
      tone({ wave: 'sine', from: 420, to: 880, lasts: 0.22, volume: 0.08 });
      tune([784, 1047], 0.07, 0.08, 'triangle');
    },
    /** Someone's slimed, you or someone near: a wet, gooey squelch. */
    slimed() {
      noise(1400, 180, 0.3, 0.45);
      tone({ from: 240, to: 60, lasts: 0.26, volume: 0.3 });
      tone({ wave: 'sine', from: 160, to: 320, lasts: 0.18, volume: 0.12 });
    },
    /** You're knocked down, with teams: a woozy slide down, and little birds tweeting round your head. */
    dizzy() {
      tone({ wave: 'triangle', from: 520, to: 130, lasts: 0.7, volume: 0.3 });
      tone({ from: 90, to: 45, at: 0.55, lasts: 0.25, volume: 0.45 });
      for (const [i, n] of [2093, 2489, 2217, 2637].entries()) tone({ wave: 'sine', from: n, to: n * 1.18, at: 0.8 + i * 0.17, lasts: 0.1, volume: 0.09 });
    },
    /** A teammate's down: two quick honks and a falling "uh-oh". */
    mateDown() {
      tune([392, 392], 0.13, 0.2, 'square');
      tone({ wave: 'triangle', from: 587, at: 0.32, lasts: 0.16, volume: 0.26 });
      tone({ wave: 'triangle', from: 415, to: 370, at: 0.5, lasts: 0.32, volume: 0.26 });
    },
    /** Someone's back on their feet: a springy pop, and a bright little climb. */
    helpedUp() {
      tone({ wave: 'sine', from: 180, to: 720, lasts: 0.16, volume: 0.28 });
      for (const [i, n] of [523, 698, 880, 1175].entries()) tone({ wave: 'triangle', from: n, at: 0.12 + i * 0.08, lasts: 0.22, volume: 0.13 });
    },
    /** Your ghost can slime again: a soft, bright ding. */
    slimeReady: () => tone({ wave: 'sine', from: 1320, lasts: 0.25, volume: 0.12 }),
    go() {
      tone({ wave: 'square', from: 523, lasts: 0.12, volume: 0.12 });
      tone({ wave: 'square', from: 784, at: 0.12, lasts: 0.4, volume: 0.14 });
    },
    drop: () => noise(300, 1500, 1.2, 0.25),
    /** Off the giant pigeon: a slide-whistle "wheee" down, and the whump of the parachute opening. */
    leap() {
      tone({ wave: 'sine', from: 1250, to: 420, lasts: 0.5, volume: 0.16 });
      noise(500, 1600, 0.3, 0.25);
      tone({ from: 110, to: 60, at: 0.32, lasts: 0.22, volume: 0.4 });
      noise(1400, 300, 0.25, 0.2);
    },
    land: () => tone({ from: 150, to: 60, lasts: 0.2, volume: 0.45 }),
    /** A quick soft footfall, played with every stride while you sprint. */
    footstep: () => noise(700, 150, 0.06, 0.1),
    /** Your sprint bar ran out: a short puff of breath. */
    winded: () => noise(2400, 700, 0.35, 0.08),
    /** A slide starts: a scrape along the ground that fades, with a little whoosh on top. */
    slide() {
      noise(500, 160, 0.55, 0.22);
      noise(2600, 900, 0.3, 0.07);
    },
    /** The mallet lands: a hollow thunk, and a squeak like a dog toy being squashed and let go. */
    bonk() {
      tone({ from: 190, to: 70, lasts: 0.14, volume: 0.5 });
      noise(900, 300, 0.05, 0.25);
      tone({ wave: 'triangle', from: 760, to: 1650, at: 0.02, lasts: 0.1, volume: 0.24 });
      tone({ wave: 'triangle', from: 1500, to: 620, at: 0.11, lasts: 0.17, volume: 0.2 });
    },
    whoosh: () => whoosh(0.12),
    /** A loot box bursts open: the lid pops off with a cork's "pock", a rattle of bits, and a happy run up. */
    unbox() {
      tone({ from: 180, to: 720, lasts: 0.09, volume: 0.45 });
      noise(1800, 500, 0.16, 0.35);
      for (const [i, from] of [520, 700, 610].entries()) tone({ wave: 'square', from, to: from * 0.7, at: 0.08 + i * 0.05, lasts: 0.04, volume: 0.07 });
      for (const [i, from] of [587, 740, 880, 1175].entries()) tone({ wave: 'triangle', from, at: 0.1 + i * 0.07, lasts: 0.28, volume: 0.14 });
    },
    /** An ammo box, or a second gun's ammo: a jingly handful of shells. */
    ammo() {
      for (const [i, from] of [1900, 2500, 2150, 2900].entries()) tone({ wave: 'triangle', from, to: from * 0.9, at: i * 0.055, lasts: 0.09, volume: 0.13 });
      noise(3200, 1400, 0.22, 0.1);
      tone({ from: 330, to: 495, at: 0.05, lasts: 0.14, volume: 0.16 });
    },
    /** A gun has nothing left at all: a dry click, and a droopy "aw". */
    dry() {
      noise(3000, 1500, 0.03, 0.35);
      tone({ wave: 'square', from: 900, to: 500, lasts: 0.03, volume: 0.12 });
      tone({ wave: 'triangle', from: 392, to: 370, at: 0.1, lasts: 0.14, volume: 0.17 });
      tone({ wave: 'triangle', from: 330, to: 262, at: 0.25, lasts: 0.26, volume: 0.17 });
    },
    hit: () => tone({ wave: 'square', from: 1400, lasts: 0.05, volume: 0.09 }),
    hurt() {
      tone({ from: 220, to: 90, lasts: 0.16, volume: 0.4 });
      noise(900, 300, 0.1, 0.25);
    },
    ko: () => tune([784, 988, 1319], 0.07, 0.22, 'square'),
    out: () => tune([392, 330, 262, 196], 0.16, 0.28),
    pickup: () => tune([523, 784, 1047], 0.06, 0.24),
    gear() {
      tone({ wave: 'triangle', from: 660, to: 1320, lasts: 0.25, volume: 0.22 });
    },
    boom() {
      noise(900, 60, 0.9, 0.9);
      tone({ from: 120, to: 35, lasts: 0.7, volume: 0.7 });
    },
    farBoom: () => noise(400, 60, 0.7, 0.3),
    farShot: () => noise(1800, 600, 0.06, 0.08),
    zone() {
      tone({ wave: 'sawtooth', from: 180, to: 140, lasts: 0.9, volume: 0.12 });
      tone({ wave: 'sawtooth', from: 270, to: 210, lasts: 0.9, volume: 0.08 });
    },
    win: () => tune([523, 659, 784, 1047, 784, 1047], 0.13, 0.32),
    finish: () => tune([392, 440, 523], 0.17, 0.26),
    ufo() {
      spooky(520, 900, 1.4, 0.16);
      spooky(780, 620, 2.2, 0.1);
      tone({ wave: 'sawtooth', from: 55, to: 70, lasts: 2.4, volume: 0.08 });
    },
    ufoLeave() {
      spooky(600, 1600, 1.6, 0.14);
      noise(300, 3000, 1.4, 0.12);
    },
    laser: () => tone({ wave: 'square', from: 1800, to: 260, lasts: 0.16, volume: 0.07 }),
    /** A deep, rumbling howl from the trees. */
    roar() {
      tone({ wave: 'sawtooth', from: 95, to: 150, lasts: 0.6, volume: 0.22 });
      tone({ wave: 'sawtooth', from: 150, to: 60, at: 0.55, lasts: 1.5, volume: 0.26 });
      tone({ wave: 'square', from: 71, to: 45, at: 0.3, lasts: 1.8, volume: 0.1 });
      noise(500, 120, 2.1, 0.35);
    },
    /** A big swipe landing: a whoosh and a heavy thump. */
    thump() {
      noise(400, 1800, 0.14, 0.25);
      tone({ from: 110, to: 38, lasts: 0.35, volume: 0.85 });
      noise(700, 80, 0.3, 0.5);
    },
    /** A dull, furry thud: your shot did nothing. No more than a few a second, for fast weapons. */
    shrug() {
      if (context.currentTime < shrugUntil) return;
      shrugUntil = context.currentTime + 0.18;
      tone({ wave: 'triangle', from: 170, to: 110, lasts: 0.1, volume: 0.14 });
    },
    /** A bounce pad: a springy, wobbling boing that swoops up. */
    boing() {
      boing(0.3);
    },
    /**
     * The magic mushroom ring pops up: a run of soft pops, low to high, under a twinkly sparkle of
     * bells. Heard by everyone.
     */
    mushrooms() {
      for (let i = 0; i < 6; i++) tone({ wave: 'sine', from: 260 + i * 60, to: 700 + i * 120, at: i * 0.12, lasts: 0.09, volume: 0.22 });
      for (let i = 0; i < 8; i++) {
        const pitch = [1568, 2093, 1760, 2349, 1976, 2637, 2093, 3136][i]!;
        tone({ wave: 'sine', from: pitch, to: pitch, at: 0.35 + i * 0.08, lasts: 0.35, volume: 0.05 });
      }
    },
    /** It shrinks back into the ground: a soft, falling slide down, with one last sparkle. Heard by everyone. */
    mushroomsGone() {
      tone({ wave: 'triangle', from: 700, to: 140, lasts: 0.9, volume: 0.14 });
      tone({ wave: 'sine', from: 2637, to: 2637, at: 0.2, lasts: 0.4, volume: 0.04 });
    },
    /** Eating a mushroom that makes you tiny: a quick, rising "bloop" and a squeaky trill. */
    tiny() {
      tone({ wave: 'sine', from: 300, to: 1400, lasts: 0.18, volume: 0.3 });
      for (let i = 0; i < 4; i++) tone({ wave: 'sine', from: 1800 + i * 200, to: 2000 + i * 200, at: 0.2 + i * 0.05, lasts: 0.05, volume: 0.06 });
    },
    /** Eating one that makes you giant: a deep, slow, wobbly "boing" that swoops down. */
    giant() {
      tone({ wave: 'triangle', from: 320, to: 70, lasts: 0.7, volume: 0.4 });
      tone({ from: 90, to: 50, at: 0.1, lasts: 0.5, volume: 0.35 });
    },
    /** Back to your normal size: a little pop. */
    sizeBack() {
      tone({ wave: 'sine', from: 500, to: 900, lasts: 0.08, volume: 0.25 });
      noise(3000, 1500, 0.05, 0.1);
    },
    /** A mushroom cap: a softer, rounder boing than a bounce pad's. */
    capBoing() {
      boing(0.18);
      tone({ wave: 'sine', from: 200, to: 120, lasts: 0.15, volume: 0.2 });
    },
    /** The giant pigeon swooping in: big wingbeats and a loud coo, heard by everyone. */
    pigeon() {
      wings(4, 0.28, 0.35);
      coo(0.35, 0.85);
    },
    /** Its flap: a huge whump of wings and a rush of wind. */
    flap() {
      tone({ from: 70, to: 35, lasts: 0.5, volume: 0.6 });
      noise(250, 1400, 0.9, 0.5);
      breath(0.1, 0.8, 900, 300, 0.35);
    },
    /** Shot enough, it panics: a startled squawk and a frantic flutter. */
    squawk() {
      tone({ wave: 'sawtooth', from: 500, to: 900, lasts: 0.12, volume: 0.15 });
      tone({ wave: 'sawtooth', from: 850, to: 380, at: 0.12, lasts: 0.3, volume: 0.17 });
      wings(8, 0.11, 0.3);
    },
    /** Bored, it flies off: a few calm wingbeats. */
    flutter() {
      wings(4, 0.32, 0.2);
    },
    /** The pirate ship sails in: a sea-shanty sting, heard by everyone. */
    shanty,
    /** Its cannons, booming across the water. */
    cannon() {
      tone({ from: 75, to: 32, lasts: 0.7, volume: 0.35 });
      noise(700, 90, 0.6, 0.3);
    },
    /** A cannonball coming down near you: a long falling whistle, louder as it drops. */
    whistle() {
      const start = context.currentTime;
      const lasts = CANNON_FLIGHT;
      const source = new OscillatorNode(context, { type: 'sine', frequency: 1500 });
      source.frequency.setValueAtTime(1500, start);
      source.frequency.exponentialRampToValueAtTime(450, start + lasts);
      const gain = new GainNode(context, { gain: 0 });
      gain.gain.setValueAtTime(0.0005, start);
      gain.gain.exponentialRampToValueAtTime(0.12, start + lasts * 0.9);
      gain.gain.linearRampToValueAtTime(0, start + lasts);
      source.connect(gain).connect(output);
      source.start(start);
      source.stop(start + lasts);
    },
    /** It lands near you: a watery, sandy splash on top of the blast. */
    splash() {
      noise(2600, 400, 0.7, 0.4);
      tone({ wave: 'triangle', from: 320, to: 110, lasts: 0.3, volume: 0.2 });
    },
    /** You opened the treasure chest: a bright, sparkly chime. */
    treasure() {
      tune([784, 988, 1175, 1568, 1976], 0.08, 0.2);
      tone({ wave: 'triangle', from: 2093, at: 0.4, lasts: 0.8, volume: 0.1 });
    },
    /** The ship sails away: two rings of its bell. */
    bell() {
      ding(0, 0.14);
      ding(0.4, 0.12);
    },
    /** Low gravity starts: a dreamy, floaty swoop up, with twinkly bells drifting over it. Heard by everyone. */
    floaty() {
      spooky(220, 660, 1.6, 0.14);
      tone({ wave: 'triangle', from: 330, to: 990, lasts: 1.4, volume: 0.08 });
      tune([1319, 1568, 1760, 2093, 2637], 0.16, 0.06, 'sine');
    },
    /** It ends: everything gets heavy again with a deep, solid thunk. Heard by everyone. */
    thunk() {
      tone({ from: 140, to: 38, lasts: 0.45, volume: 0.55 });
      tone({ wave: 'triangle', from: 260, to: 90, lasts: 0.12, volume: 0.25 });
      noise(500, 60, 0.25, 0.35);
    },
    /**
     * Dusk in the Forest: a soft owl's "hoo, hoo-hoooo" over a chorus of crickets chirping in
     * little trills. Cosy rather than scary. Heard by everyone.
     */
    nightfall() {
      hoot(0.1, 400, 360, 0.45, 0.2);
      hoot(0.75, 420, 390, 0.22, 0.16);
      hoot(1.0, 410, 330, 0.8, 0.2);
      for (let i = 0; i < 9; i++) {
        const at = 0.3 + i * 0.42 + (i % 3) * 0.05;
        const pitch = i % 2 ? 4300 : 4700;
        for (let k = 0; k < 4; k++) tone({ wave: 'sine', from: pitch, to: pitch * 0.97, at: at + k * 0.045, lasts: 0.03, volume: 0.025 });
      }
    },
    /**
     * The tsunami appears on the horizon: a cartoon warning siren wailing up and down three times,
     * with a low wash of surf under it. Heard by everyone.
     */
    siren() {
      for (let i = 0; i < 3; i++) {
        tone({ wave: 'triangle', from: 520, to: 880, at: i * 1.1, lasts: 0.55, volume: 0.13 });
        tone({ wave: 'triangle', from: 880, to: 520, at: i * 1.1 + 0.55, lasts: 0.55, volume: 0.13 });
      }
      breath(0, 3.3, 500, 250, 0.12);
    },
    /** The wave crashes onto the beach: a long, deep, roaring whoosh of water. Heard by everyone. */
    surge() {
      breath(0, 2.6, 1400, 180, 0.32);
      breath(0.3, 2.2, 600, 120, 0.22);
      tone({ from: 70, to: 40, lasts: 1.6, volume: 0.3 });
    },
    /** It catches you, or someone near: a big, bubbly sploosh. */
    washed() {
      noise(2200, 300, 0.6, 0.35);
      tune([330, 494, 392, 587], 0.06, 0.08, 'sine');
      tone({ wave: 'triangle', from: 260, to: 90, lasts: 0.4, volume: 0.2 });
    },
    /**
     * The kraken wakes: a deep, slow, bubbly groan from under the sea, with a rumble under it.
     * Heard by everyone.
     */
    kraken() {
      rumble(0, 2.4, 70, 45, 7, 0.3);
      for (let i = 0; i < 8; i++) tone({ wave: 'sine', from: 160 + Math.random() * 200, to: 500 + Math.random() * 300, at: 0.3 + i * 0.22, lasts: 0.09, volume: 0.1 });
      breath(0.2, 2.2, 400, 150, 0.15);
    },
    /** It goes back to sleep: a sleepy, sinking blub-blub-bloop. Heard by everyone. */
    krakenSleep() {
      tune([392, 330, 262], 0.22, 0.2, 'sine');
      for (let i = 0; i < 4; i++) tone({ wave: 'sine', from: 300 - i * 40, to: 600 - i * 60, at: 0.7 + i * 0.16, lasts: 0.08, volume: 0.08 });
    },
    /** A tentacle bursts up out of the water near you: a whooshing gush of water. */
    emerge() {
      breath(0, 0.9, 900, 2400, 0.25);
      noise(1800, 400, 0.5, 0.15);
    },
    /** A tentacle slams onto the sand near you: a big, wet, rubbery splat and a thud. */
    slam() {
      tone({ from: 110, to: 40, lasts: 0.45, volume: 0.45 });
      noise(1500, 200, 0.35, 0.4);
      tone({ wave: 'triangle', from: 420, to: 140, lasts: 0.18, volume: 0.18 });
    },
    /** A tentacle you shot, or one near you, pulls back under the water: a quick slurp and a bloop. */
    retreat() {
      tone({ wave: 'sine', from: 700, to: 180, lasts: 0.35, volume: 0.2 });
      tone({ wave: 'sine', from: 240, to: 520, at: 0.38, lasts: 0.1, volume: 0.15 });
      breath(0, 0.6, 1600, 500, 0.15);
    },
    /** Chicken rain: a racket of clucking from all over and a flurry of flapping wings. Heard by everyone. */
    chickens() {
      for (let i = 0; i < 6; i++) cluck(i * 0.22 + Math.random() * 0.08, 0.1, 0.85 + Math.random() * 0.4);
      wings(6, 0.12, 0.12);
      tone({ wave: 'sawtooth', from: 700, to: 1300, at: 1.4, lasts: 0.25, volume: 0.08 });
    },
    /** A chicken lands near you: a little cluck. */
    cluck() {
      cluck(0, 0.09, 0.9 + Math.random() * 0.3);
    },
    /** One near you gets bumped or startled: an indignant squawk and a flutter. */
    bawk() {
      tone({ wave: 'sawtooth', from: 900, to: 1500, lasts: 0.1, volume: 0.1 });
      tone({ wave: 'sawtooth', from: 1400, to: 700, at: 0.1, lasts: 0.22, volume: 0.1 });
      wings(3, 0.08, 0.1);
    },
    /** An egg pops near you: a sharp crack and a soft, splatty pop. */
    crack() {
      noise(3500, 1200, 0.08, 0.35);
      tone({ from: 260, to: 70, at: 0.03, lasts: 0.3, volume: 0.4 });
      noise(900, 250, 0.3, 0.3);
    },
    /** Chickens near you vanish: a soft feathery poof and a last little bok. */
    feathers() {
      breath(0, 0.4, 2500, 900, 0.15);
      cluck(0.05, 0.05, 1.2);
    },
    /** The garden gnomes come alive: a chorus of squeaky giggles and a bouncy little march. Heard by everyone. */
    gnomes() {
      for (let i = 0; i < 4; i++) {
        const pitch = 1 + i * 0.12;
        for (let n = 0; n < 3; n++) {
          tone({ wave: 'triangle', from: 1100 * pitch, to: 1500 * pitch, at: i * 0.09 + n * 0.11, lasts: 0.08, volume: 0.07 });
        }
      }
      tune([392, 523, 392, 523, 659, 784], 0.12, 0.12, 'square');
    },
    /** A gnome pops: a squeaky rubber-toy boop and a papery burst of confetti. */
    boop() {
      tone({ from: 700, to: 1400, lasts: 0.09, volume: 0.28 });
      tone({ from: 1400, to: 600, at: 0.09, lasts: 0.14, volume: 0.24 });
      noise(5000, 2500, 0.18, 0.18);
    },
    /** The rest give up: a stony clunk and a falling slide, as they freeze into ornaments again. */
    freeze() {
      tone({ wave: 'triangle', from: 880, to: 220, lasts: 0.5, volume: 0.12 });
      tone({ from: 160, to: 90, at: 0.45, lasts: 0.2, volume: 0.35 });
      noise(1500, 400, 0.12, 0.15);
    },
    /** Zoo animals on the loose: an alarm whoop, then an ostrich's deep boom, a gorilla drumming its chest and a jungly hoot. Heard by everyone. */
    zoo() {
      for (let i = 0; i < 2; i++) tone({ wave: 'square', from: 500, to: 1000, at: i * 0.35, lasts: 0.3, volume: 0.07 });
      tone({ from: 90, to: 70, at: 0.75, lasts: 0.5, volume: 0.35 });
      for (let i = 0; i < 6; i++) tone({ from: 150, to: 70, at: 1.2 + i * 0.09, lasts: 0.08, volume: 0.4 });
      tone({ wave: 'triangle', from: 600, to: 900, at: 1.85, lasts: 0.18, volume: 0.12 });
      tone({ wave: 'triangle', from: 900, to: 500, at: 2.03, lasts: 0.25, volume: 0.12 });
    },
    /** The zookeepers round them up: two blasts on a whistle. */
    zooOver() {
      tone({ wave: 'square', from: 2300, to: 2200, lasts: 0.2, volume: 0.06 });
      tone({ wave: 'square', from: 2300, to: 2100, at: 0.28, lasts: 0.45, volume: 0.06 });
    },
    /** A zoo animal bumps into someone: a soft, springy thud. */
    bump() {
      tone({ from: 180, to: 70, lasts: 0.25, volume: 0.5 });
      tone({ wave: 'triangle', from: 300, to: 600, at: 0.05, lasts: 0.15, volume: 0.1 });
      noise(600, 200, 0.15, 0.2);
    },
    /** Your shot spooks a zoo animal: a startled honk and a scamper. No more than a few a second, for fast weapons. */
    spooked() {
      if (context.currentTime < shrugUntil) return;
      shrugUntil = context.currentTime + 0.3;
      tone({ wave: 'sawtooth', from: 420, to: 620, lasts: 0.1, volume: 0.09 });
      tone({ wave: 'sawtooth', from: 600, to: 380, at: 0.1, lasts: 0.15, volume: 0.08 });
      noise(1500, 600, 0.2, 0.1);
    },
    /** Into the driver's seat: a door, and an engine coughing into life. */
    getIn() {
      noise(700, 250, 0.08, 0.35);
      tone({ from: 160, to: 80, lasts: 0.09, volume: 0.35 });
      for (let i = 0; i < 3; i++) tone({ wave: 'sawtooth', from: 55 + i * 12, to: 75 + i * 14, at: 0.12 + i * 0.09, lasts: 0.08, volume: 0.14 });
    },
    getOut() {
      noise(500, 900, 0.07, 0.2);
      tone({ from: 110, to: 170, lasts: 0.07, volume: 0.2 });
      noise(700, 220, 0.09, 0.35);
    },
    /** Someone launched off the front of a vehicle: a big silly boing, with a slide whistle up after them. */
    rammed() {
      tone({ from: 130, to: 60, lasts: 0.1, volume: 0.5 });
      boing(0.42);
      tone({ from: 420, to: 1500, at: 0.08, lasts: 0.42, volume: 0.12 });
    },
    /** A hard crash: a crunch, and a hubcap rolling away. */
    crash() {
      noise(1700, 260, 0.2, 0.6);
      tone({ from: 120, to: 45, lasts: 0.18, volume: 0.5 });
      for (let i = 0; i < 5; i++) tone({ wave: 'triangle', from: 880 - i * 25, to: 840 - i * 25, at: 0.2 + i * 0.075 * (1 - i * 0.08), lasts: 0.05, volume: 0.09 });
    },
    /** Something wooden bursts to bits: a sharp crack, and a clatter of pieces coming down. Pretty quiet, as there's a blast on top. */
    smash() {
      noise(3200, 700, 0.09, 0.4);
      tone({ wave: 'square', from: 300, to: 90, lasts: 0.07, volume: 0.14 });
      for (let i = 0; i < 5; i++) tone({ wave: 'triangle', from: 520 - i * 50, to: 380 - i * 45, at: 0.16 + i * 0.085 * (1 - i * 0.07), lasts: 0.04, volume: 0.11 - i * 0.015 });
    },
    /** A tree comes down: it cracks, creaks over, and lands with a swish of leaves and a thud. */
    timber() {
      noise(2600, 500, 0.08, 0.35);
      tone({ wave: 'sawtooth', from: 170, to: 95, at: 0.1, lasts: 0.45, volume: 0.1 });
      tone({ wave: 'sawtooth', from: 240, to: 120, at: 0.45, lasts: 0.5, volume: 0.09 });
      breath(0.55, 0.6, 700, 2600, 0.3);
      tone({ from: 95, to: 36, at: 1.1, lasts: 0.4, volume: 0.55 });
      breath(1.08, 0.5, 2400, 500, 0.4);
    },
    /** One breaks down: it splutters, sags, and lets go a long puff of smoke. */
    breakdown() {
      for (let i = 0; i < 4; i++) {
        noise(500 - i * 70, 160, 0.08, 0.5);
        tone({ wave: 'sawtooth', from: 120 - i * 18, to: 60 - i * 8, at: i * 0.12, lasts: 0.08, volume: 0.22 });
      }
      tone({ wave: 'triangle', from: 520, to: 90, at: 0.45, lasts: 0.6, volume: 0.24 });
      breath(0.4, 0.9, 1600, 300, 0.5);
    },
    /** Someone near you fires a bubble gun: the same bloop as yours, further off. */
    farBloop: () => bloop(0.4, 0.9),
    /** A bubble closes round you, or someone near: a deep, wobbly bwoooop that rises with them. */
    caught() {
      bloop(0.8, 0.6);
      for (let i = 0; i < 5; i++) {
        tone({ wave: 'sine', from: 260 + i * 60, to: 330 + i * 75, at: 0.16 + i * 0.09, lasts: 0.1, volume: 0.17 - i * 0.02 });
      }
    },
    /** The bubble round someone pops: a big, loud, wet pop, and droplets pattering after it. */
    burst() {
      noise(6000, 1500, 0.05, 0.75);
      tone({ from: 950, to: 130, lasts: 0.1, volume: 0.6 });
      tone({ wave: 'triangle', from: 420, to: 90, at: 0.02, lasts: 0.16, volume: 0.35 });
      for (let i = 0; i < 6; i++) tone({ from: 1500 + Math.random() * 1400, to: 900, at: 0.09 + i * 0.045, lasts: 0.03, volume: 0.06 });
    },
    /** A little bubble pops on a wall near you, having caught nobody. */
    fizzle() {
      noise(5200, 2600, 0.03, 0.2);
      tone({ from: 1250, to: 420, lasts: 0.05, volume: 0.2 });
    },
    /** Picking up a disguise: a swish of cloth and a sneaky little tiptoe of notes. */
    costume() {
      noise(2400, 900, 0.18, 0.16);
      for (const [i, from] of [330, 392, 370, 494].entries()) tone({ wave: 'triangle', from, to: from * 0.97, at: 0.05 + i * 0.1, lasts: 0.07, volume: 0.17 });
    },
    /** Turning into something, you or anyone right by: a soft puff, and a quick slide down as they shrink into it. */
    disguise() {
      noise(1500, 350, 0.22, 0.32);
      tone({ from: 760, to: 210, at: 0.02, lasts: 0.16, volume: 0.2 });
      tone({ wave: 'triangle', from: 165, to: 150, at: 0.18, lasts: 0.09, volume: 0.22 });
    },
    /** And back again: the same puff, with the slide going up and a "ta!" on top. */
    undisguise() {
      noise(500, 2000, 0.2, 0.32);
      tone({ from: 230, to: 820, at: 0.02, lasts: 0.14, volume: 0.2 });
      tone({ wave: 'triangle', from: 880, at: 0.16, lasts: 0.12, volume: 0.14 });
    },
    splat() {
      tone({ from: 300, to: 900, lasts: 0.12, volume: 0.3 });
      tone({ wave: 'triangle', from: 900, to: 220, at: 0.1, lasts: 0.22, volume: 0.22 });
      noise(1200, 300, 0.3, 0.2);
    },
  };

  const shots: Record<WeaponId, () => void> = {
    mallet: () => whoosh(0.3),
    smg() {
      noise(2600, 700, 0.07, 0.35);
      tone({ wave: 'square', from: 180, to: 90, lasts: 0.05, volume: 0.12 });
    },
    shotgun() {
      noise(1800, 150, 0.35, 0.85);
      tone({ from: 140, to: 50, lasts: 0.3, volume: 0.6 });
    },
    sniper() {
      noise(4000, 400, 0.18, 0.7);
      tone({ wave: 'sawtooth', from: 900, to: 120, lasts: 0.35, volume: 0.18 });
    },
    rpg() {
      noise(500, 2500, 0.5, 0.5);
      tone({ from: 90, to: 160, lasts: 0.4, volume: 0.3 });
    },
    /** The bubble gun: a round, rising bloop as the bubble swells and lets go. */
    bubble: () => bloop(1, 1),
    flame() {},
  };

  /** How each engine sounds: its note, how much it chugs, and how loud it is under any noises below. The golf cart is electric: a smooth whine, with hardly any chug in it. */
  const motors: Record<VehicleKind, { wave: OscillatorType; chug: number; loud: number }> = {
    kart: { wave: 'sawtooth', chug: 0.35, loud: 1 }, cart: { wave: 'triangle', chug: 0.08, loud: 1 }, car: { wave: 'sawtooth', chug: 0.35, loud: 1 },
    trike: { wave: 'triangle', chug: 0.35, loud: 0.3 }, tub: { wave: 'triangle', chug: 0.3, loud: 0.8 }, basket: { wave: 'sawtooth', chug: 0.35, loud: 0.35 },
  };
  /** What the ones without an engine do as they roll, each this often in seconds, creeping along and flat out: the tricycle squeaks, the bathtub gurgles and the shopping cart rattles. */
  let squeaked = false;
  const rolls: Partial<Record<VehicleKind, { every: readonly [number, number]; play: (volume: number) => void }>> = {
    trike: {
      every: [0.55, 0.19],
      play(volume) {
        // Eek, and then ook.
        squeaked = !squeaked;
        const from = squeaked ? 1750 : 1250;
        tone({ from, to: from * (squeaked ? 1.35 : 0.8), lasts: 0.09, volume: volume * 1.1 });
        tone({ wave: 'triangle', from: from * 1.5, to: from * 1.9, lasts: 0.06, volume: volume * 0.3 });
      },
    },
    tub: {
      every: [0.5, 0.16],
      play(volume) {
        const from = 150 + Math.random() * 170;
        tone({ from, to: from * 2.3, lasts: 0.08, volume: volume * 1.7 });
        if (Math.random() < 0.3) noise(700, 1500, 0.16, volume * 0.8);
      },
    },
    basket: {
      every: [0.2, 0.055],
      play(volume) {
        const from = 1500 + Math.random() * 1500;
        noise(from * 1.6, from, 0.03, volume * 1.5);
        tone({ wave: 'square', from: from * 0.8, to: from * 0.7, lasts: 0.03, volume: volume * 0.35 });
      },
    },
  };

  /** Each vehicle's horn: the go-kart goes meep-meep, the golf cart boops, the car goes ba-doo, the tricycle rings its bell, the bathtub quacks and the shopping cart beeps like a checkout. */
  const horns: Record<VehicleKind, (level: number) => void> = {
    kart(level) {
      for (const at of [0, 0.13]) tone({ wave: 'square', from: 940, to: 960, at, lasts: 0.09, volume: 0.13 * level });
    },
    cart(level) {
      tone({ wave: 'triangle', from: 520, to: 500, lasts: 0.2, volume: 0.34 * level });
      tone({ wave: 'square', from: 260, to: 250, lasts: 0.2, volume: 0.05 * level });
    },
    car(level) {
      for (const [from, at, lasts] of [[392, 0, 0.1], [311, 0.11, 0.26]] as const) {
        tone({ wave: 'sawtooth', from, at, lasts, volume: 0.13 * level });
        tone({ wave: 'square', from: from * 1.26, at, lasts, volume: 0.08 * level });
      }
    },
    trike(level) {
      for (const at of [0, 0.12, 0.3, 0.42]) {
        tone({ wave: 'triangle', from: 2350, at, lasts: 0.16, volume: 0.2 * level });
        tone({ from: 3520, at, lasts: 0.1, volume: 0.09 * level });
      }
    },
    tub(level) {
      for (const at of [0, 0.19]) {
        tone({ wave: 'sawtooth', from: 620, to: 390, at, lasts: 0.13, volume: 0.17 * level });
        tone({ wave: 'square', from: 930, to: 560, at, lasts: 0.1, volume: 0.06 * level });
      }
    },
    basket(level) {
      for (const at of [0, 0.16, 0.32]) tone({ wave: 'square', from: at < 0.3 ? 1320 : 1760, at, lasts: at < 0.3 ? 0.08 : 0.2, volume: 0.1 * level });
    },
  };

  /** A hard little knock of metal or plastic. */
  function clack(from: number, level: number, volume: number) {
    noise(from * 2.2, from, 0.035, volume * level);
    tone({ wave: 'square', from, to: from * 0.55, lasts: 0.04, volume: volume * 0.35 * level });
  }
  /** Every step of every gun's reload. Each gun's own mix of these is in RELOAD_SOUNDS. */
  const steps: Record<ReloadSound, (level: number) => void> = {
    out(level) {
      clack(1300, level, 0.3);
      noise(900, 300, 0.16, 0.12 * level);
    },
    in(level) {
      clack(700, level, 0.5);
      tone({ from: 210, to: 110, lasts: 0.08, volume: 0.3 * level });
    },
    rack(level) {
      clack(1700, level, 0.35);
      noise(2600, 1200, 0.09, 0.14 * level);
    },
    /** A fat shell popped in: thock, with a hollow little pop. */
    shell(level) {
      clack(520, level, 0.32);
      tone({ from: 300 + Math.random() * 60, to: 620, lasts: 0.07, volume: 0.26 * level });
    },
    /** Half a pump, back or forward: it's heard twice. */
    pump(level) {
      noise(1500, 500, 0.1, 0.42 * level);
      tone({ wave: 'square', from: 230, to: 110, lasts: 0.06, volume: 0.17 * level });
    },
    open(level) {
      clack(1000, level, 0.32);
      noise(1200, 2400, 0.13, 0.16 * level);
    },
    round(level) {
      const from = 1700 + Math.random() * 300;
      tone({ wave: 'triangle', from, to: from * 1.15, lasts: 0.08, volume: 0.16 * level });
      clack(900, level, 0.14);
    },
    close(level) {
      noise(2400, 1000, 0.1, 0.16 * level);
      clack(620, level, 0.5);
    },
    /** The next rocket hauled up: a soft grunt of a low note. */
    heave(level) {
      tone({ wave: 'triangle', from: 120, to: 190, lasts: 0.24, volume: 0.24 * level });
      noise(500, 900, 0.25, 0.08 * level);
    },
    scrape(level) {
      noise(600, 1700, 0.42, 0.16 * level);
      tone({ from: 150, to: 330, lasts: 0.42, volume: 0.1 * level });
    },
    /** The empty soap bottle pops off like a cork. */
    cork(level) {
      tone({ from: 260, to: 780, lasts: 0.07, volume: 0.4 * level });
      noise(2200, 900, 0.04, 0.2 * level);
    },
    plug(level) {
      clack(480, level, 0.35);
      tone({ from: 240, to: 130, lasts: 0.09, volume: 0.28 * level });
    },
    /** Soap glugging down out of the full one. */
    glug(level) {
      const from = 170 + Math.random() * 50;
      tone({ from, to: from * 2.1, lasts: 0.09, volume: 0.36 * level });
      tone({ from: from * 1.6, to: from * 0.9, at: 0.09, lasts: 0.05, volume: 0.16 * level });
    },
    /** A good slap on its nose, and the tube rings like a pan. */
    thump(level) {
      tone({ from: 150, to: 60, lasts: 0.16, volume: 0.5 * level });
      noise(800, 250, 0.06, 0.3 * level);
      tone({ wave: 'triangle', from: 640, to: 610, at: 0.02, lasts: 0.35, volume: 0.13 * level });
    },
  };

  return {
    reload(step, level) {
      if (isReady() && level > 0) steps[step](level);
    },
    play(cue) {
      if (isReady()) sounds[cue]();
    },
    fire(weapon) {
      if (isReady()) shots[weapon]();
    },
    flame(level) {
      const now = context.currentTime;
      roarVolume.gain.setTargetAtTime(level * 0.4, now, 0.06);
      roarFilter.frequency.setTargetAtTime(500 + level * 900, now, 0.1);
    },
    growl(distance) {
      const now = context.currentTime;
      const plan = distance === null ? null : growlAt(distance);
      if (!plan || !isReady()) {
        // Out of earshot, gone, or you're out: silent. Coming back in earshot starts partway through a gap.
        lastGrowl = -1;
        return;
      }
      if (lastGrowl < 0) {
        lastGrowl = now - plan.gap * Math.random();
        growlAfter = jitter();
      }
      // The gap shrinks as it closes in, so a growl can come sooner than planned.
      if (now - lastGrowl >= plan.gap * growlAfter) {
        // Never the same one twice in a row.
        let kind = Math.floor(Math.random() * (growls.length - (lastGrowlKind < 0 ? 0 : 1)));
        if (lastGrowlKind >= 0 && kind >= lastGrowlKind) kind++;
        lastGrowlKind = kind;
        growls[kind]!(plan.volume, 0.9 + Math.random() * 0.2);
        lastGrowl = now;
        growlAfter = jitter();
        snarlAfter = Math.max(snarlAfter, now + 0.9);
      } else if (distance! < SNARL_REACH && now >= snarlAfter) {
        snarls[Math.floor(Math.random() * snarls.length)]!(plan.volume);
        snarlAfter = now + SNARL_GAP * jitter();
      }
    },
    coo(distance) {
      const now = context.currentTime;
      const volume = distance === null ? null : cooAt(distance);
      if (volume === null || !isReady()) {
        lastCoo = -1;
        return;
      }
      if (lastCoo < 0) lastCoo = now - COO_GAP * Math.random();
      if (now - lastCoo < COO_GAP * cooAfter) return;
      coo(volume, 0.85 + Math.random() * 0.15);
      lastCoo = now;
      cooAfter = 1 + (Math.random() * 2 - 1) * COO_JITTER;
    },
    ride(distance, since) {
      const near = distance === null || !isReady() ? 0 : Math.max(0, 1 - distance / RIDE_EARSHOT);
      if (near > 0 && rideWas >= 0) {
        if (whumpsBy(since) > whumpsBy(rideWas)) wings(1, 0.5, 0.4 * near);
        if (RIDE_COOS.some((at) => rideWas < at && since >= at)) coo(0.4 * near, 0.95 + Math.random() * 0.1);
      }
      rideWas = distance === null ? -1 : since;
    },
    wind(level) {
      const now = context.currentTime;
      windVolume.gain.setTargetAtTime(isReady() ? level * (0.2 + 0.05 * Math.sin(now * 1.7)) : 0, now, 0.25);
      windFilter.frequency.setTargetAtTime(380 + level * 260 + 90 * Math.sin(now * 0.9), now, 0.3);
    },
    hum(distance, opening) {
      const now = context.currentTime;
      const volume = distance === null || !isReady() ? 0 : humAt(distance) * (1 + opening);
      humVolume.gain.setTargetAtTime(volume, now, 0.12);
      humNotes.forEach((n, i) => n.frequency.setTargetAtTime(HUM[i]! * (1 + opening), now, 0.05));
      swell.frequency.setTargetAtTime(0.9 + opening * 9, now, 0.05);
    },
    music(level) {
      const now = context.currentTime;
      musicVolume.gain.setTargetAtTime(isReady() ? level * 0.22 : 0, now, 0.25);
      if (level <= 0 || !isReady()) {
        musicStep = -1;
        return;
      }
      if (musicStep < 0) {
        musicStep = 0;
        musicAt = now + 0.05;
      }
      // Each eighth note is set up a little ahead, on the audio clock, so a slow frame never drags the beat.
      for (let ahead = 0; musicAt < now + 0.2 && ahead < 8; ahead++) {
        if (musicAt < now) musicAt = now + 0.01;
        groove(musicStep++, musicAt);
        musicAt += 30 / DISCO_BPM;
      }
    },
    engine(engine) {
      const now = context.currentTime;
      const on = engine && isReady() ? engine : null;
      motorVolume.gain.setTargetAtTime(on ? on.volume * motors[on.kind].loud : 0, now, 0.08);
      squealVolume.gain.setTargetAtTime(on ? on.skid * on.volume * 5 : 0, now, 0.05);
      if (!on) return;
      if (on.kind !== motorKind) {
        motorKind = on.kind;
        motor.type = motors[on.kind].wave;
        chugDepth.gain.setTargetAtTime(motors[on.kind].chug, now, 0.05);
      }
      const roll = rolls[on.kind];
      const [idle, flat] = ENGINE_PITCH[on.kind];
      const pace = (on.pitch - idle) / (flat - idle);
      if (roll && now >= rollAt && pace > 0.05 && on.volume > 0.002) {
        const [slow, fast] = roll.every;
        rollAt = now + (slow + (fast - slow) * pace) * (0.85 + Math.random() * 0.3);
        roll.play(on.volume);
      }
      motor.frequency.setTargetAtTime(on.pitch, now, 0.07);
      motorSub.frequency.setTargetAtTime(on.pitch / 2, now, 0.07);
      chug.frequency.setTargetAtTime(on.pitch / 7, now, 0.07);
      motorTone.frequency.setTargetAtTime(250 + on.pitch * 5, now, 0.1);
      squealTone.frequency.setTargetAtTime(1350 + 250 * Math.sin(now * 23), now, 0.03);
    },
    honk(kind, level) {
      if (isReady() && level > 0.01) horns[kind](level);
    },
    click: () => {
      if (isReady()) tone({ wave: 'triangle', from: 880, lasts: 0.06, volume: 0.15 });
    },
    destroy() {
      roar.stop();
      windNoise.stop();
      windVolume.disconnect();
      roarVolume.disconnect();
      for (const n of [swell, ...humNotes]) n.stop();
      humVolume.disconnect();
      for (const n of [motor, motorSub, chug, squealNoise]) n.stop();
      motorVolume.disconnect();
      squealVolume.disconnect();
      musicVolume.disconnect();
    },
  };
}
