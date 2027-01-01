import { BUBBLE_GUN, BUBBLE_RADIUS } from './bubble.ts';
import { DANCE_EARSHOT } from './dances.ts';
import { DISCO_WARN } from './disco.ts';
import { DISGUISE_EARSHOT } from './disguise.ts';
import { LOW_GRAVITY_LASTS } from './gravity.ts';
import { TSUNAMI_WARNING } from './tsunami.ts';
import { areMates } from './teams.ts';
import type { PlayerView, State } from './shared.ts';
import { isAboard } from './vehicles.ts';
import type { VehicleKind } from './vehicles.ts';

/** Something worth making a noise about. Your own shots play the moment you fire, so they aren't here. */
export type Cue =
  | 'tick' | 'go' | 'drop' | 'leap' | 'land' | 'hit' | 'hurt' | 'ko' | 'out' | 'pickup' | 'gear' | 'boom' | 'farBoom'
  | 'farShot' | 'zone' | 'win' | 'finish' | 'ufo' | 'ufoLeave' | 'laser' | 'splat' | 'roar' | 'thump' | 'shrug' | 'boing'
  | 'pigeon' | 'flap' | 'squawk' | 'flutter' | 'shanty' | 'cannon' | 'whistle' | 'splash' | 'treasure' | 'bell'
  | 'disco' | 'discoSoon' | 'discoOver'
  | 'floaty' | 'thunk'
  | 'nightfall'
  | 'mushrooms' | 'mushroomsGone' | 'tiny' | 'giant' | 'sizeBack' | 'capBoing'
  | 'gnomes' | 'boop' | 'freeze'
  | 'siren' | 'surge' | 'washed'
  | 'kraken' | 'krakenSleep' | 'emerge' | 'slam' | 'retreat'
  | 'chickens' | 'cluck' | 'bawk' | 'crack' | 'feathers'
  | 'zoo' | 'zooOver' | 'bump' | 'spooked'
  | 'ghost' | 'gift' | 'tada' | 'slime' | 'slimed' | 'slimeReady'
  | 'award'
  | 'dance'
  | 'footstep' | 'winded' | 'slide'
  | 'bonk' | 'whoosh'
  | 'ammo' | 'dry' | 'unbox'
  | 'farBloop' | 'caught' | 'burst' | 'fizzle'
  | 'costume' | 'disguise' | 'undisguise'
  | 'dizzy' | 'mateDown' | 'helpedUp'
  | 'smash' | 'timber'
  | 'getIn' | 'getOut' | 'rammed' | 'crash' | 'breakdown';

/** Things further away than this are too far to hear. */
export const EARSHOT = 70;
/** Chickens are quiet, so they're only heard closer. */
export const CHICKEN_EARSHOT = 30;
/** A mallet swinging at nothing is only a whoosh, so it's only heard close by. */
export const WHOOSH_EARSHOT = 20;
/** A bubble popping on nothing much is quiet too. */
const FIZZLE_EARSHOT = 30;
/** Alien lasers are quieter, so they're only heard closer. */
const LASER_EARSHOT = 45;
/** The pirate ship's cannons carry across the water: heard this far from the ship. */
export const CANNON_EARSHOT = 150;
/** A cannonball whistles as it falls, for anyone within this distance of where it will land. */
export const WHISTLE_EARSHOT = 40;

/**
 * Whether low gravity started ('start') or began to end ('end') between two updates, by their
 * `at` stamps, or null.
 */
export function gravityChange(before: State, after: State): 'start' | 'end' | null {
  const low = after.lowGravity;
  if (low === null) return null;
  const crossed = (when: number) => before.at < when && after.at >= when;
  if (crossed(low)) return 'start';
  if (crossed(low + LOW_GRAVITY_LASTS * 1000)) return 'end';
  return null;
}

/** Whether the tsunami's siren sounded ('siren') or its wave reached the shore ('surge') between two updates, or null. */
export function tsunamiChange(before: State, after: State): 'siren' | 'surge' | null {
  const wave = after.tsunami;
  if (!wave) return null;
  const crossed = (when: number) => before.at < when && after.at >= when;
  if (!before.tsunami) return 'siren';
  if (crossed(wave[0] + TSUNAMI_WARNING * 1000)) return 'surge';
  return null;
}

