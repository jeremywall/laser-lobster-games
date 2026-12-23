# Tiny Kaiju

You're giant monsters, but only about knee-high to a real person. Smash up the model town in somebody's basement, and
when Dad comes to the door, freeze and look like a toy.

The plan is issue #423, built in three stages, all done: the village, smashing, toppling, knocking each other
over and Dad (#424); bots, six monsters with powers, the train and the toy army (#425); and the two cities, the
skyscraper, the cat, music and awards (#426).

2 to 8 players, with bots to fill in, so one person can play. In the game browser it's tagged Party and Action
(`src/manifest.ts`). It's 3D, drawn with three.js. Its controls, `gamepad.ts`, server loop and the way it hides
lag are copied from [Grandma's Purse](../grandmas-purse/DESIGN.md) (games can't import from each other).

**Beta only for now:** the manifest sets `testOnly: true`, so the game browser hides it and the server
won't start it unless test tools are on (see the README).

Its version is in `package.json`, read by `src/manifest.ts`. The game browser shows it in the game's
details panel, and it's beside the game's name at the top while playing.

## A game

Everyone for themselves, for **three rounds**. The most points wins, and **a tie is a shared win**.

| Phase | How long | What happens |
|---|---|---|
| `ready` | 4 s (12 s before the first round) | The new town. Before the first round you pick your monster. Everyone stands still. The last 3 seconds tick. |
| `play` | 90 s, or until the whole town is flat | Smash! |
| `scores` | 7 s | Everyone's points, with this round's in green (or red, if Dad cost you more than you made). |

After the last round, `over` (14 s) shows the winner and everyone's award (see "The toy boxes"), then everyone goes back to the lobby. Once the last building is
down, the dust settles for 1.6 s and the round ends early. Starting spots move round one each round.

**People leaving:** their points go with them, and they miss out on their share of anything that comes down later. Something
they'd already set toppling still lands. When only one player is left, the game ends and they win.

## The three towns

A model town on a big table, 19.2 m by 17.3 m. The table's the same each round, but there's more on it. The layouts are maps made of letters in `town.ts`.

| Round | Town | Buildings | Worth in all |
|---|---|---|---|
| 1 | **The village:** a barn, a town hall, a church with a steeple and a water tower, among houses, shops, grass and trees | 25 | 60 |
| 2 | **The city:** offices, a town hall and a water tower, with a river down the middle, a bridge over it, and a stadium | 29 | 87 |
| 3 | **The big city:** a skyscraper in the very middle with roads all round it, more offices, a church and two water towers | 37 | 143 |

The river's only painted, so everyone wades across. The road at the back stops at the bridge, which is low enough to hop onto.

| Building | Floors | Points | Smashes for each floor |
|---|---|---|---|
| **House** | 1 or 2 | 1 | 3 |
| **Shop** | 2 or 3 | 2 | 4 |
| **Barn** | 2 | 5 | 8 |
| **Town hall** | 4 | 5 | 5 |
| **Church** | 2 | 5 | 8 |
| **Steeple** | One tall piece | 10 | 12 in all |
| **Water tower** | One tall piece | 10 | 12 in all |
| **Office** | 4 or 5 | 5 | 4 |
| **Stadium** | 2 | 10 | 10 |
| **Bridge** | 1 | 10 | 18 |
| **Skyscraper** | One very tall piece | 24 | 45 in all |

- **The steeple and its church** are two buildings, each with its own points.
- **More players, tougher buildings:** those are for two players. Each one after that adds 30%, rounded to a whole smash, so a house
  takes 5 a floor with four players and 8 with eight. It's worked out as each round starts.

### How things break

- **Every building is a stack of chunky floors.** The first hit cracks a floor. Once it's had enough it pops apart, and
  what's above drops down.
- **You hit the floor you're level with:** the bottom one from the ground, a higher one from a hop, and the top one if you're standing on
  the roof. You can hop onto low buildings, and drop as they come down under you.
- **The tall ones topple** the way they were hit (the way you were facing), in 1.1 s. Whatever they land on takes 12 smashes' worth (more
  with more players, as buildings get tougher), which flattens a house or a shop and fells a steeple or another water tower.
- **Chain reactions count too:** everything a toppling building brings down, and everything that brings down, is to the credit of
  whoever felled the first.

### The skyscraper

It's 7.2 m tall, with a big red ball on top, and takes 45 smashes with two players and 126 with eight, so it takes a while alone and goes quickly with help.

- **It falls slowly,** in 2.2 s, right across part of the town: anything within 1.05 m either side of its line, out to 7.2 m. That's 24 smashes' worth
  to each, which flattens anything there but another skyscraper.
- **Its 24 points are shared** like any other building's: 16 for the last blow, and 8 between everyone else who helped. Whatever it lands on goes to whoever felled it.
- **A water tower or the steeple** falling on it does 12 smashes' worth (more with more players), and a moth's gust gets it 15% of the way.
- **It goes see-through** while your monster's behind it.

### Sharing the points

Whoever brings a building down gets about two thirds. The rest is shared evenly by everyone else who hurt it. It's always in
whole points that add up to what the building's worth, and odd ones go to whoever hurt it most. With nobody else, it's all theirs.

| Worth | Last blow | Everyone else, between them |
|---|---|---|
| 1 | 1 | 0 |
| 2 | 1 | 1 |
| 5 | 3 | 2 |
| 10 | 7 | 3 |
| 24 | 16 | 8 |

## Monsters

A **lizard**, a **crab**, a **hamster**, a **moth**, a **frog** and a **tiny dinosaur** who's mostly tail: chunky wind-up toys, all our own
designs, each with a golden key in its back that turns while it moves. They walk, hop and smash the same, and each has **a power of its
own**. You start with one, and can pick another before the first round, where the picker says what its power does. Two players can be the
same, so each is mostly its player's color, with a ring under it and a name over it. Yours says "You", with a bigger ring edged in
white. Rings show faintly through buildings.

- **Walk** in any direction, and stop almost at once when you let go. Buildings are walls.
- **Hop** about 1.2 m up, to get onto a house or over a rival. There's no wait.
- **Smash** what's in front of you (within about 63° either side): one building within 1.2 m, and any rivals within 1.75 m. You
  can smash again after 0.6 s.
- A hop or smash pressed up to 0.15 s too early still counts, as soon as it can.

### Powers

Each has its own button, and goes the way you're facing. The wait is from one press to the next, and everyone can use theirs
straight away at "go".

| Monster | Power | To buildings | To rivals | Lasts | Wait |
|---|---|---|---|---|---|
| **Lizard** | A blast of fizzy soda, 6 m long, right through everything in a line | 4 smashes' worth each | Knocked over | 0.55 s | 7.5 s |
| **Crab** | Picks something up and throws it about 8 m | 9 smashes' worth to the first it hits | The first in the way is knocked over | 0.45 s to pick it up | 6 s |
| **Hamster** | Curls up and rolls in its ball, half as fast again as walking | Straight through houses, and shops down to one floor. 3 smashes' worth to anything else | Knocked over | 1.6 s | 8.5 s |
| **Moth** | A gust, 5 m long and wider as it goes | 40% of what topples a tall one (15% for the skyscraper), the top floor off anything with three or more, and 1 smash to the rest | Pushed 2 to 3 m, still on their feet | 0.55 s | 7.5 s |
| **Frog** | A sticky tongue, 5 m long, that gets the first thing it touches | Pulls a whole floor out. 6 smashes' worth to a tall one, which falls toward the frog | Yanked to the frog's feet, knocked over | 0.5 s | 5 s |
| **Tiny dinosaur** | A big spin that hits all around, while walking or standing | 4 smashes' worth to each within 1.7 m | Everyone within 2.2 m is knocked over | 0.5 s | 7 s |

- **Standing still:** the lizard, the moth and the frog can't walk while they do it. Nobody can smash while they're using a power.
- **Being knocked over** stops your power, and you still have to wait for the next. Nothing can knock over a hamster in its ball.
- **The ball** always rolls. Pushing steers it, at up to 4 radians a second. It can roll off the table.
- **The crab** picks up a tank if there's one within 1.9 m (for its point), a tree if it's by some, and otherwise a car. There's always a car somewhere about.
- **A rival pushed by the gust** who slides into a building hurts it like one who's knocked into it, to the moth's credit.
- **Tanks, the helicopter and the train** can be hit by all of them, though the helicopter's too high for something thrown from the ground.

**Balance:** in 24 bot games of six on the three towns, average points a game were dinosaur 51, moth 50, frog 50, crab 47, lizard 41 and
hamster 39. Bots don't aim the way people do, so that's only a rough guide.

### Knocking each other over

- **A smash knocks a rival over** for 1 s. They skid along and can't do anything.
- **If they fall into a building**, it takes 3 smashes' worth of damage, to the credit of whoever knocked them. Only the first
  building each time counts.
- **After getting up** they can't be knocked over for 2 s, and have a bubble round them.
- **A toppling building** knocks over anyone it lands on, to the credit of whoever felled it.
- **Off the table:** you can be knocked off, or walk off. You climb back up after 3 s, at the nearest free spot, and can't be
  knocked over for 2 s.

## The model train

An engine and three wagons go round a track on the edge of the table, about once every 12 s, all round long (`track.ts`, `train.ts`).

- **It knocks over anyone in the way.** Nobody gets the credit. It doesn't stop for you, and you can hop out of its way onto something.
- **A whistle before it comes round:** if you're standing on the track, you hear it (and the help line says so) 1.7 s before it gets to you.
- **Smash any part of it** within 1.9 m in front of you, or hit it with a power, and the whole train comes off the rails. All four parts slide in toward the town and a
  bit forward, each doing 5 smashes' worth (more with more players) to the first building it hits, and knocking over rivals but not you. **It's all
  to your credit**, so the right moment is when it's going past something big.
- **It's back on the track** 18 s later, with a whistle.

## The toy army

From **the second round**, little green tanks and a helicopter come down by parachute, 7 s after "go" (`army.ts`): two tanks in
the second round, three in the third, and one more with five or more players. There's always one helicopter.

- **Tanks** drive round the roads. **The helicopter** follows someone about, a little way off.
- **They fire foam darts** every 2.6 to 4.6 s at someone within 6 m with nothing in between. The end of the barrel glows for 0.75 s first, and
  it stops following you 0.25 s before it fires, so stepping aside works.
- **A dart pushes you back** about a meter. It doesn't knock you over, and does nothing to buildings.
- **They go for whoever's in the lead** a little more often: 1.7 times as likely as anyone else.
- **One smash finishes any of them, for a point.** You have to hop to reach the helicopter. Another takes its place 20 s later.

## The cat

The family cat wanders in **once in the second round and once in the third** (`cat.ts`), somewhere from 15 to 58 s after "go". It waits if Dad's about. It's enormous: its
face comes up from behind the table, between the toy box and the door, and a very long striped leg reaches over the town.

- **Five swipes of its paw,** one after another. **A shadow shows first,** for 1.4 s, with a red ring as wide as it'll hit. It follows whoever it's meant for, and
  stops where it is for the last 0.75 s, so you can get out from under it.
- **Six in ten are meant for a monster.** Anyone within 1.4 m of the middle of the paw is batted head over heels off the nearest edge of the table, and climbs back up after 3.7 s.
- **The rest flatten a building,** and bat away anyone on it or beside it. **Nobody scores for it,** not even whoever had nearly brought it down. It never goes for the tall ones.
- **Nobody gets the credit** for anyone it bats. It can't hit you just after you've climbed back or got up, or a hamster in its ball.
- **Then it's bored,** and leaves. **If Dad looks in while it's there, he shoos it away:** "Shoo, kitty!" It drops whatever it was doing, and doesn't come back that round.
  If he only stops at the door, it stays.

## Dad

He comes down to the basement door **two or three times a round**, at random times (`dad.ts`): never in the first or last 10 seconds, with at
least 7 s between one visit and the next.

1. **Footsteps** on the stairs for 2 s, the door rattling, and a creak. "Dad's coming!"
2. Then either:
   - **He looks**, for 3 to 5 s. The door swings open, light falls across the table and everything else goes dim. "FREEZE!"
   - **He only stops at the door**, for 1.5 s, and goes away again. That's about one visit in four, and at least one a round is a real look.
     The footsteps are the same, and browsers aren't told which it is until he's there.

While he looks, **anyone who moves, hops, smashes or uses their power is caught**:

- **The toy box** for 5 s, and **3 points lost**, but never below zero. Then they're back on the table by the box, and can't be knocked
  over for 2 s.
- **A short grace:** nothing counts for the first 0.3 s, for slow reactions and connections, or for 0.3 s after you get up, climb back or are let out.
- **Only what you press counts,** not whether your monster's moving. Sliding, falling and being knocked over aren't your fault.
- **Nobody can be hit or pushed** while he's looking, not even during the grace or by a building that was already toppling. Buildings can.
- **Everything else stops too:** powers end, the train stops where it is (even halfway through coming off the rails), and the army freezes, its darts drop, and
  nobody in it fires for a second after he's gone. Something a crab's already thrown still lands, and so does a building on its way down.
- **The cat** is shooed away, and **the music** stops as soon as his footsteps start.

He's in slippers, striped pajamas and a bathrobe, with a mug, and the wall over the door hides the rest of him. He's never angry, just
puzzled: "Huh." (Or "Shoo, kitty!")

## The town's people

Little plastic figures on round bases. They stroll about, wave their arms and run from monsters, and jump when something comes down. If you
bump into one it falls over and pops straight back up. Cars get shoved about, and trees squash flat and spring back. If a crab throws one, it's back 8 s later. They're only for show:
each browser makes up its own, and they don't affect the game (`folk.ts`).

## The toy boxes

At the end, everyone's monster is back in its packaging: a box in their color with a plastic window, and their name, points and **award** on the front. The winner's has a 🏆.
Everybody gets one award, bots too, and no two are the same (`awards.ts`). An award for the most of something only goes to someone nobody beat at it.

| Award | For the most |
|---|---|
| 💥 **Biggest Mess** | Buildings brought down (not the tall ones) |
| 🌲 **Timber!** | Tall ones felled |
| 😇 **Best Behaved** | Of Dad's looks survived, for someone who was never caught |
| 🐈 **Blamed the Cat** | Times batted by the cat, and buildings they'd hurt that it flattened |
| 📦 **Mint in Box** | Times in the toy box |
| 🎳 **Not Good at Sharing** | Rivals knocked over |
| 🤕 **Wobbliest** | Times knocked over |
| 🪂 **Mind the Edge** | Falls off the table |
| 🚂 **Train Trouble** | Train wrecks |
| 🪖 **One-Toy Army** | Of the toy army smashed |
| 🐇 **Bounciest** | Hops |
| ✨ **Showing Off** | Powers used |

Anyone left over gets something else off the packaging: Factory Sealed, Batteries Not Included, Some Assembly Required, Ages 3 and Up, Contains Small Parts, Key Included,
Slightly Chewed or No Returns.

## What you can see

The camera (`view.ts`) looks down at a tilt from the front and never moves. The whole table, the door and the toy box are always on
screen, between the words at the top and the buttons at the bottom. A tall screen looks down more steeply.

- **The top:** a chip for each player with their score (the best is ringed in gold, a 📦 is in the toy box, and 🗣️ shows while they talk in
  voice chat), the time left and the round.
- **Dad's sign** says what he's doing, with a bar that fills as the footsteps get closer. The edge of the screen goes amber for footsteps, red while
  he looks and green for "All clear!" On a wide screen the sign is at the left, so it never covers him.
- **Points** float up from whoever scored, and the 3 you lose from the toy box.
- **What happened to you** comes up big: in the toy box or off the table, with the seconds left.
- **The help line** explains the controls for the first 8 s, naming the controller's buttons once one is used. It also warns you about the train, the army, the cat and its paw's shadow.
- **The wait** for your next smash or power drains down its button, and the Power button has a white edge when it's ready.
- **Knocked over,** monsters lie on their backs kicking, with stars over them.

## Controls

The game's details panel on the site lists these controls too, from `controls` in `src/manifest.ts`.
Keep that list the same as this game's section of `docs/CONTROLS.md`.

- **Move:** WASD or the arrow keys, the left stick (speed follows how far you push), the d-pad (full
  speed, eight directions) or a thumb joystick that appears where you touch the left half of the screen.
- **Hop:** Space, ✕ (A), or the Hop button.
- **Smash:** F, a mouse click anywhere, R2 (RT) or R1 (RB), or the Smash button.
- **Power:** E, □ (X), or the Power button.
- **Pick a monster** before the first round: tap or click one, or push left or right on the keys, stick or d-pad.
- **Game controller:** `src/gamepad.ts`, with a 0.15 deadzone. Controller pushes add to the keys and the
  thumb joystick, capped at full speed, and several controllers add up the same way. Browsers only offer
  controllers on https or localhost.
- **M and T** are left free for voice chat.

## Bots

`bot.ts` plays for each bot, pressing only what a person could, and `paths.ts` finds the way round the buildings.

- **Picking a monster:** one nobody else has, if there is one.
- **Picking buildings:** whatever's worth the most points for the time it'll take to walk there and bring it down. That often means the last blow on
  something somebody else has nearly finished. Each bot fancies some buildings more than others, so they don't all go for the same one. Tanks count too.
- **Rivals:** each time it could, it smashes one in front of it 8 to 30% of the time (each bot has its own), and now and then goes after one nearby.
- **Powers:** when it'd do some good, such as two things in the soda's line, or a small building in front of the ball.
- **The cat:** two times in three it notices the paw's shadow, 0.3 to 0.75 s after it appears, steps out of it, and waits there until the paw's come down.
- **Dad:** three times in four it's minding the footsteps, and lets go 0.1 to 1.1 s before the door opens. Otherwise it only stops 0.15 to 0.65 s after it sees him,
  which is sometimes too late. That gets a bot caught about once every two games.
- **The train:** it steps out of the way four times in five, and has a go at it about three times in ten.
- **Beatable:** a bot walks at 74 to 92% of full speed, takes 0.05 to 0.4 s to press anything, decides something 4 to 8 times a second, and doesn't aim the tall buildings.

## Sounds

`cues.ts` compares one state with the next, and what's changed in the town, to work out what happened. The sounds are made by
`@lobster/game-sdk/synth` in `sounds.ts`.

**The music** (`music.ts`) is a grand march for a monster movie, all our own tune, on toy instruments: a clanky toy piano, a stomping bass and a tin drum. A glockenspiel joins in
for the city, and a kazoo for the big city. It hurries by up to 30% over the last 15 s of a round. **It stops dead, in the middle of a note, when Dad's footsteps start,**
whether or not he's going to look in, and strikes up again from the top once he's gone. It leaves the end of the game to the win jingle.

- **Smashing:** a thud (fainter for other people's), a crack, and blocks tumbling as a floor pops.
- **Toppling:** a groan as it goes over, with a tiny roar, and a big crash as it lands.
- **The skyscraper:** a very long groan with a siren, and the biggest crash there is.
- **The city:** toy car horns whenever a building comes down.
- **The cat:** a meow as it comes in, a "mrrrp" for each shadow, a thump for each paw, and a bored mew as it goes, or a yowl and running feet if it's shooed. Being batted is a whoosh up and all the way down.
- **Dad:** five footsteps, each louder, and a creak. Then the door and "Huh.", and three notes for the all clear. If he only stops, the
  footsteps go away again.
- **The toy box:** a slide down and the lid. You hear the lid for other people too.
- **A tiny roar** at "go", and at the end if you win.
- **Powers:** each has its own: a fizz and a burp, a heave, a rumble, a whoosh, a slurp and a whirl. Other people's are quieter.
- **The train:** a whistle when it's coming for you, a softer one when it's back on the track, and a clatter when it comes off.
- **The toy army:** a tiny bugle as it lands, a pop for each dart, and a crunch when one's smashed.
- **A hop**, being knocked over or pushed, falling off, climbing back, two notes for points, ticks for the last seconds, a tune at the end of a round, and
  the **win jingle**.

## Tuning

The rules' numbers are all in `src/tuning.ts`:

| Setting | Value |
|---|---|
| `ROUNDS` / `ROUND_SECONDS` | 3 / 90 s |
| `READY_SECONDS` / `FIRST_READY_SECONDS` / `SCORES_SECONDS` / `OVER_SECONDS` / `FLAT_SECONDS` | 4 / 12 / 7 / 14 / 1.6 s |
| `RADIUS` / `HEIGHT` / `ELBOW_ROOM` | 0.5 / 1.5 / 0.38 m |
| `WALK_SPEED` / `GRIP` / `STOP` / `AIR_GRIP` | 5 m/s / 12 / 14 / 0.4 of the grip in the air |
| `GRAVITY` / `HOP_SPEED` / `STEP_UP` | 20 / 7 m/s / 0.3 m |
| `EARLY_PRESS` / `INPUT_LASTS` / `MAX_REWIND` | 0.15 s / 1 s before someone whose browser goes quiet stops / 0.3 s |
| `SMASH_WAIT` / `SMASH_REACH` / `SMASH_RIVAL_REACH` / `SMASH_ARC` | 0.6 s / 1.2 m to a wall / 1.75 m to a rival / 1.1 radians either side |
| `KNOCK_SPEED` / `KNOCK_LIFT` / `DOWN_STOP` | 8.5 m/s across / 3.2 m/s up / 2.6 |
| `DOWN_SECONDS` / `SAFE_SECONDS` | 1 / 2 s |
| `CRASH_SPEED` / `CRASH_HITS` | At least 2.5 m/s / as much as 3 smashes |
| `OFF_DROP` / `CLIMB_SECONDS` / `CLIMB_LIFT` | 1.2 m / 3 s / 4 m/s |
| `FLOOR_HEIGHT` | 0.75 m |
| `BUILDINGS` | Points and smashes for each kind (see "The three towns") |
| `TOUGHER_EACH` | 0.3 for each player after the second |
| `LAST_BLOW_SHARE` | Two thirds |
| `TALL`: `high` / `wide` / `seconds` / `hits` / `gust` | Steeple 4.2 m / 0.55 m either side / 1.1 s / 12 / 0.4. Water tower the same, but 3.7 m. Skyscraper 7.2 m / 1.05 m / 2.2 s / 24 / 0.15 |
| `POWERS` | How long each lasts and waits (see "Powers") |
| `SODA_REACH` / `SODA_WIDE` / `SODA_SPEED` / `SODA_HITS` | 6 m / 0.45 m either side / 16 m/s / 4 |
| `GRAB_REACH` / `THROW_SPEED` / `THROW_LIFT` / `THROW_DROP` / `THROW_HITS` | 1.9 m / 10 m/s / 1 m/s up / 5 / 9 |
| `ROLL_SPEED` / `ROLL_TURN` / `ROLL_HITS` | 7.5 m/s / 4 radians a second / 3 |
| `GUST_REACH` / `GUST_SPEED` / `GUST_HITS` / `GUST_PUSH` / `GUST_SLIP` | 5 m / 13 m/s / 1 / 9 m/s / 0.55 s |
| `TONGUE_REACH` / `TONGUE_SPEED` / `TONGUE_WIDE` / `TONGUE_HITS` | 5 m / 18 m/s / 0.35 m either side / 6 |
| `SPIN_REACH` / `SPIN_RIVAL_REACH` / `SPIN_HITS` | 1.7 m to a wall / 2.2 m to a rival / 4 |
| `SLIP_STOP` | 3, how quickly someone who's pushed slows down |
| `TRAIN_SPEED` / `TRAIN_PARTS` / `TRAIN_GAP` / `TRAIN_REACH` / `TRAIN_BACK` | 5.5 m/s / 4 / 1.15 m / 0.8 m / 18 s |
| `DERAIL_REACH` / `WRECK_SPEED` / `WRECK_STOP` / `WRECK_SECONDS` / `WRECK_HITS` | 1.9 m / 9 m/s / 1.4 / 1 s / 5 |
| `ARMY_ROUND` / `ARMY_AFTER` / `TANKS` / `TANKS_CROWD` / `ARMY_BACK` / `TOY_POINTS` | 2 / 7 s / 2 / 5 players / 20 s / 1 |
| `PARACHUTE_HEIGHT` / `PARACHUTE_SECONDS` / `TANK_SPEED` / `HELI_SPEED` / `HELI_HEIGHT` | 7 m / 2 s / 1.5 m/s / 2 m/s / 2.4 m |
| `FIRE_REACH` / `FIRE_EVERY` / `AIM_SECONDS` / `LEADER_WEIGHT` | 6 m / 2.6 to 4.6 s / 0.75 s / 1.7 |
| `DART_SPEED` / `DART_SECONDS` / `DART_PUSH` / `DART_SLIP` | 9 m/s / 0.9 s / 5 m/s / 0.3 s |
| `CAT_ROUND` / `CAT_COMES` / `CAT_ARRIVES` / `CAT_LEAVES` / `CAT_BOLTS` | 2 / 15 to 58 s after "go" / 2 s / 1.6 s / 0.8 s if it's shooed |
| `CAT_SWIPES` / `SWIPE_GAP` / `SWIPE_AT_MONSTER` | 5 / 0.6 to 1.2 s / 0.6 |
| `SHADOW_SECONDS` / `SHADOW_STOPS` / `PAW_REACH` / `PAW_STAYS` / `BATTED_SECONDS` | 1.4 s / 0.75 s before it lands / 1.4 m / 0.45 s / 0.7 s, and then the climb |
| `VISITS` / `QUIET_SECONDS` / `VISIT_GAP` | 2 or 3 / 10 s / 7 s |
| `STEPS_SECONDS` / `LOOK_SECONDS` / `PAUSE_CHANCE` / `PAUSE_SECONDS` | 2 s / 3 to 5 s / 0.25 / 1.5 s |
| `GRACE_SECONDS` / `STILL` | 0.3 s / a push of less than 0.08 isn't moving |
| `BOX_SECONDS` / `BOX_COST` | 5 s / 3 points |

The layouts, the buildings' sizes and the table's are in `town.ts`, the shape of the track is in `track.ts`, and the bots' numbers are at the top of `bot.ts`. How loud and quick the march is, is at the top of `music.ts`, and how much of something it takes to win an award is `big` in `awards.ts`. How things look is beside the code that draws them.

## How it's built

### Server

- **The rules** live in `Match` (`match.ts`), which `test/match.test.ts` drives directly: knocking over and the safe time, falling off, crashing into
  buildings, rounds ending on time and early, ties, and people leaving, even from the toy box.
- **The town** (`town.ts`) is shared with the browser. `test/town.test.ts` checks the layouts, cracking, popping, dropping, toppling,
  chain reactions, who gets the credit and sharing points.
- **Dad's visits** are planned as each round starts (`dad.ts`). `test/dad.test.ts` checks when he comes, the grace, who's caught and
  who isn't.
- **The cat** is `cat.ts`, with `test/cat.test.ts`. `test/skyscraper.test.ts` checks the skyscraper falling and its shared points, and `test/awards.test.ts` the awards.
- **Everything stopping for Dad** is in `test/music.test.ts`: the march, the train, the army, the cat and powers, all at once.
- **Powers** are in `powers.ts`, a tick at a time. `test/powers.test.ts` checks each one starting, ending and waiting, what it hits, and that Dad stops it.
- **The train and the toy army** are `train.ts` and `army.ts`, with `test/train.test.ts` and `test/army.test.ts`. `track.ts` is shared with the browser.
- **Bots** think just before each tick. `test/bot.test.ts` plays a whole game with six, and checks they're caught sometimes but not often. Seven of them take
  well under a millisecond a tick, because they share one map of where's clear, which is only worked out again when a building comes down.
- **Movement** is in `physics.ts`, shared with the browser. It covers walking, skidding, sliding from a push, standing still for a power, and the ball.
- **Ticks:** one every 50 ms (`TICK_MS`), kept on the clock by `Pace` from the game SDK, checked every
  10 ms. Each tick is sent to everyone, stamped with `at`, the time it was due.
- **Only what's changed in the town is sent.** Every change to a building raises a number, `rev`. Browsers say which one they have
  (`{ have }`), and each is sent only the buildings changed since. A page that's opened again finds it's missed some and asks for them all with
  `{ have: 0 }`. With 8 players a state is about 3 KB (3.5 KB at most), mostly the players.
- **Actions:** `{ move: [x, z], n }`, `{ hop: true }`, `{ smash: at }`, `{ power: at }`, `{ pick: kind }` and `{ have: rev }`.
- **Smashes and lag:** your screen shows rivals a moment in the past, so a smash or a power says which moment (`at`) it was showing.
  The server judges it by where rivals were then, up to 0.3 s back.

### Browser

- **Your own monster** moves, hops, swings and starts its power at once (`self.ts`), before the server hears about it, and the server's answer
  is blended in gently. `test/self.test.ts` checks the two agree over a slow connection. What a smash or a power does always waits for the server.
- **Letting go** of the controls is sent straight away, without waiting for the next message's turn, since it could be because of Dad.
- **Other players** are drawn 100 ms in the past, gliding between states spaced by their `at` stamps, not
  by when they arrive. **Dad and the buildings** are shown as soon as the news comes. **The train**
  is shown where it is by now, since you have to get out of its way, but once it's off the rails it's in the past like everything else that moves.
- **Buildings** (`buildings.ts`): each floor is one mesh with its colors painted on (`Sculpture` in `shapes.ts`), so a whole town is few
  draws. Floors drop by themselves when one below them goes.
- **The cat** (`kitty.ts`) is shown as it is now, not in the past, since you have to get out from under it. Its leg is one mesh of 26 copies of a ball along a curve.
- **The toy boxes** are ordinary HTML with pictures drawn from the monster models, in everyone's own colors, while everybody's standing still before the last round.
- **When the skyscraper falls** with 8 players, a frame's script takes about as long as at any other time: half within 3 ms and 95% within about 5 ms on a computer without a graphics card (which leaves out the drawing itself), with about 260 things to draw.
- **Flying bits, dust and heaps** (`bits.ts`) are made up by each browser, just for show, and drawn all together. There's a limit on how many there can be: 420 bits
  and 130 puffs, or 110 and 36 on a slow device, which also gets fewer for each floor and half the people.
- **Everything's made ready to draw** as each town is laid out (`renderer.compile`), so the first crack or dust doesn't make the game stutter.
- **The monsters** are in `models.ts`, and the pictures on the buttons that pick them are drawn from the same models when the game opens.
- **Powers** are drawn by `effects.ts`, and the train, the army, darts and thrown things by `toys.ts`.
- **The basement** (`basement.ts`): the table with the roads and the track painted on it, the stairs, the door, Dad and the toy box.
- **Sounds:** `test/cues.test.ts` checks what's heard when.
- **Controls:** `controls.ts` (keys, mouse, touch) and `gamepad.ts` (controllers). `test/gamepad.test.ts` checks the controller.
- **Slow devices:** Chromebooks and 2-core devices start with no shadows, fewer pixels, no edge smoothing and fewer bits. Any device that can't keep
  up drops its shadows and most of its bits first, and then lowers its pixel count as it goes. The frame counter on the beta site says which it's doing.

## Known issues

- **Not play-tested yet** by people: how tough the buildings are, the smash and its wait, the cat, and Dad's timing are first guesses. Six bots
  flatten the village in about 50 to 65 s, and just about all of the city in 90 s. In the last round the skyscraper falls after 20 to 45 s, and 5 to 15 of the 37 buildings are still up at the end.
  Nobody has listened to the music or sounds.
- **The powers' balance** has only been tried with bots, who don't aim the way people do.
- **Not tried on a real phone,** only at phone sizes in a browser on a computer without a graphics card.
- **Behind an office** you can lose sight of a monster. Its name and a faint ring still show. Only the skyscraper goes see-through.
- **The cat's leg** covers whatever's behind it for about half a second as its paw comes down.
- **The house, shop and barn roofs** aren't part of what you stand on: monsters sink into them a little.
