import * as THREE from 'three';
import type { Drawing, DrawnPlane, Look } from '@lobster/dogfight/client';
import { boneShape, bubbleShape, cloudShape, confettiShape, duckShape, featherShape, islandShape, parachuteShape, planeShape, propellerShape, puffShape, suds, thingsShape } from './models.ts';
import { rounded } from './shapes.ts';
import { createBubblePaint, createOutline, createPaint, createSeaPaint, createSky, INK } from './paint.ts';

/** How Dogfight Club looks: sunny, round and friendly. */

const MOST_PLANES = 8;
/** Enough for everyone shooting at once. */
const MOST_BONES = 80;
/** Everyone launching all they have, and some back again. */
const MOST_DUCKS = 24;
const WHITE = new THREE.Color('#ffffff');

/** Where the clouds are, and how big. They're only to look at, and planes fly right through them. */
const CLOUDS: readonly (readonly [x: number, y: number, z: number, size: number, turn: number])[] = [
  [-60, 118, 60, 2, 0.3], [110, 140, -90, 2.6, 1.4], [-180, 150, -20, 2.8, 2.2], [230, 125, 60, 2.2, 0.8], [30, 155, -230, 3, 2.9], [-260, 130, 210, 2.6, 1.9],
  [150, 150, 330, 3, 0.1], [-120, 125, 380, 2.4, 2.5], [330, 150, -210, 3, 1.1], [-340, 145, -260, 3.2, 0.5], [-20, 72, 215, 1.3, 1.7], [260, 62, 20, 1.3, 2.4],
  [-240, 70, -200, 1.4, 0.9], [60, 80, -95, 1.1, 2.1],
  // Out past where anybody can go.
  [700, 130, 260, 6, 0.4], [-640, 150, 420, 6.5, 2], [-760, 120, -260, 6, 1.2], [420, 160, -720, 7, 2.7], [-260, 130, -800, 6, 0.2], [220, 150, 820, 7, 1.5],
];

const CONFETTI = ['#ff5a4f', '#ffd23f', '#3ecf5a', '#2f9bff', '#ff7ac6', '#ffffff'].map((c) => new THREE.Color(c));

/** A bit of confetti, and how it's tumbling. */
interface Bit { at: THREE.Vector3; v: THREE.Vector3; turn: THREE.Euler; spin: number; age: number; lasts: number; color: THREE.Color }

/** A bubble floating up. */
interface Sud { at: THREE.Vector3; v: THREE.Vector3; age: number; lasts: number; size: number }

const FEATHERS = ['#ffd21f', '#ffffff', '#ffe88a'].map((c) => new THREE.Color(c));

interface Puff { x: number; y: number; z: number; vy: number; age: number; lasts: number; size: number }

/** Many copies of one shape, filled again every frame. */
function copies(shape: THREE.BufferGeometry, paint: THREE.Material, most: number): THREE.InstancedMesh {
  const mesh = new THREE.InstancedMesh(shape, paint, most);
  mesh.frustumCulled = false;
  mesh.count = 0;
  // Sets up the colors before the first draw, so the material is only built once.
  mesh.setColorAt(0, WHITE);
  return mesh;
}

