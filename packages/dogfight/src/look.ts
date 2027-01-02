import type * as THREE from 'three';
import type { PlaneView } from './shared.ts';
import type { Spot } from './world.ts';

/** What a game draws. The engine says where everything is and what happened, and the game shows it. */
export interface Look {
  /** A class for the whole game's box, so that the game's own stylesheet can change how the screen looks. */
  skin?: string;
  /** Colors for what's on the screen over the world: its words, and the boxes they're in. */
  colors: {
    /** The words, and the edges of things. */
    ink: string;
    /** The boxes behind the words. */
    panel: string;
    /** The boost meter, and its button. */
    boost: string;
    /** The big words in the middle, and the mark to aim at once a shot would hit. */
    banner: string;
    /** The health meter. */
    health: string;
    /** How hot the guns are, and the edges of the screen when you're hit. */
    heat: string;
  };
  /** What its missiles are called on the screen, such as "Duck" and "Ducks". Short, as they go on a button. */
  words: { missile: string; missiles: string };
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
  /** Everyone, along with those who've been taken down (`plane.out` is over 0): draw what's left of them there instead. */
  planes: readonly DrawnPlane[];
  shots: readonly DrawnShot[];
  missiles: readonly DrawnMissile[];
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

/** A shot in the air. */
export interface DrawnShot {
  /** Unlike any other shot's. */
  key: number;
  /** Whoever shot it. */
  color: THREE.Color;
  spot: Spot;
  /** Which way it's going, one long. */
  way: Spot;
  /** Seconds since it was shot. */
  age: number;
}

/** A missile in the air. Make it easy to see coming. */
export interface DrawnMissile {
  /** Unlike any other missile's. */
  key: number;
  /** Whoever launched it. */
  color: THREE.Color;
  spot: Spot;
  way: Spot;
  age: number;
  /** It's been shaken off, and can't hurt anybody. */
  lost: boolean;
}

export type FlightEvent =
  /** A plane skimmed off something, where it is now. `hard` is how fast it went into it. */
  | { what: 'skim'; plane: DrawnPlane; hard: number }
  | { what: 'shot'; plane: DrawnPlane }
  /** A missile left this plane. */
  | { what: 'launch'; plane: DrawnPlane }
  /** A missile popped here. `hit` is when it hit who it was after. */
  | { what: 'pop'; spot: Spot; hit: boolean; color: THREE.Color }
  /** A shot hit this plane, about here. */
  | { what: 'hit'; plane: DrawnPlane; spot: Spot }
  /** It was taken down, where it is now. */
  | { what: 'down'; plane: DrawnPlane }
  /** It's just come back, where it is now. */
  | { what: 'back'; plane: DrawnPlane };
