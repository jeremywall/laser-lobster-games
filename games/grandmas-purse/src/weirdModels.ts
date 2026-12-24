import * as THREE from 'three';
import { createFace } from './faces.ts';
import { clamp } from './purse.ts';
import { ball, facingCamera, glassy, matte, paper, part, shiny } from './shapes.ts';
import type { Model } from './shapes.ts';

/** The items that shouldn't be in a purse at all. Like the rest (see models.ts), they go toward +z. */

const rod = (radius: number, length: number) => new THREE.CapsuleGeometry(radius, length, 5, 12);

/** A fish swimming round a tied-up plastic bag of water, which sloshes about. */
function createGoldfish(): Model {
  const body = new THREE.Group();
  const bag = new THREE.Group();
  body.add(bag);
  const orange = shiny(0xff7a10, 0x8a3000);
  const fin = new THREE.MeshLambertMaterial({ color: 0xffc04a, emissive: 0x402000, side: THREE.DoubleSide });
  const fish = new THREE.Group();
  part(fish, ball, orange, [0, 0, 0], [0.19, 0.2, 0.28]);
  part(fish, ball, matte(0xffd9a0), [0, -0.09, 0.03], [0.15, 0.13, 0.21]);
  const tail = part(fish, new THREE.ConeGeometry(0.2, 0.3, 4), fin, [0, 0.02, -0.36], [0.35, 1, 1]);
  tail.rotation.x = Math.PI / 2;
  const top = part(fish, new THREE.ConeGeometry(0.12, 0.2, 4), fin, [0, 0.23, -0.05], [0.3, 1, 1.2]);
  top.rotation.x = -0.5;
  const face = createFace({ size: 0.8 });
  face.group.position.set(0, 0.07, 0.24);
  fish.add(face.group);
  fish.scale.setScalar(1.35);
  bag.add(fish);
  const water = part(bag, ball, glassy(0x2f9be8, 0.24, 0x04202e), [0, 0.4, 0], [0.53, 0.38, 0.5]);
  water.renderOrder = 1;
  part(bag, ball, glassy(0xd8f4ff, 0.16, 0x102028), [0, 0.5, 0], [0.58, 0.52, 0.55]).renderOrder = 2;
  // Tied at the top with red string.
  part(bag, new THREE.ConeGeometry(0.24, 0.3, 14, 1, true).rotateX(Math.PI), glassy(0xe6f8ff, 0.5, 0x182830), [0, 1.2, 0]).renderOrder = 2;
  part(bag, new THREE.TorusGeometry(0.09, 0.05, 8, 16).rotateX(Math.PI / 2), matte(0xe8324a), [0, 1.03, 0]);
  return {
    body,
    faces: [face],
    pose({ gone, pace, time, trick }, yaw) {
      const slosh = Math.sin(gone * 3.2) * 0.26 * pace + Math.sin(time * 2.4) * 0.05;
      bag.rotation.set(0.12 * pace, 0, slosh);
      bag.scale.set(1 + slosh * 0.12, 1 - Math.abs(slosh) * 0.15 + (trick ? 0.15 : 0), 1 - slosh * 0.12);
      water.rotation.z = -slosh * 1.6;
      // Round and round in there, though its face shows more often than not.
      const swim = Math.sin(time * 1.1) * 0.7;
      fish.position.set(Math.sin(time * 1.1) * 0.12, 0.42 + Math.sin(time * 2.1) * 0.05, 0.08);
      fish.rotation.y = -Math.sin(yaw) * 0.2 + swim;
      tail.rotation.z = Math.sin(time * 12) * 0.5;
    },
  };
}

