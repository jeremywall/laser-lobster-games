import type { GameAudio } from '@lobster/game-sdk';

/** What was played: when each wave or recording starts and stops. */
export interface Played { kind: string; at: number; end: number; over: () => void }

/** A browser's sound, as far as the game needs it: it only writes down what's started, and which volumes were changed. */
export function fakeAudio() {
  const rate = 8000;
  const played: Played[] = [];
  /** Every change to a volume or a pitch: the call, the value and when. */
  const changes: { call: string; value: number; at: number }[] = [];
  const context = {
    currentTime: 100, state: 'running', sampleRate: rate,
    createBuffer: (_: number, length: number) => ({ duration: length / rate, copyToChannel() {} }),
  };
  const param = () => new Proxy({}, { get: (_, call) => (value: number, at: number) => { changes.push({ call: String(call), value, at }); } });
  let links = 0;
  class Node {
    onended: (() => void) | null = null;
    private from = 0;
    private record: Played | null = null;
    private kind: string;
    constructor(_: unknown, options: { type?: string; buffer?: { duration: number } } = {}) {
      for (const k of ['gain', 'frequency', 'detune', 'pan']) (this as Record<string, unknown>)[k] = param();
      this.kind = options.buffer ? 'recording' : options.type ?? 'sine';
    }
    connect(to: unknown) { links++; return to; }
    disconnect() { links--; }
    start(at = 0) {
      this.from = at;
      if (at === 0) return;
      this.record = { kind: this.kind, at, end: Infinity, over: () => this.onended?.() };
      played.push(this.record);
    }
    stop(end = 0) { if (this.record) this.record.end = Math.max(this.from, end); }
  }
  for (const name of ['GainNode', 'BiquadFilterNode', 'StereoPannerNode', 'OscillatorNode', 'AudioBufferSourceNode']) (globalThis as Record<string, unknown>)[name] = Node;
  return { context, played, changes, audio: { context, output: new Node({}) } as unknown as GameAudio, links: () => links };
}
