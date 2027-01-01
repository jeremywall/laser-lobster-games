import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from 'three';
import { danceMoves } from '../src/dances.ts';
import { DETAILS } from '../src/detail.ts';
import type { Detail } from '../src/detail.ts';
import { newGait, stepGait } from '../src/gait.ts';
import { HOLDS } from '../src/weapons.ts';
import { createGhost, createGun, createPerson, createRocket, statueOf } from '../src/models.ts';
import { createChute } from '../src/parachute.ts';
import { cost } from '../src/sculpt.ts';
import { SPECS } from '../src/shared.ts';
import type { WeaponId } from '../src/shared.ts';
import { AT, BONES, createSkeleton, JOINT_COUNT } from '../src/skeleton.ts';

const WEAPON_IDS = Object.keys(SPECS) as WeaponId[];
const LOOKS = [0, 1, 2, 3, 4, 5];
const standing = { gait: newGait(), pitch: 0, weapon: 'smg' as WeaponId, airborne: false, hurt: 0 };
type Pose = Parameters<ReturnType<typeof createPerson>['pose']>[0];

/** What each model drew in Bonk Royale 1.55.0, which this game was copied from: triangles, by look (holding the SMG) and by weapon. */
const BEFORE = {
  people: [11172, 11568, 13852, 11176, 10692, 12468],
  weapons: { mallet: 1236, smg: 432, shotgun: 684, sniper: 936, rpg: 428, bubble: 1696, flame: 1488 } as Record<WeaponId, number>,
  ghost: 3444,
};

/** The corners of everything a model draws, where they really are, bones and all. */
function corners(model: THREE.Object3D): THREE.Vector3[] {
  const out: THREE.Vector3[] = [];
  model.updateMatrixWorld(true);
  model.traverseVisible((o) => {
    if (!(o instanceof THREE.Mesh)) return;
    if (o instanceof THREE.SkinnedMesh) o.skeleton.update();
    const at = (o.geometry as THREE.BufferGeometry).getAttribute('position');
    for (let i = 0; i < at.count; i++) {
      const v = new THREE.Vector3().fromBufferAttribute(at, i);
      if (o instanceof THREE.SkinnedMesh) o.applyBoneTransform(i, v);
      out.push(v.applyMatrix4(o.matrixWorld));
    }
  });
  return out;
}

const person = (look: number, version: Detail, pose: Partial<Pose> = {}) => {
  const p = createPerson('#ff5a5a', look, version);
  p.pose({ ...standing, ...pose });
  return p;
};
const walking = (speed: number, seconds: number) => {
  const g = newGait();
  for (let i = 0; i < seconds * 60; i++) stepGait(g, 0, speed / 60, 0, 1 / 60);
  return g;
};
const POSES: Record<string, Partial<Pose>> = {
  standing: {},
  walking: { gait: walking(9, 1.6) },
  sprinting: { gait: walking(14, 1.7), sprint: 1 },
  sliding: { slide: 1 },
  gliding: { airborne: true },
  riding: { sit: true },
  driving: { sit: true, wheel: 0.7 },
  'knocked down': { sit: true, pitch: -0.75 },
  'looking up': { pitch: 1.2 },
  'looking down': { pitch: -1.2 },
  bouncing: { emote: danceMoves(1, 0.25) },
  robot: { emote: danceMoves(2, 0.6) },
  spinning: { emote: danceMoves(3, 0.6) },
  wiggling: { emote: danceMoves(4, 0.2) },
};

test('every person has three versions: Low draws no more than before, and the full one has the most', () => {
  for (const look of LOOKS) {
    const [full, lighter, simple] = DETAILS.map((d) => cost(person(look, d).group));
    assert.ok(simple!.triangles <= BEFORE.people[look]!, `look ${look}: ${simple!.triangles} is over ${BEFORE.people[look]}`);
    assert.ok(full!.triangles > lighter!.triangles * 2 && full!.triangles > simple!.triangles * 2, `look ${look}: ${full!.triangles} against ${lighter!.triangles} and ${simple!.triangles}`);
    assert.ok(full!.triangles < 85000, `look ${look}: ${full!.triangles}`);
    for (const c of [full, lighter, simple]) assert.ok(c!.draws <= 7, `${c!.draws} draws`);
  }
});

