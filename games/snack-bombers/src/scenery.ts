import * as THREE from 'three';
import { BACK_Z, CANOPY, CASTLES, nestAt, NEST_HIGH, PIER, SHORE_Z, STAND, TABLES, TOWELS, UMBRELLAS } from './beach.ts';
import { clamp } from './math.ts';
import { createLabel, dice, paint, picture, Sculpture } from './shapes.ts';
import { crestAt, reaches, surfaceAt, waterline, WAVE_SECONDS } from './wave.ts';

/** The beach itself: sand, sea, sky, the pier and everything lying about. Only the sea moves, so it's only a few draws. */

/** What the sky and the light are like in the morning, in the afternoon and at sunset. Anything between is a mix. */
interface Daylight { top: number; middle: number; haze: number; cloud: number; sun: number; sunAt: readonly [number, number, number]; sunSize: number; above: number; below: number; glow: number; beam: number; bright: number; beamAt: readonly [number, number, number]; sea: number }
const DAY: readonly [Daylight, Daylight, Daylight] = [
  { top: 0x5fa8e6, middle: 0xaedcf2, haze: 0xfbe9d2, cloud: 0xfff1e2, sun: 0xfff0b8, sunAt: [230, 105, 320], sunSize: 1.05, above: 0xe6efff, below: 0xe2c48c, glow: 1.75, beam: 0xffe6c0, bright: 2.3, beamAt: [80, 75, 60], sea: 0xf4f6ff },
  { top: 0x2f9be8, middle: 0x7fcdf5, haze: 0xcdeefb, cloud: 0xffffff, sun: 0xfff3b0, sunAt: [-190, 190, 330], sunSize: 1, above: 0xe8f6ff, below: 0xe6c98a, glow: 1.9, beam: 0xfff2d6, bright: 2.1, beamAt: [-60, 110, 50], sea: 0xffffff },
  { top: 0x4a56a8, middle: 0xe88a86, haze: 0xffc48e, cloud: 0xffb9a0, sun: 0xffe07a, sunAt: [-120, 52, 430], sunSize: 1.7, above: 0xdccdf6, below: 0xcf9468, glow: 1.85, beam: 0xffb075, bright: 1.9, beamAt: [-60, 55, 90], sea: 0xf6e6ff },
];
const BRIGHTS = [0xe5484d, 0x3f7fd6, 0xf2b632, 0x35a06f, 0xb05bd6, 0xff8a3d, 0x27b5b5, 0xff6fa3];
const WHITE = 0xffffff;
const WOOD = 0xb98a5a;
const DARK_WOOD = 0x8a6340;

/** How far the sand goes, past where anyone can fly. */
const WIDE = 190;

function sand(): THREE.Mesh[] {
  const random = dice(5);
  const map = picture(512, 512, (g) => {
    g.fillStyle = '#f6dfa4';
    g.fillRect(0, 0, 512, 512);
    // Ripples and speckles. Whatever goes over one edge comes back on the other, so it repeats without a seam.
    for (let i = 0; i < 150; i++) {
      const [x, y, w] = [random() * 512, random() * 512, 20 + random() * 60];
      g.strokeStyle = i % 2 ? '#ecd08d80' : '#fdeec480';
      g.lineWidth = 2 + random() * 3;
      for (const dx of [0, -512]) for (const dy of [0, -512]) {
        g.beginPath();
        g.moveTo(x + dx, y + dy);
        g.quadraticCurveTo(x + dx + w / 2, y + dy - 7, x + dx + w, y + dy);
        g.stroke();
      }
    }
    for (let i = 0; i < 900; i++) {
      g.fillStyle = ['#e2c078', '#fff6da', '#d8b56c'][i % 3]!;
      g.fillRect(random() * 510, random() * 510, 2, 2);
    }
  });
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(WIDE / 11, 8);
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(WIDE * 2, 88).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ map }));
  mesh.position.z = SHORE_Z + 3 - 44;
  // The bottom of the sea, for when it pulls back.
  const bed = new THREE.Mesh(new THREE.PlaneGeometry(WIDE * 2, 44).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ color: 0xc9a56a }));
  bed.position.set(0, -0.01, SHORE_Z + 24);
  return [mesh, bed];
}

/** A strip along the edge of the water, with a wavy front. */
function edge(from: number, wave: number, color: number, opacity: number, y: number): THREE.Mesh {
  const steps = 160;
  const points: number[] = [];
  const index: number[] = [];
  for (let i = 0; i <= steps; i++) {
    const x = (i / steps - 0.5) * WIDE * 2;
    const z = from + Math.sin(x * 0.21) * wave + Math.sin(x * 0.083 + 2) * wave * 1.3;
    points.push(x, 0, z, x, 0, SHORE_Z + 9);
    if (i > 0) index.push(i * 2 - 2, i * 2 - 1, i * 2, i * 2 - 1, i * 2 + 1, i * 2);
  }
  const shape = new THREE.BufferGeometry();
  shape.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
  shape.setIndex(index);
  const mesh = new THREE.Mesh(shape, new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, side: THREE.DoubleSide }));
  mesh.position.y = y;
  return mesh;
}

