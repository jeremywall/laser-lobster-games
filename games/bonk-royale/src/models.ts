import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { DISCO_BPM } from './disco.ts';
import type { Moves } from './dances.ts';
import { bodyPose, legPose, stepping } from './gait.ts';
import type { Gait } from './gait.ts';
import { malletTilt } from './mallet.ts';
import { LOAD_AT, posed, reachArm, reloadPose } from './reload.ts';
import type { ReloadPose } from './reload.ts';
import { seatOf, wingsAt } from './ride.ts';
import { isDisguise } from './disguise.ts';
import type { DisguiseKind } from './disguise.ts';
import { isAmmo } from './shared.ts';
import type { PickupKind, WeaponId } from './shared.ts';

/** People, weapons, and pickups, built from simple shapes. They all face +z. */

const SKIN = [0xf2c9a1, 0x8d5a3b, 0xd9a272, 0x5f3b28, 0xffdcc0, 0xb97a50];
const PANTS = [0x3b4a3a, 0x2f3b52, 0x4a3f33, 0x3d3d46];

const ball = new THREE.SphereGeometry(1, 18, 14);
const cube = new THREE.BoxGeometry(1, 1, 1);
const rod = new THREE.CylinderGeometry(1, 1, 1, 12);
/** A smoother cylinder, for big round things. */
const drum = new THREE.CylinderGeometry(1, 1, 1, 28);
const capsule = new THREE.CapsuleGeometry(1, 1, 6, 12);
const cone = new THREE.ConeGeometry(1, 1, 14);

type Vec = [number, number, number];

const materials = new Map<string, THREE.MeshStandardMaterial>();
/** Slightly glossy paint, shared between everything of the same color. */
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
  /** Where the other hand holds the front of the gun when aiming, in the gun's own space. */
  fore: THREE.Vector3;
  /** Only the mallet has this: turns it about the grip, from 0 at rest to 1 bonked down (see swingAt in mallet.ts). */
  swing?: (strike: number) => void;
  /**
   * Guns that reload have this. It moves their loose bits for a reload (see reloadPose in reload.ts), or
   * puts them back with null. `loaded` is whether anything's in it, which shows on the RPG.
   */
  load?: (pose: ReloadPose | null, loaded: boolean) => void;
}

const along: Vec = [Math.PI / 2, 0, 0];

const wand = new THREE.TorusGeometry(0.095, 0.016, 10, 24);

/**
 * Soap, as on a bubble: nearly clear in the middle and brighter toward the edge, with slow bands of
 * pink, gold, green and blue swimming over it, and two bright glints. Seen from inside, only the bands show.
 * One material, shared by every bubble, so `swirlSoap` moves them all.
 */
