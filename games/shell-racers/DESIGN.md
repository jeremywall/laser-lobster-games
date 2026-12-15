# Shell Racers

Turtle karts race round a closed track with item boxes. Three laps, and everyone's place is shown
live.

A 3D, third-person kart race: everyone drives a turtle in a shell-shaped kart in their own colour,
and the camera follows yours from behind. 1 to 8 players, with bots. In the game browser it's tagged
Racing and Action (`src/manifest.ts`). It came from issue #13.

## A game

One race. It's built on Bonk City's motorcycle handling and 3D set-up.

| Phase | How long | What happens |
|---|---|---|
| `ready` | 4 s | Karts sit on the grid (pairs, behind the start line) and can't move. The banner counts 3, 2, 1. |
| `play` | Until the race ends | Everyone races. `clock` counts up from 0. |
| `done` | 7 s | The winner is shown, then back to the lobby. |

The race ends when:

- every kart has finished, or
- 25 s have passed since the first kart finished (`LAST_CHANCE_SECONDS`; the banner says "Hurry!"), or
- 300 s have passed (`MAX_RACE_SECONDS`).

The winner is the first kart over the line after 3 laps. If nobody finishes, nobody wins. Karts that
didn't finish are ranked by how far they got. A kart that has finished drives itself slowly round
the track, out of everyone's way.

## Rules

### The track

- One closed loop (`src/track.ts`), about 1215 units a lap, with a 22-unit-wide road (`HALF_WIDTH` 11).
  It's a smoothed loop through control points, so every bend is wide enough for the road.
- Past the road's edge is **grass**: a top speed of 17 instead of 34. Further out, 6 units past
  the edge (`WALL_AT`), is a wall: you're stopped against it. Hitting it head-on slows you hard,
  scraping along it only a little.
- The start line is a chequered strip with an arch over it.
- **Laps** are counted by how far round you've got in total, not by checkpoints, so driving
  backwards takes you back and you can't cheat by turning round. The banner says "Wrong way!" when you
  face the wrong way while moving.
- **Places:** ordered by total distance. Karts that have finished are ordered by finish time.

### Driving (`src/physics.ts`)

- Gas speeds you up 20 units/s² to a top speed of 34. Letting go slows you slowly. Brake slows you at
  45 and then reverses (up to 9).
- Steering only bites when you're moving, and turns less the faster you go.
- Karts are circles of radius 1.5. Bumping another kart pushes you both apart, and slows the one
  behind slightly.

### Item boxes

- 6 rows of 3 boxes spread round the lap. Drive through one to get an item, if you aren't
  already holding one. The box comes back after 5 s.
- You hold one item at a time. **Other players can't see what you're holding** (the server only
  puts it in your own view).
- **Better items for the back:** the draw is weighted by place: the further behind you are, the more
  likely a boost (`drawItem` in `src/match.ts`).

| Item | Does |
|---|---|
| 🚀 Speed boost | 2 s with top speed 50 and a strong push. |
| 🍌 Banana | Drops behind you. It is harmless for 0.8 s, then trips the first kart that touches it (including you), then disappears. Lasts 30 s; at most 14 on the road. |
| 🛡️ Shield | A bubble for 8 s that soaks up one banana. |

- **Slipping:** a tripped kart spins for 1.4 s with no steering and no gas, and loses its boost. For
  1.2 s after that it can't be tripped again.

## Controls

- **Keyboard:** up arrow (or W) is gas, down (or S) is brake and reverse, left and right (or A and D)
  steer. Space or Enter uses your item. No touchpad needed.
- **Touch:** the kart drives itself. ◀ and ▶ buttons steer, the 🛑 button brakes, and the item box
  (bottom right) uses your item. Touch controls appear once you touch the screen, and go away if you
  press a key.
- **Lost connection:** the server keeps your last steering until you send more.

## Screen

- Big place ("3rd / 8") and lap ("Lap 2 of 3") at top left.
- A live standings list at top right with everyone's colour and, once finished, their time.
- A small map at bottom left with a dot for each kart.
- The item slot at bottom right.

## Bots

Bots see only what a person would see (`src/bot.ts`), and each is a bit different:

- They follow the track, aiming at a point 22 units ahead in their own lane, and drift between lanes
  a little. They ease off the gas before sharp bends.
- Each is slightly slower than a good human: top speed is 90–97% (`skill`).
- They use boosts and shields after 0.6–3 s of holding, and drop bananas only when a kart is within
  35 units behind.
- They don't dodge bananas or look for item boxes.

## Sounds

Made with the SDK's synth (`src/sounds.ts`, chosen by `src/cues.ts`): countdown ticks and go, item
pickup, boost whoosh, shield chime, banana drop, a falling slide when you trip, lap and finish
tunes, and a win tune.

## Tuning

| Setting | Value | File |
|---|---|---|
| `TOP_SPEED` / `BOOST_SPEED` / `GRASS_SPEED` | 34 / 50 / 17 | `src/physics.ts` |
| `KART_RADIUS` | 1.5 | `src/physics.ts` |
| `HALF_WIDTH` / `WALL_AT` | 11 / 17 | `src/track.ts` |
| `LAPS` | 3 | `src/shared.ts` |
| `READY_SECONDS` / `LAST_CHANCE_SECONDS` / `MAX_RACE_SECONDS` / `DONE_SECONDS` | 4 / 25 / 300 / 7 | `src/shared.ts` |
| `BOOST_SECONDS` | 2 s | `src/match.ts` |
| `SLIP_SECONDS` / `SAFE_SECONDS` | 1.4 s / 1.2 s | `src/match.ts` |
| `SHIELD_SECONDS` | 8 s | `src/match.ts` |
| `BOX_RESPAWN` / `BOX_REACH` | 5 s / 3.2 | `src/match.ts` |
| `BANANA_ARM` / `BANANA_LIFE` / `BANANA_REACH` | 0.8 s / 30 s / 2.2 | `src/match.ts` |

The track's control points are `POINTS` in `src/track.ts`.

## How it's built

### Server

- **The rules** live in `Match` (`match.ts`), which the tests drive directly. The track and the
  driving (`track.ts`, `physics.ts`) are shared with the browser.
- **Ticks:** one every 50 ms, kept on the clock by `Pace` from the game SDK. Each state is stamped
  with `at`, the time it was due.
- The server holds all the truth: positions, laps, items, bananas. Clients only send their steering
  (`{ drive: [steer, gas], n }`) and `{ press: 'item' }`.
- `view(playerId)` includes only your own held item.

### Browser

- **Three.js**, as in Bonk City. The track, kerbs and walls are generated from the centre line
  (`scene.ts`), and the karts, boxes and bananas are built from shapes, so there are no assets.
- **Spacing updates:** the browser spaces states by their `at` stamps, not by when they arrive.
- **Other karts** are drawn 100 ms in the past, gliding between states.
- **Your own kart** is driven straight away with the same `stepKart` code (`self.ts`), then
  nudged toward where the server says it was, so steering feels instant.
- **Camera:** 11 to 13.5 units behind and 5.6 up, looking ahead. It holds still while you spin out.

## Known issues

- Shell Racers hasn't been play-tested by a person yet. Check the feel of steering, how fast bots
  are, and how it looks on touch screens.
- You can't see other players' held items, so bananas come as a surprise (on purpose).