function sea() {
  const random = dice(12);
  const map = picture(512, 512, (g) => {
    g.fillStyle = '#2fb2d6';
    g.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 90; i++) {
      const [x, y, w] = [random() * 512, random() * 512, 30 + random() * 80];
      g.strokeStyle = ['#5fd0ea', '#8fe4f4', '#1f9cc4'][i % 3]!;
      g.lineWidth = 3 + random() * 4;
      g.lineCap = 'round';
      for (const dx of [0, -512]) for (const dy of [0, -512]) {
        g.beginPath();
        g.moveTo(x + dx, y + dy);
        g.quadraticCurveTo(x + dx + w / 2, y + dy - 12, x + dx + w, y + dy);
        g.stroke();
      }
    }
  });
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(26, 18);
  const group = new THREE.Group();
  const water = new THREE.Mesh(new THREE.PlaneGeometry(900, 620).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ map }));
  water.position.set(0, 0.06, SHORE_Z + 6 + 310);
  const wet = edge(SHORE_Z - 2.2, 0.7, 0xb98f4e, 0.42, 0.03);
  const shallow = edge(SHORE_Z, 0.8, 0x7fe0ea, 0.85, 0.07);
  const foam = edge(SHORE_Z - 0.7, 0.8, 0xffffff, 0.85, 0.05);
  wet.renderOrder = -3;
  foam.renderOrder = -2;
  shallow.renderOrder = -1;
  // Everything but the wet sand goes in and out with the big wave.
  const moving = new THREE.Group();
  moving.add(water, foam, shallow);
  const big = bigWave();
  group.add(wet, moving, big.group);
  return {
    group,
    tint(color: THREE.Color) {
      for (const own of [water.material.color, big.tint]) own.copy(color);
    },
    /** `sea` is seconds since the big wave's horn. */
    update(time: number, sea: number, still: boolean) {
      const wash = Math.sin(time * 0.75);
      moving.position.z = waterline(sea) - SHORE_Z;
      big.update(time, sea, still);
      foam.position.z = wash * 1.1;
      shallow.position.z = wash * 0.9 + 0.35;
      map.offset.set(Math.sin(time * 0.1) * 0.1, time * 0.012);
    },
  };
}

/** How much of the big wave is drawn: this many rows back from the edge of the water, this far apart, and this many across. */
const ROWS = { count: 90, gap: 1.6, across: 26, wide: 150 } as const;
const FROTH = 420;

/** The big wave: a sheet of water that's bent into shape every frame, with froth along the top. It's only there while there's a wave. */
function bigWave() {
  const group = new THREE.Group();
  const points = new Float32Array(ROWS.count * ROWS.across * 3);
  const colors = new Float32Array(points.length);
  const index: number[] = [];
  for (let r = 1; r < ROWS.count; r++) for (let c = 1; c < ROWS.across; c++) {
    const [a, b, d, e] = [(r - 1) * ROWS.across + c - 1, (r - 1) * ROWS.across + c, r * ROWS.across + c - 1, r * ROWS.across + c];
    index.push(a, d, b, b, d, e);
  }
  const shape = new THREE.BufferGeometry();
  shape.setAttribute('position', new THREE.BufferAttribute(points, 3).setUsage(THREE.DynamicDrawUsage));
  shape.setAttribute('color', new THREE.BufferAttribute(colors, 3).setUsage(THREE.DynamicDrawUsage));
  shape.setIndex(index);
  const sheet = new THREE.Mesh(shape, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.88, depthWrite: false, side: THREE.DoubleSide }));
  sheet.frustumCulled = false;
  const froth = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 0), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.92 }), FROTH);
  froth.frustumCulled = false;
  group.add(sheet, froth);
  group.visible = false;
  const [deep, pale, white] = [new THREE.Color(0x36afd4), new THREE.Color(0x86e6f0), new THREE.Color(0xffffff)];
  const color = new THREE.Color();
  const pose = new THREE.Object3D();
  const random = dice(77);
  const balls = Array.from({ length: FROTH }, () => ({ x: (random() - 0.5) * 2 * 105, back: random() * 4 - 0.6, size: 0.25 + random() * 0.6, beat: random() * 6 }));
  /** The front isn't quite straight. */
  const bend = (x: number) => Math.sin(x * 0.11) * 1.3 + Math.sin(x * 0.037 + 1) * 1.6;
  return {
    group,
    tint: sheet.material.color,
    update(time: number, sea: number, still: boolean) {
      group.visible = sea > 2 && sea < WAVE_SECONDS;
      if (!group.visible) return;
      const line = waterline(sea);
      const crest = crestAt(sea);
      for (let r = 0; r < ROWS.count; r++) {
        const z = line + r * ROWS.gap;
        const high = r === 0 ? 0 : surfaceAt(z, sea);
        const top = clamp((high - 1.9) / 1.6, 0, 1);
        color.copy(deep).lerp(pale, clamp(high / 3, 0, 1)).lerp(white, r < 2 ? 0.75 : top * 0.6);
        for (let c = 0; c < ROWS.across; c++) {
          const x = (c / (ROWS.across - 1) - 0.5) * 2 * ROWS.wide;
          const i = (r * ROWS.across + c) * 3;
          // Streaks running back from the top.
          const streak = high > 0.3 ? Math.max(0, Math.sin(x * 0.9 + r * 0.35)) * 0.16 : 0;
          points.set([x, 0.09 + high * (1 + Math.sin(x * 0.2 + time * 2) * 0.07), z + bend(x)], i);
          colors.set([color.r + streak, color.g + streak, color.b + streak], i);
        }
      }
      shape.getAttribute('position').needsUpdate = true;
      shape.getAttribute('color').needsUpdate = true;
      // It rolls along on top, and goes flat once the wave's as far as it's getting.
      const high = surfaceAt(Math.max(crest, line) + 0.5, sea);
      const left = clamp(high / 1.6, 0, 1);
      froth.visible = left > 0.02;
      balls.forEach((b, i) => {
        const roll = still ? 0 : Math.sin(time * 9 + b.beat);
        const z = Math.max(crest, line) - 0.8 + b.back;
        pose.position.set(b.x, Math.max(0.2, surfaceAt(z + 0.9, sea) * 0.95 + roll * 0.25), z + bend(b.x));
        pose.rotation.set(time * 4 + b.beat, 0, b.beat);
        pose.scale.setScalar(b.size * left * (1 + roll * 0.15));
        pose.updateMatrix();
        froth.setMatrixAt(i, pose.matrix);
      });
      froth.instanceMatrix.needsUpdate = true;
    },
  };
}

