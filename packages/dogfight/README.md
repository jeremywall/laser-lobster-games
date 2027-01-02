# The dogfight engine

The flight engine that Dogfight Club and Neon Aces share. Everything the two do the same is here: flying,
the round, the server's loop, online play, the camera, the controls and what's on the screen. The plan is
issue #622.

**Only those two games may import it,** and they never import each other. The engine knows nothing about
either one. The rules and numbers are the same in both, so neither is easier.

Built so far (stage 1, #623): flying round. Guns, missiles, bots and sounds come in later stages.

## What a game brings

Two things, and nothing else:

| What | Where it's described | What it is |
|---|---|---|
| **Its world** | `World` in `src/world.ts` | How wide and high it is, how high the ground is anywhere, the obstacles, and where planes start. Plain numbers, as the server reads it too. |
| **Its look** | `Look` in `src/look.ts` | Colors for the words and boxes on the screen, and a `create` that puts the world in the scene and draws the planes and events the engine reports. |

Then its two halves are one line each:

```ts
export const game = createServer(manifest, world); // server.ts, from '@lobster/dogfight/server'
export const game = createClient(world, look);     // client.ts, from '@lobster/dogfight/client'
```

- **Obstacles** are all one shape: everything within `r` of a line from `a` to `b`. That's a post, a beam, the
  leg of an arch, or a ball if both ends are the same. Draw them as big as they are.
- **Hills** should be gentler than about 58°, so planes skim over them instead of into them.
- **Planes** have their nose toward +z and their right wing toward -x, and are about 5 to 6 across. Each comes
  with a ready matrix (`at`), tricks and all. A look never changes how big a target is or how well it flies.
- **Events:** only `skim` so far, when a plane touches the ground or an obstacle.

## Flying (`src/flight.ts`)

Point where you want to go, and the plane does the rest. Every number is in `src/tuning.ts`.

| What | Numbers |
|---|---|
| Speed (units a second) | 42 by itself, 72 boosting, 27 braking, and never under 16 |
| Turning | 1.3 radians a second (75°). Braking turns 1.5 times as fast, and boosting 0.75 |
| Climbing and diving | Up to 60°. Let go and it levels out, in under a second from the steepest |
| Banking | It leans up to 63° in a full turn by itself, and it's only for show |
| Boost | A full meter lasts 3.5 s and refills in 9 s. It needs 20 of 100 to start |
| Roll | 0.7 s right round, 13 units to the side, then 0.5 s before another trick |
| Loop | 1.7 s, about 25 units high, with a third of the steering, then 0.8 s before another trick |

- **It never stalls or spins,** and braking wins if you boost too.
- **A loop** ends about where it began, so somebody 25 units behind you ends up in front.
- **The ground and obstacles:** you're pushed out, turned along what you hit and slowed while you touch it.
  Head on, you go round the way you're steering. Each new hit adds to `bumps`, with how fast it was in
  `hit`, for the small bit of damage in stage 2. Hitting something in a loop ends the loop.
- **The edge:** in the last 120 units before `radius` the plane turns itself back, more strongly the further
  out it is. You can steer freely again once you're heading in. **The ceiling:** in the last 45 units you can
  climb less and less steeply. Loops can go a little over it.
- **Planes fly through each other.** The plan doesn't have them crash.
- **Directions:** `yaw` 0 faces +z, and goes up as you turn left.

## A round (`src/match.ts`)

| Phase | How long | What happens |
|---|---|---|
| `ready` | 4 s | 3, 2, 1. Everyone flies straight in toward the middle, from a ring, and can't steer yet |
| `play` | 4 minutes | Flying |
| `done` | 6 s | "Time's up!" while the planes fly on by themselves, then back to the lobby |

There's no score yet, so nobody wins and the lobby says so.

## Online play

- **The server decides everything.** It moves everyone every 50 ms with `Pace`, and sends every state,
  stamped with when it was due. A state is about 210 bytes a plane.
- **You send** steering, climbing and the buttons held, at most every 50 ms, with a number that the server sends
  back so the browser knows how old its answers are (`src/shared.ts`).
- **Your own plane** (`src/self.ts`) flies straight away in the browser, by the same rules. Each answer from the server
  is flown on from there with everything you've done since, and a fifth of the difference is blended in at a time. If
  only one of the two is well into a trick, or they're over 12 units apart, it takes the server's word, and the
  drawing glides over.
- **A trick's button counts for 0.25 s** after each press (`Presses` in `src/controls.ts`), so a press is never lost between
  messages and your browser and the server always agree that it happened.
- **Everyone else** is drawn about 100 ms in the past, gliding between states by their stamps, and through
  tricks (`src/playback.ts`). On a bumpy connection that grows, up to 350 ms.
- **How close it is:** the tests play 12 s of weaving, boosting, rolls and loops at up to 200 ms each way. Your plane stays within 4
  units of the server's, or 6 with a delay that keeps changing.

## The camera (`src/camera.ts`)

Behind the plane and a little above, looking ahead of it. It leans an eighth as far as the plane does, and never
rolls over. In a loop it waits behind where the loop began, a bit further back, and looks up at you going round. It
stays out of the ground and obstacles.

## The screen and controls

- **Controls** are in `src/controls.ts` and `src/gamepad.ts`, the same in both games, and listed in
  [`docs/CONTROLS.md`](../../docs/CONTROLS.md). The setting that turns up and down round is saved on the device as `dogfight-flip`, for both games.
- **On the screen** (`src/client.ts`, `src/finder.ts`, `src/style.css`): the time left, the boost meter (the Boost button itself fills up on
  touch), names over the planes in view up to 420 units away, an arrow and a name at the edge for each one that isn't (only the arrow on a phone),
  the radar, and everyone's names and colors with a 🗣️ by whoever's talking.
- **The radar** reaches 320 units, with ahead at the top. Arrowheads show which way each plane is heading, with a small mark above or
  below the ones 18 or more higher or lower than you. Ones further off are smaller, on the rim.
- **On the beta site** the line under the frame counter shows draws, triangles and the game's own milliseconds a frame.

## Tests

`pnpm test` in this folder runs the engine's. `pnpm test --changed` from the root also runs the tests of every game that uses the
engine when it changes, so both games are always tested. The worlds in `test/help.ts` are made up, so nothing here depends on a game.
