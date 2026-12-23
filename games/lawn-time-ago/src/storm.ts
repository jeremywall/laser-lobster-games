import * as THREE from 'three';
import { dice, picture } from './shapes.ts';

/** The time storm: a tall purple whirlwind that comes up the track to you. The jump itself is drawn over the screen (see style.css). */
export function createStorm() {
  const group = new THREE.Group();
  const layers = [0, 1, 2].map((n) => {
    const random = dice(n * 13 + 2);
    const map = picture(256, 256, (g) => {
      g.clearRect(0, 0, 256, 256);
      for (let i = 0; i < 46; i++) {
        const y = random() * 256;
        const x = random() * 256;
        const long = 40 + random() * 150;
        g.strokeStyle = ['#ffffff', '#c8a8ff', '#8f5bff', '#7fe6ff'][Math.floor(random() * 4)]!;
        g.globalAlpha = 0.25 + random() * 0.6;
        g.lineWidth = 3 + random() * 10;
        g.lineCap = 'round';
        // Twice, so it joins up round the back.
        for (const shift of [0, -256]) {
          g.beginPath();
          g.moveTo(x + shift, y);
          g.lineTo(x + shift + long, y - long * 0.22);
          g.stroke();
        }
      }
    });
    map.wrapS = THREE.RepeatWrapping;
    const points = Array.from({ length: 9 }, (_, i) => new THREE.Vector2(4 + n * 1.6 + (i / 8) ** 1.7 * (17 + n * 5), i * 6));
    const mesh = new THREE.Mesh(
      new THREE.LatheGeometry(points, 24),
      new THREE.MeshBasicMaterial({ map, transparent: true, side: THREE.DoubleSide, depthWrite: false, fog: false, opacity: 0.85 }),
    );
    mesh.renderOrder = 5;
    group.add(mesh);
    return mesh;
  });
  group.visible = false;
  return {
    group,
    /** `at` is where it is, or null when there's no storm. */
    show(at: { x: number; z: number } | null, time: number) {
      group.visible = at !== null;
      if (!at) return;
      group.position.set(at.x, 0, at.z);
      layers.forEach((layer, i) => { layer.rotation.y = -time * (9 - i * 2.2); });
    },
  };
}
