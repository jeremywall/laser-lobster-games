import * as THREE from 'three';
import { Reflector } from 'three/addons/objects/Reflector.js';
import { canvasTexture, paint } from './models.ts';
import { BACK, BENCH_X, HALF_WIDTH, TEAM_COLORS } from './shared.ts';

/**
 * The gym: a shiny wooden floor with painted court lines, low padded rails round the court with
 * nets above the side ones, a bench for each team on one side and bleachers
 * of cheering cardboard cut-outs on the other, banners on the walls, and rows of ceiling lights.
 */

/** The room round the court: room at the ends for the camera, behind each team's back line. */
const ROOM_X = 12;
const ROOM_Z = BACK + 5;
/** How high the padded rail round the court is; a net goes up from it to NET_TOP. */
const RAIL = 0.9;
const NET_TOP = 4.6;
const CEILING = 9;
const WALL = 0xe9e2cf;
/** Cut-outs in the bleachers: a handful at Low, a full crowd with the `crowd` step. */
export const FEW_FANS = 6;
export const MANY_FANS = 30;

function floorPicture(px: number): THREE.Texture {
  const w = Math.round(ROOM_X * 2 * px);
  const h = Math.round(ROOM_Z * 2 * px);
  const tex = canvasTexture(w, h, (g) => {
    // Honey planks running along the gym.
    const plank = Math.max(4, Math.round(px * 0.4));
    for (let x = 0; x < w; x += plank) {
      const shade = 205 + Math.floor(Math.random() * 25);
      g.fillStyle = `rgb(${shade + 22},${shade - 35},${shade - 105})`;
      g.fillRect(x, 0, plank, h);
      g.fillStyle = 'rgba(80,40,10,0.16)';
      g.fillRect(x, 0, 1, h);
    }
    for (let i = 0; i < w * h / (px * 60); i++) {
      g.fillStyle = 'rgba(80,40,10,0.14)';
      g.fillRect(Math.floor(Math.random() * (w / plank)) * plank, Math.random() * h, plank, 1);
    }
    // Court units to pixels: x across, z along, with -z at the top of the picture.
    const cx = (x: number) => (x + ROOM_X) * px;
    const cz = (z: number) => (z + ROOM_Z) * px;
    const line = Math.max(2, px * 0.09);
    // Each team's half, tinted.
    g.fillStyle = 'rgba(232,68,58,0.13)';
    g.fillRect(cx(-HALF_WIDTH), cz(-BACK), HALF_WIDTH * 2 * px, BACK * px);
    g.fillStyle = 'rgba(59,125,221,0.13)';
    g.fillRect(cx(-HALF_WIDTH), cz(0), HALF_WIDTH * 2 * px, BACK * px);
    g.strokeStyle = '#ffffff';
    g.lineWidth = line;
    g.strokeRect(cx(-HALF_WIDTH), cz(-BACK), HALF_WIDTH * 2 * px, BACK * 2 * px);
    // Attack lines, dashed, 3 from the middle.
    g.setLineDash([px * 0.5, px * 0.35]);
    for (const z of [-3, 3]) {
      g.beginPath();
      g.moveTo(cx(-HALF_WIDTH), cz(z));
      g.lineTo(cx(HALF_WIDTH), cz(z));
      g.stroke();
    }
    g.setLineDash([]);
    // The center circle, and a team badge in each half.
    g.beginPath();
    g.arc(cx(0), cz(0), 1.8 * px, 0, Math.PI * 2);
    g.stroke();
    g.font = `900 ${Math.round(px * 1.6)}px "Lilita One", sans-serif`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    for (const [team, z] of [[0, -6.5], [1, 6.5]] as const) {
      g.save();
      g.translate(cx(0), cz(z));
      // Readable from that team's own end.
      if (team === 0) g.rotate(Math.PI);
      g.fillStyle = TEAM_COLORS[team] + '66';
      g.fillText(team === 0 ? 'RED' : 'BLUE', 0, 0);
      g.restore();
    }
    // The center line: thick and red. Touch it and you're out.
    g.fillStyle = '#e8443a';
    g.fillRect(cx(-HALF_WIDTH), cz(0) - line * 1.5, HALF_WIDTH * 2 * px, line * 3);
  });
  tex.anisotropy = 4;
  return tex;
}

