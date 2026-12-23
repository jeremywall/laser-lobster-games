/**
 * The funny awards at the end of a round. The server counts things up as the fight goes (a
 * Tally for each player), picks the awards when it ends, and sends them to everyone in the
 * `done` state, so every screen shows the same ones. Browsers show them one at a time.
 */

/** What the server counts for each player during the fight. */
export interface Tally {
  /** Bounce pads that threw them up. */
  pads: number;
  /** Seconds off the ground during the fight. */
  air: number;
  /** Eggs (from the chicken rain) that popped on them. */
  eggs: number;
  /** Times a kraken tentacle slammed on them. */
  slams: number;
  /** Aliens they knocked out. */
  aliens: number;
  /** Garden gnomes they popped. */
  gnomes: number;
  /** The furthest they hit someone from, in meters. */
  longest: number;
  /** Damage that came their way, before shields and armor. */
  taken: number;
  /** Shield and armor they picked up. */
  gear: number;
  /** How far they walked, in meters. */
  walked: number;
  /** Things they bonked with the mallet. */
  bonks: number;
  /** Times they caught someone in a bubble (see bubble.ts). */
  bubbled: number;
  /** People they launched by driving into them (see vehicles.ts). */
  rammed: number;
  /** How far they drove, in meters. Riding along as a passenger doesn't count. */
  driven: number;
  /** Seconds spent hiding as something, in disguise (see disguise.ts). */
  hidden: number;
  /** Shots fired (a whole shotgun blast is one). Mallet swings aren't shots. */
  shots: number;
  /** Seconds they lasted in the fight: until they were knocked out, or the end. */
  lasted: number;
  /** As a ghost: players slimed, and gifts dropped. */
  slimes: number;
  gifts: number;
  /** Times the tsunami washed them along. */
  washes: number;
  /** Times the sasquatch swiped them. */
  swipes: number;
  /** Teammates they helped back up (see teams.ts). */
  helped: number;
}

export const newTally = (): Tally => ({
  pads: 0, air: 0, eggs: 0, slams: 0, aliens: 0, gnomes: 0, longest: 0, taken: 0, gear: 0, walked: 0, bonks: 0, bubbled: 0, rammed: 0, driven: 0, hidden: 0, shots: 0,
  lasted: 0, slimes: 0, gifts: 0, washes: 0, swipes: 0, helped: 0,
});

/** Someone who could win an award: what they did, and how their round went. */
export interface Entrant {
  id: string;
  bot: boolean;
  kills: number;
  /** Still standing at the end. */
  alive: boolean;
  /** Who knocked them out, as in PlayerView, or ''. */
  by: string;
  tally: Tally;
}

/**
 * Each kind of award. Some share a title but have their own number: 'flyer' counts bounce pads
 * and 'glider' seconds in the air; 'tank' counts damage taken and 'armored' gear picked up.
 */
export type AwardKind =
  | 'bonk' | 'helper' | 'speedrun' | 'kraken' | 'eggs' | 'aliens' | 'bubbles' | 'driver' | 'roadtrip' | 'mallet' | 'disguise' | 'sharp' | 'slimes' | 'squatch' | 'surf' | 'gnomes'
  | 'flyer' | 'glider' | 'tank' | 'armored' | 'marathon' | 'gifts' | 'pacifist';

/** [kind, player id, the number behind it]. */
export type Award = [AwardKind, string, number];

