# Snack Bombers

Everyone's a greedy seagull over a packed beach. Swoop down, snatch somebody's lunch, and race it home to your nest on the pier, or drop it on somebody's head.
The most points over all the rounds wins.

The plan is issue #451, built in three stages. Stage 1 (#454) was flying, one beach with people and snacks, stealing, carrying, bumping, nests and rounds.
Stage 2 (#455) added bots, snack bombs, robbing nests, the water gun kid, the dog and granny. Stage 3 (#456) added kites, the big wave, two flocks,
times of day, awards and music.

1 to 8 players, each gull for itself or in two flocks, with bots. In the game browser it's tagged Action and Party (`src/manifest.ts`).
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
| `over` | 20 s | After the last round: the final scores, who won and the awards. Then it's back to the lobby. |

- **Winning:** the most points over all the rounds. A tie is shared, and if nobody got anything nobody wins.
- **Each round** starts with a fresh beach and empty nests. The points carry over.
- **Leaving** drops whatever you had, for anyone to grab, and takes you and your nest out of the game. In a flock, a bot takes over instead.

## Options

| Option | Choices |
|---|---|
| Rounds (`rounds`) | 3 or 5 |
| Sides (`flocks`) | Every gull for itself, or two flocks |

**Test options**, only on beta:

| Option | Choices |
|---|---|
| Big wave (`wave`) | Normal, or 5 s into every round |
| Kid, dog, granny and kites (`trouble`) | Normal, or always at it: they rest a fifth as long, granny never dozes, and the beach is as busy as it gets from the first round, with all four kites |
| Time of day (`day`) | Later each round, or always morning, afternoon or sunset |
| Round length (`length`) | 90 s or 30 s |

## Rules

### The beach (`src/beach.ts`)

- **Laid out by hand:** 132 wide, with the promenade at the back, sand, then the sea. All the places in it are lists in that file.
- **The pier** goes out from the sand and then runs along the sea. The nests are on posts along the far part, all the same distance from the sand.
- **People:** up to 63 of all ages, lying on towels, sitting at picnic tables, standing about, strolling, digging sandcastles, floating in rubber rings, flying kites, one running the snack stand, the kid with the water gun, and granny. They're all in ordinary beach clothes.
- **Eleven umbrellas:** you can fly over them or under them. The pier's the same.
- **The snack stand** is solid. You slide along its walls.

### Times of day

- **From morning to sunset:** the first round's in the morning and the last is at sunset, with the ones between spread evenly. The sky, the sun, the light and the sea change, and nothing else does.
- **Busier each round:** 36 people in the first round, and 63 in the last (52 in the middle one of three; 42, 52 and 58 with five). `comes` in `beach.ts` is when each one turns up.
- **More to eat too:** up to 4 more snacks by the last round. Two kites are up in the first round and all four by the last.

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
- **Robbed people** jump up and down, wave their arms, turn to face you and shout ("My pizza!"). They have nothing new for 6 s, and dropping something on them in that time is no points. Other people duck when a gull comes in low.
- **How many:** 9, and 2 more for each player, up to 23, and up to 4 more as the beach gets busier. While there are fewer, a new one turns up every 1.1 s, never within 9 of a gull. The beach always has at least 2 big ones (watermelon or pizza) or puts one out next, and one more for every 3 players. Granny's table gets the first of them, and only ever has a pizza and a watermelon.

### Carrying

- **One at a time.** Heavier things are slower to fly, climb and turn with, sink faster, can't go as high, and wobble you from side to side. The wobble goes by the square of the weight, so only watermelon and pizza really do.
- **A pizza** takes 38% off your speed, and your ceiling's 10.7 instead of 24. That's still well above your nest. Fries take 2% off.
- **Drop** lets go of it, as a bomb (below). It's gone wherever it lands, so it's points or bombs.
- **Knocked loose** is different. When you're hit, or someone's splatted, the snack flies up, falls, slides off umbrellas, floats in the sea, and lies there for 15 s for anyone to take. Whoever had it has to wait 1.2 s.

### Snack bombs (`src/bombs.ts`)

A bomb keeps 0.6 of your speed as it falls, so you drop it before you get there. **A ring on the sand** shows where it will land, exactly, and turns red when it would get somebody.

| Snack | What it does | People within | Gulls within (up or down) |
|---|---|---|---|
| 🍟 Fries | Scatter over a small area | 2.5 | 3 (2) |
| 🌭 Hot dog | Bounces along three times, and carries on after hitting somebody. Each bounce has a ring | 1.6 | 1.8 (1.5) |
| 🍦 Ice cream | Splats, and leaves a sticky patch for 7 s | 1.9 | 2.2 (1.8) |
| 🥤 Soda | Sprays everyone near and spins them round | 3 | 4 (3) |
| 🍉 Watermelon | The biggest bonk. People jump, and gulls are thrown up | 3.6 | 4.2 (3) |
| 🍕 Pizza | Flies off flat like a frisbee, 13 faster than you were going, through everybody on the way. Dots show its path | 1.8 | 2.1 (1.6) |

- **A gull** who's hit tumbles for 1 s with no control and drops what they have. They can't be hit again for 2 s after. It's never your own bomb that gets you.
- **Soda** turns them round while they tumble, so they come out of it facing backward.
- **Ice cream** makes them 42% slower, and climb slower, for 2 s after. So does flying lower than 2 over the patch, and that includes you.
- **A person or an umbrella** is 1 point each, as many as you get with one bomb. They jump about with it on their head and shout. They're no points again until they've calmed down, 6 s later.
- **A splatted person** drops their own snack, for anyone to take.
- **Umbrellas** keep whoever's under them clean. They're only hit from above.

### Bumping

- **Diving onto a gull from above** makes them tumble for a second with no control, and their snack flies up and falls. You have to be at least 0.2 above and coming down at 5 or more.
- **Nobody can catch** the snack for the first 0.35 s, so whoever did the bumping doesn't just get it.
- **You bounce** back up off them. **They** can't be bumped again for 2 s after they recover, and flicker while they're safe.
- **Just touching** eases you apart, and nothing else. Nobody's ever knocked out.

### Nests

- **Fly into your own** with a snack to score it: within 3.4 sideways and 3.4 up or down, so skimming the pier under it works too.
- **The haul piles up** in the nest for everyone to see, until the round's over.
- **In the last 15 s** everything brought home counts double.
- **Moving along:** everyone moves along one nest each round, so nobody has the middle all game. With fewer players, only the nests nearest the middle are used.

### Robbing a nest

- **Fly into someone else's** with nothing in your beak and something in the nest, and you land by yourself: within 2.4 sideways and 2.1 up or down, not flapping and not on the way up. Skimming the pier underneath doesn't count.
- **Sit there for 1.5 s** and you take off with their most valuable snack. They lose the points it got them (double, if it counted double). You get points for it when it's home in yours.
- **The nest squawks** and its owner is told who it is, with a red arrow to it.
- **Being hit stops you:** bumped, or by a bomb. You're never safe while you're sitting there, even if you've just been hit. The water gun would stop you too, but can't reach the nests.
- **After that,** or after robbing it, you can't rob the same nest for 10 s. Flapping off early is fine, and you can try again in 1.5 s.
- **One robber** in a nest at a time.

### Who fights back (`src/trouble.ts`)

- **The kid with the water gun** stands by the water at the foot of the pier. Every 3.5 to 6.5 s, if there's a gull within 20 and lower than 15, the kid picks one at random, but not the same one twice running if there's anyone else.
  A white glint and a blue line show who it is for 1.3 s. Then comes a squirt, aimed at where you'd be if you kept flying straight, so turning, flapping or diving gets out of the way. It gets whoever's in its way. **Soaked,** you can't flap for 2 s.
- **The dog** trots up and down between the towels and the tables. It runs after gulls lower than 3.4 and within 13, crouches for 0.3 s with a "!" over it, and leaps up to 2.6 high. If it gets you, you drop your snack, with no tumble. Going up when it crouches gets away. Then it rests for 3 s.
- **Granny** sits by the best picnic, the middle table. A purple ring shows how far her umbrella reaches (5). When a gull's within 6 and lower than 4.6 she lifts it, and 0.35 s later she swings at everyone in the ring, who tumbles and drops their snack. A fast dive can get through first.
  She's awake for 10 to 16 s, and then dozes for 5 to 7.5 s, with a "Zzz" and no ring.
- **Splat** the kid or granny and they're too busy to do anything for 6 s. It wakes granny up.
- **None of them** touch anyone who's tumbling or safe.

### Kites (`KITES` in `src/beach.ts`)

- **Fly through a string** (within 1 of it) and you're tangled up for 1 s: no control, and hardly moving. You keep your snack. Nothing can get you while you're tangled or for 2 s after.
- **Four of them,** each flown by somebody on the sand, with the kite 16 to 18 up and swinging about in the breeze. A string is only low down right by whoever's flying it, and none is in the way of a snack or a nest.
- **Easy to see:** the strings are white and hung with bright flags, all drawn bigger further off. The flags flutter harder as you get near.

### The big wave (`src/wave.ts`)

- **At most one a round,** in 7 rounds out of 10. The horn goes 20 to 55 s into the round, so it's all over before the double points.
- **The warning:** a ship's horn, "Big wave!", and the sea pulls back 22, leaving whoever's swimming standing there. The wave gets to the pier after 5 s and the sand after 6.
- **Over the beach:** it runs up over all the towels and stops just short of the picnic tables, after 8.4 s. Then it drains away, and by 14 s the sea's as it was.
- **Everyone it reaches** is carried out to sea in a rubber ring, and stays there having a lovely time until the round's over. Their snacks float next to them. Each has a place of their own out there, clear of the pier. They can still be robbed and splatted, and whoever's flying a kite keeps hold of it.
- **Snacks lying about** float out too, and last another 15 s. No new ones come until it's over. Ice cream patches are washed away, and sandcastles are left as lumps.
- **The kid with the water gun** is too happy to squirt anybody after that. The dog runs up the beach out of the way.
- **Gulls** aren't hurt: it lifts whoever's flying low over the top. The nests are too high for it.

### Two flocks (`src/flocks.ts`)

- **The Sunny Flock** (orange) and **the Salty Flock** (blue). Each has one big nest, and shares what's in it and its score. The flocks swap nests each round.
- **Who's in which:** people one to each in turn, then the lobby's bots wherever there are fewer. If it's still uneven the game brings a bot of its own, Gulliver. If somebody leaves, a bot flies on as them.
- **Flockmates can't hurt each other** by bumping or with bombs, and can't rob their own nest.
- **Each gull's own points** still show, so you can see who got what. The flock's score is all of them added up. If a snack's robbed, whoever brought it home loses the points.
- **Winning:** everyone in the flock with the most points.

### Awards (`src/awards.ts`)

At the end of the game, from what everybody did over all the rounds. Everyone gets at least one.

- **Always,** if anybody did it: Stickiest beak (most snacks stolen from people), Best splat (the most points from one bomb), Soggiest bird (soaked most) and Biggest thief (most snacks robbed from nests). A tie goes to whoever has fewer awards so far.
- **For whoever hasn't got one,** whatever they did most of next to everybody else: Kite magnet, Granny's favorite, The dog's best friend, Gone fishing (snacks out of the sea), Heavy lifter (pizzas and watermelons home), Flying menace (gulls bumped or bombed) or Most ruffled feathers (bumped or bombed most).
- **Did none of it?** Suspiciously good.

## Bots (`src/bot.ts`)

They use the same controls as everyone else. A bot looks for something to do every 0.4 to 0.9 s and flies there.

- **Snacks:** it goes for what's worth the most for the time it takes, counting double points, and only what it can get home before the end. It's less keen if somebody's nearer, or granny's awake.
- **Bombs:** it means to drop 3 in 10 of the smaller snacks on someone, and any it can't get home in time. It only lets go when it would hit. After 7 s without a chance it goes home instead.
- **Robbing:** every 50 to 76 s at the most. Otherwise it flaps over other people's nests on the way past, so it doesn't land in one by mistake. **Bumping** somebody who's carrying something: every 15 to 29 s at the most.
- **Guarding:** if somebody's in its nest and it's within 40, it goes and dives on them. In a flock only the nearest one goes.
- **Kites:** it turns away from a string just ahead, if it notices. The best ones nearly always do.
- **Fun, not mean:** a gull who's been bumped, bombed or robbed by another gull is left alone by every bot for 9 s.
- **Skill** goes from 0 to 1, spread evenly over the bots in a game. Better ones fly faster and straighter, look more often, and more of them turn away from the water and the kites.

## Controls

The game's details panel on the site lists these too, from `controls` in `src/manifest.ts`. Keep that list the same as this game's section of `docs/CONTROLS.md`.

- **Nothing extra for the new things:** bombs are the same Drop button, and you land in a nest by yourself. Flapping takes off, and turning turns you on the spot.
- **Before the first round,** F (or □/X) picks the next hat. They can be tapped or clicked too.
- **Keyboard:** A and D or left and right turn. W and S or up and down speed up and slow down. Hold Space to flap and Shift or E to dive. F drops your snack.
- **Touch:** dragging on the left half is a thumb joystick. Flap, Dive and Drop are buttons, bottom right. Flap and Dive show once you touch the screen and go when you use a key or a controller. Drop's always there, with what you've got in it, and can be clicked.
- **Game controller** (`src/gamepad.ts`): the left stick or d-pad steers, hold ✕ (A) to flap and R2 (RT) to dive, and □ (X) drops. Several pads on one device count as one.
- **A tap** of flap or dive always counts for at least 0.13 s. Turning eases in over 0.17 s.

## Screen

- **Top left:** the clock and the round. They turn yellow and red for double points.
- **Top right:** everyone's points, most first, with what they're carrying, and a 🗣️ by whoever's talking in voice chat. With two flocks they're in their flocks, under each one's score. On a phone it's just the two scores and you.
- **Bottom right:** what you're carrying, with its key or button.
- **The way home:** while you're carrying something, an arrow sits over your nest, or at the edge of the screen pointing to it. A beam of light in your color stands over it too.
- **Under you:** your shadow, with a white ring round it, straight down. It shows what you're over. While you're carrying something the ring's where it would land instead.
- **A bar,** low in the middle, for robbing a nest and for how long you're soaked, sticky or tangled. Drops of water or ice cream fall off you too, and Flap fades while it's no use.
- **The kid:** a blue 💦 arrow points to the water gun kid while you're being aimed at, even if that's behind you.
- **Thief!** The arrow turns red and points to your nest while somebody's robbing it.
- **Snacks** have a ring of light, whiter for fewer points and more orange for more. Far-off ones are drawn up to 2.3 times bigger so you can see what they are.
- **Names** over everyone else and over the nests.
- **In the middle:** the countdown, "Swoop!", "Big wave!", "Double points!" and the last 3 seconds. A note says what you've got, what you scored, who hit who with what, who's robbing who, when the kid's aiming at you, the time of day as each round begins, and the wave.
- **At the end,** the awards are beside the scores, or under them on a phone held upright.

## Looks

Bright and cartoony, with no assets: everything's made of simple shapes and painted canvases.

- **The gulls** (`src/gull.ts`): round and white, with big daft eyes. Wings, scarf, tail and nest are in the player's lobby color. In a flock, all but the scarf are in the flock's. They tuck their wings to dive, lean into turns and roll right over when they're bumped.
- **The hats** (`src/hats.ts`): propeller, pirate, traffic cone, chef, crown, cowboy, party and rubber duck. Everyone starts with a different one, or with what they picked last time on that device (`localStorage`).
- **The snacks** (`src/snackModels.ts`) are much bigger than they should be, so they're easy to see.
- **The people** (`src/folk.ts`): each one's age is in `beach.ts`, and their skin, hair, hat and clothes are made up from their number, so everyone sees the same ones. Whoever's been splatted wears it on their head.
- **Whoever fights back** (`src/fighters.ts`): the water gun and its water, granny's chair and umbrella, and the dog.
- **Messes** (`src/messes.ts`): a splat in the snack's color on the sand for 9 s, and the rings that show where yours will land.
- **The kites** (`src/kites.ts`): diamonds with silly faces, and bows on their tails.
- **The big wave** (`src/scenery.ts`): a sheet of water bent into shape every frame, with froth rolling along the top.
- **The scenery** (`src/scenery.ts`): beach huts, palms and a town behind, and boats and a lighthouse out at sea. The sky's pale in the morning, blue in the afternoon, and orange at sunset with a big low sun.
- **People who ask for less motion** (`prefers-reduced-motion`) get no rolling, wobbling, shaking, bobbing, flickering or widening view.

## Sounds

Made with the SDK's synth and a few filters (`src/sounds.ts`, chosen by `src/cues.ts`): wind that follows your speed, waves that are louder near the sea, wing beats, snatching with a grumble from whoever you robbed,
a jingle for getting home (a grander one for the big things), bumping and being bumped, dropping, a different splat for each snack, points for a splat, a nest being robbed, the kid's glint and squirt, the dog, granny's umbrella, the wave's horn and its crash, a twanging kite string, picking a hat, the countdown, double points, a whistle at the end of a round, and a win or lose tune.
Other people's are much quieter, and you only hear the beach within 28, apart from the wave.

**Music** (`src/music.ts`): our own little beach tune, played by steel drums and a guitar in the morning, a whole band in the afternoon and an accordion at sunset. It's 22% faster for the double points, and quiet while the wave comes in.

## Tuning

Nearly all of it is in `src/tuning.ts`. Distances are in units (a grown-up is about 2.6 tall).

| Setting | Value |
|---|---|
| `PICK_SECONDS` / `READY_SECONDS` / `ROUND_SECONDS` | 10 / 3 / 90 s |
| `BREAK_SECONDS` / `OVER_SECONDS` | 9 / 20 s |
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
| `BUSY_SNACKS` | 4 more on the busiest beach |
| `BIG_BASE` / `BIG_PER` | 2 / one more for every 3 players |
| `SNACK_CLEAR` / `CROSS_SECONDS` | 9 / 6 s |
| `BUMP_FALL` / `BUMP_REACH` / `BUMP_LOW` / `BUMP_HIGH` | 5 / 2.2 sideways / 0.2 to 2.8 above |
| `TUMBLE_SECONDS` / `SAFE_SECONDS` / `TUMBLE_SPEED` / `BUMP_BOUNCE` | 1 / 2 s after / 6 / 7 up |
| `GULL_WIDE` | 1.9 |
| `NEST_REACH` / `NEST_TALL` | 3.4 / 3.4 |
| `SPIN_RATE` / `STICKY_SLOW` / `STICKY_SECONDS` / `SOAK_SECONDS` | 1.5 turns a second / 0.42 less / 2 s / 2 s |
| `SPLAT_POINTS` | 1 |
| `PATCH_REACH` / `PATCH_HIGH` / `PATCH_SECONDS` | 2.6 / 2 / 7 s |
| `LAND_REACH` / `LAND_HIGH` | 2.4 / 2.1 |
| `ROB_SECONDS` / `ROB_AGAIN` / `ROB_LEFT` | 1.5 / 10 / 1.5 s |
| `KID_REACH` / `KID_HIGH` / `KID_REST` / `KID_REST_MORE` | 20 / 15 / 3.5 s / up to 3 s more |
| `AIM_SECONDS` / `AIM_LOCK` | 1.3 s / stops following you 0.25 s before |
| `WATER_SPEED` / `WATER_SECONDS` / `WATER_REACH` | 34 / 0.75 s / 1.5 |
| `DOG_SEES` / `DOG_NEAR` / `DOG_HIGH` / `DOG_BITE` | 13 / 4.6 / 3.4 / 1.5 |
| `DOG_TROT` / `DOG_RUN` / `DOG_LEAP_SPEED` / `DOG_LEAP_HIGH` | 3.5 / 9 / 14 / 2.6 |
| `DOG_CROUCH` / `DOG_LEAP` / `DOG_REST` | 0.3 / 0.65 / 3 s |
| `GRANNY_SEES` / `GRANNY_REACH` / `GRANNY_HIGH` | 6 / 5 / 4.6 |
| `GRANNY_LIFT` / `GRANNY_REST` | 0.35 / 1.2 s |
| `GRANNY_AWAKE` / `GRANNY_DOZE` | 10 s and up to 6 more / 5 s and up to 2.5 more |
| `TANGLE_REACH` / `TANGLE_SECONDS` / `TANGLE_SPEED` | 1 / 1 s / 2 |
| `WAVE_CHANCE` / `WAVE_FROM` / `WAVE_MORE` | 0.7 / 20 s / up to 35 s more |
| `WAVE_SOON` / `ALWAYS_REST` / `SHORT_ROUND_SECONDS` | 5 s / 0.2 of the usual / 30 s (test options) |

What each snack is worth and weighs is in `src/snacks.ts`, and how each one falls and how much it hits is in `src/bombs.ts`. How the big wave moves, how high it is and how far it gets is in `src/wave.ts`. How often bots do things is in `src/bot.ts`. Where everything is, and what turns up where, is in `src/beach.ts`. How fast steering eases and how long a tap counts are in `src/controls.ts`, dead zones are in `src/gamepad.ts`,
and the camera and name tags are in `src/client.ts`.

## How it's built

### Server

- **The rules** live in `Match` (`match.ts`), which the tests drive directly. The beach, the snacks and the flying (`beach.ts`, `snacks.ts`, `physics.ts`) are shared with the browser.
- **Ticks:** one every 50 ms, kept on the clock by `Pace` from the game SDK. Each state is stamped with `at`, the time it was due.
- **Walkers** are worked out from the time since the game began (`personAt`), so they aren't sent. A snack in a hand is sent as which place it's at, and both sides work out where that is.
- **Bombs** fall by the same `stepFall` code the browser uses for the ring, so the ring's always right. The server decides what they hit.
- **Trouble** is worked out in `trouble.ts` once a tick, and sent as where each one is and what it's up to.
- **The big wave** is only sent as when its horn went. Both sides work out from that how high the water is, and where everybody it's washed away has got to (`surfaceAt`, `personAt`). Kite strings are worked out from the time the same way (`stringOf`).
- **Flocks:** flockmates have the same nest and share one `haul`. Points are kept for each gull, and added up.
- **What happens** (stealing, getting home, bumps, splats, robberies, squirts and so on) is sent as a list of news (`Happening`), numbered, for 2 s each. Browsers play the ones they haven't heard.
- **Actions:** `{ fly: [turn, push, flap, dive], n }`, `{ press: 'drop' }` and `{ hat }`, which counts until the first round starts.
- **Size:** a state is under 8.5 KB with eight players (usually about 5). Nothing's secret, so everyone gets the same one.

### Browser

- **Your own gull** is flown straight away with the same `stepGull` code (`self.ts`), then nudged toward where the server says it was. Carrying, tumbling, landing in a nest, and being soaked, sticky or tangled come only from the server. Flapping off a nest is straight away. `test/self.test.ts` checks the two agree over a slow connection.
- **Other gulls** are drawn 100 ms in the past, gliding between states spaced by their `at` stamps, not by when they arrive. On a bumpy connection that grows, up to 350 ms. Their news waits until they're drawn doing it.
- **Shadows** are flat shapes straight down, not worked out by the graphics card. They're cheap, and show you what you're over.
- **Draws:** about 30 to 145 a frame with 8 players on the busiest beach, and 75,000 to 210,000 triangles. Each kind of snack is one draw wherever they are, and so are all the arms and legs, the shadows and the flying bits (`bits.ts`). The scenery and sky are 20, and the big wave's two more. All the kites' strings are one, and so are all their flags.
- **Slow devices:** phones, Chromebooks and 2-core devices start with fewer pixels and fewer flying bits, and Chromebooks and 2-core devices with no edge smoothing. Any device that can't keep up drops its bits and then its pixel count. The frame counter on the beta site says how many pixels it's drawing.

### Tests

`physics.test.ts` (flying, weight, and that nothing can stop or trap you), `beach.test.ts` (every snack's in reach, and can be fetched home from any nest), `match.test.ts` (stealing, scoring, double points, bumping, loose snacks, new snacks, rounds, leaving, and eight simple gulls playing a whole game), `bombs.test.ts` (where each one lands and what it hits), `rob.test.ts`, `wave.test.ts` (one a round at most, where everything ends up, and the beach getting busier), `kites.test.ts`, `flocks.test.ts` (even sides, sharing, and not hurting each other), `awards.test.ts`, `music.test.ts`,
`trouble.test.ts` (the kid, the dog and granny, and getting away from them), `bot.test.ts` (eight bots playing a whole game, getting home in time, guarding and leaving people alone),
`self.test.ts` (the browser and the server agreeing), `words.test.ts` (what the screen says and what you hear), `gamepad.test.ts` (controllers and the thumb joystick) and `server.test.ts`.

## Known issues

- **Not play-tested yet** by people. The speeds, the weights, how easy bumping and bombing are, and how often everything happens are first guesses, checked with bots.
- **W and S** (and the stick's up and down) change your speed, not your height. Some people may expect them to tip the gull up and down. Watch for that on beta.
- **Nobody has listened to the sounds or the music.** Controllers were tried only with a pretend one in the browser.
- **Not tried on a real phone or Chromebook,** only at phone sizes in a browser on a computer without a graphics card, which can't show the real frame rate.
- **Shift five times** on Windows brings up its Sticky Keys question. Diving with E instead gets round it.
- **Bombs against going home:** somebody good at bombing could do as well with fries as with trips home, since a splat is 1 point and quicker. Watch for it on beta. `SPLAT_POINTS`, the reach of each bomb and how long people stay cross (`CROSS_SECONDS`) are what to change.
- **Bots:** skill makes some difference to the scores, but not a lot. In the last test games each bot robbed about one nest a round, and nearly every robbery worked. `ROB_REST` in `src/bot.ts` changes how often they try.
- **The lobby says a winning flock "tied",** as it does for every game with teams.
- **The big wave** moves lots of snacks close to the nests, so the rest of that round is quick points for everyone. Watch on beta whether that's fun or too much. `WAVE_CHANCE` changes how often it comes.
- **Controllers** only work on secure pages (https or localhost), so not over plain http on home Wi-Fi.