test('every weapon has three versions: Low draws no more than before, and the full one has the most', () => {
  for (const id of WEAPON_IDS) {
    const [full, lighter, simple] = DETAILS.map((d) => cost(createGun(id, d).group).triangles);
    assert.ok(simple! <= BEFORE.weapons[id], `${id}: ${simple} is over ${BEFORE.weapons[id]}`);
    assert.ok(full! > lighter! * 2 && full! > simple! * 2, `${id}: ${full} against ${lighter} and ${simple}`);
  }
  const [full, lighter, simple] = DETAILS.map((d) => cost(createGhost('#ff5a5a', d).group).triangles);
  assert.ok(simple! <= BEFORE.ghost && full! > lighter! && full! > simple!);
  for (const make of [(d: Detail) => createChute('#ff5a5a', d).group, createRocket]) {
    const [a, b, c] = DETAILS.map((d) => cost(make(d)).triangles);
    assert.ok(a! > b! && b! > c!);
  }
});

test('switching versions draws just the one asked for, with the weapon in the same state', () => {
  const p = person(1, 'simple');
  const low = cost(p.group);
  p.detail('full');
  p.pose(standing);
  assert.ok(cost(p.group).triangles > low.triangles * 2);
  p.detail('simple');
  p.pose(standing);
  assert.deepEqual(cost(p.group), low);
  const gun = createGun('rpg', 'full');
  gun.load!(null, false);
  gun.detail('lighter');
  const rockets = () => {
    let n = 0;
    gun.group.traverseVisible((o) => { if (o.name === 'rocket') n++; });
    return n;
  };
  assert.equal(rockets(), 0, 'still empty');
  gun.load!(null, true);
  assert.equal(rockets(), 1);
});

test('the shapes are sound: no broken numbers, and every corner of a body hangs on its bones', () => {
  for (const d of DETAILS) {
    const models: [string, THREE.Object3D][] = [
      ...LOOKS.map((look): [string, THREE.Object3D] => [`look ${look}`, person(look, d).group]),
      ...WEAPON_IDS.map((id): [string, THREE.Object3D] => [id, createGun(id, d).group]),
      ['ghost', createGhost('#ff5a5a', d).group], ['parachute', createChute('#ff5a5a', d).group], ['rocket', createRocket(d)],
    ];
    for (const [name, model] of models) {
      model.traverse((o) => {
        if (!(o instanceof THREE.Mesh)) return;
        const g = o.geometry as THREE.BufferGeometry;
        for (const [key, a] of Object.entries(g.attributes)) assert.ok((a as THREE.BufferAttribute).array.every(Number.isFinite), `${d} ${name}: ${key}`);
        // A corner that faces nowhere is drawn as a white spark.
        const facing = g.getAttribute('normal');
        // (The old ghost's one at its very tip came with the copy.)
        for (let i = 0; i < facing.count && !(d === 'simple' && name === 'ghost'); i++) {
          const long = Math.hypot(facing.getX(i), facing.getY(i), facing.getZ(i));
          assert.ok(Math.abs(long - 1) < 0.01, `${d} ${name}: corner ${i} faces nowhere (${long})`);
        }
        if (!(o instanceof THREE.SkinnedMesh)) return;
        const shares = g.getAttribute('skinWeight');
        for (let i = 0; i < shares.count; i++) {
          assert.ok(Math.abs(shares.getX(i) + shares.getY(i) + shares.getZ(i) + shares.getW(i) - 1) < 1e-5, `${d} ${name}: corner ${i}`);
        }
      });
    }
  }
});

