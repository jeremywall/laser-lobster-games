import * as THREE from 'three';
import type { ClientGame } from '@lobster/game-sdk';
import { createInputs, STICK_RADIUS } from './input.ts';
import type { ButtonName, Device, Inputs } from './input.ts';
import { BUTTON_NAMES } from './pad.ts';
import { CAR, CONE, CRATE, FIELD, lookDir, PITCH_LIMIT, PLAYER, SWAP_TIME, TARGET, World } from './world.ts';
import type { Intent, Trace, Vec3 } from './world.ts';
import './style.css';

/**
 * The camera. `fov` is the height of the view in degrees (wider on tall screens), and scoping
 * narrows it by `mgScope` or `sniperScope`. `back` and `side` place the third-person camera behind
 * your right shoulder, and `chase` places it behind the car.
 */
export const VIEW = {
  fov: 75, tallFov: 90, mgScope: 0.6, sniperScope: 0.2, sprint: 1.08,
  back: 4.2, side: 0.9, up: 0.45,
  chase: { back: 7, up: 2.8 },
};
/** The longest a frame may count for, so a hidden tab doesn't fire a burst when it comes back. */
const MAX_DT = 0.05;
/** How often the readout panel redraws, ms. */
const READOUT_MS = 66;
/** Seconds after you stop looking round in the car before the camera swings back behind it. */
const CAR_LOOK_RETURN = 1.2;

const HINTS: Record<Device, { foot: string; car: string }> = {
  keyboard: {
    foot: 'WASD or arrows move · mouse looks · click fires · right-click scopes · Space jumps · Shift sprints · Q, 1, 2 or wheel swaps · E gets in the car · V changes view',
    car: 'W/S or ↑/↓ gas and brake · A/D or ←/→ steer · Space handbrake · mouse looks round · E gets out · V changes view',
  },
  mouse: {
    foot: 'Mouse looks · click fires · right-click scopes · wheel swaps · WASD moves · Space jumps · E gets in the car · V changes view',
    car: 'W/S or ↑/↓ gas and brake · A/D or ←/→ steer · Space handbrake · mouse looks round · E gets out · V changes view',
  },
  touch: {
    foot: 'Left thumb moves · drag on the right to look · hold 🔥 to fire (drag it to aim) · ⤒ jumps · buttons swap, scope, change view and get in the car',
    car: 'Left thumb steers, push up for gas and down to brake · hold 🛑 to drift · drag on the right to look round · 🚗 gets out',
  },
  gamepad: {
    foot: 'Left stick moves · right stick looks · RT fires · LT scopes · A jumps · click left stick to sprint · X swaps · Y gets in the car · Back changes view',
    car: 'Left stick steers · RT or A gas · LT brake and reverse · B handbrake · right stick looks round · Y gets out · Back changes view',
  },
};

const BUTTON_LABELS: Record<ButtonName, [string, string]> = {
  fire: ['🔥', 'Fire'],
  jump: ['⤒', 'Jump'],
  scope: ['🔭', 'Scope'],
  swap: ['🔁', 'Swap weapon'],
  car: ['🚗', 'Get in or out of the car'],
  view: ['👁', 'First or third person'],
  handbrake: ['🛑', 'Handbrake'],
};

function el<K extends keyof HTMLElementTagNameMap>(tag: K, className: string, parent: HTMLElement, text = ''): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  node.className = className;
  if (text) node.textContent = text;
  parent.append(node);
  return node;
}

/** The simulation's ground is x by y with z up; three.js has y up, so y and z swap. */
const v3 = (p: Vec3, out = new THREE.Vector3()) => out.set(p.x, p.z, p.y);

/** A picture drawn on a canvas, for a texture. */
function paint(width: number, height: number, draw: (g: CanvasRenderingContext2D) => void): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  draw(canvas.getContext('2d')!);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

