import { createServer } from '@lobster/dogfight/server';
import { manifest } from './manifest.ts';
import { world } from './world.ts';

export const game = createServer(manifest, world);