/**
 * Whether you found more ammo ('more') or a gun has nothing left ('dry') between two updates, or
 * null. A gun reloading isn't either: that only moves its spare ammo.
 */
export function ammoChange(old: Pick<PlayerView, 'ammo'>, now: Pick<PlayerView, 'ammo' | 'alive'>): 'more' | 'dry' | null {
  let change: 'more' | 'dry' | null = null;
  if (!now.alive) return null;
  for (const [weapon, loaded, spare] of now.ammo) {
    const was = old.ammo.find((a) => a[0] === weapon);
    if (!was) continue;
    const before = was[1] + was[2];
    if (loaded + spare > before) return 'more';
    if (loaded + spare === 0 && before > 0) change = 'dry';
  }
  return change;
}

/** Compares two updates and works out what just happened. Countdown ticks come from elsewhere. */
export function cuesFor(before: State, after: State, me: string): Cue[] {
  const cues = new Set<Cue>();
  const find = (state: State, id: string): PlayerView | undefined => state.players.find((p) => p.id === id);
  const mine = find(after, me);
  const old = find(before, me);
  if (after.phase !== before.phase) {
    if (after.phase === 'ready') cues.add('drop');
    if (after.phase === 'play') cues.add('go');
    if (after.phase === 'done') cues.add(mine?.place === 1 ? 'win' : 'finish');
  }
  // UFOs are loud enough for everyone, even anyone watching.
  const was = new Map(before.ufos.map((u) => [u[0], u[4]]));
  if (after.ufos.some(([id]) => !was.has(id))) cues.add('ufo');
  if (after.ufos.some(([id, , , , stage]) => stage === 3 && was.has(id) && was.get(id) !== 3)) cues.add('ufoLeave');
  // So is the sasquatch's roar when it comes out of the trees.
  if (after.squatch && !before.squatch) cues.add('roar');
  // And the giant pigeon swooping in, panicking, or flying off by itself.
  if (after.pigeon && !before.pigeon) cues.add('pigeon');
  const stage = after.pigeon?.[4];
  if (stage !== before.pigeon?.[4]) {
    if (stage === 3) cues.add('squawk');
    if (stage === 4) cues.add('flutter');
  }
  // And the pirate ship sailing in with a sea shanty, and its bell as it sails away.
  if (after.ship && !before.ship) cues.add('shanty');
  if (after.ship?.[3] === 2 && before.ship?.[3] !== 2) cues.add('bell');
  // And the garden gnomes coming alive with a giggle, and freezing again at the end.
  if (after.gnomeSpots.length > 0 && before.gnomeSpots.length === 0) cues.add('gnomes');
  if (after.gnomes.some((g) => g[5] === 2) && !before.gnomes.some((g) => g[5] === 2)) cues.add('freeze');
  // And the disco storm starting, nearly over, and over.
  if (after.disco && !before.disco) cues.add('disco');
  if (after.disco && before.disco && after.disco <= DISCO_WARN && before.disco > DISCO_WARN) cues.add('discoSoon');
  if (!after.disco && before.disco && after.phase === 'play') cues.add('discoOver');
  // And low gravity: a floaty swoop as it starts, and a heavy thunk as it ends.
  const gravity = gravityChange(before, after);
  if (gravity === 'start') cues.add('floaty');
  if (gravity === 'end') cues.add('thunk');
  // And the Forest's nightfall: an owl and the crickets as dusk begins.
  if (after.night !== null && before.night === null) cues.add('nightfall');
  // And the magic mushroom ring popping up with a sparkly fanfare, and shrinking away with a slide down.
  if (after.mushrooms !== null && before.mushrooms === null) cues.add('mushrooms');
  if (after.mushrooms === null && before.mushrooms !== null && after.phase === 'play') cues.add('mushroomsGone');
  // And the tsunami: a siren as it appears on the horizon, and a roar as it crashes onto the beach.
  const wave = tsunamiChange(before, after);
  if (wave) cues.add(wave);
  // And the kraken waking with a deep gurgling groan, and sinking back to sleep.
  if (after.kraken !== null && before.kraken === null) cues.add('kraken');
  if (after.kraken === 0 && (before.kraken ?? 0) > 0) cues.add('krakenSleep');
  // And the chicken rain starting, with a racket of clucking and flapping.
  if (after.chickenRain !== null && before.chickenRain === null) cues.add('chickens');
  // And the zoo animals bursting in with a racket of animal calls, and the zookeepers' whistle as they're rounded up.
  if (after.zoo !== null && before.zoo === null) cues.add('zoo');
  if (after.animals.length === 0 && before.animals.length > 0 && after.phase === 'play') cues.add('zooOver');
  if (!mine || !old) return [...cues];
  const near = (x: number, z: number) => Math.hypot(x - mine.x, z - mine.z) < EARSHOT;
  const nearWho = (id: string) => after.players.some((p) => p.id === id && near(p.x, p.z));

  if (old.gliding && !mine.gliding && !mine.caught) cues.add('land');
  // A mallet landing is a squeaky bonk, instead of the tick of a shot that hit, and one that misses
  // is a whoosh. Your own whoosh plays the moment you swing, so only others' are here.
  const bonked = new Set(after.bonks.map(([by]) => by));
  if (after.hits.some(([by, on]) => by === me && on !== me) && !bonked.has(me)) cues.add('hit');
  if (after.bonks.some(([by, on, x, , z]) => by === me || on === me || near(x, z))) cues.add('bonk');
  if (after.swings.some((id) => {
    const p = id === me || bonked.has(id) ? undefined : find(after, id);
    return !!p && Math.hypot(p.x - mine.x, p.z - mine.z) < WHOOSH_EARSHOT;
  })) cues.add('whoosh');
  if (after.hits.some(([, on]) => on === me) || (mine.alive && mine.hp < old.hp)) cues.add('hurt');
  if (after.outs.some(([by, on]) => by === me && on !== me)) cues.add('ko');
  if ((old.alive || old.down > 0) && !mine.alive && !mine.down) cues.add('out');
  // With teams: you knocked someone down, you were, or a teammate was; and someone back on their feet, for the two of them and anyone near.
  if (after.downs.some(([by, on]) => by === me && on !== me)) cues.add('ko');
  if (mine.down && !old.down) cues.add('dizzy');
  if (after.downs.some(([, on]) => areMates(mine, find(after, on) ?? mine))) cues.add('mateDown');
  if (after.ups.some(([by, on]) => {
    const p = find(after, on);
    return by === me || on === me || (!!p && (areMates(mine, p) || near(p.x, p.z)));
  })) cues.add('helpedUp');
  // With limited ammo: more of it from a box or a second gun, and a gun with nothing left at all.
  const ammo = ammoChange(old, mine);
  if (ammo === 'dry') cues.add('dry');
  if (mine.owned !== old.owned) cues.add('pickup');
  else if (ammo === 'more') cues.add('ammo');
  // Healing in a disco storm comes a point at a time, so that isn't a pickup.
  else {
    const step = dancing(after, mine) ? 2 : 0;
    if (mine.hp > old.hp + step || mine.shield > old.shield + step || mine.armor > old.armor) cues.add(old.down ? 'helpedUp' : 'gear');
  }
  for (const [x, , z] of after.booms) cues.add(near(x, z) ? 'boom' : 'farBoom');
  for (const [by, weapon, x, , z] of after.shots) if (by !== me && near(x, z)) cues.add(weapon === BUBBLE_GUN ? 'farBloop' : 'farShot');
  // Finding a disguise, and anyone close by turning into something with a puff, or back. It never says who.
  if (mine.disguise && mine.disguise[0] !== (old.disguise?.[0] ?? -1)) cues.add('costume');
  for (const [, x, , z, into] of after.changes) {
    if (Math.hypot(x - mine.x, z - mine.z) < DISGUISE_EARSHOT) cues.add(into ? 'disguise' : 'undisguise');
  }
  // Bubbles: catching you, someone you fired at, or anyone near, and popping, loudly with someone in it.
  const spotOf = (id: string) => {
    const alien = after.aliens.find((a) => `alien:${a[0]}` === id);
    return alien ? { x: alien[1], z: alien[3] } : find(after, id);
  };
  if (after.catches.some(([by, on]) => {
    const at = spotOf(on);
    return by === me || on === me || (!!at && near(at.x, at.z));
  })) cues.add('caught');
  for (const [x, , z, size] of after.bursts) {
    const loud = size > BUBBLE_RADIUS + 0.01;
    if (loud ? near(x, z) : Math.hypot(x - mine.x, z - mine.z) < FIZZLE_EARSHOT) cues.add(loud ? 'burst' : 'fizzle');
  }
  const fired = new Set(before.lasers.map(([id]) => id));
  if (after.lasers.some(([id, x, , z]) => !fired.has(id) && Math.hypot(x - mine.x, z - mine.z) < LASER_EARSHOT)) cues.add('laser');
  if (after.pops.some(([by, x, , z]) => by === me || near(x, z))) cues.add('splat');
  // Its swipes thump, and your shots bounce off it.
  const squatch = after.squatch;
  if (after.swipes.includes(me) || (squatch && after.swipes.length > 0 && near(squatch[0], squatch[2]))) cues.add('thump');
  if (after.shrugs.some(([by]) => by === me)) cues.add('shrug');
  // A zoo animal bumping you, or anyone near, and your shots spooking one.
  if (after.bumps.some(([id, on]) => on === me || after.animals.some((a) => a[0] === id && near(a[1], a[3])))) cues.add('bump');
  if (after.spooks.some(([, by]) => by === me)) cues.add('spooked');
  // A gnome popping boops for whoever popped it, whoever it popped on, and anyone near.
  if (after.confetti.some(([by, x, , z]) => by === me || near(x, z))) cues.add('boop');
  // The giant pigeon's flaps whump for anyone in earshot, and always for anyone its gust blows.
  const pigeon = after.pigeon;
  if (after.gusts.includes(me) || (after.flapped && pigeon && near(pigeon[0], pigeon[2]))) cues.add('flap');
  // The ship's cannons boom across the water, and a cannonball coming down near you whistles.
  const flying = new Set(before.cannonballs.map(([id]) => id));
  const fresh = after.cannonballs.filter(([id]) => !flying.has(id));
  const ship = after.ship;
  if (fresh.length > 0 && ship && Math.hypot(ship[0] - mine.x, ship[1] - mine.z) < CANNON_EARSHOT) cues.add('cannon');
  if (fresh.some(([, , , , x, , z]) => Math.hypot(x - mine.x, z - mine.z) < WHISTLE_EARSHOT)) cues.add('whistle');
  if (after.booms.some(([x, , z, by]) => by === 'pirates' && near(x, z))) cues.add('splash');
  if (after.looted?.[0] === me) cues.add('treasure');
  // A loot box bursting open (see loot.ts). Whoever opened one is always right next to it.
  if (after.unboxed.some(([who]) => who === me || after.players.some((p) => p.id === who && near(p.x, p.z)))) cues.add('unbox');
  // Vehicles: getting in or out, launching someone with a silly boing, a hard crash, and one breaking
  // down. Honks have their own sound for each kind, so client.ts plays those.
  if (isAboard(mine) && (!isAboard(old) || mine.driving !== old.driving)) cues.add('getIn');
  if (!isAboard(mine) && isAboard(old) && mine.alive && !mine.caught) cues.add('getOut');
  if (after.rams.some(([by, on]) => by === me || on === me || nearWho(on))) cues.add('rammed');
  const nearCar = (id: number) => {
    const v = after.vehicles.find((o) => o[0] === id);
    return (isAboard(mine) && id === Math.max(mine.driving, mine.passenger)) || (!!v && near(v[1], v[3]));
  };
  if (after.crashes.some(([id]) => nearCar(id))) cues.add('crash');
  if (after.breakdowns.some(([id, x, , z]) => (isAboard(old) && id === Math.max(old.driving, old.passenger)) || near(x, z))) cues.add('breakdown');
  // The tsunami catching you, or anyone near, is a big watery sploosh.
  if (after.washes.some((id) => id === me || after.players.some((p) => p.id === id && near(p.x, p.z)))) cues.add('washed');
  // The kraken's tentacles burst up, slam down and pull back with a splash, for anyone near, and
  // always for anyone a slam lands on or who shot one back under.
  const up = new Map(before.tentacles.map((t) => [t[0], t[3]]));
  if (after.tentacles.some(([id, x, z]) => !up.has(id) && near(x, z))) cues.add('emerge');
  if (after.slams.some(([x, z]) => near(x, z)) || after.hits.some(([by, on]) => by === 'kraken' && on === me)) cues.add('slam');
  const shot = (id: number) => before.hits.concat(after.hits).some(([by, on]) => by === me && on === `tentacle:${id}`);
  if (after.kraken && after.tentacles.some(([id, x, z, mode]) => mode === 5 && (up.get(id) ?? 5) !== 5 && (near(x, z) || shot(id)))) {
    cues.add('retreat');
  }
  // Chickens: one landing near you clucks, one bumped near you squawks and flaps, an egg near you
  // (or one that hurt you) pops, and they vanish near you in a feathery poof.
  const chickens = new Map(before.chickens.map((c) => [c[0], c[5]]));
  const closeBy = (x: number, z: number) => Math.hypot(x - mine.x, z - mine.z) < CHICKEN_EARSHOT;
  if (after.chickens.some(([id, x, , z, , mode]) => mode === 1 && chickens.get(id) === 0 && closeBy(x, z))) cues.add('cluck');
  if (after.chickens.some(([id, x, , z, , mode]) => mode === 2 && chickens.get(id) === 1 && closeBy(x, z))) cues.add('bawk');
  if (after.cracks.some(([x, , z]) => near(x, z)) || after.hits.some(([by, on]) => by === 'chicken' && on === me)) cues.add('crack');
  if (after.puffs.some(([x, , z]) => closeBy(x, z))) cues.add('feathers');
  // Ghosts: a spooky "woooo" as you come back as one, a sparkly chime for a gift, a happy whoosh
  // for the ghost who slimes someone, and a squelch for whoever's slimed and anyone near.
  if (mine.ghost && !old.ghost) cues.add('ghost');
  if (after.gifts.some((who) => who === me || nearWho(who))) cues.add('gift');
  // A gift popping open plays a "ta-da", for whoever opened it, the ghost who dropped it, and anyone near.
  if (after.opened.some(([who, from, , x, , z]) => who === me || from === me || near(x, z))) cues.add('tada');
  if (after.slimes.some(([by]) => by === me)) cues.add('slime');
  if (after.slimes.some(([, on]) => on === me || nearWho(on))) cues.add('slimed');
  // Someone starting a dance plays a little tune, for them and anyone near.
  const dancer = (id: string) => after.players.find((p) => p.id === id);
  if (after.dances.some(([who]) => {
    const p = dancer(who);
    return who === me || (!!p && Math.hypot(p.x - mine.x, p.z - mine.z) < DANCE_EARSHOT);
  })) cues.add('dance');
  // Your own bounces boing the moment your browser sees them (client.ts), so only others' are here.
  if (after.bounces.some(([by]) => by !== me && nearWho(by))) cues.add('boing');
  if (after.boings.some(([by]) => by !== me && nearWho(by))) cues.add('capBoing');
  // Eating a magic mushroom: a "bloop" as you shrink, a deep "boing" as you grow, for you and anyone near. And a pop as yours wears off.
  for (const [who, size] of after.munches) {
    if (who === me || nearWho(who)) cues.add(size === 1 ? 'tiny' : 'giant');
  }
  if (after.shrunk.includes(me) && mine.alive) cues.add('sizeBack');
  if (after.zone?.shrinking && !before.zone?.shrinking) cues.add('zone');
  return [...cues];
}