function paddingPicture(px: number): THREE.Texture {
  // Gym mats: blue panels with seams.
  const tex = canvasTexture(Math.round(4 * px), Math.round(2 * px), (g) => {
    g.fillStyle = '#2d5fb8';
    g.fillRect(0, 0, 4 * px, 2 * px);
    g.fillStyle = 'rgba(0,0,0,0.25)';
    for (let x = 0; x < 4 * px; x += px) g.fillRect(x, 0, Math.max(1, px * 0.04), 2 * px);
    g.fillStyle = 'rgba(255,255,255,0.08)';
    g.fillRect(0, 0, 4 * px, px * 0.15);
  });
  tex.wrapS = THREE.RepeatWrapping;
  return tex;
}

function netPicture(): THREE.Texture {
  const tex = canvasTexture(64, 64, (g) => {
    g.clearRect(0, 0, 64, 64);
    g.strokeStyle = 'rgba(255,255,255,0.75)';
    g.lineWidth = 2;
    g.strokeRect(0, 0, 64, 64);
  });
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

function bannerPicture(text: string, color: string, px: number): THREE.Texture {
  return canvasTexture(Math.round(6 * px), Math.round(1.4 * px), (g) => {
    g.fillStyle = color;
    g.fillRect(0, 0, 6 * px, 1.4 * px);
    g.fillStyle = '#ffffff';
    g.fillRect(0, px * 0.08, 6 * px, px * 0.05);
    g.fillRect(0, 1.4 * px - px * 0.13, 6 * px, px * 0.05);
    g.font = `900 ${Math.round(px * 0.8)}px "Lilita One", sans-serif`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(text, 3 * px, 0.72 * px);
  });
}

/** A cheering cardboard cut-out of a cartoon fan on a stick: flat, in a random shirt, arms up. */
function fanPicture(i: number): THREE.Texture {
  const skins = ['#f2c9a1', '#8d5a3b', '#d9a272', '#5f3b28', '#ffdcc0'];
  const shirts = ['#e8443a', '#3b7ddd', '#ffd23f', '#35d6a4', '#ff8fd8', '#ff9a3c'];
  return canvasTexture(64, 128, (g) => {
    g.fillStyle = '#c9a27a';
    g.fillRect(28, 96, 8, 32);
    g.lineWidth = 4;
    g.strokeStyle = '#7a5a3a';
    const skin = skins[i % skins.length]!;
    const shirt = shirts[(i * 7) % shirts.length]!;
    // Arms up.
    g.fillStyle = skin;
    g.beginPath();
    g.ellipse(14, 44, 6, 20, -0.4, 0, Math.PI * 2);
    g.ellipse(50, 44, 6, 20, 0.4, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = shirt;
    g.fillRect(16, 56, 32, 42);
    g.fillStyle = skin;
    g.beginPath();
    g.arc(32, 40, 15, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = '#fff';
    g.beginPath();
    g.arc(26, 37, 4, 0, Math.PI * 2);
    g.arc(38, 37, 4, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = '#111';
    g.beginPath();
    g.arc(26, 39, 2, 0, Math.PI * 2);
    g.arc(38, 39, 2, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = '#5a1f1f';
    g.beginPath();
    g.ellipse(32, 47, 6, 4, 0, 0, Math.PI);
    g.fill();
  });
}

export interface World {
  group: THREE.Group;
  /** The ceiling's main light, which casts the shadows. */
  sun: THREE.DirectionalLight;
  /** The sudden-death walls closing in, hidden until then. */
  closers: THREE.Mesh[];
  /** The center line's glow, shown when you get close to it. */
  lineGlow: THREE.Mesh;
  /** A low see-through glowing fence along the center line during the opening rush; its opacity is set each frame. */
  rushFence: THREE.Group;
  rushFenceMat: THREE.MeshBasicMaterial;
  setShadows(on: boolean): void;
  setReflections(on: boolean, renderer: THREE.WebGLRenderer): void;
  setCrowd(many: boolean): void;
  /** Repaints the floor, walls and banners at twice the pixels (`big`) or the usual. */
  setBigTextures(big: boolean): void;
  /** `cheer` is 0 to 1: how hard the crowd is cheering. */
  update(time: number, dt: number, cheer: number): void;
  dispose(): void;
}

export function createWorld(): World {
  const group = new THREE.Group();
  group.add(new THREE.HemisphereLight(0xfff6e8, 0x8a6a48, 1.7));
  const sun = new THREE.DirectionalLight(0xfff3dd, 1.9);
  sun.position.set(3, 18, -4);
  sun.target.position.set(0, 0, 0);
  const cam = sun.shadow.camera;
  // Shadows only matter on and round the court.
  cam.left = -(HALF_WIDTH + 2.5);
  cam.right = HALF_WIDTH + 2.5;
  cam.top = BACK + 1;
  cam.bottom = -(BACK + 1);
  cam.near = 1;
  cam.far = 40;
  sun.shadow.bias = -0.0008;
  sun.shadow.mapSize.set(2048, 2048);
  group.add(sun, sun.target);

  // --- The floor, with its mirror under it for reflections ---
  let px = 24;
  const floorMat = new THREE.MeshStandardMaterial({ map: floorPicture(px), roughness: 0.32, metalness: 0.05 });
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(ROOM_X * 2, ROOM_Z * 2), floorMat);
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  group.add(floor);
  let mirror: Reflector | null = null;

  // --- Walls ---
  const wallMat = new THREE.MeshStandardMaterial({ color: WALL, roughness: 0.9 });
  const padMat = new THREE.MeshStandardMaterial({ map: paddingPicture(px), roughness: 0.75 });
  for (const s of [-1, 1]) {
    // The end walls of the room, well behind each back line.
    const end = new THREE.Mesh(new THREE.PlaneGeometry(ROOM_X * 2, CEILING), wallMat);
    end.position.set(0, CEILING / 2, s * ROOM_Z);
    end.rotation.y = s > 0 ? Math.PI : 0;
    end.receiveShadow = true;
    group.add(end);
    // The side walls of the room.
    const side = new THREE.Mesh(new THREE.PlaneGeometry(ROOM_Z * 2, CEILING), wallMat);
    side.position.set(s * ROOM_X, CEILING / 2, 0);
    side.rotation.y = -s * Math.PI / 2;
    group.add(side);
  }
  const ceiling = new THREE.Mesh(new THREE.PlaneGeometry(ROOM_X * 2, ROOM_Z * 2), new THREE.MeshStandardMaterial({ color: 0xbfb8a8, roughness: 1 }));
  ceiling.rotation.x = Math.PI / 2;
  ceiling.position.y = CEILING;
  group.add(ceiling);
  // Rows of ceiling lights: brighter than white, so they glow with bloom.
  const lamp = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.4, 2.3, 2.1) });
  const lampShape = new THREE.BoxGeometry(2.4, 0.12, 0.5);
  for (const x of [-6, 0, 6]) {
    for (const z of [-12, -7, -2.5, 2.5, 7, 12]) {
      const l = new THREE.Mesh(lampShape, lamp);
      l.position.set(x, CEILING - 0.3, z);
      group.add(l);
    }
  }

  // --- Low padded rails all round the court, with nets above them along the sides. The balls
  // bounce off them (and off the air above the back rails, where the camera looks through). ---
  const netTex = netPicture();
  netTex.repeat.set(BACK * 2 * 3, (NET_TOP - RAIL) * 3);
  const netMat = new THREE.MeshBasicMaterial({ map: netTex, transparent: true, side: THREE.DoubleSide, depthWrite: false });
  const postMat = paint(0x9aa0a8, 0.4, 0.6);
  const post = (x: number, z: number) => {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, NET_TOP, 8), postMat);
    m.position.set(x, NET_TOP / 2, z);
    group.add(m);
  };
  for (const s of [-1, 1]) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.25, RAIL, BACK * 2 + 0.5), padMat);
    rail.position.set(s * (HALF_WIDTH + 0.13), RAIL / 2, 0);
    rail.castShadow = true;
    rail.receiveShadow = true;
    group.add(rail);
    const net = new THREE.Mesh(new THREE.PlaneGeometry(BACK * 2, NET_TOP - RAIL), netMat);
    net.position.set(s * (HALF_WIDTH + 0.13), (RAIL + NET_TOP) / 2, 0);
    net.rotation.y = Math.PI / 2;
    group.add(net);
    for (const z of [-BACK, -BACK / 2, 0, BACK / 2, BACK]) post(s * (HALF_WIDTH + 0.13), z);
    // Behind each back line: just the rail, so the camera sees over it.
    const backRail = new THREE.Mesh(new THREE.BoxGeometry(HALF_WIDTH * 2, RAIL, 0.25), padMat);
    backRail.position.set(0, RAIL / 2, s * (BACK + 0.13));
    backRail.castShadow = true;
    backRail.receiveShadow = true;
    group.add(backRail);
  }

  // --- A bench for each team, beside its half, outside the net on the +x side ---
  const wood = paint(0xb07a45, 0.7);
  for (const team of [0, 1] as const) {
    const s = team === 0 ? -1 : 1;
    const bench = new THREE.Group();
    const seat = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.07, 5.2), wood);
    seat.position.y = 0.47;
    seat.castShadow = true;
    bench.add(seat);
    for (const z of [-2.3, 0, 2.3]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.45, 0.07), paint(0x555a60, 0.5, 0.4));
      leg.position.set(0, 0.22, z);
      bench.add(leg);
    }
    const back = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.5, 5.2), paint(TEAM_COLORS[team], 0.6));
    back.position.set(0.25, 0.8, 0);
    bench.add(back);
    bench.position.set(BENCH_X + 0.05, 0, s * 3.8);
    group.add(bench);
  }

  // --- Bleachers on the -x side, with cardboard fans ---
  const steps = 4;
  for (let i = 0; i < steps; i++) {
    const step = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.5 * (i + 1), BACK * 1.8), paint(i % 2 ? 0xc49a6c : 0xb88d5f, 0.7));
    step.position.set(-(HALF_WIDTH + 1.6 + i * 0.9), 0.25 * (i + 1), 0);
    step.receiveShadow = true;
    step.castShadow = true;
    group.add(step);
  }
  const fanShape = new THREE.PlaneGeometry(0.6, 1.2);
  const fans = Array.from({ length: MANY_FANS }, (_, i) => {
    const mat = new THREE.MeshStandardMaterial({ map: fanPicture(i), transparent: true, alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.9 });
    const fan = new THREE.Mesh(fanShape, mat);
    const row = i % steps;
    // Spread along the bleachers, in an order that spreads them out as more are shown.
    const along = ((i * 7) % MANY_FANS) / MANY_FANS;
    fan.position.set(-(HALF_WIDTH + 1.6 + row * 0.9), 0.5 * (row + 1) + 0.6, -BACK * 0.85 + along * BACK * 1.7);
    fan.rotation.y = Math.PI / 2;
    fan.castShadow = true;
    group.add(fan);
    return { fan, base: fan.position.y, beat: Math.random() * Math.PI * 2 };
  });

  // --- Banners ---
  const bannerSpots: [string, string, THREE.Vector3, number][] = [
    ['GO RED!', TEAM_COLORS[0], new THREE.Vector3(0, 5.6, -ROOM_Z + 0.02), 0],
    ['GO BLUE!', TEAM_COLORS[1], new THREE.Vector3(0, 5.6, ROOM_Z - 0.02), Math.PI],
    ['GO BLUE!', TEAM_COLORS[1], new THREE.Vector3(-ROOM_X + 0.02, 6, -11), Math.PI / 2],
    ['GO RED!', TEAM_COLORS[0], new THREE.Vector3(ROOM_X - 0.02, 6, 11), -Math.PI / 2],
    ['DUCK · DIVE · DODGE', '#ff9a3c', new THREE.Vector3(-ROOM_X + 0.02, 6, -4), Math.PI / 2],
    ['CATCH IT!', '#35a46a', new THREE.Vector3(-ROOM_X + 0.02, 6, 5), Math.PI / 2],
    ['NO HEADSHOTS', '#8a4fd8', new THREE.Vector3(ROOM_X - 0.02, 6, -4), -Math.PI / 2],
    ['GYM CLASS HEROES', '#e8443a', new THREE.Vector3(ROOM_X - 0.02, 6, 5), -Math.PI / 2],
  ];
  const bannerShape = new THREE.PlaneGeometry(6, 1.4);
  const banners = bannerSpots.map(([text, color, at, turn]) => {
    const mesh = new THREE.Mesh(bannerShape, new THREE.MeshStandardMaterial({ map: bannerPicture(text, color, px), roughness: 0.8 }));
    mesh.position.copy(at);
    mesh.rotation.y = turn;
    group.add(mesh);
    return { mesh, text, color };
  });

  // --- Sudden death: glowing walls closing in from the back ---
  const closerMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(2, 1.5, 0.3), transparent: true, opacity: 0.45, depthWrite: false });
  const closers = [-1, 1].map((s) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(HALF_WIDTH * 2, 1.2, 0.12), closerMat);
    m.position.set(0, 0.6, s * BACK);
    m.visible = false;
    group.add(m);
    return m;
  });
  const lineGlow = new THREE.Mesh(
    new THREE.PlaneGeometry(HALF_WIDTH * 2, 0.4),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(2.2, 0.4, 0.3), transparent: true, opacity: 0, depthWrite: false }),
  );
  lineGlow.rotation.x = -Math.PI / 2;
  lineGlow.position.y = 0.02;
  group.add(lineGlow);

  // --- The opening rush: a low glowing fence along the center line, faded in and out by the client ---
  const rushFenceMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(1.6, 1.2, 0.3), transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide,
  });
  const rushFence = new THREE.Group();
  const panel = new THREE.Mesh(new THREE.PlaneGeometry(HALF_WIDTH * 2, 0.55), rushFenceMat);
  panel.position.y = 0.275;
  const rail = new THREE.Mesh(new THREE.BoxGeometry(HALF_WIDTH * 2, 0.06, 0.06), rushFenceMat);
  rail.position.y = 0.58;
  rushFence.add(panel, rail);
  rushFence.visible = false;
  group.add(rushFence);

  let crowd = FEW_FANS;
  return {
    group, sun, closers, lineGlow, rushFence, rushFenceMat,
    setShadows(on) {
      sun.castShadow = on;
    },
    setReflections(on, renderer) {
      if (on && !mirror) {
        const size = renderer.getDrawingBufferSize(new THREE.Vector2());
        mirror = new Reflector(new THREE.PlaneGeometry(ROOM_X * 2, ROOM_Z * 2), {
          textureWidth: Math.max(256, Math.round(size.x / 2)), textureHeight: Math.max(256, Math.round(size.y / 2)),
          color: 0x8a8a8a, clipBias: 0.003, multisample: 0,
        });
        mirror.rotation.x = -Math.PI / 2;
        mirror.position.y = -0.005;
        group.add(mirror);
        floorMat.transparent = true;
        floorMat.opacity = 0.84;
        floorMat.needsUpdate = true;
      } else if (!on && mirror) {
        group.remove(mirror);
        mirror.dispose();
        mirror = null;
        floorMat.transparent = false;
        floorMat.opacity = 1;
        floorMat.needsUpdate = true;
      }
    },
    setCrowd(many) {
      crowd = many ? MANY_FANS : FEW_FANS;
      fans.forEach(({ fan }, i) => { fan.visible = i < crowd; });
    },
    setBigTextures(big) {
      const next = big ? 48 : 24;
      if (next === px) return;
      px = next;
      floorMat.map?.dispose();
      floorMat.map = floorPicture(px);
      floorMat.needsUpdate = true;
      padMat.map?.dispose();
      padMat.map = paddingPicture(px);
      padMat.needsUpdate = true;
      for (const b of banners) {
        const mat = b.mesh.material as THREE.MeshStandardMaterial;
        mat.map?.dispose();
        mat.map = bannerPicture(b.text, b.color, px);
        mat.needsUpdate = true;
      }
    },
    update(time, _dt, cheer) {
      // The fans sway, and jump up and down when the crowd cheers.
      for (let i = 0; i < crowd; i++) {
        const f = fans[i]!;
        f.fan.position.y = f.base + Math.abs(Math.sin(time * (3 + cheer * 6) + f.beat)) * (0.04 + cheer * 0.25);
        f.fan.rotation.x = Math.sin(time * 1.5 + f.beat) * 0.06;
      }
    },
    dispose() {
      mirror?.dispose();
      for (const t of [floorMat.map, padMat.map, netTex]) t?.dispose();
    },
  };
}