const soapTime = { value: 0 };
const soapLight = { value: 1 };
let soap: THREE.ShaderMaterial | null = null;
export function soapFilm(): THREE.ShaderMaterial {
  return soap ??= new THREE.ShaderMaterial({
    uniforms: { time: soapTime, light: soapLight },
    vertexShader: /* glsl */ `
      varying vec3 vNormal;
      varying vec3 vView;
      varying vec3 vSpot;
      void main() {
        #ifdef USE_INSTANCING
          mat4 at = modelViewMatrix * instanceMatrix;
        #else
          mat4 at = modelViewMatrix;
        #endif
        vec4 view = at * vec4(position, 1.0);
        vNormal = mat3(at) * normal;
        vView = -view.xyz;
        vSpot = position;
        gl_Position = projectionMatrix * view;
      }`,
    fragmentShader: /* glsl */ `
      uniform float time;
      uniform float light;
      varying vec3 vNormal;
      varying vec3 vView;
      varying vec3 vSpot;
      void main() {
        vec3 n = normalize(vNormal);
        vec3 v = normalize(vView);
        float edge = 1.0 - abs(dot(n, v));
        float swim = vSpot.y * 2.2 + sin(vSpot.x * 3.0 + time * 0.7) * 0.6 + sin(vSpot.z * 2.6 - time * 0.5) * 0.6 + edge * 1.6 + time * 0.15;
        vec3 bands = 0.55 + 0.45 * cos(6.2832 * (swim * 0.45 + vec3(0.0, 0.33, 0.67)));
        float rim = pow(edge, 2.4);
        float glint = smoothstep(0.93, 0.97, dot(n, normalize(vec3(-0.5, 0.6, 0.62)))) + 0.6 * smoothstep(0.975, 0.99, dot(n, normalize(vec3(0.45, -0.5, 0.74))));
        float alpha = gl_FrontFacing ? 0.12 + 0.7 * rim : 0.13 + 0.14 * rim;
        if (!gl_FrontFacing) glint = 0.0;
        vec3 color = mix(bands, vec3(1.0), min(1.0, 0.12 * rim + glint));
        gl_FragColor = vec4(color * light, min(1.0, alpha + glint * 0.8));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
}
/** Swims the colors on every bubble, and dims them in the dark (0 to 1). Call it every frame, with the time in seconds. */
export function swirlSoap(time: number, dark: number): void {
  soapTime.value = time % 1000;
  soapLight.value = 1 - 0.55 * dark;
}

const bubbleShape = new THREE.SphereGeometry(1, 36, 24);
/** A bubble, 1 unit from its middle to its edge. */
export function createBubble(): THREE.Mesh {
  const mesh = new THREE.Mesh(bubbleShape, soapFilm());
  // In front of other see-through things, such as the zone's wall behind it.
  mesh.renderOrder = 3;
  return mesh;
}

/** A weapon held at its grip, pointing along +z. Real-ish metal with bright toy-colored bits. */
export function createGun(id: WeaponId): GunModel {
  const group = new THREE.Group();
  const dark = paint(0x2c3138, 0.38, 0.6);
  const steel = paint(0xb4bcc6, 0.22, 0.9);
  const grip = paint(0x1a1c20, 0.85);
  const orange = paint(0xff8a1f, 0.45);
  let muzzle: Vec = [0, 0.06, 0.6];
  let fore: Vec = [0, -0.05, 0.3];
  let swing: GunModel['swing'];
  let load: GunModel['load'];
  if (id === 'mallet') {
    // A giant squeaky mallet: a wooden handle, and a fat pink rubber head with yellow squeaker ribs
    // round its middle and a cream pad on each end.
    const rubber = paint(0xff5fa2, 0.35);
    const rib = paint(0xffd23f, 0.4);
    const pad = paint(0xfff3dc, 0.55);
    const turn = pivot(group, 0, 0, 0);
    part(turn, rod, paint(0xc98a4b, 0.6), [0, 0.28, 0], [0.026, 0.8, 0.026]);
    part(turn, rod, grip, [0, 0, 0], [0.033, 0.22, 0.033]);
    part(turn, ball, rib, [0, -0.13, 0], [0.042, 0.042, 0.042]);
    part(turn, drum, rubber, [0, 0.74, 0], [0.18, 0.46, 0.18], along);
    for (const z of [-0.08, 0, 0.08]) part(turn, drum, rib, [0, 0.74, z], [0.2, 0.035, 0.2], along);
    for (const side of [-1, 1]) part(turn, drum, pad, [0, 0.74, side * 0.24], [0.2, 0.06, 0.2], along);
    swing = (strike) => {
      const { tip, lean } = malletTilt(strike);
      turn.rotation.set(tip, 0, lean);
    };
    muzzle = [-0.22, 0.68, 0.5];
    fore = [0, 0.14, 0.04];
  } else if (id === 'smg') {
    part(group, cube, dark, [0, 0.06, 0.1], [0.085, 0.12, 0.42]);
    // The bolt on top slides back, and the magazine comes out.
    const bolt = pivot(group, 0, 0, 0);
    part(bolt, cube, steel, [0, 0.13, 0.1], [0.05, 0.025, 0.38]);
    part(bolt, cube, orange, [0.04, 0.13, 0.16], [0.05, 0.022, 0.025]);
    const mag = pivot(group, 0, 0, 0);
    for (let i = 0; i < 6; i++) part(group, cube, dark, [0, 0.145, -0.06 + i * 0.065], [0.055, 0.012, 0.03]);
    part(group, rod, dark, [0, 0.075, 0.38], [0.04, 0.18, 0.04], along);
    part(group, rod, steel, [0, 0.075, 0.5], [0.022, 0.12, 0.022], along);
    part(group, rod, orange, [0, 0.075, 0.565], [0.026, 0.02, 0.026], along);
    part(group, cube, grip, [0, -0.06, 0.0], [0.06, 0.17, 0.075], [0.28, 0, 0]);
    part(mag, cube, dark, [0, -0.1, 0.17], [0.045, 0.2, 0.07], [-0.18, 0, 0]);
    part(mag, cube, orange, [0, -0.2, 0.188], [0.05, 0.02, 0.078], [-0.18, 0, 0]);
    load = (pose) => {
      bolt.position.z = -0.1 * (pose?.slide ?? 0);
      mag.visible = !pose || !!pose.load;
      mag.position.set(...(pose?.load ?? [0, 0, 0]));
    };
    part(group, cube, orange, [0, -0.06, 0.32], [0.05, 0.12, 0.05], [0.15, 0, 0]);
    part(group, cube, steel, [0, 0.17, 0.27], [0.012, 0.05, 0.02]);
    part(group, cube, steel, [0, 0.165, -0.05], [0.04, 0.04, 0.02]);
    for (const side of [-1, 1]) part(group, rod, steel, [side * 0.025, 0.07, -0.12], [0.01, 0.1, 0.01], along);
    part(group, cube, grip, [0, 0.07, -0.17], [0.05, 0.06, 0.02]);
    muzzle = [0, 0.075, 0.58];
    fore = [0, -0.1, 0.32];
  } else if (id === 'shotgun') {
    const wood = paint(0x9a5d33, 0.55);
    part(group, rod, steel, [0, 0.09, 0.4], [0.034, 0.72, 0.034], along);
    part(group, rod, dark, [0, 0.03, 0.34], [0.03, 0.56, 0.03], along);
    // The pump slides back, and fat red shells go in underneath.
    const pump = pivot(group, 0, 0, 0);
    part(pump, cube, wood, [0, 0.03, 0.32], [0.085, 0.085, 0.22]);
    for (let i = 0; i < 5; i++) part(pump, cube, paint(0x6e3f20, 0.6), [0, 0.03, 0.23 + i * 0.045], [0.09, 0.09, 0.012]);
    part(group, cube, dark, [0, 0.05, 0.03], [0.09, 0.13, 0.22]);
    part(group, ball, orange, [0, 0.13, 0.75], [0.012, 0.012, 0.012]);
    part(group, cube, grip, [0, -0.05, -0.04], [0.05, 0.1, 0.05], [0.4, 0, 0]);
    part(group, cube, wood, [0, -0.02, -0.24], [0.075, 0.14, 0.34], [0.14, 0, 0]);
    const shell = pivot(group, ...LOAD_AT.shotgun);
    part(shell, rod, paint(0xe0453a, 0.45), [0, 0, 0.02], [0.03, 0.09, 0.03], along);
    part(shell, rod, paint(0xffc53d, 0.25, 0.7), [0, 0, -0.035], [0.032, 0.03, 0.032], along);
    load = (pose) => {
      pump.position.z = -0.12 * (pose?.slide ?? 0);
      const at = pose?.load;
      shell.visible = !!at;
      if (at) shell.position.set(LOAD_AT.shotgun[0] + at[0], LOAD_AT.shotgun[1] + at[1], LOAD_AT.shotgun[2] + at[2]);
    };
    part(group, cube, grip, [0, -0.05, -0.42], [0.078, 0.17, 0.03], [0.14, 0, 0]);
    muzzle = [0, 0.09, 0.76];
    fore = [0, -0.03, 0.32];
  } else if (id === 'sniper') {
    const body = paint(0x4a6b47, 0.6, 0.15);
    part(group, cube, body, [0, 0.03, 0.12], [0.08, 0.11, 0.56]);
    part(group, rod, steel, [0, 0.06, 0.66], [0.02, 0.64, 0.02], along);
    part(group, cube, dark, [0, 0.06, 0.98], [0.045, 0.04, 0.07]);
    part(group, rod, dark, [0, 0.17, 0.1], [0.038, 0.3, 0.038], along);
    part(group, rod, dark, [0, 0.17, 0.27], [0.05, 0.06, 0.05], along);
    part(group, rod, dark, [0, 0.17, -0.06], [0.045, 0.05, 0.045], along);
    part(group, rod, paint(0x6fd3ff, 0.05, 0.3, 0.6), [0, 0.17, 0.3], [0.04, 0.005, 0.04], along);
    for (const z of [0.02, 0.18]) part(group, cube, steel, [0, 0.12, z], [0.03, 0.06, 0.03]);
    // The bolt's handle turns up and pulls back, and big brass rounds go in beside it.
    const bolt = pivot(group, 0, 0.08, -0.02);
    part(bolt, rod, steel, [0.06, 0, 0], [0.012, 0.08, 0.012], [0, 0, Math.PI / 2]);
    part(bolt, ball, steel, [0.1, 0, 0], [0.02, 0.02, 0.02]);
    const bullet = pivot(group, ...LOAD_AT.sniper);
    part(bullet, rod, paint(0xffc53d, 0.25, 0.7), [0, 0, 0], [0.018, 0.1, 0.018], along);
    part(bullet, cone, paint(0xb8703a, 0.35, 0.5), [0, 0, 0.075], [0.018, 0.05, 0.018], along);
    load = (pose) => {
      bolt.position.z = -0.02 - 0.12 * (pose?.slide ?? 0);
      bolt.rotation.z = 0.9 * (pose?.lift ?? 0);
      const at = pose?.load;
      bullet.visible = !!at;
      if (at) bullet.position.set(LOAD_AT.sniper[0] + at[0], LOAD_AT.sniper[1] + at[1], LOAD_AT.sniper[2] + at[2]);
    };
    for (const side of [-1, 1]) part(group, rod, dark, [side * 0.03, -0.01, 0.55], [0.01, 0.22, 0.01], [Math.PI / 2 - 0.15, 0, 0]);
    part(group, cube, grip, [0, -0.06, -0.02], [0.05, 0.14, 0.06], [0.3, 0, 0]);
    part(group, cube, body, [0, 0, -0.32], [0.07, 0.16, 0.32]);
    part(group, cube, orange, [0, -0.01, -0.49], [0.074, 0.17, 0.03]);
    muzzle = [0, 0.06, 1.02];
    fore = [0, -0.06, 0.34];
  } else if (id === 'rpg') {
    const tube = paint(0x5d6b3a, 0.65, 0.1);
    part(group, rod, tube, [0, 0.12, 0.1], [0.075, 1.05, 0.075], along);
    for (const z of [-0.3, 0.1, 0.5]) part(group, rod, dark, [0, 0.12, z], [0.082, 0.04, 0.082], along);
    part(group, cone, tube, [0, 0.12, -0.49], [0.11, 0.14, 0.11], [-Math.PI / 2, 0, 0]);
    // The rocket's nose sticks out of the front, until it's fired.
    const rocket = pivot(group, 0, 0, 0);
    part(rocket, rod, paint(0xd94a3a, 0.45), [0, 0.12, 0.7], [0.05, 0.12, 0.05], along);
    part(rocket, rod, dark, [0, 0.12, 0.54], [0.04, 0.2, 0.04], along);
    part(rocket, cone, paint(0xd94a3a, 0.45), [0, 0.12, 0.86], [0.1, 0.22, 0.1], along);
    load = (pose, loaded) => {
      rocket.visible = pose ? !!pose.load : loaded;
      rocket.position.set(...(pose?.load ?? [0, 0, 0]));
    };
    part(group, cube, grip, [0, -0.04, 0.02], [0.05, 0.17, 0.06], [0.2, 0, 0]);
    part(group, cube, grip, [0, -0.03, 0.32], [0.05, 0.14, 0.06]);
    part(group, cube, dark, [0.09, 0.2, 0.18], [0.04, 0.09, 0.12]);
    part(group, rod, paint(0xff4d4d, 0.1, 0, 1), [0.09, 0.22, 0.25], [0.012, 0.005, 0.012], along);
    muzzle = [0, 0.12, 0.98];
    fore = [0, -0.08, 0.32];
  } else if (id === 'bubble') {
    // A chunky toy: a round teal body, a pink wand ring at the front with a shiny film of soap across
    // it, and a bottle of soap plugged in upside down on top.
    const teal = paint(0x2cc4c9, 0.35);
    const pink = paint(0xff7ac0, 0.35);
    const lemon = paint(0xffe14d, 0.4);
    part(group, capsule, teal, [0, 0.03, 0.1], [0.085, 0.13, 0.085], along);
    for (const z of [0.02, 0.18]) part(group, drum, lemon, [0, 0.03, z], [0.09, 0.022, 0.09], along);
    part(group, rod, teal, [0, 0.05, 0.4], [0.034, 0.2, 0.034], along);
    part(group, cone, pink, [0, 0.05, 0.49], [0.075, 0.09, 0.075], [-Math.PI / 2, 0, 0]);
    const ring = new THREE.Mesh(wand, pink);
    ring.position.set(0, 0.05, 0.56);
    ring.castShadow = true;
    group.add(ring);
    part(group, drum, soapFilm(), [0, 0.05, 0.56], [0.09, 0.004, 0.09], along).castShadow = false;
    part(group, cube, grip, [0, -0.09, 0.0], [0.055, 0.17, 0.07], [0.28, 0, 0]);
    part(group, cube, pink, [0, -0.05, 0.3], [0.05, 0.1, 0.055], [0.12, 0, 0]);
    part(group, rod, lemon, [0, 0.115, 0.02], [0.045, 0.03, 0.045]);
    // The bottle: soap inside, and a pink cap for a base, now it's upside down.
    const bottle = pivot(group, ...LOAD_AT.bubble);
    bottle.scale.setScalar(0.8);
    part(bottle, rod, lemon, [0, 0, 0], [0.026, 0.05, 0.026]);
    part(bottle, capsule, paint(0x8fd8ff, 0.12, 0, 0.25), [0, 0.11, 0], [0.055, 0.055, 0.055]);
    part(bottle, cube, paint(0xffffff, 0.5), [0, 0.11, 0], [0.114, 0.05, 0.05]);
    part(bottle, rod, pink, [0, 0.195, 0], [0.048, 0.03, 0.048]);
    load = (pose) => {
      const at = pose ? pose.load : [0, 0, 0] as const;
      bottle.visible = !!at;
      if (at) bottle.position.set(LOAD_AT.bubble[0] + at[0], LOAD_AT.bubble[1] + at[1], LOAD_AT.bubble[2] + at[2]);
    };
    muzzle = [0, 0.05, 0.58];
    fore = [0, -0.07, 0.3];
  } else {
    const tank = paint(0xff7a1a, 0.4, 0.3);
    part(group, rod, tank, [0, 0.0, -0.06], [0.09, 0.38, 0.09], along);
    for (let i = 0; i < 4; i++) part(group, rod, i % 2 ? paint(0x111111, 0.6) : paint(0xffd23f, 0.5), [0, 0.0, -0.18 + i * 0.07], [0.093, 0.035, 0.093], along);
    part(group, ball, tank, [0, 0, -0.25], [0.09, 0.09, 0.06]);
    part(group, rod, steel, [0, 0.1, 0.32], [0.03, 0.5, 0.03], along);
    part(group, rod, dark, [0, 0.1, 0.58], [0.052, 0.1, 0.052], along);
    for (let i = 0; i < 3; i++) part(group, rod, dark, [0, 0.1, 0.2 + i * 0.08], [0.04, 0.02, 0.04], along);
    part(group, rod, grip, [0, 0.05, 0.12], [0.015, 0.14, 0.015], [0.8, 0, 0]);
    part(group, cube, grip, [0, -0.07, 0.12], [0.05, 0.15, 0.06]);
    part(group, cube, grip, [0, -0.02, 0.38], [0.045, 0.11, 0.05]);
    part(group, ball, paint(0x4fd3ff, 0.2, 0, 1.4), [0, 0.1, 0.64], [0.022, 0.022, 0.022]);
    muzzle = [0, 0.1, 0.64];
    fore = [0, -0.06, 0.38];
  }
  swing?.(0);
  load?.(null, true);
  return { group, muzzle: new THREE.Vector3(...muzzle), fore: new THREE.Vector3(...fore), swing, load };
}

// --- People ---

export interface PersonModel {
  group: THREE.Group;
  /** Turns the arms and weapon to look up or down. */
  aim: THREE.Group;
  /**
   * `dance` is 0 to 1: how much they're dancing, out in a disco storm. `emote` is a dance emote's
   * pose (see dances.ts), which takes over the whole body and puts the gun away. `sprint` is 0 to
   * 1: how much they're sprinting, for a bigger arm swing and a lean forward. `gait` is how
   * they're walking (see gait.ts): the steps, and the bob and sway of the body. `slide` is 0 to 1:
   * how far into a slide's pose they are (see slide.ts), low and leaning back with one leg out in front.
   * `swing` is how far into its strike their mallet is (see swingAt in mallet.ts). `reload` is how
   * far they are into reloading their gun, 0 to 1, or null when they aren't, and `loaded` is whether
   * there's anything in it. `wheel` is how far they're turning a vehicle's steering wheel, -1 to 1, or null when they aren't driving.
   */
  pose(p: {
    gait: Gait; pitch: number; weapon: WeaponId; airborne: boolean; hurt: number; dance?: number; emote?: Moves | null;
    sprint?: number; slide?: number; swing?: number; sit?: boolean; reload?: number | null; loaded?: boolean; wheel?: number | null;
  }): void;
  /** Where the weapon's barrel ends, in the world. */
  muzzle(target: THREE.Vector3): THREE.Vector3;
}

/** A googly eye. Its pupil rolls around inside and settles at the bottom, like a real one. */
function googlyEye(head: THREE.Object3D, x: number) {
  const r = 0.052;
  const eye = pivot(head, x, 0.035, 0.118);
  part(eye, ball, paint(0xffffff, 0.15), [0, 0, 0], [r, r, r * 0.55]);
  part(eye, rod, paint(0xdddddd, 0.3), [0, 0, -0.01], [r * 1.08, 0.012, r * 1.08], along);
  const pupil = part(eye, ball, paint(0x111111, 0.2), [0, -r * 0.45, r * 0.42], [r * 0.5, r * 0.5, r * 0.2]);
  const at = new THREE.Vector2(0, -0.45);
  const speed = new THREE.Vector2();
  return (dt: number, shake: number) => {
    // Pulled down, slowed by friction, and knocked about by running and getting hit.
    speed.y -= 9 * dt;
    speed.x += (Math.random() - 0.5) * shake * dt * 60;
    speed.y += (Math.random() - 0.45) * shake * dt * 60;
    speed.multiplyScalar(Math.exp(-3 * dt));
    at.addScaledVector(speed, dt);
    if (at.length() > 0.55) {
      at.setLength(0.55);
      // Bounce off the rim, losing most of the speed.
      const out = at.clone().normalize();
      speed.addScaledVector(out, -1.6 * speed.dot(out));
    }
    pupil.position.set(at.x * r, at.y * r, r * 0.42);
  };
}

/** A silly hat in the player's color, different for each player. Returns something to call every frame. */
function hat(head: THREE.Object3D, kind: number, team: THREE.Material): (dt: number) => void {
  const white = paint(0xf6f3ea, 0.8);
  switch (kind % 6) {
    case 1: {
      // A propeller beanie.
      part(head, ball, team, [0, 0.05, -0.01], [0.168, 0.14, 0.172]);
      part(head, cube, team, [0, 0.02, 0.15], [0.22, 0.02, 0.1]);
      part(head, rod, paint(0x888888, 0.3, 0.8), [0, 0.22, 0], [0.012, 0.08, 0.012]);
      const spinner = pivot(head, 0, 0.26, 0);
      part(spinner, cube, paint(0xff3b3b, 0.5), [0.1, 0, 0], [0.2, 0.012, 0.05], [0.3, 0, 0]);
      part(spinner, cube, paint(0x3b8bff, 0.5), [-0.1, 0, 0], [0.2, 0.012, 0.05], [-0.3, 0, 0]);
      part(spinner, ball, paint(0xffd23f, 0.4), [0, 0, 0], [0.025, 0.025, 0.025]);
      return (dt) => { spinner.rotation.y += dt * 14; };
    }
    case 2: {
      // A party hat with spots and a pompom.
      part(head, cone, team, [0, 0.33, -0.02], [0.13, 0.36, 0.13], [-0.12, 0, 0.1]);
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        const y = 0.22 + (i % 2) * 0.1;
        const r = 0.105 - (y - 0.15) * 0.3;
        part(head, ball, white, [Math.cos(a) * r + 0.01, y, Math.sin(a) * r - 0.01], [0.018, 0.018, 0.018]);
      }
      part(head, ball, white, [0.035, 0.51, -0.05], [0.045, 0.045, 0.045]);
      return () => {};
    }
    case 3: {
      // A viking helmet with horns.
      part(head, ball, team, [0, 0.06, -0.01], [0.175, 0.15, 0.18]);
      part(head, rod, paint(0xb8bcc2, 0.3, 0.8), [0, 0.01, 0], [0.178, 0.03, 0.183]);
      const horn = paint(0xf2e6c8, 0.5);
      for (const side of [-1, 1]) {
        part(head, cone, horn, [side * 0.19, 0.12, 0], [0.04, 0.12, 0.04], [0, 0, -side * 1.1]);
        part(head, cone, horn, [side * 0.245, 0.21, 0], [0.025, 0.1, 0.025], [0, 0, -side * 0.2]);
      }
      return () => {};
    }
    case 4: {
      // A cowboy hat.
      part(head, rod, team, [0, 0.1, 0], [0.3, 0.015, 0.27]);
      part(head, rod, team, [0, 0.18, 0], [0.13, 0.15, 0.12]);
      part(head, rod, paint(0x3a2a1c, 0.7), [0, 0.13, 0], [0.135, 0.03, 0.125]);
      return () => {};
    }
    case 5: {
      // A big puffy chef's hat.
      part(head, rod, team, [0, 0.13, 0], [0.16, 0.1, 0.16]);
      for (const [x, z] of [[0.06, 0.05], [-0.07, 0.04], [0.0, -0.07], [0.0, 0.0]]) {
        part(head, ball, team, [x!, 0.27, z!], [0.12, 0.1, 0.12]);
      }
      return () => {};
    }
    default: {
      // A helmet, with goggles pushed up.
      part(head, ball, team, [0, 0.06, -0.01], [0.175, 0.15, 0.18]);
      part(head, cube, team, [0, 0.03, 0.13], [0.3, 0.035, 0.1]);
      part(head, rod, paint(0x6fd3ff, 0.1, 0.3), [-0.05, 0.13, 0.13], [0.045, 0.04, 0.045], along);
      part(head, rod, paint(0x6fd3ff, 0.1, 0.3), [0.05, 0.13, 0.13], [0.045, 0.04, 0.045], along);
      part(head, rod, paint(0x222222, 0.6), [0, 0.13, 0.0], [0.17, 0.02, 0.165]);
      return () => {};
    }
  }
}

/** Where each dancing arm's shoulder is on a person (x for the one on the +x side), and how far out from the body the arms hang at rest. */
const DANCE_SHOULDER: Vec = [0.24, 1.36, 0];
const DANCE_ARM_REST = 0.3;

/** Where a person holds their gun and their hands, and the shoulder of the arm that does the reloading, in the space their arms aim in. */
const GUN_HELD: Vec = [0.04, -0.1, 0.32];
const HANDS: Vec = [0.03, -0.14, 0.36];
const FREE_SHOULDER: Vec = [0.24, -0.04, 0.04];

/** Where the free hand is in a reload, turned and moved with the gun into the space a person's arms aim in. */
function toArms(pose: ReloadPose): Vec {
  const [x, y, z] = posed(pose, pose.hand);
  return [GUN_HELD[0] + x, GUN_HELD[1] + y, GUN_HELD[2] + z];
}

/** A player, in their own color. \`look\` picks their skin, trousers and hat. */
export function createPerson(color: string, look: number): PersonModel {
  const group = new THREE.Group();
  const team = paint(color, 0.55);
  const skin = paint(SKIN[look % SKIN.length]!, 0.6);
  const pants = paint(PANTS[look % PANTS.length]!, 0.92);
  const boots = paint(0x2b2520, 0.75);
  const strap = paint(0x2a2d33, 0.7);
  const shirt = paint(0xe9e3d3, 0.92);
  const pouch = paint(0x4a5236, 0.9);

  // Body: shirt, a vest in their color with pouches, a belt with a buckle, and a backpack.
  part(group, capsule, shirt, [0, 1.18, 0], [0.22, 0.22, 0.16]);
  part(group, capsule, team, [0, 1.2, 0], [0.235, 0.16, 0.175]);
  for (const x of [-0.11, 0, 0.11]) part(group, cube, pouch, [x, 1.1, 0.17], [0.09, 0.11, 0.05]);
  part(group, capsule, pants, [0, 0.9, 0], [0.21, 0.1, 0.15], [0, 0, Math.PI / 2]);
  part(group, cube, strap, [0, 0.96, 0], [0.45, 0.07, 0.31]);
  part(group, cube, paint(0xd9b23a, 0.3, 0.8), [0, 0.96, 0.157], [0.07, 0.05, 0.01]);
  part(group, capsule, paint(0x55613f, 0.9), [0, 1.24, -0.24], [0.17, 0.12, 0.09]);
  part(group, cube, paint(0x45502f, 0.9), [0, 1.08, -0.32], [0.22, 0.1, 0.06]);
  for (const side of [-1, 1]) part(group, cube, strap, [side * 0.12, 1.3, 0], [0.05, 0.3, 0.36]);
  part(group, rod, skin, [0, 1.47, 0], [0.065, 0.1, 0.065]);

  const head = pivot(group, 0, 1.6, 0);
  part(head, ball, skin, [0, 0, 0], [0.15, 0.17, 0.155]);
  part(head, ball, skin, [0, -0.025, 0.155], [0.03, 0.035, 0.03]);
  for (const side of [-1, 1]) part(head, ball, skin, [side * 0.15, 0, 0], [0.025, 0.045, 0.03]);
  // A big goofy grin.
  part(head, ball, paint(0x5a1f1f, 0.6), [0, -0.085, 0.12], [0.06, 0.022, 0.03]);
  const eyes = [googlyEye(head, -0.06), googlyEye(head, 0.06)];
  const hatTick = hat(head, look, team);

  const legs = [-1, 1].map((side) => {
    const leg = pivot(group, side * 0.12, 0.92, 0);
    // Turned toward the way they're going first, then swung (see LegPose in gait.ts).
    leg.rotation.order = 'YXZ';
    part(leg, capsule, pants, [0, -0.25, 0], [0.085, 0.3, 0.085]);
    const knee = pivot(leg, 0, -0.47, 0);
    part(knee, capsule, pants, [0, -0.2, 0], [0.075, 0.24, 0.075]);
    part(knee, ball, pants, [0, 0, 0.04], [0.07, 0.06, 0.05]);
    // The boot tips at the ankle, with the step.
    const ankle = pivot(knee, 0, -0.39, 0);
    part(ankle, cube, boots, [0, -0.02, 0.05], [0.13, 0.1, 0.26]);
    part(ankle, cube, paint(0x15120f, 0.9), [0, -0.065, 0.05], [0.14, 0.03, 0.28]);
    return { leg, knee, ankle };
  });

  // The arms and weapon turn together to aim up and down.
  const aim = pivot(group, 0, 1.38, 0);
  const arms = ([
    [1, [0.2, -0.1, 0.12], [-1.25, 0, 0.35]],
    [-1, [-0.12, -0.08, 0.2], [-1.4, 0, -0.6]],
  ] as const).map(([side, at, turn]) => {
    part(aim, capsule, team, [side * 0.22, -0.02, 0.02], [0.085, 0.085, 0.085]);
    return part(aim, capsule, shirt, at as Vec, [0.06, 0.26, 0.06], turn as Vec);
  });
  const hands = pivot(aim, ...HANDS);
  const glove = paint(0x2b2520, 0.8);
  part(hands, ball, glove, [0.04, -0.02, -0.06], [0.052, 0.052, 0.052]);
  const free = part(hands, ball, glove, [-0.02, 0, 0.12], [0.052, 0.052, 0.052]);
  // A second pair of arms for dance emotes, shown instead of the gun-holding ones: each turns at its
  // own shoulder and bends at the elbow (see Moves in dances.ts), from hanging relaxed at the side.
  const danceArms = [-1, 1].map((side) => {
    const shoulder = pivot(group, side * DANCE_SHOULDER[0], DANCE_SHOULDER[1], DANCE_SHOULDER[2]);
    part(shoulder, capsule, team, [0, -0.02, 0], [0.085, 0.07, 0.085]);
    part(shoulder, capsule, shirt, [0, -0.13, 0], [0.06, 0.1, 0.06]);
    const elbow = pivot(shoulder, 0, -0.26, 0);
    part(elbow, capsule, shirt, [0, -0.12, 0], [0.055, 0.09, 0.055]);
    part(elbow, ball, glove, [0, -0.28, 0], [0.052, 0.052, 0.052]);
    shoulder.visible = false;
    return { shoulder, elbow };
  });
  const guns = new Map<WeaponId, GunModel>();
  let held: GunModel | null = null;
  let wasReloading = false;
  let last = performance.now();

  return {
    group,
    aim,
    pose({ gait, pitch, weapon, airborne, hurt, dance = 0, emote = null, sprint = 0, slide = 0, swing = 0, sit = false, reload = null, loaded = true, wheel = null }) {
      const now = performance.now();
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const walking = stepping(gait);
      const run = airborne ? 0 : sprint * walking;
      const cycle = gait.phase * Math.PI * 2;
      // The bob, sway and twist of the body with each step; none of it in the air.
      const ground = airborne ? 0 : 1;
      const body = bodyPose(gait);
      // Standing still, a slow breath in and out.
      const breathe = Math.sin((now / 1000) * 2.2) * (1 - walking) * ground;
      // Dancing: a bounce on every beat, hips swaying and a knee bend, the gun waved side to side.
      const beat = (now / 1000) * (DISCO_BPM / 60) * Math.PI;
      const groove = airborne ? 0 : dance;
      const dip = groove * Math.abs(Math.sin(beat));
      legs.forEach(({ leg, knee, ankle }, i) => {
        const side = i ? 1 : -1;
        // The hips turn with the leg that's forward.
        leg.position.z = -side * 0.12 * body.twist * ground;
        if (airborne) {
          leg.rotation.set(-0.5 + side * 0.25, 0, 0);
          knee.rotation.x = 0.7;
          ankle.rotation.x = 0.3;
          return;
        }
        const step = legPose(gait, i);
        leg.rotation.set(step.hip - dip * 0.25, step.turn, step.spread);
        knee.rotation.x = step.knee + dip * 0.5;
        ankle.rotation.x = step.ankle - dip * 0.25;
      });
      group.position.y = body.bob * ground + breathe * 0.004 - groove * 0.08 * Math.abs(Math.sin(beat));
      group.rotation.y = groove * 0.3 * Math.sin(beat / 2);
      // The gun stays where they aim, nodding a little with each step, and the shoulders turn against the hips.
      aim.rotation.x = -pitch * 0.85 + (0.035 * body.size * body.step + 0.012 * breathe) * ground;
      aim.rotation.y = -0.35 * body.twist * ground;
      aim.rotation.z = groove * 0.35 * Math.sin(beat / 2) + 0.03 * body.size * Math.sin(cycle) * ground;
      head.rotation.x = -pitch * 0.4 + 0.01 * breathe;
      head.rotation.y = 0;
      head.rotation.z = groove * 0.2 * Math.sin(beat);
      group.rotation.z = hurt * 0.08 * Math.sin(hurt * 20) + groove * 0.12 * Math.sin(beat / 2 + 1) + (body.sway + body.tilt) * ground;
      // Sprinting: leaning into it, with the arms (and the gun in them) pumping in time with the legs.
      group.rotation.x = run * 0.16 + body.lean * ground;
      aim.rotation.x += Math.sin(cycle) * run * 0.3;
      aim.rotation.z += Math.cos(cycle) * run * 0.18;
      // Swinging the mallet: the arms go up and come down with it, and the body leans into it.
      const strike = weapon === 'mallet' ? swing : 0;
      aim.rotation.x += strike * 0.45;
      group.rotation.x += Math.max(0, strike) * 0.12;
      if (slide > 0.001 && !emote) {
        // Sliding: dropped low and leaning back, one leg out straight in front and the other
        // tucked under. The arms keep aiming where they look.
        const mix = (from: number, to: number) => from + (to - from) * slide;
        legs.forEach(({ leg, knee, ankle }, i) => {
          leg.position.z = mix(leg.position.z, 0);
          leg.rotation.set(mix(leg.rotation.x, i ? -1.15 : -0.15), mix(leg.rotation.y, 0), mix(leg.rotation.z, i ? 0 : -0.15));
          knee.rotation.x = mix(knee.rotation.x, i ? 0.1 : 1.9);
          ankle.rotation.x = mix(ankle.rotation.x, i ? -0.2 : 0);
        });
        group.position.y = mix(group.position.y, -0.55);
        group.rotation.x = mix(group.rotation.x, -0.45);
        group.rotation.z = mix(group.rotation.z, 0);
        // Leaning back tips the arms up: turn them back down so the gun stays on the aim.
        aim.rotation.x += 0.45 * slide;
        head.rotation.x += 0.3 * slide;
      }
      if (sit) {
        // On the giant pigeon: sat on a cushion with both legs out in front, looking about.
        legs.forEach(({ leg, knee, ankle }, i) => {
          leg.position.z = 0;
          leg.rotation.set(-1.4, 0, (i ? 1 : -1) * 0.16);
          knee.rotation.x = 0.32;
          ankle.rotation.x = -0.1;
        });
        group.position.y = -0.66;
        group.rotation.x = -0.08;
      }
      // Driving a vehicle, both hands are on the steering wheel, so the gun's put away.
      const away = !!emote || wheel !== null;
      if (emote) {
        // A dance emote: the whole body follows it, and the gun (and the arms holding it) is put away.
        legs.forEach(({ leg, knee, ankle }, i) => {
          leg.rotation.set(-emote.legs[i]!, 0, 0);
          leg.position.z = 0;
          knee.rotation.x = emote.knees[i]!;
          ankle.rotation.x = 0;
        });
        group.position.y = emote.lift;
        group.rotation.set(emote.tip, emote.turn, emote.lean + hurt * 0.08 * Math.sin(hurt * 20));
        head.rotation.set(0, emote.headTurn, emote.headTilt);
      }
      // Dancing swaps the gun-holding arms for the dancing ones; when not, those hang at rest, hidden.
      aim.visible = !away;
      danceArms.forEach(({ shoulder, elbow }, i) => {
        const side = i ? 1 : -1;
        shoulder.visible = away;
        shoulder.rotation.set(-(emote?.armsUp[i] ?? 0), 0, side * (DANCE_ARM_REST + (emote?.armsOut[i] ?? 0)));
        elbow.rotation.x = -(emote?.elbows[i] ?? 0);
        if (wheel !== null && !emote) {
          // Out in front and in toward each other, one up and the other down as they steer.
          shoulder.rotation.set(-0.95 + side * wheel * 0.22, 0, side * -0.12);
          elbow.rotation.x = -0.5;
        }
      });
      const shake = walking * 0.6 + hurt * 6 + (airborne ? 0.4 : 0) + groove * 0.5 + (emote ? emote.wobble : 0);
      for (const eye of eyes) eye(dt, shake);
      hatTick(dt);
      let gun = guns.get(weapon);
      if (!gun) {
        gun = createGun(weapon);
        gun.group.position.set(...GUN_HELD);
        // Turned, then tipped, then rolled.
        gun.group.rotation.order = 'YXZ';
        guns.set(weapon, gun);
        aim.add(gun.group);
      }
      if (held !== gun) {
        if (held) held.group.visible = false;
        held = gun;
      }
      gun.swing?.(strike);
      // Reloading: the gun comes round to be worked on, and the free hand does the work, with its arm reaching after it.
      const act = reload === null || emote ? null : reloadPose(weapon, reload);
      gun.load?.(act, loaded);
      const [mx, my, mz] = act?.move ?? [0, 0, 0];
      gun.group.position.set(GUN_HELD[0] + mx, GUN_HELD[1] + my, GUN_HELD[2] + mz);
      gun.group.rotation.set(-(act?.tip ?? 0), act?.turn ?? 0, act?.roll ?? 0);
      const freeArm = arms[0]!;
      if (act) {
        const at = toArms(act);
        free.position.set(at[0] - HANDS[0], at[1] - HANDS[1], at[2] - HANDS[2]);
        const reach = reachArm(FREE_SHOULDER, at);
        freeArm.rotation.order = 'YXZ';
        freeArm.position.set(...reach.middle);
        freeArm.rotation.set(reach.tip, reach.turn, 0);
        freeArm.scale.y = reach.length / 3 + 0.02;
      } else if (wasReloading) {
        free.position.set(-0.02, 0, 0.12);
        freeArm.rotation.order = 'XYZ';
        freeArm.position.set(0.2, -0.1, 0.12);
        freeArm.rotation.set(-1.25, 0, 0.35);
        freeArm.scale.y = 0.26;
      }
      wasReloading = !!act;
      gun.group.visible = !away;
    },
    muzzle(target) {
      if (!held) return group.localToWorld(target.set(0, 1.4, 0.6));
      return held.group.localToWorld(target.copy(held.muzzle));
    },
  };
}

// --- The Forest's magic mushroom ring ---

/** The caps' colors, big ones and small ones, taking turns round the ring: cheerful fairy-tale colors. */
export const MUSHROOM_COLORS = [0xff4d6d, 0xb06bff, 0x3fa9ff, 0xff8a3d, 0x3fdc8a, 0xffd23f];

const mushroomPaints = new Map<number, THREE.MeshStandardMaterial>();
/** One glowing paint for each cap color, shared by every mushroom that color, so their glow is set once a frame. */
function mushroomPaint(color: number): THREE.MeshStandardMaterial {
  let material = mushroomPaints.get(color);
  if (!material) {
    material = new THREE.MeshStandardMaterial({ color, roughness: 0.45, emissive: new THREE.Color(color), emissiveIntensity: 0.15 });
    mushroomPaints.set(color, material);
  }
  return material;
}

/** How brightly the mushrooms glow: a little by day, and brightly at night (`dark` 0 to 1), with a slow shimmer. */
export function glowMushrooms(dark: number, time: number): void {
  let i = 0;
  for (const material of mushroomPaints.values()) material.emissiveIntensity = 0.15 + dark * (0.9 + 0.25 * Math.sin(time * 2 + i++));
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
 * in the dark. Squash `cap` (its y scale) for a bounce. Just three shapes, so a ring is cheap.
 */
export function createMushroom(big: boolean, color: number, radius: number, top: number): { group: THREE.Group; cap: THREE.Group } {
  const group = new THREE.Group();
  const stemHigh = top * 0.7;
  const stemWide = big ? radius * 0.32 : radius * 0.35;
  part(group, rod, paint(0xfff3dc, 0.8), [0, stemHigh / 2, 0], [stemWide, stemHigh, stemWide]);
  const cap = pivot(group, 0, stemHigh - 0.02, 0);
  const dome = top - stemHigh + 0.1;
  const domeShape = new THREE.Group();
  domeShape.scale.set(radius, dome, radius);
  cap.add(domeShape);
  const shell = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2), mushroomPaint(color));
  shell.castShadow = true;
  const spots = new THREE.Mesh(mushroomSpots(), paint(0xffffff, 0.5, 0, 0.3));
  domeShape.add(shell, spots);
  return { group, cap };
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

/** A pickup floating over the ground. Weapons show the weapon; the rest have their own shapes. */
export function createPickup(kind: PickupKind): THREE.Group {
  const group = new THREE.Group();
  const item = pivot(group, 0, 0, 0);
  item.name = 'item';
  const ringColor = kind === 'gift' ? 0xc77dff : kind === 'health' ? 0x5dff8a : kind === 'shield' ? 0x4fc3ff : kind === 'armor' ? 0xffd34f : isAmmo(kind) ? 0xff5a5a : kind === 'bubble' ? 0xff9ad2 : isDisguise(kind) ? 0x9be86a : 0xff8a3d;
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
  ring.name = 'ring';
  ring.position.y = -0.95;
  group.add(ring);
  return group;
}

const UP = new THREE.Vector3(0, 1, 0);
const upward = new THREE.Vector3();
/** Tips something to lie along the ground, which rises `x` and `z` for each unit that way (see tipAt in arena.ts). `yaw` is how far round what it's in is turned. */
export function tip(thing: THREE.Object3D, [x, z]: readonly [number, number], yaw = 0): void {
  thing.quaternion.setFromUnitVectors(UP, upward.set(-x, 1, -z).normalize().applyAxisAngle(UP, -yaw));
}

// --- Loot boxes ---

/** The colors of a loot box: teal, coral and cream, and its minty glow. Its burst of confetti uses them too. */
export const LOOT_COLORS = [0x1fa8a0, 0xff7f6b, 0xfff3dc, 0x5dffd0];
const [LOOT_TEAL, LOOT_CORAL, LOOT_CREAM, LOOT_GLOW] = LOOT_COLORS as [number, number, number, number];

/** How bright its beam of light is from far off. */
const LOOT_BEAM = 0.24;

export interface LootBoxModel {
  group: THREE.Group;
  /** What tips to lie along the ground: everything but the beam of light. */
  stand: THREE.Group;
  /** Its box, without the beam of light: only worth drawing close by. */
  near: THREE.Group;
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
export function createLootBox(): LootBoxModel {
  const group = new THREE.Group();
  const stand = pivot(group, 0, 0, 0);
  const near = pivot(stand, 0, 0, 0);
  const cream = paint(LOOT_CREAM, 0.6);
  part(near, cube, paint(LOOT_TEAL, 0.5, 0, 0.12), [0, 0.42, 0], [1.3, 0.72, 0.96]);
  part(near, cube, cream, [0, 0.07, 0], [1.4, 0.14, 1.06]);
  for (const x of [-0.62, 0.62]) for (const z of [-0.45, 0.45]) part(near, cube, cream, [x, 0.42, z], [0.16, 0.74, 0.16]);
  // The light leaking out under the lid.
  part(near, cube, paint(LOOT_GLOW, 0.4, 0, 1.6), [0, 0.82, 0], [1.22, 0.12, 0.88]);
  for (const side of [-1, 1]) {
    part(near, ball, paint(0xffffff, 0.25), [side * 0.24, 0.5, 0.49], [0.17, 0.17, 0.07]);
    part(near, ball, paint(0x16161a, 0.3), [side * 0.21, 0.46 + side * 0.03, 0.54], [0.08, 0.08, 0.04]);
  }
  const lid = pivot(near, 0, 0.9, 0);
  const coral = paint(LOOT_CORAL, 0.45, 0, 0.12);
  part(lid, cube, coral, [0, 0.08, 0], [1.42, 0.18, 1.08]);
  part(lid, cube, coral, [0, 0.2, 0], [1.1, 0.12, 0.78]);
  part(lid, cube, cream, [0, 0.085, 0], [0.24, 0.2, 1.1]);
  part(lid, ball, cream, [0, 0.32, 0], [0.13, 0.13, 0.13]);
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(1.05, 1.3, 36).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ color: LOOT_GLOW, transparent: true, opacity: 0.7, depthWrite: false }),
  );
  ring.position.y = 0.05;
  near.add(ring);
  const beam = new THREE.MeshBasicMaterial({
    color: LOOT_GLOW, transparent: true, opacity: LOOT_BEAM, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
  });
  group.add(new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.6, 18, 16, 1, true).translate(0, 9, 0), beam));
  return {
    group,
    stand,
    near,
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

// --- Ghosts ---

/** A ghost's wavy sheet, from its round top down to the scalloped hem, 1 unit tall. Shared by every ghost. */
const sheet = (() => {
  const outline: THREE.Vector2[] = [];
  for (let i = 0; i <= 10; i++) {
    const a = (i / 10) * (Math.PI / 2);
    outline.push(new THREE.Vector2(Math.sin(a) * 0.42, 0.62 + Math.cos(a) * 0.38));
  }
  outline.push(new THREE.Vector2(0.44, 0.2), new THREE.Vector2(0.48, 0));
  const geometry = new THREE.LatheGeometry(outline.reverse(), 20);
  // Scallop the hem: lift the bottom edge up and down round the ghost.
  const at = geometry.getAttribute('position') as THREE.BufferAttribute;
  for (let i = 0; i < at.count; i++) {
    const y = at.getY(i);
    if (y > 0.25) continue;
    const angle = Math.atan2(at.getX(i), at.getZ(i));
    at.setY(i, y + (0.25 - y) * 0.35 * (1 + Math.cos(angle * 6)));
  }
  geometry.computeVertexNormals();
  return geometry;
})();

/** How brightly the glints in a ghost's eyes shine: brighter than white, so they twinkle in the bloom at High. */
const GLINT = 3;

export interface GhostModel {
  group: THREE.Group;
  /** Bobs and wiggles. `time` is in seconds. */
  float(time: number): void;
  /** Glows a brighter slime green while it's ready to slime someone, in its own color while it recharges. */
  ready(on: boolean): void;
}

/**
 * A see-through, glowing cartoon ghost in a player's color, with big round eyes, an "oo" mouth and
 * stubby arms. It's 1.6 units tall, floating with its hem at its feet, facing +z.
 */
export function createGhost(color: string): GhostModel {
  const group = new THREE.Group();
  const body = pivot(group, 0, 0, 0);
  const glow = new THREE.MeshStandardMaterial({
    color: new THREE.Color(color).lerp(new THREE.Color(0xffffff), 0.45), emissive: new THREE.Color(color), emissiveIntensity: 0.7,
    roughness: 0.4, transparent: true, opacity: 0.55, depthWrite: false,
  });
  const face = new THREE.MeshBasicMaterial({ color: 0x1b1030, transparent: true, opacity: 0.85 });
  const sheetMesh = new THREE.Mesh(sheet, glow);
  sheetMesh.scale.set(1.5, 1.6, 1.5);
  body.add(sheetMesh);
  for (const side of [-1, 1]) {
    part(body, ball, face, [side * 0.17, 1.12, 0.55], [0.1, 0.15, 0.06]).castShadow = false;
    part(body, ball, paint(0xffffff, 0.2, 0, GLINT), [side * 0.15, 1.16, 0.6], [0.035, 0.035, 0.02]).castShadow = false;
    part(body, capsule, glow, [side * 0.66, 0.75, 0.08], [0.1, 0.18, 0.1], [0.4, 0, side * 0.9]).castShadow = false;
  }
  part(body, ball, face, [0, 0.86, 0.6], [0.08, 0.1, 0.05]).castShadow = false;
  sheetMesh.castShadow = false;
  const own = { color: glow.color.clone(), emissive: glow.emissive.clone() };
  const slimy = { color: new THREE.Color(SLIME_GREEN).lerp(new THREE.Color(0xffffff), 0.35), emissive: new THREE.Color(SLIME_GREEN) };
  let lit: boolean | null = null;
  return {
    group,
    float(time) {
      body.position.y = Math.sin(time * 2.2) * 0.12;
      body.rotation.z = Math.sin(time * 1.6) * 0.06;
      sheetMesh.rotation.y = Math.sin(time * 3) * 0.25;
    },
    ready(on) {
      if (on === lit) return;
      lit = on;
      const look = on ? slimy : own;
      glow.color.copy(look.color);
      glow.emissive.copy(look.emissive);
      glow.emissiveIntensity = on ? 1.4 : 0.7;
      glow.opacity = on ? 0.65 : 0.55;
    },
  };
}

/** Ghost slime's green: on a ghost ready to slime, on a slimed player's body, and splatted across their screen. */
export const SLIME_GREEN = 0x5cff3a;

/** The bounce pads' color: a hot pink nothing else on the maps uses. */
export const PAD_COLOR = 0xff3fc8;

/**
 * A bounce pad: a squat trampoline with a glowing pink mat, a ring round it, and a faint
 * beam of light above it so it's easy to spot from a distance. `radius` is how far it reaches.
 * The 'spring' part squashes when someone bounces (see client.ts), and 'near' holds the parts
 * only worth drawing close up.
 */
export function createPad(radius: number): THREE.Group {
  const group = new THREE.Group();
  const near = pivot(group, 0, 0, 0);
  near.name = 'near';
  part(near, rod, paint(0x2b3445, 0.5, 0.6), [0, 0.12, 0], [radius + 0.2, 0.24, radius + 0.2]);
  for (let i = 0; i < 8; i++) {
    const angle = (i / 8) * Math.PI * 2;
    part(near, rod, paint(0xffd23f, 0.35, 0.5), [Math.sin(angle) * (radius + 0.25), 0.2, Math.cos(angle) * (radius + 0.25)], [0.1, 0.4, 0.1]);
  }
  const spring = pivot(near, 0, 0.26, 0);
  spring.name = 'spring';
  part(spring, rod, paint(PAD_COLOR, 0.35, 0, 0.6), [0, 0.06, 0], [radius - 0.1, 0.12, radius - 0.1]);
  part(spring, rod, paint(0xffffff, 0.3, 0, 0.8), [0, 0.125, 0], [0.45, 0.01, 0.45]);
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
export function createStars(): THREE.Group {
  const group = new THREE.Group();
  const gold = new THREE.MeshBasicMaterial({ color: 0xffe14d });
  const shape = new THREE.OctahedronGeometry(1);
  for (let i = 0; i < 5; i++) {
    const angle = (i / 5) * Math.PI * 2;
    const star = new THREE.Mesh(shape, gold);
    star.position.set(Math.sin(angle) * 0.46, 1.52 + (i % 2) * 0.09, Math.cos(angle) * 0.46);
    star.scale.set(0.06, 0.1, 0.06);
    group.add(star);
  }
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
  /** `pace` is 0 standing to 1 running. `hp` is from 0 to 1. Call it every frame. */
  pose(p: { stride: number; pace: number; hp: number; floating: boolean; time: number }): void;
  /** Where the laser gun's tip is, in the world. */
  muzzle(target: THREE.Vector3): THREE.Vector3;
}

/** A little green alien with a big head, big black eyes, and a laser gun. About 1.5 tall. */
export function createAlien(): AlienModel {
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

  return {
    group,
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

// --- The Suburbs' garden gnomes ---

/**
 * A garden gnome, about 0.95 tall and facing +z: a tall red pointy hat, a round pink face with
 * a button nose, a big white beard, a blue coat with a belt, and brown boots. It's one shape with
 * the colors painted on its corners, so lots of them can be drawn at once (see client.ts).
 */
export function createGnomeGeometry(): THREE.BufferGeometry {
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
export function createChickenGeometry(): THREE.BufferGeometry {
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
export function createWingGeometry(): THREE.BufferGeometry {
  const shape = new THREE.SphereGeometry(1, 8, 6);
  const wing = painted(shape, 0xeeeee2, [0.07, -0.03, -0.03], [0.09, 0.03, 0.14], [0, 0, -0.3]);
  shape.dispose();
  return wing;
}

/** An egg, about 0.25 tall, sitting on the ground. Its color is set per egg (see client.ts). */
export function createEggGeometry(): THREE.BufferGeometry {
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
  /** Spins the lights and shows the beam down to the ground, which is `height` below. */
  update(time: number, beam: number, height: number): void;
}

/** A giant flying saucer, with spinning lights round its rim and a glowing beam. They face down. */
export function createUfo(): UfoModel {
  const group = new THREE.Group();
  // Only partly metal, so it stays bright even underneath, where it can't reflect the sky.
  const hull = paint(0xc8d0da, 0.3, 0.45);
  const dark = paint(0x7a828e, 0.4, 0.4);
  // Lights and the beam aren't faded by fog, so the saucer is easy to spot from far off.
  const lit = (color: number, opacity = 1) => new THREE.MeshBasicMaterial({
    color, fog: false, transparent: opacity < 1, opacity, depthWrite: opacity >= 1,
  });
  const piece = (shape: THREE.BufferGeometry, material: THREE.Material, at: Vec, size: Vec) => {
    const mesh = part(group, shape, material, at, size);
    mesh.castShadow = false;
    return mesh;
  };
  // Smoother than the shared shapes, because it's so big.
  const saucer = new THREE.SphereGeometry(1, 48, 16);
  const rim = new THREE.CylinderGeometry(1, 1, 1, 48);
  piece(saucer, hull, [0, 0, 0], [9, 1.5, 9]);
  piece(rim, dark, [0, 0, 0], [9.3, 0.35, 9.3]);
  piece(ball, dark, [0, -0.9, 0], [4.5, 0.9, 4.5]);
  piece(ball, paint(0x7fe8ff, 0.05, 0.2, 0.5), [0, 1.1, 0], [3.6, 2.6, 3.6]);
  piece(ball, lit(0x7dff6a), [0, -1.55, 0], [2.4, 0.4, 2.4]);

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
    update(time, level, height) {
      ring.rotation.y = time * 1.6;
      bulbs.forEach((bulb, i) => bulb.scale.setScalar(0.32 + 0.14 * (0.5 + 0.5 * Math.sin(time * 8 - i * 0.9))));
      beam.visible = level > 0.01;
      beam.scale.y = Math.max(1, height - 1.5);
      (beam.material as THREE.MeshBasicMaterial).opacity = level * (0.16 + 0.05 * Math.sin(time * 11));
    },
  };
}

// --- The Forest's sasquatch ---

export interface SasquatchModel {
  group: THREE.Group;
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
export function createSasquatch(): SasquatchModel {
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
  const mouth = part(head, ball, black, [0, 0.07, 0.4], [0.13, 0.035, 0.05]);
  // At night its eyes glow: a bright yellow shine over each one, brighter than white so it blooms.
  const shine = new THREE.MeshBasicMaterial({ color: new THREE.Color(0xffe56a).multiplyScalar(2.5), transparent: true, opacity: 0, depthWrite: false });
  const glints: THREE.Mesh[] = [];
  for (const side of [-1, 1]) {
    part(head, ball, white, [side * 0.13, 0.29, 0.41], [0.1, 0.1, 0.06]);
    part(head, ball, black, [side * 0.12, 0.27, 0.46], [0.045, 0.045, 0.03]);
    glints.push(part(head, ball, shine, [side * 0.13, 0.29, 0.43], [0.105, 0.105, 0.06]));
  }
  for (const g of glints) g.visible = false;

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

  return {
    group,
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
      mouth.scale.y = 0.035 + roar * 0.1 + (swipe > 0 ? 0.05 : 0);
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
export function createOstrich(): AnimalModel {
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
  return {
    group,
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
export function createKangaroo(): AnimalModel {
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
  return {
    group,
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
export function createGorilla(): AnimalModel {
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
  return {
    group,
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
  /**
   * `wings` is 0 folded to 1 raised high. `flying` is 0 perched to 1 in the air (feet tucked,
   * body level). `coo` is 0 to 1 as it puffs its chest and bobs its head. Call it every frame.
   */
  pose(p: { wings: number; flying: number; coo: number; time: number }): void;
}

/**
 * A pigeon, 1 unit tall and facing +z, to be scaled up to the size of a building: a plump
 * gray-blue body, a shiny green and purple neck, black bars on its wings, pink feet and
 * googly eyes. About 25 simple shapes.
 */
export function createPigeon(): PigeonModel {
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
    return part(head, ball, black, [side * 0.11, 0.02, 0.095], [0.024, 0.024, 0.02]);
  });

  // Wings hinge at the shoulders, lie along the back when folded, and swing up and out to flap.
  const wings = [-1, 1].map((side) => {
    const wing = pivot(body, side * 0.26, 0.56, 0.06);
    part(wing, ball, dark, [side * 0.02, -0.24, -0.14], [0.05, 0.3, 0.34], [-0.2, 0, 0]);
    part(wing, ball, bar, [side * 0.04, -0.27, -0.26], [0.02, 0.24, 0.04], [-0.2, 0, 0]);
    part(wing, ball, bar, [side * 0.04, -0.27, -0.36], [0.02, 0.22, 0.035], [-0.2, 0, 0]);
    return { wing, side };
  });

  return {
    group,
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
 * A model as it stands right now, as one still shape with its colors painted on: one draw instead
 * of dozens. Except at High, the passengers on the giant pigeon are drawn like this. Bits that are hidden are left out.
 */
export function statueOf(model: THREE.Object3D): THREE.Mesh {
  model.updateWorldMatrix(true, true);
  const inside = model.matrixWorld.clone().invert();
  const shapes: THREE.BufferGeometry[] = [];
  const color = new THREE.Color();
  const visit = (node: THREE.Object3D) => {
    if (!node.visible) return;
    if (node instanceof THREE.Mesh) {
      const from = node.geometry as THREE.BufferGeometry;
      const g = from.index ? from.toNonIndexed() : from.clone();
      for (const name of Object.keys(g.attributes)) if (name !== 'position' && name !== 'normal') g.deleteAttribute(name);
      g.applyMatrix4(inside.clone().multiply(node.matrixWorld));
      color.copy((node.material as THREE.MeshStandardMaterial).color);
      const count = g.getAttribute('position').count;
      const colors = new Float32Array(count * 3);
      for (let i = 0; i < count; i++) color.toArray(colors, i * 3);
      g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
      shapes.push(g);
    }
    node.children.forEach(visit);
  };
  visit(model);
  const statue = new THREE.Mesh(mergeGeometries(shapes), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7 }));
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
export function createRidePigeon(): RidePigeonModel {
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

  return {
    group,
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
  /** Where its cannons are along each side, in the ship's own space (x is out to starboard). */
  cannons: Vec[];
  /** Rocks it on the waves and waves its flag. Call it every frame. */
  pose(time: number): void;
}

/**
 * A cartoon pirate ship about 22 long, facing +z, its waterline at y 0: a round wooden hull, a
 * cabin at the back, two masts with billowing sails, six cannons, and a black flag with a skull
 * and crossbones up top. About 35 simple shapes.
 */
export function createShip(): ShipModel {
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
  for (const [z, h] of [[3, 15], [-2.5, 12]] as const) {
    part(hull, rod, darkWood, [0, 2 + h / 2, z], [0.28, h, 0.28]);
    const rig = pivot(hull, 0, 0, z);
    rig.rotation.y = 0.6;
    part(rig, rod, darkWood, [0, 2 + h * 0.75, 0], [0.15, 7, 0.15], [0, 0, Math.PI / 2]);
    part(rig, ball, sail, [0, 2 + h * 0.55, 0.35], [3.3, h * 0.27, 0.55]);
    part(rig, cube, sail, [0, 2 + h * 0.55, 0], [6.4, h * 0.48, 0.1]);
  }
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

  return {
    group,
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
 * gold inside, and a tall gold beam above it so it's easy to spot from far away.
 */
export function createChest(): THREE.Group {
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
  const beam = new THREE.Mesh(
    new THREE.CylinderGeometry(0.8, 1.3, 26, 16, 1, true).translate(0, 13, 0),
    new THREE.MeshBasicMaterial({
      color: 0xffc93c, transparent: true, opacity: 0.22, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
    }),
  );
  group.add(beam);
  return group;
}

/** A cannonball: a plain black iron ball. */
export function createCannonball(): THREE.Mesh {
  const mesh = new THREE.Mesh(ball, paint(0x1d1d22, 0.4, 0.6));
  mesh.scale.setScalar(0.45);
  mesh.castShadow = true;
  return mesh;
}

/**
 * Where a cannonball will land: a red ring the size of its blast with a cross in the middle,
 * lying on the ground. The client fills it in as the cannonball comes down.
 */
export function createTargetMarker(radius: number): { group: THREE.Group; fill: THREE.Mesh; ring: THREE.Mesh } {
  const group = new THREE.Group();
  const look = (opacity: number) => new THREE.MeshBasicMaterial({ color: 0xff3b2f, transparent: true, opacity, depthWrite: false });
  const ring = new THREE.Mesh(new THREE.RingGeometry(radius - 0.35, radius, 40).rotateX(-Math.PI / 2), look(0.9));
  const fill = new THREE.Mesh(new THREE.CircleGeometry(radius, 40).rotateX(-Math.PI / 2), look(0.25));
  group.add(ring, fill);
  for (const turn of [Math.PI / 4, -Math.PI / 4]) {
    const bar = new THREE.Mesh(new THREE.PlaneGeometry(0.35, radius * 1.2).rotateX(-Math.PI / 2), look(0.9));
    bar.rotation.y = turn;
    bar.position.y = 0.01;
    group.add(bar);
  }
  group.position.y = 0.06;
  return { group, fill, ring };
}

// --- The disco storm ---

export interface DiscoBallModel {
  group: THREE.Group;
  /** Spins the ball and sweeps its rainbow beams round, `time` in seconds. */
  pose(time: number): void;
}

/**
 * A giant mirror ball, about 12 across, hanging from a short chain, with six rainbow beams of
 * light that sweep round under it. The beams are cheap see-through cones that ignore the fog.
 */
export function createDiscoBall(): DiscoBallModel {
  const group = new THREE.Group();
  const spin = new THREE.Group();
  group.add(spin);
  const mirror = new THREE.MeshStandardMaterial({
    color: 0xd8dde6, roughness: 0.12, metalness: 1, flatShading: true, emissive: 0x332244, fog: false,
  });
  spin.add(new THREE.Mesh(new THREE.IcosahedronGeometry(6, 2), mirror));
  const chain = new THREE.Mesh(rod, new THREE.MeshBasicMaterial({ color: 0x777777, fog: false }));
  chain.scale.set(0.25, 14, 0.25);
  chain.position.y = 6 + 7;
  group.add(chain);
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
    pose(time) {
      spin.rotation.y = time * 0.6;
      sweep.rotation.y = -time * 0.45;
      const beat = Math.abs(Math.sin(time * (DISCO_BPM / 60) * Math.PI));
      beams.forEach((mesh, i) => {
        mesh.rotation.x = 0.45 + 0.25 * Math.sin(time * 0.7 + i);
        (mesh.material as THREE.MeshBasicMaterial).opacity = 0.06 + 0.08 * beat;
      });
      mirror.emissive.setHSL((time * 0.15) % 1, 0.8, 0.04 + 0.08 * beat);
    },
  };
}
