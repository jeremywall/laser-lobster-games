import * as THREE from 'three';
import { Crew, WHITE } from './crew.ts';
import type { Build } from './shapes.ts';

/**
 * Many copies of several different shapes, all in one draw. The corners of every shape are kept in
 * a texture, and each copy looks up its own shape's. So six different cars cost one draw and not
 * six, and so do the eight things on the pads.
 */

/** Pixels for each corner: where it is and its part, its normal and finish, and its color and hinge. */
const PER_CORNER = 3;
const WIDE = 1536;

/** What the vertex shader in scene.ts needs to know about one copy. */
export interface Look {
  /** Which shape. */
  shape: number;
  /** How battered it is, from 0 to 1: dents and soot. */
  hurt?: number;
  /** How far its bumper's hanging off, in radians. */
  hang?: number;
  /** How far up its pop-up headlights are, from 0 to 1. */
  lamps?: number;
}

export class Assorted extends Crew {
  private looks: THREE.InstancedBufferAttribute;

  constructor(shapes: readonly Build[], paint: THREE.ShaderMaterial, most: number) {
    const parts = shapes.map((s) => s.done());
    const longest = Math.max(...parts.map((g) => g.getAttribute('position').count));
    const rows = Math.ceil((longest * shapes.length * PER_CORNER) / WIDE);
    const data = new Float32Array(rows * WIDE * 4);
    parts.forEach((g, s) => {
      const [at, normal, color, finish, part] = (['position', 'normal', 'color', 'finish', 'part'] as const).map((name) => g.getAttribute(name)) as [
        THREE.BufferAttribute, THREE.BufferAttribute, THREE.BufferAttribute, THREE.BufferAttribute, THREE.BufferAttribute,
      ];
      for (let i = 0; i < at.count; i++) {
        data.set([
          at.getX(i), at.getY(i), at.getZ(i), part.getX(i),
          normal.getX(i), normal.getY(i), normal.getZ(i), finish.getX(i),
          color.getX(i), color.getY(i), color.getZ(i), part.getY(i),
        ], (s * longest + i) * PER_CORNER * 4);
      }
      g.dispose();
    });
    const corners = new THREE.DataTexture(data, WIDE, rows, THREE.RGBAFormat, THREE.FloatType);
    corners.needsUpdate = true;

    // The only thing each corner is given is its number. The rest of a shorter shape is all at one spot, so nothing's drawn for it.
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(Array.from({ length: longest * 3 }, (_, i) => (i % 3 === 0 ? i / 3 : 0)), 3));
    const looks = new THREE.InstancedBufferAttribute(new Float32Array(most * 4), 4);
    looks.setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('look', looks);
    const m = paint.clone();
    m.defines = { ...paint.defines, ASSORTED: '' };
    // The clock and the rest stay shared with everything else.
    m.uniforms = { ...paint.uniforms, corners: { value: corners }, longest: { value: longest } };
    super(new THREE.InstancedMesh(g, m, most));
    this.looks = looks;
  }

  put(at: THREE.Matrix4, look: Look, color: THREE.Color = WHITE): void {
    const i = this.add(at, color);
    if (i >= 0) this.looks.setXYZW(i, look.shape, look.hurt ?? 0, look.hang ?? 0, look.lamps ?? 1);
  }

  override finish(): void {
    super.finish();
    this.looks.needsUpdate = true;
  }
}
