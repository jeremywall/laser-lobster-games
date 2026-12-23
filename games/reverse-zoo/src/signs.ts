import { distance, isAt } from './room.ts';
import type { PlaceId, Room, RoomId, Spot } from './room.ts';
import { NEAR_REACH } from './tuning.ts';

/**
 * What the signs say, and whether someone's doing it. The server and the browser share it.
 *
 * To add a sign, add a line to `signs`: the rules, the picture, the hints and the tests all come from it.
 * Keep signs about silly modern life, and never about real cultures or people.
 */

export const POSES = ['sit', 'jump', 'dance', 'wave', 'lie'] as const;
export type Pose = (typeof POSES)[number];

/** The living room's, then the office's. */
export const PROP_KINDS = [
  'lamp', 'phone', 'shoe', 'pillow', 'toaster', 'umbrella', 'banana', 'duck',
  'briefcase', 'stapler', 'mug', 'keyboard', 'tie', 'donut', 'clipboard', 'plunger',
] as const;
export type PropKind = (typeof PROP_KINDS)[number];

export const isPose = (value: unknown): value is Pose => (POSES as readonly unknown[]).includes(value);

/** Everything a sign asks for has to be right at once. */
export interface Sign {
  id: string;
  /** One short sentence. */
  text: string;
  /** 1: one pose or one prop. 2: a pose with a prop. 3: a place, two props or a partner. */
  level: 1 | 2 | 3;
  pose?: Pose;
  /** Hold one of these. */
  hold?: PropKind;
  /** Be close to one of these, on the floor or in anyone's hands. */
  near?: PropKind;
  /** Be here. */
  place?: PlaceId;
  /**
   * Do it beside someone else who's doing it, and who isn't already with somebody. Anyone left out can do it beside the
   * room's `standIn` instead, for the steady peanuts but not the burst.
   */
  partner?: true;
  /** Only for this room, though it would work in either. Signs with a prop or a place already only fit one. */
  room?: RoomId;
}

