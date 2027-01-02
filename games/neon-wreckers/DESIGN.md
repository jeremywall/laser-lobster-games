# Neon Wreckers

Glowing cars wreck each other under a striped 1980s sunset. Boost into people, launch off ramps, grab weapons, and get the most wrecks before time runs out.

The plan is issue #599, built in four stages:

1. **Stage 1 (#600), built:** driving, ramming, the arena and a whole game, with the laser blaster.
   The arena was doubled and the bowl opened at the top after it (#609).
2. **Stage 2 (#601):** the other weapons and pickups, and bots.
3. **Stage 3 (#602):** synthwave music made live in code, and the sounds.
4. **Stage 4 (#603):** six cars, the full look, and polish.

1 to 8 players, everyone for themselves. No bots yet, so the lobby's bots sit this one out. It's tagged Action and Racing (`src/manifest.ts`). It's 3D, drawn with
three.js, with the camera behind your car. How it stays smooth online follows [Road Rascals](../road-rascals/DESIGN.md), though games can't import from each other.

**Beta only for now:** the manifest sets `testOnly: true`, so the game browser hides it and the server won't start it unless test tools are on (see the README).

Its version is in `package.json`, read by `src/manifest.ts`.

It's silly, not violent: a wrecked car bursts into neon bits and bouncing tires, and its driver floats off under a little parachute. Everything in it is our own, with no
real car makes, brands, songs or film characters.

## A game

| Phase | How long | What happens |
|---|---|---|
| `ready` | 4 s | 3, 2, 1, GO! Nobody can move. It says how to play. |
| `play` | 4 minutes | The fight. The clock counts down. |
| `done` | 8 s | Says who won while the cars roll to a stop, then back to the lobby. |

- **Most wrecks wins,** and a tie for first shares the win. That includes a tie at 0, so a game with no wrecks is shared by everyone.
- **In the last 30 s wrecks count double.** The clock turns yellow and "Wrecks ×2" shows under it.
- **Leaving** takes your car, your shots and your score out.

## Rules

### Driving (`src/physics.ts`)

- **Quick and grippy.** Gas reaches 32 units a second in under 2 seconds. Brake stops hard, then reverses (up to 13). Corners cost little speed.
- **Turbo** pushes you to 46 while you hold it, from a meter that starts half full. It empties in 3.3 s and needs a little in it (8 of 100) to start. It fills slowly by itself (5 a
  second), and faster while you drift (16) or are in the air (20).
- **Drift** turns you 40% quicker and lets the car slide wide. It counts as drifting, for the turbo, once you're sliding sideways at 4 or more.
- **Ramps:** you fly off anything that drops away, such as a ramp's end or the loop road's edge, and off a crest if you'd leave it upward at 11 or more. So at top speed
  the hump launches you, but the ramps up to the loop road don't unless you use turbo. In the air you can turn the car, but not where it's flying. It levels itself, and lands
  without losing speed.
- **Hard to get stuck:** driving at a pillar or the side of a ramp turns your nose along it, and you can always steer a little with the gas down.
- **On its roof:** a crash that closes at 36 or more throws the car that was hit into a tumble. If it comes down on its roof it slides for 0.9 s with no controls, then
  flips itself back with a hop.

### Over the rim (`climb`, `turnDown` and `easeIn` in `src/physics.ts`)

The bowl works like a skate ramp: it gets steeper to the rim, and has no wall at the top.

- **Faster means higher.** Arriving at top speed with the gas down takes you about 6 over the rim (1.4 s in the air), and turbo up to 24 (2.6 s). Gravity pulls in full on the
  bowl, and the engine pushes less the steeper it is, so near the top only your speed carries you.
- **Too slow,** and your nose swings round and you drive back down. You can't sit on the slope with the gas down.
- **An invisible wall you can't feel.** In the air, a car flying out loses its outward speed smoothly over the last 15 units or so and keeps its speed up and round. It can float up to 0.9 past
  the rim on the way up, and it's always back inside by the time it's down. Nobody can leave, however fast they're thrown.
- **Going up at an angle** carries you round the rim, and you come down further on.
- **Landing:** in the air the car turns itself to point where it'll be going, so it comes down nose first on its wheels and keeps at least 80% of its speed. Straight up, it turns the way you're
  steering. Landing anywhere on the slope turns the fall into speed along it. None of this ever hurts you.
- **Turbo** can't be used in the air by the rim: the meter fills there instead, even with the button held.
- **Ramming** works on the slope and over the rim too, along the slope, so a car coming down can hit one going up.

### Ramming (`ramDamage` in `src/match.ts`)

- **The faster you close in, the more it hurts:** 1.2 health for each unit a second above 9. Closing at 9 or less does nothing, so bumps and nudges are free.
- **Who was driving into whom:** each car's share is how much of the closing speed it brought. The car that was hit takes the full damage, the one that did all the driving
  takes 15%, and nose to nose at the same speed both take a bit over half.
- **Turbo** makes your ram hurt 35% more. One crash never takes more than 75 health.
- **The same two cars** can't hurt each other again for 0.4 s, so one crash counts once.
- **The kick** is shared 60 to 40: the one that was hit is thrown further.

### Health, wrecks and coming back

- **100 health.** It doesn't come back by itself (repair kits are stage 2). Cars smoke below 60, and smoke more, darker and with sparks below 30.
- **Who gets the wreck:** whoever hurt the car last, within 8 s. That's 1 point, or 2 in the last 30 s.
- **Wrecking yourself** takes 1 off your score, never below 0. That's when your own ram finishes you off and nobody else has hurt you for 8 s. What you take from a ram only
  counts as the other car's doing if they brought at least 30% of the closing speed.
- **Coming back:** after 3 s, at the start spot furthest from any other car, facing the middle, with full health and at least half a turbo meter.
- **Safe:** you can't be hurt for 2 s, shown by a bubble, or until you attack (fire, or bring 30% or more of a crash).

### Weapons and pads (`src/weapons.ts`)

- **35 pads** (`PADS` in `src/arena.ts`), spread evenly so there's one about 24 units away on average: in the tunnels, up on the raised roads, on the flat, and up the bowl. Every start spot is 24 to 26
  units from its nearest one. A full pad glows green with its weapon floating over it and a soft column of light, and an empty one is dark. It refills after 6 s.
- **You hold one weapon at a time.** With one in hand you drive over pads without taking anything. You lose it when you're wrecked.

| Weapon | What it does |
|---|---|
| 🔫 Laser blaster | 14 quick shots straight ahead, one every 0.16 s while you hold the button, 7 health each. They follow the slope you're on, skim up ramps, and stop at pillars, decks and the sides of ramps. They curve up the bowl and off into the sky, and nothing stops them over the rim. Each lasts 1.1 s, about 115 to 165 units. |

- **Adding a weapon:** its name, icon and numbers go in `WEAPONS`, what using it does goes in `fire` in `src/match.ts`, and its shape goes in `PICKUPS` in `src/models.ts`. Pads pick one of
  `WEAPONS` at random, and holding, the button and the screen work from the same list.

### The arena, Sunset Grid (`src/arena.ts`)

It's 368 across. There's nearly always a ramp, a pillar or a raised road within a second's drive.

- **The floor** is flat out to 146 units from the middle. Then it curves up, gently to 174.6 and round a tight arc after that, to a glowing pink rim at 184, 16 up and nearly upright. A cyan line marks where
  it turns steep. Nothing is drawn past the rim but its rounded-off edge.
- **The hump** in the middle has a ramp on each side and a tunnel through it, 10 wide.
- **The loop road** runs round it, 6 up and 11 wide, with no rails. Two ramps go up to it from the inside, straight out of the tunnel's ends, and two from the outside. You can drive under it.
- **The big circuit** goes round 105 from the middle: four raised roads, each with a ramp at both ends, and between them four more humps. Drive round and you go through their tunnels; drive
  out from the middle and you jump them.
- **Sixteen loose ramps.** Twelve point round the arena, and four bigger ones at 127 point straight up the bowl.
- **Cover:** 28 pillars and four wide towers, and the raised roads' legs.
- **Sixteen start spots,** eight nearer the middle (63 and 78) and eight further out (123 and 126), taking turns.
- **Nothing but pads past the flat.** The bowl's driving code doesn't look for walls, and a test checks that.

## Controls

The game's details panel on the site lists these too, from `controls` in `src/manifest.ts`. Keep that list the same as this game's section of `docs/CONTROLS.md`.

| Action | Keyboard | Controller | Touch |
|---|---|---|---|
| Steer | A and D, or ← and → | Left stick or d-pad | ◀ and ▶ |
| Gas | W or ↑ | R2 (RT) or ✕ (A) | Automatic |
| Brake, then reverse | S or ↓ | L2 (LT) or ○ (B) | Brake button |
| Turbo (hold) | Shift | R1 (RB) | Turbo button |
| Drift (hold while steering) | Space | □ (X) | Drift button |
| Use your weapon (hold to keep firing) | F or Enter | L1 (LB) | Weapon button |

- **Steering eases** to full lock in 0.17 s and back in 0.11 s (`src/controls.ts`).
- **A quick tap counts:** a button pressed and let go between two messages is still sent, and the server remembers a tap until its next tick.
- **Whichever you used last** is what the help text describes, and the touch buttons only show while you're using touch.
- M and T are left free for voice chat.

## Screen

- **Top left:** the time left, "Wrecks ×2" in the last 30 s, and who wrecked whom for the last 6 s.
- **Top right:** everyone's score, most first, faded while they're wrecked, with a 🗣️ by anyone talking in voice chat.
- **Bottom:** your health and turbo, and your weapon with the uses it has left. On touch the bars move to the top, or above the buttons on a phone held upright.
- **Middle:** the countdown, who you wrecked or who wrecked you, and who won.
- **A green diamond** ahead of the car shows where the laser's pointing while you hold one, and a ✕ shows while your shots are hitting.
- **Nothing flashes.** Glowing edges pulse by 7% every 6 s. The ✕ fades in and out and stays on through a burst of hits.
- **Names** float over the other cars. They show through things, and stay readable from the far side of the arena.
- **Arrows** round the edge of the screen, in each player's color, point at the cars you can't see (`src/finder.ts`). The bottom is behind you, and closer cars have bigger arrows.

## Bots and sounds

None yet: bots are stage 2, and the music and sounds are stage 3.

## Tuning

Almost every number that changes how it plays is in `src/tuning.ts`, and the weapons' are in `src/weapons.ts`.

| Setting | Value |
|---|---|
| `READY_SECONDS` / `PLAY_SECONDS` / `DONE_SECONDS` / `DOUBLE_SECONDS` | 4 / 240 / 8 / 30 |
| `TOP_SPEED` / `TURBO_SPEED` / `REVERSE_SPEED` | 32 / 46 / 13 |
| `GAS` / `TURBO_GAS` / `BRAKE` / `REVERSE_GAS` | 26 / 60 / 55 / 20 per second |
| `TURN_SLOW` / `TURN_FAST` / `DRIFT_TURN` / `AIR_TURN` | 2.7 / 1.8 rad per second / ×1.4 / 1.3 |
| `GRIP` / `DRIFT_GRIP` / `DRIFT_SLIDE` | 9 / 2.2 per second / 4 |
| `GRAVITY` / `SLOPE_PULL` / `LAUNCH` / `STEP_UP` | 30 / 0.5 / 11 / 1 |
| `CLIMB_FADE` / `SLOW_CLIMB` / `SWING` | 1.6 / 15 / 3.5 rad per second |
| `RIM_BRAKE` / `RIM_OVER` / `RIM_IN` | 70 per second / 0.9 / 0.5 |
| `RIM_TURN` / `SLOPE_KEEP` | 7 rad per second / 0.7 |
| `TURBO_FROM` / `TURBO_NEEDED` / `TURBO_USE` | 50 / 8 / 30 per second |
| `TURBO_FILL` / `TURBO_DRIFT_FILL` / `TURBO_AIR_FILL` | 5 / 16 / 20 per second |
| `FLIP_HIT` / `ROOF_SECONDS` / `ROOF_HOP` | 36 / 0.9 s / 7 |
| `CAR_RADIUS` / `CAR_HEIGHT` | 1.7 / 1.6 |
| `GENTLE` / `RAM_DAMAGE` / `RAM_MAX` / `TURBO_RAM` | 9 / 1.2 / 75 / ×1.35 |
| `RAMMER_SHARE` / `CREDIT_SHARE` / `RAM_GAP` | 0.15 / 0.3 / 0.4 s |
| `BOUNCE` / `PART_SPEED` | 0.45 / 4 |
| `BACK_SECONDS` / `SAFE_SECONDS` / `CREDIT_SECONDS` | 3 / 2 / 8 |
| `PAD_REACH` / `PAD_REFILL` | 3.2 / 6 s |
| Laser: uses / gap / damage / speed / life / reach | 14 / 0.16 s / 7 / 105 plus the car's / 1.1 s / 2.2 (`src/weapons.ts`) |
| Arena sizes | `src/arena.ts` |
| `STEER_IN` / `STEER_OUT` | 6 / 9 per second (`src/controls.ts`) |
| `DEADZONE` / `TRIGGER` | 0.15 / 0.1 (`src/gamepad.ts`) |
| `DELAY_MS` / `MAX_DELAY_MS` | 100 / 350 ms (`src/playback.ts`) |
| `EASE` / `BIG_MISS` / `BIG_KICK` | 0.2 / 4 units / 9 units a second (`src/self.ts`) |
| Camera: back / up / ahead / closest | 9.5 to 12 / 4.1 / 8 / 3.6 (`src/camera.ts`) |
| Camera by the rim: furthest out / extra height going up | 181 / 5 (`src/camera.ts`) |
| Bits in the air at once | 180, or 90 on touch and weak machines (`src/client.ts`) |
| Sharpness | up to 1.75, 1.25 on touch, 1 on weak machines (`src/client.ts`) |

## How it's built

### Server

- **The rules** are in `Match` (`src/match.ts`), which the tests drive directly. The server decides everything: places, crashes, shots, pads, health and scores.
- **Ticks** are every 50 ms, kept on the clock by `Pace` from the game SDK, and each state is stamped with when it was due. Inside a tick, cars and shots move in three steps.
- **The arena is plain numbers** (`src/arena.ts`): a height for the floor, tilted or flat slabs, raised roads that bend, and pillars. Slabs and pillars are looked up by 16-unit square. `groundAt` is what a car stands on at its height, so cars can
  drive both on and under the loop road. `wallsAt` is what it bumps into, and `solidAt` is what stops shots and the camera.
- **On the bowl, driving is laid out flat.** A car's yaw and speed are turned into what they'd be if the slope were unrolled (`Tip`, `layFlat` and `tipUp` in `src/physics.ts`), driven as
  anywhere else, and tipped back. So straight out means straight up, and on a steep slope use `speedOf` and `flatSpeed` rather than `vx` and `vz`. Crashes, lasers, the camera and the drawing use the same.
- **A browser sends** `{ drive: [steer, gas, held], n }`, with the turbo, drift and fire buttons added together in `held`. Nothing in the view is secret.

### Browser

- **Your own car** (`src/self.ts`) is driven straight away with the same `stepCar`. Each answer from the server is driven on from with everything you've done since, and the difference
  is eased in. A big one, such as a ram you couldn't see coming, is taken at once, and the drawn car catches up over a moment. Your car also bumps off the others where they're drawn.
- **Other cars** (`src/playback.ts`) are drawn 100 ms in the past, gliding between states by their stamps. On a bumpy connection that grows, up to 350 ms.
- **Your own shots** leave your car as soon as you press, drawn by the browser. The server's are the ones that count, so once in a while one looks like a hit and isn't.
- **Drawing:** the whole arena is one mesh, and so are all the car bodies, all the wheels, and so on (`src/cars.ts`, `src/crew.ts`). Shapes are built in code (`src/shapes.ts`) with flat
  colors baked in, and one small shader (`createPaint` in `src/scene.ts`) draws them with no lights, shadows or textures. It also draws the floor's grid lines.
- **The sky** is one dome with the sunset, the striped sun and the mountains worked out in its shader, drawn last so only the part you can see costs anything.
- **The camera** (`src/camera.ts`) comes in closer and higher rather than go through a wall, and stays under tunnel roofs and raised roads.
  By the rim it never goes further out than 181. It looks down on the car on the way up, swings round with it, and goes up over it instead of back through the rim on the way down.
- **On the beta site** the line under the frame counter shows draws, triangles and the game's own milliseconds a frame (moving everything and giving it to the graphics chip).

With 8 cars fighting for 80 s at 1280 by 720, that line said 11 to 19 draws, 18,600 to 21,100 triangles and usually 1.2 to 1.3 ms (0.9 to 8.8) on the build machine, which has no graphics chip. Those are
the numbers for stage 4 to stay within. The smaller arena measured the same way was 10 to 18 draws, 11,400 to 13,500 triangles and usually 1.1 ms (0.9 to 6.6).

## Known issues

- **Nobody has played it by hand yet.** It's been played through in a real browser by a script, with keys, touch and a pretend controller. Worth trying: how steering and drifting
  feel, how high and how long the flights over the rim are, whether two players find each other fast enough, whether wrecks come too often with 8 players, and whether rams feel fair on a slow connection.
- **Not tried with a real controller, or on a Chromebook or phone.** It drops sharpness on those, but there are no quality levels until stage 4.
- **On your own** there's nobody to wreck until bots come in stage 2, so it's only good for a drive.
- **Players who both ram at once on slow connections** each see their own side of it first, and then the server settles it.
