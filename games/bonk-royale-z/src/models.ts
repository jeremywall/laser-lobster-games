import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import {
  apeArm, apeBody, apeHead, apeLeg, ostrichBody, ostrichHead, ostrichLeg, ostrichNeck, ostrichWing, rooArm, rooBody, rooHead, rooLeg, rooTail, squatchArm, squatchBody, squatchHead,
  squatchLeg, squatchMouth,
} from './beasts.ts';
import { hen, henEgg, henWing, pigeonBody, pigeonHead, pigeonLeg, pigeonNeck, pigeonPupil, pigeonWing, rideArm, rideBody, rideHead, rideScarf, rideTip } from './birds.ts';
import { DETAILS } from './detail.ts';
import type { Detail } from './detail.ts';
import { DISCO_BPM } from './disco.ts';
import { seatOf, wingsAt } from './ride.ts';
import { isDisguise } from './disguise.ts';
import type { DisguiseKind } from './disguise.ts';
import { alienAntenna, alienArms, alienBody, alienHead, alienLeg, gnome } from './folk.ts';
import { goodMesh, isGood, lootBody, lootLid, mushroomCap, mushroomGills, mushroomStem, padFrame, padMat } from './goods.ts';
import { cladMaterial } from './cladding.ts';
import { clayMaterial, cost, lightShadow, shadowOf } from './sculpt.ts';
import { along, ball, capsule, cone, cube, drum, paint, part, pivot, rod } from './shapes.ts';
import type { Vec } from './shapes.ts';
import { isAmmo } from './shared.ts';
import type { PickupKind, WeaponId } from './shared.ts';
import { cannonball, chestBox, chestLid, domeGlass, domeShape, mirrorChain, mirrorCore, mirrorLook, mirrorSteel, mirrorTiles, saucerHull, shipFlag, shipHull, shipRig, starShape } from './spectacles.ts';
import { clayShape, dress, versionsOf } from './versions.ts';
import { createGun } from './weapons.ts';

/**
 * Pickups, creatures and the pieces of the events: their simple versions, and how they all move. How
 * the high-poly ones are modeled is in goods.ts (pickups), beasts.ts, birds.ts, folk.ts (creatures)
 * and spectacles.ts (events). They all face +z. People, their weapons, ghosts, parachutes and
 * vehicles are in files of their own.
 */

export { paint } from './shapes.ts';
export { createBubble, soapFilm, swirlSoap } from './soap.ts';
export { createGun, createRocket } from './weapons.ts';
export type { GunModel } from './weapons.ts';
export { createPerson } from './people.ts';
export type { PersonModel } from './people.ts';
export { createGhost, SLIME_GREEN } from './spooks.ts';
export type { GhostModel } from './spooks.ts';

// --- The Forest's magic mushroom ring ---

/** The caps' colors, big ones and small ones, taking turns round the ring: cheerful fairy-tale colors. */
export const MUSHROOM_COLORS = [0xff4d6d, 0xb06bff, 0x3fa9ff, 0xff8a3d, 0x3fdc8a, 0xffd23f];

/** For the simple caps, and for the ones in high poly, which are made of something (see materials.ts). */
const mushroomPaints = [new Map<number, THREE.MeshStandardMaterial>(), new Map<number, THREE.MeshStandardMaterial>()] as const;
/** One glowing paint for each cap color, shared by every mushroom that color, so their glow is set once a frame. */
function mushroomPaint(color: number, version: Detail): THREE.MeshStandardMaterial {
  const paints = mushroomPaints[version === 'simple' ? 0 : 1];
  let material = paints.get(color);
  if (!material) {
    material = new THREE.MeshStandardMaterial({ color, roughness: 0.45, emissive: new THREE.Color(color), emissiveIntensity: 0.15 });
    if (version !== 'simple') {
      material.vertexColors = true;
      cladMaterial(material);
    }
    paints.set(color, material);
  }
  return material;
}

/** How brightly the mushrooms glow: a little by day, and brightly at night (`dark` 0 to 1), with a slow shimmer. */
export function glowMushrooms(dark: number, time: number): void {
  for (const paints of mushroomPaints) {
    let i = 0;
    for (const material of paints.values()) material.emissiveIntensity = 0.15 + dark * (0.9 + 0.25 * Math.sin(time * 2 + i++));
  }
}

let spotShape: THREE.BufferGeometry | null = null;
/** The white spots on a cap, all one shape, on a cap 1 across and 1 high. */
function mushroomSpots(): THREE.BufferGeometry {
  if (spotShape) return spotShape;
  const spots: THREE.BufferGeometry[] = [];
  // [round the cap, up from its rim, size]: one on top and a ring of them lower down.
  const dots: [number, number, number][] = [[0, 1.5, 0.16], [0.3, 0.6, 0.14], [1.5, 0.75, 0.12], [2.6, 0.55, 0.15], [3.7, 0.7, 0.12], [4.9, 0.6, 0.14]];
  for (const [a, e, r] of dots) {
    const out = Math.cos(e) * 1.01;
    spots.push(new THREE.SphereGeometry(r, 8, 6).scale(1, 0.45, 1).translate(Math.sin(a) * out, Math.sin(e) * 1.01, Math.cos(a) * out));
  }
  spotShape = mergeGeometries(spots);
  return spotShape;
}

/**
 * A magic mushroom: a big bouncy one (`big`), as wide as CAP_RADIUS and as high as CAP_TOP, or a
 * small one to eat. A pale, chunky stem under a round, spotty cap in a bright color that glows
 * in the dark. Squash `cap` (its y scale) for a bounce. Just three shapes, so a ring is cheap. In
 * high poly it has gills under its cap and a skirt round its stem.
 */
export function createMushroom(big: boolean, color: number, radius: number, top: number, version: Detail = 'simple'): { group: THREE.Group; cap: THREE.Group; detail(version: Detail): void } {
  const group = new THREE.Group();
  const stemHigh = top * 0.7;
  const stemWide = big ? radius * 0.32 : radius * 0.35;
  const stem = versionsOf(group, (v) => {
    const it = new THREE.Group();
    if (v === 'simple') part(it, rod, paint(0xfff3dc, 0.8), [0, stemHigh / 2, 0], [stemWide, stemHigh, stemWide]);
    else {
      const mesh = mushroomStem(v);
      mesh.scale.set(stemWide, stemHigh, stemWide);
      it.add(mesh);
    }
    return it;
  });
  const cap = pivot(group, 0, stemHigh - 0.02, 0);
  const dome = top - stemHigh + 0.1;
  const domeShape = new THREE.Group();
  domeShape.scale.set(radius, dome, radius);
  cap.add(domeShape);
  const top3D = versionsOf(domeShape, (v) => {
    const it = new THREE.Group();
    const shell = new THREE.Mesh(v === 'simple' ? new THREE.SphereGeometry(1, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2) : mushroomCap(v), mushroomPaint(color, v));
    shell.castShadow = true;
    it.add(shell, v === 'simple' ? new THREE.Mesh(mushroomSpots(), paint(0xffffff, 0.5, 0, 0.3)) : mushroomGills(v));
    return it;
  });
  const detail = (v: Detail) => {
    stem(v);
    top3D(v);
  };
  detail(version);
  return { group, cap, detail };
}

// --- Pickups ---

/** What a disguise looks like lying about: a toy version of the thing, in dark glasses with a big nose and a mustache. */
function buildCostume(kind: DisguiseKind, item: THREE.Group) {
  const leaf = paint(0x4f9a3f, 0.85, 0, 0.12);
  const bark = paint(0x8a6a4e, 0.9);
  /** Where the glasses sit: this high, and this far out in front. */
  let face: [number, number] = [0.02, 0.3];
  if (kind === 'bush') {
    for (const [r, x, y, z] of [[0.27, 0, 0, 0], [0.21, 0.23, -0.08, 0.03], [0.2, -0.22, -0.07, -0.02], [0.17, 0.05, 0.2, 0]] as const) part(item, ball, leaf, [x, y, z], [r, r, r]);
    face = [0.02, 0.28];
  } else if (kind === 'tree') {
    part(item, rod, bark, [0, -0.33, 0], [0.07, 0.26, 0.07]);
    for (const [r, y] of [[0.32, -0.08], [0.25, 0.16], [0.17, 0.38]] as const) part(item, cone, paint(0x2f7a3d, 0.85, 0, 0.12), [0, y, 0], [r, 0.36, r]);
    face = [-0.02, 0.27];
  } else if (kind === 'palm') {
    part(item, rod, bark, [0, -0.12, 0], [0.07, 0.62, 0.07]);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      part(item, ball, leaf, [Math.sin(a) * 0.2, 0.22, Math.cos(a) * 0.2], [0.08, 0.035, 0.24], [0.35, a, 0]);
    }
    face = [0, 0.09];
  } else if (kind === 'gnome') {
    part(item, ball, paint(0x2f6fc8, 0.55, 0, 0.12), [0, -0.2, 0], [0.22, 0.22, 0.2]);
    part(item, ball, paint(0xf6c7a8, 0.6), [0, 0.06, 0], [0.16, 0.15, 0.16]);
    part(item, cone, paint(0xd8322e, 0.55, 0, 0.12), [0, 0.32, 0], [0.18, 0.42, 0.18]);
    face = [0.08, 0.17];
  } else if (kind === 'crate') {
    part(item, cube, paint(0xc08a4f, 0.8, 0, 0.1), [0, 0, 0], [0.5, 0.5, 0.5]);
    for (const y of [-0.21, 0.21]) part(item, cube, paint(0x8a5a30, 0.8), [0, y, 0], [0.53, 0.08, 0.53]);
    face = [0.03, 0.27];
  } else {
    part(item, rod, paint(0x8b979c, 0.4, 0.5, 0.08), [0, -0.05, 0], [0.22, 0.46, 0.22]);
    part(item, rod, paint(0x9fb0b6, 0.4, 0.5, 0.08), [0, 0.2, 0], [0.25, 0.05, 0.25]);
    part(item, ball, paint(0x9fb0b6, 0.4, 0.5, 0.08), [0, 0.22, 0], [0.2, 0.09, 0.2]);
    face = [0.02, 0.23];
  }
  const dark = paint(0x17171c, 0.25, 0.1);
  const [up, out] = face;
  for (const side of [-1, 1]) {
    part(item, ball, dark, [side * 0.095, up + 0.06, out], [0.08, 0.065, 0.03]);
    part(item, ball, dark, [side * 0.06, up - 0.1, out + 0.02], [0.075, 0.03, 0.03], [0, 0, side * -0.3]);
  }
  part(item, cube, dark, [0, up + 0.08, out], [0.26, 0.02, 0.02]);
  part(item, ball, paint(0xff9f8a, 0.5, 0, 0.15), [0, up - 0.02, out + 0.05], [0.055, 0.065, 0.065]);
}

/**
 * Draws a pickup in this version (see detail.ts). Weapons turn slowly a little way off, so their
 * lighter version is plenty.
 */
export const detailPickup = (pickup: THREE.Group, version: Detail): void => (pickup.userData.detail as (version: Detail) => void)(version);