/** How it looks: a big emoji, a title, and how to say the number ("7 bounce pads"). */
export const AWARD_LOOKS: Record<AwardKind, { emoji: string; title: string; says: (n: number) => string }> = {
  bonk: { emoji: '🏆', title: 'Bonk Master', says: (n) => plural(n, 'knockout') },
  helper: { emoji: '🤝', title: 'Helping Claw', says: (n) => `got ${plural(n, 'teammate')} back up` },
  speedrun: { emoji: '💨', title: 'Speed Run', says: (n) => `out after ${n} s. It happens to the best of us!` },
  kraken: { emoji: '🐙', title: 'Kraken Snack', says: (n) => `slammed ${plural(n, 'time')}. Crunchy!` },
  eggs: { emoji: '🐔', title: 'Chicken Magnet', says: (n) => `${plural(n, 'egg')} to the face` },
  aliens: { emoji: '👽', title: 'Alien Hunter', says: (n) => `${plural(n, 'alien')} sent home` },
  bubbles: { emoji: '🫧', title: 'Bubble Trouble', says: (n) => `${plural(n, 'bubble')} with someone inside` },
  driver: { emoji: '🏎️', title: 'Road Hog', says: (n) => `sent ${plural(n, 'player')} flying. Boing!` },
  roadtrip: { emoji: '🚗', title: 'Road Trip', says: (n) => `drove ${n} m. Are we there yet?` },
  mallet: { emoji: '🔨', title: 'Whack Attack', says: (n) => plural(n, 'mallet bonk') },
  disguise: { emoji: '🥸', title: 'Master of Disguise', says: (n) => `hid in plain sight for ${n} s` },
  sharp: { emoji: '🎯', title: 'Sharpshooter', says: (n) => `a hit from ${n} m away` },
  slimes: { emoji: '🟢', title: 'Slime Time', says: (n) => `slimed ${plural(n, 'player')} (as a ghost)` },
  squatch: { emoji: '🦶', title: "Bigfoot's Buddy", says: (n) => `swiped by the sasquatch ${plural(n, 'time')}` },
  surf: { emoji: '🏄', title: "Surf's Up", says: (n) => `washed away ${plural(n, 'time')}` },
  gnomes: { emoji: '🍄', title: 'Gnome Popper', says: (n) => plural(n, 'garden gnome') },
  flyer: { emoji: '🪂', title: 'Frequent Flyer', says: (n) => plural(n, 'bounce pad') },
  glider: { emoji: '🪂', title: 'Frequent Flyer', says: (n) => `${n} s in the air` },
  tank: { emoji: '🛡️', title: 'Tank', says: (n) => `took ${n} damage and kept going` },
  armored: { emoji: '🛡️', title: 'Tank', says: (n) => `${n} shield and armor picked up` },
  marathon: { emoji: '🏃', title: 'Marathon', says: (n) => `${n} m walked` },
  gifts: { emoji: '🎁', title: 'Secret Santa', says: (n) => `${plural(n, 'gift')} dropped (as a ghost)` },
  pacifist: { emoji: '🙈', title: 'Pacifist', says: (n) => (n === 0 ? 'never fired a shot!' : `only ${plural(n, 'shot')} fired`) },
};

function plural(n: number, word: string): string {
  return `${n} ${word}${n === 1 ? '' : 's'}`;
}

// Change these to tune the awards. When the cards pop in, and how long they stay, is in shared.ts.
/** The most awards shown, and the fewest, if that many were earned. */
export const AWARDS_MOST = 5;
export const AWARDS_FEWEST = 3;
/** A Sharpshooter's hit must be from at least this far, in meters. */
export const SHARP_RANGE = 30;
/** Frequent Flyer by air time (when nobody used a bounce pad) needs at least this many seconds. */
export const GLIDER_AIR = 4;
/** A Master of Disguise hid for at least this many seconds, all told. */
export const DISGUISE_HIDDEN = 5;
/** A Tank took at least this much damage and is still standing at the end. */
export const TANK_TAKEN = 60;
/** Or, if nobody did, picked up at least this much shield and armor. */
export const ARMORED_GEAR = 50;
/** A Road Trip is at least this many meters behind the wheel. */
export const ROADTRIP_DRIVEN = 200;
/** Marathon needs at least this many meters. */
export const MARATHON_WALK = 80;
/** A Pacifist lasted at least this many seconds (and half the fight), fired no more than this, and bonked nobody with the mallet. */
export const PACIFIST_LASTED = 40;
export const PACIFIST_SHOTS = 30;

/** Who earned it and their number. Higher numbers win unless `fewest`. */
interface Rule {
  kind: AwardKind;
  /** Their number, or null if they didn't earn it. */
  score: (e: Entrant, fight: number) => number | null;
  fewest?: boolean;
  /** Breaks a tie in the number: higher wins. */
  then?: (e: Entrant) => number;
}

