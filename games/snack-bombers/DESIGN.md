# Snack Bombers

Everyone's a greedy seagull over a packed beach. Swoop down, snatch somebody's lunch, and race it home to your nest on the pier.
The most points over all the rounds wins.

The plan is issue #451, built in three stages. This is stage 1 (#454): flying, one beach with people and snacks, stealing, carrying, bumping, nests and rounds.
Stage 2 (#455) adds bots, snack bombs, robbing nests, the water gun kid, the dog and granny. Stage 3 (#456) adds kites, the big wave, two flocks,
times of day, awards and music.

1 to 8 players, each gull for itself. **No bots yet:** the manifest doesn't set `bots`, so the lobby leaves them out. In the game browser it's tagged Action and Party (`src/manifest.ts`).
It's 3D, drawn with three.js, with the camera behind your gull. The client's prediction and timing, the controller code and the server loop started as copies of
[Lawn Time Ago](../lawn-time-ago/DESIGN.md) (games can't import from each other).

**Beta only for now:** the manifest sets `testOnly: true`, so the game browser hides it and the server won't start it unless test tools are on (see the README).

Its version is in `package.json`, read by `src/manifest.ts`. The game browser shows it in the game's details panel, and it's beside the game's name at the
top while playing.

## A game

Three rounds (the default) or five, with the `rounds` option. That's about 6 or 9 minutes.

| Phase | How long | What happens |
|---|---|---|
| `pick` | 10 s | Before the first round only. You're on your nest, picking a hat. |
| `ready` | 3 s | 3, 2, 1, looking out over the beach from your nest. The first time, it says how to play. |
| `play` | 90 s | Everyone glides off their nest toward the beach. |
| `break` | 9 s | Between rounds: the scores, with everyone sitting on what they brought home. |
| `over` | 15 s | After the last round: the final scores and who won. Then it's back to the lobby. |

- **Winning:** the most points over all the rounds. A tie is shared, and if nobody got anything nobody wins.
- **Each round** starts with a fresh beach and empty nests. The points carry over.
- **Leaving** drops whatever you had, for anyone to grab, and takes you out of the scores.

## Rules

### The beach (`src/beach.ts`)

- **Laid out by hand:** 132 wide, with the promenade at the back, sand, then the sea. All the places in it are lists in that file.
- **The pier** goes out from the sand and then runs along the sea. The nests are on posts along the far part, all the same distance from the sand.
- **People:** 41 of all ages, lying on towels, sitting at picnic tables, standing about, strolling, digging sandcastles, floating in rubber rings, and one running the snack stand. They're all in ordinary beach clothes.
- **Eleven umbrellas:** you can fly over them or under them. The pier's the same.
- **The snack stand** is solid. You slide along its walls.

### Flying (`src/physics.ts`)

- **Always gliding** forward at 16. Turn left and right, push forward to go a bit faster (18.5), and pull back to slow down (10.5), which turns tighter.
- **Flap** (hold) to climb at 8.5, a little slower. **Dive** (hold) to drop at 17, which speeds you up by as much as 10. That speed fades slowly after you level out.
- **Do nothing** and you sink gently until you're skimming the ground. Skimming is low enough to reach every snack on the beach.
- **You can't crash:** dives level out by themselves, and you skim over the sand, the sea and the pier. The ground, umbrellas and pier ease you over or under them.
- **The edges:** the wind turns you back over the last 11 before the edge. There's no wall.
- **Both flap and dive** goes up. The highest you can get is 24.

### Snacks and stealing

| Snack | Points | Weight (0 to 1) | Where |
|---|---|---|---|
| 🍟 Fries | 1 | 0.05 | Anywhere |
| 🌭 Hot dog | 2 | 0.25 | Anywhere |
| 🍦 Ice cream | 2 | 0.2 | Towels by the sea, hands and the stand |
| 🥤 Soda can | 2 | 0.25 | Anywhere |
| 🍉 Watermelon | 4 | 0.85 | The back towels, the picnic tables and the stand |
| 🍕 Whole pizza | 5 | 0.95 | The picnic tables and the stand |

- **Stealing** happens by itself when your beak's empty and you pass within 2 sideways and 1.7 up or down. If two gulls reach a snack at once, the nearest gets it.
- **Robbed people** jump up and down, wave their arms, turn to face you and shout ("My pizza!"). They have nothing new for 6 s. Other people duck when a gull comes in low.
- **How many:** 9, and 2 more for each player, up to 23. While there are fewer, a new one turns up every 1.1 s, never within 9 of a gull. The beach always has at least 2 big ones (watermelon or pizza) or puts one out next, and one more for every 3 players.

### Carrying

- **One at a time.** Heavier things are slower to fly, climb and turn with, sink faster, can't go as high, and wobble you from side to side. The wobble goes by the square of the weight, so only watermelon and pizza really do.
- **A pizza** takes 38% off your speed, and your ceiling's 10.7 instead of 24. That's still well above your nest. Fries take 2% off.
- **Drop** lets go of it. It falls, slides off umbrellas, floats in the sea, and lies there for 15 s for anyone to take. Whoever dropped it has to wait 1.2 s. It does nothing to whoever it lands on until stage 2.

### Bumping

- **Diving onto a gull from above** makes them tumble for a second with no control, and their snack flies up and falls. You have to be at least 0.2 above and coming down at 5 or more.
- **Nobody can catch** the snack for the first 0.35 s, so whoever did the bumping doesn't just get it.
- **You bounce** back up off them. **They** can't be bumped again for 2 s after they recover, and flicker while they're safe.
- **Just touching** eases you apart, and nothing else. Nobody's ever knocked out.

### Nests

- **Fly into your own** with a snack to score it: within 3.4 sideways and 3.4 up or down, so skimming the pier under it works too. Other people's nests do nothing yet.
- **The haul piles up** in the nest for everyone to see, until the round's over.
- **In the last 15 s** everything brought home counts double.
- **Moving along:** everyone moves along one nest each round, so nobody has the middle all game. With fewer players, only the nests nearest the middle are used.

## Controls

The game's details panel on the site lists these too, from `controls` in `src/manifest.ts`. Keep that list the same as this game's section of `docs/CONTROLS.md`.

- **Before the first round,** F (or □/X) picks the next hat. They can be tapped or clicked too.
- **Keyboard:** A and D or left and right turn. W and S or up and down speed up and slow down. Hold Space to flap and Shift to dive. F drops your snack.
- **Touch:** dragging on the left half is a thumb joystick. Flap, Dive and Drop are buttons, bottom right. Flap and Dive show once you touch the screen and go when you use a key or a controller. Drop's always there, with what you've got in it, and can be clicked.
- **Game controller** (`src/gamepad.ts`): the left stick or d-pad steers, hold ✕ (A) to flap and R2 (RT) to dive, and □ (X) drops. Several pads on one device count as one.
- **A tap** of flap or dive always counts for at least 0.13 s. Turning eases in over 0.17 s.

## Screen

- **Top left:** the clock and the round. They turn yellow and red for double points.
- **Top right:** everyone's points, most first, with what they're carrying, and a 🗣️ by whoever's talking in voice chat.
- **Bottom right:** what you're carrying, with its key or button.
- **The way home:** while you're carrying something, an arrow sits over your nest, or at the edge of the screen pointing to it. A beam of light in your color stands over it too.
- **Under you:** your shadow, with a white ring round it, straight down. It shows what you're over.
- **Snacks** have a ring of light, whiter for fewer points and more orange for more. Far-off ones are drawn up to 2.3 times bigger so you can see what they are.
- **Names** over everyone else and over the nests.
- **In the middle:** the countdown, "Swoop!", "Double points!" and the last 3 seconds. A note says what you've got, what you scored, and who bumped who.

## Looks

Bright and cartoony, with no assets: everything's made of simple shapes and painted canvases.

- **The gulls** (`src/gull.ts`): round and white, with big daft eyes. Wings, scarf, tail and nest are in the player's lobby color. They tuck their wings to dive, lean into turns and roll right over when they're bumped.
- **The hats** (`src/hats.ts`): propeller, pirate, traffic cone, chef, crown, cowboy, party and rubber duck. Everyone starts with a different one, or with what they picked last time on that device (`localStorage`).
- **The snacks** (`src/snackModels.ts`) are much bigger than they should be, so they're easy to see.
- **The people** (`src/folk.ts`): each one's age is in `beach.ts`, and their skin, hair, hat and clothes are made up from their number, so everyone sees the same ones.
- **The scenery** (`src/scenery.ts`): beach huts, palms and a town behind, and boats and a lighthouse out at sea.
- **People who ask for less motion** (`prefers-reduced-motion`) get no rolling, wobbling, shaking, bobbing, flickering or widening view.

## Sounds

Made with the SDK's synth and a few filters (`src/sounds.ts`, chosen by `src/cues.ts`): wind that follows your speed, waves that are louder near the sea, wing beats, snatching with a grumble from whoever you robbed,
a jingle for getting home (a grander one for the big things), bumping and being bumped, dropping, picking a hat, the countdown, double points, a whistle at the end of a round, and a win or lose tune.
Other people's are much quieter. There's no music until stage 3.

## Tuning

Nearly all of it is in `src/tuning.ts`. Distances are in units (a grown-up is about 2.6 tall).

| Setting | Value |
|---|---|
| `PICK_SECONDS` / `READY_SECONDS` / `ROUND_SECONDS` | 10 / 3 / 90 s |
| `BREAK_SECONDS` / `OVER_SECONDS` | 9 / 15 s |
| `RUSH_SECONDS` / `RUSH_TIMES` | The last 15 s / 2 times the points |
| `CRUISE` / `FASTER` / `SLOWER` | 16 / 2.5 more / 5.5 less |
| `CLIMB_COST` / `DIVE_BOOST` | 2 slower / up to 10 faster |
| `SPEED_UP` / `SLOW_DOWN` | 24 / 9 units/s² |
| `TURN` / `TURN_SLOW` | 2 radians a second / 0.8 more when pulling all the way back |
| `CLIMB` / `DIVE` / `SINK` | 8.5 up / 17 down / 1.5 down |
| `FLAP_GAS` / `DIVE_GAS` / `GLIDE_GAS` | 42 / 60 / 16 units/s² |
| `SKIM` / `LEVEL_OUT` / `EASE_OVER` | 0.9 up / 6 a second / 16 units/s |
| `CEILING` / `HEAVY_CEILING` | 24 / 14 lower at a weight of 1 |
| `EDGE_WIND` / `EDGE_TURN` | The last 11 / up to 5 radians a second |
| `HEAVY_SLOW` / `HEAVY_CLIMB` / `HEAVY_TURN` / `HEAVY_SINK` | 0.4 / 0.45 / 0.3 less, and 1.2 more, at a weight of 1 |
| `WOBBLE` / `WOBBLE_RATE` | 0.75 / 5.2 radians a second |
| `GRAB_REACH` / `GRAB_HIGH` | 2 sideways / 1.7 up or down |
| `LOOSE_WAIT` / `DROPPER_WAIT` / `LOOSE_SECONDS` / `GRAVITY` | 0.35 / 1.2 / 15 s / 20 units/s² |
| `SNACKS_BASE` / `SNACKS_EACH` / `SNACKS_MOST` / `SNACK_EVERY` | 9 / 2 / 23 / 1.1 s |
| `BIG_BASE` / `BIG_PER` | 2 / one more for every 3 players |
| `SNACK_CLEAR` / `CROSS_SECONDS` | 9 / 6 s |
| `BUMP_FALL` / `BUMP_REACH` / `BUMP_LOW` / `BUMP_HIGH` | 5 / 2.2 sideways / 0.2 to 2.8 above |
| `TUMBLE_SECONDS` / `SAFE_SECONDS` / `TUMBLE_SPEED` / `BUMP_BOUNCE` | 1 / 2 s after / 6 / 7 up |
| `GULL_WIDE` | 1.9 |
| `NEST_REACH` / `NEST_TALL` | 3.4 / 3.4 |

What each snack is worth and weighs is in `src/snacks.ts`. Where everything is, and what turns up where, is in `src/beach.ts`. How fast steering eases and how long a tap counts are in `src/controls.ts`, dead zones are in `src/gamepad.ts`,
and the camera and name tags are in `src/client.ts`.

## How it's built

### Server

- **The rules** live in `Match` (`match.ts`), which the tests drive directly. The beach, the snacks and the flying (`beach.ts`, `snacks.ts`, `physics.ts`) are shared with the browser.
- **Ticks:** one every 50 ms, kept on the clock by `Pace` from the game SDK. Each state is stamped with `at`, the time it was due.
- **Walkers** are worked out from the time since the game began (`personAt`), so they aren't sent. A snack in a hand is sent as which place it's at, and both sides work out where that is.
- **What happens** (stealing, catching, getting home, bumping, dropping) is sent as a list of news (`Happening`), numbered, for 2 s each. Browsers play the ones they haven't heard.
- **Actions:** `{ fly: [turn, push, flap, dive], n }`, `{ press: 'drop' }` and `{ hat }`, which counts until the first round starts.
- **Size:** a state is under 6 KB with eight players. Nothing's secret, so everyone gets the same one.

### Browser

- **Your own gull** is flown straight away with the same `stepGull` code (`self.ts`), then nudged toward where the server says it was. Carrying and tumbling come only from the server. `test/self.test.ts` checks the two agree over a slow connection.
- **Other gulls** are drawn 100 ms in the past, gliding between states spaced by their `at` stamps, not by when they arrive. On a bumpy connection that grows, up to 350 ms. Their news waits until they're drawn doing it.
- **Shadows** are flat shapes straight down, not worked out by the graphics card. They're cheap, and show you what you're over.
- **Draws:** about 40 to 125 a frame with 8 players, and 70,000 to 180,000 triangles. Each kind of snack is one draw wherever they are, and so are all the arms and legs, the shadows and the flying bits (`bits.ts`). The scenery and sky are 15. Script takes about 1 ms a frame.
- **Slow devices:** phones, Chromebooks and 2-core devices start with fewer pixels and fewer flying bits, and Chromebooks and 2-core devices with no edge smoothing. Any device that can't keep up drops its bits and then its pixel count. The frame counter on the beta site says how many pixels it's drawing.

### Tests

`physics.test.ts` (flying, weight, and that nothing can stop or trap you), `beach.test.ts` (every snack's in reach, and can be fetched home from any nest), `match.test.ts` (stealing, scoring, double points, bumping, dropping, new snacks, rounds, leaving, and eight simple gulls playing a whole game),
`self.test.ts` (the browser and the server agreeing), `words.test.ts` (what the screen says and what you hear), `gamepad.test.ts` (controllers and the thumb joystick) and `server.test.ts`.

## Known issues

- **Not play-tested yet** by people. The speeds, the weights, how easy bumping is and how many snacks there are are first guesses, checked with a simple autopilot.
- **W and S** (and the stick's up and down) change your speed, not your height. Some people may expect them to tip the gull up and down. Watch for that on beta.
- **Nobody has listened to the sounds.** Controllers were tried only with a pretend one in the browser.
- **Not tried on a real phone or Chromebook,** only at phone sizes in a browser on a computer without a graphics card, which can't show the real frame rate.
- **Shift five times** on Windows brings up its Sticky Keys question, which can be turned off there.
- **Dropping** does nothing to whoever's underneath, and someone else's nest does nothing. Those are stage 2.
- **Controllers** only work on secure pages (https or localhost), so not over plain http on home Wi-Fi.
