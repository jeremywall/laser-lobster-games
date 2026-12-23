# Lawn Time Ago

Suburban dads race through history on time-traveling ride-on lawn mowers. Each lap is a later age on the same track, and
what gets mowed in one age changes the next: cut down a sapling in the dinosaur age, and there's no giant tree blocking the shortcut later.

The plan is issue #410, built in three stages. This is **stage 1** (#418): one track, three ages, driving, drifting, bumping, the grass,
the time storm, and the sapling, flowers and hedges. Still to come: bots, clippings, items, the Wild West and the far future, the dinosaur nest and
the mystery weed (stage 2), then a second track, more mowers and dads, and music (stage 3).

1 to 8 players. Alone, it's a practice race. No bots yet. In the game browser it's tagged Racing and Action (`src/manifest.ts`).
It's 3D, drawn with three.js, with the camera behind you. The driving, bumping, controller code and server loop started as copies of
[Road Rascals](../road-rascals/DESIGN.md) (games can't import from each other).

**Beta only for now:** the manifest sets `testOnly: true`, so the game browser hides it and the server won't start it unless test tools are on (see the README).

Its version is in `package.json`, read by `src/manifest.ts`. The game browser shows it in the game's details panel, and it's beside the game's name at the
top while playing.

## A game

One race of three laps, about two and a half minutes. Each lap is one age: **Dinosaurs**, **Castles**, then **Today**.

| Phase | How long | What happens |
|---|---|---|
| `ready` | 4 s | Everyone sits on the grid, in pairs behind the line. The banner counts 3, 2, 1. |
| `play` | About 40 s a lap | Everyone races. `clock` counts up from 0 in each age. |
| `storm` | 4 s | When the leader finishes the first or second lap: the jump to the next age. Then back to `play`. |
| `done` | 11 s | Everyone's points, then back to the lobby. |

- **The last lap** ends normally. The race ends 20 seconds after the first person crosses, or as soon as everyone has. Anyone still driving is
  placed by how far they got. Once you've finished, your mower rolls on by itself, cuts nothing and can't be bumped.
- **If nobody gets round in 180 seconds,** the storm comes anyway (or, in the last age, the race ends), so it can't go on forever.

### Points

| Place | 1st | 2nd | 3rd | 4th | 5th | 6th | 7th | 8th |
|---|---|---|---|---|---|---|---|---|
| Points | 10 | 8 | 6 | 5 | 4 | 3 | 2 | 1 |

- **Grass:** 4 for the most cut over the whole race, 2 for second and 1 for third. The same amount is the same bonus, and cutting none earns nothing.
- **The most points wins,** and a tie is a shared win. If the winner leaves while the points are up, it goes to the next best.

### People leaving

The race carries on, even for one person. Their mower goes, and what they mowed stays mowed. If the leader leaves, whoever's next is the leader.

## Changing history

Six spots can be mowed, each with a sign over it showing what it becomes if nobody does (such as 🌱→🌳). There's one history, shared by everyone.

| Spot | Age | Where | Mowed | Left alone |
|---|---|---|---|---|
| **The sapling** | Dinosaurs | Just inside the shortcut, on the right | The shortcut stays open | A giant tree blocks it |
| **The daisies** | Dinosaurs | On the left before the shortcut | Plain grass | A boost strip, 5.2 wide in the castle age and 9.2 today |
| **The fern hedge** | Dinosaurs | Across the inside of the third bend | A gap that stays open | A wall |
| **The roses** | Castles | On the right after that bend | Plain grass | A boost strip, 5.2 wide |
| **The castle hedge** | Castles | Across the inside of the fourth bend | A gap that stays open | A wall |
| **The tulips** | Castles | On the left of the home straight | Plain grass | A boost strip, 5.2 wide |

- **Mowing one** is just driving over it. Whoever does it first gets the credit, and everyone sees who it was straight away.
- **Only in its own age:** after that it's whatever it became, for the rest of the race.
- **There's one sapling,** because there's one shortcut, and once that's saved it stays open. The castle age has new flowers and a new hedge.
- **Going round:** every spot can be passed without mowing it. The sapling leaves room on its left.
- **A hedge** costs you 45% of your speed as you go through it. Once it's gone, the inside line's open to everybody.
- **A wall** covers a little over half of the track, on the inside of a bend, and the rest is always open. It has a striped post at the end you go round.
- **A blocked shortcut** is closed at both ends, so nobody can drive into a dead end.
- **A boost strip** gives you 0.9 s of boost, from when you leave it.

**Every combination works.** `test/history.test.ts` drives all 64 histories round the last age, and the 8 different ones in the castle age, with and without the shortcut where it's open.
It also drives all 64 with someone who only holds go and never steers.

## The time storm

When the leader finishes a lap, a whirlwind comes up the track to each person, picks them up and takes over the screen. For about 3 seconds it says what changed and who
did it ("Dave mowed the sapling: the shortcut stays open"), and which old boost strips got wider. Then everyone comes out over the start line of the next age,
**in their order, half a second apart**, already going at 20. The lawn's long again and everything's in its new place.

## Rules

### The track

- **One closed loop** (`src/track.ts`), about 1230 long and 28 wide, all of it lawn, lined with mossy rocks, a castle wall or a picket fence. It's the same in every age.
- **The shortcut** leaves the loop on the right after the first bend and cuts off the top of the second. It's 13 wide and saves about 100, or 3 seconds.
- **The pond** is on the outside of the first bend, right where a shove would put you. Falling in takes 2 seconds, and then you're back on the track, at or just behind where
  you left it.
- **Laps and places** go by how far round you've got since the start of the age. Every place on the track, the shortcut included, counts as one distance round the loop, so driving
  backward takes off just what it put on, and going in and out of the shortcut gains nothing. The banner says "Wrong way!" if you face the wrong way.

### Driving (`src/physics.ts`)

- **Go** speeds you up to 30. Letting go slows you slowly. Brake slows you quickly and then reverses, up to 9.
- **Steering** turns tighter the slower you go. With go held you can turn even against a wall.
- **Drifting:** hold drift while steering at 16 or more, and the mower slides that way until you let go. Steering into the slide tightens it and steering out opens it up. Sparks from the back
  wheels show what it's earned: gray for nothing yet, blue for a small boost (0.55 s) and orange for a big one (1 s). Let go to get it. The boost's top speed is 40. Braking, a bump, a wall or slowing below 11 ends
  the slide with nothing. A hard slide earns it faster than a gentle one.
- **Walls** slow you a little if you scrape along them and a lot if you hit them head-on, and turn you along them.
- **Stuck:** anyone trying to drive for 2.5 seconds without getting more than 2 away is put back on the track, like after the pond.
- **Bumps:** mowers are circles of radius 1.5 and bounce off each other. The part of the knock along your nose changes your speed. The rest shoves you sideways, a bit harder than in Road Rascals.
  A bump also ends a drift.

### Grass

- **The whole track is long grass** at the start of each age. Your mower cuts everything within 2.1 of its middle, in a stripe tinted with a bit of your color.
- **A square counts for whoever cut it first.** Going over it again gets nothing, so the leader takes the racing line and everyone behind has to go wider for fresh grass.
- **The number on screen** (🌿) is how many squares you've cut all race. A clean lap in fresh grass is about 2,300. A lawn is about 15,000.
- The pond, walls, boost strips and a blocked shortcut aren't grass.

## Controls

The game's details panel on the site lists these too, from `controls` in `src/manifest.ts`. Keep that list the same as this game's section of `docs/CONTROLS.md`.

- **Keyboard:** A and D or left and right steer, W or up goes, S or down brakes and then reverses. Hold Space to drift.
- **Touch:** dragging on the left half is a thumb joystick that steers, side to side. Going is automatic. There's a big Drift button and a Brake button, bottom right. They show once you touch the screen and
  go when you use a key or a controller.
- **Game controller** (`src/gamepad.ts`): the left stick or d-pad steers, R2 (RT) goes and L2 (LT) brakes, by how far they're squeezed. Hold ✕ (A) or R1 (RB) to drift. Several pads on one
  device count as one.
- **Steering eases** toward full lock in 0.2 s and back in 0.125 s, on every kind of control.

## Screen

- **Top left:** your place, the age and lap, and your grass.
- **Top right:** a small map with everyone's dot, the pond, and an icon for every spot: what it is now (🌱 🌼 🌿), or what it became (🌳 ⚡ 🧱). Spots that were mowed are gone.
- **Names** over everyone else, the same size however far away they are, up to a point. They fade out up close.
- **In the middle:** the countdown, "Splash!", "Hurry! 12" and your place once you've finished. A note says who mowed what as it happens.
- **At the end:** a table of places, grass and points.
- The game doesn't show who's talking itself, so in voice chat the site's top bar lists them.

## Looks

Bright and cartoony, with no assets: everything's made of simple shapes and painted canvases.

- **The dads** (`src/dad.ts`) wear a polo shirt, khaki shorts, white socks pulled right up, sandals and a visor, with a mustache and sunglasses. The mower, visor and shirt are their player's color. Skin and hair vary.
  Everyone's on the same ride-on mower, with a humming time machine taped to the back.
- **The ages** (`src/scenery.ts`) each have their own sky, haze, grass, edging and scenery: a volcano, long-necks and T. rexes among tree ferns; castles, tents and a windmill; and streets of houses with gnomes, barbecues and
  flamingos. Someone from each age is having a dip in the pond.
- **People who ask for less motion** (`prefers-reduced-motion`) get no spinning, camera shake or swaying grass.

## Sounds

Made with the SDK's synth and a few oscillators (`src/sounds.ts`, chosen by `src/cues.ts`): a mower engine that follows your speed and whines in a drift, a hiss while you're cutting fresh grass,
bumps, a splash (a quieter one for other people's), a snip when you mow a spot, a ping for each level of drift boost, a whoosh for the boost, the time storm, coming out of it, the countdown, a finish jingle and a win or lose tune. No music yet.

## Tuning

Nearly all of it is in `src/tuning.ts`. Distances are in units (a mower is about 4 long).

| Setting | Value |
|---|---|
| `READY_SECONDS` / `STORM_SECONDS` / `SWEEP_SECONDS` / `DONE_SECONDS` | 4 / 4 (of which the whirlwind takes 1) / 11 s |
| `RELEASE_GAP` / `RELEASE_SPEED` | 0.5 s apart / at 20 |
| `LAST_CHANCE_SECONDS` / `MAX_AGE_SECONDS` | 20 / 180 s |
| `PLACE_POINTS` / `GRASS_POINTS` | 10, 8, 6, 5, 4, 3, 2, 1 / 4, 2, 1 |
| `HALF_WIDTH` / `CUT_HALF` / `EDGE` | 14 / 6.5 / a mower's middle stops 1.4 short of the edge |
| `TOP_SPEED` / `BOOST_SPEED` / `DRIFT_TOP` / `REVERSE_SPEED` | 30 / 40 / 28 / 9 |
| `GAS` / `BRAKE` / `REVERSE_GAS` / `BOOST_GAS` / `OVER_SPEED` / `COAST` | 19 / 45 / 14 / 55 / 26 / 0.7 a second |
| `TURN` / `TURN_FADE` / `PIVOT_SPEED` | 2.2 radians a second / 0.95 less at top speed / 3.5 |
| `DRIFT_SPEED` / `DRIFT_STEER` / `DRIFT_KEEP` | 16 to start / 0.3 of full lock / 11 to keep going |
| `DRIFT_TURN` / `DRIFT_BEND` | 1.4 radians a second / 0.75 either way for steering |
| `DRIFT_SMALL` / `DRIFT_BIG` | 0.55 / 1.15 s of sliding |
| `SMALL_BOOST` / `BIG_BOOST` / `STRIP_BOOST` | 0.55 / 1 / 0.9 s |
| `MOWER_RADIUS` / `BUMP_BOUNCE` / `BUMP_MIN` / `BUMP_SHOVE` | 1.5 / 0.7 / 5 / 1.35 times the sideways part |
| `KNOCK_FADE` / `KNOCK_MAX` / `BUMP_FELT` | 3 a second / 24 / 4, closing |
| `POND_RADIUS` / `POND_SIDE` / `DUNK_SECONDS` | 11 / 15 from the middle of the track / 2 s |
| `STUCK_SECONDS` / `STUCK_DISTANCE` | 2.5 s / 2 |
| `CELL` / `DECK` | Squares of 1.5 / cuts out to 2.1 |
| `SPOT_REACH` / `HEDGE_SLOW` | 1.2 / 0.45 |
| `STRIP_HALF` / `STRIP_LENGTH` / `WALL_THICK` | 2.6 then 4.6 / 7 (all half-sizes) / 1.6 |

The spots, where they are and what they become are one list: `SPOTS` and `KINDS` in `src/history.ts`. The track's shape is `POINTS` and `CUT_POINTS` in `src/track.ts`. How fast steering eases is in
`src/controls.ts`, dead zones are in `src/gamepad.ts`, and how the camera and mowers move on screen is at the top of `src/client.ts`.

## How it's built

### Server

- **The rules** live in `Match` (`match.ts`), which the tests drive directly. The track, history, lawn and driving (`track.ts`, `history.ts`, `lawn.ts`, `physics.ts`) are shared with the browser.
- **The ground:** `groundFor(age, history)` works out the track for an age from what was mowed: whether the shortcut's open, the walls and the boost strips. Both sides work it out for themselves, so only who mowed what is sent.
- **Ticks:** one every 50 ms, kept on the clock by `Pace` from the game SDK. Each state is stamped with `at`, the time it was due. People take turns at being moved first, so nobody always wins a square two reached at once.
- **Actions:** `{ drive: [steer, gas, drift], n }` and `{ lawn }`, see below.
- **Only new squares are sent.** The lawn is a grid of 229 by 198 squares, and the server keeps a list of them in the order they were cut. Each state has the ones cut since the last state that player was sent, three characters each. That's under 120 characters with two people cutting, in a state of
  about 1.8 KB with eight. A browser that finds it's missed some, such as after opening the page again, says how many it has (`{ lawn: 0 }`) and gets the rest in one go: under 60 KB for a whole lawn.
- **`driver.ts`** is a simple driver that goes round whatever's in the way. Mowers that have finished use it, and so do the tests.

### Browser

- **Your own mower** is driven straight away with the same `stepMower` code (`self.ts`), drifting and boosts included, then nudged toward where the server says it was. It bumps off the others where they're drawn. `test/self.test.ts` checks that the two agree over a slow connection.
- **Your own stripe** is cut straight away too. If the server never agrees, the grass stands up again after 1.5 s. Other people's appears when they're drawn cutting it.
- **Other mowers** are drawn 100 ms in the past, gliding between states spaced by their `at` stamps, not by when they arrive. On a bumpy connection that grows, up to 350 ms.
- **The grass** (`grass.ts`) costs the same however much is cut. Two small pictures, a pixel for each square, say what's lawn and who cut it. The ground's shader paints stripes from them, and the blades of long grass, which are one draw and always around the camera, look themselves up in the same pictures to know whether to stand up.
- **The next age** (`world.ts`) is built while the storm covers the screen, so there's no stutter in the race.
- **Draws:** about 35 to 60 a frame with 8 players. What lines the track, each kind of scenery and all the flying bits (`bits.ts`) are one draw each. A frame's script takes about 2 ms.
- **The land** past the track is in many pieces and pushed back a little. As two huge triangles, rounding put it in front of the lawn for a frame now and then.
- **Slow devices:** phones start with smaller shadows, less grass and scenery and fewer pixels, and Chromebooks and 2-core devices with no shadows and no edge smoothing. Any device that can't keep up drops its shadows and half its grass first, and then its pixel count. The frame counter on the beta site says
  which it's doing.

### Tests

`history.test.ts` (each spot, every combination), `lawn.test.ts` (grass), `match.test.ts` (the storm, laps, the finish, points, the pond, bumps, drifting, leaving), `self.test.ts` (the browser and the server agreeing), `words.test.ts` (what the screen says and what you hear),
`gamepad.test.ts` and `server.test.ts`.

## Known issues

- **Not play-tested yet** by people. The speeds, the drift, how hard bumps are and how much each spot matters are first guesses.
- **Nobody has listened to the sounds,** and controllers have tests but haven't been tried with a real one.
- **Not tried on a real phone,** only at phone sizes in a browser on a computer without a graphics card, which can't show the real frame rate.
- **The grass bonus** is worth less than a place or two, so it may not tempt people off the racing line. Watch for that on beta.
- **Red players' stripes** look yellow, because red on green does.
- **Controllers** only work on secure pages (https or localhost), so not over plain http on home Wi-Fi.