function sky() {
  const group = new THREE.Group();
  const map = picture(8, 256, () => {});
  const pen = (map.image as HTMLCanvasElement).getContext('2d')!;
  const dome = new THREE.Mesh(new THREE.SphereGeometry(460, 24, 12), new THREE.MeshBasicMaterial({ side: THREE.BackSide, fog: false, depthWrite: false, map }));
  dome.renderOrder = -10;
  const sunColor = new THREE.MeshBasicMaterial({ fog: false, depthWrite: false });
  const sun = new THREE.Mesh(new THREE.CircleGeometry(26, 32), sunColor);
  sun.renderOrder = -9;
  const random = dice(21);
  const s = new Sculpture();
  for (let i = 0; i < 13; i++) {
    const a = (i / 13) * Math.PI * 2 + random() * 0.3;
    const [x, y, z] = [Math.sin(a) * 340, 78 + random() * 75, Math.cos(a) * 340];
    for (let n = 0; n < 4; n++) s.ball(WHITE, [x + Math.cos(a) * (n - 1.5) * 19, y + (n % 2) * 6, z - Math.sin(a) * (n - 1.5) * 19], [17 + random() * 8, 9 + random() * 6, 17 + random() * 8]);
  }
  const cloudColor = new THREE.MeshBasicMaterial({ vertexColors: true, fog: false, depthWrite: false, transparent: true, opacity: 0.9 });
  const clouds = new THREE.Mesh(s.shape(), cloudColor);
  clouds.renderOrder = -8;
  group.add(dome, sun, clouds);
  return {
    group,
    paint(light: (key: 'top' | 'middle' | 'haze' | 'cloud' | 'sun') => THREE.Color, at: THREE.Vector3, size: number) {
      const fade = pen.createLinearGradient(0, 0, 0, 256);
      for (const [stop, key] of [[0, 'top'], [0.38, 'middle'], [0.5, 'haze'], [1, 'haze']] as const) fade.addColorStop(stop, `#${light(key).getHexString()}`);
      pen.fillStyle = fade;
      pen.fillRect(0, 0, 8, 256);
      map.needsUpdate = true;
      cloudColor.color.copy(light('cloud'));
      sunColor.color.copy(light('sun'));
      sun.position.copy(at);
      sun.scale.setScalar(size);
      sun.lookAt(0, 0, 0);
    },
  };
}

/** One side of a canopy or an awning, `n` of `sides`. */
const wedge = (n: number, sides: number) => new THREE.CylinderGeometry(0.02, 1, 1, 1, 1, true, (n / sides) * Math.PI * 2, (Math.PI * 2) / sides);

function umbrella(s: Sculpture, x: number, z: number, color: number, lean: number): void {
  const height = CANOPY.high - CANOPY.low;
  s.tube(0xf4f4f4, [x, 2.1, z], [0.07, 4.3, 0.07], { sides: 6 });
  for (let n = 0; n < 10; n++) {
    const shape = wedge(n, 10);
    s.add(shape, n % 2 ? WHITE : color, [x, CANOPY.low + height / 2, z], [CANOPY.radius, height, CANOPY.radius], [0, lean, 0]);
    // And its underside, which is darker.
    const under = shape.clone().toNonIndexed();
    const at = under.getAttribute('position');
    for (let i = 0; i < at.count; i += 3) {
      const [ax, ay, az] = [at.getX(i), at.getY(i), at.getZ(i)];
      at.setXYZ(i, at.getX(i + 1), at.getY(i + 1), at.getZ(i + 1));
      at.setXYZ(i + 1, ax, ay, az);
    }
    under.computeVertexNormals();
    s.add(under, n % 2 ? 0xdfe6ea : new THREE.Color(color).multiplyScalar(0.7), [x, CANOPY.low + height / 2 - 0.05, z], [CANOPY.radius, height, CANOPY.radius], [0, lean, 0]);
  }
  s.ball(color, [x, CANOPY.high + 0.05, z], [0.14, 0.14, 0.14]);
}