export const signs: readonly Sign[] = [
  { id: 'wave', level: 1, text: 'Humans wave all day long.', pose: 'wave' },
  { id: 'jump', level: 1, text: 'Humans jump to stay warm.', pose: 'jump' },
  { id: 'dance', level: 1, text: 'Humans only dance when nobody is looking.', pose: 'dance' },
  { id: 'nap', level: 1, text: 'Humans nap every ten minutes.', pose: 'lie' },
  { id: 'one-shoe', level: 1, text: 'Humans carry one shoe at all times.', hold: 'shoe' },
  { id: 'banana', level: 1, text: 'Humans never let go of a banana.', hold: 'banana' },
  { id: 'mug', level: 1, text: 'Humans carry a mug but never finish it.', hold: 'mug' },
  { id: 'tie', level: 1, text: 'Humans hold a tie so it can’t escape.', hold: 'tie' },
  { id: 'briefcase', level: 1, text: 'Humans keep their lunch in a briefcase.', hold: 'briefcase' },

  { id: 'lamp-dance', level: 2, text: 'Humans dance with their lamps.', pose: 'dance', hold: 'lamp' },
  { id: 'toast', level: 2, text: 'Humans wave at their toast.', pose: 'wave', near: 'toaster' },
  { id: 'phone', level: 2, text: 'Humans sit on the phone until it rings.', pose: 'sit', near: 'phone' },
  { id: 'umbrella-jump', level: 2, text: 'Humans jump to make an umbrella work.', pose: 'jump', hold: 'umbrella' },
  { id: 'duck-nap', level: 2, text: 'Humans sleep beside a rubber duck.', pose: 'lie', near: 'duck' },
  { id: 'banana-dance', level: 2, text: 'Humans dance around a banana.', pose: 'dance', near: 'banana' },
  { id: 'shoe-wave', level: 2, text: 'Humans say hello with a shoe.', pose: 'wave', hold: 'shoe' },
  { id: 'pillow-sit', level: 2, text: 'Humans sit down to charge a pillow.', pose: 'sit', hold: 'pillow' },
  { id: 'toaster-jump', level: 2, text: 'Humans jump when the toaster does.', pose: 'jump', near: 'toaster' },
  { id: 'phone-dance', level: 2, text: 'Humans dance until the phone hangs up.', pose: 'dance', hold: 'phone' },

  { id: 'stapler-dance', level: 2, text: 'Humans dance to cheer up a stapler.', pose: 'dance', hold: 'stapler' },
  { id: 'mug-wave', level: 2, text: 'Humans wave until the mug is full.', pose: 'wave', near: 'mug' },
  { id: 'briefcase-sit', level: 2, text: 'Humans sit by a briefcase until it hatches.', pose: 'sit', near: 'briefcase' },
  { id: 'keyboard-nap', level: 2, text: 'Humans cuddle a keyboard to fall asleep.', pose: 'lie', hold: 'keyboard' },
  { id: 'donut-jump', level: 2, text: 'Humans jump beside a donut for good luck.', pose: 'jump', near: 'donut' },
  { id: 'plunger-wave', level: 2, text: 'Humans wave a plunger to call the boss.', pose: 'wave', hold: 'plunger' },
  { id: 'tie-dance', level: 2, text: 'Humans teach their ties to dance.', pose: 'dance', hold: 'tie' },
  { id: 'clipboard-jump', level: 2, text: 'Humans jump to make a clipboard work.', pose: 'jump', hold: 'clipboard' },
  { id: 'donut-lie', level: 2, text: 'Humans lie down so a donut feels tall.', pose: 'lie', near: 'donut' },
  { id: 'mug-sit', level: 2, text: 'Humans sit and listen to their mugs.', pose: 'sit', hold: 'mug' },

  { id: 'mailbox-sleep', level: 3, text: 'Humans sleep on the mailbox.', pose: 'lie', place: 'mailbox' },
  { id: 'tv-dance', level: 3, text: 'Humans dance until the TV is happy.', pose: 'dance', place: 'tv' },
  { id: 'couch-jump', level: 3, text: 'Humans jump on the couch to wake it up.', pose: 'jump', place: 'couch' },
  { id: 'rug-umbrella', level: 3, text: 'Humans use umbrellas to keep the rug dry.', hold: 'umbrella', place: 'rug' },
  { id: 'tv-banana', level: 3, text: 'Humans feed bananas to the TV.', hold: 'banana', place: 'tv' },
  { id: 'rug-lamp', level: 3, text: 'Humans sit on the rug and listen to a lamp.', pose: 'sit', hold: 'lamp', place: 'rug' },
  { id: 'mailbox-duck', level: 3, text: 'Humans wave a rubber duck at the mailbox.', pose: 'wave', hold: 'duck', place: 'mailbox' },
  { id: 'couch-toaster', level: 3, text: 'Humans take a toaster to bed on the couch.', pose: 'lie', hold: 'toaster', place: 'couch' },
  { id: 'mailbox-jump', level: 3, text: 'Humans jump to mail themselves.', pose: 'jump', place: 'mailbox' },
  { id: 'tv-lie', level: 3, text: 'Humans lie down so the TV can watch them.', pose: 'lie', place: 'tv' },

  { id: 'copier-sit', level: 3, text: 'Humans sit by the photocopier to have twins.', pose: 'sit', place: 'copier' },
  { id: 'copier-lie', level: 3, text: 'Humans lie by the photocopier to get a tan.', pose: 'lie', place: 'copier' },
  { id: 'copier-donut', level: 3, text: 'Humans feed donuts to the photocopier.', hold: 'donut', place: 'copier' },
  { id: 'cooler-dance', level: 3, text: 'Humans dance to make the water cooler burp.', pose: 'dance', place: 'cooler' },
  { id: 'cooler-mug', level: 3, text: 'Humans show their mugs to the water cooler.', hold: 'mug', place: 'cooler' },
  { id: 'swivel-jump', level: 3, text: 'Humans jump to make the swivel chair spin.', pose: 'jump', place: 'swivel' },
  { id: 'swivel-briefcase', level: 3, text: 'Humans wave a briefcase at the swivel chair.', pose: 'wave', hold: 'briefcase', place: 'swivel' },
  { id: 'plant-wave', level: 3, text: 'Humans wave at the plant so it grows.', pose: 'wave', place: 'plant' },
  { id: 'plant-tie', level: 3, text: 'Humans offer the plant a tie.', hold: 'tie', place: 'plant' },
  { id: 'plant-keyboard', level: 3, text: 'Humans sit and type letters to the plant.', pose: 'sit', hold: 'keyboard', place: 'plant' },

  { id: 'duck-toaster', level: 3, text: 'Humans introduce every duck to the toaster.', hold: 'duck', near: 'toaster' },
  { id: 'umbrella-lamp', level: 3, text: 'Humans hold an umbrella over a hot lamp.', hold: 'umbrella', near: 'lamp' },
  { id: 'banana-phone', level: 3, text: 'Humans hold a banana up to the phone.', hold: 'banana', near: 'phone' },
  { id: 'pillow-shoe', level: 3, text: 'Humans lie down to share a pillow with a shoe.', pose: 'lie', hold: 'pillow', near: 'shoe' },
  { id: 'lamp-banana', level: 3, text: 'Humans dance a lamp around a banana.', pose: 'dance', hold: 'lamp', near: 'banana' },
  { id: 'stapler-donut', level: 3, text: 'Humans staple donuts so they stay shut.', hold: 'stapler', near: 'donut' },
  { id: 'plunger-keyboard', level: 3, text: 'Humans unclog a keyboard with a plunger.', hold: 'plunger', near: 'keyboard' },
  { id: 'tie-briefcase', level: 3, text: 'Humans put a tie on their briefcase.', hold: 'tie', near: 'briefcase' },
  { id: 'clipboard-mug', level: 3, text: 'Humans sit and write down what the mug says.', pose: 'sit', hold: 'clipboard', near: 'mug' },
  { id: 'keyboard-stapler', level: 3, text: 'Humans jump a keyboard over a stapler.', pose: 'jump', hold: 'keyboard', near: 'stapler' },

  { id: 'feet', level: 3, text: 'Humans shake hands with their feet.', pose: 'sit', partner: true },
  { id: 'wave-back', level: 3, text: 'Humans wave until another one waves back.', pose: 'wave', partner: true },
  { id: 'socks', level: 3, text: 'Humans sleep in pairs, like socks.', pose: 'lie', partner: true },
  { id: 'pair-jump', level: 3, text: 'Humans jump in twos to say good morning.', pose: 'jump', partner: true },
  { id: 'egg-pair', level: 3, text: 'Humans dance in pairs to boil an egg.', pose: 'dance', partner: true, room: 'living' },
  { id: 'meeting', level: 3, text: 'Humans dance in twos and call it a meeting.', pose: 'dance', partner: true, room: 'office' },
];

