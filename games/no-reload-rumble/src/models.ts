import * as THREE from 'three';
import type { PickupKind, WeaponId } from './shared.ts';

/** People, weapons, and pickups, built from simple shapes. They all face +z. */

const SKIN = [0xf2c9a1, 0x8d5a3b, 0xd9a272, 0x5f3b28, 0xffdcc0, 0xb97a50];
const PANTS = [0x3b4a3a, 0x2f3b52, 0x4a3f33, 0x3d3d46];

const ball = new THREE.SphereGeometry(1, 18, 14);
const cube = new THREE.BoxGeometry(1, 1, 1);
const rod = new THREE.CylinderGeometry(1, 1, 1, 12);
const capsule = new THREE.CapsuleGeometry(1, 1, 6, 12);
const cone = new THREE.ConeGeometry(1, 1, 14);

type Vec = [number, number, number];

const materials = new Map<string, THREE.MeshStandardMaterial>();
/** Slightly glossy paint, shared between everything of the same colour. */
export function paint(color: THREE.ColorRepresentation, rough = 0.7, metal = 0, glow = 0): THREE.MeshStandardMaterial {
  const key = `${new THREE.Color(color).getHex()}/${rough}/${metal}/${glow}`;
  let material = materials.get(key);
  if (!material) {
    material = new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal });
    if (glow) {
      material.emissive = new THREE.Color(color);
      material.emissiveIntensity = glow;
    }
    materials.set(key, material);
  }
  return material;
}

function part(
  parent: THREE.Object3D, shape: THREE.BufferGeometry, material: THREE.Material,
  at: Vec, size: Vec, turn: Vec = [0, 0, 0],
): THREE.Mesh {
  const mesh = new THREE.Mesh(shape, material);
  mesh.position.set(...at);
  mesh.scale.set(...size);
  mesh.rotation.set(...turn);
  mesh.castShadow = true;
  parent.add(mesh);
  return mesh;
}

function pivot(parent: THREE.Object3D, ...at: Vec): THREE.Group {
  const group = new THREE.Group();
  group.position.set(...at);
  parent.add(group);
  return group;
}

// --- Weapons ---

export interface GunModel {
  group: THREE.Group;
  /** Where shots leave the barrel, in the gun's own space. */
  muzzle: THREE.Vector3;
}

