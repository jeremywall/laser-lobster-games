import * as THREE from 'three';
import type { ClientGame, Player } from '@lobster/game-sdk';
import { ammoSpec, gunsCarried, isUsable, levelOf, LoadedGuess, ReloadClock } from './ammo.ts';
import type { Rounds } from './ammo.ts';
import { buildArena, canSee, floorAt, groundAt, PAD_RADIUS, raiseUnder, rayHit, SHORE } from './arena.ts';
import type { Arena } from './arena.ts';
import { aimedPitch, blockedShot, crosshairAim, lensScale, pullOut, readView, RIDE_PITCH, rideSpot, SCOPE_MUZZLE, shoulderOffset, THIRD_GAP, THIRD_INSIDE, viewPoint } from './camera.ts';
import type { View } from './camera.ts';
import { AWARD_LOOKS } from './awards.ts';
import { BUBBLE_RADIUS, CATCH_RADIUS, floatAt, middleOf } from './bubble.ts';
import { blowsIn, isSat, loseFooting, newActing, OUT_SECONDS, stepActing, takeBlow } from './acting.ts';
import type { Blow } from './acting.ts';
import { litMaterial } from './lighting.ts';
import { createChute } from './parachute.ts';
import { createCrowd } from './crowd.ts';
import { bestDetail, bigDetailAt, claddingAt, crowdDetail, detailAt, peopleDetail, poseEvery } from './detail.ts';
import type { Detail } from './detail.ts';
import { createArm, PALM } from './hands.ts';
import { HOLDS } from './weapons.ts';
import { createControls } from './controls.ts';
import { rumbleFor, shakePads } from './rumble.ts';
import type { Press } from './controls.ts';
import { MALLET_SHOVE_UP, SWING_LASTS, swingAt } from './mallet.ts';
import { RELOAD_EARSHOT, RELOAD_SOUNDS, reloadPose } from './reload.ts';
import { ammoChange, cuesFor, dancing, EARSHOT, engineAt, gravityChange, honkAt } from './cues.ts';
import { DISCO_BPM, DISCO_WARN } from './disco.ts';
import { DISGUISE_AGAIN, DISGUISE_LOOKS, DISGUISES, propOf } from './disguise.ts';
import type { DisguiseKind, Prop } from './disguise.ts';
import { DANCE_EARSHOT, DANCE_STOP_MOVE, DANCES, danceMoves, CHEER_AFTER, cheerMoves, wheelPick } from './dances.ts';
import { habitsOf, newGait, stepGait } from './gait.ts';
import { gravityAt, LOW_GRAVITY_LASTS } from './gravity.ts';
import { INCOMING_COLORS, INCOMING_MOST, IncomingFire, markerAngle } from './incoming.ts';
import { createMap } from './map.ts';
import { CHASE, CHASE_FOV, CHASE_PITCH, CHASE_TURN, CHASE_WAIT, leanOf } from './bodywork.ts';
import { createGarage } from './garage.ts';
import { clayMaterial } from './sculpt.ts';
import { dropPictures, setCladding } from './cladding.ts';
import { drawnRest, layDown, layRing, raiseFor, standLoot, standOn, standPad, turnOn, UP } from './drape.ts';
import { dropFacings } from './facing.ts';
import { dropHillsides } from './hillside.ts';
import { createTentacle, floodLook, floodShape, foamShape, MOST_SUCKERS, sucker as suckerShape, waveLook, waveShape } from './spectacles.ts';
import type { TentacleModel } from './spectacles.ts';
import { clayShape } from './versions.ts';
import { bobAt, RIDE_BOARD, RIDE_SECONDS, rideAt, rideOf } from './ride.ts';
import type { RideView } from './ride.ts';
import { GAME_SECONDS, hitPerson, hitShape, shapesOfProp } from './match.ts';
import { createMates, listNames, matesOf, resultText, teamsText } from './mates.ts';
import { areMates, TEAM_GIFT, teamLook, teamsStanding } from './teams.ts';
import { ALIEN_HEIGHT, ALIEN_HP, MOST_UFOS } from './invasion.ts';
import {
  alienCost, createAlien, createCannonball, createChest, createChickenGeometry, createDiscoBall, createEggGeometry, createGnomeGeometry, createWingGeometry, createGun, createLabel, createLootBox, createPad, createPerson, createPickup,
  createGhost, createGorilla, createKangaroo, createOstrich, createPigeon, createRidePigeon, createSasquatch, statueOf, createRocket, detailPickup,
  createShip, createStars, createTargetMarker, createUfo, paint, SLIME_GREEN, createMushroom, glowMushrooms, MUSHROOM_COLORS, createBubble, swirlSoap,
} from './models.ts';
import { LOOT_COLORS } from './models.ts';
import type { GhostModel, GunModel, LootBoxModel } from './models.ts';
import { UPRIGHT } from './lean.ts';
import type { Rest } from './lean.ts';
import { LOOT_OPEN_SECONDS, lootToUse } from './loot.ts';
import { canUse, USE_KINDS, usableNear, UseClock, usePrompt } from './use.ts';
import type { Device as PlayingWith, Usable } from './use.ts';
import {
  circlesOf, driveFrom, forwardOf, HONK_EVERY, insideToUse, isAboard, pushFrom, ramUp, RUN_OVER, SEATED, SEATED_EYE, seatIn, VEHICLES, vehiclesIn, vehiclesToUse,
} from './vehicles.ts';
import type { Seen } from './vehicles.ts';
import { AT } from './skeleton.ts';
import { angleTo, CAP_HIT, clamp, EYE, GRAVITY, HEIGHT, isGrounded } from './physics.ts';
import type { Cap } from './physics.ts';
import { areUp, CAP_TOP, CAP_WIDE, grownAt, MUSHROOM_LASTS, shroomAt, SIZE_SCALE, SIZE_SPEED, sizeOf } from './mushrooms.ts';
import { GNOME_COUNT, GNOME_HEIGHT, GNOME_HIT_RADIUS } from './gnomes.ts';
import { SQUATCH_HEIGHT, SQUATCH_RADIUS } from './sasquatch.ts';
import { ANIMALS, ZOO_KINDS } from './zoo.ts';
import { around, leadOf, posed } from './moment.ts';
import type { Update } from './moment.ts';
import { DELAY_MS, Playback } from './playback.ts';
import { PIGEON_FLAP_LASTS, PIGEON_FLAP_WARN, PIGEON_HEIGHT, PIGEON_HP, PIGEON_RADIUS } from './pigeon.ts';
import { CANNON_BLAST, CANNON_FLIGHT } from './pirates.ts';
import { keepPlaces } from './places.ts';
import { CHICKEN_MOST, EGG_BLAST, EGG_FUSE, EGG_MOST } from './chickens.ts';
import { DriveSelf, GhostSelf, Self } from './self.ts';
import { SPRINT_MOVING, SPRINT_PACE } from './sprint.ts';
import { SLIDE_EYE, SLIDE_HEIGHT } from './slide.ts';
import { isGnomeGone } from './smash.ts';
import { GHOST_EYE, giftToast, mayWatch, SLIME_AGAIN, SLIME_DRIP, SLIME_SPLAT, slimeCharge } from './ghost.ts';
import {
  fromView, KRAKEN_ARMS, KRAKEN_HEIGHT, KRAKEN_RADIUS, KRAKEN_RISE, KRAKEN_SINK, KRAKEN_SLAM_RADIUS, KRAKEN_WARN, partsOf, slamArc,
} from './kraken.ts';
import { along, carry, frontAt, TSUNAMI_DEPTH, TSUNAMI_DRAIN, TSUNAMI_LAND, TSUNAMI_STEADY, TSUNAMI_WARNING, tsunamiStage } from './tsunami.ts';
import {
  AIM_STEADY, AIM_WALK, aimDirection, awardsShown, BLAST_RADIUS, CHOICE_NAMES, CHOICES, hasGun, hasWeapon, isAmmo, MALLET, MAX_ARMOR, MAX_HP, MAX_SHIELD, PICKUPS, SPECS,
  spreadOf, TICK_MS, WEAPONS,
} from './shared.ts';
import type { Action, PlayerView, State, WeaponId } from './shared.ts';
import { createSounds } from './sounds.ts';
import './style.css';
import { createPipeline } from './finish.ts';
import type { Pipeline } from './finish.ts';
import {
  addSlowness, canJudge, has, LADDER, LEAST_SHARPNESS, levelAt, mostSharpness, readChoice, readSettled, settle,
  QUALITIES, QUALITY_NAMES, SETTLE_MS, SHARPNESS_STEP, SLOW_FOR, startAt, stepDown,
} from './quality.ts';
import type { Choice, Device, Settled } from './quality.ts';
import { AutoTip, readIgnored } from './tip.ts';
import { placeSkyline } from './skyline.ts';
import { setTextureScale } from './textures.ts';
import { createCrackwork } from './crackwork.ts';
import { createRubble } from './rubble.ts';
import { createScorches } from './scorches.ts';
import { createWorld, disposeAll } from './world.ts';
import { createFireflies } from './night.ts';
import type { Fireflies } from './night.ts';
import { darkAt, sunsetAt } from './nightfall.ts';
import type { World } from './world.ts';

/** The server ignores players who send too much, so space messages out. */
const SEND_EVERY_MS = 50;
const REPEAT_MS = 400;
/** While firing, the server's told what our screen shows again once its delay has changed by this much, in milliseconds. */
const DELAY_MOVED = 10;
const EASY_KEY = 'bonk-royale-z-easy-controls';
/** Whether you last played in 1st or 3rd person, saved on the device. */
const VIEW_KEY = 'bonk-royale-z-view';
/** The Quality setting (Auto, Low, Medium or High), saved on the device. */
const QUALITY_KEY = 'bonk-royale-z-quality';
/** Where Auto settled on this device, so the next round starts there (see quality.ts). */
const SETTLED_KEY = 'bonk-royale-z-settled';
/** How many times in a row "Try Auto quality" was left alone (see tip.ts). */
const TIP_KEY = 'bonk-royale-z-tip-ignored';
/** How fast easy controls turn you, in radians a second. */
const EASY_TURN = 2.2;
const MOUSE_TURN = 0.0022;
const TOUCH_TURN = 0.006;
/** How fast a controller's right stick turns you at full tilt, in radians a second, side to side and up and down. */
const PAD_TURN = 3.2;
const PAD_TILT = 2.2;
const FOV = 75;
const ZOOM_FOV = 22;
/** Aiming (L2) narrows the view to this share, and brings the gun up to the middle. */
const AIM_FOV = 0.8;
/** A tap of crouch counts as held for at least this long, so the server's next tick hears it (milliseconds). */
const CROUCH_TAP_MS = 60;
/** Sprinting widens the view by this many degrees. */
const SPRINT_FOV = 6;
/** While sprinting, a footstep and a puff of dust this often, in seconds. */
const SPRINT_STEP = 0.24;
/** While sliding, a puff of dust this often, in seconds. */
const SLIDE_DUST = 0.07;
/** Sliding tilts the view this far, in radians. */
const SLIDE_ROLL = 0.06;
/** Someone else starting a slide this close is heard. */
const SLIDE_EARSHOT = 30;
/** The way your left arm runs back from the hand holding the front of the gun: down, left, and toward you. */
const OFF_ARM = new THREE.Vector3(-0.35, -0.55, 0.75).normalize();
/** How long your left forearm is, before the round ends. */
const OFF_ARM_LENGTH = 0.95;
/** How your hands are turned on the gun in 1st person, from hanging down (see hand in hands.ts): round an upright handle, or flat under it. */
const HAND_ON_GRIP = new THREE.Euler(-Math.PI / 2, Math.PI, 0, 'YXZ');
const HAND_UNDER = (() => {
  const along = new THREE.Vector3(0.5, 0.16, -0.75).normalize();
  const palm = new THREE.Vector3(0, 1, 0).addScaledVector(along, -along.y).normalize();
  const [x, y] = [palm.clone().negate(), along.clone().negate()];
  return new THREE.Euler().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, new THREE.Vector3().crossVectors(x, y)));
})();
/** Where your right wrist is from the middle of the grip, and where that puts it on most guns. */
const BEHIND_GRIP = new THREE.Vector3(0.026, -0.006, 0.072);
const RIGHT_WRIST = new THREE.Vector3(0.026, -0.058, 0.075);
/** Names further away than this aren't shown. */
const LABEL_RANGE = 60;
/** How high the disco storm's mirror ball hangs over the middle of the safe circle. */
const DISCO_BALL_HEIGHT = 55;
/** The colors the screen's edge glows, a beat each, while you're out dancing in a disco storm. */
const DISCO_GLOWS = ['#ff3b6baa', '#ffa63baa', '#fff13baa', '#3bff8aaa', '#3bb8ffaa', '#b83bffaa'];
/** Pickups further away than this aren't drawn. */
const PICKUP_SHOW = 110;
/** A pickup further away than this, counting height too, only shows its ring: from up on the giant pigeon that's all of them. */
const PICKUP_DETAIL = 62;
/** Off the giant pigeon, its camera eases in to yours over this many seconds. */
const LEAP_EASE = 0.8;
/** If the server hasn't let us off the pigeon this long after we jumped, in ms, we're still on it. */
const LEAP_CONFIRM = 1500;
/** Up here the wind is at its loudest, and it dies away as you float down. */
const WIND_HIGH = 60;
/** A bounce pad further away than this only shows its beam of light. */
const PAD_DETAIL = 70;
/** And so does a loot box further away than this. */
const LOOT_DETAIL = 80;
/** How long a pad wobbles after it throws someone. */
const PAD_WOBBLE = 0.7;
/** With easy controls, a ghost floats up while Space was tapped for less than this many seconds, and down while it's held longer. */
const EASY_TAP = 0.25;
/** A tap of Space floats a ghost up for this long, with easy controls: about 3 units. */
const EASY_TAP_RISE = 0.3;
/** The dance wheel closes by itself after this long, in ms, if nothing's picked. */
const WHEEL_LASTS = 4000;
/** If the server hasn't said we're dancing this long after we asked, in ms, we aren't. */
const DANCE_CONFIRM = 1200;
/** If the server hasn't let us out of a disguise this long after we stirred, in ms, we're still in it. */
const SHED_CONFIRM = 1200;
/** The camera moves out as you hide, and back in as you come out, over this many seconds. */
const HIDE_EASE = 0.35;
/** The colors of the bits of leaf and paper in the puff as someone turns into something. */
const COSTUME_BITS = [0xfff3dc, 0x9be86a, 0xffd34f, 0xffffff];
/** Room for this many people disguised as gnomes, on top of the real ones. */
const MOST_GNOME_PROPS = 16;
/** Lawn gnomes further away than this aren't drawn: they're small, and there are over a hundred. */
const GNOME_SHOW = 70;

const ICONS: Record<WeaponId, string> = { mallet: '🔨', smg: '🔫', shotgun: '💥', sniper: '🎯', rpg: '🚀', bubble: '🫧', flame: '🔥' };
/** How much brighter the zone's wall is on Neon. */
const NEON_WALL = 1.7;
const MAP_ICONS: Record<(typeof CHOICES)[number], string> = {
  city: '🏙️', island: '🏝️', suburbs: '🏡', forest: '🌲', neon: '🌆', random: '🎲',
};
/** How far each shot kicks the view up, in radians. */
const KICK: Record<WeaponId, number> = { mallet: 0, smg: 0.006, shotgun: 0.035, sniper: 0.05, rpg: 0.04, bubble: 0.015, flame: 0 };

function el(className: string, parent: HTMLElement, tag = 'div'): HTMLElement {
  const node = document.createElement(tag);
  node.className = className;
  parent.append(node);
  return node;
}

function setText(node: HTMLElement, text: string) {
  if (node.textContent !== text) node.textContent = text;
}

