import { createClient } from '@lobster/dogfight/client';
import { look } from './look.ts';
import { world } from './world.ts';

export const game = createClient(world, look);