/** The simple version of what's in a pickup that isn't a weapon. */
function simpleGood(kind: PickupKind): THREE.Group {
  const item = new THREE.Group();
  if (kind === 'gift') {
    // A ghost's gift: a small wrapped present with a bow. It's a surprise, so nothing says what's inside.
    const wrap = paint(0xc77dff, 0.45, 0, 0.25);
    const ribbon = paint(0xffd23f, 0.35, 0.2, 0.3);
    part(item, cube, wrap, [0, 0, 0], [0.42, 0.36, 0.42]);
    part(item, cube, ribbon, [0, 0, 0], [0.44, 0.37, 0.08]);
    part(item, cube, ribbon, [0, 0, 0], [0.08, 0.37, 0.44]);
    for (const side of [-1, 1]) part(item, ball, ribbon, [side * 0.08, 0.24, 0], [0.09, 0.06, 0.05], [0, 0, side * 0.5]);
  } else if (kind === 'health') {
    part(item, cube, paint(0xf7f7f2, 0.5), [0, 0, 0], [0.62, 0.42, 0.42]);
    part(item, cube, paint(0x2fcf63, 0.4, 0, 0.5), [0, 0, 0.215], [0.36, 0.11, 0.01]);
    part(item, cube, paint(0x2fcf63, 0.4, 0, 0.5), [0, 0, 0.215], [0.11, 0.36, 0.01]);
    part(item, cube, paint(0x888888, 0.6), [0, 0.25, 0], [0.24, 0.06, 0.08]);
  } else if (kind === 'shield') {
    part(item, capsule, paint(0x4fc3ff, 0.15, 0.1, 0.9), [0, 0, 0], [0.18, 0.3, 0.18]);
    part(item, rod, paint(0xdfe8ef, 0.3, 0.7), [0, 0.38, 0], [0.09, 0.12, 0.09]);
  } else if (kind === 'armor') {
    const vest = paint(0x4b5563, 0.6, 0.3);
    part(item, cube, vest, [0, 0, 0], [0.55, 0.6, 0.22]);
    part(item, cube, paint(0xffd34f, 0.4, 0.4, 0.4), [0, 0.12, 0.115], [0.4, 0.08, 0.01]);
    for (const side of [-1, 1]) part(item, cube, vest, [side * 0.18, 0.36, 0], [0.12, 0.14, 0.2]);
  } else if (isAmmo(kind)) {
    // An open red tin with three fat, shiny shells poking out of the top, and a yellow stripe round it.
    // The big one from a loot box is a wide tray of six, with two stripes.
    const big = kind === 'bigammo';
    const wide = big ? 1.1 : 0.66;
    const deep = big ? 0.56 : 0.4;
    const tin = paint(0xe0453a, 0.45, 0.2, 0.15);
    const brass = paint(0xffc53d, 0.25, 0.7, 0.2);
    const stripe = paint(0xffd23f, 0.45, 0, 0.3);
    part(item, cube, tin, [0, -0.1, 0], [wide, 0.36, deep]);
    for (const y of big ? [-0.18, -0.02] : [-0.1]) part(item, cube, stripe, [0, y, 0], [wide + 0.01, big ? 0.06 : 0.09, deep + 0.01]);
    part(item, cube, paint(0x7a1f1a, 0.8), [0, 0.085, 0], [wide - 0.08, 0.01, deep - 0.08]);
    for (const x of big ? [-0.42, -0.25, -0.08, 0.08, 0.25, 0.42] : [-0.19, 0, 0.19]) {
      part(item, rod, brass, [x, 0.17, 0], [0.075, 0.22, 0.075]);
      part(item, cone, paint(0xb8703a, 0.35, 0.5, 0.1), [x, 0.36, 0], [0.075, 0.17, 0.075]);
    }
    for (const side of [-1, 1]) part(item, cube, paint(0x888888, 0.4, 0.6), [side * (wide / 2 + 0.03), -0.05, 0], [0.05, 0.07, 0.2]);
  } else if (isDisguise(kind)) {
    buildCostume(kind, item);
  }
  return item;
}

/** A pickup floating over the ground, in this version to begin with. Weapons show the weapon; the rest have their own shapes. */
export function createPickup(kind: PickupKind, version: Detail = 'simple'): THREE.Group {
  const group = new THREE.Group();
  const item = pivot(group, 0, 0, 0);
  item.name = 'item';
  const ringColor = kind === 'gift' ? 0xc77dff : kind === 'health' ? 0x5dff8a : kind === 'shield' ? 0x4fc3ff : kind === 'armor' ? 0xffd34f : isAmmo(kind) ? 0xff5a5a : kind === 'bubble' ? 0xff9ad2 : isDisguise(kind) ? 0x9be86a : 0xff8a3d;
  if (isGood(kind)) {
    const detail = versionsOf(item, (v) => (v === 'simple' ? simpleGood(kind) : goodMesh(kind, v)));
    detail(version);
    group.userData.detail = detail;
  } else {
    const most = (v: Detail): Detail => (v === 'full' ? 'lighter' : v);
    const gun = createGun(kind as WeaponId, most(version));
    group.userData.detail = (v: Detail) => gun.detail(most(v));
    gun.group.scale.setScalar(1.5);
    gun.group.rotation.y = Math.PI / 2;
    gun.group.position.x = 0.3;
    item.add(gun.group);
  }
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(0.55, 0.75, 28).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ color: ringColor, transparent: true, opacity: 0.75, depthWrite: false }),
  );
  ring.name = 'ring';
  ring.position.y = -0.95;
  group.add(ring);
  return group;
}

// --- Loot boxes ---

/** The colors of a loot box: teal, coral and cream, and its minty glow. Its burst of confetti uses them too. */
export const LOOT_COLORS = [0x1fa8a0, 0xff7f6b, 0xfff3dc, 0x5dffd0];
const [LOOT_TEAL, LOOT_CORAL, LOOT_CREAM, LOOT_GLOW] = LOOT_COLORS as [number, number, number, number];

/** How bright its beam of light is from far off. */
const LOOT_BEAM = 0.24;

export interface LootBoxModel {
  group: THREE.Group;
  /** Its box, without the beam of light: only worth drawing close by. */
  near: THREE.Group;
  /** Draws it in this version. */
  detail(version: Detail): void;
  /**
   * Lets its lid rattle now and then, and shakes it harder as someone opens it (`share`, 0 to 1).
   * Its beam fades as you get near (`away`), so it's never in your way. `time` is in seconds.
   */
  pose(time: number, share: number, away: number): void;
}

/**
 * A loot box: a chunky teal toy crate with cream corners, a pair of googly eyes and a coral lid that
 * won't sit still, with a minty light leaking out from under it and a soft beam over it. It stands
 * on the ground, facing +z.
 */
export function createLootBox(version: Detail = 'simple'): LootBoxModel {
  const group = new THREE.Group();
  const near = pivot(group, 0, 0, 0);
  const cream = paint(LOOT_CREAM, 0.6);
  const lid = pivot(near, 0, 0.9, 0);
  const box = versionsOf(near, (v) => {
    if (v !== 'simple') return lootBody(v);
    const it = new THREE.Group();
    part(it, cube, paint(LOOT_TEAL, 0.5, 0, 0.12), [0, 0.42, 0], [1.3, 0.72, 0.96]);
    part(it, cube, cream, [0, 0.07, 0], [1.4, 0.14, 1.06]);
    for (const x of [-0.62, 0.62]) for (const z of [-0.45, 0.45]) part(it, cube, cream, [x, 0.42, z], [0.16, 0.74, 0.16]);
    // The light leaking out under the lid.
    part(it, cube, paint(LOOT_GLOW, 0.4, 0, 1.6), [0, 0.82, 0], [1.22, 0.12, 0.88]);
    for (const side of [-1, 1]) {
      part(it, ball, paint(0xffffff, 0.25), [side * 0.24, 0.5, 0.49], [0.17, 0.17, 0.07]);
      part(it, ball, paint(0x16161a, 0.3), [side * 0.21, 0.46 + side * 0.03, 0.54], [0.08, 0.08, 0.04]);
    }
    return it;
  });
  const cover = versionsOf(lid, (v) => {
    if (v !== 'simple') return lootLid(v);
    const it = new THREE.Group();
    const coral = paint(LOOT_CORAL, 0.45, 0, 0.12);
    part(it, cube, coral, [0, 0.08, 0], [1.42, 0.18, 1.08]);
    part(it, cube, coral, [0, 0.2, 0], [1.1, 0.12, 0.78]);
    part(it, cube, cream, [0, 0.085, 0], [0.24, 0.2, 1.1]);
    part(it, ball, cream, [0, 0.32, 0], [0.13, 0.13, 0.13]);
    return it;
  });
  const detail = (v: Detail) => {
    box(v);
    cover(v);
  };
  detail(version);
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(1.05, 1.3, 36).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ color: LOOT_GLOW, transparent: true, opacity: 0.7, depthWrite: false }),
  );
  ring.name = 'ring';
  ring.position.y = 0.05;
  near.add(ring);
  const beam = new THREE.MeshBasicMaterial({
    color: LOOT_GLOW, transparent: true, opacity: LOOT_BEAM, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
  });
  const light = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.6, 18, 16, 1, true).translate(0, 9, 0), beam);
  light.name = 'beam';
  group.add(light);
  return {
    group,
    near,
    detail,
    pose(time, share, away) {
      beam.opacity = LOOT_BEAM * Math.max(0.2, Math.min(1, (away - 4) / 20));
      // By itself the lid gives a little rattle every couple of seconds. Being opened, it never stops.
      const idle = Math.max(0, Math.sin(time * 2.6) - 0.75) * 1.6;
      const rattle = Math.max(idle, share > 0 ? 0.5 + share : 0);
      lid.position.y = 0.9 + Math.abs(Math.sin(time * 31)) * 0.09 * rattle;
      lid.rotation.z = Math.sin(time * 37) * 0.07 * rattle;
      lid.rotation.x = Math.cos(time * 29) * 0.05 * rattle;
      near.rotation.z = Math.sin(time * 43) * 0.05 * share;
      near.scale.set(1 + 0.12 * share, 1 - 0.1 * share + Math.sin(time * 24) * 0.05 * share, 1 + 0.12 * share);
    },
  };
}

/** The bounce pads' color: a hot pink nothing else on the maps uses. */
export const PAD_COLOR = 0xff3fc8;

/**
 * A bounce pad: a squat trampoline with a glowing pink mat, a ring round it, and a faint
 * beam of light above it so it's easy to spot from a distance. `radius` is how far it reaches.
 * The 'spring' part squashes when someone bounces (see client.ts), and 'near' holds the parts
 * only worth drawing close up. `userData.detail` draws it in another version.
 */
export function createPad(radius: number, version: Detail = 'simple'): THREE.Group {
  const group = new THREE.Group();
  const near = pivot(group, 0, 0, 0);
  near.name = 'near';
  const frame = versionsOf(near, (v) => {
    if (v !== 'simple') return padFrame(radius, v);
    const it = new THREE.Group();
    part(it, rod, paint(0x2b3445, 0.5, 0.6), [0, 0.12, 0], [radius + 0.2, 0.24, radius + 0.2]);
    for (let i = 0; i < 8; i++) {
      const angle = (i / 8) * Math.PI * 2;
      part(it, rod, paint(0xffd23f, 0.35, 0.5), [Math.sin(angle) * (radius + 0.25), 0.2, Math.cos(angle) * (radius + 0.25)], [0.1, 0.4, 0.1]);
    }
    return it;
  });
  const spring = pivot(near, 0, 0.26, 0);
  spring.name = 'spring';
  const mat = versionsOf(spring, (v) => {
    if (v !== 'simple') return padMat(radius, v);
    const it = new THREE.Group();
    part(it, rod, paint(PAD_COLOR, 0.35, 0, 0.6), [0, 0.06, 0], [radius - 0.1, 0.12, radius - 0.1]);
    part(it, rod, paint(0xffffff, 0.3, 0, 0.8), [0, 0.125, 0], [0.45, 0.01, 0.45]);
    return it;
  });
  group.userData.detail = (v: Detail) => {
    frame(v);
    mat(v);
  };
  group.userData.detail(version);
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(radius + 0.45, radius + 0.85, 40).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ color: PAD_COLOR, transparent: true, opacity: 0.8, depthWrite: false }),
  );
  ring.name = 'ring';
  ring.position.y = 0.04;
  near.add(ring);
  const beam = new THREE.Mesh(
    new THREE.CylinderGeometry(radius * 0.55, radius * 0.9, 14, 16, 1, true).translate(0, 7, 0),
    new THREE.MeshBasicMaterial({
      color: PAD_COLOR, transparent: true, opacity: 0.18, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
    }),
  );
  beam.name = 'beam';
  group.add(beam);
  return group;
}