/** Grandma's husband, about as tall as a lipstick. */
function createGrandpa(): Model {
  const body = new THREE.Group();
  const skin = matte(0xf6c7a4);
  const [wool, pants, white, dark] = [matte(0x4f9a5b), matte(0x7a5a3a), matte(0xfafafa), matte(0x3a2618)];
  const legs = [-1, 1].map((side) => {
    const leg = new THREE.Group();
    leg.position.set(side * 0.14, 0.36, 0);
    part(leg, rod(0.095, 0.16), pants, [0, -0.13, 0]);
    part(leg, ball, dark, [0, -0.29, 0.06], [0.12, 0.075, 0.18]);
    body.add(leg);
    return leg;
  });
  const upper = new THREE.Group();
  upper.position.y = 0.34;
  body.add(upper);
  part(upper, ball, wool, [0, 0.2, 0], [0.31, 0.3, 0.27]);
  part(upper, ball, white, [0, 0.27, 0.13], [0.13, 0.2, 0.15]);
  part(upper, new THREE.ConeGeometry(0.055, 0.2, 4), matte(0xd9304f), [0, 0.24, 0.285]);
  for (const y of [0.06, 0.16]) part(upper, ball, matte(0xffd25e), [0.1, y, 0.255], [0.03, 0.03, 0.02]);
  const head = new THREE.Group();
  head.position.y = 0.68;
  upper.add(head);
  part(head, ball, skin, [0, 0, 0], [0.3, 0.29, 0.28]);
  part(head, ball, skin, [0, -0.03, 0.3], [0.075, 0.07, 0.08]);
  for (const side of [-1, 1]) {
    part(head, ball, white, [side * 0.28, 0.03, -0.05], [0.1, 0.13, 0.14]);
    // A grand mustache.
    part(head, ball, white, [side * 0.1, -0.12, 0.27], [0.13, 0.06, 0.06]).rotation.z = side * -0.35;
    part(head, ball, white, [side * 0.12, 0.19, 0.25], [0.08, 0.028, 0.04]).rotation.z = side * -0.25;
  }
  // A flat cap.
  part(head, ball, matte(0x8a6a4a), [0, 0.2, -0.1], [0.32, 0.15, 0.27]);
  part(head, ball, matte(0x74573b), [0, 0.27, 0.12], [0.2, 0.03, 0.12]);
  const face = createFace({ mouth: false, size: 0.72, gap: 0.14 });
  face.group.position.set(0, 0.07, 0.24);
  head.add(face.group);
  const arms = [-1, 1].map((side) => {
    const arm = new THREE.Group();
    arm.position.set(side * 0.29, 0.36, 0);
    part(arm, rod(0.075, 0.2), wool, [side * 0.03, -0.12, 0.04]);
    part(arm, ball, skin, [side * 0.05, -0.29, 0.07], [0.085, 0.085, 0.085]);
    upper.add(arm);
    return arm;
  });
  const cane = new THREE.Group();
  cane.position.set(0.05, -0.29, 0.09);
  part(cane, new THREE.CylinderGeometry(0.035, 0.03, 0.62, 8), dark, [0, -0.13, 0.03]);
  part(cane, new THREE.TorusGeometry(0.085, 0.035, 8, 14, Math.PI), dark, [-0.085, 0.18, 0.03]);
  arms[1]!.add(cane);
  return {
    body,
    faces: [face],
    pose({ gone, pace, time, trick }) {
      const stride = Math.sin(gone * 6.5);
      legs.forEach((leg, i) => { leg.rotation.x = (i ? 1 : -1) * stride * 0.75 * pace; });
      upper.position.y = 0.34 + Math.abs(stride) * 0.05 * pace;
      upper.rotation.set(-0.12 + 0.16 * pace, 0, stride * 0.07 * pace);
      arms[0]!.rotation.x = stride * 0.7 * pace - (trick ? 1.2 : 0);
      // Up over his head, and shaken at everyone.
      arms[1]!.rotation.set(trick ? -2.5 + Math.sin(time * 26) * 0.4 : -0.25 - stride * 0.35 * pace, 0, trick ? Math.sin(time * 21) * 0.5 : 0.1);
      cane.rotation.x = trick ? -1.3 : 0.25;
      // Looking up, so his face shows from above.
      head.rotation.set(-0.5, 0, trick ? Math.sin(time * 26) * 0.08 : Math.sin(time * 1.4) * 0.05);
      body.scale.setScalar(1.14);
    },
  };
}