export const look: Look = {
  colors: { ink: INK, panel: '#ffffff', boost: '#ff8a2a', banner: '#ffd23f', health: '#3ecf5a', heat: '#ff5a4f' },
  words: { missile: 'Duck', missiles: 'Ducks' },
  create(scene, modest): Drawing {
    const paint = createPaint();
    const outline = createOutline();
    const sea = new THREE.Mesh(new THREE.CircleGeometry(2200, 48).rotateX(-Math.PI / 2), createSeaPaint());
    const planeShapes = planeShape();
    const bodies = copies(planeShapes, paint, MOST_PLANES);
    const edges = copies(rounded(planeShapes), outline, MOST_PLANES);
    const propellers = copies(propellerShape(), paint, MOST_PLANES);
    const chuteShape = parachuteShape();
    const chutes = copies(chuteShape, paint, MOST_PLANES);
    const chuteEdges = copies(rounded(chuteShape), outline, MOST_PLANES);
    const bubbles = copies(bubbleShape(), createBubblePaint(), MOST_PLANES);
    bubbles.renderOrder = 1;
    const duck = duckShape();
    const ducks = copies(duck, paint, MOST_DUCKS);
    const duckEdges = copies(rounded(duck), outline, MOST_DUCKS);
    const mostFeathers = modest ? 40 : 90;
    const feathers = copies(featherShape(), paint, mostFeathers);
    const mostSuds = modest ? 24 : 50;
    const foam = copies(suds(), bubbles.material as THREE.Material, mostSuds);
    foam.renderOrder = 1;
    const bone = boneShape();
    const bones = copies(bone, paint, MOST_BONES);
    const boneEdges = copies(rounded(bone), outline, MOST_BONES);
    const mostBits = modest ? 90 : 180;
    const confetti = copies(confettiShape(), paint, mostBits);
    const most = modest ? 60 : 120;
    const puffMesh = copies(puffShape(), paint, most);
    const clouds = copies(cloudShape(), paint, CLOUDS.length);
    const m = new THREE.Matrix4();
    const turned = new THREE.Matrix4();
    const spot = new THREE.Vector3();
    CLOUDS.forEach(([x, y, z, size, turn], i) => clouds.setMatrixAt(i, m.makeRotationY(turn).scale(spot.setScalar(size)).setPosition(x, y, z)));
    clouds.count = CLOUDS.length;
    scene.add(createSky(), sea, new THREE.Mesh(islandShape(), paint), new THREE.Mesh(thingsShape(), paint), clouds, bodies, edges, propellers, chutes, chuteEdges, bubbles, bones, boneEdges, ducks, duckEdges, feathers, foam, confetti, puffMesh);

    let puffs: Puff[] = [];
    let bits: Bit[] = [];
    let plumes: Bit[] = [];
    let floats: Sud[] = [];
    /** Where each puppy under a parachute is. */
    const floating = new Map<string, THREE.Vector3>();
    const way = new THREE.Vector3();
    const ahead = new THREE.Vector3(0, 0, 1);
    const facing = new THREE.Quaternion();
    const tumble = new THREE.Quaternion();
    const turning = new THREE.Euler();
    const one = new THREE.Vector3(1, 1, 1);
    /** Puffs owed by each plane that's boosting, and each duck. */
    const owed = new Map<string | number, number>();
    const puff = (p: Puff) => {
      if (puffs.length < most) puffs.push(p);
    };
    /** Somewhere on a plane, in the world. */
    const on = (d: DrawnPlane, x: number, y: number, z: number) => spot.set(x, y, z).applyMatrix4(d.at);
    const some = (size: number) => (Math.random() - 0.5) * size;
    /** A ring of puffs, for popping in and out. */
    const pop = (x: number, y: number, z: number, many: number, wide: number) => {
      for (let i = 0; i < many; i++) puff({ x: x + some(wide), y: y + some(wide * 0.6), z: z + some(wide), vy: 0.8, age: 0, lasts: 0.4 + Math.random() * 0.3, size: 0.9 + Math.random() * 0.6 });
    };

    /** Flutters some bits down and draws them. Returns the ones still going. */
    const flutter = (all: Bit[], mesh: THREE.InstancedMesh, { drag, fall, dt }: { drag: number; fall: number; dt: number }, clear: (at: THREE.Vector3) => number): Bit[] => {
      const left = all.filter((b) => (b.age += dt) < b.lasts);
      left.forEach((b, i) => {
        b.v.multiplyScalar(Math.exp(-drag * dt));
        b.v.y -= fall * dt;
        b.at.addScaledVector(b.v, dt);
        b.turn.x += b.spin * dt;
        b.turn.y += b.spin * 0.6 * dt;
        const size = clear(b.at) * Math.min(1, (1 - b.age / b.lasts) * 3);
        mesh.setMatrixAt(i, m.compose(b.at, facing.setFromEuler(b.turn), way.setScalar(size)));
        mesh.setColorAt(i, b.color);
      });
      mesh.count = left.length;
      mesh.instanceColor!.needsUpdate = true;
      return left;
    };
    const fling = (x: number, y: number, z: number, speed: number) => ({
      at: new THREE.Vector3(x + some(3), y + some(2), z + some(3)), v: new THREE.Vector3(some(1), some(1) + 0.25, some(1)).normalize().multiplyScalar(speed),
      turn: new THREE.Euler(some(6), some(6), some(6)), age: 0,
    });

    return {
      draw({ planes: everyone, shots, missiles, camera, dt, time }) {
        const planes = everyone.filter((d) => d.plane.out === 0);
        /** Puffs and confetti are small near the camera, so they never hide what's ahead. */
        const clear = (at: THREE.Vector3) => Math.min(1, Math.max(0, camera.position.distanceTo(at) - 7) / 12);
        (sea.material.uniforms.time as { value: number }).value = time;
        bodies.count = edges.count = propellers.count = Math.min(planes.length, MOST_PLANES);
        planes.slice(0, MOST_PLANES).forEach((d, i) => {
          bodies.setMatrixAt(i, d.at);
          bodies.setColorAt(i, d.color);
          edges.setMatrixAt(i, d.at);
          propellers.setMatrixAt(i, turned.makeRotationZ(time * 9 + i).setPosition(0, 0, 2.5).premultiply(d.at));
          if (!d.plane.boosting) return;
          // White puffs from under the tail.
          let n = (owed.get(d.id) ?? 0) + dt * 26;
          for (; n >= 1; n--) {
            const { x, y, z } = on(d, some(0.5), some(0.4), -3.4);
            puff({ x, y, z, vy: 0.6, age: 0, lasts: 0.7, size: 0.75 });
          }
          owed.set(d.id, n);
        });
        for (const mesh of [bodies, edges, propellers]) mesh.instanceMatrix.needsUpdate = true;
        bodies.instanceColor!.needsUpdate = true;

        // --- Puppies under parachutes, swinging a little ---
        const down = everyone.filter((d) => d.plane.out > 0).slice(0, MOST_PLANES);
        down.forEach((d, i) => {
          const { x, y, z, yaw } = d.plane;
          floating.set(d.id, (floating.get(d.id) ?? new THREE.Vector3()).set(x, y, z));
          m.makeRotationFromEuler(turning.set(Math.sin(time * 1.3 + i) * 0.1, yaw + Math.PI + Math.sin(time * 0.5) * 0.5, Math.sin(time * 1.7 + i) * 0.16, 'YXZ')).setPosition(x, y - 2, z);
          chutes.setMatrixAt(i, m);
          chutes.setColorAt(i, d.color);
          chuteEdges.setMatrixAt(i, m);
        });
        chutes.count = chuteEdges.count = down.length;
        chutes.instanceColor!.needsUpdate = true;

        // --- Bubbles round anybody who can't be hurt yet ---
        const safe = planes.filter((d) => d.plane.safe > 0).slice(0, MOST_PLANES);
        // It shrinks away at the end.
        safe.forEach((d, i) => bubbles.setMatrixAt(i, turned.makeScale(1, 1, 1).multiplyScalar(Math.min(1, d.plane.safe * 4)).setPosition(0, 0.3, 0).premultiply(d.at)));
        bubbles.count = safe.length;

        // --- Bones, spinning end over end ---
        bones.count = boneEdges.count = Math.min(shots.length, MOST_BONES);
        shots.slice(0, MOST_BONES).forEach((s, i) => {
          facing.setFromUnitVectors(ahead, way.set(...s.way)).multiply(tumble.setFromEuler(turning.set(s.age * 11 + s.key, 0, s.key * 2.4, 'ZXY')));
          // Small as they leave, and a bit bigger far off, so they can be seen.
          const size = Math.min(1, 0.4 + s.age * 8) * (1 + Math.min(1, camera.position.distanceTo(spot.set(...s.spot)) / 150));
          m.compose(spot, facing, one).scale(way.setScalar(size));
          bones.setMatrixAt(i, m);
          boneEdges.setMatrixAt(i, m);
        });

        // --- Confetti, fluttering down ---
        bits = flutter(bits, confetti, { drag: 2.2, fall: 9, dt }, clear);

        // --- Ducks, and the feathers and bubbles they pop into ---
        ducks.count = duckEdges.count = Math.min(missiles.length, MOST_DUCKS);
        for (const key of owed.keys()) if (typeof key === 'number' && !missiles.some((d) => d.key === key)) owed.delete(key);
        missiles.slice(0, MOST_DUCKS).forEach((d, i) => {
          const far = camera.position.distanceTo(spot.set(...d.spot));
          // It wags as it goes, and tumbles over once it's lost whoever it was after.
          turning.set(d.lost ? d.age * 7 : 0, 0, Math.sin(d.age * 5 + d.key) * 0.2, 'YXZ');
          way.set(...d.way).normalize();
          const yaw = Math.atan2(way.x, way.z);
          facing.setFromEuler(new THREE.Euler(-Math.asin(way.y), yaw, 0, 'YXZ')).multiply(tumble.setFromEuler(turning));
          // Small as it leaves and right by the camera, and bigger far off.
          const size = Math.min(1, 0.35 + d.age * 2.5) * Math.min(1, Math.max(0.05, (far - 3) / 7)) * (1 + Math.min(1, far / 160));
          m.compose(spot, facing, one).scale(way.setScalar(size));
          ducks.setMatrixAt(i, m);
          ducks.setColorAt(i, d.color);
          duckEdges.setMatrixAt(i, m);
          let n = (owed.get(d.key) ?? 0) + dt * (modest ? 9 : 18);
          for (; n >= 1; n--) puff({ x: d.spot[0] - d.way[0] * 3, y: d.spot[1] - d.way[1] * 3, z: d.spot[2] - d.way[2] * 3, vy: 0.3, age: 0, lasts: 0.8, size: 0.6 });
          owed.set(d.key, n);
        });
        ducks.instanceColor!.needsUpdate = true;
        plumes = flutter(plumes, feathers, { drag: 3, fall: 5, dt }, clear);
        floats = floats.filter((f) => (f.age += dt) < f.lasts);
        floats.forEach((f, i) => {
          f.v.multiplyScalar(Math.exp(-2.5 * dt));
          f.v.y += 5 * dt;
          f.at.addScaledVector(f.v, dt);
          const size = f.size * clear(f.at) * Math.min(1, f.age * 6, (1 - f.age / f.lasts) * 6);
          foam.setMatrixAt(i, m.makeScale(size, size, size).setPosition(f.at));
        });
        foam.count = floats.length;
        for (const mesh of [chutes, chuteEdges, bubbles, bones, boneEdges, ducks, duckEdges, feathers, foam, confetti]) {
          mesh.visible = mesh.count > 0;
          mesh.instanceMatrix.needsUpdate = true;
        }

        puffs = puffs.filter((p) => (p.age += dt) < p.lasts);
        puffs.forEach((p, i) => {
          p.y += p.vy * dt;
          p.vy -= (p.vy > 1 ? 14 : 0) * dt;
          const t = p.age / p.lasts;
          // Grows quickly, then shrinks away.
          const size = clear(spot.set(p.x, p.y, p.z)) * p.size * Math.min(1, t * 5 + 0.3) * (1 - t * t);
          puffMesh.setMatrixAt(i, m.makeScale(size, size, size).setPosition(p.x, p.y, p.z));
        });
        puffMesh.count = puffs.length;
        puffMesh.visible = puffs.length > 0;
        puffMesh.instanceMatrix.needsUpdate = true;
      },
      show(event) {
        if (event.what === 'shot' || event.what === 'launch') return;
        if (event.what === 'pop') {
          // Feathers and bubbles, and more of them if it hit.
          const [x, y, z] = event.spot;
          const many = (event.hit ? 22 : 12) * (modest ? 0.5 : 1);
          for (let i = 0; i < many && plumes.length < mostFeathers; i++) plumes.push({ ...fling(x, y, z, 6 + Math.random() * 16), spin: some(5), lasts: 1.6 + Math.random() * 1.2, color: FEATHERS[i % FEATHERS.length]! });
          for (let i = 0; i < many * 0.6 && floats.length < mostSuds; i++) {
            const { at, v } = fling(x, y, z, 4 + Math.random() * 12);
            floats.push({ at, v, age: 0, lasts: 1.2 + Math.random() * 1.2, size: 0.4 + Math.random() * 0.8 });
          }
          return pop(x, y, z, event.hit ? 6 : 3, 2.5);
        }
        const { plane } = event;
        const { x, y, z } = plane.plane;
        if (event.what === 'hit') return pop(...event.spot, 2, 1.4);
        if (event.what === 'down') {
          // The plane bursts into confetti, with plenty in its own color.
          pop(x, y, z, 10, 4);
          for (let i = 0; i < (modest ? 28 : 50) && bits.length < mostBits; i++) {
            bits.push({ ...fling(x, y, z, 8 + Math.random() * 22), spin: some(9), lasts: 1.8 + Math.random() * 1.4, color: i % 3 === 0 ? plane.color : CONFETTI[i % CONFETTI.length]! });
          }
          return;
        }
        if (event.what === 'back') {
          // The parachute pops, and there's a new plane.
          const was = floating.get(plane.id);
          if (was) pop(was.x, was.y, was.z, 8, 4);
          floating.delete(plane.id);
          return pop(x, y, z, 8, 7);
        }
        const { hard } = event;
        // Spray off the sea, dust off anything else.
        const many = Math.min(12, 4 + hard / 4);
        for (let i = 0; i < many; i++) {
          const { x, y, z } = on(plane, some(4), -0.8, some(3));
          puff({ x, y, z, vy: 3 + Math.random() * 5, age: 0, lasts: 0.5 + Math.random() * 0.4, size: 0.6 + Math.random() * 0.5 });
        }
      },
    };
  },
};