/** The little stars that go round someone's head while they sit knocked down (see teams.ts). Turn the group to spin them. */
export function createStars(version: Detail = 'simple'): THREE.Group {
  const group = new THREE.Group();
  const gold = new THREE.MeshBasicMaterial({ color: 0xffe14d });
  const plain = new THREE.OctahedronGeometry(1);
  const pointed = starShape();
  for (let i = 0; i < 5; i++) {
    const angle = (i / 5) * Math.PI * 2;
    const star = new THREE.Mesh(plain, gold);
    star.position.set(Math.sin(angle) * 0.46, 1.52 + (i % 2) * 0.09, Math.cos(angle) * 0.46);
    // The point of the star faces out.
    star.rotation.y = angle + Math.PI / 2;
    group.add(star);
  }
  const detail = (v: Detail) => {
    for (const star of group.children as THREE.Mesh[]) {
      star.geometry = v === 'simple' ? plain : pointed;
      star.material = v === 'simple' ? gold : clayMaterial(); // Lit, so their raised middles show.
      if (v === 'simple') star.scale.set(0.06, 0.1, 0.06);
      else star.scale.setScalar(0.085);
    }
  };
  detail(version);
  group.userData.detail = detail;
  group.visible = false;
  return group;
}

/** A name that floats over someone's head and stays the same size on screen. */
export function createLabel(text: string, color: string): THREE.Sprite {
  const canvas = document.createElement('canvas');
  const g = canvas.getContext('2d')!;
  const font = '800 44px "Nunito Variable", sans-serif';
  g.font = font;
  canvas.width = Math.ceil(g.measureText(text).width) + 36;
  canvas.height = 64;
  g.font = font;
  g.textBaseline = 'middle';
  g.lineJoin = 'round';
  g.lineWidth = 12;
  g.strokeStyle = '#04182a';
  g.strokeText(text, 18, 34);
  g.fillStyle = color;
  g.fillText(text, 18, 34);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  // Hidden behind walls like everything else, so names don't give away where people hide.
  const label = new THREE.Sprite(new THREE.SpriteMaterial({ map, sizeAttenuation: false, fog: false }));
  label.scale.set((0.04 * canvas.width) / canvas.height, 0.04, 1);
  return label;
}

// --- The surprise invasion ---

export interface AlienModel {
  group: THREE.Group;
  /** Draws it in this version (see detail.ts). */
  detail(version: Detail): void;
  /** `pace` is 0 standing to 1 running. `hp` is from 0 to 1. Call it every frame. */
  pose(p: { stride: number; pace: number; hp: number; floating: boolean; time: number }): void;
  /** Where the laser gun's tip is, in the world. */
  muzzle(target: THREE.Vector3): THREE.Vector3;
}

/** A little green alien with a big head, big black eyes, and a laser gun. About 1.5 tall. */
export function createAlien(version: Detail = 'simple'): AlienModel {
  const group = new THREE.Group();
  const skin = paint(0x6fdc4a, 0.5);
  const suit = paint(0xb4bcc6, 0.3, 0.8);
  const eye = paint(0x050505, 0.05, 0.3);
  const glow = paint(0x7dff6a, 0.3, 0, 1.6);

  const legs = [-1, 1].map((side) => {
    const leg = pivot(group, side * 0.09, 0.42, 0);
    part(leg, capsule, skin, [0, -0.2, 0], [0.06, 0.24, 0.06]);
    part(leg, ball, suit, [0, -0.4, 0.04], [0.075, 0.045, 0.11]);
    return leg;
  });
  part(group, capsule, suit, [0, 0.62, 0], [0.16, 0.2, 0.13]);
  part(group, rod, paint(0x2c3138, 0.4, 0.6), [0, 0.5, 0], [0.165, 0.04, 0.135]);
  part(group, rod, skin, [0, 0.83, 0], [0.04, 0.08, 0.04]);

  const head = pivot(group, 0, 1.12, 0);
  part(head, ball, skin, [0, 0.02, 0], [0.3, 0.27, 0.27]);
  part(head, ball, skin, [0, -0.13, 0.08], [0.16, 0.12, 0.16]);
  // Big black almond eyes, tilted up at the outside.
  for (const side of [-1, 1]) part(head, ball, eye, [side * 0.13, -0.02, 0.21], [0.1, 0.06, 0.05], [0, side * 0.35, side * 0.5]);
  part(head, cube, paint(0x2b6a1f, 0.6), [0, -0.17, 0.22], [0.05, 0.008, 0.01]);
  const antennae = [-1, 1].map((side) => {
    const stalk = pivot(head, side * 0.1, 0.22, 0);
    part(stalk, rod, skin, [0, 0.08, 0], [0.012, 0.16, 0.012]);
    part(stalk, ball, glow, [0, 0.17, 0], [0.035, 0.035, 0.035]);
    stalk.rotation.z = -side * 0.35;
    return stalk;
  });

  // Both arms hold the laser gun out in front.
  const arms = pivot(group, 0, 0.74, 0);
  for (const side of [-1, 1]) part(arms, capsule, skin, [side * 0.11, -0.04, 0.13], [0.035, 0.12, 0.035], [-1.3, 0, -side * 0.4]);
  const gun = pivot(arms, 0, -0.06, 0.3);
  part(gun, rod, suit, [0, 0, 0.05], [0.04, 0.26, 0.04], along);
  for (const z of [-0.02, 0.06, 0.14]) part(gun, rod, paint(0x2c3138, 0.4, 0.6), [0, 0, z], [0.055, 0.015, 0.055], along);
  part(gun, cube, paint(0x2c3138, 0.4, 0.6), [0, -0.06, -0.04], [0.03, 0.1, 0.04], [0.3, 0, 0]);
  part(gun, ball, glow, [0, 0, 0.2], [0.04, 0.04, 0.04]);
  const tip = new THREE.Vector3(0, 0, 0.22);
  const detail = dress('alien', group, [
    [group, 'body', alienBody], [head, 'head', alienHead], [arms, 'arms', alienArms([0, -0.06, 0.3])],
    ...legs.map((leg, i) => [leg, `leg ${i}`, alienLeg(i ? 1 : -1)] as const),
    ...antennae.map((stalk) => [stalk, 'antenna', alienAntenna] as const),
  ], version, 1.1);

  return {
    group,
    detail,
    pose({ stride, pace, hp, floating, time }) {
      const swing = Math.sin(stride * 2.4) * pace * 0.8;
      legs.forEach((leg, i) => { leg.rotation.x = floating ? 0.25 : (i ? swing : -swing); });
      head.rotation.z = Math.sin(time * 3) * 0.06 + (1 - hp) * 0.15 * Math.sin(time * 9);
      antennae.forEach((a, i) => { a.rotation.x = Math.sin(time * 5 + i) * 0.25 + swing * 0.3; });
      group.position.y = floating ? Math.sin(time * 4) * 0.05 : Math.abs(Math.sin(stride * 2.4)) * pace * 0.05;
    },
    muzzle(target) {
      return gun.localToWorld(target.copy(tip));
    },
  };
}

let alienCosts: Record<Detail, number> | null = null;
/** How many triangles an alien takes in this version with its shadow, for `crowdDetail`. */
export function alienCost(version: Detail): number {
  alienCosts ??= Object.fromEntries(DETAILS.map((v) => {
    const { group } = createAlien(v);
    let shadow = 0;
    group.traverseVisible((o) => { if (o instanceof THREE.Mesh) shadow += shadowOf(o.geometry); });
    return [v, cost(group).triangles + shadow];
  })) as Record<Detail, number>;
  return alienCosts[version];
}

// --- The Suburbs' garden gnomes ---

/**
 * A garden gnome, about 0.95 tall and facing +z: a tall red pointy hat, a round pink face with
 * a button nose, a big white beard, a blue coat with a belt, and brown boots. It's one shape with
 * the colors painted on its corners, so lots of them can be drawn at once (see client.ts). The
 * high-poly ones are shared, and need `clayMaterial`.
 */
export function createGnomeGeometry(version: Detail = 'simple'): THREE.BufferGeometry {
  if (version !== 'simple') return clayShape('gnome', version, gnome);
  const lowBall = new THREE.SphereGeometry(1, 10, 8);
  const lowCone = new THREE.ConeGeometry(1, 1, 10);
  const lowRod = new THREE.CylinderGeometry(1, 1, 1, 10);
  const coat = new THREE.CylinderGeometry(0.6, 1, 1, 10);
  const bits: THREE.BufferGeometry[] = [];
  const piece = (shape: THREE.BufferGeometry, color: number, at: Vec, size: Vec, turn: Vec = [0, 0, 0]) => {
    const g = shape.clone();
    g.applyMatrix4(new THREE.Matrix4().compose(
      new THREE.Vector3(...at), new THREE.Quaternion().setFromEuler(new THREE.Euler(...turn)), new THREE.Vector3(...size),
    ));
    const c = new THREE.Color(color);
    const count = g.getAttribute('position').count;
    g.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: count }, () => [c.r, c.g, c.b]).flat(), 3));
    bits.push(g);
  };
  for (const side of [-1, 1]) piece(lowBall, 0x5a3418, [side * 0.08, 0.05, 0.04], [0.085, 0.055, 0.13]);
  piece(coat, 0x2f6fc8, [0, 0.27, 0], [0.2, 0.38, 0.2]);
  piece(lowRod, 0x3a2414, [0, 0.27, 0], [0.165, 0.04, 0.165]);
  piece(lowRod, 0xf2d04a, [0, 0.27, 0.16], [0.035, 0.05, 0.02], [Math.PI / 2, 0, 0]);
  for (const side of [-1, 1]) {
    piece(lowBall, 0x2f6fc8, [side * 0.16, 0.36, 0.03], [0.05, 0.11, 0.05], [0.3, 0, side * 0.4]);
    piece(lowBall, 0xf6c7a8, [side * 0.2, 0.26, 0.07], [0.045, 0.045, 0.045]);
  }
  piece(lowBall, 0xf6c7a8, [0, 0.56, 0], [0.12, 0.12, 0.12]);
  piece(lowBall, 0xffffff, [0, 0.47, 0.085], [0.125, 0.13, 0.075]);
  piece(lowCone, 0xffffff, [0, 0.33, 0.1], [0.085, 0.16, 0.05], [Math.PI - 0.15, 0, 0]);
  piece(lowBall, 0xffffff, [0, 0.53, 0.11], [0.1, 0.035, 0.04]);
  piece(lowBall, 0xe98a7a, [0, 0.56, 0.12], [0.04, 0.04, 0.04]);
  for (const side of [-1, 1]) piece(lowBall, 0x101010, [side * 0.045, 0.6, 0.105], [0.018, 0.022, 0.015]);
  piece(lowRod, 0xd8322e, [0, 0.64, 0], [0.13, 0.04, 0.13]);
  piece(lowCone, 0xd8322e, [0, 0.79, -0.02], [0.13, 0.32, 0.13], [-0.18, 0, 0]);
  const merged = mergeGeometries(bits);
  for (const g of [...bits, lowBall, lowCone, lowRod, coat]) g.dispose();
  return merged;
}

// --- The chicken rain ---

/** Paints a shape one color on its corners, sized, turned and moved into place, ready to merge. */
export function painted(shape: THREE.BufferGeometry, color: number, at: Vec, size: Vec, turn: Vec = [0, 0, 0]): THREE.BufferGeometry {
  const g = shape.clone();
  g.applyMatrix4(new THREE.Matrix4().compose(
    new THREE.Vector3(...at), new THREE.Quaternion().setFromEuler(new THREE.Euler(...turn)), new THREE.Vector3(...size),
  ));
  const c = new THREE.Color(color);
  const count = g.getAttribute('position').count;
  g.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: count }, () => [c.r, c.g, c.b]).flat(), 3));
  return g;
}