const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const mixAngle = (a: number, b: number, t: number) => a + angleTo(a, b) * t;
const clock = (seconds: number) => {
  const s = Math.max(0, Math.ceil(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};

/**
 * `low` is sliding (see slide.ts), so shots aimed at standing height go over them. `scale` is
 * how big they are from a magic mushroom (see mushrooms.ts), 1 for normal. `caught` is floating up
 * in a bubble (see bubble.ts), so shots hit that instead.
 */
type Spot = { x: number; y: number; z: number; yaw: number; pitch: number; low?: boolean; scale?: number; caught?: boolean; seated?: boolean };

/** Where someone sits in a vehicle, how it's tipped, and how far they're turning the wheel: null for a passenger. */
type Seat = { x: number; y: number; z: number; pitch: number; roll: number; steer: number | null };

/** What a shot at someone can hit, as the server has it: them, or the bubble they're in. */
function targetOf(at: Spot, height: number, scale = 1): [readonly [number, number, number], number, number] {
  const radius = CATCH_RADIUS * scale;
  return at.caught ? [[at.x, at.y + height / 2 - radius, at.z], radius * 2, radius] : [[at.x, at.y, at.z], height, 0.75 * scale];
}

/** The map being drawn, for standing things on its ground as it's drawn, which isn't quite where it really is on a road, a sidewalk or a lawn (`raiseAt` in arena.ts), or on a big hill (bumps.ts). */
let onMap: { arena: Arena; world: World } | null = null;
/** How far to raise (or lower) something standing at (x, y, z) so it's on the ground as it's drawn: about even over `reach` round it. Nothing for anything in the air or up on something. */
function bumpUnder(x: number, y: number, z: number, reach = 0.2): number {
  if (!onMap) return 0;
  const { arena, world } = onMap;
  if (y - groundAt(arena, x, z) > 0.3) return 0;
  return raiseUnder(arena, x - reach, x + reach, z - reach, z + reach)[0] + roughUnder(world, x, z, reach);
}
/** The part of that the big hills' rough ground makes. */
function roughUnder(world: World, x: number, z: number, reach = 0.2): number {
  if (world.bumpMost(x, z) <= 0) return 0;
  return (world.bump(x, z) * 2 + world.bump(x + reach, z) + world.bump(x - reach, z) + world.bump(x, z + reach) + world.bump(x, z - reach)) / 6;
}
/** Eases how far something's been raised toward how far it should be, so nobody jolts up and down as they run. */
const easeBump = (from: number, to: number, dt: number): number => from + (to - from) * (1 - Math.exp(-12 * dt));

/** The same for something small that comes down out of the air, so it doesn't jump as it lands. */
function bumpBelow(x: number, y: number, z: number): number {
  return onMap ? bumpUnder(x, y, z) * clamp(1 - (y - groundAt(onMap.arena, x, z)) / 0.3, 0, 1) : 0;
}

/** How far apart the ground's felt under someone, to see which way it leans: about where their feet land. */
const LEAN_REACH = 0.5;
/** Eases `slope` toward how the ground (or roof) leans under someone at (x, y, z) facing `yaw`: how far it rises for each unit to their left, and ahead. */
function leanUnder(slope: [number, number], x: number, y: number, z: number, yaw: number, dt: number): void {
  const [s, c] = [Math.sin(yaw), Math.cos(yaw)];
  const to: [number, number] = [0, 0];
  if (onMap) {
    const { arena, world } = onMap;
    const here = floorAt(arena, x, z, y + 0.3, true);
    // Off the edge of something, or against the side of it, there's no slope to stand on.
    const height = (px: number, pz: number) => {
      const floor = floorAt(arena, px, pz, y + 0.6, true);
      return Math.abs(floor - here) > LEAN_REACH ? here : floor + (floor - groundAt(arena, px, pz) < 0.01 ? world.bump(px, pz) : 0);
    };
    if (Math.abs(here - y) < 0.3) {
      const r = LEAN_REACH;
      to[0] = (height(x + c * r, z - s * r) - height(x - c * r, z + s * r)) / (2 * r);
      to[1] = (height(x + s * r, z + c * r) - height(x - s * r, z - c * r)) / (2 * r);
    }
  }
  const ease = 1 - Math.exp(-14 * dt);
  slope[0] += (to[0] - slope[0]) * ease;
  slope[1] += (to[1] - slope[1]) * ease;
}

/** One player's body, with their name and their parachute. */
function createActor(player: Player, look: number, scene: THREE.Scene, version: Detail) {
  const root = new THREE.Group();
  // Turned, then tipped, then rolled, as the vehicles are.
  root.rotation.order = 'YXZ';
  const person = createPerson(player.color, look, version);
  const label = createLabel(player.name, player.color);
  label.position.y = 2.35;
  const chute = createChute(player.color, version);
  const glow = new THREE.Mesh(
    new THREE.SphereGeometry(1.05, 20, 14),
    new THREE.MeshBasicMaterial({ color: 0x4fc3ff, transparent: true, opacity: 0, depthWrite: false }),
  );
  glow.position.y = 0.95;
  glow.scale.set(0.75, 1.05, 0.75);
  // Slimed by a ghost: a coat of green goo for a moment, then a faint shimmer while ghosts can't slime them again.
  const slimeCoat = new THREE.Mesh(
    new THREE.SphereGeometry(1.05, 20, 14),
    new THREE.MeshBasicMaterial({ color: SLIME_GREEN, transparent: true, opacity: 0, depthWrite: false }),
  );
  slimeCoat.position.y = 0.95;
  slimeCoat.scale.set(0.68, 1, 0.68);
  slimeCoat.visible = false;
  // Knocked down (see teams.ts): little stars going round and round over their head.
  const stars = createStars(version);
  // Everything but their name grows and shrinks with a magic mushroom (see mushrooms.ts).
  const body = new THREE.Group();
  body.add(person.group, chute.group, glow, slimeCoat, stars);
  root.add(body, label);
  scene.add(root);
  /** How big they're drawn, eased toward their size so they grow and shrink with a boing. */
  let scale = 1;
  let scaleSpeed = 0;

  /** Where they were drawn last. */
  let last: Spot | null = null;
  /** How far they're raised to stand on a big hill's bumps. */
  let raised = 0;
  /** How the ground under them leans, to their left and ahead, eased. */
  const slope: [number, number] = [0, 0];
  /** How they're walking: the steps their legs take (see gait.ts). */
  const gait = newGait(habitsOf(look));
  /** Jumping, landing, being hit, falling over and getting up (see acting.ts). */
  let acting = newActing();
  /** Knocked out and falling over: how long for, in seconds, and how fast they're dropping if it was in the air. Null when they aren't. */
  let out: { since: number; vy: number } | null = null;
  /** Whether they were sitting down, or something had them in the air, as they were last drawn. */
  let carried = false;
  const headAt = new THREE.Vector3();
  let hurt = 0;
  let shieldFlash = 0;
  let dance = 0;
  /** How much they're sprinting, 0 to 1, eased in and out. */
  let run = 0;
  /** How low they are for a slide, 0 to 1, eased in and out. */
  let low = 0;
  /** The dance emote they're doing (see dances.ts), when it started (page time, s), and when they next puff out a note. */
  let emote = 0;
  let emoteFrom = 0;
  let noteAt = 0;
  /** Since when they've stood still after winning (page time, s): after a moment they celebrate. */
  let wonAt = 0;
  /** How long since they were last posed, in seconds: Infinity when they never have been. */
  let unposed = Infinity;
  /** When they last swung their mallet (page time, s). */
  let swungAt = -Infinity;
  /** How far they are into reloading. */
  const reload = new ReloadClock();
  /** Below High, the still figure they're drawn as while they ride the giant pigeon. */
  let statue: THREE.Mesh | null = null;

  return {
    /** Which version of them is drawn (see detail.ts). */
    get detail() { return version; },
    set detail(next: Detail) {
      if (next === version) return;
      version = next;
      person.detail(next);
      chute.detail(next);
      stars.userData.detail(next);
    },
    reload,
    root,
    person,
    /** Poses them for this frame, `away` units from the view (far off, not in every frame). `won` is once they've won the round. True when they're dancing and it's time to puff out a music note. */
    show(at: Spot, view: PlayerView, dt: number, nearby: boolean, ground: number, grooving = false, simple = false, seat: Seat | null = null, away = 0, won = false): boolean {
      const down = view.down > 0;
      const clockNow = performance.now() / 1000;
      const doing = view.alive ? view.dance ?? 0 : 0;
      if (doing !== emote) {
        emote = doing;
        emoteFrom = noteAt = clockNow;
      }
      dance += ((grooving ? 1 : 0) - dance) * (1 - Math.exp(-4 * dt));
      run += ((view.alive && view.sprinting ? 1 : 0) - run) * (1 - Math.exp(-8 * dt));
      low += ((view.alive && view.sliding ? 1 : 0) - low) * (1 - Math.exp(-14 * dt));
      stepGait(gait, last ? at.x - last.x : 0, last ? at.z - last.z : 0, at.yaw, dt, Math.max(0.3, scale));
      last = { ...at };
      unposed += dt;
      const posing = unposed >= poseEvery(away) - dt / 2 || (simple && view.riding && !statue);
      if (posing) leanUnder(slope, at.x, at.y, at.z, at.yaw, unposed);
      // Under a parachute or in a bubble, or bobbing in the tsunami, they hang there. Nothing's recorded for that.
      const hanging = !seat && (view.gliding || !!view.caught || (view.washed !== 0 && at.y - ground > 0.3));
      carried = !!seat || view.riding || hanging || view.washed !== 0;
      // The winner celebrates, until they do anything else.
      const idle = won && !emote && !carried && !view.sliding && !view.firing && gait.speed < 0.5 && at.y - ground < 0.1 && clockNow - swungAt > SWING_LASTS;
      if (!idle) wonAt = clockNow;
      const cheered = clockNow - wonAt - CHEER_AFTER;
      const cheering = cheered > 0;
      stepActing(acting, { y: at.y, over: at.y - ground, speed: gait.speed, busy: carried || emote > 0 || cheering || view.sliding, down, help: view.helper ? view.help : 0 }, dt);
      hurt = Math.max(0, hurt - dt * 3);
      shieldFlash = Math.max(0, shieldFlash - dt * 2.5);
      // A springy grow or shrink that overshoots a little and wobbles to a stop.
      const size = view.alive ? SIZE_SCALE[sizeOf(view.size)] : 1;
      const step = Math.min(dt, 0.05);
      scaleSpeed += ((size - scale) * 90 - scaleSpeed * 9) * step;
      scale = Math.max(0.2, scale + scaleSpeed * step);
      body.scale.setScalar(scale);
      label.position.y = 2.35 * scale + 0.1 * (1 - scale);
      root.visible = true;
      raised = easeBump(raised, bumpUnder(at.x, at.y, at.z), dt);
      root.position.set(at.x, at.y + raised, at.z);
      root.rotation.y = at.yaw;
      // Washed along by the tsunami they bob and sway; dumped, they tumble about.
      // In a bubble they roll gently about.
      const tumble = view.washed === 2 ? 0.7 : view.washed === 1 || view.caught ? 0.25 : 0;
      root.rotation.x = 0;
      root.rotation.z = tumble * Math.sin(performance.now() / 1000 * (view.washed === 2 ? 9 : view.caught ? 2.6 : 4));
      if (seat) {
        // In a vehicle they sit where its seat is, and lean and tip with it.
        root.position.set(seat.x, seat.y, seat.z);
        root.rotation.set(seat.pitch, at.yaw, seat.roll);
      }
      stars.visible = down && isSat(acting);
      stars.rotation.y = clockNow * 3.4;
      if (posing) person.pose({
        gait, acting, pitch: down ? 0 : at.pitch, weapon: WEAPONS[view.weapon] ?? 'smg', airborne: hanging, hurt, dance,
        emote: emote ? danceMoves(emote, clockNow - emoteFrom) : cheering ? cheerMoves(cheered) : null, sprint: run, slide: low, slope, swing: swingAt(clockNow - swungAt), swung: clockNow - swungAt,
        wheel: seat ? seat.steer : null, sit: !!seat || view.riding, reload: view.alive ? reload.at(view.weapon, clockNow * 1000) : null, loaded: !view.ammo.some(([w, loaded]) => w === view.weapon && loaded <= 0),
      });
      // Everyone's second time comes after a different wait, so people far off aren't all posed in the same frame.
      if (posing) unposed = unposed === Infinity ? (poseEvery(away) * (look % 4)) / 4 : 0;
      if (stars.visible) {
        // Round their head, wherever that's got to.
        person.group.updateWorldMatrix(true, true);
        stars.position.copy(body.worldToLocal(person.group.getObjectByName('head')!.getWorldPosition(headAt)));
        stars.position.y -= AT.head[1];
      }
      const still = simple && view.riding;
      person.group.visible = true;
      if (still && !statue) body.add(statue = statueOf(person.group));
      if (!still && statue) {
        body.remove(statue);
        statue.geometry.dispose();
        statue = null;
      }
      person.group.visible = !still;
      chute.group.visible = view.gliding && !view.riding;
      label.visible = nearby;
      (glow.material as THREE.MeshBasicMaterial).opacity = shieldFlash * 0.45;
      const slimed = view.alive ? view.slimed ?? 0 : 0;
      const goo = slimed <= 0 ? 0 : isDripping(slimed) ? 0.5 : 0.1 + 0.07 * Math.sin(clockNow * 9);
      slimeCoat.visible = goo > 0;
      (slimeCoat.material as THREE.MeshBasicMaterial).opacity = goo;
      if (!emote || clockNow < noteAt) return false;
      noteAt = clockNow + NOTE_EVERY;
      return true;
    },
    /** Swings their mallet. */
    swing() {
      swungAt = performance.now() / 1000;
    },
    ouch(shielded: boolean) {
      hurt = 1;
      if (shielded) shieldFlash = 1;
    },
    /** Hit or knocked about: they flinch away from it, or go flying. `at` is where they really were (if not where they're drawn), and `wait` how much longer than usual until they're drawn leaving the ground, in seconds. */
    knock(blow: Blow, at: { x: number; z: number } | undefined, wait: number) {
      if (last) takeBlow(acting, blow, (at ?? last).x, (at ?? last).z, last.yaw, wait);
    },
    /** Whether they're drawn with something under their feet. */
    isStood(arena: Arena): boolean {
      return !!last && last.y - floorAt(arena, last.x, last.z, last.y + 0.5, true) < 0.06;
    },
    /** A rocket's just destroyed what they're drawn standing on. */
    letGo() {
      loseFooting(acting);
    },
    /** Knocked out: they fall over where they are. False if there's nothing to see, or they're sat down already. */
    knockOut(): boolean {
      if (!root.visible || !last || carried || acting.lying !== 'no') return false;
      out = { since: 0, vy: 0 };
      acting.out = true;
      return true;
    },
    get fallingOver() { return !!out; },
    /** Draws them falling over, dropping to the ground under them. Returns where they've ended up once they're gone, and null until then. */
    fallOver(view: PlayerView, dt: number, floor: (x: number, y: number, z: number) => number): Spot | null {
      if (!out || !last) return null;
      out.since += dt;
      if (out.since >= OUT_SECONDS) {
        const at = last;
        this.hide();
        return at;
      }
      const ground = floor(last.x, last.y, last.z);
      out.vy -= GRAVITY * dt;
      const y = Math.max(ground, last.y + out.vy * dt);
      if (y <= ground) out.vy = 0;
      this.show({ ...last, y }, { ...view, alive: false, down: 0, gliding: false, riding: false, caught: null, washed: 0 }, dt, false, ground);
      return null;
    },
    hide() {
      root.visible = false;
      last = null;
      out = null;
      acting = newActing();
    },
  };
}

/** Whether someone slimed, with this many seconds of protection left, is still dripping green. */
const isDripping = (slimed: number) => slimed > SLIME_AGAIN - SLIME_DRIP;

/** How many music notes can float about at once, and how long each lasts, in seconds. */
const NOTE_POOL = 40;
const NOTE_LASTS = 1.3;
/** Someone dancing near you puffs out a note this often, in seconds, on top of the burst as they start. */
const NOTE_EVERY = 0.5;
/** How brightly the music notes shine with bloom on: brighter than white, so they glow softly. */
const NOTE_GLOW = 3;

/** The colors of a gnome's confetti. */
const CONFETTI = [0xff3b6b, 0xffd23b, 0x3bd16f, 0x3b9dff, 0xb86bff, 0xff8a3b];
/** The colors of a ghost's gift's confetti as it pops open: its purple and gold. */
const GIFT_CONFETTI = [0xc77dff, 0x9d4edd, 0xffd34f, 0xffe98a];
/** The candy colors of the sparkles that trail behind someone in a sugar rush. */
const CANDY = [0xff6fb5, 0x7ee8fa, 0xfff275, 0xb5ff7a, 0xffa3e0];
/** How many candy sparkles a second trail behind someone in a sugar rush. */
const CANDY_RATE = 30;

/** The versions to draw a crowd in, by where each one is and the version it's in now (see `crowdDetail`). `cost` is what one takes, shadow and all. */
type CrowdDetail = (spots: readonly { x: number; y: number; z: number }[], cost: (version: Detail) => number, was: readonly (Detail | undefined)[]) => Detail[];
/** The version to draw something `size` times as big as a person, at (x, y, z) and in this version now (see `bigDetailAt`). */
type BigDetail = (x: number, y: number, z: number, size: number, was: Detail | undefined) => Detail;
/** How big the big things are, against a person: their bits show from this many times as far. */
const BIG = { squatch: 2.2, animal: 1.3, pigeon: 5, ride: 7, ufo: 8, ship: 8, chest: 1, ball: 1, disco: 6, kraken: 8, wave: 6, vehicle: 1.4 };
/** The ornaments near you are worked out again once you've gone this far. */
const GNOME_STEP = 1.5;

/**
 * The Suburbs' garden gnomes: every ornament on the lawns, drawn all at once, and the ones that
 * have come alive, waddling about. One shape each, so they're cheap to draw on phones.
 */
function createGnomes(scene: THREE.Scene, arena: Arena) {
  const material = litMaterial({ vertexColors: true, roughness: 0.55 });
  const place = new THREE.Object3D();
  const ornaments = createCrowd(scene, createGnomeGeometry, material, arena.gnomes.length + MOST_GNOME_PROPS);
  const live = createCrowd(scene, createGnomeGeometry, material, GNOME_COUNT[1], { shadow: true });
  const hidden = new Set<number>();
  const walks = new Map<number, { x: number; z: number; stride: number; pace: number; version?: Detail; /** How it stands once it's frozen. */ rest?: Rest }>();
  /** Where the ornaments near you were last worked out from, and the versions they were drawn in. */
  let from: { x: number; z: number } | null = null;
  let versions = new Map<string, Detail>();
  /** Who was disguised as one then, and the best version there was. */
  let faked = '';
  return {
    /** Takes these off their spots for good: a rocket's destroyed them. */
    remove(spots: readonly number[]) {
      for (const i of spots) hidden.add(i);
      from = null;
    },
    /**
     * Draws the ornaments within GNOME_SHOW of (x, z), except at these spots, whose gnomes came
     * alive, and anyone disguised as one. It only works them out again once you've moved a few steps,
     * or someone hides.
     */
    ornaments(x: number, z: number, woke: readonly number[], fakes: readonly Prop[], detail: CrowdDetail, best: Detail) {
      const key = `${best}/${fakes.map((f) => f.id).join()}`;
      let changed = key !== faked;
      faked = key;
      for (const i of woke) {
        if (hidden.has(i)) continue;
        hidden.add(i);
        changed = true;
      }
      if (!changed && from && Math.hypot(x - from.x, z - from.z) < (best === 'simple' ? 4 : GNOME_STEP)) return;
      from = { x, z };
      const near: { name: string; x: number; y: number; z: number; yaw: number; up: Rest['up'] }[] = [];
      arena.gnomes.forEach((g, i) => {
        if (hidden.has(i) || Math.hypot(g.x - x, g.z - z) > GNOME_SHOW + 4) return;
        near.push({ name: `lawn ${i}`, x: g.x, z: g.z, yaw: g.yaw, ...drawnRest(arena, 'gnome', g.x, g.z) });
      });
      // Anyone disguised as one, just the same.
      for (const f of fakes.slice(0, MOST_GNOME_PROPS)) {
        if (Math.hypot(f.x - x, f.z - z) > GNOME_SHOW + 4) continue;
        const grounded = f.y - groundAt(arena, f.x, f.z) < 0.1;
        near.push({ name: `fake ${f.id}`, x: f.x, y: f.y + (grounded ? raiseFor(arena, 'gnome', f.x, f.z) : 0), z: f.z, yaw: f.yaw, up: f.up ?? UPRIGHT });
      }
      const picked = detail(near, ornaments.cost, near.map((g) => versions.get(g.name)));
      versions = new Map(near.map((g, i) => [g.name, picked[i]!]));
      ornaments.start();
      near.forEach((g, i) => {
        place.position.set(g.x, g.y, g.z);
        turnOn(place, g, g.yaw);
        place.updateMatrix();
        ornaments.put(picked[i]!, place.matrix);
      });
      ornaments.done();
    },
    /** Draws the live gnomes: waddling with a side to side rock, wiggling as they wake, or stock still once frozen. */
    draw(gnomes: Map<number, Spot & { mode: number }>, dt: number, time: number, detail: CrowdDetail) {
      const all = [...gnomes].slice(0, GNOME_COUNT[1]);
      const picked = detail(all.map(([, at]) => at), live.cost, all.map(([id]) => walks.get(id)?.version));
      live.start();
      for (const [i, [id, at]] of all.entries()) {
        const walk: NonNullable<ReturnType<typeof walks.get>> = walks.get(id) ?? { x: at.x, z: at.z, stride: 0, pace: 0 };
        walk.version = picked[i];
        const moved = Math.hypot(at.x - walk.x, at.z - walk.z);
        if (at.mode !== 2 || moved > 0) walk.rest = undefined;
        walk.stride += moved;
        walk.pace += ((moved / Math.max(dt, 0.001) > 0.5 ? 1 : 0) - walk.pace) * (1 - Math.exp(-8 * dt));
        walk.x = at.x;
        walk.z = at.z;
        walks.set(id, walk);
        const rock = at.mode === 2 ? 0 : at.mode === 0 ? Math.sin(time * 28) * 0.12 : Math.sin(walk.stride * 5) * 0.28 * walk.pace;
        const bob = at.mode === 1 ? Math.abs(Math.sin(walk.stride * 5)) * 0.08 * walk.pace : 0;
        // Frozen on the ground, it stands like any other lawn ornament.
        if (at.mode === 2 && at.y - groundAt(arena, at.x, at.z) < 0.1) {
          walk.rest ??= drawnRest(arena, 'gnome', at.x, at.z);
          place.position.set(at.x, walk.rest.y, at.z);
          turnOn(place, walk.rest, at.yaw);
        } else {
          place.position.set(at.x, at.y + bob + bumpBelow(at.x, at.y, at.z), at.z);
          place.rotation.set(0, at.yaw, rock, 'YXZ');
        }
        place.updateMatrix();
        live.put(picked[i]!, place.matrix);
      }
      for (const id of walks.keys()) if (!gnomes.has(id)) walks.delete(id);
      live.done();
    },
  };
}

/**
 * The bubble gun's bubbles: little ones wobbling through the air, and big ones round people and
 * aliens. A new one swells up with a bounce, and they all quiver as they go.
 */
function createBubbles(scene: THREE.Scene) {
  const live = new Map<string, { mesh: THREE.Mesh; since: number }>();
  const spare: THREE.Mesh[] = [];
  return {
    /** Draws these, and takes away the rest. Each is known by its `key`, and is this big from its middle to its edge. */
    draw(bubbles: readonly { key: string; x: number; y: number; z: number; size: number }[], time: number, dark: number) {
      const seen = new Set<string>();
      for (const { key, x, y, z, size } of bubbles) {
        seen.add(key);
        let b = live.get(key);
        if (!b) {
          const mesh = spare.pop() ?? createBubble();
          if (!mesh.parent) scene.add(mesh);
          mesh.visible = true;
          b = { mesh, since: time };
          live.set(key, b);
        }
        const age = time - b.since;
        const grown = 1 - Math.exp(-9 * age) * Math.cos(age * 16) * 0.75;
        const quiver = 0.035 + 0.12 * Math.exp(-3 * age);
        b.mesh.position.set(x, y, z);
        b.mesh.rotation.y = time * 0.4;
        b.mesh.scale.set(
          size * grown * (1 + quiver * Math.sin(time * 7 + b.since * 9)), size * grown * (1 + quiver * Math.sin(time * 7 + b.since * 9 + 2.1)),
          size * grown * (1 + quiver * Math.sin(time * 7 + b.since * 9 + 4.2)),
        );
      }
      if (live.size > 0) swirlSoap(time, dark);
      for (const [key, b] of live) {
        if (seen.has(key)) continue;
        b.mesh.visible = false;
        spare.push(b.mesh);
        live.delete(key);
      }
    },
  };
}

/** The colors of the droplets a bubble bursts into. */
const SOAP_DROPS = [0xffffff, 0xbdf3ff, 0xffc9ec, 0xfff3b0, 0xc9ffe0];

/** At night a muzzle flash is this much bigger again, and its light (with \`fireLights\`) this much brighter again. */
const NIGHT_FLASH = 0.8;
const NIGHT_FLASH_LIGHT = 1;

/** The light on the gun in your hands at night: a cool moonlit blue. */
const NIGHT_HAND = new THREE.Color(0x9fb2e8);

/** Short-lived bright things: tracers, flashes, fire, smoke, and sparks. */
function createEffects(scene: THREE.Scene) {
  const up = new THREE.Vector3(0, 1, 0);
  const tracers = Array.from({ length: 48 }, () => {
    const mesh = new THREE.Mesh(
      new THREE.CylinderGeometry(1, 1, 1, 5).translate(0, 0.5, 0),
      new THREE.MeshBasicMaterial({ color: 0xfff1a8, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }),
    );
    mesh.visible = false;
    scene.add(mesh);
    return { mesh, left: 0, lasts: 1 };
  });
  let nextTracer = 0;

  const flashes = Array.from({ length: 6 }, () => {
    const mesh = new THREE.Mesh(
      new THREE.SphereGeometry(1, 16, 10),
      new THREE.MeshBasicMaterial({ color: 0xffb347, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }),
    );
    mesh.visible = false;
    scene.add(mesh);
    return { mesh, left: 0 };
  });
  let nextFlash = 0;
  /**
   * With bloom on (High), flashes, fire and tracers are this many times brighter than white, so
   * they glow. Without it they'd only look washed out, so they're plain.
   */
  const GLOW = 4;
  let glow = 1;
  /** How dark the Forest's night is, 0 to 1: muzzle flashes are bigger and brighter in the dark. */
  let dark = 0;
  /**
   * The \`fireLights\` step: real lights for muzzle flashes and blasts, all made at once and
   * switched off between flashes. The number of lights only changes when the quality does, so
   * the graphics card never has to rebuild its shaders mid-fight.
   */
  const lights: { light: THREE.PointLight; left: number; lasts: number; peak: number }[] = [];
  let lightsOn = false;
  let nextLight = 0;
  function glowAt(x: number, y: number, z: number, peak: number, reach: number, lasts: number, color = 0xffa040) {
    if (!lightsOn) return;
    const l = lights[nextLight++ % lights.length]!;
    l.light.position.set(x, y, z);
    l.light.color.set(color);
    l.light.distance = reach;
    l.peak = peak;
    l.light.intensity = peak;
    l.left = l.lasts = lasts;
  }

  interface Bit { x: number; y: number; z: number; vx: number; vy: number; vz: number; left: number; lasts: number; size: number; grow: number; fall: number; color: THREE.Color }
  const POOL = 700;
  const make = (blending: THREE.Blending, opacity: number) => {
    const mesh = new THREE.InstancedMesh(
      new THREE.IcosahedronGeometry(1, 0),
      new THREE.MeshBasicMaterial({ transparent: true, opacity, blending, depthWrite: false }),
      POOL,
    );
    mesh.frustumCulled = false;
    mesh.count = 0;
    mesh.setColorAt(0, new THREE.Color());
    scene.add(mesh);
    return { mesh, bits: [] as Bit[] };
  };
  const fire = make(THREE.AdditiveBlending, 0.85);
  const smoke = make(THREE.NormalBlending, 0.45);
  const paper = make(THREE.NormalBlending, 1);
  const spot = new THREE.Object3D();

  function add(into: typeof fire, bit: Omit<Bit, 'color' | 'lasts'> & { color: number }) {
    if (into.bits.length >= POOL) into.bits.shift();
    into.bits.push({ ...bit, lasts: bit.left, color: new THREE.Color(bit.color) });
  }
  function step(into: typeof fire, dt: number) {
    into.bits = into.bits.filter((b) => (b.left -= dt) > 0);
    into.bits.forEach((b, i) => {
      b.vy -= b.fall * dt;
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.z += b.vz * dt;
      const t = b.left / b.lasts;
      spot.position.set(b.x, b.y, b.z);
      spot.scale.setScalar(Math.max(0.01, b.size * (1 + b.grow * (1 - t)) * (into === fire ? Math.min(1, t * 2.5) : 1)));
      spot.rotation.set(b.left * 5, b.left * 3, 0);
      spot.updateMatrix();
      into.mesh.setMatrixAt(i, spot.matrix);
      into.mesh.setColorAt(i, b.color);
    });
    into.mesh.count = into.bits.length;
    into.mesh.instanceMatrix.needsUpdate = true;
    if (into.mesh.instanceColor) into.mesh.instanceColor.needsUpdate = true;
  }

  // Music notes, drawn as little sprites that float up and fade, over someone dancing.
  const noteTextures = ['♪', '♫'].map((symbol) => {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 64;
    const g = canvas.getContext('2d')!;
    g.font = '700 54px sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.lineWidth = 8;
    g.strokeStyle = '#04182a';
    g.strokeText(symbol, 32, 34);
    g.fillStyle = '#ffffff';
    g.fillText(symbol, 32, 34);
    return new THREE.CanvasTexture(canvas);
  });
  const notes = Array.from({ length: NOTE_POOL }, (_, i) => {
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: noteTextures[i % 2]!, transparent: true, depthWrite: false }));
    sprite.visible = false;
    sprite.scale.setScalar(0.45);
    scene.add(sprite);
    return { sprite, vx: 0, vy: 0, vz: 0, left: 0, wobble: 0 };
  });
  let nextNote = 0;

  const ball = () => (Math.random() - 0.5) * 2;
  return {
    /** Music notes in bright colors, floating up from over someone's head as they dance. */
    notes(x: number, y: number, z: number, count: number) {
      for (let i = 0; i < count; i++) {
        const n = notes[nextNote++ % notes.length]!;
        n.sprite.position.set(x + ball() * 0.4, y + Math.random() * 0.3, z + ball() * 0.4);
        n.vx = ball() * 0.9;
        n.vy = 1.2 + Math.random() * 0.8;
        n.vz = ball() * 0.9;
        n.left = NOTE_LASTS;
        n.wobble = Math.random() * 6;
        n.sprite.material.color.set(CONFETTI[Math.floor(Math.random() * CONFETTI.length)]!).multiplyScalar(glow > 1 ? NOTE_GLOW : 1);
        n.sprite.visible = true;
      }
    },
    tracer(from: THREE.Vector3, to: THREE.Vector3, width = 0.03, lasts = 0.08, color = 0xfff1a8) {
      const t = tracers[nextTracer++ % tracers.length]!;
      const dir = to.clone().sub(from);
      const length = dir.length();
      if (length < 0.1) return;
      t.mesh.position.copy(from);
      t.mesh.quaternion.setFromUnitVectors(up, dir.normalize());
      t.mesh.scale.set(width, length, width);
      (t.mesh.material as THREE.MeshBasicMaterial).color.set(color).multiplyScalar(glow);
      t.mesh.visible = true;
      t.left = t.lasts = lasts;
    },
    flash(at: THREE.Vector3, size: number) {
      const f = flashes[nextFlash++ % flashes.length]!;
      f.mesh.position.copy(at);
      f.mesh.scale.setScalar(size * (1 + NIGHT_FLASH * dark));
      f.mesh.visible = true;
      f.left = 0.06;
      glowAt(at.x, at.y, at.z, 18 * (1 + NIGHT_FLASH_LIGHT * dark), 10 * (1 + 0.5 * dark), 0.07 + 0.04 * dark);
    },
    /** How dark it is, 0 (day) to 1 (the Forest's night). */
    setNight(level: number) {
      dark = level;
    },
    /** A ball of fire and smoke. */
    boom(x: number, y: number, z: number) {
      for (let i = 0; i < 46; i++) {
        const speed = 4 + Math.random() * 9;
        const [dx, dy, dz] = [ball(), ball() * 0.6 + 0.5, ball()];
        const length = Math.hypot(dx, dy, dz) || 1;
        add(fire, {
          x, y, z, vx: (dx / length) * speed, vy: (dy / length) * speed, vz: (dz / length) * speed,
          left: 0.35 + Math.random() * 0.35, size: 0.5 + Math.random() * 0.6, grow: 1.5, fall: 4,
          color: [0xffd34f, 0xff8a2a, 0xff5a1f][i % 3]!,
        });
      }
      for (let i = 0; i < 22; i++) {
        add(smoke, {
          x: x + ball(), y: y + Math.random(), z: z + ball(), vx: ball() * 2.5, vy: 1.5 + Math.random() * 2.5, vz: ball() * 2.5,
          left: 1.2 + Math.random() * 0.9, size: 0.9 + Math.random() * 0.7, grow: 2.2, fall: -0.5, color: 0x5c5c5c,
        });
      }
      const f = flashes[nextFlash++ % flashes.length]!;
      f.mesh.position.set(x, y, z);
      f.mesh.scale.setScalar(BLAST_RADIUS * 0.6);
      f.mesh.visible = true;
      f.left = 0.12;
      glowAt(x, y + 1, z, 260, BLAST_RADIUS * 6, 0.45, 0xff8a2a);
    },
    /** Fire from a flamethrower nozzle. */
    flame(from: THREE.Vector3, dir: THREE.Vector3, count: number) {
      for (let i = 0; i < count; i++) {
        const speed = 28 + Math.random() * 7;
        add(fire, {
          x: from.x, y: from.y, z: from.z,
          vx: (dir.x + ball() * 0.16) * speed, vy: (dir.y + ball() * 0.16) * speed + 0.8, vz: (dir.z + ball() * 0.16) * speed,
          left: 0.5 + Math.random() * 0.15, size: 0.2 + Math.random() * 0.14, grow: 6, fall: -2,
          color: [0xffe08a, 0xff9a2e, 0xff5a1f, 0xffc24f][i % 4]!,
        });
      }
    },
    /** A light puff of dust kicked up at someone's feet as they sprint. */
    dust(x: number, y: number, z: number) {
      for (let i = 0; i < 2; i++) {
        add(smoke, {
          x: x + ball() * 0.3, y: y + 0.08, z: z + ball() * 0.3, vx: ball() * 0.6, vy: 0.3 + Math.random() * 0.3, vz: ball() * 0.6,
          left: 0.45 + Math.random() * 0.2, size: 0.16, grow: 2.2, fall: 0, color: 0xc8b48c,
        });
      }
    },
    /** A gray wisp from a battered vehicle, or with more of them, the puff as it breaks down. */
    smoke(x: number, y: number, z: number, count = 1) {
      for (let i = 0; i < count; i++) {
        const wide = count > 1 ? 1 : 0.15;
        add(smoke, {
          x: x + ball() * wide, y: y + Math.random() * wide, z: z + ball() * wide, vx: ball() * (0.3 + wide), vy: 1 + Math.random() * 1.6, vz: ball() * (0.3 + wide),
          left: 0.8 + Math.random() * 0.7, size: 0.2 + wide * 0.45, grow: 2.2, fall: -0.4, color: [0x4a4a4e, 0x6d6d72, 0x8f8f95][i % 3]!,
        });
      }
    },
    /** A soap bubble wobbling up out of the bathtub. */
    suds(x: number, y: number, z: number) {
      add(smoke, {
        x, y, z, vx: ball() * 0.7, vy: 0.7 + Math.random() * 0.9, vz: ball() * 0.7, left: 1.2 + Math.random() * 1.1, size: 0.07 + Math.random() * 0.13, grow: 0.5,
        fall: -0.25, color: [0xffffff, 0xd9f4ff, 0xffe3f6, 0xe4fff1][Math.floor(Math.random() * 4)]!,
      });
    },
    /** A trail behind a rocket. */
    puff(x: number, y: number, z: number) {
      add(smoke, { x, y, z, vx: ball() * 0.4, vy: 0.4, vz: ball() * 0.4, left: 0.8, size: 0.25, grow: 3, fall: 0, color: 0xc9c9c9 });
      add(fire, { x, y, z, vx: 0, vy: 0, vz: 0, left: 0.08, size: 0.2, grow: 0, fall: 0, color: 0xffb347 });
    },
    /** A little puff of fur where a shot bounces off the sasquatch, to show it did nothing. */
    fluff(x: number, y: number, z: number) {
      for (let i = 0; i < 4; i++) {
        add(smoke, {
          x, y, z, vx: ball() * 1.2, vy: 0.6 + Math.random(), vz: ball() * 1.2, left: 0.5 + Math.random() * 0.3, size: 0.18, grow: 1.4,
          fall: 0, color: 0xc9b39a,
        });
      }
      this.sparks(x, y, z, 0x8a5a30, 3, 3);
    },
    /** Gray and white feathers drifting down, where the giant pigeon is hit or panics. */
    feathers(x: number, y: number, z: number, count: number, spread = 1) {
      for (let i = 0; i < count; i++) {
        add(smoke, {
          x: x + ball() * spread, y: y + ball() * spread, z: z + ball() * spread, vx: ball() * 2.5, vy: 0.5 + Math.random() * 1.5,
          vz: ball() * 2.5, left: 1 + Math.random() * 0.8, size: 0.16 + Math.random() * 0.12, grow: 0.3, fall: 1.2,
          color: [0xf4f4f4, 0xb9c0cf, 0x8b95aa][i % 3]!,
        });
      }
    },
    /** A soft puff with a few bright bits in it, as someone turns into something or back. */
    costume(x: number, y: number, z: number) {
      for (let i = 0; i < 16; i++) {
        const a = (i / 16) * Math.PI * 2;
        add(smoke, {
          x: x + Math.sin(a) * 0.35, y: y + 0.3 + Math.random() * 1.1, z: z + Math.cos(a) * 0.35, vx: Math.sin(a) * 1.8, vy: 0.3 + Math.random() * 0.7, vz: Math.cos(a) * 1.8,
          left: 0.45 + Math.random() * 0.3, size: 0.32 + Math.random() * 0.2, grow: 1.3, fall: -0.2, color: 0xf1ece0,
        });
      }
      for (let i = 0; i < 12; i++) {
        add(paper, {
          x, y: y + 0.8, z, vx: ball() * 2.6, vy: 1.5 + Math.random() * 2.2, vz: ball() * 2.6, left: 0.6 + Math.random() * 0.4,
          size: 0.04 + Math.random() * 0.03, grow: 0, fall: 6, color: COSTUME_BITS[i % COSTUME_BITS.length]!,
        });
      }
    },
    /** A burst of bright paper confetti, fluttering down, where a garden gnome pops or a ghost's gift opens. */
    confetti(x: number, y: number, z: number, colors = CONFETTI) {
      for (let i = 0; i < 36; i++) {
        add(paper, {
          x, y: y + 0.5, z, vx: ball() * 3.5, vy: 2.5 + Math.random() * 4, vz: ball() * 3.5, left: 1 + Math.random() * 0.7,
          size: 0.05 + Math.random() * 0.04, grow: 0, fall: 5, color: colors[i % colors.length]!,
        });
      }
      this.sparks(x, y + 0.5, z, 0xffffff, 10, 5);
    },
    /** One candy-colored sparkle, drifting up and fading behind someone in a sugar rush. */
    candy(x: number, y: number, z: number) {
      add(fire, {
        x: x + ball() * 0.35, y: y + Math.random() * 1.4, z: z + ball() * 0.35, vx: ball() * 0.5, vy: 0.4 + Math.random() * 0.6, vz: ball() * 0.5,
        left: 0.5 + Math.random() * 0.3, size: 0.05 + Math.random() * 0.05, grow: 0, fall: -0.5, color: CANDY[Math.floor(Math.random() * CANDY.length)]!,
      });
    },
    /** An egg popping: a small flash, bits of shell and yolk flying out, and a puff of smoke. */
    eggPop(x: number, y: number, z: number) {
      for (let i = 0; i < 24; i++) {
        add(paper, {
          x, y: y + 0.2, z, vx: ball() * 5, vy: 2 + Math.random() * 5, vz: ball() * 5, left: 0.6 + Math.random() * 0.5,
          size: 0.05 + Math.random() * 0.05, grow: 0, fall: 14, color: [0xfff3dc, 0xffd23b, 0xffffff][i % 3]!,
        });
      }
      for (let i = 0; i < 8; i++) {
        add(smoke, {
          x: x + ball() * 0.4, y: y + 0.3, z: z + ball() * 0.4, vx: ball() * 1.5, vy: 1 + Math.random() * 1.5, vz: ball() * 1.5,
          left: 0.7 + Math.random() * 0.4, size: 0.35 + Math.random() * 0.25, grow: 2, fall: -0.3, color: 0xeeeeee,
        });
      }
      this.sparks(x, y + 0.3, z, 0xffd23b, 12, 6);
      const f = flashes[nextFlash++ % flashes.length]!;
      f.mesh.position.set(x, y + 0.3, z);
      f.mesh.scale.setScalar(EGG_BLAST * 0.5);
      f.mesh.visible = true;
      f.left = 0.1;
    },
    /** Spray where a cannonball lands: white water and sand thrown up, on top of its blast. */
    splash(x: number, y: number, z: number) {
      for (let i = 0; i < 26; i++) {
        const speed = 3 + Math.random() * 5;
        add(smoke, {
          x: x + ball() * 0.8, y: y + 0.2, z: z + ball() * 0.8, vx: ball() * speed * 0.5, vy: 6 + Math.random() * 7, vz: ball() * speed * 0.5,
          left: 0.7 + Math.random() * 0.5, size: 0.25 + Math.random() * 0.25, grow: 1.2, fall: 14,
          color: [0xffffff, 0xd8f3ff, 0xe8d8a8][i % 3]!,
        });
      }
    },
    /** A puff of gray smoke and a flash from a cannon's mouth. */
    cannonSmoke(x: number, y: number, z: number, outX: number, outZ: number) {
      for (let i = 0; i < 12; i++) {
        add(smoke, {
          x, y, z, vx: outX * (3 + Math.random() * 3) + ball(), vy: 0.6 + Math.random(), vz: outZ * (3 + Math.random() * 3) + ball(),
          left: 1.2 + Math.random() * 0.8, size: 0.8 + Math.random() * 0.6, grow: 2.5, fall: -0.3, color: 0xd6d6d6,
        });
      }
      const f = flashes[nextFlash++ % flashes.length]!;
      f.mesh.position.set(x, y, z);
      f.mesh.scale.setScalar(1.4);
      f.mesh.visible = true;
      f.left = 0.08;
    },
    /** A bubble bursting: droplets flung out from all over its skin, more of them the bigger it was. */
    bubblePop(x: number, y: number, z: number, size: number) {
      const count = size > 1 ? 46 : 10;
      for (let i = 0; i < count; i++) {
        const [dx, dy, dz] = [ball(), ball(), ball()];
        const length = Math.hypot(dx, dy, dz) || 1;
        const speed = (1.5 + Math.random() * 3) * Math.sqrt(size);
        add(i % 3 ? paper : fire, {
          x: x + (dx / length) * size, y: y + (dy / length) * size, z: z + (dz / length) * size,
          vx: (dx / length) * speed, vy: (dy / length) * speed + 0.8, vz: (dz / length) * speed,
          left: 0.35 + Math.random() * 0.4, size: (0.03 + Math.random() * 0.05) * Math.min(1.6, size + 0.4), grow: 0, fall: 9, color: SOAP_DROPS[i % SOAP_DROPS.length]!,
        });
      }
    },
    /** Sparks where a shot lands, or a cloud in someone's color when they're knocked out. */
    sparks(x: number, y: number, z: number, color: number, count: number, speed = 5) {
      for (let i = 0; i < count; i++) {
        add(fire, {
          x, y, z, vx: ball() * speed, vy: Math.random() * speed, vz: ball() * speed,
          left: 0.25 + Math.random() * 0.25, size: 0.06 + Math.random() * 0.08, grow: 0, fall: 18, color,
        });
      }
    },
    poof(x: number, y: number, z: number, color: string) {
      for (let i = 0; i < 26; i++) {
        add(smoke, {
          x: x + ball() * 0.5, y: y + Math.random() * 1.8, z: z + ball() * 0.5, vx: ball() * 3, vy: Math.random() * 3, vz: ball() * 3,
          left: 0.9 + Math.random() * 0.5, size: 0.4 + Math.random() * 0.3, grow: 1.6, fall: 1,
          color: new THREE.Color(color).lerp(new THREE.Color(0xffffff), 0.35).getHex(),
        });
      }
      this.sparks(x, y + 1, z, 0xfff3a0, 24, 7);
    },
    update(dt: number) {
      for (const t of tracers) {
        if (!t.mesh.visible) continue;
        t.left -= dt;
        t.mesh.visible = t.left > 0;
        (t.mesh.material as THREE.MeshBasicMaterial).opacity = Math.max(0, t.left / t.lasts);
      }
      for (const f of flashes) {
        if (!f.mesh.visible) continue;
        f.left -= dt;
        f.mesh.visible = f.left > 0;
        (f.mesh.material as THREE.MeshBasicMaterial).opacity = Math.max(0, f.left / 0.06);
      }
      for (const l of lights) {
        if (l.left <= 0) continue;
        l.left -= dt;
        l.light.intensity = l.left > 0 ? l.peak * (l.left / l.lasts) ** 2 : 0;
      }
      step(fire, dt);
      step(smoke, dt);
      step(paper, dt);
      for (const n of notes) {
        if (!n.sprite.visible) continue;
        n.left -= dt;
        n.sprite.visible = n.left > 0;
        n.wobble += dt * 6;
        n.sprite.position.x += (n.vx + Math.sin(n.wobble) * 0.6) * dt;
        n.sprite.position.y += n.vy * dt;
        n.sprite.position.z += n.vz * dt;
        n.sprite.material.opacity = Math.min(1, (n.left / NOTE_LASTS) * 2);
      }
    },
    /** A short flash of real light, such as from your own gun. */
    glow: glowAt,
    /** Whether bright things glow (bloom is on) and whether fire lights things up. */
    setDetail(bright: boolean, firelight: boolean) {
      glow = bright ? GLOW : 1;
      for (const f of flashes) (f.mesh.material as THREE.MeshBasicMaterial).color.set(0xffb347).multiplyScalar(glow);
      (fire.mesh.material as THREE.MeshBasicMaterial).color.setScalar(glow);
      if (firelight && lights.length === 0) {
        for (let i = 0; i < 4; i++) {
          const light = new THREE.PointLight(0xffa040, 0, 14, 2);
          scene.add(light);
          lights.push({ light, left: 0, lasts: 1, peak: 0 });
        }
      }
      lightsOn = firelight;
      for (const l of lights) {
        l.light.visible = firelight;
        l.left = 0;
        l.light.intensity = 0;
      }
    },
  };
}

/** An alien, with a little health bar over its head that always faces you. */
function createAlienActor(scene: THREE.Scene) {
  const root = new THREE.Group();
  const alien = createAlien();
  root.add(alien.group);
  const bar = new THREE.Group();
  const back = new THREE.Mesh(
    new THREE.PlaneGeometry(0.8, 0.12),
    new THREE.MeshBasicMaterial({ color: 0x10200c, transparent: true, opacity: 0.65, depthWrite: false }),
  );
  const fill = new THREE.Mesh(new THREE.PlaneGeometry(0.76, 0.08).translate(0.38, 0, 0), new THREE.MeshBasicMaterial({ color: 0x7dff6a }));
  fill.position.set(-0.38, 0, 0.002);
  bar.add(back, fill);
  scene.add(root, bar);
  let last: { x: number; z: number } | null = null;
  let stride = 0;
  let pace = 0;
  let hurt = 0;
  let raised = 0;
  const hide = () => {
    root.visible = bar.visible = false;
    last = null;
  };
  hide();
  let version: Detail = 'simple';
  return {
    root,
    alien,
    get version() { return version; },
    detail(next: Detail) {
      version = next;
      alien.detail(next);
    },
    show(at: Spot, hp: number, floating: boolean, dt: number, time: number, camera: THREE.Camera, nearby: boolean) {
      const moved = last ? Math.hypot(at.x - last.x, at.z - last.z) : 0;
      last = { x: at.x, z: at.z };
      stride += moved;
      pace += ((moved / Math.max(dt, 0.001) > 1 ? 1 : 0) - pace) * (1 - Math.exp(-10 * dt));
      hurt = Math.max(0, hurt - dt * 3);
      root.visible = true;
      raised = easeBump(raised, bumpUnder(at.x, at.y, at.z), dt);
      root.position.set(at.x, at.y + raised, at.z);
      root.rotation.set(0, at.yaw, hurt * 0.15 * Math.sin(hurt * 20));
      alien.pose({ stride, pace, hp: hp / ALIEN_HP, floating, time });
      bar.visible = nearby;
      bar.position.set(at.x, at.y + ALIEN_HEIGHT + 0.35, at.z);
      bar.quaternion.copy(camera.quaternion);
      fill.scale.x = Math.max(0.001, hp / ALIEN_HP);
    },
    ouch() {
      hurt = 1;
    },
    hide,
  };
}

/** The sasquatch, lumbering about, swiping, and flinching when shots bounce off it. */
function createSquatchActor(scene: THREE.Scene) {
  const root = new THREE.Group();
  const model = createSasquatch();
  root.add(model.group);
  root.visible = false;
  scene.add(root);
  let last: { x: number; z: number } | null = null;
  let stride = 0;
  let pace = 0;
  let swipe = 0;
  let flinch = 0;
  let roar = 0;
  let raised = 0;
  let version: Detail = 'simple';
  return {
    root,
    show(at: Spot, roaring: boolean, dt: number, time: number, detail: BigDetail) {
      version = detail(at.x, at.y + 2, at.z, BIG.squatch, version);
      model.detail(version);
      const moved = last ? Math.hypot(at.x - last.x, at.z - last.z) : 0;
      last = { x: at.x, z: at.z };
      stride += moved;
      pace += ((moved / Math.max(dt, 0.001) > 1 ? 1 : 0) - pace) * (1 - Math.exp(-6 * dt));
      swipe = Math.max(0, swipe - dt * 2.8);
      flinch = Math.max(0, flinch - dt * 4);
      roar += ((roaring ? 1 : 0) - roar) * (1 - Math.exp(-5 * dt));
      root.visible = true;
      raised = easeBump(raised, bumpUnder(at.x, at.y, at.z, 0.4), dt);
      root.position.set(at.x, at.y + raised, at.z);
      root.rotation.set(0, at.yaw, flinch * 0.06 * Math.sin(flinch * 25));
      model.pose({ stride, pace, swipe, roar, time });
    },
    swipe() {
      swipe = 1;
    },
    flinch() {
      flinch = 1;
    },
    /** Its eyes glow in the dark, as much as it's dark (0 to 1). */
    eyes(dark: number) {
      model.eyes(dark);
    },
    hide() {
      root.visible = false;
      last = null;
    },
  };
}

/**
 * The Forest's magic mushroom ring: big bouncy caps and small ones to eat, popping up with an
 * overshoot, wobbling when someone bounces, regrowing, and shrinking back into the ground.
 */
function createMushroomRing(scene: THREE.Scene, arena: Arena) {
  const root = new THREE.Group();
  scene.add(root);
  const models = new Map<number, ReturnType<typeof createMushroom> & { big: boolean; squash: number; back: number; there: boolean; rest: Rest }>();
  /** A springy pop: overshoots past full size, then settles. */
  const pop = (t: number) => (t >= 1 ? 1 : t <= 0 ? 0 : 1 + 2.2 * (t - 1) ** 3 + 1.2 * (t - 1) ** 2);
  return {
    /** Draws them, `grown` how far up the ring is (see grownAt), glowing more in the dark. `detail` is the version to draw one as, this far from (x, z). */
    show(shrooms: State['shrooms'], grown: number, dark: number, dt: number, time: number, viewer: { x: number; z: number }, detail: (away: number) => Detail) {
      glowMushrooms(dark, time);
      const seen = new Set<number>();
      for (const [id, kind, x, y, z] of shrooms) {
        let m = models.get(id);
        if (!m) {
          const big = kind === 0;
          const model = big ? createMushroom(true, MUSHROOM_COLORS[(id / 2) % MUSHROOM_COLORS.length]!, CAP_WIDE[0], CAP_TOP + 0.05)
            : createMushroom(false, MUSHROOM_COLORS[(id + 3) % MUSHROOM_COLORS.length]!, CAP_WIDE[1], 0.6);
          const rest = shroomAt(arena, { x, z }, big ? 0 : 1);
          model.group.position.set(x, rest.y, z);
          turnOn(model.group, rest, id * 1.7);
          root.add(model.group);
          m = { ...model, big, squash: 0, back: 1, there: true, rest };
          models.set(id, m);
        }
        seen.add(id);
        m.detail(detail(Math.hypot(x - viewer.x, z - viewer.z)));
        // An eaten one popping back up.
        if (!m.there) m.back = 0;
        m.there = true;
        m.back = Math.min(1, m.back + dt * 2.5);
        m.squash = Math.max(0, m.squash - dt * 1.6);
        const wobble = m.squash > 0 ? Math.sin((1 - m.squash) * 20) * m.squash : 0;
        const size = pop(grown) * pop(m.back);
        m.group.visible = size > 0.01;
        m.group.scale.setScalar(Math.max(0.001, size));
        m.cap.scale.set(1 + 0.25 * wobble, 1 - 0.45 * wobble, 1 + 0.25 * wobble);
        // The small ones bob and turn, so they look tasty.
        m.group.position.y = m.rest.y + bumpUnder(x, y, z);
        if (!m.big) {
          m.group.position.y += 0.08 + 0.08 * Math.sin(time * 3 + id);
          turnOn(m.group, m.rest, id * 1.7 + time * 0.8);
        }
      }
      for (const [id, m] of models) {
        if (seen.has(id)) continue;
        m.group.visible = false;
        m.there = false;
      }
    },
    /** Someone bounced off this cap: it squashes and springs back. */
    squash(id: number) {
      const m = models.get(id);
      if (m) m.squash = 1;
    },
  };
}

/** The escaped zoo animals, each running its own way, bumping into people and bolting when shot. */
function createZooActors(scene: THREE.Scene) {
  const actors = ZOO_KINDS.map((kind) => {
    const root = new THREE.Group();
    const model = kind === 'ostrich' ? createOstrich() : kind === 'kangaroo' ? createKangaroo() : createGorilla();
    root.add(model.group);
    root.visible = false;
    scene.add(root);
    return { root, model, version: 'simple' as Detail, last: null as { x: number; z: number } | null, stride: 0, pace: 0, bump: 0, flinch: 0, raised: 0 };
  });
  return {
    /** Draws each animal that's out at `at`. `air` is how high it is off the ground. */
    show(animals: Map<number, Spot & { mode: number; air: number }>, dt: number, time: number, detail: BigDetail) {
      actors.forEach((a, id) => {
        const at = animals.get(id);
        if (!at) {
          a.root.visible = false;
          a.last = null;
          return;
        }
        const moved = a.last ? Math.hypot(at.x - a.last.x, at.z - a.last.z) : 0;
        a.version = detail(at.x, at.y + 1, at.z, BIG.animal, a.version);
        a.model.detail(a.version);
        a.last = { x: at.x, z: at.z };
        a.stride += moved;
        a.pace += ((moved / Math.max(dt, 0.001) > 1 ? 1 : 0) - a.pace) * (1 - Math.exp(-8 * dt));
        a.bump = Math.max(0, a.bump - dt * 3);
        a.flinch = Math.max(0, a.flinch - dt * 4);
        a.root.visible = true;
        a.raised = easeBump(a.raised, bumpUnder(at.x, at.y, at.z, 0.4), dt);
        a.root.position.set(at.x, at.y + a.raised, at.z);
        a.root.rotation.set(0, at.yaw, a.flinch * 0.15 * Math.sin(a.flinch * 25));
        a.model.pose({ stride: a.stride, pace: a.pace, air: clamp(at.air, 0, 1), bump: a.bump, burst: at.mode === 0 ? 1 : 0, time });
      });
    },
    bump(id: number) {
      const a = actors[id];
      if (a) a.bump = 1;
    },
    flinch(id: number) {
      const a = actors[id];
      if (a) a.flinch = 1;
    },
  };
}

/** The City's giant pigeon: swooping, cooing, flapping, and flinching when it's shot. */
function createPigeonActor(scene: THREE.Scene) {
  const root = new THREE.Group();
  const model = createPigeon();
  model.group.scale.setScalar(PIGEON_HEIGHT);
  root.add(model.group);
  root.visible = false;
  scene.add(root);
  let stage = -1;
  /** Seconds since its flap began, or -1 when it isn't flapping. */
  let flapping = -1;
  let flying = 1;
  let flinch = 0;
  let version: Detail = 'simple';
  return {
    show(at: Spot, next: number, dt: number, time: number, detail: BigDetail) {
      version = detail(at.x, at.y + PIGEON_HEIGHT / 2, at.z, BIG.pigeon, version);
      model.detail(version);
      if (next === 2 && stage !== 2) flapping = 0;
      stage = next;
      flinch = Math.max(0, flinch - dt * 3);
      const inAir = stage === 0 || stage >= 3;
      flying += ((inAir ? 1 : 0) - flying) * (1 - Math.exp(-4 * dt));
      let wings = 0.05;
      if (inAir) {
        // Beating hard: frantic when it's panicking.
        const speed = stage === 3 ? 16 : 9;
        wings = 0.5 + 0.5 * Math.sin(time * speed);
      } else if (flapping >= 0) {
        // Wings up slowly, one big beat down when the gust goes out, then settling.
        flapping += dt;
        const t = flapping;
        if (t < PIGEON_FLAP_WARN) wings = t / PIGEON_FLAP_WARN;
        else if (t < PIGEON_FLAP_WARN + 0.15) wings = 1 - (t - PIGEON_FLAP_WARN) / 0.15;
        else if (t < PIGEON_FLAP_LASTS) wings = 0.25 * Math.abs(Math.sin((t - PIGEON_FLAP_WARN) * 10));
        else flapping = -1;
      }
      root.visible = true;
      root.position.set(at.x, at.y, at.z);
      root.rotation.set(0, at.yaw, flinch * 0.05 * Math.sin(flinch * 30));
      model.pose({ wings, flying, coo: inAir || flapping >= 0 ? 0 : 1, time });
    },
    flinch() {
      flinch = 1;
    },
    hide() {
      root.visible = false;
      stage = -1;
      flapping = -1;
      flying = 1;
    },
  };
}