// Change these to tune the sasquatch's growl. Distances are from it to you, across the ground.
/** Further than this, it's silent. */
export const GROWL_EARSHOT = 60;
/** Further than this (up to GROWL_EARSHOT), only a faint growl now and then. */
export const GROWL_FAR = 40;
/** Closer than this, it's as loud and frequent as it gets. */
export const GROWL_CLOSE = 10;
/** How loud a growl is: faint when far, up to loud when close. */
export const GROWL_VOLUME = { faint: 0.05, far: 0.1, close: 0.5 };
/** Seconds between growls: faint when far, down to close. Each gap is jittered by GROWL_JITTER either way. */
export const GROWL_GAP = { faint: 10, far: 6, close: 1.6 };
export const GROWL_JITTER = 0.3;
/** This close, it breathes heavily and snarls between growls, because it's about to swipe. */
export const SNARL_REACH = 5;
/** Seconds between snarls or breaths that close. */
export const SNARL_GAP = 0.8;

/** How loud the sasquatch's growls are this far away, and how long between them, or null when it's too far to hear. */
export function growlAt(distance: number): { volume: number; gap: number } | null {
  if (distance >= GROWL_EARSHOT) return null;
  if (distance > GROWL_FAR) return { volume: GROWL_VOLUME.faint, gap: GROWL_GAP.faint };
  const close = Math.min(1, (GROWL_FAR - distance) / (GROWL_FAR - GROWL_CLOSE));
  return {
    volume: GROWL_VOLUME.far + (GROWL_VOLUME.close - GROWL_VOLUME.far) * close,
    gap: GROWL_GAP.far + (GROWL_GAP.close - GROWL_GAP.far) * close,
  };
}