/**
 * A cartoon chicken, about 0.6 tall and facing +z, without its wings: a plump white body with a
 * perky tail, a round head with a red comb and wattle, a yellow beak, little black eyes, and thin
 * yellow legs. One shape with its colors painted on, so lots can be drawn at once (see client.ts).
 */
export function createChickenGeometry(version: Detail = 'simple'): THREE.BufferGeometry {
  if (version !== 'simple') return clayShape('hen', version, hen);
  const lowBall = new THREE.SphereGeometry(1, 10, 8);
  const lowCone = new THREE.ConeGeometry(1, 1, 8);
  const lowRod = new THREE.CylinderGeometry(1, 1, 1, 6);
  const bits = [
    painted(lowBall, 0xfafaf2, [0, 0.3, -0.02], [0.17, 0.15, 0.21]),
    painted(lowCone, 0xf0efe4, [0, 0.4, -0.2], [0.1, 0.18, 0.06], [-0.6, 0, 0]),
    painted(lowBall, 0xfafaf2, [0, 0.47, 0.13], [0.09, 0.09, 0.09]),
    painted(lowCone, 0xf2a81d, [0, 0.47, 0.25], [0.035, 0.08, 0.035], [Math.PI / 2, 0, 0]),
    painted(lowBall, 0xe02a2a, [0, 0.4, 0.2], [0.025, 0.045, 0.025]),
    ...[-0.03, 0.01, 0.05].map((z) => painted(lowBall, 0xe02a2a, [0, 0.56, 0.12 + z], [0.022, 0.045, 0.03])),
    ...[-1, 1].map((side) => painted(lowBall, 0x111111, [side * 0.06, 0.49, 0.19], [0.016, 0.02, 0.016])),
    ...[-1, 1].map((side) => painted(lowRod, 0xf2a81d, [side * 0.06, 0.08, 0], [0.015, 0.16, 0.015])),
    ...[-1, 1].map((side) => painted(lowCone, 0xf2a81d, [side * 0.06, 0.01, 0.04], [0.04, 0.08, 0.02], [Math.PI / 2, 0, 0])),
  ];
  const merged = mergeGeometries(bits);
  for (const g of [...bits, lowBall, lowCone, lowRod]) g.dispose();
  return merged;
}

/** One of a chicken's wings, the right one, hinged at its shoulder (the origin): a flat white oval out to +x. */
export function createWingGeometry(version: Detail = 'simple'): THREE.BufferGeometry {
  if (version !== 'simple') return clayShape('hen wing', version, henWing);
  const shape = new THREE.SphereGeometry(1, 8, 6);
  const wing = painted(shape, 0xeeeee2, [0.07, -0.03, -0.03], [0.09, 0.03, 0.14], [0, 0, -0.3]);
  shape.dispose();
  return wing;
}

/** An egg, about 0.25 tall, sitting on the ground. Its color is set per egg (see client.ts). */
export function createEggGeometry(version: Detail = 'simple'): THREE.BufferGeometry {
  if (version !== 'simple') return clayShape('egg', version, henEgg);
  const egg = new THREE.SphereGeometry(1, 12, 10);
  // Narrower at the top, like a real one.
  const at = egg.getAttribute('position');
  for (let i = 0; i < at.count; i++) {
    const y = at.getY(i);
    const squeeze = y > 0 ? 1 - 0.25 * y : 1;
    at.setX(i, at.getX(i) * squeeze);
    at.setZ(i, at.getZ(i) * squeeze);
  }
  egg.scale(0.09, 0.125, 0.09);
  egg.translate(0, 0.125, 0);
  egg.computeVertexNormals();
  return egg;
}

export interface UfoModel {
  group: THREE.Group;
  /** Draws it in this version (see detail.ts). */
  detail(version: Detail): void;
  /** Spins the lights and shows the beam down to the ground, which is `height` below. */
  update(time: number, beam: number, height: number): void;
}

/** A giant flying saucer, with spinning lights round its rim and a glowing beam. They face down. */
export function createUfo(version: Detail = 'simple'): UfoModel {
  const group = new THREE.Group();
  const hullOf = new THREE.Group();
  group.add(hullOf);
  // Only partly metal, so it stays bright even underneath, where it can't reflect the sky.
  const hull = paint(0xc8d0da, 0.3, 0.45);
  const dark = paint(0x7a828e, 0.4, 0.4);
  // Lights and the beam aren't faded by fog, so the saucer is easy to spot from far off.
  const lit = (color: number, opacity = 1) => new THREE.MeshBasicMaterial({
    color, fog: false, transparent: opacity < 1, opacity, depthWrite: opacity >= 1,
  });
  const piece = (shape: THREE.BufferGeometry, material: THREE.Material, at: Vec, size: Vec) => {
    const mesh = part(simple, shape, material, at, size);
    mesh.castShadow = false;
    return mesh;
  };
  const simple = new THREE.Group();
  // Smoother than the shared shapes, because it's so big.
  const saucer = new THREE.SphereGeometry(1, 48, 16);
  const rim = new THREE.CylinderGeometry(1, 1, 1, 48);
  piece(saucer, hull, [0, 0, 0], [9, 1.5, 9]);
  piece(rim, dark, [0, 0, 0], [9.3, 0.35, 9.3]);
  piece(ball, dark, [0, -0.9, 0], [4.5, 0.9, 4.5]);
  piece(ball, paint(0x7fe8ff, 0.05, 0.2, 0.5), [0, 1.1, 0], [3.6, 2.6, 3.6]);
  piece(ball, lit(0x7dff6a), [0, -1.55, 0], [2.4, 0.4, 2.4]);

  const show = versionsOf(hullOf, (v) => {
    if (v === 'simple') return simple;
    const it = new THREE.Group();
    it.add(new THREE.Mesh(clayShape('ufo', v, saucerHull, 0.8), clayMaterial()));
    // Glass, so you can see who's flying it.
    const dome = new THREE.Mesh(domeShape(v === 'full'), domeGlass());
    dome.position.y = 1.5;
    dome.scale.set(3.5, 2.25, 3.5);
    it.add(dome);
    return it;
  });

  const ring = new THREE.Group();
  group.add(ring);
  // One material per color, shared by its bulbs, so several saucers stay cheap to draw.
  const COLORS = [0xffe14d, 0xff4d6d, 0x4fd3ff, 0xb46bff].map((color) => lit(color));
  const bulbs = Array.from({ length: 18 }, (_, i) => {
    const a = (i / 18) * Math.PI * 2;
    const bulb = new THREE.Mesh(ball, COLORS[i % COLORS.length]!);
    bulb.position.set(Math.sin(a) * 9.05, 0.05, Math.cos(a) * 9.05);
    bulb.scale.setScalar(0.42);
    ring.add(bulb);
    return bulb;
  });
  // In high poly they're all one draw, each in its own socket.
  const LIGHTS = [0xffe14d, 0xff4d6d, 0x4fd3ff, 0xb46bff];
  const lights = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 22, 14), new THREE.MeshBasicMaterial({ fog: false }), bulbs.length);
  bulbs.forEach((_, i) => lights.setColorAt(i, new THREE.Color(LIGHTS[i % LIGHTS.length]!)));
  lights.frustumCulled = false;
  ring.add(lights);
  const place = new THREE.Matrix4();
  const detail = (v: Detail) => {
    show(v);
    lights.visible = v !== 'simple';
    for (const bulb of bulbs) bulb.visible = v === 'simple';
  };
  detail(version);

  // The beam's top is at the saucer, and it's stretched down to the ground.
  const beam = new THREE.Mesh(
    new THREE.CylinderGeometry(2.4, 6, 1, 24, 1, true).translate(0, -0.5, 0),
    new THREE.MeshBasicMaterial({
      color: 0x7dff6a, transparent: true, opacity: 0.25, blending: THREE.AdditiveBlending, depthWrite: false,
      side: THREE.DoubleSide, fog: false,
    }),
  );
  beam.position.y = -1.5;
  group.add(beam);

  return {
    group,
    detail,
    update(time, level, height) {
      ring.rotation.y = time * 1.6;
      bulbs.forEach((bulb, i) => {
        const size = 0.32 + 0.14 * (0.5 + 0.5 * Math.sin(time * 8 - i * 0.9));
        bulb.scale.setScalar(size);
        if (lights.visible) lights.setMatrixAt(i, place.makeScale(size, size, size).setPosition(bulb.position));
      });
      lights.instanceMatrix.needsUpdate = lights.visible;
      beam.visible = level > 0.01;
      beam.scale.y = Math.max(1, height - 1.5);
      (beam.material as THREE.MeshBasicMaterial).opacity = level * (0.16 + 0.05 * Math.sin(time * 11));
    },
  };
}

// --- The Forest's sasquatch ---

export interface SasquatchModel {
  group: THREE.Group;
  /** Draws it in this version (see detail.ts). */
  detail(version: Detail): void;
  /**
   * `pace` is 0 standing to 1 running. `swipe` runs from 1 down to 0 through a swipe, and
   * `roar` is 1 while it roars. Call it every frame.
   */
  pose(p: { stride: number; pace: number; swipe: number; roar: number; time: number }): void;
  /** How much its eyes glow, 0 to 1: in the Forest's night they shine yellow. */
  eyes(level: number): void;
}

/**
 * A big, brown, hairy sasquatch, about 3.9 tall: broad shoulders, a barrel chest, long thick
 * arms, and big hands and feet. Cartoonish, with googly eyes like everyone else.
 */