/** A little pink clasp purse. Its mouth is full of teeth. */
function createPurse(): Model {
  const body = new THREE.Group();
  const [pink, gold] = [shiny(0xff5fa8, 0x3a0a20), shiny(0xffcf4a, 0x3a2600)];
  const [red, white] = [matte(0x7a1030), matte(0xfffdf4)];
  const half = (up: boolean) => new THREE.SphereGeometry(1, 26, 12, 0, Math.PI * 2, up ? 0 : Math.PI / 2, Math.PI / 2);
  const size: [number, number, number] = [0.58, 0.44, 0.46];
  const lower = new THREE.Group();
  const upper = new THREE.Group();
  /** The hinge is at the back. */
  upper.position.set(0, 0.46, -0.42);
  body.add(lower, upper);
  part(lower, half(false), pink, [0, 0.46, 0], size);
  part(lower, new THREE.CylinderGeometry(0.96, 0.96, 0.02, 26), red, [0, 0.45, 0], [size[0], 1, size[2]]);
  part(upper, half(true), pink, [0, 0, 0.42], [size[0], 0.36, size[2]]);
  part(upper, new THREE.CylinderGeometry(0.96, 0.96, 0.02, 26), red, [0, 0.012, 0.42], [size[0], 1, size[2]]);
  const tooth = new THREE.ConeGeometry(0.06, 0.14, 4);
  for (let i = 0; i < 9; i++) {
    const a = (i / 8 - 0.5) * 2.5;
    const [x, z] = [Math.sin(a) * size[0] * 0.92, Math.cos(a) * size[2] * 0.92];
    if (i % 2) part(lower, tooth.clone(), white, [x, 0.5, z]);
    else part(upper, tooth.clone().rotateX(Math.PI), white, [x, -0.04, z + 0.42]);
  }
  tooth.dispose();
  for (const [into, y, z] of [[lower, 0.46, 0], [upper, 0, 0.42]] as const) {
    part(into, new THREE.TorusGeometry(1, 0.05, 8, 40).rotateX(Math.PI / 2), gold, [0, y, z], [size[0], 0.9, size[2]]);
  }
  // The clasp, and a handle.
  for (const side of [-1, 1]) part(upper, ball, gold, [side * 0.06, 0.05, 0.9], [0.075, 0.075, 0.075]);
  part(upper, new THREE.TorusGeometry(0.24, 0.045, 8, 22, Math.PI), gold, [0, 0.32, 0.3]);
  const face = createFace({ mouth: false, gap: 0.17 });
  face.group.position.set(0, 0.32, 0.66);
  upper.add(face.group);
  return {
    body,
    faces: [face],
    pose({ gone, pace, time, trick, full }) {
      const open = trick && !full ? 0.75 + Math.sin(time * 18) * 0.12 : Math.max(0, Math.sin(gone * 4.4)) * 0.16 * pace + 0.04;
      upper.rotation.x = -open;
      // Whoever's in there is kicking.
      const bulge = full ? 1.24 + Math.sin(time * 24) * 0.07 : 1;
      body.scale.set(bulge, full ? 1.14 + Math.sin(time * 19) * 0.07 : 1, bulge);
      body.rotation.z = Math.sin(gone * 4.4) * 0.16 * pace + (full ? Math.sin(time * 21) * 0.09 : 0);
      body.position.y = 0.02 + Math.abs(Math.sin(gone * 4.4)) * 0.08 * pace;
    },
  };
}