// Change these to tune the giant pigeon's cooing. Distances are from it to you, across the ground.
/** Further than this, it's silent. It's loud, so it carries a long way. */
export const COO_EARSHOT = 110;
/** Closer than this, it's as loud as it gets. */
export const COO_CLOSE = 15;
/** How loud a coo is: faint at the edge of earshot, up to loud when close. */
export const COO_VOLUME = { far: 0.04, close: 0.4 };
/** Seconds between coos. Each gap is jittered by COO_JITTER either way. */
export const COO_GAP = 2.6;
export const COO_JITTER = 0.35;

/** How loud the pigeon's coo is this far away, or null when it's too far to hear. */
export function cooAt(distance: number): number | null {
  if (distance >= COO_EARSHOT) return null;
  const close = Math.min(1, (COO_EARSHOT - distance) / (COO_EARSHOT - COO_CLOSE));
  return COO_VOLUME.far + (COO_VOLUME.close - COO_VOLUME.far) * close;
}

// Change these to tune the loot boxes' hum. Distances are from the nearest one to you, across the ground.
/** Further than this, it's silent. */
export const HUM_EARSHOT = 24;
/** As loud as it gets, right beside one: soft. */
export const HUM_VOLUME = 0.07;

/** How loud a loot box hums this far away, or 0 when it's too far to hear. */
export function humAt(distance: number): number {
  return HUM_VOLUME * Math.max(0, Math.min(1, 1 - distance / HUM_EARSHOT)) ** 1.5;
}