/**
 * The Island's pirates: the ship rocking as it sails round, smoke from its cannons when they
 * fire, the cannonballs in the air with a marker where each will land, and the treasure chest.
 */
function createPirates(scene: THREE.Scene, arena: Arena, effects: ReturnType<typeof createEffects>) {
  const ship = createShip();
  ship.group.visible = false;
  scene.add(ship.group);
  const chest = createChest();
  chest.visible = false;
  scene.add(chest);
  interface Flying { ball: THREE.Mesh; marker: ReturnType<typeof createTargetMarker>; version: Detail }
  const flying = new Map<number, Flying>();
  const spare: Flying[] = [];
  const fired = new Set<number>();
  const cannon = new THREE.Vector3();
  let shipAt: { x: number; z: number } | null = null;
  let shipVersion: Detail = 'simple';
  let chestVersion: Detail = 'simple';
  /** Where the chest was last, and how it lies on the ground there: the tsunami can wash it up a hill. */
  let chestAt: { x: number; z: number; rest: Rest } | null = null;
  return {
    /** Where the ship is right now, for the minimap, or null. */
    get ship() {
      return shipAt;
    },
    draw(a: State, b: State, t: number, dt: number, time: number, detail: BigDetail) {
      const sb = b.ship;
      const sa = a.ship ?? sb;
      shipAt = null;
      if (sb && sa) {
        const st = Math.min(1, t);
        shipAt = { x: mix(sa[0], sb[0], st), z: mix(sa[1], sb[1], st) };
        ship.group.visible = true;
        ship.group.position.set(shipAt.x, -0.6, shipAt.z);
        ship.group.rotation.y = mixAngle(sa[2], sb[2], st);
        shipVersion = detail(shipAt.x, 4, shipAt.z, BIG.ship, shipVersion);
        ship.detail(shipVersion);
        ship.pose(time);
      } else {
        ship.group.visible = false;
      }

      const live = new Set<number>();
      for (const cb of b.cannonballs) {
        const [id, , , , tx, ty, tz] = cb;
        live.add(id);
        let f = flying.get(id);
        if (!f) {
          f = spare.pop() ?? (() => {
            const made: Flying = { ball: createCannonball(), marker: createTargetMarker(CANNON_BLAST), version: 'simple' };
            scene.add(made.ball, made.marker.group);
            return made;
          })();
          flying.set(id, f);
          f.ball.visible = f.marker.group.visible = true;
        }
        // Smoke from the cannon on the side it fired from, the first time we see it.
        if (!fired.has(id) && sb) {
          fired.add(id);
          ship.group.updateMatrixWorld();
          const right = (tx - ship.group.position.x) * Math.cos(sb[2]) - (tz - ship.group.position.z) * Math.sin(sb[2]);
          const sides = ship.cannons.filter(([x]) => (right >= 0 ? x > 0 : x < 0));
          const [cx, cy, cz] = sides[Math.floor(Math.random() * sides.length)] ?? [0, 2, 0];
          ship.group.localToWorld(cannon.set(cx, cy, cz));
          const out = Math.hypot(tx - cannon.x, tz - cannon.z) || 1;
          effects.cannonSmoke(cannon.x, cannon.y, cannon.z, (tx - cannon.x) / out, (tz - cannon.z) / out);
        }
        const ca = a.cannonballs.find((o) => o[0] === id) ?? cb;
        const bt = Math.min(1, t);
        f.ball.position.set(mix(ca[1], cb[1], bt), mix(ca[2], cb[2], bt), mix(ca[3], cb[3], bt));
        f.ball.userData.detail(f.version = detail(f.ball.position.x, f.ball.position.y, f.ball.position.z, BIG.ball, f.version));
        // The marker fills in and pulses faster as it comes down.
        const soon = clamp(1 - mix(ca[7], cb[7], bt) / CANNON_FLIGHT, 0, 1);
        layDown(f.marker, arena, onMap?.world ?? null, tx, ty, tz);
        f.marker.fillTo(soon);
        f.marker.fill.material.opacity = 0.12 + soon * 0.4;
        f.marker.ring.material.opacity = 0.55 + 0.4 * Math.abs(Math.sin(time * (4 + soon * 10)));
      }
      for (const [id, f] of flying) {
        if (live.has(id)) continue;
        f.ball.visible = f.marker.group.visible = false;
        spare.push(f);
        flying.delete(id);
      }
      for (const id of fired) if (!live.has(id)) fired.delete(id);

      const box = b.chest;
      chest.visible = !!box;
      if (box) {
        const y = groundAt(arena, box[0], box[1]);
        if (chestAt?.x !== box[0] || chestAt.z !== box[1]) chestAt = { x: box[0], z: box[1], rest: standOn(chest, arena, 'chest', box[0], box[1]) };
        chest.position.y = chestAt.rest.y + (onMap ? roughUnder(onMap.world, box[0], box[1], 0.6) : 0);
        chest.userData.detail(chestVersion = detail(box[0], y + 0.5, box[1], BIG.chest, chestVersion));
        turnOn(chest, chestAt.rest, Math.sin(time * 0.8) * 0.3);
        if (Math.random() < dt * 6) effects.sparks(box[0] + (Math.random() - 0.5) * 1.6, y + 1 + Math.random(), box[1] + (Math.random() - 0.5) * 1.2, 0xffd94f, 1, 1.5);
      }
    },
    hide() {
      ship.group.visible = false;
      chest.visible = false;
      shipAt = null;
      for (const f of flying.values()) {
        f.ball.visible = f.marker.group.visible = false;
        spare.push(f);
      }
      flying.clear();
    },
  };
}

/** How many balls make up each tentacle, and how many of them carry a sucker. */
const ARM_BALLS = 60;
const ARM_SUCKERS = 20;

/**
 * The Island's kraken: big purple cartoon tentacles made of a chain of balls, with pink suckers
 * along their inside, swaying up out of the water with a ring of foam round them. Each rears back
 * with its shadow marked on the sand, then slaps down onto it. Two instanced meshes for all of
 * them, so it's cheap to draw on phones.
 */
function createKraken(scene: THREE.Scene, arena: Arena) {
  const most = KRAKEN_ARMS;
  const body = new THREE.InstancedMesh(
    new THREE.SphereGeometry(1, 10, 8), litMaterial({ color: 0x9b4fd1, roughness: 0.5 }), most * ARM_BALLS,
  );
  const suckers = new THREE.InstancedMesh(
    new THREE.SphereGeometry(1, 8, 6), litMaterial({ color: 0xf8b8e4, roughness: 0.6 }), most * ARM_SUCKERS,
  );
  // They're spread right round the island, so never skip drawing them.
  body.frustumCulled = suckers.frustumCulled = false;
  scene.add(body, suckers);
  interface Arm {
    id: number;
    foam: THREE.Mesh;
    marker: ReturnType<typeof createTargetMarker>;
    /** The curve's middle and tip as drawn, easing toward where they should be. */
    mid: THREE.Vector3;
    tip: THREE.Vector3;
    fresh: boolean;
    ouch: number;
  }
  const arms: Arm[] = Array.from({ length: most }, () => {
    const foam = new THREE.Mesh(
      new THREE.RingGeometry(1.6, 3.2, 24).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.7, depthWrite: false }),
    );
    const marker = createTargetMarker(KRAKEN_SLAM_RADIUS);
    foam.visible = marker.group.visible = false;
    scene.add(foam, marker.group);
    return { id: -1, foam, marker, mid: new THREE.Vector3(), tip: new THREE.Vector3(), fresh: true, ouch: -10 };
  });
  // In high poly each is one smooth bending shape instead, with cupped suckers.
  const smooth = arms.map((): Partial<Record<Detail, TentacleModel>> => ({}));
  const cups = new THREE.InstancedMesh(new THREE.BufferGeometry(), clayMaterial(), most * MOST_SUCKERS);
  cups.frustumCulled = false;
  scene.add(cups);
  let version: Detail = 'simple';
  const hidden = new THREE.Matrix4().makeScale(0, 0, 0);
  const matrix = new THREE.Matrix4();
  const spin = new THREE.Quaternion();
  const size = new THREE.Vector3();
  const base = new THREE.Vector3();
  const mid = new THREE.Vector3();
  const tip = new THREE.Vector3();
  const at = new THREE.Vector3();
  const ahead = new THREE.Vector3();
  const tangent = new THREE.Vector3();
  const across = new THREE.Vector3();
  const out = new THREE.Vector3();
  const curve = (s: number, into: THREE.Vector3, arm: Arm, lift: number) => into.set(
    (1 - s) ** 2 * base.x + 2 * (1 - s) * s * arm.mid.x + s * s * arm.tip.x,
    (1 - s) ** 2 * base.y + 2 * (1 - s) * s * arm.mid.y + s * s * arm.tip.y + lift,
    (1 - s) ** 2 * base.z + 2 * (1 - s) * s * arm.mid.z + s * s * arm.tip.z,
  );

  return {
    /** A tentacle was shot: it flinches. */
    ouch(id: number, time: number) {
      const arm = arms.find((a) => a.id === id);
      if (arm) arm.ouch = time;
    },
    /** `a` and `b` are the tentacles in the updates either side of now, `t` how far between them. */
    draw(a: State['tentacles'], b: State['tentacles'], t: number, dt: number, time: number, detail: BigDetail) {
      // All in the version of the nearest.
      const versions = b.map(([, x, z]) => detail(x, KRAKEN_HEIGHT / 3, z, BIG.kraken, version));
      version = versions.includes('full') ? 'full' : versions[0] ?? 'simple';
      body.visible = suckers.visible = version === 'simple';
      cups.visible = version !== 'simple';
      if (version !== 'simple') cups.geometry = clayShape('sucker', version, suckerShape);
      cups.count = 0;
      for (const models of smooth) for (const model of Object.values(models)) model.mesh.visible = false;
      // Each tentacle keeps its arm while it's out of the water.
      for (const arm of arms) if (!b.some((v) => v[0] === arm.id)) arm.id = -1;
      for (const view of b) {
        if (arms.some((arm) => arm.id === view[0])) continue;
        const free = arms.find((arm) => arm.id === -1);
        if (free) Object.assign(free, { id: view[0], fresh: true });
      }
      arms.forEach((arm, slot) => {
        const view = b.find((v) => v[0] === arm.id);
        if (!view) {
          for (let i = 0; i < ARM_BALLS; i++) body.setMatrixAt(slot * ARM_BALLS + i, hidden);
          for (let i = 0; i < ARM_SUCKERS; i++) suckers.setMatrixAt(slot * ARM_SUCKERS + i, hidden);
          arm.foam.visible = arm.marker.group.visible = false;
          return;
        }
        const [id, x, z, mode, since, tx, tz] = view;
        const before = a.find((v) => v[0] === id);
        // Seconds into its mode, gliding between updates while the mode stays the same.
        const into = before && before[3] === mode ? mix(before[4], since, Math.min(1, t)) : since;
        const inward = Math.hypot(x, z) || 1;
        const [nx, nz] = [-x / inward, -z / inward];
        const [sx, sz] = [nz, -nx];
        base.set(x, -1.6, z);
        const sway = Math.sin(time * 1.7 + id) * 1.5 + (time - arm.ouch < 0.4 ? Math.sin(time * 40) * 0.8 : 0);
        const H = KRAKEN_HEIGHT;
        let lift = 0;
        if (mode === 3) {
          // Rearing back, shaking harder as it's about to slam.
          const k = Math.min(1, into / KRAKEN_WARN);
          const shake = Math.sin(time * 16) * 0.5 * k;
          tip.set(x - nx * (1 + 8 * k) + sx * shake * 3, base.y + H + 2 * k, z - nz * (1 + 3 * k) + sz * shake);
          mid.set(x + nx * 0.5, base.y + H * 0.65, z + nz * 0.5);
        } else if (mode === 4) {
          // Lying on the sand where it slammed, arching up out of the water.
          const lying = slamArc(fromView(arena, view));
          tip.set(...lying.tip);
          mid.set(...lying.mid);
        } else {
          // Swaying about, curling in over the beach.
          tip.set(x + nx * 8 + sx * sway * 3, base.y + H, z + nz * 2.5 + sz * sway);
          mid.set(x - nx + sx * sway, base.y + H * 0.6, z - nz + sz * sway * 0.3);
          if (mode === 1) lift = -(1 - Math.min(1, into / KRAKEN_RISE)) * (H + 2);
          if (mode === 5) lift = -Math.min(1, into / KRAKEN_SINK) * (H + 2);
        }
        if (arm.fresh) {
          arm.mid.copy(mid);
          arm.tip.copy(tip);
          arm.fresh = false;
        } else {
          const ease = 1 - Math.exp(-dt * (mode === 4 ? 28 : 9));
          arm.mid.lerp(mid, ease);
          arm.tip.lerp(tip, ease);
        }
        across.set(sx, 0, sz);
        let sucker = 0;
        if (version !== 'simple') {
          let model = smooth[slot]![version];
          if (!model) scene.add((smooth[slot]![version] = model = createTentacle(version)).mesh);
          model.mesh.visible = true;
          model.bend((s, into) => curve(s, into, arm, lift), across, (_, spot, facing, r) => {
            cups.setMatrixAt(cups.count++, matrix.compose(spot, spin.setFromUnitVectors(UP, facing), size.setScalar(r)));
          });
          spin.identity();
        } else for (let i = 0; i < ARM_BALLS; i++) {
          const s = i / (ARM_BALLS - 1);
          curve(s, at, arm, lift);
          const r = 3.5 + (1.6 - 3.5) * s;
          size.setScalar(r);
          body.setMatrixAt(slot * ARM_BALLS + i, matrix.compose(at, spin, size));
          if (i % 2 === 1 && sucker < ARM_SUCKERS) {
            // Suckers on its inside: up and down it's the side facing the island, lying down it's underneath.
            curve(Math.min(1, s + 0.02), ahead, arm, lift);
            tangent.subVectors(ahead, at).normalize();
            out.crossVectors(tangent, across).negate().normalize();
            at.addScaledVector(out, r * 0.8);
            size.setScalar(r * 0.38);
            suckers.setMatrixAt(slot * ARM_SUCKERS + sucker++, matrix.compose(at, spin, size));
          }
        }
        for (; sucker < ARM_SUCKERS; sucker++) suckers.setMatrixAt(slot * ARM_SUCKERS + sucker, hidden);
        // Foam where it comes out of the water.
        arm.foam.visible = true;
        arm.foam.position.set(x, 0.05, z);
        arm.foam.scale.setScalar(2.2 + 0.3 * Math.sin(time * 5 + id));
        // Its shadow on the sand while it rears up: it darkens and pulses faster as the slam comes.
        arm.marker.group.visible = mode === 3;
        if (mode === 3) {
          const soon = clamp(into / KRAKEN_WARN, 0, 1);
          layDown(arm.marker, arena, onMap?.world ?? null, tx, groundAt(arena, tx, tz), tz);
          arm.marker.fillTo(soon);
          arm.marker.fill.material.opacity = 0.15 + soon * 0.45;
          arm.marker.ring.material.opacity = 0.55 + 0.4 * Math.abs(Math.sin(time * (4 + soon * 10)));
        }
      });
      body.instanceMatrix.needsUpdate = true;
      suckers.instanceMatrix.needsUpdate = true;
      cups.instanceMatrix.needsUpdate = true;
    },
    hide() {
      cups.count = 0;
      for (const models of smooth) for (const model of Object.values(models)) model.mesh.visible = false;
      for (const arm of arms) {
        arm.id = -1;
        arm.foam.visible = arm.marker.group.visible = false;
      }
      for (let i = 0; i < most * ARM_BALLS; i++) body.setMatrixAt(i, hidden);
      for (let i = 0; i < most * ARM_SUCKERS; i++) suckers.setMatrixAt(i, hidden);
      body.instanceMatrix.needsUpdate = true;
      suckers.instanceMatrix.needsUpdate = true;
    },
  };
}

/**
 * The chicken rain: every chicken and egg, drawn all at once with a few instanced meshes so it
 * stays smooth on phones. Chickens flap down out of the sky, strut about bobbing their heads and
 * pecking, and flap their wings madly when they're bumped. Eggs wobble harder and flash red as
 * they're about to pop, with a red circle on the ground showing how far the pop reaches.
 */
function createChickens(scene: THREE.Scene, arena: Arena) {
  const bodies = createCrowd(scene, createChickenGeometry, litMaterial({ vertexColors: true, roughness: 0.7 }), CHICKEN_MOST, { shadow: true });
  const wings = createCrowd(scene, createWingGeometry, litMaterial({ vertexColors: true, roughness: 0.7, side: THREE.DoubleSide }), CHICKEN_MOST * 2);
  const eggs = createCrowd(scene, createEggGeometry, litMaterial({ roughness: 0.4 }), EGG_MOST, { colored: true });
  /** One chicken: its body and two wings. */
  const henCost = (version: Detail) => bodies.cost(version) + wings.cost(version) * 2;
  const markers = Array.from({ length: EGG_MOST }, () => {
    const marker = createTargetMarker(EGG_BLAST);
    marker.group.visible = false;
    scene.add(marker.group);
    return marker;
  });
  const cream = new THREE.Color(0xfff3dc);
  const danger = new THREE.Color(0xff3b2f);
  const tint = new THREE.Color();
  const body = new THREE.Matrix4();
  const wing = new THREE.Matrix4();
  const place = new THREE.Object3D();
  /** How far each chicken has strutted, to time its head bobs, and where it was last frame. */
  const walks = new Map<number, { x: number; z: number; stride: number; pace: number; version?: Detail }>();
  let eggVersions = new Map<number, Detail>();

  return {
    /** `a` and `b` are the chickens and eggs in the updates either side of now, `t` how far between them. */
    draw(a: State, b: State, t: number, dt: number, time: number, detail: CrowdDetail) {
      const k = Math.min(1, t);
      const flock = b.chickens.slice(0, CHICKEN_MOST);
      const picked = detail(flock.map(([, x, y, z]) => ({ x, y, z })), henCost, flock.map(([id]) => walks.get(id)?.version));
      bodies.start();
      wings.start();
      for (const [n, view] of flock.entries()) {
        const [id, , , , , mode] = view;
        const old = a.chickens.find((c) => c[0] === id) ?? view;
        const x = mix(old[1], view[1], k);
        const y = mix(old[2], view[2], k);
        const z = mix(old[3], view[3], k);
        const yaw = mixAngle(old[4], view[4], k);
        const walk: NonNullable<ReturnType<typeof walks.get>> = walks.get(id) ?? { x, z, stride: 0, pace: 0 };
        walk.version = picked[n];
        const moved = Math.hypot(x - walk.x, z - walk.z);
        walk.stride += moved;
        walk.pace += ((moved / Math.max(dt, 0.001) > 0.4 ? 1 : 0) - walk.pace) * (1 - Math.exp(-8 * dt));
        walk.x = x;
        walk.z = z;
        walks.set(id, walk);
        // Strutting, its head bobs with each step; standing still, it pecks at the ground now and then.
        const peck = Math.max(0, Math.sin(time * 3 + id * 1.7)) ** 6 * 0.6 * (1 - walk.pace);
        const bob = mode === 1 ? Math.abs(Math.sin(walk.stride * 6)) * 0.04 * walk.pace : 0;
        const tilt = mode === 0 ? -0.25 : mode === 2 ? -0.35 : peck + Math.sin(walk.stride * 6) * 0.08 * walk.pace;
        place.position.set(x, y + bob + bumpBelow(x, y, z), z);
        place.rotation.set(tilt, yaw, mode === 0 ? Math.sin(time * 3 + id) * 0.2 : 0, 'YXZ');
        place.updateMatrix();
        body.copy(place.matrix);
        bodies.put(picked[n]!, body);
        // Flapping down or flapping off, its wings beat fast; otherwise they're tucked in, with a twitch now and then.
        const flap = mode === 1 ? 0.1 + Math.max(0, Math.sin(time * 2 + id * 2.3)) ** 12 * 0.6 : 0.3 + 0.9 * Math.abs(Math.sin(time * (mode === 0 ? 14 : 20) + id));
        for (const side of [-1, 1]) {
          place.position.set(side * 0.15, 0.36, -0.02);
          place.rotation.set(0, 0, side * flap);
          place.scale.set(side, 1, 1);
          place.updateMatrix();
          wing.multiplyMatrices(body, place.matrix);
          wings.put(picked[n]!, wing);
        }
        place.scale.set(1, 1, 1);
      }
      for (const id of walks.keys()) if (!b.chickens.some((c) => c[0] === id)) walks.delete(id);
      bodies.done();
      wings.done();

      let e = 0;
      eggs.start();
      const eggPicked = detail(b.eggs.map(([, x, y, z]) => ({ x, y, z })), eggs.cost, b.eggs.map(([id]) => eggVersions.get(id)));
      eggVersions = new Map(b.eggs.map(([id], i) => [id, eggPicked[i]!]));
      for (const [id, x, y, z, left] of b.eggs) {
        if (e >= EGG_MOST) break;
        const was = a.eggs.find((o) => o[0] === id);
        const soon = 1 - clamp((was ? mix(was[4], left, k) : left) / EGG_FUSE, 0, 1);
        const wobble = Math.sin(time * (10 + 25 * soon) + id) * (0.12 + 0.4 * soon);
        place.position.set(x, y + bumpBelow(x, y, z), z);
        place.rotation.set(0, id, wobble, 'YXZ');
        place.updateMatrix();
        const flash = soon > 0.4 ? Math.abs(Math.sin(time * (6 + 18 * soon))) * soon : 0;
        eggs.put(eggPicked[e]!, place.matrix, tint.copy(cream).lerp(danger, flash));
        const marker = markers[e]!;
        marker.group.visible = true;
        layDown(marker, arena, onMap?.world ?? null, x, y, z);
        marker.fillTo(soon);
        marker.fill.material.opacity = 0.1 + soon * 0.35;
        marker.ring.material.opacity = 0.5 + 0.45 * Math.abs(Math.sin(time * (4 + soon * 12)));
        e++;
      }
      for (let i = e; i < markers.length; i++) markers[i]!.group.visible = false;
      eggs.done();
    },
    hide() {
      for (const crowd of [bodies, wings, eggs]) {
        crowd.start();
        crowd.done();
      }
      for (const marker of markers) marker.group.visible = false;
      walks.clear();
    },
  };
}

/** How high the zone's wall is drawn, over flat ground. */
const ZONE_WALL = 24;

/** How wide the tsunami is drawn: right across the island and a bit more. */
const WAVE_WIDTH = 2 * SHORE + 60;

/**
 * The Island's tsunami: a big cartoon wave with a white foamy lip, rolling in across the whole
 * island from one side, with flood water behind it that drains away at the end. Three meshes and
 * a little spray, so it's cheap to draw on phones.
 */
function createTsunami(scene: THREE.Scene, effects: ReturnType<typeof createEffects>) {
  // The wave's side-on shape: from the sea behind it (-) up to its crest and curling over its face, which is at 0.
  const shape = new THREE.Shape();
  const outline: [number, number][] = [
    [-10.4, 0], [-6.4, 0.5], [-3.4, 0.88], [-1.4, 1], [-0.2, 0.92], [0.4, 0.72], [0, 0.55], [-0.3, 0.42], [-0.2, 0.2], [0.2, 0],
  ];
  outline.forEach(([u, v], i) => (i === 0 ? shape.moveTo(u, v) : shape.lineTo(u, v)));
  // Extruded across the island, then turned so it runs along x, with its face toward -z.
  const body = new THREE.ExtrudeGeometry(shape, { depth: WAVE_WIDTH, bevelEnabled: false, curveSegments: 1 })
    .rotateY(Math.PI / 2).translate(-WAVE_WIDTH / 2, 0, 0);
  const wave = new THREE.Mesh(body, litMaterial({
    color: 0x2b8fd6, roughness: 0.25, metalness: 0.05, transparent: true, opacity: 0.88, side: THREE.DoubleSide,
  }));
  const foam = new THREE.Mesh(
    new THREE.CylinderGeometry(0.16, 0.16, WAVE_WIDTH, 6, 1).rotateZ(Math.PI / 2),
    litMaterial({ color: 0xffffff, roughness: 0.8 }),
  );
  foam.position.set(0, 0.95, 0.2);
  const crest = new THREE.Group();
  crest.add(wave, foam);
  // The flood water behind it: a flat sheet from its foot back out to sea.
  const sheet: THREE.Mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(WAVE_WIDTH, 1).rotateX(-Math.PI / 2).translate(0, 0, 0.5),
    litMaterial({ color: 0x3aa0e0, roughness: 0.15, transparent: true, opacity: 0.7, depthWrite: false }),
  );
  const root = new THREE.Group();
  root.add(crest, sheet);
  // In high poly: the same wave with ripples, streaks and lumpy foam, colored on its corners.
  const plain = { wave: [wave.geometry, wave.material], foam: [foam.geometry, foam.material], sheet: [sheet.geometry, sheet.material] } as const;
  const shapes = new Map<Detail, readonly [THREE.BufferGeometry, THREE.BufferGeometry, THREE.BufferGeometry]>();
  let version: Detail = 'simple';
  const show = (next: Detail) => {
    if (next === version) return;
    version = next;
    if (next === 'simple') {
      for (const [mesh, [shape, look]] of [[wave, plain.wave], [foam, plain.foam], [sheet, plain.sheet]] as const) Object.assign(mesh, { geometry: shape, material: look });
      return;
    }
    let made = shapes.get(next);
    if (!made) shapes.set(next, made = [waveShape(WAVE_WIDTH, next === 'full'), foamShape(WAVE_WIDTH, next === 'full'), floodShape(WAVE_WIDTH, next === 'full')]);
    Object.assign(wave, { geometry: made[0], material: waveLook() });
    Object.assign(foam, { geometry: made[1], material: clayMaterial() });
    Object.assign(sheet, { geometry: made[2], material: floodLook() });
  };
  root.visible = false;
  scene.add(root);
  let sprayed = 0;
  return {
    /** `since` is seconds since the siren, `side` the way it comes from. (x, z) is where you are, for the spray. */
    draw(since: number, side: number, x: number, z: number, time: number, best: Detail) {
      show(best);
      const stage = tsunamiStage(since);
      root.visible = stage < 3;
      if (stage === 3) return;
      const front = frontAt(since);
      // Seen from above, +z in the group points out to sea, the way the wave comes from.
      root.rotation.y = side;
      root.position.set(Math.sin(side) * front, 0, Math.cos(side) * front);
      // It rises out of the sea on the horizon, is tallest as it hits the beach, settles a little
      // as it sweeps across the land, shrinks as it slows on the far beach, and collapses as the
      // water drains.
      const land = since - TSUNAMI_WARNING;
      const height = stage === 0 ? 2.5 + 5 * (since / TSUNAMI_WARNING)
        : stage === 1 ? (land < TSUNAMI_STEADY ? 7.5 - 1.5 * (land / TSUNAMI_STEADY)
          : 6 - 3.5 * ((land - TSUNAMI_STEADY) / (TSUNAMI_LAND - TSUNAMI_STEADY)))
          : 2.5 * (1 - (since - TSUNAMI_WARNING - TSUNAMI_LAND) / TSUNAMI_DRAIN);
      crest.visible = height > 0.05;
      crest.scale.set(1, Math.max(0.01, height), Math.max(1, height * 0.6));
      crest.position.y = -0.6 + Math.sin(time * 2.2) * 0.1;
      // The flood behind it reaches back past the shore, and drains away at the end.
      const back = SHORE + 30 - front;
      sheet.visible = back > 0;
      sheet.scale.z = Math.max(1, back);
      const drained = stage === 2 ? (since - TSUNAMI_WARNING - TSUNAMI_LAND) / TSUNAMI_DRAIN : 0;
      sheet.position.y = 0.35 * (1 - drained) - 0.6 * drained + 0.08;
      (sheet.material as THREE.MeshStandardMaterial).opacity = 0.7 * (1 - drained);
      // White spray thrown up along its foot, near you, while it's rolling over the land.
      const near = along(side + Math.PI / 2, x, z);
      if (stage === 1 && time - sprayed > 0.15) {
        sprayed = time;
        const across = near + (Math.random() - 0.5) * 60;
        const sx = Math.sin(side) * (front - 1) + Math.sin(side + Math.PI / 2) * across;
        const sz = Math.cos(side) * (front - 1) + Math.cos(side + Math.PI / 2) * across;
        effects.splash(sx, 0, sz);
      }
    },
    hide() {
      root.visible = false;
    },
  };
}

/** A glowing green laser bolt, pointing along +z. */
function createLaser(): THREE.Group {
  const group = new THREE.Group();
  const core = new THREE.Mesh(
    new THREE.CapsuleGeometry(0.06, 0.9, 3, 6).rotateX(Math.PI / 2),
    new THREE.MeshBasicMaterial({ color: 0xeaffe0 }),
  );
  const glow = new THREE.Mesh(
    new THREE.CapsuleGeometry(0.16, 1.1, 3, 8).rotateX(Math.PI / 2),
    new THREE.MeshBasicMaterial({ color: 0x5dff4a, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false }),
  );
  group.add(core, glow);
  group.visible = false;
  return group;
}

/** The graphics chip's name, if the browser tells: phone-class chips start at Low. */
function graphicsChip(): string {
  try {
    const gl = document.createElement('canvas').getContext('webgl');
    const info = gl?.getExtension('WEBGL_debug_renderer_info');
    const name = info ? String(gl!.getParameter(info.UNMASKED_RENDERER_WEBGL) ?? '') : '';
    gl?.getExtension('WEBGL_lose_context')?.loseContext();
    return name;
  } catch {
    return '';
  }
}