export function createSasquatch(version: Detail = 'simple'): SasquatchModel {
  const group = new THREE.Group();
  const body = new THREE.Group();
  group.add(body);
  const fur = paint(0x6b4423, 1);
  const shaggy = paint(0x4a2d16, 1);
  const face = paint(0xa77b55, 0.9);
  const sole = paint(0x3a2414, 0.9);
  const white = paint(0xffffff, 0.3);
  const black = paint(0x080808, 0.2);

  const legs = [-1, 1].map((side) => {
    const leg = pivot(body, side * 0.42, 1.55, 0);
    part(leg, capsule, fur, [0, -0.7, 0], [0.3, 0.42, 0.3]);
    // Big flat feet.
    part(leg, ball, sole, [0, -1.47, 0.18], [0.3, 0.12, 0.5]);
    return leg;
  });
  part(body, ball, fur, [0, 1.7, 0], [0.62, 0.42, 0.46]);
  // A barrel chest and a lighter belly.
  part(body, ball, fur, [0, 2.45, 0.05], [0.88, 0.78, 0.66]);
  part(body, ball, face, [0, 2.25, 0.38], [0.5, 0.48, 0.32]);
  // Broad shoulders, with a hump of fur behind.
  part(body, ball, fur, [0, 2.95, -0.05], [1.12, 0.38, 0.56]);
  part(body, ball, shaggy, [0, 3.0, -0.3], [0.7, 0.4, 0.4]);
  // Tufts of shaggy hair sticking out here and there.
  for (const [x, y, z, rx, rz] of [
    [-0.75, 3.15, -0.15, -0.3, 0.9], [0.75, 3.15, -0.15, -0.3, -0.9], [-0.3, 2.9, -0.55, -2, 0.3], [0.3, 2.9, -0.55, -2, -0.3],
    [0, 2.4, -0.62, -1.9, 0], [-0.8, 2.2, -0.1, 0, 1.4], [0.8, 2.2, -0.1, 0, -1.4],
  ] as const) part(body, cone, shaggy, [x, y, z], [0.16, 0.34, 0.16], [rx, 0, rz]);

  const head = pivot(body, 0, 3.22, 0.12);
  part(head, ball, fur, [0, 0.27, 0], [0.42, 0.43, 0.4]);
  part(head, cone, shaggy, [0, 0.72, -0.05], [0.16, 0.22, 0.16], [-0.3, 0, 0]);
  part(head, ball, face, [0, 0.2, 0.25], [0.3, 0.27, 0.2]);
  part(head, ball, shaggy, [0, 0.38, 0.34], [0.32, 0.07, 0.11]);
  part(head, ball, sole, [0, 0.2, 0.45], [0.09, 0.07, 0.06]);
  const mouth = pivot(head, 0, 0.07, 0.4);
  part(mouth, ball, black, [0, 0, 0], [0.13, 0.035, 0.05]);
  // At night its eyes glow: a bright yellow shine over each one, brighter than white so it blooms.
  const shine = new THREE.MeshBasicMaterial({ color: new THREE.Color(0xffe56a).multiplyScalar(2.5), transparent: true, opacity: 0, depthWrite: false });
  const glints: THREE.Mesh[] = [];
  for (const side of [-1, 1]) {
    part(head, ball, white, [side * 0.13, 0.29, 0.41], [0.1, 0.1, 0.06]);
    part(head, ball, black, [side * 0.12, 0.27, 0.46], [0.045, 0.045, 0.03]);
  }

  // Long, thick arms that hang nearly to its knees, with big hands.
  const arms = [-1, 1].map((side) => {
    const arm = pivot(body, side * 1.02, 2.95, 0);
    part(arm, capsule, fur, [0, -0.55, 0], [0.26, 0.32, 0.26]);
    part(arm, capsule, fur, [0, -1.2, 0.05], [0.23, 0.26, 0.23]);
    part(arm, cone, shaggy, [side * 0.22, -0.6, -0.08], [0.11, 0.26, 0.11], [0, 0, -side * 1.8]);
    part(arm, ball, face, [0, -1.68, 0.08], [0.3, 0.32, 0.26]);
    for (const f of [-1, 0, 1]) part(arm, capsule, face, [f * 0.13, -1.95, 0.12], [0.06, 0.07, 0.06]);
    arm.rotation.z = side * 0.18;
    return arm;
  });
  const detail = dress('sasquatch', group, [
    [body, 'body', squatchBody], [head, 'head', squatchHead], [mouth, 'mouth', squatchMouth],
    ...legs.map((leg, i) => [leg, `leg ${i}`, squatchLeg(i ? 1 : -1)] as const), ...arms.map((arm, i) => [arm, `arm ${i}`, squatchArm(i ? 1 : -1)] as const),
  ], version, 1.1);
  // The shine is the same over every version, and only there at night.
  for (const side of [-1, 1]) glints.push(part(head, ball, shine, [side * 0.13, 0.29, 0.43], [0.105, 0.105, 0.06]));
  for (const g of glints) g.visible = false;

  return {
    group,
    detail,
    pose({ stride, pace, swipe, roar, time }) {
      const swing = Math.sin(stride * 0.9) * pace;
      legs.forEach((leg, i) => { leg.rotation.x = (i ? swing : -swing) * 0.7; });
      // A heavy, lumbering run: it rolls side to side and leans in.
      body.rotation.z = Math.sin(stride * 0.9) * pace * 0.09;
      body.rotation.x = pace * 0.18 - roar * 0.15;
      body.position.y = Math.abs(Math.sin(stride * 0.9)) * pace * 0.18;
      const [left, right] = arms;
      left!.rotation.x = swing * 0.8 - roar * 2.4;
      right!.rotation.x = -swing * 0.8 - roar * 2.4;
      // A swipe winds the right arm high, then brings it down hard in front.
      if (swipe > 0) right!.rotation.x = swipe > 0.6 ? -2.8 * ((1 - swipe) / 0.4) : -2.8 + 2.4 * (1 - swipe / 0.6);
      head.rotation.x = -roar * 0.5 + Math.sin(time * 1.3) * 0.05;
      mouth.scale.y = (0.035 + roar * 0.1 + (swipe > 0 ? 0.05 : 0)) / 0.035;
    },
    eyes(level) {
      shine.opacity = Math.min(1, level * 0.9);
      for (const g of glints) g.visible = level > 0.05;
    },
  };
}

// --- The escaped zoo animals (Suburbs and City) ---

export interface AnimalModel {
  group: THREE.Group;
  /** Draws it in this version (see detail.ts). */
  detail(version: Detail): void;
  /**
   * `stride` is how far it has gone, `pace` 0 standing to 1 running, `air` 0 on the ground to 1
   * high in a hop, `bump` from 1 down to 0 after it bumps someone, and `burst` 1 while it stands
   * where it burst in. Call it every frame.
   */
  pose(p: { stride: number; pace: number; air: number; bump: number; burst: number; time: number }): void;
}

/** Big round googly eyes, like everyone else's, on a head facing +z. */
function googly(head: THREE.Object3D, y: number, z: number, apart: number, size: number): void {
  const white = paint(0xffffff, 0.3);
  const black = paint(0x080808, 0.2);
  for (const side of [-1, 1]) {
    part(head, ball, white, [side * apart, y, z], [size, size, size * 0.6]);
    part(head, ball, black, [side * apart * 0.95, y - size * 0.15, z + size * 0.45], [size * 0.45, size * 0.45, size * 0.3]);
  }
}

/**
 * A cartoon ostrich, about 2.4 tall: a round black body with fluffy white wing tips and tail, a
 * long pink neck, a little head with an orange beak, and long pink legs.
 */
export function createOstrich(version: Detail = 'simple'): AnimalModel {
  const group = new THREE.Group();
  const body = pivot(group, 0, 0, 0);
  const black = paint(0x262326, 1);
  const fluff = paint(0xf5f1e8, 1);
  const pink = paint(0xe8a39a, 0.8);
  const beak = paint(0xf0a030, 0.6);
  const legs = [-1, 1].map((side) => {
    const leg = pivot(body, side * 0.2, 1.25, 0);
    part(leg, capsule, pink, [0, -0.35, 0], [0.09, 0.35, 0.09]);
    part(leg, capsule, pink, [0, -0.95, 0.05], [0.06, 0.3, 0.06]);
    part(leg, ball, pink, [0, -1.22, 0.16], [0.1, 0.04, 0.2]);
    return leg;
  });
  part(body, ball, black, [0, 1.4, 0], [0.5, 0.38, 0.62]);
  part(body, ball, fluff, [0, 1.55, -0.6], [0.35, 0.3, 0.25], [0.5, 0, 0]);
  const wings = [-1, 1].map((side) => {
    const wing = pivot(body, side * 0.45, 1.5, 0);
    part(wing, ball, black, [side * 0.05, 0, -0.05], [0.12, 0.25, 0.45]);
    part(wing, ball, fluff, [side * 0.08, -0.05, -0.4], [0.1, 0.18, 0.2]);
    return wing;
  });
  const neck = pivot(body, 0, 1.6, 0.45);
  part(neck, capsule, pink, [0, 0.35, 0], [0.08, 0.35, 0.08]);
  const head = pivot(neck, 0, 0.8, 0);
  part(head, ball, pink, [0, 0, 0], [0.15, 0.13, 0.17]);
  part(head, cone, beak, [0, -0.03, 0.22], [0.06, 0.18, 0.04], [Math.PI / 2, 0, 0]);
  googly(head, 0.05, 0.08, 0.09, 0.07);
  const detail = dress('ostrich', group, [
    [body, 'body', ostrichBody], [neck, 'neck', ostrichNeck], [head, 'head', ostrichHead],
    ...legs.map((leg) => [leg, 'leg', ostrichLeg] as const), ...wings.map((wing, i) => [wing, `wing ${i}`, ostrichWing(i ? 1 : -1)] as const),
  ], version, 1.1);
  return {
    group,
    detail,
    pose({ stride, pace, bump, burst, time }) {
      const swing = Math.sin(stride * 1.1) * pace;
      legs.forEach((leg, i) => { leg.rotation.x = (i ? swing : -swing) * 0.9; });
      body.position.y = Math.abs(Math.cos(stride * 1.1)) * pace * 0.1;
      body.rotation.x = pace * 0.15;
      // The neck bobs as it runs, and pecks forward when it bumps someone.
      neck.rotation.x = 0.15 + Math.sin(stride * 2.2) * pace * 0.15 + bump * 0.7;
      // Wings flap while it bursts in, and stick out a little as it runs.
      const flap = burst * (0.4 + 0.5 * Math.sin(time * 18)) + pace * 0.25;
      wings.forEach((wing, i) => { wing.rotation.z = (i ? -1 : 1) * flap; });
    },
  };
}

/**
 * A cartoon kangaroo, about 2 tall: sandy brown, a thick tail, big feet, little arms, tall ears
 * and a pale belly.
 */
export function createKangaroo(version: Detail = 'simple'): AnimalModel {
  const group = new THREE.Group();
  const body = pivot(group, 0, 0, 0);
  const fur = paint(0xb7804a, 1);
  const belly = paint(0xe8c9a0, 1);
  const dark = paint(0x5a3a20, 0.8);
  const legs = [-1, 1].map((side) => {
    const leg = pivot(body, side * 0.25, 0.75, -0.05);
    part(leg, ball, fur, [0, -0.15, 0.05], [0.2, 0.35, 0.28]);
    part(leg, capsule, fur, [0, -0.55, -0.05], [0.08, 0.2, 0.08]);
    part(leg, ball, fur, [0, -0.72, 0.18], [0.11, 0.06, 0.34]);
    return leg;
  });
  const tail = pivot(body, 0, 0.7, -0.3);
  part(tail, capsule, fur, [0, -0.15, -0.45], [0.12, 0.45, 0.12], [-1.2, 0, 0]);
  part(body, ball, fur, [0, 1.05, 0], [0.38, 0.5, 0.33], [0.2, 0, 0]);
  part(body, ball, belly, [0, 1.0, 0.18], [0.26, 0.38, 0.2], [0.2, 0, 0]);
  const arms = [-1, 1].map((side) => {
    const arm = pivot(body, side * 0.22, 1.3, 0.25);
    part(arm, capsule, fur, [0, -0.15, 0.05], [0.05, 0.15, 0.05], [0.6, 0, 0]);
    return arm;
  });
  const head = pivot(body, 0, 1.6, 0.12);
  part(head, ball, fur, [0, 0.05, 0], [0.18, 0.17, 0.2]);
  part(head, ball, fur, [0, 0, 0.2], [0.1, 0.09, 0.14]);
  part(head, ball, dark, [0, 0.03, 0.33], [0.04, 0.03, 0.03]);
  for (const side of [-1, 1]) part(head, ball, fur, [side * 0.1, 0.3, -0.05], [0.05, 0.16, 0.03], [0, 0, side * -0.2]);
  googly(head, 0.1, 0.13, 0.08, 0.065);
  const detail = dress('kangaroo', group, [
    [body, 'body', rooBody], [tail, 'tail', rooTail], [head, 'head', rooHead],
    ...legs.map((leg, i) => [leg, `leg ${i}`, rooLeg(i ? 1 : -1)] as const), ...arms.map((arm, i) => [arm, `arm ${i}`, rooArm(i ? 1 : -1)] as const),
  ], version, 1.1);
  return {
    group,
    detail,
    pose({ air, bump, burst, time }) {
      // Legs tuck under on the ground, and stretch out behind in a hop.
      legs.forEach((leg) => { leg.rotation.x = -0.2 + air * -0.7 + bump * -0.8; });
      body.rotation.x = air * 0.35 + burst * Math.sin(time * 8) * 0.05;
      tail.rotation.x = air * 0.5;
      arms.forEach((arm, i) => { arm.rotation.x = Math.sin(time * 3 + i) * 0.1 - burst * 0.6; });
      head.rotation.y = burst * Math.sin(time * 5) * 0.4;
    },
  };
}

/**
 * A cartoon gorilla, about 2.3 tall standing (it knuckle-walks lower): dark and furry, with a
 * silver back, a big gray chest and face, long strong arms and short legs.
 */