function castle(s: Sculpture, x: number, z: number): void {
  const [light, dark] = [0xe9c67c, 0xd2aa5c];
  s.box(light, [x, 0.45, z], [1.6, 0.9, 1.6]);
  for (const dx of [-0.85, 0.85]) for (const dz of [-0.85, 0.85]) s.tube(light, [x + dx, 0.65, z + dz], [0.42, 1.3, 0.42], { top: 0.85, sides: 10 }).tube(dark, [x + dx, 1.5, z + dz], [0.45, 0.5, 0.45], { top: 0, sides: 10 });
  s.tube(light, [x, 1.2, z], [0.5, 0.9, 0.5], { top: 0.85, sides: 10 }).tube(dark, [x, 1.95, z], [0.52, 0.6, 0.52], { top: 0, sides: 10 });
  s.box(DARK_WOOD, [x, 2.5, z], [0.05, 0.7, 0.05]).box(0xe5484d, [x + 0.24, 2.7, z], [0.45, 0.28, 0.04]).box(dark, [x, 0.35, z + 0.82], [0.5, 0.7, 0.06]);
}

/** Everything lying about on the sand, in two halves, so only what you're looking at is drawn. */
function things(): THREE.Mesh[] {
  const halves = [new Sculpture(), new Sculpture()];
  const on = (x: number) => halves[x < 0 ? 0 : 1]!;
  const random = dice(31);
  UMBRELLAS.forEach(({ x, z }, i) => umbrella(on(x), x, z, BRIGHTS[(i * 3) % BRIGHTS.length]!, i));
  TOWELS.forEach(({ x, z, yaw }, i) => {
    const [first, second] = [BRIGHTS[(i * 5 + 2) % BRIGHTS.length]!, i % 2 ? WHITE : 0xffe9a8];
    const [sin, cos] = [Math.sin(yaw), Math.cos(yaw)];
    on(x).box(first, [x, 0.04, z], [2, 0.07, 3.8], [0, yaw, 0]);
    for (const d of [-1.3, 0, 1.3]) on(x).box(second, [x + sin * d, 0.05, z + cos * d], [2, 0.08, 0.45], [0, yaw, 0]);
    // A cool box, a beach bag or a ball, up by the umbrella.
    const [bx, bz] = [x - cos * 2 - sin * 0.4, z + sin * 2 - cos * 0.4];
    if (i % 3 === 0) on(x).box(0x3f7fd6, [bx, 0.35, bz], [1, 0.7, 0.7], [0, yaw + 0.4, 0]).box(WHITE, [bx, 0.75, bz], [1.06, 0.16, 0.76], [0, yaw + 0.4, 0]);
    else if (i % 3 === 1) on(x).ball(WHITE, [bx, 0.45, bz], [0.45, 0.45, 0.45]).ball(0xe5484d, [bx, 0.45, bz], [0.2, 0.46, 0.46]).ball(0x3f7fd6, [bx, 0.45, bz], [0.46, 0.46, 0.17]);
    else on(x).box(0xf2b632, [bx, 0.34, bz], [0.9, 0.66, 0.4], [0, yaw - 0.3, 0]).ring(0xb5792c, [bx, 0.7, bz], 0.26, 0.04, [0, yaw - 0.3, 0]);
  });
  TABLES.forEach(({ x, z, yaw }, i) => {
    const s = on(x);
    const [sin, cos] = [Math.sin(yaw), Math.cos(yaw)];
    s.box(WOOD, [x, 1.08, z], [4.6, 0.14, 1.7], [0, yaw, 0]).box(BRIGHTS[(i * 3 + 1) % BRIGHTS.length]!, [x, 1.13, z], [3.7, 0.1, 1.74], [0, yaw, 0]);
    for (const side of [-1, 1]) {
      s.box(WOOD, [x + sin * side * 1.5, 0.56, z + cos * side * 1.5], [4.4, 0.12, 0.6], [0, yaw, 0]);
      const [lx, lz] = [x + cos * side * 1.6, z - sin * side * 1.6];
      s.box(DARK_WOOD, [lx, 0.52, lz], [0.16, 1.04, 1.2], [0, yaw, 0]).box(DARK_WOOD, [lx, 0.44, lz], [0.16, 0.14, 3.3], [0, yaw, 0]);
    }
  });
  // Shells, starfish and pebbles, down by the water.
  for (let i = 0; i < 70; i++) {
    const [x, z] = [(random() - 0.5) * 128, SHORE_Z - 3 - random() * 10];
    if (i % 6 === 0) for (let n = 0; n < 5; n++) on(x).bead(0xff8a5c, [x + Math.sin(n * 1.257 + i) * 0.2, 0.06, z + Math.cos(n * 1.257 + i) * 0.2], [0.1, 0.06, 0.2], [0, n * 1.257 + i, 0]);
    else on(x).lump([0xfdf3e3, 0xf4b8a8, 0xbfae96][i % 3]!, [x, 0.05, z], [0.1 + random() * 0.12, 0.08, 0.1 + random() * 0.1], [0, i, 0]);
  }
  return halves.map((s) => new THREE.Mesh(s.shape(), paint()));
}