test('the detailed versions keep to the outline of the simple one, which is about what shots hit', () => {
  const boxOf = (model: THREE.Object3D) => new THREE.Box3().setFromPoints(corners(model));
  for (const id of WEAPON_IDS) {
    const old = boxOf(createGun(id, 'simple').group);
    for (const d of ['full', 'lighter'] as const) {
      const now = boxOf(createGun(id, d).group);
      assert.ok(now.min.distanceTo(old.min) < 0.09 && now.max.distanceTo(old.max) < 0.09, `${d} ${id}: ${JSON.stringify([old, now])}`);
    }
  }
  // Without what's in their hands, or the hat, which was never part of what's hit.
  const bodyOf = (look: number, d: Detail) => {
    const box = new THREE.Box3();
    person(look, d, { emote: danceMoves(0, 0) }).group.traverseVisible((o) => { if (o instanceof THREE.SkinnedMesh) box.setFromPoints(corners(o)); });
    return box;
  };
  const old = bodyOf(0, 'simple');
  // Its shins go on down through the ground, where nobody sees them.
  old.min.y = -0.02;
  for (const d of ['full', 'lighter'] as const) {
    const now = bodyOf(0, d);
    for (const axis of ['x', 'y', 'z'] as const) {
      assert.ok(Math.abs(now.min[axis] - old.min[axis]) < 0.06 && Math.abs(now.max[axis] - old.max[axis]) < 0.06, `${d} ${axis}: ${old.min[axis]} to ${old.max[axis]}, now ${now.min[axis]} to ${now.max[axis]}`);
    }
  }
});

test('one skeleton: every joint is there, and every version hangs on the same one', () => {
  const { joints, skin } = createSkeleton();
  const all = Object.values(joints).flat();
  assert.equal(all.length, JOINT_COUNT);
  assert.deepEqual(Object.keys(joints).sort(), ['ankle', 'chest', 'elbow', 'head', 'hip', 'knee', 'neck', 'pelvis', 'shoulder', 'spine', 'wrist'].sort());
  assert.equal(skin.bones.length, BONES.length);
  const p = person(0, 'full');
  p.detail('lighter');
  p.detail('simple');
  const skins = new Set<THREE.Skeleton>();
  p.group.traverse((o) => { if (o instanceof THREE.SkinnedMesh) skins.add(o.skeleton); });
  assert.equal(skins.size, 1);
});

test('the hands are on the gun, whichever way they look and whatever they are doing', () => {
  for (const id of WEAPON_IDS) {
    for (const [name, pose] of Object.entries(POSES)) {
      if (pose.emote || pose.wheel !== undefined) continue;
      const p = person(0, 'full', { ...pose, weapon: id });
      p.group.updateMatrixWorld(true);
      const gun = p.group.getObjectsByProperty('name', id === 'mallet' ? 'turn' : 'still').find((o) => o.visible)!;
      for (const [side, at] of [[0, HOLDS[id].grip], [1, HOLDS[id].fore]] as const) {
        const palm = p.group.getObjectByName(`fingers${side}`)!.getWorldPosition(new THREE.Vector3());
        const away = palm.distanceTo(gun.localToWorld(new THREE.Vector3(...at)));
        assert.ok(away < 0.09, `${id}, ${name}: hand ${side} is ${away.toFixed(3)} off`);
      }
    }
  }
});

test('shots leave from the same spot whichever version is drawn', (t) => {
  // They breathe and shift about by the clock, so it's held still: every version is made at the same moment, however slow the
  // computer. At this one they stand quietly; every few seconds they lean to one side, and the muzzle with them.
  t.mock.method(performance, 'now', () => 1000);
  for (const id of WEAPON_IDS) {
    for (const pose of Object.values(POSES)) {
      const spots = DETAILS.map((d) => {
        const p = person(0, d, { ...pose, weapon: id });
        p.group.updateMatrixWorld(true);
        return p.muzzle(new THREE.Vector3());
      });
      for (const s of spots) assert.ok(s.distanceTo(spots[0]!) < 0.005, id);
    }
  }
  // Where it was in Bonk Royale: 0.04 to their left, 0.1 below their shoulders and 0.32 out, and then the gun's own muzzle.
  const p = person(0, 'full', { gait: { ...newGait() } });
  p.group.updateMatrixWorld(true);
  const [x, y, z] = HOLDS.smg.muzzle;
  // Give or take how they shift about, standing.
  assert.ok(p.muzzle(new THREE.Vector3()).distanceTo(new THREE.Vector3(0.04 + x, 1.28 + y, 0.32 + z)) < 0.12);
});

