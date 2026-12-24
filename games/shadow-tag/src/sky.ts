import { clamp } from './places.ts';

/** The colors of the day: rosy at sunrise, white at noon, golden in the afternoon, and orange and purple at sunset. */

type Rgb = [number, number, number];
export interface Sky {
  /** The sunlight, and how strong it is. */
  sun: Rgb;
  sunPower: number;
  /** The light from the rest of the sky. */
  sky: Rgb;
  skyPower: number;
  /** The little sky at the top of the screen, always dark enough to read white words on. */
  dial: Rgb;
}

const rgb = (hex: number): Rgb => [(hex >> 16) & 255, (hex >> 8) & 255, hex & 255];
const at = (day: number, sun: number, sunPower: number, sky: number, skyPower: number, dial: number) =>
  ({ day, sky: { sun: rgb(sun), sunPower, sky: rgb(sky), skyPower, dial: rgb(dial) } satisfies Sky });

/** The colors at some moments of the day. In between, they blend. */
const DAY = [
  at(0, 0xff9a78, 1.6, 0xffcfcf, 1.55, 0x8f4a6e),
  at(0.14, 0xffcb8c, 1.85, 0xfff0dc, 1.65, 0x4a78a8),
  at(0.5, 0xfff8ea, 2, 0xffffff, 1.75, 0x2478c2),
  at(0.8, 0xffc67d, 1.9, 0xffeed8, 1.65, 0x3f72a6),
  at(0.92, 0xff9a55, 1.75, 0xffd0b8, 1.55, 0xa0553f),
  at(1, 0xff7550, 1.6, 0xccaaf0, 1.5, 0x643a7c),
];

const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const blend = (a: Rgb, b: Rgb, t: number): Rgb => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];

export function skyAt(day: number): Sky {
  const now = clamp(day, 0, 1);
  const i = Math.max(1, DAY.findIndex((d) => d.day >= now));
  const [a, b] = [DAY[i - 1]!, DAY[i]!];
  const t = (now - a.day) / (b.day - a.day);
  return {
    sun: blend(a.sky.sun, b.sky.sun, t),
    sunPower: mix(a.sky.sunPower, b.sky.sunPower, t),
    sky: blend(a.sky.sky, b.sky.sky, t),
    skyPower: mix(a.sky.skyPower, b.sky.skyPower, t),
    dial: blend(a.sky.dial, b.sky.dial, t),
  };
}

/** How far lamps and windows are lit: 0 in the day, and 1 at sunset. */
export const lampsAt = (day: number) => clamp((day - 0.8) / 0.15, 0, 1);

export const css = ([r, g, b]: Rgb) => `rgb(${Math.round(r)} ${Math.round(g)} ${Math.round(b)})`;