/** The pier, on its legs, with bunting, and a rail to stop the people falling in. */
function pier(): THREE.Mesh {
  const s = new Sculpture();
  for (const { x, z, halfX, halfZ, low, high } of PIER) {
    s.box(DARK_WOOD, [x, (low + high) / 2 - 0.06, z], [halfX * 2, high - low - 0.12, halfZ * 2]);
    // Planks across it.
    const wide = halfX > halfZ;
    const long = wide ? halfX : halfZ;
    for (let d = -long + 0.5; d < long; d += 1) {
      const color = Math.round(d * 7) % 3 ? WOOD : 0xc69a6a;
      if (wide) s.box(color, [x + d, high, z], [0.9, 0.12, halfZ * 2 + 0.3]);
      else s.box(color, [x, high - 0.01, z + d], [halfX * 2 + 0.3, 0.12, 0.9]);
    }
    for (let d = -long + 1.5; d < long; d += 5.2) {
      for (const side of [-1, 1]) {
        const at = (wide ? halfZ : halfX) * 0.82 * side;
        s.tube(DARK_WOOD, wide ? [x + d, low / 2 - 0.4, z + at] : [x + at, low / 2 - 0.4, z + d], [0.26, low + 1, 0.26], { sides: 7 });
      }
    }
  }
  // Rails and little flags along the stem.
  const [stem] = PIER;
  for (const side of [-1, 1]) {
    s.box(WHITE, [side * (stem!.halfX - 0.1), 3.55, stem!.z], [0.12, 0.12, stem!.halfZ * 2]);
    for (let z = stem!.z - stem!.halfZ; z <= stem!.z + stem!.halfZ; z += 3.4) s.box(WHITE, [side * (stem!.halfX - 0.1), 3.05, z], [0.13, 1, 0.13]);
    for (let i = 0; i < 24; i++) s.tube(BRIGHTS[i % BRIGHTS.length]!, [side * (stem!.halfX - 0.1), 3.32, stem!.z - stem!.halfZ + 1 + i * 1.4], [0.22, 0.38, 0.04], { top: 0, sides: 4, turn: [Math.PI, Math.PI / 2, 0] });
  }
  // Steps down to the sand.
  for (let i = 0; i < 4; i++) s.box(WOOD, [0, 2.1 - i * 0.55, stem!.z - stem!.halfZ - 0.4 - i * 0.7], [5, 0.2, 0.8]);
  return new THREE.Mesh(s.shape(), paint());
}

function stand(): THREE.Group {
  const { x, z, halfX, halfZ, high } = STAND;
  const s = new Sculpture();
  const front = z + halfZ;
  s.box(0x2fb6b0, [x, 0.85, z], [halfX * 2, 1.7, halfZ * 2]).box(0x2fb6b0, [x, 2.9, z - halfZ + 0.2], [halfX * 2, 2.6, 0.4]);
  for (const side of [-1, 1]) s.box(0x2fb6b0, [x + side * (halfX - 0.2), 2.9, z], [0.4, 2.6, halfZ * 2]);
  for (let i = 0; i < 9; i++) s.box(i % 2 ? WHITE : 0x238f8a, [x - halfX + 0.6 + i * 1.1, 0.85, front + 0.02], [0.55, 1.6, 0.06]);
  s.box(WOOD, [x, 1.72, front + 0.35], [halfX * 2 + 0.4, 0.16, 1.4]).box(0xffe9a8, [x, high - 0.3, z], [halfX * 2 + 0.5, 0.35, halfZ * 2 + 0.4]);
  // A striped awning, with shelves of sauce behind it.
  for (let i = 0; i < 10; i++) s.box(i % 2 ? WHITE : 0xe5484d, [x - halfX + 0.5 + i, high - 0.65, front + 0.75], [1, 0.1, 1.9], [0.4, 0, 0]).bead(i % 2 ? WHITE : 0xe5484d, [x - halfX + 0.5 + i, high - 1.05, front + 1.62], [0.5, 0.22, 0.08]);
  for (let i = 0; i < 9; i++) s.tube([0xe5484d, 0xffd91f, 0x35a06f][i % 3]!, [x - 3.8 + i * 0.95, 3.1, z - halfZ + 0.75], [0.17, 0.6, 0.17], { top: 0.7, sides: 8 });
  s.box(WOOD, [x, 2.75, z - halfZ + 0.75], [halfX * 2 - 1, 0.1, 0.7]);
  // A giant ice cream on the roof.
  s.tube(0xd99a4e, [x + 3, high + 1.1, z], [0.25, 2.3, 0.25], { top: 3.6, sides: 12 }).ball(0xffb3cf, [x + 3, high + 2.6, z], [1.1, 0.95, 1.1]).ball(WHITE, [x + 3, high + 3.6, z], [0.8, 0.7, 0.8]).ball(0xe5484d, [x + 3, high + 4.4, z], [0.25, 0.25, 0.25]);
  const group = new THREE.Group();
  const sign = createLabel('SNACKS', '#ffffff', '#e5484d');
  const board = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: sign.material.map, transparent: true }));
  sign.material.dispose();
  board.scale.set((sign.userData.wide as number) * 1.35, 1.35, 1);
  board.position.set(x - 1.6, high + 0.75, front - 0.3);
  group.add(new THREE.Mesh(s.shape(), paint()), board);
  return group;
}

