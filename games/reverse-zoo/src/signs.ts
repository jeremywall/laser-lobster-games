import { distance, isAt } from './room.ts';
import type { PlaceId, Spot } from './room.ts';
import { NEAR_REACH } from './tuning.ts';

/**
 * What the signs say, and whether someone's doing it. The server and the browser share it.
 *
 * To add a sign, add a line to `signs`: the rules, the picture, the hints and the tests all come from it.
 * Keep signs about silly modern life, and never about real cultures or people.
 */

export const POSES = ['sit', 'jump', 'dance', 'wave', 'lie'] as const;
export type Pose = (typeof POSES)[number];

export const PROP_KINDS = ['lamp', 'phone', 'shoe', 'pillow', 'toaster', 'umbrella', 'banana', 'duck'] as const;
export type PropKind = (typeof PROP_KINDS)[number];

export const isPose = (value: unknown): value is Pose => (POSES as readonly unknown[]).includes(value);

/** Everything a sign asks for has to be right at once. */
export interface Sign {
  id: string;
  /** One short sentence. */
  text: string;
  /** 1: one pose or one prop. 2: a pose with a prop. 3: somewhere in the room too. */
  level: 1 | 2 | 3;
  pose?: Pose;
  /** Hold one of these. */
  hold?: PropKind;
  /** Be close to one of these, on the floor or in anyone's hands. */
  near?: PropKind;
  /** Be here. */
  place?: PlaceId;
}

export const signs: readonly Sign[] = [
  { id: 'wave', level: 1, text: 'Humans wave all day long.', pose: 'wave' },
  { id: 'jump', level: 1, text: 'Humans jump to stay warm.', pose: 'jump' },
  { id: 'dance', level: 1, text: 'Humans only dance when nobody is looking.', pose: 'dance' },
  { id: 'nap', level: 1, text: 'Humans nap every ten minutes.', pose: 'lie' },
  { id: 'one-shoe', level: 1, text: 'Humans carry one shoe at all times.', hold: 'shoe' },
  { id: 'banana', level: 1, text: 'Humans never let go of a banana.', hold: 'banana' },

  { id: 'lamp-dance', level: 2, text: 'Humans dance with their lamps.', pose: 'dance', hold: 'lamp' },
  { id: 'toast', level: 2, text: 'Humans wave at their toast.', pose: 'wave', near: 'toaster' },
  { id: 'phone', level: 2, text: 'Humans sit on the phone until it rings.', pose: 'sit', near: 'phone' },
  { id: 'umbrella-jump', level: 2, text: 'Humans jump to make an umbrella work.', pose: 'jump', hold: 'umbrella' },
  { id: 'duck-nap', level: 2, text: 'Humans sleep beside a rubber duck.', pose: 'lie', near: 'duck' },
  { id: 'banana-dance', level: 2, text: 'Humans dance around a banana.', pose: 'dance', near: 'banana' },
  { id: 'shoe-wave', level: 2, text: 'Humans say hello with a shoe.', pose: 'wave', hold: 'shoe' },
  { id: 'pillow-sit', level: 2, text: 'Humans sit down to charge a pillow.', pose: 'sit', hold: 'pillow' },

  { id: 'mailbox-sleep', level: 3, text: 'Humans sleep on the mailbox.', pose: 'lie', place: 'mailbox' },
  { id: 'tv-dance', level: 3, text: 'Humans dance until the TV is happy.', pose: 'dance', place: 'tv' },
  { id: 'couch-jump', level: 3, text: 'Humans jump on the couch to wake it up.', pose: 'jump', place: 'couch' },
  { id: 'rug-umbrella', level: 3, text: 'Humans use umbrellas to keep the rug dry.', hold: 'umbrella', place: 'rug' },
  { id: 'tv-banana', level: 3, text: 'Humans feed bananas to the TV.', hold: 'banana', place: 'tv' },
  { id: 'rug-lamp', level: 3, text: 'Humans sit on the rug and listen to a lamp.', pose: 'sit', hold: 'lamp', place: 'rug' },
  { id: 'mailbox-duck', level: 3, text: 'Humans wave a rubber duck at the mailbox.', pose: 'wave', hold: 'duck', place: 'mailbox' },
  { id: 'couch-toaster', level: 3, text: 'Humans take a toaster to bed on the couch.', pose: 'lie', hold: 'toaster', place: 'couch' },
];

export const signById = (id: string | undefined): Sign | undefined => signs.find((s) => s.id === id);

/** The props a sign needs. */
export const propsFor = (sign: Sign): PropKind[] =>
  PROP_KINDS.filter((kind) => kind === sign.hold || kind === sign.near);

export interface Actor extends Spot { id: string; pose: Pose | null }
export interface PropSpot extends Spot { kind: PropKind; by: string | null }

export type Part =
  | { need: 'pose'; what: Pose; ok: boolean }
  | { need: 'hold'; what: PropKind; ok: boolean }
  | { need: 'near'; what: PropKind; ok: boolean }
  | { need: 'place'; what: PlaceId; ok: boolean };

/** Each thing the sign asks for, in the order it's easiest to do them, and whether they're doing it. */
export function partsOf(sign: Sign, who: Actor, props: readonly PropSpot[]): Part[] {
  const parts: Part[] = [];
  const { pose, hold, near, place } = sign;
  if (hold) parts.push({ need: 'hold', what: hold, ok: props.some((p) => p.kind === hold && p.by === who.id) });
  if (near) parts.push({ need: 'near', what: near, ok: props.some((p) => p.kind === near && (p.by === who.id || distance(p, who) <= NEAR_REACH)) });
  if (place) parts.push({ need: 'place', what: place, ok: isAt(who, place) });
  if (pose) parts.push({ need: 'pose', what: pose, ok: who.pose === pose });
  return parts;
}

export const isRight = (sign: Sign, who: Actor, props: readonly PropSpot[]) => partsOf(sign, who, props).every((p) => p.ok);