/** A weapon held at its grip, pointing along +z. */
export function createGun(id: WeaponId): GunModel {
  const group = new THREE.Group();
  const dark = paint(0x3a4048, 0.5, 0.25);
  const steel = paint(0x9aa3ad, 0.35, 0.45);
  const grip = paint(0x1c1f24, 0.8);
  let muzzle: Vec = [0, 0.06, 0.6];
  if (id === 'smg') {
    part(group, cube, dark, [0, 0.06, 0.12], [0.09, 0.13, 0.42]);
    part(group, rod, steel, [0, 0.08, 0.42], [0.025, 0.22, 0.025], [Math.PI / 2, 0, 0]);
    part(group, cube, grip, [0, -0.06, 0.02], [0.06, 0.16, 0.07], [0.25, 0, 0]);
    part(group, cube, paint(0xff9b26, 0.5), [0, -0.1, 0.17], [0.05, 0.2, 0.06], [-0.15, 0, 0]);
    part(group, cube, dark, [0, 0.07, -0.16], [0.05, 0.08, 0.18]);
    muzzle = [0, 0.08, 0.54];
  } else if (id === 'shotgun') {
    const wood = paint(0x8a5531, 0.6);
    part(group, rod, steel, [0, 0.08, 0.38], [0.035, 0.7, 0.035], [Math.PI / 2, 0, 0]);
    part(group, rod, dark, [0, 0.02, 0.34], [0.03, 0.5, 0.03], [Math.PI / 2, 0, 0]);
    part(group, cube, wood, [0, 0.02, 0.3], [0.09, 0.08, 0.22]);
    part(group, cube, dark, [0, 0.05, 0.03], [0.09, 0.12, 0.2]);
    part(group, cube, wood, [0, -0.02, -0.2], [0.08, 0.14, 0.32], [0.15, 0, 0]);
    muzzle = [0, 0.08, 0.74];
  } else if (id === 'sniper') {
    const body = paint(0x3d5a3f, 0.55, 0.2);
    part(group, cube, body, [0, 0.04, 0.1], [0.08, 0.12, 0.55]);
    part(group, rod, steel, [0, 0.06, 0.62], [0.022, 0.6, 0.022], [Math.PI / 2, 0, 0]);
    part(group, rod, dark, [0, 0.16, 0.12], [0.04, 0.28, 0.04], [Math.PI / 2, 0, 0]);
    part(group, rod, paint(0x6fd3ff, 0.1, 0, 0.6), [0, 0.16, 0.265], [0.032, 0.01, 0.032], [Math.PI / 2, 0, 0]);
    part(group, cube, body, [0, 0, -0.3], [0.07, 0.15, 0.3]);
    muzzle = [0, 0.06, 0.92];
  } else if (id === 'rpg') {
    const tube = paint(0x5d6b3a, 0.6, 0.1);
    part(group, rod, tube, [0, 0.12, 0.1], [0.08, 1, 0.08], [Math.PI / 2, 0, 0]);
    part(group, cone, paint(0xd94a3a, 0.5), [0, 0.12, 0.72], [0.09, 0.24, 0.09], [Math.PI / 2, 0, 0]);
    part(group, cube, grip, [0, -0.04, 0.05], [0.05, 0.16, 0.06]);
    part(group, cube, dark, [0.09, 0.2, 0.15], [0.04, 0.08, 0.1]);
    muzzle = [0, 0.12, 0.85];
  } else {
    part(group, rod, paint(0xff7a1a, 0.45, 0.3), [0, 0.02, -0.05], [0.09, 0.36, 0.09], [Math.PI / 2, 0, 0]);
    part(group, rod, steel, [0, 0.09, 0.32], [0.03, 0.45, 0.03], [Math.PI / 2, 0, 0]);
    part(group, rod, dark, [0, 0.09, 0.56], [0.05, 0.08, 0.05], [Math.PI / 2, 0, 0]);
    part(group, cube, grip, [0, -0.07, 0.12], [0.05, 0.14, 0.06]);
    part(group, ball, paint(0x4fd3ff, 0.2, 0, 1.2), [0, 0.09, 0.61], [0.025, 0.025, 0.025]);
    muzzle = [0, 0.09, 0.62];
  }
  return { group, muzzle: new THREE.Vector3(...muzzle) };
}

// --- People ---

export interface PersonModel {
  group: THREE.Group;
  /** Turns the arms and weapon to look up or down. */
  aim: THREE.Group;
  pose(p: { stride: number; pace: number; pitch: number; weapon: WeaponId; airborne: boolean; hurt: number }): void;
  /** Where the weapon's barrel ends, in the world. */
  muzzle(target: THREE.Vector3): THREE.Vector3;
}

