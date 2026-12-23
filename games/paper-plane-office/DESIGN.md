# Paper Plane Office

Paper planes loose in a giant office after everyone's gone home. You've got no engine, so you ride the air from vents, fans and hot copiers in a
race from the mail room to the open window.

The plan is issue #452, built in three stages. This is stage 1 (#457): flying, moving air, one route with two shortcuts, checkpoints, the four folds,
being printed again, the shredder, and races with points. Stage 2 (#458) adds bots, crumpling and coffee, tape, switches, supplies to throw and two more areas.
Stage 3 (#459) adds the last areas, the four surprises, a different route each race, papers and music.

1 to 8 players. **No bots yet:** the manifest doesn't set `bots`, so the lobby leaves them out. In the game browser it's tagged Racing and Action (`src/manifest.ts`).
It's 3D, drawn with three.js, with the camera behind your plane. The client's prediction and timing, the controller code and the server loop started as copies of
[Snack Bombers](../snack-bombers/DESIGN.md) (games can't import from each other).

**Beta only for now:** the manifest sets `testOnly: true`, so the game browser hides it and the server won't start it unless test tools are on (see the README).

Its version is in `package.json`, read by `src/manifest.ts`. The game browser shows it in the game's details panel, and it's beside the game's name at the
top while playing.

## A game

Three races (the default) or five, with the `races` option. That's about 6 or 9 minutes.

| Phase | How long | What happens |
|---|---|---|
| `pick` | 12 s | Before every race. Everyone's on the mail cart, picking a fold. |
| `ready` | 3 s | 3, 2, 1. It says how to play. |
| `race` | About 80 to 95 s | Everyone's thrown off the cart together. |
| `break` | 9 s | Between races: places, times and points, looking out of the window. |
| `over` | 15 s | After the last race: the final scores and who won. Then it's back to the lobby. |

- **The end of a race:** 20 s after the first plane's out of the window, or a moment after the last one if that's sooner. A race nobody finishes ends by itself after 180 s.
- **Places:** planes that got out, in order, and then everyone else by the furthest they got, even if they were being printed at the time.
- **Points by place:** 10, 7, 5, 4, 3, 2, 1, 1. The most over all the races wins, and a tie is shared.
- **Places on the cart** move along one each race.
- **Once you're out,** you watch your plane go, and then whoever's in front of those still flying.
- **Leaving** takes you out of the race and the scores.

## Rules

### Flying (`src/physics.ts`)

- **Nose down** speeds you up and **nose up** climbs and slows you down. Leave it alone and it drifts slowly back to a gentle glide.
- **You always sink a bit,** more when you're slow, so you have to find rising air.
- **Stalling:** under 6.5 the nose drops by itself, whatever you hold, until you're back up to 9.5. The screen says "Stalling! Nose down".
- **Near the floor** the air bunches up under you and starts to bring a diving nose up. It helps, but it won't save you from a steep dive.
- **Turning** costs a little speed, and you turn a bit worse when you're slow.

### The easy setting

- **It keeps you level:** the nose comes back to a glide quickly when you let go, and can't point very far up or down.
- **It stops you stalling,** by not letting you climb once you're slow, and brings the nose up near the floor if you've the speed for it.
- **It pulls you gently toward good air** when you aren't steering: the next vent or copier along the way, or just the way through. It never goes for the ducts, which are for people to find.
- **On by default** on phones and tablets, off elsewhere, and remembered on the device. It can be changed at any time.

### The folds (`src/folds.ts`)

Picked before each race, with a picture and stars for speed, turning and floating. You keep your last one until you change it, and the device remembers it.

| Fold | Speed | Turning | Floating | How it flies |
|---|---|---|---|---|
| Dart | 5 | 1 | 3 | Fast, turns badly, sinks fastest |
| Glider | 2 | 3 | 5 | Hardly sinks, but it's slow |
| Stunt | 3 | 5 | 3 | Turns more than twice as tightly as the Dart |
| Crumpled Ball | 2 | 4 | 1 | Drops like a ball, bounces off everything and rolls |

**The Crumpled Ball** never crashes on the floor. It rolls by itself at 15.5, bounces off walls and furniture, and vents and copiers throw it up in the air. Holding up bounces higher, and holding down
bounces less and rolls a bit faster. It's slower than a well-flown plane, but it never has to be printed again unless it's shredded.

### Moving air (`src/air.ts`)

| Air | What it does | How you see it |
|---|---|---|
| Floor vents (23) and hot copiers (3) | Lift you | Orange ribbons and dust going up |
| Fans (9) | Carry you along, and speed you up if you're facing their way | Blue ribbons and dust, and spinning blades |
| Air ducts (2) | The same, harder, round a corner | Blue ribbons and dust inside |
| Shredders (2) | Pull you down | Red dust |

- **Strongest in the middle** and gone at the edges. Rising air gives out toward the top, so nobody's pinned to the ceiling.
- **Two extra-strong vents** sit in front of the two ducts and throw you high enough to get in.

### The way through (`src/office.ts`)

- **A big U, 1,053 long:** the mail room, a door, the west cubicles, a door, the middle cubicles, a door, and the east cubicles to the open window. Glowing arrows on the floor and green signs show the way.
- **Two shortcuts** through air ducts, high on the wall, with yellow frames and signs. The first goes from the west cubicles to the middle ones and the second from the middle to the east. Each saves a well-flown plane 2 or 3 seconds. There's a shredder right under the first.
- **Ten checkpoints,** counting the start, each a dashed green line on the floor with a printer beside it. Going through a duct counts as going the same share of the way it skips, so it takes you past the checkpoints there too.
- **Never stuck:** there's rising air on the way at least every 62 along, and `test/stuck.test.ts` flies every fold out of every printer to the next checkpoint, with the easy setting on and off, and rolls a ball out of every corner of every cubicle.
- **What you see is what you hit:** the scenery is built from the same lists of rooms and boxes the rules use. Only small things (lamps, mugs and paper) and the curtains aren't solid.

### Bumping and crashing

- **Bumping into things** slows you by up to 45% and turns you away, but never below 7.5, so you always get going again. Nothing crumples until stage 2. On top of a desk you skid until you slide off.
- **Other planes** are just eased apart.
- **Landing on the floor** crashes you (except the ball). You lie there a moment, and 3 s after the crash the printer at your last checkpoint throws you out at 16, facing the right way.
- **The shredder** gets anything within 1.8 of its top, the ball included. You turn to confetti, and then it's the same.

### The start

- **Everyone's thrown** at 19 from side by side on the mail cart.
- **The boost:** press nose-down in the last second of the countdown, and still be holding it at the throw, for 9 more speed. Holding it from before then does nothing, and so does letting go too soon.
- **For 0.8 s after the throw** nose-down does nothing, so holding on a bit too long doesn't fly you into the floor.

## Controls

The game's details panel on the site lists these too, from `controls` in `src/manifest.ts`. Keep that list the same as this game's section of `docs/CONTROLS.md`.

- **Keyboard:** A and D or left and right steer. W or up is nose up, and S or down is nose down. E turns the easy setting on or off, and F flips up and down. While picking, A and D or 1 to 4 choose a fold.
- **Touch:** drag anywhere for a thumb joystick. The Easy and Up/down buttons are bottom right (top left while you're picking), and can be clicked too.
- **Game controller** (`src/gamepad.ts`): the left stick or d-pad steers and points, and chooses a fold while you're picking. △ (Y) is the easy setting and □ (X) flips. Several pads on one device count as one.
- **Up is nose up** unless it's flipped. The flip is remembered on the device.
- **Steering eases in** over 0.17 s.
- **Space and ✕ (A)** do nothing yet. They're kept for throwing supplies in stage 2.

## Screen

- **Top left:** your place, the clock and which race it is. The clock counts up, and then down from 20 in orange once somebody's out.
- **Top middle:** everyone's dot on the way from the cart to the window, with a tick for each checkpoint. On phones it's lower down.
- **Top right:** everyone in order with their points, 🖨️ for being printed, 🪟 for out, and a 🗣️ by whoever's talking in voice chat.
- **Bottom middle:** your speed, with the stalling part of the bar in red.
- **Under you:** your shadow with a white ring round it, straight down. It shows how high you are and what you're over.
- **In the middle:** the countdown, "Fly!", your place when you get out, and the last 5 seconds. Notes say when you crash, get shredded or get the boost, and who's out.
- **Names** float over everyone else, and streaks in their color follow their wing tips.
- **The light on a printer** is green on the one that would print you, and blue on the ones behind it.

## Looks

A huge moonlit office with warm desk lamps, and no assets: everything's boxes, flat paper triangles and painted canvases.

- **The light is baked** (`src/bake.ts`): the glow of 30 or so lamps, the moonlight and the bright patches under the windows are worked out once and painted into the corners of everything. Nothing in the office is lit as it's drawn, so it's cheap on phones.
- **The office** (`src/scenery.ts`): cubicles with notes pinned up, desks, screen savers, pigeonholes, parcels, whiteboards, city windows with shafts of moonlight, and the open window with its curtains blowing and the moon outside.
- **The air** (`src/breeze.ts`): all the ribbons are one draw and all the dust is another, moved by the graphics card.
- **The planes** (`src/plane.ts`): white paper with the player's lobby color on the wings and keel. They bank into turns and shiver when they stall.
- **The camera** (`src/client.ts`, `src/view.ts`) comes in closer when something's in the way, turns slowly for the ball so its bounces aren't sickening, and doesn't draw other planes right in front of it.
- **People who ask for less motion** (`prefers-reduced-motion`) get no shaking, shivering, blowing curtains or widening view. The air still moves, since you need to see it.

## Sounds

Made with the SDK's synth and a few filters (`src/sounds.ts`, chosen by `src/cues.ts`): wind that follows your speed, a rush when you're in moving air, a very quiet office hum, scrunching for a crash,
a growl and tearing for the shredder, beeps and a whoosh from the printer, bumps and bounces, checkpoints, the countdown, the boost, getting out, the last 20 seconds, picking a fold, and a win or lose tune.
Other people's are much quieter. There's no music until stage 3.

## Tuning

Nearly all of it is in `src/tuning.ts`. Distances are in units (a plane is about 2 long and a desk 5 high), and speeds are units a second.

| Setting | Value |
|---|---|
| `PICK_SECONDS` / `READY_SECONDS` / `LAST_SECONDS` / `RACE_MOST` | 12 / 3 / 20 / 180 s |
| `BREAK_SECONDS` / `OVER_SECONDS` | 9 / 15 s |
| `POINTS` | 10, 7, 5, 4, 3, 2, 1, 1 |
| `THROW_SPEED` / `THROW_PITCH` | 19 / 0.16 radians up |
| `BOOST_WINDOW` / `BOOST_SPEED` / `FLUNG_SECONDS` | 1 s / 9 more / 0.8 s |
| `GRAVITY` | 15 units/s² |
| `NOSE_UP` / `NOSE_DOWN` / `NOSE_RATE` | 0.85 / 1.05 radians / 2.1 radians a second |
| `SETTLE` / `SETTLE_EASY` | 0.55 / 3 a second |
| `STALL` / `STALL_OUT` / `STALL_NOSE` / `STALL_RATE` | 6.5 / 9.5 / 0.62 radians down / 2.4 radians a second |
| `CRUISE` / `CUSHION` / `CUSHION_RATE` / `TURN_COST` / `FASTEST` | 13 / 6 up / 3 radians a second / 1 unit/s² / 36 |
| `EASY_PULL` / `EASY_LOW` / `EASY_SLOW` / `EASY_NOSE` | 0.36 radians a second / 5 up / 10 / 0.5 radians |
| `AIR_GRIP` / `AIR_GAS` | 5 a second / 0.85 of the air's speed each second |
| `BODY` / `BUMP_COST` / `BUMP_LEAST` / `BUMP_TURN` / `PLANE_WIDE` | 0.55 / 0.45 / 7.5 / 0.35 / 1.5 |
| `BALL_GRAVITY` / `BALL_DRIFT` / `BALL_ROLL` | 13 units/s² / 13 / 15.5 |
| `BOUNCE` / `BOUNCE_UP` / `BOUNCE_DOWN` / `BOUNCE_SIDE` | 0.55 / 0.8 / 0.15 / 0.8 |
| `FLOOR` / `PRINT_SECONDS` / `PRINT_SPEED` | 0.45 up / 3 s / 16 |

| Fold | Drag | Turn (radians a second) | Sink | Lift |
|---|---|---|---|---|
| Dart | 0.006 | 1.15 | 1.45 | 1 |
| Glider | 0.0135 | 1.6 | 0.3 | 1.05 |
| Stunt | 0.0085 | 2.5 | 1 | 1 |
| Crumpled Ball | None (it has its own speeds) | 2.2 | None | 1 |

Each fold's numbers are in `src/folds.ts`. Where everything is, and how strong each bit of air is (most vents are 12.5, copiers 12, the ones by the ducts 17, fans 12, ducts 21), is in `src/office.ts`. How far you can be from a shredder's top
(`SHRED_HIGH`, 1.8) is there too. How fast steering eases is in `src/controls.ts`, dead zones are in `src/gamepad.ts`, and the camera and name tags are in `src/client.ts`.

**How long it takes:** a simple autopilot gets the Dart, Stunt and Glider out in about 59 to 65 s flying fast and low, 63 to 78 s flying carefully, and the ball in about 79 s. Letting go of everything with the easy setting on
gets there in about 75 to 95 s, with a crash or two for the Dart and the Stunt.

## How it's built

### Server

- **The rules** live in `Match` (`match.ts`), which the tests drive directly. The office, the air, the folds and the flying (`office.ts`, `air.ts`, `folds.ts`, `physics.ts`) are shared with the browser.
- **The building is a list of rooms** (boxes of air that overlap at doors and ducts) and a list of solid boxes in them. You're always kept inside a room, so nothing gets through a wall however fast it's going.
- **Progress** (`progressAt`) is how far along a line down the middle of the way through you are. The line's clear along the floor, so a ball can always roll it.
- **Ticks:** one every 50 ms, kept on the clock by `Pace` from the game SDK. Each state is stamped with `at`, the time it was due.
- **What happens** (boosts, crashes, shredding, printing, getting out) is sent as a list of news (`Happening`), numbered, for 2 s each. Browsers play the ones they haven't heard.
- **Two out in the same tick:** whoever crossed the window sooner within it.
- **Actions:** `{ fly: [turn, nose, easy], n }`, sent already flipped, and `{ fold }`, which counts while picking.
- **Size:** a state is under 4 KB with eight players. Nothing's secret, so everyone gets the same one.

### Browser

- **Your own plane** is flown straight away with the same `stepPlane` code (`self.ts`), then nudged toward where the server says it was. Crashing and being printed come only from the server. `test/self.test.ts` checks the two agree over a slow connection.
- **Other planes** are drawn 100 ms in the past, gliding between states spaced by their `at` stamps, not by when they arrive. On a bumpy connection that grows, up to 350 ms. Their news waits until they're drawn doing it.
- **Draws:** about 60 to 90 a frame with 8 players, and 30,000 to 60,000 triangles. There are no shadow maps and no lights except on the planes and the flying bits.
- **Slow devices:** phones, Chromebooks and 2-core devices start with fewer pixels and less dust, and Chromebooks and 2-core devices with no edge smoothing. Any device that can't keep up halves its dust and then drops its pixel count. The frame counter on the beta site says how many pixels it's drawing.

### Tests

`office.test.ts` (the way's clear, checkpoints, ducts, air), `physics.test.ts` (flying, stalling, the easy setting, the folds, air, bumping, the ball, and that nothing gets out of the building), `stuck.test.ts` (any fold can always get there, a clumsy little kid with
the easy setting included), `match.test.ts` (races, picking, the throw and the boost, printing, the shredder, places, points, leaving, and eight planes racing the whole way), `self.test.ts` (the browser and the server agreeing), `words.test.ts` (what the screen says and what you hear),
`gamepad.test.ts` (controllers and the thumb joystick) and `server.test.ts`.

## Known issues

- **Not play-tested yet** by people. The speeds, how much air there is, and how the folds compare are first guesses, checked with an autopilot.
- **The easy setting flies most of the way by itself.** Letting go of everything still finishes, though well behind anyone who's trying. If that feels like cheating, turn down `EASY_PULL`.
- **Without the easy setting it's hard** for someone who jabs at the keys: the test's clumsy kid crashes about 5 to 13 times a race.
- **Nobody has listened to the sounds.** Controllers were tried only with a pretend one in the browser.
- **Not tried on a real phone or Chromebook,** only at phone sizes in a browser on a computer without a graphics card, where it ran at about 26 to 33 frames a second.
- **You can go backward,** and nothing but the arrows says so.
- **Controllers** only work on secure pages (https or localhost), so not over plain http on home Wi-Fi.