function palm(s: Sculpture, x: number, z: number, high: number, turn: number): void {
  for (let i = 0; i < 6; i++) s.tube(i % 2 ? 0xa87b4c : 0x94693d, [x + Math.sin(turn) * i * i * 0.07, (i + 0.5) * (high / 6), z + Math.cos(turn) * i * i * 0.07], [0.42 - i * 0.03, high / 6 + 0.15, 0.42 - i * 0.03], { top: 0.85, sides: 7 });
  const [tx, tz] = [x + Math.sin(turn) * 2.1, z + Math.cos(turn) * 2.1];
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + turn;
    s.bead(i % 2 ? 0x3fa650 : 0x57bf5f, [tx + Math.sin(a) * 1.7, high + 0.25, tz + Math.cos(a) * 1.7], [0.48, 0.13, 1.8], [0.35, a, 0]).bead(0x3fa650, [tx + Math.sin(a) * 3.4, high - 0.85, tz + Math.cos(a) * 3.4], [0.32, 0.1, 0.95], [1, a, 0]);
  }
  for (let i = 0; i < 3; i++) s.bead(0x7a4a24, [tx + Math.sin(i * 2.1) * 0.45, high - 0.25, tz + Math.cos(i * 2.1) * 0.45], [0.3, 0.32, 0.3]);
}

/** Behind the beach: the promenade, huts, palms and a town. And out at sea, boats and a lighthouse. */
function backdrop(): THREE.Mesh[] {
  const [land, far] = [new Sculpture(), new Sculpture()];
  const random = dice(44);
  const wall = BACK_Z - 3;
  land.box(0xd9d3c4, [0, 0.8, wall - 0.5], [WIDE * 2, 1.6, 1.2]).box(0xf4efe2, [0, 1.65, wall - 0.5], [WIDE * 2, 0.2, 1.6]).box(0xe8d9bd, [0, 0.7, wall - 8], [WIDE * 2, 1.4, 14]).box(0x8fce74, [0, 0.5, wall - 65], [WIDE * 2.6, 1, 100]);
  for (let i = 0; i < 17; i++) {
    const x = -76 + i * 9.5;
    const color = BRIGHTS[(i * 3) % BRIGHTS.length]!;
    if (i % 4 === 3) palm(land, x, wall - 5.5, 8.5 + random() * 2.5, random() * 6);
    else {
      // A beach hut, striped down the front.
      const z = wall - 7;
      land.box(color, [x, 3.2, z], [4.4, 3.8, 4.4]).box(WHITE, [x, 2.8, z + 2.22], [1.5, 2.9, 0.1]).bead(color, [x + 0.5, 2.7, z + 2.32], [0.1, 0.1, 0.1]);
      for (const dx of [-1.8, -1.1, 1.1, 1.8]) land.box(WHITE, [x + dx, 3.2, z + 2.21], [0.3, 3.8, 0.06]);
      for (const side of [-1, 1]) land.box(0xfdf6e6, [x + side * 1.25, 5.85, z], [3.1, 0.22, 5.1], [0, 0, side * -0.62]);
      land.box(color, [x, 5.5, z], [2.6, 1, 4.3]);
    }
  }
  for (const x of [-88, 90, -72]) palm(land, x, wall - 4, 10, x);
  for (let i = 0; i < 26; i++) {
    const x = -165 + i * 13.2 + random() * 4;
    const [high, wide] = [9 + random() * 17, 9 + random() * 4];
    const z = wall - 30 - random() * 16;
    const color = [0xffd9b8, 0xfdf3d8, 0xf7b9a6, 0xbfe3ea, 0xffe29a][i % 5]!;
    far.box(color, [x, high / 2, z], [wide, high, 9]).box(0xd97b5c, [x, high + 0.4, z], [wide + 0.7, 0.9, 9.7]);
    for (let y = 4; y < high - 2; y += 4) for (const dx of [-0.28, 0, 0.28]) far.box(0x6fa9c9, [x + dx * wide, y, z + 4.52], [1.3, 1.9, 0.1]);
  }
  for (let i = 0; i < 9; i++) far.ball(i % 2 ? 0x7cc58a : 0x93d19a, [-210 + i * 53, -4, wall - 120], [44, 22 + random() * 18, 30]);
  // Out at sea.
  for (const [x, z, size, color] of [[-70, 118, 1, 0xe5484d], [44, 142, 1.2, 0x3f7fd6], [112, 104, 0.9, 0xf2b632], [-140, 160, 1.3, 0x35a06f]] as const) {
    far.ball(WHITE, [x, 0.6 * size, z], [6 * size, 1.7 * size, 2 * size]).box(DARK_WOOD, [x, 6 * size, z], [0.3, 11 * size, 0.3]);
    far.tube(color, [x + 2 * size, 6.6 * size, z], [2.4 * size, 9 * size, 0.12], { top: 0, sides: 4 }).tube(WHITE, [x - 1.8 * size, 5.6 * size, z], [1.8 * size, 7 * size, 0.12], { top: 0, sides: 4 });
  }
  const [lx, lz] = [-112, 88];
  for (const [dx, dz, r] of [[0, 0, 11], [9, 3, 6], [-8, 4, 7], [2, -8, 6]] as const) far.lump(0x9a9186, [lx + dx, 0, lz + dz], [r, r * 0.45, r]);
  for (let i = 0; i < 5; i++) far.tube(i % 2 ? 0xe5484d : WHITE, [lx, 7 + i * 5, lz], [3.4 - i * 0.32, 5, 3.4 - i * 0.32], { top: 0.9, sides: 14 });
  far.tube(0x33424f, [lx, 30, lz], [2.8, 0.6, 2.8], { sides: 14 }).tube(0xfff3b0, [lx, 31.8, lz], [1.5, 3, 1.5], { sides: 12 }).tube(0xe5484d, [lx, 34.4, lz], [2.2, 2.2, 2.2], { top: 0, sides: 14 });
  // Buoys, where the wind turns you back.
  for (let i = -3; i <= 3; i++) far.ball(0xff6a1f, [i * 21, 0.3, 66], [0.9, 0.9, 0.9]).tube(WHITE, [i * 21, 1.2, 66], [0.25, 1, 0.25], { sides: 8 });
  return [land, far].map((s) => new THREE.Mesh(s.shape(), paint()));
}

