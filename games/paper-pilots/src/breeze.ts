import * as THREE from 'three';
import { FAN, isOn } from './office.ts';
import type { Air, Office } from './office.ts';
import { dice } from './shapes.ts';

/**
 * How you see the air: ribbons tied to the vents and fans, and dust blowing along in it. Orange goes up, blue pushes you along and
 * red's a shredder pulling you down. It all moves on the graphics card, so it's two draws, however much there is.
 */

const UP = new THREE.Color(0xffa03d);
const ALONG = new THREE.Color(0x4fd8ff);
const DOWN = new THREE.Color(0xff4a3d);
const colorOf = (a: Air) => (a.kind === 'shredder' ? DOWN : a.kind === 'fan' || a.kind === 'duct' ? ALONG : UP);
const wayOf = (a: Air): THREE.Vector3 => (a.kind === 'vent' || a.kind === 'hot' ? new THREE.Vector3(0, 1, 0) : a.kind === 'shredder' ? new THREE.Vector3(0, -1, 0) : new THREE.Vector3(Math.sin(a.yaw), 0, Math.cos(a.yaw)));

const RIBBON_VERTEX = `
attribute vec3 way;
attribute vec3 side;
attribute vec4 bit; // how far along it is, which edge, where in its wave it is, and how long it is
attribute vec3 tint;
attribute float cord; // the switch that works it, or -1
uniform float time;
uniform float power[CORDS];
varying vec3 vColor;
varying float vFar;
void main() {
  vec3 across = cross(way, side);
  float along = bit.x;
  // They hang limp when the fan's off.
  float on = cord < 0.0 ? 1.0 : power[int(cord)];
  float wave = sin(time * 7.0 + bit.z - along * 6.5) * along * 0.9;
  float sway = cos(time * 4.3 + bit.z * 1.7 - along * 4.0) * along * 0.7;
  float twist = sin(time * 3.0 + bit.z - along * 5.0) * 0.9;
  vec3 wide = side * cos(twist) + across * sin(twist);
  vec3 at = position + way * along * bit.w * (0.94 + 0.06 * sin(time * 5.0 + bit.z)) * (0.12 + 0.88 * on) + (side * wave + across * sway) * on - vec3(0.0, along * 2.2 * (1.0 - on), 0.0) + wide * bit.y * 0.24 * (1.0 - along * 0.35);
  vec4 seen = modelViewMatrix * vec4(at, 1.0);
  vFar = -seen.z;
  vColor = tint * (0.4 + 0.6 * on) * (0.75 + 0.35 * cos(twist + bit.y));
  gl_Position = projectionMatrix * seen;
}`;
const RIBBON_FRAGMENT = `
varying vec3 vColor;
varying float vFar;
uniform vec3 haze;
void main() {
  gl_FragColor = vec4(mix(vColor, haze, smoothstep(110.0, 250.0, vFar)), 1.0);
  #include <colorspace_fragment>
}`;

const DUST_VERTEX = `
attribute vec3 from;
attribute vec3 way;
attribute vec4 how; // how far it goes, how fast, where it starts, and how big it is
attribute vec3 tint;
attribute float cord;
uniform float time;
uniform float power[CORDS];
varying vec4 vColor;
void main() {
  float t = fract(how.z + time * how.y / how.x);
  vec3 at = from + way * t * how.x;
  at += vec3(sin(time * 1.7 + how.z * 40.0), cos(time * 1.3 + how.z * 70.0), sin(time * 1.1 + how.z * 20.0)) * 0.5;
  vec4 seen = modelViewMatrix * vec4(at, 1.0);
  vec3 dir = normalize((modelViewMatrix * vec4(way, 0.0)).xyz);
  vec3 wide = normalize(cross(dir, normalize(seen.xyz)) + vec3(0.0001));
  seen.xyz += dir * position.y * how.w * how.y * 0.16 + wide * position.x * how.w;
  float far = -seen.z;
  vColor = vec4(tint, smoothstep(0.0, 0.12, t) * smoothstep(1.0, 0.7, t) * smoothstep(170.0, 60.0, far) * smoothstep(5.0, 12.0, far) * 0.8 * (cord < 0.0 ? 1.0 : power[int(cord)]));
  gl_Position = projectionMatrix * seen;
}`;
const DUST_FRAGMENT = `
varying vec4 vColor;
void main() {
  gl_FragColor = vColor;
  #include <colorspace_fragment>
}`;

