import * as THREE from 'three';

/**
 * Everyone's names over their cars, in one draw: one picture with a row for each name, and a copy
 * of one flat sign for each that always faces you. They show through things, so you can find people.
 */

const ROW = { w: 512, h: 64 } as const;

export class Names {
  readonly mesh: THREE.InstancedMesh;
  private rows = new Map<string, number>();
  private which: THREE.InstancedBufferAttribute;
  private at = new THREE.Matrix4();
  private n = 0;

  constructor(people: readonly { id: string; name: string; color: string }[]) {
    const canvas = document.createElement('canvas');
    canvas.width = ROW.w;
    canvas.height = ROW.h * Math.max(1, people.length);
    const c = canvas.getContext('2d')!;
    c.font = "800 40px 'Nunito Variable', Nunito, sans-serif";
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.lineWidth = 10;
    c.lineJoin = 'round';
    c.strokeStyle = '#12062c';
    people.forEach(({ id, name, color }, i) => {
      const y = (i + 0.5) * ROW.h;
      c.strokeText(name, ROW.w / 2, y, ROW.w - 24);
      c.fillStyle = color;
      c.fillText(name, ROW.w / 2, y, ROW.w - 24);
      this.rows.set(id, i);
    });
    const map = new THREE.CanvasTexture(canvas);
    map.colorSpace = THREE.SRGBColorSpace;
    const g = new THREE.PlaneGeometry(ROW.w / ROW.h, 1);
    this.which = new THREE.InstancedBufferAttribute(new Float32Array(Math.max(1, people.length)), 1);
    g.setAttribute('which', this.which);
    const m = new THREE.ShaderMaterial({
      transparent: true, depthTest: false, depthWrite: false,
      uniforms: { map: { value: map }, rows: { value: Math.max(1, people.length) } },
      vertexShader: /* glsl */ `
        attribute float which;
        uniform float rows;
        varying vec2 vUv;
        void main() {
          vUv = vec2(uv.x, 1.0 - (which + 1.0 - uv.y) / rows);
          // The copy's first column holds how big it is.
          vec4 at = viewMatrix * vec4(instanceMatrix[3].xyz, 1.0);
          at.xy += position.xy * instanceMatrix[0][0];
          gl_Position = projectionMatrix * at;
        }`,
      fragmentShader: /* glsl */ `
        uniform sampler2D map;
        varying vec2 vUv;
        void main() {
          gl_FragColor = texture2D(map, vUv);
          if (gl_FragColor.a < 0.02) discard;
          #include <colorspace_fragment>
        }`,
    });
    this.mesh = new THREE.InstancedMesh(g, m, Math.max(1, people.length));
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 3;
  }

  start(): void {
    this.n = 0;
  }

  /** `size` is how tall the sign is. */
  add(id: string, x: number, y: number, z: number, size: number): void {
    const row = this.rows.get(id);
    if (row === undefined) return;
    this.mesh.setMatrixAt(this.n, this.at.makeScale(size, size, size).setPosition(x, y, z));
    this.which.setX(this.n++, row);
  }

  finish(): void {
    this.mesh.count = this.n;
    this.mesh.visible = this.n > 0;
    this.mesh.instanceMatrix.needsUpdate = true;
    this.which.needsUpdate = true;
  }

  dispose(): void {
    ((this.mesh.material as THREE.ShaderMaterial).uniforms.map!.value as THREE.Texture).dispose();
  }
}