export const game: ClientGame<unknown, never> = {
  mount({ root, me, players }) {
    // First, because it throws if this device can't do 3D.
    // Chromebooks and 2-core laptops start with fewer pixels, no edge smoothing and no shadows.
    const modest = /\bCrOS\b/.test(navigator.userAgent) || (navigator.hardwareConcurrency || 8) <= 2;
    const renderer = new THREE.WebGLRenderer({ antialias: !modest, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(modest ? 1 : 1.75, window.devicePixelRatio || 1));
    renderer.shadowMap.enabled = !modest;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    const color = players.find((p) => p.id === me)?.color ?? '#ffd34d';
    const wrap = el('div', 'it3', root);
    const canvas = renderer.domElement;
    canvas.className = 'it3-canvas';
    canvas.setAttribute('aria-label', 'Test ground');
    wrap.append(canvas);
    // The touch move stick and every finger, drawn over the 3D view.
    const overlay = el('canvas', 'it3-overlay', wrap);
    const ink = overlay.getContext('2d')!;

    const scope = el('div', 'it3-scope', wrap);
    const crosshair = el('div', 'it3-cross', wrap);
    const prompt = el('div', 'it3-prompt', wrap);
    const hud = el('div', 'it3-hud', wrap);
    const status = el('div', 'it3-status', hud);
    const stats = el('div', 'it3-stats', hud);
    const hint = el('div', 'it3-hint', hud);

    const panel = el('div', 'it3-panel', wrap);
    const toggle = el('button', 'it3-toggle', panel, 'Inputs ▾');
    toggle.type = 'button';
    const readout = el('div', 'it3-readout', panel);
    toggle.addEventListener('click', (e) => {
      readout.hidden = !readout.hidden;
      toggle.textContent = readout.hidden ? 'Inputs ▸' : 'Inputs ▾';
      // Give the keyboard back to the game, or Space would press this again.
      if (e.detail > 0) toggle.blur();
    });

    const pad = el('div', 'it3-pad', wrap);
    const buttons = {} as Record<ButtonName, HTMLButtonElement>;
    for (const [name, [icon, label]] of Object.entries(BUTTON_LABELS) as [ButtonName, [string, string]][]) {
      const b = el('button', `it3-btn it3-btn-${name}`, pad, icon);
      b.type = 'button';
      b.tabIndex = -1;
      b.setAttribute('aria-label', label);
      buttons[name] = b;
    }

    const world = new World();
    const inputs = createInputs(canvas, buttons);
    // Touch buttons show on touch screens, and on anything once a finger is used.
    const coarse = matchMedia('(pointer: coarse)').matches;

    // --- The scene ---

    const scene = new THREE.Scene();
    const sky = new THREE.Color('#9fd4ff');
    scene.background = sky;
    scene.fog = new THREE.Fog(sky, 70, 170);
    scene.add(new THREE.HemisphereLight('#dff1ff', '#4a6b32', 1.6));
    const sun = new THREE.DirectionalLight('#fff4d8', 2.2);
    sun.position.set(FIELD.width / 2 - 30, 60, FIELD.height / 2 - 25);
    sun.target.position.set(FIELD.width / 2, 0, FIELD.height / 2);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    Object.assign(sun.shadow.camera, { left: -55, right: 55, top: 55, bottom: -55, near: 1, far: 160 });
    scene.add(sun, sun.target);
    const camera = new THREE.PerspectiveCamera(VIEW.fov, 1, 0.05, 260);
    scene.add(camera);

    // The ground: the same field as Input Test 2D, painted 10 pixels to the metre.
    const groundTex = paint(FIELD.width * 10, FIELD.height * 10, (g) => {
      g.scale(10, 10);
      g.fillStyle = '#5c9440';
      g.fillRect(0, 0, FIELD.width, FIELD.height);
      g.fillStyle = '#d8c48a';
      g.fillRect(0, 0, FIELD.width, 9);
      g.fillStyle = '#4b4f55';
      g.beginPath();
      g.roundRect(36, 22, 42, 26, 6);
      g.fill();
      g.strokeStyle = '#ffffff30';
      g.lineWidth = 0.08;
      g.beginPath();
      for (let x = 5; x < FIELD.width; x += 5) { g.moveTo(x, 0); g.lineTo(x, FIELD.height); }
      for (let y = 5; y < FIELD.height; y += 5) { g.moveTo(0, y); g.lineTo(FIELD.width, y); }
      g.stroke();
    });
    groundTex.anisotropy = renderer.capabilities.getMaxAnisotropy();
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(FIELD.width, FIELD.height), new THREE.MeshLambertMaterial({ map: groundTex }));
    ground.rotation.x = -Math.PI / 2;
    ground.position.set(FIELD.width / 2, 0, FIELD.height / 2);
    ground.receiveShadow = true;
    scene.add(ground);
    const outside = new THREE.Mesh(new THREE.PlaneGeometry(500, 500), new THREE.MeshLambertMaterial({ color: '#3f6b2c' }));
    outside.rotation.x = -Math.PI / 2;
    outside.position.set(FIELD.width / 2, -0.02, FIELD.height / 2);
    scene.add(outside);

    const wallMat = new THREE.MeshLambertMaterial({ color: '#2b4a1e' });
    const T = 0.5;
    for (const [w, d, x, z] of [
      [FIELD.width + 2 * T, T, FIELD.width / 2, -T / 2],
      [FIELD.width + 2 * T, T, FIELD.width / 2, FIELD.height + T / 2],
      [T, FIELD.height, -T / 2, FIELD.height / 2],
      [T, FIELD.height, FIELD.width + T / 2, FIELD.height / 2],
    ] as const) {
      const wall = new THREE.Mesh(new THREE.BoxGeometry(w, FIELD.wall, d), wallMat);
      wall.position.set(x, FIELD.wall / 2, z);
      wall.castShadow = wall.receiveShadow = true;
      scene.add(wall);
    }

    // Crates, a box per layer.
    const crateTex = paint(64, 64, (g) => {
      g.fillStyle = '#b07a3c';
      g.fillRect(0, 0, 64, 64);
      g.strokeStyle = '#6e4720';
      g.lineWidth = 6;
      g.strokeRect(3, 3, 58, 58);
      g.beginPath();
      g.moveTo(6, 6);
      g.lineTo(58, 58);
      g.stroke();
    });
    const crateGeo = new THREE.BoxGeometry(CRATE.size, CRATE.layer, CRATE.size);
    const crateMat = new THREE.MeshLambertMaterial({ map: crateTex });
    for (const c of world.crates) {
      for (let i = 0; i < c.layers; i++) {
        const box = new THREE.Mesh(crateGeo, crateMat);
        box.position.set(c.x, (i + 0.5) * CRATE.layer, c.y);
        box.castShadow = box.receiveShadow = true;
        scene.add(box);
      }
    }

    // Targets: a bullseye on a post that always turns to face you, with a health bar.
    const bullseye = paint(128, 128, (g) => {
      ['#e53935', '#fff', '#e53935', '#fff', '#e53935'].forEach((c, i) => {
        g.fillStyle = c;
        g.beginPath();
        g.arc(64, 64, 64 - i * 13, 0, Math.PI * 2);
        g.fill();
      });
    });
    const postGeo = new THREE.CylinderGeometry(0.07, 0.07, TARGET.height, 8);
    const postMat = new THREE.MeshLambertMaterial({ color: '#6e5a40' });
    const boardGeo = new THREE.CylinderGeometry(TARGET.radius, TARGET.radius, 0.08, 32);
    boardGeo.rotateX(Math.PI / 2);
    const edgeMat = new THREE.MeshLambertMaterial({ color: '#ddd' });
    const barGeo = new THREE.PlaneGeometry(1.6, 0.14);
    const barBackMat = new THREE.MeshBasicMaterial({ color: '#000', transparent: true, opacity: 0.5 });
    const barMat = new THREE.MeshBasicMaterial({ color: '#7cff6b' });
    const targets = world.targets.map((t) => {
      const group = new THREE.Group();
      group.position.set(t.x, 0, t.y);
      const post = new THREE.Mesh(postGeo, postMat);
      post.position.y = TARGET.height / 2;
      post.castShadow = true;
      const board = new THREE.Group();
      board.position.y = TARGET.height;
      const face = new THREE.MeshLambertMaterial({ map: bullseye, emissive: '#ffffff', emissiveIntensity: 0 });
      const disc = new THREE.Mesh(boardGeo, [edgeMat, face, face]);
      disc.castShadow = true;
      const back = new THREE.Mesh(barGeo, barBackMat);
      back.position.y = TARGET.radius + 0.25;
      const bar = new THREE.Mesh(barGeo, barMat);
      bar.position.set(0, TARGET.radius + 0.25, 0.01);
      board.add(disc, back, bar);
      group.add(post, board);
      scene.add(group);
      return { board, face, bar };
    });

    const coneGeo = new THREE.ConeGeometry(CONE.radius, CONE.height, 16);
    const coneMat = new THREE.MeshLambertMaterial({ color: '#ff8c1a' });
    const cones = world.cones.map(() => {
      const cone = new THREE.Mesh(coneGeo, coneMat);
      cone.castShadow = true;
      scene.add(cone);
      return cone;
    });

    // The car: +x is its front, so it turns by -angle round three.js's y.
    const car = new THREE.Group();
    const paintMat = new THREE.MeshLambertMaterial({ color: '#d93a3a' });
    const body = new THREE.Mesh(new THREE.BoxGeometry(CAR.length, 0.7, CAR.width), paintMat);
    body.position.y = 0.6;
    const cabin = new THREE.Mesh(new THREE.BoxGeometry(2, 0.6, 1.8), new THREE.MeshLambertMaterial({ color: '#9fd8ff', transparent: true, opacity: 0.55 }));
    cabin.position.set(-0.3, 1.25, 0);
    const lampMat = new THREE.MeshBasicMaterial({ color: '#fffbe0' });
    const lamps = [-0.65, 0.65].map((z) => {
      const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.18, 0.4), lampMat);
      lamp.position.set(CAR.length / 2, 0.7, z);
      return lamp;
    });
    const wheelGeo = new THREE.CylinderGeometry(0.38, 0.38, 0.3, 16);
    wheelGeo.rotateX(Math.PI / 2);
    const wheelMat = new THREE.MeshLambertMaterial({ color: '#1a1a1a' });
    const wheels = ([[1.3, -1, true], [1.3, 1, true], [-1.3, -1, false], [-1.3, 1, false]] as const).map(([x, z, front]) => {
      const pivot = new THREE.Group();
      pivot.position.set(x, 0.38, z);
      const wheel = new THREE.Mesh(wheelGeo, wheelMat);
      wheel.castShadow = true;
      pivot.add(wheel);
      car.add(pivot);
      return { pivot, wheel, front };
    });
    const driver = new THREE.Mesh(new THREE.SphereGeometry(0.28, 16, 12), new THREE.MeshLambertMaterial({ color }));
    driver.position.set(-0.2, 1.25, -0.4);
    body.castShadow = cabin.castShadow = true;
    car.add(body, cabin, ...lamps, driver);
    scene.add(car);

    // You, seen in third person: +x is the way you face.
    const avatar = new THREE.Group();
    const skin = new THREE.MeshLambertMaterial({ color });
    const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.32, 0.8, 6, 12), skin);
    torso.position.y = 0.75;
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.24, 16, 12), skin);
    head.position.y = PLAYER.eye - 0.05;
    const arms = new THREE.Group();
    arms.position.y = PLAYER.eye - 0.2;
    const gunMat = new THREE.MeshLambertMaterial({ color: '#222' });
    const thirdMg = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.14, 0.12), gunMat);
    thirdMg.position.set(0.4, 0, 0.25);
    const thirdSniper = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.08, 0.07), gunMat);
    thirdSniper.position.set(0.55, 0, 0.25);
    arms.add(thirdMg, thirdSniper);
    torso.castShadow = head.castShadow = thirdMg.castShadow = thirdSniper.castShadow = true;
    avatar.add(torso, head, arms);
    scene.add(avatar);

    // Your gun in first person, held at the bottom right of the view.
    const held = new THREE.Group();
    held.scale.setScalar(0.5);
    const heldMat = new THREE.MeshLambertMaterial({ color: '#2a2a2a' });
    const heldMg = new THREE.Group();
    const mgBody = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.12, 0.5), heldMat);
    const mgBarrel = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.3, 8), heldMat);
    mgBarrel.rotation.x = Math.PI / 2;
    mgBarrel.position.set(0, 0.02, -0.38);
    heldMg.add(mgBody, mgBarrel);
    const heldSniper = new THREE.Group();
    const snBody = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.08, 0.9), heldMat);
    snBody.position.z = -0.15;
    const snScope = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.3, 12), new THREE.MeshLambertMaterial({ color: '#111' }));
    snScope.rotation.x = Math.PI / 2;
    snScope.position.set(0, 0.08, -0.1);
    heldSniper.add(snBody, snScope);
    const flashMat = new THREE.MeshBasicMaterial({ color: '#ffd84d', transparent: true, opacity: 0.9 });
    const flash = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 6), flashMat);
    held.add(heldMg, heldSniper, flash);
    camera.add(held);

    // Bullets as short streaks, all in one set of lines.
    const MAX_BULLETS = 160;
    const bulletPos = new Float32Array(MAX_BULLETS * 6);
    const bulletGeo = new THREE.BufferGeometry();
    bulletGeo.setAttribute('position', new THREE.BufferAttribute(bulletPos, 3));
    const bulletLines = new THREE.LineSegments(bulletGeo, new THREE.LineBasicMaterial({ color: '#ffe066' }));
    bulletLines.frustumCulled = false;
    scene.add(bulletLines);

    // Sniper shots leave a fading line.
    const traceGeo = new THREE.CylinderGeometry(0.03, 0.03, 1, 6);
    traceGeo.translate(0, 0.5, 0);
    const traceMeshes = new Map<Trace, THREE.Mesh<THREE.CylinderGeometry, THREE.MeshBasicMaterial>>();
    const UP = new THREE.Vector3(0, 1, 0);

    // --- Sizing ---

    let baseFov = VIEW.fov;
    let overlayDpr = 1;
    let overlayDirty = false;
    const resize = () => {
      const width = wrap.clientWidth;
      const height = wrap.clientHeight;
      if (!width || !height) return;
      renderer.setSize(width, height, false);
      overlayDpr = Math.min(2, devicePixelRatio || 1);
      overlay.width = Math.round(width * overlayDpr);
      overlay.height = Math.round(height * overlayDpr);
      camera.aspect = width / height;
      baseFov = width < height ? VIEW.tallFov : VIEW.fov;
      camera.updateProjectionMatrix();
    };
    const observer = new ResizeObserver(resize);
    observer.observe(wrap);
    resize();

    // --- Each frame ---

    let view: 'first' | 'third' = 'first';
    let last = performance.now();
    let lastReadout = 0;
    let frame = 0;
    let fov = baseFov;
    /** Looking round from the car: an offset from straight ahead, and how long since you last moved it. */
    const carLook = { yaw: 0, pitch: 0, idle: 0 };
    const chase = new THREE.Vector3();
    let chaseReady = false;
    let hitShown = 0;
    let flashShown = 0;
    let kick = 0;
    let bob = 0;
    let wheelSpin = 0;
    let shownWeapon = world.weapon;
    let swapDip = 0;
    const tmp = new THREE.Vector3();
    const tmp2 = new THREE.Vector3();

    function loop(now: number) {
      frame = requestAnimationFrame(loop);
      const dt = Math.min(MAX_DT, (now - last) / 1000);
      last = now;
      const intent = inputs.read(dt, world.inCar, fov / baseFov);
      if (intent.view) view = view === 'first' ? 'third' : 'first';
      const wasInCar = world.inCar;
      world.step(dt, intent);
      for (const e of world.events) {
        if (e === 'mg') { inputs.rumble(0.15, 0.4, 40); flashShown = 0.04; kick = 0.04; }
        if (e === 'sniper') { inputs.rumble(0.8, 0.5, 120); flashShown = 0.06; kick = 0.12; }
        if (e === 'hit') hitShown = 0.15;
        if (e === 'pop') inputs.rumble(0.5, 0.8, 90);
        if (e === 'bump') inputs.rumble(1, 0.6, 160);
        if (e === 'land') inputs.rumble(0.2, 0.1, 50);
      }
      if (world.inCar && !wasInCar) {
        Object.assign(carLook, { yaw: 0, pitch: 0, idle: 0 });
        chaseReady = false;
      }
      hitShown = Math.max(0, hitShown - dt);
      flashShown = Math.max(0, flashShown - dt);
      kick *= Math.exp(-14 * dt);

      placeCamera(dt, intent);
      placeThings(dt, intent);
      renderer.render(scene, camera);
      drawTouches();

      wrap.classList.toggle('is-touch', coarse || inputs.last === 'touch');
      wrap.classList.toggle('is-driving', world.inCar);
      buttons.scope.classList.toggle('is-on', inputs.touchScope);
      for (const name of ['fire', 'jump', 'handbrake'] as const) buttons[name].classList.toggle('is-on', inputs.touchHeld.has(name));
      if (now - lastReadout > READOUT_MS) {
        lastReadout = now;
        drawHud();
        drawReadout(inputs, world, view, readout);
      }
    }
    frame = requestAnimationFrame(loop);

    /** Whether you're looking through the sniper's scope, which is always from your eyes. */
    const sniperScoped = () => !world.inCar && world.scoped && world.weapon === 'sniper';

    function placeCamera(dt: number, intent: Intent) {
      // Zoom eases in and out.
      const goal = baseFov * (world.inCar ? 1 : world.scoped ? (world.weapon === 'sniper' ? VIEW.sniperScope : VIEW.mgScope) : world.sprinting ? VIEW.sprint : 1);
      fov += (goal - fov) * (1 - Math.exp(-14 * dt));
      if (Math.abs(camera.fov - fov) > 0.01) {
        camera.fov = fov;
        camera.updateProjectionMatrix();
      }

      if (world.inCar) {
        world.aimFrom = null;
        const c = world.car;
        // Look round from the car, and it swings back once you stop.
        if (intent.look[0] || intent.look[1]) {
          carLook.yaw = Math.max(-Math.PI, Math.min(Math.PI, carLook.yaw + intent.look[0]));
          carLook.pitch = Math.max(-0.8, Math.min(0.8, carLook.pitch + intent.look[1]));
          carLook.idle = 0;
        } else if ((carLook.idle += dt) > CAR_LOOK_RETURN) {
          const k = Math.exp(-3 * dt);
          carLook.yaw *= k;
          carLook.pitch *= k;
        }
        const yaw = c.angle + carLook.yaw;
        if (view === 'first') {
          // The driver's seat, on the left.
          const [fx, fy] = [Math.cos(c.angle), Math.sin(c.angle)];
          const seat = { x: c.x - fx * 0.2 + fy * 0.4, y: c.y - fy * 0.2 - fx * 0.4, z: 1.3 };
          v3(seat, camera.position);
          camera.lookAt(v3(addTo(seat, lookDir(yaw, carLook.pitch - 0.06)), tmp));
        } else {
          const d = lookDir(yaw, 0);
          const goalAt = v3({ x: c.x - d.x * VIEW.chase.back, y: c.y - d.y * VIEW.chase.back, z: VIEW.chase.up - carLook.pitch * 3 }, tmp2);
          if (!chaseReady) chase.copy(goalAt);
          chase.lerp(goalAt, 1 - Math.exp(-6 * dt));
          chase.y = Math.max(0.4, chase.y);
          chaseReady = true;
          camera.position.copy(chase);
          camera.lookAt(v3({ x: c.x + d.x * 2, y: c.y + d.y * 2, z: 1 }, tmp));
        }
        return;
      }

      const p = world.player;
      const dir = lookDir(p.yaw, p.pitch);
      const eye = world.eye;
      const moving = p.onGround && Math.hypot(p.vx, p.vy) > 0.5;
      bob = moving ? bob + dt * Math.hypot(p.vx, p.vy) * 1.6 : bob * Math.exp(-10 * dt);
      if (view === 'first' || sniperScoped()) {
        world.aimFrom = null;
        const at = { ...eye, z: eye.z + (sniperScoped() ? 0 : Math.sin(bob * 2) * 0.035) };
        v3(at, camera.position);
        camera.lookAt(v3(addTo(at, dir), tmp));
        return;
      }
      // Over your right shoulder, pulled in if something is between you and it.
      const right = { x: -Math.sin(p.yaw), y: Math.cos(p.yaw), z: 0 };
      const want = {
        x: eye.x - dir.x * VIEW.back + right.x * VIEW.side,
        y: eye.y - dir.y * VIEW.back + right.y * VIEW.side,
        z: eye.z - dir.z * VIEW.back + VIEW.up,
      };
      const off = { x: want.x - eye.x, y: want.y - eye.y, z: want.z - eye.z };
      const len = Math.hypot(off.x, off.y, off.z);
      const unit = { x: off.x / len, y: off.y / len, z: off.z / len };
      const room = Math.max(0.3, world.cast(eye, unit, len).dist - 0.25);
      const at = { x: eye.x + unit.x * room, y: eye.y + unit.y * room, z: Math.max(0.25, eye.z + unit.z * room) };
      world.aimFrom = at;
      v3(at, camera.position);
      camera.lookAt(v3(addTo(at, dir), tmp));
    }

    function placeThings(dt: number, intent: Intent) {
      const p = world.player;
      for (const [i, t] of world.targets.entries()) {
        const view3 = targets[i]!;
        view3.board.visible = t.down === 0;
        view3.board.rotation.y = Math.atan2(camera.position.x - t.x, camera.position.z - t.y);
        view3.face.emissiveIntensity = t.flash > 0 ? 0.9 : 0;
        const share = t.hp / TARGET.hp;
        view3.bar.scale.x = Math.max(0.001, share);
        view3.bar.position.x = -0.8 * (1 - share);
      }
      world.cones.forEach((k, i) => cones[i]!.position.set(k.x, CONE.height / 2, k.y));

      const c = world.car;
      car.position.set(c.x, 0, c.y);
      car.rotation.y = -c.angle;
      const forward = c.vx * Math.cos(c.angle) + c.vy * Math.sin(c.angle);
      wheelSpin -= (forward * dt) / 0.38;
      const steer = world.inCar ? Math.max(-1, Math.min(1, intent.steer)) : 0;
      for (const w of wheels) {
        w.wheel.rotation.z = wheelSpin;
        if (w.front) w.pivot.rotation.y = -steer * 0.5;
      }
      driver.visible = world.inCar && view === 'third';

      const firstPerson = !world.inCar && (view === 'first' || sniperScoped());
      avatar.visible = !world.inCar && !firstPerson;
      avatar.position.set(p.x, p.z, p.y);
      avatar.rotation.y = -p.yaw;
      arms.rotation.z = p.pitch;
      thirdMg.visible = world.weapon === 'mg';
      thirdSniper.visible = world.weapon === 'sniper';

      // The gun in your hands: hidden in the scope, kicked back by shots, and bobbing as you walk.
      held.visible = firstPerson && !sniperScoped();
      heldMg.visible = world.weapon === 'mg';
      heldSniper.visible = world.weapon === 'sniper';
      const scopedMg = world.scoped && world.weapon === 'mg';
      held.position.set(scopedMg ? 0 : 0.2, (scopedMg ? -0.1 : -0.2) + Math.abs(Math.cos(bob)) * 0.008, -0.5 + kick);
      held.rotation.x = kick * 1.5;
      // A swap dips the new gun in from below.
      if (world.weapon !== shownWeapon) {
        shownWeapon = world.weapon;
        swapDip = SWAP_TIME;
      }
      swapDip = Math.max(0, swapDip - dt);
      held.position.y -= swapDip * 1.2;
      flash.visible = flashShown > 0;
      flash.position.set(0, 0.02, world.weapon === 'mg' ? -0.56 : -0.62);

      // Bullets.
      let n = 0;
      for (const b of world.bullets) {
        if (n >= MAX_BULLETS) break;
        const o = n * 6;
        bulletPos.set([b.x, b.z, b.y, b.x - b.vx * 0.02, b.z - b.vz * 0.02, b.y - b.vy * 0.02], o);
        n++;
      }
      bulletGeo.setDrawRange(0, n * 2);
      bulletGeo.attributes.position!.needsUpdate = true;

      // Sniper traces.
      const live = new Set(world.traces);
      for (const [tr, mesh] of traceMeshes) {
        if (live.has(tr)) continue;
        scene.remove(mesh);
        mesh.material.dispose();
        traceMeshes.delete(tr);
      }
      for (const tr of world.traces) {
        let mesh = traceMeshes.get(tr);
        if (!mesh) {
          mesh = new THREE.Mesh(traceGeo, new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true }));
          const from = v3(tr.from);
          const to = v3(tr.to, tmp);
          const along = to.clone().sub(from);
          mesh.position.copy(from);
          mesh.scale.set(1, Math.max(0.01, along.length()), 1);
          mesh.quaternion.setFromUnitVectors(UP, along.normalize());
          scene.add(mesh);
          traceMeshes.set(tr, mesh);
        }
        mesh.material.opacity = tr.life / 0.3;
      }
    }

    function drawTouches() {
      const busy = inputs.stick !== null || inputs.fingers.size > 0;
      if (!busy && !overlayDirty) return;
      ink.setTransform(1, 0, 0, 1, 0, 0);
      ink.clearRect(0, 0, overlay.width, overlay.height);
      overlayDirty = busy;
      if (!busy) return;
      ink.setTransform(overlayDpr, 0, 0, overlayDpr, 0, 0);
      const s = inputs.stick;
      if (s) {
        ink.fillStyle = '#ffffff22';
        ink.strokeStyle = '#ffffff88';
        ink.lineWidth = 2;
        ink.beginPath();
        ink.arc(s.x0, s.y0, STICK_RADIUS, 0, Math.PI * 2);
        ink.fill();
        ink.stroke();
        const dx = s.x - s.x0;
        const dy = s.y - s.y0;
        const d = Math.hypot(dx, dy);
        const k = d > STICK_RADIUS ? STICK_RADIUS / d : 1;
        ink.fillStyle = '#ffffffcc';
        ink.beginPath();
        ink.arc(s.x0 + dx * k, s.y0 + dy * k, 24, 0, Math.PI * 2);
        ink.fill();
      }
      ink.font = '700 12px system-ui, sans-serif';
      ink.textAlign = 'center';
      let n = 1;
      for (const f of inputs.fingers.values()) {
        ink.strokeStyle = '#7cf';
        ink.lineWidth = 3;
        ink.beginPath();
        ink.arc(f.x, f.y, 30, 0, Math.PI * 2);
        ink.stroke();
        ink.fillStyle = '#7cf';
        ink.fillText(String(n++), f.x, f.y - 36);
      }
    }

    function drawHud() {
      const viewName = view === 'first' ? 'first person' : 'third person';
      if (world.inCar) {
        status.textContent = `🚗 Driving · ${Math.round(world.carSpeed * 3.6)} km/h · ${viewName}`;
      } else if (world.weapon === 'mg') {
        status.textContent = `🔫 Machine gun${world.scoped ? ' · scoped' : ''}${world.sprinting ? ' · sprinting' : ''} · ${viewName}`;
      } else {
        status.textContent = `🎯 Sniper rifle${world.scoped ? ' · scoped' : ''}${world.sprinting ? ' · sprinting' : ''}${swapDip > 0 ? ' · swapping…' : world.cooldown > 0 ? ' · reloading…' : ''} · ${viewName}`;
      }
      stats.textContent = `Shots ${world.stats.shots} · Hits ${world.stats.hits} · Targets popped ${world.stats.pops} · Jumps ${world.stats.jumps}`;
      const device = inputs.last ?? (coarse ? 'touch' : 'keyboard');
      hint.textContent = HINTS[device][world.inCar ? 'car' : 'foot'];

      scope.hidden = !sniperScoped();
      scope.classList.toggle('is-reloading', world.cooldown > 0);
      crosshair.hidden = world.inCar || sniperScoped();
      crosshair.classList.toggle('is-hit', hitShown > 0);
      crosshair.classList.toggle('is-scoped', world.scoped);

      // Tell the player they can get in, or how to look round with the mouse.
      const p = world.player;
      const key = device === 'gamepad' ? 'Y' : device === 'touch' ? '🚗' : 'E';
      if (!world.inCar && Math.hypot(p.x - world.car.x, p.y - world.car.y) <= CAR.enterRange && p.z < CAR.height) {
        prompt.textContent = `Press ${key} to drive`;
      } else if (!coarse && (device === 'mouse' || device === 'keyboard') && !inputs.mouse.locked) {
        prompt.textContent = 'Click to look round with the mouse · Esc lets go';
      } else {
        prompt.textContent = '';
      }
      prompt.hidden = prompt.textContent === '';
    }

    return {
      update() { /* Nothing comes from the server: the whole test ground runs here. */ },
      destroy() {
        cancelAnimationFrame(frame);
        observer.disconnect();
        inputs.destroy();
        const textures = new Set<THREE.Texture>();
        scene.traverse((o) => {
          const mesh = o as THREE.Mesh;
          if (!mesh.geometry) return;
          mesh.geometry.dispose();
          for (const m of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) {
            const map = (m as THREE.MeshLambertMaterial).map;
            if (map) textures.add(map);
            m.dispose();
          }
        });
        textures.forEach((t) => t.dispose());
        renderer.dispose();
        renderer.forceContextLoss();
        wrap.remove();
      },
    };
  },
};

