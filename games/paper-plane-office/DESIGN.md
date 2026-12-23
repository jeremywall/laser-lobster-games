# Paper Plane Office

Paper planes loose in a giant office after everyone's gone home. You've got no engine, so you ride the air from vents, fans and hot copiers in a
race from the mail room to the open window.

The plan is issue #452, built in three stages. Stage 1 (#457) was flying, moving air, one route with two shortcuts, checkpoints, the four folds,
being printed again, the shredder, and races with points. Stage 2 (#458) added bots, crumpling and coffee, tape, switches, supplies to throw, the break room and the copy room.
Stage 3 (#459) adds the last areas, the four surprises, a different route each race, papers and music.

1 to 8 players, with bots. In the game browser it's tagged Racing and Action (`src/manifest.ts`).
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
| Floor vents (24) | Lift you | Orange ribbons and dust going up |
| Hot things (9): copiers, the microwave and the toaster | Lift you, and dry you at once if you're soggy | The same, off something glowing |
| Fans (12) | Carry you along, and speed you up if you're facing their way | Blue ribbons and dust, and spinning blades |
| Air ducts (2) | The same, harder, round a corner | Blue ribbons and dust inside |
| Shredders (3) | Pull you down | Red dust |

- **Strongest in the middle** and gone at the edges. Rising air gives out toward the top, so nobody's pinned to the ceiling.
- **Two extra-strong vents** sit in front of the two ducts and throw you high enough to get in.

### The way through (`src/office.ts`)

- **A big U, 1,054 long:** the mail room, the west cubicles, the break room, the copy room, and the east cubicles to the open window, with a door between each. Glowing arrows on the floor and green signs show the way.
- **Two shortcuts** through air ducts, high on the wall, with yellow frames and signs. The first goes from the west cubicles to the break room and the second from the copy room to the east cubicles. Each saves a well-flown plane 2 or 3 seconds. There's a shredder right under the first.
- **Ten checkpoints,** counting the start, each a dashed green line on the floor with a printer beside it. Going through a duct counts as going the same share of the way it skips, so it takes you past the checkpoints there too.
- **The break room** has a kitchen along one side, with a coffee machine whose pipe runs under the ceiling and leaks in three places, a microwave and a toaster to dry off over, a fridge, vending machines and tables.
- **The copy room** has a row of hot copiers that throw sheets of paper across the way, one more copier on the way, a shredder for whoever cuts the corner, shelves and piles of paper.
- **Never stuck:** there's rising air on the way at least every 62 along. `test/stuck.test.ts` flies every fold out of every printer to the next checkpoint, with the easy setting on and off and with nobody steering at all, and rolls a ball out of every corner of every room.
  `test/mischief.test.ts` does it again fully crumpled and soggy the whole time, with the six switches every way they can be (all 64).
- **What you see is what you hit:** the scenery is built from the same lists of rooms and boxes the rules use. Only small things (lamps, mugs and paper) and the curtains aren't solid.

### Bumping and crashing

- **Bumping into things** slows you by up to 45% and turns you away, but never below 7.5, so you always get going again. A hard one crumples you too (below). On top of a desk you skid until you slide off.
- **Other planes** are just eased apart.
- **Landing on the floor** crashes you (except the ball). You lie there a moment, and 3 s after the crash the printer at your last checkpoint throws you out at 16, facing the right way.
- **A shredder** gets anything within 1.8 of its top, the ball included. You turn to confetti, and then it's the same.

### Crumpling and tape

- **A hard bump crumples you** a level, up to three: at least half square on, and at least 8 fast into the wall. Then nothing does for 1 s, so one crash into a corner only counts once.
- **Each level** adds 8% to a plane's drag and makes it sink 0.15 a second faster. The ball rolls and drifts 5% slower for each. It crumples off walls like everyone else, but not from bouncing on the floor.
- **You can see it:** the paper gets creased, knocked about and shadowed, and the wings sag. A label over your speed says how crumpled you are.
- **Tape dispensers (6)** stand beside the way in a ring on the floor. Pass inside the ring, under 17 high, and all your crumples come off.
- **Being printed again** makes you flat, dry and new.

### Coffee

- **Drips (3)** run from the leaky pipe in the break room all the way to the floor, so they get the ball too. **Big mugs (9)** stand on tables, and only get you if you fly low over them. The good way through keeps clear of all of them.
- **Soggy for 5 s:** heavier, a bit slower, and rising air does a bit less. You turn brown and drip.
- **Flying over something hot** dries you at once: any copier, the microwave or the toaster. Floor vents don't.

### Switches

- **Six cords** hang from the ceiling, each with a big handle and dashes along the floor to its fan. Fly through one, at any height, and its fan changes for 6 s and then goes back. Until then, flying through it again does nothing. It blinks just before.
- **Three fans are usually on,** and their cords hang past them, so you can turn one off for whoever's behind you: the west cubicles, the break room, and halfway down the east cubicles.
- **Three are usually off,** and their cords hang before them, off to one side, so you can turn on a strong push for yourself: into the copy room, into the east cubicles, and at the window.
- **Green** means the fan's on, and red that it's off. Its ribbons go limp and its blades stop.
- **They all start as usual** each race. No fan's ever needed to get anywhere (see "Never stuck").

### Supplies

- **Drawers** float in eight pairs across the way, with a glow to show how high they count (16). Fly through one and you might find something. You can look in the same one again after 8 s, and other people looking in it doesn't matter.
- **Further back finds more:** in first place there's a 40% chance, going up evenly to always in last. On your own you always do.
- **You hold one,** and it hangs under your plane, where everyone can see it. While you do, drawers do nothing.
- **Throwing it** sends it by itself at the nearest plane ahead of you, or the nearest behind if nobody ahead is within 130. If nobody is at all, you keep it. It's lost if a wall gets in the way or they crash first, but it goes over furniture.

| Supply | What it does |
|---|---|
| Sticky note | Covers part of their screen for 2 s, never all of it. Bots wobble about. |
| Rubber band | Turns them about 30° and shoves them about 5 sideways, one way or the other |
| Paper clip | Pulls their nose down for 3 s. Pulling up still works. The ball gets heavy and hardly bounces. |

- **Nobody can be hit again for 3 s** after a hit, and nothing's aimed at them until then.

### Flying sheets

The three copiers along the copy room's wall each throw a sheet of paper across the way every 2.7 s. One that hits you shoves you along with it and costs 18% of your speed. It doesn't crumple you.
Where they are depends only on the race's clock (`src/sheets.ts`), so nobody has to be told.

### The start

- **Everyone's thrown** at 19 from side by side on the mail cart.
- **The boost:** press nose-down in the last second of the countdown, and still be holding it at the throw, for 9 more speed. Holding it from before then does nothing, and so does letting go too soon.
- **For 0.8 s after the throw** nose-down does nothing, so holding on a bit too long doesn't fly you into the floor.

## Bots (`src/bot.ts`)

They steer, point their noses and throw like everybody else, without the easy setting.

- **Folds:** each picks one that few of the others have, and tends to change between races.
- **The way:** they head for the next rising air, go up in it, and fly lower and faster out of it the better they are. Each keeps a bit to one side, so they don't fly nose to tail.
- **Shortcuts:** better ones mean to take each duct more often (20% to 47% of the time). They go over the strong vent first, and think better of it if they're too low to get in. Balls leave the first one alone.
- **What's lying about:** they go for a tape dispenser once they're crumpled, look in drawers just ahead when they've nothing, and sometimes go for a switch: about half the time for a fan that's off, and a quarter for one that's on.
- **Throwing:** 1.5 to 7.5 s after they find something, sooner for the better ones.
- **Mistakes:** every 3 to 16 s, they steer the wrong way, dive, climb too hard or let go of everything for 0.3 to 1.1 s. Clumsier ones do it more often, for longer. They also bump into things, get soaked, and miss the boost.
- **Skill** goes from 0.15 to 0.9, spread evenly over the bots in a game.

## Controls

The game's details panel on the site lists these too, from `controls` in `src/manifest.ts`. Keep that list the same as this game's section of `docs/CONTROLS.md`.

- **Keyboard:** A and D or left and right steer. W or up is nose up, and S or down is nose down. E turns the easy setting on or off, and F flips up and down. While picking, A and D or 1 to 4 choose a fold.
- **Touch:** drag anywhere for a thumb joystick. The Easy and Up/down buttons are over the Throw button (top left while you're picking, and beside it on phones), and can be clicked too.
- **Game controller** (`src/gamepad.ts`): the left stick or d-pad steers and points, and chooses a fold while you're picking. △ (Y) is the easy setting and □ (X) flips. Several pads on one device count as one.
- **Up is nose up** unless it's flipped. The flip is remembered on the device.
- **Steering eases in** over 0.17 s.
- **Throwing:** Space, ✕ (A), or the round button bottom right, which shows what you're holding and can be tapped or clicked.

## Screen

- **Top left:** your place, the clock and which race it is. The clock counts up, and then down from 20 in orange once somebody's out.
- **Top middle:** everyone's dot on the way from the cart to the window, with a tick for each checkpoint. On phones it's lower down.
- **Top right:** everyone in order with their points, 🖨️ for being printed, 🪟 for out, and a 🗣️ by whoever's talking in voice chat.
- **Bottom middle:** your speed, with the stalling part of the bar in red.
- **Over your speed:** how crumpled you are, and the seconds left of being soggy or nose-heavy.
- **Bottom right:** what you're holding, and how to throw it.
- **A sticky note** covers just under half the height of the screen, somewhere different each time.
- **Under you:** your shadow with a white ring round it, straight down. It shows how high you are and what you're over.
- **In the middle:** the countdown, "Fly!", your place when you get out, and the last 5 seconds. Notes say when you crash, get shredded or get the boost, and who's out.
- **Names** float over everyone else, and streaks in their color follow their wing tips.
- **The light on a printer** is green on the one that would print you, and blue on the ones behind it.

## Looks

A huge moonlit office with warm desk lamps, and no assets: everything's boxes, flat paper triangles and painted canvases.

- **The light is baked** (`src/bake.ts`): the glow of 29 lamps, the moonlight and the bright patches under the windows are worked out once and painted into the corners of everything. Nothing in the office is lit as it's drawn, so it's cheap on phones.
- **The office** (`src/scenery.ts`): cubicles with notes pinned up, desks, screen savers, pigeonholes, parcels, whiteboards, city windows with shafts of moonlight, and the open window with its curtains blowing and the moon outside.
- **The air** (`src/breeze.ts`): all the ribbons are one draw and all the dust is another, moved by the graphics card, which is told how hard each fan with a switch is blowing.
- **Everything that does something** (`src/gadgets.ts`): cords, drawers, rolls of tape, mugs, drips, flying sheets and whatever's been thrown.
- **The planes** (`src/plane.ts`): white paper with the player's lobby color on the wings and keel. They bank into turns and shiver when they stall. Crumpling cuts every triangle into 16 and knocks the corners about.
- **The camera** (`src/client.ts`, `src/view.ts`) comes in closer when something's in the way, turns slowly for the ball so its bounces aren't sickening, and doesn't draw other planes right in front of it.
- **People who ask for less motion** (`prefers-reduced-motion`) get no shaking, shivering, blowing curtains or widening view. The air still moves, since you need to see it.

## Sounds

Made with the SDK's synth and a few filters (`src/sounds.ts`, chosen by `src/cues.ts`): wind that follows your speed, a rush when you're in moving air, a very quiet office hum, scrunching for a crash,
a growl and tearing for the shredder, beeps and a whoosh from the printer, bumps and bounces, checkpoints, the countdown, the boost, getting out, the last 20 seconds, picking a fold, and a win or lose tune.
For stage 2: crumpling, tape being pulled off its roll, a splash, a sizzle as you dry, a slap from a sheet, a click and a fan speeding up or slowing down, finding something or nothing, throwing, being hit by each supply, and hitting somebody.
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
| `HARD_BUMP` / `HARD_SPEED` / `CRUMPLE_REST` / `CRUMPLES` | 0.5 / 8 / 1 s / 3 |
| `CRUMPLE_DRAG` / `CRUMPLE_SINK` / `BALL_CRUMPLE` | 0.08 / 0.15 a second / 0.05 |
| `SOGGY_SECONDS` / `SOGGY_DRAG` / `SOGGY_SINK` / `SOGGY_LIFT` / `BALL_SOGGY` | 5 s / 0.12 / 0.4 a second / 0.95 / 1.18 |
| `DRIP_NEAR` / `CUP_NEAR` / `TAPE_NEAR` / `TAPE_HIGH` | 2 / 2.1 / 6.5 / 17 |
| `SWITCH_SECONDS` / `SWITCH_NEAR` | 6 s / 2.8 |
| `DRAWER_NEAR` / `DRAWER_HIGH` / `DRAWER_REST` / `FIND_FIRST` / `FIND_LAST` | 3 / 16 / 8 s / 0.4 / 1 |
| `SHOT_SPEED` / `SHOT_FAR` / `SHOT_SECONDS` / `SHOT_NEAR` / `SAFE_SECONDS` | 46 / 130 / 4 s / 2 / 3 s |
| `STICKY_SECONDS` / `PING_TURN` / `PING_SHOVE` / `CLIP_SECONDS` / `HEAVY_RATE` / `BALL_HEAVY` | 2 s / 0.5 radians / 26 / 3 s / 0.8 radians a second / 1.5 |
| `SHEET_EVERY` / `SHEET_NEAR` / `SHEET_SHOVE` / `SHEET_KEEP` / `SHEET_REST` | 2.7 s / 2 / 13 / 0.82 / 1 s |
| `FLOOR` / `PRINT_SECONDS` / `PRINT_SPEED` | 0.45 up / 3 s / 16 |

| Fold | Drag | Turn (radians a second) | Sink | Lift |
|---|---|---|---|---|
| Dart | 0.006 | 1.15 | 1.45 | 1 |
| Glider | 0.0135 | 1.6 | 0.3 | 1.05 |
| Stunt | 0.0085 | 2.5 | 1 | 1 |
| Crumpled Ball | None (it has its own speeds) | 2.2 | None | 1 |

Each fold's numbers are in `src/folds.ts`. Where everything is, and how strong each bit of air is (most vents are 12.5, copiers 12, the ones by the ducts 17, fans 12, the ones that are usually off 17 or 18, ducts 21), is in `src/office.ts`. So are the tape, mugs, drips, switches and drawers, and how far you can be from a shredder's top
(`SHRED_HIGH`, 1.8). How the bots fly is in `src/bot.ts`. How fast steering eases is in `src/controls.ts`, dead zones are in `src/gamepad.ts`, and the camera and name tags are in `src/client.ts`.

**How long it takes:** a careful autopilot gets the Dart out in about 63 s, the Stunt in 68, the Glider in 78 and the ball in 80. Letting go of everything with the easy setting on
gets there in about 74 to 95 s, with a few crashes for the Dart and one for the Stunt. With eight bots the first is out after about 56 to 78 s, a race takes 76 to 98 s, and four or five of them get out.

## How it's built

### Server

- **The rules** live in `Match` (`match.ts`), which the tests drive directly. The office, the air, the folds and the flying (`office.ts`, `air.ts`, `folds.ts`, `physics.ts`) are shared with the browser.
- **The building is a list of rooms** (boxes of air that overlap at doors and ducts) and a list of solid boxes in them. You're always kept inside a room, so nothing gets through a wall however fast it's going.
- **Progress** (`progressAt`) is how far along a line down the middle of the way through you are. The line's clear along the floor, so a ball can always roll it.
- **Ticks:** one every 50 ms, kept on the clock by `Pace` from the game SDK. Each state is stamped with `at`, the time it was due.
- **The switches** are sent as the seconds each has left. The flying code gets them as a number with a bit for each (`flipsOf`), so the browser and the server blow you about the same.
- **What happens** (boosts, crashes, crumpling, splashes, switches, hits and the rest) is sent as a list of news (`Happening`), numbered, for 2 s each. Browsers play the ones they haven't heard.
- **Two out in the same tick:** whoever crossed the window sooner within it.
- **Actions:** `{ fly: [turn, nose, easy], n }`, sent already flipped, `{ fold }`, which counts while picking, and `{ throw: true }`.
- **Size:** a state is under 4 KB with eight players. Nothing's secret, so everyone gets the same one.

### Browser

- **Your own plane** is flown straight away with the same `stepPlane` code (`self.ts`), then nudged toward where the server says it was. Crashing, being printed, crumpling, coffee and being hit come only from the server, and are blended in. `test/self.test.ts` checks the two agree over a slow connection.
- **Other planes** are drawn 100 ms in the past, gliding between states spaced by their `at` stamps, not by when they arrive. On a bumpy connection that grows, up to 350 ms. Their news waits until they're drawn doing it.
- **Flying sheets** are drawn where they'll be when the server hears from you, like your own plane. Thrown things are drawn in the past, like other planes.
- **Draws:** about 70 to 130 a frame with 8 players, and 40,000 to 80,000 triangles. There are no shadow maps and no lights except on the planes and the flying bits.
- **Slow devices:** phones, Chromebooks and 2-core devices start with fewer pixels and less dust, and Chromebooks and 2-core devices with no edge smoothing. Any device that can't keep up halves its dust and then drops its pixel count. The frame counter on the beta site says how many pixels it's drawing.

### Tests

`office.test.ts` (the way's clear, checkpoints, ducts, air), `physics.test.ts` (flying, stalling, the easy setting, the folds, air, bumping, the ball, and that nothing gets out of the building), `stuck.test.ts` (any fold can always get there, a clumsy little kid with
the easy setting included), `match.test.ts` (races, picking, the throw and the boost, printing, the shredder, places, points, leaving, and eight planes racing the whole way), `mischief.test.ts` (crumpling, tape, coffee, switches, supplies, sheets, and never being stuck at the worst of it), `bot.test.ts` (whole games of bots),
`self.test.ts` (the browser and the server agreeing), `words.test.ts` (what the screen says and what you hear),
`gamepad.test.ts` (controllers and the thumb joystick) and `server.test.ts`.

## Known issues

- **Not play-tested yet** by people. The speeds, how much air there is, and how the folds compare are first guesses, checked with an autopilot and with bots.
- **The easy setting flies most of the way by itself.** Letting go of everything still finishes, though well behind anyone who's trying. If that feels like cheating, turn down `EASY_PULL`.
- **Without the easy setting it's hard** for someone who jabs at the keys: the test's clumsy kid crashes about 5 to 13 times a race.
- **Nobody has listened to the sounds.** Controllers were tried only with a pretend one in the browser.
- **Not tried on a real phone or Chromebook,** only at phone sizes in a browser on a computer without a graphics card, where it ran at about 17 to 23 frames a second with eight planes.
- **Bots are balanced against each other,** not against people. Supplies come thick and fast with eight planes: each gets hit about three times a race. If that's too much, turn down `FIND_FIRST` or take away some of `DRAWERS`.
- **You can go backward,** and nothing but the arrows says so.
- **Controllers** only work on secure pages (https or localhost), so not over plain http on home Wi-Fi.
