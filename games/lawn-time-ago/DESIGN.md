# Lawn Time Ago

Suburban dads race through history on time-traveling ride-on lawn mowers. Each lap is a later age on the same track, and
what gets mowed in one age changes the next: cut down a sapling in the dinosaur age, and there's no giant tree blocking the shortcut later.

The plan is issue #410, built in three stages. Stage 1 (#418) was one track, three ages, driving, drifting, bumping, the grass,
the time storm, and the sapling, flowers and hedges. **Stage 2** (#419) added bots, clippings, items, the Wild West and the far future, the dinosaur nest,
the mystery weed, and three races in a game. Still to come: a second track, more mowers and dads, and music (stage 3).

1 to 8 players, with the lobby's bots to fill in. In the game browser it's tagged Racing and Action (`src/manifest.ts`).
It's 3D, drawn with three.js, with the camera behind you. The driving, bumping, controller code and server loop started as copies of
[Road Rascals](../road-rascals/DESIGN.md) (games can't import from each other).

**Beta only for now:** the manifest sets `testOnly: true`, so the game browser hides it and the server won't start it unless test tools are on (see the README).

Its version is in `package.json`, read by `src/manifest.ts`. The game browser shows it in the game's details panel, and it's beside the game's name at the
top while playing.

## A game

One race of five laps, about 4 minutes. Each lap is one age: **Dinosaurs**, **Castles**, the **Wild West**, **Today**, then the **Far Future**.
The host can pick one race (the default) or three, with the `races` option.

| Phase | How long | What happens |
|---|---|---|
| `ready` | 4 s | Everyone sits on the grid, in pairs behind the line. The banner counts 3, 2, 1. |
| `play` | About 40 s a lap | Everyone races. `clock` counts up from 0 in each age. |
| `storm` | 4 s | When the leader finishes any lap but the last: the jump to the next age. Then back to `play`. |
| `done` | 11 s, or 9 between races | Everyone's points, then the next race or back to the lobby. |

- **The last lap** ends normally. The race ends 20 seconds after the first person crosses, or as soon as everyone has. Anyone still driving is
  placed by how far they got. Once you've finished, your mower rolls on by itself, cuts nothing and can't be bumped.
- **If nobody gets round in 180 seconds,** the storm comes anyway (or, in the last age, the race ends), so it can't go on forever.

### Points

| Place | 1st | 2nd | 3rd | 4th | 5th | 6th | 7th | 8th |
|---|---|---|---|---|---|---|---|---|
| Points | 10 | 8 | 6 | 5 | 4 | 3 | 2 | 1 |

- **Grass:** 4 for the most cut over the whole race, 2 for second and 1 for third. The same amount is the same bonus, and cutting none earns nothing.
- **The most points wins,** and a tie is a shared win. Over three races, points add up. The table shows this race's and the total.
- **Each race starts over:** a new history, a full lawn, and nothing in anyone's bag or hands. Whoever came last starts at the front.
- **If the winner leaves** while the points are up, it goes to the next best.

### People leaving

The race carries on, even for one person. Their mower goes, and what they mowed stays mowed. If the leader leaves, whoever's next is the leader.

## Changing history

Twelve spots can be mowed, each with a sign over it showing what it becomes if nobody does (such as 🌱→🌳). There's one history, shared by everyone.

| Spot | Age | Where | Mowed | Left alone |
|---|---|---|---|---|
| **The sapling** | Dinosaurs | Just inside the shortcut, on the right | The shortcut stays open | A giant tree blocks it |
| **The daisies** | Dinosaurs | On the left before the shortcut | Plain grass | A boost strip |
| **The dinosaur nest** | Dinosaurs | On the right, just past where the shortcut comes out | Nothing | Something wanders across the track (see below) |
| **The fern hedge** | Dinosaurs | Across the inside of the third bend | A gap that stays open | A wall |
| **The mystery weed** | Dinosaurs | On the left, between the last bends | Nothing | Bigger every age, and in the far future its vines cover part of the track |
| **The roses** | Castles | On the right after that bend | Plain grass | A boost strip |
| **The castle hedge** | Castles | Across the inside of the fourth bend | A gap that stays open | A wall |
| **The tulips** | Castles | On the left of the home straight | Plain grass | A boost strip |
| **The bluebonnets** | Wild West | On the left, in the bend the shortcut misses out | Plain grass | A boost strip |
| **The cactus hedge** | Wild West | Across the inside of the hairpin | A gap that stays open | A wall |
| **The petunias** | Today | On the right, just after the start | Plain grass | A boost strip |
| **The privet hedge** | Today | Across the inside of the fourth bend, before the castle hedge | A gap that stays open | A wall |

- **Mowing one** is just driving over it. Whoever does it first gets the credit, and everyone sees who it was straight away.
- **Only in its own age:** after that it's whatever it became, for the rest of the race.
- **There's one sapling,** because there's one shortcut, and once that's saved it stays open. Every later age but the last has new flowers and a new hedge.
- **Going round:** every spot can be passed without mowing it. The sapling leaves room on its left.
- **A hedge** costs you 45% of your speed as you go through it. Once it's gone, the inside line's open to everybody.
- **A wall** covers a little over half of the track, on the inside of a bend, and the rest is always open. It has a striped post at the end you go round.
- **A blocked shortcut** is closed at both ends, so nobody can drive into a dead end.
- **A boost strip** gives you 0.9 s of boost, from when you leave it. It's 5.2 wide the age after its flowers, then 7.2, 9.2 and 11.2.
- **What comes out of the nest** (`src/wild.ts`) is a herd of three little dinosaurs in the castle age, a dragon in the Wild West, and a chicken farm (a hen house on wheels and four chickens) today.
  In the far future it's still the chicken farm, with space helmets. They wander from side to side of the track, there and back in 17 s, so you can see from far off which way to go. At least 8 of the track's 28 is always clear.
- **The mystery weed** stands just off the track, watching you go by, and only matters in the far future. Then three vines sway over the left side, never more than half of the track.
- **Hitting any of them** counts as a hit (see below), and then you go through: nothing alive ever blocks the way.

**Every combination works.** `test/history.test.ts` drives every different track in every age, with and without the shortcut where it's open: 4,096 of them in the far future.
It also drives all 4,096 with someone who only holds go and never steers.

## The time storm

When the leader finishes a lap, a whirlwind comes up the track to each person, picks them up and takes over the screen. For about 3 seconds it says what changed and who
did it ("Dave mowed the sapling: the shortcut stays open"), and what the nest, the weed and the old boost strips are up to. That's never more than six lines. Then everyone comes out over the start line of the next age,
**in their order, half a second apart**, already going at 20. The lawn's long again and everything's in its new place. You keep your bag of clippings and your item.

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

### Clippings

- **Cutting fresh grass fills your bag:** 600 squares is a full one, about 10 s of clean mowing. The 🌿 button shows how full it is.
- **Spraying** empties the whole bag out of the back, over up to a second. It needs a quarter of a bag, and more in the bag makes a longer cloud. Each puff hangs about for 1.8 s.
- **Driving into someone's cloud** slows you right down for a second and covers part of your screen. Your own never gets you.
- **A full bag** takes 3% off your top speed.

### Items

Five rows of three pick-ups cross the track. Each age has its own item, and a pick-up comes back 4 s after it's taken. You can hold one at a time, and keep it until you use it, even into later ages.

| Age | Item | What it does | A golden one |
|---|---|---|---|
| Dinosaurs | 🐣 Dinosaur egg | Drops behind you. A second later it hatches into a baby dinosaur, which waits up to 20 s to trip the next person. | Two side by side |
| Castles | 🏇 Jousting lance | A 1.2 s charge. It throws anyone you touch off to the side, and you go straight past. | 1.7 s |
| Wild West | 🤠 Lasso | Catches the next person ahead, up to 75 away: they're slowed, and you're pulled up to them for 1.2 s. With nobody there, it catches a fence post for a 0.7 s tug. | 1.7 s |
| Today | 💦 Garden hose | Sprays 19 ahead of you for 1 s. Anyone in it slides, and it leaves puddles that last 2.5 s. | 1.4 s |
| Far Future | 🛸 Hover boost | 1.5 s of boost, floating over the pond, vines, eggs and puddles. It never runs out over the water. | 2.1 s |

**Golden ones** are for whoever's in the back half when they pick it up. They last 1.4 times as long.

### Being hit

- **One rule for everything** (`hurt` in `src/match.ts`): clippings, items, the wanderers and the vines all hold you up for a second, and then nothing can hit you for 2 more. You flicker while you're safe.
- **Spinning** (eggs, lances, wanderers): you lose speed and can hardly steer. **Slowed** (clippings, lassos, vines): your top speed is 9. **Sliding** (water): you can hardly steer or speed up.
- **Whichever it is, it costs about a second** in all, counting getting back up to speed. It ends any boost, drift or item you were using, but you keep what's in your hand.
- **Bumps, walls and the pond aren't hits,** and still happen while you're safe. You're safe for 2 s after the pond too.
- **A note on screen** says what hit you and whose it was, or who you got.

## Bots (`src/bot.ts`)

They fill in up to 8, use the same controls as everyone else and follow the same rules.

- **Lanes:** a few times a second, a bot scores 13 lanes ahead of it by what's in the way (walls, the pond, wanderers, vines, things people left, slower mowers), what's worth having (boost strips, pick-ups), and where the
  grass is fresh. Some care more about grass than others.
- **Skill** goes from 0 to 1 and is spread evenly over the bots in a game. A better one keeps closer to top speed (71% to 95% of it), takes a tighter line, sees trouble sooner and takes the shortcut more often. The better two thirds drift.
  Lap times go from about 37 s to over 50.
- **History:** each bot makes up its mind at the start of a race which spots it'll mow. The more bots there are, the less each one wants to, so a spot is about as likely to be left as mowed however many are playing.
- **Items and clippings:** they hold an item for 2 to 9 s and then use it once there's someone to use it on, or after 14 s anyway. They spray when someone's right behind, and not again for at least 22 s.
- **How hard they are:** `test/bot.test.ts` races seven bots against a pretend beginner (slow to react, wobbly, no drifting, no shortcut, no dodging), who comes about 5th of 8, and a clean driver who knows the tricks, who wins about 8 in 10.
  Someone who never dodges is hit about 10 times a race.

## Controls

The game's details panel on the site lists these too, from `controls` in `src/manifest.ts`. Keep that list the same as this game's section of `docs/CONTROLS.md`.

- **Keyboard:** A and D or left and right steer, W or up goes, S or down brakes and then reverses. Hold Space to drift. F or a click sprays clippings, and E uses your item.
- **Touch:** dragging on the left half is a thumb joystick that steers, side to side. Going is automatic. There's a big Drift button and a Brake button, bottom right, with the 🌿 and item buttons above them. Drift and Brake show once you touch the screen and
  go when you use a key or a controller.
- **Game controller** (`src/gamepad.ts`): the left stick or d-pad steers, R2 (RT) goes and L2 (LT) brakes, by how far they're squeezed. Hold ✕ (A) or R1 (RB) to drift. □ (X) sprays clippings and ○ (B) uses your item, once a press. Several pads on one
  device count as one.
- **Steering eases** toward full lock in 0.2 s and back in 0.125 s, on every kind of control.

## Screen

- **Top left:** your place, the age and lap, and your grass.
- **Top right:** a small map with everyone's dot, the pond, and an icon for every spot: what it is now (🌱 🌼 🌿 🥚 ☘️), or what it became (🌳 ⚡ 🧱, whatever came out of the nest, and 👾). Spots that were mowed are gone.
- **Bottom right:** your bag, filling up round the 🌿, and your item, with a gold ring if it's a golden one. Each shows its key or button, except on touch, and can be clicked or tapped.
- **Names** over everyone else, the same size however far away they are, up to a point. They fade out up close.
- **In the middle:** the countdown, "Splash!", "Hurry! 12" and your place once you've finished. A note says who mowed what as it happens.
- **Clippings** cover about a third of the screen in clumps for a second, under the words and the map.
- **At the end** of each race: a table of places, grass and points.
- The game doesn't show who's talking itself, so in voice chat the site's top bar lists them.

## Looks

Bright and cartoony, with no assets: everything's made of simple shapes and painted canvases.

- **The dads** (`src/dad.ts`) wear a polo shirt, khaki shorts, white socks pulled right up, sandals and a visor, with a mustache and sunglasses. The mower, visor and shirt are their player's color. Skin and hair vary.
  Everyone's on the same ride-on mower, with a humming time machine taped to the back. You can see what they're holding over their shoulder.
- **The ages** (`src/scenery.ts`) each have their own sky, haze, grass, edging and scenery: a volcano, long-necks and T. rexes among tree ferns; castles, tents and a windmill; cactuses, mesas
  and a main street; streets of houses with gnomes, barbecues and flamingos; and glowing trees, towers, flying saucers and the same gnomes. Someone from each age is having a dip in the pond.
- **People who ask for less motion** (`prefers-reduced-motion`) get no spinning, camera shake or swaying grass.

## Sounds

Made with the SDK's synth and a few oscillators (`src/sounds.ts`, chosen by `src/cues.ts`): a mower engine that follows your speed and whines in a drift, a hiss while you're cutting fresh grass,
bumps, a splash (a quieter one for other people's), a snip when you mow a spot, a ping for each level of drift boost, a whoosh for the boost, the time storm, coming out of it, each item, spraying, being hit and hitting someone, the countdown, a finish jingle and a win or lose tune. No music yet.

## Tuning

Nearly all of it is in `src/tuning.ts`. Distances are in units (a mower is about 4 long).

| Setting | Value |
|---|---|
| `READY_SECONDS` / `STORM_SECONDS` / `SWEEP_SECONDS` / `DONE_SECONDS` | 4 / 4 (of which the whirlwind takes 1) / 11 s, and `BREAK_SECONDS` 9 between races |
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
| `STRIP_HALF` / `STRIP_LENGTH` / `WALL_THICK` | 2.6, 3.6, 4.6 then 5.6 / 7 (all half-sizes) / 1.6 |
| `WANDER_SWING` / `WANDER_SECONDS` | 8.5 either side of the middle / 17 s there and back |
| `VINE_REACH` / `VINE_STRETCH` / `VINE_SWING` / `VINE_THICK` | 11.5 / 2 longer or shorter / 0.4 radians / 1.3 |
| `HURT_SECONDS` / `SAFE_SECONDS` | 1 / 2 s |
| `SPIN_DRAG` / `SPIN_SPEED` / `SLOW_TOP` / `SLIDE_DRAG` / `SLIDE_STEER` | 1.7 a second / down to 6 / 9 / 1.3 a second / 0.2 of your steering |
| `BAG_FULL` / `BAG_LEAST` / `BAG_SLOW` | 600 squares / 0.25 / 0.03 of your top speed |
| `SPRAY_SECONDS` / `PUFF_EVERY` / `PUFF_RADIUS` / `PUFF_SECONDS` | 1 s for a full bag / 0.15 s / 3 / 1.8 s |
| `PICKUP_SECONDS` / `PICKUP_REACH` / `GOLD` | 4 s / 2.6 / 1.4 times as long |
| `HATCH_SECONDS` / `BABY_SECONDS` / `EGG_REACH` | 1 / 20 s / 2.4 |
| `LANCE_SECONDS` / `LANCE_REACH` / `LANCE_SHOVE` | 1.2 s / 4 / 17 |
| `LASSO_SECONDS` / `LASSO_REACH` / `LASSO_PULL` / `POST_SECONDS` | 1.2 s / 75 / 26 / 0.7 s |
| `HOSE_SECONDS` / `HOSE_REACH` | 1 s / 19 |
| `PUDDLE_EVERY` / `PUDDLE_AHEAD` / `PUDDLE_RADIUS` / `PUDDLE_SECONDS` | 0.3 s / 15 / 2.6 / 2.5 s |
| `HOVER_SECONDS` | 1.5 s |

The spots, where they are and what they become are one list: `SPOTS` and `KINDS` in `src/history.ts`. What the nest and the weed turn into is `WANDERERS` and `WEEDS` there, and how they move is `src/wild.ts`. The items and where the pick-ups are is `src/items.ts`. How the bots play is at the top of `src/bot.ts`. The track's shape is `POINTS` and `CUT_POINTS` in `src/track.ts`. How fast steering eases is in
`src/controls.ts`, dead zones are in `src/gamepad.ts`, and how the camera and mowers move on screen is at the top of `src/client.ts`.

## How it's built

### Server

- **The rules** live in `Match` (`match.ts`), which the tests drive directly. The track, history, lawn and driving (`track.ts`, `history.ts`, `lawn.ts`, `physics.ts`) are shared with the browser.
- **The ground:** `groundFor(age, history)` works out the track for an age from what was mowed: whether the shortcut's open, the walls, the boost strips, and how old the nest and the weed are. Both sides work it out for themselves, so only who mowed what is sent.
- **Ticks:** one every 50 ms, kept on the clock by `Pace` from the game SDK. Each state is stamped with `at`, the time it was due. People take turns at being moved first, so nobody always wins a square two reached at once.
- **What's alive** (`wild.ts`) is worked out from the time since the age began, so nothing about it is sent either. Browsers draw it at the moment their own mower is drawn at, which is a bit ahead of the server, so what you dodge on screen you dodge.
- **Actions:** `{ drive: [steer, gas, drift], n }`, `{ press: 'spray' | 'item' }`, and `{ lawn }`, see below.
- **Only new squares are sent.** The lawn is a grid of 229 by 198 squares, and the server keeps a list of them in the order they were cut. Each state has the ones cut since the last state that player was sent, three characters each. That's under 120 characters with two people cutting, in a state of
  about 3 KB with eight. A browser that finds it's missed some, such as after opening the page again, says how many it has (`{ lawn: 0 }`) and gets the rest in one go: under 60 KB for a whole lawn.
- **Each race** starts with `lineUp`, which puts everything back to the beginning but the points.
- **`driver.ts`** is a simple driver that goes round whatever's in the way. Mowers that have finished use it, and so do the tests.

### Browser

- **Your own mower** is driven straight away with the same `stepMower` code (`self.ts`), drifting and boosts included, then nudged toward where the server says it was. It bumps off the others where they're drawn. Being hit, floating, and the bag come only from the server, and are carried on from there. `test/self.test.ts` checks that the two agree over a slow connection.
- **Your own stripe** is cut straight away too. If the server never agrees, the grass stands up again after 1.5 s. Other people's appears when they're drawn cutting it.
- **Other mowers** are drawn 100 ms in the past, gliding between states spaced by their `at` stamps, not by when they arrive. On a bumpy connection that grows, up to 350 ms.
- **The grass** (`grass.ts`) costs the same however much is cut. Two small pictures, a pixel for each square, say what's lawn and who cut it. The ground's shader paints stripes from them, and the blades of long grass, which are one draw and always around the camera, look themselves up in the same pictures to know whether to stand up.
- **The next age** (`world.ts`) is built while the storm covers the screen, so there's no stutter in the race.
- **Draws:** about 40 to 70 a frame with 8 players. What lines the track, each kind of scenery, the pick-ups, everything people leave on the track (`things.ts`) by kind, and all the flying bits (`bits.ts`) are one draw each. Item models (`kit.ts`) are made once and shared. A frame's script takes about 2 ms.
- **The land** past the track is in many pieces and pushed back a little. As two huge triangles, rounding put it in front of the lawn for a frame now and then.
- **Slow devices:** phones start with smaller shadows, less grass and scenery and fewer pixels, and Chromebooks and 2-core devices with no shadows and no edge smoothing. Any device that can't keep up drops its shadows and half its grass first, and then its pixel count. The frame counter on the beta site says
  which it's doing.

### Tests

`history.test.ts` (each spot, every combination), `wild.test.ts` (the wanderers and vines, and room to get past), `items.test.ts` (each item, clippings, being hit and being safe after),
`bot.test.ts` (bots finishing races, and how hard they are), `lawn.test.ts` (grass), `match.test.ts` (the storm, laps, the finish, points, three races, the pond, bumps, drifting, leaving), `self.test.ts` (the browser and the server agreeing), `words.test.ts` (what the screen says and what you hear),
`gamepad.test.ts` and `server.test.ts`.

## Known issues

- **Not play-tested yet** by people. The speeds, the drift, how hard bumps are, how much each spot matters, how strong each item is and how good the bots are are first guesses, checked only against pretend drivers.
- **Nobody has listened to the sounds,** and controllers have tests but haven't been tried with a real one.
- **Not tried on a real phone,** only at phone sizes in a browser on a computer without a graphics card, which can't show the real frame rate.
- **The grass bonus** is worth less than a place or two, so it may not tempt people off the racing line. Watch for that on beta.
- **Red players' stripes** look yellow, because red on green does.
- **Controllers** only work on secure pages (https or localhost), so not over plain http on home Wi-Fi.