/** A round, soft shadow, lying on whatever's under it. */
function shadowDisc(): THREE.MeshBasicMaterial {
  return new THREE.MeshBasicMaterial({
    transparent: true, depthWrite: false, opacity: 0.32, color: 0x3a2a10,
    alphaMap: picture(64, 64, (g) => {
      const fade = g.createRadialGradient(32, 32, 0, 32, 32, 32);
      fade.addColorStop(0, '#fff');
      fade.addColorStop(0.7, '#ddd');
      fade.addColorStop(1, '#000');
      g.fillStyle = fade;
      g.fillRect(0, 0, 64, 64);
    }),
  });
}

/** Shadows straight down, for things that aren't gulls. `count` is how many of them move. */
export function createShadows(count: number) {
  const fixed: [number, number, number][] = [...UMBRELLAS.map((u): [number, number, number] => [u.x, u.z, CANOPY.radius]), ...TABLES.map((t): [number, number, number] => [t.x, t.z, 2.9]), ...CASTLES.map((c): [number, number, number] => [c.x, c.z, 1.9]), [STAND.x, STAND.z + 1, 7]];
  const mesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), shadowDisc(), fixed.length + count);
  mesh.frustumCulled = false;
  mesh.renderOrder = 1;
  const pose = new THREE.Object3D();
  const set = (i: number, x: number, y: number, z: number, size: number) => {
    pose.position.set(x, y, z);
    pose.scale.setScalar(size);
    pose.updateMatrix();
    mesh.setMatrixAt(i, pose.matrix);
  };
  fixed.forEach(([x, z, size], i) => set(i, x, 0.1, z, size));
  let used = fixed.length;
  return {
    mesh,
    begin() { used = fixed.length; },
    add(x: number, y: number, z: number, size: number) { if (used < fixed.length + count) set(used++, x, y, z, size); },
    end() {
      mesh.count = used;
      mesh.instanceMatrix.needsUpdate = true;
    },
  };
}

