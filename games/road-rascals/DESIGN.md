# Road Rascals

Wacky vehicles race round a closed track with item boxes. Three laps, and everyone's place is shown
live.

A 3D, third-person kart race: everyone drives a randomly chosen silly vehicle (a bathtub, a hot dog,
a rubber duck...) painted in their own colour, and the camera follows yours from behind. 1 to 8
players, with bots. In the game browser it's tagged Racing and Action (`src/manifest.ts`). It came
from issue #13; the vehicles, graphics and smoother driving came from issue #53.

Its version is in `package.json`, read by `src/manifest.ts`. The game browser shows it in the
game's details panel, and it's beside the game's name at the top while playing.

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
- **Bumps** (from issue #65): karts are circles of radius 1.5, whatever the vehicle looks like, and
  bounce off each other like bumper cars (`collide` in `src/physics.ts`). They never overlap: on
  contact they're moved apart until they just touch. Then both get an equal and opposite kick along
  the line between them, harder the faster they closed (bounciness `BUMP_BOUNCE` 0.6), and always at
  least enough to part them at `BUMP_MIN` 4 units/s so nobody stays wedged together.
  - The part of the kick along a kart's nose changes its speed: rear-ending someone pushes them
    on and slows you; a head-on crash sends you both backwards.
  - The rest is a **knock**: a sideways (or, past full reverse, backwards) slide that isn't steered
    and fades (`KNOCK_FADE` 4 per second, at most `KNOCK_MAX` 22 units/s). A side hit nudges you
    sideways. A knock into the wall stops at the wall.
  - A bump closing at `BUMP_FELT` 4 units/s or more makes a thump, a jolt on both karts (a hop
    and a wobble), and a gentle camera shake if it's yours.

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

## Vehicles

When the race starts the server gives every kart (bots too) a random vehicle, and it keeps it for the
whole race. The next race deals again. Nobody shares a shape until all 10 have been given out
(`Match` constructor, a shuffle). The shape is `vehicle` in each kart's state, so every screen shows
the same one. It's **looks only**: every vehicle has the same collision radius, speed and handling.

| # | Vehicle | # | Vehicle |
|---|---|---|---|
| 0 | Bathtub (with tap and bubbles) | 5 | Rubber duck |
| 1 | Hot dog (mustard on top) | 6 | Armchair |
| 2 | Giant shoe | 7 | Teacup on a saucer |
| 3 | Toaster (toast popping up) | 8 | Bumper car (with its pole) |
| 4 | Shopping cart | 9 | Rocket on wheels |

The names are `VEHICLES` in `src/shared.ts`, and each is built from three.js shapes in
`src/vehicles.ts` (add a name there and a builder in the other to add one). All face +z and fit about
2.8 wide by 4.4 long. The paint colour is the player's lobby colour.

## Controls

The game's details panel on the site lists these controls too, from `controls` in
`src/manifest.ts`. Keep that list the same as this game's section of `docs/CONTROLS.md`.

- **Keyboard:** up arrow (or W) is gas, down (or S) is brake and reverse, left and right (or A and D)
  steer. Space or Enter uses your item. No touchpad needed.
- **Touch:** the kart drives itself. ◀ and ▶ buttons steer, the 🛑 button brakes, and the item box
  (bottom right) uses your item. Touch controls appear once you touch the screen, and go away if you
  press a key.
- **Game controller** (`src/gamepad.ts`, from issue #145), laid out like a console kart racer.
  Plug one in or pair it and press any button; no setup.
  - The left stick steers, by how far it's pushed; the d-pad's left and right steer at full lock.
  - A (✕ on a PlayStation pad) is gas, B (○) brakes and then reverses.
  - The right trigger is gas and the left trigger brakes too, by how far they're squeezed.
  - LB (L1), or X (□), uses your item.
  - Xbox, PlayStation and other pads work by the browser's standard layout. Several pads on one
    device count as one.
  - While a controller was the last thing used, the touch buttons hide and the help text shows
    the controller buttons.
- **Steering eases:** the steering value ramps toward full lock (or toward where the stick is) in 0.2 s (`STEER_IN`) and back to
  centre in 0.125 s (`STEER_OUT`), the same at any frame rate. It's sent as a number between -1 and 1,
  so the server follows it.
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
- A slower kart up to 14 units ahead in their lane makes them move over 5 units to go round it
  rather than push into it.
- If they're nearly stopped (under 2 units/s) for 1.2 s while trying to go, they back off for
  0.6 s, then carry on, so they don't stay stuck nose to nose with another kart or a wall.
- They don't dodge bananas or look for item boxes.

## Sounds

Made with the SDK's synth (`src/sounds.ts`, chosen by `src/cues.ts`): countdown ticks and go, item
pickup, boost whoosh, shield chime, banana drop, a falling slide when you trip, a thump when you
bump another kart, lap and finish
tunes, and a win tune.

## Tuning

| Setting | Value | File |
|---|---|---|
| `TOP_SPEED` / `BOOST_SPEED` / `GRASS_SPEED` | 34 / 50 / 17 | `src/physics.ts` |
| `KART_RADIUS` | 1.5 | `src/physics.ts` |
| `BUMP_BOUNCE` / `BUMP_MIN` | 0.6 / 4 units/s | `src/physics.ts` |
| `KNOCK_FADE` / `KNOCK_MAX` | 4 per second / 22 units/s | `src/physics.ts` |
| `BUMP_FELT` (sound and jolt) | 4 units/s closing | `src/physics.ts` |
| `JOLT_FADE` / `SHAKE_FADE` / `SHAKE_SIZE` / `HARD_HIT` | 6 / 8 per second / 0.35 units / 25 units/s | `src/client.ts` |
| `OWN_BUMP_MS` (ignore the server's echo of a bump you already saw) | 500 ms | `src/client.ts` |
| Bot passing / un-sticking | 14 units ahead, 5 over / under 2 units/s for 1.2 s, back 0.6 s | `src/bot.ts` |
| `HALF_WIDTH` / `WALL_AT` | 11 / 17 | `src/track.ts` |
| `LAPS` | 3 | `src/shared.ts` |
| `READY_SECONDS` / `LAST_CHANCE_SECONDS` / `MAX_RACE_SECONDS` / `DONE_SECONDS` | 4 / 25 / 300 / 7 | `src/shared.ts` |
| `BOOST_SECONDS` | 2 s | `src/match.ts` |
| `SLIP_SECONDS` / `SAFE_SECONDS` | 1.4 s / 1.2 s | `src/match.ts` |
| `SHIELD_SECONDS` | 8 s | `src/match.ts` |
| `BOX_RESPAWN` / `BOX_REACH` | 5 s / 3.2 | `src/match.ts` |
| `BANANA_ARM` / `BANANA_LIFE` / `BANANA_REACH` | 0.8 s / 30 s / 2.2 | `src/match.ts` |
| `STEER_IN` / `STEER_OUT` | 5 / 8 per second | `src/controls.ts` |
| `DEADZONE` / `TRIGGER` | 0.15 of a stick's travel / 0.1 of a trigger's | `src/gamepad.ts` |
| `DELAY_MS` / `MAX_DELAY_MS` | 100 / 350 ms | `src/client.ts` |
| `STEP_S` (own-kart physics step) | 1/45 s | `src/client.ts` |
| `MAX_LEAN` / `MAX_WHEEL_TURN` | 0.12 / 0.5 rad | `src/client.ts` |
| Shadow map size / `SHADOW_SPAN` | 2048 (1024 on touch, none on weak machines) / 110 units | `src/client.ts`, `src/scene.ts` |
| Tone mapping exposure | 1.2 (ACES) | `src/client.ts` |
| Dust puffs in the pool | 64 (36 on touch, 20 on weak machines) | `src/client.ts` |
| Camera follow rates | yaw 3.5, position 9, look-at 10 per second | `src/client.ts` |
| Name tag height | distance × 0.05, kept between 0.7 and 1.8 units (so a steady size on screen); hidden closer than 9 units, fading in to full by 16; none on your own kart | `src/client.ts` |

The track's control points are `POINTS` in `src/track.ts`.

## How it's built

### Server

- **The rules** live in `Match` (`match.ts`), which the tests drive directly. The track and the
  driving (`track.ts`, `physics.ts`) are shared with the browser.
- **Ticks:** one every 50 ms, kept on the clock by `Pace` from the game SDK. Each state is stamped
  with `at`, the time it was due.
- The server holds all the truth: positions, laps, items, bananas, bumps. After every kart has
  moved, each pair is run through `collide`. A hard bump adds one to both karts' `bumps` and sets
  `hit` (how hard), and each kart's knock (`kx`, `kz`) is in the state.
- Clients only send their steering (`{ drive: [steer, gas], n }`) and `{ press: 'item' }`.
- `view(playerId)` includes only your own held item.

### Browser

- **Three.js**, as in Bonk City. The track, kerbs and walls are generated from the centre line
  (`scene.ts`), and the vehicles, boxes and bananas are built from shapes, so there are no assets.
  The road, grass and sky are drawn on canvases at start-up.
- **Look:** ACES tone mapping and sRGB output; a hazy-horizon sky dome with a sun and clouds, and
  fog fading to the same haze; a road texture with edge lines and a dashed middle, and a grass
  texture. The sun casts shadows from karts, trees, barriers and the start arch; the shadow area
  follows you, snapped to whole texels so it doesn't shimmer.
- **Small screens:** touch screens get a 1024 shadow map, a lower pixel ratio and fewer dust puffs.
  Weak machines (Chromebooks, 2 cores or fewer) get no shadows and no antialiasing. If a phone still
  drops frames, lower these first.
- **Motion touches:** wheels spin with the speed and the front ones turn into corners; the body
  leans out of corners; puffs of dust come from the back when spinning out, sliding round a corner
  or on the grass.
- **Spacing updates:** the browser spaces states by their `at` stamps, not by when they arrive.
- **Other karts** are drawn 100 ms in the past, gliding between states. If states start arriving
  late (a slow connection), the delay grows by up to 350 ms so there is still a next state to glide
  to, grows fast and shrinks slowly (30 ms a second).
- **Your own kart** is driven straight away with the same `stepKart` code (`self.ts`), in steps of at
  most 1/45 s, then nudged toward where the server says it was, so steering feels instant. The
  drawn kart closes any remaining gap smoothly (`slack` in `client.ts`) instead of jumping, unless
  it's more than 16 units (a jump across the track).
- **Bumping in the browser:** your own kart is bumped (with `collide`, moving only yours) off the
  other karts where they're drawn, so it bounces straight away and never visibly sinks into them.
  Its sound, jolt and shake play then; the server's report of the same bump within 500 ms is
  ignored. If the server saw the bump differently (it's comparing karts at a slightly different
  moment), the correction is blended in like any other. Other karts' jolts are held back by the
  drawing delay, so they jolt when they're drawn touching.
- **Camera:** 11 to 13.5 units behind (the distance eases with speed) and 5.6 up, looking ahead. Its
  turn rate and the look-at point are smoothed, and it never lags more than 0.7 rad behind where
  the kart points. It holds still while you spin out.

## Known issues

- **Game controllers** have tests (dead zone, stick and d-pad steering, buttons and triggers,
  the item button, several pads) but haven't been tried with a real controller in a browser.
  Browsers only offer controllers to secure pages (https or localhost), so over plain http on
  home Wi-Fi a controller may do nothing; the game then carries on without it. Controllers don't
  rumble, and there's no drift button (the game has no drifting).

- Road Rascals hasn't been play-tested by a person yet. Check the feel of steering, how fast bots
  are, and how it looks on touch screens.
- The graphics and vehicles of issue #53 were built without a browser to look at. Play-test, ideally
  on a phone and a tablet: do all 10 vehicles read well from behind, is the frame rate smooth with
  shadows and dust, is the tone mapping too dark or washed out (exposure), does the steering ease
  feel right, and does your own kart stay smooth on a slow Wi-Fi?
- Bumps (issue #65) haven't been felt by a person yet. Play-test on a phone and on a slow
  connection: do karts ever look like they sink into each other, do bumps feel punchy without
  sending you flying (`BUMP_BOUNCE`, `KNOCK_MAX`), is the camera shake gentle enough, and does a
  bump with someone on a laggy connection rubber-band? Two people both predicting the same bump
  each see their own kart bounce first, and the server then settles it.
- You can't see other players' held items, so bananas come as a surprise (on purpose).
