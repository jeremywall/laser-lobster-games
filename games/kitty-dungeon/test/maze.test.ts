import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BLOCK, blocked, buildMaze, distancesFrom, isWall, middleOf, RADIUS, walk } from '../src/maze.ts';
import type { Maze } from '../src/maze.ts';

const floors = (maze: Maze) => {
  const list: [number, number][] = [];
  for (let bz = 0; bz < maze.grid; bz++) {
    for (let bx = 0; bx < maze.grid; bx++) if (!isWall(maze, bx, bz)) list.push([bx, bz]);
  }
  return list;
};

test('the same seed always builds the same maze', () => {
  const a = buildMaze(1234, 9);
  const b = buildMaze(1234, 9);
  const c = buildMaze(1235, 9);
  assert.deepEqual(a, b);
  assert.notDeepEqual(a.walls, c.walls);
});

test('every room can be reached from the middle, and the way out is in the outer wall', () => {
  for (let seed = 1; seed <= 50; seed++) {
    const maze = buildMaze(seed * 7919, 9);
    assert.deepEqual(maze.start, [9, 9]);
    const distances = distancesFrom(maze, ...maze.start);
    for (const [bx, bz] of floors(maze)) assert.ok(distances[bz * maze.grid + bx]! >= 0, `seed ${seed}: ${bx},${bz} is cut off`);
    const [ex, ez] = maze.exit;
    assert.ok(ex === 0 || ez === 0 || ex === maze.grid - 1 || ez === maze.grid - 1);
    // Exactly one gap in the outer wall.
    const edge = floors(maze).filter(([x, z]) => x === 0 || z === 0 || x === maze.grid - 1 || z === maze.grid - 1);
    assert.deepEqual(edge, [maze.exit]);
    // It's a fair walk from the start.
    assert.ok(distances[ez * maze.grid + ex]! >= 20, `seed ${seed}: the exit is only ${distances[ez * maze.grid + ex]} steps away`);
  }
});

test('walls stop you, and you slide along them', () => {
  const maze = buildMaze(42, 9);
  const [sx, sz] = maze.start;
  // Find a wall right next to the start, and walk into it at an angle.
  const wallSide = [[1, 0], [-1, 0], [0, 1], [0, -1]].find(([dx, dz]) => isWall(maze, sx + dx!, sz + dz!))!;
  const body = { x: middleOf(sx), z: middleOf(sz), yaw: Math.atan2(wallSide[0]!, wallSide[1]!) + 0.2 };
  for (let i = 0; i < 10; i++) walk(maze, body, 1, 0.05);
  assert.ok(!blocked(maze, body.x, body.z));
  // Pressed up against the wall, but not into it.
  const edge = wallSide[0] ? body.x : body.z;
  const middle = middleOf(wallSide[0] ? sx : sz);
  assert.ok(Math.abs(Math.abs(edge - middle) - (BLOCK / 2 - RADIUS)) < 0.05);
});

test('nobody slips through a wall, however they wander', () => {
  const maze = buildMaze(7, 9);
  const body = { x: middleOf(maze.start[0]), z: middleOf(maze.start[1]), yaw: 0 };
  let seed = 3;
  const random = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
  for (let i = 0; i < 5000; i++) {
    if (random() < 0.1) body.yaw = random() * Math.PI * 2;
    walk(maze, body, random() < 0.9 ? 1 : -1, 0.05 + random() * 0.2);
    assert.ok(!blocked(maze, body.x, body.z), `stuck in a wall at ${body.x}, ${body.z}`);
  }
});