function ribbons({ air: AIR }: Office, haze: THREE.Color, power: number[]): THREE.Mesh {
  const lists = { position: [] as number[], way: [] as number[], side: [] as number[], bit: [] as number[], tint: [] as number[], cord: [] as number[] };
  const index: number[] = [];
  const random = dice(8);
  const STEPS = 9;
  const tie = (x: number, y: number, z: number, way: THREE.Vector3, long: number, color: THREE.Color, cord = -1) => {
    const side = new THREE.Vector3(Math.abs(way.y) > 0.5 ? 1 : 0, Math.abs(way.y) > 0.5 ? 0 : 1, 0);
    if (Math.abs(way.y) > 0.5) side.applyAxisAngle(way, random() * 6);
    const phase = random() * 6.28;
    const first = lists.position.length / 3;
    // Not all quite the same color, so you can tell them apart.
    const shade = color.clone().multiplyScalar(0.75 + random() * 0.45);
    for (let i = 0; i <= STEPS; i++) {
      for (const edge of [-1, 1]) {
        lists.position.push(x, y, z);
        lists.way.push(way.x, way.y, way.z);
        lists.side.push(side.x, side.y, side.z);
        lists.bit.push(i / STEPS, edge, phase, long);
        lists.tint.push(shade.r, shade.g, shade.b);
        lists.cord.push(cord);
      }
      if (i > 0) {
        const n = first + i * 2;
        index.push(n - 2, n - 1, n, n - 1, n + 1, n);
      }
    }
  };
  for (const a of AIR) {
    const [way, color] = [wayOf(a), colorOf(a)];
    if (a.kind === 'vent' || a.kind === 'hot') {
      const r = a.ceiling ? 8 : a.kind === 'hot' && a.y > 0 ? 2.6 : Math.min(4.5, a.radius * 0.55);
      const many = a.ceiling ? 12 : 8;
      for (let i = 0; i < many; i++) {
        const turn = (i / many) * Math.PI * 2 + 0.4;
        tie(a.x + Math.cos(turn) * r, a.kind === 'hot' ? a.y + 0.6 : 0.2, a.z + Math.sin(turn) * r, way, 4.5 + a.speed * 0.28 + random() * 1.5, color, a.cord);
      }
    } else if (a.kind === 'fan') {
      for (let i = 0; i < 8; i++) {
        const turn = (i / 8) * Math.PI * 2;
        const across = Math.cos(turn) * (FAN.radius - 0.4);
        tie(a.x + Math.cos(a.yaw) * across, a.y + Math.sin(turn) * (FAN.radius - 0.4), a.z - Math.sin(a.yaw) * across, way, 8 + random() * 2, color, a.cord);
      }
    } else if (a.kind === 'duct') {
      // Round the way in, streaming inside.
      for (let i = 0; i < 6; i++) {
        const across = (i % 2 ? 1 : -1) * (4.2 - (i % 3) * 0.2);
        const start = 14 + Math.floor(i / 2) * a.reach * 0.27;
        if (start > a.reach - 9) continue;
        tie(a.x + way.x * start + Math.cos(a.yaw) * across, a.y + (i % 3 - 1) * 3.4, a.z + way.z * start - Math.sin(a.yaw) * across, way, 7, color);
      }
    }
  }
  const shape = new THREE.BufferGeometry();
  for (const [name, list] of Object.entries(lists)) shape.setAttribute(name, new THREE.Float32BufferAttribute(list, name === 'bit' ? 4 : name === 'cord' ? 1 : 3));
  shape.setIndex(index);
  const mesh = new THREE.Mesh(shape, new THREE.ShaderMaterial({ vertexShader: RIBBON_VERTEX, fragmentShader: RIBBON_FRAGMENT, defines: { CORDS: power.length }, uniforms: { time: { value: 0 }, power: { value: power }, haze: { value: haze } }, side: THREE.DoubleSide }));
  mesh.frustumCulled = false;
  return mesh;
}

