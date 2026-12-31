import * as THREE from 'three';
import type { Detail } from './detail.ts';
import { Clay, clayMaterial, of, tinted } from './sculpt.ts';
import type { Sculpture } from './sculpt.ts';
import type { Vec } from './shapes.ts';

/** Hands in fingerless gloves, and the arm in your own view that holds your gun. */

/** Everyone's skin, by their place in the lobby. */
export const SKIN = [0xf2c9a1, 0x8d5a3b, 0xd9a272, 0x5f3b28, 0xffdcc0, 0xb97a50];
export const skinOf = (look: number) => SKIN[look % SKIN.length]!;
/** Fingernails: their skin, a bit paler. */
export const nailOf = (look: number) => new THREE.Color(skinOf(look)).lerp(new THREE.Color(0xfff1ea), 0.45);

const GLOVE = of('leather', 0x2b2520, 0.8);
const PATCH = of('leather', 0x47392e, 0.75);
const SKIN_COAT = of('skin', 'skin', 0.6);

/** From the wrist to the middle of the palm, down the hand. */
export const PALM = 0.06;

/**
 * A hand hanging down from its wrist at `at`: the palm faces the body and the thumb points forward
 * (+z). `side` is 0 for the right hand and 1 for the left. The fingers are bent by `curl` (0
 * straight, 1 round a handle). `part` is told whether the next bits are the hand itself or its fingers.
 */
export function hand(c: Clay, side: number, at: Vec, curl: number, part: (of: 'palm' | 'fingers') => void = () => {}): void {
  // Toward the palm: +x for the right hand.
  const inner = side ? -1 : 1;
  const p = (x: number, y: number, z: number): Vec => [at[0] + x * inner, at[1] + y, at[2] + z];
  part('palm');
  c.body(GLOVE, [[-0.092, 0.006, 0.026], [-0.086, 0.017, 0.041], [-0.064, 0.022, 0.047], [-0.036, 0.022, 0.042], [-0.012, 0.02, 0.032], [0.012, 0.022, 0.029], [0.03, 0.021, 0.028]], { at });
  // The heel of the thumb, a pad across the knuckles, and a strap round the wrist.
  c.ball(GLOVE, p(0.012, -0.034, 0.022), [0.019, 0.032, 0.022], [0.3, 0, 0]);
  c.box(PATCH, p(-0.019, -0.074, 0), [0.012, 0.022, 0.076], [0, 0, inner * 0.12], 0.005);
  c.body(PATCH, [[-0.012, 0.0215, 0.031], [-0.006, 0.0245, 0.034], [0.006, 0.0245, 0.034], [0.012, 0.0215, 0.031]], { at });
  c.box(of('metal', 0xb8bcc2, 0.3, 0.8), p(-0.025, 0, 0), [0.005, 0.016, 0.018], [0, 0, 0], 0.002);
  if (c.fine) for (let i = 0; i < 4; i++) c.ball(of('leather', 0x5a4a3c, 0.7), p(-0.0255, -0.074, 0.028 - i * 0.0187), [0.003, 0.006, 0.006]);
  // Four fingers of three joints each, poking out of the glove, with nails.
  part('fingers');
  const lengths = [0.95, 1.06, 1, 0.8];
  for (let i = 0; i < 4; i++) {
    const z = 0.0335 - i * 0.0222;
    const long = lengths[i]!;
    // The first finger curls a little less, ready on the trigger.
    const bend = curl * (i ? 1 : 0.8);
    const turns = [bend * 0.85, bend * 2, bend * 2.75];
    const spots: Vec[] = [p(0, -0.074, z)];
    let [x, y] = [0.002, -0.084];
    spots.push(p(x, y, z));
    [0.034, 0.027, 0.021].forEach((l, n) => {
      x += Math.sin(turns[n]!) * l * long;
      y -= Math.cos(turns[n]!) * l * long;
      spots.push(p(x, y, z * (1 - 0.05 * (n + 1))));
    });
    c.sweep(SKIN_COAT, spots.slice(1), (t) => 0.0125 - t * 0.0025 + 0.0008 * Math.cos(t * Math.PI * 6), { steps: 5, sides: c.fine ? 10 : 6 });
    const [a, b] = [spots[1]!, spots[2]!];
    c.sweep(GLOVE, [spots[0]!, a, [a[0] + (b[0] - a[0]) * 0.55, a[1] + (b[1] - a[1]) * 0.55, a[2]]], 0.0142, { steps: 4, sides: c.fine ? 10 : 6 });
    if (c.fine) {
      const tip = spots[4]!;
      const [nx, ny] = [-Math.cos(turns[2]!), -Math.sin(turns[2]!)];
      c.ball(of('skin', 'nail', 0.35), [tip[0] + nx * inner * 0.0085, tip[1] + ny * 0.0085, tip[2]], [0.0035, 0.0085, 0.0065], [0, 0, inner * turns[2]!]);
    }
  }
  part('palm');
  c.sweep(SKIN_COAT, [p(0.008, -0.036, 0.034), p(0.018 + curl * 0.004, -0.06, 0.05), p(0.022 + curl * 0.016, -0.083, 0.047), p(0.022 + curl * 0.028, -0.102, 0.036)], (t) => 0.0145 - t * 0.0035, { steps: 5, sides: c.fine ? 10 : 6 });
  c.sweep(GLOVE, [p(0.006, -0.026, 0.026), p(0.012, -0.044, 0.041), p(0.019 + curl * 0.004, -0.062, 0.05)], 0.0165, { steps: 4, sides: c.fine ? 12 : 7 });
}