const addTo = (a: Vec3, b: Vec3): Vec3 => ({ x: a.x + b.x, y: a.y + b.y, z: a.z + b.z });

/** Fills the readout panel with what every device is doing right now. */
function drawReadout(inputs: Inputs, world: World, view: string, into: HTMLElement) {
  const m = inputs.mouse;
  const moved = m.moved;
  if (into.hidden) {
    moved[0] = moved[1] = 0;
    return;
  }
  const rows: HTMLElement[] = [];
  const row = (label: string, ...parts: (string | HTMLElement)[]) => {
    const r = document.createElement('div');
    r.className = 'it3-row';
    const b = document.createElement('b');
    b.textContent = label;
    r.append(b, ...parts);
    rows.push(r);
    return r;
  };
  const chip = (text: string, on: boolean) => {
    const c = document.createElement('span');
    c.className = on ? 'it3-chip is-on' : 'it3-chip';
    c.textContent = text;
    return c;
  };

  row('Last used', inputs.last ?? 'nothing yet');
  row('Keys', ...(inputs.keys.size ? [...inputs.keys.values()].map((k) => chip(k, true)) : ['—']));

  const wheel = performance.now() - m.wheelAt < 300 ? (m.wheel < 0 ? ' · wheel ↑' : ' · wheel ↓') : '';
  const where = m.locked ? ` locked${m.raw ? ' (raw)' : ''}` : m.inside ? ` ${Math.round(m.x)}, ${Math.round(m.y)}` : ' off the screen';
  row('Mouse', chip('L', (m.buttons & 1) !== 0), chip('M', (m.buttons & 4) !== 0), chip('R', (m.buttons & 2) !== 0),
    `${where} · moved ${moved[0]}, ${moved[1]}${wheel}`);
  moved[0] = moved[1] = 0;

  const fingers = [...inputs.fingers.values()];
  row('Touch', fingers.length ? fingers.map((f, i) => `#${i + 1} ${Math.round(f.x)}, ${Math.round(f.y)}`).join(' · ') : '—');

  if (!inputs.padsSupported) {
    row('Controllers', 'The browser only offers them on https or localhost');
  } else if (inputs.pads.length === 0) {
    row('Controllers', 'None yet: press a button on one to wake it up');
  }
  for (const p of inputs.pads) {
    row(`Pad ${p.index + 1}`, `${p.id.slice(0, 48)}${p.mapping === 'standard' ? '' : ' (not standard layout)'}`);
    const axes = p.axes.map((v, i) => {
      const bar = document.createElement('span');
      bar.className = 'it3-axis';
      bar.title = `Axis ${i}: ${v.toFixed(2)}`;
      const fill = document.createElement('i');
      fill.style.left = `${50 + Math.min(0, v) * 50}%`;
      fill.style.width = `${Math.abs(v) * 50}%`;
      bar.append(fill);
      return bar;
    });
    row('Axes', ...axes, ` ${p.axes.map((v) => v.toFixed(2)).join(' ')}`);
    row('Buttons', ...p.buttons.map((b, i) => {
      const name = p.mapping === 'standard' ? (BUTTON_NAMES[i] ?? String(i)) : String(i);
      return chip(b.value > 0 && b.value < 1 ? `${name} ${b.value.toFixed(1)}` : name, b.pressed || b.value > 0.1);
    }));
  }

  const degrees = (a: number) => ((Math.round((a * 180) / Math.PI) % 360) + 360) % 360;
  const p = world.player;
  const { x, y } = world.position;
  row('Game', world.inCar
    ? `driving at ${x.toFixed(1)}, ${y.toFixed(1)} · ${Math.round(world.carSpeed * 3.6)} km/h · facing ${degrees(world.car.angle)}° · ${view} person`
    : `on foot at ${x.toFixed(1)}, ${y.toFixed(1)}, ${p.z.toFixed(1)} m up · facing ${degrees(p.yaw)}° · looking ${Math.round((p.pitch * 180) / Math.PI)}° of ${Math.round((PITCH_LIMIT * 180) / Math.PI)} · ${view} person`);
  into.replaceChildren(...rows);
}