function dust({ air: AIR }: Office, each: number, power: number[]): THREE.Mesh {
  const random = dice(21);
  const lists = { from: [] as number[], way: [] as number[], how: [] as number[], tint: [] as number[], cord: [] as number[] };
  const specks: number[][] = [];
  for (const a of AIR) {
    const [way, color] = [wayOf(a), colorOf(a)];
    const upright = Math.abs(way.y) > 0.5;
    const many = Math.round(each * (a.kind === 'duct' ? 1.4 : 1));
    for (let i = 0; i < many; i++) {
      const turn = random() * Math.PI * 2;
      const r = Math.sqrt(random()) * a.radius * (a.kind === 'duct' ? 0.85 : 0.72);
      const [p, q] = [Math.cos(turn) * r, Math.sin(turn) * r];
      const from = upright ? [a.x + p, a.y + (way.y < 0 ? a.reach : 0.3), a.z + q] : [a.x + Math.cos(a.yaw) * p, a.y + q, a.z - Math.sin(a.yaw) * p];
      specks.push([...from, way.x, way.y, way.z, a.reach * 0.92, a.speed * (0.8 + random() * 0.4), random(), 0.07 + random() * 0.06, color.r, color.g, color.b, a.cord ?? -1]);
    }
  }
  // Shuffled, so drawing only some of them thins all of it out evenly.
  for (let i = specks.length - 1; i > 0; i--) {
    const k = Math.floor(random() * (i + 1));
    [specks[i], specks[k]] = [specks[k]!, specks[i]!];
  }
  for (const s of specks) {
    lists.from.push(...s.slice(0, 3));
    lists.way.push(...s.slice(3, 6));
    lists.how.push(...s.slice(6, 10));
    lists.tint.push(...s.slice(10, 13));
    lists.cord.push(s[13]!);
  }
  const shape = new THREE.InstancedBufferGeometry();
  shape.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
  shape.setIndex([0, 1, 2, 0, 2, 3]);
  for (const [name, list] of Object.entries(lists)) shape.setAttribute(name, new THREE.InstancedBufferAttribute(new Float32Array(list), name === 'how' ? 4 : name === 'cord' ? 1 : 3));
  shape.instanceCount = specks.length;
  const mesh = new THREE.Mesh(shape, new THREE.ShaderMaterial({ vertexShader: DUST_VERTEX, fragmentShader: DUST_FRAGMENT, defines: { CORDS: power.length }, uniforms: { time: { value: 0 }, power: { value: power } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }));
  mesh.frustumCulled = false;
  mesh.renderOrder = 5;
  return mesh;
}

/** The fans' heads, all one draw, and their blades, all another. */
function fans({ air: AIR }: Office) {
  const spots = AIR.filter((a) => a.kind === 'fan');
  const cage = new THREE.TorusGeometry(FAN.radius, 0.28, 6, 20);
  const heads = new THREE.InstancedMesh(cage, new THREE.MeshBasicMaterial({ color: 0x9fc4e8 }), spots.length);
  const outline = new THREE.Shape();
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2;
    const p = (r: number, t: number): [number, number] => [Math.cos(a + t) * r, Math.sin(a + t) * r];
    outline.moveTo(...p(0.5, 0));
    outline.lineTo(...p(FAN.radius - 0.5, 0));
    outline.lineTo(...p(FAN.radius - 0.5, 0.75));
    outline.lineTo(...p(0.5, 0.9));
  }
  const blades = new THREE.InstancedMesh(new THREE.ShapeGeometry(outline), new THREE.MeshBasicMaterial({ color: 0x4f86c6, side: THREE.DoubleSide, transparent: true, opacity: 0.75 }), spots.length);
  const pose = new THREE.Object3D();
  const place = (a: Air) => {
    pose.position.set(a.x - Math.sin(a.yaw) * FAN.back * 0.4, a.y, a.z - Math.cos(a.yaw) * FAN.back * 0.4);
    pose.rotation.set(0, a.yaw, 0);
    pose.updateMatrix();
  };
  spots.forEach((a, i) => {
    place(a);
    heads.setMatrixAt(i, pose.matrix);
  });
  heads.frustumCulled = blades.frustumCulled = false;
  const turned = spots.map((_, i) => i);
  // The boss's ceiling fan, on a pole.
  const big = AIR.find((a) => a.ceiling)!;
  const parts = [0, 1, 2, 3, 4].map((i) => new THREE.BoxGeometry(2.6, 0.2, 10).translate(0, 0, 6.6).rotateY((i / 5) * Math.PI * 2));
  const ceiling = new THREE.Group();
  const wood = new THREE.MeshBasicMaterial({ color: 0x8a5a3a });
  const brass = new THREE.MeshBasicMaterial({ color: 0xd8a850 });
  for (const shape of parts) ceiling.add(new THREE.Mesh(shape, wood));
  ceiling.add(new THREE.Mesh(new THREE.CylinderGeometry(2, 1.4, 1.4, 14), brass), new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 4, 8).translate(0, 2, 0), brass));
  ceiling.position.set(big.x, 28.4, big.z);
  return {
    heads, blades, ceiling,
    update(dt: number, power: readonly number[]) {
      spots.forEach((a, i) => {
        place(a);
        turned[i]! += dt * 11 * (a.cord === undefined ? 1 : power[a.cord]!);
        pose.rotateZ(turned[i]!);
        pose.updateMatrix();
        blades.setMatrixAt(i, pose.matrix);
      });
      blades.instanceMatrix.needsUpdate = true;
      ceiling.rotation.y += dt * 4 * power[big.cord!]!;
    },
  };
}

/** `each` is how many specks of dust each bit of air has. */
export function createBreeze(office: Office, each: number, haze: THREE.ColorRepresentation) {
  const { switches: SWITCHES } = office;
  const group = new THREE.Group();
  /** How hard each fan with a switch is blowing, 0 to 1: they take a moment to speed up and slow down. */
  const power = SWITCHES.map((s) => (isOn(s.fan, 0) ? 1 : 0));
  const [streamers, specks, spinning] = [ribbons(office, new THREE.Color(haze), power), dust(office, each, power), fans(office)];
  group.add(streamers, specks, spinning.heads, spinning.blades, spinning.ceiling);
  const shape = specks.geometry as THREE.InstancedBufferGeometry;
  return {
    group,
    /** `flips` is which switches have been flown through. */
    update(time: number, dt: number, flips: number) {
      SWITCHES.forEach((s, i) => { power[i]! += ((isOn(s.fan, flips) ? 1 : 0) - power[i]!) * (1 - Math.exp(-dt * 5)); });
      for (const mesh of [streamers, specks]) (mesh.material as THREE.ShaderMaterial).uniforms.time!.value = time;
      spinning.update(dt, power);
    },
    fewer() { shape.instanceCount = Math.ceil(shape.instanceCount / 2.5); },
  };
}
