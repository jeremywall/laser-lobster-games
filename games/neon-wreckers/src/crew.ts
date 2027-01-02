import * as THREE from 'three';

export const WHITE = new THREE.Color('#ffffff');

/** Many copies of one shape, drawn together and filled again every frame. */
export class Crew {
  readonly mesh: THREE.InstancedMesh;
  private n = 0;
  private most: number;

  constructor(mesh: THREE.InstancedMesh) {
    this.mesh = mesh;
    this.most = mesh.count;
    mesh.frustumCulled = false;
    // Sets up the colors before the first draw, so the material is only built once.
    mesh.setColorAt(0, WHITE);
    mesh.visible = false;
  }

  start(): void {
    this.n = 0;
  }

  /** Returns which one it is, or -1 if there's no room. */
  add(at: THREE.Matrix4, color: THREE.Color = WHITE): number {
    if (this.n >= this.most) return -1;
    this.mesh.setMatrixAt(this.n, at);
    this.mesh.setColorAt(this.n, color);
    return this.n++;
  }

  finish(): void {
    this.mesh.count = this.n;
    this.mesh.visible = this.n > 0;
    if (this.n === 0) return;
    this.mesh.instanceMatrix.needsUpdate = true;
    this.mesh.instanceColor!.needsUpdate = true;
  }
}
