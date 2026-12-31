import assert from 'node:assert/strict';
import { test } from 'node:test';
import { airPose, blowsIn, extraOf, lyingPose, newActing, stepActing, takeBlow } from '../src/acting.ts';
import { floorAt } from '../src/arena.ts';
import { Bot } from '../src/bot.ts';
import { newGait, stepGait, stepping } from '../src/gait.ts';
import { Match } from '../src/match.ts';
import { angleTo } from '../src/physics.ts';
import { lowestOf, recordedPose } from '../src/recorded.ts';
import type { RecordedPose } from '../src/recorded.ts';
import { TICK_MS } from '../src/shared.ts';
import type { PlayerView } from '../src/shared.ts';
import { isAboard } from '../src/vehicles.ts';
import { seeded } from './drive.ts';

/** Drawn frames for each tick of the server. */
const FRAMES = 3;
const DT = TICK_MS / 1000 / FRAMES;

test('whole rounds of bots, on every map: everyone’s on the ground when they should be, never in it, and every way of moving turns up', () => {
  const met = { jumps: 0, hardest: 0, softest: 0, flinches: 0, downs: 0, ups: 0, sideways: 0, back: 0, steps: 0 };
  let [frames, sunk, floating] = [0, 0, 0];
  for (const [n, map] of (['city', 'island', 'suburbs', 'forest'] as const).entries()) {
    const ids = ['a', 'b', 'c', 'd', 'e', 'f'];
    const match = new Match(ids, seeded(20 + n), {}, 'limited', n % 2 ? 'pairs' : 'none', ids);
    const bots = ids.map((id, i) => new Bot(id, seeded(50 + n * 10 + i)));
    for (const id of ids) match.noGhosts.add(id);
    const drawn = new Map(ids.map((id) => [id, { gait: newGait(), acting: newActing(), was: null as PlayerView | null }]));
    for (let tick = 0; tick < 90 * 20 && !match.finished; tick++) {
      for (const bot of bots) bot.think(match);
      match.tick();
      const state = match.view();
      const { arena } = match;
      if (!arena || match.phase !== 'play') continue;
      const blows = blowsIn(state);
      for (const p of state.players) {
        const d = drawn.get(p.id)!;
        const was = d.was;
        d.was = p;
        if (!was || (!p.alive && !p.down) || p.hidden || p.riding || was.riding || Math.hypot(p.x - was.x, p.z - was.z) > 2) { d.acting = newActing(); continue; }
        const blow = blows.find((b) => b.on === p.id);
        if (blow) { takeBlow(d.acting, blow, p.x, p.z, p.yaw); met.flinches++; }
        for (let f = 1; f <= FRAMES; f++) {
          const at = (a: number, b: number) => a + (b - a) * (f / FRAMES);
          const [x, y, z, yaw]: [number, number, number, number] = [at(was.x, p.x), at(was.y, p.y), at(was.z, p.z), was.yaw + angleTo(was.yaw, p.yaw) * (f / FRAMES)];
          const { gait, acting: a } = d;
          const [air, lying, round, over]: [boolean, typeof a.lying, number, number] = [a.air, a.lying, gait.round.foot, y - floorAt(arena, x, z, y + 0.5, true)];
          const busy = p.gliding || !!p.caught || p.washed !== 0 || isAboard(p) || p.sliding || p.dance > 0;
          stepGait(gait, ((p.x - was.x) / FRAMES), ((p.z - was.z) / FRAMES), yaw, DT);
          stepActing(a, { y, over, speed: gait.speed, busy, down: p.down > 0, help: p.helper ? p.help : 0 }, DT);
          if (a.air && !air) met.jumps++;
          if (a.lying !== lying) { if (a.lying === 'fallen') met.downs++; if (lying === 'rising') met.ups++; }
          if (gait.round.foot >= 0 && round < 0) met.steps++;
          if (a.landing < 1) [met.hardest, met.softest] = [Math.max(met.hardest, a.hard), Math.max(met.softest, a.depth * (1 - a.hard))];
          if (busy) continue;
          frames++;
          const time = tick * 0.05 + f * DT;
          let pose: RecordedPose;
          if (a.lying !== 'no') pose = lyingPose(a, [0, 0], time);
          else if (a.air) pose = airPose(a, gait.turn, 0);
          else {
            pose = recordedPose({ gait, time, extra: extraOf(a, stepping(gait)) });
            if (stepping(gait) > 0.9) { if (Math.abs(gait.side) > 0.8) met.sideways++; else if (gait.ahead < -0.5) met.back++; }
          }
          for (const v of [...pose.at, ...pose.pelvis, ...pose.chest, ...pose.hip.flat(), ...pose.knee, ...pose.ankle.flat(), ...pose.shoulders]) assert.ok(Number.isFinite(v), map);
          // Where the lowest bit of them is from the ground that's under them.
          const low: number = lowestOf(pose) + over;
          if (low < -0.12) sunk++;
          if (!a.air && a.lying === 'no' && (pose.down[0] || pose.down[1]) && low > 0.2) floating++;
          assert.ok(low > -0.6, `${low} in the ground on the ${map}`);
        }
      }
    }
  }
  assert.ok(frames > 20_000, `${frames}`);
  // Now and then for a frame or two, stepping up or off something: no more than that.
  assert.ok(sunk / frames < 0.004, `in the ground for ${sunk} of ${frames}`);
  assert.ok(floating / frames < 0.01, `over the ground for ${floating} of ${frames}`);
  for (const [what, count] of Object.entries(met)) assert.ok(count > 0, `no ${what}: ${JSON.stringify(met)}`);
});