// --- Your own arm, in 1st person ---

export interface ArmModel {
  /** Its wrist is at the origin. */
  group: THREE.Group;
  detail(version: Detail): void;
}

/** What's needed to put your own arm in the view, for each hand: the way the sleeve goes from the wrist, how long it is, and how the hand's turned. */
export interface ArmLook { side: number; color: string; look: number; sleeve: THREE.Vector3; long: number; hand: THREE.Euler; curl: number }

const armShapes = new Map<string, { hand: Sculpture; sleeve: Sculpture }>();

/**
 * Your own forearm and hand, close up: a sleeve in your color with a cuff, a button and stitches, and a hand in a
 * fingerless glove. At Low it's the plain sleeve and round glove it always was, which `simple` makes.
 */
export function createArm(look: ArmLook, simple: () => THREE.Object3D): ArmModel {
  const group = new THREE.Group();
  const versions = new Map<Detail, THREE.Object3D>();
  const make = (version: Detail): THREE.Object3D => {
    if (version === 'simple') return simple();
    const key = `${look.side}/${look.curl}/${look.long}/${version}`;
    let made = armShapes.get(key);
    if (!made) {
      const h = new Clay(version);
      hand(h, look.side, [0, 0, 0], look.curl);
      const s = new Clay(version);
      const l = look.long;
      const cloth = of('cloth', 'team', 0.75);
      const trim = of('cloth', 'trim', 0.8);
      // The sleeve goes up from the wrist, getting thicker, with a few soft folds.
      s.body(cloth, [[0.02, 0.031, 0.036], [0.05, 0.037, 0.041], [0.1, 0.04, 0.043], [0.14, 0.0375, 0.041], [0.19, 0.043, 0.046], [0.25, 0.0415, 0.0445], [0.32, 0.048, 0.05], [l, 0.053, 0.055]]);
      s.body(trim, [[0.012, 0.032, 0.037], [0.017, 0.0385, 0.0435], [0.05, 0.0405, 0.0455], [0.056, 0.0365, 0.041]]);
      s.body(of('cloth', 0x1b1712, 0.9), [[0.014, 0.001, 0.001], [0.015, 0.033, 0.038]]);
      const out = look.side ? 1 : -1;
      s.turn(of('plastic', 0xf6f3ea, 0.4), [[0, -0.002], [0.0075, -0.002], [0.008, 0.002, 0.0015], [0.0055, 0.003, 0.001], [0, 0.002]], [out * 0.0395, 0.033, 0.012], [0, 0, -out * Math.PI / 2]);
      if (s.fine) {
        for (let i = 0; i < 26; i++) {
          const a = (i / 26) * Math.PI * 2;
          for (const y of [0.02, 0.048]) s.box(cloth, [Math.sin(a) * 0.0412, y, Math.cos(a) * 0.0462], [0.0014, 0.0014, 0.0055], [0, a + Math.PI / 2, 0], 0.0006);
        }
        // A seam up the inside, with its stitches.
        s.sweep(trim, [[0, 0.056, -0.0415], [0, 0.12, -0.0425], [0, 0.19, -0.0465], [0, 0.32, -0.0505], [0, l, -0.0555]], 0.0025, { steps: 6, sides: 5 });
      }
      made = { hand: h.build(), sleeve: s.build() };
      armShapes.set(key, made);
    }
    const both = new THREE.Group();
    const team = new THREE.Color(look.color);
    const palm = new THREE.Mesh(tinted(made.hand, { skin: skinOf(look.look), nail: nailOf(look.look) }), clayMaterial());
    palm.rotation.copy(look.hand);
    const sleeve = new THREE.Mesh(tinted(made.sleeve, { team, trim: team.clone().multiplyScalar(0.6) }), clayMaterial());
    sleeve.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), look.sleeve);
    both.add(palm, sleeve);
    return both;
  };
  return {
    group,
    detail(version) {
      if (!versions.has(version)) {
        const made = make(version);
        versions.set(version, made);
        group.add(made);
      }
      for (const [name, model] of versions) model.visible = name === version;
    },
  };
}