export function createGorilla(version: Detail = 'simple'): AnimalModel {
  const group = new THREE.Group();
  const body = pivot(group, 0, 0, 0);
  const fur = paint(0x2d2b2e, 1);
  const silver = paint(0x8d8a92, 1);
  const skin = paint(0x55505a, 0.8);
  const legs = [-1, 1].map((side) => {
    const leg = pivot(body, side * 0.32, 0.8, 0);
    part(leg, capsule, fur, [0, -0.4, 0], [0.2, 0.28, 0.2]);
    part(leg, ball, skin, [0, -0.78, 0.1], [0.18, 0.07, 0.26]);
    return leg;
  });
  const torso = pivot(body, 0, 0.85, 0);
  part(torso, ball, fur, [0, 0.55, 0], [0.62, 0.65, 0.5]);
  part(torso, ball, silver, [0, 0.65, -0.22], [0.5, 0.45, 0.32]);
  part(torso, ball, skin, [0, 0.55, 0.3], [0.4, 0.42, 0.22]);
  const head = pivot(torso, 0, 1.15, 0.15);
  part(head, ball, fur, [0, 0.1, 0], [0.3, 0.3, 0.28]);
  part(head, ball, fur, [0, 0.3, -0.05], [0.22, 0.14, 0.2]);
  part(head, ball, skin, [0, 0.02, 0.2], [0.22, 0.18, 0.12]);
  part(head, ball, paint(0x080808, 0.2), [0, -0.06, 0.3], [0.08, 0.02, 0.03]);
  googly(head, 0.16, 0.22, 0.09, 0.07);
  const arms = [-1, 1].map((side) => {
    const arm = pivot(torso, side * 0.62, 0.85, 0.05);
    part(arm, capsule, fur, [0, -0.4, 0], [0.18, 0.35, 0.18]);
    part(arm, capsule, fur, [0, -0.95, 0.05], [0.16, 0.25, 0.16]);
    part(arm, ball, skin, [0, -1.28, 0.08], [0.18, 0.14, 0.2]);
    arm.rotation.z = side * 0.15;
    return arm;
  });
  const detail = dress('gorilla', group, [
    [torso, 'body', apeBody], [head, 'head', apeHead],
    ...legs.map((leg, i) => [leg, `leg ${i}`, apeLeg(i ? 1 : -1)] as const), ...arms.map((arm, i) => [arm, `arm ${i}`, apeArm(i ? 1 : -1)] as const),
  ], version, 1.1);
  return {
    group,
    detail,
    pose({ stride, pace, bump, burst, time }) {
      const swing = Math.sin(stride * 0.9) * pace;
      legs.forEach((leg, i) => { leg.rotation.x = (i ? swing : -swing) * 0.6; });
      // It leans forward onto its knuckles to run, and stands up tall to beat its chest.
      torso.rotation.x = pace * 0.5 * (1 - burst) - bump * 0.2;
      body.rotation.z = Math.sin(stride * 0.9) * pace * 0.08;
      const [left, right] = arms;
      const beat = Math.sin(time * 14);
      left!.rotation.x = -swing * 0.7 - pace * 0.3 - burst * (1.6 + 0.4 * beat) - bump * 2.4;
      right!.rotation.x = swing * 0.7 - pace * 0.3 - burst * (1.6 - 0.4 * beat) - bump * 2.4;
      left!.rotation.z = -0.15 - burst * 0.9;
      right!.rotation.z = 0.15 + burst * 0.9;
      head.rotation.x = -burst * 0.3 + Math.sin(time * 1.1) * 0.05;
    },
  };
}

export interface PigeonModel {
  group: THREE.Group;
  /** Draws it in this version (see detail.ts). */
  detail(version: Detail): void;
  /**
   * `wings` is 0 folded to 1 raised high. `flying` is 0 perched to 1 in the air (feet tucked,
   * body level). `coo` is 0 to 1 as it puffs its chest and bobs its head. Call it every frame.
   */
  pose(p: { wings: number; flying: number; coo: number; time: number }): void;
}

/**
 * A pigeon, 1 unit tall and facing +z, to be scaled up to the size of a building: a plump
 * gray-blue body, a shiny green and purple neck, black bars on its wings, pink feet and
 * googly eyes. The simple version is about 25 simple shapes.
 */
export function createPigeon(version: Detail = 'simple'): PigeonModel {
  const group = new THREE.Group();
  const body = new THREE.Group();
  group.add(body);
  const gray = paint(0x8b95aa, 0.85);
  const dark = paint(0x6c7589, 0.85);
  const bar = paint(0x2d2e36, 0.8);
  const sheenGreen = paint(0x4f9a7c, 0.35, 0.3);
  const sheenPurple = paint(0x8a5aa8, 0.35, 0.3);
  const pink = paint(0xe07a8a, 0.7);
  const beak = paint(0x3a3a3a, 0.5);
  const cere = paint(0xf2efe8, 0.6);
  const white = paint(0xffffff, 0.15);
  const black = paint(0x111111, 0.2);

  // Pink legs and toes, tucked away in flight.
  const legs = [-1, 1].map((side) => {
    const leg = pivot(group, side * 0.09, 0.2, 0.02);
    part(leg, rod, pink, [0, -0.1, 0], [0.022, 0.2, 0.022]);
    for (const turn of [-0.5, 0, 0.5]) part(leg, capsule, pink, [Math.sin(turn) * 0.05, -0.19, Math.cos(turn) * 0.05], [0.016, 0.04, 0.016], [Math.PI / 2, turn, 0]);
    return leg;
  });

  // A plump body that slopes down to the tail, and a lighter belly.
  part(body, ball, gray, [0, 0.44, -0.02], [0.3, 0.27, 0.42], [-0.25, 0, 0]);
  part(body, ball, paint(0xa3adc0, 0.9), [0, 0.38, 0.1], [0.24, 0.2, 0.26]);
  // The tail: a fan of dark feathers with a black tip.
  part(body, ball, dark, [0, 0.36, -0.44], [0.15, 0.04, 0.22], [-0.35, 0, 0]);
  part(body, ball, bar, [0, 0.3, -0.6], [0.14, 0.035, 0.06], [-0.35, 0, 0]);
  // The shiny neck, green on top of purple, that puffs up when it coos.
  const neck = pivot(body, 0, 0.6, 0.15);
  part(neck, ball, sheenPurple, [0, -0.04, 0], [0.21, 0.17, 0.19]);
  part(neck, ball, sheenGreen, [0, 0.06, 0.01], [0.18, 0.14, 0.16]);

  const head = pivot(body, 0, 0.78, 0.2);
  part(head, ball, dark, [0, 0, 0], [0.12, 0.12, 0.13]);
  part(head, cone, beak, [0, -0.02, 0.17], [0.03, 0.09, 0.03], [Math.PI / 2, 0, 0]);
  part(head, ball, cere, [0, 0.0, 0.12], [0.035, 0.025, 0.035]);
  // Big googly eyes, one on each side, looking forward-ish.
  const pupils = [-1, 1].map((side) => {
    part(head, ball, white, [side * 0.085, 0.035, 0.07], [0.055, 0.055, 0.045]);
    const pupil = pivot(head, side * 0.11, 0.02, 0.095);
    part(pupil, ball, black, [0, 0, 0], [0.024, 0.024, 0.02]);
    return pupil;
  });

  // Wings hinge at the shoulders, lie along the back when folded, and swing up and out to flap.
  const wings = [-1, 1].map((side) => {
    const wing = pivot(body, side * 0.26, 0.56, 0.06);
    part(wing, ball, dark, [side * 0.02, -0.24, -0.14], [0.05, 0.3, 0.34], [-0.2, 0, 0]);
    part(wing, ball, bar, [side * 0.04, -0.27, -0.26], [0.02, 0.24, 0.04], [-0.2, 0, 0]);
    part(wing, ball, bar, [side * 0.04, -0.27, -0.36], [0.02, 0.22, 0.035], [-0.2, 0, 0]);
    return { wing, side };
  });

  const detail = dress('pigeon', group, [
    [body, 'body', pigeonBody], [neck, 'neck', pigeonNeck], [head, 'head', pigeonHead],
    ...pupils.map((pupil, i) => [pupil, `pupil ${i}`, pigeonPupil(i ? 1 : -1)] as const), ...legs.map((leg) => [leg, 'leg', pigeonLeg] as const),
    ...wings.map(({ wing, side }) => [wing, `wing ${side}`, pigeonWing(side)] as const),
  ], version, 1.6);

  return {
    group,
    detail,
    pose({ wings: up, flying, coo, time }) {
      for (const { wing, side } of wings) {
        wing.rotation.z = side * (0.12 + up * 2.3);
        wing.rotation.x = -up * 0.25;
      }
      for (const leg of legs) {
        leg.rotation.x = flying * 1.3;
        leg.position.y = 0.2 + flying * 0.12;
      }
      body.rotation.x = flying * 0.35;
      body.position.y = flying * 0.1;
      // Cooing: the chest swells and the head bobs back and forth.
      neck.scale.setScalar(1 + coo * 0.18);
      head.position.z = 0.2 + coo * Math.sin(time * 9) * 0.035;
      head.rotation.x = coo * Math.sin(time * 9 + 1) * 0.15;
      pupils.forEach((p, i) => { p.position.y = 0.02 + Math.sin(time * 3 + i * 2) * 0.008; });
    },
  };
}

// --- The giant pigeon everyone rides in on ---

export interface RidePigeonModel {
  group: THREE.Group;
  /** Draws it in this version (see detail.ts). */
  detail(version: Detail): void;
  /** `t` is seconds into the ride: it beats its wings by it (see wingsAt in ride.ts). Call it every frame. */
  pose(t: number): void;
}

/** Shapes joined into one, painted on their corners, hung from their own pivot. Call `done` once they're all in. */
function bits(parent: THREE.Object3D, ...at: number[]) {
  const node = pivot(parent, at[0] ?? 0, at[1] ?? 0, at[2] ?? 0);
  const shapes: THREE.BufferGeometry[] = [];
  return {
    pivot: node,
    add(shape: THREE.BufferGeometry, color: number, spot: Vec, size: Vec, turn: Vec = [0, 0, 0]) {
      shapes.push(painted(shape, color, spot, size, turn));
    },
    done() {
      const mesh = new THREE.Mesh(mergeGeometries(shapes), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75 }));
      for (const g of shapes) g.dispose();
      mesh.castShadow = true;
      node.add(mesh);
    },
  };
}

/**
 * A person as they sit right now, as one still shape: one draw instead of a body, a hat and their
 * bones. Except at High, the passengers on the giant pigeon are drawn like this. Bits that are hidden are left out.
 */
export function statueOf(model: THREE.Object3D): THREE.Mesh {
  model.updateWorldMatrix(true, false);
  // Not `updateWorldMatrix` for what's in it: a skin only keeps up with its bones this way.
  model.updateMatrixWorld(true);
  const inside = model.matrixWorld.clone().invert();
  const shapes: THREE.BufferGeometry[] = [];
  const spot = new THREE.Vector3();
  const ahead = new THREE.Vector3();
  const visit = (node: THREE.Object3D) => {
    if (!node.visible) return;
    if (node instanceof THREE.Mesh && node.material === clayMaterial()) {
      const from = node.geometry as THREE.BufferGeometry;
      const g = new THREE.BufferGeometry();
      for (const name of ['position', 'normal', 'color', 'finish']) g.setAttribute(name, from.getAttribute(name).clone());
      g.setIndex(from.index);
      if (node instanceof THREE.SkinnedMesh) {
        // Bent the way its bones are now. A normal goes along with the skin just under it.
        const [at, out] = [g.getAttribute('position'), g.getAttribute('normal')];
        node.skeleton.update();
        for (let i = 0; i < at.count; i++) {
          spot.fromBufferAttribute(at, i);
          ahead.fromBufferAttribute(out, i).multiplyScalar(0.001).add(spot);
          node.applyBoneTransform(i, spot);
          node.applyBoneTransform(i, ahead);
          at.setXYZ(i, spot.x, spot.y, spot.z);
          ahead.sub(spot).normalize();
          out.setXYZ(i, ahead.x, ahead.y, ahead.z);
        }
      }
      g.applyMatrix4(inside.clone().multiply(node.matrixWorld));
      shapes.push(g);
    }
    node.children.forEach(visit);
  };
  visit(model);
  const statue = new THREE.Mesh(mergeGeometries(shapes), clayMaterial());
  for (const g of shapes) g.dispose();
  statue.castShadow = true;
  return statue;
}