/** A very old ham and cheese sandwich, with mold, and flies. */
function createSandwich(): Model {
  const body = new THREE.Group();
  const slice = new THREE.Shape();
  slice.moveTo(-0.44, -0.46);
  slice.lineTo(0.44, -0.46);
  slice.lineTo(0.44, 0.18);
  slice.bezierCurveTo(0.62, 0.36, 0.42, 0.52, 0.2, 0.48);
  slice.lineTo(-0.2, 0.48);
  slice.bezierCurveTo(-0.42, 0.52, -0.62, 0.36, -0.44, 0.18);
  const crust = matte(0xa9682c);
  const bread = paper(128, 128, (g) => {
    g.fillStyle = '#ecd29c';
    g.fillRect(0, 0, 128, 128);
    for (const [x, y, r, color] of [[34, 38, 15, '#6fa04c'], [46, 50, 9, '#8fbf62'], [96, 88, 18, '#5f9150'], [84, 98, 10, '#93c26a'], [92, 30, 7, '#7fae58'], [30, 98, 8, '#6fa04c']] as const) {
      g.fillStyle = color;
      g.beginPath();
      g.arc(x, y, r, 0, 7);
      g.fill();
      g.fillStyle = '#e9f2d2';
      g.beginPath();
      g.arc(x - r * 0.2, y - r * 0.2, r * 0.4, 0, 7);
      g.fill();
    }
  });
  const crumb = new THREE.MeshLambertMaterial({ map: bread });
  const cut = () => {
    const shape = new THREE.ExtrudeGeometry(slice, { depth: 0.13, bevelSize: 0.03, bevelThickness: 0.03, bevelSegments: 2, curveSegments: 8 });
    // The picture covers the whole slice.
    const [at, uv] = [shape.getAttribute('position'), shape.getAttribute('uv')];
    for (let i = 0; i < at.count; i++) uv.setXY(i, at.getX(i) + 0.5, at.getY(i) + 0.5);
    return shape.rotateX(-Math.PI / 2);
  };
  part(body, cut(), [crumb, crust], [0, 0.04, 0]);
  const wavy = (wide: number, wobble: number) => {
    const shape = new THREE.CylinderGeometry(wide, wide, 0.05, 40, 1);
    const at = shape.getAttribute('position');
    for (let i = 0; i < at.count; i++) {
      const [x, z] = [at.getX(i), at.getZ(i)];
      const far = Math.hypot(x, z) / wide;
      const turn = Math.atan2(z, x);
      at.setXYZ(i, x * (1 + Math.sin(turn * 7) * 0.06 * far), at.getY(i) + Math.sin(turn * 9) * wobble * far, z * (1 + Math.cos(turn * 6) * 0.06 * far));
    }
    shape.computeVertexNormals();
    return shape;
  };
  part(body, wavy(0.57, 0.045), matte(0x7fb33a), [0, 0.25, 0]);
  part(body, new THREE.BoxGeometry(0.92, 0.05, 0.92), matte(0xf2b632), [0, 0.31, 0]).rotation.y = 0.35;
  const lid = new THREE.Group();
  lid.position.set(0, 0.34, -0.44);
  body.add(lid);
  // The ham hangs out at the front like a tongue.
  const ham = part(body, new THREE.BoxGeometry(0.42, 0.05, 0.4), matte(0xff8f9f), [0, 0.35, 0.46]);
  part(lid, cut(), [crumb, crust], [0, 0.03, 0.44]);
  const face = createFace({ mouth: false, gap: 0.18 });
  face.group.position.set(0, 0.3, 0.72);
  lid.add(face.group);
  const flies = [0, 1, 2].map((i) => {
    const fly = new THREE.Group();
    part(fly, ball, matte(0x1d1a24), [0, 0, 0], [0.045, 0.04, 0.06]);
    part(fly, ball, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.6 }), [0, 0.04, -0.02], [0.09, 0.012, 0.035]);
    body.add(fly);
    return { fly, i };
  });
  return {
    body,
    faces: [face],
    // Its flies don't count when fitting it into a picture.
    extras: flies.map((f) => f.fly),
    pose({ gone, pace, time, trick }) {
      const flap = Math.abs(Math.sin(gone * 3.6)) * 0.5 * pace + Math.max(0, Math.sin(time * 1.7)) * 0.05 + (trick ? 0.4 : 0);
      lid.rotation.x = -flap;
      ham.rotation.x = 0.4 + flap * 0.5;
      body.position.y = 0.02 + Math.abs(Math.sin(gone * 3.6)) * 0.1 * pace;
      body.rotation.x = 0.06 - 0.1 * pace;
      for (const { fly, i } of flies) {
        const a = time * (2.6 + i * 0.7) + i * 2.1;
        fly.position.set(Math.sin(a) * (0.55 + i * 0.08), 0.95 + Math.sin(time * 5 + i * 2) * 0.12, Math.cos(a * 1.1) * 0.5);
        fly.rotation.y = a + Math.PI / 2;
      }
    },
  };
}

/** Clockwork-looking false teeth on two little feet. */
function createDentures(): Model {
  const body = new THREE.Group();
  const [gum, white] = [shiny(0xff7d9c, 0x3a0a18), shiny(0xfffbea, 0x202018)];
  /** Half a set: an arch of gum with teeth along it, pointing up or down. */
  const jaw = (up: number) => {
    const group = new THREE.Group();
    part(group, new THREE.TorusGeometry(0.4, 0.135, 10, 26, Math.PI * 1.1).rotateX(Math.PI / 2).rotateY(Math.PI * 1.05), gum, [0, 0, 0], [1.05, 1, 1.15]);
    for (let i = 0; i < 10; i++) {
      const a = ((i - 4.5) / 9) * Math.PI * 0.98;
      const front = Math.abs(i - 4.5) < 2;
      const tooth = part(group, new THREE.BoxGeometry(front ? 0.15 : 0.12, front ? 0.22 : 0.17, 0.1), white, [Math.sin(a) * 0.45, up * 0.13, Math.cos(a) * 0.5]);
      tooth.rotation.y = a;
    }
    return group;
  };
  const lower = jaw(1);
  lower.position.set(0, 0.32, -0.02);
  const upper = new THREE.Group();
  upper.position.set(0, 0.62, -0.36);
  const top = jaw(-1);
  top.position.set(0, 0.04, 0.34);
  upper.add(top);
  body.add(lower, upper);
  const face = createFace({ mouth: false, size: 1.05 });
  face.group.position.set(0, 0.26, 0.7);
  upper.add(face.group);
  const feet = [-1, 1].map((side) => part(body, ball, shiny(0xf0b429, 0x2a1800), [side * 0.22, 0.09, 0.1], [0.15, 0.09, 0.24]));
  return {
    body,
    faces: [face],
    pose({ gone, pace, time, trick }) {
      const bite = trick ? Math.abs(Math.sin(time * 24)) : Math.max(Math.abs(Math.sin(gone * 5)) * pace, Math.sin(time * 1.9) > 0.9 ? Math.abs(Math.sin(time * 22)) * 0.5 : 0);
      upper.rotation.x = -0.08 - bite * 0.5;
      const step = Math.sin(gone * 5);
      feet.forEach((foot, i) => {
        foot.position.z = 0.1 + (i ? 1 : -1) * step * 0.18 * pace;
        foot.position.y = 0.09 + Math.max(0, (i ? 1 : -1) * Math.cos(gone * 5)) * 0.12 * pace;
      });
      body.position.y = 0.02 + bite * 0.05;
      body.rotation.z = step * 0.1 * pace;
      body.scale.setScalar(1.05);
    },
  };
}