/** A player, in their own colour. `look` picks their skin and trousers. */
export function createPerson(color: string, look: number): PersonModel {
  const group = new THREE.Group();
  const team = paint(color, 0.6);
  const skin = paint(SKIN[look % SKIN.length]!, 0.75);
  const pants = paint(PANTS[look % PANTS.length]!, 0.85);
  const boots = paint(0x2b2520, 0.8);
  const strap = paint(0x2a2d33, 0.7);
  const shirt = paint(0xe9e3d3, 0.9);

  // Body: shirt, a vest in their colour, a belt, and a backpack.
  part(group, capsule, shirt, [0, 1.18, 0], [0.22, 0.22, 0.16]);
  part(group, cube, team, [0, 1.22, 0], [0.47, 0.42, 0.34]);
  part(group, cube, strap, [0, 0.96, 0], [0.45, 0.07, 0.31]);
  part(group, cube, paint(0x55613f, 0.9), [0, 1.22, -0.25], [0.34, 0.38, 0.16]);
  part(group, cube, strap, [0, 1.38, 0.17], [0.47, 0.05, 0.02]);

  const head = pivot(group, 0, 1.6, 0);
  part(head, ball, skin, [0, 0, 0], [0.15, 0.17, 0.155]);
  for (const side of [-1, 1]) part(head, ball, paint(0x1a1a1a, 0.3), [side * 0.055, 0.02, 0.14], [0.018, 0.022, 0.012]);
  // A helmet in their colour, with goggles pushed up.
  part(head, ball, team, [0, 0.06, -0.01], [0.175, 0.15, 0.18]);
  part(head, cube, team, [0, 0.03, 0.13], [0.3, 0.035, 0.1]);
  part(head, rod, paint(0x6fd3ff, 0.15, 0.2), [0, 0.12, 0.13], [0.11, 0.04, 0.04], [0, 0, Math.PI / 2]);

  const legs = [-1, 1].map((side) => {
    const leg = pivot(group, side * 0.12, 0.92, 0);
    part(leg, capsule, pants, [0, -0.25, 0], [0.085, 0.3, 0.085]);
    const knee = pivot(leg, 0, -0.47, 0);
    part(knee, capsule, pants, [0, -0.2, 0], [0.075, 0.24, 0.075]);
    part(knee, cube, boots, [0, -0.41, 0.05], [0.13, 0.1, 0.26]);
    return { leg, knee };
  });

  // The arms and weapon turn together to aim up and down.
  const aim = pivot(group, 0, 1.38, 0);
  for (const [side, at, turn] of [
    [1, [0.2, -0.1, 0.12], [-1.25, 0, 0.35]],
    [-1, [-0.12, -0.08, 0.2], [-1.4, 0, -0.6]],
  ] as const) {
    part(aim, capsule, team, [side * 0.22, -0.02, 0.02], [0.08, 0.08, 0.08]);
    part(aim, capsule, shirt, at as Vec, [0.06, 0.26, 0.06], turn as Vec);
  }
  const hands = pivot(aim, 0.03, -0.14, 0.36);
  part(hands, ball, skin, [0.04, -0.02, -0.06], [0.05, 0.05, 0.05]);
  part(hands, ball, skin, [-0.02, 0, 0.12], [0.05, 0.05, 0.05]);
  const guns = new Map<WeaponId, GunModel>();
  let held: GunModel | null = null;

  return {
    group,
    aim,
    pose({ stride, pace, pitch, weapon, airborne, hurt }) {
      const swing = Math.sin(stride * 1.7) * pace * 0.75;
      legs.forEach(({ leg, knee }, i) => {
        const side = i ? 1 : -1;
        leg.rotation.x = airborne ? -0.5 + side * 0.25 : side * swing;
        knee.rotation.x = airborne ? 0.7 : Math.max(0, -side * swing) * 1.1;
      });
      aim.rotation.x = -pitch * 0.85;
      head.rotation.x = -pitch * 0.4;
      group.rotation.z = hurt * 0.08 * Math.sin(hurt * 20);
      let gun = guns.get(weapon);
      if (!gun) {
        gun = createGun(weapon);
        gun.group.position.set(0.04, -0.1, 0.32);
        guns.set(weapon, gun);
        aim.add(gun.group);
      }
      if (held !== gun) {
        if (held) held.group.visible = false;
        gun.group.visible = true;
        held = gun;
      }
    },
    muzzle(target) {
      if (!held) return group.localToWorld(target.set(0, 1.4, 0.6));
      return held.group.localToWorld(target.copy(held.muzzle));
    },
  };
}

// --- Pickups ---

/** A pickup floating over the ground. Weapons show the weapon; the rest have their own shapes. */
export function createPickup(kind: PickupKind): THREE.Group {
  const group = new THREE.Group();
  const item = pivot(group, 0, 0, 0);
  item.name = 'item';
  const ringColor = kind === 'health' ? 0x5dff8a : kind === 'shield' ? 0x4fc3ff : kind === 'armor' ? 0xffd34f : 0xff8a3d;
  if (kind === 'health') {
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
  } else {
    const gun = createGun(kind);
    gun.group.scale.setScalar(1.5);
    gun.group.rotation.y = Math.PI / 2;
    gun.group.position.x = 0.3;
    item.add(gun.group);
  }
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(0.55, 0.75, 28).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ color: ringColor, transparent: true, opacity: 0.75, depthWrite: false }),
  );
  ring.position.y = -0.95;
  group.add(ring);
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
