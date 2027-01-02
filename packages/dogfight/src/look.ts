import type * as THREE from 'three';
import type { PlaneView } from './shared.ts';

/** What a game draws. The engine says where everything is and what happened, and the game shows it. */
export interface Look {
  /** Colors for what's on the screen over the world: its words, and the boxes they're in. */
  colors: {
    /** The words, and the edges of things. */
    ink: string;
    /** The boxes behind the words. */
    panel: string;
    /** The boost meter, and its button. */
    boost: string;
    /** The big words in the middle. */
    banner: string;
  };
  /** Puts the world in the scene. `modest` is for a Chromebook or a phone: draw less. */
  create(scene: THREE.Scene, modest: boolean): Drawing;
}

export interface Drawing {
  /** Once a frame, after the camera's moved. */
  draw(frame: Frame): void;
  /** Something that just happened. */
  show(event: FlightEvent): void;
}

export interface Frame {
  planes: readonly DrawnPlane[];
  camera: THREE.Camera;
  /** Seconds since the last frame, and since the game opened. */
  dt: number;
  time: number;
}

/** A plane to draw. Shapes have their nose toward +z and their right wing toward -x. */
export interface DrawnPlane {
  id: string;
  color: THREE.Color;
  /** Where it is and how it's turned, tricks and all. */
  at: THREE.Matrix4;
  plane: PlaneView;
}

/** A plane skimmed off something, at this spot. `hard` is how fast it went into it. */
export type FlightEvent = { what: 'skim'; plane: DrawnPlane; hard: number };