export const signById = (id: string | undefined): Sign | undefined => signs.find((s) => s.id === id);

/** Whether a room has everything a sign needs. */
export const fits = (sign: Sign, room: Room) => (sign.room ?? room.id) === room.id
  && propsFor(sign).every((kind) => room.props.includes(kind)) && (!sign.place || room.places.includes(sign.place));

/** What makes a sign of level 3 strange. A day has some of each if it can. */
export const twistOf = (sign: Sign) => (sign.partner ? 'partner' : sign.place ? 'place' : sign.hold && sign.near ? 'props' : 'none');

/** The props a sign needs. */
export const propsFor = (sign: Sign): PropKind[] =>
  PROP_KINDS.filter((kind) => kind === sign.hold || kind === sign.near);

/** `partner` is who the server has paired them with, on a sign for two. */
export interface Actor extends Spot { id: string; pose: Pose | null; partner: string | null }
export interface PropSpot extends Spot { kind: PropKind; by: string | null }

export type Part =
  | { need: 'pose'; what: Pose; ok: boolean }
  | { need: 'hold'; what: PropKind; ok: boolean }
  | { need: 'near'; what: PropKind; ok: boolean }
  | { need: 'place'; what: PlaceId; ok: boolean }
  | { need: 'partner'; ok: boolean };

/** Each thing the sign asks for, in the order it's easiest to do them, and whether they're doing it. */
export function partsOf(sign: Sign, who: Actor, props: readonly PropSpot[], room: Room): Part[] {
  const parts: Part[] = [];
  const { pose, hold, near, place, partner } = sign;
  if (hold) parts.push({ need: 'hold', what: hold, ok: props.some((p) => p.kind === hold && p.by === who.id) });
  if (near) parts.push({ need: 'near', what: near, ok: props.some((p) => p.kind === near && (p.by === who.id || distance(p, who) <= NEAR_REACH)) });
  if (place) parts.push({ need: 'place', what: place, ok: isAt(who, place) });
  if (partner) parts.push({ need: 'partner', ok: who.partner !== null || isAt(who, room.standIn) });
  if (pose) parts.push({ need: 'pose', what: pose, ok: who.pose === pose });
  return parts;
}

export const isRight = (sign: Sign, who: Actor, props: readonly PropSpot[], room: Room) => partsOf(sign, who, props, room).every((p) => p.ok);