/** The passengers' cushions, front to back in pairs. */
const CUSHIONS = [0xff6b5a, 0x4fc3ff, 0xc6ff3d, 0xc77dff, 0xffd23f, 0xff8fc7, 0x5dffd0, 0xff9a3d];

/**
 * The pigeon everyone rides in on: cream and caramel, in a leather flying cap, goggles and a long
 * red scarf, with a red saddle rug, cushions and a brass rail on its back. About 23 across the
 * wings, facing +z, with the top of the saddle at y 0. It's a different bird from the City's gray one.
 * Each part that moves is one shape with its colors painted on, so the whole bird is 8 draws.
 */
export function createRidePigeon(version: Detail = 'simple'): RidePigeonModel {
  const group = new THREE.Group();
  const cream = 0xf6ead0;
  const pale = 0xfff8ea;
  const caramel = 0xc98a55;
  const toffee = 0x9c6238;
  const red = 0xe2453c;
  const gold = 0xe8b44a;
  const leather = 0x7a4a2a;
  const pink = 0xf08a96;

  const body = bits(group);
  body.add(ball, cream, [0, -2.65, 0], [3.5, 2.7, 7.4]);
  body.add(ball, pale, [0, -3.3, 2.4], [2.9, 2.5, 4.6]);
  // Feet tucked away underneath, trailing toes.
  for (const side of [-1, 1]) {
    body.add(ball, cream, [side * 1.5, -4.9, -2.2], [0.8, 0.7, 1.3]);
    for (const turn of [-0.3, 0, 0.3]) body.add(ball, pink, [side * 1.5 + turn * 1.4, -5.3, -4], [0.2, 0.18, 0.95], [0.1, -turn, 0]);
  }
  // The saddle rug, hanging over the sides, with gold trim.
  body.add(cube, red, [0, -0.42, 0], [4.1, 0.7, 8]);
  for (const side of [-1, 1]) {
    body.add(cube, gold, [side * 2.06, -0.2, 0], [0.12, 0.34, 8.1]);
    body.add(cube, gold, [0, -0.2, side * 4.02], [4.2, 0.34, 0.12]);
    // A brass rail along each side, on little posts.
    body.add(rod, gold, [side * 1.95, 0.55, 0], [0.07, 7.6, 0.07], along);
    for (const z of [-3.7, -1.85, 0, 1.85, 3.7]) body.add(rod, gold, [side * 1.95, 0.2, z], [0.06, 0.75, 0.06]);
  }
  CUSHIONS.forEach((color, i) => {
    const [x, z] = seatOf(i);
    body.add(ball, color, [x, 0, z - 0.1], [0.58, 0.2, 0.58]);
  });
  // A strap round its tummy holds it all on.
  body.add(drum, leather, [0, -2.9, 0.4], [3.56, 0.5, 2.68], along);
  // A tail like a fan.
  for (let i = -2; i <= 2; i++) {
    body.add(ball, i % 2 ? toffee : caramel, [i * 0.95, -2.2 - Math.abs(i) * 0.12, -8.6 + Math.abs(i) * 0.35], [0.85, 0.2, 2.6], [-0.12, -i * 0.2, 0]);
  }

  // The neck and head: a flying cap, goggles, a beak, and big googly eyes out to the sides.
  const head = bits(group, 0, -1.4, 5.6);
  head.add(ball, cream, [0, 0.3, 0.3], [2, 2.5, 2.1], [0.55, 0, 0]);
  head.add(ball, 0xe8a27c, [0, 0.9, 0.7], [1.75, 1.3, 1.8], [0.5, 0, 0]);
  head.add(ball, cream, [0, 2.9, 1.9], [1.45, 1.45, 1.5]);
  head.add(ball, leather, [0, 3.2, 1.6], [1.54, 1.4, 1.5], [-0.25, 0, 0]);
  for (const side of [-1, 1]) {
    head.add(ball, leather, [side * 1.35, 2.3, 1.5], [0.3, 0.8, 0.5]);
    // Goggles pushed up on the cap.
    head.add(drum, gold, [side * 0.6, 4.05, 2.55], [0.52, 0.3, 0.52], [1.05, 0, 0]);
    head.add(drum, 0x8fe0ff, [side * 0.6, 4.14, 2.7], [0.4, 0.1, 0.4], [1.05, 0, 0]);
    head.add(ball, 0xffffff, [side * 1.02, 2.95, 2.75], [0.62, 0.66, 0.55]);
    head.add(ball, 0x111111, [side * 1.3, 2.85, 3.08], [0.27, 0.3, 0.22]);
  }
  head.add(cube, toffee, [0, 3.85, 2.45], [2.7, 0.24, 0.3], [-0.5, 0, 0]);
  head.add(ball, pale, [0, 2.65, 3.35], [0.5, 0.32, 0.42]);
  head.add(cone, 0xf2a33c, [0, 2.4, 3.9], [0.42, 1.5, 0.36], [Math.PI / 2 + 0.18, 0, 0]);
  // The scarf's knot goes round the neck, and its two ends stream out behind.
  head.add(drum, red, [0, 1.75, 1.35], [1.5, 0.62, 1.5], [0.5, 0, 0]);
  const scarf = [-1, 1].map((side) => {
    const end = bits(group, side * 1.35, 0.5, 6.1);
    end.add(cube, red, [side * 0.1, 0.3, -1.5], [0.6, 0.1, 3]);
    end.add(cube, pale, [side * 0.1, 0.31, -2.2], [0.62, 0.1, 0.35]);
    end.add(cube, pale, [side * 0.1, 0.31, -2.85], [0.62, 0.1, 0.3]);
    end.done();
    return end.pivot;
  });

  // Each wing bends at the wrist, so the tip whips after the rest.
  const wings = [-1, 1].map((side) => {
    const arm = bits(group, side * 2.6, -1.3, 1.2);
    arm.add(ball, caramel, [side * 2.7, 0, -0.4], [3.3, 0.42, 2.7]);
    arm.add(ball, cream, [side * 1.6, 0.08, 0.7], [2.3, 0.45, 1.6]);
    for (const n of [0, 1, 2]) arm.add(ball, toffee, [side * (1.6 + n * 1.35), -0.04, -2.5], [0.75, 0.16, 1.7], [0, side * 0.12 * n, 0]);
    const tip = bits(arm.pivot, side * 5.4, 0, 0.2);
    tip.add(ball, caramel, [side * 1.4, 0, -0.5], [2.2, 0.28, 2]);
    for (const n of [0, 1, 2, 3]) tip.add(ball, n % 2 ? pale : toffee, [side * (0.6 + n * 0.95), -0.03, -1.7 + n * 0.22], [0.62, 0.13, 2.1], [0, side * (0.1 + 0.24 * n), 0]);
    tip.done();
    arm.done();
    return { arm: arm.pivot, tip: tip.pivot, side };
  });
  body.done();
  head.done();
  const detail = dress('ride pigeon', group, [
    [body.pivot, 'body', rideBody(CUSHIONS)], [head.pivot, 'head', rideHead], ...scarf.map((end, i) => [end, `scarf ${i}`, rideScarf(i ? 1 : -1)] as const),
    ...wings.flatMap(({ arm, tip, side }) => [[arm, `arm ${side}`, rideArm(side)], [tip, `tip ${side}`, rideTip(side)]] as const),
  ], version, 0.9);

  return {
    group,
    detail,
    pose(t) {
      const up = wingsAt(t);
      const late = wingsAt(t - 0.13);
      for (const { arm, tip, side } of wings) {
        arm.rotation.z = side * (0.1 + up * 0.55);
        tip.rotation.z = side * (late * 0.75 - up * 0.2);
      }
      head.pivot.rotation.x = Math.sin(t * 1.3 + 0.6) * 0.05;
      head.pivot.rotation.y = Math.sin(t * 0.7) * 0.16;
      scarf.forEach((end, i) => {
        end.rotation.x = 0.12 + Math.sin(t * 7 + i * 1.8) * 0.16;
        end.rotation.y = Math.sin(t * 5 + i * 2.4) * 0.14;
      });
    },
  };
}

// --- The pirates ---

export interface ShipModel {
  group: THREE.Group;
  /** Draws it in this version (see detail.ts). */
  detail(version: Detail): void;
  /** Where its cannons are along each side, in the ship's own space (x is out to starboard). */
  cannons: Vec[];
  /** Rocks it on the waves and waves its flag. Call it every frame. */
  pose(time: number): void;
}

/**
 * A cartoon pirate ship about 22 long, facing +z, its waterline at y 0: a round wooden hull, a
 * cabin at the back, two masts with billowing sails, six cannons, and a black flag with a skull
 * and crossbones up top. The simple version is about 35 simple shapes.
 */
export function createShip(version: Detail = 'simple'): ShipModel {
  const group = new THREE.Group();
  const hull = pivot(group, 0, 0, 0);
  const wood = paint(0x7a4a26, 0.8);
  const darkWood = paint(0x4f2e17, 0.85);
  const gold = paint(0xe8b44a, 0.35, 0.6);
  const sail = paint(0xf3ead2, 0.9);
  const black = paint(0x1b1b1f, 0.6);
  const bone = paint(0xf6f3ea, 0.5);
  const iron = paint(0x2b2b30, 0.45, 0.6);

  // The hull: a squashed egg, half under the water, with a gold stripe and a raised deck.
  part(hull, ball, wood, [0, 0.4, 0], [3.6, 2.6, 11]);
  part(hull, cube, gold, [0, 1.9, 0], [6.4, 0.25, 15.5]);
  part(hull, cube, darkWood, [0, 2.2, -0.5], [6, 0.35, 16]);
  part(hull, cone, wood, [0, 1.8, 11.3], [0.5, 4, 0.5], [Math.PI / 2 - 0.35, 0, 0]);
  // The captain's cabin at the back, with gold windows.
  part(hull, cube, wood, [0, 3.6, -6.2], [5.6, 2.6, 4]);
  part(hull, cube, darkWood, [0, 5, -6.2], [6, 0.3, 4.4]);
  for (const x of [-1.6, 0, 1.6]) part(hull, cube, paint(0xffd27a, 0.4, 0, 0.6), [x, 3.8, -8.22], [0.8, 0.8, 0.05]);
  // Railings along the sides.
  for (const side of [-1, 1]) part(hull, cube, darkWood, [side * 2.9, 2.7, 1.2], [0.25, 0.8, 12]);

  // Three cannons a side, poking out of the hull.
  const cannons: Vec[] = [];
  for (const side of [-1, 1]) {
    for (const z of [-2.5, 1, 4.5]) {
      part(hull, rod, iron, [side * 3.4, 1.5, z], [0.32, 1.2, 0.32], [0, 0, Math.PI / 2]);
      cannons.push([side * 4, 1.5, z]);
    }
  }

  // Two masts with billowing sails, turned to catch the wind so they show from the side too.
  const rigs = ([[3, 15], [-2.5, 12]] as const).map(([z, h]) => {
    part(hull, rod, darkWood, [0, 2 + h / 2, z], [0.28, h, 0.28]);
    const rig = pivot(hull, 0, 0, z);
    rig.rotation.y = 0.6;
    part(rig, rod, darkWood, [0, 2 + h * 0.75, 0], [0.15, 7, 0.15], [0, 0, Math.PI / 2]);
    part(rig, ball, sail, [0, 2 + h * 0.55, 0.35], [3.3, h * 0.27, 0.55]);
    part(rig, cube, sail, [0, 2 + h * 0.55, 0], [6.4, h * 0.48, 0.1]);
    return { rig, h };
  });
  part(hull, ball, darkWood, [0, 13.6, 3], [0.8, 0.5, 0.8]);

  // The Jolly Roger: a black flag at the top of the main mast with a skull and crossbones.
  part(hull, rod, darkWood, [0, 17.8, 3], [0.12, 1.6, 0.12]);
  const flag = pivot(hull, 0, 18.1, 3);
  part(flag, cube, black, [0, 0, -1.4], [0.06, 1.8, 2.8]);
  for (const side of [-1, 1]) {
    part(flag, ball, bone, [side * 0.05, 0.25, -1.4], [0.03, 0.42, 0.4]);
    part(flag, cube, bone, [side * 0.05, 0.02, -1.4], [0.03, 0.2, 0.42]);
    part(flag, ball, black, [side * 0.07, 0.3, -1.25], [0.02, 0.1, 0.09]);
    part(flag, ball, black, [side * 0.07, 0.3, -1.55], [0.02, 0.1, 0.09]);
    part(flag, cube, bone, [side * 0.05, -0.45, -1.4], [0.03, 0.14, 1.3], [Math.PI / 4, 0, 0]);
    part(flag, cube, bone, [side * 0.05, -0.45, -1.4], [0.03, 0.14, 1.3], [-Math.PI / 4, 0, 0]);
  }

  const detail = dress('ship', group, [
    [hull, 'hull', shipHull(cannons)], [flag, 'flag', shipFlag], ...rigs.map(({ rig, h }, i) => [rig, `rig ${i}`, shipRig(h, i === 0)] as const),
  ], version, 0.55);

  return {
    group,
    detail,
    cannons,
    pose(time) {
      hull.rotation.z = Math.sin(time * 0.9) * 0.05;
      hull.rotation.x = Math.sin(time * 0.7 + 1) * 0.025;
      hull.position.y = Math.sin(time * 1.1) * 0.25;
      flag.rotation.y = Math.sin(time * 3.1) * 0.25;
    },
  };
}