// Change these to tune the engines. Distances are from the vehicle to you, across the ground.
/** Further than this, it's silent. */
export const ENGINE_EARSHOT = 55;
/** As loud as it gets, right beside one, and in the driver's seat, where it never stops, so it's softer. */
export const ENGINE_VOLUME = { near: 0.13, mine: 0.07 };
/** How high each one's engine hums, idling and flat out, in hertz: the go-kart buzzes, the golf cart
 * whines and the car rumbles. The rest have no engine: the tricycle's pedals whir, the bathtub gurgles and the shopping cart's wheels rumble. */
export const ENGINE_PITCH: Record<VehicleKind, readonly [number, number]> = { kart: [70, 190], cart: [110, 260], car: [42, 105], trike: [150, 340], tub: [55, 120], basket: [48, 130] };

/** How an engine sounds: how high, and how loud from this far away (0 is in the driver's seat). `pace` is its share of top speed. */
export function engineAt(kind: VehicleKind, pace: number, distance: number, mine = false): { pitch: number; volume: number } {
  const [idle, flat] = ENGINE_PITCH[kind];
  const share = Math.min(1, Math.max(0, pace));
  const fade = mine ? 1 : Math.max(0, 1 - distance / ENGINE_EARSHOT) ** 1.6;
  return { pitch: idle + (flat - idle) * share, volume: (mine ? ENGINE_VOLUME.mine : ENGINE_VOLUME.near) * fade * (0.55 + 0.45 * share) };
}

/** A honk is heard this far away, quieter the further it is. Yours is 1. */
export const HONK_EARSHOT = 90;
export const honkAt = (distance: number) => 0.7 * Math.max(0, 1 - distance / HONK_EARSHOT) ** 1.3;

/** Whether someone is out in the disco storm, healing (and dancing), in this update. */
export function dancing(state: State, p: { x: number; z: number }): boolean {
  const zone = state.zone;
  // With the storm off there's no outside: it heals everyone.
  if (state.stormOff) return !!state.disco;
  return !!state.disco && !!zone && Math.hypot(p.x - zone.x, p.z - zone.z) > zone.r;
}
