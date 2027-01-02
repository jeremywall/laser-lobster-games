import * as THREE from 'three';
import type { Drawing, DrawnPlane, Look } from '@lobster/dogfight/client';
import { jetGlow, pushed } from './glow.ts';
import { Ribbon, Ribbons, Sparks } from './lights.ts';
import type { RibbonLook } from './lights.ts';
import { arrowheadShape, cityShape, jetShape, PIECES, shieldShape, TIPS } from './models.ts';
import { createCityPaint, createEdgePaint, createGroundPaint, createJetPaint, createShieldPaint, createSky } from './paint.ts';
import { rounded } from './shapes.ts';
import './style.css';

/** How Neon Aces looks: a dark night where everything that flies glows in its player's color. */

const MOST_JETS = 8;
/** Enough for everyone shooting at once. */
const MOST_BOLTS = 90;
/** Everyone launching all they have, and some back again. */
const MOST_MISSILES = 24;
/** A few jets in pieces at once. */
const MOST_PIECES = 6;
const WHITE = new THREE.Color('#ffffff');
/** How long a bolt is. */
const BOLT = 5.5;
/** How long a jet's pieces tumble for, which is as long as somebody's out. */
const PIECE_SECONDS = 3;

const TIP_TRAIL: RibbonLook = { wide: 0.13, lasts: 0.9, alpha: 1, rim: false, clear: 2 };
const MISSILE_TRAIL: RibbonLook = { wide: 0.5, lasts: 1.1, alpha: 0.95, rim: true, clear: 4 };

interface Spark { at: THREE.Vector3; v: THREE.Vector3; age: number; lasts: number; color: THREE.Color; wide: number; fall: number }

/** One of a jet's pieces, tumbling away. `id` is whose it was. */
interface Piece { id: string; kind: number; at: THREE.Vector3; v: THREE.Vector3; turn: THREE.Quaternion; spin: THREE.Vector3; fast: number; age: number; color: THREE.Color }

/** Many copies of one shape that glow, filled again every frame. */
class Copies {
  readonly mesh: THREE.InstancedMesh;
  private glow: THREE.InstancedBufferAttribute;
  private push: THREE.InstancedBufferAttribute;
  private most: number;

  constructor(shape: THREE.BufferGeometry, paint: THREE.Material, most: number) {
    this.most = most;
    this.mesh = new THREE.InstancedMesh(shape, paint, most);
    this.mesh.frustumCulled = false;
    this.mesh.count = 0;
    // Sets up the colors before the first draw, so the material is only built once.
    this.mesh.setColorAt(0, WHITE);
    this.glow = new THREE.InstancedBufferAttribute(new Float32Array(most), 1);
    this.push = new THREE.InstancedBufferAttribute(new Float32Array(most), 1);
    shape.setAttribute('glow', this.glow);
    shape.setAttribute('push', this.push);
  }

  clear(): void {
    this.mesh.count = 0;
  }

  add(at: THREE.Matrix4, color: THREE.Color, glow = 1, push = 1): void {
    const i = this.mesh.count;
    if (i >= this.most) return;
    this.mesh.count++;
    this.mesh.setMatrixAt(i, at);
    this.mesh.setColorAt(i, color);
    this.glow.setX(i, glow);
    this.push.setX(i, push);
  }

  done(): void {
    this.mesh.visible = this.mesh.count > 0;
    for (const a of [this.mesh.instanceMatrix, this.mesh.instanceColor!, this.glow, this.push]) a.needsUpdate = true;
  }
}