/** A heavy old phone with a dial, that rattles itself along. */
function createPhone(): Model {
  const body = new THREE.Group();
  const [shell, cream, dark, brass] = [shiny(0x2f5f8f, 0x06121f), shiny(0xfff2d6, 0x201a10), matte(0x14202e), shiny(0xe8b04a, 0x382000)];
  const lean = new THREE.Group();
  body.add(lean);
  // Wide at the bottom, with a sloping front.
  const side = new THREE.Shape([new THREE.Vector2(-0.42, 0.04), new THREE.Vector2(0.5, 0.04), new THREE.Vector2(0.5, 0.16), new THREE.Vector2(0.02, 0.66), new THREE.Vector2(-0.34, 0.66)]);
  const shape = new THREE.ExtrudeGeometry(side, { depth: 0.86, bevelSize: 0.05, bevelThickness: 0.05, bevelSegments: 3 }).translate(0, 0, -0.43).rotateY(-Math.PI / 2);
  part(lean, shape, shell, [0, 0, 0]);
  const dial = new THREE.Group();
  dial.position.set(0, 0.42, 0.31);
  dial.rotation.x = -0.81;
  lean.add(dial);
  part(dial, new THREE.CylinderGeometry(0.33, 0.35, 0.06, 30).rotateX(Math.PI / 2), cream, [0, 0, 0.03]);
  const wheel = new THREE.Group();
  dial.add(wheel);
  for (let i = 0; i < 10; i++) {
    const a = (i / 12) * Math.PI * 2 + 0.6;
    part(wheel, new THREE.CylinderGeometry(0.05, 0.05, 0.02, 14).rotateX(Math.PI / 2), dark, [Math.cos(a) * 0.235, Math.sin(a) * 0.235, 0.065]);
  }
  part(dial, new THREE.CylinderGeometry(0.11, 0.11, 0.05, 20).rotateX(Math.PI / 2), brass, [0, 0, 0.06]);
  // The handset, on its cradle.
  const handset = new THREE.Group();
  handset.position.set(0, 0.86, -0.16);
  lean.add(handset);
  part(handset, rod(0.085, 0.72).rotateZ(Math.PI / 2), shell, [0, 0.07, 0]);
  for (const x of [-1, 1]) {
    part(handset, new THREE.CylinderGeometry(0.13, 0.17, 0.16, 18), shell, [x * 0.44, -0.02, 0]);
    part(lean, new THREE.CylinderGeometry(0.04, 0.05, 0.14, 10), brass, [x * 0.2, 0.74, -0.16]);
  }
  const face = createFace({ mouth: false, size: 0.95 });
  face.group.position.set(0, 1.08, -0.08);
  lean.add(face.group);
  return {
    body,
    faces: [face],
    pose({ gone, pace, time, turn, trick }, yaw) {
      // It gives a short ring by itself now and then, in twos.
      const beat = time % 4;
      const ringing = trick || beat < 0.35 || (beat > 0.5 && beat < 0.85);
      const rattle = ringing ? 1 : 0;
      handset.position.y = 0.86 + rattle * Math.abs(Math.sin(time * 40)) * (trick ? 0.18 : 0.07);
      handset.rotation.z = rattle * Math.sin(time * 47) * (trick ? 0.2 : 0.07);
      wheel.rotation.z = trick ? Math.sin(time * 9) * 1.5 : 0;
      const waddle = Math.sin(gone * 5);
      lean.rotation.z = waddle * 0.13 * pace + rattle * Math.sin(time * 52) * (trick ? 0.06 : 0.02);
      body.position.y = Math.abs(waddle) * 0.06 * pace;
      // The dial shows from most sides.
      body.rotation.y = facingCamera(yaw, turn) * clamp(1 - pace * 0.35, 0, 1);
    },
  };
}

export const WEIRD_MODELS = {
  goldfish: createGoldfish, grandpa: createGrandpa, purse: createPurse, sandwich: createSandwich, dentures: createDentures, phone: createPhone,
};