export const game: ClientGame<State, Action> = {
  mount({ root, me, players, send, audio, stats }) {
    // --- How much to draw (see quality.ts) ---
    const touch = window.matchMedia('(pointer: coarse)').matches;
    let quality: Choice = 'auto';
    let settled: Settled | null = null;
    try {
      quality = readChoice(localStorage.getItem(QUALITY_KEY));
      settled = readSettled(localStorage.getItem(SETTLED_KEY));
    } catch { /* Private browsing. */ }
    const device: Device = {
      userAgent: navigator.userAgent, cores: navigator.hardwareConcurrency || 0, gpu: graphicsChip(), handheld: touch,
    };
    const start = startAt(quality, device, settled);
    /** How far up the quality ladder this round is now. */
    let rung = start.rung;
    /** Below Low, a slow device draws even fewer pixels than one per screen pixel: this many. */
    let below = start.sharpness;
    /** Where Auto stood when the round began, for what it saves when the round ends. */
    const settledBefore = settled;
    let steppedDown = false;

    // First, because it throws if this device can't do 3D. Edge smoothing on the screen itself
    // can't be changed once it's made, so it's on unless the round starts at Low. At High the
    // finishing pass smooths edges on its own as well.
    const renderer = new THREE.WebGLRenderer({ antialias: rung > 0, powerPreference: 'high-performance' });
    const sharpnessAt = () => Math.min(mostSharpness(rung), window.devicePixelRatio || 1) * (rung === 0 ? below : 1);
    let sharpness = sharpnessAt();
    renderer.setPixelRatio(sharpness);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    renderer.shadowMap.enabled = has(rung, 'shadows');
    renderer.shadowMap.type = THREE.PCFShadowMap;
    renderer.autoClear = false;

    const wrap = el('nr', root);
    renderer.domElement.className = 'nr-canvas';
    wrap.append(renderer.domElement);

    // --- The scene ---

    const scene = new THREE.Scene();
    keepPlaces(scene);
    const camera = new THREE.PerspectiveCamera(FOV, 1, 0.05, 1400);
    camera.rotation.order = 'YXZ';
    /** Wider on a tall screen. */
    let baseFov = FOV;

    // The weapon in your hands has its own little scene, drawn on top so it never pokes into walls.
    const handScene = new THREE.Scene();
    keepPlaces(handScene);
    const handCamera = new THREE.PerspectiveCamera(62, 1, 0.01, 10);
    // It's really in front of the camera, so it reflects what's round you there.
    placeSkyline(handScene, camera);
    const handSky = new THREE.HemisphereLight(0xffffff, 0x8a8a8a, 1.4);
    handScene.add(handSky);
    const handSun = new THREE.DirectionalLight(0xffffff, 1.6);
    handSun.position.set(0.4, 1, 1.2);
    handScene.add(handSun);
    const hand = new THREE.Group();
    handScene.add(hand);
    const myColor = players.find((p) => p.id === me)?.color ?? '#ffffff';
    const myLook = Math.max(0, players.findIndex((p) => p.id === me));
    // Your right forearm, coming in from the bottom corner to hold the grip.
    const rightArm = createArm({
      side: 0, color: myColor, look: myLook, sleeve: new THREE.Vector3(0.12, -0.22, 0.95).normalize(), long: 0.42, hand: HAND_ON_GRIP, curl: 0.95,
    }, () => {
      const arm = new THREE.Group();
      const sleeve = new THREE.Mesh(new THREE.CapsuleGeometry(0.045, 0.3, 4, 10), paint(myColor, 0.7));
      sleeve.position.set(0.05, -0.1, 0.2).sub(RIGHT_WRIST);
      sleeve.rotation.set(Math.PI / 2 + 0.35, 0.25, 0);
      const glove = new THREE.Mesh(new THREE.SphereGeometry(0.045, 12, 8), paint(0x2b2520, 0.8));
      glove.position.set(0, -0.05, 0.02).sub(RIGHT_WRIST);
      arm.add(sleeve, glove);
      return arm;
    });
    rightArm.group.position.copy(RIGHT_WRIST);
    hand.add(rightArm.group);
    // Your left arm, which comes up from below to hold the front of the gun while you aim.
    const offHand = new THREE.Group();
    const leftArm = (under: boolean) => {
      // Flat under the front of some guns, and round an upright handle on the rest.
      const way = under ? HAND_UNDER : HAND_ON_GRIP;
      const wrist = new THREE.Vector3(under ? 0.008 : 0.026, PALM + 0.012, -0.006).applyEuler(way);
      const arm = createArm({ side: 1, color: myColor, look: myLook, sleeve: OFF_ARM, long: OFF_ARM_LENGTH, hand: way, curl: under ? 0.6 : 0.95 }, () => {
        const plain = new THREE.Group();
        const sleeve = new THREE.Mesh(new THREE.CapsuleGeometry(0.045, OFF_ARM_LENGTH, 4, 10), paint(myColor, 0.7));
        sleeve.position.copy(OFF_ARM).multiplyScalar(OFF_ARM_LENGTH / 2 + 0.04).sub(wrist);
        sleeve.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), OFF_ARM);
        const glove = new THREE.Mesh(new THREE.SphereGeometry(0.045, 12, 8), paint(0x2b2520, 0.8));
        glove.position.sub(wrist);
        plain.add(sleeve, glove);
        return plain;
      });
      arm.group.position.copy(wrist);
      offHand.add(arm.group);
      return arm;
    };
    const leftArms = { round: leftArm(false), under: leftArm(true) };
    offHand.visible = false;
    hand.add(offHand);
    hand.scale.setScalar(0.72);
    hand.rotation.order = 'YXZ';
    const handGuns = new Map<WeaponId, GunModel>(WEAPONS.map((w) => {
      const gun = createGun(w, bestDetail(rung));
      gun.group.rotation.y = Math.PI;
      // The mallet's so big it would fill the view.
      if (w === 'mallet') gun.group.scale.setScalar(0.75);
      gun.group.visible = false;
      hand.add(gun.group);
      return [w, gun];
    }));
    const handFlash = new THREE.Mesh(
      new THREE.SphereGeometry(0.07, 10, 8),
      new THREE.MeshBasicMaterial({ color: 0xffd27a, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }),
    );
    handFlash.visible = false;
    hand.add(handFlash);

    // The gun in your hands is always up close, so it's always the best version this quality draws.
    const detailHands = () => {
      const best = bestDetail(rung);
      for (const gun of handGuns.values()) gun.detail(best);
      for (const arm of [rightArm, leftArms.round, leftArms.under]) arm.detail(best);
    };
    detailHands();

    /** The finishing pass (finish.ts), made only while the \`finish\` step is on. */
    let pipeline: Pipeline | null = null;
    const effects = createEffects(scene);
    /** The buildings rockets have damaged: cracks, broken windows, rubble and smoke. */
    const crackwork = createCrackwork(scene, levelAt(rung));
    /** The burnt marks rockets leave, and the bits that fly off what they hit. */
    const scorches = createScorches(scene, levelAt(rung));
    /** Trees and smaller things breaking when a rocket destroys them, and taking them off the map. */
    const rubble = createRubble(scene, levelAt(rung));
    const actors = new Map(players.map((p, i) => [p.id, createActor(p, i, scene, bestDetail(rung))]));
    const rocketModels = new Map<number, THREE.Group>();
    const bubbles = createBubbles(scene);
    /** Everyone's ghost, made the first time they're one, with their name over it. */
    const ghostModels = new Map<string, { model: GhostModel; label: THREE.Sprite }>();
    /** Which version of each ghost is drawn. */
    const ghostDetail = new Map<string, Detail>();
    const dropModels = new Map<number, THREE.Group>();
    // The surprise invasion. Aliens and lasers come and go, so their models are kept and reused.
    const spareUfos = Array.from({ length: MOST_UFOS }, () => {
      const model = createUfo();
      model.group.visible = false;
      scene.add(model.group);
      return model;
    });
    const ufoModels = new Map<number, ReturnType<typeof createUfo>>();
    /** Which version each of the big things is drawn in now. */
    const ufoVersions = new Map<number, Detail>();
    let rideVersion: Detail = 'simple';
    let discoVersion: Detail = 'simple';
    const alienActors = new Map<number, ReturnType<typeof createAlienActor>>();
    const spareAliens: ReturnType<typeof createAlienActor>[] = [];
    const laserModels = new Map<number, THREE.Group>();
    const spareLasers: THREE.Group[] = [];
    // The Forest's sasquatch, made the first time it comes out.
    let squatchActor: ReturnType<typeof createSquatchActor> | null = null;
    let squatchSpot: Spot | null = null;
    // The City's giant pigeon, made the first time it swoops in. Shots stop on it while it's in reach.
    let pigeonActor: ReturnType<typeof createPigeonActor> | null = null;
    // The giant pigeon everyone rides in on, made with the first map (see ride.ts).
    let ridePigeon: ReturnType<typeof createRidePigeon> | null = null;
    let pigeonSpot: Spot | null = null;
    // The Island's pirate ship, its cannonballs and its treasure, made the first time it comes.
    let pirates: ReturnType<typeof createPirates> | null = null;
    // The Suburbs' garden gnomes, made with the map, and where the live ones are this frame.
    let gnomeView: ReturnType<typeof createGnomes> | null = null;
    let gnomeSpots = new Map<number, Spot & { mode: number }>();
    // The Island's tsunami, made the first time there's one.
    let tsunami: ReturnType<typeof createTsunami> | null = null;
    // The Island's kraken, made the first time there's one.
    let kraken: ReturnType<typeof createKraken> | null = null;
    // The escaped zoo animals, made the first time they break out, and where they are this frame.
    let zooActors: ReturnType<typeof createZooActors> | null = null;
    // The Forest's magic mushroom ring, made the first time it sprouts.
    let shroomRing: ReturnType<typeof createMushroomRing> | null = null;
    /** How big your own view is from a magic mushroom, eased toward your size, for your eye height. */
    let myScale = 1;
    let animalSpots = new Map<number, Spot & { mode: number; air: number }>();
    // The chicken rain's chickens and eggs, made the first time there's one.
    let chickens: ReturnType<typeof createChickens> | null = null;
    // The disco storm's mirror ball, made the first time there's one.
    let discoBall: ReturnType<typeof createDiscoBall> | null = null;

    /** The vehicles, made with the map, and where they all are this frame (see vehicles.ts). */
    let garage: ReturnType<typeof createGarage> | null = null;
    let vehicles: Seen[] = [];
    let arena: Arena | null = null;
    let world: World | null = null;
    let map: ReturnType<typeof createMap> | null = null;
    let pickupModels: THREE.Group[] = [];
    /** The loot boxes, in the map's order. Opened ones are hidden. */
    let lootModels: LootBoxModel[] = [];
    /** The bounce pads, and when each last threw someone, in seconds of page time. */
    let padModels: { model: THREE.Group; bouncedAt: number }[] = [];
    const squashPad = (pad: number) => {
      const p = padModels[pad];
      if (p) p.bouncedAt = performance.now() / 1000;
    };

    const zoneWall = (() => {
      const texture = (() => {
        // Strongest at the ground and fading out higher up, with stripes that slide along.
        const canvas = document.createElement('canvas');
        canvas.width = canvas.height = 64;
        const g = canvas.getContext('2d')!;
        const fade = g.createLinearGradient(0, 64, 0, 0);
        fade.addColorStop(0, '#ffffffee');
        fade.addColorStop(0.35, '#ffffff66');
        fade.addColorStop(1, '#ffffff00');
        g.fillStyle = fade;
        g.fillRect(0, 0, 64, 64);
        g.globalCompositeOperation = 'source-atop';
        g.fillStyle = '#ffffff';
        for (let x = 0; x < 64; x += 16) g.fillRect(x, 0, 5, 64);
        const t = new THREE.CanvasTexture(canvas);
        t.wrapS = THREE.RepeatWrapping;
        return t;
      })();
      const mesh = new THREE.Mesh(
        new THREE.CylinderGeometry(1, 1, ZONE_WALL, 200, 1, true).translate(0, ZONE_WALL / 2, 0),
        new THREE.MeshBasicMaterial({
          color: 0x9a6bff, map: texture, transparent: true, opacity: 0.6, side: THREE.DoubleSide, depthWrite: false,
        }),
      );
      // Down in a valley it goes on below the flat ground, as bright as it is there.
      const skirt = new THREE.CylinderGeometry(1, 1, 1, 200, 1, true).translate(0, -0.5, 0);
      const uv = skirt.getAttribute('uv');
      for (let i = 0; i < uv.count; i++) uv.setY(i, 0.01);
      const below = new THREE.Mesh(skirt, mesh.material);
      below.visible = false;
      mesh.add(below);
      mesh.visible = false;
      scene.add(mesh);
      return { mesh, below, texture };
    })();

    /** The Forest's fireflies, made with the map, hidden until night falls. */
    let fireflies: Fireflies | null = null;

    function buildMap(kind: Arena['kind'], seed: number, ammoBoxes: boolean) {
      arena = buildArena(kind, seed, ammoBoxes);
      setTextureScale(has(rung, 'bigTextures'));
      world = createWorld(arena, rung);
      onMap = { arena, world };
      settleAt = performance.now() + SETTLE_MS;
      scene.add(world.group);
      scene.fog = new THREE.Fog(world.mood.horizon, world.mood.fogNear, world.mood.fogFar);
      // The sky lights the world and shows in anything shiny, including the gun in your hands.
      scene.environment = handScene.environment = world.environment(renderer);
      scene.environmentIntensity = 0.75;
      handScene.environmentIntensity = 0.9;
      map = createMap(mapCanvas, arena);
      garage = createGarage(scene, arena, (x, y, z, was) => detailAt(rung, awayFromView(x, y, z) / BIG.vehicle, was, viewZoom()), () => bestDetail(rung), bumpUnder);
      if (arena.gnomes.length > 0) gnomeView = createGnomes(scene, arena);
      if (kind === 'forest') fireflies = createFireflies(scene, arena, world);
      pickupModels = arena.pickups.map((p) => {
        const model = createPickup(p.kind, goodsDetail());
        model.position.set(p.x, p.y + 1, p.z);
        layRing(model, arena!, world, p.x, p.y, p.z);
        scene.add(model);
        return model;
      });
      lootModels = arena.loot.map((b) => {
        const model = createLootBox(goodsDetail());
        standLoot(model, arena!, world, b);
        scene.add(model.group);
        return model;
      });
      padModels = arena.pads.map((p) => {
        const model = createPad(PAD_RADIUS, goodsDetail());
        standPad(model, arena!, world, p);
        scene.add(model);
        return { model, bouncedAt: -Infinity };
      });
      vote.hidden = true;
    }

    // --- Words and buttons on top ---

    const solo = players.length === 1;
    const infoOf = new Map(players.map((p) => [p.id, p]));
    const nameOf = (id: string) => (id === me ? 'You' : infoOf.get(id)?.name ?? 'Someone');
    const colorOf = (id: string) => infoOf.get(id)?.color ?? (id === 'alien' ? '#7dff6a' : id === 'sasquatch' ? '#c08a4f' : id === 'pirates' ? '#e8b44a'
      : id === 'gnome' ? '#e8413c' : id === 'kraken' ? '#b06be0' : id === 'chicken' ? '#f2a81d' : '#fff');

    const hurtTint = el('nr-hurt', wrap);
    const outsideTint = el('nr-outside', wrap);
    const scope = el('nr-scope', wrap);
    const cross = el('nr-cross', wrap);
    const marker = el('nr-marker', wrap);
    // Arcs on a ring round the crosshair, pointing at gunfire nearby.
    const incomingRing = el('nr-incoming', wrap);
    incomingRing.style.setProperty('--hit', INCOMING_COLORS.hit);
    incomingRing.style.setProperty('--near', INCOMING_COLORS.near);
    const incomingArcs = Array.from({ length: INCOMING_MOST }, () => {
      const arc = el('nr-incoming-arc', incomingRing);
      arc.hidden = true;
      return arc;
    });
    const incoming = new IncomingFire();
    const pops = el('nr-pops', wrap);
    // A ghost's trick ring: it fills up until it can slime someone again, and says when the next gift's ready.
    const trickRing = el('nr-trick', wrap);
    el('nr-trick-icon', trickRing, 'span').textContent = '👻';
    const trickText = el('nr-trick-text', trickRing, 'span');
    const giftText = el('nr-trick-gift', trickRing, 'span');
    trickRing.hidden = true;
    // Next to something you can use: which button to hold, and a ring that fills while you do.
    const useSign = el('nr-use', wrap);
    const useRing = el('nr-use-ring', useSign, 'span');
    const useText = el('', useSign, 'span');
    useSign.hidden = true;
    // Green slime across the screen when a ghost flies into you.
    const slimeSplat = el('nr-slime', wrap);

    const top = el('nr-top', wrap);
    const left = el('nr-left', top);
    // "Running slow? Try Auto quality" (see tip.ts), at the top, clear of the crosshair and of both thumbs.
    const tipBox = el('nr-tip', left);
    tipBox.setAttribute('role', 'status');
    el('', tipBox, 'span').textContent = 'Running slow? Try Auto quality';
    const tipButton = el('nr-pill nr-tip-button', tipBox, 'button') as HTMLButtonElement;
    el('', tipButton, 'span').textContent = 'Use Auto';
    const tipKey = el('nr-tip-key', tipButton, 'span');
    tipBox.hidden = true;
    const feed = el('nr-feed', left);
    const status = el('nr-status', top);
    const aliveLabel = el('nr-alive', status);
    const zoneLabel = el('nr-zone', status);
    const alienLabel = el('nr-zone is-aliens', status);
    const squatchLabel = el('nr-zone is-squatch', status);
    const pigeonLabel = el('nr-zone is-pigeon', status);
    const gnomeLabel = el('nr-zone is-gnomes', status);
    const pirateLabel = el('nr-zone is-pirates', status);
    const tsunamiLabel = el('nr-zone is-tsunami', status);
    const krakenLabel = el('nr-zone is-kraken', status);
    const chickenLabel = el('nr-zone is-chickens', status);
    const zooLabel = el('nr-zone is-zoo', status);
    const mushroomLabel = el('nr-zone is-mushrooms', status);
    const sizeLabel = el('nr-zone is-size', status);
    const rushLabel = el('nr-zone is-rush', status);
    const discoLabel = el('nr-zone is-disco', status);
    const gravityLabel = el('nr-zone is-gravity', status);
    const testLabel = el('nr-zone is-test', status);
    testLabel.textContent = '🧪 test';
    testLabel.title = 'The host forced something with a beta test option';
    testLabel.hidden = true;
    const side = el('nr-side', top);
    const mapCanvas = el('nr-map', side, 'canvas') as HTMLCanvasElement;
    const matesView = createMates(wrap, status, side, me, players);
    const banner = el('nr-banner', wrap);
    banner.setAttribute('role', 'status');
    const bannerMain = el('nr-banner-main', banner, 'span');
    const bannerSub = el('nr-sub', banner, 'span');
    const toast = el('nr-toast', wrap);
    toast.hidden = true;

    // The funny awards at the end of a round (see awards.ts): small cards under the result, all at
    // once. They pop in one after another, quickly, with a ding each.
    const awardsBox = el('nr-awards', banner);
    awardsBox.hidden = true;
    /** How many cards are showing this round. */
    let awardsUp = 0;
    function updateAwards(state: State) {
      const count = state.phase === 'done' ? awardsShown(state.clock, state.awards.length) : 0;
      if (count === 0 && awardsUp > 0) awardsBox.replaceChildren();
      for (let i = awardsUp; i < count; i++) {
        const [kind, id, value] = state.awards[i]!;
        const look = AWARD_LOOKS[kind];
        const card = el('nr-award', awardsBox);
        el('nr-award-emoji', card, 'span').textContent = look.emoji;
        el('nr-award-title', card, 'span').textContent = look.title;
        const who = el('nr-award-name', card, 'span');
        const name = infoOf.get(id)?.name ?? 'Someone';
        who.textContent = id === me ? `${name} (you!)` : name;
        who.style.setProperty('--player', colorOf(id));
        el('nr-award-says', card, 'span').textContent = look.says(value);
      }
      // One ding for however many came up since last time.
      if (count > awardsUp) sounds.play('award');
      awardsUp = count;
      awardsBox.hidden = count === 0;
      // The result sits higher on a round with awards, to leave room for them under it.
      banner.classList.toggle('has-awards', state.phase === 'done' && state.awards.length > 0);
    }
    const lockHint = el('nr-lock', wrap);
    lockHint.textContent = 'Click to aim with the mouse · Esc lets go';

    const bottom = el('nr-bottom', wrap);
    const corner = el('nr-corner', bottom);
    const help = el('nr-help', corner);
    const pills = el('nr-pills', corner);
    const bars = el('nr-bars', corner);
    function bar(kind: string, label: string) {
      const node = el(`nr-bar is-${kind}`, bars);
      const fill = el('nr-bar-fill', node);
      const text = el('nr-bar-text', node);
      const name = el('', text, 'span');
      name.textContent = label;
      const value = el('', text, 'span');
      return { node, fill, value, label: name };
    }
    const shieldBar = bar('shield', 'Shield');
    const armorBar = bar('armor', 'Armor');
    const hpBar = bar('hp', 'Health');
    // While you're driving: how much your vehicle has left.
    const vehicleBar = bar('vehicle', 'Go-kart');
    // The sprint bar, under Health (see sprint.ts).
    const sprintBar = el('nr-sprint', bars);
    const sprintFill = el('nr-sprint-fill', sprintBar);

    // What you're holding: its ammo, over the weapon slots. On a touch screen, tapping it reloads.
    const holding = el('nr-hold', bottom);
    const ammoBox = el('nr-ammo', holding, 'button') as HTMLButtonElement;
    const ammoLoaded = el('nr-ammo-loaded', ammoBox, 'span');
    const ammoSpare = el('nr-ammo-spare', ammoBox, 'span');
    const ammoHint = el('nr-ammo-hint', ammoBox, 'span');
    ammoBox.hidden = true;
    ammoBox.tabIndex = -1;
    ammoBox.setAttribute('aria-label', 'Reload');
    ammoBox.addEventListener('mousedown', (e) => e.preventDefault());
    ammoBox.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      onPress('reload');
    });
    ammoBox.addEventListener('animationend', () => ammoBox.classList.remove('is-more'));
    // Over the crosshair: how far a reload has got, or that you're nearly out.
    // On the giant pigeon: which button jumps off.
    const leapSign = el('nr-leap', wrap);
    const leapKey = el('nr-leap-key', leapSign, 'span');
    const leapText = el('', leapSign, 'span');
    leapSign.hidden = true;
    const loadSign = el('nr-load', wrap);
    const loadText = el('', loadSign);
    const loadBar = el('nr-load-bar', loadSign);
    const loadFill = el('nr-load-fill', loadBar);
    loadSign.hidden = true;

    const slotList = el('nr-slots', holding);
    const slots = WEAPONS.map((w, i) => {
      const node = el('nr-slot', slotList);
      el('nr-slot-icon', node, 'span').textContent = ICONS[w];
      el('nr-slot-name', node, 'span').textContent = SPECS[w].name;
      el('nr-slot-ammo', node, 'span');
      el('nr-slot-key', node, 'span').textContent = String(i + 1);
      node.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        e.stopPropagation();
        choose(i);
      });
      return node;
    });

    // The disguise you carry (see disguise.ts), beside the weapons. On a touch screen it's the Hide button instead.
    const costumeSlot = el('nr-slot nr-costume', slotList);
    const costumeIcon = el('nr-slot-icon', costumeSlot, 'span');
    const costumeName = el('nr-slot-name', costumeSlot, 'span');
    const costumeWait = el('nr-slot-ammo', costumeSlot, 'span');
    const costumeKey = el('nr-slot-key', costumeSlot, 'span');
    costumeSlot.hidden = true;

    const buttons = el('nr-buttons', bottom);
    function button(label: string, className: string) {
      const node = el(`nr-button ${className}`, buttons, 'button') as HTMLButtonElement;
      node.textContent = label;
      node.addEventListener('mousedown', (e) => e.preventDefault());
      return node;
    }
    const danceButton = button('💃', 'nr-dance');
    danceButton.setAttribute('aria-label', 'Dance');
    danceButton.addEventListener('pointerdown', (e) => { e.preventDefault(); onPress('emote'); });
    const giftButton = button('🎁 Gift', 'nr-gift');
    const swapButton = button('Swap', 'nr-swap');
    const useButton = button('Use', 'nr-usebutton');
    const hideButton = button('Hide', 'nr-hide');
    hideButton.addEventListener('pointerdown', (e) => { e.preventDefault(); onPress('disguise'); });
    const downButton = button('Down', 'nr-down');
    const slideButton = button('Slide', 'nr-slide');
    const jumpButton = button('Jump', 'nr-jump');
    const fireButton = button('Fire', 'nr-fire');
    giftButton.hidden = useButton.hidden = hideButton.hidden = downButton.hidden = slideButton.hidden = true;
    swapButton.addEventListener('pointerdown', (e) => { e.preventDefault(); onPress('next'); });
    giftButton.addEventListener('pointerdown', (e) => { e.preventDefault(); onPress('gift'); });
    /** The on-screen Jump and Down buttons, held: a ghost floats up or down while they are. */
    let touchUp = false;
    let touchDown = false;
    const holdButton = (node: HTMLButtonElement, set: (on: boolean) => void) => {
      const hold = (on: boolean) => (e: PointerEvent) => {
        e.preventDefault();
        set(on);
        node.classList.toggle('is-down', on);
      };
      node.addEventListener('pointerdown', hold(true));
      for (const type of ['pointerup', 'pointercancel', 'pointerleave'] as const) node.addEventListener(type, hold(false));
    };
    holdButton(jumpButton, (on) => { touchUp = on; });
    holdButton(downButton, (on) => { touchDown = on; });
    /** The on-screen Slide button: it shows while you sprint. A tap slides, and a second tap cancels it. */
    let touchSlide = false;
    holdButton(slideButton, (on) => { touchSlide = on; });
    /** The on-screen Use button, held: it only shows next to something to use (see use.ts). */
    let touchUse = false;
    holdButton(useButton, (on) => { touchUse = on; });
    /** What we're next to and could use, worked out each frame, and how full our ring is. */
    let useThing: Usable | null = null;
    const useClock = new UseClock();
    /** Crouch counts as held until this page time (ms), so a quick tap is still there when the next input goes out. */
    let crouchUntil = 0;
    let crouchWas = false;
    jumpButton.addEventListener('pointerdown', () => onPress('jump'));
    const fireDown = (on: boolean) => (e: PointerEvent) => {
      e.preventDefault();
      controls.setTouchFire(on);
      fireButton.classList.toggle('is-down', on);
    };
    fireButton.addEventListener('pointerdown', fireDown(true));
    fireButton.addEventListener('pointerup', fireDown(false));
    fireButton.addEventListener('pointercancel', fireDown(false));
    fireButton.addEventListener('pointerleave', fireDown(false));

    /** Easy controls, for younger players on a laptop: arrows move and turn, Enter fires, and aiming helps out. */
    let easy = false;
    {
      const node = el('nr-pill', pills, 'button') as HTMLButtonElement;
      try { easy = localStorage.getItem(EASY_KEY) === '1'; } catch { /* Private browsing. */ }
      const set = (on: boolean) => {
        easy = on;
        try { localStorage.setItem(EASY_KEY, on ? '1' : '0'); } catch { /* Private browsing. */ }
        node.setAttribute('aria-pressed', String(on));
        setText(node, `Easy controls: ${on ? 'on' : 'off'}`);
        if (on && document.pointerLockElement) document.exitPointerLock();
      };
      set(easy);
      node.addEventListener('mousedown', (e) => e.preventDefault());
      node.addEventListener('click', () => {
        set(!easy);
        node.blur();
      });
    }

    /** 1st person, looking out of your own eyes, or 3rd person, from behind your shoulder. */
    let pov: View = 'third';
    const viewPill = el('nr-pill', pills, 'button') as HTMLButtonElement;
    function setView(next: View) {
      pov = next;
      try { localStorage.setItem(VIEW_KEY, next); } catch { /* Private browsing. */ }
      viewPill.setAttribute('aria-pressed', String(next === 'third'));
      setText(viewPill, `View: ${next === 'third' ? '3rd' : '1st'} person`);
    }
    {
      let saved: string | null = null;
      try { saved = localStorage.getItem(VIEW_KEY); } catch { /* Private browsing. */ }
      setView(readView(saved));
      viewPill.addEventListener('mousedown', (e) => e.preventDefault());
      viewPill.addEventListener('click', () => {
        setView(pov === 'third' ? 'first' : 'third');
        viewPill.blur();
      });
    }

    /** Auto, Low, Medium or High: how much the game draws (see quality.ts). */
    const qualityPill = el('nr-pill', pills, 'button') as HTMLButtonElement;
    function showQuality() {
      setText(qualityPill, `Quality: ${QUALITY_NAMES[quality]}${quality === 'auto' ? ` (${QUALITY_NAMES[levelAt(rung)]})` : ''}`);
      showStats();
    }
    /** The beta site's frame counter gets the quality, the rung and the pixels drawn. */
    function showStats() {
      const level = quality === 'auto' ? `Auto (${QUALITY_NAMES[levelAt(rung)]})` : QUALITY_NAMES[quality];
      stats(`${level} · step ${rung}/${LADDER.length} · ${sharpness.toFixed(2)}× px`);
    }
    function setQuality(choice: Choice) {
      quality = choice;
      try { localStorage.setItem(QUALITY_KEY, quality); } catch { /* Private browsing. */ }
      // Auto goes back to where this device starts, and steps down from there if it must.
      settled = null;
      try { localStorage.removeItem(SETTLED_KEY); } catch { /* Private browsing. */ }
      const next = startAt(quality, device, null);
      below = next.sharpness;
      applyRung(next.rung);
      slowness = 0;
      settleAt = performance.now() + SETTLE_MS;
      tip.changed();
      showTip();
    }
    function nextQuality() {
      setQuality(QUALITIES[(QUALITIES.indexOf(quality) + 1) % QUALITIES.length]!);
      return quality;
    }
    /** Says so when a quality picked by hand runs slow (see tip.ts). */
    let tipIgnored = 0;
    try { tipIgnored = readIgnored(localStorage.getItem(TIP_KEY)); } catch { /* Private browsing. */ }
    const tip = new AutoTip(tipIgnored, (ignored) => {
      try { localStorage.setItem(TIP_KEY, String(ignored)); } catch { /* Private browsing. */ }
    });
    function showTip() {
      tipBox.hidden = !tip.showing;
      top.classList.toggle('has-tip', tip.showing);
      // A locked mouse can't click, and a controller never can, so the button says what to press.
      const key = controls.pad ? 'Options' : touch ? '' : 'Y';
      setText(tipKey, key);
      tipKey.hidden = key === '';
    }
    function takeTip() {
      if (!tip.showing) return;
      setQuality('auto');
      showToast('Quality: Auto');
    }
    tipButton.addEventListener('mousedown', (e) => e.preventDefault());
    // Not on click: a second finger doesn't always make one while the first is on the joystick.
    tipButton.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      takeTip();
    });
    // For a keyboard or a screen reader. After a press it's gone already, so this does nothing.
    tipButton.addEventListener('click', takeTip);
    qualityPill.addEventListener('mousedown', (e) => e.preventDefault());
    qualityPill.addEventListener('click', () => {
      nextQuality();
      qualityPill.blur();
    });
    applyRung(rung);

    // The dance wheel: B, the 💃 button, or d-pad up opens it, and then 1–4, a tap or the d-pad picks one.
    const wheel = el('nr-wheel', wrap);
    wheel.hidden = true;
    /** The d-pad direction that picks each dance, in order. */
    const PAD_ARROWS = ['↑', '→', '↓', '←'];
    const wheelKeys: HTMLElement[] = [];
    DANCES.forEach((d, i) => {
      const node = el('nr-wheel-dance', wheel, 'button') as HTMLButtonElement;
      el('nr-wheel-icon', node, 'span').textContent = d.icon;
      el('nr-wheel-name', node, 'span').textContent = d.name;
      wheelKeys.push(el('nr-wheel-key', node, 'span'));
      node.addEventListener('mousedown', (e) => e.preventDefault());
      node.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        e.stopPropagation();
        startDance(i + 1);
      });
    });
    /** When the wheel closes by itself, in page time (ms), or 0 while it's shut. */
    let wheelUntil = 0;
    function openWheel(open: boolean) {
      wheelUntil = open ? performance.now() + WHEEL_LASTS : 0;
      wheel.hidden = !open;
      if (open) wheelKeys.forEach((key, i) => setText(key, controls.pad ? PAD_ARROWS[i]! : touch ? '' : String(i + 1)));
    }
    /** Whether you could dance right now: in the fight or on the end-of-round screen, on your feet. */
    function canDance(): boolean {
      const mine = latest?.players.find((p) => p.id === me);
      return !!self && !!mine?.alive && !mine.gliding && mine.washed === 0 && !mine.caught && !isAboard(mine) && (latest?.phase === 'play' || latest?.phase === 'done');
    }
    /**
     * The dance we're doing, as far as we know: set the moment we pick one, so the camera and gun
     * react straight away, and put right by the server. When we asked, in page time (ms), and
     * whether the server has said we're dancing since.
     */
    let myDance = 0;
    /** When we got into the vehicle we're driving, in page time (ms). */
    let drivingSince = 0;
    let myDanceAt = 0;
    let myDanceSeen = false;
    function startDance(dance: number) {
      openWheel(false);
      if (!canDance()) return;
      shed();
      myDance = dance;
      myDanceAt = performance.now();
      myDanceSeen = false;
      send({ dance });
    }

    // The map vote.
    const vote = el('nr-vote', wrap);
    el('', vote, 'h2').textContent = 'Pick a map!';
    const voteHelp = el('', vote, 'p');
    const voteTeams = el('nr-vote-teams', vote, 'p');
    const cardList = el('nr-cards', vote);
    let focusCard = 0;
    const cards = CHOICES.map((choice, i) => {
      const card = el('nr-card', cardList, 'button') as HTMLButtonElement;
      el('nr-card-icon', card, 'span').textContent = MAP_ICONS[choice];
      el('', card, 'span').textContent = CHOICE_NAMES[choice];
      const dots = el('nr-card-votes', card);
      card.addEventListener('click', () => castVote(i));
      return { card, dots };
    });
    const voteClock = el('', vote, 'p');
    function castVote(choice: number) {
      if (latest?.phase !== 'pick' || choice >= CHOICES.length) return;
      focusCard = choice;
      send({ vote: choice });
      sounds.click();
    }
    function onVoteKey(e: KeyboardEvent) {
      if (latest?.phase !== 'pick' || e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.code === 'ArrowLeft' || e.code === 'ArrowRight') {
        focusCard = (focusCard + (e.code === 'ArrowLeft' ? -1 : 1) + CHOICES.length) % CHOICES.length;
        e.preventDefault();
      } else if (e.code === 'Enter' && !e.repeat) {
        // Space comes through onPress as a jump, like a controller's Cross.
        castVote(focusCard);
        e.preventDefault();
      }
    }
    window.addEventListener('keydown', onVoteKey);

    // --- What we know ---

    const sounds = createSounds(audio());
    let latest: State | null = null;
    /** Recent states, oldest first, each at its time on the server's clock. */
    let history: Update[] = [];
    /** Our clock against the server's, and how far in the past everyone else is drawn (see playback.ts). */
    const timing = new Playback();
    /** The server time to draw others at: a little in the past, so there's a next spot to glide to. */
    const playback = (now: number) => timing.at(now);
    /** Null while we're out, or before we have a map. */
    let self: Self | null = null;
    /**
     * Disguises (see disguise.ts). What we're hiding as this frame, or null: the server says when it
     * starts, and it ends here the moment we stir. `shedProp` is the one we've come out of before the
     * server heard, and when; `lastProp` is the last one that was us, so nobody else's; and `props` is
     * everything to draw, us too, this frame.
     */
    let hidingAs: Prop | null = null;
    let shedProp = 0;
    let shedAt = 0;
    let lastProp = 0;
    let props: Prop[] = [];
    /** When our disguise is ready again, in page time (ms). */
    let costumeReadyAt = 0;
    /** When we jumped off the giant pigeon, in page time (ms), until the server says we're off; 0 otherwise. */
    let leaptAt = 0;
    /** Sitting on the giant pigeon's back, as far as we know: from the moment we jump, we aren't. */
    const aboard = () => !self && !leaptAt && latest?.phase === 'ready' && !!latest.players.find((p) => p.id === me)?.riding;
    /** Seconds into the ride, as our screen shows it, or -1 with no ride. */
    const rideNow = (now: number, ride: RideView | null | undefined = latest?.ride) => (ride ? (playback(now) - ride[4]) / 1000 : -1);
    /** How much the camera is still on its way in from the pigeon's view, 1 to 0, and how far off it started. */
    let leaping = 0;
    const rideEye = new THREE.Vector3();
    const leapOff = new THREE.Vector3();
    /** The vehicle we're driving, moved by our own browser (see self.ts), or null. When we last looked about in it, and honked, in page time (ms). */
    let driving: DriveSelf | null = null;
    let drivingYaw = 0;
    /** The vehicle we're a passenger in, as it's drawn this frame, or null; whether the server says we are, since when, and the way it faced on the last frame. */
    let lift: Seen | null = null;
    let lifted = false;
    let liftedSince = 0;
    let liftYaw: number | null = null;
    /** How far out the camera has moved to see over it, 0 to 1. */
    let seatOut = 0;
    let lookedAt = -Infinity;
    let honkedAt = -Infinity;
    let shown: Spot = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0 };
    let slack = { x: 0, y: 0, z: 0 };
    const view = { yaw: 0, pitch: 0 };
    let aimed = false;
    /** The weapon we're holding, which we change before the server hears about it. */
    let weapon = 0;
    let serverWeapon = 0;
    /** Our own shots since the server's last count, so the ammo on screen keeps up with the trigger. */
    const guess = new LoadedGuess();
    /** Until when "Low ammo!" shows over the crosshair, in page time (ms), and whether the gun we're holding was low. */
    let lowUntil = 0;
    let wasLow = false;
    /** When we last said that ammo boxes are no use without a gun, in page time (ms). */
    let saidNoGun = -Infinity;
    let watching: string | null = null;
    /** Our own ghost, once we're back as one. A ghost just floats: it never watches anyone. */
    let ghostSelf: GhostSelf | null = null;
    /** When we came back as a ghost, in page time (ms): the banner says so for a few seconds. */
    let ghostSince = 0;
    const floating = () => !!ghostSelf;
    /** As a ghost, when we can next drop a gift and slime someone, in page time (ms), and whether we've played the slime's "ready" sound. */
    let giftReadyAt = 0;
    let slimeReadyAt = 0;
    let slimeRang = true;
    /** When the slime on our screen has dripped off, in page time (ms). */
    let slimeUntil = 0;
    /** With easy controls: when Space went down (page time, ms, or -1), and until when a tap floats us up. */
    let spaceSince = -1;
    let tapRiseUntil = 0;
    let hurtLevel = 0;
    let recoil = 0;
    let bob = 0;
    /** Whether you're out dancing in a disco storm, and how much your gun is dancing (0 to 1). */
    let meDancing = false;
    let groove = 0;
    let discoBeat = -1;

    function onPress(press: Press) {
      if (press === 'sprint') {
        padSprint = !!self;
        return;
      }
      // The dance wheel, while it's open, gets first go at number keys and the d-pad.
      if (wheelUntil) {
        const pick = wheelPick(press);
        if (pick) {
          startDance(pick);
          return;
        }
        openWheel(false);
        if (press === 'emote') return;
      }
      if (press === 'emote' || press === 'up') {
        if (canDance()) openWheel(true);
        return;
      }
      if (press === 'down' || press === 'disguise') {
        tryHide();
        return;
      }
      if (press === 'shoulder') {
        if (pov !== 'third') return;
        shoulderWant = -shoulderWant;
        showToast(shoulderWant > 0 ? 'Camera over your right shoulder' : 'Camera over your left shoulder');
        return;
      }
      if (press === 'view') {
        setView(pov === 'third' ? 'first' : 'third');
        showToast(pov === 'third' ? '3rd person view' : '1st person view');
        return;
      }
      if (press === 'auto') {
        takeTip();
        return;
      }
      if (press === 'quality') {
        showToast(`Quality: ${QUALITY_NAMES[nextQuality()]}`);
        return;
      }
      if (typeof press === 'number') {
        if (latest?.phase === 'pick') castVote(press);
        else choose(press);
        return;
      }
      if (latest?.phase === 'pick') {
        // Swapping moves along the maps, and jumping votes for the one picked.
        if (press === 'next' || press === 'prev') {
          focusCard = (focusCard + (press === 'prev' ? -1 : 1) + CHOICES.length) % CHOICES.length;
        } else if (press === 'jump') {
          castVote(focusCard);
        }
        return;
      }
      if (ghostSelf && latest?.phase === 'play') {
        // A ghost just floats: only the gift does anything here (watching others is gone).
        if (press === 'gift' || press === 'reload') dropGift();
        return;
      }
      if (press === 'gift') return;
      if (press === 'reload') {
        // Next to something you can use, □ does that instead.
        // A passenger holds it to get out, so a tap still reloads, if there's anything to load.
        if (lifted) {
          if (couldReload(performance.now()) && useThing?.kind !== 'take') tryReload();
        } else if (!(controls.pad && useThing) && !driving) tryReload();
        return;
      }
      if (!latest || (latest.phase !== 'play' && latest.phase !== 'ready')) return;
      if (aboard()) {
        if (press === 'jump') leap();
        return;
      }
      if (!self) {
        // Out of the game: these watch someone else instead (but not while a ghost is on its way).
        if ((press === 'jump' || press === 'next') && mayWatch(!!ghostSelf, solo, latest.phase)) watchNext();
        return;
      }
      if (driving) {
        // Both hands on the wheel: Jump honks, and there's nothing to swap or shoot.
        if (press === 'jump' && performance.now() - honkedAt > HONK_EVERY * 1000) {
          honkedAt = performance.now();
          sounds.honk(driving.kind, 1);
          send({ press: 'jump' });
        }
        return;
      }
      if (press === 'jump' && lift) {
        // Passengers can lean over and honk too.
        if (performance.now() - honkedAt > HONK_EVERY * 1000) {
          honkedAt = performance.now();
          sounds.honk(lift.kind, 1);
          send({ press: 'jump' });
        }
        return;
      }
      const dry = latest.players.find((p) => p.id === me)?.washed === 0;
      if (press === 'jump' && dry && !inBubble && self.jump()) {
        // Jumping stops a dance, and a disguise: the server stops it when it hears about the jump.
        myDance = 0;
        shed();
        send({ press: 'jump' });
      }
      if (press === 'next' || press === 'prev') {
        const mine = latest.players.find((p) => p.id === me);
        if (!mine) return;
        for (let step = 1; step < WEAPONS.length; step++) {
          const i = (weapon + (press === 'next' ? step : -step) + WEAPONS.length) % WEAPONS.length;
          if (canHold(mine, i)) {
            choose(i);
            break;
          }
        }
      }
    }
    /** Jump off the giant pigeon, straight away: the server lets us off where our screen showed it. */
    function leap() {
      const mine = latest?.players.find((p) => p.id === me);
      const now = performance.now();
      if (!mine || !arena || rideNow(now) < RIDE_BOARD) return;
      send({ press: 'jump', view: Math.round(playback(now)) });
      const { x, y, z } = friendAt(me, around(history, playback(now)), mine);
      self = new Self(arena, { ...mine, x, y, z, vy: 0, gliding: true });
      slack = { x: 0, y: shown.y - y, z: 0 };
      leaptAt = now;
      sounds.play('leap');
      effects.feathers(x, y, z, 8, 0.8);
    }
    /** Asks the server to turn us into the disguise we carry, or says why not. */
    function tryHide() {
      const mine = latest?.players.find((p) => p.id === me);
      if (!self || !arena || !mine || (latest?.phase !== 'play' && latest?.phase !== 'ready')) return;
      const now = performance.now();
      if (driving) showToast('A bush can\'t drive! Get out first');
      else if (lifted) showToast('Nobody gives a bush a lift! Get out first');
      else if (!mine.disguise) showToast('🥸 No disguise yet! Look for a toy bush or crate in funny glasses');
      else if (hidingAs) showToast('You\'re hiding already! Move, jump or shoot to come out');
      else if (now < costumeReadyAt) showToast(`Your disguise is ready in ${Math.ceil((costumeReadyAt - now) / 1000)} s`);
      else if (Math.hypot(...controls.stick) > DANCE_STOP_MOVE || controls.firing) showToast('Stand still to hide!');
      else if (self.gliding || self.flight.rising || mine.washed !== 0 || inBubble || slidingNow || !isGrounded(arena, self.body, true)) showToast('You can only hide with your feet on the ground');
      else send({ disguise: true });
    }
    /** Out of our disguise, straight away, with a puff: the server ends it when it hears what we did. */
    function shed() {
      if (!hidingAs) return;
      shedProp = hidingAs.id;
      shedAt = performance.now();
      costumeReadyAt = shedAt + DISGUISE_AGAIN * 1000;
      hidingAs = null;
      effects.costume(shown.x, shown.y, shown.z);
      sounds.play('undisguise');
    }
    /** As a ghost, drop a gift if one's ready. */
    function dropGift() {
      if (!floating() || latest?.phase !== 'play' || performance.now() < giftReadyAt) return;
      send({ gift: true });
      // The server says when the next one's ready; until it does, don't send another.
      giftReadyAt = performance.now() + 1000;
    }
    /** Whether we could swap to a weapon: we have it, and with limited ammo it isn't empty. */
    function canHold(mine: PlayerView, i: number): boolean {
      if (!latest?.limited) return hasWeapon(mine.owned, i);
      return isUsable(mine.owned, WEAPONS.map((_, w): Rounds => roundsOf(mine, w)), i);
    }
    /** What the server last said is in a gun: [loaded, spare]. */
    function roundsOf(mine: PlayerView, w: number): Rounds {
      const found = mine.ammo.find((a) => a[0] === w);
      return found ? [found[1], found[2]] : [0, 0];
    }
    /** What's in the gun we're holding right now, counting shots the server hasn't answered yet, or null if it never runs out. */
    function roundsNow(now: number): Rounds | null {
      const mine = latest?.players.find((p) => p.id === me);
      if (!mine || !latest?.limited || !ammoSpec(weapon)) return null;
      const [loaded, spare] = roundsOf(mine, weapon);
      return [guess.left(loaded, now, lag + TICK_MS), spare];
    }
    /** How far we are into reloading the gun we're holding, 0 to 1, or null. */
    const reloadNow = (now: number) => (self ? actors.get(me)!.reload.at(weapon, now) : null);
    /** Whether there's room in the gun we're holding, and something to fill it with. */
    function couldReload(now: number): boolean {
      const rounds = roundsNow(now);
      return !!rounds && rounds[1] > 0 && rounds[0] < ammoSpec(weapon)!.clip;
    }
    /** Asks the server to reload, or says why not. */
    function tryReload() {
      if (!self || !latest || (latest.phase !== 'play' && latest.phase !== 'ready')) return;
      const now = performance.now();
      const spec = ammoSpec(weapon);
      const rounds = roundsNow(now);
      if (!latest.limited) showToast('No reloading with endless ammo! 😎');
      else if (weapon === MALLET) showToast('Nobody reloads a mallet! 🔨');
      else if (!spec || !rounds || myDance || reloadNow(now) !== null) return;
      else if (rounds[0] >= spec.clip) showToast(`The ${SPECS[WEAPONS[weapon]!].name} is full already`);
      else if (rounds[1] <= 0) showToast('No spare ammo! Look for a red ammo box');
      else send({ reload: true });
    }
    function choose(i: number) {
      const mine = latest?.players.find((p) => p.id === me);
      if (!mine || !self || driving || !hasWeapon(mine.owned, i) || i === weapon) return;
      if (!canHold(mine, i)) {
        showToast(`The ${SPECS[WEAPONS[i]!].name} is empty! Look for a red ammo box`);
        return;
      }
      weapon = i;
      guess.clear();
      send({ weapon: i });
      sounds.click();
    }

    const controls = createControls(wrap, el('nr-stick', wrap), onPress, (dx, dy) => {
      if (!self && !floating() && !aboard() && !isDown()) return;
      const zoomed = camera.fov / baseFov;
      const turn = (controls.locked ? MOUSE_TURN : TOUCH_TURN) * zoomed;
      view.yaw -= dx * turn;
      view.pitch = clamp(view.pitch - dy * turn, -1.45, 1.45);
      lookedAt = performance.now();
    }, () => easy);

    /** Whether we're knocked down, waiting for a teammate (see teams.ts). We can still look round. */
    const isDown = () => (latest?.players.find((p) => p.id === me)?.down ?? 0) > 0;

    let toastTimer = 0;
    function showToast(text: string, lasts = 2200) {
      setText(toast, text);
      toast.hidden = false;
      clearTimeout(toastTimer);
      toastTimer = window.setTimeout(() => { toast.hidden = true; }, lasts);
    }

    /** Which way the controls point, as [x, z] across the ground. */
    /** From your feet to your eyes: lower while you slide or sit in a vehicle, as the server has it, and scaled when you're tiny or giant. */
    function eyeHeight(): number {
      if (lift) return SEATED_EYE * myScale;
      return (EYE - (EYE - SLIDE_EYE) * lowered) * myScale;
    }

    /**
     * The magic mushroom caps that bounce for our own player right now: timed like gravityNow,
     * so we bounce when the server does (see mushrooms.ts).
     */
    function capsNow(now: number): Cap[] {
      const sprouted = latest?.mushrooms;
      if (sprouted === null || sprouted === undefined || latest?.phase !== 'play') return [];
      if (!areUp((now - timing.offset + lag - sprouted) / 1000)) return [];
      return latest.shrooms.filter((m) => m[1] === 0).map(([id, , x, y, z]) => ({ id, x, y, z }));
    }

    function wantedMove(): [number, number] {
      const [x, y] = controls.stick;
      const walking = !!self && (latest?.phase === 'play' || latest?.phase === 'ready');
      if (!walking && !floating()) return [0, 0];
      const sin = Math.sin(view.yaw);
      const cos = Math.cos(view.yaw);
      // With easy controls, left and right turn instead (see the frame loop), so up always walks straight ahead.
      if (easy) return [y * sin, y * cos];
      return [y * sin - x * cos, y * cos + x * sin];
    }

    /** Gently steers your aim onto someone near the crosshair, for touch screens, controllers and easy controls. */
    function helpAim(dt: number, others: Map<string, Spot>, aliens: Map<number, Spot>, gnomes: Map<number, Spot & { mode: number }>) {
      if (!(easy || touch || controls.pad) || !self || !arena || driving) return;
      const reach = easy ? 0.3 : 0.12;
      const eye = { x: shown.x, y: shown.y + eyeHeight(), z: shown.z };
      // In 3rd person the crosshair is the middle of the camera's view, so steer it from there.
      const from = behind ? cameraSpot(view.yaw, aimedNow()) : eye;
      let best: { yaw: number; pitch: number } | null = null;
      let bestOff = reach;
      const targets: [Spot, number][] = [
        // Not onto anyone in a bubble: popping it only lets them down gently.
        ...[...others.values()].filter((o) => !o.caught).map((o): [Spot, number] => [o, 1.1 * (o.scale ?? 1)]),
        ...[...aliens.values()].filter((a) => !a.caught).map((a): [Spot, number] => [a, 0.8]),
        ...[...gnomes.values()].filter((g) => g.mode !== 2).map((g): [Spot, number] => [g, GNOME_HEIGHT * 0.5]),
      ];
      const chest = (at: Spot, up: number) => at.y + up;
      for (const [at, up] of targets) {
        const dx = at.x - from.x;
        const dz = at.z - from.z;
        const flat = Math.hypot(dx, dz);
        if (flat > 90 || flat < 0.5 || Math.hypot(at.x - eye.x, at.z - eye.z) < 0.5) continue;
        const yaw = Math.atan2(dx, dz);
        const off = Math.abs(angleTo(view.yaw, yaw));
        if (off >= bestOff || !canSee(arena, eye.x, eye.y, eye.z, at.x, chest(at, up), at.z)) continue;
        bestOff = off;
        best = { yaw, pitch: Math.atan2(chest(at, up) - from.y, flat) };
      }
      if (best) {
        view.pitch += (best.pitch - view.pitch) * (1 - Math.exp(-6 * dt));
        if (easy) view.yaw += angleTo(view.yaw, best.yaw) * (1 - Math.exp(-2.5 * dt));
      } else if (easy) {
        // Level, or looking down at where you're going to land while you float down.
        const rest = self.gliding ? RIDE_PITCH : 0;
        view.pitch += (rest - view.pitch) * (1 - Math.exp(-2 * dt));
      }
    }

    // --- Telling the server, and timing its answers ---

    /** Where the crosshair points, without the kick of recent shots: what the server fires along. */
    const aimedNow = () => aimedPitch(view.pitch, kicked);
    /**
     * Which way the server fires, from your eyes: in 1st person along the crosshair; in 3rd person
     * at whatever the crosshair, in the middle of the view from over your shoulder, is on (see
     * camera.ts). Worked out each frame by `takeAim`.
     */
    let aim = { yaw: 0, pitch: 0 };

    let sent = { move: [0, 0] as [number, number], yaw: 0, pitch: 0, fire: false, aiming: false, rise: 0, sprint: false, crouch: false, use: false, drive: [0, 0] as [number, number], delay: 0 };
    let sentAt = 0;
    let n = 0;
    const sentTimes = new Map<number, number>();
    /** How old the server's answers are, in milliseconds. */
    let lag = 80;

    function sendInput(move: [number, number], fire: boolean, aiming: boolean, now: number, rise = 0, sprint = false, crouch = false, use = false, drive: [number, number] = [0, 0]) {
      if (!self && !ghostSelf && !aboard()) return;
      const delay = timing.delay(now);
      const changed = fire !== sent.fire || aiming !== sent.aiming || rise !== sent.rise || sprint !== sent.sprint || crouch !== sent.crouch || use !== sent.use || Math.hypot(drive[0] - sent.drive[0], drive[1] - sent.drive[1]) > 0.04 || Math.hypot(move[0] - sent.move[0], move[1] - sent.move[1]) > 0.04
        || Math.abs(angleTo(sent.yaw, aim.yaw)) > 0.004 || Math.abs(sent.pitch - aim.pitch) > 0.004
        // The server goes on checking shots as far back as the last one of these said.
        || (fire && Math.abs(delay - sent.delay) > DELAY_MOVED);
      // The server lets go of anything it hasn't heard about for a moment, so keep saying it.
      const busy = fire || crouch || use || rise !== 0 || move[0] !== 0 || move[1] !== 0 || drive[0] !== 0 || drive[1] !== 0;
      if (now - sentAt < (changed ? SEND_EVERY_MS : busy ? REPEAT_MS : Infinity)) return;
      sent = { move, yaw: aim.yaw, pitch: aim.pitch, fire, aiming, rise, sprint, crouch, use, drive, delay };
      sentAt = now;
      sentTimes.set(++n, now);
      send({
        move, aim: [Math.round(aim.yaw * 1000) / 1000, Math.round(aim.pitch * 1000) / 1000], fire, aiming, n, view: Math.round(playback(now)),
        ...(rise !== 0 ? { rise } : {}),
        ...(sprint ? { sprint } : {}),
        ...(crouch ? { crouch } : {}),
        ...(use ? { use } : {}),
        ...(driving ? { drive: [Math.round(drive[0] * 100) / 100, Math.round(drive[1] * 100) / 100] as [number, number] } : {}),
      });
    }

    /**
     * Gravity for our own player, as a share of normal. We're ahead of the server by about our
     * lag, so this works out the server's time for the step we're taking now, and uses the same
     * gravityAt as the server, so a jump lands where the server says it does.
     */
    function gravityNow(now: number): number {
      const low = latest?.lowGravity;
      if (low === null || low === undefined || latest?.phase !== 'play') return 1;
      return gravityAt((now - timing.offset + lag - low) / 1000);
    }

    /**
     * While the tsunami is washing us along, a step that carries our own player with its front,
     * timed like gravityNow so it matches the server's. Otherwise undefined.
     */
    function washNow(now: number, mine: PlayerView) {
      const wave = latest?.tsunami;
      if (mine.washed !== 1 || !wave || !arena) return undefined;
      const front = frontAt((now - timing.offset + lag - wave[0]) / 1000);
      const ground = arena;
      return (body: { x: number; y: number; z: number }) => {
        // Washed up a hill, the server lets go of us, so we stop here too.
        if (groundAt(ground, body.x, body.z) < TSUNAMI_DEPTH) carry(ground, body, wave[1], front);
      };
    }

    /** The state for server time `at`, here now, is the first to use the input we numbered `seen`. */
    function timeAnswer(seen: number, at: number, now: number) {
      const sentThen = sentTimes.get(seen);
      if (sentThen === undefined) return;
      lag += (Math.min(600, now - sentThen) - lag) * 0.15;
      timing.answer(sentThen, at);
      for (const key of sentTimes.keys()) if (key <= seen) sentTimes.delete(key);
    }

    // --- Working out where things are right now ---

    /** As low as anyone could be at (x, z): 0, or the ground in a valley. */
    const lowAt = (x: number, z: number) => (arena && arena.deepest < 0 ? Math.min(0, groundAt(arena, x, z)) : 0);

    type Moment = ReturnType<typeof around<State>>;
    function friendAt(id: string, moment: Moment, now: PlayerView): Spot {
      const b = moment.b.players.find((p) => p.id === id) ?? now;
      let a = moment.a.players.find((p) => p.id === id) ?? b;
      // Just out of a disguise: we were never told where they'd been.
      if (a.hidden) a = b;
      const smooth = Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z) < 3;
      const t = smooth ? moment.t : Math.min(1, moment.t);
      return {
        x: mix(a.x, b.x, t), y: Math.max(lowAt(mix(a.x, b.x, t), mix(a.z, b.z, t)), mix(a.y, b.y, t)), z: mix(a.z, b.z, t),
        yaw: mixAngle(a.yaw, b.yaw, Math.min(1, t)), pitch: mix(a.pitch, b.pitch, Math.min(1, t)),
      };
    }

    // --- Firing, as seen from here ---

    let nextShot = 0;
    const eye = new THREE.Vector3();
    const forward = new THREE.Vector3();
    const muzzle = new THREE.Vector3();
    const target = new THREE.Vector3();

    /** Where the barrel of the gun in your hands would be, out in the world. */
    function handMuzzle(out: THREE.Vector3): THREE.Vector3 {
      // From behind, shots come out of your own body's gun.
      const body = actors.get(me);
      if (behind && body?.root.visible) {
        body.root.updateMatrixWorld(true);
        return body.person.muzzle(out);
      }
      // Looking through the scope, it starts just below the middle of the view.
      if (zoomedIn) return out.set(...viewPoint(eye, view.yaw, view.pitch, SCOPE_MUZZLE.right, SCOPE_MUZZLE.up, SCOPE_MUZZLE.ahead));
      // Otherwise it's the end of the gun model's barrel, where it's drawn: this gun's own muzzle, in the hand's space.
      const gun = handGuns.get(WEAPONS[weapon]!)!;
      hand.updateMatrixWorld(true);
      gun.group.localToWorld(out.copy(gun.muzzle));
      // The hand is drawn through its own lens; move the point so it lines up through the view's.
      const scale = lensScale(camera.fov);
      return out.set(...viewPoint(eye, view.yaw, view.pitch, out.x * scale, out.y * scale, -out.z));
    }

    /**
     * How far a shot from `o` along `d` goes before it hits the world or someone (or something)
     * in it, up to `range`, and whether what it hit is someone a hit counts on.
     */
    function shotReach(
      o: readonly [number, number, number], d: readonly [number, number, number], range: number,
      others: Map<string, Spot>, aliens: Map<number, Spot>, gnomes: Map<number, Spot & { mode: number }>,
    ) {
      const [ox, oy, oz] = o;
      const [dx, dy, dz] = d;
      let reach = arena ? rayHit(arena, ox, oy, oz, dx, dy, dz, range) : range;
      let struck = false;
      for (const [, at] of others) {
        const scale = at.scale ?? 1;
        const t = hitPerson(o, d, ...targetOf(at, (at.seated ? SEATED : at.low ? SLIDE_HEIGHT : HEIGHT) * scale, scale));
        if (t !== null && t < reach) {
          reach = t;
          struck = true;
        }
      }
      // Whatever someone has turned into stops shots like the rest of the map. Only the server says whether it was someone.
      for (const prop of props) {
        if (prop.id === hidingAs?.id) continue;
        for (const shape of shapesOfProp(prop)) {
          const t = hitShape(o, d, shape);
          if (t === null || t >= reach) continue;
          reach = t;
          struck = false;
        }
      }
      for (const [, at] of aliens) {
        const t = hitPerson(o, d, ...targetOf(at, ALIEN_HEIGHT));
        if (t !== null && t < reach) {
          reach = t;
          struck = true;
        }
      }
      for (const [, at] of gnomes) {
        if (at.mode === 2) continue;
        const t = hitPerson(o, d, [at.x, at.y, at.z], GNOME_HEIGHT, GNOME_HIT_RADIUS);
        if (t !== null && t < reach) {
          reach = t;
          struck = true;
        }
      }
      // Vehicles stop shots low down, but for our own team's and the one we're in. A hit on one counts, so it's marked.
      const mine = latest?.players.find((p) => p.id === me);
      for (const v of vehicles) {
        if (v.id === lift?.id || latest?.players.some((p) => (p.id === v.driver || p.id === v.passenger) && mine && areMates(p, mine))) continue;
        for (const c of circlesOf(v, v.kind)) {
          const t = hitPerson(o, d, [c.x, v.y, c.z], VEHICLES[v.kind].body, VEHICLES[v.kind].radius);
          if (t === null || t >= reach) continue;
          reach = t;
          struck = true;
        }
      }
      if (squatchSpot) {
        const t = hitPerson(o, d, [squatchSpot.x, squatchSpot.y, squatchSpot.z], SQUATCH_HEIGHT, SQUATCH_RADIUS);
        if (t !== null && t < reach) reach = t;
      }
      for (const [id, at] of animalSpots) {
        const kind = ANIMALS[ZOO_KINDS[id] ?? 'gorilla'];
        const t = hitPerson(o, d, [at.x, at.y, at.z], kind.height, kind.radius);
        if (t !== null && t < reach) {
          reach = t;
          struck = false;
        }
      }
      if (pigeonSpot && (latest?.pigeon?.[4] ?? 3) <= 2) {
        const t = hitPerson(o, d, [pigeonSpot.x, pigeonSpot.y, pigeonSpot.z], PIGEON_HEIGHT, PIGEON_RADIUS);
        if (t !== null && t < reach) {
          reach = t;
          struck = true;
        }
      }
      for (const tentacle of latest?.tentacles ?? []) {
        for (const part of partsOf(fromView(arena!, tentacle))) {
          const t = hitPerson(o, d, [part.x, part.y, part.z], part.height, KRAKEN_RADIUS);
          if (t !== null && t < reach) {
            reach = t;
            struck = true;
          }
        }
      }
      return { reach, struck };
    }

    /** Where the 3rd-person camera sits, looking this way: over your shoulder, pulled in front of any wall behind you. */
    function shoulderSpot(yaw: number, pitch: number) {
      const back = shoulderOffset(yaw, pitch, shoulderZoom, shoulderSide, seatOut);
      const k = Math.min(1, pulled / Math.hypot(...back));
      return { x: eye.x + back[0] * k, y: eye.y + back[1] * k, z: eye.z + back[2] * k };
    }

    /** Where the camera sits while we're hiding, looking this way: out behind what we are, so we can see it, in front of any wall. */
    function hidingSpot(as: Prop, yaw: number, pitch: number) {
      const { look, back, up } = DISGUISE_LOOKS[as.kind];
      const middle = { x: eye.x, y: shown.y + look, z: eye.z };
      const [x, y, z] = viewPoint(middle, yaw, pitch, 0, up, -back);
      const [dx, dy, dz] = [x - middle.x, y - middle.y, z - middle.z];
      const length = Math.hypot(dx, dy, dz);
      const room = arena ? rayHit(arena, middle.x, middle.y, middle.z, dx / length, dy / length, dz / length, length) : length;
      const k = Math.max(0.05, Math.min(length, room - THIRD_GAP) / length);
      return { x: middle.x + dx * k, y: middle.y + dy * k, z: middle.z + dz * k };
    }
    /** Where the camera sits behind the vehicle we're driving, in front of any wall. */
    function chaseSpot(kind: DriveSelf['kind']) {
      const { back, up } = CHASE[kind];
      const middle = { x: shown.x, y: shown.y + 1, z: shown.z };
      const [x, y, z] = viewPoint(middle, view.yaw, view.pitch, 0, up, -back);
      const [dx, dy, dz] = [x - middle.x, y - middle.y, z - middle.z];
      const length = Math.hypot(dx, dy, dz);
      const room = arena ? rayHit(arena, middle.x, middle.y, middle.z, dx / length, dy / length, dz / length, length) : length;
      // It pulls in at once, so it never sees through a wall, and eases back out.
      chased = chased <= 0 ? Math.min(length, room - THIRD_GAP) : pullOut(chased, room, length, frameTime);
      const k = Math.max(0.15, chased / length);
      return { x: middle.x + dx * k, y: middle.y + dy * k, z: middle.z + dz * k };
    }
    /** How far out it is now, or 0 while we aren't driving; and how long this frame is, in seconds. */
    let chased = 0;
    let frameTime = 0;
    /** Where the camera behind us sits, hiding or not. */
    const cameraSpot = (yaw: number, pitch: number) => (hidingAs ? hidingSpot(hidingAs, yaw, pitch) : shoulderSpot(yaw, pitch));

    /** Works out `aim`, and marks the crosshair when cover in front of you would stop the shot. */
    function takeAim(others: Map<string, Spot>, aliens: Map<number, Spot>, gnomes: Map<number, Spot & { mode: number }>) {
      const pitch = aimedNow();
      if (!behind || !self) {
        aim = { yaw: view.yaw, pitch };
        cross.classList.remove('is-blocked');
        return;
      }
      const found = crosshairAim(
        eye, cameraSpot(view.yaw, pitch), view.yaw, pitch, (o, d, far) => shotReach(o, d, far, others, aliens, gnomes).reach,
      );
      aim = { yaw: found.yaw, pitch: found.pitch };
      const ground = arena;
      const blocked = !!ground && blockedShot(eye, found, (o, d, far) => rayHit(ground, o[0], o[1], o[2], d[0], d[1], d[2], far));
      cross.classList.toggle('is-blocked', blocked);
    }

    function fireLocally(now: number, others: Map<string, Spot>, aliens: Map<number, Spot>, gnomes: Map<number, Spot & { mode: number }>) {
      const id = WEAPONS[weapon]!;
      const spec = SPECS[id];
      const rounds = roundsNow(now);
      const ready = !rounds || (rounds[0] > 0 && reloadNow(now) === null);
      const firing = controls.firing && !!self && !!arena && latest?.phase === 'play' && !myDance && !inBubble && !driving && ready;
      if (!firing) {
        nextShot = Math.max(nextShot, now);
        return;
      }
      if (nextShot < now - TICK_MS) nextShot = now;
      if (id === 'flame') effects.flame(handMuzzle(muzzle), new THREE.Vector3(...aimDirection(aim.yaw, aim.pitch)), 4);
      while (nextShot <= now) {
        nextShot += spec.every * 1000;
        if (id === 'flame') continue;
        // One less in the gun. The last one goes, and then it's the server's turn to reload it.
        if (rounds) {
          if (rounds[0]-- <= 0) break;
          guess.shot(now);
        }
        sounds.fire(id);
        if (id === 'mallet') {
          // The server says what it bonks.
          swungAt = now;
          actors.get(me)?.swing();
          continue;
        }
        recoil = Math.min(1, recoil + (id === 'smg' ? 0.35 : 1));
        const kick = KICK[id] * (0.6 + Math.random() * 0.4) * (aiming ? AIM_STEADY : 1);
        // The shot goes where the crosshair was pointing, before the gun kicked up.
        const shotPitch = aim.pitch;
        // The tracer and the flash start from the barrel where it is as you fire, before the kick.
        const from = handMuzzle(muzzle);
        view.pitch = clamp(view.pitch + kick, -1.45, 1.45);
        kicked += kick;
        if (id === 'bubble') {
          effects.bubblePop(from.x, from.y, from.z, 0.15);
          continue;
        }
        handFlash.visible = true;
        flashUntil = now + 50;
        if (behind) effects.flash(from, id === 'shotgun' ? 0.35 : 0.22);
        // HD: your shot lights up the world in front of you for a moment, more so at night.
        const lit = from.clone().addScaledVector(forward, 0.6);
        const nightNow = darkAt(latest?.night == null ? -1 : (playback(now) - latest.night) / 1000);
        effects.glow(lit.x, lit.y, lit.z, (id === 'smg' ? 10 : 22) * (1 + nightNow), 12 * (1 + 0.5 * nightNow), 0.06 + 0.04 * nightNow);
        if (id === 'rpg') continue;
        const spread = spreadOf(spec, aiming);
        for (let i = 0; i < spec.pellets; i++) {
          const [dx, dy, dz] = aimDirection(
            aim.yaw + (Math.random() - 0.5) * 2 * spread, shotPitch + (Math.random() - 0.5) * 2 * spread,
          );
          const { reach, struck } = shotReach([eye.x, eye.y, eye.z], [dx, dy, dz], spec.range, others, aliens, gnomes);
          target.set(eye.x + dx * reach, eye.y + dy * reach, eye.z + dz * reach);
          effects.tracer(from, target, id === 'sniper' ? 0.05 : 0.025, id === 'sniper' ? 0.25 : 0.07);
          if (reach < spec.range - 0.01) effects.sparks(target.x, target.y, target.z, struck ? 0xffe14d : 0xffffff, struck ? 6 : 4);
        }
      }
    }
    let flashUntil = 0;
    /** When you last swung your mallet, in page time (ms). */
    let swungAt = -Infinity;
    /** How far shots have kicked the view up. It settles back down by itself. */
    let kicked = 0;

    /**
     * Which way a ghost floats: 1 up, -1 down. Jump (Space, ✕ or the Jump button) goes up and
     * crouch (C or Shift, ○ or the Down button) goes down. With easy controls, a tap of Space
     * floats up a little and holding it goes down.
     */
    function ghostRise(now: number): number {
      const down = controls.sinking || touchDown ? 1 : 0;
      if (!easy) return (controls.rising || touchUp ? 1 : 0) - down;
      const space = controls.rising;
      if (space && spaceSince < 0) spaceSince = now;
      if (!space && spaceSince >= 0) {
        if (now - spaceSince < EASY_TAP * 1000) tapRiseUntil = now + EASY_TAP_RISE * 1000;
        spaceSince = -1;
      }
      const holding = spaceSince >= 0 && now - spaceSince >= EASY_TAP * 1000;
      return clamp((now < tapRiseUntil || touchUp ? 1 : 0) - (holding ? 1 : 0) - down, -1, 1);
    }

    function watchNext(step = 1) {
      const alive = latest?.players.filter((p) => p.alive && !p.hidden && p.id !== me) ?? [];
      if (alive.length === 0) return;
      const i = alive.findIndex((p) => p.id === watching);
      watching = alive[i < 0 ? 0 : (i + step + alive.length) % alive.length]!.id;
    }
    let wasFiring = false;
    /** Whether we're floating up in a bubble right now, timed like gravityNow so we fall when the server says we do. */
    let inBubble = false;
    /**
     * Sprinting from a controller: clicking L3 turns it on, and it stays on until you stop moving,
     * fire, aim or the bar runs out.
     */
    let padSprint = false;
    /** Whether we're sprinting right now (our own guess, ahead of the server), and the next footstep. */
    let sprintingNow = false;
    let nextFootstep = 0;
    /** Whether we're sliding right now (our own guess, ahead of the server), and how far down the view has dropped for it, 0 to 1. */
    let slidingNow = false;
    let lowered = 0;
    /** Who was sliding on the last frame, to hear others start. */
    const sliders = new Set<string>();
    /** The next puff of dust at each sprinting player's feet, in page time. */
    const dustAt = new Map<string, number>();

    // --- Every frame ---

    let lastFrame = performance.now();
    let slowness = 0;
    /** When the map has settled enough to judge how fast this device draws it, in page time. */
    let settleAt = Infinity;
    /** Whether Auto has saved how this round went. */
    let saved = false;

    /** Draws at this rung of the quality ladder, switching things on and off to match. */
    function applyRung(next: number) {
      rung = next;
      const on = (step: (typeof LADDER)[number]) => has(rung, step);
      world?.setRung(rung);
      crackwork.setLevel(levelAt(rung));
      scorches.setLevel(levelAt(rung));
      rubble.setLevel(levelAt(rung));
      setCladding(claddingAt(rung));
      detailHands();
      for (const model of [...pickupModels, ...dropModels.values()]) detailPickup(model, goodsDetail());
      renderer.shadowMap.enabled = on('shadows');
      effects.setDetail(on('bloom') && on('finish'), on('fireLights'));
      if (on('finish') && !pipeline) {
        pipeline = createPipeline(renderer, scene, camera, handScene, handCamera);
        pipeline.setPixelRatio(sharpness);
        pipeline.setSize(wrap.clientWidth || 1, wrap.clientHeight || 1);
      } else if (!on('finish') && pipeline) {
        pipeline.dispose();
        pipeline = null;
      }
      pipeline?.setBloom(on('bloom'));
      setSharpness(sharpnessAt());
      showQuality();
    }
    function setSharpness(next: number) {
      if (next === sharpness) return;
      sharpness = next;
      renderer.setPixelRatio(sharpness);
      pipeline?.setPixelRatio(sharpness);
      showStats();
    }

    /**
     * On Auto, if this device can't keep up, switches off the costliest thing still on, one step
     * at a time, then draws fewer pixels. Remembers where it got to for the next round.
     */
    function easeOff(frameTime: number) {
      slowness = addSlowness(slowness, frameTime);
      if (slowness < SLOW_FOR) return;
      if (rung > 0) applyRung(stepDown(rung));
      else if (below > LEAST_SHARPNESS) {
        below = Math.max(LEAST_SHARPNESS, below * SHARPNESS_STEP);
        setSharpness(sharpnessAt());
      } else return;
      slowness = 0;
      steppedDown = true;
      saveSettled();
    }
    function saveSettled() {
      if (quality !== 'auto') return;
      settled = settle(settledBefore, rung, below, steppedDown);
      try { localStorage.setItem(SETTLED_KEY, JSON.stringify(settled)); } catch { /* Private browsing. */ }
    }

    let firingBefore = false;
    let frame = requestAnimationFrame(function draw(now) {
      frame = requestAnimationFrame(draw);
      const elapsed = Math.max(0, now - lastFrame) / 1000;
      const dt = Math.min(0.05, elapsed);
      lastFrame = now;
      controls.poll();
      // No shooting while dancing: say so, the first time you try.
      if (controls.firing && !firingBefore && myDance) showToast('No shooting while dancing! Move to stop. 💃');
      firingBefore = controls.firing;
      renderer.clear();
      if (history.length > 0) timing.step(now);
      const state = latest;
      const mine = state?.players.find((p) => p.id === me);
      if (!state || !mine || !arena || !world || history.length === 0) return;
      // Only Auto steps down. A level picked by hand stays there, and a message says to try Auto.
      if (quality === 'auto' && canJudge(now, settleAt, state.phase)) easeOff(elapsed);
      tip.step(quality, elapsed, now, settleAt, state.phase);
      showTip();
      // A round that ended without slowing down counts as a calm one.
      if (state.phase === 'done' && !saved) {
        saved = true;
        saveSettled();
      }
      const time = now / 1000;
      const bubbled = self ? mine.caught : null;
      const bubbledFor = bubbled ? Math.max(0, (now - timing.offset + lag - bubbled[0]) / 1000) : 0;
      const wasInBubble = inBubble;
      inBubble = !!bubbled && bubbledFor < bubbled[2];
      // Our dance, put right by the server: it stops one when we're hit, and may never have started it.
      if (myDance) {
        if (mine.dance === myDance) myDanceSeen = true;
        else if (!mine.alive || (mine.dance === 0 && (myDanceSeen || now - myDanceAt > DANCE_CONFIRM))) myDance = 0;
      }
      if (wheelUntil && (now > wheelUntil || !canDance())) openWheel(false);

      const moment = around(history, playback(now));
      const lead = leadOf(history, playback(now));
      /** Someone else posed to go with where they're drawn: falling down, getting into a vehicle, sliding and so on as they get there. */
      const poseThen = (p: PlayerView): PlayerView => (p.id === me ? p
        : posed(p, lead.players.find((q) => q.id === p.id), moment.b.players.find((q) => q.id === p.id)));
      // The Forest's nightfall: how dark it is and how orange the sky, on the server's clock.
      const nightSince = state.night === null ? -1 : (playback(now) - state.night) / 1000;
      const dark = darkAt(nightSince);
      const sunset = sunsetAt(nightSince);
      while (history.length > 3 && history[1]!.at < playback(now)) history.shift();

      // Where everyone else is.
      const others = new Map<string, Spot>();
      /** Someone who has just hidden, as we last saw them: others are drawn a little in the past. Hidden for real, they're not in `others`. */
      const asSeen = (p: PlayerView) => (p.hidden ? moment.b.players.find((q) => q.id === p.id) ?? p : p);
      for (const newest of state.players) {
        const p = asSeen(newest);
        if (p.hidden || moment.b.players.find((q) => q.id === p.id)?.hidden) continue;
        if (p.id !== me && p.alive) others.set(p.id, { ...friendAt(p.id, moment, p), low: poseThen(p).sliding, seated: isAboard(p), scale: SIZE_SCALE[sizeOf(p.size)], caught: !!p.caught });
      }
      // Everyone knocked down, sitting where they fell. Nothing can hit them, so they aren't in `others`. And everyone we can hit: not our own team.
      const downed = new Map(state.players.filter((p) => p.down > 0 && p.id !== me).map((p) => [p.id, friendAt(p.id, moment, p)]));
      // Nor whoever's in the next seat.
      const spared = (p: PlayerView) => areMates(mine, p) || (mine.passenger >= 0 && (p.driving === mine.passenger || p.passenger === mine.passenger));
      const foes = mine.team < 0 && mine.passenger < 0 ? others : new Map([...others].filter(([id]) => !spared(state.players.find((p) => p.id === id) ?? mine)));
      // What anyone in disguise has turned into. Ours is drawn as soon as the server says so, and gone as soon as we stir.
      const myProp = self ? mine.disguise?.[1] ?? 0 : 0;
      if (myProp) lastProp = myProp;
      if (myProp === shedProp && now - shedAt > SHED_CONFIRM) shedProp = 0;
      const found = myProp && myProp !== shedProp ? state.props.find((p) => p[0] === myProp) : undefined;
      hidingAs = found ? propOf(found) : null;
      if (hidingAs && ((controls.firing && state.phase === 'play') || (useThing && (controls.using || touchUse)) || Math.hypot(...controls.stick) > DANCE_STOP_MOVE)) shed();
      props = moment.b.props.filter((p) => p[0] !== lastProp).map(propOf);
      if (hidingAs) props.push(hidingAs);
      world.setProps(props);

      // Every vehicle, gliding between updates too. Ours is put where we've driven it to, further down.
      const was = new Map(vehiclesIn(arena, moment.a).map((v) => [v.id, v]));
      vehicles = vehiclesIn(arena, moment.b).map((b) => {
        const a = was.get(b.id) ?? b;
        const t = Math.hypot(b.x - a.x, b.z - a.z) < 3 ? moment.t : Math.min(1, moment.t);
        return { ...b, x: mix(a.x, b.x, t), y: mix(a.y, b.y, t), z: mix(a.z, b.z, t), yaw: mixAngle(a.yaw, b.yaw, Math.min(1, t)) };
      });
      const parked = vehicles.filter((v) => v.id !== driving?.id);
      // As a passenger we're carried along by the one we're in, wherever it's drawn.
      lift = (self && lifted && !driving && vehicles.find((v) => v.id === mine.passenger)) || null;

      // And every alien, gliding between updates the same way.
      const aliens = new Map<number, Spot>();
      for (const b of moment.b.aliens) {
        const a = moment.a.aliens.find((o) => o[0] === b[0]) ?? b;
        const t = Math.hypot(b[1] - a[1], b[3] - a[3]) < 3 ? moment.t : Math.min(1, moment.t);
        aliens.set(b[0], {
          x: mix(a[1], b[1], t), y: Math.max(lowAt(mix(a[1], b[1], t), mix(a[3], b[3], t)), mix(a[2], b[2], t)), z: mix(a[3], b[3], t), yaw: mixAngle(a[4], b[4], Math.min(1, t)), pitch: 0,
          caught: b[6] === 3,
        });
      }

      // And the sasquatch.
      const sb = moment.b.squatch;
      const sa = moment.a.squatch ?? sb;
      squatchSpot = null;
      if (sb && sa) {
        const t = Math.min(1, moment.t);
        const [x, z] = [mix(sa[0], sb[0], t), mix(sa[2], sb[2], t)];
        squatchSpot = { x, y: Math.max(lowAt(x, z), mix(sa[1], sb[1], t)), z, yaw: mixAngle(sa[3], sb[3], t), pitch: 0 };
      }
      if (squatchSpot && sb) {
        squatchActor ??= createSquatchActor(scene);
        squatchActor.show(squatchSpot, sb[4] === 0, dt, time, bigDetail);
      } else {
        squatchActor?.hide();
      }

      // And the pigeon, if it's here. It moves fast when it swoops, so it always glides.
      const gb = moment.b.pigeon;
      const ga = moment.a.pigeon ?? gb;
      const gt = Math.min(1, moment.t);
      pigeonSpot = gb && ga ? {
        x: mix(ga[0], gb[0], gt), y: mix(ga[1], gb[1], gt), z: mix(ga[2], gb[2], gt), yaw: mixAngle(ga[3], gb[3], gt), pitch: 0,
      } : null;
      if (pigeonSpot && gb) {
        pigeonActor ??= createPigeonActor(scene);
        pigeonActor.show(pigeonSpot, gb[4], dt, time, bigDetail);
      } else {
        pigeonActor?.hide();
      }

      // And the zoo animals, gliding between updates too.
      animalSpots = new Map();
      for (const b of moment.b.animals) {
        const a = moment.a.animals.find((o) => o[0] === b[0]) ?? b;
        const t = Math.min(1, moment.t);
        const [x, y, z] = [mix(a[1], b[1], t), Math.max(lowAt(mix(a[1], b[1], t), mix(a[3], b[3], t)), mix(a[2], b[2], t)), mix(a[3], b[3], t)];
        const air = arena ? y - floorAt(arena, x, z, y + 0.01) : 0;
        animalSpots.set(b[0], { x, y, z, yaw: mixAngle(a[4], b[4], t), pitch: 0, mode: b[5], air });
      }
      if (animalSpots.size > 0) zooActors ??= createZooActors(scene);
      zooActors?.show(animalSpots, dt, time, bigDetail);

      // The magic mushroom ring, growing and shrinking on the server's clock.
      const sprouted = state.mushrooms;
      if (sprouted !== null) shroomRing ??= createMushroomRing(scene, arena!);
      shroomRing?.show(state.shrooms, sprouted === null ? 0 : grownAt((playback(now) - sprouted) / 1000), dark, dt, time, watchingSpot ?? shown, goodsDetail);

      // And the garden gnomes that have come alive, gliding between updates like the aliens.
      gnomeSpots = new Map();
      for (const b of moment.b.gnomes) {
        const a = moment.a.gnomes.find((o) => o[0] === b[0]) ?? b;
        const t = Math.min(1, moment.t);
        gnomeSpots.set(b[0], {
          x: mix(a[1], b[1], t), y: Math.max(lowAt(mix(a[1], b[1], t), mix(a[3], b[3], t)), mix(a[2], b[2], t)), z: mix(a[3], b[3], t), yaw: mixAngle(a[4], b[4], t), pitch: 0, mode: b[5],
        });
      }
      if (gnomeView) {
        const viewer = watchingSpot ?? shown;
        gnomeView.ornaments(viewer.x, viewer.z, moment.b.gnomeSpots, props.filter((p) => p.kind === 'gnome'), crowdOf, bestDetail(rung));
        gnomeView.draw(gnomeSpots, dt, time, crowdOf);
      }

      // And the pirates, while their ship, a cannonball or their treasure is about.
      if (moment.b.ship || moment.b.chest || moment.b.cannonballs.length > 0) {
        pirates ??= createPirates(scene, arena!, effects);
        pirates.draw(moment.a, moment.b, moment.t, dt, time, bigDetail);
      } else {
        pirates?.hide();
      }

      // And the tsunami, timed by the server's clock like everyone in it.
      const wave = moment.b.tsunami;
      if (wave) {
        tsunami ??= createTsunami(scene, effects);
        const viewer = watchingSpot ?? shown;
        tsunami.draw((playback(now) - wave[0]) / 1000, wave[1], viewer.x, viewer.z, time, bestDetail(rung));
      } else {
        tsunami?.hide();
      }

      // And the kraken's tentacles, while any are out of the water.
      if (moment.b.tentacles.length > 0) {
        kraken ??= createKraken(scene, arena!);
        kraken.draw(moment.a.tentacles, moment.b.tentacles, moment.t, dt, time, bigDetail);
      } else {
        kraken?.hide();
      }

      // And the chickens and their eggs, while there are any.
      if (moment.b.chickens.length > 0 || moment.b.eggs.length > 0) {
        chickens ??= createChickens(scene, arena!);
        chickens.draw(moment.a, moment.b, moment.t, dt, time, crowdOf);
      } else {
        chickens?.hide();
      }

      const steering = !!self || floating() || aboard() || isDown();
      if (steering && easy && !driving) view.yaw -= controls.stick[0] * EASY_TURN * dt;
      if (steering) {
        const [lookX, lookY] = controls.look;
        const zoomed = camera.fov / baseFov;
        view.yaw -= lookX * PAD_TURN * zoomed * dt;
        view.pitch = clamp(view.pitch - lookY * PAD_TILT * zoomed * dt, -1.45, 1.45);
        if (lookX !== 0 || lookY !== 0) lookedAt = now;
      }
      if (driving) {
        // The view turns with what we're driving, and swings back round behind it once we've stopped looking about.
        view.yaw += angleTo(drivingYaw, driving.body.yaw);
        drivingYaw = driving.body.yaw;
        if (now - lookedAt > CHASE_WAIT * 1000) {
          const back = 1 - Math.exp(-CHASE_TURN * dt);
          view.yaw += angleTo(view.yaw, driving.body.yaw) * back;
          view.pitch += (CHASE_PITCH - view.pitch) * back;
        }
      }
      // A passenger's view turns with it too, but not while they're taking aim.
      if (lift && liftYaw !== null && !controls.firing && !controls.aiming && !controls.zooming) view.yaw += angleTo(liftYaw, lift.yaw);
      liftYaw = lift ? lift.yaw : null;
      const settle = kicked * (1 - Math.exp(-5 * dt));
      view.pitch -= settle;
      kicked -= settle;
      helpAim(dt, foes, aliens, gnomeSpots);
      // Hiding, a stick that's nearly still doesn't creep us along: anything more has ended it already.
      const move: [number, number] = inBubble || hidingAs || driving || lift ? [0, 0] : wantedMove();
      const drive = driving && (state.phase !== 'pick') ? driveFrom(controls.stick, controls.gas, controls.brake) : [0, 0] as [number, number];
      // Moving stops a dance: the server stops it when it hears we're moving.
      if (myDance && Math.hypot(move[0], move[1]) > DANCE_STOP_MOVE) myDance = 0;
      const firing = controls.firing && !!self && state.phase === 'play' && !myDance && !inBubble && !driving;
      aiming = controls.aiming && !!self && !driving && (state.phase === 'play' || state.phase === 'ready');
      const rise = floating() ? ghostRise(now) : 0;
      // A controller's sprint stays on until we stop moving, fire, aim or the bar runs out.
      if (!self || Math.hypot(move[0], move[1]) < SPRINT_MOVING || firing || aiming || self.sprint.spent) padSprint = false;
      const wantSprint = !!self && !driving && !lift && (controls.sprinting || padSprint);
      // A press of crouch (C, R3, ○ or the Slide button) slides while sprinting, and another cancels it (see slide.ts).
      const crouchRaw = !!self && !driving && !lift && (controls.crouching || touchSlide);
      if (crouchRaw && !crouchWas) crouchUntil = now + CROUCH_TAP_MS;
      crouchWas = crouchRaw;
      const crouch = crouchRaw || now < crouchUntil;
      // Holding Use anywhere is fine: the server decides whether there's anything to use.
      sendInput(move, firing, aiming, now, rise, wantSprint, crouch, !!self && (controls.using || touchUse), drive);
      const sprintBlocked = aiming || firing || myDance !== 0 || mine.washed !== 0;
      const slideBlocked = aiming || myDance !== 0 || mine.washed !== 0 || (state.phase !== 'play' && state.phase !== 'ready');
      const wasSpent = self?.sprint.spent ?? false;
      const wasSliding = slidingNow;
      let walk: [number, number] = [move[0], move[1]];
      // Catch up in small steps, so a slow device still hits the same walls.
      if (self && driving) {
        const ours = vehicles.find((v) => v.id === driving!.id);
        for (let left = Math.min(0.25, elapsed); left > 1e-4; left -= 0.05) {
          // Washed along, or lying on its side, it goes where the server has it.
          if (ours && ours.mode !== 0) {
            const jump = driving.hold(ours, now);
            if (jump) slack = { x: slack.x - jump.x, y: slack.y - jump.y, z: slack.z - jump.z };
          } else {
            const { pad } = driving.step(...drive, Math.min(0.05, left), now, state.phase === 'play', gravityNow(now), capsNow(now), parked);
            if (pad >= 0) squashPad(pad);
            if (pad !== -1) sounds.play(pad >= 0 ? 'boing' : 'capBoing');
          }
          self.sprintStep(false, true, [0, 0], view.yaw, Math.min(0.05, left));
        }
        self.float(seatIn(driving.body, driving.kind), now);
        sprintingNow = false;
      } else if (self && lift) {
        self.sprintStep(false, true, [0, 0], view.yaw, Math.min(0.25, elapsed));
        self.float(seatIn(lift, lift.kind, 1), now);
        sprintingNow = false;
      } else if (self && bubbled && inBubble) {
        // Up we float, just as the server has it. Where it caught us may be a step from where we'd got to.
        const up = { x: mine.x, y: bubbled[1] + floatAt(bubbledFor), z: mine.z };
        if (!wasInBubble) {
          slack.x += self.body.x - up.x;
          slack.y += self.body.y - up.y;
          slack.z += self.body.z - up.z;
        }
        self.float(up, now);
        sprintingNow = false;
      } else if (self) {
        for (let left = Math.min(0.25, elapsed); left > 1e-4; left -= 0.05) {
          // Sliding, sprinting goes faster and aiming walks slower, just as the server has it.
          const glide = self.slideStep(crouch, wantSprint, slideBlocked, move, Math.min(0.05, left));
          if (glide) {
            sprintingNow = false;
            walk = glide;
          } else {
            sprintingNow = self.sprintStep(wantSprint, sprintBlocked, move, view.yaw, Math.min(0.05, left), mine.rush > 0);
            const pace = sprintingNow ? SPRINT_PACE : aiming ? AIM_WALK : 1;
            walk = [move[0] * pace, move[1] * pace];
          }
          // Tiny and giant go a bit faster, just as the server has it.
          const quick = SIZE_SPEED[sizeOf(mine.size)];
          walk = [walk[0] * quick, walk[1] * quick];
          // Your own bounce boings straight away, not when the server hears about it.
          const wash = washNow(now, mine);
          const ground = arena;
          const pad = self.step(
            mine.washed === 0 ? walk : [0, 0], Math.min(0.05, left), now, state.phase === 'play', gravityNow(now), (body) => {
              wash?.(body);
              // We walk round vehicles, and they push us out of the way, as the server has it.
              for (const v of vehicles) pushFrom(ground, body, v, v.kind, Math.min(0.05, left));
            }, capsNow(now),
          );
          if (pad >= CAP_HIT) {
            shroomRing?.squash(pad - CAP_HIT);
            sounds.play('capBoing');
          } else if (pad >= 0) {
            squashPad(pad);
            sounds.play('boing');
          }
        }
      }
      if (!self) sprintingNow = false;
      // Your view grows and shrinks with you.
      myScale += (SIZE_SCALE[mine.alive ? sizeOf(mine.size) : 0] - myScale) * (1 - Math.exp(-6 * dt));
      slidingNow = !!self && self.slide.on;
      // The view drops low with you as you slide, and comes back up after.
      lowered += ((slidingNow ? 1 : 0) - lowered) * (1 - Math.exp(-14 * dt));
      if (slidingNow && !wasSliding) sounds.play('slide');
      // Sprinting: quick footsteps on the ground, and a puff of breath when the bar runs out.
      if (self && !wasSpent && self.sprint.spent) sounds.play('winded');
      if (sprintingNow && self && arena && isGrounded(arena, self.body, true) && now >= nextFootstep) {
        nextFootstep = now + SPRINT_STEP * 1000;
        sounds.play('footstep');
      }
      // A ghost floats straight away too, through everything.
      if (ghostSelf && floating()) {
        for (let left = Math.min(0.25, elapsed); left > 1e-4; left -= 0.05) ghostSelf.step(move, rise, Math.min(0.05, left), now);
      }
      const fade = Math.exp(-9 * dt);
      slack = { x: slack.x * fade, y: slack.y * fade, z: slack.z * fade };
      const onboard = aboard();
      const base = self ? self.body : ghostSelf ? ghostSelf.body : friendAt(me, moment, mine);
      shown = { x: base.x + slack.x, y: Math.max(lowAt(base.x + slack.x, base.z + slack.z), base.y + slack.y), z: base.z + slack.z, yaw: view.yaw, pitch: view.pitch };
      // The one we're driving, where we've driven it to, for everything that draws or hears it.
      if (driving) {
        const { body, id } = driving;
        const mineNow = { ...body, x: body.x + slack.x, y: body.y + slack.y, z: body.z + slack.z, steer: drive[0] };
        vehicles = vehicles.map((v) => (v.id === id ? { ...v, ...mineNow } : v));
        wantGas = drive[1];
      }
      garage?.show(vehicles, watchingSpot ?? shown, dt, time, !driving && !lift && (state.phase === 'ready' || state.phase === 'play'));
      hearVehicles(now, dt);
      const since = rideNow(now, state.ride);
      // The giant pigeon, with everyone still on it going up and down as it beats its wings.
      const bobbing = state.ride ? bobAt(since) : 0;
      if (onboard) shown.y += bobbing;
      for (const p of state.players) {
        const at = poseThen(p).riding ? others.get(p.id) : undefined;
        if (at) at.y += bobbing;
      }
      drawRide(state, since, bobbing);
      if (!aimed) {
        view.yaw = shown.yaw = mine.yaw;
        if (onboard) view.pitch = shown.pitch = RIDE_PITCH;
        aimed = true;
      }
      eye.set(shown.x, shown.y + (ghostSelf ? GHOST_EYE : eyeHeight()), shown.z);
      forward.set(...aimDirection(view.yaw, view.pitch));
      takeAim(foes, aliens, gnomeSpots);
      fireLocally(now, foes, aliens, gnomeSpots);

      // Everyone's bodies, only the nearest few of them in full.
      const seen = [...actors].flatMap(([id, actor]) => {
        const at = id === me ? shown : others.get(id) ?? downed.get(id);
        return at ? [{ id, was: actor.detail, away: awayFromView(at.x, at.y + 1, at.z) }] : [];
      });
      const picked = peopleDetail(rung, seen.map((p) => p.away), seen.map((p) => p.was), viewZoom());
      const versions = new Map(seen.map((p, i) => [p.id, picked[i]!]));
      for (const [id, actor] of actors) {
        const found = state.players.find((player) => player.id === id);
        const p = found && poseThen(asSeen(found));
        const at = id === me ? (p?.down ? { ...shown, yaw: p.yaw } : driving ? { ...shown, yaw: driving.body.yaw, pitch: 0 } : shown) : others.get(id) ?? downed.get(id);
        // Each step of a reload clicks and clunks, quieter for someone else's and only close by.
        if (p?.alive && at) {
          const w = id === me && self ? weapon : p.weapon;
          const level = id === me ? 1 : 0.6 * (1 - Math.hypot(at.x - eye.x, at.z - eye.z) / RELOAD_EARSHOT);
          for (const step of actor.reload.steps(w, now, RELOAD_SOUNDS[WEAPONS[w]!] ?? [])) sounds.reload(step, level);
        }
        // Knocked out, they fall over first, then they're gone in a puff.
        if (p && !p.alive && !p.down && actor.fallingOver) {
          const gone = actor.fallOver(p, dt, (x, y, z) => (arena ? floorAt(arena, x, z, y + 0.5, true) : 0));
          if (gone) effects.poof(gone.x, gone.y, gone.z, colorOf(id));
          continue;
        }
        // Your own body only shows from behind, and not once the camera's backed right up to you.
        // A teammate in disguise is only the thing they've turned into, with their name over it.
        if (!p || !(p.alive || p.down) || !at || (id !== me && p.as) || (id === me && self && !driving && (hidingAs || !behind || pulled < THIRD_INSIDE))) {
          actor.hide();
          continue;
        }
        // Your body holds the weapon you've picked, before the server hears about it, and has no name over it.
        const mineNow = id === me && self;
        const ride = isAboard(p) ? vehicles.find((v) => v.id === Math.max(p.driving, p.passenger)) : undefined;
        const sitting = ride && garage?.seat(ride.id, ride.kind, p.driving >= 0 ? 0 : 1);
        const seated = ride && sitting ? { ...sitting, ...leanOf(sitting, angleTo(ride.yaw, at.yaw)), steer: p.driving >= 0 ? ride.steer : null } : null;
        actor.detail = versions.get(id) ?? actor.detail;
        // Your own dance shows the moment you pick it.
        const note = actor.show(
          at, mineNow ? { ...p, weapon, dance: myDance, sprinting: sprintingNow, sliding: slidingNow } : p, dt,
          // Teammates have names that show through walls instead (see mates.ts).
          id !== me && !areMates(p, mine) && Math.hypot(at.x - eye.x, at.z - eye.z) < LABEL_RANGE, arena ? floorAt(arena, at.x, at.z, at.y + 0.5, true) : 0,
          state.phase === 'play' && dancing(state, at), !has(rung, 'finish'), seated,
          awayFromView(at.x, at.y + 1, at.z) / viewZoom(), state.phase === 'done' && p.alive && p.place === 1,
        );
        if (note && Math.hypot(at.x - eye.x, at.z - eye.z) < DANCE_EARSHOT) effects.notes(at.x, at.y + 2.2, at.z, 1);
        // Sprinting kicks up a light puff of dust at their feet, and sliding a trail of it.
        const running = mineNow ? sprintingNow : p.sprinting;
        const sliding = mineNow ? slidingNow : p.sliding;
        if (!mineNow && sliding && !sliders.has(id) && Math.hypot(at.x - eye.x, at.z - eye.z) < SLIDE_EARSHOT) sounds.play('slide');
        if (sliding) sliders.add(id);
        else sliders.delete(id);
        if ((running || sliding) && !p.gliding && (dustAt.get(id) ?? 0) <= now && arena && at.y - floorAt(arena, at.x, at.z, at.y + 0.5, true) < 0.2) {
          dustAt.set(id, now + (sliding ? SLIDE_DUST : SPRINT_STEP) * 1000);
          effects.dust(at.x, at.y, at.z);
        }
        // In a sugar rush: candy-colored sparkles trail behind them.
        if (p.alive && p.rush > 0 && Math.random() < dt * CANDY_RATE) effects.candy(at.x, at.y, at.z);
        // Just slimed: green goo drips off them.
        if (isDripping(p.slimed) && Math.random() < dt * 10) effects.sparks(at.x, at.y + 1.3, at.z, SLIME_GREEN, 1, 1);
        if (p.firing && WEAPONS[p.weapon] === 'flame' && id !== me) {
          actor.root.updateMatrixWorld(true);
          const from = actor.person.muzzle(new THREE.Vector3());
          effects.flame(from, new THREE.Vector3(...aimDirection(at.yaw, at.pitch)), 3);
        }
      }

      // Bubbles: in the air, and round everyone caught in one, you too.
      drawBubbles(state, moment, others, aliens, time, dark);

      // Ghosts, faded, with their names. Your own only shows from behind, in 3rd person.
      for (const p of state.players) {
        const mineNow = p.id === me;
        let ghost = ghostModels.get(p.id);
        if (!p.ghost || (mineNow && !(floating() && behind))) {
          if (ghost) ghost.model.group.visible = false;
          continue;
        }
        const at = mineNow ? shown : friendAt(p.id, moment, p);
        if (!ghost) {
          const info = infoOf.get(p.id);
          const model = createGhost(info?.color ?? '#ffffff', bestDetail(rung));
          const label = createLabel(`👻 ${info?.name ?? 'Ghost'}`, info?.color ?? '#ffffff');
          label.position.y = 2.1;
          label.material.opacity = 0.75;
          model.group.add(label);
          scene.add(model.group);
          ghost = { model, label };
          ghostModels.set(p.id, ghost);
        }
        ghost.model.group.visible = true;
        ghostDetail.set(p.id, detailAt(rung, awayFromView(at.x, at.y + 0.8, at.z), ghostDetail.get(p.id), viewZoom()));
        ghost.model.detail(ghostDetail.get(p.id)!);
        ghost.model.group.position.set(at.x, at.y, at.z);
        ghost.model.group.rotation.y = at.yaw;
        ghost.model.float(time + p.id.length);
        ghost.model.ready(state.phase === 'play' && (mineNow ? now >= slimeReadyAt : p.slime <= 0));
        ghost.label.visible = !mineNow && Math.hypot(at.x - eye.x, at.z - eye.z) < LABEL_RANGE;
      }

      // Bounce pads: the mat squashes and springs back after a bounce, and the ring pulses.
      const viewer = watchingSpot ?? shown;
      for (const { model, bouncedAt } of padModels) {
        const away = Math.hypot(model.position.x - viewer.x, model.position.y - viewer.y, model.position.z - viewer.z);
        const near = away < PAD_DETAIL;
        const detail = model.getObjectByName('near')!;
        detail.visible = near;
        if (!near) continue;
        model.userData.detail(goodsDetail(away));
        const since = time - bouncedAt;
        const wobble = since < PAD_WOBBLE ? Math.cos(since * 22) * Math.exp(-since * 6) : 0;
        model.getObjectByName('spring')!.scale.y = 1 - 0.7 * wobble;
        const ring = model.getObjectByName('ring') as THREE.Mesh;
        (ring.material as THREE.MeshBasicMaterial).opacity = 0.55 + 0.25 * Math.sin(time * 4) + 0.2 * Math.abs(wobble);
      }

      // Loot boxes: rattling to themselves, shaking harder as someone opens one, and gone once they're open.
      useThing = self && (state.phase === 'play' || state.phase === 'ready') && canUse({ ...mine, gliding: self.gliding, firing: false, dance: myDance })
        ? usableNear(self.body, driving ? [insideToUse({ ...self.body, id: driving.id, driver: me })] : lift ? [insideToUse({ ...self.body, id: lift.id, driver: lift.driver }, true)]
          : [...lootToUse(arena, state.lootOpened), ...vehiclesToUse(vehicles, (id) => mine.team < 0 || state.players.some((p) => p.id === id && areMates(p, mine)))]) : null;
      let humming = Infinity;
      const opening = new Map<number, number>();
      for (const p of state.players) {
        if (p.using && USE_KINDS[p.using[0]] === 'loot') opening.set(p.using[1], Math.max(opening.get(p.using[1]) ?? 0, p.using[2]));
      }
      lootModels.forEach(({ group, near: box, detail, pose }, i) => {
        const shut = !state.lootOpened.includes(i);
        group.visible = shut;
        if (!shut) return;
        const away = Math.hypot(group.position.x - viewer.x, group.position.y - viewer.y, group.position.z - viewer.z);
        humming = Math.min(humming, away);
        box.visible = away < LOOT_DETAIL;
        if (away >= LOOT_DETAIL) return;
        detail(goodsDetail(away));
        pose(time + i * 1.7, opening.get(i) ?? 0, away);
      });
      sounds.hum(self && !self.gliding && (state.phase === 'play' || state.phase === 'ready') ? humming : null, useClock.at(now) ?? 0);

      // Pickups, bobbing and turning.
      const gone = new Set(state.gone);
      const near = watchingSpot ?? shown;
      pickupModels.forEach((model, i) => {
        // Far-off pickups are only a few pixels, so they're skipped to save drawing.
        model.visible = !gone.has(i) && Math.hypot(model.position.x - near.x, model.position.z - near.z) < PICKUP_SHOW;
        if (!model.visible) return;
        const item = model.getObjectByName('item')!;
        // From up on the giant pigeon only its ring is drawn: the rest is too small to see.
        const away = Math.hypot(model.position.x - near.x, model.position.y - near.y, model.position.z - near.z);
        item.visible = away < PICKUP_DETAIL;
        if (!item.visible) return;
        detailPickup(model, goodsDetail(away));
        item.position.y = Math.sin(time * 2 + i) * 0.12;
        item.rotation.y = time * 1.4 + i;
      });
      const drops = new Set<number>();
      for (const [id, kind] of state.drops) {
        drops.add(id);
        // They can fall, so they glide between updates too. A new one waits until the time on screen gets to it.
        const db = moment.b.drops.find((d) => d[0] === id);
        if (!db) continue;
        const da = moment.a.drops.find((d) => d[0] === id) ?? db;
        const dropT = Math.min(1, moment.t);
        const [x, y, z] = [mix(da[2], db[2], dropT), mix(da[3], db[3], dropT), mix(da[4], db[4], dropT)];
        let model = dropModels.get(id);
        if (!model) {
          model = createPickup(PICKUPS[kind] ?? 'health', goodsDetail());
          scene.add(model);
          dropModels.set(id, model);
        }
        model.position.set(x, y + 1, z);
        if (arena) layRing(model, arena, world, x, y, z);
        detailPickup(model, goodsDetail(Math.hypot(x - near.x, y - near.y, z - near.z)));
        model.getObjectByName('item')!.rotation.y = time * 1.4 + id;
      }
      for (const [id, model] of dropModels) {
        if (drops.has(id)) continue;
        scene.remove(model);
        dropModels.delete(id);
      }

      // Rockets, gliding between updates.
      const flying = new Set<number>();
      for (const b of moment.b.rockets) {
        const a = moment.a.rockets.find((r) => r[0] === b[0]) ?? b;
        flying.add(b[0]);
        let model = rocketModels.get(b[0]);
        if (!model) {
          model = createRocket(bestDetail(rung));
          scene.add(model);
          rocketModels.set(b[0], model);
        }
        const t = Math.min(1, moment.t);
        model.position.set(mix(a[1], b[1], t), mix(a[2], b[2], t), mix(a[3], b[3], t));
        model.rotation.set(-b[5], b[4], 0, 'YXZ');
        effects.puff(model.position.x, model.position.y, model.position.z);
      }
      for (const [id, model] of rocketModels) {
        if (flying.has(id)) continue;
        scene.remove(model);
        rocketModels.delete(id);
      }

      drawInvasion(moment, aliens, dt, time);
      effects.update(dt);
      scorches.update(dt);
      rubble.update(dt);
      moveCamera(state, mine, others, dt, now);

      // The zone's wall.
      const zone = state.zone;
      zoneWall.mesh.visible = !!zone && state.phase !== 'ready';
      if (zone) {
        zoneWall.mesh.position.set(zone.x, 0, zone.z);
        // It stands as far over the highest hill as it does over flat ground.
        zoneWall.mesh.scale.set(Math.max(0.1, zone.r), 1 + (arena?.peak ?? 0) / ZONE_WALL, Math.max(0.1, zone.r));
        const deep = -(arena?.deepest ?? 0);
        zoneWall.below.visible = deep > 0;
        if (deep > 0) zoneWall.below.scale.y = deep / zoneWall.mesh.scale.y;
        zoneWall.texture.offset.x = time * 0.05;
        zoneWall.texture.repeat.x = Math.max(1, Math.round(zone.r / 2));
        // Faint from far away, and strong when you're close to the edge.
        const edge = Math.abs(Math.hypot(shown.x - zone.x, shown.z - zone.z) - zone.r);
        (zoneWall.mesh.material as THREE.MeshBasicMaterial).opacity = clamp(0.75 - edge / 70, 0.12, 0.75);
      }
      // In a disco storm the wall cycles through the rainbow, and a mirror ball hangs over the safe circle,
      // or with the storm off, over the middle of the map.
      const disco = state.phase === 'play' && !!state.disco && (!!zone || state.stormOff);
      const wallColor = (zoneWall.mesh.material as THREE.MeshBasicMaterial).color;
      if (disco) wallColor.setHSL((time * 0.25) % 1, 1, 0.6);
      // Brighter on Neon, where the sky behind it is violet too.
      else wallColor.set(0x9a6bff).multiplyScalar(arena?.kind === 'neon' ? NEON_WALL : 1);
      if (disco) {
        const [ballX, ballZ] = [zone?.x ?? 0, zone?.z ?? 0];
        if (!discoBall) {
          discoBall = createDiscoBall();
          scene.add(discoBall.group);
        }
        discoBall.group.visible = true;
        discoBall.group.position.set(ballX, DISCO_BALL_HEIGHT, ballZ);
        discoBall.detail(discoVersion = bigDetail(ballX, DISCO_BALL_HEIGHT, ballZ, BIG.disco, discoVersion));
        discoBall.pose(time);
      } else if (discoBall) {
        discoBall.group.visible = false;
      }
      // With the storm off nowhere's outside, but a disco storm is everywhere.
      const outside = !!self && state.phase === 'play' && (zone ? Math.hypot(shown.x - zone.x, shown.z - zone.z) > zone.r : disco);
      outsideTint.classList.toggle('is-on', outside);
      outsideTint.classList.toggle('is-disco', outside && disco);
      // Out dancing, the glow at the screen's edge changes color on every beat.
      const beat = Math.floor(time * (DISCO_BPM / 60));
      if (outside && disco && beat !== discoBeat) {
        discoBeat = beat;
        outsideTint.style.setProperty('--disco', DISCO_GLOWS[beat % DISCO_GLOWS.length]!);
      }
      meDancing = outside && disco;
      // The dance music: loudest out in the storm, quieter further inside the circle.
      const fromEdge = zone ? zone.r - Math.hypot((watchingSpot ?? shown).x - zone.x, (watchingSpot ?? shown).z - zone.z) : -1;
      sounds.music(disco ? (fromEdge < 0 ? 1 : clamp(1 - fromEdge / 80, 0.3, 1)) : 0);

      // Up high there's further to see.
      world.rise(clamp((camera.position.y - 35) / 30, 0, 1), scene);
      world.follow(watchingSpot?.x ?? shown.x, watchingSpot?.z ?? shown.z, watchingSpot?.y ?? shown.y, camera);
      world.update(time);
      world.night(dark, sunset, scene);
      effects.setNight(dark);
      crackwork.update(dt, camera, dark);
      fireflies?.update(dark, time, watchingSpot ?? shown, (renderer.domElement.height || 1) / (2 * Math.tan((camera.fov * Math.PI) / 360)), rung > 0);
      squatchActor?.eyes(dark);
      // The gun in your hands darkens too, a little less than the world so it stays clear.
      handScene.environmentIntensity = 0.9 * (1 - 0.65 * dark);
      handSky.intensity = 1.4 * (1 - 0.55 * dark);
      handSky.color.setHex(0xffffff).lerp(NIGHT_HAND, dark);
      handSun.intensity = 1.6 * (1 - 0.6 * dark);
      const chestAt = state.chest && { x: state.chest[0], z: state.chest[1] };
      map?.draw(
        zone, state.ufos, squatchSpot, pigeonSpot, pirates?.ship ?? null, chestAt,
        self || floating() || isDown() ? { ...shown, color: colorOf(me) } : watchingSpot && watching ? { ...watchingSpot, color: colorOf(watching) } : null, disco,
        [...gnomeSpots.values()].filter((g) => g.mode !== 2),
        wave && tsunamiStage((playback(now) - wave[0]) / 1000) <= 1
          ? { side: wave[1], front: frontAt((playback(now) - wave[0]) / 1000) } : null,
        state.tentacles.filter((v) => v[3] >= 1 && v[3] <= 4).map(([, x, z, mode, , tx, tz]) => ({
          x, z, slam: mode === 3 ? { x: tx, z: tz } : null,
        })),
        state.eggs.map(([, x, , z]) => ({ x, z })),
        [...animalSpots.entries()].map(([id, at]) => ({ id, x: at.x, z: at.z })),
        state.shrooms.map(([, kind, x, , z]) => ({ big: kind === 0, x, z })),
        state.ride && state.phase === 'ready' ? { line: rideOf(state.ride), ...rideAt(rideOf(state.ride), since) } : null,
        matesOf(state.players, me).filter((p) => (p.alive && !p.riding) || p.down).map((p) => ({
          ...(others.get(p.id) ?? downed.get(p.id) ?? p), color: teamLook(state.teams!.mode, p.team).color, down: p.down > 0,
        })),
        vehicles.filter((v) => !v.driver && !v.passenger),
      );

      // The flamethrower roar: loudest when it's yours.
      let roar = firing && WEAPONS[weapon] === 'flame' ? 1 : 0;
      for (const p of state.players) {
        if (p.id === me || !p.firing || WEAPONS[p.weapon] !== 'flame') continue;
        roar = Math.max(roar, 0.5 * (1 - Math.hypot(p.x - shown.x, p.z - shown.z) / 40));
      }
      sounds.flame(roar);

      // The sasquatch growls louder and more often as it closes in on you, once it's done roaring.
      const hunting = !!self && mine.alive && state.phase === 'play' && !!squatchSpot && state.squatch?.[4] === 1;
      sounds.growl(hunting ? Math.hypot(squatchSpot!.x - shown.x, squatchSpot!.z - shown.z) : null);
      // The pigeon coos while it sits on its roof.
      const cooing = !!self && mine.alive && state.phase === 'play' && !!pigeonSpot && (state.pigeon?.[4] === 1 || state.pigeon?.[4] === 2);
      sounds.coo(cooing ? Math.hypot(pigeonSpot!.x - shown.x, pigeonSpot!.z - shown.z) : null);

      hurtLevel = Math.max(0, hurtLevel - dt * 2);
      hurtTint.style.opacity = String(hurtLevel);
      drawHands(state, dt, now, walk);
      updateHud(state, mine);
      matesView.draw(state, {
        spots: new Map([...others, ...downed]), from: { ...(watchingSpot ?? shown), yaw: watchingSpot?.yaw ?? view.yaw }, project, ground: (x, z) => (arena ? groundAt(arena, x, z) : 0),
      });
      drawIncoming(state, now);

      const hands = !!self && !driving && !zoomedIn && !behind && leaping <= 0;
      if (pipeline) pipeline.render(hands);
      else {
        renderer.render(scene, camera);
        if (hands) {
          renderer.clearDepth();
          renderer.render(handScene, handCamera);
        }
      }
    });

    /** How far a spot is from the camera, for picking which version of a model to draw there (see detail.ts). */
    function awayFromView(x: number, y: number, z: number): number {
      return Math.hypot(x - camera.position.x, y - camera.position.y, z - camera.position.z);
    }
    /** How many times bigger everything looks than usual, through the scope. */
    function viewZoom(): number {
      return Math.max(1, Math.tan((baseFov * Math.PI) / 360) / Math.tan((camera.fov * Math.PI) / 360));
    }
    /**
     * The version to draw a pickup, a loot box or a bounce pad as, this far off. They're only drawn
     * fairly close by, and their lighter version is a single draw where the simple one is a handful,
     * so the simple ones are only for Low.
     */
    function goodsDetail(away = Infinity): Detail {
      const version = detailAt(rung, away);
      return version === 'simple' && bestDetail(rung) !== 'simple' ? 'lighter' : version;
    }

    /** The versions to draw a crowd in, and something bigger than a person: as declared up top. */
    function crowdOf(...[spots, cost, was]: Parameters<CrowdDetail>): Detail[] {
      const zoom = viewZoom();
      return crowdDetail(rung, spots.map((at) => awayFromView(at.x, at.y, at.z) / zoom), cost, was);
    }
    function bigDetail(...[x, y, z, size, was]: Parameters<BigDetail>): Detail {
      return bigDetailAt(rung, awayFromView(x, y, z), size, was, viewZoom());
    }

    /** Where something in the world is on the screen, for what's drawn on top of it (see mates.ts). */
    function project(x: number, y: number, z: number) {
      camera.updateMatrixWorld();
      const front = camera.worldToLocal(onScreen.set(x, y, z)).z < -0.05;
      onScreen.applyMatrix4(camera.projectionMatrix);
      return { x: (onScreen.x + 1) / 2, y: (1 - onScreen.y) / 2, front };
    }
    const onScreen = new THREE.Vector3();

    /** The giant pigeon, from when it sets off until it's out of sight: its wings, its coos, and the wind up there. */
    function drawRide(state: State, since: number, bobbing: number) {
      const falling = !!self && self.gliding ? 0.55 * clamp((shown.y - 6) / WIND_HIGH, 0, 1) : 0;
      sounds.wind(state.phase === 'done' ? 0 : aboard() ? 1 : falling);
      if (!state.ride) {
        sounds.ride(null, 0);
        if (ridePigeon) ridePigeon.group.visible = false;
        return;
      }
      if (!ridePigeon) {
        ridePigeon = createRidePigeon();
        scene.add(ridePigeon.group);
      }
      const at = rideAt(rideOf(state.ride), since);
      ridePigeon.group.visible = true;
      ridePigeon.group.position.set(at.x, at.y + bobbing, at.z);
      // It tips its nose up as it climbs away at the end, and shrinks into the distance.
      const away = clamp((since - RIDE_SECONDS) / 3, 0, 1);
      ridePigeon.group.rotation.set(-0.25 * away, at.yaw, Math.sin(since * 0.8) * 0.03);
      ridePigeon.detail(rideVersion = bigDetail(at.x, at.y, at.z, BIG.ride, rideVersion));
      ridePigeon.pose(since);
      sounds.ride(aboard() ? 0 : Math.hypot(at.x - shown.x, at.y - shown.y, at.z - shown.z), since);
    }

    /** Smoke, dust and noise from every vehicle: the loudest engine near you, squealing tires, and a trail of smoke from a battered one. */
    function hearVehicles(now: number, dt: number) {
      let loudest: ReturnType<typeof engineAt> & { kind: Seen['kind']; skid: number } | null = null;
      const near = watchingSpot ?? shown;
      const going = latest?.phase === 'play' || latest?.phase === 'ready';
      for (const v of vehicles) {
        const rig = garage?.rig(v.id);
        const far = Math.hypot(v.x - near.x, v.z - near.z);
        if (far > 80 || !rig) continue;
        const { hp, radius, top } = VEHICLES[v.kind];
        const speed = Math.abs(forwardOf(v));
        const back = { x: v.x - Math.sin(v.yaw) * radius * 1.4, z: v.z - Math.cos(v.yaw) * radius * 1.4 };
        if (rig.grounded && speed > 4 && Math.random() < dt * (rig.skid > 0 ? 26 : 5)) effects.dust(back.x, v.y, back.z);
        // Under half its health it trails smoke, thicker the worse it is.
        if (v.hp < hp / 2 && Math.random() < dt * 14 * (1 - v.hp / (hp / 2))) effects.smoke(v.x + Math.sin(v.yaw) * radius * 0.6, v.y + 0.8, v.z + Math.cos(v.yaw) * radius * 0.6);
        // The bathtub leaves a trail of bubbles, more the faster it goes.
        if (v.kind === 'tub' && speed > 1.5 && Math.random() < dt * (4 + speed)) effects.suds(v.x - Math.sin(v.yaw) * Math.random() * 1.4, v.y + 1 + Math.random() * 0.2, v.z - Math.cos(v.yaw) * Math.random() * 1.4);
        if (!v.driver || !going) continue;
        const ours = v.id === (driving?.id ?? lift?.id);
        const engine = engineAt(v.kind, Math.max(speed / top, ours && driving ? Math.abs(wantGas) * 0.25 : 0), far, ours);
        if (ours || !loudest || engine.volume > loudest.volume) loudest = { ...engine, kind: v.kind, skid: rig.skid };
        if (ours) break;
      }
      sounds.engine(loudest);
      void now;
    }
    /** How hard we're on the gas, for the engine. */
    let wantGas = 0;

    let watchingSpot: Spot | null = null;
    let zoomedIn = false;
    /** Whether the camera is behind you in 3rd person just now, and how far out from your eyes it is. */
    let behind = false;
    let pulled = 0;
    /**
     * How far the 3rd-person camera has moved in over your shoulder for aiming, 0 to 1, and which
     * shoulder it's over: 1 right, -1 left (X swaps), and between while it swings across.
     */
    let shoulderZoom = 0;
    let shoulderSide = 1;
    let shoulderWant = 1;
    /** Holding the gun up to aim (L2), and how far up it is, 0 to 1. */
    let aiming = false;
    let raised = 0;
    /** How far in and up the gun is for a reload, 0 to 1. */
    let busy = 0;

    /** Whether we were hiding or driving on the last frame; and for the glide in or out, where the camera was, how far off that is, and how much is left. */
    let wasBehind = '';
    let hideLeft = 0;
    const cameraWas = new THREE.Vector3();
    const hideOff = new THREE.Vector3();

    /** Every bubble: little ones in the air, gliding between updates, and big ones round people and aliens. */
    function drawBubbles(state: State, moment: Moment, others: Map<string, Spot>, aliens: Map<number, Spot>, time: number, dark: number) {
      const t = Math.min(1, moment.t);
      const all = moment.b.bubbles.map(([id, x, y, z]) => {
        const a = moment.a.bubbles.find((o) => o[0] === id);
        return { key: `air:${id}`, x: a ? mix(a[1], x, t) : x, y: a ? mix(a[2], y, t) : y, z: a ? mix(a[3], z, t) : z, size: BUBBLE_RADIUS };
      });
      for (const p of state.players) {
        const at = p.id === me && self ? shown : others.get(p.id);
        if (!p.alive || !at || !(p.id === me && self ? inBubble : p.caught)) continue;
        const scale = SIZE_SCALE[sizeOf(p.size)];
        all.push({ key: p.id, x: at.x, y: at.y + middleOf(scale), z: at.z, size: CATCH_RADIUS * scale });
      }
      for (const [id, at] of aliens) if (at.caught) all.push({ key: `alien:${id}`, x: at.x, y: at.y + ALIEN_HEIGHT / 2, z: at.z, size: CATCH_RADIUS });
      bubbles.draw(all, time, dark);
    }

    /** The UFOs, their aliens, and their laser bolts. */
    function drawInvasion(moment: Moment, aliens: Map<number, Spot>, dt: number, time: number) {
      const t = Math.min(1, moment.t);
      for (const [id, model] of ufoModels) {
        if (moment.b.ufos.some((u) => u[0] === id)) continue;
        model.group.visible = false;
        ufoModels.delete(id);
        spareUfos.push(model);
      }
      for (const b of moment.b.ufos) {
        const a = moment.a.ufos.find((u) => u[0] === b[0]) ?? b;
        let model = ufoModels.get(b[0]);
        if (!model) {
          model = spareUfos.pop() ?? createUfo();
          if (!model.group.parent) scene.add(model.group);
          ufoModels.set(b[0], model);
        }
        const y = mix(a[2], b[2], t);
        model.group.visible = true;
        model.group.position.set(mix(a[1], b[1], t), y, mix(a[3], b[3], t));
        const { x, z } = model.group.position;
        const version = bigDetail(x, y, z, BIG.ufo, ufoVersions.get(b[0]));
        ufoVersions.set(b[0], version);
        model.detail(version);
        // Each wobbles a little out of step with the others.
        model.group.rotation.z = Math.sin(time * 0.9 + b[0]) * 0.04;
        model.update(time, b[4] === 1 || b[4] === 3 ? 1 : 0, y - lowAt(x, z));
      }

      const near = watchingSpot ?? shown;
      const byId = new Map(moment.b.aliens.map((v) => [v[0], v]));
      for (const [id, actor] of alienActors) {
        if (aliens.has(id)) continue;
        actor.hide();
        alienActors.delete(id);
        spareAliens.push(actor);
      }
      const versions = crowdOf([...aliens.values()], alienCost, [...aliens.keys()].map((id) => alienActors.get(id)?.version));
      for (const [i, [id, at]] of [...aliens].entries()) {
        let actor = alienActors.get(id);
        if (!actor) {
          actor = spareAliens.pop() ?? createAlienActor(scene);
          alienActors.set(id, actor);
        }
        const v = byId.get(id)!;
        actor.detail(versions[i]!);
        actor.show(at, v[5], v[6] !== 1, dt, time, camera, Math.hypot(at.x - near.x, at.z - near.z) < LABEL_RANGE);
        // A green glow while they float down the beam, or back up it.
        if ((v[6] === 0 || v[6] === 2) && Math.random() < dt * 20) effects.sparks(at.x, at.y + 0.7, at.z, 0x7dff6a, 1, 1.5);
      }

      const flying = new Set<number>();
      for (const lb of moment.b.lasers) {
        const la = moment.a.lasers.find((l) => l[0] === lb[0]) ?? lb;
        flying.add(lb[0]);
        let model = laserModels.get(lb[0]);
        if (!model) {
          model = spareLasers.pop() ?? createLaser();
          if (!model.parent) scene.add(model);
          laserModels.set(lb[0], model);
        }
        model.visible = true;
        model.position.set(mix(la[1], lb[1], t), mix(la[2], lb[2], t), mix(la[3], lb[3], t));
        model.rotation.set(-lb[5], lb[4], 0, 'YXZ');
      }
      for (const [id, model] of laserModels) {
        if (flying.has(id)) continue;
        model.visible = false;
        laserModels.delete(id);
        spareLasers.push(model);
      }
    }

    /** Points an arc at each bit of gunfire nearby, following as you turn, and fading. */
    function drawIncoming(state: State, now: number) {
      const showing = !!self && state.phase === 'play' ? incoming.live(now / 1000) : [];
      if (!self) incoming.clear();
      incomingArcs.forEach((arc, i) => {
        const m = showing[i];
        arc.hidden = !m;
        if (!m) return;
        arc.classList.toggle('is-hit', m.hit);
        arc.style.transform = `rotate(${markerAngle(shown.x, shown.z, view.yaw, m.x, m.z).toFixed(3)}rad)`;
        arc.style.opacity = m.strength.toFixed(2);
      });
    }

    function moveCamera(state: State, mine: PlayerView, others: Map<string, Spot>, dt: number, now: number) {
      if (aboard() && state.ride) {
        // On the giant pigeon the camera circles it, further back, in 1st person too.
        zoomedIn = false;
        behind = true;
        watchingSpot = null;
        pulled = 3;
        leaping = 1;
        const since = rideNow(now, state.ride);
        const middle = rideAt(rideOf(state.ride), since);
        middle.y += bobAt(since);
        camera.position.set(...rideSpot(middle, view.yaw, view.pitch));
        camera.rotation.set(view.pitch, view.yaw + Math.PI, 0);
        rideEye.copy(camera.position);
        return;
      }
      cameraWas.copy(camera.position);
      placeCamera(state, mine, others, dt, now);
      // Into a disguise or a vehicle, or out of one, the camera glides from where it was.
      const outBehind = hidingAs ? 'hiding' : driving ? 'driving' : '';
      if (!driving) chased = 0;
      if (outBehind !== wasBehind) {
        wasBehind = outBehind;
        hideOff.subVectors(cameraWas, camera.position);
        hideLeft = 1;
      }
      if (hideLeft > 0) {
        hideLeft = Math.max(0, hideLeft - dt / HIDE_EASE);
        camera.position.addScaledVector(hideOff, hideLeft * hideLeft * (3 - 2 * hideLeft));
      }
      if (leaping <= 0) return;
      // Just off it, the camera swoops in from there to where it usually sits.
      if (leaping === 1) leapOff.subVectors(rideEye, camera.position);
      leaping = Math.max(0, leaping - dt / LEAP_EASE);
      const left = leaping * leaping * (3 - 2 * leaping);
      camera.position.addScaledVector(leapOff, left);
    }

    function placeCamera(state: State, mine: PlayerView, others: Map<string, Spot>, dt: number, now: number) {
      const downNow = mine.down > 0;
      zoomedIn = !!self && !hidingAs && !driving && WEAPONS[weapon] === 'sniper' && controls.zooming && state.phase === 'play' && reloadNow(now) === null;
      // In 3rd person, the sniper's scope still looks out of your own eyes.
      // Dancing, the camera swings round behind you so you can see yourself, and back when you stop.
      behind = (pov === 'third' || (!!self && (myDance > 0 || !!hidingAs || !!driving)) || downNow) && (!!self || floating() || downNow) && !zoomedIn;
      // Aiming (L2), or holding the right mouse button or Z, in 3rd person moves the camera in over your shoulder.
      const tight = behind && !!self && !hidingAs && (aiming || controls.zooming);
      seatOut += ((lift ? 1 : 0) - seatOut) * (1 - Math.exp(-7 * dt));
      shoulderZoom += ((tight ? 1 : 0) - shoulderZoom) * (1 - Math.exp(-12 * dt));
      shoulderSide += (shoulderWant - shoulderSide) * (1 - Math.exp(-10 * dt));
      const rush = driving ? Math.min(1, Math.abs(forwardOf(driving.body)) / VEHICLES[driving.kind].top) : 0;
      const fov = driving ? baseFov + CHASE_FOV * rush * rush : zoomedIn ? ZOOM_FOV : aiming || tight ? baseFov * AIM_FOV : sprintingNow || slidingNow ? baseFov + SPRINT_FOV : baseFov;
      if (Math.abs(camera.fov - fov) > 0.01) {
        camera.fov += (fov - camera.fov) * (1 - Math.exp(-18 * dt));
        camera.updateProjectionMatrix();
      }
      // Knocked down, it looks at us from behind, and we can look round.
      if (self || downNow || state.phase === 'ready') {
        watchingSpot = null;
        // Washed along by the tsunami the view bobs; tumbling where it dumped you, it rolls about.
        // Sliding, it tilts a touch.
        const roll = (mine.washed === 2 ? 0.35 * Math.sin(now / 1000 * 9) : mine.washed === 1 ? 0.12 * Math.sin(now / 1000 * 4) : 0)
          + (inBubble ? 0.07 * Math.sin(now / 1000 * 2.6) : 0) + lowered * SLIDE_ROLL;
        if (driving) {
          // Driving, it sits behind the vehicle, in 1st person too.
          frameTime = dt;
          const { x, y, z } = chaseSpot(driving.kind);
          camera.position.set(x, y, z);
          camera.rotation.set(view.pitch, view.yaw + Math.PI, roll);
          pulled = 3;
          return;
        }
        if (hidingAs) {
          // Hiding, it sits further out, so you can see what you are. In 1st person too.
          const { x, y, z } = hidingSpot(hidingAs, view.yaw, view.pitch);
          camera.position.set(x, y, z);
          camera.rotation.set(view.pitch, view.yaw + Math.PI, roll);
          pulled = 3;
          return;
        }
        if (behind) {
          // Behind your shoulder, pulled in front of any wall or ground in the way.
          const back = new THREE.Vector3(...shoulderOffset(view.yaw, view.pitch, shoulderZoom, shoulderSide, seatOut));
          const length = back.length();
          const room = arena ? rayHit(arena, eye.x, eye.y, eye.z, back.x / length, back.y / length, back.z / length, length) : length;
          pulled = pullOut(pulled, room, length, dt);
          camera.position.copy(eye).addScaledVector(back, pulled / length);
          // It looks the same way you do, so the crosshair is the middle of its view.
          camera.rotation.set(view.pitch, view.yaw + Math.PI, roll);
          return;
        }
        pulled = 0;
        camera.position.copy(eye);
        camera.rotation.set(view.pitch, view.yaw + Math.PI, roll);
        return;
      }
      const firing = controls.firing;
      const pressed = firing && !wasFiring;
      wasFiring = firing;
      if (floating()) {
        // A ghost looks out of its own eyes (or from behind it, in 3rd person), through walls and all.
        watchingSpot = null;
        camera.position.copy(eye);
        if (behind) {
          camera.position.add(new THREE.Vector3(...shoulderOffset(view.yaw, view.pitch, 0, shoulderSide)));
        }
        camera.rotation.set(view.pitch, view.yaw + Math.PI, 0);
        return;
      }
      // Out of the game: watch someone else from behind.
      if (pressed && mayWatch(!!ghostSelf, solo, state.phase)) watchNext();
      if (!watching || !others.has(watching)) {
        watching = others.has(mine.by) ? mine.by : null;
        if (!watching) watchNext();
      }
      const at = watching ? others.get(watching) : null;
      watchingSpot = at ?? null;
      const center = at ?? shown;
      const yaw = at?.yaw ?? view.yaw;
      const head = new THREE.Vector3(center.x, center.y + 1.7, center.z);
      const back = new THREE.Vector3(-Math.sin(yaw) * 5.5, 2.2, -Math.cos(yaw) * 5.5);
      const length = back.length();
      const room = arena ? rayHit(arena, head.x, head.y, head.z, back.x / length, back.y / length, back.z / length, length) : length;
      const wanted = head.clone().addScaledVector(back, Math.max(0.15, room - 0.3) / length);
      camera.position.lerp(wanted, 1 - Math.exp(-8 * dt));
      camera.lookAt(head);
      void now;
    }

    function drawHands(state: State, dt: number, now: number, move: [number, number]) {
      const id = WEAPONS[weapon]!;
      for (const [w, gun] of handGuns) gun.group.visible = w === id;
      for (const [front, arm] of Object.entries(leftArms)) arm.group.visible = front === HOLDS[id].front;
      if (bestDetail(rung) === 'simple') rightArm.group.position.copy(RIGHT_WRIST);
      else {
        const [x, y, z] = HOLDS[id].grip;
        rightArm.group.position.set(-x, y, -z).add(BEHIND_GRIP);
      }
      recoil = Math.max(0, recoil - dt * 6);
      const walking = self && (move[0] || move[1]) && !self.gliding ? 1 : 0;
      bob += dt * walking * (sprintingNow ? 14 : 9);
      const gun = handGuns.get(id)!;
      // The mallet comes down in front of you as you swing it.
      const strike = id === 'mallet' ? swingAt((now - swungAt) / 1000) : 0;
      gun.swing?.(strike);
      // Reloading, the gun comes in to the middle and up, where you can see your other hand at work on it.
      const progress = reloadNow(now);
      const act = progress === null ? null : reloadPose(id, progress);
      gun.load?.(act, (roundsNow(now)?.[0] ?? 1) > 0);
      busy += ((act ? 1 : 0) - busy) * (1 - Math.exp(-14 * dt));
      // Aiming brings the gun up to the middle of the view, where it hardly bobs.
      raised += ((aiming && id !== 'mallet' && !act ? 1 : 0) - raised) * (1 - Math.exp(-14 * dt));
      const sway = 1 - raised * 0.7;
      hand.position.set(
        0.27 - raised * 0.27 + Math.sin(bob) * 0.012 * sway,
        -0.27 + raised * 0.09 + Math.abs(Math.cos(bob)) * 0.012 * walking * sway,
        -0.7 + recoil * 0.06 * (aiming ? AIM_STEADY : 1),
      );
      if (id === 'mallet') {
        // It's big, so it's held a bit lower, out of the way of the view.
        hand.position.x += 0.07 - Math.max(0, strike) * 0.24;
        hand.position.y += strike * 0.19 - 0.07;
      }
      hand.position.x -= busy * 0.12;
      hand.position.y += busy * 0.07;
      if (act) {
        // The gun in your hands is turned round to point away from you, so its sideways and forward are flipped.
        hand.position.x -= act.move[0] * 0.72;
        hand.position.y += act.move[1] * 0.72;
        hand.position.z -= act.move[2] * 0.72;
      }
      // Out in a disco storm, your gun dances too.
      groove += ((meDancing ? 1 : 0) - groove) * (1 - Math.exp(-4 * dt));
      const swing = Math.sin((now / 1000) * (DISCO_BPM / 60) * Math.PI);
      hand.position.x += groove * swing * 0.03;
      hand.position.y += groove * Math.abs(swing) * 0.02;
      hand.rotation.set(recoil * 0.12 + (act?.tip ?? 0), act?.turn ?? 0, groove * swing * 0.15 - (act?.roll ?? 0));
      // The left hand rises with the gun and takes hold of its front, turned round with it.
      offHand.visible = raised > 0.02 || !!act;
      const lower = 1 - raised;
      offHand.position.set(-gun.fore.x - lower * 0.15, gun.fore.y - lower * 0.4, -gun.fore.z + lower * 0.2).add(gun.group.position);
      if (act) offHand.position.set(-act.hand[0], act.hand[1], -act.hand[2]).add(gun.group.position);
      handFlash.position.copy(gun.muzzle).applyAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI);
      handFlash.position.add(gun.group.position);
      handFlash.scale.setScalar(0.8 + Math.random() * 0.8);
      if (now > flashUntil) handFlash.visible = false;
      if (id === 'flame' && controls.firing && state.phase === 'play' && self) {
        handFlash.visible = true;
        handFlash.scale.setScalar(1.6 + Math.random());
      }
    }

    const resizer = new ResizeObserver(() => {
      const { clientWidth: width, clientHeight: height } = wrap;
      if (!width || !height) return;
      renderer.setSize(width, height, false);
      pipeline?.setSize(width, height);
      camera.aspect = handCamera.aspect = width / height;
      baseFov = width < height ? 88 : FOV;
      camera.fov = baseFov;
      camera.updateProjectionMatrix();
      handCamera.updateProjectionMatrix();
    });
    resizer.observe(wrap);

    // --- Words ---

    function updateHud(state: State, mine: PlayerView) {
      const playing = state.phase === 'play' || state.phase === 'ready';
      const alive = !!self;
      const ghosting = floating() && state.phase === 'play';
      const sniper = WEAPONS[weapon] === 'sniper';
      const riding = aboard();
      const jumpable = riding && rideNow(performance.now()) >= RIDE_BOARD;
      // On a touch screen the Jump button says it instead.
      leapSign.hidden = !jumpable || (touch && !controls.pad);
      setText(leapKey, controls.pad ? '✕' : 'Space');
      setText(leapText, 'Jump!');
      jumpButton.classList.toggle('is-leap', jumpable);
      mapCanvas.classList.toggle('is-ride', riding);
      cross.hidden = !(alive || ghosting) || !playing || !!driving;
      cross.classList.toggle('is-wide', WEAPONS[weapon] === 'mallet' || WEAPONS[weapon] === 'shotgun' || WEAPONS[weapon] === 'flame');
      cross.classList.toggle('is-scope', sniper && zoomedIn);
      scope.hidden = !(sniper && zoomedIn);
      wrap.classList.toggle('is-locked', controls.locked);
      lockHint.hidden = touch || !!driving || easy || controls.pad || controls.locked || !(alive || ghosting || riding || mine.down) || !playing;

      // A ghost's trick ring fills up until it can slime someone again, and says when the next gift's ready.
      const now = performance.now();
      trickRing.hidden = !ghosting;
      if (ghosting) {
        const left = Math.max(0, slimeReadyAt - now) / 1000;
        const ready = left <= 0;
        trickRing.style.setProperty('--charge', slimeCharge(left).toFixed(3));
        trickRing.classList.toggle('is-ready', ready);
        setText(trickText, ready ? 'Slime!' : String(Math.ceil(left)));
        const giftLeft = Math.max(0, giftReadyAt - now) / 1000;
        const giftKey = controls.pad ? '□ ' : touch ? '' : 'G ';
        setText(giftText, giftLeft <= 0 ? `${giftKey}🎁` : `🎁 ${Math.ceil(giftLeft)}`);
        giftText.classList.toggle('is-ready', giftLeft <= 0);
        if (ready && !slimeRang) {
          slimeRang = true;
          sounds.play('slimeReady');
        }
      }
      // Next to something you can use: which button, and the ring.
      const device: PlayingWith = controls.pad ? 'pad' : touch ? 'touch' : 'keys';
      const prompt = useThing && usePrompt(useThing.kind, device);
      const share = useClock.at(now);
      // In a vehicle it would cover what you're driving, so it's only there as you get out. The help in the corner says how.
      useSign.hidden = !prompt || !!wheelUntil || (useThing?.kind === 'leave' && share === null);
      useButton.hidden = !prompt;
      if (prompt) {
        setText(useRing, prompt.icon);
        setText(useText, prompt.text);
        setText(useButton, prompt.button);
        useSign.style.setProperty('--share', (share ?? 0).toFixed(3));
        useSign.classList.toggle('is-on', share !== null);
      } else if (touchUse) {
        // It went away while it was held, and a hidden button never hears you let go.
        touchUse = false;
        useButton.classList.remove('is-down');
      }
      giftButton.hidden = downButton.hidden = !ghosting;
      giftButton.classList.toggle('is-waiting', ghosting && now < giftReadyAt);
      // A floating ghost has nothing to fire: it slimes people by flying into them.
      fireButton.hidden = ghosting || riding || mine.down > 0 || !!driving;
      jumpButton.hidden = mine.down > 0;
      danceButton.hidden = !canDance();
      setText(jumpButton, ghosting ? 'Up' : riding ? 'Jump!' : driving || lift ? '📣 Honk' : 'Jump');
      // Slide shows while you sprint, and stays while you're holding it.
      slideButton.hidden = !self || !(sprintingNow || slidingNow || touchSlide);
      swapButton.hidden = !!ghostSelf || riding || mine.down > 0 || !!driving;
      // Slime covers the screen and blurs the view for a moment, then drips off.
      const slimy = clamp((slimeUntil - now) / (SLIME_SPLAT * 1000), 0, 1);
      const covered = slimy > 0 ? Math.min(1, slimy * 2.5).toFixed(2) : '0';
      if (slimeSplat.style.opacity !== covered) slimeSplat.style.opacity = covered;
      slimeSplat.style.setProperty('--drip', (1 - slimy).toFixed(3));
      const blur = slimy > 0 ? `blur(${(slimy * 6).toFixed(1)}px)` : '';
      if (renderer.domElement.style.filter !== blur) renderer.domElement.style.filter = blur;

      bars.hidden = !alive;
      const fill = (b: ReturnType<typeof bar>, value: number, max: number) => {
        b.fill.style.width = `${(100 * value) / max}%`;
        setText(b.value, String(value));
      };
      fill(hpBar, mine.hp, MAX_HP);
      fill(shieldBar, mine.shield, MAX_SHIELD);
      fill(armorBar, mine.armor, MAX_ARMOR);
      hpBar.node.classList.toggle('is-low', mine.hp <= 30);
      const ours = driving ? vehicles.find((v) => v.id === driving!.id) : lift;
      vehicleBar.node.hidden = !ours;
      if (ours) {
        const { name, icon, hp } = VEHICLES[ours.kind];
        setText(vehicleBar.label, `${icon} ${name}`);
        fill(vehicleBar, ours.hp, hp);
        vehicleBar.node.classList.toggle('is-low', ours.hp < hp * 0.3);
      }
      const stamina = self ? self.sprint.bar : mine.sprint;
      const width = `${(100 * stamina).toFixed(1)}%`;
      if (sprintFill.style.width !== width) sprintFill.style.width = width;
      sprintBar.classList.toggle('is-shown', stamina < 0.999 || sprintingNow);
      sprintBar.classList.toggle('is-empty', stamina <= 0.005);

      slotList.hidden = !alive || !!driving;
      const rounds = alive && !driving ? roundsNow(now) : null;
      showAmmo(rounds, now, state.phase === 'play');
      slots.forEach((node, i) => {
        node.classList.toggle('is-owned', hasWeapon(mine.owned, i));
        node.classList.toggle('is-held', i === weapon);
        const uses = state.limited && hasWeapon(mine.owned, i) && !!ammoSpec(i);
        const [loaded, spare] = i === weapon && rounds ? rounds : roundsOf(mine, i);
        setText(node.querySelector<HTMLElement>('.nr-slot-ammo')!, uses ? `${loaded}/${spare}` : '');
        node.classList.toggle('is-dry', uses && loaded + spare <= 0);
        // The flamethrower is archived: nothing hands it out, so keep its slot out of the way.
        node.style.display = WEAPONS[i] === 'flame' && !hasWeapon(mine.owned, i) ? 'none' : '';
      });

      // The disguise you carry: which it is, how to use it, and how long until you can again.
      const costume = alive && mine.disguise ? DISGUISES[mine.disguise[0]] : undefined;
      costumeSlot.hidden = !costume;
      hideButton.hidden = !costume || !playing || !!hidingAs || !!driving || !!lift || self!.gliding;
      if (costume) {
        const { icon, name } = DISGUISE_LOOKS[costume];
        const wait = hidingAs ? 0 : Math.ceil(Math.max(0, costumeReadyAt - now) / 1000);
        setText(costumeIcon, icon);
        setText(costumeName, name);
        setText(costumeWait, hidingAs ? 'Hiding' : wait ? `${wait} s` : 'Ready');
        setText(costumeKey, controls.pad ? '↓' : 'T');
        costumeSlot.classList.toggle('is-owned', wait === 0);
        costumeSlot.classList.toggle('is-held', !!hidingAs);
        setText(hideButton, `${icon}\n${wait || 'Hide'}`);
        hideButton.classList.toggle('is-waiting', wait > 0);
      }

      const text = helpText(state);
      setText(help, text);
      help.hidden = text === '';
    }

    /** The ammo in the gun you're holding, and the sign over the crosshair while you reload or when you're nearly out. */
    function showAmmo(rounds: Rounds | null, now: number, playing: boolean) {
      ammoBox.hidden = !rounds;
      const progress = rounds && playing ? reloadNow(now) : null;
      const level = rounds ? levelOf(weapon, rounds) : 'full';
      cross.classList.toggle('is-busy', progress !== null);
      if (rounds) {
        setText(ammoLoaded, String(rounds[0]));
        setText(ammoSpare, `/ ${rounds[1]}`);
        for (const name of ['reload', 'low', 'empty'] as const) ammoBox.classList.toggle(`is-${name}`, level === name && progress === null);
        // How to reload, whenever you could.
        const could = progress === null && !(controls.pad && useThing && useThing.kind !== 'leave') && couldReload(now);
        ammoHint.hidden = !could;
        setText(ammoHint, controls.pad ? '□ Reload' : touch ? '↻ Reload' : 'R Reload');
      }
      // Nearly out says so for a moment, and the number stays red.
      const low = level === 'low' && playing;
      if (low && !wasLow) lowUntil = now + 2500;
      wasLow = low;
      const warn = progress === null && low && now < lowUntil;
      loadSign.hidden = progress === null && !warn;
      loadSign.classList.toggle('is-low', warn);
      loadBar.hidden = progress === null;
      setText(loadText, warn ? 'Low ammo!' : 'Reloading…');
      if (progress !== null) loadFill.style.width = `${(100 * progress).toFixed(1)}%`;
    }

    function helpText(state: State): string {
      if (aboard()) {
        if (controls.pad) return 'Look round with the right stick.';
        if (easy) return 'Turn with left and right.';
        return touch ? '' : 'Look round with the mouse.';
      }
      // Still floating down once the fight's on, there's still time to read how to play.
      if (state.phase === 'ready' || (state.phase === 'play' && self?.gliding && state.clock > GAME_SECONDS - 10)) {
        const reloads = (how: string) => (state.limited ? how : '');
        if (controls.pad) return `Left stick moves, click it (L3) to sprint, R3 (or ○) slides, right stick aims. R2 fires, hold L2 to aim steadier, ${reloads('□ reloads, ')}✕ jumps, L1 and R1 swap, hold □ to open a loot box or get in a vehicle, d-pad ↓ hides once you find a disguise, △ switches the view, d-pad ↑ dances, Share sets the quality.`;
        if (easy) return `Up and down move, left and right turn, double-tap up to sprint, C slides, and C again stops it. Enter fires, ${reloads('R reloads, ')}Space jumps, Q and E swap, hold G to open a loot box or get in a vehicle, T hides once you find a disguise, V switches the view, B dances.`;
        if (touch) return `Left thumb moves: push it right to the edge to sprint, then tap Slide to slide, and tap it again to stop. Right thumb aims. ${reloads('Tap your ammo to reload. ')}Hold Open next to a loot box, or Drive next to a vehicle. Find a disguise, then stand still and tap Hide. 💃 dances. Steer while you float down!`;
        return `WASD moves, hold Shift to sprint, C slides (C again stops it), Space jumps. Click and hold to fire, ${reloads('R to reload, ')}1–6 or the wheel to swap, hold G to open a loot box or get in a vehicle, T hides once you find a disguise, V switches the view, X swaps shoulders, B dances.`;
      }
      if (state.phase === 'play' && ghostSelf) {
        if (controls.pad) return 'Left stick floats, ✕ up, ○ down. Fly into players to slime them. □ drops a gift.';
        if (easy) return 'Up and down float, left and right turn. Tap Space to rise, hold it to sink. Fly into players to slime them. G drops a gift.';
        if (touch) return 'Left thumb floats, Up and Down rise and sink. Fly into players to slime them. 🎁 drops a gift.';
        return 'WASD floats, Space up, C or Shift down. Fly into players to slime them. G drops a gift.';
      }
      if (driving && performance.now() - drivingSince > 10000) return controls.pad ? 'Hold □ to get out' : touch ? '' : 'Hold G to get out';
      if (driving) {
        if (controls.pad) return 'Left stick steers and goes. R2 is gas, L2 brakes and backs up. ✕ honks, right stick looks round, hold □ to get out.';
        if (touch) return 'Left thumb drives: push the way you want to go. Hold Get out to hop out.';
        return `${easy ? 'Up goes, down brakes and backs up, left and right steer' : 'W goes, S brakes and backs up, A and D steer'}. Space honks, hold G to get out.`;
      }
      if (lift && self) {
        const [use, look] = controls.pad ? ['Hold □', 'Right stick looks round, R2 fires, tap □ to reload, ✕ honks.'] : touch ? ['', 'Right thumb looks round. Fire away!']
          : ['Hold G', easy ? 'Left and right look round, Enter fires, Space honks.' : 'Look round with the mouse and click to fire. Space honks.'];
        if (!lift.driver) return `Nobody's driving! ${touch && !controls.pad ? 'Hold Take over' : use} to take the wheel.`;
        if (performance.now() - liftedSince > 10000) return use && `${use} to get out`;
        return `${look} ${use ? `${use} to get out.` : 'Hold Get out to hop out.'}`;
      }
      if (state.phase !== 'play' || !self) return '';
      if (state.clock <= GAME_SECONDS - 15) return '';
      const stay = state.stormOff ? '' : ' Stay inside the zone.';
      return hasGun(state.players.find((p) => p.id === me)?.owned ?? 0) ? `${state.limited ? 'Grab guns, ammo and gear!' : 'Grab weapons and gear!'}${stay}`
        : 'All you have is your mallet. Go and find a gun!';
    }

    function bannerText(state: State): [string, string] {
      const mine = state.players.find((p) => p.id === me);
      if (state.phase === 'pick') return ['', ''];
      if (state.phase === 'ready') {
        const down = self && !self.gliding;
        return [`Fight in ${Math.ceil(state.clock)}`, aboard() ? 'Pick a place to land, and hop off when you like'
          : down ? 'Grab what you can!' : 'Steer to where you want to land'];
      }
      if (state.phase === 'play') {
        if (!mine || mine.alive) return ['', ''];
        if (mine.down) {
          // The ring says who's helping, once someone is.
          return ["💫 You're down!", mine.helper ? 'Hold on!' : `A teammate beside you can get you up. ${Math.ceil(mine.down)} s left`];
        }
        const by = mine.by === 'zone' ? 'the zone' : mine.by === 'alien' ? 'an alien 👽'
          : mine.by === 'sasquatch' ? 'the sasquatch 🦶' : mine.by === 'pirates' ? 'a cannonball 🏴‍☠️'
            : mine.by === 'gnome' ? 'a garden gnome 🍄' : mine.by === 'kraken' ? 'the kraken 🐙' : mine.by === 'chicken' ? 'an egg 🥚'
              : nameOf(mine.by);
        // With teams, nobody's placed until their whole team is out.
        const came = !state.teams || state.teams.off ? `You came #${mine.place}.` : mine.place ? `Your team came #${mine.place}.` : "Your team's still in!";
        if (floating()) {
          return performance.now() - ghostSince < 4000 ? ["👻 You're a ghost!", `Knocked out by ${by}. ${came}`] : ['', ''];
        }
        const watch = !watching ? '' : !mayWatch(false, solo, state.phase) ? `Watching ${nameOf(watching)}.`
          : `Watching ${nameOf(watching)}. ${touch ? 'Tap Jump' : 'Press Space'} for someone else.`;
        return [`Knocked out by ${by}!`, `${solo ? '' : `${came} `}${watch}`];
      }
      const kos = mine ? `${mine.kills} knockout${mine.kills === 1 ? '' : 's'}` : '';
      if (solo) return [mine?.alive ? 'You survived!' : 'Knocked out!', kos];
      if (state.teams && !state.teams.off) return resultText(state, me, nameOf);
      const won = state.players.filter((p) => p.place === 1);
      const place = mine ? `You came #${mine.place} with ${kos}.` : '';
      if (won.length === 0) return ['Nobody won!', place];
      if (won.length > 1) return [`Tie! ${won.map((p) => nameOf(p.id)).join(' & ')}`, place];
      return [won[0]!.id === me ? 'You win! 🏆' : `${nameOf(won[0]!.id)} wins!`, won[0]!.id === me ? kos : place];
    }

    /** Who got whom, with `down` for only knocking them down. */
    function addFeed(by: string, on: string, weaponIndex: number, down = false) {
      const line = el('nr-feed-line', feed);
      line.style.setProperty('--who', colorOf(by));
      line.style.setProperty('--whom', colorOf(on));
      if (by === 'zone') {
        line.append('The zone got ');
      } else if (by === 'alien') {
        line.append('👽 An alien got ');
      } else if (by === 'sasquatch') {
        line.append('🦶 The sasquatch got ');
      } else if (by === 'pirates') {
        line.append('🏴‍☠️ A cannonball got ');
      } else if (by === 'gnome') {
        line.append('🍄 A garden gnome got ');
      } else if (by === 'kraken') {
        line.append('🐙 The kraken got ');
      } else if (by === 'chicken') {
        line.append('🥚 An egg got ');
      } else {
        el('', line, 'b').textContent = nameOf(by);
        line.append(` ${weaponIndex === RUN_OVER ? '🏎️' : ICONS[WEAPONS[weaponIndex] ?? 'smg']} `);
      }
      el('', line, 'i').textContent = nameOf(on);
      if (down) line.append(' 💫');
      showFeed(line);
    }

    /** Someone got a teammate back up. */
    function addHelp(by: string, on: string) {
      const line = el('nr-feed-line', feed);
      line.style.setProperty('--who', colorOf(by));
      line.style.setProperty('--whom', colorOf(on));
      el('', line, 'b').textContent = nameOf(by);
      line.append(' 🤝 ');
      el('', line, 'i').textContent = nameOf(on);
      showFeed(line);
    }

    function showFeed(line: HTMLElement) {
      while (feed.children.length > 5) feed.firstElementChild!.remove();
      window.setTimeout(() => line.remove(), 6000);
    }

    function popNumber(damage: number | string) {
      const node = el('nr-pop', pops);
      node.textContent = String(damage);
      node.style.left = `${20 + Math.random() * 20}px`;
      window.setTimeout(() => node.remove(), 800);
    }

    let markerAnimation: Animation | null = null;
    function showMarker(ko: boolean) {
      marker.classList.toggle('is-ko', ko);
      markerAnimation?.cancel();
      markerAnimation = marker.animate([{ opacity: 1, scale: '1.3' }, { opacity: 0, scale: '1' }], { duration: ko ? 450 : 220 });
    }

    function updateVote(state: State) {
      vote.hidden = state.phase !== 'pick';
      if (vote.hidden) return;
      const myVote = state.votes[me];
      cards.forEach(({ card, dots }, i) => {
        card.classList.toggle('is-mine', myVote === i);
        card.classList.toggle('is-focus', focusCard === i);
        const voters = Object.entries(state.votes).filter(([, v]) => v === i).map(([id]) => id);
        if (dots.dataset.who !== voters.join()) {
          dots.dataset.who = voters.join();
          dots.replaceChildren(...voters.map((id) => {
            const dot = document.createElement('span');
            dot.className = 'nr-dot';
            dot.style.setProperty('--player', colorOf(id));
            dot.title = nameOf(id);
            return dot;
          }));
        }
      });
      setText(voteHelp, controls.pad ? 'L1 and R1 pick a map, ✕ votes.'
        : touch ? 'Tap the one you want.' : 'Click one, or press 1–6. Arrows and Enter work too.');
      const teams = teamsText(state, me, nameOf);
      voteTeams.hidden = !teams;
      setText(voteTeams, teams ?? '');
      const mine = state.players.find((p) => p.id === me);
      if (state.teams && !state.teams.off && mine) voteTeams.style.setProperty('--team', teamLook(state.teams.mode, mine.team).color);
      setText(voteClock, `Starting in ${Math.ceil(state.clock)}…`);
    }

    return {
      update(state) {
        const now = performance.now();
        const before = latest;
        latest = state;
        if (state.map && !arena) buildMap(state.map.kind, state.map.seed, state.limited);
        if (arena && world) {
          // Before anything else looks at the map, so your own steps, aim and camera go by what's still there.
          const held = before && before.smashed !== state.smashed ? [...actors].filter(([id, actor]) => id !== me && actor.isStood(arena!)) : [];
          const { changed, heard } = rubble.show(state, arena, world);
          if (changed.length > 0) {
            map?.remove(changed);
            gnomeView?.remove(arena.gnomes.flatMap((_, i) => (isGnomeGone(arena!, i) ? [i] : [])));
          }
          // Drawn a little in the past, they haven't started to drop yet, but they don't go on standing on nothing.
          for (const [, actor] of held) if (!actor.isStood(arena)) actor.letGo();
          const mine = state.players.find((p) => p.id === me);
          const near = (spots: [number, number][]) => !!mine && spots.some(([x, z]) => Math.hypot(x - mine.x, z - mine.z) < EARSHOT);
          if (near(heard.breaks)) sounds.play('smash');
          if (near(heard.falls)) sounds.play('timber');
          crackwork.show(state, arena, world);
          scorches.show(state.scorches, arena, world);
        }
        updateVote(state);

        const { at } = state;
        const newest = history[history.length - 1];
        if (newest?.at === at) {
          newest.state = state;
        } else {
          if (timing.arrive(at, now)) history = [];
          history.push({ at, state });
          // Frames do the trimming, and a hidden tab draws none, so cap it here too.
          if (history.length > 60) history.splice(0, history.length - 60);
        }

        const mine = state.players.find((p) => p.id === me);
        for (const p of state.players) actors.get(p.id)?.reload.note(p.weapon, p.alive ? p.reload : 0, now);
        useClock.note(mine?.using ?? null, useThing?.seconds ?? LOOT_OPEN_SECONDS, now);
        if (before) {
          // Coming out of your own disguise puffed the moment you stirred.
          const changes = state.changes.filter(([id]) => id !== shedProp);
          for (const cue of cuesFor(before, state, me)) if (cue !== 'undisguise' || changes.length > 0) sounds.play(cue);
          for (const [, x, y, z] of changes) effects.costume(x, y, z);
          // The controller shakes when you're shot, blown or knocked about, even for no damage.
          const shake = controls.pad ? rumbleFor(state, me) : null;
          if (shake) shakePads(shake);
          incoming.note(before, state, me, now / 1000);
          // Your own bounces squashed their pad already, when your browser saw them.
          for (const [by, pad] of state.bounces) if (by !== me || !self) squashPad(pad);
          // Mallets: everyone else's swings, stars where they land, and you popping up if one got you.
          for (const by of state.swings) if (by !== me) actors.get(by)?.swing();
          const was = before.players.find((p) => p.id === me);
          const costume: DisguiseKind | undefined = mine?.disguise ? DISGUISES[mine.disguise[0]] : undefined;
          if (costume && mine?.disguise) {
            const { icon, a } = DISGUISE_LOOKS[costume];
            const how = controls.pad ? 'press d-pad ↓' : touch ? 'tap Hide' : 'press T';
            if (was?.disguise?.[0] !== mine.disguise[0]) showToast(`${icon} You can turn into ${a}! Stand still and ${how}`);
            else if (mine.disguise[1] && !was.disguise[1]) showToast(`${icon} You're ${a}! Move, jump or shoot to come out`);
          }
          const ammo = was && mine ? ammoChange(was, mine) : null;
          if (ammo === 'more') ammoBox.classList.add('is-more');
          if (ammo === 'dry') showToast(`Your ${SPECS[WEAPONS[was!.weapon]!].name} is out of ammo! Look for a red ammo box`);
          // Stood on an ammo box with only a mallet: say why nothing happens.
          if (state.limited && mine?.alive && !mine.gliding && (state.phase === 'play' || state.phase === 'ready') && now - saidNoGun > 8000 && gunsCarried(mine.owned).length === 0
            && [
              ...(arena?.pickups.filter((p, i) => p.kind === 'ammo' && !state.gone.includes(i)) ?? []),
              ...state.drops.filter(([, kind]) => isAmmo(PICKUPS[kind]!)).map(([, , x, y, z]) => ({ x, y, z })),
            ].some((p) => Math.hypot(p.x - mine.x, p.z - mine.z) < 1.7 && Math.abs(p.y - mine.y) < 2)) {
            saidNoGun = now;
            showToast('An ammo box! Find a gun first, then come back');
          }
          for (const [, on, x, y, z] of state.bonks) {
            effects.sparks(x, y, z, 0xffe14d, 3, 5);
            effects.sparks(x, y, z, 0xff5fa2, 4, 4);
            // Bonked in a bubble, only that pops.
            if (on === me && !was?.caught) self?.pop(MALLET_SHOVE_UP);
          }
          // Vehicles: people launched off the front of them, crunches, breakdowns and horns.
          for (const [by, on, , speed] of state.rams) {
            const p = state.players.find((q) => q.id === on);
            if (p) {
              effects.sparks(p.x, p.y + 0.6, p.z, 0xffe14d, 12, 6);
              effects.dust(p.x, p.y, p.z);
            }
            if (on === me) {
              self?.pop(ramUp(speed));
              showToast(`🏎️ Boing! ${nameOf(by)} ran into you!`);
            } else if (by === me) showToast(`🏎️ Boing! You sent ${nameOf(on)} flying!`);
          }
          for (const [id] of state.crashes) {
            const v = vehicles.find((o) => o.id === id);
            garage?.rig(id)?.shake();
            if (v) effects.sparks(v.x + Math.sin(v.yaw) * 1.2, v.y + 0.5, v.z + Math.cos(v.yaw) * 1.2, 0xffd9a0, 10, 6);
          }
          for (const [, x, y, z] of state.breakdowns) {
            effects.smoke(x, y + 0.4, z, 30);
            effects.sparks(x, y + 0.7, z, 0xffc24f, 14, 6);
          }
          const drove = was ? Math.max(was.driving, was.passenger) : -1;
          if (state.breakdowns.some(([id]) => id === drove)) showToast('💨 Pfffft! It broke down! Hop out and find another');
          for (const id of state.honks) {
            const v = vehicles.find((o) => o.id === id);
            // Yours honked the moment you pressed it. The other one in it with you may have pressed it, though.
            const inIt = !!mine && isAboard(mine) && id === Math.max(mine.driving, mine.passenger);
            if (v && !(inIt && now - honkedAt < 1000)) sounds.honk(v.kind, inIt ? 1 : honkAt(Math.hypot(v.x - shown.x, v.z - shown.z)));
          }
          // Someone hopping in next to you, and being left on your own in one.
          if (mine && was && mine.alive) {
            const other = state.players.find((p) => p.id !== me && isAboard(mine) && Math.max(p.driving, p.passenger) === Math.max(mine.driving, mine.passenger));
            const old = other && before.players.find((p) => p.id === other.id);
            if (mine.passenger >= 0 && was.passenger < 0 && other) showToast(`💺 You're riding with ${nameOf(other.id)}. You do the shooting!`);
            else if (mine.driving >= 0 && other && old && !isAboard(old)) showToast(`💺 ${nameOf(other.id)} hopped in with you!`);
            else if (mine.passenger >= 0 && was.passenger >= 0 && !other && before.players.some((p) => p.driving === mine.passenger)) {
              showToast(`🛞 Nobody's driving! ${touch && !controls.pad ? 'Hold Take over' : `Hold ${controls.pad ? '□' : 'G'}`} to take the wheel`, 3500);
            }
          }
          // Other people's shots, from their barrels.
          for (const [by, w, x0, y0, z0, x1, y1, z1] of state.shots) {
            if (by === me) continue;
            const actor = actors.get(by);
            const from = actor?.root.visible ? actor.person.muzzle(new THREE.Vector3()) : new THREE.Vector3(x0, y0, z0);
            const id = WEAPONS[w];
            if (id === 'bubble') {
              effects.bubblePop(from.x, from.y, from.z, 0.15);
              continue;
            }
            effects.flash(from, id === 'shotgun' ? 0.35 : 0.22);
            if (id === 'rpg') continue;
            const to = new THREE.Vector3(x1, y1, z1);
            effects.tracer(from, to, id === 'sniper' ? 0.06 : 0.03, id === 'sniper' ? 0.3 : 0.08);
            if (to.distanceTo(new THREE.Vector3(x0, y0, z0)) < SPECS[id ?? 'smg'].range - 0.1) effects.sparks(x1, y1, z1, 0xffffff, 3);
          }
          for (const [x, y, z, size] of state.bursts) effects.bubblePop(x, y, z, size);
          for (const [by, on] of state.catches) {
            if (by === me) showMarker(false);
            if (on === me) showToast(`🫧 Bloop! Caught in ${nameOf(by)}'s bubble!`);
            else if (by === me) showToast(on.startsWith('alien:') ? '🫧 You bubbled an alien!' : `🫧 You bubbled ${nameOf(on)}!`);
          }
          for (const [x, y, z, by] of state.booms) {
            effects.boom(x, y, z);
            if (by === 'pirates') effects.splash(x, y, z);
          }
          for (const blow of blowsIn(state)) {
            // Others were hit where they really were, and fly off once the time on screen gets to it.
            const at = blow.on === me ? undefined : state.players.find((p) => p.id === blow.on);
            actors.get(blow.on)?.knock(blow, at, at ? (timing.delay(now) - DELAY_MS) / 1000 : 0);
          }
          for (const [by, on, damage] of state.hits) {
            const victim = state.players.find((p) => p.id === on);
            const old = before.players.find((p) => p.id === on);
            actors.get(on)?.ouch(!!old && old.shield > 0);
            if (on.startsWith('vehicle:')) garage?.rig(Number(on.slice(8)))?.shake();
            if (on.startsWith('alien:')) alienActors.get(Number(on.slice(6)))?.ouch();
            if (by === me && on !== me) {
              popNumber(damage);
              showMarker(!!victim && !victim.alive);
            }
            if (on === me) hurtLevel = Math.min(0.9, hurtLevel + 0.25 + damage / 100);
          }
          // Aliens pop in a cartoon puff of green smoke.
          for (const [by, x, y, z] of state.pops) {
            effects.poof(x, y, z, '#5dff4a');
            effects.sparks(x, y + 0.8, z, 0x7dff6a, 20, 6);
            if (by === me) showMarker(true);
          }
          // Garden gnomes pop in a burst of confetti.
          for (const [by, x, y, z] of state.confetti) {
            effects.confetti(x, y, z);
            if (by === me) showMarker(true);
          }
          if (state.gnomeSpots.length > 0 && before.gnomeSpots.length === 0) showToast('🍄 The garden gnomes have come alive!');
          if (state.gnomes.some((g) => g[5] === 2) && !before.gnomes.some((g) => g[5] === 2)) {
            showToast('🍄 The gnomes froze back into lawn ornaments');
          }
          if (state.confetti.some(([by]) => by === 'gnome') && state.hits.some(([by, on]) => by === 'gnome' && on === me)) {
            showToast('🎉 Boop! A gnome got you!');
          }
          // Shots bounce off the sasquatch's fur and do nothing.
          let shrugged = false;
          for (const [by, x, y, z] of state.shrugs) {
            effects.fluff(x, y, z);
            if (by === me) shrugged = true;
          }
          if (state.shrugs.length > 0) squatchActor?.flinch();
          if (shrugged && !pops.querySelector('.is-shrug')) {
            popNumber('No effect!');
            pops.lastElementChild?.classList.add('is-shrug');
          }
          if (state.swipes.length > 0) squatchActor?.swipe();
          // Hits on the pigeon ruffle its feathers.
          const ruffled = state.hits.filter(([, on]) => on === 'pigeon').length;
          if (ruffled > 0 && pigeonSpot) {
            pigeonActor?.flinch();
            effects.feathers(pigeonSpot.x, pigeonSpot.y + PIGEON_HEIGHT * 0.5, pigeonSpot.z, Math.min(6, 2 + ruffled), PIGEON_RADIUS * 0.6);
          }
          const pigeonNow = state.pigeon;
          const pigeonWas = before.pigeon;
          if (pigeonNow && !pigeonWas) showToast('🐦 A giant pigeon is landing on a roof!');
          if (pigeonNow && pigeonWas && pigeonNow[4] !== pigeonWas[4]) {
            if (pigeonNow[4] === 3) {
              showToast('🐦 The pigeon panicked and dropped its loot!');
              effects.feathers(pigeonNow[0], pigeonNow[1] + PIGEON_HEIGHT * 0.5, pigeonNow[2], 30, PIGEON_RADIUS);
            }
            if (pigeonNow[4] === 4) showToast('🐦 The pigeon flew away');
          }
          if (state.gusts.includes(me)) showToast('💨 Whoosh! Blown by the pigeon!');
          if (state.ship && !before.ship) showToast('🏴‍☠️ Pirate ship ahoy! Watch out for cannonballs!');
          if (state.ship?.[3] === 2 && before.ship?.[3] !== 2) showToast('🏴‍☠️ The pirate ship is sailing away');
          if (state.tsunami && !before.tsunami) showToast('🌊 Tsunami warning! Get to high ground!');
          if (state.washes.includes(me)) showToast('🌊 Whoa! Washed away by the wave!');
          if (state.kraken !== null && before.kraken === null) showToast('🐙 The kraken is awake! Watch out for tentacles on the beach!');
          if (state.kraken === 0 && (before.kraken ?? 0) > 0) showToast('🐙 The kraken went back to sleep');
          if (state.hits.some(([by, on]) => by === 'kraken' && on === me)) showToast('🐙 Splat! Slammed by a tentacle!');
          // Tentacles splash up out of the water, slap the sand, and splash back under when they're shot.
          const wasUp = new Map(before.tentacles.map((v) => [v[0], v[3]]));
          for (const [id, x, z, mode] of state.tentacles) {
            const was = wasUp.get(id);
            if (was === undefined || (mode === 5 && was !== 5)) effects.splash(x, 0, z);
          }
          for (const [x, z] of state.slams) {
            effects.splash(x, 0, z);
            effects.sparks(x, 0.4, z, 0xe8d8a8, 10, 5);
          }
          for (const [, on] of state.hits) if (on.startsWith('tentacle:')) kraken?.ouch(Number(on.slice(9)), now / 1000);
          if (state.chickenRain !== null && before.chickenRain === null) showToast("🐔 It's raining chickens! Look out for their eggs!");
          if (state.chickenRain === 0 && (before.chickenRain ?? 0) > 0) showToast('🐔 The chickens have flown the coop');
          if (state.hits.some(([by, on]) => by === 'chicken' && on === me)) showToast('🥚 Splat! An egg went off!');
          for (const [x, y, z] of state.cracks) effects.eggPop(x, y, z);
          // Chickens vanish in a puff of feathers, and lose a few when they're bumped.
          for (const [x, y, z] of state.puffs) effects.feathers(x, y + 0.3, z, 10, 0.3);
          const strutting = new Set(before.chickens.filter((c) => c[5] === 1).map((c) => c[0]));
          for (const [id, x, y, z, , mode] of state.chickens) if (mode === 2 && strutting.has(id)) effects.feathers(x, y + 0.35, z, 3, 0.2);
          if (state.chest && !before.chest) showToast('💰 The pirates left a treasure chest on the beach!');
          if (state.looted) {
            const [who, gift] = state.looted;
            showToast(who === me ? `💰 Treasure! You got the ${SPECS[WEAPONS[gift] ?? 'sniper'].name} and armor!` : `💰 ${nameOf(who)} grabbed the treasure!`);
          }
          if (state.squatch && !before.squatch) showToast('🦶 Something big is in the woods…');
          if (state.night !== null && before.night === null) showToast('🌙 Night is falling…');
          // The magic mushroom ring: sprouting in a sparkle, people bouncing and eating, and shrinking away.
          if (state.mushrooms !== null && before.mushrooms === null) {
            showToast('🍄 Mushrooms are sprouting!');
            for (const [, kind, x, y, z] of state.shrooms) effects.sparks(x, y + (kind === 0 ? CAP_TOP : 0.5), z, 0xfff27a, kind === 0 ? 14 : 6, 4);
          }
          if (state.mushrooms === null && before.mushrooms !== null && state.phase === 'play') {
            showToast('🍄 The mushrooms shrank back into the ground');
            for (const [, , x, y, z] of before.shrooms) effects.poof(x, y + 0.5, z, '#e8d8ff');
          }
          // Your own bounces squashed their cap already, when your browser saw them.
          for (const [by, id] of state.boings) if (by !== me || !self) shroomRing?.squash(id);
          for (const [who, size, id] of state.munches) {
            const spot = before.shrooms.find((m) => m[0] === id);
            if (spot) effects.sparks(spot[2], spot[3] + 0.5, spot[4], size === 1 ? 0x7ae8ff : 0xff9a5a, 12, 5);
            if (who === me) {
              showToast(size === 1
                ? '🍄 Bloop! You\'re tiny! Harder to hit and quicker, but your shots are weaker'
                : '🍄 Boing! You\'re a giant! Tougher, but easier to hit');
            }
          }
          if (state.shrunk.includes(me) && mine?.alive) showToast('🍄 Pop! Back to your normal size');
          // The zoo animals: bursting in, bumping people, bolting when they're shot, and rounded up.
          if (state.zoo !== null && before.zoo === null) showToast('🦍 Zoo animals on the loose! Watch out for bumps!');
          if (state.animals.length === 0 && before.animals.length > 0 && state.phase === 'play') {
            showToast('🦍 The zookeepers rounded up the animals');
            for (const [, x, y, z] of before.animals) effects.poof(x, y, z, '#e8d8a8');
          }
          for (const [id, on] of state.bumps) {
            zooActors?.bump(id);
            const p = state.players.find((q) => q.id === on);
            if (p) effects.sparks(p.x, p.y + 0.4, p.z, 0xd8c8a0, 8, 4);
            if (on === me) {
              showToast(id === 2 ? '🦍 Whoa! Tossed by the gorilla!' : id === 1 ? '🦘 Boing! Kicked by the kangaroo!' : '🪶 Oof! Bumped by the ostrich!');
            }
          }
          for (const [id, by] of state.spooks) {
            zooActors?.flinch(id);
            if (by === me && !pops.querySelector('.is-shrug')) {
              popNumber('Spooked!');
              pops.lastElementChild?.classList.add('is-shrug');
            }
          }
          if (state.disco && !before.disco) showToast(state.stormOff ? '🪩 Disco storm! It heals everyone, wherever you are. Dance!' : '🪩 Disco storm! The zone heals you. Go dance in it!');
          if (state.disco && before.disco && state.disco <= DISCO_WARN && before.disco > DISCO_WARN) {
            showToast(`🪩 The disco ends in ${DISCO_WARN} s.${state.stormOff ? '' : ' Get back in the circle!'}`);
          }
          if (!state.disco && before.disco && state.phase === 'play') showToast(`🪩 The disco is over.${state.stormOff ? '' : ' The zone hurts again!'}`);
          const gravity = gravityChange(before, state);
          if (gravity === 'start') showToast('🌙 Low gravity! Jump!');
          if (gravity === 'end') showToast('🌍 Gravity is back!');
          if (state.ufos.length > 0 && before.ufos.length === 0) {
            showToast(state.ufos.length === 1 ? '👽 UFO incoming!' : `👽 ${state.ufos.length} UFOs incoming!`);
          }
          // Slime: a splash of green goo on whoever a ghost flew into, and all over their screen.
          for (const [by, on] of state.slimes) {
            const p = state.players.find((q) => q.id === on);
            if (p) effects.sparks(p.x, p.y + 1.4, p.z, SLIME_GREEN, 16, 4);
            if (on === me) {
              slimeUntil = now + SLIME_SPLAT * 1000;
              showToast(`🟢 Slimed! ${nameOf(by)}'s ghost flew right into you!`);
            } else if (by === me) {
              showToast(`👻 Slimed ${nameOf(on)}!`);
            }
          }
          for (const who of state.gifts) {
            const p = state.players.find((q) => q.id === who);
            if (p) effects.sparks(p.x, p.y + 0.8, p.z, 0xc77dff, 12, 3);
            // HD: the gift lights up the ground round it in a soft purple, with one of the flash lights that are always there.
            if (p) effects.glow(p.x, p.y + 0.8, p.z, 12, 8, 0.5, 0xc77dff);
            if (who === me) showToast('🎁 You dropped a gift!');
          }
          // A loot box bursting open: sparks, its own colors flying everywhere, and a flash of its light.
          for (const [, id] of state.unboxed) {
            const box = arena?.loot[id];
            if (!box) continue;
            effects.confetti(box.x, box.y + 0.4, box.z, LOOT_COLORS);
            effects.sparks(box.x, box.y + 0.9, box.z, LOOT_COLORS[3]!, 16, 6);
            effects.glow(box.x, box.y + 1, box.z, 18, 12, 0.5, LOOT_COLORS[3]!);
          }
          // A gift popping open: purple and gold confetti, and a toast for who opened it and the ghost who dropped it.
          for (const [who, from, inside, x, y, z] of state.opened) {
            effects.confetti(x, y, z, GIFT_CONFETTI);
            const giver = state.players.find((p) => p.id === from);
            if (who === me) showToast(giftToast(inside, nameOf(from), giver && mine && areMates(giver, mine) ? TEAM_GIFT : 1));
            else if (from === me) showToast(`🎁 ${nameOf(who)} opened your gift!`);
          }
          if (mine?.ghost && !before.players.find((p) => p.id === me)?.ghost) showToast("👻 You're a ghost! Fly into players to slime them");
          // A dance starting: a burst of music notes over them.
          for (const [who] of state.dances) {
            const p = state.players.find((q) => q.id === who);
            if (p && (who === me || Math.hypot(p.x - eye.x, p.z - eye.z) < DANCE_EARSHOT)) effects.notes(p.x, p.y + 2, p.z, 8);
          }
          // Teams: who you're with as it starts, teammates jumping off the giant pigeon, and people knocked down and helped up.
          if (state.phase === 'ready' && before.phase === 'pick') {
            const text = teamsText(state, me, nameOf);
            if (text) showToast(text, 5000);
          }
          if (state.phase === 'ready' && mine) {
            const jumped = matesOf(state.players, me).filter((p) => !p.riding && before.players.find((q) => q.id === p.id)?.riding);
            if (jumped.length > 0) showToast(`🪂 ${listNames(jumped.map((p) => nameOf(p.id)))} jumped!`);
          }
          for (const [by, on, w] of state.downs) {
            addFeed(by, on, w, true);
            const p = state.players.find((q) => q.id === on);
            if (p) effects.sparks(p.x, p.y + 1.6, p.z, 0xffe14d, 16, 5);
            if (by === me) {
              showToast(`💫 You knocked down ${nameOf(on)}!`);
              showMarker(true);
            }
          }
          for (const [by, on] of state.ups) {
            addHelp(by, on);
            const p = state.players.find((q) => q.id === on);
            if (p) effects.confetti(p.x, p.y + 0.6, p.z);
            if (on === me) showToast(`🤝 ${nameOf(by)} got you back up!`);
            else if (by === me) showToast(`🤝 You got ${nameOf(on)} back up!`);
          }
          for (const [by, on, w] of state.outs) {
            addFeed(by, on, w);
            const p = state.players.find((q) => q.id === on);
            if (p && !actors.get(on)?.knockOut()) effects.poof(p.x, p.y, p.z, colorOf(on));
          }
          const old = before.players.find((p) => p.id === me);
          if (mine && old && mine.alive && mine.hp < old.hp && !state.hits.some(([, on]) => on === me)) {
            hurtLevel = Math.min(0.6, hurtLevel + 0.12); // The zone.
          }
        }

        if (mine) {
          timeAnswer(mine.seen, at, now);
          const active = mine.alive && !!arena && (state.phase === 'ready' || state.phase === 'play' || state.phase === 'done');
          if (leaptAt && (!mine.riding || now - leaptAt > LEAP_CONFIRM)) {
            // The server's let us off too. If it never does, we're still sitting there.
            if (mine.riding) self = null;
            leaptAt = 0;
          }
          if (active && !self && !mine.riding) {
            self = new Self(arena!, mine);
            slack = { x: 0, y: 0, z: 0 };
            // The ride ended with us still on it: we drop off from where the pigeon is on our screen.
            if (before?.players.find((p) => p.id === me)?.riding) {
              slack = { x: shown.x - mine.x, y: shown.y - mine.y, z: shown.z - mine.z };
              showToast('🐦 Last stop! The pigeon dropped you off');
              sounds.play('leap');
            }
          } else if (!active && self) {
            self = null;
            driving = null;
            lifted = false;
            // Out of a game with others, you'll be back as a ghost in a moment, so the mouse stays locked.
            if (document.pointerLockElement && (solo || state.phase !== 'play')) document.exitPointerLock();
          } else if (self && mine.passenger >= 0 && arena) {
            // A passenger is carried along (see `lift`). Hopping in, or once the driver hears they've swapped, the view glides over.
            const ours = lifted && !driving ? undefined : vehiclesIn(arena, state).find((v) => v.id === mine.passenger);
            if (ours) {
              const seat = seatIn(vehicles.find((v) => v.id === ours.id) ?? ours, ours.kind, 1);
              slack = { x: slack.x + self.body.x - seat.x, y: slack.y + self.body.y - seat.y, z: slack.z + self.body.z - seat.z };
              driving = null;
              lifted = true;
              liftedSince = now;
              myDance = 0;
            }
          } else if (self && mine.driving >= 0 && arena) {
            lifted = false;
            // Driving: the vehicle's put right, and we just sit in it. Getting in, the view glides over.
            const ours = vehiclesIn(arena, state).find((v) => v.id === mine.driving);
            if (ours && driving?.id !== ours.id) {
              const from = self.body;
              driving = new DriveSelf(arena, ours);
              const seat = seatIn(ours, ours.kind);
              slack = { x: slack.x + from.x - seat.x, y: slack.y + from.y - seat.y, z: slack.z + from.z - seat.z };
              drivingYaw = ours.yaw;
              drivingSince = now;
              lookedAt = -Infinity;
              myDance = 0;
            } else if (ours && driving) {
              const { x, y, z } = driving.body;
              driving.correct(ours, now - lag);
              slack.x += x - driving.body.x;
              slack.y += y - driving.body.y;
              slack.z += z - driving.body.z;
            }
          } else if (self && (driving || lifted)) {
            // Out of it: we're beside it now.
            driving = null;
            lifted = false;
            self = new Self(arena!, mine);
            slack = { x: shown.x - mine.x, y: shown.y - mine.y, z: shown.z - mine.z };
          } else if (self && !mine.riding) {
            const { x, y, z } = self.body;
            self.correct(mine, now - lag);
            slack.x += x - self.body.x;
            slack.y += y - self.body.y;
            slack.z += z - self.body.z;
          }
          // Back as a ghost: float about until the game ends.
          const haunting = mine.ghost && !!arena && (state.phase === 'play' || state.phase === 'done');
          if (haunting && !ghostSelf) {
            ghostSelf = new GhostSelf(arena!, mine);
            ghostSince = now;
            watching = null;
            slack = { x: 0, y: 0, z: 0 };
            slimeRang = true;
          } else if (!haunting && ghostSelf) {
            ghostSelf = null;
          } else if (ghostSelf) {
            const { x, y, z } = ghostSelf.body;
            ghostSelf.correct(mine, now - lag);
            slack.x += x - ghostSelf.body.x;
            slack.y += y - ghostSelf.body.y;
            slack.z += z - ghostSelf.body.z;
          }
          if (mine.ghost) {
            // We may have just dropped a gift, so wait for the server to say when the next one's ready.
            if (mine.gift > 0 || now >= giftReadyAt) giftReadyAt = now + mine.gift * 1000;
            // Slime recharges after we fly into someone, which only the server knows.
            if (mine.slime > 0 && now >= slimeReadyAt) slimeRang = false;
            slimeReadyAt = now + mine.slime * 1000;
          }
          // Until the server has heard that we came out, our own guess at when it's ready stands.
          if (mine.disguise && !mine.disguise[1]) costumeReadyAt = now + mine.disguise[2] * 1000;
          if (mine.weapon !== serverWeapon) {
            // Picking up a new weapon switches to it.
            serverWeapon = mine.weapon;
            weapon = mine.weapon;
            guess.clear();
          }
          if (!hasWeapon(mine.owned, weapon)) weapon = 0;
        }

        const alive = state.players.filter((p) => p.alive).length;
        aliveLabel.hidden = zoneLabel.hidden = state.phase === 'pick';
        const teamsLeft = teamsStanding(state.players).size;
        setText(aliveLabel, solo ? '🎯 Survive!' : state.teams && !state.teams.off ? `👥 ${teamsLeft} team${teamsLeft === 1 ? '' : 's'} left` : `👥 ${alive} left`);
        const zone = state.zone;
        zoneLabel.classList.toggle('is-closing', !!zone?.shrinking);
        zoneLabel.classList.toggle('is-off', state.stormOff);
        const zoneText = state.phase !== 'play' ? '' : state.stormOff ? 'Storm off' : !zone ? ''
          : zone.shrinking ? '⚠️ Zone closing!'
            : zone.nr < zone.r ? `Zone shrinks in ${clock(zone.wait)}` : '';
        setText(zoneLabel, zoneText);
        if (zoneText === '') zoneLabel.hidden = true;
        const aliensLeft = state.aliens.filter((a) => a[6] !== 2).length;
        const coming = state.ufos.filter((u) => u[4] === 0).length;
        const leaving = state.ufos.filter((u) => u[4] >= 3).length;
        const alienText = state.phase !== 'play' ? ''
          : coming > 0 ? (coming === 1 ? '👽 UFO incoming!' : `👽 ${coming} UFOs incoming!`)
            : aliensLeft > 0 ? `👽 ${aliensLeft} alien${aliensLeft === 1 ? '' : 's'}`
              : leaving > 0 ? (leaving === 1 ? '👽 UFO leaving' : `👽 ${leaving} UFOs leaving`) : '';
        setText(alienLabel, alienText);
        alienLabel.hidden = alienText === '';
        const squatchText = state.phase === 'play' && state.squatch ? '🦶 Sasquatch!' : '';
        setText(squatchLabel, squatchText);
        squatchLabel.hidden = squatchText === '';
        const pigeon = state.pigeon;
        const pigeonText = state.phase === 'play' && pigeon && pigeon[4] <= 2
          ? `🐦 Giant pigeon! ${Math.ceil((100 * pigeon[5]) / PIGEON_HP)}%` : '';
        setText(pigeonLabel, pigeonText);
        pigeonLabel.hidden = pigeonText === '';
        const awake = state.gnomes.filter((g) => g[5] !== 2).length;
        const gnomeText = state.phase === 'play' && awake > 0 ? `🍄 ${awake} gnome${awake === 1 ? '' : 's'}` : '';
        setText(gnomeLabel, gnomeText);
        gnomeLabel.hidden = gnomeText === '';
        const pirateText = state.phase === 'play' && state.ship && state.ship[3] <= 1 ? '🏴‍☠️ Pirates!' : '';
        setText(pirateLabel, pirateText);
        pirateLabel.hidden = pirateText === '';
        const flood = state.tsunami;
        const floodStage = flood ? tsunamiStage((state.at - flood[0]) / 1000) : 3;
        const tsunamiText = state.phase === 'play' && floodStage <= 1 ? '🌊 Tsunami!' : '';
        setText(tsunamiLabel, tsunamiText);
        tsunamiLabel.hidden = tsunamiText === '';
        const krakenText = state.phase === 'play' && state.kraken ? `🐙 Kraken! ${clock(state.kraken)}` : '';
        setText(krakenLabel, krakenText);
        krakenLabel.hidden = krakenText === '';
        const chickenText = state.phase === 'play' && state.chickenRain ? `🐔 Chickens! ${clock(state.chickenRain)}` : '';
        setText(chickenLabel, chickenText);
        chickenLabel.hidden = chickenText === '';
        const zooText = state.phase === 'play' && state.zoo ? `🦍 Zoo escape! ${clock(state.zoo)}` : '';
        setText(zooLabel, zooText);
        zooLabel.hidden = zooText === '';
        // The mushroom ring's time left, then how long you've got left at your size.
        const shroomLeft = state.mushrooms === null ? 0 : MUSHROOM_LASTS - (state.at - state.mushrooms) / 1000;
        const mushroomText = state.phase === 'play' && shroomLeft > 0 ? `🍄 Mushrooms! ${clock(shroomLeft)}` : '';
        setText(mushroomLabel, mushroomText);
        mushroomLabel.hidden = mushroomText === '';
        const mySize = mine?.alive ? sizeOf(mine.size) : 0;
        const sizeText = state.phase === 'play' && mySize ? `${mySize === 1 ? '🐭 Tiny' : '🦣 Giant'} ${Math.ceil(mine?.sizeLeft ?? 0)}s` : '';
        setText(sizeLabel, sizeText);
        sizeLabel.hidden = sizeText === '';
        // A gift's sugar rush, and how long it's got left.
        const rushText = state.phase === 'play' && mine?.alive && mine.rush > 0 ? `🍬 Sugar rush ${Math.ceil(mine.rush)}s` : '';
        setText(rushLabel, rushText);
        rushLabel.hidden = rushText === '';
        const discoText = state.phase === 'play' && state.disco ? `🪩 Disco! ${clock(state.disco)}` : '';
        setText(discoLabel, discoText);
        discoLabel.hidden = discoText === '';
        discoLabel.classList.toggle('is-ending', !!state.disco && state.disco <= DISCO_WARN);
        const low = state.lowGravity;
        const lowLeft = low === null ? 0 : (low + LOW_GRAVITY_LASTS * 1000 - state.at) / 1000;
        const gravityText = state.phase === 'play' && low !== null && state.at >= low && lowLeft > 0
          ? `🌙 Low gravity ${Math.ceil(lowLeft)}s` : '';
        setText(gravityLabel, gravityText);
        gravityLabel.hidden = gravityText === '';
        testLabel.hidden = !state.test;

        const seconds = Math.ceil(state.clock);
        if (before && state.phase === 'ready' && seconds <= 3 && seconds >= 1 && Math.ceil(before.clock) !== seconds) sounds.play('tick');
        updateAwards(state);
        const [main, sub] = bannerText(state);
        setText(bannerMain, main);
        setText(bannerSub, sub);
        banner.hidden = main === '';
      },
      destroy() {
        cancelAnimationFrame(frame);
        clearTimeout(toastTimer);
        resizer.disconnect();
        controls.destroy();
        window.removeEventListener('keydown', onVoteKey);
        sounds.destroy();
        scene.environment?.dispose();
        onMap = null;
        disposeAll(scene);
        disposeAll(handScene);
        dropPictures();
        dropFacings();
        dropHillsides();
        pipeline?.dispose();
        renderer.dispose();
        renderer.forceContextLoss();
        wrap.remove();
      },
    };
  },
};