/** In order of how notable they are: the first ones are picked, and shown, first. */
const RULES: Rule[] = [
  { kind: 'bonk', score: (e) => (e.kills >= 1 ? e.kills : null) },
  { kind: 'helper', score: (e) => (e.tally.helped >= 1 ? e.tally.helped : null) },
  { kind: 'kraken', score: (e) => (e.by === 'kraken' ? Math.max(1, e.tally.slams) : null) },
  { kind: 'eggs', score: (e) => (e.tally.eggs >= 1 ? e.tally.eggs : null) },
  { kind: 'aliens', score: (e) => (e.tally.aliens >= 1 ? e.tally.aliens : null) },
  { kind: 'bubbles', score: (e) => (e.tally.bubbled >= 1 ? e.tally.bubbled : null) },
  { kind: 'driver', score: (e) => (e.tally.rammed >= 1 ? e.tally.rammed : null) },
  { kind: 'roadtrip', score: (e) => (e.tally.driven >= ROADTRIP_DRIVEN ? Math.round(e.tally.driven) : null) },
  { kind: 'mallet', score: (e) => (e.tally.bonks >= 1 ? e.tally.bonks : null) },
  { kind: 'disguise', score: (e) => (e.tally.hidden >= DISGUISE_HIDDEN ? Math.round(e.tally.hidden) : null) },
  { kind: 'sharp', score: (e) => (e.tally.longest >= SHARP_RANGE ? Math.round(e.tally.longest) : null) },
  { kind: 'slimes', score: (e) => (e.tally.slimes >= 1 ? e.tally.slimes : null) },
  { kind: 'squatch', score: (e) => (e.tally.swipes >= 1 ? e.tally.swipes : null) },
  { kind: 'surf', score: (e) => (e.tally.washes >= 1 ? e.tally.washes : null) },
  { kind: 'gnomes', score: (e) => (e.tally.gnomes >= 1 ? e.tally.gnomes : null) },
  // The first one knocked out: the shortest time lasted.
  { kind: 'speedrun', score: (e) => (e.alive ? null : Math.round(e.tally.lasted)), fewest: true },
  { kind: 'flyer', score: (e) => (e.tally.pads >= 1 ? e.tally.pads : null) },
  { kind: 'glider', score: (e) => (e.tally.air >= GLIDER_AIR ? Math.round(e.tally.air) : null) },
  { kind: 'tank', score: (e) => (e.alive && e.tally.taken >= TANK_TAKEN ? Math.round(e.tally.taken) : null) },
  { kind: 'armored', score: (e) => (e.tally.gear >= ARMORED_GEAR ? Math.round(e.tally.gear) : null) },
  { kind: 'marathon', score: (e) => (e.tally.walked >= MARATHON_WALK ? Math.round(e.tally.walked) : null) },
  { kind: 'gifts', score: (e) => (e.tally.gifts >= 1 ? e.tally.gifts : null) },
  {
    kind: 'pacifist', fewest: true, then: (e) => e.tally.lasted,
    score: (e, fight) => (e.tally.lasted >= Math.max(PACIFIST_LASTED, fight / 2) - 1e-6 && e.tally.shots <= PACIFIST_SHOTS
      && e.tally.bonks === 0 ? e.tally.shots : null),
  },
];
/** Only one of each pair is given: the second only if nobody earned the first. */
const OR_ELSE: Partial<Record<AwardKind, AwardKind>> = { glider: 'flyer', armored: 'tank' };

/**
 * Picks the round's awards: only ones somebody earned, the most notable first, and each player
 * at most one if possible. Each goes to whoever did it most (players before bots in a tie).
 * Nobody gets any in a game that started with one player. `fight` is how long the fight lasted,
 * in seconds.
 */
export function pickAwards(entrants: Entrant[], fight: number, solo = false): Award[] {
  if (solo || entrants.length < 2) return [];
  // For each award, everyone who earned it, best first.
  const earned = RULES.map((rule) => {
    const scored = entrants.flatMap((e, order) => {
      const score = rule.score(e, fight);
      return score === null ? [] : [{ e, score, order }];
    });
    scored.sort((a, b) => (rule.fewest ? a.score - b.score : b.score - a.score)
      || (rule.then ? rule.then(b.e) - rule.then(a.e) : 0)
      || Number(a.e.bot) - Number(b.e.bot)
      || a.order - b.order);
    const top = scored[0];
    // Everyone level with the best: any of them could have it.
    const best = top ? scored.filter((s) => s.score === top.score && (!rule.then || rule.then(s.e) === rule.then(top.e))) : [];
    return { rule, best };
  }).filter(({ rule, best }, _, all) => {
    if (best.length === 0) return false;
    const first = OR_ELSE[rule.kind];
    return !first || all.every((o) => o.rule.kind !== first || o.best.length === 0);
  });

  const chosen = new Map<AwardKind, Award>();
  const has = new Set<string>();
  // First, only to people who haven't got one yet.
  for (const { rule, best } of earned) {
    if (chosen.size >= AWARDS_MOST) break;
    const who = best.find((s) => !has.has(s.e.id));
    if (!who) continue;
    chosen.set(rule.kind, [rule.kind, who.e.id, who.score]);
    has.add(who.e.id);
  }
  // Then, if that's too few, doubling up.
  for (const { rule, best } of earned) {
    if (chosen.size >= AWARDS_FEWEST) break;
    if (chosen.has(rule.kind)) continue;
    chosen.set(rule.kind, [rule.kind, best[0]!.e.id, best[0]!.score]);
  }
  return RULES.flatMap((rule): Award[] => {
    const award = chosen.get(rule.kind);
    return award ? [award] : [];
  });
}