/** Somebody's nest, on a post in their color, with their name on it. */
export function createNest(color: string, name: string, size = 1) {
  const main = new THREE.Color(color);
  const s = new Sculpture();
  const random = dice(name.length * 97 + main.getHex());
  s.tube(WHITE, [0, -1.4, 0], [0.34, 2.9, 0.34], { sides: 10 }).tube(main, [0, -0.45, 0], [0.38, 0.4, 0.38], { sides: 10 }).tube(main, [0, -1.6, 0], [0.38, 0.4, 0.38], { sides: 10 });
  s.tube(0x8a6340, [0, 0.12, 0], [1.05, 0.5, 1.05], { top: 1.6, sides: 14 });
  for (let i = 0; i < 46; i++) {
    const a = random() * Math.PI * 2;
    const r = 1.4 + random() * 0.4;
    s.box([0x9a7040, 0xc09a5c, 0x7d5a34][i % 3]!, [Math.sin(a) * r, 0.22 + random() * 0.42, Math.cos(a) * r], [1.5 + random(), 0.1, 0.1], [random() * 0.3, a + (random() - 0.5) * 0.7, (random() - 0.5) * 0.4]);
  }
  s.ring(main, [0, 0.62, 0], 1.62, 0.13, [Math.PI / 2, 0, 0]);
  // Its flag's off to one side, out of the way of whoever's looking past it from the sea.
  s.tube(WHITE, [1.75, 2.1, 0], [0.07, 3.8, 0.07], { sides: 6 }).box(main, [2.6, 3.45, 0], [1.6, 1, 0.06]).ball(0xffd23c, [1.75, 4.05, 0], [0.14, 0.14, 0.14]);
  const root = new THREE.Group();
  const body = new THREE.Mesh(s.shape(), paint());
  // A flock's is wider, on the same post.
  body.scale.set(size, 1, size);
  root.add(body);
  const label = createLabel(name, color);
  label.position.y = 5;
  root.add(label);
  return {
    root,
    label,
    move(slot: number) {
      const at = nestAt(slot);
      root.position.set(at.x, NEST_HIGH - 0.35, at.z);
    },
  };
}

/** How many snacks go in each ring of the pile, and how wide it is. A flock's nest holds more. */
const PILES = {
  own: [[7, 0.95], [6, 0.72], [4, 0.42]],
  flock: [[11, 1.35], [10, 1.05], [8, 0.8], [6, 0.55], [4, 0.36]],
} as const;
/** Where each snack in a nest sits: in rings, and then in more on top, so a good haul is a heap. */
export function pileSpot(i: number, flock = false): { x: number; y: number; z: number; yaw: number } {
  const rings = PILES[flock ? 'flock' : 'own'];
  let [layer, start] = [0, 0];
  for (; layer < rings.length && i >= start + rings[layer]![0]; layer++) start += rings[layer]![0];
  let [many, r]: readonly [number, number] = rings[layer] ?? [2, 0.22];
  if (layer >= rings.length) {
    layer += Math.floor((i - start) / 2);
    start = i - ((i - start) % 2);
  }
  const a = ((i - start) / many) * Math.PI * 2 + layer * 0.6;
  return { x: Math.sin(a) * r, y: 0.72 + layer * 0.5, z: Math.cos(a) * r, yaw: a * 1.7 + i };
}

export function createScenery() {
  const group = new THREE.Group();
  const water = sea();
  const heavens = sky();
  const castles = CASTLES.map(({ x, z }) => {
    const s = new Sculpture();
    castle(s, 0, 0);
    const mesh = new THREE.Mesh(s.shape(), paint());
    mesh.position.set(x, 0, z);
    return mesh;
  });
  group.add(...sand(), water.group, ...things(), ...castles, pier(), stand(), ...backdrop());
  const light = new THREE.HemisphereLight();
  const sun = new THREE.DirectionalLight();
  group.add(light, sun);
  const haze = new THREE.Color();
  return {
    group,
    sky: heavens.group,
    /** What's far away fades into this. */
    haze,
    /** Changes the sky and the light: 0 is the morning and 1 is sunset. */
    setDay(day: number) {
      const from = day < 0.5 ? 0 : 1;
      const [a, b, t] = [DAY[from]!, DAY[from + 1]!, day * 2 - from];
      type Shade = { [K in keyof Daylight]: Daylight[K] extends number ? K : never }[keyof Daylight];
      const mix = (key: Shade) => new THREE.Color(a[key]).lerp(new THREE.Color(b[key]), t);
      const between = (key: 'sunAt' | 'beamAt') => new THREE.Vector3(...a[key]).lerp(new THREE.Vector3(...b[key]), t);
      const amount = (key: 'glow' | 'bright' | 'sunSize') => a[key] + (b[key] - a[key]) * t;
      heavens.paint(mix, between('sunAt'), amount('sunSize'));
      haze.copy(mix('haze'));
      light.color.copy(mix('above'));
      light.groundColor.copy(mix('below'));
      light.intensity = amount('glow');
      sun.color.copy(mix('beam'));
      sun.intensity = amount('bright');
      sun.position.copy(between('beamAt'));
      water.tint(mix('sea'));
    },
    /** `sea` is seconds since the big wave's horn, or -1. */
    update(time: number, camera: THREE.Vector3, sea: number, still: boolean) {
      water.update(time, sea, still);
      // Nothing left of these but a lump.
      for (const mesh of castles) mesh.scale.y = 1 - 0.8 * clamp(sea - reaches(mesh.position.z), 0, 1);
      heavens.group.position.set(camera.x, 0, camera.z);
    },
  };
}

/** How loud the sea is: 0 at the back of the beach, and 1 over the water. */
export const seaNear = (z: number) => Math.min(1, Math.max(0, (z - BACK_Z) / (SHORE_Z - BACK_Z + 10)));
