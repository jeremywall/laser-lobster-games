import * as THREE from 'three';
import { boxesIn } from './boxes.ts';
import type { Box, BoxGroup } from './boxes.ts';
import { COURSES } from './courses.ts';
import { picture } from './shapes.ts';
import { BOX_GROUPS } from './tuning.ts';

/** What the boost boxes look like: a bright blue box with a lightning bolt on every side. All of them are one draw. */

const SIZE = 2.8;
const HIGH = 2.1;
/** The colors that fly out of one. */
export const BOX_COLORS = [0x18a8ff, 0xffe629, 0xffffff];

export function createCrates() {
  const side = picture(128, 128, (g) => {
    g.fillStyle = '#ffffff';
    g.fillRect(0, 0, 128, 128);
    const blue = g.createLinearGradient(0, 0, 0, 128);
    blue.addColorStop(0, '#0fb0ff');
    blue.addColorStop(1, '#0a55f0');
    g.fillStyle = blue;
    g.fillRect(6, 6, 116, 116);
    g.beginPath();
    for (const [x, y] of [[80, 10], [20, 74], [58, 74], [44, 120], [108, 50], [70, 50]] as const) g.lineTo(x, y);
    g.closePath();
    g.lineJoin = 'round';
    g.lineWidth = 9;
    g.strokeStyle = '#0b2a6b';
    g.stroke();
    g.fillStyle = '#ffe629';
    g.fill();
  });
  const most = BOX_GROUPS * 3;
  // Not lit by the sun, so they're as bright in every age.
  const cubes = new THREE.InstancedMesh(new THREE.BoxGeometry(SIZE, SIZE, SIZE), new THREE.MeshBasicMaterial({ map: side }), most);
  cubes.castShadow = true;
  cubes.frustumCulled = false;

  let key = '';
  let boxes: Box[] = [];
  const sizes = Array.from({ length: most }, () => 0);
  const pose = new THREE.Object3D();
  return {
    mesh: cubes,
    /** Where they all are, in this state. */
    places(state: { race: number; age: number; track: number; groups: BoxGroup[] }): readonly Box[] {
      const now = `${state.race} ${state.age} ${state.track} ${state.groups.join(' ')}`;
      if (now !== key) {
        key = now;
        boxes = boxesIn(COURSES[state.track]!, state.groups);
        sizes.fill(0);
      }
      return boxes;
    },
    /** Call every frame. Returns the ones that have just been taken. With `still` they don't spin. */
    draw(shown: boolean, here: (box: number) => boolean, time: number, still: boolean): Box[] {
      cubes.visible = shown;
      if (!shown) return [];
      const popped: Box[] = [];
      boxes.forEach((box, i) => {
        // Gone at once when taken, and back with a little pop.
        const there = here(i);
        if (!there && sizes[i]! > 0) popped.push(box);
        sizes[i] = there ? sizes[i]! + (1 - sizes[i]!) * 0.15 : 0;
        pose.position.set(box.x, HIGH + (still ? 0 : Math.sin(time * 2.6 + i) * 0.22), box.z);
        pose.rotation.set(0.32, box.yaw + (still ? 0.5 : time * 2.4 + i * 0.7), 0, 'YXZ');
        pose.scale.setScalar(sizes[i]!);
        pose.updateMatrix();
        cubes.setMatrixAt(i, pose.matrix);
      });
      cubes.count = boxes.length;
      cubes.instanceMatrix.needsUpdate = true;
      return popped;
    },
  };
}