/**
 * The pirates' treasure chest: a wooden box with gold bands, its lid open a crack to show the
 * gold inside, and a tall gold beam above it so it's easy to spot from far away. `userData.detail`
 * draws it in another version.
 */
export function createChest(version: Detail = 'simple'): THREE.Group {
  const group = new THREE.Group();
  const wood = paint(0x8a5528, 0.75);
  const gold = paint(0xffc93c, 0.3, 0.7, 0.25);
  part(group, cube, wood, [0, 0.4, 0], [1.6, 0.8, 1]);
  const lid = pivot(group, 0, 0.8, -0.5);
  lid.rotation.x = -0.35;
  part(lid, rod, wood, [0, 0, 0.5], [0.5, 1.6, 0.5], [0, 0, Math.PI / 2]);
  for (const x of [-0.6, 0.6]) {
    part(group, cube, gold, [x, 0.4, 0], [0.14, 0.84, 1.04]);
    part(lid, rod, gold, [x, 0, 0.5], [0.52, 0.14, 0.52], [0, 0, Math.PI / 2]);
  }
  part(group, cube, gold, [0, 0.62, 0.52], [0.26, 0.3, 0.06]);
  // Gold coins peeking out.
  part(group, ball, paint(0xffd94f, 0.25, 0.8, 0.5), [0, 0.82, 0.1], [0.6, 0.15, 0.3]);
  group.userData.detail = dress('chest', group, [[group, 'box', chestBox], [lid, 'lid', chestLid]], version, 0.8);
  const beam = new THREE.Mesh(
    new THREE.CylinderGeometry(0.8, 1.3, 26, 16, 1, true).translate(0, 13, 0),
    new THREE.MeshBasicMaterial({
      color: 0xffc93c, transparent: true, opacity: 0.22, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
    }),
  );
  beam.name = 'beam';
  group.add(beam);
  return group;
}

/** A cannonball: a black iron ball. `userData.detail` draws it in another version. */
export function createCannonball(version: Detail = 'simple'): THREE.Mesh {
  const mesh: THREE.Mesh = lightShadow(new THREE.Mesh(ball, paint(0x1d1d22, 0.4, 0.6)));
  const plain = mesh.material;
  mesh.userData.detail = (v: Detail) => {
    mesh.geometry = v === 'simple' ? ball : clayShape('cannonball', v, cannonball);
    mesh.material = v === 'simple' ? plain : clayMaterial();
  };
  mesh.userData.detail(version);
  mesh.scale.setScalar(0.45);
  mesh.castShadow = true;
  return mesh;
}

/** Change these to tune target markers: how close together their corners are, close enough that no crest pokes through between them, and how far clear of the ground they lie. */
const MARKER_CELL = 0.28;
const MARKER_LIFT = 0.06;

export interface TargetMarker {
  group: THREE.Group;
  /** How far it reaches from its middle. */
  radius: number;
  fill: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  ring: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  /**
   * Puts it down with its middle at (x, y, z). With `ground`, how high to lie at any spot, it follows that
   * everywhere; without, it's flat. It moves every corner, so it's for when it's placed, not for every frame.
   */
  lay(x: number, y: number, z: number, ground?: (x: number, z: number) => number): void;
  /** Fills it in from the middle out to this share of the way to the ring. Cheap enough for every frame. */
  fillTo(share: number): void;
}

/**
 * Where a cannonball will land: a red ring the size of its blast with a cross in the middle,
 * lying along the ground, hills and all. The client fills it in as the cannonball comes down.
 */
export function createTargetMarker(radius: number): TargetMarker {
  const group = new THREE.Group();
  const look = (opacity: number) => new THREE.MeshBasicMaterial({ color: 0xff3b2f, transparent: true, opacity, depthWrite: false });
  const [around, rings] = [Math.ceil((radius * Math.PI * 2) / MARKER_CELL), Math.ceil(radius / MARKER_CELL)];
  const flat = (geometry: THREE.BufferGeometry, turn = 0) => geometry.rotateX(-Math.PI / 2).rotateY(turn);
  const ring = new THREE.Mesh(flat(new THREE.RingGeometry(radius - 0.35, radius, around, 2)), look(0.9));
  const fill = new THREE.Mesh(flat(new THREE.RingGeometry(0, radius, around, rings)), look(0.25));
  // The fill is always there out to the ring, and only as much of it as it's filled to is drawn. So it's on the ground at any size.
  const spots = fill.geometry.getAttribute('position');
  const middle = new Float32Array(spots.count);
  for (let i = 0; i < spots.count; i++) middle[i] = Math.hypot(spots.getX(i), spots.getZ(i)) / radius;
  fill.geometry.setAttribute('fromMiddle', new THREE.BufferAttribute(middle, 1));
  const filledTo = { value: 1 };
  fill.material.onBeforeCompile = (shader) => {
    shader.uniforms.filledTo = filledTo;
    shader.vertexShader = 'attribute float fromMiddle;\nvarying float vFromMiddle;\n'
      + shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvFromMiddle = fromMiddle;');
    shader.fragmentShader = 'uniform float filledTo;\nvarying float vFromMiddle;\n'
      + shader.fragmentShader.replace('#include <map_fragment>', 'if ( vFromMiddle > filledTo ) discard;\n#include <map_fragment>');
  };
  fill.material.customProgramCacheKey = () => 'marker-fill';
  const bars = [Math.PI / 4, -Math.PI / 4].map((turn) => {
    const bar = new THREE.PlaneGeometry(0.35, radius * 1.2, 2, Math.ceil((radius * 1.2) / MARKER_CELL));
    return new THREE.Mesh(flat(bar, turn), look(0.9));
  });
  const parts = [[ring, 0], [fill, 0], [bars[0]!, 0.01], [bars[1]!, 0.01]] as const;
  for (const [mesh] of parts) group.add(mesh);
  return {
    group, radius, fill, ring,
    lay(x, y, z, ground) {
      group.position.set(x, y, z);
      for (const [{ geometry }, up] of parts) {
        const position = geometry.getAttribute('position');
        for (let i = 0; i < position.count; i++) {
          position.setY(i, MARKER_LIFT + up + (ground ? ground(x + position.getX(i), z + position.getZ(i)) - y : 0));
        }
        position.needsUpdate = true;
        geometry.computeBoundingSphere();
      }
    },
    fillTo(share) {
      filledTo.value = share;
    },
  };
}

// --- The disco storm ---

export interface DiscoBallModel {
  group: THREE.Group;
  /** Draws it in this version (see detail.ts). */
  detail(version: Detail): void;
  /** Spins the ball and sweeps its rainbow beams round, `time` in seconds. */
  pose(time: number): void;
}

/**
 * A giant mirror ball, about 12 across, hanging from a short chain, with six rainbow beams of
 * light that sweep round under it. The beams are cheap see-through cones that ignore the fog.
 */
export function createDiscoBall(version: Detail = 'simple'): DiscoBallModel {
  const group = new THREE.Group();
  const spin = new THREE.Group();
  group.add(spin);
  const mirror = new THREE.MeshStandardMaterial({
    color: 0xd8dde6, roughness: 0.12, metalness: 1, flatShading: true, emissive: 0x332244, fog: false,
  });
  const globe = versionsOf(spin, (v) => {
    if (v === 'simple') return new THREE.Mesh(new THREE.IcosahedronGeometry(6, 2), mirror);
    const it = new THREE.Group();
    it.add(new THREE.Mesh(mirrorTiles(v === 'full'), mirrorLook()), new THREE.Mesh(clayShape('mirror core', v, mirrorCore), mirrorSteel()));
    return it;
  });
  const chain = versionsOf(group, (v) => {
    if (v !== 'simple') return new THREE.Mesh(clayShape('mirror chain', v, mirrorChain), mirrorSteel());
    const plain = new THREE.Mesh(rod, new THREE.MeshBasicMaterial({ color: 0x777777, fog: false }));
    plain.scale.set(0.25, 14, 0.25);
    plain.position.y = 6 + 7;
    return plain;
  });
  const detail = (v: Detail) => {
    globe(v);
    chain(v);
  };
  detail(version);
  const sweep = new THREE.Group();
  group.add(sweep);
  const beam = new THREE.ConeGeometry(9, 80, 12, 1, true).translate(0, -40, 0);
  const colors = [0xff3b6b, 0xffa63b, 0xfff13b, 0x3bff8a, 0x3bb8ff, 0xb83bff];
  const beams = colors.map((color, i) => {
    const mesh = new THREE.Mesh(beam, new THREE.MeshBasicMaterial({
      color, transparent: true, opacity: 0.1, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false,
    }));
    const arm = pivot(sweep, 0, 0, 0);
    arm.rotation.y = (i / colors.length) * Math.PI * 2;
    mesh.rotation.x = 0.55;
    arm.add(mesh);
    return mesh;
  });
  return {
    group,
    detail,
    pose(time) {
      spin.rotation.y = time * 0.6;
      sweep.rotation.y = -time * 0.45;
      const beat = Math.abs(Math.sin(time * (DISCO_BPM / 60) * Math.PI));
      beams.forEach((mesh, i) => {
        mesh.rotation.x = 0.45 + 0.25 * Math.sin(time * 0.7 + i);
        (mesh.material as THREE.MeshBasicMaterial).opacity = 0.06 + 0.08 * beat;
      });
      mirror.emissive.setHSL((time * 0.15) % 1, 0.8, 0.04 + 0.08 * beat);
      mirrorLook().emissive.copy(mirror.emissive);
    },
  };
}