export const look: Look = {
  skin: 'neon-aces',
  colors: { ink: '#dff4ff', panel: '#140a38', boost: '#1f86dd', banner: '#ffe45c', health: '#3fdc86', heat: '#f04a45' },
  words: { missile: 'Missile', missiles: 'Missiles' },
  create(scene, modest): Drawing {
    const jetPaint = createJetPaint();
    const edgePaint = createEdgePaint();
    const jet = jetShape();
    const jets = new Copies(jet, jetPaint, MOST_JETS);
    const jetEdges = new Copies(rounded(jet), edgePaint, MOST_JETS);
    const arrowhead = arrowheadShape();
    const missileMesh = new Copies(arrowhead, jetPaint, MOST_MISSILES);
    const missileEdges = new Copies(rounded(arrowhead), edgePaint, MOST_MISSILES);
    const shields = new Copies(shieldShape(), createShieldPaint(), MOST_JETS);
    shields.mesh.renderOrder = 3;
    const pieceMeshes = PIECES.map((p) => new Copies(p.shape(), jetPaint, MOST_PIECES));
    const mostSparks = modest ? 90 : 220;
    const lights = new Sparks(MOST_BOLTS + mostSparks + MOST_JETS + MOST_MISSILES * 2);
    const ribbons = new Ribbons(MOST_JETS * TIPS.length + MOST_MISSILES + 12);
    const ground = new THREE.Mesh(new THREE.CircleGeometry(1400, 48).rotateX(-Math.PI / 2), createGroundPaint());
    const all = [jets, jetEdges, missileMesh, missileEdges, shields, ...pieceMeshes];
    scene.add(createSky(), new THREE.Mesh(cityShape(), createCityPaint()), ground, ...all.map((c) => c.mesh), ribbons.mesh, lights.mesh);

    let sparks: Spark[] = [];
    let pieces: Piece[] = [];
    /** Where the engine has what's left of each jet, drifting down. The camera watches it, so its pieces go along with it. */
    const wrecks = new Map<string, THREE.Vector3>();
    /** Each jet's two trails, each missile's, and ones that are fading with nothing ahead of them. */
    const tips = new Map<string, Ribbon[]>();
    const tails = new Map<number, Ribbon>();
    let fading: Ribbon[] = [];
    /** How long each jet's flames are, eased. */
    const pushes = new Map<string, number>();

    const m = new THREE.Matrix4();
    const turned = new THREE.Matrix4();
    const spot = new THREE.Vector3();
    const way = new THREE.Vector3();
    const size = new THREE.Vector3();
    const facing = new THREE.Quaternion();
    const tumble = new THREE.Quaternion();
    const turning = new THREE.Euler();
    const ahead = new THREE.Vector3(0, 0, 1);
    /** Where the camera is, for turning rings of sparks to face it. */
    const eye = new THREE.Vector3();
    const some = (wide: number) => (Math.random() - 0.5) * wide;
    const spark = (s: Omit<Spark, 'age'>) => {
      if (sparks.length < mostSparks) sparks.push({ ...s, age: 0 });
    };
    /** Sparks that fly out every way. */
    const scatter = (at: readonly [number, number, number], color: THREE.Color, many: number, fast: number, lasts: number, fall = 8) => {
      for (let i = 0; i < many; i++) {
        way.set(some(1), some(1), some(1)).normalize().multiplyScalar(fast * (0.5 + Math.random() * 0.7));
        spark({ at: new THREE.Vector3(...at), v: way.clone(), lasts: lasts * (0.6 + Math.random() * 0.6), color, wide: 0.1, fall });
      }
    };
    /** Sparks that fly out in a ring that faces you. */
    const burst = (at: readonly [number, number, number], color: THREE.Color, many: number, fast: number, lasts: number) => {
      const out = new THREE.Vector3(...at).sub(eye).normalize();
      const side = new THREE.Vector3(0, 1, 0).cross(out).normalize();
      const up = out.clone().cross(side);
      for (let i = 0; i < many; i++) {
        const a = (i / many) * Math.PI * 2;
        const v = side.clone().multiplyScalar(Math.cos(a) * fast).addScaledVector(up, Math.sin(a) * fast);
        spark({ at: new THREE.Vector3(...at).addScaledVector(v, 1.5 / fast), v, lasts, color, wide: 0.2, fall: 0 });
      }
    };
    const leave = (d: string) => {
      fading.push(...(tips.get(d) ?? []));
      tips.delete(d);
      pushes.delete(d);
    };

    return {
      draw({ planes, shots, missiles, camera, dt, time }) {
        eye.copy(camera.position);
        for (const c of all) c.clear();

        // --- Jets, with their flames and trails ---
        for (const d of planes) {
          if (d.plane.out > 0) continue;
          const glow = jetGlow(d.plane.health, time, d.id);
          const push = pushed(pushes.get(d.id) ?? 1, d.plane, dt);
          pushes.set(d.id, push);
          jets.add(d.at, d.color, glow, push);
          jetEdges.add(d.at, d.color);
          const trails = tips.get(d.id) ?? TIPS.map(() => new Ribbon(d.color, TIP_TRAIL));
          tips.set(d.id, trails);
          trails.forEach((r, i) => {
            const { x, y, z } = spot.set(...TIPS[i]!).applyMatrix4(d.at);
            r.to(x, y, z);
            r.alpha = Math.min(1, 0.55 + push * 0.3) * glow;
          });
          if (!modest) {
            // Brighter far off, where it helps to find them.
            const far = Math.min(1, eye.distanceTo(spot.set(d.plane.x, d.plane.y, d.plane.z)) / 150);
            lights.put('halo', [spot.x, spot.y, spot.z], [spot.x, spot.y, spot.z], d.color, 4.6 + far * 2, (0.16 + 0.34 * far) * glow);
          }
          // It shrinks away at the end, and turns slowly.
          if (d.plane.safe > 0) shields.add(turned.makeRotationY(time * 0.4).scale(size.setScalar(Math.min(1, d.plane.safe * 4))).premultiply(d.at), d.color);
        }
        for (const id of tips.keys()) if (!planes.some((d) => d.id === id && d.plane.out === 0)) leave(id);

        // --- What's left of the ones who were shot down ---
        pieces = pieces.filter((p) => (p.age += dt) < PIECE_SECONDS);
        for (const [id, was] of wrecks) {
          const now = planes.find((d) => d.id === id && d.plane.out > 0)?.plane;
          if (!now) {
            wrecks.delete(id);
            continue;
          }
          spot.set(now.x, now.y, now.z).sub(was);
          was.add(spot);
          for (const p of pieces) if (p.id === id) p.at.add(spot);
        }
        for (const p of pieces) {
          p.v.multiplyScalar(Math.exp(-0.9 * dt));
          p.at.addScaledVector(p.v, dt);
          p.turn.premultiply(tumble.setFromAxisAngle(p.spin, p.fast * dt));
          const left = 1 - p.age / PIECE_SECONDS;
          const near = Math.min(1, Math.max(0.05, (eye.distanceTo(p.at) - 4) / 6));
          pieceMeshes[p.kind]!.add(m.compose(p.at, p.turn, size.setScalar(near * Math.min(1, left * 4))), p.color, Math.min(1, left * 2.2));
        }

        // --- Missiles, and their ribbons ---
        for (const [key, ribbon] of tails) {
          if (missiles.some((s) => s.key === key)) continue;
          fading.push(ribbon);
          tails.delete(key);
        }
        for (const s of missiles.slice(0, MOST_MISSILES)) {
          const far = eye.distanceTo(spot.set(...s.spot));
          way.set(...s.way).normalize();
          facing.setFromUnitVectors(ahead, way);
          // It turns slowly as it goes, and tumbles over once it's lost whoever it was after.
          facing.multiply(tumble.setFromEuler(turning.set(s.lost ? s.age * 7 : 0, 0, s.age * 1.5 + s.key)));
          // Small as it leaves and right by the camera, and bigger far off.
          const big = Math.min(1, 0.35 + s.age * 2.5) * Math.min(1, Math.max(0.05, (far - 3) / 7)) * (1 + Math.min(1, far / 160));
          m.compose(spot, facing, size.setScalar(big));
          missileMesh.add(m, s.color, s.lost ? 0.4 : 1);
          missileEdges.add(m, s.color);
          if (!modest) lights.put('halo', s.spot, s.spot, s.color, 4 * big, s.lost ? 0 : 0.35);
          const tail = tails.get(s.key) ?? new Ribbon(s.color, MISSILE_TRAIL);
          tails.set(s.key, tail);
          tail.alpha = s.lost ? 0.35 : 1;
          tail.to(s.spot[0] - way.x * 1.6 * big, s.spot[1] - way.y * 1.6 * big, s.spot[2] - way.z * 1.6 * big);
        }

        // --- Ribbons ---
        fading = fading.filter((r) => r.fade(dt));
        for (const r of [...tips.values()].flat()) r.fade(dt);
        for (const r of tails.values()) r.fade(dt);
        ribbons.draw([...[...tips.values()].flat(), ...tails.values(), ...fading]);

        // --- Bolts: short as they leave, and a bit fatter far off, so they can be seen ---
        for (const s of shots.slice(0, MOST_BOLTS)) {
          const far = eye.distanceTo(spot.set(...s.spot));
          const long = Math.min(BOLT, 1 + s.age * 60) / 2;
          const [x, y, z] = s.spot;
          const [dx, dy, dz] = s.way;
          lights.put('bolt', [x - dx * long, y - dy * long, z - dz * long], [x + dx * long, y + dy * long, z + dz * long], s.color, 0.26 * (1 + Math.min(1.2, far / 120)), 1);
        }

        // --- Sparks ---
        sparks = sparks.filter((s) => (s.age += dt) < s.lasts);
        for (const s of sparks) {
          s.v.multiplyScalar(Math.exp(-1.6 * dt));
          s.v.y -= s.fall * dt;
          s.at.addScaledVector(s.v, dt);
          const left = 1 - s.age / s.lasts;
          // Dimmer right by the camera, so they never hide what's ahead.
          const clear = Math.min(1, Math.max(0, eye.distanceTo(s.at) - 6) / 10);
          const { x, y, z } = s.at;
          lights.put('spark', [x - s.v.x * 0.07, y - s.v.y * 0.07, z - s.v.z * 0.07], [x, y, z], s.color, s.wide, Math.min(1, left * 2) * clear);
        }
        lights.draw();
        for (const c of all) c.done();
      },
      show(event) {
        if (event.what === 'shot') return;
        if (event.what === 'pop') {
          burst(event.spot, event.color, (event.hit ? 30 : 18) * (modest ? 0.6 : 1), event.hit ? 20 : 11, event.hit ? 0.9 : 0.7);
          if (event.hit) scatter(event.spot, event.color, modest ? 6 : 14, 14, 0.9);
          return;
        }
        const { plane: d } = event;
        const { x, y, z } = d.plane;
        if (event.what === 'hit') return scatter(event.spot, d.color, modest ? 2 : 4, 10, 0.45);
        if (event.what === 'down') return breakUp(d);
        if (event.what === 'back') {
          // Nothing trails from where the last one was.
          leave(d.id);
          return burst([x, y, z], d.color, modest ? 12 : 20, 9, 0.8);
        }
        // Sparks from under it as it leaves, or from where it skims something.
        spot.set(0, -0.8, event.what === 'launch' ? 2 : 0).applyMatrix4(d.at);
        scatter([spot.x, spot.y, spot.z], d.color, event.what === 'launch' ? 4 : Math.min(14, 4 + event.hard / 3) * (modest ? 0.6 : 1), 9, 0.6);
      },
    };

    /** The jet comes apart, and its pieces tumble away from each other. */
    function breakUp(d: DrawnPlane): void {
      const { x, y, z } = d.plane;
      wrecks.set(d.id, new THREE.Vector3(x, y, z));
      facing.setFromRotationMatrix(d.at);
      PIECES.forEach(({ at }, kind) => {
        const out = new THREE.Vector3(...at).applyQuaternion(facing);
        const v = out.clone().normalize().multiplyScalar(4).add(way.set(some(3), 1 + some(3), some(3)));
        pieces.push({ id: d.id, kind, at: out.add(spot.set(x, y, z)), v, turn: facing.clone(), spin: new THREE.Vector3(some(1), some(1), some(1)).normalize(), fast: 1.6 + Math.random() * 1.8, age: 0, color: d.color });
      });
      scatter([x, y, z], d.color, modest ? 14 : 34, 16, 1.5, 5);
    }
  },
};