test('no joint gapes or pinches: in every pose the limbs stay as thick as they were', () => {
  for (const [name, pose] of Object.entries(POSES)) {
    const p = person(0, 'full', { ...pose, weapon: 'shotgun' });
    p.group.updateMatrixWorld(true);
    let body!: THREE.SkinnedMesh;
    p.group.traverseVisible((o) => { if (o instanceof THREE.SkinnedMesh) body = o; });
    body.skeleton.update();
    const g = body.geometry as THREE.BufferGeometry;
    const [at, bones, shares] = [g.getAttribute('position'), g.getAttribute('skinIndex'), g.getAttribute('skinWeight')];
    const joint = (bone: string) => body.worldToLocal(p.group.getObjectByName(bone)!.getWorldPosition(new THREE.Vector3()));
    const v = new THREE.Vector3();
    for (const [bone, rest, thin] of [['halfKnee', AT.knee, 0.045], ['halfElbow', AT.elbow, 0.034]] as const) {
      for (const side of [0, 1]) {
        const middle = joint(`${bone}${side}`);
        const mine = BONES.indexOf(`${bone}${side}` as (typeof BONES)[number]);
        let seen = 0;
        for (let i = 0; i < at.count; i++) {
          v.fromBufferAttribute(at, i);
          // The skin right round the joint.
          if (Math.abs(v.y - rest[side]![1]) > 0.02) continue;
          if (![0, 1, 2, 3].some((n) => bones.getComponent(i, n) === mine && shares.getComponent(i, n) > 0.3)) continue;
          const out = Math.hypot(v.x - rest[side]![0], v.z - rest[side]![2]);
          if (out < thin * 1.2 || out > 0.1) continue;
          seen++;
          const now = body.applyBoneTransform(i, v).distanceTo(middle);
          assert.ok(now > thin && now < 0.13, `${name}: ${bone}${side} is ${now.toFixed(3)} thick, from ${out.toFixed(3)}`);
        }
        assert.ok(seen > 10);
      }
    }
    // The shoulders and hips are balls in sockets: wherever the limb points, the ball's middle stays inside the body.
    for (const side of [0, 1]) {
      for (const [bone, base, from] of [['shoulder', 'chest', AT.shoulder], ['hip', 'pelvis', AT.hip]] as const) {
        const parent = p.group.getObjectByName(base)!;
        const local = parent.worldToLocal(p.group.getObjectByName(`${bone}${side}`)!.getWorldPosition(new THREE.Vector3()));
        assert.ok(Math.abs(Math.abs(local.x) - Math.abs(from[side]![0])) < 1e-6, `${name}: ${bone}${side}`);
      }
    }
  }
});

test('nobody pops out of view: every pose fits in the ball their body is culled by', () => {
  for (const pose of Object.values(POSES)) {
    for (const d of DETAILS) {
      person(0, d, pose).group.traverseVisible((o) => {
        if (!(o instanceof THREE.SkinnedMesh)) return;
        const ball = o.boundingSphere!;
        for (const v of corners(o)) assert.ok(o.worldToLocal(v).distanceTo(ball.center) < ball.radius);
      });
    }
  }
});

test('a passenger drawn as a still figure sits just as they did', () => {
  const p = person(3, 'simple', { sit: true });
  const statue = statueOf(p.group);
  const [a, b] = [new THREE.Box3().setFromPoints(corners(p.group)), new THREE.Box3().setFromPoints(corners(statue).map((v) => v.applyMatrix4(p.group.matrixWorld)))];
  assert.ok(a.min.distanceTo(b.min) < 1e-3 && a.max.distanceTo(b.max) < 1e-3);
  assert.equal(cost(statue).draws, 1);
  assert.equal(cost(statue).triangles, cost(p.group).triangles);
});
