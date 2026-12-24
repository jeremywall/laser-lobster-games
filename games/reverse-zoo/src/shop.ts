import * as THREE from 'three';
import type { Player } from '@lobster/game-sdk';
import { createPerson } from './models.ts';
import { box, disposeAll, paint, part, pivot, tube } from './shapes.ts';

/**
 * The gift shop on the final screen: a wind-up toy of each winner in a box, waving at you. The toys are drawn by the
 * game's own renderer, in a corner of the picture just before the room's drawn over it, and copied onto the shelf.
 */

/** The most toys there's room for on the shelf, if there's a big tie. */
export const SHELF = 3;
/** Clockwork moves in little jerks, this many a second. */
const JERKS = 9;
/** How often the toys are drawn, in seconds. */
const DRAW_EVERY = 1 / 20;
/** The size of a toy's picture, in pixels on the page. */
export const TOY_WIDE = 84;
export const TOY_TALL = 104;

function createToy(player: Player, seat: number) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0xffe9b8);
  scene.add(new THREE.HemisphereLight(0xffffff, 0xd9b48a, 2.3));
  const sun = new THREE.DirectionalLight(0xfff1d8, 1.8);
  sun.position.set(-3, 5, 6);
  scene.add(sun);
  const turntable = pivot(scene, 0, 0, 0);
  const person = createPerson(player.color, seat);
  turntable.add(person.group);
  part(turntable, tube, paint(0xe2463c), [0, -0.06, 0], [0.72, 0.12, 0.72]);
  part(turntable, tube, paint(0xffd23d), [0, -0.14, 0], [0.8, 0.08, 0.8]);
  // The key in its back.
  const key = pivot(person.group, 0, 0.95, -0.38);
  const gold = paint(0xffd23d);
  part(key, tube, gold, [0, 0, -0.12], [0.04, 0.3, 0.04]).rotation.x = Math.PI / 2;
  for (const side of [-1, 1]) part(key, tube, gold, [side * 0.13, 0, -0.28], [0.13, 0.05, 0.13]).rotation.x = Math.PI / 2;
  part(key, box, gold, [0, 0, -0.28], [0.12, 0.06, 0.05]);
  const camera = new THREE.PerspectiveCamera(24, TOY_WIDE / TOY_TALL, 1, 30);
  camera.position.set(0, 1.9, 6.6);
  camera.lookAt(0, 0.96, 0);
  return { scene, camera, turntable, person, key };
}

export function createShop() {
  let toys: { toy: ReturnType<typeof createToy>; picture: HTMLCanvasElement }[] = [];
  let drawnAt = -Infinity;
  return {
    /** Puts these winners on the shelf. Each `seat` is their place in the lobby, which decides how they look. */
    stock(winners: readonly { player: Player; seat: number }[]): HTMLCanvasElement[] {
      this.empty();
      toys = winners.slice(0, SHELF).map(({ player, seat }) => ({ toy: createToy(player, seat), picture: document.createElement('canvas') }));
      return toys.map((t) => t.picture);
    },
    /** Call it just before the room is drawn. */
    draw(renderer: THREE.WebGLRenderer, time: number) {
      if (toys.length === 0 || time - drawnAt < DRAW_EVERY) return;
      const dt = Math.min(0.1, time - drawnAt);
      drawnAt = time;
      const sharp = renderer.getPixelRatio();
      const [wide, tall] = [Math.floor(TOY_WIDE * sharp), Math.floor(TOY_TALL * sharp)];
      const jerky = Math.floor(time * JERKS) / JERKS;
      renderer.setViewport(0, 0, TOY_WIDE, TOY_TALL);
      renderer.setScissor(0, 0, TOY_WIDE, TOY_TALL);
      renderer.setScissorTest(true);
      for (const { toy, picture } of toys) {
        toy.person.show({
          stride: 0, pace: 0, pose: 'wave', holding: false, stunned: false, safe: false, doing: false, eating: false, face: false, out: null,
          sinceShove: Infinity, time: jerky, dt,
        }, false);
        toy.key.rotation.z = -jerky * 5;
        toy.turntable.rotation.y = Math.sin(jerky * 0.7) * 1.1;
        renderer.render(toy.scene, toy.camera);
        if (picture.width !== wide || picture.height !== tall) Object.assign(picture, { width: wide, height: tall });
        const { domElement } = renderer;
        picture.getContext('2d')?.drawImage(domElement, 0, domElement.height - tall, wide, tall, 0, 0, wide, tall);
      }
      renderer.setScissorTest(false);
      const size = renderer.getSize(new THREE.Vector2());
      renderer.setViewport(0, 0, size.x, size.y);
    },
    empty() {
      for (const { toy } of toys) disposeAll(toy.scene);
      toys = [];
    },
  };
}
